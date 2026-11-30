// BOUNCE HERO: sound effects and music, all generated with the Web Audio API (no files).
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// One cheerful loop per world: tempo, wave, chord roots and a melody (MIDI notes, 0 = rest).
const SONGS = [
  { bpm: 128, lead: 'square', bass: 'triangle', chords: [60, 65, 67, 60], melody: [72, 0, 76, 79, 76, 0, 74, 72, 69, 0, 72, 74, 76, 0, 74, 0] },
  { bpm: 104, lead: 'triangle', bass: 'sine', chords: [57, 53, 55, 52], melody: [69, 0, 72, 0, 76, 74, 72, 0, 71, 0, 69, 0, 67, 0, 69, 0] },
  { bpm: 136, lead: 'sawtooth', bass: 'square', chords: [62, 62, 65, 60], melody: [74, 74, 0, 77, 0, 74, 72, 0, 74, 0, 79, 0, 77, 76, 74, 0] },
  { bpm: 96, lead: 'sine', bass: 'triangle', chords: [64, 60, 67, 62], melody: [76, 0, 0, 79, 0, 83, 0, 0, 81, 0, 79, 0, 76, 0, 0, 0] },
];

export class Audio {
  constructor() {
    this.ctx = null;
    this.sound = true;
    this.music = true;
    this.song = 0;
    this.playing = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = 0.28; this.musicBus.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'square', vol = 0.15, slide = 0, delay = 0, bus) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.2, freq = 1000, delay = 0, bus) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(bus || this.master); s.start(t);
  }

  sfx(name) {
    if (!this.sound || !this.ctx) return;
    switch (name) {
      case 'jump': this.tone(380, 0.16, 'square', 0.12, 380); break;
      case 'land': this.noise(0.06, 0.12, 400); break;
      case 'stomp': this.tone(260, 0.12, 'square', 0.15, -150); this.noise(0.1, 0.18, 600); break;
      case 'coin': this.tone(988, 0.06, 'square', 0.09); this.tone(1319, 0.12, 'square', 0.09, 0, 0.05); break;
      case 'star': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.15, 'triangle', 0.15, 0, i * 0.06)); break;
      case 'hurt': this.tone(420, 0.35, 'sawtooth', 0.14, -330); this.noise(0.25, 0.2, 500); break;
      case 'checkpoint': this.tone(523, 0.1, 'triangle', 0.14); this.tone(659, 0.1, 'triangle', 0.14, 0, 0.08); this.tone(784, 0.2, 'triangle', 0.14, 0, 0.16); break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.2, 'square', 0.11, 0, i * 0.1)); break;
      case 'bounce': this.tone(200, 0.25, 'sine', 0.2, 500); break;
      case 'break': this.noise(0.18, 0.25, 900); this.tone(180, 0.1, 'square', 0.1, -80); break;
      case 'boss': this.tone(110, 0.35, 'sawtooth', 0.2, -50); this.noise(0.3, 0.25, 300); break;
      case 'button': this.tone(660, 0.08, 'square', 0.12); this.tone(990, 0.12, 'square', 0.12, 0, 0.07); break;
      case 'click': this.tone(700, 0.05, 'square', 0.08); break;
      case 'buy': this.tone(880, 0.08, 'square', 0.1); this.tone(1320, 0.16, 'square', 0.1, 0, 0.07); break;
      case 'error': this.tone(180, 0.18, 'sawtooth', 0.12); break;
      case 'splash': this.noise(0.3, 0.2, 1500); break;
    }
  }

  // ---- music: a scheduler that queues notes a little ahead ----
  playSong(i) {
    this.song = i;
    if (!this.ctx || !this.music) return;
    if (this.playing) return;
    this.playing = true;
    this.next = this.ctx.currentTime + 0.05;
    this.step = 0;
    this.timer = setInterval(() => this.schedule(), 40);
  }
  stopMusic() { this.playing = false; clearInterval(this.timer); }
  setMusic(on) { this.music = on; if (!on) this.stopMusic(); else this.playSong(this.song); }

  schedule() {
    const s = SONGS[this.song] || SONGS[0], beat = 60 / s.bpm / 2;   // 8th notes
    while (this.next < this.ctx.currentTime + 0.15) {
      const d = this.next - this.ctx.currentTime, st = this.step % 32, root = s.chords[Math.floor(st / 8)];
      const bus = this.musicBus;
      if (st % 2 === 0) this.tone(mtof(root - 24), beat * 1.6, s.bass, 0.22, 0, d, bus);          // bass
      if (st % 4 === 0) this.tone(110, 0.12, 'sine', 0.3, -60, d, bus);                          // kick
      if (st % 4 === 2) this.noise(0.05, 0.08, 7000, d, bus);                                     // hat
      const m = s.melody[st % 16];
      if (m) this.tone(mtof(m), beat * 0.9, s.lead, 0.07, 0, d, bus);                            // melody
      if (st % 8 === 4) [0, 4, 7].forEach(k => this.tone(mtof(root + k), beat * 2, 'triangle', 0.03, 0, d, bus)); // chord
      this.next += beat; this.step++;
    }
  }
}
