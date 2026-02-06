// Cartoon Tower Defense — single-file engine (canvas + DOM UI)

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// DOM
const hpFill = document.getElementById('hpFill');
const hpText = document.getElementById('hpText');
const waveText = document.getElementById('waveText');
const moneyText = document.getElementById('moneyText');
const startWaveBtn = document.getElementById('startWaveBtn');

const helpBtn = document.getElementById('helpBtn');
const settingsBtn = document.getElementById('settingsBtn');

const overlay = document.getElementById('overlay');
const closeOverlayBtn = document.getElementById('closeOverlayBtn');
const overlayMuteBtn = document.getElementById('overlayMuteBtn');
const restartBtn = document.getElementById('restartBtn');
const newGameBtn = document.getElementById('newGameBtn');
const qualitySelect = document.getElementById('qualitySelect');

const helpOverlay = document.getElementById('helpOverlay');
const closeHelpBtn = document.getElementById('closeHelpBtn');

const startOverlay = document.getElementById('startOverlay');
const startOverlayCloseBtn = document.getElementById('startOverlayCloseBtn');
const mapCarouselEl = document.getElementById('mapCarousel');
const carouselDotsEl = document.getElementById('carouselDots');
const carouselPrevBtn = document.getElementById('carouselPrev');
const carouselNextBtn = document.getElementById('carouselNext');
const difficultyDescEl = document.getElementById('difficultyDesc');
const playBtn = document.getElementById('playBtn');
const resumeBtn = document.getElementById('resumeBtn');

const toastEl = document.getElementById('toast');

const hotbarEl = document.getElementById('hotbar');
const mapNameEl = document.getElementById('mapName');

const sidepanelEl = document.getElementById('sidepanel');
const selectionEmpty = document.getElementById('selectionEmpty');
const selectionEl = document.getElementById('selection');
const selIconEl = document.getElementById('selIcon');
const selNameEl = document.getElementById('selName');
const selTypeEl = document.getElementById('selType');
const selLevelEl = document.getElementById('selLevel');
const selDmgEl = document.getElementById('selDmg');
const selSpdEl = document.getElementById('selSpd');
const selRngEl = document.getElementById('selRng');
const selXpEl = document.getElementById('selXp');
const selXpFillEl = document.getElementById('selXpFill');
const selXpNextEl = document.getElementById('selXpNext');
const upgradeListEl = document.getElementById('upgradeList');
const sellBtn = document.getElementById('sellBtn');

// ---------- Utilities ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function polylineLength(points) {
  let L = 0;
  for (let i = 1; i < points.length; i++) {
    L += dist(points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
  }
  return L;
}

function pointOnPolyline(points, t01) {
  // t01: 0..1
  const total = polylineLength(points);
  let d = t01 * total;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = dist(a.x, a.y, b.x, b.y);
    if (d <= seg) {
      const t = seg === 0 ? 0 : d / seg;
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), segIndex: i - 1 };
    }
    d -= seg;
  }
  return { x: points.at(-1).x, y: points.at(-1).y, segIndex: points.length - 2 };
}

function distancePointToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return dist(px, py, ax, ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return dist(px, py, bx, by);
  const t = c1 / c2;
  return dist(px, py, ax + t * vx, ay + t * vy);
}

function distanceToPath(px, py, points) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    best = Math.min(best, distancePointToSegment(px, py, a.x, a.y, b.x, b.y));
  }
  return best;
}

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove('show'), 1500);
}

// ---------- Sound (tiny synth) ----------
let audioCtx = null;
let muted = false;
function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}
function blip(type = 'square', freq = 440, dur = 0.08, gain = 0.05) {
  if (muted) return;
  ensureAudio();
  const t0 = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + dur);
}

function setMuted(v) {
  muted = v;
  if (overlayMuteBtn) overlayMuteBtn.textContent = muted ? '🔇' : '🔊';
}

// ---------- Game data ----------
const MAPS = [
  {
    id: 'meadow',
    name: 'Meadow Loop',
    bg: { grass: '#2a7a3f', grass2: '#2f8b46', dirt: '#b0815a' },
    pathWidth: 50,
    path: [
      { x: 60, y: 120 },
      { x: 320, y: 120 },
      { x: 420, y: 220 },
      { x: 250, y: 300 },
      { x: 140, y: 420 },
      { x: 360, y: 540 },
      { x: 680, y: 520 },
      { x: 920, y: 380 },
      { x: 1100, y: 420 },
    ],
    deco: (g) => {
      // little flowers
      for (let i = 0; i < 18; i++) {
        const x = rand(30, canvas.width - 30);
        const y = rand(80, canvas.height - 30);
        g.push({ kind: 'flower', x, y, s: rand(0.8, 1.4), c: pick(['#ffd36a', '#ff5a7a', '#7cf6c7', '#9dc3ff']) });
      }
    },
  },
  {
    id: 'beach',
    name: 'Sandy S-Curve',
    bg: { grass: '#3a8a5b', grass2: '#2f7b51', dirt: '#d7b07f' },
    pathWidth: 52,
    path: [
      { x: 60, y: 640 },
      { x: 240, y: 560 },
      { x: 420, y: 640 },
      { x: 620, y: 540 },
      { x: 820, y: 610 },
      { x: 980, y: 460 },
      { x: 1140, y: 360 },
    ],
    deco: (g) => {
      for (let i = 0; i < 10; i++) g.push({ kind: 'shell', x: rand(70, 1120), y: rand(110, 690), s: rand(0.9, 1.3) });
      for (let i = 0; i < 6; i++) g.push({ kind: 'palm', x: rand(90, 1120), y: rand(120, 660), s: rand(0.9, 1.25) });
    },
  },
  {
    id: 'candy',
    name: 'Candy Zigzag',
    bg: { grass: '#357c79', grass2: '#2c6a67', dirt: '#c87bc8' },
    pathWidth: 54,
    path: [
      { x: 60, y: 120 },
      { x: 260, y: 200 },
      { x: 120, y: 320 },
      { x: 320, y: 420 },
      { x: 220, y: 560 },
      { x: 520, y: 620 },
      { x: 760, y: 520 },
      { x: 620, y: 360 },
      { x: 900, y: 260 },
      { x: 1140, y: 340 },
    ],
    deco: (g) => {
      for (let i = 0; i < 16; i++) g.push({ kind: 'candy', x: rand(80, 1120), y: rand(110, 690), s: rand(0.8, 1.35), c: pick(['#ffd36a', '#ff5a7a', '#9dc3ff']) });
    },
  },
];

const DIFFICULTIES = {
  easy: { id: 'easy', name: 'Easy', enemyHpMult: 0.85, moneyMult: 1.15, startCash: 450, desc: 'More cash, weaker enemies.' },
  medium: { id: 'medium', name: 'Medium', enemyHpMult: 1.0, moneyMult: 1.0, startCash: 350, desc: 'Balanced.' },
  hard: { id: 'hard', name: 'Hard', enemyHpMult: 1.25, moneyMult: 0.85, startCash: 280, desc: 'Tougher enemies, less income.' },
};

let difficultyId = 'medium';

function getDifficulty() {
  return DIFFICULTIES[difficultyId] || DIFFICULTIES.medium;
}

