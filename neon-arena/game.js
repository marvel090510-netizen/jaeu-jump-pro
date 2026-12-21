'use strict';
(function(){
/* ══════════════════════════════════════════════════════════════════
   NEON ARENA 🕹️ — 웹 포팅 (원본: Godot 4 NeonArena/Main.gd 100% 충실 이식)
   탑다운 생존 액션 로그라이트 · 캐릭터 3종 · 무기 6종 · 적 4종 + 보스 2종
   ══════════════════════════════════════════════════════════════════ */
const cv = document.getElementById('cv');
// Opaque canvas + plain accelerated 2D (no `desynchronized` — it drops to a software path on iOS WKWebView).
const ctx = cv.getContext('2d', { alpha: false });
const sabEl = document.getElementById('sab');
const satEl = document.getElementById('sat');
const TAU = Math.PI * 2;

/* ───────────────────────────── utils ───────────────────────────── */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const fposmod = (x, y) => ((x % y) + y) % y;
function hexToRgb(hex){ const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const _rgbCache = {};
function rgb(hex){ let c = _rgbCache[hex]; if(!c){ c = hexToRgb(hex); _rgbCache[hex] = c; } return c; }
const _rgbaCache = {};
function rgba(hex, a){
  const k = hex + '|' + a;
  let s = _rgbaCache[k];
  if(!s){ const c = rgb(hex); s = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; _rgbaCache[k] = s; }
  return s;
}
function readStr(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function writeStr(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }

/* ───────────────────────────── fonts ───────────────────────────── */
const F_TITLE = '"NeonTitle","Black Han Sans","Jua",sans-serif';
const F_UI    = '"NeonUI","Jua","Pretendard",system-ui,-apple-system,sans-serif';
const F_PIX   = '"NeonPix","Galmuri11","Courier New",monospace';
const FONT_SAMPLE = 'NEON ARENA 광속 검사 프리즘 사수 철벽 돌격병 빠르고 균형 잡힌 전투원 빠른 발, 넓은 탄막 느리지만 강한 관통 사격 ENTER THE ARENA BEST WASD MOVE MOUSE AIM ATTACK 1–6 SWITCH WEAPONS LEVEL UP 업그레이드를 하나 선택하세요 과충전 코어 위상 부츠 나노 수복 수집 자장 퀵 리로더 펄스 산탄 궤도날 레일건 아크체인 지뢰 해금 모든 무기 피해량 이동 속도 최대 체력 즉시 회복 경험치 흡수 범위 재사용 대기 조준 방향으로 에너지탄 발사 전방으로 다섯 갈래 발사 주변 적을 베는 회전 급 사거리 강력한 관통 빔 가까운 적 사이 번지는 전격 접근한 적을 폭발시키는 PAUSED 잠깐 숨을 고르세요 계속하기 메인 메뉴 ARENA CLEARED SIGNAL LOST SCORE K.O. LV BEST NEW RECORD! 다시 도전하기 선택 HP XP FIRE CLICK / SPACE 0123456789 : · — [ ] % + - !';
const FONT_LOADS = [
  ['400 40px "NeonTitle"', 'NEON ARENA LEVEL UP PAUSED ARENA CLEARED SIGNAL LOST ENTER THE ARENA BEST 0123456789'],
  ['400 15px "NeonUI"', FONT_SAMPLE],
  ['700 15px "NeonUI"', FONT_SAMPLE],
  ['700 12px "NeonPix"', 'LV SCORE K.O. HP XP BEST 0123456789 Ⅱ ESC · —']
];
let fontsReady = false;
function loadGameFonts(done){
  let fired = false;
  const fin = () => { if(fired) return; fired = true; fontsReady = true; done(); };
  let p;
  try{
    if(document.fonts && document.fonts.load){
      p = Promise.all(FONT_LOADS.map(s => document.fonts.load(s[0], s[1]).catch(()=>{})))
        .then(() => document.fonts.ready).catch(()=>{});
    } else p = Promise.resolve();
  }catch(e){ p = Promise.resolve(); }
  p.then(fin, fin);
  setTimeout(fin, 1600);   // failsafe — never hold the game hostage to a slow font
}

/* ───────────────────────────── audio ─────────────────────────────
   WebAudio path: each .m4a is fetched once and decoded into an AudioBuffer;
   playback is AudioBufferSourceNode.start(0) — zero latency.
   Element path (<audio> only, for WKWebViews without AudioContext): one element per
   sound, unlocked one at a time instead of many play()+pause() calls in one tap. */
const SFX_NAMES = ['shoot_pulse','shoot_scatter','shoot_orbit','shoot_rail','shoot_arc','shoot_mine','hit','kill','xp','hurt','levelup','boss','ui','win','lose'];
const SFX_VOL = { shoot_pulse:.34, shoot_scatter:.42, shoot_orbit:.34, shoot_rail:.5, shoot_arc:.4, shoot_mine:.36, hit:.3, kill:.44, xp:.2, hurt:.58, levelup:.62, boss:.72, ui:.3, win:.7, lose:.66 };
const SFX_GAP = { shoot_pulse:45, shoot_scatter:60, shoot_orbit:60, shoot_rail:80, shoot_arc:60, shoot_mine:60, hit:45, kill:50, xp:55, hurt:170, levelup:300, boss:500, ui:50, win:400, lose:400 };
const SFX_MIN_GAP = 40;
const MAX_CONCURRENT_SFX = 6;
const RESUME_THROTTLE_MS = 500;
let activeSrc = 0;
const activeEnds = [];
function pruneActive(){
  let w = 0;
  for(let i=0;i<activeEnds.length;i++){ if(activeEnds[i] > audioClock) activeEnds[w++] = activeEnds[i]; }
  activeEnds.length = w; activeSrc = w;
}
let lastResumeAt = -1e9;
const SFX_CORE = ['shoot_pulse','hit','kill','levelup','ui'];
const SFX_LAST = {};
const SFX = {};
let muted = false, audioReady = false, unlocked = false;
let audioClock = (typeof performance !== 'undefined' ? performance.now() : 0);
const AC_CTOR = (typeof window !== 'undefined') ? (window.AudioContext || window.webkitAudioContext) : null;
let audioMode = null;    // 'webaudio' | 'element'
let actx = null, wbuf = {}, wload = {}, wDead = false;

function decodeBuf(ab){
  return new Promise((res, rej) => {
    let done = false;
    const ok = b => { if(!done && b){ done = true; res(b); } };
    const bad = e => { if(!done){ done = true; rej(e || new Error('decode')); } };
    try{
      const p = actx.decodeAudioData(ab, ok, bad);
      if(p && p.then) p.then(ok, bad);
    }catch(e){ bad(e); }
  });
}
function loadBuf(name){
  if(wbuf[name]) return Promise.resolve(wbuf[name]);
  if(wload[name]) return wload[name];
  const pr = fetch(new URL('sfx/' + name + '.m4a', document.baseURI).href)
    .then(r => { if(!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
    .then(ab => decodeBuf(ab))
    .then(b => { wbuf[name] = b; return b; });
  wload[name] = pr;
  pr.catch(() => { delete wload[name]; });
  return pr;
}
let _elUnlockIdx = 0, _elUnlockOrder = null;
function initElementAudio(){
  if(audioMode === 'element') return;
  audioMode = 'element';
  try{
    for(const n of SFX_NAMES){
      const a = new Audio('sfx/' + n + '.m4a'); a.preload = 'auto';
      SFX[n] = { list: [a] };
    }
    audioReady = true;
  }catch(e){ audioReady = false; }
}
function webAudioFallback(){
  if(audioMode !== 'webaudio') return;
  wDead = true;
  activeSrc = 0; activeEnds.length = 0;
  try{ if(actx && actx.close) actx.close(); }catch(e){}
  actx = null;
  initElementAudio();
}
function unlockElementStep(){
  if(audioMode !== 'element' || !audioReady || !unlocked) return;
  if(_elUnlockIdx >= _elUnlockOrder.length) return;
  const n = _elUnlockOrder[_elUnlockIdx++];
  const s = SFX[n], a = s && s.list[0];
  if(!a) return;
  let advanced = false;
  const next = () => {
    if(advanced) return; advanced = true;
    if(_elUnlockIdx >= _elUnlockOrder.length) return;
    setTimeout(unlockElementStep, _elUnlockIdx < SFX_CORE.length ? 0 : 55);
  };
  try{
    a.muted = true;
    const pr = a.play();
    if(pr && pr.then){
      pr.then(() => { try{ a.pause(); a.currentTime = 0; a.muted = false; }catch(e){} next(); })
        .catch(() => { try{ a.muted = false; }catch(e){} next(); });
    } else {
      try{ a.pause(); a.currentTime = 0; a.muted = false; }catch(e){}
      next();
    }
  }catch(e){ try{ a.muted = false; }catch(_){} next(); }
}
function initAudio(){
  muted = (readStr('neon_muted') === '1');
  if(AC_CTOR && !wDead){
    try{
      actx = new AC_CTOR();
      audioMode = 'webaudio'; audioReady = true;
      for(const n of SFX_NAMES) loadBuf(n).catch(webAudioFallback);
      return;
    }catch(e){ actx = null; wDead = true; }
  }
  initElementAudio();
}
function audioCanPlay(){
  if(!actx || wDead) return false;
  const st = actx.state;
  if(st === 'running') return true;
  if(st === 'closed') return false;
  return unlocked && (audioClock - lastResumeAt) < 250;
}
function sfx(name, vol){
  if(muted || !audioReady || !unlocked) return;
  const s = SFX[name];
  if(audioMode !== 'webaudio' && !s) return;
  const now = audioClock;
  const gap = Math.max(SFX_MIN_GAP, SFX_GAP[name] || 0);
  if(now - (SFX_LAST[name] || -1e9) < gap) return;
  SFX_LAST[name] = now;
  const v = clamp((SFX_VOL[name] || 0.5) * (vol == null ? 1 : vol), 0, 1);
  if(audioMode === 'webaudio'){
    if(!audioCanPlay()) return;
    pruneActive();
    if(activeSrc >= MAX_CONCURRENT_SFX) return;
    const buf = wbuf[name];
    if(!buf){ if(!wload[name]) loadBuf(name).catch(webAudioFallback); return; }
    let src = null, g = null;
    try{
      src = actx.createBufferSource(); src.buffer = buf;
      g = actx.createGain(); g.gain.value = v;
      src.connect(g); g.connect(actx.destination);
      src.onended = function(){ try{ src.disconnect(); g.disconnect(); }catch(e){} };
      src.start(0);
      activeEnds.push(audioClock + Math.max(60, ((buf.duration || 0.3) * 1000 + 40)));
      activeSrc = activeEnds.length;
    }catch(e){ try{ if(src) src.disconnect(); if(g) g.disconnect(); }catch(_){} }
    return;
  }
  const a = s.list[0];
  if(!a || (!a.paused && !a.ended)) return;
  try{
    a.volume = v;
    if(!a.ended && a.currentTime > 0) a.currentTime = 0;
    const pr = a.play();
    if(pr && pr.catch) pr.catch(()=>{});
  }catch(e){}
}
function unlockAudio(){
  if(!audioReady) return;
  if(audioMode === 'webaudio'){
    if(!actx || wDead) return;
    if(!unlocked){
      unlocked = true;
      if(actx.state !== 'running'){
        lastResumeAt = audioClock;
        try{ const pr = actx.resume(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){}
      }
      try{ const b = actx.createBuffer(1, 1, 22050); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); }catch(e){}
      return;
    }
    if(actx.state === 'running') return;
    if(audioClock - lastResumeAt < RESUME_THROTTLE_MS) return;
    lastResumeAt = audioClock;
    try{ const pr = actx.resume(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){}
    return;
  }
  if(!unlocked){
    unlocked = true;
    _elUnlockOrder = SFX_CORE.concat(SFX_NAMES.filter(n => SFX_CORE.indexOf(n) < 0));
    _elUnlockIdx = 0;
    unlockElementStep();
  }
}
function pauseAudioForHide(){
  if(audioMode === 'webaudio'){ try{ if(actx && actx.state === 'running' && actx.suspend) actx.suspend(); }catch(e){} activeSrc = 0; activeEnds.length = 0; }
}
function resumeAudioFromHide(){
  if(audioMode === 'webaudio'){ try{ if(actx && unlocked && !muted && actx.state === 'suspended'){ lastResumeAt = audioClock; const pr = actx.resume(); if(pr && pr.catch) pr.catch(()=>{}); } }catch(e){} }
}

/* ───────────────────────────── game constants (Main.gd 1:1) ───────────────────────────── */
const RUN_LENGTH = 300.0;
const CHARACTERS = [
  { name:'NOVA', title:'광속 검사', color:'#39f5e8', speed:255.0, hp:100, weapon:'Pulse',   desc:'빠르고 균형 잡힌 전투원' },
  { name:'MIRA', title:'프리즘 사수', color:'#ff62d2', speed:278.0, hp:86,  weapon:'Scatter', desc:'빠른 발, 넓은 탄막' },
  { name:'BRAX', title:'철벽 돌격병', color:'#ffc857', speed:210.0, hp:135, weapon:'Rail',    desc:'느리지만 강한 관통 사격' }
];
const WEAPON_ORDER = ['Pulse','Scatter','Orbit','Rail','Arc','Mine'];
const WEAPON_INFO = {
  Pulse:   { label:'펄스',   color:'#56f7ff', cool:0.34 },
  Scatter: { label:'산탄',   color:'#ff72d2', cool:0.78 },
  Orbit:   { label:'궤도날', color:'#ffe16b', cool:0.55 },
  Rail:    { label:'레일건', color:'#a68aff', cool:0.9  },
  Arc:     { label:'아크체인', color:'#72ff9f', cool:0.65 },
  Mine:    { label:'지뢰',   color:'#ff935c', cool:1.4  }
};
const WEAPON_DESC = {
  Pulse:'조준 방향으로 빠른 에너지탄 발사',
  Scatter:'전방으로 다섯 갈래 산탄 발사',
  Orbit:'주변 적을 베는 회전 에너지날',
  Rail:'긴 사거리의 강력한 관통 빔',
  Arc:'가까운 적 사이로 번지는 전격',
  Mine:'접근한 적을 폭발시키는 지뢰'
};
const BASE_BG = '#080d1c';
const GRID = '#17233a';
const SAVE_KEY = 'neon_arena_save';
const MAX_PARTICLES = 600;

/* ───────────────────────────── state ───────────────────────────── */
let mode = 'menu';                 // menu | playing | levelup | paused | dead | victory
let selectedCharacter = 0;
let player = null;
const enemies = [], shots = [], enemyShots = [], orbs = [], mines = [], particles = [];
let weapons = [], cooldowns = {}, upgradeChoices = [];
let activeWeapon = 0;
let sessionTime = 0.0, tSec = 0.0, spawnClock = 0.5, kills = 0, score = 0, level = 1, xp = 0, nextXp = 8;
let bossOneSpawned = false, bossTwoSpawned = false, bossTwoDefeated = false;
let invulnerable = 0.0, shake = 0.0, beamTime = 0.0, beamDirX = 1, beamDirY = 0;
let record = 0, endNewRecord = false;

/* input */
let touchMoveId = -1, touchOriginX = 0, touchOriginY = 0, touchPosX = 0, touchPosY = 0;
let touchAttacking = false, attackPointerId = null, fireBtnPointer = null;
let mouseDown = false, mouseX = 0, mouseY = 0;
let keys = {};
let touchMode = false;

/* view */
let W = 390, H = 844, DPR = 1, safeT = 0, safeB = 0;
let _lw = 0, _lh = 0, _ldpr = 0;
let nowMs = 0, lastNow = 0, rafId = 0, fps = 60, _fpsFrames = 0, _fpsAcc = 0;
let renderMsAvg = 0, renderMsN = 0, renderTotal = 0, renderPeak = 0;
let toast = null, fsToastShown = false;
const L = {};

/* ───────────────────────────── layout ───────────────────────────── */
function computeLayout(){
  const w = W, h = H, cx = w / 2;
  L.portrait = w < 560;
  L.compact = !L.portrait && h < 560;

  /* ---- menu ---- */
  if(L.portrait){
    const cardW = Math.min(340, w - 32), cardH = 104, gap = 12;
    const titleY = Math.round(h * 0.12);
    const y0 = Math.max(Math.round(h * 0.25), titleY + 90);
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - cardW / 2), y: y0 + i * (cardH + gap), w: cardW, h: cardH });
    const play = { x: Math.round(cx - 135), y: y0 + 3 * cardH + 2 * gap + 30, w: 270, h: 56 };
    L.menu = { portrait: true, titleY, titleSize: 54, subY: titleY + 40, subSize: 30, tagY: titleY + 66, tagSize: 12,
      cards, play, hintY: play.y + play.h + 28, hintSize: 11, bestX: w - 18, bestY: 38, bestSize: 12 };
    L.menuFs = { x: 12, y: 12, w: 36, h: 36 };
  } else if(L.compact){
    const cardW = Math.min(258, Math.round(w * 0.27)), gap = 16;
    const play = { x: Math.round(cx - 135), y: h - safeB - 70, w: 270, h: 46 };
    const cardY = Math.max(112, Math.round(h * 0.28));
    const cardH = Math.max(120, Math.min(196, play.y - 10 - cardY));
    const cards = [];
    const total = cardW * 3 + gap * 2;
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - total / 2 + i * (cardW + gap)), y: cardY, w: cardW, h: cardH });
    L.menu = { portrait: false, titleY: 48, titleSize: 44, subY: 80, subSize: 24, tagY: 100, tagSize: 11,
      cards, play, hintY: h - safeB - 8, hintSize: 10, bestX: w - 14, bestY: 22, bestSize: 11 };
    L.menuFs = { x: 8, y: 8, w: 34, h: 34 };
  } else {
    const cardW = Math.min(258, Math.round(w * 0.25)), gap = 22;
    const cardY = Math.round(h * 0.43), cardH = 196;
    const cards = [];
    const total = cardW * 3 + gap * 2;
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - total / 2 + i * (cardW + gap)), y: cardY, w: cardW, h: cardH });
    L.menu = { portrait: false, titleY: 142, titleSize: 72, subY: 204, subSize: 44, tagY: 244, tagSize: 16,
      cards, play: { x: Math.round(cx - 145), y: h - safeB - 110, w: 290, h: 62 }, hintY: h - safeB - 28, hintSize: 13,
      bestX: w - 28, bestY: 30, bestSize: 13 };
    L.menuFs = { x: 14, y: 14, w: 38, h: 38 };
  }

  /* ---- in-game HUD ---- */
  if(L.portrait){
    const gap = 6, slotH = 46;
    const slotW = Math.floor((w - 16 - gap * 5) / 6);
    const total = slotW * 6 + gap * 5;
    const sx0 = Math.round(cx - total / 2);
    const sy = h - safeB - 8 - slotH;
    const slots = [];
    for(let i = 0; i < 6; i++) slots.push({ x: sx0 + i * (slotW + gap), y: sy, w: slotW, h: slotH });
    L.hud = {
      panel: { x: 8, y: 8, w: 216, h: 78 }, lvX: 20, lvY: 28, lvSize: 14, scX: 20, scY: 46, scSize: 11,
      hpBar: { x: 20, y: 54, w: 192, h: 8 }, hpX: 20, hpY: 78, hpSize: 11,
      timerY: 108, timerSize: 22, xpBar: { x: Math.round(cx - 150), y: 120, w: 300, h: 7 }, xpTextY: 142, xpTextSize: 10,
      bossNameY: 166, bossNameSize: 12, bossBarY: 172, bossBarH: 9, bossBarW: Math.min(340, w - 40),
      pause: { x: w - 8 - 66, y: 8, w: 66, h: 34 }, full: { x: w - 8 - 66 - 6 - 34, y: 8, w: 34, h: 34 }, pauseSize: 11,
      slots, slotLabelSize: 10, slotIdxSize: 9, slotIdxPad: 9, slotDashSize: 13,
      hint: !touchMode, hintX: w - 12, hintY: h - safeB - 8, hintSize: 10,
      fire: { x: w - 62, y: sy - 12 - 46, r: 42 },
      stickMinY: h * 0.26
    };
  } else if(L.compact){
    const gap = 6, slotH = 46, slotW = 58;
    const total = slotW * 6 + gap * 5;
    const sx0 = Math.round(cx - total / 2);
    const sy = h - safeB - 8 - slotH;
    const slots = [];
    for(let i = 0; i < 6; i++) slots.push({ x: sx0 + i * (slotW + gap), y: sy, w: slotW, h: slotH });
    L.hud = {
      panel: { x: 8, y: 8, w: 232, h: 80 }, lvX: 18, lvY: 28, lvSize: 14, scX: 18, scY: 46, scSize: 11,
      hpBar: { x: 18, y: 54, w: 212, h: 8 }, hpX: 18, hpY: 79, hpSize: 11,
      timerY: 26, timerSize: 20, xpBar: { x: Math.round(cx - 150), y: 36, w: 300, h: 6 }, xpTextY: 54, xpTextSize: 10,
      bossNameY: 84, bossNameSize: 12, bossBarY: 90, bossBarH: 8, bossBarW: Math.min(340, Math.round(w * 0.4)),
      pause: { x: w - 8 - 70, y: 8, w: 70, h: 32 }, full: { x: w - 8 - 70 - 6 - 32, y: 8, w: 32, h: 32 }, pauseSize: 10,
      slots, slotLabelSize: 10, slotIdxSize: 9, slotIdxPad: 9, slotDashSize: 13,
      hint: !touchMode, hintX: w - 10, hintY: h - safeB - 8, hintSize: 10,
      fire: { x: w - 54, y: h - safeB - 78, r: 40 },
      stickMinY: h * 0.26
    };
  } else {
    const slotW = 62, slotH = 54, gap = 8;
    const total = slotW * 6 + gap * 5;
    const sx0 = Math.round(cx - total / 2);
    const sy = h - safeB - 70;
    const slots = [];
    for(let i = 0; i < 6; i++) slots.push({ x: sx0 + i * (slotW + gap), y: sy, w: slotW, h: slotH });
    L.hud = {
      panel: { x: 14, y: 14, w: 280, h: 100 }, lvX: 24, lvY: 39, lvSize: 17, scX: 24, scY: 62, scSize: 13,
      hpBar: { x: 24, y: 75, w: 240, h: 10 }, hpX: 24, hpY: 105, hpSize: 12,
      timerY: 36, timerSize: 26, xpBar: { x: Math.round(cx - 180), y: 51, w: 360, h: 7 }, xpTextY: 77, xpTextSize: 11,
      bossNameY: 115, bossNameSize: 14, bossBarY: 122, bossBarH: 10, bossBarW: 370,
      pause: { x: w - 102, y: 18, w: 82, h: 38 }, full: { x: w - 102 - 6 - 38, y: 18, w: 38, h: 38 }, pauseSize: 13,
      slots, slotLabelSize: 11, slotIdxSize: 10, slotIdxPad: 11, slotDashSize: 16,
      hint: !touchMode, hintX: w - 24, hintY: h - safeB - 24, hintSize: 11,
      fire: { x: w - 87, y: h - safeB - 105, r: 48 },
      stickMinY: h * 0.26
    };
  }

  /* ---- level up ---- */
  if(L.portrait){
    const cardW = Math.min(342, w - 24), cardH = 112, gap = 12;
    const y0 = Math.round(h * 0.30);
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - cardW / 2), y: y0 + i * (cardH + gap), w: cardW, h: cardH });
    L.levelup = { portrait: true, titleY: Math.round(y0 - 66), titleSize: 40, subY: Math.round(y0 - 30), subSize: 14, cards, cardW, cardH };
  } else if(L.compact){
    const cardW = Math.min(250, Math.round(w * 0.27)), gap = 16;
    const total = cardW * 3 + gap * 2;
    const y0 = 128, cardH = Math.max(150, Math.min(214, h - y0 - 18));
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - total / 2 + i * (cardW + gap)), y: y0, w: cardW, h: cardH });
    L.levelup = { portrait: false, titleY: 82, titleSize: 30, subY: 108, subSize: 13, cards, cardW, cardH };
  } else {
    const cardW = Math.min(270, Math.round(w * 0.27)), gap = 20;
    const total = cardW * 3 + gap * 2;
    const y0 = Math.round(h * 0.43), cardH = 194;
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - total / 2 + i * (cardW + gap)), y: y0, w: cardW, h: cardH });
    L.levelup = { portrait: false, titleY: Math.round(h * 0.29), titleSize: 38, subY: Math.round(h * 0.35), subSize: 16, cards, cardW, cardH };
  }

  /* ---- pause ---- */
  if(L.compact){
    L.pause = { titleY: Math.round(h * 0.36), titleSize: 30, subY: Math.round(h * 0.43), subSize: 12,
      resume: { x: Math.round(cx - 125), y: Math.round(h * 0.5 + 10), w: 250, h: 50 },
      menu: { x: Math.round(cx - 125), y: Math.round(h * 0.5 + 70), w: 250, h: 46 }, btnSize: 15 };
  } else {
    L.pause = { titleY: Math.round(h * 0.38), titleSize: 42, subY: Math.round(h * 0.44), subSize: 15,
      resume: { x: Math.round(cx - 130), y: Math.round(h * 0.5 + 34), w: 260, h: 58 },
      menu: { x: Math.round(cx - 130), y: Math.round(h * 0.5 + 108), w: 260, h: 58 }, btnSize: 18 };
  }

  /* ---- end (dead / victory) ---- */
  if(L.compact){
    L.end = { titleY: Math.round(h * 0.30), titleSize: 30, statsY: Math.round(h * 0.40), statsSize: 13, bestY: Math.round(h * 0.47), bestSize: 12,
      retry: { x: Math.round(cx - 135), y: Math.round(h * 0.5 + 16), w: 270, h: 48 },
      menu: { x: Math.round(cx - 135), y: Math.round(h * 0.5 + 72), w: 270, h: 42 }, btnSize: 15 };
  } else {
    L.end = { titleY: Math.round(h * 0.33), titleSize: 42, statsY: Math.round(h * 0.41), statsSize: 18, bestY: Math.round(h * 0.46), bestSize: 15,
      retry: { x: Math.round(cx - 145), y: Math.round(h * 0.5 + 102), w: 290, h: 60 },
      menu: { x: Math.round(cx - 145), y: Math.round(h * 0.5 + 176), w: 290, h: 52 }, btnSize: 18 };
  }
}

