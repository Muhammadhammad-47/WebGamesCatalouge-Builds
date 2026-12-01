// Jungle Ruins Runner: game loop, rules, power-ups, special sections, camera and lighting.
import * as THREE from 'three';
import { World, TURN_SIZE, zipCableY, GROUND_Y } from './world.js';
import { LANES, boxesOverlap } from './obstacles.js';
import { Player, Chaser } from './player.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { Save, POWER, MAX_LEVEL, PRICES, duration, dailyChallenge, DAILY_REWARD } from './save.js';
import { FX, O } from './fx.js';
import { THEMES, applyTheme } from './theme.js';
import { Models } from './assets.js';
import { MAT } from './obstacles.js';
import { FrameDebug } from './debug.js';
import { PRESETS, ORDER, deviceInfo, detectTier } from './quality.js';

// ---------------------------------------------------------------- tuning
const START_SPEED = 11;      // units per second
const MAX_SPEED = 30;
const ACCEL = 0.17;          // speed gained per second of running
const JUMP_V = 9.6;
const GRAVITY = 28;
const SLIDE_TIME = 0.75;
const LANE_TIME = 0.075;     // lane change easing (seconds to cover ~63% of the way); ~0.2 s in total
const LANE_MIN_SPEED = 5;    // ...but never slower than this, so it always arrives cleanly
const STAND_H = 2.1, SLIDE_H = 0.95, CART_H = 1.6, HALF_W = 0.35, HALF_D = 0.35;
const STUMBLE_TIME = 5;      // chaser stays this long after a stumble; a second stumble in that time is fatal
const BOOST_MULT = 1.6;      // speed boost power-up
const MAGNET_RANGE = 7.5;    // coin magnet pull distance
const CART_MULT = 1.15, ZIP_MULT = 1.25;

Save.load();

// ---------------------------------------------------------------- scene
const canvas = document.getElementById('game');
// edge smoothing (MSAA) is skipped on weak touch devices, where it costs the most
const weakTouch = window.matchMedia('(pointer: coarse)').matches && ((navigator.deviceMemory || 4) <= 3 || (navigator.hardwareConcurrency || 4) <= 4);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !weakTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xeed0b4, 28, 165);   // sky, fog and light colours come from the map theme (theme.js)

const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 220);
const hemi = new THREE.HemisphereLight(0xffe0c0, 0x5a6478, 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc08a, 2.1);
sun.castShadow = true;
const small = Math.min(window.innerWidth, window.innerHeight) < 600;
sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 70 });   // centred ahead of the runner (see updateCamera)
sun.shadow.bias = -0.0006;
scene.add(sun, sun.target);

let baseFov = 62;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h);
  camera.aspect = w / h;
  baseFov = w < h ? 74 : 62;          // a little wider on phones held upright
  camera.fov = baseFov;
  camera.updateProjectionMatrix();
  if (fx) fx.setView(camera, h);
}
let fx = null, composer = null;
window.addEventListener('resize', resize);
resize();

const world = new World(scene);
const player = new Player(scene);
const chaser = new Chaser(scene);
fx = new FX(scene);
fx.setView(camera, window.innerHeight);
const audio = new Audio();
audio.muted = Save.data.muted;
audio.prepare();                      // open the sound device now, while the loading screen is up
let theme = THEMES[Save.data.theme] ? Save.data.theme : 'jungle';
const themeCtx = { scene, renderer, hemi, sun, world, fx };
const dbg = new FrameDebug(renderer);     // press F: FPS / frame-time graph; slow frames are logged with their cause
world.dbg = dbg;
dbg.ignore(90);                           // start-up frames (fonts, first uploads) are not gameplay
applyTheme(theme, themeCtx);

// ---------------------------------------------------------------- game state
let state = 'start';          // start | shop | playing | paused | dying | over
let run;
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const cam = { yaw: 0, yawV: 0, pos: new THREE.Vector3(0, 4, 8), look: new THREE.Vector3(), off: new THREE.Vector3() };
const TRAIL_N = 400;   // ring buffer of recent runner positions (the beast follows it); reused, no garbage
const daily = dailyChallenge();

function newRun() {
  world.speed = START_SPEED;
  world.dist = 0;
  world.reset();
  player.reset();
  run = {
    segI: 0, s: 2, x: 0, lane: 1, y: 0, vy: 0, slideT: 0, slideQueued: false,
    speed: START_SPEED, t: 0, dist: 0, coins: 0, yaw: 0,
    stumbleT: 0, introT: 2.6, chaseD: 5.4, falling: false, pendingTurn: null, pendingT: 0,
    dead: false, deadT: 0, reason: '', launch: 0, mult: 1, vel: 0,
    trail: Array.from({ length: TRAIL_N }, () => ({ d: 0, x: 0, y: 0, z: 0, yaw: 0 })), trailHead: 0, trailCount: 0,
    pw: { magnet: 0, shield: 0, boost: 0 }, invulnT: 0, mode: 'run', revives: 0, adRevive: false,
    stats: { coins: 0, dist: 0, jumps: 0, slides: 0, powers: 0, turns: 0, carts: 0 },
  };
  cam.yaw = 0; cam.yawV = 0; cam.off.set(0, 0, 0);
  world.update(0, new THREE.Vector3());
  world.flushJobs();          // the first stretch of jungle is planted right away
  placePlayer(0);
  dbg.ignore(20);
  cam.pos.copy(player.root.position).add(new THREE.Vector3(0, 4.4, 6.6));
}

function refreshStart() { ui.start({ best: Save.data.best, bank: Save.data.bank, daily, dailyDone: Save.data.daily.done, reward: DAILY_REWARD, muted: audio.muted, theme }); }

// switch map (start screen); the path is rebuilt in the new style
function setTheme(id) {
  if (!THEMES[id] || id === theme && run) { refreshStart(); return; }
  theme = id;
  Save.data.theme = id; Save.save();
  audio.unlock(); audio.sfx('click');
  applyTheme(id, themeCtx);
  useRunnerModel();
  newRun();
  refreshStart();
}

