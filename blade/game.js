'use strict';
(function(){
/* ══════════════════════════════════════════════════════════════════
   블레이드 ⚔️ — NEON DOJO SLASH (bright & cheerful arcade slicer)
   스와이프 베기 · 콤보 · FEVER · 폭탄 피하기 · 아이템 4종 · 도장 보스
   ══════════════════════════════════════════════════════════════════ */
const cv = document.getElementById('cv');
// Opaque canvas + plain accelerated 2D (same reasoning as the other mini-apps:
// no `desynchronized` — it drops to a software path on iOS WKWebView and hitches).
const CTX_OPTS = { alpha: false };
const ctx0 = cv.getContext('2d', CTX_OPTS);
let ctx = ctx0;
const sabEl = document.getElementById('sab');
const satEl = document.getElementById('sat');
const TAU = Math.PI * 2;
// swap the drawing target to an offscreen context while baking sprites / UI caches
function swapCtx(c, fn){
  const old = ctx; ctx = c;
  try{ return fn(); } finally { ctx = old; }
}

/* ───────────────────────────── utils ───────────────────────────── */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const easeOutCubic = k => 1 - Math.pow(1 - k, 3);
const easeOutBack = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
function rr(c, x, y, w, h, r){
  r = Math.min(r, Math.abs(w)/2, Math.abs(h)/2);
  c.beginPath();
  c.moveTo(x+r, y); c.lineTo(x+w-r, y); c.quadraticCurveTo(x+w, y, x+w, y+r);
  c.lineTo(x+w, y+h-r); c.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
  c.lineTo(x+r, y+h); c.quadraticCurveTo(x, y+h, x, y+h-r);
  c.lineTo(x, y+r); c.quadraticCurveTo(x, y, x+r, y);
  c.closePath();
}
function fillRR(c, x, y, w, h, r, fill, stroke, lw){
  rr(c, x, y, w, h, r);
  if(fill){ c.fillStyle = fill; c.fill(); }
  if(stroke){ c.strokeStyle = stroke; c.lineWidth = lw || 2; c.stroke(); }
}
function fmt(n){
  n = Math.max(0, Math.round(n));
  const s = String(n); let out = '';
  for(let i=0;i<s.length;i++){ if(i>0 && (s.length-i)%3===0) out += ','; out += s[i]; }
  return out;
}
function hexA(hex, a){
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n>>16)&255) + ',' + ((n>>8)&255) + ',' + (n&255) + ',' + a + ')';
}
function segCircle(x1, y1, x2, y2, cx, cy, r){
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx*dx + dy*dy;
  let t = l2 > 0 ? ((cx - x1)*dx + (cy - y1)*dy) / l2 : 0;
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  const px = x1 + dx*t, py = y1 + dy*t;
  const ex = cx - px, ey = cy - py;
  return ex*ex + ey*ey <= r*r;
}
function readStr(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function writeStr(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }

/* ───────────────────────────── fonts ───────────────────────────── */
const F_TITLE = '"BladeTitle","Black Han Sans","Jua",sans-serif';
const F_UI    = '"BladeUI","Jua","Pretendard",system-ui,-apple-system,sans-serif';
const F_PIX   = '"BladePix","Galmuri11","Courier New",monospace';
let fontsReady = false;
const FONT_SAMPLE = '블레이드 스와이프로 베고 폭탄은 피해! 도장 슬래시 아케이드 최고 점수 시작하기 다시 도전 타이틀 일시정지 계속하기 새 최고 기록 최대 콤보 도달 웨이브 실드 슬로우 일섬 점수 2배 벚꽃 러시 보너스 시간 초과 보스가 도망갔다 거대 황금 달마를 깨부숴라 수련 북을 연타로 깨부숴라 · × + 0123456789 !?';
const FONT_LOADS = [
  ['400 40px "BladeTitle"', '블레이드 FEVER COMBO WAVE BOSS BREAK GAME OVER 0123456789 +×!'],
  ['400 15px "BladeUI"', FONT_SAMPLE],
  ['700 15px "BladeUI"', FONT_SAMPLE],
  ['700 12px "BladePix"', 'STAGE SCORE BEST COMBO 0123456789 ▶ ·']
];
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
const SFX_NAMES = ['whoosh','slice','combo','boom','taiko','fever','item','nova','block','wave','over','ui','daruma'];
const SFX_VOL = { whoosh:.30, slice:.55, combo:.62, boom:.72, taiko:.50, fever:.66, item:.58, nova:.66, block:.62, wave:.52, over:.66, ui:.30, daruma:.58 };
// Same-effect sounds never retrigger faster than 45ms, and the swipe whoosh holds a 180ms cooldown.
// Rapid retriggers on iOS keep the audio thread busy and show up as small main-thread hitches.
const SFX_GAP = { whoosh:180, slice:45, combo:70, boom:140, taiko:45, fever:140, item:70, nova:140, block:100, wave:90, over:220, ui:45, daruma:70 };
const SFX_MIN_GAP = 45;
const MAX_CONCURRENT_SFX = 4;
const RESUME_THROTTLE_MS = 500;
let activeSrc = 0;
const activeEnds = [];   // end timestamps of the sounds currently playing (robust even if onended never fires)
function pruneActive(){
  let w = 0;
  for(let i=0;i<activeEnds.length;i++){ if(activeEnds[i] > audioClock) activeEnds[w++] = activeEnds[i]; }
  activeEnds.length = w; activeSrc = w;
}
let lastResumeAt = -1e9;
const SFX_CORE = ['whoosh','slice','combo','boom','ui'];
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
  bgmGain = null; bgmNoise = null; bgmLastLvl = -1;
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
  muted = (readStr('blade_muted') === '1');
  if(AC_CTOR && !wDead){
    try{
      actx = new AC_CTOR();
      audioMode = 'webaudio'; audioReady = true;
      for(const n of SFX_NAMES) loadBuf(n).catch(webAudioFallback);
      bgmInit();
      return;
    }catch(e){ actx = null; wDead = true; }
  }
  initElementAudio();
}
// True when the WebAudio context can take a new source right now. iOS can stay 'suspended' for a tick
// after resume(), so sounds scheduled right after the unlocking gesture are allowed through briefly.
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
  const v = clamp((SFX_VOL[name] || 0.5) * (vol == null ? 1 : vol), 0, 1);
  if(audioMode === 'webaudio'){
    // While the context is suspended (backgrounded, interrupted, paused) a new source would queue up
    // and all start at once later — drop the sound instead of touching the audio thread.
    if(!audioCanPlay()) return;
    pruneActive();
    if(activeSrc >= MAX_CONCURRENT_SFX) return;
    const buf = wbuf[name];
    if(!buf){ if(!wload[name]) loadBuf(name).catch(webAudioFallback); return; }
    SFX_LAST[name] = now;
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
  SFX_LAST[name] = now;
  try{
    a.volume = v;
    // only rewind when the element has actually moved on; assigning currentTime on every tap is a main-thread stall on iOS
    if(!a.ended && a.currentTime > 0) a.currentTime = 0;
    const pr = a.play();
    if(pr && pr.catch) pr.catch(()=>{});
  }catch(e){}
}
/* ── procedural BGM + synth accents (WebAudio only, zero external requests) ──
   A tiny lookahead sequencer: D yo-scale (D E G A B) koto plucks + taiko + bass + shaker.
   Scheduled from frame() with a 140ms lookahead, so all timing comes from the audio clock. */
const BGM_LEV = { title: 0.075, play: 0.105, fever: 0.135, over: 0.05 };
const BGM_ROOTS = [73.42, 98.00, 110.00, 73.42];          // D2 · G2 · A2 · D2
const BGM_SCALE = [293.66, 329.63, 392.00, 440.00, 493.88, 587.33, 659.25, 783.99];
const BGM_MEL = [
  [0,-1,-1,2,-1,3,4,-1,2,-1,-1,5,-1,4,3,-1],
  [1,-1,-1,3,-1,4,5,-1,3,-1,-1,6,-1,5,4,-1],
  [2,-1,-1,4,-1,5,6,-1,4,-1,-1,7,-1,6,5,-1],
  [3,-1,-1,2,-1,4,3,-1,1,-1,-1,0,-1,2,-1,-1]
];
let bgmGain = null, bgmNoise = null, bgmNext = 0, bgmStep = 0, bgmLastLvl = -1;
function bgmInit(){
  if(bgmGain || !actx || wDead) return;
  try{
    bgmGain = actx.createGain(); bgmGain.gain.value = 0; bgmGain.connect(actx.destination);
    const len = Math.max(1024, Math.floor(actx.sampleRate * 0.6));
    bgmNoise = actx.createBuffer(1, len, actx.sampleRate);
    const d = bgmNoise.getChannelData(0);
    for(let i=0;i<len;i++) d[i] = Math.random() * 2 - 1;
  }catch(e){ bgmGain = null; bgmNoise = null; }
}
function bgmLevel(){
  if(muted || !unlocked || !actx || wDead || !bgmGain) return 0;
  if(state === 'playing') return (G && G.feverT > 0) ? BGM_LEV.fever : BGM_LEV.play;
  if(state === 'title') return BGM_LEV.title;
  if(state === 'over') return BGM_LEV.over;
  return 0;
}
function bgmBpm(){
  if(state === 'playing') return (G && G.feverT > 0) ? 140 : 112;
  if(state === 'over') return 76;
  return 84;
}
function bgmSetLevel(force){
  if(!bgmGain || !actx) return;
  const lvl = bgmLevel();
  if(!force && Math.abs(lvl - bgmLastLvl) < 0.0005) return;
  bgmLastLvl = lvl;
  try{ bgmGain.gain.setTargetAtTime(lvl, actx.currentTime, 0.09); }catch(e){}
}
function bgmTone(t, freq, type, vol, dur, dropTo, dest){
  try{
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if(dropTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, dropTo), t + dur * 0.82);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0003, vol), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || bgmGain);
    o.start(t); o.stop(t + dur + 0.03);
    o.onended = function(){ try{ o.disconnect(); g.disconnect(); }catch(e){} };
  }catch(e){}
}
function bgmNoiseHit(t, vol, dur, freq, q, dest){
  if(!bgmNoise) return;
  try{
    const s = actx.createBufferSource(); s.buffer = bgmNoise;
    const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 2400; f.Q.value = q || 0.9;
    const g = actx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || bgmGain);
    s.start(t); s.stop(t + dur + 0.03);
    s.onended = function(){ try{ s.disconnect(); f.disconnect(); g.disconnect(); }catch(e){} };
  }catch(e){}
}
function bgmPlayStep(t, step){
  const bar = Math.floor(step / 16) % 4;
  const s = step % 16;
  const title = state === 'title';
  const over = state === 'over';
  const fever = state === 'playing' && G && G.feverT > 0;
  if(over){
    if(s === 0) bgmTone(t, BGM_ROOTS[bar], 'sine', 0.2, 0.7);
    const n = BGM_MEL[bar][s * 1 > 15 ? 15 : s];
    if(s % 4 === 0 && n >= 0) bgmTone(t, BGM_SCALE[n] * 0.5, 'triangle', 0.12, 0.5);
    return;
  }
  if(title){
    if(s === 0) bgmTone(t, BGM_ROOTS[bar], 'sine', 0.18, 0.8);
    if(s === 8) bgmTone(t, BGM_ROOTS[bar] * 1.5, 'sine', 0.1, 0.5);
    const n = BGM_MEL[bar][s];
    if(s % 2 === 0 && n >= 0){ bgmTone(t, BGM_SCALE[n], 'triangle', 0.15, 0.4); bgmTone(t + 0.008, BGM_SCALE[n] * 2, 'sine', 0.04, 0.2); }
    if(step % 32 === 0) bgmTone(t, 880, 'sine', 0.07, 0.9);
    return;
  }
  // gameplay: taiko downbeats + bass + koto 16th melody + offbeat shaker
  if(s === 0 || s === 8 || (s === 4 && bar % 2 === 0)) bgmTone(t, 96, 'sine', 0.5, 0.17, 42);
  if(s === 12) bgmNoiseHit(t, 0.05, 0.035, 900, 0.7);
  if(fever && (s === 2 || s === 6 || s === 10 || s === 14)) bgmTone(t, 124, 'sine', 0.3, 0.1, 56);
  if(s === 0) bgmTone(t, BGM_ROOTS[bar], 'triangle', 0.22, 0.55, BGM_ROOTS[bar]);
  if(s === 8) bgmTone(t, BGM_ROOTS[bar] * 1.5, 'triangle', 0.15, 0.36);
  const n = BGM_MEL[bar][s];
  if(n >= 0){ bgmTone(t, BGM_SCALE[n], 'triangle', 0.16, 0.22); bgmTone(t + 0.006, BGM_SCALE[n] * 2, 'sine', 0.045, 0.11); }
  if(s % 2 === 1) bgmNoiseHit(t, 0.03, 0.036, 5200, 0.8);
  if(step % 32 === 0) bgmTone(t, 880, 'sine', 0.08, 0.7);
}
function bgmTick(){
  if(!bgmGain || !actx || wDead) return;
  if(bgmLastLvlCheck()) bgmSetLevel(false);
  if(actx.state !== 'running' || !unlocked) return;
  const lvl = bgmLevel();
  if(lvl <= 0){ bgmNext = 0; return; }
  const now = actx.currentTime;
  if(bgmNext <= 0 || bgmNext < now - 0.25) bgmNext = now + 0.05;
  const stepDur = 60 / bgmBpm() / 4;
  let guard = 0;
  while(bgmNext < now + 0.14 && guard++ < 8){
    bgmPlayStep(bgmNext, bgmStep);
    bgmStep++;
    bgmNext += stepDur;
  }
}
function bgmLastLvlCheck(){
  return bgmGain && Math.abs(bgmLevel() - bgmLastLvl) >= 0.0005;
}
// tiny procedural accents layered on top of the m4a SFX (crit / combo tier up / parry clang)
function synthSfx(kind){
  if(muted || !unlocked || audioMode !== 'webaudio' || !actx || wDead) return;
  if(actx.state !== 'running') return;
  const t = actx.currentTime + 0.003;
  try{
    if(kind === 'crit'){
      bgmTone(t, 987.77, 'sine', 0.2, 0.16, 1975.5, actx.destination);
      bgmTone(t + 0.03, 1318.5, 'triangle', 0.11, 0.14, 2637, actx.destination);
    } else if(kind === 'comboUp'){
      bgmTone(t, 587.33, 'triangle', 0.15, 0.12, 587.33, actx.destination);
      bgmTone(t + 0.07, 739.99, 'triangle', 0.15, 0.12, 739.99, actx.destination);
      bgmTone(t + 0.14, 987.77, 'triangle', 0.17, 0.2, 987.77, actx.destination);
    } else if(kind === 'parry'){
      bgmTone(t, 1568, 'square', 0.07, 0.2, 784, actx.destination);
      bgmTone(t + 0.02, 2093, 'sine', 0.12, 0.26, 1046.5, actx.destination);
      bgmNoiseHit(t, 0.1, 0.08, 3200, 1.2, actx.destination);
    }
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
      bgmInit(); bgmSetLevel(true);
      try{ const b = actx.createBuffer(1, 1, 22050); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); }catch(e){}
      return;
    }
    // unlocked already: never resume() on every touch — at most once per throttle window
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
function toggleMute(){
  muted = !muted;
  writeStr('blade_muted', muted ? '1' : '0');
  bgmSetLevel(true);
}
function pauseAudioForHide(){
  if(audioMode === 'webaudio'){ try{ if(actx && actx.state === 'running' && actx.suspend) actx.suspend(); }catch(e){} activeSrc = 0; activeEnds.length = 0; }
}
function resumeAudioFromHide(){
  if(audioMode === 'webaudio'){ try{ if(actx && unlocked && !muted && actx.state === 'suspended'){ lastResumeAt = audioClock; const pr = actx.resume(); if(pr && pr.catch) pr.catch(()=>{}); } }catch(e){} bgmNext = 0; }
}

/* ───────────────────────────── state & layout globals ───────────────────────────── */
let state = 'title';   // 'title' | 'playing' | 'paused' | 'over'
let W = 390, H = 844, DPR = 1, safeT = 0, safeB = 0, U = 390, GRAV = 1055;
let _lw = 0, _lh = 0, _ldpr = 0, lowFx = false, touchMode = false;
let timeNow = 0, lastNow = 0, rafId = 0, fps = 60, _fpsFrames = 0, _fpsAcc = 0;
let best = 0, newBest = false;
let G = null;
let hitstop = 0, flash = 0, shake = 0, feverFade = 0;
let kickX = 0, kickY = 0, zoomPunch = 0;          // directional shake kick + camera zoom punch (impact feel)
let edgeFlash = 0, edgeKind = 'gold';             // screen-edge vignette flash ('gold' crit/fever | 'red' danger)
let banner = null;
let swipe = null;
let trails = [];
let halves = [], drops = [], sparks = [], rings = [], popups = [], petals = [], hotPetals = [], attract = [], slashes = [];
// free lists for the fx objects above — a slice reuses these instead of allocating ~30 short-lived objects
const _poolHalves = [], _poolDrops = [], _poolSparks = [], _poolRings = [], _poolPopups = [], _poolSlashes = [];
let attractT = 0;
let ui = { muteTitle:null, fullTitle:null, muteGame:null, pause:null, full:null, centerW:90, centerY:0, scoreMaxW:130 };
let toast = null, fsToastShown = false, lastComboBannerMs = -1e9;
const OVERSCAN = 34;
const FEVER_MAX = 12;
const FEVER_DUR = 8.5;
const SPARK_CAP = 45;
const DROP_CAP = 45;
const HALVES_CAP = 10;
const RING_CAP = 12;
const POPUP_CAP = 14;
const SLASH_CAP = 12;
const HOTPETAL_CAP = 18;
const TRAIL_PTS = 16;
const COMBO_TIME = 2.5;
const MISS_LIMIT = 3;
/* ───────────────────────────── themes · medals · meta progress ───────────────────────────── */
const THEMES = [
  { id:'sakura', name:'아침 벚꽃 도장', short:'아침 벚꽃', mark:'벚', accent:'#d62465', accent2:'#ef5a8c', swatch:['#ffe0e8','#ff8fb1'], tc:'#fff3df' },
  { id:'maple',  name:'석양 단풍 도장', short:'석양 단풍', mark:'단', accent:'#c2401a', accent2:'#e06a34', swatch:['#ffb347','#d9442b'], tc:'#6b2e30' },
  { id:'bamboo', name:'월광 대나무 도장', short:'월광 대나무', mark:'대', accent:'#126e5c', accent2:'#1f9a80', swatch:['#1f6a72','#bfe9ff'], tc:'#131c3c' }
];
const MEDALS = [
  { id:'first_parry', name:'첫 패링',    short:'첫 패링', desc:'패링 성공',            mark:'패', col:'#3f8fe8' },
  { id:'combo25',     name:'25콤보',     short:'25콤보', desc:'한 판 25콤보',         mark:'25', col:'#e8683a' },
  { id:'combo50',     name:'50콤보',     short:'50콤보', desc:'한 판 50콤보',         mark:'50', col:'#d43d7a' },
  { id:'crit10',      name:'크리티컬 10', short:'크리 10', desc:'한 판 크리티컬 10회',  mark:'크', col:'#d99a12' },
  { id:'fever2',      name:'피버 2회',   short:'피버 2',  desc:'한 판 피버 2회',       mark:'피', col:'#c8489a' },
  { id:'themes3',     name:'3테마 정복', short:'3테마',   desc:'세 테마 모두 플레이',  mark:'3',  col:'#1f9a7a' }
];
const FSLASH_NEED = 5;            // slices during FEVER that fill the iai gauge
const PARRY_CHAIN_WINDOW = 14;    // seconds to land another parry and raise the chain
const PARRY_COUNTER_DUR = 5;      // seconds the 역공 multiplier stays on score
let themeIdx = 0;
const meta = { maxCombo: 0, played: {}, medals: {} };
function loadMeta(){
  best = parseInt(readStr('blade_best') || '0', 10) || 0;
  meta.maxCombo = parseInt(readStr('blade_maxcombo') || '0', 10) || 0;
  for(const m of MEDALS) meta.medals[m.id] = readStr('blade_medal_' + m.id) === '1';
  for(const t of THEMES) meta.played[t.id] = readStr('blade_theme_' + t.id) === '1';
  const tid = readStr('blade_theme');
  let ti = 0;
  for(let i=0;i<THEMES.length;i++) if(THEMES[i].id === tid) ti = i;
  themeIdx = ti;
}
function medalCount(){ let n = 0; for(const m of MEDALS) if(meta.medals[m.id]) n++; return n; }
function nextMedal(){ for(const m of MEDALS) if(!meta.medals[m.id]) return m; return null; }
function saveMedal(id){ if(meta.medals[id]) return false; meta.medals[id] = true; writeStr('blade_medal_' + id, '1'); return true; }
function fmtMul(v){ const r = Math.round(v * 10) / 10; return r % 1 === 0 ? r.toFixed(1) : String(r); }
function awardMedal(id){
  if(!G) return;
  if(!saveMedal(id)) return;
  const m = MEDALS.find(x => x.id === id); if(!m) return;
  G.medals.push(id);
  sfx('item', 0.85);
  addEdge('gold', 0.3);
  addPopup('메달 획득! ' + m.name, W / 2, safeT + 122, '#ffe27a', 1, true);
  addRing(W / 2, safeT + 122, 14, 96, 0.5, '#ffe27a', 5);
}
function markThemePlayed(){
  const t = THEMES[themeIdx]; if(!t) return;
  if(!meta.played[t.id]){ meta.played[t.id] = true; writeStr('blade_theme_' + t.id, '1'); }
  let all = true; for(const th of THEMES) if(!meta.played[th.id]) all = false;
  if(all) awardMedal('themes3');
}
function addCrit(){
  if(!G) return;
  if(G.crits == null) G.crits = 0;
  G.crits++;
  if(G.crits >= 10) awardMedal('crit10');
}
function syncThemeChrome(){
  try{ const m = document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute('content', THEMES[themeIdx].tc); }catch(e){}
}
function setTheme(i, opts){
  opts = opts || {};
  themeIdx = ((i % THEMES.length) + THEMES.length) % THEMES.length;
  writeStr('blade_theme', THEMES[themeIdx].id);
  syncThemeChrome();
  bakeBg();
  titleHeroCanvas = null;
  if(state === 'over') bakeOverlay('over');
  if(!opts.silent) sfx('ui');
}
function curTitleSig(){ return best + '|' + themeIdx + '|' + medalCount() + '|' + meta.maxCombo + '|' + W + 'x' + H + '|' + Math.round(U); }
let _renderMsAvg = 0, _renderMsN = 0, _renderTotal = 0, _renderPeak = 0;

