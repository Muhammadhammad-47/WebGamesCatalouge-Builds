// Jungle Ruins Runner: sound effects and music, generated with the Web Audio API (no audio files).
export class Audio {
  constructor() { this.ctx = null; this.muted = false; this.playing = false; }

  // Create the audio context early (at load, behind the loading screen). Opening the sound device is slow
  // (on macOS it stalled frames for ~2.5 s); doing it when Play is pressed froze the start of every first run.
  // The context starts "suspended"; unlock() on the first tap/key only has to resume it, which is cheap.
  prepare() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.5; this.master.connect(this.ctx.destination);
    this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0.32; this.musicBus.connect(this.master);
    this.noiseBuffer();
  }
  // browsers only start audio after a user gesture
  unlock() {
    if (!this.ctx) this.prepare();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.05);
  }

  tone(f, dur, type = 'square', vol = 0.15, slide = 0, delay = 0, bus) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  // One shared 2-second white-noise buffer, made once. Every noise sound plays a random slice of it
  // and fades with a gain ramp, instead of allocating a new buffer per sound (that caused GC pauses).
  noiseBuffer() {
    if (!this.nbuf) {
      const n = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.nbuf = buf;
    }
    return this.nbuf;
  }
  noise(dur, vol = 0.2, freq = 1000, delay = 0, bus, q = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuffer(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus || this.master);
    s.start(t, Math.random() * Math.max(0, 2 - dur - 0.01), dur);
  }

  sfx(name) {
    if (!this.ctx) return;
    switch (name) {
      case 'coin': this.tone(1046, 0.06, 'square', 0.07); this.tone(1568, 0.1, 'square', 0.07, 0, 0.05); break;
      case 'jump': this.tone(300, 0.18, 'triangle', 0.16, 360); break;
      case 'slide': this.noise(0.3, 0.16, 900, 0, null, 0.7); break;
      case 'turn': this.noise(0.12, 0.12, 2400); break;
      case 'power': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.14, 0, i * 0.05)); break;
      case 'shield': this.tone(880, 0.3, 'sine', 0.2, -500); this.noise(0.25, 0.18, 3000); break;
      case 'boost': this.tone(220, 0.5, 'sawtooth', 0.12, 600); break;
      case 'crash': this.noise(0.5, 0.35, 300); this.tone(140, 0.5, 'sawtooth', 0.14, -90); break;
      case 'stumble': this.noise(0.18, 0.25, 500); this.tone(200, 0.2, 'square', 0.1, -80); break;
      case 'growl': this.tone(70, 0.7, 'sawtooth', 0.18, 30); this.noise(0.6, 0.12, 200); break;
      case 'cart': this.noise(0.4, 0.14, 160); this.tone(90, 0.4, 'square', 0.06); break;
      case 'zip': this.tone(1200, 0.6, 'sawtooth', 0.04, -400); this.noise(0.6, 0.06, 5000); break;
      case 'buy': this.tone(660, 0.08, 'square', 0.1); this.tone(990, 0.16, 'square', 0.1, 0, 0.07); break;
      case 'daily': [784, 988, 1175, 1568, 1175, 1568].forEach((f, i) => this.tone(f, 0.16, 'square', 0.1, 0, i * 0.08)); break;
      case 'click': this.tone(700, 0.04, 'square', 0.06); break;
    }
  }

  // ---- jungle music: hand drums, a deep bass and a wooden marimba melody, scheduled a bit ahead ----
  startMusic() {
    if (!this.ctx || this.playing) return;
    this.playing = true; this.next = this.ctx.currentTime + 0.05; this.step = 0;
    this.timer = setInterval(() => this.schedule(), 40);
  }
  stopMusic() { this.playing = false; clearInterval(this.timer); }
  schedule() {
    const beat = 60 / 124 / 2, mtof = m => 440 * Math.pow(2, (m - 69) / 12);
    const roots = [45, 45, 43, 48], mel = [69, 0, 72, 74, 76, 0, 74, 72, 69, 0, 67, 69, 72, 0, 69, 0];
    while (this.next < this.ctx.currentTime + 0.15) {
      const d = this.next - this.ctx.currentTime, st = this.step % 32, bus = this.musicBus;
      if (st % 8 === 0 || st % 8 === 3 || st % 8 === 6) this.tone(st % 8 === 0 ? 95 : 140, 0.18, 'sine', 0.35, -50, d, bus);   // drums
      if (st % 2 === 1) this.noise(0.04, 0.06, 6000, d, bus);                                                                     // shaker
      if (st % 4 === 0) this.tone(mtof(roots[Math.floor(st / 8)] - 12), beat * 3, 'triangle', 0.2, 0, d, bus);                    // bass
      const m = mel[st % 16];
      if (m) { this.tone(mtof(m), beat * 0.9, 'sine', 0.08, 0, d, bus); this.tone(mtof(m + 12), beat * 0.4, 'sine', 0.025, 0, d, bus); } // marimba
      this.next += beat; this.step++;
    }
  }
}
