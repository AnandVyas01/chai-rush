'use strict';
/* Chai Rush: hold a kettle to pour, let go at the line, tap a passenger to serve. */

const cv = document.getElementById('c'), g = cv.getContext('2d');
const TAU = Math.PI * 2, FONT = "ui-rounded,'Arial Rounded MT Bold','Trebuchet MS',sans-serif";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---------- Tuning ----------
const FLAVOURS = [
  { liquid: '#c98242', kettle: '#d9483b', from: 1 },   // classic
  { liquid: '#7fa650', kettle: '#3f9b5c', from: 3 },   // green / elaichi
  { liquid: '#e0559a', kettle: '#8b4fc0', from: 7 },   // Kashmiri pink
];
const OK_FILL = 0.6, PERFECT_LO = 0.82, PERFECT_HI = 0.97, SPILL = 1.06, MAX_HEARTS = 3;
const UPGRADES = [
  { id: 'kettle', name: 'Fast kettle', max: 5, cost: 40 },
  { id: 'tray', name: 'Bigger tray', max: 4, cost: 50 },
  { id: 'tips', name: 'Better tips', max: 8, cost: 60 },
  { id: 'signal', name: 'Slower trains', max: 5, cost: 70 },
  { id: 'helper', name: 'Helper', max: 5, cost: 150 },
];
const STATIONS = ['Jaipur', 'Ajmer', 'Udaipur', 'Kota', 'Agra', 'Mathura', 'Delhi', 'Amritsar', 'Shimla', 'Haridwar',
  'Lucknow', 'Varanasi', 'Patna', 'Darjeeling', 'Kolkata', 'Puri', 'Hyderabad', 'Chennai', 'Madurai', 'Kochi',
  'Mysuru', 'Goa', 'Pune', 'Mumbai', 'Surat', 'Ujjain'];
const SKIES = [
  { top: '#8fd3f4', bot: '#fff1c9', hill: '#a9d08e', far: '#c7e2b0', train: '#2f6fb3', stripe: '#ffd166' },
  { top: '#ffb16c', bot: '#ffe3b3', hill: '#d99a62', far: '#eebb85', train: '#b3392f', stripe: '#ffe08a' },
  { top: '#7a5ba6', bot: '#ff9e80', hill: '#6d4a7e', far: '#a0628c', train: '#1f8a70', stripe: '#ffd166' },
  { top: '#141c3d', bot: '#3d4f8a', hill: '#1d2a4d', far: '#2c3a66', train: '#8a3d7a', stripe: '#ffcf70' },
];
function trainPlan(n) {
  // Each loss on the same train slows it a little, so nobody stays stuck.
  const slow = 1 + save.up.signal * 0.05 + Math.min(0.6, save.fails * 0.06);
  const cross = Math.max(6, 11.5 * Math.pow(0.97, n - 1)) * slow;       // seconds a passenger stays on screen
  const interval = Math.max(1.2, 2.9 * Math.pow(0.94, n - 1)) * slow;   // seconds between passengers
  const speed = 400 / cross;
  return { speed, spacing: Math.max(82, interval * speed), count: Math.min(30, 7 + n * 2) };
}

// ---------- Save ----------
const save = { level: 1, coins: 0, fails: 0, up: { kettle: 0, tray: 0, tips: 0, signal: 0, helper: 0 }, muted: false, tut: false };
try {
  const s = JSON.parse(localStorage.getItem('chai-rush') || 'null');
  if (s) { const up = Object.assign(save.up, s.up); Object.assign(save, s, { up }); }
} catch (e) {}
const store = () => { try { localStorage.setItem('chai-rush', JSON.stringify(save)); } catch (e) {} };
const costOf = u => Math.round(u.cost * Math.pow(1.7, save.up[u.id]) / 5) * 5;
const traySize = () => 2 + save.up.tray;

// ---------- Layout (logical units; the short side always fits 400 x 700) ----------
let W = 400, H = 700, SC = 1, L = {}, seenW = -1, seenH = -1;
function resize() {
  seenW = innerWidth; seenH = innerHeight;
  const w = innerWidth || 400, h = innerHeight || 700, dpr = Math.min(devicePixelRatio || 1, 2);
  const s = Math.min(w / 400, h / 700);
  W = w / s; H = h / s; SC = s;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  g.setTransform(s * dpr, 0, 0, s * dpr, 0, 0);
  const T = 118 + (H - 700) * 0.3, C = H - 290;
  L = { T, winY: T + 92, rail: T + 218, C, cx: W / 2, trayY: C + 58, cupY: C + 176, ketY: H - 52, k: W / 400 };
}
addEventListener('resize', resize);

// ---------- State ----------
let S, mode = 'play', time = 0, buttons = [], parts = [], floats = [], hold = null, busy = false, shake = 0;
const activeFlavours = () => FLAVOURS.filter(f => save.level >= f.from).length;

function makePassenger(i, pos) {
  const n = save.level, vip = n >= 4 && Math.random() < 0.1;
  return {
    pos, f: i < 1 ? activeFlavours() - 1 : Math.floor(Math.random() * activeFlavours()),
    need: !vip && n >= 2 && Math.random() < Math.min(0.35, n * 0.04) ? 2 : 1, vip,
    skin: pick(['#f0c08e', '#d99e6a', '#b87a4b', '#8f5a35']), cloth: pick(['#ef476f', '#118ab2', '#06a77d', '#f78c2a', '#7b5cd6', '#f4c430']),
    hair: pick(['turban', 'short', 'bun', 'scarf', 'bald', 'cap']), tache: Math.random() < 0.35, glasses: Math.random() < 0.25,
    happy: 0, shake: 0, missed: false,
  };
}
function newTrain() {
  const plan = trainPlan(save.level);
  S = { plan, travel: 0, vel: 0, hearts: MAX_HEARTS, combo: 0, best: 0, earned: 0, banked: 0, from: 0, served: 0, tray: [], fly: [], pour: null, spilled: 0,
    trayShake: 0, revived: false, doubled: false, leaving: 0, monkey: null, monkeyAt: rnd(9, 14), helperAt: 1.5, helperThrow: 0, tut: !save.tut, wait: !started, tutStep: 0, clock: 0 };
  S.list = Array.from({ length: plan.count }, (_, i) => makePassenger(i, (S.tut || S.wait ? 250 : 400) + i * plan.spacing));
  if (S.tut) S.list[0].need = 1;
  mode = 'play'; parts = []; floats = []; hold = null;
}
const px = p => (p.pos - S.travel) * L.k;
const onScreen = p => px(p) > 0 && px(p) < W;

