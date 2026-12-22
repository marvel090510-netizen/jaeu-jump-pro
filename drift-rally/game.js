/* ═══════════════════════════════════════════════════════════════════════
   드리프트 랠리 🏎️  —  ARCADE DRIFT RACING
   Single-canvas racing game: 3 circuits × 3 laps, drift mini-turbo, rivals AI
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';

/* ───────────── basic utils ───────────── */
const TAU = Math.PI * 2;
const PI = Math.PI;
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sign = (v) => v < 0 ? -1 : (v > 0 ? 1 : 0);
function angDiff(a, b){ let d = (b - a) % TAU; if(d > PI) d -= TAU; if(d < -PI) d += TAU; return d; }
function angLerp(a, b, t){ return a + angDiff(a, b) * t; }
function wrapAngle(a){ a = a % TAU; if(a > PI) a -= TAU; if(a < -PI) a += TAU; return a; }
function mulberry32(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function fmtTime(ms){
  if(ms == null || !isFinite(ms) || ms <= 0) return '--:--.--';
  const t = Math.max(0, Math.round(ms));
  const m = Math.floor(t / 60000), s = Math.floor(t % 60000 / 1000), c = Math.floor(t % 1000 / 10);
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + (c < 10 ? '0' : '') + c;
}
function fmtTimeShort(ms){ // 0:23.45
  if(ms == null || !isFinite(ms) || ms <= 0) return '-:--.--';
  const t = Math.round(ms); const m = Math.floor(t/60000), s = Math.floor(t%60000/1000), c = Math.floor(t%1000/10);
  return m + ':' + (s<10?'0':'') + s + '.' + (c<10?'0':'') + c;
}
const store = {
  get(k, d){ try{ const v = localStorage.getItem('drift-rally.' + k); return v == null ? d : v; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('drift-rally.' + k, String(v)); }catch(e){} }
};
function rr(c, x, y, w, h, r){
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath();
  c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r);
  c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r);
  c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r);
  c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath();
}

/* ───────────── canvas & sizing ───────────── */
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d', { alpha: false });
const VV = window.visualViewport;
let W = 844, H = 390, DPR = 1, portrait = false, touchUI = false;
let safeT = 0, safeB = 0;
const satEl = document.getElementById('sat'), sabEl = document.getElementById('sab');
let layoutDirty = true;
function readViewport(){
  let w = (VV && VV.width) ? VV.width : (window.innerWidth || document.documentElement.clientWidth || 844);
  let h = (VV && VV.height) ? VV.height : (window.innerHeight || document.documentElement.clientHeight || 390);
  return { w: Math.max(240, Math.round(w)), h: Math.max(240, Math.round(h)) };
}
function resize(){
  const s = readViewport();
  W = s.w; H = s.h;
  DPR = Math.min(window.devicePixelRatio || 1, (W * H > 420000 ? 1.25 : 1.5));
  cv.width = Math.max(1, Math.round(W * DPR));
  cv.height = Math.max(1, Math.round(H * DPR));
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  portrait = W < H * 0.86;
  try{ safeT = satEl.offsetHeight || 0; safeB = sabEl.offsetHeight || 0; }catch(e){}
  layoutDirty = true;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low';
}
function refreshTouchFlag(){
  let coarse = false;
  try{ coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; }catch(e){}
  touchUI = !!(coarse || ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0);
}
window.addEventListener('resize', resize, { passive: true });
window.addEventListener('orientationchange', function(){ setTimeout(resize, 60); setTimeout(resize, 320); });
if(VV){ VV.addEventListener('resize', resize, { passive: true }); VV.addEventListener('scroll', resize, { passive: true }); }
document.addEventListener('gesturestart', function(e){ try{ e.preventDefault(); }catch(_){} });
document.addEventListener('dblclick', function(e){ try{ e.preventDefault(); }catch(_){} }, { passive: false });
document.addEventListener('contextmenu', function(e){ try{ e.preventDefault(); }catch(_){} });
document.addEventListener('touchmove', function(e){ if(e.cancelable) e.preventDefault(); }, { passive: false });

/* ───────────── assets ───────────── */
const ASSET_SRC = {
  'car-player': 'assets/car-player.png', 'car-rival1': 'assets/car-rival1.png', 'car-rival2': 'assets/car-rival2.png', 'car-rival3': 'assets/car-rival3.png',
  'prop-palm': 'assets/prop-palm.png', 'prop-tree': 'assets/prop-tree.png', 'prop-building': 'assets/prop-building.png', 'prop-tires': 'assets/prop-tires.png',
  'item-oil': 'assets/item-oil.png', 'item-boost': 'assets/item-boost.png', 'flag-checker': 'assets/flag-checker.png', 'pad-boost': 'assets/pad-boost.png',
  'fx-smoke': 'assets/fx-smoke.png', 'fx-flame': 'assets/fx-flame.png', 'fx-spark': 'assets/fx-spark.png',
  'ground-coast': 'assets/ground-coast.jpg', 'ground-city': 'assets/ground-city.jpg', 'ground-autumn': 'assets/ground-autumn.jpg', 'road': 'assets/road.jpg',
  'keyart': 'assets/keyart.jpg', 'circuit-coast': 'assets/circuit-coast.jpg', 'circuit-city': 'assets/circuit-city.jpg', 'circuit-autumn': 'assets/circuit-autumn.jpg'
};
const IMG = {};
let assetsReady = false, fontsReady = false, bootReady = false;
function loadAssets(){
  const keys = Object.keys(ASSET_SRC);
  let left = keys.length;
  return new Promise(function(res){
    keys.forEach(function(k){
      const im = new Image();
      im.onload = function(){ left--; if(left <= 0) res(); };
      im.onerror = function(){ left--; if(left <= 0) res(); };
      im.src = ASSET_SRC[k];
      IMG[k] = im;
    });
    setTimeout(res, 5000);
  });
}
function loadFonts(){
  return new Promise(function(res){
    let done = false; const fin = function(){ if(!done){ done = true; res(); } };
    try{
      if(document.fonts && document.fonts.load){
        Promise.all([
          document.fonts.load('400 40px "DRTitle"', '드리프트 랠리 START 터보'),
          document.fonts.load('400 30px "DRUI"', '드리프트 랠리 서킷 선택'),
          document.fonts.load('700 20px "DRPix"', '0123 LAP')
        ]).then(function(){ return document.fonts.ready; }).then(fin, fin);
      } else fin();
    }catch(e){ fin(); }
    setTimeout(fin, 1500);
  });
}

/* ───────────── input ───────────── */
const keys = Object.create(null);
const uiButtons = [];         // rebuilt by UI draw each frame: {id,x,y,w,h}
let uiButtonsLock = false;
const pointers = new Map();   // pointerId -> {x,y,role,side}
let touchState = { left:false, right:false, drift:false, brake:false };
function setUiButtons(list){
  if(list === uiButtons) return;
  uiButtons.length = 0;
  for(let i = 0; i < list.length; i++) uiButtons.push(list[i]);
}
function uiHit(x, y){
  for(let i = uiButtons.length - 1; i >= 0; i--){
    const b = uiButtons[i];
    if(b.r){ const dx = x - b.x, dy = y - b.y; if(dx*dx + dy*dy <= b.r*b.r) return b.id; }
    else if(x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}
function evPos(e){
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / (r.width || W)), y: (e.clientY - r.top) * (H / (r.height || H)) };
}
function recomputeTouchState(){
  let l = false, r = false, d = false, b = false;
  pointers.forEach(function(p){
    if(p.role === 'steer'){ if(p.side < 0) l = true; else r = true; }
    else if(p.role === 'drift') d = true;
    else if(p.role === 'brake') b = true;
  });
  touchState.left = l; touchState.right = r; touchState.drift = d; touchState.brake = b;
}
function onPointerDown(e){
  try{ e.preventDefault(); }catch(_){}
  ensureAudio();
  if(!bootReady) return;
  const p = evPos(e);
  const id = uiHit(p.x, p.y);
  if(id){ pointers.set(e.pointerId, { x: p.x, y: p.y, role: 'ui' }); uiAction(id); return; }
  if(gameState === 'race' || gameState === 'countdown'){
    if(touchUI && L && L.touch){
      const T = L.touch;
      // DRIFT button
      let dx = p.x - T.drift.x, dy = p.y - T.drift.y;
      if(dx*dx + dy*dy <= T.drift.r * T.drift.r * 1.35){ pointers.set(e.pointerId, { x: p.x, y: p.y, role: 'drift' }); recomputeTouchState(); return; }
      dx = p.x - T.brake.x; dy = p.y - T.brake.y;
      if(dx*dx + dy*dy <= T.brake.r * T.brake.r * 1.6){ pointers.set(e.pointerId, { x: p.x, y: p.y, role: 'brake' }); recomputeTouchState(); return; }
      if(p.x < W * 0.46 && p.y > H * 0.34){
        const side = p.x < (T.left.x + T.right.x) / 2 ? -1 : 1;
        pointers.set(e.pointerId, { x: p.x, y: p.y, role: 'steer', side: side });
        recomputeTouchState(); return;
      }
    }
  }
  pointers.set(e.pointerId, { x: p.x, y: p.y, role: 'none' });
}
function onPointerMove(e){
  const pt = pointers.get(e.pointerId);
  if(!pt) return;
  const p = evPos(e);
  pt.x = p.x; pt.y = p.y;
  if(pt.role === 'steer' && L && L.touch){
    const mid = (L.touch.left.x + L.touch.right.x) / 2;
    const side = p.x < mid ? -1 : 1;
    if(side !== pt.side){ pt.side = side; recomputeTouchState(); }
  }
}
function onPointerUp(e){
  if(pointers.has(e.pointerId)){ pointers.delete(e.pointerId); recomputeTouchState(); }
}
window.addEventListener('pointerdown', onPointerDown, { passive: false });
window.addEventListener('pointermove', onPointerMove, { passive: true });
window.addEventListener('pointerup', onPointerUp, { passive: true });
window.addEventListener('pointercancel', onPointerUp, { passive: true });