// use a .glb runner if one loaded for this map (or a default one)
let runnerModel = null;
function useRunnerModel() {
  const m = Models.get('runner', theme);
  if (m && m !== runnerModel && player.setModel(m)) runnerModel = m;
}

const ui = new UI({
  start: () => startGame(),
  pause: () => togglePause(),
  menu: () => { state = 'start'; newRun(); refreshStart(); ui.show('scrStart'); },
  shop: () => { audio.unlock(); audio.sfx('click'); state = 'shop'; renderShop(); ui.show('scrShop'); },
  buy: kind => buyUpgrade(kind),
  theme: id => setTheme(id),
  quality: () => cycleQuality(),
  mute: () => toggleMute(),
  reviveAd: () => reviveWithAd(),
  reviveCoins: () => reviveWithCoins(),
  reviveSkip: () => { if (state === 'revive' && !reviveBusy) endRun(); },
  exit: () => {
    try { if (window.parent && window.parent !== window) { window.parent.postMessage({ action: 'closeModal', type: 'GAME_ENDED' }, '*'); return; } } catch (e) { /* ignore */ }
    if (history.length > 1) history.back();
    else window.close();                // a tab the game opened by itself
  },
});

function renderShop() {
  ui.shop({ bank: Save.data.bank, items: Object.keys(POWER).map(k => {
    const lvl = Save.data.upg[k];
    return { kind: k, ...POWER[k], level: lvl, max: MAX_LEVEL, now: duration(k, lvl), next: lvl < MAX_LEVEL ? duration(k, lvl + 1) : null, price: lvl < MAX_LEVEL ? PRICES[lvl] : null };
  }) });
}

function buyUpgrade(kind) {
  const lvl = Save.data.upg[kind];
  if (lvl >= MAX_LEVEL) return;
  if (Save.data.bank < PRICES[lvl]) { ui.message(`Need ${PRICES[lvl] - Save.data.bank} more coins`, 1200); audio.sfx('stumble'); return; }
  Save.data.bank -= PRICES[lvl];
  Save.data.upg[kind]++;
  Save.save();
  audio.sfx('buy');
  renderShop();
}

// rewarded ads (ciel-ads.js): keep the game silent while an ad plays
if (window.CielAds && window.CielAds.setGameHooks) window.CielAds.setGameHooks({
  mute: () => audio.setMuted(true),
  unmute: () => audio.setMuted(!!Save.data.muted),
});

function toggleMute() {
  audio.unlock();
  audio.setMuted(!audio.muted);
  Save.data.muted = audio.muted; Save.save();
  ui.setMuted(audio.muted);
}

let warmed = false, startWhenWarm = false;   // shaders compile in the background at load; a run starts once they are ready
function startGame() {
  if (state === 'playing') return;
  if (!warmed) { startWhenWarm = true; ui.message('Loading…', 900); return; }
  audio.unlock();
  audio.startMusic();
  newRun();
  state = 'playing';
  ui.show(null);
  ui.message('RUN!', 900);
}

function togglePause() {
  if (state === 'playing') { state = 'paused'; ui.show('scrPause'); }
  else if (state === 'paused') { state = 'playing'; ui.show(null); last = performance.now(); dbg.ignore(5); }
}
window.addEventListener('blur', () => { if (state === 'playing') togglePause(); });
document.addEventListener('visibilitychange', () => dbg.ignore(10));
window.addEventListener('keydown', e => { if (e.key === 'm' || e.key === 'M') toggleMute(); });

new Input((a, src) => {
  if (!document.getElementById('exitAsk').classList.contains('hidden')) return;   // exit popup is open
  audio.unlock();
  if (state === 'start' || state === 'over') { if (a === 'start' || (a === 'up' && src === 'space')) startGame(); return; }
  if (a === 'pause') { togglePause(); return; }
  if (state !== 'playing' || run.dead) return;
  if (a === 'left' || a === 'right') sideways(a === 'left' ? 'L' : 'R');
  else if (a === 'up') jump();
  else if (a === 'down') slide();
});

// ---------------------------------------------------------------- actions
function sideways(d) {
  const seg = world.get(run.segI);
  if (seg.type === 'zip') return;                                                   // hanging on: no steering
  if (seg.type === 'turn') { if (seg.turn === d) doTurn(); return; }               // at a junction it means "turn"
  const next = world.get(run.segI + 1);
  if (next && next.type === 'turn' && seg.length - run.s < 5 && next.turn === d) {  // pressed a moment early
    run.pendingTurn = d; run.pendingT = 0.6;
    return;
  }
  run.prevLane = run.lane;
  run.lane = Math.max(0, Math.min(2, run.lane + (d === 'L' ? -1 : 1)));
}

function jump() {
  if (run.mode === 'zip') return;
  if (run.y <= 0.001 && !run.falling) {
    run.vy = JUMP_V; run.slideT = 0; run.slideQueued = false;
    run.stats.jumps++; audio.sfx('jump');
  }
}

function slide() {
  if (run.mode !== 'run') return;
  if (run.y > 0.05) { run.vy = -18; run.slideQueued = true; }                    // dive down, slide on landing
  else { run.slideT = SLIDE_TIME; run.stats.slides++; audio.sfx('slide'); }
}

function doTurn() {
  const seg = world.get(run.segI), next = world.get(run.segI + 1);
  const pos = seg.origin.clone().addScaledVector(seg.fwd, run.s).addScaledVector(seg.right, run.x);
  tmp.copy(pos).sub(next.origin);
  run.segI++;
  run.s = tmp.dot(next.fwd);
  run.x = tmp.dot(next.right);
  run.lane = LANES.reduce((best, lx, i) => Math.abs(lx - run.x) < Math.abs(LANES[best] - run.x) ? i : best, 1);
  run.pendingTurn = null;
  run.stats.turns++;
  audio.sfx('turn');
}

