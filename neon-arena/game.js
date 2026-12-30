'use strict';
(function(){
/* ══════════════════════════════════════════════════════════════════
   NEON ARENA 🕹️ — Day 3 타격감·가독성 대개편
   탑다운 생존 액션 로그라이트 · 캐릭터 3종 · 무기 6종 · 적 4종 + 보스 2종
   + 대시 · 콤보 배율 · 히트스톱 · 킬 충격파/점수 팝업 · 웨이브 연출
   + 절차형 WebAudio BGM(외부 요청 0) · 음소거 버튼 · 모바일 터치 개편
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
function fmtTime(s){ const t = Math.max(0, Math.floor(s)); const m = Math.floor(t / 60), ss = t % 60; return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss; }

/* ───────────────────────────── fonts ───────────────────────────── */
const F_TITLE = '"NeonTitle","Black Han Sans","Jua",sans-serif';
const F_UI    = '"NeonUI","Jua","Pretendard",system-ui,-apple-system,sans-serif';
const F_PIX   = '"NeonPix","Galmuri11","Courier New",monospace';
const FONT_SAMPLE = 'NEON ARENA 광속 검사 프리즘 사수 철벽 돌격병 빠르고 균형 잡힌 전투원 빠른 발, 넓은 탄막 느리지만 강한 관통 사격 ENTER THE ARENA BEST WASD MOVE MOUSE AIM ATTACK 1–6 SWITCH WEAPONS SHIFT DASH ESC PAUSE MUTE LEVEL UP 업그레이드를 하나 선택하세요 과충전 코어 위상 부츠 나노 수복 수집 자장 퀵 리로더 초공간 추진기 대시 대기 충격파 펄스 산탄 궤도날 레일건 아크체인 지뢰 해금 모든 무기 피해량 이동 속도 최대 체력 즉시 회복 경험치 흡수 범위 재사용 대기 조준 방향으로 에너지탄 발사 전방으로 다섯 갈래 발사 주변 적을 베는 회전 급 사거리 강력한 관통 빔 가까운 적 사이 번지는 전격 접근한 적을 폭발시키는 PAUSED 잠깐 숨을 고르세요 계속하기 메인 메뉴 ARENA CLEARED SIGNAL LOST SCORE K.O. LV BEST NEW RECORD! 다시 도전하기 선택 HP XP FIRE DASH MOVE COMBO WAVE WARNING PHASE SPEED POWER 0123456789 : · — [ ] % + - ! ×';
const FONT_LOADS = [
  ['400 40px "NeonTitle"', 'NEON ARENA LEVEL UP PAUSED ARENA CLEARED SIGNAL LOST ENTER THE ARENA BEST WARNING PHASE COMBO 0123456789'],
  ['400 15px "NeonUI"', FONT_SAMPLE],
  ['700 15px "NeonUI"', FONT_SAMPLE],
  ['700 12px "NeonPix"', 'LV SCORE K.O. HP XP BEST 0123456789 Ⅱ ESC · — × MOVE COMBO FIRE DASH']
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
   SFX: each .m4a is fetched once and decoded into an AudioBuffer (WebAudio);
   element path (<audio> only) for WKWebViews without AudioContext.
   BGM + a few extra SFX: synthesized with WebAudio oscillators/noise — zero external requests. */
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
  for(let i = 0; i < activeEnds.length; i++){ if(activeEnds[i] > audioClock) activeEnds[w++] = activeEnds[i]; }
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
  actx = null; bgmGain = null;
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
      ensureBgmNodes();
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

/* ── procedural BGM (WebAudio only · zero external requests) ── */
let bgmGain = null, bgmMode = 'off', bgmStep = 0, bgmNextT = 0, noiseBuf = null;
const BGM_CFG = {
  off:     { on: false, bpm: 0,   vol: 0 },
  menu:    { on: true,  bpm: 92,  vol: 0.52 },
  play:    { on: true,  bpm: 126, vol: 0.68 },
  boss:    { on: true,  bpm: 142, vol: 0.80 },
  levelup: { on: true,  bpm: 126, vol: 0.30 }
};
const BGM_CHORDS = [
  { root: 45, scale: [0, 3, 7, 12, 15, 12, 7, 3] },     // A minor
  { root: 41, scale: [0, 4, 7, 12, 16, 12, 7, 4] },     // F
  { root: 48, scale: [0, 4, 7, 12, 16, 12, 7, 4] },     // C
  { root: 43, scale: [0, 4, 7, 12, 16, 12, 7, 4] }      // G
];
function midiHz(m){ return 440 * Math.pow(2, (m - 69) / 12); }
function ensureBgmNodes(){
  if(audioMode !== 'webaudio' || !actx || wDead) return false;
  if(!bgmGain){
    try{
      bgmGain = actx.createGain(); bgmGain.gain.value = 0; bgmGain.connect(actx.destination);
      const len = Math.floor(actx.sampleRate * 0.25);
      noiseBuf = actx.createBuffer(1, len, actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for(let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }catch(e){ bgmGain = null; return false; }
  }
  return true;
}
function setBgmMode(m){
  const cfg = BGM_CFG[m] || BGM_CFG.off;
  if(bgmMode === m) return;
  bgmMode = m;
  if(cfg.on){ bgmStep = 0; if(actx && !wDead) bgmNextT = actx.currentTime + 0.06; }
  if(bgmGain && actx){
    try{
      const target = muted ? 0 : cfg.vol;
      bgmGain.gain.cancelScheduledValues(actx.currentTime);
      bgmGain.gain.setTargetAtTime(target, actx.currentTime, 0.12);
    }catch(e){}
  }
}
function bgmTone(freq, t, dur, type, peak, sweepTo){
  try{
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if(sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bgmGain);
    o.start(t); o.stop(t + dur + 0.02);
    o.onended = function(){ try{ o.disconnect(); g.disconnect(); }catch(e){} };
  }catch(e){}
}
function bgmNoise(t, dur, peak, hp){
  try{
    if(!noiseBuf) return;
    const s = actx.createBufferSource(); s.buffer = noiseBuf;
    const f = actx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = actx.createGain();
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bgmGain);
    s.start(t); s.stop(t + dur + 0.02);
    s.onended = function(){ try{ s.disconnect(); f.disconnect(); g.disconnect(); }catch(e){} };
  }catch(e){}
}
function bgmKick(t, peak){
  try{
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g); g.connect(bgmGain); o.start(t); o.stop(t + 0.18);
    o.onended = function(){ try{ o.disconnect(); g.disconnect(); }catch(e){} };
  }catch(e){}
}
function scheduleBgmStep(step, t, cfg, m){
  const bar = Math.floor(step / 16) % 4, s = step % 16;
  const ch = BGM_CHORDS[bar];
  const rootHz = midiHz(ch.root);
  const isMenu = m === 'menu';
  const isBoss = m === 'boss';
  if(isMenu){
    if(s === 0){
      for(const iv of [0, 7, 12]) bgmTone(midiHz(ch.root + 12 + iv), t, 2.3, 'triangle', 0.024);
      bgmTone(rootHz, t, 2.3, 'sine', 0.045);
    }
    if(s % 4 === 2){
      const iv = ch.scale[(step >> 2) % ch.scale.length];
      bgmTone(midiHz(ch.root + 24 + iv), t, 0.32, 'triangle', 0.034);
    }
    return;
  }
  const bassPat = [0, 0, 12, 0, 0, 7, 0, 12];
  if(s % 2 === 0){
    const idx = (s / 2) | 0;
    const f = rootHz * Math.pow(2, (bassPat[idx] || 0) / 12);
    bgmTone(f, t, 0.19, 'sawtooth', isBoss ? 0.14 : 0.11);
    bgmTone(f, t, 0.12, 'square', 0.032);
  }
  if(s % 2 === 1 || isBoss){
    const iv = ch.scale[step % 8];
    bgmTone(midiHz(ch.root + 24 + iv), t, 0.11, 'triangle', isBoss ? 0.048 : 0.04);
  }
  if(s % 4 === 0) bgmKick(t, isBoss ? 0.28 : 0.22);
  if(s === 4 || s === 12) bgmNoise(t, 0.12, isBoss ? 0.095 : 0.07, 1400);
  if(s % 2 === 0 && s !== 0 && s !== 8) bgmNoise(t, 0.035, 0.028, 6500);
  if(isBoss && (s === 2 || s === 6 || s === 10 || s === 14)) bgmNoise(t, 0.04, 0.032, 5000);
}
function bgmTick(){
  if(!bgmGain || !actx || wDead || muted || audioMode !== 'webaudio') return;
  if(!unlocked || actx.state !== 'running') return;
  const cfg = BGM_CFG[bgmMode]; if(!cfg || !cfg.on) return;
  const stepDur = 60 / cfg.bpm / 4;
  if(bgmNextT < actx.currentTime - 0.25) bgmNextT = actx.currentTime + 0.05;
  let guard = 0;
  while(bgmNextT < actx.currentTime + 0.14 && guard++ < 8){
    scheduleBgmStep(bgmStep, bgmNextT, cfg, bgmMode);
    bgmStep++; bgmNextT += stepDur;
  }
}
function oneShotTone(freq, dur, type, peak, sweepTo, delay){
  if(muted || !unlocked || audioMode !== 'webaudio' || !actx || actx.state !== 'running') return;
  try{
    const t = actx.currentTime + (delay || 0.004);
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if(sweepTo) o.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + dur + 0.02);
    o.onended = function(){ try{ o.disconnect(); g.disconnect(); }catch(e){} };
  }catch(e){}
}
function synthSfx(name, opt){
  if(muted || !unlocked || audioMode !== 'webaudio' || !actx || actx.state !== 'running' || !noiseBuf) return;
  try{
    const t = actx.currentTime + 0.004;
    if(name === 'dash'){
      const s = actx.createBufferSource(); s.buffer = noiseBuf;
      const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
      f.frequency.setValueAtTime(850, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.16);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      s.connect(f); f.connect(g); g.connect(actx.destination);
      s.start(t); s.stop(t + 0.22);
      s.onended = function(){ try{ s.disconnect(); f.disconnect(); g.disconnect(); }catch(e){} };
    } else if(name === 'combo'){
      const base = 520 + Math.min(560, ((opt && opt.n) || 10) * 22);
      oneShotTone(base, 0.09, 'triangle', 0.12);
      oneShotTone(base * 1.5, 0.12, 'triangle', 0.10, null, 0.055);
    } else if(name === 'wave'){
      oneShotTone(440, 0.11, 'square', 0.055);
      oneShotTone(660, 0.16, 'square', 0.055, null, 0.11);
    } else if(name === 'shield'){
      oneShotTone(280, 0.18, 'sine', 0.16, 140);
      oneShotTone(720, 0.22, 'triangle', 0.10, 520, 0.03);
    }
  }catch(e){}
}
function toggleMute(){
  muted = !muted;
  writeStr('neon_muted', muted ? '1' : '0');
  if(bgmGain && actx){
    try{
      const cfg = BGM_CFG[bgmMode] || BGM_CFG.off;
      bgmGain.gain.setTargetAtTime(muted ? 0 : (cfg.vol || 0), actx.currentTime, 0.05);
    }catch(e){}
  }
  if(!muted) sfx('ui');
  return muted;
}

/* ───────────────────────────── game constants ───────────────────────────── */
const RUN_LENGTH = 300.0;
const CHARACTERS = [
  { key:'nova', name:'NOVA', title:'광속 검사', color:'#39f5e8', speed:255.0, hp:100, atk:0.72, weapon:'Pulse',   desc:'빠르고 균형 잡힌 전투원', trait:'대시 쿨타임 -15%', dashCdMul:0.85 },
  { key:'mira', name:'MIRA', title:'프리즘 사수', color:'#ff62d2', speed:278.0, hp:86,  atk:0.85, weapon:'Scatter', desc:'빠른 발, 넓은 탄막', trait:'경험치 흡수 범위 +20%', magnetMul:1.2 },
  { key:'brax', name:'BRAX', title:'철벽 돌격병', color:'#ffc857', speed:210.0, hp:135, atk:0.95, weapon:'Rail',    desc:'느리지만 강한 관통 사격', trait:'받는 피해 -12%', dmgTaken:0.88 }
];
const WEAPON_ORDER = ['Pulse','Scatter','Orbit','Rail','Arc','Mine'];
const WEAPON_INFO = {
  Pulse:   { label:'펄스',   color:'#56f7ff', cool:0.34, rarity:'common' },
  Scatter: { label:'산탄',   color:'#ff72d2', cool:0.78, rarity:'common' },
  Orbit:   { label:'궤도날', color:'#ffe16b', cool:0.55, rarity:'rare'   },
  Rail:    { label:'레일건', color:'#a68aff', cool:0.9,  rarity:'rare'   },
  Arc:     { label:'아크체인', color:'#72ff9f', cool:0.65, rarity:'epic' },
  Mine:    { label:'지뢰',   color:'#ff935c', cool:1.4,  rarity:'rare'   }
};
const RARITY = {
  common: { label:'일반', color:'#9ab8d8', weight:5.2 },
  rare:   { label:'레어', color:'#4fdcff', weight:3.0 },
  epic:   { label:'에픽', color:'#ffb14a', weight:1.45 }
};
const WEAPON_DESC = {
  Pulse:'조준 방향으로 빠른 에너지탄 발사',
  Scatter:'전방으로 다섯 갈래 산탄 발사',
  Orbit:'주변 적을 베는 회전 에너지날',
  Rail:'긴 사거리의 강력한 관통 빔',
  Arc:'가까운 적 사이로 번지는 전격',
  Mine:'접근한 적을 폭발시키는 지뢰'
};
const UPGRADES = [
  { id:'damage', title:'과충전 코어', desc:'모든 무기 피해량 +20%', color:'#66f6ff', rarity:'common', stat:'피해 ×1.20' },
  { id:'speed',  title:'위상 부츠',   desc:'이동 속도 +12%', color:'#77ffb0', rarity:'common', stat:'이동 ×1.12' },
  { id:'health', title:'나노 수복',   desc:'최대 체력 +20 · 즉시 회복', color:'#ff7d9b', rarity:'common', stat:'체력 +20' },
  { id:'magnet', title:'수집 자장',   desc:'경험치 흡수 범위 +45%', color:'#ffe16b', rarity:'common', stat:'흡수 ×1.45' },
  { id:'rapid',  title:'퀵 리로더',   desc:'무기 재사용 대기 -12%', color:'#bf8cff', rarity:'rare', stat:'연사 ×1.14' },
  { id:'dash',   title:'초공간 추진기', desc:'대시 대기 -25% · 대시 충격파', color:'#6fb8ff', rarity:'rare', stat:'대시 ×1.33' },
  { id:'chain',  title:'연쇄 번개 탄환', desc:'탄환 명중 시 주변 적에게 번개 연쇄', color:'#7dffc4', rarity:'rare', stat:'연쇄 +2명' },
  { id:'pierce', title:'관통 가속',   desc:'탄환 관통 +1 · 탄속 +18%', color:'#8fd0ff', rarity:'rare', stat:'관통 +1 · 탄속 ×1.18' },
  { id:'dashwave', title:'대시 충격파', desc:'대시 경로에 충격파를 남겨 적 타격', color:'#6fe6ff', rarity:'rare', stat:'파동 피해 16×Lv' },
  { id:'crit',   title:'치명타 흡혈', desc:'치명타 확률 +18% · 치명타 시 체력 회복', color:'#ff7a9c', rarity:'epic', stat:'치명 ×1.8 · 18%' },
  { id:'drone',  title:'회전 포탑 드론', desc:'주위를 도는 드론이 자동으로 사격', color:'#ffd166', rarity:'epic', stat:'드론 +1기' },
  { id:'shield', title:'위상 보호막', desc:'12초마다 피격 1회 무효화', color:'#9b8cff', rarity:'epic', stat:'보호막 쿨 12초' }
];
const SCORE_BY_TYPE = { skitter:20, gunner:30, brute:45, dasher:35, boss1:400, boss2:1200 };
const BASE_BG = '#080d1c';
const GRID = '#15223a';
const SAVE_KEY = 'neon_arena_save';
const CHAR_BEST_PREFIX = 'neon_arena_best_';
const CHAR_UNLOCK_PREFIX = 'neon_arena_unlocked_';
const MAX_PARTICLES = 600;
const COMBO_WINDOW = 2.8;
const SPAWN_T = 0.42;

/* ───────────────────────────── state ───────────────────────────── */
let mode = 'menu';                 // menu | playing | levelup | paused | dead | victory
let selectedCharacter = 0;
let player = null;
const enemies = [], shots = [], enemyShots = [], orbs = [], mines = [], particles = [];
const shockwaves = [], floaters = [], afterimages = [], fxBeams = [];
let weapons = [], cooldowns = {}, upgradeChoices = [];
let activeWeapon = 0;
let sessionTime = 0.0, tSec = 0.0, spawnClock = 0.5, kills = 0, score = 0, level = 1, xp = 0, nextXp = 8;
let bossOneSpawned = false, bossTwoSpawned = false, bossOneDefeated = false, bossTwoDefeated = false, bossGhost = 0;
let charBest = [0, 0, 0];
let charUnlocked = [false, false, false];
let endStats = null;
let droneAngle = 0, droneCd = 0;
const telegraphs = [];
const hurtArcs = [];
let invulnerable = 0.0, shake = 0.0, beamTime = 0.0, beamDirX = 1, beamDirY = 0;
let record = 0, endNewRecord = false;
let hpGhost = 0;

/* juice / pacing */
let combo = 0, comboTimer = 0, comboBest = 0, comboFlash = 0;
let dashCd = 0, dashCdMax = 2.2, dashTime = 0, dashDirX = 1, dashDirY = 0, dashGhostT = 0;
let hitstop = 0, slowmoT = 0, hurtFlash = 0, whiteFlash = 0, victoryDelay = 0;
let waveIndex = 0, banner = null, muzzleT = 0;
let uiFlash = {};

/* ambience */
const dust = [];
for(let i = 0; i < 26; i++){
  dust.push({ x: Math.random(), y: Math.random(), r: rnd(0.6, 1.9), s: rnd(0.55, 1.5), ph: Math.random() * TAU, a: rnd(0.10, 0.28) });
}
let vignetteCv = null, vignetteRed = null, vigW = 0, vigH = 0;
const glowCache = {};

/* input */
let touchMoveId = -1, touchOriginX = 0, touchOriginY = 0, touchPosX = 0, touchPosY = 0;
let touchAttacking = false, attackPointerId = null, fireBtnPointer = null;
let mouseDown = false, mouseMoved = false, mouseX = 0, mouseY = 0;
let keys = {};
let touchMode = false;

/* view */
let W = 390, H = 844, DPR = 1, safeT = 0, safeB = 0;
let _lw = 0, _lh = 0, _ldpr = 0;
let nowMs = 0, lastNow = 0, rafId = 0, fps = 60, _fpsFrames = 0, _fpsAcc = 0;
let renderMsAvg = 0, renderMsN = 0, renderTotal = 0, renderPeak = 0;
let forcedDpr = 0, _slowFrames = 0, _dprChecked = false;
let toast = null, fsToastShown = false;
const L = {};

/* ───────────────────────────── layout ───────────────────────────── */
function computeLayout(){
  const w = W, h = H, cx = w / 2;
  L.portrait = w < 560;
  L.compact = !L.portrait && h < 560;
  const BTN = 44, BG = 6;
  const bm = (L.portrait || L.compact) ? 8 : 14;
  const pauseB = { x: w - bm - BTN, y: bm, w: BTN, h: BTN };
  const fullB = { x: pauseB.x - BG - BTN, y: bm, w: BTN, h: BTN };
  const muteB = { x: fullB.x - BG - BTN, y: bm, w: BTN, h: BTN };
  const tb = { mute: muteB, full: fullB, pause: pauseB };

  /* ---- menu ---- */
  if(L.portrait){
    const cardW = Math.min(344, w - 28), cardH = 118, gap = 11;
    const titleY = Math.round(Math.min(h * 0.135, 140));
    const titleSize = Math.min(52, Math.round(w * 0.128));
    const tagY = titleY + Math.round(titleSize * 0.52) + 4;
    const y0 = Math.max(tagY + 18, Math.round(h * 0.185));
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - cardW / 2), y: y0 + i * (cardH + gap), w: cardW, h: cardH });
    const play = { x: Math.round(cx - 140), y: Math.max(y0 + 3 * cardH + 2 * gap + 18, Math.round(h * 0.655)), w: 280, h: 58 };
    const hintY = Math.max(play.y + play.h + 26, h - safeB - 26);
    L.menu = { portrait: true, titleY, titleSize, tagY, tagSize: 10, cards, play, hintY, hintSize: 10,
      bestX: w - 14, bestY: bm + BTN + 18, bestSize: 12 };
    L.menuFs = { x: bm, y: bm, w: BTN, h: BTN };
    L.menuMute = { x: w - bm - BTN, y: bm, w: BTN, h: BTN };
  } else if(L.compact){
    const titleY = Math.round(h * 0.135);
    const titleSize = Math.min(46, Math.round(h * 0.118));
    const tagY = titleY + Math.round(titleSize * 0.42) + 4;
    const hintY = h - safeB - 10;
    const play = { x: Math.round(cx - 135), y: hintY - 20 - 48, w: 270, h: 48 };
    const cardY = tagY + 10;
    const cardH = Math.min(190, play.y - 12 - cardY);
    const cardW = Math.min(250, Math.round(w * 0.27));
    const gap = 16, total = cardW * 3 + gap * 2;
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - total / 2 + i * (cardW + gap)), y: cardY, w: cardW, h: cardH });
    L.menu = { portrait: false, titleY, titleSize, tagY, tagSize: 9.5, cards, play, hintY, hintSize: 9.5,
      bestX: w - 14, bestY: bm + BTN + 16, bestSize: 11 };
    L.menuFs = { x: bm, y: bm, w: BTN, h: BTN };
    L.menuMute = { x: w - bm - BTN, y: bm, w: BTN, h: BTN };
  } else {
    const titleY = Math.round(h * 0.18);
    const titleSize = Math.min(82, Math.round(w * 0.062));
    const tagY = titleY + Math.round(titleSize * 0.46) + 4;
    const cardY = Math.max(tagY + 24, Math.round(h * 0.275));
    const cardH = 204;
    const cardW = Math.min(262, Math.round(w * 0.21));
    const gap = 22, total = cardW * 3 + gap * 2;
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - total / 2 + i * (cardW + gap)), y: cardY, w: cardW, h: cardH });
    const play = { x: Math.round(cx - 150), y: Math.round(h * 0.665), w: 300, h: 62 };
    const hintY = play.y + play.h + 30;
    L.menu = { portrait: false, titleY, titleSize, tagY, tagSize: 11, cards, play, hintY, hintSize: 10.5,
      bestX: w - 26, bestY: bm + BTN + 20, bestSize: 12 };
    L.menuFs = { x: bm, y: bm, w: BTN, h: BTN };
    L.menuMute = { x: w - bm - BTN, y: bm, w: BTN, h: BTN };
  }

  /* ---- in-game HUD ---- */
  if(L.portrait){
    const gap = 5, slotH = 46;
    const slotW = Math.floor((w - 16 - gap * 5) / 6);
    const total = slotW * 6 + gap * 5;
    const sx0 = Math.round(cx - total / 2);
    const sy = h - safeB - 8 - slotH;
    const slots = [];
    for(let i = 0; i < 6; i++) slots.push({ x: sx0 + i * (slotW + gap), y: sy, w: slotW, h: slotH });
    const fire = { x: w - 10 - 42, y: sy - 14 - 42, r: 42 };
    const dash = { x: fire.x - 42 - 14 - 30, y: sy - 14 - 30 - 4, r: 30 };
    L.hud = {
      panel: { x: 8, y: 8, w: 224, h: 80 }, lvX: 20, lvY: 27, lvSize: 13, scX: 20, scY: 45, scSize: 11,
      hpBar: { x: 20, y: 51, w: 200, h: 10 }, hpX: 20, hpY: 77, hpNumX: 220, hpSize: 11,
      timerY: 114, timerSize: 24, xpBar: { x: Math.round(cx - 150), y: 122, w: 300, h: 7 }, xpTextY: 142, xpTextSize: 10,
      bossNameY: 163, bossNameSize: 12, bossBarY: 169, bossBarH: 10, bossBarW: Math.min(340, w - 40),
      combo: { x: w - 8 - 96, y: 58, w: 96, h: 40 },
      mute: tb.mute, full: tb.full, pause: tb.pause, pauseSize: 12,
      slots, slotLabelSize: 11, slotIdxSize: 9, slotKeyPad: 12,
      hint: !touchMode, hintX: w - 12, hintY: h - safeB - 8, hintSize: 10,
      fire, dash,
      stickRest: { x: 70, y: sy - 14 - 44, r: 44 },
      stickMinY: h * 0.24
    };
  } else if(L.compact){
    const gap = 6, slotH = 46, slotW = 60;
    const total = slotW * 6 + gap * 5;
    const sx0 = Math.round(cx - total / 2);
    const sy = h - safeB - 8 - slotH;
    const slots = [];
    for(let i = 0; i < 6; i++) slots.push({ x: sx0 + i * (slotW + gap), y: sy, w: slotW, h: slotH });
    const fire = { x: w - 10 - 40, y: sy - 14 - 40, r: 40 };
    const dash = { x: fire.x - 40 - 12 - 30, y: sy - 14 - 30 - 2, r: 30 };
    L.hud = {
      panel: { x: 8, y: 8, w: 240, h: 82 }, lvX: 20, lvY: 27, lvSize: 13, scX: 20, scY: 45, scSize: 11,
      hpBar: { x: 20, y: 50, w: 216, h: 10 }, hpX: 20, hpY: 77, hpNumX: 236, hpSize: 11,
      timerY: 27, timerSize: 22, xpBar: { x: Math.round(cx - 150), y: 34, w: 300, h: 6 }, xpTextY: 52, xpTextSize: 10,
      bossNameY: 78, bossNameSize: 12, bossBarY: 84, bossBarH: 9, bossBarW: Math.min(340, Math.round(w * 0.4)),
      combo: { x: w - 8 - 96, y: 58, w: 96, h: 36 },
      mute: tb.mute, full: tb.full, pause: tb.pause, pauseSize: 11,
      slots, slotLabelSize: 11, slotIdxSize: 9, slotKeyPad: 12,
      hint: !touchMode, hintX: w - 10, hintY: h - safeB - 8, hintSize: 9.5,
      fire, dash,
      stickRest: { x: 66, y: sy - 14 - 42, r: 42 },
      stickMinY: h * 0.26
    };
  } else {
    const slotW = 64, slotH = 56, gap = 8;
    const total = slotW * 6 + gap * 5;
    const sx0 = Math.round(cx - total / 2);
    const sy = h - safeB - 14 - slotH;
    const slots = [];
    for(let i = 0; i < 6; i++) slots.push({ x: sx0 + i * (slotW + gap), y: sy, w: slotW, h: slotH });
    L.hud = {
      panel: { x: 14, y: 14, w: 300, h: 100 }, lvX: 24, lvY: 40, lvSize: 16, scX: 24, scY: 62, scSize: 13,
      hpBar: { x: 24, y: 70, w: 280, h: 12 }, hpX: 24, hpY: 100, hpNumX: 304, hpSize: 12,
      timerY: 44, timerSize: 30, xpBar: { x: Math.round(cx - 200), y: 52, w: 400, h: 8 }, xpTextY: 80, xpTextSize: 11,
      bossNameY: 118, bossNameSize: 14, bossBarY: 124, bossBarH: 11, bossBarW: 420,
      combo: { x: w - 14 - 104, y: 66, w: 104, h: 42 },
      mute: tb.mute, full: tb.full, pause: tb.pause, pauseSize: 13,
      slots, slotLabelSize: 12, slotIdxSize: 10, slotKeyPad: 14,
      hint: !touchMode, hintX: w - 24, hintY: h - safeB - 22, hintSize: 10,
      fire: null, dash: null, stickRest: null,
      stickMinY: 0
    };
  }

  /* ---- level up ---- */
  if(L.portrait){
    const cardW = Math.min(342, w - 24), cardH = 112, gap = 12;
    const y0 = Math.round(h * 0.30);
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - cardW / 2), y: y0 + i * (cardH + gap), w: cardW, h: cardH });
    L.levelup = { portrait: true, titleY: y0 - 70, titleSize: 42, subY: y0 - 36, subSize: 13.5, cards, cardW, cardH };
  } else if(L.compact){
    const cardW = Math.min(228, Math.round(w * 0.27)), gap = 16;
    const total = cardW * 3 + gap * 2;
    const y0 = 104, cardH = Math.min(204, h - y0 - 14);
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - total / 2 + i * (cardW + gap)), y: y0, w: cardW, h: cardH });
    L.levelup = { portrait: false, titleY: 58, titleSize: 30, subY: 82, subSize: 12, cards, cardW, cardH };
  } else {
    const cardW = 280, gap = 20;
    const total = cardW * 3 + gap * 2;
    const y0 = Math.round(h * 0.40), cardH = 204;
    const cards = [];
    for(let i = 0; i < 3; i++) cards.push({ x: Math.round(cx - total / 2 + i * (cardW + gap)), y: y0, w: cardW, h: cardH });
    L.levelup = { portrait: false, titleY: y0 - 88, titleSize: 44, subY: y0 - 48, subSize: 16, cards, cardW, cardH };
  }

  /* ---- pause ---- */
  if(L.compact){
    L.pause = { titleY: 98, titleSize: 30, subY: 122, subSize: 12, statsY: 152, statsSize: 11,
      resume: { x: Math.round(cx - 130), y: 170, w: 260, h: 48 },
      menu: { x: Math.round(cx - 130), y: 228, w: 260, h: 44 }, btnSize: 15 };
  } else if(L.portrait){
    L.pause = { titleY: 268, titleSize: 46, subY: 304, subSize: 15, statsY: 350, statsSize: 12,
      resume: { x: Math.round(cx - 135), y: 386, w: 270, h: 60 },
      menu: { x: Math.round(cx - 135), y: 462, w: 270, h: 56 }, btnSize: 18 };
  } else {
    L.pause = { titleY: 198, titleSize: 48, subY: 238, subSize: 15, statsY: 286, statsSize: 12,
      resume: { x: Math.round(cx - 140), y: 322, w: 280, h: 62 },
      menu: { x: Math.round(cx - 140), y: 400, w: 280, h: 56 }, btnSize: 18 };
  }

  /* ---- end (dead / victory) ---- */
  if(L.compact){
    L.end = { titleY: 56, titleSize: 30, scoreLabelY: 78, scoreLabelSize: 9.5, scoreY: 108, scoreSize: 30,
      panel: { x: Math.round(cx - 195), y: 120, w: 390, h: 132 },
      retry: { x: Math.round(cx - 140), y: 260, w: 280, h: 46 },
      menu: { x: Math.round(cx - 140), y: 312, w: 280, h: 44 }, btnSize: 14 };
  } else if(L.portrait){
    L.end = { titleY: 196, titleSize: 44, scoreLabelY: 230, scoreLabelSize: 11, scoreY: 276, scoreSize: 46,
      panel: { x: Math.round(cx - 166), y: 294, w: 332, h: 214 },
      retry: { x: Math.round(cx - 145), y: 526, w: 290, h: 62 },
      menu: { x: Math.round(cx - 145), y: 600, w: 290, h: 56 }, btnSize: 18 };
  } else {
    L.end = { titleY: 148, titleSize: 46, scoreLabelY: 174, scoreLabelSize: 11.5, scoreY: 216, scoreSize: 50,
      panel: { x: Math.round(cx - 220), y: 234, w: 440, h: 176 },
      retry: { x: Math.round(cx - 150), y: 424, w: 300, h: 58 },
      menu: { x: Math.round(cx - 150), y: 494, w: 300, h: 52 }, btnSize: 17 };
  }
}
/* ───────────────────────────── canvas sizing ───────────────────────────── */
function isTouchDevice(){
  if(touchMode) return true;
  try{ if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; }catch(e){}
  return (navigator.maxTouchPoints || 0) > 0;
}
function desiredDpr(){
  if(forcedDpr) return forcedDpr;
  try{
    const d = window.devicePixelRatio || 1;
    if(touchMode || isTouchDevice()) return 1;    // 모바일은 1:1 CSS 픽셀 블릿 (iOS 60fps 유지)
    return Math.min(2, Math.max(1, d));            // 데스크톱 고해상도 화면은 선명하게
  }catch(e){ return 1; }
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
  const ndpr = desiredDpr();
  if(nw === _lw && nh === _lh && ndpr === _ldpr) return;
  _lw = nw; _lh = nh; _ldpr = ndpr;
  W = nw; H = nh; DPR = ndpr;
  cv.width = Math.max(1, Math.round(W * DPR)); cv.height = Math.max(1, Math.round(H * DPR));
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  try{
    safeT = satEl ? (parseFloat(getComputedStyle(satEl).height) || 0) : 0;
    safeB = sabEl ? (parseFloat(getComputedStyle(sabEl).height) || 0) : 0;
  }catch(e){ safeT = 0; safeB = 0; }
  computeLayout();
  vignetteCv = null; vigW = 0;
  ctx.imageSmoothingEnabled = true;
  if(!mouseMoved){ mouseX = W / 2 + 100; mouseY = H / 2; }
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
  const y = H - safeB - (mode === 'playing' ? (L.compact ? 66 : (L.portrait ? 160 : 104)) : 34);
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
  if(r <= 0) return;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill; ctx.fill();
}
function ring(x, y, r, stroke, lw){
  if(r <= 0) return;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
}
function rrect(x, y, w, h, r){
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
function fillRR(x, y, w, h, r, fill){
  if(w <= 0 || h <= 0) return;
  rrect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
}
function strokeRR(x, y, w, h, r, stroke, lw){
  if(w <= 0 || h <= 0) return;
  rrect(x, y, w, h, r); ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke();
}
function inRect(p, r){ return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
function inCircle(p, c){ if(!c) return false; const dx = p.x - c.x, dy = p.y - c.y; return dx * dx + dy * dy <= c.r * c.r; }
function glowSprite(color){
  let c = glowCache[color]; if(c) return c;
  c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, rgba(color, 0.50)); grd.addColorStop(0.35, rgba(color, 0.18)); grd.addColorStop(1, rgba(color, 0));
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  glowCache[color] = c; return c;
}
function drawGlow(x, y, r, color, alpha){
  if(r <= 0) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * (alpha == null ? 1 : alpha);
  ctx.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prev;
}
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
function drawMuteIcon(cx, cy, s, isMuted){
  const h = s / 2;
  ctx.fillStyle = '#dbe6f5';
  ctx.beginPath();
  ctx.moveTo(cx - h * 0.95, cy - h * 0.32); ctx.lineTo(cx - h * 0.48, cy - h * 0.32);
  ctx.lineTo(cx + h * 0.02, cy - h * 0.82); ctx.lineTo(cx + h * 0.02, cy + h * 0.82);
  ctx.lineTo(cx - h * 0.48, cy + h * 0.32); ctx.lineTo(cx - h * 0.95, cy + h * 0.32);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = isMuted ? '#ff8aa5' : '#dbe6f5'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  if(isMuted){
    ctx.beginPath();
    ctx.moveTo(cx + h * 0.34, cy - h * 0.36); ctx.lineTo(cx + h * 0.86, cy + h * 0.36);
    ctx.moveTo(cx + h * 0.86, cy - h * 0.36); ctx.lineTo(cx + h * 0.34, cy + h * 0.36);
    ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(cx + h * 0.12, cy, h * 0.42, -0.85, 0.85); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + h * 0.12, cy, h * 0.82, -0.85, 0.85); ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
function drawPauseIcon(cx, cy, s, color){
  const h = s / 2, w = s * 0.16;
  ctx.fillStyle = color || '#dbe6f5';
  fillRR(cx - h * 0.62, cy - h * 0.82, w, h * 1.64, 2, color || '#dbe6f5');
  fillRR(cx + h * 0.62 - w, cy - h * 0.82, w, h * 1.64, 2, color || '#dbe6f5');
}
function drawIconBtn(r, id, drawFn){
  const pressed = uiFlash[id] > nowMs;
  fillRR(r.x, r.y, r.w, r.h, 10, pressed ? '#173049' : 'rgba(14,24,43,0.94)');
  strokeRR(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5, 10, pressed ? '#7defff' : 'rgba(140,170,220,0.35)', 1.25);
  drawFn(r.x + r.w / 2, r.y + r.h / 2);
}
function drawButton(r, label, color, fontSize, id){
  const pressed = uiFlash[id] > nowMs;
  fillRR(r.x, r.y, r.w, r.h, 14, pressed ? '#183350' : '#0f1b30');
  strokeRR(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 13, pressed ? '#ffffff' : color, 2);
  txtFit(label, r.x + r.w / 2, r.y + r.h * 0.5 + fontSize * 0.36, fontSize, pressed ? '#ffffff' : color, 'center', F_UI, r.w - 20);
}
function drawPrimaryButton(r, label, color, fontSize, id){
  const pressed = uiFlash[id] > nowMs;
  const pulse = 0.16 + 0.05 * Math.sin(nowMs / 420);
  drawGlow(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.62, color, pressed ? 0.34 : pulse);
  fillRR(r.x, r.y, r.w, r.h, 14, pressed ? '#16465b' : '#0f2f42');
  strokeRR(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 13, pressed ? '#e2feff' : color, 2);
  txtFit(label, r.x + r.w / 2, r.y + r.h * 0.5 + fontSize * 0.34, fontSize, '#d6fcff', 'center', F_TITLE, r.w - 20);
}
function ensureVignette(){
  if(vignetteCv && vigW === W && vigH === H) return;
  vigW = W; vigH = H;
  const cw = Math.max(1, Math.round(W * DPR)), ch = Math.max(1, Math.round(H * DPR));
  vignetteCv = document.createElement('canvas'); vignetteCv.width = cw; vignetteCv.height = ch;
  let g = vignetteCv.getContext('2d'); g.scale(DPR, DPR);
  let grd = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.40, W / 2, H / 2, Math.max(W, H) * 0.74);
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.72, 'rgba(3,6,14,0.20)'); grd.addColorStop(1, 'rgba(2,4,10,0.55)');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  vignetteRed = document.createElement('canvas'); vignetteRed.width = cw; vignetteRed.height = ch;
  g = vignetteRed.getContext('2d'); g.scale(DPR, DPR);
  grd = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.30, W / 2, H / 2, Math.max(W, H) * 0.70);
  grd.addColorStop(0, 'rgba(255,40,80,0)'); grd.addColorStop(0.65, 'rgba(255,40,80,0.22)'); grd.addColorStop(1, 'rgba(255,30,70,0.62)');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
}