// ---------- Actions ----------
// The first touch after loading starts the train, for new and returning players alike.
let started = false;
function begin() { started = true; S.wait = false; Sdk.start(); }
function startPour(f) {
  if (mode !== 'play' || S.leaving) return;
  begin();
  if (S.tray.length >= traySize()) { S.trayShake = 0.4; Sound.nope(); return; }
  if (!S.pour || S.pour.f !== f) S.pour = { f, fill: 0 };
  hold = { f };
}
function endPour() {
  if (!hold) return;
  hold = null; Sound.pour(false, 0);
  const c = S.pour;
  if (!c || c.fill < OK_FILL) return;   // too little: keep the cup, top it up on the next hold
  const perfect = c.fill >= PERFECT_LO && c.fill <= PERFECT_HI;
  S.tray.push({ f: c.f, fill: Math.min(c.fill, 1), perfect, pop: 1, x: L.cx, y: L.cupY - 50 });
  S.pour = null;
  if (perfect) { Sound.perfect(S.combo); say('PERFECT!', L.cx, L.C + 62, '#fff3b0', 26); burst(L.cx, L.cupY - 60, '#ffd166', 12); }
  else Sound.ok();
}
function serve(p) {
  const i = S.tray.findIndex(c => c.f === p.f);
  if (i < 0 || p.need < 1) { if (p.need > 0) { p.shake = 0.4; Sound.nope(); } return false; }
  const c = S.tray.splice(i, 1)[0];
  p.need--;
  S.fly.push({ c, p, t: 0, x: c.x, y: c.y });
  Sound.serve();
  return true;
}
function serveNext(flavour) {
  const p = S.list.find(p => p.need > 0 && onScreen(p) && (flavour === undefined ? S.tray.some(c => c.f === p.f) : p.f === flavour));
  return p ? serve(p) : false;
}
function delivered(fl) {
  const p = fl.p, x = px(p);
  p.happy = 1.4;
  if (fl.c.perfect) S.combo++; else S.combo = 0;
  S.best = Math.max(S.best, S.combo);
  let pay = (5 + p.f * 2) * (fl.c.perfect ? 2 : 1) * (1 + Math.min(S.combo, 10) * 0.1) * (1 + save.up.tips * 0.2) * (p.vip ? 3 : 1);
  pay = Math.round(pay); S.earned += pay;
  Sound.coin();
  say('+' + pay, x, L.T + 20, p.vip ? '#ffd700' : '#fff', 22);
  if (S.combo > 1 && S.combo % 5 === 0) say(pick(['WAH!', 'SUPER!', 'MAST!']) + ' x' + S.combo, W / 2, L.C - 26, '#ffd166', 32);
  burst(x, L.winY, '#ffd166', 8);
  if (p.need < 1) S.served++;
  if (S.tut) { S.tut = false; save.tut = true; store(); Sound.whistle(); }
}
function say(text, x, y, col, size) { floats.push({ text, x, y, col, size, t: 0 }); }
function burst(x, y, col, n, up = 140) {
  for (let i = 0; i < n; i++) parts.push({ x, y, vx: rnd(-130, 130), vy: rnd(-up, 30), t: rnd(0.4, 0.8), col, r: rnd(2, 5) });
}
// Moves coins earned on this train into the wallet; safe to call more than once.
function bank() { save.coins += S.earned - S.banked; S.banked = S.earned; store(); }
// Ignore presses for a moment after a train ends, so a last serve or pour can't skip the screen.
let endedAt = -9;
const settling = () => (mode === 'shop' || mode === 'fail') && time - endedAt < 0.7;
function finishTrain() {
  mode = 'shop'; endedAt = time; Sdk.stop(); Sound.win(); Sound.pour(false, 0);
  save.level++; save.fails = 0; bank();
  for (let i = 0; i < 50; i++) parts.push({ x: rnd(0, W), y: rnd(-60, 60), vx: rnd(-30, 30), vy: rnd(20, 120), t: rnd(1, 2.4), col: pick(['#ef476f', '#ffd166', '#06d6a0', '#118ab2']), r: rnd(3, 6) });
}
function fail() { mode = 'fail'; endedAt = time; save.fails++; bank(); hold = null; Sound.pour(false, 0); Sound.miss(); Sdk.stop(); }

// Ads: sound and input are off for the whole break.
async function withAd(fn) {
  if (busy) return;
  busy = true; hold = null; Sound.setAd(true);
  let r; try { r = await fn(); } finally { busy = false; Sound.setAd(false); }
  return r;
}
// The only normal ad break is after a finished train, and never right after a reward ad.
// Try Again and Play go straight back to the game, so choosing a reward ad means something.
async function nextTrain() {
  if (busy) return;
  if (!S.doubled && !S.revived) await withAd(() => Sdk.midroll());
  startTrain();
}
function startTrain() { if (busy) return; newTrain(); Sdk.start(); Sound.whistle(); }
async function revive() {
  if (busy) return;
  if (await withAd(() => Sdk.rewarded())) { S.revived = true; S.hearts = 2; restartFromRight(); mode = 'play'; Sdk.start(); Sound.whistle(); }
}
// After a revive, everyone still waiting comes in again from the right edge, so there is time to serve them.
function restartFromRight() {
  S.fly.forEach(delivered); S.fly = [];
  const i = S.list.findIndex(p => p.need > 0 && !p.missed);
  if (i < 0) return;
  S.from = i; S.travel = S.list[i].pos - 390; S.vel = 0;
  S.monkey = null; S.monkeyAt = rnd(9, 14); S.helperAt = Math.min(S.helperAt, 1);
}
async function doubleCoins() {
  if (busy) return;
  if (await withAd(() => Sdk.rewarded())) { S.doubled = true; save.coins += S.earned; store(); Sound.win(); }
}
function pause() { if (mode === 'play' && !busy) { endPour(); mode = 'pause'; bank(); Sdk.stop(); } }
function resume() { if (mode !== 'pause' || busy) return; mode = 'play'; Sdk.start(); }
function buy(u) {
  const c = costOf(u);
  if (save.up[u.id] >= u.max || save.coins < c) return Sound.nope();
  save.coins -= c; save.up[u.id]++; store(); Sound.buy();
  if (u.id === 'signal' && mode !== 'shop') S.plan.speed = Math.min(S.plan.speed, trainPlan(save.level).speed);
}
function toggleMute() { save.muted = !save.muted; Sound.setMuted(save.muted); store(); }

