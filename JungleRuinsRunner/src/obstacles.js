// Jungle Ruins Runner: shared materials, mesh pools, obstacles and coins.
// Everything on the path is placed in "segment-local" coordinates:
//   s = distance along the segment, x = sideways (right is +), y = height above the path.
// Obstacles also carry a collision box in those same coordinates.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LANE_W = 2.2;
export const LANES = [-LANE_W, 0, LANE_W];
export const PATH_HALF = 3.6;           // the path is 7.2 wide

// ---------------------------------------------------------------- textures drawn in code
// The canvases are repainted by paintTextures() when the map theme changes (see theme.js).
function canvasTex(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.userData.g = c.getContext('2d');
  return t;
}
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mosaicTex = canvasTex(512, 256);   // flagstones in grout: one 7.2 x 3.6 floor piece (square stones)
mosaicTex.wrapT = THREE.RepeatWrapping;   // a long floor plane repeats it along its length
const carvedTex = canvasTex(128, 128);   // carved band for railings and pillars
export const cloudTex = canvasTex(512, 512);   // (unused by the jungle map, kept for themes that want a cloud sea)
export const groundTex = canvasTex(512, 512);  // jungle floor: grass, soil, fallen leaves (snow in the frozen map)
groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
groundTex.repeat.set(50, 50);
cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
cloudTex.repeat.set(8, 8);

