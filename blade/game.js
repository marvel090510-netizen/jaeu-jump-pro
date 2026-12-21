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
const ctx = cv.getContext('2d', CTX_OPTS);
const sabEl = document.getElementById('sab');
const satEl = document.getElementById('sat');
const TAU = Math.PI * 2;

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
const SFX_GAP = { whoosh:55, slice:26, combo:70, boom:140, taiko:45, fever:140, item:70, nova:140, block:100, wave:90, over:220, ui:40, daruma:70 };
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
      return;
    }catch(e){ actx = null; wDead = true; }
  }
  initElementAudio();
}
function sfx(name, vol){
  if(muted || !audioReady || !unlocked) return;
  const s = SFX[name];
  if(audioMode !== 'webaudio' && !s) return;
  const now = audioClock;
  if(now - (SFX_LAST[name] || -1e9) < (SFX_GAP[name] || 40)) return;
  SFX_LAST[name] = now;
  const v = clamp((SFX_VOL[name] || 0.5) * (vol == null ? 1 : vol), 0, 1);
  if(audioMode === 'webaudio'){
    if(!actx || wDead) return;
    const buf = wbuf[name];
    if(!buf){ if(!wload[name]) loadBuf(name).catch(webAudioFallback); return; }
    try{
      const src = actx.createBufferSource(); src.buffer = buf;
      const g = actx.createGain(); g.gain.value = v;
      src.connect(g); g.connect(actx.destination);
      src.start(0);
    }catch(e){}
    return;
  }
  const a = s.list[0];
  if(!a || (!a.paused && !a.ended)) return;
  try{
    a.volume = v;
    if(!a.ended && a.currentTime > 0.02) a.currentTime = 0;
    const pr = a.play();
    if(pr && pr.catch) pr.catch(()=>{});
  }catch(e){}
}
function unlockAudio(){
  if(!audioReady) return;
  if(audioMode === 'webaudio'){
    if(!actx) return;
    if(actx.state !== 'running'){ try{ const pr = actx.resume(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){} }
    if(!unlocked){
      unlocked = true;
      try{ const b = actx.createBuffer(1, 1, 22050); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); }catch(e){}
    }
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
}
function pauseAudioForHide(){
  if(audioMode === 'webaudio'){ try{ if(actx && actx.state === 'running' && actx.suspend) actx.suspend(); }catch(e){} }
}
function resumeAudioFromHide(){
  if(audioMode === 'webaudio'){ try{ if(actx && unlocked && !muted && actx.state === 'suspended'){ const pr = actx.resume(); if(pr && pr.catch) pr.catch(()=>{}); } }catch(e){} }
}

/* ───────────────────────────── state & layout globals ───────────────────────────── */
let state = 'title';   // 'title' | 'playing' | 'paused' | 'over'
let W = 390, H = 844, DPR = 1, safeT = 0, safeB = 0, U = 390, GRAV = 1055;
let _lw = 0, _lh = 0, _ldpr = 0, lowFx = false, touchMode = false;
let timeNow = 0, lastNow = 0, rafId = 0, fps = 60, _fpsFrames = 0, _fpsAcc = 0;
let best = 0, newBest = false;
let G = null;
let hitstop = 0, flash = 0, shake = 0, feverFade = 0;
let banner = null;
let swipe = null;
let trails = [];
let halves = [], drops = [], sparks = [], rings = [], popups = [], petals = [], hotPetals = [], attract = [];
let attractT = 0;
let ui = { muteTitle:null, muteGame:null, pause:null };
const OVERSCAN = 14;
const FEVER_MAX = 12;
const FEVER_DUR = 8.5;

/* ───────────────────────────── background bake ───────────────────────────── */
const bgImg = new Image(), feverImg = new Image();
let bgLoaded = false, feverLoaded = false, bgCanvas = null, feverCanvas = null;
function bakeOne(img, w, h){
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * DPR)); c.height = Math.max(1, Math.round(h * DPR));
  const x = c.getContext('2d');
  x.setTransform(DPR, 0, 0, DPR, 0, 0);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = lowFx ? 'medium' : 'high';
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const sc = Math.max(w / iw, h / ih);
  const dw = iw * sc, dh = ih * sc;
  // slight upward bias so the dojo scenery sits nicely behind the HUD
  x.drawImage(img, (w - dw) / 2, (h - dh) / 2 - dh * 0.02, dw, dh);
  return c;
}
function bakeBg(){
  const bw = W + OVERSCAN * 2, bh = H + OVERSCAN * 2;
  bgCanvas = (bgLoaded && W > 0) ? bakeOne(bgImg, bw, bh) : null;
  feverCanvas = (feverLoaded && W > 0) ? bakeOne(feverImg, bw, bh) : null;
}
bgImg.onload = function(){ bgLoaded = true; bakeBg(); };
feverImg.onload = function(){ feverLoaded = true; bakeBg(); };
bgImg.src = 'assets/bg_dojo.jpg';
feverImg.src = 'assets/bg_dojo_fever.jpg';

/* ───────────────────────────── canvas sizing ───────────────────────────── */
function isTouchDevice(){
  if(touchMode) return true;
  try{ if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; }catch(e){}
  return (navigator.maxTouchPoints || 0) > 0;
}
function computeHudUI(){
  const top = safeT + 8;
  const r = 16;
  ui.muteTitle = { x: W - 14 - 17, y: safeT + 26, r: 17, hit: 28 };
  ui.muteGame  = { x: W - 14 - r, y: top + 52, r: r, hit: 27 };
  ui.pause     = { x: W - 14 - r - 42, y: top + 52, r: r, hit: 27 };
}
function resize(){
  const nw = Math.max(280, window.innerWidth || 390);
  const nh = Math.max(320, window.innerHeight || 844);
  touchMode = touchMode || isTouchDevice();
  lowFx = isTouchDevice();
  const ndpr = Math.min(lowFx ? 1 : 1.5, window.devicePixelRatio || 1);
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
function drawItemOrb(t){
  const def = ITEM_DEF[t.sub] || ITEM_DEF.shield;
  const r = t.r;
  const pulse = 1 + 0.06 * Math.sin(timeNow * 6 + t.x * 0.01);
  ctx.save();
  ctx.scale(pulse, pulse);
  ctx.beginPath(); ctx.arc(0, 0, r*1.4, 0, TAU); ctx.fillStyle = hexA(def.color, 0.2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r*1.22, 0, TAU); ctx.strokeStyle = hexA(def.color2, 0.9); ctx.lineWidth = Math.max(2, r*0.09); ctx.stroke();
  const g = ctx.createRadialGradient(-r*0.3, -r*0.35, r*0.08, 0, 0, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, def.color2); g.addColorStop(1, def.color);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = Math.max(2, r*0.09); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ffffff';
  if(t.sub === 'shield'){
    shieldPath(r*0.48); ctx.fill();
    ctx.strokeStyle = hexA(def.color, 0.75); ctx.lineWidth = Math.max(1.5, r*0.07);
    ctx.beginPath(); ctx.moveTo(0, -r*0.22); ctx.lineTo(0, r*0.3); ctx.moveTo(-r*0.2, 0); ctx.lineTo(r*0.2, 0); ctx.stroke();
  } else if(t.sub === 'double'){
    drawText('2×', 0, 1, { size: r*0.92, font: F_TITLE, fill: '#fff', stroke: 'rgba(150,20,80,0.55)', strokeW: Math.max(2, r*0.12) });
  } else if(t.sub === 'slow'){
    ctx.lineWidth = Math.max(2, r*0.13); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r*0.42, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r*0.28); ctx.moveTo(0, 0); ctx.lineTo(r*0.2, r*0.1); ctx.stroke();
  } else {
    star4Path(0, 0, r*0.58, r*0.22); ctx.fill();
    ctx.strokeStyle = hexA(def.color, 0.7); ctx.lineWidth = Math.max(1.5, r*0.07);
    ctx.beginPath(); ctx.arc(0, 0, r*0.58, -0.9, 0.6); ctx.stroke();
  }
  drawText(def.label, 0, r*1.52, { size: Math.max(11, r*0.5), weight: 700, font: F_UI, fill: '#fff', stroke: hexA('#1a2238', 0.78), strokeW: 3.5 });
  ctx.restore();
}
function drawBomb(t){
  const r = t.r;
  // warning halo
  const warn = 0.16 + 0.1 * Math.sin(timeNow * 9 + t.x);
  ctx.beginPath(); ctx.arc(0, 0, r*1.28, 0, TAU); ctx.strokeStyle = 'rgba(255,70,80,' + warn + ')'; ctx.lineWidth = Math.max(3, r*0.14); ctx.stroke();
  ctx.rotate(t.rot * 0.5);
  // fuse
  ctx.strokeStyle = '#5d4630'; ctx.lineWidth = Math.max(2.5, r*0.14); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r*0.25, -r*0.9); ctx.quadraticCurveTo(r*0.72, -r*1.35, r*0.95, -r*1.05); ctx.stroke();
  // spark at fuse tip
  const fl = 0.8 + 0.4 * Math.sin(timeNow * 26 + t.y);
  ctx.save(); ctx.translate(r*0.95, -r*1.05);
  const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, r*0.55*fl);
  sg.addColorStop(0, 'rgba(255,255,220,0.95)'); sg.addColorStop(0.4, 'rgba(255,190,60,0.85)'); sg.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.beginPath(); ctx.arc(0, 0, r*0.55*fl, 0, TAU); ctx.fillStyle = sg; ctx.fill();
  star4Path(0, 0, r*0.34*fl, r*0.12); ctx.fillStyle = '#fff6c2'; ctx.fill();
  ctx.restore();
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

