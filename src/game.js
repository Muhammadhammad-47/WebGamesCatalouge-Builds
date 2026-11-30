// BOUNCE HERO: main game. State machine:
// MENU, LEVEL_SELECT, SHOP, SETTINGS, PLAYING, PAUSED, COMPLETE, GAME_OVER
import { CONFIG } from './config.js';
import { Storage } from './storage.js';
import { Audio } from './audio.js';
import { LEVELS } from './levels-data.js';
import { Level } from './level.js';
import { drawBall, skinById } from './player.js';
import { UI } from './ui.js';

const K = CONFIG, T = CONFIG.TILE;

export class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new Audio();
    Storage.load();
    this.audio.sound = Storage.data.settings.sound;
    this.audio.music = Storage.data.settings.music;
    this.ui = new UI(this);
    this.state = 'MENU';
    this.input = { left: false, right: false, jumpHeld: false, jumpPressed: false };
    this.keys = new Set();
    this.touchKeys = new Set();
    this.particles = [];
    this.time = 0; this.acc = 0; this.last = performance.now();
    this.camX = 0; this.shake = 0;
    this.menuBall = { x: 0, a: 0 };
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindInput();
    this.ui.refreshMenu(LEVELS.length);
    this.ui.show('scrMenu');
    if (window.CielAds) window.CielAds.setGameHooks({ pause: () => this.pause(true), resume: () => {} });
    requestAnimationFrame(t => this.loop(t));
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.dpr = dpr; this.w = w; this.h = h;
    // phones and tablets held upright show less of the level sideways, so everything stays big enough
    const minW = h > w ? K.MIN_VIEW_W_PORTRAIT : K.MIN_VIEW_W;
    this.scale = Math.min(h / K.VIEW_H, w / minW);
    // short screens (phones in landscape): zoom in and let the camera follow up and down
    if (h < 520) this.scale = Math.min(Math.max(this.scale, h / 400), w / 520);
    this.viewW = w / this.scale;
    this.viewH = h / this.scale;
    this.followY = this.viewH < K.VIEW_H - 1;
    this.offY = this.followY ? 0 : (h - K.VIEW_H * this.scale) / 2;
    this.camY = this.camY || 0;
  }

  // ---------------- input ----------------
  bindInput() {
    const map = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
      ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump', Enter: 'jump' };
    window.addEventListener('keydown', e => {
      const k = map[e.key];
      if (k) {
        e.preventDefault();
        if (k === 'jump' && !this.keys.has('jump')) this.input.jumpPressed = true;
        this.keys.add(k); this.audio.unlock(); this.syncInput();
      } else if ((e.key === 'r' || e.key === 'R') && this.state === 'PLAYING') this.startLevel(this.levelNum);
      else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (this.state === 'PLAYING') this.pause(true); else if (this.state === 'PAUSED') this.pause(false); }
    });
    window.addEventListener('keyup', e => { const k = map[e.key]; if (k) { this.keys.delete(k); this.syncInput(); } });
    // on-screen touch buttons
    const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.isTouch = isTouch;
    document.querySelectorAll('.tbtn').forEach(btn => {
      const key = btn.dataset.key;
      const on = e => { e.preventDefault(); this.audio.unlock(); if (key === 'jump' && !this.touchKeys.has('jump')) this.input.jumpPressed = true; this.touchKeys.add(key); btn.classList.add('on'); this.syncInput(); };
      const off = e => { e.preventDefault(); this.touchKeys.delete(key); btn.classList.remove('on'); this.syncInput(); };
      btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off); btn.addEventListener('pointerleave', off);
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.touchKeys.clear(); this.syncInput(); if (this.state === 'PLAYING') this.pause(true); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'PLAYING') this.pause(true); });
    document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    // no zooming the page by accident: pinch, ctrl/cmd + wheel, ctrl/cmd + plus/minus/0, double tap
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault()));
    window.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && ['+', '=', '-', '_', '0'].includes(e.key)) e.preventDefault();
    });
    let lastTap = 0;
    document.addEventListener('touchend', e => { const now = Date.now(); if (now - lastTap < 320) e.preventDefault(); lastTap = now; }, { passive: false });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.resize());
    window.addEventListener('contextmenu', e => e.preventDefault());
  }
  syncInput() {
    const has = k => this.keys.has(k) || this.touchKeys.has(k) || (this.pad && this.pad[k]);
    this.input.left = has('left'); this.input.right = has('right'); this.input.jumpHeld = has('jump');
  }
  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let st = { left: false, right: false, jump: false, start: false };
    for (const gp of pads) {
      if (!gp) continue;
      const b = i => gp.buttons[i] && gp.buttons[i].pressed;
      st.left ||= b(14) || gp.axes[0] < -0.4; st.right ||= b(15) || gp.axes[0] > 0.4;
      st.jump ||= b(0) || b(1) || b(12); st.start ||= b(9);
    }
    const prev = this.pad || {};
    if (st.jump && !prev.jump) this.input.jumpPressed = true;
    if (st.start && !prev.start) { if (this.state === 'PLAYING') this.pause(true); else if (this.state === 'PAUSED') this.pause(false); }
    this.pad = st;
    this.syncInput();
  }

  // ---------------- UI actions ----------------
  action(act, el) {
    this.audio.unlock();
    if (act !== 'conf-yes') this.audio.sfx('click');
    switch (act) {
      case 'play': this.startLevel(Math.min(Storage.data.unlocked, LEVELS.length)); break;
      case 'levels': this.go('LEVEL_SELECT'); break;
      case 'world': {
        const w = +el.dataset.world;
        if (w * 5 + 1 > Storage.data.unlocked) { this.ui.toast(`Finish World ${w} to unlock`); this.audio.sfx('error'); }
        else this.ui.renderLevels(LEVELS, w);
        break;
      }
      case 'shop': this.go('SHOP'); break;
      case 'settings': this.go('SETTINGS'); break;
      case 'back': case 'menu': this.go('MENU'); break;
      case 'pick': this.startLevel(+el.dataset.level); break;
      case 'skin': this.buyOrEquip(el.dataset.skin); break;
      case 'pause': this.pause(true); break;
      case 'resume': this.pause(false); break;
      case 'restart': case 'retry': this.startLevel(this.levelNum); break;
      case 'next': {
        const go = () => this.startLevel(Math.min(LEVELS.length, this.levelNum + 1));
        if (window.CielAds && this.levelNum % 3 === 0) window.CielAds.showInterstitial(go, 'level_complete'); else go();
        break;
      }
      case 'double': {
        const give = () => { Storage.data.coins += this.lastReward; Storage.save(); el.disabled = true; el.textContent = `+${this.lastReward} bonus coins!`; this.audio.sfx('buy'); };
        if (window.CielAds) window.CielAds.showRewarded(give, () => this.ui.toast('Ad not finished'), 'double_coins'); else give();
        break;
      }
      case 'reset':
        this.ui.confirm('Reset progress?', 'All levels, stars, coins and balls will be lost.', 'Reset', () => {
          Storage.reset(); this.applySettings(); this.ui.refreshMenu(LEVELS.length); this.ui.toast('Progress reset');
        });
        break;
      case 'conf-yes': this.ui.modal('mConfirm', false); if (this.ui.onConfirm) this.ui.onConfirm(); break;
      case 'conf-no': this.ui.modal('mConfirm', false); break;
      case 'exit': this.ui.confirm('Leave the game?', 'Your progress is saved.', 'Leave', () => this.exit()); break;
    }
  }
  setOption(k, v) { Storage.data.settings[k] = v; Storage.save(); this.applySettings(); }
  applySettings() { const s = Storage.data.settings; this.audio.sound = s.sound; this.audio.setMusic(s.music); }
  exit() {
    try { if (window.parent && window.parent !== window) { window.parent.postMessage({ action: 'closeModal', type: 'GAME_ENDED' }, '*'); return; } } catch (e) { /* ignore */ }
    if (history.length > 1) history.back(); else this.ui.toast('Thanks for playing!');
  }

  go(state) {
    this.ui.transition(() => {
      this.state = state;
      if (state === 'LEVEL_SELECT') this.ui.renderLevels(LEVELS, Math.min(3, Math.floor((Math.min(Storage.data.unlocked, LEVELS.length) - 1) / 5)));
      if (state === 'SHOP') this.ui.renderShop();
      this.ui.refreshMenu(LEVELS.length);
      this.ui.show({ MENU: 'scrMenu', LEVEL_SELECT: 'scrLevels', SHOP: 'scrShop', SETTINGS: 'scrSettings' }[state]);
      this.audio.playSong(0);
    });
  }

  buyOrEquip(id) {
    const d = Storage.data, s = skinById(id);
    if (d.owned.includes(id)) { d.skin = id; Storage.save(); this.ui.renderShop(); return; }
    if (d.coins < s.price) { this.audio.sfx('error'); this.ui.toast(`You need ${s.price - d.coins} more coins`); return; }
    this.ui.confirm(`Buy ${s.name}?`, `${s.price} coins`, 'Buy', () => {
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
      this.run = { lives: K.LIVES, time: 0, cp: -1, cpPos: null, stars: new Set(), coins: new Set(), savedStars: [], savedCoins: [], coinCount: 0, savedCoinCount: 0, winT: 0, deadT: 0 };
      this.buildLevel();
      this.state = 'PLAYING';
      this.ui.show('hud');
      this.ui.showTouch(this.isTouch);
      if (this.isTouch && this.h > this.w * 1.2 && !this.rotateTold) { this.rotateTold = true; this.ui.toast('📱 Turn your phone sideways for the best view', 2600); }
      this.audio.playSong(this.level.worldIndex);
      this.audio.song = this.level.worldIndex;
      this.particles = [];
      this.camX = this.clampCam(this.level.player.body.position.x - this.viewW * 0.4);
      this.updateHud();
    });
  }

  buildLevel() {
    const r = this.run;
    this.level = new Level(LEVELS[this.levelNum - 1], this.levelNum - 1, {
      startAt: r.cpPos, cpIndex: r.cp, takenStars: r.savedStars, takenCoins: r.savedCoins,
    });
  }

  updateHud() {
    const L = this.level, r = this.run;
    const w = Math.floor((this.levelNum - 1) / 5) + 1, i = (this.levelNum - 1) % 5 + 1;
    this.ui.hud({
      world: L.world.name, title: `${w}-${i} ${L.data.name.replace('Boss: ', '')}`,
      stars: L.stars.filter(s => s.s.taken).length, coins: r.coinCount, lives: r.lives,
      boss: L.boss ? { name: L.boss.name, hp: Math.max(0, L.boss.s.hp), max: L.boss.maxHp } : null,
    });
  }

  clampCam(x) { return Math.max(0, Math.min(this.level.width - this.viewW, x)); }

  // react to what happened during a physics step
  handleEvents() {
    const L = this.level, r = this.run;
    for (const e of L.events) {
      switch (e.type) {
        case 'jump': this.audio.sfx('jump'); this.dust(e.x, e.y, 6); break;
        case 'land': this.audio.sfx('land'); this.dust(e.x, e.y, Math.min(14, 4 + e.v * 1.2)); break;
        case 'coin': this.audio.sfx('coin'); r.coinCount++; r.coins.add(e.i); this.sparkle(e.x, e.y, '#ffcc22', 8); this.ui.bump('hudCoins'); break;
        case 'star': this.audio.sfx('star'); r.stars.add(e.i); this.sparkle(e.x, e.y, '#ffe14d', 26); this.ui.bump('hudStars'); this.ui.toast('⭐ Star found!', 1000); break;
        case 'squash': case 'poof': this.audio.sfx('stomp'); this.squashFx(e.x, e.y, e.color, e.size); break;
        case 'stomp': this.audio.sfx('stomp'); this.sparkle(e.x, e.y, '#ffffff', 8); break;
        case 'break': this.audio.sfx('break'); this.chunks(e.x, e.y, '#d9933f', 14); break;
        case 'bounce': this.audio.sfx('bounce'); break;
        case 'button': this.audio.sfx('button'); this.ui.toast('A door opened!', 1000); break;
        case 'checkpoint':
          this.audio.sfx('checkpoint'); this.sparkle(e.x, e.y, '#55c43c', 20); this.ui.toast('🚩 Checkpoint!', 1000);
          r.cp = e.i; r.cpPos = { x: L.checkpoints[e.i].x, y: L.checkpoints[e.i].y - K.BALL_R - 2 };
          r.savedStars = [...r.stars]; r.savedCoins = [...r.coins]; r.savedCoinCount = r.coinCount;
          break;
        case 'splash': this.audio.sfx('splash'); this.sparkle(e.x, e.y, '#ffb020', 10); break;
        case 'thud': case 'pound': this.audio.sfx('boss'); this.shake = 14; this.dust(e.x, e.y, 20); break;
        case 'spawn': this.audio.sfx('bounce'); break;
        case 'bosshit': this.audio.sfx('stomp'); this.shake = 10; this.sparkle(e.x, e.y, '#ffffff', 16); break;
        case 'bossdown': this.audio.sfx('boss'); this.shake = 20; this.squashFx(e.x, e.y, e.color, e.size); this.confetti(e.x, e.y - 60); this.ui.toast('Boss defeated! Reach the flag!', 1800); break;
        case 'flag': this.sparkle(e.x, e.y, '#ffcc33', 24); break;
        case 'win': this.audio.sfx('win'); this.confetti(e.x, e.y); break;
        case 'dead': this.audio.sfx('hurt'); this.deathFx(e.x, e.y); this.shake = 12; break;
      }
    }
    L.events.length = 0;
  }

  onDeath() {
    const r = this.run;
    r.lives--;
    this.ui.heartLost();
    if (r.lives <= 0) {
      this.state = 'GAME_OVER';
      this.ui.modal('mOver', true);
      return;
    }
    this.ui.toast(r.lives === 1 ? '❤ Last life!' : `❤ ${r.lives} lives left`, 1000);
    r.stars = new Set(r.savedStars); r.coins = new Set(r.savedCoins); r.coinCount = r.savedCoinCount;
    this.buildLevel();
    this.camX = this.clampCam(this.level.player.body.position.x - this.viewW * 0.4);
    this.updateHud();
  }

  complete() {
    const L = this.level, r = this.run, n = this.levelNum;
    const starIdx = L.stars.filter(s => s.s.taken).map(s => s.i);
    const res = Storage.recordComplete(n, starIdx, r.time, LEVELS.length);
    const reward = r.coinCount + res.newStars * 10 + (res.newMedal ? 25 : 0);
    Storage.data.coins += reward; Storage.save();
    this.lastReward = reward;
    this.state = 'COMPLETE';
    this.ui.showComplete({ time: r.time, coins: reward, starIdx, medal: res.medal, newMedal: res.newMedal, hasNext: n < LEVELS.length });
  }

  // ---------------- particles ----------------
  add(p) { if (this.particles.length < 400) this.particles.push(p); }
  dust(x, y, n) { for (let i = 0; i < n; i++) this.add({ x, y, vx: (Math.random() - 0.5) * 4, vy: -Math.random() * 1.5, life: 0.5, max: 0.5, size: 3 + Math.random() * 4, color: 'rgba(255,255,255,0.8)', g: 0, kind: 'puff' }); }
  sparkle(x, y, color, n) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 4; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, size: 2 + Math.random() * 3, color, g: 0.05, kind: 'star' }); } }
  chunks(x, y, color, n) { for (let i = 0; i < n; i++) this.add({ x, y, vx: (Math.random() - 0.5) * 7, vy: -2 - Math.random() * 5, life: 0.9, max: 0.9, size: 4 + Math.random() * 5, color, g: 0.3, kind: 'chunk', rot: Math.random() * 6 }); }
  squashFx(x, y, color, size) { this.chunks(x, y, color || '#2a2438', 12); this.sparkle(x, y - (size || 30) / 2, '#ffffff', 10); }
  confetti(x, y) { const cols = ['#ff4d4d', '#ffd23f', '#55c43c', '#3b9bff', '#ff5fa2']; for (let i = 0; i < 70; i++) this.add({ x, y, vx: (Math.random() - 0.5) * 10, vy: -3 - Math.random() * 8, life: 2, max: 2, size: 4 + Math.random() * 4, color: cols[i % 5], g: 0.18, kind: 'chunk', rot: Math.random() * 6 }); }
  deathFx(x, y) { this.chunks(x, y, skinById(Storage.data.skin).color, 18); this.sparkle(x, y, '#ffffff', 14); }

  updateParticles() {
    for (const p of this.particles) { p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.98; p.life -= 1 / 60; if (p.rot != null) p.rot += 0.2; }
    this.particles = this.particles.filter(p => p.life > 0);
  }

  // ---------------- loop ----------------
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now; this.time += dt;
    this.pollPad();
    if (this.state === 'PLAYING') {
      this.acc += dt * 1000;
      while (this.acc >= K.STEP) {
        this.acc -= K.STEP;
        this.stepPlay();
        if (this.state !== 'PLAYING') break;
      }
    } else this.acc = 0;
    if (this.state !== 'PAUSED') this.updateParticles();
    this.shake = Math.max(0, this.shake - 0.6);
    this.render();
    requestAnimationFrame(t => this.loop(t));
  }

  stepPlay() {
    const L = this.level, r = this.run;
    if (L.state.won) {                       // little victory moment before the results
      if (++r.winT === 70) this.complete();
      return;
    }
    if (L.state.dead) {
      if (++r.deadT >= 55) { r.deadT = 0; this.onDeath(); }
      return;
    }
    L.step(this.input);
    this.input.jumpPressed = false;
    r.time += K.STEP / 1000;
    this.handleEvents();
    this.updateHud();
    const p = L.player.body;
    const target = this.clampCam(p.position.x + p.velocity.x * 22 - this.viewW * 0.42);
    this.camX += (target - this.camX) * 0.1;
    if (this.followY) {
      const ty = Math.max(0, Math.min(K.VIEW_H - this.viewH, p.position.y - this.viewH * 0.55));
      this.camY += (ty - this.camY) * 0.1;
    } else this.camY = 0;
  }

  // ---------------- rendering ----------------
  render() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const playing = this.level && ['PLAYING', 'PAUSED', 'COMPLETE', 'GAME_OVER'].includes(this.state);
    if (!playing) { this.renderMenuScene(ctx); return; }
    const L = this.level, s = this.scale;
    this.drawBackground(ctx, L.worldIndex, this.camX);
    ctx.save();
    const sx = this.shake ? (Math.random() - 0.5) * this.shake : 0, sy = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    ctx.translate(-this.camX * s + sx, this.offY - this.camY * s + sy);
    ctx.scale(s, s);
    const x0 = this.camX - 80, x1 = this.camX + this.viewW + 80;
    L.draw(ctx, x0, x1, this.time);
    for (const o of L.objects) o.draw(ctx, L);
    for (const h of L.hazards) h.draw(ctx, L);
    L.drawMarkers(ctx, x0, x1, this.time);
    for (const e of L.enemies) e.draw(ctx, L);
    this.drawPlayer(ctx, L);
    this.drawParticles(ctx);
    ctx.restore();
  }

  drawPlayer(ctx, L) {
    if (L.state.dead) return;
    const pl = L.player, b = pl.body;
    let face = 'happy';
    if (L.state.won) face = 'win';
    else if (pl.s.angryT > 0) face = 'angry';
    else if (b.velocity.y < -2.5 && pl.s.coyote < K.COYOTE) face = 'surprised';
    else if (b.velocity.y > 6) face = 'surprised';
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.ellipse(b.position.x, b.position.y + K.BALL_R + 2, K.BALL_R * 0.8, 4, 0, 0, Math.PI * 2); ctx.fill();
    drawBall(ctx, skinById(Storage.data.skin), b.position.x, b.position.y, b.angle, { squash: pl.s.squash, face, dir: pl.s.faceDir, t: this.time });
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      if (p.kind === 'chunk') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size); ctx.restore(); }
      else if (p.kind === 'star') { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.5 - p.life / p.max), 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  // parallax backgrounds, one look per world
  drawBackground(ctx, wi, camX) {
    const W = CONFIG.WORLDS[wi], w = this.w, h = this.h, s = this.scale, t = this.time;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, W.sky[0]); g.addColorStop(1, W.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const horizon = this.offY + 470 * s;
    if (wi === 0) {
      ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.arc(w * 0.82, h * 0.18, 46 * s, 0, Math.PI * 2); ctx.fill();
      this.clouds(ctx, camX * 0.1 * s, t, 'rgba(255,255,255,0.9)');
      this.hills(ctx, camX * 0.2 * s, horizon, 150 * s, W.far, 0.006 / s);
      this.hills(ctx, camX * 0.4 * s, horizon + 30 * s, 100 * s, W.near, 0.01 / s);
    } else if (wi === 1) {
      for (let i = 0; i < 26; i++) {                       // glowing crystals in the far wall
        const x = ((i * 173 - camX * 0.25 * s) % (w + 200) + w + 200) % (w + 200) - 100, y = (i * 97) % h;
        ctx.fillStyle = i % 3 ? 'rgba(94,242,255,0.25)' : 'rgba(255,95,200,0.25)';
        ctx.beginPath(); ctx.moveTo(x, y - 16 * s); ctx.lineTo(x + 8 * s, y); ctx.lineTo(x, y + 16 * s); ctx.lineTo(x - 8 * s, y); ctx.fill();
      }
      this.stalactites(ctx, camX * 0.3 * s, this.offY, W.far, s);
      this.hills(ctx, camX * 0.45 * s, horizon + 20 * s, 120 * s, W.near, 0.012 / s);
    } else if (wi === 2) {
      this.factory(ctx, camX * 0.2 * s, horizon, W.far, s, t);
      this.factory(ctx, camX * 0.4 * s + 90, horizon + 40 * s, W.near, s * 0.8, t);
    } else {
      for (let i = 0; i < 120; i++) { ctx.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) * 0.12})`; const x = ((i * 137.7 - camX * 0.05 * s) % w + w) % w; ctx.fillRect(x, (i * 59.3) % h, 2, 2); }
      ctx.fillStyle = '#3b9bff'; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.22, 54 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#55c43c'; ctx.beginPath(); ctx.arc(w * 0.76, h * 0.2, 22 * s, 0, Math.PI * 2); ctx.arc(w * 0.8, h * 0.26, 16 * s, 0, Math.PI * 2); ctx.fill();
      this.hills(ctx, camX * 0.25 * s, horizon, 90 * s, W.far, 0.008 / s);
      this.hills(ctx, camX * 0.45 * s, horizon + 30 * s, 60 * s, W.near, 0.014 / s);
    }
  }
  hills(ctx, off, base, amp, color, freq) {
    ctx.fillStyle = color; ctx.strokeStyle = 'rgba(27,21,48,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, this.h);
    for (let x = 0; x <= this.w + 20; x += 20) ctx.lineTo(x, base - (Math.sin((x + off) * freq) * 0.5 + 0.5) * amp - Math.sin((x + off) * freq * 2.3) * amp * 0.15);
    ctx.lineTo(this.w, this.h); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  clouds(ctx, off, t, color) {
    ctx.fillStyle = color;
    for (let i = 0; i < 6; i++) {
      const x = ((i * 260 - off - t * 8) % (this.w + 300) + this.w + 300) % (this.w + 300) - 150, y = 50 + (i * 53) % 130;
      ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2); ctx.arc(x + 28, y - 10, 32, 0, Math.PI * 2); ctx.arc(x + 60, y, 24, 0, Math.PI * 2); ctx.fill();
    }
  }
  stalactites(ctx, off, top, color, s) {
    ctx.fillStyle = color;
    for (let i = 0; i < 30; i++) {
      const x = ((i * 90 - off) % (this.w + 180) + this.w + 180) % (this.w + 180) - 90, len = (60 + (i * 37) % 90) * s;
      ctx.beginPath(); ctx.moveTo(x - 24 * s, top); ctx.lineTo(x, top + len); ctx.lineTo(x + 24 * s, top); ctx.fill();
    }
  }
  factory(ctx, off, base, color, s, t) {
    ctx.fillStyle = color;
    for (let i = 0; i < 12; i++) {
      const x = ((i * 220 - off) % (this.w + 440) + this.w + 440) % (this.w + 440) - 220, bw = 140 * s, bh = (90 + (i * 41) % 110) * s;
      ctx.fillRect(x, base - bh, bw, bh + 400);
      ctx.fillRect(x + bw * 0.7, base - bh - 70 * s, 18 * s, 70 * s);                       // chimney
      ctx.save(); ctx.translate(x + bw * 0.3, base - bh - 4 * s); ctx.rotate(t * (i % 2 ? 1 : -1));  // gear
      for (let k = 0; k < 8; k++) { ctx.rotate(Math.PI / 4); ctx.fillRect(-5 * s, -26 * s, 10 * s, 12 * s); }
      ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }

  // menus: green hills with a ball rolling back and forth
  renderMenuScene(ctx) {
    this.drawBackground(ctx, 0, this.time * 60);
    const s = this.scale, gy = this.offY + 480 * s;
    ctx.fillStyle = '#6b4423'; ctx.fillRect(0, gy, this.w, this.h - gy);
    ctx.fillStyle = '#55c43c'; ctx.fillRect(0, gy, this.w, 12 * s);
    ctx.strokeStyle = CONFIG.COLORS.outline; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(this.w, gy); ctx.stroke();
    const m = this.menuBall;
    const span = this.w + 120, x = ((this.time * 140) % span) - 60;
    m.a = x / (K.BALL_R * s);
    const hop = Math.abs(Math.sin(this.time * 3)) * 60 * s;
    ctx.save(); ctx.translate(x, gy - K.BALL_R * s * 1.6 - hop); ctx.scale(s * 1.6, s * 1.6);
    drawBall(ctx, skinById(Storage.data.skin), 0, 0, m.a, { face: hop > 30 * s ? 'surprised' : 'happy', dir: 1, t: this.time });
    ctx.restore();
  }
}
