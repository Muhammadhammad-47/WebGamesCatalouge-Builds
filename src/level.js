// BOUNCE HERO: builds a playable level from map data (levels-data.js) and runs its physics.
// The level is self-contained and deterministic: step(input) advances one fixed step, and
// snapshot()/restore() save and load the whole state (used by the test bot).
import { CONFIG } from './config.js';
import { CAT, Box, PhysBall, Trampoline, Conveyor, Mover, FallingPlatform, Seesaw, Swing, Door, Button,
  Spikes, Saw, Laser, FallingBlock, Coin, Star, Checkpoint, outlined, rrect } from './objects.js';
import { Cube, Boss } from './enemies.js';
import { Ball } from './player.js';

const M = () => window.Matter;
const T = CONFIG.TILE, R = CONFIG.BALL_R;
const ALL = CAT.SOLID | CAT.PLAYER | CAT.ENEMY | CAT.OBJECT;
const SOLID_CH = '#=';

export class Level {
  // opts: { startAt: {x, y}, takenStars: [i], takenCoins: [i], cpIndex }
  constructor(data, index, opts = {}) {
    const { Engine, Events } = M();
    this.data = data; this.index = index; this.number = index + 1;
    this.worldIndex = Math.min(3, Math.floor(index / 5));
    this.world = CONFIG.WORLDS[this.worldIndex];
    this.isBoss = !!data.boss;
    this.engine = Engine.create({ enableSleeping: false });
    this.engine.gravity.y = this.world.gravity;
    this.engine.positionIterations = 8; this.engine.velocityIterations = 6; this.engine.constraintIterations = 4;
    this.t = 0;
    this.events = [];
    this.objects = []; this.enemies = []; this.hazards = []; this.coins = []; this.stars = []; this.checkpoints = [];
    this.conveyors = []; this.doors = []; this.buttons = []; this.waters = []; this.lavas = []; this.tiles = [];
    this.queryBodies = [];
    this.hints = data.hints || [];
    this.state = { won: false, dead: null, inWater: false, bossDown: false, cp: opts.cpIndex ?? -1 };

    this.parse(data.map);
    // stars / coins already collected before the last checkpoint stay collected
    (opts.takenStars || []).forEach(i => { if (this.stars[i]) this.stars[i].s.taken = true; });
    (opts.takenCoins || []).forEach(i => { if (this.coins[i]) this.coins[i].s.taken = true; });
    for (let i = 0; i <= this.state.cp; i++) if (this.checkpoints[i]) this.checkpoints[i].s.on = true;
    const start = opts.startAt || this.start;
    this.player = new Ball(this, start.x, start.y);

    Events.on(this.engine, 'collisionStart', e => this.onCollide(e.pairs, true));
    Events.on(this.engine, 'collisionActive', e => this.onCollide(e.pairs, false));
  }

  // ------------------------------------------------------------ building
  add(x) { M().Composite.add(this.engine.world, x); if (x.type === 'body' && x.label !== 'player' && x.label !== 'enemy' && x.label !== 'boss') this.queryBodies.push(x); }
  disable(b) { b.collisionFilter.mask = 0; b.collisionFilter.category = 0; if (!b.isStatic) M().Body.setStatic(b, true); }
  enable(b, cat) { b.collisionFilter.category = cat; b.collisionFilter.mask = ALL; if (b.isStatic) M().Body.setStatic(b, false); }
  emit(type, x, y, extra) { this.events.push({ type, x, y, ...(extra || {}) }); }

  cell(r, c) { const row = this.grid[r]; return row && c >= 0 && c < row.length ? row[c] : (r >= CONFIG.ROWS || c < 0 || c >= this.cols ? ' ' : ' '); }
  isSolidCell(r, c) { return SOLID_CH.includes(this.cell(r, c)); }