function stumble() {
  if (run.stumbleT > 0) { die('The jungle beast caught you!'); return; }
  run.stumbleT = STUMBLE_TIME;
  run.chaseD = 7;
  run.slowT = 1.2;
  fx.shake(0.55); fx.footDust(player.root.position, backDir(), 14, 2);
  audio.sfx('stumble'); audio.sfx('growl');
  ui.message('STUMBLE! The beast is behind you!', 1400);
}

// ---------------------------------------------------------------- revive (second chance)
// After a crash the player can keep the run going: once per run by watching a rewarded ad,
// or by paying coins (bank + this run's coins). The price doubles each time; at most MAX_REVIVES.
const REVIVE_TIME = 6, MAX_REVIVES = 3, REVIVE_PRICE = [150, 300, 600], REVIVE_DASH = 2.2;
let reviveT = 0, reviveBusy = false;
const adsReady = () => !!(window.CielAds && window.CielAds.rewarded);
const revivePrice = () => REVIVE_PRICE[Math.min(run.revives, REVIVE_PRICE.length - 1)];
const coinsAvailable = () => Save.data.bank + run.coins;

function offerRevive() {
  if (run.revives >= MAX_REVIVES) return false;
  const canAd = adsReady() && !run.adRevive, canPay = coinsAvailable() >= revivePrice();
  if (!canAd && !canPay) return false;
  state = 'revive';
  reviveT = REVIVE_TIME; reviveBusy = false;
  ui.powers([]);
  ui.revive({ reason: run.reason, ad: canAd, price: revivePrice(), canPay, have: coinsAvailable(), left: MAX_REVIVES - run.revives });
  audio.sfx('click');
  return true;
}

function reviveWithCoins() {
  if (state !== 'revive' || reviveBusy) return;
  let price = revivePrice();
  if (coinsAvailable() < price) { audio.sfx('stumble'); return; }
  const fromBank = Math.min(Save.data.bank, price);
  Save.data.bank -= fromBank; price -= fromBank;
  run.coins -= price;                    // the rest comes out of this run's coins
  Save.save();
  audio.sfx('buy');
  revive();
}

function reviveWithAd() {
  if (state !== 'revive' || reviveBusy || !adsReady()) return;
  reviveBusy = true;
  ui.reviveBusy(true);
  window.CielAds.rewarded('revive').then(r => {
    reviveBusy = false;
    ui.reviveBusy(false);
    if (state !== 'revive') return;
    if (r && r.rewarded) { run.adRevive = true; revive(); }
    else { ui.message('No ad right now', 1200); ui.reviveAdGone(); reviveT = Math.max(reviveT, 3); }
  }, () => { reviveBusy = false; ui.reviveBusy(false); ui.reviveAdGone(); });
}

// put the runner back on their feet where they fell, with a short untouchable dash
// (the dash carries them over a gap, through the obstacle and around a missed turn)
function revive() {
  const r = run;
  r.revives++;
  r.dead = false; r.deadT = 0; r.reason = '';
  r.falling = false; r.splashed = false; r.y = 0; r.vy = 0;
  r.slideT = 0; r.slideQueued = false; r.stumbleT = 0; r.slowT = 0;
  r.pendingTurn = null; r.pendingT = 0;
  r.launch = 0.4;
  r.pw.boost = Math.max(r.pw.boost, REVIVE_DASH);
  r.invulnT = REVIVE_DASH + 1.2;
  r.introT = 1.2;                        // the beast drops back behind you again
  player.reset();
  state = 'playing';
  ui.show(null);
  last = performance.now(); dbg.ignore(5);
  fx.powerBurst(tmp2.copy(player.root.position).setY(player.root.position.y + 1), PW_COLOR.shield);
  audio.sfx('power');
  ui.message('Revived! Keep running!', 1200);
}

function endRun() {
  state = 'over';
  const score = Math.floor(run.dist + run.coins * 10);
  const isBest = score > Save.data.best;
  if (isBest) Save.data.best = score;
  Save.data.bank += run.coins;                       // coins go into the bank for the shop
  Save.save();
  ui.powers([]);
  ui.gameOver({ reason: run.reason, score, distance: Math.floor(run.dist), coins: run.coins, best: Save.data.best, isBest, bank: Save.data.bank,
    daily, dailyDone: Save.data.daily.done, dailyNow: run.stats[daily.stat] });
}

function die(reason) {
  if (run.dead) return;
  run.dead = true; run.deadT = 0; run.reason = reason;
  if (!run.falling) fx.crash(player.root.position); else fx.shake(0.5);
  audio.sfx('crash');
  state = 'dying';
}

const PW_COLOR = { magnet: [1, 0.35, 0.3], shield: [0.4, 0.75, 1], boost: [1, 0.85, 0.3] };
function activatePower(kind, at) {
  if (at) fx.powerBurst(at, PW_COLOR[kind]);
  run.pw[kind] = duration(kind, Save.data.upg[kind]);
  run.stats.powers++;
  audio.sfx(kind === 'boost' ? 'boost' : 'power');
  ui.message(`${POWER[kind].icon} ${POWER[kind].name}!`, 1000);
}

// ---------------------------------------------------------------- simulation
const boxA = {}, boxB = {};   // reused every frame
function playerBox(x = run.x, out = boxA) {
  const h = run.mode === 'cart' ? CART_H : run.slideT > 0 ? SLIDE_H : STAND_H;
  out.s0 = run.s - HALF_D; out.s1 = run.s + HALF_D; out.x0 = x - HALF_W; out.x1 = x + HALF_W; out.y0 = run.y; out.y1 = run.y + h;
  return out;
}

