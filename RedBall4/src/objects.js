// BOUNCE HERO: physics objects, traps and pickups.
// Every object keeps its changing data in `this.s` (plain values) so the level can be snapshotted
// and restored (the test bot uses that to try many moves from the same moment).
import { CONFIG } from './config.js';

const M = () => window.Matter;
const T = CONFIG.TILE;
export const CAT = { SOLID: 1, PLAYER: 2, ENEMY: 4, OBJECT: 8, NONE: 0 };
const ALL = CAT.SOLID | CAT.PLAYER | CAT.ENEMY | CAT.OBJECT;

// shared drawing helpers: cartoon look, thick dark outline
export function outlined(ctx, fill, lw = 3) {
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = lw; ctx.strokeStyle = CONFIG.COLORS.outline; ctx.stroke();
}
export function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function staticRect(x, y, w, h, label, cat = CAT.SOLID) {
  return M().Bodies.rectangle(x + w / 2, y + h / 2, w, h, { isStatic: true, label, friction: 0.9, collisionFilter: { category: cat, mask: ALL } });
}
// a body that starts static but can be released (keeps its real mass for later)
function releasableRect(x, y, w, h, label, opts = {}) {
  const b = M().Bodies.rectangle(x + w / 2, y + h / 2, w, h, { label, friction: 0.9, collisionFilter: { category: CAT.SOLID, mask: ALL }, ...opts });
  M().Body.setStatic(b, true);
  return b;
}