/* ───────────────────────────── canvas sizing ───────────────────────────── */
function isTouchDevice(){
  if(touchMode) return true;
  try{ if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; }catch(e){}
  return (navigator.maxTouchPoints || 0) > 0;
}
function viewportSize(){
  let w = window.innerWidth || 390, h = window.innerHeight || 844;
  try{
    const vv = window.visualViewport;
    if(vv && vv.width > 50 && vv.height > 50 && Math.abs((vv.scale || 1) - 1) < 0.01){ w = vv.width; h = vv.height; }
  }catch(e){}
  return { w: Math.max(280, Math.round(w)), h: Math.max(300, Math.round(h)) };
}
function resize(){
  const vs = viewportSize();
  const nw = vs.w, nh = vs.h;
  touchMode = touchMode || isTouchDevice();
  const ndpr = 1;   // DPR = 1 on every device: 1:1 CSS pixel blit (iOS 60fps)
  if(nw === _lw && nh === _lh && ndpr === _ldpr) return;
  _lw = nw; _lh = nh; _ldpr = ndpr;
  W = nw; H = nh; DPR = ndpr;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  try{
    safeT = satEl ? (parseFloat(getComputedStyle(satEl).height) || 0) : 0;
    safeB = sabEl ? (parseFloat(getComputedStyle(sabEl).height) || 0) : 0;
  }catch(e){ safeT = 0; safeB = 0; }
  computeLayout();
  ctx.imageSmoothingEnabled = true;
}
function resizeSoon(){ resize(); setTimeout(resize, 90); setTimeout(resize, 320); }

