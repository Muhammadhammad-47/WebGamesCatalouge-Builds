// Jungle Ruins Runner: the runner (an explorer made of primitives) and the creature that chases them.
import * as THREE from 'three';
import { findClip } from './assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { craggy } from './obstacles.js';

const AIR_TIME = 0.69, SLIDE_TIME = 0.75;   // jump / slide durations in the game, clips are stretched to fit
// clip roles and the keywords used to find them in a model
const ROLES = {
  run: ['run', 'running', 'sprint', 'jog', 'walk'],
  jump: ['jump', 'jumping', 'leap'],
  slide: ['slide', 'sliding', 'roll', 'crouch', 'duck'],
  idle: ['idle', 'stand', 'breath'],
  death: ['death', 'die', 'dead', 'fall', 'hit'],
  sit: ['sit', 'sitting', 'crouch', 'idle'],
  hang: ['hang', 'hanging', 'climb', 'swing'],
};

const box = (w, h, d, mat) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true;
  return m;
};
const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m;
};
const cap = (r, len, mat, x, y, z) => mesh(new THREE.CapsuleGeometry(r, len, 4, 12), mat, x, y, z);

// worn fabric: base colour with darker speckles, seams and a little dirt (drawn in code)
function fabric(hex, seams = true) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = hex; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.07})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  for (let i = 0; i < 5; i++) {   // dirt smudges
    const x = Math.random() * 128, y = Math.random() * 128, r = 8 + Math.random() * 16;
    const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(70,50,30,0.18)'); rg.addColorStop(1, 'rgba(70,50,30,0)');
    g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (seams) { g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Player {
  constructor(scene) {
    const M = (color, rough = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
    const skin = M(0xd99a6c, 0.65), shirt = M(0xffffff, 0.9, { map: fabric('#cdb98a') }), pants = M(0xffffff, 0.9, { map: fabric('#5f6b55') });
    const pocket = M(0x56614c, 0.9), boot = M(0x5a3a22, 0.6), sole = M(0x2a1d14, 0.9), glove = M(0x3b2a1e, 0.7);
    const hair = M(0xa9502a, 0.75), brow = M(0x7a3518, 0.8), leather = M(0x6a4528, 0.6), eye = M(0x1d140d, 0.3);
    const buckle = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.85, roughness: 0.3 });

    this.root = new THREE.Group();          // placed on the path, faces the running direction (-z)
    this.pose = new THREE.Group();          // tilted for slides / falls
    this.root.add(this.pose);
    this.body = new THREE.Group();          // upper body, bobs while running
    this.pose.add(this.body);
    const B = this.body;

    // hips and belt with buckle and pouches
    const hips = mesh(new THREE.CylinderGeometry(0.21, 0.2, 0.2, 14), pants, 0, 0.9, 0); hips.scale.z = 0.72; B.add(hips);
    const belt = mesh(new THREE.CylinderGeometry(0.218, 0.218, 0.07, 16), leather, 0, 1.0, 0); belt.scale.z = 0.74; B.add(belt);
    B.add(mesh(new THREE.BoxGeometry(0.09, 0.07, 0.03), buckle, 0, 1.0, -0.16));
    B.add(mesh(new THREE.BoxGeometry(0.12, 0.13, 0.08), leather, 0.17, 0.95, 0.1));
    B.add(mesh(new THREE.BoxGeometry(0.1, 0.11, 0.07), leather, -0.15, 0.95, 0.12));

    // torso: tapered shirt, broad shoulders, open collar, satchel strap across the back and chest
    const torso = mesh(new THREE.CylinderGeometry(0.255, 0.2, 0.56, 16), shirt, 0, 1.3, 0); torso.scale.z = 0.66; B.add(torso);
    for (const x of [-0.23, 0.23]) { const sh = mesh(new THREE.SphereGeometry(0.115, 12, 10), shirt, x, 1.52, 0); sh.scale.set(1, 0.8, 0.9); B.add(sh); }
    const chest = mesh(new THREE.SphereGeometry(0.2, 14, 10), shirt, 0, 1.45, -0.03); chest.scale.set(1.2, 0.55, 0.75); B.add(chest);
    const collar = mesh(new THREE.ConeGeometry(0.07, 0.14, 3), skin, 0, 1.53, -0.155); collar.rotation.x = Math.PI; B.add(collar);
    const strap = mesh(new THREE.BoxGeometry(0.05, 0.75, 0.36), leather, 0, 1.28, 0); strap.rotation.z = 0.62; B.add(strap);
    B.add(mesh(new THREE.BoxGeometry(0.26, 0.22, 0.1), leather, 0.25, 0.98, 0.16));   // satchel on the hip

    // neck and head (seen mostly from behind): auburn hair swept back, ears, brows, nose
    B.add(mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.14, 10), skin, 0, 1.62, 0));
    this.head = mesh(new THREE.SphereGeometry(0.15, 18, 14), skin, 0, 1.79, -0.005); this.head.scale.set(0.95, 1.15, 1.05); B.add(this.head);
    const jaw = mesh(new THREE.SphereGeometry(0.11, 12, 10), skin, 0, 1.71, -0.04); jaw.scale.set(1.05, 0.8, 1); B.add(jaw);
    const hairCap = mesh(new THREE.SphereGeometry(0.162, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hair, 0, 1.8, 0.012);
    hairCap.scale.set(0.98, 1.15, 1.08); hairCap.rotation.x = 0.45; B.add(hairCap);
    for (const [x, y, z, r] of [[0, 1.97, -0.06, 0.07], [-0.07, 1.95, 0.0, 0.065], [0.07, 1.95, 0.01, 0.065], [0, 1.93, 0.08, 0.075], [-0.05, 1.98, -0.11, 0.05], [0.06, 1.97, -0.1, 0.05]]) {
      const t = mesh(new THREE.SphereGeometry(r, 8, 6), hair, x, y, z); t.scale.set(1, 0.7, 1.2); B.add(t);   // messy tufts
    }
    for (const x of [-0.148, 0.148]) { const e = mesh(new THREE.SphereGeometry(0.035, 8, 6), skin, x, 1.78, 0.0); e.scale.set(0.5, 1, 0.8); B.add(e); }
    for (const x of [-0.055, 0.055]) {
      B.add(mesh(new THREE.SphereGeometry(0.018, 6, 6), eye, x, 1.8, -0.15));
      const br = mesh(new THREE.BoxGeometry(0.06, 0.015, 0.02), brow, x, 1.84, -0.152); br.rotation.z = x > 0 ? -0.15 : 0.15; B.add(br);
    }
    const nose = mesh(new THREE.ConeGeometry(0.022, 0.06, 6), skin, 0, 1.77, -0.17); nose.rotation.x = -Math.PI / 2; B.add(nose);

    // arms: short sleeve + upper arm hang from the shoulder, forearm + glove hang from the elbow
    const arm = (side) => {
      const sh = new THREE.Group(); sh.position.set(side * 0.31, 1.5, 0); sh.rotation.z = side * 0.12; B.add(sh);
      const sleeve = mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.17, 10), shirt, 0, -0.06, 0); sh.add(sleeve);
      sh.add(cap(0.062, 0.17, skin, 0, -0.17, 0));
      const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
      el.add(cap(0.056, 0.17, skin, 0, -0.12, 0));
      const g = mesh(new THREE.BoxGeometry(0.09, 0.11, 0.1), glove, 0, -0.29, 0); el.add(g);
      el.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), glove, 0, -0.22, 0));
      return [sh, el];
    };
    [this.armL, this.elbowL] = arm(-1);
    [this.armR, this.elbowR] = arm(1);

    // legs: cargo trousers with side pockets, bending knees, laced boots
    const leg = (side) => {
      const hip = new THREE.Group(); hip.position.set(side * 0.11, 0.92, 0); this.pose.add(hip);
      hip.add(cap(0.098, 0.28, pants, 0, -0.2, 0));
      hip.add(mesh(new THREE.BoxGeometry(0.05, 0.14, 0.13), pocket, side * 0.1, -0.26, 0));
      const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
      knee.add(cap(0.082, 0.24, pants, 0, -0.17, 0));
      knee.add(mesh(new THREE.CylinderGeometry(0.09, 0.085, 0.12, 10), boot, 0, -0.33, 0));       // boot shaft
      knee.add(mesh(new THREE.BoxGeometry(0.16, 0.12, 0.27), boot, 0, -0.41, -0.045));            // foot
      knee.add(mesh(new THREE.BoxGeometry(0.17, 0.04, 0.29), sole, 0, -0.47, -0.045));            // sole
      return [hip, knee];
    };
    [this.legL, this.kneeL] = leg(-1);
    [this.legR, this.kneeR] = leg(1);

    // mine cart (shown during cart rides)
    const wood = M(0x7a5232), iron = new THREE.MeshStandardMaterial({ color: 0x6d6f78, metalness: 0.8, roughness: 0.4 });
    this.cart = new THREE.Group();
    const tub = box(1.3, 0.75, 1.7, wood); tub.position.y = 0.72; this.cart.add(tub);
    const rim = box(1.4, 0.1, 1.8, iron); rim.position.y = 1.12; this.cart.add(rim);
    for (const [x, z] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 12), iron);
      w.rotation.z = Math.PI / 2; w.position.set(x, 0.24, z); w.castShadow = true; this.cart.add(w);
    }
    this.cart.visible = false;
    this.root.add(this.cart);
    // zipline handle above the hands
    this.handle = box(0.9, 0.08, 0.08, iron); this.handle.position.y = 2.35; this.handle.visible = false; this.root.add(this.handle);
    // power-up effects: a shield bubble and a golden boost glow
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 14), new THREE.MeshStandardMaterial({ color: 0x6cc4ff, emissive: 0x1d6fd8, emissiveIntensity: 0.6, transparent: true, opacity: 0.22, depthWrite: false }));
    this.bubble.position.y = 1.15; this.bubble.visible = false; this.root.add(this.bubble);
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.18, depthWrite: false }));
    this.glow.position.y = 1.1; this.glow.scale.set(0.9, 1.2, 1.6); this.glow.visible = false; this.root.add(this.glow);

    this.phase = 0;
    scene.add(this.root);
  }

  // Swap the primitive explorer for a loaded .glb character (see assets.js). Keeps the primitives if
  // the model has no usable run animation.
  setModel(m) {
    const clips = m.animations, names = m.cfg.clips || {};
    const found = {};
    for (const [role, words] of Object.entries(ROLES)) found[role] = findClip(clips, names[role], words);
    if (!found.run && !found.idle) { console.info('[models] runner has no run/idle clip, keeping the built-in explorer'); return false; }
    if (this.model) { this.mixer.stopAllAction(); this.pose.remove(this.model); }   // swapping models (another map)
    else { this.prims = [...this.pose.children]; for (const c of this.prims) c.visible = false; }
    this.model = m.object;
    this.pose.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const [role, clip] of Object.entries(found)) {
      if (!clip) continue;
      const a = this.mixer.clipAction(clip);
      if (role === 'jump' || role === 'death' || role === 'slide') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[role] = a;
    }
    this.runRef = m.cfg.runSpeed || 11;     // game speed at which the run clip plays at normal rate
    this.cur = null; this.curRole = '';
    this.play(this.actions.run ? 'run' : 'idle');
    return true;
  }

  play(role) {
    const a = this.actions[role];
    if (!a || this.curRole === role) return !!a;
    a.reset();
    if (role === 'jump') a.timeScale = a.getClip().duration / AIR_TIME;
    else if (role === 'slide') a.timeScale = a.getClip().duration / SLIDE_TIME;
    else a.timeScale = 1;
    a.fadeIn(0.12).play();
    if (this.cur) this.cur.fadeOut(0.12);
    this.cur = a; this.curRole = role;
    return true;
  }

  animateModel(dt, st) {
    const lerp = (v, t, k) => THREE.MathUtils.lerp(v, t, Math.min(1, dt * k));
    let tiltX = 0, y = 0;
    if (st.dead) { if (!this.play('death')) { this.play('idle') || this.play('run'); tiltX = 1.5; y = -0.4; } }
    else if (st.mode === 'cart') { if (!this.play('sit')) this.play('idle') || this.play('run'); y = 0.32; }
    else if (st.mode === 'zip') { this.play('hang') || this.play('jump') || this.play('idle'); }
    else if (st.sliding) { if (!this.play('slide')) { this.play('run'); tiltX = -1.1; y = 0.35; } }
    else if (st.airborne) { if (!this.play('jump')) { this.play('run'); tiltX = -0.15; } }
    else { this.play('run') || this.play('idle'); tiltX = 0.05; }
    if (this.curRole === 'run') this.cur.timeScale = THREE.MathUtils.clamp(st.speed / this.runRef, 0.6, 2.2);
    this.pose.rotation.x = lerp(this.pose.rotation.x, tiltX, 12);
    this.pose.position.y = lerp(this.pose.position.y, y, 14);
    if (st.mode === 'cart') this.cart.rotation.z = Math.sin(this.phase * 0.7) * 0.03;
    this.mixer.update(dt);
  }

  // state: { speed, sliding, airborne, dead, mode: 'run' | 'cart' | 'zip', shield, boost }
  // st.speed is the runner's real ground speed (units/s), so the stride always matches the movement
  animate(dt, st) {
    // one stride cycle (two steps) covers more ground the faster you run, like a real sprinter:
    // about 1.9 cycles/s at the start speed and 2.5 at top speed
    const cycle = 2.6 + st.speed * 0.3;
    this.phase += dt * Math.PI * 2 * st.speed / cycle;
    const sw = Math.sin(this.phase);
    // short knee dip when landing from a jump
    if (this.wasAir && !st.airborne && !st.sliding && !st.dead) this.landT = 0.22;
    this.wasAir = st.airborne;
    if (this.landT > 0) this.landT = Math.max(0, this.landT - dt);
    this.cart.visible = st.mode === 'cart' && !st.dead;
    this.handle.visible = st.mode === 'zip' && !st.dead;
    this.bubble.visible = !!st.shield;
    if (st.shield) { this.bubble.rotation.y += dt; this.bubble.material.opacity = 0.18 + Math.sin(this.phase * 0.5) * 0.06; }
    this.glow.visible = !!st.boost;
    if (this.mixer) { this.animateModel(dt, st); return; }
    const L = THREE.MathUtils.lerp, k = Math.min(1, dt * 16);
    // joints ease toward a target pose so changes between run / jump / slide look smooth
    const set = (o, x) => { o.rotation.x = L(o.rotation.x, x, k); };
    const limbs = (legL, legR, kneeL, kneeR, armL, armR, elL, elR) => {
      set(this.legL, legL); set(this.legR, legR); set(this.kneeL, kneeL); set(this.kneeR, kneeR);
      set(this.armL, armL); set(this.armR, armR); set(this.elbowL, elL); set(this.elbowR, elR);
    };
    this.body.position.y = L(this.body.position.y, 0, k);
    if (st.mode === 'cart' && !st.dead) {
      // sitting in the cart, hands on the rim
      this.pose.rotation.x = L(this.pose.rotation.x, 0, dt * 12);
      this.pose.position.y = L(this.pose.position.y, 0.55, dt * 12);
      limbs(1.45, 1.45, -1.5, -1.5, 0.5, 0.5, 0.9, 0.9);
      this.cart.rotation.z = Math.sin(this.phase * 0.7) * 0.03;
      return;
    }
    if (st.mode === 'zip' && !st.dead) {
      // hanging from the handle, legs swinging gently
      const w = Math.sin(this.phase * 0.5) * 0.3;
      this.pose.rotation.x = L(this.pose.rotation.x, 0.05, dt * 10);
      this.pose.position.y = L(this.pose.position.y, 0, dt * 10);
      limbs(w + 0.2, -w + 0.2, -0.5, -0.4, Math.PI - 0.05, Math.PI - 0.05, 0.15, 0.15);
      return;
    }
    if (st.dead) {
      this.pose.rotation.x = Math.min(1.5, this.pose.rotation.x + dt * 5);   // knocked over backwards
      this.pose.position.y = Math.max(-0.4, this.pose.position.y - dt * 2);
      limbs(0.6, 0.2, -0.4, -0.2, 1.2, 0.8, 0.3, 0.5);
      return;
    }
    if (st.sliding) {
      // feet-first slide: leaning back, legs out in front, one hand trailing
      this.pose.rotation.x = L(this.pose.rotation.x, 0.95, dt * 18);
      this.pose.position.y = L(this.pose.position.y, 0.42, dt * 18);
      limbs(0.35, 0.1, -0.2, -0.75, -0.6, 0.8, 0.3, 1.2);
      return;
    }
    this.pose.rotation.x = L(this.pose.rotation.x, st.airborne ? -0.12 : -0.1, dt * 12);   // slight forward lean
    this.pose.position.y = L(this.pose.position.y, 0, dt * 18);
    if (st.airborne) {
      // tucked jump: one knee up, arms forward and up
      limbs(1.1, -0.5, -1.4, -0.9, 1.9, -0.6, 0.6, 1.1);
    } else {
      // running: knees fold on the back swing, elbows bent, arms swing opposite to the legs.
      // The swing grows with speed (a jog at low speed, a full sprint at top speed), and joints ease
      // toward the pose instead of snapping, so leaving a jump or a slide blends smoothly.
      const amp = Math.min(1, st.speed / 8) * (0.7 + Math.min(0.3, st.speed * 0.012));
      const kl = 0.2 + Math.max(0, -Math.sin(this.phase - 0.6)) * 1.5 * amp, kr = 0.2 + Math.max(0, Math.sin(this.phase - 0.6)) * 1.5 * amp;
      const dip = this.landT > 0 ? Math.sin((this.landT / 0.22) * Math.PI) : 0;
      const kk = Math.min(1, dt * 24);
      const ease = (o, x) => { o.rotation.x += (x - o.rotation.x) * kk; };
      ease(this.legL, sw * 0.95 * amp + dip * 0.35); ease(this.legR, -sw * 0.95 * amp + dip * 0.35);
      ease(this.kneeL, -kl - dip * 0.7); ease(this.kneeR, -kr - dip * 0.7);
      ease(this.armL, -sw * 0.8 * amp); ease(this.armR, sw * 0.8 * amp);
      ease(this.elbowL, 1.25 - sw * 0.2 * amp); ease(this.elbowR, 1.25 + sw * 0.2 * amp);
      this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.06 * amp - dip * 0.12;
      this.pose.position.y = -dip * 0.1;
      this.body.rotation.y = sw * 0.08 * amp;   // shoulders twist with the stride
    }
  }

  reset() {
    this.pose.rotation.set(0, 0, 0);
    this.pose.position.set(0, 0, 0);
    if (this.mixer) { this.curRole = ''; this.play('run') || this.play('idle'); }
  }
}