// ---------------------------------------------------------------- pushable box
export class Box {
  constructor(lv, x, y, breakable = false) {
    this.kind = breakable ? 'crate' : 'box';
    this.body = M().Bodies.rectangle(x + T / 2, y + T / 2, T - 2, T - 2, {
      label: this.kind, density: 0.0008, friction: 0.12, frictionStatic: 0.15, frictionAir: 0.02, restitution: 0.02,
      collisionFilter: { category: CAT.OBJECT, mask: ALL },
    });
    this.body.plugin.obj = this;
    this.s = { alive: true };
    lv.add(this.body);
  }
  update(lv) {
    if (!this.s.alive) return;
    const b = this.body;
    if (lv.inLava(b.position.x, b.position.y + T * 0.3)) { lv.disable(b); this.s.alive = false; lv.emit('splash', b.position.x, b.position.y); return; }
    const conv = lv.conveyorUnder(b.position.x, b.position.y + T / 2 + 2);
    if (conv) M().Body.setVelocity(b, { x: b.velocity.x + (conv.dir * CONFIG.CONVEYOR * 0.8 - b.velocity.x) * 0.2, y: b.velocity.y });
    if (b.position.y > lv.height + 300) { lv.disable(b); this.s.alive = false; }
  }
  smash(lv) {           // crates break into coins
    if (!this.s.alive) return;
    this.s.alive = false;
    lv.disable(this.body);
    lv.emit('break', this.body.position.x, this.body.position.y);
    lv.addCoins(this.body.position.x, this.body.position.y, 2);
  }
  draw(ctx) {
    if (!this.s.alive) return;
    const b = this.body;
    ctx.save(); ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle);
    const h = (T - 2) / 2;
    rrect(ctx, -h, -h, h * 2, h * 2, 4);
    outlined(ctx, this.kind === 'crate' ? '#d9933f' : '#c27a3a');
    ctx.strokeStyle = 'rgba(80,40,10,0.65)'; ctx.lineWidth = 3;
    ctx.beginPath();
    if (this.kind === 'crate') { ctx.moveTo(-h + 4, -h + 4); ctx.lineTo(h - 4, h - 4); ctx.moveTo(h - 4, -h + 4); ctx.lineTo(-h + 4, h - 4); }
    else { ctx.rect(-h + 5, -h + 5, h * 2 - 10, h * 2 - 10); ctx.moveTo(-h + 5, 0); ctx.lineTo(h - 5, 0); }
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- loose ball
export class PhysBall {
  constructor(lv, x, y) {
    this.kind = 'ball';
    this.body = M().Bodies.circle(x + T / 2, y + T / 2, 15, { label: 'ball', density: 0.001, friction: 0.5, restitution: 0.6, collisionFilter: { category: CAT.OBJECT, mask: ALL } });
    this.s = { alive: true };
    lv.add(this.body);
  }
  update(lv) { if (this.body.position.y > lv.height + 300 && this.s.alive) { lv.disable(this.body); this.s.alive = false; } }
  draw(ctx) {
    if (!this.s.alive) return;
    const b = this.body;
    ctx.save(); ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle);
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); outlined(ctx, '#5ab2ff');
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 9, 0.3, 1.8); ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- trampoline
export class Trampoline {
  constructor(lv, x, y, w) {
    this.kind = 'trampoline';
    this.x = x; this.y = y + T * 0.55; this.w = w;
    this.body = staticRect(x, this.y, w, T * 0.45, 'trampoline');
    this.body.plugin.obj = this;
    this.s = { squash: 0 };
    lv.add(this.body);
  }
  update() { if (this.s.squash > 0) this.s.squash--; }
  draw(ctx) {
    const sq = this.s.squash / 10;
    ctx.save();
    rrect(ctx, this.x + 3, this.y + 4 + sq * 6, this.w - 6, T * 0.45 - 4 - sq * 6, 6); outlined(ctx, '#ff5fa2');
    ctx.fillStyle = '#ffd1e6'; ctx.fillRect(this.x + 8, this.y + 8 + sq * 6, this.w - 16, 4);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- conveyor belt
export class Conveyor {
  constructor(lv, x, y, w, dir) {
    this.kind = 'conveyor'; this.x = x; this.y = y; this.w = w; this.dir = dir;
    this.body = staticRect(x, y, w, T, 'conveyor');
    this.body.plugin.obj = this;
    this.s = {};
    lv.add(this.body);
    lv.conveyors.push(this);
  }
  update() {}
  draw(ctx, lv) {
    ctx.save();
    rrect(ctx, this.x, this.y + 4, this.w, T - 8, 14); outlined(ctx, '#3d4250');
    ctx.save(); ctx.clip();
    const off = ((lv.t * CONFIG.CONVEYOR * this.dir) % 24 + 24) % 24;
    ctx.strokeStyle = '#ffcc33'; ctx.lineWidth = 4;
    for (let x = this.x - 24 + off; x < this.x + this.w + 24; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, this.y + 12); ctx.lineTo(x + 8 * this.dir, this.y + T / 2); ctx.lineTo(x, this.y + T - 12); ctx.stroke();
    }
    ctx.restore();
    for (const ex of [this.x + 14, this.x + this.w - 14]) { ctx.beginPath(); ctx.arc(ex, this.y + T / 2, 9, 0, Math.PI * 2); outlined(ctx, '#9aa4b5', 2); }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- moving platform (horizontal or vertical)
export class Mover {
  constructor(lv, x, y, w, axis) {
    this.kind = 'mover'; this.axis = axis; this.w = w; this.h = T * 0.5;
    this.base = { x: x + w / 2, y: y + this.h / 2 };
    this.amp = T * 2.5; this.period = 240; this.phase = 0;
    this.body = M().Bodies.rectangle(this.base.x, this.base.y, w, this.h, { isStatic: true, label: 'mover', friction: 1, collisionFilter: { category: CAT.SOLID, mask: ALL } });
    this.body.plugin.obj = this;
    this.s = {};
    lv.add(this.body);
  }
  posAt(t) {
    const o = Math.sin((t / this.period) * Math.PI * 2 + this.phase) * this.amp;
    return this.axis === 'h' ? { x: this.base.x + o, y: this.base.y } : { x: this.base.x, y: this.base.y + o };
  }
  update(lv) {
    const p = this.posAt(lv.t), b = this.body;
    const dx = p.x - b.position.x, dy = p.y - b.position.y;
    M().Body.setPosition(b, p);
    // carry whatever stands on it
    if (lv.player.groundBody === b) M().Body.translate(lv.player.body, { x: dx, y: Math.min(0, dy) });
    for (const o of lv.objects) if (o.kind === 'box' && o.s.alive && lv.standsOn(o.body, b)) M().Body.translate(o.body, { x: dx, y: Math.min(0, dy) });
  }
  draw(ctx) {
    const b = this.body;
    rrect(ctx, b.position.x - this.w / 2, b.position.y - this.h / 2, this.w, this.h, 8); outlined(ctx, '#ffb43a');
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(b.position.x - this.w / 2 + 8, b.position.y - this.h / 2 + 4, this.w - 16, 4);
  }
}

// ---------------------------------------------------------------- falling platform
export class FallingPlatform {
  constructor(lv, x, y, w) {
    this.kind = 'falling'; this.w = w; this.h = T * 0.5; this.x0 = x; this.y0 = y;
    this.body = releasableRect(x, y, w, this.h, 'falling', { density: 0.002 });
    this.body.plugin.obj = this;
    this.s = { state: 'idle', timer: 0 };
    lv.add(this.body);
  }
  update(lv) {
    const s = this.s;
    if (s.state === 'idle' && lv.player.groundBody === this.body) { s.state = 'shake'; s.timer = 32; }
    else if (s.state === 'shake' && --s.timer <= 0) { s.state = 'fall'; M().Body.setStatic(this.body, false); }
    else if (s.state === 'fall' && this.body.position.y > lv.height + 200) { s.state = 'gone'; lv.disable(this.body); }
  }
  draw(ctx, lv) {
    if (this.s.state === 'gone') return;
    const b = this.body, sh = this.s.state === 'shake' ? Math.sin(lv.t * 2.3) * 2 : 0;
    ctx.save(); ctx.translate(b.position.x + sh, b.position.y); ctx.rotate(b.angle);
    rrect(ctx, -this.w / 2, -this.h / 2, this.w, this.h, 6); outlined(ctx, '#c9a26b');
    ctx.strokeStyle = 'rgba(90,60,20,0.6)'; ctx.lineWidth = 2;
    for (let x = -this.w / 2 + 20; x < this.w / 2; x += 20) { ctx.beginPath(); ctx.moveTo(x, -this.h / 2 + 3); ctx.lineTo(x - 4, this.h / 2 - 3); ctx.stroke(); }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- seesaw
export class Seesaw {
  constructor(lv, x, y) {
    this.kind = 'seesaw'; this.w = T * 5; this.h = T * 0.35;
    this.pivot = { x: x + T / 2, y: y + T / 2 };
    this.body = M().Bodies.rectangle(this.pivot.x, this.pivot.y, this.w, this.h, { label: 'seesaw', density: 0.002, friction: 0.9, collisionFilter: { category: CAT.SOLID, mask: ALL } });
    this.con = M().Constraint.create({ pointA: { ...this.pivot }, bodyB: this.body, pointB: { x: 0, y: 0 }, length: 0, stiffness: 1 });
    this.s = {};
    lv.add(this.body); lv.add(this.con);
  }
  update() {}
  draw(ctx) {
    const p = this.pivot, b = this.body;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 22, p.y + T * 1.5); ctx.lineTo(p.x + 22, p.y + T * 1.5); ctx.closePath(); outlined(ctx, '#8b95a8');
    ctx.save(); ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle);
    rrect(ctx, -this.w / 2, -this.h / 2, this.w, this.h, 6); outlined(ctx, '#e0a050');
    ctx.restore();
    ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); outlined(ctx, '#ffffff', 2);
  }
}

// ---------------------------------------------------------------- swinging platform on two ropes
export class Swing {
  constructor(lv, x, y) {
    this.kind = 'swing'; this.w = T * 3; this.h = T * 0.4; this.len = T * 3.2;
    const ax = x + T / 2, ay = y + T / 2;
    this.anchors = [{ x: ax - T, y: ay }, { x: ax + T, y: ay }];
    this.body = M().Bodies.rectangle(ax + T * 1.6, ay + this.len - 10, this.w, this.h, { label: 'swing', density: 0.003, friction: 1, frictionAir: 0.002, collisionFilter: { category: CAT.SOLID, mask: ALL } });
    this.cons = [-1, 1].map((k, i) => M().Constraint.create({ pointA: this.anchors[i], bodyB: this.body, pointB: { x: k * T, y: 0 }, length: this.len, stiffness: 0.9 }));
    this.s = {};
    lv.add(this.body); this.cons.forEach(c => lv.add(c));
  }
  update() {}
  draw(ctx) {
    const b = this.body;
    ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 3;
    this.cons.forEach((c, i) => {
      const p = M().Constraint.pointBWorld(c);
      ctx.beginPath(); ctx.moveTo(this.anchors[i].x, this.anchors[i].y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(this.anchors[i].x, this.anchors[i].y, 5, 0, Math.PI * 2); outlined(ctx, '#8b95a8', 2);
    });
    ctx.save(); ctx.translate(b.position.x, b.position.y); ctx.rotate(b.angle);
    rrect(ctx, -this.w / 2, -this.h / 2, this.w, this.h, 6); outlined(ctx, '#d08a3c');
    ctx.restore();
  }
}

// ---------------------------------------------------------------- button + door
export class Door {
  constructor(lv, x, y, h) {
    this.kind = 'door'; this.x = x; this.y = y; this.h = h;
    this.body = staticRect(x + 6, y, T - 12, h, 'door');
    this.s = { open: 0, opening: false };
    lv.add(this.body);
    lv.doors.push(this);
  }
  update(lv) {
    if (!this.s.opening || this.s.open >= 1) return;
    this.s.open = Math.min(1, this.s.open + 1 / 40);
    M().Body.setPosition(this.body, { x: this.x + T / 2, y: this.y + this.h / 2 - this.h * this.s.open });
    if (this.s.open >= 1) lv.disable(this.body);
  }
  draw(ctx) {
    if (this.s.open >= 1) return;
    const y = this.y - this.h * this.s.open;
    rrect(ctx, this.x + 6, y, T - 12, this.h, 4); outlined(ctx, '#7c5cff');
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let yy = y + 10; yy < y + this.h - 6; yy += 22) ctx.fillRect(this.x + 12, yy, T - 24, 8);
  }
}
export class Button {
  constructor(lv, x, y) {
    this.kind = 'button'; this.x = x; this.y = y + T * 0.72; this.w = T;
    this.s = { pressed: false };
    lv.buttons.push(this);
  }
  update(lv) {
    if (this.s.pressed) return;
    const hit = (px, py, r) => px > this.x - r && px < this.x + this.w + r && py + r > this.y - 6 && py - r < this.y + T * 0.3;
    const p = lv.player.body.position;
    let on = hit(p.x, p.y, CONFIG.BALL_R);
    for (const o of lv.objects) if (!on && (o.kind === 'box' || o.kind === 'crate') && o.s.alive && hit(o.body.position.x, o.body.position.y, T / 2)) on = true;
    if (!on) return;
    this.s.pressed = true;
    lv.emit('button', this.x + T / 2, this.y);
    // opens the nearest door to the right (or left if there is none)
    const right = lv.doors.filter(d => d.x > this.x).sort((a, b) => a.x - b.x)[0];
    const door = right || lv.doors.slice().sort((a, b) => Math.abs(a.x - this.x) - Math.abs(b.x - this.x))[0];
    if (door) door.s.opening = true;
  }
  draw(ctx) {
    const dn = this.s.pressed ? 6 : 0;
    rrect(ctx, this.x + 8, this.y - 6 + dn, this.w - 16, 10 - dn * 0.5, 4); outlined(ctx, this.s.pressed ? '#7dff6a' : '#ff4d4d', 2);
    rrect(ctx, this.x + 2, this.y + 3, this.w - 4, 8, 3); outlined(ctx, '#5d6675', 2);
  }
}

// ---------------------------------------------------------------- hazards (no bodies, checked by shape)
export class Spikes {
  constructor(x, y, w, up) { this.kind = 'spikes'; this.up = up; this.x = x; this.w = w; this.y = up ? y + T * 0.45 : y; this.h = T * 0.55; this.s = {}; }
  hits(px, py, r) {
    const k = r * 0.75;
    return px + k > this.x + 4 && px - k < this.x + this.w - 4 && py + k > this.y + (this.up ? 6 : 0) && py - k < this.y + this.h - (this.up ? 0 : 6);
  }
  update() {}
  draw(ctx) {
    const n = Math.round(this.w / (T / 2));
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x0 = this.x + i * (this.w / n), x1 = x0 + this.w / n;
      if (this.up) { ctx.moveTo(x0, this.y + this.h); ctx.lineTo((x0 + x1) / 2, this.y); ctx.lineTo(x1, this.y + this.h); }
      else { ctx.moveTo(x0, this.y); ctx.lineTo((x0 + x1) / 2, this.y + this.h); ctx.lineTo(x1, this.y); }
    }
    outlined(ctx, '#e9ecf5', 2.5);
  }
}

export class Saw {
  constructor(x, y, moving) {
    this.kind = 'saw'; this.cx = x + T / 2; this.cy = y + T / 2; this.r = T * 0.85; this.moving = moving; this.s = {};
  }
  pos(t) { return { x: this.cx + (this.moving ? Math.sin(t / 50) * T * 2 : 0), y: this.cy }; }
  hits(px, py, r, t) { const p = this.pos(t); return Math.hypot(px - p.x, py - p.y) < this.r * 0.8 + r * 0.8; }
  update() {}
  draw(ctx, lv) {
    const p = this.pos(lv.t), teeth = 14;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(lv.t * 0.25);
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) { const a = (i / (teeth * 2)) * Math.PI * 2, rr = i % 2 ? this.r * 0.78 : this.r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); outlined(ctx, '#cfd6e6', 3);
    ctx.beginPath(); ctx.arc(0, 0, this.r * 0.3, 0, Math.PI * 2); outlined(ctx, '#ff5a3c', 2);
    ctx.restore();
  }
}