  parse(map) {
    const rows = map.slice(0, CONFIG.ROWS);
    while (rows.length < CONFIG.ROWS) rows.unshift('');
    this.cols = Math.max(...rows.map(r => r.length));
    this.grid = rows.map(r => r.padEnd(this.cols, ' ').split(''));
    this.width = this.cols * T; this.height = CONFIG.ROWS * T;
    const g = this.grid, Bodies = M().Bodies;
    const done = new Set();
    const key = (r, c) => r * 10000 + c;
    const runOf = (r, c, ch) => { let e = c; while (g[r][e + 1] === ch && !done.has(key(r, e + 1))) e++; return e; };

    // 1. solid terrain: merge horizontal runs, then stack identical runs vertically
    const runs = [];
    for (let r = 0; r < CONFIG.ROWS; r++) {
      for (let c = 0; c < this.cols; c++) {
        const ch = g[r][c];
        if (!SOLID_CH.includes(ch)) continue;
        const e = runOf(r, c, ch);
        runs.push({ r, c0: c, c1: e, ch, h: 1 });
        for (let k = c; k <= e; k++) done.add(key(r, k));
        c = e;
      }
    }
    const merged = [];
    for (const run of runs) {
      const above = merged.find(m => m.ch === run.ch && m.c0 === run.c0 && m.c1 === run.c1 && m.r + m.h === run.r && run.ch === '#');
      if (above) above.h++; else merged.push({ ...run });
    }
    for (const m of merged) {
      const w = (m.c1 - m.c0 + 1) * T, h = m.h * T;
      const b = Bodies.rectangle(m.c0 * T + w / 2, m.r * T + h / 2, w, h, { isStatic: true, label: 'solid', friction: 0.9, collisionFilter: { category: CAT.SOLID, mask: ALL } });
      this.add(b);
    }
    for (let r = 0; r < CONFIG.ROWS; r++) for (let c = 0; c < this.cols; c++) {
      const ch = g[r][c];
      if (SOLID_CH.includes(ch)) this.tiles.push({ r, c, ch, top: g[r - 1] ? g[r - 1][c] !== ch : true, left: g[r][c - 1] !== ch, right: g[r][c + 1] !== ch });
    }

    // 2. everything else
    let starI = 0;
    const seen = new Set();
    for (let r = 0; r < CONFIG.ROWS; r++) {
      for (let c = 0; c < this.cols; c++) {
        const ch = g[r][c], x = c * T, y = r * T;
        if (seen.has(key(r, c))) continue;
        const run = () => { let e = c; while (g[r][e + 1] === ch) e++; for (let k = c; k <= e; k++) seen.add(key(r, k)); return (e - c + 1); };
        switch (ch) {
          case 'P': this.start = { x: x + T / 2, y: y + T - R - 1 }; break;
          case 'B': this.objects.push(new Box(this, x, y)); break;
          case 'C': this.objects.push(new Box(this, x, y, true)); break;
          case 'O': this.objects.push(new PhysBall(this, x, y)); break;
          case 'T': this.objects.push(new Trampoline(this, x, y, run() * T)); break;
          case '>': case '<': this.objects.push(new Conveyor(this, x, y, run() * T, ch === '>' ? 1 : -1)); break;
          case 'M': this.objects.push(new Mover(this, x - T, y, T * 3, 'h')); break;
          case 'V': this.objects.push(new Mover(this, x - T, y, T * 3, 'v')); break;
          case 'F': this.objects.push(new FallingPlatform(this, x, y, run() * T)); break;
          case 'W': this.objects.push(new Seesaw(this, x, y)); break;
          case 'U': this.objects.push(new Swing(this, x, y)); break;
          case 'Y': this.objects.push(new FallingBlock(this, x, y, this.worldIndex === 1)); break;
          case 'b': { const bt = new Button(this, x, y); this.objects.push(bt); break; }
          case 'D': {
            let e = r; while (g[e + 1] && g[e + 1][c] === 'D') e++;
            for (let k = r; k <= e; k++) seen.add(key(k, c));
            this.objects.push(new Door(this, x, y, (e - r + 1) * T));
            break;
          }
          case '^': this.hazards.push(new Spikes(x, y, run() * T, true)); break;
          case 'v': this.hazards.push(new Spikes(x, y, run() * T, false)); break;
          case 'S': this.hazards.push(new Saw(x, y, false)); break;
          case 's': this.hazards.push(new Saw(x, y, true)); break;
          case 'l': this.hazards.push(new Laser(this, x, y)); break;
          case 'L': { const n = run(); this.lavas.push({ x, y, w: n * T, h: T, top: g[r - 1] && g[r - 1][c] !== 'L' }); break; }
          case '~': { const n = run(); this.waters.push({ x, y, w: n * T, h: T, top: g[r - 1] && g[r - 1][c] !== '~' }); break; }
          case 'o': this.coins.push(new Coin(x + T / 2, y + T / 2)); break;
          case '*': this.stars.push(new Star(x + T / 2, y + T / 2, starI++)); break;
          case 'K': this.checkpoints.push(new Checkpoint(x + T / 2, y + T)); break;
          case 'Z': this.flag = { x: x + T / 2, y: y + T, hidden: this.isBoss }; break;
          case 'e': case 'f': case 'j': case 'g': case 'x': this.enemies.push(new Cube(this, ch, x, y)); break;
          case 'H': this.boss = new Boss(this, x, y, this.worldIndex); this.enemies.push(this.boss); break;
        }
      }
    }
    // buttons are not bodies, doors are; keep the door list in left-to-right order
    this.doors.sort((a, b) => a.x - b.x);
  }

