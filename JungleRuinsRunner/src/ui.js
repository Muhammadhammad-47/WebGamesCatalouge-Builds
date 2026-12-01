// Jungle Ruins Runner: start screen, shop, HUD (with power-up timers), pause and game over.
const $ = id => document.getElementById(id);
const SCREENS = ['scrStart', 'scrShop', 'scrPause', 'scrRevive', 'scrOver'];

export class UI {
  constructor(handlers) {
    this.h = handlers;
    const on = (id, fn) => $(id).addEventListener('click', e => { e.stopPropagation(); fn(); });
    on('btnStart', handlers.start);
    on('btnAgain', handlers.start);
    on('btnPause', handlers.pause);
    on('btnResume', handlers.pause);
    on('btnQuit', handlers.menu);
    on('btnMenu', handlers.menu);
    // ✕ asks first: close the game, or keep playing
    on('btnExit', () => { $('exitAsk').classList.remove('hidden'); $('btnExitStay').focus(); });
    on('btnExitStay', () => $('exitAsk').classList.add('hidden'));
    on('btnExitYes', () => { $('exitAsk').classList.add('hidden'); handlers.exit(); });
    $('exitAsk').addEventListener('click', e => { if (e.target.id === 'exitAsk') { e.stopPropagation(); $('exitAsk').classList.add('hidden'); } });
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('exitAsk').classList.contains('hidden')) $('exitAsk').classList.add('hidden'); });
    on('btnShop', handlers.shop);
    on('btnShop2', handlers.shop);
    on('btnShopBack', handlers.menu);
    on('btnMute', handlers.mute);
    on('btnMute2', handlers.mute);
    on('btnHelp', () => $('help').classList.remove('hidden'));
    on('btnQuality', handlers.quality);
    on('btnReviveAd', handlers.reviveAd);
    on('btnReviveCoins', handlers.reviveCoins);
    on('btnReviveSkip', handlers.reviveSkip);
    on('btnHelpClose', () => $('help').classList.add('hidden'));
    $('shopList').addEventListener('click', e => {
      const b = e.target.closest('button[data-buy]');
      if (b) { e.stopPropagation(); handlers.buy(b.dataset.buy); }
    });
    $('mapPick').addEventListener('click', e => {
      const b = e.target.closest('button[data-map]');
      if (b) { e.stopPropagation(); handlers.theme(b.dataset.map); }
    });
    this.lastPowers = '';
  }

  show(screen) {
    for (const id of SCREENS) $(id).classList.toggle('hidden', id !== screen);
    $('help').classList.add('hidden');
    $('exitAsk').classList.add('hidden');
    $('hud').classList.toggle('hidden', screen === 'scrStart' || screen === 'scrShop');
  }

  // quality button: the setting (Auto / Low / Medium / High) and, for Auto, what it picked
  setQuality(mode, active) {
    $('qualityLabel').textContent = mode === 'Auto' ? `Auto · ${active}` : mode;
    $('btnQuality').setAttribute('aria-label', `Graphics quality: ${mode}${mode === 'Auto' ? ' (' + active + ')' : ''}`);
  }

  setMuted(m) {
    for (const id of ['btnMute', 'btnMute2']) { $(id).textContent = m ? '🔇' : '🔊'; $(id).setAttribute('aria-label', m ? 'Unmute' : 'Mute'); }
  }

  start(s) {
    $('startBest').textContent = s.best;
    $('startBank').textContent = s.bank;
    $('dailyText').textContent = s.daily.text;
    $('dailyReward').innerHTML = s.dailyDone ? '✔ Done' : `+${s.reward}<i class="coin"></i>`;
    $('dailyCard').classList.toggle('done', s.dailyDone);
    this.setMuted(s.muted);
    document.querySelectorAll('#mapPick .map').forEach(b => { const on = b.dataset.map === s.theme; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  }

  shop(s) {
    $('shopBank').textContent = s.bank;
    $('shopList').innerHTML = s.items.map(it => `
      <div class="shop-item">
        <div class="si-icon">${it.icon}</div>
        <div class="si-body">
          <b>${it.name}</b><small>${it.desc}</small>
          <div class="si-lvl">${Array.from({ length: it.max }, (_, i) => `<i class="${i < it.level ? 'on' : ''}"></i>`).join('')}</div>
          <small class="si-dur">${it.now}s${it.next ? ` → <b>${it.next}s</b>` : ' · MAX'}</small>
        </div>
        ${it.price != null
          ? `<button class="btn small go" data-buy="${it.kind}" ${s.bank < it.price ? 'disabled' : ''}><i class="coin"></i>${it.price}</button>`
          : '<span class="si-max">MAX</span>'}
      </div>`).join('');
  }

  // only touch the DOM when a number changes (writing text every frame costs layout time)
  hud(score, distance, coins) {
    const h = this.last || (this.last = {});
    if (h.score !== score) { h.score = score; $('hudScore').textContent = score; }
    if (h.distance !== distance) { h.distance = distance; $('hudDist').textContent = `${distance} m`; }
    if (h.coins !== coins) { h.coins = coins; $('hudCoins').textContent = coins; }
  }

  // active power-ups: icon, seconds left and a shrinking bar
  powers(list) {
    const key = list.map(p => p.icon + Math.ceil(p.left)).join('|');
    const box = $('hudPowers');
    if (key !== this.lastPowers) {
      this.lastPowers = key;
      box.innerHTML = list.map(p => `<div class="pw"><span>${p.icon}</span><b>${Math.ceil(p.left)}s</b><i><u></u></i></div>`).join('');
    }
    box.querySelectorAll('.pw u').forEach((u, i) => { if (list[i]) u.style.width = `${Math.max(0, list[i].frac) * 100}%`; });
    box.querySelectorAll('.pw').forEach((el, i) => el.classList.toggle('ending', !!list[i] && list[i].left < 2));
  }

  bumpCoins() { const el = $('coinPill'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  message(text, ms = 1100) {
    const el = $('msg');
    el.textContent = text; el.classList.remove('hidden', 'pop'); void el.offsetWidth; el.classList.add('pop');
    clearTimeout(this.mt); this.mt = setTimeout(() => el.classList.add('hidden'), ms);
  }

  // second-chance screen: watch an ad (once per run) or pay coins, before the countdown runs out
  revive(r) {
    $('reviveReason').textContent = r.reason;
    $('btnReviveAd').classList.toggle('hidden', !r.ad);
    $('reviveCost').textContent = r.price;
    $('reviveHave').textContent = `You have ${r.have} coins · ${r.left} revive${r.left === 1 ? '' : 's'} left`;
    $('btnReviveCoins').disabled = !r.canPay;
    this.reviveBusy(false);
    this.lastRevive = -1;
    this.reviveTick(1);
    this.show('scrRevive');
  }

  reviveTick(frac) {
    frac = Math.max(0, frac);
    const secs = Math.ceil(frac * 6);
    if (secs !== this.lastRevive) { this.lastRevive = secs; $('reviveCount').textContent = secs; }
    $('reviveBar').style.strokeDashoffset = String(100 - frac * 100);
  }

  reviveBusy(on) {
    for (const id of ['btnReviveAd', 'btnReviveCoins', 'btnReviveSkip']) $(id).classList.toggle('busy', on);
    $('btnReviveAd').querySelector('span').textContent = on ? 'Loading ad…' : 'Watch ad';
  }

  reviveAdGone() { $('btnReviveAd').classList.add('hidden'); }

  gameOver(r) {
    $('overReason').textContent = r.reason;
    $('overScore').textContent = r.score;
    $('overDist').textContent = `${r.distance} m`;
    $('overCoins').textContent = r.coins;
    $('overBest').textContent = r.best;
    $('overBank').textContent = r.bank;
    $('newBest').classList.toggle('hidden', !r.isBest);
    $('overDaily').textContent = r.dailyDone ? `🏅 Daily challenge complete!` : `📅 ${r.daily.text}: ${Math.min(r.dailyNow, r.daily.target)} / ${r.daily.target}`;
    this.show('scrOver');
  }
}