// p = theme.tex: { grout: [a, b], groutLine, stones: [...], tuft, carved: { base, line, light }, cloud: { base, puff, shade } }
export function paintTextures(p) {
  let g = mosaicTex.userData.g, w = 512, h = 256, rnd = seeded(7);
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, p.grout[0]); grad.addColorStop(1, p.grout[1]);
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  // 6 x 3 rounded flagstones with jittered corners, each shaded like a slightly domed stone
  const cw = w / 6, ch = h / 3;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) {
    const off = (y % 2) * cw * 0.5, cx = x * cw + off + cw / 2, cy = y * ch + ch / 2;
    for (const dx of off && x === 5 ? [0, -w] : [0]) {      // the shifted row wraps around the edge
      const px = cx + dx, pts = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + 0.39, rr = 0.42 + rnd() * 0.06;
        pts.push([px + Math.cos(a) * cw * rr * 1.05, cy + Math.sin(a) * ch * rr]);
      }
      const col = p.stones[Math.floor(rnd() * p.stones.length)];
      g.beginPath(); pts.forEach(([X, Y], i) => (i ? g.lineTo(X, Y) : g.moveTo(X, Y))); g.closePath();
      g.fillStyle = p.groutLine; g.save(); g.translate(2, 3); g.fill(); g.restore();          // shadow under the stone
      g.fillStyle = col; g.fill();
      const sh = g.createRadialGradient(px - cw * 0.15, cy - ch * 0.18, 2, px, cy, cw * 0.55);
      sh.addColorStop(0, 'rgba(255,255,255,0.28)'); sh.addColorStop(0.6, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.22)');
      g.fillStyle = sh; g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.stroke();
      for (let i = 0; i < 40; i++) {    // grain and pits
        g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + rnd() * 0.08})`;
        g.fillRect(px + (rnd() - 0.5) * cw * 0.7, cy + (rnd() - 0.5) * ch * 0.7, 2 + rnd() * 3, 2 + rnd() * 2);
      }
      if (rnd() < 0.35) {               // a crack
        g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1.5; g.beginPath();
        let X = px + (rnd() - 0.5) * cw * 0.5, Y = cy - ch * 0.3; g.moveTo(X, Y);
        for (let k = 0; k < 4; k++) { X += (rnd() - 0.5) * 14; Y += ch * 0.15; g.lineTo(X, Y); }
        g.stroke();
      }
    }
  }
  // grass and moss growing in the grout
  g.strokeStyle = p.tuft; g.lineWidth = 2;
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w, y = (Math.floor(rnd() * 3) + (rnd() < 0.5 ? 0 : 1)) * ch + (rnd() - 0.5) * 6;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 6, y - 5 - rnd() * 7); g.stroke();
  }
  mosaicTex.needsUpdate = true;

  g = carvedTex.userData.g; w = h = 128;
  g.fillStyle = p.carved.base; g.fillRect(0, 0, w, h);
  g.strokeStyle = p.carved.line; g.lineWidth = 6;
  g.beginPath(); g.arc(w / 2, h / 2, w * 0.3, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(w / 2, h / 2, w * 0.14, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = p.carved.light; g.lineWidth = 3;
  g.beginPath(); g.moveTo(4, 6); g.lineTo(w - 4, 6); g.moveTo(4, h - 6); g.lineTo(w - 4, h - 6); g.stroke();
  carvedTex.needsUpdate = true;

  g = cloudTex.userData.g; w = h = 512; rnd = seeded(3);
  g.fillStyle = p.cloud.base; g.fillRect(0, 0, w, h);
  const puff = (n, rmin, rmax, col) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, r = rmin + rnd() * rmax;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, col); rg.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  };
  puff(70, 30, 70, p.cloud.puff);
  puff(30, 20, 50, p.cloud.shade);
  cloudTex.needsUpdate = true;

  // jungle floor (tiles seamlessly: everything near an edge is drawn again on the other side)
  const q = p.ground;
  g = groundTex.userData.g; w = h = 512; rnd = seeded(29);
  g.fillStyle = q.base; g.fillRect(0, 0, w, h);
  const wrapDraw = (x, y, r, fn) => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) if (x + dx > -r && x + dx < w + r && y + dy > -r && y + dy < h + r) fn(x + dx, y + dy); };
  for (const [n, col, r0, r1] of [[40, q.dark, 20, 60], [30, q.light, 15, 45], [14, q.soil, 18, 50]]) {
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, r = r0 + rnd() * (r1 - r0);
      wrapDraw(x, y, r, (X, Y) => { const rg = g.createRadialGradient(X, Y, 0, X, Y, r); rg.addColorStop(0, col); rg.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = rg; g.fillRect(X - r, Y - r, r * 2, r * 2); });
    }
  }
  for (let i = 0; i < 1800; i++) {      // grass blades
    const x = rnd() * w, y = rnd() * h, c = q.blades[Math.floor(rnd() * q.blades.length)];
    g.strokeStyle = c; g.lineWidth = 1 + rnd() * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 6, y - 4 - rnd() * 8); g.stroke();
  }
  for (let i = 0; i < 160; i++) {       // fallen leaves / pebbles
    const x = rnd() * w, y = rnd() * h, c = q.bits[Math.floor(rnd() * q.bits.length)];
    g.fillStyle = c; g.beginPath(); g.ellipse(x, y, 2 + rnd() * 3, 1 + rnd() * 2, rnd() * 3, 0, Math.PI * 2); g.fill();
  }
  groundTex.needsUpdate = true;
}

// neutral detail textures: the material colour (set per theme) tints them
const rockTex = canvasTex(256, 256);      // layered cliff rock with cracks and lichen
const blockTex = canvasTex(256, 256);     // cut stone blocks for walls, blocks and ruins
const woodTex = canvasTex(256, 64);       // one weathered plank
const deckTex = canvasTex(512, 256);      // six planks side by side: one bridge deck tile (one draw call instead of six)
const waterTex = canvasTex(256, 256);     // ripples and caustics, scrolled over time
const fallTex = canvasTex(128, 256);      // falling water streaks, scrolled over time
const pineTex = canvasTex(128, 128);      // needles
const riverTex = waterTex.clone();        // same ripples, tiled for wide rivers
riverTex.wrapS = riverTex.wrapT = THREE.RepeatWrapping; riverTex.repeat.set(20, 3);
export const FLOW = { water: waterTex, fall: fallTex, river: riverTex };
{
  let g = rockTex.userData.g, rnd = seeded(11);
  g.fillStyle = '#e4e2ea'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 18 + rnd() * 22) {          // strata bands
    g.fillStyle = `rgba(0,0,0,${0.05 + rnd() * 0.12})`; g.fillRect(0, y, 256, 6 + rnd() * 12);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + (rnd() - 0.5) * 6); g.stroke();
  }
  for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.12})`; g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 2); }
  for (let i = 0; i < 14; i++) {                              // vertical cracks
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1 + rnd() * 2; g.beginPath();
    let x = rnd() * 256, y = rnd() * 200; g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 12; y += 8 + rnd() * 14; g.lineTo(x, y); } g.stroke();
  }
  for (let i = 0; i < 26; i++) {                              // yellow-green lichen patches
    const x = rnd() * 256, y = rnd() * 256, r = 4 + rnd() * 12, rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(225,215,90,0.55)'); rg.addColorStop(1, 'rgba(225,215,90,0)'); g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping; rockTex.repeat.set(2, 2);

  g = blockTex.userData.g; rnd = seeded(5);
  g.fillStyle = '#6f6a70'; g.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 4; r++) for (let c = -1; c < 3; c++) {
    const x = c * 128 + (r % 2) * 64 + 3, y = r * 64 + 3, v = 200 + rnd() * 40;
    g.fillStyle = `rgb(${v},${v - 4},${v - 2})`; g.fillRect(x, y, 122, 58);
    const sh = g.createLinearGradient(x, y, x, y + 58); sh.addColorStop(0, 'rgba(255,255,255,0.25)'); sh.addColorStop(1, 'rgba(0,0,0,0.2)');
    g.fillStyle = sh; g.fillRect(x, y, 122, 58);
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.12})`; g.fillRect(x + rnd() * 120, y + rnd() * 56, 2 + rnd() * 4, 2); }
    if (rnd() < 0.3) { g.fillStyle = 'rgba(120,150,60,0.35)'; g.beginPath(); g.ellipse(x + rnd() * 120, y + 56, 20, 8, 0, 0, Math.PI * 2); g.fill(); }
  }
  blockTex.wrapS = blockTex.wrapT = THREE.RepeatWrapping;

  g = woodTex.userData.g; rnd = seeded(9);
  g.fillStyle = '#b98a4e'; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 26; i++) {                              // grain
    g.strokeStyle = `rgba(${rnd() < 0.7 ? '70,40,15' : '230,190,120'},${0.15 + rnd() * 0.25})`; g.lineWidth = 1 + rnd() * 2;
    const y = rnd() * 64; g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + (rnd() - 0.5) * 5); g.stroke();
  }
  for (let i = 0; i < 3; i++) { const x = 30 + rnd() * 200, y = 10 + rnd() * 44; g.fillStyle = 'rgba(60,30,10,0.5)'; g.beginPath(); g.ellipse(x, y, 7, 4, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = 'rgba(40,20,5,0.55)'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 61, 256, 3);
  g.fillStyle = 'rgba(30,15,5,0.7)'; for (const x of [14, 242]) for (const y of [18, 46]) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }   // nails

  g = deckTex.userData.g; rnd = seeded(23);
  g.fillStyle = '#1c120a'; g.fillRect(0, 0, 512, 256);                      // dark gaps between planks
  for (let i = 0; i < 6; i++) {
    const y = i * 256 / 6 + 2, h = 256 / 6 - 4, x0 = rnd() * 10, x1 = 512 - rnd() * 10;
    g.save(); g.beginPath(); g.rect(x0, y, x1 - x0, h); g.clip();
    g.drawImage(woodTex.userData.g.canvas, rnd() * -60, y, 600, h);         // reuse the plank grain
    g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,220,170'},${rnd() * 0.12})`; g.fillRect(0, y, 512, h);
    g.restore();
  }

  g = waterTex.userData.g; rnd = seeded(13);
  g.fillStyle = '#9fe8cf'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.25 + rnd() * 0.4})`; g.lineWidth = 1.5 + rnd() * 2.5;
    const x = rnd() * 256, y = rnd() * 256, r = 10 + rnd() * 26;
    g.beginPath(); g.ellipse(x, y, r, r * 0.45, rnd() * 0.6, 0, Math.PI * (1 + rnd())); g.stroke();
  }
  waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping; waterTex.repeat.set(2, 2);

  g = fallTex.userData.g; rnd = seeded(17);
  const fg = g.createLinearGradient(0, 0, 128, 0); fg.addColorStop(0, '#cfeef0'); fg.addColorStop(0.5, '#ffffff'); fg.addColorStop(1, '#cfeef0');
  g.fillStyle = fg; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${rnd() < 0.6 ? '120,170,190' : '255,255,255'},${0.2 + rnd() * 0.5})`; g.fillRect(rnd() * 128, rnd() * 256, 1 + rnd() * 3, 20 + rnd() * 70); }
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; fallTex.repeat.set(2, 1);

  g = pineTex.userData.g; rnd = seeded(19);
  g.fillStyle = '#d8e8d8'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) { g.strokeStyle = `rgba(${rnd() < 0.6 ? '0,40,10' : '255,255,255'},${0.1 + rnd() * 0.25})`; g.lineWidth = 1.5; const x = rnd() * 128, y = rnd() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 5, y + 5 + rnd() * 6); g.stroke(); }
  pineTex.wrapS = pineTex.wrapT = THREE.RepeatWrapping; pineTex.repeat.set(3, 1);
}