  // ------------------------------------------------------------ queries
  solidAt(x, y) {
    const r = Math.floor(y / T), c = Math.floor(x / T);
    if (this.isSolidCell(r, c)) return true;
    for (const b of this.queryBodies) {
      if (b.collisionFilter.mask === 0) continue;
      if (x < b.bounds.min.x || x > b.bounds.max.x || y < b.bounds.min.y || y > b.bounds.max.y) continue;
      if (M().Vertices.contains(b.vertices, { x, y })) return true;
    }
    return false;
  }
  inLava(x, y) { for (const l of this.lavas) if (x > l.x && x < l.x + l.w && y > l.y + 8 && y < l.y + l.h) return true; return false; }
  waterAt(x, y) { for (const w of this.waters) if (x > w.x && x < w.x + w.w && y > w.y + (w.top ? 10 : 0) && y < w.y + w.h) return true; return false; }
  conveyorUnder(x, y) { for (const c of this.conveyors) if (x > c.x && x < c.x + c.w && y > c.y - 4 && y < c.y + 10) return c; return null; }
  standsOn(a, b) { return a.position.y < b.position.y && Math.abs(a.position.x - b.position.x) < (b.bounds.max.x - b.bounds.min.x) / 2 + 10 && a.bounds.max.y > b.bounds.min.y - 3 && a.bounds.max.y < b.bounds.min.y + 6; }

  // ------------------------------------------------------------ collisions
  onCollide(pairs, start) {
    const p = this.player.body;
    for (const pair of pairs) {
      const a = pair.bodyA, b = pair.bodyB;
      if (a === p || b === p) {
        const o = a === p ? b : a;
        if (o.label === 'enemy' || o.label === 'boss') { this.pending.push({ type: 'enemy', o }); continue; }
        const below = pair.collision.supports.some(s => s && s.y > p.position.y + R * 0.5);
        if (below) this.player.contactGround = o;
        if (o.label === 'trampoline' && below) this.pending.push({ type: 'tramp', o });
        if (o.label === 'crate' && start && (p.velocity.y > 3.5 && p.position.y < o.position.y - T * 0.3 || p.speed > 7.5)) this.pending.push({ type: 'crate', o });
        if (o.label === 'fallblock' && o.plugin.obj.deadly() && o.position.y < p.position.y - R * 0.5) this.pending.push({ type: 'crushed' });
        continue;
      }
      if (!start) continue;
      // falling boxes / rocks / balls crush cubes and hurt bosses
      const enemy = a.label === 'enemy' || a.label === 'boss' ? a : b.label === 'enemy' || b.label === 'boss' ? b : null;
      const thing = enemy === a ? b : a;
      if (enemy && ['box', 'crate', 'ball', 'fallblock'].includes(thing.label) && thing.position.y < enemy.position.y && thing.velocity.y > 2.5) {
        this.pending.push({ type: 'crush', enemy, thing });
      }
    }
  }