/* ───────────────────────────── fullscreen & toast ───────────────────────────── */
function fsElement(){
  return document.fullscreenElement || document.webkitFullscreenElement || document.webkitCurrentFullScreenElement || document.mozFullScreenElement || document.msFullscreenElement || null;
}
function fsRequestFn(el){
  return el.requestFullscreen || el.webkitRequestFullscreen || el.webkitRequestFullScreen || el.mozRequestFullScreen || el.msRequestFullscreen || null;
}
function fsExitFn(){
  return document.exitFullscreen || document.webkitExitFullscreen || document.webkitCancelFullScreen || document.mozCancelFullScreen || document.msExitFullscreen || null;
}
function showToast(l1, l2, dur){
  const fs1 = clamp(Math.min(W, H) * 0.038, 12, 16), fs2 = clamp(Math.min(W, H) * 0.031, 10.5, 13.5);
  ctx.font = '400 ' + fs1 + 'px ' + F_UI;
  const w1 = ctx.measureText(l1).width;
  ctx.font = '400 ' + fs2 + 'px ' + F_UI;
  const w2 = l2 ? ctx.measureText(l2).width : 0;
  const padX = 18, padY = 11, gap = l2 ? 5 : 0;
  const w = Math.ceil(Math.max(w1, w2)) + padX * 2;
  const h = Math.ceil(fs1 * 1.25 + gap + (l2 ? fs2 * 1.25 : 0)) + padY * 2;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(22,28,44,0.92)';
  x.beginPath(); x.moveTo(18, 1); x.lineTo(w - 18, 1); x.quadraticCurveTo(w - 1, 1, w - 1, 18); x.lineTo(w - 1, h - 18); x.quadraticCurveTo(w - 1, h - 1, w - 18, h - 1); x.lineTo(18, h - 1); x.quadraticCurveTo(1, h - 1, 1, h - 18); x.lineTo(1, 18); x.quadraticCurveTo(1, 1, 18, 1); x.closePath(); x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 1.5; x.stroke();
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.font = '400 ' + fs1 + 'px ' + F_UI; x.fillStyle = '#fffdf4';
  x.fillText(l1, w / 2, padY + fs1 * 0.95);
  if(l2){
    x.font = '400 ' + fs2 + 'px ' + F_UI; x.fillStyle = '#ffe27a';
    x.fillText(l2, w / 2, padY + fs1 * 1.25 + gap + fs2 * 0.95);
  }
  const fit = w > W - 16 ? (W - 16) / w : 1;
  toast = { c, w, h, t: 0, dur: dur || 3.4, fit };
}
function showFsToast(l1, l2){ if(fsToastShown) return; fsToastShown = true; showToast(l1, l2, 3.6); }
function toggleFullscreen(){
  try{
    if(fsElement()){
      const ex = fsExitFn();
      if(ex){ const pr = ex.call(document); if(pr && pr.then) pr.then(null, function(){}); }
      return;
    }
    const el = document.documentElement;
    const req = fsRequestFn(el);
    if(req){
      let pr;
      try{ pr = req.call(el, { navigationUI: 'hide' }); }
      catch(e){ pr = req.call(el); }
      if(pr && pr.then){
        pr.then(null, function(){
          showFsToast('전체화면을 열 수 없어요', '홈 화면에 추가하면 꽉 차게 열려요');
        });
      }
      return;
    }
  }catch(e){}
  showFsToast('이 브라우저는 전체화면 버튼이 없어요', '공유 → 홈 화면에 추가하면 꽉 차게 열려요');
}
function drawToast(){
  if(!toast) return;
  const k = toast.t / toast.dur;
  let al = 1;
  if(toast.t < 0.16) al = toast.t / 0.16;
  else if(k > 0.84) al = clamp((1 - k) / 0.16, 0, 1);
  const y = H - safeB - (mode === 'playing' ? (L.compact ? 66 : 104) : 34);
  ctx.save();
  ctx.globalAlpha = al;
  ctx.translate(W / 2, y);
  if(toast.fit && toast.fit !== 1) ctx.scale(toast.fit, toast.fit);
  ctx.drawImage(toast.c, -toast.w / 2, -toast.h / 2);
  ctx.restore();
}

/* ───────────────────────────── drawing helpers ───────────────────────────── */
function txt(s, x, y, size, color, align, font){
  ctx.font = size + 'px ' + (font || F_UI);
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}
function txtFit(s, x, y, size, color, align, font, maxW){
  let fs = size;
  ctx.font = size + 'px ' + (font || F_UI);
  const wdt = ctx.measureText(s).width;
  if(wdt > maxW){ fs = Math.max(8, Math.floor(size * maxW / wdt * 10) / 10); ctx.font = fs + 'px ' + (font || F_UI); }
  ctx.fillStyle = color;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}