// ---------- Update ----------
function update(dt) {
  time += dt;
  for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 380 * dt * (mode === 'shop' ? 0.2 : 1); p.t -= dt; }
  parts = parts.filter(p => p.t > 0);
  for (const f of floats) { f.t += dt; f.y -= 38 * dt; }
  floats = floats.filter(f => f.t < 1);
  shake = Math.max(0, shake - dt);
  if (mode !== 'play' || busy) return;
  S.clock += dt;
  Sound.music(96 + Math.min(save.level, 20) * 2);

  // The first train waits until the player has served one cup.
  const target = S.tut || S.wait ? 0 : S.leaving ? 620 : S.plan.speed;
  S.vel += (target - S.vel) * Math.min(1, dt * 2);
  S.travel += S.vel * dt;

  if (hold && S.pour) {
    const c = S.pour, rate = 0.75 * (1 + save.up.kettle * 0.15);
    c.fill += dt * (c.fill > OK_FILL ? rate * 0.65 : rate);
    Sound.pour(true, c.fill);
    if (c.fill > SPILL) {
      burst(L.cx, L.cupY - 80, FLAVOURS[c.f].liquid, 22); say('SPILL!', L.cx, L.C + 62, '#ffb4a2', 26);
      S.pour = null; hold = null; S.combo = 0; shake = 0.2; Sound.pour(false, 0); Sound.spill();
    }
  }
  S.tray.forEach((c, i) => {
    const tx = trayX(i); c.x += (tx - c.x) * Math.min(1, dt * 14); c.y += (L.trayY - c.y) * Math.min(1, dt * 14); c.pop = Math.max(0, c.pop - dt * 4);
  });
  for (const f of S.fly) { f.t += dt / 0.32; if (f.t >= 1) delivered(f); }
  S.fly = S.fly.filter(f => f.t < 1);
  S.trayShake = Math.max(0, S.trayShake - dt);

  for (const p of S.list) {
    p.happy = Math.max(0, p.happy - dt); p.shake = Math.max(0, p.shake - dt);
    if (!p.missed && p.need > 0 && px(p) < -12) {
      p.missed = true; S.combo = 0; S.hearts--; shake = 0.3; Sound.miss(); say('MISSED', 60, L.T + 60, '#ff8b7b', 22);
      if (S.hearts <= 0) return fail();
    }
  }
  if (save.up.helper && !S.tut) {
    S.helperAt -= dt; S.helperThrow = Math.max(0, S.helperThrow - dt);
    if (S.helperAt <= 0 && serveNext()) {
      const f = S.fly[S.fly.length - 1], h = helperPos();
      f.x = h.x + 18; f.y = h.y - 40;   // the cup leaves from the helper's hand
      S.helperAt = helperGap(); S.helperThrow = 0.45;
    }
  }
  if (save.level >= 5) updateMonkey(dt);
  if (!S.leaving && !S.fly.length && S.list.every(p => p.need < 1 || p.missed)) { S.leaving = 0.01; hold = null; S.pour = null; Sound.pour(false, 0); Sound.whistle(); }
  if (S.leaving && (S.leaving += dt) > 1.6) finishTrain();
}
function updateMonkey(dt) {
  const m = S.monkey;
  if (!m) { S.monkeyAt -= dt; if (S.monkeyAt <= 0 && S.tray.length) { S.monkey = { t: 0, out: 0, cup: null }; Sound.monkey(); } return; }
  if (m.out) { m.out += dt; if (m.out > 0.7) { S.monkey = null; S.monkeyAt = rnd(11, 18); } return; }
  m.t += dt;
  if (m.t > 2.4) { m.out = 0.01; m.cup = S.tray.pop() || null; if (m.cup) { Sound.spill(); say('HEY!', W - 60, L.C - 20, '#ffb4a2', 24); } }
}
const helperGap = () => 5.6 - save.up.helper * 0.8;   // seconds between serves
const helperPos = () => ({ x: L.cx - Math.min(160, W / 2 - 36), y: L.C });
const trayX = i => L.cx + (i - (traySize() - 1) / 2) * 46;
function monkeyPos() {
  const m = S.monkey, e = m.out ? 1 - clamp(m.out / 0.6, 0, 1) : clamp(m.t / 0.4, 0, 1);
  return { x: L.cx + Math.min(160, W / 2 - 34) + (1 - e) * 120, y: L.C - 2 };
}