export const MAT = {
  stone: new THREE.MeshStandardMaterial({ color: 0xb8a58a, roughness: 0.95 }),
  stone2: new THREE.MeshStandardMaterial({ color: 0xa8957a, roughness: 0.95 }),
  stone3: new THREE.MeshStandardMaterial({ color: 0xc4b298, roughness: 0.95 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x6f6352, roughness: 1 }),
  moss: new THREE.MeshStandardMaterial({ color: 0x5f8a3a, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 }),
  bark: new THREE.MeshStandardMaterial({ color: 0x5a3d22, roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x3f7d32, roughness: 0.9 }),
  leaf2: new THREE.MeshStandardMaterial({ color: 0x5b9a3a, roughness: 0.9 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.45, roughness: 0.3, emissive: 0xb07800, emissiveIntensity: 0.9 }),
  pit: new THREE.MeshBasicMaterial({ color: 0x1a140e }),
  mosaic: new THREE.MeshStandardMaterial({ map: mosaicTex, roughness: 0.85 }),
  rail: new THREE.MeshStandardMaterial({ color: 0x9e99ad, roughness: 0.9 }),
  railDark: new THREE.MeshStandardMaterial({ color: 0x6f6a82, roughness: 0.95 }),
  carved: new THREE.MeshStandardMaterial({ map: carvedTex, roughness: 0.9 }),
  gem: new THREE.MeshStandardMaterial({ color: 0x3dff8a, emissive: 0x13c25a, emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.3 }),
  grass: new THREE.MeshStandardMaterial({ color: 0xc9d64a, roughness: 0.8 }),
  rock: new THREE.MeshStandardMaterial({ color: 0x77738a, roughness: 1 }),
  cliff: new THREE.MeshStandardMaterial({ color: 0x8b8e8a, roughness: 1, flatShading: true }),
  cliffDark: new THREE.MeshStandardMaterial({ color: 0x5f6b72, roughness: 1, flatShading: true }),
  slab: new THREE.MeshStandardMaterial({ color: 0xc2c0b4, roughness: 0.95, flatShading: true }),
  chain: new THREE.MeshStandardMaterial({ color: 0x4a4038, metalness: 0.6, roughness: 0.5 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x8d8f96, metalness: 0.8, roughness: 0.35 }),
  sleeper: new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 }),
  pwMagnet: new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xc01818, emissiveIntensity: 1.2, roughness: 0.3 }),
  pwShield: new THREE.MeshStandardMaterial({ color: 0x5ab8ff, emissive: 0x1d6fd8, emissiveIntensity: 1.3, roughness: 0.2, transparent: true, opacity: 0.85 }),
  pwBoost: new THREE.MeshStandardMaterial({ color: 0xffe14d, emissive: 0xe0a000, emissiveIntensity: 1.5, roughness: 0.3 }),
  plank: new THREE.MeshStandardMaterial({ map: woodTex, color: 0xffffff, roughness: 0.85 }),
  deck: new THREE.MeshStandardMaterial({ map: deckTex, color: 0xffffff, roughness: 0.85 }),
  rope: new THREE.MeshStandardMaterial({ color: 0xc9a36a, roughness: 1 }),
  water: new THREE.MeshStandardMaterial({ map: waterTex, color: 0x3fd8a4, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.72, emissive: 0x0b5a46, emissiveIntensity: 0.35, depthWrite: false }),
  poolBed: new THREE.MeshStandardMaterial({ color: 0x2f7a6a, roughness: 1 }),
  river: new THREE.MeshStandardMaterial({ map: riverTex, color: 0x2f9a8a, roughness: 0.12, metalness: 0.15, emissive: 0x0b4a40, emissiveIntensity: 0.35 }),
  fall: new THREE.MeshStandardMaterial({ map: fallTex, color: 0xeafcff, roughness: 0.3, transparent: true, opacity: 0.92, emissive: 0x9fdcec, emissiveIntensity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  foam: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.75, depthWrite: false }),
  // flames add light to what is behind them and skip tone mapping, so they stay a real fiery orange
  flame: new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  flameCore: new THREE.MeshBasicMaterial({ color: 0xffc23a, toneMapped: false }),   // just above 1: glows with bloom
  iron: new THREE.MeshStandardMaterial({ color: 0x3a3230, metalness: 0.6, roughness: 0.5 }),
  pine: new THREE.MeshStandardMaterial({ map: pineTex, color: 0x2e7a3c, roughness: 0.9, flatShading: true }),
  pine2: new THREE.MeshStandardMaterial({ map: pineTex, color: 0x3f9446, roughness: 0.9, flatShading: true }),
  pineV: new THREE.MeshStandardMaterial({ map: pineTex, color: 0xffffff, vertexColors: true, roughness: 0.9, flatShading: true }),
  veg: new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, flatShading: true }),   // trees, palms, bushes, ferns
  ground: new THREE.MeshStandardMaterial({ map: groundTex, color: 0xffffff, roughness: 1 }),
  mud: new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1 }),
};
// box faces: +x, -x, +y (top), -y, +z, -z
for (const k of ['cliff', 'cliffDark', 'rock']) { MAT[k].map = rockTex; }
MAT.slab.map = blockTex;
MAT.floor = [MAT.rail, MAT.rail, MAT.mosaic, MAT.railDark, MAT.rail, MAT.rail];

