// NEON DASH RUSH: all sound is synthesised with the Web Audio API (no files).
export class Audio {
  constructor() {
    this.ctx = null;
    this.sound = true;
    this.music = true;
    this.musicOn = false;
    this.nextNote = 0;
    this.step = 0;
    this.timer = null;
  }

  // Browsers only allow audio after a user gesture, so this is called from input handlers.
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.32;
      this.musicBus.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'square', vol = 0.18, slide = 0, delay = 0, bus) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.2, freq = 1200, delay = 0, bus) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    src.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(bus || this.master);
    src.start(t);
  }

  // ---- sound effects ----
  sfx(name) {
    if (!this.sound || !this.ctx) return;
    switch (name) {
      case 'click': this.tone(660, 0.06, 'square', 0.08); break;
      case 'coin': this.tone(988, 0.07, 'square', 0.09); this.tone(1319, 0.12, 'square', 0.09, 0, 0.06); break;
      case 'star': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.16, 0, i * 0.06)); break;
      case 'death': this.noise(0.35, 0.35, 700); this.tone(320, 0.4, 'sawtooth', 0.14, -260); break;
      case 'magnet': [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.12, 'sawtooth', 0.08, 0, i * 0.04)); break;
      case 'checkpoint': this.tone(523, 0.1, 'triangle', 0.14); this.tone(784, 0.18, 'triangle', 0.14, 0, 0.08); break;
      case 'complete': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.22, 'square', 0.12, 0, i * 0.09)); break;
      case 'buy': this.tone(880, 0.08, 'square', 0.1); this.tone(1320, 0.16, 'square', 0.1, 0, 0.07); break;
      case 'error': this.tone(180, 0.18, 'sawtooth', 0.12); break;
      case 'slide': this.noise(0.05, 0.04, 3000); break;
    }
  }

  // ---- synthwave loop: kick, hats, bass and an arpeggio, scheduled slightly ahead ----
  startMusic() {
    if (!this.ctx || this.musicOn || !this.music) return;
    this.musicOn = true;
    this.nextNote = this.ctx.currentTime + 0.05;
    this.step = 0;
    this.timer = setInterval(() => this.schedule(), 40);
  }

  stopMusic() {
    this.musicOn = false;
    clearInterval(this.timer);
    this.timer = null;
  }

  schedule() {
    const beat = 60 / 118 / 4;                       // 16th notes at 118 bpm
    const chords = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]];
    const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
    while (this.nextNote < this.ctx.currentTime + 0.15) {
      const s = this.step % 64, bar = Math.floor(s / 16), ch = chords[bar];
      const d = this.nextNote - this.ctx.currentTime;
      const bus = this.musicBus;
      if (s % 4 === 0) { this.tone(120, 0.18, 'sine', 0.5, -80, d, bus); }                 // kick
      if (s % 4 === 2) this.noise(0.03, 0.12, 8000, d, bus);                             // hat
      if (s % 8 === 4) this.noise(0.12, 0.18, 1800, d, bus);                             // snare
      if (s % 2 === 0) this.tone(mtof(ch[0] - 12), beat * 1.8, 'sawtooth', 0.1, 0, d, bus); // bass
      this.tone(mtof(ch[s % 4] + 12), beat * 0.9, 'square', 0.045, 0, d, bus);            // arp
      this.nextNote += beat;
      this.step++;
    }
  }

  setMusic(on) {
    this.music = on;
    if (!on) this.stopMusic();
    else this.startMusic();
  }
}
