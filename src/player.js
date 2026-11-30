// NEON DASH RUSH: the player (a small glowing monster), its physics, and its skins.
import { CONFIG } from './config.js';

// Skins: colour, body shape, eyes and trail style. `price` in coins.
export const SKINS = [
  { id: 'zip',   name: 'Zip',    color: '#00f0ff', color2: '#7ffaff', shape: 'round',  eyes: 'big',     trail: 'line',    price: 0 },
  { id: 'blush', name: 'Blush',  color: '#ff4fd8', color2: '#ffb3ef', shape: 'round',  eyes: 'happy',   trail: 'dots',    price: 150 },
  { id: 'chomp', name: 'Chomp',  color: '#7dff3a', color2: '#c8ff9e', shape: 'square', eyes: 'angry',   trail: 'line',    price: 250 },
  { id: 'volt',  name: 'Volt',   color: '#ffe14d', color2: '#fff3a8', shape: 'tri',    eyes: 'cyclops', trail: 'sparks',  price: 350 },
  { id: 'boo',   name: 'Boo',    color: '#a77bff', color2: '#d9c7ff', shape: 'ghost',  eyes: 'sleepy',  trail: 'double',  price: 450 },
  { id: 'ember', name: 'Ember',  color: '#ff8a2a', color2: '#ffc58f', shape: 'drop',   eyes: 'angry',   trail: 'fire',    price: 600 },
  { id: 'frost', name: 'Frost',  color: '#bfe9ff', color2: '#ffffff', shape: 'star',   eyes: 'big',     trail: 'dots',    price: 750 },
  { id: 'toxic', name: 'Toxic',  color: '#3dff9a', color2: '#b5ffd8', shape: 'round',  eyes: 'visor',   trail: 'sparks',  price: 900 },
  { id: 'ruby',  name: 'Ruby',   color: '#ff3b5c', color2: '#ff9fb0', shape: 'square', eyes: 'visor',   trail: 'line',    price: 1100 },
  { id: 'void',  name: 'Void',   color: '#7a3cff', color2: '#22114d', shape: 'ghost',  eyes: 'cyclops', trail: 'double',  price: 1300 },
  { id: 'king',  name: 'Goldie', color: '#ffd23f', color2: '#fff1b0', shape: 'star',   eyes: 'happy',   trail: 'sparks',  price: 1600 },
  { id: 'prism', name: 'Prism',  color: '#ffffff', color2: '#ffffff', shape: 'round',  eyes: 'big',     trail: 'rainbow', price: 2000 },
];
export const skinById = id => SKINS.find(s => s.id === id) || SKINS[0];

export class Player {
  constructor(x, y) { this.reset(x, y); }

  reset(x, y) {
    this.x = x; this.y = y;
    this.vy = 0;
    this.boost = 1;          // speed multiplier from sliding
    this.slide = null;       // 'floor' | 'ceil' | null
    this.dead = false;
  }

  clone() {
    const p = new Player(this.x, this.y);
    p.vy = this.vy; p.boost = this.boost; p.slide = this.slide; p.dead = this.dead;
    return p;
  }

  speed(level) { return CONFIG.SPEED * this.boost * (level.inFast(this.x) ? CONFIG.FAST_ZONE : 1); }