// ---------- Drawing helpers ----------
function rr(x, y, w, h, r, fill, stroke, lw = 3) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
function circ(x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }
function txt(s, x, y, size, col = '#fff', outline = '#4a2512', align = 'center') {
  g.font = `900 ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
  if (outline) { g.lineWidth = size * 0.22; g.lineJoin = 'round'; g.strokeStyle = outline; g.strokeText(s, x, y); }
  g.fillStyle = col; g.fillText(s, x, y);
}
function coin(x, y, r) { circ(x, y, r, '#d9971c'); circ(x, y, r * 0.82, '#ffd24a'); rr(x - r * 0.15, y - r * 0.45, r * 0.3, r * 0.9, r * 0.15, '#d9971c'); }
function heart(x, y, s, col) {
  g.fillStyle = col; g.beginPath(); g.moveTo(x, y + s * 0.8);
  g.bezierCurveTo(x - s * 1.4, y - s * 0.2, x - s * 0.7, y - s * 1.1, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.7, y - s * 1.1, x + s * 1.4, y - s * 0.2, x, y + s * 0.8); g.fill();
}
function star(x, y, r, col) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.lineJoin = 'round'; g.lineWidth = r * 0.3; g.strokeStyle = g.fillStyle = col; g.stroke(); g.fill();
}
// A ribbed chai glass. (x, y) is the centre of its base.
function glass(x, y, w, h, fill, f, marks) {
  const b = w * 0.36, t = w * 0.5, side = q => b + (t - b) * q;
  const shape = q => { g.beginPath(); g.moveTo(x - b, y); g.lineTo(x - side(q), y - h * q); g.lineTo(x + side(q), y - h * q); g.lineTo(x + b, y); g.closePath(); };
  shape(1); g.fillStyle = 'rgba(255,255,255,.38)'; g.fill();
  if (fill > 0) {
    const q = Math.min(fill, 1) * 0.94; shape(q); g.fillStyle = FLAVOURS[f].liquid; g.fill();
    g.beginPath(); g.ellipse(x, y - h * q, side(q), w * 0.07, 0, 0, TAU); g.fillStyle = '#f6dfbd'; g.fill();
  }
  if (marks) {
    const y1 = y - h * PERFECT_HI * 0.94, y2 = y - h * PERFECT_LO * 0.94, on = fill >= PERFECT_LO && fill <= PERFECT_HI;
    g.fillStyle = on ? 'rgba(90,255,140,.75)' : 'rgba(80,220,120,.42)'; g.fillRect(x - side(0.9), y1, side(0.9) * 2, y2 - y1);
    g.fillStyle = '#2fae5b';
    for (const d of [-1, 1]) { const ex = x + d * (t + 5), m = (y1 + y2) / 2; g.beginPath(); g.moveTo(ex, m); g.lineTo(ex + d * 14, m - 9); g.lineTo(ex + d * 14, m + 9); g.fill(); }
  }
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = w * 0.05;
  for (const d of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(x + b * d, y - h * 0.08); g.lineTo(x + t * d, y - h * 0.6); g.stroke(); }
  shape(1); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = Math.max(2, w * 0.05); g.lineJoin = 'round'; g.stroke();
}
function kettle(x, y, s, col, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.strokeStyle = '#4a2a18'; g.lineWidth = 5; g.beginPath(); g.arc(0, -16, 19, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  g.fillStyle = col; g.beginPath(); g.moveTo(-18, 6); g.lineTo(-40, -16); g.lineTo(-33, -20); g.lineTo(-14, -8); g.fill();
  g.beginPath(); g.ellipse(0, 4, 25, 20, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(-8, -3, 8, 5, -0.5, 0, TAU); g.fill();
  rr(-14, -18, 28, 7, 3, '#4a2a18'); circ(0, -21, 4, '#4a2a18');
  g.restore();
}

// ---------- Scene ----------
function drawSky(th) {
  const gr = g.createLinearGradient(0, 0, 0, L.rail); gr.addColorStop(0, th.top); gr.addColorStop(1, th.bot);
  g.fillStyle = gr; g.fillRect(0, 0, W, L.rail);
  const night = th === SKIES[3];
  circ(W * 0.78, L.T * 0.62, 24, night ? '#f4f1de' : '#fff4c2');
  if (night) for (let i = 0; i < 40; i++) circ((i * 97.3) % W, (i * 41.7) % (L.T + 30), i % 3 ? 1 : 1.8, 'rgba(255,255,255,.8)');
  for (const [col, sp, base, amp] of [[th.far, 0.08, 14, 26], [th.hill, 0.18, 44, 20]]) {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, L.rail);
    for (let x = 0; x <= W + 20; x += 20) { const q = (x + S.travel * sp * L.k) * 0.012; g.lineTo(x, L.T + base - (Math.sin(q) + Math.sin(q * 2.3 + 1) * 0.5) * amp); }
    g.lineTo(W + 20, L.rail); g.fill();
  }
}
function drawTrain(th) {
  const list = S.list.slice(S.from), T = L.T, sp = S.plan.spacing * L.k, first = px(list[0]), last = px(list[list.length - 1]);
  const x0 = first - sp * 0.5 - 30, x1 = last + sp * 0.5 + 30, a = Math.max(-20, x0), b = Math.min(W + 20, x1);
  g.fillStyle = '#6b5a4e'; g.fillRect(0, L.rail - 6, W, 10);
  if (b <= a) return;
  const bob = Math.sin(time * 9) * Math.min(1, S.vel / 60);
  g.save(); g.translate(0, bob);
  rr(x0, T + 8, x1 - x0, 190, 18, th.train);
  rr(x0 - 4, T, x1 - x0 + 8, 20, 10, '#e9ecef');
  g.fillStyle = th.stripe; g.fillRect(a, T + 158, b - a, 10);
  g.fillStyle = 'rgba(0,0,0,.15)'; g.fillRect(a, T + 180, b - a, 18);
  // Extra closed windows fill the gaps on wide screens.
  const ex = Math.floor(sp / 100) - 1;
  list.forEach((p, i) => {
    const x = px(p); if (x < -sp - 60 || x > W + sp) return;
    for (let j = 1; j <= ex; j++) { const wx = x + sp * j / (ex + 1); if (i < list.length - 1) { rr(wx - 26, T + 52, 52, 74, 8, '#33404f', '#e9ecef', 4); for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(wx - 22, T + 62 + k * 13, 44, 3); } } }
    rr(x - 35, T + 46, 70, 86, 10, p.vip ? '#6b4a12' : '#33404f', p.vip ? '#ffd24a' : '#e9ecef', 5);
    if (i % 4 === 3) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + sp / 2 - 3, T + 18, 6, 180); }
  });
  g.restore();
  for (let x = x0 + 40; x < x1; x += 90) if (x > -30 && x < W + 30) {
    circ(x, L.rail - 12, 15, '#3b3b45'); circ(x, L.rail - 12, 9, '#a8adb5');
    g.save(); g.translate(x, L.rail - 12); g.rotate(-S.travel * L.k / 15); g.fillStyle = '#3b3b45'; g.fillRect(-9, -1.5, 18, 3); g.restore();
  }
  g.save(); g.translate(0, bob); list.forEach(p => { const x = px(p); if (x > -60 && x < W + 60) drawPassenger(p, x); }); g.restore();
}
function drawPassenger(p, x) {
  const y = L.winY + 6 - (p.happy > 0 ? Math.abs(Math.sin(time * 12)) * 7 : 0), urgent = p.need > 0 && x < W * 0.28 && !S.tut;
  g.save(); g.beginPath(); g.rect(x - 60, L.T - 60, 120, 60 + 131); g.clip();
  rr(x - 25, y + 20, 50, 40, 14, p.cloth);
  if (p.hair === 'scarf') circ(x, y - 2, 28, p.cloth);
  if (p.hair === 'bun') { circ(x, y - 27, 9, '#2b1a12'); circ(x, y - 4, 24, '#2b1a12'); }
  circ(x, y, 22, p.skin);
  g.fillStyle = '#2b1a12';
  if (p.hair === 'short' || p.hair === 'bun') { g.beginPath(); g.arc(x, y - 3, 22, Math.PI * 1.05, Math.PI * 1.95); g.fill(); }
  if (p.hair === 'turban') { g.fillStyle = p.cloth; g.beginPath(); g.ellipse(x, y - 15, 26, 13, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(x - 4, y - 2, 20, Math.PI * 1.2, Math.PI * 1.75); g.stroke(); circ(x, y - 17, 3.5, '#ffd24a'); }
  if (p.hair === 'cap') { g.fillStyle = '#f5f5f5'; g.beginPath(); g.arc(x, y - 6, 21, Math.PI, 0); g.fill(); g.fillRect(x - 21, y - 9, 42, 5); }
  if (p.happy > 0) {
    g.strokeStyle = '#2b1a12'; g.lineWidth = 2.5; for (const d of [-8, 8]) { g.beginPath(); g.arc(x + d, y, 4, Math.PI, 0); g.stroke(); }
    g.fillStyle = '#7a1f1f'; g.beginPath(); g.arc(x, y + 7, 8, 0, Math.PI); g.fill();
  } else {
    circ(x - 8, y - 1, 2.8, '#2b1a12'); circ(x + 8, y - 1, 2.8, '#2b1a12');
    g.strokeStyle = '#2b1a12'; g.lineWidth = 2.5; g.beginPath();
    if (p.missed || urgent) g.arc(x, y + 15, 6, Math.PI * 1.15, Math.PI * 1.85); else g.arc(x, y + 7, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    if (urgent) for (const d of [-1, 1]) { g.beginPath(); g.moveTo(x + d * 13, y - 10); g.lineTo(x + d * 4, y - 6); g.stroke(); }
  }
  if (p.tache && p.hair !== 'scarf' && p.hair !== 'bun') { g.fillStyle = '#2b1a12'; g.beginPath(); g.ellipse(x - 5, y + 7, 6, 2.6, -0.25, 0, TAU); g.ellipse(x + 5, y + 7, 6, 2.6, 0.25, 0, TAU); g.fill(); }
  if (p.glasses) { g.strokeStyle = '#222'; g.lineWidth = 2; for (const d of [-8, 8]) { g.beginPath(); g.arc(x + d, y - 1, 6.5, 0, TAU); g.stroke(); } }
  g.restore();
  if (p.happy > 0 || (p.need < 1 && !p.missed)) { if (!S.fly.some(f => f.p === p)) glass(x + 24, L.T + 128, 18, 24, 0.7, p.f); }
  if (p.need > 0 && !p.missed) {
    const sx = x + (p.shake ? Math.sin(p.shake * 50) * 5 : 0), pulse = urgent ? 1 + Math.sin(time * 14) * 0.08 : 1, w = p.need > 1 ? 72 : 48, by = L.T + 14;
    g.save(); g.translate(sx, by); g.scale(pulse, pulse);
    const col = urgent ? '#ffd9d2' : p.vip ? '#fff0b8' : '#fff';
    rr(-w / 2, -32, w, 48, 14, col, urgent ? '#ef476f' : p.vip ? '#e0a100' : '#d8c7b5', 3);
    g.fillStyle = col; g.beginPath(); g.moveTo(-7, 14); g.lineTo(7, 14); g.lineTo(0, 25); g.fill();
    // The glass in the bubble sits on the kettle colour so flavours read at a glance.
    for (let i = 0; i < p.need; i++) { const gx = (i - (p.need - 1) / 2) * 32; circ(gx, -8, 17, FLAVOURS[p.f].kettle); glass(gx, 3, 19, 23, 0.85, p.f); }
    if (p.vip) star(w / 2 - 2, -30, 8, '#f5b400');
    g.restore();
  }
}
function drawCounter() {
  const C = L.C, cx = L.cx;
  g.fillStyle = '#c9b49a'; g.fillRect(0, L.rail + 4, W, H); g.fillStyle = '#f2d34b'; g.fillRect(0, L.rail + 14, W, 7);
  g.fillStyle = 'rgba(0,0,0,.05)'; for (let x = 0; x < W; x += 50) g.fillRect(x, L.rail + 21, 2, H);
  const sy = (L.rail + 21 + C) / 2 - 6;   // station name board
  g.fillStyle = '#5b5b66'; g.fillRect(cx - 78, sy, 7, C - sy); g.fillRect(cx + 71, sy, 7, C - sy);
  rr(cx - 98, sy - 21, 196, 42, 8, '#ffd23f', '#2b2b33', 4); txt(stationName().toUpperCase(), cx, sy + 1, 21, '#2b2b33', null);
  g.fillStyle = '#7a4524'; g.fillRect(0, C, W, H); g.fillStyle = '#a8683a'; g.fillRect(0, C, W, 14);
  g.fillStyle = 'rgba(0,0,0,.09)'; for (let y = C + 44; y < H; y += 36) g.fillRect(0, y, W, 2);
  // Tray
  const n = traySize(), tw = n * 46 + 14, ts = S.trayShake ? Math.sin(S.trayShake * 50) * 6 : 0;
  rr(cx - tw / 2 + ts, L.trayY - 8, tw, 16, 8, '#d7dce2', '#9aa3ad', 2);
  for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.ellipse(trayX(i) + ts, L.trayY - 2, 13, 4, 0, 0, TAU); g.fill(); }
  for (const c of S.tray) { const z = 1 + c.pop * 0.5; if (c.perfect) circ(c.x + ts, c.y - 20, 21, 'rgba(255,214,92,.35)'); glass(c.x + ts, c.y - 2, 30 * z, 38 * z, c.fill, c.f); }
  // Cup being poured
  const pr = S.pour, by = L.cupY;
  g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(cx, by + 2, 40, 7, 0, 0, TAU); g.fill();
  if (hold && pr) {
    g.strokeStyle = FLAVOURS[pr.f].liquid; g.lineWidth = 8 + Math.sin(time * 40); g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + 24, by - 112); g.quadraticCurveTo(cx + 4, by - 112, cx + 2, by - 6 - pr.fill * 84); g.stroke();
    kettle(cx + 66, by - 108, 1.15, FLAVOURS[pr.f].kettle, -0.55);
  }
  glass(cx, by, 74, 94, pr ? pr.fill : 0, pr ? pr.f : 0, true);
  // Kettle buttons
  const k = activeFlavours(), bw = Math.min(150, (W - 24) / k);
  for (let i = 0; i < k; i++) {
    const x = cx + (i - (k - 1) / 2) * bw, on = hold && hold.f === i;
    rr(x - bw / 2 + 5, L.ketY - 38, bw - 10, 84, 20, '#4f2a14'); rr(x - bw / 2 + 5, L.ketY - 42 + (on ? 6 : 0), bw - 10, 80, 20, '#ffe8c2', FLAVOURS[i].kettle, 5);
    kettle(x + 4, L.ketY + 2 + (on ? 6 : 0), 1.15, on ? '#b9a58f' : FLAVOURS[i].kettle);
  }
  if (save.up.helper) drawHelper();
  if (S.monkey) drawMonkey();
}
function drawHelper() {
  const { x, y } = helperPos(), th = S.helperThrow, ready = S.helperAt <= 0, hop = th ? Math.sin(th / 0.45 * Math.PI) * 10 : Math.sin(time * 3) * 1.5;
  g.save(); g.beginPath(); g.rect(x - 60, y - 130, 130, 130); g.clip(); g.translate(x, y - hop);
  g.strokeStyle = '#d99e6a'; g.lineWidth = 8; g.lineCap = 'round';
  g.beginPath(); g.moveTo(14, -18); if (th) g.lineTo(24, -46); else g.lineTo(23, -6); g.stroke();
  rr(-19, -28, 38, 44, 13, '#f78c2a'); rr(-11, -22, 22, 40, 5, '#fff4e0');
  circ(0, -46, 20, '#d99e6a'); g.fillStyle = '#2b1a12'; g.beginPath(); g.arc(0, -49, 20, Math.PI, 0); g.fill();
  circ(-7, -44, 2.6, '#2b1a12'); circ(7, -44, 2.6, '#2b1a12');
  g.strokeStyle = '#2b1a12'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, -40, 7, 0.15, Math.PI - 0.15); g.stroke();
  g.restore();
  // Free but nothing to serve: the helper asks for a poured cup. Otherwise a bar shows the wait.
  const wants = ready && S.list.find(p => p.need > 0 && onScreen(p));
  if (wants && !th) { rr(x + 12, y - 104, 38, 38, 12, '#fff', '#d8c7b5', 3); glass(x + 31, y - 74, 18, 23, 0.85, wants.f); }
  else if (!ready) { const q = clamp(1 - S.helperAt / helperGap(), 0, 1); rr(x - 18, y - 80, 36, 6, 3, 'rgba(60,30,14,.45)'); if (q > 0.1) rr(x - 18, y - 80, 36 * q, 6, 3, '#ffd166'); }
}
function drawMonkey() {
  const { x, y } = monkeyPos(), m = S.monkey, r = m.out ? 0 : clamp((m.t - 0.8) / 1.6, 0, 1);
  g.strokeStyle = '#7b4a2a'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 10, y + 6); g.lineTo(x - 22 - r * 34, y + 6 + r * 22); g.stroke();
  g.beginPath(); g.arc(x + 26, y - 4, 15, 0, Math.PI * 1.3); g.lineWidth = 6; g.stroke();
  rr(x - 19, y - 8, 38, 34, 15, '#7b4a2a');
  circ(x - 21, y - 24, 9, '#7b4a2a'); circ(x + 21, y - 24, 9, '#7b4a2a'); circ(x - 21, y - 24, 5, '#e8b88a'); circ(x + 21, y - 24, 5, '#e8b88a');
  circ(x, y - 26, 21, '#7b4a2a'); g.fillStyle = '#e8b88a'; g.beginPath(); g.ellipse(x, y - 21, 15, 14, 0, 0, TAU); g.fill();
  circ(x - 6, y - 26, 3, '#222'); circ(x + 6, y - 26, 3, '#222'); g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.arc(x, y - 18, 6, 0.1, Math.PI - 0.1); g.stroke();
  if (m.cup) glass(x - 26, y + 10, 22, 28, m.cup.fill, m.cup.f);
  if (!m.out) hand(x + 4, y + 8, time);
}
function hand(x, y, t) {
  const d = Math.abs(Math.sin(t * 4)) * 10;
  g.save(); g.translate(x, y + d); g.rotate(-0.3);
  for (const [o, c] of [[3, '#4a2512'], [0, '#fff']]) { rr(-6 - o, -2 - o, 12 + o * 2, 34 + o * 2, 6 + o, c); rr(-12 - o, 20 - o, 32 + o * 2, 26 + o * 2, 11 + o, c); }
  g.restore();
}
function drawHud() {
  // The top-left corner stays empty: Poki places its own button there on phones.
  const total = save.coins + S.earned - S.banked;
  rr(W / 2 - 62, 12, 124, 34, 17, 'rgba(60,30,14,.75)'); coin(W / 2 - 42, 29, 12); txt(String(total), W / 2 + 12, 30, 19, '#fff', null);
  for (let i = 0; i < MAX_HEARTS; i++) heart(W / 2 - 26 + i * 26, 62, 10, i < S.hearts ? '#ef476f' : 'rgba(60,30,14,.4)');
  if (mode === 'play') {
    button(W - 50, 10, 40, 40, '', pause, { col: 'rgba(60,30,14,.75)', flat: true });
    g.fillStyle = '#fff'; g.fillRect(W - 37, 21, 5, 18); g.fillRect(W - 28, 21, 5, 18);
    const done = S.list.filter(p => p.need < 1 || p.missed).length / S.list.length;
    rr(W / 2 - 62, 78, 124, 8, 4, 'rgba(60,30,14,.45)'); if (done > 0.04) rr(W / 2 - 62, 78, 124 * done, 8, 4, '#ffd166');
    if (S.combo > 1) txt('x' + S.combo, W - 32, 72, 22, '#ffd166');
  }
}
const stationName = () => STATIONS[(save.level - (mode === 'shop' ? 2 : 1)) % STATIONS.length];
function drawTutorial() {
  if (!(S.tut || S.wait) || mode !== 'play') return;
  const bx = L.cx, p = S.list[0];
  if (S.tray.length) { hand(px(p) + 6, L.winY + 18, time); txt('TAP', px(p) + 2, L.T + 176, 24); }
  else if (hold) txt(S.pour && S.pour.fill > 0.72 ? 'LET GO!' : 'HOLD...', L.cx - Math.min(130, W / 2 - 62), L.cupY - 50, 24, S.pour && S.pour.fill > 0.72 ? '#8dff9f' : '#fff');
  else if (!S.fly.length) { hand(bx + 24, L.ketY - 14, time); txt('HOLD', bx - Math.min(130, W / 2 - 50), L.ketY, 26); }
}

// ---------- Panels ----------
function button(x, y, w, h, label, fn, o = {}) {
  buttons.push({ x, y, w, h, fn, primary: o.primary });
  if (!o.flat) rr(x, y + 5, w, h, 16, 'rgba(0,0,0,.3)');
  rr(x, y, w, h, o.flat ? 12 : 16, o.col || '#f78c2a');
  if (o.video) { rr(x + 16, y + h / 2 - 11, 24, 22, 5, '#fff'); g.fillStyle = o.col; g.beginPath(); g.moveTo(x + 24, y + h / 2 - 6); g.lineTo(x + 34, y + h / 2); g.lineTo(x + 24, y + h / 2 + 6); g.fill(); }
  if (label) txt(label, x + w / 2 + (o.video ? 14 : 0), y + h / 2 + 1, o.size || 22, '#fff', null);
}
function panel(h) {
  g.fillStyle = 'rgba(40,18,8,.55)'; g.fillRect(0, 0, W, H);
  const w = 348, x = W / 2 - w / 2, y = Math.max(96, H / 2 - h / 2 + 20); rr(x, y + 7, w, h, 26, 'rgba(0,0,0,.3)'); rr(x, y, w, h, 26, '#fff4e0', '#a8683a', 6); return { x, y, w };
}
// The same upgrade list is on the win, lose and pause screens.
function upgradeRows(x, y, w) {
  UPGRADES.forEach((u, i) => {
    const ry = y + i * 58, lv = save.up[u.id], maxed = lv >= u.max, can = !maxed && save.coins >= costOf(u);
    rr(x + 14, ry, w - 28, 52, 14, '#ffe3b8'); upgradeIcon(u.id, x + 42, ry + 26);
    txt(u.name, x + 74, ry + 18, 17, '#5a3018', null, 'left');
    for (let j = 0; j < u.max; j++) circ(x + 79 + j * 13, ry + 37, 4.5, j < lv ? '#f78c2a' : '#dbbf94');
    button(x + w - 106, ry + 7, 84, 38, '', () => buy(u), { col: can ? '#2c8fb8' : '#c3b49f', flat: true });
    if (maxed) txt('MAX', x + w - 64, ry + 27, 17, '#fff', null); else { coin(x + w - 90, ry + 26, 9); txt(String(costOf(u)), x + w - 55, ry + 27, 17, '#fff', null); }
  });
}
function drawShop() {
  const { x, y, w } = panel(572);
  for (let i = 0; i < 3; i++) star(W / 2 + (i - 1) * 58, y + (i === 1 ? 32 : 40), i === 1 ? 25 : 21, i < S.hearts ? '#ffc52e' : '#dccbb2');
  coin(W / 2 - 44, y + 88, 13); txt('+' + S.earned * (S.doubled ? 2 : 1), W / 2 + 12, y + 89, 26, '#5a3018', null);
  upgradeRows(x, y + 114, w);
  button(x + 20, y + 412, w - 40, 64, 'NEXT TRAIN', nextTrain, { primary: true, size: 26 });
  if (!S.doubled && S.earned > 0) button(x + 40, y + 494, w - 80, 52, 'Watch ad: 2x coins', doubleCoins, { col: '#7b5cd6', video: true, size: 18 });
}
function upgradeIcon(id, x, y) {
  if (id === 'kettle') kettle(x + 3, y + 3, 0.7, '#d9483b');
  if (id === 'tray') { rr(x - 20, y + 9, 40, 6, 3, '#9aa3ad'); glass(x - 9, y + 9, 15, 19, 0.8, 0); glass(x + 9, y + 9, 15, 19, 0.8, 0); }
  if (id === 'tips') { coin(x - 6, y + 5, 11); coin(x + 7, y - 5, 11); }
  if (id === 'signal') { rr(x - 9, y - 20, 18, 34, 7, '#3b3b45'); circ(x, y - 11, 5, '#ef476f'); circ(x, y + 4, 5, '#06d6a0'); g.fillStyle = '#3b3b45'; g.fillRect(x - 2, y + 14, 4, 8); }
  if (id === 'helper') { circ(x, y, 15, '#d99e6a'); g.fillStyle = '#2b1a12'; g.beginPath(); g.arc(x, y - 2, 15, Math.PI, 0); g.fill(); circ(x - 5, y + 3, 2, '#222'); circ(x + 5, y + 3, 2, '#222'); g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.arc(x, y + 6, 4, 0, Math.PI); g.stroke(); }
}
function drawFail() {
  const { x, y, w } = panel(S.revived ? 500 : 572);
  txt('Train missed!', W / 2, y + 42, 30, '#d9483b', null);
  txt(`${S.served} of ${S.list.length} served`, W / 2 - 50, y + 84, 18, '#5a3018', null);
  coin(W / 2 + 48, y + 83, 11); txt('+' + S.earned, W / 2 + 66, y + 84, 20, '#5a3018', null, 'left');
  upgradeRows(x, y + 114, w);
  button(x + 20, y + 412, w - 40, 64, 'TRY AGAIN', startTrain, { primary: true, size: 26 });
  if (!S.revived) button(x + 40, y + 494, w - 80, 52, 'Watch ad: 2 hearts', revive, { col: '#7b5cd6', video: true, size: 18 });
}
function drawPause() {
  const { x, y, w } = panel(536);
  txt(stationName(), W / 2, y + 40, 28, '#5a3018', null);
  upgradeRows(x, y + 78, w);
  button(x + 20, y + 376, w - 40, 64, 'PLAY', resume, { primary: true, size: 26 });
  button(x + 40, y + 458, w - 80, 52, save.muted ? 'Sound: off' : 'Sound: on', toggleMute, { col: '#2c8fb8', size: 19 });
}

function draw() {
  buttons = [];
  const th = SKIES[Math.floor((save.level - (mode === 'shop' ? 2 : 1)) / 2) % SKIES.length];
  g.save(); if (shake > 0) g.translate(rnd(-1, 1) * shake * 22, rnd(-1, 1) * shake * 22);
  drawSky(th); drawTrain(th); drawCounter();
  for (const f of S.fly) {
    const e = f.t, tx = px(f.p), x = f.x + (tx - f.x) * e, y = f.y + (L.winY + 30 - f.y) * e - Math.sin(e * Math.PI) * 70;
    g.save(); g.translate(x, y); g.rotate(e * TAU); glass(0, 14, 28, 34, f.c.fill, f.c.f); g.restore();
  }
  g.restore();
  drawHud(); drawTutorial();
  if (mode === 'shop') drawShop(); else if (mode === 'fail') drawFail(); else if (mode === 'pause') drawPause();
  for (const p of parts) circ(p.x, p.y, p.r, p.col);
  for (const f of floats) { g.globalAlpha = clamp(2 - f.t * 2, 0, 1); txt(f.text, clamp(f.x, 50, W - 50), f.y, f.size, f.col); g.globalAlpha = 1; }
}

// ---------- Input ----------
let pourPointer = null;
cv.addEventListener('pointerdown', e => {
  e.preventDefault(); window.focus(); Sound.unlock();   // focus: the game runs in an iframe on Poki
  if (busy || settling()) return;
  const x = e.clientX / SC, y = e.clientY / SC;
  const b = buttons.filter(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h).pop();
  if (b) return void b.fn();
  if (mode !== 'play') return;
  if (S.monkey && !S.monkey.out) {
    const m = monkeyPos();
    if (Math.hypot(x - m.x, y - m.y) < 46) { S.monkey.out = 0.01; S.earned += 5; Sound.monkey(); say('+5', m.x, m.y - 50, '#fff', 22); return; }
  }
  if (y < L.rail) {
    const near = S.list.filter(p => p.need > 0 && Math.abs(px(p) - x) < 48).sort((a, b) => Math.abs(px(a) - x) - Math.abs(px(b) - x))[0];
    if (near && y > L.T - 40) { begin(); serve(near); }
    return;
  }
  if (Math.abs(y - (L.trayY - 18)) < 32) {   // tapping a cup on the tray serves whoever is leaving first
    const c = S.tray.find(c => Math.abs(c.x - x) < 23);
    if (c) { serveNext(c.f); return; }
  }
  if (y > L.trayY + 10) {
    const k = activeFlavours(), bw = Math.min(150, (W - 24) / k);
    pourPointer = e.pointerId;
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    startPour(clamp(Math.floor((x - L.cx) / bw + k / 2), 0, k - 1));
  }
});
const up = e => { if (e.pointerId === pourPointer) { pourPointer = null; endPour(); } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('contextmenu', e => e.preventDefault());
const KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, KeyA: 0, KeyS: 1, KeyD: 2 };
addEventListener('keydown', e => {
  if (['ArrowDown', 'ArrowUp', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat || busy || settling()) return;
  Sound.unlock();
  if (e.code === 'KeyM') return toggleMute();
  if (e.code === 'Escape' || e.code === 'KeyP') return void (mode === 'pause' ? resume() : pause());
  if (mode !== 'play') { if (e.code === 'Space' || e.code === 'Enter') { const b = buttons.find(b => b.primary); if (b) b.fn(); } return; }
  if (e.code in KEYS && KEYS[e.code] < activeFlavours()) startPour(KEYS[e.code]);
  if (e.code === 'Space') serveNext();
});
addEventListener('keyup', e => { if (hold && KEYS[e.code] === hold.f) endPour(); });
addEventListener('wheel', e => e.preventDefault(), { passive: false });
// Losing focus only pauses a game in progress, so new players never land on the pause menu.
const autoPause = () => { if (Sdk.playing) pause(); };
addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });

// ---------- Boot ----------
let prev = 0;
function frame(t) {
  requestAnimationFrame(frame);              // booked first, so one bad frame cannot freeze the game
  if (seenW !== innerWidth || seenH !== innerHeight) resize();   // Poki can open the game at 0x0 and grow it without a resize event
  const dt = Math.min(0.05, (t - prev) / 1000 || 0); prev = t; update(dt); draw();
}
resize(); Sound.setMuted(save.muted); newTrain();
// Show the game at once; the SDK finishes starting in the background.
requestAnimationFrame(frame);
Sdk.init().then(Sdk.loaded);