function step(dt) {
  const r = run;
  r.t += dt;
  if (!r.dead) r.speed = Math.min(MAX_SPEED, r.speed + ACCEL * dt);
  for (const k in r.pw) if (r.pw[k] > 0) r.pw[k] = Math.max(0, r.pw[k] - dt);
  if (r.invulnT > 0) r.invulnT -= dt;
  world.speed = r.speed;
  world.dist = r.dist;
  world.difficulty = Math.min(1, r.dist / 2500);

  const seg = world.get(r.segI);
  const prevMode = r.mode;
  r.mode = seg.type === 'cart' && r.s > 1.6 && r.s < seg.length - 1.6 ? 'cart'
    : seg.type === 'zip' && r.s > 3 && r.s < seg.length - 4 ? 'zip' : 'run';
  if (r.mode !== prevMode) {
    if (r.mode === 'cart') { audio.sfx('cart'); r.stats.carts++; r.slideT = 0; ui.message('🛒 Mine cart!', 900); }
    if (r.mode === 'zip') { audio.sfx('zip'); ui.message('Zipline!', 900); }
  }

  // a stumble slows you down for a moment only (it used to cut the speed for good)
  if (r.slowT > 0) r.slowT = Math.max(0, r.slowT - dt);
  const slow = r.slowT > 0 ? 1 - 0.3 * Math.min(1, r.slowT / 0.6) : 1;
  // speed never jumps: boost, stumble, cart and zipline multipliers ease in and out,
  // and a new run starts with a short push-off instead of full speed on the first frame
  const multTarget = slow * (r.pw.boost > 0 ? BOOST_MULT : 1) * (r.mode === 'cart' ? CART_MULT : r.mode === 'zip' ? ZIP_MULT : 1);
  r.mult += (multTarget - r.mult) * (1 - Math.exp(-dt * 5));
  if (r.launch < 1) r.launch = Math.min(1, r.launch + dt / 1.1);
  const launchF = r.launch * r.launch * (3 - 2 * r.launch);
  const move = r.dead ? (r.falling ? r.speed * 0.6 : 0) : r.speed * r.mult * launchF;
  r.vel = r.dead ? 0 : move;
  r.s += move * dt;
  r.dist += r.dead ? 0 : move * dt;

  // sideways: glide toward the lane (to the middle on a zipline)
  // sideways: ease into the new lane (fast start, soft stop), to the middle on a zipline
  const prevX = r.x, target = r.mode === 'zip' ? 0 : LANES[r.lane], gap = target - r.x;
  const stepX = Math.max(Math.abs(gap) * (1 - Math.exp(-dt / LANE_TIME)), LANE_MIN_SPEED * dt);
  r.x += Math.sign(gap) * Math.min(Math.abs(gap), stepX);
  r.vx = dt > 0 ? (r.x - prevX) / dt : 0;

  // vertical
  const overGap = (seg.type === 'gap' && r.s > seg.gap.s0 + 0.35 && r.s < seg.gap.s1 - 0.35)
    || (seg.type === 'zip' && r.s > 5.3 && r.s < seg.length - 6.3);
  if (r.mode === 'zip') {
    r.y += (zipCableY(r.s, seg.length) - 2.35 - r.y) * Math.min(1, dt * 10);        // hanging under the cable
    r.vy = 0; r.falling = false; r.slideT = 0;
  } else {
    r.vy -= GRAVITY * dt;
    r.y += r.vy * dt;
    const floorless = overGap && r.pw.boost <= 0;                                   // boost carries you over gaps
    if (!r.falling && r.y <= 0) {
      if (floorless) r.falling = true;
      else { if (r.vy < -4 && r.mode === 'run') fx.landing(player.root.position, backDir()); r.y = 0; r.vy = 0; if (r.slideQueued) { r.slideT = SLIDE_TIME; r.slideQueued = false; r.stats.slides++; } }
    }
  }
  if (r.slideT > 0) r.slideT -= dt;
  // fell into the stream / river below the path: a big splash as the runner hits the water
  if (r.falling && !r.splashed && r.y < GROUND_Y + 0.05) {
    r.splashed = true;
    const p = player.root.position, c = world.flow ? C_RIVER : C_ICE;
    fx.footDust(p, backDir(), 26, 3, c); fx.shake(0.45);
    audio.sfx(world.flow ? 'slide' : 'crash');
  }
  if (r.falling && r.y < -1.5) die(world.flow ? 'You fell into the river!' : 'You fell through the ice!');

  // segment progress, junctions
  if (r.pendingT > 0) r.pendingT -= dt; else r.pendingTurn = null;
  if (seg.type === 'turn') {
    if ((r.pendingTurn === seg.turn || r.pw.boost > 0) && r.s > 0.6) doTurn();     // boost turns for you
    else if (r.s > seg.length - 0.4 && !r.dead) { r.s = seg.length - 0.4; die('You missed the turn!'); }
  } else if (r.s >= seg.length) { r.s -= seg.length; r.segI++; }

  if (r.dead) return;

  // obstacles (boost and the moment after a shield breaks make you untouchable)
  const cur = world.get(r.segI);
  if (r.pw.boost <= 0 && r.invulnT <= 0) {
    const pb = playerBox(r.x, boxA), prevBox = playerBox(prevX, boxB);
    for (const o of cur.obstacles) {
      if (!boxesOverlap(pb, o.box)) continue;
      const sideHit = o.kind === 'block' && !(prevBox.x0 < o.box.x1 && prevBox.x1 > o.box.x0);
      if (r.pw.shield > 0) {
        r.pw.shield = 0; r.invulnT = 1.0;
        fx.shake(0.4); fx.powerBurst(tmp2.copy(player.root.position).setY(player.root.position.y + 1), PW_COLOR.shield);
        audio.sfx('shield'); ui.message('🛡️ Shield saved you!', 1000);
      } else if (sideHit) { r.x = prevX; r.lane = r.prevLane ?? r.lane; stumble(); }
      else die(o.fire ? 'You ran into the fire!' : o.kind === 'block' ? 'You ran into a stone block!' : o.kind === 'barrier' ? 'You tripped over a wall!'
        : o.kind === 'log' ? 'You hit the stone beam!' : 'You hit your head!');
      break;
    }
  }

  // coins and power-ups
  const pos = player.root.position;
  const h = run.mode === 'cart' ? CART_H : r.slideT > 0 ? SLIDE_H : STAND_H;
  for (let n = 0; n < 2; n++) {
    const sg = n ? world.get(r.segI + 1) : cur;
    if (!sg) continue;
    for (const c of sg.coins) {
      if (c.taken) continue;
      if (c.pulled || (r.pw.magnet > 0 && c.mesh.position.distanceTo(pos) < MAGNET_RANGE)) {
        // magnet: the coin flies to the runner
        c.pulled = true;
        tmp2.set(pos.x, pos.y + 1, pos.z);
        c.mesh.position.lerp(tmp2, Math.min(1, dt * 12));
        if (c.mesh.position.distanceTo(tmp2) < 0.8) takeCoin(c);
        continue;
      }
      if (sg === cur && Math.abs(c.s - r.s) < 0.9 && Math.abs(c.x - r.x) < 0.95 && c.y > r.y - 0.3 && c.y < r.y + h + 0.3) takeCoin(c);
    }
    if (sg !== cur) continue;
    for (const p of sg.powerups) {
      if (!p.taken && Math.abs(p.s - r.s) < 1 && Math.abs(p.x - r.x) < 1 && p.y > r.y - 0.4 && p.y < r.y + h + 0.4) {
        p.taken = true; p.mesh.visible = false; activatePower(p.kind, p.mesh.position);
      }
    }
  }

  // daily challenge
  const st = r.stats;
  st.coins = r.coins; st.dist = Math.floor(r.dist);
  if (!Save.data.daily.done && st[daily.stat] >= daily.target) {
    Save.data.daily.done = true;
    Save.data.bank += DAILY_REWARD;
    Save.save();
    audio.sfx('daily');
    ui.message(`🏅 Daily challenge done! +${DAILY_REWARD} coins`, 2200);
  }

  // chaser timing
  if (r.introT > 0) r.introT -= dt;
  if (r.stumbleT > 0) {
    r.stumbleT -= dt;
    r.chaseD += ((r.stumbleT > 1.2 ? 4.2 : 14) - r.chaseD) * Math.min(1, dt * 2);
  } else if (r.introT > 0) r.chaseD += ((r.introT > 1.2 ? 5.4 : 14) - r.chaseD) * Math.min(1, dt * 2);
}

