// BOUNCE HERO: monster cubes and bosses.
import { CONFIG } from './config.js';
import { CAT, outlined, rrect } from './objects.js';

const M = () => window.Matter;
const T = CONFIG.TILE;
const ALL = CAT.SOLID | CAT.PLAYER | CAT.ENEMY | CAT.OBJECT;

// e slow, f fast, j jumping, g big (2 stomps), x spiky (can't be stomped)
const TYPES = {
  e: { size: T * 0.92, speed: 1.1, hp: 1, color: '#2a2438' },
  f: { size: T * 0.85, speed: 2.4, hp: 1, color: '#3a1f4f' },
  j: { size: T * 0.85, speed: 1.0, hp: 1, color: '#1f3a4f', jumps: true },
  g: { size: T * 1.5, speed: 0.8, hp: 2, color: '#24203a' },
  x: { size: T * 0.92, speed: 1.0, hp: 1, color: '#4a1f2a', spiky: true },
};

export class Cube {
  constructor(lv, type, x, y, minion = false) {
    const k = TYPES[type];
    this.kind = 'enemy'; this.type = type; this.size = k.size; this.speed = k.speed; this.color = k.color;
    this.spiky = !!k.spiky; this.jumps = !!k.jumps; this.minion = minion;
    this.body = M().Bodies.rectangle(x + T / 2, y + T - k.size / 2, k.size, k.size, {
      label: 'enemy', friction: 0, frictionStatic: 0, frictionAir: 0.01, restitution: 0, density: 0.002,
      collisionFilter: { category: CAT.ENEMY, mask: ALL },
    });
    M().Body.setInertia(this.body, Infinity);
    this.body.plugin.obj = this;
    this.s = { alive: !minion, hp: k.hp, dir: -1, jumpT: 60 + ((x / T) | 0) * 7 % 50, squash: 0, hurtT: 0 };
    lv.add(this.body);
    if (minion) lv.disable(this.body);
  }

  update(lv) {
    const s = this.s, b = this.body;
    if (s.squash > 0) s.squash--;
    if (s.hurtT > 0) s.hurtT--;
    if (!s.alive) return;
    if (b.position.y > lv.height + 200 || lv.inLava(b.position.x, b.position.y + this.size / 2 - 4)) { this.kill(lv, false); return; }
    const half = this.size / 2, front = b.position.x + s.dir * (half + 3);
    const grounded = lv.solidAt(b.position.x, b.position.y + half + 4) || lv.solidAt(b.position.x - half + 2, b.position.y + half + 4) || lv.solidAt(b.position.x + half - 2, b.position.y + half + 4);
    // turn at walls, and at ledges (only while standing)
    if (lv.solidAt(front, b.position.y) || lv.solidAt(front, b.position.y - half + 4)) s.dir *= -1;
    else if (grounded && !lv.solidAt(front + s.dir * 2, b.position.y + half + 8)) s.dir *= -1;
    M().Body.setVelocity(b, { x: s.dir * this.speed, y: b.velocity.y });
    if (this.jumps && grounded && --s.jumpT <= 0) { s.jumpT = 90; M().Body.setVelocity(b, { x: b.velocity.x, y: -8.5 * lv.world.jump }); }
  }

  // returns true if the cube died
  stomp(lv) {
    const s = this.s;
    if (s.hurtT > 0) return false;
    s.hp--; s.squash = 12; s.hurtT = 12;
    if (s.hp <= 0) { this.kill(lv, true); return true; }
    lv.emit('stomp', this.body.position.x, this.body.position.y - this.size / 2);
    return false;
  }

  kill(lv, stomped) {
    if (!this.s.alive) return;
    this.s.alive = false;
    lv.disable(this.body);
    lv.emit(stomped ? 'squash' : 'poof', this.body.position.x, this.body.position.y, { color: this.color, size: this.size });
  }

  spawnAt(lv, x, y, dir) {        // minions spawned by a boss
    this.s.alive = true; this.s.hp = 1; this.s.dir = dir;
    lv.enable(this.body, CAT.ENEMY);
    M().Body.setPosition(this.body, { x, y });
    M().Body.setVelocity(this.body, { x: dir * 2, y: -4 });
  }

