// BOUNCE HERO: DOM screens, HUD and modals. Game logic lives in game.js; this file only shows things.
import { CONFIG } from './config.js';
import { Storage } from './storage.js';
import { SKINS, drawBall } from './player.js';

const $ = id => document.getElementById(id);
const SCREENS = ['scrMenu', 'scrLevels', 'scrShop', 'scrSettings'];
const MODALS = ['mPause', 'mComplete', 'mOver', 'mConfirm'];
const WORLD_ICONS = ['🌳', '💎', '⚙️', '🌙'];

export class UI {
  constructor(game) {
    this.game = game;
    this.world = 0;
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      e.preventDefault();
      game.action(b.dataset.act, b);
    });
    $('optSound').addEventListener('change', e => game.setOption('sound', e.target.checked));
    $('optMusic').addEventListener('change', e => game.setOption('music', e.target.checked));
  }

  transition(fn) {
    const f = $('fade');
    f.classList.add('on');
    setTimeout(() => { fn(); f.classList.remove('on'); }, 190);
  }
  show(id) {
    SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
    $('hud').classList.toggle('hidden', id !== 'hud');
    MODALS.forEach(m => $(m).classList.add('hidden'));
  }
  modal(id, on) { $(id).classList.toggle('hidden', !on); }

  refreshMenu(levelCount) {
    const d = Storage.data;
    $('menuLevel').textContent = `Level ${Math.min(d.unlocked, levelCount)}`;
    $('menuStars').textContent = Storage.totalStars();
    $('menuMedals').textContent = Storage.totalMedals();
    $('menuCoins').textContent = d.coins;
    $('optSound').checked = d.settings.sound; $('optMusic').checked = d.settings.music;
  }

  // ---------- world map / level select ----------
  renderLevels(levels, world) {
    if (world != null) this.world = world;
    const d = Storage.data;
    $('lvStars').textContent = Storage.totalStars();
    const tabs = $('worldTabs'); tabs.innerHTML = '';
    CONFIG.WORLDS.forEach((w, i) => {
      const first = i * 5 + 1, locked = first > d.unlocked;
      const b = document.createElement('button');
      b.className = 'wtab' + (i === this.world ? ' on' : '') + (locked ? ' locked' : '');
      if (i === this.world) b.style.background = w.sky[0];
      b.innerHTML = `<b>${locked ? '🔒' : WORLD_ICONS[i]}</b>${w.name}`;
      b.dataset.act = 'world'; b.dataset.world = i;
      tabs.appendChild(b);
    });
    const grid = $('levelGrid'); grid.innerHTML = '';
    for (let n = this.world * 5 + 1; n <= Math.min(levels.length, this.world * 5 + 5); n++) {
      const lv = levels[n - 1], locked = n > d.unlocked, got = d.stars[n] || [];
      const b = document.createElement('button');
      b.className = 'lv' + (lv.boss ? ' boss' : '') + (locked ? ' locked' : d.bestTime[n] ? '' : ' next');
      b.title = lv.name;
      if (locked) b.innerHTML = `🔒<span class="s">${n}</span>`;
      else {
        b.dataset.act = 'pick'; b.dataset.level = n;
        b.innerHTML = `${n}<span class="s">${[0, 1, 2].map(k => `<span class="${got.includes(k) ? 'on' : ''}">★</span>`).join('')}</span>` +
          (d.medals[n] ? '<span class="md">🏅</span>' : '');
      }
      grid.appendChild(b);
    }
  }

  // ---------- shop ----------
  renderShop() {
    const d = Storage.data, grid = $('skinGrid');
    $('shopCoins').textContent = d.coins;
    grid.innerHTML = '';
    for (const s of SKINS) {
      const owned = d.owned.includes(s.id), eq = d.skin === s.id;
      const b = document.createElement('button');
      b.className = 'skin' + (eq ? ' equipped' : '') + (!owned && d.coins < s.price ? ' poor' : '');
      b.dataset.act = 'skin'; b.dataset.skin = s.id;
      const c = document.createElement('canvas'); c.width = 152; c.height = 152;
      b.appendChild(c);
      b.insertAdjacentHTML('beforeend', `<span>${s.name}</span>` +
        (eq ? '<span class="tag">Equipped</span>' : owned ? '<span class="tag">Tap to use</span>' : `<span class="tag price">🪙 ${s.price}</span>`));
      grid.appendChild(b);
      const ctx = c.getContext('2d');
      ctx.scale(2, 2);
      drawBall(ctx, s, 38, 38, 0.4, { r: 30, face: 'happy', t: 1 });
    }
  }

  // ---------- HUD ----------
  hud(st) {
    $('hudWorld').textContent = st.world.toUpperCase();
    $('hudLevel').textContent = st.title;
    $('hudStars').textContent = st.stars;
    $('hudCoins').textContent = st.coins;
    [...$('hudHearts').children].forEach((h, i) => h.classList.toggle('off', i >= st.lives));
    const bb = $('bossBar');
    bb.classList.toggle('hidden', !st.boss);
    if (st.boss) { $('bossName').textContent = st.boss.name; $('bossFill').style.width = `${(st.boss.hp / st.boss.max) * 100}%`; }
  }
  bump(id) { const el = $(id); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  heartLost() { const el = $('hudHearts'); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
  showTouch(on) { $('touch').classList.toggle('hidden', !on); }

  // ---------- results ----------
  showComplete(r) {
    $('cTime').textContent = `${r.time.toFixed(1)}s`;
    $('cCoins').textContent = r.coins;
    $('cMedal').classList.toggle('hidden', r.starIdx.length < 3);
    $('cNote').textContent = r.newMedal ? 'All 3 stars! You earned the golden medal!' : r.starIdx.length < 3 ? 'Stars hide in tricky and secret places...' : '';
    $('btnNext').classList.toggle('hidden', !r.hasNext);
    const db = $('btnDouble');
    db.classList.toggle('hidden', !(r.coins > 0)); db.disabled = false; db.textContent = '📺 Double coins';
    const stars = [...$('cStars').children];
    stars.forEach(s => s.classList.remove('show', 'on'));
    this.modal('mComplete', true);
    stars.forEach((s, i) => setTimeout(() => {
      s.classList.add('show');
      if (r.starIdx.includes(i)) { s.classList.add('on'); this.game.audio.sfx('star'); }
    }, 300 + i * 330));
  }

  confirm(title, text, yes, onYes) {
    $('confTitle').textContent = title; $('confText').textContent = text; $('confYes').textContent = yes;
    this.onConfirm = onYes;
    this.modal('mConfirm', true);
  }

  toast(msg, ms = 1600) {
    const t = $('toast');
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(this.tt); this.tt = setTimeout(() => t.classList.add('hidden'), ms);
  }
}