function circle(x, y, r, fill){
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill; ctx.fill();
}
function ring(x, y, r, stroke, lw){
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
}
function inRect(p, r){ return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
function inCircle(p, c){ const dx = p.x - c.x, dy = p.y - c.y; return dx * dx + dy * dy <= c.r * c.r; }
function drawFsIcon(cx, cy, s, color){
  const h = s / 2, a = s * 0.36, lw = Math.max(2, s * 0.09);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - h + a, cy - h); ctx.lineTo(cx - h, cy - h); ctx.lineTo(cx - h, cy - h + a);
  ctx.moveTo(cx + h - a, cy - h); ctx.lineTo(cx + h, cy - h); ctx.lineTo(cx + h, cy - h + a);
  ctx.moveTo(cx - h + a, cy + h); ctx.lineTo(cx - h, cy + h); ctx.lineTo(cx - h, cy + h - a);
  ctx.moveTo(cx + h - a, cy + h); ctx.lineTo(cx + h, cy + h); ctx.lineTo(cx + h, cy + h - a);
  ctx.stroke();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
function drawFsButton(r){
  ctx.fillStyle = '#101a2c'; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = '#53627c'; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  drawFsIcon(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.40, '#d8e4f3');
}
function drawButton(r, label, color, fontSize){
  ctx.fillStyle = '#111b2e'; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  txtFit(label, r.x + r.w / 2, r.y + r.h * 0.5 + fontSize * 0.38, fontSize, color, 'center', F_UI, r.w - 14);
}

/* ───────────────────────────── core game logic (Main.gd 1:1) ───────────────────────────── */
function startRun(){
  const data = CHARACTERS[selectedCharacter];
  player = { x: 0, y: 0, hp: data.hp, maxHp: data.hp, speed: data.speed, damage: 1.0, magnet: 78.0, color: data.color };
  enemies.length = 0; shots.length = 0; enemyShots.length = 0; orbs.length = 0; mines.length = 0; particles.length = 0;
  weapons = [data.weapon];
  activeWeapon = 0;
  for(const wn of WEAPON_ORDER) cooldowns[wn] = 0.0;
  sessionTime = 0.0; tSec = 0.0; spawnClock = 0.5; kills = 0; score = 0; level = 1; xp = 0; nextXp = 8;
  bossOneSpawned = false; bossTwoSpawned = false; bossTwoDefeated = false;
  invulnerable = 0.0; shake = 0.0; beamTime = 0.0;
  touchMoveId = -1; touchAttacking = false; attackPointerId = null; fireBtnPointer = null;
  mouseDown = false; keys = {};
  upgradeChoices.length = 0;
  endNewRecord = false;
  mode = 'playing';
  sfx('ui');
}

function endRun(won){
  const oldRecord = record;
  if(score > record) record = score;
  endNewRecord = record > oldRecord;
  saveGame();
  mode = won ? 'victory' : 'dead';
  sfx(won ? 'win' : 'lose');
}

function loadSave(){
  try{
    const raw = readStr(SAVE_KEY);
    if(!raw) return;
    const parsed = JSON.parse(raw);
    if(parsed && typeof parsed === 'object' && parsed.high_score != null) record = parseInt(parsed.high_score, 10) || 0;
  }catch(e){}
}
function saveGame(){ writeStr(SAVE_KEY, JSON.stringify({ high_score: record })); }

function aimDir(){
  if(touchAttacking){
    let nearest = null, nd = Infinity;
    for(let i = 0; i < enemies.length; i++){
      const e = enemies[i];
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if(d < nd){ nd = d; nearest = e; }
    }
    if(nearest){
      const dx = nearest.x - player.x, dy = nearest.y - player.y;
      const l = Math.hypot(dx, dy) || 1;
      return [dx / l, dy / l];
    }
  }
  const ax = mouseX - W / 2, ay = mouseY - H / 2;
  const al = Math.hypot(ax, ay);
  if(al < 12) return [1, 0];
  return [ax / al, ay / al];
}

function addShot(x, y, vx, vy, damage, life, color, radius){
  shots.push({ x, y, vx, vy, damage, life, color, radius });
}

function tryAttack(){
  if(!weapons.length) return;
  activeWeapon = clamp(activeWeapon, 0, weapons.length - 1);
  const wn = weapons[activeWeapon];
  if((cooldowns[wn] || 0) > 0) return;
  const ad = aimDir();
  const dx = ad[0], dy = ad[1];
  const ox = player.x + dx * 25.0, oy = player.y + dy * 25.0;
  const power = player.damage;
  if(wn === 'Pulse'){
    addShot(ox, oy, dx * 540, dy * 540, 14 * power, 1.35, '#65f8ff', 5);
    cooldowns[wn] = WEAPON_INFO.Pulse.cool;
    sfx('shoot_pulse');
  } else if(wn === 'Scatter'){
    const spreads = [-0.30, -0.15, 0.0, 0.15, 0.30];
    for(let i = 0; i < spreads.length; i++){
      const a = spreads[i], c = Math.cos(a), s = Math.sin(a);
      const rx = dx * c - dy * s, ry = dx * s + dy * c;
      addShot(ox, oy, rx * 425, ry * 425, 8 * power, 0.92, '#ff82d9', 4);
    }
    cooldowns[wn] = WEAPON_INFO.Scatter.cool;
    sfx('shoot_scatter');
  } else if(wn === 'Orbit'){
    let orbitHit = false;
    for(let i = enemies.length - 1; i >= 0; i--){
      const e = enemies[i];
      if(Math.hypot(e.x - player.x, e.y - player.y) < 155){ damageEnemy(i, 25 * power); orbitHit = true; }
    }
    cooldowns[wn] = orbitHit ? 0.48 : 0.18;
    emitBurst(player.x + dx * 92, player.y + dy * 92, '#ffe16b', 7);
    sfx('shoot_orbit');
  } else if(wn === 'Rail'){
    beamDirX = dx; beamDirY = dy; beamTime = 0.16;
    for(let i = enemies.length - 1; i >= 0; i--){
      const e = enemies[i];
      const ex = e.x - player.x, ey = e.y - player.y;
      const forward = ex * dx + ey * dy;
      const side = Math.abs(ex * dy - ey * dx);
      if(forward > 12 && forward < 900 && side < e.radius + 15) damageEnemy(i, 33 * power);
    }
    cooldowns[wn] = WEAPON_INFO.Rail.cool;
    sfx('shoot_rail');
  } else if(wn === 'Arc'){
    const ti = targetInDirection(dx, dy, 460, 0.65);
    if(ti >= 0){
      const hx = enemies[ti].x, hy = enemies[ti].y;
      damageEnemy(ti, 16 * power);
      let chained = 1, lx = hx, ly = hy;
      for(let j = enemies.length - 1; j >= 0 && chained < 4; j--){
        if(j === ti) continue;
        const e = enemies[j];
        if(Math.hypot(e.x - lx, e.y - ly) < 148){ lx = e.x; ly = e.y; damageEnemy(j, 11 * power); chained++; }
      }
      emitBurst(hx, hy, '#72ff9f', 10);
    }
    cooldowns[wn] = WEAPON_INFO.Arc.cool;
    sfx('shoot_arc');
  } else if(wn === 'Mine'){
    mines.push({ x: player.x + dx * 185, y: player.y + dy * 185, time: 0, damage: 44 * power });
    cooldowns[wn] = WEAPON_INFO.Mine.cool;
    sfx('shoot_mine');
  }
}

function targetInDirection(dx, dy, maxDistance, cosLimit){
  let best = -1, bestDist = maxDistance;
  for(let i = 0; i < enemies.length; i++){
    const e = enemies[i];
    const ox = e.x - player.x, oy = e.y - player.y;
    const dist = Math.hypot(ox, oy);
    if(dist < bestDist && dist > 8){
      const dot = (ox / dist) * dx + (oy / dist) * dy;
      if(dot > cosLimit){ best = i; bestDist = dist; }
    }
  }
  return best;
}

function updateOwnedEffects(dt){
  if(weapons.indexOf('Orbit') >= 0){
    const t = tSec;
    const gate = Math.floor(t * 5.0);
    if(gate !== Math.floor((t - dt) * 5.0)){
      for(let i = enemies.length - 1; i >= 0; i--){
        const e = enemies[i];
        if(Math.hypot(e.x - player.x, e.y - player.y) < 120) damageEnemy(i, 7.0 * player.damage);
      }
    }
  }
}

function spawnEnemy(){
  if(enemies.length >= 38) return;
  const angle = Math.random() * TAU;
  const distance = rnd(520, 690);
  const ex = player.x + Math.cos(angle) * distance, ey = player.y + Math.sin(angle) * distance;
  const t = sessionTime;
  let type = 'skitter';
  const roll = Math.random();
  if(t > 35 && roll < 0.22) type = 'gunner';
  if(t > 65 && roll > 0.54 && roll < 0.78) type = 'brute';
  if(t > 105 && roll >= 0.78) type = 'dasher';
  const scale = 1.0 + t / 200.0;
  const e = { x: ex, y: ey, type, hp: 24 * scale, maxHp: 24 * scale, speed: 72.0, radius: 14.0, color: '#ff527c',
    fire: rnd(0.4, 1.8), dash: rnd(1.3, 2.4), contact: 0.0 };
  if(type === 'gunner'){ e.hp = 22 * scale; e.maxHp = e.hp; e.speed = 48; e.radius = 13; e.color = '#bb70ff'; }
  else if(type === 'brute'){ e.hp = 78 * scale; e.maxHp = e.hp; e.speed = 36; e.radius = 22; e.color = '#ff9a45'; }
  else if(type === 'dasher'){ e.hp = 37 * scale; e.maxHp = e.hp; e.speed = 105; e.radius = 15; e.color = '#ffe064'; }
  enemies.push(e);
}

function spawnBoss(finalBoss){
  const angle = Math.random() * TAU;
  const bx = player.x + Math.cos(angle) * 610, by = player.y + Math.sin(angle) * 610;
  const hp = finalBoss ? 820.0 : 520.0;
  const name = finalBoss ? 'VOID EMPEROR' : 'GATEKEEPER';
  const color = finalBoss ? '#ff397e' : '#65f8ff';
  enemies.push({ x: bx, y: by, type: finalBoss ? 'boss2' : 'boss1', hp, maxHp: hp, speed: finalBoss ? 50 : 42, radius: 42.0,
    color, fire: 0.8, dash: 0, contact: 0, name });
  emitBurst(bx, by, color, 24);
  sfx('boss');
}

function enemyFire(x, y, dx, dy, speed, damage, color){
  const l = Math.hypot(dx, dy) || 1;
  enemyShots.push({ x, y, vx: dx / l * speed, vy: dy / l * speed, damage, life: 3.2, color });
}

function updateEnemies(dt){
  for(let i = enemies.length - 1; i >= 0; i--){
    const e = enemies[i];
    const ox = player.x - e.x, oy = player.y - e.y;
    const dist = Math.hypot(ox, oy);
    const inv = dist > 0.001 ? 1 / dist : 0;
    const dx = dist > 0.001 ? ox * inv : 1, dy = dist > 0.001 ? oy * inv : 0;
    let speed = e.speed;
    e.fire -= dt;
    if(e.type === 'gunner'){
      if(dist > 330) { e.x += dx * speed * dt; e.y += dy * speed * dt; }
      else if(dist < 245){ e.x -= dx * speed * dt; e.y -= dy * speed * dt; }
      if(e.fire <= 0 && dist < 580){ enemyFire(e.x, e.y, dx, dy, 235, 9, '#c78bff'); e.fire = 1.55; }
    } else if(e.type === 'boss1' || e.type === 'boss2'){
      e.x += dx * speed * dt; e.y += dy * speed * dt;
      if(e.fire <= 0){
        if(e.type === 'boss1'){
          const spreads = [-0.24, 0.0, 0.24];
          for(let s = 0; s < 3; s++){
            const a = spreads[s], c = Math.cos(a), sn = Math.sin(a);
            enemyFire(e.x, e.y, dx * c - dy * sn, dx * sn + dy * c, 250, 12, '#63efff');
          }
          e.fire = 1.18;
        } else {
          for(let n = 0; n < 10; n++){
            const a = n * TAU / 10 + sessionTime;
            enemyFire(e.x, e.y, Math.cos(a), Math.sin(a), 220, 10, '#ff5d8f');
          }
          e.fire = 1.32;
        }
      }
    } else if(e.type === 'dasher'){
      e.dash -= dt;
      if(e.dash <= 0){ speed = 310; e.dash = 2.2; } else { speed = 72; }
      e.x += dx * speed * dt; e.y += dy * speed * dt;
    } else {
      e.x += dx * speed * dt; e.y += dy * speed * dt;
    }
    e.contact = Math.max(0, e.contact - dt);
    if(dist < e.radius + 21 && e.contact <= 0){
      if(invulnerable <= 0){
        player.hp -= (e.type === 'brute') ? 17.0 : ((e.type === 'boss1' || e.type === 'boss2') ? 24.0 : 11.0);
        invulnerable = 0.58;
        shake = 7.0;
        emitBurst(player.x, player.y, '#ff5b78', 6);
        sfx('hurt');
      }
      e.contact = 0.55;
    }
  }
}

function updateProjectiles(dt){
  for(let si = shots.length - 1; si >= 0; si--){
    const s = shots[si];
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.life -= dt;
    let removeShot = false;
    for(let ei = enemies.length - 1; ei >= 0; ei--){
      const e = enemies[ei];
      if(Math.hypot(s.x - e.x, s.y - e.y) < e.radius + s.radius){
        damageEnemy(ei, s.damage);
        emitBurst(s.x, s.y, s.color, 4);
        removeShot = true;
        break;
      }
    }
    if(removeShot || s.life <= 0) shots.splice(si, 1);
  }
}

function updateEnemyShots(dt){
  for(let i = enemyShots.length - 1; i >= 0; i--){
    const s = enemyShots[i];
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.life -= dt;
    if(Math.hypot(s.x - player.x, s.y - player.y) < 23 && invulnerable <= 0){
      player.hp -= s.damage;
      invulnerable = 0.55;
      shake = 6.0;
      emitBurst(player.x, player.y, '#ff5977', 5);
      sfx('hurt');
      enemyShots.splice(i, 1);
    } else if(s.life <= 0){
      enemyShots.splice(i, 1);
    }
  }
}

function updateMines(dt){
  for(let i = mines.length - 1; i >= 0; i--){
    const m = mines[i];
    m.time += dt;
    let trigger = false;
    for(let j = 0; j < enemies.length; j++){
      if(Math.hypot(m.x - enemies[j].x, m.y - enemies[j].y) < 94){ trigger = true; break; }
    }
    if(trigger || m.time > 8.0){
      for(let j = enemies.length - 1; j >= 0; j--){
        if(Math.hypot(m.x - enemies[j].x, m.y - enemies[j].y) < 122) damageEnemy(j, m.damage);
      }
      emitBurst(m.x, m.y, '#ff935c', 18);
      sfx('kill', 0.8);
      mines.splice(i, 1);
    }
  }
}

function updateOrbs(dt){
  for(let i = orbs.length - 1; i >= 0; i--){
    const orb = orbs[i];
    const ox = player.x - orb.x, oy = player.y - orb.y;
    const d = Math.hypot(ox, oy);
    if(d < player.magnet){
      const step = Math.min(550 * dt, d);
      if(d > 0){ orb.x += ox / d * step; orb.y += oy / d * step; }
    }
    if(d < 25.0){
      xp += orb.value | 0;
      orbs.splice(i, 1);
      sfx('xp');
      if(xp >= nextXp){
        xp -= nextXp;
        level += 1;
        nextXp = 8 + level * 3;
        openLevelup();
        return;
      }
    }
  }
}

function updateParticles(dt){
  const decay = Math.pow(0.91, dt * 60);
  for(let i = particles.length - 1; i >= 0; i--){
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= decay; p.vy *= decay;
    p.life -= dt;
    if(p.life <= 0) particles.splice(i, 1);
  }
}

function damageEnemy(index, damage){
  if(index < 0 || index >= enemies.length) return;
  const e = enemies[index];
  e.hp -= damage;
  if(e.hp <= 0){
    const ex = e.x, ey = e.y;
    const boss = e.type === 'boss1' || e.type === 'boss2';
    kills += 1;
    score += boss ? 100 : (e.type === 'brute' ? 35 : 20);
    const orbCount = boss ? 10 : (e.type === 'brute' ? 2 : 1);
    for(let n = 0; n < orbCount; n++){
      const a = Math.random() * TAU, r = rnd(0, 36);
      orbs.push({ x: ex + Math.cos(a) * r, y: ey + Math.sin(a) * r, value: boss ? 2 : 1 });
    }
    emitBurst(ex, ey, e.color, boss ? 18 : 9);
    sfx('kill');
    if(e.type === 'boss2'){
      bossTwoDefeated = true;
      enemies.splice(index, 1);
      endRun(true);
      return;
    }
    enemies.splice(index, 1);
  } else {
    sfx('hit');
  }
}

function emitBurst(x, y, color, count){
  if(particles.length >= MAX_PARTICLES) return;
  for(let i = 0; i < count && particles.length < MAX_PARTICLES; i++){
    const a = Math.random() * TAU, sp = rnd(35, 190);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, life: rnd(0.18, 0.5), maxLife: 0.5, size: rnd(2, 5) });
  }
}

