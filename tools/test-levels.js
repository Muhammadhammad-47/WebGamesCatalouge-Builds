// BOUNCE HERO level tester. Plays every level in a headless browser with the real game physics:
// a beam search over short input bursts (roll left / right / wait, with or without jumping), using
// Level.snapshot()/restore() to branch. It must collect all 3 stars and reach the flag without dying.
//   usage: node tools/test-levels.js [levelNumbers...]   (game served at http://localhost:8140)
const { chromium } = require('playwright-core');
(async () => {
  const exe = process.env.CHROME || require('os').homedir() + '/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
  const b = await chromium.launch({ executablePath: exe });
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto((process.env.URL || 'http://localhost:8140/') + '?nc=' + Date.now());
  await p.waitForFunction(() => window.BH, null, { timeout: 60000 });
  const only = process.argv.slice(2).map(Number);
  const list = only.length ? only : Array.from({ length: await p.evaluate(() => BH.LEVELS.length) }, (_, i) => i + 1);
  for (const n of list) {
    const r = await p.evaluate(([n, K, SUB]) => {
      const { Level, LEVELS, CONFIG } = window.BH, T = CONFIG.TILE;
      const L = new Level(LEVELS[n - 1], n - 1);
      // targets: stars left to right, then the boss (if any), then the flag
      const targets = [...L.stars].sort((a, b) => a.x - b.x).map(s => ({ kind: 'star', x: s.x, y: s.y, s }));
      if (L.boss) targets.push({ kind: 'boss' });
      targets.push({ kind: 'flag', x: L.flag.x, y: L.flag.y - T });
      // flow-field distance (in tiles) to a target, around walls, ignoring gravity
      const fields = new Map();
      const field = (tx, ty) => {
        const key = Math.round(tx / T) + ',' + Math.round(ty / T);
        if (fields.has(key)) return fields.get(key);
        const R = CONFIG.ROWS, C = L.cols, d = new Float32Array(R * C).fill(1e9);
        const open = (r, c) => r >= 0 && r < R && c >= 0 && c < C && !L.isSolidCell(r, c);
        const q = [[Math.min(R - 1, Math.max(0, Math.floor(ty / T))), Math.min(C - 1, Math.max(0, Math.floor(tx / T)))]];
        d[q[0][0] * C + q[0][1]] = 0;
        for (let i = 0; i < q.length; i++) {
          const [r, c] = q[i], v = d[r * C + c];
          for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const rr = r + dr, cc = c + dc;
            if (open(rr, cc) && d[rr * C + cc] > v + 1) { d[rr * C + cc] = v + 1; q.push([rr, cc]); }
          }
        }
        fields.set(key, d);
        return d;
      };
      const distTo = (tg, x, y) => {
        if (tg.kind === 'boss') { const bp = L.boss.body.position; tg = { x: bp.x, y: bp.y - L.boss.size / 2 - T }; }
        const d = field(tg.x, tg.y), r = Math.floor(y / T), c = Math.floor(x / T);
        const v = r >= 0 && r < CONFIG.ROWS && c >= 0 && c < L.cols ? d[r * L.cols + c] : 1e9;
        return (v > 1e8 ? 60 : v) + Math.hypot(tg.x - x, tg.y - y) / T * 0.15;
      };
      const progress = () => {
        let i = 0;
        while (i < targets.length) {
          const tg = targets[i];
          if (tg.kind === 'star' && tg.s.s.taken) { i++; continue; }
          if (tg.kind === 'boss' && !L.boss.s.alive) { i++; continue; }
          break;
        }
        return i;
      };
      const score = () => {
        const p = L.player.body.position, i = progress();
        if (L.state.won) return 1e9;
        const tg = targets[Math.min(i, targets.length - 1)];
        let s = i * 1000 - distTo(tg, p.x, p.y) * 10;
        if (L.boss && L.boss.s.alive) s += (L.boss.maxHp - L.boss.s.hp) * 300;
        s += L.buttons.filter(b => b.s.pressed).length * 40;     // opening doors is progress too
        return s;
      };
      const ACTS = [];
      for (const dir of [-1, 0, 1]) for (const jump of [false, true]) ACTS.push({ left: dir < 0, right: dir > 0, jump });
      let beam = [{ snap: L.snapshot(), score: score() }];
      let best = { score: -1e9 }, iters = 0;
      const maxIters = 3000;
      while (iters++ < maxIters) {
        const next = new Map();
        for (const node of beam) {
          for (const a of ACTS) {
            L.restore(node.snap);
            let dead = false;
            for (let k = 0; k < SUB; k++) {
              L.step({ left: a.left, right: a.right, jumpHeld: a.jump, jumpPressed: a.jump && k === 0 });
              L.events.length = 0;
              if (L.state.dead) { dead = true; break; }
              if (L.state.won) break;
            }
            if (dead) continue;
            const p = L.player.body.position, v = L.player.body.velocity;
            if (L.state.won) {
              const stars = L.stars.filter(s => s.s.taken).length;
              if (stars === 3) return { ok: true, time: +(L.t / 60).toFixed(1), stars };
            }
            const sc = score();
            const key = [Math.round(p.x / 12), Math.round(p.y / 12), Math.sign(Math.round(v.x)), Math.sign(Math.round(v.y)), progress(), L.boss ? L.boss.s.hp : 0, L.buttons.map(b => b.s.pressed ? 1 : 0).join('')].join(',');
            const ex = next.get(key);
            if (!ex || ex.score < sc) next.set(key, { snap: L.snapshot(), score: sc, x: p.x, y: p.y, prog: progress() });
          }
        }
        if (!next.size) break;
        beam = [...next.values()].sort((a, b) => b.score - a.score).slice(0, K);
        if (beam[0].score > best.score) best = beam[0];
      }
      L.restore(best.snap);
      const dbg = { doors: L.doors.map(d => d.s.open.toFixed(1)), buttons: L.buttons.map(b => b.s.pressed), boxes: L.objects.filter(o => o.kind === 'box').map(o => [Math.round(o.body.position.x / T), Math.round(o.body.position.y / T)]) };
      return { ok: false, best: { x: Math.round(best.x / T), y: Math.round(best.y / T), prog: best.prog, of: targets.length, next: (targets[best.prog] || {}).kind }, iters, dbg };
    }, [n, +(process.env.K || 60), +(process.env.SUB || 8)]);
    console.log(`L${n} ${(await p.evaluate(i => BH.LEVELS[i - 1].name, n)).padEnd(18)} ${r.ok ? `OK  all 3 stars + flag in ${r.time}s of play` : `FAIL reached tile (${r.best.x},${r.best.y}), targets done ${r.best.prog}/${r.best.of}, stuck on: ${r.best.next}${process.env.DEBUG ? ' ' + JSON.stringify(r.dbg) : ''}`}`);
  }
  if (errs.length) console.log('page errors', JSON.stringify(errs));
  await b.close();
})();