function drawTarget(t){
  ctx.save();
  ctx.translate(t.x, t.y);
  if(t.kind === 'bomb'){ drawBomb(t); ctx.restore(); return; }
  if(t.kind === 'item'){ drawItemOrb(t); ctx.restore(); return; }
  ctx.rotate(t.rot);
  const r = t.r;
  switch(t.type){
    case 'watermelon': drawWatermelonWhole(r); break;
    case 'orange': drawOrangeWhole(r); break;
    case 'peach': drawPeachWhole(r); break;
    case 'bamboo': drawBambooWhole(r); break;
    case 'daruma': drawDarumaWhole(r); break;
    case 'dummy': drawDummyWhole(r); break;
  }
  ctx.restore();
}
function drawHalf(h){
  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.rotate(h.rot);
  if(h.t > 2.3) ctx.globalAlpha = clamp((3.2 - h.t) / 0.9, 0, 1);
  const r = h.r, sign = h.sign;
  switch(h.type){
    case 'watermelon': drawWatermelonHalf(r, sign); break;
    case 'orange': drawOrangeHalf(r, sign); break;
    case 'peach': drawPeachHalf(r, sign); break;
    case 'bamboo': drawBambooHalf(r, sign); break;
    case 'daruma': drawDarumaHalf(r, sign); break;
    case 'dummy': drawDummyHalf(r, sign); break;
  }
  ctx.restore();
}

