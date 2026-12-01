// Jungle Ruins Runner: map themes. A theme recolours the shared materials, repaints the path
// textures, and sets the sky, fog, lights and weather. Switching themes needs no new meshes.
import * as THREE from 'three';
import { MAT, paintTextures } from './obstacles.js';

export const THEMES = {
  jungle: {
    name: 'Jungle Ruins', icon: '🌴',
    // warm sunset over lavender rock columns, lush greens and a golden mosaic path
    sky: ['#ff5f3a', '#ff9447', '#ffc785', '#ffe7c9'],
    sunGlow: { x: 0.72, y: 0.66, r: 0.42, color: '255,236,190' },
    fog: [0xe8c89a, 26, 150],
    hemi: [0xfff0d8, 0x6a5a8c, 1.2],
    sun: [0xffc78f, 2.45],
    exposure: 1.08,
    peaks: [0x3f6b48, 0x7d9c80],
    cloudPuff: 0xffeadc,
    dust: [0.86, 0.68, 0.42],
    snow: false,
    tex: {
      grout: ['#f6c43c', '#e0921c'], groutLine: 'rgba(110,60,10,0.6)', tuft: 'rgba(170,210,40,0.9)',
      stones: ['#8ea0d6', '#a99ccc', '#7d9cc0', '#bba2cc', '#8fbdb4', '#d2bf98'],
      carved: { base: '#b4a6cc', line: '#6e5f92', light: '#d9cff0' },
      cloud: { base: '#f7dcc6', puff: 'rgba(255,255,255,0.8)', shade: 'rgba(180,140,200,0.25)' },
      ground: { base: '#4c6a2a', dark: 'rgba(30,50,15,0.5)', light: 'rgba(130,160,60,0.35)', soil: 'rgba(110,78,40,0.5)',
        blades: ['rgba(90,140,40,0.85)', 'rgba(140,180,60,0.7)', 'rgba(55,95,28,0.85)'], bits: ['#b8702a', '#8a5a2a', '#d0a84a', '#6e5e50', '#a03a2a'] },
    },
    mat: {
      stone: 0xc8b08a, slab: 0xe6d3ae, dark: 0x6b5a78, moss: 0x4f9a35,
      leaf: 0x2c8f3c, leaf2: 0x67c23c, grass: 0xd6e64a, bark: 0x5c3a22,
      rock: 0x9a8fbe, cliff: 0xa596c8, cliffDark: 0x7a70a8,   // brighter: the rock texture darkens them
      rail: 0xb8a8cc, railDark: 0x7b6b98,
      gem: [0x4dffa0, 0x16d06a],
    },
  },
  frozen: {
    name: 'Frozen Temple', icon: '❄️',
    sky: ['#2f6fcf', '#6aa8ec', '#b9def8', '#eef8fe'],
    sunGlow: { x: 0.3, y: 0.62, r: 0.38, color: '235,248,255' },
    fog: [0xd4e8f8, 24, 150],
    hemi: [0xeaf4ff, 0x4f6a96, 1.25],
    sun: [0xe8f3ff, 2.1],
    exposure: 1.04,
    peaks: [0x7f9fca, 0xd6e4f2],
    cloudPuff: 0xf6fbff,
    dust: [0.93, 0.96, 1.0],
    snow: true,
    flow: false,                   // water is frozen solid
    tex: {
      grout: ['#cfe6f5', '#9fc6e2'], groutLine: 'rgba(60,100,140,0.45)', tuft: 'rgba(255,255,255,0.9)',
      stones: ['#e8f1f8', '#c9dbe9', '#b7cde0', '#dfe9f2', '#a9c2d8', '#f4f8fb'],
      carved: { base: '#9fb4c8', line: '#5f7690', light: '#dbe7f2' },
      cloud: { base: '#e3edf5', puff: 'rgba(255,255,255,0.85)', shade: 'rgba(120,150,190,0.22)' },
      ground: { base: '#e9f1f7', dark: 'rgba(150,175,210,0.35)', light: 'rgba(255,255,255,0.7)', soil: 'rgba(175,195,215,0.3)',
        blades: ['rgba(205,220,235,0.6)', 'rgba(110,135,105,0.35)'], bits: ['#c4d2e0', '#a5b6c8', '#ffffff'] },
    },
    mat: {
      stone: 0xc9d6e2, stone2: 0xb6c6d4, stone3: 0xd9e3ec, dark: 0x5d6b7c, moss: 0xf2f7fb,
      wood: 0x6b5a4a, bark: 0x4e3f34, leaf: 0x2f5d4a, leaf2: 0xeaf3fa, grass: 0xf1f7fc,
      rock: 0x8aa0c4, cliff: 0x9fb8d8, cliffDark: 0x6884b0, slab: 0xd5e4f2,
      rail: 0xa8bed8, railDark: 0x6f88aa, chain: 0x3c4756,
      plank: 0xc8d4e0, deck: 0xc8d4e0, rope: 0xd8dde4, water: 0xbfe8ff, river: 0xcfe8f6, mud: 0xb9c8d6, poolBed: 0x7a9cc0, fall: 0xdff4ff, foam: 0xf4faff,
      pine: 0x2f5d4a, pine2: 0xeef5fb,
      gem: [0x7fe0ff, 0x1aa6e0],   // [colour, emissive]
    },
  },
};