function openLevelup(){
  upgradeChoices.length = 0;
  const pool = [
    { id:'damage', title:'과충전 코어', desc:'모든 무기 피해량 +20%', color:'#66f6ff' },
    { id:'speed', title:'위상 부츠', desc:'이동 속도 +12%', color:'#77ffb0' },
    { id:'health', title:'나노 수복', desc:'최대 체력 +20, 즉시 회복', color:'#ff6e8c' },
    { id:'magnet', title:'수집 자장', desc:'경험치 흡수 범위 +45%', color:'#ffe16b' },
    { id:'rapid', title:'퀵 리로더', desc:'무기 재사용 대기 -12%', color:'#bf8cff' }
  ];
  for(const wn of WEAPON_ORDER){
    if(weapons.indexOf(wn) < 0) pool.push({ id:'weapon:' + wn, title: WEAPON_INFO[wn].label + ' 해금', desc: WEAPON_DESC[wn], color: WEAPON_INFO[wn].color });
  }
  while(upgradeChoices.length < 3 && pool.length > 0){
    const idx = Math.floor(Math.random() * pool.length);
    upgradeChoices.push(pool[idx]);
    pool.splice(idx, 1);
  }
  mode = 'levelup';
  sfx('levelup');
}

function applyUpgrade(index){
  if(index >= upgradeChoices.length) return;
  const id = upgradeChoices[index].id;
  if(id === 'damage') player.damage *= 1.20;
  else if(id === 'speed') player.speed *= 1.12;
  else if(id === 'health'){ player.maxHp += 20.0; player.hp = Math.min(player.maxHp, player.hp + 35.0); }
  else if(id === 'magnet') player.magnet *= 1.45;
  else if(id === 'rapid'){ for(const k of WEAPON_ORDER) cooldowns[k] = (cooldowns[k] || 0) * 0.88; }
  else if(id.indexOf('weapon:') === 0){
    const wn = id.slice(7);
    if(weapons.indexOf(wn) < 0) weapons.push(wn);
  }
  upgradeChoices.length = 0;
  mode = 'playing';
  sfx('ui');
  if(xp >= nextXp){
    xp -= nextXp;
    level += 1;
    nextXp = 8 + level * 3;
    openLevelup();
  }
}

function updateGame(dt){
  sessionTime += dt; tSec += dt;
  invulnerable = Math.max(0, invulnerable - dt);
  beamTime = Math.max(0, beamTime - dt);
  shake = Math.max(0, shake - dt * 17);
  for(const wn of WEAPON_ORDER) cooldowns[wn] = Math.max(0, (cooldowns[wn] || 0) - dt);

  let mx = 0, my = 0;
  if(keys['a'] || keys['arrowleft']) mx -= 1;
  if(keys['d'] || keys['arrowright']) mx += 1;
  if(keys['w'] || keys['arrowup']) my -= 1;
  if(keys['s'] || keys['arrowdown']) my += 1;
  if(touchMoveId !== -1){
    const sx = touchPosX - touchOriginX, sy = touchPosY - touchOriginY;
    const sl = Math.hypot(sx, sy);
    if(sl > 8){ const k = Math.min(sl, 62) / 62 / sl; mx += sx * k; my += sy * k; }
  }
  const ml = Math.hypot(mx, my);
  if(ml > 1){ mx /= ml; my /= ml; }
  player.x += mx * player.speed * dt;
  player.y += my * player.speed * dt;

  if(mouseDown || keys[' '] || touchAttacking) tryAttack();
  updateOwnedEffects(dt);

  spawnClock -= dt;
  if(spawnClock <= 0){ spawnEnemy(); spawnClock = Math.max(0.35, 1.18 - sessionTime * 0.0018); }
  if(sessionTime >= 145 && !bossOneSpawned){ bossOneSpawned = true; spawnBoss(false); }
  if(sessionTime >= 265 && !bossTwoSpawned){ bossTwoSpawned = true; spawnBoss(true); }

  updateEnemies(dt);
  updateProjectiles(dt);
  updateEnemyShots(dt);
  updateMines(dt);
  updateOrbs(dt);
  updateParticles(dt);
  if(mode === 'playing' && player.hp <= 0) endRun(false);
}

/* ───────────────────────────── rendering ───────────────────────────── */
function drawBackground(w, h){
  ctx.fillStyle = BASE_BG; ctx.fillRect(0, 0, w, h);
  const px = player ? player.x : 0, py = player ? player.y : 0;
  const ox = fposmod(-px, 64), oy = fposmod(-py, 64);
  ctx.strokeStyle = GRID; ctx.lineWidth = 1;
  ctx.beginPath();
  const xMax = Math.floor(w / 64) + 1, yMax = Math.floor(h / 64) + 1;
  for(let x = -1; x <= xMax; x++){ const sx = Math.round(ox + x * 64) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, h); }
  for(let y = -1; y <= yMax; y++){ const sy = Math.round(oy + y * 64) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(w, sy); }
  ctx.stroke();
  const dx = fposmod(-px, 128), dy = fposmod(-py, 128);
  ctx.fillStyle = '#243553';
  const xd = Math.floor(w / 128) + 1, yd = Math.floor(h / 128) + 1;
  for(let x = -1; x <= xd; x++){
    for(let y = -1; y <= yd; y++) ctx.fillRect(dx + x * 128 - 2, dy + y * 128 - 2, 4, 4);
  }
}