// Roughen a geometry: every vertex is pushed in/out by a hash of its position, so shared
// corners (seams, caps) move together and the surface stays closed. Gives craggy rock.
export function craggy(geo, amount = 0.18, seed = 1) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.3) * 43758.5453; return h - Math.floor(h); };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = hash(Math.round(v.x * 50), Math.round(v.y * 50), Math.round(v.z * 50));
    const ring = hash(0, Math.round(v.y * 50), 7) - 0.5;            // whole rings shift a little: ledges
    const r = 1 + (k - 0.5) * 2 * amount;
    p.setXYZ(i, v.x * r + ring * amount * 0.6, v.y + (k - 0.5) * amount * 0.25, v.z * r + ring * amount * 0.3);
  }
  geo.computeVertexNormals();
  return geo;
}

// Merge every mesh in a group into one mesh per material (same look, far fewer draw calls).
// Only for things that never change shape: mountains, floating islands, clouds.
export function mergeGroup(group) {
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert(), by = new Map();
  group.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!by.has(o.material)) by.set(o.material, []);
    by.get(o.material).push(g);
  });
  const out = new THREE.Group();
  out.position.copy(group.position); out.quaternion.copy(group.quaternion); out.scale.copy(group.scale);
  for (const [m, gs] of by) { out.add(new THREE.Mesh(mergeGeometries(gs), m)); gs.forEach(x => x.dispose()); }
  return out;
}