/* ───────────────────────────── procedural dojo themes ───────────────────────────── */
// Every theme background is drawn procedurally on <canvas> (no static art files): shoji wall, round
// marumado window with the theme vista, wooden floor in perspective, lanterns, cloth banners and
// theme flourishes are baked once per resize/theme change into bgCanvas + feverCanvas; moving
// details (petals/leaves, fireflies, bamboo sway, moon halo) are drawn live each frame.
const THEME_ART = {
  sakura: {
    wallTop:'#fff6e6', wallBot:'#ffe6cf', paperA:'#fffdf6', paperB:'#ffefd8',
    lattice:'#d29a66', frame:'#a96238', woodD:'#7a4324', woodM:'#b76e3e', woodHi:'#e0a368',
    floorB:'#d9a56a', floorA:'#f0c98e', seam:'#b57f4a', beam:'#8a4f2c', beamHi:'#c98552',
    vig:'40,18,44', vigA:0.30, lanternA:'#fff3df', lanternB:'#ffc2cf', lanternRib:'#e08a98', lanternGlow:'255,196,170',
    accent:'#2fb9c9', accentD:'#1b8b99', sky:['#ffeef4','#ffd6e4','#ffe8c6'], orb:'#fff6d6', orbGlow:'255,232,160',
    hillA:'#ffc3d4', hillB:'#f096b0', tree:'#ff9cc0', treeHi:'#ffd6e4', tree2:'#ff7fa8', branch:'#8a5638',
    haze:'255,240,225', shaft:'255,240,200', live:'255,246,214', bam:'#0f3a44', moteCol:'#fff2c8'
  },
  maple: {
    wallTop:'#7a3640', wallBot:'#55253a', paperA:'#ffe2bd', paperB:'#f7b98c',
    lattice:'#8f4a33', frame:'#5e2c22', woodD:'#3f1e1c', woodM:'#6e3628', woodHi:'#a85a35',
    floorB:'#8e4a30', floorA:'#c1723f', seam:'#6a3323', beam:'#4a2120', beamHi:'#8a4a2c',
    vig:'40,10,34', vigA:0.42, lanternA:'#ffe6b8', lanternB:'#ff9a5a', lanternRib:'#c05a2a', lanternGlow:'255,170,90',
    accent:'#e2553a', accentD:'#a8362a', sky:['#ffb15a','#ff7a52','#c9486a'], orb:'#ffe9a8', orbGlow:'255,190,110',
    hillA:'#c9506a', hillB:'#8f3358', tree:'#ff6a3a', treeHi:'#ffc94d', tree2:'#e23a2a', branch:'#4a2220',
    haze:'255,180,120', shaft:'255,190,120', live:'255,214,150', bam:'#3a1622', moteCol:'#ffd696'
  },
  bamboo: {
    wallTop:'#1c2a52', wallBot:'#131c3c', paperA:'#e8f3ff', paperB:'#a9c4e2',
    lattice:'#3d4f7a', frame:'#28345a', woodD:'#141a33', woodM:'#2a3358', woodHi:'#5d6fa0',
    floorB:'#1c2748', floorA:'#33436e', seam:'#151d38', beam:'#141c38', beamHi:'#3a4a78',
    vig:'6,10,28', vigA:0.50, lanternA:'#eaf8ff', lanternB:'#9fd6ff', lanternRib:'#5a86b8', lanternGlow:'150,210,255',
    accent:'#2fbf9a', accentD:'#1a7a66', sky:['#16244c','#1f3566','#2a4a78'], orb:'#f6f5e0', orbGlow:'210,230,255',
    hillA:'#1f3a5c', hillB:'#122442', tree:'#2a8a78', treeHi:'#5fc9a0', tree2:'#1c5f58', branch:'#123044',
    haze:'150,200,240', shaft:'170,215,255', live:'190,225,255', bam:'#0b2233', moteCol:'#d9f2ff'
  }
};
let bgCanvas = null, feverCanvas = null;
function bgRng(){ let s = 20261231; return function(){ s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
function bakeBg(){
  if(W <= 0 || H <= 0) return;
  const bw = W + OVERSCAN * 2, bh = H + OVERSCAN * 2;
  const T = THEMES[themeIdx], A = THEME_ART[T.id];
  bgCanvas = makeCanvas(bw, bh);
  { const x = bgCanvas.getContext('2d'); paintThemeBg(x, bw, bh, T, A, false); }
  feverCanvas = makeCanvas(bw, bh);
  { const x = feverCanvas.getContext('2d'); paintThemeBg(x, bw, bh, T, A, true); }
}
// white silhouette mask from a baked sprite (boss hit flash)
function makeWhiteMask(src){
  const c = makeCanvas(src.width, src.height); const x = c.getContext('2d');
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
  return c;
}

function paintThemeBg(x, w, h, T, A, fever){
  const cx = w / 2;
  const rng = bgRng();
  const floorY = h * 0.64;
  // 1 ─ back wall plaster
  let g = x.createLinearGradient(0, 0, 0, floorY);
  g.addColorStop(0, A.wallTop); g.addColorStop(1, A.wallBot);
  x.fillStyle = g; x.fillRect(0, 0, w, floorY + 1);
  // 2 ─ shoji screens across the back wall
  const sx0 = w * 0.05, sx1 = w * 0.95, sy0 = h * 0.072, sy1 = floorY - h * 0.052;
  const pg = x.createRadialGradient(cx, h * 0.30, 10, cx, h * 0.30, Math.max(w, h) * 0.56);
  pg.addColorStop(0, A.paperA); pg.addColorStop(0.5, A.paperB); pg.addColorStop(1, A.paperB);
  x.fillStyle = pg; x.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
  const cols = w > h ? 10 : 4, rows = w > h ? 4 : 7;
  const cw = (sx1 - sx0) / cols, chh = (sy1 - sy0) / rows;
  for(let r=0;r<rows;r++){
    for(let c=0;c<cols;c++){
      const v = rng();
      if(v < 0.5){ x.fillStyle = 'rgba(255,255,255,' + (0.05 + v * 0.16).toFixed(3) + ')'; x.fillRect(sx0 + c*cw, sy0 + r*chh, cw, chh); }
      else if(v > 0.80){ x.fillStyle = 'rgba(70,40,24,0.055)'; x.fillRect(sx0 + c*cw, sy0 + r*chh, cw, chh); }
    }
  }
  x.strokeStyle = A.lattice; x.lineWidth = Math.max(2, w * 0.0034); x.lineCap = 'butt';
  x.beginPath();
  for(let c=0;c<=cols;c++){ const lx = sx0 + c*cw; x.moveTo(lx, sy0); x.lineTo(lx, sy1); }
  for(let r=0;r<=rows;r++){ const ly2 = sy0 + r*chh; x.moveTo(sx0, ly2); x.lineTo(sx1, ly2); }
  x.stroke();
  x.strokeStyle = A.frame; x.lineWidth = Math.max(5, w * 0.009);
  x.strokeRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
  x.lineWidth = Math.max(3, w * 0.005);
  const panels = w > h ? 5 : 2;
  x.beginPath();
  for(let p=1;p<panels;p++){ const px = sx0 + (sx1 - sx0) * p / panels; x.moveTo(px, sy0); x.lineTo(px, sy1); }
  x.stroke();
  // 3 ─ round marumado window with the theme vista
  const wr = Math.min(w, h) * (w > h ? 0.165 : 0.168);
  const wx = cx, wy = h * 0.305;
  x.save();
  x.beginPath(); x.arc(wx, wy, wr, 0, TAU); x.clip();
  paintWindowVista(x, wx, wy, wr, T, A, rng);
  x.restore();
  x.lineWidth = wr * 0.13; x.strokeStyle = A.woodM; x.beginPath(); x.arc(wx, wy, wr + wr * 0.06, 0, TAU); x.stroke();
  x.lineWidth = wr * 0.04; x.strokeStyle = A.woodHi; x.beginPath(); x.arc(wx, wy, wr + wr * 0.115, 0, TAU); x.stroke();
  x.lineWidth = wr * 0.028; x.strokeStyle = A.woodD; x.beginPath(); x.arc(wx, wy, wr - wr * 0.02, 0, TAU); x.stroke();
  const winGlowCol = T.id === 'bamboo' ? '190,225,255' : (T.id === 'maple' ? '255,205,140' : '255,244,214');
  const wg = x.createRadialGradient(wx, wy, wr * 0.3, wx, wy, wr * 2.8);
  wg.addColorStop(0, 'rgba(' + winGlowCol + ',0.30)'); wg.addColorStop(0.45, 'rgba(' + winGlowCol + ',0.10)'); wg.addColorStop(1, 'rgba(' + winGlowCol + ',0)');
  x.fillStyle = wg; x.beginPath(); x.arc(wx, wy, wr * 2.8, 0, TAU); x.fill();
  // 4 ─ top beam, pillars, lintel
  g = x.createLinearGradient(0, 0, 0, h * 0.06);
  g.addColorStop(0, A.beam); g.addColorStop(0.72, A.beam); g.addColorStop(1, A.beamHi);
  x.fillStyle = g; x.fillRect(0, 0, w, h * 0.06);
  x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(0, h * 0.06, w, Math.max(3, h * 0.007));
  const pw = Math.max(18, w * 0.05);
  for(let side=0; side<2; side++){
    const px = side ? w - pw : 0;
    g = x.createLinearGradient(px, 0, px + pw, 0);
    g.addColorStop(0, side ? A.woodHi : A.woodD); g.addColorStop(0.38, A.woodM); g.addColorStop(1, side ? A.woodD : A.woodHi);
    x.fillStyle = g; x.fillRect(px, 0, pw, floorY);
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(side ? px : px + pw - 2, 0, 2, floorY);
  }
  x.fillStyle = A.frame; x.fillRect(0, sy1, w, floorY - sy1);
  x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect(0, sy1, w, 3);
  x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, floorY - h * 0.012, w, h * 0.012);
  // 5 ─ wooden floor in perspective
  g = x.createLinearGradient(0, floorY, 0, h);
  g.addColorStop(0, A.floorB); g.addColorStop(0.35, A.floorA); g.addColorStop(1, A.floorB);
  x.fillStyle = g; x.fillRect(0, floorY, w, h - floorY);
  const vpx = cx, vpy = floorY - (h - floorY) * 0.55;
  x.strokeStyle = hexA(A.seam, 0.52); x.lineWidth = Math.max(1.2, w * 0.0022);
  const nPlank = w > h ? 18 : 9;
  x.beginPath();
  for(let i=-nPlank;i<=nPlank;i++){
    const bx = cx + i * (w / nPlank) * 1.25;
    const t0 = (floorY - vpy) / (h - vpy);
    const x0 = vpx + (bx - vpx) * t0;
    x.moveTo(x0, floorY); x.lineTo(bx, h);
  }
  x.stroke();
  x.beginPath();
  for(let i=1;i<=6;i++){
    const yy = floorY + (h - floorY) * Math.pow(i / 6, 1.7);
    x.moveTo(0, yy); x.lineTo(w, yy);
  }
  x.stroke();
  const lp = x.createRadialGradient(cx, floorY + (h - floorY) * 0.26, 8, cx, floorY + (h - floorY) * 0.26, w * 0.44);
  lp.addColorStop(0, 'rgba(' + winGlowCol + ',0.40)'); lp.addColorStop(0.5, 'rgba(' + winGlowCol + ',0.13)'); lp.addColorStop(1, 'rgba(' + winGlowCol + ',0)');
  x.fillStyle = lp; x.fillRect(0, floorY, w, h - floorY);
  // 6 ─ hanging lanterns
  drawBgLantern(x, w * 0.145, h * 0.045, h * 0.10, A, 0.62);
  drawBgLantern(x, w * 0.855, h * 0.045, h * 0.10, A, 0.62);
  drawBgLantern(x, w * 0.305, h * 0.045, h * 0.075, A, 0.42);
  drawBgLantern(x, w * 0.695, h * 0.045, h * 0.075, A, 0.42);
  // 7 ─ hanging cloth banners
  drawClothBanner(x, w * 0.40, h * 0.045, w * 0.044, h * 0.125, A);
  drawClothBanner(x, w * 0.60, h * 0.045, w * 0.044, h * 0.125, A);
  // 8 ─ theme flourishes (branches / bamboo)
  paintThemeFlourish(x, w, h, T, A, floorY, rng);
  // 9 ─ light shafts + vignette
  x.save(); x.globalCompositeOperation = 'screen';
  for(let i=0;i<3;i++){
    const ox = cx - w * 0.36 + i * w * 0.24;
    const sg = x.createLinearGradient(ox, 0, ox + w * 0.30, h * 0.9);
    sg.addColorStop(0, 'rgba(' + A.shaft + ',' + (0.13 - i * 0.022).toFixed(3) + ')');
    sg.addColorStop(0.6, 'rgba(' + A.shaft + ',0.04)'); sg.addColorStop(1, 'rgba(' + A.shaft + ',0)');
    x.fillStyle = sg;
    x.beginPath(); x.moveTo(ox, 0); x.lineTo(ox + w * 0.085, 0); x.lineTo(ox + w * 0.38, h * 0.92); x.lineTo(ox + w * 0.22, h * 0.92); x.closePath(); x.fill();
  }
  x.restore();
  const R0 = Math.min(w, h) * 0.34, R1 = Math.hypot(w, h) * 0.60;
  const vg = x.createRadialGradient(cx, h * 0.48, R0, cx, h * 0.5, R1);
  vg.addColorStop(0, 'rgba(' + A.vig + ',0)'); vg.addColorStop(0.72, 'rgba(' + A.vig + ',' + (A.vigA * 0.2).toFixed(3) + ')'); vg.addColorStop(1, 'rgba(' + A.vig + ',' + A.vigA + ')');
  x.fillStyle = vg; x.fillRect(0, 0, w, h);
  // 10 ─ fever variant: warm rush overlay baked into the crossfade plate
  if(fever){
    const fg = x.createLinearGradient(0, 0, 0, h);
    fg.addColorStop(0, 'rgba(255,110,150,0.26)'); fg.addColorStop(0.5, 'rgba(255,150,80,0.15)'); fg.addColorStop(1, 'rgba(255,90,120,0.24)');
    x.fillStyle = fg; x.fillRect(0, 0, w, h);
    const fgr = x.createRadialGradient(cx, h * 0.46, 10, cx, h * 0.46, Math.max(w, h) * 0.62);
    fgr.addColorStop(0, 'rgba(255,235,150,0.32)'); fgr.addColorStop(0.6, 'rgba(255,170,90,0.10)'); fgr.addColorStop(1, 'rgba(255,90,140,0.16)');
    x.fillStyle = fgr; x.fillRect(0, 0, w, h);
  }
}

function drawBgLantern(x, lx, topY, drop, A, scale){
  const ry = drop * scale, rx = ry * 0.42;
  const cy = topY + drop * 0.5 + ry;
  x.strokeStyle = A.woodD; x.lineWidth = Math.max(1.5, rx * 0.08);
  x.beginPath(); x.moveTo(lx, topY); x.lineTo(lx, cy - ry); x.stroke();
  const gl = x.createRadialGradient(lx, cy, rx * 0.2, lx, cy, rx * 4.4);
  gl.addColorStop(0, 'rgba(' + A.lanternGlow + ',0.44)'); gl.addColorStop(0.5, 'rgba(' + A.lanternGlow + ',0.13)'); gl.addColorStop(1, 'rgba(' + A.lanternGlow + ',0)');
  x.fillStyle = gl; x.beginPath(); x.arc(lx, cy, rx * 4.4, 0, TAU); x.fill();
  const bg = x.createLinearGradient(lx - rx, 0, lx + rx, 0);
  bg.addColorStop(0, A.lanternB); bg.addColorStop(0.45, A.lanternA); bg.addColorStop(1, A.lanternB);
  x.fillStyle = bg; x.beginPath(); x.ellipse(lx, cy, rx, ry, 0, 0, TAU); x.fill();
  x.strokeStyle = hexA(A.lanternRib, 0.5); x.lineWidth = Math.max(1, rx * 0.05);
  for(let i=-2;i<=2;i++){
    const k = i / 3, ex = lx + rx * k * 0.92, eh = ry * Math.sqrt(Math.max(0, 1 - k * k * 0.85));
    x.beginPath(); x.moveTo(ex, cy - eh); x.quadraticCurveTo(lx + rx * k * 1.28, cy, ex, cy + eh); x.stroke();
  }
  x.fillStyle = A.woodD;
  x.fillRect(lx - rx * 0.55, cy - ry - ry * 0.12, rx * 1.1, ry * 0.16);
  x.fillRect(lx - rx * 0.42, cy + ry - ry * 0.04, rx * 0.84, ry * 0.13);
  x.strokeStyle = A.accent; x.lineWidth = Math.max(1.5, rx * 0.09);
  x.beginPath(); x.moveTo(lx, cy + ry + ry * 0.08); x.lineTo(lx, cy + ry + ry * 0.36); x.stroke();
}
function drawClothBanner(x, bx, topY, bw, bl, A){
  x.fillStyle = A.accent;
  x.beginPath();
  x.moveTo(bx - bw / 2, topY); x.lineTo(bx + bw / 2, topY);
  x.lineTo(bx + bw / 2, topY + bl); x.lineTo(bx, topY + bl - bw * 0.55); x.lineTo(bx - bw / 2, topY + bl);
  x.closePath(); x.fill();
  x.fillStyle = hexA(A.accentD, 0.85); x.fillRect(bx - bw / 2, topY, bw, bl * 0.12);
  x.strokeStyle = 'rgba(255,255,255,0.55)'; x.lineWidth = Math.max(1.5, bw * 0.08);
  x.beginPath(); x.arc(bx, topY + bl * 0.42, bw * 0.28, 0, TAU); x.stroke();
}
function paintWindowVista(x, wx, wy, wr, T, A, rng){
  const g = x.createLinearGradient(0, wy - wr, 0, wy + wr);
  g.addColorStop(0, A.sky[0]); g.addColorStop(0.55, A.sky[1]); g.addColorStop(1, A.sky[2]);
  x.fillStyle = g; x.fillRect(wx - wr, wy - wr, wr * 2, wr * 2);
  const isBam = T.id === 'bamboo';
  const orbX = wx + (isBam ? wr * 0.16 : wr * 0.30), orbY = wy - (isBam ? wr * 0.22 : wr * 0.24);
  const orbR = wr * (isBam ? 0.40 : 0.30);
  const og = x.createRadialGradient(orbX, orbY, orbR * 0.2, orbX, orbY, orbR * 3.4);
  og.addColorStop(0, 'rgba(' + A.orbGlow + ',0.85)'); og.addColorStop(0.35, 'rgba(' + A.orbGlow + ',0.35)'); og.addColorStop(1, 'rgba(' + A.orbGlow + ',0)');
  x.fillStyle = og; x.beginPath(); x.arc(orbX, orbY, orbR * 3.4, 0, TAU); x.fill();
  x.fillStyle = A.orb; x.beginPath(); x.arc(orbX, orbY, orbR, 0, TAU); x.fill();
  if(isBam){
    x.fillStyle = 'rgba(196,204,178,0.35)';
    x.beginPath(); x.arc(orbX - orbR * 0.3, orbY - orbR * 0.15, orbR * 0.20, 0, TAU); x.fill();
    x.beginPath(); x.arc(orbX + orbR * 0.25, orbY + orbR * 0.3, orbR * 0.14, 0, TAU); x.fill();
    x.beginPath(); x.arc(orbX + orbR * 0.05, orbY - orbR * 0.4, orbR * 0.10, 0, TAU); x.fill();
  }
  const hy = wy + wr * 0.42;
  x.fillStyle = A.hillA;
  x.beginPath(); x.moveTo(wx - wr, wy + wr); x.lineTo(wx - wr, hy);
  x.quadraticCurveTo(wx - wr * 0.45, hy - wr * 0.42, wx - wr * 0.05, hy - wr * 0.08);
  x.quadraticCurveTo(wx + wr * 0.3, hy - wr * 0.46, wx + wr * 0.62, hy - wr * 0.1);
  x.quadraticCurveTo(wx + wr * 0.85, hy - wr * 0.3, wx + wr, hy - wr * 0.05);
  x.lineTo(wx + wr, wy + wr); x.closePath(); x.fill();
  x.fillStyle = A.hillB;
  x.beginPath(); x.moveTo(wx - wr, wy + wr); x.lineTo(wx - wr, hy + wr * 0.22);
  x.quadraticCurveTo(wx - wr * 0.35, hy - wr * 0.02, wx + wr * 0.05, hy + wr * 0.24);
  x.quadraticCurveTo(wx + wr * 0.45, hy + wr * 0.02, wx + wr, hy + wr * 0.3);
  x.lineTo(wx + wr, wy + wr); x.closePath(); x.fill();
  if(T.id === 'sakura'){
    x.strokeStyle = A.branch; x.lineCap = 'round';
    x.lineWidth = wr * 0.09; x.beginPath(); x.moveTo(wx - wr * 1.05, wy + wr * 0.05); x.quadraticCurveTo(wx - wr * 0.55, wy - wr * 0.10, wx - wr * 0.05, wy + wr * 0.10); x.stroke();
    x.lineWidth = wr * 0.05; x.beginPath(); x.moveTo(wx - wr * 0.62, wy - wr * 0.06); x.quadraticCurveTo(wx - wr * 0.42, wy - wr * 0.36, wx - wr * 0.18, wy - wr * 0.44); x.stroke();
    blossomCluster(x, wx - wr * 0.62, wy - wr * 0.12, wr * 0.16, A, rng);
    blossomCluster(x, wx - wr * 0.30, wy - wr * 0.32, wr * 0.15, A, rng);
    blossomCluster(x, wx - wr * 0.08, wy + wr * 0.02, wr * 0.13, A, rng);
    blossomCluster(x, wx - wr * 0.88, wy - wr * 0.02, wr * 0.14, A, rng);
  } else if(T.id === 'maple'){
    x.strokeStyle = A.branch; x.lineCap = 'round';
    x.lineWidth = wr * 0.09; x.beginPath(); x.moveTo(wx + wr * 1.05, wy - wr * 0.05); x.quadraticCurveTo(wx + wr * 0.5, wy - wr * 0.22, wx + wr * 0.02, wy - wr * 0.02); x.stroke();
    x.lineWidth = wr * 0.05; x.beginPath(); x.moveTo(wx + wr * 0.62, wy - wr * 0.17); x.quadraticCurveTo(wx + wr * 0.42, wy - wr * 0.42, wx + wr * 0.16, wy - wr * 0.46); x.stroke();
    mapleCluster(x, wx + wr * 0.55, wy - wr * 0.2, wr * 0.18, A, rng);
    mapleCluster(x, wx + wr * 0.26, wy - wr * 0.40, wr * 0.16, A, rng);
    mapleCluster(x, wx + wr * 0.02, wy - wr * 0.04, wr * 0.15, A, rng);
  } else {
    for(let i=0;i<7;i++){
      const bx = wx - wr * 0.85 + i * wr * 0.28 + (rng() - 0.5) * wr * 0.1;
      const bw = wr * (0.045 + rng() * 0.03);
      bambooStalk(x, bx, wy - wr, wy + wr, bw, A, rng);
    }
  }
  const hz = x.createLinearGradient(0, wy + wr * 0.2, 0, wy + wr);
  hz.addColorStop(0, 'rgba(' + A.haze + ',0)'); hz.addColorStop(1, 'rgba(' + A.haze + ',0.55)');
  x.fillStyle = hz; x.fillRect(wx - wr, wy + wr * 0.2, wr * 2, wr * 0.8);
}
function blossomCluster(x, bx, by, r, A, rng){
  for(let i=0;i<5;i++){
    const a = rng() * TAU, d = rng() * r;
    const px = bx + Math.cos(a) * d, py = by + Math.sin(a) * d;
    const br = r * (0.42 + rng() * 0.3);
    x.fillStyle = i % 3 === 0 ? A.treeHi : A.tree;
    for(let k=0;k<5;k++){
      const pa = k * TAU / 5 + i;
      x.beginPath(); x.arc(px + Math.cos(pa) * br * 0.55, py + Math.sin(pa) * br * 0.55, br * 0.5, 0, TAU); x.fill();
    }
    x.fillStyle = '#fff0b8'; x.beginPath(); x.arc(px, py, br * 0.25, 0, TAU); x.fill();
  }
}
function drawMapleLeaf(x, px, py, R, rot, col){
  x.save(); x.translate(px, py); x.rotate(rot);
  x.fillStyle = col; x.beginPath();
  for(let i=0;i<10;i++){
    const a = i * Math.PI / 5 - Math.PI / 2;
    const rad = (i % 2) ? R * 0.42 : R * (i === 0 ? 1.15 : 0.92);
    const xx = Math.cos(a) * rad, yy = Math.sin(a) * rad;
    if(i) x.lineTo(xx, yy); else x.moveTo(xx, yy);
  }
  x.closePath(); x.fill();
  x.strokeStyle = 'rgba(90,30,10,0.35)'; x.lineWidth = Math.max(1, R * 0.08);
  x.beginPath(); x.moveTo(0, 0); x.lineTo(0, R * 0.9); x.stroke();
  x.restore();
}
function mapleCluster(x, bx, by, r, A, rng){
  for(let i=0;i<7;i++){
    const a = rng() * TAU, d = rng() * r;
    const px = bx + Math.cos(a) * d, py = by + Math.sin(a) * d;
    drawMapleLeaf(x, px, py, r * (0.42 + rng() * 0.3), rng() * TAU, i % 3 === 0 ? A.treeHi : (i % 3 === 1 ? A.tree : A.tree2));
  }
}
function bambooStalk(x, bx, top, bot, bw, A, rng){
  const seg = (bot - top) / 6;
  for(let s=0;s<6;s++){
    const y0 = top + s * seg, y1 = y0 + seg;
    x.fillStyle = s % 2 ? A.tree : A.tree2;
    x.fillRect(bx - bw / 2, y0, bw, seg - bw * 0.35);
    x.fillStyle = 'rgba(255,255,255,0.16)'; x.fillRect(bx - bw / 2, y1 - bw * 0.5, bw, bw * 0.22);
  }
  for(let i=0;i<4;i++){
    const ly = top + rng() * (bot - top) * 0.8;
    const dir = rng() < 0.5 ? -1 : 1;
    x.fillStyle = i % 2 ? A.tree : A.treeHi;
    x.beginPath();
    x.moveTo(bx + dir * bw * 0.3, ly);
    x.quadraticCurveTo(bx + dir * bw * 3.2, ly - bw * 1.2, bx + dir * bw * 5.0, ly + bw * 0.2);
    x.quadraticCurveTo(bx + dir * bw * 2.6, ly + bw * 0.25, bx + dir * bw * 0.3, ly);
    x.fill();
  }
}
function paintThemeFlourish(x, w, h, T, A, floorY, rng){
  x.save();
  if(T.id === 'sakura'){
    // blossom branches sweeping in from the top corners
    x.strokeStyle = A.branch; x.lineCap = 'round';
    x.lineWidth = Math.max(5, w * 0.012);
    x.beginPath(); x.moveTo(-w * 0.02, h * 0.115); x.quadraticCurveTo(w * 0.09, h * 0.075, w * 0.22, h * 0.125); x.stroke();
    x.lineWidth = Math.max(3, w * 0.007);
    x.beginPath(); x.moveTo(w * 0.085, h * 0.085); x.quadraticCurveTo(w * 0.13, h * 0.05, w * 0.185, h * 0.045); x.stroke();
    blossomCluster(x, w * 0.055, h * 0.085, w * 0.045, A, rng);
    blossomCluster(x, w * 0.155, h * 0.095, w * 0.042, A, rng);
    blossomCluster(x, w * 0.20, h * 0.065, w * 0.032, A, rng);
    x.lineWidth = Math.max(5, w * 0.011);
    x.beginPath(); x.moveTo(w * 1.02, h * 0.105); x.quadraticCurveTo(w * 0.93, h * 0.07, w * 0.83, h * 0.115); x.stroke();
    blossomCluster(x, w * 0.955, h * 0.085, w * 0.04, A, rng);
    blossomCluster(x, w * 0.86, h * 0.10, w * 0.036, A, rng);
  } else if(T.id === 'maple'){
    x.strokeStyle = A.branch; x.lineCap = 'round';
    x.lineWidth = Math.max(5, w * 0.012);
    x.beginPath(); x.moveTo(w * 1.02, h * 0.115); x.quadraticCurveTo(w * 0.90, h * 0.075, w * 0.77, h * 0.13); x.stroke();
    x.lineWidth = Math.max(3, w * 0.007);
    x.beginPath(); x.moveTo(w * 0.90, h * 0.085); x.quadraticCurveTo(w * 0.86, h * 0.05, w * 0.80, h * 0.04); x.stroke();
    mapleCluster(x, w * 0.94, h * 0.09, w * 0.045, A, rng);
    mapleCluster(x, w * 0.845, h * 0.10, w * 0.04, A, rng);
    mapleCluster(x, w * 0.80, h * 0.06, w * 0.032, A, rng);
    x.lineWidth = Math.max(5, w * 0.011);
    x.beginPath(); x.moveTo(-w * 0.02, h * 0.105); x.quadraticCurveTo(w * 0.07, h * 0.07, w * 0.17, h * 0.12); x.stroke();
    mapleCluster(x, w * 0.05, h * 0.085, w * 0.04, A, rng);
    mapleCluster(x, w * 0.14, h * 0.10, w * 0.036, A, rng);
  } else {
    // moonlit bamboo grove framing the sides (static part; live sway is drawn per frame)
    const stalks = [[w * 0.075, 0.020], [w * 0.115, 0.013], [w * 0.915, 0.018], [w * 0.95, 0.024]];
    for(let i=0;i<stalks.length;i++){
      const sx = stalks[i][0], bw = w * stalks[i][1];
      x.globalAlpha = 0.92;
      bambooStalk(x, sx, -h * 0.02, h * 1.02, bw, A, rng);
    }
    x.globalAlpha = 1;
  }
  x.restore();
}
// live theme layer (per frame, inside the camera transform): swaying bamboo, fireflies, drifting motes
function drawThemeLive(){
  const T = THEMES[themeIdx], A = THEME_ART[T.id];
  if(!SPR.mote) return;
  if(T.id === 'bamboo'){
    const cx = W / 2, cy = H * 0.305, rr0 = Math.min(W, H) * 0.168 * 2.3;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5 + 0.25 * Math.sin(timeNow * 1.3);
    const ms = rr0 * 0.9;
    ctx.drawImage(SPR.mote, cx - ms / 2, cy - ms / 2, ms, ms);
    ctx.restore();
    // fireflies drifting through the dojo
    for(let i=0;i<9;i++){
      const ph = i * 1.7;
      const fx = W * (0.12 + 0.76 * ((Math.sin(ph * 2.3 + timeNow * 0.23 * (1 + (i % 3) * 0.2)) + 1) / 2));
      const fy = H * (0.32 + 0.52 * ((Math.cos(ph * 1.9 + timeNow * 0.31 * (1 + (i % 2) * 0.25)) + 1) / 2));
      const al = 0.30 + 0.50 * Math.abs(Math.sin(timeNow * 1.6 + i * 1.3));
      const fr = (12 + (i % 3) * 5) * (U / 390);
      ctx.globalAlpha = al;
      ctx.drawImage(SPR.mote, fx - fr / 2, fy - fr / 2, fr, fr);
    }
    ctx.globalAlpha = 1;
    drawLiveBamboo(A);
  } else {
    // soft sun motes drifting up
    for(let i=0;i<8;i++){
      const ph = i * 2.1;
      const fx = W * ((0.08 + 0.84 * ((Math.sin(ph * 1.3 + timeNow * 0.11 * (1 + (i % 3) * 0.18)) + 1) / 2)));
      const fy = H * (0.12 + 0.78 * ((0.5 + 0.5 * Math.sin(ph + timeNow * 0.16 * (1 + (i % 2) * 0.2)))));
      const al = 0.18 + 0.32 * Math.abs(Math.sin(timeNow * 0.9 + i * 1.7));
      const fr = (9 + (i % 3) * 4) * (U / 390);
      ctx.globalAlpha = al;
      ctx.drawImage(SPR.mote, fx - fr / 2, fy - fr / 2, fr, fr);
    }
    ctx.globalAlpha = 1;
  }
}
function drawLiveBamboo(A){
  // two swaying foreground stalks (left + right edge) drawn live — cheap, low segment count
  ctx.save();
  ctx.lineCap = 'butt';
  for(let side=0; side<2; side++){
    const bx = side ? W - W * 0.045 : W * 0.045;
    const bw = Math.max(7, W * 0.016);
    const n = 7;
    for(let s=0;s<n;s++){
      const y0 = H * (s / n) - 4, y1 = H * ((s + 1) / n) + 4;
      const sway = Math.sin(timeNow * 0.8 + s * 0.55 + side * 1.4) * (3 + s * 1.6) * (U / 390);
      const sw2 = Math.sin(timeNow * 0.8 + (s + 1) * 0.55 + side * 1.4) * (3 + (s + 1) * 1.6) * (U / 390);
      ctx.fillStyle = hexA(A.bam, 0.72);
      ctx.beginPath();
      ctx.moveTo(bx - bw / 2 + sway, y0); ctx.lineTo(bx + bw / 2 + sway, y0);
      ctx.lineTo(bx + bw / 2 + sw2, y1 - 2); ctx.lineTo(bx - bw / 2 + sw2, y1 - 2);
      ctx.closePath(); ctx.fill();
    }
    // a few leaves near the top
    ctx.fillStyle = hexA(A.bam, 0.62);
    for(let i=0;i<3;i++){
      const ly = H * (0.10 + i * 0.07);
      const sway = Math.sin(timeNow * 0.8 + (i + 1) * 0.55 + side * 1.4) * (3 + (i + 1) * 1.6) * (U / 390);
      const dir = side ? -1 : 1;
      const lx = bx + sway;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(lx + dir * 26, ly - 16, lx + dir * 46, ly - 4);
      ctx.quadraticCurveTo(lx + dir * 24, ly + 5, lx, ly);
      ctx.fill();
    }
  }
  ctx.restore();
}

/* ───────────────────────────── canvas sizing ───────────────────────────── */
function isTouchDevice(){
  if(touchMode) return true;
  try{ if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; }catch(e){}
  return (navigator.maxTouchPoints || 0) > 0;
}
function computeHudUI(){
  const top = safeT + 8;
  // 44px minimum touch targets with a 2px gap between neighbours (0px overlap)
  const r = 17, hit = 22;
  const gap = W < 380 ? 45 : 47;
  ui.muteTitle = { x: W - 14 - r, y: safeT + 28, r, hit };
  ui.fullTitle = { x: ui.muteTitle.x - gap, y: safeT + 28, r, hit };
  ui.muteGame  = { x: W - 14 - r, y: top + 60, r, hit };
  ui.pause     = { x: ui.muteGame.x - gap, y: top + 60, r, hit };
  ui.full      = { x: ui.pause.x - gap, y: top + 60, r, hit };
  // centre column (wave pill + fever gauge + miss pips) sits between the score block and the right buttons
  const rightLeft = ui.full.x - hit;
  const avail = (rightLeft - 4 - W / 2) * 2;
  ui.centerW = Math.floor(clamp(avail, 64, 190));
  ui.gaugeW = ui.centerW;
  ui.centerY = (W < 356) ? top + 96 : top;
  ui.scoreMaxW = Math.max(64, Math.floor(W / 2 - ui.centerW / 2 - 18));
}
// Visual viewport is the area the user actually sees (no Safari toolbars / address bar).
// Fall back to innerWidth/innerHeight where visualViewport is missing or zoomed.
function viewportSize(){
  let w = window.innerWidth || 390, h = window.innerHeight || 844;
  try{
    const vv = window.visualViewport;
    if(vv && vv.width > 50 && vv.height > 50 && Math.abs((vv.scale || 1) - 1) < 0.01){
      w = vv.width; h = vv.height;
    }
  }catch(e){}
  return { w: Math.max(280, Math.round(w)), h: Math.max(320, Math.round(h)) };
}
function resize(){
  const vs = viewportSize();
  const nw = vs.w, nh = vs.h;
  touchMode = touchMode || isTouchDevice();
  lowFx = isTouchDevice();
  // DPR is fixed to 1 on every device: the canvas is baked 1:1 with CSS pixels so the
  // per-frame background / sprite blits are plain 1:1 copies (no high-DPI rescale on iOS).
  const ndpr = 1;
  if(nw === _lw && nh === _lh && ndpr === _ldpr) return;
  _lw = nw; _lh = nh; _ldpr = ndpr;
  W = nw; H = nh; DPR = ndpr;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  try{
    safeT = satEl ? (parseFloat(getComputedStyle(satEl).height) || 0) : 0;
    safeB = sabEl ? (parseFloat(getComputedStyle(sabEl).height) || 0) : 0;
  }catch(e){ safeT = 0; safeB = 0; }
  U = clamp(Math.min(W, H), 300, 560);
  GRAV = H * 1.25;
  computeHudUI();
  bakeBg();
  bakeAll();
}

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
  const fs1 = clamp(U * 0.041, 13.5, 17), fs2 = clamp(U * 0.033, 11.5, 14);
  const font1 = '700 ' + fs1 + 'px ' + F_UI, font2 = '700 ' + fs2 + 'px ' + F_UI;
  const w1 = measureOff(l1, font1), w2 = l2 ? measureOff(l2, font2) : 0;
  const padX = 18, padY = 11, gap = l2 ? 5 : 0;
  const w = Math.ceil(Math.max(w1, w2)) + padX * 2;
  const h = Math.ceil(fs1 * 1.25 + gap + (l2 ? fs2 * 1.25 : 0)) + padY * 2;
  const c = makeCanvas(w, h); const x = c.getContext('2d');
  swapCtx(x, () => {
    fillRR(ctx, 1, 1, w - 2, h - 2, Math.min(20, h / 2), 'rgba(22,28,44,0.9)', 'rgba(255,255,255,0.55)', 1.5);
    drawText(l1, w / 2, padY + fs1 * 0.62, { size: fs1, weight: 700, font: F_UI, fill: '#fffdf4' });
    if(l2) drawText(l2, w / 2, padY + fs1 * 1.25 + gap + fs2 * 0.62, { size: fs2, weight: 700, font: F_UI, fill: '#ffe27a' });
  });
  const fit = w > W - 16 ? (W - 16) / w : 1;
  toast = { c, w, h, t: 0, dur: dur || 3.4, fit };
}
function showFsToast(l1, l2){
  if(fsToastShown) return;
  fsToastShown = true;
  showToast(l1, l2, 3.6);
}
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
  // iPhone Safari has no Fullscreen API — explain once how to get a full-screen view instead
  showFsToast('이 브라우저는 전체화면 버튼이 없어요', '공유 → 홈 화면에 추가하면 꽉 차게 열려요');
}
function drawToast(){
  if(!toast) return;
  const k = toast.t / toast.dur;
  let al = 1;
  if(toast.t < 0.16) al = toast.t / 0.16;
  else if(k > 0.84) al = clamp((1 - k) / 0.16, 0, 1);
  const y = H - safeB - (state === 'playing' ? 104 : 34);
  ctx.save();
  ctx.globalAlpha = al;
  ctx.translate(W / 2, y);
  if(toast.fit && toast.fit !== 1) ctx.scale(toast.fit, toast.fit);
  ctx.drawImage(toast.c, -toast.w / 2, -toast.h / 2);
  ctx.restore();
}
function resizeSoon(){
  resize();
  setTimeout(resize, 90);
  setTimeout(resize, 320);
}

/* ───────────────────────────── drawing helpers ───────────────────────────── */
function drawText(text, x, y, o){
  ctx.save();
  ctx.font = (o.weight || 400) + ' ' + o.size + 'px ' + (o.font || F_UI);
  ctx.textAlign = o.align || 'center';
  ctx.textBaseline = o.baseline || 'middle';
  if(o.alpha != null) ctx.globalAlpha *= o.alpha;
  if(o.shadow){ ctx.fillStyle = o.shadow; ctx.fillText(text, x + (o.shx || 0), y + (o.shy != null ? o.shy : Math.max(2, o.size * 0.06))); }
  if(o.stroke && o.strokeW > 0){ ctx.lineJoin = 'round'; ctx.strokeStyle = o.stroke; ctx.lineWidth = o.strokeW; ctx.strokeText(text, x, y); }
  ctx.fillStyle = o.fill || '#fff';
  ctx.fillText(text, x, y);
  ctx.restore();
}

/* ───────────────────────────── offscreen sprite / text cache ─────────────────────────────
   Everything decorative (fruit, halves, boss, bomb, item, petals, buttons, title, overlays,
   banner text) is baked once into offscreen canvases and blitted per frame.  The visible
   canvas only does 1:1 drawImage calls + tiny flat fills — no gradients, no shadowBlur. */
