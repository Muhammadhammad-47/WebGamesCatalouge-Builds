// Jungle Ruins Runner: keyboard and swipe input, turned into simple actions.
// Actions: 'left' | 'right' | 'up' | 'down' | 'pause' | 'start'
const KEYS = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'up', w: 'up', W: 'up', ' ': 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
  p: 'pause', P: 'pause', Escape: 'pause',
};

export class Input {
  constructor(onAction) {
    this.on = onAction;
    window.addEventListener('keydown', e => {
      const a = KEYS[e.key];
      if (!a) return;
      e.preventDefault();
      if (e.repeat && a !== 'pause') return;
      this.on(a, e.key === ' ' ? 'space' : 'key');
    });

    // swipes: a quick finger flick in one direction; a tap counts as 'start'
    let sx = 0, sy = 0, st = 0, done = false;
    const el = document.getElementById('game');
    const down = (x, y) => { sx = x; sy = y; st = performance.now(); done = false; };
    const move = (x, y) => {
      if (done) return;
      const dx = x - sx, dy = y - sy, min = Math.max(28, Math.min(window.innerWidth, window.innerHeight) * 0.05);
      if (Math.abs(dx) < min && Math.abs(dy) < min) return;
      done = true;                                   // fire as soon as the swipe is clear, not on release
      if (Math.abs(dx) > Math.abs(dy)) this.on(dx > 0 ? 'right' : 'left', 'swipe');
      else this.on(dy > 0 ? 'down' : 'up', 'swipe');
    };
    const up = () => { if (!done && performance.now() - st < 300) this.on('start', 'tap'); done = true; };
    el.addEventListener('touchstart', e => { const t = e.changedTouches[0]; down(t.clientX, t.clientY); }, { passive: true });
    el.addEventListener('touchmove', e => { e.preventDefault(); const t = e.changedTouches[0]; move(t.clientX, t.clientY); }, { passive: false });
    el.addEventListener('touchend', () => up());
    // mouse drag works like a swipe too (handy for testing on desktop)
    let mouse = false;
    el.addEventListener('mousedown', e => { mouse = true; down(e.clientX, e.clientY); });
    window.addEventListener('mousemove', e => { if (mouse) move(e.clientX, e.clientY); });
    window.addEventListener('mouseup', () => { if (mouse) up(); mouse = false; });

    // no page zoom / scroll while playing
    document.addEventListener('gesturestart', e => e.preventDefault());
    window.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });
    window.addEventListener('contextmenu', e => e.preventDefault());
  }
}
