// Jungle Ruins Runner: saved progress (best score, coin bank, upgrades, mute, daily challenge).
// localStorage can throw (private mode, blocked storage), so every access is guarded.
const KEY = 'jungleRuinsRunner.save';

const DEFAULTS = {
  best: 0,
  bank: 0,                                    // coins kept between runs, spent in the shop
  upg: { magnet: 0, shield: 0, boost: 0 },    // upgrade level 0..5 for each power-up
  muted: false,
  quality: 'auto',                            // graphics: 'auto' | 'low' | 'medium' | 'high'
  theme: 'jungle',                            // map: 'jungle' | 'frozen'
  daily: { date: '', done: false },
};

// power-up durations (seconds) per upgrade level, and upgrade prices
export const POWER = {
  magnet: { name: 'Coin Magnet', icon: '🧲', base: 10, step: 2, desc: 'Pulls nearby coins to you' },
  shield: { name: 'Shield', icon: '🛡️', base: 12, step: 3, desc: 'Blocks one obstacle hit (not falls)' },
  boost: { name: 'Speed Boost', icon: '⚡', base: 5, step: 1, desc: 'Super fast and unstoppable' },
};
export const MAX_LEVEL = 5;
export const PRICES = [150, 300, 500, 800, 1200];
export const duration = (kind, level) => POWER[kind].base + POWER[kind].step * level;

// one challenge per day, picked from the date
const CHALLENGES = [
  { id: 'coins', text: 'Collect 150 coins in one run', stat: 'coins', target: 150 },
  { id: 'dist', text: 'Run 1500 m in one run', stat: 'dist', target: 1500 },
  { id: 'jumps', text: 'Jump 40 times in one run', stat: 'jumps', target: 40 },
  { id: 'slides', text: 'Slide 25 times in one run', stat: 'slides', target: 25 },
  { id: 'powers', text: 'Pick up 4 power-ups in one run', stat: 'powers', target: 4 },
  { id: 'turns', text: 'Take 12 turns in one run', stat: 'turns', target: 12 },
  { id: 'cart', text: 'Ride 2 mine carts in one run', stat: 'carts', target: 2 },
];
export const DAILY_REWARD = 250;

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function dailyChallenge(date = today()) {
  let h = 0;
  for (const ch of date) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CHALLENGES[h % CHALLENGES.length];
}

export const Save = {
  data: JSON.parse(JSON.stringify(DEFAULTS)),
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        this.data = { ...JSON.parse(JSON.stringify(DEFAULTS)), ...d, upg: { ...DEFAULTS.upg, ...(d.upg || {}) }, daily: { ...DEFAULTS.daily, ...(d.daily || {}) } };
      } else {
        const oldBest = parseInt(localStorage.getItem('jungleRuinsRunner.best') || '0', 10);   // from the first version
        if (oldBest) this.data.best = oldBest;
      }
    } catch (e) { /* keep defaults */ }
    if (this.data.daily.date !== today()) this.data.daily = { date: today(), done: false };
    return this.data;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* storage unavailable */ } },
};
