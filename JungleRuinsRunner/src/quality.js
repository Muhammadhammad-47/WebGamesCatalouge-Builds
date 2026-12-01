// Jungle Ruins Runner: picks graphics settings for the device it runs on.
// Detection looks at the GPU name, CPU cores, memory, screen and touch. The player can override it
// in the menu (Auto / Low / Medium / High), and the game also steps down by itself if frames stay slow.

export const PRESETS = {
  low: {
    label: 'Low', maxDpr: 1, minDpr: 0.6, shadows: false, shadowSize: 512,
    plants: 0.45, farTrees: false, ahead: 5, fogScale: 0.75, particles: 0.5, clouds: 5,
  },
  medium: {
    label: 'Medium', maxDpr: 1.25, minDpr: 0.7, shadows: true, shadowSize: 1024,
    plants: 0.75, farTrees: true, ahead: 6, fogScale: 0.9, particles: 0.8, clouds: 9,
  },
  high: {
    label: 'High', maxDpr: 1.5, minDpr: 0.75, shadows: true, shadowSize: 2048,
    plants: 1, farTrees: true, ahead: 6, fogScale: 1, particles: 1, clouds: 12,
  },
};
export const ORDER = ['low', 'medium', 'high'];

// Read what the browser tells us about the device (some of these are missing on some browsers).
export function deviceInfo(renderer) {
  let gpu = '';
  try {
    const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  } catch (e) { /* not available */ }
  return {
    gpu: String(gpu || ''),
    cores: navigator.hardwareConcurrency || 0,
    memory: navigator.deviceMemory || 0,                 // GB, Chrome/Android only
    touch: window.matchMedia('(pointer: coarse)').matches,
    dpr: window.devicePixelRatio || 1,
    shortSide: Math.min(screen.width || window.innerWidth, screen.height || window.innerHeight),
  };
}

// Score the device and pick a tier. Kept simple and conservative: a wrong "high" stutters,
// a wrong "low" only looks a little plainer (and the menu lets the player raise it).
export function detectTier(info) {
  const g = info.gpu.toLowerCase();
  // software renderers and old/weak mobile GPUs
  if (/swiftshader|llvmpipe|softpipe|software|mali-4|mali-t[0-8]|adreno \(tm\) [2-5]\d\d|powervr|sgx|intel.*hd graphics [2-5]\d{2,3}\b|gma/.test(g)) return 'low';
  if (info.memory && info.memory <= 2) return 'low';
  if (info.touch) {
    // phones and tablets: high-end chips get medium, everything else low
    const strongPhone = /apple gpu|apple a1[5-9]|apple m\d|adreno \(tm\) (7[3-9]\d|8\d\d)|mali-g7[1-9]|mali-g[7-9]\d\d|immortalis|xclipse/.test(g)
      || (info.cores >= 8 && info.memory >= 6);
    return strongPhone ? 'medium' : 'low';
  }
  // desktops and laptops
  if (/apple m\d|rtx|gtx 1[06-9]\d0|gtx [2-9]\d{2,3}|radeon rx|radeon pro|arc a/.test(g)) return 'high';
  if (info.cores >= 8 && (!info.memory || info.memory >= 8)) return 'high';
  if (info.cores && info.cores <= 2) return 'low';
  return 'medium';
}
