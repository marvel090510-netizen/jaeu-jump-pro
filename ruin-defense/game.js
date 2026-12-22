'use strict';
(function(){
/* ══════════════════════════════════════════════════════════════════
   🏰 폐허 디펜스 — 풀스크린 캔버스 타워디펜스
   타워 4종 × 3성 합성 · 웨이브 10 (보스 2종) · 액티브 스킬 2종 · 맵 2종
   ══════════════════════════════════════════════════════════════════ */
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d', { alpha: false });
const sabEl = document.getElementById('sab'), satEl = document.getElementById('sat');
const bootEl = document.getElementById('boot');
const TAU = Math.PI * 2;
const IMG_W = 1344, IMG_H = 756;

/* ───────────────────────────── utils ───────────────────────────── */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
function readStr(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function writeStr(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }

const F_TITLE = '"RuinTitle","Black Han Sans","Jua",sans-serif';
const F_UI = '"RuinUI","Jua","Pretendard",system-ui,-apple-system,sans-serif';
const F_PIX = '"RuinPix","Galmuri11","Courier New",monospace';
const FONT_SAMPLE = '폐허 디펜스 RUIN DEFENSE 웨이브 보스 골드 생명 시작 타이틀 다시 도전 승리 패배 계속하기 일시정지 선택 판매 합성 궁수 망루 화염 박격포 빙결 수정탑 번개 오벨리스크 고블린 약탈자 방패 해골 돌 골렘 비행 박쥐 거대 오크 군주 화염 드래곤 성채 이끼 숲 유적 출정 최고 기록 점수 처치 0123456789 ★×▶⛶ ☄❄ · — + ! ? ⚠ 🏰 🪙 ❤';

/* ───────────────────────────── assets ───────────────────────────── */
const IMG_SRC = {
  title: 'assets/title.jpg', map_fortress: 'assets/map_fortress.jpg', map_forest: 'assets/map_forest.jpg',
  tower_archer: 'assets/tower_archer.png', tower_archer_3: 'assets/tower_archer_3.png',
  tower_mortar: 'assets/tower_mortar.png', tower_mortar_3: 'assets/tower_mortar_3.png',
  tower_ice: 'assets/tower_ice.png', tower_ice_3: 'assets/tower_ice_3.png',
  tower_lightning: 'assets/tower_lightning.png', tower_lightning_3: 'assets/tower_lightning_3.png',
  enemy_goblin: 'assets/enemy_goblin.png', enemy_skeleton: 'assets/enemy_skeleton.png',
  enemy_golem: 'assets/enemy_golem.png', enemy_bat: 'assets/enemy_bat.png',
  boss_orc: 'assets/boss_orc.png', boss_dragon: 'assets/boss_dragon.png',
  fx_meteor: 'assets/fx_meteor.png',
  glow_white: 'assets/fx/glow_white.png', glow_orange: 'assets/fx/glow_orange.png', glow_red: 'assets/fx/glow_red.png',
  glow_blue: 'assets/fx/glow_blue.png', glow_cyan: 'assets/fx/glow_cyan.png', glow_gold: 'assets/fx/glow_gold.png',
  glow_green: 'assets/fx/glow_green.png', glow_purple: 'assets/fx/glow_purple.png',
  ring: 'assets/fx/ring.png', puff: 'assets/fx/puff.png', shadow: 'assets/fx/shadow.png',
  spark: 'assets/fx/spark.png', coin: 'assets/fx/coin.png', snow: 'assets/fx/snow.png',
  frost: 'assets/fx/frost.png', vred: 'assets/fx/vignette_red.png'
};
const IMG = {};         // key -> HTMLImageElement
const TINT = {};        // key -> white silhouette canvas (hit flash)
const TINT_C = {};      // key -> icy cyan silhouette canvas (frozen)
let loaded = 0, totalImgs = Object.keys(IMG_SRC).length;
const SPRITE_TINT_KEYS = ['tower_archer','tower_archer_3','tower_mortar','tower_mortar_3','tower_ice','tower_ice_3','tower_lightning','tower_lightning_3','enemy_goblin','enemy_skeleton','enemy_golem','enemy_bat','boss_orc','boss_dragon','fx_meteor'];

function makeTint(img, color){
  try{
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    return c;
  }catch(e){ return img; }
}
function loadImages(done){
  const keys = Object.keys(IMG_SRC);
  let finished = 0;
  const tick = () => { finished++; if(finished >= keys.length) done(); };
  keys.forEach(k => {
    const im = new Image();
    im.onload = () => { loaded++; tick(); };
    im.onerror = () => { tick(); };
    im.src = IMG_SRC[k];
    IMG[k] = im;
  });
}
function buildTints(){
  SPRITE_TINT_KEYS.forEach(k => {
    const im = IMG[k];
    if(im && im.width){ TINT[k] = makeTint(im, '#ffffff'); TINT_C[k] = makeTint(im, '#8fe9ff'); }
  });
}

/* ───────────────────────────── fonts ───────────────────────────── */
const FONT_LOADS = [
  ['400 46px "RuinTitle"', '폐허 디펜스 BOSS WAVE 0123456789'],
  ['400 16px "RuinUI"', FONT_SAMPLE],
  ['700 16px "RuinUI"', FONT_SAMPLE],
  ['700 14px "RuinPix"', '0123456789 + × ★ ▶']
];
let fontsReady = false;
function loadGameFonts(done){
  let fired = false;
  const fin = () => { if(fired) return; fired = true; fontsReady = true; done(); };
  try{
    if(document.fonts && document.fonts.load){
      Promise.all(FONT_LOADS.map(s => document.fonts.load(s[0], s[1]).catch(()=>{})))
        .then(() => document.fonts.ready).catch(()=>{}).then(fin, fin);
    } else fin();
  }catch(e){ fin(); }
  setTimeout(fin, 1500);
}

/* ───────────────────────────── screen / layout ───────────────────────────── */
const S = {
  W: 844, H: 390, dpr: 1, scale: 1, oy: 0, sab: 0, sat: 0, phone: true,
  topH: 42, botH: 64, topY: 4, botY: 326,
  topBtns: [], cards: [], skills: [], titleCards: [], titleBtn: null, overlayBtns: [], countdownBtn: null,
  sellRect: null, goldPos: { x: 40, y: 20 }
};
let bgCanvas = document.createElement('canvas');
let topStrip = document.createElement('canvas'), botStrip = document.createElement('canvas');
let titleArt = null; // {canvas, w, h} baked gradient title text
let titleShade = null; // baked readability overlay for the title screen

function bakeTitleShade(){
  try{
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(S.W / 2)); c.height = Math.max(1, Math.round(S.H / 2));
    const x = c.getContext('2d');
    const w = c.width, h = c.height;
    const lg = x.createLinearGradient(0, 0, w * (S.phone ? 0.75 : 0.6), 0);
    lg.addColorStop(0, 'rgba(8,5,12,0.86)'); lg.addColorStop(0.55, 'rgba(8,5,12,0.45)'); lg.addColorStop(1, 'rgba(8,5,12,0.05)');
    x.fillStyle = lg; x.fillRect(0, 0, w, h);
    const bg = x.createLinearGradient(0, h * 0.6, 0, h);
    bg.addColorStop(0, 'rgba(8,5,12,0)'); bg.addColorStop(1, 'rgba(8,5,12,0.78)');
    x.fillStyle = bg; x.fillRect(0, h * 0.6, w, h * 0.4);
    titleShade = c;
  }catch(e){ titleShade = null; }
}

function computeLayout(){
  const r = cv.getBoundingClientRect();
  S.W = Math.max(280, Math.round(r.width));
  S.H = Math.max(240, Math.round(r.height));
  S.dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(S.W * S.dpr);
  cv.height = Math.round(S.H * S.dpr);
  ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  S.scale = S.W / IMG_W;
  S.oy = (S.H - IMG_H * S.scale) / 2;
  S.sab = sabEl ? sabEl.offsetHeight || 0 : 0;
  S.sat = satEl ? satEl.offsetHeight || 0 : 0;
  S.phone = S.H < 540;
  S.topH = S.phone ? 38 : 48;
  S.botH = S.phone ? 58 : 72;
  S.topY = S.sat + (S.phone ? 5 : 8);

  // top-right buttons
  const bs = S.phone ? 34 : 42, gp = S.phone ? 5 : 8;
  const ids = ['full', 'mute', 'speed', 'pause'];
  S.topBtns = ids.map((id, i) => ({ id, x: S.W - 7 - (bs + gp) * (i + 1) + gp, y: S.topY, w: bs, h: bs }));
  S.goldPos = { x: 7 + 30, y: S.topY + S.topH / 2 + 1 };

  // bottom bar: tower cards (left) + skills (right)
  const by = S.H - S.sab - S.botH;
  S.botY = by;
  const cw = S.phone ? 76 : 90, ch = S.phone ? 50 : 62, cg = S.phone ? 5 : 8;
  S.cards = TYPE_ORDER.map((type, i) => ({ type, x: 7 + i * (cw + cg), y: by + (S.botH - ch) / 2, w: cw, h: ch }));
  const sr = S.phone ? 23 : 30, sgap = S.phone ? 8 : 12;
  S.skills = ['freeze', 'meteor'].map((id, i) => ({
    id, cx: S.W - 8 - sr - (sr * 2 + sgap) * (ids.length > 0 ? (1 - i) : 0), cy: by + S.botH / 2, r: sr
  }));
  // simpler: place skills from right: meteor rightmost, freeze left of it
  S.skills[0].cx = S.W - 8 - sr - (sr * 2 + sgap) * 1;
  S.skills[1].cx = S.W - 8 - sr;

  // countdown button (top center) rect (only used while countdown)
  S.countdownBtn = null;

  // title screen layout
  const tw = S.phone ? Math.min(150, S.W * 0.2) : Math.min(210, S.W * 0.22);
  const th = tw * 0.5625;
  if(S.phone){
    const lx = Math.max(14, S.W * 0.045);
    S.titleCards = [
      { x: lx, y: S.H * 0.44, w: tw, h: th, idx: 0 },
      { x: lx + tw + 10, y: S.H * 0.44, w: tw, h: th, idx: 1 }
    ];
    S.titleBtn = { x: lx, y: S.H * 0.44 + th + 10, w: Math.min(232, tw * 2 + 10), h: 42 };
  } else {
    const cx = S.W / 2;
    S.titleCards = [
      { x: cx - tw - 10, y: S.H * 0.45, w: tw, h: th, idx: 0 },
      { x: cx + 10, y: S.H * 0.45, w: tw, h: th, idx: 1 }
    ];
    S.titleBtn = { x: cx - 140, y: S.H * 0.45 + th + 16, w: 280, h: 54 };
  }
  bakeTitle();
  bakeTitleShade();
  bakeBg();
  bakeStrips();
  if(state === 'victory' || state === 'defeat' || paused) computeOverlayBtns();
}

function bakeTitle(){
  titleArt = null;
  if(!fontsReady) return;
  try{
    const size = S.phone ? Math.min(S.H * 0.2, 62) : 92;
    const c = document.createElement('canvas');
    const x = c.getContext('2d');
    const font = '400 ' + size + 'px ' + F_TITLE;
    x.font = font;
    const txt = '폐허 디펜스';
    const m = x.measureText(txt);
    const w = Math.ceil(m.width + size * 0.4), h = Math.ceil(size * 1.3);
    c.width = w; c.height = h;
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    const cx = w / 2, cy = h / 2 + size * 0.02;
    // outer dark stroke
    x.lineWidth = size * 0.2; x.strokeStyle = 'rgba(20,9,6,0.92)'; x.strokeText(txt, cx, cy);
    x.lineWidth = size * 0.11; x.strokeStyle = '#3a1e0c'; x.strokeText(txt, cx, cy);
    // gold gradient fill (baked once)
    const g = x.createLinearGradient(0, cy - size * 0.5, 0, cy + size * 0.5);
    g.addColorStop(0, '#fff7d6'); g.addColorStop(0.45, '#ffd76a'); g.addColorStop(0.75, '#f2a63a'); g.addColorStop(1, '#c8731f');
    x.fillStyle = g; x.fillText(txt, cx, cy);
    // top highlight
    x.globalAlpha = 0.35; x.fillStyle = '#ffffff';
    x.fillText(txt, cx, cy - size * 0.025);
    x.globalAlpha = 1;
    titleArt = { canvas: c, w, h, size };
  }catch(e){ titleArt = null; }
}

function bakeStrips(){
  const mk = (h, top) => {
    const c = document.createElement('canvas'); c.width = 8; c.height = Math.max(8, Math.round(h));
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, c.height);
    if(top){ g.addColorStop(0, 'rgba(8,5,11,0.86)'); g.addColorStop(0.7, 'rgba(8,5,11,0.45)'); g.addColorStop(1, 'rgba(8,5,11,0)'); }
    else { g.addColorStop(0, 'rgba(8,5,11,0)'); g.addColorStop(0.35, 'rgba(8,5,11,0.55)'); g.addColorStop(1, 'rgba(8,5,11,0.92)'); }
    x.fillStyle = g; x.fillRect(0, 0, 8, c.height);
    return c;
  };
  topStrip = mk(S.sat + S.topH + (S.phone ? 22 : 26), true);
  botStrip = mk(S.botH + S.sab + (S.phone ? 26 : 30), false);
}

/* ───────────────────────────── map / game data ───────────────────────────── */
const MAP_DEFS = [
  {
    id: 'fortress', name: '성채 폐허', sub: '고대 석조 성채', bg: 'map_fortress', hpMul: 1.0, gold: 230,
    path: [[0.00,0.535],[0.08,0.55],[0.16,0.585],[0.24,0.635],[0.30,0.67],[0.37,0.66],[0.425,0.605],[0.465,0.525],[0.49,0.45],[0.52,0.40],[0.56,0.385],[0.62,0.385],[0.68,0.41],[0.735,0.49],[0.77,0.575],[0.805,0.64],[0.85,0.67],[0.875,0.665]],
    slots: [[0.165,0.44],[0.16,0.71],[0.245,0.72],[0.335,0.49],[0.52,0.58],[0.60,0.30],[0.72,0.60],[0.80,0.44],[0.82,0.71],[0.43,0.35]]
  },
  {
    id: 'forest', name: '이끼 숲 유적', sub: '잊힌 숲속 신전', bg: 'map_forest', hpMul: 1.15, gold: 250,
    path: [[0.00,0.60],[0.07,0.615],[0.14,0.645],[0.20,0.675],[0.27,0.67],[0.32,0.575],[0.35,0.49],[0.372,0.42],[0.417,0.38],[0.484,0.372],[0.565,0.372],[0.632,0.40],[0.673,0.478],[0.69,0.57],[0.722,0.648],[0.788,0.688],[0.85,0.685],[0.875,0.675]],
    slots: [[0.23,0.50],[0.17,0.70],[0.50,0.55],[0.62,0.56],[0.50,0.30],[0.745,0.60],[0.82,0.59],[0.86,0.50],[0.40,0.30],[0.62,0.27]]
  }
];

const TYPE_ORDER = ['archer', 'mortar', 'ice', 'lightning'];
const TYPES = {
  archer: { key: 'archer', name: '궁수 망루', short: '궁수', cost: 70, color: '#ffd36b', glow: 'glow_gold', desc: '빠른 단일 사격',
    base: { dmg: 15, cd: 0.62, range: 158 } },
  mortar: { key: 'mortar', name: '화염 박격포', short: '박격포', cost: 120, color: '#ff9a45', glow: 'glow_orange', desc: '광역 폭발',
    base: { dmg: 44, cd: 1.85, range: 172, splash: 62 } },
  ice: { key: 'ice', name: '빙결 수정탑', short: '빙결', cost: 100, color: '#74e6ff', glow: 'glow_cyan', desc: '적 둔화',
    base: { dmg: 10, cd: 0.85, range: 142, splash: 48, slow: 0.42, slowDur: 1.7 } },
  lightning: { key: 'lightning', name: '번개 오벨리스크', short: '번개', cost: 140, color: '#c4a8ff', glow: 'glow_purple', desc: '연쇄 번개',
    base: { dmg: 30, cd: 1.05, range: 168, chain: 2 } }
};
const TOWER_TIER_MUL = { dmg: [1, 1.85, 3.5], range: [1, 1.12, 1.25], cd: [1, 0.86, 0.72], splash: [1, 1.15, 1.35], chainAdd: [0, 1, 2], slowAdd: [0, 0.08, 0.18] };

const ENEMIES = {
  goblin:   { name: '고블린 약탈자', img: 'enemy_goblin', hp: 62, speed: 66, gold: 8, lives: 1, armor: 0, hgt: 58, rad: 22, score: 10 },
  skeleton: { name: '방패 해골', img: 'enemy_skeleton', hp: 180, speed: 46, gold: 15, lives: 1, armor: 0.25, hgt: 62, rad: 24, score: 20 },
  golem:    { name: '돌 골렘', img: 'enemy_golem', hp: 640, speed: 29, gold: 34, lives: 3, armor: 0.35, hgt: 80, rad: 32, score: 60 },
  bat:      { name: '비행 박쥐', img: 'enemy_bat', hp: 80, speed: 98, gold: 10, lives: 1, armor: 0, hgt: 52, rad: 20, flying: true, score: 15 },
  orc:      { name: '거대 오크 군주', img: 'boss_orc', hp: 3200, speed: 25, gold: 140, lives: 6, armor: 0.25, hgt: 128, rad: 48, boss: true, slowRes: 0.5, score: 400 },
  dragon:   { name: '화염 드래곤', img: 'boss_dragon', hp: 3900, speed: 27, gold: 240, lives: 7, armor: 0.2, hgt: 112, rad: 48, boss: true, flying: true, slowRes: 0.6, score: 800 }
};

const WAVES = [
  [{ type: 'goblin', count: 6, gap: 0.9, delay: 0.5 }],
  [{ type: 'goblin', count: 8, gap: 0.8, delay: 0.5 }, { type: 'bat', count: 4, gap: 0.55, delay: 5.5 }],
  [{ type: 'skeleton', count: 5, gap: 1.3, delay: 0.5 }, { type: 'goblin', count: 6, gap: 0.6, delay: 4 }],
  [{ type: 'golem', count: 2, gap: 3.0, delay: 0.5 }, { type: 'goblin', count: 8, gap: 0.55, delay: 2 }, { type: 'bat', count: 5, gap: 0.5, delay: 8 }],
  [{ type: 'orc', count: 1, gap: 1, delay: 1.5 }, { type: 'skeleton', count: 4, gap: 1.4, delay: 5 }, { type: 'goblin', count: 6, gap: 0.6, delay: 10 }],
  [{ type: 'goblin', count: 12, gap: 0.45, delay: 0.5 }, { type: 'bat', count: 6, gap: 0.45, delay: 4.5 }, { type: 'skeleton', count: 4, gap: 1.1, delay: 9 }],
  [{ type: 'golem', count: 3, gap: 2.6, delay: 0.5 }, { type: 'skeleton', count: 6, gap: 1.0, delay: 3 }, { type: 'bat', count: 6, gap: 0.45, delay: 8 }],
  [{ type: 'bat', count: 10, gap: 0.4, delay: 0.5 }, { type: 'golem', count: 2, gap: 3, delay: 1.5 }, { type: 'skeleton', count: 6, gap: 0.9, delay: 3 }, { type: 'goblin', count: 8, gap: 0.4, delay: 10 }],
  [{ type: 'golem', count: 4, gap: 2.2, delay: 0.5 }, { type: 'skeleton', count: 8, gap: 0.8, delay: 2 }, { type: 'bat', count: 8, gap: 0.4, delay: 9 }],
  [{ type: 'dragon', count: 1, gap: 1, delay: 1.0 }, { type: 'golem', count: 2, gap: 4, delay: 7 }, { type: 'skeleton', count: 6, gap: 1, delay: 13 }, { type: 'bat', count: 6, gap: 0.5, delay: 20 }]
];

const SKILL_DEF = {
  meteor: { name: '메테오 폭격', cd: 24, color: '#ff9a45' },
  freeze: { name: '전체 빙결', cd: 32, color: '#74e6ff' }
};

/* ───────────────────────────── audio ───────────────────────────── */
const SFX_NAMES = ['ui', 'build', 'sell', 'error', 'arrow', 'cannon', 'ice', 'lightning', 'hit', 'explode', 'merge', 'coin', 'wave', 'boss', 'freeze', 'meteor', 'win', 'lose', 'bgm_battle', 'bgm_title'];
const SFX_GAIN = { ui: 0.5, build: 0.55, sell: 0.5, error: 0.4, arrow: 0.22, cannon: 0.45, ice: 0.28, lightning: 0.42, hit: 0.2, explode: 0.45, merge: 0.62, coin: 0.22, wave: 0.6, boss: 0.75, freeze: 0.62, meteor: 0.7, win: 0.7, lose: 0.65 };
const SFX_MIN_INT = { arrow: 0.05, hit: 0.06, ice: 0.05, coin: 0.06, lightning: 0.08, cannon: 0.09, explode: 0.07 };
let audioMode = 'none', actx = null, unlocked = false, muted = false, buffers = {}, els = {}, sfxLast = {}, decodeFails = 0;
let bgmName = null, bgmNode = null, bgmGain = null, bgmEl = null, masterGain = null;
let bgmDuck = 1;

function initAudio(){
  muted = readStr('ruinDefense.muted') === '1';
  const AC = window.AudioContext || window.webkitAudioContext;
  if(AC){
    try{
      actx = new AC();
      masterGain = actx.createGain(); masterGain.gain.value = 1; masterGain.connect(actx.destination);
      bgmGain = actx.createGain(); bgmGain.gain.value = 0.55; bgmGain.connect(masterGain);
      audioMode = 'webaudio';
      SFX_NAMES.forEach(n => {
        fetch('sfx/' + n + '.m4a').then(r => r.arrayBuffer()).then(ab => new Promise((res, rej) => {
          const p = actx.decodeAudioData(ab, res, rej);
          if(p && p.catch) p.catch(rej);
        })).then(buf => { buffers[n] = buf; }).catch(() => {
          decodeFails++;
          if(decodeFails >= 4 && audioMode === 'webaudio'){ switchToElementAudio(); }
        });
      });
      return;
    }catch(e){ actx = null; }
  }
  switchToElementAudio();
}
function switchToElementAudio(){
  audioMode = 'element';
  SFX_NAMES.forEach(n => {
    if(els[n]) return;
    try{ const a = new Audio('sfx/' + n + '.m4a'); a.preload = 'auto'; els[n] = a; }catch(e){}
  });
}
function unlockAudio(){
  if(unlocked) return;
  unlocked = true;
  if(audioMode === 'webaudio' && actx){
    try{ const p = actx.resume(); if(p && p.catch) p.catch(()=>{}); }catch(e){}
  }
  if(bgmName) startBgmNode(bgmName);
}
function sfx(name, vol){
  if(muted || !unlocked || !name) return;
  const g = (vol != null ? vol : (SFX_GAIN[name] != null ? SFX_GAIN[name] : 0.5));
  if(audioMode === 'webaudio' && actx && buffers[name]){
    const now = actx.currentTime;
    const minInt = SFX_MIN_INT[name] || 0.03;
    if(sfxLast[name] && now - sfxLast[name] < minInt) return;
    sfxLast[name] = now;
    try{
      const src = actx.createBufferSource(); src.buffer = buffers[name];
      if(name === 'arrow' || name === 'ice') src.playbackRate.value = rnd(0.94, 1.08);
      const gg = actx.createGain(); gg.gain.value = g;
      src.connect(gg); gg.connect(masterGain); src.start(0);
    }catch(e){}
  } else if(audioMode === 'element' && els[name]){
    try{
      const a = els[name]; a.currentTime = 0; a.volume = clamp(g, 0, 1);
      if(a.paused) { const p = a.play(); if(p && p.catch) p.catch(()=>{}); }
    }catch(e){}
  }
}
function playBgm(name){
  bgmName = name;
  if(!unlocked) return;
  startBgmNode(name);
}
function startBgmNode(name){
  if(muted) return;
  if(audioMode === 'webaudio' && actx && buffers[name]){
    try{
      if(bgmNode){ try{ bgmNode.stop(); }catch(e){} bgmNode = null; }
      const src = actx.createBufferSource(); src.buffer = buffers[name]; src.loop = true;
      const g = actx.createGain(); g.gain.value = 0.5 * bgmDuck; src.connect(g); g.connect(masterGain);
      src.start(0);
      bgmNode = src; bgmEl = g;
    }catch(e){}
  } else if(audioMode === 'element' && els[name]){
    try{
      if(bgmEl && bgmEl !== els[name]) bgmEl.pause();
      bgmEl = els[name]; bgmEl.loop = true; bgmEl.volume = 0.45 * bgmDuck;
      const p = bgmEl.play(); if(p && p.catch) p.catch(()=>{});
    }catch(e){}
  }
}
function stopBgm(){
  bgmName = null;
  try{ if(bgmNode){ bgmNode.stop(); bgmNode = null; } }catch(e){}
  try{ if(bgmEl && bgmEl.pause && audioMode === 'element') bgmEl.pause(); }catch(e){}
  bgmEl = null;
}
function setBgmDuck(k){
  bgmDuck = k;
  try{ if(audioMode === 'webaudio' && bgmGain) bgmGain.gain.value = 0.55 * k * (muted ? 0 : 1); }catch(e){}
  try{ if(audioMode === 'element' && bgmEl && bgmEl.volume !== undefined) bgmEl.volume = 0.45 * k; }catch(e){}
}
function toggleMute(){
  muted = !muted;
  writeStr('ruinDefense.muted', muted ? '1' : '0');
  try{ if(masterGain) masterGain.gain.value = muted ? 0 : 1; }catch(e){}
  if(muted){ try{ if(bgmNode) bgmNode.stop(); bgmNode = null; }catch(e){} if(audioMode === 'element' && bgmEl) bgmEl.pause(); }
  else { if(bgmName) startBgmNode(bgmName); sfx('ui'); }
  toast(muted ? '🔇 음소거' : '🔊 소리 켜짐');
}

/* ───────────────────────────── state ───────────────────────────── */
let state = 'load';     // load | title | play | victory | defeat
let paused = false;
let game = null;
let titleMap = 0;
let best = null;
let fpsNow = 60, _fpsAcc = 0, _fpsCnt = 0, _fpsT = 0;
let lastTime = 0;

const BEST_KEY = 'ruinDefense.best';
function loadBest(){
  try{ const s = readStr(BEST_KEY); best = s ? JSON.parse(s) : null; }catch(e){ best = null; }
  if(!best || typeof best !== 'object') best = null;
}
function saveBestIfNeeded(){
  if(!game) return false;
  const cur = { score: game.score, wave: game.wave + 1, map: game.map.name, win: state === 'victory' };
  if(!best || cur.score > best.score || cur.win && !best.win){ best = cur; writeStr(BEST_KEY, JSON.stringify(cur)); return true; }
  return false;
}

/* ───────────────────────────── FX pools ───────────────────────────── */
const MAX_P = 420;
const P = new Array(MAX_P); for(let i = 0; i < MAX_P; i++) P[i] = { alive: false };
let pCursor = 0;
const MAX_TXT = 56;
const TXT = new Array(MAX_TXT); for(let i = 0; i < MAX_TXT; i++) TXT[i] = { alive: false };
let tCursor = 0;

function spawnP(kind, x, y, vx, vy, life, size, opt){
  let p = null;
  for(let n = 0; n < MAX_P; n++){
    pCursor = (pCursor + 1) % MAX_P;
    if(!P[pCursor].alive){ p = P[pCursor]; break; }
  }
  if(!p){ pCursor = (pCursor + 1) % MAX_P; p = P[pCursor]; }
  p.alive = true; p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
  p.life = life; p.max = life; p.size = size; p.grow = 0; p.drag = 0; p.grav = 0; p.alpha = 1;
  p.color = (opt && opt.c) || '#ffffff'; p.rot = (opt && opt.rot) || 0; p.vr = (opt && opt.vr) || 0;
  p.tx = (opt && opt.tx) || 0; p.ty = (opt && opt.ty) || 0; p.seed = Math.random() * 10;
  return p;
}
function addText(x, y, text, color, size, vy){
  let t = null;
  for(let n = 0; n < MAX_TXT; n++){
    tCursor = (tCursor + 1) % MAX_TXT;
    if(!TXT[tCursor].alive){ t = TXT[tCursor]; break; }
  }
  if(!t){ tCursor = (tCursor + 1) % MAX_TXT; t = TXT[tCursor]; }
  t.alive = true; t.x = x; t.y = y; t.y0 = y; t.text = text; t.color = color || '#fff3c4';
  t.size = size || 20; t.life = 0.85; t.max = 0.85; t.t = 0;
  return t;
}

/* ───────────────────────────── effects ───────────────────────────── */
function fxPuffs(x, y, n, spread, size, color){
  for(let i = 0; i < n; i++){
    const a = rnd(0, TAU), r = rnd(0, spread);
    const p = spawnP('smoke', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, rnd(-12, 12), rnd(-34, -10), rnd(0.35, 0.6), size || rnd(16, 26));
    p.grow = rnd(18, 34); p.drag = 1.5; p.alpha = 0.55; if(color) p.color = color;
  }
}
function fxSparks(x, y, n, color, speed, size, kind){
  for(let i = 0; i < n; i++){
    const a = rnd(0, TAU), sp = rnd(speed * 0.35, speed);
    spawnP(kind || 'spark', x, y, Math.cos(a) * sp, Math.sin(a) * sp, rnd(0.22, 0.5), size || rnd(8, 15), { c: color || 'white' }).drag = 2.2;
  }
}
function fxRing(x, y, r0, r1, life, color){
  const p = spawnP('ring', x, y, 0, 0, life, r0, { c: color || 'white' });
  p.grow = (r1 - r0) / life; return p;
}
function fxGlow(x, y, r0, r1, life, color, alpha){
  const p = spawnP('glow', x, y, 0, 0, life, r0, { c: color || 'white' });
  p.grow = (r1 - r0) / life; p.alpha = alpha != null ? alpha : 0.9; return p;
}
function fxCoins(x, y, n, gold){
  for(let i = 0; i < n; i++){
    const a = rnd(-Math.PI, 0), sp = rnd(60, 150);
    const p = spawnP('coin', x + rnd(-8, 8), y + rnd(-10, 4), Math.cos(a) * sp, Math.sin(a) * sp * 0.7 - 40, rnd(0.65, 0.95), rnd(15, 20));
    p.drag = 1.2;
  }
}
function fxExplosion(x, y, r, kind){
  const small = r < 70;
  fxRing(x, y, r * 0.25, r * 1.45, 0.34, kind === 'ice' ? 'cyan' : (kind === 'bolt' ? 'purple' : 'orange'));
  fxGlow(x, y, r * 0.6, r * 2.1, 0.3, kind === 'ice' ? 'cyan' : 'orange', 0.85);
  fxPuffs(x, y, small ? 4 : 7, r * 0.5, small ? 16 : 22);
  fxSparks(x, y, small ? 6 : 12, kind === 'ice' ? 'cyan' : 'orange', small ? 150 : 230, small ? 9 : 12);
  if(!small){ fxSparks(x, y - 10, 5, 'white', 180, 18, 'ember'); }
}

/* ───────────────────────────── game setup ───────────────────────────── */
function makeGame(mapId){
  const md = MAP_DEFS.find(m => m.id === mapId) || MAP_DEFS[0];
  const pts = md.path.map(p => ({ x: p[0] * IMG_W, y: p[1] * IMG_H }));
  const cum = [0];
  for(let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const totalLen = cum[cum.length - 1];
  const slots = md.slots.map((s, i) => ({ i, x: s[0] * IMG_W, y: s[1] * IMG_H, tower: null, glowT: 0 }));
  return {
    mapId: md.id, map: md, pts, cum, totalLen, slots,
    gold: md.gold, lives: 20, wave: 0, waveState: 'countdown', countdown: 6.5, waveTime: 0, spawnQueue: [],
    selectedSlot: -1, buildType: null, dragCandidate: null, dragging: null, buildMenu: null, targeting: null,
    hoverX: -1, hoverY: -1,
    enemies: [], projectiles: [], bolts: [], meteors: [],
    skills: { meteor: { cd: 0, max: SKILL_DEF.meteor.cd }, freeze: { cd: 0, max: SKILL_DEF.freeze.cd } },
    time: 0, shakeT: 0, shakeMag: 0, shakeDur: 1, kills: 0, score: 0, earned: 0,
    flashRed: 0, flashFrost: 0, flashGold: 0,
    banner: { text: '', sub: '', t: 0, dur: 0, color: '#ffd36b' },
    toast: { text: '', t: 0 },
    boss: null, speed: 1, escaped: 0, towersBuilt: 0
  };
}
function shake(mag, dur){
  if(!game) return;
  game.shakeMag = Math.max(game.shakeMag, mag);
  game.shakeT = Math.max(game.shakeT, dur);
  game.shakeDur = Math.max(game.shakeT, dur);
}
function banner(text, sub, dur, color){
  if(!game) return;
  game.banner = { text, sub: sub || '', t: 0, dur: dur || 1.6, color: color || '#ffd36b' };
}
function toast(text){
  if(!game){ S._toast = text; S._toastT = 1.4; return; }
  game.toast = { text, t: 1.5 };
}

function startGame(mapId){
  const id = mapId || (game && game.mapId) || MAP_DEFS[titleMap].id;
  game = makeGame(id);
  state = 'play'; paused = false;
  S.overlayBtns = []; S.sellRect = null;
  computeLayout();
  playBgm('bgm_battle');
  setBgmDuck(1);
  banner(game.map.name, '웨이브 10을 막아내라!', 1.7, '#ffd36b');
  toast('타워 카드 선택 → 빈 슬롯 탭! 같은 타워는 드래그로 합성');
  sfx('ui');
}
function toTitle(){
  state = 'title'; paused = false; game = null;
  S.overlayBtns = []; S.sellRect = null; S.countdownBtn = null;
  playBgm('bgm_title');
  setBgmDuck(1);
  sfx('ui');
}
function retryGame(){ if(game) startGame(game.mapId); }
function togglePause(){
  if(state !== 'play') return;
  paused = !paused;
  computeOverlayBtns();
  setBgmDuck(paused ? 0.28 : 1);
  sfx('ui');
}

/* ───────────────────────────── path helpers ───────────────────────────── */
function pathPos(e, d, out){
  const pts = game.pts, cum = game.cum;
  if(d <= 0){ out.x = pts[0].x; out.y = pts[0].y; out.dirx = 1; out.diry = 0; out.seg = 0; return out; }
  let i = e.seg || 0;
  if(i > pts.length - 2) i = pts.length - 2;
  while(i < pts.length - 2 && d > cum[i + 1]) i++;
  while(i > 0 && d < cum[i]) i--;
  e.seg = i;
  const a = pts[i], b = pts[i + 1];
  const segLen = cum[i + 1] - cum[i] || 1;
  const k = clamp((d - cum[i]) / segLen, 0, 1);
  out.x = a.x + (b.x - a.x) * k; out.y = a.y + (b.y - a.y) * k;
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
  out.dirx = dx / L; out.diry = dy / L; out.seg = i;
  return out;
}

/* ───────────────────────────── towers ───────────────────────────── */
function towerStats(t){
  const b = TYPES[t.type].base, ti = t.tier - 1;
  return {
    dmg: b.dmg * TOWER_TIER_MUL.dmg[ti],
    range: b.range * TOWER_TIER_MUL.range[ti],
    cd: b.cd * TOWER_TIER_MUL.cd[ti],
    splash: (b.splash || 0) * TOWER_TIER_MUL.splash[ti],
    slow: b.slow ? Math.min(0.7, b.slow + TOWER_TIER_MUL.slowAdd[ti]) : 0,
    slowDur: b.slowDur || 0,
    chain: (b.chain || 0) + TOWER_TIER_MUL.chainAdd[ti]
  };
}
function towerTop(t){
  const th = t.tier === 3 ? 124 : 114;
  return { x: t.slot.x, y: t.slot.y + 26 - th * 0.82 };
}
function fireArcher(t, st, e, sl){
  const top = towerTop(t);
  const sx = top.x + rnd(-6, 6), sy = top.y + rnd(-4, 4);
  const dx = e.x - sx, dy = (e.y - e.h * 0.5) - sy, L = Math.hypot(dx, dy) || 1;
  t.aimx = dx / L; t.aimy = dy / L;
  game.projectiles.push({ kind: 'arrow', x: sx, y: sy, target: e, speed: 840, dmg: st.dmg, t: 0, lx: e.x, ly: e.y - e.h * 0.5, ang: Math.atan2(dy, dx) });
  fxGlow(sx, sy, 8, 34, 0.15, 'gold', 0.8);
}
function findTarget(slot, range, exclude){
  const r2 = range * range;
  let best = null, bd = -1;
  const en = game.enemies;
  for(let i = 0; i < en.length; i++){
    const e = en[i];
    if(e.dead) continue;
    if(dist2(e.x, e.y, slot.x, slot.y) > r2) continue;
    if(exclude && exclude.indexOf(e) >= 0) continue;
    if(e.d > bd){ bd = e.d; best = e; }
  }
  return best;
}
function tryBuild(slot, type){
  const def = TYPES[type];
  if(!def) return false;
  if(slot.tower){ return false; }
  if(game.gold < def.cost){ sfx('error'); toast('🪙 골드가 부족해요!'); return false; }
  game.gold -= def.cost;
  const t = { type, tier: 1, cd: 0.3, recoil: 0, invested: def.cost, slot, disabled: 0, aimx: 1, aimy: 0, pulse: 0.4 };
  slot.tower = t;
  game.towersBuilt++;
  game.score += 5;
  fxPuffs(slot.x, slot.y + 12, 5, 26, 18);
  fxRing(slot.x, slot.y + 8, 12, 62, 0.3, 'gold');
  sfx('build');
  addText(slot.x, slot.y - 70, def.name, '#ffe9b0', 19);
  game.buildMenu = null;
  return true;
}
function sellSelected(){
  const s = game.slots[game.selectedSlot];
  if(!s || !s.tower) return;
  const refund = Math.floor(s.tower.invested * 0.7);
  game.gold += refund;
  addText(s.x, s.y - 62, '+' + refund, '#ffe08a', 24);
  fxPuffs(s.x, s.y + 6, 5, 24, 18);
  sfx('sell');
  s.tower = null; game.selectedSlot = -1;
}
function doMerge(a, b){
  const ta = a.tower, tb = b.tower;
  if(!ta || !tb) return false;
  tb.tier += 1;
  tb.invested += ta.invested;
  tb.cd = 0.1; tb.recoil = 0.3; tb.pulse = 0.6;
  a.tower = null;
  if(game.selectedSlot === a.i) game.selectedSlot = b.i;
  game.score += 50 * tb.tier;
  const cy = b.y - 34;
  fxRing(b.x, cy, 16, 120, 0.45, 'gold');
  fxRing(b.x, cy, 8, 70, 0.35, 'white');
  fxGlow(b.x, cy, 40, 170, 0.5, 'gold', 0.95);
  fxSparks(b.x, cy, 16, 'gold', 260, 12);
  fxPuffs(b.x, b.y + 8, 6, 34, 20);
  shake(2.5 + tb.tier * 1.5, 0.28);
  sfx('merge');
  addText(b.x, b.y - 104, '★'.repeat(tb.tier) + ' ' + tb.tier + '성 합성!', '#ffe08a', 25);
  if(tb.tier === 3) banner('3성 달성!', TYPES[tb.type].name, 1.25, TYPES[tb.type].color);
  return true;
}
function moveTower(a, b){
  const t = a.tower; if(!t || b.tower) return false;
  b.tower = t; t.slot = b; a.tower = null; t.cd = Math.max(t.cd, 0.35); t.pulse = 0.3;
  if(game.selectedSlot === a.i) game.selectedSlot = b.i;
  fxPuffs(b.x, b.y + 10, 4, 22, 16);
  sfx('build', 0.4);
  return true;
}

/* ───────────────────────────── enemies ───────────────────────────── */
function spawnEnemy(type, hpMul, atDist){
  const def = ENEMIES[type];
  if(!def) return null;
  const img = IMG[def.img];
  const h = def.hgt;
  const w = img && img.width ? h * img.width / img.height : h;
  const e = {
    def, kind: type, hp: def.hp * hpMul, maxHp: def.hp * hpMul, d: atDist || 0, seg: 0,
    x: 0, y: 0, dirx: 1, diry: 0, t: rnd(0, 4), flash: 0,
    slow: 0, slowT: 0, stunT: 0, burnT: 0, burnDps: 0, burnTick: 0,
    dead: false, h, w, abilityT: def.boss ? 6 : 0, spawnT: 0.22
  };
  pathPos(e, e.d, e);
  game.enemies.push(e);
  if(def.boss){
    game.boss = e;
    banner('⚠ ' + def.name, 'BOSS 출현!', 2.1, '#ff7a5a');
    sfx('boss');
    shake(6, 0.5);
    fxGlow(e.x, e.y, 40, 300, 0.7, 'red', 0.9);
  }
  return e;
}
function damageEnemy(e, dmg, kind, opts){
  if(e.dead) return;
  const opt = opts || {};
  let d = dmg * (1 - (e.def.armor || 0));
  e.hp -= d;
  if(e.hp <= 0){ killEnemy(e, kind); return; }
  if(!opt.dot) e.flash = 1;
  if(!opt.silent && !opt.dot){
    const col = kind === 'ice' ? '#a8ecff' : kind === 'fire' ? '#ffb347' : kind === 'bolt' ? '#d7c4ff' : '#fff3c4';
    addText(e.x + rnd(-10, 10), e.y - e.h * 0.55 - rnd(0, 8), String(Math.max(1, Math.round(d))), col, kind === 'fire' ? 24 : 19);
  }
  if(!opt.silent) sfx(kind === 'ice' ? 'ice' : (kind === 'fire' ? 'hit' : 'hit'));
}
function applySlow(e, slow, dur){
  const sr = e.def.slowRes ? (1 - e.def.slowRes) : 1;
  const s = slow * sr;
  if(s >= e.slow || e.slowT <= 0){ e.slow = s; }
  e.slowT = Math.max(e.slowT, dur);
}
function killEnemy(e, kind){
  if(e.dead) return;
  e.dead = true;
  const eg = e.def.gold || 0;
  game.gold += eg; game.earned += eg; game.kills++; game.score += e.def.score;
  const cy = e.y - e.h * 0.5;
  fxCoins(e.x, cy, e.def.boss ? 10 : Math.min(6, 2 + Math.floor(eg / 12)), eg);
  fxPuffs(e.x, cy, e.def.boss ? 12 : 4, e.def.boss ? 70 : 22, e.def.boss ? 30 : 16);
  fxSparks(e.x, cy, e.def.boss ? 20 : 5, kind === 'ice' ? 'cyan' : (kind === 'fire' ? 'orange' : 'gold'), e.def.boss ? 300 : 150, 11);
  if(e.def.boss){
    game.boss = null;
    fxRing(e.x, cy, 30, 320, 0.6, 'orange');
    fxGlow(e.x, cy, 60, 420, 0.6, 'orange', 1);
    shake(11, 0.55);
    sfx('explode'); sfx('boss', 0.4);
    banner('BOSS 격파!', e.def.name + ' 처치', 1.8, '#ffb347');
    game.score += 300;
  } else {
    sfx('coin', 0.2);
  }
  if(e === game.boss) game.boss = null;
}
function escapeEnemy(e){
  const cost = e.def.lives;
  game.lives = Math.max(0, game.lives - cost);
  game.escaped++;
  game.flashRed = 1;
  shake(4 + cost, 0.35);
  sfx('error'); sfx('hit', 0.5);
  addText(game.pts[game.pts.length - 1].x - 30, game.pts[game.pts.length - 1].y - 50, '-' + cost + ' ♥', '#ff6a5a', 26);
  if(e === game.boss) game.boss = null;
  e.dead = true;
  if(game.lives <= 0 && state === 'play') defeat();
}

/* ───────────────────────────── skills ───────────────────────────── */
function castMeteor(x, y){
  if(!game || game.skills.meteor.cd > 0) return false;
  game.skills.meteor.cd = game.skills.meteor.max;
  sfx('meteor');
  for(let k = 0; k < 5; k++){
    const ang = rnd(0, TAU), rr = k === 0 ? 0 : rnd(22, 112);
    const tx = clamp(x + Math.cos(ang) * rr, 50, IMG_W - 50), ty = clamp(y + Math.sin(ang) * rr * 0.8, 60, IMG_H - 60);
    game.meteors.push({ x: tx, y: ty, t: -k * 0.13, dur: 0.5, r: 86, dmg: 155, stun: 1.0, done: false });
  }
  return true;
}
function castFreeze(){
  if(!game || game.skills.freeze.cd > 0) return false;
  game.skills.freeze.cd = game.skills.freeze.max;
  game.flashFrost = 1;
  sfx('freeze');
  let hit = 0;
  for(let i = 0; i < game.enemies.length; i++){
    const e = game.enemies[i];
    if(e.dead) continue;
    const fz = e.def.boss ? 1.4 : 3.4;
    e.stunT = Math.max(e.stunT, fz);
    if(e.def.boss) e.slowT = Math.max(e.slowT, 4); e.slow = Math.max(e.slow, 0.4);
    damageEnemy(e, 35, 'ice', { silent: true });
    fxGlow(e.x, e.y - e.h * 0.5, 20, e.h * 1.5, 0.4, 'cyan', 0.85);
    hit++;
  }
  for(let i = 0; i < 26; i++){
    const p = spawnP('snow', rnd(0, IMG_W), rnd(-20, 120), rnd(-16, 16), rnd(50, 110), rnd(0.8, 1.4), rnd(15, 26));
    p.drag = 0.3;
  }
  addText(IMG_W / 2, 200, hit > 0 ? '❄ 전체 빙결! ' + hit + '체' : '❄ 전체 빙결!', '#bdf1ff', 34);
  return true;
}

/* ───────────────────────────── update ───────────────────────────── */
function update(dt){
  if(!game) return;
  game.time += dt;
  game.flashRed = Math.max(0, game.flashRed - dt * 2.4);
  game.flashFrost = Math.max(0, game.flashFrost - dt * 1.6);
  if(game.flashGold > 0) game.flashGold = Math.max(0, game.flashGold - dt * 2.5);
  if(game.shakeT > 0){ game.shakeT = Math.max(0, game.shakeT - dt); if(game.shakeT <= 0) game.shakeMag = 0; }
  if(game.toast.t > 0) game.toast.t -= dt;
  if(game.banner.dur > 0){ game.banner.t += dt; }
  game.skills.meteor.cd = Math.max(0, game.skills.meteor.cd - dt);
  game.skills.freeze.cd = Math.max(0, game.skills.freeze.cd - dt);

  // ── waves
  if(game.waveState === 'countdown'){
    game.countdown -= dt;
    if(game.countdown <= 0) startWave();
  } else if(game.waveState === 'active'){
    game.waveTime += dt;
    const q = game.spawnQueue;
    while(q.length && q[0].t <= game.waveTime){
      const s = q.shift();
      spawnEnemy(s.type, s.hpMul);
    }
    if(q.length === 0 && game.enemies.length === 0){
      waveCleared();
      if(state !== 'play') return;
    }
  }

  // ── enemies
  const en = game.enemies;
  for(let i = 0; i < en.length; i++){
    const e = en[i];
    if(e.dead) continue;
    e.t += dt;
    if(e.spawnT > 0) e.spawnT -= dt;
    if(e.flash > 0) e.flash = Math.max(0, e.flash - dt * 6);
    if(e.slowT > 0) e.slowT = Math.max(0, e.slowT - dt);
    if(e.burnT > 0){
      e.burnT -= dt; e.burnTick -= dt;
      if(e.burnTick <= 0){
        e.burnTick = 0.45;
        damageEnemy(e, e.burnDps * 0.45, 'fire', { dot: true });
        spawnP('ember', e.x + rnd(-14, 14), e.y - rnd(10, e.h * 0.6), rnd(-10, 10), rnd(-50, -25), 0.45, rnd(10, 16), { c: 'orange' });
        if(e.dead) continue;
      }
    }
    if(e.def.boss){
      e.abilityT -= dt;
      if(e.abilityT <= 0 && !e.dead){
        e.abilityT = e.kind === 'orc' ? 8 : 6.5;
        if(e.kind === 'orc'){
          // 소환: 고블린 2마리
          for(let k = 0; k < 2; k++){
            const g = spawnEnemy('goblin', (1 + game.wave * 0.05) * game.map.hpMul * 1.1, Math.max(4, e.d - 30 - k * 26));
            if(g){ fxGlow(g.x, g.y, 12, 70, 0.35, 'purple', 0.8); }
          }
          fxRing(e.x, e.y, 20, 130, 0.4, 'purple');
          addText(e.x, e.y - e.h - 14, '전투 함성!', '#d7b0ff', 24);
        } else if(e.kind === 'dragon'){
          // 화염 브레스: 근처 타워 하나를 3.2초 마비
          let best = null, bd = 420 * 420;
          for(let k = 0; k < game.slots.length; k++){
            const sl = game.slots[k]; if(!sl.tower || sl.tower.disabled > 0) continue;
            const d2 = dist2(sl.x, sl.y, e.x, e.y);
            if(d2 < bd){ bd = d2; best = sl; }
          }
          if(best){
            const bp = { x: e.x, y: e.y - 40, x1: best.x, y1: best.y - 30, t: 0, dur: 0.55, kind: 'breath', slot: best };
            game.projectiles.push(bp);
            addText(e.x, e.y - e.h - 12, '화염 브레스!', '#ff9a55', 24);
            sfx('cannon', 0.4);
          }
        }
      }
    }
    if(e.stunT > 0){
      e.stunT = Math.max(0, e.stunT - dt);
      continue;
    }
    let sp = e.def.speed;
    if(e.slowT > 0) sp *= (1 - e.slow);
    e.d += sp * dt;
    if(e.d >= game.totalLen){
      escapeEnemy(e);
      if(state !== 'play') return;
      continue;
    }
    pathPos(e, e.d, e);
    if(e.dirx < -0.15) e.lookX = -1; else if(e.dirx > 0.15) e.lookX = 1;
  }
  // cleanup dead enemies
  if(game.enemies.length){
    let w = 0;
    for(let i = 0; i < en.length; i++){ if(!en[i].dead) en[w++] = en[i]; }
    en.length = w;
  }
  if(game.boss && game.boss.dead) game.boss = null;

  // ── towers
  for(let i = 0; i < game.slots.length; i++){
    const sl = game.slots[i], t = sl.tower;
    if(!t) continue;
    if(t.pulse > 0) t.pulse = Math.max(0, t.pulse - dt);
    if(t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt);
    if(t.disabled > 0){
      t.disabled -= dt;
      if(Math.random() < dt * 14){ spawnP('ember', sl.x + rnd(-18, 18), sl.y - rnd(10, 60), rnd(-12, 12), rnd(-55, -25), 0.5, rnd(12, 18), { c: 'orange' }); }
      if(t.disabled <= 0) addText(sl.x, sl.y - 74, '복구!', '#9ff29a', 20);
      continue;
    }
    t.cd -= dt;
    if(t.cd > 0) continue;
    const st = towerStats(t);
    if(t.type === 'archer'){
      const e1 = findTarget(sl, st.range, null);
      if(!e1) continue;
      const extra = t.tier === 3 ? findTarget(sl, st.range, [e1]) : null;
      fireArcher(t, st, e1, sl);
      if(extra) fireArcher(t, st, extra, sl);
      t.cd = st.cd; t.recoil = 0.16; sfx('arrow');
    } else if(t.type === 'mortar'){
      const e1 = findTarget(sl, st.range, null);
      if(!e1) continue;
      const top = towerTop(t);
      const lead = 0.62;
      const ex = clamp(e1.x + (e1.dirx || 0) * e1.def.speed * (e1.slowT > 0 ? 0.6 : 1) * lead, 20, IMG_W - 20);
      const ey = clamp(e1.y + (e1.diry || 0) * e1.def.speed * (e1.slowT > 0 ? 0.6 : 1) * lead, 20, IMG_H - 20);
      game.projectiles.push({ kind: 'shell', x: top.x, y: top.y, x0: top.x, y0: top.y, x1: ex, y1: ey, t: 0, dur: 0.78, dmg: st.dmg, r: st.splash, burn: t.tier === 3 });
      t.cd = st.cd; t.recoil = 0.3; sfx('cannon');
      fxGlow(top.x, top.y, 14, 52, 0.18, 'orange', 0.9);
      fxPuffs(top.x, top.y - 4, 2, 8, 14);
    } else if(t.type === 'ice'){
      const e1 = findTarget(sl, st.range, null);
      if(!e1) continue;
      const top = towerTop(t);
      game.projectiles.push({ kind: 'shard', x: top.x, y: top.y - 6, target: e1, speed: 780, dmg: st.dmg, r: st.splash, slow: st.slow, slowDur: st.slowDur, t: 0 });
      t.cd = st.cd; t.recoil = 0.18; sfx('ice');
      fxGlow(top.x, top.y, 12, 40, 0.2, 'cyan', 0.8);
    } else if(t.type === 'lightning'){
      const first = findTarget(sl, st.range, null);
      if(!first) continue;
      const top = towerTop(t);
      const hitList = [first];
      let cur = first;
      const maxT = 1 + st.chain;
      while(hitList.length < maxT){
        let nx = null, nd = 125 * 125;
        for(let k = 0; k < en.length; k++){
          const e = en[k];
          if(e.dead || hitList.indexOf(e) >= 0) continue;
          const d2 = dist2(e.x, e.y, cur.x, cur.y);
          if(d2 < nd){ nd = d2; nx = e; }
        }
        if(!nx) break;
        hitList.push(nx); cur = nx;
      }
      let px = top.x, py = top.y, dmg = st.dmg;
      for(let k = 0; k < hitList.length; k++){
        const e = hitList[k];
        const tx = e.x, ty = e.y - e.h * 0.45;
        addBolt(px, py, tx, ty);
        fxGlow(tx, ty, 10, 64, 0.22, 'purple', 0.9);
        fxSparks(tx, ty, 3, 'purple', 130, 9);
        damageEnemy(e, dmg, 'bolt');
        px = tx; py = ty; dmg *= 0.82;
      }
      t.cd = st.cd; t.recoil = 0.22; sfx('lightning');
      fxGlow(top.x, top.y, 10, 46, 0.2, 'purple', 0.85);
    }
  }

  // ── projectiles
  const pr = game.projectiles;
  for(let i = pr.length - 1; i >= 0; i--){
    const p = pr[i];
    let remove = false;
    if(p.kind === 'arrow' || p.kind === 'shard'){
      p.t += dt;
      const e = p.target;
      let tx, ty;
      if(p.kind === 'shard'){
        if(e && !e.dead){ tx = e.x; ty = e.y - e.h * 0.45; p.lx = tx; p.ly = ty; }
        else { tx = p.lx != null ? p.lx : p.x; ty = p.ly != null ? p.ly : p.y; }
      } else {
        if(e && !e.dead){ tx = e.x + rnd(-4, 4); ty = e.y - e.h * 0.5; p.lx = tx; p.ly = ty; }
        else { tx = p.lx != null ? p.lx : p.x; ty = p.ly != null ? p.ly : p.y; }
      }
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy) || 1;
      const step = p.speed * dt;
      p.ang = Math.atan2(dy, dx);
      if(d <= step + 10){
        p.x = tx; p.y = ty;
        remove = true;
        if(p.kind === 'arrow'){
          if(e && !e.dead){ damageEnemy(e, p.dmg, 'arrow'); fxSparks(tx, ty, 2, 'gold', 90, 8); }
        } else {
          // ice splash
          const R = p.r;
          for(let k = 0; k < en.length; k++){
            const q = en[k];
            if(q.dead) continue;
            if(dist2(q.x, q.y - q.h * 0.4, tx, ty) <= R * R){
              applySlow(q, p.slow, p.slowDur);
              damageEnemy(q, p.dmg, 'ice');
            }
          }
          fxGlow(tx, ty, 14, R * 2.1, 0.3, 'cyan', 0.75);
          fxRing(tx, ty, R * 0.3, R * 1.25, 0.3, 'cyan');
          fxSparks(tx, ty, 4, 'cyan', 110, 12, 'snow');
        }
      } else {
        p.x += dx / d * step; p.y += dy / d * step;
        if(p.t > 2.4) remove = true;
      }
    } else if(p.kind === 'shell'){
      p.t += dt;
      const k = clamp(p.t / p.dur, 0, 1);
      p.x = lerp(p.x0, p.x1, k);
      p.y = lerp(p.y0, p.y1, k) - 150 * 4 * k * (1 - k);
      p.ang = Math.atan2(lerp(p.y1, p.y0, k) - (150 * 4 * (1 - 2 * k)) / 1, lerp(p.x1, p.x0, k));
      if(Math.random() < dt * 26) spawnP('ember', p.x, p.y, rnd(-10, 10), rnd(-20, 0), 0.3, rnd(10, 15), { c: 'orange' });
      if(k >= 1){
        remove = true;
        const R = p.r;
        for(let k2 = 0; k2 < en.length; k2++){
          const q = en[k2];
          if(q.dead) continue;
          if(dist2(q.x, q.y - q.h * 0.35, p.x1, p.y1) <= (R + q.def.rad * 0.5) * (R + q.def.rad * 0.5)){
            damageEnemy(q, p.dmg, 'fire');
            if(p.burn && !q.dead){ q.burnT = 2.6; q.burnDps = Math.max(q.burnDps, 14); }
          }
        }
        fxExplosion(p.x1, p.y1, R, 'fire');
        fxGlow(p.x1, p.y1, R * 0.5, R * 2.2, 0.35, 'orange', 0.7);
        shake(2.2, 0.18);
        sfx('explode', 0.35);
        if(Math.random() < 0.5) fxSparks(p.x1, p.y1, 2, 'orange', 120, 10, 'ember');
      }
    } else if(p.kind === 'breath'){
      p.t += dt;
      const k = clamp(p.t / p.dur, 0, 1);
      p.x = lerp(p.x, p.x1, Math.min(1, dt * 9));
      p.y = lerp(p.y, p.y1, Math.min(1, dt * 9));
      if(k >= 1){
        remove = true;
        const sl = p.slot;
        if(sl && sl.tower){
          sl.tower.disabled = 3.2;
          fxExplosion(sl.x, sl.y - 20, 56, 'fire');
          fxGlow(sl.x, sl.y - 30, 30, 120, 0.4, 'orange', 0.9);
          addText(sl.x, sl.y - 84, '🔥 불탔다!', '#ff8f5a', 22);
          shake(2, 0.2);
        }
      }
    }
    if(remove){ pr[i] = pr[pr.length - 1]; pr.pop(); }
  }

  // ── meteors
  const mt = game.meteors;
  for(let i = mt.length - 1; i >= 0; i--){
    const m = mt[i];
    m.t += dt;
    if(m.t >= m.dur && !m.done){
      m.done = true;
      const R = m.r;
      for(let k = 0; k < en.length; k++){
        const q = en[k];
        if(q.dead) continue;
        if(dist2(q.x, q.y - q.h * 0.3, m.x, m.y) <= (R + q.def.rad * 0.4) * (R + q.def.rad * 0.4)){
          q.stunT = Math.max(q.stunT, q.def.boss ? 0.6 : m.stun);
          damageEnemy(q, m.dmg, 'fire');
          if(!q.dead){ q.burnT = Math.max(q.burnT, 2); q.burnDps = Math.max(q.burnDps, 10); }
        }
      }
      fxRing(m.x, m.y, R * 0.3, R * 2.1, 0.42, 'orange');
      fxRing(m.x, m.y, R * 0.15, R * 1.4, 0.3, 'white');
      fxGlow(m.x, m.y, R * 0.7, R * 2.8, 0.45, 'orange', 1);
      fxGlow(m.x, m.y, R * 0.3, R * 1.5, 0.3, 'red', 0.8);
      fxPuffs(m.x, m.y, 8, R * 0.65, 28);
      fxSparks(m.x, m.y - 6, 14, 'orange', 280, 14);
      fxSparks(m.x, m.y - 6, 6, 'white', 200, 20, 'ember');
      shake(7, 0.35);
      sfx('explode', 0.6);
    }
    if(m.t >= m.dur + 0.05){ mt.splice(i, 1); }
  }

  // ── bolts
  for(let i = game.bolts.length - 1; i >= 0; i--){
    game.bolts[i].life -= dt;
    if(game.bolts[i].life <= 0) game.bolts.splice(i, 1);
  }

  // ── particles
  const coinTx = S.goldPos.x / S.scale, coinTy = (S.goldPos.y - S.oy) / S.scale;
  for(let i = 0; i < MAX_P; i++){
    const p = P[i];
    if(!p.alive) continue;
    p.life -= dt;
    if(p.life <= 0){ p.alive = false; continue; }
    if(p.kind === 'coin'){
      const age = p.max - p.life;
      if(age < 0.28){
        p.vx *= Math.max(0, 1 - p.drag * dt); p.vy = p.vy * Math.max(0, 1 - p.drag * dt) + 260 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      } else {
        const k = Math.min(1, dt * (7 + age * 5));
        p.x += (coinTx - p.x) * k; p.y += (coinTy - p.y) * k;
        if(dist2(p.x, p.y, coinTx, coinTy) < 900){ p.alive = false; }
      }
      p.rot += dt * 9;
    } else {
      p.vy += p.grav * dt;
      if(p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= (p.kind === 'smoke' || p.kind === 'ember' ? 1 : f); }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if(p.grow) p.size += p.grow * dt;
      if(p.vr) p.rot += p.vr * dt;
      if(p.kind === 'snow') p.x += Math.sin((game.time + p.seed) * 3) * 18 * dt;
    }
  }
  // ── texts
  for(let i = 0; i < MAX_TXT; i++){
    const t = TXT[i];
    if(!t.alive) continue;
    t.life -= dt;
    if(t.life <= 0){ t.alive = false; continue; }
    t.t += dt;
  }
}

function startWave(){
  const idx = game.wave;
  const groups = WAVES[Math.min(idx, WAVES.length - 1)];
  const hpMul = game.map.hpMul * (1 + idx * 0.08);
  const q = [];
  for(let gi = 0; gi < groups.length; gi++){
    const g = groups[gi];
    for(let i = 0; i < g.count; i++) q.push({ t: g.delay + i * g.gap, type: g.type, hpMul });
  }
  q.sort((a, b) => a.t - b.t);
  game.spawnQueue = q;
  game.waveState = 'active';
  game.waveTime = 0;
  game.countdown = 0;
  sfx('wave');
  const isBoss = idx === 4 || idx === 9;
  banner('웨이브 ' + (idx + 1), isBoss ? 'BOSS 웨이브!' : (idx === 9 ? '최종 결전' : '막아내라!'), 1.4, isBoss ? '#ff8a5a' : '#ffd36b');
}
function setWaveEarly(){
  if(!game || game.waveState !== 'countdown') return;
  const bonus = Math.floor(game.countdown);
  if(bonus > 0){
    game.gold += bonus; game.earned += bonus;
    addText(game.pts[0].x + 220, game.pts[0].y - 60, '속전속결 +' + bonus, '#ffe08a', 24);
  }
  startWave();
}
function waveCleared(){
  const idx = game.wave;
  const bonus = 22 + idx * 6 + ((idx === 4 || idx === 9) ? 15 : 0);
  game.gold += bonus; game.earned += bonus; game.score += 100 + idx * 20;
  addText(IMG_W / 2, 210, '웨이브 ' + (idx + 1) + ' 클리어! +' + bonus + '🪙', '#ffe08a', 34);
  sfx('coin', 0.4); sfx('ui');
  if(idx >= WAVES.length - 1){ victory(); return; }
  game.wave = idx + 1;
  game.waveState = 'countdown';
  game.countdown = 12;
  if(game.wave === 4 || game.wave === 9) toast('⚠ 다음 웨이브는 BOSS!');
  else toast('웨이브 ' + (game.wave + 1) + ' 준비 — 지금 시작하면 보너스!');
}
function victory(){
  state = 'victory'; paused = false;
  game.score += game.lives * 25 + 500;
  game.resultRank = game.lives >= 17 ? 'S' : game.lives >= 12 ? 'A' : game.lives >= 6 ? 'B' : 'C';
  game.newBest = saveBestIfNeeded();
  computeOverlayBtns();
  sfx('win');
  setBgmDuck(0.25);
  for(let i = 0; i < 3; i++) setTimeout(() => { if(state === 'victory'){ fxSparks(rnd(300, 1000), rnd(150, 420), 10, 'gold', 260, 14); } }, 120 * i);
}
function defeat(){
  state = 'defeat'; paused = false;
  game.newBest = saveBestIfNeeded();
  computeOverlayBtns();
  sfx('lose');
  setBgmDuck(0.25);
}
function computeOverlayBtns(){
  const cx = S.W / 2, cy = S.H / 2;
  if(state === 'victory' || state === 'defeat'){
    const bw = S.phone ? 140 : 176, bh = S.phone ? 42 : 52, gap = 12;
    S.overlayBtns = [
      { id: 'retry', x: cx - bw - gap / 2, y: cy + (S.phone ? 56 : 82), w: bw, h: bh, label: '다시 도전' },
      { id: 'title', x: cx + gap / 2, y: cy + (S.phone ? 56 : 82), w: bw, h: bh, label: '타이틀' }
    ];
  } else if(paused){
    const bw = S.phone ? 190 : 236, bh = S.phone ? 38 : 46, gap = S.phone ? 8 : 10;
    const y0 = cy - (S.phone ? 40 : 44);
    S.overlayBtns = [
      { id: 'resume', x: cx - bw / 2, y: y0, w: bw, h: bh, label: '계속하기' },
      { id: 'restart', x: cx - bw / 2, y: y0 + bh + gap, w: bw, h: bh, label: '다시 시작' },
      { id: 'title', x: cx - bw / 2, y: y0 + (bh + gap) * 2, w: bw, h: bh, label: '타이틀' }
    ];
  } else S.overlayBtns = [];
}

function addBolt(x1, y1, x2, y2){
  const pts = [{ x: x1, y: y1 }];
  const n = 5;
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const nx = -dy / L, ny = dx / L;
  for(let i = 1; i < n; i++){
    const k = i / n;
    const jit = rnd(-16, 16) * (i === n - 1 ? 0.3 : 1);
    pts.push({ x: x1 + dx * k + nx * jit, y: y1 + dy * k + ny * jit });
  }
  pts.push({ x: x2, y: y2 });
  game.bolts.push({ pts, life: 0.2, max: 0.2 });
}

/* ───────────────────────────── background bake ───────────────────────────── */
function bakeBg(){
  bgCanvas.width = Math.round(S.W * S.dpr);
  bgCanvas.height = Math.round(S.H * S.dpr);
  const x = bgCanvas.getContext('2d');
  x.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  x.fillStyle = '#0d0811'; x.fillRect(0, 0, S.W, S.H);
  if(state === 'title' || state === 'load' || !game) return;
  const img = IMG[game.map.bg];
  if(!img || !img.width) return;
  const sc = S.scale, oy = S.oy;
  // field background (cover mapping)
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, oy, IMG_W * sc, IMG_H * sc);
  // dark bands on the non-map area (tablets)
  if(oy > 1){
    x.fillStyle = '#0d0811'; x.fillRect(0, 0, S.W, oy); x.fillRect(0, oy + IMG_H * sc, S.W, S.H - (oy + IMG_H * sc));
  }
  // world coords for pads & chevrons
  x.save(); x.translate(0, oy); x.scale(sc, sc);
  // slot pads
  for(let i = 0; i < game.slots.length; i++){
    const sl = game.slots[i];
    x.beginPath(); x.ellipse(sl.x, sl.y + 12, 34, 15, 0, 0, TAU); x.fillStyle = 'rgba(0,0,0,0.38)'; x.fill();
    x.beginPath(); x.arc(sl.x, sl.y, 29, 0, TAU); x.fillStyle = 'rgba(30,20,12,0.42)'; x.fill();
    x.lineWidth = 3; x.strokeStyle = 'rgba(255,214,130,0.62)'; x.stroke();
    x.beginPath(); x.arc(sl.x, sl.y, 20, 0, TAU); x.lineWidth = 1.6; x.strokeStyle = 'rgba(255,214,130,0.32)'; x.stroke();
    for(let k = 0; k < 4; k++){
      const a = k * Math.PI / 2 + Math.PI / 4;
      x.beginPath(); x.moveTo(sl.x + Math.cos(a) * 23, sl.y + Math.sin(a) * 23);
      x.lineTo(sl.x + Math.cos(a) * 29, sl.y + Math.sin(a) * 29);
      x.lineWidth = 2.4; x.strokeStyle = 'rgba(255,232,180,0.7)'; x.stroke();
    }
  }
  // path direction chevrons
  const total = game.totalLen;
  for(let d = 70; d < total - 30; d += 118){
    const e = { seg: 0 };
    const p = pathPos(e, d, {});
    const ang = Math.atan2(p.diry, p.dirx);
    x.save(); x.translate(p.x, p.y); x.rotate(ang);
    x.beginPath(); x.moveTo(-9, -10); x.lineTo(4, 0); x.lineTo(-9, 10); x.lineWidth = 4;
    x.strokeStyle = 'rgba(255,245,220,0.34)'; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke();
    x.restore();
  }
  x.restore();
  // readability vignette gradients (baked once)
  const gTop = x.createLinearGradient(0, 0, 0, Math.min(S.H * 0.22, 110));
  gTop.addColorStop(0, 'rgba(6,4,9,0.55)'); gTop.addColorStop(1, 'rgba(6,4,9,0)');
  x.fillStyle = gTop; x.fillRect(0, 0, S.W, Math.min(S.H * 0.22, 110));
  const gBot = x.createLinearGradient(0, S.H - Math.min(S.H * 0.28, 130), 0, S.H);
  gBot.addColorStop(0, 'rgba(6,4,9,0)'); gBot.addColorStop(1, 'rgba(6,4,9,0.6)');
  x.fillStyle = gBot; x.fillRect(0, S.H - Math.min(S.H * 0.28, 130), S.W, Math.min(S.H * 0.28, 130));
}