const TROOPS = {
  // --- Starters ---
  dart: {
    id: 'dart',
    name: 'Dart Dude',
    cost: 120,
    icon: '🎯',
    role: 'Single-target',
    base: { dmg: 10, fireRate: 1.2, range: 140, projSpeed: 520, pierce: 1 },
    color: '#7cf6c7',
    upgrades: [
      { id: 'sharp', name: 'Sharp Tips', xp: 12, cost: 90, desc: '+30% damage', apply: (t) => (t.mods.dmg *= 1.3) },
      { id: 'quick', name: 'Quick Hands', xp: 22, cost: 120, desc: '+25% attack speed', apply: (t) => (t.mods.fireRate *= 1.25) },
      { id: 'long', name: 'Long Throw', xp: 36, cost: 150, desc: '+20% range', apply: (t) => (t.mods.range *= 1.2) },
    ],
  },
  bomb: {
    id: 'bomb',
    name: 'Boom Buddy',
    cost: 170,
    icon: '💣',
    role: 'AOE splash',
    base: { dmg: 18, fireRate: 0.75, range: 135, projSpeed: 430, splash: 62, pierce: 1 },
    color: '#ffd36a',
    upgrades: [
      { id: 'bigger', name: 'Bigger Boom', xp: 14, cost: 120, desc: '+35% splash radius', apply: (t) => (t.mods.splash *= 1.35) },
      { id: 'blast', name: 'Blast Power', xp: 26, cost: 170, desc: '+35% damage', apply: (t) => (t.mods.dmg *= 1.35) },
      { id: 'fuse', name: 'Short Fuse', xp: 40, cost: 200, desc: '+20% attack speed', apply: (t) => (t.mods.fireRate *= 1.2) },
    ],
  },
  frost: {
    id: 'frost',
    name: 'Frost Mage',
    cost: 160,
    icon: '❄️',
    role: 'Slow + chip',
    base: { dmg: 7, fireRate: 1.0, range: 155, projSpeed: 480, slow: 0.25, slowDur: 1.3, pierce: 1 },
    color: '#9dc3ff',
    upgrades: [
      { id: 'chill', name: 'Deep Chill', xp: 12, cost: 110, desc: '+40% slow strength', apply: (t) => (t.mods.slow *= 1.4) },
      { id: 'focus', name: 'Focus Crystal', xp: 24, cost: 150, desc: '+15% range +15% damage', apply: (t) => { t.mods.range *= 1.15; t.mods.dmg *= 1.15; } },
      { id: 'storm', name: 'Icy Storm', xp: 42, cost: 210, desc: '+25% attack speed', apply: (t) => (t.mods.fireRate *= 1.25) },
    ],
  },

  // --- New 10-pack ---
  sniper: {
    id: 'sniper',
    name: 'Sniper Scout',
    cost: 210,
    icon: '🎯',
    role: 'Long-range',
    base: { dmg: 42, fireRate: 0.45, range: 320, projSpeed: 780, pierce: 1 },
    color: '#a6ff8a',
    upgrades: [
      { id: 'scope', name: 'Scope', xp: 14, cost: 140, desc: '+25% range', apply: (t) => (t.mods.range *= 1.25) },
      { id: 'caliber', name: 'High Caliber', xp: 28, cost: 190, desc: '+35% damage', apply: (t) => (t.mods.dmg *= 1.35) },
      { id: 'bolt', name: 'Fast Bolt', xp: 46, cost: 240, desc: '+25% attack speed', apply: (t) => (t.mods.fireRate *= 1.25) },
    ],
  },
  gunner: {
    id: 'gunner',
    name: 'Rapid Gunner',
    cost: 160,
    icon: '🔫',
    role: 'DPS',
    base: { dmg: 5, fireRate: 4.2, range: 135, projSpeed: 650, pierce: 1 },
    color: '#5ad2ff',
    upgrades: [
      { id: 'drum', name: 'Bigger Mag', xp: 12, cost: 120, desc: '+20% damage', apply: (t) => (t.mods.dmg *= 1.2) },
      { id: 'aim', name: 'Aim Training', xp: 26, cost: 170, desc: '+18% range', apply: (t) => (t.mods.range *= 1.18) },
      { id: 'over', name: 'Overclock', xp: 44, cost: 230, desc: '+30% attack speed', apply: (t) => (t.mods.fireRate *= 1.3) },
    ],
  },
  poison: {
    id: 'poison',
    name: 'Poison Rogue',
    cost: 180,
    icon: '☠️',
    role: 'Damage over time',
    base: { dmg: 6, fireRate: 1.6, range: 150, projSpeed: 560, pierce: 1, dotDps: 8, dotDur: 2.6 },
    color: '#7dff6a',
    upgrades: [
      { id: 'toxin', name: 'Stronger Toxin', xp: 12, cost: 130, desc: '+50% poison DPS', apply: (t) => (t.mods.dotDps *= 1.5) },
      { id: 'linger', name: 'Linger', xp: 26, cost: 170, desc: '+40% poison duration', apply: (t) => (t.mods.dotDur *= 1.4) },
      { id: 'sting', name: 'Sting', xp: 44, cost: 220, desc: '+25% attack speed', apply: (t) => (t.mods.fireRate *= 1.25) },
    ],
  },
  lightning: {
    id: 'lightning',
    name: 'Spark Wizard',
    cost: 220,
    icon: '⚡',
    role: 'Chain damage',
    base: { dmg: 14, fireRate: 1.0, range: 155, projSpeed: 600, pierce: 1, chain: 3, chainRange: 90, chainFalloff: 0.7 },
    color: '#ffd36a',
    upgrades: [
      { id: 'arc', name: 'Extra Arc', xp: 14, cost: 150, desc: '+1 chain hit', apply: (t) => (t.mods.chain += 1) },
      { id: 'coil', name: 'Hot Coil', xp: 28, cost: 190, desc: '+25% damage', apply: (t) => (t.mods.dmg *= 1.25) },
      { id: 'zap', name: 'Zap Speed', xp: 46, cost: 240, desc: '+20% attack speed', apply: (t) => (t.mods.fireRate *= 1.2) },
    ],
  },
  boomerang: {
    id: 'boomerang',
    name: 'Boomer Bro',
    cost: 190,
    icon: '🪃',
    role: 'Pierce',
    base: { dmg: 9, fireRate: 1.2, range: 150, projSpeed: 560, pierce: 3 },
    color: '#ff9dc8',
    upgrades: [
      { id: 'sharp', name: 'Sharper Edge', xp: 12, cost: 140, desc: '+25% damage', apply: (t) => (t.mods.dmg *= 1.25) },
      { id: 'more', name: 'More Pierce', xp: 26, cost: 190, desc: '+2 pierce', apply: (t) => (t.mods.pierce += 2) },
      { id: 'spin', name: 'Faster Spin', xp: 44, cost: 230, desc: '+20% attack speed', apply: (t) => (t.mods.fireRate *= 1.2) },
    ],
  },
  healer: {
    id: 'healer',
    name: 'Banner Support',
    cost: 200,
    icon: '🎺',
    role: 'Buff aura',
    base: { dmg: 0, fireRate: 0, range: 0, projSpeed: 0, auraRange: 160, buffDmg: 0.12, buffFire: 0.10, buffRange: 0.06 },
    color: '#c7b6ff',
    upgrades: [
      { id: 'wide', name: 'Wider Aura', xp: 12, cost: 140, desc: '+20% aura range', apply: (t) => (t.mods.auraRange *= 1.2) },
      { id: 'rally', name: 'Rally', xp: 26, cost: 200, desc: '+6% dmg +6% speed buff', apply: (t) => { t.mods.buffDmg += 0.06; t.mods.buffFire += 0.06; } },
      { id: 'keen', name: 'Keen Eyes', xp: 44, cost: 240, desc: '+8% range buff', apply: (t) => (t.mods.buffRange += 0.08) },
    ],
  },
  bank: {
    id: 'bank',
    name: 'Bank Monkey',
    cost: 240,
    icon: '🏦',
    role: 'Generates money',
    base: { dmg: 0, fireRate: 0, range: 0, projSpeed: 0, income: 18, incomeInterval: 3.0 },
    color: '#ffe08a',
    upgrades: [
      { id: 'interest', name: 'Interest', xp: 10, cost: 160, desc: '+35% income', apply: (t) => (t.mods.income *= 1.35) },
      { id: 'faster', name: 'Faster Payout', xp: 22, cost: 210, desc: '-20% interval', apply: (t) => (t.mods.incomeInterval *= 0.8) },
      { id: 'vault', name: 'Vault', xp: 40, cost: 260, desc: '+45% income', apply: (t) => (t.mods.income *= 1.45) },
    ],
  },
};

// ---------- State ----------
let quality = 'high';
let running = true;
let placing = null; // troop id
let hover = { x: 0, y: 0, onCanvas: false };

let map = MAPS[0];
let deco = [];

let baseMaxHP = 100;
let baseHP = 100;
let money = 350;
let wave = 0;
let inWave = false;

let towers = [];
let enemies = [];
let projectiles = [];
let particles = [];

let selectedTowerId = null;
let nextId = 1;

// wave spawning
let wavePlan = { toSpawn: 0, spawned: 0, t: 0, gap: 0.48, kind: 'normal' };