// A whole pine crown (three cones) as one geometry, with the layer colours baked in as vertex colours.
function pineCrown(colors) {
  const parts = [[0.36, 0.62, 0.42], [0.56, 0.48, 0.36], [0.76, 0.32, 0.3]].map(([y, w, h], i) => {
    const g = new THREE.ConeGeometry(0.5, 1, 8).toNonIndexed();
    g.rotateY(i); g.scale(w, h, w); g.translate(0, y, 0);
    const c = new THREE.Color(colors[i]), a = new Float32Array(g.attributes.position.count * 3);
    for (let j = 0; j < a.length; j += 3) { a[j] = c.r; a[j + 1] = c.g; a[j + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  });
  return mergeGeometries(parts);
}

// ---------------------------------------------------------------- vegetation (one geometry each, colours baked in)
const tint = (g, hex) => {
  g = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let j = 0; j < a.length; j += 3) { a[j] = c.r; a[j + 1] = c.g; a[j + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const at = (g, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
  g.scale(sx, sy, sz); g.rotateX(rx); g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); return g;
};
// big broadleaf jungle tree, about 9 units tall: buttress roots, a trunk, branches, a layered canopy and vines
function jungleTree(seed, leaves, bark = 0x5a3b24) {
  let x = seed * 9301 + 49297; const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  const H = 6.5 + rnd() * 2.5, parts = [];
  parts.push(tint(craggy(new THREE.CylinderGeometry(0.3, 0.55, H, 7, 4), 0.06, seed), bark).translate(0, H / 2, 0));
  for (let i = 0; i < 4; i++) parts.push(tint(at(new THREE.ConeGeometry(0.28, 1.6, 4), Math.cos(i * 1.6) * 0.45, 0.6, Math.sin(i * 1.6) * 0.45, 1, 1, 1, 0, i * 1.6, 0.5), bark));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + rnd(), y = H * (0.6 + rnd() * 0.25);
    parts.push(tint(at(new THREE.CylinderGeometry(0.09, 0.15, 2.4, 5), Math.cos(a) * 0.9, y + 0.7, Math.sin(a) * 0.9, 1, 1, 1, 0, -a, 0.9), bark));
  }
  const n = 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd(), d = i === 0 ? 0 : 1.4 + rnd() * 1.3, r = 1.5 + rnd() * 1.1;
    parts.push(tint(at(craggy(new THREE.IcosahedronGeometry(1, 1), 0.18, seed + i), Math.cos(a) * d, H + 0.4 + rnd() * 1.4 - d * 0.25, Math.sin(a) * d, r, r * 0.62, r), leaves[i % leaves.length]));
  }
  for (let i = 0; i < 3; i++) {   // hanging vines
    const a = rnd() * 6, d = 1.8 + rnd() * 1.2, l = 2 + rnd() * 2.5;
    parts.push(tint(at(new THREE.CylinderGeometry(0.035, 0.035, l, 3), Math.cos(a) * d, H - l / 2 + 0.2, Math.sin(a) * d), leaves[1]));
  }
  return mergeGeometries(parts);
}
// palm: a curved trunk and drooping fronds
function palm(seed, leaves) {
  let x = seed * 7919 + 13; const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  const parts = [], segs = 7, bend = 0.12 + rnd() * 0.1;
  let px = 0, py = 0;
  for (let i = 0; i < segs; i++) {
    parts.push(tint(at(new THREE.CylinderGeometry(0.16, 0.21, 1.05, 6), px, py + 0.5, 0, 1, 1, 1, 0, 0, -bend * i * 0.5), i % 2 ? 0x7a5a3a : 0x6a4a2e));
    px += Math.sin(bend * i * 0.5) * 1.0; py += Math.cos(bend * i * 0.5) * 1.0;
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const f = new THREE.ConeGeometry(0.42, 3.4, 4);
    f.scale(1, 1, 0.18); f.translate(0, 1.7, 0);          // frond pointing up from its base
    f.rotateZ(-(Math.PI / 2 - 0.35 + rnd() * 0.3));       // tip it outward and let it droop
    f.rotateY(a); f.translate(px, py, 0);
    parts.push(tint(f, leaves[i % leaves.length]));
  }
  for (let i = 0; i < 3; i++) parts.push(tint(at(new THREE.IcosahedronGeometry(0.17, 0), px + Math.cos(i * 2) * 0.25, py - 0.2, Math.sin(i * 2) * 0.25), 0x4a3320));
  return mergeGeometries(parts);
}
// low leafy bush, optionally dotted with flowers
function bush(seed, leaves, flowers = []) {
  let x = seed * 4129 + 7; const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  const parts = [], n = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6, d = i ? 0.4 + rnd() * 0.4 : 0, r = 0.5 + rnd() * 0.35;
    parts.push(tint(at(craggy(new THREE.IcosahedronGeometry(1, 1), 0.15, seed + i), Math.cos(a) * d, r * 0.75, Math.sin(a) * d, r, r * 0.8, r), leaves[i % leaves.length]));
  }
  for (let i = 0; i < flowers.length * 3; i++) {
    const a = rnd() * 6, e = 0.3 + rnd() * 0.9, r = 0.85;
    parts.push(tint(at(new THREE.IcosahedronGeometry(0.11, 0), Math.cos(a) * Math.cos(e) * r, 0.5 + Math.sin(e) * r * 0.7, Math.sin(a) * Math.cos(e) * r), flowers[i % flowers.length]));
  }
  return mergeGeometries(parts);
}
// fern: a fan of flat fronds
function fern(seed, leaves) {
  const parts = [];
  for (let i = 0; i < 9; i++) {
    const f = new THREE.ConeGeometry(0.2, 1.7, 3);
    f.scale(1, 1, 0.25); f.translate(0, 0.85, 0); f.rotateZ(-(0.55 + (i % 3) * 0.18)); f.rotateY((i / 9) * Math.PI * 2 + seed);
    parts.push(tint(f, leaves[i % leaves.length]));
  }
  return mergeGeometries(parts);
}
const JL = [0x2f7d2e, 0x3f9a34, 0x23662a, 0x56ad3c];          // jungle leaf greens
const FL = [0xf2f6fa, 0xdfe8f0, 0xc9d6e2];                    // snow-covered
const FLOWERS = [0xff5a8a, 0xffd23f, 0xff7a2f, 0xc85cff, 0xffffff];