/* ───────────────────────────── drawing helpers ───────────────────────────── */
function rr(x, y, w, h, r){
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function card(x, y, w, h, bg, border, bw, r){
  rr(x, y, w, h, r != null ? r : 9);
  if(bg){ ctx.fillStyle = bg; ctx.fill(); }
  if(border){ ctx.lineWidth = bw || 1.5; ctx.strokeStyle = border; ctx.stroke(); }
}
function txt(s, x, y, font, fill, align, stroke, lw){
  ctx.font = font; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  if(stroke){ ctx.lineWidth = lw || 3; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y); }
  ctx.fillStyle = fill; ctx.fillText(s, x, y);
}
function heart(cx, cy, s, fill){
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.92);
  ctx.bezierCurveTo(cx - s * 1.25, cy + s * 0.05, cx - s * 1.0, cy - s * 0.95, cx, cy - s * 0.35);
  ctx.bezierCurveTo(cx + s * 1.0, cy - s * 0.95, cx + s * 1.25, cy + s * 0.05, cx, cy + s * 0.92);
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}
function glowSprite(name, x, y, size, alpha){
  const img = IMG[name]; if(!img || !img.width) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
  ctx.globalAlpha = 1;
}

/* ───────────────────────────── world render ───────────────────────────── */
function renderWorld(){
  const sc = S.scale, oy = S.oy;
  // base background (baked map)
  ctx.drawImage(bgCanvas, 0, 0, S.W, S.H);

  // shake
  let shx = 0, shy = 0;
  if(game.shakeT > 0){ const k = game.shakeT / game.shakeDur; shx = rnd(-1, 1) * game.shakeMag * k; shy = rnd(-1, 1) * game.shakeMag * k; }

  ctx.save();
  ctx.translate(shx, oy + shy);
  ctx.scale(sc, sc);
  const time = game.time;

  // ── under-tower overlays: selected range, build highlights, merge targets
  const sel = game.selectedSlot >= 0 ? game.slots[game.selectedSlot] : null;
  if(sel && sel.tower){
    const st = towerStats(sel.tower);
    ctx.beginPath(); ctx.arc(sel.x, sel.y, st.range, 0, TAU);
    ctx.fillStyle = 'rgba(255,236,180,0.10)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,236,180,0.75)'; ctx.setLineDash([12, 9]); ctx.stroke(); ctx.setLineDash([]);
  }
  if(game.targeting === 'meteor'){
    // subtle ring on hover position (desktop)
    if(game.hoverX > 0){
      ctx.beginPath(); ctx.arc(game.hoverX, game.hoverY, 130, 0, TAU);
      ctx.fillStyle = 'rgba(255,140,60,0.14)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,170,90,0.85)'; ctx.setLineDash([14, 10]); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(game.hoverX - 18, game.hoverY); ctx.lineTo(game.hoverX + 18, game.hoverY);
      ctx.moveTo(game.hoverX, game.hoverY - 18); ctx.lineTo(game.hoverX, game.hoverY + 18);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,220,170,0.9)'; ctx.stroke();
    }
  }
  if(game.buildType && !game.dragging){
    const pulse = 0.55 + 0.35 * Math.sin(time * 6);
    for(let i = 0; i < game.slots.length; i++){
      const sl = game.slots[i];
      if(sl.tower) continue;
      ctx.beginPath(); ctx.arc(sl.x, sl.y, 33, 0, TAU);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,224,140,' + pulse.toFixed(2) + ')'; ctx.stroke();
    }
  }
  if(game.dragging){
    const from = game.slots[game.dragging.fromSlot];
    const ft = from.tower;
    if(ft){
      const pulse = 0.6 + 0.4 * Math.sin(time * 10);
      for(let i = 0; i < game.slots.length; i++){
        const sl = game.slots[i]; if(sl === from) continue;
        const d = Math.hypot(sl.x - game.dragging.mx, sl.y - game.dragging.my);
        if(sl.tower && sl.tower.type === ft.type && sl.tower.tier === ft.tier && ft.tier < 3){
          const near = d < 96;
          ctx.beginPath(); ctx.arc(sl.x, sl.y - 20, 52, 0, TAU);
          ctx.lineWidth = near ? 6 : 3.5; ctx.strokeStyle = near ? 'rgba(255,232,150,' + pulse.toFixed(2) + ')' : 'rgba(255,224,140,0.5)'; ctx.stroke();
          ctx.fillStyle = 'rgba(255,220,120,' + (near ? 0.2 : 0.08) + ')'; ctx.fill();
        } else if(!sl.tower && d < 96){
          ctx.beginPath(); ctx.arc(sl.x, sl.y, 34, 0, TAU);
          ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(150,255,170,' + pulse.toFixed(2) + ')'; ctx.stroke();
        }
      }
    }
  }

  // ── portals
  drawPortal(game.pts[0].x, game.pts[0].y, 'purple', 0.55, time);
  drawPortal(game.pts[game.pts.length - 1].x, game.pts[game.pts.length - 1].y, 'red', 1.0, time);

  // ── enemies (sorted by y)
  const en = game.enemies;
  if(en.length > 1) en.sort((a, b) => a.y - b.y);
  for(let i = 0; i < en.length; i++) drawEnemy(en[i]);

  // ── towers (sorted by slot y)
  const towers = [];
  for(let i = 0; i < game.slots.length; i++){ if(game.slots[i].tower) towers.push(game.slots[i]); }
  towers.sort((a, b) => a.y - b.y);
  for(let i = 0; i < towers.length; i++) drawTowerObj(towers[i], towers[i].tower, 1, time);

  // ── projectiles
  const pr = game.projectiles;
  for(let i = 0; i < pr.length; i++) drawProjectile(pr[i]);

  // ── bolts
  for(let i = 0; i < game.bolts.length; i++){
    const b = game.bolts[i]; const k = b.life / b.max;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.pts[0].x, b.pts[0].y);
    for(let j = 1; j < b.pts.length; j++) ctx.lineTo(b.pts[j].x, b.pts[j].y);
    ctx.globalAlpha = k * 0.55; ctx.lineWidth = 12; ctx.strokeStyle = '#9cc2ff'; ctx.stroke();
    ctx.globalAlpha = k; ctx.lineWidth = 4; ctx.strokeStyle = '#f2fbff'; ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // ── meteors falling
  for(let i = 0; i < game.meteors.length; i++){
    const m = game.meteors[i];
    if(m.t < 0){ // warning ring before falling
      const wp = clamp(1 + m.t / 0.35, 0, 1);
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(time * 20);
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * (0.9 + 0.1 * wp), 0, TAU);
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffb066'; ctx.stroke();
      ctx.globalAlpha = 1;
      continue;
    }
    if(m.t < m.dur){
      const p = m.t / m.dur;
      const mx = lerp(m.x + 200, m.x, p), my = lerp(m.y - 480, m.y, p);
      const img = IMG.fx_meteor;
      if(img && img.width){
        const sz = 150;
        ctx.save(); ctx.translate(mx, my); ctx.rotate(-0.35);
        ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      }
      glowSprite('glow_orange', mx, my, 150, 0.8);
      if(Math.random() < 0.7) spawnP('spark', mx + rnd(-10, 10), my + rnd(-10, 10), rnd(-40, 40), rnd(-40, 20), 0.3, rnd(8, 16), { c: 'orange' });
    }
  }

  // ── particles
  drawParticles();

  // ── floating texts
  for(let i = 0; i < MAX_TXT; i++){
    const t = TXT[i]; if(!t.alive) continue;
    const p = 1 - t.life / t.max;
    const y = t.y0 - 40 * (1 - (1 - p) * (1 - p));
    ctx.globalAlpha = p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3);
    txt(t.text, t.x, y, '700 ' + t.size + 'px ' + F_UI, t.color, 'center', 'rgba(18,8,10,0.9)', 4);
    ctx.globalAlpha = 1;
  }

  // ── drag ghost
  if(game.dragging){
    const from = game.slots[game.dragging.fromSlot];
    if(from && from.tower){
      const sl = { x: game.dragging.mx, y: game.dragging.my };
      drawTowerAt(sl, from.tower, 0.92, time, true);
    }
  }
  ctx.restore();

  // ── screen overlays (frost / hurt) in CSS space
  if(game.flashFrost > 0.01){ ctx.globalAlpha = Math.min(1, game.flashFrost) * 0.9; ctx.drawImage(IMG.frost, 0, 0, S.W, S.H); ctx.globalAlpha = 1; }
  if(game.flashRed > 0.01){ ctx.globalAlpha = Math.min(1, game.flashRed) * 0.8; ctx.drawImage(IMG.vred, 0, 0, S.W, S.H); ctx.globalAlpha = 1; }
}

