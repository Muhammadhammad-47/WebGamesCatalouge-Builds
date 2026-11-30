// BOUNCE HERO: the player ball, its controls and its looks.
import { CONFIG } from './config.js';
import { CAT } from './objects.js';

const M = () => window.Matter;
const R = CONFIG.BALL_R;

// Ball skins: base colour + a pattern drawn on the rolling ball. `price` in coins.
export const SKINS = [
  { id: 'red', name: 'Red Hero', color: '#ff3b3b', dark: '#c0182a', pattern: 'shine', price: 0 },
  { id: 'blue', name: 'Blue Blaze', color: '#3b8bff', dark: '#1d4fc4', pattern: 'shine', price: 60 },
  { id: 'green', name: 'Lime Zoom', color: '#4cd94c', dark: '#219a2d', pattern: 'shine', price: 90 },
  { id: 'soccer', name: 'Soccer', color: '#ffffff', dark: '#b9c0cc', pattern: 'soccer', price: 140 },
  { id: 'basket', name: 'Hoops', color: '#ff8a2a', dark: '#c45a10', pattern: 'basket', price: 180 },
  { id: 'melon', name: 'Melon', color: '#3fbf5a', dark: '#1f7a35', pattern: 'melon', price: 220 },
  { id: 'gold', name: 'Golden', color: '#ffd23f', dark: '#c99a10', pattern: 'shine', price: 300 },
  { id: 'planet', name: 'Planet', color: '#7c5cff', dark: '#4a2fc4', pattern: 'planet', price: 380 },
  { id: 'disco', name: 'Disco', color: '#d8dce8', dark: '#8a90a6', pattern: 'disco', price: 460 },
  { id: 'eye', name: 'Eyeball', color: '#fdfdfd', dark: '#c9ccd6', pattern: 'eye', price: 540 },
];
export const skinById = id => SKINS.find(s => s.id === id) || SKINS[0];

export class Ball {
  constructor(lv, x, y) {
    this.body = M().Bodies.circle(x, y, R, {
      label: 'player', ...CONFIG.BALL,
      collisionFilter: { category: CAT.PLAYER, mask: CAT.SOLID | CAT.ENEMY | CAT.OBJECT },
    });
    this.contactGround = null;   // body found under the ball during this step
    this.groundBody = null;      // what it stood on last step
    this.s = { coyote: 0, jumpBuf: 0, jumping: false, squash: 0, angryT: 0, airT: 0, lastVy: 0, faceDir: 1 };
    lv.add(this.body);
  }

  grounded() { return this.s.coyote >= CONFIG.COYOTE; }

  // called before the physics step
  control(input, lv) {
    const K = CONFIG, b = this.body, s = this.s, w = lv.world, Body = M().Body;
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const onGround = s.coyote >= K.COYOTE;
    const water = lv.state.inWater;
    if (dir) {
      s.faceDir = dir;
      const target = dir * K.SPIN;
      Body.setAngularVelocity(b, b.angularVelocity + (target - b.angularVelocity) * K.SPIN_GAIN);
      Body.applyForce(b, b.position, { x: dir * (onGround ? K.PUSH : K.AIR_PUSH) * b.mass, y: 0 });
    } else if (onGround) {
      Body.setAngularVelocity(b, b.angularVelocity * 0.93);          // gentle braking
    }
    const maxVx = K.MAX_VX * (water ? 0.55 : 1);
    if (Math.abs(b.velocity.x) > maxVx) Body.setVelocity(b, { x: Math.sign(b.velocity.x) * maxVx, y: b.velocity.y });

    // jumping: buffered press + coyote time
    if (input.jumpPressed) s.jumpBuf = K.JUMP_BUFFER; else if (s.jumpBuf > 0) s.jumpBuf--;
    if (water && input.jumpHeld) {
      Body.setVelocity(b, { x: b.velocity.x, y: Math.max(b.velocity.y - K.SWIM_UP, -4.5) });     // swim up
    } else if (s.jumpBuf > 0 && s.coyote > 0) {
      Body.setVelocity(b, { x: b.velocity.x, y: -K.JUMP * w.jump });
      s.jumpBuf = 0; s.coyote = 0; s.jumping = true; s.squash = -8;
      lv.emit('jump', b.position.x, b.position.y + R);
    }
    if (s.jumping && !input.jumpHeld && b.velocity.y < -2) {         // short hop when released early
      Body.setVelocity(b, { x: b.velocity.x, y: b.velocity.y * K.JUMP_CUT });
      s.jumping = false;
    }
    if (b.velocity.y >= 0) s.jumping = false;
    s.lastVy = b.velocity.y;
  }

  // called after the physics step
  after(lv) {
    const s = this.s;
    if (this.contactGround) {
      if (s.coyote < CONFIG.COYOTE && s.airT > 8 && s.lastVy > 3.5) {
        s.squash = Math.min(10, s.lastVy * 1.2);
        lv.emit('land', this.body.position.x, this.body.position.y + R, { v: s.lastVy });
      }
      s.coyote = CONFIG.COYOTE; s.airT = 0;
      this.groundBody = this.contactGround;
    } else {
      if (s.coyote > 0) s.coyote--;
      s.airT++;
      this.groundBody = null;
    }
    if (s.squash > 0) s.squash--; else if (s.squash < 0) s.squash++;
    if (s.angryT > 0) s.angryT--;
  }
}

