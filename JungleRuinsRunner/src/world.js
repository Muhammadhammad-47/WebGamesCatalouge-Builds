// Jungle Ruins Runner: the path through a dense jungle, built ahead of the runner in segments and recycled behind.
// Segment types: 'straight' (stone causeway, a plank bridge over a river, or a path with a shallow pool),
// 'gap' (a stream cutting through the path: jump it), 'turn' (a square junction, 90 degrees left or right),
// 'cart' (mine cart ride) and 'zip' (zipline over a wide river).
import * as THREE from 'three';
import { MAT, PATH_HALF, LANES, makePools, place, fillStraight, groundTex, block, coinRow, FLOW, craggy, mergeGroup } from './obstacles.js';
import { Models, ModelPool } from './assets.js';

export const TURN_SIZE = PATH_HALF * 2;   // the junction square
export const GROUND_Y = -0.7;             // jungle floor; the stone causeway stands this high above it
const STRAIGHT_LEN = 34;
const GAP_LEN = 20;
export const CART_LEN = 62;
export const ZIP_LEN = 58;
// zipline cable height along a zip segment
export const zipCableY = (s, L = ZIP_LEN) => 4.9 - (Math.max(0, Math.min(L, s)) / L) * 1.1;
const DIRS = [new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)];
const YAWS = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
const GROUND_SIZE = 700, GROUND_TILE = GROUND_SIZE / 50;   // ground plane size and texture tile (see groundTex.repeat)
const rnd = () => Math.random();

