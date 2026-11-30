// NEON DASH RUSH: DOM screens, HUD and modals. Game logic lives in game.js; this file only shows things.
import { Storage } from './storage.js';
import { SKINS, drawMonster } from './player.js';

const $ = id => document.getElementById(id);
const SCREENS = ['scrMenu', 'scrLevels', 'scrShop', 'scrSettings'];

export class UI {
  constructor(game) {
    this.game = game;
    this.toastTimer = 0;
    // every button uses data-act; one listener routes them all to the game
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      e.preventDefault();
      game.action(b.dataset.act, b);
    });
    for (const [id, key] of [['optSound', 'sound'], ['optMusic', 'music'], ['optShake', 'shake']]) {
      $(id).addEventListener('change', e => game.setOption(key, e.target.checked));
    }
  }

  // fade to black, swap, fade back
  transition(fn) {
    const f = $('fade');
    f.classList.add('on');
    setTimeout(() => { fn(); f.classList.remove('on'); }, 200);
  }

  showScreen(id) {
    SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
    $('hud').classList.toggle('hidden', id !== 'hud');
    ['mPause', 'mComplete', 'mConfirm'].forEach(m => $(m).classList.add('hidden'));
  }

  modal(id, on) { $(id).classList.toggle('hidden', !on); }

  // ---------- menu ----------
  refreshMenu(levelCount) {
    const d = Storage.data;
    $('menuLevel').textContent = `Level ${Math.min(d.unlocked, levelCount)}`;
    $('menuStars').textContent = Storage.totalStars();
    $('menuCoins').textContent = d.coins;
    const s = d.settings;
    $('optSound').checked = s.sound; $('optMusic').checked = s.music; $('optShake').checked = s.shake;
  }

  // ---------- level select ----------
  renderLevels(levels) {
    const grid = $('levelGrid');
    grid.innerHTML = '';
    const d = Storage.data;
    $('levelsStars').textContent = Storage.totalStars();
    // three tiers, each with a heading and a grid of level cards
    const tiers = [
      { name: 'TUTORIAL', from: 1, to: 3, color: '#00f0ff', note: 'Learn to fly' },
      { name: 'SKILL', from: 4, to: 8, color: '#ff2fd6', note: 'Spinners & saws' },
      { name: 'EXPERT', from: 9, to: levels.length, color: '#ffe14d', note: 'Pistons, lasers, speed' },
    ];
    for (const tr of tiers) {
      const head = document.createElement('div');
      head.className = 'tier'; head.style.setProperty('--tc', tr.color);
      head.innerHTML = `<b>${tr.name}</b><small>${tr.note}</small><i></i>`;
      grid.appendChild(head);
      const box = document.createElement('div');
      box.className = 'lgrid';
      for (let n = tr.from; n <= tr.to; n++) {
        const lv = levels[n - 1], locked = n > d.unlocked, got = d.stars[n] || [];
        const b = document.createElement('button');
        b.className = 'lcard ' + (locked ? 'locked' : d.bestTime[n] ? 'done' : 'next');
        const stars = [0, 1, 2].map(k => `<span class="${got.includes(k) ? 'on' : ''}">★</span>`).join('');
        const time = d.bestTime[n] ? `${d.bestTime[n].toFixed(1)}s` : locked ? '🔒' : 'NEW';
        if (!locked) { b.dataset.act = 'pick'; b.dataset.level = n; }
        b.innerHTML = `<span class="ln">${String(n).padStart(2, '0')}</span><span class="lname">${locked ? 'Locked' : lv.name}</span>` +
          `<span class="lmeta"><span class="lstars">${stars}</span><span>${time}</span></span>`;
        box.appendChild(b);
      }
      grid.appendChild(box);
    }
  }

  // ---------- shop ----------
  renderShop() {
    const grid = $('skinGrid');
    grid.innerHTML = '';
    const d = Storage.data;
    $('shopCoins').textContent = d.coins;
    for (const s of SKINS) {
      const owned = d.owned.includes(s.id), eq = d.skin === s.id;
      const b = document.createElement('button');
      const rarity = s.price === 0 ? 'common' : s.price < 400 ? 'common' : s.price < 800 ? 'rare' : s.price < 1500 ? 'epic' : 'legendary';
      b.className = `skin r-${rarity}` + (eq ? ' equipped' : '') + (!owned && d.coins < s.price ? ' poor' : '');
      b.dataset.act = 'skin'; b.dataset.skin = s.id;
      const c = document.createElement('canvas'); c.width = 232; c.height = 128;
      b.appendChild(c);
      b.insertAdjacentHTML('beforeend', `<span class="sname">${s.name.toUpperCase()}</span><span class="rar">${rarity.toUpperCase()}</span>` +
        (eq ? '<span class="tag">EQUIPPED</span>' : owned ? '<span class="tag">TAP TO EQUIP</span>' : `<span class="tag price"><i class="coin"></i>${s.price}</span>`));
      grid.appendChild(b);
      this.drawSkinPreview(c, s);
    }
  }

  drawSkinPreview(c, skin) {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    ctx.scale(2, 2);
    // a short trail behind it
    const pts = []; for (let i = 0; i < 14; i++) pts.push({ x: 8 + i * 4, y: 32 + Math.sin(i * 0.5) * 8 });
    ctx.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const k = i / pts.length;
      ctx.strokeStyle = skin.trail === 'rainbow' ? ['#ff3b5c', '#ffe14d', '#7dff3a', '#00f0ff', '#a77bff'][i % 5] : skin.trail === 'fire' ? '#ff8a2a' : skin.color;
      ctx.globalAlpha = k * 0.8; ctx.lineWidth = 1 + k * 6;
      ctx.beginPath(); ctx.moveTo(pts[i - 1].x, pts[i - 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.translate(76, 32);
    drawMonster(ctx, skin, 16, 1.0, 0, 1);
    ctx.restore();
  }

  // ---------- HUD ----------
  hud(st) {
    $('hudLevel').textContent = st.level;
    $('hudProgress').style.width = `${(st.progress * 100).toFixed(1)}%`;
    $('hudPct').textContent = `${Math.floor(st.progress * 100)}%`;
    $('hudDeaths').textContent = st.deaths;
    $('hudCoins').textContent = st.coins;
    $('hudStars').textContent = st.stars;
    [...$('hudLives').children].forEach((h, i) => h.classList.toggle('off', i >= st.lives));
    const mg = $('hudMag');
    mg.classList.toggle('hidden', !(st.magnet > 0));
    if (st.magnet > 0) mg.style.setProperty('--p', st.magnet.toFixed(3));
    const cb = $('hudCheck');
    if (st.checkpoint != null) { cb.style.display = 'block'; cb.style.left = `${st.checkpoint * 100}%`; } else cb.style.display = 'none';
  }

  bump(id) {
    const el = $(id);
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }

  // Main menu: the equipped monster zigzags along with its trail.
  drawHero(skin, t) {
    const c = $('menuHero');
    if (!c || !c.offsetParent) return;
    const ctx = c.getContext('2d'), w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    const path = x => h / 2 + Math.sin(x * 0.012 + t * 2.2) * h * 0.26;
    const head = w * 0.62;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const x0 = head - (i + 1) * 9, x1 = head - i * 9, k = 1 - i / 40;
      ctx.strokeStyle = skin.trail === 'rainbow' ? ['#ff3b5c', '#ffe14d', '#7dff3a', '#00f0ff', '#a77bff'][i % 5] : skin.trail === 'fire' ? (i % 2 ? '#ff8a2a' : '#ffe14d') : skin.color;
      ctx.globalAlpha = k * 0.85; ctx.lineWidth = 3 + k * 14;
      ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(x0, path(x0)); ctx.lineTo(x1, path(x1)); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    const y = path(head), dy = path(head + 2) - y;
    ctx.translate(head, y);
    drawMonster(ctx, skin, 34, t, Math.atan2(dy, 2) * 0.6, 1.2);
    ctx.restore();
  }

  loseLife() {
    const el = $('hudLives');
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  }

  showHint(text) {
    $('hintText').textContent = text || 'Hold to rise · Release to fall';
    $('hint').classList.remove('off');
  }
  hideHint() { $('hint').classList.add('off'); }

  // ---------- complete ----------
  showComplete(r) {
    $('cTime').textContent = `${r.time.toFixed(2)}s`;
    $('cDeaths').textContent = r.deaths;
    $('cCoins').textContent = r.coins;
    $('cBest').textContent = r.newBest ? '★ NEW BEST TIME ★' : r.newStars ? `+${r.newStars} new star${r.newStars > 1 ? 's' : ''}!` : '';
    $('btnNext').classList.toggle('hidden', !r.hasNext);
    const db = $('btnDouble');
    db.classList.toggle('hidden', !(r.coins > 0));
    db.disabled = false; db.textContent = '📺 DOUBLE COINS';
    const stars = $('cStars').children;
    [...stars].forEach(s => s.classList.remove('show', 'on'));
    this.modal('mComplete', true);
    [...stars].forEach((s, i) => setTimeout(() => {
      s.classList.add('show');
      if (r.starIdx.includes(i)) { s.classList.add('on'); this.game.audio.sfx('star'); }
    }, 250 + i * 320));
  }

  confirm(title, text, yesLabel, onYes) {
    $('confTitle').textContent = title; $('confText').textContent = text; $('confYes').textContent = yesLabel;
    this.onConfirm = onYes;
    this.modal('mConfirm', true);
  }

  toast(msg, ms = 1800) {
    const t = $('toast');
    t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  }
}