// ---------- Entities ----------
function makeTower(typeId, x, y) {
  const def = TROOPS[typeId];
  const t = {
    id: nextId++,
    typeId,
    name: def.name,
    x, y,
    r: 16,
    level: 1,
    xp: 0,
    spent: def.cost,
    cooldown: 0,
    upgradesBought: new Set(),
    // passive timers
    bankT: 0,
    mods: {
      dmg: def.base.dmg,
      fireRate: def.base.fireRate,
      range: def.base.range,
      projSpeed: def.base.projSpeed,
      splash: def.base.splash ?? 0,
      slow: def.base.slow ?? 0,
      slowDur: def.base.slowDur ?? 0,
      pierce: def.base.pierce ?? 1,
      dotDps: def.base.dotDps ?? 0,
      dotDur: def.base.dotDur ?? 0,
      chain: def.base.chain ?? 0,
      chainRange: def.base.chainRange ?? 0,
      chainFalloff: def.base.chainFalloff ?? 0.7,
      auraRange: def.base.auraRange ?? 0,
      buffDmg: def.base.buffDmg ?? 0,
      buffFire: def.base.buffFire ?? 0,
      buffRange: def.base.buffRange ?? 0,
      income: def.base.income ?? 0,
      incomeInterval: def.base.incomeInterval ?? 0,
    },
    // computed each tick
    eff: { dmg: def.base.dmg, fireRate: def.base.fireRate, range: def.base.range },
  };
  return t;
}

function makeEnemy(kind, waveNum) {
  const diff = getDifficulty();

  // Tier system: new "enemy tiers" show up forever (every 25 waves)
  const tier = Math.floor((waveNum - 1) / 25);
  const tierHp = 1 + tier * 0.18;
  const tierSpd = 1 + tier * 0.03;

  // smoother early curve
  const baseHPv = (18 + waveNum * 6) * diff.enemyHpMult * tierHp;
  const speed = (86 + waveNum * 1.8) * tierSpd;
  const value = Math.max(1, Math.round((8 + Math.floor(waveNum * 0.55)) * diff.moneyMult * (1 + tier * 0.03)));

  let hp = baseHPv;
  let spd = speed;
  let radius = 14;
  let color = '#ff5a7a';
  let armor = 0;
  let regen = 0;
  let shield = 0;
  let flags = {};

  if (kind === 'fast') { spd *= 1.45; hp *= 0.72; color = '#ffd36a'; radius = 12; }
  if (kind === 'tank') { spd *= 0.78; hp *= 2.0; color = '#9dc3ff'; radius = 16; }
  if (kind === 'swarm') { spd *= 1.55; hp *= 0.45; color = '#ff9dc8'; radius = 10; }
  if (kind === 'armored') { spd *= 0.92; hp *= 1.3; armor = 0.28; color = '#aebbe6'; radius = 15; }
  if (kind === 'shield') { spd *= 1.05; hp *= 0.95; shield = hp * 0.7; color = '#5ad2ff'; radius = 14; }
  if (kind === 'regen') { spd *= 1.05; hp *= 1.05; regen = hp * 0.03; color = '#7dff6a'; radius = 14; }
  if (kind === 'ghost') { spd *= 1.2; hp *= 0.85; flags.immuneSlow = true; color = '#ffffffaa'; radius = 13; }
  if (kind === 'split') { spd *= 1.08; hp *= 1.1; flags.splitOnDeath = true; color = '#ff7ad1'; radius = 14; }
  if (kind === 'boss') { spd *= 0.85; hp *= 7.0; armor = 0.18; shield = hp * 0.6; regen = hp * 0.02; color = '#ff5a7a'; radius = 22; }

  // tier color tint
  if (tier >= 1 && kind !== 'boss') {
    const palette = ['#ff5a7a', '#ffd36a', '#7cf6c7', '#9dc3ff', '#c7b6ff'];
    color = palette[tier % palette.length];
  }

  return {
    id: nextId++,
    kind: tier >= 1 ? `t${tier}-${kind}` : kind,
    baseKind: kind,
    tier,
    t: 0,
    hp,
    maxHp: hp,
    shield,
    maxShield: shield,
    spd,
    baseSpd: spd,
    r: radius,
    value,
    armor,
    regen,
    flags,
    slowMult: 1,
    slowT: 0,
    dots: [],
    color,
  };
}

function spawnParticles(x, y, color, count = 10) {
  if (quality === 'low') count = Math.floor(count * 0.55);
  for (let i = 0; i < count; i++) {
    particles.push({
      x, y,
      vx: rand(-130, 130),
      vy: rand(-180, 60),
      life: rand(0.35, 0.75),
      t: 0,
      r: rand(2.5, 4.5),
      color,
    });
  }
}

function shoot(tower, enemy) {
  const def = TROOPS[tower.typeId];
  if ((tower.eff.fireRate ?? tower.mods.fireRate) <= 0) return;
  const effDmg = tower.eff?.dmg ?? tower.mods.dmg;
  projectiles.push({
    id: nextId++,
    typeId: tower.typeId,
    ownerTowerId: tower.id,
    x: tower.x,
    y: tower.y,
    vx: 0,
    vy: 0,
    speed: tower.mods.projSpeed,
    dmg: effDmg,
    splash: tower.mods.splash ?? 0,
    slow: tower.mods.slow ?? 0,
    slowDur: tower.mods.slowDur ?? 0,
    pierce: tower.mods.pierce ?? 1,
    dotDps: tower.mods.dotDps ?? 0,
    dotDur: tower.mods.dotDur ?? 0,
    chain: tower.mods.chain ?? 0,
    chainRange: tower.mods.chainRange ?? 0,
    chainFalloff: tower.mods.chainFalloff ?? 0.7,
    hitIds: new Set(),
    targetId: enemy.id,
    color: def.color,
    r: 4.5,
  });

  // set initial velocity
  const dx = enemy.x - tower.x;
  const dy = enemy.y - tower.y;
  const L = Math.hypot(dx, dy) || 1;
  const v = tower.mods.projSpeed || 1;
  const p = projectiles.at(-1);
  p.vx = (dx / L) * v;
  p.vy = (dy / L) * v;

  if (tower.typeId === 'bomb') blip('square', rand(120, 160), 0.06, 0.05);
  else if (tower.typeId === 'frost') blip('sine', rand(260, 320), 0.05, 0.04);
  else if (tower.typeId === 'lightning') blip('sine', rand(520, 620), 0.04, 0.04);
  else blip('triangle', rand(380, 460), 0.04, 0.035);
}

function awardKill(towerId, enemy) {
  const t = towers.find(tt => tt.id === towerId);
  if (!t) return;
  const gained = 1 + (enemy.kind === 'tank' ? 1 : 0);
  t.xp += gained;
  // level-up thresholds (per tower instance)
  const levelReq = [0, 10, 22, 38, 60, 90];
  const newLevel = Math.max(1, levelReq.reduce((acc, req, i) => t.xp >= req ? i + 1 : acc, 1));
  if (newLevel !== t.level) {
    t.level = newLevel;
    spawnParticles(t.x, t.y, TROOPS[t.typeId].color, 16);
    toast(`${t.name} leveled up! (Lvl ${t.level})`);
    blip('sawtooth', 640, 0.07, 0.05);
  }
  if (t.id === selectedTowerId) syncSelectionUI();
}

// ---------- Map / reset ----------
function setMap(mapId) {
  map = MAPS.find(m => m.id === mapId) ?? MAPS[0];
  mapNameEl.textContent = `Map: ${map.name}`;

  // reset state
  deco = [];
  map.deco?.(deco);
  baseHP = baseMaxHP;
  money = getDifficulty().startCash;
  wave = 0;
  inWave = false;
  towers = [];
  enemies = [];
  projectiles = [];
  particles = [];
  selectedTowerId = null;
  placing = null;
  syncHotbar();
  syncHUD();
  syncSelectionUI();
  toast(`Loaded ${map.name}`);
}