/* ───────────────────────────── boss art ───────────────────────────── */
function drawBoss(b){
  const cx = b.x, cy = b.y + Math.sin(timeNow * 2.6) * b.r * 0.03;
  const sc = b.entering > 0 ? Math.max(0.02, 1 - easeOutCubic(1 - b.entering / 0.55)) : 1;
  const wob = 1 + Math.sin(timeNow * 22) * 0.022 * b.wob;
  const S = Math.max(0.02, sc) * wob;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(S, S);
  // timer ring
  const frac = clamp(b.t / b.maxT, 0, 1);
  ctx.beginPath(); ctx.arc(0, 0, b.r * 1.32, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 8; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, b.r * 1.32, -Math.PI/2, -Math.PI/2 + TAU * frac);
  ctx.strokeStyle = frac > 0.5 ? '#3fd09b' : (frac > 0.25 ? '#ffb320' : '#ff4d5e'); ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.stroke();
  if(b.variant === 'daruma') drawBossDaruma(b); else drawBossDrum(b);
  const dmg = 1 - b.hp / b.maxHp;
  if(dmg > 0.12) drawCracks(b.r, dmg, b.bi);
  ctx.restore();
  // HP bar below the boss (screen space, stable)
  const bw = b.r * 1.9, bh = 12, bx = b.x - bw/2, by = b.y + b.r * 1.46;
  fillRR(ctx, bx - 3, by - 3, bw + 6, bh + 6, 9, 'rgba(18,22,38,0.4)');
  fillRR(ctx, bx, by, bw, bh, 7, 'rgba(255,255,255,0.6)');
  const hpw = bw * clamp(b.hp / b.maxHp, 0, 1);
  if(hpw > 1){
    const hg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    hg.addColorStop(0, '#ffd24d'); hg.addColorStop(0.55, '#ff8a2a'); hg.addColorStop(1, '#ff3d55');
    fillRR(ctx, bx, by, hpw, bh, 7, hg);
    fillRR(ctx, bx + 2, by + 2, Math.max(0, hpw - 4), bh * 0.32, 4, 'rgba(255,255,255,0.4)');
  }
  drawText('HP ' + Math.max(0, Math.ceil(b.hp)) + ' / ' + b.maxHp + '  ·  ' + Math.max(0, Math.ceil(b.t)) + '초', cx, by + bh + 16, { size: clamp(U * 0.046, 14.5, 20), font: F_TITLE, fill: '#fff', stroke: 'rgba(26,22,44,0.75)', strokeW: 4.5 });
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

/* ───────────────────────────── particles / fx ───────────────────────────── */
function addScore(v){ if(G) G.score += Math.max(0, Math.round(v)); }
function scoreMult(){ return ((G && G.feverT > 0) ? 2 : 1) * ((G && G.doubleT > 0) ? 2 : 1); }
function addShake(v){ shake = Math.min(22, Math.max(shake, v)); }
function addRing(x, y, r0, rMax, dur, color, lw){
  rings.push({ x, y, r0, rMax, dur, t: 0, color, lw: lw || 4 });
  if(rings.length > 24) rings.shift();
}
function addPopup(text, x, y, color, size){
  popups.push({ text, x, y, vy: -46, t: 0, dur: 0.75, color: color || '#fff', size: size || 0 });
}
function sparkBurst(x, y, n, color, spread){
  const cap = lowFx ? 110 : 170;
  spread = spread || 1;
  for(let i=0;i<n;i++){
    if(sparks.length >= cap) break;
    const a = Math.random() * TAU, sp = rnd(150, 480) * spread;
    sparks.push({ x, y, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp, life: rnd(0.22, 0.46), max: 0.46, size: rnd(1.8, 4.2) * (U/390), color: color || '#fff', grav: 220 });
  }
}
function addDrop(x, y, vx, vy, r, color, life, grav){
  const cap = lowFx ? 150 : 240;
  if(drops.length >= cap) drops.shift();
  drops.push({ x, y, vx, vy, r, color, life: life || rnd(0.45, 0.85), max: 0.9, grav: grav == null ? GRAV*0.85 : grav });
}
function juiceColors(type){
  switch(type){
    case 'watermelon': return ['#ff4d6d', '#ff7b8f', '#e8315a'];
    case 'orange': return ['#ffb03a', '#ff9a1e', '#ffd166'];
    case 'peach': return ['#ffb3c7', '#ff8fb1', '#ffd9e2'];
    case 'bamboo': return ['#c9f27a', '#8fd85a', '#f4efb5'];
    case 'daruma': return ['#ffd24d', '#fff0a8', '#ffb320'];
    case 'dummy': return ['#e0ae6b', '#c9894a', '#f2d29b'];
  }
  return ['#ffffff'];
}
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
  for(const sign of [-1, 1]){
    if(halves.length >= 40) halves.shift();
    halves.push({
      type: t.type, sign, x: t.x, y: t.y, r: t.r,
      vx: t.vx * 0.45 + nX * sep * sign + rnd(-35, 35),
      vy: t.vy * 0.45 + nY * sep * sign - 60 + rnd(-35, 35),
      rot: ang, rotVel: rnd(1.4, 3.4) * sign, t: 0
    });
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
  p.color = Math.random() < 0.7 ? '#ffc4d6' : '#ffe1ea';
  return p;
}
function initPetals(){
  petals.length = 0;
  const n = lowFx ? 16 : 26;
  for(let i=0;i<n;i++) petals.push(resetPetal({}, false));
}
function spawnHotPetal(anywhere){
  if(hotPetals.length >= 42) return;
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
  const boost = (G && G.feverT > 0) ? 1.9 : 1;
  for(let i=0;i<petals.length;i++){
    const p = petals[i];
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = p.alpha;
    petalPath(p.size); ctx.fillStyle = p.color; ctx.fill();
    ctx.restore();
  }
  if(hotPetals.length){
    ctx.save();
    for(let i=0;i<hotPetals.length;i++){
      const p = hotPetals[i];
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = clamp(p.life * 1.6, 0, 1);
      ctx.shadowColor = p.color; ctx.shadowBlur = 8;
      petalPath(p.size); ctx.fillStyle = p.color; ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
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
  ctx.save();
  for(let i=0;i<attract.length;i++){
    const a = attract[i];
    ctx.save();
    ctx.translate(a.x, a.y); ctx.rotate(a.rot);
    ctx.globalAlpha = 0.96;
    const r = a.r;
    switch(a.type){
      case 'watermelon': drawWatermelonWhole(r); break;
      case 'orange': drawOrangeWhole(r); break;
      case 'peach': drawPeachWhole(r); break;
      case 'bamboo': drawBambooWhole(r); break;
      case 'daruma': drawDarumaWhole(r); break;
      case 'dummy': drawDummyWhole(r); break;
    }
    ctx.restore();
  }
  ctx.restore();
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
}
function drawBanner(){
  if(!banner) return;
  const b = banner;
  const k = b.t / b.dur;
  let sc = 1, al = 1, dy = 0;
  if(b.t < 0.16) sc = 0.55 + 0.45 * easeOutBack(b.t / 0.16);
  if(k > 0.78){ const o = clamp((k - 0.78) / 0.22, 0, 1); al = 1 - o; dy = -o * 16; sc = 1 + o * 0.05; }
  const cx = W / 2;
  const cy = safeT + (H - safeT) * (W > H ? 0.34 : 0.30) + dy;
  const base = clamp(U * 0.108, 30, 52) * (b.big ? 1.16 : 1);
  const th = BANNER_THEMES[b.theme] || BANNER_THEMES.gold;
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.globalAlpha = al;
  ctx.font = '400 ' + base + 'px ' + F_TITLE;
  // shrink if too wide
  let tw = ctx.measureText(b.text).width;
  const maxW = W * 0.9;
  if(tw > maxW) sc *= maxW / tw;
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.globalAlpha = al;
  const g = ctx.createLinearGradient(0, -base * 0.55, 0, base * 0.55);
  g.addColorStop(0, th[0]); g.addColorStop(1, th[1]);
  drawText(b.text, 0, 0, { size: base, font: F_TITLE, fill: g, stroke: '#ffffff', strokeW: base * 0.2, shadow: 'rgba(50,28,14,0.42)', shy: base * 0.075 });
  // thin colored rim inside the white stroke
  ctx.font = '400 ' + base + 'px ' + F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.strokeStyle = hexA(th[1], 0.9); ctx.lineWidth = base * 0.035; ctx.strokeText(b.text, 0, 0);
  ctx.fillStyle = g; ctx.fillText(b.text, 0, 0);
  if(b.sub){
    const ss = clamp(U * 0.044, 13, 19);
    drawText(b.sub, 0, base * 0.72, { size: ss, weight: 700, font: F_UI, fill: '#fffdf6', stroke: 'rgba(40,32,52,0.72)', strokeW: ss * 0.34 });
  }
  ctx.restore();
}

/* ───────────────────────────── game flow ───────────────────────────── */
function newRun(){
  G = {
    score: 0, lives: 3, wave: 0, combo: 0, maxCombo: 0, comboT: 0, comboPop: 0,
    feverGauge: 0, feverT: 0, feverSpawnT: 0, feverBeatT: 0,
    doubleT: 0, slowT: 0, shieldT: 0,
    wavePhase: 'idle', waveT: 0, spawnT: 0, spawnGap: 0.9, waveTotal: 0, waveSpawned: 0, itemAt: 2,
    boss: null, bossCount: 0, dying: 0, novaT: 0, elapsed: 0,
    targets: []
  };
  halves.length = 0; drops.length = 0; sparks.length = 0; rings.length = 0; popups.length = 0;
  hotPetals.length = 0; trails.length = 0; attract.length = 0;
  banner = null; swipe = null; hitstop = 0; flash = 0; shake = 0; feverFade = 0; newBest = false;
}
function startGame(){
  newRun();
  state = 'playing';
  lastNow = performance.now();
  sfx('wave', 0.9);
  beginWave(1);
}
function goTitle(){
  state = 'title';
  G = null;
  halves.length = 0; drops.length = 0; sparks.length = 0; rings.length = 0; popups.length = 0;
  hotPetals.length = 0; trails.length = 0; banner = null; swipe = null;
  hitstop = 0; flash = 0; shake = 0; feverFade = 0; attract.length = 0; attractT = 0.3;
  resumeAudioFromHide();
}
function togglePause(){
  if(state === 'playing'){
    if(G && G.dying > 0) return;
    state = 'paused';
    swipe = null;
    pauseAudioForHide();
  } else if(state === 'paused'){
    state = 'playing';
    lastNow = performance.now();
    resumeAudioFromHide();
  }
}
function showOver(){
  state = 'over';
  if(G){
    G.dying = 0;
    if(G.score > best){ best = G.score; newBest = true; writeStr('blade_best', String(best)); }
    else newBest = false;
  }
  swipe = null;
  sfx('over');
}
function countLiveWave(){ let n = 0; for(const t of G.targets) if(!t.dead && t.wave) n++; return n; }

function beginWave(n){
  G.wave = n;
  if(n % 3 === 0){ startBossWave(n); return; }
  G.wavePhase = 'spawning';
  G.waveTotal = Math.min(28, 10 + n * 2);
  G.waveSpawned = 0;
  G.spawnGap = clamp(0.95 - n * 0.045, 0.42, 0.95);
  G.spawnT = 0.7;
  G.itemAt = Math.floor(Math.random() * 4) + 1;
  setBanner('WAVE ' + n, '도장 슬래시 시작!', 'teal', 0.95);
  sfx('wave', 0.85);
}
function startBossWave(n){
  const bi = G.bossCount++;
  const variant = (bi % 2 === 0) ? 'daruma' : 'drum';
  const maxHp = 8 + bi * 2;
  const timeLimit = 12 + Math.min(4, bi);
  G.boss = {
    variant, bi, x: W / 2, y: safeT + (H - safeT) * 0.44, r: U * 0.215,
    hp: maxHp, maxHp, t: timeLimit, maxT: timeLimit, hitFlash: 0, wob: 0, entering: 0.55
  };
  G.wavePhase = 'boss';
  setBanner('BOSS WAVE!!', variant === 'daruma' ? '거대 황금 달마를 깨부숴라!' : '수련 북을 연타로 깨부숴라!', 'orange', 1.45);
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
function hitBoss(dmg, px, py){
  if(!G || !G.boss) return;
  const b = G.boss;
  if(b.entering > 0) return;
  b.hp -= dmg; b.hitFlash = 1; b.wob = 1;
  hitstop = Math.max(hitstop, 0.045);
  addShake(4);
  const m = scoreMult();
  addScore(50 * m);
  const x = (px != null) ? px : b.x, y = (py != null) ? py : b.y;
  sparkBurst(x, y, lowFx ? 8 : 13, b.variant === 'daruma' ? '#ffe27a' : '#ffd2a0');
  addRing(x, y, b.r * 0.3, b.r * 1.1, 0.28, '#ffe27a', 5);
  addPopup('+' + fmt(50 * m), x, y - b.r * 0.2, '#ffe27a', 0);
  sfx('slice', 0.95);
  if(b.hp <= 0) breakBoss();
}
function breakBoss(){
  const b = G.boss; if(!b) return;
  const bonus = Math.round((1000 + 250 * Math.max(0, b.bi)) * scoreMult());
  addScore(bonus);
  setBanner('BOSS BREAK!!', '+' + fmt(bonus) + ' 보너스!', 'gold', 1.4, true);
  flash = Math.max(flash, 0.5); addShake(16); hitstop = Math.max(hitstop, 0.09);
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
function launchTarget(type, opts){
  opts = opts || {};
  const r = radiusFor(type);
  const g = GRAV;
  let x0 = (opts.x != null) ? opts.x : (Math.random() < 0.5 ? rnd(-0.04, 0.22) * W : rnd(0.78, 1.04) * W);
  let y0 = (opts.y != null) ? opts.y : H + r + rnd(0, 24);
  const topMin = safeT + Math.min(W, H) * 0.27;
  const apexMin = Math.min(H * 0.42, topMin + 34);
  const apexMax = opts.fever ? H * 0.42 : H * 0.5;
  const apexY = rnd(apexMin, Math.max(apexMin + 10, apexMax));
  const rise = Math.max(60, H + r * 0.2 - apexY);
  const vy0 = -Math.sqrt(2 * g * rise);
  const tA = -vy0 / g;
  const apexX = rnd(0.16, 0.84) * W;
  let vx0 = clamp((apexX - x0) / tA, -W * 0.9, W * 0.9);
  const t = {
    type, kind: opts.kind || 'target', sub: opts.sub || null,
    x: x0, y: y0, vx: vx0, vy: vy0, r,
    rot: rnd(0, TAU), rotVel: rnd(-1.8, 1.8),
    t: 0, dead: false, wave: opts.wave !== false, still: false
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
function spawnWaveOne(){
  const idx = G.waveSpawned++;
  if(idx === G.itemAt){ launchItem(); return; }
  const bombChance = Math.min(0.22, 0.055 + G.wave * 0.016);
  if(Math.random() < bombChance){ launchTarget('bomb', { kind: 'bomb', wave: true }); return; }
  if(Math.random() < 0.04){ launchItem(); return; }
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
  setBanner('FEVER!!', '점수 2배 · 벚꽃 러시!', 'pink', 1.25, true);
  flash = Math.max(flash, 0.3);
  addShake(7);
  sfx('fever');
  addRing(W / 2, H * 0.5, U * 0.2, Math.max(W, H) * 0.7, 0.55, '#ffe27a', 10);
  addRing(W / 2, H * 0.5, U * 0.1, Math.max(W, H) * 0.5, 0.45, '#ff8fb1', 8);
  for(const t of G.targets){
    if(t.kind === 'bomb' && !t.dead){ t.dead = true; spawnDefuse(t); }
  }
  for(let i=0;i<26;i++) spawnHotPetal(true);
}
function spawnDefuse(t){
  addRing(t.x, t.y, t.r * 0.4, t.r * 2.0, 0.3, '#9fe8ff', 4);
  sparkBurst(t.x, t.y, lowFx ? 6 : 10, '#bfeaff');
  addPopup('안전!', t.x, t.y - t.r * 0.5, '#bfeaff', 0);
}
function sliceTarget(t, ang, mx, my, fromNova){
  if(t.dead) return;
  t.dead = true;
  const m = scoreMult();
  const basePts = t.type === 'daruma' ? 150 : t.type === 'bamboo' ? 40 : t.type === 'dummy' ? 60 : t.type === 'watermelon' ? 30 : 25;
  addScore(basePts * m);
  createHalves(t, ang);
  burstJuice(t, ang);
  const scols = t.type === 'daruma' ? '#ffe27a' : juiceColors(t.type)[1];
  sparkBurst(mx, my, lowFx ? 5 : 9, scols);
  addRing(mx, my, t.r * 0.3, t.r * 1.5, 0.26, t.type === 'daruma' ? '#fff0a8' : '#ffffff', 4);
  addPopup('+' + fmt(basePts * m), t.x, t.y - t.r * 0.5, t.type === 'daruma' ? '#ffe27a' : '#ffffff', t.type === 'daruma' ? 1 : 0);
  if(t.type === 'daruma') sfx('daruma', 0.95);
  if(G.feverT <= 0){ G.feverGauge += 1; }
  // chain combo
  G.combo += 1; G.comboT = 2.5; G.comboPop = 1;
  if(G.combo > G.maxCombo) G.maxCombo = G.combo;
  if(fromNova){
    return;
  }
  if(swipe){
    swipe.sliceCount += 1;
    const n = swipe.sliceCount;
    if(n < 3){
      sfx('slice', 0.85 + Math.random() * 0.12);
    } else {
      const bonus = 50 * n * m;
      addScore(bonus);
      if(G.feverT <= 0) G.feverGauge += 1;
      setBanner(n + ' COMBO!', '+' + fmt(bonus) + ' 보너스', 'gold', 0.85);
      hitstop = Math.max(hitstop, 0.055);
      sfx('combo', Math.min(1, 0.78 + n * 0.05));
      addRing(mx, my, t.r * 0.5, t.r * 2.6, 0.34, '#ffe27a', 5);
    }
  } else {
    sfx('slice', 0.85);
  }
  if(G.feverGauge >= FEVER_MAX && G.feverT <= 0) triggerFever();
}
function doNova(){
  if(!G) return;
  setBanner('NOVA 일섬!!', '화면을 한 번에 베어버린다!', 'orange', 1.05);
  flash = Math.max(flash, 0.4); addShake(10);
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
      sliceTarget(t, a, t.x, t.y, true);
    }
  }
  if(G.boss && G.boss.entering <= 0) hitBoss(2, G.boss.x, G.boss.y);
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
    G.shieldT = 0;
    flash = Math.max(flash, 0.22); addShake(7);
    sfx('block');
    addScore(20);
    setBanner('SHIELD BREAK!', '폭탄을 막아냈다!', 'blue', 0.9);
    return;
  }
  G.lives -= 1;
  flash = Math.max(flash, 0.55); addShake(18); hitstop = Math.max(hitstop, 0.08);
  sfx('boom'); sfx('taiko', 0.6);
  resetCombo();
  if(G.lives <= 0){
    G.lives = 0;
    G.dying = 0.9;
    G.feverT = 0;
    setBanner('K.O.!', '', 'red', 0.9, true);
  } else {
    setBanner('BOOM!!', '폭탄을 베면 안 돼! 남은 목숨 ' + G.lives, 'red', 1.15);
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
        if(G.wave >= 2 && roll < 0.26) n = 2;
        if(G.wave >= 4 && roll < 0.10) n = 3;
        n = Math.min(n, remain);
        for(let i=0;i<n;i++) spawnWaveOne();
        G.spawnT = G.spawnGap * rnd(0.72, 1.22);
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
    t.x += t.vx * dt; t.y += t.vy * dt; t.vy += grav * dt; t.rot += t.rotVel * dt;
    if(t.y > H + t.r + 90 || t.x < -t.r * 3 || t.x > W + t.r * 3 || t.t > 10) G.targets.splice(i, 1);
  }
  // halves
  for(let i=halves.length-1;i>=0;i--){
    const h = halves[i]; h.t += dt;
    h.x += h.vx * dt; h.y += h.vy * dt; h.vy += grav * 0.82 * dt; h.rot += h.rotVel * dt;
    if(h.y > H + h.r * 2.8 || h.x < -h.r * 4 || h.x > W + h.r * 4) halves.splice(i, 1);
  }
}
function updateFx(dt){
  for(let i=halves.length-1;i>=0;i--){ if(halves[i].t > 3.2) halves.splice(i, 1); }
  for(let i=drops.length-1;i>=0;i--){
    const d = drops[i]; d.life -= dt;
    if(d.life <= 0){ drops.splice(i, 1); continue; }
    d.x += d.vx * dt; d.y += d.vy * dt; d.vy += d.grav * dt;
  }
  for(let i=sparks.length-1;i>=0;i--){
    const s = sparks[i]; s.life -= dt;
    if(s.life <= 0){ sparks.splice(i, 1); continue; }
    s.x += s.vx * dt; s.y += s.vy * dt; s.vy += s.grav * dt;
  }
  for(let i=rings.length-1;i>=0;i--){ const r = rings[i]; r.t += dt; if(r.t >= r.dur) rings.splice(i, 1); }
  for(let i=popups.length-1;i>=0;i--){ const p = popups[i]; p.t += dt; p.y += p.vy * dt; p.vy *= Math.max(0, 1 - dt * 2.6); if(p.t >= p.dur) popups.splice(i, 1); }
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
    const want = Math.min(42, Math.floor(30 * Math.max(feverFade, 0.25)));
    if(hotPetals.length < want && Math.random() < 0.55) spawnHotPetal(false);
  }
}
function updateGame(rawDt){
  if(!G) return;
  // screen fx timers
  if(flash > 0) flash = Math.max(0, flash - rawDt * 2.0);
  if(shake > 0) shake = Math.max(0, shake - rawDt * 46);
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
  if(G.slowT > 0) wdt *= 0.55;

  // boss
  if(G.boss){
    const b = G.boss;
    if(b.entering > 0){
      b.entering = Math.max(0, b.entering - rawDt);
    } else {
      b.t -= wdt;
      if(b.t <= 0){ b.t = 0; bossTimeout(); }
    }
    b.hitFlash = Math.max(0, b.hitFlash - rawDt * 4.2);
    b.wob = Math.max(0, b.wob - rawDt * 5);
  }

  if(wdt > 0) tickWave(wdt);
  updateWorld(wdt);
}

function update(rawDt){
  if(state !== 'paused'){
    const boost = (G && G.feverT > 0) ? 1.9 : 1;
    if(state === 'title' || state === 'over' || state === 'playing') updatePetals(rawDt, boost);
  }
  if(state === 'playing'){
    updateGame(rawDt);
    if(state === 'playing') updateFx(rawDt);   // may switch to 'over' above
  } else if(state === 'title'){
    if(flash > 0) flash = Math.max(0, flash - rawDt * 2);
    if(shake > 0) shake = Math.max(0, shake - rawDt * 46);
    updateAttract(rawDt);
    updateFx(rawDt);
  } else if(state === 'over'){
    if(flash > 0) flash = Math.max(0, flash - rawDt * 2);
    if(shake > 0) shake = Math.max(0, shake - rawDt * 46);
    updateFx(rawDt);
  }
}

/* ───────────────────────────── drawing: world ───────────────────────────── */
function drawDrops(){
  for(let i=0;i<drops.length;i++){
    const d = drops[i];
    const a = clamp(d.life * 2.2, 0, 1);
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU);
    ctx.fillStyle = d.color; ctx.fill();
    ctx.globalAlpha = a * 0.55;
    ctx.beginPath(); ctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.3, d.r * 0.38, 0, TAU);
    ctx.fillStyle = '#ffffff'; ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawSparks(){
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for(let i=0;i<sparks.length;i++){
    const s = sparks[i];
    const k = clamp(s.life / s.max, 0, 1);
    ctx.globalAlpha = k;
    ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(1.2, s.size * k);
    ctx.lineCap = 'round';
    const vx = s.vx, vy = s.vy;
    const len = 0.035;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - vx * len, s.y - vy * len); ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawRings(){
  for(let i=0;i<rings.length;i++){
    const r = rings[i];
    const k = clamp(r.t / r.dur, 0, 1);
    const rad = r.r0 + (r.rMax - r.r0) * easeOutCubic(k);
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.9;
    ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1, r.lw * (1 - k));
    ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}
function drawPopups(){
  for(let i=0;i<popups.length;i++){
    const p = popups[i];
    const k = p.t / p.dur;
    const sc = p.t < 0.12 ? 0.6 + 0.4 * easeOutBack(p.t / 0.12) : 1;
    const al = k > 0.65 ? clamp(1 - (k - 0.65) / 0.35, 0, 1) : 1;
    const size = (p.size ? clamp(U * 0.075, 22, 32) : clamp(U * 0.054, 16, 23));
    ctx.save();
    ctx.translate(p.x, p.y); ctx.scale(sc, sc); ctx.globalAlpha = al;
    drawText(p.text, 0, 0, { size, font: F_TITLE, fill: p.color, stroke: 'rgba(40,30,30,0.55)', strokeW: size * 0.2 });
    ctx.restore();
  }
}
function drawTrails(){
  const now = timeNow;
  for(let i=0;i<trails.length;i++) drawRibbon(trails[i].pts, now, 0.8 * clamp(1 - (now - trails[i].endT) / 0.3, 0, 1));
  if(swipe) drawRibbon(swipe.pts, now, 1);
}
function drawRibbon(pts, now, alphaMul){
  const fresh = [];
  for(let i=0;i<pts.length;i++){ const p = pts[i]; if(now - p.t <= 0.2) fresh.push(p); }
  if(fresh.length < 2 || alphaMul <= 0.01) return;
  const hot = (G && G.feverT > 0) || feverFade > 0.5;
  const slow = G && G.slowT > 0;
  const glowCol = hot ? 'rgba(255,170,60,0.26)' : (slow ? 'rgba(160,120,255,0.26)' : 'rgba(64,215,255,0.26)');
  const midCol  = hot ? 'rgba(255,236,140,0.92)' : (slow ? 'rgba(214,196,255,0.92)' : 'rgba(186,248,255,0.95)');
  const baseW = U * 0.054;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalAlpha = alphaMul;
  const n = fresh.length;
  for(let pass=0; pass<3; pass++){
    for(let i=0;i<n-1;i++){
      const a = fresh[i], b = fresh[i+1];
      const k = (i + 1) / (n - 1);
      const ageB = Math.max(0, now - b.t);
      const fade = clamp(1 - ageB / 0.2, 0, 1);
      const w = baseW * (0.16 + 0.95 * k) * (0.3 + 0.7 * fade);
      if(pass === 0){ ctx.strokeStyle = glowCol; ctx.lineWidth = w * 2.9; }
      else if(pass === 1){ ctx.strokeStyle = midCol; ctx.lineWidth = w; }
      else { ctx.strokeStyle = 'rgba(255,255,255,0.96)'; ctx.lineWidth = Math.max(1.2, w * 0.34); }
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  // bright tip
  const tip = fresh[n - 1];
  const tipR = baseW * 0.5;
  ctx.globalAlpha = alphaMul * 0.9;
  const tg = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, tipR * 2.2);
  tg.addColorStop(0, 'rgba(255,255,255,0.95)'); tg.addColorStop(0.4, hot ? 'rgba(255,220,120,0.6)' : 'rgba(140,238,255,0.6)'); tg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.beginPath(); ctx.arc(tip.x, tip.y, tipR * 2.2, 0, TAU); ctx.fillStyle = tg; ctx.fill();
  star4Path(tip.x, tip.y, tipR * 1.7, tipR * 0.45);
  ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
  ctx.restore();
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
  ctx.save();
  // warm golden radial pulse
  const cx = W / 2, cy = H * 0.45;
  const R = Math.max(W, H) * 0.72;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
  g.addColorStop(0, 'rgba(255,224,120,' + (0.22 * f) + ')');
  g.addColorStop(0.55, 'rgba(255,150,90,' + (0.1 * f) + ')');
  g.addColorStop(1, 'rgba(255,90,150,' + (0.18 * f) + ')');
  ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
  // rotating light rays
  ctx.translate(cx, cy); ctx.rotate(timeNow * 0.5);
  ctx.globalCompositeOperation = 'lighter';
  const rays = 8, RL = R * 1.1;
  for(let i=0;i<rays;i++){
    const a = i * TAU / rays;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a - 0.07) * RL, Math.sin(a - 0.07) * RL);
    ctx.lineTo(Math.cos(a + 0.07) * RL, Math.sin(a + 0.07) * RL);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,225,140,' + (0.075 * f) + ')'; ctx.fill();
  }
  ctx.restore();
}

/* ───────────────────────────── drawing: HUD ───────────────────────────── */
function drawHeart(x, y, s, on){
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
function drawRoundBtn(c, icon){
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
    if(muted){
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
  }
  ctx.restore();
}
function drawHUD(){
  if(!G) return;
  const top = safeT + 8;
  const m = 14;
  // ── score (left)
  drawText('SCORE', m, top + 6, { size: 10.5, weight: 700, font: F_PIX, align: 'left', fill: '#fff8ea', stroke: 'rgba(28,38,58,0.6)', strokeW: 3 });
  const sSize = clamp(U * 0.102, 30, 46);
  drawText(fmt(G.score), m, top + 16 + sSize * 0.42, { size: sSize, font: F_TITLE, align: 'left', fill: '#ffffff', stroke: '#1d3457', strokeW: sSize * 0.15, shadow: 'rgba(20,24,40,0.28)', shy: 2.5 });
  drawText('BEST ' + fmt(best), m, top + 16 + sSize * 0.95, { size: 11, weight: 700, font: F_PIX, align: 'left', fill: '#fff3d8', stroke: 'rgba(28,38,58,0.55)', strokeW: 3 });
  // combo chain under best
  if(G.combo >= 2){
    const cy = top + 16 + sSize * 0.95 + 26;
    const sz = clamp(U * 0.068, 20, 30);
    const sc = 1 + G.comboPop * 0.32;
    const hot = G.feverT > 0;
    ctx.save();
    ctx.translate(m, cy); ctx.scale(sc, sc);
    const cg = ctx.createLinearGradient(0, -sz * 0.5, 0, sz * 0.5);
    if(hot){ cg.addColorStop(0, '#ffe0ef'); cg.addColorStop(1, '#ff4d94'); }
    else { cg.addColorStop(0, '#fff7bd'); cg.addColorStop(1, '#ff9d1e'); }
    drawText(G.combo + ' COMBO', 0, 0, { size: sz, font: F_TITLE, align: 'left', fill: cg, stroke: '#ffffff', strokeW: sz * 0.22, shadow: 'rgba(70,34,10,0.4)', shy: 2 });
    ctx.restore();
  }
  // ── hearts + buttons (right)
  const hs = clamp(U * 0.033, 10, 15);
  for(let i=0;i<3;i++){
    const hx = W - m - hs - i * (hs * 2.45);
    drawHeart(hx, top + 15, hs, i < G.lives);
  }
  drawRoundBtn(ui.pause, 'pause');
  drawRoundBtn(ui.muteGame, muted ? 'mute' : 'sound');
  // ── wave pill (center)
  const cx = W / 2;
  const label = G.boss ? ('BOSS · ' + Math.max(0, Math.ceil(G.boss.t)) + '초') : ('WAVE ' + Math.max(1, G.wave));
  ctx.save(); ctx.font = '400 16px ' + F_TITLE;
  const tw = ctx.measureText(label).width; ctx.restore();
  const pw = Math.max(86, tw + 34), ph = 26, px = cx - pw / 2, py = top;
  fillRR(ctx, px, py + 1.5, pw, ph, 13, 'rgba(30,36,54,0.22)');
  fillRR(ctx, px, py, pw, ph, 13, 'rgba(255,252,244,0.9)', 'rgba(255,255,255,0.95)', 1.5);
  drawText(label, cx, py + ph / 2 + 1, { size: 16, font: F_TITLE, fill: G.boss ? '#e23a4e' : '#1b3557' });
  // fever gauge
  const bw = clamp(W * 0.3, 108, 190), bh = 9, bx = cx - bw / 2, by = py + ph + 6;
  fillRR(ctx, bx - 1, by - 1, bw + 2, bh + 2, 6, 'rgba(26,38,58,0.3)');
  fillRR(ctx, bx, by, bw, bh, 5, 'rgba(255,255,255,0.55)');
  let frac, isFever = G.feverT > 0;
  if(isFever) frac = clamp(G.feverT / FEVER_DUR, 0, 1);
  else frac = clamp(G.feverGauge / FEVER_MAX, 0, 1);
  if(frac > 0.01){
    const gx = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    if(isFever){ gx.addColorStop(0, '#ff4d94'); gx.addColorStop(0.6, '#ff9a3d'); gx.addColorStop(1, '#ffe27a'); }
    else { gx.addColorStop(0, '#39c7ef'); gx.addColorStop(0.7, '#ffd24d'); gx.addColorStop(1, '#ff8a2a'); }
    ctx.save(); rr(ctx, bx, by, bw, bh, 5); ctx.clip();
    ctx.fillStyle = gx; ctx.fillRect(bx, by, bw * frac, bh);
    ctx.fillStyle = 'rgba(255,255,255,0.38)'; ctx.fillRect(bx, by + 1.5, bw * frac, bh * 0.3);
    ctx.restore();
  }
  if(isFever){
    drawText('FEVER ' + G.feverT.toFixed(1) + '초', cx, by + bh + 11, { size: 12.5, weight: 700, font: F_UI, fill: '#fff', stroke: 'rgba(214,42,112,0.9)', strokeW: 4 });
  } else {
    drawText('FEVER', cx, by + bh + 10, { size: 9.5, weight: 700, font: F_UI, fill: 'rgba(255,250,238,0.92)', stroke: 'rgba(28,38,58,0.5)', strokeW: 2.5 });
  }
  // ── active buff chips (bottom center)
  const buffs = [];
  if(G.shieldT > 0) buffs.push({ t: '실드 ' + Math.ceil(G.shieldT) + '초', c: '#2f9cf0' });
  if(G.doubleT > 0) buffs.push({ t: '2× ' + Math.ceil(G.doubleT) + '초', c: '#ff4d94' });
  if(G.slowT > 0) buffs.push({ t: '슬로우 ' + Math.ceil(G.slowT) + '초', c: '#7c5cff' });
  if(buffs.length){
    const bs = 12.5, bh2 = 24, gap = 6;
    ctx.save(); ctx.font = '400 ' + bs + 'px ' + F_UI;
    const ws = buffs.map(b => ctx.measureText(b.t).width + 22);
    ctx.restore();
    let total = ws.reduce((a, b) => a + b, 0) + gap * (buffs.length - 1);
    let x = cx - total / 2;
    const y = H - safeB - 22;
    for(let i=0;i<buffs.length;i++){
      fillRR(ctx, x, y - bh2/2, ws[i], bh2, 12, buffs[i].c, 'rgba(255,255,255,0.9)', 1.5);
      drawText(buffs[i].t, x + ws[i] / 2, y + 0.5, { size: bs, weight: 700, font: F_UI, fill: '#fff' });
      x += ws[i] + gap;
    }
  }
}
function drawWorld(){
  if(!G) return;
  for(let i=0;i<halves.length;i++) drawHalf(halves[i]);
  if(G.boss) drawBoss(G.boss);
  for(let i=0;i<G.targets.length;i++){ const t = G.targets[i]; if(!t.dead) drawTarget(t); }
  drawDrops();
  drawRings();
  drawSparks();
  drawPopups();
  drawNovaFx();
  drawTrails();
}

/* ───────────────────────────── drawing: title ───────────────────────────── */
function titleLayout(){
  const land = W > H;
  const cx = W / 2;
  const logoSize = land ? clamp(H * 0.235, 44, 92) : clamp(W * 0.21, 56, 128);
  const ly = land ? H * 0.30 : H * 0.275;
  const subY = ly + logoSize * 0.6 + (land ? 10 : 20);
  const bestY = subY + (land ? 40 : 82);
  const btnW = clamp(W * (land ? 0.44 : 0.64), 200, 330);
  const btnH = land ? clamp(H * 0.15, 46, 58) : 64;
  const btnCY = land ? H * 0.765 : H * 0.60;
  const start = { x: cx - btnW / 2, y: btnCY - btnH / 2, w: btnW, h: btnH, cx, cy: btnCY, r: btnH / 2 };
  const howY = land ? H - safeB - 22 : H * 0.742;
  const howW = Math.min(W * 0.88, 380);
  const howH = land ? 30 : 78;
  const how = { x: cx - howW / 2, y: howY - howH / 2, w: howW, h: howH };
  return { land, cx, logoSize, ly, subY, bestY, start, how, howY };
}
function drawTitleUI(){
  const L = titleLayout();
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
  // start button
  const st = L.start;
  const pulse = 1 + 0.022 * Math.sin(timeNow * 3.4);
  ctx.save();
  ctx.translate(st.cx, st.cy); ctx.scale(pulse, pulse);
  const sy = 5;
  fillRR(ctx, -st.w/2, -st.h/2 + sy, st.w, st.h, st.r, 'rgba(120,30,40,0.28)');
  const bg = ctx.createLinearGradient(0, -st.h/2, 0, st.h/2);
  bg.addColorStop(0, '#ff9a45'); bg.addColorStop(0.55, '#ff5d55'); bg.addColorStop(1, '#ff3d72');
  fillRR(ctx, -st.w/2, -st.h/2, st.w, st.h, st.r, bg, '#ffffff', 3.5);
  fillRR(ctx, -st.w/2 + 8, -st.h/2 + 5, st.w - 16, st.h * 0.3, st.r * 0.6, 'rgba(255,255,255,0.22)');
  // play triangle
  const triS = st.h * 0.3;
  const txtSize = clamp(U * 0.072, 22, 32);
  ctx.save(); ctx.font = '400 ' + txtSize + 'px ' + F_TITLE; const tw2 = ctx.measureText('시작하기').width; ctx.restore();
  const totalW = triS * 1.5 + tw2;
  const tx0 = -totalW / 2;
  ctx.beginPath(); ctx.moveTo(tx0 + triS * 0.15, -triS); ctx.lineTo(tx0 + triS * 1.35, 0); ctx.lineTo(tx0 + triS * 0.15, triS); ctx.closePath();
  ctx.fillStyle = '#ffffff'; ctx.fill();
  drawText('시작하기', tx0 + triS * 1.5 + tw2 / 2, 2, { size: txtSize, font: F_TITLE, fill: '#ffffff', stroke: 'rgba(150,30,50,0.35)', strokeW: 3 });
  ctx.restore();
  // how-to card
  const ho = L.how;
  fillRR(ctx, ho.x, ho.y, ho.w, ho.h, ho.h > 40 ? 20 : 15, 'rgba(255,253,247,0.82)', 'rgba(255,255,255,0.95)', 1.5);
  if(land){
    const ty = L.howY + 1;
    const txt = '손가락으로 그어 베기  ·  3콤보 이상 도전  ·  폭탄은 피하기!';
    drawText(txt, L.cx, ty, { size: clamp(U * 0.037, 12.5, 15), weight: 700, font: F_UI, fill: '#3c4f68' });
  } else {
    const ty1 = L.howY - 17, ty2 = L.howY + 17;
    // line 1: cyan slash icon + text
    const s1 = '손가락으로 그어 베기 · 3콤보 이상 도전!';
    const s2 = '폭탄은 치면 안 돼요! 실드로 막아요';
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
  drawRoundBtn(ui.muteTitle, muted ? 'mute' : 'sound');
}

/* ───────────────────────────── drawing: overlays ───────────────────────────── */
function overLayout(){
  const land = W > H;
  const cw = Math.min(W * (land ? 0.62 : 0.86), 360);
  const ch = land ? Math.min(H * 0.86, 296) : 344;
  const x = W / 2 - cw / 2, y = H / 2 - ch / 2;
  const inner = cw - 40;
  const bwR = Math.round((inner - 10) * 0.58), bwT = inner - 10 - bwR;
  const bh = 48, bY = y + ch - 38 - bh / 2;
  const retry = { x: x + 20, y: bY, w: bwR, h: bh };
  const title = { x: x + 20 + bwR + 10, y: bY, w: bwT, h: bh };
  return { cw, ch, x, y, retry, title, land };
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
function drawOverUI(){
  if(!G) return;
  const L = overLayout();
  ctx.fillStyle = 'rgba(20,14,40,0.52)'; ctx.fillRect(0, 0, W, H);
  fillRR(ctx, L.x, L.y + 5, L.cw, L.ch, 26, 'rgba(20,12,30,0.35)');
  fillRR(ctx, L.x, L.y, L.cw, L.ch, 26, '#fffaf2', '#ffffff', 3);
  const cx = W / 2;
  // header
  const ts = clamp(L.cw * 0.125, 26, 38);
  const titleY = L.y + L.ch * 0.105;
  const tg = ctx.createLinearGradient(0, titleY - ts * 0.5, 0, titleY + ts * 0.5);
  tg.addColorStop(0, '#ff6a4d'); tg.addColorStop(1, '#ff3d6e');
  drawText('게임 오버', cx, titleY, { size: ts, font: F_TITLE, fill: tg });
  let pillBottom = titleY + ts * 0.5;
  if(newBest){
    const py = titleY + ts * 0.42, pw = 118, ph = 22;
    fillRR(ctx, cx - pw/2, py, pw, ph, 11, '#ffe27a', '#ffffff', 1.5);
    drawText('★ 새 최고 기록!', cx, py + ph/2 + 1, { size: 12.5, font: F_TITLE, fill: '#a3560a' });
    pillBottom = py + ph;
  }
  const labelY = Math.max(L.y + L.ch * 0.245, pillBottom + 14);
  drawText('최종 점수', cx, labelY, { size: 12.5, weight: 700, font: F_UI, fill: '#8b7b64' });
  const ss = clamp(L.cw * 0.19, 40, 62);
  const scoreY = labelY + 16 + ss * 0.5;
  drawText(fmt(G.score), cx, scoreY, { size: ss, font: F_TITLE, fill: '#1b3557', stroke: 'rgba(255,255,255,0.9)', strokeW: 4 });
  // stats row
  const sy = scoreY + ss * 0.5 + 30;
  const cols = [['최고 점수', fmt(best)], ['최대 콤보', String(G.maxCombo)], ['도달 웨이브', String(G.wave)]];
  const colW = (L.cw - 40) / 3;
  for(let i=0;i<3;i++){
    const x = L.x + 20 + colW * i + colW / 2;
    drawText(cols[i][1], x, sy, { size: 19, font: F_TITLE, fill: '#2a4a6e' });
    drawText(cols[i][0], x, sy + 22, { size: 11.5, weight: 700, font: F_UI, fill: '#94867a' });
    if(i < 2){ ctx.strokeStyle = 'rgba(180,160,130,0.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L.x + 20 + colW * (i + 1), sy - 12); ctx.lineTo(L.x + 20 + colW * (i + 1), sy + 26); ctx.stroke(); }
  }
  // buttons
  const r = L.retry, t = L.title;
  fillRR(ctx, r.x, r.y + 3, r.w, r.h, 16, 'rgba(120,30,40,0.25)');
  const bg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  bg.addColorStop(0, '#ff9a45'); bg.addColorStop(1, '#ff4d6d');
  fillRR(ctx, r.x, r.y, r.w, r.h, 16, bg, '#ffffff', 2.5);
  drawText('다시 도전', r.x + r.w/2, r.y + r.h/2 + 1, { size: 19, font: F_TITLE, fill: '#ffffff' });
  fillRR(ctx, t.x, t.y, t.w, t.h, 16, '#eef4fb', '#d7e5f5', 1.5);
  drawText('타이틀', t.x + t.w/2, t.y + t.h/2 + 1, { size: 17, font: F_TITLE, fill: '#35506f' });
}
function drawPauseUI(){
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
  const sx = shake > 0 ? (Math.random() * 2 - 1) * shake : 0;
  const sy = shake > 0 ? (Math.random() * 2 - 1) * shake : 0;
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
  ctx.translate(sx, sy);
  drawFeverAtmosphere();
  drawPetals();
  if(state === 'title'){
    drawAttract();
  } else if(G){
    drawWorld();
  }
  ctx.restore();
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
    if(state === 'over') drawOverUI();
    else if(state === 'paused') drawPauseUI();
  }
}

/* ───────────────────────────── input ───────────────────────────── */
function pt(e){ return { x: e.clientX, y: e.clientY }; }
function inRect(p, r){ return !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
function inCircle(p, c){ if(!c) return false; const dx = p.x - c.x, dy = p.y - c.y; const rr2 = (c.hit || c.r); return dx*dx + dy*dy <= rr2*rr2; }

function onDown(e){
  if(e.cancelable) e.preventDefault();
  if(e.pointerType === 'touch') touchMode = true;
  unlockAudio();
  audioClock = performance.now();
  const p = pt(e);
  if(state === 'title'){
    if(inCircle(p, ui.muteTitle)){ toggleMute(); sfx('ui'); return; }
    const L = titleLayout();
    if(inRect(p, L.start)){ sfx('ui'); startGame(); return; }
    return;
  }
  if(state === 'playing'){
    if(!G || G.dying > 0) return;
    if(inCircle(p, ui.muteGame)){ toggleMute(); return; }
    if(inCircle(p, ui.pause)){ sfx('ui'); togglePause(); return; }
    if(swipe) return;
    const now = performance.now() / 1000;
    swipe = { id: e.pointerId, pts: [{ x: p.x, y: p.y, t: now }], lastT: now, lastWhoosh: 0, sliceCount: 0, bossHit: false, started: false };
    try{ cv.setPointerCapture(e.pointerId); }catch(_){}
    return;
  }
  if(state === 'paused'){
    const L = pauseLayout();
    if(inRect(p, L.resume)){ sfx('ui'); togglePause(); return; }
    if(inRect(p, L.title)){ sfx('ui'); goTitle(); return; }
    return;
  }
  if(state === 'over'){
    const L = overLayout();
    if(inRect(p, L.retry)){ sfx('ui'); startGame(); return; }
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
  for(let k=0;k<evs.length;k++){
    const ev = evs[k];
    const p = { x: ev.clientX, y: ev.clientY };
    const last = swipe.pts[swipe.pts.length - 1];
    if(!last) continue;
    const dx = p.x - last.x, dy = p.y - last.y;
    const dist = Math.hypot(dx, dy);
    if(dist < 1.1) continue;
    const np = { x: p.x, y: p.y, t: now };
    swipe.pts.push(np);
    if(swipe.pts.length > 22) swipe.pts.shift();
    if(Math.random() < 0.45) addTrailSpark(p.x, p.y);
    testSlice(last.x, last.y, p.x, p.y, now);
  }
}
function onUp(e){
  if(!swipe || e.pointerId !== swipe.id) return;
  if(swipe.pts.length > 1){
    trails.push({ pts: swipe.pts.slice(), endT: performance.now() / 1000 });
    if(trails.length > 3) trails.shift();
  }
  swipe = null;
}
function addTrailSpark(x, y){
  if(sparks.length >= (lowFx ? 110 : 170)) return;
  const hot = (G && G.feverT > 0);
  const slow = G && G.slowT > 0;
  sparks.push({
    x, y, vx: rnd(-90, 90), vy: rnd(-90, 90),
    life: rnd(0.14, 0.3), max: 0.3, size: rnd(1.4, 2.8) * (U / 390),
    color: hot ? '#ffe27a' : (slow ? '#d6c8ff' : '#b8f4ff'), grav: 40
  });
}
function testSlice(x1, y1, x2, y2, now){
  if(!swipe || !G || G.dying > 0) return;
  const dx = x2 - x1, dy = y2 - y1;
  const segLen = Math.hypot(dx, dy);
  const dtms = Math.max(4, (now - swipe.lastT) * 1000);
  const speed = segLen / dtms;   // px per ms
  swipe.lastT = now;
  if(speed < 0.14) return;
  if(!swipe.started){
    swipe.started = true;
    sfx('whoosh', 0.95);
  } else if(now - swipe.lastWhoosh > 0.17){
    swipe.lastWhoosh = now;
    sfx('whoosh', 0.5);
  }
  const ang = Math.atan2(dy, dx);
  const list = G.targets;
  for(let i=0;i<list.length;i++){
    const t = list[i];
    if(t.dead) continue;
    const rr2 = t.r * (t.kind === 'bomb' ? 0.82 : 0.94);
    if(segCircle(x1, y1, x2, y2, t.x, t.y, rr2)){
      if(t.kind === 'bomb') hitBomb(t, ang, x2, y2);
      else if(t.kind === 'item') collectItem(t, ang, x2, y2);
      else sliceTarget(t, ang, x2, y2, false);
    }
  }
  if(G.boss && !swipe.bossHit && G.boss.entering <= 0){
    const b = G.boss;
    if(segCircle(x1, y1, x2, y2, b.x, b.y, b.r * 0.92)){
      swipe.bossHit = true;
      hitBoss(1, x2, y2);
    }
  }
}
function onKey(e){
  if(e.key === 'Enter' || e.key === ' '){
    if(state === 'title'){ unlockAudio(); startGame(); e.preventDefault(); }
    else if(state === 'over'){ unlockAudio(); startGame(); e.preventDefault(); }
  } else if(e.key === 'Escape' || e.key === 'p' || e.key === 'P'){
    if(state === 'playing' || state === 'paused') togglePause();
  } else if(e.key === 'm' || e.key === 'M'){
    unlockAudio(); toggleMute();
  }
}
function onVisibility(){
  if(document.hidden){
    if(state === 'playing' && G && G.dying <= 0){ state = 'paused'; swipe = null; }
    pauseAudioForHide();
  } else {
    lastNow = performance.now();
    if(state === 'playing') resumeAudioFromHide();
  }
}

/* ───────────────────────────── main loop & boot ───────────────────────────── */
function frame(nowMs){
  rafId = requestAnimationFrame(frame);
  let rawDt = (nowMs - lastNow) / 1000;
  if(!(rawDt > 0)) rawDt = 0.016;
  if(rawDt > 0.05) rawDt = 0.05;
  lastNow = nowMs;
  timeNow = nowMs / 1000;
  audioClock = nowMs;
  // fps sampler (0.5s window)
  _fpsFrames++; _fpsAcc += rawDt;
  if(_fpsAcc >= 0.5){ fps = _fpsFrames / _fpsAcc; _fpsFrames = 0; _fpsAcc = 0; }
  update(rawDt);
  render();
}
function boot(){
  best = parseInt(readStr('blade_best') || '0', 10) || 0;
  resize();
  initPetals();
  computeHudUI();
  initAudio();
  attractT = 0.4;
  loadGameFonts(function(){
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
window.addEventListener('orientationchange', function(){ setTimeout(resize, 120); });
window.addEventListener('keydown', onKey);
document.addEventListener('visibilitychange', onVisibility);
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
  get feverT(){ return G ? G.feverT : 0; },
  get feverGauge(){ return G ? G.feverGauge : 0; },
  get feverFade(){ return feverFade; },
  get shieldT(){ return G ? G.shieldT : 0; },
  get doubleT(){ return G ? G.doubleT : 0; },
  get slowT(){ return G ? G.slowT : 0; },
  get banner(){ return banner ? { text: banner.text, sub: banner.sub, t: banner.t, dur: banner.dur } : null; },
  get targets(){ return G ? G.targets.filter(function(t){ return !t.dead; }).map(function(t){ return { type: t.type, kind: t.kind, sub: t.sub, x: t.x, y: t.y, r: t.r, wave: t.wave, still: !!t.still }; }) : []; },
  get boss(){ return G && G.boss ? { variant: G.boss.variant, hp: G.boss.hp, maxHp: G.boss.maxHp, t: G.boss.t, maxT: G.boss.maxT, x: G.boss.x, y: G.boss.y, r: G.boss.r, entering: G.boss.entering } : null; },
  get halves(){ return halves.length; },
  get drops(){ return drops.length; },
  get sparks(){ return sparks.length; },
  get fps(){ return Math.round(fps * 10) / 10; },
  get width(){ return W; },
  get height(){ return H; },
  get dpr(){ return DPR; },
  get lowFx(){ return lowFx; },
  get muted(){ return muted; },
  get ui(){ return { muteTitle: ui.muteTitle, muteGame: ui.muteGame, pause: ui.pause, start: titleLayout().start, retry: overLayout().retry, titleBtn: overLayout().title, pauseResume: pauseLayout().resume, pauseTitle: pauseLayout().title }; },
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
  qaItem: function(sub){ return G ? launchItem(sub) : null; },
  qaFever: function(){ if(G) triggerFever(); },
  qaHitBoss: function(n, px, py){ if(G && G.boss) hitBoss(n || 1, px, py); },
  qaBossTime: function(t){ if(G && G.boss) G.boss.t = t; },
  qaKill: function(){ if(G && G.lives > 0){ G.lives = 0; G.dying = 0.15; } },
  qaSkipDying: function(){ if(G) G.dying = 0.02; },
  qaSetScore: function(n){ if(G) G.score = n; }
};

boot();
})();