  resolvePending() {
    const pl = this.player, p = pl.body, Body = M().Body;
    const done = new Set();
    for (const ev of this.pending) {
      if (this.state.dead) return;
      if (ev.type === 'enemy') {
        const obj = ev.o.plugin.obj;
        if (done.has(obj) || !obj.s.alive) continue;
        done.add(obj);
        const top = ev.o.bounds.min.y;
        const above = p.position.y < top - R * 0.25 && pl.s.lastVy > -1.5;
        if (obj.kind === 'boss') {
          if (above) { obj.hit(this); Body.setVelocity(p, { x: (p.position.x < ev.o.position.x ? -1 : 1) * 3, y: -CONFIG.STOMP_BOUNCE * 1.3 * this.world.jump }); pl.s.angryT = 25; }
          else if (obj.s.hurtT <= 0) this.hurt('boss');
        } else if (obj.spiky) this.hurt('spiky');
        else if (above) {
          obj.stomp(this);
          Body.setVelocity(p, { x: p.velocity.x, y: -CONFIG.STOMP_BOUNCE * this.world.jump });
          pl.s.angryT = 25; pl.s.coyote = 0;
        } else if (obj.s.hurtT <= 0) this.hurt('enemy');
      } else if (ev.type === 'tramp') {
        if (p.velocity.y > -6) {
          Body.setVelocity(p, { x: p.velocity.x, y: -CONFIG.TRAMPOLINE * this.world.jump });
          ev.o.plugin.obj.s.squash = 10; pl.s.coyote = 0;
          this.emit('bounce', p.position.x, p.position.y + R);
        }
      } else if (ev.type === 'crate') {
        const c = ev.o.plugin.obj;
        if (c.s.alive) { c.smash(this); Body.setVelocity(p, { x: p.velocity.x, y: Math.min(p.velocity.y, -4) }); }
      } else if (ev.type === 'crushed') this.hurt('rock');
      else if (ev.type === 'crush') {
        const obj = ev.enemy.plugin.obj;
        if (obj.kind === 'boss') obj.hit(this); else obj.kill(this, true);
      }
    }
  }

  hurt(reason) {
    if (this.state.dead || this.state.won) return;
    this.state.dead = reason;
    this.emit('dead', this.player.body.position.x, this.player.body.position.y, { reason });
  }

  bossDefeated() {
    this.state.bossDown = true;
    if (this.flag) { this.flag.hidden = false; this.emit('flag', this.flag.x, this.flag.y - T); }
  }

