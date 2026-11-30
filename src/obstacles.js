// NEON DASH RUSH: hazards. Each one knows its reach (minX/maxX), whether it touches a circle at time t,
// and how to draw itself. Hitboxes are slightly forgiving (HIT_SCALE) so near misses feel fair.
import { CONFIG } from './config.js';

const HIT_SCALE = 0.78;
const C = CONFIG.COLORS;

// ---------- geometry ----------
export function segDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const u = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(px - (ax + vx * u), py - (ay + vy * u));
}

function pointInTri(px, py, t) {
  const [a, b, c] = t;
  const s = (p, q, r) => (p.x - r.x) * (q.y - r.y) - (q.x - r.x) * (p.y - r.y);
  const d1 = s({ x: px, y: py }, a, b), d2 = s({ x: px, y: py }, b, c), d3 = s({ x: px, y: py }, c, a);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

// circle vs triangle: centre inside, or close enough to an edge
function circleTri(px, py, r, t) {
  if (pointInTri(px, py, t)) return true;
  for (let i = 0; i < 3; i++) {
    const a = t[i], b = t[(i + 1) % 3];
    if (segDist(px, py, a.x, a.y, b.x, b.y) < r) return true;
  }
  return false;
}

// circle vs axis-aligned rectangle
function circleRect(px, py, r, x, y, w, h) {
  const cx = Math.max(x, Math.min(px, x + w)), cy = Math.max(y, Math.min(py, y + h));
  return (px - cx) * (px - cx) + (py - cy) * (py - cy) < r * r;
}

function glow(ctx, color, blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; }

// ---------- spikes: a row of triangles on a floor (pointing up) or a ceiling (pointing down) ----------
export class Spikes {
  constructor(x, surfaceY, w, side) {
    this.kind = 'spikes';
    const n = Math.max(1, Math.round(w / 26));
    const bw = w / n, h = 24, dir = side === 'floor' ? -1 : 1;
    this.tris = [];
    for (let i = 0; i < n; i++) {
      const x0 = x + i * bw;
      this.tris.push([{ x: x0, y: surfaceY }, { x: x0 + bw / 2, y: surfaceY + dir * h }, { x: x0 + bw, y: surfaceY }]);
    }
    this.minX = x; this.maxX = x + w;
  }
  hits(px, py, r) {
    for (const t of this.tris) if (circleTri(px, py, r * HIT_SCALE, t)) return true;
    return false;
  }
  draw(ctx) {
    ctx.save();
    glow(ctx, C.hazard, 12);
    ctx.fillStyle = 'rgba(255, 47, 109, 0.28)';
    ctx.strokeStyle = C.hazard; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const t of this.tris) { ctx.moveTo(t[0].x, t[0].y); ctx.lineTo(t[1].x, t[1].y); ctx.lineTo(t[2].x, t[2].y); }
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}

// ---------- saw blade: spins, optionally bobs up and down ----------
export class Saw {
  constructor(x, y, r, dy = 0, speed = 0, phase = 0) {
    this.kind = 'saw';
    Object.assign(this, { x, y, r, dy, speed, phase });
    this.minX = x - r; this.maxX = x + r;
  }
  pos(t) { return this.dy ? this.y + this.dy * Math.sin(this.speed * t + this.phase) : this.y; }
  hits(px, py, pr, t) { return Math.hypot(px - this.x, py - this.pos(t)) < this.r * 0.86 + pr * HIT_SCALE; }
  draw(ctx, t) {
    const y = this.pos(t), teeth = Math.max(8, Math.round(this.r / 3.2));
    ctx.save();
    if (this.dy) {              // the rail it rides on
      ctx.strokeStyle = 'rgba(255, 47, 109, 0.25)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(this.x, this.y - this.dy); ctx.lineTo(this.x, this.y + this.dy); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.translate(this.x, y); ctx.rotate(t * 7);
    glow(ctx, C.hazard, 16);
    ctx.fillStyle = 'rgba(255, 47, 109, 0.22)'; ctx.strokeStyle = C.hazard; ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2, rr = i % 2 ? this.r * 0.78 : this.r;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, this.r * 0.3, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

// ---------- spinning bar: rotates around its centre ----------
export class Bar {
  constructor(x, y, len, speed, phase = 0) {
    this.kind = 'bar';
    Object.assign(this, { x, y, len, speed, phase, th: 14 });
    this.minX = x - len / 2; this.maxX = x + len / 2;
  }
  ends(t) {
    const a = this.phase + this.speed * t, dx = Math.cos(a) * this.len / 2, dy = Math.sin(a) * this.len / 2;
    return [this.x - dx, this.y - dy, this.x + dx, this.y + dy];
  }
  hits(px, py, r, t) {
    const [ax, ay, bx, by] = this.ends(t);
    return segDist(px, py, ax, ay, bx, by) < this.th / 2 + r * HIT_SCALE;
  }
  draw(ctx, t) {
    const [ax, ay, bx, by] = this.ends(t);
    ctx.save();
    glow(ctx, C.block, 16);
    ctx.lineCap = 'round';
    ctx.strokeStyle = C.block; ctx.lineWidth = this.th;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(this.x, this.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

// ---------- moving block: slides up and down (or opens and closes in pairs) ----------
export class Mover {
  constructor(x, y, w, h, dy, speed, phase = 0) {
    this.kind = 'mover';
    Object.assign(this, { x, y, w, h, dy, speed, phase });
    this.minX = x; this.maxX = x + w;
  }
  top(t) { return this.y + this.dy * Math.sin(this.speed * t + this.phase); }
  hits(px, py, r, t) {
    const y = this.top(t), s = r * HIT_SCALE;
    return circleRect(px, py, s, this.x + 2, y + 2, this.w - 4, this.h - 4);
  }
  draw(ctx, t) {
    const y = this.top(t);
    ctx.save();
    glow(ctx, C.hazard, 14);
    ctx.fillStyle = 'rgba(255, 47, 109, 0.18)'; ctx.strokeStyle = C.hazard; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(this.x, y, this.w, this.h, 6); ctx.fill(); ctx.stroke();
    // warning stripes
    ctx.save(); ctx.clip();
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255, 47, 109, 0.45)'; ctx.lineWidth = 5;
    for (let s = -this.h; s < this.w + this.h; s += 16) { ctx.beginPath(); ctx.moveTo(this.x + s, y); ctx.lineTo(this.x + s + this.h, y + this.h); ctx.stroke(); }
    ctx.restore();
    ctx.restore();
  }
}

// ---------- laser: a vertical beam that switches on and off on a timer ----------
export class Laser {
  constructor(x, y1, y2, period, onFrac, phase = 0) {
    this.kind = 'laser';
    Object.assign(this, { x, y1, y2, period, onFrac, phase });
    this.minX = x - 10; this.maxX = x + 10;
  }
  // 'on' | 'warn' | 'off'
  state(t) {
    const u = (((t + this.phase) % this.period) + this.period) % this.period / this.period;
    if (u < this.onFrac) return 'on';
    if (u > 1 - 0.22) return 'warn';
    return 'off';
  }
  hits(px, py, r, t) {
    return this.state(t) === 'on' && Math.abs(px - this.x) < 4 + r * HIT_SCALE && py > this.y1 && py < this.y2;
  }
  draw(ctx, t) {
    const st = this.state(t);
    ctx.save();
    // emitters
    glow(ctx, C.laser, 10);
    ctx.fillStyle = '#2a0b1c'; ctx.strokeStyle = C.laser; ctx.lineWidth = 2;
    for (const yy of [this.y1, this.y2]) { ctx.beginPath(); ctx.roundRect(this.x - 10, yy - 7, 20, 14, 4); ctx.fill(); ctx.stroke(); }
    if (st === 'on') {
      const flick = 0.75 + Math.random() * 0.25;
      glow(ctx, C.laser, 22);
      ctx.strokeStyle = `rgba(255, 31, 75, ${flick})`; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(this.x, this.y1); ctx.lineTo(this.x, this.y2); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(this.x, this.y1); ctx.lineTo(this.x, this.y2); ctx.stroke();
    } else if (st === 'warn') {
      ctx.strokeStyle = 'rgba(255, 31, 75, 0.45)'; ctx.lineWidth = 2; ctx.setLineDash([5, 7]);
      ctx.beginPath(); ctx.moveTo(this.x, this.y1); ctx.lineTo(this.x, this.y2); ctx.stroke();
    }
    ctx.restore();
  }
}

export function makeHazard(h, sec) {
  const [type, ...a] = h;
  switch (type) {
    case 'spk': {
      const [x, w, side] = a;
      return new Spikes(sec.x + x, side === 'floor' ? sec.bot : sec.top, w, side);
    }
    case 'saw': return new Saw(sec.x + a[0], a[1], a[2], a[3], a[4], a[5]);
    case 'bar': return new Bar(sec.x + a[0], a[1], a[2], a[3], a[4]);
    case 'mov': return new Mover(sec.x + a[0], a[1], a[2], a[3], a[4], a[5], a[6]);
    case 'las': {
      // part: 'top' covers the upper half, 'bot' the lower half, 'full' the whole tunnel
      const [x, period, on, ph, part = 'full'] = a, mid = (sec.top + sec.bot) / 2;
      const y1 = part === 'bot' ? mid - 14 : sec.top, y2 = part === 'top' ? mid + 14 : sec.bot;
      return new Laser(sec.x + x, y1, y2, period, on, ph);
    }
  }
  return null;
}
