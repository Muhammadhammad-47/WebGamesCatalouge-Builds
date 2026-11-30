// NEON DASH RUSH: turns level data (levels-data.js) into walls, hazards and pickups.
// A level is a row of sections. Each section is a stretch of tunnel with its own ceiling (top) and floor (bot)
// heights, plus items placed at x offsets inside it.
import { CONFIG } from './config.js';
import { makeHazard } from './obstacles.js';

const H = CONFIG.WORLD_H;
const BUCKET = 200;

export class Level {
  constructor(data, index) {
    this.data = data;
    this.index = index;
    this.name = data.name;
    this.hint = data.hint || '';
    this.solids = [];      // {x, y, w, h, kind}
    this.hazards = [];
    this.coins = [];       // {x, y, taken}
    this.stars = [];       // {x, y, taken}
    this.checkpoints = []; // {x, y}
    this.magnets = [];     // coin magnet bonuses {x, y, taken}
    this.fast = [];        // {x0, x1, y0, y1}
    this.sections = [];

    // a calm run-up before the first section
    const secs = [{ len: 520, top: data.sections[0].top, bot: data.sections[0].bot, items: [] }, ...data.sections];
    let x = -520;
    for (const s of secs) {
      const sec = { x, len: s.len, top: s.top, bot: s.bot };
      this.sections.push(sec);
      this.solids.push({ x, y: -600, w: s.len, h: s.top + 600, kind: 'ceil' });
      this.solids.push({ x, y: s.bot, w: s.len, h: H - s.bot + 600, kind: 'floor' });
      for (const it of s.items || []) this.addItem(it, sec);
      x += s.len;
    }
    this.finishX = x;
    const last = secs[secs.length - 1];
    // open area after the finish gate
    const endSec = { x, len: 1600, top: Math.min(last.top, 120), bot: Math.max(last.bot, 480) };
    this.sections.push(endSec);
    this.solids.push({ x, y: -600, w: 1600, h: endSec.top + 600, kind: 'ceil' });
    this.solids.push({ x, y: endSec.bot, w: 1600, h: H - endSec.bot + 600, kind: 'floor' });
    this.finishTop = last.top; this.finishBot = last.bot;
    this.startY = (secs[0].top + secs[0].bot) / 2;

    this.index_ = new Map();
    const put = (list, o, x0, x1) => {
      for (let b = Math.floor(x0 / BUCKET); b <= Math.floor(x1 / BUCKET); b++) {
        const k = list + b;
        if (!this.index_.has(k)) this.index_.set(k, []);
        this.index_.get(k).push(o);
      }
    };
    this.solids.forEach(s => put('s', s, s.x, s.x + s.w));
    this.hazards.forEach(h => put('h', h, h.minX, h.maxX));
    this.buildPaths();
  }

  addItem(it, sec) {
    const [type, ...a] = it;
    if (type === 'blk') this.solids.push({ x: sec.x + a[0], y: a[1], w: a[2], h: a[3], kind: 'block' });
    else if (type === 'coin') {
      const [x, y, n = 1, dx = 50, dy = 0] = a;
      for (let i = 0; i < n; i++) {
        const cx = sec.x + x + i * dx, cy = y + i * dy;
        this.coins.push({ x: cx, y: cy, ox: cx, oy: cy, taken: false });   // ox/oy: home spot (magnets move coins)
      }
    } else if (type === 'star') this.stars.push({ x: sec.x + a[0], y: a[1], taken: false });
    else if (type === 'mag') this.magnets.push({ x: sec.x + a[0], y: a[1], taken: false, fixed: true });
    else if (type === 'cp') this.checkpoints.push({ x: sec.x + a[0], y: (sec.top + sec.bot) / 2 });
    else if (type === 'fast') this.fast.push({ x0: sec.x + a[0], x1: sec.x + a[0] + a[1], y0: sec.top, y1: sec.bot });
    else {
      const h = makeHazard(it, sec);
      if (h) this.hazards.push(h);
    }
  }

  near(kind, x0, x1) {
    const out = new Set();
    for (let b = Math.floor(x0 / BUCKET); b <= Math.floor(x1 / BUCKET); b++) {
      const l = this.index_.get(kind + b);
      if (l) for (const o of l) out.add(o);
    }
    return out;
  }

  inFast(x) {
    for (const f of this.fast) if (x >= f.x0 && x <= f.x1) return true;
    return false;
  }

  // ---------- drawing ----------
  buildPaths() {
    // ceiling outline: along the bottom edge of each ceiling piece, with vertical steps between them
    const ceil = new Path2D(), floor = new Path2D(), ceilFill = new Path2D(), floorFill = new Path2D();
    const secs = this.sections;
    ceil.moveTo(secs[0].x, secs[0].top); floor.moveTo(secs[0].x, secs[0].bot);
    ceilFill.moveTo(secs[0].x, -600); floorFill.moveTo(secs[0].x, H + 600);
    for (const s of secs) {
      ceil.lineTo(s.x, s.top); ceil.lineTo(s.x + s.len, s.top);
      floor.lineTo(s.x, s.bot); floor.lineTo(s.x + s.len, s.bot);
      ceilFill.lineTo(s.x, s.top); ceilFill.lineTo(s.x + s.len, s.top);
      floorFill.lineTo(s.x, s.bot); floorFill.lineTo(s.x + s.len, s.bot);
    }
    const end = secs[secs.length - 1];
    ceilFill.lineTo(end.x + end.len, -600); ceilFill.closePath();
    floorFill.lineTo(end.x + end.len, H + 600); floorFill.closePath();
    this.paths = { ceil, floor, ceilFill, floorFill };
  }

  drawWalls(ctx, x0, x1, t) {
    const C = CONFIG.COLORS;
    ctx.save();
    ctx.fillStyle = C.wallFill;
    ctx.fill(this.paths.ceilFill); ctx.fill(this.paths.floorFill);
    // inner grid texture on the solid parts
    ctx.save();
    ctx.clip(this.paths.ceilFill); this.wallGrid(ctx, x0, x1);
    ctx.restore();
    ctx.save();
    ctx.clip(this.paths.floorFill); this.wallGrid(ctx, x0, x1);
    ctx.restore();
    const pulse = 0.75 + Math.sin(t * 3) * 0.25;
    ctx.shadowColor = C.wall; ctx.shadowBlur = 18 * pulse;
    ctx.strokeStyle = C.wall; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.stroke(this.paths.ceil); ctx.stroke(this.paths.floor);
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
    ctx.stroke(this.paths.ceil); ctx.stroke(this.paths.floor);
    // floating blocks (they split the tunnel into branches)
    for (const b of this.solids) {
      if (b.kind !== 'block' || b.x > x1 || b.x + b.w < x0) continue;
      ctx.shadowColor = C.block; ctx.shadowBlur = 16 * pulse;
      ctx.fillStyle = 'rgba(255, 47, 214, 0.1)'; ctx.strokeStyle = C.block; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 8); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  }

  wallGrid(ctx, x0, x1) {
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)'; ctx.lineWidth = 1;
    ctx.beginPath();
    const s = 40;
    for (let x = Math.floor(x0 / s) * s; x < x1; x += s) { ctx.moveTo(x, -600); ctx.lineTo(x, H + 600); }
    for (let y = -600; y < H + 600; y += s) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
    ctx.stroke();
  }
}