function takeCoin(c) {
  fx.coinBurst(c.mesh.position);
  c.taken = true; c.mesh.visible = false; run.coins++;
  ui.bumpCoins();
  audio.sfx('coin');
}

function placePlayer(dt) {
  const seg = world.get(run.segI);
  const p = player.root.position;
  p.copy(seg.origin).addScaledVector(seg.fwd, run.s).addScaledVector(seg.right, run.x);
  p.y = seg.origin.y + run.y;
  // turn the body smoothly toward the new direction
  let d = seg.yaw - run.yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  // at a junction the body swings round over ~0.25 s and leans into the turn, like a runner cutting a corner
  run.yaw += d * (1 - Math.exp(-dt * 11));
  // lean and look into a lane change, like a real runner
  const vx = run.vx || 0, k = Math.min(1, dt * 12);
  const leanT = THREE.MathUtils.clamp(-vx * 0.014 + d * 0.32, -0.26, 0.26);
  run.lean = (run.lean || 0) + (leanT - (run.lean || 0)) * k;
  run.look = (run.look || 0) + (THREE.MathUtils.clamp(-vx * 0.022, -0.3, 0.3) - (run.look || 0)) * k;
  player.root.rotation.set(0, run.yaw + run.look, run.lean, 'YXZ');
  const tp = run.trail[run.trailHead];
  tp.d = run.dist; tp.x = p.x; tp.y = p.y; tp.z = p.z; tp.yaw = run.yaw;
  run.trailHead = (run.trailHead + 1) % TRAIL_N; run.trailCount = Math.min(TRAIL_N, run.trailCount + 1);
}

function placeChaser(dt) {
  const visible = !!run && (run.stumbleT > 0 || run.introT > 0 || run.dead);
  chaser.root.visible = visible && run.trailCount > 2;
  if (!chaser.root.visible) return;
  if (run.dead) run.chaseD += (1.6 - run.chaseD) * Math.min(1, dt * 3);
  const want = run.dist - run.chaseD;
  // walk back from the newest trail point to the one the beast has reached
  let n = 1, tp = run.trail[(run.trailHead - 1 + TRAIL_N) % TRAIL_N];
  while (n < run.trailCount && tp.d > want) { n++; tp = run.trail[(run.trailHead - n + TRAIL_N) % TRAIL_N]; }
  // the beast runs a little to one side (away from the runner's lane), so it never hides the runner
  const side = run.dead ? 0 : run.x > 0.5 ? -1 : run.x < -0.5 ? 1 : (run.beastSide >= 0 ? 1 : -1);
  run.beastSide = (run.beastSide || 0) + (side * 1.7 - (run.beastSide || 0)) * Math.min(1, dt * 3);
  chaser.root.position.set(tp.x + Math.cos(tp.yaw) * run.beastSide, tp.y, tp.z - Math.sin(tp.yaw) * run.beastSide);
  chaser.root.rotation.y = tp.yaw;
  chaser.animate(dt, run.dead ? run.speed * 0.6 : Math.max(run.vel, run.speed * 0.8));
}

const shakeV = new THREE.Vector3(), backV = new THREE.Vector3();
// unit vector pointing behind the runner (for dust)
function backDir() { return backV.set(Math.sin(run.yaw), 0, Math.cos(run.yaw)); }