function makeCanvas(w, h){
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
const _mcv = makeCanvas(8, 8);
const _mctx = _mcv.getContext('2d');
const MEASURE_CACHE = new Map();
function measureOff(text, fontStr){
  const k = fontStr + '\u0001' + text;
  let w = MEASURE_CACHE.get(k);
  if(w == null){
    _mctx.font = fontStr;
    w = _mctx.measureText(text).width;
    if(MEASURE_CACHE.size > 256) MEASURE_CACHE.clear();
    MEASURE_CACHE.set(k, w);
  }
  return w;
}
const TEXT_CACHE = new Map();
const TEXT_CACHE_MAX = 140;
function getTextSprite(text, o){
  const weight = o.weight || 400;
  const font = o.font || F_UI;
  const size = o.size;
  const sw = o.strokeW || 0;
  const key = text + '\u0001' + size + '\u0001' + weight + '\u0001' + font + '\u0001' + (o.fill || '') + '\u0001' + (o.stroke || '') + '\u0001' + sw + '\u0001' + (o.shadow || '') + '\u0001' + (o.shx || 0) + '\u0001' + (o.shy == null ? 'd' : o.shy);
  let sp = TEXT_CACHE.get(key);
  if(sp) return sp;
  const fontStr = weight + ' ' + size + 'px ' + font;
  const tw = measureOff(text, fontStr);
  const pad = Math.ceil(size * 0.22 + sw + 4);
  const w = Math.max(2, Math.ceil(tw + pad * 2));
  const h = Math.max(2, Math.ceil(size * 1.35 + pad * 2));
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  x.font = fontStr; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const cx = w / 2, cy = h / 2;
  if(o.shadow){ x.fillStyle = o.shadow; x.fillText(text, cx + (o.shx || 0), cy + (o.shy != null ? o.shy : Math.max(2, size * 0.06))); }
  if(o.stroke && sw > 0){ x.strokeStyle = o.stroke; x.lineWidth = sw; x.strokeText(text, cx, cy); }
  x.fillStyle = o.fill || '#fff';
  x.fillText(text, cx, cy);
  sp = { c, w, h, tw, ox: cx, oy: cy };
  if(TEXT_CACHE.size >= TEXT_CACHE_MAX) TEXT_CACHE.clear();
  TEXT_CACHE.set(key, sp);
  return sp;
}
// blit cached text; same option shape as drawText (o.fill must be a plain color string)
function blitText(text, x, y, o){
  const sp = getTextSprite(text, o);
  const align = o.align || 'center';
  let dx;
  if(align === 'center') dx = x - sp.w / 2;
  else if(align === 'right') dx = x - (sp.ox + sp.tw / 2);
  else dx = x - (sp.ox - sp.tw / 2);
  if(o.alpha != null && o.alpha !== 1){
    const ga = ctx.globalAlpha; ctx.globalAlpha = ga * o.alpha;
    ctx.drawImage(sp.c, dx, y - sp.h / 2);
    ctx.globalAlpha = ga;
  } else {
    ctx.drawImage(sp.c, dx, y - sp.h / 2);
  }
  return sp;
}
/* ───────────────────────────── numeric glyph strips ─────────────────────────────
   Score popups and the score/combo HUD change on every slice. Baking a fresh text canvas for each
   new number during gameplay caused a visible hitch, so digits (+ , X !) are pre-baked per text
   style into one strip and blitted 1:1; any text outside the strip falls back to blitText. */
const GLYPH_CHARS = '0123456789+,X!CRITPAY ';
const GLYPH_ATLAS = new Map();
const STYLE_CACHE = new Map();
function glyphStyleKey(o){
  return (o.weight || 400) + '|' + o.size + '|' + (o.font || F_UI) + '|' + (o.fill || '') + '|' + (o.stroke || '') + '|' + (o.strokeW || 0) + '|' + (o.shadow || '') + '|' + (o.shx || 0) + '|' + (o.shy == null ? 'd' : o.shy);
}
function getGlyphAtlas(o){
  const key = glyphStyleKey(o);
  let a = GLYPH_ATLAS.get(key);
  if(a) return a;
  const weight = o.weight || 400, font = o.font || F_UI, size = o.size, sw = o.strokeW || 0;
  const fontStr = weight + ' ' + size + 'px ' + font;
  // each glyph sits in a cell with stroke padding (padX) around its natural advance, so blitting
  // cell-by-cell keeps the exact kerning/advance of normal text rendering
  const padX = Math.ceil(sw / 2) + 2;
  const padY = Math.ceil(size * 0.22 + sw + 4);
  const h = Math.max(2, Math.ceil(size * 1.35 + padY * 2));
  const adv = [], sx = [], cw = []; let total = 0;
  for(let i=0;i<GLYPH_CHARS.length;i++){
    const tw = measureOff(GLYPH_CHARS[i], fontStr);
    const w = Math.max(2, Math.ceil(tw) + padX * 2);
    adv.push(tw); sx.push(total); cw.push(w); total += w;
  }
  const c = makeCanvas(total, h);
  const x = c.getContext('2d');
  x.font = fontStr; x.textAlign = 'left'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  const cy = h / 2;
  for(let i=0;i<GLYPH_CHARS.length;i++){
    const ch = GLYPH_CHARS[i], gx = sx[i] + padX;
    if(o.shadow){ x.fillStyle = o.shadow; x.fillText(ch, gx + (o.shx || 0), cy + (o.shy != null ? o.shy : Math.max(2, size * 0.06))); }
    if(o.stroke && sw > 0){ x.strokeStyle = o.stroke; x.lineWidth = sw; x.strokeText(ch, gx, cy); }
    x.fillStyle = o.fill || '#fff';
    x.fillText(ch, gx, cy);
  }
  const map = {};
  for(let i=0;i<GLYPH_CHARS.length;i++) map[GLYPH_CHARS[i]] = i;
  a = { c, h, adv, sx, cw, padX, map };
  if(GLYPH_ATLAS.size > 80) GLYPH_ATLAS.clear();
  GLYPH_ATLAS.set(key, a);
  return a;
}
// draws text from the 1:1 glyph strip; returns drawn width, or -1 (nothing drawn) when a char is missing
function drawGlyphRun(text, x, y, o, align){
  const a = getGlyphAtlas(o);
  let w = 0;
  for(let i=0;i<text.length;i++){ const k = a.map[text[i]]; if(k == null) return -1; w += a.adv[k]; }
  let pen;
  if(align === 'left') pen = x;
  else if(align === 'right') pen = x - w;
  else pen = x - w / 2;
  const dy = Math.round(y - a.h / 2);
  for(let i=0;i<text.length;i++){
    const k = a.map[text[i]];
    ctx.drawImage(a.c, a.sx[k], 0, a.cw[k], a.h, Math.round(pen) - a.padX, dy, a.cw[k], a.h);
    pen += a.adv[k];
  }
  return w;
}
function glyphRunWidth(text, o){
  const a = getGlyphAtlas(o);
  let w = 0;
  for(let i=0;i<text.length;i++){ const k = a.map[text[i]]; if(k == null) return -1; w += a.adv[k]; }
  return w;
}
// cached text styles for the gameplay HUD / popups (rebuilt per layout in bakeSprites)
const POPUP_COLORS = ['#ffffff', '#ffe27a', '#bfeaff', '#ffb0b0', '#a8e2ff', '#ffc4de', '#d6c8ff', '#ffeaa6'];
function popupStyle(color, big){
  const key = 'popup|' + color + '|' + (big ? 'b' : 's');
  let o = STYLE_CACHE.get(key);
  if(!o){
    const size = big ? clamp(U * 0.078, 23, 32) : clamp(U * 0.056, 17, 23.5);
    o = { size, font: F_TITLE, fill: color, stroke: 'rgba(34,22,28,0.72)', strokeW: size * 0.24, shadow: 'rgba(20,12,24,0.42)', shy: size * 0.07 };
    STYLE_CACHE.set(key, o);
  }
  return o;
}
function comboTier(c){ return c >= 20 ? 3 : c >= 12 ? 2 : c >= 6 ? 1 : 0; }
const COMBO_TIER_COL = ['#ff9d1e', '#ff5d8a', '#ffd24d', '#8ff4ff'];
function hudStyles(){
  let s = STYLE_CACHE.get('hud');
  if(s) return s;
  const sSize = clamp(U * 0.102, 30, 46);
  const sz = clamp(U * 0.068, 20, 30);
  const score = { size: sSize, font: F_TITLE, fill: '#ffffff', stroke: '#1d3457', strokeW: sSize * 0.15, shadow: 'rgba(20,24,40,0.28)', shy: 2.5 };
  const mkCombo = (fill) => ({ size: sz, font: F_TITLE, fill, stroke: '#ffffff', strokeW: sz * 0.22, shadow: 'rgba(70,34,10,0.4)', shy: 2 });
  const comboHot = mkCombo('#ff6aa8');
  const comboCool = mkCombo(COMBO_TIER_COL[0]);
  const comboT1 = mkCombo(COMBO_TIER_COL[1]);
  const comboT2 = mkCombo(COMBO_TIER_COL[2]);
  const comboT3 = mkCombo(COMBO_TIER_COL[3]);
  const tail = (o) => Object.assign({ align: 'left', fill: o.fill }, o);
  s = {
    score, scoreTail: Object.assign({ align: 'left' }, score),
    comboHot, comboCool, comboT1, comboT2, comboT3,
    comboHotTail: tail(comboHot), comboCoolTail: tail(comboCool), comboT1Tail: tail(comboT1), comboT2Tail: tail(comboT2), comboT3Tail: tail(comboT3)
  };
  STYLE_CACHE.set('hud', s);
  return s;
}
let SPR = {};
let titleHeroCanvas = null, titleStartSpr = null, titleSig = '';
let overlayCanvas = null, overlayKind = null;

function bakeAll(){
  TEXT_CACHE.clear();
  MEASURE_CACHE.clear();
  GLYPH_ATLAS.clear();
  STYLE_CACHE.clear();
  bakeSprites();
  bakeFeverFx();
  bakeTitle();
  if(state === 'over') bakeOverlay('over');
  else if(state === 'paused') bakeOverlay('paused');
  else { overlayCanvas = null; overlayKind = null; }
}

function star4Path(x, y, R, r){
  ctx.beginPath();
  for(let i=0;i<8;i++){
    const a = i * Math.PI / 4 - Math.PI / 2;
    const rad = (i % 2) ? r : R;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if(i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
function shieldPath(s){
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.85, -s * 0.62); ctx.lineTo(s * 0.85, s * 0.12);
  ctx.quadraticCurveTo(s * 0.8, s * 0.78, 0, s * 1.08);
  ctx.quadraticCurveTo(-s * 0.8, s * 0.78, -s * 0.85, s * 0.12);
  ctx.lineTo(-s * 0.85, -s * 0.62); ctx.closePath();
}
function heartPath(cx, cy, s){
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.88);
  ctx.bezierCurveTo(cx - s * 1.35, cy + s * 0.1, cx - s * 1.05, cy - s * 0.95, cx, cy - s * 0.32);
  ctx.bezierCurveTo(cx + s * 1.05, cy - s * 0.95, cx + s * 1.35, cy + s * 0.1, cx, cy + s * 0.88);
  ctx.closePath();
}

/* ───────────────────────────── target art ───────────────────────────── */
function drawWatermelonWhole(r){
  const g = ctx.createRadialGradient(-r*0.35, -r*0.4, r*0.1, 0, 0, r*1.08);
  g.addColorStop(0, '#9be86f'); g.addColorStop(0.45, '#3fae4a'); g.addColorStop(1, '#1c7a36');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
  ctx.strokeStyle = 'rgba(14,86,40,0.72)'; ctx.lineWidth = r*0.14; ctx.lineCap = 'round';
  for(let i=-2;i<=2;i++){
    const x = i * r * 0.44;
    ctx.beginPath(); ctx.moveTo(x - r*0.18, -r*1.1); ctx.quadraticCurveTo(x + r*0.15, 0, x - r*0.18, r*1.1); ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(-r*0.38, -r*0.42, r*0.28, r*0.16, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.38)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = 'rgba(16,80,36,0.5)'; ctx.lineWidth = Math.max(1.5, r*0.045); ctx.stroke();
}
function drawWatermelonHalf(r, sign){
  ctx.save();
  ctx.beginPath();
  if(sign < 0) ctx.rect(-r*1.05, -r*1.05, r*2.1, r*1.05); else ctx.rect(-r*1.05, 0, r*2.1, r*1.05);
  ctx.clip();
  drawWatermelonWhole(r);
  // red flesh semicircle on the cut line
  ctx.beginPath();
  if(sign < 0) ctx.arc(0, 0, r*0.85, Math.PI, TAU, false); else ctx.arc(0, 0, r*0.85, 0, Math.PI, false);
  ctx.closePath();
  const fg = ctx.createRadialGradient(0, sign*r*0.22, r*0.05, 0, 0, r*0.85);
  fg.addColorStop(0, '#ff9aa9'); fg.addColorStop(0.55, '#ff4d6d'); fg.addColorStop(1, '#e8315a');
  ctx.fillStyle = fg; ctx.fill();
  ctx.beginPath();
  if(sign < 0) ctx.arc(0, 0, r*0.9, Math.PI, TAU, false); else ctx.arc(0, 0, r*0.9, 0, Math.PI, false);
  ctx.strokeStyle = '#fff7ea'; ctx.lineWidth = r*0.1; ctx.lineCap = 'butt'; ctx.stroke();
  ctx.fillStyle = '#2a1418';
  const seeds = [[-0.42,0.28],[0.0,0.42],[0.42,0.26],[-0.2,0.55],[0.22,0.56]];
  for(const sd of seeds){
    ctx.beginPath(); ctx.ellipse(sd[0]*r, sign*sd[1]*r*0.92, r*0.045, r*0.085, 0.3*sd[0], 0, TAU); ctx.fill();
  }
  ctx.beginPath(); ctx.moveTo(-r*0.82, 0); ctx.lineTo(r*0.82, 0); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = r*0.045; ctx.stroke();
  ctx.restore();
}
function drawOrangeWhole(r){
  const g = ctx.createRadialGradient(-r*0.35, -r*0.4, r*0.08, 0, 0, r*1.05);
  g.addColorStop(0, '#ffe08a'); g.addColorStop(0.45, '#ffa62e'); g.addColorStop(1, '#e0690f');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.fillStyle = 'rgba(180,80,0,0.25)';
  const dots = [[0.3,-0.15],[-0.25,0.35],[0.42,0.34],[-0.5,-0.12],[0.05,0.56]];
  for(const d of dots){ ctx.beginPath(); ctx.arc(d[0]*r, d[1]*r, r*0.045, 0, TAU); ctx.fill(); }
  ctx.save(); ctx.translate(r*0.18, -r*0.86); ctx.rotate(-0.5);
  ctx.beginPath(); ctx.ellipse(0, 0, r*0.3, r*0.13, 0, 0, TAU); ctx.fillStyle = '#3fae4a'; ctx.fill();
  ctx.strokeStyle = 'rgba(20,80,30,.5)'; ctx.lineWidth = r*0.03; ctx.beginPath(); ctx.moveTo(-r*0.26, 0); ctx.lineTo(r*0.26, 0); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(-r*0.36, -r*0.42, r*0.26, r*0.14, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.42)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = 'rgba(150,70,5,0.5)'; ctx.lineWidth = r*0.045; ctx.stroke();
}
function drawOrangeHalf(r, sign){
  ctx.save();
  ctx.beginPath();
  if(sign < 0) ctx.rect(-r*1.05, -r*1.05, r*2.1, r*1.05); else ctx.rect(-r*1.05, 0, r*2.1, r*1.05);
  ctx.clip();
  drawOrangeWhole(r);
  ctx.beginPath();
  if(sign < 0) ctx.arc(0, 0, r*0.86, Math.PI, TAU, false); else ctx.arc(0, 0, r*0.86, 0, Math.PI, false);
  ctx.closePath();
  ctx.fillStyle = '#fff6e2'; ctx.fill();
  ctx.beginPath();
  if(sign < 0) ctx.arc(0, 0, r*0.78, Math.PI, TAU, false); else ctx.arc(0, 0, r*0.78, 0, Math.PI, false);
  ctx.closePath();
  const fg = ctx.createRadialGradient(0, sign*r*0.2, r*0.05, 0, 0, r*0.8);
  fg.addColorStop(0, '#ffe9a8'); fg.addColorStop(0.7, '#ffc247'); fg.addColorStop(1, '#ffa52e');
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = Math.max(1.2, r*0.035);
  for(let i=1;i<6;i++){
    const a = (sign < 0 ? Math.PI : 0) + i * Math.PI / 6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a)*r*0.76, Math.sin(a)*r*0.76); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(-r*0.8, 0); ctx.lineTo(r*0.8, 0); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = r*0.045; ctx.stroke();
  ctx.restore();
}
function drawPeachWhole(r){
  const g = ctx.createRadialGradient(-r*0.35, -r*0.4, r*0.08, 0, 0, r*1.05);
  g.addColorStop(0, '#fff0f4'); g.addColorStop(0.5, '#ffb9cc'); g.addColorStop(1, '#ff7fa3');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(200,70,110,0.38)'; ctx.lineWidth = r*0.07; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r*0.06, -r*0.96); ctx.quadraticCurveTo(r*0.42, 0, r*0.06, r*0.96); ctx.stroke();
  ctx.save(); ctx.translate(-r*0.12, -r*0.84); ctx.rotate(0.55);
  ctx.beginPath(); ctx.ellipse(0, 0, r*0.3, r*0.13, 0, 0, TAU); ctx.fillStyle = '#4bb85a'; ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(-r*0.36, -r*0.4, r*0.25, r*0.13, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.48)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.strokeStyle = 'rgba(190,60,100,0.45)'; ctx.lineWidth = r*0.045; ctx.stroke();
}
function drawPeachHalf(r, sign){
  ctx.save();
  ctx.beginPath();
  if(sign < 0) ctx.rect(-r*1.05, -r*1.05, r*2.1, r*1.05); else ctx.rect(-r*1.05, 0, r*2.1, r*1.05);
  ctx.clip();
  drawPeachWhole(r);
  ctx.beginPath();
  if(sign < 0) ctx.arc(0, 0, r*0.86, Math.PI, TAU, false); else ctx.arc(0, 0, r*0.86, 0, Math.PI, false);
  ctx.closePath();
  const fg = ctx.createRadialGradient(0, sign*r*0.22, r*0.05, 0, 0, r*0.86);
  fg.addColorStop(0, '#fff7f9'); fg.addColorStop(0.6, '#ffd6e1'); fg.addColorStop(1, '#ff9fb9');
  ctx.fillStyle = fg; ctx.fill();
  // pit
  const pg = ctx.createRadialGradient(r*0.08, sign*r*0.1, r*0.03, 0, sign*r*0.2, r*0.34);
  pg.addColorStop(0, '#d99a63'); pg.addColorStop(0.6, '#a86a3c'); pg.addColorStop(1, '#7a4a26');
  ctx.beginPath(); ctx.ellipse(0, sign*r*0.22, r*0.24, r*0.3, 0, 0, TAU); ctx.fillStyle = pg; ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,20,0.6)'; ctx.lineWidth = r*0.04; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r*0.82, 0); ctx.lineTo(r*0.82, 0); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = r*0.045; ctx.stroke();
  ctx.restore();
}
function drawBambooWhole(r){
  const hw = r*0.62, hh = r*1.3;
  const g = ctx.createLinearGradient(-hw, 0, hw, 0);
  g.addColorStop(0, '#3c8f36'); g.addColorStop(0.3, '#b7ec78'); g.addColorStop(0.55, '#7ccc55'); g.addColorStop(1, '#2f7a2e');
  rr(ctx, -hw, -hh, hw*2, hh*2, hw*0.36);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(26,80,28,0.65)'; ctx.lineWidth = Math.max(1.5, r*0.05); ctx.stroke();
  for(const yy of [-hh*0.34, hh*0.34]){
    ctx.beginPath(); ctx.moveTo(-hw, yy); ctx.lineTo(hw, yy);
    ctx.strokeStyle = 'rgba(24,76,26,0.75)'; ctx.lineWidth = Math.max(2, r*0.085); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-hw, yy - r*0.07); ctx.lineTo(hw, yy - r*0.07);
    ctx.strokeStyle = 'rgba(230,255,190,0.6)'; ctx.lineWidth = Math.max(1, r*0.035); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(0, -hh, hw*0.86, r*0.13, 0, 0, TAU); ctx.fillStyle = '#f7f1b8'; ctx.fill();
  ctx.strokeStyle = 'rgba(40,96,40,0.7)'; ctx.lineWidth = Math.max(1.2, r*0.04); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -hh, hw*0.5, r*0.07, 0, 0, TAU); ctx.fillStyle = '#b9d98a'; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-hw*0.45, 0, hw*0.16, hh*0.6, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.26)'; ctx.fill();
}
function drawBambooHalf(r, sign){
  const hw = r*0.62, hh = r*1.3;
  ctx.save();
  ctx.beginPath();
  if(sign < 0) ctx.rect(-hw*1.3, -hh*1.2, hw*2.6, hh*1.2 + r*0.02); else ctx.rect(-hw*1.3, -r*0.02, hw*2.6, hh*1.2 + r*0.02);
  ctx.clip();
  drawBambooWhole(r);
  ctx.fillStyle = '#f7f1b8'; ctx.fillRect(-hw, -r*0.07, hw*2, r*0.14);
  ctx.strokeStyle = 'rgba(40,96,40,0.55)'; ctx.lineWidth = Math.max(1.2, r*0.04);
  ctx.strokeRect(-hw + r*0.02, -r*0.07, hw*2 - r*0.04, r*0.14);
  ctx.beginPath(); ctx.ellipse(0, 0, hw*0.5, r*0.05, 0, 0, TAU); ctx.fillStyle = '#c9e09a'; ctx.fill();
  ctx.restore();
}
function drawDarumaWhole(r){
  const g = ctx.createRadialGradient(-r*0.32, -r*0.42, r*0.08, 0, 0, r*1.1);
  g.addColorStop(0, '#fff8c9'); g.addColorStop(0.4, '#ffd95a'); g.addColorStop(0.8, '#f0a81c'); g.addColorStop(1, '#c0750a');
  ctx.beginPath(); ctx.ellipse(0, 0, r*0.86, r, 0, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#a35f06'; ctx.lineWidth = r*0.05; ctx.stroke();
  ctx.strokeStyle = '#d23a3a'; ctx.lineWidth = r*0.07; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, r*0.46, r*0.24, 0.3, Math.PI*1.75); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -r*0.2, r*0.52, r*0.42, 0, 0, TAU); ctx.fillStyle = '#fffaf0'; ctx.fill();
  ctx.strokeStyle = '#231a12'; ctx.fillStyle = '#231a12'; ctx.lineWidth = r*0.065; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r*0.34, -r*0.4); ctx.quadraticCurveTo(-r*0.22, -r*0.5, -r*0.1, -r*0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r*0.1, -r*0.4); ctx.quadraticCurveTo(r*0.22, -r*0.5, r*0.34, -r*0.4); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-r*0.21, -r*0.24, r*0.075, r*0.095, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r*0.21, -r*0.24, r*0.075, r*0.095, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,120,120,0.5)';
  ctx.beginPath(); ctx.arc(-r*0.36, -r*0.04, r*0.085, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r*0.36, -r*0.04, r*0.085, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-r*0.44, -r*0.6, r*0.15, r*0.085, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.48)'; ctx.fill();
}
function drawDarumaHalf(r, sign){
  ctx.save();
  ctx.beginPath();
  if(sign < 0) ctx.rect(-r*1.05, -r*1.1, r*2.1, r*1.1); else ctx.rect(-r*1.05, 0, r*2.1, r*1.1);
  ctx.clip();
  drawDarumaWhole(r);
  ctx.beginPath();
  if(sign < 0) ctx.arc(0, 0, r*0.8, Math.PI, TAU, false); else ctx.arc(0, 0, r*0.8, 0, Math.PI, false);
  ctx.closePath();
  const fg = ctx.createRadialGradient(0, sign*r*0.2, r*0.04, 0, 0, r*0.82);
  fg.addColorStop(0, '#fffbe0'); fg.addColorStop(0.55, '#ffe680'); fg.addColorStop(1, '#f2b220');
  ctx.fillStyle = fg; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(-r*0.22, sign*r*0.3, r*0.06, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r*0.28, sign*r*0.24, r*0.045, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r*0.05, sign*r*0.5, r*0.05, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-r*0.78, 0); ctx.lineTo(r*0.78, 0); ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = r*0.045; ctx.stroke();
  ctx.restore();
}
function drawDummyWhole(r){
  const g = ctx.createRadialGradient(-r*0.3, -r*0.35, r*0.1, 0, 0, r*1.05);
  g.addColorStop(0, '#f5d29b'); g.addColorStop(0.6, '#d09a56'); g.addColorStop(1, '#96602c');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#6e4318'; ctx.lineWidth = r*0.055; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r*0.94, 0, TAU); ctx.clip();
  ctx.strokeStyle = 'rgba(110,67,24,0.35)'; ctx.lineWidth = r*0.035; ctx.lineCap = 'round';
  for(let i=-2;i<=2;i++){ ctx.beginPath(); ctx.moveTo(-r, i*r*0.38); ctx.quadraticCurveTo(0, i*r*0.38 + r*0.12, r, i*r*0.38); ctx.stroke(); }
  ctx.restore();
  const rr3 = [0.74, 0.52, 0.3], cols = ['#fff3e2', '#e8483f', '#fff3e2'];
  for(let i=0;i<3;i++){ ctx.beginPath(); ctx.arc(0, 0, r*rr3[i], 0, TAU); ctx.fillStyle = cols[i]; ctx.fill(); ctx.strokeStyle = 'rgba(110,67,24,.35)'; ctx.lineWidth = Math.max(1, r*0.02); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, r*0.14, 0, TAU); ctx.fillStyle = '#e8483f'; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, r*0.95, 0, TAU); ctx.clip();
  ctx.fillStyle = '#e8483f'; ctx.fillRect(-r, -r*0.98, r*2, r*0.26);
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-r, -r*0.98, r*2, r*0.06);
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(-r*0.36, -r*0.4, r*0.25, r*0.13, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fill();
}
function drawDummyHalf(r, sign){
  ctx.save();
  ctx.beginPath();
  if(sign < 0) ctx.rect(-r*1.05, -r*1.1, r*2.1, r*1.1); else ctx.rect(-r*1.05, 0, r*2.1, r*1.1);
  ctx.clip();
  drawDummyWhole(r);
  ctx.beginPath();
  if(sign < 0) ctx.arc(0, 0, r*0.85, Math.PI, TAU, false); else ctx.arc(0, 0, r*0.85, 0, Math.PI, false);
  ctx.closePath();
  const fg = ctx.createRadialGradient(0, sign*r*0.2, r*0.04, 0, 0, r*0.86);
  fg.addColorStop(0, '#fbe6c2'); fg.addColorStop(0.7, '#e5b377'); fg.addColorStop(1, '#c48b4c');
  ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(120,74,28,0.4)'; ctx.lineWidth = Math.max(1.2, r*0.035);
  for(let i=1;i<3;i++){ ctx.beginPath(); ctx.arc(0, 0, r*0.85*(i/3), sign < 0 ? Math.PI : 0, sign < 0 ? TAU : Math.PI, false); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-r*0.8, 0); ctx.lineTo(r*0.8, 0); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = r*0.045; ctx.stroke();
  ctx.restore();
}
const ITEM_DEF = {
  shield: { color:'#2f9cf0', color2:'#a8e2ff', label:'실드' },
  double: { color:'#ff4d94', color2:'#ffc4de', label:'2×' },
  slow:   { color:'#7c5cff', color2:'#d6c8ff', label:'슬로우' },
  nova:   { color:'#ff9a1e', color2:'#ffeaa6', label:'일섬' }
};
// baked once into an offscreen sprite (see bakeSprites) — origin is the item center
function drawItemOrbArt(sub, r){
  const def = ITEM_DEF[sub] || ITEM_DEF.shield;
  ctx.beginPath(); ctx.arc(0, 0, r*1.4, 0, TAU); ctx.fillStyle = hexA(def.color, 0.2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r*1.22, 0, TAU); ctx.strokeStyle = hexA(def.color2, 0.9); ctx.lineWidth = Math.max(2, r*0.09); ctx.stroke();
  const g = ctx.createRadialGradient(-r*0.3, -r*0.35, r*0.08, 0, 0, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, def.color2); g.addColorStop(1, def.color);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = Math.max(2, r*0.09); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff';
  if(sub === 'shield'){
    shieldPath(r*0.48); ctx.fill();
    ctx.strokeStyle = hexA(def.color, 0.75); ctx.lineWidth = Math.max(1.5, r*0.07);
    ctx.beginPath(); ctx.moveTo(0, -r*0.22); ctx.lineTo(0, r*0.3); ctx.moveTo(-r*0.2, 0); ctx.lineTo(r*0.2, 0); ctx.stroke();
  } else if(sub === 'double'){
    drawText('2×', 0, 1, { size: r*0.92, font: F_TITLE, fill: '#fff', stroke: 'rgba(150,20,80,0.55)', strokeW: Math.max(2, r*0.12) });
  } else if(sub === 'slow'){
    ctx.lineWidth = Math.max(2, r*0.13); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r*0.42, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r*0.28); ctx.moveTo(0, 0); ctx.lineTo(r*0.2, r*0.1); ctx.stroke();
  } else {
    star4Path(0, 0, r*0.58, r*0.22); ctx.fill();
    ctx.strokeStyle = hexA(def.color, 0.7); ctx.lineWidth = Math.max(1.5, r*0.07);
    ctx.beginPath(); ctx.arc(0, 0, r*0.58, -0.9, 0.6); ctx.stroke();
  }
  drawText(def.label, 0, r*1.52, { size: Math.max(11, r*0.5), weight: 700, font: F_UI, fill: '#fff', stroke: hexA('#1a2238', 0.78), strokeW: 3.5 });
}
function drawItemOrb(t){
  const sp = SPR.items && (SPR.items[t.sub] || SPR.items.shield);
  if(!sp) return;
  const pulse = 1 + 0.06 * Math.sin(timeNow * 6 + t.x * 0.01);
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.scale(pulse, pulse);
  const half = sp.half;
  ctx.drawImage(sp.c, -half, -half);
  ctx.restore();
}
// static bomb body baked once (no warning ring / spark)
function drawBombArt(r){
  // fuse
  ctx.strokeStyle = '#5d4630'; ctx.lineWidth = Math.max(2.5, r*0.14); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r*0.25, -r*0.9); ctx.quadraticCurveTo(r*0.72, -r*1.35, r*0.95, -r*1.05); ctx.stroke();
  // cap
  fillRR(ctx, -r*0.3, -r*1.02, r*0.6, r*0.34, r*0.1, '#4a4f5c', 'rgba(10,12,18,0.7)', Math.max(1.5, r*0.06));
  // body
  const g = ctx.createRadialGradient(-r*0.35, -r*0.4, r*0.08, 0, 0, r*1.08);
  g.addColorStop(0, '#6d7686'); g.addColorStop(0.45, '#2b303b'); g.addColorStop(1, '#07090d');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(5,7,10,0.85)'; ctx.lineWidth = r*0.06; ctx.stroke();
  // skull-ish X mark
  ctx.strokeStyle = 'rgba(255,86,96,0.9)'; ctx.lineWidth = Math.max(2, r*0.13); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r*0.26, -r*0.26); ctx.lineTo(r*0.26, r*0.26); ctx.moveTo(r*0.26, -r*0.26); ctx.lineTo(-r*0.26, r*0.26); ctx.stroke();
  // highlight
  ctx.beginPath(); ctx.ellipse(-r*0.38, -r*0.42, r*0.26, r*0.14, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fill();
}
function drawBomb(t){
  const r = t.r;
  ctx.save();
  ctx.translate(t.x, t.y);
  // warning halo
  const warn = 0.16 + 0.1 * Math.sin(timeNow * 9 + t.x);
  ctx.beginPath(); ctx.arc(0, 0, r*1.28, 0, TAU); ctx.strokeStyle = 'rgba(255,70,80,' + warn + ')'; ctx.lineWidth = Math.max(3, r*0.14); ctx.stroke();
  ctx.rotate(t.rot * 0.5);
  const sp = SPR.bomb;
  if(sp){
    const half = sp.half;
    ctx.drawImage(sp.c, -half, -half);
  }
  // flickering fuse spark (flat two circles + star — no gradient)
  const fl = 0.8 + 0.4 * Math.sin(timeNow * 26 + t.y);
  ctx.save(); ctx.translate(r*0.95, -r*1.05);
  ctx.fillStyle = 'rgba(255,176,48,0.85)'; ctx.beginPath(); ctx.arc(0, 0, r*0.42*fl, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,246,190,0.95)'; ctx.beginPath(); ctx.arc(0, 0, r*0.2*fl, 0, TAU); ctx.fill();
  star4Path(0, 0, r*0.34*fl, r*0.12); ctx.fillStyle = '#fff6c2'; ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawTarget(t){
  if(t.kind === 'bomb'){ drawBomb(t); return; }
  if(t.kind === 'item'){ drawItemOrb(t); return; }
  const sp = SPR.fruits && SPR.fruits[t.type];
  if(!sp) return;
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.rotate(t.rot);
  const half = sp.half;
  ctx.drawImage(sp.whole, -half, -half);
  ctx.restore();
}
function drawHalf(h){
  const sp = SPR.fruits && SPR.fruits[h.type];
  if(!sp) return;
  const img = h.sign < 0 ? sp.halfN : sp.halfP;
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(h.rot);
  if(h.t > 2.3) ctx.globalAlpha = clamp((3.2 - h.t) / 0.9, 0, 1);
  const half = sp.half;
  ctx.drawImage(img, -half, -half);
  ctx.restore();
}

/* ───────────────────────────── boss art ───────────────────────────── */
function drawBoss(b){
  const cx = b.x + (b.kx || 0), cy = b.y + (b.ky || 0) + Math.sin(timeNow * 2.6) * b.r * 0.03;
  const sc = b.entering > 0 ? Math.max(0.02, 1 - easeOutCubic(1 - b.entering / 0.55)) : 1;
  const wob = 1 + Math.sin(timeNow * 22) * 0.022 * b.wob;
  const sq = b.squash || 0;
  const S = Math.max(0.02, sc) * wob;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(S * (1 + sq * 0.085), S * (1 - sq * 0.07));
  // timer ring
  const frac = clamp(b.t / b.maxT, 0, 1);
  ctx.beginPath(); ctx.arc(0, 0, b.r * 1.32, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 8; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.r * 1.32, -Math.PI/2, -Math.PI/2 + TAU * frac);
  ctx.strokeStyle = frac > 0.5 ? '#3fd09b' : (frac > 0.25 ? '#ffb320' : '#ff4d5e'); ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.stroke();
  const sp = b.variant === 'daruma' ? SPR.bossDaruma : SPR.bossDrum;
  const half = SPR.bossHalf || Math.ceil(b.r * 1.34);
  if(sp) ctx.drawImage(sp, -half, -half);
  const dmg = 1 - b.hp / b.maxHp;
  if(dmg > 0.12) drawCracks(b.r, dmg, b.bi);
  if(b.hitFlash > 0){
    // white silhouette flash (pre-baked mask) — reads as a real hit-spark frame
    const wm = b.variant === 'daruma' ? SPR.bossWhiteDaruma : SPR.bossWhiteDrum;
    if(wm){ ctx.globalAlpha = clamp(b.hitFlash, 0, 1) * 0.88; ctx.drawImage(wm, -half, -half); ctx.globalAlpha = 1; }
    else {
      ctx.beginPath();
      if(b.variant === 'daruma') ctx.ellipse(0, 0, b.r*0.88, b.r, 0, 0, TAU); else ctx.arc(0, 0, b.r, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,' + (b.hitFlash * 0.55) + ')'; ctx.fill();
    }
  }
  ctx.restore();
  // HP bar below the boss (screen space, stable)
  const bw = b.r * 1.9, bh = 12, bx = b.x - bw/2, by = b.y + b.r * 1.46;
  fillRR(ctx, bx - 3, by - 3, bw + 6, bh + 6, 9, 'rgba(18,22,38,0.4)');
  fillRR(ctx, bx, by, bw, bh, 7, 'rgba(255,255,255,0.6)');
  const hpw = bw * clamp(b.hp / b.maxHp, 0, 1);
  if(hpw > 1){
    fillRR(ctx, bx, by, hpw, bh, 7, '#ff8a2a');
    fillRR(ctx, bx + 2, by + 2, Math.max(0, hpw - 4), bh * 0.32, 4, 'rgba(255,255,255,0.4)');
  }
  blitText('HP ' + Math.max(0, Math.ceil(b.hp)) + ' / ' + b.maxHp + '  ·  ' + Math.max(0, Math.ceil(b.t)) + '초', cx, by + bh + 16, { size: clamp(U * 0.046, 14.5, 20), font: F_TITLE, fill: '#fff', stroke: 'rgba(26,22,44,0.75)', strokeW: 4.5, align: 'center' });
}
function drawBossDaruma(b){
  const r = b.r;
  const g = ctx.createRadialGradient(-r*0.32, -r*0.42, r*0.1, 0, 0, r*1.15);
  g.addColorStop(0, '#fff8c9'); g.addColorStop(0.35, '#ffd95a'); g.addColorStop(0.75, '#f0a81c'); g.addColorStop(1, '#c0750a');
  ctx.beginPath(); ctx.ellipse(0, 0, r*0.88, r, 0, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#a35f06'; ctx.lineWidth = r*0.045; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -r*1.02, r*0.11, 0, TAU); ctx.fillStyle = '#ffd24d'; ctx.fill(); ctx.strokeStyle = '#a35f06'; ctx.lineWidth = r*0.03; ctx.stroke();
  ctx.strokeStyle = '#d23a3a'; ctx.lineWidth = r*0.075; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, r*0.48, r*0.26, 0.3, Math.PI*1.75); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, r*0.48, r*0.11, 1.2, Math.PI*2.1); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -r*0.22, r*0.52, r*0.42, 0, 0, TAU); ctx.fillStyle = '#fffaf0'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,80,10,0.4)'; ctx.lineWidth = r*0.025; ctx.stroke();
  ctx.strokeStyle = '#231a12'; ctx.fillStyle = '#231a12'; ctx.lineWidth = r*0.07; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r*0.34, -r*0.42); ctx.quadraticCurveTo(-r*0.22, -r*0.52, -r*0.09, -r*0.42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r*0.09, -r*0.42); ctx.quadraticCurveTo(r*0.22, -r*0.52, r*0.34, -r*0.42); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-r*0.21, -r*0.25, r*0.075, r*0.095, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(r*0.21, -r*0.25, r*0.075, r*0.095, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-r*0.235, -r*0.28, r*0.025, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r*0.185, -r*0.28, r*0.025, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,120,120,0.55)';
  ctx.beginPath(); ctx.arc(-r*0.36, -r*0.05, r*0.09, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(r*0.36, -r*0.05, r*0.09, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#231a12'; ctx.lineWidth = r*0.05;
  ctx.beginPath(); ctx.moveTo(-r*0.16, -r*0.02); ctx.quadraticCurveTo(0, -r*0.12, r*0.16, -r*0.02); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -r*0.05); ctx.lineTo(0, r*0.04); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-r*0.45, -r*0.62, r*0.16, r*0.09, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fill();
  if(b.hitFlash > 0){ ctx.beginPath(); ctx.ellipse(0, 0, r*0.88, r, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,' + (b.hitFlash * 0.65) + ')'; ctx.fill(); }
}
function drawBossDrum(b){
  const r = b.r;
  const rg = ctx.createRadialGradient(-r*0.3, -r*0.35, r*0.2, 0, 0, r*1.05);
  rg.addColorStop(0, '#d49a58'); rg.addColorStop(0.6, '#a8652c'); rg.addColorStop(1, '#6e3b12');
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = rg; ctx.fill();
  ctx.strokeStyle = '#5a2f0d'; ctx.lineWidth = r*0.04; ctx.stroke();
  // rim studs
  for(let i=0;i<12;i++){
    const a = i * TAU / 12 + 0.2;
    ctx.beginPath(); ctx.arc(Math.cos(a)*r*0.9, Math.sin(a)*r*0.9, r*0.045, 0, TAU);
    ctx.fillStyle = '#ffd56b'; ctx.fill(); ctx.strokeStyle = 'rgba(90,47,13,.7)'; ctx.lineWidth = r*0.015; ctx.stroke();
  }
  // drum face
  const fg = ctx.createRadialGradient(-r*0.25, -r*0.3, r*0.1, 0, 0, r*0.8);
  fg.addColorStop(0, '#fffdf2'); fg.addColorStop(0.7, '#ffe9b8'); fg.addColorStop(1, '#f3c97d');
  ctx.beginPath(); ctx.arc(0, 0, r*0.78, 0, TAU); ctx.fillStyle = fg; ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,20,.5)'; ctx.lineWidth = r*0.03; ctx.stroke();
  // red tomoe swirl
  ctx.fillStyle = '#e03a3a'; ctx.strokeStyle = '#e03a3a'; ctx.lineCap = 'round';
  for(let i=0;i<3;i++){
    ctx.save(); ctx.rotate(i * TAU / 3);
    ctx.beginPath(); ctx.arc(0, -r*0.3, r*0.155, 0, TAU); ctx.fill();
    ctx.lineWidth = r*0.11; ctx.beginPath(); ctx.arc(0, -r*0.02, r*0.28, -Math.PI*0.92, -Math.PI*0.32); ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, r*0.13, 0, TAU); ctx.fillStyle = '#b32424'; ctx.fill();
  if(b.hitFlash > 0){ ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,' + (b.hitFlash * 0.65) + ')'; ctx.fill(); }
}
function drawCracks(r, dmg, seed){
  ctx.save();
  ctx.strokeStyle = 'rgba(66,32,8,' + (0.5 + dmg * 0.35) + ')';
  ctx.lineWidth = Math.max(2, r*0.03); ctx.lineJoin = 'miter'; ctx.lineCap = 'round';
  const n = dmg > 0.75 ? 3 : (dmg > 0.45 ? 2 : 1);
  for(let k=0;k<n;k++){
    const a0 = k * 2.1 + (seed || 0) * 1.3 + 0.4;
    let x = 0, y = 0;
    ctx.beginPath(); ctx.moveTo(0, 0);
    for(let j=0;j<4;j++){
      const a = a0 + Math.sin(k * 7 + j * 2.3) * 0.5;
      x += Math.cos(a) * r * 0.26 * (1 + j * 0.12);
      y += Math.sin(a) * r * 0.26 * (1 + j * 0.12);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/* ───────────────────────────── sprite bake (resize / font-ready only) ───────────────────────────── */
const FRUIT_WHOLE = { watermelon: drawWatermelonWhole, orange: drawOrangeWhole, peach: drawPeachWhole, bamboo: drawBambooWhole, daruma: drawDarumaWhole, dummy: drawDummyWhole };
const FRUIT_HALF  = { watermelon: drawWatermelonHalf, orange: drawOrangeHalf, peach: drawPeachHalf, bamboo: drawBambooHalf, daruma: drawDarumaHalf, dummy: drawDummyHalf };
const ITEM_KEYS = ['shield','double','slow','nova'];

function bakeSprites(){
  const S = {};
  // fruits: whole + both halves (1:1 at the layout radius, rotation done by drawImage)
  S.fruits = {};
  for(const type in FRUIT_WHOLE){
    const r = radiusFor(type);
    const pad = Math.ceil(r * 0.42) + 3;
    const size = Math.ceil(r * 2 + pad * 2);
    const half = size / 2;
    const whole = makeCanvas(size, size);
    { const x = whole.getContext('2d'); swapCtx(x, () => { x.translate(half, half); FRUIT_WHOLE[type](r); }); }
    const mkHalf = (sign) => {
      const c = makeCanvas(size, size); const x = c.getContext('2d');
      swapCtx(x, () => { x.translate(half, half); FRUIT_HALF[type](r, sign); });
      return c;
    };
    S.fruits[type] = { whole, halfN: mkHalf(-1), halfP: mkHalf(1), half, size };
  }
  // item orbs (4 kinds, label included)
  S.items = {};
  {
    const r = radiusFor('item');
    const half = Math.ceil(r * 2.3);
    const size = half * 2;
    for(const sub of ITEM_KEYS){
      const c = makeCanvas(size, size); const x = c.getContext('2d');
      swapCtx(x, () => { x.translate(half, half); drawItemOrbArt(sub, r); });
      S.items[sub] = { c, half };
    }
  }
  // bomb body (warning halo + fuse spark stay lightweight vector at runtime)
  {
    const r = radiusFor('bomb');
    const half = Math.ceil(r * 1.9);
    const size = half * 2;
    const c = makeCanvas(size, size); const x = c.getContext('2d');
    swapCtx(x, () => { x.translate(half, half); drawBombArt(r); });
    S.bomb = { c, half };
  }
  // boss art (daruma / drum)
  {
    const r = U * 0.215;
    const half = Math.ceil(r * 1.34);
    const size = half * 2;
    const mk = (variant) => {
      const c = makeCanvas(size, size); const x = c.getContext('2d');
      swapCtx(x, () => { x.translate(half, half); if(variant === 'daruma') drawBossDaruma({ r, hitFlash: 0 }); else drawBossDrum({ r, hitFlash: 0 }); });
      return c;
    };
    S.bossDaruma = mk('daruma'); S.bossDrum = mk('drum'); S.bossHalf = half;
    S.bossWhiteDaruma = makeWhiteMask(S.bossDaruma); S.bossWhiteDrum = makeWhiteMask(S.bossDrum);
  }
  // petals / leaves — one tint pair per theme (flat 32px sprites drawn scaled)
  {
    const ps = 9;
    const mkP = (color) => {
      const c = makeCanvas(32, 32); const x = c.getContext('2d');
      swapCtx(x, () => { x.translate(16, 16); petalPath(ps); ctx.fillStyle = color; ctx.fill(); });
      return c;
    };
    S.petals = { ref: ps, half: 16 };
    for(const _t of THEMES){
      const pair = _t.id === 'sakura' ? ['#ffc4d6', '#ffe1ea'] : _t.id === 'maple' ? ['#ff8b4a', '#ffd166'] : ['#9ff0c8', '#d9ffe9'];
      S.petals[_t.id] = { a: mkP(pair[0]), b: mkP(pair[1]) };
    }
    S.petals.yellow = mkP('#ffe27a'); S.petals.hotPink = mkP('#ffb3d1');
  }
  // warm mote / firefly glow sprite (drawn live per theme)
  {
    const mc = makeCanvas(32, 32); const mx = mc.getContext('2d');
    const mg = mx.createRadialGradient(16, 16, 0, 16, 16, 15);
    mg.addColorStop(0, 'rgba(255,252,230,1)'); mg.addColorStop(0.3, 'rgba(255,238,170,0.75)'); mg.addColorStop(1, 'rgba(255,230,140,0)');
    mx.fillStyle = mg; mx.fillRect(0, 0, 32, 32);
    S.mote = mc;
  }
  // hearts
  {
    const hs = clamp(U * 0.033, 10, 15);
    const half = Math.ceil(hs * 1.65) + 2;
    const size = half * 2;
    const mk = (on) => {
      const c = makeCanvas(size, size); const x = c.getContext('2d');
      swapCtx(x, () => { x.translate(half, half); heartArt(0, 0, hs, on); });
      return c;
    };
    S.hearts = { on: mk(true), off: mk(false), half };
  }
  // round buttons for r=16 (in-game pause/mute) and r=17 (title mute)
  S.buttons = {};
  {
    const mkB = (r, icon) => {
      const half = Math.ceil(r + 6); const size = half * 2;
      const c = makeCanvas(size, size); const x = c.getContext('2d');
      swapCtx(x, () => { x.translate(half, half); paintRoundBtnArt({ x: 0, y: 0, r }, icon, icon === 'mute'); });
      return { c, half };
    };
    for(const r of [16, 17]){
      S.buttons[r + '|sound'] = mkB(r, 'sound');
      S.buttons[r + '|mute'] = mkB(r, 'mute');
      S.buttons[r + '|full'] = mkB(r, 'full');
      S.buttons[r + '|pause'] = mkB(r, 'pause');
    }
  }
  // ribbon tip glow (radial gradient baked once, 64px)
  S.glows = {};
  {
    const mkG = (col) => {
      const c = makeCanvas(64, 64); const x = c.getContext('2d');
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
      g.addColorStop(0, hexA(col, 0.95)); g.addColorStop(0.4, hexA(col, 0.6)); g.addColorStop(1, hexA(col, 0));
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return c;
    };
    S.glows.cool = mkG('#8ceeff'); S.glows.hot = mkG('#ffdc78'); S.glows.slow = mkG('#d6c8ff');
  }
  // white radial impact flash (hit sparks / slash core)
  {
    const c = makeCanvas(64, 64); const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.32, 'rgba(255,252,240,0.72)'); g.addColorStop(1, 'rgba(255,250,230,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    S.flash = c;
  }
  // fever gauge fill strips (horizontal gradient baked once)
  {
    const bw = Math.round(ui.gaugeW || clamp(W * 0.3, 108, 190)), bh = 9;
    const mkStrip = (fever) => {
      const c = makeCanvas(bw, bh); const x = c.getContext('2d');
      swapCtx(x, () => {
        const g = ctx.createLinearGradient(0, 0, bw, 0);
        if(fever){ g.addColorStop(0, '#ff4d94'); g.addColorStop(0.6, '#ff9a3d'); g.addColorStop(1, '#ffe27a'); }
        else { g.addColorStop(0, '#39c7ef'); g.addColorStop(0.7, '#ffd24d'); g.addColorStop(1, '#ff8a2a'); }
        rr(ctx, 0, 0, bw, bh, 5); ctx.clip();
        ctx.fillStyle = g; ctx.fillRect(0, 0, bw, bh);
        ctx.fillStyle = 'rgba(255,255,255,0.38)'; ctx.fillRect(0, 1.5, bw, bh * 0.3);
      });
      return c;
    };
    S.gauge = { w: bw, h: bh, normal: mkStrip(false), fever: mkStrip(true) };
  }
  S.pills = new Map();
  S.chips = new Map();
  S.dropSprites = new Map();
  S.bannerCache = new Map();
  SPR = S;
  // pre-bake numeric glyph strips so no score popup / HUD number ever bakes a canvas mid-slice
  for(const col of POPUP_COLORS){ getGlyphAtlas(popupStyle(col, false)); getGlyphAtlas(popupStyle(col, true)); }
  const hs = hudStyles();
  getGlyphAtlas(hs.score); getGlyphAtlas(hs.comboHot); getGlyphAtlas(hs.comboCool);
  getGlyphAtlas(hs.comboT1); getGlyphAtlas(hs.comboT2); getGlyphAtlas(hs.comboT3);
  // pre-warm the juice drop sprites and the fixed Korean popups ('놓침!', '안전!', '아슬!')
  for(const col of DROP_COLORS) getDropSprite(col);
  getTextSprite('놓침!', Object.assign({ align: 'center' }, popupStyle('#ffb0b0', true)));
  getTextSprite('안전!', Object.assign({ align: 'center' }, popupStyle('#bfeaff', false)));
  getTextSprite('아슬!', Object.assign({ align: 'center' }, popupStyle('#bfeaff', false)));
  getTextSprite('아슬!', Object.assign({ align: 'center' }, popupStyle('#bfeaff', true)));
  getTextSprite(' COMBO', hs.comboHotTail); getTextSprite(' COMBO', hs.comboCoolTail);
  getTextSprite(' COMBO', hs.comboT1Tail); getTextSprite(' COMBO', hs.comboT2Tail); getTextSprite(' COMBO', hs.comboT3Tail);
  titleHeroCanvas = null; titleStartSpr = null; titleSig = '';
}

function bakeFeverFx(){
  // warm golden radial pulse baked to a full-screen overlay, alpha-scaled by feverFade
  const gw = W + 40, gh = H + 40;
  const gc = makeCanvas(gw, gh); const gx = gc.getContext('2d');
  const cx = W / 2 + 20, cy = H * 0.45 + 20, R = Math.max(W, H) * 0.72;
  const rg = gx.createRadialGradient(cx, cy, 0, cx, cy, R);
  rg.addColorStop(0, 'rgba(255,224,120,0.22)');
  rg.addColorStop(0.55, 'rgba(255,150,90,0.10)');
  rg.addColorStop(1, 'rgba(255,90,150,0.18)');
  gx.fillStyle = rg; gx.fillRect(0, 0, gw, gh);
  SPR.feverGlow = gc;
  // rotating rays: one 512px baked sprite, rotated + scaled as a single blit
  const rc = makeCanvas(512, 512); const rx = rc.getContext('2d');
  rx.translate(256, 256);
  rx.fillStyle = 'rgba(255,225,140,0.075)';
  for(let i=0;i<8;i++){
    const a = i * TAU / 8;
    rx.beginPath(); rx.moveTo(0, 0);
    rx.lineTo(Math.cos(a - 0.07) * 256, Math.sin(a - 0.07) * 256);
    rx.lineTo(Math.cos(a + 0.07) * 256, Math.sin(a + 0.07) * 256);
    rx.closePath(); rx.fill();
  }
  SPR.feverRays = rc;
  // screen-edge flash vignettes (crit = gold, danger = red) — baked full-screen, drawn only while active
  const mkEdge = (col, a) => {
    const c = makeCanvas(W, H); const x = c.getContext('2d');
    const R0 = Math.min(W, H) * 0.30, R1 = Math.hypot(W, H) * 0.58;
    const rg = x.createRadialGradient(W / 2, H / 2, R0, W / 2, H / 2, R1);
    rg.addColorStop(0, hexA(col, 0)); rg.addColorStop(0.62, hexA(col, a * 0.42)); rg.addColorStop(1, hexA(col, a));
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
    return c;
  };
  SPR.edgeGold = mkEdge('#ffd24d', 0.80);
  SPR.edgeRed = mkEdge('#ff3b4e', 0.85);
}

// drop droplet sprite cache (flat circles — no gradient, baked lazily per juice color)
function getDropSprite(color){
  let sp = SPR.dropSprites ? SPR.dropSprites.get(color) : null;
  if(sp) return sp;
  const c = makeCanvas(32, 32); const x = c.getContext('2d');
  x.fillStyle = color; x.beginPath(); x.arc(16, 16, 12, 0, TAU); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.55)'; x.beginPath(); x.arc(12.4, 12.4, 4.4, 0, TAU); x.fill();
  sp = c;
  if(SPR.dropSprites){ if(SPR.dropSprites.size > 48) SPR.dropSprites.clear(); SPR.dropSprites.set(color, sp); }
  return sp;
}

// HUD wave pill sprite (cached per label)
function getPillSprite(label, isBoss){
  let sp = SPR.pills.get(label);
  if(sp) return sp;
  const tw = measureOff(label, '400 16px ' + F_TITLE);
  const pw = Math.max(86, tw + 34), ph = 26;
  const c = makeCanvas(pw + 2, ph + 4); const x = c.getContext('2d');
  swapCtx(x, () => {
    x.translate(1, 1);
    fillRR(ctx, 0, 1.5, pw, ph, 13, 'rgba(30,36,54,0.22)');
    fillRR(ctx, 0, 0, pw, ph, 13, 'rgba(255,252,244,0.9)', 'rgba(255,255,255,0.95)', 1.5);
    drawText(label, pw / 2, ph / 2 + 1, { size: 16, font: F_TITLE, fill: isBoss ? '#e23a4e' : '#1b3557' });
  });
  sp = { c, pw };
  if(SPR.pills.size > 24) SPR.pills.clear();
  SPR.pills.set(label, sp);
  return sp;
}

// active buff chip sprite (cached per color+text)
function getChipSprite(color, text){
  const key = color + '|' + text;
  let sp = SPR.chips.get(key);
  if(sp) return sp;
  const bs = 12.5, bh2 = 24;
  const tw = measureOff(text, '700 ' + bs + 'px ' + F_UI);
  const w = Math.ceil(tw + 22), h = bh2;
  const c = makeCanvas(w + 2, bh2 + 4); const x = c.getContext('2d');
  swapCtx(x, () => {
    x.translate(1, 2);
    fillRR(ctx, 0, 0, w, bh2, 12, color, 'rgba(255,255,255,0.9)', 1.5);
    drawText(text, w / 2, bh2 / 2 + 0.5, { size: bs, weight: 700, font: F_UI, fill: '#fff' });
  });
  sp = { c, w: w + 2, adv: w };
  if(SPR.chips.size > 24) SPR.chips.clear();
  SPR.chips.set(key, sp);
  return sp;
}

function bakeTitle(){
  const L = titleLayout();
  const c = makeCanvas(W, H); const x = c.getContext('2d');
  swapCtx(x, () => { paintTitleArt(L); });
  titleHeroCanvas = c;
  titleSig = curTitleSig();
  // start button baked separately so the gentle pulse only scales one blit
  const st = L.start;
  const ssw = Math.ceil(st.w + 14), ssh = Math.ceil(st.h + 20);
  const bc = makeCanvas(ssw, ssh); const bx = bc.getContext('2d');
  swapCtx(bx, () => {
    bx.save();
    bx.translate(ssw / 2, ssh / 2);
    const sy = 5;
    fillRR(ctx, -st.w/2, -st.h/2 + sy, st.w, st.h, st.r, 'rgba(120,30,40,0.28)');
    const bg = ctx.createLinearGradient(0, -st.h/2, 0, st.h/2);
    bg.addColorStop(0, '#ff9a45'); bg.addColorStop(0.55, '#ff5d55'); bg.addColorStop(1, '#ff3d72');
    fillRR(ctx, -st.w/2, -st.h/2, st.w, st.h, st.r, bg, '#ffffff', 3.5);
    fillRR(ctx, -st.w/2 + 8, -st.h/2 + 5, st.w - 16, st.h * 0.3, st.r * 0.6, 'rgba(255,255,255,0.22)');
    const triS = st.h * 0.3;
    const txtSize = clamp(U * 0.072, 22, 32);
    ctx.font = '400 ' + txtSize + 'px ' + F_TITLE;
    const tw2 = ctx.measureText('시작하기').width;
    const totalW = triS * 1.5 + tw2;
    const tx0 = -totalW / 2;
    ctx.beginPath(); ctx.moveTo(tx0 + triS * 0.15, -triS); ctx.lineTo(tx0 + triS * 1.35, 0); ctx.lineTo(tx0 + triS * 0.15, triS); ctx.closePath();
    ctx.fillStyle = '#ffffff'; ctx.fill();
    drawText('시작하기', tx0 + triS * 1.5 + tw2 / 2, 2, { size: txtSize, font: F_TITLE, fill: '#ffffff', stroke: 'rgba(150,30,50,0.35)', strokeW: 3 });
    bx.restore();
  });
  titleStartSpr = { c: bc, halfW: ssw / 2, halfH: ssh / 2 };
}

function bakeOverlay(kind){
  const c = makeCanvas(W, H); const x = c.getContext('2d');
  swapCtx(x, () => { if(kind === 'over') paintOverArt(); else paintPauseArt(); });
  overlayCanvas = c; overlayKind = kind;
}

/* ───────────────────────────── particles / fx ───────────────────────────── */
function addScore(v){ if(G) G.score += Math.max(0, Math.round(v)); }
function scoreMult(){ return ((G && G.feverT > 0) ? 2 : 1) * ((G && G.doubleT > 0) ? 2 : 1) * ((G && G.counterT > 0) ? (G.counterMul || 1) : 1); }
// camera / impact helpers: directional kick + trauma shake + zoom punch + edge vignette flash
function addShake(v, kx, ky){
  shake = Math.min(22, Math.max(shake, v));
  if(kx != null){
    kickX = clamp(kickX + kx, -14, 14);
    kickY = clamp(kickY + ky, -14, 14);
  }
}
function addZoom(v){ zoomPunch = Math.min(1.5, Math.max(zoomPunch, v)); }
function addEdge(kind, v){
  if(v >= edgeFlash){ edgeFlash = Math.min(1, v); edgeKind = kind; }
}
// ── fx object pools: take a recycled object (or allocate once to fill the cap) and push it back when done
function fxObj(pool){ return pool.length ? pool.pop() : {}; }
function recycleAt(arr, pool, i){
  const o = arr[i];
  const last = arr.length - 1;
  if(i !== last) arr[i] = arr[last];
  arr.pop();
  pool.push(o);
}
function clearFx(arr, pool){ while(arr.length) pool.push(arr.pop()); }
function addRing(x, y, r0, rMax, dur, color, lw){
  const r = rings.length >= RING_CAP ? rings.shift() : fxObj(_poolRings);
  r.x = x; r.y = y; r.r0 = r0; r.rMax = rMax; r.dur = dur; r.t = 0; r.color = color; r.lw = lw || 4;
  rings.push(r);
}
function addSlash(x, y, ang, r, crit, col){
  if(!(r > 0)) return;
  const s = slashes.length >= SLASH_CAP ? slashes.shift() : fxObj(_poolSlashes);
  s.x = x; s.y = y; s.ang = ang; s.r = r; s.crit = !!crit; s.t = 0; s.dur = crit ? 0.40 : 0.30;
  s.col = col || null;
  slashes.push(s);
}
function addPopup(text, x, y, color, size, crit){
  const p = popups.length >= POPUP_CAP ? popups.shift() : fxObj(_poolPopups);
  let px = clamp(x, 48, W - 48);
  let py = y;
  // nudge up when a freshly spawned popup would sit right on top of an older one (readability)
  for(let k=0;k<popups.length;k++){
    const q = popups[k];
    if(q.t < q.dur * 0.55 && Math.abs(q.x - px) < 62 && Math.abs(q.y - py) < 30) py = q.y - 27;
  }
  py = clamp(py, safeT + 86, H - 26);
  p.text = text; p.x = px; p.y = py; p.vy = crit ? -58 : -48; p.t = 0; p.dur = crit ? 0.9 : 0.78; p.color = color || '#fff'; p.size = size || 0; p.crit = !!crit;
  popups.push(p);
  return p;
}
function sparkBurst(x, y, n, color, spread){
  const cap = SPARK_CAP;
  spread = spread || 1;
  const col = color || '#fff', szK = U / 390;
  for(let i=0;i<n;i++){
    if(sparks.length >= cap) break;
    const a = Math.random() * TAU, sp = rnd(150, 480) * spread;
    const s = fxObj(_poolSparks);
    s.x = x; s.y = y; s.vx = Math.cos(a)*sp; s.vy = Math.sin(a)*sp; s.life = rnd(0.22, 0.46); s.max = 0.46; s.size = rnd(1.8, 4.2) * szK; s.color = col; s.grav = 220;
    sparks.push(s);
  }
}
function addDrop(x, y, vx, vy, r, color, life, grav){
  const d = drops.length >= DROP_CAP ? drops.shift() : fxObj(_poolDrops);
  d.x = x; d.y = y; d.vx = vx; d.vy = vy; d.r = r; d.color = color; d.life = life || rnd(0.45, 0.85); d.max = 0.9; d.grav = grav == null ? GRAV*0.85 : grav;
  drops.push(d);
}
// frozen colour tables — no per-slice array literals
const JUICE_COLS = {
  watermelon: ['#ff4d6d', '#ff7b8f', '#e8315a'],
  orange: ['#ffb03a', '#ff9a1e', '#ffd166'],
  peach: ['#ffb3c7', '#ff8fb1', '#ffd9e2'],
  bamboo: ['#c9f27a', '#8fd85a', '#f4efb5'],
  daruma: ['#ffd24d', '#fff0a8', '#ffb320'],
  dummy: ['#e0ae6b', '#c9894a', '#f2d29b']
};
const JUICE_DEFAULT = ['#ffffff'];
function juiceColors(type){ return JUICE_COLS[type] || JUICE_DEFAULT; }
// every colour a drop can take (juice, bomb, boss shatter) — all pre-baked at bakeSprites so no first slice bakes one
const DROP_COLORS = ['#ffb347', '#5c6370', '#ff8a3d', '#c9803a', '#8a4b1a', '#fff3c4'];
for(const _k in JUICE_COLS){ for(const _c of JUICE_COLS[_k]){ if(DROP_COLORS.indexOf(_c) < 0) DROP_COLORS.push(_c); } }
function burstJuice(t, ang){
  const cols = juiceColors(t.type);
  const nx = -Math.sin(ang), ny = Math.cos(ang);
  const tx = Math.cos(ang), ty = Math.sin(ang);
  const n = lowFx ? 10 : 15;
  for(let i=0;i<n;i++){
    const side = i % 2 ? 1 : -1;
    const along = rnd(-t.r*0.75, t.r*0.75);
    const sp = rnd(120, 340);
    addDrop(t.x + tx*along, t.y + ty*along,
      t.vx * 0.25 + nx * side * sp + tx * rnd(-70, 70),
      t.vy * 0.25 + ny * side * sp + ty * rnd(-70, 70) - 40,
      rnd(2.2, 5.2) * (U/390), cols[i % cols.length], rnd(0.45, 0.9));
  }
  // bigger chunks
  for(let i=0;i<4;i++){
    const side = i % 2 ? 1 : -1;
    const along = rnd(-t.r*0.5, t.r*0.5);
    addDrop(t.x + tx*along, t.y + ty*along,
      t.vx * 0.3 + nx * side * rnd(160, 300) + tx * rnd(-60, 60),
      t.vy * 0.3 + ny * side * rnd(160, 300) - 80,
      rnd(4.5, 7.5) * (U/390), cols[(i+1) % cols.length], rnd(0.55, 0.95));
  }
}
function createHalves(t, ang){
  const nX = -Math.sin(ang), nY = Math.cos(ang);
  const sep = t.r * 5.2 + 110;
  while(halves.length > HALVES_CAP - 2) _poolHalves.push(halves.shift());
  for(let k=0;k<2;k++){
    const sign = k === 0 ? -1 : 1;
    const h = fxObj(_poolHalves);
    h.type = t.type; h.sign = sign; h.x = t.x; h.y = t.y; h.r = t.r;
    h.vx = t.vx * 0.45 + nX * sep * sign + rnd(-35, 35);
    h.vy = t.vy * 0.45 + nY * sep * sign - 60 + rnd(-35, 35);
    h.rot = ang; h.rotVel = rnd(1.4, 3.4) * sign; h.t = 0;
    halves.push(h);
  }
}

/* petals */
function resetPetal(p, fromTop){
  p.x = rnd(-20, W + 20);
  p.y = fromTop ? rnd(-H*0.25, -10) : rnd(-H*0.1, H);
  p.size = rnd(5, 10) * (U / 390);
  p.vx = rnd(-14, 26); p.vy = rnd(24, 56);
  p.rot = rnd(0, TAU); p.rotV = rnd(-1.2, 1.2);
  p.swayA = rnd(10, 28); p.swayF = rnd(0.8, 2.0); p.phase = rnd(0, TAU);
  p.alpha = rnd(0.5, 0.88);
  p.tone = Math.random() < 0.7 ? 0 : 1;
  return p;
}
function initPetals(){
  petals.length = 0;
  const n = lowFx ? 12 : 20;
  for(let i=0;i<n;i++) petals.push(resetPetal({}, false));
}
function spawnHotPetal(anywhere){
  if(hotPetals.length >= HOTPETAL_CAP) return;
  const s = U / 390;
  hotPetals.push({
    x: anywhere ? rnd(-30, W*0.8) : -24, y: rnd(-H*0.15, H*0.95),
    vx: rnd(240, 520), vy: rnd(-20, 100), size: rnd(6, 12) * s, rot: rnd(0, TAU), rotV: rnd(-4.5, 4.5),
    life: rnd(1.2, 2.6), color: Math.random() < 0.5 ? '#ffe27a' : '#ffb3d1'
  });
}
function petalPath(s){
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.quadraticCurveTo(s*0.95, -s*0.1, 0, s); ctx.quadraticCurveTo(-s*0.95, -s*0.1, 0, -s);
  ctx.closePath();
}
function drawPetals(){
  const ps = SPR.petals;
  if(!ps) return;
  const set = ps[THEMES[themeIdx].id];
  if(!set) return;
  const k = 1 / ps.ref;
  for(let i=0;i<petals.length;i++){
    const p = petals[i];
    const img = p.tone === 0 ? set.a : set.b;
    const hf = ps.half * p.size * k;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = p.alpha;
    ctx.drawImage(img, -hf, -hf, hf * 2, hf * 2);
    ctx.restore();
  }
  if(hotPetals.length){
    for(let i=0;i<hotPetals.length;i++){
      const p = hotPetals[i];
      const img = p.color === '#ffe27a' ? ps.yellow : ps.hotPink;
      const hf = ps.half * p.size * k;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = clamp(p.life * 1.6, 0, 1);
      ctx.drawImage(img, -hf, -hf, hf * 2, hf * 2);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

/* ───────────────────────────── attract mode (title bg targets) ───────────────────────────── */
function radiusFor(type){
  const base = U * 0.088;
  switch(type){
    case 'watermelon': return base * 1.06;
    case 'orange': return base * 0.9;
    case 'peach': return base * 0.86;
    case 'bamboo': return base * 0.92;
    case 'daruma': return base * 0.94;
    case 'dummy': return base * 0.98;
    case 'bomb': return base * 0.88;
    case 'item': return base * 0.86;
  }
  return base;
}
function spawnAttract(){
  const types = ['watermelon', 'orange', 'peach', 'bamboo', 'daruma', 'dummy'];
  const type = types[Math.floor(Math.random() * types.length)];
  const r = radiusFor(type);
  const fromLeft = Math.random() < 0.5;
  const x0 = fromLeft ? rnd(-0.02, 0.18) * W : rnd(0.82, 1.02) * W;
  const y0 = H + r + 10;
  const apexY = rnd(H * 0.22, H * 0.5);
  const rise = Math.max(80, H - apexY);
  const vy0 = -Math.sqrt(2 * GRAV * rise);
  const tA = -vy0 / GRAV;
  const apexX = rnd(0.2, 0.8) * W;
  const vx0 = clamp((apexX - x0) / tA, -W * 0.9, W * 0.9);
  attract.push({ type, r, x: x0, y: y0, vx: vx0, vy: vy0, rot: rnd(0, TAU), rotVel: rnd(-1.6, 1.6), t: 0 });
}
function updateAttract(dt){
  attractT -= dt;
  if(attractT <= 0 && attract.length < 4){
    attractT = rnd(0.75, 1.5);
    spawnAttract();
  }
  for(let i=attract.length-1;i>=0;i--){
    const a = attract[i]; a.t += dt;
    a.x += a.vx * dt; a.y += a.vy * dt; a.vy += GRAV * dt; a.rot += a.rotVel * dt;
    if(a.y > H + a.r * 2.4 || a.x < -a.r * 3 || a.x > W + a.r * 3) attract.splice(i, 1);
  }
}
function drawAttract(){
  if(!SPR.fruits) return;
  for(let i=0;i<attract.length;i++){
    const a = attract[i];
    const sp = SPR.fruits[a.type]; if(!sp) continue;
    ctx.save();
    ctx.translate(a.x, a.y); ctx.rotate(a.rot);
    ctx.globalAlpha = 0.96;
    ctx.drawImage(sp.whole, -sp.half, -sp.half);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/* ───────────────────────────── banner ───────────────────────────── */
const BANNER_THEMES = {
  gold:   ['#fff7bd', '#ffb81c'], orange: ['#fff1c9', '#ff7a1a'], teal: ['#d2fff6', '#14b4c7'],
  green:  ['#d9ffe5', '#1fb37a'], pink:   ['#ffe1f0', '#ff4d94'], red:    ['#ffdada', '#ff3b4e'],
  violet: ['#ece3ff', '#7c5cff'], blue:   ['#dbf3ff', '#2f9cf0'], gray:   ['#f4f6fa', '#8794ab'],
  cyan:   ['#dcf9ff', '#25b6d4']
};
function setBanner(text, sub, theme, dur, big){
  banner = { text, sub: sub || '', theme: theme || 'gold', t: 0, dur: dur || 1.0, big: !!big };
  banner.spr = getBannerSprite(banner);
}
// banner text is baked to a cached sprite at set time (no per-frame text/gradient/measure)
function getBannerSprite(b){
  const key = b.text + '\u0001' + b.sub + '\u0001' + b.theme + '\u0001' + (b.big ? 1 : 0) + '\u0001' + W + 'x' + H + '\u0001' + Math.round(U);
  let sp = SPR.bannerCache ? SPR.bannerCache.get(key) : null;
  if(sp) return sp;
  const base = clamp(U * 0.108, 30, 52) * (b.big ? 1.16 : 1);
  const th = BANNER_THEMES[b.theme] || BANNER_THEMES.gold;
  const tw = measureOff(b.text, '400 ' + base + 'px ' + F_TITLE);
  const ss = b.sub ? clamp(U * 0.044, 13, 19) : 0;
  const twSub = b.sub ? measureOff(b.sub, '700 ' + ss + 'px ' + F_UI) + ss * 0.4 : 0;
  const maxW = W * 0.9;
  const widest = Math.max(tw, twSub);
  const fit = widest > maxW ? maxW / widest : 1;
  const sw = base * 0.2;
  const pad = Math.ceil(base * 0.42);
  const w = Math.max(4, Math.ceil(widest + pad * 2));
  const h = Math.ceil(2 * pad + base * 1.1 + (b.sub ? base * 0.72 + ss : 0));
  const c = makeCanvas(w, h); const x = c.getContext('2d');
  swapCtx(x, () => {
    const cx = w / 2, cy = pad + base * 0.55;
    drawText(b.text, cx, cy, { size: base, font: F_TITLE, fill: th[1], stroke: '#ffffff', strokeW: sw, shadow: 'rgba(50,28,14,0.42)', shy: base * 0.075 });
    if(b.sub){
      drawText(b.sub, cx, cy + base * 0.72, { size: ss, weight: 700, font: F_UI, fill: '#fffdf6', stroke: 'rgba(40,32,52,0.72)', strokeW: ss * 0.34 });
    }
  });
  sp = { c, w, h, cy: pad + base * 0.55, fit };
  if(SPR.bannerCache){ if(SPR.bannerCache.size > 24) SPR.bannerCache.clear(); SPR.bannerCache.set(key, sp); }
  return sp;
}
function drawBanner(){
  if(!banner || !banner.spr) return;
  const b = banner, sp = b.spr;
  const k = b.t / b.dur;
  let sc = 1, al = 1, dy = 0;
  if(b.t < 0.16) sc = 0.55 + 0.45 * easeOutBack(b.t / 0.16);
  if(k > 0.78){ const o = clamp((k - 0.78) / 0.22, 0, 1); al = 1 - o; dy = -o * 16; sc = 1 + o * 0.05; }
  const cx = W / 2;
  const byF = W > H ? (W >= 1000 ? 0.27 : 0.34) : 0.30;
  const cy = safeT + (H - safeT) * byF + dy;
  const fsc = sc * sp.fit;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(fsc, fsc); ctx.globalAlpha = al;
  ctx.drawImage(sp.c, -sp.w / 2, -sp.cy);
  ctx.restore();
}

/* ───────────────────────────── game flow ───────────────────────────── */
function newRun(){
  G = {
    score: 0, lives: 3, wave: 0, combo: 0, maxCombo: 0, comboT: 0, comboPop: 0,
    feverGauge: 0, feverT: 0, feverSpawnT: 0, feverBeatT: 0,
    doubleT: 0, slowT: 0, shieldT: 0,
    wavePhase: 'idle', waveT: 0, spawnT: 0, spawnGap: 0.9, waveTotal: 0, waveSpawned: 0, itemAt: 2,
    boss: null, bossCount: 0, dying: 0, novaT: 0, elapsed: 0, missCount: 0, bossBombT: 0,
    crits: 0, parries: 0, dodges: 0,
    feverCount: 0, feverSlashCharge: 0, feverSlashN: 0, feverSlashT: 0, feverSlashAng: -0.45, fsBusy: false,
    parryChain: 0, parryChainT: 0, counterT: 0, counterMul: 1, slowmoT: 0,
    medals: [],
    targets: []
  };
  clearFx(halves, _poolHalves); clearFx(drops, _poolDrops); clearFx(sparks, _poolSparks); clearFx(rings, _poolRings); clearFx(popups, _poolPopups); clearFx(slashes, _poolSlashes);
  hotPetals.length = 0; trails.length = 0; attract.length = 0;
  banner = null; swipe = null; hitstop = 0; flash = 0; shake = 0; feverFade = 0; newBest = false; lastComboBannerMs = -1e9;
  kickX = 0; kickY = 0; zoomPunch = 0; edgeFlash = 0;
}
function startGame(){
  newRun();
  state = 'playing';
  markThemePlayed();
  lastNow = performance.now();
  resetDtSmooth();
  bgmNext = 0; bgmSetLevel(true);
  sfx('wave', 0.9);
  beginWave(1);
}
function goTitle(){
  state = 'title';
  resetDtSmooth();
  G = null;
  clearFx(halves, _poolHalves); clearFx(drops, _poolDrops); clearFx(sparks, _poolSparks); clearFx(rings, _poolRings); clearFx(popups, _poolPopups); clearFx(slashes, _poolSlashes);
  hotPetals.length = 0; trails.length = 0; banner = null; swipe = null; lastComboBannerMs = -1e9;
  hitstop = 0; flash = 0; shake = 0; feverFade = 0; attract.length = 0; attractT = 0.3;
  kickX = 0; kickY = 0; zoomPunch = 0; edgeFlash = 0;
  overlayCanvas = null; overlayKind = null;
  bakeTitle();
  resumeAudioFromHide();
  bgmNext = 0; bgmSetLevel(true);
}
function togglePause(){
  if(state === 'playing'){
    if(G && G.dying > 0) return;
    state = 'paused';
    swipe = null;
    bakeOverlay('paused');
    pauseAudioForHide();
    bgmSetLevel(true);
  } else if(state === 'paused'){
    state = 'playing';
    overlayCanvas = null; overlayKind = null;
    lastNow = performance.now();
    resetDtSmooth();
    resumeAudioFromHide();
    bgmNext = 0; bgmSetLevel(true);
  }
}
function showOver(){
  state = 'over';
  if(G){
    G.dying = 0;
    if(G.score > best){ best = G.score; newBest = true; writeStr('blade_best', String(best)); }
    else newBest = false;
    if(G.maxCombo > meta.maxCombo){ meta.maxCombo = G.maxCombo; writeStr('blade_maxcombo', String(meta.maxCombo)); }
  }
  swipe = null;
  bakeOverlay('over');
  bakeTitle();
  sfx('over');
  bgmNext = 0; bgmSetLevel(true);
}
function countLiveWave(){ let n = 0; for(const t of G.targets) if(!t.dead && t.wave) n++; return n; }

function beginWave(n){
  G.wave = n;
  G.missCount = 0;
  if(n % 3 === 0){ startBossWave(n); return; }
  G.wavePhase = 'spawning';
  G.waveTotal = Math.min(36, Math.round(12 + n * 2.4));
  G.waveSpawned = 0;
  G.spawnGap = clamp(0.86 - n * 0.055, 0.30, 0.86);
  G.spawnT = 0.55;
  G.itemAt = Math.floor(Math.random() * 4) + 1;
  setBanner('WAVE ' + n, n === 1 ? '놓치면 목숨이 깎인다!' : '점점 빨라진다! 놓치면 목숨 -1', 'teal', 0.95);
  sfx('wave', 0.85);
}
function startBossWave(n){
  const bi = G.bossCount++;
  const variant = (bi % 2 === 0) ? 'daruma' : 'drum';
  const maxHp = 11 + bi * 3;
  const timeLimit = 13 + Math.min(4, bi);
  G.boss = {
    variant, bi, x: W / 2, y: safeT + (H - safeT) * 0.44, r: U * 0.215,
    hp: maxHp, maxHp, t: timeLimit, maxT: timeLimit, hitFlash: 0, wob: 0, entering: 0.55,
    kx: 0, ky: 0, squash: 0
  };
  G.bossBombT = 1.4;
  G.wavePhase = 'boss';
  setBanner('BOSS WAVE!!', variant === 'daruma' ? '황금 달마를 깨부숴라! 폭탄 조심!' : '수련 북을 연타로 깨부숴라! 폭탄 조심!', 'orange', 1.45);
  sfx('taiko'); sfx('fever', 0.5);
  addRing(W / 2, G.boss.y, G.boss.r, G.boss.r * 2.6, 0.45, '#ffe27a', 8);
}
function bossTimeout(){
  if(!G.boss) return;
  G.boss = null;
  G.wavePhase = 'inter'; G.waveT = 1.15;
  setBanner('시간 초과!', '보스가 도망갔다…', 'gray', 1.1);
  sfx('whoosh');
}
function hitBoss(dmg, px, py, crit, ang, upgrade){
  if(!G || !G.boss) return;
  const b = G.boss;
  if(b.entering > 0) return;
  let d = dmg || 1;
  if(crit && !upgrade) d *= 2;
  b.hp -= d; b.hitFlash = 1; b.wob = 1;
  const x = (px != null) ? px : b.x, y = (py != null) ? py : b.y;
  const m = scoreMult();
  const pts = (crit ? 100 : 50) * m;
  addScore(pts);
  // knockback recoil along the cut direction (springs back in updateGame)
  let kx = 0, ky = 0;
  if(ang != null){ kx = Math.cos(ang); ky = Math.sin(ang); }
  else { const dx = x - b.x, dy = y - b.y; const l = Math.hypot(dx, dy) || 1; kx = dx / l; ky = dy / l; }
  b.kx = clamp((b.kx || 0) + kx * (crit ? 27 : 17), -b.r * 0.36, b.r * 0.36);
  b.ky = clamp((b.ky || 0) + ky * (crit ? 27 : 17), -b.r * 0.36, b.r * 0.36);
  b.squash = 1;
  hitstop = Math.max(hitstop, crit ? 0.08 : 0.05);
  addShake(crit ? 8 : 5, kx * (crit ? 7 : 4), ky * (crit ? 7 : 4));
  addZoom(crit ? 1.1 : 0.65);
  sparkBurst(x, y, lowFx ? 8 : (crit ? 18 : 13), b.variant === 'daruma' ? '#ffe27a' : '#ffd2a0', crit ? 1.35 : 1);
  addRing(x, y, b.r * 0.3, b.r * (crit ? 1.5 : 1.1), 0.28, crit ? '#fff0a8' : '#ffe27a', crit ? 7 : 5);
  addSlash(x, y, ang == null ? 0 : ang, b.r * (crit ? 0.95 : 0.75), crit);
  if(crit){
    addCrit();
    addPopup('CRIT +' + fmt(pts), x, y - b.r * 0.2, '#ffe27a', 1, true);
    addEdge('gold', 0.45);
    sfx('daruma', 0.9); synthSfx('crit');
  } else {
    addPopup('+' + fmt(pts), x, y - b.r * 0.2, '#ffe27a', 0);
    sfx('slice', 0.95);
  }
  if(b.hp <= 0) breakBoss();
}
function breakBoss(){
  const b = G.boss; if(!b) return;
  const bonus = Math.round((1000 + 250 * Math.max(0, b.bi)) * scoreMult());
  addScore(bonus);
  setBanner('BOSS BREAK!!', '+' + fmt(bonus) + ' 보너스!', 'gold', 1.4, true);
  flash = Math.max(flash, 0.55); addShake(18); hitstop = Math.max(hitstop, 0.12);
  addZoom(1.4); addEdge('gold', 0.75);
  addSlash(b.x, b.y, -0.6, b.r * 1.35, true);
  addSlash(b.x, b.y, 0.7, b.r * 1.2, true);
  sfx('boom', 0.85); sfx('taiko'); sfx('daruma');
  addRing(b.x, b.y, b.r * 0.4, b.r * 3.2, 0.55, '#fff0a8', 10);
  addRing(b.x, b.y, b.r * 0.2, b.r * 2.2, 0.4, '#ff8fb1', 6);
  const cols = b.variant === 'daruma' ? ['#ffd24d', '#fff0a8', '#ffb320', '#ff8a3d'] : ['#c9803a', '#e0ae6b', '#8a4b1a', '#fff3c4'];
  const n = lowFx ? 26 : 42;
  for(let i=0;i<n;i++){
    const a = Math.random() * TAU, sp = rnd(120, 530);
    addDrop(b.x + rnd(-b.r * 0.5, b.r * 0.5), b.y + rnd(-b.r * 0.5, b.r * 0.5),
      Math.cos(a) * sp, Math.sin(a) * sp - 120, rnd(3, 7), cols[i % cols.length], rnd(0.55, 1.05));
  }
  sparkBurst(b.x, b.y, lowFx ? 18 : 28, '#ffe27a', 1.4);
  G.boss = null;
  G.wavePhase = 'inter'; G.waveT = 1.3;
}

/* target spawning */
function waveGravK(){ return 1.08 + Math.min(0.6, Math.max(0, (G ? G.wave : 1) - 1) * 0.075); }
function launchTarget(type, opts){
  opts = opts || {};
  const r = radiusFor(type);
  const wv = G ? G.wave : 1;
  const fever = !!opts.fever;
  const g = GRAV * (fever ? 1.15 : waveGravK());
  const fromLeft = (opts.x != null) ? (opts.x < W * 0.5) : (Math.random() < 0.5);
  let x0 = (opts.x != null) ? opts.x : (fromLeft ? rnd(-0.04, 0.22) * W : rnd(0.78, 1.04) * W);
  let y0 = (opts.y != null) ? opts.y : H + r + rnd(0, 24);
  const topMin = safeT + Math.min(W, H) * 0.27;
  const apexMin = Math.min(H * 0.42, topMin + 34);
  const apexMax = fever ? H * 0.42 : (wv >= 5 ? H * 0.45 : H * 0.5);
  const apexY = (opts.apexY != null) ? clamp(opts.apexY, apexMin - 0.04 * H, apexMax) : rnd(apexMin, Math.max(apexMin + 10, apexMax));
  const rise = Math.max(60, H + r * 0.2 - apexY);
  const vy0 = -Math.sqrt(2 * g * rise);
  const tA = -vy0 / g;
  let apexX;
  if(opts.apexX != null) apexX = opts.apexX;
  else {
    // higher waves send more targets across the screen diagonally
    const cross = Math.min(0.34, 0.10 + wv * 0.03);
    if(Math.random() < cross) apexX = fromLeft ? rnd(0.55, 0.92) * W : rnd(0.08, 0.45) * W;
    else apexX = rnd(0.14, 0.86) * W;
  }
  const vlim = W * (0.95 + Math.min(0.4, wv * 0.045));
  let vx0 = clamp((apexX - x0) / tA, -vlim, vlim);
  const t = {
    type, kind: opts.kind || 'target', sub: opts.sub || null,
    x: x0, y: y0, vx: vx0, vy: vy0, r,
    gk: g / GRAV,
    rot: rnd(0, TAU), rotVel: rnd(-1.8, 1.8) * (1 + Math.min(0.6, wv * 0.05)),
    t: 0, dead: false, wave: opts.wave !== false, still: false,
    x0: x0, apexX: apexX, apexY: apexY
  };
  if(opts.still){
    t.x = x0; t.y = y0; t.vx = 0; t.vy = 0; t.rot = 0; t.rotVel = 0; t.still = true;
  }
  G.targets.push(t);
  return t;
}
function pickNormalType(){
  const w = G.wave;
  const r = Math.random();
  const daruma = 0.065 + Math.min(0.04, w * 0.005);
  if(r < 0.26) return 'watermelon';
  if(r < 0.48) return 'orange';
  if(r < 0.68) return 'peach';
  if(r < 0.84) return 'bamboo';
  if(r < 0.84 + daruma) return 'daruma';
  return 'dummy';
}
function launchItem(sub){
  if(!sub){ const subs = ['shield', 'double', 'slow', 'nova']; sub = subs[Math.floor(Math.random() * subs.length)]; }
  return launchTarget('item', { kind: 'item', sub, wave: true });
}
function launchPairedBomb(anchor){
  const opts = { kind: 'bomb', wave: true };
  if(anchor){
    // bomb rides just beside the fruit's arc and its apex crosses the fruit's path
    const leftSide = anchor.x0 < W * 0.5;
    opts.x = clamp(anchor.x0 + (leftSide ? 1 : -1) * rnd(0.02, 0.16) * W, -0.05 * W, 1.05 * W);
    opts.apexX = clamp(anchor.apexX + (leftSide ? 1 : -1) * rnd(-0.05, 0.22) * W, 0.04 * W, 0.96 * W);
    opts.apexY = anchor.apexY + rnd(-0.03, 0.07) * H;
  } else {
    // even solo bombs cross the screen diagonally
    const left = Math.random() < 0.5;
    opts.x = left ? rnd(-0.04, 0.16) * W : rnd(0.84, 1.04) * W;
    opts.apexX = left ? rnd(0.55, 0.9) * W : rnd(0.1, 0.45) * W;
  }
  return launchTarget('bomb', opts);
}
function spawnBossBomb(){
  if(!G || !G.boss) return;
  const b = G.boss;
  const side = Math.random() < 0.5 ? -1 : 1;
  const x0 = clamp(b.x + side * rnd(0.18, 0.42) * W, -0.05 * W, 1.05 * W);
  const apexX = b.x + rnd(-0.55, 0.55) * b.r;
  const apexY = b.y + rnd(-0.55, 0.65) * b.r;
  launchTarget('bomb', { kind: 'bomb', wave: false, x: x0, apexX: apexX, apexY: apexY });
}
function spawnWaveOne(){
  const idx = G.waveSpawned++;
  if(idx === G.itemAt){ launchItem(); return; }
  const w = G.wave;
  const bombChance = Math.min(0.24, 0.06 + w * 0.017);
  const pairChance = Math.min(0.40, 0.14 + w * 0.03);
  if(Math.random() < pairChance){
    const anchor = launchTarget(pickNormalType(), { wave: true });
    launchPairedBomb(anchor);
    return;
  }
  if(Math.random() < bombChance){ launchPairedBomb(null); return; }
  if(Math.random() < 0.045){ launchItem(); return; }
  launchTarget(pickNormalType(), { wave: true });
}
function spawnFeverBatch(){
  const n = Math.random() < 0.5 ? 2 : 1;
  for(let i=0;i<n;i++){
    const r = Math.random();
    const type = r < 0.2 ? 'watermelon' : r < 0.42 ? 'orange' : r < 0.62 ? 'peach' : r < 0.8 ? 'bamboo' : r < 0.92 ? 'daruma' : 'dummy';
    launchTarget(type, { wave: false, fever: true });
  }
  if(Math.random() < 0.05) launchItem();
}

/* ───────────────────────────── slice / items / fever ───────────────────────────── */
function resetCombo(){
  if(!G) return;
  G.combo = 0; G.comboT = 0; G.comboPop = 0;
}
function triggerFever(){
  if(!G || G.feverT > 0) return;
  G.feverT = FEVER_DUR;
  G.feverGauge = 0;
  G.feverSpawnT = 0.12;
  G.feverBeatT = 0.05;
  G.feverSlashCharge = 0;
  G.feverCount = (G.feverCount || 0) + 1;
  if(G.feverCount >= 2) awardMedal('fever2');
  setBanner('FEVER!!', '점수 2배 · 콤보를 쌓아 발도 섬광!', 'pink', 1.25, true);
  flash = Math.max(flash, 0.34);
  addShake(9); addZoom(1.1); addEdge('gold', 0.6);
  sfx('fever');
  addRing(W / 2, H * 0.5, U * 0.2, Math.max(W, H) * 0.7, 0.55, '#ffe27a', 10);
  addRing(W / 2, H * 0.5, U * 0.1, Math.max(W, H) * 0.5, 0.45, '#ff8fb1', 8);
  for(const t of G.targets){
    if(t.kind === 'bomb' && !t.dead){ t.dead = true; spawnDefuse(t); }
  }
  for(let i=0;i<HOTPETAL_CAP;i++) spawnHotPetal(true);
}
function spawnDefuse(t){
  addRing(t.x, t.y, t.r * 0.4, t.r * 2.0, 0.3, '#9fe8ff', 4);
  sparkBurst(t.x, t.y, lowFx ? 6 : 10, '#bfeaff');
  addPopup('안전!', t.x, t.y - t.r * 0.5, '#bfeaff', 0);
}
function targetBasePts(type){ return type === 'daruma' ? 150 : type === 'bamboo' ? 40 : type === 'dummy' ? 60 : type === 'watermelon' ? 30 : 25; }
function sliceTarget(t, ang, mx, my, fromNova, crit){
  if(t.dead) return;
  t.dead = true;
  const m = scoreMult();
  const basePts = targetBasePts(t.type);
  const pts = basePts * (crit ? 2 : 1);
  addScore(pts * m);
  createHalves(t, ang);
  burstJuice(t, ang);
  const scols = t.type === 'daruma' ? '#ffe27a' : juiceColors(t.type)[1];
  sparkBurst(mx, my, lowFx ? 5 : (crit ? 14 : 9), crit ? '#ffe27a' : scols, crit ? 1.3 : 1);
  addRing(t.x, t.y, t.r * 0.3, t.r * (crit ? 2.2 : 1.5), crit ? 0.34 : 0.26, crit ? '#fff0a8' : (t.type === 'daruma' ? '#fff0a8' : '#ffffff'), crit ? 6 : 4);
  addSlash(t.x, t.y, ang, t.r * (crit ? 1.25 : 0.95), crit);
  // micro impact on every cut: brief freeze + small zoom punch + directional kick
  const kx = Math.cos(ang), ky = Math.sin(ang);
  hitstop = Math.max(hitstop, crit ? 0.05 : (t.type === 'daruma' ? 0.03 : 0.018));
  addZoom(crit ? 0.85 : 0.4);
  addShake(crit ? 6.5 : (t.type === 'daruma' ? 4.5 : 3), kx * (crit ? 5 : 2.5), ky * (crit ? 5 : 2.5));
  if(crit){
    addCrit();
    addPopup('CRIT +' + fmt(pts * m), t.x, t.y - t.r * 0.55, '#ffe27a', 1, true);
    addEdge('gold', 0.28);
    sfx('slice', 1); synthSfx('crit');
  } else {
    t._pop = addPopup('+' + fmt(pts * m), t.x, t.y - t.r * 0.5, t.type === 'daruma' ? '#ffe27a' : '#ffffff', t.type === 'daruma' ? 1 : 0);
    if(t.type === 'daruma') sfx('daruma', 0.95);
  }
  if(G.feverT <= 0){ G.feverGauge += 1; }
  // chain combo
  G.combo += 1; G.comboT = COMBO_TIME; G.comboPop = 1;
  if(G.combo > G.maxCombo) G.maxCombo = G.combo;
  if(G.combo >= 25) awardMedal('combo25');
  if(G.combo >= 50) awardMedal('combo50');
  // combo tier milestones (6 / 12 / 20 · every 10 after)
  const tier = comboTier(G.combo);
  const milestone = (G.combo === 6 || G.combo === 12 || G.combo === 20 || (G.combo > 20 && G.combo % 10 === 0));
  if(milestone){
    const bonus = Math.round(G.combo * 40 * m);
    addScore(bonus);
    const th = tier === 3 ? 'cyan' : tier === 2 ? 'gold' : tier === 1 ? 'pink' : 'orange';
    setBanner(G.combo + ' COMBO 달성!', '+' + fmt(bonus) + ' 보너스 · 콤보 강화!', th, 1.05, true);
    flash = Math.max(flash, 0.22);
    hitstop = Math.max(hitstop, 0.075);
    addShake(8); addZoom(1.0); addEdge('gold', 0.35);
    sfx('combo', 1); synthSfx('comboUp');
  }
  if(fromNova){
    return;
  }
  // FEVER SLASH charge: consecutive slices during FEVER fill the iai gauge → auto finisher
  if(G.feverT > 0 && !G.fsBusy){
    G.feverSlashCharge += 1;
    if(G.feverSlashCharge >= FSLASH_NEED){ doFeverSlash(ang); }
  }
  if(swipe){
    swipe.sliceCount += 1;
    const n = swipe.sliceCount;
    if(n < 3){
      if(!crit) sfx('slice', 0.85 + Math.random() * 0.12);
    } else {
      const bonus = 50 * n * m;
      addScore(bonus);
      if(G.feverT <= 0) G.feverGauge += 1;
      // combo banner bakes a new text sprite — at most one every 50ms so a fast chain never bakes in a burst
      if(audioClock - lastComboBannerMs >= 50){
        lastComboBannerMs = audioClock;
        if(!milestone && !(G.feverSlashT > 0)) setBanner(n + ' COMBO!', '+' + fmt(bonus) + ' 보너스', 'gold', 0.85);
      }
      hitstop = Math.max(hitstop, 0.06);
      addZoom(0.9);
      sfx('combo', Math.min(1, 0.78 + n * 0.05));
      addRing(mx, my, t.r * 0.5, t.r * 2.6, 0.34, '#ffe27a', 5);
    }
  } else if(!crit){
    sfx('slice', 0.85);
  }
  if(G.feverGauge >= FEVER_MAX && G.feverT <= 0) triggerFever();
}
/* ── FEVER SLASH: iai finisher that fires when the FEVER slice chain fills ── */
function doFeverSlash(ang){
  if(!G || G.fsBusy) return;
  G.fsBusy = true;
  G.feverSlashCharge = 0;
  G.feverSlashN = (G.feverSlashN || 0) + 1;
  G.feverSlashT = 0.62;
  G.feverSlashAng = (ang == null ? -0.46 : ang * 0.25 - 0.36);
  G.slowmoT = Math.max(G.slowmoT, 0.38);
  hitstop = Math.max(hitstop, 0.11);
  flash = Math.max(flash, 0.5); addShake(15); addZoom(1.45); addEdge('gold', 0.8);
  sfx('nova', 0.95); sfx('fever', 0.5);
  addRing(W / 2, H * 0.46, U * 0.2, Math.hypot(W, H) * 0.72, 0.5, '#fff3b0', 12);
  addRing(W / 2, H * 0.46, U * 0.1, Math.hypot(W, H) * 0.52, 0.4, '#ff7fb0', 8);
  sparkBurst(W / 2, H * 0.46, lowFx ? 16 : 26, '#ffe27a', 1.6);
  const list = G.targets.slice();
  let cut = 0;
  for(const t of list){
    if(t.dead) continue;
    if(t.kind === 'bomb'){ t.dead = true; spawnDefuse(t); addScore(Math.round(40 * scoreMult())); cut++; }
    else if(t.kind === 'item'){ collectItem(t, 0, t.x, t.y); }
    else {
      const a = Math.atan2(t.y - H * 0.46, t.x - W / 2) + Math.PI / 2;
      sliceTarget(t, a, t.x, t.y, true, true);
      cut++;
    }
  }
  if(G.boss && G.boss.entering <= 0) hitBoss(3, G.boss.x, G.boss.y, true, G.feverSlashAng);
  const bonus = Math.round((350 + cut * 90) * scoreMult());
  addScore(bonus);
  addPopup('FEVER SLASH +' + fmt(bonus), W / 2, H * 0.42, '#ffe27a', 1, true);
  setBanner('FEVER SLASH!!', '발도 섬광' + (cut > 0 ? ' · ' + cut + '연참' : '') + ' +' + fmt(bonus) + ' 보너스', 'pink', 1.2, true);
  G.fsBusy = false;
}
function drawFeverSlashFx(){
  if(!G || G.feverSlashT <= 0) return;
  const dur = 0.62;
  const k = clamp(1 - G.feverSlashT / dur, 0, 1);
  const out = easeOutCubic(k);
  const al = k < 0.5 ? 1 : clamp((1 - k) / 0.5, 0, 1);
  const cx = W / 2, cy = H * 0.46;
  const diag = Math.hypot(W, H);
  const ang = G.feverSlashAng || -0.46;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.lineCap = 'round';
  const half = diag * (0.18 + 0.72 * out);
  const core = Math.max(3, Math.min(W, H) * 0.085 * (1 - k * 0.55));
  ctx.globalAlpha = al * 0.5;
  ctx.strokeStyle = 'rgba(255,70,150,0.78)'; ctx.lineWidth = core * 4.6;
  ctx.beginPath(); ctx.moveTo(-half, 0); ctx.lineTo(half, 0); ctx.stroke();
  ctx.globalAlpha = al * 0.78;
  ctx.strokeStyle = 'rgba(255,196,80,0.92)'; ctx.lineWidth = core * 2.2;
  ctx.beginPath(); ctx.moveTo(-half, 0); ctx.lineTo(half, 0); ctx.stroke();
  ctx.globalAlpha = al;
  ctx.strokeStyle = 'rgba(255,255,255,0.98)'; ctx.lineWidth = core * 0.85;
  ctx.beginPath(); ctx.moveTo(-half, 0); ctx.lineTo(half, 0); ctx.stroke();
  ctx.globalAlpha = al * 0.8;
  ctx.lineWidth = Math.max(1.5, core * 0.16);
  ctx.beginPath(); ctx.moveTo(-half, -core * 1.15); ctx.lineTo(half, -core * 1.15); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-half, core * 1.15); ctx.lineTo(half, core * 1.15); ctx.stroke();
  // crossing counter-beam
  ctx.rotate(1.25);
  const half2 = half * 0.72;
  ctx.globalAlpha = al * 0.58;
  ctx.strokeStyle = 'rgba(255,110,190,0.82)'; ctx.lineWidth = core * 2.6;
  ctx.beginPath(); ctx.moveTo(-half2, 0); ctx.lineTo(half2, 0); ctx.stroke();
  ctx.globalAlpha = al * 0.95;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = core * 0.55;
  ctx.beginPath(); ctx.moveTo(-half2, 0); ctx.lineTo(half2, 0); ctx.stroke();
  ctx.restore();
  // expanding rings + sparkle stars (screen space)
  const R = Math.min(W, H) * (0.16 + 0.62 * out);
  ctx.save();
  ctx.globalAlpha = al * 0.8;
  ctx.strokeStyle = 'rgba(255,240,170,0.9)'; ctx.lineWidth = Math.max(2, 12 * (1 - k));
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
  ctx.globalAlpha = al * 0.55;
  ctx.strokeStyle = 'rgba(255,150,200,0.82)'; ctx.lineWidth = Math.max(1.5, 7 * (1 - k));
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.72, 0, TAU); ctx.stroke();
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const len = diag * 0.56;
  for(let i=0;i<7;i++){
    const t2 = (i / 6) * 2 - 1;
    const px = cx + ca * t2 * len * (0.35 + 0.65 * out) + (i % 2 ? 1 : -1) * sa * (18 + i * 4);
    const py = cy + sa * t2 * len * (0.35 + 0.65 * out) - (i % 2 ? 1 : -1) * ca * (18 + i * 4);
    const sr = (10 + (i % 3) * 8) * (0.6 + 0.8 * out) * (1 - k * 0.5) * (U / 390);
    ctx.globalAlpha = al * 0.95;
    star4Path(px, py, sr, sr * 0.28);
    ctx.fillStyle = i % 2 ? '#fff6c2' : '#ffffff'; ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
function doNova(){
  if(!G) return;
  setBanner('NOVA 일섬!!', '화면을 한 번에 베어버린다!', 'orange', 1.05);
  flash = Math.max(flash, 0.45); addShake(12); addZoom(1.2); addEdge('gold', 0.55);
  hitstop = Math.max(hitstop, 0.06);
  sfx('nova');
  G.novaT = 0.55;
  addRing(W / 2, H * 0.5, U * 0.2, Math.hypot(W, H) * 0.75, 0.5, '#fff3b0', 12);
  addRing(W / 2, H * 0.5, U * 0.1, Math.hypot(W, H) * 0.55, 0.4, '#ffb320', 8);
  const list = G.targets.slice();
  const m = scoreMult();
  for(const t of list){
    if(t.dead) continue;
    if(t.kind === 'bomb'){
      t.dead = true; spawnDefuse(t); addScore(30 * m); addPopup('+' + fmt(30 * m), t.x, t.y - t.r * 0.5, '#bfeaff', 0);
    } else if(t.kind === 'item'){
      collectItem(t, 0, t.x, t.y);
    } else {
      const a = Math.atan2(t.y - H / 2, t.x - W / 2) + Math.PI / 2;
      sliceTarget(t, a, t.x, t.y, true, false);
    }
  }
  if(G.boss && G.boss.entering <= 0) hitBoss(2, G.boss.x, G.boss.y, false, null);
}
function collectItem(t, ang, mx, my){
  if(t.dead) return;
  t.dead = true;
  const m = scoreMult();
  addScore(20 * m);
  const def = ITEM_DEF[t.sub] || ITEM_DEF.shield;
  addRing(t.x, t.y, t.r * 0.4, t.r * 2.6, 0.36, def.color2, 5);
  sparkBurst(t.x, t.y, lowFx ? 8 : 12, def.color2);
  addPopup('+' + fmt(20 * m), t.x, t.y - t.r * 0.5, def.color2, 0);
  sfx('item');
  if(t.sub === 'shield'){
    G.shieldT = Math.max(G.shieldT, 10);
    setBanner('SHIELD!', '폭탄을 한 번 막아준다!', 'blue', 0.85);
  } else if(t.sub === 'double'){
    G.doubleT = Math.max(G.doubleT, 9);
    setBanner('2× SCORE!', '점수가 2배!', 'pink', 0.85);
  } else if(t.sub === 'slow'){
    G.slowT = Math.max(G.slowT, 5);
    setBanner('SLOW MOTION', '세상이 느려진다!', 'violet', 0.85);
  } else if(t.sub === 'nova'){
    doNova();
  }
  if(G.feverT <= 0 && t.sub !== 'nova'){ G.feverGauge = Math.min(FEVER_MAX - 0.001, G.feverGauge + 0.5); }
}
function hitBomb(t, ang, px, py){
  if(t.dead) return;
  t.dead = true;
  const x = t.x, y = t.y;
  // boom visuals
  addRing(x, y, t.r * 0.5, t.r * 4.2, 0.45, '#ffd27a', 8);
  addRing(x, y, t.r * 0.3, t.r * 2.6, 0.35, '#ff7a4d', 6);
  sparkBurst(x, y, lowFx ? 16 : 26, '#ffcf6b', 1.35);
  for(let i=0;i<(lowFx ? 8 : 14);i++){
    const a = Math.random() * TAU, sp = rnd(120, 420);
    addDrop(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 80, rnd(3, 7), i % 2 ? '#ffb347' : '#5c6370', rnd(0.4, 0.8));
  }
  if(G.shieldT > 0){
    // 패링: the shield turns an accidental bomb slice into a parry — clears every bomb on screen
    G.shieldT = 0;
    if(G.parries == null) G.parries = 0;
    G.parries++;
    // 연속 패링 체인 → 역공 배율 (PARRY_CHAIN_WINDOW 안에 다시 패링하면 한 단계 상승, 최대 ×3.0)
    if(G.parryChainT > 0 && G.parryChain > 0) G.parryChain += 1; else G.parryChain = 1;
    G.parryChainT = PARRY_CHAIN_WINDOW;
    G.counterMul = Math.min(3, 1 + 0.5 * G.parryChain);
    G.counterT = PARRY_COUNTER_DUR;
    const pa = ang || 0, pkx = Math.cos(pa), pky = Math.sin(pa);
    // 역공 slow-motion: brief freeze frame + world slow so the counter window reads
    flash = Math.max(flash, 0.40); addShake(13, pkx * 6, pky * 6);
    hitstop = Math.max(hitstop, 0.13);
    G.slowmoT = Math.max(G.slowmoT, 0.42);
    addZoom(1.2); addEdge('gold', 0.55);
    sfx('block', 1); synthSfx('parry');
    const pm = scoreMult();
    const pbonus = Math.round(120 * pm);
    addScore(pbonus);
    const mulTxt = '×' + fmtMul(G.counterMul);
    setBanner('패링!! ' + mulTxt + ' 역공', (G.parryChain >= 2 ? '연쇄 패링 ' + G.parryChain + ' · ' : '') + Math.round(PARRY_COUNTER_DUR) + '초간 점수 ' + mulTxt, 'blue', 1.15, true);
    addRing(x, y, t.r * 0.4, t.r * 5.5, 0.5, '#bfeaff', 9);
    addRing(x, y, t.r * 0.2, t.r * 3.4, 0.4, '#fff6c2', 6);
    addRing(x, y, t.r * 0.3, t.r * 7.0, 0.6, '#ff9a7a', 6);
    addSlash(x, y, pa, t.r * 1.5, true, '#bfeaff');
    addPopup('PARRY ' + mulTxt + ' +' + fmt(pbonus), x, y - t.r, '#bfeaff', 1, true);
    for(let i=0;i<G.targets.length;i++){
      const o = G.targets[i];
      if(o !== t && !o.dead && o.kind === 'bomb'){ o.dead = true; spawnDefuse(o); addScore(Math.round(30 * pm)); }
    }
    awardMedal('first_parry');
    return;
  }
  const rem = G.lives - 1;
  loseLife('BOOM!!', '폭탄을 베면 안 돼! 남은 목숨 ' + rem);
}
function loseLife(title, sub){
  if(!G) return;
  G.lives -= 1;
  G.missCount = 0;
  flash = Math.max(flash, 0.55); addShake(18); hitstop = Math.max(hitstop, 0.09);
  addZoom(1.25); addEdge('red', 0.75);
  sfx('boom'); sfx('taiko', 0.6);
  resetCombo();
  if(G.lives <= 0){
    G.lives = 0;
    G.dying = 0.9;
    G.feverT = 0;
    setBanner('K.O.!', '', 'red', 0.9, true);
  } else {
    setBanner(title, sub || '', 'red', 1.15);
  }
}
function registerMiss(t){
  if(!G || G.dying > 0) return;
  G.missCount = (G.missCount || 0) + 1;
  resetCombo();
  const px = clamp(t.x, 60, W - 60);
  addPopup('놓침!', px, H - 92 - safeB, '#ffb0b0', 1);
  if(G.missCount >= MISS_LIMIT){
    const rem = G.lives - 1;
    loseLife('MISS 3!!', '3번 놓쳐서 목숨 -1 · 남은 목숨 ' + Math.max(0, rem));
  } else {
    sfx('ui', 0.8);
    addEdge('red', 0.25);
    setBanner('놓침! ' + G.missCount + '/' + MISS_LIMIT, (MISS_LIMIT - G.missCount) + '번 더 놓치면 목숨 -1', 'red', 0.72);
  }
}

/* ───────────────────────────── update ───────────────────────────── */
function tickWave(dt){
  if(G.wavePhase === 'spawning'){
    G.spawnT -= dt;
    if(G.spawnT <= 0){
      if(G.waveSpawned < G.waveTotal){
        const remain = G.waveTotal - G.waveSpawned;
        let n = 1;
        const roll = Math.random();
        if(G.wave >= 1 && roll < 0.18 + Math.min(0.18, (G.wave - 1) * 0.03)) n = 2;
        if(G.wave >= 2 && roll < 0.06 + Math.min(0.16, (G.wave - 2) * 0.03)) n = 3;
        if(G.wave >= 5 && roll < 0.03 + Math.min(0.10, (G.wave - 5) * 0.02)) n = 4;
        n = Math.min(n, remain);
        for(let i=0;i<n;i++) spawnWaveOne();
        G.spawnT = G.spawnGap * rnd(0.68, 1.18);
      }
      if(G.waveSpawned >= G.waveTotal) G.wavePhase = 'clearing';
    }
  } else if(G.wavePhase === 'clearing'){
    if(countLiveWave() === 0){
      G.wavePhase = 'inter';
      G.waveT = 1.25;
      const bonus = 100 * G.wave;
      addScore(bonus);
      setBanner('WAVE ' + G.wave + ' CLEAR!', '+' + fmt(bonus) + ' 보너스', 'green', 1.15);
      sfx('taiko'); sfx('combo', 0.7);
      addRing(W / 2, H * 0.45, 40, Math.max(W, H) * 0.6, 0.5, '#7de8ff', 6);
    }
  } else if(G.wavePhase === 'inter'){
    G.waveT -= dt;
    if(G.waveT <= 0) beginWave(G.wave + 1);
  }
}
function updateWorld(dt){
  if(!G) return;
  const grav = GRAV;
  // targets
  for(let i=G.targets.length-1;i>=0;i--){
    const t = G.targets[i];
    if(t.dead){ G.targets.splice(i, 1); continue; }
    if(t.still){ t.t += dt; if(t.t > 60) G.targets.splice(i, 1); continue; }
    t.t += dt;
    t.x += t.vx * dt; t.y += t.vy * dt; t.vy += grav * (t.gk || 1) * dt; t.rot += t.rotVel * dt;
    // a normal wave target that falls off the bottom unsliced counts as a miss
    if(t.kind === 'target' && t.wave && !t.missed && t.y - t.r > H + 1){ t.missed = true; registerMiss(t); }
    if(t.y > H + t.r + 90 || t.x < -t.r * 3 || t.x > W + t.r * 3 || t.t > 10) G.targets.splice(i, 1);
  }
  // halves
  for(let i=halves.length-1;i>=0;i--){
    const h = halves[i]; h.t += dt;
    h.x += h.vx * dt; h.y += h.vy * dt; h.vy += grav * 0.82 * dt; h.rot += h.rotVel * dt;
    if(h.y > H + h.r * 2.8 || h.x < -h.r * 4 || h.x > W + h.r * 4) recycleAt(halves, _poolHalves, i);
  }
}
function updateFx(dt){
  for(let i=halves.length-1;i>=0;i--){ if(halves[i].t > 3.2) recycleAt(halves, _poolHalves, i); }
  for(let i=drops.length-1;i>=0;i--){
    const d = drops[i]; d.life -= dt;
    if(d.life <= 0){ recycleAt(drops, _poolDrops, i); continue; }
    d.x += d.vx * dt; d.y += d.vy * dt; d.vy += d.grav * dt;
  }
  for(let i=sparks.length-1;i>=0;i--){
    const s = sparks[i]; s.life -= dt;
    if(s.life <= 0){ recycleAt(sparks, _poolSparks, i); continue; }
    s.x += s.vx * dt; s.y += s.vy * dt; s.vy += s.grav * dt;
  }
  for(let i=rings.length-1;i>=0;i--){ const r = rings[i]; r.t += dt; if(r.t >= r.dur) recycleAt(rings, _poolRings, i); }
  for(let i=slashes.length-1;i>=0;i--){ const s = slashes[i]; s.t += dt; if(s.t >= s.dur) recycleAt(slashes, _poolSlashes, i); }
  for(let i=popups.length-1;i>=0;i--){ const p = popups[i]; p.t += dt; p.y += p.vy * dt; p.vy *= Math.max(0, 1 - dt * 2.6); if(p.t >= p.dur) recycleAt(popups, _poolPopups, i); }
  for(let i=hotPetals.length-1;i>=0;i--){
    const p = hotPetals[i]; p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.rotV * dt;
    if(p.life <= 0 || p.x > W + 40 || p.y > H + 40) hotPetals.splice(i, 1);
  }
  for(let i=trails.length-1;i>=0;i--){ if(timeNow - trails[i].endT > 0.3) trails.splice(i, 1); }
}
function updatePetals(dt, boost){
  for(let i=0;i<petals.length;i++){
    const p = petals[i];
    p.y += p.vy * boost * dt;
    p.x += (p.vx + Math.sin(p.phase + timeNow * p.swayF) * p.swayA) * boost * dt;
    p.rot += p.rotV * boost * dt;
    if(p.y > H + 30 || p.x > W + 30 || p.x < -30) resetPetal(p, true);
  }
  // gentle hot petal stream while fever is active / fading
  if(G && (G.feverT > 0 || feverFade > 0.15)){
    const want = Math.min(HOTPETAL_CAP, Math.floor(30 * Math.max(feverFade, 0.25)));
    if(hotPetals.length < want && Math.random() < 0.45) spawnHotPetal(false);
  }
}
function updateGame(rawDt){
  if(!G) return;
  if(banner){ banner.t += rawDt; if(banner.t >= banner.dur) banner = null; }

  if(G.dying > 0){
    G.dying -= rawDt;
    if(G.dying <= 0){ showOver(); return; }
    updateWorld(rawDt * 0.5);
    return;
  }

  // buff timers (real time)
  if(G.feverT > 0){
    G.feverT -= rawDt;
    G.feverBeatT -= rawDt;
    if(G.feverBeatT <= 0){ sfx('taiko', 0.5); G.feverBeatT = 0.3; }
    G.feverSpawnT -= rawDt;
    if(G.feverSpawnT <= 0){ spawnFeverBatch(); G.feverSpawnT = rnd(0.16, 0.28); }
    if(G.feverT <= 0) G.feverT = 0;
  }
  const ftarget = G.feverT > 0 ? 1 : 0;
  feverFade += (ftarget - feverFade) * Math.min(1, rawDt * 5);
  if(feverFade < 0.003) feverFade = 0;
  if(G.doubleT > 0) G.doubleT = Math.max(0, G.doubleT - rawDt);
  if(G.slowT > 0) G.slowT = Math.max(0, G.slowT - rawDt);
  if(G.shieldT > 0) G.shieldT = Math.max(0, G.shieldT - rawDt);
  if(G.counterT > 0) G.counterT = Math.max(0, G.counterT - rawDt);
  if(G.parryChainT > 0){ G.parryChainT = Math.max(0, G.parryChainT - rawDt); if(G.parryChainT <= 0) G.parryChain = 0; }
  if(G.feverSlashT > 0) G.feverSlashT = Math.max(0, G.feverSlashT - rawDt);
  if(G.slowmoT > 0) G.slowmoT = Math.max(0, G.slowmoT - rawDt);
  if(G.comboT > 0){
    G.comboT -= rawDt;
    if(G.comboT <= 0) resetCombo();
  }
  if(G.comboPop > 0) G.comboPop = Math.max(0, G.comboPop - rawDt * 3.2);
  if(G.novaT > 0) G.novaT = Math.max(0, G.novaT - rawDt);
  G.elapsed += rawDt;

  let wdt = rawDt;
  if(hitstop > 0){
    hitstop -= rawDt;
    if(hitstop < 0) hitstop = 0;
    wdt = 0;
  }
  if(G.slowmoT > 0) wdt *= 0.32;      // parry counter / FEVER SLASH slow-motion
  if(G.slowT > 0) wdt *= 0.55;

  // boss
  if(G.boss){
    const b = G.boss;
    if(b.entering > 0){
      b.entering = Math.max(0, b.entering - rawDt);
    } else {
      b.t -= wdt;
      if(b.t <= 0){ b.t = 0; bossTimeout(); }
      else {
        // distraction bombs arc through the boss area so blind mashing gets punished
        G.bossBombT -= wdt;
        if(G.bossBombT <= 0){ spawnBossBomb(); G.bossBombT = rnd(1.7, 2.7); }
      }
    }
    b.hitFlash = Math.max(0, b.hitFlash - rawDt * 4.2);
    b.wob = Math.max(0, b.wob - rawDt * 5);
    // knockback spring back to centre
    if(b.kx || b.ky){
      const kd = Math.exp(-rawDt * 11);
      b.kx *= kd; b.ky *= kd;
      if(Math.abs(b.kx) < 0.05) b.kx = 0;
      if(Math.abs(b.ky) < 0.05) b.ky = 0;
    }
    if(b.squash > 0) b.squash = Math.max(0, b.squash - rawDt * 5.5);
  }

  if(wdt > 0) tickWave(wdt);
  updateWorld(wdt);
}

function tickScreenFx(rawDt){
  if(flash > 0) flash = Math.max(0, flash - rawDt * 2.0);
  if(shake > 0) shake = Math.max(0, shake - rawDt * 46);
  if(kickX || kickY){
    const k = Math.exp(-rawDt * 17);
    kickX *= k; kickY *= k;
    if(Math.abs(kickX) < 0.05) kickX = 0;
    if(Math.abs(kickY) < 0.05) kickY = 0;
  }
  if(zoomPunch > 0) zoomPunch = Math.max(0, zoomPunch - rawDt * 8.2);
  if(edgeFlash > 0) edgeFlash = Math.max(0, edgeFlash - rawDt * 2.7);
}
function update(rawDt){
  if(state !== 'paused'){
    tickScreenFx(rawDt);
    const boost = (G && G.feverT > 0) ? 1.9 : 1;
    if(state === 'title' || state === 'over' || state === 'playing') updatePetals(rawDt, boost);
  }
  if(state === 'playing'){
    updateGame(rawDt);
    if(state === 'playing'){
      const fxDt = hitstop > 0 ? rawDt * 0.14 : ((G && G.slowmoT > 0) ? rawDt * 0.42 : rawDt);   // freeze frame / slow-mo also slows fx
      updateFx(fxDt);
    }
  } else if(state === 'title'){
    updateAttract(rawDt);
    updateFx(rawDt);
  } else if(state === 'over'){
    updateFx(rawDt);
  }
}

/* ───────────────────────────── drawing: world ───────────────────────────── */
function drawDrops(){
  if(!drops.length) return;
  for(let i=0;i<drops.length;i++){
    const d = drops[i];
    const a = clamp(d.life * 2.2, 0, 1);
    const sz = d.r * 2.667;
    ctx.globalAlpha = a;
    ctx.drawImage(getDropSprite(d.color), d.x - sz / 2, d.y - sz / 2, sz, sz);
  }
  ctx.globalAlpha = 1;
}
function drawSparks(){
  if(!sparks.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for(let i=0;i<sparks.length;i++){
    const s = sparks[i];
    const k = clamp(s.life / s.max, 0, 1);
    ctx.globalAlpha = k;
    ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(1.2, s.size * k);
    const vx = s.vx, vy = s.vy;
    const len = 0.035;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - vx * len, s.y - vy * len); ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawRings(){
  if(!rings.length) return;
  ctx.save();
  for(let i=0;i<rings.length;i++){
    const r = rings[i];
    const k = clamp(r.t / r.dur, 0, 1);
    const rad = r.r0 + (r.rMax - r.r0) * easeOutCubic(k);
    ctx.globalAlpha = (1 - k) * 0.9;
    ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1, r.lw * (1 - k));
    ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawPopups(){
  for(let i=0;i<popups.length;i++){
    const p = popups[i];
    const k = p.t / p.dur;
    const sc = p.crit
      ? (p.t < 0.16 ? 1.4 * (0.55 + 0.45 * easeOutBack(p.t / 0.16)) : 1 + 0.14 * clamp(1 - (p.t - 0.16) / 0.25, 0, 1))
      : (p.t < 0.12 ? 0.6 + 0.4 * easeOutBack(p.t / 0.12) : 1);
    const al = k > 0.65 ? clamp(1 - (k - 0.65) / 0.35, 0, 1) : 1;
    const sty = popupStyle(p.color, !!p.size);
    ctx.save();
    ctx.translate(p.x, p.y);
    if(p.crit) ctx.rotate(-0.055);
    ctx.scale(sc, sc); ctx.globalAlpha = al;
    // score popups (+1,200 / CRIT +60) are blitted from the pre-baked glyph strip — no canvas bake mid-slice
    if(drawGlyphRun(p.text, 0, 0, sty, 'center') < 0) blitText(p.text, 0, 0, Object.assign({ align: 'center' }, sty));
    ctx.restore();
  }
}
function drawSlashes(){
  if(!slashes.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  for(let i=0;i<slashes.length;i++){
    const s = slashes[i];
    const k = clamp(s.t / s.dur, 0, 1);
    const out = easeOutCubic(k);
    // hold bright for the first 30% (the cut reads instantly), then fade out
    const al = k < 0.3 ? 1 : Math.pow(clamp((1 - k) / 0.7, 0, 1), 1.3);
    const wk = 1 - k * 0.8;
    const ca = Math.cos(s.ang), sa = Math.sin(s.ang);
    const len = s.r * (1.35 + 1.0 * out);
    ctx.globalAlpha = al;
    // razor cut line along the swipe
    ctx.strokeStyle = s.col || (s.crit ? 'rgba(255,226,122,0.98)' : 'rgba(255,255,255,0.98)');
    ctx.lineWidth = Math.max(2, s.r * 0.34 * wk);
    ctx.beginPath(); ctx.moveTo(s.x - ca * len, s.y - sa * len); ctx.lineTo(s.x + ca * len, s.y + sa * len); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.98)';
    ctx.lineWidth = Math.max(1.4, s.r * 0.15 * wk);
    ctx.beginPath(); ctx.moveTo(s.x - ca * len * 0.86, s.y - sa * len * 0.86); ctx.lineTo(s.x + ca * len * 0.86, s.y + sa * len * 0.86); ctx.stroke();
    // blade-edge crescent perpendicular to the cut
    const span = Math.PI * (0.40 + 0.5 * out);
    const mid = s.ang + Math.PI / 2;
    const rad = s.r * (0.92 + 0.62 * out);
    ctx.globalAlpha = al * 0.95;
    ctx.strokeStyle = s.col || (s.crit ? 'rgba(255,236,150,0.98)' : 'rgba(190,248,255,0.98)');
    ctx.lineWidth = Math.max(2, s.r * 0.26 * wk);
    ctx.beginPath(); ctx.arc(s.x, s.y, rad, mid - span, mid + span); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.98)';
    ctx.lineWidth = Math.max(1.2, s.r * 0.09 * wk);
    ctx.beginPath(); ctx.arc(s.x, s.y, rad, mid - span * 0.85, mid + span * 0.85); ctx.stroke();
    // centre impact flash
    const fl = SPR.flash;
    if(fl){
      const fh = s.r * (1.3 + 1.6 * out) * (s.crit ? 1.3 : 1);
      ctx.globalAlpha = al * (s.crit ? 0.95 : 0.78) * (1 - k * 0.45);
      ctx.drawImage(fl, s.x - fh, s.y - fh, fh * 2, fh * 2);
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawTrails(){
  const now = timeNow;
  for(let i=0;i<trails.length;i++) drawRibbon(trails[i].pts, now, 0.8 * clamp(1 - (now - trails[i].endT) / 0.3, 0, 1), trails[i].speed || 1);
  if(swipe){
    if(swipe.pts.length < 2){
      // instant feedback at the touch point before the finger moves
      const p0 = swipe.pts[0];
      if(p0){
        const glow = SPR.glows ? SPR.glows.cool : null;
        const gh = U * 0.07;
        if(glow){
          ctx.globalAlpha = 0.8; ctx.drawImage(glow, p0.x - gh, p0.y - gh, gh * 2, gh * 2); ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(p0.x, p0.y, U * 0.02, 0, TAU); ctx.fill();
        }
      }
    } else drawRibbon(swipe.pts, now, 1, swipe.speed || 1);
  }
}
function drawRibbon(pts, now, alphaMul, spd){
  if(alphaMul <= 0.01) return;
  const n = pts.length; if(n < 2) return;
  let start = 0;
  while(start < n && now - pts[start].t > 0.2) start++;
  if(n - start < 2) return;
  const hot = (G && G.feverT > 0) || feverFade > 0.5;
  const slow = G && G.slowT > 0;
  const glowCol = hot ? 'rgba(255,170,60,0.26)' : (slow ? 'rgba(160,120,255,0.26)' : 'rgba(64,215,255,0.26)');
  const midCol  = hot ? 'rgba(255,236,140,0.92)' : (slow ? 'rgba(214,196,255,0.92)' : 'rgba(186,248,255,0.95)');
  const wk = clamp(0.86 + ((spd || 1) - 0.25) * 0.26, 0.86, 1.42);
  const baseW = U * 0.054 * wk;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const cut = start + Math.max(1, Math.floor((n - start) * 0.42));
  const seg = (a, b, gw, mw, cw, al) => {
    ctx.globalAlpha = alphaMul * al;
    ctx.beginPath();
    ctx.moveTo(pts[a].x, pts[a].y);
    for(let i=a+1;i<=b;i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.strokeStyle = glowCol; ctx.lineWidth = gw; ctx.stroke();
    ctx.strokeStyle = midCol; ctx.lineWidth = mw; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.96)'; ctx.lineWidth = Math.max(1.2, cw); ctx.stroke();
  };
  if(cut < n - 1){
    seg(start, cut, baseW * 0.9, baseW * 0.34, baseW * 0.12, 0.55);   // tapering tail
    seg(cut, n - 1, baseW * 2.0, baseW * 0.78, baseW * 0.30, 1);      // bright blade head
  } else {
    seg(start, n - 1, baseW * 2.0, baseW * 0.78, baseW * 0.30, 1);
  }
  // bright tip: baked glow sprite + 4-point star
  const tip = pts[n - 1];
  const tipR = baseW * 0.5;
  const glow = SPR.glows ? (hot ? SPR.glows.hot : (slow ? SPR.glows.slow : SPR.glows.cool)) : null;
  if(glow){
    const gh = tipR * 3.0;
    ctx.globalAlpha = alphaMul * 0.9;
    ctx.drawImage(glow, tip.x - gh, tip.y - gh, gh * 2, gh * 2);
  }
  ctx.globalAlpha = alphaMul * 0.97;
  star4Path(tip.x, tip.y, tipR * 1.9, tipR * 0.5);
  ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawNovaFx(){
  if(!G || G.novaT <= 0) return;
  const p = 1 - G.novaT / 0.55;
  ctx.save();
  ctx.globalAlpha = clamp(1 - p, 0, 1) * 0.85;
  const R = Math.hypot(W, H) * 0.62 * easeOutCubic(p);
  ctx.strokeStyle = '#fff6c2'; ctx.lineWidth = 14 * (1 - p) + 2;
  ctx.beginPath(); ctx.arc(W/2, H*0.5, R, 0, TAU); ctx.stroke();
  // diagonal slash beam
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 22 * (1 - p) + 3; ctx.lineCap = 'round';
  const d = Math.max(W, H) * 0.72;
  ctx.beginPath(); ctx.moveTo(W/2 - d, H*0.5 + d*0.42); ctx.lineTo(W/2 + d, H*0.5 - d*0.42); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,210,90,0.8)'; ctx.lineWidth = 8 * (1 - p) + 1;
  ctx.beginPath(); ctx.moveTo(W/2 - d, H*0.5 - d*0.42); ctx.lineTo(W/2 + d, H*0.5 + d*0.42); ctx.stroke();
  ctx.restore();
}
function drawFeverAtmosphere(){
  if(feverFade <= 0.004) return;
  const f = feverFade;
  const ga = ctx.globalAlpha;
  if(SPR.feverGlow){
    ctx.globalAlpha = ga * f;
    ctx.drawImage(SPR.feverGlow, -20, -20);
  }
  if(SPR.feverRays){
    const size = Math.max(W, H) * 1.584;
    ctx.save();
    ctx.translate(W / 2, H * 0.45);
    ctx.rotate(timeNow * 0.5);
    ctx.globalAlpha = ga * f;
    ctx.drawImage(SPR.feverRays, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  ctx.globalAlpha = ga;
}

/* ───────────────────────────── drawing: HUD ───────────────────────────── */
// heart art (baked once into SPR.hearts)
function heartArt(x, y, s, on){
  heartPath(x, y, s);
  if(on){
    const g = ctx.createLinearGradient(0, y - s, 0, y + s);
    g.addColorStop(0, '#ff8a95'); g.addColorStop(1, '#ff3d63');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, s * 0.2); ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x - s * 0.4, y - s * 0.32, s * 0.22, s * 0.14, -0.6, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.34)'; ctx.fill();
    ctx.strokeStyle = 'rgba(34,48,72,0.38)'; ctx.lineWidth = Math.max(1.5, s * 0.16); ctx.lineJoin = 'round'; ctx.stroke();
  }
}
// round button art (baked once per radius/icon into SPR.buttons)
function paintRoundBtnArt(c, icon, isMuted){
  ctx.save();
  ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU);
  ctx.fillStyle = 'rgba(255,252,244,0.86)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#24385c'; ctx.fillStyle = '#24385c';
  const r = c.r;
  if(icon === 'mute' || icon === 'sound'){
    ctx.lineWidth = Math.max(2, r * 0.13); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(c.x - r * 0.42, c.y - r * 0.16); ctx.lineTo(c.x - r * 0.2, c.y - r * 0.16);
    ctx.lineTo(c.x + r * 0.06, c.y - r * 0.42); ctx.lineTo(c.x + r * 0.06, c.y + r * 0.42);
    ctx.lineTo(c.x - r * 0.2, c.y + r * 0.16); ctx.lineTo(c.x - r * 0.42, c.y + r * 0.16);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if(isMuted){
      ctx.strokeStyle = '#ff4d5e'; ctx.lineWidth = Math.max(2.2, r * 0.15);
      ctx.beginPath(); ctx.moveTo(c.x + r * 0.28, c.y - r * 0.3); ctx.lineTo(c.x + r * 0.72, c.y + r * 0.3);
      ctx.moveTo(c.x + r * 0.72, c.y - r * 0.3); ctx.lineTo(c.x + r * 0.28, c.y + r * 0.3); ctx.stroke();
    } else {
      ctx.lineWidth = Math.max(1.8, r * 0.12);
      ctx.beginPath(); ctx.arc(c.x + r * 0.12, c.y, r * 0.42, -0.8, 0.8); ctx.stroke();
      ctx.beginPath(); ctx.arc(c.x + r * 0.12, c.y, r * 0.72, -0.8, 0.8); ctx.stroke();
    }
  } else if(icon === 'pause'){
    ctx.fillRect(c.x - r * 0.34, c.y - r * 0.4, r * 0.25, r * 0.8);
    ctx.fillRect(c.x + r * 0.1, c.y - r * 0.4, r * 0.25, r * 0.8);
  } else if(icon === 'full'){
    // ⛶ four corner brackets — fullscreen toggle
    const k = r * 0.46, arm = r * 0.34;
    ctx.lineWidth = Math.max(2, r * 0.15); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(c.x - k, c.y - k + arm); ctx.lineTo(c.x - k, c.y - k); ctx.lineTo(c.x - k + arm, c.y - k);
    ctx.moveTo(c.x + k - arm, c.y - k); ctx.lineTo(c.x + k, c.y - k); ctx.lineTo(c.x + k, c.y - k + arm);
    ctx.moveTo(c.x + k, c.y + k - arm); ctx.lineTo(c.x + k, c.y + k); ctx.lineTo(c.x + k - arm, c.y + k);
    ctx.moveTo(c.x - k + arm, c.y + k); ctx.lineTo(c.x - k, c.y + k); ctx.lineTo(c.x - k, c.y + k - arm);
    ctx.stroke();
  }
  ctx.restore();
}
function drawRoundBtn(c, icon){
  if(!c) return;
  const key = c.r + '|' + (icon === 'pause' ? 'pause' : (icon === 'full' ? 'full' : (muted ? 'mute' : 'sound')));
  const sp = SPR.buttons && SPR.buttons[key];
  if(sp){ ctx.drawImage(sp.c, c.x - sp.half, c.y - sp.half); return; }
}
function drawHUD(){
  if(!G) return;
  const top = safeT + 8;
  const m = 14;
  const maxW = ui.scoreMaxW || Math.max(80, W / 2 - 60);
  // ── score (left) — auto-shrinks to stay clear of the centre column
  blitText('SCORE', m, top + 6, { size: 10.5, weight: 700, font: F_PIX, align: 'left', fill: '#fff8ea', stroke: 'rgba(28,38,58,0.6)', strokeW: 3 });
  const hst = hudStyles();
  const sSize = hst.score.size;
  const scoreStr = fmt(G.score);
  const scoreY = top + 16 + sSize * 0.42;
  const sw0 = glyphRunWidth(scoreStr, hst.score);
  if(sw0 >= 0){
    const sc = sw0 > maxW ? maxW / sw0 : 1;
    ctx.save();
    ctx.translate(m, scoreY); ctx.scale(sc, sc);
    if(drawGlyphRun(scoreStr, 0, 0, hst.score, 'left') < 0) blitText(scoreStr, 0, 0, hst.scoreTail);
    ctx.restore();
  } else blitText(scoreStr, m, scoreY, hst.scoreTail);
  // BEST line (same column width)
  {
    const bStr = 'BEST ' + fmt(best);
    const bOpt = { size: 11, weight: 700, font: F_PIX, align: 'left', fill: '#fff3d8', stroke: 'rgba(28,38,58,0.55)', strokeW: 3 };
    const bsp = getTextSprite(bStr, bOpt);
    const bsc = bsp.tw > maxW ? maxW / bsp.tw : 1;
    ctx.save();
    ctx.translate(m, top + 16 + sSize * 0.95); ctx.scale(bsc, bsc);
    blitText(bStr, 0, 0, bOpt);
    ctx.restore();
  }
  // combo chain under best (tier colour + timer bar)
  if(G.combo >= 2){
    const cy = top + 16 + sSize * 0.95 + 26;
    const sc = 1 + G.comboPop * 0.30;
    const hot = G.feverT > 0;
    const tier = comboTier(G.combo);
    const cst = hot ? hst.comboHot : (tier >= 3 ? hst.comboT3 : (tier === 2 ? hst.comboT2 : (tier === 1 ? hst.comboT1 : hst.comboCool)));
    const ctail = hot ? hst.comboHotTail : (tier >= 3 ? hst.comboT3Tail : (tier === 2 ? hst.comboT2Tail : (tier === 1 ? hst.comboT1Tail : hst.comboCoolTail)));
    const cStr = String(G.combo);
    const cw = glyphRunWidth(cStr, cst);
    const tailSp = getTextSprite(' COMBO', ctail);
    const totW = cw >= 0 ? cw + tailSp.tw : tailSp.tw * 2;
    const csc = totW > maxW ? (maxW / totW) * sc : sc;
    ctx.save();
    ctx.translate(m, cy); ctx.scale(csc, csc);
    if(cw >= 0){
      drawGlyphRun(cStr, 0, 0, cst, 'left');
      blitText(' COMBO', cw, 0, ctail);
    } else blitText(cStr + ' COMBO', 0, 0, ctail);
    ctx.restore();
    const barW = Math.min(maxW * 0.9, 86);
    const barY = cy + cst.size * 0.62 + 4;
    fillRR(ctx, m, barY, barW, 4, 2, 'rgba(26,38,58,0.35)');
    const bf = clamp(G.comboT / COMBO_TIME, 0, 1);
    if(bf > 0.02) fillRR(ctx, m, barY, barW * bf, 4, 2, hot ? '#ff6aa8' : COMBO_TIER_COL[tier]);
  }
  // ── hearts + buttons (right)
  const hs = clamp(U * 0.033, 10, 15);
  const hp = SPR.hearts;
  if(hp){
    for(let i=0;i<3;i++){
      const hx = W - m - hs - i * (hs * 2.45);
      ctx.drawImage(i < G.lives ? hp.on : hp.off, hx - hp.half, (top + 13) - hp.half);
    }
  }
  drawRoundBtn(ui.full, 'full');
  drawRoundBtn(ui.pause, 'pause');
  drawRoundBtn(ui.muteGame, muted ? 'mute' : 'sound');
  // ── wave pill + fever gauge + miss pips (centre column between the side blocks)
  const cx = W / 2;
  const cyTop = ui.centerY || top;
  const colW = ui.centerW || 90;
  const label = G.boss ? ('BOSS ' + Math.max(0, Math.ceil(G.boss.t)) + '초') : ('WAVE ' + Math.max(1, G.wave));
  const pill = getPillSprite(label, !!G.boss);
  const ph = 26;
  const psc = pill.pw > colW ? colW / pill.pw : 1;
  ctx.save();
  ctx.translate(cx, cyTop - 1 + ph / 2); ctx.scale(psc, psc);
  ctx.drawImage(pill.c, -pill.pw / 2 - 1, -ph / 2 - 1);
  ctx.restore();
  // fever gauge
  const gw = SPR.gauge ? SPR.gauge.w : colW;
  const gh = SPR.gauge ? SPR.gauge.h : 9;
  const bx = cx - gw / 2, by = cyTop - 1 + ph + 6;
  fillRR(ctx, bx - 1, by - 1, gw + 2, gh + 2, 6, 'rgba(26,38,58,0.3)');
  fillRR(ctx, bx, by, gw, gh, 5, 'rgba(255,255,255,0.55)');
  const isFever = G.feverT > 0;
  let frac;
  if(isFever) frac = clamp(G.feverT / FEVER_DUR, 0, 1);
  else frac = clamp(G.feverGauge / FEVER_MAX, 0, 1);
  if(frac > 0.01 && SPR.gauge){
    const strip = isFever ? SPR.gauge.fever : SPR.gauge.normal;
    const fw = gw * frac;
    ctx.drawImage(strip, 0, 0, fw, gh, bx, by, fw, gh);
  }
  if(isFever){
    blitText('FEVER ' + Math.max(0, Math.ceil(G.feverT)) + '초', cx, by + gh + 11, { size: 12.5, weight: 700, font: F_UI, fill: '#fff', stroke: 'rgba(214,42,112,0.9)', strokeW: 4, align: 'center' });
  } else {
    blitText('FEVER', cx, by + gh + 10, { size: 9.5, weight: 700, font: F_UI, fill: 'rgba(255,250,238,0.92)', stroke: 'rgba(28,38,58,0.5)', strokeW: 2.5, align: 'center' });
  }
  // miss warning pips (under the fever label): 3 misses in one wave = -1 life
  {
    const my = by + gh + 27;
    blitText('놓침', cx - 20, my, { size: 10.5, weight: 700, font: F_UI, fill: '#ffe1e1', stroke: 'rgba(28,38,58,0.55)', strokeW: 2.5, align: 'right' });
    const mc = G.missCount || 0;
    for(let i=0;i<MISS_LIMIT;i++){
      ctx.beginPath(); ctx.arc(cx - 6 + i * 11, my, 3.4, 0, TAU);
      ctx.fillStyle = i < mc ? '#ff4d5e' : 'rgba(255,255,255,0.32)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,38,58,0.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // FEVER SLASH charge pips (발도) — only while FEVER is on
    if(isFever){
      const fy = my + 17;
      blitText('발도', cx - 22, fy, { size: 10.5, weight: 700, font: F_UI, fill: '#fff6c2', stroke: 'rgba(110,34,40,0.62)', strokeW: 2.5, align: 'right' });
      const fc = G.feverSlashCharge || 0;
      for(let i=0;i<FSLASH_NEED;i++){
        ctx.save(); ctx.translate(cx - 6 + i * 11, fy); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = i < fc ? '#ffe27a' : 'rgba(255,255,255,0.30)';
        ctx.fillRect(-3, -3, 6, 6);
        ctx.strokeStyle = 'rgba(80,30,30,0.5)'; ctx.lineWidth = 1.2; ctx.strokeRect(-3, -3, 6, 6);
        ctx.restore();
      }
    }
  }
  // ── active buff chips (bottom center, scaled to fit narrow screens)
  const buffs = [];
  if(G.shieldT > 0) buffs.push({ t: '실드 ' + Math.ceil(G.shieldT) + '초', c: '#2f9cf0' });
  if(G.doubleT > 0) buffs.push({ t: '2× ' + Math.ceil(G.doubleT) + '초', c: '#ff4d94' });
  if(G.slowT > 0) buffs.push({ t: '슬로우 ' + Math.ceil(G.slowT) + '초', c: '#7c5cff' });
  if(G.counterT > 0) buffs.push({ t: '역공 ×' + fmtMul(G.counterMul || 1) + ' ' + Math.ceil(G.counterT) + '초', c: '#e8533d' });
  if(G.parryChain >= 2 && G.parryChainT > 0) buffs.push({ t: '연쇄 패링 ×' + G.parryChain, c: '#2f6fd0' });
  if(buffs.length){
    const gap = 6;
    const sps = buffs.map(b => getChipSprite(b.c, b.t));
    let total = gap * (sps.length - 1);
    for(let i=0;i<sps.length;i++) total += sps[i].adv;
    let bsc = total > W - 24 ? (W - 24) / total : 1;
    ctx.save();
    ctx.translate(cx, H - safeB - 22); ctx.scale(bsc, bsc);
    let x = -total / 2;
    for(let i=0;i<sps.length;i++){
      ctx.drawImage(sps[i].c, x - 1, -12 - 2);
      x += sps[i].adv + gap;
    }
    ctx.restore();
  }
}
function drawWorld(){
  if(!G) return;
  for(let i=0;i<halves.length;i++) drawHalf(halves[i]);
  if(G.boss) drawBoss(G.boss);
  for(let i=0;i<G.targets.length;i++){ const t = G.targets[i]; if(!t.dead) drawTarget(t); }
  drawDrops();
  drawRings();
  drawSlashes();
  drawSparks();
  drawPopups();
  drawNovaFx();
  drawFeverSlashFx();
  drawTrails();
}

/* ───────────────────────────── drawing: title ───────────────────────────── */
function titleLayout(){
  const land = W > H;
  const compact = land && H < 620;       // short landscape (phones): tight vertical rhythm
  const cx = W / 2;
  const cDy = compact ? Math.max(0, (H - 390) * 0.5) : 0;
  const logoSize = compact ? clamp(H * 0.155, 34, 62) : (land ? clamp(H * 0.235, 44, 92) : clamp(W * 0.21, 56, 128));
  const ly = (compact ? 14 + logoSize * 0.66 : (land ? H * 0.265 : H * 0.262)) + cDy;
  const subY = ly + logoSize * 0.6 + (compact ? 4 : (land ? 8 : 16));
  const bestY = subY + (compact ? 32 : (land ? 40 : 62));
  // theme selector row — 3 procedural dojo themes (>=44px tall touch targets)
  const thH = compact ? 44 : 46, thGap = 6;
  const thTotal = compact ? Math.min(W * 0.8, 432) : (land ? 432 : Math.min(W - 24, 366));
  const thW = (thTotal - thGap * 2) / 3;
  const thY = (compact ? bestY + 42 : (land ? bestY + 64 : bestY + 58)) - thH / 2;
  const themes = [];
  for(let i=0;i<3;i++) themes.push({ x: cx - thTotal / 2 + i * (thW + thGap), y: thY, w: thW, h: thH });
  // medal progress panel
  const medH = compact ? 46 : (land ? 56 : 74);
  const medW = compact ? Math.min(W * 0.8, 432) : (land ? 432 : Math.min(W - 24, 358));
  const medY = thY + thH + (compact ? 10 : 14);
  const medals = { x: cx - medW / 2, y: medY, w: medW, h: medH };
  // start button
  const btnW = clamp(W * (compact ? 0.34 : (land ? 0.44 : 0.64)), 190, 330);
  const btnH = compact ? 52 : (land ? clamp(H * 0.15, 46, 58) : 64);
  const btnCY = compact ? medY + medH + 10 + btnH / 2 : (land ? H * 0.75 : medY + medH + 16 + btnH / 2);
  const start = { x: cx - btnW / 2, y: btnCY - btnH / 2, w: btnW, h: btnH, cx, cy: btnCY, r: btnH / 2 };
  // how-to card
  const howW = Math.min(W * 0.9, 480);
  const howH = compact ? 28 : (land ? 30 : 76);
  const howY = compact ? btnCY + btnH / 2 + 8 + howH / 2 : (land ? H - safeB - 22 : btnCY + btnH / 2 + 12 + howH / 2);
  const how = (compact && H < 350) ? { x: cx - howW / 2, y: howY, w: howW, h: 0 } : { x: cx - howW / 2, y: howY - howH / 2, w: howW, h: howH };
  return { land, compact, cx, logoSize, ly, subY, bestY, start, how, howY, themes, medals };
}
// medal badge art shared by the lobby panel and the result card
function drawMedalBadge(x, y, d, m, on, fresh){
  const r = d / 2;
  ctx.save();
  const two = m.mark.length > 1;
  if(on){
    const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
    g.addColorStop(0, '#ffe27a'); g.addColorStop(0.55, m.col); g.addColorStop(1, '#b06a12');
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, d * 0.085); ctx.stroke();
    if(fresh){ ctx.beginPath(); ctx.arc(x, y, r + d * 0.13, 0, TAU); ctx.strokeStyle = 'rgba(255,190,60,0.95)'; ctx.lineWidth = Math.max(1.5, d * 0.06); ctx.stroke(); }
    ctx.font = (two ? '700 ' : '400 ') + Math.round(d * (two ? 0.42 : 0.50)) + 'px ' + (two ? F_UI : F_TITLE);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(90,40,10,0.45)'; ctx.lineWidth = Math.max(1.5, d * 0.08); ctx.strokeText(m.mark, x, y + 1);
    ctx.fillStyle = '#ffffff'; ctx.fillText(m.mark, x, y + 1);
  } else {
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = 'rgba(196,186,170,0.40)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1.5, d * 0.07); ctx.stroke();
    ctx.font = (two ? '700 ' : '400 ') + Math.round(d * (two ? 0.38 : 0.46)) + 'px ' + (two ? F_UI : F_TITLE);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(120,110,98,0.72)'; ctx.fillText(m.mark, x, y + 1);
  }
  ctx.restore();
}
// title hero art (glow / ribbon / logo / pills / theme row / medal panel / how-to) — baked into one canvas
function paintTitleArt(L){
  const land = L.land;
  // soft light behind the logo for readability
  const rg = ctx.createRadialGradient(L.cx, L.ly, 10, L.cx, L.ly, Math.max(W, H) * 0.42);
  rg.addColorStop(0, 'rgba(255,250,238,0.62)'); rg.addColorStop(0.55, 'rgba(255,246,230,0.26)'); rg.addColorStop(1, 'rgba(255,246,230,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  // neon slash ribbon behind the logo
  const lx = L.cx, ly = L.ly, ls = L.logoSize;
  const x1 = lx - Math.min(W * 0.46, ls * 2.9), x2 = lx + Math.min(W * 0.46, ls * 2.9);
  const y1 = ly + ls * 0.1, y2 = ly - ls * 0.1;
  ctx.save();
  ctx.lineCap = 'round';
  const sw = ls * 0.24;
  ctx.strokeStyle = 'rgba(70,215,255,0.25)'; ctx.lineWidth = sw * 2.2;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(140,240,255,0.85)'; ctx.lineWidth = sw * 0.78;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = Math.max(2, sw * 0.24);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  star4Path(x2 - ls * 0.02, y2 + ls * 0.01, ls * 0.34, ls * 0.09); ctx.fillStyle = '#ffffff'; ctx.fill();
  star4Path(x1 + ls * 0.2, y1 - ls * 0.02, ls * 0.16, ls * 0.045); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
  ctx.restore();
  // logo
  const grad = ctx.createLinearGradient(0, ly - ls * 0.5, 0, ly + ls * 0.52);
  grad.addColorStop(0, '#ffb938'); grad.addColorStop(0.5, '#ff6a3d'); grad.addColorStop(1, '#ff3d72');
  drawText('블레이드', L.cx, ly, { size: ls, font: F_TITLE, fill: grad, stroke: '#ffffff', strokeW: ls * 0.17, shadow: 'rgba(70,32,10,0.35)', shy: ls * 0.075 });
  // subtitle pill
  const subTxt = '네온 도장 슬래시 아케이드';
  const subSize = land ? clamp(U * 0.038, 13, 17) : clamp(U * 0.044, 15, 19);
  ctx.save(); ctx.font = '400 ' + subSize + 'px ' + F_UI;
  const stw = ctx.measureText(subTxt).width; ctx.restore();
  const spw = stw + subSize * 2.0, sph = subSize * 1.85;
  fillRR(ctx, L.cx - spw / 2, L.subY - sph / 2, spw, sph, sph / 2, 'rgba(255,252,244,0.86)', 'rgba(255,255,255,0.95)', 1.5);
  drawText(subTxt, L.cx, L.subY + 1, { size: subSize, weight: 700, font: F_UI, fill: '#167a8c' });
  // best score pill
  const bTxt = '최고 점수';
  const bNum = fmt(best);
  const bSize = land ? clamp(U * 0.042, 14, 20) : clamp(U * 0.055, 18, 24);
  ctx.save(); ctx.font = '400 ' + bSize + 'px ' + F_TITLE;
  const nw = ctx.measureText(bNum).width;
  ctx.font = '700 ' + (bSize * 0.62) + 'px ' + F_UI;
  const lw = ctx.measureText(bTxt).width; ctx.restore();
  const bpw = Math.max(150, lw + nw + bSize * 2.6), bph = bSize * 1.9;
  fillRR(ctx, L.cx - bpw / 2, L.bestY - bph / 2, bpw, bph, bph / 2, 'rgba(255,253,247,0.9)', 'rgba(255,255,255,0.98)', 1.5);
  drawText(bTxt, L.cx - bpw / 2 + bSize * 0.9, L.bestY + 1, { size: bSize * 0.62, weight: 700, font: F_UI, align: 'left', fill: '#7d6a4a' });
  drawText(bNum, L.cx + bpw / 2 - bSize * 0.9, L.bestY + 1, { size: bSize, font: F_TITLE, align: 'right', fill: '#e0561f' });

  // ── theme selector (3 procedural dojo themes)
  {
    const thFs = land ? 15 : clamp(L.themes[0].w * 0.115, 11, 14.5);
    for(let i=0;i<3;i++){
      const r = L.themes[i], td = THEMES[i], sel = i === themeIdx;
      if(sel){
        const tg = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
        tg.addColorStop(0, td.accent); tg.addColorStop(1, td.accent2);
        fillRR(ctx, r.x, r.y + 3, r.w, r.h, 15, 'rgba(40,20,30,0.22)');
        fillRR(ctx, r.x, r.y, r.w, r.h, 15, tg, '#ffffff', 2.5);
      } else {
        fillRR(ctx, r.x, r.y, r.w, r.h, 15, 'rgba(255,253,247,0.80)', 'rgba(255,255,255,0.95)', 1.5);
      }
      const swR = 7.5;
      const twF = measureOff(td.short, '700 ' + thFs + 'px ' + F_UI);
      const grpW = swR * 2 + 6 + twF;
      const gx = r.x + (r.w - grpW) / 2;
      const gcy = r.y + r.h / 2;
      const sg = ctx.createLinearGradient(gx, gcy - swR, gx + swR * 2, gcy + swR);
      sg.addColorStop(0, td.swatch[0]); sg.addColorStop(1, td.swatch[1]);
      ctx.beginPath(); ctx.arc(gx + swR, gcy, swR, 0, TAU); ctx.fillStyle = sg; ctx.fill();
      ctx.strokeStyle = sel ? '#ffffff' : 'rgba(120,90,60,0.42)'; ctx.lineWidth = sel ? 2 : 1.2; ctx.stroke();
      drawText(td.short, gx + swR * 2 + 6, gcy + 1, { size: thFs, weight: 700, font: F_UI, align: 'left', fill: sel ? '#ffffff' : '#43536b' });
    }
  }
  // ── medal progress panel
  {
    const mp = L.medals;
    const mc = medalCount();
    fillRR(ctx, mp.x, mp.y + 2, mp.w, mp.h, 18, 'rgba(30,20,40,0.12)');
    fillRR(ctx, mp.x, mp.y, mp.w, mp.h, 18, 'rgba(255,253,247,0.86)', 'rgba(255,255,255,0.95)', 1.5);
    const leftX = mp.x + 16, rightX = mp.x + mp.w - 16;
    const nm = nextMedal();
    if(land){
      const mcy = mp.y + mp.h / 2;
      drawText('도전 메달', leftX, mcy - 9, { size: 12.5, weight: 700, font: F_UI, align: 'left', fill: '#8b7b64' });
      drawText(mc + ' / 6', leftX, mcy + 11, { size: 19, font: F_TITLE, align: 'left', fill: '#e0561f' });
      const md = 30, gapM = 10;
      let mx = mp.x + mp.w / 2 - (6 * md + 5 * gapM) / 2 + md / 2;
      for(let i=0;i<6;i++){ drawMedalBadge(mx, mcy, md, MEDALS[i], meta.medals[MEDALS[i].id], false); mx += md + gapM; }
      drawText(nm ? ('다음 메달 · ' + nm.name) : '모든 메달 획득!', rightX, mcy - 8, { size: 12.5, weight: 700, font: F_UI, align: 'right', fill: '#3c4f68' });
      drawText('최대 콤보 ' + meta.maxCombo, rightX, mcy + 11, { size: 12.5, weight: 700, font: F_UI, align: 'right', fill: '#7d6a4a' });
    } else {
      drawText('도전 메달 ' + mc + '/6', leftX, mp.y + 20, { size: 13, weight: 700, font: F_UI, align: 'left', fill: '#5b4f3f' });
      drawText('최대 콤보 ' + meta.maxCombo, mp.x + mp.w * 0.57, mp.y + 20, { size: 12, weight: 700, font: F_UI, align: 'center', fill: '#7d6a4a' });
      drawText(nm ? ('다음 · ' + nm.name) : '모든 메달 획득!', rightX, mp.y + 20, { size: 12, weight: 700, font: F_UI, align: 'right', fill: '#2f7a94' });
      const md = 32, gapM = 12;
      const rowW = 6 * md + 5 * gapM;
      let mx = mp.x + (mp.w - rowW) / 2 + md / 2;
      const mcy = mp.y + 51;
      for(let i=0;i<6;i++){ drawMedalBadge(mx, mcy, md, MEDALS[i], meta.medals[MEDALS[i].id], false); mx += md + gapM; }
    }
  }
  // how-to card (hidden on very short landscape screens)
  const ho = L.how;
  if(ho.h <= 0) return;
  fillRR(ctx, ho.x, ho.y, ho.w, ho.h, ho.h > 40 ? 20 : 15, 'rgba(255,253,247,0.82)', 'rgba(255,255,255,0.95)', 1.5);
  if(land){
    const ty = L.howY + 1;
    const txt = '손가락으로 그어 베기 · 3콤보 도전 · 폭탄은 피하기 · 놓치면 목숨 -1!';
    drawText(txt, L.cx, ty, { size: clamp(U * 0.037, 12.5, 15), weight: 700, font: F_UI, fill: '#3c4f68' });
  } else {
    const ty1 = L.howY - 17, ty2 = L.howY + 17;
    // line 1: cyan slash icon + text
    const s1 = '손가락으로 그어 베기 · 3콤보 이상 도전!';
    const s2 = '폭탄은 치면 안 돼요 · 놓치면 목숨 -1';
    const fs = clamp(U * 0.043, 14, 18);
    ctx.save(); ctx.font = '700 ' + fs + 'px ' + F_UI;
    const w1 = ctx.measureText(s1).width, w2 = ctx.measureText(s2).width; ctx.restore();
    const ic = fs * 0.75;
    // slash icon
    let x0 = L.cx - (w1 + ic * 2) / 2;
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(70,215,255,0.45)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x0, ty1 + 3); ctx.lineTo(x0 + ic * 1.6, ty1 - 4); ctx.stroke();
    ctx.strokeStyle = '#22b9de'; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.moveTo(x0, ty1 + 3); ctx.lineTo(x0 + ic * 1.6, ty1 - 4); ctx.stroke();
    ctx.restore();
    drawText(s1, x0 + ic * 1.9, ty1 + 1, { size: fs, weight: 700, font: F_UI, align: 'left', fill: '#2c425e' });
    // bomb icon
    x0 = L.cx - (w2 + ic * 2) / 2;
    ctx.beginPath(); ctx.arc(x0 + ic * 0.85, ty2 + 1, ic * 0.82, 0, TAU); ctx.fillStyle = '#232833'; ctx.fill();
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0 + ic * 1.2, ty2 - ic * 0.55); ctx.quadraticCurveTo(x0 + ic * 1.5, ty2 - ic * 1.0, x0 + ic * 1.75, ty2 - ic * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.arc(x0 + ic * 1.78, ty2 - ic * 0.72, ic * 0.24, 0, TAU); ctx.fillStyle = '#ffb320'; ctx.fill();
    drawText(s2, x0 + ic * 1.9, ty2 + 2, { size: fs, weight: 700, font: F_UI, align: 'left', fill: '#2c425e' });
  }
}
function drawTitleUI(){
  if(!titleHeroCanvas || titleSig !== curTitleSig()) bakeTitle();
  ctx.drawImage(titleHeroCanvas, 0, 0);
  const L = titleLayout();
  const st = L.start;
  if(titleStartSpr){
    const pulse = 1 + 0.022 * Math.sin(timeNow * 3.4);
    ctx.save();
    ctx.translate(st.cx, st.cy); ctx.scale(pulse, pulse);
    ctx.drawImage(titleStartSpr.c, -titleStartSpr.halfW, -titleStartSpr.halfH);
    ctx.restore();
  }
  drawRoundBtn(ui.fullTitle, 'full');
  drawRoundBtn(ui.muteTitle, muted ? 'mute' : 'sound');
}

/* ───────────────────────────── drawing: overlays ───────────────────────────── */
function overLayout(){
  const land = W > H;
  const compact = land && H < 500;       // short landscape (phones): two-column result card
  if(compact){
    const cw = Math.min(W - 24, 640), ch = Math.min(H - 16, 308);
    const x = W / 2 - cw / 2, y = (H - ch) / 2;
    const pad = 16, gap = 8, bh = 48;
    const by = y + ch - 12 - bh;
    const inner = cw - pad * 2;
    const span = inner - gap * 2;
    const bwR = Math.round(span * 0.40), bwT = Math.round(span * 0.36), bwB = span - bwR - bwT;
    const retry = { x: x + pad, y: by, w: bwR, h: bh };
    const theme = { x: retry.x + bwR + gap, y: by, w: bwT, h: bh };
    const title = { x: theme.x + bwT + gap, y: by, w: bwB, h: bh };
    return { cw, ch, x, y, pad, retry, theme, title, land, by, compact: true };
  }
  const cw = land ? Math.min(W * 0.56, 540) : Math.min(W * 0.9, 366);
  const ch = land ? Math.min(H * 0.86, 424) : 468;
  const x = W / 2 - cw / 2, y = H / 2 - ch / 2;
  const pad = 20, gap = 8, bh = 52;
  const by = y + ch - pad - bh;
  const inner = cw - pad * 2;
  const span = inner - gap * 2;
  const bwR = Math.round(span * 0.40), bwT = Math.round(span * 0.36), bwB = span - bwR - bwT;
  const retry = { x: x + pad, y: by, w: bwR, h: bh };
  const theme = { x: retry.x + bwR + gap, y: by, w: bwT, h: bh };
  const title = { x: theme.x + bwT + gap, y: by, w: bwB, h: bh };
  return { cw, ch, x, y, pad, retry, theme, title, land, by, compact: false };
}
function pauseLayout(){
  const land = W > H;
  const cw = Math.min(W * 0.82, 320);
  const ch = land ? 200 : 238;
  const x = W / 2 - cw / 2, y = H / 2 - ch / 2;
  const bw = cw - 64, bh = 46;
  const resume = { x: x + 32, y: y + ch * 0.5 - bh / 2, w: bw, h: bh };
  const title = { x: x + 32, y: y + ch * 0.5 + 60 - bh / 2, w: bw, h: bh };
  return { cw, ch, x, y, resume, title };
}
// game-over result card art — baked once into a full-screen overlay canvas when the run ends
function paintOverArt(){
  if(!G) return;
  const L = overLayout();
  const cx = W / 2;
  ctx.fillStyle = 'rgba(20,14,40,0.55)'; ctx.fillRect(0, 0, W, H);
  fillRR(ctx, L.x, L.y + 6, L.cw, L.ch, 26, 'rgba(20,12,30,0.35)');
  fillRR(ctx, L.x, L.y, L.cw, L.ch, 26, '#fffaf2', '#ffffff', 3);
  // accent strip along the card top
  ctx.save();
  rr(ctx, L.x, L.y, L.cw, L.ch, 26); ctx.clip();
  const topG = ctx.createLinearGradient(L.x, L.y, L.x + L.cw, L.y);
  topG.addColorStop(0, '#ff9a45'); topG.addColorStop(0.5, '#ff5d55'); topG.addColorStop(1, '#ff3d72');
  ctx.fillStyle = topG; ctx.fillRect(L.x, L.y, L.cw, 7);
  ctx.restore();
  if(L.compact){ paintOverBodyCompact(L); return; }
  // header
  const ts = clamp(L.cw * 0.112, 26, 38);
  const titleY = L.y + 16 + ts * 0.52;
  const tg = ctx.createLinearGradient(0, titleY - ts * 0.5, 0, titleY + ts * 0.5);
  tg.addColorStop(0, '#ff6a4d'); tg.addColorStop(1, '#ff3d6e');
  drawText('게임 오버', cx, titleY, { size: ts, font: F_TITLE, fill: tg });
  if(L.land){
    drawText('테마 · ' + THEMES[themeIdx].name, L.x + L.cw - L.pad, L.y + 26, { size: 12, weight: 700, font: F_UI, align: 'right', fill: '#9a8c7a' });
  }
  // final score
  const labelY = titleY + ts * 0.62 + 18;
  drawText('최종 점수', cx, labelY, { size: 12.5, weight: 700, font: F_UI, fill: '#8b7b64' });
  const ss = clamp(L.cw * 0.175, 40, 58);
  const scoreY = labelY + 8 + ss * 0.52;
  drawText(fmt(G.score), cx, scoreY, { size: ss, font: F_TITLE, fill: '#1b3557', stroke: 'rgba(255,255,255,0.9)', strokeW: 4 });
  // best record line + NEW badge
  const bestY = scoreY + ss * 0.52 + 17;
  const bTxt = '최고 기록 ' + fmt(best);
  const bFs = 13.5;
  const bw = measureOff(bTxt, '700 ' + bFs + 'px ' + F_UI);
  const totalW = bw + (newBest ? 52 : 0);
  const bx0 = cx - totalW / 2;
  drawText(bTxt, bx0, bestY, { size: bFs, weight: 700, font: F_UI, align: 'left', fill: newBest ? '#c0470f' : '#7d6a4a' });
  if(newBest){
    const nx = bx0 + bw + 8, nh = 20, nw = 44;
    fillRR(ctx, nx, bestY - nh / 2, nw, nh, nh / 2, '#ffd24d', '#ffffff', 1.5);
    drawText('NEW', nx + nw / 2, bestY + 1, { size: 12.5, font: F_TITLE, fill: '#8a3b00' });
  }
  // 3 stat columns: 최대 콤보 · 크리티컬 · 패링
  const sy = bestY + 31;
  const cols = [['최대 콤보', String(G.maxCombo)], ['크리티컬', String(G.crits || 0)], ['패링', String(G.parries || 0)]];
  const colW = (L.cw - L.pad * 2) / 3;
  for(let i=0;i<3;i++){
    const cxx = L.x + L.pad + colW * i + colW / 2;
    drawText(cols[i][1], cxx, sy, { size: 21, font: F_TITLE, fill: '#2a4a6e' });
    drawText(cols[i][0], cxx, sy + 23, { size: 11.5, weight: 700, font: F_UI, fill: '#94867a' });
    if(i < 2){ ctx.strokeStyle = 'rgba(180,160,130,0.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L.x + L.pad + colW * (i + 1), sy - 12); ctx.lineTo(L.x + L.pad + colW * (i + 1), sy + 28); ctx.stroke(); }
  }
  // divider
  const dy = sy + 44;
  ctx.strokeStyle = 'rgba(180,160,130,0.32)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(L.x + L.pad, dy); ctx.lineTo(L.x + L.cw - L.pad, dy); ctx.stroke();
  // medals
  const mh = dy + 21;
  drawText('획득 메달', L.x + L.pad, mh, { size: 13, weight: 700, font: F_UI, align: 'left', fill: '#5b4f3f' });
  drawText(medalCount() + ' / 6', L.x + L.cw - L.pad, mh, { size: 13, font: F_TITLE, align: 'right', fill: '#e0561f' });
  const md = 32, gapM = Math.min(24, (L.cw - L.pad * 2 - 6 * md) / 5);
  const rowW = 6 * md + 5 * gapM;
  let mx = cx - rowW / 2 + md / 2;
  const my = mh + 12 + md / 2;
  const got = G.medals || [];
  for(let i=0;i<6;i++){
    const md2 = MEDALS[i];
    const fresh = got.indexOf(md2.id) >= 0;
    drawMedalBadge(mx, my, md, md2, fresh || meta.medals[md2.id], fresh);
    drawText(md2.short, mx, my + md / 2 + 11, { size: 10, weight: 700, font: F_UI, fill: fresh ? '#c0470f' : '#a39888' });
    mx += md + gapM;
  }
  // medal note
  let note;
  if(got.length){
    const names = [];
    for(let i=0;i<got.length;i++){ const mm = MEDALS.find(z => z.id === got[i]); if(mm) names.push(mm.name); }
    note = '새 메달: ' + names.join(' · ');
  } else {
    const nm = nextMedal();
    note = nm ? ('다음 목표: ' + nm.name + ' (' + nm.desc + ')') : '모든 메달을 모았어요!';
  }
  const noteY = my + md / 2 + 29;
  drawText(note, cx, noteY, { size: clamp(L.cw * 0.034, 11, 13), weight: 700, font: F_UI, fill: got.length ? '#c0470f' : '#7d8a9a' });
  if(!L.land){
    drawText('테마 · ' + THEMES[themeIdx].name, cx, L.by - 14, { size: 11.5, weight: 700, font: F_UI, fill: '#9a8c7a' });
  }
  // buttons: 다시 베기 · 테마 변경 · 타이틀 (all 52px tall)
  paintOverButtons(L, 18, 15.5, 14);
}
// compact two-column result body for short landscape screens (phones rotated sideways)
function paintOverBodyCompact(L){
  const cx = W / 2;
  const leftW = L.cw * 0.42;
  const cxL = L.x + 18 + leftW / 2 - 8;
  const rx0 = L.x + 18 + leftW + 6, rx1 = L.x + L.cw - 18;
  const rcw = rx1 - rx0, rcx = (rx0 + rx1) / 2;
  // header
  const ts = clamp(L.cw * 0.082, 24, 34);
  const titleY = L.y + 18 + ts * 0.52;
  const tg = ctx.createLinearGradient(0, titleY - ts * 0.5, 0, titleY + ts * 0.5);
  tg.addColorStop(0, '#ff6a4d'); tg.addColorStop(1, '#ff3d6e');
  drawText('게임 오버', cx, titleY, { size: ts, font: F_TITLE, fill: tg });
  drawText('테마 · ' + THEMES[themeIdx].name, L.x + L.cw - L.pad, L.y + 20, { size: 11, weight: 700, font: F_UI, align: 'right', fill: '#9a8c7a' });
  // left column: final score + best record (NEW badge)
  const labelY = titleY + ts * 0.5 + 16;
  drawText('최종 점수', cxL, labelY, { size: 11.5, weight: 700, font: F_UI, fill: '#8b7b64' });
  const ss = clamp(L.cw * 0.085, 34, 48);
  const scoreY = labelY + 6 + ss * 0.52;
  drawText(fmt(G.score), cxL, scoreY, { size: ss, font: F_TITLE, fill: '#1b3557', stroke: 'rgba(255,255,255,0.9)', strokeW: 4 });
  const bestY = scoreY + ss * 0.52 + 13;
  const bTxt = '최고 기록 ' + fmt(best);
  const bFs = 12.5;
  const bw = measureOff(bTxt, '700 ' + bFs + 'px ' + F_UI);
  const totalW = bw + (newBest ? 46 : 0);
  const bx0 = cxL - totalW / 2;
  drawText(bTxt, bx0, bestY, { size: bFs, weight: 700, font: F_UI, align: 'left', fill: newBest ? '#c0470f' : '#7d6a4a' });
  if(newBest){
    const nx = bx0 + bw + 6, nh = 18, nw = 40;
    fillRR(ctx, nx, bestY - nh / 2, nw, nh, nh / 2, '#ffd24d', '#ffffff', 1.4);
    drawText('NEW', nx + nw / 2, bestY + 1, { size: 11.5, font: F_TITLE, fill: '#8a3b00' });
  }
  // vertical divider
  ctx.strokeStyle = 'rgba(180,160,130,0.3)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(L.x + 18 + leftW, titleY + ts * 0.4); ctx.lineTo(L.x + 18 + leftW, L.by - 12); ctx.stroke();
  // right column: stats + medals
  const sy = titleY + ts * 0.5 + 26;
  const cols = [['최대 콤보', String(G.maxCombo)], ['크리티컬', String(G.crits || 0)], ['패링', String(G.parries || 0)]];
  const colW = rcw / 3;
  for(let i=0;i<3;i++){
    const cxx = rx0 + colW * i + colW / 2;
    drawText(cols[i][1], cxx, sy, { size: 19, font: F_TITLE, fill: '#2a4a6e' });
    drawText(cols[i][0], cxx, sy + 21, { size: 11, weight: 700, font: F_UI, fill: '#94867a' });
    if(i < 2){ ctx.strokeStyle = 'rgba(180,160,130,0.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(rx0 + colW * (i + 1), sy - 10); ctx.lineTo(rx0 + colW * (i + 1), sy + 25); ctx.stroke(); }
  }
  const dy = sy + 36;
  ctx.strokeStyle = 'rgba(180,160,130,0.32)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(rx0, dy); ctx.lineTo(rx1, dy); ctx.stroke();
  const mh = dy + 17;
  drawText('획득 메달', rx0, mh, { size: 12, weight: 700, font: F_UI, align: 'left', fill: '#5b4f3f' });
  drawText(medalCount() + ' / 6', rx1, mh, { size: 12.5, font: F_TITLE, align: 'right', fill: '#e0561f' });
  const md = 27, gapM = Math.min(20, (rcw - 6 * md) / 5);
  const rowW = 6 * md + 5 * gapM;
  let mx = rcx - rowW / 2 + md / 2;
  const my = mh + 9 + md / 2;
  const got = G.medals || [];
  for(let i=0;i<6;i++){
    const md2 = MEDALS[i];
    const fresh = got.indexOf(md2.id) >= 0;
    drawMedalBadge(mx, my, md, md2, fresh || meta.medals[md2.id], fresh);
    drawText(md2.short, mx, my + md / 2 + 9.5, { size: 9, weight: 700, font: F_UI, fill: fresh ? '#c0470f' : '#a39888' });
    mx += md + gapM;
  }
  let note;
  if(got.length){
    const names = [];
    for(let i=0;i<got.length;i++){ const mm = MEDALS.find(z => z.id === got[i]); if(mm) names.push(mm.name); }
    note = '새 메달: ' + names.join(' · ');
  } else {
    const nm = nextMedal();
    note = nm ? ('다음 목표: ' + nm.name + ' (' + nm.desc + ')') : '모든 메달을 모았어요!';
  }
  const noteFs0 = 11.5;
  const nw0 = measureOff(note, '700 ' + noteFs0 + 'px ' + F_UI);
  const noteFs = nw0 > rcw ? Math.max(8.5, noteFs0 * rcw / nw0) : noteFs0;
  drawText(note, rcx, my + md / 2 + 24, { size: noteFs, weight: 700, font: F_UI, fill: got.length ? '#c0470f' : '#7d8a9a' });
  // buttons: 다시 베기 · 테마 변경 · 타이틀
  paintOverButtons(L, 15.5, 14, 13.5);
}
function paintOverButtons(L, fsRetry, fsTheme, fsTitle){
  const r = L.retry, thb = L.theme, tb = L.title;
  const mkBtn = (btn, c1, c2, label, fs, txtCol, light) => {
    if(light){ fillRR(ctx, btn.x, btn.y, btn.w, btn.h, 15, c1, c2, 1.5); }
    else {
      fillRR(ctx, btn.x, btn.y + 3, btn.w, btn.h, 15, 'rgba(120,30,40,0.22)');
      const bg = ctx.createLinearGradient(0, btn.y, 0, btn.y + btn.h);
      bg.addColorStop(0, c1); bg.addColorStop(1, c2);
      fillRR(ctx, btn.x, btn.y, btn.w, btn.h, 15, bg, '#ffffff', 2.5);
    }
    drawText(label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1, { size: fs, font: F_TITLE, fill: txtCol });
  };
  mkBtn(r, '#ff9a45', '#ff4d6d', '다시 베기', fsRetry, '#ffffff', false);
  mkBtn(thb, '#39c7ef', '#2f8cf0', '테마 변경', fsTheme, '#ffffff', false);
  mkBtn(tb, '#eef4fb', '#d7e5f5', '타이틀', fsTitle, '#35506f', true);
}
// pause card art — baked once into a full-screen overlay canvas when paused
function paintPauseArt(){
  const L = pauseLayout();
  ctx.fillStyle = 'rgba(20,14,40,0.5)'; ctx.fillRect(0, 0, W, H);
  fillRR(ctx, L.x, L.y + 5, L.cw, L.ch, 24, 'rgba(20,12,30,0.35)');
  fillRR(ctx, L.x, L.y, L.cw, L.ch, 24, '#fffaf2', '#ffffff', 3);
  const cx = W / 2;
  drawText('일시정지', cx, L.y + 44, { size: 30, font: F_TITLE, fill: '#1b3557' });
  const r = L.resume, t = L.title;
  const bg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  bg.addColorStop(0, '#39c7ef'); bg.addColorStop(1, '#2f8cf0');
  fillRR(ctx, r.x, r.y, r.w, r.h, 15, bg, '#ffffff', 2.5);
  drawText('계속하기', r.x + r.w/2, r.y + r.h/2 + 1, { size: 18, font: F_TITLE, fill: '#ffffff' });
  fillRR(ctx, t.x, t.y, t.w, t.h, 15, '#eef4fb', '#d7e5f5', 1.5);
  drawText('타이틀', t.x + t.w/2, t.y + t.h/2 + 1, { size: 17, font: F_TITLE, fill: '#35506f' });
}

/* ───────────────────────────── render ───────────────────────────── */
function render(){
  // camera: trauma shake + directional kick + micro zoom punch (bg pans with the same offset)
  const sx = (shake > 0 ? (Math.random() * 2 - 1) * shake : 0) + kickX;
  const sy = (shake > 0 ? (Math.random() * 2 - 1) * shake : 0) + kickY;
  const rot = (shake > 0 || kickX || kickY) ? ((Math.random() * 2 - 1) * shake * 0.00075 + kickX * 0.0012) : 0;
  const zoom = 1 + zoomPunch * 0.016;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const ox = Math.round((sx - OVERSCAN) * DPR), oy = Math.round((sy - OVERSCAN) * DPR);
  if(bgCanvas) ctx.drawImage(bgCanvas, ox, oy);
  else { ctx.fillStyle = '#fff3df'; ctx.fillRect(0, 0, cv.width, cv.height); }
  if(feverFade > 0.003 && feverCanvas){
    ctx.save(); ctx.globalAlpha = Math.min(1, feverFade);
    ctx.drawImage(feverCanvas, ox, oy);
    ctx.restore();
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.save();
  ctx.translate(W / 2 + sx, H / 2 + sy);
  if(rot) ctx.rotate(rot);
  if(zoom !== 1) ctx.scale(zoom, zoom);
  ctx.translate(-W / 2, -H / 2);
  drawFeverAtmosphere();
  drawThemeLive();
  drawPetals();
  if(state === 'title'){
    drawAttract();
  } else if(G){
    drawWorld();
  }
  ctx.restore();
  // screen-edge vignette flash (gold on crit/fever, red on danger)
  if(edgeFlash > 0.004 && SPR.edgeGold){
    const ec = edgeKind === 'red' ? SPR.edgeRed : SPR.edgeGold;
    ctx.globalAlpha = Math.min(1, edgeFlash);
    ctx.drawImage(ec, 0, 0);
    ctx.globalAlpha = 1;
  }
  // flash
  if(flash > 0.004){
    ctx.fillStyle = 'rgba(255,250,238,' + (Math.min(1, flash) * 0.72) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if(state === 'title'){
    drawTitleUI();
  } else if(G && (state === 'playing' || state === 'paused' || state === 'over')){
    drawHUD();
    drawBanner();
    if(state === 'over'){ if(overlayCanvas && overlayKind === 'over') ctx.drawImage(overlayCanvas, 0, 0); }
    else if(state === 'paused'){ if(overlayCanvas && overlayKind === 'paused') ctx.drawImage(overlayCanvas, 0, 0); }
  }
  drawToast();
}

/* ───────────────────────────── input ───────────────────────────── */
function pt(e){ return { x: e.clientX, y: e.clientY }; }
function inRect(p, r){ return !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
function inCircle(p, c){ if(!c) return false; const dx = p.x - c.x, dy = p.y - c.y; const rr2 = (c.hit || c.r); return dx*dx + dy*dy <= rr2*rr2; }

function onDown(e){
  if(e.cancelable) e.preventDefault();
  if(e.pointerType === 'touch') touchMode = true;
  audioClock = performance.now();
  unlockAudio();
  const p = pt(e);
  if(state === 'title'){
    if(inCircle(p, ui.muteTitle)){ toggleMute(); sfx('ui'); return; }
    if(inCircle(p, ui.fullTitle)){ sfx('ui'); toggleFullscreen(); return; }
    const L = titleLayout();
    for(let i=0;i<L.themes.length;i++){
      if(inRect(p, L.themes[i])){ if(i !== themeIdx) setTheme(i); return; }
    }
    if(inRect(p, L.start)){ sfx('ui'); startGame(); return; }
    return;
  }
  if(state === 'playing'){
    if(!G || G.dying > 0) return;
    if(inCircle(p, ui.muteGame)){ toggleMute(); return; }
    if(inCircle(p, ui.full)){ sfx('ui'); toggleFullscreen(); return; }
    if(inCircle(p, ui.pause)){ sfx('ui'); togglePause(); return; }
    if(swipe) return;
    const now = performance.now() / 1000;
    swipe = { id: e.pointerId, pts: [{ x: p.x, y: p.y, t: now }], lastT: now, lastWhoosh: 0, sliceCount: 0, bossHit: false, started: false, speed: 0, pending: [], bossPending: null };
    try{ cv.setPointerCapture(e.pointerId); }catch(_){}
    return;
  }
  if(state === 'paused'){
    const L = pauseLayout();
    if(inRect(p, L.resume)){ togglePause(); sfx('ui'); return; }
    if(inRect(p, L.title)){ sfx('ui'); goTitle(); return; }
    return;
  }
  if(state === 'over'){
    const L = overLayout();
    if(inRect(p, L.retry)){ sfx('ui'); startGame(); return; }
    if(inRect(p, L.theme)){ setTheme(themeIdx + 1); return; }
    if(inRect(p, L.title)){ sfx('ui'); goTitle(); return; }
    return;
  }
}
function onMove(e){
  if(state !== 'playing' || !swipe || e.pointerId !== swipe.id) return;
  if(!G || G.dying > 0) return;
  if(e.cancelable) e.preventDefault();
  const now = performance.now() / 1000;
  let evs = null;
  try{ if(e.getCoalescedEvents){ evs = e.getCoalescedEvents(); } }catch(_){ evs = null; }
  if(!evs || !evs.length) evs = [e];
  // iPad Pro reports 120Hz coalesced moves — only process the newest few per event
  let k0 = 0;
  if(evs.length > 4) k0 = evs.length - 4;
  for(let k=k0;k<evs.length;k++){
    const ev = evs[k];
    const p = { x: ev.clientX, y: ev.clientY };
    const last = swipe.pts[swipe.pts.length - 1];
    if(!last) continue;
    const dx = p.x - last.x, dy = p.y - last.y;
    const dist = Math.hypot(dx, dy);
    if(dist < 0.8) continue;
    const np = { x: p.x, y: p.y, t: now };
    swipe.pts.push(np);
    if(swipe.pts.length > TRAIL_PTS) swipe.pts.shift();
    if(Math.random() < 0.45) addTrailSpark(p.x, p.y);
    testSlice(last.x, last.y, p.x, p.y, now);
  }
}
function onUp(e){
  if(!swipe || e.pointerId !== swipe.id) return;
  if(swipe.pts.length > 1){
    trails.push({ pts: swipe.pts.slice(), endT: performance.now() / 1000, speed: swipe.speed || 1 });
    if(trails.length > 3) trails.shift();
  }
  swipe = null;
}
function addTrailSpark(x, y){
  if(sparks.length >= SPARK_CAP) return;
  const hot = (G && G.feverT > 0);
  const slow = G && G.slowT > 0;
  const s = fxObj(_poolSparks);
  s.x = x; s.y = y; s.vx = rnd(-90, 90); s.vy = rnd(-90, 90);
  s.life = rnd(0.14, 0.3); s.max = 0.3; s.size = rnd(1.4, 2.8) * (U / 390);
  s.color = hot ? '#ffe27a' : (slow ? '#d6c8ff' : '#b8f4ff'); s.grav = 40;
  sparks.push(s);
}
// perpendicular distance from a point to a segment (centre-cut crit detection)
function segDist(x1, y1, x2, y2, cx, cy){
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((cx - x1) * dx + (cy - y1) * dy) / l2 : 0;
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  return Math.hypot(cx - (x1 + dx * t), cy - (y1 + dy * t));
}
function dodgeBonus(t){
  if(!G || t.nearMiss) return;
  t.nearMiss = true;
  if(G.dodges == null) G.dodges = 0;
  G.dodges++;
  addScore(15 * scoreMult());
  addPopup('아슬!', t.x, t.y - t.r * 1.2, '#bfeaff', 0);
  addRing(t.x, t.y, t.r * 1.0, t.r * 2.0, 0.24, '#9fe8ff', 3);
  sparkBurst(t.x, t.y, lowFx ? 3 : 5, '#bfeaff', 0.7);
}
function testSlice(x1, y1, x2, y2, now){
  if(!swipe || !G || G.dying > 0) return;
  const dx = x2 - x1, dy = y2 - y1;
  const segLen = Math.hypot(dx, dy);
  // cap the sample window so a finger that rested and then flicked still registers on the first move
  const dtms = clamp((now - swipe.lastT) * 1000, 4, 50);
  const speed = segLen / dtms;   // px per ms
  swipe.lastT = now;
  if(speed < 0.06) return;
  swipe.speed = swipe.speed ? lerp(swipe.speed, speed, 0.4) : speed;
  if(!swipe.started){
    swipe.started = true;
    swipe.lastWhoosh = now;
    sfx('whoosh', 0.95);
  } else if(now - swipe.lastWhoosh >= 0.18){
    swipe.lastWhoosh = now;
    sfx('whoosh', 0.5);
  }
  const ang = Math.atan2(dy, dx);
  // a fast swipe reaches a little further
  const reachK = 1 + Math.min(0.08, swipe.speed * 0.014);
  const list = G.targets;
  for(let i=0;i<list.length;i++){
    const t = list[i];
    if(t.dead) continue;
    const hitR = t.r * (t.kind === 'bomb' ? 0.86 : (t.kind === 'item' ? 0.95 : 0.96)) * reachK;
    if(segCircle(x1, y1, x2, y2, t.x, t.y, hitR)){
      if(t.kind === 'bomb') hitBomb(t, ang, x2, y2);
      else if(t.kind === 'item') collectItem(t, ang, x2, y2);
      else {
        // centre cut = CRIT: the blade passes through the middle third of the target
        const crit = segDist(x1, y1, x2, y2, t.x, t.y) <= t.r * 0.36;
        sliceTarget(t, ang, x2, y2, false, crit);
        // a slow, fine-grained swipe touches the rim first — remember the cut so a follow-through through the core upgrades it
        if(!crit && swipe.pending.length < 6) swipe.pending.push({ x: t.x, y: t.y, r: t.r, base: targetBasePts(t.type), pop: t._pop });
      }
    } else if(t.kind === 'bomb' && !t.nearMiss){
      // just-dodge: the blade skims past a bomb without touching it
      if(segCircle(x1, y1, x2, y2, t.x, t.y, hitR * 1.42)) dodgeBonus(t);
    }
  }
  // follow-through: this segment crossing the core of a target cut earlier in the same swipe upgrades it to CRIT
  if(swipe.pending.length){
    for(let i=swipe.pending.length-1;i>=0;i--){
      const p = swipe.pending[i];
      if(segDist(x1, y1, x2, y2, p.x, p.y) <= p.r * 0.36){
        upgradeCrit(p, ang);
        swipe.pending.splice(i, 1);
      }
    }
  }
  if(G.boss && G.boss.entering <= 0){
    const b = G.boss;
    const bx = b.x + (b.kx || 0), by = b.y + (b.ky || 0);
    if(!swipe.bossHit){
      if(segCircle(x1, y1, x2, y2, bx, by, b.r * 0.95)){
        swipe.bossHit = true;
        const crit = segDist(x1, y1, x2, y2, bx, by) <= b.r * 0.36;
        hitBoss(1, x2, y2, crit, ang);
        if(!crit && G.boss) swipe.bossPending = { x: bx, y: by, r: b.r, at: now };
      }
    } else if(swipe.bossPending && G.boss){
      const bp = swipe.bossPending;
      if(now - bp.at < 0.2 && segDist(x1, y1, x2, y2, bp.x, bp.y) <= bp.r * 0.36){
        swipe.bossPending = null;
        hitBoss(1, x2, y2, true, ang, true);
      }
    }
  }
}
function upgradeCrit(p, ang){
  if(!G) return;
  const m = scoreMult();
  addScore(p.base * m);
  addCrit();
  const x = p.x, y = p.y, r = p.r, a = ang || 0;
  const total = '+' + fmt(p.base * 2 * m);
  if(p.pop){
    p.pop.text = 'CRIT ' + total; p.pop.color = '#ffe27a'; p.pop.size = 1; p.pop.crit = true; p.pop.dur = 0.9; p.pop.t = 0; p.pop.vy = -58;
    p.pop.x = clamp(x, 48, W - 48); p.pop.y = clamp(y - r * 0.55, safeT + 86, H - 26);
  } else addPopup('CRIT ' + total, x, y - r * 0.55, '#ffe27a', 1, true);
  const kx = Math.cos(a), ky = Math.sin(a);
  addSlash(x, y, a, r * 1.25, true);
  addRing(x, y, r * 0.4, r * 2.2, 0.34, '#fff0a8', 6);
  sparkBurst(x, y, lowFx ? 8 : 14, '#ffe27a', 1.3);
  hitstop = Math.max(hitstop, 0.055);
  addZoom(0.9);
  addShake(6.5, kx * 5, ky * 5);
  addEdge('gold', 0.3);
  sfx('slice', 1); synthSfx('crit');
}
function onKey(e){
  if(e.key === 'Enter' || e.key === ' '){
    if(state === 'title'){ unlockAudio(); startGame(); e.preventDefault(); }
    else if(state === 'over'){ unlockAudio(); startGame(); e.preventDefault(); }
  } else if(state === 'title' && (e.key === '1' || e.key === '2' || e.key === '3')){
    setTheme(parseInt(e.key, 10) - 1);
  } else if(state === 'over' && (e.key === 't' || e.key === 'T')){
    setTheme(themeIdx + 1);
  } else if(state === 'over' && e.key === 'Escape'){
    goTitle();
  } else if(e.key === 'Escape' || e.key === 'p' || e.key === 'P'){
    if(state === 'playing' || state === 'paused') togglePause();
  } else if(e.key === 'm' || e.key === 'M'){
    unlockAudio(); toggleMute();
  } else if(e.key === 'f' || e.key === 'F'){
    unlockAudio(); toggleFullscreen();
  }
}
function onVisibility(){
  if(document.hidden){
    if(state === 'playing' && G && G.dying <= 0){ state = 'paused'; swipe = null; bakeOverlay('paused'); }
    pauseAudioForHide();
  } else {
    lastNow = performance.now();
    resetDtSmooth();
    if(state === 'playing') resumeAudioFromHide();
  }
}

/* ───────────────────────────── main loop & boot ───────────────────────────── */
// dt smoothing: ProMotion 120Hz and 60Hz Safari both jitter by a few ms frame to frame.
// A 6-frame moving average keeps motion even; pointer points are timestamped directly so input stays immediate.
const DT_SAMPLES = 6;
const dtRing = new Float32Array(DT_SAMPLES);
for(let i=0;i<DT_SAMPLES;i++) dtRing[i] = 1/60;
let dtIdx = 0;
function resetDtSmooth(){ for(let i=0;i<DT_SAMPLES;i++) dtRing[i] = 1/60; dtIdx = 0; }
function smoothDt(raw){
  if(!(raw > 0)) raw = 1/60;
  if(raw > 0.05) raw = 0.05;
  if(raw > 0.04 || raw < 0.004){
    // a stall (tab switch, GC, first frame) restarts the window instead of smearing across 6 frames
    for(let i=0;i<DT_SAMPLES;i++) dtRing[i] = raw;
    dtIdx = 0;
  } else {
    dtRing[dtIdx] = raw; dtIdx = (dtIdx + 1) % DT_SAMPLES;
  }
  let sum = 0; for(let i=0;i<DT_SAMPLES;i++) sum += dtRing[i];
  return sum / DT_SAMPLES;
}
function frame(nowMs){
  rafId = requestAnimationFrame(frame);
  let realDt = (nowMs - lastNow) / 1000;
  if(!(realDt > 0)) realDt = 1/60;
  lastNow = nowMs;
  timeNow = nowMs / 1000;
  audioClock = nowMs;
  if(activeEnds.length) pruneActive();
  // fps sampler (0.5s window) uses the real elapsed time
  _fpsFrames++; _fpsAcc += Math.min(realDt, 0.1);
  if(_fpsAcc >= 0.5){ fps = _fpsFrames / _fpsAcc; _fpsFrames = 0; _fpsAcc = 0; }
  const dt = smoothDt(realDt);
  update(dt);
  bgmTick();
  if(toast){ toast.t += dt; if(toast.t >= toast.dur) toast = null; }
  const _r0 = performance.now();
  render();
  const _rd = performance.now() - _r0;
  if(_rd < 200){
    _renderTotal += _rd; _renderMsN++;
    if(_renderMsN > 600){ _renderTotal *= 0.5; _renderMsN = Math.round(_renderMsN * 0.5); }
    _renderMsAvg = _renderTotal / Math.max(1, _renderMsN);
    if(_rd > _renderPeak) _renderPeak = _rd;
  }
}
function boot(){
  loadMeta();
  syncThemeChrome();
  resize();
  initPetals();
  computeHudUI();
  initAudio();
  attractT = 0.4;
  loadGameFonts(function(){
    bakeAll();   // re-bake sprite text with the real game fonts
    lastNow = performance.now();
    if(!rafId) rafId = requestAnimationFrame(frame);
  });
}

/* wires */
cv.addEventListener('pointerdown', onDown, { passive: false });
window.addEventListener('pointermove', onMove, { passive: false });
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function(){ resizeSoon(); });
if(window.visualViewport){
  try{
    window.visualViewport.addEventListener('resize', resize);
    window.visualViewport.addEventListener('scroll', resize);
  }catch(e){}
}
['fullscreenchange', 'webkitfullscreenchange'].forEach(function(n){
  document.addEventListener(n, resizeSoon);
});
window.addEventListener('keydown', onKey);
document.addEventListener('visibilitychange', onVisibility);
window.addEventListener('blur', function(){ if(swipe) swipe = null; });
['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(function(n){
  document.addEventListener(n, function(e){ e.preventDefault(); }, { passive: false });
});
document.addEventListener('touchmove', function(e){ if(e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', function(e){ e.preventDefault(); });

/* QA / debug hooks (used by automated checks; harmless in play) */
window.__BLADE = {
  get state(){ return state; },
  get score(){ return G ? G.score : 0; },
  get best(){ return best; },
  get lives(){ return G ? G.lives : 0; },
  get wave(){ return G ? G.wave : 0; },
  get wavePhase(){ return G ? G.wavePhase : ''; },
  get combo(){ return G ? G.combo : 0; },
  get maxCombo(){ return G ? G.maxCombo : 0; },
  get missCount(){ return G ? (G.missCount || 0) : 0; },
  get feverT(){ return G ? G.feverT : 0; },
  get feverGauge(){ return G ? G.feverGauge : 0; },
  get feverFade(){ return feverFade; },
  get shieldT(){ return G ? G.shieldT : 0; },
  get doubleT(){ return G ? G.doubleT : 0; },
  get slowT(){ return G ? G.slowT : 0; },
  get banner(){ return banner ? { text: banner.text, sub: banner.sub, t: banner.t, dur: banner.dur } : null; },
  get targets(){ return G ? G.targets.filter(function(t){ return !t.dead; }).map(function(t){ return { type: t.type, kind: t.kind, sub: t.sub, x: t.x, y: t.y, r: t.r, wave: t.wave, still: !!t.still }; }) : []; },
  get boss(){ return G && G.boss ? { variant: G.boss.variant, hp: G.boss.hp, maxHp: G.boss.maxHp, t: G.boss.t, maxT: G.boss.maxT, x: G.boss.x, y: G.boss.y, r: G.boss.r, entering: G.boss.entering, kx: G.boss.kx || 0, ky: G.boss.ky || 0 } : null; },
  get halves(){ return halves.length; },
  get drops(){ return drops.length; },
  get sparks(){ return sparks.length; },
  get slashes(){ return slashes.length; },
  get popups(){ return popups.length; },
  get hitstop(){ return hitstop; },
  get shake(){ return shake; },
  get kick(){ return { x: Math.round(kickX * 100) / 100, y: Math.round(kickY * 100) / 100 }; },
  get zoomPunch(){ return zoomPunch; },
  get edgeFlash(){ return edgeFlash; },
  get crits(){ return G ? (G.crits || 0) : 0; },
  get parries(){ return G ? (G.parries || 0) : 0; },
  get dodges(){ return G ? (G.dodges || 0) : 0; },
  get fps(){ return Math.round(fps * 10) / 10; },
  get renderMs(){ return Math.round(_renderMsAvg * 1000) / 1000; },
  get renderPeak(){ return Math.round(_renderPeak * 1000) / 1000; },
  get spriteCache(){ return TEXT_CACHE.size; },
  get width(){ return W; },
  get height(){ return H; },
  get dpr(){ return DPR; },
  get lowFx(){ return lowFx; },
  get muted(){ return muted; },
  get fullscreen(){ return !!fsElement(); },
  get fsSupported(){ return !!fsRequestFn(document.documentElement); },
  get toast(){ return toast ? { t: Math.round(toast.t * 100) / 100, dur: toast.dur } : null; },
  get fsToastShown(){ return fsToastShown; },
  get audioInfo(){ return { mode: audioMode, state: actx ? actx.state : null, unlocked: unlocked, activeSrc: activeSrc, bgm: !!bgmGain, bgmStep: bgmStep, bgmLvl: Math.round((bgmLastLvl < 0 ? 0 : bgmLastLvl) * 1000) / 1000 }; },
  get pools(){ return { halves: _poolHalves.length, drops: _poolDrops.length, sparks: _poolSparks.length, rings: _poolRings.length, popups: _poolPopups.length, slashes: _poolSlashes.length }; },
  get glyphAtlas(){ return GLYPH_ATLAS.size; },
  get ui(){ return { muteTitle: ui.muteTitle, fullTitle: ui.fullTitle, muteGame: ui.muteGame, pause: ui.pause, full: ui.full, centerW: ui.centerW, centerY: ui.centerY, scoreMaxW: ui.scoreMaxW, gaugeW: ui.gaugeW, start: titleLayout().start, retry: overLayout().retry, themeBtn: overLayout().theme, titleBtn: overLayout().title, themePick: titleLayout().themes, medalPanel: titleLayout().medals, pauseResume: pauseLayout().resume, pauseTitle: pauseLayout().title }; },
  get theme(){ return THEMES[themeIdx].id; },
  get themeIdx(){ return themeIdx; },
  get medals(){ return Object.assign({}, meta.medals); },
  get medalsGot(){ return G ? G.medals.slice() : []; },
  get maxComboBest(){ return meta.maxCombo; },
  get feverSlashN(){ return G ? (G.feverSlashN || 0) : 0; },
  get feverSlashCharge(){ return G ? (G.feverSlashCharge || 0) : 0; },
  get feverSlashT(){ return G ? G.feverSlashT : 0; },
  get feverCount(){ return G ? (G.feverCount || 0) : 0; },
  get parryChain(){ return G ? G.parryChain : 0; },
  get counterT(){ return G ? G.counterT : 0; },
  get counterMul(){ return G ? G.counterMul : 1; },
  get slowmoT(){ return G ? G.slowmoT : 0; },
  toggleFullscreen: toggleFullscreen,
  start: startGame,
  toTitle: goTitle,
  pause: togglePause,
  mute: toggleMute,
  beginWave: function(n){ if(G){ G.targets.length = 0; G.boss = null; beginWave(n); } },
  qaSpawn: function(type, x, y, opts){
    if(!G) return null;
    opts = opts || {};
    if(type === 'item') return launchTarget('item', { kind: 'item', sub: opts.sub || 'shield', wave: false, still: true, x: x, y: y });
    if(type === 'bomb') return launchTarget('bomb', { kind: 'bomb', wave: false, still: true, x: x, y: y });
    return launchTarget(type, { wave: !!opts.wave, still: true, x: x, y: y });
  },
  qaClear: function(){ if(G) G.targets.length = 0; },
  qaHoldWave: function(){ if(G){ G.targets.length = 0; G.wavePhase = 'idle'; } },
  qaItem: function(sub){ return G ? launchItem(sub) : null; },
  qaFever: function(){ if(G) triggerFever(); },
  qaShield: function(t){ if(G) G.shieldT = t == null ? 10 : t; },
  qaEndFever: function(){ if(G) G.feverT = 0; },
  qaCharge: function(){ if(G) G.feverSlashCharge = FSLASH_NEED - 1; },
  qaSetTheme: function(i){ setTheme(i); },
  qaSetMedals: function(ids){ for(const id of ids) saveMedal(id); },
  qaHitBoss: function(n, px, py){ if(G && G.boss) hitBoss(n || 1, px, py); },
  qaBossTime: function(t){ if(G && G.boss) G.boss.t = t; },
  qaKill: function(){ if(G && G.lives > 0){ G.lives = 0; G.dying = 0.15; } },
  qaSkipDying: function(){ if(G) G.dying = 0.02; },
  qaSetScore: function(n){ if(G) G.score = n; },
  qaSegDist: function(x1, y1, x2, y2, cx, cy){ return segDist(x1, y1, x2, y2, cx, cy); },
  get popupTexts(){ return popups.map(function(p){ return p.text; }); },
  qaResetRenderPeak: function(){ _renderPeak = 0; },
  // synchronous render-cost bench (used by automated perf checks)
  qaBench: function(n){ n = n || 30; const t0 = performance.now(); for(let i=0;i<n;i++) render(); return (performance.now() - t0) / n; }
};

boot();
})();