const GEO = {
  treeJ0: jungleTree(1, JL), treeJ1: jungleTree(2, [JL[1], JL[3], JL[0]]), treeJ2: jungleTree(3, [JL[2], JL[0], JL[1]], 0x6b4a2e),
  palmJ0: palm(1, [0x3f9a34, 0x56ad3c]), palmJ1: palm(2, [0x2f7d2e, 0x4a9c36]),
  bushJ0: bush(1, JL, FLOWERS.slice(0, 2)), bushJ1: bush(2, [JL[1], JL[3]], FLOWERS.slice(2, 4)), bushJ2: bush(3, [JL[0], JL[2]]),
  fernJ: fern(1, [0x4fae3a, 0x6cc24a, 0x3f9a34]),
  bushF0: bush(4, FL), bushF1: bush(5, [FL[1], FL[2]]),
  pineJ: pineCrown([0x2e7a3c, 0x3f9446, 0x2e7a3c]),     // jungle pine
  pineF: pineCrown([0x2f5d4a, 0xeef5fb, 0x2f5d4a]),     // snowy pine
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone: new THREE.ConeGeometry(0.5, 1, 9),
  ball: new THREE.IcosahedronGeometry(0.5, 1),
  coin: new THREE.CylinderGeometry(0.32, 0.32, 0.08, 18),
  torus: new THREE.TorusGeometry(0.4, 0.13, 8, 18, Math.PI),     // horseshoe magnet
  plane: new THREE.PlaneGeometry(1, 1),
  fall: new THREE.CylinderGeometry(1, 1, 1, 14, 1, true, -Math.PI / 2, Math.PI),   // half tube for waterfalls
  rock0: craggy(new THREE.CylinderGeometry(0.42, 0.5, 1, 8, 6), 0.16, 1),            // rock columns, three shapes
  rock1: craggy(new THREE.CylinderGeometry(0.38, 0.52, 1, 7, 5), 0.2, 2),
  rock2: craggy(new THREE.CylinderGeometry(0.46, 0.5, 1, 9, 7), 0.14, 3),
  boulder: craggy(new THREE.IcosahedronGeometry(0.5, 1), 0.14, 4),
  puff: new THREE.IcosahedronGeometry(0.5, 2),
};

// A pool of meshes of one shape. get() hands out a hidden mesh (or makes a new one), release() hides it again.
// Meshes are added to the scene once and reused, so long runs do not leak memory.
export class Pool {
  constructor(scene, geo, castShadow = true, receiveShadow = true) {
    this.scene = scene; this.geo = geo; this.free = []; this.made = 0;
    this.cast = castShadow; this.receive = receiveShadow;
  }
  get(mat) {
    let m = this.free.pop();
    if (!m) {
      m = new THREE.Mesh(this.geo, mat);
      m.castShadow = this.cast; m.receiveShadow = this.receive;
      m.matrixAutoUpdate = true;
      this.scene.add(m);
      this.made++;
    }
    m.material = mat;
    m.visible = true;
    m.castShadow = this.cast;
    m.userData.veg = false;
    m.rotation.set(0, 0, 0);
    return m;
  }
  release(m) { m.visible = false; this.free.push(m); }
}

// Flat floor plane whose texture repeats n times along its length (one draw call for a whole stretch).
const floorGeos = [];
function floorGeo(n) {
  if (!floorGeos[n]) {
    const g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * n);
    floorGeos[n] = g;
  }
  return floorGeos[n];
}

export function makePools(scene) {
  const floor = [];
  return {
    floor,                                       // floor[n]: plane with n tiles, made on first use
    floorN(n) { return (floor[n] ||= new Pool(scene, floorGeo(n), false, true)); },
    box: new Pool(scene, GEO.box),
    cyl: new Pool(scene, GEO.cyl),
    cone: new Pool(scene, GEO.cone, true, false),
    ball: new Pool(scene, GEO.ball, true, false),
    coin: new Pool(scene, GEO.coin, false, false),
    torus: new Pool(scene, GEO.torus, true, false),
    plane: new Pool(scene, GEO.plane, false, true),
    fall: new Pool(scene, GEO.fall, false, false),
    rock: [0, 1, 2].map(i => new Pool(scene, GEO['rock' + i])),
    boulder: new Pool(scene, GEO.boulder),
    pineJ: new Pool(scene, GEO.pineJ, true, false),
    treeJ: [0, 1, 2].map(i => new Pool(scene, GEO['treeJ' + i], true, true)),
    palmJ: [0, 1].map(i => new Pool(scene, GEO['palmJ' + i], true, false)),
    bushJ: [0, 1, 2].map(i => new Pool(scene, GEO['bushJ' + i], false, true)),
    fernJ: new Pool(scene, GEO.fernJ, false, false),
    bushF: [0, 1].map(i => new Pool(scene, GEO['bushF' + i], false, true)),
    pineF: new Pool(scene, GEO.pineF, true, false),
  };
}