// per-frame effects: dust while running, sparks in the cart, streaks during boost
function runEffects(dt) {
  if (state !== 'playing' || run.dead) return;
  const p = player.root.position, back = backDir();
  const seg = world.get(run.segI), wet = seg.water && run.s > seg.water.s0 && run.s < seg.water.s1 && world.flow;
  if (run.mode === 'run' && run.y < 0.02 && !run.falling) wet ? fx.splash(dt, p, back) : fx.trail(dt, p, back, run.slideT > 0);
  else if (run.mode === 'cart') fx.railSparks(p);
  if (run.pw.boost > 0) fx.boostTrail(p, back);
  // sparks rising from fire pits near the runner
  if ((run.sparkT = (run.sparkT || 0) - dt) <= 0) {
    run.sparkT = 0.06;
    for (let n = 0; n < 2; n++) {
      const sg = world.get(run.segI + n);
      if (!sg || !sg.fires) continue;
      for (const f of sg.fires) {
        if (Math.abs(f.x - p.x) + Math.abs(f.z - p.z) > 45) continue;
        fx.spark.emit(f.x + (Math.random() - 0.5) * 1.2, f.y + 1 + Math.random(), f.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.8, 2.5 + Math.random() * 2, (Math.random() - 0.5) * 0.8,
          O(0.1 + Math.random() * 0.1, 1, 0.7 + Math.random() * 0.5, -0.5, 0.6, EMBER));
      }
    }
  }
}
const EMBER = [1, 0.6, 0.2], C_RIVER = [0.75, 0.97, 0.9], C_ICE = [0.9, 0.95, 1];