const KEY_BLOCK = { ArrowLeft:1, ArrowRight:1, ArrowUp:1, ArrowDown:1, Space:1, KeyA:1, KeyD:1, KeyW:1, KeyS:1 };
window.addEventListener('keydown', function(e){
  if(e.repeat){ if(KEY_BLOCK[e.code]) e.preventDefault(); return; }
  if(KEY_BLOCK[e.code]) e.preventDefault();
  keys[e.code] = true;
  ensureAudio();
  if(!bootReady) return;
  if(e.code === 'KeyM'){ uiAction('mute'); return; }
  if(e.code === 'KeyF'){ uiAction('fullscreen'); return; }
  if(gameState === 'title'){
    if(e.code === 'Enter' || e.code === 'Space'){ uiAction('start'); return; }
    if(e.code === 'ArrowLeft'){ uiAction('pick-prev'); return; }
    if(e.code === 'ArrowRight'){ uiAction('pick-next'); return; }
  } else if(gameState === 'race'){
    if(e.code === 'Escape' || e.code === 'KeyP'){ uiAction('pause'); return; }
  } else if(gameState === 'countdown'){
    if(e.code === 'Escape' || e.code === 'KeyP'){ uiAction('pause'); return; }
  } else if(gameState === 'paused'){
    if(e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Enter'){ uiAction('resume'); return; }
  } else if(gameState === 'results'){
    if(e.code === 'Enter'){ uiAction('retry'); return; }
    if(e.code === 'Escape'){ uiAction('title'); return; }
  }
});
window.addEventListener('keyup', function(e){ keys[e.code] = false; });
window.addEventListener('blur', function(){ for(const k in keys) keys[k] = false; pointers.clear(); recomputeTouchState(); });

const input = { left: false, right: false, drift: false, brake: false };
function readInput(){
  if(AUTO.on && race && (gameState === 'race' || gameState === 'countdown')){ autopilotStep(); return; }
  input.left = !!(keys['ArrowLeft'] || keys['KeyA']) || touchState.left;
  input.right = !!(keys['ArrowRight'] || keys['KeyD']) || touchState.right;
  input.brake = !!(keys['ArrowDown'] || keys['KeyS']) || touchState.brake;
  input.drift = !!(keys['Space'] || keys['ShiftLeft'] || keys['KeyJ']) || touchState.drift;
}

/* ───────────── main loop ───────────── */
let lastT = 0, frameNo = 0;
let fpsAvg = 60, fpsFrames = 0, fpsAcc = 0, fpsWorst = 0, fpsCur = 0, lastFrameDt = 0;
let pausedByHide = false;
function loop(now){
  requestAnimationFrame(loop);
  if(!lastT) lastT = now;
  let dt = (now - lastT) / 1000; lastT = now;
  if(dt > 0.1) dt = 0.1;
  if(dt <= 0) dt = 0.0001;
  lastFrameDt = dt; fpsCur = 1 / dt;
  if(dt < 0.12){ fpsAcc += dt; fpsFrames++; if(dt > fpsWorst) fpsWorst = dt; if(fpsAcc >= 0.5){ fpsAvg = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; } }
  frameNo++;
  if(layoutDirty){ layoutDirty = false; computeLayout(); mkOverlays(); }
  readInput();
  update(dt);
  uiButtons.length = 0;
  render();
}
document.addEventListener('visibilitychange', function(){
  if(document.hidden){ if(gameState === 'race' || gameState === 'countdown'){ pausedByHide = true; uiAction('pause'); } audioHidden(true); }
  else { audioHidden(false); }
});

/* boot */
resize();
refreshTouchFlag();
window.addEventListener('resize', refreshTouchFlag, { passive: true });
loadAssets().then(function(){
  return loadFonts();
}).then(function(){
  assetsReady = true; fontsReady = true; bootReady = true;
  onBootReady();
});
requestAnimationFrame(loop);
/* ═══════════════════════════════════════════════════════════════════════
   AUDIO — every sound is synthesized in JS into Float32 buffers.
   WebAudio path: AudioBufferSourceNode.start(0) → 0 ms latency, no downloads.
   Element path : <audio> files in sfx/*.m4a for WKWebViews without AudioContext.
   ═══════════════════════════════════════════════════════════════════════ */
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function sfxAddNote(data, sr, start, dur, f0, amp, type, opt){
  opt = opt || {};
  const i0 = Math.floor(start * sr), n = Math.floor(dur * sr);
  if(i0 >= data.length) return;
  const a = opt.a != null ? opt.a : 0.004, dec = opt.dec != null ? opt.dec : 2.5, sus = opt.sus != null ? opt.sus : 0;
  const rel = opt.rel != null ? opt.rel : 0.02, vib = opt.vib || 0, vibF = opt.vibF || 6, f1 = opt.f1;
  let ph = opt.ph || 0; const ds = 1 / sr;
  for(let i = 0; i < n && i0 + i < data.length; i++){
    const t = i * ds;
    let f = f1 != null ? f0 + (f1 - f0) * (i / n) : f0;
    if(vib) f *= 1 + vib * Math.sin(TAU * vibF * t);
    ph += f * ds; const p = ph - Math.floor(ph);
    let s;
    if(type === 'sine') s = Math.sin(TAU * p);
    else if(type === 'square') s = (p < 0.5 ? 1 : -1) * 0.7;
    else if(type === 'saw') s = (2 * p - 1) * 0.8;
    else if(type === 'tri') s = (p < 0.5 ? 4 * p - 1 : 3 - 4 * p);
    else s = Math.sin(TAU * p);
    let e = Math.min(1, t / a);
    if(dec > 0) e *= (sus + (1 - sus) * Math.exp(-t * dec));
    const remain = dur - t; if(remain < rel) e *= Math.max(0, remain / rel);
    data[i0 + i] += s * amp * e;
  }
}
function sfxAddNoise(data, sr, start, dur, amp, opt){
  opt = opt || {};
  const i0 = Math.floor(start * sr), n = Math.floor(dur * sr);
  const a = opt.a != null ? opt.a : 0.002, dec = opt.dec != null ? opt.dec : 18;
  const cut = opt.lp != null ? opt.lp : 1; const hp = !!opt.hp;
  const rnd = mulberry32((opt.seed || 1337) + Math.floor(start * 991));
  let lp = 0;
  for(let i = 0; i < n && i0 + i < data.length; i++){
    const t = i / sr; const w = rnd() * 2 - 1;
    lp += (w - lp) * cut;
    const s = hp ? (w - lp) : lp;
    let e = Math.min(1, t / a) * Math.exp(-t * dec);
    const remain = dur - t; if(remain < 0.008) e *= Math.max(0, remain / 0.008);
    data[i0 + i] += s * amp * e;
  }
}
function sfxNormalize(d, peak){
  let m = 0; for(let i = 0; i < d.length; i++){ const v = Math.abs(d[i]); if(v > m) m = v; }
  if(m > 0){ const k = peak / m; for(let i = 0; i < d.length; i++) d[i] *= k; }
  return d;
}
function sfxSoftClip(d){
  for(let i = 0; i < d.length; i++){ const v = d[i]; d[i] = v / (1 + Math.abs(v) * 0.45); }
  return d;
}

function synthBuf(name, sr){
  const B = 128 / 60; // 128 BPM beat
  let d, n;
  switch(name){
    case 'bgm': {
      const dur = 15.0; n = Math.floor(dur * sr); d = new Float32Array(n);
      const roots = [45, 41, 48, 43, 45, 41, 48, 43]; // Am F C G ×2 (bar roots)
      const triads = [[69,72,76],[65,69,72],[72,76,79],[67,71,74],[69,72,76],[65,69,72],[72,76,79],[67,71,74]];
      for(let bar = 0; bar < 8; bar++){
        const t0 = bar * 4 * B; const r = roots[bar];
        // drums
        for(let beat = 0; beat < 4; beat++){
          const tb = t0 + beat * B;
          // kick: four on the floor with syncopation
          for(const off of [0, 0.5]){
            if(off === 0.5 && !(beat === 1 || beat === 3)) continue;
            sfxAddNote(d, sr, tb + off * B, 0.24, 150, 0.85, 'sine', { f1: 44, dec: 14, a: 0.002 });
            sfxAddNoise(d, sr, tb + off * B, 0.035, 0.10, { dec: 60, lp: 0.5 });
          }
          if(beat === 1 || beat === 3){
            sfxAddNoise(d, sr, tb, 0.16, 0.30, { dec: 26, lp: 0.85, seed: 7 + beat });
            sfxAddNote(d, sr, tb, 0.09, 190, 0.14, 'tri', { f1: 120, dec: 26 });
          }
        }
        for(let e8 = 0; e8 < 8; e8++){
          const te = t0 + e8 * 0.5 * B;
          // hats
          sfxAddNoise(d, sr, te, e8 % 2 === 0 ? 0.045 : 0.028, e8 % 2 === 0 ? 0.12 : 0.075, { dec: 75, hp: true, lp: 0.92, a: 0.001, seed: 40 + e8 });
          // bass line
          const bassM = [0, 0, 12, 0, 0, 7, 0, 12][e8];
          sfxAddNote(d, sr, te, 0.21, mtof(r + bassM - 12), 0.30, 'saw', { dec: 7, a: 0.004, sus: 0.15 });
          sfxAddNote(d, sr, te, 0.19, mtof(r + bassM - 12) * 0.5, 0.30, 'square', { dec: 8, a: 0.004, sus: 0.1 });
        }
        // chord stabs on off-beats
        const tr = triads[bar];
        for(const ob of [0.5, 1.5, 2.5, 3.5]){
          for(let k = 0; k < 3; k++) sfxAddNote(d, sr, t0 + ob * B, 0.12, mtof(tr[k]), 0.060, 'saw', { dec: 14, a: 0.003 });
        }
      }
      // lead melody (bars 1-4, repeated)
      const mel = [
        [0,0.5,76],[0.5,0.5,81],[1,0.5,79],[1.5,0.5,76],[2,1,74],[3,0.5,76],[3.5,0.5,79],
        [4,0.5,77],[4.5,0.5,81],[5,0.5,79],[5.5,0.5,77],[6,1,76],[7,0.5,74],[7.5,0.5,76],
        [8,0.5,79],[8.5,0.5,84],[9,0.5,83],[9.5,0.5,79],[10,1,76],[11,0.5,79],[11.5,0.5,81],
        [12,0.5,83],[12.5,0.5,86],[13,0.5,83],[13.5,0.5,81],[14,1,79],[15,0.5,76],[15.5,0.5,74]
      ];
      for(let rep = 0; rep < 2; rep++){
        const base = rep * 16 * B;
        for(const m of mel){
          const dur = m[1] * B * 0.92;
          sfxAddNote(d, sr, base + m[0] * B, dur, mtof(m[2] + (rep ? 0 : 0)), 0.155, 'square', { dec: 2.2, sus: 0.35, vib: 0.004, vibF: 6.5, a: 0.006 });
          sfxAddNote(d, sr, base + m[0] * B, dur, mtof(m[2] + 12), 0.055, 'saw', { dec: 3.0, sus: 0.2, a: 0.006 });
        }
      }
      sfxSoftClip(d); sfxNormalize(d, 0.88);
      return d;
    }
    case 'engine': {
      n = Math.floor(1.0 * sr); d = new Float32Array(n);
      for(let i = 0; i < n; i++){
        const t = i / sr; let s = 0.45 * Math.sin(TAU * 30 * t);
        for(let k = 1; k <= 14; k++) s += Math.sin(TAU * 60 * k * t + k * 0.37) / Math.pow(k, 0.78);
        s *= 0.86 + 0.14 * Math.sin(TAU * 5 * t);
        d[i] = s;
      }
      sfxSoftClip(d); sfxNormalize(d, 0.82);
      return d;
    }
    case 'skid': {
      n = Math.floor(1.0 * sr); d = new Float32Array(n);
      // RBJ bandpass at 1750 Hz, Q 1.6
      const w0 = TAU * 1750 / sr, alpha = Math.sin(w0) / (2 * 1.6), cw = Math.cos(w0);
      const b0 = alpha, b1 = 0, b2 = -alpha, a0 = 1 + alpha, a1 = -2 * cw, a2 = 1 - alpha;
      const rnd = mulberry32(4242); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for(let i = 0; i < n; i++){
        const t = i / sr; const w = rnd() * 2 - 1;
        const y = (b0 * w + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
        x2 = x1; x1 = w; y2 = y1; y1 = y;
        const sq = (0.72 + 0.28 * Math.sin(TAU * 23 * t));
        d[i] = y * sq * 1.6 + 0.06 * Math.sin(TAU * 875 * t) * sq;
      }
      sfxSoftClip(d); sfxNormalize(d, 0.8);
      return d;
    }
    case 'turbo': {
      d = new Float32Array(Math.floor(0.62 * sr));
      sfxAddNote(d, sr, 0, 0.30, 170, 0.22, 'saw', { f1: 760, dec: 4, a: 0.01 });
      sfxAddNoise(d, sr, 0.04, 0.56, 0.42, { dec: 7, lp: 0.55, hp: true, seed: 21 });
      sfxAddNoise(d, sr, 0.02, 0.2, 0.25, { dec: 14, lp: 0.4 });
      sfxAddNote(d, sr, 0.50, 0.10, 520, 0.34, 'sine', { f1: 1300, dec: 22, a: 0.003 });
      sfxSoftClip(d); return sfxNormalize(d, 0.85);
    }
    case 'nitro': {
      d = new Float32Array(Math.floor(1.0 * sr));
      sfxAddNote(d, sr, 0, 0.5, 120, 0.26, 'saw', { f1: 980, dec: 3, a: 0.012 });
      sfxAddNoise(d, sr, 0.04, 0.92, 0.5, { dec: 4.5, lp: 0.5, hp: true, seed: 77 });
      sfxAddNote(d, sr, 0, 0.5, 70, 0.6, 'sine', { f1: 42, dec: 5, a: 0.01 });
      sfxAddNote(d, sr, 0.78, 0.14, 620, 0.32, 'sine', { f1: 1500, dec: 20 });
      sfxSoftClip(d); return sfxNormalize(d, 0.88);
    }
    case 'crash': {
      d = new Float32Array(Math.floor(0.42 * sr));
      sfxAddNoise(d, sr, 0, 0.4, 0.9, { dec: 11, lp: 0.22, seed: 5 });
      sfxAddNoise(d, sr, 0, 0.12, 0.5, { dec: 26, lp: 0.7, seed: 9 });
      sfxAddNote(d, sr, 0, 0.32, 135, 0.8, 'sine', { f1: 42, dec: 10, a: 0.002 });
      sfxSoftClip(d); return sfxNormalize(d, 0.9);
    }
    case 'wall': {
      d = new Float32Array(Math.floor(0.2 * sr));
      sfxAddNoise(d, sr, 0, 0.18, 0.7, { dec: 20, lp: 0.18, seed: 15 });
      sfxAddNote(d, sr, 0, 0.16, 105, 0.6, 'sine', { f1: 48, dec: 16 });
      sfxSoftClip(d); return sfxNormalize(d, 0.85);
    }
    case 'countdown': {
      d = new Float32Array(Math.floor(0.22 * sr));
      sfxAddNote(d, sr, 0, 0.2, 554, 0.45, 'square', { dec: 3.5, sus: 0.3, a: 0.003 });
      sfxAddNote(d, sr, 0, 0.2, 1108, 0.18, 'sine', { dec: 4.5 });
      sfxNormalize(d, 0.8); return d;
    }
    case 'go': {
      d = new Float32Array(Math.floor(0.55 * sr));
      sfxAddNote(d, sr, 0, 0.5, 1108, 0.42, 'square', { dec: 3, sus: 0.25, a: 0.003 });
      sfxAddNote(d, sr, 0, 0.5, 554, 0.26, 'saw', { dec: 3.5, sus: 0.2 });
      sfxAddNote(d, sr, 0, 0.5, 1662, 0.18, 'sine', { dec: 4 });
      sfxSoftClip(d); return sfxNormalize(d, 0.85);
    }
    case 'lap': {
      d = new Float32Array(Math.floor(0.6 * sr));
      sfxAddNote(d, sr, 0, 0.16, mtof(81), 0.36, 'square', { dec: 5, sus: 0.3 });
      sfxAddNote(d, sr, 0.14, 0.42, mtof(88), 0.4, 'square', { dec: 4, sus: 0.25 });
      sfxAddNote(d, sr, 0.14, 0.42, mtof(93), 0.2, 'sine', { dec: 5 });
      sfxNormalize(d, 0.8); return d;
    }
    case 'tierup': {
      d = new Float32Array(Math.floor(0.2 * sr));
      sfxAddNote(d, sr, 0, 0.16, 700, 0.38, 'sine', { f1: 1500, dec: 8, a: 0.003 });
      sfxAddNote(d, sr, 0, 0.16, 1400, 0.16, 'tri', { f1: 2400, dec: 8 });
      sfxNormalize(d, 0.8); return d;
    }
    case 'pickup': {
      d = new Float32Array(Math.floor(0.4 * sr));
      const ns = [84, 88, 91, 96];
      for(let i = 0; i < ns.length; i++) sfxAddNote(d, sr, i * 0.065, 0.16, mtof(ns[i]), 0.32, 'square', { dec: 6, sus: 0.25 });
      sfxAddNote(d, sr, 0.26, 0.14, mtof(100), 0.25, 'sine', { dec: 8 });
      sfxNormalize(d, 0.8); return d;
    }
    case 'oil': {
      d = new Float32Array(Math.floor(0.55 * sr));
      sfxAddNote(d, sr, 0, 0.5, 520, 0.42, 'sine', { f1: 130, dec: 2.5, vib: 0.14, vibF: 11, a: 0.01 });
      sfxAddNoise(d, sr, 0, 0.45, 0.25, { dec: 5, lp: 0.15, seed: 61 });
      sfxSoftClip(d); return sfxNormalize(d, 0.8);
    }
    case 'overtake': {
      d = new Float32Array(Math.floor(0.32 * sr));
      sfxAddNote(d, sr, 0, 0.24, 420, 0.3, 'saw', { f1: 980, dec: 5, a: 0.01 });
      sfxAddNoise(d, sr, 0.02, 0.26, 0.3, { dec: 12, hp: true, lp: 0.8, seed: 33 });
      sfxNormalize(d, 0.75); return d;
    }
    case 'ui': {
      d = new Float32Array(Math.floor(0.08 * sr));
      sfxAddNote(d, sr, 0, 0.07, 880, 0.4, 'square', { dec: 35, a: 0.002 });
      sfxAddNote(d, sr, 0, 0.07, 1320, 0.2, 'sine', { dec: 40 });
      sfxNormalize(d, 0.7); return d;
    }
    case 'finish': {
      d = new Float32Array(Math.floor(2.6 * sr));
      const mel = [[0,0.16,67],[0.17,0.16,72],[0.34,0.16,76],[0.51,0.16,79],[0.68,1.6,84]];
      for(const m of mel){
        sfxAddNote(d, sr, m[0], m[1] * 1.05, mtof(m[2]), 0.34, 'square', { dec: 2.4, sus: 0.4, vib: 0.005, vibF: 6 });
        sfxAddNote(d, sr, m[0], m[1] * 1.05, mtof(m[2] - 12), 0.2, 'saw', { dec: 2.8, sus: 0.35 });
      }
      for(const nm of [60, 64, 67, 72]) sfxAddNote(d, sr, 0.68, 1.7, mtof(nm), 0.085, 'saw', { dec: 1.4, sus: 0.4, a: 0.02 });
      for(let i = 0; i < 10; i++) sfxAddNoise(d, sr, 0.68 + i * 0.055, 0.07, 0.14 - i * 0.008, { dec: 30, lp: 0.8, seed: 90 + i });
      sfxAddNoise(d, sr, 0.68, 1.5, 0.10, { dec: 2.2, hp: true, lp: 0.9, seed: 99 });
      sfxSoftClip(d); return sfxNormalize(d, 0.88);
    }
    default: return new Float32Array(64);
  }
}

const AudioSys = (function(){
  const AC_CTOR = window.AudioContext || window.webkitAudioContext;
  const NAMES = ['turbo','nitro','crash','wall','countdown','go','lap','tierup','pickup','oil','overtake','ui','finish'];
  const LOOPS = ['bgm','engine','skid'];
  let actx = null, master = null, mode = null, wDead = false;
  let muted = false, unlocked = false, ready = false;
  const AB = {};            // AudioBuffers
  const SB = {};            // Float32Arrays (kept for export/debug)
  let bgmGain = null, bgmSrc = null, bgmOn = false, bgmVol = 0.36;
  let engGain = null, engFilter = null, engSrc = null, engOn = false;
  let skidGain = null, skidFilter = null, skidSrc = null;
  let engT = 0, engCur = 0, skidCur = 0, skidT = 0;
  let lastPlay = {};
  // element fallback
  const EL = {};            // name -> HTMLAudioElement (loops)
  let elUnlockList = null, elUnlockIdx = 0, elUnlocked = false;
  const EL_VOL = { turbo:.8, nitro:.9, crash:.95, wall:.8, countdown:.65, go:.75, lap:.75, tierup:.6, pickup:.75, oil:.7, overtake:.65, ui:.5, finish:.85 };
  const GAP = { ui:30, wall:70, crash:110, pickup:60, tierup:90, lap:120, overtake:150, turbo:120, nitro:150, oil:150, countdown:40, go:40, finish:300 };

  function ensure(){
    if(mode) { if(mode === 'webaudio' && actx && actx.state === 'suspended' && unlocked){ try{ actx.resume(); }catch(e){} } return; }
    muted = store.get('muted', '0') === '1';
    if(AC_CTOR && !wDead){
      try{
        actx = new AC_CTOR();
        mode = 'webaudio';
        master = actx.createGain(); master.gain.value = muted ? 0 : 0.85; master.connect(actx.destination);
        // loops
        bgmGain = actx.createGain(); bgmGain.gain.value = 0; bgmGain.connect(master);
        engFilter = actx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 900; engFilter.Q.value = 1.0;
        engGain = actx.createGain(); engGain.gain.value = 0; engFilter.connect(engGain); engGain.connect(master);
        skidFilter = actx.createBiquadFilter(); skidFilter.type = 'bandpass'; skidFilter.frequency.value = 1900; skidFilter.Q.value = 0.9;
        skidGain = actx.createGain(); skidGain.gain.value = 0; skidFilter.connect(skidGain); skidGain.connect(master);
        ready = true;
        // build short buffers right now, long ones on next tick
        const sr = actx.sampleRate;
        for(const nm of NAMES.concat(['engine','skid'])){
          const f = synthBuf(nm, sr); SB[nm] = f;
          const b = actx.createBuffer(1, f.length, sr); b.getChannelData(0).set(f); AB[nm] = b;
        }
        setTimeout(buildBgm, 40);
        setupLoopNodes();
      }catch(e){ wDead = true; actx = null; mode = null; initElement(); }
    } else {
      initElement();
    }
  }
  function buildBgm(){
    if(mode !== 'webaudio' || !actx || AB.bgm) return;
    try{
      const sr = actx.sampleRate; const f = synthBuf('bgm', sr); SB.bgm = f;
      const b = actx.createBuffer(1, f.length, sr); b.getChannelData(0).set(f); AB.bgm = b;
      if(bgmOn && !bgmSrc) startBgmSrc();
    }catch(e){}
  }
  function setupLoopNodes(){
    if(!actx) return;
    try{
      engSrc = actx.createBufferSource(); engSrc.buffer = AB.engine; engSrc.loop = true; engSrc.playbackRate.value = 1; engSrc.connect(engFilter); engSrc.start(0);
      skidSrc = actx.createBufferSource(); skidSrc.buffer = AB.skid; skidSrc.loop = true; skidSrc.playbackRate.value = 1; skidSrc.connect(skidFilter); skidSrc.start(0);
    }catch(e){}
  }
  function startBgmSrc(){
    if(mode !== 'webaudio' || !actx || !AB.bgm || bgmSrc) return;
    try{
      bgmSrc = actx.createBufferSource(); bgmSrc.buffer = AB.bgm; bgmSrc.loop = true;
      bgmSrc.connect(bgmGain); bgmSrc.start(0);
    }catch(e){}
  }
  function initElement(){
    mode = 'element'; ready = true;
    try{
      for(const nm of LOOPS.concat(NAMES)){
        const a = new Audio('sfx/' + nm + '.m4a'); a.preload = 'auto'; EL[nm] = a;
      }
      EL.bgm.loop = true; EL.engine.loop = true; EL.skid.loop = true;
    }catch(e){}
  }
  function unlock(){
    if(unlocked) return; unlocked = true;
    if(mode === 'webaudio' && actx){
      try{ const pr = actx.resume(); if(pr && pr.catch) pr.catch(function(){}); }catch(e){}
      try{ const b = actx.createBuffer(1, 1, 22050); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); }catch(e){}
      if(bgmOn){ if(AB.bgm) startBgmSrc(); }
      return;
    }
    if(mode === 'element'){
      elUnlockList = LOOPS.concat(NAMES); elUnlockIdx = 0; elUnlocked = true;
      elUnlockStep();
      if(bgmOn) elBgmPlay();
    }
  }
  function elUnlockStep(){
    if(mode !== 'element' || elUnlockIdx >= elUnlockList.length) return;
    const nm = elUnlockList[elUnlockIdx++]; const a = EL[nm]; if(!a) return;
    try{
      a.muted = true; a.volume = 0;
      const pr = a.play();
      const done = function(){ try{ a.pause(); a.currentTime = 0; a.muted = false; }catch(e){} if(elUnlockIdx < elUnlockList.length) setTimeout(elUnlockStep, elUnlockIdx < 5 ? 0 : 40); };
      if(pr && pr.then) pr.then(done, done); else setTimeout(done, 30);
    }catch(e){ setTimeout(elUnlockStep, 20); }
  }
  function elBgmPlay(){
    const a = EL.bgm; if(!a) return;
    try{ a.volume = muted ? 0 : bgmVol; const pr = a.play(); if(pr && pr.catch) pr.catch(function(){}); }catch(e){}
  }
  function elBgmStop(){ const a = EL.bgm; if(!a) return; try{ a.pause(); a.currentTime = 0; }catch(e){} }
  function setMuted(m){
    muted = !!m; store.set('muted', muted ? '1' : '0');
    if(mode === 'webaudio' && master){ try{ master.gain.value = muted ? 0 : 0.85; }catch(e){} }
    if(mode === 'element'){ for(const k in EL){ try{ EL[k].muted = muted; }catch(e){} } }
  }
  function toggleMute(){ setMuted(!muted); return muted; }
  function play(name, opt){
    opt = opt || {};
    if(muted || !ready || !unlocked) return;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const gap = GAP[name] || 25;
    if(now - (lastPlay[name] || -1e9) < gap) return;
    lastPlay[name] = now;
    const vol = clamp((opt.vol != null ? opt.vol : 1) * (EL_VOL[name] != null ? EL_VOL[name] : 0.8), 0, 1.5);
    const rate = opt.rate || 1;
    if(mode === 'webaudio' && actx){
      try{
        const b = AB[name]; if(!b) return;
        const s = actx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
        const g = actx.createGain(); g.gain.value = vol;
        s.connect(g); g.connect(master); s.start(0);
      }catch(e){}
      return;
    }
    if(mode === 'element'){
      const a = EL[name]; if(!a) return;
      try{ a.pause(); a.currentTime = 0; a.volume = clamp(vol * 0.9, 0, 1); a.playbackRate = clamp(rate, 0.5, 2.2); const pr = a.play(); if(pr && pr.catch) pr.catch(function(){}); }catch(e){}
    }
  }
  function bgm(on, vol){
    if(vol != null) bgmVol = vol;
    bgmOn = !!on;
    if(mode === 'webaudio' && actx){
      try{
        if(bgmOn){ if(AB.bgm) startBgmSrc(); if(bgmGain) bgmGain.gain.setTargetAtTime(muted ? 0 : bgmVol, actx.currentTime, 0.08); }
        else if(bgmGain) bgmGain.gain.setTargetAtTime(0, actx.currentTime, 0.08);
      }catch(e){}
      return;
    }
    if(mode === 'element'){ if(bgmOn) elBgmPlay(); else elBgmStop(); }
  }
  function engine(on, rpm, load){
    engOn = !!on; engT = clamp(rpm, 0, 1.2);
    if(mode === 'webaudio' && actx && engGain && engFilter && engSrc){
      try{
        const target = engOn && !muted ? (0.045 + 0.11 * load + 0.035 * engT) : 0;
        engCur += (target - engCur) * 0.25;
        engGain.gain.value = engCur;
        engSrc.playbackRate.value = 0.52 + 1.75 * engT;
        engFilter.frequency.value = 520 + 2300 * engT;
      }catch(e){}
    } else if(mode === 'element' && EL.engine){
      try{
        const a = EL.engine;
        if(engOn && !muted && unlocked){ if(a.paused){ const pr = a.play(); if(pr && pr.catch) pr.catch(function(){}); } a.playbackRate = clamp(0.7 + 1.9 * engT, 0.5, 2.4); a.volume = clamp(0.08 + 0.22 * load, 0, 1); }
        else if(!a.paused) a.pause();
      }catch(e){}
    }
  }
  function skid(level, pitch){
    const lv = clamp(level, 0, 1); skidT = clamp(pitch || 1, 0.7, 1.6);
    if(mode === 'webaudio' && actx && skidGain && skidSrc){
      try{
        skidCur += (lv * 0.26 - skidCur) * 0.3;
        skidGain.gain.value = muted ? 0 : skidCur;
        skidSrc.playbackRate.value = 0.72 + 0.55 * skidT;
        skidFilter.frequency.value = 1500 + 900 * skidT;
      }catch(e){}
    } else if(mode === 'element' && EL.skid){
      try{
        const a = EL.skid;
        if(lv > 0.08 && !muted && unlocked){ if(a.paused){ const pr = a.play(); if(pr && pr.catch) pr.catch(function(){}); } a.volume = clamp(lv * 0.5, 0, 1); a.playbackRate = clamp(0.85 + 0.4 * skidT, 0.5, 1.8); }
        else if(!a.paused) a.pause();
      }catch(e){}
    }
  }
  function setHidden(hidden){
    if(mode === 'webaudio' && actx){
      try{ if(hidden){ if(actx.state === 'running' && actx.suspend) actx.suspend(); } else if(unlocked){ const pr = actx.resume(); if(pr && pr.catch) pr.catch(function(){}); } }catch(e){}
    } else if(mode === 'element'){
      try{ if(hidden){ if(EL.bgm) EL.bgm.pause(); if(EL.engine) EL.engine.pause(); if(EL.skid) EL.skid.pause(); } else if(bgmOn && unlocked) elBgmPlay(); }catch(e){}
    }
  }
  function isMuted(){ return muted; }
  function ensureMutedLoaded(){ muted = store.get('muted', '0') === '1'; }
  ensureMutedLoaded();
  return { ensure, unlock, play, bgm, engine, skid, setMuted, toggleMute, isMuted, setHidden, get mode(){ return mode; } };
})();

function ensureAudio(){
  AudioSys.ensure();
  AudioSys.unlock();
}
function audioHidden(h){ AudioSys.setHidden(h); }
function sfx(name, opt){ AudioSys.play(name, opt); }
/* ═══════════════════════════════════════════════════════════════════════
   CIRCUITS + TRACK GEOMETRY + PRERENDERED WORLD CHUNKS
   ═══════════════════════════════════════════════════════════════════════ */
const ROAD_W = 200, HALF_W = ROAD_W / 2;
const SAMPLE_STEP = 12;
const CHUNK = 640, CHUNK_PR = 0.8, CHUNK_PX = Math.round(CHUNK * CHUNK_PR);
const TILE_WORLD = 320;

const CIRCUITS = [
  {
    id: 'coast', name: '해안 석양 서킷', en: 'COASTAL SUNSET', diff: 1,
    desc: '황금빛 해변 도로를 따라 흐르는 완만한 스피드 코스',
    lines: ['황금빛 해변 도로를 따라', '흐르는 완만한 스피드 코스'],
    points: [[1350,2180],[2050,2100],[2700,1850],[3050,1350],[2950,800],[2500,480],[1900,430],[1450,650],[1100,950],[650,1000],[350,1350],[300,1800],[600,2150]],
    art: 'circuit-coast',
    theme: {
      key: 'coast', ground: 'ground-coast', roadTex: 'road', groundBase: '#c79a63', shoulder: '#f3dba6',
      curbA: '#e23a30', curbB: '#fff6e8', edge: 'rgba(255,250,235,0.9)', center: 'rgba(255,214,64,0.95)',
      roadTint: 'rgba(104,54,20,0.30)', clear: '#2c1d12', blobA: 'rgba(255,236,170,0.38)', blobB: 'rgba(60,150,170,0.20)',
      clearReq: 60
    },
    props: { scatter: [['prop-palm', 0.62, 70, 120, 0.52, 0.86, 62], ['prop-tree', 0.18, 74, 130, 0.48, 0.7, 58], ['prop-tires', 0.20, 26, 14, 0.18, 0.24, 44]] },
    rivals: [
      { name: '블루 썬더', sprite: 'car-rival1', color: '#3aa2ff', vStraight: 819, aLat: 1410, line: -16, apex: 0.55 },
      { name: '옐로 재규어', sprite: 'car-rival2', color: '#ffcc33', vStraight: 768, aLat: 1617, line: 18, apex: 0.60 },
      { name: '그린 팬텀', sprite: 'car-rival3', color: '#67e05f', vStraight: 852, aLat: 1269, line: 2, apex: 0.50 }
    ]
  },
  {
    id: 'city', name: '네온 시티 나이트', en: 'NEON CITY NIGHT', diff: 2,
    desc: '네온 불빛 사이를 누비는 고속 야간 서킷',
    lines: ['네온 불빛 사이를 누비는', '고속 야간 시티 서킷'],
    points: [[1400,1950],[2100,1950],[2700,1950],[3050,1600],[3050,1000],[2750,700],[2300,750],[2050,1050],[1750,1250],[1300,1150],[1050,750],[600,550],[280,800],[280,1450],[500,1950]],
    art: 'circuit-city',
    theme: {
      key: 'city', ground: 'ground-city', roadTex: 'road', groundBase: '#0c1030', shoulder: '#141a3c',
      curbA: '#ff2fd0', curbB: '#19e6ff', edge: 'rgba(170,240,255,0.72)', center: 'rgba(255,255,255,0.72)',
      roadTint: 'rgba(10,12,46,0.50)', clear: '#070a1c', blobA: 'rgba(120,60,255,0.28)', blobB: 'rgba(0,220,255,0.16)',
      clearReq: 60
    },
    props: { scatter: [['prop-building', 0.74, 150, 130, 0.72, 1.18, 158], ['prop-building', 0.20, 130, 90, 0.5, 0.68, 108], ['prop-tires', 0.06, 26, 12, 0.18, 0.22, 44]] },
    rivals: [
      { name: '마젠타 러시', sprite: 'car-rival1', color: '#3aa2ff', vStraight: 806, aLat: 2025, line: -12, apex: 0.58 },
      { name: '골드 팬텀', sprite: 'car-rival2', color: '#ffcc33', vStraight: 814, aLat: 2076, line: 16, apex: 0.5 },
      { name: '네온 바이퍼', sprite: 'car-rival3', color: '#67e05f', vStraight: 799, aLat: 2044, line: 0, apex: 0.62 }
    ]
  },
  {
    id: 'autumn', name: '단풍 산악 랠리', en: 'AUTUMN MOUNTAIN', diff: 3,
    desc: '급코너와 헤어핀 연속! 드리프트 실력이 승부를 가른다',
    lines: ['급코너·헤어핀 연속!', '드리프트 실력이 승부'],
    points: [[1500,2250],[2300,2200],[2950,2000],[3100,1500],[2700,1150],[2150,1220],[1750,1500],[1400,1480],[1150,1150],[1050,800],[650,620],[280,850],[250,1300],[430,1800],[700,2200]],
    art: 'circuit-autumn',
    theme: {
      key: 'autumn', ground: 'ground-autumn', roadTex: 'road', groundBase: '#40301d', shoulder: '#6d5535',
      curbA: '#f5a623', curbB: '#2b241c', edge: 'rgba(255,238,205,0.75)', center: 'rgba(255,214,90,0.85)',
      roadTint: 'rgba(58,42,28,0.34)', clear: '#1c130c', blobA: 'rgba(255,150,50,0.22)', blobB: 'rgba(90,60,30,0.25)',
      clearReq: 58
    },
    props: { scatter: [['prop-tree', 0.62, 72, 120, 0.5, 0.86, 60], ['prop-tree', 0.14, 120, 90, 0.36, 0.52, 48], ['prop-tires', 0.24, 26, 12, 0.18, 0.24, 44]] },
    rivals: [
      { name: '레드 스톰', sprite: 'car-rival1', color: '#3aa2ff', vStraight: 810, aLat: 2252, line: -14, apex: 0.62 },
      { name: '앰버 팔콘', sprite: 'car-rival2', color: '#ffcc33', vStraight: 821, aLat: 2315, line: 16, apex: 0.52 },
      { name: '그린 팬텀', sprite: 'car-rival3', color: '#67e05f', vStraight: 849, aLat: 2142, line: 0, apex: 0.48 }
    ]
  }
];

function catmullClosed(P, seg){
  const out = []; const n = P.length;
  for(let i = 0; i < n; i++){
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    for(let j = 0; j < seg; j++){
      const t = j / seg, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      ]);
    }
  }
  return out;
}
function resampleClosed(pts, step){
  const n = pts.length; const cum = [0];
  for(let i = 0; i < n; i++){ const a = pts[i], b = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = cum[n]; const count = Math.max(8, Math.round(total / step)); const st = total / count;
  const out = []; let seg = 0;
  for(let k = 0; k < count; k++){
    const dist = k * st;
    while(seg < n - 1 && cum[seg + 1] < dist) seg++;
    const a = pts[seg], b = pts[(seg + 1) % n];
    const f = (dist - cum[seg]) / ((cum[seg + 1] - cum[seg]) || 1);
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { pts: out, st: st };
}

function buildTrack(cd){
  const raw = catmullClosed(cd.points, 30);
  const rs = resampleClosed(raw, SAMPLE_STEP);
  const pts = rs.pts, st = rs.st, N = pts.length, L = N * st;
  const px = new Float32Array(N), py = new Float32Array(N), ang = new Float32Array(N);
  const tx = new Float32Array(N), ty = new Float32Array(N), nx = new Float32Array(N), ny = new Float32Array(N), curv = new Float32Array(N);
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for(let i = 0; i < N; i++){
    px[i] = pts[i][0]; py[i] = pts[i][1];
    if(px[i] < minX) minX = px[i]; if(px[i] > maxX) maxX = px[i];
    if(py[i] < minY) minY = py[i]; if(py[i] > maxY) maxY = py[i];
  }
  for(let i = 0; i < N; i++){
    const a = (i - 1 + N) % N, b = (i + 1) % N;
    let dx = px[b] - px[a], dy = py[b] - py[a]; const m = Math.hypot(dx, dy) || 1;
    tx[i] = dx / m; ty[i] = dy / m; nx[i] = -ty[i]; ny[i] = tx[i]; ang[i] = Math.atan2(ty[i], tx[i]);
  }
  for(let i = 0; i < N; i++){
    const a = (i - 2 + N) % N, b = (i + 2) % N;
    const da = wrapAngle(ang[b] - ang[a]);
    curv[i] = da / (4 * st);
  }
  // light smoothing for curvature
  const cs = new Float32Array(N);
  for(let i = 0; i < N; i++){
    cs[i] = (curv[(i - 1 + N) % N] + curv[i] * 2 + curv[(i + 1) % N]) / 4;
  }
  const T = {
    cd: cd, N: N, st: st, L: L, px: px, py: py, ang: ang, tx: tx, ty: ty, nx: nx, ny: ny, curv: cs,
    minX: minX, maxX: maxX, minY: minY, maxY: maxY,
    at(s, out){
      const u = ((s % L) + L) % L / st; let i0 = Math.floor(u) % N; const t = u - Math.floor(u); const i1 = (i0 + 1) % N;
      if(!out) out = {};
      out.i = i0; out.x = px[i0] + (px[i1] - px[i0]) * t; out.y = py[i0] + (py[i1] - py[i0]) * t;
      out.ang = ang[i0] + angDiff(ang[i0], ang[i1]) * t;
      out.nx = nx[i0] + (nx[i1] - nx[i0]) * t; out.ny = ny[i0] + (ny[i1] - ny[i0]) * t;
      out.k = cs[i0] + (cs[i1] - cs[i0]) * t;
      return out;
    },
    kAt(s){
      const u = ((s % L) + L) % L / st; const i0 = Math.floor(u) % N; const i1 = (i0 + 1) % N; const t = u - Math.floor(u);
      return cs[i0] + (cs[i1] - cs[i0]) * t;
    },
    angAt(s){
      const u = ((s % L) + L) % L / st; const i0 = Math.floor(u) % N; const i1 = (i0 + 1) % N; const t = u - Math.floor(u);
      return ang[i0] + angDiff(ang[i0], ang[i1]) * t;
    },
    nearest(x, y, hint, back, fwd){
      back = back == null ? 36 : back; fwd = fwd == null ? 80 : fwd;
      let best = -1, bd = 1e18;
      const start = (hint == null ? 0 : hint);
      if(hint == null){
        for(let i = 0; i < N; i++){ const dx = x - px[i], dy = y - py[i]; const d = dx * dx + dy * dy; if(d < bd){ bd = d; best = i; } }
      } else {
        for(let o = -back; o <= fwd; o++){
          const i = ((start + o) % N + N) % N;
          const dx = x - px[i], dy = y - py[i]; const d = dx * dx + dy * dy;
          if(d < bd){ bd = d; best = i; }
        }
      }
      const dx = x - px[best], dy = y - py[best];
      const along = dx * tx[best] + dy * ty[best];
      const lat = dx * nx[best] + dy * ny[best];
      return { idx: best, lat: lat, s: ((best * st + along) % L + L) % L, dist2: bd };
    },
    // world -> canvas minimap transform (filled in buildMinimap)
    mm: null
  };
  return T;
}

function wrapDelta(a, L){ let d = (a % L + L) % L; if(d > L / 2) d -= L; return d; }

/* ───────────── prerender world into chunks ───────────── */
function makeTileCanvas(img, size){
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  try{ g.drawImage(img, 0, 0, size, size); }catch(e){}
  return c;
}
function makeBlobBrush(color){
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return c;
}

function buildWorld(T, cd){
  const th = cd.theme, N = T.N, rnd = mulberry32(cd.id.length * 7919 + 17);
  const world = { chunks: [], props: [], flags: [] };
  const bbox = { x0: T.minX - 660, y0: T.minY - 660, x1: T.maxX + 660, y1: T.maxY + 660 };
  const gTile = makeTileCanvas(IMG[th.ground], TILE_WORLD);
  const rTile = makeTileCanvas(IMG[th.roadTex], TILE_WORLD);
  const brushA = makeBlobBrush(th.blobA), brushB = makeBlobBrush(th.blobB);

  // geometry helpers
  function distToTrack(x, y){
    let m = 1e18;
    for(let i = 0; i < N; i += 2){ const dx = px_(i) - x, dy = py_(i) - y; const d = dx * dx + dy * dy; if(d < m) m = d; }
    return Math.sqrt(m);
  }
  function px_(i){ return T.px[i]; }
  function py_(i){ return T.py[i]; }
  function posOn(i, off){
    return { x: T.px[i] + T.nx[i] * off, y: T.py[i] + T.ny[i] * off, ang: T.ang[i], nx: T.nx[i], ny: T.ny[i] };
  }
  function canPlace(x, y, clear, radius){
    if(distToTrack(x, y) < HALF_W + clear + radius) return false;
    for(let k = 0; k < world.props.length; k++){
      const p = world.props[k]; const dx = p.x - x, dy = p.y - y;
      const rr2 = (p.half + radius) * 0.82;
      if(dx * dx + dy * dy < rr2 * rr2) return false;
    }
    return true;
  }
  function addProp(img, x, y, sc, rot, half){
    world.props.push({ img: img, x: x, y: y, sc: sc, rot: rot, half: half });
  }
  // 1) outside-corner tire stacks
  let lastT = -999;
  for(let i = 0; i < N; i++){
    const k = T.curv[i];
    if(Math.abs(k) > 0.0031 && i - lastT > 22){
      const side = -sign(k);
      const off = side * (HALF_W + 34);
      const q = posOn(i, off);
      if(canPlace(q.x, q.y, 12, 26)){
        const sc = 0.2 + rnd() * 0.05;
        addProp('prop-tires', q.x, q.y, sc, rnd() * TAU, 26);
      }
      lastT = i;
    }
  }
  // 2) scatter props
  const kinds = cd.props.scatter;
  let totalW = 0; for(const k of kinds) totalW += k[1];
  let side = 1;
  for(let i = 6; i < N; i += 4){
    side = rnd() < 0.5 ? -1 : 1;
    let pick = rnd() * totalW, kind = kinds[0];
    for(const k of kinds){ pick -= k[1]; if(pick <= 0){ kind = k; break; } }
    const img = kind[0], off = kind[2] + rnd() * kind[3], sc = kind[4] + rnd() * (kind[5] - kind[4]), clear = kind[6];
    // keep start area tidy: skip a small window around the start line
    if(i < 14 || i > N - 16) continue;
    const q = posOn(i, side * (HALF_W + off));
    const half = 60 * sc / 0.6;
    if(!canPlace(q.x, q.y, clear, half)) continue;
    const isBuilding = img === 'prop-building';
    addProp(img, q.x, q.y, sc, isBuilding ? T.ang[i] + (side > 0 ? Math.PI / 2 : -Math.PI / 2) * 0 + (rnd() < 0.5 ? 0 : Math.PI) : rnd() * TAU, Math.max(half, isBuilding ? 130 * sc : 40));
  }
  // sort props so taller ones render over shorter ones
  world.props.sort(function(a, b){ return (a.img === 'prop-building' ? 0 : 1) - (b.img === 'prop-building' ? 0 : 1) || a.y - b.y; });

  // track Path2D
  const path = new Path2D();
  path.moveTo(T.px[0], T.py[0]);
  for(let i = 1; i < N; i++) path.lineTo(T.px[i], T.py[i]);
  path.closePath();

  // start line transform data
  const p0 = T.at(0);
  const flagL = posOn(0, -(HALF_W + 38)), flagR = posOn(0, HALF_W + 38);
  world.flags = [{ x: flagL.x, y: flagL.y }, { x: flagR.x, y: flagR.y }];

  // build chunks
  const cols = Math.ceil((bbox.x1 - bbox.x0) / CHUNK), rows = Math.ceil((bbox.y1 - bbox.y0) / CHUNK);
  for(let cy = 0; cy < rows; cy++){
    for(let cx = 0; cx < cols; cx++){
      const wx = bbox.x0 + cx * CHUNK, wy = bbox.y0 + cy * CHUNK;
      const c = document.createElement('canvas'); c.width = CHUNK_PX; c.height = CHUNK_PX;
      const g = c.getContext('2d');
      g.setTransform(CHUNK_PR, 0, 0, CHUNK_PR, -wx * CHUNK_PR, -wy * CHUNK_PR);
      g.lineJoin = 'round'; g.lineCap = 'round';
      // ground
      g.fillStyle = th.groundBase; g.fillRect(wx, wy, CHUNK, CHUNK);
      const gp = g.createPattern(gTile, 'repeat'); g.fillStyle = gp; g.fillRect(wx, wy, CHUNK, CHUNK);
      // soft color blobs (phase aligned to chunk grid using deterministic smears)
      const rb = mulberry32(cx * 131 + cy * 977 + 5);
      g.globalAlpha = 0.46;
      for(let b = 0; b < 4; b++){
        const bs = 150 + rb() * 130;
        const bx = wx + bs / 2 + rb() * (CHUNK - bs), by = wy + bs / 2 + rb() * (CHUNK - bs);
        g.drawImage(rb() < 0.5 ? brushA : brushB, bx - bs / 2, by - bs / 2, bs, bs);
      }
      g.globalAlpha = 1;

      // road layers
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = ROAD_W + 76; g.stroke(path);
      g.strokeStyle = th.shoulder; g.lineWidth = ROAD_W + 54; g.stroke(path);
      // curb alternating dashes
      g.setLineDash([34, 34]); g.lineDashOffset = 0; g.strokeStyle = th.curbA; g.lineWidth = ROAD_W + 26; g.stroke(path);
      g.lineDashOffset = 34; g.strokeStyle = th.curbB; g.lineWidth = ROAD_W + 26; g.stroke(path);
      g.setLineDash([]); g.lineDashOffset = 0;
      // asphalt texture
      const rp = g.createPattern(rTile, 'repeat');
      g.strokeStyle = rp; g.lineWidth = ROAD_W; g.stroke(path);
      g.strokeStyle = th.roadTint; g.lineWidth = ROAD_W; g.stroke(path);
      // inner edge lines
      g.strokeStyle = th.edge; g.lineWidth = ROAD_W - 8; g.stroke(path);
      g.strokeStyle = rp; g.lineWidth = ROAD_W - 24; g.stroke(path);
      g.strokeStyle = th.roadTint; g.lineWidth = ROAD_W - 24; g.stroke(path);
      // center dashes
      g.setLineDash([48, 40]); g.strokeStyle = th.center; g.lineWidth = 5; g.stroke(path);
      g.setLineDash([]);

      // start / finish checker + grid slots
      g.save();
      g.translate(p0.x, p0.y); g.rotate(p0.ang);
      const sq = 23;
      for(let row = 0; row < 2; row++){
        for(let col = 0; col < 9; col++){
          g.fillStyle = ((row + col) & 1) ? '#ffffff' : '#141414';
          g.fillRect(-sq + row * sq, -HALF_W + 4 + col * sq, sq, sq);
        }
      }
      g.fillStyle = 'rgba(255,255,255,0.85)';
      // grid slots (behind start line: negative x)
      const slots = [[-70, -42], [-70, 42], [-152, -42], [-152, 42]];
      for(const sl of slots){
        const x = sl[0], y = sl[1];
        g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 4;
        g.beginPath();
        g.moveTo(x - 2, y - 19); g.lineTo(x + 26, y - 19); g.lineTo(x + 26, y + 19); g.lineTo(x - 2, y + 19);
        g.stroke();
      }
      g.restore();

      // flags at start
      for(let f = 0; f < 2; f++){
        const fl = world.flags[f];
        g.save(); g.translate(fl.x, fl.y); g.rotate(f === 0 ? -0.5 : 0.5);
        const fi = IMG['flag-checker'], fw = 86, fh = fw * fi.height / fi.width;
        if(f === 0) g.scale(-1, 1);
        g.drawImage(fi, -fw / 2, -fh + 22, fw, fh);
        g.restore();
      }

      // props intersecting this chunk
      for(const p of world.props){
        const r = (p.half + 30);
        if(p.x + r < wx || p.x - r > wx + CHUNK || p.y + r < wy || p.y - r > wy + CHUNK) continue;
        const img = IMG[p.img]; if(!img || !img.width) continue;
        const dw = img.width * p.sc * 0.72, dh = img.height * p.sc * 0.72;
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
        // soft shadow
        g.fillStyle = 'rgba(0,0,0,0.28)';
        g.beginPath(); g.ellipse(5, 7, dw * 0.36, dh * 0.36, 0, 0, TAU); g.fill();
        g.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        g.restore();
      }
      world.chunks.push({ x: wx, y: wy, cv: c });
      if(g) {} // noop
    }
  }
  world.bbox = bbox;
  return world;
}

/* ───────────── minimap prerender ───────────── */
function buildMinimap(T){
  const mw = 168, mh = 116, pad = 12;
  const bw = T.maxX - T.minX, bh = T.maxY - T.minY;
  const sc = Math.min((mw - pad * 2) / bw, (mh - pad * 2) / bh);
  const ox = (mw - bw * sc) / 2 - T.minX * sc, oy = (mh - bh * sc) / 2 - T.minY * sc;
  T.mm = { w: mw, h: mh, sc: sc, ox: ox, oy: oy };
  const c = document.createElement('canvas'); c.width = mw * 2; c.height = mh * 2;
  const g = c.getContext('2d'); g.scale(2, 2); g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath();
  for(let i = 0; i <= T.N; i += 2){ const k = i % T.N; const x = ox + T.px[k] * sc, y = oy + T.py[k] * sc; if(i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
  g.closePath();
  g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 7.5; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 3.6; g.stroke();
  // start notch
  g.fillStyle = '#ffe14d';
  g.beginPath(); g.arc(ox + T.px[0] * sc, oy + T.py[0] * sc, 3.4, 0, TAU); g.fill();
  T.mm.cv = c;
}

/* ───────────── dynamic objects on track ───────────── */
function buildTrackItems(T, cd){
  const N = T.N, L = T.L, rnd = mulberry32(cd.id.length * 313 + 7);
  const items = { pads: [], oils: [], pickups: [] };
  // boost pads: straight-ish stretches, spaced out
  const pads = [];
  for(let sTry = 420; sTry < L - 260; sTry += 90){
    const i = Math.round(sTry / T.st) % N;
    if(Math.abs(T.curv[i]) > 0.0011) continue;
    let ok = true;
    for(const p of pads){ if(Math.abs(wrapDelta(sTry - p.s, L)) < 1050) { ok = false; break; } }
    if(!ok) continue;
    pads.push({ s: sTry, lat: (pads.length % 2 === 0 ? 0 : 0) });
    if(pads.length >= 5) break;
  }
  for(const p of pads){
    const q = T.at(p.s);
    items.pads.push({ s: p.s, lat: 0, x: q.x, y: q.y, ang: q.ang });
  }
  // nitro pickup canisters
  const fr = [0.14, 0.38, 0.62, 0.86];
  for(let k = 0; k < fr.length; k++){
    let s = fr[k] * L;
    for(let o = 0; o < 500; o += 30){
      const i = Math.round(((s + o) % L) / T.st) % N;
      if(Math.abs(T.curv[i]) < 0.0022){ s = (s + o) % L; break; }
    }
    const lat = (k % 2 === 0 ? 36 : -36);
    const q = T.at(s); const i = q.i;
    items.pickups.push({ s: s, lat: lat, x: q.x + T.nx[i] * lat, y: q.y + T.ny[i] * lat, readyAt: 0, phase: rnd() * TAU });
  }
  // oil slicks at corner apexes
  for(let qd = 0; qd < 4; qd++){
    const a = qd / 4 * L, b = (qd + 1) / 4 * L; let bestS = a, bestK = 0;
    for(let s = a + 150; s < b - 150; s += T.st){
      const i = Math.round(s / T.st) % N; const k = Math.abs(T.curv[i]);
      if(k > bestK){ bestK = k; bestS = s; }
    }
    if(bestK > 0.0018){
      const i = Math.round(bestS / T.st) % N; const k = T.curv[i];
      const lat = sign(k) * (HALF_W - 56);
      const q = T.at(bestS);
      items.oils.push({ s: bestS, lat: lat, x: q.x + T.nx[i] * lat, y: q.y + T.ny[i] * lat, ang: rnd() * TAU, r: 54 });
    }
  }
  return items;
}
/* ═══════════════════════════════════════════════════════════════════════
   RACE PHYSICS — arcade drift model, AI racers, laps, collisions, camera
   ═══════════════════════════════════════════════════════════════════════ */
const LAPS = 3;
const PHYS = {
  VMAX: 735, ACC: 660, BRAKE: 1500,
  TURN: 2.52, GRIP: 8.4, GRIP_BRAKE: 5.0, GRIP_DRIFT: 3.0, DRIFT_TURN: 1.5,
  T1: 0.62, T2: 1.28, T3: 2.15,
  BOOST_DUR: [0, 0.62, 1.25, 2.0], BOOST_KICK: [0, 72, 115, 165], BOOST_MULT: [1, 1.20, 1.27, 1.36],
  PAD_DUR: 0.80, NITRO_DUR: 1.5, KMH: 0.36
};
let gameState = 'title';
let pausedFrom = null;
let race = null;
let hitStop = 0;
let selCircuit = 0;
let titleSelAnim = 0;
const cam = { x: 0, y: 0, ang: 0, zoom: 0.95, kick: 0, shake: 0 };

function baseZoom(){
  if(portrait) return clamp(W / 560, 0.55, 1.25);
  return clamp(Math.min(W / 900, H / 430), 0.62, 1.6);
}

function makePlayerCar(){
  return {
    isPlayer: true, name: 'YOU', sprite: 'car-player', color: '#ff5a3c', idxKey: 0,
    x: 0, y: 0, ang: 0, vx: 0, vy: 0, s: 0, sPrev: 0, lat: 0, idx: 0,
    lap: -1, cpMask: 0, lastCp: 3, progress: 0, rank: 4, rankPrev: 4,
    steer: 0, drift: { on: false, charge: 0, tier: 0, time: 0 },
    boostT: 0, boostTier: 0, boostKind: 0, padCd: 0, wallCd: 0, oilCd: 0, oilT: 0, wob: 1.3, hitCd: 0,
    finished: false, finishTime: 0, lapTimes: [], bestLap: 0, lapStartT: 0,
    smokeAcc: 0, flameAcc: 0, skidA: null, skidB: null, wrongT: 0
  };
}
function makeAICar(cfg, idx){
  return {
    isPlayer: false, name: cfg.name, sprite: cfg.sprite, color: cfg.color, idxKey: idx + 1,
    x: 0, y: 0, ang: 0, vx: 0, vy: 0, s: 0, sPrev: 0, lat: 0, idx: 0,
    lap: -1, cpMask: 0, lastCp: 3, progress: 0, rank: 1, rankPrev: 1,
    finished: false, finishTime: 0, lapTimes: [], bestLap: 0, lapStartT: 0, hitCd: 0,
    smokeAcc: 0, flameAcc: 0, skidA: null, skidB: null,
    ai: {
      cfg: cfg, v: 0, latTarget: 0, driftVis: 0, driftSide: 0, boostT: 0, oilT: 0, padCd: 0, wob: 0,
      line: cfg.line, apex: cfg.apex, latVel: 0, prevLat: 0
    }
  };
}
const GRID_SLOTS = [
  { s: -70, lat: -42 }, { s: -70, lat: 42 }, { s: -152, lat: -42 }, { s: -152, lat: 42 }
];
function placeOnGrid(car, T, slot){
  const s = ((slot.s % T.L) + T.L) % T.L;
  const q = T.at(s);
  car.x = q.x + T.nx[q.i] * slot.lat; car.y = q.y + T.ny[q.i] * slot.lat;
  car.ang = q.ang; car.s = s; car.sPrev = s; car.lat = slot.lat; car.idx = q.i;
  car.lap = -1; car.cpMask = 8; car.lastCp = 3; car.progress = s; car.lapStartT = 0;
  car.vx = 0; car.vy = 0;
  if(car.ai){ car.ai.s = s; car.ai.v = 0; car.ai.lat = slot.lat; car.ai.latTarget = slot.lat; car.ai.prevLat = slot.lat; car.ai.latVel = 0; car.ai.driftVis = 0; car.ai.driftSide = sign(car.ang + 1); car.ai.boostT = 0; car.ai.oilT = 0; car.ai.padCd = 0; }
}

/* ───────────── player physics ───────────── */
function updatePlayerCar(c, dt){
  const T = race.T;
  const racing = gameState === 'race' && !c.finished;
  let sTarget = 0;
  if(racing){ if(input.left) sTarget -= 1; if(input.right) sTarget += 1; }
  const steerRate = sTarget !== 0 ? 9.0 : 12.0;
  c.steer += (sTarget - c.steer) * Math.min(1, dt * steerRate);
  if(Math.abs(c.steer) < 0.004) c.steer = 0;

  const fx = Math.cos(c.ang), fy = Math.sin(c.ang), rx = -fy, ry = fx;
  let vF = c.vx * fx + c.vy * fy, vR = c.vx * rx + c.vy * ry;

  const driftHeld = racing && input.drift;
  const brake = !racing || input.brake;

  if(c.boostT > 0){
    c.boostT -= dt;
    if(c.boostT <= 0){ c.boostT = 0; c.boostTier = 0; c.boostKind = 0; }
  }
  if(c.padCd > 0) c.padCd -= dt;
  if(c.oilCd > 0) c.oilCd -= dt;
  if(c.hitCd > 0) c.hitCd -= dt;
  if(c.wallCd > 0) c.wallCd -= dt;

  const boosting = c.boostT > 0;
  const vmaxNow = PHYS.VMAX * (boosting ? PHYS.BOOST_MULT[c.boostTier] : 1);
  if(brake){
    if(vF > 0) vF = Math.max(0, vF - PHYS.BRAKE * dt);
  } else if(vF < vmaxNow){
    vF += PHYS.ACC * (1 - Math.min(1.04, vF / vmaxNow)) * dt;
    if(boosting) vF += (620 + 190 * c.boostTier) * dt;
    if(vF > vmaxNow) vF = vmaxNow;
  }
  if(vF > vmaxNow) vF = Math.max(vmaxNow, vF - ((vF - vmaxNow) * 4.0 * dt + 100 * dt));

  let steerUse = c.steer;
  if(c.oilT > 0){
    c.oilT -= dt;
    steerUse += Math.sin(race.time * 15 + c.wob) * 0.62 * Math.min(1, c.oilT * 2.2);
  }
  const sf = Math.min(1, Math.abs(vF) / 175);
  let yawRate = steerUse * PHYS.TURN * sf / (1 + Math.abs(vF) / 3200);
  const driftingNow = c.drift.on && driftHeld && vF > 110;
  if(driftingNow) yawRate = steerUse * PHYS.TURN * sf * PHYS.DRIFT_TURN / (1 + Math.abs(vF) / 1500);
  if(c.oilT > 0) yawRate *= 0.55;
  c.ang += yawRate * dt;

  let grip;
  if(driftingNow) grip = PHYS.GRIP_DRIFT;
  else if(brake && Math.abs(steerUse) > 0.25 && Math.abs(vF) > 240) grip = PHYS.GRIP_BRAKE;
  else grip = PHYS.GRIP;
  if(c.oilT > 0) grip = PHYS.GRIP_DRIFT * 0.85;
  vR *= Math.exp(-dt * grip);

  c.vx = fx * vF + rx * vR; c.vy = fy * vF + ry * vR;

  updateDrift(c, dt, driftHeld, vF, vR);

  c.x += c.vx * dt; c.y += c.vy * dt;
  collideWalls(c, dt);
  updateProgress(c, dt);
}

function updateDrift(c, dt, driftHeld, vF, vR){
  const d = c.drift;
  if(!d.on){
    if(driftHeld && vF > 190 && Math.abs(c.steer) > 0.22 && c.oilT <= 0){
      d.on = true; d.charge = 0; d.tier = 0; d.time = 0;
      sfx('ui', { vol: 0.22, rate: 1.3 });
      addShake(1.2);
    }
    return;
  }
  if(!driftHeld || vF < 120){ endDrift(c, true); return; }
  const slip = Math.atan2(Math.abs(vR), Math.abs(vF) + 1);
  const valid = Math.abs(c.steer) > 0.08 && Math.abs(vF) > 150;
  d.time += dt;
  if(valid){
    d.charge += dt * (0.55 + Math.min(1.0, slip / 0.65)) * (c.boostT > 0.1 ? 0.3 : 1);
    const nt = d.charge >= PHYS.T3 ? 3 : d.charge >= PHYS.T2 ? 2 : d.charge >= PHYS.T1 ? 1 : 0;
    if(nt > d.tier){
      d.tier = nt;
      if(c.isPlayer && race.stats){ race.stats['tier' + nt] = (race.stats['tier' + nt] || 0) + 1; }
      sfx('tierup', { rate: 0.8 + nt * 0.2, vol: 0.6 });
      burstSparks(c.x, c.y, Math.atan2(c.vy, c.vx) + PI, nt, 8 + nt * 4);
      addShake(1 + nt);
    }
  }
}
function endDrift(c, award){
  const d = c.drift; const tier = d.tier;
  d.on = false; d.charge = 0; d.tier = 0; d.time = 0;
  if(award && tier > 0) startBoost(c, tier, 'turbo');
}
function startBoost(c, tier, kind){
  const dur = kind === 'nitro' ? PHYS.NITRO_DUR : kind === 'pad' ? PHYS.PAD_DUR : PHYS.BOOST_DUR[tier] || 0.6;
  const tk = kind === 'nitro' ? 3 : kind === 'pad' ? 2 : tier;
  c.boostT = Math.max(c.boostT, dur);
  c.boostTier = Math.max(c.boostTier, tk);
  c.boostKind = kind === 'nitro' ? 4 : kind === 'pad' ? 5 : 0;
  const kick = kind === 'nitro' ? 110 : kind === 'pad' ? 72 : PHYS.BOOST_KICK[tier] || 40;
  c.vx += Math.cos(c.ang) * kick; c.vy += Math.sin(c.ang) * kick;
  if(c.isPlayer && race.stats){ const kk = kind === 'nitro' ? 'boostNitro' : kind === 'pad' ? 'boostPad' : 'boostDrift' + tier; race.stats[kk] = (race.stats[kk] || 0) + 1; }
  const vm = PHYS.VMAX * (PHYS.BOOST_MULT[c.boostTier] || 1);
  const spd0 = Math.hypot(c.vx, c.vy);
  if(spd0 > vm){ const kk = vm / spd0; c.vx *= kk; c.vy *= kk; }
  if(c.isPlayer){
    if(kind === 'nitro') sfx('nitro');
    else if(kind === 'pad') sfx('turbo', { rate: 1.18, vol: 0.8 });
    else sfx('turbo', { rate: 0.84 + 0.22 * tier, vol: 0.72 + 0.1 * tier });
    camKick(tier >= 3 || kind === 'nitro' ? 0.11 : 0.06);
    addShake(tk * 1.7 + 1.5);
    if(kind !== 'pad') hitStop = Math.max(hitStop, tier >= 3 ? 0.05 : 0.025);
    const txt = kind === 'nitro' ? '니트로 부스트!' : kind === 'pad' ? '부스트 패드!' : (tier === 3 ? '미니 터보 MAX!!' : tier === 2 ? '미니 터보 Lv.2!' : '미니 터보 Lv.1!');
    popup(txt, tier >= 3 || kind === 'nitro' ? '#d07bff' : tier === 2 ? '#ffb347' : '#6ad4ff', tier);
  }
  burstSparks(c.x, c.y, Math.atan2(c.vy, c.vx) + PI, tk, 12 + tk * 7);
}

function collideWalls(c, dt){
  const T = race.T;
  const q = T.nearest(c.x, c.y, c.idx, 26, 74);
  c.idx = q.idx; c.lat = q.lat; c.s = q.s;
  const LIM = HALF_W - 20;
  if(Math.abs(c.lat) > LIM){
    const side = sign(c.lat);
    const push = c.lat - side * LIM;
    c.x -= T.nx[q.idx] * push; c.y -= T.ny[q.idx] * push;
    c.lat = side * LIM;
    const nx = T.nx[q.idx], ny = T.ny[q.idx];
    const vn = c.vx * nx + c.vy * ny;
    if(vn * side > 0){
      c.vx -= nx * vn * 1.28; c.vy -= ny * vn * 1.28;
      const impact = Math.abs(vn);
      if(impact > 55 && c.wallCd <= 0){
        c.wallCd = 0.22;
        if(c.isPlayer && gameState === 'race'){
          sfx('wall', { vol: clamp(impact / 420, 0.4, 1) });
          addShake(clamp(impact / 52, 2, 11));
          camKick(0.03);
          burstSparks(c.x + nx * side * 20, c.y + ny * side * 20, Math.atan2(ny * side, nx * side), 2, 9);
          if(impact > 160) hitStop = Math.max(hitStop, 0.045);
          if(c.drift.on){ endDrift(c, false); addShake(3); }
          c.vx *= 0.985; c.vy *= 0.985;
        }
      }
    }
  }
}

function updateProgress(c, dt){
  const T = race.T, L = T.L;
  const prevS = c.sPrev, sNow = c.s;
  const cp = Math.floor(sNow / L * 4) & 3;
  if(cp !== c.lastCp){ c.cpMask |= (1 << cp); c.lastCp = cp; }
  if(prevS > L * 0.78 && sNow < L * 0.22){
    if((c.cpMask & 15) === 15){
      const lapMs = (race.time - c.lapStartT) * 1000;
      if(c.lap >= -1 && race.time > 0.6){
        c.lapStartT = race.time;
        c.lapTimes.push(lapMs);
        if(c.bestLap === 0 || lapMs < c.bestLap) c.bestLap = lapMs;
      } else {
        c.lapStartT = race.time;
      }
      c.lap++;
      onLapCrossed(c);
    }
    c.cpMask = 1 | (1 << cp); c.lastCp = cp;
  } else if(prevS < L * 0.22 && sNow > L * 0.78){
    if(c.lap >= 0) c.lap--;
    c.cpMask = 8; c.lastCp = 3;
  }
  c.sPrev = sNow;
  c.progress = (c.lap + 1) * L + sNow;
}

function onLapCrossed(c){
  if(c.lap >= LAPS - 1 && !c.finished){
    c.finished = true; c.finishTime = race.time;
    if(c.isPlayer){
      race.finishT = 0;
      gameState = 'finish';
      sfx('finish');
      addShake(7); camKick(0.09);
      race.banner = { text: 'FINISH!', sub: c.rank === 1 ? '1위로 결승선 통과!' : c.rank + '위로 결승선 통과!', t: 0, dur: 1.6 };
    }
    return;
  }
  if(c.isPlayer && c.lap >= 0){
    const cur = c.lap + 2; // next lap number about to start (lap index c.lap+1 => display +2)
    if(c.lap === LAPS - 2){
      race.banner = { text: 'FINAL LAP!', sub: '마지막 랩이다!', t: 0, dur: 1.5 };
      sfx('lap');
    } else {
      race.banner = { text: 'LAP ' + cur + ' / ' + LAPS, sub: '최고 기록 ' + fmtTimeShort(c.bestLap), t: 0, dur: 1.3 };
      sfx('lap');
    }
  }
}

/* ───────────── AI racers ───────────── */
function updateAICar(c, dt){
  const T = race.T, L = T.L, ai = c.ai;
  if(c.hitCd > 0) c.hitCd -= dt;
  if(ai.padCd > 0) ai.padCd -= dt;
  if(ai.boostT > 0) ai.boostT -= dt;
  if(ai.oilT > 0) ai.oilT -= dt;

  // curvature look ahead
  let kMax = Math.abs(T.kAt(ai.s));
  const ahead = ai.v * 0.46;
  for(let d = 24; d <= ahead; d += 60){
    const kk = Math.abs(T.kAt(ai.s + d));
    if(kk > kMax) kMax = kk;
  }
  const cornerV = Math.sqrt(ai.cfg.aLat / Math.max(0.0007, kMax));
  let vTarget = Math.min(ai.cfg.vStraight * (ai.boostT > 0 ? 1.13 : 1), cornerV);
  if(ai.oilT > 0) vTarget *= 0.6;
  if((gameState === 'finish' || gameState === 'results') && c.finished) vTarget *= 0.55;
  if(gameState === 'finish') vTarget *= c.finished ? 0.6 : 1;
  const acc = vTarget > ai.v ? 1.15 : 3.0;
  ai.v += (vTarget - ai.v) * Math.min(1, dt * acc);
  if(ai.v < 130) ai.v = 130;

  // racing line lateral target
  const kAhead = T.kAt(ai.s + ai.v * 0.2);
  const inside = sign(kAhead) * Math.min(1, Math.abs(kAhead) * 270) * (HALF_W - 46) * ai.apex;
  let latT = ai.line + inside;
  // overtake / traffic avoidance (side choice stays sticky until clear)
  for(let i = 0; i < race.cars.length; i++){
    const o = race.cars[i]; if(o === c) continue;
    const ds = wrapDelta(o.s - ai.s, L);
    if(ds > 6 && ds < 150 && Math.abs(o.lat - ai.lat) < 46){
      const diff = ai.lat - o.lat;
      let away = Math.abs(diff) > 5 ? sign(diff) : (ai.line >= 0 ? 1 : -1);
      let tgt = o.lat + away * 54;
      if(tgt > HALF_W - 34 || tgt < -(HALF_W - 34)){ away = -away; tgt = o.lat + away * 54; }
      latT = tgt;
      break;
    }
  }
  latT = clamp(latT, -(HALF_W - 30), HALF_W - 30);
  ai.latTarget += (latT - ai.latTarget) * Math.min(1, dt * 3.2);
  const latMax = 92 * dt;
  const prevLat = ai.lat;
  ai.lat += clamp(ai.latTarget - ai.lat, -latMax, latMax);

  // advance along track
  const prevS = ai.s;
  ai.s = ((ai.s + ai.v * dt) % L + L) % L;
  const q = T.at(ai.s);
  const latVel = (ai.lat - prevLat) / Math.max(dt, 0.0001);

  // visual drift when cornering hard
  const kNow = T.kAt(ai.s + ai.v * 0.12);
  const wantDrift = Math.abs(kNow) > 0.0029 && ai.v > 415 && ai.oilT <= 0;
  const targetVis = wantDrift ? sign(kNow) * 0.30 : 0;
  if(wantDrift) ai.driftTime = (ai.driftTime || 0) + dt;
  else if(ai.driftTime > 0){
    // AI "drift exit" mini-turbo like the player (no rubber band — fixed per-corner skill)
    if(ai.driftTime > 0.32 && !c.finished && gameState === 'race'){
      ai.boostT = Math.max(ai.boostT, 0.38 + Math.min(0.45, ai.driftTime * 0.22));
      ai.v += 40 + Math.min(40, ai.driftTime * 20);
    }
    ai.driftTime = 0;
  }
  ai.driftVis += (targetVis - ai.driftVis) * Math.min(1, dt * 5.5);
  c.ang = q.ang + ai.driftVis + Math.atan2(latVel, ai.v) * 0.7;
  c.x = q.x + T.nx[q.i] * ai.lat; c.y = q.y + T.ny[q.i] * ai.lat;
  c.lat = ai.lat; c.idx = q.i; c.vx = Math.cos(c.ang) * ai.v; c.vy = Math.sin(c.ang) * ai.v;

  // boost pads & oil slicks & pickups
  const pads = race.items.pads;
  for(let i = 0; i < pads.length; i++){
    const p = pads[i];
    const ds = wrapDelta(ai.s - p.s, L);
    if(ds > -34 && ds < 46 && Math.abs(ai.lat - p.lat) < 56 && ai.padCd <= 0){
      ai.padCd = 1.6; ai.boostT = Math.max(ai.boostT, 0.85);
      ai.v += 55;
      burstSparks(c.x, c.y, c.ang + PI, 2, 8);
    }
  }
  const oils = race.items.oils;
  for(let i = 0; i < oils.length; i++){
    const o = oils[i]; const dx = c.x - o.x, dy = c.y - o.y;
    if(dx * dx + dy * dy < 52 * 52 && ai.oilT <= 0){
      ai.oilT = 0.85; ai.wob = Math.random() * 6;
      ai.lat = clamp(ai.lat + sign(ai.lat - o.lat || 1) * 12, -(HALF_W - 30), HALF_W - 30);
      burstSmoke(c.x, c.y, 4, 0.8);
    }
  }
  const pk = race.items.pickups;
  for(let i = 0; i < pk.length; i++){
    const it = pk[i]; if(race.time < it.readyAt) continue;
    const dx = c.x - it.x, dy = c.y - it.y;
    if(dx * dx + dy * dy < 42 * 42){ it.readyAt = race.time + 10; ai.boostT = Math.max(ai.boostT, 1.1); ai.v += 75; burstSparks(c.x, c.y, c.ang + PI, 3, 10); }
  }

  c.sPrev = prevS; c.s = ai.s;
  // lap tracking (reuse cp logic with prevS/s)
  updateAIProgress(c, prevS, ai.s);
  ai.prevLat = ai.lat;
}

function updateAIProgress(c, prevS, sNow){
  const L = race.T.L;
  const cp = Math.floor(sNow / L * 4) & 3;
  if(cp !== c.lastCp){ c.cpMask |= (1 << cp); c.lastCp = cp; }
  if(prevS > L * 0.78 && sNow < L * 0.22){
    if((c.cpMask & 15) === 15){
      const lapMs = (race.time - c.lapStartT) * 1000;
      if(c.lap >= -1 && race.time > 0.6){
        c.lapStartT = race.time; c.lapTimes.push(lapMs);
        if(c.bestLap === 0 || lapMs < c.bestLap) c.bestLap = lapMs;
      } else c.lapStartT = race.time;
      c.lap++;
      if(c.lap >= LAPS - 1 && !c.finished){ c.finished = true; c.finishTime = race.time; }
    }
    c.cpMask = 1 | (1 << cp); c.lastCp = cp;
  } else if(prevS < L * 0.22 && sNow > L * 0.78){
    if(c.lap >= 0) c.lap--;
    c.cpMask = 8; c.lastCp = 3;
  }
  c.sPrev = sNow;
  c.progress = (c.lap + 1) * L + sNow;
}

/* ───────────── collisions between cars ───────────── */
function resolveCarCollisions(dt){
  const T = race.T, cars = race.cars;
  for(let i = 0; i < cars.length; i++){
    for(let j = i + 1; j < cars.length; j++){
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y; const d2 = dx * dx + dy * dy;
      const minD = 46;
      if(d2 >= minD * minD || d2 < 1e-5) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = minD - d;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy; const vn = rvx * nx + rvy * ny;
      const closing = vn < 0 ? -vn : 0;
      const hasPlayer = a.isPlayer || b.isPlayer;
      const freshHit = (a.hitCd <= 0 || b.hitCd <= 0);
      // lateral push relative to track (positional only, gentle)
      const latPart = nx * T.nx[a.idx] + ny * T.ny[a.idx];
      if(!a.isPlayer){
        a.ai.lat = clamp(a.ai.lat - latPart * pen * 0.8, -(HALF_W - 26), HALF_W - 26);
      } else {
        a.x -= nx * pen * 0.7; a.y -= ny * pen * 0.7;
      }
      if(!b.isPlayer){
        b.ai.lat = clamp(b.ai.lat + latPart * pen * 0.8, -(HALF_W - 26), HALF_W - 26);
      } else {
        b.x += nx * pen * 0.7; b.y += ny * pen * 0.7;
      }
      if(freshHit && closing > 20){
        a.hitCd = 0.45; b.hitCd = 0.45;
        // velocity exchange: player feels a bump, AI loses a little pace
        if(a.isPlayer){ a.vx -= nx * closing * 0.42; a.vy -= ny * closing * 0.42; }
        else if(closing > 50) a.ai.v = Math.max(190, a.ai.v - Math.min(70, closing * 0.16));
        if(b.isPlayer){ b.vx += nx * closing * 0.42; b.vy += ny * closing * 0.42; }
        else if(closing > 50) b.ai.v = Math.max(190, b.ai.v - Math.min(70, closing * 0.16));
        if(closing > 95 && hasPlayer){
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          burstSparks(mx, my, Math.atan2(ny, nx), 2, 10);
          sfx('crash', { vol: clamp(0.35 + closing / 800, 0.4, 0.85) });
          addShake(clamp(closing / 55, 2, 9));
          camKick(0.035);
          hitStop = Math.max(hitStop, 0.035);
        }
      }
    }
  }
}

/* ───────────── player vs dynamic track objects ───────────── */
function playerTrackObjects(c){
  const L = race.T.L;
  const pads = race.items.pads;
  for(let i = 0; i < pads.length; i++){
    const p = pads[i]; const ds = wrapDelta(c.s - p.s, L);
    if(ds > -32 && ds < 46 && Math.abs(c.lat - p.lat) < 56 && c.padCd <= 0 && c.boostT <= 0.05){
      c.padCd = 1.2;
      startBoost(c, 2, 'pad');
    }
  }
  const pk = race.items.pickups;
  for(let i = 0; i < pk.length; i++){
    const it = pk[i]; if(race.time < it.readyAt) continue;
    const dx = c.x - it.x, dy = c.y - it.y;
    if(dx * dx + dy * dy < 44 * 44){
      it.readyAt = race.time + 11;
      sfx('pickup');
      startBoost(c, 3, 'nitro');
      burstSparks(c.x, c.y, c.ang + PI, 3, 16);
    }
  }
  const oils = race.items.oils;
  if(c.oilCd <= 0){
    for(let i = 0; i < oils.length; i++){
      const o = oils[i]; const dx = c.x - o.x, dy = c.y - o.y;
      if(dx * dx + dy * dy < 52 * 52){
        c.oilCd = 1.6; c.oilT = 1.05; c.wob = Math.random() * 6;
        c.vx *= 0.78; c.vy *= 0.78;
        sfx('oil', { vol: 0.7 });
        addShake(4);
        popup('오일 슬릭!', '#b28cff', 1);
        burstSmoke(c.x, c.y, 6, 0.9);
        break;
      }
    }
  }
}

/* ───────────── ranking & camera ───────────── */
function computeRanks(){
  const cars = race.cars.slice();
  cars.sort(function(a, b){
    if(a.finished && b.finished) return a.finishTime - b.finishTime;
    if(a.finished) return -1;
    if(b.finished) return 1;
    return b.progress - a.progress;
  });
  for(let i = 0; i < cars.length; i++) cars[i].rank = i + 1;
  race.order = cars;
  const p = race.player;
  if(gameState === 'race' && race.time > 2.5 && p.rank < p.rankPrev && !p.finished){
    sfx('overtake', { vol: 0.45 });
    popup('추월! ' + p.rank + '위', '#a4ff7c', 2);
  }
  p.rankPrev = p.rank;
}

function camKick(v){ cam.kick = Math.min(0.2, cam.kick + v); }
function addShake(v){ cam.shake = Math.min(18, cam.shake + v); }

function updateCamera(dt, snap){
  const c = race.player, T = race.T;
  const sp = Math.hypot(c.vx, c.vy);
  let vAng = c.ang;
  if(sp > 110) vAng = Math.atan2(c.vy, c.vx);
  else if(c.ai) vAng = c.ang;
  const la = 26 + Math.min(155, sp * 0.115);
  const blendAng = c.ang + angDiff(c.ang, vAng) * 0.45;
  const tx = c.x + Math.cos(blendAng) * la, ty = c.y + Math.sin(blendAng) * la;
  if(snap){ cam.x = tx; cam.y = ty; cam.ang = c.ang; cam.zoom = baseZoom() * 1.0; cam.kick = 0; cam.shake = 0; }
  else {
    const k = 1 - Math.exp(-dt * 7.5);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    const angT = c.ang + (c.drift.on ? angDiff(c.ang, vAng) * 0.32 : 0) + c.steer * 0.045;
    cam.ang = angLerp(cam.ang, angT, 1 - Math.exp(-dt * 5.6));
    const bz = baseZoom();
    const driftingNow = c.drift.on ? 1 : 0;
    const boosting = c.boostT > 0 ? 1 : 0;
    const zT = bz * (1.025 - 0.10 * clamp(sp / PHYS.VMAX, 0, 1.38) - 0.045 * boosting + 0.028 * driftingNow) - cam.kick * 0.5;
    cam.zoom += (zT - cam.zoom) * (1 - Math.exp(-dt * 4.2));
    cam.kick *= Math.exp(-dt * 6.0);
    cam.shake *= Math.exp(-dt * 7.0);
    if(cam.shake < 0.05) cam.shake = 0;
  }
}
/* ═══════════════════════════════════════════════════════════════════════
   FX — particles, skidmarks, popups, banners, ambient weather
   ═══════════════════════════════════════════════════════════════════════ */
const FX = {
  parts: [], pIdx: 0, MAXP: 260,
  skids: [], MAXS: 520,
  pops: [],
  sparks: {}, // tinted spark sprites
  smokeSeq: 0
};
const SPARK_COLS = { 1: '#5fd0ff', 2: '#ffab3d', 3: '#cf7bff', 4: '#6fe9ff' };

function initFX(){
  // pre-tint spark sprites (init-time only)
  const base = IMG['fx-spark'];
  const cols = { 1: '#58c8ff', 2: '#ffa53a', 3: '#cf7bff', 4: '#6fe9ff' };
  for(const k in cols){
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    g.drawImage(base, 0, 0, 64, 64);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = cols[k]; g.fillRect(0, 0, 64, 64);
    FX.sparks[k] = c;
  }
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); g.drawImage(base, 0, 0, 64, 64); FX.sparks[5] = c; // original
}

function resetFX(){
  FX.parts.length = 0; FX.pIdx = 0; FX.skids.length = 0; FX.pops.length = 0;
}

function addPart(p){
  if(FX.parts.length < FX.MAXP) FX.parts.push(p);
  else { FX.parts[FX.pIdx] = p; FX.pIdx = (FX.pIdx + 1) % FX.MAXP; }
}
function burstSparks(x, y, ang, tier, count){
  const key = tier >= 4 ? 4 : tier >= 3 ? 3 : tier >= 2 ? 2 : 1;
  for(let i = 0; i < count; i++){
    const a = ang + (Math.random() - 0.5) * 1.9;
    const sp = 130 + Math.random() * 330;
    addPart({ type: 'spark', key: key, x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.22 + Math.random() * 0.3, max: 0.5, size: 10 + Math.random() * 15 + tier * 2, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8 });
  }
}
function burstSmoke(x, y, count, scale){
  for(let i = 0; i < count; i++){
    const a = Math.random() * TAU, sp = 20 + Math.random() * 60;
    addPart({ type: 'smoke', x: x + (Math.random() - 0.5) * 16, y: y + (Math.random() - 0.5) * 16, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.45 + Math.random() * 0.4, max: 0.85, size: (26 + Math.random() * 18) * (scale || 1), rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 2 });
  }
}
function popup(text, color, tier){
  FX.pops.push({ text: text, color: color || '#ffffff', tier: tier || 1, t: 0, life: 1.25 });
  if(FX.pops.length > 4) FX.pops.shift();
}

function emitCarFX(c, dt){
  const speed = Math.hypot(c.vx, c.vy);
  const fx = Math.cos(c.ang), fy = Math.sin(c.ang), rx = -fy, ry = fx;
  let drifting = false, tier = 0;
  if(c.isPlayer){ drifting = c.drift.on && speed > 150; tier = c.drift.tier; }
  else { drifting = Math.abs(c.ai.driftVis) > 0.14 && c.ai.v > 300; tier = 2; }

  if(drifting){
    // smoke from both rear wheels
    c.smokeAcc += dt * (24 + 16 * (tier / 3));
    while(c.smokeAcc >= 1){
      c.smokeAcc -= 1;
      const side = (FX.smokeSeq++ & 1) ? 1 : -1;
      const wx = c.x - fx * 26 + rx * 17 * side, wy = c.y - fy * 26 + ry * 17 * side;
      addPart({ type: 'smoke', x: wx, y: wy, vx: c.vx * 0.08 + (Math.random() - 0.5) * 30, vy: c.vy * 0.08 + (Math.random() - 0.5) * 30,
        life: 0.5 + Math.random() * 0.35, max: 0.85, size: 22 + Math.random() * 16, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 1.6 });
    }
    // skidmarks
    const ax = c.x - fx * 24 + rx * 16, ay = c.y - fy * 24 + ry * 16;
    const bx = c.x - fx * 24 - rx * 16, by = c.y - fy * 24 - ry * 16;
    if(c.skidA && c.skidB && Math.hypot(ax - c.skidA.x, ay - c.skidA.y) < 30 && Math.hypot(bx - c.skidB.x, by - c.skidB.y) < 30){
      pushSkid(c.skidA.x, c.skidA.y, ax, ay, 5);
      pushSkid(c.skidB.x, c.skidB.y, bx, by, 5);
    }
    c.skidA = { x: ax, y: ay }; c.skidB = { x: bx, y: by };
    // sparks when charged (player) or AI drifting
    if(tier >= 1 || !c.isPlayer){
      const cnt = c.isPlayer ? (tier >= 3 ? 3 : tier >= 2 ? 2 : 1) : 1;
      for(let k = 0; k < cnt; k++){
        if(Math.random() < dt * (26 + tier * 14)){
          const side = Math.random() < 0.5 ? 1 : -1;
          const wx = c.x - fx * 30 + rx * 17 * side, wy = c.y - fy * 30 + ry * 17 * side;
          const key = c.isPlayer ? (tier >= 4 ? 4 : tier >= 3 ? 3 : tier >= 2 ? 2 : 1) : 2;
          addPart({ type: 'spark', key: key, x: wx, y: wy, vx: c.vx * 0.25 - fx * (80 + Math.random() * 120) + (Math.random() - 0.5) * 120, vy: c.vy * 0.25 - fy * (80 + Math.random() * 120) + (Math.random() - 0.5) * 120,
            life: 0.2 + Math.random() * 0.25, max: 0.45, size: 9 + Math.random() * 11 + tier * 2, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 10 });
        }
      }
    }
  } else {
    c.skidA = null; c.skidB = null; c.smokeAcc = 0;
  }
  // boost embers
  if(c.boostT > 0 && speed > 200){
    if(Math.random() < dt * 42){
      const side = Math.random() < 0.5 ? 1 : -1;
      addPart({ type: 'spark', key: c.isPlayer ? (c.boostKind === 4 ? 4 : c.boostTier >= 3 ? 3 : c.boostTier >= 2 ? 2 : 1) : 2,
        x: c.x - fx * 40 + rx * 12 * side, y: c.y - fy * 40 + ry * 12 * side,
        vx: c.vx * 0.2 - fx * (120 + Math.random() * 140), vy: c.vy * 0.2 - fy * (120 + Math.random() * 140),
        life: 0.16 + Math.random() * 0.2, max: 0.4, size: 8 + Math.random() * 10, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 9 });
    }
  }
}
function pushSkid(x1, y1, x2, y2, w){
  const s = { x1: x1, y1: y1, x2: x2, y2: y2, born: race.time, w: w };
  if(FX.skids.length < FX.MAXS) FX.skids.push(s);
  else { FX.skids.shift(); FX.skids.push(s); }
}

function updateFX(dt){
  // particles
  const parts = FX.parts;
  for(let i = parts.length - 1; i >= 0; i--){
    const p = parts[i];
    p.life -= dt;
    if(p.life <= 0){ parts[i] = parts[parts.length - 1]; parts.pop(); if(FX.pIdx >= parts.length) FX.pIdx = 0; continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    const drag = p.type === 'spark' ? Math.exp(-dt * 3.2) : Math.exp(-dt * 1.2);
    p.vx *= drag; p.vy *= drag; p.rot += (p.vr || 0) * dt;
    if(p.type === 'smoke') p.size += dt * 34;
  }
  // skidmarks age out
  const sk = FX.skids; const now = race ? race.time : 0;
  while(sk.length && now - sk[0].born > 9) sk.shift();
  // popups
  for(let i = FX.pops.length - 1; i >= 0; i--){ FX.pops[i].t += dt; if(FX.pops[i].t > FX.pops[i].life) FX.pops.splice(i, 1); }
  if(race && race.banner){ race.banner.t += dt; if(race.banner.t > race.banner.dur) race.banner = null; }
}

function drawSkidmarks(g){
  const sk = FX.skids; if(!sk.length) return;
  const now = race.time;
  g.lineCap = 'round'; g.lineJoin = 'round';
  const buckets = [[], [], [], [], [], []];
  for(let i = 0; i < sk.length; i++){
    const s = sk[i]; const age = (now - s.born) / 9;
    if(age >= 1) continue;
    const bi = Math.min(5, Math.floor((1 - age) * 6));
    buckets[bi].push(s);
  }
  for(let b = 0; b < 6; b++){
    const arr = buckets[b]; if(!arr.length) continue;
    g.strokeStyle = 'rgba(16,12,20,' + (0.10 + b * 0.075).toFixed(2) + ')';
    g.lineWidth = 5;
    g.beginPath();
    for(let i = 0; i < arr.length; i++){ const s = arr[i]; g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); }
    g.stroke();
  }
}

function drawParticles(g, layer){
  const parts = FX.parts;
  // smoke layer under cars, particles layer above — draw smoke first
  for(let i = 0; i < parts.length; i++){
    const p = parts[i]; if(p.type !== 'smoke') continue;
    const a = clamp(p.life / (p.max * 0.6), 0, 1) * 0.55;
    if(a <= 0.01) continue;
    g.globalAlpha = a;
    const s = p.size;
    g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
    g.drawImage(IMG['fx-smoke'], -s / 2, -s / 2, s, s * (IMG['fx-smoke'].height / IMG['fx-smoke'].width));
    g.restore();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'lighter';
  for(let i = 0; i < parts.length; i++){
    const p = parts[i]; if(p.type !== 'spark') continue;
    const spr = FX.sparks[p.key] || FX.sparks[5];
    const k = clamp(p.life / p.max, 0, 1);
    g.globalAlpha = k * (0.9 + 0.35 * Math.sin(p.life * 60));
    const s = p.size * (0.55 + 0.55 * k);
    g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
    g.drawImage(spr, -s / 2, -s / 2, s, s);
    g.restore();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
/* ═══════════════════════════════════════════════════════════════════════
   RENDER — world, cars, HUD, title, results, pause (all canvas)
   ═══════════════════════════════════════════════════════════════════════ */
let L = null;
const UI = { logo: null, digits: {}, vignette: null, speedlines: null, tint: null, shade: null, gradients: {}, shadow: {}, mote: null, leaf: [], glow: null };
const TITLE = { t: 0, cardPulse: 0 };
let weather = { motes: [], rain: [], leaves: [] };

function computeLayout(){
  portrait = W < H * 0.86;
  const sT = portrait ? clamp(W / 430, 0.72, 1.3) : clamp(Math.min(W / 844, H / 390), 0.68, 1.7);
  L = { portrait: portrait, sT: sT, touch: null, title: null };
  if(!portrait){
    const bw = 844 * sT, bh = 390 * sT; const ox = (W - bw) / 2, oy = (H - bh) / 2;
    L.title = {
      landscape: true, ox: ox, oy: oy, s: sT,
      logo: { x: ox + 18 * sT, y: oy + 16 * sT, w: 404 * sT, h: 404 * sT * (340 / 1180) },
      tag: { x: ox + 34 * sT, y: oy + 158 * sT },
      start: { x: ox + 30 * sT, y: oy + 196 * sT, w: 262 * sT, h: 78 * sT },
      best: { x: ox + 32 * sT, y: oy + 304 * sT },
      cards: [0, 1, 2].map(function(i){ return { x: ox + (318 + i * 164) * sT, y: oy + 62 * sT, w: 152 * sT, h: 256 * sT }; }),
      hint: { x: ox + 32 * sT, y: oy + 374 * sT }
    };
  } else {
    const bw = 430 * sT, bh = 806 * sT; const ox = (W - bw) / 2; const oy = safeT + Math.max(0, (H - safeT - safeB - bh) / 2);
    L.title = {
      landscape: false, ox: ox, oy: oy, s: sT,
      logo: { x: ox + 12 * sT, y: oy + 14 * sT, w: 406 * sT, h: 406 * sT * (340 / 1180) },
      tag: { x: ox + 215 * sT, y: oy + 158 * sT },
      start: { x: ox + 70 * sT, y: oy + 566 * sT, w: 290 * sT, h: 76 * sT },
      best: { x: ox + 215 * sT, y: oy + 546 * sT },
      cards: [0, 1, 2].map(function(i){ return { x: ox + 30 * sT, y: oy + (186 + i * 120) * sT, w: 370 * sT, h: 110 * sT }; }),
      hint: { x: ox + 215 * sT, y: oy + 706 * sT }
    };
  }
  // touch controls
  if(portrait){
    const bx = clamp(W / 390, 0.8, 1.2);
    L.touch = {
      left:  { x: 58 * bx, y: H - 96 * bx - safeB, r: 38 * bx },
      right: { x: 146 * bx, y: H - 96 * bx - safeB, r: 38 * bx },
      drift: { x: W - 62 * bx, y: H - 108 * bx - safeB, r: 46 * bx },
      brake: { x: W - 140 * bx, y: H - 78 * bx - safeB, r: 30 * bx },
      bs: bx
    };
  } else {
    const bx = clamp(Math.min(W, H) / 390, 0.8, 1.35);
    L.touch = {
      left:  { x: 62 * bx, y: H - 60 * bx - safeB, r: 37 * bx },
      right: { x: 148 * bx, y: H - 60 * bx - safeB, r: 37 * bx },
      drift: { x: W - 66 * bx, y: H - 68 * bx - safeB, r: 46 * bx },
      brake: { x: W - 146 * bx, y: H - 44 * bx - safeB, r: 29 * bx },
      bs: bx
    };
  }
  layoutDirty = false;
  mkOverlays();
}

/* ───────────── overlays & prerendered UI art ───────────── */
function buildLogo(){
  const c = document.createElement('canvas'); c.width = 1180; c.height = 340; const g = c.getContext('2d');
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  // DRIFT RALLY ribbon
  g.save(); g.translate(14, 76); g.transform(1, 0, -0.17, 1, 0, 0);
  g.font = '400 62px "DRTitle"';
  g.strokeStyle = '#2a0d24'; g.lineWidth = 12; g.strokeText('DRIFT RALLY', 0, 0);
  const gr0 = g.createLinearGradient(0, -52, 0, 6); gr0.addColorStop(0, '#fff59a'); gr0.addColorStop(1, '#ffb31e');
  g.fillStyle = gr0; g.fillText('DRIFT RALLY', 0, 0);
  g.restore();
  // Korean title
  g.save(); g.translate(10, 238); g.transform(1, 0, -0.07, 1, 0, 0);
  g.font = '400 128px "DRTitle"';
  g.shadowColor = 'rgba(255,96,20,0.95)'; g.shadowBlur = 36;
  g.strokeStyle = '#240a20'; g.lineWidth = 26; g.strokeText('드리프트 랠리', 0, 0);
  g.shadowBlur = 0;
  const gr = g.createLinearGradient(0, -104, 0, 12);
  gr.addColorStop(0, '#fffbd0'); gr.addColorStop(0.42, '#ffe14d'); gr.addColorStop(0.74, '#ff8f1f'); gr.addColorStop(1, '#ff4b3a');
  g.fillStyle = gr; g.fillText('드리프트 랠리', 0, 0);
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.strokeText('드리프트 랠리', 0, 0);
  g.restore();
  // badge
  g.save(); g.translate(700, 30); g.rotate(0.10);
  g.fillStyle = '#ff3d5a'; rr(g, 0, 0, 150, 50, 14); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 4; rr(g, 0, 0, 150, 50, 14); g.stroke();
  g.fillStyle = '#fff'; g.font = '400 30px "DRTitle"'; g.textAlign = 'center'; g.fillText('시즌 1', 75, 37);
  g.restore();
  UI.logo = c;
}
function buildDigit(txt, color, glowCol){
  const c = document.createElement('canvas'); c.width = 520; c.height = 340; const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  let fs = 250; g.font = '400 ' + fs + 'px "DRTitle"';
  try{ const w = g.measureText(txt).width; if(w > 400) fs = Math.floor(fs * 400 / w); }catch(e){}
  g.font = '400 ' + fs + 'px "DRTitle"';
  g.shadowColor = glowCol; g.shadowBlur = 46;
  g.strokeStyle = '#1c0b26'; g.lineWidth = Math.max(14, fs * 0.14); g.strokeText(txt, 260, 180);
  g.shadowBlur = 0;
  const gr = g.createLinearGradient(0, 40, 0, 310); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, color); gr.addColorStop(1, color);
  g.fillStyle = gr; g.fillText(txt, 260, 180);
  g.lineWidth = Math.max(3, fs * 0.025); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.strokeText(txt, 260, 180);
  return c;
}
function mkOverlays(){
  // logo & digits once
  if(!UI.logo) buildLogo();
  if(!UI.digits['3']){
    UI.digits['3'] = buildDigit('3', '#ffe14d', 'rgba(255,140,30,0.9)');
    UI.digits['2'] = buildDigit('2', '#ffe14d', 'rgba(255,140,30,0.9)');
    UI.digits['1'] = buildDigit('1', '#ffe14d', 'rgba(255,140,30,0.9)');
    UI.digits['GO!'] = buildDigit('GO!', '#8dff8f', 'rgba(60,255,120,0.9)');
  }
  // vignette
  const v = document.createElement('canvas'); v.width = Math.max(2, Math.round(W / 2)); v.height = Math.max(2, Math.round(H / 2));
  const vg = v.getContext('2d');
  const gr = vg.createRadialGradient(v.width / 2, v.height / 2, Math.min(v.width, v.height) * 0.34, v.width / 2, v.height / 2, Math.hypot(v.width, v.height) * 0.56);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.72, 'rgba(0,0,0,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)');
  vg.fillStyle = gr; vg.fillRect(0, 0, v.width, v.height);
  UI.vignette = v;
  // speedlines
  const slc = document.createElement('canvas'); slc.width = 512; slc.height = 512; const sg = slc.getContext('2d');
  const rnd = mulberry32(99);
  sg.translate(256, 256);
  for(let i = 0; i < 90; i++){
    const a = rnd() * TAU, r0 = 150 + rnd() * 50, r1 = 275 + rnd() * 100, w = 0.008 + rnd() * 0.018;
    sg.beginPath(); sg.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    sg.lineTo(Math.cos(a - w) * r1, Math.sin(a - w) * r1); sg.lineTo(Math.cos(a + w) * r1, Math.sin(a + w) * r1); sg.closePath();
    sg.fillStyle = 'rgba(255,255,255,' + (0.05 + rnd() * 0.16).toFixed(3) + ')'; sg.fill();
  }
  UI.speedlines = slc;
  // glow & mote sprites
  if(!UI.glow){
    const g1 = document.createElement('canvas'); g1.width = 64; g1.height = 64; const gg = g1.getContext('2d');
    const rg = gg.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.4, 'rgba(255,255,255,0.45)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    gg.fillStyle = rg; gg.fillRect(0, 0, 64, 64); UI.glow = g1;
    // leaf sprites
    const cols = ['#ff7a2f', '#ffb13d', '#e94a2b', '#ffd166'];
    UI.leaf = cols.map(function(col, i){
      const c = document.createElement('canvas'); c.width = 32; c.height = 32; const g = c.getContext('2d');
      g.translate(16, 16); g.rotate(i * 0.7);
      g.fillStyle = col; g.beginPath(); g.moveTo(0, -12); g.quadraticCurveTo(10, -4, 0, 12); g.quadraticCurveTo(-10, -4, 0, -12); g.fill();
      g.strokeStyle = 'rgba(90,30,10,0.5)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -9); g.lineTo(0, 9); g.stroke();
      return c;
    });
  }
  // title shade (left/bottom dark)
  const sh = document.createElement('canvas'); sh.width = Math.max(2, Math.round(W / 2)); sh.height = Math.max(2, Math.round(H / 2));
  const hg = sh.getContext('2d');
  let grd;
  if(!portrait){
    grd = hg.createLinearGradient(0, 0, sh.width, 0);
    grd.addColorStop(0, 'rgba(10,6,24,0.88)'); grd.addColorStop(0.34, 'rgba(10,6,24,0.62)'); grd.addColorStop(0.55, 'rgba(10,6,24,0.10)'); grd.addColorStop(1, 'rgba(10,6,24,0.30)');
    hg.fillStyle = grd; hg.fillRect(0, 0, sh.width, sh.height);
    const g2 = hg.createLinearGradient(0, sh.height * 0.6, 0, sh.height);
    g2.addColorStop(0, 'rgba(10,6,24,0)'); g2.addColorStop(1, 'rgba(10,6,24,0.72)');
    hg.fillStyle = g2; hg.fillRect(0, 0, sh.width, sh.height);
  } else {
    grd = hg.createLinearGradient(0, 0, 0, sh.height);
    grd.addColorStop(0, 'rgba(10,6,24,0.72)'); grd.addColorStop(0.3, 'rgba(10,6,24,0.34)'); grd.addColorStop(0.62, 'rgba(10,6,24,0.60)'); grd.addColorStop(1, 'rgba(10,6,24,0.92)');
    hg.fillStyle = grd; hg.fillRect(0, 0, sh.width, sh.height);
  }
  UI.shade = sh;
  // gradients (created once per layout)
  UI.gradients.start = ctx.createLinearGradient(0, 0, 0, 90);
  UI.gradients.start.addColorStop(0, '#fff27a'); UI.gradients.start.addColorStop(0.5, '#ff9e2a'); UI.gradients.start.addColorStop(1, '#ff4f34');
  UI.gradients.blue = ctx.createLinearGradient(0, 0, 0, 90);
  UI.gradients.blue.addColorStop(0, '#8be9ff'); UI.gradients.blue.addColorStop(1, '#2a7cff');
  UI.gradients.panel = ctx.createLinearGradient(0, 0, 0, H);
  UI.gradients.panel.addColorStop(0, 'rgba(22,14,48,0.94)'); UI.gradients.panel.addColorStop(1, 'rgba(10,6,26,0.96)');
  // shadow silhouettes for cars
  for(const nm of ['car-player', 'car-rival1', 'car-rival2', 'car-rival3']){
    if(UI.shadow[nm]) continue;
    const im = IMG[nm]; const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
    if(im && im.width){
      const w = 124, h = w * im.height / im.width;
      g.drawImage(im, 2, (64 - h) / 2, w, h);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, 128, 64);
    }
    UI.shadow[nm] = c;
  }
  // theme tint overlay
  const tn = document.createElement('canvas'); tn.width = Math.max(2, Math.round(W / 2)); tn.height = Math.max(2, Math.round(H / 2));
  const tg = tn.getContext('2d');
  const key = race ? race.cd.theme.key : (CIRCUITS[selCircuit] || CIRCUITS[0]).theme.key;
  if(key === 'coast'){
    const g1 = tg.createLinearGradient(0, 0, tn.width, tn.height);
    g1.addColorStop(0, 'rgba(255,166,70,0.22)'); g1.addColorStop(0.5, 'rgba(255,120,60,0.05)'); g1.addColorStop(1, 'rgba(120,30,60,0.16)');
    tg.fillStyle = g1; tg.fillRect(0, 0, tn.width, tn.height);
  } else if(key === 'city'){
    tg.fillStyle = 'rgba(30,20,120,0.16)'; tg.fillRect(0, 0, tn.width, tn.height);
    const g1 = tg.createLinearGradient(0, 0, tn.width, 0);
    g1.addColorStop(0, 'rgba(255,40,220,0.16)'); g1.addColorStop(0.5, 'rgba(0,0,0,0)'); g1.addColorStop(1, 'rgba(0,220,255,0.16)');
    tg.fillStyle = g1; tg.fillRect(0, 0, tn.width, tn.height);
  } else {
    const g1 = tg.createLinearGradient(0, 0, 0, tn.height);
    g1.addColorStop(0, 'rgba(255,170,70,0.16)'); g1.addColorStop(1, 'rgba(90,30,10,0.20)');
    tg.fillStyle = g1; tg.fillRect(0, 0, tn.width, tn.height);
  }
  UI.tint = tn;
  // combined tint + vignette overlay (one blit per frame instead of two)
  const at = document.createElement('canvas'); at.width = tn.width; at.height = tn.height;
  const ag = at.getContext('2d'); ag.drawImage(tn, 0, 0); ag.drawImage(v, 0, 0, at.width, at.height);
  UI.atmo = at;
  // weather particles
  const rnd2 = mulberry32(2024);
  weather = { motes: [], rain: [], leaves: [] };
  for(let i = 0; i < 26; i++) weather.motes.push({ x: rnd2() * W, y: rnd2() * H, r: 2 + rnd2() * 4, ph: rnd2() * TAU, sp: 8 + rnd2() * 18 });
  for(let i = 0; i < 70; i++) weather.rain.push({ x: rnd2() * W, y: rnd2() * H, len: 12 + rnd2() * 22, sp: 700 + rnd2() * 500 });
  for(let i = 0; i < 22; i++) weather.leaves.push({ x: rnd2() * W, y: rnd2() * H, rot: rnd2() * TAU, vr: (rnd2() - 0.5) * 3, vx: -20 + rnd2() * 60, vy: 26 + rnd2() * 46, s: 12 + rnd2() * 14, k: Math.floor(rnd2() * 4), ph: rnd2() * TAU });
}

/* ───────────── helpers ───────────── */
function drawStar(c, x, y, r, fill){
  c.beginPath();
  for(let i = 0; i < 10; i++){
    const a = -PI / 2 + i * PI / 5; const rr2 = i % 2 === 0 ? r : r * 0.45;
    if(i === 0) c.moveTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); else c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2);
  }
  c.closePath(); c.fillStyle = fill; c.fill();
}
function drawIconButton(c, id, x, y, r, kind, mutedFlag){
  // circle bg
  c.fillStyle = (kind === 'mute' && mutedFlag) ? 'rgba(200,50,70,0.85)' : 'rgba(10,8,26,0.62)';
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.lineWidth = Math.max(1.5, r * 0.08); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.stroke();
  c.strokeStyle = '#ffffff'; c.fillStyle = '#ffffff'; c.lineWidth = Math.max(2, r * 0.13); c.lineCap = 'round'; c.lineJoin = 'round';
  const s = r * 0.5;
  if(kind === 'pause'){
    c.fillRect(x - s * 0.62, y - s * 0.78, s * 0.44, s * 1.56);
    c.fillRect(x + s * 0.18, y - s * 0.78, s * 0.44, s * 1.56);
  } else if(kind === 'mute'){
    // speaker
    c.beginPath(); c.moveTo(x - s, y - s * 0.34); c.lineTo(x - s * 0.45, y - s * 0.34); c.lineTo(x + s * 0.12, y - s * 0.88); c.lineTo(x + s * 0.12, y + s * 0.88); c.lineTo(x - s * 0.45, y + s * 0.34); c.lineTo(x - s, y + s * 0.34); c.closePath(); c.fill();
    if(!mutedFlag){
      c.beginPath(); c.arc(x + s * 0.28, y, s * 0.55, -PI * 0.3, PI * 0.3); c.stroke();
      c.beginPath(); c.arc(x + s * 0.28, y, s * 0.95, -PI * 0.3, PI * 0.3); c.stroke();
    } else {
      c.beginPath(); c.moveTo(x + s * 0.4, y - s * 0.45); c.lineTo(x + s * 0.98, y + s * 0.45); c.moveTo(x + s * 0.98, y - s * 0.45); c.lineTo(x + s * 0.4, y + s * 0.45); c.stroke();
    }
  } else if(kind === 'fullscreen'){
    const q = s * 0.9;
    c.beginPath();
    c.moveTo(x - q, y - q * 0.25); c.lineTo(x - q, y - q); c.lineTo(x - q * 0.25, y - q);
    c.moveTo(x + q * 0.25, y - q); c.lineTo(x + q, y - q); c.lineTo(x + q, y - q * 0.25);
    c.moveTo(x + q, y + q * 0.25); c.lineTo(x + q, y + q); c.lineTo(x + q * 0.25, y + q);
    c.moveTo(x - q * 0.25, y + q); c.lineTo(x - q, y + q); c.lineTo(x - q, y + q * 0.25);
    c.stroke();
  }
}

/* ───────────── world drawing ───────────── */
function drawRaceWorld(){
  const T = race.T, th = race.cd.theme;
  ctx.fillStyle = th.clear; ctx.fillRect(0, 0, W, H);
  const sh = cam.shake;
  const sx = sh > 0.05 ? (Math.random() * 2 - 1) * sh * 0.7 : 0;
  const sy = sh > 0.05 ? (Math.random() * 2 - 1) * sh * 0.7 : 0;
  ctx.save();
  ctx.translate(W / 2 + sx, H / 2 + sy);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.rotate(-cam.ang - PI / 2);
  ctx.translate(-cam.x, -cam.y);
  const rad = Math.hypot(W, H) / (2 * cam.zoom) + 90;
  const vx0 = cam.x - rad, vx1 = cam.x + rad, vy0 = cam.y - rad, vy1 = cam.y + rad;
  const chunks = race.world.chunks;
  for(let i = 0; i < chunks.length; i++){
    const c = chunks[i];
    if(c.x + CHUNK < vx0 || c.x > vx1 || c.y + CHUNK < vy0 || c.y > vy1) continue;
    ctx.drawImage(c.cv, c.x, c.y, CHUNK, CHUNK);
  }
  drawSkidmarks(ctx);
  // oil slicks
  const oils = race.items.oils, oilImg = IMG['item-oil'];
  for(let i = 0; i < oils.length; i++){
    const o = oils[i]; if(o.x < vx0 || o.x > vx1 || o.y < vy0 || o.y > vy1) continue;
    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.ang);
    ctx.globalAlpha = 0.88;
    ctx.drawImage(oilImg, -62, -44, 124, 88);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // boost pads (generated chevron sprite, pulsing)
  const pads = race.items.pads, padImg = IMG['pad-boost'];
  const pgl = (Math.sin(race.time * 6) + 1) / 2;
  for(let i = 0; i < pads.length; i++){
    const p = pads[i]; if(p.x < vx0 || p.x > vx1 || p.y < vy0 || p.y > vy1) continue;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang + PI / 2);
    const hh = 112 + pgl * 8, ww = hh * padImg.width / padImg.height;
    ctx.globalAlpha = 0.66 + pgl * 0.16;
    ctx.drawImage(padImg, -ww / 2, -hh / 2, ww, hh);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.16 + pgl * 0.18;
    ctx.drawImage(padImg, -ww / 2, -hh / 2, ww, hh);
    ctx.restore();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // nitro pickups
  const pk = race.items.pickups, pkImg = IMG['item-boost'];
  for(let i = 0; i < pk.length; i++){
    const it = pk[i]; if(race.time < it.readyAt) continue;
    if(it.x < vx0 - 60 || it.x > vx1 + 60 || it.y < vy0 - 60 || it.y > vy1 + 60) continue;
    const bob = Math.sin(race.time * 4 + it.phase) * 5;
    ctx.save(); ctx.translate(it.x, it.y + bob);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.3 * Math.sin(race.time * 5 + it.phase);
    ctx.fillStyle = '#5fd0ff'; ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.save(); ctx.rotate(Math.sin(race.time * 2 + it.phase) * 0.25);
    const hh = 60, ww = hh * pkImg.width / pkImg.height;
    ctx.drawImage(pkImg, -ww / 2, -hh / 2, ww, hh);
    ctx.restore();
    ctx.restore();
  }
  // shadows
  for(let i = 0; i < race.cars.length; i++){
    const c = race.cars[i]; const shd = UI.shadow[c.sprite]; if(!shd) continue;
    ctx.save(); ctx.translate(c.x + 5, c.y + 7); ctx.rotate(c.ang); ctx.globalAlpha = 0.38;
    ctx.drawImage(shd, -52, -26, 104, 52);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  // cars
  for(let i = 0; i < race.cars.length; i++) drawCar(ctx, race.cars[i]);
  drawParticles(ctx);
  ctx.restore();

  // ── screen-space overlays ──
  const key = th.key;
  // weather
  const tNow = performance.now() / 1000;
  if(key === 'coast'){
    ctx.globalCompositeOperation = 'lighter';
    for(const m of weather.motes){
      const x = ((m.x + tNow * m.sp * 1.5) % (W + 40)) - 20, y = m.y + Math.sin(tNow * 1.2 + m.ph) * 12;
      ctx.globalAlpha = 0.25 + 0.25 * Math.sin(tNow * 2 + m.ph);
      ctx.drawImage(UI.glow, x - m.r * 2, y - m.r * 2, m.r * 4, m.r * 4);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  } else if(key === 'city'){
    ctx.strokeStyle = 'rgba(160,200,255,0.30)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    ctx.beginPath();
    for(const r of weather.rain){
      const y = (r.y + tNow * r.sp) % (H + 40) - 20, x = ((r.x - tNow * r.sp * 0.32) % (W + 100) + W + 100) % (W + 100) - 60;
      ctx.moveTo(x, y); ctx.lineTo(x - r.len * 0.32, y + r.len);
    }
    ctx.stroke();
  } else if(key === 'autumn'){
    for(const lf of weather.leaves){
      const x = ((lf.x + tNow * lf.vx + Math.sin(tNow * 1.4 + lf.ph) * 30) % (W + 60) + W + 60) % (W + 60) - 30;
      const y = (lf.y + tNow * lf.vy) % (H + 60) - 30;
      ctx.save(); ctx.translate(x, y); ctx.rotate(lf.rot + tNow * lf.vr); ctx.globalAlpha = 0.85;
      ctx.drawImage(UI.leaf[lf.k], -lf.s / 2, -lf.s / 2, lf.s, lf.s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  // boost speedlines
  const p = race.player;
  if(p.boostT > 0 && gameState !== 'results'){
    const k = clamp(p.boostT / 0.9, 0.25, 1);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(tNow * 0.55);
    const sz = Math.hypot(W, H) * 1.25;
    ctx.globalAlpha = 0.55 * k;
    ctx.drawImage(UI.speedlines, -sz / 2, -sz / 2, sz, sz);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if(UI.atmo) ctx.drawImage(UI.atmo, 0, 0, W, H);
}

function drawCar(ctx, c){
  const img = IMG[c.sprite]; if(!img || !img.width) return;
  const len = 100, wid = len * img.height / img.width;
  const fx = Math.cos(c.ang), fy = Math.sin(c.ang);
  // flames when boosting
  if(c.boostT > 0){
    const fl = IMG['fx-flame'];
    const tierK = c.isPlayer ? c.boostTier : 2;
    const pulse = 1 + 0.12 * Math.sin(race.time * 46 + c.idxKey);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(c.x - fx * 40, c.y - fy * 40);
    ctx.rotate(c.ang + PI);
    const fw = (c.isPlayer && c.boostKind === 4 ? 104 : 68 + tierK * 12) * pulse, fh = fw * fl.height / fl.width * 1.35;
    ctx.globalAlpha = 0.92;
    ctx.drawImage(fl, -fw * 0.22, -fh / 2, fw, fh);
    // core glow
    ctx.globalAlpha = 0.5;
    ctx.drawImage(fl, -fw * 0.05, -fh * 0.3, fw * 0.6, fh * 0.6);
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.translate(c.x, c.y); ctx.rotate(c.ang);
  // small brake light glow when braking (player)
  if(c.isPlayer && input.brake && gameState === 'race'){
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#ff2a2a'; ctx.beginPath(); ctx.ellipse(-len * 0.46, 0, 7, wid * 0.42, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  ctx.drawImage(img, -len / 2, -wid / 2, len, wid);
  ctx.restore();
}

/* ───────────── HUD ───────────── */
function hudMetrics(){
  const u = portrait ? clamp(W / 400, 0.78, 1.25) : clamp(Math.min(W / 844, H / 390), 0.72, 1.5);
  const ys = clamp(H / 390, 0.8, 1.35);
  return { u: u, ys: portrait ? u : clamp(Math.min(W / 844, H / 390), 0.74, 1.5) };
}
function drawHUD(){
  if(!race) return;
  const u = portrait ? clamp(W / 400, 0.78, 1.25) : clamp(Math.min(W / 844, H / 390), 0.74, 1.5);
  const p = race.player, T = race.T;
  const top = 10 + safeT;
  const btns = [];
  ctx.lineJoin = 'round';
  // top-left panel
  const px0 = 12 * u, py0 = top, pw = 186 * u, ph = 96 * u;
  ctx.fillStyle = 'rgba(8,6,22,0.58)'; rr(ctx, px0, py0, pw, ph, 12 * u); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.5; rr(ctx, px0, py0, pw, ph, 12 * u); ctx.stroke();
  // rank
  const rk = p.rank;
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
  ctx.font = '400 ' + Math.round(44 * u) + 'px "DRTitle"';
  ctx.fillStyle = rk === 1 ? '#ffe14d' : rk === 2 ? '#e8eefc' : rk === 3 ? '#ffb37a' : '#ffffff';
  ctx.fillText(String(rk), px0 + 44 * u, py0 + 46 * u);
  ctx.textAlign = 'left'; ctx.font = '400 ' + Math.round(16 * u) + 'px "DRUI"'; ctx.fillStyle = '#ffffff';
  ctx.fillText('위 / 4', px0 + 50 * u, py0 + 30 * u);
  // lap
  const curLap = Math.min(LAPS, p.lap + 2);
  ctx.textAlign = 'right'; ctx.font = '400 ' + Math.round(19 * u) + 'px "DRUI"'; ctx.fillStyle = '#ffe14d';
  ctx.fillText('LAP ' + curLap + '/' + LAPS, px0 + pw - 10 * u, py0 + 34 * u);
  // timer
  ctx.textAlign = 'left'; ctx.font = '700 ' + Math.round(15 * u) + 'px "DRPix"'; ctx.fillStyle = '#ffffff';
  ctx.fillText(fmtTimeShort(race.time * 1000), px0 + 12 * u, py0 + 68 * u);
  // best lap
  ctx.font = '400 ' + Math.round(12 * u) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fillText('베스트 랩 ' + fmtTimeShort(p.bestLap), px0 + 12 * u, py0 + 86 * u);

  // top-right icon buttons: [pause][mute][fullscreen]
  const r = 17 * u, gap = 44 * u, y0 = top + 20 * u;
  const bxFull = W - 14 * u - r - 4 * u, bxMute = bxFull - gap, bxPause = bxMute - gap;
  drawIconButton(ctx, 'pause', bxPause, y0, r, 'pause', false);
  drawIconButton(ctx, 'mute', bxMute, y0, r, 'mute', AudioSys.isMuted());
  drawIconButton(ctx, 'fullscreen', bxFull, y0, r, 'fullscreen', false);
  btns.push({ id: 'pause', x: bxPause, y: y0, r: 24 * u });
  btns.push({ id: 'mute', x: bxMute, y: y0, r: 24 * u });
  btns.push({ id: 'fullscreen', x: bxFull, y: y0, r: 24 * u });

  // minimap (top-right, under buttons)
  const mmW = 168 * u, mmH = 116 * u, mmX = W - 12 * u - mmW, mmY = y0 + r + 12 * u;
  if(portrait){ /* keep same corner */ }
  ctx.fillStyle = 'rgba(8,6,22,0.52)'; rr(ctx, mmX, mmY, mmW, mmH, 10 * u); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.2; rr(ctx, mmX, mmY, mmW, mmH, 10 * u); ctx.stroke();
  const mm = T.mm;
  ctx.drawImage(mm.cv, mmX + 2 * u, mmY + 2 * u, mmW - 4 * u, mmH - 4 * u);
  const ks = (mmW - 4 * u) / mm.w;
  for(let i = 0; i < race.cars.length; i++){
    const c = race.cars[i];
    const mx = mmX + 2 * u + (mm.ox + c.x * mm.sc) * ks, my = mmY + 2 * u + (mm.oy + c.y * mm.sc) * ks;
    if(c.isPlayer){
      ctx.save(); ctx.translate(mx, my); ctx.rotate(c.ang);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1b1024'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(6.5, 0); ctx.lineTo(-4, 4); ctx.lineTo(-2, 0); ctx.lineTo(-4, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = c.color; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(mx, my, 3.4 * u, 0, TAU); ctx.fill(); ctx.stroke();
    }
  }

  // ── bottom-center: speed + drift gauge ──
  const scx = W / 2, scy = portrait ? H - 238 * u : H - 20 * u;
  const sr = (portrait ? 44 : 48) * u;
  const spd = Math.hypot(p.vx, p.vy) * PHYS.KMH;
  const spdNorm = clamp(Math.hypot(p.vx, p.vy) / (PHYS.VMAX * 1.34), 0, 1);
  // top-half arc gauge
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(8,6,22,0.62)'; ctx.lineWidth = sr * 0.26;
  ctx.beginPath(); ctx.arc(scx, scy, sr, PI * 1.12, PI * 1.88); ctx.stroke();
  ctx.strokeStyle = p.boostT > 0 ? '#7fe6ff' : (spdNorm > 0.82 ? '#ff8a3c' : '#ffe14d');
  ctx.lineWidth = sr * 0.14;
  ctx.beginPath(); ctx.arc(scx, scy, sr, PI * 1.12, PI * (1.12 + 0.76 * spdNorm)); ctx.stroke();
  ctx.lineCap = 'butt';
  // digits
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = '400 ' + Math.round(33 * u) + 'px "DRTitle"'; ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10,6,22,0.85)'; ctx.lineWidth = 5 * u; ctx.lineJoin = 'round';
  const spdTxt = String(Math.max(0, Math.round(spd)));
  ctx.strokeText(spdTxt, scx, scy - 5 * u); ctx.fillText(spdTxt, scx, scy - 5 * u);
  ctx.font = '400 ' + Math.round(11 * u) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.strokeStyle = 'rgba(10,6,22,0.8)'; ctx.lineWidth = 3 * u;
  ctx.strokeText('km/h', scx, scy + 9 * u); ctx.fillText('km/h', scx, scy + 9 * u);

  // drift charge gauge
  const gw = (portrait ? 190 : 220) * u, gh = 13 * u;
  const gx = scx - gw / 2, gy = scy - sr - 34 * u;
  ctx.fillStyle = 'rgba(8,6,22,0.62)'; rr(ctx, gx, gy, gw, gh, gh / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.2; rr(ctx, gx, gy, gw, gh, gh / 2); ctx.stroke();
  if(p.drift.on){
    const d = p.drift;
    const maxC = PHYS.T3 + 0.35;
    const fr = clamp(d.charge / maxC, 0, 1);
    const col = d.tier === 3 ? '#d07bff' : d.tier === 2 ? '#ffb347' : d.tier === 1 ? '#6ad4ff' : 'rgba(255,255,255,0.85)';
    ctx.fillStyle = col; rr(ctx, gx + 1.5, gy + 1.5, Math.max(gh - 3, (gw - 3) * fr), gh - 3, (gh - 3) / 2); ctx.fill();
    // tier ticks
    const ticks = [[PHYS.T1 / maxC, '#6ad4ff'], [PHYS.T2 / maxC, '#ffb347'], [PHYS.T3 / maxC, '#d07bff']];
    for(const tk of ticks){ ctx.fillStyle = tk[1]; ctx.fillRect(gx + gw * tk[0] - 1.5 * u, gy - 2 * u, 3 * u, gh + 4 * u); }
    ctx.font = '400 ' + Math.round(12 * u) + 'px "DRUI"'; ctx.fillStyle = col; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(8,6,22,0.85)'; ctx.lineWidth = 3 * u;
    const lbl = d.tier === 3 ? '미니 터보 MAX 준비!' : d.tier === 2 ? '미니 터보 Lv.2' : d.tier === 1 ? '미니 터보 Lv.1' : '드리프트 차지 중…';
    ctx.strokeText(lbl, scx, gy + gh + 15 * u); ctx.fillText(lbl, scx, gy + gh + 15 * u);
  } else if(p.boostT > 0){
    const maxD = p.boostKind === 4 ? PHYS.NITRO_DUR : p.boostKind === 5 ? PHYS.PAD_DUR : PHYS.BOOST_DUR[p.boostTier] || 1;
    const fr = clamp(p.boostT / maxD, 0, 1);
    ctx.fillStyle = p.boostKind === 4 ? '#6fe9ff' : p.boostTier >= 3 ? '#d07bff' : p.boostTier >= 2 ? '#ffb347' : '#6ad4ff';
    rr(ctx, gx + 1.5, gy + 1.5, Math.max(gh - 3, (gw - 3) * fr), gh - 3, (gh - 3) / 2); ctx.fill();
    ctx.font = '400 ' + Math.round(12 * u) + 'px "DRUI"'; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(8,6,22,0.85)'; ctx.lineWidth = 3 * u;
    ctx.strokeText('BOOST!', scx, gy + gh + 15 * u); ctx.fillText('BOOST!', scx, gy + gh + 15 * u);
  } else {
    ctx.font = '400 ' + Math.round(11 * u) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.62)'; ctx.textAlign = 'center';
    ctx.fillText('DRIFT 차지', scx, gy + gh + 14 * u);
  }
  // wrong-way warning
  if(p.wrongT > 0.9 && gameState === 'race'){
    ctx.textAlign = 'center'; ctx.font = '400 ' + Math.round(26 * u) + 'px "DRTitle"';
    const fl = 0.5 + 0.5 * Math.sin(race.time * 12);
    ctx.fillStyle = 'rgba(255,' + Math.round(60 + 60 * fl) + ',60,0.95)';
    ctx.strokeStyle = 'rgba(20,4,10,0.9)'; ctx.lineWidth = 5 * u;
    ctx.strokeText('역주행! 반대 방향!', W / 2, top + 32 * u);
    ctx.fillText('역주행! 반대 방향!', W / 2, top + 32 * u);
  }
  // go flash
  if(race.goFlash > 0 && gameState === 'race'){
    const k = clamp(race.goFlash / 0.85, 0, 1);
    const sc = 1 + (1 - k) * 0.5;
    const dim = UI.digits['GO!']; const dw = 300 * u * sc * 1.35;
    ctx.save(); ctx.globalAlpha = Math.min(1, k * 2.2); ctx.translate(W / 2, H * 0.36); ctx.scale(1, 1);
    ctx.drawImage(dim, -dw / 2, -dw * 340 / 520 / 2, dw, dw * 340 / 520);
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // touch controls
  if(touchUI && L && L.touch && (gameState === 'race' || gameState === 'finish' || gameState === 'countdown')){
    drawTouchControls(u);
  }
  // banners & popups
  drawBanner(u);
  drawPopups(u);
  for(let i = 0; i < btns.length; i++) uiButtons.push(btns[i]);
}
function hypotOr(x, y){ return Math.hypot(x, y); }

function drawTouchControls(u){
  const T = L.touch; const p = race.player;
  // steering
  for(const side of [-1, 1]){
    const b = side < 0 ? T.left : T.right;
    const pressed = side < 0 ? touchState.left : touchState.right;
    ctx.fillStyle = pressed ? 'rgba(255,180,50,0.72)' : 'rgba(10,8,26,0.46)';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (pressed ? 1.04 : 1), 0, TAU); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = pressed ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.45)'; ctx.stroke();
    ctx.fillStyle = pressed ? '#2a0d24' : 'rgba(255,255,255,0.92)';
    const s = b.r * 0.36;
    ctx.beginPath();
    if(side < 0){ ctx.moveTo(b.x - s * 0.7, b.y); ctx.lineTo(b.x + s * 0.65, b.y - s); ctx.lineTo(b.x + s * 0.65, b.y + s); }
    else { ctx.moveTo(b.x + s * 0.7, b.y); ctx.lineTo(b.x - s * 0.65, b.y - s); ctx.lineTo(b.x - s * 0.65, b.y + s); }
    ctx.closePath(); ctx.fill();
  }
  // BRAKE
  const br = T.brake; const bp = touchState.brake;
  ctx.fillStyle = bp ? 'rgba(255,80,80,0.78)' : 'rgba(10,8,26,0.46)';
  ctx.beginPath(); ctx.arc(br.x, br.y, br.r, 0, TAU); ctx.fill();
  ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '400 ' + Math.round(br.r * 0.46) + 'px "DRUI"';
  ctx.fillText('브레이크', br.x, br.y + 1);
  // DRIFT
  const dr = T.drift; const dp = touchState.drift;
  ctx.fillStyle = dp ? 'rgba(120,60,220,0.72)' : 'rgba(18,10,44,0.56)';
  ctx.beginPath(); ctx.arc(dr.x, dr.y, dr.r, 0, TAU); ctx.fill();
  // charge ring
  const c0 = p.drift.on ? p.drift.charge : 0;
  const maxC = PHYS.T3 + 0.35;
  const ringCol = p.drift.tier === 3 ? '#d07bff' : p.drift.tier === 2 ? '#ffb347' : p.drift.tier === 1 ? '#6ad4ff' : 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 5.5; ctx.strokeStyle = ringCol; ctx.lineCap = 'round';
  if(c0 > 0){
    ctx.beginPath(); ctx.arc(dr.x, dr.y, dr.r - 3, -PI / 2, -PI / 2 + TAU * clamp(c0 / maxC, 0, 1)); ctx.stroke();
  }
  ctx.lineWidth = 2.4; ctx.strokeStyle = dp ? '#ffffff' : 'rgba(255,255,255,0.42)';
  ctx.beginPath(); ctx.arc(dr.x, dr.y, dr.r, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '400 ' + Math.round(dr.r * 0.40) + 'px "DRTitle"';
  ctx.fillText('DRIFT', dr.x, dr.y - dr.r * 0.06);
  ctx.font = '400 ' + Math.round(dr.r * 0.24) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('드리프트', dr.x, dr.y + dr.r * 0.32);
}

function drawBanner(u){
  if(!race.banner) return;
  const b = race.banner; const k = b.t / b.dur;
  const a = k < 0.12 ? k / 0.12 : k > 0.78 ? Math.max(0, (1 - k) / 0.22) : 1;
  const sc = 1 + (1 - Math.min(1, b.t / 0.18)) * 0.35;
  const fs = Math.round((b.text.length > 9 ? 34 : 42) * u * sc);
  ctx.save();
  ctx.globalAlpha = a; ctx.translate(W / 2, H * (portrait ? 0.27 : 0.30));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.font = '400 ' + fs + 'px "DRTitle"';
  ctx.strokeStyle = '#1c0b26'; ctx.lineWidth = Math.max(5, fs * 0.16); ctx.strokeText(b.text, 0, 0);
  ctx.fillStyle = b.text === 'FINISH!' ? '#ffe14d' : '#ffffff'; ctx.fillText(b.text, 0, 0);
  if(b.sub){
    ctx.font = '400 ' + Math.round(15 * u) + 'px "DRUI"';
    ctx.strokeStyle = 'rgba(16,8,30,0.9)'; ctx.lineWidth = 4; ctx.strokeText(b.sub, 0, fs * 0.62);
    ctx.fillStyle = '#ffffff'; ctx.fillText(b.sub, 0, fs * 0.62);
  }
  ctx.restore(); ctx.globalAlpha = 1;
}

function drawPopups(u){
  if(!FX.pops.length) return;
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for(let i = 0; i < FX.pops.length; i++){
    const p = FX.pops[i]; const k = p.t / p.life;
    const a = k < 0.12 ? k / 0.12 : k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 1;
    const sc = 1 + Math.max(0, 1 - p.t * 9) * 0.45;
    const fs = Math.round((17 + p.tier * 3) * u * sc);
    const y = H * (portrait ? 0.40 : 0.42) - i * 26 * u - p.t * 22 * u;
    ctx.globalAlpha = a; ctx.font = '400 ' + fs + 'px "DRTitle"';
    ctx.strokeStyle = 'rgba(18,8,30,0.92)'; ctx.lineWidth = Math.max(4, fs * 0.2); ctx.strokeText(p.text, W / 2, y);
    ctx.fillStyle = p.color; ctx.fillText(p.text, W / 2, y);
  }
  ctx.restore(); ctx.globalAlpha = 1;
}

/* ───────────── countdown / pause / results ───────────── */
function drawCountdown(){
  if(gameState !== 'countdown' || !race) return;
  ctx.fillStyle = 'rgba(8,6,20,0.34)'; ctx.fillRect(0, 0, W, H);
  const cd = race.countdown;
  let txt = '3';
  if(cd <= 0.8) txt = '1'; else if(cd <= 1.8) txt = '2'; else if(cd <= 2.8) txt = '3'; else txt = '3';
  if(cd > 3.8) txt = '';
  const dimg = UI.digits[txt]; if(!dimg) return;
  // pop animation within each 1s window
  const frac = cd > 2.8 ? (3.8 - cd) : cd > 1.8 ? (2.8 - cd) : cd > 0.8 ? (1.8 - cd) : (0.8 - cd);
  const sc = 1 + Math.max(0, 0.45 - frac) * 1.1;
  const u = clamp(Math.min(W / 844, H / 390), 0.7, 1.5);
  const dw = 270 * u * sc, dh = dw * 340 / 520;
  ctx.save(); ctx.translate(W / 2, H * 0.40); ctx.globalAlpha = clamp(1.15 - frac * 0.55, 0.25, 1);
  ctx.drawImage(dimg, -dw / 2, -dh / 2, dw, dh);
  ctx.restore(); ctx.globalAlpha = 1;
  // hint
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '400 ' + Math.round(16 * u) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeStyle = 'rgba(10,6,20,0.8)'; ctx.lineWidth = 4;
  const hintTxt = touchUI ? '좌우로 꺾고, DRIFT를 눌러 미니 터보를 모아라!' : '← → 조종 · SPACE 드리프트로 미니 터보!';
  ctx.strokeText(hintTxt, W / 2, H * 0.62); ctx.fillText(hintTxt, W / 2, H * 0.62);
  ctx.font = '400 ' + Math.round(13 * u) + 'px "DRUI"'; ctx.fillStyle = '#ffe14d';
  ctx.strokeText(race.cd.name + ' · ' + LAPS + '랩', W / 2, H * 0.69); ctx.fillText(race.cd.name + ' · ' + LAPS + '랩', W / 2, H * 0.69);
  drawHUD();
  // top buttons should still work (HUD drew them)
}

function buttonGrad(kind, y, h){
  const key = kind + ':' + Math.round(y / 16) + ':' + Math.round(h / 16);
  let g = UI.gradients[key];
  if(!g){
    g = ctx.createLinearGradient(0, y, 0, y + h);
    if(kind === 'blue'){ g.addColorStop(0, '#8be9ff'); g.addColorStop(0.55, '#3f9bff'); g.addColorStop(1, '#1e5fe0'); }
    else { g.addColorStop(0, '#fff27a'); g.addColorStop(0.48, '#ffa22c'); g.addColorStop(1, '#ff4a30'); }
    UI.gradients[key] = g;
  }
  return g;
}
function bigButton(id, x, y, w, h, label, grad, fs, skin){
  ctx.save();
  ctx.fillStyle = 'rgba(10,6,24,0.85)'; rr(ctx, x - 3, y - 3, w + 6, h + 6, h * 0.32 + 3); ctx.fill();
  ctx.fillStyle = buttonGrad(grad, y, h);
  rr(ctx, x, y, w, h, h * 0.32); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; rr(ctx, x + 2, y + 2, w - 4, h - 4, h * 0.32 - 2); ctx.stroke();
  ctx.fillStyle = '#2a0d24'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '400 ' + Math.round(fs) + 'px "DRTitle"';
  ctx.fillText(label, x + w / 2, y + h / 2 + fs * 0.02);
  ctx.restore();
  uiButtons.push({ id: id, x: x, y: y, w: w, h: h });
}

function drawPause(){
  ctx.fillStyle = 'rgba(8,5,20,0.70)'; ctx.fillRect(0, 0, W, H);
  const u = portrait ? clamp(W / 400, 0.8, 1.25) : clamp(Math.min(W / 844, H / 390), 0.75, 1.5);
  const pw = Math.min(W - 30, 360 * u), ph = Math.min(H - 30, 320 * u);
  const x0 = (W - pw) / 2, y0 = (H - ph) / 2;
  ctx.fillStyle = 'rgba(18,11,44,0.95)'; rr(ctx, x0, y0, pw, ph, 20 * u); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 2; rr(ctx, x0, y0, pw, ph, 20 * u); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffe14d';
  ctx.font = '400 ' + Math.round(36 * u) + 'px "DRTitle"';
  ctx.fillText('일시정지', x0 + pw / 2, y0 + 46 * u);
  ctx.font = '400 ' + Math.round(14 * u) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(race ? race.cd.name + ' · LAP ' + Math.min(LAPS, race.player.lap + 2) + '/' + LAPS : '', x0 + pw / 2, y0 + 82 * u);
  const bw = pw - 70 * u, bh = 46 * u, bx = x0 + 35 * u;
  const items = [['resume', '계속하기', 'start', y0 + 112 * u], ['restart', '다시 시작', 'blue', y0 + 168 * u], ['title', '타이틀로', 'blue', y0 + 224 * u]];
  for(const it of items){
    bigButton(it[0], bx, it[3], bw, bh, it[1], it[2], Math.round(22 * u));
  }
  // mute row
  ctx.font = '400 ' + Math.round(13 * u) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.textAlign = 'center';
  ctx.fillText(AudioSys.isMuted() ? '🔇 소리 꺼짐 (M)' : '🔊 소리 켜짐 (M)', x0 + pw / 2, y0 + ph - 22 * u);
}

function drawResults(){
  if(!race || !race.standings) return;
  ctx.fillStyle = 'rgba(8,5,20,0.74)'; ctx.fillRect(0, 0, W, H);
  const u = portrait ? clamp(W / 400, 0.8, 1.25) : clamp(Math.min(W / 844, H / 390), 0.74, 1.45);
  const pw = Math.min(W - 24, 560 * u), ph = Math.min(H - 20, 344 * u);
  const x0 = (W - pw) / 2, y0 = (H - ph) / 2;
  ctx.fillStyle = 'rgba(18,11,44,0.96)'; rr(ctx, x0, y0, pw, ph, 20 * u); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; rr(ctx, x0, y0, pw, ph, 20 * u); ctx.stroke();
  const p = race.player; const st = race.standings; const mine = st.find(function(s){ return s.isPlayer; });
  const rank = mine ? mine.idx + 1 : p.rank;
  // header
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe14d'; ctx.font = '400 ' + Math.round(15 * u) + 'px "DRUI"';
  ctx.fillText(race.cd.name + ' · 최종 결과', x0 + 26 * u, y0 + 26 * u);
  ctx.fillStyle = '#ffffff'; ctx.font = '400 ' + Math.round(38 * u) + 'px "DRTitle"';
  ctx.fillText(rank === 1 ? '우승! 1위 🏆' : rank + '위', x0 + 24 * u, y0 + 66 * u);
  // records
  ctx.textAlign = 'right';
  ctx.font = '700 ' + Math.round(15 * u) + 'px "DRPix"'; ctx.fillStyle = '#ffffff';
  ctx.fillText('총 ' + fmtTimeShort(mine ? mine.time * 1000 : p.finishTime * 1000), x0 + pw - 26 * u, y0 + 48 * u);
  ctx.font = '400 ' + Math.round(12 * u) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fillText('베스트 랩 ' + fmtTimeShort(p.bestLap), x0 + pw - 26 * u, y0 + 72 * u);
  if(race.newRecord){
    ctx.fillStyle = '#8dff8f'; ctx.font = '400 ' + Math.round(14 * u) + 'px "DRUI"';
    ctx.fillText('★ NEW RECORD! ' + (race.newRecord === 'both' ? '최고 기록 & 베스트 랩' : race.newRecord === 'total' ? '최고 기록' : '베스트 랩') + ' 경신!', x0 + pw - 26 * u, y0 + 94 * u);
  }
  // standings table
  const tableY = y0 + 108 * u, rowH = 34 * u;
  for(let i = 0; i < st.length; i++){
    const s = st[i]; const ry = tableY + i * rowH;
    const isMe = s.isPlayer;
    ctx.fillStyle = isMe ? 'rgba(255,225,77,0.16)' : (i % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0)');
    rr(ctx, x0 + 18 * u, ry, pw - 36 * u, rowH - 4 * u, 8 * u); ctx.fill();
    if(isMe){ ctx.strokeStyle = 'rgba(255,225,77,0.6)'; ctx.lineWidth = 1.5; rr(ctx, x0 + 18 * u, ry, pw - 36 * u, rowH - 4 * u, 8 * u); ctx.stroke(); }
    ctx.textAlign = 'left'; ctx.fillStyle = i === 0 ? '#ffe14d' : '#ffffff';
    ctx.font = '400 ' + Math.round(20 * u) + 'px "DRTitle"';
    ctx.fillText(String(i + 1), x0 + 32 * u, ry + (rowH - 4 * u) / 2);
    // color chip
    ctx.fillStyle = s.car.color; ctx.beginPath(); ctx.arc(x0 + 58 * u, ry + (rowH - 4 * u) / 2, 5.5 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '400 ' + Math.round(16 * u) + 'px "DRUI"';
    ctx.fillText(isMe ? '나 (YOU)' : s.car.name, x0 + 72 * u, ry + (rowH - 4 * u) / 2);
    ctx.textAlign = 'right'; ctx.font = '700 ' + Math.round(13 * u) + 'px "DRPix"'; ctx.fillStyle = isMe ? '#ffe14d' : 'rgba(255,255,255,0.88)';
    ctx.fillText(fmtTimeShort(s.time * 1000), x0 + pw - 34 * u, ry + (rowH - 4 * u) / 2);
  }
  // buttons
  const by = y0 + ph - 62 * u, bh = 46 * u, gap = 10 * u;
  const bw = (pw - 44 * u - gap * 2) / 3;
  bigButton('retry', x0 + 22 * u, by, bw, bh, '다시 도전', 'start', Math.round(19 * u));
  bigButton('next', x0 + 22 * u + bw + gap, by, bw, bh, '다음 서킷', 'blue', Math.round(19 * u));
  bigButton('title', x0 + 22 * u + (bw + gap) * 2, by, bw, bh, '타이틀', 'blue', Math.round(19 * u));
}

/* ───────────── title screen ───────────── */
function drawTitle(){
  const T = L.title;
  const img = IMG['keyart'];
  // key art cover
  if(img && img.width){
    const s = Math.max(W / img.width, H / img.height);
    const dw = img.width * s, dh = img.height * s;
    const drift = Math.sin(TITLE.t * 0.35) * 10;
    ctx.drawImage(img, (W - dw) / 2 + drift, (H - dh) / 2 - 4);
  } else { ctx.fillStyle = '#1a1030'; ctx.fillRect(0, 0, W, H); }
  if(UI.shade) ctx.drawImage(UI.shade, 0, 0, W, H);
  // logo
  if(UI.logo){
    const bob = Math.sin(TITLE.t * 1.6) * 3 * T.s;
    ctx.drawImage(UI.logo, T.logo.x, T.logo.y + bob, T.logo.w, T.logo.h);
  }
  const s = T.s;
  // tagline
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '400 ' + Math.round(16 * s) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.strokeStyle = 'rgba(12,6,26,0.85)'; ctx.lineWidth = 4 * s; ctx.lineJoin = 'round';
  const tag = '드리프트 미니 터보로 1위를 노려라!';
  if(T.landscape){ ctx.textAlign = 'left'; ctx.strokeText(tag, T.tag.x, T.tag.y); ctx.fillText(tag, T.tag.x, T.tag.y); }
  else { ctx.textAlign = 'center'; ctx.strokeText(tag, W / 2, T.tag.y); ctx.fillText(tag, W / 2, T.tag.y); }

  const cd = CIRCUITS[selCircuit];
  // START button with pulse
  const pulse = 1 + 0.022 * Math.sin(TITLE.t * 4.2);
  const sb = T.start;
  const sw = sb.w * pulse, sh = sb.h * pulse, sx = sb.x - (sw - sb.w) / 2, sy = sb.y - (sh - sb.h) / 2;
  bigButton('start', sx, sy, sw, sh, 'START ▶', 'start', Math.round(36 * s));

  // best records
  const bTot = parseFloat(store.get('best.' + cd.id + '.total', '0')) || 0;
  const bLap = parseFloat(store.get('best.' + cd.id + '.lap', '0')) || 0;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '400 ' + Math.round(13 * s) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeStyle = 'rgba(12,6,26,0.85)'; ctx.lineWidth = 3.5 * s;
  const recTxt = (bTot > 0 || bLap > 0) ? ('최고 기록 ' + fmtTimeShort(bTot) + '  ·  베스트 랩 ' + fmtTimeShort(bLap)) : '아직 기록이 없어요 — 첫 도전!';
  if(T.landscape){ ctx.strokeText(recTxt, T.best.x, T.best.y); ctx.fillText(recTxt, T.best.x, T.best.y); }
  else { ctx.textAlign = 'center'; ctx.strokeText(recTxt, W / 2, T.best.y); ctx.fillText(recTxt, W / 2, T.best.y); }

  // circuit cards
  for(let i = 0; i < 3; i++){
    const c = CIRCUITS[i], cr = T.cards[i];
    const sel = i === selCircuit;
    const lift = sel ? 1 + 0.012 * Math.sin(TITLE.t * 3.2) : 1;
    const cw = cr.w * lift, ch = cr.h * lift, cx = cr.x - (cw - cr.w) / 2, cy = cr.y - (ch - cr.h) / 2;
    ctx.save();
    // card body
    ctx.fillStyle = sel ? 'rgba(26,16,58,0.92)' : 'rgba(12,8,28,0.78)';
    rr(ctx, cx, cy, cw, ch, 14 * s); ctx.fill();
    ctx.strokeStyle = sel ? '#ffe14d' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = sel ? 3.2 * s : 1.5 * s;
    rr(ctx, cx, cy, cw, ch, 14 * s); ctx.stroke();
    const art = IMG[c.art];
    let ax, ay, aw, ah, tx, ty;
    if(T.landscape){
      aw = cw - 10 * s; ah = aw * 0.60; ax = cx + 5 * s; ay = cy + 5 * s;
      ctx.save(); rr(ctx, ax, ay, aw, ah, 10 * s); ctx.clip();
      if(art && art.width) ctx.drawImage(art, ax, ay, aw, ah);
      ctx.restore();
      tx = cx + 10 * s; ty = cy + ah + 22 * s;
    } else {
      aw = 116 * s; ah = ch - 10 * s; ax = cx + 5 * s; ay = cy + 5 * s;
      ctx.save(); rr(ctx, ax, ay, aw, ah, 10 * s); ctx.clip();
      if(art && art.width){ const ss = Math.max(aw / art.width, ah / art.height); ctx.drawImage(art, ax + (aw - art.width * ss) / 2, ay + (ah - art.height * ss) / 2, art.width * ss, art.height * ss); }
      ctx.restore();
      tx = ax + aw + 10 * s; ty = cy + 20 * s;
    }
    const nameFs = Math.round((T.landscape ? 16 : 17) * s);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '400 ' + nameFs + 'px "DRUI"'; ctx.fillStyle = '#ffffff';
    ctx.fillText(c.name, tx, ty);
    ctx.font = '700 ' + Math.round((T.landscape ? 8.5 : 9) * s) + 'px "DRPix"'; ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText(c.en, tx, ty + 13 * s);
    // stars
    for(let k = 0; k < 3; k++) drawStar(ctx, tx + 7 * s + k * 16 * s, ty + 26 * s, 6 * s, k < c.diff ? '#ffe14d' : 'rgba(255,255,255,0.22)');
    const diffTxt = ['쉬움', '보통', '어려움'][c.diff - 1];
    ctx.font = '400 ' + Math.round(10.5 * s) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(diffTxt, tx + 56 * s, ty + 30 * s);
    // record
    const ct = parseFloat(store.get('best.' + c.id + '.total', '0')) || 0;
    ctx.font = '400 ' + Math.round((T.landscape ? 11 : 12) * s) + 'px "DRUI"';
    ctx.fillStyle = ct > 0 ? '#8dff8f' : 'rgba(255,255,255,0.5)';
    ctx.fillText(ct > 0 ? '기록 ' + fmtTimeShort(ct) : '기록 없음', tx, ty + (T.landscape ? 48 : 52) * s);
    if(T.landscape){
      ctx.font = '400 ' + Math.round(10 * s) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.62)';
      const ln = c.lines || [];
      for(let k = 0; k < ln.length; k++) ctx.fillText(ln[k], tx, ty + (68 + k * 13) * s);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(cx + 10 * s, cy + ch - 30 * s, cw - 20 * s, 1.5);
      ctx.font = '700 ' + Math.round(8.5 * s) + 'px "DRPix"'; ctx.fillStyle = sel ? '#ffe14d' : 'rgba(255,255,255,0.5)';
      ctx.fillText('3 LAPS  ·  4 CARS', tx, cy + ch - 13 * s);
    }
    if(sel){
      const pillW = 62 * s, pillH = 20 * s;
      ctx.fillStyle = '#ffe14d'; rr(ctx, cx + cw - pillW - 8 * s, cy + 8 * s, pillW, pillH, 10 * s); ctx.fill();
      ctx.fillStyle = '#2a0d24'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '400 ' + Math.round(12 * s) + 'px "DRUI"';
      ctx.fillText('▶ 선택', cx + cw - pillW / 2 - 8 * s, cy + 9 * s + pillH / 2);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.0)'; // no overlay
    }
    ctx.restore();
    uiButtons.push({ id: 'pick-' + i, x: cr.x, y: cr.y, w: cr.w, h: cr.h });
  }
  // hint
  ctx.textAlign = T.landscape ? 'left' : 'center'; ctx.textBaseline = 'middle';
  ctx.font = '400 ' + Math.round(11 * s) + 'px "DRUI"'; ctx.fillStyle = 'rgba(255,255,255,0.62)';
  const hint = T.landscape ? ((touchUI ? '카드를 눌러 서킷 선택' : '← → 서킷 선택 · ENTER 시작 · M 소리 · F 전체화면')) : '카드를 눌러 서킷 선택';
  ctx.fillText(hint, T.landscape ? T.hint.x : W / 2, T.hint.y);

  // top-right icons (mute, fullscreen)
  const r = 17 * s, gap = 44 * s, y0 = (T.landscape ? T.oy : safeT) + 24 * s;
  const bxFull = W - 16 * s - r - 4 * s, bxMute = bxFull - gap;
  drawIconButton(ctx, 'mute', bxMute, y0, r, 'mute', AudioSys.isMuted());
  drawIconButton(ctx, 'fullscreen', bxFull, y0, r, 'fullscreen', false);
  uiButtons.push({ id: 'mute', x: bxMute, y: y0, r: 24 * s });
  uiButtons.push({ id: 'fullscreen', x: bxFull, y: y0, r: 24 * s });
}

function drawLoading(){
  ctx.fillStyle = '#140b24'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe14d'; ctx.font = '400 ' + Math.round(Math.min(W, H) * 0.09) + 'px "DRTitle"';
  ctx.fillText('드리프트 랠리', W / 2, H / 2 - 12);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '400 ' + Math.round(Math.min(W, H) * 0.04) + 'px "DRUI"';
  ctx.fillText('서킷 준비 중…', W / 2, H / 2 + Math.min(W, H) * 0.06);
}

function render(){
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
  ctx.textBaseline = 'alphabetic';
  if(!bootReady){ drawLoading(); return; }
  if(gameState === 'title' || !race){
    if(gameState === 'title'){ drawTitle(); }
    else { drawTitle(); }
    return;
  }
  drawRaceWorld();
  if(gameState === 'results'){ drawResults(); return; }
  if(gameState === 'paused'){ drawHUD(); drawPause(); return; }
  if(gameState === 'countdown'){ drawCountdown(); return; }
  drawHUD();
}

/* ═══════════════════════════════════════════════════════════════════════
   FLOW — state machine, race setup, UI actions, records, debug hooks
   ═══════════════════════════════════════════════════════════════════════ */
const AUTO = { on: false };

function onBootReady(){
  initFX();
  const last = parseInt(store.get('last', '0'), 10);
  selCircuit = (last >= 0 && last < CIRCUITS.length) ? last : 0;
  gameState = 'title';
  refreshTouchFlag();
  layoutDirty = true;
  AudioSys.bgm(true, 0.34);
}

function startRace(idx){
  idx = ((idx % CIRCUITS.length) + CIRCUITS.length) % CIRCUITS.length;
  selCircuit = idx; store.set('last', idx);
  const cd = CIRCUITS[idx];
  const T = buildTrack(cd);
  const world = buildWorld(T, cd);
  const items = buildTrackItems(T, cd);
  buildMinimap(T);
  resetFX();
  hitStop = 0;
  const player = makePlayerCar();
  const ais = cd.rivals.map(function(cfg, i){ return makeAICar(cfg, i); });
  ais.forEach(function(a, i){ placeOnGrid(a, T, GRID_SLOTS[i]); });
  placeOnGrid(player, T, GRID_SLOTS[3]);
  const cars = [player, ais[0], ais[1], ais[2]];
  race = {
    cd: cd, cdIndex: idx, T: T, world: world, items: items, cars: cars, player: player,
    time: 0, countdown: 3.8, lastCdDigit: '', goFlash: 0, banner: null, finishT: 0,
    standings: null, newRecord: null, order: cars.slice(), stats: {}
  };
  computeRanks();
  cars.forEach(function(c){ c.rankPrev = c.rank; });
  computeRanks();
  player.rankPrev = player.rank;
  gameState = 'countdown';
  layoutDirty = true;
  updateCamera(0.016, true);
  mkOverlays();
  AudioSys.bgm(true, 0.30);
}

function goTitle(){
  gameState = 'title';
  race = null;
  FX.pops.length = 0; FX.parts.length = 0; FX.skids.length = 0;
  AudioSys.engine(false, 0, 0); AudioSys.skid(0, 1); AudioSys.bgm(true, 0.34);
  layoutDirty = true;
  mkOverlays();
}

function toggleFullscreen(){
  try{
    const de = document.documentElement;
    if(document.fullscreenElement || document.webkitFullscreenElement){
      (document.exitFullscreen || document.webkitExitFullscreen || function(){}).call(document);
    } else {
      const fn = de.requestFullscreen || de.webkitRequestFullscreen;
      if(fn){ const pr = fn.call(de); if(pr && pr.catch) pr.catch(function(){}); }
    }
  }catch(e){}
}

function uiAction(id){
  sfx('ui');
  if(id === 'pick-0' || id === 'pick-1' || id === 'pick-2'){
    selCircuit = parseInt(id.slice(5), 10) || 0;
    store.set('last', selCircuit);
    layoutDirty = true; mkOverlays();
    return;
  }
  if(id === 'start'){ startRace(selCircuit); return; }
  if(id === 'mute'){ const m = AudioSys.toggleMute(); return; }
  if(id === 'fullscreen'){ toggleFullscreen(); return; }
  if(id === 'pause'){
    if(gameState === 'race' || gameState === 'countdown'){ pausedFrom = gameState; gameState = 'paused'; AudioSys.engine(false, 0, 0); AudioSys.skid(0, 1); AudioSys.bgm(true, 0.22); }
    return;
  }
  if(id === 'resume'){ if(gameState === 'paused'){ gameState = pausedFrom || 'race'; AudioSys.bgm(true, 0.30); } return; }
  if(id === 'restart'){ startRace(race ? race.cdIndex : selCircuit); return; }
  if(id === 'retry'){ startRace(race ? race.cdIndex : selCircuit); return; }
  if(id === 'next'){ startRace(race ? (race.cdIndex + 1) % CIRCUITS.length : 0); return; }
  if(id === 'title'){ goTitle(); return; }
  if(id === 'noop') return;
  if(id === 'pick-prev'){ selCircuit = (selCircuit + 2) % 3; store.set('last', selCircuit); layoutDirty = true; mkOverlays(); return; }
  if(id === 'pick-next'){ selCircuit = (selCircuit + 1) % 3; store.set('last', selCircuit); layoutDirty = true; mkOverlays(); return; }
}

function buildStandings(){
  const L = race.T.L;
  const list = race.cars.map(function(c){
    let t;
    if(c.finished) t = c.finishTime;
    else {
      const rem = (LAPS - 1 - c.lap) * L - c.s;
      const dist = (c.lap + 1) * L + c.s;
      const avg = Math.max(280, dist / Math.max(0.5, race.time));
      t = race.time + Math.max(0, rem) / avg;
    }
    return { car: c, isPlayer: !!c.isPlayer, time: t, idx: 0 };
  });
  list.sort(function(a, b){ return a.time - b.time; });
  for(let i = 0; i < list.length; i++) list[i].idx = i;
  return list;
}

function showResults(){
  const st = buildStandings();
  race.standings = st;
  for(const s of st) s.car.rank = s.idx + 1;
  const cd = race.cd, p = race.player;
  const totalMs = p.finishTime * 1000, lapMs = p.bestLap;
  let rec = null;
  const oldT = parseFloat(store.get('best.' + cd.id + '.total', '0')) || 0;
  const oldL = parseFloat(store.get('best.' + cd.id + '.lap', '0')) || 0;
  if(totalMs > 0 && (oldT === 0 || totalMs < oldT)){ store.set('best.' + cd.id + '.total', Math.round(totalMs)); rec = 'total'; }
  if(lapMs > 0 && (oldL === 0 || lapMs < oldL)){ store.set('best.' + cd.id + '.lap', Math.round(lapMs)); rec = rec ? 'both' : 'lap'; }
  race.newRecord = rec;
  gameState = 'results';
  FX.pops.length = 0; race.banner = null;
  AudioSys.engine(false, 0, 0); AudioSys.skid(0, 1); AudioSys.bgm(true, 0.34);
}

function update(dt){
  if(gameState === 'title'){ TITLE.t += dt; return; }
  if(!race) return;
  if(gameState === 'paused' || gameState === 'results') return;
  if(gameState === 'countdown'){
    race.countdown -= dt;
    const dgt = race.countdown > 2.8 ? '3' : race.countdown > 1.8 ? '2' : race.countdown > 0.8 ? '1' : 'GO';
    if(dgt !== race.lastCdDigit){ race.lastCdDigit = dgt; if(dgt !== 'GO') sfx('countdown'); }
    if(race.countdown <= 0.8){
      race.countdown = 0.8;
      gameState = 'race'; race.time = 0; race.goFlash = 0.85;
      for(const c of race.cars) c.lapStartT = 0;
      sfx('go');
    }
    updateCamera(dt, false);
    return;
  }
  // race / finish
  let simDt = dt;
  if(hitStop > 0){ hitStop -= dt; simDt = 0; }
  if(race.goFlash > 0) race.goFlash -= dt;
  if(simDt > 0){
    race.time += simDt;
    const p = race.player;
    updatePlayerCar(p, simDt);
    for(let i = 0; i < race.cars.length; i++){ const a = race.cars[i]; if(a.ai) updateAICar(a, simDt); }
    resolveCarCollisions(simDt);
    if(gameState === 'race') playerTrackObjects(p);
    for(let i = 0; i < race.cars.length; i++) emitCarFX(race.cars[i], simDt);
    computeRanks();
    // wrong way check
    const T = race.T; const tx = T.tx[p.idx], ty = T.ty[p.idx];
    const fwd = p.vx * tx + p.vy * ty;
    if(gameState === 'race' && fwd < -40) p.wrongT += simDt; else p.wrongT = 0;
    if(gameState === 'finish'){
      race.finishT += simDt;
      if(race.finishT > 1.35) showResults();
    }
  }
  updateFX(dt);
  updateCamera(dt, false);
  // engine & tyre audio
  const p = race.player;
  const spd = Math.hypot(p.vx, p.vy);
  const rpm = clamp(spd / PHYS.VMAX, 0, 1.15) + (p.boostT > 0 ? 0.12 : 0);
  AudioSys.engine(gameState === 'race' || gameState === 'finish', rpm, input.brake ? 0.25 : 1);
  const drifting = p.drift.on && spd > 150;
  AudioSys.skid(drifting ? 0.55 + 0.45 * clamp(spd / PHYS.VMAX, 0, 1) : 0, 0.8 + 0.4 * clamp(spd / PHYS.VMAX, 0, 1));
}

/* ───────────── debug / QA hooks (harmless in production) ───────────── */
function autopilotStep(){
  const p = race.player, T = race.T, L = T.L;
  const spd = Math.hypot(p.vx, p.vy);
  const la = 105 + spd * 0.30;
  const kA = T.kAt(p.s + 150);
  const q = T.at(p.s + la);
  const inside = sign(kA) * Math.min(1, Math.abs(kA) * 300) * 58;
  const tx = q.x + T.nx[q.i] * inside, ty = q.y + T.ny[q.i] * inside;
  const target = Math.atan2(ty - p.y, tx - p.x);
  const d = angDiff(p.ang, target);
  input.left = d < -0.045; input.right = d > 0.045; input.brake = false;
  const kNear = Math.abs(T.kAt(p.s + 60));
  const kFar = Math.abs(T.kAt(p.s + 140));
  if(AUTO.noDrift){
    input.drift = false;
  } else if(p.drift.on){
    input.drift = Math.abs(T.kAt(p.s + 30)) > 0.0013 && spd > 230;
  } else {
    input.drift = (kNear > 0.0022 || kFar > 0.0027) && spd > 330 && Math.abs(d) > 0.05;
  }
}
window.__dr = {
  get state(){ return gameState; },
  get fps(){ return fpsAvg; },
  get worstDt(){ return fpsWorst; },
  get info(){
    if(!race) return null;
    const p = race.player;
    return {
      state: gameState, time: race.time, cd: race.cd.id,
      player: { rank: p.rank, lap: p.lap, s: p.s, lat: p.lat, steer: p.steer, speed: Math.hypot(p.vx, p.vy), drift: p.drift.on, tier: p.drift.tier, charge: p.drift.charge, boostT: p.boostT, boostTier: p.boostTier, bestLap: p.bestLap, lapTimes: p.lapTimes.slice(), finished: p.finished, finishTime: p.finishTime },
      cars: race.cars.map(function(c){ return { name: c.name, lap: c.lap, s: Math.round(c.s), rank: c.rank, progress: Math.round(c.progress), finished: c.finished, time: c.finishTime, v: Math.round(c.ai ? c.ai.v : Math.hypot(c.vx, c.vy)) }; }),
      standings: race.standings ? race.standings.map(function(s){ return { name: s.car.name, time: Math.round(s.time * 1000), me: s.isPlayer }; }) : null,
      records: race.standings ? { total: store.get('best.' + race.cd.id + '.total', ''), lap: store.get('best.' + race.cd.id + '.lap', '') } : null,
      stats: race.stats ? Object.assign({}, race.stats) : null
    };
  },
  start: function(i){ ensureAudio(); startRace(i); },
  action: function(id){ uiAction(id); },
  buttons: function(){ return uiButtons.map(function(b){ return { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h, r: b.r || 0 }; }); },
  touch: function(){ return L ? { touch: L.touch, portrait: portrait, W: W, H: H } : null; },
  autopilot: function(on){ AUTO.on = !!on; },
  noDrift: function(v){ AUTO.noDrift = !!v; },
  audio: function(){ return { mode: AudioSys.mode, muted: AudioSys.isMuted() }; },
  sim: function(sec, ap){
    AUTO.on = ap !== false;
    const n = Math.round(sec * 60);
    for(let i = 0; i < n; i++){ if(AUTO.on && (gameState === 'race' || gameState === 'countdown')) autopilotStep(); else if(AUTO.on) readInput(); update(1 / 60); }
    AUTO.on = false;
    return this.info;
  }
};

/* ───────────── audio -> WAV export (used once to bake sfx/*.m4a fallbacks) ───────────── */
function wavB64(name, sr){
  sr = sr || 44100;
  const data = (name === 'bgm') ? synthBuf('bgm', sr) : synthBuf(name, sr);
  const n = data.length; const buf = new ArrayBuffer(44 + n * 2); const dv = new DataView(buf);
  function ws(o, s){ for(let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }
  ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true);
  dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, n * 2, true);
  for(let i = 0; i < n; i++){ const v = clamp(data[i], -1, 1); dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7FFF, true); }
  const bytes = new Uint8Array(buf); let bin = '';
  const CH = 0x8000;
  for(let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin);
}
window.__dr.wavB64 = wavB64;
window.__dr.synthList = ['bgm','engine','skid','turbo','nitro','crash','wall','countdown','go','lap','tierup','pickup','oil','overtake','ui','finish'];
window.__dr.selCircuit = function(){ return selCircuit; };
window.__dr.phys = function(obj){ if(obj) Object.assign(PHYS, obj); return JSON.parse(JSON.stringify(PHYS)); };
window.__dr.rivals = function(ci, list){
  if(!list) return CIRCUITS[ci].rivals.map(function(r){ return { vStraight: r.vStraight, aLat: r.aLat }; });
  for(let i = 0; i < list.length && i < CIRCUITS[ci].rivals.length; i++){ Object.assign(CIRCUITS[ci].rivals[i], list[i]); }
  return true;
};

})();