  // One fixed physics step. Returns null, or what killed the player: 'crash' | 'spikes' | 'saw' | ...
  step(dt, hold, level, t) {
    const K = CONFIG, r = K.PLAYER_R;
    // vertical: accelerate toward the held / released direction
    // reversing (input pushes against the current motion) uses a stronger acceleration, so turns feel
    // responsive while starting and stopping stay smooth
    const want = hold ? -1 : 1;
    const reversing = this.vy * want < -20;
    const accel = reversing ? K.TURN_ACCEL : hold ? K.LIFT : K.GRAVITY;
    this.vy += want * accel * dt;
    this.vy = Math.max(-K.MAX_VY, Math.min(K.MAX_VY, this.vy));
    // forward speed: sliding builds a small boost, which fades after leaving the surface
    if (this.slide) this.boost += (K.SLIDE_BOOST - this.boost) * Math.min(1, K.SLIDE_GAIN * dt);
    else this.boost += (1 - this.boost) * Math.min(1, K.BOOST_DECAY * dt);
    this.x += this.speed(level) * dt;
    this.y += this.vy * dt;

    // walls: slide along floors and ceilings, crash into the front faces
    this.slide = null;
    for (const s of level.near('s', this.x - r, this.x + r)) {
      const top = s.y, bot = s.y + s.h;
      const cx = Math.max(s.x, Math.min(this.x, s.x + s.w)), cy = Math.max(top, Math.min(this.y, bot));
      const dx = this.x - cx, dy = this.y - cy;
      if (dx * dx + dy * dy >= r * r) continue;
      const fromSide = this.x < s.x;
      if (fromSide && this.y > top - r * 0.4 && this.y < bot + r * 0.4) return (this.dead = 'crash');
      if (this.y < (top + bot) / 2) { this.y = top - r; if (this.vy > 0) this.vy = 0; this.slide = 'floor'; }
      else { this.y = bot + r; if (this.vy < 0) this.vy = 0; this.slide = 'ceil'; }
    }
    if (this.y < -40 || this.y > K.WORLD_H + 40) return (this.dead = 'crash');

    for (const h of level.near('h', this.x - r - 4, this.x + r + 4)) {
      if (h.hits(this.x, this.y, r, t)) return (this.dead = h.kind);
    }
    return null;
  }
}

// ---------- drawing ----------
const RAINBOW = ['#ff3b5c', '#ff8a2a', '#ffe14d', '#7dff3a', '#00f0ff', '#a77bff'];

export function drawTrail(ctx, trail, skin, t) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const n = trail.length;
  if (skin.trail === 'dots' || skin.trail === 'sparks' || skin.trail === 'fire') {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i += 2) {
      const p = trail[i], k = i / n;
      const col = skin.trail === 'fire' ? (i % 4 ? '#ff8a2a' : '#ffe14d') : skin.color;
      const jitter = skin.trail === 'sparks' ? Math.sin(i * 12.9 + t * 30) * 5 : skin.trail === 'fire' ? Math.sin(i * 7 + t * 20) * 3 : 0;
      ctx.fillStyle = col; ctx.globalAlpha = k * 0.8;
      ctx.beginPath(); ctx.arc(p.x, p.y + jitter, 2 + k * (skin.trail === 'fire' ? 9 : 6), 0, Math.PI * 2); ctx.fill();
    }
  } else {
    const lines = skin.trail === 'double' ? [-5, 5] : [0];
    for (const off of lines) {
      for (let i = 1; i < n; i++) {
        const a = trail[i - 1], b = trail[i], k = i / n;
        ctx.strokeStyle = skin.trail === 'rainbow' ? RAINBOW[Math.floor(i / 3) % RAINBOW.length] : skin.color;
        ctx.globalAlpha = k * 0.9;
        ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10;
        ctx.lineWidth = 2 + k * 9;
        ctx.beginPath(); ctx.moveTo(a.x, a.y + off); ctx.lineTo(b.x, b.y + off); ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// Draws the monster centred at (0, 0) with radius r. `tilt` leans it with its vertical speed.
export function drawMonster(ctx, skin, r, t, tilt = 0, glowAmt = 1) {
  const col = skin.trail === 'rainbow' ? RAINBOW[Math.floor(t * 6) % RAINBOW.length] : skin.color;
  ctx.save();
  ctx.rotate(tilt);
  const squash = 1 + Math.sin(t * 14) * 0.04;
  ctx.scale(1 / squash, squash);
  ctx.shadowColor = col; ctx.shadowBlur = 22 * glowAmt;
  ctx.fillStyle = skin.id === 'void' ? skin.color2 : col;
  ctx.strokeStyle = skin.id === 'void' ? col : '#fff';
  ctx.lineWidth = skin.id === 'void' ? 3 : 1.5;
  ctx.beginPath();
  switch (skin.shape) {
    case 'square': ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.45); break;
    case 'tri': ctx.moveTo(r * 1.15, 0); ctx.lineTo(-r * 0.9, -r * 1.05); ctx.lineTo(-r * 0.9, r * 1.05); ctx.closePath(); break;
    case 'ghost':
      ctx.arc(0, -r * 0.1, r, Math.PI, 0);
      ctx.lineTo(r, r * 0.9);
      for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(r - (i + 0.5) * r / 2, r * (i % 2 ? 0.6 : 1.2), r - (i + 1) * r / 2, r * 0.9);
      ctx.closePath(); break;
    case 'drop': ctx.moveTo(-r * 1.25, 0); ctx.quadraticCurveTo(-r * 0.2, -r * 1.2, r * 0.6, -r * 0.75); ctx.arc(0, 0, r * 0.95, -0.9, 0.9); ctx.quadraticCurveTo(-r * 0.2, r * 1.2, -r * 1.25, 0); break;
    case 'star': for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.62 : r * 1.18; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); break;
    default: ctx.arc(0, 0, r, 0, Math.PI * 2);
  }
  ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  // shine
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.45, r * 0.28, r * 0.16, -0.5, 0, Math.PI * 2); ctx.fill();
  drawEyes(ctx, skin, r, t);
  ctx.restore();
}