function updateCamera(dt) {
  const seg = world.get(run.segI);
  let d = seg.yaw - cam.yaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  // the camera swings round a junction on a soft spring: it starts gently, follows, and settles without a jolt
  const K = 4.2;
  cam.yawV += (d * K * K - 2 * K * cam.yawV) * dt;
  cam.yaw += cam.yawV * dt;
  const fwx = -Math.sin(cam.yaw), fwz = -Math.cos(cam.yaw);
  const p = player.root.position, py = Math.max(-2, p.y);
  // the camera follows lane changes only part of the way (and that offset itself eases, also through turns)
  const sg = world.get(run.segI), cx = run.x * 0.55;
  tmp2.set(sg ? -sg.right.x * cx : 0, 0, sg ? -sg.right.z * cx : 0);
  cam.off.lerp(tmp2, 1 - Math.exp(-dt * 6));
  const ox = cam.off.x, oz = cam.off.z;
  tmp.set(p.x + ox - fwx * 6.6, py + 4.4, p.z + oz - fwz * 6.6);
  cam.pos.lerp(tmp, 1 - Math.exp(-dt * 9));
  camera.position.copy(cam.pos);
  const roll = fx.shakeOffset(shakeV);
  camera.position.add(shakeV);
  cam.look.set(p.x + ox * 0.5 + fwx * 8, py + 0.9, p.z + oz * 0.5 + fwz * 8);
  camera.lookAt(cam.look);
  if (roll) camera.rotateZ(roll);
  // speed boost widens the view
  const fov = baseFov + (run.pw.boost > 0 ? 10 : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
  // keep the shadow box around the runner
  // the shadow box sits ~9 units ahead of the runner: shadows where the player looks, fewer objects to draw
  const sx = p.x + fwx * 9, sz = p.z + fwz * 9;
  sun.position.set(sx + 12, 20, sz + 9);
  sun.target.position.set(sx, 0, sz);
}

function animateItems(t) {
  for (const seg of world.segments) {
    for (const c of seg.coins) if (!c.taken && !c.pulled) c.mesh.rotation.set(Math.PI / 2, seg.yaw + t * 3, 0, 'YXZ');
    for (const p of seg.powerups) {
      if (p.taken) continue;
      p.mesh.rotation.y = seg.yaw + t * 2;
      p.mesh.position.y = seg.origin.y + p.y + Math.sin(t * 3 + p.s) * 0.15;
    }
  }
}

// ---------------------------------------------------------------- loop
let last = performance.now(), smoothDt = 1 / 60, frameNo = 0;
const pwList = [];
function frame(now) {
  const frameMs = now - last;
  const raw = Math.max(0, Math.min(0.05, frameMs / 1000));   // rAF time can be a bit before performance.now()
  // smooth out the small jitter between frames (it makes motion look uneven); real changes pass through quickly
  smoothDt = Math.abs(raw - smoothDt) > 0.02 ? raw : smoothDt + (raw - smoothDt) * 0.25;
  const dt = fixedStep ? raw : smoothDt;
  adaptResolution(frameMs);
  last = now; frameNo++;
  let tStep = performance.now();
  if (state === 'playing' || state === 'dying') {
    step(dt);
    let t1 = performance.now(); dbg.add('step', t1 - tStep);
    world.update(run.segI, player.root.position);
    tStep = performance.now(); dbg.add('world', tStep - t1);
    placePlayer(dt);
    const score = Math.floor(run.dist + run.coins * 10);
    t1 = performance.now();
    ui.hud(score, Math.floor(run.dist), run.coins);
    if (frameNo % 4 === 0) {         // power-up timers: 15 updates a second is plenty
      pwList.length = 0;
      for (const k in run.pw) if (run.pw[k] > 0) pwList.push({ icon: POWER[k].icon, left: run.pw[k], frac: Math.min(1, run.pw[k] / duration(k, Save.data.upg[k])) });
      ui.powers(pwList);
    }
    dbg.add('ui', performance.now() - t1);
    if (run.dead) {
      run.deadT += dt;
      if (run.deadT > 1.4 && state === 'dying') { if (!offerRevive()) endRun(); }
    }
  } else if (state === 'revive') {
    // second-chance countdown (frozen while an ad is on screen)
    if (!reviveBusy) {
      reviveT -= Math.min(frameMs, 250) / 1000;   // real seconds, even on a slow device
      ui.reviveTick(reviveT / REVIVE_TIME);
      if (reviveT <= 0) endRun();
    }
  } else if (state === 'start' || state === 'shop') {
    run.t += dt;
    placePlayer(dt);
  }
  if (run) {
    player.animate(dt, { speed: state === 'start' || state === 'shop' ? 6 : run.vel, sliding: run.slideT > 0, airborne: run.y > 0.05 && run.mode === 'run',
      dead: run.dead && !run.falling, mode: run.mode, shield: run.pw.shield > 0, boost: run.pw.boost > 0 });
    placeChaser(dt);
    runEffects(dt);
    if (state !== 'paused') { fx.update(dt, camera.position); world.animate(dt); }
    updateCamera(dt);
    animateItems(now / 1000);
  }
  dbg.add('step', performance.now() - tStep);
  const tRender = performance.now();
  if (!skipRender) { if (composer) composer.render(dt); else renderer.render(scene, camera); }
  dbg.add('render', performance.now() - tRender);
  if (!fixedStep) dbg.end(frameMs, { calls: renderer.info.render.calls, dpr, tier, state, seg: run ? world.get(run.segI)?.type : '' });
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- smooth frame rate
// Dynamic resolution: if frames are slow for a while, render fewer pixels; raise it again when there is room.
// Above 1.5 the extra pixels are hard to see but cost a lot of GPU time (retina laptops, phones at 3x).
let MAX_DPR = Math.min(window.devicePixelRatio || 1, 1.5), MIN_DPR = Math.min(MAX_DPR, 0.75);   // set per quality tier
let dpr = MAX_DPR, slowSum = 0, slowN = 0, lastAdapt = performance.now(), slowStreak = 0;
renderer.setPixelRatio(dpr);
let fixedStep = false, skipRender = false;   // set by JRR.frameStep (automated tests drive frames by hand)
let fixedDpr = 0;
const RES_WIN = new Float32Array(400);   // recent frame times for the resolution decision   // JRR.gfx.lockDpr: keep the resolution fixed (performance checks)
function adaptResolution(ms) {
  if (fixedStep || fixedDpr || ms <= 0 || ms > 250 || document.hidden) return;        // ignore pauses and tab switches
  if (dbg.quiet > 0) return;                          // start-up, loading, pauses: not representative
  if (slowN < RES_WIN.length) RES_WIN[slowN++] = ms;
  const now = performance.now();
  // decide only every 3 s, on the MEDIAN frame time: a few one-off spikes must not lower the resolution
  // (each change re-creates the canvas buffers, itself a small hitch)
  if (now - lastAdapt < 3000 || slowN < 120) return;
  const avg = RES_WIN.subarray(0, slowN).sort()[slowN >> 1]; slowN = 0; lastAdapt = now;
  let next = dpr;
  // already at the lowest resolution and still slow twice in a row: step the quality tier down (Auto mode only)
  if (avg > 20 && dpr <= MIN_DPR + 0.001) {
    if (++slowStreak >= 2 && qMode === 'auto' && tier !== 'low') { slowStreak = 0; applyQuality(ORDER[ORDER.indexOf(tier) - 1], 'frames stayed slow'); return; }
  } else slowStreak = 0;
  if (avg > 20 && dpr > MIN_DPR) next = Math.max(MIN_DPR, dpr - 0.25);          // clearly below 60 fps
  else if (avg < 12 && dpr < MAX_DPR) next = Math.min(MAX_DPR, dpr + 0.25);     // lots of room left
  if (next !== dpr) {
    dpr = next; renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (composer) { composer.setPixelRatio(Math.min(dpr, BLOOM_DPR)); composer.setSize(window.innerWidth, window.innerHeight); }
    dbg.ignore(3);
  }
}

// Compile every material's shader once at start-up (including shadows), so the first bridge,
// water pool, cart or torch does not freeze the game for a moment while the GPU compiles it.
function warmUp() {
  // Every material in every variant the game really draws: shadow-receiving or not, shadow-casting or not,
  // plain geometry or geometry with vertex colours (trees, bushes, the beast). Each variant is its own
  // shader / GPU pipeline; one missed here gets compiled the first time it appears and freezes a frame.
  const g = new THREE.Group();
  const plain = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const coloured = plain.clone();
  coloured.setAttribute('color', new THREE.BufferAttribute(new Float32Array(coloured.attributes.position.count * 3).fill(1), 3));
  const look = new THREE.Vector3(); camera.getWorldDirection(look);
  g.position.copy(camera.position).addScaledVector(look, 6);
  const mats = new Set();
  for (const m of Object.values(MAT)) for (const x of [].concat(m)) mats.add(x);
  for (const m of mats) {
    if (m.map) renderer.initTexture(m.map);        // upload textures now, not on first sight
    for (const geo of m.vertexColors ? [coloured, plain] : [plain])
      for (const cast of [true, false]) for (const recv of [true, false]) {
        const mesh = new THREE.Mesh(geo, m); mesh.castShadow = cast; mesh.receiveShadow = recv; g.add(mesh);
      }
  }
  if (scene.background && scene.background.isTexture) renderer.initTexture(scene.background);
  scene.add(g);
  const hidden = [player.cart, player.bubble, player.glow, player.handle, chaser.root, fx.snow.points].filter(o => !o.visible);
  hidden.forEach(o => (o.visible = true));
  const geo = plain, plane = coloured;
  const t0 = performance.now();
  const done = () => {
    try { renderer.render(scene, camera); } catch (e) { /* ignore */ }   // also builds shadow shaders and uploads textures
    hidden.forEach(o => (o.visible = false));
    scene.remove(g); geo.dispose(); plane.dispose();
    dbg.ignore(10);
    warmed = true;
    console.info(`[warm-up] shaders ready in ${Math.round(performance.now() - t0)}ms`);
    if (startWhenWarm) { startWhenWarm = false; startGame(); }
  };
  // compileAsync lets the browser compile shaders in the background (KHR_parallel_shader_compile)
  // instead of freezing the page; the loading screen covers this anyway
  if (renderer.compileAsync) renderer.compileAsync(scene, camera).then(done, done);
  else { try { renderer.compile(scene, camera); } catch (e) { /* ignore */ } done(); }
}

// ---------------------------------------------------------------- quality for this device
// Auto picks a tier from the device (GPU, cores, memory, touch); the menu's quality button can override it.
const devInfo = deviceInfo(renderer), autoTier = detectTier(devInfo);
const urlQ = (location.search.match(/[?&]quality=(low|medium|high)/) || [])[1];
let qMode = urlQ || (['auto', ...ORDER].includes(Save.data.quality) ? Save.data.quality : 'auto');
let tier = qMode === 'auto' ? autoTier : qMode;
function applyQuality(next, reason) {
  tier = next;
  const Q = PRESETS[tier];
  MAX_DPR = Math.min(window.devicePixelRatio || 1, Q.maxDpr); MIN_DPR = Math.min(MAX_DPR, Q.minDpr);
  dpr = MAX_DPR; renderer.setPixelRatio(dpr); renderer.setSize(window.innerWidth, window.innerHeight, false);
  if (composer) { composer.setPixelRatio(Math.min(dpr, BLOOM_DPR)); composer.setSize(window.innerWidth, window.innerHeight); }
  const shadowsChanged = renderer.shadowMap.enabled !== Q.shadows;
  renderer.shadowMap.enabled = Q.shadows; sun.castShadow = Q.shadows;
  if (sun.shadow.mapSize.x !== Q.shadowSize) {
    sun.shadow.mapSize.set(Q.shadowSize, Q.shadowSize);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  if (shadowsChanged) scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => (m.needsUpdate = true)); });
  world.setQuality(Q); fx.setQuality(Q);
  themeCtx.fogScale = Q.fogScale;
  const f = THEMES[theme].fog; scene.fog.near = f[1] * Q.fogScale; scene.fog.far = f[2] * Q.fogScale;
  dbg.tier = tier; dbg.ignore(30);
  ui.setQuality(qMode === 'auto' ? `Auto` : PRESETS[qMode].label, Q.label);
  if (shadowsChanged && warmed) warmUp();          // new shader variants: compile them now, not mid-run
  console.info(`[quality] ${Q.label} (${reason}) — GPU: ${devInfo.gpu || '?'}, cores ${devInfo.cores || '?'}, memory ${devInfo.memory || '?'}GB, touch ${devInfo.touch}`);
}
function cycleQuality() {
  qMode = ['auto', ...ORDER][(['auto', ...ORDER].indexOf(qMode) + 1) % 4];
  Save.data.quality = qMode; Save.save();
  audio.unlock(); audio.sfx('click');
  applyQuality(qMode === 'auto' ? autoTier : qMode, qMode === 'auto' ? 'auto-detected' : 'chosen in menu');
  newRun();                                        // rebuild the visible jungle at the new density
}
applyQuality(tier, urlQ ? 'from URL' : qMode === 'auto' ? 'auto-detected' : 'saved choice');