function drawPortal(x, y, color, strength, time){
  const pulse = 0.75 + 0.25 * Math.sin(time * (color === 'red' ? 4.5 : 2.5));
  glowSprite('glow_' + color, x, y - 14, 130 * strength, (0.45 + 0.25 * pulse) * strength);
  ctx.beginPath(); ctx.arc(x, y, 34 + 3 * pulse, 0, TAU);
  ctx.lineWidth = 4; ctx.strokeStyle = color === 'red' ? 'rgba(255,110,85,' + (0.75 * strength).toFixed(2) + ')' : 'rgba(190,150,255,' + (0.6 * strength).toFixed(2) + ')';
  ctx.setLineDash([16, 10]); ctx.lineDashOffset = -time * 40; ctx.stroke(); ctx.setLineDash([]);
  if(color === 'red'){
    ctx.beginPath(); ctx.arc(x, y, 20, 0, TAU); ctx.fillStyle = 'rgba(255,90,70,' + (0.16 * pulse).toFixed(2) + ')'; ctx.fill();
  }
}
function drawEnemy(e){
  const def = e.def, img = IMG[def.img];
  if(!img || !img.width) return;
  const h = e.h, w = e.w;
  const fly = !!def.flying;
  // shadow
  const sh = IMG.shadow;
  const sw = w * 0.85, shh = Math.max(9, w * 0.28);
  ctx.globalAlpha = fly ? 0.26 : 0.4;
  ctx.drawImage(sh, e.x - sw / 2, e.y - shh / 2 + 3, sw, shh);
  ctx.globalAlpha = 1;
  // bob / tilt
  let bob, rot;
  if(def.boss){ bob = fly ? Math.sin(e.t * 3.2) * 7 - 30 : -Math.abs(Math.sin(e.t * 4)) * 3; rot = Math.sin(e.t * 3.2) * 0.045; }
  else if(fly){ bob = Math.sin(e.t * 8) * 5 - 26; rot = Math.sin(e.t * 8) * 0.08; }
  else { bob = -Math.abs(Math.sin(e.t * 9)) * 2.6; rot = Math.sin(e.t * 9) * 0.045; }
  if(e.stunT > 0){ bob *= 0.3; }
  const sp = e.spawnT > 0 ? 0.75 + 0.25 * (1 - e.spawnT / 0.22) : 1;
  const look = e.lookX != null ? e.lookX : 1;
  ctx.save();
  ctx.translate(e.x, e.y + bob + (fly ? -6 : 3));
  ctx.scale(look * sp, sp);
  ctx.rotate(rot * look);
  const dx = -w / 2, dy = -h, dw = w, dh = h + 2;
  ctx.drawImage(img, dx, dy, dw, dh);
  if(e.flash > 0 && TINT[def.img]){
    ctx.globalAlpha = Math.min(1, e.flash) * 0.85;
    ctx.drawImage(TINT[def.img], dx, dy, dw, dh);
    ctx.globalAlpha = 1;
  }
  if(e.stunT > 0 && TINT_C[def.img]){
    ctx.globalAlpha = 0.5;
    ctx.drawImage(TINT_C[def.img], dx, dy, dw, dh);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // status icons
  const topY = e.y + bob - h - 8;
  if(e.stunT > 0){
    const sn = IMG.snow; const s = 22 + Math.sin(e.t * 6) * 2;
    if(sn && sn.width) ctx.drawImage(sn, e.x - s / 2, topY - 10 - s / 2, s, s);
  } else if(e.slowT > 0){
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 4, w * 0.42, w * 0.14, 0, 0, TAU);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(120,225,255,0.75)'; ctx.stroke();
  }
  // hp bar (non boss)
  if(!def.boss && e.hp < e.maxHp && e.hp > 0){
    const bw = clamp(w * 0.95, 28, 84), bh = 6;
    const bx = e.x - bw / 2, by = e.y + bob - h - 6;
    const ratio = clamp(e.hp / e.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(10,6,12,0.82)'; ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
    ctx.fillStyle = ratio > 0.5 ? '#7ce06a' : ratio > 0.25 ? '#ffd24a' : '#ff5a4a';
    ctx.fillRect(bx, by, bw * ratio, bh);
  }
}
function drawTowerObj(sl, t, alpha, time, ghost){
  drawTowerAt(sl, t, alpha, time, ghost);
}
function drawTowerAt(sl, t, alpha, time, ghost){
  const def = TYPES[t.type];
  const tier3 = t.tier === 3;
  const img = IMG['tower_' + t.type + (tier3 ? '_3' : '')];
  if(!img || !img.width) return;
  const th = tier3 ? 124 : 114;
  const w = th * img.width / img.height;
  const baseY = sl.y + 26;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3 + sl.i);
  // aura (tier >= 2)
  if(t.tier >= 2 && !ghost){
    glowSprite(def.glow, sl.x, baseY - th * 0.5, th * (t.tier === 3 ? 2.2 : 1.8), (t.tier === 3 ? 0.42 : 0.26) + 0.08 * pulse);
  }
  // disabled (burned) tint
  if(t.disabled > 0 && !ghost){
    ctx.globalAlpha = 0.45; ctx.drawImage(img, sl.x - w / 2, baseY - th, w, th); ctx.globalAlpha = 1;
    glowSprite('glow_orange', sl.x, baseY - th * 0.45, th * 1.1, 0.55 + 0.2 * pulse);
  } else {
    // firing recoil squash / pulse
    let sc = 1, dy = 0;
    if(t.pulse > 0 && !ghost){ const k = Math.sin(Math.min(1, t.pulse * 2.2) * Math.PI); sc = 1 + 0.06 * k; dy = -4 * k; }
    ctx.globalAlpha = alpha;
    if(sc !== 1){
      ctx.save(); ctx.translate(sl.x, baseY + dy); ctx.scale(sc, sc);
      ctx.drawImage(img, -w / 2, -th, w, th); ctx.restore();
    } else {
      ctx.drawImage(img, sl.x - w / 2, baseY - th + dy, w, th);
    }
    ctx.globalAlpha = 1;
  }
  // muzzle flash on fire
  if(t.recoil > 0 && !ghost){
    const top = towerTop(t);
    glowSprite(def.glow, top.x + t.aimx * 10, top.y, 56, Math.min(1, t.recoil * 5));
  }
  // tier stars
  if(!ghost){
    const sz = t.tier === 3 ? 20 : 17;
    const sy = baseY - th - 3;
    const s = '★'.repeat(t.tier);
    txt(s, sl.x, sy, '700 ' + sz + 'px ' + F_UI, t.tier === 3 ? '#ffe27a' : '#ffd98a', 'center', 'rgba(22,10,8,0.9)', 4);
    if(t.tier === 3){
      // rotating ring rune
      const rg = IMG.ring;
      if(rg && rg.width){
        ctx.save(); ctx.translate(sl.x, baseY - th * 0.45); ctx.rotate(time * 0.9);
        ctx.globalAlpha = 0.4 + 0.2 * pulse;
        ctx.drawImage(rg, -th * 0.62, -th * 0.62, th * 1.24, th * 1.24);
        ctx.restore(); ctx.globalAlpha = 1;
      }
    }
  }
}
function drawProjectile(p){
  if(p.kind === 'arrow'){
    const a = p.ang || 0;
    const ux = Math.cos(a), uy = Math.sin(a);
    ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x - ux * 22, p.y - uy * 22); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(p.x + ux * 7, p.y + uy * 7); ctx.lineTo(p.x - ux * 1 + uy * 5, p.y - uy * 1 - ux * 5); ctx.lineTo(p.x - ux * 1 - uy * 5, p.y - uy * 1 + ux * 5); ctx.closePath();
    ctx.fillStyle = '#fff6d8'; ctx.fill();
    glowSprite('glow_gold', p.x, p.y, 26, 0.5);
  } else if(p.kind === 'shard'){
    const a = p.ang || 0;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
    glowSprite('glow_cyan', 0, 0, 44, 0.75);
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(0, -6); ctx.lineTo(-11, 0); ctx.lineTo(0, 6); ctx.closePath();
    ctx.fillStyle = '#d6f7ff'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#5ec9ef'; ctx.stroke();
    ctx.restore();
  } else if(p.kind === 'shell'){
    glowSprite('glow_orange', p.x, p.y, 56, 0.9);
    ctx.beginPath(); ctx.arc(p.x, p.y, 10, 0, TAU); ctx.fillStyle = '#ffcf6a'; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#b54a12'; ctx.stroke();
  } else if(p.kind === 'breath'){
    const img = IMG.fx_meteor;
    const a = Math.atan2(p.y1 - p.y, p.x1 - p.x);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a + 0.5);
    if(img && img.width) ctx.drawImage(img, -34, -34, 68, 68);
    ctx.restore();
    glowSprite('glow_orange', p.x, p.y, 80, 0.8);
  }
}
function drawParticles(){
  for(let i = 0; i < MAX_P; i++){
    const p = P[i]; if(!p.alive) continue;
    const k = p.life / p.max;
    if(p.kind === 'glow'){
      const img = IMG['glow_' + p.color] || IMG.glow_white;
      if(!img || !img.width) continue;
      ctx.globalAlpha = Math.max(0, k) * p.alpha;
      ctx.drawImage(img, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      ctx.globalAlpha = 1;
    } else if(p.kind === 'ring'){
      const img = IMG.ring; if(!img || !img.width) continue;
      if(p.color !== 'white'){
        const gimg = IMG['glow_' + p.color];
        if(gimg && gimg.width){ ctx.globalAlpha = k * 0.55; const s = p.size * 1.5; ctx.drawImage(gimg, p.x - s / 2, p.y - s / 2, s, s); }
      }
      ctx.globalAlpha = k * 0.95;
      ctx.drawImage(img, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      ctx.globalAlpha = 1;
    } else if(p.kind === 'spark'){
      const img = IMG.spark;
      ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.drawImage(img, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.globalAlpha = 1;
    } else if(p.kind === 'ember'){
      const img = IMG['glow_' + p.color] || IMG.glow_orange;
      ctx.globalAlpha = k * 0.9;
      ctx.drawImage(img, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      ctx.globalAlpha = 1;
    } else if(p.kind === 'smoke'){
      const img = IMG.puff; if(!img || !img.width) continue;
      ctx.globalAlpha = Math.min(1, k * 1.6) * p.alpha;
      ctx.drawImage(img, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      ctx.globalAlpha = 1;
    } else if(p.kind === 'snow'){
      const img = IMG.snow; if(!img || !img.width) continue;
      ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.seed);
      ctx.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore(); ctx.globalAlpha = 1;
    } else if(p.kind === 'coin'){
      const img = IMG.coin; if(!img || !img.width) continue;
      const sx = Math.max(0.25, Math.abs(Math.cos(p.rot)));
      ctx.globalAlpha = k < 0.25 ? k / 0.25 : 1;
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(sx, 1);
      ctx.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }
}

/* ───────────────────────────── HUD render ───────────────────────────── */
function drawTopHud(){
  const y = S.topY, h = S.topH, cy = y + h / 2;
  // background strip (baked gradient)
  if(topStrip && topStrip.height) ctx.drawImage(topStrip, 0, 0, S.W, topStrip.height);
  // left stats pill
  const fs = S.phone ? 17 : 21, fsm = S.phone ? 14 : 17;
  ctx.font = '700 ' + fs + 'px ' + F_UI;
  const gs = game || { gold: 0, lives: 0, wave: 0 };
  const goldStr = String(gs.gold);
  const wGold = ctx.measureText(goldStr).width;
  const liveStr = String(gs.lives);
  const wLive = ctx.measureText(liveStr).width;
  const waveStr = 'W ' + Math.min(WAVES.length, (gs.wave || 0) + 1) + '/' + WAVES.length;
  ctx.font = '700 ' + fsm + 'px ' + F_UI;
  const wWave = ctx.measureText(waveStr).width;
  const coinS = S.phone ? 18 : 22;
  const pillH = S.phone ? 30 : 38;
  const pillW = 8 + coinS + 4 + wGold + 14 + 16 + 4 + wLive + 12 + wWave + 10;
  card(7, cy - pillH / 2, pillW, pillH, 'rgba(14,9,16,0.74)', 'rgba(255,214,130,0.28)', 1.2, pillH / 2);
  let x = 7 + 8;
  if(IMG.coin && IMG.coin.width) ctx.drawImage(IMG.coin, x, cy - coinS / 2, coinS, coinS);
  x += coinS + 4;
  txt(goldStr, x, cy + 1, '700 ' + fs + 'px ' + F_UI, '#ffe08a', 'left', 'rgba(20,10,8,0.8)', 3);
  x += wGold + 14;
  heart(x + 8, cy, 8.5, '#ff6a5a');
  x += 16 + 4;
  txt(liveStr, x, cy + 1, '700 ' + fs + 'px ' + F_UI, gs.lives <= 5 ? '#ff7b6b' : '#fff1e0', 'left', 'rgba(20,10,8,0.8)', 3);
  x += wLive + 12;
  txt(waveStr, x, cy + 1, '700 ' + fsm + 'px ' + F_UI, '#ffd98a', 'left', 'rgba(20,10,8,0.8)', 3);
  S._leftPillEnd = 7 + pillW;

  // right buttons
  for(const b of S.topBtns){
    const bx = b.x, by = b.y, bs = b.w, bc = by + bs / 2;
    card(bx, by, bs, bs, 'rgba(14,9,16,0.74)', 'rgba(255,214,130,0.28)', 1.2, 9);
    ctx.strokeStyle = '#ffe6b0'; ctx.fillStyle = '#ffe6b0'; ctx.lineWidth = S.phone ? 2.2 : 2.8; ctx.lineCap = 'round';
    if(b.id === 'pause'){
      if(paused){ // play triangle
        ctx.beginPath(); ctx.moveTo(bx + bs * 0.38, by + bs * 0.28); ctx.lineTo(bx + bs * 0.7, bc); ctx.lineTo(bx + bs * 0.38, by + bs * 0.72); ctx.closePath(); ctx.fill();
      } else {
        const pw = bs * 0.11, ph = bs * 0.42;
        ctx.fillRect(bx + bs * 0.36 - pw / 2, by + bs * 0.29, pw, ph);
        ctx.fillRect(bx + bs * 0.64 - pw / 2, by + bs * 0.29, pw, ph);
      }
    } else if(b.id === 'speed'){
      const two = game && game.speed === 2;
      txt(two ? '2×' : '1×', bx + bs / 2, bc + 1, '700 ' + Math.round(bs * 0.44) + 'px ' + F_PIX, two ? '#ffb347' : '#ffe6b0', 'center');
      if(two){ ctx.lineWidth = 1.6; ctx.strokeStyle = 'rgba(255,179,71,0.9)'; rr(bx + 1, by + 1, bs - 2, bs - 2, 8); ctx.stroke(); }
    } else if(b.id === 'mute'){
      const sx = bx + bs * 0.2, sy = bc - bs * 0.1;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + bs * 0.14, sy); ctx.lineTo(sx + bs * 0.32, bc - bs * 0.26); ctx.lineTo(sx + bs * 0.32, bc + bs * 0.26); ctx.lineTo(sx + bs * 0.14, bc + bs * 0.3); ctx.lineTo(sx, bc + bs * 0.3); ctx.closePath(); ctx.fill();
      if(muted){
        ctx.lineWidth = 2.4; ctx.strokeStyle = '#ff8a7a';
        ctx.beginPath(); ctx.moveTo(bx + bs * 0.62, bc - bs * 0.16); ctx.lineTo(bx + bs * 0.82, bc + bs * 0.16);
        ctx.moveTo(bx + bs * 0.82, bc - bs * 0.16); ctx.lineTo(bx + bs * 0.62, bc + bs * 0.16); ctx.stroke();
      } else {
        ctx.lineWidth = 2; ctx.strokeStyle = '#ffe6b0';
        ctx.beginPath(); ctx.arc(bx + bs * 0.5, bc, bs * 0.16, -0.8, 0.8); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx + bs * 0.5, bc, bs * 0.28, -0.8, 0.8); ctx.stroke();
      }
    } else if(b.id === 'full'){
      const m = bs * 0.24, L = bs * 0.22;
      ctx.lineWidth = S.phone ? 2.2 : 2.8;
      const corners = [[bx + m, by + m, 1, 1], [bx + bs - m, by + m, -1, 1], [bx + m, by + bs - m, 1, -1], [bx + bs - m, by + bs - m, -1, -1]];
      for(const c of corners){
        ctx.beginPath(); ctx.moveTo(c[0] + c[2] * L, c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + c[3] * L); ctx.stroke();
      }
    }
  }

  // center area
  const cx = S.W / 2;
  const availL = S._leftPillEnd + 8, availR = S.topBtns[S.topBtns.length - 1].x - 8;
  const cw = availR - availL;
  if(game && game.boss && !game.boss.dead){
    const e = game.boss;
    const bw = Math.min(cw > 260 ? 300 : cw, S.phone ? 220 : 320), bh = S.phone ? 10 : 13;
    const bx = cx - bw / 2, by = cy - 2;
    // keep inside center area
    const bxx = clamp(bx, availL, availR - bw);
    txt('☠ ' + e.def.name, bxx + bw / 2, by - 10, '700 ' + (S.phone ? 12 : 15) + 'px ' + F_UI, '#ffb3a0', 'center', 'rgba(20,8,8,0.9)', 3);
    ctx.fillStyle = 'rgba(12,6,10,0.85)'; ctx.fillRect(bxx - 2, by - 2, bw + 4, bh + 4);
    const ratio = clamp(e.hp / e.maxHp, 0, 1);
    ctx.fillStyle = '#ff5a44'; ctx.fillRect(bxx, by, bw * ratio, bh);
    ctx.fillStyle = 'rgba(255,190,170,0.45)'; ctx.fillRect(bxx, by, bw * ratio, bh * 0.4);
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,200,150,0.6)'; ctx.strokeRect(bxx - 2, by - 2, bw + 4, bh + 4);
  } else if(game && game.waveState === 'countdown'){
    const label = '▶ 웨이브 ' + (game.wave + 1) + '  ' + Math.max(0, game.countdown).toFixed(1) + '초';
    ctx.font = '700 ' + (S.phone ? 13 : 16) + 'px ' + F_UI;
    const tw = ctx.measureText(label).width + 26;
    const bh = S.phone ? 26 : 32;
    if(tw < cw){
      const bx = clamp(cx - tw / 2, availL, availR - tw);
      const pulse = 0.5 + 0.5 * Math.sin(game.time * 5);
      card(bx, cy - bh / 2, tw, bh, 'rgba(40,24,10,0.85)', 'rgba(255,214,120,' + (0.55 + 0.4 * pulse).toFixed(2) + ')', 1.8, bh / 2);
      txt(label, bx + tw / 2, cy + 1, '700 ' + (S.phone ? 13 : 16) + 'px ' + F_UI, '#ffe6a8', 'center');
      S.countdownBtn = { x: bx, y: cy - bh / 2, w: tw, h: bh };
    } else S.countdownBtn = null;
  } else if(game && game.waveState === 'active'){
    const left = game.spawnQueue.length + game.enemies.length;
    const label = '남은 적 ' + left;
    ctx.font = '700 ' + (S.phone ? 13 : 15) + 'px ' + F_UI;
    const tw = ctx.measureText(label).width + 22;
    if(tw < cw - 20 && left > 0){
      const bx = clamp(cx - tw / 2, availL, availR - tw);
      const bh = S.phone ? 24 : 30;
      card(bx, cy - bh / 2, tw, bh, 'rgba(14,9,16,0.68)', 'rgba(255,214,130,0.22)', 1.2, bh / 2);
      txt(label, bx + tw / 2, cy + 1, '700 ' + (S.phone ? 13 : 15) + 'px ' + F_UI, '#ffe6c0', 'center');
    }
    S.countdownBtn = null;
  } else S.countdownBtn = null;
}

function drawBottomHud(){
  const y = S.botY, h = S.botH;
  if(botStrip && botStrip.height) ctx.drawImage(botStrip, 0, S.H - botStrip.height, S.W, botStrip.height);
  const cy = y + h / 2;
  // tower cards
  for(const c of S.cards){
    const def = TYPES[c.type];
    const selected = game && game.buildType === c.type;
    const afford = !game || game.gold >= def.cost;
    const oy = selected ? -5 : 0;
    card(c.x, c.y + oy, c.w, c.h, selected ? 'rgba(58,38,16,0.95)' : 'rgba(16,11,19,0.86)', selected ? '#ffd76a' : 'rgba(255,214,130,0.24)', selected ? 2.4 : 1.3, 10);
    const img = IMG['tower_' + c.type];
    const isz = Math.round(c.h * 0.56);
    if(img && img.width){
      const iw = isz * img.width / img.height;
      ctx.globalAlpha = afford ? 1 : 0.42;
      ctx.drawImage(img, c.x + c.w / 2 - iw / 2, c.y + oy + 2, iw, isz);
      ctx.globalAlpha = 1;
    }
    ctx.font = '700 ' + (S.phone ? 11 : 14) + 'px ' + F_UI;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    txt(def.short, c.x + 6, c.y + oy + c.h - (S.phone ? 9 : 12), '700 ' + (S.phone ? 11 : 14) + 'px ' + F_UI, afford ? '#f3e6cf' : 'rgba(243,230,207,0.5)', 'left');
    // coin + cost
    ctx.font = '700 ' + (S.phone ? 11.5 : 14) + 'px ' + F_UI;
    const cs = String(def.cost), cw = ctx.measureText(cs).width;
    const cs2 = S.phone ? 9 : 12;
    if(IMG.coin && IMG.coin.width) ctx.drawImage(IMG.coin, c.x + c.w - 6 - cw - cs2 - 2, c.y + oy + c.h - (S.phone ? 9 : 12) - cs2 / 2 - 1, cs2, cs2);
    txt(cs, c.x + c.w - 6, c.y + oy + c.h - (S.phone ? 9 : 12) + 1, '700 ' + (S.phone ? 11.5 : 14) + 'px ' + F_UI, afford ? '#ffe08a' : '#ff7b6b', 'right');
  }
  // skill buttons
  for(const sk of S.skills){
    const sd = SKILL_DEF[sk.id];
    const st = game ? game.skills[sk.id] : { cd: 0, max: sd.cd };
    const ready = st.cd <= 0.001;
    const active = game && game.targeting === sk.id;
    ctx.beginPath(); ctx.arc(sk.cx, sk.cy, sk.r, 0, TAU);
    ctx.fillStyle = 'rgba(16,11,20,0.9)'; ctx.fill();
    ctx.lineWidth = active ? 3.4 : 2.2;
    ctx.strokeStyle = active ? '#8ff0ff' : ready ? 'rgba(255,214,120,' + (0.7 + 0.3 * Math.sin((game ? game.time : 0) * 5)).toFixed(2) + ')' : 'rgba(160,150,170,0.35)';
    ctx.stroke();
    if(sk.id === 'meteor'){
      const img = IMG.fx_meteor;
      if(img && img.width){
        const sz = sk.r * 1.45;
        ctx.save(); ctx.translate(sk.cx, sk.cy); ctx.rotate(-0.5);
        ctx.globalAlpha = ready ? 1 : 0.45;
        ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        ctx.restore(); ctx.globalAlpha = 1;
      }
    } else {
      const img = IMG.snow;
      if(img && img.width){
        const sz = sk.r * (ready ? 1.1 : 0.9);
        ctx.globalAlpha = ready ? 1 : 0.45;
        ctx.drawImage(img, sk.cx - sz / 2, sk.cy - sz / 2, sz, sz);
        ctx.globalAlpha = 1;
      }
      glowSprite('glow_cyan', sk.cx, sk.cy, sk.r * 1.5, ready ? 0.35 : 0.12);
    }
    if(!ready){
      const k = clamp(st.cd / st.max, 0, 1);
      ctx.beginPath(); ctx.moveTo(sk.cx, sk.cy);
      ctx.arc(sk.cx, sk.cy, sk.r, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.closePath(); ctx.fillStyle = 'rgba(6,4,10,0.68)'; ctx.fill();
      txt(Math.ceil(st.cd) + '', sk.cx, sk.cy + 1, '700 ' + Math.round(sk.r * 0.72) + 'px ' + F_PIX, '#ffffff', 'center', 'rgba(0,0,0,0.9)', 3);
    }
  }
  // hint when targeting
  if(game && game.targeting === 'meteor'){
    const label = '☄ 폭격할 지역을 탭하세요 (스킬 한 번 더 누르면 취소)';
    const fsz = S.phone ? 12.5 : 15;
    ctx.font = '700 ' + fsz + 'px ' + F_UI;
    const tw = Math.min(S.W - 24, ctx.measureText(label).width + 26);
    const bx = S.W / 2 - tw / 2, by = y - (S.phone ? 26 : 32);
    card(bx, by, tw, S.phone ? 24 : 28, 'rgba(46,24,10,0.9)', 'rgba(255,176,102,0.85)', 1.6, 12);
    txt(label, S.W / 2, by + (S.phone ? 13 : 15), '700 ' + fsz + 'px ' + F_UI, '#ffe2c0', 'center');
  }
}

function drawSellChip(){
  S.sellRect = null;
  if(!game || game.selectedSlot < 0 || game.dragging) return;
  const sl = game.slots[game.selectedSlot];
  if(!sl || !sl.tower) return;
  const t = sl.tower;
  const def = TYPES[t.type];
  const sx = sl.x * S.scale, sy = S.oy + sl.y * S.scale;
  const refund = Math.floor(t.invested * 0.7);
  const label = '판매 +' + refund;
  const fsz = S.phone ? 13 : 16;
  ctx.font = '700 ' + fsz + 'px ' + F_UI;
  const tw = ctx.measureText(label).width + 24;
  const bw = Math.max(tw, 96), bh = S.phone ? 30 : 36;
  const bx = clamp(sx - bw / 2, 6, S.W - bw - 6);
  let by = sy - (t.tier === 3 ? 118 : 104) * S.scale - bh - 16;
  if(by < S.sat + S.topH + 10) by = sy + 44 * S.scale;
  // label
  const name = '★' + t.tier + ' ' + def.name + (t.disabled > 0 ? ' (불타는 중)' : '');
  txt(name, clamp(sx, 70, S.W - 70), by - 9, '700 ' + (S.phone ? 11.5 : 14) + 'px ' + F_UI, def.color, 'center', 'rgba(18,8,10,0.9)', 3.5);
  card(bx, by, bw, bh, 'rgba(58,16,14,0.92)', 'rgba(255,120,90,0.9)', 1.8, bh / 2);
  txt(label, bx + bw / 2, by + bh / 2 + 1, '700 ' + fsz + 'px ' + F_UI, '#ffd9c8', 'center');
  S.sellRect = { x: bx, y: by, w: bw, h: bh };
  // drag hint
  if(S.phone && t.tier < 3){
    txt('같은 타워로 드래그 → 합성', bx + bw / 2, by + bh + 11, '700 10.5px ' + F_UI, 'rgba(255,240,210,0.8)', 'center', 'rgba(18,8,10,0.8)', 3);
  }
}

function drawBuildMenu(){
  if(!game || !game.buildMenu) return;
  const bm = game.buildMenu;
  // panel
  const r0 = bm.rects[0], r3 = bm.rects[3];
  const pad = 6;
  card(r0.x - pad, r0.y - pad, (r3.x + r3.w) - r0.x + pad * 2, r0.h + pad * 2, 'rgba(15,10,17,0.94)', 'rgba(255,214,130,0.55)', 1.6, 12);
  for(const o of bm.rects){
    const def = TYPES[o.type];
    const afford = game.gold >= def.cost;
    const sel = game.buildType === o.type;
    card(o.x, o.y, o.w, o.h, sel ? 'rgba(70,46,18,0.95)' : 'rgba(30,21,24,0.9)', sel ? '#ffd76a' : 'rgba(255,214,130,0.26)', sel ? 2 : 1.2, 8);
    const img = IMG['tower_' + o.type];
    const isz = Math.round(o.h * 0.5);
    if(img && img.width){
      const iw = isz * img.width / img.height;
      ctx.globalAlpha = afford ? 1 : 0.4;
      ctx.drawImage(img, o.x + o.w / 2 - iw / 2, o.y + 2, iw, isz);
      ctx.globalAlpha = 1;
    }
    const cs = String(def.cost), fsz = S.phone ? 11.5 : 13.5;
    ctx.font = '700 ' + fsz + 'px ' + F_UI;
    const cw = ctx.measureText(cs).width, cs2 = S.phone ? 9 : 11;
    const ty = o.y + o.h - (S.phone ? 9 : 11);
    if(IMG.coin && IMG.coin.width) ctx.drawImage(IMG.coin, o.x + o.w / 2 - cw / 2 - cs2 - 1, ty - cs2 / 2, cs2, cs2);
    txt(cs, o.x + o.w / 2 + cs2 / 2, ty + 1, '700 ' + fsz + 'px ' + F_UI, afford ? '#ffe08a' : '#ff7b6b', 'center');
  }
}

function drawBannerToast(){
  if(!game) return;
  const b = game.banner;
  if(b.dur > 0 && b.t < b.dur){
    const k = b.t / b.dur;
    const aIn = Math.min(1, b.t / 0.16);
    const aOut = Math.min(1, (b.dur - b.t) / 0.3);
    const a = Math.min(aIn, aOut);
    const pop = 1 + 0.12 * Math.max(0, 1 - b.t / 0.2);
    const cy = S.phone ? S.H * 0.3 : S.H * 0.3;
    const size = S.phone ? 38 : 60;
    ctx.save(); ctx.globalAlpha = a;
    ctx.translate(S.W / 2, cy); ctx.scale(pop, pop);
    txt(b.text, 0, 0, '400 ' + size + 'px ' + F_TITLE, b.color, 'center', 'rgba(18,8,6,0.92)', size * 0.16);
    if(b.sub) txt(b.sub, 0, size * 0.72, '700 ' + (S.phone ? 14 : 20) + 'px ' + F_UI, '#fff0d0', 'center', 'rgba(18,8,6,0.9)', 4);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  const to = game.toast;
  if(to && to.t > 0){
    const a = Math.min(1, to.t / 0.35);
    const fsz = S.phone ? 13 : 16;
    ctx.font = '700 ' + fsz + 'px ' + F_UI;
    const tw = Math.min(S.W - 20, ctx.measureText(to.text).width + 26);
    const bx = S.W / 2 - tw / 2;
    const by = S.botY - (game.targeting ? 58 : 30) - (S.phone ? 0 : 6);
    ctx.globalAlpha = a;
    card(bx, by, tw, S.phone ? 26 : 32, 'rgba(16,10,18,0.88)', 'rgba(255,214,130,0.4)', 1.2, 13);
    txt(to.text, S.W / 2, by + (S.phone ? 14 : 17), '700 ' + fsz + 'px ' + F_UI, '#ffe9c0', 'center');
    ctx.globalAlpha = 1;
  }
}

/* ───────────────────────────── title screen ───────────────────────────── */
function drawTitle(){
  // art cover
  const img = IMG.title;
  if(img && img.width){
    const sc = Math.max(S.W / img.width, S.H / img.height);
    const dw = img.width * sc, dh = img.height * sc;
    ctx.drawImage(img, (S.W - dw) / 2, (S.H - dh) / 2, dw, dh);
  } else { ctx.fillStyle = '#140c18'; ctx.fillRect(0, 0, S.W, S.H); }
  // left/bottom dark gradient for readability (baked once in computeLayout)
  if(titleShade) ctx.drawImage(titleShade, 0, 0, S.W, S.H);

  // small top-right buttons (mute, full)
  for(const b of S.topBtns){
    if(b.id !== 'mute' && b.id !== 'full') continue;
    const bx = b.x, by = b.y, bs = b.w, bc = by + bs / 2;
    card(bx, by, bs, bs, 'rgba(14,9,16,0.74)', 'rgba(255,214,130,0.3)', 1.2, 9);
    ctx.strokeStyle = '#ffe6b0'; ctx.fillStyle = '#ffe6b0'; ctx.lineWidth = S.phone ? 2.2 : 2.8; ctx.lineCap = 'round';
    if(b.id === 'mute'){
      const sx = bx + bs * 0.2, sy = bc - bs * 0.1;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + bs * 0.14, sy); ctx.lineTo(sx + bs * 0.32, bc - bs * 0.26); ctx.lineTo(sx + bs * 0.32, bc + bs * 0.26); ctx.lineTo(sx + bs * 0.14, bc + bs * 0.3); ctx.lineTo(sx, bc + bs * 0.3); ctx.closePath(); ctx.fill();
      if(muted){
        ctx.lineWidth = 2.4; ctx.strokeStyle = '#ff8a7a';
        ctx.beginPath(); ctx.moveTo(bx + bs * 0.62, bc - bs * 0.16); ctx.lineTo(bx + bs * 0.82, bc + bs * 0.16);
        ctx.moveTo(bx + bs * 0.82, bc - bs * 0.16); ctx.lineTo(bx + bs * 0.62, bc + bs * 0.16); ctx.stroke();
      } else {
        ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx + bs * 0.5, bc, bs * 0.16, -0.8, 0.8); ctx.stroke();
        ctx.beginPath(); ctx.arc(bx + bs * 0.5, bc, bs * 0.28, -0.8, 0.8); ctx.stroke();
      }
    } else {
      const m = bs * 0.24, L = bs * 0.22;
      const corners = [[bx + m, by + m, 1, 1], [bx + bs - m, by + m, -1, 1], [bx + m, by + bs - m, 1, -1], [bx + bs - m, by + bs - m, -1, -1]];
      for(const c of corners){ ctx.beginPath(); ctx.moveTo(c[0] + c[2] * L, c[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] + c[3] * L); ctx.stroke(); }
    }
  }

  const lx = S.phone ? Math.max(14, S.W * 0.045) : S.W / 2;
  const align = S.phone ? 'left' : 'center';
  // title text
  const ty = S.phone ? S.H * 0.155 : S.H * 0.16;
  if(titleArt){
    const th = titleArt.h, scaleT = S.phone ? Math.min(1, (S.W * 0.82) / titleArt.w) : Math.min(1.15, (S.W * 0.8) / titleArt.w);
    const tw = titleArt.w * scaleT;
    const tx = align === 'left' ? lx - titleArt.size * 0.12 * scaleT : S.W / 2 - tw / 2;
    ctx.drawImage(titleArt.canvas, tx, ty - th * scaleT / 2, tw, th * scaleT);
  } else {
    txt('폐허 디펜스', lx, ty, '400 ' + (S.phone ? 46 : 84) + 'px ' + F_TITLE, '#ffd76a', align, '#2a140a', 8);
  }
  const subY = titleArt ? (S.phone ? ty + titleArt.h * 0.5 + 2 : ty + 64) : ty + (S.phone ? 38 : 58);
  txt('R U I N   D E F E N S E', align === 'left' ? lx + 3 : S.W / 2, subY, '700 ' + (S.phone ? 11.5 : 16) + 'px ' + F_PIX, '#f5d59a', align, 'rgba(18,8,6,0.85)', 3);

  // tagline
  const tagY = subY + (S.phone ? 22 : 30);
  txt('무너진 성채를 지켜라! 타워를 세우고 합성하라', align === 'left' ? lx : S.W / 2, tagY, '700 ' + (S.phone ? 12.5 : 17) + 'px ' + F_UI, '#f7ead2', align, 'rgba(18,8,6,0.9)', 3.5);

  // map cards
  for(const c of S.titleCards){
    const md = MAP_DEFS[c.idx];
    const sel = titleMap === c.idx;
    const img2 = IMG[md.bg];
    ctx.save();
    rr(c.x, c.y - (sel ? 3 : 0), c.w, c.h, 10); ctx.clip();
    ctx.fillStyle = '#1c1420'; ctx.fillRect(c.x, c.y, c.w, c.h);
    if(img2 && img2.width){
      const sc = Math.max(c.w / img2.width, c.h / img2.height);
      const dw = img2.width * sc, dh = img2.height * sc;
      ctx.drawImage(img2, c.x + (c.w - dw) / 2, c.y - (sel ? 3 : 0) + (c.h - dh) / 2, dw, dh);
    }
    ctx.restore();
    card(c.x, c.y - (sel ? 3 : 0), c.w, c.h, null, sel ? '#ffd76a' : 'rgba(255,214,130,0.35)', sel ? 3 : 1.5, 10);
    // name strip
    const ny = c.y - (sel ? 3 : 0) + c.h - (S.phone ? 20 : 26), nh = S.phone ? 20 : 26;
    ctx.fillStyle = sel ? 'rgba(48,28,10,0.86)' : 'rgba(12,8,14,0.72)'; ctx.fillRect(c.x + 2, ny, c.w - 4, nh - 2);
    txt((sel ? '✓ ' : '') + md.name, c.x + c.w / 2, ny + nh / 2 - 1, '700 ' + (S.phone ? 12.5 : 16) + 'px ' + F_UI, sel ? '#ffe08a' : '#e8dcc6', 'center');
  }
  // start button
  const b = S.titleBtn;
  const pulse = 0.5 + 0.5 * Math.sin(timeNow() * 4);
  card(b.x, b.y, b.w, b.h, '#e8a12e', '#ffe7a8', 2.4, b.h / 2);
  card(b.x + 3, b.y + 3, b.w - 6, b.h * 0.45, 'rgba(255,240,190,0.35)', null, 0, b.h / 2);
  txt('▶  출정!', b.x + b.w / 2, b.y + b.h / 2 + 1, '400 ' + (S.phone ? 24 : 32) + 'px ' + F_TITLE, '#2a1408', 'center');
  // best record
  let bestStr = '최고 기록: 아직 없음';
  if(best) bestStr = '최고 기록 · ' + best.map + ' · W' + best.wave + ' · ' + best.score.toLocaleString() + '점' + (best.win ? ' 🏆' : '');
  txt(bestStr, align === 'left' ? lx : S.W / 2, b.y + b.h + (S.phone ? 18 : 26), '700 ' + (S.phone ? 12 : 16) + 'px ' + F_UI, '#ffe6b0', align, 'rgba(18,8,6,0.9)', 3.5);
  // footer controls hint
  const hint = '타워 카드 선택 → 슬롯 탭 소환 · 같은 타워 드래그로 합성! · 스킬 ☄ ❄';
  txt(hint, S.W / 2, S.H - S.sab - (S.phone ? 12 : 20), '700 ' + (S.phone ? 10.5 : 14) + 'px ' + F_UI, 'rgba(255,238,205,0.82)', 'center', 'rgba(12,6,10,0.85)', 3);
}
function timeNow(){ return performance.now() / 1000; }

/* ───────────────────────────── overlay screens ───────────────────────────── */
function drawOverlay(){
  const cx = S.W / 2, cy = S.H / 2;
  ctx.fillStyle = 'rgba(8,5,12,0.7)'; ctx.fillRect(0, 0, S.W, S.H);
  if(paused && state === 'play'){
    const pw = S.phone ? 280 : 400, ph = S.phone ? 218 : 284;
    card(cx - pw / 2, cy - ph / 2, pw, ph, 'rgba(20,13,24,0.96)', 'rgba(255,214,130,0.6)', 2, 18);
    txt('일시정지', cx, cy - ph / 2 + (S.phone ? 34 : 46), '400 ' + (S.phone ? 30 : 44) + 'px ' + F_TITLE, '#ffd76a', 'center', 'rgba(18,8,6,0.9)', 5);
    txt('전투를 멈췄어요', cx, cy - ph / 2 + (S.phone ? 62 : 84), '700 ' + (S.phone ? 12 : 15) + 'px ' + F_UI, '#e8dcc6', 'center');
    for(const b of S.overlayBtns){
      const primary = b.id === 'resume';
      card(b.x, b.y, b.w, b.h, primary ? '#e8a12e' : 'rgba(44,30,22,0.95)', primary ? '#ffe7a8' : 'rgba(255,214,130,0.5)', 2, b.h / 2);
      txt(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, '700 ' + (S.phone ? 16 : 20) + 'px ' + F_UI, primary ? '#2a1408' : '#ffe6c0', 'center');
    }
    return;
  }
  const win = state === 'victory';
  const pw = S.phone ? 420 : 560, ph = S.phone ? 218 : 300;
  const px = cx - pw / 2, py = cy - ph / 2;
  card(px, py, pw, ph, 'rgba(20,13,24,0.96)', win ? 'rgba(255,214,130,0.75)' : 'rgba(255,110,90,0.65)', 2.2, 20);
  if(win){
    txt('승리!', cx, py + (S.phone ? 34 : 46), '400 ' + (S.phone ? 36 : 52) + 'px ' + F_TITLE, '#ffd76a', 'center', 'rgba(18,8,6,0.9)', 6);
    // rank badge
    const rx = px + pw - (S.phone ? 44 : 60), ry = py + (S.phone ? 34 : 46);
    ctx.beginPath(); ctx.arc(rx, ry, S.phone ? 20 : 26, 0, TAU);
    ctx.fillStyle = '#2a1a0c'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffd76a'; ctx.stroke();
    txt(game.resultRank || 'A', rx, ry + 2, '400 ' + (S.phone ? 24 : 32) + 'px ' + F_TITLE, '#ffe27a', 'center');
  } else {
    txt('패배…', cx, py + (S.phone ? 34 : 46), '400 ' + (S.phone ? 36 : 52) + 'px ' + F_TITLE, '#ff8878', 'center', 'rgba(18,8,6,0.9)', 6);
  }
  const sub = win ? '폐허를 지켜냈다! ' + game.map.name + ' 방어 성공' : game.map.name + ' · 웨이브 ' + (game.wave + 1) + '/' + WAVES.length + '에서 무너졌다';
  txt(sub, cx, py + (S.phone ? 62 : 84), '700 ' + (S.phone ? 12.5 : 16) + 'px ' + F_UI, '#f0e2c8', 'center');
  // stats grid
  const stats = [
    ['점수', game.score.toLocaleString()],
    ['처치', String(game.kills)],
    ['남은 생명', String(game.lives)],
    ['버틴 웨이브', (win ? WAVES.length : game.wave) + '/' + WAVES.length]
  ];
  const colW = pw / 4;
  for(let i = 0; i < 4; i++){
    const x = px + colW * i + colW / 2;
    const y = py + (S.phone ? 90 : 120);
    txt(stats[i][0], x, y, '700 ' + (S.phone ? 10.5 : 13) + 'px ' + F_UI, '#bfae95', 'center');
    txt(stats[i][1], x, y + (S.phone ? 19 : 25), '700 ' + (S.phone ? 16 : 21) + 'px ' + F_UI, '#ffe9b8', 'center', 'rgba(18,8,6,0.9)', 3);
  }
  if(game.newBest){
    txt('★ 최고 기록 갱신!', cx, py + (S.phone ? 126 : 166), '700 ' + (S.phone ? 12 : 15) + 'px ' + F_UI, '#ffe27a', 'center');
  } else if(best){
    txt('최고 기록 ' + best.score.toLocaleString() + '점', cx, py + (S.phone ? 126 : 166), '700 ' + (S.phone ? 11 : 14) + 'px ' + F_UI, '#bfae95', 'center');
  }
  for(const b of S.overlayBtns){
    const primary = b.id === 'retry';
    card(b.x, b.y, b.w, b.h, primary ? '#e8a12e' : 'rgba(44,30,22,0.95)', primary ? '#ffe7a8' : 'rgba(255,214,130,0.5)', 2, b.h / 2);
    txt(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, '700 ' + (S.phone ? 15 : 19) + 'px ' + F_UI, primary ? '#2a1408' : '#ffe6c0', 'center');
  }
}

/* ───────────────────────────── main render ───────────────────────────── */
function render(){
  ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  if(state === 'load'){
    ctx.fillStyle = '#0b070e'; ctx.fillRect(0, 0, S.W, S.H);
    return;
  }
  if(state === 'title'){
    drawTitle();
    if(S._toastT > 0){
      S._toastT -= 1 / 60;
      ctx.globalAlpha = Math.min(1, S._toastT / 0.3);
      const fsz = S.phone ? 13 : 16; ctx.font = '700 ' + fsz + 'px ' + F_UI;
      const tw = ctx.measureText(S._toast).width + 26;
      card(S.W / 2 - tw / 2, S.H - S.sab - 64, tw, 30, 'rgba(16,10,18,0.9)', 'rgba(255,214,130,0.4)', 1.2, 15);
      txt(S._toast, S.W / 2, S.H - S.sab - 48, '700 ' + fsz + 'px ' + F_UI, '#ffe9c0', 'center');
      ctx.globalAlpha = 1;
    }
    return;
  }
  if(!game){ ctx.fillStyle = '#0b070e'; ctx.fillRect(0, 0, S.W, S.H); return; }
  renderWorld();
  drawSellChip();
  drawBottomHud();
  drawTopHud();
  drawBuildMenu();
  drawBannerToast();
  if(paused || state === 'victory' || state === 'defeat') drawOverlay();
}

/* ───────────────────────────── input ───────────────────────────── */
function hitRect(r, x, y){ return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
function hitCircle(c, x, y, pad){
  const r = (c.r || 0) + (pad || 0);
  return dist2(c.cx != null ? c.cx : c.x, c.cy != null ? c.cy : c.y, x, y) <= r * r;
}
function hitSlotAt(mx, my){
  let best = null, bd = 1e9;
  for(let i = 0; i < game.slots.length; i++){
    const sl = game.slots[i];
    const d2 = dist2(sl.x, sl.y, mx, my);
    const thr = sl.tower ? 60 : 52;
    // allow grabbing tower body
    const inBody = sl.tower && Math.abs(mx - sl.x) < 44 && my > sl.y - 120 && my < sl.y + 40;
    if(d2 < thr * thr || inBody){ if(d2 < bd){ bd = d2; best = sl; } }
  }
  return best;
}
function toastTop(text){
  // title-screen toast
  S._toast = text; S._toastT = 1.4;
}
function fsToast(text){ if(state === 'title') toastTop(text); else toast(text); }
function toggleFullscreen(){
  try{
    const el = document.documentElement;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    if(fsEl){ (document.exitFullscreen || document.webkitExitFullscreen || function(){}).call(document); }
    else {
      const fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if(fn){ const p = fn.call(el); if(p && p.catch) p.catch(() => fsToast('전체화면을 켤 수 없어요')); }
      else fsToast('이 기기에서는 전체화면 버튼이 숨겨져 있어요');
    }
  }catch(e){ fsToast('전체화면을 켤 수 없어요'); }
}

function onPointerDown(e){
  e.preventDefault();
  unlockAudio();
  if(e.pointerType === 'mouse' && e.button && e.button !== 0) return;
  const x = e.clientX, y = e.clientY;
  if(state === 'title'){
    for(const b of S.topBtns){
      if(hitRect(b, x, y)){
        if(b.id === 'mute') toggleMute();
        else if(b.id === 'full') toggleFullscreen();
        return;
      }
    }
    for(const c of S.titleCards){ if(hitRect(c, x, y)){ if(titleMap !== c.idx){ titleMap = c.idx; writeStr('ruinDefense.map', MAP_DEFS[titleMap].id); sfx('ui'); } return; } }
    if(hitRect(S.titleBtn, x, y)){ startGame(MAP_DEFS[titleMap].id); return; }
    sfx('ui', 0.25);
    return;
  }
  if(state === 'victory' || state === 'defeat'){
    for(const b of S.overlayBtns){
      if(hitRect(b, x, y)){
        if(b.id === 'retry') startGame(game.mapId);
        else if(b.id === 'title') toTitle();
        return;
      }
    }
    return;
  }
  if(paused){
    for(const b of S.overlayBtns){
      if(hitRect(b, x, y)){
        if(b.id === 'resume') togglePause();
        else if(b.id === 'restart'){ paused = false; setBgmDuck(1); startGame(game.mapId); }
        else if(b.id === 'title') toTitle();
        return;
      }
    }
    return;
  }
  // top buttons
  for(const b of S.topBtns){
    if(hitRect(b, x, y)){
      if(b.id === 'pause') togglePause();
      else if(b.id === 'speed'){ game.speed = game.speed === 1 ? 2 : 1; sfx('ui'); }
      else if(b.id === 'mute') toggleMute();
      else if(b.id === 'full') toggleFullscreen();
      return;
    }
  }
  if(S.countdownBtn && hitRect(S.countdownBtn, x, y)){ setWaveEarly(); return; }

  // build menu options
  if(game.buildMenu){
    for(const o of game.buildMenu.rects){
      if(hitRect(o, x, y)){ tryBuild(game.buildMenu.slot, o.type); return; }
    }
    if(!hitRect(S.cards[0], x, y)) game.buildMenu = null;
  }
  // sell chip
  if(S.sellRect && hitRect(S.sellRect, x, y)){ sellSelected(); return; }

  // bottom bar cards
  for(const c of S.cards){
    if(hitRect(c, x, y)){
      game.buildType = game.buildType === c.type ? null : c.type;
      game.selectedSlot = -1; game.buildMenu = null;
      sfx('ui');
      return;
    }
  }
  // skills
  for(const sk of S.skills){
    if(hitCircle(sk, x, y, 6)){
      const st = game.skills[sk.id], sd = SKILL_DEF[sk.id];
      if(game.targeting === sk.id){ game.targeting = null; game.buildMenu = null; sfx('ui'); return; }
      if(st.cd > 0){ sfx('error'); toast(sd.name + ' 사용 가능까지 ' + Math.ceil(st.cd) + '초'); return; }
      if(sk.id === 'meteor'){
        game.targeting = 'meteor'; game.buildMenu = null; game.selectedSlot = -1; game.buildType = null;
        sfx('ui');
      } else {
        castFreeze();
      }
      return;
    }
  }
  // taps on HUD zones are consumed
  const bt = S.sat + S.topH + 4;
  if(y < bt || y > S.botY - 2) return;

  // map tap
  const mx = x / S.scale, my = (y - S.oy) / S.scale;
  if(game.targeting === 'meteor'){
    if(castMeteor(mx, my)) game.targeting = null;
    return;
  }
  const sl = hitSlotAt(mx, my);
  if(sl){
    if(sl.tower){
      game.dragCandidate = { slotIdx: sl.i, pid: e.pointerId, sx: x, sy: y, moved: false };
      try{ cv.setPointerCapture(e.pointerId); }catch(err){}
      game.buildMenu = null;
    } else {
      if(game.buildType){
        tryBuild(sl, game.buildType);
      } else {
        openBuildMenu(sl);
      }
    }
  } else {
    game.selectedSlot = -1; game.buildMenu = null;
  }
}
function openBuildMenu(slot){
  const sx = slot.x * S.scale, sy = S.oy + slot.y * S.scale;
  const bw = S.phone ? 62 : 74, bh = S.phone ? 50 : 58, gap = 6, n = 4;
  const total = n * bw + (n - 1) * gap;
  const bx = clamp(sx - total / 2, 6, S.W - total - 6);
  let by = sy - 92;
  if(by < S.sat + S.topH + 8) by = sy + 38;
  if(by + bh > S.botY - 6) by = S.botY - 6 - bh;
  game.buildMenu = { slot, rects: TYPE_ORDER.map((type, i) => ({ type, x: bx + i * (bw + gap), y: by, w: bw, h: bh })) };
  game.selectedSlot = -1;
  sfx('ui');
}
function onPointerMove(e){
  if(!game) return;
  const x = e.clientX, y = e.clientY;
  if(game.targeting === 'meteor'){ game.hoverX = x / S.scale; game.hoverY = (y - S.oy) / S.scale; }
  const dc = game.dragCandidate;
  if(dc && e.pointerId === dc.pid){
    if(!dc.moved && Math.hypot(x - dc.sx, y - dc.sy) > 9){
      dc.moved = true;
      const sl = game.slots[dc.slotIdx];
      if(sl && sl.tower){ game.dragging = { fromSlot: dc.slotIdx, mx: x / S.scale, my: (y - S.oy) / S.scale }; game.selectedSlot = -1; }
    }
    if(game.dragging){ game.dragging.mx = x / S.scale; game.dragging.my = (y - S.oy) / S.scale; }
  }
}
function onPointerUp(e){
  if(!game) return;
  if(state !== 'play' || paused) { return; }
  const x = e.clientX, y = e.clientY;
  const dc = game.dragCandidate;
  if(dc && e.pointerId === dc.pid){
    const from = game.slots[dc.slotIdx];
    if(dc.moved && game.dragging && from && from.tower){
      const mx = x / S.scale, my = (y - S.oy) / S.scale;
      const ft = from.tower;
      let mergeT = null, md = 96, emptyT = null, ed = 72, maxT = null, xd = 96;
      for(let i = 0; i < game.slots.length; i++){
        const sl = game.slots[i]; if(sl === from) continue;
        const d = Math.hypot(sl.x - mx, sl.y - my);
        if(sl.tower){
          if(sl.tower.type === ft.type && sl.tower.tier === ft.tier && ft.tier < 3 && d < md){ md = d; mergeT = sl; }
          if(sl.tower.type === ft.type && sl.tower.tier >= 3 && d < xd){ xd = d; maxT = sl; }
        } else if(d < ed){ ed = d; emptyT = sl; }
      }
      if(mergeT) doMerge(from, mergeT);
      else if(emptyT) moveTower(from, emptyT);
      else if(maxT) toast('★3은 최고 등급이에요!');
    } else if(!dc.moved){
      game.selectedSlot = game.selectedSlot === dc.slotIdx ? -1 : dc.slotIdx;
      game.buildMenu = null;
      sfx('ui', 0.3);
    }
    game.dragCandidate = null; game.dragging = null;
    try{ cv.releasePointerCapture(e.pointerId); }catch(err){}
  }
}
function onPointerCancel(e){
  if(game){ game.dragCandidate = null; game.dragging = null; }
}

/* ───────────────────────────── boot / loop ───────────────────────────── */
let _frame = 0;
function loop(ts){
  requestAnimationFrame(loop);
  const now = ts || performance.now();
  let raw = (now - lastTime) / 1000;
  lastTime = now;
  if(!(raw > 0) || raw > 0.25) raw = 1 / 60;
  // fps meter
  _fpsAcc += raw; _fpsCnt++;
  if(_fpsAcc >= 0.5){ fpsNow = Math.round(_fpsCnt / _fpsAcc); _fpsAcc = 0; _fpsCnt = 0; }
  if(state === 'play' && game && !paused){
    let acc = Math.min(raw, 0.05) * game.speed;
    let guard = 0;
    while(acc > 0 && guard++ < 8){
      const dt = Math.min(acc, 1 / 34);
      update(dt);
      acc -= dt;
      if(state !== 'play' || paused) break;
    }
  } else if(state === 'title'){
    // ambient: advance title toast timer
  }
  _frame++;
  render();
}

function onResize(){
  computeLayout();
}
function init(){
  loadBest();
  const savedMap = readStr('ruinDefense.map');
  if(savedMap === 'forest') titleMap = 1; else titleMap = 0;
  loadImages(() => {
    buildTints();
    loadGameFonts(() => {
      S._fontsDone = true;
      bakeTitle(); bakeBg();
      if(bootEl) bootEl.classList.add('off');
      setTimeout(() => { try{ bootEl && bootEl.remove(); }catch(e){} }, 350);
    });
    state = 'title';
    initAudio();
    computeLayout();
  });
  cv.addEventListener('pointerdown', onPointerDown, { passive: false });
  cv.addEventListener('pointermove', onPointerMove, { passive: false });
  cv.addEventListener('pointerup', onPointerUp, { passive: false });
  cv.addEventListener('pointercancel', onPointerCancel, { passive: false });
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
  if(window.visualViewport) window.visualViewport.addEventListener('resize', () => { setTimeout(onResize, 60); });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  document.addEventListener('dblclick', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => { if(document.hidden && state === 'play' && game && !paused) togglePause(); });
  requestAnimationFrame(loop);
}

/* ───────────────────────────── debug / QA API ───────────────────────────── */
window.__ruin = {
  get info(){
    return {
      state, paused, fps: fpsNow, W: S.W, H: S.H, phone: S.phone, dpr: S.dpr, scale: S.scale, oy: S.oy,
      gold: game ? game.gold : 0, lives: game ? game.lives : 0, wave: game ? game.wave + 1 : 0,
      waveState: game ? game.waveState : '', enemies: game ? game.enemies.length : 0,
      towers: game ? game.slots.filter(s => s.tower).length : 0, score: game ? game.score : 0,
      buildType: game ? game.buildType : null, selectedSlot: game ? game.selectedSlot : -1,
      meteorCd: game ? game.skills.meteor.cd : 0, freezeCd: game ? game.skills.freeze.cd : 0,
      targeting: game ? game.targeting : null, dragging: game ? !!game.dragging : false,
      countdown: game ? game.countdown : 0, speed: game ? game.speed : 1, shots: game ? game.score : 0
    };
  },
  layout(){
    return {
      cards: S.cards, skills: S.skills, topBtns: S.topBtns, titleCards: S.titleCards, titleBtn: S.titleBtn,
      overlayBtns: S.overlayBtns, sell: S.sellRect, countdownBtn: S.countdownBtn,
      buildMenu: game ? game.buildMenu : null
    };
  },
  slotScreen(i){ const sl = game.slots[i]; return { x: sl.x * S.scale, y: S.oy + sl.y * S.scale }; },
  slotInfo(i){ const sl = game && game.slots[i]; return sl ? { x: sl.x, y: sl.y, tower: sl.tower ? { type: sl.tower.type, tier: sl.tower.tier, disabled: sl.tower.disabled, cd: sl.tower.cd } : null } : null; },
  mapToScreen(mx, my){ return { x: mx * S.scale, y: S.oy + my * S.scale }; },
  screenToMap(x, y){ return { x: x / S.scale, y: (y - S.oy) / S.scale }; },
  pathPoint(frac){ const e = { seg: 0 }; const p = pathPos(e, game.totalLen * frac, {}); return { x: p.x, y: p.y }; },
  giveGold(n){ if(game) game.gold += n; },
  jumpWave(n){
    if(!game) return;
    game.wave = clamp((n | 0) - 1, 0, WAVES.length - 1);
    game.waveState = 'countdown'; game.countdown = 0.25; game.spawnQueue = [];
    game.enemies.length = 0; game.boss = null; game.projectiles.length = 0; game.meteors.length = 0; game.bolts.length = 0;
  },
  build(i, type){ if(!game) return false; const sl = game.slots[i]; if(!sl || sl.tower) return false; return tryBuild(sl, type); },
  merge(a, b){
    if(!game) return false;
    const A = game.slots[a], B = game.slots[b];
    if(!A || !B || !A.tower || !B.tower) return false;
    if(A.tower.type !== B.tower.type || A.tower.tier !== B.tower.tier || A.tower.tier >= 3) return false;
    return doMerge(A, B);
  },
  skipCountdown(){ setWaveEarly(); },
  setSpeed(v){ if(game) game.speed = v; },
  step(sec){
    if(!game || state !== 'play' || paused) return;
    let left = sec;
    while(left > 0 && state === 'play'){
      const dt = Math.min(0.03, left); update(dt); left -= dt;
    }
  },
  castMeteor(x, y){ return castMeteor(x, y); },
  castFreeze(){ return castFreeze(); },
  startGame(id){ startGame(id); },
  toTitle(){ toTitle(); },
  togglePause(){ togglePause(); },
  enemies(){ return game ? game.enemies.map(e => ({ k: e.kind, hp: Math.round(e.hp), d: Math.round(e.d), x: Math.round(e.x), y: Math.round(e.y), stun: e.stunT > 0, slow: e.slowT > 0 })) : []; },
  audioInfo(){ return { mode: audioMode, state: actx ? actx.state : null, unlocked, muted, decoded: Object.keys(buffers).length, decodeFails }; },
  assetsInfo(){ return { loaded, total: totalImgs, fontsReady }; }
};

init();
})();