  // ------------------------------------------------------------ one fixed step
  step(input) {
    const st = this.state;
    if (st.won || st.dead) return;
    this.t++;
    const pl = this.player, p = pl.body, Body = M().Body;
    pl.contactGround = null;
    this.pending = [];

    // water: float slowly
    st.inWater = this.waterAt(p.position.x, p.position.y);
    pl.control(input, this);
    if (st.inWater) {
      Body.setVelocity(p, { x: p.velocity.x * 0.97, y: p.velocity.y * 0.9 });
      // slightly less than gravity: the ball sinks slowly, and holding jump swims up
      Body.applyForce(p, p.position, { x: 0, y: -0.001 * this.world.gravity * p.mass * 0.86 });
    }
    for (const o of this.objects) o.update(this);
    for (const e of this.enemies) e.update(this);
    this.pushBoxes(input);

    M().Engine.update(this.engine, CONFIG.STEP);

    pl.after(this);
    // conveyors push the ball
    if (pl.groundBody && pl.groundBody.label === 'conveyor') {
      const dir = pl.groundBody.plugin.obj.dir;
      Body.setVelocity(p, { x: p.velocity.x + (dir * CONFIG.CONVEYOR - p.velocity.x) * 0.06 + dir * 0.12, y: p.velocity.y });
    }
    this.resolvePending();
    if (st.dead) return;

    // traps
    const px = p.position.x, py = p.position.y;
    if (py > this.height + 60) return this.hurt('fall');
    if (this.inLava(px, py + R * 0.6)) return this.hurt('lava');
    for (const h of this.hazards) if (h.hits(px, py, R, this.t)) return this.hurt(h.kind);

    // pickups and markers
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (!c.s.taken && Math.abs(c.x - px) < 34 && Math.hypot(c.x - px, c.y - py) < R + 13) { c.s.taken = true; this.emit('coin', c.x, c.y, { i }); }
    }
    for (const s of this.stars) if (!s.s.taken && Math.hypot(s.x - px, s.y - py) < R + 16) { s.s.taken = true; this.emit('star', s.x, s.y, { i: s.i }); }
    this.checkpoints.forEach((cp, i) => {
      if (!cp.s.on && px > cp.x - 12 && Math.abs(py - (cp.y - T)) < T * 3) { cp.s.on = true; st.cp = i; this.emit('checkpoint', cp.x, cp.y - T * 2, { i }); }
    });
    if (this.flag && !this.flag.hidden && Math.abs(px - this.flag.x) < R + 14 && py > this.flag.y - T * 3.2 && py < this.flag.y + 4) {
      st.won = true; this.emit('win', this.flag.x, this.flag.y - T * 2);
    }
  }

  // Rolling into a box while on the ground slides it along (a light, steady push that feels good to control).
  pushBoxes(input) {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (!dir) return;
    const pb = this.player.body, p = pb.position, Body = M().Body;
    for (const o of this.objects) {
      if ((o.kind !== 'box' && o.kind !== 'crate') || !o.s.alive) continue;
      const b = o.body, dx = b.position.x - p.x;
      // beside the box (not on top of it) and rolling into it
      if (Math.sign(dx) !== dir || Math.abs(dx) > R + T / 2 + 5 || Math.abs(b.position.y - p.y) > T * 0.45) continue;
      Body.setVelocity(b, { x: b.velocity.x + (dir * 2.6 - b.velocity.x) * 0.35, y: b.velocity.y });
      // stop the ball from climbing up the box face: calm its spin and keep it next to the box
      Body.setAngularVelocity(pb, pb.angularVelocity * 0.6);
      if (pb.velocity.y < 0 && !this.player.s.jumping) Body.setVelocity(pb, { x: pb.velocity.x, y: 0 });
      if (Math.abs(pb.velocity.x) > Math.abs(b.velocity.x) + 0.6) Body.setVelocity(pb, { x: b.velocity.x + dir * 0.6, y: pb.velocity.y });
    }
  }

  addCoins(x, y, n) {
    for (let i = 0; i < n; i++) { const c = new Coin(x - 12 + i * 24, y - 10); this.coins.push(c); }
  }

  // ------------------------------------------------------------ snapshot / restore (test bot)
  snapshot() {
    const bodies = M().Composite.allBodies(this.engine.world).map(b => [b.position.x, b.position.y, b.angle, b.velocity.x, b.velocity.y, b.angularVelocity, b.isStatic, b.collisionFilter.mask, b.collisionFilter.category]);
    const ents = [...this.objects, ...this.enemies, ...this.coins, ...this.stars, ...this.checkpoints].map(o => JSON.stringify(o.s));
    return { bodies, ents, n: this.coins.length, t: this.t, st: JSON.stringify(this.state), ps: JSON.stringify(this.player.s), flagHidden: this.flag ? this.flag.hidden : null };
  }
  restore(sn) {
    const Body = M().Body;
    while (this.coins.length > sn.n) this.coins.pop();
    M().Composite.allBodies(this.engine.world).forEach((b, i) => {
      const v = sn.bodies[i];
      if (b.isStatic !== v[6]) Body.setStatic(b, v[6]);
      Body.setPosition(b, { x: v[0], y: v[1] });
      Body.setAngle(b, v[2]);
      if (!b.isStatic) { Body.setVelocity(b, { x: v[3], y: v[4] }); Body.setAngularVelocity(b, v[5]); }
      b.collisionFilter.mask = v[7]; b.collisionFilter.category = v[8];
    });
    [...this.objects, ...this.enemies, ...this.coins, ...this.stars, ...this.checkpoints].forEach((o, i) => { o.s = JSON.parse(sn.ents[i]); });
    this.t = sn.t; this.state = JSON.parse(sn.st); this.player.s = JSON.parse(sn.ps);
    if (this.flag) this.flag.hidden = sn.flagHidden;
    this.player.groundBody = null; this.player.contactGround = null;
    const pairs = this.engine.pairs;
    pairs.list.length = 0; pairs.collisionStart.length = 0; pairs.collisionActive.length = 0; pairs.collisionEnd.length = 0;
    for (const k in pairs.table) delete pairs.table[k];
    this.events.length = 0;
  }

  // ------------------------------------------------------------ drawing of terrain, liquids, markers
  draw(ctx, x0, x1, time) {
    const W = this.world;
    // liquids behind
    for (const w of this.waters) {
      if (w.x > x1 || w.x + w.w < x0) continue;
      ctx.fillStyle = 'rgba(60,160,255,0.42)';
      ctx.fillRect(w.x, w.y + (w.top ? 8 : 0), w.w, w.h - (w.top ? 8 : 0));
      if (w.top) { ctx.fillStyle = 'rgba(180,230,255,0.7)'; for (let x = w.x; x < w.x + w.w; x += 20) ctx.fillRect(x, w.y + 8 + Math.sin(time * 3 + x * 0.05) * 2, 14, 3); }
    }
    // terrain tiles
    const c0 = Math.max(0, Math.floor(x0 / T) - 1), c1 = Math.min(this.cols, Math.ceil(x1 / T) + 1);
    for (const tl of this.tiles) {
      if (tl.c < c0 || tl.c > c1) continue;
      const x = tl.c * T, y = tl.r * T;
      if (tl.ch === '=') {
        ctx.fillStyle = '#b87a3a'; ctx.fillRect(x, y, T, T * 0.5);
        ctx.fillStyle = '#d99a52'; ctx.fillRect(x, y, T, 5);
        ctx.strokeStyle = CONFIG.COLORS.outline; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + T, y); ctx.moveTo(x, y + T * 0.5); ctx.lineTo(x + T, y + T * 0.5);
        if (tl.left) { ctx.moveTo(x, y); ctx.lineTo(x, y + T * 0.5); }
        if (tl.right) { ctx.moveTo(x + T, y); ctx.lineTo(x + T, y + T * 0.5); }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(90,50,10,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + T / 2, y + 4); ctx.lineTo(x + T / 2, y + T * 0.5 - 3); ctx.stroke();
        continue;
      }
      const g = ctx.createLinearGradient(0, y, 0, y + T);
      g.addColorStop(0, W.ground); g.addColorStop(1, W.groundDark);
      ctx.fillStyle = g; ctx.fillRect(x, y, T + 0.5, T + 0.5);
      // pebbles / crystals
      const h = (tl.c * 7 + tl.r * 13) % 9;
      if (h < 3) { ctx.fillStyle = this.worldIndex === 1 ? 'rgba(94,242,255,0.55)' : 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.arc(x + 10 + h * 7, y + 14 + h * 5, 3 + h, 0, Math.PI * 2); ctx.fill(); }
      if (tl.top) {
        ctx.fillStyle = W.top; ctx.fillRect(x, y, T + 0.5, 11);
        ctx.fillStyle = W.topDark; ctx.fillRect(x, y + 9, T + 0.5, 4);
        if (this.worldIndex === 0) { ctx.fillStyle = W.top; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x + 7 + k * 13, y + 11, 5, 0, Math.PI); ctx.fill(); } }
      }
      ctx.strokeStyle = CONFIG.COLORS.outline; ctx.lineWidth = 3;
      ctx.beginPath();
      if (tl.top) { ctx.moveTo(x, y); ctx.lineTo(x + T, y); }
      if (tl.left) { ctx.moveTo(x, y); ctx.lineTo(x, y + T); }
      if (tl.right) { ctx.moveTo(x + T, y); ctx.lineTo(x + T, y + T); }
      if (this.grid[tl.r + 1] && this.grid[tl.r + 1][tl.c] !== '#') { ctx.moveTo(x, y + T); ctx.lineTo(x + T, y + T); }
      ctx.stroke();
    }
    // lava
    for (const l of this.lavas) {
      if (l.x > x1 || l.x + l.w < x0) continue;
      const g = ctx.createLinearGradient(0, l.y, 0, l.y + l.h);
      g.addColorStop(0, this.worldIndex === 2 ? '#8cff3a' : '#ffb020'); g.addColorStop(1, this.worldIndex === 2 ? '#2f9a1a' : '#e0301a');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(l.x, l.y + l.h);
      for (let x = l.x; x <= l.x + l.w; x += 8) ctx.lineTo(x, l.y + (l.top ? 10 + Math.sin(time * 4 + x * 0.08) * 3 : 0));
      ctx.lineTo(l.x + l.w, l.y + l.h); ctx.closePath(); ctx.fill();
      if (l.top) { ctx.fillStyle = 'rgba(255,255,200,0.6)'; for (let x = l.x + 6; x < l.x + l.w; x += 34) { ctx.beginPath(); ctx.arc(x + Math.sin(time * 2 + x) * 6, l.y + 18, 3, 0, Math.PI * 2); ctx.fill(); } }
    }
  }

  drawMarkers(ctx, x0, x1, time) {
    // checkpoints
    for (const cp of this.checkpoints) {
      if (cp.x < x0 - 60 || cp.x > x1 + 60) continue;
      ctx.fillStyle = '#e9ecf5'; ctx.fillRect(cp.x - 3, cp.y - T * 2.4, 6, T * 2.4);
      ctx.strokeStyle = CONFIG.COLORS.outline; ctx.lineWidth = 2; ctx.strokeRect(cp.x - 3, cp.y - T * 2.4, 6, T * 2.4);
      const wave = Math.sin(time * 5) * 4;
      ctx.beginPath(); ctx.moveTo(cp.x + 3, cp.y - T * 2.4); ctx.quadraticCurveTo(cp.x + 22, cp.y - T * 2.2 + wave, cp.x + 40, cp.y - T * 2.05);
      ctx.lineTo(cp.x + 3, cp.y - T * 1.6); ctx.closePath();
      outlined(ctx, cp.s.on ? '#55c43c' : '#ff4d4d', 2);
    }
    // finish flag
    const f = this.flag;
    if (f && !f.hidden && f.x > x0 - 100 && f.x < x1 + 100) {
      ctx.fillStyle = '#ffcc33'; ctx.fillRect(f.x - 4, f.y - T * 3.4, 8, T * 3.4);
      ctx.strokeStyle = CONFIG.COLORS.outline; ctx.lineWidth = 3; ctx.strokeRect(f.x - 4, f.y - T * 3.4, 8, T * 3.4);
      ctx.beginPath(); ctx.arc(f.x, f.y - T * 3.45, 8, 0, Math.PI * 2); outlined(ctx, '#ffcc33', 3);
      const wave = Math.sin(time * 6) * 5;
      ctx.beginPath(); ctx.moveTo(f.x + 4, f.y - T * 3.3);
      ctx.quadraticCurveTo(f.x + 34, f.y - T * 3.1 + wave, f.x + 64, f.y - T * 2.85);
      ctx.lineTo(f.x + 4, f.y - T * 2.2); ctx.closePath();
      ctx.save(); ctx.clip();
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { ctx.fillStyle = (i + j) % 2 ? '#1b1530' : '#ffffff'; ctx.fillRect(f.x + 4 + i * 11, f.y - T * 3.3 + j * 11, 11, 11); }
      ctx.restore();
      ctx.lineWidth = 3; ctx.strokeStyle = CONFIG.COLORS.outline; ctx.stroke();
    }
    // coins
    for (const c of this.coins) {
      if (c.s.taken || c.x < x0 || c.x > x1) continue;
      const w = Math.abs(Math.cos(time * 4 + c.x * 0.02));
      ctx.beginPath(); ctx.ellipse(c.x, c.y, 10 * w + 1.5, 11, 0, 0, Math.PI * 2); outlined(ctx, '#ffcc22', 2.5);
      ctx.fillStyle = '#fff3b0'; ctx.fillRect(c.x - 1.5 * w, c.y - 6, 3 * w, 12);
    }
    // stars
    for (const s of this.stars) {
      if (s.s.taken || s.x < x0 || s.x > x1) continue;
      const b = Math.sin(time * 3 + s.i) * 4, sc = 1 + Math.sin(time * 5 + s.i) * 0.06;
      ctx.save(); ctx.translate(s.x, s.y + b); ctx.rotate(Math.sin(time * 2) * 0.15); ctx.scale(sc, sc);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 7.5 : 17; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); outlined(ctx, CONFIG.COLORS.star, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-4, -5, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // hint signs
    for (const h of this.hints) {
      const x = h.c * T + T / 2, y = h.r * T;
      if (x < x0 - 200 || x > x1 + 200) continue;
      ctx.font = '600 17px Fredoka, sans-serif';
      const w = ctx.measureText(h.text).width + 26;
      ctx.fillStyle = '#7a4a1f'; ctx.fillRect(x - 3, y + 10, 6, T * 1.4);
      rrect(ctx, x - w / 2, y - 26, w, 36, 10); outlined(ctx, '#fff7e0', 3);
      ctx.fillStyle = '#3b2a1a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(h.text, x, y - 8);
    }
  }
}