  draw(ctx, lv) {
    if (!this.s.alive) return;
    const b = this.body, h = this.size / 2, sq = this.s.squash / 12;
    ctx.save();
    ctx.translate(b.position.x, b.position.y + h);
    ctx.scale(1 + sq * 0.3, 1 - sq * 0.35);
    ctx.translate(0, -h);
    if (this.spiky) {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const x0 = -h + (i * h * 2) / 4;
        ctx.moveTo(x0, -h + 1); ctx.lineTo(x0 + h / 4, -h - 11); ctx.lineTo(x0 + h / 2, -h + 1);
      }
      outlined(ctx, '#e9ecf5', 2);
    }
    rrect(ctx, -h, -h, h * 2, h * 2, h * 0.25); outlined(ctx, this.color, 3);
    // light rim so dark cubes stay visible in the caves and on the moon
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    rrect(ctx, -h + 3, -h + 3, h * 2 - 6, h * 2 - 6, h * 0.2); ctx.stroke();
    // angry face looking where it walks
    const ex = this.s.dir * h * 0.12, ey = -h * 0.12, er = h * 0.22;
    ctx.fillStyle = '#fff';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(ex + sx * h * 0.38, ey, er, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ff3355';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(ex + sx * h * 0.38 + this.s.dir * er * 0.3, ey, er * 0.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, h * 0.1); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex - h * 0.66, ey - er * 1.4); ctx.lineTo(ex - h * 0.14, ey - er * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex + h * 0.66, ey - er * 1.4); ctx.lineTo(ex + h * 0.14, ey - er * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex - h * 0.3, h * 0.45); ctx.lineTo(ex + h * 0.3, h * 0.45); ctx.stroke();
    if (this.type === 'g' && this.s.hp === 1) { ctx.strokeStyle = '#ffcc33'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-h * 0.6, -h * 0.6); ctx.lineTo(-h * 0.2, -h * 0.9); ctx.stroke(); }
    ctx.restore();
  }
}

// ---------------------------------------------------------------- boss: a giant cube with attack patterns
// pattern: walk toward you, then pick an attack. Charge (dash), Pound (big jump, shockwave on landing),
// Spawn (throws out two small cubes). Stomp its head or drop a box on it.
export class Boss {
  constructor(lv, x, y, worldIndex) {
    this.kind = 'boss';
    this.size = T * 2.6;
    this.maxHp = [3, 4, 4, 5][worldIndex] || 3;
    this.color = ['#2a2438', '#5a1f1f', '#3d4250', '#2b2f66'][worldIndex] || '#2a2438';
    this.name = ['KING CUBE', 'MAGMA CUBE', 'MECHA CUBE', 'COSMIC CUBE'][worldIndex] || 'BIG CUBE';
    this.attacks = [['charge', 'pound'], ['charge', 'pound', 'pound'], ['charge', 'spawn', 'pound'], ['charge', 'pound', 'spawn']][worldIndex] || ['charge'];
    this.body = M().Bodies.rectangle(x + T / 2, y + T - this.size / 2, this.size, this.size, {
      label: 'boss', friction: 0, frictionStatic: 0, frictionAir: 0.01, density: 0.004,
      collisionFilter: { category: CAT.ENEMY, mask: ALL },
    });
    M().Body.setInertia(this.body, Infinity);
    this.body.plugin.obj = this;
    this.minions = [0, 1, 2].map(() => new Cube(lv, 'e', x, y, true));
    lv.enemies.push(...this.minions);
    this.s = { alive: true, hp: this.maxHp, mode: 'walk', timer: 150, dir: -1, hurtT: 0, attack: 0, shake: 0, air: false };
    lv.add(this.body);
  }

  update(lv) {
    const s = this.s, b = this.body, h = this.size / 2;
    if (s.hurtT > 0) s.hurtT--;
    if (s.shake > 0) s.shake--;
    if (!s.alive) return;
    const p = lv.player.body.position;
    const grounded = lv.solidAt(b.position.x, b.position.y + h + 4) || lv.solidAt(b.position.x - h + 4, b.position.y + h + 4) || lv.solidAt(b.position.x + h - 4, b.position.y + h + 4);
    const toward = p.x < b.position.x ? -1 : 1;
    const wall = lv.solidAt(b.position.x + s.dir * (h + 4), b.position.y);
    s.timer--;
    switch (s.mode) {
      case 'walk':
        s.dir = toward;
        M().Body.setVelocity(b, { x: wall ? 0 : s.dir * 1.2, y: b.velocity.y });
        if (s.timer <= 0) { s.mode = 'tell'; s.timer = 40; s.attack = (s.attack + 1) % this.attacks.length; }
        break;
      case 'tell':                     // shakes before attacking (fair warning)
        M().Body.setVelocity(b, { x: 0, y: b.velocity.y });
        if (s.timer <= 0) {
          const a = this.attacks[s.attack];
          s.dir = toward;
          if (a === 'charge') { s.mode = 'charge'; s.timer = 70; }
          else if (a === 'pound') { s.mode = 'pound'; s.timer = 120; s.air = true; M().Body.setVelocity(b, { x: toward * 3.2, y: -11 * lv.world.jump }); }
          else { s.mode = 'walk'; s.timer = 160; this.spawn(lv); }
        }
        break;
      case 'charge':
        M().Body.setVelocity(b, { x: s.dir * 5.6, y: b.velocity.y });
        if (wall || s.timer <= 0) { s.mode = 'walk'; s.timer = 150; if (wall) { s.shake = 20; lv.emit('thud', b.position.x + s.dir * h, b.position.y); } }
        break;
      case 'pound':
        if (s.air && b.velocity.y > 0 && grounded) {
          s.air = false; s.shake = 24;
          lv.emit('pound', b.position.x, b.position.y + h);
          // shockwave hurts if you are on the ground nearby
          if (lv.player.grounded() && Math.abs(p.x - b.position.x) < h + T * 3) lv.hurt('shockwave');
          s.mode = 'walk'; s.timer = 150;
        }
        if (s.timer <= 0) { s.mode = 'walk'; s.timer = 150; s.air = false; }
        break;
    }
  }