function drawMenu(w, h){
  const m = L.menu, cx = w / 2;
  drawFsButton(L.menuFs);
  txt('NEON', cx, m.titleY, m.titleSize, '#5ff8ff', 'center', F_TITLE);
  txt('ARENA', cx, m.subY, m.subSize, '#f4f5ff', 'center', F_TITLE);
  txtFit('SURVIVE THE VOID  /  05:00', cx, m.tagY, m.tagSize, '#8a9bb8', 'center', F_PIX, w - 24);
  for(let i = 0; i < 3; i++){
    const r = m.cards[i], c = CHARACTERS[i], sel = i === selectedCharacter;
    ctx.fillStyle = '#111b30'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = sel ? c.color : '#293650'; ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    if(m.portrait){
      const ix = r.x + 56, iy = r.y + r.h / 2;
      circle(ix, iy, 26, rgba(c.color, 0.16));
      ctx.fillStyle = c.color; ctx.fillRect(ix - 10, iy - 15, 20, 28);
      ctx.fillStyle = '#d8e8f5'; ctx.fillRect(ix - 15, iy + 13, 30, 10);
      txtFit(c.name, r.x + 100, r.y + 40, 20, c.color, 'left', F_TITLE, r.w - 116);
      txtFit(c.title, r.x + 100, r.y + 64, 15, '#e7edf9', 'left', F_UI, r.w - 116);
      txtFit(c.desc, r.x + 100, r.y + 88, 12, '#8e9bb4', 'left', F_UI, r.w - 116);
    } else {
      const u = r.h / 196;
      circle(r.x + r.w / 2, r.y + 53 * u, 24 * u, rgba(c.color, 0.16));
      ctx.fillStyle = c.color; ctx.fillRect(r.x + r.w / 2 - 10 * u, r.y + 37 * u, 20 * u, 28 * u);
      ctx.fillStyle = '#d8e8f5'; ctx.fillRect(r.x + r.w / 2 - 15 * u, r.y + 65 * u, 30 * u, 10 * u);
      txtFit(c.name, r.x + r.w / 2, r.y + 111 * u, 20 * u, c.color, 'center', F_TITLE, r.w - 10);
      txtFit(c.title, r.x + r.w / 2, r.y + 137 * u, 14 * u, '#e7edf9', 'center', F_UI, r.w - 10);
      txtFit(c.desc, r.x + r.w / 2, r.y + 162 * u, 12 * u, '#8e9bb4', 'center', F_UI, r.w - 10);
    }
  }
  const pr = m.play;
  ctx.fillStyle = '#163a4b'; ctx.fillRect(pr.x, pr.y, pr.w, pr.h);
  ctx.strokeStyle = '#5ff8ff'; ctx.lineWidth = 2; ctx.strokeRect(pr.x + 1, pr.y + 1, pr.w - 2, pr.h - 2);
  txtFit('ENTER THE ARENA', cx, pr.y + pr.h * 0.63, Math.round(pr.h * 0.33), '#80fcff', 'center', F_TITLE, pr.w - 16);
  const hint = touchMode ? 'LEFT STICK MOVE  ·  RIGHT TOUCH ATTACK' : 'WASD MOVE  ·  MOUSE AIM / ATTACK  ·  1–6 SWITCH WEAPONS';
  txtFit(hint, cx, m.hintY, m.hintSize, '#7c8da8', 'center', F_PIX, w - 16);
  txt('BEST  ' + record, m.bestX, m.bestY, m.bestSize, '#b9c6df', 'right', F_PIX);
}

function drawEnemy(e, ox, oy){
  const x = e.x + ox, y = e.y + oy, r = e.radius, col = e.color;
  circle(x, y, r + 9, rgba(col, 0.10));
  if(e.type === 'boss1' || e.type === 'boss2'){
    circle(x, y, r, '#10172a'); ring(x, y, r, col, 3);
    ctx.fillStyle = col; ctx.fillRect(x - 12, y - 12, 24, 24);
    ctx.fillStyle = '#fff0f4'; ctx.fillRect(x - 5, y - 5, 10, 10);
    ctx.strokeStyle = col; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - r - 12, y); ctx.lineTo(x - r + 7, y); ctx.moveTo(x + r - 7, y); ctx.lineTo(x + r + 12, y); ctx.stroke();
  } else {
    circle(x, y, r, '#111a2b'); ring(x, y, r, col, 2);
    if(e.type === 'brute'){
      ctx.fillStyle = col; ctx.fillRect(x - 9, y - 8, 18, 16);
      ctx.fillStyle = '#fff1df'; ctx.fillRect(x - 4, y - 3, 8, 6);
    } else if(e.type === 'gunner'){
      ctx.fillStyle = col; ctx.fillRect(x - 7, y - 7, 14, 14);
      ctx.strokeStyle = '#f7eaff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 14, y); ctx.stroke();
    } else {
      ctx.fillStyle = col; ctx.fillRect(x - 5, y - 7, 10, 14);
      ctx.fillStyle = '#fff4e9'; ctx.fillRect(x - 2, y - 3, 4, 5);
    }
    if(e.hp < e.maxHp){
      ctx.fillStyle = '#293449'; ctx.fillRect(x - r, y - r - 9, r * 2, 3);
      ctx.fillStyle = '#ff7893'; ctx.fillRect(x - r, y - r - 9, r * 2 * clamp(e.hp / e.maxHp, 0, 1), 3);
    }
  }
}

function drawPlayer(w, h, jx, jy){
  const px = w / 2 + jx, py = h / 2 + jy, c = player.color;
  if(invulnerable > 0 && Math.floor(nowMs / 70) % 2 === 0) return;
  const ad = aimDir();
  if(weapons.indexOf('Orbit') >= 0){
    for(let n = 0; n < 3; n++){
      const a = nowMs / 370 + n * TAU / 3;
      const bx = px + Math.cos(a) * 82, by = py + Math.sin(a) * 82;
      circle(bx, by, 11, rgba('#ffe16b', 0.25));
      const tx = Math.sin(a), ty = -Math.cos(a);
      ctx.strokeStyle = '#ffe16b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx - tx * 9, by - ty * 9); ctx.lineTo(bx + tx * 9, by + ty * 9); ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }
  if(beamTime > 0){
    ctx.strokeStyle = rgba('#b5a3ff', 0.18); ctx.lineWidth = 22;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + beamDirX * 920, py + beamDirY * 920); ctx.stroke();
    ctx.strokeStyle = '#e5dcff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + beamDirX * 920, py + beamDirY * 920); ctx.stroke();
  }
  circle(px, py, 28, rgba(c, 0.12));
  circle(px, py, 18, '#111a2b');
  ring(px, py, 18, c, 2);
  ctx.fillStyle = c; ctx.fillRect(px - 9, py - 10, 18, 20);
  ctx.fillStyle = '#f6ffff'; ctx.fillRect(px - 5, py - 5, 10, 10);
  ctx.strokeStyle = '#e9ffff'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + ad[0] * 25, py + ad[1] * 25); ctx.stroke();
  ctx.fillStyle = '#a7b6cc'; ctx.fillRect(px - 4, py + 17, 8, 5);
}

