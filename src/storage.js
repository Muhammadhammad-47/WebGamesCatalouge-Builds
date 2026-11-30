// NEON DASH RUSH: save data in localStorage (every access is guarded: private mode can throw).
const KEY = 'neonDashRush.v1';

const DEFAULTS = {
  unlocked: 1,            // highest playable level
  stars: {},              // level -> array of collected star indexes (best ever)
  bestTime: {},           // level -> seconds
  coins: 0,
  owned: ['zip'],         // skin ids
  skin: 'zip',
  settings: { sound: true, music: true, shake: true },
};

function clone(o) { return JSON.parse(JSON.stringify(o)); }

export const Storage = {
  data: clone(DEFAULTS),

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        this.data = { ...clone(DEFAULTS), ...d, settings: { ...DEFAULTS.settings, ...(d.settings || {}) } };
      }
    } catch (e) { this.data = clone(DEFAULTS); }
    return this.data;
  },

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* storage unavailable */ }
  },

  reset() {
    this.data = clone(DEFAULTS);
    this.save();
  },

  starCount(level) { return (this.data.stars[level] || []).length; },
  totalStars() { return Object.values(this.data.stars).reduce((n, s) => n + s.length, 0); },

  // Merge a run's result. Returns the number of new stars (coins are added separately).
  recordComplete(level, starIdx, time, levelCount) {
    const before = new Set(this.data.stars[level] || []);
    const after = new Set([...before, ...starIdx]);
    this.data.stars[level] = [...after].sort();
    if (!this.data.bestTime[level] || time < this.data.bestTime[level]) this.data.bestTime[level] = +time.toFixed(2);
    this.data.unlocked = Math.min(levelCount, Math.max(this.data.unlocked, level + 1));
    this.save();
    return after.size - before.size;
  },
};
