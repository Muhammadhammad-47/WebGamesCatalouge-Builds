// BOUNCE HERO: save data in localStorage. Every access is guarded (private browsing can throw).
const KEY = 'bounceHero.v1';

const DEFAULTS = {
  unlocked: 1,                 // highest playable level
  stars: {},                   // level -> [star indexes collected, best ever]
  medals: {},                  // level -> true when all 3 stars were collected
  bestTime: {},
  coins: 0,
  owned: ['red'],
  skin: 'red',
  settings: { sound: true, music: true },
};

const clone = o => JSON.parse(JSON.stringify(o));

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
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* unavailable */ } },
  reset() { this.data = clone(DEFAULTS); this.save(); },

  starCount(n) { return (this.data.stars[n] || []).length; },
  totalStars() { return Object.values(this.data.stars).reduce((a, s) => a + s.length, 0); },
  totalMedals() { return Object.values(this.data.medals).filter(Boolean).length; },

  // returns { newStars, medal }
  recordComplete(n, starIdx, time, levelCount) {
    const before = new Set(this.data.stars[n] || []);
    const after = new Set([...before, ...starIdx]);
    this.data.stars[n] = [...after].sort();
    const medal = after.size >= 3;
    const newMedal = medal && !this.data.medals[n];
    if (medal) this.data.medals[n] = true;
    if (!this.data.bestTime[n] || time < this.data.bestTime[n]) this.data.bestTime[n] = +time.toFixed(2);
    this.data.unlocked = Math.min(levelCount, Math.max(this.data.unlocked, n + 1));
    this.save();
    return { newStars: after.size - before.size, medal, newMedal };
  },
};
