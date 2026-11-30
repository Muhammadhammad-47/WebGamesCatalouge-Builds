// NEON DASH RUSH: main loop and state machine.
// States: MENU, LEVEL_SELECT, SHOP, SETTINGS, PLAYING, PAUSED, COMPLETE
import { CONFIG } from './config.js';
import { Storage } from './storage.js';
import { Audio } from './audio.js';
import { LEVELS } from './levels-data.js';
import { Level } from './level.js';
import { Player, SKINS, skinById, drawMonster, drawTrail } from './player.js';
import { UI } from './ui.js';

const K = CONFIG, COL = CONFIG.COLORS, H = CONFIG.WORLD_H;

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new Audio();
    Storage.load();
    this.audio.sound = Storage.data.settings.sound;
    this.audio.music = Storage.data.settings.music;
    this.ui = new UI(this);

    this.state = 'MENU';
    this.hold = false;
    this.keysDown = new Set();
    this.particles = [];
    this.trail = [];
    this.shake = 0;
    this.flash = 0;
    this.time = 0;            // real time, for animation
    this.acc = 0;
    this.last = performance.now();
    this.demo = new Level(LEVELS[0], 0);   // scrolls behind the menus
    this.demoX = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindInput();
    this.ui.refreshMenu(LEVELS.length);
    this.ui.showScreen('scrMenu');
    if (window.CielAds) window.CielAds.setGameHooks({ pause: () => this.pause(true), resume: () => {} });
    requestAnimationFrame(t => this.loop(t));
  }

  // ---------------- sizing ----------------
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr; this.w = w; this.h = h;
    const portrait = h > w && w < 720;
    // portrait phones zoom in a little more so the tunnel isn't a thin strip
    this.scale = Math.min(h / H, w / (portrait ? K.MIN_VIEW_W_PORTRAIT : K.MIN_VIEW_W));
    this.viewW = w / this.scale;
    this.offY = (h - H * this.scale) / 2;
    document.getElementById('rotate').classList.toggle('hidden', !portrait || this.rotateOk || this.state !== 'PLAYING');
  }

  // ---------------- input ----------------
  bindInput() {
    const isHoldKey = k => k === ' ' || k === 'Spacebar' || k === 'w' || k === 'W' || k === 'ArrowUp';
    window.addEventListener('keydown', e => {
      if (isHoldKey(e.key)) { e.preventDefault(); this.keysDown.add(e.key.toLowerCase()); this.press(); }
      else if (e.key === 'r' || e.key === 'R') { if (this.state === 'PLAYING') this.restart(); }
      else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (this.state === 'PLAYING') this.pause(true); else if (this.state === 'PAUSED') this.pause(false);
      }
    });
    window.addEventListener('keyup', e => { if (isHoldKey(e.key)) { this.keysDown.delete(e.key.toLowerCase()); this.updateHold(); } });
    // touch / mouse anywhere (except on buttons) = hold
    this.pointers = new Set();
    const down = e => {
      if (e.target.closest && e.target.closest('button, label, .panel')) return;
      if (e.button > 0) return;                       // left button / touch / pen only
      e.preventDefault();
      // keep receiving this pointer's release even if it leaves the canvas or the window
      try { e.target.setPointerCapture && e.target.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
      this.pointers.add(e.pointerId); this.press();
    };
    const up = e => { this.pointers.delete(e.pointerId); this.updateHold(); };
    window.addEventListener('pointerdown', down, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('lostpointercapture', up);
    // mouse released outside the browser window: no pointerup arrives, so clear on leaving / returning
    document.addEventListener('mouseleave', () => { this.pointers.clear(); this.updateHold(); });
    window.addEventListener('mouseup', () => { if (this.pointers.size) { this.pointers.clear(); this.updateHold(); } });
    window.addEventListener('contextmenu', e => e.preventDefault());   // long-press on phones
    window.addEventListener('blur', () => { this.keysDown.clear(); this.pointers.clear(); this.updateHold(); if (this.state === 'PLAYING') this.pause(true); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'PLAYING') this.pause(true); });
    // stop pinch zoom / scrolling
    document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    document.addEventListener('gesturestart', e => e.preventDefault());
  }

  press() {
    this.audio.unlock();
    if (Storage.data.settings.music) this.audio.startMusic();
    this.updateHold();
    if (this.state === 'PLAYING' && !this.run.started && !this.run.dead) {
      this.run.started = true;
      if (this.levelNum > 3) this.ui.hideHint();   // tutorial hints stay up for the first stretch
    }
  }
  updateHold() { this.hold = this.keysDown.size > 0 || this.pointers.size > 0 || this.padHold; }

  // Gamepad: face buttons, triggers or D-pad up = hold; Start = pause / resume; A on the menu = play.
  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let hold = false, start = false, a = false;
    for (const gp of pads) {
      if (!gp) continue;
      const b = i => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4);
      if (b(0) || b(1) || b(2) || b(3) || b(6) || b(7) || b(12) || (gp.axes[1] || 0) < -0.6) hold = true;
      if (b(9)) start = true;
      if (b(0)) a = true;
    }
    const prev = this.padPrev || {};
    if (hold && !prev.hold) this.press();
    this.padHold = hold;
    if (start && !prev.start) {
      if (this.state === 'PLAYING') this.pause(true); else if (this.state === 'PAUSED') this.pause(false);
    }
    if (a && !prev.a && this.state === 'MENU') this.action('play');
    if (a && !prev.a && this.state === 'PAUSED') this.pause(false);
    this.padPrev = { hold, start, a };
    this.updateHold();
  }

  // ---------------- UI actions ----------------
  action(act, el) {
    this.audio.unlock();
    if (act !== 'conf-yes') this.audio.sfx('click');
    switch (act) {
      case 'play': this.startLevel(Math.min(Storage.data.unlocked, LEVELS.length)); break;
      case 'levels': this.go('LEVEL_SELECT'); break;
      case 'shop': this.go('SHOP'); break;
      case 'settings': this.go('SETTINGS'); break;
      case 'back': case 'menu': this.go('MENU'); break;
      case 'pick': this.startLevel(+el.dataset.level); break;
      case 'skin': this.buyOrEquip(el.dataset.skin); break;
      case 'pause': this.pause(true); break;
      case 'resume': this.pause(false); break;
      case 'restart': case 'retry': this.ui.modal('mPause', false); this.startLevel(this.levelNum); break;
      case 'next': {
        const go = () => this.startLevel(Math.min(LEVELS.length, this.levelNum + 1));
        if (window.CielAds && this.levelNum % 3 === 0) window.CielAds.showInterstitial(go, 'level_complete'); else go();
        break;
      }
      case 'double': {
        const give = () => {
          Storage.data.coins += this.lastReward; Storage.save();
          el.disabled = true; el.textContent = `+${this.lastReward} BONUS COINS!`;
          this.audio.sfx('buy');
        };
        if (window.CielAds) window.CielAds.showRewarded(give, () => this.ui.toast('Ad not finished'), 'double_coins'); else give();
        break;
      }
      case 'reset':
        this.ui.confirm('RESET PROGRESS?', 'All levels, stars, coins and skins will be lost.', 'RESET', () => {
          Storage.reset(); this.applySettings(); this.ui.refreshMenu(LEVELS.length); this.ui.toast('Progress reset');
        });
        break;
      case 'conf-yes': this.ui.modal('mConfirm', false); if (this.ui.onConfirm) this.ui.onConfirm(); break;
      case 'conf-no': this.ui.modal('mConfirm', false); break;
      case 'exit':
        this.ui.confirm('LEAVE GAME?', 'Your progress is saved.', 'LEAVE', () => this.exit());
        break;
      case 'rotate-ok': this.rotateOk = true; this.resize(); break;
    }
  }

  setOption(key, val) {
    Storage.data.settings[key] = val; Storage.save();
    this.applySettings();
  }
  applySettings() {
    const s = Storage.data.settings;
    this.audio.sound = s.sound;
    this.audio.setMusic(s.music);
  }

  exit() {
    try { if (window.parent && window.parent !== window) { window.parent.postMessage({ action: 'closeModal', type: 'GAME_ENDED' }, '*'); return; } } catch (e) { /* ignore */ }
    if (history.length > 1) history.back(); else this.ui.toast('Thanks for playing!');
  }

  go(state) {
    this.ui.transition(() => {
      this.state = state;
      const map = { MENU: 'scrMenu', LEVEL_SELECT: 'scrLevels', SHOP: 'scrShop', SETTINGS: 'scrSettings' };
      if (state === 'LEVEL_SELECT') this.ui.renderLevels(LEVELS);
      if (state === 'SHOP') this.ui.renderShop();
      if (state === 'MENU' || state === 'SETTINGS') this.ui.refreshMenu(LEVELS.length);
      this.ui.showScreen(map[state]);
      this.resize();
    });
  }

  buyOrEquip(id) {
    const d = Storage.data, s = skinById(id);
    if (d.owned.includes(id)) { d.skin = id; Storage.save(); this.ui.renderShop(); return; }
    if (d.coins < s.price) { this.audio.sfx('error'); this.ui.toast(`Need ${s.price - d.coins} more coins`); return; }
    this.ui.confirm(`BUY ${s.name.toUpperCase()}?`, `${s.price} coins`, 'BUY', () => {
      d.coins -= s.price; d.owned.push(id); d.skin = id; Storage.save();
      this.audio.sfx('buy'); this.ui.renderShop(); this.ui.toast(`${s.name} unlocked!`);
    });
  }

  pause(on) {
    if (on && this.state === 'PLAYING') { this.state = 'PAUSED'; this.ui.modal('mPause', true); }
    else if (!on && this.state === 'PAUSED') { this.state = 'PLAYING'; this.ui.modal('mPause', false); this.last = performance.now(); }
  }

  // ---------------- levels ----------------
  startLevel(n) {
    this.ui.transition(() => {
      this.levelNum = n;
      this.level = new Level(LEVELS[n - 1], n - 1);
      this.run = {
        started: false, dead: false, deadTimer: 0, t: 0, elapsed: 0, deaths: 0,
        cp: null, coins: 0, committedCoins: 0, stars: new Set(), committedStars: new Set(), magnet: 0,
        bonusClock: 0, nextMagnetAt: K.MAGNET_FIRST,
        lives: K.LIVES, fullRestart: false,
      };
      this.player = new Player(0, this.level.startY);
      this.camX = this.player.x - this.viewW * K.PLAYER_X;
      this.trail = []; this.particles = [];
      this.state = 'PLAYING';
      this.ui.showScreen('hud');
      this.ui.showHint(this.level.hint || (n > 3 ? 'Hold to start' : ''));
      this.resize();
      this.updateHud();
    });
  }

  restart() { this.startLevel(this.levelNum); }

  respawn() {
    const r = this.run;
    if (r.fullRestart) {
      // out of lives: forget the checkpoint and everything collected, back to the start of the level
      r.cp = null; r.committedCoins = 0; r.committedStars = new Set();
      this.level.coins.forEach(c => { c.committed = false; });
      this.level.magnets.forEach(m => { m.committed = false; });
      r.lives = K.LIVES; r.fullRestart = false;
      this.camX = -this.viewW * K.PLAYER_X;
      this.ui.showHint('Back to the start! Hold to go');
      r.started = false;                     // wait for a press, like a fresh start
    }
    const cp = r.cp;
    // pickups after the last checkpoint come back
    this.level.coins.forEach(c => { if (!c.committed) { c.taken = false; c.x = c.ox; c.y = c.oy; c.pulled = false; } });
    this.level.magnets = this.level.magnets.filter(m => m.fixed);   // spawned magnets go away
    this.level.magnets.forEach(m => { if (!m.committed) m.taken = false; });
    r.magnet = 0; r.bonusClock = 0; r.nextMagnetAt = K.MAGNET_FIRST;
    this.level.stars.forEach((s, i) => { if (s.taken && !r.committedStars.has(i)) s.taken = false; });
    r.coins = r.committedCoins; r.stars = new Set(r.committedStars);
    this.player.reset(cp ? cp.x : 0, cp ? cp.y : this.level.startY);
    r.t = cp ? cp.t : 0;
    r.dead = false;
    this.trail = [];
    this.updateHud();
  }

  updateHud() {
    if (!this.run) return;
    const L = this.level;
    this.ui.hud({
      level: this.levelNum, progress: Math.max(0, Math.min(1, this.player.x / L.finishX)),
      deaths: this.run.deaths, coins: this.run.coins, stars: this.run.stars.size,
      checkpoint: this.run.cp ? this.run.cp.x / L.finishX : null,
      lives: this.run.lives,
      magnet: this.run.magnet / K.MAGNET_TIME,
    });
  }

  // ---------------- simulation ----------------
  stepPlay(dt) {
    const r = this.run, p = this.player, L = this.level;
    if (r.dead) {
      r.deadTimer -= dt;
      if (r.deadTimer <= 0) this.respawn();
      return;
    }
    if (!r.started) return;
    r.t += dt; r.elapsed += dt;
    const wasSliding = p.slide;
    const died = p.step(dt, this.hold, L, r.t);
    if (died) { this.die(died); return; }
    if (p.slide && Math.random() < 0.5) {
      const sy = p.slide === 'floor' ? p.y + K.PLAYER_R : p.y - K.PLAYER_R;
      this.spark(p.x - 6, sy, p.slide === 'floor' ? -1 : 1);
      if (!wasSliding) this.audio.sfx('slide');
    }
    // coin magnet bonus: one at a time. The next one only appears after the last one has run out
    // (or was missed) plus a short pause.
    r.bonusClock += dt;
    for (const m of L.magnets) {
      if (!m.taken && Math.hypot(m.x - p.x, m.y - p.y) < K.PLAYER_R + 22) {
        m.taken = true; r.magnet = K.MAGNET_TIME;
        r.nextMagnetAt = r.bonusClock + K.MAGNET_TIME + K.MAGNET_COOLDOWN;
        this.audio.sfx('magnet'); this.burst(m.x, m.y, COL.block, 24, 280); this.ui.toast('🧲 COIN MAGNET!', 1200);
      } else if (!m.taken && !m.fixed && m.x < p.x - 120) {
        m.taken = true; m.missed = true;                          // flew past it
        r.nextMagnetAt = Math.max(r.nextMagnetAt, r.bonusClock + K.MAGNET_COOLDOWN);
      }
    }
    const waiting = L.magnets.some(m => !m.taken);               // never two at once
    if (r.magnet <= 0 && !waiting && r.bonusClock >= r.nextMagnetAt) this.spawnMagnet();
    if (r.magnet > 0) {
      r.magnet = Math.max(0, r.magnet - dt);
      for (const c of L.coins) {
        if (c.taken) continue;
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        if (c.pulled || d < K.MAGNET_RADIUS) {
          c.pulled = true;                                   // once grabbed, keep flying in even if the timer ends
          const k = Math.min(1, dt * (8 + 600 / Math.max(20, d)));
          c.x += (p.x - c.x) * k; c.y += (p.y - c.y) * k;
        }
      }
    } else {
      for (const c of L.coins) if (c.pulled && !c.taken) { const k = Math.min(1, dt * 14); c.x += (p.x - c.x) * k; c.y += (p.y - c.y) * k; }
    }
    // pickups
    for (const c of L.coins) {
      if (!c.taken && Math.abs(c.x - p.x) < 30 && Math.hypot(c.x - p.x, c.y - p.y) < K.PLAYER_R + 12) {
        c.taken = true; r.coins++; this.audio.sfx('coin'); this.burst(c.x, c.y, COL.coin, 8, 140); this.ui.bump('hudCoins');
      }
    }
    L.stars.forEach((s, i) => {
      if (!s.taken && Math.hypot(s.x - p.x, s.y - p.y) < K.PLAYER_R + 18) {
        s.taken = true; r.stars.add(i); this.audio.sfx('star'); this.burst(s.x, s.y, COL.yellow, 26, 260); this.flash = 0.25; this.ui.bump('hudStars');
      }
    });
    // checkpoints
    for (const cp of L.checkpoints) {
      if (p.x >= cp.x && (!r.cp || r.cp.x < cp.x)) {
        r.cp = { x: cp.x, y: cp.y, t: r.t };
        r.lives = K.LIVES;                     // a new checkpoint gives full lives again
        L.coins.forEach(c => { if (c.taken) c.committed = true; });
        L.magnets.forEach(m => { if (m.taken) m.committed = true; });
        r.committedCoins = r.coins; r.committedStars = new Set(r.stars);
        this.audio.sfx('checkpoint'); this.burst(cp.x, cp.y, COL.lime, 20, 220); this.ui.toast('CHECKPOINT!', 1000);
      }
    }
    if (p.x >= L.finishX) this.complete();
  }

  die(cause) {
    const r = this.run, p = this.player;
    r.dead = true; r.deaths++;
    r.lives--;
    r.fullRestart = r.lives <= 0;
    r.deadTimer = r.fullRestart ? K.RESTART_DELAY : K.RESPAWN_DELAY;
    this.ui.loseLife(r.lives);
    if (r.fullRestart) this.ui.toast('💔 OUT OF LIVES! Level restarts', 1400);
    else this.ui.toast(r.lives === 1 ? '❤ Last life!' : `❤ ${r.lives} lives left`, 900);
    const skin = skinById(Storage.data.skin);
    this.burst(p.x, p.y, skin.color, 40, 420);
    this.burst(p.x, p.y, '#ffffff', 14, 260);
    if (Storage.data.settings.shake) {
      this.shake = 14;
      if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) { /* not allowed */ }
    }
    this.flash = 0.35;
    this.audio.sfx('death');
    this.updateHud();
  }

  complete() {
    const r = this.run, n = this.levelNum;
    this.state = 'COMPLETE';
    const starIdx = [...r.stars];
    const prevBest = Storage.data.bestTime[n];
    const newStars = Storage.recordComplete(n, starIdx, r.elapsed, LEVELS.length);
    const reward = r.coins + newStars * 10;
    Storage.data.coins += reward; Storage.save();
    this.lastReward = reward;
    this.audio.sfx('complete');
    for (let i = 0; i < 5; i++) this.burst(this.level.finishX + 40, 140 + i * 80, [COL.wall, COL.block, COL.lime, COL.yellow, '#fff'][i], 22, 360);
    setTimeout(() => this.ui.showComplete({
      time: r.elapsed, deaths: r.deaths, coins: reward, starIdx, newStars,
      newBest: !prevBest || r.elapsed < prevBest, hasNext: n < LEVELS.length,
    }), 650);
  }

  // ---------------- particles ----------------
  burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.5, max: 1, color, size: 2 + Math.random() * 4 });
    }
  }
  spark(x, y, dir) {
    this.particles.push({ x, y, vx: -80 - Math.random() * 160, vy: dir * (40 + Math.random() * 120), life: 0.25 + Math.random() * 0.2, max: 0.45, color: '#ffffff', size: 1.5 + Math.random() * 2 });
  }
  updateParticles(dt) {
    for (const q of this.particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96; q.life -= dt; }
    this.particles = this.particles.filter(q => q.life > 0);
  }

  // ---------------- main loop ----------------
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    this.pollGamepad();
    if (this.state === 'PLAYING') {
      this.acc += dt;
      while (this.acc >= K.STEP) { this.stepPlay(K.STEP); this.acc -= K.STEP; if (this.state !== 'PLAYING') break; }
      const target = this.player.x - this.viewW * K.PLAYER_X;
      this.camX += (target - this.camX) * Math.min(1, dt * 10);      // smooth follow
      if (!this.run.dead && this.run.started) {
        this.trail.push({ x: this.player.x, y: this.player.y });
        if (this.trail.length > 30) this.trail.shift();
      }
      this.updateHud();
      if (this.run.started && this.player.x > 700 && this.levelNum <= 3) this.ui.hideHint();
    } else if (this.state === 'COMPLETE') {
      this.acc = 0;
    } else if (this.state !== 'PAUSED') {
      this.demoX += dt * 120;
      if (this.demoX > this.demo.finishX) this.demoX = 0;
    }
    this.updateParticles(this.state === 'PAUSED' ? 0 : dt);
    this.shake = Math.max(0, this.shake - dt * 40);
    this.flash = Math.max(0, this.flash - dt);
    this.render();
    requestAnimationFrame(t => this.loop(t));
  }

  // ---------------- rendering ----------------
  render() {
    const ctx = this.ctx, s = this.scale;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const playing = this.run && ['PLAYING', 'PAUSED', 'COMPLETE'].includes(this.state);
    const L = playing ? this.level : this.demo;
    const camX = playing ? this.camX : this.demoX - this.viewW * 0.3;
    const t = playing ? this.run.t : this.time;

    // menus: synthwave backdrop instead of a level
    if (!playing) {
      this.drawSynthwave(ctx);
      if (this.state === 'MENU') this.ui.drawHero(skinById(Storage.data.skin), this.time);
      return;
    }

    this.drawBackground(ctx, camX);
    ctx.save();
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(-camX * s + sx, this.offY + sy);
    ctx.scale(s, s);
    const x0 = camX - 60, x1 = camX + this.viewW + 60;

    this.drawFast(ctx, L, x0, x1);
    L.drawWalls(ctx, x0, x1, this.time);
    this.drawCheckpoints(ctx, L, x0, x1);
    this.drawFinish(ctx, L);
    this.drawPickups(ctx, L, x0, x1);
    this.drawMagnets(ctx, L, x0, x1);
    for (const h of L.hazards) if (h.maxX > x0 && h.minX < x1) h.draw(ctx, t);
    if (playing) this.drawPlayer(ctx);
    this.drawParticles(ctx);
    ctx.restore();

    if (this.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${this.flash * 0.5})`; ctx.fillRect(0, 0, this.w, this.h); }
  }

  // Menu backdrop: striped sun, mountains and a perspective grid rolling toward the viewer.
  drawSynthwave(ctx) {
    const w = this.w, h = this.h, hz = h * 0.6, t = this.time;
    const sky = ctx.createLinearGradient(0, 0, 0, hz);
    sky.addColorStop(0, '#05010d'); sky.addColorStop(0.55, '#1c0640'); sky.addColorStop(1, '#5a0f6b');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hz);
    // stars
    for (let i = 0; i < 90; i++) {
      const x = (i * 197.3) % w, y = (i * 71.7) % (hz * 0.85), tw = 0.5 + Math.sin(t * 1.7 + i) * 0.5;
      ctx.fillStyle = `rgba(255,255,255,${0.2 + tw * 0.6})`;
      ctx.fillRect(x, y, i % 4 ? 1.5 : 2.5, i % 4 ? 1.5 : 2.5);
    }
    // sun with horizontal cut stripes
    const R = Math.min(w, h) * 0.26, cx = w * 0.5, cy = hz - R * 0.25;
    ctx.save();
    ctx.shadowColor = '#ff2fd6'; ctx.shadowBlur = 60;
    const sun = ctx.createLinearGradient(0, cy - R, 0, cy + R);
    sun.addColorStop(0, '#ffe14d'); sun.addColorStop(0.5, '#ff7a3c'); sun.addColorStop(1, '#ff2fd6');
    ctx.fillStyle = sun;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2a0752';
    for (let i = 0; i < 7; i++) {
      const yy = cy + R * (0.08 + i * 0.14) + ((t * 10) % (R * 0.14)), th = 2 + i * 2.2;
      if (yy < cy + R) ctx.fillRect(cx - R, yy, R * 2, th);
    }
    // mountains
    const mtn = (base, amp, seed, fill, edge) => {
      ctx.beginPath(); ctx.moveTo(0, hz);
      for (let x = 0; x <= w + 40; x += 40) {
        const n = Math.sin(x * 0.011 + seed) * 0.5 + Math.sin(x * 0.027 + seed * 2) * 0.3 + Math.sin(x * 0.005 + seed * 3) * 0.6;
        ctx.lineTo(x, hz - base - Math.abs(n) * amp);
      }
      ctx.lineTo(w, hz); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.shadowColor = edge; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
    };
    mtn(10, h * 0.16, 1.3, '#1a0538', 'rgba(255, 47, 214, 0.55)');
    mtn(0, h * 0.09, 4.1, '#0e0322', 'rgba(0, 240, 255, 0.6)');
    // floor + rolling perspective grid
    const fl = ctx.createLinearGradient(0, hz, 0, h);
    fl.addColorStop(0, '#2a0752'); fl.addColorStop(1, '#07020f');
    ctx.fillStyle = fl; ctx.fillRect(0, hz, w, h - hz);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, hz, w, h - hz); ctx.clip();
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)'; ctx.lineWidth = 1.5; ctx.shadowColor = '#00f0ff'; ctx.shadowBlur = 8;
    ctx.beginPath();
    const vx = w / 2;
    for (let i = -24; i <= 24; i++) { ctx.moveTo(vx + i * 12, hz); ctx.lineTo(vx + i * w * 0.12, h); }
    const roll = (t * 0.6) % 1;
    for (let i = 0; i < 14; i++) {
      const k = (i + roll) / 14, y = hz + (h - hz) * k * k;
      ctx.moveTo(0, y); ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
    // horizon glow line
    ctx.fillStyle = 'rgba(255, 47, 214, 0.85)'; ctx.shadowColor = '#ff2fd6'; ctx.shadowBlur = 20;
    ctx.fillRect(0, hz - 1, w, 2); ctx.shadowBlur = 0;
    // soft vignette so the UI reads well
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }

  drawBackground(ctx, camX) {
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, COL.bgTop); g.addColorStop(1, COL.bgBottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
    // far stars (slow parallax)
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 70; i++) {
      const px = ((i * 137.5 - camX * 0.08 * this.scale) % this.w + this.w) % this.w;
      const py = (i * 89.3) % this.h, tw = 0.5 + Math.sin(this.time * 2 + i) * 0.5;
      ctx.globalAlpha = 0.25 + tw * 0.5;
      ctx.fillRect(px, py, i % 3 ? 1.5 : 2.5, i % 3 ? 1.5 : 2.5);
    }
    ctx.globalAlpha = 1;
    // perspective grid floor + moving grid (mid parallax)
    const s = this.scale, gs = 60 * s, off = -((camX * 0.35 * s) % gs);
    ctx.strokeStyle = COL.grid; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = off; x < this.w; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, this.h); }
    for (let y = this.offY % gs; y < this.h; y += gs) { ctx.moveTo(0, y); ctx.lineTo(this.w, y); }
    ctx.stroke();
    // horizon glow
    const hg = ctx.createRadialGradient(this.w / 2, this.h * 0.55, 10, this.w / 2, this.h * 0.55, Math.max(this.w, this.h) * 0.7);
    hg.addColorStop(0, 'rgba(255, 47, 214, 0.10)'); hg.addColorStop(1, 'rgba(255, 47, 214, 0)');
    ctx.fillStyle = hg; ctx.fillRect(0, 0, this.w, this.h);
  }

  drawFast(ctx, L, x0, x1) {
    for (const f of L.fast) {
      if (f.x1 < x0 || f.x0 > x1) continue;
      ctx.save();
      ctx.fillStyle = 'rgba(125, 255, 58, 0.06)';
      ctx.fillRect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0);
      ctx.strokeStyle = COL.fast; ctx.lineWidth = 4; ctx.shadowColor = COL.fast; ctx.shadowBlur = 12;
      const mid = (f.y0 + f.y1) / 2, shift = (this.time * 220) % 90;
      for (let x = f.x0 + shift; x < f.x1 - 20; x += 90) {
        ctx.globalAlpha = 0.35;
        for (const yy of [f.y0 + 26, mid, f.y1 - 26]) {
          ctx.beginPath(); ctx.moveTo(x, yy - 12); ctx.lineTo(x + 14, yy); ctx.lineTo(x, yy + 12); ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  drawCheckpoints(ctx, L, x0, x1) {
    const active = this.run && this.run.cp;
    for (const cp of L.checkpoints) {
      if (cp.x < x0 || cp.x > x1) continue;
      const on = active && active.x >= cp.x;
      const sec = L.sections.find(s => cp.x >= s.x && cp.x < s.x + s.len);
      const col = on ? COL.lime : 'rgba(125, 255, 58, 0.45)';
      ctx.save();
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.shadowColor = COL.lime; ctx.shadowBlur = on ? 18 : 6;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(cp.x, sec.top); ctx.lineTo(cp.x, sec.bot); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(cp.x, sec.bot - 70); ctx.lineTo(cp.x + 30, sec.bot - 58); ctx.lineTo(cp.x, sec.bot - 46); ctx.fill();
      ctx.restore();
    }
  }

  drawFinish(ctx, L) {
    const x = L.finishX, top = L.finishTop, bot = L.finishBot;
    ctx.save();
    const pulse = 0.6 + Math.sin(this.time * 5) * 0.4;
    // checkered glowing gate
    for (let y = top, i = 0; y < bot; y += 20, i++) {
      for (let c = 0; c < 2; c++) {
        ctx.fillStyle = (i + c) % 2 ? 'rgba(255,255,255,0.85)' : 'rgba(0, 240, 255, 0.25)';
        ctx.fillRect(x + c * 14, y, 14, Math.min(20, bot - y));
      }
    }
    ctx.shadowColor = COL.yellow; ctx.shadowBlur = 24 * pulse;
    ctx.strokeStyle = COL.yellow; ctx.lineWidth = 4;
    ctx.strokeRect(x, top, 28, bot - top);
    ctx.fillStyle = COL.yellow; ctx.font = '900 26px Orbitron, sans-serif'; ctx.textAlign = 'center';
    ctx.save(); ctx.translate(x + 70, (top + bot) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('FINISH', 0, 0); ctx.restore();
    ctx.restore();
  }

  drawPickups(ctx, L, x0, x1) {
    ctx.save();
    for (const c of L.coins) {
      if (c.taken || c.x < x0 || c.x > x1) continue;
      const w = Math.abs(Math.cos(this.time * 4 + c.x * 0.01));
      ctx.shadowColor = COL.coin; ctx.shadowBlur = 12;
      ctx.strokeStyle = COL.coin; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(c.x, c.y, 8 * w + 1.5, 8, 0, 0, Math.PI * 2); ctx.stroke();
    }
    L.stars.forEach(s => {
      if (s.taken || s.x < x0 || s.x > x1) return;
      const pulse = 1 + Math.sin(this.time * 5 + s.x) * 0.12;
      ctx.save();
      ctx.translate(s.x, s.y); ctx.rotate(Math.sin(this.time * 2) * 0.2); ctx.scale(pulse, pulse);
      ctx.shadowColor = COL.yellow; ctx.shadowBlur = 24;
      ctx.fillStyle = 'rgba(255, 225, 77, 0.3)'; ctx.strokeStyle = COL.yellow; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 7 : 17; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    });
    ctx.restore();
  }

  // Put a magnet ahead of the player, at the height that is furthest from hazards and blocks.
  spawnMagnet() {
    const L = this.level, r = this.run;
    const x = this.player.x + this.viewW * K.MAGNET_AHEAD;
    if (x > L.finishX - 250) { r.nextMagnetAt = Infinity; return; }
    const y = this.safeY(x, r.t + (x - this.player.x) / K.SPEED);
    if (y == null) { r.nextMagnetAt = r.bonusClock + 0.5; return; }   // nowhere good here, try again shortly
    L.magnets.push({ x, y, taken: false, born: this.time });
  }

  safeY(x, t) {
    const L = this.level;
    const sec = L.sections.find(s => x >= s.x && x < s.x + s.len);
    if (!sec) return null;
    const mid = (sec.top + sec.bot) / 2;
    let best = null, bestScore = -Infinity;
    for (let y = sec.top + 50; y <= sec.bot - 50; y += 10) {
      if (L.solids.some(s => s.kind === 'block' && x > s.x - 60 && x < s.x + s.w + 60 && y > s.y - 45 && y < s.y + s.h + 45)) continue;
      let d = 400;
      for (const h of L.near('h', x - 240, x + 240)) {
        let hx = (h.minX + h.maxX) / 2, hy;
        if (h.kind === 'saw') hy = h.pos(t);
        else if (h.kind === 'bar') hy = h.y;
        else if (h.kind === 'mover') hy = h.top(t) + h.h / 2;
        else if (h.kind === 'spikes') { hy = h.tris[0][0].y; hx = Math.max(h.minX, Math.min(x, h.maxX)); }
        else { hy = y; }                                                // lasers: only the x distance matters
        d = Math.min(d, Math.hypot(hx - x, hy - y));
      }
      const score = d - Math.abs(y - mid) * 0.35;                       // prefer the middle when it is equally safe
      if (d > 70 && score > bestScore) { bestScore = score; best = y; }
    }
    return best;
  }

  // horseshoe magnet pickup
  drawMagnets(ctx, L, x0, x1) {
    for (const m of L.magnets) {
      if (m.taken || m.x < x0 || m.x > x1) continue;
      const bob = Math.sin(this.time * 4 + m.x) * 6;
      const pop = m.born != null ? Math.min(1, (this.time - m.born) / 0.35) : 1;   // pops in when it appears
      ctx.save();
      ctx.translate(m.x, m.y + bob); ctx.rotate(Math.sin(this.time * 2.5) * 0.25);
      ctx.scale(pop * (1 + (1 - pop) * 0.6), pop * (1 + (1 - pop) * 0.6));
      // halo
      ctx.strokeStyle = 'rgba(255, 47, 214, 0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 24 + Math.sin(this.time * 6) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowColor = COL.block; ctx.shadowBlur = 18;
      ctx.lineCap = 'butt'; ctx.lineWidth = 9;
      ctx.strokeStyle = COL.block;
      ctx.beginPath(); ctx.arc(0, -2, 11, Math.PI, 0, true); ctx.stroke();          // the U
      ctx.beginPath(); ctx.moveTo(-11, -2); ctx.lineTo(-11, -12); ctx.moveTo(11, -2); ctx.lineTo(11, -12); ctx.stroke();
      ctx.strokeStyle = '#ffffff';                                                     // silver tips
      ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(-11, -18); ctx.moveTo(11, -12); ctx.lineTo(11, -18); ctx.stroke();
      ctx.restore();
    }
  }

  drawPlayer(ctx) {
    const p = this.player, skin = skinById(Storage.data.skin);
    drawTrail(ctx, this.trail, skin, this.time);
    if (this.run.dead) return;
    if (this.run.magnet > 0) {
      // magnet field: a slowly turning dashed ring; blinks when about to run out
      const fade = this.run.magnet < 1.5 ? (Math.sin(this.time * 18) > 0 ? 0.5 : 0.15) : 0.4;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(this.time * 1.5);
      ctx.strokeStyle = `rgba(255, 47, 214, ${fade})`; ctx.lineWidth = 2.5; ctx.setLineDash([10, 12]);
      ctx.shadowColor = COL.block; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(0, 0, K.MAGNET_RADIUS * 0.55, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, K.PLAYER_R + 10, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    drawMonster(ctx, skin, K.PLAYER_R, this.time, (p.vy / K.MAX_VY) * 0.45, 1);
    ctx.restore();
  }

  drawParticles(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const q of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life / q.max));
      ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

const game = new Game();
window.NDR = { game, CONFIG, LEVELS, Level, Player };   // handy for debugging and the test bot
export default game;
