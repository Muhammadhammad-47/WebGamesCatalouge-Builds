// Jungle Ruins Runner: particle effects (coin sparkles, running dust, crash debris, snow) and camera shake.
// Particles are GPU points with a soft round sprite; each one has its own size, colour and fade.
import * as THREE from 'three';

const VERT = `
  attribute float size; attribute float alpha; attribute vec3 tint;
  varying float vA; varying vec3 vC;
  uniform float uScale;
  void main() {
    vA = alpha; vC = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * uScale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = `
  varying float vA; varying vec3 vC;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.15, d) * vA;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vC, a);
  }`;

function pointsMaterial(additive) {
  return new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 } }, vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

// A fixed-size ring buffer of short-lived particles.
class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.next = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.life = new Float32Array(max); this.age = new Float32Array(max); this.s0 = new Float32Array(max);
    this.grow = new Float32Array(max); this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = pointsMaterial(additive);
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.active = 0;
    this.rate = 1;
  }
  // o: { size, grow (size multiplier at the end), life, gravity, drag, color: [r, g, b] }
  emit(x, y, z, vx, vy, vz, o) {
    if (this.rate < 1 && Math.random() > this.rate) return;     // fewer particles on weaker devices
    const i = this.next; this.next = (i + 1) % this.max;
    const k = i * 3, c = o.color;   // plain writes: no temporary arrays (less garbage collection)
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z;
    this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.col[k] = c[0]; this.col[k + 1] = c[1]; this.col[k + 2] = c[2];
    this.s0[i] = o.size; this.grow[i] = o.grow ?? 1; this.life[i] = o.life; this.age[i] = 0;
    this.grav[i] = o.gravity ?? 0; this.drag[i] = o.drag ?? 0;
    this.active = this.max;
  }
  update(dt) {
    if (!this.active) return;
    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= this.life[i]) { this.alpha[i] = 0; this.size[i] = 0; continue; }
      alive++;
      const a = (this.age[i] += dt), t = Math.min(1, a / this.life[i]), k = i * 3, d = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[k + 1] -= this.grav[i] * dt;
      this.vel[k] *= d; this.vel[k + 1] *= d; this.vel[k + 2] *= d;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      this.size[i] = this.s0[i] * (1 + (this.grow[i] - 1) * t);
      this.alpha[i] = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
    }
    if (!alive) this.active = 0;
    for (const n of ['position', 'tint', 'size', 'alpha']) this.geo.attributes[n].needsUpdate = true;
  }
}

// Snowflakes in a box that follows the camera; flakes wrap around so they never run out.
class Snow {
  constructor(scene, n = 700) {
    this.n = n; this.box = [60, 26, 60];
    this.pos = new Float32Array(n * 3); this.phase = new Float32Array(n);
    const col = new Float32Array(n * 3).fill(1), size = new Float32Array(n), alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * this.box[0];
      this.pos[i * 3 + 1] = Math.random() * this.box[1] - 6;
      this.pos[i * 3 + 2] = (Math.random() - 0.5) * this.box[2];
      this.phase[i] = Math.random() * 10; size[i] = 0.12 + Math.random() * 0.16; alpha[i] = 0.55 + Math.random() * 0.45;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
    this.geo = g; this.mat = pointsMaterial(false);
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.visible = false;
    scene.add(this.points);
    this.t = 0;
  }
  update(dt, center) {
    if (!this.points.visible) return;
    this.t += dt;
    const [bx, by, bz] = this.box, p = this.pos;
    const wrap = (v, c, size) => c + ((((v - c + size / 2) % size) + size) % size) - size / 2;
    for (let i = 0; i < this.n; i++) {
      const k = i * 3, ph = this.phase[i];
      p[k] += Math.sin(this.t * 0.8 + ph) * 0.9 * dt + 0.6 * dt;       // drift with a light wind
      p[k + 1] -= (1.4 + (ph % 1) * 1.2) * dt;
      p[k + 2] += Math.cos(this.t * 0.6 + ph) * 0.7 * dt;
      p[k] = wrap(p[k], center.x, bx);
      p[k + 1] = wrap(p[k + 1], center.y + 6, by);
      p[k + 2] = wrap(p[k + 2], center.z, bz);
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

// Particle options are written into one reused object and colours are constants, so emitting
// hundreds of particles a second creates no garbage for the collector to clean up.
const OPT = { size: 0, grow: 1, life: 1, gravity: 0, drag: 0, color: null };
export function O(size, grow, life, gravity, drag, color) { OPT.size = size; OPT.grow = grow; OPT.life = life; OPT.gravity = gravity; OPT.drag = drag; OPT.color = color; return OPT; }
const C_GOLD = [1, 0.82, 0.25], C_WHITE = [1, 1, 0.85], C_SPLASH = [0.75, 0.97, 0.9], C_DROP = [0.8, 1, 0.95];
const C_DEBRIS = [0.45, 0.4, 0.36], C_SPARK = [1, 0.7, 0.35], C_RAIL = [1, 0.75, 0.3], C_BOOST = [1, 0.85, 0.3];
const rand = (a, b) => a + Math.random() * (b - a);

export class FX {
  constructor(scene) {
    this.spark = new Particles(scene, 500, true);     // glowing: coins, power-ups, rail sparks
    this.dust = new Particles(scene, 700, false);     // soft: dust, snow puffs, debris
    this.snow = new Snow(scene);
    this.dustColor = [0.79, 0.64, 0.42];
    this.trauma = 0;                                    // camera shake amount 0..1, fades out
    this.t = 0;
    this.dustT = 0;
  }
  tint(c, v) { const t = this._tint || (this._tint = [0, 0, 0]); t[0] = c[0] * v; t[1] = c[1] * v; t[2] = c[2] * v; return t; }   // reused scratch colour
  setQuality(q) {
    this.spark.rate = this.dust.rate = q.particles;
    this.snow.geo.setDrawRange(0, Math.round(this.snow.n * q.particles));
  }
  setTheme(th) { this.dustColor = th.dust; this.snow.points.visible = !!th.snow; }

  // point size scales with the viewport so particles look the same on every screen
  setView(camera, height) {
    const s = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    for (const m of [this.spark.mat, this.dust.mat, this.snow.mat]) m.uniforms.uScale.value = s;
  }

  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }

  // offset for the camera this frame: smooth shaking, stronger with trauma squared
  shakeOffset(out) {
    const a = this.trauma * this.trauma, t = this.t;
    const n = k => Math.sin(t * 37 + k) * 0.6 + Math.sin(t * 23.7 + k * 3.1) * 0.4;
    out.set(n(1) * 0.55 * a, n(5) * 0.4 * a, n(9) * 0.3 * a);
    return n(13) * 0.06 * a;    // roll
  }

  coinBurst(p) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(2, 4.5);
      this.spark.emit(p.x, p.y, p.z, Math.cos(a) * sp, rand(1, 4), Math.sin(a) * sp,
        O(rand(0.14, 0.26), 0.2, rand(0.35, 0.6), 7, 2.5, i % 4 ? C_GOLD : C_WHITE));
    }
  }

  powerBurst(p, color) {
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, e = rand(-0.6, 1), sp = rand(3, 6.5);
      this.spark.emit(p.x, p.y, p.z, Math.cos(a) * sp, e * sp, Math.sin(a) * sp, O(rand(0.2, 0.36), 0.1, rand(0.5, 0.85), 0, 3, color));
    }
  }

  // a puff of dust at the runner's feet; `back` is the direction behind the runner
  footDust(p, back, n = 1, strength = 1, color = null) {
    const c = color || this.dustColor;
    for (let i = 0; i < n; i++) {
      const sp = rand(0.5, 1.8) * strength;
      this.dust.emit(p.x + rand(-0.25, 0.25), p.y + 0.08, p.z + rand(-0.25, 0.25),
        back.x * sp + rand(-0.5, 0.5), rand(0.5, 1.4) * strength, back.z * sp + rand(-0.5, 0.5),
        O(rand(0.3, 0.5), 2.6, rand(0.45, 0.8), 0.6, 2.2, this.tint(c, rand(0.9, 1.05))));
    }
  }

  // running dust, called every frame while on the ground (more when sliding)
  trail(dt, p, back, sliding) {
    this.dustT -= dt;
    if (this.dustT > 0) return;
    this.dustT = sliding ? 0.025 : 0.07;
    this.footDust(p, back, sliding ? 2 : 1, sliding ? 1.3 : 0.8);
  }

  // water splashes while running through a pool
  splash(dt, p, back) {
    this.dustT -= dt;
    if (this.dustT > 0) return;
    this.dustT = 0.05;
    this.footDust(p, back, 3, 1.8, C_SPLASH);
    this.spark.emit(p.x, p.y + 0.1, p.z, back.x * 2 + (Math.random() - 0.5) * 2, 2 + Math.random() * 2, back.z * 2 + (Math.random() - 0.5) * 2,
      O(0.12, 1, 0.4, 12, 0, C_DROP));
  }

  landing(p, back) { this.footDust(p, back, 10, 1.6); this.shake(0.08); }

  crash(p) {
    this.shake(1);
    const c = this.dustColor;
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(1.5, 6);
      this.dust.emit(p.x, p.y + rand(0.2, 1.6), p.z, Math.cos(a) * sp, rand(1, 5), Math.sin(a) * sp,
        O(rand(0.35, 0.8), 2.2, rand(0.6, 1.2), 5, 2, i % 3 ? c : C_DEBRIS));
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(3, 8);
      this.spark.emit(p.x, p.y + 1, p.z, Math.cos(a) * sp, rand(1, 5), Math.sin(a) * sp, O(rand(0.1, 0.2), 1, rand(0.3, 0.55), 12, 1, C_SPARK));
    }
  }

  // metal sparks from the cart wheels
  railSparks(p) {
    if (Math.random() > 0.35) return;
    const side = Math.random() < 0.5 ? -0.55 : 0.55;
    this.spark.emit(p.x + side, p.y + 0.2, p.z, rand(-1, 1), rand(1, 3), rand(-1, 1), O(rand(0.08, 0.16), 1, rand(0.2, 0.4), 14, 0, C_RAIL));
  }

  // golden streaks behind the runner during speed boost
  boostTrail(p, back) {
    this.spark.emit(p.x + rand(-0.4, 0.4), p.y + rand(0.3, 1.8), p.z + rand(-0.4, 0.4), back.x * 6, 0, back.z * 6, O(rand(0.15, 0.3), 0.3, 0.3, 0, 0, C_BOOST));
  }

  update(dt, camPos) {
    this.t += dt;
    this.trauma = Math.min(1, Math.max(0, this.trauma - Math.max(0, dt) * 1.6));
    this.spark.update(dt); this.dust.update(dt); this.snow.update(dt, camPos);
  }
}