// The jungle brute: an original ape/bear-like beast that gallops on its knuckles behind you after a stump.
// Built from merged parts with baked vertex colours: body+head, eyes, and four limbs = 6 draw calls.
const FUR = { dark: 0x3a2516, mid: 0x5a3a24, tip: 0x8a5a36, mane: 0x22150c, skin: 0x4a3c40, muzzle: 0x6e5a5a, horn: 0xeee2c8, gum: 0x8a2020 };
function furPart(geo, hex, rough = 0.12, seed = 1) {
  const g = craggy(geo, rough, seed);
  const n = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex), a = new Float32Array(n.attributes.position.count * 3);
  // slight per-vertex variation so the fur does not look like plastic
  for (let j = 0; j < a.length; j += 3) {
    const v = 0.85 + Math.abs(Math.sin(j * 12.9898 + seed) * 43758.5453 % 1) * 0.3;
    a[j] = c.r * v; a[j + 1] = c.g * v; a[j + 2] = c.b * v;
  }
  n.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k);
  return n;
}
const put = (g, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => { g.scale(sx, sy, sz); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
const ico = (r = 1, d = 1) => new THREE.IcosahedronGeometry(r, d);

export class Chaser {
  constructor(scene) {
    const fur = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, flatShading: true });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffd040, emissive: 0xff5010, emissiveIntensity: 3 });
    this.root = new THREE.Group();          // follows the path (faces -z like the runner)
    this.inner = new THREE.Group();         // bounces and pitches with the gallop
    this.root.add(this.inner);

    // --- body and head as one mesh: hunched torso, hump, shaggy mane, hips, head with muzzle, brow, ears, teeth, tusks
    const B = [];
    B.push(put(furPart(ico(), FUR.mid, 0.14, 1), 0, 1.75, -0.1, 0.95, 0.85, 1.25, -0.28));            // chest + belly
    B.push(put(furPart(ico(), FUR.dark, 0.16, 2), 0, 2.25, 0.15, 0.85, 0.6, 0.9, -0.2));              // shoulder hump
    B.push(put(furPart(ico(), FUR.dark, 0.14, 3), 0, 1.45, 0.85, 0.72, 0.6, 0.7));                    // hips
    B.push(put(furPart(ico(), FUR.skin, 0.1, 4), 0, 1.45, -0.55, 0.62, 0.55, 0.6, -0.3));             // bare chest
    for (let i = 0; i < 11; i++) {                                                                    // shaggy mane spikes
      const a = (i / 10 - 0.5) * 2.4, y = 2.55 - Math.abs(a) * 0.25, z = -0.35 + (i % 3) * 0.32;
      B.push(put(furPart(new THREE.ConeGeometry(0.2, 0.75, 5), i % 2 ? FUR.mane : FUR.tip, 0.05, 10 + i), Math.sin(a) * 0.6, y, z, 1, 1, 1, 0.75, 0, -Math.sin(a) * 0.9));
    }
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++)                                             // fur tufts on the flanks
      B.push(put(furPart(new THREE.ConeGeometry(0.16, 0.6, 4), FUR.tip, 0.05, 30 + i), sd * 0.85, 1.55 - i * 0.12, 0.1 + i * 0.35, 1, 1, 1, 0.6, 0, sd * 1.9));
    // head
    B.push(put(furPart(ico(), FUR.dark, 0.1, 5), 0, 2.05, -1.2, 0.55, 0.5, 0.55));
    B.push(put(furPart(ico(), FUR.muzzle, 0.06, 6), 0, 1.9, -1.58, 0.4, 0.28, 0.32));                // muzzle
    B.push(put(furPart(new THREE.BoxGeometry(0.85, 0.16, 0.3), FUR.mane, 0.04, 7), 0, 2.24, -1.5, 1, 1, 1, 0.25)); // heavy brow ridge
    B.push(put(furPart(ico(0.5, 0), FUR.gum, 0.02, 8), 0, 1.74, -1.6, 0.6, 0.22, 0.5));               // open mouth
    B.push(put(furPart(ico(), FUR.muzzle, 0.06, 9), 0, 1.62, -1.5, 0.36, 0.14, 0.32));               // lower jaw
    for (const sd of [-1, 1]) {
      B.push(put(furPart(new THREE.ConeGeometry(0.13, 0.42, 4), FUR.dark, 0.03, 40), sd * 0.45, 2.42, -1.05, 1, 1, 1, -0.2, 0, -sd * 0.6));   // pointed ears
      B.push(put(furPart(new THREE.ConeGeometry(0.06, 0.38, 5), FUR.horn, 0.02, 41), sd * 0.24, 1.78, -1.72, 1, 1, 1, -0.35, 0, sd * 0.25)); // tusks
      for (let t = 0; t < 3; t++)                                                                                                             // teeth
        B.push(put(furPart(new THREE.ConeGeometry(0.035, 0.13, 3), FUR.horn, 0.01, 42 + t), (t - 1) * 0.08 + sd * 0.02, 1.83, -1.79, 1, 1, 1, Math.PI, 0, 0));
    }
    this.body = new THREE.Mesh(mergeGeometries(B), fur); this.body.castShadow = true;
    this.inner.add(this.body);
    // glowing eyes (own material so they can glow)
    const E = [-1, 1].map(sd => put(new THREE.IcosahedronGeometry(0.075, 1), sd * 0.2, 2.1, -1.66));
    for (const e of E) e.deleteAttribute('uv');
    const eg = mergeGeometries(E.map(e => { e.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(e.attributes.position.count * 2), 2)); return e; }));
    this.eyes = new THREE.Mesh(eg, eyeMat);
    this.inner.add(this.eyes);

    // --- limbs: each one mesh hanging from a pivot (shoulder / hip)
    const limb = (parts, x, y, z) => {
      const pivot = new THREE.Group(); pivot.position.set(x, y, z);
      const m = new THREE.Mesh(mergeGeometries(parts), fur); m.castShadow = true;
      pivot.add(m); this.inner.add(pivot);
      return pivot;
    };
    const arm = sd => limb([
      put(furPart(new THREE.CylinderGeometry(0.3, 0.26, 0.95, 7, 2), FUR.mid, 0.08, 50), 0, -0.45, 0),          // upper arm
      put(furPart(ico(), FUR.dark, 0.1, 51), 0, -0.05, 0, 0.36, 0.36, 0.36),                                       // shoulder
      put(furPart(new THREE.CylinderGeometry(0.27, 0.32, 0.9, 7, 2), FUR.dark, 0.08, 52), 0, -1.35, -0.05),       // thick forearm
      put(furPart(new THREE.ConeGeometry(0.2, 0.5, 4), FUR.tip, 0.04, 53), sd * 0.22, -0.95, 0.15, 1, 1, 1, 0.5, 0, sd * 1.6), // elbow tuft
      put(furPart(ico(), FUR.skin, 0.08, 54), 0, -1.92, -0.06, 0.34, 0.26, 0.4),                                   // knuckle fist
    ], sd * 0.88, 2.15, -0.55);
    const leg = sd => limb([
      put(furPart(new THREE.CylinderGeometry(0.34, 0.26, 0.75, 7, 2), FUR.mid, 0.08, 60), 0, -0.35, 0.05),        // thigh
      put(furPart(new THREE.CylinderGeometry(0.23, 0.2, 0.6, 6, 1), FUR.dark, 0.06, 61), 0, -0.9, 0.12),          // shin
      put(furPart(new THREE.BoxGeometry(0.32, 0.16, 0.55), FUR.skin, 0.03, 62), 0, -1.23, -0.05),                  // foot
    ], sd * 0.55, 1.32, 0.9);
    this.limbs = [arm(-1), arm(1), leg(-1), leg(1)];

    this.root.scale.setScalar(0.8);
    this.root.visible = false;
    this.phase = 0;
    scene.add(this.root);
  }

  // knuckle gallop: both arms reach nearly together, then both legs push; the body rocks and bounces
  animate(dt, speed) {
    const cycle = 3.4 + speed * 0.16;                     // ground covered per gallop cycle
    this.phase += dt * Math.PI * 2 * Math.max(speed, 3) / cycle;
    const p = this.phase;
    const [aL, aR, lL, lR] = this.limbs;
    aL.rotation.x = Math.sin(p) * 0.85;          aR.rotation.x = Math.sin(p - 0.45) * 0.85;
    lL.rotation.x = Math.sin(p + Math.PI) * 0.8; lR.rotation.x = Math.sin(p + Math.PI - 0.45) * 0.8;
    this.inner.position.y = (1 - Math.cos(p * 2)) * 0.08 + Math.max(0, Math.sin(p)) * 0.12;
    this.inner.rotation.x = Math.sin(p + 0.6) * 0.1;
    this.inner.rotation.z = Math.sin(p * 0.5) * 0.04;
  }
}