export class World {
  constructor(scene) {
    this.scene = scene;
    this.pools = makePools(scene);
    this.segments = [];      // live segments, index 0 is the oldest
    this.first = 0;          // global index of segments[0]
    this.lastTurn = Math.random() < 0.5 ? 'L' : 'R';
    this.difficulty = 0;
    this.speed = 10;
    this.dist = 0;           // runner's distance, so special sections only appear after a while
    this.theme = 'jungle';
    this.modelPools = {};    // "tree:frozen" -> ModelPool, for optional .glb props
    this.rects = [];         // areas plants must keep out of: every path corridor, river and pond
    this.flow = true;
    this.t = 0;
    this.jobs = [];          // plant placement waiting to run, a little each frame (see runJobs)
    this.dbg = null;         // frame debugger (main.js), told how long builds and plants take
    this.q = { plants: 1, farTrees: true, ahead: 6, clouds: 12 };   // quality settings (main.js / quality.js)

    // the jungle floor: one big plane that follows the runner; its texture is shifted so it stays put in the world
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), MAT.ground);
    ground.rotation.x = -Math.PI / 2; ground.position.y = GROUND_Y; ground.receiveShadow = true;
    scene.add(ground);
    this.ground = ground;

    // two ranges of hills on the horizon (they follow the runner, so they always stay far away)
    const ranges = new THREE.Group();
    const peak = new THREE.MeshLambertMaterial({ color: 0x3f6b48, flatShading: true });
    const peak2 = new THREE.MeshLambertMaterial({ color: 0x7d9c80, flatShading: true });
    this.peakMats = [peak, peak2];
    const range = (n, d0, d1, h0, h1, mat, seed) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + seed, d = d0 + ((i * 37 + seed * 11) % 17) / 17 * (d1 - d0);
        const h = h0 + ((i * 13 + seed * 7) % 11) / 11 * (h1 - h0), r = h * (0.9 + ((i * 7) % 5) * 0.15);
        const m = new THREE.Mesh(craggy(new THREE.ConeGeometry(r, h, 9, 4), 0.12, i + seed), mat);
        m.position.set(Math.cos(a) * d, GROUND_Y + h / 2 - 3, Math.sin(a) * d);
        m.rotation.y = i;
        ranges.add(m);
      }
    };
    range(30, 175, 195, 30, 56, peak2, 3);     // far, pale
    range(24, 125, 145, 16, 32, peak, 1);      // nearer, darker
    this.horizon = mergeGroup(ranges);         // 54 peaks drawn as 2 meshes
    scene.add(this.horizon);

    // big soft clouds drifting high in the sky; they stay put in the world and respawn ahead when left behind
    this.decor = [];
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    const puffGeo = new THREE.IcosahedronGeometry(0.5, 2);
    this.cloudMat = cloudMat;
    for (let i = 0; i < 12; i++) {
      const parts = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const m = new THREE.Mesh(puffGeo, cloudMat);
        m.scale.set(9 + Math.random() * 9, 3 + Math.random() * 2.5, 7 + Math.random() * 7);
        m.position.set((k - 1.5) * 6 + Math.random() * 3, Math.random() * 1.5, (Math.random() - 0.5) * 5);
        parts.add(m);
      }
      const g = mergeGroup(parts);
      scene.add(g);
      this.decor.push({ obj: g, y: 34 + Math.random() * 14, near: 20, far: 140, drift: 0.8 + Math.random() });
    }
    // a flock of birds circling above the trees
    this.birds = new THREE.Group();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x2a1d2a, side: THREE.DoubleSide });
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.25, 0, 0, -0.25, 1.1, 0, 0], 3));
    this.wings = [];
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Group();
      for (const side of [-1, 1]) { const w = new THREE.Mesh(wingGeo, birdMat); w.scale.x = side; b.add(w); this.wings.push(w); }
      b.position.set((i % 3) * 2.2 - (i > 3 ? 3 : 0), Math.sin(i) * 1.2, -i * 1.6);
      this.birds.add(b);
    }
    scene.add(this.birds);
  }

  get(i) { return this.segments[i - this.first]; }
  get count() { return this.first + this.segments.length; }

  setQuality(q) {
    this.q = q;
    this.decor.forEach((d, i) => { d.obj.visible = i < q.clouds; });
  }

  setTheme(id, th) {
    this.theme = id;
    this.flow = th.flow !== false;     // running water (jungle) or frozen ice
    this.peakMats[0].color.setHex(th.peaks[0]); this.peakMats[1].color.setHex(th.peaks[1]);
    this.cloudMat.color.setHex(th.cloudPuff ?? 0xffffff);
  }

  // a copy of an optional prop model (tree, pillar) for the current theme, or null to use the built-in ones
  model(name) {
    const proto = Models.get(name, this.theme);
    if (!proto) return null;
    const key = `${name}:${Models.loaded[`${name}:${this.theme}`] ? this.theme : 'default'}`;
    return (this.modelPools[key] ||= new ModelPool(this.scene, proto)).get();
  }
  // place a model at segment-local (s, x, y), scaled uniformly, turned by a yaw
  placeModel(seg, obj, s, x, y, scale, yaw = 0) {
    obj.position.set(seg.origin.x + seg.fwd.x * s + seg.right.x * x, seg.origin.y + y, seg.origin.z + seg.fwd.z * s + seg.right.z * x);
    obj.scale.setScalar(scale);
    obj.rotation.set(0, seg.yaw + yaw, 0);
    seg.meshes.push(obj);
    return obj;
  }

  reset() {
    while (this.segments.length) this.dropOldest();
    this.rects.length = 0;
    this.first = 0;
    this.difficulty = 0;
    this.addSegment('straight', { empty: true });
    this.addSegment('straight', { empty: true, half: true });
  }

  // torches flicker, birds flap, clouds drift, water flows
  animate(dt) {
    this.t += dt;
    const t = this.t;
    MAT.flame.opacity = 0.8 + Math.sin(t * 17) * 0.08 + Math.sin(t * 29) * 0.06;
    MAT.flame.color.setHSL(0.045 + Math.sin(t * 11) * 0.012, 1, 0.52);
    this.wings.forEach((w, i) => { w.rotation.z = Math.sin(t * 9 + (i >> 1) * 0.7) * 0.6 * Math.sign(w.scale.x); });
    // fire pits: every flame licks up and down on its own rhythm
    for (const seg of this.segments) {
      if (!seg.flames) continue;
      for (const f of seg.flames) {
        const k = 0.82 + Math.sin(t * 9 + f.ph) * 0.12 + Math.sin(t * 23 + f.ph * 2) * 0.06, hh = f.h * k;
        f.m.scale.y = hh; f.m.position.y = seg.origin.y + f.y + hh / 2;
      }
    }
    for (const d of this.decor) d.obj.position.x += d.drift * dt;
    if (!this.flow) return;
    FLOW.water.offset.x += dt * 0.04; FLOW.water.offset.y -= dt * 0.22;
    FLOW.river.offset.x += dt * 0.35;
    FLOW.fall.offset.y += dt * 1.5;
  }

  // Plant placement is queued and done a little each frame, so building a segment never causes a spike.
  // Segments are built far ahead in the fog, so the jungle is complete long before the runner gets there.
  later(seg, fn) { this.jobs.push({ seg, fn }); }
  runJobs(budgetMs) {
    if (!this.jobs.length) return;
    const t0 = performance.now();
    while (this.jobs.length && performance.now() - t0 < budgetMs) {
      const j = this.jobs.shift();
      if (!j.seg.dead) j.fn();
    }
    if (this.dbg) this.dbg.add('plants', performance.now() - t0);
  }
  flushJobs() { this.runJobs(Infinity); }

  // keep enough path ahead of segment index `cur`, drop what is far behind
  update(cur, playerPos) {
    while (this.count < cur + this.q.ahead) this.addSegment(this.pickType());
    while (this.first < cur - 2) this.dropOldest();
    this.runJobs(1.5);
    this.ground.position.x = playerPos.x; this.ground.position.z = playerPos.z;
    groundTex.offset.set(playerPos.x / GROUND_TILE, -playerPos.z / GROUND_TILE);
    this.horizon.position.set(playerPos.x, 0, playerPos.z);
    const ba = this.t * 0.08;
    this.birds.position.set(playerPos.x + Math.cos(ba) * 55, 24 + Math.sin(this.t * 0.3) * 3, playerPos.z + Math.sin(ba) * 55);
    this.birds.rotation.y = -ba;
    const fwd = this.get(cur) ? this.get(cur).fwd : DIRS[0];
    for (const d of this.decor) {
      const o = d.obj.position, dx = o.x - playerPos.x, dz = o.z - playerPos.z, dist = Math.hypot(dx, dz);
      const behind = dx * fwd.x + dz * fwd.z < -40;
      if (!d.placed || dist > d.far * 1.4 || (behind && dist > 60)) {
        const side = Math.random() < 0.5 ? -1 : 1, ahead = d.placed ? 60 + Math.random() * 100 : (Math.random() - 0.3) * 160;
        const out = side * (d.near + Math.random() * (d.far - d.near));
        o.set(playerPos.x + fwd.x * ahead - fwd.z * out, d.y, playerPos.z + fwd.z * ahead + fwd.x * out);
        d.obj.rotation.y = Math.random() * 6;
        d.placed = true;
      }
    }
  }

  pickType() {
    const last = this.segments[this.segments.length - 1];
    if (last && last.type !== 'straight') return 'straight';       // something calm after a turn or a gap
    const r = Math.random();
    if (this.dist > 300 && r < 0.07) return 'cart';
    if (this.dist > 300 && r < 0.13) return 'zip';
    if (r < 0.36) return 'turn';
    if (r < 0.52) return 'gap';
    return 'straight';
  }

  addSegment(type, opts = {}) {
    const prev = this.segments[this.segments.length - 1];
    let origin, dir;
    if (!prev) { origin = new THREE.Vector3(0, 0, 0); dir = 0; }
    else if (prev.type === 'turn') {
      origin = prev.origin.clone().addScaledVector(prev.fwd, TURN_SIZE / 2).addScaledVector(DIRS[prev.exit], TURN_SIZE / 2);
      dir = prev.exit;
    } else { origin = prev.origin.clone().addScaledVector(prev.fwd, prev.length); dir = prev.dir; }

    const seg = {
      type, dir, origin, fwd: DIRS[dir], right: DIRS[(dir + 1) % 4], yaw: YAWS[dir],
      length: type === 'turn' ? TURN_SIZE : type === 'gap' ? GAP_LEN : type === 'cart' ? CART_LEN : type === 'zip' ? ZIP_LEN : opts.half ? STRAIGHT_LEN / 2 : STRAIGHT_LEN,
      meshes: [], obstacles: [], coins: [], powerups: [], gap: null, index: this.count,
    };
    if (type === 'turn') {
      // alternate left and right so the path never folds back onto itself
      seg.turn = this.lastTurn === 'L' ? 'R' : 'L';
      this.lastTurn = seg.turn;
      seg.exit = (dir + (seg.turn === 'R' ? 1 : 3)) % 4;
    }
    const t0 = performance.now();
    this.building = seg;
    // the path corridor is off limits to plants (also those planted earlier by other segments)
    this.keepClear(seg, -1, seg.length + 1, -(PATH_HALF + 1.4), PATH_HALF + 1.4);
    this.build(seg, opts);
    this.building = null;
    this.segments.push(seg);
    if (this.dbg) { this.dbg.add('build', performance.now() - t0); this.dbg.built(type + (seg.style ? ':' + seg.style : '')); }
    return seg;
  }

  dropOldest() {
    const seg = this.segments.shift();
    for (const m of seg.meshes) {
      if (m.userData.mpool) { m.userData.mpool.release(m); continue; }
      const pool = Object.values(this.pools).flat().find(p => p && p.geo === m.geometry);
      pool.release(m);
    }
    seg.meshes.length = 0;
    seg.dead = true;          // any plant jobs still queued for it are skipped
    this.rects = this.rects.filter(r => r.seg !== seg);
    this.first++;
  }

  // ---------------------------------------------------------------- keeping plants off paths and water
  // Register a segment-local rectangle (paths are axis-aligned, so it is an axis-aligned world box)
  // and hide any plant already standing in it.
  keepClear(seg, s0, s1, x0, x1) {
    const a = this.toWorld(seg, s0, x0), b = this.toWorld(seg, s1, x1);
    const r = { seg, minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z) };
    this.rects.push(r);
    for (const sg of this.building ? [...this.segments, this.building] : this.segments) {
      for (const m of sg.meshes) {
        if (!m.userData.veg || !m.visible) continue;
        const k = m.userData.vr;
        if (m.position.x > r.minX - k && m.position.x < r.maxX + k && m.position.z > r.minZ - k && m.position.z < r.maxZ + k) m.visible = false;
      }
    }
  }
  blocked(x, z, k) {
    return this.rects.some(r => x > r.minX - k && x < r.maxX + k && z > r.minZ - k && z < r.maxZ + k);
  }
  toWorld(seg, s, x) {
    return { x: seg.origin.x + seg.fwd.x * s + seg.right.x * x, z: seg.origin.z + seg.fwd.z * s + seg.right.z * x };
  }
  // put a plant (or rock) on the jungle floor unless that spot is a path or water; k = its keep-out radius
  plant(seg, pool, mat, s, x, scale, k, shadow = false) {
    if (this.q.plants < 1 && Math.random() > this.q.plants) return null;     // thinner jungle on weaker devices
    const w = this.toWorld(seg, s, x);
    if (this.blocked(w.x, w.z, k)) return null;
    const m = pool.get(mat);
    m.position.set(w.x, seg.origin.y + GROUND_Y, w.z);
    m.scale.setScalar(scale);
    m.rotation.set(0, Math.random() * Math.PI * 2, 0);
    m.castShadow = shadow;
    m.userData.veg = true; m.userData.vr = k * 0.6;
    seg.meshes.push(m);
    return m;
  }
  pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  // an optional tree.glb (assets/models.json) instead of the built-in tree; false if there is none
  plantModel(seg, s, x) {
    if (!Models.get('tree', this.theme)) return false;
    const w = this.toWorld(seg, s, x);
    if (this.blocked(w.x, w.z, 2)) return true;
    const obj = this.model('tree');
    this.placeModel(seg, obj, s, x, GROUND_Y, (7 + rnd() * 3) / obj.userData.h0, rnd() * Math.PI * 2);
    obj.userData.veg = true; obj.userData.vr = 1.2;
    return true;
  }

  // ---------------------------------------------------------------- the jungle beside the path
  // Three bands on each side: bushes, ferns and flowers along the edge; big trees and palms behind;
  // more giant trees further back. Frozen map: snowy bushes and pines.
  jungle(seg, s0, s1, side) {
    for (const band of ['edge', 'trees', 'far']) this.later(seg, () => this.jungleBand(seg, s0, s1, side, band));
  }
  jungleBand(seg, s0, s1, side, band) {
    const P = this.pools, frozen = this.theme === 'frozen', L = seg.length;
    if (band === 'edge') this.edgeBand(seg, s0, s1, side, P, frozen);
    else if (band === 'trees') this.treeBand(seg, s0, s1, side, P, frozen, L);
    else this.farBand(seg, s0, s1, side, P, frozen, L);
  }
  edgeBand(seg, s0, s1, side, P, frozen) {
    for (let s = s0 + rnd() * 2; s < s1; s += 1.8 + rnd() * 2) {
      const x = side * (PATH_HALF + 1.6 + rnd() * 3.4);
      if (frozen) this.plant(seg, this.pick(P.bushF), MAT.veg, s, x, 0.8 + rnd() * 0.8, 0.8);
      else if (rnd() < 0.3) this.plant(seg, P.fernJ, MAT.veg, s, x, 0.8 + rnd() * 0.6, 0.7);
      else this.plant(seg, this.pick(P.bushJ), MAT.veg, s, x, 0.8 + rnd() * 0.8, 0.9);
    }
    // a mossy boulder now and then
    if (rnd() < 0.5) this.plant(seg, P.boulder, MAT.cliff, s0 + rnd() * (s1 - s0), side * (PATH_HALF + 3 + rnd() * 6), 1.2 + rnd() * 1.6, 1.2);
  }
  // trees: never right at the ends of a segment (the camera swings around corners there)
  treeBand(seg, s0, s1, side, P, frozen, L) {
    const t0 = Math.max(s0, 4), t1 = Math.min(s1, L - 7);
    for (let s = t0 + rnd() * 3; s < t1; s += 4 + rnd() * 3.5) {
      const x = side * (7 + rnd() * 8);
      if (frozen) this.pineAt(seg, s, x, 5.5 + rnd() * 3.5, true);
      else if (rnd() < 0.25) this.plant(seg, this.pick(P.palmJ), MAT.veg, s, x, 0.9 + rnd() * 0.35, 1.2, true);
      else if (!this.plantModel(seg, s, x)) this.plant(seg, this.pick(P.treeJ), MAT.veg, s, x, 0.85 + rnd() * 0.4, 2, true);
    }
  }
  farBand(seg, s0, s1, side, P, frozen, L) {
    if (!this.q.farTrees) return;
    const t0 = Math.max(s0, 4), t1 = Math.min(s1, L - 7);
    for (let s = t0 + rnd() * 5; s < t1 + 4; s += 5.5 + rnd() * 4) {
      const x = side * (17 + rnd() * 24);
      if (frozen) this.pineAt(seg, s, x, 7 + rnd() * 5, false);
      else this.plant(seg, this.pick(P.treeJ), MAT.veg, s, x, 1.1 + rnd() * 0.6, 2.5);
    }
  }

  // jungle behind a junction's far wall and along its closed side
  turnJungle(seg, L, wallSide) {
    const P = this.pools;
    for (let i = 0; i < 7; i++) {
      const s = L + 3 + rnd() * 20, x = wallSide * (rnd() * 26 - 3);
      if (this.theme === 'frozen') this.pineAt(seg, s, x, 6 + rnd() * 4, false);
      else this.plant(seg, this.pick(P.treeJ), MAT.veg, s, x, 0.9 + rnd() * 0.5, 2);
    }
    for (let i = 0; i < 6; i++) {
      const s = rnd() * (L + 2), x = wallSide * (PATH_HALF + 1.6 + rnd() * 4);
      this.plant(seg, this.theme === 'frozen' ? this.pick(P.bushF) : this.pick(P.bushJ), MAT.veg, s, x, 0.9 + rnd() * 0.7, 0.8);
    }
  }

  // pine for the frozen map: trunk + crown
  pineAt(seg, s, x, h, shadow) {
    const P = this.pools;
    const crown = this.plant(seg, P.pineF, MAT.pineV, s, x, h, 1.4, shadow);
    if (!crown) return;
    const trunk = P.cyl.get(MAT.bark);
    trunk.position.set(crown.position.x, crown.position.y + h * 0.18, crown.position.z);
    trunk.scale.set(h * 0.06, h * 0.36, h * 0.06); trunk.castShadow = false;
    trunk.userData.veg = true; trunk.userData.vr = crown.userData.vr;
    seg.meshes.push(trunk);
  }

  // A river crossing the path: wide water on the jungle floor, muddy banks, rocks and reeds.
  river(seg, s0, s1, half) {
    const P = this.pools;
    this.keepClear(seg, s0 - 1.2, s1 + 1.2, -half - 1, half + 1);
    place(seg, P.plane.get(MAT.river), (s0 + s1) / 2, 0, GROUND_Y + 0.04, half * 2, s1 - s0, 1, -Math.PI / 2);
    for (const s of [s0 - 0.7, s1 + 0.7]) place(seg, P.plane.get(MAT.mud), s, 0, GROUND_Y + 0.02, half * 2, 1.6, 1, -Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const x = (rnd() < 0.5 ? -1 : 1) * (PATH_HALF + 1.5 + rnd() * (half - 6)), s = rnd() < 0.5 ? s0 - 0.6 : s1 + 0.6;
      place(seg, P.boulder.get(MAT.rock), s, x, GROUND_Y, 0.8 + rnd() * 1.2, 0.5 + rnd() * 0.6, 0.8 + rnd()).castShadow = false;
    }
    if (this.theme !== 'frozen') {
      for (let i = 0; i < 6; i++) {
        const x = (rnd() < 0.5 ? -1 : 1) * (PATH_HALF + 2 + rnd() * (half - 8)), s = rnd() < 0.5 ? s0 - 1 : s1 + 1;
        place(seg, P.fernJ.get(MAT.veg), s, x, GROUND_Y, 0.7, 1.1, 0.7).castShadow = false;       // reeds
      }
    }
  }

  // ---------------------------------------------------------------- building a segment
  build(seg, opts) {
    const P = this.pools, L = seg.length;
    // floor: one stone body down to the jungle floor, topped with flagstone tiles at most 3.6 long (square stones)
    const floorPiece = (s0, s1) => {
      const n = Math.ceil((s1 - s0) / 3.6 - 0.05);
      if (s1 - s0 <= 0.01 || n < 1) return;
      place(seg, P.box.get(MAT.rail), (s0 + s1) / 2, 0, (GROUND_Y - 0.04) / 2, PATH_HALF * 2, -GROUND_Y, s1 - s0);   // top 2 cm below the tiles
      place(seg, P.floorN(n).get(MAT.mosaic), (s0 + s1) / 2, 0, 0, PATH_HALF * 2, s1 - s0, 1, -Math.PI / 2);
    };
    // carved stone railing: posts with the odd fire bowl, a top rail, and grass tufts along the inside
    const curb = (s0, s1, side) => {
      const x = side * (PATH_HALF + 0.05);
      place(seg, P.box.get(MAT.railDark), (s0 + s1) / 2, x, 0.12, 0.5, 0.24, s1 - s0);
      let k = Math.floor(Math.random() * 4);
      for (let s = s0 + 0.8; s < s1 - 0.4; s += 4.4, k++) {
        place(seg, P.box.get(MAT.carved), s, x, 0.55, 0.5, 0.9, 0.5);
        if (k % 4 === 0) this.torch(seg, s, x);
      }
      place(seg, P.box.get(MAT.rail), (s0 + s1) / 2, x, 1.05, 0.6, 0.18, s1 - s0);
      for (let s = s0 + 2 + Math.random() * 6; s < s1 - 1; s += 14 + Math.random() * 8) {
        const t = place(seg, P.cone.get(MAT.grass), s, x - side * 0.45, 0.3, 0.16, 0.6 + Math.random() * 0.4, 0.16, 0, (Math.random() - 0.5) * 0.5);
        t.castShadow = false;
      }
    };

    if (seg.type === 'turn') {
      floorPiece(0, L);
      const wallSide = seg.turn === 'L' ? 1 : -1;
      place(seg, P.box.get(MAT.rail), L + 0.5, 0, 0.3, L + 2, 1.8, 1);                         // far wall
      place(seg, P.box.get(MAT.carved), L + 0.5, 0, 0.6, L, 0.8, 1.05);
      place(seg, P.box.get(MAT.rail), L / 2, wallSide * (PATH_HALF + 0.5), 0.3, 1, 1.8, L);   // closed side
      // two big carved pillars with glowing gems mark the junction
      for (const x of [-PATH_HALF - 0.4, PATH_HALF + 0.4]) {
        const pm = this.model('pillar');
        if (pm) this.placeModel(seg, pm, L + 0.6, x, GROUND_Y, 5.8 / pm.userData.h0);
        else {
          place(seg, P.cyl.get(MAT.carved), L + 0.6, x, 2.05, 1.1, 5.5, 1.1);
          place(seg, P.box.get(MAT.railDark), L + 0.6, x, 4.95, 1.4, 0.35, 1.4);
        }
        place(seg, P.ball.get(MAT.gem), L + 0.6, x, 5.4, 0.6, 0.7, 0.6);
      }
      // jungle behind the far wall and on the closed side (the open side is where the path continues)
      this.later(seg, () => this.turnJungle(seg, L, wallSide));
      return;
    }
    if (seg.type === 'gap') {
      // a stream has washed the path away: jump it or fall in
      const g0 = 7 + Math.random() * 3, g1 = g0 + 3.4 + this.difficulty * 0.8;
      seg.gap = { s0: g0, s1: g1 };
      floorPiece(0, g0); floorPiece(g1, L);
      curb(0, g0, -1); curb(0, g0, 1); curb(g1, L, -1); curb(g1, L, 1);
      place(seg, P.box.get(MAT.railDark), g0 - 0.15, -1.6, -0.1, 1.4, 0.5, 0.4, 0, 0.2);    // broken edges
      place(seg, P.box.get(MAT.railDark), g1 + 0.2, 1.5, -0.1, 1.2, 0.5, 0.4, 0, -0.2);
      this.river(seg, g0 - 0.1, g1 + 0.1, 28);
      // coins over the gap in a jump arc
      const lane = Math.floor(Math.random() * 3), coins = [];
      for (let i = 0; i < 5; i++) {
        const s = g0 - 1.8 + i * 1.5, y = 0.8 + Math.sin((i / 4) * Math.PI) * 1.3;
        const m = place(seg, P.coin.get(MAT.gold), s, LANES[lane], y, 1, 1, 1, Math.PI / 2, 0);
        coins.push({ s, x: LANES[lane], y, mesh: m, taken: false });
      }
      seg.coins = coins;
      for (const side of [-1, 1]) { this.jungle(seg, 0, g0 - 1.5, side); this.jungle(seg, g1 + 1.5, L, side); }
      return;
    }

    if (seg.type === 'cart') { this.buildCart(seg, floorPiece, curb); return; }
    if (seg.type === 'zip') { this.buildZip(seg, floorPiece, curb); return; }

    // straight: stone causeway, a plank bridge over a river, or a causeway with a shallow pool
    const r = Math.random();
    seg.style = opts.empty ? 'stone' : r < 0.2 ? 'bridge' : r < 0.4 ? 'water' : 'stone';
    if (seg.style === 'bridge') {
      this.bridge(seg, 0, L);
      this.river(seg, 2, L - 2, 34);
    } else if (seg.style === 'water') {
      const w0 = 8 + Math.random() * 8, w1 = w0 + 7 + Math.random() * 3;
      seg.water = { s0: w0, s1: w1 };
      floorPiece(0, w0); floorPiece(w1, L);
      this.pool(seg, w0, w1);
      curb(0, L, -1); curb(0, L, 1);
    } else {
      floorPiece(0, L);
      curb(0, L, -1); curb(0, L, 1);
    }
    if (!opts.empty) {
      const { obstacles, coins, powerups } = fillStraight(seg, P, 8, L - 4, this.speed, this.difficulty);
      seg.obstacles = obstacles; seg.coins = coins; seg.powerups = powerups;
    } else {
      // a friendly line of coins at the start
      for (let i = 0; i < 6; i++) {
        const s = 10 + i * 1.8;
        const m = place(seg, P.coin.get(MAT.gold), s, 0, 0.8, 1, 1, 1, Math.PI / 2, 0);
        seg.coins.push({ s, x: 0, y: 0.8, mesh: m, taken: false });
      }
    }
    const fallSide = seg.style !== 'bridge' && !opts.empty && Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : 0;
    if (fallSide) this.waterfall(seg, L * (0.35 + Math.random() * 0.3), fallSide);
    if (seg.style !== 'bridge') {
      if (Math.random() < 0.4) this.ruins(seg, L * (0.25 + Math.random() * 0.5), Math.random() < 0.5 ? -1 : 1);
      if (Math.random() < 0.4) this.gemPillar(seg, L * (0.2 + Math.random() * 0.6), Math.random() < 0.5 ? -1 : 1);
      if (Math.random() < 0.3) this.outcrop(seg, L * (0.3 + Math.random() * 0.4), Math.random() < 0.5 ? -1 : 1);
    }
    for (const side of [-1, 1]) this.jungle(seg, 0, L, side);   // plants skip the river and the waterfall pond
  }

  // Hanging bridge: wooden deck on beams, rope railings on posts, a river below.
  bridge(seg, s0, s1) {
    const P = this.pools, W = PATH_HALF * 2;
    const n = Math.max(1, Math.round((s1 - s0) / 3.48)), len = (s1 - s0) / n;    // deck tiles of six planks
    for (let i = 0; i < n; i++) {
      const t = place(seg, P.box.get(MAT.deck), s0 + len * (i + 0.5), (Math.random() - 0.5) * 0.1, -0.08, W + 0.5, 0.16, len - 0.04, 0, (Math.random() - 0.5) * 0.015);
      t.rotation.y = seg.yaw + (Math.random() - 0.5) * 0.02;
    }
    for (const x of [-2.4, 0, 2.4]) place(seg, P.box.get(MAT.wood), (s0 + s1) / 2, x, -0.28, 0.3, 0.22, s1 - s0);
    for (const side of [-1, 1]) {
      const x = side * (PATH_HALF + 0.25);
      for (let s = s0 + 1; s < s1; s += 3.4) {
        place(seg, P.cyl.get(MAT.wood), s, x, 0.1, 0.2, 2.2, 0.2);                       // post down into the river
        place(seg, P.box.get(MAT.rope), s, x, 0.85, 0.24, 0.12, 0.24);                    // rope lashing
      }
      for (const y of [1.08, 0.55]) place(seg, P.box.get(MAT.rope), (s0 + s1) / 2, x, y, 0.06, 0.06, s1 - s0);
    }
  }

  // A sunken pool across the path: run straight through the shallow water.
  pool(seg, s0, s1) {
    const P = this.pools, W = PATH_HALF * 2, len = s1 - s0;
    place(seg, P.box.get(MAT.poolBed), (s0 + s1) / 2, 0, -0.75, W, 0.7, len);
    for (let i = 0; i < 6; i++) place(seg, P.ball.get(MAT.rock), s0 + 0.8 + Math.random() * (len - 1.6), (Math.random() - 0.5) * (W - 1), -0.4, 0.5 + Math.random() * 0.6, 0.25, 0.5 + Math.random() * 0.5);
    place(seg, P.plane.get(MAT.water), (s0 + s1) / 2, 0, -0.08, W, len, 1, -Math.PI / 2);
    for (const s of [s0, s1]) place(seg, P.box.get(MAT.railDark), s, 0, -0.1, W, 0.16, 0.2);   // stone lips
  }

  // A waterfall pouring off a mossy cliff beside the path into a pond on the jungle floor.
  waterfall(seg, s, side) {
    const P = this.pools, x = side * (PATH_HALF + 6), top = 6 + Math.random() * 3;
    this.keepClear(seg, s - 5, s + 5, x - 4.5, x + 4.5);
    const h = top - GROUND_Y;
    place(seg, P.rock[0].get(MAT.cliffDark), s, x + side * 3.4, GROUND_Y + h / 2, 6.5, h, 7).castShadow = false;
    place(seg, P.boulder.get(MAT.cliff), s, x + side * 3.2, top, 7.2, 2, 7.4).castShadow = false;
    place(seg, P.ball.get(MAT.leaf), s, x + side * 3.6, top + 0.9, 5.5, 1.6, 5.5).castShadow = false;
    const f = place(seg, P.fall.get(MAT.fall), s, x + side * 0.2, GROUND_Y + h / 2, 2.1, h, 1.1);
    f.rotation.y = seg.yaw - side * Math.PI / 2; f.castShadow = false;
    place(seg, P.ball.get(MAT.foam), s, x + side * 0.6, top + 0.15, 2.8, 0.7, 2.4).castShadow = false;        // lip
    place(seg, P.plane.get(MAT.river), s, x - side * 0.5, GROUND_Y + 0.05, 8, 8, 1, -Math.PI / 2);            // pond
    for (let i = 0; i < 4; i++) place(seg, P.ball.get(MAT.foam), s + (Math.random() - 0.5) * 3, x + (Math.random() - 0.5) * 2, GROUND_Y + 0.1, 1.6 + Math.random(), 0.5, 1.6 + Math.random()).castShadow = false;
    for (let i = 0; i < 5; i++) place(seg, P.boulder.get(MAT.rock), s + (Math.random() - 0.5) * 8, x - side * (3.5 + Math.random()), GROUND_Y, 0.8 + Math.random(), 0.6, 0.9).castShadow = false;
  }

  // a fire bowl on a railing post
  torch(seg, s, x) {
    const P = this.pools;
    place(seg, P.cyl.get(MAT.iron), s, x, 1.28, 0.42, 0.2, 0.42);
    place(seg, P.cone.get(MAT.flame), s, x, 1.62, 0.36, 0.55, 0.36).castShadow = false;
    place(seg, P.cone.get(MAT.flameCore), s, x, 1.52, 0.18, 0.3, 0.18).castShadow = false;
  }

  // a big rock outcrop rising from the jungle floor, with bushes on top
  outcrop(seg, s, side) {
    const P = this.pools, w = 3 + rnd() * 3, top = 2.5 + rnd() * 5, x = side * (PATH_HALF + 4 + w * 0.6 + rnd() * 4);
    const col = this.plant(seg, P.rock[Math.floor(rnd() * 3)], MAT.cliff, s, x, 1, w * 0.7);
    if (!col) return;
    col.scale.set(w, top - GROUND_Y, w); col.position.y += (top - GROUND_Y) / 2;
    const cap = P.boulder.get(MAT.cliffDark);
    cap.position.set(col.position.x, top, col.position.z); cap.scale.set(w * 1.1, 1.2, w * 1.1); cap.castShadow = false;
    cap.userData.veg = true; cap.userData.vr = col.userData.vr; seg.meshes.push(cap);
    if (this.theme !== 'frozen') {
      const b = P.bushJ[0].get(MAT.veg);
      b.position.set(col.position.x, top + 0.3, col.position.z); b.scale.setScalar(w * 0.45); b.castShadow = false;
      b.userData.veg = true; b.userData.vr = col.userData.vr; seg.meshes.push(b);
    }
  }

  // Mine cart ride: rails in all three lanes, stone blocks on the rails (switch lanes), lots of coins.
  buildCart(seg, floorPiece, curb) {
    const P = this.pools, L = seg.length;
    floorPiece(0, L);
    curb(0, L, -1); curb(0, L, 1);
    for (let s = 0.6; s < L; s += 2.2) place(seg, P.box.get(MAT.sleeper), s, 0, 0.04, PATH_HALF * 2 - 0.6, 0.08, 0.35);
    for (const lx of LANES) for (const o of [-0.45, 0.45]) place(seg, P.box.get(MAT.metal), L / 2, lx + o, 0.13, 0.09, 0.1, L);
    // timber mine entrance and exit frames
    for (const s of [1.2, L - 1.2]) {
      for (const x of [-PATH_HALF - 0.2, PATH_HALF + 0.2]) place(seg, P.box.get(MAT.sleeper), s, x, 1.9, 0.4, 3.8, 0.4);
      place(seg, P.box.get(MAT.sleeper), s, 0, 3.9, PATH_HALF * 2 + 1.2, 0.4, 0.5);
    }
    // obstacles on the rails, coins in the free lanes
    for (let s = 14; s < L - 8; s += 13) {
      const free = Math.floor(Math.random() * 3);
      const blocked = [0, 1, 2].filter(l => l !== free);
      const use = this.difficulty > 0.3 && Math.random() < 0.5 ? blocked : [blocked[Math.floor(Math.random() * 2)]];
      for (const l of use) seg.obstacles.push(block(seg, P, s, l));
      coinRow(seg, P, seg.coins, s - 6, 4, free);
    }
    for (const side of [-1, 1]) this.jungle(seg, 0, L, side);
  }

  // Zipline over a wide river: towers on both banks, a cable, and coins along the ride.
  buildZip(seg, floorPiece, curb) {
    const P = this.pools, L = seg.length, a = 3, b = L - 4;
    floorPiece(0, 5); floorPiece(L - 6, L);
    curb(0, 5, -1); curb(0, 5, 1); curb(L - 6, L, -1); curb(L - 6, L, 1);
    this.river(seg, 6.5, L - 7.5, 40);
    for (const s of [a - 1.2, b + 1.6]) {
      for (const x of [-1.4, 1.4]) place(seg, P.cyl.get(MAT.sleeper), s, x, 2.9, 0.35, 5.8, 0.35);
      place(seg, P.box.get(MAT.sleeper), s, 0, 5.4, 3.4, 0.3, 0.3);
    }
    // the cable: one thin box tilted to follow the slope
    const y0 = zipCableY(a, L), y1 = zipCableY(b, L), len = Math.hypot(b - a, y1 - y0);
    place(seg, P.box.get(MAT.chain), (a + b) / 2, 0, (y0 + y1) / 2, 0.06, 0.06, len, -Math.atan2(y0 - y1, b - a), 0);
    for (let s = 8; s < L - 8; s += 1.8) {
      const y = zipCableY(s, L) - 1.6;
      const m = place(seg, P.coin.get(MAT.gold), s, 0, y, 1, 1, 1, Math.PI / 2, 0);
      seg.coins.push({ s, x: 0, y, mesh: m, taken: false });
    }
    for (const side of [-1, 1]) { this.jungle(seg, 0, 5, side); this.jungle(seg, L - 6, L, side); }
  }

  // a huge broken stone slab leaning beside the path
  ruins(seg, s, side) {
    const P = this.pools, x = side * (PATH_HALF + 2.8);
    this.keepClear(seg, s - 2.2, s + 2.6, x - 1.5, x + 1.5);
    place(seg, P.box.get(MAT.slab), s, x, 1.6, 1.6, 5.5 + Math.random() * 2, 2.6, 0, side * (0.1 + Math.random() * 0.12));
    place(seg, P.box.get(MAT.carved), s, x + side * 0.05, 2.2, 1.65, 0.6, 2.65, 0, side * 0.11);
    place(seg, P.box.get(MAT.slab), s + 1.8, x + side * 0.3, GROUND_Y + 0.4, 1.4, 0.8, 1.2, 0.2, 0.3);   // fallen block
    place(seg, P.ball.get(MAT.moss), s - 1.2, x, GROUND_Y + 0.1, 1.2, 0.5, 1.2);
  }

  // a tall carved pillar crowned with a glowing gem, standing just outside the railing
  gemPillar(seg, s, side) {
    const P = this.pools, x = side * (PATH_HALF + 1.1), h = 6 + Math.random() * 3;
    this.keepClear(seg, s - 1, s + 1, x - 1, x + 1);
    const pm = this.model('pillar');
    if (pm) this.placeModel(seg, pm, s, x, GROUND_Y, (h - 0.2 - GROUND_Y) / pm.userData.h0);
    else {
      place(seg, P.cyl.get(MAT.carved), s, x, (h - 1 + GROUND_Y) / 2, 1.1, h - 1 - GROUND_Y, 1.1);
      place(seg, P.box.get(MAT.railDark), s, x, h - 0.85, 1.4, 0.35, 1.4);
    }
    place(seg, P.ball.get(MAT.gem), s, x, h - 0.4, 0.55, 0.65, 0.55);
  }
}
