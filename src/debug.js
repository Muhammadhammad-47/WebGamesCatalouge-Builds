// Jungle Ruins Runner: frame-time debugger. Press F to show an FPS / frame-time graph.
// Every frame longer than SPIKE_MS is logged to the console with what happened around it:
// segment builds, plant placement, shaders compiled, garbage collection (Chrome), render time.
const SPIKE_MS = 25;
const N = 240;   // frames kept in the graph

export class FrameDebug {
  constructor(renderer) {
    this.renderer = renderer;
    this.times = new Float32Array(N); this.head = 0;
    this.spikes = [];            // recent spike records (also read by automated tests)
    this.spikeCount = 0;
    this.cur = this.blank(); this.prev = this.blank();
    this.lastLog = 0;
    this.heap = this.heapMB();
    this.programs = 0;
    this.quiet = 0;              // frames to ignore (start-up, after pauses, tab switches)

    const c = document.createElement('canvas');
    c.width = 260; c.height = 110;
    Object.assign(c.style, { position: 'fixed', left: '8px', bottom: '8px', zIndex: 50, pointerEvents: 'none', borderRadius: '10px', background: 'rgba(10,8,20,0.72)', display: 'none' });
    document.body.appendChild(c);
    this.canvas = c; this.g = c.getContext('2d');
    this.visible = /debug/.test(location.search);
    if (this.visible) c.style.display = 'block';
    window.addEventListener('keydown', e => { if (e.key === 'f' || e.key === 'F') this.toggle(); });
  }
  blank() { return { build: 0, builds: [], plants: 0, step: 0, world: 0, ui: 0, render: 0, compiled: 0, shaders: '', gc: 0 }; }
  heapMB() { return performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0; }
  toggle() { this.visible = !this.visible; this.canvas.style.display = this.visible ? 'block' : 'none'; }
  ignore(frames = 10) { this.quiet = Math.max(this.quiet, frames); }

  // called by the game while a frame runs
  add(key, ms) { this.cur[key] += ms; }
  built(type) { this.cur.builds.push(type); }

  // frameMs = time since the previous frame started (what the player feels)
  end(frameMs, info) {
    // heap shrinking since the last frame = a garbage collection ran during THIS frame's work
    const heap = this.heapMB(); this.cur.gc = Math.max(0, this.heap - heap); this.heap = heap;
    const list = this.renderer.info.programs || [], programs = list.length;
    this.cur.compiled = Math.max(0, programs - this.programs);
    if (this.cur.compiled) this.cur.shaders = list.slice(this.programs).map(pr => pr.name || (pr.cacheKey || '').split(',').slice(0, 2).join('/') || 'shader').join(', ');
    this.programs = programs;
    this.times[this.head] = frameMs; this.head = (this.head + 1) % N;

    if (this.quiet > 0) this.quiet--;
    else if (frameMs > SPIKE_MS && !document.hidden) {
      // the slow interval usually comes from the work of the frame before it, so report both
      const why = [];
      for (const [label, f] of [['previous frame', this.prev], ['this frame', this.cur]]) {
        const parts = [];
        if (f.builds.length) parts.push(`segment build ${f.build.toFixed(1)}ms (${f.builds.join(', ')})`);
        if (f.plants > 0.05) parts.push(`plants ${f.plants.toFixed(1)}ms`);
        if (f.gc > 1) parts.push(`garbage collection ~${f.gc.toFixed(1)}MB freed`);
        if (f.compiled) parts.push(`${f.compiled} shader(s) compiled (${f.shaders})`);
        parts.push(`logic ${f.step.toFixed(1)}ms`, `world ${f.world.toFixed(1)}ms`, `ui ${f.ui.toFixed(1)}ms`, `render ${f.render.toFixed(1)}ms`);
        why.push(`${label}: ${parts.join(', ')}`);
      }
      const rec = { t: Math.round(performance.now()), ms: +frameMs.toFixed(1), why: why.join(' | '), ...info };
      this.spikes.push(rec); if (this.spikes.length > 50) this.spikes.shift();
      this.spikeCount++;
      const now = performance.now();
      if (now - this.lastLog > 200) { console.warn(`[frame] ${rec.ms}ms — ${rec.why}`); this.lastLog = now; }
    }
    this.prev = this.cur; this.cur = this.blank();
    if (this.visible) this.draw(info);
  }

  draw(info) {
    const g = this.g, W = this.canvas.width, H = this.canvas.height, gh = 60, top = H - gh - 6;
    g.clearRect(0, 0, W, H);
    let sum = 0, worst = 0, n = 0;
    for (let i = 0; i < N; i++) { const v = this.times[i]; if (v > 0) { sum += v; n++; if (v > worst) worst = v; } }
    const avg = n ? sum / n : 16.7;
    g.font = 'bold 12px system-ui, sans-serif'; g.fillStyle = '#fff';
    g.fillText(`${(1000 / avg).toFixed(0)} FPS  avg ${avg.toFixed(1)}ms  worst ${worst.toFixed(1)}ms`, 8, 16);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText(`spikes>${SPIKE_MS}ms: ${this.spikeCount}  calls ${info.calls}  dpr ${info.dpr}  ${info.tier || ''}`, 8, 32);
    // guide lines at 16.7ms (60 fps) and 25ms
    for (const [ms, col] of [[16.7, 'rgba(120,255,120,0.5)'], [SPIKE_MS, 'rgba(255,90,90,0.6)']]) {
      const y = top + gh - (ms / 50) * gh; g.fillStyle = col; g.fillRect(6, y, W - 12, 1);
    }
    for (let i = 0; i < N; i++) {
      const v = this.times[(this.head + i) % N], h = Math.min(gh, (v / 50) * gh);
      g.fillStyle = v > SPIKE_MS ? '#ff5a4a' : v > 17.5 ? '#ffd23f' : '#7be07b';
      g.fillRect(6 + i, top + gh - h, 1, h);
    }
  }
}