function drawWorld(w, h){
  const jx = shake > 0 ? rnd(-shake, shake) : 0;
  const jy = shake > 0 ? rnd(-shake, shake) : 0;
  const ox = w / 2 + jx - player.x, oy = h / 2 + jy - player.y;

  for(let i = 0; i < orbs.length; i++){
    const o = orbs[i], x = o.x + ox, y = o.y + oy;
    circle(x, y, 9, 'rgba(106,255,200,0.14)');
    ctx.fillStyle = '#6affc8'; ctx.fillRect(x - 3, y - 3, 6, 6);
  }
  for(let i = 0; i < mines.length; i++){
    const m = mines[i], x = m.x + ox, y = m.y + oy;
    circle(x, y, 12 + Math.sin(m.time * 7) * 2, rgba('#ff935c', 0.16));
    ctx.fillStyle = '#ff935c'; ctx.fillRect(x - 6, y - 6, 12, 12);
    ctx.fillStyle = '#fff0cf'; ctx.fillRect(x - 2, y - 2, 4, 4);
  }
  for(let i = 0; i < shots.length; i++){
    const s = shots[i], x = s.x + ox, y = s.y + oy;
    circle(x, y, s.radius + 4, rgba(s.color, 0.18));
    circle(x, y, s.radius, s.color);
  }
  for(let i = 0; i < enemyShots.length; i++){
    const s = enemyShots[i], x = s.x + ox, y = s.y + oy;
    circle(x, y, 8, rgba(s.color, 0.19));
    circle(x, y, 4.5, s.color);
  }
  for(let i = 0; i < enemies.length; i++) drawEnemy(enemies[i], ox, oy);
  drawPlayer(w, h, jx, jy);
  for(let i = 0; i < particles.length; i++){
    const p = particles[i];
    const x = p.x + ox, y = p.y + oy;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  if(mode === 'playing' && touchMoveId !== -1){
    circle(touchOriginX, touchOriginY, 58, rgba('#7beef5', 0.09));
    ring(touchOriginX, touchOriginY, 58, rgba('#7beef5', 0.38), 2);
    const sx = touchPosX - touchOriginX, sy = touchPosY - touchOriginY;
    const sl = Math.hypot(sx, sy);
    const lim = sl > 46 ? 46 / sl : 1;
    circle(touchOriginX + sx * lim, touchOriginY + sy * lim, 20, rgba('#72ecf5', 0.55));
  }
  if(touchMode && mode === 'playing' && L.hud.fire){
    const f = L.hud.fire;
    circle(f.x, f.y, f.r, rgba('#ff5f9a', 0.20));
    ring(f.x, f.y, f.r - 9, rgba('#ff75a7', 0.52), 3);
    txt('FIRE', f.x, f.y + 6, Math.round(f.r * 0.36), '#ffddeb', 'center', F_PIX);
  }
}

function drawHud(w, h){
  const H2 = L.hud, cx = w / 2;
  // left panel
  ctx.fillStyle = 'rgba(11,19,37,0.88)';
  ctx.fillRect(H2.panel.x, H2.panel.y, H2.panel.w, H2.panel.h);
  txtFit('LV ' + level + '   ' + CHARACTERS[selectedCharacter].name, H2.lvX, H2.lvY, H2.lvSize, '#f1f6ff', 'left', F_PIX, H2.panel.w - 22);
  txtFit('SCORE  ' + score + '    K.O. ' + kills, H2.scX, H2.scY, H2.scSize, '#9aabc3', 'left', F_PIX, H2.panel.w - 22);
  ctx.fillStyle = '#26334b'; ctx.fillRect(H2.hpBar.x, H2.hpBar.y, H2.hpBar.w, H2.hpBar.h);
  ctx.fillStyle = '#ff6486';
  ctx.fillRect(H2.hpBar.x, H2.hpBar.y, H2.hpBar.w * clamp(player.hp / player.maxHp, 0, 1), H2.hpBar.h);
  txt('HP  ' + Math.trunc(player.hp) + ' / ' + Math.trunc(player.maxHp), H2.hpX, H2.hpY, H2.hpSize, '#d2dced', 'left', F_PIX);

  // timer + xp
  const remain = Math.max(0, RUN_LENGTH - sessionTime);
  const mm = Math.floor(remain / 60), ss = Math.floor(remain) % 60;
  const timerText = (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  txt(timerText, cx, H2.timerY, H2.timerSize, '#edf7ff', 'center', F_PIX);
  ctx.fillStyle = '#243149'; ctx.fillRect(H2.xpBar.x, H2.xpBar.y, H2.xpBar.w, H2.xpBar.h);
  ctx.fillStyle = '#63e9d2';
  ctx.fillRect(H2.xpBar.x, H2.xpBar.y, H2.xpBar.w * clamp(xp / nextXp, 0, 1), H2.xpBar.h);
  txt('XP  ' + xp + ' / ' + nextXp, cx, H2.xpTextY, H2.xpTextSize, '#8b9bb5', 'center', F_PIX);

  // boss bar
  let boss = null;
  for(let i = 0; i < enemies.length; i++){ if(enemies[i].type === 'boss1' || enemies[i].type === 'boss2'){ boss = enemies[i]; break; } }
  if(boss){
    const bw = H2.bossBarW, bx = cx - bw / 2;
    txt(boss.name, cx, H2.bossNameY, H2.bossNameSize, boss.color, 'center', F_PIX);
    ctx.fillStyle = '#31334a'; ctx.fillRect(bx, H2.bossBarY, bw, H2.bossBarH);
    ctx.fillStyle = boss.color; ctx.fillRect(bx, H2.bossBarY, bw * clamp(boss.hp / boss.maxHp, 0, 1), H2.bossBarH);
  }

  // pause + fullscreen buttons
  const pb = H2.pause;
  ctx.fillStyle = '#101a2c'; ctx.fillRect(pb.x, pb.y, pb.w, pb.h);
  ctx.strokeStyle = '#53627c'; ctx.lineWidth = 1; ctx.strokeRect(pb.x + 0.5, pb.y + 0.5, pb.w - 1, pb.h - 1);
  txtFit('Ⅱ  ESC', pb.x + pb.w / 2, pb.y + pb.h * 0.5 + H2.pauseSize * 0.36, H2.pauseSize, '#d8e4f3', 'center', F_PIX, pb.w - 6);
  drawFsButton(H2.full);

  // weapon slots
  for(let i = 0; i < 6; i++){
    const r = H2.slots[i];
    const owned = i < weapons.length;
    const col = owned ? WEAPON_INFO[weapons[i]].color : '#46516a';
    ctx.fillStyle = 'rgba(17,26,43,0.96)'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const active = owned && i === activeWeapon;
    ctx.strokeStyle = active ? col : '#2b3851'; ctx.lineWidth = active ? 2 : 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    if(owned){
      txtFit(WEAPON_INFO[weapons[i]].label, r.x + r.w / 2, r.y + r.h * 0.43, H2.slotLabelSize, col, 'center', F_UI, r.w - 6);
      txt(String(i + 1), r.x + r.w / 2, r.y + r.h - H2.slotIdxPad, H2.slotIdxSize, '#92a0b7', 'center', F_PIX);
    } else {
      txt('—', r.x + r.w / 2, r.y + r.h * 0.6, H2.slotDashSize, '#53617a', 'center', F_UI);
    }
  }
  if(H2.hint) txtFit('CLICK / SPACE  ATTACK', H2.hintX, H2.hintY, H2.hintSize, '#74849f', 'right', F_PIX, w - 24);
}

function drawLevelup(w, h){
  const U = L.levelup, cx = w / 2;
  ctx.fillStyle = 'rgba(5,9,18,0.78)'; ctx.fillRect(0, 0, w, h);
  txt('LEVEL UP', cx, U.titleY, U.titleSize, '#76f8e4', 'center', F_TITLE);
  txt('업그레이드를 하나 선택하세요', cx, U.subY, U.subSize, '#c7d2e5', 'center', F_UI);
  for(let i = 0; i < upgradeChoices.length; i++){
    const r = U.cards[i], u = upgradeChoices[i];
    ctx.fillStyle = '#101a2e'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = rgba(u.color, 0.9); ctx.lineWidth = 2;
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    if(U.portrait){
      const ix = r.x + 42, iy = r.y + 44;
      circle(ix, iy, 16, rgba(u.color, 0.24));
      ctx.fillStyle = u.color; ctx.fillRect(ix - 5, iy - 5, 10, 10);
      txtFit(u.title, r.x + 72, r.y + 42, 19, u.color, 'left', F_UI, r.w - 90);
      txtFit(u.desc, r.x + 72, r.y + 68, 13, '#d6deeb', 'left', F_UI, r.w - 90);
      txt('[' + (i + 1) + '] 선택', r.x + 72, r.y + 94, 12, '#8291a9', 'left', F_UI);
    } else {
      const cy = r.y + r.h * 0.24, sq = r.y + r.h * 0.215;
      circle(r.x + r.w / 2, cy, Math.min(16, r.h * 0.085), rgba(u.color, 0.24));
      ctx.fillStyle = u.color; ctx.fillRect(r.x + r.w / 2 - 5, sq, 10, 10);
      txtFit(u.title, r.x + r.w / 2, r.y + r.h * 0.49, U.compact ? 17 : 18, u.color, 'center', F_UI, r.w - 14);
      txtFit(u.desc, r.x + r.w / 2, r.y + r.h * 0.66, U.compact ? 12 : 13, '#d6deeb', 'center', F_UI, r.w - 12);
      txt('[' + (i + 1) + '] 선택', r.x + r.w / 2, r.y + r.h - 18, U.compact ? 11 : 12, '#8291a9', 'center', F_UI);
    }
  }
}

function drawPause(w, h){
  const P = L.pause, cx = w / 2;
  ctx.fillStyle = 'rgba(4,8,18,0.78)'; ctx.fillRect(0, 0, w, h);
  txt('PAUSED', cx, P.titleY, P.titleSize, '#e9f3ff', 'center', F_TITLE);
  txt('잠깐 숨을 고르세요', cx, P.subY, P.subSize, '#9eacc2', 'center', F_UI);
  drawButton(P.resume, '계속하기', '#5ff8ff', P.btnSize);
  drawButton(P.menu, '메인 메뉴', '#b5c2d7', P.btnSize);
}

function drawEnd(w, h, won){
  const E = L.end, cx = w / 2;
  ctx.fillStyle = 'rgba(4,8,18,0.84)'; ctx.fillRect(0, 0, w, h);
  const title = won ? 'ARENA CLEARED' : 'SIGNAL LOST';
  const titleColor = won ? '#73ffe4' : '#ff6b8e';
  txtFit(title, cx, E.titleY, E.titleSize, titleColor, 'center', F_TITLE, w - 20);
  txtFit('SCORE   ' + score + '      K.O.   ' + kills + '      LV   ' + level, cx, E.statsY, E.statsSize, '#e1e9f7', 'center', F_PIX, w - 16);
  txtFit('BEST   ' + record + (endNewRecord ? '   ·   NEW RECORD!' : ''), cx, E.bestY, E.bestSize, '#ffd973', 'center', F_PIX, w - 16);
  drawButton(E.retry, '다시 도전하기', titleColor, E.btnSize);
  drawButton(E.menu, '메인 메뉴', '#b5c2d7', E.btnSize);
}

function render(){
  const w = W, h = H;
  drawBackground(w, h);
  if(mode === 'menu'){ drawMenu(w, h); drawToast(); return; }
  if(!player){ drawMenu(w, h); drawToast(); return; }
  drawWorld(w, h);
  drawHud(w, h);
  if(mode === 'levelup') drawLevelup(w, h);
  else if(mode === 'paused') drawPause(w, h);
  else if(mode === 'dead') drawEnd(w, h, false);
  else if(mode === 'victory') drawEnd(w, h, true);
  drawToast();
}

/* ───────────────────────────── input ───────────────────────────── */
function evPos(e){ return { x: e.clientX, y: e.clientY }; }

function handleMenuPointer(p, e){
  const isTouch = e.pointerType !== 'mouse';
  if(inRect(p, L.menuFs)){ if(!isTouch) mouseDown = false; toggleFullscreen(); return; }
  for(let i = 0; i < 3; i++){
    if(inRect(p, L.menu.cards[i])){ if(!isTouch) mouseDown = false; selectedCharacter = i; sfx('ui'); return; }
  }
  if(inRect(p, L.menu.play)){ startRun(); return; }
  if(!isTouch) mouseDown = false;
}

function handlePlayingPointerDown(p, e){
  const isTouch = e.pointerType !== 'mouse';
  const H2 = L.hud;
  if(inRect(p, H2.full)){ if(!isTouch) mouseDown = false; toggleFullscreen(); return; }
  if(inRect(p, H2.pause)){ if(!isTouch) mouseDown = false; mode = 'paused'; sfx('ui'); return; }
  for(let i = 0; i < weapons.length; i++){
    if(inRect(p, H2.slots[i])){ activeWeapon = i; sfx('ui', 0.7); if(!isTouch) mouseDown = false; return; }
  }
  if(touchMode && H2.fire && inCircle(p, H2.fire)){
    touchAttacking = true; attackPointerId = e.pointerId; fireBtnPointer = e.pointerId;
    if(!isTouch) mouseDown = false;
    return;
  }
  if(isTouch){
    mouseX = p.x; mouseY = p.y;
    if(p.x < W * 0.52 && p.y > H2.stickMinY && touchMoveId === -1){
      touchMoveId = e.pointerId; touchOriginX = p.x; touchOriginY = p.y; touchPosX = p.x; touchPosY = p.y;
    } else {
      touchAttacking = true; attackPointerId = e.pointerId; touchPosX = p.x; touchPosY = p.y;
    }
  }
}

function onDown(e){
  e.preventDefault();
  unlockAudio();
  if(e.pointerType !== 'mouse') touchMode = true;
  const p = evPos(e);
  if(e.pointerType === 'mouse'){
    mouseX = p.x; mouseY = p.y;
    if(e.button !== 0) return;
    mouseDown = true;
  }
  if(mode === 'menu'){
    handleMenuPointer(p, e);
  } else if(mode === 'playing'){
    handlePlayingPointerDown(p, e);
  } else if(mode === 'levelup'){
    for(let i = 0; i < upgradeChoices.length; i++){
      if(inRect(p, L.levelup.cards[i])){ applyUpgrade(i); return; }
    }
    if(e.pointerType === 'mouse') mouseDown = false;
  } else if(mode === 'paused'){
    if(inRect(p, L.pause.resume)){ mode = 'playing'; sfx('ui'); }
    else if(inRect(p, L.pause.menu)){ mode = 'menu'; sfx('ui'); }
    if(e.pointerType === 'mouse') mouseDown = false;
  } else if(mode === 'dead' || mode === 'victory'){
    if(inRect(p, L.end.retry)){ startRun(); }
    else if(inRect(p, L.end.menu)){ mode = 'menu'; sfx('ui'); if(e.pointerType === 'mouse') mouseDown = false; }
    else if(e.pointerType === 'mouse') mouseDown = false;
  }
}

function onMove(e){
  const p = evPos(e);
  if(e.pointerType === 'mouse'){ mouseX = p.x; mouseY = p.y; return; }
  if(e.pointerId === touchMoveId){ touchPosX = p.x; touchPosY = p.y; }
  else if(touchAttacking && e.pointerId === attackPointerId && p.x > W * 0.56){ touchPosX = p.x; touchPosY = p.y; }
}

function onEnd(e){
  if(e.pointerType === 'mouse'){ mouseDown = false; return; }
  if(e.pointerId === touchMoveId){ touchMoveId = -1; touchOriginX = 0; touchOriginY = 0; touchPosX = 0; touchPosY = 0; }
  if(e.pointerId === attackPointerId || e.pointerId === fireBtnPointer){
    touchAttacking = false; attackPointerId = null; fireBtnPointer = null;
  }
}

function onKeyDown(e){
  const k = e.key;
  const kl = k.length === 1 ? k.toLowerCase() : k.toLowerCase();
  keys[kl] = true;
  if(e.repeat) return;
  unlockAudio();
  if(kl === 'enter' || kl === ' '){
    if(mode === 'menu'){ e.preventDefault(); startRun(); return; }
    if(mode === 'dead' || mode === 'victory'){ e.preventDefault(); startRun(); return; }
    if(kl === ' ') e.preventDefault();
  }
  if(kl === 'escape' || kl === 'p'){
    if(mode === 'playing'){ mode = 'paused'; sfx('ui'); }
    else if(mode === 'paused'){ mode = 'playing'; sfx('ui'); }
    else if(mode === 'dead' || mode === 'victory'){ mode = 'menu'; sfx('ui'); }
    return;
  }
  if(kl === 'f'){ toggleFullscreen(); return; }
  if(kl >= '1' && kl <= '6'){
    const slot = +kl - 1;
    if(mode === 'playing' && slot < weapons.length){ activeWeapon = slot; sfx('ui', 0.6); }
    else if(mode === 'levelup' && slot < upgradeChoices.length){ applyUpgrade(slot); }
  }
}
function onKeyUp(e){
  const k = e.key;
  keys[k.length === 1 ? k.toLowerCase() : k.toLowerCase()] = false;
}

function onVisibility(){
  if(document.hidden){
    if(mode === 'playing' && player){ mode = 'paused'; }
    pauseAudioForHide();
  } else {
    lastNow = performance.now();
    resetDtSmooth();
    resumeAudioFromHide();
  }
}

/* ───────────────────────────── main loop & boot ───────────────────────────── */
const DT_SAMPLES = 6;
const dtRing = new Float32Array(DT_SAMPLES);
for(let i = 0; i < DT_SAMPLES; i++) dtRing[i] = 1 / 60;
let dtIdx = 0;
function resetDtSmooth(){ for(let i = 0; i < DT_SAMPLES; i++) dtRing[i] = 1 / 60; dtIdx = 0; }
function smoothDt(raw){
  if(!(raw > 0)) raw = 1 / 60;
  if(raw > 0.05) raw = 0.05;
  if(raw > 0.04 || raw < 0.004){
    for(let i = 0; i < DT_SAMPLES; i++) dtRing[i] = raw;
    dtIdx = 0;
  } else {
    dtRing[dtIdx] = raw; dtIdx = (dtIdx + 1) % DT_SAMPLES;
  }
  let sum = 0; for(let i = 0; i < DT_SAMPLES; i++) sum += dtRing[i];
  return sum / DT_SAMPLES;
}
function update(dt){
  if(mode === 'playing') updateGame(dt);
  else if(mode === 'menu'){ shake = Math.max(0, shake - dt * 10); }
  if(toast){ toast.t += dt; if(toast.t >= toast.dur) toast = null; }
}
function frame(nowMsArg){
  rafId = requestAnimationFrame(frame);
  let realDt = (nowMsArg - lastNow) / 1000;
  if(!(realDt > 0)) realDt = 1 / 60;
  lastNow = nowMsArg;
  nowMs = nowMsArg;
  audioClock = nowMsArg;
  if(activeEnds.length) pruneActive();
  _fpsFrames++; _fpsAcc += Math.min(realDt, 0.1);
  if(_fpsAcc >= 0.5){ fps = _fpsFrames / _fpsAcc; _fpsFrames = 0; _fpsAcc = 0; }
  const dt = smoothDt(realDt);
  update(dt);
  const _r0 = performance.now();
  render();
  const _rd = performance.now() - _r0;
  if(_rd < 200){
    renderTotal += _rd; renderMsN++;
    if(renderMsN > 600){ renderTotal *= 0.5; renderMsN = Math.round(renderMsN * 0.5); }
    renderMsAvg = renderTotal / Math.max(1, renderMsN);
    if(_rd > renderPeak) renderPeak = _rd;
  }
}
function boot(){
  loadSave();
  resize();
  initAudio();
  loadGameFonts(function(){
    lastNow = performance.now();
    if(!rafId) rafId = requestAnimationFrame(frame);
  });
}

/* wires */
cv.addEventListener('pointerdown', onDown, { passive: false });
window.addEventListener('pointermove', onMove, { passive: true });
window.addEventListener('pointerup', onEnd);
window.addEventListener('pointercancel', onEnd);
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function(){ resizeSoon(); });
if(window.visualViewport){
  try{
    window.visualViewport.addEventListener('resize', resize);
    window.visualViewport.addEventListener('scroll', resize);
  }catch(e){}
}
['fullscreenchange', 'webkitfullscreenchange'].forEach(function(n){ document.addEventListener(n, resizeSoon); });
window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('blur', function(){ keys = {}; mouseDown = false; touchMoveId = -1; touchAttacking = false; attackPointerId = null; fireBtnPointer = null; });
document.addEventListener('visibilitychange', onVisibility);
['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(function(n){
  document.addEventListener(n, function(e){ e.preventDefault(); }, { passive: false });
});
document.addEventListener('touchmove', function(e){ if(e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', function(e){ e.preventDefault(); });

/* QA / debug hooks (used by automated checks; harmless in play) */
window.__NEON = {
  get mode(){ return mode; },
  get selectedCharacter(){ return selectedCharacter; },
  get player(){ return player ? { x: player.x, y: player.y, hp: player.hp, maxHp: player.maxHp, speed: player.speed, damage: player.damage, magnet: player.magnet, color: player.color } : null; },
  get weapons(){ return weapons.slice(); },
  get activeWeapon(){ return activeWeapon; },
  get enemies(){ return enemies.map(function(e){ return { type: e.type, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, radius: e.radius, name: e.name || '' }; }); },
  get shots(){ return shots.length; },
  get enemyShots(){ return enemyShots.length; },
  get orbs(){ return orbs.map(function(o){ return { x: o.x, y: o.y, value: o.value }; }); },
  get mines(){ return mines.length; },
  get particles(){ return particles.length; },
  get kills(){ return kills; },
  get score(){ return score; },
  get level(){ return level; },
  get xp(){ return xp; },
  get nextXp(){ return nextXp; },
  get sessionTime(){ return sessionTime; },
  get record(){ return record; },
  get invulnerable(){ return invulnerable; },
  get beamTime(){ return beamTime; },
  get bossOneSpawned(){ return bossOneSpawned; },
  get bossTwoSpawned(){ return bossTwoSpawned; },
  get bossTwoDefeated(){ return bossTwoDefeated; },
  get upgradeChoices(){ return upgradeChoices.map(function(u){ return { id: u.id, title: u.title, desc: u.desc, color: u.color }; }); },
  get touchAttacking(){ return touchAttacking; },
  get touchMoveId(){ return touchMoveId; },
  get touchMode(){ return touchMode; },
  get endNewRecord(){ return endNewRecord; },
  get fps(){ return Math.round(fps * 10) / 10; },
  get renderMs(){ return Math.round(renderMsAvg * 1000) / 1000; },
  get renderPeak(){ return Math.round(renderPeak * 1000) / 1000; },
  get audioInfo(){ return { mode: audioMode, state: actx ? actx.state : null, unlocked: unlocked, activeSrc: activeSrc }; },
  get toast(){ return toast ? { t: Math.round(toast.t * 100) / 100, dur: toast.dur } : null; },
  get layout(){ return L; },
  get width(){ return W; },
  get height(){ return H; },
  get dpr(){ return DPR; },
  get fullscreen(){ return !!fsElement(); },
  get fsSupported(){ return !!fsRequestFn(document.documentElement); },
  start: startRun,
  toMenu: function(){ mode = 'menu'; },
  selectCharacter: function(i){ selectedCharacter = clamp(i | 0, 0, 2); },
  qaSetSessionTime: function(t){ sessionTime = t; },
  qaSpawn: function(type, dx, dy){
    if(!player) return null;
    const scale = 1.0 + sessionTime / 200.0;
    const base = { x: player.x + (dx || 0), y: player.y + (dy || 0), type: type, fire: 1.2, dash: 2.2, contact: 0 };
    let e;
    if(type === 'gunner') e = Object.assign(base, { hp: 22 * scale, maxHp: 22 * scale, speed: 48, radius: 13, color: '#bb70ff' });
    else if(type === 'brute') e = Object.assign(base, { hp: 78 * scale, maxHp: 78 * scale, speed: 36, radius: 22, color: '#ff9a45' });
    else if(type === 'dasher') e = Object.assign(base, { hp: 37 * scale, maxHp: 37 * scale, speed: 105, radius: 15, color: '#ffe064' });
    else e = Object.assign(base, { hp: 24 * scale, maxHp: 24 * scale, speed: 72, radius: 14, color: '#ff527c' });
    enemies.push(e);
    return { type: e.type, hp: e.hp, maxHp: e.maxHp };
  },
  qaSpawnBoss: function(finalBoss){ spawnBoss(!!finalBoss); return enemies.length; },
  qaDamageAll: function(n){ for(let i = enemies.length - 1; i >= 0; i--) damageEnemy(i, n || 9999); },
  qaOrbs: function(n, value){ if(!player) return; for(let i = 0; i < (n || 1); i++) orbs.push({ x: player.x + rnd(-10, 10), y: player.y + rnd(-10, 10), value: value || 1 }); },
  qaApplyUpgrade: function(i){ applyUpgrade(i); },
  qaAddWeapon: function(wn){ if(WEAPON_ORDER.indexOf(wn) >= 0 && weapons.indexOf(wn) < 0) weapons.push(wn); },
  qaWarp: function(dx, dy){ if(player){ player.x += dx || 0; player.y += dy || 0; } },
  qaHurt: function(n){ if(player) player.hp -= n; },
  qaSetScore: function(n){ score = n; },
  qaClearEnemies: function(){ enemies.length = 0; },
  qaResetRenderPeak: function(){ renderPeak = 0; },
  qaBench: function(n){ n = n || 40; const t0 = performance.now(); for(let i = 0; i < n; i++) render(); return (performance.now() - t0) / n; },
  toggleFullscreen: toggleFullscreen
};

boot();
})();