export class Laser {
  constructor(lv, x, y) {
    this.kind = 'laser'; this.x = x + T / 2; this.y = y + T * 0.6;
    let r = Math.floor(y / T) + 1;
    while (r < CONFIG.ROWS && !lv.isSolidCell(r, Math.floor(x / T))) r++;
    this.y2 = r * T;
    this.period = 150; this.on = 62; this.phase = (Math.floor(x / T) * 37) % 150;
    this.s = {};
  }
  state(t) { const u = (t + this.phase) % this.period; return u < this.on ? 'on' : u > this.period - 34 ? 'warn' : 'off'; }
  hits(px, py, r, t) { return this.state(t) === 'on' && Math.abs(px - this.x) < 5 + r * 0.75 && py > this.y && py < this.y2; }
  update() {}
  draw(ctx, lv) {
    const st = this.state(lv.t);
    rrect(ctx, this.x - 14, this.y - T * 0.6, 28, T * 0.6, 4); outlined(ctx, '#5d6675', 2);
    ctx.beginPath(); ctx.arc(this.x, this.y - 4, 5, 0, Math.PI * 2); ctx.fillStyle = st === 'off' ? '#552' : '#ff3355'; ctx.fill();
    if (st === 'on') {
      ctx.save(); ctx.shadowColor = '#ff2255'; ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255,40,90,0.9)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x, this.y2); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.restore();
    } else if (st === 'warn' && Math.floor(lv.t / 5) % 2) {
      ctx.strokeStyle = 'rgba(255,40,90,0.45)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(this.x, this.y2); ctx.stroke(); ctx.setLineDash([]);
    }
  }
}