  spawn(lv) {
    let n = 0;
    for (const m of this.minions) {
      if (m.s.alive || n >= 2) continue;
      const dir = n === 0 ? -1 : 1;
      m.spawnAt(lv, this.body.position.x + dir * this.size * 0.4, this.body.position.y - this.size / 2 - T * 0.5, dir);
      n++;
    }
    if (n) lv.emit('spawn', this.body.position.x, this.body.position.y - this.size / 2);
  }

  hit(lv) {
    const s = this.s;
    if (s.hurtT > 0 || !s.alive) return false;
    s.hp--; s.hurtT = 70; s.shake = 16;
    lv.emit('bosshit', this.body.position.x, this.body.position.y - this.size / 2);
    if (s.hp <= 0) {
      s.alive = false;
      lv.disable(this.body);
      this.minions.forEach(m => m.kill(lv, false));
      lv.emit('bossdown', this.body.position.x, this.body.position.y, { color: this.color, size: this.size });
      lv.bossDefeated();
    } else { s.mode = 'walk'; s.timer = 100; }
    return true;
  }

  draw(ctx, lv) {
    if (!this.s.alive) return;
    const b = this.body, h = this.size / 2, s = this.s;
    const blink = s.hurtT > 0 && Math.floor(s.hurtT / 5) % 2;
    const sh = s.shake ? Math.sin(lv.t * 3) * 3 : 0;
    ctx.save();
    ctx.translate(b.position.x + sh, b.position.y);
    if (s.mode === 'tell') ctx.translate(Math.sin(lv.t * 2.5) * 3, 0);
    // crown
    ctx.beginPath(); ctx.moveTo(-h * 0.6, -h); ctx.lineTo(-h * 0.6, -h - 26); ctx.lineTo(-h * 0.3, -h - 10); ctx.lineTo(0, -h - 32); ctx.lineTo(h * 0.3, -h - 10); ctx.lineTo(h * 0.6, -h - 26); ctx.lineTo(h * 0.6, -h); ctx.closePath();
    outlined(ctx, '#ffcc33', 3);
    rrect(ctx, -h, -h, h * 2, h * 2, h * 0.18); outlined(ctx, blink ? '#ffffff' : this.color, 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 3;
    rrect(ctx, -h + 5, -h + 5, h * 2 - 10, h * 2 - 10, h * 0.15); ctx.stroke();
    const ex = s.dir * h * 0.1, ey = -h * 0.15;
    ctx.fillStyle = '#fff';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(ex + sx * h * 0.38, ey, h * 0.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = s.mode === 'tell' || s.mode === 'charge' ? '#ffcc00' : '#ff3355';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(ex + sx * h * 0.38 + s.dir * 5, ey, h * 0.1, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex - h * 0.7, ey - h * 0.35); ctx.lineTo(ex - h * 0.15, ey - h * 0.18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ex + h * 0.7, ey - h * 0.35); ctx.lineTo(ex + h * 0.15, ey - h * 0.18); ctx.stroke();
    // jagged mouth
    ctx.beginPath(); ctx.moveTo(-h * 0.45, h * 0.42);
    for (let i = 1; i <= 6; i++) ctx.lineTo(-h * 0.45 + i * h * 0.15, h * 0.42 + (i % 2 ? -10 : 0));
    ctx.stroke();
    ctx.restore();
  }
}