newRun();
warmUp();
refreshStart();
ui.show('scrStart');
requestAnimationFrame(frame);

const BLOOM_DPR = 1.25;   // the glow pass renders the whole scene off-screen; keep that buffer modest
// soft glow on bright things (coins, gems, fire, the sun) on desktop-size screens only, to keep phones fast
// The glow pass made frame times uneven in real-browser tests (it is the most expensive GPU step),
// so it is off by default; add ?bloom to the URL to turn it on.
if (/[?&]bloom/.test(location.search) && !window.matchMedia('(pointer: coarse)').matches) {
  Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js'),
  ]).then(([E, R, U, O]) => {
    const c = new E.EffectComposer(renderer);
    c.addPass(new R.RenderPass(scene, camera));
    c.addPass(new U.UnrealBloomPass(new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2), 0.4, 0.5, 0.9));
    c.addPass(new O.OutputPass());
    c.setPixelRatio(Math.min(renderer.getPixelRatio(), BLOOM_DPR));
    c.setSize(window.innerWidth, window.innerHeight);
    c.render(0);              // compile the glow shaders now, on the menu, not in the middle of a run
    composer = c;
    dbg.ignore(10);
  }).catch(() => { /* no glow, plain rendering */ });
}

// optional .glb models from /assets (character, trees, pillars); the built-in shapes stay if they are missing
Models.load().then(() => {
  useRunnerModel();
  if (state === 'start' || state === 'shop') newRun();     // rebuild the visible path with the model props
});

// handy for debugging and automated tests
window.JRR = { get run() { return run; }, get state() { return state; }, die, world, startGame, step, LANES, TURN_SIZE, Save, fx, player, Models, setTheme, camera, renderer, scene, dbg, chaser, audio, ui, newRun,
  quality: { get tier() { return tier; }, get mode() { return qMode; }, device: () => devInfo, auto: () => autoTier, apply: t => applyQuality(t, 'test'), cycle: () => cycleQuality() },
  // graphics switches for performance checks (console / automated tests)
  gfx: {
    bloom(on) { if (on === false) { window.__bloomOff = composer; composer = null; } else if (window.__bloomOff) { composer = window.__bloomOff; } },
    lockDpr(v) { fixedDpr = v; dpr = v; renderer.setPixelRatio(v); renderer.setSize(window.innerWidth, window.innerHeight, false); if (composer) { composer.setPixelRatio(Math.min(v, BLOOM_DPR)); composer.setSize(window.innerWidth, window.innerHeight); } },
  },
  frameStep(dt, render = true) { fixedStep = true; skipRender = !render; last = performance.now() - dt * 1000; frame(performance.now()); skipRender = false; } };