// ---------------- drawing ----------------
// The pattern turns with the ball; the face always stays upright, like a cartoon.
export function drawBall(ctx, skin, x, y, angle, opts = {}) {
  const r = opts.r || R, t = opts.t || 0;
  const sq = (opts.squash || 0) / 10;               // >0 squashed (landing), <0 stretched (jumping)
  ctx.save();
  ctx.translate(x, y + Math.max(0, sq) * r * 0.25);
  ctx.scale(1 + sq * 0.22, 1 - sq * 0.22);
  // body
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.2, 0, 0, r);
  g.addColorStop(0, lighten(skin.color)); g.addColorStop(0.65, skin.color); g.addColorStop(1, skin.dark);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = g; ctx.fill();
  // rolling pattern
  ctx.save(); ctx.clip(); ctx.rotate(angle);
  drawPattern(ctx, skin, r, t);
  ctx.restore();
  ctx.lineWidth = 3; ctx.strokeStyle = CONFIG.COLORS.outline;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  // shine
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.48, r * 0.26, r * 0.15, -0.6, 0, Math.PI * 2); ctx.fill();
  if (skin.pattern !== 'eye') drawFace(ctx, r, opts.face || 'happy', opts.dir || 1, t);
  ctx.restore();
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16), f = v => Math.min(255, v + 70);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function drawPattern(ctx, skin, r, t) {
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  switch (skin.pattern) {
    case 'soccer': {
      ctx.fillStyle = '#1b1530';
      const pent = (cx, cy, s) => { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 0.4; ctx.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s); } ctx.closePath(); ctx.fill(); };
      pent(0, 0, r * 0.32); pent(r * 0.85, -r * 0.3, r * 0.3); pent(-r * 0.8, -r * 0.4, r * 0.3); pent(0, r * 0.9, r * 0.3);
      break;
    }
    case 'basket':
      ctx.strokeStyle = '#3a1a05'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
      ctx.beginPath(); ctx.arc(-r * 1.15, 0, r * 0.8, -1, 1); ctx.stroke();
      ctx.beginPath(); ctx.arc(r * 1.15, 0, r * 0.8, Math.PI - 1, Math.PI + 1); ctx.stroke();
      break;
    case 'melon':
      ctx.strokeStyle = '#185c26'; ctx.lineWidth = 4;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(i * r * 0.42, 0, r * 0.12, r, 0, 0, Math.PI * 2); ctx.stroke(); }
      break;
    case 'planet':
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.ellipse(-r * 0.3, r * 0.3, r * 0.35, r * 0.2, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(r * 0.4, -r * 0.2, r * 0.2, r * 0.12, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.2, r * 0.3, -0.3, 0, Math.PI * 2); ctx.stroke();
      break;
    case 'disco':
      for (let x = -r; x < r; x += 7) for (let y = -r; y < r; y += 7) {
        ctx.fillStyle = ['#ff5fa2', '#5ef2ff', '#ffe14d', '#b8ff5e'][((x + y + Math.floor(t * 8)) / 7 & 3 + 4) % 4];
        ctx.globalAlpha = 0.55; ctx.fillRect(x + 1, y + 1, 5, 5);
      }
      ctx.globalAlpha = 1;
      break;
    case 'eye':
      ctx.fillStyle = '#3b8bff'; ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1b1530'; ctx.beginPath(); ctx.arc(r * 0.2, 0, r * 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(220,30,30,0.5)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) { const a = 2 + i * 0.5; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); ctx.lineTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); ctx.stroke(); }
      break;
    default:
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0.3, 1.6); ctx.stroke();
  }
}

// face: happy | surprised | angry | sad | win
function drawFace(ctx, r, face, dir, t) {
  const ink = '#1b1530';
  const ox = dir * r * 0.18, ey = -r * 0.12;
  const blink = face === 'happy' && t % 3.4 < 0.12;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const sx of [-1, 1]) {
    const ex = ox + sx * r * 0.33;
    if (blink || face === 'win') {
      ctx.beginPath();
      if (face === 'win') ctx.arc(ex, ey + 2, r * 0.15, Math.PI * 1.1, Math.PI * 1.9); else { ctx.moveTo(ex - r * 0.15, ey); ctx.lineTo(ex + r * 0.15, ey); }
      ctx.stroke(); continue;
    }
    const er = face === 'surprised' ? r * 0.24 : r * 0.2;
    ctx.beginPath(); ctx.ellipse(ex, ey, er * 0.85, er, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(ex + dir * er * 0.3, ey + (face === 'sad' ? er * 0.3 : 0), er * 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    if (face === 'angry') { ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ex - sx * r * 0.22, ey - r * 0.32); ctx.lineTo(ex + sx * r * 0.18, ey - r * 0.2); ctx.stroke(); ctx.lineWidth = 2; }
    if (face === 'sad') { ctx.beginPath(); ctx.moveTo(ex - sx * r * 0.2, ey - r * 0.22); ctx.lineTo(ex + sx * r * 0.18, ey - r * 0.32); ctx.stroke(); }
  }
  // mouth
  ctx.beginPath();
  const my = r * 0.38;
  if (face === 'surprised') { ctx.ellipse(ox, my, r * 0.11, r * 0.14, 0, 0, Math.PI * 2); ctx.fillStyle = ink; ctx.fill(); }
  else if (face === 'sad') { ctx.arc(ox, my + r * 0.16, r * 0.18, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
  else if (face === 'angry') { ctx.moveTo(ox - r * 0.18, my); ctx.lineTo(ox + r * 0.18, my - r * 0.04); ctx.stroke(); }
  else { ctx.arc(ox, my - r * 0.08, r * (face === 'win' ? 0.26 : 0.2), 0.2, Math.PI - 0.2); if (face === 'win') { ctx.fillStyle = ink; ctx.fill(); } else ctx.stroke(); }
}