/* ───────────────────────────── core game logic ───────────────────────────── */
function comboMult(){
  if(combo < 5) return 1;
  return 1 + Math.min(4, Math.floor(combo / 5) * 0.5);
}
function bossAlive(){
  for(let i = 0; i < enemies.length; i++){ const e = enemies[i]; if(e.type === 'boss1' || e.type === 'boss2') return true; }
  return false;
}
function clearInput(){
  keys = {};
  mouseDown = false;
  touchMoveId = -1; touchOriginX = 0; touchOriginY = 0;
  touchAttacking = false; attackPointerId = null; fireBtnPointer = null;
}
function startRun(){
  const data = CHARACTERS[selectedCharacter];
  player = { x: 0, y: 0, hp: data.hp, maxHp: data.hp, speed: data.speed, damage: 1.0, magnet: 78.0 * (data.magnetMul || 1), coolMul: 1.0,
    color: data.color, dashLv: 0, faceX: 1, faceY: 0, dmgTaken: data.dmgTaken || 1,
    chainLv: 0, pierceLv: 0, dashWaveLv: 0, critLv: 0, droneLv: 0, shieldLv: 0, shieldCd: 0,
    critChance: 0, critMul: 1.8, lifesteal: 0, shotSpeedMul: 1, dashWaveTick: 0, healT: 0, upgCount: {} };
  enemies.length = 0; shots.length = 0; enemyShots.length = 0; orbs.length = 0; mines.length = 0; particles.length = 0;
  shockwaves.length = 0; floaters.length = 0; afterimages.length = 0; fxBeams.length = 0; telegraphs.length = 0; hurtArcs.length = 0;
  weapons = [data.weapon];
  activeWeapon = 0;
  for(const wn of WEAPON_ORDER) cooldowns[wn] = 0.0;
  sessionTime = 0.0; tSec = 0.0; spawnClock = 0.5; kills = 0; score = 0; level = 1; xp = 0; nextXp = 8;
  bossOneSpawned = false; bossTwoSpawned = false; bossOneDefeated = false; bossTwoDefeated = false; bossGhost = 0;
  invulnerable = 0.0; shake = 0.0; beamTime = 0.0;
  combo = 0; comboTimer = 0; comboBest = 0; comboFlash = 0;
  dashCd = 0; dashCdMax = 2.2 * (data.dashCdMul || 1); dashTime = 0; dashGhostT = 0;
  droneAngle = 0; droneCd = 0;
  hitstop = 0; slowmoT = 0; hurtFlash = 0; whiteFlash = 0; victoryDelay = 0; muzzleT = 0;
  waveIndex = 1; banner = null;
  hpGhost = data.hp;
  upgradeChoices.length = 0;
  endNewRecord = false;
  endStats = null;
  uiFlash = {};
  // 해금 플래그(개별 키) 기록
  charUnlocked[selectedCharacter] = true;
  writeStr(CHAR_UNLOCK_PREFIX + data.key, '1');
  clearInput();
  mode = 'playing';
  setBgmMode('play');
  sfx('ui');
  pushShock(0, 0, 20, 140, 0.45, data.color, 3);
}
function endRun(won){
  if(mode !== 'playing') return;
  const oldRecord = record;
  if(score > record) record = score;
  endNewRecord = record > oldRecord;
  saveGame();
  // 캐릭터별 최고 생존 시간(개별 키) 갱신
  const data = CHARACTERS[selectedCharacter];
  const survived = won ? Math.min(sessionTime, RUN_LENGTH) : sessionTime;
  let bestTimeNew = false;
  if(survived > charBest[selectedCharacter] + 0.05){
    charBest[selectedCharacter] = Math.round(survived * 10) / 10;
    writeStr(CHAR_BEST_PREFIX + data.key, String(charBest[selectedCharacter]));
    bestTimeNew = true;
  }
  endStats = { time: survived, kills: kills, comboBest: comboBest, level: level, score: score,
    weapons: weapons.slice(), bossOne: bossOneDefeated, bossTwo: bossTwoDefeated, char: selectedCharacter, bestTimeNew: bestTimeNew };
  mode = won ? 'victory' : 'dead';
  banner = null;
  clearInput();
  setBgmMode('off');
  sfx(won ? 'win' : 'lose');
  whiteFlash = 0;
  if(won && player){
    for(let i = 0; i < 3; i++) pushShock(player.x, player.y, 30, 260 + i * 90, 0.7 + i * 0.2, i === 1 ? '#ffffff' : player.color, 4 - i);
  }
}
function pauseRun(){
  if(mode !== 'playing') return;
  mode = 'paused';
  clearInput();
  setBgmMode('paused');
  sfx('ui');
}
function resumeRun(){
  if(mode !== 'paused') return;
  mode = 'playing';
  clearInput();
  setBgmMode(bossAlive() ? 'boss' : 'play');
  sfx('ui');
}
function goMenu(){
  mode = 'menu';
  player = null;
  banner = null;
  clearInput();
  setBgmMode('menu');
  sfx('ui');
}
function loadSave(){
  try{
    const raw = readStr(SAVE_KEY);
    if(raw){
      const parsed = JSON.parse(raw);
      if(parsed && typeof parsed === 'object' && parsed.high_score != null) record = parseInt(parsed.high_score, 10) || 0;
    }
  }catch(e){}
  for(let i = 0; i < CHARACTERS.length; i++){
    const key = CHARACTERS[i].key;
    const bt = parseFloat(readStr(CHAR_BEST_PREFIX + key) || '0');
    charBest[i] = isFinite(bt) && bt > 0 ? bt : 0;
    charUnlocked[i] = readStr(CHAR_UNLOCK_PREFIX + key) !== '0';
  }
}
function saveGame(){ writeStr(SAVE_KEY, JSON.stringify({ high_score: record })); }
function comboMultOf(n){
  if(n < 5) return 1;
  return 1 + Math.min(4, Math.floor(n / 5) * 0.5);
}