// remember the jungle (default) colours so we can always go back
const BASE = {};
for (const [k, m] of Object.entries(MAT)) if (m && m.color) BASE[k] = [m.color.getHex(), m.emissive ? m.emissive.getHex() : null];

function skyTexture(stops, glow) {
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, H);
  [0, 0.35, 0.62, 1].forEach((t, i) => grad.addColorStop(t, stops[i]));
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  if (glow) {
    // soft sun glow and a few long thin clouds
    const x = glow.x * W, y = glow.y * H, r = glow.r * W;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${glow.color},0.95)`); rg.addColorStop(0.08, `rgba(${glow.color},0.75)`); rg.addColorStop(1, `rgba(${glow.color},0)`);
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (const [cx, cy, w] of [[0.18, 0.3, 0.3], [0.55, 0.22, 0.26], [0.8, 0.4, 0.22], [0.35, 0.48, 0.34]]) {
      g.beginPath(); g.ellipse(cx * W, cy * H, w * W * 0.5, 4, 0, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ctx: { scene, renderer, hemi, sun, world, fx }
export function applyTheme(id, ctx) {
  const th = THEMES[id] || THEMES.jungle;
  for (const [k, [col, emi]] of Object.entries(BASE)) {
    const m = MAT[k], o = th.mat[k];
    if (Array.isArray(o)) { m.color.setHex(o[0]); if (m.emissive) m.emissive.setHex(o[1]); }
    else { m.color.setHex(o ?? col); if (m.emissive && emi !== null) m.emissive.setHex(emi); }
  }
  paintTextures(th.tex);
  const { scene, renderer, hemi, sun, world, fx } = ctx;
  if (scene.background) scene.background.dispose();
  scene.background = skyTexture(th.sky, th.sunGlow);
  const fs = ctx.fogScale || 1;   // lower quality tiers see a little less far (fewer things to draw)
  scene.fog.color.setHex(th.fog[0]); scene.fog.near = th.fog[1] * fs; scene.fog.far = th.fog[2] * fs;
  hemi.color.setHex(th.hemi[0]); hemi.groundColor.setHex(th.hemi[1]); hemi.intensity = th.hemi[2];
  sun.color.setHex(th.sun[0]); sun.intensity = th.sun[1];
  renderer.toneMappingExposure = th.exposure;
  world.setTheme(id, th);
  fx.setTheme(th);
  document.body.dataset.theme = id;
  return th;
}
