// Jungle Ruins Runner: optional 3D models (.glb) from the /assets folder.
// assets/models.json lists them. Any model that is missing or fails to load is skipped, and the game
// keeps using its built-in primitive shapes for that part.
//
// Each entry:  "runner": { "file": "models/runner.glb", "height": 1.9, "rotateY": 180,
//                          "clips": { "run": "Run", "jump": "Jump", ... },     // optional exact clip names
//                          "themes": { "frozen": "models/runner_winter.glb" } } // optional per-map variant
import * as THREE from 'three';

const BASE = './assets/';

// Scale a loaded scene to the wanted height, stand it on y = 0 and centre it, inside a wrapper group.
function prepare(gltf, cfg) {
  const wrap = new THREE.Group(), model = gltf.scene;
  wrap.add(model);
  model.rotation.y = THREE.MathUtils.degToRad(cfg.rotateY || 0);
  wrap.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(model);
  const h = box.max.y - box.min.y;
  if (cfg.height && h > 0) model.scale.multiplyScalar(cfg.height / h);
  else if (cfg.scale) model.scale.multiplyScalar(cfg.scale);
  wrap.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.x -= c.x; model.position.z -= c.z; model.position.y -= box.min.y;
  wrap.userData.h0 = Math.max(0.01, box.max.y - box.min.y);   // height at scale 1, used to size props
  model.traverse(o => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = cfg.receiveShadow !== false; if (o.isSkinnedMesh) o.frustumCulled = false; }
  });
  return { object: wrap, animations: gltf.animations || [], cfg };
}

export const Models = {
  loaded: {},     // "name:variant" -> { object, animations, cfg }
  clone: o => o.clone(true),

  async load() {
    let manifest;
    try {
      const r = await fetch(`${BASE}models.json`, { cache: 'no-cache' });
      if (!r.ok) return;
      manifest = await r.json();
    } catch (e) { return; }
    const entries = Object.entries(manifest.models || {}).filter(([, c]) => c && c.file);
    if (!entries.length) return;
    let GLTFLoader;
    try {
      ({ GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'));
      const SU = await import('three/addons/utils/SkeletonUtils.js');
      this.clone = SU.clone;     // copies skinned models correctly too
    } catch (e) { console.info('[models] GLTFLoader unavailable, using built-in shapes'); return; }
    const loader = new GLTFLoader();
    const jobs = [];
    for (const [name, cfg] of entries) {
      for (const [variant, file] of Object.entries({ default: cfg.file, ...(cfg.themes || {}) })) {
        jobs.push(loader.loadAsync(BASE + file)
          .then(g => { this.loaded[`${name}:${variant}`] = prepare(g, cfg); })
          .catch(() => console.info(`[models] ${file} not found, using built-in shapes for "${name}"`)));
      }
    }
    await Promise.all(jobs);
    const names = Object.keys(this.loaded);
    if (names.length) console.info('[models] loaded:', names.join(', '));
  },

  get(name, theme) { return this.loaded[`${name}:${theme}`] || this.loaded[`${name}:default`] || null; },
};

// Hands out copies of a prop model (trees, pillars) and takes them back, like the mesh pools.
export class ModelPool {
  constructor(scene, proto) { this.scene = scene; this.proto = proto; this.free = []; }
  get() {
    let o = this.free.pop();
    if (!o) { o = Models.clone(this.proto.object); o.userData.mpool = this; this.scene.add(o); }
    o.visible = true;
    return o;
  }
  release(o) { o.visible = false; this.free.push(o); }
}

// Find an animation clip: exact name from the manifest first, then by keywords.
export function findClip(clips, exact, words) {
  if (exact) { const c = clips.find(a => a.name === exact); if (c) return c; }
  const low = clips.map(a => [a, a.name.toLowerCase().replace(/^.*\|/, '')]);
  for (const w of words) { const c = low.find(([, n]) => n === w); if (c) return c[0]; }
  for (const w of words) { const c = low.find(([, n]) => n.startsWith(w)); if (c) return c[0]; }
  for (const w of words) { const c = low.find(([, n]) => n.includes(w)); if (c) return c[0]; }
  return null;
}