function drawEyes(ctx, skin, r, t) {
  const blink = (t % 3.2) < 0.12;
  const ink = skin.id === 'void' ? '#fff' : '#14052b';
  const ex = r * 0.28, ey = -r * 0.08, er = r * 0.27;
  ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.lineCap = 'round';
  const eye = (x) => {
    if (blink) { ctx.beginPath(); ctx.moveTo(x - er, ey); ctx.lineTo(x + er, ey); ctx.stroke(); return; }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, ey, er, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(x + er * 0.35, ey, er * 0.55, 0, Math.PI * 2); ctx.fill();
  };
  switch (skin.eyes) {
    case 'cyclops':
      if (blink) { ctx.beginPath(); ctx.moveTo(r * 0.05, ey); ctx.lineTo(r * 0.65, ey); ctx.stroke(); }
      else { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 0.35, ey, er * 1.5, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(r * 0.5, ey, er * 0.7, 0, Math.PI * 2); ctx.fill(); }
      break;
    case 'visor':
      ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(-r * 0.15, ey - er * 0.8, r * 1.05, er * 1.6, er * 0.8); ctx.fill();
      ctx.fillStyle = skin.color; ctx.globalAlpha = 0.9; ctx.fillRect(r * 0.05 + ((t * 40) % (r * 0.6)), ey - 1.5, r * 0.25, 3); ctx.globalAlpha = 1;
      break;
    case 'happy':
      ctx.lineWidth = 2.4;
      for (const x of [ex - r * 0.18, ex + r * 0.42]) { ctx.beginPath(); ctx.arc(x, ey + er * 0.4, er * 0.75, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
      break;
    case 'sleepy':
      for (const x of [ex - r * 0.18, ex + r * 0.42]) { ctx.beginPath(); ctx.moveTo(x - er * 0.8, ey); ctx.quadraticCurveTo(x, ey + er * 0.9, x + er * 0.8, ey); ctx.stroke(); }
      break;
    case 'angry':
      eye(ex - r * 0.18); eye(ex + r * 0.42);
      ctx.strokeStyle = ink; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(ex - r * 0.45, ey - er * 1.4); ctx.lineTo(ex - r * 0.02, ey - er * 0.9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex + r * 0.72, ey - er * 1.4); ctx.lineTo(ex + r * 0.25, ey - er * 0.9); ctx.stroke();
      break;
    default:
      eye(ex - r * 0.18); eye(ex + r * 0.42);
  }
  // little mouth
  if (skin.eyes !== 'visor') {
    ctx.strokeStyle = ink; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(r * 0.2, r * 0.32, r * 0.16, 0.2, Math.PI - 0.2); ctx.stroke();
  }
}