// ---------------------------------------------------------------- falling block / rock: drops when you pass under it
export class FallingBlock {
  constructor(lv, x, y, rock) {
    this.kind = 'fallblock'; this.rock = rock; this.x = x; this.y = y;
    this.body = releasableRect(x + 2, y + 2, T - 4, T - 4, 'fallblock', { density: 0.004, friction: 0.8 });
    this.body.plugin.obj = this;
    this.s = { state: 'idle', timer: 0 };
    lv.add(this.body);
  }
  update(lv) {
    const s = this.s, p = lv.player.body.position;
    if (s.state === 'idle' && Math.abs(p.x - (this.x + T / 2)) < T * 1.6 && p.y > this.y) { s.state = 'shake'; s.timer = 18; }
    else if (s.state === 'shake' && --s.timer <= 0) { s.state = 'fall'; M().Body.setStatic(this.body, false); }
    else if (s.state === 'fall' && this.body.speed < 0.2 && this.body.position.y > this.y + T) s.state = 'rest';
  }
  deadly() { return this.s.state === 'fall' && this.body.velocity.y > 2.5; }
  draw(ctx, lv) {
    const b = this.body, sh = this.s.state === 'shake' ? Math.sin(lv.t * 2.5) * 2 : 0;
    ctx.save(); ctx.translate(b.position.x + sh, b.position.y); ctx.rotate(b.angle);
    const h = (T - 4) / 2;
    if (this.rock) { ctx.beginPath(); ctx.moveTo(-h, -h * 0.4); ctx.lineTo(-h * 0.4, -h); ctx.lineTo(h * 0.6, -h); ctx.lineTo(h, -h * 0.2); ctx.lineTo(h * 0.7, h); ctx.lineTo(-h * 0.8, h); ctx.closePath(); outlined(ctx, '#7a6d8f'); }
    else { rrect(ctx, -h, -h, h * 2, h * 2, 3); outlined(ctx, '#8a8fa0'); ctx.fillStyle = '#ffcc33'; ctx.fillRect(-h + 4, -h + 4, h * 2 - 8, 6); }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- pickups and markers
export class Coin { constructor(x, y) { this.kind = 'coin'; this.x = x; this.y = y; this.s = { taken: false }; } }
export class Star { constructor(x, y, i) { this.kind = 'star'; this.x = x; this.y = y; this.i = i; this.s = { taken: false }; } }
export class Checkpoint { constructor(x, y) { this.kind = 'checkpoint'; this.x = x; this.y = y; this.s = { on: false }; } }