// ---------- UI builders ----------
function troopCard(def) {
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.troop = def.id;
  const dmgTxt = def.base.dmg ? `DMG ${Math.round(def.base.dmg)}` : (def.base.income ? `+$${Math.round(def.base.income)}/${def.base.incomeInterval}s` : 'Support');
  const rngTxt = def.base.range ? `RNG ${Math.round(def.base.range)}` : (def.base.auraRange ? `AURA ${Math.round(def.base.auraRange)}` : '');
  el.innerHTML = `
    <div class="tag">$${def.cost}</div>
    <div class="cardTop">
      <div class="icon">${def.icon}</div>
      <div>
        <div class="cardName">${def.name}</div>
        <div class="cardMeta">${dmgTxt}${rngTxt ? ` • ${rngTxt}` : ''}</div>
      </div>
    </div>
  `;
  el.addEventListener('click', () => {
    placing = def.id;
    // highlight
    for (const c of hotbarEl.querySelectorAll('.card')) c.classList.toggle('selected', c === el);
    toast(`Placing: ${def.name} — click on grass`);
  });
  return el;
}

function syncHotbar() {
  hotbarEl.innerHTML = '';
  Object.values(TROOPS).forEach(def => hotbarEl.appendChild(troopCard(def)));
}

// ---------- Start overlay (map + difficulty) ----------
let startSelectedMapId = MAPS[0].id;
let startOverlayAllowClose = false;
let startOverlayHasResume = false;
const mapThumbs = new Map();

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function renderMapThumbnail(mapObj) {
  const off = document.createElement('canvas');
  off.width = 1200;
  off.height = 720;
  const g = off.getContext('2d');
  const rng = mulberry32(hashSeed(mapObj.id + ':thumb'));

  const randR = (a, b) => a + rng() * (b - a);
  const pickR = (arr) => arr[(rng() * arr.length) | 0];

  // deterministic deco (matches the map's flavor)
  const localDeco = [];
  if (mapObj.id === 'meadow') {
    for (let i = 0; i < 18; i++) {
      localDeco.push({ kind: 'flower', x: randR(30, off.width - 30), y: randR(80, off.height - 30), s: randR(0.8, 1.4), c: pickR(['#ffd36a', '#ff5a7a', '#7cf6c7', '#9dc3ff']) });
    }
  }
  if (mapObj.id === 'beach') {
    for (let i = 0; i < 10; i++) localDeco.push({ kind: 'shell', x: randR(70, 1120), y: randR(110, 690), s: randR(0.9, 1.3) });
    for (let i = 0; i < 6; i++) localDeco.push({ kind: 'palm', x: randR(90, 1120), y: randR(120, 660), s: randR(0.9, 1.25) });
  }
  if (mapObj.id === 'candy') {
    for (let i = 0; i < 16; i++) localDeco.push({ kind: 'candy', x: randR(80, 1120), y: randR(110, 690), s: randR(0.8, 1.35), c: pickR(['#ffd36a', '#ff5a7a', '#9dc3ff']) });
  }

  // background
  const bg = g.createLinearGradient(0, 0, 0, off.height);
  bg.addColorStop(0, mapObj.bg.grass2);
  bg.addColorStop(1, mapObj.bg.grass);
  g.fillStyle = bg;
  g.fillRect(0, 0, off.width, off.height);

  // subtle blobs
  for (let i = 0; i < 10; i++) {
    g.globalAlpha = 0.07;
    g.fillStyle = i % 2 ? '#000' : '#fff';
    g.beginPath();
    g.ellipse(randR(0, off.width), randR(0, off.height), randR(30, 90), randR(20, 70), randR(0, Math.PI), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // deco
  for (const d of localDeco) {
    g.save();
    g.translate(d.x, d.y);
    g.scale(d.s, d.s);
    if (d.kind === 'flower') {
      g.globalAlpha = 0.9;
      g.fillStyle = d.c;
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.ellipse(Math.cos(i * 1.25) * 6, Math.sin(i * 1.25) * 6, 4.5, 7, i * 0.4, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#fff7';
      g.beginPath();
      g.arc(0, 0, 3.2, 0, Math.PI * 2);
      g.fill();
    }
    if (d.kind === 'shell') {
      g.fillStyle = '#fff6';
      g.strokeStyle = '#0004';
      g.lineWidth = 2;
      roundRectPath(g, -10, -6, 20, 12, 8);
      g.fill();
      g.stroke();
    }
    if (d.kind === 'palm') {
      g.fillStyle = '#7a4b2e';
      roundRectPath(g, -4, -18, 8, 36, 4);
      g.fill();
      g.fillStyle = '#3ddc7a';
      for (let i = 0; i < 5; i++) {
        g.beginPath();
        g.ellipse(0, -16, 18, 6, (-0.7 + i * 0.35), 0, Math.PI * 2);
        g.fill();
      }
    }
    if (d.kind === 'candy') {
      g.fillStyle = d.c;
      g.strokeStyle = '#0003';
      g.lineWidth = 2;
      roundRectPath(g, -10, -10, 20, 20, 8);
      g.fill();
      g.stroke();
      g.fillStyle = '#fff7';
      g.beginPath();
      g.arc(4, -4, 3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  // path
  const w = mapObj.pathWidth;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  g.strokeStyle = 'rgba(0,0,0,.25)';
  g.lineWidth = w + 14;
  g.beginPath();
  g.moveTo(mapObj.path[0].x, mapObj.path[0].y);
  for (let i = 1; i < mapObj.path.length; i++) g.lineTo(mapObj.path[i].x, mapObj.path[i].y);
  g.stroke();

  g.strokeStyle = mapObj.bg.dirt;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(mapObj.path[0].x, mapObj.path[0].y);
  for (let i = 1; i < mapObj.path.length; i++) g.lineTo(mapObj.path[i].x, mapObj.path[i].y);
  g.stroke();

  g.strokeStyle = 'rgba(255,255,255,.12)';
  g.lineWidth = w - 10;
  g.beginPath();
  g.moveTo(mapObj.path[0].x, mapObj.path[0].y);
  for (let i = 1; i < mapObj.path.length; i++) g.lineTo(mapObj.path[i].x, mapObj.path[i].y);
  g.stroke();

  // crop/scale to a clean 16:9-ish preview
  const thumb = document.createElement('canvas');
  thumb.width = 640;
  thumb.height = 360;
  const tg = thumb.getContext('2d');
  tg.drawImage(off, 0, 0, thumb.width, thumb.height);
  return thumb.toDataURL('image/png');
}

function ensureThumbs() {
  for (const m of MAPS) {
    if (!mapThumbs.has(m.id)) mapThumbs.set(m.id, renderMapThumbnail(m));
  }
}

function setDifficultyUI(id) {
  difficultyId = id;
  const diff = getDifficulty();
  if (difficultyDescEl) {
    difficultyDescEl.textContent = `${diff.desc}  Enemy HP ×${diff.enemyHpMult.toFixed(2)} • Money ×${diff.moneyMult.toFixed(2)} • Start $${diff.startCash}`;
  }
  const btns = startOverlay.querySelectorAll('.diffBtn');
  for (const b of btns) b.classList.toggle('selected', b.dataset.diff === id);
}

function buildStartOverlay() {
  ensureThumbs();
  mapCarouselEl.innerHTML = '';
  carouselDotsEl.innerHTML = '';

  const slides = [];
  MAPS.forEach((m, idx) => {
    const slide = document.createElement('div');
    slide.className = 'slide' + (m.id === startSelectedMapId ? ' selected' : '');
    slide.dataset.mapId = m.id;
    slide.innerHTML = `
      <img class="slideImg" alt="${m.name}" src="${mapThumbs.get(m.id)}" />
      <div class="slideBody">
        <div class="slideTitle">${m.name}</div>
        <div class="slideMeta">Tap to select • Swipe to browse</div>
      </div>
    `;
    slide.addEventListener('click', () => selectMapById(m.id, true));
    mapCarouselEl.appendChild(slide);
    slides.push(slide);

    const dot = document.createElement('div');
    dot.className = 'dot' + (m.id === startSelectedMapId ? ' active' : '');
    dot.addEventListener('click', () => selectMapById(m.id, true));
    carouselDotsEl.appendChild(dot);
  });

  function updateFromScroll() {
    const rect = mapCarouselEl.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    let best = { id: startSelectedMapId, d: Infinity };
    for (const s of slides) {
      const r = s.getBoundingClientRect();
      const c = r.left + r.width / 2;
      const d = Math.abs(c - center);
      if (d < best.d) best = { id: s.dataset.mapId, d };
    }
    selectMapById(best.id, false);
  }

  mapCarouselEl.onscroll = () => {
    clearTimeout(mapCarouselEl._t);
    mapCarouselEl._t = setTimeout(updateFromScroll, 70);
  };

  function selectMapById(id, scrollIntoView) {
    startSelectedMapId = id;
    const slideEls = mapCarouselEl.querySelectorAll('.slide');
    slideEls.forEach(s => s.classList.toggle('selected', s.dataset.mapId === id));
    const dots = carouselDotsEl.querySelectorAll('.dot');
    dots.forEach((d, i) => d.classList.toggle('active', MAPS[i].id === id));

    if (scrollIntoView) {
      const target = Array.from(slideEls).find(s => s.dataset.mapId === id);
      target?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }

  // expose for buttons
  buildStartOverlay.selectMapById = selectMapById;

  // initial scroll
  requestAnimationFrame(() => selectMapById(startSelectedMapId, true));

  carouselPrevBtn.onclick = () => {
    const i = MAPS.findIndex(m => m.id === startSelectedMapId);
    const ni = (i - 1 + MAPS.length) % MAPS.length;
    selectMapById(MAPS[ni].id, true);
  };
  carouselNextBtn.onclick = () => {
    const i = MAPS.findIndex(m => m.id === startSelectedMapId);
    const ni = (i + 1) % MAPS.length;
    selectMapById(MAPS[ni].id, true);
  };

  // difficulty buttons
  startOverlay.querySelectorAll('.diffBtn').forEach(b => {
    b.onclick = () => setDifficultyUI(b.dataset.diff);
  });
  setDifficultyUI(difficultyId);
}

function showStartOverlay({ allowClose = false, showResume = false } = {}) {
  startOverlayAllowClose = allowClose;
  startOverlayHasResume = showResume;
  buildStartOverlay();

  resumeBtn?.classList.toggle('hidden', !startOverlayHasResume);
  startOverlayCloseBtn?.classList.toggle('hidden', !startOverlayAllowClose);

  startOverlay.classList.remove('hidden');
  running = false;
}

function hideStartOverlay() {
  startOverlay.classList.add('hidden');
  running = true;
}

startOverlayCloseBtn?.addEventListener('click', () => {
  if (!startOverlayAllowClose) return;
  hideStartOverlay();
});

playBtn?.addEventListener('click', () => {
  clearSave();
  setMap(startSelectedMapId);
  markDirty();
  saveNow();
  hideStartOverlay();
  toast(`Good luck! (${getDifficulty().name})`);
});

resumeBtn?.addEventListener('click', () => {
  hideStartOverlay();
});

function syncMapButtons() {
  // Map selection moved to the start overlay.
}

function syncHUD() {
  const hpPct = clamp(baseHP / baseMaxHP, 0, 1);
  hpFill.style.width = `${hpPct * 100}%`;
  hpText.textContent = `${Math.max(0, Math.ceil(baseHP))}/${baseMaxHP}`;
  waveText.textContent = String(wave);
  moneyText.textContent = String(money);
  startWaveBtn.disabled = inWave;
}

function setSelectedTower(id) {
  selectedTowerId = id;
  syncSelectionUI();
}

function syncSelectionUI() {
  const t = towers.find(tt => tt.id === selectedTowerId);
  if (!t) {
    if (sidepanelEl) sidepanelEl.classList.add('hidden');
    selectionEmpty.classList.remove('hidden');
    selectionEl.classList.add('hidden');
    upgradeListEl.innerHTML = '';
    return;
  }
  if (sidepanelEl) sidepanelEl.classList.remove('hidden');
  const def = TROOPS[t.typeId];
  selectionEmpty.classList.add('hidden');
  selectionEl.classList.remove('hidden');
  selIconEl.textContent = def.icon;
  selNameEl.textContent = def.name;
  selTypeEl.textContent = t.typeId.toUpperCase();
  selLevelEl.textContent = String(t.level);
  selDmgEl.textContent = Math.round(t.mods.dmg);
  selSpdEl.textContent = `${t.mods.fireRate.toFixed(2)}/s`;
  selRngEl.textContent = Math.round(t.mods.range);
  selXpEl.textContent = String(t.xp);

  // XP progress towards next upgrade unlock
  const nextUp = def.upgrades
    .filter(u => !t.upgradesBought.has(u.id))
    .sort((a,b)=>a.xp-b.xp)[0];
  if (nextUp) {
    const pct = clamp(t.xp / nextUp.xp, 0, 1);
    selXpFillEl.style.width = `${pct * 100}%`;
    selXpNextEl.textContent = `Next unlock: ${nextUp.name} (XP ${t.xp}/${nextUp.xp})`;
  } else {
    selXpFillEl.style.width = `100%`;
    selXpNextEl.textContent = `All upgrades unlocked`;
  }

  upgradeListEl.innerHTML = '';
  const ups = def.upgrades;
  for (const up of ups) {
    const bought = t.upgradesBought.has(up.id);
    const unlocked = t.xp >= up.xp;
    const affordable = money >= up.cost;

    const btn = document.createElement('button');
    btn.className = 'upgradeBtn';
    btn.disabled = bought || !unlocked || !affordable;
    btn.innerHTML = `
      <div class="upgradeName">${bought ? '✓ ' : ''}${up.name} <span class="muted">(XP ${up.xp})</span></div>
      <div class="upgradeDesc">${up.desc} • Cost: $${up.cost}${bought ? ' • Bought' : ''}${!unlocked && !bought ? ' • Locked' : ''}${unlocked && !affordable && !bought ? ' • Need $' : ''}</div>
    `;
    btn.addEventListener('click', () => {
      const tower = towers.find(tt => tt.id === selectedTowerId);
      if (!tower) return;
      if (tower.upgradesBought.has(up.id)) return;
      if (tower.xp < up.xp) return;
      if (money < up.cost) return;
      money -= up.cost;
      tower.spent += up.cost;
      tower.upgradesBought.add(up.id);
      up.apply(tower);
      markDirty();
      spawnParticles(tower.x, tower.y, def.color, 18);
      toast(`${up.name} applied!`);
      blip('sine', 560, 0.06, 0.045);
      syncHUD();
      syncSelectionUI();
    });
    upgradeListEl.appendChild(btn);
  }
}

// ---------- Placement rules ----------
function canPlaceAt(x, y, troopId) {
  if (x < 35 || y < 70 || x > canvas.width - 35 || y > canvas.height - 35) return { ok: false, why: 'Too close to edge' };
  const onPath = distanceToPath(x, y, map.path) <= map.pathWidth * 0.55;
  if (onPath) return { ok: false, why: 'Cannot place on path' };
  for (const t of towers) {
    if (dist(x, y, t.x, t.y) < 42) return { ok: false, why: 'Too close to another troop' };
  }
  const def = TROOPS[troopId];
  if (money < def.cost) return { ok: false, why: 'Not enough money' };
  return { ok: true, why: '' };
}

// ---------- Controls ----------
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * (canvas.width / rect.width);
  const sy = (e.clientY - rect.top) * (canvas.height / rect.height);
  hover.x = sx; hover.y = sy; hover.onCanvas = true;
});
canvas.addEventListener('mouseleave', () => { hover.onCanvas = false; });

canvas.addEventListener('mousedown', (e) => {
  // resume audio on interaction
  ensureAudio();
  audioCtx.resume?.();

  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (canvas.width / rect.width);
  const y = (e.clientY - rect.top) * (canvas.height / rect.height);

  // select tower if clicked
  let clickedTower = null;
  for (let i = towers.length - 1; i >= 0; i--) {
    const t = towers[i];
    if (dist(x, y, t.x, t.y) <= t.r + 10) { clickedTower = t; break; }
  }

  if (placing) {
    const res = canPlaceAt(x, y, placing);
    if (!res.ok) {
      toast(res.why);
      blip('square', 110, 0.05, 0.03);
      return;
    }
    const def = TROOPS[placing];
    money -= def.cost;
    const t = makeTower(placing, x, y);
    towers.push(t);
    markDirty();
    setSelectedTower(t.id);
    spawnParticles(x, y, def.color, 22);
    toast(`${def.name} placed!`);
    blip('triangle', 720, 0.06, 0.04);
    syncHUD();
    syncSelectionUI();
    return;
  }

  if (clickedTower) {
    setSelectedTower(clickedTower.id);
    blip('sine', 420, 0.03, 0.02);
  } else {
    setSelectedTower(null);
  }
});

sellBtn.addEventListener('click', () => {
  const t = towers.find(tt => tt.id === selectedTowerId);
  if (!t) return;
  const refund = Math.floor(t.spent * 0.7);
  money += refund;
  towers = towers.filter(tt => tt.id !== t.id);
  selectedTowerId = null;
  markDirty();
  toast(`Sold for $${refund}`);
  blip('square', 180, 0.06, 0.04);
  syncHUD();
  syncSelectionUI();
});

function openSettings() {
  running = false;
  overlay.classList.remove('hidden');
}
function closeSettings() {
  running = true;
  overlay.classList.add('hidden');
}

settingsBtn?.addEventListener('click', openSettings);
closeOverlayBtn.addEventListener('click', closeSettings);

restartBtn.addEventListener('click', () => {
  setMap(map.id);
  overlay.classList.add('hidden');
  running = true;
});

newGameBtn?.addEventListener('click', () => {
  overlay.classList.add('hidden');
  running = true;
  showStartOverlay({ allowClose: true, showResume: true });
});

overlayMuteBtn.addEventListener('click', () => setMuted(!muted));

helpBtn?.addEventListener('click', () => {
  running = false;
  helpOverlay.classList.remove('hidden');
});
closeHelpBtn?.addEventListener('click', () => {
  helpOverlay.classList.add('hidden');
  running = true;
});

qualitySelect.addEventListener('change', () => {
  quality = qualitySelect.value;
  toast(`Quality: ${quality}`);
});

startWaveBtn.addEventListener('click', () => {
  if (inWave) return;
  inWave = true;
  wave++;

  // wave composition: starts easy → ramps forever (but capped for performance)
  const early = wave <= 6;
  const baseCount = early
    ? (8 + wave * 3) // 11..26
    : Math.min(700, Math.round(26 + (wave - 6) * 4 + Math.sqrt(wave) * 10));

  const gap = early
    ? 0.55
    : Math.max(0.10, 0.48 - wave * 0.002);

  wavePlan = {
    toSpawn: baseCount,
    spawned: 0,
    t: 0,
    gap,
  };

  toast(`Wave ${wave} started!`);
  blip('sawtooth', 520, 0.08, 0.05);
  syncHUD();
  markDirty();
});

// ---------- Simulation ----------
function pickEnemyKind(waveNum) {
  // Keep discovering new enemies for a long time: unlock pool widens
  // Boss appears every 10 waves and scales by tier in makeEnemy
  if (waveNum % 10 === 0) return 'boss';

  const pool = [];
  const w = (k, wt) => pool.push({ k, wt });

  // always
  w('normal', 60);
  w('fast', waveNum >= 2 ? 18 : 6);
  w('swarm', waveNum >= 2 ? 20 : 0);

  if (waveNum >= 4) w('tank', 14);
  if (waveNum >= 7) w('armored', 12);
  if (waveNum >= 10) w('shield', 12);
  if (waveNum >= 14) w('regen', 10);
  if (waveNum >= 18) w('ghost', 10);
  if (waveNum >= 22) w('split', 10);

  // late-game adds more variety by weighting non-normal up
  const lateBoost = Math.min(1.6, 1 + waveNum / 120);
  for (const it of pool) {
    if (it.k !== 'normal') it.wt *= lateBoost;
  }

  const total = pool.reduce((a, b) => a + b.wt, 0);
  let r = Math.random() * total;
  for (const it of pool) {
    r -= it.wt;
    if (r <= 0) return it.k;
  }
  return 'normal';
}

function spawnWaveEnemy() {
  const kind = pickEnemyKind(wave);
  const e = makeEnemy(kind, wave);
  const p = pointOnPolyline(map.path, 0);
  e.x = p.x; e.y = p.y;
  enemies.push(e);
}

function update(dt) {
  // spawn
  if (inWave) {
    wavePlan.t += dt;
    while (wavePlan.spawned < wavePlan.toSpawn && wavePlan.t >= wavePlan.gap) {
      wavePlan.t -= wavePlan.gap;
      wavePlan.spawned++;
      spawnWaveEnemy();
    }
    if (wavePlan.spawned >= wavePlan.toSpawn && enemies.length === 0) {
      inWave = false;
      // wave reward
      const bonus = 80 + Math.floor(wave * 10);
      money += bonus;
      toast(`Wave cleared! +$${bonus}`);
      markDirty();
      blip('triangle', 780, 0.07, 0.05);
      syncHUD();
      syncSelectionUI();
    }
  }

  // enemies along path
  for (const e of enemies) {
    // DOTs
    if (e.dots?.length) {
      for (const d of e.dots) {
        d.t -= dt;
        if (d.t > 0) e.hp -= d.dps * dt;
      }
      e.dots = e.dots.filter(d => d.t > 0);
    }

    // regen
    if (e.regen) {
      e.hp = Math.min(e.maxHp, e.hp + e.regen * dt);
    }

    e.slowT = Math.max(0, e.slowT - dt);
    if (e.slowT <= 0) e.slowMult = 1;
    const spd = e.spd * e.slowMult;

    // convert speed px/s to t increment
    const totalLen = polylineLength(map.path);
    const dtT = (spd * dt) / totalLen;
    e.t += dtT;

    const p = pointOnPolyline(map.path, clamp(e.t, 0, 1));
    e.x = p.x; e.y = p.y;

    if (e.hp <= 0 && !e._dead) {
      e._dead = true;
    }

    if (e.t >= 1) {
      // reached base
      const kind = e.baseKind || e.kind;
      const leak = kind === 'boss' ? 20 : kind === 'tank' ? 9 : kind === 'fast' ? 6 : kind === 'swarm' ? 4 : 7;
      baseHP -= leak;
      spawnParticles(e.x, e.y, '#ff5a7a', 22);
      blip('square', 90, 0.10, 0.06);
      e._dead = true;
      if (baseHP <= 0) {
        baseHP = 0;
        running = false;
        overlay.classList.remove('hidden');
        document.getElementById('overlayTitle').textContent = 'Game Over';
        toast('Game Over — restart from settings');
      }
      syncHUD();
    }
  }
  enemies = enemies.filter(e => !e._dead);

  // supports & passives: compute buffs then act
  for (const t of towers) {
    t.eff = { dmg: t.mods.dmg, fireRate: t.mods.fireRate, range: t.mods.range };
  }
  for (const s of towers) {
    if (!s.mods.auraRange) continue;
    for (const t of towers) {
      if (t.id === s.id) continue;
      if (dist(s.x, s.y, t.x, t.y) > s.mods.auraRange) continue;
      t.eff.dmg *= (1 + (s.mods.buffDmg || 0));
      t.eff.fireRate *= (1 + (s.mods.buffFire || 0));
      t.eff.range *= (1 + (s.mods.buffRange || 0));
    }
  }

  // bank income
  for (const b of towers) {
    if (!b.mods.income || !b.mods.incomeInterval) continue;
    b.bankT += dt;
    while (b.bankT >= b.mods.incomeInterval) {
      b.bankT -= b.mods.incomeInterval;
      const gain = Math.round(b.mods.income);
      money += gain;
      markDirty();
      if (quality === 'high') spawnParticles(b.x, b.y - 14, '#ffe08a', 8);
    }
  }

  // towers shoot
  for (const t of towers) {
    t.cooldown = Math.max(0, t.cooldown - dt);
    if ((t.eff.fireRate ?? 0) <= 0) continue;
    if (t.cooldown > 0) continue;

    // find target
    let best = null;
    let bestScore = -Infinity;
    for (const e of enemies) {
      const d = dist(t.x, t.y, e.x, e.y);
      if (d > t.eff.range) continue;
      const score = e.t * 1000 - d; // prioritize closer to exit
      if (score > bestScore) { bestScore = score; best = e; }
    }
    if (best) {
      shoot(t, best);
      t.cooldown = 1 / t.eff.fireRate;
    }
  }

  // projectiles
  for (const p of projectiles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // home a bit towards target (cartoony feel)
    const target = enemies.find(e => e.id === p.targetId);
    if (target) {
      const dx = target.x - p.x;
      const dy = target.y - p.y;
      const L = Math.hypot(dx, dy) || 1;
      const steer = 0.10;
      const desiredVx = (dx / L) * p.speed;
      const desiredVy = (dy / L) * p.speed;
      p.vx = lerp(p.vx, desiredVx, steer);
      p.vy = lerp(p.vy, desiredVy, steer);

      if (dist(p.x, p.y, target.x, target.y) <= target.r + 6) {
        // hit
        hitEnemy(p, target);

        p.hitIds?.add?.(target.id);
        p.pierce = (p.pierce ?? 1) - 1;

        if ((p.pierce ?? 0) > 0) {
          // acquire a new target nearby that we haven't hit yet
          let best = null;
          let bestD = Infinity;
          for (const e of enemies) {
            if (p.hitIds?.has?.(e.id)) continue;
            const d2 = dist(p.x, p.y, e.x, e.y);
            if (d2 < bestD && d2 < 160) { bestD = d2; best = e; }
          }
          if (best) {
            p.targetId = best.id;
          } else {
            p.targetId = null;
          }
        } else {
          p._dead = true;
        }
      }
    } else {
      // if lost target, fade out offscreen
      if (p.x < -80 || p.y < -80 || p.x > canvas.width + 80 || p.y > canvas.height + 80) p._dead = true;
    }
  }
  projectiles = projectiles.filter(p => !p._dead);

  // particles
  for (const prt of particles) {
    prt.t += dt;
    prt.vy += 260 * dt;
    prt.x += prt.vx * dt;
    prt.y += prt.vy * dt;
    if (prt.t >= prt.life) prt._dead = true;
  }
  particles = particles.filter(p => !p._dead);
}

function hitEnemy(proj, enemy) {
  const hitColor = proj.typeId === 'frost'
    ? '#9dc3ff'
    : proj.typeId === 'bomb'
      ? '#ffd36a'
      : proj.typeId === 'poison'
        ? '#7dff6a'
        : proj.typeId === 'lightning'
          ? '#ffd36a'
          : '#7cf6c7';

  const applyChain = (root) => {
    const jumps = proj.chain ?? 0;
    if (!jumps) return;
    let current = root;
    let dmg = proj.dmg;
    const hit = new Set([root.id]);
    for (let i = 0; i < jumps; i++) {
      // find next closest enemy
      let best = null;
      let bestD = Infinity;
      for (const e of enemies) {
        if (hit.has(e.id)) continue;
        const d = dist(current.x, current.y, e.x, e.y);
        if (d < bestD && d <= (proj.chainRange || 90)) { bestD = d; best = e; }
      }
      if (!best) break;
      dmg *= (proj.chainFalloff ?? 0.7);
      dealDamage(best, dmg, proj, hitColor);
      hit.add(best.id);
      current = best;
      if (quality === 'high') spawnParticles(best.x, best.y, hitColor, 6);
    }
  };

  if (proj.splash && proj.splash > 0) {
    for (const e of enemies) {
      const d = dist(proj.x, proj.y, e.x, e.y);
      if (d <= proj.splash) {
        const falloff = clamp(1 - d / proj.splash, 0.25, 1);
        dealDamage(e, proj.dmg * falloff, proj, hitColor);
      }
    }
    spawnParticles(proj.x, proj.y, hitColor, 20);
  } else {
    dealDamage(enemy, proj.dmg, proj, hitColor);
    spawnParticles(proj.x, proj.y, hitColor, 10);
  }

  // DOT
  if (proj.dotDps && proj.dotDur && enemy && !enemy._dead) {
    enemy.dots ??= [];
    enemy.dots.push({ dps: proj.dotDps, t: proj.dotDur });
  }

  applyChain(enemy);

  if (proj.typeId === 'bomb') blip('square', rand(90, 120), 0.08, 0.06);
  else if (proj.typeId === 'lightning') blip('sine', rand(520, 620), 0.05, 0.04);
  else blip('triangle', rand(520, 640), 0.04, 0.03);
}

function dealDamage(enemy, dmg, proj, hitColor) {
  if (!enemy || enemy._dead) return;

  // shield first
  if (enemy.shield && enemy.shield > 0) {
    const take = Math.min(enemy.shield, dmg);
    enemy.shield -= take;
    dmg -= take;
    if (dmg <= 0) return;
  }

  // armor
  const armor = enemy.armor || 0;
  const final = dmg * (1 - armor);
  enemy.hp -= final;

  // slow
  if (proj.slow && proj.slow > 0 && !enemy.flags?.immuneSlow) {
    enemy.slowMult = Math.min(enemy.slowMult, 1 - proj.slow);
    enemy.slowT = Math.max(enemy.slowT, proj.slowDur);
  }

  if (enemy.hp <= 0 && !enemy._dead) {
    enemy._dead = true;

    // split
    if (enemy.flags?.splitOnDeath) {
      for (let i = 0; i < 2; i++) {
        const baby = makeEnemy('swarm', Math.max(1, wave - 2));
        baby.t = enemy.t;
        baby.x = enemy.x + rand(-10, 10);
        baby.y = enemy.y + rand(-10, 10);
        enemies.push(baby);
      }
    }

    money += enemy.value;
    awardKill(proj.ownerTowerId, enemy);
    markDirty();
    spawnParticles(enemy.x, enemy.y, enemy.color, 22);
    blip('sine', rand(240, 360), 0.05, 0.03);
    syncHUD();
  }
}

// ---------- Rendering ----------
function drawBackground() {
  // base grass gradient
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, map.bg.grass2);
  g.addColorStop(1, map.bg.grass);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // subtle blobs
  if (quality === 'high') {
    for (let i = 0; i < 16; i++) {
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = i % 2 ? '#000' : '#fff';
      ctx.beginPath();
      ctx.ellipse(rand(0, canvas.width), rand(0, canvas.height), rand(30, 90), rand(20, 70), rand(0, Math.PI), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // deco
  for (const d of deco) drawDeco(d);
}

function drawDeco(d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  if (d.kind === 'flower') {
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = d.c;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(Math.cos(i * 1.25) * 6, Math.sin(i * 1.25) * 6, 4.5, 7, i * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff7';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (d.kind === 'shell') {
    ctx.fillStyle = '#fff6';
    ctx.strokeStyle = '#0004';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -10, -6, 20, 12, 8);
    ctx.fill();
    ctx.stroke();
  }
  if (d.kind === 'palm') {
    ctx.fillStyle = '#7a4b2e';
    roundRectPath(ctx, -4, -18, 8, 36, 4);
    ctx.fill();
    ctx.fillStyle = '#3ddc7a';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(0, -16, 18, 6, (-0.7 + i * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (d.kind === 'candy') {
    ctx.fillStyle = d.c;
    ctx.strokeStyle = '#0003';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -10, -10, 20, 20, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff7';
    ctx.beginPath();
    ctx.arc(4, -4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPath() {
  const w = map.pathWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // shadow
  ctx.strokeStyle = 'rgba(0,0,0,.25)';
  ctx.lineWidth = w + 14;
  ctx.beginPath();
  ctx.moveTo(map.path[0].x, map.path[0].y);
  for (let i = 1; i < map.path.length; i++) ctx.lineTo(map.path[i].x, map.path[i].y);
  ctx.stroke();

  // dirt
  ctx.strokeStyle = map.bg.dirt;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(map.path[0].x, map.path[0].y);
  for (let i = 1; i < map.path.length; i++) ctx.lineTo(map.path[i].x, map.path[i].y);
  ctx.stroke();

  // highlight edge
  ctx.strokeStyle = 'rgba(255,255,255,.12)';
  ctx.lineWidth = w - 10;
  ctx.beginPath();
  ctx.moveTo(map.path[0].x, map.path[0].y);
  for (let i = 1; i < map.path.length; i++) ctx.lineTo(map.path[i].x, map.path[i].y);
  ctx.stroke();

  // start/end markers
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.arc(map.path[0].x, map.path[0].y, w * 0.5 + 10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(map.path.at(-1).x, map.path.at(-1).y, w * 0.5 + 10, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = 'rgba(124,246,199,.85)';
  ctx.beginPath(); ctx.arc(map.path[0].x, map.path[0].y, w * 0.33, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,90,122,.85)';
  ctx.beginPath(); ctx.arc(map.path.at(-1).x, map.path.at(-1).y, w * 0.33, 0, Math.PI * 2); ctx.fill();
}

function drawEnemy(e) {
  // body
  ctx.save();
  ctx.translate(e.x, e.y);

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(0, e.r * 0.65, e.r * 1.1, e.r * 0.65, 0, 0, Math.PI * 2); ctx.fill();

  // main
  ctx.fillStyle = e.color;
  ctx.strokeStyle = 'rgba(0,0,0,.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, e.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // eyes
  ctx.fillStyle = '#0008';
  ctx.beginPath(); ctx.arc(-5, -3, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(5, -3, 3.2, 0, Math.PI * 2); ctx.fill();

  // hp
  const w = e.r * 2.2;
  const pct = clamp(e.hp / e.maxHp, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  roundRectPath(ctx, -w / 2, -e.r - 14, w, 7, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(124,246,199,.95)';
  roundRectPath(ctx, -w / 2, -e.r - 14, w * pct, 7, 4);
  ctx.fill();

  // slow indicator
  if (e.slowMult < 1) {
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = '#9dc3ff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, e.r + 3, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.restore();
}

function drawTower(t) {
  const def = TROOPS[t.typeId];
  ctx.save();
  ctx.translate(t.x, t.y);

  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(0, 14, 20, 10, 0, 0, Math.PI * 2); ctx.fill();

  // base plate
  ctx.fillStyle = 'rgba(255,255,255,.10)';
  ctx.strokeStyle = 'rgba(0,0,0,.25)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, -20, -16, 40, 36, 14);
  ctx.fill();
  ctx.stroke();

  // head
  ctx.fillStyle = def.color;
  ctx.strokeStyle = 'rgba(0,0,0,.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, -2, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // icon
  ctx.fillStyle = '#0b1020';
  ctx.font = '16px ui-sans-serif, system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(def.icon, 0, -3);

  // level pip
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  roundRectPath(ctx, -14, 14, 28, 10, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.font = '10px ui-sans-serif, system-ui';
  ctx.fillText(`Lv ${t.level}`, 0, 19);

  // selection
  if (t.id === selectedTowerId) {
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(0, 0, t.mods.range, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, t.mods.range, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.restore();
}

function drawProjectile(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.fillStyle = p.color;
  ctx.strokeStyle = 'rgba(0,0,0,.25)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  if (p.typeId === 'frost') {
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = '#ffffff66';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, p.r + 4, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    const a = 1 - p.t / p.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlacementGhost() {
  if (!placing || !hover.onCanvas) return;
  const def = TROOPS[placing];
  const res = canPlaceAt(hover.x, hover.y, placing);

  ctx.save();
  ctx.translate(hover.x, hover.y);

  ctx.globalAlpha = 0.18;
  ctx.fillStyle = def.color;
  ctx.beginPath(); ctx.arc(0, 0, def.base.range, 0, Math.PI * 2); ctx.fill();

  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = res.ok ? 'rgba(124,246,199,.85)' : 'rgba(255,90,122,.85)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  roundRectPath(ctx, -52, -44, 104, 22, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.font = '12px ui-sans-serif, system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(res.ok ? `Click to place ($${def.cost})` : res.why, 0, -33);

  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBackground();
  drawPath();

  // enemies
  for (const e of enemies) drawEnemy(e);

  // towers
  for (const t of towers) drawTower(t);

  // projectiles
  for (const p of projectiles) drawProjectile(p);

  // particles
  drawParticles();

  // placement preview
  drawPlacementGhost();

  // wave banner
  if (!inWave && wave > 0 && enemies.length === 0) {
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    roundRectPath(ctx, canvas.width / 2 - 170, 16, 340, 34, 16);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.font = '14px ui-sans-serif, system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Ready — start the next wave when you are', canvas.width / 2, 33);
    ctx.restore();
  }
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.033);
  last = now;

  if (running) {
    // attach projectile owner ids properly each tick just once when fired: we do it at creation time.
    // We'll patch shoot() to accept tower id by setting on last projectile.
    // But shoot currently doesn't set it. We'll set it here by scanning newest projectile without owner.

    // Update with stable logic
    update(dt);
  }

  render();
  requestAnimationFrame(frame);
}

// ---------- Init ----------
// ---------- Autosave ----------
const SAVE_KEY = 'ctd-save-v1';
let saveDirty = false;

function serializeState() {
  return {
    v: 1,
    mapId: map.id,
    difficultyId,
    baseHP,
    baseMaxHP,
    money,
    wave,
    inWave: false, // always resume between waves
    placing: null,
    towers: towers.map(t => ({
      id: t.id,
      typeId: t.typeId,
      x: t.x,
      y: t.y,
      level: t.level,
      xp: t.xp,
      spent: t.spent,
      upgradesBought: Array.from(t.upgradesBought),
      mods: t.mods,
      bankT: t.bankT || 0,
      cooldown: 0,
    })),
    selectedTowerId,
    quality,
    muted,
  };
}

function applyState(s) {
  difficultyId = s.difficultyId || difficultyId;
  setMap(s.mapId || 'meadow');
  baseHP = typeof s.baseHP === 'number' ? s.baseHP : baseHP;
  baseMaxHP = typeof s.baseMaxHP === 'number' ? s.baseMaxHP : baseMaxHP;
  money = typeof s.money === 'number' ? s.money : money;
  wave = typeof s.wave === 'number' ? s.wave : wave;
  inWave = false;
  enemies = [];
  projectiles = [];
  particles = [];

  nextId = 1;
  towers = (s.towers || []).map(tt => {
    const t = makeTower(tt.typeId, tt.x, tt.y);
    t.id = tt.id;
    t.level = tt.level ?? t.level;
    t.xp = tt.xp ?? 0;
    t.spent = tt.spent ?? TROOPS[t.typeId].cost;
    t.upgradesBought = new Set(tt.upgradesBought || []);
    if (tt.mods) t.mods = { ...t.mods, ...tt.mods };
    t.bankT = tt.bankT ?? 0;
    t.cooldown = 0;
    nextId = Math.max(nextId, t.id + 1);
    return t;
  });

  selectedTowerId = s.selectedTowerId ?? null;
  quality = s.quality || quality;
  qualitySelect.value = quality;
  setMuted(!!s.muted);

  syncHUD();
  syncSelectionUI();
}

function saveNow() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(serializeState()));
    saveDirty = false;
  } catch {}
}

function clearSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {}
}

function markDirty() {
  saveDirty = true;
}

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    if (!s || s.v !== 1) return false;
    applyState(s);
    return true;
  } catch {
    return false;
  }
}

setInterval(() => {
  if (saveDirty) saveNow();
}, 1200);
window.addEventListener('beforeunload', () => { if (saveDirty) saveNow(); });

// mark dirty on key events
const _setMap = setMap;
setMap = function(mapId){ _setMap(mapId); markDirty(); };

// ---------- Init ----------
function init() {
  syncHotbar();
  setMuted(false);
  qualitySelect.value = quality;

  const params = new URLSearchParams(location.search);
  const demo = params.has('demo');
  if (demo) {
    clearSave();
    difficultyId = 'medium';
    setMap('meadow');
    hideStartOverlay();
    // place one tower for UI showcase
    const t = makeTower('dart', 230, 220);
    towers.push(t);
    setSelectedTower(t.id);
    syncHUD();
    markDirty();
    saveNow();
    toast('Demo mode');
    requestAnimationFrame(frame);
    return;
  }

  const loaded = loadSave();
  if (loaded) {
    startOverlay.classList.add('hidden');
    running = true;
    toast('Loaded your save!');
  } else {
    // show the start overlay (cannot close until you start a new game)
    startOverlay.classList.remove('hidden');
    startSelectedMapId = MAPS[0].id;
    showStartOverlay({ allowClose: false, showResume: false });
    toast('Pick a tower, place it, then start Wave 1');
  }

  requestAnimationFrame(frame);
}

init();