// Put a pooled mesh at segment-local (s, x, y), sized (w = sideways, h = height, l = along the path).
// world position of a segment-local point (for effects such as fire sparks)
place.world = (seg, s, x) => ({ x: seg.origin.x + seg.fwd.x * s + seg.right.x * x, y: seg.origin.y, z: seg.origin.z + seg.fwd.z * s + seg.right.z * x });
export function place(seg, mesh, s, x, y, w, h, l, extraRotX = 0, extraRotZ = 0) {
  const f = seg.fwd, r = seg.right;
  mesh.position.set(seg.origin.x + f.x * s + r.x * x, seg.origin.y + y, seg.origin.z + f.z * s + r.z * x);
  mesh.scale.set(w, h, l);
  mesh.rotation.set(extraRotX, seg.yaw, extraRotZ, 'YXZ');
  seg.meshes.push(mesh);
  return mesh;
}

const rnd = Math.random;

// ---------------------------------------------------------------- obstacle builders
// Each returns { kind, s, box: { s0, s1, x0, x1, y0, y1 } } and places its meshes.

// Low crumbled wall across the whole path: jump over it.
function barrier(seg, pools, s) {
  place(seg, pools.box.get(MAT.rail), s, 0, 0.36, PATH_HALF * 2 - 0.2, 0.72, 0.55);
  place(seg, pools.box.get(MAT.carved), s, 0, 0.38, PATH_HALF * 2 - 0.6, 0.42, 0.58);
  place(seg, pools.box.get(MAT.grass), s, 0, 0.75, PATH_HALF * 2 - 0.4, 0.06, 0.6);
  for (const x of [-2.6, -0.4, 1.8]) place(seg, pools.ball.get(MAT.rock), s, x + rnd() * 0.5, 0.82, 0.55, 0.3, 0.45);
  return { kind: 'barrier', s, box: { s0: s - 0.3, s1: s + 0.3, x0: -PATH_HALF, x1: PATH_HALF, y0: 0, y1: 0.78 } };
}

// Stone gate with a beam at head height: slide under it.
function gate(seg, pools, s) {
  for (const x of [-PATH_HALF - 0.1, PATH_HALF + 0.1]) {
    place(seg, pools.cyl.get(MAT.carved), s, x, 1.7, 0.85, 3.4, 0.85);
    place(seg, pools.box.get(MAT.railDark), s, x, 3.5, 1.1, 0.3, 1.1);
    place(seg, pools.ball.get(MAT.gem), s, x, 3.85, 0.5, 0.6, 0.5);
  }
  place(seg, pools.box.get(MAT.rail), s, 0, 1.62, PATH_HALF * 2 + 0.9, 0.6, 0.6);
  place(seg, pools.box.get(MAT.railDark), s, 0, 1.95, PATH_HALF * 2 + 0.6, 0.1, 0.65);
  for (const x of [-1.2, 1.1]) place(seg, pools.box.get(MAT.chain), s, x, 1.05, 0.08, 0.6, 0.08);
  return { kind: 'gate', s, box: { s0: s - 0.3, s1: s + 0.3, x0: -PATH_HALF, x1: PATH_HALF, y0: 1.3, y1: 1.95 } };
}

// Heavy stone beam lying across two broken pillars: slide under it.
function log(seg, pools, s) {
  const W = PATH_HALF * 2 + 1.4, tilt = (Math.random() - 0.5) * 0.04;
  for (const x of [-PATH_HALF - 0.25, PATH_HALF + 0.25]) {
    place(seg, pools.cyl.get(MAT.carved), s, x, 0.95, 0.95, 1.9, 0.95);                      // broken pillar
    place(seg, pools.boulder.get(MAT.slab), s, x, 1.95, 1.05, 0.35, 1.05).castShadow = false; // its cracked top
  }
  place(seg, pools.box.get(MAT.slab), s, 0, 1.585, W, 0.63, 0.75, 0, tilt);                  // the beam
  place(seg, pools.box.get(MAT.carved), s, 0, 1.6, W - 1.2, 0.3, 0.78, 0, tilt);             // carved band
  place(seg, pools.box.get(MAT.moss), s, 0.4, 1.93, W * 0.6, 0.08, 0.6, 0, tilt).castShadow = false;
  place(seg, pools.boulder.get(MAT.slab), s + 0.9, PATH_HALF - 0.6, 0.12, 0.5, 0.25, 0.4).castShadow = false;  // rubble
  return { kind: 'log', s, box: { s0: s - 0.3, s1: s + 0.3, x0: -PATH_HALF, x1: PATH_HALF, y0: 1.27, y1: 1.9 } };
}