function findNearestEnemy(){
  let nearest = null, nd = Infinity;
  for(let i = 0; i < enemies.length; i++){
    const e = enemies[i];
    if(e.spawnT > 0) continue;
    const dx = e.x - player.x, dy = e.y - player.y;
    const d = dx * dx + dy * dy;
    if(d < nd){ nd = d; nearest = e; }
  }
  return nearest;
}
function aimDir(){
  if(touchAttacking){
    const t = findNearestEnemy();
    if(t){
      const dx = t.x - player.x, dy = t.y - player.y;
      const l = Math.hypot(dx, dy) || 1;
      return [dx / l, dy / l];
    }
    return [player.faceX, player.faceY];
  }
  if(!mouseMoved) return [player.faceX, player.faceY];
  const ax = mouseX - W / 2, ay = mouseY - H / 2;
  const al = Math.hypot(ax, ay);
  if(al < 12) return [player.faceX, player.faceY];
  return [ax / al, ay / al];
}
function addShot(x, y, vx, vy, damage, life, color, radius, opts){
  const sm = player ? (player.shotSpeedMul || 1) : 1;
  const s = { x, y, vx: vx * sm, vy: vy * sm, damage, life, color, radius };
  if(opts){
    if(opts.pierce) s.pierce = opts.pierce;
    if(opts.chain) s.chain = opts.chain;
  }
  shots.push(s);
}
function tryAttack(){
  if(!weapons.length || !player) return;
  activeWeapon = clamp(activeWeapon, 0, weapons.length - 1);
  const wn = weapons[activeWeapon];
  if((cooldowns[wn] || 0) > 0) return;
  const ad = aimDir();
  const dx = ad[0], dy = ad[1];
  const ox = player.x + dx * 25.0, oy = player.y + dy * 25.0;
  const power = player.damage;
  const cm = player.coolMul || 1;
  muzzleT = 0.07;
  if(wn === 'Pulse'){
    addShot(ox, oy, dx * 540, dy * 540, 14 * power, 1.35, '#65f8ff', 5, { pierce: player.pierceLv, chain: player.chainLv });
    cooldowns[wn] = WEAPON_INFO.Pulse.cool * cm;
    shake = Math.max(shake, 0.6);
    sfx('shoot_pulse');
  } else if(wn === 'Scatter'){
    const spreads = [-0.30, -0.15, 0.0, 0.15, 0.30];
    for(let i = 0; i < spreads.length; i++){
      const a = spreads[i], c = Math.cos(a), s = Math.sin(a);
      const rx = dx * c - dy * s, ry = dx * s + dy * c;
      addShot(ox, oy, rx * 425, ry * 425, 8 * power, 0.92, '#ff82d9', 4, { pierce: player.pierceLv > 1 ? player.pierceLv - 1 : 0, chain: player.chainLv });
    }
    cooldowns[wn] = WEAPON_INFO.Scatter.cool * cm;
    shake = Math.max(shake, 1.2);
    sfx('shoot_scatter');
  } else if(wn === 'Orbit'){
    let orbitHit = false;
    for(let i = enemies.length - 1; i >= 0; i--){
      const e = enemies[i];
      if(e.spawnT > 0) continue;
      if(Math.hypot(e.x - player.x, e.y - player.y) < 155){
        const ex = e.x - player.x, ey = e.y - player.y, el = Math.hypot(ex, ey) || 1;
        damageEnemy(i, 25 * power, ex / el * 0.5, ey / el * 0.5);
        orbitHit = true;
      }
    }
    cooldowns[wn] = (orbitHit ? 0.48 : 0.18) * cm;
    emitBurst(player.x + dx * 92, player.y + dy * 92, '#ffe16b', 7);
    if(orbitHit){
      pushShock(player.x, player.y, 60, 155, 0.24, '#ffe16b', 2.5);
      shake = Math.max(shake, 2);
      hitstop = Math.max(hitstop, 0.018);
    }
    sfx('shoot_orbit');
  } else if(wn === 'Rail'){
    beamDirX = dx; beamDirY = dy; beamTime = 0.16;
    fxBeams.push({ kind: 'rail', x1: player.x, y1: player.y, x2: player.x + dx * 900, y2: player.y + dy * 900, life: 0.26, maxLife: 0.26, color: '#a68aff' });
    let railHit = false;
    for(let i = enemies.length - 1; i >= 0; i--){
      const e = enemies[i];
      if(e.spawnT > 0) continue;
      const ex = e.x - player.x, ey = e.y - player.y;
      const forward = ex * dx + ey * dy;
      const side = Math.abs(ex * dy - ey * dx);
      if(forward > 12 && forward < 900 && side < e.radius + 15){
        damageEnemy(i, 33 * power, dx * 0.45, dy * 0.45);
        emitBurst(e.x, e.y, '#a68aff', 5, true);
        railHit = true;
      }
    }
    if(railHit) hitstop = Math.max(hitstop, 0.03);
    cooldowns[wn] = WEAPON_INFO.Rail.cool * cm;
    shake = Math.max(shake, 4);
    sfx('shoot_rail');
  } else if(wn === 'Arc'){
    const ti = targetInDirection(dx, dy, 460, 0.65);
    if(ti >= 0){
      const first = enemies[ti];
      const hitSet = [first];
      let lx = first.x, ly = first.y;
      while(hitSet.length < 4){
        let best = null, bd = 148;
        for(let j = 0; j < enemies.length; j++){
          const e = enemies[j];
          if(e.spawnT > 0 || hitSet.indexOf(e) >= 0) continue;
          const d = Math.hypot(e.x - lx, e.y - ly);
          if(d < bd){ bd = d; best = e; }
        }
        if(!best) break;
        hitSet.push(best); lx = best.x; ly = best.y;
      }
      const raw = [{ x: player.x, y: player.y }].concat(hitSet.map(function(e){ return { x: e.x, y: e.y }; }));
      const pts = [raw[0]];
      for(let k = 1; k < raw.length; k++){
        const a = raw[k - 1], b = raw[k];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const nx = -(b.y - a.y), ny = (b.x - a.x), nl = Math.hypot(nx, ny) || 1;
        const jit = rnd(-16, 16);
        pts.push({ x: mx + nx / nl * jit, y: my + ny / nl * jit });
        pts.push(b);
      }
      fxBeams.push({ kind: 'arc', pts, life: 0.24, maxLife: 0.24, color: '#72ff9f' });
      for(let k = 0; k < hitSet.length; k++){
        const e = hitSet[k];
        const idx = enemies.indexOf(e);
        if(idx >= 0) damageEnemy(idx, (k === 0 ? 16 : 11) * power);
        emitBurst(e.x, e.y, '#72ff9f', 6, true);
      }
      shake = Math.max(shake, 2);
    }
    cooldowns[wn] = WEAPON_INFO.Arc.cool * cm;
    sfx('shoot_arc');
  } else if(wn === 'Mine'){
    mines.push({ x: player.x + dx * 185, y: player.y + dy * 185, time: 0, damage: 44 * power });
    emitBurst(player.x + dx * 185, player.y + dy * 185, '#ff935c', 4);
    cooldowns[wn] = WEAPON_INFO.Mine.cool * cm;
    sfx('shoot_mine');
  }
}
function targetInDirection(dx, dy, maxDistance, cosLimit){
  let best = -1, bestDist = maxDistance;
  for(let i = 0; i < enemies.length; i++){
    const e = enemies[i];
    if(e.spawnT > 0) continue;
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
        if(e.spawnT > 0) continue;
        if(Math.hypot(e.x - player.x, e.y - player.y) < 120) damageEnemy(i, 7.0 * player.damage);
      }
    }
  }
}
function pickEnemyType(t, roll){
  let type = 'skitter';
  if(t > 35 && roll < 0.22) type = 'gunner';
  if(t > 65 && roll > 0.54 && roll < 0.78) type = 'brute';
  if(t > 105 && roll >= 0.78) type = 'dasher';
  return type;
}
function spawnRadiusAt(angle){
  const ca = Math.abs(Math.cos(angle)) || 0.0001, sa = Math.abs(Math.sin(angle)) || 0.0001;
  const edge = Math.min((W / 2 - 46) / ca, (H / 2 - 72) / sa);
  return clamp(edge * 0.96, 128, 640);
}
function pushTelegraph(e, dur, isBoss){
  telegraphs.push({ x: e.x, y: e.y, type: e.type, color: e.color, radius: e.radius, t: 0, dur: dur || 0.6, boss: !!isBoss, enemy: e });
}
function makeEnemy(type, ex, ey, t){
  const scale = 1.0 + t / 200.0;
  const e = { x: ex, y: ey, type, hp: 24 * scale, maxHp: 24 * scale, speed: 72.0, radius: 14.0, color: '#ff527c',
    fire: rnd(0.4, 1.8), dash: rnd(1.3, 2.4), dashT: 0, dashX: 1, dashY: 0, contact: 0.0,
    spawnT: 0, spawnMax: 0.42, hitFlash: 0, knockX: 0, knockY: 0, charge: 0, chargeMax: 0, aimX: 1, aimY: 0,
    dirX: 1, dirY: 0, volley: 0, phase2: false, numT: 0, spin: 0 };
  if(type === 'gunner'){ e.hp = 22 * scale; e.maxHp = e.hp; e.speed = 48; e.radius = 13; e.color = '#bb70ff'; }
  else if(type === 'brute'){ e.hp = 78 * scale; e.maxHp = e.hp; e.speed = 36; e.radius = 22; e.color = '#ff9a45'; }
  else if(type === 'dasher'){ e.hp = 37 * scale; e.maxHp = e.hp; e.speed = 105; e.radius = 15; e.color = '#ffe064'; }
  return e;
}
function spawnEnemy(){
  if(enemies.length + telegraphs.length >= 46) return;
  const angle = Math.random() * TAU;
  const distance = spawnRadiusAt(angle);
  const t = sessionTime;
  const e = makeEnemy(pickEnemyType(t, Math.random()), player.x + Math.cos(angle) * distance, player.y + Math.sin(angle) * distance, t);
  pushTelegraph(e, 0.6, false);
}
function spawnBoss(finalBoss){
  if(!player) return;
  const angle = Math.random() * TAU;
  const distance = clamp(spawnRadiusAt(angle), 210, 520);
  const bx = player.x + Math.cos(angle) * distance, by = player.y + Math.sin(angle) * distance;
  const hp = finalBoss ? 820.0 : 520.0;
  const name = finalBoss ? 'VOID EMPEROR' : 'GATEKEEPER';
  const color = finalBoss ? '#ff4d8d' : '#5fe6f5';
  const boss = { x: bx, y: by, type: finalBoss ? 'boss2' : 'boss1', hp, maxHp: hp, speed: finalBoss ? 50 : 42,
    radius: finalBoss ? 46 : 42, color, fire: 1.0, dash: 0, dashT: 0, dashX: 1, dashY: 0, contact: 0, name,
    spawnT: 0, spawnMax: 0.4, hitFlash: 0, knockX: 0, knockY: 0, charge: 0, chargeMax: 0, aimX: 1, aimY: 0,
    dirX: 1, dirY: 0, volley: 0, phase2: false, numT: 0, spin: 0 };
  pushTelegraph(boss, 1.15, true);
  shake = Math.max(shake, 4);
  showBanner('WARNING', name + ' APPROACHING', color, 1.7, 'boss');
  setBgmMode('boss');
  sfx('boss');
}
function showBanner(l1, l2, color, dur, kind){
  banner = { l1: l1, l2: l2 || '', color: color || '#7defff', t: 0, dur: dur || 1.4, kind: kind || 'wave' };
}
function onWaveStart(n){
  if(bossAlive()) return;
  showBanner('WAVE ' + n, (n === 5 || n === 9) ? 'ELITE INCOMING' : '', n % 2 === 0 ? '#7defff' : '#a9ccff', 1.35);
  synthSfx('wave');
  const count = Math.min(9, 3 + Math.floor(n * 0.7));
  const t = sessionTime;
  for(let i = 0; i < count; i++){
    if(enemies.length + telegraphs.length >= 46) break;
    const a = (i / count) * TAU + rnd(-0.18, 0.18);
    const R = spawnRadiusAt(a);
    const e = makeEnemy(pickEnemyType(t, Math.random()), player.x + Math.cos(a) * R, player.y + Math.sin(a) * R, t);
    pushTelegraph(e, 0.6, false);
  }
}
function enemyFire(x, y, dx, dy, speed, damage, color){
  const l = Math.hypot(dx, dy) || 1;
  enemyShots.push({ x, y, vx: dx / l * speed, vy: dy / l * speed, damage, life: 3.2, color });
}
function fireBoss1(e){
  const base = Math.atan2(e.aimY, e.aimX);
  if(!e.phase2){
    for(let s = 0; s < 3; s++){
      const a = base + (s - 1) * 0.24;
      enemyFire(e.x, e.y, Math.cos(a), Math.sin(a), 250, 12, '#63efff');
    }
  } else {
    for(let s = 0; s < 5; s++){
      const a = base + (s - 2) * 0.19;
      enemyFire(e.x, e.y, Math.cos(a), Math.sin(a), 265, 12, '#63efff');
    }
    if(e.volley % 3 === 2){
      for(let n = 0; n < 8; n++){
        const a = n * TAU / 8 + 0.3;
        enemyFire(e.x, e.y, Math.cos(a), Math.sin(a), 195, 10, '#9bf6ff');
      }
    }
  }
  e.spin += 0.2;
  e.volley++;
}
function fireBoss2(e){
  if(!e.phase2){
    for(let n = 0; n < 10; n++){
      const a = n * TAU / 10 + e.spin;
      enemyFire(e.x, e.y, Math.cos(a), Math.sin(a), 220, 10, '#ff5d8f');
    }
    e.spin += 0.2;
  } else {
    for(let n = 0; n < 12; n++){
      const a = n * TAU / 12 + e.spin;
      enemyFire(e.x, e.y, Math.cos(a), Math.sin(a), 235, 10, '#ff5d8f');
    }
    for(let n = 0; n < 6; n++){
      const a = n * TAU / 6 - e.spin * 1.4 + 0.26;
      enemyFire(e.x, e.y, Math.cos(a), Math.sin(a), 165, 10, '#ffa1c4');
    }
    e.spin += 0.42;
  }
  e.volley++;
}
function pushShock(x, y, r0, r1, life, color, lw){
  if(shockwaves.length > 30) shockwaves.shift();
  shockwaves.push({ x, y, r0, r1, life, maxLife: life, color, lw: lw || 3 });
}
function pushFloater(x, y, text, color, size, life, font){
  if(floaters.length > 44) floaters.shift();
  floaters.push({ x, y, text, color, size: size || 12, life: life || 0.8, maxLife: life || 0.8, vy: -36, font: font || F_PIX });
}
function emitBurst(x, y, color, count, fast){
  for(let i = 0; i < count && particles.length < MAX_PARTICLES; i++){
    const a = Math.random() * TAU, sp = rnd(fast ? 90 : 45, fast ? 280 : 210);
    const life = rnd(0.16, 0.48);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, life, maxLife: life, size: rnd(1.8, 4.2) });
  }
}
function emitHitSpark(x, y, color, dx, dy){
  const base = Math.atan2(dy, dx) + Math.PI;
  for(let i = 0; i < 3 && particles.length < MAX_PARTICLES; i++){
    const a = base + rnd(-0.95, 0.95), sp = rnd(120, 260);
    const life = rnd(0.10, 0.22);
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: i === 0 ? '#ffffff' : color, life, maxLife: life, size: rnd(1.4, 2.8) });
  }
}
function hurtPlayer(dmg, sx, sy){
  if(invulnerable > 0 || mode !== 'playing' || !player || victoryDelay > 0) return;
  if(player.shieldLv > 0 && player.shieldCd <= 0){
    player.shieldCd = Math.max(6, 12 - (player.shieldLv - 1) * 2.5);
    invulnerable = 0.5;
    pushShock(player.x, player.y, 24, 92, 0.35, '#9b8cff', 3.5);
    emitBurst(player.x, player.y, '#9b8cff', 13, true);
    pushFloater(player.x, player.y - 40, 'SHIELD BLOCK', '#c9c0ff', 12, 0.8, F_PIX);
    shake = Math.max(shake, 4.5);
    uiFlash.shield = nowMs + 220;
    synthSfx('shield');
    sfx('ui', 0.9);
    return;
  }
  dmg *= (player.dmgTaken || 1);
  player.hp -= dmg;
  invulnerable = 0.6;
  shake = Math.max(shake, 7.5);
  hurtFlash = 0.5;
  hitstop = Math.max(hitstop, 0.045);
  if(sx != null && sy != null){
    const ang = Math.atan2(sy - player.y, sx - player.x);
    if(hurtArcs.length > 5) hurtArcs.shift();
    hurtArcs.push({ ang: ang, t: 0, dur: 0.55 });
  }
  emitBurst(player.x, player.y, '#ff6b86', 9, true);
  pushShock(player.x, player.y, 10, 62, 0.26, '#ff6b86', 2.5);
  sfx('hurt');
  if(player.hp <= 0) endRun(false);
}
function comboMilestone(){
  const m = comboMult();
  pushFloater(player.x, player.y - 54, 'COMBO ×' + m.toFixed(1) + '!', '#ffe07a', 17, 0.95, F_TITLE);
  pushShock(player.x, player.y, 24, 98, 0.36, '#ffe07a', 3);
  comboFlash = 0.3;
  synthSfx('combo', { n: combo });
}
function updateEnemies(dt){
  for(let i = enemies.length - 1; i >= 0; i--){
    const e = enemies[i];
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.numT = Math.max(0, e.numT - dt);
    if(e.spawnT > 0){ e.spawnT -= dt; continue; }
    if(e.knockX || e.knockY){
      e.x += e.knockX * dt; e.y += e.knockY * dt;
      const dk = Math.pow(0.00005, dt);
      e.knockX *= dk; e.knockY *= dk;
      if(Math.abs(e.knockX) < 2) e.knockX = 0;
      if(Math.abs(e.knockY) < 2) e.knockY = 0;
    }
    const ox = player.x - e.x, oy = player.y - e.y;
    const dist = Math.hypot(ox, oy);
    const inv = dist > 0.001 ? 1 / dist : 0;
    const dx = dist > 0.001 ? ox * inv : 1, dy = dist > 0.001 ? oy * inv : 0;
    e.dirX = dx; e.dirY = dy;
    let speed = e.speed;
    if(e.charge > 0){
      e.charge -= dt; speed *= 0.28;
      if(e.charge <= 0){
        e.charge = 0;
        if(e.type === 'gunner'){ enemyFire(e.x, e.y, e.aimX, e.aimY, 235, 9, '#c78bff'); e.fire = 1.55; }
        else if(e.type === 'boss1') fireBoss1(e);
        else if(e.type === 'boss2') fireBoss2(e);
      }
    } else {
      e.fire -= dt;
    }
    if(e.type === 'gunner'){
      if(dist > 330){ e.x += dx * speed * dt; e.y += dy * speed * dt; }
      else if(dist < 245){ e.x -= dx * speed * dt; e.y -= dy * speed * dt; }
      if(e.charge <= 0 && e.fire <= 0 && dist < 580){ e.charge = 0.36; e.chargeMax = 0.36; e.aimX = dx; e.aimY = dy; }
    } else if(e.type === 'boss1' || e.type === 'boss2'){
      e.x += dx * speed * dt; e.y += dy * speed * dt;
      const ct = e.type === 'boss1' ? (e.phase2 ? 0.32 : 0.44) : (e.phase2 ? 0.4 : 0.52);
      if(e.charge <= 0 && e.fire <= 0 && dist < 950){
        e.charge = ct; e.chargeMax = ct; e.aimX = dx; e.aimY = dy;
        e.fire = e.type === 'boss1' ? (e.phase2 ? 0.92 : 1.25) : (e.phase2 ? 0.98 : 1.35);
      }
    } else if(e.type === 'dasher'){
      e.dash -= dt;
      if(e.dashT > 0){
        e.dashT -= dt;
        e.x += e.dashX * 350 * dt; e.y += e.dashY * 350 * dt;
      } else {
        e.x += dx * speed * dt; e.y += dy * speed * dt;
        if(e.dash <= 0){ e.dash = 2.2; e.dashT = 0.22; e.dashX = dx; e.dashY = dy; pushShock(e.x, e.y, 6, 34, 0.18, e.color, 2); }
      }
    } else {
      e.x += dx * speed * dt; e.y += dy * speed * dt;
    }
    e.contact = Math.max(0, e.contact - dt);
    if(dist < e.radius + 21 && e.contact <= 0){
      if(invulnerable <= 0){
        e.contact = 0.55;
        const dmg = e.type === 'brute' ? 17.0 : ((e.type === 'boss1' || e.type === 'boss2') ? 24.0 : 11.0);
        hurtPlayer(dmg, e.x, e.y);
      } else {
        e.contact = 0.35;
      }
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
      if(e.spawnT > 0) continue;
      if(s.hit && s.hit.indexOf(e) >= 0) continue;
      const hx = s.x - e.x, hy = s.y - e.y;
      if(hx * hx + hy * hy < (e.radius + s.radius) * (e.radius + s.radius)){
        const sl = Math.hypot(s.vx, s.vy) || 1;
        const tx = s.vx / sl, ty = s.vy / sl;
        const hitX = s.x, hitY = s.y;
        damageEnemy(ei, s.damage, tx * 0.5, ty * 0.5);
        if(s.chain && player && player.chainLv > 0) chainLightning(hitX, hitY, e, s.damage);
        emitHitSpark(hitX, hitY, s.color, tx, ty);
        if(s.pierce > 0){ s.pierce--; if(!s.hit) s.hit = []; s.hit.push(e); }
        else removeShot = true;
        break;
      }
    }
    if(removeShot || s.life <= 0) shots.splice(si, 1);
  }
}
function chainLightning(x, y, fromEnemy, baseDmg){
  if(!player || !player.chainLv) return;
  const maxN = Math.min(7, 2 * player.chainLv);
  let dmg = baseDmg * 0.42;
  let cx = x, cy = y, count = 0;
  const used = [fromEnemy];
  const pts = [{ x: x, y: y }];
  while(count < maxN){
    let best = null, bd = 190;
    for(let j = 0; j < enemies.length; j++){
      const e = enemies[j];
      if(e.spawnT > 0 || used.indexOf(e) >= 0) continue;
      const d = Math.hypot(e.x - cx, e.y - cy);
      if(d < bd){ bd = d; best = e; }
    }
    if(!best) break;
    used.push(best);
    pts.push({ x: best.x, y: best.y });
    if(fxBeams.length < 40){
      // 연쇄 번개는 짧은 지그재그 빔으로 그린다
    }
    const idx = enemies.indexOf(best);
    if(idx >= 0) damageEnemy(idx, dmg, undefined, undefined);
    emitBurst(best.x, best.y, '#7dffc4', 4, true);
    cx = best.x; cy = best.y;
    dmg *= 0.8;
    count++;
  }
  if(pts.length > 1){
    const jp = [pts[0]];
    for(let k = 1; k < pts.length; k++){
      const a = pts[k - 1], b = pts[k];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const nx = -(b.y - a.y), ny = (b.x - a.x), nl = Math.hypot(nx, ny) || 1;
      const jit = rnd(-13, 13);
      jp.push({ x: mx + nx / nl * jit, y: my + ny / nl * jit });
      jp.push(b);
    }
    if(fxBeams.length < 46) fxBeams.push({ kind: 'arc', pts: jp, life: 0.2, maxLife: 0.2, color: '#7dffc4' });
  }
}
function updateEnemyShots(dt){
  for(let i = enemyShots.length - 1; i >= 0; i--){
    const s = enemyShots[i];
    s.x += s.vx * dt; s.y += s.vy * dt;
    s.life -= dt;
    if(invulnerable <= 0 && victoryDelay <= 0 && Math.hypot(s.x - player.x, s.y - player.y) < 23){
      const hx = s.x, hy = s.y, hd = s.damage;
      enemyShots.splice(i, 1);
      hurtPlayer(hd, hx, hy);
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
      const e = enemies[j];
      if(e.spawnT > 0) continue;
      if(Math.hypot(m.x - e.x, m.y - e.y) < 94 + e.radius * 0.4){ trigger = true; break; }
    }
    if(trigger || m.time > 8.0){
      for(let j = enemies.length - 1; j >= 0; j--){
        const e = enemies[j];
        if(e.spawnT > 0) continue;
        const dx = e.x - m.x, dy = e.y - m.y, d = Math.hypot(dx, dy);
        if(d < 122 + e.radius){
          const l = d || 1;
          damageEnemy(j, m.damage, dx / l * 0.8, dy / l * 0.8);
        }
      }
      emitBurst(m.x, m.y, '#ff935c', 22, true);
      emitBurst(m.x, m.y, '#ffe9c9', 8, true);
      pushShock(m.x, m.y, 14, 122, 0.34, '#ff935c', 4);
      shake = Math.max(shake, 4.5);
      hitstop = Math.max(hitstop, 0.022);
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
      emitBurst(orb.x, orb.y, '#6affc8', 2);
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
  const decay = Math.pow(0.90, dt * 60);
  for(let i = particles.length - 1; i >= 0; i--){
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= decay; p.vy *= decay;
    p.life -= dt;
    if(p.life <= 0) particles.splice(i, 1);
  }
}
function updateFx(dt){
  updateParticles(dt);
  for(let i = shockwaves.length - 1; i >= 0; i--){ const s = shockwaves[i]; s.life -= dt; if(s.life <= 0) shockwaves.splice(i, 1); }
  for(let i = floaters.length - 1; i >= 0; i--){ const f = floaters[i]; f.life -= dt; f.y += f.vy * dt; if(f.life <= 0) floaters.splice(i, 1); }
  for(let i = afterimages.length - 1; i >= 0; i--){ const a = afterimages[i]; a.life -= dt; if(a.life <= 0) afterimages.splice(i, 1); }
  for(let i = fxBeams.length - 1; i >= 0; i--){ const b = fxBeams[i]; b.life -= dt; if(b.life <= 0) fxBeams.splice(i, 1); }
}
function damageEnemy(index, damage, kx, ky){
  if(index < 0 || index >= enemies.length) return;
  const e = enemies[index];
  if(e.spawnT > 0) return;
  let crit = false;
  if(player && player.critChance > 0 && damage > 0 && Math.random() < player.critChance){
    damage *= player.critMul;
    crit = true;
  }
  e.hp -= damage;
  e.hitFlash = 0.1;
  if(crit){
    emitBurst(e.x, e.y, '#ffd166', 6, true);
    if(player.lifesteal > 0 && player.hp > 0 && player.hp < player.maxHp){
      const heal = Math.min(player.lifesteal, player.maxHp - player.hp);
      player.hp += heal;
      if(player.healT <= 0){
        player.healT = 0.45;
        pushFloater(player.x + rnd(-8, 8), player.y - 44, '+' + Math.round(heal), '#7dffb0', 12, 0.65, F_PIX);
      }
    }
  }
  if(kx || ky){
    const kb = (e.type === 'boss1' || e.type === 'boss2') ? 26 : (e.type === 'brute' ? 95 : 190);
    e.knockX += kx * kb; e.knockY += ky * kb;
  }
  if(e.hp > 0){
    if((e.type === 'boss1' || e.type === 'boss2') && !e.phase2 && e.hp <= e.maxHp * 0.5){
      e.phase2 = true; e.speed *= 1.32; e.fire = 0.45; e.charge = 0;
      pushShock(e.x, e.y, e.radius, 230, 0.55, e.color, 5);
      pushShock(e.x, e.y, e.radius, 140, 0.35, '#ffffff', 2.5);
      emitBurst(e.x, e.y, e.color, 26, true);
      pushFloater(e.x, e.y - e.radius - 16, 'ENRAGED', e.color, 15, 1.0, F_TITLE);
      showBanner('PHASE 2', (e.name || 'BOSS') + ' — ENRAGED', e.color, 1.75, 'phase');
      hitstop = Math.max(hitstop, 0.12);
      shake = Math.max(shake, 11);
      sfx('boss', 0.8);
    }
    sfx('hit');
    if((e.type === 'brute' || e.type === 'boss1' || e.type === 'boss2') && e.numT <= 0){
      e.numT = 0.12;
      pushFloater(e.x + rnd(-8, 8), e.y - e.radius - 6, (crit ? 'CRIT ' : '') + String(Math.round(damage)), crit ? '#ffd166' : '#ffe9a8', crit ? 14 : 12, crit ? 0.65 : 0.5, F_PIX);
    }
    return;
  }
  const ex = e.x, ey = e.y, col = e.color, r = e.radius;
  const isBoss = e.type === 'boss1' || e.type === 'boss2';
  const isBrute = e.type === 'brute';
  enemies.splice(index, 1);
  kills += 1;
  combo += 1; comboTimer = COMBO_WINDOW; comboFlash = 0.18;
  if(combo > comboBest) comboBest = combo;
  const mult = comboMult();
  const baseScore = SCORE_BY_TYPE[e.type] || 20;
  const gained = Math.round(baseScore * mult);
  score += gained;
  pushFloater(ex, ey - r - 8, '+' + gained, mult > 1 ? '#ffe07a' : '#d6f4ff', isBoss ? 20 : (isBrute ? 15 : 12), isBoss ? 1.1 : 0.75, F_PIX);
  const orbCount = isBoss ? 14 : (isBrute ? 3 : 1);
  for(let n = 0; n < orbCount; n++){
    const a = Math.random() * TAU, rr2 = rnd(0, isBoss ? 60 : 30);
    orbs.push({ x: ex + Math.cos(a) * rr2, y: ey + Math.sin(a) * rr2, value: isBoss ? 3 : 1, ph: Math.random() * TAU });
  }
  emitBurst(ex, ey, col, isBoss ? 42 : (isBrute ? 20 : 11), true);
  emitBurst(ex, ey, '#ffffff', isBoss ? 16 : (isBrute ? 6 : 3), true);
  pushShock(ex, ey, r * 0.35, isBoss ? 240 : (isBrute ? 86 : 46), isBoss ? 0.6 : 0.3, col, isBoss ? 6 : 3);
  if(isBoss){
    pushShock(ex, ey, r * 0.2, 150, 0.35, '#ffffff', 2.5);
    pushShock(ex, ey, r * 0.2, 320, 0.9, col, 3);
    shake = Math.max(shake, 15);
    hitstop = Math.max(hitstop, 0.16);
  } else {
    shake = Math.max(shake, isBrute ? 4.5 : 1.6);
    hitstop = Math.max(hitstop, isBrute ? 0.055 : 0.022);
  }
  sfx('kill', isBoss ? 1 : (isBrute ? 1 : 0.85));
  if(combo % 10 === 0) comboMilestone();
  if(e.type === 'boss1'){
    bossOneDefeated = true;
    setBgmMode('play');
    showBanner('GATEKEEPER DOWN', '+' + gained + ' BONUS', col, 1.5);
  } else if(e.type === 'boss2'){
    bossTwoDefeated = true;
    invulnerable = 5;
    for(let k = 0; k < enemyShots.length; k++){
      const s = enemyShots[k];
      emitBurst(s.x, s.y, s.color, 2);
    }
    enemyShots.length = 0;
    emitBurst(ex, ey, col, 40, true);
    pushShock(ex, ey, 40, 420, 1.1, col, 5);
    pushShock(ex, ey, 20, 260, 0.7, '#ffffff', 3);
    whiteFlash = 0.85; shake = 18;
    hitstop = Math.max(hitstop, 0.28);
    slowmoT = 1.05;
    victoryDelay = 0.95;
  }
}
function tryDash(){
  if(mode !== 'playing' || !player || dashCd > 0 || dashTime > 0) return;
  let dx = 0, dy = 0;
  if(keys['a'] || keys['arrowleft']) dx -= 1;
  if(keys['d'] || keys['arrowright']) dx += 1;
  if(keys['w'] || keys['arrowup']) dy -= 1;
  if(keys['s'] || keys['arrowdown']) dy += 1;
  if(touchMoveId !== -1){
    const sx = touchPosX - touchOriginX, sy = touchPosY - touchOriginY;
    if(Math.hypot(sx, sy) > 8){ dx = sx; dy = sy; }
  }
  if(!dx && !dy){ const ad = aimDir(); dx = ad[0]; dy = ad[1]; }
  const l = Math.hypot(dx, dy) || 1;
  dashDirX = dx / l; dashDirY = dy / l;
  dashTime = 0.15; dashCd = dashCdMax; dashGhostT = 0;
  player.dashWaveTick = 0;
  invulnerable = Math.max(invulnerable, 0.32);
  shake = Math.max(shake, 3);
  emitBurst(player.x, player.y, player.color, 10, true);
  pushShock(player.x, player.y, 8, 58, 0.26, player.color, 3);
  afterimages.push({ x: player.x, y: player.y, color: player.color, life: 0.24, maxLife: 0.24, ax: player.faceX, ay: player.faceY });
  synthSfx('dash');
  sfx('shoot_orbit', 0.55);
  uiFlash.dash = nowMs + 150;
  pushFloater(player.x, player.y - 32, 'DASH', player.color, 10, 0.35, F_PIX);
}
function dashBlast(){
  const R = 92 + 10 * player.dashLv;
  let hit = false;
  for(let i = enemies.length - 1; i >= 0; i--){
    const e = enemies[i];
    if(e.spawnT > 0) continue;
    const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
    if(d < R + e.radius){
      const l = d || 1;
      damageEnemy(i, 20 * player.damage * player.dashLv, dx / l, dy / l);
      hit = true;
    }
  }
  pushShock(player.x, player.y, 12, R, 0.3, player.color, 3.5);
  if(hit){ shake = Math.max(shake, 4); hitstop = Math.max(hitstop, 0.03); }
}
function dashWavePulse(){
  if(!player || !player.dashWaveLv) return;
  const R = 72 + 9 * player.dashWaveLv;
  let hit = false;
  for(let i = enemies.length - 1; i >= 0; i--){
    const e = enemies[i];
    if(e.spawnT > 0) continue;
    const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy);
    if(d < R + e.radius){
      const l = d || 1;
      damageEnemy(i, 16 * player.damage * player.dashWaveLv, dx / l * 0.4, dy / l * 0.4);
      hit = true;
    }
  }
  pushShock(player.x, player.y, R * 0.55, R, 0.22, '#6fe6ff', 2.6);
  emitBurst(player.x, player.y, '#6fe6ff', 4, true);
  if(hit) shake = Math.max(shake, 2.6);
}
function updateDrones(dt){
  if(!player) return;
  if(player.healT > 0) player.healT = Math.max(0, player.healT - dt);
  if(!player.droneLv) return;
  droneAngle += dt * 1.55;
  droneCd -= dt;
  if(droneCd <= 0){
    const target = findNearestEnemy();
    const n = Math.min(3, player.droneLv);
    let fired = false;
    for(let i = 0; i < n; i++){
      const a = droneAngle + i * TAU / n;
      const dx = player.x + Math.cos(a) * 62, dy = player.y + Math.sin(a) * 62;
      if(target){
        const tx = target.x - dx, ty = target.y - dy, tl = Math.hypot(tx, ty) || 1;
        addShot(dx, dy, tx / tl * 520, ty / tl * 520, 9 * player.damage * (1 + 0.18 * (n - 1)), 1.05, '#ffd166', 3.5, { chain: player.chainLv });
        fired = true;
      }
    }
    if(fired){ droneCd = Math.max(0.36, 0.86 - 0.11 * (n - 1)); sfx('shoot_pulse', 0.42); }
    else droneCd = 0.16;
  }
}
function openLevelup(){
  upgradeChoices.length = 0;
  const pool = UPGRADES.slice();
  for(const wn of WEAPON_ORDER){
    if(weapons.indexOf(wn) < 0) pool.push({ id: 'weapon:' + wn, title: WEAPON_INFO[wn].label + ' 해금', desc: WEAPON_DESC[wn], color: WEAPON_INFO[wn].color,
      rarity: WEAPON_INFO[wn].rarity || 'common', stat: '새 무기 +1', kind: 'weapon' });
  }
  const epicBoost = 1 + Math.min(0.6, level * 0.03);
  while(upgradeChoices.length < 3 && pool.length > 0){
    let total = 0;
    const ws = [];
    for(let i = 0; i < pool.length; i++){
      const r = RARITY[pool[i].rarity || 'common'] || RARITY.common;
      const w = r.weight * (pool[i].rarity === 'epic' ? epicBoost : 1);
      ws.push(w); total += w;
    }
    let roll = Math.random() * total, idx = pool.length - 1;
    for(let i = 0; i < pool.length; i++){ roll -= ws[i]; if(roll <= 0){ idx = i; break; } }
    upgradeChoices.push(pool[idx]);
    pool.splice(idx, 1);
  }
  mode = 'levelup';
  setBgmMode('levelup');
  clearInput();
  pushShock(player.x, player.y, 20, 150, 0.5, '#7cf8e6', 3);
  sfx('levelup');
}
function applyUpgrade(index){
  if(index >= upgradeChoices.length) return;
  const id = upgradeChoices[index].id;
  if(player.upgCount) player.upgCount[id] = (player.upgCount[id] || 0) + 1;
  if(id === 'damage') player.damage *= 1.20;
  else if(id === 'speed') player.speed *= 1.12;
  else if(id === 'health'){ player.maxHp += 20.0; player.hp = Math.min(player.maxHp, player.hp + 35.0); hpGhost = Math.max(hpGhost, player.hp); }
  else if(id === 'magnet') player.magnet *= 1.45;
  else if(id === 'rapid'){ player.coolMul = (player.coolMul || 1) * 0.88; for(const k of WEAPON_ORDER) cooldowns[k] = (cooldowns[k] || 0) * 0.88; }
  else if(id === 'dash'){ player.dashLv = (player.dashLv || 0) + 1; dashCdMax = Math.max(0.95, dashCdMax * 0.75); pushShock(player.x, player.y, 12, 110, 0.4, '#6fb8ff', 3); }
  else if(id === 'chain'){ player.chainLv = (player.chainLv || 0) + 1; pushShock(player.x, player.y, 12, 120, 0.4, '#7dffc4', 3); }
  else if(id === 'pierce'){
    player.pierceLv = (player.pierceLv || 0) + 1;
    player.shotSpeedMul *= 1.18;
    for(let i = 0; i < shots.length; i++){ shots[i].vx *= 1.18; shots[i].vy *= 1.18; }
    pushShock(player.x, player.y, 12, 120, 0.4, '#8fd0ff', 3);
  }
  else if(id === 'dashwave'){ player.dashWaveLv = (player.dashWaveLv || 0) + 1; player.dashWaveTick = 0; pushShock(player.x, player.y, 12, 130, 0.4, '#6fe6ff', 3); }
  else if(id === 'crit'){
    player.critLv = (player.critLv || 0) + 1;
    player.critChance = Math.min(0.62, 0.18 * player.critLv);
    player.critMul = 1.8 + 0.2 * (player.critLv - 1);
    player.lifesteal = 2 + (player.critLv - 1);
    pushShock(player.x, player.y, 12, 120, 0.4, '#ff7a9c', 3);
  }
  else if(id === 'drone'){ player.droneLv = (player.droneLv || 0) + 1; droneCd = 0; pushShock(player.x, player.y, 12, 130, 0.4, '#ffd166', 3); }
  else if(id === 'shield'){ player.shieldLv = (player.shieldLv || 0) + 1; player.shieldCd = 0; pushShock(player.x, player.y, 14, 130, 0.45, '#9b8cff', 3); }
  else if(id.indexOf('weapon:') === 0){
    const wn = id.slice(7);
    if(weapons.indexOf(wn) < 0) weapons.push(wn);
    pushShock(player.x, player.y, 16, 140, 0.45, WEAPON_INFO[wn].color, 3);
  }
  upgradeChoices.length = 0;
  mode = 'playing';
  setBgmMode(bossAlive() ? 'boss' : 'play');
  sfx('ui');
  if(xp >= nextXp){
    xp -= nextXp;
    level += 1;
    nextXp = 8 + level * 3;
    openLevelup();
  }
}
function updateGame(dt, rdt){
  sessionTime += dt;
  invulnerable = Math.max(0, invulnerable - dt);
  beamTime = Math.max(0, beamTime - dt);
  if(player.shieldCd > 0) player.shieldCd = Math.max(0, player.shieldCd - dt);
  shake = Math.max(0, shake - dt * 22);
  hurtFlash = Math.max(0, hurtFlash - dt);
  whiteFlash = Math.max(0, whiteFlash - dt * 3.2);
  comboFlash = Math.max(0, comboFlash - dt);
  muzzleT = Math.max(0, muzzleT - dt);
  if(combo > 0){ comboTimer -= dt; if(comboTimer <= 0){ combo = 0; comboTimer = 0; } }
  if(dashCd > 0) dashCd = Math.max(0, dashCd - dt);
  for(const wn of WEAPON_ORDER) cooldowns[wn] = Math.max(0, (cooldowns[wn] || 0) - dt);
  hpGhost += (player.hp - hpGhost) * Math.min(1, dt * 5);
  if(hpGhost < player.hp) hpGhost = player.hp;

  let boss = null;
  for(let i = 0; i < enemies.length; i++){ const e = enemies[i]; if(e.type === 'boss1' || e.type === 'boss2'){ boss = e; break; } }
  if(boss){
    if(bossGhost < boss.hp) bossGhost = boss.hp;
    else bossGhost = Math.max(boss.hp, bossGhost - Math.max(boss.maxHp * 0.3, 30) * dt);
  } else bossGhost = 0;

  let mx = 0, my = 0;
  if(keys['a'] || keys['arrowleft']) mx -= 1;
  if(keys['d'] || keys['arrowright']) mx += 1;
  if(keys['w'] || keys['arrowup']) my -= 1;
  if(keys['s'] || keys['arrowdown']) my += 1;
  if(touchMoveId !== -1){
    const sx = touchPosX - touchOriginX, sy = touchPosY - touchOriginY;
    const sl = Math.hypot(sx, sy);
    if(sl > 8){ const k = Math.min(sl, 54) / 54 / sl; mx += sx * k; my += sy * k; }
  }
  const ml = Math.hypot(mx, my);
  if(ml > 1){ mx /= ml; my /= ml; }
  if(mx || my){ const mlen = Math.hypot(mx, my) || 1; player.faceX = mx / mlen; player.faceY = my / mlen; }
  if(dashTime > 0){
    dashTime -= dt;
    player.x += dashDirX * 940 * dt; player.y += dashDirY * 940 * dt;
    dashGhostT -= dt;
    if(dashGhostT <= 0){
      dashGhostT = 0.028;
      afterimages.push({ x: player.x, y: player.y, color: player.color, life: 0.24, maxLife: 0.24, ax: player.faceX, ay: player.faceY });
    }
    if(player.dashWaveLv > 0){
      player.dashWaveTick -= dt;
      if(player.dashWaveTick <= 0){ player.dashWaveTick = 0.06; dashWavePulse(); }
    }
    if(dashTime <= 0){
      pushShock(player.x, player.y, 8, 46, 0.2, player.color, 2.5);
      if(player.dashLv > 0) dashBlast();
      if(player.dashWaveLv > 0) dashWavePulse();
    }
  } else {
    player.x += mx * player.speed * dt;
    player.y += my * player.speed * dt;
  }

  if(mouseDown || keys[' '] || touchAttacking) tryAttack();
  updateOwnedEffects(dt);
  updateDrones(dt);

  const wi = Math.min(10, Math.floor(sessionTime / 30) + 1);
  if(wi > waveIndex){ waveIndex = wi; onWaveStart(wi); }

  spawnClock -= dt;
  if(spawnClock <= 0){ spawnEnemy(); spawnClock = Math.max(0.35, 1.18 - sessionTime * 0.0018); }
  if(sessionTime >= 145 && !bossOneSpawned){ bossOneSpawned = true; spawnBoss(false); }
  if(sessionTime >= 265 && !bossTwoSpawned){ bossTwoSpawned = true; spawnBoss(true); }

  // 스폰 텔레그래프 링 → 0.6초 뒤 실제 출현
  for(let i = telegraphs.length - 1; i >= 0; i--){
    const tg = telegraphs[i];
    tg.t += dt;
    if(tg.t >= tg.dur){
      const e = tg.enemy;
      e.spawnT = 0.14; e.spawnMax = 0.14;
      enemies.push(e);
      if(tg.boss){
        bossGhost = e.hp;
        emitBurst(e.x, e.y, e.color, 24);
        pushShock(e.x, e.y, 30, 200, 0.65, e.color, 4.5);
        pushShock(e.x, e.y, 20, 120, 0.4, '#ffffff', 2.5);
        shake = Math.max(shake, 6);
      } else {
        emitBurst(tg.x, tg.y, tg.color, 5);
      }
      telegraphs.splice(i, 1);
    }
  }

  updateEnemies(dt);
  updateProjectiles(dt);
  updateEnemyShots(dt);
  updateMines(dt);
  updateOrbs(dt);
  if(mode !== 'playing') return;
  updateFx(dt);

  if(victoryDelay > 0){
    victoryDelay -= rdt;
    if(victoryDelay <= 0) endRun(true);
    return;
  }
  if(sessionTime >= RUN_LENGTH){ endRun(true); return; }
  if(player.hp <= 0) endRun(false);
}
/* ───────────────────────────── rendering ───────────────────────────── */
function drawBackground(w, h){
  ctx.fillStyle = BASE_BG; ctx.fillRect(0, 0, w, h);
  const px = player ? player.x : nowMs * 0.010, py = player ? player.y : nowMs * 0.007;
  const g = 64;
  const ox = fposmod(-px, g), oy = fposmod(-py, g);
  ctx.strokeStyle = GRID; ctx.lineWidth = 1;
  ctx.beginPath();
  const xMax = Math.floor(w / g) + 1, yMax = Math.floor(h / g) + 1;
  for(let x = -1; x <= xMax; x++){ const sx = Math.round(ox + x * g) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, h); }
  for(let y = -1; y <= yMax; y++){ const sy = Math.round(oy + y * g) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(w, sy); }
  ctx.stroke();
  const s2 = 128;
  const dx = fposmod(-px, s2), dy = fposmod(-py, s2);
  ctx.fillStyle = '#22314e';
  const xd = Math.floor(w / s2) + 1, yd = Math.floor(h / s2) + 1;
  for(let x = -1; x <= xd; x++){
    for(let y = -1; y <= yd; y++) ctx.fillRect(Math.round(dx + x * s2) - 1, Math.round(dy + y * s2) - 1, 3, 3);
  }
  if(!player || mode === 'menu'){
    const R = Math.min(w, h) * 0.36, cy = h * 0.46;
    ctx.strokeStyle = 'rgba(95,248,255,0.055)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(w / 2, cy, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,98,210,0.05)';
    ctx.beginPath(); ctx.arc(w / 2, cy, R * 0.72, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(95,248,255,0.10)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for(let n = 0; n < 3; n++){
      const a0 = nowMs / 4200 + n * TAU / 3;
      ctx.beginPath(); ctx.arc(w / 2, cy, R, a0, a0 + 0.42); ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }
  ctx.fillStyle = '#9fd4ff';
  for(let i = 0; i < dust.length; i++){
    const d = dust[i];
    ctx.globalAlpha = d.a * (0.65 + 0.35 * Math.sin(tSec * 1.3 + d.ph));
    ctx.beginPath(); ctx.arc(d.x * w, d.y * h, d.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ensureVignette();
  if(vignetteCv) ctx.drawImage(vignetteCv, 0, 0, w, h);
}
function drawFxBeams(ox, oy){
  for(let i = 0; i < fxBeams.length; i++){
    const b = fxBeams[i], k = clamp(b.life / b.maxLife, 0, 1);
    if(b.kind === 'rail'){
      const x1 = b.x1 + ox, y1 = b.y1 + oy, x2 = b.x2 + ox, y2 = b.y2 + oy;
      ctx.lineCap = 'round';
      ctx.globalAlpha = k * 0.28; ctx.strokeStyle = b.color; ctx.lineWidth = 24;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalAlpha = k * 0.9; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.globalAlpha = k; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
    } else if(b.kind === 'arc'){
      const pts = b.pts;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for(let pass = 0; pass < 2; pass++){
        ctx.globalAlpha = pass === 0 ? k * 0.32 : k;
        ctx.strokeStyle = pass === 0 ? b.color : '#dcffe9';
        ctx.lineWidth = pass === 0 ? 9 : 2.6;
        ctx.beginPath();
        for(let j = 0; j < pts.length; j++){
          const x = pts[j].x + ox, y = pts[j].y + oy;
          if(j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.lineJoin = 'miter'; ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
    }
  }
}
function drawChargeFx(e, x, y, r, col){
  const k = 1 - clamp(e.charge / (e.chargeMax || 0.4), 0, 1);
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.globalAlpha = 0.9;
  ctx.beginPath(); ctx.arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
  ctx.lineCap = 'butt';
  if(e.type === 'gunner'){
    ctx.globalAlpha = 0.18 + 0.28 * k; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + e.aimX * 90, y + e.aimY * 90); ctx.stroke();
  } else {
    drawGlow(x + e.aimX * r * 0.5, y + e.aimY * r * 0.5, r * (0.4 + 0.4 * k), col, 0.35 + 0.3 * k);
  }
  ctx.globalAlpha = 1;
}
function drawEnemy(e, ox, oy){
  const x = e.x + ox, y = e.y + oy, r = e.radius, col = e.color;
  const flash = e.hitFlash > 0;
  drawGlow(x, y, r * 2.6 + (e.type === 'boss2' ? 14 : 0), col, flash ? 0.5 : ((e.type === 'boss1' || e.type === 'boss2') ? 0.42 : 0.28));
  const bodyFill = '#0d1628';
  if(e.type === 'boss1' || e.type === 'boss2'){
    if(e.type === 'boss1'){
      ctx.strokeStyle = rgba(col, 0.7); ctx.lineWidth = 3; ctx.lineCap = 'round';
      for(let n = 0; n < 3; n++){
        const a0 = tSec * 1.1 + n * TAU / 3;
        ctx.beginPath(); ctx.arc(x, y, r + 9, a0, a0 + 1.05); ctx.stroke();
      }
      ctx.lineCap = 'butt';
      circle(x, y, r, bodyFill); ring(x, y, r, col, 3.5);
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath();
      for(let n = 0; n < 4; n++){
        const a = Math.PI / 4 + n * Math.PI / 2;
        ctx.moveTo(x + Math.cos(a) * (r + 2), y + Math.sin(a) * (r + 2));
        ctx.lineTo(x + Math.cos(a) * (r + 12), y + Math.sin(a) * (r + 12));
      }
      ctx.stroke(); ctx.lineCap = 'butt';
      ctx.save(); ctx.translate(x, y); ctx.rotate(tSec * 0.9);
      ctx.fillStyle = flash ? '#ffffff' : col; ctx.fillRect(-10, -10, 20, 20);
      ctx.fillStyle = '#f4ffff'; ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    } else {
      ctx.strokeStyle = rgba(col, 0.65); ctx.lineWidth = 3; ctx.lineCap = 'round';
      for(let n = 0; n < 4; n++){
        const a0 = tSec * 1.0 + n * TAU / 4;
        ctx.beginPath(); ctx.arc(x, y, r + 11, a0, a0 + 0.85); ctx.stroke();
      }
      ctx.lineCap = 'butt';
      if(e.phase2){
        ctx.globalAlpha = 0.35 + 0.2 * Math.sin(tSec * 9);
        ring(x, y, r + 20, col, 2.5);
        ctx.globalAlpha = 1;
      }
      circle(x, y, r, bodyFill); ring(x, y, r, col, 4);
      ctx.strokeStyle = rgba(col, 0.75); ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath();
      for(let n = 0; n < 6; n++){
        const a = -tSec * 1.5 + n * TAU / 6;
        ctx.moveTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
        ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
      }
      ctx.stroke(); ctx.lineCap = 'butt';
      ctx.save(); ctx.translate(x, y); ctx.rotate(-tSec * 0.7);
      ctx.fillStyle = flash ? '#ffffff' : col;
      ctx.beginPath();
      for(let n = 0; n < 6; n++){
        const a = n * TAU / 6;
        if(n === 0) ctx.moveTo(Math.cos(a) * 22, Math.sin(a) * 22);
        else ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff2f8'; ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
    if(e.charge > 0) drawChargeFx(e, x, y, r, col);
    return;
  }
  if(e.type === 'skitter'){
    circle(x, y, r, bodyFill); ring(x, y, r, col, 2.5);
    ctx.fillStyle = flash ? '#ffffff' : col;
    ctx.beginPath(); ctx.moveTo(x, y - 7); ctx.lineTo(x + 7, y); ctx.lineTo(x, y + 7); ctx.lineTo(x - 7, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3f6'; ctx.fillRect(x - 2, y - 2, 4, 4);
  } else if(e.type === 'gunner'){
    ctx.beginPath();
    for(let n = 0; n < 6; n++){
      const a = Math.PI / 6 + n * TAU / 6;
      const px2 = x + Math.cos(a) * r, py2 = y + Math.sin(a) * r;
      if(n === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
    }
    ctx.closePath(); ctx.fillStyle = bodyFill; ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.stroke();
    circle(x, y, r * 0.34, flash ? '#ffffff' : col);
    const dxx = e.charge > 0 ? e.aimX : (e.dirX || 1), dyy = e.charge > 0 ? e.aimY : (e.dirY || 0);
    ctx.strokeStyle = '#f3e8ff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + dxx * r * 0.4, y + dyy * r * 0.4);
    ctx.lineTo(x + dxx * (r + 6), y + dyy * (r + 6));
    ctx.stroke(); ctx.lineCap = 'butt';
  } else if(e.type === 'brute'){
    fillRR(x - r * 0.86, y - r * 0.86, r * 1.72, r * 1.72, 7, bodyFill);
    strokeRR(x - r * 0.86, y - r * 0.86, r * 1.72, r * 1.72, 7, col, 3);
    ctx.fillStyle = flash ? '#ffffff' : col; ctx.fillRect(x - r * 0.42, y - r * 0.42, r * 0.84, r * 0.84);
    ctx.fillStyle = '#fff3e2'; ctx.fillRect(x - 4, y - 4, 8, 8);
    ctx.strokeStyle = rgba(col, 0.8); ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - r - 4, y - r * 0.4); ctx.lineTo(x - r - 4, y - r - 4); ctx.lineTo(x - r * 0.4, y - r - 4);
    ctx.moveTo(x + r + 4, y - r * 0.4); ctx.lineTo(x + r + 4, y - r - 4); ctx.lineTo(x + r * 0.4, y - r - 4);
    ctx.moveTo(x - r - 4, y + r * 0.4); ctx.lineTo(x - r - 4, y + r + 4); ctx.lineTo(x - r * 0.4, y + r + 4);
    ctx.moveTo(x + r + 4, y + r * 0.4); ctx.lineTo(x + r + 4, y + r + 4); ctx.lineTo(x + r * 0.4, y + r + 4);
    ctx.stroke();
  } else if(e.type === 'dasher'){
    const dashing = e.dashT > 0;
    const ux = dashing ? e.dashX : (e.dirX || 1), uy = dashing ? e.dashY : (e.dirY || 0);
    const pxn = -uy, pyn = ux;
    const warn = !dashing && e.dash < 0.42 && e.spawnT <= 0;
    if(warn){
      ctx.globalAlpha = 0.20 + 0.22 * (0.5 + 0.5 * Math.sin(tSec * 26));
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
      ctx.beginPath(); ctx.moveTo(x + ux * r, y + uy * r); ctx.lineTo(x + ux * 135, y + uy * 135); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    if(dashing){
      drawGlow(x - ux * 16, y - uy * 16, 30, col, 0.4);
      ctx.globalAlpha = 0.5; ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - ux * 44, y - uy * 44); ctx.lineTo(x - ux * 12, y - uy * 12); ctx.stroke();
      ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.moveTo(x + ux * r * 1.45, y + uy * r * 1.45);
    ctx.lineTo(x - ux * r * 0.85 + pxn * r * 0.95, y - uy * r * 0.85 + pyn * r * 0.95);
    ctx.lineTo(x - ux * r * 0.30, y - uy * r * 0.30);
    ctx.lineTo(x - ux * r * 0.85 - pxn * r * 0.95, y - uy * r * 0.85 - pyn * r * 0.95);
    ctx.closePath();
    ctx.fillStyle = bodyFill; ctx.fill();
    ctx.strokeStyle = warn ? '#ffffff' : col; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = (flash || warn) ? '#ffffff' : col;
    ctx.beginPath();
    ctx.moveTo(x + ux * r * 0.7, y + uy * r * 0.7);
    ctx.lineTo(x - ux * r * 0.1 + pxn * 3.5, y - uy * r * 0.1 + pyn * 3.5);
    ctx.lineTo(x - ux * r * 0.1 - pxn * 3.5, y - uy * r * 0.1 - pyn * 3.5);
    ctx.closePath(); ctx.fill();
  }
  if(e.charge > 0) drawChargeFx(e, x, y, r, col);
  if(e.hp < e.maxHp){
    const bw = r * 2 + 4, bh = 4;
    fillRR(x - bw / 2, y - r - 12, bw, bh, 2, 'rgba(8,13,24,0.85)');
    fillRR(x - bw / 2, y - r - 12, Math.max(2, bw * clamp(e.hp / e.maxHp, 0, 1)), bh, 2, e.type === 'brute' ? '#ff9d55' : '#ff6b8a');
  }
}
function drawPlayerAt(px, py){
  const c = player.color;
  const ad = aimDir();
  if(weapons.indexOf('Orbit') >= 0){
    const oa = tSec * 2.4;
    ctx.strokeStyle = 'rgba(255,225,107,0.10)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px, py, 82, 0, TAU); ctx.stroke();
    for(let n = 0; n < 3; n++){
      const a = oa + n * TAU / 3;
      const bx = px + Math.cos(a) * 82, by = py + Math.sin(a) * 82;
      drawGlow(bx, by, 24, '#ffe16b', 0.5);
      const tx = -Math.sin(a), ty = Math.cos(a);
      ctx.strokeStyle = '#ffe16b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx - tx * 11, by - ty * 11); ctx.lineTo(bx + tx * 11, by + ty * 11); ctx.stroke();
      ctx.strokeStyle = '#fff8dc'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx - tx * 8, by - ty * 8); ctx.lineTo(bx + tx * 8, by + ty * 8); ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }
  drawGlow(px, py, 48, c, 0.42);
  if(player.droneLv > 0){
    ctx.strokeStyle = 'rgba(255,209,102,0.10)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(px, py, 62, 0, TAU); ctx.stroke();
  }
  if(player.shieldLv > 0){
    const rdy = player.shieldCd <= 0;
    if(rdy){
      const pk = 0.5 + 0.5 * Math.sin(tSec * 5);
      drawGlow(px, py, 46, '#9b8cff', 0.24 + 0.12 * pk);
      ring(px, py, 31, rgba('#9b8cff', 0.6 + 0.3 * pk), 2.4);
      ring(px, py, 35, rgba('#c9c0ff', 0.25), 1.2);
    } else {
      const smax = Math.max(6, 12 - (player.shieldLv - 1) * 2.5);
      const kk = 1 - clamp(player.shieldCd / smax, 0, 1);
      ctx.strokeStyle = 'rgba(155,140,255,0.45)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(px, py, 31, -Math.PI / 2, -Math.PI / 2 + TAU * kk); ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }
  if(player.droneLv > 0){
    const dn = Math.min(3, player.droneLv);
    for(let i = 0; i < dn; i++){
      const a = droneAngle + i * TAU / dn;
      const dxp = px + Math.cos(a) * 62, dyp = py + Math.sin(a) * 62;
      drawGlow(dxp, dyp, 22, '#ffd166', 0.5);
      ctx.save(); ctx.translate(dxp, dyp); ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      for(let q = 0; q < 6; q++){ const ang = q * TAU / 6; if(q === 0) ctx.moveTo(Math.cos(ang) * 9, Math.sin(ang) * 9); else ctx.lineTo(Math.cos(ang) * 9, Math.sin(ang) * 9); }
      ctx.closePath(); ctx.fillStyle = '#221a2e'; ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff3d0'; ctx.fillRect(-3, -3, 6, 6);
      ctx.restore();
    }
  }
  circle(px, py, 18, '#0c1729');
  ring(px, py, 18, c, 2.5);
  ctx.strokeStyle = rgba(c, 0.55); ctx.lineWidth = 2; ctx.lineCap = 'round';
  for(let n = 0; n < 2; n++){
    const a0 = tSec * 1.6 + n * Math.PI;
    ctx.beginPath(); ctx.arc(px, py, 23, a0, a0 + 0.8); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  const ax = ad[0], ay = ad[1], pxn = -ay, pyn = ax;
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.moveTo(px + ax * 15, py + ay * 15);
  ctx.lineTo(px - ax * 8 + pxn * 9, py - ay * 8 + pyn * 9);
  ctx.lineTo(px - ax * 3, py - ay * 3);
  ctx.lineTo(px - ax * 8 - pxn * 9, py - ay * 8 - pyn * 9);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4ffff';
  ctx.beginPath();
  ctx.moveTo(px + ax * 7, py + ay * 7);
  ctx.lineTo(px - ax * 3 + pxn * 4, py - ay * 3 + pyn * 4);
  ctx.lineTo(px - ax * 3 - pxn * 4, py - ay * 3 - pyn * 4);
  ctx.closePath(); ctx.fill();
  if(muzzleT > 0){
    const k = clamp(muzzleT / 0.07, 0, 1);
    drawGlow(px + ax * 28, py + ay * 28, 20 * k + 8, '#ffffff', 0.7 * k);
  }
  if(invulnerable > 0 && mode === 'playing'){
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(tSec * 20);
    ring(px, py, 27, c, 2);
    ctx.globalAlpha = 1;
  }
}
function drawBossPointers(w, h, ox, oy){
  for(let i = 0; i < enemies.length; i++){
    const e = enemies[i];
    if(e.type !== 'boss1' && e.type !== 'boss2') continue;
    const x = e.x + ox, y = e.y + oy, m = 26;
    if(x >= m && x <= w - m && y >= m && y <= h - m) continue;
    const ang = Math.atan2(y - h / 2, x - w / 2);
    const px = clamp(x, 30, w - 30), py = clamp(y, 30, h - 30);
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
    drawGlow(0, 0, 34, e.color, 0.4);
    ctx.fillStyle = e.color;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-9, -10); ctx.lineTo(-4, 0); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
function drawWorld(w, h){
  const jx = shake > 0 ? rnd(-shake, shake) : 0;
  const jy = shake > 0 ? rnd(-shake, shake) : 0;
  const ox = w / 2 + jx - player.x, oy = h / 2 + jy - player.y;

  // 스폰 텔레그래프 링 (출현 전 경고)
  for(let i = 0; i < telegraphs.length; i++){
    const tg = telegraphs[i];
    const x = tg.x + ox, y = tg.y + oy;
    const k = clamp(tg.t / tg.dur, 0, 1);
    const col = tg.color;
    const baseR = (tg.radius || 14) * (tg.boss ? 2.1 : 2.6);
    const R = baseR * (1.95 - 1.05 * k);
    drawGlow(x, y, baseR * 1.75, col, 0.10 + 0.16 * k);
    ctx.fillStyle = rgba(col, 0.07 + 0.12 * k);
    ctx.beginPath(); ctx.arc(x, y, baseR, 0, TAU); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]); ctx.lineDashOffset = -tSec * 46;
    ctx.globalAlpha = 0.42 + 0.32 * k;
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // 진행 아크
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = tg.boss ? 4 : 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y, baseR * 0.82, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
    // 내부 링 + 수축
    ctx.globalAlpha = 0.45 + 0.45 * k;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, baseR * 0.46 * (0.55 + 0.45 * k), 0, TAU); ctx.stroke();
    // 안쪽으로 모이는 셰브런 4개
    for(let q = 0; q < 4; q++){
      const a = q * Math.PI / 2 + Math.PI / 4 + tSec * 0.9;
      const cx2 = x + Math.cos(a) * R, cy2 = y + Math.sin(a) * R;
      ctx.save(); ctx.translate(cx2, cy2); ctx.rotate(a + Math.PI);
      ctx.fillStyle = col; ctx.globalAlpha = 0.55 + 0.4 * k;
      ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 0.5 + 0.45 * k;
    txt('!', x, y + baseR * 0.3, Math.max(14, Math.round(baseR * 0.95)), '#ffffff', 'center', F_TITLE);
    if(tg.boss){ ring(x, y, baseR * 0.82, rgba(col, 0.5), 1.5); }
    ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
  }
  for(let i = 0; i < enemies.length; i++){
    const e = enemies[i];
    if(e.spawnT <= 0) continue;
    const x = e.x + ox, y = e.y + oy;
    const k = clamp(1 - e.spawnT / (e.spawnMax || 0.45), 0, 1);
    const rr2 = e.radius * (2.6 - 1.5 * k);
    ctx.globalAlpha = 0.25 + 0.55 * k;
    ring(x, y, rr2, e.color, 2);
    ctx.globalAlpha = 0.5 + 0.4 * k;
    ctx.fillStyle = e.color;
    const d4 = e.radius * 0.5 * k;
    ctx.beginPath(); ctx.moveTo(x, y - d4); ctx.lineTo(x + d4, y); ctx.lineTo(x, y + d4); ctx.lineTo(x - d4, y); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  for(let i = 0; i < orbs.length; i++){
    const o = orbs[i], x = o.x + ox, y = o.y + oy;
    const bob = Math.sin(tSec * 4 + (o.ph || 0)) * 1.5;
    drawGlow(x, y + bob, 14, '#6affc8', 0.35);
    ctx.fillStyle = '#7dffd2';
    ctx.beginPath(); ctx.moveTo(x, y + bob - 5); ctx.lineTo(x + 4, y + bob); ctx.lineTo(x, y + bob + 5); ctx.lineTo(x - 4, y + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eafff6'; ctx.fillRect(x - 1.5, y + bob - 1.5, 3, 3);
  }
  for(let i = 0; i < mines.length; i++){
    const m = mines[i], x = m.x + ox, y = m.y + oy;
    const pulse = 0.5 + 0.5 * Math.sin(m.time * 8);
    ring(x, y, 94, 'rgba(255,147,92,0.10)', 1.5);
    drawGlow(x, y, 26 + pulse * 8, '#ff935c', 0.3 + pulse * 0.15);
    circle(x, y, 7, '#ff935c');
    circle(x, y, 3, '#fff0cf');
    ring(x, y, 11, rgba('#ff935c', 0.6), 1.5);
  }
  drawFxBeams(ox, oy);
  ctx.lineCap = 'round';
  for(let i = 0; i < shots.length; i++){
    const s = shots[i], x = s.x + ox, y = s.y + oy;
    const sp = Math.hypot(s.vx, s.vy) || 1;
    const tx = s.vx / sp, ty = s.vy / sp;
    const len = Math.min(24, 8 + s.radius * 2.4);
    drawGlow(x, y, s.radius * 3.2, s.color, 0.42);
    ctx.strokeStyle = s.color; ctx.lineWidth = s.radius * 1.5;
    ctx.beginPath(); ctx.moveTo(x - tx * len, y - ty * len); ctx.lineTo(x, y); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = s.radius * 0.55;
    ctx.beginPath(); ctx.moveTo(x - tx * len * 0.6, y - ty * len * 0.6); ctx.lineTo(x, y); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  for(let i = 0; i < enemies.length; i++){
    const e = enemies[i];
    if(e.spawnT > 0) continue;
    drawEnemy(e, ox, oy);
  }
  for(let i = 0; i < afterimages.length; i++){
    const a = afterimages[i], x = a.x + ox, y = a.y + oy, k = clamp(a.life / a.maxLife, 0, 1);
    ctx.globalAlpha = k * 0.55;
    ring(x, y, 17, a.color, 2.5);
    circle(x, y, 8 * k, a.color);
    ctx.globalAlpha = 1;
  }
  drawPlayerAt(player.x + ox, player.y + oy);
  if(touchMode && touchAttacking && mode === 'playing'){
    const t = findNearestEnemy();
    if(t){
      const x = t.x + ox, y = t.y + oy, rr2 = t.radius + 10 + Math.sin(tSec * 8) * 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.8;
      for(let q = 0; q < 4; q++){
        const a0 = q * Math.PI / 2 + 0.35;
        ctx.beginPath(); ctx.arc(x, y, rr2, a0, a0 + Math.PI / 2 - 0.7); ctx.stroke();
      }
    }
  }
  ctx.lineCap = 'round';
  for(let i = 0; i < enemyShots.length; i++){
    const s = enemyShots[i], x = s.x + ox, y = s.y + oy;
    const rr2 = 7 + Math.sin(tSec * 12 + i * 1.7) * 0.7;
    const sp = Math.hypot(s.vx, s.vy) || 1;
    const tx = s.vx / sp, ty = s.vy / sp;
    ctx.strokeStyle = rgba(s.color, 0.35); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - tx * 16, y - ty * 16); ctx.lineTo(x, y); ctx.stroke();
    drawGlow(x, y, 20, s.color, 0.5);
    circle(x, y, rr2, s.color);
    circle(x, y, 2.6, '#ffffff');
    ring(x, y, rr2 + 2.5, rgba(s.color, 0.45), 1.2);
  }
  for(let i = 0; i < particles.length; i++){
    const p = particles[i];
    const x = p.x + ox, y = p.y + oy;
    const k = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = k;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = p.size * (0.5 + 0.5 * k);
    ctx.beginPath(); ctx.moveTo(x - p.vx * 0.032, y - p.vy * 0.032); ctx.lineTo(x, y); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
  for(let i = 0; i < shockwaves.length; i++){
    const s = shockwaves[i];
    const k = clamp(s.life / s.maxLife, 0, 1);
    const rr2 = s.r0 + (s.r1 - s.r0) * (1 - k * k);
    const x = s.x + ox, y = s.y + oy;
    ctx.strokeStyle = s.color;
    ctx.globalAlpha = k * 0.26; ctx.lineWidth = s.lw * 2.4;
    ctx.beginPath(); ctx.arc(x, y, rr2, 0, TAU); ctx.stroke();
    ctx.globalAlpha = k * 0.92; ctx.lineWidth = s.lw;
    ctx.beginPath(); ctx.arc(x, y, rr2, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for(let i = 0; i < floaters.length; i++){
    const f = floaters[i];
    const k = clamp(f.life / f.maxLife, 0, 1);
    const al = k > 0.7 ? 1 : k / 0.7;
    const age = f.maxLife - f.life;
    const sc = age < 0.1 ? 1.25 - 0.25 * (age / 0.1) : 1;
    ctx.globalAlpha = al;
    ctx.save();
    ctx.translate(f.x + ox, f.y + oy);
    ctx.scale(sc, sc);
    ctx.font = f.size + 'px ' + f.font;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(4,8,18,0.78)';
    ctx.fillText(f.text, 0, 1.5);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  drawBossPointers(w, h, ox, oy);
}
function drawTouchControls(){
  const Hh = L.hud;
  if(!Hh || !Hh.fire || !Hh.dash || !Hh.stickRest) return;
  if(touchMoveId !== -1){
    const bx = touchOriginX, by = touchOriginY;
    circle(bx, by, 58, 'rgba(123,238,245,0.07)');
    ring(bx, by, 58, 'rgba(123,238,245,0.38)', 2);
    const sx = touchPosX - bx, sy = touchPosY - by;
    const sl = Math.hypot(sx, sy);
    const lim = sl > 46 ? 46 / sl : 1;
    const kx = bx + sx * lim, ky = by + sy * lim;
    drawGlow(kx, ky, 38, '#7beef5', 0.25);
    circle(kx, ky, 21, 'rgba(114,236,245,0.42)');
    ring(kx, ky, 21, 'rgba(170,248,255,0.85)', 2);
  } else {
    const s = Hh.stickRest;
    circle(s.x, s.y, s.r, 'rgba(123,238,245,0.045)');
    ring(s.x, s.y, s.r, 'rgba(123,238,245,0.22)', 1.5);
    circle(s.x, s.y, 16, 'rgba(114,236,245,0.10)');
    txt('MOVE', s.x, s.y + s.r - 11, 8.5, 'rgba(150,220,235,0.50)', 'center', F_PIX);
  }
  const f = Hh.fire, held = touchAttacking && fireBtnPointer !== null;
  const fp = uiFlash.fire > nowMs;
  drawGlow(f.x, f.y, f.r * 2.1, '#ff5f9a', held || fp ? 0.30 : 0.14);
  circle(f.x, f.y, f.r, held ? 'rgba(255,95,154,0.30)' : 'rgba(255,95,154,0.12)');
  ring(f.x, f.y, f.r - 1.5, held || fp ? 'rgba(255,190,214,0.95)' : 'rgba(255,120,170,0.65)', held ? 3.5 : 2.5);
  ring(f.x, f.y, f.r - 9, 'rgba(255,120,170,0.30)', 1.5);
  txt('FIRE', f.x, f.y + 5, Math.round(f.r * 0.34), held ? '#ffffff' : '#ffd6e5', 'center', F_PIX);
  const d = Hh.dash;
  const ready = dashCd <= 0;
  drawGlow(d.x, d.y, d.r * 2.2, '#5fd8ff', ready ? 0.22 : 0.06);
  circle(d.x, d.y, d.r, ready ? 'rgba(95,216,255,0.13)' : 'rgba(95,216,255,0.05)');
  ring(d.x, d.y, d.r - 1.5, ready ? 'rgba(140,235,255,0.85)' : 'rgba(120,160,200,0.40)', ready ? 2.5 : 1.75);
  if(ready){
    txt('DASH', d.x, d.y + 4, 9.5, '#d9f7ff', 'center', F_PIX);
  } else {
    const k = 1 - clamp(dashCd / dashCdMax, 0, 1);
    ctx.strokeStyle = 'rgba(140,235,255,0.85)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r - 6, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
    ctx.lineCap = 'butt';
    txt(dashCd.toFixed(1), d.x, d.y + 4, 11, '#a9c6dd', 'center', F_PIX);
  }
}
function drawHud(w, h){
  const Hh = L.hud, cx = w / 2;
  fillRR(Hh.panel.x, Hh.panel.y, Hh.panel.w, Hh.panel.h, 12, 'rgba(9,16,31,0.86)');
  strokeRR(Hh.panel.x + 0.75, Hh.panel.y + 0.75, Hh.panel.w - 1.5, Hh.panel.h - 1.5, 12, 'rgba(120,165,230,0.22)', 1.5);
  txtFit('LV ' + level + '  ' + CHARACTERS[selectedCharacter].name, Hh.lvX, Hh.lvY, Hh.lvSize, '#eef6ff', 'left', F_PIX, Hh.panel.w - 24);
  txtFit('SCORE ' + score + '  ·  K.O. ' + kills, Hh.scX, Hh.scY, Hh.scSize, '#9db0cc', 'left', F_PIX, Hh.panel.w - 24);
  const bp = Hh.hpBar;
  const ratio = clamp(player.hp / player.maxHp, 0, 1);
  const gratio = clamp(hpGhost / player.maxHp, 0, 1);
  fillRR(bp.x, bp.y, bp.w, bp.h, bp.h / 2, '#1b2840');
  if(gratio > 0.005) fillRR(bp.x, bp.y, Math.max(0.001, bp.w * gratio), bp.h, bp.h / 2, 'rgba(255,214,224,0.55)');
  if(ratio > 0.002) fillRR(bp.x, bp.y, Math.max(0.001, bp.w * ratio), bp.h, bp.h / 2, ratio < 0.3 ? '#ff5f5f' : '#ff5f86');
  txt('HP', Hh.hpX, Hh.hpY, Hh.hpSize, '#8fa3c0', 'left', F_PIX);
  txt(Math.max(0, Math.ceil(player.hp)) + ' / ' + Math.trunc(player.maxHp), Hh.hpNumX, Hh.hpY, Hh.hpSize, '#e7eefa', 'right', F_PIX);

  const remain = Math.max(0, RUN_LENGTH - sessionTime);
  drawGlow(cx, Hh.timerY - Hh.timerSize * 0.35, Hh.timerSize * 1.7, '#5ff8ff', 0.10);
  txt(fmtTime(remain), cx, Hh.timerY, Hh.timerSize, remain <= 30 ? '#ffd166' : '#f2f9ff', 'center', F_PIX);
  const xb = Hh.xpBar;
  fillRR(xb.x, xb.y, xb.w, xb.h, xb.h / 2, '#1a2740');
  const xr = clamp(xp / nextXp, 0, 1);
  if(xr > 0.002) fillRR(xb.x, xb.y, Math.max(0.001, xb.w * xr), xb.h, xb.h / 2, '#5fe9d2');
  txt('XP ' + xp + ' / ' + nextXp, cx, Hh.xpTextY, Hh.xpTextSize, '#8ea1bc', 'center', F_PIX);

  let boss = null;
  for(let i = 0; i < enemies.length; i++){ const e = enemies[i]; if(e.type === 'boss1' || e.type === 'boss2'){ boss = e; break; } }
  if(boss && boss.spawnT <= 0){
    const bw = Hh.bossBarW, bx = cx - bw / 2, bh = Hh.bossBarH;
    const ph2 = !!boss.phase2;
    const pulse = 0.5 + 0.5 * Math.sin(tSec * 8.5);
    const tagW = 64;
    txtFit(boss.name, cx - tagW * 0.3, Hh.bossNameY, Hh.bossNameSize, boss.color, 'center', F_PIX, w - tagW - 54);
    txtFit(ph2 ? 'PHASE 2' : 'PHASE 1', bx + bw, Hh.bossNameY, Math.max(8, Hh.bossNameSize - 3), ph2 ? '#ffe3a8' : '#8ba3c2', 'right', F_PIX, tagW + 20);
    // 바깥 캡슐 + 페이즈2 펄스 테두리
    fillRR(bx - 3, Hh.bossBarY - 3, bw + 6, bh + 6, (bh + 6) / 2, 'rgba(6,10,20,0.88)');
    strokeRR(bx - 2, Hh.bossBarY - 2, bw + 4, bh + 4, (bh + 4) / 2, rgba(boss.color, ph2 ? 0.55 + 0.4 * pulse : 0.5), ph2 ? 2 : 1.4);
    fillRR(bx, Hh.bossBarY, bw, bh, bh / 2, '#271f33');
    const g = clamp(bossGhost / boss.maxHp, 0, 1), r2 = clamp(boss.hp / boss.maxHp, 0, 1);
    if(g > 0.005) fillRR(bx, Hh.bossBarY, Math.max(0.001, bw * g), bh, bh / 2, 'rgba(255,240,245,0.5)');
    if(r2 > 0.002) fillRR(bx, Hh.bossBarY, Math.max(0.001, bw * r2), bh, bh / 2, boss.color);
    if(r2 > 0.02){
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(bx + 3, Hh.bossBarY + 1.5, Math.max(0.001, bw * r2 - 6), Math.max(1.5, bh * 0.24));
    }
    // 25% 구간 눈금
    ctx.fillStyle = 'rgba(6,10,20,0.55)';
    for(let q = 1; q < 4; q++) ctx.fillRect(bx + bw * q / 4 - 0.5, Hh.bossBarY + 1, 1, bh - 2);
    // 50% 페이즈 마커 다이아몬드
    const mx = bx + bw * 0.5, my = Hh.bossBarY + bh / 2;
    const mk = ph2 ? 1 : 0.65 + 0.35 * pulse;
    drawGlow(mx, my, 13, ph2 ? '#ffffff' : '#ffe07a', 0.45 * mk);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = ph2 ? '#ffffff' : '#ffe07a';
    ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
    ctx.strokeStyle = 'rgba(8,12,22,0.9)'; ctx.lineWidth = 1.2; ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
    ctx.restore();
    txt('PHASE 2', mx, Hh.bossBarY + bh + 13, 8, ph2 ? '#ffe3a8' : 'rgba(255,224,122,0.7)', 'center', F_PIX);
  }

  if(combo >= 2){
    const c = Hh.combo, fl = comboFlash > 0;
    fillRR(c.x, c.y, c.w, c.h, 10, fl ? 'rgba(58,46,16,0.92)' : 'rgba(13,21,38,0.86)');
    strokeRR(c.x + 0.75, c.y + 0.75, c.w - 1.5, c.h - 1.5, 10, fl ? '#ffe9a8' : 'rgba(255,224,122,0.42)', fl ? 2 : 1.25);
    txt('COMBO ' + combo, c.x + 10, c.y + 14, 9, '#d9c283', 'left', F_PIX);
    txtFit('×' + comboMult().toFixed(1), c.x + c.w - 10, c.y + (fl ? 31 : 30), 16, '#ffe07a', 'right', F_PIX, c.w - 16);
    const tw = (c.w - 20) * clamp(comboTimer / COMBO_WINDOW, 0, 1);
    fillRR(c.x + 10, c.y + c.h - 6.5, Math.max(0.001, tw), 2.5, 1.2, '#ffe07a');
  }

  drawIconBtn(Hh.mute, 'mute', function(x, y){ drawMuteIcon(x, y, 17, muted); });
  drawIconBtn(Hh.full, 'full', function(x, y){ drawFsIcon(x, y, 15, '#dbe6f5'); });
  drawIconBtn(Hh.pause, 'pause', function(x, y){ drawPauseIcon(x, y, 15); });

  const cm = player.coolMul || 1;
  for(let i = 0; i < 6; i++){
    const r = Hh.slots[i];
    const owned = i < weapons.length;
    if(owned){
      const wn = weapons[i], info = WEAPON_INFO[wn], col = info.color;
      const active = i === activeWeapon;
      const cdm = info.cool * cm;
      const frac = clamp((cooldowns[wn] || 0) / cdm, 0, 1);
      const pressed = uiFlash['slot' + i] > nowMs;
      if(active) drawGlow(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.85, col, 0.26);
      fillRR(r.x, r.y, r.w, r.h, 10, active ? '#15263f' : (pressed ? '#14243c' : 'rgba(12,20,36,0.90)'));
      strokeRR(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5, 10, active ? col : rgba(col, 0.42), active ? 2.25 : 1.25);
      txtFit(info.label, r.x + r.w / 2, r.y + r.h * 0.48, Hh.slotLabelSize, active ? '#ffffff' : col, 'center', F_UI, r.w - 8);
      txt(String(i + 1), r.x + 7, r.y + Hh.slotKeyPad, Hh.slotIdxSize, active ? '#dfeaff' : '#7d90ad', 'left', F_PIX);
      if(frac > 0.01){
        const bw2 = (r.w - 14) * (1 - frac);
        if(bw2 > 0.5) fillRR(r.x + 7, r.y + r.h - 7.5, bw2, 2.5, 1.2, col);
      } else {
        fillRR(r.x + 7, r.y + r.h - 7.5, r.w - 14, 2.5, 1.2, rgba(col, 0.78));
      }
    } else {
      fillRR(r.x, r.y, r.w, r.h, 10, 'rgba(10,17,30,0.62)');
      strokeRR(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5, 10, 'rgba(70,85,112,0.5)', 1.25);
      txt(String(i + 1), r.x + 7, r.y + Hh.slotKeyPad, Hh.slotIdxSize, '#4f5f7a', 'left', F_PIX);
    }
  }
  if(Hh.hint) txtFit('CLICK / SPACE FIRE · SHIFT DASH · ESC PAUSE', Hh.hintX, Hh.hintY, Hh.hintSize, '#6d7f9c', 'right', F_PIX, Math.min(300, w - 40));
}
function drawBanner(w, h){
  if(!banner) return;
  const b = banner, cx = w / 2;
  const al = Math.min(1, b.t / 0.16) * Math.min(1, (b.dur - b.t) / 0.3);
  if(al <= 0) return;
  const cine = b.kind === 'boss' || b.kind === 'phase';
  if(cine){
    const cy = L.compact ? h * 0.42 : (L.portrait ? h * 0.30 : h * 0.33);
    const big = b.kind === 'boss';
    const s1 = clamp(Math.min(w, h) * (big ? 0.086 : 0.07), 22, 46);
    const s2 = clamp(Math.min(w, h) * 0.026, 9.5, 13.5);
    const padTop = 15, padBot = 14;
    const bandH = s1 * 1.0 + s2 * 1.9 + padTop + padBot;
    const y0 = cy - s1 * 0.80 - padTop;
    const cyT = cy + 2;
    const intro = Math.min(1, b.t / 0.2);
    const slide = (1 - intro) * (big ? -w * 0.25 : w * 0.25);
    const jitter = b.t < 0.24 ? rnd(-3, 3) : 0;
    ctx.save();
    ctx.globalAlpha = al;
    ctx.translate(slide + jitter, 0);
    // 배경 밴드
    const g = ctx.createLinearGradient(0, y0, w, y0 + bandH);
    g.addColorStop(0, 'rgba(4,8,18,0.30)');
    g.addColorStop(0.5, 'rgba(4,8,18,0.88)');
    g.addColorStop(1, 'rgba(4,8,18,0.30)');
    ctx.fillStyle = g; ctx.fillRect(-w * 0.3, y0, w * 1.6, bandH);
    // 상·하단 경광 줄무늬
    const sh = 5;
    ctx.save();
    ctx.beginPath(); ctx.rect(-w * 0.3, y0, w * 1.6, sh); ctx.rect(-w * 0.3, y0 + bandH - sh, w * 1.6, sh); ctx.clip();
    const off = (nowMs / 26) % 22;
    ctx.fillStyle = rgba(b.color, 0.78);
    for(let xx = -w * 0.3 - 44; xx < w * 1.3 + 44; xx += 22){
      const x0 = xx + off;
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x0 + 11, y0); ctx.lineTo(x0 + 11 - sh, y0 + sh); ctx.lineTo(x0 - sh, y0 + sh); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x0, y0 + bandH - sh); ctx.lineTo(x0 + 11, y0 + bandH - sh); ctx.lineTo(x0 + 11 - sh, y0 + bandH); ctx.lineTo(x0 - sh, y0 + bandH); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // 밴드 라인 + 글로우
    ctx.fillStyle = rgba(b.color, 0.65);
    ctx.fillRect(-w * 0.3, y0 + sh, w * 1.6, 1.5);
    ctx.fillRect(-w * 0.3, y0 + bandH - sh - 1.5, w * 1.6, 1.5);
    drawGlow(cx, cy - s1 * 0.32, s1 * 4.4, b.color, big ? 0.30 : 0.24);
    // 모서리 브래킷
    const bx0 = Math.max(10, cx - Math.min(w * 0.46, 360)), bx1 = Math.min(w - 10, cx + Math.min(w * 0.46, 360));
    ctx.strokeStyle = rgba(b.color, 0.85); ctx.lineWidth = 2.5; ctx.lineCap = 'square';
    const bk = Math.min(18, bandH * 0.16);
    ctx.beginPath();
    ctx.moveTo(bx0, y0 + sh + 8 + bk); ctx.lineTo(bx0, y0 + sh + 8); ctx.lineTo(bx0 + bk, y0 + sh + 8);
    ctx.moveTo(bx1, y0 + sh + 8 + bk); ctx.lineTo(bx1, y0 + sh + 8); ctx.lineTo(bx1 - bk, y0 + sh + 8);
    ctx.moveTo(bx0, y0 + bandH - sh - 8 - bk); ctx.lineTo(bx0, y0 + bandH - sh - 8); ctx.lineTo(bx0 + bk, y0 + bandH - sh - 8);
    ctx.moveTo(bx1, y0 + bandH - sh - 8 - bk); ctx.lineTo(bx1, y0 + bandH - sh - 8); ctx.lineTo(bx1 - bk, y0 + bandH - sh - 8);
    ctx.stroke(); ctx.lineCap = 'butt';
    // 경고 아이콘 (삼각형 !) — 타이틀 왼쪽에 배치
    ctx.font = s1 + 'px ' + F_TITLE;
    const tw = Math.min(w - 44, ctx.measureText(b.l1).width);
    const ts = big ? Math.min(11, s1 * 0.24) : Math.min(9.5, s1 * 0.24);
    const triX = Math.max(bx0 + 16, cx - tw / 2 - 12 - ts * 1.1);
    const triY = cyT - s1 * 0.30;
    ctx.save(); ctx.translate(triX, triY);
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.moveTo(0, -ts); ctx.lineTo(ts * 1.1, ts * 0.85); ctx.lineTo(-ts * 1.1, ts * 0.85); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#06101e'; ctx.fillRect(-1.3 * ts / 10, -ts * 0.42, 2.6 * ts / 10, ts * 0.72); ctx.fillRect(-1.3 * ts / 10, ts * 0.44, 2.6 * ts / 10, 2.4 * ts / 10);
    ctx.restore();
    // 메인 타이틀
    txtFit(b.l1, cx, cyT, s1, b.color, 'center', F_TITLE, w - 44);
    if(big) txtFit(b.l1, cx, cyT, s1, 'rgba(255,255,255,0.35)', 'center', F_TITLE, w - 44);
    // 섞인 서브 텍스트 (자간 효과)
    if(b.l2) txtFit(b.l2.split('').join(' '), cx, cyT + s2 + 12, s2, '#e8f0fb', 'center', F_PIX, w - 34);
    ctx.restore();
    ctx.globalAlpha = 1;
    return;
  }
  const cy = L.portrait ? h * 0.27 : (L.compact ? h * 0.33 : h * 0.25);
  const s1 = clamp(Math.min(w, h) * 0.062, 22, 38);
  const s2 = clamp(Math.min(w, h) * 0.026, 9.5, 13);
  ctx.globalAlpha = al;
  ctx.fillStyle = 'rgba(4,8,18,0.62)';
  ctx.fillRect(0, cy - s1 * 0.95, w, s1 * 1.2 + s2 * 1.8 + 14);
  ctx.fillStyle = rgba(b.color, 0.55);
  ctx.fillRect(0, cy - s1 * 0.95, w, 1.5);
  ctx.fillRect(0, cy + s2 * 0.95 + 10, w, 1.5);
  drawGlow(cx, cy - s1 * 0.35, s1 * 3.2, b.color, 0.22);
  txtFit(b.l1, cx, cy, s1, b.color, 'center', F_TITLE, w - 30);
  if(b.l2) txtFit(b.l2, cx, cy + s2 + 12, s2, '#e3ecf9', 'center', F_PIX, w - 30);
  ctx.globalAlpha = 1;
}
function drawOverlays(w, h){
  if(!vignetteRed || !player) return;
  const hpRatio = clamp(player.hp / player.maxHp, 0, 1);
  let redA = 0;
  if(hurtFlash > 0) redA = Math.max(redA, clamp(hurtFlash / 0.5, 0, 1) * 0.6);
  if(hpRatio < 0.3 && mode === 'playing'){
    const beat = 0.5 + 0.5 * Math.sin(tSec * 7.2);
    const pulse = Math.pow(beat, 3);
    redA = Math.max(redA, (0.22 + 0.16 * pulse + 0.14 * (1 - hpRatio / 0.3)) );
    ctx.strokeStyle = 'rgba(255,64,102,' + (0.16 + 0.34 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 4 + 5 * pulse;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }
  if(redA > 0.01){ ctx.globalAlpha = clamp(redA, 0, 1); ctx.drawImage(vignetteRed, 0, 0, w, h); ctx.globalAlpha = 1; }
  // 피격 방향성 레드 아크 (피해 원점 방향)
  if(hurtArcs.length){
    const cx = w / 2, cy = h / 2;
    const baseR = Math.min(w, h) * 0.34;
    for(let i = 0; i < hurtArcs.length; i++){
      const a = hurtArcs[i];
      const k = clamp(1 - a.t / a.dur, 0, 1);
      const al = k * k;
      const R = baseR + (1 - k) * 26;
      const span = 0.5 - 0.1 * (1 - k);
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,54,96,' + (0.20 * al).toFixed(3) + ')'; ctx.lineWidth = 30;
      ctx.beginPath(); ctx.arc(cx, cy, R, a.ang - span, a.ang + span); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,84,120,' + (0.62 * al).toFixed(3) + ')'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(cx, cy, R, a.ang - span * 0.92, a.ang + span * 0.92); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,224,232,' + (0.85 * al).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, R, a.ang - span * 0.6, a.ang + span * 0.6); ctx.stroke();
      // 중심 화살촉
      const tx = cx + Math.cos(a.ang) * (R - 18), ty = cy + Math.sin(a.ang) * (R - 18);
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(a.ang + Math.PI);
      ctx.fillStyle = 'rgba(255,235,240,' + (0.9 * al).toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-2, 0); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.lineCap = 'butt';
    }
  }
  if(whiteFlash > 0.01){ ctx.globalAlpha = clamp(whiteFlash, 0, 1) * 0.45; ctx.fillStyle = '#eaf7ff'; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }
}
function charStats(c){
  const hp = (c.hp - 70) / (150 - 70);
  const spd = (c.speed - 190) / (300 - 190);
  const atk = typeof c.atk === 'number' ? c.atk : 0.7;
  return [clamp(hp, 0.12, 1), clamp(spd, 0.12, 1), clamp(atk, 0.12, 1)];
}
function drawCharEmblem(cx, cy, rad, idx, color, alpha){
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  drawGlow(cx, cy, rad * 1.9, color, 0.48);
  circle(cx, cy, rad, 'rgba(9,16,30,0.75)');
  ring(cx, cy, rad, color, 2);
  ctx.strokeStyle = rgba(color, 0.55); ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, rad + 5, -0.55, 0.45); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, rad + 5, Math.PI - 0.55, Math.PI + 0.45); ctx.stroke();
  ctx.lineCap = 'butt';
  const r = rad * 0.58;
  if(idx === 0){
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.72, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.72, cy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4ffff';
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.42); ctx.lineTo(cx + r * 0.3, cy); ctx.lineTo(cx, cy + r * 0.42); ctx.lineTo(cx - r * 0.3, cy); ctx.closePath(); ctx.fill();
  } else if(idx === 1){
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.95); ctx.lineTo(cx + r * 0.9, cy + r * 0.65); ctx.lineTo(cx - r * 0.9, cy + r * 0.65); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff2fb';
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.38); ctx.lineTo(cx + r * 0.38, cy + r * 0.32); ctx.lineTo(cx - r * 0.38, cy + r * 0.32); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    for(let n = 0; n < 6; n++){ const a = Math.PI / 6 + n * TAU / 6; const px2 = cx + Math.cos(a) * r, py2 = cy + Math.sin(a) * r; if(n === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff8e8'; ctx.fillRect(cx - r * 0.32, cy - r * 0.32, r * 0.64, r * 0.64);
  }
  ctx.globalAlpha = 1;
}
function drawStatBars(x, y, w, st, color, horizontal, u){
  const labels = ['체력', '이동', '공격력'];
  if(horizontal){
    const gap = 8, cw = (w - gap * 2) / 3;
    for(let i = 0; i < 3; i++){
      const bx = x + i * (cw + gap);
      txt(labels[i], bx, y + 1, 8.5, '#7f91ad', 'left', F_UI);
      fillRR(bx, y + 6, cw, 4, 2, '#1c2942');
      fillRR(bx, y + 6, Math.max(3, cw * st[i]), 4, 2, color);
    }
  } else {
    u = u || 1;
    for(let i = 0; i < 3; i++){
      const by = y + i * 15 * u;
      txt(labels[i], x, by + 8 * u, Math.max(8.5, 9.5 * u), '#8ea3c2', 'left', F_UI);
      fillRR(x + 32 * u, by + 1.5 * u, w - 32 * u, 4.5 * u, 2.2 * u, '#1c2942');
      fillRR(x + 32 * u, by + 1.5 * u, Math.max(4, (w - 32 * u) * st[i]), 4.5 * u, 2.2 * u, color);
    }
  }
}
function drawCharCard(r, idx, portrait){
  const c = CHARACTERS[idx], sel = idx === selectedCharacter;
  const pressed = uiFlash['card' + idx] > nowMs;
  if(sel) drawGlow(r.x + (portrait ? 54 : r.w / 2), r.y + (portrait ? r.h / 2 : r.h * 0.22), portrait ? 72 : 92, c.color, 0.16);
  fillRR(r.x, r.y, r.w, r.h, 14, sel ? '#121e36' : (pressed ? '#101a2f' : 'rgba(11,18,33,0.86)'));
  strokeRR(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5, 14, sel ? c.color : (pressed ? rgba(c.color, 0.7) : 'rgba(100,128,178,0.32)'), sel ? 2.5 : 1.25);
  const st = charStats(c);
  const wcol = WEAPON_INFO[c.weapon].color;
  const best = charBest[idx] || 0;
  const bestTxt = best > 0 ? '최고 생존 ' + fmtTime(best) : '최고 생존 --:--';
  const unlocked = charUnlocked[idx];
  if(portrait){
    const ix = r.x + 52, iy = r.y + r.h / 2;
    drawCharEmblem(ix, iy, 25, idx, c.color, sel ? 1 : 0.82);
    const tx = r.x + 92, mw = r.w - 106;
    txtFit(c.name, tx, r.y + 26, 20, c.color, 'left', F_TITLE, mw - 88);
    ctx.font = '20px ' + F_TITLE;
    const nw = Math.min(mw - 88, ctx.measureText(c.name).width);
    txtFit(c.title, tx + nw + 7, r.y + 25, 12, '#aebfd8', 'left', F_UI, mw - nw - 80);
    txtFit(WEAPON_INFO[c.weapon].label, r.x + r.w - 13, r.y + 23, 10.5, wcol, 'right', F_UI);
    txtFit('특성 · ' + c.trait, tx, r.y + 45, 11.5, '#a9c8f0', 'left', F_UI, mw);
    drawStatBars(tx, r.y + 52, mw, st, c.color, true);
    const ubw = 42, ubh = 18, ubx = r.x + r.w - 13 - ubw, uby = r.y + r.h - 12 - ubh;
    fillRR(ubx, uby, ubw, ubh, 9, unlocked ? 'rgba(95,240,192,0.16)' : 'rgba(120,140,170,0.14)');
    strokeRR(ubx + 0.5, uby + 0.5, ubw - 1, ubh - 1, 9, unlocked ? '#5ff0c0' : 'rgba(140,160,190,0.5)', 1);
    txt(unlocked ? '해금' : '미해금', ubx + ubw / 2, uby + 12.5, 9.5, unlocked ? '#9bffe0' : '#8ea0ba', 'center', F_UI);
    txtFit(bestTxt, tx, r.y + r.h - 16, 10.5, best > 0 ? '#d7e7fa' : '#647996', 'left', F_PIX, mw - ubw - 8);
  } else {
    const u = r.h / 204;
    const cx2 = r.x + r.w / 2;
    const ubw = 36, ubh = 16, ubx = r.x + r.w - 8 - ubw, uby = r.y + 8;
    fillRR(ubx, uby, ubw, ubh, 8, unlocked ? 'rgba(95,240,192,0.16)' : 'rgba(120,140,170,0.14)');
    strokeRR(ubx + 0.5, uby + 0.5, ubw - 1, ubh - 1, 8, unlocked ? '#5ff0c0' : 'rgba(140,160,190,0.5)', 1);
    txt(unlocked ? '해금' : '미해금', ubx + ubw / 2, uby + 11.3, 8.5, unlocked ? '#9bffe0' : '#8ea0ba', 'center', F_UI);
    txtFit(WEAPON_INFO[c.weapon].label, r.x + 10, r.y + 20, 10, wcol, 'left', F_UI, 60);
    drawCharEmblem(cx2, r.y + 40 * u, 22 * u, idx, c.color, sel ? 1 : 0.82);
    txtFit(c.name, cx2, r.y + 84 * u, 21 * u, c.color, 'center', F_TITLE, r.w - 16);
    txtFit(c.title, cx2, r.y + 102 * u, 12.5 * u, '#cfdcf0', 'center', F_UI, r.w - 16);
    txtFit('특성 · ' + c.trait, cx2, r.y + 120 * u, 10.2 * u, '#a9c8f0', 'center', F_UI, r.w - 14);
    drawStatBars(r.x + 20, r.y + 128 * u, r.w - 40, st, c.color, false, u * 0.86);
    txtFit(bestTxt, cx2, r.y + 194 * u, 10 * u, best > 0 ? '#d7e7fa' : '#647996', 'center', F_PIX, r.w - 16);
  }
}
function drawTitle(cx, baseY, size){
  ctx.font = '400 ' + size + 'px ' + F_TITLE;
  const w1 = ctx.measureText('NEON').width;
  const w2 = ctx.measureText(' ARENA').width;
  const total = w1 + w2;
  const sx = cx - total / 2;
  drawGlow(cx, baseY - size * 0.36, total * 0.62, '#4fe8ff', 0.30);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.font = '400 ' + size + 'px ' + F_TITLE;
  ctx.fillStyle = '#7cf9ff'; ctx.fillText('NEON', sx, baseY);
  ctx.fillStyle = '#f3f7ff'; ctx.fillText(' ARENA', sx + w1, baseY);
  ctx.fillStyle = 'rgba(95,248,255,0.35)';
  ctx.fillRect(cx - total * 0.28, baseY + size * 0.16, total * 0.56, 2);
}
function drawMenu(w, h){
  const m = L.menu, cx = w / 2;
  drawIconBtn(L.menuFs, 'menuFs', function(x, y){ drawFsIcon(x, y, 15, '#dbe6f5'); });
  drawIconBtn(L.menuMute, 'menuMute', function(x, y){ drawMuteIcon(x, y, 17, muted); });
  txtFit('BEST ' + record, m.bestX, m.bestY, m.bestSize, '#aebed8', 'right', F_PIX, w * 0.5);
  drawTitle(cx, m.titleY, m.titleSize);
  txtFit('SURVIVE THE VOID  ·  05:00', cx, m.tagY, m.tagSize, '#7f93b3', 'center', F_PIX, w - 24);
  for(let i = 0; i < 3; i++) drawCharCard(m.cards[i], i, m.portrait);
  drawPrimaryButton(m.play, 'ENTER THE ARENA', '#5ff8ff', Math.round(m.play.h * 0.34), 'play');
  const hint = touchMode ? '스틱 이동 · 우측 자동 조준 사격 · DASH 회피 · 카드 탭'
    : (L.portrait ? 'WASD MOVE · MOUSE AIM · HOLD FIRE' : 'WASD MOVE · MOUSE AIM / HOLD FIRE · SHIFT DASH · 1–6 WEAPON · ESC PAUSE');
  txtFit(hint, cx, m.hintY, m.hintSize, '#6c7f9e', 'center', F_PIX, w - 20);
}
function drawUpgradeIcon(id, color, x, y, s){
  const h = s / 2;
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = Math.max(2, s * 0.11); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if(id === 'damage'){
    ctx.beginPath(); ctx.moveTo(x + h * 0.15, y - h * 0.9); ctx.lineTo(x - h * 0.55, y + h * 0.08); ctx.lineTo(x - h * 0.02, y + h * 0.08); ctx.lineTo(x - h * 0.18, y + h * 0.9); ctx.lineTo(x + h * 0.55, y - h * 0.1); ctx.lineTo(x + h * 0.02, y - h * 0.1); ctx.closePath(); ctx.fill();
  } else if(id === 'speed'){
    ctx.beginPath();
    ctx.moveTo(x - h * 0.8, y - h * 0.55); ctx.lineTo(x - h * 0.1, y); ctx.lineTo(x - h * 0.8, y + h * 0.55);
    ctx.moveTo(x + h * 0.05, y - h * 0.55); ctx.lineTo(x + h * 0.75, y); ctx.lineTo(x + h * 0.05, y + h * 0.55);
    ctx.stroke();
  } else if(id === 'health'){
    fillRR(x - h * 0.22, y - h * 0.85, h * 0.44, h * 1.7, h * 0.12, color);
    fillRR(x - h * 0.85, y - h * 0.22, h * 1.7, h * 0.44, h * 0.12, color);
  } else if(id === 'magnet'){
    ctx.beginPath(); ctx.arc(x, y + h * 0.1, h * 0.62, Math.PI, 0, false); ctx.lineTo(x + h * 0.62, y + h * 0.65); ctx.moveTo(x - h * 0.62, y + h * 0.1); ctx.lineTo(x - h * 0.62, y + h * 0.65); ctx.stroke();
    fillRR(x - h * 0.82, y + h * 0.55, h * 0.4, h * 0.34, 1.5, color);
    fillRR(x + h * 0.42, y + h * 0.55, h * 0.4, h * 0.34, 1.5, color);
  } else if(id === 'rapid'){
    ctx.beginPath(); ctx.arc(x, y, h * 0.78, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - h * 0.45); ctx.lineTo(x, y); ctx.lineTo(x + h * 0.38, y + h * 0.22); ctx.stroke();
  } else if(id === 'dash'){
    ctx.beginPath();
    ctx.moveTo(x - h * 0.85, y - h * 0.42); ctx.lineTo(x - h * 0.15, y - h * 0.42);
    ctx.moveTo(x - h * 0.85, y); ctx.lineTo(x + h * 0.1, y);
    ctx.moveTo(x - h * 0.85, y + h * 0.42); ctx.lineTo(x - h * 0.15, y + h * 0.42);
    ctx.moveTo(x + h * 0.15, y - h * 0.55); ctx.lineTo(x + h * 0.82, y); ctx.lineTo(x + h * 0.15, y + h * 0.55);
    ctx.stroke();
  } else if(id === 'chain'){
    ctx.beginPath();
    ctx.moveTo(x - h * 0.2, y - h * 0.9); ctx.lineTo(x + h * 0.3, y - h * 0.2); ctx.lineTo(x - h * 0.25, y + h * 0.05); ctx.lineTo(x + h * 0.25, y + h * 0.9);
    ctx.stroke();
    circle(x - h * 0.2, y - h * 0.9, Math.max(2.2, s * 0.1), color);
    circle(x + h * 0.25, y + h * 0.9, Math.max(2.2, s * 0.1), color);
  } else if(id === 'pierce'){
    ctx.beginPath(); ctx.moveTo(x - h * 0.85, y); ctx.lineTo(x + h * 0.8, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + h * 0.35, y - h * 0.5); ctx.lineTo(x + h * 0.85, y); ctx.lineTo(x + h * 0.35, y + h * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(x - h * 0.15, y, h * 0.42, 0, TAU); ctx.stroke();
  } else if(id === 'dashwave'){
    for(let q = 0; q < 3; q++){ ctx.beginPath(); ctx.arc(x - h * 0.35, y, h * (0.32 + q * 0.24), -0.9, 0.9); ctx.stroke(); }
  } else if(id === 'crit'){
    ctx.beginPath(); ctx.moveTo(x, y - h * 0.85); ctx.quadraticCurveTo(x + h * 0.7, y - h * 0.05, x + h * 0.42, y + h * 0.45); ctx.quadraticCurveTo(x, y + h * 0.9, x - h * 0.42, y + h * 0.45); ctx.quadraticCurveTo(x - h * 0.7, y - h * 0.05, x, y - h * 0.85); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(x - h * 0.1, y - h * 0.05, h * 0.2, h * 0.5); ctx.fillRect(x - h * 0.25, y + h * 0.1, h * 0.5, h * 0.2);
  } else if(id === 'drone'){
    ctx.beginPath(); ctx.arc(x, y, h * 0.34, 0, TAU); ctx.stroke();
    for(let q = 0; q < 3; q++){
      const a = q * TAU / 3 - Math.PI / 2;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * h * 0.34, y + Math.sin(a) * h * 0.34); ctx.lineTo(x + Math.cos(a) * h * 0.88, y + Math.sin(a) * h * 0.88); ctx.stroke();
      circle(x + Math.cos(a) * h * 0.88, y + Math.sin(a) * h * 0.88, Math.max(1.8, s * 0.08), color);
    }
    circle(x, y, h * 0.14, color);
  } else if(id === 'shield'){
    ctx.beginPath();
    ctx.moveTo(x, y - h * 0.85); ctx.lineTo(x + h * 0.72, y - h * 0.5); ctx.lineTo(x + h * 0.64, y + h * 0.2);
    ctx.quadraticCurveTo(x + h * 0.45, y + h * 0.65, x, y + h * 0.9);
    ctx.quadraticCurveTo(x - h * 0.45, y + h * 0.65, x - h * 0.64, y + h * 0.2);
    ctx.lineTo(x - h * 0.72, y - h * 0.5); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - h * 0.28, y); ctx.lineTo(x - h * 0.05, y + h * 0.26); ctx.lineTo(x + h * 0.32, y - h * 0.22); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(x, y - h * 0.7); ctx.lineTo(x + h * 0.7, y); ctx.lineTo(x, y + h * 0.7); ctx.lineTo(x - h * 0.7, y); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, h * 0.2, 0, TAU); ctx.fill();
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
function drawLevelup(w, h){
  const U = L.levelup, cx = w / 2;
  ctx.fillStyle = 'rgba(4,8,17,0.80)'; ctx.fillRect(0, 0, w, h);
  drawGlow(cx, U.titleY - U.titleSize * 0.35, U.titleSize * 3.2, '#5ff0d8', 0.22);
  txt('LEVEL UP', cx, U.titleY, U.titleSize, '#7cf8e6', 'center', F_TITLE);
  txtFit('LV ' + level + '  ·  업그레이드를 선택하세요', cx, U.subY, U.subSize, '#c6d2e6', 'center', F_UI, w - 24);
  for(let i = 0; i < upgradeChoices.length; i++){
    const r = U.cards[i], u = upgradeChoices[i];
    const rar = RARITY[u.rarity] || RARITY.common;
    const rcol = rar.color;
    const pressed = uiFlash['up' + i] > nowMs;
    const owned = (player && player.upgCount && player.upgCount[u.id]) || 0;
    drawGlow(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.56, rcol, pressed ? 0.28 : (u.rarity === 'epic' ? 0.16 : 0.10));
    fillRR(r.x, r.y, r.w, r.h, 14, pressed ? '#182744' : '#0e1a30');
    fillRR(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3, 12.5, rgba(rcol, u.rarity === 'epic' ? 0.08 : (u.rarity === 'rare' ? 0.05 : 0.02)));
    strokeRR(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 13, rcol, pressed ? 3 : (u.rarity === 'common' ? 1.8 : 2.4));
    if(u.rarity === 'epic'){
      // 에픽 카드 상단 하이라이트 띠
      fillRR(r.x + 14, r.y + 1.5, r.w - 28, 2.5, 1.2, rgba(rcol, 0.75));
    }
    if(U.portrait){
      const ix = r.x + 40, iy = r.y + 42;
      circle(ix, iy, 18, rgba(u.color, 0.16));
      ring(ix, iy, 18, rgba(u.color, 0.75), 1.5);
      drawUpgradeIcon(u.id, u.color, ix, iy, 20);
      // 희귀도 배지
      const bw = 44, bh = 18, bx = r.x + r.w - 10 - bw, by = r.y + 9;
      fillRR(bx, by, bw, bh, 9, rgba(rcol, 0.18));
      strokeRR(bx + 0.5, by + 0.5, bw - 1, bh - 1, 9, rgba(rcol, 0.85), 1);
      txt(rar.label, bx + bw / 2, by + 12.8, 9.5, rcol, 'center', F_UI);
      if(owned > 0) txt('보유 ×' + owned, bx - 6, by + 12.5, 9, '#8fa0ba', 'right', F_PIX);
      const tx = r.x + 70, mw = r.w - 84;
      txtFit(u.title, tx, r.y + 31, 18, u.color, 'left', F_UI, mw - 58);
      txtFit(u.desc, tx, r.y + 52, 11.5, '#d6deeb', 'left', F_UI, mw);
      // 핵심 스탯 배율 칩
      const statTxt = u.stat || '';
      ctx.font = '10.5px ' + F_PIX;
      const sw = Math.min(mw - 72, ctx.measureText(statTxt).width + 16);
      const sx = tx, sy = r.y + r.h - 30;
      fillRR(sx, sy, sw, 22, 7, rgba(rcol, 0.14));
      strokeRR(sx + 0.5, sy + 0.5, sw - 1, 21, 7, rgba(rcol, 0.55), 1);
      txtFit(statTxt, sx + sw / 2, sy + 15, 10.5, rcol, 'center', F_PIX, sw - 8);
      // 선택 버튼
      const kw = 62, kh = 22, kx = r.x + r.w - 10 - kw, ky = r.y + r.h - 30;
      fillRR(kx, ky, kw, kh, 7, pressed ? rgba(rcol, 0.30) : 'rgba(255,255,255,0.06)');
      strokeRR(kx + 0.5, ky + 0.5, kw - 1, kh - 1, 7, pressed ? rcol : 'rgba(255,255,255,0.18)', 1);
      txt('[' + (i + 1) + '] 선택', kx + kw / 2, ky + 15.2, 11, '#c3d0e4', 'center', F_UI);
    } else {
      const uu = r.h / 204, icx = r.x + r.w / 2, icy = r.y + 44 * uu;
      circle(icx, icy, 20 * uu, rgba(u.color, 0.14));
      ring(icx, icy, 20 * uu, rgba(u.color, 0.75), 1.5);
      drawUpgradeIcon(u.id, u.color, icx, icy, 22 * uu);
      const bw = 46, bh = 19, bx = r.x + r.w - 9 - bw, by = r.y + 9;
      fillRR(bx, by, bw, bh, 9, rgba(rcol, 0.18));
      strokeRR(bx + 0.5, by + 0.5, bw - 1, bh - 1, 9, rgba(rcol, 0.85), 1);
      txt(rar.label, bx + bw / 2, by + 13.5, 10, rcol, 'center', F_UI);
      if(owned > 0) txt('보유 ×' + owned, r.x + 12, r.y + 21, 9.5, '#8fa0ba', 'left', F_PIX);
      txtFit(u.title, icx, r.y + 96 * uu, 18 * uu, u.color, 'center', F_UI, r.w - 18);
      txtFit(u.desc, icx, r.y + 119 * uu, 11.3 * uu, '#d6deeb', 'center', F_UI, r.w - 16);
      // 핵심 스탯 배율 칩
      const statTxt = u.stat || '';
      ctx.font = '10.5px ' + F_PIX;
      const sw = Math.min(r.w - 24, ctx.measureText(statTxt).width + 20);
      const sx = icx - sw / 2, sy = r.y + 130 * uu;
      fillRR(sx, sy, sw, 22, 7, rgba(rcol, 0.14));
      strokeRR(sx + 0.5, sy + 0.5, sw - 1, 21, 7, rgba(rcol, 0.55), 1);
      txtFit(statTxt, icx, sy + 15, 10.5, rcol, 'center', F_PIX, sw - 8);
      const kw = 74, kh = 25, kx = icx - kw / 2, ky = r.y + r.h - kh - 10;
      fillRR(kx, ky, kw, kh, 8, pressed ? rgba(rcol, 0.28) : 'rgba(255,255,255,0.06)');
      strokeRR(kx + 0.5, ky + 0.5, kw - 1, kh - 1, 8, pressed ? rcol : 'rgba(255,255,255,0.18)', 1);
      txt('[' + (i + 1) + '] 선택', icx, ky + 17, 11.5, '#c3d0e4', 'center', F_UI);
    }
  }
}
function drawPause(w, h){
  const P = L.pause, cx = w / 2;
  ctx.fillStyle = 'rgba(4,8,17,0.80)'; ctx.fillRect(0, 0, w, h);
  drawGlow(cx, P.titleY - P.titleSize * 0.35, P.titleSize * 3, '#8fd8ff', 0.16);
  txt('PAUSED', cx, P.titleY, P.titleSize, '#eaf4ff', 'center', F_TITLE);
  txtFit('잠깐 숨을 고르세요', cx, P.subY, P.subSize, '#9eacc2', 'center', F_UI, w - 24);
  txtFit('SCORE ' + score + '  ·  K.O. ' + kills + '  ·  LV ' + level + '  ·  ' + fmtTime(sessionTime), cx, P.statsY, P.statsSize, '#8799b6', 'center', F_PIX, w - 24);
  drawButton(P.resume, '계속하기', '#5ff8ff', P.btnSize, 'resume');
  drawButton(P.menu, '메인 메뉴', '#b5c2d7', P.btnSize, 'toMenu');
}
function drawEnd(w, h, won){
  const E = L.end, cx = w / 2;
  ctx.fillStyle = 'rgba(4,8,17,0.94)'; ctx.fillRect(0, 0, w, h);
  const col = won ? '#7dffe6' : '#ff7d9c';
  const title = won ? 'ARENA CLEARED' : 'SIGNAL LOST';
  const S = endStats || { time: sessionTime, kills: kills, comboBest: comboBest, level: level, score: score,
    weapons: weapons.slice(), bossOne: bossOneDefeated, bossTwo: bossTwoDefeated, char: selectedCharacter, bestTimeNew: false };
  drawGlow(cx, E.titleY - E.titleSize * 0.35, E.titleSize * 3.4, col, 0.24);
  txtFit(title, cx, E.titleY, E.titleSize, col, 'center', F_TITLE, w - 24);
  txt('SCORE', cx, E.scoreLabelY, E.scoreLabelSize, '#8ea2c0', 'center', F_PIX);
  drawGlow(cx, E.scoreY - E.scoreSize * 0.35, E.scoreSize * 2.2, '#dff4ff', 0.10);
  txtFit(String(S.score), cx, E.scoreY, E.scoreSize, '#f4f9ff', 'center', F_PIX, w - 40);

  const P = E.panel;
  const smallP = P.h < 150;
  fillRR(P.x, P.y, P.w, P.h, 16, 'rgba(10,18,34,0.90)');
  strokeRR(P.x + 0.75, P.y + 0.75, P.w - 1.5, P.h - 1.5, 16, 'rgba(120,165,230,0.30)', 1.25);
  const topPad = 8;
  const botH = smallP ? 46 : 60;
  const gridH = P.h - botH - topPad;
  const colW = (P.w - 16) / 2, cellH = gridH / 2;
  const bossKills = (S.bossOne ? 1 : 0) + (S.bossTwo ? 1 : 0);
  const cells = [
    { label: '생존 시간', val: fmtTime(S.time), col: '#eaf4ff' },
    { label: '처치 수', val: String(S.kills), col: '#eaf4ff' },
    { label: '최대 콤보', val: String(S.comboBest), col: S.comboBest >= 5 ? '#ffe07a' : '#eaf4ff' },
    { label: '보스 격파', val: bossKills + ' / 2', col: bossKills >= 2 ? '#7dffe6' : (bossKills === 1 ? '#ffe07a' : '#c4d1e4') }
  ];
  const fsL = smallP ? 8.5 : (L.portrait ? 10 : 10.5);
  const fsV = smallP ? 16 : (L.portrait ? 22 : 23);
  for(let i = 0; i < 4; i++){
    const cxx = P.x + 8 + (i % 2) * colW;
    const cyy = P.y + topPad + Math.floor(i / 2) * cellH;
    fillRR(cxx + 3, cyy + 2, colW - 8, cellH - 5, 10, 'rgba(255,255,255,0.035)');
    txt(cells[i].label, cxx + 14, cyy + 2 + fsL + 9, fsL, '#8195b3', 'left', F_UI);
    txtFit(cells[i].val, cxx + 14, cyy + cellH - 10, fsV, cells[i].col, 'left', F_PIX, colW - 30);
  }
  // 사용 무기 요약 칩
  const wy = P.y + topPad + gridH + 1;
  const chipFs0 = smallP ? 9 : 10.5;
  const labelTxt = '사용 무기';
  ctx.font = fsL + 'px ' + F_UI;
  const labW = ctx.measureText(labelTxt).width;
  txt(labelTxt, P.x + 14, wy + fsL + 6, fsL, '#8195b3', 'left', F_UI);
  const chipStart = P.x + 14 + labW + 8;
  const chipMaxX = P.x + P.w - 12;
  const chips = S.weapons || [];
  const chH = smallP ? 17 : 21;
  const chY = wy;
  let fsC = chipFs0;
  ctx.font = fsC + 'px ' + F_UI;
  let totW = 0;
  for(let i = 0; i < chips.length; i++){ const info = WEAPON_INFO[chips[i]]; if(info) totW += ctx.measureText(info.label).width + 10 + 4; }
  const availW = chipMaxX - chipStart;
  if(totW > availW) fsC = Math.max(7.5, fsC * availW / totW);
  ctx.font = fsC + 'px ' + F_UI;
  let chX = chipStart;
  for(let i = 0; i < chips.length; i++){
    const info = WEAPON_INFO[chips[i]];
    if(!info) continue;
    const tw = ctx.measureText(info.label).width;
    const cw = Math.min(tw + 10, chipMaxX - chX);
    if(cw < 12) break;
    fillRR(chX, chY, cw, chH, chH / 2, rgba(info.color, 0.16));
    strokeRR(chX + 0.5, chY + 0.5, cw - 1, chH - 1, chH / 2, rgba(info.color, 0.7), 1);
    txtFit(info.label, chX + cw / 2, chY + chH * 0.5 + fsC * 0.36, fsC, info.color, 'center', F_UI, cw - 4);
    chX += cw + 4;
  }
  // 최고 기록 줄
  const bestLine = 'BEST ' + record + (endNewRecord ? ' · NEW RECORD!' : '') + '  ·  ' + CHARACTERS[S.char].name + ' 최고 생존 ' + fmtTime(charBest[S.char] || S.time) + (S.bestTimeNew ? ' NEW!' : '');
  txtFit(bestLine, cx, P.y + P.h - 9, smallP ? 8.5 : 10, '#ffd973', 'center', F_PIX, P.w - 24);

  drawPrimaryButton(E.retry, '다시 도전하기', col, E.btnSize, 'retry');
  drawButton(E.menu, '메인 메뉴', '#b5c2d7', E.btnSize, 'toMenu');
}
function render(){
  if(!_lw) resize();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const w = W, h = H;
  drawBackground(w, h);
  if(mode === 'menu' || !player){ drawMenu(w, h); drawToast(); return; }
  drawWorld(w, h);
  if(touchMode && mode === 'playing') drawTouchControls();
  drawHud(w, h);
  drawBanner(w, h);
  drawOverlays(w, h);
  if(mode === 'levelup') drawLevelup(w, h);
  else if(mode === 'paused') drawPause(w, h);
  else if(mode === 'dead') drawEnd(w, h, false);
  else if(mode === 'victory') drawEnd(w, h, true);
  drawToast();
}
/* ───────────────────────────── input ───────────────────────────── */
function evPos(e){ return { x: e.clientX, y: e.clientY }; }

function handleMenuPointer(p, e, isTouch){
  if(inRect(p, L.menuFs)){ uiFlash.menuFs = nowMs + 150; toggleFullscreen(); if(!isTouch) mouseDown = false; return; }
  if(inRect(p, L.menuMute)){ uiFlash.menuMute = nowMs + 150; toggleMute(); if(!isTouch) mouseDown = false; return; }
  for(let i = 0; i < 3; i++){
    if(inRect(p, L.menu.cards[i])){ uiFlash['card' + i] = nowMs + 150; selectedCharacter = i; sfx('ui'); if(!isTouch) mouseDown = false; return; }
  }
  if(inRect(p, L.menu.play)){ uiFlash.play = nowMs + 160; startRun(); return; }
  if(!isTouch) mouseDown = false;
}

function handlePlayingPointerDown(p, e, isTouch){
  const Hh = L.hud;
  if(inRect(p, Hh.mute)){ uiFlash.mute = nowMs + 150; toggleMute(); if(!isTouch) mouseDown = false; return; }
  if(inRect(p, Hh.full)){ uiFlash.full = nowMs + 150; toggleFullscreen(); if(!isTouch) mouseDown = false; return; }
  if(inRect(p, Hh.pause)){ uiFlash.pause = nowMs + 150; pauseRun(); if(!isTouch) mouseDown = false; return; }
  for(let i = 0; i < 6; i++){
    if(inRect(p, Hh.slots[i])){
      if(i < weapons.length){ activeWeapon = i; uiFlash['slot' + i] = nowMs + 150; sfx('ui', 0.7); }
      if(!isTouch) mouseDown = false;
      return;
    }
  }
  if(touchMode){
    if(inCircle(p, Hh.fire)){ touchAttacking = true; attackPointerId = e.pointerId; fireBtnPointer = e.pointerId; uiFlash.fire = nowMs + 120; if(!isTouch) mouseDown = false; return; }
    if(inCircle(p, Hh.dash)){ uiFlash.dash = nowMs + 150; tryDash(); if(!isTouch) mouseDown = false; return; }
    if(isTouch){
      if(p.y <= Hh.stickMinY) return;
      if(p.x < W * 0.55 && touchMoveId === -1){
        touchMoveId = e.pointerId; touchOriginX = p.x; touchOriginY = p.y; touchPosX = p.x; touchPosY = p.y;
        return;
      }
      touchAttacking = true; attackPointerId = e.pointerId;
      touchPosX = p.x; touchPosY = p.y;
      return;
    }
  }
  if(!isTouch) mouseDown = true;
}

function onDown(e){
  e.preventDefault();
  unlockAudio();
  const isTouch = e.pointerType !== 'mouse';
  if(isTouch){
    if(!touchMode){ touchMode = true; computeLayout(); }
  } else {
    mouseMoved = true;
  }
  const p = evPos(e);
  if(!isTouch){
    mouseX = p.x; mouseY = p.y;
    if(e.button !== 0) return;
    mouseDown = true;
  }
  if(mode === 'menu'){
    handleMenuPointer(p, e, isTouch);
  } else if(mode === 'playing'){
    handlePlayingPointerDown(p, e, isTouch);
  } else if(mode === 'levelup'){
    for(let i = 0; i < upgradeChoices.length; i++){
      if(inRect(p, L.levelup.cards[i])){ uiFlash['up' + i] = nowMs + 160; applyUpgrade(i); return; }
    }
    if(!isTouch) mouseDown = false;
  } else if(mode === 'paused'){
    if(inRect(p, L.pause.resume)){ uiFlash.resume = nowMs + 160; resumeRun(); return; }
    if(inRect(p, L.pause.menu)){ uiFlash.toMenu = nowMs + 160; goMenu(); return; }
    if(!isTouch) mouseDown = false;
  } else if(mode === 'dead' || mode === 'victory'){
    if(inRect(p, L.end.retry)){ uiFlash.retry = nowMs + 160; startRun(); return; }
    if(inRect(p, L.end.menu)){ uiFlash.toMenu = nowMs + 160; goMenu(); return; }
    if(!isTouch) mouseDown = false;
  }
}

function onMove(e){
  const p = evPos(e);
  if(e.pointerType === 'mouse'){ mouseMoved = true; mouseX = p.x; mouseY = p.y; return; }
  if(e.pointerId === touchMoveId){ touchPosX = p.x; touchPosY = p.y; }
  else if(touchAttacking && e.pointerId === attackPointerId){ touchPosX = p.x; touchPosY = p.y; }
}

function onEnd(e){
  if(e.pointerType === 'mouse'){
    const p = evPos(e);
    mouseMoved = true; mouseX = p.x; mouseY = p.y;
    mouseDown = false;
    return;
  }
  if(e.pointerId === touchMoveId){ touchMoveId = -1; touchOriginX = 0; touchOriginY = 0; }
  if(e.pointerId === attackPointerId || e.pointerId === fireBtnPointer){
    touchAttacking = false; attackPointerId = null; fireBtnPointer = null;
  }
}

function onKeyDown(e){
  const k = e.key;
  const kl = k.toLowerCase();
  keys[kl] = true;
  if(e.repeat) return;
  unlockAudio();
  if(kl === ' ') e.preventDefault();
  if(kl === 'enter' || kl === ' '){
    if(mode === 'menu'){ e.preventDefault(); startRun(); return; }
    if(mode === 'dead' || mode === 'victory'){ e.preventDefault(); startRun(); return; }
  }
  if(kl === 'escape' || kl === 'p'){
    if(mode === 'playing') pauseRun();
    else if(mode === 'paused') resumeRun();
    else if(mode === 'dead' || mode === 'victory') goMenu();
    return;
  }
  if(kl === 'f'){ toggleFullscreen(); return; }
  if(kl === 'm'){ toggleMute(); return; }
  if(kl === 'shift' || kl === 'k'){ if(mode === 'playing') tryDash(); return; }
  if(kl >= '1' && kl <= '6'){
    const slot = +kl - 1;
    if(mode === 'playing' && slot < weapons.length){ activeWeapon = slot; sfx('ui', 0.6); }
    else if(mode === 'levelup' && slot < upgradeChoices.length) applyUpgrade(slot);
  }
}
function onKeyUp(e){
  const k = e.key;
  keys[k.toLowerCase()] = false;
}

function onVisibility(){
  if(document.hidden){
    if(mode === 'playing' && player) pauseRun();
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
function updateDust(dt){
  for(let i = 0; i < dust.length; i++){
    const d = dust[i];
    d.y -= d.s * dt * 0.012;
    d.x += Math.sin(tSec * 0.4 + d.ph) * d.s * dt * 0.004;
    if(d.y < -0.04){ d.y = 1.04; d.x = Math.random(); }
  }
}
function update(dt, rdt){
  tSec += dt;
  updateDust(dt);
  if(toast){ toast.t += dt; if(toast.t >= toast.dur) toast = null; }
  if(banner){ banner.t += dt; if(banner.t >= banner.dur) banner = null; }
  for(let i = hurtArcs.length - 1; i >= 0; i--){ hurtArcs[i].t += dt; if(hurtArcs[i].t >= hurtArcs[i].dur) hurtArcs.splice(i, 1); }
  if(mode === 'playing') updateGame(dt, rdt);
  else if(mode === 'menu'){ shake = Math.max(0, shake - dt * 10); }
}
function frame(nowMsArg){
  rafId = requestAnimationFrame(frame);
  let realDt = (nowMsArg - lastNow) / 1000;
  if(!(realDt > 0)) realDt = 1 / 60;
  lastNow = nowMsArg;
  nowMs = nowMsArg;
  audioClock = nowMsArg;
  if(activeEnds.length) pruneActive();
  bgmTick();
  _fpsFrames++; _fpsAcc += Math.min(realDt, 0.1);
  if(_fpsAcc >= 0.5){ fps = _fpsFrames / _fpsAcc; _fpsFrames = 0; _fpsAcc = 0; }
  if(!_dprChecked && DPR > 1 && mode === 'playing'){
    if(realDt > 0.024) _slowFrames++; else _slowFrames = Math.max(0, _slowFrames - 1);
    if(_slowFrames > 75){
      _dprChecked = true; forcedDpr = 1; _lw = 0; _lh = 0; resize();
    }
  }
  let dt = smoothDt(realDt);
  if(slowmoT > 0){ slowmoT -= realDt; dt *= 0.35; }
  if(hitstop > 0){
    hitstop -= realDt;
    if(toast){ toast.t += realDt; if(toast.t >= toast.dur) toast = null; }
  } else {
    update(dt, realDt);
  }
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
  setBgmMode('menu');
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
window.addEventListener('blur', function(){ clearInput(); });
document.addEventListener('visibilitychange', onVisibility);
['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(function(n){
  document.addEventListener(n, function(e){ e.preventDefault(); }, { passive: false });
});
document.addEventListener('touchmove', function(e){ if(e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', function(e){ e.preventDefault(); });

function getControlRects(){
  const out = [];
  function rect(id, r){ if(r) out.push({ id: id, x: r.x, y: r.y, w: r.w, h: r.h }); }
  function circ(id, c){ if(c) out.push({ id: id, x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2, r: c.r }); }
  if(mode === 'menu'){
    rect('menuFs', L.menuFs); rect('menuMute', L.menuMute);
    for(let i = 0; i < 3; i++) rect('card' + i, L.menu.cards[i]);
    rect('play', L.menu.play);
  } else if(mode === 'playing'){
    rect('hudMute', L.hud.mute); rect('hudFull', L.hud.full); rect('hudPause', L.hud.pause);
    for(let i = 0; i < 6; i++) rect('slot' + i, L.hud.slots[i]);
    if(touchMode){ circ('fire', L.hud.fire); circ('dash', L.hud.dash); circ('stick', L.hud.stickRest); }
  } else if(mode === 'levelup'){
    for(let i = 0; i < upgradeChoices.length; i++) rect('up' + i, L.levelup.cards[i]);
  } else if(mode === 'paused'){
    rect('resume', L.pause.resume); rect('pauseMenu', L.pause.menu);
  } else if(mode === 'dead' || mode === 'victory'){
    rect('retry', L.end.retry); rect('endMenu', L.end.menu);
  }
  return out;
}

/* QA / debug hooks (used by automated checks; harmless in play) */
window.__NEON = {
  get mode(){ return mode; },
  get selectedCharacter(){ return selectedCharacter; },
  get player(){ return player ? { x: player.x, y: player.y, hp: player.hp, maxHp: player.maxHp, speed: player.speed, damage: player.damage, magnet: player.magnet, coolMul: player.coolMul, color: player.color, dashLv: player.dashLv } : null; },
  get weapons(){ return weapons.slice(); },
  get activeWeapon(){ return activeWeapon; },
  get cooldowns(){ return Object.assign({}, cooldowns); },
  get enemies(){ return enemies.map(function(e){ return { type: e.type, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, radius: e.radius, name: e.name || '', spawnT: e.spawnT, phase2: !!e.phase2, charge: e.charge }; }); },
  get shots(){ return shots.length; },
  get enemyShots(){ return enemyShots.length; },
  get orbs(){ return orbs.map(function(o){ return { x: o.x, y: o.y, value: o.value }; }); },
  get mines(){ return mines.length; },
  get particles(){ return particles.length; },
  get shotInfo(){ return shots.slice(0, 8).map(function(s){ return { pierce: s.pierce || 0, chain: s.chain || 0, speed: Math.round(Math.hypot(s.vx, s.vy)) }; }); },
  get shockwaves(){ return shockwaves.length; },
  get floaters(){ return floaters.length; },
  get afterimages(){ return afterimages.length; },
  get fxBeams(){ return fxBeams.length; },
  get kills(){ return kills; },
  get score(){ return score; },
  get level(){ return level; },
  get xp(){ return xp; },
  get nextXp(){ return nextXp; },
  get sessionTime(){ return sessionTime; },
  get record(){ return record; },
  get invulnerable(){ return invulnerable; },
  get beamTime(){ return beamTime; },
  get combo(){ return combo; },
  get comboMult(){ return comboMult(); },
  get comboTimer(){ return comboTimer; },
  get comboBest(){ return comboBest; },
  get dashCd(){ return dashCd; },
  get dashCdMax(){ return dashCdMax; },
  get dashTime(){ return dashTime; },
  get hitstop(){ return hitstop; },
  get slowmoT(){ return slowmoT; },
  get victoryDelay(){ return victoryDelay; },
  get wave(){ return waveIndex; },
  get banner(){ return banner ? { l1: banner.l1, l2: banner.l2, t: banner.t, dur: banner.dur, kind: banner.kind } : null; },
  get bossOneSpawned(){ return bossOneSpawned; },
  get bossTwoSpawned(){ return bossTwoSpawned; },
  get bossTwoDefeated(){ return bossTwoDefeated; },
  get upgradeChoices(){ return upgradeChoices.map(function(u){ return { id: u.id, title: u.title, desc: u.desc, color: u.color, rarity: u.rarity || 'common', stat: u.stat || '' }; }); },
  get touchAttacking(){ return touchAttacking; },
  get touchMoveId(){ return touchMoveId; },
  get touchMode(){ return touchMode; },
  get mouseDown(){ return mouseDown; },
  get endNewRecord(){ return endNewRecord; },
  get bossOneDefeated(){ return bossOneDefeated; },
  get telegraphs(){ return telegraphs.map(function(t){ return { x: t.x, y: t.y, type: t.type, t: t.t, dur: t.dur, boss: t.boss }; }); },
  get hurtArcs(){ return hurtArcs.length; },
  get charBest(){ return charBest.slice(); },
  get charUnlocked(){ return charUnlocked.slice(); },
  get endStats(){ return endStats ? JSON.parse(JSON.stringify(endStats)) : null; },
  get playerExtra(){ return player ? { chainLv: player.chainLv, pierceLv: player.pierceLv, dashWaveLv: player.dashWaveLv, critLv: player.critLv, droneLv: player.droneLv, shieldLv: player.shieldLv, critChance: player.critChance, shieldCd: player.shieldCd, dmgTaken: player.dmgTaken, shotSpeedMul: player.shotSpeedMul, upgCount: Object.assign({}, player.upgCount) } : null; },
  get rarityTable(){ return RARITY; },
  get upgradeMeta(){ return UPGRADES.map(function(u){ return { id: u.id, rarity: u.rarity, stat: u.stat }; }); },
  get fps(){ return Math.round(fps * 10) / 10; },
  get renderMs(){ return Math.round(renderMsAvg * 1000) / 1000; },
  get renderPeak(){ return Math.round(renderPeak * 1000) / 1000; },
  get muted(){ return muted; },
  get audioInfo(){ return { mode: audioMode, state: actx ? actx.state : null, unlocked: unlocked, activeSrc: activeSrc, bgmMode: bgmMode, bgmStep: bgmStep, bgmGain: bgmGain ? Math.round(bgmGain.gain.value * 1000) / 1000 : null, muted: muted }; },
  get toast(){ return toast ? { t: Math.round(toast.t * 100) / 100, dur: toast.dur } : null; },
  get layout(){ return L; },
  get controls(){ return getControlRects(); },
  get width(){ return W; },
  get height(){ return H; },
  get dpr(){ return DPR; },
  get fullscreen(){ return !!fsElement(); },
  get fsSupported(){ return !!fsRequestFn(document.documentElement); },
  start: startRun,
  toMenu: goMenu,
  selectCharacter: function(i){ selectedCharacter = clamp(i | 0, 0, 2); },
  qaSetSessionTime: function(t){ sessionTime = t; },
  qaSpawn: function(type, dx, dy){
    if(!player) return null;
    const e = makeEnemy(type || 'skitter', player.x + (dx || 0), player.y + (dy || 0), sessionTime);
    e.spawnT = 0; e.fire = 1.2; e.dash = 2.2;
    enemies.push(e);
    return { type: e.type, hp: e.hp, maxHp: e.maxHp };
  },
  qaSpawnBoss: function(finalBoss){ if(!player) return 0; spawnBoss(!!finalBoss); return enemies.length; },
  qaDamageAll: function(n){ for(let i = enemies.length - 1; i >= 0; i--) damageEnemy(i, n || 9999); },
  qaOrbs: function(n, value){ if(!player) return; for(let i = 0; i < (n || 1); i++) orbs.push({ x: player.x + rnd(-10, 10), y: player.y + rnd(-10, 10), value: value || 1, ph: Math.random() * TAU }); },
  qaApplyUpgrade: function(i){ applyUpgrade(i); },
  qaForceLevelUp: function(){ if(player && mode === 'playing') openLevelup(); },
  qaAddWeapon: function(wn){ if(WEAPON_ORDER.indexOf(wn) >= 0 && weapons.indexOf(wn) < 0) weapons.push(wn); },
  qaWarp: function(dx, dy){ if(player){ player.x += dx || 0; player.y += dy || 0; } },
  qaHurt: function(n){ if(player) { player.hp -= n; if(player.hp <= 0 && mode === 'playing' && victoryDelay <= 0) endRun(false); } },
  qaSetHp: function(n){ if(player){ player.hp = n; hpGhost = n; } },
  qaSetScore: function(n){ score = n; },
  qaSetCombo: function(n){ combo = n | 0; comboTimer = COMBO_WINDOW; if(combo > comboBest) comboBest = combo; },
  qaDash: function(){ tryDash(); },
  qaTelegraph: function(type, dx, dy){ if(!player) return 0; const e = makeEnemy(type || 'brute', player.x + (dx || 120), player.y + (dy || -80), sessionTime); pushTelegraph(e, 0.6, false); return telegraphs.length; },
  qaDamageBoss: function(frac){ for(let i = enemies.length - 1; i >= 0; i--){ const e = enemies[i]; if(e.type === 'boss1' || e.type === 'boss2'){ const idx = i; damageEnemy(idx, e.maxHp * (frac == null ? 0.55 : frac)); return true; } } return false; },
  qaHurtDir: function(sx, sy){ if(player) hurtPlayer(8, player.x + (sx == null ? 100 : sx), player.y + (sy || 0)); },
  qaOpenLevelup: function(ids){
    if(!player) return 0;
    if(ids && ids.length){
      upgradeChoices.length = 0;
      for(let i = 0; i < ids.length; i++){
        for(let k = 0; k < UPGRADES.length; k++){ if(UPGRADES[k].id === ids[i]){ upgradeChoices.push(UPGRADES[k]); break; } }
      }
      mode = 'levelup'; setBgmMode('levelup'); clearInput(); sfx('levelup');
      return upgradeChoices.length;
    }
    openLevelup(); return upgradeChoices.length;
  },
  qaToggleMute: function(){ return toggleMute(); },
  qaClearEnemies: function(){ enemies.length = 0; },
  qaClearOrbs: function(){ orbs.length = 0; },
  qaResetRenderPeak: function(){ renderPeak = 0; },
  qaBench: function(n){ n = n || 40; const t0 = performance.now(); for(let i = 0; i < n; i++) render(); return (performance.now() - t0) / n; },
  toggleFullscreen: toggleFullscreen
};

boot();
})();