// A fire pit filling one lane: tall flames, so go round it (change lane).
export function block(seg, pools, s, lane) {
  const x = LANES[lane];
  place(seg, pools.cyl.get(MAT.railDark), s, x, 0.22, 2.0, 0.44, 1.6);                       // stone ring
  place(seg, pools.cyl.get(MAT.carved), s, x, 0.38, 1.9, 0.12, 1.5).castShadow = false;
  place(seg, pools.boulder.get(MAT.iron), s, x, 0.45, 1.6, 0.3, 1.25).castShadow = false;    // glowing coals
  const flames = [];
  for (const [dx, ds, w, h, core] of [[0, 0, 1.15, 2.3, false], [-0.45, 0.25, 0.8, 1.7, false], [0.45, -0.25, 0.85, 1.8, false], [0, 0, 0.55, 1.5, true], [0.3, 0.2, 0.4, 1.1, true]]) {
    const m = place(seg, pools.cone.get(core ? MAT.flameCore : MAT.flame), s + ds, x + dx, 0.45 + h / 2, w, h, w);
    m.castShadow = false;
    flames.push({ m, h, y: 0.45, ph: Math.random() * 6 });
  }
  (seg.flames ||= []).push(...flames);
  (seg.fires ||= []).push(place.world(seg, s, x));
  return { kind: 'block', fire: true, s, lane, box: { s0: s - 0.8, s1: s + 0.8, x0: x - 1.0, x1: x + 1.0, y0: 0, y1: 2.4 } };
}

// ---------------------------------------------------------------- power-ups
// magnet (red horseshoe), shield (blue orb), boost (golden arrow); they float and spin above a lane
export function placePowerup(seg, pools, s, lane, kind) {
  const x = LANES[lane], y = 1.1;
  let m;
  if (kind === 'magnet') m = place(seg, pools.torus.get(MAT.pwMagnet), s, x, y, 1, 1, 1);
  else if (kind === 'shield') m = place(seg, pools.ball.get(MAT.pwShield), s, x, y, 0.8, 0.8, 0.8);
  else m = place(seg, pools.cone.get(MAT.pwBoost), s, x, y, 0.6, 0.9, 0.6, -Math.PI / 2, 0);
  return { s, x, y, kind, mesh: m, taken: false };
}
const POWER_KINDS = ['magnet', 'shield', 'boost'];

// ---------------------------------------------------------------- coins
export function coinRow(seg, pools, list, s0, n, lane, yFn) {
  for (let i = 0; i < n; i++) {
    const s = s0 + i * 1.6, y = yFn ? yFn(i, n) : 0.8;
    const m = place(seg, pools.coin.get(MAT.gold), s, LANES[lane], y, 1, 1, 1, Math.PI / 2, 0);
    list.push({ s, x: LANES[lane], y, mesh: m, taken: false });
  }
}

// Fill a straight stretch [sFrom, sTo] with obstacles and coins.
// `gapT` is the time (seconds) between obstacles; it shrinks as the run gets harder.
export function fillStraight(seg, pools, sFrom, sTo, speed, difficulty, powerChance = 0.25) {
  const obstacles = [], coins = [], powerups = [];
  // sometimes a power-up floats in the calm stretch before the first obstacle
  if (Math.random() < powerChance) powerups.push(placePowerup(seg, pools, sFrom - 4, Math.floor(rnd() * 3), POWER_KINDS[Math.floor(rnd() * 3)]));
  const spacing = Math.max(9, speed * (1.05 - difficulty * 0.35));
  let s = sFrom;
  let lastCoinLane = 1;
  while (s < sTo) {
    const r = rnd();
    let o;
    if (r < 0.26) {
      o = barrier(seg, pools, s);
      // coins arc over the wall
      coinRow(seg, pools, coins, s - 3.2, 5, lastCoinLane, (i, n) => 0.8 + Math.sin((i / (n - 1)) * Math.PI) * 1.2);
    } else if (r < 0.44) {
      o = gate(seg, pools, s);
      coinRow(seg, pools, coins, s - 3.2, 5, lastCoinLane, () => 0.45);
    } else if (r < 0.58) {
      o = log(seg, pools, s);
      coinRow(seg, pools, coins, s - 3.2, 5, lastCoinLane, () => 0.45);
    } else {
      // one or two blocked lanes, always at least one free
      const two = rnd() < 0.25 + difficulty * 0.4;
      const free = Math.floor(rnd() * 3);
      const blocked = [0, 1, 2].filter(l => l !== free);
      const use = two ? blocked : [blocked[Math.floor(rnd() * 2)]];
      for (const l of use) obstacles.push(block(seg, pools, s, l));
      coinRow(seg, pools, coins, s - 4, 6, free);
      lastCoinLane = free;
      s += spacing;
      continue;
    }
    obstacles.push(o);
    if (rnd() < 0.5) lastCoinLane = Math.floor(rnd() * 3);
    s += spacing;
  }
  return { obstacles, coins, powerups };
}

export function boxesOverlap(a, b) {
  return a.s0 < b.s1 && a.s1 > b.s0 && a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}
