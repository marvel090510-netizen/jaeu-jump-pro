'use strict';
(function(){
/* ══════════════════════════════════════════════════════════════════
   인성맵 😈 — full-screen canvas arcade (king-bad trap platformer)
   ══════════════════════════════════════════════════════════════════ */
const cv = document.getElementById('cv');
// No `desynchronized` on purpose: on iOS Safari/WKWebView it hands the canvas to a
// software path and causes visible hitching. Opaque + plain accelerated 2D is fastest.
const CTX_OPTS = { alpha: false };
const mainCtx = cv.getContext('2d', CTX_OPTS);
let ctx = mainCtx; // swapped to an offscreen ctx only while baking static background layers
const sabEl = document.getElementById('sab');
const satEl = document.getElementById('sat');

let W = 390, H = 844, DPR = 1, safeB = 0, safeT = 0;
let scale = 0.7, visW = 560, visH = 1200;

const clamp = (v,a,b)=> v<a?a:(v>b?b:v);
const lerp = (a,b,t)=> a+(b-a)*t;
const approach = (v,t,d)=> v<t ? Math.min(v+d,t) : Math.max(v-d,t);
const hash = n => { const x = Math.sin(n*127.1+311.7)*43758.5453; return x - Math.floor(x); };
const TAU = Math.PI*2;
function ov(a,b){ return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }
// reusable scratch rects — avoids per-physics-step object allocation (GC churn on iOS)
const _hr = {x:0,y:0,w:0,h:0}, _pr = {x:0,y:0,w:0,h:0}, _hz = {x:0,y:0,w:0,h:0}, _coinR = {x:0,y:0,w:36,h:36}, _flagR = {x:0,y:0,w:0,h:0};
function rr(c,x,y,w,h,r){
  r = Math.min(r, Math.abs(w)/2, Math.abs(h)/2);
  c.beginPath();
  c.moveTo(x+r,y); c.lineTo(x+w-r,y); c.quadraticCurveTo(x+w,y,x+w,y+r);
  c.lineTo(x+w,y+h-r); c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  c.lineTo(x+r,y+h); c.quadraticCurveTo(x,y+h,x,y+h-r);
  c.lineTo(x,y+r); c.quadraticCurveTo(x,y,x+r,y); c.closePath();
}
function fmtTime(t){ return (Math.round(t*10)/10).toFixed(1)+'초'; }
function distPointRect(px,py,r){ const dx = px - clamp(px, r.x, r.x+r.w), dy = py - clamp(py, r.y, r.y+r.h); return Math.hypot(dx,dy); }

/* ───────────────────────────── easing ───────────────────────────── */
const easeOutCubic = k => 1 - Math.pow(1 - k, 3);
const easeInCubic  = k => k*k*k;
const easeInQuad   = k => k*k;
const easeOutQuad  = k => 1 - (1 - k)*(1 - k);
const easeInOutCubic = k => k < 0.5 ? 4*k*k*k : 1 - Math.pow(-2*k + 2, 3)/2;
const easeOutBack = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3*Math.pow(k - 1, 3) + c1*Math.pow(k - 1, 2); };

/* ───────────────────────────── fonts (로컬 번들 · assets/fonts/*.woff2) ───────────────────────────── */
const F_TITLE = '"InsungTitle","Black Han Sans","Jua",sans-serif';
const F_UI    = '"InsungUI","Jua","Pretendard",system-ui,-apple-system,sans-serif';
const F_PIX   = '"InsungPix","Galmuri11","Courier New",monospace';
const F_NUM   = '"InsungTitle","Black Han Sans",sans-serif';
const F_BODY  = '"InsungUI","Jua",system-ui,-apple-system,sans-serif';
let fontsReady = false, fontEpoch = 0;
const FONT_SAMPLE = '체력 같은 건 없다. 인성만 남는다. 게임 시작 스테이지 선택 계속하기 뒤로 점프 이동 세이브 클리어 도전 가능 최종 인성 등급 결과 보기 다음 타이틀로 다시 하기 막혀 있다 ★ ▶ ← → · 0123456789 !?'; 
const FONT_LOADS = [
  ['900 40px "InsungTitle"', '인성맵 STAGE DEATH TOTAL 최종 인성 등급 S A B C D F 0123456789 !?'],
  ['400 15px "InsungUI"', FONT_SAMPLE],
  ['600 15px "InsungUI"', FONT_SAMPLE],
  ['700 15px "InsungUI"', FONT_SAMPLE],
  ['700 12px "InsungPix"', 'STAGE DEATH TOTAL ★ 클리어 ▶ 도전 가능 이전 스테이지 필요 · 0123456789']
];
function loadGameFonts(done){
  let fired = false;
  const fin = () => { if(fired) return; fired = true; fontsReady = true; fontEpoch++; invalidateRenderCaches(); done(); };
  const late = () => { fontEpoch++; invalidateRenderCaches(); if(stData && stData.signs) for(const sg of stData.signs){ sg._sp = null; sg.mw = null; } };
  let p;
  try{
    if(document.fonts && document.fonts.load){
      p = Promise.all(FONT_LOADS.map(s => document.fonts.load(s[0], s[1]).catch(()=>{})))
        .then(() => document.fonts.ready).catch(()=>{});
    } else p = Promise.resolve();
  }catch(e){ p = Promise.resolve(); }
  p.then(() => { if(fired) late(); else fin(); }, fin);
  setTimeout(fin, 1600);   // failsafe — never hold the game hostage to a slow font
}

/* ───────────────────────────── canvas sizing ───────────────────────────── */
// 터치 존: 화면 왼쪽 42% = 가상 조이스틱 이동, 오른쪽 58%(화면의 42% 이상 지점) = 점프.
// 이미 조이스틱을 잡은 손가락이 있어도, 조이스틱에 할당되지 않은 두 번째 손가락이 42% 이상 지점을 누르면 무조건 점프.
// 터치 모드에서도 평소엔 화면에 아무 버튼도 그리지 않고(100% 투명),
// 왼쪽 화면을 누르고 드래그하는 동안에만 그 터치 지점에 반투명 원형 조이스틱이 은은하게 나타난다(drawJoystick).
// 상단 일시정지/사운드 아이콘만 아주 작고 은은하게 남긴다.
let hudBtn = { snd:{x:0,y:0,r:14}, pause:{x:0,y:0,r:14} };

function computeBtns(){
  const bs = clamp(Math.min(W*0.07, H*0.08), 24, 30);
  hudBtn.snd   = { x: W - 8 - safeR - bs/2,           y: 8 + safeT + bs/2, r: bs/2 };
  hudBtn.pause = { x: W - 8 - safeR - bs*1.5 - 8,     y: 8 + safeT + bs/2, r: bs/2 };
}
let safeL = 0, safeR = 0;
let _lastW = 0, _lastH = 0, _lastDPR = 0;
let lowFx = false;   // touch devices: 1:1 CSS pixels + lighter per-frame FX
function isTouchDevice(){
  if(touchMode) return true;
  try{ if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) return true; }catch(e){}
  return (navigator.maxTouchPoints || 0) > 0;
}
function resize(){
  const nw = Math.max(280, window.innerWidth || 390);
  const nh = Math.max(360, window.innerHeight || 844);
  // Touch devices render at 1:1 CSS pixels (iPhone DPR 3 @1.5x was 2.25x the pixel fill-rate
  // for an art style that cannot show the difference); desktop keeps a modest 1.5 cap.
  lowFx = isTouchDevice();
  const ndpr = Math.min(lowFx ? 1 : 1.5, window.devicePixelRatio || 1);
  if(nw === _lastW && nh === _lastH && ndpr === _lastDPR) return;
  _lastW = nw; _lastH = nh; _lastDPR = ndpr;
  W = nw; H = nh; DPR = ndpr;
  cv.width = Math.round(W*DPR); cv.height = Math.round(H*DPR);
  cv.style.width = W+'px'; cv.style.height = H+'px';
  try{
    safeB = sabEl ? (parseFloat(getComputedStyle(sabEl).height)||0) : 0;
    safeT = satEl ? (parseFloat(getComputedStyle(satEl).height)||0) : 0;
  }catch(e){ safeB = 0; safeT = 0; }
  if(W/H < 0.92) scale = Math.min(1.3, W/560);
  else scale = Math.min(1.5, Math.min(W/900, H/550));
  visW = W/scale; visH = H/scale;
  invalidateRenderCaches();
  computeBtns();
}

/* ───────────────────────────── audio ─────────────────────────────
   WebAudio path (Safari/Chrome on GitHub Pages): each .m4a is fetched once and
   decoded into an AudioBuffer; playback is AudioBufferSourceNode.start(0) — zero
   latency, nothing on the <audio> media pipeline that blocks the main thread.
   Element path (<audio> only, for WKWebViews without AudioContext): one element per
   sound, unlocked one at a time instead of 25 play()+pause() calls in a single tap. */
const SFX_NAMES = ['ui','jump','land','bonk','trap','crumble','death','respawn','checkpoint','fake','coin','saw','gravity','launch','clear'];
const SFX_VOL = { ui:.35, jump:.42, land:.4, bonk:.5, trap:.5, crumble:.45, death:.62, respawn:.4, checkpoint:.5, fake:.5, coin:.42, saw:.45, gravity:.5, launch:.48, clear:.6 };
const SFX_GAP = { ui:30, jump:45, land:50, bonk:40, trap:50, crumble:60, death:20, respawn:60, checkpoint:60, fake:80, coin:60, saw:70, gravity:80, launch:60, clear:150 };
const SFX_CORE = ['ui','jump','land','trap','death','respawn'];   // unlocked first on the element path
const BGM_VOL = { main:.34, hell:.36 };
const SFX_LAST = {};
const SFX = {};          // element path: { list:[audio] }
const BGMS = {};         // element path: BGM <audio> elements
let bgmCur = null, muted = false, audioReady = false, unlocked = false;
let audioClock = (typeof performance !== 'undefined' ? performance.now() : 0);

const AC_CTOR = (typeof window !== 'undefined') ? (window.AudioContext || window.webkitAudioContext) : null;
let audioMode = null;    // 'webaudio' | 'element'
let actx = null, wbuf = {}, wload = {}, wDead = false;
let bgmName = null, bgmSrc = null, bgmGain = null, bgmStartedAt = 0;

/* ---- WebAudio path ---- */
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
  const pr = fetch(new URL('sfx/'+name+'.m4a', document.baseURI).href)
    .then(r => { if(!r.ok) throw new Error('http '+r.status); return r.arrayBuffer(); })
    .then(ab => decodeBuf(ab))
    .then(b => { wbuf[name] = b; return b; });
  wload[name] = pr;
  pr.catch(() => { delete wload[name]; });
  return pr;
}
function stopBgmBuf(){
  if(bgmSrc){ try{ bgmSrc.stop(); }catch(e){} try{ bgmSrc.disconnect(); }catch(e){} bgmSrc = null; }
  if(bgmGain){ try{ bgmGain.disconnect(); }catch(e){} bgmGain = null; }
}
function startBgmBuf(){
  if(audioMode !== 'webaudio' || !actx || wDead || !bgmName || muted || !unlocked || bgmSrc) return;
  const buf = wbuf['bgm_'+bgmName];
  if(!buf){
    loadBuf('bgm_'+bgmName).then(()=>{ if(bgmName && !bgmSrc && !muted && unlocked) startBgmBuf(); }).catch(webAudioFallback);
    return;
  }
  try{
    const src = actx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = actx.createGain(); g.gain.value = BGM_VOL[bgmName] || 0.34;
    src.connect(g); g.connect(actx.destination);
    src.start(0);
    bgmSrc = src; bgmGain = g; bgmStartedAt = actx.currentTime;
  }catch(e){}
}

/* ---- <audio> fallback path (no AudioContext) ---- */
let _elUnlockIdx = 0, _elUnlockTimer = 0, _elUnlockOrder = null;
function initElementAudio(){
  if(audioMode === 'element') return;
  audioMode = 'element';
  try{
    for(const n of SFX_NAMES){
      const a = new Audio('sfx/'+n+'.m4a'); a.preload = 'auto';
      SFX[n] = { list: [a] };   // single voice each: no 2-voice pools, no currentTime churn
    }
    BGMS.main = new Audio('sfx/bgm_main.m4a'); BGMS.main.loop = true; BGMS.main.preload = 'auto'; BGMS.main.volume = BGM_VOL.main;
    BGMS.hell = new Audio('sfx/bgm_hell.m4a'); BGMS.hell.loop = true; BGMS.hell.preload = 'auto'; BGMS.hell.volume = BGM_VOL.hell;
    audioReady = true;
  }catch(e){ audioReady = false; }
}
function webAudioFallback(){
  if(audioMode !== 'webaudio') return;
  wDead = true;
  stopBgmBuf();
  try{ if(actx && actx.close) actx.close(); }catch(e){}
  actx = null;
  const name = bgmName;
  initElementAudio();
  if(name){
    bgmCur = BGMS[name] || null;
    if(bgmCur && unlocked && !muted){ try{ bgmCur.currentTime = 0; const pr = bgmCur.play(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){} }
  }
}
// iOS gives each <audio> one play() per gesture. Unlocking 25 of them at once stalled the
// main thread, so they are unlocked one at a time, chained on the previous play() settling.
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
    _elUnlockTimer = setTimeout(unlockElementStep, _elUnlockIdx < SFX_CORE.length ? 0 : 55);
  };
  try{
    a.muted = true;
    const pr = a.play();
    if(pr && pr.then){
      pr.then(()=>{ try{ a.pause(); a.currentTime = 0; a.muted = false; }catch(e){} next(); })
        .catch(()=>{ try{ a.muted = false; }catch(e){} next(); });
    } else {
      try{ a.pause(); a.currentTime = 0; a.muted = false; }catch(e){}
      next();
    }
  }catch(e){ try{ a.muted = false; }catch(_){} next(); }
}

function initAudio(){
  try{ muted = (readStr('insung.mute') === '1'); }catch(e){ muted = false; }
  if(AC_CTOR && !wDead){
    try{
      actx = new AC_CTOR();
      audioMode = 'webaudio'; audioReady = true;
      for(const n of SFX_NAMES) loadBuf(n).catch(webAudioFallback);
      loadBuf('bgm_main').catch(webAudioFallback);
      loadBuf('bgm_hell').catch(webAudioFallback);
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
  const v = clamp((SFX_VOL[name]||0.45) * (vol==null?1:vol), 0, 1);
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
  if(!a || (!a.paused && !a.ended)) return;   // one voice: never re-seek an element that is still playing
  try{
    a.volume = v;
    if(!a.ended && a.currentTime > 0.02) a.currentTime = 0;  // play() restarts ended media by itself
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
      // wake the audio hardware inside the gesture with a 1-sample silent buffer
      try{ const b = actx.createBuffer(1, 1, 22050); const s = actx.createBufferSource(); s.buffer = b; s.connect(actx.destination); s.start(0); }catch(e){}
    }
    if(bgmName && !bgmSrc && !muted) startBgmBuf();
    return;
  }
  if(!unlocked){
    unlocked = true;
    _elUnlockOrder = SFX_CORE.concat(SFX_NAMES.filter(n => SFX_CORE.indexOf(n) < 0));
    _elUnlockIdx = 0;
    unlockElementStep();
  }
  if(bgmCur && !muted && bgmCur.paused){ try{ const pr = bgmCur.play(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){} }
}
function setBgm(which){
  if(!audioReady) return;
  const nextName = which || null;
  if(audioMode === 'webaudio'){
    if(nextName === bgmName){
      if(nextName && unlocked && !muted && !bgmSrc) startBgmBuf();
      return;
    }
    bgmName = nextName;
    stopBgmBuf();
    if(bgmName && unlocked && !muted) startBgmBuf();
    return;
  }
  const next = nextName ? (BGMS[nextName] || null) : null;
  if(bgmCur === next) return;
  if(bgmCur){ try{ bgmCur.pause(); }catch(e){} }
  bgmCur = next;
  if(bgmCur && !muted && unlocked){ try{ bgmCur.currentTime = 0; const pr = bgmCur.play(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){} }
}
function toggleMute(){
  muted = !muted;
  writeStr('insung.mute', muted ? '1' : '0');
  if(audioMode === 'webaudio'){
    if(muted) stopBgmBuf();
    else if(bgmName) startBgmBuf();
    return;
  }
  if(muted){ for(const k in BGMS){ try{ BGMS[k].pause(); }catch(e){} } }
  else if(bgmCur){ try{ const pr = bgmCur.play(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){} }
}
function pauseAudioForHide(){
  if(audioMode === 'webaudio'){ try{ if(actx && actx.state === 'running' && actx.suspend) actx.suspend(); }catch(e){} return; }
  for(const k in BGMS){ try{ BGMS[k].pause(); }catch(e){} }
}
function resumeAudioFromHide(){
  if(audioMode === 'webaudio'){ try{ if(actx && unlocked && !muted && actx.state === 'suspended'){ const pr = actx.resume(); if(pr && pr.catch) pr.catch(()=>{}); } }catch(e){} return; }
  if(bgmCur && !muted && unlocked && bgmCur.paused){ try{ const pr = bgmCur.play(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){} }
}

/* ───────────────────────────── storage (per-item keys, never written on load) ───────────────────────────── */
function readStr(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function writeStr(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function loadStageRec(n){ try{ const o = JSON.parse(readStr('insung.s'+n) || 'null'); return (o && typeof o==='object') ? o : null; }catch(e){ return null; } }
function loadProgress(){
  const rec = new Array(STAGES.length + 1).fill(null);
  for(let i=1;i<=STAGES.length;i++) rec[i] = loadStageRec(i);
  return { rec, totalDeaths: parseInt(readStr('insung.totalDeaths')||'0',10) || 0 };
}
function stageUnlocked(i){ return i===0 || !!(progress.rec[i] && progress.rec[i].c); }

/* ───────────────────────────── level builders ───────────────────────────── */
function G(s,x0,x1,top){ top = top||0; s.solids.push({x:x0,y:top,w:x1-x0,h:((s.bottom!=null?s.bottom:440)+300)-top,kind:'ground'}); }
function PL(s,x,y,w,kind,ex){
  const o = Object.assign({x,y,w,h:16,kind:kind||'plat'}, ex||{});
  if(o.kind==='vanish'){ o.on = o.on||1.5; o.off = o.off||0.8; o.phase = o.phase||0; o.active = true; }
  if(o.kind==='crumble'){ o.delay = o.delay||0.46; o.state='idle'; o.t=0; o.vy=0; o.y0=y; }
  if(o.kind==='hudplat'){ o.t=0; o.state='idle'; o.solid=true; o.angry=0; }
  if(o.kind==='ghost'){ o.hitT=0; }
  if(o.kind==='fragile'){ o.state='idle'; o.t=0; o.vy=0; o.y0=y; }
  if(o.kind==='elevator'){ o.ax=o.ax==null?x:o.ax; o.ay=o.ay==null?y:o.ay; o.bx=o.bx==null?x:o.bx; o.by=o.by==null?y:o.by; o.speed=o.speed||34; o.wait=o.wait==null?0.35:o.wait; o.armed=false; o.done=false; o.t=0; o.standT=0; o.dx=0; o.dy=0; }
  if(o.kind==='bubble'){ o.state='idle'; o.t=0; o.delay=o.delay||0.50; o.vy=0; o.y0=y; o.respawn=o.respawn||2.8; }
  if(o.kind==='cloud'){ o.state='idle'; o.t=0; o.delay=o.delay||0.44; o.vy=0; o.y0=y; o.respawn=o.respawn||3.2; }
  if(o.kind==='faux'){ o.state='idle'; o.t=0; o.vy=0; o.y0=y; o.delay=o.delay||0.32; o.respawn=o.respawn||2.2; }
  if(o.kind==='beat'){ o.pat=o.pat||'1010'; o.beatOff=o.beatOff||0; }
  if(o.kind==='glitch'){ o.ax=(o.ax==null?x:o.ax); o.ay=(o.ay==null?y:o.ay); o.bx=(o.bx==null?x:o.bx); o.by=(o.by==null?y:o.by); o.dur=o.dur||1.5; o.warnT=o.warnT||0.32; o.solid=true; o.dx=0; o.dy=0; }
  s.solids.push(o); return o;
}
function MOVE(s,ax,ay,w,bx,by,speed,phase){
  const L = Math.hypot(bx-ax,by-ay);
  const o = {x:ax,y:ay,w,h:18,kind:'move',ax,ay,bx,by,speed,phase:phase||0,L,t:0,dx:0,dy:0};
  s.solids.push(o); return o;
}
function PH(s,x,y,w){ s.phantoms.push({x,y,w,h:16}); }
function SPKG(s,x0,x1,top){ top = top||0; s.hazards.push({kind:'spike',x:x0,y:top-26,w:x1-x0,h:26,dir:'up'}); }
function SPK(s,x,y,w,h,dir){ s.hazards.push({kind:'spike',x,y,w,h,dir:dir||'up'}); }
function DROP(s,x,w,h,floorY,trigX0,trigX1,warn,speed){
  s.hazards.push({kind:'drop', x, w, h, y0: s.top-30, y: s.top-30, floor: floorY, triggerX0:trigX0, triggerX1:trigX1, warn: (warn||0.5)*0.72, speed: speed||1550, state:'idle', t:0, vy:0, armed:true});
}
// 위장 천장 블록: 평범한 돌 블록처럼 천장에 붙어 있다가, 아래를 지나가면 가시를 드러내고 내려찍는다
function SNEAK(s,x,w,h,floorY,trigX0,trigX1,warn,y0){
  const _y0 = (y0==null ? floorY-h-118 : y0);
  s.hazards.push({kind:'drop', x, w, h, y0: _y0, y: _y0, floor: floorY, triggerX0:trigX0, triggerX1:trigX1, warn: warn==null?0.24:warn, speed: 1900, state:'idle', t:0, vy:0, armed:true, sneak:true});
}
// 유턴 톱날: 옆에서 굴러와 점프로 넘기면 중간에 유턴해서 뒤통수를 친다
function SAWTRAP(s,trigX0,trigX1,side,uturnT){
  s.sawTraps.push({ trigX0, trigX1, side: side<0?-1:1, uturnT: uturnT||1.15, armed:true });
}
// 숨어 있다가 경고(warn: 바닥 틈새 열림 + 먼지) 뒤에 솟는 가시 — 공정 기준: delay >= 0.30s, w <= 86, h <= 62
function RISE(s,x,w,h,floorY,trigX0,trigX1,delay,upTime){
  s.hazards.push({kind:'rise', x, w, h, floor:floorY, triggerX0:trigX0, triggerX1:trigX1, delay: delay==null?0.30:delay, upTime: upTime||0.55, state:'idle', t:0, dustT:0});
}
function LAND(s,x,w,floorY,h,delay){
  s.hazards.push({kind:'land', x, w, h: h||66, floor:floorY, delay: delay==null?0.28:delay, state:'idle', t:0});
}
function PAD(s,x,w,surfY,ceil,lock){
  s.pads.push({ x, w, y: ceil ? surfY : surfY-16, h:16, surface:surfY, ceil:!!ceil, cd:0, pulse:0, lock:!!lock });
}
function FLAG(s,x,yBase,type,ex){
  const f = Object.assign({ x, yBase, type:type||'real', passed:false, state:'idle', t:0, hopT:0, hopFrom:null, hopTo:null, hopDur:0.26 }, ex||{});
  if(f.pos && !f.split) f.split = f.pos;                       // 분신 세이브는 pos로 지정해도 동일하게 처리
  if(f.real != null && f.realIdx == null) f.realIdx = f.real;
  s.flags.push(f); return f;
}
// 코인: ex.trap = 링크 id → 먹는 순간 연결된 함정(다리 추락·가시 솟음·슬라이드)이 발동한다
function COIN(s,x,y,ex){ const c = Object.assign({ x, y: (y==null?-52:y), r:15, used:false, spin: Math.random()*6 }, ex||{}); s.coins.push(c); return c; }
function SIGN(s,x,y,text,w){ s.signs.push({ x, y, text, w: w||undefined, rot:(hash(x)*0.1-0.05) }); }

// ── v8 신규 기믹 빌더 ──────────────────────────────────────────────
// 움직이는 낭떠러지: 점프하는 순간 절벽이 (bx,by)만큼 쑥 다가온다 → 너무 멀리 뛰면 반대쪽으로 낙하
function SHIFT(s,x,y,w,h,bx,by,speed,trigX0,trigX1,hold,ex){
  const o = Object.assign({kind:'shift', x, y, w, h:h||140, x0:x, y0:y, bx:bx||0, by:by||0, speed:speed||420,
    trigX0, trigX1, holdT:hold==null?1.4:hold, state:'idle', t:0, dx:0, dy:0}, ex||{});
  // 바닥형 움직이는 절벽은 항상 화면 바닥(s.bottom+300)까지 깊게 이어져 공중에 뜬 네모 덩어리가 없다
  o.h = Math.max(o.h, ((s.bottom!=null?s.bottom:440)+300) - o.y);
  o.dur = Math.max(0.08, Math.hypot(o.bx, o.by)/(o.speed||420));
  s.solids.push(o); return o;
}
// 시소/도개교: mode 'tilt' = 중심 축에서 몸무게로 기울며 미끄러짐, 'flip' = 끝에 닿으면 반대쪽이 확 들려 뒤로 튕김
function SEESAW(s,pivotX,topY,w,ex){
  const e = Object.assign({maxAng:0.34, mode:'tilt', liftDir:1}, ex||{});
  const flip = e.mode === 'flip';
  // tilt: 중심 축(pivotX) 양옆 w/2 · flip: 한쪽 끝 축(pivotX)에서 +x로 w만큼 뻗은 도개교
  // tilt 모드는 가장 낮게 기울었을 때 끝단이 지면 높이(topY)와 딱 맞도록 축을 그만큼 올려 둔다
  const axY = flip ? topY : topY - Math.tan(e.maxAng) * (w/2);
  const o = Object.assign({kind:'seesaw', pivotX, topY: axY, baseY: topY, w, h:22, half: flip ? w : w/2, fspan: flip, x0: flip ? pivotX : pivotX - w/2, x1: flip ? pivotX + w : pivotX + w/2, ang:0, angVel:0, state:'idle', t:0, _lastSy:null}, e);
  s.solids.push(o); return o;
}
// 피스톤: 평범한 바닥 블록인 척하다가 트리거를 밟으면 위로 쑥 솟아오른다
function PISTON(s,x,w,floorY,hExt,trigX0,trigX1,ex){
  const o = Object.assign({kind:'piston', x, w, floorY, hExt:hExt||110, trigX0, trigX1, delay:0.10, outDur:0.09, holdT:0.55, inDur:0.22,
    ext:0, state:'idle', t:0, dy:0, y:floorY, h:1}, ex||{});
  s.solids.push(o); return o;
}
// 천장 압착: 머리 위에 떠 있던 거대 석판이 쿵 떨어져 좁은 통로를 짓밟는다 (달려서 빠져나가야 산다)
function CRUSHER(s,x,w,floorY,trigX0,trigX1,ex){
  const o = Object.assign({kind:'crusher', x, w, h:92, floorY, restBottom:floorY-245, downBottom:floorY-12, speed:300, warn:0.14, holdT:0.55, upDur:0.55,
    trigX0, trigX1, bottom:floorY-205, state:'idle', t:0, y:floorY-205-92}, ex||{});
  s.solids.push(o); return o;
}
// 코인·훼이크 UI에 연결된 발판: 평소엔 진짜 발판, 링크가 발동하면 흔들리다 떨어진다
function LINKPLAT(s,x,y,w,h,link,ex){
  const o = Object.assign({kind:'linkplat', x, y, w, h:h||16, link, state:'idle', t:0, vy:0, y0:y, delay:0.10}, ex||{});
  s.solids.push(o); return o;
}
// 코인에 연결된 뒤집히는 가시: 평소엔 바닥과 똑같다가 링크가 발동하면 솟아오른다
function FLIPSPIKE(s,x,floorY,w,h,ex){
  const o = Object.assign({kind:'flipspike', x, floor:floorY, w, h:h||70, link:'', state:'idle', t:0, holdT:1.2, delay:0.24, dustT:0}, ex||{});
  s.hazards.push(o); return o;
}
// 가짜 UI 훼이크: 사망 배너('뻥이야 ㅋ') 또는 일시정지 창이 스쳐 지나가며 연결된 바닥을 슬라이드시킨다
function FAKEUI(s,x0,x1,type,link,linkDelay,dur){
  const fu = { x0, x1, type: type||'death', link: link||'', linkDelay: linkDelay==null?0.06:linkDelay, dur: dur||0.72, state:'idle', t:0, linked:false };
  s.fakeUi.push(fu); return fu;
}

// ── v13 신규 기믹 빌더 (6~10 스테이지 전용: 중복 없는 새 함정) ─────────────────
function IG(s,x0,x1,top){ top = top||0; s.solids.push({x:x0,y:top,w:x1-x0,h:((s.bottom!=null?s.bottom:440)+300)-top,kind:'ground',icy:true}); }
function ICE(s,x,y,w,ex){ const o = Object.assign({x,y,w,h:16,kind:'ice'}, ex||{}); s.solids.push(o); return o; }
function ICICLE(s,cx,floorY,trigX0,trigX1,ex){
  const o = Object.assign({kind:'icicle', x:cx-17, w:34, h:56, y0:-232, y:-232, floor:floorY, triggerX0:trigX0, triggerX1:trigX1,
    delay:0.55, speed:1500, state:'idle', t:0, vy:0}, ex||{});
  s.hazards.push(o); return o;
}
function CONV(s,x,y,w,dir,speed,ex){
  const o = Object.assign({kind:'conveyor', x, y, w, h:16, baseDir: dir<0?-1:1, dir: dir<0?-1:1, speed: speed||150,
    flip:'timer', period:3.0, phase:0, t:0, cd:0, flash:0, flipWarn:false, dx:0, dy:0}, ex||{});
  s.solids.push(o); return o;
}
function REPEL(s,x,y,w,h){ const o = {kind:'repel', x, y, w:w||48, h:h||48, cd:0, pulse:0}; s.solids.push(o); return o; }
function LASER(s,cx,y0,y1,onT,offT,phase,ex){
  const o = Object.assign({kind:'laser', axis:'v', cx, x:cx-6, w:12, y0, y1, onT:onT||0.9, offT:offT||1.6, phase:phase||0, warnT:0.5, col:'#ff3df0'}, ex||{});
  s.hazards.push(o); return o;
}
function LASERH(s,x0,x1,cy,onT,offT,phase,ex){
  const o = Object.assign({kind:'laser', axis:'h', x:x0, w:x1-x0, cy, y:cy-6, h:12, y0:cy, y1:cy, onT:onT||0.9, offT:offT||1.6, phase:phase||0, warnT:0.5, col:'#3df5ff'}, ex||{});
  s.hazards.push(o); return o;
}
function SAND(s,x,y,w,ex){ const o = Object.assign({kind:'sink', x, y, w, h:18, y0:y, maxSink:100, speed:30, recover:40, sink:0, state:'idle', t:0, vy:0, dy:0, dx:0}, ex||{}); s.solids.push(o); return o; }
function LAVA(s,x0,x1,baseY,peakY,upT,holdT,downT,phase,ex){
  const h = Object.assign({kind:'wave', x:x0, w:x1-x0, baseY, peakY, upT:upT||0.9, holdT:holdT||0.5, downT:downT||1.2, phase:phase||0}, ex||{});
  s.hazards.push(h); return h;
}
function PEND(s,px,py,len,amp,period,phase,ex){
  const r = 24;
  const h = Object.assign({kind:'pendulum', px, py, len, amp:amp||0.85, period:period||2.4, phase:phase||0, r, x:px-len-r, w:(len+r)*2}, ex||{});
  s.hazards.push(h); return h;
}
function MIRAGE(s,x,y,w){ const o = {x,y,w,h:16,kind:'mirage', touched:0}; s.solids.push(o); return o; }
function LOWG(s,x0,x1){ if(!s.lowGZones) s.lowGZones = []; s.lowGZones.push([x0,x1]); }
function SHRINK(s,x,y,w,ex){ const o = Object.assign({kind:'shrink', x, y, w, w0:w, cx:x+w/2, h:16, stepW:24, maxUses:4, shrinkRate:22, used:0, cd:0, state:'idle', t:0, vy:0, pulse:0}, ex||{}); s.solids.push(o); return o; }
function DOMINO(s,x,y,w,gid,idx,gap,ex){
  if(!s.dominoGroups) s.dominoGroups = {};
  if(!s.dominoGroups[gid]) s.dominoGroups[gid] = { started:false, t:0, gap: gap==null?0.24:gap };
  const o = Object.assign({kind:'domino', x, y, w, h:16, y0:y, gid, idx, state:'idle', t:0, vy:0}, ex||{});
  s.solids.push(o); return o;
}
function WARPFLAG(s,x,yBase,pos){
  const f = FLAG(s, x, yBase, 'warpSave', { cd:0, curIdx:0, warpFx:0 });
  f.pos = pos.map(a=>[a[0],a[1]]);
  return f;
}

/* ── v14 신규 기믹 빌더 (11~20 스테이지 전용: 중복 없는 새 함정) ─────────────── */
function BUOY(s,x0,x1){ if(!s.buoyZones) s.buoyZones=[]; s.buoyZones.push([x0,x1]); }
function MIRRORJUMP(s,x0,x1){ if(!s.mirrorJumpZones) s.mirrorJumpZones=[]; s.mirrorJumpZones.push([x0,x1]); }
function INERTIA(s,x0,x1){ if(!s.inertiaZones) s.inertiaZones=[]; s.inertiaZones.push([x0,x1]); }
function CURRENT(s,x0,x1,dir,force,period,phase,ex){
  if(!s.currents) s.currents=[];
  const o=Object.assign({x0,x1,dir:dir<0?-1:1,baseDir:dir<0?-1:1,force:force||900,period:period||0,phase:phase||0,flipWarn:false}, ex||{});
  s.currents.push(o); return o;
}
function ANCHOR(s,x,w,floorY,trigX0,trigX1,warn,ex){
  const ty=(s.top!=null?s.top:-820)+40;
  const h=Object.assign({kind:'anchor', x, w:w||46, h:74, y0:ty, y:ty, floor:floorY, triggerX0:trigX0, triggerX1:trigX1, warn:(warn==null?0.42:warn)*0.72, speed:1750, state:'idle', t:0, vy:0, armed:true}, ex||{});
  h.y=h.y0; s.hazards.push(h); return h;
}
function GEAR(s,gx,gy,R,angSpeed,phase,w,ex){
  const o=Object.assign({kind:'gear', gx, gy, R, angSpeed:angSpeed||0.3, phase:phase||0, w:w||84, h:18, x:0, y:0, dx:0, dy:0, ang:0}, ex||{});
  o.x=gx+Math.cos(o.phase)*o.R-o.w/2; o.y=gy+Math.sin(o.phase)*o.R-o.h; s.solids.push(o); return o;
}
function CLOCKPEND(s,px,py,len,amp,period,phase,ex){
  const r=22;
  const h=Object.assign({kind:'clockpend', px, py, len, amp:amp||0.7, period:period||2.4, phase:phase||0, r, x:px-len-r, w:(len+r)*2}, ex||{});
  s.hazards.push(h); return h;
}
function HAND(s,cx,cy,len,speed,phase,ex){
  const h=Object.assign({kind:'hand', cx, cy, len:len||240, speed:speed==null?1.25:speed, phase:phase||0, mode:'spin', amp:1.1, period:2.8, baseAng:Math.PI/2, th:10, x:cx-len, w:len*2}, ex||{});
  s.hazards.push(h); return h;
}
function SYMSPIKE(s,x,floor,w,h,dir,trigX0,trigX1,delay,ceil,ex){
  const hh=Object.assign({kind:'symspike', x, w:w||74, h:h||54, floor, dir:dir||'up', ceil:ceil!=null?ceil:((s.top!=null?s.top:-820)+60), triggerX0:trigX0, triggerX1:trigX1, delay:delay==null?0.34:delay, upTime:0.6, state:'idle', t:0, dustT:0}, ex||{});
  if(hh.dir==='down' && ex && ex.ceil!=null) hh.ceil=ex.ceil;
  s.hazards.push(hh); return hh;
}
function SHOCK(s,x,w,floorY,offT,warnT,onT,phase,ex){
  const h=Object.assign({kind:'shock', x, w, floor:floorY, offT:offT||1.3, warnT:warnT||0.6, onT:onT||0.75, phase:phase||0, col:'#7df9ff'}, ex||{});
  s.hazards.push(h); return h;
}
function TESLA(s,x,y,r,toX,toY,ex){ if(!s.teslas) s.teslas=[]; const o=Object.assign({x, y, r:r||38, to:[toX, toY==null?0:toY], cd:0, pulse:0}, ex||{}); s.teslas.push(o); return o; }
function WIND(s,x0,x1,dir,push,accel,period,phase,ex){ if(!s.winds) s.winds=[]; const o=Object.assign({x0,x1,baseDir:dir<0?-1:1,dir:dir<0?-1:1,push:push==null?110:push,accel:accel==null?820:accel,period:period||0,phase:phase||0,flipWarn:false}, ex||{}); s.winds.push(o); return o; }
function UPDRAFT(s,x,w,yTop,yBot,power,ex){ if(!s.updrafts) s.updrafts=[]; const o=Object.assign({x, w:w||80, yTop:yTop==null?-820:yTop, yBot:yBot==null?0:yBot, power:power||1150, accel:5200, dx:0, dy:0}, ex||{}); s.updrafts.push(o); return o; }
function GEYSER(s,x,floorY,upH,period,phase,w,ex){
  const h=Object.assign({kind:'geyser', x, w:w||46, floor:floorY, upH:upH||250, period:period||3.0, phase:phase||0, warnT:0.6, upT:0.8}, ex||{});
  s.hazards.push(h); return h;
}
function ROCKFALL(s,x,ceilY,floorY,period,phase,delay,ex){
  const h=Object.assign({kind:'rock', x:x-22, w:44, h:44, cx:x, ceil:ceilY, floor:floorY, period:period||2.8, phase:phase||0, warnT:delay==null?0.65:delay, fallT:0.5, landT:0.24, speed:1250, y:ceilY}, ex||{});
  s.hazards.push(h); return h;
}
function RISINGLAVA(s,x0,x1,baseY,maxY,speed){ if(!s.riseLava) s.riseLava=[]; const o={x:x0, w:x1-x0, baseY, maxY, y:baseY, speed:speed||26, on:false, t:0}; s.riseLava.push(o); return o; }
function SHELF(s,ax,y,w,h,bx,speed,phase,ex){ const o=Object.assign({kind:'shelf', x:ax, y, w, h, ax, bx, speed:speed||70, phase:phase||0, dx:0, dy:0}, ex||{}); s.solids.push(o); return o; }
function BOOK(s,x,w,floorY,trigX0,trigX1,ex){
  const ty=(s.top!=null?s.top:-820)+60;
  const h=Object.assign({kind:'book', x, w:w||58, h:70, y0:ty, y:ty, floor:floorY, triggerX0:trigX0, triggerX1:trigX1, warn:0.16, speed:1380, state:'idle', t:0, vy:0, armed:true, bounces:0}, ex||{});
  s.hazards.push(h); return h;
}
function BOOKMARK(s,bookX,floorY,dir,len,trigX0,trigX1,ex){
  const w=len||100;
  const h=Object.assign({kind:'bookmark', bookX, x: bookX, w, h:18, y: floorY-46, floor: floorY, dir: dir<0?-1:1, triggerX0:trigX0, triggerX1:trigX1, delay:0.26, upTime:0.58, state:'idle', t:0, dustT:0}, ex||{});
  s.hazards.push(h); return h;
}
function BEAT(s,bpm){ if(!s.beat) s.beat={bpm:bpm||124}; return s.beat; }
function GSWITCH(s,x,y,w,h){ const o={kind:'gswitch', x, y, w:w||64, h:h||14, cd:0, pulse:0}; s.solids.push(o); return o; }
function SAT(s,cx,cy,orbitR,speed,phase,r,ex){ const h=Object.assign({kind:'sat', cx, cy, orbitR, speed:speed||0.7, phase:phase||0, r:r||20, x:cx-orbitR, y:cy}, ex||{}); s.hazards.push(h); return h; }
function BLACKOUT(s,period,onT,warnT,phase){ s.blackout={period:period||5.0, onT:onT||1.25, warnT:warnT||0.5, phase:phase||0}; return s.blackout; }

/* ── v14 보조 계산 ─────────────────────────────────────────────────── */
function zoneAt(zones, p){ if(!zones || !zones.length || !p) return false; const cx = p.x + p.w/2; for(const z of zones){ if(cx >= z[0] && cx <= z[1]) return true; } return false; }
function buoyancyAt(p){ return zoneAt(stData && stData.buoyZones, p); }
function inertiaAt(p){ return zoneAt(stData && stData.inertiaZones, p); }
function mirrorJumpAt(p){ return zoneAt(stData && stData.mirrorJumpZones, p); }
function windPushAt(p){
  const s = stData; if(!s || !s.winds || !s.winds.length || !p) return 0;
  const cx = p.x + p.w/2; let v = 0;
  for(const w of s.winds){ if(cx < w.x0 || cx > w.x1) continue; v += w.dir * w.push; }
  return v;
}
function beatInfo(o, t){
  const s = stData; const bpm = (s && s.beat && s.beat.bpm) || 124;
  const len = o.pat.length;
  const pos = ((t * bpm / 60 + (o.beatOff||0)) % len + len) % len;
  const bi = Math.floor(pos), fr = pos - bi;
  const cur = o.pat.charAt(bi) === '1', nxt = o.pat.charAt((bi+1)%len) === '1';
  return { cur, change: cur !== nxt, frac: fr, bi };
}
function beatActive(o, t){ return beatInfo(o, t).cur; }
function shockMode(h){
  const T = h.offT + h.warnT + h.onT;
  const cyc = ((levelT + h.phase) % T + T) % T;
  if(cyc < h.offT) return 0;
  if(cyc < h.offT + h.warnT) return 1;
  return 2;
}
function geyserState(h){
  const cyc = ((levelT + h.phase) % h.period + h.period) % h.period;
  const rest = Math.max(0.1, h.period - h.warnT - h.upT);
  if(cyc < rest) return { st:0, k:0 };
  if(cyc < rest + h.warnT) return { st:1, k:(cyc - rest) / h.warnT };
  return { st:2, k:(cyc - rest - h.warnT) / h.upT };
}
function rockState(h){
  const cyc = ((levelT + h.phase) % h.period + h.period) % h.period;
  const tWarn = h.period - h.warnT - h.fallT - h.landT;
  if(cyc < tWarn) return { st:0, k:0 };
  if(cyc < tWarn + h.warnT) return { st:1, k:(cyc - tWarn) / h.warnT };
  if(cyc < tWarn + h.warnT + h.fallT) return { st:2, k:(cyc - tWarn - h.warnT) / h.fallT };
  return { st:3, k:(cyc - tWarn - h.warnT - h.fallT) / h.landT };
}
function satPos(h){ const a = h.phase + levelT * h.speed; return { x: h.cx + Math.cos(a) * h.orbitR, y: h.cy + Math.sin(a) * h.orbitR, a }; }
function handAngle(h){
  if(h.mode === 'swing') return h.baseAng + Math.sin((levelT + h.phase) * TAU / h.period) * h.amp;
  return h.phase + levelT * h.speed;
}
function segDistRect(x1,y1,x2,y2,r){
  const cx = r.x + r.w/2, cy = r.y + r.h/2;
  const dx = x2 - x1, dy = y2 - y1; const l2 = dx*dx + dy*dy || 1;
  let t = ((cx - x1)*dx + (cy - y1)*dy) / l2; t = clamp(t, 0, 1);
  return distPointRect(x1 + dx*t, y1 + dy*t, r);
}
function blackoutPhase(s){
  if(!s || !s.blackout) return { st:0, k:0 };
  const b = s.blackout; const T = b.period;
  const cyc = ((levelT + b.phase) % T + T) % T;
  const off = Math.max(0.1, T - b.onT - b.warnT);
  if(cyc < off) return { st:0, k:0 };
  if(cyc < off + b.warnT) return { st:1, k:(cyc - off) / b.warnT };
  return { st:2, k:(cyc - off - b.warnT) / b.onT };
}

/* ══════════════════════════════════════════════════════════════════
   STAGE 1 ~ STAGE 10
   ══════════════════════════════════════════════════════════════════ */
const STAGES = [
/* ───────────────────────────── STAGE 1 ───────────────────────────── */
{
  n:1, name:'믿음의 발판', desc:'평범한 척하다가 배신한다', theme:'candy', width:5820, top:-820, bottom:440, startX:90,
  build(s){
    // A · 순진한 튜토리얼 → 움직이는 절벽(SHIFT_GAP)
    G(s, 0, 230);
    PL(s, 230, 0, 110, 'fragile', {h:18});   // 걷기만 하면 멀쩡, 점프로 착지하면 무너진다
    G(s, 340, 620);
    SIGN(s, 210, 0, '← → 이동 · 점프');
    SHIFT(s, 850, 0, 140, 140, -122, 0, 430, 632, 772, 1.5);   // 뛰는 순간 건너편 절벽이 쑥 다가온다
    G(s, 990, 1250);
    // B · 시소 다리
    SEESAW(s, 1450, 0, 400, {maxAng:0.36});
    SIGN(s, 1035, 0, '다리는 튼튼해');
    // C · 분신 세이브 깃발 (셋 중 하나만 진짜)
    G(s, 1650, 2050);
    FLAG(s, 1870, 0, 'splitSave', {pos:[[1782,0],[1872,0],[1964,0]], real:2});
    // D · 코인 저울 배신 — 코인을 먹으면 다리가 훅 내려앉는다
    LINKPLAT(s, 2050, 0, 106, 18, 'c1', {delay:0.12});
    LINKPLAT(s, 2156, 0, 106, 18, 'c1', {delay:0.20});
    LINKPLAT(s, 2262, 0, 98, 18, 'c1', {delay:0.28});
    COIN(s, 2205, -96, {trap:'c1', trapText:'동전 획득! ...어? 다리가?!'});
    G(s, 2360, 3260);
    FLAG(s, 2475, 0, 'real');
    SNEAK(s, 2880, 84, 62, 0, 2740, 2966, 0.40, -176);
    // E · 무너지는 다리
    PL(s, 3290, 0, 86, 'crumble', {delay:.46, h:18});
    PL(s, 3438, 0, 86, 'crumble', {delay:.44, h:18});
    PL(s, 3586, 0, 86, 'crumble', {delay:.42, h:18});
    PL(s, 3734, 0, 86, 'crumble', {delay:.40, h:18});
    G(s, 3890, 4450);
    FLAG(s, 3970, 0, 'real');
    SAWTRAP(s, 4160, 4280, 1, 1.12);
    // F · 도개교(플립 시소): 끝 쪽(55%)까지 걸어가면 반대쪽이 들려 뒤로 튕긴다 — 앞에서 미리 점프하면 통과
    SEESAW(s, 4450, 0, 260, {mode:'flip', liftDir:1, maxAng:1.05});
    G(s, 4710, 5020);
    FLAG(s, 4775, 0, 'real');
    // G · 가짜 일시정지 훼이크 + 바닥 슬라이드 (멈추면 바닥이 도망간다)
    s.solids.push({x:5020, y:0, w:88, h:18, kind:'slide', state:'idle', t:0, vy:0, link:'ui1'});
    G(s, 5108, 5770);
    FAKEUI(s, 4954, 4986, 'pause', 'ui1', 0.66, 1.12);
    // H · 날아가는 출구 깃발 — 지나가면 출구가 위쪽 플랫폼으로 날아간다
    PL(s, 5310, -170, 190, 'plat');
    const gf = FLAG(s, 5660, 0, 'goal', {flyTo:[5405, -170]});
  }
},
/* ───────────────────────────── STAGE 2 ───────────────────────────── */
{
  n:2, name:'가짜 세이브', desc:'그 깃발, 믿지 마세요', theme:'purple', width:7060, top:-820, bottom:440, startX:90,
  build(s){
    // A · 가짜 세이브 #1 + 불시 천장 강타 + 가짜 안전 엘리베이터 발판
    G(s, 0, 950);
    SNEAK(s, 320, 86, 66, 0, 125, 406, 0.40, -176);
    FLAG(s, 470, 0, 'fakeBoom');
    // B
    G(s, 1080, 2000);
    FLAG(s, 1170, 0, 'real');
    RISE(s, 1400, 82, 56, 0, 1370, 1530, 0.32, 0.55);
    DROP(s, 1900, 84, 66, 0, 1760, 1880, 0.50, 1550);
    // C · HUD 데스 패널 & 유령 발판
    PL(s, 2140, -34, 190, 'hudplat');
    PH(s, 2050, -150, 200);
    G(s, 2380, 3300);
    FLAG(s, 2470, 0, 'real');
    FLAG(s, 2880, 0, 'fakeLaunch');
    DROP(s, 3190, 80, 66, 0, 2950, 3100, 0.50, 1550);
    // D · 상승 가시 + 2층으로 옮김 ㅋ + 유턴 톱날
    G(s, 3440, 4400);
    SAWTRAP(s, 3520, 3640, 1, 1.2);
    RISE(s, 3800, 82, 56, 0, 3770, 3940, 0.32, 0.5);
    FLAG(s, 4050, 0, 'upflag');
    PL(s, 3960, -520, 360, 'plat', {oneway:true});
    PL(s, 4400, -560, 66, 'plat', {oneway:true});
    PL(s, 4520, -500, 74, 'plat', {oneway:true});
    PL(s, 4640, -440, 420, 'plat', {oneway:true});
    FLAG(s, 4750, -440, 'real');
    SPKG(s, 4880, 4970, -440);
    PL(s, 5140, -380, 62, 'plat', {oneway:true});
    PL(s, 5260, -320, 62, 'plat', {oneway:true});
    // E · 최종 구간: 가짜 세이브 + 코인 저울 배신(뒤집히는 가시)
    G(s, 5380, 6060, -260);
    FLAG(s, 5520, -260, 'fakeBoom');
    FLAG(s, 5820, -260, 'real');
    FLIPSPIKE(s, 5902, -260, 92, 70, {link:'c2', holdT:1.25});
    COIN(s, 5948, -328, {trap:'c2', trapText:'동전 획득! ...발밑에 뭐가?!'});
    // F · 움직이는 절벽
    SHIFT(s, 6290, -260, 140, 140, -122, 0, 430, 6070, 6210, 1.5);
    G(s, 6430, 7040, -260);
    // G · 분신 출구 깃발
    FLAG(s, 6640, -260, 'goal', {split:[[6550,-260],[6700,-260],[6810,-260]], real:2, scam:true});
  }
},
/* ───────────────────────────── STAGE 3 ───────────────────────────── */
{
  n:3, name:'도망치는 출구', desc:'쫓아가야만 열린다', theme:'cavern', width:5500, top:-820, bottom:440, startX:90,
  build(s){
    // A · 동굴 입구: 피스톤 + 천장 압착 + 낙하 천장 가시
    G(s, 0, 600);
    SIGN(s, 130, 0, '살살 걸어가세요');
    PISTON(s, 420, 70, 0, 110, 330, 372, {delay:0.10, holdT:0.5});
    G(s, 740, 2150);
    CRUSHER(s, 820, 160, 0, 772, 804, {speed:300, warn:0.14, holdT:0.5});
    SNEAK(s, 1960, 84, 66, 0, 1700, 2044, 0.40, -172);
    FLAG(s, 1310, 0, 'real');
    // B · 도망치는 깃발 + 조작 반전 구간 (rev 2380~3210)
    G(s, 2290, 2560);
    G(s, 2700, 2960);
    G(s, 3100, 3640);
    s.revZones = [[2380, 3210]];
    SIGN(s, 2420, 0, '← → 반대로 바뀜');
    SPKG(s, 2820, 2910);
    PL(s, 2862, -200, 70, 'ghost', {h:50});
    SAWTRAP(s, 3410, 3500, 1, 1.05);
    SIGN(s, 3560, 0, '↑ 뒤쪽 위 발판으로!');
    FLAG(s, 2520, 0, 'flee', {pos:[[2520,0],[3120,0],[3880,-440],[4640,-440],[5330,-460]], next:1, ground:true});
    // C · 숨겨진 상단 루트 (지그재그)
    PL(s, 3160, -100, 78, 'plat', {faint:true});
    PL(s, 3270, -215, 78, 'plat', {faint:true});
    PL(s, 3140, -335, 78, 'plat', {faint:true});
    // D · 상단 루트 + 코인 가시 배신
    PL(s, 3300, -460, 260, 'plat', {faint:true});
    FLAG(s, 3340, -460, 'real');
    FLIPSPIKE(s, 3415, -460, 90, 70, {link:'c3', holdT:1.2});
    COIN(s, 3460, -514, {trap:'c3', trapText:'동전 획득! ...윽!'});
    PL(s, 3700, -460, 260, 'plat', {faint:true});
    PL(s, 4100, -460, 90, 'plat', {faint:true});
    PL(s, 4250, -460, 80, 'plat', {faint:true});
    PL(s, 4400, -460, 80, 'plat', {faint:true});
    LAND(s, 4400, 80, -460, 66, 0.28);
    PL(s, 4560, -460, 210, 'plat', {faint:true});
    // E · 움직이는 절벽을 건너 도망치는 깃발을 잡아라
    SHIFT(s, 4960, -460, 150, 96, -95, 0, 440, 4780, 4900, 1.4);
    PL(s, 5200, -460, 240, 'plat', {faint:true});
  }
},
/* ───────────────────────────── STAGE 4 ───────────────────────────── */
{
  n:4, name:'중력 반전의 밤', desc:'천장이 곧 바닥이다', theme:'night', width:5700, top:-820, bottom:440, startX:90,
  build(s){
    // A · 중력 반전 입문
    G(s, 0, 900);
    SNEAK(s, 500, 80, 62, 0, 100, 586, 0.45, -176);
    PAD(s, 600, 96, 0, false);
    PL(s, 520, -330, 620, 'plat', {h:60});       // C1 밑면 -270
    PL(s, 1270, -330, 660, 'plat', {h:60});      // C2 밑면 -270
    SPK(s, 1480, -270, 80, 44, 'down');
    PAD(s, 1740, 96, -270, true);
    G(s, 1400, 2500);
    FLAG(s, 1830, 0, 'real');
    // B · 움직이는 절벽 + 옛 코인(톱날) + 분신 세이브 + 가짜 렉
    G(s, 2640, 2880);
    COIN(s, 2760, -52);
    SHIFT(s, 3120, 0, 140, 140, -135, 0, 430, 2888, 3020, 1.5);
    G(s, 3300, 4100);
    SAWTRAP(s, 3400, 3520, 1, 1.15);
    FLAG(s, 3620, 0, 'splitSave', {pos:[[3560,0],[3630,0],[3700,0]], real:1});
    s.lag = { x0: 3800, x1: 3870, dur: 0.9, active:false, done:false, t:0 };
    // C · 사라지는 발판
    PL(s, 4130, -10, 110, 'vanish', {on:1.5, off:.8, phase:0});
    PL(s, 4280, -10, 110, 'vanish', {on:1.5, off:.8, phase:1.0});
    G(s, 4430, 4560);
    PL(s, 4560, 0, 80, 'fragile', {h:18});
    G(s, 4640, 4960);
    FLAG(s, 4460, 0, 'real');
    // D · 화면 뒤집힘 + 천장 출구(날아가는 출구)
    PAD(s, 4860, 96, 0, false, true);
    PL(s, 4800, -330, 780, 'plat', {h:60});      // C3 밑면 -270 (4800~5580)
    SPK(s, 5150, -270, 84, 44, 'down');
    s.flipZone = [4930, 5760];
    FLAG(s, 5480, -270, 'goal', {flyTo:[5060, -270], hit:[-314, 118], ceil:true});
    SIGN(s, 5000, -270, '화면이 뒤집힙니다');
  }
},
/* ───────────────────────────── STAGE 5 ───────────────────────────── */
{
  n:5, name:'최종 인성 시험', desc:'도망쳐도 톱날은 따라온다', theme:'hell', width:6300, top:-820, bottom:440, startX:90,
  build(s){
    s.chaser = { startX: 430, speed:205 };
    // A
    G(s, 0, 1200);
    SIGN(s, 120, 0, '최종 인성 시험');
    SNEAK(s, 430, 84, 64, 0, 200, 516, 0.40, -174);
    FLAG(s, 800, 0, 'real');
    FLAG(s, 1030, 0, 'fakeBoom');
    // B · 추격자와 함께: 움직이는 절벽
    SHIFT(s, 1410, 0, 140, 140, -110, 0, 430, 1208, 1340, 1.4);
    G(s, 1620, 2900);
    RISE(s, 1760, 82, 56, 0, 1730, 1890, 0.30, 0.5);
    FLAG(s, 2040, 0, 'real');
    FLIPSPIKE(s, 2202, 0, 92, 70, {link:'c5', holdT:1.15});
    COIN(s, 2248, -74, {trap:'c5', trapText:'동전 획득! ...발밑!'});
    SAWTRAP(s, 2410, 2530, 1, 1.1);
    // 사라지는 발판 구덩이 (2900~3420)
    PL(s, 2930, -10, 110, 'vanish', {on:1.25, off:.65, phase:0});
    PL(s, 3080, -20, 110, 'vanish', {on:1.25, off:.65, phase:0.45});
    PL(s, 3230, -10, 110, 'vanish', {on:1.25, off:.65, phase:0});
    // C · 조작 반전 + 역발사
    G(s, 3420, 3700);
    FLAG(s, 3500, 0, 'real');
    s.revZones = [[3560, 4140]];
    SIGN(s, 3570, 0, '여기도 반대로');
    PL(s, 3840, -20, 84, 'plat');
    G(s, 4064, 4400);
    FLAG(s, 4230, 0, 'fakeLaunch');
    // D · 가짜 STAGE CLEAR
    G(s, 4540, 6300);
    FLAG(s, 4900, 0, 'fakeGoal');
    SIGN(s, 4620, 0, '거의 다 왔다...!');
  }
},
/* ───────────────────────────── STAGE 6 ───────────────────────────── */
{
  n:6, name:'얼음 감옥', desc:'미끄러지면 끝 · 고드름은 하늘에서 온다', theme:'ice', width:6800, top:-820, bottom:440, startX:90,
  build(s){
    // A · 미끄러운 얼음 지면 + 고드름 낙하 입문
    G(s, 0, 700);
    SIGN(s, 110, 0, '얼음은 미끄럽다 · 고드름은 하늘에서');
    IG(s, 700, 1320);
    ICICLE(s, 1010, 0, 730, 1300, {delay:0.58});
    G(s, 1320, 1820);
    FLAG(s, 1690, 0, 'real');
    // B · 가짜 안전 캠프파이어 훼이크 + 고드름
    IG(s, 1820, 2520);
    SIGN(s, 1850, 0, '저기 안전 캠프가...?');
    FLAG(s, 2050, 0, 'fakeCamp');
    ICICLE(s, 2300, 0, 2080, 2490, {delay:0.52});
    G(s, 2520, 3140);
    FLAG(s, 2610, 0, 'real');
    ICICLE(s, 2890, 0, 2700, 3080, {delay:0.50});
    // C · 얼음 발판 건너기 (미끄러운 좁은 발판 + 고드름)
    ICE(s, 3300, -10, 150);
    ICE(s, 3610, 10, 140);
    ICE(s, 3910, -20, 150);
    ICICLE(s, 3680, 10, 3560, 3800, {delay:0.50});
    ICICLE(s, 3985, -20, 3880, 4130, {delay:0.48});
    G(s, 4220, 4900);
    FLAG(s, 4310, 0, 'real');
    // D · 고드름 이중 낙하 (얼음 위에서 타이밍)
    IG(s, 4900, 5600);
    ICICLE(s, 5080, 0, 4940, 5240, {delay:0.52});
    ICICLE(s, 5420, 0, 5280, 5560, {delay:0.52});
    G(s, 5600, 5760);
    // E · 마지막 얼음 점프 + 고드름 + 출구
    ICE(s, 5920, -10, 150);
    ICE(s, 6230, 0, 150);
    ICICLE(s, 6300, 0, 6190, 6420, {delay:0.46});
    G(s, 6540, 6800);
    FLAG(s, 6700, 0, 'goal');
  }
},
/* ───────────────────────────── STAGE 7 ───────────────────────────── */
{
  n:7, name:'네온 공장', desc:'벨트 · 레이저 · 반발 자석', theme:'cyber', width:6700, top:-820, bottom:440, startX:90,
  build(s){
    // A · 주기적으로 방향이 바뀌는 컨베이어 벨트 + 펄스 레이저
    G(s, 0, 620);
    SIGN(s, 110, 0, '벨트 · 레이저 · 자석을 조심해');
    CONV(s, 620, 0, 280, -1, 150, {flip:'timer', period:3.2, phase:0});
    G(s, 900, 1220);
    LASER(s, 1120, -250, 0, 0.8, 1.5, 0.0);
    G(s, 1220, 2060);
    FLAG(s, 1330, 0, 'real');
    LASER(s, 1620, -250, 0, 0.8, 1.6, 0.8);
    // B · 반발 자석 블록 (짧게 뛰면 뒤로 튕긴다 · 풀점프로 넘어라)
    SIGN(s, 1880, 0, '반발 자석: 닿으면 튕겨난다');
    REPEL(s, 2146, -116, 48, 48);
    G(s, 2280, 3000);
    FLAG(s, 2620, 0, 'real');
    // C · 밟으면 방향이 반대로 바뀌는 컨베이어 + 시간차 벨트
    SIGN(s, 2860, 0, '밟으면 벨트가 반대로!');
    CONV(s, 3000, 0, 280, 1, 150, {flip:'step'});
    CONV(s, 3320, 0, 240, -1, 150, {flip:'timer', period:2.6, phase:0.4});
    G(s, 3560, 4300);
    FLAG(s, 3650, 0, 'real');
    // D · 교차 레이저 게이트 2연속
    LASER(s, 3820, -250, 0, 0.7, 1.3, 0.0);
    LASER(s, 4050, -250, 0, 0.7, 1.3, 1.0);
    // E · 반발 자석 + 레이저
    REPEL(s, 4386, -116, 48, 48);
    G(s, 4520, 5300);
    FLAG(s, 4600, 0, 'real');
    LASER(s, 4850, -250, 0, 0.75, 1.35, 0.4, {col:'#3df5ff'});
    LASER(s, 5070, -250, 0, 0.75, 1.35, 1.15, {col:'#3df5ff'});
    // F · 벨트 다리 + 최종 레이저 2연속 + 출구
    CONV(s, 5420, 0, 200, 1, 170, {flip:'timer', period:2.8, phase:0});
    G(s, 5740, 6700);
    FLAG(s, 5830, 0, 'real');
    LASER(s, 6050, -250, 0, 0.6, 1.2, 0.0);
    LASER(s, 6230, -250, 0, 0.6, 1.2, 0.65);
    FLAG(s, 6520, 0, 'goal');
  }
},
/* ───────────────────────────── STAGE 8 ───────────────────────────── */
{
  n:8, name:'모래 신전', desc:'가라앉고 · 차오르고 · 신기루에 속는다', theme:'desert', width:8000, top:-820, bottom:440, startX:90,
  build(s){
    // A · 서 있으면 가라앉는 유사(모래) 발판
    G(s, 0, 560);
    SIGN(s, 110, 0, '모래는 가라앉는다 · 해일은 차오른다');
    SAND(s, 560, 0, 190, {maxSink:90, speed:30});
    SAND(s, 750, 0, 190, {maxSink:90, speed:30});
    G(s, 940, 1700);
    FLAG(s, 1040, 0, 'real');
    // B · 용암 해일 + 진짜 발판 옆의 신기루(통과) 가짜 발판
    LAVA(s, 1700, 2460, 392, -15, 0.95, 0.5, 1.25, 0);
    PL(s, 1900, -35, 100);
    MIRAGE(s, 2000, -35, 100);
    PL(s, 2210, -50, 110);
    G(s, 2460, 3160);
    FLAG(s, 2560, 0, 'real');
    SIGN(s, 2660, 0, '진짜 발판만 밟아라');
    // C · 왕복 부메랑 진자 칼날
    PEND(s, 2900, -245, 225, 0.85, 2.6, 0);
    // D · 모래 다리 (계속 달려야 가라앉기 전에 건넌다)
    SAND(s, 3160, 0, 160, {maxSink:96, speed:26});
    SAND(s, 3320, 0, 160, {maxSink:96, speed:26});
    SAND(s, 3480, 0, 160, {maxSink:96, speed:26});
    G(s, 3640, 4460);
    FLAG(s, 3730, 0, 'real');
    PEND(s, 4010, -245, 225, 0.85, 2.3, 0.5);
    // E · 신기루 다리 (진짜 옆에 붙은 가짜)
    PL(s, 4650, -35, 95);
    MIRAGE(s, 4745, -35, 95);
    G(s, 4980, 5760);
    FLAG(s, 5070, 0, 'real');
    // F · 더 빠른 용암 해일 + 신기루
    LAVA(s, 5760, 6340, 392, -15, 0.8, 0.45, 1.05, 0.3);
    PL(s, 5950, -35, 96);
    MIRAGE(s, 6046, -35, 96);
    PL(s, 6250, -55, 110);
    G(s, 6540, 7180);
    FLAG(s, 6630, 0, 'real');
    PEND(s, 6910, -245, 225, 0.85, 2.2, 0);
    // G · 마지막 모래 다리 + 진자 + 출구
    SAND(s, 7180, 0, 150, {maxSink:92, speed:34});
    SAND(s, 7330, 0, 150, {maxSink:92, speed:34});
    G(s, 7480, 8000);
    PEND(s, 7600, -245, 225, 0.85, 2.1, 0.4);
    FLAG(s, 7840, 0, 'goal');
  }
},
/* ───────────────────────────── STAGE 9 ───────────────────────────── */
{
  n:9, name:'무중력 연구소', desc:'붕 뜨고 · 줄어들고 · 워프한다', theme:'space', width:7700, top:-820, bottom:440, startX:90,
  build(s){
    // A · 저중력 구역 (높이 붕 뜬다)
    G(s, 0, 700);
    SIGN(s, 110, 0, '저중력 구역 — 높이 붕 뜬다');
    LOWG(s, 700, 1900);
    G(s, 700, 1120);
    G(s, 1370, 1900);
    FLAG(s, 1850, 0, 'real');
    // B · 축소 발판 (밟을수록 작아진다)
    G(s, 1900, 2500);
    SIGN(s, 1960, 0, '축소 발판 — 밟으면 작아진다');
    SHRINK(s, 2680, 0, 150, {stepW:26, shrinkRate:20});
    SHRINK(s, 3010, -20, 150, {stepW:26, shrinkRate:20});
    SHRINK(s, 3340, 0, 150, {stepW:26, shrinkRate:20});
    G(s, 3670, 4400);
    FLAG(s, 3760, 0, 'real');
    // C · 워프 깃발 (다가가면 한 칸 옆으로 순간이동)
    G(s, 4400, 6000);
    FLAG(s, 4460, 0, 'real');
    SIGN(s, 4490, 0, '워프 깃발: 다가가면 도망친다');
    WARPFLAG(s, 4680, 0, [[4680,0],[4930,0]]);
    FLAG(s, 5150, 0, 'real');
    // D · 천장/바닥 동시 심리전 (천장 가시 아래에선 뛰지 말고, 바닥 가시는 뛰어 넘어라)
    PL(s, 5250, -330, 650, 'plat', {h:50});
    SPK(s, 5400, -280, 70, 44, 'down');
    SPK(s, 5720, -280, 70, 44, 'down');
    SPKG(s, 5520, 5605);
    // E · 저중력 결승 구간: 큰 낙차 점프 + 바닥 가시 + 마지막 출구
    LOWG(s, 5800, 6850);
    G(s, 6500, 7700);
    FLAG(s, 6720, 0, 'real');
    SPKG(s, 6950, 7040);
    FLAG(s, 7600, 0, 'goal');
  }
},
/* ───────────────────────────── STAGE 10 ──────────────────────────── */
{
  n:10, name:'심연의 최종 성채', desc:'추격자 · 도미노 다리 · 가짜 버튼 · 정밀 점프', theme:'abyss', width:8700, top:-820, bottom:440, startX:90,
  build(s){
    s.chaser = { startX: 430, speed: 220 };
    // A · 추격자와 함께 출발
    G(s, 0, 1300);
    SIGN(s, 110, 0, '심연의 최종 성채 — 뒤를 조심해');
    FLAG(s, 980, 0, 'real');
    // B · 도미노 다리 #1 (밟으면 순서대로 무너진다)
    DOMINO(s, 1300, 0, 60, 'd1', 1, 0.30);
    DOMINO(s, 1360, 0, 60, 'd1', 2, 0.30);
    DOMINO(s, 1420, 0, 60, 'd1', 3, 0.30);
    DOMINO(s, 1480, 0, 60, 'd1', 4, 0.30);
    G(s, 1540, 2350);
    FLAG(s, 1620, 0, 'real');
    // C · 정밀 점프 러시 #1 (좁은 발판 연속 — 한 번에 정확히 착지)
    PL(s, 2570, -10, 70);
    PL(s, 2860, -40, 70);
    PL(s, 3150, -10, 70);
    PL(s, 3440, -30, 70);
    G(s, 3730, 4450);
    FLAG(s, 3810, 0, 'real');
    SPKG(s, 3950, 4030);
    SPKG(s, 4180, 4260);
    // D · 도미노 다리 #2 (더 길다)
    DOMINO(s, 4450, 0, 70, 'd2', 1, 0.24);
    DOMINO(s, 4520, 0, 70, 'd2', 2, 0.24);
    DOMINO(s, 4590, 0, 70, 'd2', 3, 0.24);
    DOMINO(s, 4660, 0, 70, 'd2', 4, 0.24);
    DOMINO(s, 4730, 0, 70, 'd2', 5, 0.24);
    G(s, 4800, 5650);
    FLAG(s, 4880, 0, 'real');
    SPKG(s, 5100, 5190);
    SPKG(s, 5370, 5460);
    // E · 정밀 점프 러시 #2 (마지막)
    PL(s, 5870, -10, 62);
    PL(s, 6150, -50, 62);
    PL(s, 6430, -10, 68);
    PL(s, 6710, -55, 62);
    PL(s, 6990, -15, 68);
    G(s, 7270, 8700);
    FLAG(s, 7380, 0, 'real');
    SIGN(s, 7520, 0, '거의 다 왔다...!');
    SPKG(s, 7750, 7830);
    SPKG(s, 7950, 8030);
    // F · 클리어 직전 가짜 STAGE CLEAR + '다시하기/메뉴' 버튼 위치 바꿔치기 훼이크
    FAKEUI(s, 8180, 8220, 'menu', '', 0, 2.3);
    FLAG(s, 8500, 0, 'goal');
  }
},
/* ───────────────────────────── STAGE 11 ───────────────────────────── */
{
  n:11, name:'심해 수족관', desc:'둥실둥실 부력 · 조류 · 닻 · 버블 발판', theme:'aqua', width:12150, top:-1500, bottom:440, startX:90,
  jumps: [
    {n:'A1 620->b990',   x:565,  y:0,    lx0:990,  lx1:1170, ly:-70},
    {n:'A2 1170->b1490', x:1115, y:-70,  lx0:1490, lx1:1670, ly:-140},
    {n:'A3 1670->b1990', x:1615, y:-140, lx0:1990, lx1:2170, ly:-60},
    {n:'A4 2170->G2510', x:2115, y:-60,  lx0:2510, lx1:2990, ly:-70},
    {n:'B1 2990->b3310', x:2935, y:-70,  lx0:3310, lx1:3500, ly:-210},
    {n:'B2 3500->G3720', x:3445, y:-210, lx0:3720, lx1:4460, ly:-400},
    {n:'C1 4460->b4700', x:4405, y:-400, lx0:4700, lx1:4920, ly:-390},
    {n:'C2 4920->G5270', x:4865, y:-390, lx0:5270, lx1:6650, ly:-330},
    {n:'E1 6650->b6940', x:6595, y:-330, lx0:6940, lx1:7120, ly:-390},
    {n:'E2 7120->b7500', x:7065, y:-390, lx0:7500, lx1:7670, ly:-320},
    {n:'E3 7670->G7880', x:7615, y:-320, lx0:7880, lx1:8700, ly:-300},
    {n:'F1 8700->b9070', x:8645, y:-300, lx0:9070, lx1:9240, ly:-340},
    {n:'F2 9240->b9630', x:9185, y:-340, lx0:9630, lx1:9800, ly:-380},
    {n:'F3 9800->b10220', x:9745, y:-380, lx0:10220, lx1:10390, ly:-330},
    {n:'F4 10390->G10540', x:10335, y:-330, lx0:10540, lx1:11180, ly:-300},
    {n:'G1 11180->b11520', x:11125, y:-300, lx0:11520, lx1:11690, ly:-340},
    {n:'G2 11690->G11880', x:11635, y:-340, lx0:11880, lx1:12150, ly:-320},
  ],
  build(s){
    BUOY(s, 520, 12100);
    // A · 둥실둥실 부력 입문 — 버블 발판 건너기
    G(s, 0, 620);
    SIGN(s, 110, 0, '심해 수족관 — 물속에선 몸이 둥둥 (높이 점프!)');
    FLAG(s, 360, 0, 'real');
    PL(s, 990, -70, 180, 'bubble', {delay:0.60});
    PL(s, 1490, -140, 180, 'bubble', {delay:0.55});
    PL(s, 1990, -60, 180, 'bubble', {delay:0.55});
    G(s, 2510, 2990, -70);
    FLAG(s, 2640, -70, 'real');
    SIGN(s, 2700, -70, '버블 발판: 밟으면 잠시 뒤 펑!');
    // B · 상승 조류 → 높은 곳으로
    SIGN(s, 3010, -70, '상승 조류 ↑ — 점프하면 더 높이!');
    CURRENT(s, 3010, 3680, -1, 70);
    PL(s, 3310, -210, 190, 'bubble', {delay:0.55});
    G(s, 3720, 4460, -400);
    FLAG(s, 3860, -400, 'real');
    // C · 하강 조류 — 아래로 눌리니 잽싸게
    SIGN(s, 4500, -400, '하강 조류 ↓ — 오래 있지 마');
    CURRENT(s, 4460, 5000, 1, 230);
    PL(s, 4700, -390, 220, 'bubble', {delay:0.55});
    G(s, 5270, 6650, -330);
    FLAG(s, 5380, -330, 'real');
    // D · 떨어지는 닻 함정
    SIGN(s, 5520, -330, '머리 위 닻 조심!');
    ANCHOR(s, 5810, 46, -330, 5540, 5740, 0.55);
    FLAG(s, 6060, -330, 'real');
    ANCHOR(s, 6160, 46, -330, 5890, 6090, 0.55);
    ANCHOR(s, 6420, 46, -330, 6150, 6350, 0.52);
    // E · 버블 + 닻 릴레이
    PL(s, 6940, -390, 180, 'bubble', {delay:0.52});
    PL(s, 7500, -320, 170, 'bubble', {delay:0.52});
    G(s, 7880, 8700, -300);
    FLAG(s, 8000, -300, 'real');
    ANCHOR(s, 8420, 46, -300, 8150, 8350, 0.55);
    // F · 마지막 버블 릴레이
    PL(s, 9070, -340, 170, 'bubble', {delay:0.50});
    PL(s, 9630, -380, 170, 'bubble', {delay:0.50});
    PL(s, 10220, -330, 170, 'bubble', {delay:0.50});
    G(s, 10540, 11180, -300);
    FLAG(s, 10640, -300, 'real');
    ANCHOR(s, 10920, 46, -300, 10650, 10850, 0.50);
    SIGN(s, 10770, -300, '출구는 앞!');
    PL(s, 11520, -340, 170, 'bubble', {delay:0.50});
    G(s, 11880, 12150, -320);
    FLAG(s, 11990, -320, 'goal');
  }
},
/* ───────────────────────────── STAGE 12 ───────────────────────────── */
{
  n:12, name:'톱니 시계탑', desc:'회전 기어 발판 · 시계추 · 시계바늘', theme:'clock', width:13250, top:-1250, bottom:440, startX:90,
  jumps: [
    {n:'A 960->gear0', x:905, y:0, tk:'gear', ti:0, lt:0},
    {n:'A gear0->G1340', x:1135, y:-220, lx0:1340, lx1:2100, ly:-220, lt:4.834},
    {n:'B 2100->PL2280', x:2045, y:-220, lx0:2280, lx1:2370, ly:-220},
    {n:'B 2370->PL2540', x:2315, y:-220, lx0:2540, lx1:2610, ly:-220},
    {n:'B 2610->G2760', x:2555, y:-220, lx0:2760, lx1:3520, ly:-220},
    {n:'D 5120->gear1', x:5065, y:-220, tk:'gear', ti:1, lt:0},
    {n:'D gear1->G5820', x:5620, y:-270, lx0:5820, lx1:6600, ly:-270, lt:4.488},
    {n:'E 6600->PL6800', x:6545, y:-270, lx0:6800, lx1:6880, ly:-270},
    {n:'E 6880->PL7060', x:6825, y:-270, lx0:7060, lx1:7140, ly:-270},
    {n:'E 7140->PL7320', x:7085, y:-270, lx0:7320, lx1:7400, ly:-300},
    {n:'E 7400->PL7580', x:7345, y:-300, lx0:7580, lx1:7660, ly:-330},
    {n:'E 7660->G7820', x:7605, y:-330, lx0:7820, lx1:8600, ly:-360},
    {n:'F 9700->PL9890', x:9645, y:-360, lx0:9890, lx1:9970, ly:-400},
    {n:'F 9970->PL10150', x:9915, y:-400, lx0:10150, lx1:10230, ly:-440},
    {n:'F 10230->G10390', x:10175, y:-440, lx0:10390, lx1:11260, ly:-480},
    {n:'G 11260->gear2', x:11205, y:-480, tk:'gear', ti:2, lt:0},
    {n:'G gear2->G11660', x:11415, y:-700, lx0:11660, lx1:11900, ly:-700, lt:4.8335},
    {n:'H 11900->P12090', x:11845, y:-700, lx0:12090, lx1:12170, ly:-700},
    {n:'H 12170->P12350', x:12115, y:-700, lx0:12350, lx1:12430, ly:-720},
    {n:'H 12430->P12610', x:12375, y:-720, lx0:12610, lx1:12690, ly:-700},
    {n:'H 12690->G12860', x:12635, y:-700, lx0:12860, lx1:13250, ly:-700},
  ],
  build(s){
    // A · 천천히 회전하는 기어 발판 — 바닥에서 태우고 꼭대기에서 내린다
    G(s, 0, 960);
    SIGN(s, 110, 0, '톱니 시계탑 — 회전하는 기어를 타고 올라가라');
    FLAG(s, 300, 0, 'real');
    GEAR(s, 1150, -110, 110, -0.65, Math.PI/2, 100);
    G(s, 1340, 2100, -220);
    FLAG(s, 1460, -220, 'real');
    SIGN(s, 1560, -220, '기어는 천천히 돈다 · 타이밍을 봐');
    // B · 타이밍 진자(시계추) 사이로
    PL(s, 2280, -220, 90);
    CLOCKPEND(s, 2555, -640, 420, 0.55, 2.6, 0);
    PL(s, 2540, -220, 70);
    G(s, 2760, 3520, -220);
    FLAG(s, 2907, -220, 'real');
    CLOCKPEND(s, 3260, -640, 420, 0.55, 2.2, 0.8);
    // C · 시계바늘 스위프 장애물
    G(s, 3520, 4900, -220);
    SIGN(s, 3600, -220, '거대한 시계바늘이 지면을 쓸고 지나간다!');
    HAND(s, 4200, -480, 470, 1.1, 0);
    FLAG(s, 4780, -220, 'real');
    // D · 왕복하는 기어 발판 (가운데서 아래로 처졌다가 올라온다)
    G(s, 4900, 5120, -220);
    GEAR(s, 5500, -270, 160, -0.7, Math.PI, 110);
    G(s, 5820, 6600, -270);
    FLAG(s, 5860, -270, 'real');
    CLOCKPEND(s, 6195, -690, 420, 0.5, 2.3, 0.4);
    CLOCKPEND(s, 6420, -690, 420, 0.5, 2.3, 1.3);
    // E · 진자 사이 정밀 발판
    SIGN(s, 6660, -270, '시계추를 피해 발판을 건너라');
    PL(s, 6800, -270, 80);
    CLOCKPEND(s, 6970, -720, 430, 0.45, 2.2, 0);
    PL(s, 7060, -270, 80);
    PL(s, 7320, -300, 80);
    CLOCKPEND(s, 7490, -730, 430, 0.45, 2.2, 0.9);
    PL(s, 7580, -330, 80);
    G(s, 7820, 8600, -360);
    FLAG(s, 7940, -360, 'real');
    // F · 회전 시계바늘 2연속 + 계단
    G(s, 8600, 9700, -360);
    SIGN(s, 8640, -360, '시계바늘 주의!');
    HAND(s, 9150, -620, 310, -1.05, 0.6);
    FLAG(s, 8800, -360, 'real');
    FLAG(s, 9620, -360, 'real');
    PL(s, 9890, -400, 80);
    PL(s, 10150, -440, 80);
    G(s, 10390, 11260, -480);
    FLAG(s, 10520, -480, 'real');
    CLOCKPEND(s, 10950, -900, 420, 0.5, 2.2, 0.7);
    CLOCKPEND(s, 11130, -900, 420, 0.5, 2.2, 0.2);
    // G · 최종 기어를 타고 꼭대기 출구로
    GEAR(s, 11430, -590, 110, -0.65, Math.PI/2, 100);
    G(s, 11660, 11900, -700);
    FLAG(s, 11710, -700, 'real');
    // H · 꼭대기 마지막 시계추 계단 → 출구
    SIGN(s, 11790, -700, '마지막 시계추 계단 — 출구는 앞!');
    CLOCKPEND(s, 12030, -1130, 420, 0.45, 2.1, 0);
    PL(s, 12090, -700, 80);
    CLOCKPEND(s, 12290, -1150, 420, 0.45, 2.1, 0.9);
    PL(s, 12350, -720, 80);
    PL(s, 12610, -700, 80);
    G(s, 12860, 13250, -700);
    FLAG(s, 13080, -700, 'goal');
  }
},

/* ───────────────────────────── STAGE 13 ───────────────────────────── */
{
  n:13, name:'거울의 방', desc:'조작 반전 · 점프 반전 · 환영 발판 · 대칭 가시', theme:'mirror', width:12600, top:-1100, bottom:440, startX:90,
  jumps: [
    {n:'A 900->F1090',  x:845,  y:0,    lx0:1090, lx1:1200, ly:0},
    {n:'A 1200->F1370', x:1145, y:0,    lx0:1370, lx1:1480, ly:-20},
    {n:'A 1480->F1640', x:1425, y:-20,  lx0:1640, lx1:1750, ly:-40},
    {n:'A 1750->G1900', x:1695, y:-40,  lx0:1900, lx1:2500, ly:-40},
    {n:'B 2800->PL3090', x:2745, y:-40, lx0:3090, lx1:3190, ly:-70},
    {n:'B 3190->PL3400', x:3135, y:-70, lx0:3400, lx1:3500, ly:-100},
    {n:'B 3500->G3690', x:3445, y:-100, lx0:3690, lx1:5900, ly:-120},
    {n:'D 5900->F6100', x:5845, y:-120, lx0:6100, lx1:6210, ly:-140},
    {n:'D 6210->F6380', x:6155, y:-140, lx0:6380, lx1:6490, ly:-160},
    {n:'D 6490->F6650', x:6435, y:-160, lx0:6650, lx1:6750, ly:-180},
    {n:'D 6750->F6900', x:6695, y:-180, lx0:6900, lx1:7000, ly:-200},
    {n:'D 7000->G7130', x:6945, y:-200, lx0:7130, lx1:8000, ly:-220},
    {n:'E 8000->PL8290', x:7945, y:-220, lx0:8290, lx1:8390, ly:-250},
    {n:'E 8390->PL8590', x:8335, y:-250, lx0:8590, lx1:8690, ly:-300},
    {n:'E 8690->PL8890', x:8635, y:-300, lx0:8890, lx1:8990, ly:-340},
    {n:'E 8990->G9180', x:8935, y:-340, lx0:9180, lx1:10000, ly:-380},
    {n:'F 10000->F10200', x:9945, y:-380, lx0:10200, lx1:10310, ly:-400},
    {n:'F 10310->F10480', x:10255, y:-400, lx0:10480, lx1:10590, ly:-420},
    {n:'F 10590->G10700', x:10535, y:-420, lx0:10700, lx1:11200, ly:-440},
    {n:'G 11200->P11390', x:11145, y:-440, lx0:11390, lx1:11490, ly:-460},
    {n:'G 11490->P11670', x:11435, y:-460, lx0:11670, lx1:11770, ly:-480},
    {n:'G 11770->P11950', x:11715, y:-480, lx0:11950, lx1:12050, ly:-460},
    {n:'G 12050->G12210', x:11995, y:-460, lx0:12210, lx1:12600, ly:-480},
  ],
  build(s){
    // A · 환영 발판 입문 — 닿으면 환영이었다! 하고 사라진다
    G(s, 0, 900);
    SIGN(s, 110, 0, '거울의 방 — 발밑을 믿지 마라 (환영 발판!)');
    FLAG(s, 300, 0, 'real');
    PL(s, 1090, 0, 110, 'faux', {delay:0.34});
    PL(s, 1370, -20, 110, 'faux', {delay:0.34});
    PL(s, 1640, -40, 110, 'faux', {delay:0.34});
    G(s, 1900, 2500, -40);
    FLAG(s, 2020, -40, 'real');
    // B · 점프 반전 구간 — 톡! 쳐야 높이 난다
    G(s, 2500, 2800, -40);
    SIGN(s, 2540, -40, '점프 반전! 톡! 쳐야 높이 난다 (꾹 누르면 낮게)');
    MIRRORJUMP(s, 2500, 3600);
    PL(s, 3090, -70, 100);
    PL(s, 3400, -100, 100);
    G(s, 3690, 5900, -120);
    FLAG(s, 3820, -120, 'real');
    // C · 좌우 반전 구간 + 대칭으로 솟는 가시
    s.revZones = [[4700, 5660]];
    SIGN(s, 4730, -120, '← → 반대로! 대칭 가시: 바닥은 뛰고 천장은 걷기');
    PL(s, 4700, -400, 1200, 'plat', {h:40});
    SYMSPIKE(s, 4920, -120, 74, 54, 'up', 4760, 4870, 0.36, 0);
    SYMSPIKE(s, 5300, -120, 74, 90, 'down', 4760, 4870, 0.36, -360);
    FLAG(s, 5700, -120, 'real');
    // D · 환영 발판 릴레이 + 대칭 가시 2
    PL(s, 6100, -140, 110, 'faux', {delay:0.34});
    PL(s, 6380, -160, 110, 'faux', {delay:0.34});
    PL(s, 6650, -180, 100, 'faux', {delay:0.32});
    PL(s, 6900, -200, 100, 'faux', {delay:0.32});
    G(s, 7130, 8000, -220);
    FLAG(s, 7260, -220, 'real');
    SIGN(s, 7320, -220, '대칭 가시! 바닥은 넘고 천장은 피해');
    PL(s, 7130, -560, 870, 'plat', {h:40});
    SYMSPIKE(s, 7420, -220, 74, 54, 'up', 7180, 7300, 0.36, 0);
    SYMSPIKE(s, 7700, -220, 74, 90, 'down', 7180, 7300, 0.36, -520);
    // E · 점프 반전 2 — 정밀 발판
    SIGN(s, 8040, -220, '다시 점프 반전! 톡! 톡!');
    MIRRORJUMP(s, 7900, 9250);
    PL(s, 8290, -250, 100);
    PL(s, 8590, -300, 100);
    PL(s, 8890, -340, 100);
    G(s, 9180, 10000, -380);
    FLAG(s, 9300, -380, 'real');
    // F · 마지막 환영 발판 → 출구
    PL(s, 10200, -400, 110, 'faux', {delay:0.32});
    PL(s, 10480, -420, 110, 'faux', {delay:0.32});
    G(s, 10700, 11200, -440);
    FLAG(s, 10850, -440, 'real');
    // G · 거울 복도 마지막 계단 → 출구
    SIGN(s, 10950, -440, '마지막 계단 — 출구는 앞!');
    PL(s, 11390, -460, 100);
    PL(s, 11670, -480, 100);
    PL(s, 11950, -460, 100);
    G(s, 12210, 12600, -480);
    FLAG(s, 12420, -480, 'goal');
  }
},
/* ───────────────────────────── STAGE 14 ───────────────────────────── */
{
  n:14, name:'번개 연구소', desc:'정전 암전 · 전류 바닥 · 테슬라 워프', theme:'volt', width:12400, top:-820, bottom:440, startX:90,
  jumps: [
    {n:'A 1100->PL1290', x:1045, y:0,   lx0:1290, lx1:1400, ly:-20},
    {n:'A 1400->PL1570', x:1345, y:-20, lx0:1570, lx1:1670, ly:-40},
    {n:'A 1670->PL1840', x:1615, y:-40, lx0:1840, lx1:1940, ly:-20},
    {n:'A 1940->G2100',  x:1885, y:-20, lx0:2100, lx1:3900, ly:0},
    {n:'D 3900->PL4090', x:3845, y:0,   lx0:4090, lx1:4190, ly:-20},
    {n:'D 4190->PL4370', x:4135, y:-20, lx0:4370, lx1:4470, ly:-40},
    {n:'D 4470->PL4650', x:4415, y:-40, lx0:4650, lx1:4760, ly:-20},
    {n:'D 4760->PL4920', x:4705, y:-20, lx0:4920, lx1:5020, ly:-40},
    {n:'D 5020->G5180',  x:4965, y:-40, lx0:5180, lx1:6400, ly:0},
    {n:'E 6400->PL6590', x:6345, y:0,   lx0:6590, lx1:6690, ly:-20},
    {n:'E 6690->PL6840', x:6635, y:-20, lx0:6840, lx1:6940, ly:-40},
    {n:'E 6940->PL7090', x:6885, y:-40, lx0:7090, lx1:7190, ly:-20},
    {n:'E 7190->G7330',  x:7135, y:-20, lx0:7330, lx1:8700, ly:0},
    {n:'F 8700->PL8890', x:8645, y:0,   lx0:8890, lx1:8990, ly:-20},
    {n:'F 8990->PL9160', x:8935, y:-20, lx0:9160, lx1:9260, ly:-40},
    {n:'F 9260->G9430',  x:9205, y:-40, lx0:9430, lx1:10700, ly:0},
    {n:'H 10700->P10890', x:10645, y:0,   lx0:10890, lx1:10990, ly:-20},
    {n:'H 10990->P11170', x:10935, y:-20, lx0:11170, lx1:11270, ly:-40},
    {n:'H 11270->P11450', x:11215, y:-40, lx0:11450, lx1:11550, ly:-20},
    {n:'H 11550->G11710', x:11495, y:-20, lx0:11710, lx1:12400, ly:0},
  ],
  build(s){
    BLACKOUT(s, 6.2, 1.25, 0.55, 1.0);
    // A · 전류 바닥 입문 — 경고 뒤에 흐른다
    G(s, 0, 1100);
    SIGN(s, 110, 0, '번개 연구소 — 경고 뒤 전류가 흐른다! 정전되면 발밑을 봐');
    FLAG(s, 300, 0, 'real');
    SHOCK(s, 640, 220, 0, 1.5, 0.6, 0.7, 0);
    // B · 전류 바닥 + 발판 건너기
    PL(s, 1290, -20, 110);
    PL(s, 1570, -40, 100);
    PL(s, 1840, -20, 100);
    G(s, 2100, 3900, 0);
    FLAG(s, 2220, 0, 'real');
    SHOCK(s, 2320, 260, 0, 1.4, 0.55, 0.7, 0.3);
    SHOCK(s, 2740, 200, 0, 1.3, 0.5, 0.65, 1.1);
    // C · 테슬라 워프 — 닿으면 앞으로 되돌아간다!
    SIGN(s, 3020, 0, '테슬라 구체: 닿으면 되돌아간다 — 점프로 넘어라');
    FLAG(s, 3080, 0, 'real');
    TESLA(s, 3330, -44, 30, 3090, 0);
    TESLA(s, 3610, -44, 30, 3090, 0);
    // D · 전류 발판 + 정전 속 점프
    PL(s, 4090, -20, 100);
    PL(s, 4370, -40, 100);
    PL(s, 4650, -20, 110);
    SHOCK(s, 4650, 110, -20, 1.3, 0.5, 0.65, 0.4);
    PL(s, 4920, -40, 100);
    G(s, 5180, 6400, 0);
    FLAG(s, 5300, 0, 'real');
    // E · 전류 바닥 3연속 + 발판
    SIGN(s, 5480, 0, '전류 바닥이 이어질 거야');
    SHOCK(s, 5600, 220, 0, 1.4, 0.55, 0.7, 0);
    SHOCK(s, 5900, 220, 0, 1.4, 0.55, 0.7, 0.9);
    SHOCK(s, 6220, 180, 0, 1.4, 0.55, 0.7, 1.8);
    PL(s, 6590, -20, 100);
    PL(s, 6840, -40, 100);
    PL(s, 7090, -20, 100);
    G(s, 7330, 8700, 0);
    FLAG(s, 7450, 0, 'real');
    // F · 테슬라 2연속 + 전류 + 발판
    SIGN(s, 7600, 0, '테슬라 주의!');
    TESLA(s, 7720, -44, 30, 7420, 0);
    TESLA(s, 8020, -44, 30, 7420, 0);
    SHOCK(s, 8230, 220, 0, 1.25, 0.5, 0.62, 0.5);
    FLAG(s, 8580, 0, 'real');
    PL(s, 8890, -20, 100);
    PL(s, 9160, -40, 100);
    G(s, 9430, 10700, 0);
    FLAG(s, 9550, 0, 'real');
    // G · 마지막 전류 + 테슬라
    SHOCK(s, 9880, 260, 0, 1.3, 0.5, 0.65, 0.3);
    TESLA(s, 10260, -44, 30, 9620, 0);
    FLAG(s, 10560, 0, 'real');
    // H · 암전 속 마지막 발판 + 테슬라 → 출구
    SIGN(s, 10620, 0, '출구는 앞! 마지막 테슬라 조심');
    PL(s, 10890, -20, 100);
    PL(s, 11170, -40, 100);
    PL(s, 11450, -20, 100);
    G(s, 11710, 12400, 0);
    FLAG(s, 11780, 0, 'real');
    TESLA(s, 11990, -44, 30, 11770, 0);
    FLAG(s, 12280, 0, 'goal');
  }
},
/* ───────────────────────────── STAGE 15 ───────────────────────────── */
{
  n:15, name:'바람의 협곡', desc:'방향 바뀌는 돌풍 · 구름 발판 · 상승 기류', theme:'wind', width:12200, top:-1250, bottom:440, startX:90,
  jumps: [
    {n:'B 1100->C1310', x:1045, y:0, lx0:1310, lx1:1430, ly:-10},
    {n:'B 1430->C1600', x:1375, y:-10, lx0:1600, lx1:1710, ly:-30},
    {n:'B 1710->C1870', x:1655, y:-30, lx0:1870, lx1:1980, ly:-10},
    {n:'B 1980->C2140', x:1925, y:-10, lx0:2140, lx1:2250, ly:-30},
    {n:'B 2250->C2410', x:2195, y:-30, lx0:2410, lx1:2520, ly:-10},
    {n:'B 2520->G2670', x:2465, y:-10, lx0:2670, lx1:3600, ly:0},
    {n:'C vent ride', x:3520, y:0, hold:0, lx0:3990, lx1:4240, ly:-380},
    {n:'C 4240->G4400', x:4185, y:-380, lx0:4400, lx1:4900, ly:-380},
    {n:'D 4900->P5060', x:4845, y:-380, lx0:5060, lx1:5170, ly:-380},
    {n:'D 5170->P5330', x:5115, y:-380, lx0:5330, lx1:5440, ly:-410},
    {n:'D 5440->P5600', x:5385, y:-410, lx0:5600, lx1:5710, ly:-380},
    {n:'D 5710->P5870', x:5655, y:-380, lx0:5870, lx1:5980, ly:-410},
    {n:'D 5980->G6130', x:5925, y:-410, lx0:6130, lx1:7000, ly:-380},
    {n:'E vent ride A', x:6980, y:-380, hold:0, lx0:7370, lx1:7530, ly:-760},
    {n:'E 7530->C7690', x:7475, y:-760, lx0:7690, lx1:7810, ly:-790},
    {n:'E 7810->C7960', x:7755, y:-790, lx0:7960, lx1:8080, ly:-760},
    {n:'E 8080->G8200', x:8025, y:-760, lx0:8200, lx1:9000, ly:-720},
    {n:'F 9000->C9160', x:8945, y:-720, lx0:9160, lx1:9280, ly:-720},
    {n:'F 9280->C9440', x:9225, y:-720, lx0:9440, lx1:9550, ly:-750},
    {n:'F 9550->C9710', x:9495, y:-750, lx0:9710, lx1:9820, ly:-720},
    {n:'F 9820->C9980', x:9765, y:-720, lx0:9980, lx1:10090, ly:-750},
    {n:'F 10090->G10230', x:10035, y:-750, lx0:10230, lx1:11100, ly:-720},
    {n:'G 11100->P11280', x:11045, y:-720, lx0:11280, lx1:11400, ly:-760},
    {n:'G 11400->P11550', x:11345, y:-760, lx0:11550, lx1:11670, ly:-790},
    {n:'G 11670->G11790', x:11615, y:-790, lx0:11790, lx1:12200, ly:-760},
  ],
  build(s){
    // A · 방향이 바뀌는 돌풍 입문 (평지)
    G(s, 0, 1100);
    SIGN(s, 110, 0, '바람의 협곡 — 돌풍 방향이 바뀐다 (역풍이면 느려짐)');
    FLAG(s, 320, 0, 'real');
    WIND(s, 380, 1100, 1, 95, 900, 4.0, 0);
    // B · 뒤에서 밀어주는 바람 + 구름 발판 (밟은 순서대로 뭉게구름이 사라진다)
    SIGN(s, 1140, 0, '구름 발판: 밟으면 잠시 뒤 사라진다 — 쉬지 마!');
    WIND(s, 1050, 3600, 1, 75, 900, 0);
    PL(s, 1310, -10, 120, 'cloud', {delay:0.44});
    PL(s, 1600, -30, 110, 'cloud', {delay:0.44});
    PL(s, 1870, -10, 110, 'cloud', {delay:0.44});
    PL(s, 2140, -30, 110, 'cloud', {delay:0.44});
    PL(s, 2410, -10, 110, 'cloud', {delay:0.44});
    G(s, 2670, 3600, 0);
    FLAG(s, 2800, 0, 'real');
    // C · 상승 기류 — 발을 담그면 하늘로!
    SIGN(s, 3040, 0, '상승 기류 ↑ — 발을 담그면 하늘로 올라간다!');
    UPDRAFT(s, 3630, 170, -470, 40, 900);
    PL(s, 3990, -380, 250);
    G(s, 4400, 4900, -380);
    FLAG(s, 4520, -380, 'real');
    // D · 맞바람 구간 — 느려진다, 발판을 정확히
    SIGN(s, 4460, -380, '맞바람 구간 ↓ — 역풍에선 느려진다');
    WIND(s, 4880, 6500, -1, 105, 950, 0);
    PL(s, 5060, -380, 110);
    PL(s, 5330, -410, 110);
    PL(s, 5600, -380, 110);
    PL(s, 5870, -410, 110);
    G(s, 6130, 7000, -380);
    FLAG(s, 6680, -380, 'real');
    // E · 상승 기류 2 + 구름 발판
    UPDRAFT(s, 7040, 170, -880, -340, 850);
    PL(s, 7370, -760, 160, 'cloud', {delay:0.46});
    PL(s, 7690, -790, 120, 'cloud', {delay:0.46});
    PL(s, 7960, -760, 120, 'cloud', {delay:0.46});
    G(s, 8200, 9000, -720);
    FLAG(s, 8320, -720, 'real');
    // F · 최종 구름 다리 (맞바람 속에서)
    SIGN(s, 8560, -720, '마지막 구름 다리 — 역풍이 분다');
    WIND(s, 8950, 10300, -1, 95, 950, 0);
    PL(s, 9160, -720, 120, 'cloud', {delay:0.42});
    PL(s, 9440, -750, 110, 'cloud', {delay:0.42});
    PL(s, 9710, -720, 110, 'cloud', {delay:0.42});
    PL(s, 9980, -750, 110, 'cloud', {delay:0.42});
    G(s, 10230, 11100, -720);
    FLAG(s, 10360, -720, 'real');
    // G · 출구로 가는 마지막 발판
    WIND(s, 10600, 11100, -1, 95, 950, 0);
    PL(s, 11280, -760, 120);
    PL(s, 11550, -790, 120);
    G(s, 11790, 12200, -760);
    FLAG(s, 11940, -760, 'goal');
  }
},
/* ───────────────────────────── STAGE 16 ───────────────────────────── */
{
  n:16, name:'화산 용암 동굴', desc:'용암 간헐천 · 낙석 비 · 차오르는 마그마', theme:'magma', width:12500, top:-1250, bottom:440, startX:90,
  jumps: [
    {n:'B 1200->P1390', x:1145, y:0,    lx0:1390, lx1:1490, ly:-20},
    {n:'B 1490->P1670', x:1435, y:-20,  lx0:1670, lx1:1770, ly:-40},
    {n:'B 1770->P1950', x:1715, y:-40,  lx0:1950, lx1:2050, ly:-20},
    {n:'B 2050->G2220', x:1995, y:-20,  lx0:2220, lx1:3300, ly:0},
    {n:'C 3300->P3490', x:3245, y:0,    lx0:3490, lx1:3590, ly:-20},
    {n:'C 3590->P3770', x:3535, y:-20,  lx0:3770, lx1:3870, ly:-40},
    {n:'C 3870->P4050', x:3815, y:-40,  lx0:4050, lx1:4150, ly:-20},
    {n:'C 4150->G4310', x:4095, y:-20,  lx0:4310, lx1:5250, ly:0},
    {n:'D 5250->P5430', x:5195, y:0,    lx0:5430, lx1:5540, ly:-60},
    {n:'D 5540->P5710', x:5485, y:-60,  lx0:5710, lx1:5820, ly:-140},
    {n:'D 5820->P5990', x:5765, y:-140, lx0:5990, lx1:6100, ly:-220},
    {n:'D 6100->G6260', x:6045, y:-220, lx0:6260, lx1:7460, ly:-300},
    {n:'E 7460->P7640', x:7405, y:-300, lx0:7640, lx1:7750, ly:-320},
    {n:'E 7750->P7910', x:7695, y:-320, lx0:7910, lx1:8020, ly:-340},
    {n:'E 8020->G8170', x:7965, y:-340, lx0:8170, lx1:8900, ly:-360},
    {n:'F 8900->P9090', x:8845, y:-360, lx0:9090, lx1:9200, ly:-420},
    {n:'F 9200->P9360', x:9145, y:-420, lx0:9360, lx1:9470, ly:-500},
    {n:'F 9470->P9640', x:9415, y:-500, lx0:9640, lx1:9750, ly:-580},
    {n:'F 9750->G9920', x:9695, y:-580, lx0:9920, lx1:10800, ly:-660},
    {n:'G 10800->P10990', x:10745, y:-660, lx0:10990, lx1:11100, ly:-680},
    {n:'G 11100->P11270', x:11045, y:-680, lx0:11270, lx1:11380, ly:-700},
    {n:'G 11380->P11550', x:11325, y:-700, lx0:11550, lx1:11660, ly:-690},
    {n:'G 11660->G11810', x:11605, y:-690, lx0:11810, lx1:12500, ly:-720},
  ],
  build(s){
    // A · 간헐천 입문 — 예고 뒤에 치솟는다
    G(s, 0, 1100);
    SIGN(s, 110, 0, '화산 용암 동굴 — 예고 뒤 용암 간헐천이 치솟는다!');
    FLAG(s, 320, 0, 'real');
    GEYSER(s, 700, 0, 250, 3.2, 0, 46);
    GEYSER(s, 940, 0, 260, 3.2, 1.4, 46);
    // B · 낙석 비
    PL(s, 1390, -20, 100);
    PL(s, 1670, -40, 100);
    PL(s, 1950, -20, 100);
    G(s, 2220, 3300, 0);
    FLAG(s, 2340, 0, 'real');
    SIGN(s, 2460, 0, '천장 낙석 주의 — 바닥의 그림자를 봐!');
    ROCKFALL(s, 2580, -660, 0, 2.6, 0, 0.65);
    ROCKFALL(s, 2820, -660, 0, 2.2, 0.7, 0.65);
    ROCKFALL(s, 3080, -660, 0, 1.9, 1.2, 0.65);
    // C · 발판 + 간헐천 지대
    PL(s, 3490, -20, 100);
    PL(s, 3770, -40, 100);
    PL(s, 4050, -20, 100);
    G(s, 4310, 5250, 0);
    FLAG(s, 4380, 0, 'real');
    SIGN(s, 4500, 0, '간헐천 3연속 — 타이밍을 노려라');
    GEYSER(s, 4620, 0, 240, 3.0, 0, 46);
    GEYSER(s, 4890, 0, 240, 3.0, 1.0, 46);
    GEYSER(s, 5130, 0, 240, 3.0, 2.0, 46);
    // D · 서서히 차오르는 마그마 #1 — 위 발판으로 탈출!
    SIGN(s, 5300, 0, '진입하면 마그마가 차오른다! 위로 올라가!');
    RISINGLAVA(s, 5250, 6260, 420, -180, 30);
    PL(s, 5430, -60, 110);
    PL(s, 5710, -140, 110);
    PL(s, 5990, -220, 110);
    G(s, 6260, 7460, -300);
    FLAG(s, 6400, -300, 'real');
    // E · 간헐천 + 낙석
    GEYSER(s, 6740, -300, 230, 2.8, 0, 46);
    GEYSER(s, 7000, -300, 230, 2.8, 1.1, 46);
    ROCKFALL(s, 7240, -960, -300, 2.3, 0.4, 0.65);
    PL(s, 7640, -320, 110);
    PL(s, 7910, -340, 110);
    G(s, 8170, 8900, -360);
    FLAG(s, 8290, -360, 'real');
    // F · 마그마 차오름 #2 — 더 길고 더 빠르게
    SIGN(s, 8420, -360, '마그마 상승 구간 — 쉬지 말고 올라가!');
    RISINGLAVA(s, 8900, 10050, 420, -220, 32);
    PL(s, 9090, -420, 110);
    PL(s, 9360, -500, 110);
    PL(s, 9640, -580, 110);
    G(s, 9920, 10800, -660);
    FLAG(s, 10040, -660, 'real');
    // G · 마지막 간헐천·낙석 지대 → 출구
    GEYSER(s, 10260, -660, 230, 2.8, 0.2, 46);
    ROCKFALL(s, 10480, -1180, -660, 2.2, 0.5, 0.65);
    GEYSER(s, 10660, -660, 230, 2.7, 1.3, 46);
    PL(s, 10990, -680, 110);
    PL(s, 11270, -700, 110);
    PL(s, 11550, -690, 110);
    G(s, 11810, 12500, -720);
    FLAG(s, 11980, -720, 'goal');
  }
},
/* ───────────────────────────── STAGE 17 ───────────────────────────── */
{
  n:17, name:'고요한 도서관', desc:'움직이는 책장 벽 · 떨어지는 책 · 책갈피 가시', theme:'library', width:12300, top:-820, bottom:440, startX:90,
  jumps: [
    {n:'A shelf jump',  x:560,  y:0,   lx0:790, lx1:1100, ly:0},
    {n:'B 1100->P1290', x:1045, y:0,   lx0:1290, lx1:1390, ly:-20},
    {n:'B 1390->P1570', x:1345, y:-20, lx0:1570, lx1:1670, ly:-40},
    {n:'B 1670->P1850', x:1615, y:-40, lx0:1850, lx1:1950, ly:-20},
    {n:'B 1950->G2120', x:1895, y:-20, lx0:2120, lx1:3500, ly:0},
    {n:'C 3500->P3690', x:3445, y:0,   lx0:3690, lx1:3790, ly:-20},
    {n:'C 3790->P3970', x:3735, y:-20, lx0:3970, lx1:4070, ly:-40},
    {n:'C 4070->P4250', x:4015, y:-40, lx0:4250, lx1:4350, ly:-20},
    {n:'C 4350->G4520', x:4295, y:-20, lx0:4520, lx1:6100, ly:0},
    {n:'D 6100->P6290', x:6045, y:0,   lx0:6290, lx1:6390, ly:-20},
    {n:'D 6390->P6570', x:6345, y:-20, lx0:6570, lx1:6670, ly:-40},
    {n:'D 6670->P6850', x:6615, y:-40, lx0:6850, lx1:6950, ly:-20},
    {n:'D 6950->G7120', x:6895, y:-20, lx0:7120, lx1:8300, ly:0},
    {n:'E 8300->P8490', x:8245, y:0,   lx0:8490, lx1:8590, ly:-20},
    {n:'E 8590->P8770', x:8535, y:-20, lx0:8770, lx1:8870, ly:-40},
    {n:'E 8870->P9050', x:8815, y:-40, lx0:9050, lx1:9150, ly:-20},
    {n:'E 9150->G9320', x:9095, y:-20, lx0:9320, lx1:10600, ly:0},
    {n:'F 10600->P10790', x:10545, y:0, lx0:10790, lx1:10890, ly:-20},
    {n:'F 10890->P11070', x:10835, y:-20, lx0:11070, lx1:11170, ly:-40},
    {n:'F 11170->P11350', x:11115, y:-40, lx0:11350, lx1:11450, ly:-20},
    {n:'F 11450->G11610', x:11395, y:-20, lx0:11610, lx1:12300, ly:0},
  ],
  build(s){
    // A · 앞뒤로 움직이는 책장 벽
    G(s, 0, 1100);
    SIGN(s, 110, 0, '고요한 도서관 — 책장과 책이 먼저 움직인다');
    FLAG(s, 320, 0, 'real');
    SIGN(s, 430, 0, '움직이는 책장: 넘어가거나 꼭대기에 올라타!');
    SHELF(s, 600, -150, 64, 150, 960, 78, 0);
    // B · 위에서 떨어지는 두꺼운 책 (한 번 튕긴다!)
    PL(s, 1290, -20, 100);
    PL(s, 1570, -40, 100);
    PL(s, 1850, -20, 100);
    G(s, 2120, 3500, 0);
    FLAG(s, 2240, 0, 'real');
    SIGN(s, 2340, 0, '떨어지는 책 조심 — 쿵 하고 한 번 더 튕긴다');
    BOOK(s, 2520, 58, 0, 2280, 2430);
    BOOK(s, 2880, 58, 0, 2660, 2800);
    BOOK(s, 3250, 58, 0, 3030, 3160);
    // C · 긴 책장 벽
    PL(s, 3690, -20, 100);
    PL(s, 3970, -40, 100);
    PL(s, 4250, -20, 100);
    G(s, 4520, 6100, 0);
    FLAG(s, 4640, 0, 'real');
    SHELF(s, 4880, -150, 64, 150, 5580, 90, 0.5);
    FLAG(s, 5840, 0, 'real');
    // D · 책갈피 가시 — 다가가면 책에서 튀어나온다
    PL(s, 6290, -20, 100);
    PL(s, 6570, -40, 100);
    PL(s, 6850, -20, 100);
    G(s, 7120, 8300, 0);
    FLAG(s, 7240, 0, 'real');
    SIGN(s, 7300, 0, '책갈피 가시: 다가가면 튀어나온다 — 뛰어넘어!');
    BOOKMARK(s, 7520, 0, -1, 110, 7280, 7420);
    BOOKMARK(s, 7920, 0, -1, 116, 7680, 7820);
    BOOKMARK(s, 8220, 0, -1, 100, 8000, 8130);
    // E · 책장 벽 + 낙하 책
    PL(s, 8490, -20, 100);
    PL(s, 8770, -40, 100);
    PL(s, 9050, -20, 100);
    G(s, 9320, 10600, 0);
    FLAG(s, 9440, 0, 'real');
    SHELF(s, 9620, -150, 64, 150, 10140, 85, 0);
    BOOK(s, 10440, 58, 0, 10220, 10360);
    FLAG(s, 10300, 0, 'real');
    // F · 마지막 발판 → 출구
    PL(s, 10790, -20, 100);
    PL(s, 11070, -40, 100);
    PL(s, 11350, -20, 100);
    G(s, 11610, 12300, 0);
    FLAG(s, 11800, 0, 'goal');
  }
},
/* ───────────────────────────── STAGE 18 ───────────────────────────── */
{
  n:18, name:'네온 사이버', desc:'리듬 발판 · 가로세로 레이저 · 글리치 블록', theme:'synth', width:12200, top:-820, bottom:440, startX:90,
  jumps: [
    {n:'A 1100->B1300', x:1045, y:0,   lx0:1300, lx1:1410, ly:-10},
    {n:'A 1410->B1590', x:1355, y:-10, lx0:1590, lx1:1700, ly:-30},
    {n:'A 1700->B1880', x:1645, y:-30, lx0:1880, lx1:1990, ly:-10},
    {n:'A 1990->B2170', x:1935, y:-10, lx0:2170, lx1:2280, ly:-30},
    {n:'A 2280->G2440', x:2225, y:-30, lx0:2440, lx1:3400, ly:0},
    {n:'B 3400->P3590', x:3345, y:0,   lx0:3590, lx1:3690, ly:-20},
    {n:'B 3690->P3870', x:3635, y:-20, lx0:3870, lx1:3970, ly:-40},
    {n:'B 3970->P4150', x:3915, y:-40, lx0:4150, lx1:4250, ly:-20},
    {n:'B 4250->G4420', x:4195, y:-20, lx0:4420, lx1:5800, ly:0},
    {n:'D 7500->GL0',   x:7445, y:0,   lx0:7700, lx1:7800, ly:-20},
    {n:'D 7800->P7990', x:7745, y:-20, lx0:7990, lx1:8100, ly:-30},
    {n:'D 8100->GL1',   x:8045, y:-30, lx0:8260, lx1:8360, ly:-40},
    {n:'D 8360->G8540', x:8305, y:-40, lx0:8540, lx1:9600, ly:0},
    {n:'E 9600->BPa9780', x:9545, y:0,   lx0:9780, lx1:9890, ly:-30},
    {n:'E 9890->BPb10060', x:9835, y:-30, lx0:10060, lx1:10170, ly:-50},
    {n:'E 10170->BPc10340', x:10115, y:-50, lx0:10340, lx1:10450, ly:-30},
    {n:'E 10450->G10620', x:10395, y:-30, lx0:10620, lx1:11800, ly:0},
  ],
  build(s){
    BEAT(s, 120);
    // A · 박자에 맞춰 켜지고 꺼지는 리듬 발판
    G(s, 0, 1100);
    SIGN(s, 110, 0, '네온 사이버 — 박자에 맞춰 발판이 켜진다! (점멸 예고를 봐)');
    FLAG(s, 320, 0, 'real');
    PL(s, 1300, -10, 110, 'beat', {pat:'1100', beatOff:0});
    PL(s, 1590, -30, 110, 'beat', {pat:'1100', beatOff:2});
    PL(s, 1880, -10, 110, 'beat', {pat:'1100', beatOff:0});
    PL(s, 2170, -30, 110, 'beat', {pat:'1100', beatOff:2});
    G(s, 2440, 3400, 0);
    FLAG(s, 2560, 0, 'real');
    // B · 가로/세로 레이저 빔 입문 (발판 위 점프)
    PL(s, 3590, -20, 100);
    PL(s, 3870, -40, 100);
    PL(s, 4150, -20, 100);
    G(s, 4420, 5800, 0);
    FLAG(s, 4540, 0, 'real');
    // C · 세로 레이저 게이트 + 스위프 가로 레이저
    SIGN(s, 4600, 0, '레이저는 경고 점멸 뒤에 켜진다');
    LASER(s, 4760, -260, 0, 0.8, 1.5, 0.0);
    LASER(s, 5030, -260, 0, 0.8, 1.5, 0.75);
    LASERH(s, 5260, 5660, -64, 1.0, 1.3, 0.4, {col:'#3df5ff', sweep:{cy0:-64, amp:44, period:2.4, phase:0}});
    G(s, 5800, 7500, 0);
    FLAG(s, 5920, 0, 'real');
    SIGN(s, 6040, 0, '스위프 레이저는 위아래로 움직인다 — 타이밍!');
    LASER(s, 6340, -260, 0, 0.75, 1.35, 0.2);
    LASER(s, 6640, -260, 0, 0.75, 1.35, 0.95);
    LASERH(s, 6870, 7270, -64, 1.0, 1.3, 0.0, {col:'#3df5ff', sweep:{cy0:-64, amp:44, period:2.2, phase:1.1}});
    FLAG(s, 7360, 0, 'real');
    // D · 글리치 순간이동 블록
    SIGN(s, 7540, 0, '글리치 블록: 점멸 뒤 다른 높이로 순간이동한다!');
    PL(s, 7700, -20, 100, 'glitch', {ax:7700, ay:-20, bx:7700, by:-150, dur:1.5, warnT:0.4, phase:0});
    PL(s, 7990, -30, 110);
    PL(s, 8260, -40, 100, 'glitch', {ax:8260, ay:-40, bx:8260, by:-170, dur:1.45, warnT:0.38, phase:0.7});
    G(s, 8540, 9600, 0);
    FLAG(s, 8660, 0, 'real');
    // E · 리듬 발판 2 — 번갈아 켜진다
    SIGN(s, 9060, 0, '리듬 발판 2단 — 박자를 세며 건너라');
    PL(s, 9780, -30, 110, 'beat', {pat:'1100', beatOff:0});
    PL(s, 10060, -50, 110, 'beat', {pat:'1100', beatOff:2});
    PL(s, 10340, -30, 110, 'beat', {pat:'1100', beatOff:0});
    G(s, 10620, 12200, 0);
    FLAG(s, 10720, 0, 'real');
    // F · 마지막 레이저 게이트 → 출구
    SIGN(s, 10860, 0, '마지막 레이저 게이트!');
    LASER(s, 11060, -260, 0, 0.75, 1.3, 0.0);
    LASER(s, 11260, -260, 0, 0.75, 1.3, 0.65);
    LASERH(s, 11380, 11620, -24, 0.8, 1.2, 0.2, {col:'#3df5ff'});
    LASER(s, 11780, -260, 0, 0.75, 1.3, 0.3);
    FLAG(s, 12060, 0, 'goal');
  }
},

/* ───────────────────────────── STAGE 19 ───────────────────────────── */
{
  n:19, name:'우주 정거장', desc:'중력 반전 스위치(천장 걷기) · 저중력 관성 · 궤도 위성', theme:'orbit', width:12600, top:-1250, bottom:440, startX:90,
  jumps: [
    {n:'B 1150->P1580', x:1095, y:0,    lx0:1580, lx1:1750, ly:-40},
    {n:'B 1750->P2150', x:1695, y:-40,  lx0:2150, lx1:2320, ly:-100},
    {n:'B 2320->P2720', x:2265, y:-100, lx0:2720, lx1:2890, ly:-40},
    {n:'B 2890->G3270', x:2835, y:-40,  lx0:3270, lx1:5900, ly:0},
    {n:'D 5900->P6330', x:5845, y:0,    lx0:6330, lx1:6510, ly:-50},
    {n:'D 6510->P6900', x:6455, y:-50,  lx0:6900, lx1:7070, ly:-110},
    {n:'D 7070->P7470', x:7015, y:-110, lx0:7470, lx1:7640, ly:-50},
    {n:'D 7640->G8000', x:7585, y:-50,  lx0:8000, lx1:9800, ly:0},
    {n:'F 10100->P10530', x:10045, y:0,    lx0:10530, lx1:10710, ly:-40},
    {n:'F 10710->P11100', x:10655, y:-40,  lx0:11100, lx1:11270, ly:-100},
    {n:'F 11270->P11670', x:11215, y:-100, lx0:11670, lx1:11840, ly:-40},
    {n:'F 11840->G12200', x:11785, y:-40,  lx0:12200, lx1:12600, ly:0},
  ],
  build(s){
    // A · 중력 스위치 입문
    G(s, 0, 1150);
    SIGN(s, 110, 0, '우주 정거장 — 중력 스위치를 밟으면 천장을 걷는다!');
    FLAG(s, 320, 0, 'real');
    // B · 저중력 관성 구간 — 미끄러지듯 높이 날아간다 (넓은 발판에 착지!)
    INERTIA(s, 1050, 3250);
    SIGN(s, 1160, 0, '저중력 관성 구간 — 관성이 붙는다, 넓은 발판에 착지!');
    PL(s, 1580, -40, 170);
    PL(s, 2150, -100, 170);
    PL(s, 2720, -40, 170);
    G(s, 3270, 5900, 0);
    FLAG(s, 3380, 0, 'real');
    // C · 중력 반전 스위치 — 천장 걷기
    SIGN(s, 3600, 0, '중력 스위치를 밟아 천장으로! 천장 끝 스위치로 돌아온다');
    PL(s, 3560, -380, 1900, 'plat', {h:50});
    GSWITCH(s, 3800, -14, 64, 14);
    SPK(s, 4300, -330, 70, 44, 'down');
    SPK(s, 4780, -330, 70, 44, 'down');
    SAT(s, 4560, -170, 150, 0.9, 0, 16);
    GSWITCH(s, 5100, -330, 64, 14);
    FLAG(s, 5460, 0, 'real');
    // D · 저중력 관성 #2 + 궤도 위성
    INERTIA(s, 5950, 8100);
    SIGN(s, 5960, 0, '관성 구간 + 궤도 위성 — 위성을 피해 날아라');
    SAT(s, 6600, -400, 120, 1.0, 0, 17);
    SAT(s, 7120, -420, 130, 0.9, 1.6, 17);
    PL(s, 6330, -50, 180);
    PL(s, 6900, -110, 170);
    PL(s, 7470, -50, 170);
    G(s, 8000, 10150, 0);
    FLAG(s, 8100, 0, 'real');
    // E · 중력 반전 #2 — 천장 위성 피하기
    SIGN(s, 8040, 0, '두 번째 천장 걷기 — 궤도 위성을 피해!');
    PL(s, 8300, -420, 1500, 'plat', {h:50});
    GSWITCH(s, 8180, -14, 64, 14);
    SPK(s, 8600, -370, 80, 44, 'down');
    SAT(s, 8950, -210, 150, 1.0, 0.5, 16);
    SPK(s, 9300, -370, 80, 44, 'down');
    GSWITCH(s, 9600, -370, 64, 14);
    FLAG(s, 10000, 0, 'real');
    // F · 마지막 관성 구간 + 위성 → 출구
    INERTIA(s, 10100, 12200);
    SIGN(s, 10140, 0, '마지막 관성 비행 — 출구까지!');
    SAT(s, 10900, -420, 130, 1.0, 0.2, 17);
    SAT(s, 11400, -380, 120, 0.9, 1.3, 17);
    PL(s, 10530, -40, 180);
    PL(s, 11100, -100, 170);
    PL(s, 11670, -40, 170);
    G(s, 12200, 12600, 0);
    FLAG(s, 12440, 0, 'goal');
  }
},
/* ───────────────────────────── STAGE 20 ───────────────────────────── */
{
  n:20, name:'최종 인성 시험장 EX', desc:'11~19 릴레이 · 최장 코스 · 3연속 배신', theme:'finale', width:24450, top:-2000, bottom:440, startX:90,
  jumps: [
    {n:'1 1000->b1340', x:945,  y:0,    lx0:1340, lx1:1500, ly:-60},
    {n:'1 1500->b1810', x:1445, y:-60,  lx0:1810, lx1:1980, ly:-100},
    {n:'1 1980->G2280', x:1925, y:-100, lx0:2280, lx1:3050, ly:-40},
    {n:'2 3050->gear0', x:2995, y:-40,  tk:'gear', ti:0, lt:0},
    {n:'2 gear0->G3470', x:3265, y:-260, lx0:3470, lx1:4300, ly:-260, lt:4.8335},
    {n:'2 4300->P4480', x:4245, y:-260, lx0:4480, lx1:4560, ly:-290},
    {n:'2 4560->P4720', x:4505, y:-290, lx0:4720, lx1:4800, ly:-320},
    {n:'2 4800->G4950', x:4745, y:-320, lx0:4950, lx1:6150, ly:-350},
    {n:'4 6150->F6350', x:6095, y:-350, lx0:6350, lx1:6460, ly:-360},
    {n:'4 6460->F6630', x:6405, y:-360, lx0:6630, lx1:6740, ly:-380},
    {n:'4 6740->F6910', x:6685, y:-380, lx0:6910, lx1:7020, ly:-400},
    {n:'4 7020->G7170', x:6965, y:-400, lx0:7170, lx1:8000, ly:-420},
    {n:'6 8000->P8190', x:7945, y:-420, lx0:8190, lx1:8290, ly:-440},
    {n:'6 8290->P8470', x:8235, y:-440, lx0:8470, lx1:8570, ly:-460},
    {n:'6 8570->P8750', x:8515, y:-460, lx0:8750, lx1:8850, ly:-440},
    {n:'6 8850->G9020', x:8795, y:-440, lx0:9020, lx1:10400, ly:-460},
    {n:'7 vent ride',   x:10340, y:-460, hold:0, lx0:10770, lx1:10930, ly:-760},
    {n:'7 10930->C11090', x:10875, y:-760, lx0:11090, lx1:11210, ly:-790},
    {n:'7 11210->C11360', x:11155, y:-790, lx0:11360, lx1:11480, ly:-760},
    {n:'7 11480->G11600', x:11425, y:-760, lx0:11600, lx1:12650, ly:-720},
    {n:'8 12650->P12840', x:12595, y:-720, lx0:12840, lx1:12950, ly:-770},
    {n:'8 12950->P13100', x:12895, y:-770, lx0:13100, lx1:13210, ly:-800},
    {n:'8 13210->P13360', x:13155, y:-800, lx0:13360, lx1:13470, ly:-820},
    {n:'8 13470->G13620', x:13415, y:-820, lx0:13620, lx1:14500, ly:-840},
    {n:'9 14500->P14690', x:14445, y:-840, lx0:14690, lx1:14790, ly:-860},
    {n:'9 14790->P14970', x:14735, y:-860, lx0:14970, lx1:15070, ly:-880},
    {n:'9 15070->P15250', x:15015, y:-880, lx0:15250, lx1:15350, ly:-860},
    {n:'9 15350->G15520', x:15295, y:-860, lx0:15520, lx1:16600, ly:-840},
    {n:'11 16600->B16800', x:16545, y:-840, lx0:16800, lx1:16910, ly:-850},
    {n:'11 16910->B17080', x:16855, y:-850, lx0:17080, lx1:17190, ly:-870},
    {n:'11 17190->B17360', x:17135, y:-870, lx0:17360, lx1:17470, ly:-850},
    {n:'11 17470->G17620', x:17415, y:-850, lx0:17620, lx1:19900, ly:-840},
    {n:'12 19900->P20330', x:19845, y:-840, lx0:20330, lx1:20500, ly:-880},
    {n:'12 20500->P20890', x:20445, y:-880, lx0:20890, lx1:21060, ly:-940},
    {n:'12 21060->P21450', x:21005, y:-940, lx0:21450, lx1:21620, ly:-880},
    {n:'12 21620->G21830', x:21565, y:-880, lx0:21830, lx1:24450, ly:-840},
  ],
  build(s){
    BLACKOUT(s, 7.2, 1.15, 0.5, 2.5);
    // 0 · 최종 시험장 입구
    G(s, 0, 1000);
    SIGN(s, 110, 0, '최종 인성 시험장 EX — 11~19의 모든 함정이 돌아온다');
    FLAG(s, 300, 0, 'real');
    // 1 · 심해: 부력 + 버블 + 닻
    BUOY(s, 1000, 2960);
    SIGN(s, 1040, 0, '[11 심해] 부력 점프 — 버블 발판을 건너라');
    PL(s, 1340, -60, 160, 'bubble', {delay:0.52});
    PL(s, 1810, -100, 170, 'bubble', {delay:0.52});
    G(s, 2280, 3050, -40);
    FLAG(s, 2320, -40, 'real');
    ANCHOR(s, 2620, 46, -40, 2350, 2550, 0.5);
    ANCHOR(s, 2890, 46, -40, 2620, 2820, 0.5);
    // 2 · 시계탑: 회전 기어 + 시계추
    SIGN(s, 2990, -40, '[12 시계탑] 기어를 타고 꼭대기로 — 시계추를 피해라');
    GEAR(s, 3280, -150, 110, -0.65, Math.PI/2, 100);
    G(s, 3470, 4300, -260);
    FLAG(s, 3510, -260, 'real');
    CLOCKPEND(s, 3820, -700, 420, 0.5, 2.2, 0);
    CLOCKPEND(s, 4120, -700, 420, 0.5, 2.2, 1.1);
    PL(s, 4480, -290, 80);
    PL(s, 4720, -320, 80);
    G(s, 4950, 6150, -350);
    FLAG(s, 5060, -350, 'real');
    // 3 · 거울: 환영 발판 + 대칭 가시
    SIGN(s, 5920, -350, '[13 거울] 환영 발판 — 닿으면 사라진다!');
    PL(s, 6350, -360, 110, 'faux', {delay:0.34});
    PL(s, 6630, -380, 110, 'faux', {delay:0.34});
    PL(s, 6910, -400, 110, 'faux', {delay:0.34});
    G(s, 7170, 8000, -420);
    FLAG(s, 7280, -420, 'real');
    SIGN(s, 7330, -420, '[13 거울] ← → 반전 + 대칭 가시: 바닥은 넘고 천장은 걷기');
    s.revZones = [[7150, 7760]];
    PL(s, 7170, -760, 830, 'plat', {h:40});
    SYMSPIKE(s, 7420, -420, 74, 54, 'up', 7230, 7360, 0.36, 0);
    SYMSPIKE(s, 7700, -420, 74, 90, 'down', 7230, 7360, 0.36, -720);
    FLAG(s, 7900, -420, 'real');
    // 4 · 번개: 전류 바닥 + 테슬라 워프 (정전 속에서!)
    SIGN(s, 8060, -420, '[14 번개] 전류 바닥과 테슬라 — 닿으면 되돌아간다');
    PL(s, 8190, -440, 100);
    PL(s, 8470, -460, 100);
    PL(s, 8750, -440, 100);
    G(s, 9020, 10400, -460);
    FLAG(s, 9140, -460, 'real');
    SHOCK(s, 9260, 220, -460, 1.3, 0.55, 0.65, 0.2);
    TESLA(s, 9740, -504, 30, 9150, -460);
    TESLA(s, 10020, -504, 30, 9150, -460);
    FLAG(s, 10140, -460, 'real');
    // 5 · 바람: 상승 기류 + 구름 발판
    SIGN(s, 10280, -460, '[15 바람] 상승 기류에 몸을 맡기고 구름을 건너라');
    UPDRAFT(s, 10440, 170, -960, -420, 850);
    PL(s, 10770, -760, 160, 'cloud', {delay:0.46});
    PL(s, 11090, -790, 120, 'cloud', {delay:0.46});
    PL(s, 11360, -760, 120, 'cloud', {delay:0.46});
    G(s, 11600, 12650, -720);
    FLAG(s, 11720, -720, 'real');
    WIND(s, 11700, 12650, 1, 95, 900, 3.6, 0);
    // 6 · 화산: 차오르는 마그마 + 간헐천 + 낙석
    SIGN(s, 11900, -720, '[16 화산] 진입하면 마그마가 차오른다 — 위로!');
    RISINGLAVA(s, 12650, 13440, 420, -300, 34);
    PL(s, 12840, -770, 110);
    PL(s, 13100, -800, 110);
    PL(s, 13360, -820, 110);
    G(s, 13620, 14500, -840);
    FLAG(s, 13740, -840, 'real');
    GEYSER(s, 13920, -840, 230, 2.8, 0.3, 46);
    ROCKFALL(s, 14240, -1240, -840, 2.2, 0.5, 0.65);
    // 7 · 도서관: 책장 벽 + 책갈피 가시
    SIGN(s, 14360, -840, '[17 도서관] 움직이는 책장과 책갈피 가시');
    PL(s, 14690, -860, 100);
    PL(s, 14970, -880, 100);
    PL(s, 15250, -860, 100);
    G(s, 15520, 16600, -840);
    FLAG(s, 15630, -840, 'real');
    SHELF(s, 15760, -990, 64, 150, 16160, 88, 0.5);
    BOOKMARK(s, 16420, -840, -1, 110, 16180, 16320);
    // 8 · 네온: 리듬 발판 + 레이저
    SIGN(s, 16640, -840, '[18 네온] 박자에 맞춰 켜지는 발판 — 레이저 게이트!');
    BEAT(s, 120);
    PL(s, 16800, -850, 110, 'beat', {pat:'1100', beatOff:0});
    PL(s, 17080, -870, 110, 'beat', {pat:'1100', beatOff:2});
    PL(s, 17360, -850, 110, 'beat', {pat:'1100', beatOff:0});
    G(s, 17620, 19900, -840);
    FLAG(s, 17740, -840, 'real');
    LASER(s, 17940, -1100, -840, 0.75, 1.3, 0);
    LASER(s, 18140, -1100, -840, 0.75, 1.3, 0.6);
    // 9 · 우주: 중력 반전 스위치(천장 걷기) + 관성
    SIGN(s, 17840, -840, '[19 우주] 중력 스위치를 밟아 천장을 걸어라!');
    PL(s, 18100, -1240, 1000, 'plat', {h:50});
    GSWITCH(s, 18240, -854, 64, 14);
    SPK(s, 18500, -1190, 70, 44, 'down');
    SPK(s, 18780, -1190, 70, 44, 'down');
    GSWITCH(s, 18960, -1190, 64, 14);
    FLAG(s, 19400, -840, 'real');
    SIGN(s, 19500, -840, '[19 우주] 저중력 관성 비행 — 넓은 발판에 착착!');
    INERTIA(s, 19650, 21500);
    PL(s, 20330, -880, 170);
    PL(s, 20890, -940, 170);
    PL(s, 21450, -880, 170);
    G(s, 21830, 24450, -840);
    FLAG(s, 22150, -840, 'real');
    // 피날레 · 3연속 배신
    SIGN(s, 22290, -840, '거의 다 왔다...!');
    FLAG(s, 22520, -840, 'fakeGoal', {scam:true});
    FAKEUI(s, 22980, 23020, 'death', '', 0.05, 0.74);
    FLAG(s, 23340, -840, 'fakeBoom');
    SIGN(s, 23460, -840, '이번엔 진짜?');
    FLAG(s, 23780, -840, 'fakeGoal', {scam:true});
    FAKEUI(s, 23940, 23980, 'menu', '', 0, 2.3);
    SIGN(s, 24060, -840, '진짜 출구는 앞이야!');
    FLAG(s, 24220, -840, 'goal');
  }
},
];

/* ────────── level build helpers (iframe-free, run per stage start) ────────── */
function cloneFlag(f){
  const c = Object.assign({}, f);
  if(f.pos) c.pos = f.pos.map(a=>[a[0],a[1]]);
  if(f.hit) c.hit = f.hit.slice();
  if(f.flyTo) c.flyTo = f.flyTo.slice();
  if(f.split) c.split = f.split.map(a=>[a[0],a[1]]);
  if(f.pos) c.pos = f.pos.map(a=>[a[0],a[1]]);
  if(f.hopFrom) c.hopFrom = f.hopFrom.slice();
  if(f.hopTo) c.hopTo = f.hopTo.slice();
  return c;
}
function buildStageData(def){
  const s = Object.assign({}, def, { solids:[], hazards:[], pads:[], flags:[], coins:[], signs:[], phantoms:[], saws:[], pending:[], sawTraps:[], parts:[], tips:[], fakeUi:[], lowGZones:[], buoyZones:[], mirrorJumpZones:[], inertiaZones:[], currents:[], teslas:[], winds:[], updrafts:[], riseLava:[], beat:null, dominoGroups:{} });
  def.build(s);
  for(const o of s.solids){ if(o.kind === 'slide'){ o.x0 = o.x; o.y0 = o.y; } }
  s.flagsInit = s.flags.map(cloneFlag);
  s.coinsInit = s.coins.map(c => Object.assign({}, c));
  s.fc = { active:false, phase:'', t:0, x:0, scam:false };
  return s;
}

/* ══════════════════════════════════════════════════════════════════
   GAME STATE
   ══════════════════════════════════════════════════════════════════ */
const S = { state:'title', paused:false, t:0, sceneT:0, mode:'clear' };
let progress = loadProgress();
let curStageIdx = 0;
let selectPage = 0;
let stData = null;
let player = null;
let respawn = { x:90, yBase:0 };
let deathsStage = 0, stageTime = 0, levelT = 0, deadT = 0;
let taunt = null, tauntT = -1, deathPop = 0;
let hitstop = 0, shake = 0, flashRed = 0, flashCol = null;
let clearing = false, clearT = 0, clearRec = null;
let lag = null, fc = null;
let acc = 0;
let camX = 0, camY = -190, camLook = 0, camLookY = 0;
let renderAlpha = 0;   // 고정 스텝(1/120) 잔여 시간 보간 알파 — 60/120Hz 모두 부드러운 렌더
let flipA = 0, tiltA = 0, tiltVel = 0, tiltPulse = 0, flipLocked = false;
let bgmHintShown = false;
let pressId = null, pressT = 0;
let toast = null, toastT = 0;
let keyHintT = 0;

const FIXED = 1/120;
// 조작 반전 구간(revZones): 경계 히스테리시스 48px · 전환 직후 입력 유지 버퍼 0.16s
const REV_HYST = 48, REV_GRACE = 0.16;
// ── 조작감 튜닝: 지상 가속·제동 즉각(정지 ~0.055s), 공중 미세 컨트롤, 정점 체공 + 하강 1.36배 중력
const GRAV = 2100, RUN = 335, ACC = 8200, AIR_ACC = 3600, FRIC = 6800, AIR_FRIC = 1900;
const JUMP = 890, JUMP_CUT_G = 1.12, MAXFALL = 1260, COYOTE = 0.095, BUFFER = 0.105;
const APEX_TH = 95, APEX_G = 0.58, FALL_G = 1.36, HOLD_G = 0.94, STOP_T = 0.06;
const PW = 30, PHt = 40, CORNER_NUDGE = 7;

const TAUNTS_GEN = [
  '이걸 속네', '침착해. 폰 던지지 마', '깃발은 장식이야', '한 번 더?',
  '인성 테스트 통과 중', '방금 뭐였지?', '또 속았네', '인성맵이 웃고 있다',
  '눈 감고도 되나?', '후다닥 다시 가자', '이게 인성맵이지', '아깝다, 한 번 더'
];
const TAUNTS_CAUSE = {
  fall: ['바닥이 배신했다', '봐, 거기 바닥 없잖아', '중력은 원래 배신자야'],
  spike: ['가시는 아프다', '눈 뜨고 걸어', '가시랑 친해졌네'],
  bonk: ['천장에 뭐가 있었네', '머리 조심해', '투명 블록이었어'],
  fakeBoom: ['그건 세이브가 아니야', '폭발하는 깃발도 있냐고', '세이브된 줄 알았지?'],
  fakeLaunch: ['역발사!', '날아가라, 얍!', '뒤로 가라니까'],
  rise: ['발밑을 조심해', '바닥이랑 친하지 마'],
  land: ['발판이 뜨겁다', '계속 뛰어봐'],
  drop: ['천장에서 뭐가 떨어진다', '머리 위 조심해'],
  saw: ['톱날은 인성이 없다', '톱날한테 따라잡혔다', '톱날아, 너무해'],
  fakecoin: ['동전 줍지 말랬잖아', '공짜는 없어'],
  fakeclear: ['클리어라며', '1초 만에 또 속았네', '진짜 클리어는 다음에'],
  void: ['중력에 실려 우주로', '하늘로 날아갔다'],
  slide: ['깃발은 장식이야', '바닥이 먼저 갔다'],
  crush: ['천장이 인사를 했다', '으깨짐!', '빨리 뛰었어야지'],
  fakeui: ['거짓말이잖아', '멈추면 진짜로 죽는다?'],
  icicle: ['고드름은 하늘에서 온다', '길게 서 있지 마', '머리 위 그림자를 봐'],
  laser: ['레이저는 뜨겁다', '타이밍을 읽어라'],
  wave: ['해일은 피할 수 없다', '때를 기다려'],
  sand: ['모래가 삼켰다', '계속 달려야 살아']
};

function pickTaunt(cause){
  const arr = TAUNTS_CAUSE[cause];
  if(arr && Math.random() < 0.72) return arr[(Math.random()*arr.length)|0];
  return TAUNTS_GEN[(Math.random()*TAUNTS_GEN.length)|0];
}

/* ───────────────────────────── particles / tips ───────────────────────────── */
const DUST_COL = { candy:'#fff6d8', purple:'#e6d6ff', cavern:'#c9fbff', night:'#dfe4ff', hell:'#ffd7a8', ice:'#d7f4ff', cyber:'#ffd6ff', desert:'#ffe0b0', space:'#c9d6ff', abyss:'#ffb8d0',
  aqua:'#c8fff4', clock:'#ffe2a8', mirror:'#e6f4ff', volt:'#fff06a', wind:'#eefad2', magma:'#ffcf8a', library:'#f2dcb4', synth:'#ffc8ff', orbit:'#cfe2ff', finale:'#ffd0b8' };
const RING_COL = { candy:'#fff3b0', purple:'#d6b8ff', cavern:'#8ef6ff', night:'#b9c0ff', hell:'#ffb066', ice:'#bff3ff', cyber:'#3df5ff', desert:'#ffcf8a', space:'#7de8ff', abyss:'#ff6b8a',
  aqua:'#7ff0e0', clock:'#ffd166', mirror:'#cfeaff', volt:'#ffe14d', wind:'#dff6a8', magma:'#ff9a4a', library:'#ffd28a', synth:'#ff8df5', orbit:'#8fd8ff', finale:'#ffb066' };
function themeDustCol(){ return DUST_COL[(stData && stData.theme)] || '#ffffff'; }
function themeRingCol(){ return RING_COL[(stData && stData.theme)] || '#ffffff'; }
function addPart(p){ if(stData && stData.parts.length < (lowFx ? 210 : 480)) stData.parts.push(p); }
function burstDust(x,y,n,dir){
  const dc = themeDustCol();
  for(let i=0;i<(n||5);i++){
    addPart({ x:x+(Math.random()-.5)*12, y:y+(Math.random()-.5)*4, vx:(Math.random()-.5)*95+(dir||0)*46, vy:-Math.random()*105-12,
      life:0.44+Math.random()*0.28, max:0.66, size:3+Math.random()*5.5, col: dc, kind:'dot', grav:-30, drag:2.2 });
  }
}
function burstSparks(x,y,n,col){
  for(let i=0;i<(n||8);i++){
    const a = Math.random()*TAU, sp = 120+Math.random()*290;
    addPart({ x, y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp-60, life:0.32+Math.random()*0.3, max:0.6, size:2.5+Math.random()*2.5,
      col: col||'#ffe066', kind:'dot', grav:700, drag:1.0 });
  }
}
function burstRing(x,y,col,r){
  addPart({ x, y, vx:0, vy:0, life:0.4, max:0.4, size:r||26, col:col||'#ffffff', kind:'ring', grav:0, drag:0 });
}
function burstDebris(x,y){
  const cols = ['#ff8a5c','#ff5d5d','#d6335a','#ffd166','#ffffff','#ffe9c9','#2b1220'];
  for(let i=0;i<22;i++){
    const a = Math.random()*TAU, sp = 120+Math.random()*380;
    addPart({ x:x+(Math.random()-.5)*12, y:y+(Math.random()-.5)*16, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp-240,
      life:0.55+Math.random()*0.4, max:0.95, size:4+Math.random()*6, col:cols[(Math.random()*cols.length)|0], kind:'sq',
      grav:1700, drag:0.6, rot:Math.random()*6, vr:(Math.random()-.5)*18 });
  }
  for(let i=0;i<8;i++){
    const a = Math.random()*TAU, sp = 240+Math.random()*360;
    addPart({ x, y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp-120, life:0.3+Math.random()*0.25, max:0.55, size:2.4+Math.random()*2, col:'#ffe066', kind:'line', grav:900, drag:0.9 });
  }
  burstRing(x,y,'#ff6b6b',30);
  burstRing(x,y,'#ffffff',18);
}
function burstText(x,y,text,col,size){
  if(!stData) return;
  stData.tips.push({ x, y, text, col: col||'#ffffff', t:0, dur:1.0, size: size||18 });
}
function addShake(v){ shake = Math.max(shake, v); }

/* ───────────────────────────── player ───────────────────────────── */
function makePlayer(x, yBase){
  return { x, y: yBase-PHt, prevX:x, prevY:yBase-PHt, w:PW, h:PHt, vx:0, vy:0, grounded:false, ground:null, coyote:0, buffer:0,
    jumping:false, jumpHeld:false, facing:1, gravitySign:1, flipCd:0, dead:false, squash:0, squashV:0,
    blinkT: 2.0, blink:0, invuln:0, mood:'smile', runT:0, turnCd:0, airPeak:false,
    revActive:false, revIdx:-1, revFlip:false, revT:0, revHold:0 };
}

/* ───────────────────────────── stage lifecycle ───────────────────────────── */
function startStage(i){
  for(const k in spriteCache){ if(k.indexOf('pl|')===0 || k.indexOf('spk|')===0 || k.indexOf('drop|')===0 || k.indexOf('slide|')===0) delete spriteCache[k]; }
  curStageIdx = clamp(i, 0, STAGES.length-1);
  const def = STAGES[curStageIdx];
  stData = buildStageData(def);
  if(stData.chaser){ stData.chaser = Object.assign({ x: def.startX-820, y:-34, spin:0, started:false, startX:430, speed:205 }, stData.chaser); }
  lag = stData.lag || null;
  fc = stData.fc;
  levelT = 0; stageTime = 0; deathsStage = 0; deadT = 0;
  taunt = null; tauntT = -1; deathPop = 0;
  hitstop = 0; shake = 0; flashRed = 0; flashCol = null;
  clearing = false; clearT = 0; clearRec = null;
  acc = 0; flipA = 0; tiltA = 0; tiltVel = 0; tiltPulse = 0; flipLocked = false;
  sconf.length = 0;
  respawn = { x: def.startX || 90, yBase: 0 };
  player = makePlayer(respawn.x, respawn.yBase);
  // camera snap
  camLook = 0; camLookY = 0;
  camX = camClampX(player.x + player.w/2 + 70);
  camY = camClampY(player.y + player.h/2 - 0.06*visH);
  S.state = 'play'; S.paused = false; S.sceneT = 0;
  keyHintT = (curStageIdx === 0) ? 7 : 0;
  setBgm((def.n === 5 || def.n === 10 || def.n === 20) ? 'hell' : 'main');
  if(def.n === 5 && !bgmHintShown){ bgmHintShown = true; }
  burstRing(player.x+15, player.y+20, '#ffe066', 34);
  toast = null;
}
function camClampX(x){
  const s = stData;
  if(s.width <= visW) return s.width/2;
  return clamp(x, visW/2, s.width - visW/2);
}
function camClampY(y){
  const s = stData;
  const lo = s.top + visH/2, hi = s.bottom - visH/2;
  if(lo >= hi) return (s.top + s.bottom)/2;
  return clamp(y, lo, hi);
}
function forceRespawn(){
  if(!stData || !player) return;
  resetDynamics();
  placeAtRespawn();
  p_respawnFx();
}
function placeAtRespawn(){
  const p = player;
  p.dead = false; p.x = respawn.x; p.y = respawn.yBase - p.h; p.prevX = p.x; p.prevY = p.y; p.vx = 0; p.vy = 0;
  p.grounded = false; p.ground = null; p.coyote = 0; p.buffer = 0; p.jumping = false;
  p.gravitySign = 1; p.flipCd = 0; p.facing = 1; p.invuln = 1.0; p.squash = 0.35; p.squashV = 0; p.mood = 'smile';
  deadT = 0;
  camX = camClampX(p.x + p.w/2 + 60);
  camY = camClampY(p.y + p.h/2 - 0.06*visH);
  camLook = 0; camLookY = 0;
  flipA = 0; tiltA = 0; flipLocked = false;
  p.revActive = false; p.revIdx = -1; p.revFlip = false; p.revT = 0; p.revHold = 0;
  // 도망치는 깃발(flee): 부활 지점보다 뒤에 있는 대기 위치는 건너뛰고 바로 앞 위치에 대기시킨다
  // (3스테이지 체크포인트 3340 부활 → 2520/3120을 건너뛰어 pos[2]=[3880,-440]에서 대기)
  if(stData && stData.flags){
    for(const f of stData.flags){
      if(f.type !== 'flee' || !f.pos || !f.pos.length) continue;
      let k = 0;
      while(k < f.pos.length && f.pos[k][0] <= respawn.x + 120) k++;
      if(k >= f.pos.length) k = f.pos.length - 1;
      f.x = f.pos[k][0]; f.yBase = f.pos[k][1]; f.next = Math.min(f.pos.length, k + 1);
      f.state = 'idle'; f.hopTo = null; f.hopT = 0;
    }
  }
}
function p_respawnFx(){
  sfx('respawn');
  burstRing(player.x+15, player.y+20, '#7df9ff', 36);
  burstDust(player.x+15, player.y+40, 8, 0);
}
function respawnPlayer(){
  resetDynamics();
  placeAtRespawn();
  p_respawnFx();
}
function resetDynamics(){
  const s = stData, p = player;
  for(const o of s.solids){
    if(o.kind==='crumble' || o.kind==='fragile'){ o.state='idle'; o.t=0; o.vy=0; o.y=o.y0; }
    else if(o.kind==='vanish'){ o.active = true; }
    else if(o.kind==='elevator'){ o.armed=false; o.done=false; o.t=0; o.standT=0; o.x=o.ax; o.y=o.ay; o.dx=0; o.dy=0; }
    else if(o.kind==='slide'){ o.state='idle'; o.t=0; o.vy=0; o.x=o.x0||o.x; o.y=o.y0||0; }
    else if(o.kind==='hudplat'){ o.state='idle'; o.t=0; o.solid=true; o.angry=0; }
    else if(o.kind==='ghost'){ o.hitT=0; }
    else if(o.kind==='shift'){ o.state='idle'; o.t=0; o.x=o.x0; o.y=o.y0; o.dx=0; o.dy=0; }
    else if(o.kind==='seesaw'){ o.ang=0; o.angVel=0; o.state='idle'; o.t=0; o._lastSy=null; }
    else if(o.kind==='piston'){ o.state='idle'; o.t=0; o.ext=0; o.dy=0; o.y=o.floorY; o.h=1; }
    else if(o.kind==='crusher'){ o.state='idle'; o.t=0; o.bottom=o.restBottom; o.y=o.bottom-o.h; }
    else if(o.kind==='linkplat'){ o.state='idle'; o.t=0; o.vy=0; o.y=o.y0; }
    else if(o.kind==='conveyor'){ o.dir=o.baseDir; o.t=0; o.cd=0; o.flash=0; o.flipWarn=false; o.flipPrev=undefined; o.dx=0; o.dy=0; }
    else if(o.kind==='repel'){ o.cd=0; o.pulse=0; }
    else if(o.kind==='sink'){ o.sink=0; o.y=o.y0; o.state='idle'; o.t=0; o.vy=0; o.dy=0; o.dx=0; }
    else if(o.kind==='shrink'){ o.w=o.w0; o.x=o.cx-o.w0/2; o.used=0; o.cd=0; o.state='idle'; o.t=0; o.vy=0; o.pulse=0; }
    else if(o.kind==='domino'){ o.state='idle'; o.t=0; o.vy=0; o.y=o.y0; }
    else if(o.kind==='mirage'){ o.touched=0; }
    else if(o.kind==='bubble' || o.kind==='cloud' || o.kind==='faux'){ o.state='idle'; o.t=0; o.vy=0; o.y=o.y0; }
    else if(o.kind==='gear'){ o.ang=o.phase; o.x=o.gx+Math.cos(o.phase)*o.R-o.w/2; o.y=o.gy+Math.sin(o.phase)*o.R-o.h; o.dx=0; o.dy=0; }
    else if(o.kind==='shelf'){ o.x=o.ax; o.dx=0; o.dy=0; }
    else if(o.kind==='glitch'){ o.solid=true; o.dx=0; o.dy=0; o.x=o.ax; o.y=o.ay; }
    else if(o.kind==='gswitch'){ o.cd=0; o.pulse=0; }
  }
  if(s.dominoGroups) for(const dk in s.dominoGroups){ const dg = s.dominoGroups[dk]; dg.started=false; dg.t=0; }
  for(const h of s.hazards){
    if(h.kind==='drop'){ if(h.dynamic){ h.state='done'; } else { h.state='idle'; h.t=0; h.vy=0; h.armed=true; h.y=h.y0; } }
    else if(h.kind==='rise' || h.kind==='land'){ h.state='idle'; h.t=0; h.dustT=0; }
    else if(h.kind==='flipspike'){ h.state='idle'; h.t=0; h.dustT=0; }
    else if(h.kind==='icicle'){ h.state='idle'; h.t=0; h.vy=0; h.y=h.y0; }
    else if(h.kind==='anchor'){ if(h.dynamic){ h.state='done'; } else { h.state='idle'; h.t=0; h.vy=0; h.armed=true; h.y=h.y0; } }
    else if(h.kind==='symspike'){ h.state='idle'; h.t=0; h.dustT=0; }
    else if(h.kind==='book'){ h.state='idle'; h.t=0; h.vy=0; h.armed=true; h.y=h.y0; h.bounces=0; }
    else if(h.kind==='bookmark'){ h.state='idle'; h.t=0; h.dustT=0; }
  }
  if(s.teslas) for(const ts of s.teslas){ ts.cd=0; ts.pulse=0; }
  if(s.riseLava) for(const rl of s.riseLava){ rl.on=false; rl.y=rl.baseY; rl.t=0; }
  if(s.winds) for(const w of s.winds){ w.dir=w.baseDir; w.flipWarn=false; }
  if(s.currents) for(const c of s.currents){ c.dir=c.baseDir; c.flipWarn=false; }
  if(s.sawTraps) for(const q of s.sawTraps) q.armed = true;
  // 깃발·코인: 시작 스냅샷으로 복원 (분신·날아가는 출구·도망치는 깃발까지 전부 원상복구)
  s.flags.length = 0;
  for(const src of s.flagsInit) s.flags.push(cloneFlag(src));
  for(let i=0;i<s.coins.length;i++){ const c = s.coins[i], ci = s.coinsInit[i]; c.used=ci.used; c.spin=ci.spin; c.x=ci.x; c.y=ci.y; }
  for(const fu of s.fakeUi){ fu.state='idle'; fu.t=0; fu.linked=false; fu.tapped=false; fu.tapT=0; }
  for(const pd of s.pads){ pd.cd = 0; pd.pulse = 0; }
  s.saws.length = 0; s.pending.length = 0;
  if(s.chaser){ s.chaser.x = Math.min(s.chaser.x, respawn.x - 780); s.chaser.started = false; s.chaser.spin = 0; s.chaser.y = -34; const gy = groundTopAt(s.chaser.x); if(gy!==null) s.chaser.y = gy - 34; }
  if(lag){ lag.active = false; lag.done = false; lag.t = 0; }
  fc.active = false; fc.phase=''; fc.t = 0; fc.scam = false;
  clearing = false;
}

function groundTopAt(x){
  const s = stData;
  for(const o of s.solids){
    if(o.kind!=='ground' && o.kind!=='plat' && o.kind!=='slide' && o.kind!=='shift' && o.kind!=='linkplat' && o.kind!=='ice' && o.kind!=='conveyor' && o.kind!=='sink' && o.kind!=='shrink' && o.kind!=='domino') continue;
    if(o.kind==='linkplat' && o.state==='fall') continue;
    if((o.kind==='shrink' || o.kind==='domino' || o.kind==='sink') && (o.state==='fall' || o.state==='gone')) continue;
    if(x >= o.x && x <= o.x+o.w) return o.y;
  }
  return null;
}
function solidActive(o){
  switch(o.kind){
    case 'crumble': return o.state==='idle' || o.state==='shake';
    case 'fragile': return o.state==='idle' || o.state==='shake';
    case 'vanish': return !!o.active;
    case 'slide': return o.state==='idle';
    case 'hudplat': return !!o.solid;
    case 'linkplat': return o.state==='idle' || o.state==='shake';
    case 'piston': return o.ext > 1;
    case 'seesaw': return false;     // 커스텀 높이면 1방향 발판으로 물리 처리
    case 'crusher': return false;    // 물리 충돌 대신 압착 판정으로만 처리
    case 'repel': return false;      // 반발 블록: 충돌체가 아니라 닿으면 튕겨내는 장치
    case 'mirage': return false;     // 신기루: 진짜처럼 보이지만 통과된다
    case 'shrink': return o.state==='idle' || o.state==='shake';
    case 'domino': return o.state==='idle' || o.state==='shake';
    case 'sink': return o.state==='idle';
    case 'bubble': return o.state==='idle' || o.state==='warn';
    case 'cloud': return o.state==='idle' || o.state==='warn';
    case 'faux': return o.state==='idle' || o.state==='warn';
    case 'beat': return beatActive(o, levelT);
    case 'glitch': return !!o.solid;
    case 'gswitch': return false;
    default: return true;
  }
}

/* ───────────────────────────── kill / respawn ───────────────────────────── */
function kill(cause){
  const p = player;
  if(!p || p.dead || clearing || S.state !== 'play') return;
  if(p.flipCd > 0.3) return; // tiny grace right after gravity flip
  // 스폰 보호: 부활·테슬라 워프·중력 반전 직후의 짧은 무적(invuln) 동안에는 함정에 닿아도 죽지 않는다 (낙사·이탈은 예외)
  if(p.invuln > 0 && cause !== 'fall' && cause !== 'void') return;
  p.dead = true; deadT = 0;
  deathsStage++;
  deathPop = 1;
  hitstop = 0.085;
  shake = Math.max(shake, 15);
  flashRed = 1;
  taunt = pickTaunt(cause); tauntT = 0;
  sfx('death');
  burstRing(p.x+p.w/2, p.y+p.h/2, '#ff5d5d', 44);
  burstRing(p.x+p.w/2, p.y+p.h/2, '#ffffff', 24);
  burstDebris(p.x+p.w/2, p.y+p.h/2);
  if(cause==='fakeBoom'){ sfx('fake'); }
  // reset trap states that triggered this life quickly (dynamics reset on respawn)
}

/* ───────────────────────────── input ───────────────────────────── */
const keys = new Set();
let touchMode = false;
const pointers = new Map(); // pointerId -> 'joy'|'jump' (디버그 주입용 'left'|'right' 허용)
let mouseJump = false;
let prevJumpDown = false;
const input = { left:false, right:false, jump:false };

// 터치 모드 왼쪽 절반: 손가락이 닿은 지점을 중심으로만 나타나는 가상 조이스틱.
// 평소엔 완전 투명(아무것도 안 그림). 누르고 드래그하는 동안에만 은은하게 그려진다.
// 데드존 4px · 반경 30px 밖으로 밀면 중심이 손가락을 따라오는 플로팅 팔로우 ·
// 반대 방향으로 6px만 되돌아와도 중심을 손가락에 맞춰 즉시 반전(30px 되돌아올 필요 없음)
const JOY = { RING: 46, KNOB: 19, TRAVEL: 30, DEAD: 4, REV: 6 };
const joy = { id:null, active:false, bx:0, by:0, dx:0, dy:0, px:0, dir:0, revAcc:0 };
function joyEnd(){ joy.id = null; joy.active = false; joy.dx = 0; joy.dy = 0; joy.px = 0; joy.dir = 0; joy.revAcc = 0; }
function joyDir(){ return joy.dir; }
function joyMoveTo(cx, cy){
  const mv = cx - joy.px;
  if(joy.dir !== 0 && mv * joy.dir < 0) joy.revAcc += Math.abs(mv);
  else if(Math.abs(mv) > 0.01) joy.revAcc = 0;
  joy.px = cx;
  if(joy.dir !== 0 && joy.revAcc >= JOY.REV){ joy.bx = cx; joy.by = cy; joy.revAcc = 0; }
  let dx = cx - joy.bx, dy = cy - joy.by;
  const len = Math.hypot(dx, dy);
  if(len > JOY.TRAVEL){
    const k = (len - JOY.TRAVEL) / len;
    joy.bx += dx * k; joy.by += dy * k;
    dx = cx - joy.bx; dy = cy - joy.by;
  }
  joy.dx = dx; joy.dy = dy;
  const d = dx < -JOY.DEAD ? -1 : (dx > JOY.DEAD ? 1 : 0);
  if(d !== joy.dir){ joy.dir = d; joy.revAcc = 0; }
}

let dbgInp = null;
function computeInput(){
  if(dbgInp){ input.left = !!dbgInp.left; input.right = !!dbgInp.right; input.jump = !!dbgInp.jump; return; }
  let l=false, r=false, j=false;
  if(keys.has('ArrowLeft') || keys.has('KeyA')) l = true;
  if(keys.has('ArrowRight') || keys.has('KeyD')) r = true;
  if(keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW')) j = true;
  for(const v of pointers.values()){ if(v==='left') l=true; else if(v==='right') r=true; else if(v==='jump') j=true; }
  if(joy.active){ const d = joyDir(); if(d < 0) l = true; else if(d > 0) r = true; }
  if(mouseJump) j = true;
  input.left = l; input.right = r; input.jump = j;
}
// 터치 존: 왼쪽 42% = 가상 조이스틱(닿은 지점 기준 좌우 드래그), 오른쪽 58%(화면의 42% 이상 지점) = 점프
function touchZone(x){ return x < W*0.42 ? 'joy' : 'jump'; }

function onKeyDown(e){
  const c = e.code;
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(c)) e.preventDefault();
  unlockAudio();
  if(!e.repeat){
    if(S.state==='title'){
      if(c==='Enter' || c==='Space'){ sfx('ui'); doAction('start'); return; }
    } else if(S.state==='select'){
      if(c==='Escape'){ doAction('back'); return; }
      if(c==='ArrowLeft'){ doAction('selPrev'); return; }
      if(c==='ArrowRight'){ doAction('selNext'); return; }
      if(c>='Digit1' && c<='Digit5'){ const si = selectPage*5 + (+c.slice(5)) - 1; if(si < STAGES.length) doAction('stage:'+si); return; }
    } else if(S.state==='clear' || S.state==='final'){
      if(c==='Enter' || c==='Space'){ doAction(S.mode==='final' ? 'toTitle' : 'next'); return; }
      if(c==='KeyR'){ doAction('replay'); return; }
    } else if(S.state==='play'){
      if(S.paused){
        if(c==='Escape' || c==='KeyP'){ doAction('resume'); return; }
        return;
      }
      if(c==='Escape' || c==='KeyP'){ S.paused = true; pressId='pause'; pressT=0.14; return; }
      if(c==='KeyR'){ forceRespawn(); return; }
      if((c==='Space' || c==='ArrowUp' || c==='KeyW') && player && !player.dead){ player.buffer = BUFFER; }
    }
  }
  keys.add(c);
}
function onKeyUp(e){
  keys.delete(e.code);
  if(e.code==='Space') mouseJump = false;
}

function onPointerDown(e){
  e.preventDefault();
  audioClock = (typeof performance !== 'undefined' ? performance.now() : audioClock);
  if(S.state!=='play' || S.paused){
    // menu buttons
    const x = e.clientX, y = e.clientY;
    unlockAudio();
    if(S.state === 'select'){
      // 월드맵: 탭은 pointerup에서 처리하고, 좌우 드래그는 페이지 스와이프로 판정한다
      selSwipe = { id: e.pointerId, x: x, y: y, dx: 0, dy: 0, moved: false };
      try{ cv.setPointerCapture(e.pointerId); }catch(_){}
      return;
    }
    for(let i=uiBtns.length-1;i>=0;i--){
      const b = uiBtns[i];
      if(x>=b.x && x<=b.x+b.w && y>=b.y && y<=b.y+b.h){
        pressId = b.id; pressT = 0.14; sfx('ui');
        doAction(b.id);
        return;
      }
    }
    if(S.state==='title' && e.pointerType==='touch'){ /* ignore */ }
    return;
  }
  unlockAudio();
  if(e.pointerType==='touch' || e.pointerType==='pen') touchMode = true;
  const x = e.clientX, y = e.clientY;
  // 10스테이지 가짜 클리어 메뉴: 버튼 자리가 계속 바뀌고, 탭하면 '뻥' 처리(점프 입력으로 새지 않게 소비)
  if(stData && stData.fakeUi){
    for(const fu of stData.fakeUi){
      if(fu.type === 'menu' && fu.state === 'active' && !fu.tapped && fakeMenuRects.length === 2){
        for(const r of fakeMenuRects){
          if(r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h){
            fu.tapped = true; fu.tapT = 0; sfx('fake', 0.85); addShake(4);
            return;
          }
        }
      }
    }
  }
  if(Math.hypot(x-hudBtn.snd.x, y-hudBtn.snd.y) <= hudBtn.snd.r + 12){ sfx('ui'); toggleMute(); return; }
  if(Math.hypot(x-hudBtn.pause.x, y-hudBtn.pause.y) <= hudBtn.pause.r + 12){ sfx('ui'); S.paused = true; return; }
  if(touchMode){
    const inJoyZone = touchZone(x) === 'joy';
    if(inJoyZone){
      // 왼쪽 42%: 조이스틱이 비어 있을 때만 터치 지점이 조이스틱 중심이 된다(손을 떼면 사라짐).
      // 이미 다른 손가락이 조이스틱을 잡고 있으면 그 안쪽의 새 터치는 무시
      if(!joy.active){
        joy.id = e.pointerId; joy.active = true; joy.bx = x; joy.by = y;
        joy.dx = 0; joy.dy = 0; joy.px = x; joy.dir = 0; joy.revAcc = 0;
        pointers.set(e.pointerId, 'joy');
      }
    } else {
      // 오른쪽 58%(화면의 42% 이상 지점): 조이스틱을 잡은 손가락이 반을 살짝 넘어가 있어도,
      // 조이스틱에 할당되지 않은 두 번째 손가락이면 무조건 점프 — 멀티터치 점프 관대화
      if(e.pointerId !== joy.id && !pointers.has(e.pointerId)){
        pointers.set(e.pointerId, 'jump');
        if(player && !player.dead) player.buffer = BUFFER;
      }
    }
    try{ cv.setPointerCapture(e.pointerId); }catch(_){}
  } else if(e.pointerType==='mouse' && e.button===0){
    mouseJump = true;
    if(player && !player.dead) player.buffer = BUFFER;
  }
}
function onPointerMove(e){
  if(selSwipe && e.pointerId === selSwipe.id){
    const dx = e.clientX - selSwipe.x, dy = e.clientY - selSwipe.y;
    selSwipe.dx = dx; selSwipe.dy = dy;
    if(Math.hypot(dx, dy) > 12) selSwipe.moved = true;
    return;
  }
  if(!touchMode) return;
  // 조이스틱을 잡은 바로 그 손가락(joy.id)의 이동만 조이스틱을 움직인다.
  // 점프 손가락의 이동·떼기는 조이스틱에 어떤 영향도 주지 않는다.
  if(e.pointerId !== joy.id || !joy.active) return;
  if(pointers.get(e.pointerId) !== 'joy') return;
  joyMoveTo(e.clientX, e.clientY);
}
function onPointerUp(e){
  if(selSwipe && e.pointerId === selSwipe.id){
    const sw = selSwipe; selSwipe = null;
    if(sw.moved){
      if(Math.abs(sw.dx) > 46 && Math.abs(sw.dx) > Math.abs(sw.dy)*1.15){
        sfx('ui'); doAction(sw.dx < 0 ? 'selNext' : 'selPrev');
      }
      return;
    }
    // 탭: 화면의 버튼 판정
    const x = sw.x, y = sw.y;
    for(let i=uiBtns.length-1;i>=0;i--){
      const b = uiBtns[i];
      if(x>=b.x && x<=b.x+b.w && y>=b.y && y<=b.y+b.h){
        pressId = b.id; pressT = 0.14; sfx('ui'); doAction(b.id); return;
      }
    }
    return;
  }
  if(joy.id === e.pointerId) joyEnd();
  pointers.delete(e.pointerId);
  if(e.pointerType === 'mouse') mouseJump = false;
}

/* ══════════════════════════════════════════════════════════════════
   UPDATE
   ══════════════════════════════════════════════════════════════════ */
function inRevZone(p){
  const s = stData; if(!s || !s.revZones || !p) return false;
  if(p.revActive != null) return !!p.revActive;
  const cx = p.x + p.w/2;
  for(const z of s.revZones){ if(cx >= z[0] && cx <= z[1]) return true; }
  return false;
}
/* 조작 반전 구간 판정 — 경계 진동 방지
   · 켜짐: 몸통 중심 cx가 존 안( z[0] <= cx <= z[1] )에 들어오는 순간
   · 꺼짐: 켜진 뒤 존 양끝에서 48px 이상 벗어날 때까지 유지(히스테리시스)
   · 전환(entered/exited) 직후 0.16s 동안은 이전 조작 방향(revFlip)을 유지해
     경계를 밀려나며 깔끔하게 지나가게 한다. 리스폰·스테이지 시작 시 리셋.
   · 존을 끝까지 통과해 오른쪽으로 빠져나갈 때는, 누르고 있던 입력을 계속 유지하는 한
     반전을 풀지 않는다(revHold). 손을 떼거나 입력 방향을 바꾸면 그때 정상 조작으로 복귀. */
function updateRevZone(p, dt, rawIx){
  const s = stData;
  if(!s || !s.revZones){ p.revActive = false; p.revIdx = -1; p.revFlip = false; p.revT = 0; p.revHold = 0; return; }
  const cx = p.x + p.w/2;
  let changed = false;
  if(p.revIdx < 0){
    for(let i=0;i<s.revZones.length;i++){
      const z = s.revZones[i];
      if(cx >= z[0] && cx <= z[1]){ p.revIdx = i; p.revActive = true; p.revHold = 0; changed = true; break; }
    }
  } else {
    const z = s.revZones[p.revIdx];
    if(cx < z[0] - REV_HYST || cx > z[1] + REV_HYST){
      const farSide = cx > z[1] + REV_HYST;
      p.revIdx = -1; p.revActive = false; changed = true;
      const outwardIx = p.revFlip ? -1 : 1;
      p.revHold = (farSide && p.revFlip && rawIx === outwardIx) ? rawIx : 0;
      // 왼쪽(진입 쪽)으로 밀려나올 때는 유예 없이 즉시 정상 조작으로 복귀한다.
      // 0.16s 더 미끄러지면 3스테이지처럼 경계 뒤에 낭떠러지가 가까운 곳에서 떨어져 죽는다.
      if(!farSide){ p.revFlip = false; p.revT = 0; changed = false; }
    }
  }
  if(changed) p.revT = REV_GRACE;
  if(p.revT > 0){
    p.revT -= dt;
    if(p.revT <= 0){ p.revT = 0; if(!p.revHold) p.revFlip = p.revActive; }
  } else if(p.revHold){
    if(rawIx !== p.revHold){ p.revHold = 0; p.revFlip = p.revActive; }
    else p.revFlip = true;   // 유지 중에는 반전 상태 그대로
  } else {
    p.revFlip = p.revActive;
  }
}

function spikeUpProg(h){ return easeOutCubic(Math.min(1, h.t/0.08)); }
// ── v13 신규 기믹 보조 계산 ──────────────────────────────────────────
function lowGravityAt(p){ const zs = stData && stData.lowGZones; if(!zs || !zs.length || !p) return false; const cx = p.x + p.w/2; for(const z of zs){ if(cx >= z[0] && cx <= z[1]) return true; } return false; }
function waveSurf(h){
  const T = h.upT + h.holdT + h.downT;
  const cyc = ((levelT + h.phase) % T + T) % T;
  if(cyc < h.upT) return lerp(h.baseY, h.peakY, easeInOutCubic(cyc / h.upT));
  if(cyc < h.upT + h.holdT) return h.peakY;
  return lerp(h.peakY, h.baseY, easeOutCubic((cyc - h.upT - h.holdT) / h.downT));
}
function pendPos(h){
  const ang = Math.sin((levelT + h.phase) * TAU / h.period) * h.amp;
  return { x: h.px + Math.sin(ang) * h.len, y: h.py + Math.cos(ang) * h.len, ang };
}
function laserMode(h){
  const T = h.onT + h.offT;
  const cyc = ((levelT + h.phase) % T + T) % T;
  if(cyc < h.offT - h.warnT) return 0;   // 꺼짐
  if(cyc < h.offT) return 1;             // 점등 경고
  return 2;                              // 켜짐(치명)
}
function seesawTopAt(o, x){
  const rel = o.fspan ? clamp(x - o.pivotX, 0, o.w) : clamp(x - o.pivotX, -o.half, o.half);
  return o.topY + rel * Math.tan(o.ang);
}
// 코인·가짜 UI에 연결된 함정 발동
function triggerLink(s, id){
  if(!id) return false;
  let hit = false;
  for(const o of s.solids){
    if(o.link !== id) continue;
    if(o.kind === 'linkplat' && o.state === 'idle'){ o.state='shake'; o.t=0; sfx('crumble', 0.85); burstDust(o.x+o.w/2, o.y, 8, 0); hit = true; }
    else if(o.kind === 'slide' && o.state === 'idle'){
      o.state = 'go'; o.t = 0; o.vy = 0; sfx('launch', 0.9); addShake(8);
      burstText(o.x + o.w/2, o.y - 20, '바닥이 도망간다!', '#ffe066', 18); burstDust(o.x + o.w/2, o.y, 10, 0); hit = true;
    }
  }
  for(const h of s.hazards){
    if(h.link !== id) continue;
    if(h.kind === 'flipspike' && h.state === 'idle'){
      // 바로 솟지 않고 RISE처럼 짧게 경고(바닥 틈새 열림 + 먼지) 뒤에 솟는다 — 보고 점프하면 넘을 수 있다
      h.state='warn'; h.t=0; h.dustT=0; sfx('trap', 0.9); addShake(4);
      burstDust(h.x+h.w/2, h.floor, 8, 0); burstRing(h.x+h.w/2, h.floor-6, '#ff8a5c', 30); hit = true;
    }
  }
  return hit;
}
// 경고(warn) 중인 가시 틈새에서 작은 먼지가 계속 피어오르게
function warnDustTick(h, dt){
  h.dustT = (h.dustT || 0) + dt;
  while(h.dustT >= 0.045){
    h.dustT -= 0.045;
    addPart({ x: h.x + h.w*(0.16 + Math.random()*0.68), y: h.floor - 1.5, vx:(Math.random()-.5)*38,
      vy: -56 - Math.random()*92, life: 0.26 + Math.random()*0.2, max: 0.46, size: 2.2 + Math.random()*2.6,
      col: themeDustCol(), kind:'dot', grav: -70, drag: 2.4 });
  }
}
// 분신 깃발: 다가가면 셋으로 쪼개진다 — 하나만 진짜, 나머지는 흔들리는 짝퉁
function splitFlagInto(s, f){
  const pos = f.split; if(!pos) return;
  f.split = null;
  const isGoal = (f.type === 'goal');
  const realIdx = f.realIdx == null ? 0 : f.realIdx;
  for(let i=0;i<pos.length;i++){
    let g;
    if(i === 0){
      g = f; g.x = pos[0][0]; g.yBase = pos[0][1];
    } else {
      g = { x: pos[i][0], yBase: pos[i][1], passed:false, state:'idle', t:0, hopT:0, hopFrom:null, hopTo:null, hopDur:0.26, ceil: f.ceil };
      s.flags.push(g);
    }
    if(isGoal){
      if(i === realIdx){ g.type = 'goal'; g.scam = false; }
      else { g.type = 'fakeGoal'; g.scam = (f.scam !== false); }
    } else {
      g.type = (i === realIdx) ? 'real' : 'decoy';
    }
    g.dcy = (i !== realIdx);
    g.state = 'idle'; g.t = 0; g.split = null; g.flyTo = null; g.moved = false;
    burstDust(g.x, g.yBase, 5, 0);
  }
  sfx('fake', 0.75); addShake(4);
  burstText(f.x, f.yBase - 120, isGoal ? '출구가 셋?!' : '셋 중에 하나만 진짜!', '#ffe066', 18);
}
function updateDynamics(dt){
  const s = stData, p = player, t = levelT;
  if(s.dominoGroups) for(const dk in s.dominoGroups){ const dg = s.dominoGroups[dk]; if(dg.started) dg.t += dt; }
  for(const o of s.solids){
    if(o.kind === 'move'){
      o.t += dt;
      const u = (o.t*o.speed + (o.phase||0)) % (2*o.L);
      const k = (u < o.L ? u : 2*o.L - u) / o.L;
      const nx = o.ax + (o.bx-o.ax)*k, ny = o.ay + (o.by-o.ay)*k;
      o.dx = nx - o.x; o.dy = ny - o.y; o.x = nx; o.y = ny;
    } else if(o.kind === 'vanish'){
      o.active = ((t + o.phase) % (o.on + o.off)) < o.on;
    } else if(o.kind === 'crumble' || o.kind === 'fragile'){
      if(o.state === 'shake'){
        o.t += dt;
        if(o.t >= o.delay){
          o.state = 'fall'; o.vy = 0; o.t = 0;
          burstDust(o.x + o.w/2, o.y + o.h*0.5, 8, 0); sfx('crumble', 0.9);
        }
      } else if(o.state === 'fall'){
        o.t += dt;
        o.vy += 2500 * (0.3 + 0.7 * Math.min(1, o.t/0.24)) * dt;   // ease-in: 툭 끊기지 않고 점점 가속
        o.y += o.vy*dt;
        if(Math.random() < dt*26) addPart({ x: o.x + Math.random()*o.w, y: o.y + o.h*0.4, vx: (Math.random()-.5)*50, vy: -20 - Math.random()*50, life: 0.28+Math.random()*0.2, max: 0.5, size: 2 + Math.random()*2.6, col: themeDustCol(), kind:'dot', grav: 300, drag: 2.0 });
        if(o.y > s.bottom + 160) o.state = 'gone';
      }
    } else if(o.kind === 'elevator'){
      if(o.armed){
        o.t += dt;
        const D = Math.max(1, Math.hypot(o.bx-o.ax, o.by-o.ay));
        const dur = Math.max(0.05, D / o.speed);
        const k = Math.min(1, o.t / dur);
        const e = easeInOutCubic(k);
        const nx = lerp(o.ax, o.bx, e), ny = lerp(o.ay, o.by, e);
        o.dx = nx - o.x; o.dy = ny - o.y; o.x = nx; o.y = ny;
        if(k >= 1){ o.armed = false; o.done = true; o.dx = 0; o.dy = 0; }
      }
    } else if(o.kind === 'slide'){
      if(o.state === 'go'){
        o.t += dt;
        if(o.t < 0.14){ const k = o.t/0.14; o.x += 1450 * (0.22 + 0.78*k*k) * dt; }   // ease-in 시작
        else { o.vy += 2800*dt; o.x += 560*dt; o.y += o.vy*dt; if(o.y > s.bottom + 200) o.state = 'gone'; }
        if(Math.random() < dt*42) addPart({ x: o.x + Math.random()*o.w, y: o.y + o.h*0.4 + Math.random()*6, vx: -90 - Math.random()*140, vy: -20 - Math.random()*60, life: 0.26+Math.random()*0.2, max: 0.46, size: 2 + Math.random()*2.6, col: themeDustCol(), kind:'dot', grav: 240, drag: 2.2 });
      }
    } else if(o.kind === 'hudplat'){
      if(o.state === 'shake'){
        o.t += dt;
        if(o.t >= 0.86 && !p.dead){
          o.state = 'tired'; o.t = 0; o.solid = false;
          p.vy = -920; p.vx = (p.x + p.w/2 < o.x + o.w/2 ? -1 : 1) * 240;
          p.grounded = false; p.ground = null; p.jumping = false; p.coyote = 0;
          sfx('launch'); addShake(10);
          burstText(o.x + o.w/2, o.y - 26, '으악, 무거워!', '#ffd166', 20);
          burstSparks(o.x + o.w/2, o.y, 14, '#ff8a5c');
          burstDust(o.x + o.w/2, o.y + 4, 10, 0);
        }
      } else if(o.state === 'tired'){
        o.t += dt;
        if(o.t >= 1.1){ o.state = 'idle'; o.t = 0; o.solid = true; o.angry = 0; }
      }
    } else if(o.kind === 'ghost'){
      if(o.hitT > 0) o.hitT -= dt;
    } else if(o.kind === 'seesaw'){
      o.t += dt;
      if(o.mode === 'flip'){
        if(o.state === 'idle'){
          const relC = (p.x + p.w/2) - o.pivotX;
          if(!p.dead && !clearing && p.grounded && p.ground === o && relC * o.liftDir > o.w * 0.55){
            o.state = 'warn'; o.t = 0; sfx('trap', 0.8);
            burstDust(p.x + p.w/2, seesawTopAt(o, p.x + p.w/2), 6, 0);
            burstText(o.pivotX + o.liftDir*o.half*0.6, o.topY - 52, '?', '#ffd166', 22);
          }
        } else if(o.state === 'warn'){
          if(o.t >= 0.11){
            o.state = 'flip'; o.t = 0; o.angVel = 0; sfx('launch', 0.9); addShake(7);
            burstText(o.pivotX + o.liftDir*o.half*0.7, o.topY - 70, '열려라 참깨!', '#ffd166', 18);
            burstRing(o.pivotX + o.liftDir*o.half*0.5, o.topY, '#ffe066', 34);
          }
        } else if(o.state === 'flip'){
          const target = -o.liftDir * o.maxAng;
          o.ang = lerp(o.ang, target, Math.min(1, dt*17));
          if(Math.abs(o.ang - target) < 0.02){ o.ang = target; o.state = 'hold'; o.t = 0; }
        } else if(o.state === 'hold'){
          if(o.t >= 0.95){ o.state = 'back'; o.t = 0; }
        } else if(o.state === 'back'){
          o.ang = lerp(o.ang, 0, Math.min(1, dt*9));
          if(Math.abs(o.ang) < 0.01){ o.ang = 0; o.state = 'idle'; o.t = 0; o._lastSy = null; }
        }
      } else {
        // tilt: 무게가 실린 쪽으로 묵직하게 기울고, 관성·댐핑으로 진동 없이 부드럽게 수렴
        let torque = 0;
        if(!p.dead && p.grounded && p.ground === o){
          const rel = clamp(((p.x + p.w/2) - o.pivotX) / o.half, -1, 1);
          torque = rel * 4.6;
        }
        o.angVel += (torque - o.ang * 9.5) * dt * 2.6;
        o.angVel *= Math.exp(-4.6 * dt);
        o.ang += o.angVel * dt;
        if(o.ang > o.maxAng){ o.ang = o.maxAng; if(o.angVel > 0) o.angVel = 0; }
        if(o.ang < -o.maxAng){ o.ang = -o.maxAng; if(o.angVel < 0) o.angVel = 0; }
      }
    } else if(o.kind === 'conveyor'){
      o.t += dt;
      if(o.cd > 0) o.cd -= dt;
      if(o.flash > 0) o.flash -= dt;
      if(o.flip === 'timer'){
        const half = o.period / 2;
        const cyc = (((levelT + (o.phase || 0)) % o.period) + o.period) % o.period;
        const first = cyc < half;
        const inHalf = first ? cyc : cyc - half;
        o.dir = first ? o.baseDir : -o.baseDir;
        o.flipWarn = (half - inHalf) < 0.42;
        if(o.flipPrev != null && o.flipPrev !== o.dir){
          sfx('trap', 0.45);
          burstText(o.x + o.w/2, o.y - 22, o.dir > 0 ? '▶▶' : '◀◀', '#3df5ff', 16);
        }
        o.flipPrev = o.dir;
      }
    } else if(o.kind === 'repel'){
      if(o.cd > 0) o.cd -= dt;
      if(o.pulse > 0) o.pulse -= dt*3.2;
    } else if(o.kind === 'sink'){
      o.t += dt;
      const prevY = o.y;
      if(o.state === 'idle'){
        const on = !p.dead && p.grounded && p.ground === o;
        if(on) o.sink = Math.min(o.maxSink, o.sink + o.speed*dt);
        else o.sink = Math.max(0, o.sink - o.recover*dt);
        o.y = o.y0 + o.sink;
        o.dy = o.y - prevY; o.dx = 0;
        if(on && Math.random() < dt*26) addPart({ x: o.x + Math.random()*o.w, y: o.y + o.h, vx: (Math.random()-.5)*30, vy: 60+Math.random()*70, life: 0.32+Math.random()*0.2, max: 0.52, size: 2+Math.random()*2.2, col: '#e8c27a', kind:'dot', grav: 240, drag: 1.2 });
        if(o.sink >= o.maxSink - 0.5){ o.state = 'fall'; o.t = 0; o.vy = 0; sfx('crumble', 0.8); burstDust(o.x + o.w/2, o.y, 10, 0); }
      } else if(o.state === 'fall'){
        o.t += dt; o.vy += 2400*dt; o.y += o.vy*dt; o.dy = 0;
        if(o.y > s.bottom + 160) o.state = 'gone';
      }
    } else if(o.kind === 'shrink'){
      if(o.cd > 0) o.cd -= dt;
      if(o.pulse > 0) o.pulse -= dt*3;
      if(o.state === 'idle'){
        if(!p.dead && p.grounded && p.ground === o){
          o.w = Math.max(12, o.w - o.shrinkRate*dt); o.x = o.cx - o.w/2;
          if(Math.random() < dt*16) addPart({ x: o.x + Math.random()*o.w, y: o.y + o.h, vx: (Math.random()-.5)*40, vy: 40+Math.random()*60, life: 0.24+Math.random()*0.2, max: 0.44, size: 2+Math.random()*2, col: '#c9b6ff', kind:'dot', grav: 180, drag: 1.4 });
          if(o.w <= 14){ o.state = 'shake'; o.t = 0; sfx('trap', 0.7); burstText(o.x + o.w/2, o.y - 20, '으앗, 부서진다!', '#ffd166', 15); }
        }
      } else if(o.state === 'shake'){
        o.t += dt; if(o.t >= 0.16){ o.state = 'fall'; o.t = 0; o.vy = 0; sfx('crumble', 0.85); burstDust(o.x + o.w/2, o.y, 8, 0); }
      } else if(o.state === 'fall'){
        o.t += dt; o.vy += 2500 * (0.3 + 0.7 * Math.min(1, o.t/0.24)) * dt; o.y += o.vy*dt;
        if(o.y > s.bottom + 160) o.state = 'gone';
      }
    } else if(o.kind === 'domino'){
      const g = s.dominoGroups ? s.dominoGroups[o.gid] : null;
      if(g && !g.started && !p.dead && !clearing && ((p.grounded && p.ground === o) || (p.x + p.w > o.x + 8 && p.x < o.x + o.w - 8 && p.y + p.h > o.y - 6 && p.y + p.h < o.y + 20))){
        g.started = true; g.t = 0; sfx('trap', 0.8); addShake(3);
        burstText(o.x + o.w/2, o.y - 28, '도미노 붕괴!', '#ffd166', 17);
      }
      if(g && g.started && o.state === 'idle' && g.t >= o.idx * g.gap){ o.state = 'shake'; o.t = 0; sfx('trap', 0.45 + Math.min(0.4, o.idx*0.05)); }
      if(o.state === 'shake'){
        o.t += dt; if(o.t >= 0.16){ o.state = 'fall'; o.t = 0; o.vy = 0; sfx('crumble', 0.85); burstDust(o.x + o.w/2, o.y + 4, 6, 0); }
      } else if(o.state === 'fall'){
        o.t += dt; o.vy += 2700*dt; o.y += o.vy*dt;
        if(Math.random() < dt*20) addPart({ x: o.x + Math.random()*o.w, y: o.y + o.h*0.5, vx:(Math.random()-.5)*40, vy: -10-Math.random()*40, life:0.3, max:0.5, size:2+Math.random()*2, col: themeDustCol(), kind:'dot', grav: 220, drag: 1.6 });
        if(o.y > s.bottom + 160) o.state = 'gone';
      }
    } else if(o.kind === 'mirage'){
      if(o.touched > 0) o.touched -= dt*2.2;
    } else if(o.kind === 'shift'){
      if(o.state === 'idle'){
        if(!p.dead && !clearing && !p.grounded && p.x + p.w > o.trigX0 && p.x < o.trigX1){
          o.state = 'move'; o.t = 0; sfx('trap', 0.85); addShake(4);
          burstDust(o.x + (o.bx < 0 ? 0 : o.w), o.y, 10, 0);
          burstText(o.x + o.w/2, o.y - 34, o.bx < 0 ? '어? 절벽이 온다!' : '절벽이 도망간다!', '#ffd166', 17);
        }
      } else if(o.state === 'move'){
        o.t += dt; const k = Math.min(1, o.t / o.dur); const e = easeOutCubic(k);
        const nx = o.x0 + o.bx * e, ny = o.y0 + o.by * e;
        o.dx = nx - o.x; o.dy = ny - o.y; o.x = nx; o.y = ny;
        if(Math.random() < dt*30) addPart({ x: o.x + Math.random()*o.w, y: o.y + o.h - 4, vx: (o.bx < 0 ? 1 : -1)*(40+Math.random()*80), vy: 20+Math.random()*50, life: 0.3+Math.random()*0.2, max: 0.5, size: 2+Math.random()*3, col: themeDustCol(), kind:'dot', grav: 80, drag: 1.8 });
        if(k >= 1){ o.state = 'hold'; o.t = 0; o.dx = 0; o.dy = 0; }
      } else if(o.state === 'hold'){
        o.t += dt; if(o.t >= o.holdT){ o.state = 'return'; o.t = 0; }
      } else if(o.state === 'return'){
        o.t += dt; const k = Math.min(1, o.t / 0.42); const e = easeInOutCubic(k);
        const nx = o.x0 + o.bx * (1 - e), ny = o.y0 + o.by * (1 - e);
        o.dx = nx - o.x; o.dy = ny - o.y; o.x = nx; o.y = ny;
        if(k >= 1){ o.state = 'idle'; o.dx = 0; o.dy = 0; }
      }
    } else if(o.kind === 'piston'){
      if(o.state === 'idle'){
        if(!p.dead && !clearing && p.x + p.w > o.trigX0 && p.x < o.trigX1 && Math.abs((p.y + p.h) - o.floorY) < 90){
          o.state = 'warn'; o.t = 0; sfx('trap', 0.7); burstDust(o.x + o.w/2, o.floorY, 6, 0);
        }
        o.ext = 0; o.dy = 0; o.y = o.floorY; o.h = 1;
      } else if(o.state === 'warn'){
        o.t += dt;
        if(o.t >= o.delay){ o.state = 'out'; o.t = 0; sfx('launch', 0.85); addShake(6); burstRing(o.x + o.w/2, o.floorY - 4, '#ffb066', 30); burstDust(o.x + o.w/2, o.floorY, 9, 0); }
      } else if(o.state === 'out'){
        o.t += dt; const k = Math.min(1, o.t / o.outDur); const e = easeOutCubic(k);
        const ne = o.hExt * e; o.dy = -(ne - o.ext); o.ext = ne; o.y = o.floorY - o.ext; o.h = Math.max(1, o.ext);
        if(k >= 1){ o.state = 'hold'; o.t = 0; o.dy = 0; }
      } else if(o.state === 'hold'){
        o.t += dt; o.dy = 0; if(o.t >= o.holdT){ o.state = 'in'; o.t = 0; }
      } else if(o.state === 'in'){
        o.t += dt; const k = Math.min(1, o.t / o.inDur); const e = easeInOutCubic(k);
        const ne = o.hExt * (1 - e); o.dy = -(ne - o.ext); o.ext = ne; o.y = o.floorY - o.ext; o.h = Math.max(1, o.ext);
        if(k >= 1){ o.state = 'idle'; o.t = 0; o.ext = 0; o.dy = 0; o.y = o.floorY; o.h = 1; }
      }
    } else if(o.kind === 'crusher'){
      if(o.state === 'idle'){
        o.bottom = o.restBottom; o.y = o.bottom - o.h;
        if(!p.dead && !clearing && p.x + p.w > o.trigX0 && p.x < o.trigX1 && p.y + p.h > o.floorY - 120){
          o.state = 'warn'; o.t = 0; sfx('trap', 0.8); addShake(3); burstDust(o.x + o.w/2, o.restBottom, 6, 0);
        }
      } else if(o.state === 'warn'){
        o.t += dt;
        if(o.t >= o.warn){ o.state = 'down'; o.t = 0; sfx('launch', 0.8); }
      } else if(o.state === 'down'){
        o.t += dt; o.bottom += o.speed * dt;
        if(Math.random() < dt*40) addPart({ x: o.x + Math.random()*o.w, y: o.bottom, vx: (Math.random()-.5)*60, vy: -40 - Math.random()*60, life: 0.25+Math.random()*0.2, max: 0.45, size: 2+Math.random()*2.6, col: themeDustCol(), kind:'dot', grav: 120, drag: 1.6 });
        if(o.bottom >= o.downBottom){ o.bottom = o.downBottom; o.state = 'hold'; o.t = 0; addShake(11); sfx('trap', 1.0); burstDust(o.x + o.w/2, o.floorY, 14, 0); burstRing(o.x + o.w/2, o.floorY - 4, '#ffb066', 46); burstSparks(o.x + o.w/2, o.floorY - 4, 12, '#ffb066'); }
        o.y = o.bottom - o.h;
      } else if(o.state === 'hold'){
        o.t += dt; if(o.t >= o.holdT){ o.state = 'up'; o.t = 0; }
      } else if(o.state === 'up'){
        o.t += dt; o.bottom -= (o.downBottom - o.restBottom) / o.upDur * dt;
        if(o.bottom <= o.restBottom){ o.bottom = o.restBottom; o.state = 'idle'; o.t = 0; }
        o.y = o.bottom - o.h;
      }
    } else if(o.kind === 'linkplat'){
      if(o.state === 'shake'){
        o.t += dt; if(o.t >= o.delay){ o.state = 'fall'; o.t = 0; o.vy = 0; sfx('crumble', 0.9); burstDust(o.x + o.w/2, o.y + o.h*0.5, 8, 0); }
      } else if(o.state === 'fall'){
        o.t += dt; o.vy += 2500 * (0.3 + 0.7 * Math.min(1, o.t/0.24)) * dt; o.y += o.vy * dt;
        if(Math.random() < dt*22) addPart({ x: o.x + Math.random()*o.w, y: o.y + o.h*0.5, vx: (Math.random()-.5)*50, vy: -20 - Math.random()*50, life: 0.28+Math.random()*0.2, max: 0.5, size: 2+Math.random()*2.6, col: themeDustCol(), kind:'dot', grav: 300, drag: 2.0 });
        if(o.y > s.bottom + 160) o.state = 'gone';
      }
    } else if(o.kind === 'bubble'){
      if(o.state === 'idle'){
        if(!p.dead && p.grounded && p.ground === o){ o.state = 'warn'; o.t = 0; sfx('trap', 0.55); burstText(o.x + o.w/2, o.y - 18, '버블!', '#9ff5e6', 15); }
      } else if(o.state === 'warn'){
        o.t += dt;
        if(o.t >= o.delay){
          o.state = 'gone'; o.t = 0; sfx('crumble', 0.7);
          burstRing(o.x + o.w/2, o.y + 4, '#9ff5e6', 26); burstDust(o.x + o.w/2, o.y, 7, 0);
          for(let i=0;i<6;i++) addPart({ x: o.x + Math.random()*o.w, y: o.y + 4, vx:(Math.random()-.5)*140, vy:-60-Math.random()*100, life:0.3+Math.random()*0.2, max:0.5, size:2+Math.random()*2.6, col:'#bff8ee', kind:'dot', grav:-70, drag:1.6 });
        }
      } else if(o.state === 'gone'){
        o.t += dt;
        if(o.t >= o.respawn){ o.state = 'idle'; o.t = 0; burstRing(o.x + o.w/2, o.y, '#9ff5e6', 18); }
      }
    } else if(o.kind === 'cloud'){
      if(o.state === 'idle'){
        if(!p.dead && p.grounded && p.ground === o){ o.state = 'warn'; o.t = 0; sfx('trap', 0.5); burstDust(o.x + o.w/2, o.y, 5, 0); }
      } else if(o.state === 'warn'){
        o.t += dt;
        if(o.t >= o.delay){
          o.state = 'gone'; o.t = 0; sfx('crumble', 0.65);
          burstDust(o.x + o.w/2, o.y, 9, 0);
          for(let i=0;i<5;i++) addPart({ x: o.x + Math.random()*o.w, y: o.y + 6, vx:(Math.random()-.5)*90, vy:20+Math.random()*60, life:0.4+Math.random()*0.2, max:0.6, size:3+Math.random()*3, col:'#ffffff', kind:'dot', grav:-130, drag:1.8 });
        }
      } else if(o.state === 'gone'){
        o.t += dt;
        if(o.t >= o.respawn){ o.state = 'idle'; o.t = 0; burstRing(o.x + o.w/2, o.y, '#ffffff', 20); }
      }
    } else if(o.kind === 'faux'){
      if(o.state === 'idle'){
        const onIt = !p.dead && !clearing && ((p.grounded && p.ground === o) || (p.x + p.w > o.x + 2 && p.x < o.x + o.w - 2 && p.y + p.h >= o.y - 1 && p.y + p.h <= o.y + 16));
        if(onIt){ o.state = 'warn'; o.t = 0; sfx('fake', 0.5); burstText(o.x + o.w/2, o.y - 18, '환영이었다!', '#cfeaff', 15); burstDust(o.x + o.w/2, o.y, 6, 0); }
      } else if(o.state === 'warn'){
        o.t += dt;
        if(o.t >= o.delay){ o.state = 'gone'; o.t = 0; sfx('crumble', 0.75); burstSparks(o.x + o.w/2, o.y, 9, '#cfeaff'); burstRing(o.x + o.w/2, o.y, '#cfeaff', 22); }
      } else if(o.state === 'gone'){
        o.t += dt;
        if(o.t >= o.respawn){ o.state = 'idle'; o.t = 0; burstRing(o.x + o.w/2, o.y, '#cfeaff', 16); }
      }
    } else if(o.kind === 'gear'){
      o.ang = o.phase + levelT * o.angSpeed;
      const nx = o.gx + Math.cos(o.ang) * o.R - o.w/2;
      const ny = o.gy + Math.sin(o.ang) * o.R - o.h;
      o.dx = nx - o.x; o.dy = ny - o.y; o.x = nx; o.y = ny;
    } else if(o.kind === 'shelf'){
      const L = Math.max(1, Math.abs(o.bx - o.ax));
      const k = 0.5 - 0.5 * Math.cos(((levelT + (o.phase||0)) * Math.PI * (o.speed||70)) / L);
      const nx = o.ax + (o.bx - o.ax) * k;
      o.dx = nx - o.x; o.dy = 0; o.x = nx;
    } else if(o.kind === 'glitch'){
      const per = 2 * o.dur;
      const cyc = (((levelT + (o.phase||0)) % per) + per) % per;
      const atB = cyc >= o.dur;
      const local = atB ? cyc - o.dur : cyc;
      const fr = local / o.dur;
      const warnFrac = (o.warnT || 0.32) / o.dur;
      const tx = atB ? o.bx : o.ax, ty = atB ? o.by : o.ay;
      o.dx = tx - o.x; o.dy = ty - o.y; o.x = tx; o.y = ty;
      o.solid = fr < 1 - warnFrac;
      o.blink = !o.solid || fr > 1 - warnFrac * 0.55;
    } else if(o.kind === 'gswitch'){
      if(o.cd > 0) o.cd -= dt;
      if(o.pulse > 0) o.pulse -= dt * 2.6;
    }
  }
  for(const pd of s.pads){ if(pd.cd > 0) pd.cd -= dt; if(pd.pulse > 0) pd.pulse -= dt*2.4; }
  // 가짜 UI 훼이크 타이머
  for(const fu of s.fakeUi){
    if(fu.state === 'idle'){
      if(!p.dead && !clearing && p.x + p.w/2 >= fu.x0 && p.x + p.w/2 <= fu.x1){
        fu.state = 'active'; fu.t = 0; fu.linked = false; fu.tapped = false; fu.tapT = 0; sfx('fake', 0.85); addShake(fu.type === 'death' ? 8 : 3);
      }
    } else if(fu.state === 'active'){
      fu.t += dt;
      if(fu.type === 'menu'){
        // 클리어 직전 '다시하기/메뉴' 버튼 위치 바꿔치기 훼이크: 탭하거나 2.3초 지나면 '뻥'
        if(fu.tapped){ fu.tapT += dt; if(fu.tapT >= 0.55){ fu.state = 'done'; burstText(p.x + p.w/2, p.y - 30, '뻥ㅋㅋㅋ 진짜 출구는 앞이야!', '#ffe066', 18); sfx('fake', 0.8); } }
        else if(fu.t >= fu.dur){ fu.state = 'done'; burstText(p.x + p.w/2, p.y - 30, '뻥ㅋㅋㅋ 진짜 출구는 앞이야!', '#ffe066', 18); sfx('fake', 0.8); }
        continue;
      }
      if(!fu.linked && fu.t >= fu.linkDelay){ fu.linked = true; triggerLink(s, fu.link); }
      if(fu.t >= fu.dur){ fu.state = 'done'; }
    }
  }

  for(const h of s.hazards){
    if(h.kind === 'drop' || h.kind === 'anchor'){
      // 발동 전까지는 완전히 숨겨진다. 트리거 순간 짧게 바닥 먼지 → 화면 위에서 낙하.
      if(h.state === 'idle'){
        if(h.armed && !p.dead && p.x + p.w > h.triggerX0 && p.x < h.triggerX1 && Math.abs((p.y+p.h) - h.floor) < 430){
          h.state = 'warn'; h.t = 0; h.armed = false; h.warn = 0.14;
          sfx('trap', 0.7);
          burstDust(h.x + h.w/2, h.floor, 7, 0);
        }
      } else if(h.state === 'warn'){
        h.t += dt;
        if(h.t >= h.warn){
          h.state = 'fall'; h.t = 0; h.vy = 0;
          h.y = camY - visH*0.5 - h.h - 10;     // 화면 위에서 등장
        }
      } else if(h.state === 'fall'){
        h.t += dt;
        h.vy += (2400 + 1800 * Math.min(1, h.t/0.18)) * dt;
        h.y += Math.max(h.speed, h.vy) * dt;
        if(Math.random() < dt*44) addPart({ x: h.x + Math.random()*h.w, y: h.y + (Math.random()-.5)*h.h, vx: (Math.random()-.5)*36, vy: -240 - Math.random()*200, life: 0.16+Math.random()*0.16, max: 0.32, size: 1.6+Math.random()*2.2, col: themeDustCol(), kind:'line', grav: 0, drag: 0.6 });
        if(h.y + h.h >= h.floor){
          h.y = h.floor - h.h; h.state = 'land'; h.t = 0;
          addShake(7); sfx('trap', 1.0);
          burstDust(h.x + h.w/2, h.floor, 12, 0);
          burstSparks(h.x + h.w/2, h.floor - 6, 10, '#ffb066');
          burstRing(h.x + h.w/2, h.floor - 4, '#ffb066', 34);
        }
      } else if(h.state === 'land'){
        h.t += dt;
        if(h.t >= (h.dynamic ? 0.75 : 0.9)){ h.state = 'retract'; h.t = 0; h.retY = h.y; }
      } else if(h.state === 'retract'){
        h.t += dt;
        const k = Math.min(1, h.t/0.34);
        h.y = lerp(h.retY == null ? h.y0 : h.retY, h.y0, easeInCubic(k));
        if(k >= 1){ h.y = h.y0; h.state = 'done'; h.retY = null; }
      }
    } else if(h.kind === 'rise'){
      if(h.state === 'idle'){
        if(!p.dead && p.x + p.w > h.triggerX0 && p.x < h.triggerX1 && Math.abs((p.y+p.h) - h.floor) < 130){
          h.state = 'warn'; h.t = 0; h.dustT = 0; sfx('trap', 0.7);
          burstDust(h.x + h.w/2, h.floor, 6, 0);
        }
      } else if(h.state === 'warn'){
        h.t += dt; warnDustTick(h, dt);
        if(h.t >= h.delay){
          h.state = 'up'; h.t = 0; h.dustT = 0; sfx('trap');
          burstRing(h.x + h.w/2, h.floor - 4, '#ffb066', 26);
          burstDust(h.x + h.w/2, h.floor, 6, 0);
          addShake(3);
        }
      } else if(h.state === 'up'){
        h.t += dt; if(h.t >= h.upTime){ h.state = 'down'; h.t = 0; }
      } else if(h.state === 'down'){
        h.t += dt; if(h.t >= 0.16){ h.state = 'cool'; h.t = 0; }
      } else if(h.state === 'cool'){
        h.t += dt; if(h.t >= 0.45){ h.state = 'idle'; h.t = 0; }
      }
    } else if(h.kind === 'land'){
      if(h.state === 'idle'){
        if(!p.dead && p.grounded && Math.abs((p.y+p.h) - h.floor) < 7 && p.x + p.w > h.x && p.x < h.x + h.w){
          h.state = 'warn'; h.t = 0; sfx('trap', 0.65);
          burstDust(h.x + h.w/2, h.floor, 5, 0);
        }
      } else if(h.state === 'warn'){
        h.t += dt; if(h.t >= h.delay){
          h.state = 'up'; h.t = 0; sfx('trap');
          burstRing(h.x + h.w/2, h.floor - 4, '#ffb066', 28);
          burstDust(h.x + h.w/2, h.floor, 6, 0);
          addShake(4);
        }
      } else if(h.state === 'up'){
        h.t += dt; if(h.t >= 0.5){ h.state = 'down'; h.t = 0; }
      } else if(h.state === 'down'){
        h.t += dt; if(h.t >= 0.14){ h.state = 'cool'; h.t = 0; }
      } else if(h.state === 'cool'){
        h.t += dt; if(h.t >= 0.3){ h.state = 'idle'; h.t = 0; }
      }
    }
  }

  for(const h of s.hazards){
    if(h.kind === 'flipspike'){
      if(h.state === 'warn'){
        h.t += dt; warnDustTick(h, dt);
        if(h.t >= (h.delay == null ? 0.24 : h.delay)){
          h.state = 'up'; h.t = 0; h.dustT = 0; sfx('trap'); addShake(4);
          burstRing(h.x + h.w/2, h.floor - 4, '#ffb066', 26);
          burstDust(h.x + h.w/2, h.floor, 6, 0);
        }
      }
      else if(h.state === 'up'){ h.t += dt; if(h.t >= 0.085){ h.state = 'hold'; h.t = 0; } }
      else if(h.state === 'hold'){ h.t += dt; if(h.t >= h.holdT){ h.state = 'down'; h.t = 0; } }
      else if(h.state === 'down'){ h.t += dt; if(h.t >= 0.2){ h.state = 'done'; h.t = 0; } }
    }
    if(h.kind === 'icicle'){
      if(h.state === 'idle'){
        if(!p.dead && !clearing && p.x + p.w > h.triggerX0 && p.x < h.triggerX1 && Math.abs((p.y+p.h) - h.floor) < 420){
          h.state = 'warn'; h.t = 0; sfx('trap', 0.75);
          burstDust(h.x + h.w/2, h.floor, 5, 0);
        }
      } else if(h.state === 'warn'){
        h.t += dt;
        if(h.t >= h.delay){ h.state = 'fall'; h.t = 0; h.vy = 0; h.y = h.y0; sfx('saw', 0.6); }
      } else if(h.state === 'fall'){
        h.t += dt; h.vy += 2600*dt; h.y += Math.max(h.speed, h.vy)*dt;
        if(h.y + h.h >= h.floor){
          h.y = h.floor - h.h; h.state = 'land'; h.t = 0; addShake(6); sfx('trap', 0.9);
          burstDust(h.x + h.w/2, h.floor, 9, 0); burstSparks(h.x + h.w/2, h.floor - 4, 8, '#bff3ff'); burstRing(h.x + h.w/2, h.floor - 4, '#7de8ff', 30);
        }
      } else if(h.state === 'land'){ h.t += dt; if(h.t >= 0.5){ h.state = 'cool'; h.t = 0; } }
      else if(h.state === 'cool'){ h.t += dt; if(h.t >= 1.0){ h.state = 'idle'; h.t = 0; h.y = h.y0; h.vy = 0; } }
    }
    if(h.kind === 'wave'){
      const WT = h.upT + h.holdT + h.downT;
      const cyc = (((levelT + h.phase) % WT) + WT) % WT;
      const rising = cyc < h.upT;
      const about = cyc > (WT - 0.42);
      if((rising || about) && Math.random() < dt*18){
        addPart({ x: h.x + 10 + Math.random()*(h.w - 20), y: waveSurf(h) - 2, vx: (Math.random()-.5)*40, vy: -70 - Math.random()*110, life: 0.3+Math.random()*0.25, max: 0.55, size: 2.2+Math.random()*2.4, col: Math.random()<0.5 ? '#ffb347' : '#ff5a1f', kind:'dot', grav: -140, drag: 1.0 });
      }
    }
  }

  // ── v14 신규 함정 상태 머신 ──
  for(const h of s.hazards){
    if(h.kind === 'symspike'){
      if(h.state === 'idle'){
        if(!p.dead && !clearing && p.x + p.w > h.triggerX0 && p.x < h.triggerX1 && Math.abs((p.y + p.h) - h.floor) < 190){
          h.state = 'warn'; h.t = 0; h.dustT = 0; sfx('trap', 0.7);
          if(h.dir === 'up') burstDust(h.x + h.w/2, h.floor, 6, 0);
          else burstDust(h.x + h.w/2, h.ceil, 5, 0);
        }
      } else if(h.state === 'warn'){
        h.t += dt; h.dustT = (h.dustT || 0) + dt;
        if(h.dustT >= 0.05){
          h.dustT = 0;
          const dy = h.dir === 'up' ? h.floor - 2 : h.ceil + 2;
          addPart({ x: h.x + h.w*(0.2 + Math.random()*0.6), y: dy, vx:(Math.random()-.5)*36, vy: h.dir === 'up' ? -60 - Math.random()*80 : 60 + Math.random()*80, life: 0.24 + Math.random()*0.18, max: 0.44, size: 2.2 + Math.random()*2.4, col: themeDustCol(), kind:'dot', grav: h.dir === 'up' ? -70 : 70, drag: 2.4 });
        }
        if(h.t >= h.delay){
          h.state = 'up'; h.t = 0; h.dustT = 0; sfx('trap'); addShake(4);
          burstRing(h.x + h.w/2, h.dir === 'up' ? h.floor - 4 : h.ceil + 4, '#ffb066', 26);
        }
      } else if(h.state === 'up'){
        h.t += dt; if(h.t >= h.upTime){ h.state = 'down'; h.t = 0; }
      } else if(h.state === 'down'){
        h.t += dt; if(h.t >= 0.2){ h.state = 'cool'; h.t = 0; }
      } else if(h.state === 'cool'){
        h.t += dt; if(h.t >= 0.5){ h.state = 'idle'; h.t = 0; }
      }
    } else if(h.kind === 'book'){
      if(h.state === 'idle'){
        if(h.armed && !p.dead && p.x + p.w > h.triggerX0 && p.x < h.triggerX1 && Math.abs((p.y + p.h) - h.floor) < 430){
          h.state = 'warn'; h.t = 0; h.armed = false; sfx('trap', 0.7); burstDust(h.x + h.w/2, h.floor, 6, 0);
        }
      } else if(h.state === 'warn'){
        h.t += dt;
        if(h.t >= h.warn){ h.state = 'fall'; h.t = 0; h.vy = 0; h.y = camY - visH*0.5 - h.h - 10; }
      } else if(h.state === 'fall'){
        h.t += dt; h.vy += 2200*dt; h.y += Math.max(h.speed, h.vy) * dt;
        if(h.y + h.h >= h.floor){
          h.y = h.floor - h.h;
          if(h.bounces < 1){
            h.bounces++; h.vy = -440; h.state = 'bounce'; h.t = 0; sfx('trap', 0.7); addShake(5); burstDust(h.x + h.w/2, h.floor, 9, 0);
          } else {
            h.state = 'land'; h.t = 0; sfx('trap', 0.9); addShake(7); burstDust(h.x + h.w/2, h.floor, 10, 0);
          }
        }
      } else if(h.state === 'bounce'){
        h.t += dt; h.vy += 2200*dt; h.y += h.vy * dt;
        if(h.y + h.h >= h.floor && h.vy > 0){
          h.y = h.floor - h.h; h.state = 'land'; h.t = 0; sfx('trap', 0.9); addShake(6); burstDust(h.x + h.w/2, h.floor, 8, 0);
        }
      } else if(h.state === 'land'){
        h.t += dt; if(h.t >= 0.9){ h.state = 'retract'; h.t = 0; h.retY = h.y; }
      } else if(h.state === 'retract'){
        h.t += dt; const k = Math.min(1, h.t/0.3); h.y = lerp(h.retY == null ? h.y0 : h.retY, h.y0, easeInCubic(k));
        if(k >= 1){ h.y = h.y0; h.state = 'done'; h.retY = null; }
      }
    } else if(h.kind === 'bookmark'){
      if(h.state === 'idle'){
        if(!p.dead && !clearing && p.x + p.w > h.triggerX0 && p.x < h.triggerX1 && Math.abs((p.y + p.h) - h.floor) < 150){
          h.state = 'warn'; h.t = 0; h.dustT = 0; sfx('trap', 0.65);
        }
      } else if(h.state === 'warn'){
        h.t += dt;
        if(h.t >= h.delay){ h.state = 'up'; h.t = 0; sfx('trap'); addShake(3); burstRing(h.bookX, h.y + h.h/2, '#ffd28a', 22); }
      } else if(h.state === 'up'){
        h.t += dt; if(h.t >= 0.085){ h.state = 'hold'; h.t = 0; }
      } else if(h.state === 'hold'){
        h.t += dt; if(h.t >= h.upTime){ h.state = 'down'; h.t = 0; }
      } else if(h.state === 'down'){
        h.t += dt; if(h.t >= 0.18){ h.state = 'cool'; h.t = 0; }
      } else if(h.state === 'cool'){
        h.t += dt; if(h.t >= 0.5){ h.state = 'idle'; h.t = 0; }
      }
    } else if(h.kind === 'geyser'){
      const gs = geyserState(h);
      if(gs.st === 2 && Math.random() < dt * 46){
        addPart({ x: h.x + h.w/2 + (Math.random()-.5)*h.w*0.7, y: h.floor - h.upH*(0.35 + Math.random()*0.6), vx:(Math.random()-.5)*90, vy:-180 - Math.random()*220, life:0.3+Math.random()*0.25, max:0.55, size:2.4+Math.random()*2.8, col: Math.random() < 0.5 ? '#ffb347' : '#ff5a1f', kind:'dot', grav: 420, drag: 0.8 });
      }
    } else if(h.kind === 'rock'){
      const rs = rockState(h);
      if(rs.st === 2 && Math.random() < dt * 30){
        addPart({ x: h.cx + (Math.random()-.5)*h.w*0.8, y: h.y + Math.random()*h.h, vx:(Math.random()-.5)*40, vy:-140 - Math.random()*160, life:0.2+Math.random()*0.16, max:0.36, size:1.8+Math.random()*2.2, col:'#ffcf8a', kind:'line', grav: 60, drag: 0.6 });
      }
    } else if(h.kind === 'shock'){
      const sm = shockMode(h);
      if(sm === 2 && Math.random() < dt * 42){
        addPart({ x: h.x + 8 + Math.random()*(h.w - 16), y: h.floor - 4 - Math.random()*10, vx:(Math.random()-.5)*180, vy:-90 - Math.random()*190, life:0.16+Math.random()*0.16, max:0.32, size:1.8+Math.random()*2, col:'#fff36b', kind:'line', grav: 260, drag: 1.2 });
      }
    }
  }

  // fake flags (boom fuse / flee hops)
  for(const f of s.flags){
    if(f.type === 'fakeBoom' && f.state === 'fuse'){
      f.t += dt;
      if(Math.random() < dt*90) addPart({ x: f.x + 8 + (Math.random()-.5)*12, y: f.yBase - 64 + (Math.random()-.5)*12, vx: (Math.random()-.5)*220, vy: -120 - Math.random()*180, life: 0.18+Math.random()*0.18, max: 0.36, size: 2 + Math.random()*2, col: Math.random()<0.5 ? '#ffe066' : '#ff8a5c', kind:'dot', grav: 320, drag: 1.5 });
      if(f.t >= 0.22){
        f.state = 'gone';
        sfx('fake'); addShake(12);
        burstSparks(f.x+8, f.yBase-60, 26, '#ff5d5d');
        burstRing(f.x+8, f.yBase-60, '#ff8a5c', 62);
        burstRing(f.x+8, f.yBase-60, '#ffffff', 34);
        burstDebris(f.x+8, f.yBase-50);
        if(!p.dead && Math.hypot(p.x+p.w/2 - (f.x+8), p.y+p.h/2 - (f.yBase-46)) < 104) kill('fakeBoom');
      }
    } else if(f.type === 'decoy' && f.state === 'fuse'){
      f.t += dt;
      if(Math.random() < dt*90) addPart({ x: f.x + 8 + (Math.random()-.5)*12, y: f.yBase - 64 + (Math.random()-.5)*12, vx: (Math.random()-.5)*200, vy: -110 - Math.random()*160, life: 0.18+Math.random()*0.18, max: 0.36, size: 2 + Math.random()*2, col: Math.random()<0.5 ? '#ffe066' : '#ff8a5c', kind:'dot', grav: 320, drag: 1.5 });
      if(f.t >= 0.20){
        f.state = 'gone'; sfx('fake'); addShake(8);
        burstSparks(f.x+8, f.yBase-60, 18, '#ff5d5d'); burstRing(f.x+8, f.yBase-60, '#ff8a5c', 46); burstRing(f.x+8, f.yBase-60, '#ffffff', 24);
        if(!p.dead && Math.hypot(p.x+p.w/2 - (f.x+8), p.y+p.h/2 - (f.yBase-46)) < 84) kill('fakeBoom');
      }
    } else if(f.type === 'fakeCamp' && f.state === 'fuse'){
      f.t += dt;
      if(Math.random() < dt*80) addPart({ x: f.x + (Math.random()-.5)*16, y: f.yBase - 18 - Math.random()*18, vx: (Math.random()-.5)*180, vy: -120 - Math.random()*180, life: 0.18+Math.random()*0.2, max: 0.38, size: 2+Math.random()*2.2, col: Math.random()<0.5 ? '#ffe066' : '#ff7a3d', kind:'dot', grav: 260, drag: 1.4 });
      if(f.t >= 0.26){
        f.state = 'gone'; sfx('fake'); addShake(11);
        burstSparks(f.x, f.yBase - 22, 24, '#ff5d5d'); burstRing(f.x, f.yBase - 22, '#ff8a5c', 58); burstRing(f.x, f.yBase - 22, '#ffffff', 30); burstDebris(f.x, f.yBase - 20);
        if(!p.dead && Math.hypot(p.x+p.w/2 - f.x, p.y+p.h/2 - (f.yBase - 20)) < 92) kill('fakeBoom');
      }
    } else if(f.type === 'warpSave'){
      // 워프 깃발: 다가가면 한 칸 옆 슬롯으로 순간이동. 워프 직후 1.75초는 안전(그 사이에 닿으면 세이브)
      if(f.cd > 0) f.cd -= dt;
      if(f.warpFx > 0) f.warpFx -= dt;
      if(!f.passed && f.state === 'idle' && f.cd <= 0 && !p.dead && !clearing && f.pos && f.pos.length > 1){
        const cx = p.x + p.w/2, cy = p.y + p.h/2;
        if(Math.hypot(cx - f.x, cy - (f.yBase - 40)) < 150){
          const ni = ((f.curIdx == null ? 0 : f.curIdx) + 1) % f.pos.length;
          f.curIdx = ni; f.x = f.pos[ni][0]; f.yBase = f.pos[ni][1];
          f.cd = 1.75; f.warpFx = 0.4;
          sfx('gravity', 0.8); addShake(3);
          burstRing(f.x, f.yBase - 50, '#c77dff', 48); burstRing(f.x, f.yBase - 50, '#3df5ff', 26);
          burstDust(f.x, f.yBase, 6, 0);
          burstText(f.x, f.yBase - 120, '워프!', '#d8b4ff', 18);
        }
      }
    } else if(f.state === 'fly'){
      f.t += dt;
      const k = Math.min(1, f.t / 0.9); const e = easeInOutCubic(k);
      f.x = lerp(f.flyFrom[0], f.flyTo[0], e);
      f.yBase = lerp(f.flyFrom[1], f.flyTo[1], e) - Math.sin(k*Math.PI) * 130;
      f.flyK = k;
      if(Math.random() < dt*40) addPart({ x: f.x + 14, y: f.yBase - 60, vx: -30 + Math.random()*60, vy: -10 + Math.random()*40, life: 0.3+Math.random()*0.2, max: 0.5, size: 2+Math.random()*2.4, col: '#ffe066', kind:'dot', grav: 0, drag: 1.2 });
      if(k >= 1){
        f.x = f.flyTo[0]; f.yBase = f.flyTo[1]; f.state = 'idle'; f.moved = true; f.flyK = 0;
        burstRing(f.x, f.yBase - 50, '#ffe066', 46); burstRing(f.x, f.yBase - 50, '#ffffff', 24); burstDust(f.x, f.yBase, 8, 0); sfx('checkpoint', 0.9);
        burstText(f.x, f.yBase - 128, '여기가 진짜 출구!', '#ffe066', 18);
      }
    } else if(f.type === 'flee'){
      if(f.hopTo){
        f.hopT += dt / f.hopDur;
        const k = Math.min(1, f.hopT);
        const eh = easeOutCubic(k);
        f.x = lerp(f.hopFrom[0], f.hopTo[0], eh);
        const arc = Math.sin(k*Math.PI) * Math.min(90, Math.abs(f.hopTo[0]-f.hopFrom[0])*0.35 + Math.abs(f.hopTo[1]-f.hopFrom[1])*0.09);
        f.yBase = lerp(f.hopFrom[1], f.hopTo[1], eh) - arc;
        if(k >= 1){ f.x = f.hopTo[0]; f.yBase = f.hopTo[1]; f.hopTo = null; f.hopT = 0; burstDust(f.x, f.yBase, 6, 0); burstRing(f.x, f.yBase - 20, '#ffe066', 22); }
      } else if(!p.dead && f.next < f.pos.length){
        const cx = p.x + p.w/2, cy = p.y + p.h/2;
        // 2D 거리로 판정: 아래 바닥을 걸을 때 위쪽 발판의 깃발이 미리 도망가지 않는다
        const near = Math.hypot(cx - f.x, cy - f.yBase) < 330;
        // 깃발을 지나쳐 앞서 나갔는데 높이 차이가 크지 않으면 그때도 다음 위치로 도망친다
        const overtaken = (cx > f.x + 140) && (Math.abs(cy - f.yBase) < 260);
        if(near || overtaken){
          f.hopFrom = [f.x, f.yBase]; f.hopTo = f.pos[f.next]; f.next++; f.hopT = 0;
          f.hopDur = (Math.abs(f.hopTo[1]-f.hopFrom[1]) > 100) ? 0.62 : 0.24;
          sfx('launch', 0.8);
          burstDust(f.x, f.yBase, 6, 0);
          burstText(f.x, f.yBase-120, f.next>=f.pos.length ? '잡을 수 있으면 잡아봐' : '줄행랑!', '#ffe066', 17);
        }
      }
    }
  }

  // ── v14 구역·바람·상승기류·테슬라·차오르는 마그마 ──
  if(s.winds) for(const w of s.winds){
    if(w.period > 0){
      const half = w.period / 2;
      const cyc = (((levelT + (w.phase||0)) % w.period) + w.period) % w.period;
      const first = cyc < half;
      const inHalf = first ? cyc : cyc - half;
      const nd = first ? w.baseDir : -w.baseDir;
      if(nd !== w.dir){ w.dir = nd; sfx('ui', 0.25); }
      w.flipWarn = (half - inHalf) < 0.45;
    }
  }
  if(s.currents) for(const c of s.currents){
    if(c.period > 0){
      const half = c.period / 2;
      const cyc = (((levelT + (c.phase||0)) % c.period) + c.period) % c.period;
      const first = cyc < half;
      const inHalf = first ? cyc : cyc - half;
      const nd = first ? c.baseDir : -c.baseDir;
      if(nd !== c.dir){ c.dir = nd; sfx('ui', 0.2); }
      c.flipWarn = (half - inHalf) < 0.4;
    }
  }
  if(s.teslas) for(const ts of s.teslas){ if(ts.cd > 0) ts.cd -= dt; if(ts.pulse > 0) ts.pulse -= dt * 2.4; }
  for(const h of s.hazards){
    if(h.kind === 'laser' && h.sweep){
      if(h.cy0 == null) h.cy0 = h.cy;
      const sw = h.sweep;
      h.cy = h.cy0 + Math.sin(((levelT + (sw.phase||0)) * TAU) / sw.period) * sw.amp;
    }
  }
  if(s.riseLava) for(const rl of s.riseLava){
    if(!p.dead && !clearing && p.x + p.w > rl.x + 6 && p.x < rl.x + rl.w - 6) rl.on = true;
    if(rl.on && rl.y > rl.maxY) rl.y = Math.max(rl.maxY, rl.y - rl.speed * dt);
    if(rl.on && Math.random() < dt * 22){
      addPart({ x: rl.x + Math.random()*rl.w, y: rl.y - 2, vx:(Math.random()-.5)*30, vy:-70 - Math.random()*110, life:0.3+Math.random()*0.25, max:0.55, size:2.2+Math.random()*2.6, col: Math.random() < 0.5 ? '#ffb347' : '#ff5a1f', kind:'dot', grav:-120, drag:1.0 });
    }
  }

  // saws
  for(let i=s.saws.length-1;i>=0;i--){
    const sw = s.saws[i];
    sw.age = (sw.age||0) + dt;
    if(sw.uturn && sw.age >= sw.uturn.t){
      // 즉시 반전 대신 짧게 감속했다가 반대로 가속(스키드 스파크·먼지)
      sw.rev = { from: sw.vx, to: -sw.vx * (sw.uturn.boost || 1.25), t: 0, dur: 0.24 };
      sw.uturn = null; sw.age = 0; sw.life += 1.6;
      sfx('saw', 0.85); addShake(3);
      burstRing(sw.x, sw.y, '#ff8a5c', 36);
      burstDust(sw.x, sw.y + sw.r*0.85, 10, -Math.sign(sw.vx));
      burstSparks(sw.x, sw.y + sw.r*0.7, 8, '#ffd166');
      burstText(sw.x, sw.y - 34, '유턴!', '#ff8a5c', 16);
    }
    if(sw.rev){
      sw.rev.t += dt;
      const k = Math.min(1, sw.rev.t / sw.rev.dur);
      sw.vx = lerp(sw.rev.from, sw.rev.to, easeInOutCubic(k));
      if(Math.random() < dt*46) addPart({ x: sw.x, y: sw.y + sw.r*0.82, vx: -Math.sign(sw.vx)*(70+Math.random()*150), vy: -30-Math.random()*90, life: 0.26+Math.random()*0.2, max: 0.46, size: 2+Math.random()*2.4, col: Math.random()<0.5 ? '#ffd166' : '#ffb066', kind:'dot', grav: 220, drag: 1.8 });
      if(k >= 1){ sw.vx = sw.rev.to; sw.rev = null; }
    }
    sw.x += sw.vx*dt; sw.y += sw.vy*dt; sw.life -= dt; sw.spin += dt*22;
    // 바닥을 굴러가면 흙먼지 트레일
    if(sw.roll && Math.random() < dt*24){
      const gy = groundTopAt(sw.x);
      if(gy !== null && Math.abs((sw.y + sw.r) - gy) < 16)
        addPart({ x: sw.x - Math.sign(sw.vx)*10, y: gy - 2, vx: -Math.sign(sw.vx)*(50+Math.random()*90), vy: -18-Math.random()*55, life: 0.26+Math.random()*0.2, max: 0.46, size: 2+Math.random()*2.4, col: themeDustCol(), kind:'dot', grav: -10, drag: 2.0 });
    }
    if(sw.life <= 0 || sw.x < camX - visW || sw.x > camX + visW*1.6 + 400 || sw.y < s.top - 100 || sw.y > s.bottom + 100) s.saws.splice(i,1);
  }
  if(s.sawTraps){
    for(const q of s.sawTraps){
      if(!q.armed || p.dead || clearing || fc.active) continue;
      if(p.x + p.w > q.trigX0 && p.x < q.trigX1){
        q.armed = false;
        // 화면 밖 지형에서 굴러 들어온다 — 공중에 툭 튀어나오지 않음
        const edge = camX + q.side * (visW*0.5 + 90);
        const eg = groundTopAt(edge);
        const sy = eg != null ? eg - 26 : (p.y + p.h - 26);
        s.saws.push({ x: edge, y: sy, r: 26, vx: -q.side * 345, vy: 0, life: 6.5, spin: 0, age: 0, uturn: { t: q.uturnT, boost: 1.3 }, roll: true });
        sfx('saw', 0.5);
      }
    }
  }
  for(let i=s.pending.length-1;i>=0;i--){
    const q = s.pending[i]; q.t -= dt;
    if(q.t <= 0){ s.saws.push({ x:q.x, y:q.y, r:26, vx:q.vx, vy:0, life:q.life||3.4, spin:Math.random()*6, age:0, uturn:q.uturn||null, roll:q.roll||false }); sfx('saw', 0.7); s.pending.splice(i,1); }
  }
  // chaser saw (stage 5 / 10)
  if(s.chaser){
    const c = s.chaser;
    if(!p.dead && !fc.active && !clearing && p.x > c.startX) c.started = true;
    // 가짜 클리어 메뉴 훼이크가 뜬 동안에는 추격자도 잠시 멈춘다(가짜 화면이 진짜처럼 보이게)
    const menuShow = s.fakeUi && s.fakeUi.some(fu => fu.type === 'menu' && fu.state === 'active');
    if(c.started && !p.dead && !fc.active && !clearing && !menuShow){
      const ramp = Math.min(58, Math.max(0, (p.x - c.startX)) * 0.018);
      c.x += (c.speed + ramp) * dt;
      const back = Math.max(180, Math.min(340, visW*0.36));
      if(p.x - c.x > back + 30) c.x += (p.x - back - c.x) * Math.min(1, dt*3.2);
      c.spin += dt * 15;
      const gy = groundTopAt(c.x);
      if(gy !== null) c.y = lerp(c.y, gy - 34, Math.min(1, dt*14));
      if(Math.random() < dt*22){
        addPart({ x: c.x + (Math.random()-.5)*30, y: c.y + 20, vx: -80-Math.random()*120, vy: -60-Math.random()*120,
          life:0.3+Math.random()*0.25, max:0.55, size:2.5+Math.random()*2.5, col: Math.random()<0.5?'#ffb066':'#ff5d3d', kind:'dot', grav:-140, drag:1.2 });
      }
    }
  }
}

function stepPhysics(dt){
  const s = stData, p = player;
  p.prevX = p.x; p.prevY = p.y;   // 렌더 보간용: 이번 스텝 직전 위치
  levelT += dt;
  updateDynamics(dt);

  // jump edge detection (buffer)
  const jumpDown = input.jump;
  if(jumpDown && !prevJumpDown && !p.dead) p.buffer = BUFFER;
  prevJumpDown = jumpDown;
  p.jumpHeld = jumpDown;

  const g = p.gravitySign;
  const inBuoy = buoyancyAt(p), inInertia = inertiaAt(p), inMirrorJ = mirrorJumpAt(p);
  if(p.buffer > 0) p.buffer -= dt;
  if(p.coyote > 0) p.coyote -= dt;
  if(p.invuln > 0) p.invuln -= dt;
  if(p.flipCd > 0) p.flipCd -= dt;

  // horizontal input
  const rawIx = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  updateRevZone(p, dt, rawIx);
  let ix = rawIx;
  if(p.revFlip) ix = -ix;
  if(p.dead) ix = 0;
  const wpush = windPushAt(p);

  const iceG = p.grounded && p.ground && (p.ground.kind === 'ice' || p.ground.icy);
  const acc = p.grounded ? (iceG ? 2500 : ACC) : AIR_ACC * (inInertia ? 0.42 : 1);
  if(p.turnCd > 0) p.turnCd -= dt;
  if(ix !== 0){
    const prevVx = p.vx;
    // 즉각 반전: 반대 입력이면 가속도를 더 실어 미끄러짐 없이 바로 꺾는다
    const a2 = (prevVx * ix < 0) ? acc * 1.45 : acc;
    p.vx = approach(p.vx, ix*RUN + wpush, a2*dt);
    p.facing = ix > 0 ? 1 : -1;
    // 방향 전환 스커드: 달리던 반대쪽으로 밀려 미끄러질 때 먼지·스파크·찌그러짐
    if(p.grounded && p.turnCd <= 0 && prevVx * ix < -150 && !p.dead){
      p.turnCd = 0.16; p.squash = 0.18; p.squashV = 0;
      const gy = p.y + (g>0 ? p.h : 0);
      burstDust(p.x + p.w/2 + ix*8, gy, 7, ix*1.6);
      burstSparks(p.x + p.w/2 - ix*4, gy - 3, 3, themeDustCol());
      burstRing(p.x + p.w/2, gy, themeRingCol(), 15);
    }
    if(p.grounded && Math.random() < dt*22){
      const gy = p.y + (g>0 ? p.h : 0);
      burstDust(p.x + p.w/2 - p.facing*10, gy, 1, -p.facing*1.3);
      if(Math.random() < 0.3) addPart({ x: p.x + p.w/2 - p.facing*8, y: gy - 2, vx: -p.facing*(40+Math.random()*70), vy: -40-Math.random()*70,
        life: 0.28+Math.random()*0.2, max: 0.5, size: 1.6+Math.random()*1.6, col: themeDustCol(), kind: 'line', grav: -20, drag: 2.0 });
    }
  } else {
    // 손을 떼면 지상에선 ~0.05초 만에 딱 멈춘다 (시소 위에선 경사 미끄러짐 허용)
    const onSeesaw = p.grounded && p.ground && p.ground.kind === 'seesaw';
    p.vx = approach(p.vx, 0, (p.grounded ? (onSeesaw ? 140 : (iceG ? 950 : FRIC)) : AIR_FRIC * (inInertia ? 0.28 : 1))*dt);
    if(!p.grounded && wpush !== 0) p.vx = approach(p.vx, wpush, 950*dt);
    if(iceG && Math.abs(p.vx) > 60 && Math.random() < dt*14){
      addPart({ x: p.x + p.w/2 - Math.sign(p.vx)*8, y: p.y + p.h - 2, vx: -Math.sign(p.vx)*(30+Math.random()*40), vy: -18-Math.random()*30, life: 0.22+Math.random()*0.16, max: 0.4, size: 1.6+Math.random()*1.6, col: '#d7f4ff', kind: 'line', grav: -10, drag: 2.0 });
    }
  }
  // 시소 경사 미끄러짐: 기울어진 각도에 비례한 자연스러운 가속도(입력이 있으면 가속도에 묻힌다)
  if(p.grounded && p.ground && p.ground.kind === 'seesaw' && !p.dead){
    p.vx = clamp(p.vx + Math.sin(p.ground.ang) * 850 * dt, -RUN*1.35, RUN*1.35);
  }

  // jump
  if(p.buffer > 0 && p.coyote > 0 && !p.dead){
    p.vy = -JUMP*g*(inBuoy ? 1.12 : (inInertia ? 1.10 : 1)); p.buffer = 0; p.coyote = 0; p.grounded = false; p.ground = null;
    p.jumping = true; p.squash = -0.36; p.squashV = 0;
    sfx('jump', Math.abs(p.vx) > 40 ? 1 : 0.85);
    const jx = p.x + p.w/2, jy = p.y + (g>0 ? p.h : 0);
    burstDust(jx, jy, 10, 0);
    burstRing(jx, jy - g*2, themeRingCol(), 17);
    for(let i=0;i<5;i++){
      const a = Math.PI + (Math.random()-0.5)*2.2;
      const sp = 120 + Math.random()*180;
      addPart({ x: jx + (Math.random()-.5)*16, y: jy, vx: Math.cos(a)*sp, vy: Math.sin(a)*sp*g - 40*g, life: 0.22+Math.random()*0.18, max: 0.42,
        size: 2+Math.random()*1.6, col: themeDustCol(), kind: 'line', grav: 380*g, drag: 1.4 });
    }
  }
  if(p.vy*g >= 0) p.jumping = false;

  // gravity: 상승은 경쾌하게, 정점 부근(|vy|<APEX_TH)은 살짝 체공, 하강은 1.36배 무겁게
  const ahead = p.vy * g;
  let gv;
  if(ahead < -APEX_TH) gv = 1.0;
  else if(ahead <= APEX_TH) gv = APEX_G;
  else gv = FALL_G;
  // 부드러운 가변 점프: 상승 중 버튼을 떼면 속도를 뚝 끊지 않고 중력만 1.12배로 올려 자연스러운 포물선으로 꺾는다
  // (짧은 탭도 최저 높이 ~166px 이상 — 2스테이지 RISE 56px 가시를 여유롭게 넘는다)
  if(p.jumping && ahead < 0){
    if(inMirrorJ){ if(p.jumpHeld) gv *= 1.30; else gv *= 0.70; }
    else { if(p.jumpHeld) gv *= HOLD_G; else gv *= JUMP_CUT_G; }
  }
  const inLowG = lowGravityAt(p);
  p.vy += GRAV*g*gv*dt*(inLowG ? 0.48 : 1)*(inBuoy ? 0.60 : 1)*(inInertia ? 0.52 : 1);
  const mf = MAXFALL * (inLowG ? 0.52 : 1) * (inBuoy ? 0.55 : 1) * (inInertia ? 0.52 : 1);
  if(p.vy*g > mf) p.vy = mf*g;

  // carried by moving / elevator / shift / piston / conveyor / sink platform
  if(p.grounded && p.ground){
    const pg = p.ground;
    if(pg.kind === 'move' || pg.kind === 'elevator' || pg.kind === 'shift' || pg.kind === 'piston' || pg.kind === 'conveyor' || pg.kind === 'sink' || pg.kind === 'gear' || pg.kind === 'shelf'){
      p.x += pg.dx || 0; p.y += pg.dy || 0;
      if(pg.kind === 'conveyor') p.x += pg.dir * pg.speed * dt;
      if(pg.kind === 'piston' && pg.dy < 0){
        p.vy = Math.min(p.vy, pg.dy / dt * 0.92); p.grounded = false; p.ground = null; p.coyote = COYOTE; p.jumping = false;
      }
    }
  }

  // ---- v14: 횡풍 · 조류 · 상승 기류
  if(!p.dead && !clearing){
    if(s.winds && p.grounded && ix === 0){
      const cxw = p.x + p.w/2;
      for(const w of s.winds){
        if(cxw < w.x0 || cxw > w.x1) continue;
        p.x += w.dir * w.push * dt;
      }
    }
    if(s.currents){
      const cxc = p.x + p.w/2, cyc = p.y + p.h/2;
      for(const c of s.currents){
        if(cxc < c.x0 || cxc > c.x1) continue;
        if(c.y0 != null && cyc < c.y0) continue;
        if(c.y1 != null && cyc > c.y1) continue;
        if(c.dir < 0) p.vy = Math.max(-1250, p.vy - c.force * 2.2 * dt);
        else p.vy = Math.min(1150, p.vy + c.force * 2.2 * dt);
      }
    }
    if(s.updrafts){
      const cxu = p.x + p.w/2, cyu = p.y + p.h/2;
      for(const u of s.updrafts){
        if(cxu < u.x || cxu > u.x + u.w) continue;
        if(cyu < u.yTop || cyu > u.yBot) continue;
        p.vy = approach(p.vy, -u.power, u.accel * dt);
        p.jumping = false; p.coyote = 0;
      }
    }
  }

  // ---- X move & collide
  p.x += p.vx*dt;
  for(const o of s.solids){
    if(!solidActive(o) || o.oneway || o.kind === 'seesaw') continue;
    if(!ov(p,o)) continue;
    // 타일 이음새 무시: 발밑이 이 블록의 윗면과 같은 높이(±4.5px)면 옆면이 아니라 '바닥' — 측면 충돌로 걸리지 않게 한다
    const feetX = p.y + p.h;
    if(g > 0 && feetX <= o.y + 4.5) continue;
    if(g < 0 && p.y >= o.y + o.h - 4.5) continue;
    const pcx = p.x + p.w/2, ocx = o.x + o.w/2;
    // 중심 기준으로 밀어낸다 — 경사 다리 위에서 절벽 옆에 걸쳐 있어도 반대편으로 튕겨 나가지 않는다
    if(pcx < ocx){ p.x = o.x - p.w; if(p.vx > 0) p.vx = 0; }
    else { p.x = o.x + o.w; if(p.vx < 0) p.vx = 0; }
  }
  if(p.x < 0){ p.x = 0; if(p.vx < 0) p.vx = 0; }
  if(p.x > s.width - p.w){ p.x = s.width - p.w; if(p.vx > 0) p.vx = 0; }

  // ---- Y move & collide
  const wasGrounded = p.grounded;
  const prevGround = p.ground;
  p.grounded = false; p.ground = null;
  const vyBefore = p.vy;
  p.y += p.vy*dt;
  for(const o of s.solids){
    if(!solidActive(o) || o.kind === 'seesaw') continue;
    if(o.oneway && p.vy < 0) continue;
    if(!ov(p,o)) continue;
    if(p.vy > 0){
      p.y = o.y - p.h;
      if(g > 0){ p.grounded = true; p.ground = o; }
      p.vy = 0;
    } else if(p.vy < 0){
      if(g > 0 && o.kind !== 'ghost'){
        // 머리 모서리 스침 보정: 천장 모서리에 7px 이하로 걸치면 옆으로 슬쩍 비켜 통과시킨다
        const ovL = (p.x + p.w) - o.x, ovR = (o.x + o.w) - p.x;
        const mn = Math.min(ovL, ovR);
        if(mn > 0 && mn <= CORNER_NUDGE){
          const nx = (ovL < ovR) ? p.x - mn - 0.05 : p.x + mn + 0.05;
          if(nx >= 0 && nx <= s.width - p.w){ p.x = nx; continue; }
        }
      }
      p.y = o.y + o.h;
      if(g < 0){ p.grounded = true; p.ground = o; }
      p.vy = 0;
      if(g > 0){
        if(o.kind === 'ghost'){
          o.hitT = 0.55; sfx('bonk'); p.buffer = 0; p.jumping = false;
          addShake(6); burstSparks(p.x+p.w/2, p.y, 8, '#bfefff');
          burstText(p.x+p.w/2, p.y-16, '?!', '#bfefff', 22);
        } else if(vyBefore*g < -260){
          sfx('bonk', 0.6); addShake(3); burstDust(p.x+p.w/2, p.y, 3, 0);
        }
      }
    } else {
      // vy == 0 & overlapping (shouldn't happen often): push away by gravity
      if(g > 0){ p.y = o.y - p.h; p.grounded = true; p.ground = o; }
      else { p.y = o.y + o.h; p.grounded = true; p.ground = o; }
    }
  }

  // ---- seesaw / 플립 시소: 높이면 1방향 발판 (기울면 미끄러지고, 급히 솟으면 튕겨 오른다)
  if(g > 0 && !p.dead && !(p.jumping && p.vy < -1)){
    for(const o of s.solids){
      if(o.kind !== 'seesaw') continue;
      const pcx = p.x + p.w/2;
      const cspan = Math.abs(Math.cos(o.ang));
      if(o.fspan){
        if(pcx < o.pivotX - 2 || pcx > o.pivotX + o.w * cspan + 2){ o._lastSy = null; continue; }
      } else {
        const halfSpan = cspan * o.half;
        if(pcx < o.pivotX - halfSpan - 2 || pcx > o.pivotX + halfSpan + 2){ o._lastSy = null; continue; }
      }
      const sy = seesawTopAt(o, pcx);
      const feet = p.y + p.h;
      const wasOn = (prevGround === o);
      // 접지 떨림 제거: 시소 위에 서 있거나 발밑이 경사 윗면 ±4.5px 근방이면 바로 붙어 안정 유지 (하강/정지 중에만)
      const nearTop = Math.abs(feet - sy) <= 4.5;
      const landing = p.vy >= 0 && feet >= sy - 1 && (feet - p.vy*dt) <= sy + 16;
      if(wasOn || (p.vy >= 0 && (nearTop || landing))){
        const ds = o._lastSy == null ? 0 : sy - o._lastSy;
        if(wasOn && ds < -0.4 && o.mode === 'flip'){
          // 도개교가 급히 솟구치면(도개교) 바닥에 밀려 위로 튕긴다
          p.y = sy - p.h + ds;
          p.vy = Math.max(-1240, Math.min(0, ds/dt));
          p.grounded = false; p.ground = null; p.jumping = false;
          addShake(4);
        } else {
          p.y = sy - p.h;
          if(p.vy > 0) p.vy = 0;
          p.grounded = true; p.ground = o; p.coyote = COYOTE;
        }
      }
      o._lastSy = sy;
    }
  }

  if(p.grounded){
    p.coyote = COYOTE;
    if(!wasGrounded && vyBefore*g > 380){
      const imp = vyBefore*g, gy = p.y + (g>0 ? p.h : 0), gx = p.x + p.w/2;
      p.squash = clamp(0.22 + imp*0.00022, 0.22, 0.42); p.squashV = 0;
      if(imp > 430){
        sfx('land', clamp(vyBefore/1100, 0.5, 1));
        const n = Math.min(16, Math.round(6 + imp/85));
        burstDust(gx, gy, n, 0);
        burstRing(gx, gy - g*2, themeRingCol(), clamp(14 + imp*0.014, 15, 34));
        if(imp > 720){
          burstSparks(gx, gy - 3, 5, themeDustCol());
          addShake(clamp((imp-650)*0.008, 2, 6));
        }
      }
      // 약한 충격도 살짝 먼지 쫘악
      if(imp > 380 && imp <= 430) burstDust(gx, gy, 4, 0);
    }
    // special grounds
    if(p.ground){
      const o = p.ground;
      if(o.kind === 'crumble' && o.state === 'idle'){ o.state = 'shake'; o.t = 0; sfx('crumble', 0.8); }
      if(o.kind === 'hudplat' && o.state === 'idle'){ o.state = 'shake'; o.t = 0; sfx('trap', 0.7); }
      if(o.kind === 'fragile' && o.state === 'idle'){
        // 역심리: 걷기만 하면 안전, 점프로 착지한 충격이 크면 그때만 무너진다
        if(!wasGrounded && vyBefore*g > 470){
          o.state = 'shake'; o.t = 0; o.delay = 0.34; sfx('crumble', 0.85);
          burstText(o.x + o.w/2, o.y - 18, '어라? 바닥이?!', '#ffd166', 16);
          burstSparks(o.x + o.w/2, o.y, 6, '#ffd166');
        }
      }
      if(o.kind === 'elevator' && !o.armed && !o.done){
        o.standT += dt;
        if(o.standT >= o.wait){
          o.armed = true; o.t = 0; o.standT = 0;
          sfx('trap', 0.6); addShake(3);
          burstRing(o.x + o.w/2, o.y + o.h/2, '#ffb066', 28);
          burstText(o.x + o.w/2, o.y - 18, '어? 내려간다...', '#ffb066', 15);
        }
      }
      if(o.kind === 'slide' && o.state === 'idle' && !o.link){
        o.state = 'go'; o.t = 0; o.vy = 0;
        sfx('launch', 0.9); addShake(9);
        burstText(o.x + o.w/2, o.y - 20, '바닥이 도망간다!', '#ffe066', 18);
        burstDust(o.x + o.w/2, o.y, 10, 0);
      }
      if(o.kind === 'conveyor' && o.flip === 'step' && !wasGrounded && o.cd <= 0){
        o.dir = -o.dir; o.cd = 0.3; o.flash = 0.32; sfx('trap', 0.6);
        burstText(o.x + o.w/2, o.y - 22, '벨트 반전!', '#ff7bf0', 16);
      }
      if(o.kind === 'shrink' && !wasGrounded && o.cd <= 0 && o.state === 'idle'){
        o.cd = 0.2; o.used++; o.pulse = 1;
        o.w = Math.max(12, o.w - o.stepW); o.x = o.cx - o.w/2;
        sfx('crumble', 0.55); burstDust(o.x + o.w/2, o.y, 6, 0); addShake(2);
        burstText(o.x + o.w/2, o.y - 20, '쪼그라든다!', '#b9a8ff', 15);
        if(o.w <= 14){ o.state = 'shake'; o.t = 0; sfx('trap', 0.7); }
      }
    }
  }

  // squash spring (더 탱글탱글하게)
  p.squashV += (-p.squash*330 - p.squashV*19) * dt;
  p.squash = clamp(p.squash + p.squashV*dt, -0.46, 0.48);

  // blink
  p.blinkT -= dt;
  if(p.blinkT <= 0){ p.blink = 1; p.blinkT = 2.0 + Math.random()*2.4; }
  if(p.blink > 0) p.blink = Math.max(0, p.blink - dt*9);

  // run cycle time
  p.runT += dt * (p.grounded ? Math.abs(p.vx)/RUN : 0);

  // mood
  if(p.dead) p.mood = 'wow';
  else if(Math.abs(p.vy) > 760 && !p.grounded) p.mood = 'o';
  else if(!p.grounded) p.mood = 'wow';
  else p.mood = (Math.abs(p.vx) > 120) ? 'grin' : 'smile';

  // ---- kill planes
  if(!p.dead && !clearing){
    if(p.y > s.bottom - 4){ kill('fall'); return; }
    if(p.y + p.h < s.top + 28){ kill('void'); return; }
  }

  // ---- hazards collision (관대한 판정: 눈에 보이는 살상 부위 안쪽만)
  if(!p.dead && !clearing){
    _hr.x = p.x+3; _hr.y = p.y+3; _hr.w = p.w-6; _hr.h = p.h-6;
    _pr.x = p.x; _pr.y = p.y; _pr.w = p.w; _pr.h = p.h;
    for(const rl of s.riseLava || []){
      if(!rl.on && rl.y >= rl.baseY - 1) continue;
      if(p.x + p.w > rl.x + 4 && p.x < rl.x + rl.w - 4 && p.y + p.h > rl.y + 6){ kill('wave'); return; }
    }
    for(const h of s.hazards){
      let rect = null;
      if(h.kind === 'spike'){
        // 좌우 각 25% 인셋, 팁 쪽 30% 인셋 (위로 솟은 가시는 상단 팁, 천장 가시는 하단 팁)
        if(h.dir === 'down'){
          _hz.x = h.x + h.w*0.25; _hz.w = h.w*0.5; _hz.y = h.y; _hz.h = h.h*0.70;
        } else if(h.dir === 'left'){
          _hz.y = h.y + h.h*0.25; _hz.h = h.h*0.5; _hz.x = h.x + h.w*0.30; _hz.w = h.w*0.70;
        } else if(h.dir === 'right'){
          _hz.y = h.y + h.h*0.25; _hz.h = h.h*0.5; _hz.x = h.x; _hz.w = h.w*0.70;
        } else {
          _hz.x = h.x + h.w*0.25; _hz.w = h.w*0.5; _hz.y = h.y + h.h*0.30; _hz.h = h.h*0.70;
        }
        rect = _hz;
      } else if(h.kind === 'drop'){
        if(h.state === 'fall' || h.state === 'land'){ _hz.x = h.x + h.w*0.10; _hz.y = h.y + h.h*0.10; _hz.w = h.w*0.80; _hz.h = h.h*0.80; rect = _hz; }
      } else if(h.kind === 'rise' || h.kind === 'land' || h.kind === 'flipspike'){
        const prog = (h.kind === 'flipspike')
          ? ((h.state === 'up') ? easeOutCubic(Math.min(1, h.t/0.085)) : (h.state === 'hold' ? 1 : 0))
          : ((h.state === 'up') ? spikeUpProg(h) : 0);
        // 아직 바닥에서 삐죽 나오지 않은 상태(prog <= 0.35)에선 절대 죽지 않는다
        if((h.state === 'up' || h.state === 'hold') && prog > 0.35){
          _hz.x = h.x + h.w*0.25; _hz.y = h.floor - h.h*prog; _hz.w = h.w*0.5; _hz.h = h.h*prog; rect = _hz;
        }
      } else if(h.kind === 'icicle'){
        if(h.state === 'fall'){ _hz.x = h.x + h.w*0.24; _hz.y = h.y + 2; _hz.w = h.w*0.52; _hz.h = h.h*0.92; rect = _hz; }
      } else if(h.kind === 'wave'){
        const surf = waveSurf(h);
        if(surf < h.baseY - 1){ _hz.x = h.x + 2; _hz.y = surf + 8; _hz.w = h.w - 4; _hz.h = (s.bottom + 240) - _hz.y; rect = _hz; }
      } else if(h.kind === 'laser'){
        if(laserMode(h) === 2){
          if(h.axis === 'h'){ _hz.x = h.x + 4; _hz.y = h.cy - 3; _hz.w = h.w - 8; _hz.h = 6; }
          else { _hz.x = h.cx - 3; _hz.y = h.y0; _hz.w = 6; _hz.h = h.y1 - h.y0; }
          rect = _hz;
        }
      } else if(h.kind === 'anchor'){
        if(h.state === 'fall' || h.state === 'land'){ _hz.x = h.x + h.w*0.16; _hz.y = h.y + h.h*0.08; _hz.w = h.w*0.68; _hz.h = h.h*0.84; rect = _hz; }
      } else if(h.kind === 'symspike'){
        let prog = 0;
        if(h.state === 'up') prog = spikeUpProg(h);
        if(prog > 0.35){
          _hz.x = h.x + h.w*0.25; _hz.w = h.w*0.5;
          if(h.dir === 'up'){ _hz.y = h.floor - h.h*prog; _hz.h = h.h*prog; }
          else { _hz.y = h.ceil; _hz.h = h.h*prog; }
          rect = _hz;
        }
      } else if(h.kind === 'shock'){
        if(shockMode(h) === 2){ _hz.x = h.x + 8; _hz.y = h.floor - 14; _hz.w = h.w - 16; _hz.h = 16; rect = _hz; }
      } else if(h.kind === 'geyser'){
        const gs = geyserState(h);
        if(gs.st === 2){
          const k = gs.k, prog = k < 0.16 ? k/0.16 : (k > 0.84 ? Math.max(0, 1 - (k - 0.84)/0.16) : 1);
          if(prog > 0.25){ _hz.x = h.x + h.w*0.12; _hz.y = h.floor - h.upH*prog; _hz.w = h.w*0.76; _hz.h = h.upH*prog; rect = _hz; }
        }
      } else if(h.kind === 'rock'){
        const rs = rockState(h);
        if(rs.st === 2){
          const ry = h.ceil + (h.floor - h.h - h.ceil) * rs.k * rs.k;
          _hz.x = h.x + h.w*0.18; _hz.y = ry + h.h*0.14; _hz.w = h.w*0.64; _hz.h = h.h*0.72; rect = _hz;
        } else if(rs.st === 3){ _hz.x = h.x + h.w*0.14; _hz.y = h.floor - h.h*0.8; _hz.w = h.w*0.72; _hz.h = h.h*0.72; rect = _hz; }
      } else if(h.kind === 'book'){
        if(h.state === 'fall' || h.state === 'bounce' || h.state === 'land'){ _hz.x = h.x + h.w*0.14; _hz.y = h.y + h.h*0.10; _hz.w = h.w*0.72; _hz.h = h.h*0.78; rect = _hz; }
      } else if(h.kind === 'bookmark'){
        let prog = 0;
        if(h.state === 'up') prog = easeOutCubic(Math.min(1, h.t/0.085));
        else if(h.state === 'hold') prog = 1;
        if(prog > 0.3){
          const ww = h.w * prog;
          _hz.x = h.dir > 0 ? h.bookX : h.bookX - ww; _hz.y = h.y + 2; _hz.w = ww; _hz.h = h.h - 4; rect = _hz;
        }
      }
      if(rect && ov(_hr, rect)){
        const cause = (h.kind === 'drop' || h.kind === 'anchor' || h.kind === 'book' || h.kind === 'rock') ? 'drop' : (h.kind === 'rise' || h.kind === 'land' || h.kind === 'flipspike' || h.kind === 'symspike' || h.kind === 'bookmark') ? 'rise' : (h.kind === 'icicle') ? 'icicle' : (h.kind === 'wave' || h.kind === 'geyser') ? 'wave' : (h.kind === 'laser') ? 'laser' : (h.kind === 'shock') ? 'volt' : 'spike';
        kill(cause); return;
      }
    }
    // 왕복 부메랑 진자 · 시계추 · 위성 · 시계바늘 (원형/선분 판정)
    for(const h of s.hazards){
      if(h.kind === 'pendulum' || h.kind === 'clockpend'){
        const pp = pendPos(h);
        if(distPointRect(pp.x, pp.y, _pr) < h.r*0.72){ kill('saw'); return; }
      } else if(h.kind === 'sat'){
        const sp = satPos(h);
        if(distPointRect(sp.x, sp.y, _pr) < h.r*0.72){ kill('saw'); return; }
      } else if(h.kind === 'hand'){
        const ang = handAngle(h);
        const tx = h.cx + Math.cos(ang) * h.len, ty = h.cy + Math.sin(ang) * h.len;
        if(segDistRect(h.cx, h.cy, tx, ty, _pr) < h.th*0.72){ kill('saw'); return; }
      }
    }
    // 천장 압착: 떨어지는 석판에 깔리면 끝 (안쪽 80% 판정)
    for(const o of s.solids){
      if(o.kind !== 'crusher' || o.state === 'idle') continue;
      _hz.x = o.x + o.w*0.10; _hz.y = o.bottom - o.h + 2; _hz.w = o.w*0.80; _hz.h = o.h;
      if(ov(_hr, _hz)){ kill('crush'); return; }
    }
    // saws (반지름 75% 원형 판정)
    for(const sw of s.saws){
      if(distPointRect(sw.x, sw.y, _pr) < sw.r*0.75){ kill('saw'); return; }
    }
    // chaser
    if(s.chaser && s.chaser.started){
      const c = s.chaser;
      if(distPointRect(c.x, c.y, _pr) < 40*0.75){ kill('saw'); return; }
    }
  }

  // ---- v14: 테슬라 워프 (닿으면 안전 지점으로 되돌림)
  if(!p.dead && !clearing && s.teslas){
    for(const ts of s.teslas){
      if(ts.cd > 0) continue;
      const tcx = p.x + p.w/2, tcy = p.y + p.h/2;
      if(Math.hypot(tcx - ts.x, tcy - ts.y) < ts.r*0.8 + 12){
        ts.cd = 1.3; ts.pulse = 1;
        sfx('gravity', 0.85); addShake(5);
        burstRing(ts.x, ts.y, '#ffe14d', 44); burstRing(ts.x, ts.y, '#7df9ff', 24); burstSparks(ts.x, ts.y, 12, '#ffe14d');
        burstText(ts.x, ts.y - 44, '테슬라 워프!', '#ffe14d', 18);
        p.x = ts.to[0]; p.y = ts.to[1] - p.h; p.prevX = p.x; p.prevY = p.y; p.vx = 0; p.vy = 0;
        p.grounded = false; p.ground = null; p.coyote = 0; p.buffer = 0; p.jumping = false;
        p.gravitySign = 1; p.flipCd = 0.2; p.invuln = 0.35;
        camX = camClampX(p.x + p.w/2); camY = camClampY(p.y + p.h/2 - 0.06*visH); camLook = 0; camLookY = 0;
        burstRing(p.x + p.w/2, p.y + p.h/2, '#ffe14d', 34);
        break;
      }
    }
  }

  // ---- pads (gravity flip)
  if(!p.dead && !clearing){
    for(const pd of s.pads){
      if(pd.cd > 0) continue;
      if(ov(p, pd) && p.flipCd <= 0){
        p.gravitySign *= -1; p.flipCd = 0.42; p.grounded = false; p.ground = null; p.coyote = 0; p.jumping = false;
        p.squash = -0.25; p.squashV = 0;
        p.vy = 40 * p.gravitySign;
        pd.cd = 0.6; pd.pulse = 1; if(pd.lock) flipLocked = true;
        sfx('gravity'); addShake(8); tiltPulse = 1;
        burstRing(p.x+p.w/2, p.y+p.h/2, '#c77dff', 50);
        burstRing(p.x+p.w/2, p.y+p.h/2, '#ffffff', 26);
        burstSparks(p.x+p.w/2, p.y+p.h/2, 16, '#c77dff');
        burstText(p.x+p.w/2, p.y-14, p.gravitySign<0 ? '중력 반전!' : '원래대로!', '#c77dff', 18);
        break;
      }
    }
    for(const gs of s.solids){
      if(gs.kind !== 'gswitch' || gs.cd > 0) continue;
      if(ov(p, gs) && p.flipCd <= 0){
        p.gravitySign *= -1; p.flipCd = 0.42; p.grounded = false; p.ground = null; p.coyote = 0; p.jumping = false;
        p.squash = -0.25; p.squashV = 0;
        p.vy = 40 * p.gravitySign;
        gs.cd = 0.75; gs.pulse = 1;
        sfx('gravity'); addShake(8); tiltPulse = 1;
        burstRing(p.x+p.w/2, p.y+p.h/2, '#9fd8ff', 50);
        burstRing(p.x+p.w/2, p.y+p.h/2, '#ffffff', 26);
        burstSparks(p.x+p.w/2, p.y+p.h/2, 16, '#9fd8ff');
        burstText(p.x+p.w/2, p.y-14, p.gravitySign<0 ? '중력 반전!' : '원래대로!', '#9fd8ff', 18);
        break;
      }
    }
  }

  // ---- repel / magnet blocks (닿으면 반대쪽으로 튕겨난다)
  if(!p.dead && !clearing){
    for(const o of s.solids){
      if(o.kind !== 'repel' || o.cd > 0) continue;
      if(!ov(p, o)) continue;
      const pcx = p.x + p.w/2, pcy = p.y + p.h/2, ocx = o.x + o.w/2, ocy = o.y + o.h/2;
      const dx = pcx - ocx, dy = pcy - ocy;
      if(dy < 0 && Math.abs(dy) > Math.abs(dx)*0.7){
        // 위에서 누르면 위로 튕긴다
        p.vy = -1020; p.vx = (dx < 0 ? -1 : 1) * 300;
      } else if(Math.abs(dx) >= Math.abs(dy) || dx !== 0){
        // 좌우에서 닿으면 반대쪽으로 강하게 튕겨난다
        const sgn = dx < 0 ? -1 : 1;
        p.vx = sgn * 820; p.vy = -540; p.facing = sgn;
      } else {
        p.vy = 760; p.vx = 300;
      }
      p.grounded = false; p.ground = null; p.coyote = 0; p.jumping = false; p.buffer = 0;
      p.squash = -0.3; p.squashV = 0;
      o.cd = 0.32; o.pulse = 1;
      sfx('launch', 0.9); addShake(7);
      burstRing(pcx, pcy, '#3df5ff', 44); burstRing(pcx, pcy, '#ff3df0', 26); burstSparks(pcx, pcy, 12, '#3df5ff');
      burstText(pcx, p.y - 16, '반발!', '#3df5ff', 18);
      break;
    }
    // 신기루(통과) 발판: 처음 빠져나가는 순간만 "신기루였다!"
    for(const o of s.solids){
      if(o.kind !== 'mirage') continue;
      if(o.touched <= 0 && ov(p, o)){
        o.touched = 1; sfx('fake', 0.45);
        burstText(p.x + p.w/2, o.y - 18, '신기루였다!', '#ffe9a8', 16);
        burstDust(p.x + p.w/2, o.y, 5, 0);
      }
    }
  }

  // ---- coins (fake: linked traps or saws)
  if(!p.dead && !clearing){
    for(const c of s.coins){
      if(c.used) continue;
      _coinR.x = c.x - 18; _coinR.y = c.y - 18;
      if(ov(p, _coinR)){
        c.used = true; c.spin = 0;
        sfx('coin');
        burstSparks(c.x, c.y, 10, '#ffd23f');
        burstRing(c.x, c.y, '#ffd23f', 34);
        if(c.trap){
          burstText(c.x, c.y-24, c.trapText || '동전 획득! ...어?', '#ffd23f', 17);
          triggerLink(s, c.trap);
        } else {
          burstText(c.x, c.y-24, '동전 획득!', '#ffd23f', 17);
          const sx0 = camX + visW*0.5 + 90;
          const g0 = groundTopAt(sx0);
          const sy0 = g0 != null ? g0 - 26 : p.y + p.h*0.75;
          s.saws.push({ x: sx0, y: sy0, r:26, vx:-880, vy:0, life:3.6, spin:0, roll:true });
          s.pending.push({ t:0.34, x: sx0 + 30, y: sy0, vx:-940, roll:true });
          sfx('saw', 0.75);
        }
      }
    }
  }

  // ---- flags
  if(!p.dead && !clearing){
    const pcx2 = p.x + p.w*0.5;
    const pFeet = p.y + p.h;
    // 1) 다가가면 발동하는 깃발 트릭 (분신 / 날아가는 출구)
    for(let i=0;i<s.flags.length;i++){
      const f = s.flags[i];
      if(f.state !== 'idle') continue;
      if(f.type === 'splitSave' && Math.abs(pcx2 - f.x) < 205 && Math.abs(pFeet - f.yBase) < 180){
        f.state = 'split'; splitFlagInto(s, f); continue;
      }
      if(f.type === 'goal' && f.split && !f.moved && Math.abs(pcx2 - f.x) < 215 && Math.abs(pFeet - f.yBase) < 200){
        f.state = 'split'; splitFlagInto(s, f); continue;
      }
      if(f.type === 'goal' && f.flyTo && !f.moved && Math.abs(pcx2 - f.x) < 215 && Math.abs(pFeet - f.yBase) < 200){
        f.state = 'fly'; f.t = 0; f.flyFrom = [f.x, f.yBase]; f.poleX = f.x; f.poleY = f.yBase;
        sfx('launch', 0.8); addShake(4);
        burstText(f.x, f.yBase - 132, '출구가 날아갔다!', '#ffe066', 20);
        burstDust(f.x, f.yBase - 8, 8, 0);
        continue;
      }
    }
    // 2) 닿았을 때
    for(let i=0;i<s.flags.length;i++){
      const f = s.flags[i];
      if(f.state === 'gone' || f.state === 'spent' || f.state === 'fuse' || f.state === 'split' || f.state === 'fly') continue;
      const fr = flagRect(f);
      if(!ov(p, fr)) continue;
      if(f.type === 'real' || f.type === 'warpSave'){
        if(!f.passed){
          f.passed = true; f.state = 'lit';
          respawn = { x: f.x - 14, yBase: f.yBase };
          sfx('checkpoint'); addShake(5);
          burstRing(f.x, f.yBase-60, '#7df9ff', 58);
          burstRing(f.x, f.yBase-60, '#ffffff', 30);
          burstSparks(f.x, f.yBase-70, 18, '#7df9ff');
          burstText(f.x, f.yBase-116, '세이브!', '#7df9ff', 20);
        }
      } else if(f.type === 'goal'){
        beginClear(); return;
      } else if(f.type === 'fakeGoal'){
        if(f.used) continue;
        f.used = true;
        startFakeClear(!!f.scam); return;
      } else if(f.type === 'decoy'){
        f.state = 'fuse'; f.t = 0; sfx('trap');
        burstText(f.x, f.yBase-116, '뻥~', '#ff8a8a', 18);
      } else if(f.type === 'fakeBoom'){
        f.state = 'fuse'; f.t = 0; sfx('trap');
        burstText(f.x, f.yBase-118, '세이브...?', '#ff8a8a', 18);
      } else if(f.type === 'fakeLaunch'){
        f.state = 'spent';
        p.vx = -p.facing * 1150; p.vy = -790; p.grounded = false; p.ground = null; p.coyote = 0; p.jumping = false;
        p.squash = -0.3; p.squashV = 0;
        sfx('launch'); addShake(10);
        burstRing(f.x, f.yBase-50, '#ff8fab', 52);
        burstRing(f.x, f.yBase-50, '#ffffff', 28);
        burstText(p.x+p.w/2, p.y-18, '역발사!!', '#ff8fab', 22);
      } else if(f.type === 'fakeCamp'){
        f.state = 'fuse'; f.t = 0; sfx('trap');
        burstText(f.x, f.yBase-120, '안전 캠프다~', '#8be86b', 18);
      } else if(f.type === 'upflag'){
        f.state = 'spent';
        sfx('checkpoint', 0.9); sfx('launch');
        p.vx = 0; p.vy = -1660; p.grounded = false; p.ground = null; p.coyote = 0; p.jumping = false; p.facing = 1;
        p.squash = -0.35; p.squashV = 0;
        addShake(8);
        burstRing(f.x, f.yBase-50, '#ffe066', 56);
        burstRing(f.x, f.yBase-50, '#ffffff', 30);
        burstText(f.x+10, f.yBase-130, '미안, 2층으로 옮겼어', '#ffe066', 22);
        toast = { text:'세이브 완료... 라고 할 뻔', t:1.6 };
      } else if(f.type === 'flee'){
        // only reachable when cornered at final position (goal)
        beginClear(); return;
      }
    }
  }
}

function flagRect(f){
  if(f.hit){ _flagR.x = f.x-22; _flagR.y = f.hit[0]; _flagR.w = 56; _flagR.h = f.hit[1]; }
  else if(f.type === 'goal' || f.type === 'fakeGoal'){ _flagR.x = f.x-22; _flagR.y = f.yBase-150; _flagR.w = 56; _flagR.h = 150; }
  else { _flagR.x = f.x-15; _flagR.y = f.yBase-100; _flagR.w = 42; _flagR.h = 100; }
  return _flagR;
}

/* ───────────────────────────── post-step events ───────────────────────────── */
function postStep(dt){
  const p = player, s = stData;
  // fake lag trap
  if(lag && !lag.done && !lag.active && !p.dead && !clearing){
    const cx = p.x + p.w/2;
    if(cx >= lag.x0 && cx <= lag.x1){ lag.active = true; lag.t = 0; }
  }
  // fake STAGE CLEAR sequence
  if(fc.active){
    fc.t += dt;
    if(fc.phase === 'banner'){
      if(fc.t >= 1.15){
        const fcf = groundTopAt(fc.x + 46); s.hazards.push({ kind:'drop', x: fc.x, y: s.top-30, w:92, h:78, y0: s.top-30, floor: fcf == null ? 0 : fcf, state:'fall', t:0, vy:0, armed:false, speed:1700, dynamic:true });
        fc.phase = 'drop'; fc.t = 0; sfx('trap'); addShake(11);
      }
    } else if(fc.phase === 'drop'){
      if(fc.t >= 0.95){
        if(fc.scam){ fc.phase = 'scam'; fc.t = 0; sfx('fake', 0.95); addShake(6); }
        else { fc.phase = 'real'; fc.t = 0; sfx('clear'); spawnScreenConfetti(70); burstSparks(p.x+p.w/2, p.y+10, 16, '#ffd23f'); }
      }
    } else if(fc.phase === 'real'){
      if(fc.t >= 0.95){ fc.active = false; beginClear(); }
    } else if(fc.phase === 'scam'){
      if(fc.t >= 1.15){ fc.active = false; }
    }
  }
}

function beginClear(){
  if(clearing || S.state !== 'play' || !stData) return;
  clearing = true; clearT = 0; fc.active = false; lag && (lag.active = false);
  const def = STAGES[curStageIdx], n = def.n;
  sfx('clear'); addShake(5); spawnScreenConfetti(95);
  const prev = loadStageRec(n) || {};
  const rec = {
    c: 1,
    d: Math.min(prev.d == null ? 1e9 : prev.d, deathsStage),
    t: Math.min(prev.t == null ? 1e9 : prev.t, Math.round(stageTime*10)/10)
  };
  writeStr('insung.s'+n, JSON.stringify(rec));
  writeStr('insung.totalDeaths', String((progress.totalDeaths||0) + deathsStage));
  progress = loadProgress();
  clearRec = { n, deaths: deathsStage, time: stageTime, best: rec, name: def.name };
  S.mode = (n === STAGES.length) ? 'final' : 'clear';
  burstRing(player.x+player.w/2, player.y+player.h/2, '#ffd23f', 76);
  burstRing(player.x+player.w/2, player.y+player.h/2, '#ffffff', 40);
  burstSparks(player.x+player.w/2, player.y+player.h/2, 22, '#ffd23f');
}

function startFakeClear(scam){
  if(fc.active || clearing) return;
  fc.active = true; fc.phase = 'banner'; fc.t = 0; fc.scam = !!scam;
  fc.x = clamp(player.x + player.w/2 - 46, 0, stData.width - 92);
  sfx('clear'); addShake(6); spawnScreenConfetti(80);
  stData.saws.length = 0; stData.pending.length = 0;
}

/* ───────────────────────────── FX (parts / tips / screen confetti) ───────────────────────────── */
let sconf = [];
function spawnScreenConfetti(n){
  const cols = ['#ffd23f','#ff5d5d','#4ee1ff','#8be86b','#c77dff','#ff9f43','#ffffff'];
  if(lowFx) n = Math.ceil(n * 0.45);   // touch devices: fewer rotating quads per frame
  for(let i=0;i<n;i++){
    sconf.push({ x: W*(0.15+Math.random()*0.7), y: H*0.18 + Math.random()*H*0.12, vx:(Math.random()-.5)*460, vy:-120-Math.random()*420,
      rot: Math.random()*6, vr:(Math.random()-.5)*16, w: 5+Math.random()*7, h: 3+Math.random()*6,
      col: cols[(Math.random()*cols.length)|0], life: 1.1+Math.random()*0.9, max: 2.0 });
  }
}
function updateFX(dt){
  if(stData){
    const ps = stData.parts;
    for(let i=ps.length-1;i>=0;i--){
      const q = ps[i]; q.life -= dt;
      if(q.life <= 0){ ps.splice(i,1); continue; }
      q.vy += (q.grav||0)*dt;
      const dr = 1 - Math.min(0.95, (q.drag||0)*dt);
      q.vx *= dr; q.vy *= dr;
      q.x += q.vx*dt; q.y += q.vy*dt;
      if(q.vr) q.rot += q.vr*dt;
    }
    const ts = stData.tips;
    for(let i=ts.length-1;i>=0;i--){ ts[i].t += dt; if(ts[i].t >= ts[i].dur) ts.splice(i,1); }
  }
  for(let i=sconf.length-1;i>=0;i--){
    const c = sconf[i]; c.life -= dt;
    if(c.life <= 0){ sconf.splice(i,1); continue; }
    c.vy += 520*dt; c.vx *= (1 - 0.7*dt);
    c.x += c.vx*dt; c.y += c.vy*dt; c.rot += c.vr*dt;
    if(c.y > H + 30) sconf.splice(i,1);
  }
}

function updateCamera(dt){
  const p = player;
  // 보간된(화면에 그려지는) 플레이어 위치를 추종 → 고정 스텝 1/2스텝 교차로 인한 카메라 미세 떨림 제거
  const ipx = p.prevX == null ? p.x : lerp(p.prevX, p.x, renderAlpha);
  const ipy = p.prevY == null ? p.y : lerp(p.prevY, p.y, renderAlpha);
  // 달리는 방향·속도에 비례한 선행 시야(look-ahead): 앞의 함정을 미리 보면서 달린다
  const spd = p.dead ? 0 : clamp(p.vx / RUN, -1, 1);
  const lookT = p.dead ? 0 : (spd * 98 + (Math.abs(spd) < 0.16 ? p.facing * 26 : 0));
  camLook = lerp(camLook, lookT, 1 - Math.exp(-dt * 3.4));
  const vyLead = p.dead ? 0 : clamp(p.vy / MAXFALL, -1, 1) * 28;
  camLookY = lerp(camLookY, vyLead, 1 - Math.exp(-dt * 2.4));
  const tx = camClampX(ipx + p.w/2 + camLook);
  const ty = camClampY(ipy + p.h/2 - 0.06*visH + camLookY);
  const k = 1 - Math.exp(-dt * (p.dead ? 2.5 : 8.2));
  camX = camClampX(lerp(camX, tx, k));
  camY = camClampY(lerp(camY, ty, k));
}

const UIANIM = { titleT:0 };
function updatePlay(dt){
  const p = player, s = stData;
  computeInput();
  S.t += dt;
  if(pressT > 0) pressT -= dt;
  if(deathPop > 0) deathPop = Math.max(0, deathPop - dt/0.45);
  if(tauntT >= 0){ tauntT += dt; if(tauntT > 1.3){ taunt = null; tauntT = -1; } }
  if(toast){ toast.t -= dt; if(toast.t <= 0) toast = null; }
  if(keyHintT > 0) keyHintT -= dt;
  if(flashRed > 0) flashRed = Math.max(0, flashRed - dt*3.0);
  if(tiltPulse > 0) tiltPulse = Math.max(0, tiltPulse - dt*3.2);
  shake *= Math.pow(0.0022, dt); if(shake < 0.04) shake = 0;
  updateFX(dt);

  if(hitstop > 0){
    hitstop -= dt;
    renderAlpha = 1;
    if(p.dead){ deadT += dt; if(deadT >= 0.45) respawnPlayer(); }
    return;
  }
  if(clearing){
    clearT += dt;
    renderAlpha = 1;
    if(clearT >= 0.95){ S.state = (S.mode === 'final') ? 'final' : 'clear'; S.sceneT = 0; if(S.mode === 'final') setBgm('main'); }
    return;
  }
  if(lag && lag.active){
    lag.t += dt;
    renderAlpha = 1;
    if(lag.t >= lag.dur){
      lag.active = false; lag.done = true;
      sfx('trap'); addShake(9);
      burstText(p.x+p.w/2, p.y-26, '진짜 렉 아님', '#ffd166', 20);
    }
    return;
  }
  if(p.dead){
    deadT += dt;
    renderAlpha = 1;
    if(deadT >= 0.45) respawnPlayer();
    return;
  }
  stageTime += dt;
  // fixed 120 Hz physics, strictly capped per frame: a slow frame drops leftover time instead
  // of adding more steps (no spiral of death: lag → bigger dt → more steps → more lag)
  const MAX_STEPS = 4;
  acc += dt;
  if(acc > FIXED * MAX_STEPS) acc = FIXED * MAX_STEPS;
  let n = 0;
  while(acc >= FIXED && n < MAX_STEPS && !p.dead && !clearing && S.state === 'play'){
    stepPhysics(FIXED); acc -= FIXED; n++;
  }
  if(p.dead || clearing || n >= MAX_STEPS) acc = 0;
  // 스텝 사이 남은 시간만큼 이전→현재 위치를 보간해 그린다 (1스텝/2스텝 교차로 인한 미세 떨림 제거)
  renderAlpha = clamp(acc / FIXED, 0, 1);
  postStep(dt);
  updateCamera(dt);
  const pf = (flipLocked || (s.flipZone && p.x+p.w/2 >= s.flipZone[0] && p.x+p.w/2 <= s.flipZone[1])) ? 1 : 0;
  flipA = approach(flipA, pf, dt*4.4);
  const targ = (p.gravitySign < 0 ? Math.sin(levelT*2.6)*0.034 : 0) + Math.sin(levelT*1.7)*0.004 + tiltPulse*Math.sin(levelT*42)*0.055 + (p.grounded ? clamp(p.vx / RUN, -1, 1) * 0.007 : 0);
  tiltA = lerp(tiltA, targ, Math.min(1, dt*8));
}

/* ══════════════════════════════════════════════════════════════════
   RENDERING · backgrounds
   ══════════════════════════════════════════════════════════════════ */
const BG_ART = {
  candy: { sky:[[0,'#1b8fd0'],[0.42,'#5fd8e6'],[0.72,'#ffe7a3'],[1,'#ffb36b']],
           gTop:'#8be86b', gBody:'#c98a4b', gLine:'#a06a34', gDark:'#8a5a2f', gSpark:'#ffe27a',
           plat:'#f2b544', platTop:'#fff0a8', platDark:'#a8641d', spike:'#ff5d5d', spikeDark:'#8a1f2b', accent:'#fff07a' },
  purple: { sky:[[0,'#170d33'],[0.45,'#3f1c63'],[0.78,'#a53c7a'],[1,'#ff8a5b']],
           gTop:'#b07cff', gBody:'#4a2a6e', gLine:'#372058', gDark:'#2a1746', gSpark:'#ffd166',
           plat:'#7c5cff', platTop:'#c9b6ff', platDark:'#3d2a86', spike:'#ff5d5d', spikeDark:'#7a1f3a', accent:'#ffd166' },
  cavern: { sky:[[0,'#04101c'],[0.45,'#0a2b3f'],[0.8,'#0f4a5a'],[1,'#1d7a7a']],
           gTop:'#2fd3c8', gBody:'#15455a', gLine:'#0e3345', gDark:'#0b2536', gSpark:'#7df9ff',
           plat:'#2a8fa3', platTop:'#8ef2ff', platDark:'#0f3a4a', spike:'#ff6b6b', spikeDark:'#7a1f2b', accent:'#7df9ff' },
  night: { sky:[[0,'#05071f'],[0.45,'#10163f'],[0.8,'#26205e'],[1,'#5b3a8c']],
           gTop:'#7c6bff', gBody:'#22265c', gLine:'#191c48', gDark:'#12143a', gSpark:'#c9b6ff',
           plat:'#4a4fd0', platTop:'#a6a8ff', platDark:'#22246e', spike:'#ff5d7a', spikeDark:'#7a1f45', accent:'#c9b6ff' },
  hell: { sky:[[0,'#1a0508'],[0.45,'#3d0a0c'],[0.8,'#8a1a0c'],[1,'#ff5a1f']],
           gTop:'#ff8a3d', gBody:'#4a1418', gLine:'#3a0f12', gDark:'#260a0d', gSpark:'#ffd23f',
           plat:'#9c2c1c', platTop:'#ffb066', platDark:'#4a1418', spike:'#ffcf3d', spikeDark:'#8a3a0c', accent:'#ffd23f' },
  ice: { sky:[[0,'#0a1c36'],[0.45,'#1c4f7c'],[0.8,'#63b7dd'],[1,'#d7f4ff']],
           gTop:'#d7f2ff', gBody:'#3b789c', gLine:'#2a5a7c', gDark:'#173a56', gSpark:'#bff3ff',
           plat:'#6fc5e8', platTop:'#e6faff', platDark:'#2b6a94', spike:'#ff6b7a', spikeDark:'#7a1f33', accent:'#bff3ff' },
  cyber: { sky:[[0,'#080614'],[0.45,'#1a1030'],[0.8,'#3a1550'],[1,'#0e4a66']],
           gTop:'#ff5df0', gBody:'#22193f', gLine:'#16102c', gDark:'#0c081a', gSpark:'#3df5ff',
           plat:'#3b2a6e', platTop:'#d4a6ff', platDark:'#1a1136', spike:'#ff3df0', spikeDark:'#6a1a6e', accent:'#3df5ff' },
  desert: { sky:[[0,'#2a1208'],[0.45,'#6b2c10'],[0.8,'#c26420'],[1,'#ffb35c']],
           gTop:'#e8c07a', gBody:'#6e4424', gLine:'#52301a', gDark:'#2e1a0e', gSpark:'#ffd9a0',
           plat:'#c9955a', platTop:'#ffe0a8', platDark:'#6e4424', spike:'#ff7a3d', spikeDark:'#7a2a12', accent:'#ffcf8a' },
  space: { sky:[[0,'#04030f'],[0.45,'#140d38'],[0.8,'#3a1d6e'],[1,'#146c8a']],
           gTop:'#7de8ff', gBody:'#1e2452', gLine:'#141940', gDark:'#0a0d2a', gSpark:'#c9b6ff',
           plat:'#3d48a0', platTop:'#a8c8ff', platDark:'#1d2260', spike:'#ff5d9a', spikeDark:'#7a1f4a', accent:'#c9b6ff' },
  abyss: { sky:[[0,'#12050f'],[0.4,'#3a0f2a'],[0.78,'#7a1f4a'],[1,'#ff5a6e']],
           gTop:'#c96b8a', gBody:'#3a1626', gLine:'#2a0f1c', gDark:'#170811', gSpark:'#ff9bb8',
           plat:'#6e2448', platTop:'#ff9bb8', platDark:'#3a1228', spike:'#ff4d6d', spikeDark:'#6e1430', accent:'#ff9bb8' },
  aqua: { sky:[[0,'#021222'],[0.42,'#063a52'],[0.78,'#0e7a8c'],[1,'#4fc8bc']],
           gTop:'#4fd8c8', gBody:'#0d3a4c', gLine:'#0a2a38', gDark:'#061a26', gSpark:'#9ff5e6',
           plat:'#1d7a8a', platTop:'#7fe8dc', platDark:'#0b3542', spike:'#ff7a6b', spikeDark:'#7a1f2b', accent:'#7ff0e0' },
  clock: { sky:[[0,'#170e07'],[0.42,'#382210'],[0.78,'#7a4a1c'],[1,'#d99a3c']],
           gTop:'#e0a84a', gBody:'#3a2412', gLine:'#2a1a0c', gDark:'#170d06', gSpark:'#ffe0a0',
           plat:'#7a4a1c', platTop:'#ffd27a', platDark:'#3a2412', spike:'#ff6b4a', spikeDark:'#7a2018', accent:'#ffd166' },
  mirror: { sky:[[0,'#0a1220'],[0.42,'#1c2c44'],[0.78,'#5a7a9a'],[1,'#d0e8ff']],
           gTop:'#c8e4f8', gBody:'#2a425e', gLine:'#1e3048', gDark:'#101c2e', gSpark:'#ffffff',
           plat:'#4a6a90', platTop:'#e0f4ff', platDark:'#22364e', spike:'#ff5d8a', spikeDark:'#7a1f45', accent:'#cfeaff' },
  volt: { sky:[[0,'#070816'],[0.42,'#141436'],[0.78,'#2a1e5e'],[1,'#5a3aa0']],
           gTop:'#a99bff', gBody:'#1e1a44', gLine:'#151236', gDark:'#0a0820', gSpark:'#fff36b',
           plat:'#3a2e7a', platTop:'#c9b8ff', platDark:'#1a1440', spike:'#ffe14d', spikeDark:'#7a5a12', accent:'#ffe14d' },
  wind: { sky:[[0,'#0a2a44'],[0.42,'#1e6a8c'],[0.78,'#7ac4c8'],[1,'#e6f4c8']],
           gTop:'#a8d878', gBody:'#4a6a3a', gLine:'#37522c', gDark:'#1e2e1a', gSpark:'#f4ffd0',
           plat:'#5a7a4a', platTop:'#d4f0a8', platDark:'#2e4426', spike:'#ff6b6b', spikeDark:'#7a1f2b', accent:'#dff6a8' },
  magma: { sky:[[0,'#120404'],[0.42,'#2e0a06'],[0.78,'#7a1c08'],[1,'#ff6a1a']],
           gTop:'#ff8a3d', gBody:'#2a1614', gLine:'#1e0f0e', gDark:'#100706', gSpark:'#ffd23f',
           plat:'#5a2418', platTop:'#ffb066', platDark:'#2a120e', spike:'#ffcf3d', spikeDark:'#8a3a0c', accent:'#ff7a2a' },
  library: { sky:[[0,'#140c06'],[0.42,'#2c1a0e'],[0.78,'#52301a'],[1,'#a06a34']],
           gTop:'#b07a40', gBody:'#3c2414', gLine:'#2c1a0e', gDark:'#170d07', gSpark:'#ffe3a8',
           plat:'#6a4222', platTop:'#e8b878', platDark:'#301c0e', spike:'#d94a3a', spikeDark:'#6a1f18', accent:'#ffd28a' },
  synth: { sky:[[0,'#0a0418'],[0.42,'#2a0a4a'],[0.78,'#7a1a8a'],[1,'#22d8e8']],
           gTop:'#ff5df0', gBody:'#1a0c34', gLine:'#120826', gDark:'#080414', gSpark:'#3df5ff',
           plat:'#3a1a6e', platTop:'#f0a6ff', platDark:'#180a36', spike:'#ff3df0', spikeDark:'#6a1a6e', accent:'#3df5ff' },
  orbit: { sky:[[0,'#02030c'],[0.42,'#0a1030'],[0.78,'#1a2c5e'],[1,'#2a6a9a']],
           gTop:'#9ab8e8', gBody:'#1e2a4e', gLine:'#141c3a', gDark:'#0a1024', gSpark:'#bfe4ff',
           plat:'#3a4a80', platTop:'#c0d8ff', platDark:'#1a2448', spike:'#ff5d9a', spikeDark:'#7a1f4a', accent:'#8fd8ff' },
  finale: { sky:[[0,'#0c0206'],[0.4,'#2a040a'],[0.78,'#7a0a14'],[1,'#ff3a2a']],
           gTop:'#ff4a3a', gBody:'#2a0c10', gLine:'#1c070a', gDark:'#0e0304', gSpark:'#ffd166',
           plat:'#6a1a1a', platTop:'#ff9a7a', platDark:'#2e0a0a', spike:'#ffe066', spikeDark:'#8a5a0c', accent:'#ffe066' },
};
function shade(hex, amt){
  const n = parseInt(hex.slice(1),16);
  let r=(n>>16)&255, g=(n>>8)&255, b=n&255;
  r = clamp(Math.round(r + 255*amt),0,255); g = clamp(Math.round(g + 255*amt),0,255); b = clamp(Math.round(b + 255*amt),0,255);
  return 'rgb('+r+','+g+','+b+')';
}
/* pre-derived shade colours so drawing code never calls shade() per frame */
for(const k in BG_ART){ const a = BG_ART[k]; a.gTop2 = shade(a.gTop, -0.28); a.gBody2 = shade(a.gBody, -0.32); }

/* glow sprites — 64px radial-gradient blobs drawn with drawImage instead of per-frame shadowBlur / radial gradients */
const GLOW_RGB = { white:[255,255,255], cyan:[125,249,255], gold:[255,220,90], red:[255,70,50], purple:[199,125,255], orange:[255,150,60], sun:[255,238,170] };
const GLOWS = {};
function getGlow(key){
  let c = GLOWS[key]; if(c) return c;
  const rgb = GLOW_RGB[key] || GLOW_RGB.white;
  c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g2 = c.getContext('2d');
  const grd = g2.createRadialGradient(32,32,0, 32,32,32);
  grd.addColorStop(0, 'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',1)');
  grd.addColorStop(0.45, 'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',.55)');
  grd.addColorStop(1, 'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+',0)');
  g2.fillStyle = grd; g2.fillRect(0,0,64,64);
  GLOWS[key] = c; return c;
}
function drawGlow(x, y, r, key, alpha){
  if(alpha == null) alpha = 1;
  if(alpha <= 0.01 || r <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha > 1 ? 1 : alpha;
  ctx.drawImage(getGlow(key), x - r, y - r, r*2, r*2);
  ctx.restore();
}

let bgCvCache = {}, bgAnimData = {}, flashGrad = null, titleVigGrad = null;
let spriteCache = {};   // HUD panel / number / button / logo / card sprites baked once at device resolution
const _mctx = document.createElement('canvas').getContext('2d');
function makeSprite(wCss, hCss, drawFn){
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(wCss*DPR)); c.height = Math.max(1, Math.ceil(hCss*DPR));
  const g = c.getContext('2d');
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  try{ drawFn(g); }catch(e){}
  c._wc = wCss; c._hc = hCss;
  return c;
}
function blit(sp, x, y){ ctx.drawImage(sp, x, y, sp._wc, sp._hc); }
function invalidateRenderCaches(){
  bgCvCache = {}; bgAnimData = {}; spriteCache = {};
  flashGrad = null; titleVigGrad = null;
}

/* static backdrop primitives — run once per theme when baking, never per frame */
function hills(off, baseY, amp, step, col, seed, alpha){
  ctx.save(); ctx.globalAlpha = alpha==null?1:alpha; ctx.fillStyle = col;
  const k0 = Math.floor((off - 220)/step);
  for(let k=k0; k*step - off < W + 220; k++){
    const cx = k*step - off + step*0.5 + (hash(k+seed)-0.5)*step*0.3;
    const rx = step*(0.6 + hash(k*1.7+seed)*0.45);
    const ry = amp*(0.5 + hash(k*2.3+seed+3)*0.75);
    ctx.beginPath(); ctx.ellipse(cx, baseY + amp*0.5, rx, ry, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function skyline(off, baseY, col, alpha, seed, step, hMin, hMax, winCol){
  ctx.save(); ctx.globalAlpha = alpha==null?1:alpha;
  const k0 = Math.floor((off - 220)/step);
  for(let k=k0; k*step - off < W + 220; k++){
    const x = k*step - off, w = step*(0.58 + hash(k*3.1+seed)*0.36);
    const h = hMin + (hMax-hMin)*hash(k*1.9+seed+5);
    ctx.fillStyle = col;
    ctx.fillRect(x, baseY - h, w, H - baseY + h + 100);
    if(hash(k+seed+9) > 0.55){
      ctx.beginPath(); ctx.moveTo(x, baseY-h+1); ctx.lineTo(x+w/2, baseY-h-w*0.3); ctx.lineTo(x+w, baseY-h+1); ctx.closePath(); ctx.fill();
    }
    if(winCol){
      ctx.fillStyle = winCol;
      for(let wy = baseY - h + 12; wy < baseY + 60; wy += 20){
        for(let wx = x + 5; wx < x + w - 6; wx += 14){
          if(hash(wx*0.37 + wy*0.71 + k*1.3) > 0.68) ctx.fillRect(wx, wy, 5, 8);
        }
      }
    }
  }
  ctx.restore();
}
function clouds(off, yBase, col, alpha, seed){
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = col;
  const step = 330; const k0 = Math.floor((off-320)/step);
  for(let k=k0; k*step-off < W+320; k++){
    const x = k*step - off + hash(k+seed)*130;
    const y = yBase + (hash(k*2.2+seed)-0.5)*H*0.14;
    const s = 0.55 + hash(k*3.3+seed)*0.8;
    ctx.beginPath(); ctx.ellipse(x, y, 64*s, 22*s, 0, 0, TAU); ctx.ellipse(x+36*s, y-12*s, 44*s, 24*s, 0, 0, TAU); ctx.ellipse(x-36*s, y-4*s, 40*s, 18*s, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function pillars(off, baseY, col, alpha, seed, step, wMin, wMax){
  ctx.save(); ctx.globalAlpha = alpha==null?1:alpha; ctx.fillStyle = col;
  const k0 = Math.floor((off-200)/step);
  for(let k=k0; k*step-off < W+200; k++){
    const x = k*step - off + (hash(k+seed)-0.5)*step*0.4;
    const w = wMin + hash(k*2.1+seed)*(wMax-wMin);
    const h = H*0.26 + hash(k*1.4+seed+2)*H*0.3;
    ctx.fillRect(x, baseY - h, w, h + 300);
    ctx.fillRect(x-8, baseY - h - 10, w+16, 14);
    ctx.fillRect(x-6, baseY - 4, w+12, 12);
  }
  ctx.restore();
}
function stalactites(off, col, alpha, seed){
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = col;
  const step = 150; const k0 = Math.floor((off-200)/step);
  for(let k=k0; k*step-off < W+200; k++){
    const x = k*step - off + hash(k+seed)*70;
    const len = 60 + hash(k*2.7+seed)*150; const w = 30 + hash(k*1.3+seed)*44;
    ctx.beginPath(); ctx.moveTo(x-w/2, 0); ctx.lineTo(x+w/2, 0); ctx.lineTo(x, len); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function crystalsFar(off, py){
  ctx.save();
  const step = 340; const k0 = Math.floor((off-260)/step);
  for(let k=k0; k*step-off < W+260; k++){
    const x = k*step - off + hash(k+5)*140;
    const h = H*0.22 + hash(k*2.4+5)*H*0.3;
    const w = 40 + hash(k*1.6+5)*50;
    ctx.globalAlpha = 0.26;
    const g = ctx.createLinearGradient(0, H-h, 0, H); g.addColorStop(0,'#9df6ff'); g.addColorStop(1,'rgba(30,120,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x-w/2, H); ctx.lineTo(x-w*0.2, H-h+26); ctx.lineTo(x, H-h); ctx.lineTo(x+w*0.24, H-h+30); ctx.lineTo(x+w/2, H); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.55; ctx.strokeStyle = 'rgba(160,250,255,.55)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
}
function sparkles(t, n){
  for(let i=0;i<n;i++){
    const x = hash(i*3.7 + Math.floor(t*0.1 + i)*0.013) * W;
    const base = hash(i*7.7);
    const y = H*0.2 + ((base*H*0.6 + t*14*(0.4+hash(i))) % (H*0.72));
    const a = 0.22 + 0.34*(0.5+0.5*Math.sin(t*3+i));
    ctx.fillStyle = 'rgba(255,255,255,'+a+')';
    ctx.beginPath(); ctx.arc(x, y, 1.5+hash(i*2.3)*2, 0, TAU); ctx.fill();
  }
}

/* Bake every static backdrop layer of a theme into one offscreen canvas at full device
   resolution (W·DPR × H·DPR). Per frame we blit it 1:1 in device pixels (no resampling)
   + draw a handful of cheap animated atoms (fewer of them on touch devices). */
function bakeBGVector(th){
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(W*DPR)); off.height = Math.max(1, Math.round(H*DPR));
  const oc = off.getContext('2d');
  const saved = ctx; ctx = oc;
  try{
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const g = BG_ART[th] || BG_ART.candy;
    const grad = ctx.createLinearGradient(0,0,0,H);
    for(const s of g.sky) grad.addColorStop(s[0], s[1]);
    ctx.fillStyle = grad; ctx.fillRect(0,0,W,H);
    const M = Math.min(W,H);
    const anim = { kind: th };
    if(th === 'candy'){
      const sx = W*0.84, sy = H*0.14, rad = M*0.36;
      const sg = ctx.createRadialGradient(sx,sy,4, sx,sy,rad);
      sg.addColorStop(0,'rgba(255,252,214,.95)'); sg.addColorStop(.22,'rgba(255,236,150,.6)'); sg.addColorStop(1,'rgba(255,220,120,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx,sy,rad,0,TAU); ctx.fill();
      ctx.fillStyle = '#fff8d2'; ctx.beginPath(); ctx.arc(sx,sy,M*0.07,0,TAU); ctx.fill();
      clouds(0, H*0.22, '#ffffff', 0.5, 3);
      hills(0, H*0.6, H*0.16, 380, '#53c9cf', 4, 0.85);
      pillars(0, H*0.74, '#2ba4b8', 0.9, 12, 470, 60, 200);
      hills(0, H*0.87, H*0.145, 300, '#1f8ea0', 17, 1);
      sparkles(0, 16);
      anim.clouds = [];
      for(let i=0;i<5;i++) anim.clouds.push({ x: hash(i*4.7+1)*W, y: H*(0.05+hash(i*2.3+7)*0.22), s: 0.55+hash(i*1.9+2)*0.7, sp: 5+hash(i*3.1+4)*9 });
    } else if(th === 'purple'){
      for(let i=0;i<40;i++){ const x = hash(i*3.3)*W; const y = hash(i*7.1)*H*0.5; ctx.fillStyle = 'rgba(255,245,220,'+(0.25+0.45*hash(i*2.2))+')'; ctx.fillRect(x, y, 2.5, 2.5); }
      const mx = W*0.78, my = H*0.15, mr = M*0.11;
      const mg = ctx.createRadialGradient(mx,my,mr*0.4, mx,my,mr*3.4); mg.addColorStop(0,'rgba(255,238,190,.55)'); mg.addColorStop(1,'rgba(255,238,190,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx,my,mr*3.4,0,TAU); ctx.fill();
      ctx.fillStyle = '#ffeec2'; ctx.beginPath(); ctx.arc(mx,my,mr,0,TAU); ctx.fill();
      ctx.fillStyle = 'rgba(210,170,120,.4)'; ctx.beginPath(); ctx.arc(mx-mr*0.3,my-mr*0.2,mr*0.22,0,TAU); ctx.fill(); ctx.beginPath(); ctx.arc(mx+mr*0.3,my+mr*0.25,mr*0.16,0,TAU); ctx.fill(); ctx.beginPath(); ctx.arc(mx+mr*0.1,my-mr*0.45,mr*0.1,0,TAU); ctx.fill();
      hills(0, H*0.66, H*0.14, 420, '#2a1650', 7, 0.9);
      skyline(0, H*0.78, '#1d0f3a', 0.95, 21, 96, 40, 150);
      hills(0, H*0.9, H*0.13, 320, '#140a2a', 31, 1);
      anim.fire = [];
      for(let i=0;i<10;i++) anim.fire.push({ x: hash(i*5.1)*W, y: H*0.3+hash(i*3.7)*H*0.42, r: 3+hash(i)*2.5, ph: i*1.7, sp: 1.4+hash(i*2.9)*1.2, amp: 8+hash(i*1.3)*10 });
    } else if(th === 'cavern'){
      crystalsFar(0, 0);
      stalactites(0, '#071d2c', 0.95, 5);
      hills(0, H*0.86, H*0.2, 360, '#0b2a3c', 13, 0.95);
      anim.motes = [];
      for(let i=0;i<14;i++) anim.motes.push({ x: hash(i*4.3)*W, y: hash(i*6.7)*H*0.9, r: 2.5+hash(i)*2.5, ph: i*1.7, sp: 2.0+hash(i*3.7)*1.4, dy: 4+hash(i*5.3)*8 });
    } else if(th === 'night'){
      anim.twinkle = [];
      for(let i=0;i<56;i++) anim.twinkle.push({ x: hash(i*3.3)*W, y: hash(i*7.1)*H*0.62, ph: i*1.3, sp: 1.2+hash(i*2.9)*1.0, a: 0.22+0.55*hash(i*2.2) });
      const mx = W*0.8, my = H*0.15, mr = M*0.085;
      const mg = ctx.createRadialGradient(mx,my,mr*0.5, mx,my,mr*3.2); mg.addColorStop(0,'rgba(200,210,255,.35)'); mg.addColorStop(1,'rgba(200,210,255,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx,my,mr*3.2,0,TAU); ctx.fill();
      ctx.fillStyle = '#eef1ff'; ctx.beginPath(); ctx.arc(mx,my,mr,0,TAU); ctx.fill();
      ctx.fillStyle = BG_ART.night.sky[0][1]; ctx.beginPath(); ctx.arc(mx+mr*0.42,my-mr*0.22,mr*0.86,0,TAU); ctx.fill();
      for(let i=0;i<3;i++){
        const ay = H*0.3 + i*H*0.05;
        const grd = ctx.createLinearGradient(0,ay-H*0.08,0,ay+H*0.08);
        grd.addColorStop(0,'rgba(120,220,255,0)'); grd.addColorStop(0.5, i%2 ? 'rgba(170,120,255,1)' : 'rgba(90,220,200,1)'); grd.addColorStop(1,'rgba(120,220,255,0)');
        ctx.save(); ctx.globalAlpha = 0.11+0.04*i; ctx.fillStyle = grd; ctx.beginPath(); ctx.moveTo(0, ay);
        for(let x=0;x<=W;x+=40){ ctx.lineTo(x, ay + Math.sin(x*0.008 + i*1.9)*H*0.045); }
        ctx.lineTo(W, ay+H*0.08); ctx.lineTo(0, ay+H*0.08); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      skyline(0, H*0.76, '#10143c', 0.95, 41, 82, 70, 240, 'rgba(255,214,120,.55)');
      hills(0, H*0.9, H*0.12, 300, '#0a0d2a', 53, 1);
    } else if(th === 'hell'){
      const gy = H*0.78;
      const gl = ctx.createLinearGradient(0, gy - H*0.3, 0, gy + H*0.1);
      gl.addColorStop(0,'rgba(255,120,40,0)'); gl.addColorStop(1,'rgba(255,150,50,.55)');
      ctx.fillStyle = gl; ctx.fillRect(0, gy - H*0.3, W, H*0.4);
      skyline(0, H*0.82, '#1c0508', 0.95, 61, 110, 90, 280);
      hills(0, H*0.93, H*0.1, 320, '#120305', 67, 1);
      anim.embers = [];
      for(let i=0;i<26;i++) anim.embers.push({ sp: 0.3+hash(i*1.9), y: hash(i*7.3)*H*1.2, x: hash(i*3.1)*W*1.3, ph: i*1.3, r: 1.6+hash(i*2.3)*2.4, a: 0.3+0.45*hash(i*4.1), gold: i%3===0 });
    } else if(th === 'aqua'){
      for(let i=0;i<5;i++){ const x = W*(0.10 + i*0.19), w = 40 + hash(i)*20;
        const g2 = ctx.createLinearGradient(0,0,0,H*0.85); g2.addColorStop(0,'rgba(150,255,240,.26)'); g2.addColorStop(1,'rgba(150,255,240,0)');
        ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x+w,0); ctx.lineTo(x+w*2.4+90, H*0.85); ctx.lineTo(x-w*0.3+60, H*0.85); ctx.closePath(); ctx.fill(); }
      hills(0, H*0.74, H*0.10, 300, '#0b3e50', 71, 0.85);
      for(let i=0;i<10;i++){ const x = hash(i*4.1+9)*W, hh = H*(0.12+hash(i*2.3)*0.16), base = H*0.86;
        ctx.strokeStyle = i%2 ? '#0e5a66' : '#0a4452'; ctx.lineWidth = 5 + hash(i)*4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x + Math.sin(i)*18, base - hh*0.6, x + Math.sin(i*1.7)*26, base - hh); ctx.stroke(); }
      skyline(0, H*0.82, 'rgba(10,60,74,.55)', 0.5, 79, 170, 40, 120);
      hills(0, H*0.90, H*0.12, 340, '#062a38', 77, 1);
      sparkles(0, 12);
    } else if(th === 'clock'){
      const cx0 = W*0.78, cy0 = H*0.30, rr0 = Math.min(W,H)*0.24;
      const cg = ctx.createRadialGradient(cx0, cy0, rr0*0.1, cx0, cy0, rr0); cg.addColorStop(0,'rgba(255,220,150,.32)'); cg.addColorStop(1,'rgba(255,200,120,.05)');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx0, cy0, rr0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,140,.55)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx0, cy0, rr0, 0, TAU); ctx.stroke();
      ctx.lineWidth = 2.4; for(let i=0;i<12;i++){ const a = i*TAU/12; ctx.beginPath(); ctx.moveTo(cx0+Math.cos(a)*rr0*0.82, cy0+Math.sin(a)*rr0*0.82); ctx.lineTo(cx0+Math.cos(a)*rr0*0.94, cy0+Math.sin(a)*rr0*0.94); ctx.stroke(); }
      ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx0,cy0); ctx.lineTo(cx0 + rr0*0.40, cy0 - rr0*0.30); ctx.moveTo(cx0,cy0); ctx.lineTo(cx0 - rr0*0.52, cy0 - rr0*0.22); ctx.stroke();
      for(let gi=0; gi<4; gi++){
        const gx = W*(0.08 + gi*0.26) + (gi%2)*40, gyy = H*(0.34 + (gi%2)*0.14), R = Math.min(W,H)*(0.11 + hash(gi*3.1)*0.07), teeth = 12;
        ctx.fillStyle = gi%2 ? 'rgba(24,14,6,.82)' : 'rgba(42,26,12,.78)';
        ctx.beginPath();
        for(let k=0;k<teeth*2;k++){ const a = k*Math.PI/teeth, rad = k%2 ? R : R*1.16; ctx.lineTo(gx + Math.cos(a)*rad, gyy + Math.sin(a)*rad); }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(90,58,24,.85)'; ctx.beginPath(); ctx.arc(gx, gyy, R*0.34, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(20,12,6,.9)'; ctx.beginPath(); ctx.arc(gx, gyy, R*0.13, 0, TAU); ctx.fill();
      }
      pillars(0, H*0.80, '#24160a', 0.7, 91, 270, 34, 70);
      hills(0, H*0.89, H*0.10, 300, '#1a0f06', 93, 1);
    } else if(th === 'mirror'){
      for(let i=0;i<7;i++){ const x = W*(-0.02 + i*0.15), mw = W*0.10, mh = H*(0.26 + (i%2)*0.10), y0 = H*(0.16 + (i%3)*0.04);
        ctx.fillStyle = 'rgba(150,190,230,.15)'; ctx.fillRect(x, y0, mw, mh);
        ctx.strokeStyle = 'rgba(220,240,255,.42)'; ctx.lineWidth = 3; ctx.strokeRect(x, y0, mw, mh);
        const sg = ctx.createLinearGradient(x, y0, x+mw, y0+mh); sg.addColorStop(0,'rgba(255,255,255,0)'); sg.addColorStop(0.45,'rgba(255,255,255,.22)'); sg.addColorStop(0.55,'rgba(255,255,255,0)');
        ctx.fillStyle = sg; ctx.fillRect(x, y0, mw, mh);
        ctx.fillStyle = 'rgba(190,220,250,.10)'; ctx.beginPath(); ctx.moveTo(x, y0+mh); ctx.lineTo(x+mw*0.7, y0+mh*0.25); ctx.lineTo(x+mw, y0+mh*0.25); ctx.lineTo(x+mw*0.3, y0+mh); ctx.closePath(); ctx.fill();
      }
      pillars(0, H*0.81, '#22344c', 0.78, 95, 300, 46, 84);
      hills(0, H*0.90, H*0.10, 320, '#162438', 97, 1);
      sparkles(0, 18);
    } else if(th === 'volt'){
      skyline(0, H*0.83, '#161338', 0.9, 101, 120, 60, 190, 'rgba(255,225,90,.35)');
      ctx.strokeStyle = 'rgba(90,80,150,.5)'; ctx.lineWidth = 3;
      for(let i=0;i<4;i++){ ctx.beginPath(); ctx.moveTo(-20, H*(0.08+i*0.05)); ctx.quadraticCurveTo(W*0.5, H*(0.26+i*0.06), W+20, H*(0.10+i*0.06)); ctx.stroke(); }
      for(const txy of [[W*0.16,0.60],[W*0.5,0.66],[W*0.84,0.58]]){
        const tx = txy[0], th0 = txy[1];
        ctx.fillStyle = '#1a1640'; ctx.fillRect(tx-10, H*th0, 20, H*0.26);
        for(let k=0;k<4;k++){ ctx.strokeStyle = 'rgba(190,175,255,.45)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(tx, H*th0 + 10 + k*12, 22-k*3, 5, 0, 0, TAU); ctx.stroke(); }
        ctx.fillStyle = 'rgba(255,225,90,.16)'; ctx.beginPath(); ctx.arc(tx, H*th0 - 8, 30, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,225,90,.75)'; ctx.beginPath(); ctx.arc(tx, H*th0 - 8, 8, 0, TAU); ctx.fill();
      }
      hills(0, H*0.91, H*0.09, 300, '#0a0820', 103, 1);
      sparkles(0, 14);
    } else if(th === 'wind'){
      clouds(0, H*0.20, '#ffffff', 0.5, 107);
      hills(0, H*0.66, H*0.16, 420, '#5e9aa0', 111, 0.7);
      pillars(0, H*0.83, '#3e6a5a', 0.85, 113, 420, 90, 220);
      hills(0, H*0.91, H*0.12, 320, '#2a4a3a', 115, 1);
      ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for(let i=0;i<7;i++){ const y = H*(0.12 + i*0.09); ctx.beginPath(); for(let x=0;x<=W;x+=30){ const yy = y + Math.sin(x*0.012 + i*1.3)*10; if(x===0) ctx.moveTo(x,yy); else ctx.lineTo(x,yy); } ctx.stroke(); }
    } else if(th === 'magma'){
      const gl = ctx.createLinearGradient(0, H*0.52, 0, H); gl.addColorStop(0,'rgba(255,110,30,0)'); gl.addColorStop(1,'rgba(255,130,40,.55)');
      ctx.fillStyle = gl; ctx.fillRect(0, H*0.52, W, H*0.48);
      stalactites(0, '#1a0a08', 0.95, 121);
      for(const lx of [W*0.22, W*0.68]){ const lg = ctx.createLinearGradient(0, 0, 0, H*0.8); lg.addColorStop(0,'rgba(255,170,60,0)'); lg.addColorStop(0.3,'rgba(255,140,50,.5)'); lg.addColorStop(1,'rgba(255,90,20,.85)'); ctx.fillStyle = lg; ctx.fillRect(lx-18, 0, 36, H*0.8); }
      hills(0, H*0.86, H*0.16, 380, '#1c0b09', 123, 0.95);
      hills(0, H*0.95, H*0.09, 300, '#0e0504', 127, 1);
    } else if(th === 'library'){
      for(let i=0;i<5;i++){ const x = W*(0.02 + i*0.205), sw = W*0.17, top = H*(0.10 + (i%2)*0.05), bot = H*0.86;
        ctx.fillStyle = 'rgba(26,15,8,.9)'; ctx.fillRect(x, top, sw, bot - top);
        for(let sy = top + 14; sy < bot - H*0.06; sy += H*0.075){
          ctx.fillStyle = 'rgba(10,6,3,.9)'; ctx.fillRect(x+5, sy + H*0.058, sw - 10, 5);
          for(let bx = x + 8; bx < x + sw - 12; bx += 9){ const bh = H*0.038 + hash(bx*1.7 + sy)*H*0.02; ctx.fillStyle = ['rgba(160,90,40,.55)','rgba(120,60,30,.6)','rgba(190,130,60,.45)','rgba(90,50,30,.6)','rgba(60,80,70,.45)'][((bx*7+sy)|0)%5]; ctx.fillRect(bx, sy + H*0.058 - bh, 6, bh); }
        }
      }
      for(let i=0;i<3;i++){ const lx = W*(0.25 + i*0.25), ly = H*0.14; const gg = ctx.createRadialGradient(lx, ly, 2, lx, ly, H*0.22); gg.addColorStop(0,'rgba(255,220,140,.5)'); gg.addColorStop(1,'rgba(255,220,140,0)'); ctx.fillStyle = gg; ctx.fillRect(lx-H*0.22, ly-H*0.22, H*0.44, H*0.44); }
      hills(0, H*0.90, H*0.08, 300, '#1a0f07', 131, 1);
    } else if(th === 'synth'){
      const hz = H*0.62, sx = W*0.5, sy = hz - H*0.14, sr = Math.min(W,H)*0.24;
      const sgr = ctx.createLinearGradient(0, sy - sr, 0, sy + sr); sgr.addColorStop(0,'rgba(255,220,120,.9)'); sgr.addColorStop(0.5,'rgba(255,90,190,.85)'); sgr.addColorStop(1,'rgba(120,40,200,.85)');
      ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.clip(); ctx.fillStyle = sgr; ctx.fillRect(sx-sr, sy-sr, sr*2, sr*2);
      ctx.fillStyle = 'rgba(20,8,44,.95)'; for(let k=0;k<6;k++){ ctx.fillRect(sx-sr, sy + sr*0.12 + k*sr*0.16, sr*2, sr*0.04 + k*1.2); } ctx.restore();
      skyline(0, hz + 2, '#140a2e', 0.95, 137, 92, 40, 150, 'rgba(255,90,230,.5)');
      ctx.strokeStyle = 'rgba(61,245,255,.32)'; ctx.lineWidth = 1.6;
      for(let i=0;i<10;i++){ const y = hz + (H - hz) * Math.pow(i/9, 1.8) * 1.05; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      for(let i=-8;i<=8;i++){ ctx.beginPath(); ctx.moveTo(W/2 + i*W*0.07, hz); ctx.lineTo(W/2 + i*W*0.30, H); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,60,230,.10)'; ctx.fillRect(0, hz, W, H-hz);
    } else if(th === 'orbit'){
      for(let i=0;i<70;i++){ const x = hash(i*3.3)*W, y = hash(i*7.1)*H*0.8; ctx.fillStyle = 'rgba(230,242,255,' + (0.25+0.55*hash(i*2.2)) + ')'; ctx.fillRect(x, y, 2, 2); }
      const px0 = W*0.2, py0 = H*0.42, pr = Math.min(W,H)*0.20;
      const pg = ctx.createRadialGradient(px0 - pr*0.4, py0 - pr*0.4, pr*0.1, px0, py0, pr); pg.addColorStop(0,'rgba(120,220,255,.85)'); pg.addColorStop(0.6,'rgba(40,110,200,.6)'); pg.addColorStop(1,'rgba(10,30,80,.1)');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px0, py0, pr, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(140,220,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px0, py0, pr*1.7, pr*0.42, -0.35, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(16,26,52,.9)'; ctx.fillRect(0, H*0.80, W, H*0.20); ctx.fillRect(0, 0, W, H*0.07);
      ctx.strokeStyle = 'rgba(140,200,255,.25)'; ctx.lineWidth = 2;
      for(let x=0;x<W;x+=110){ ctx.beginPath(); ctx.moveTo(x, H*0.07); ctx.lineTo(x+55, H*0.80); ctx.stroke(); }
      hills(0, H*0.90, H*0.08, 340, '#0c1430', 141, 1);
    } else if(th === 'finale'){
      for(let i=0;i<4;i++){ const x = W*(0.15 + i*0.24); const g2 = ctx.createLinearGradient(0,0,0,H*0.9); g2.addColorStop(0,'rgba(255,70,50,.26)'); g2.addColorStop(1,'rgba(255,70,50,0)'); ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(x-20,0); ctx.lineTo(x+20,0); ctx.lineTo(x + 130 + i*30, H*0.9); ctx.lineTo(x - 130 - i*20, H*0.9); ctx.closePath(); ctx.fill(); }
      const cx0 = W*0.5, cy0 = H*0.36, sr = Math.min(W,H)*0.17;
      ctx.fillStyle = 'rgba(18,4,6,.88)'; ctx.beginPath(); ctx.arc(cx0, cy0, sr, 0, TAU); ctx.fill(); ctx.fillRect(cx0 - sr*0.62, cy0 + sr*0.45, sr*1.24, sr*0.7);
      ctx.fillStyle = 'rgba(255,60,40,.55)'; ctx.beginPath(); ctx.arc(cx0 - sr*0.38, cy0 - sr*0.05, sr*0.24, 0, TAU); ctx.arc(cx0 + sr*0.38, cy0 - sr*0.05, sr*0.24, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,60,40,.35)'; for(let k=-1;k<=1;k++) ctx.fillRect(cx0 + k*sr*0.24 - 2, cy0 + sr*0.42, sr*0.10, sr*0.34);
      skyline(0, H*0.84, '#1c0408', 0.95, 147, 100, 80, 240);
      hills(0, H*0.93, H*0.10, 300, '#0c0204', 149, 1);
      ctx.save(); ctx.globalAlpha = 0.20; for(let x=-40; x<W+40; x+=44){ ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.moveTo(x, H*0.80); ctx.lineTo(x+22, H*0.80); ctx.lineTo(x+42, H*0.86); ctx.lineTo(x+20, H*0.86); ctx.closePath(); ctx.fill(); } ctx.restore();
    }
  } finally { ctx = saved; }
  return off;
}

/* ── 고퀄 배경 일러스트(assets/bg_N.jpg) 로더 & 베이크 ───────────────────────── */
const BG_IMG_SRC = { candy:'assets/bg_1.jpg', purple:'assets/bg_2.jpg', cavern:'assets/bg_3.jpg', night:'assets/bg_4.jpg', hell:'assets/bg_5.jpg',
  ice:'assets/bg_6.jpg', cyber:'assets/bg_7.jpg', desert:'assets/bg_8.jpg', space:'assets/bg_9.jpg', abyss:'assets/bg_10.jpg',
  aqua:'assets/bg_11.jpg', clock:'assets/bg_12.jpg', mirror:'assets/bg_13.jpg', volt:'assets/bg_14.jpg', wind:'assets/bg_15.jpg',
  magma:'assets/bg_16.jpg', library:'assets/bg_17.jpg', synth:'assets/bg_18.jpg', orbit:'assets/bg_19.jpg', finale:'assets/bg_20.jpg' };
const BG_IMGS = {};
const BG_VEIL = { candy:0.13, purple:0.10, cavern:0.07, night:0.05, hell:0.03, ice:0.08, cyber:0.06, desert:0.07, space:0.05, abyss:0.08,
  aqua:0.07, clock:0.06, mirror:0.05, volt:0.05, wind:0.05, magma:0.04, library:0.05, synth:0.05, orbit:0.05, finale:0.05 };
function loadBgArt(){
  for(const k in BG_IMG_SRC){
    try{
      const im = new Image();
      im.onload = ()=>{ BG_IMGS[k] = im; delete bgCvCache[k]; if(k === 'hell') delete bgCvCache['title']; for(const sk in spriteCache){ if(sk.indexOf('card|') === 0 || sk.indexOf('mapnode|') === 0) delete spriteCache[sk]; } };
      im.src = new URL(BG_IMG_SRC[k], document.baseURI).href;
    }catch(e){}
  }
}
function drawCoverImage(g, img, horizonRatio, groundY){
  const iw = img.naturalWidth || img.width || 1280, ih = img.naturalHeight || img.height || 720;
  const sc = Math.max(W/iw, H/ih);
  const dw = iw*sc, dh = ih*sc;
  const ox = clamp((W - dw)/2, W - dw, 0);
  const oy = clamp(groundY - dh*horizonRatio, H - dh, 0);
  g.drawImage(img, ox, oy, dw, dh);
}
function paintVignette(g, strength){
  const gr = g.createRadialGradient(W/2, H/2, Math.min(W,H)*0.30, W/2, H/2, Math.hypot(W,H)*0.58);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(0.62, 'rgba(0,0,0,'+(strength*0.32).toFixed(3)+')');
  gr.addColorStop(1, 'rgba(0,0,0,'+strength+')');
  g.fillStyle = gr; g.fillRect(0,0,W,H);
}
function paintReadabilityOverlays(g, th){
  const veil = BG_VEIL[th] || 0.1;
  g.fillStyle = 'rgba(8,6,26,'+veil+')'; g.fillRect(0,0,W,H);
  const tg = g.createLinearGradient(0,0,0,H*0.24);
  tg.addColorStop(0,'rgba(4,2,12,.38)'); tg.addColorStop(1,'rgba(4,2,12,0)');
  g.fillStyle = tg; g.fillRect(0,0,W,H*0.24);
  const bg = g.createLinearGradient(0,H*0.52,0,H);
  bg.addColorStop(0,'rgba(4,2,12,0)'); bg.addColorStop(0.55,'rgba(4,2,12,.30)'); bg.addColorStop(1,'rgba(4,2,12,.66)');
  g.fillStyle = bg; g.fillRect(0,H*0.52,W,H*0.48);
  paintVignette(g, 0.5);
}
function bakeBG(th){
  const img = BG_IMGS[th];
  if(img && img.complete && img.naturalWidth){
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(W*DPR)); off.height = Math.max(1, Math.round(H*DPR));
    const oc = off.getContext('2d');
    const saved = ctx; ctx = oc;
    try{
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      drawCoverImage(ctx, img, 0.70, H * (W/H >= 1 ? 0.76 : 0.64));
      paintReadabilityOverlays(ctx, th);
    } finally { ctx = saved; }
    for(const k in bgCvCache){ if(k !== th && k !== 'title') delete bgCvCache[k]; }
    bgCvCache[th] = off;
    if(!bgAnimData[th]) bgAnimData[th] = buildAnim(th);
    return off;
  }
  const off = bakeBGVector(th);
  bgCvCache[th] = off;
  if(!bgAnimData[th]) bgAnimData[th] = buildAnim(th);
  return off;
}
function bakeTitleBG(){
  const img = BG_IMGS.hell;
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(W*DPR)); off.height = Math.max(1, Math.round(H*DPR));
  const oc = off.getContext('2d');
  const saved = ctx; ctx = oc;
  try{
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if(img && img.complete && img.naturalWidth){
      drawCoverImage(ctx, img, 0.66, H * (W/H >= 1 ? 0.86 : 0.78));
    } else {
      ctx.fillStyle = '#1a0508'; ctx.fillRect(0,0,W,H);
    }
    const tg = ctx.createLinearGradient(0,0,0,H*0.34);
    tg.addColorStop(0,'rgba(6,2,10,.78)'); tg.addColorStop(1,'rgba(6,2,10,0)');
    ctx.fillStyle = tg; ctx.fillRect(0,0,W,H*0.34);
    const bg = ctx.createLinearGradient(0,H*0.42,0,H);
    bg.addColorStop(0,'rgba(6,2,10,0)'); bg.addColorStop(0.62,'rgba(6,2,10,.55)'); bg.addColorStop(1,'rgba(4,1,8,.92)');
    ctx.fillStyle = bg; ctx.fillRect(0,H*0.42,W,H*0.58);
    const cg = ctx.createRadialGradient(W/2, H*0.26, 4, W/2, H*0.26, Math.max(W,H)*0.42);
    cg.addColorStop(0,'rgba(255,150,60,.22)'); cg.addColorStop(1,'rgba(255,150,60,0)');
    ctx.fillStyle = cg; ctx.fillRect(0,0,W,H);
    paintVignette(ctx, 0.62);
  } finally { ctx = saved; }
  bgCvCache.title = off;
  if(!bgAnimData.title) bgAnimData.title = buildAnim('hell');
  return off;
}
function buildAnim(th){
  const anim = { kind: th };
  if(th === 'candy'){
    anim.fireflies = [];
    for(let i=0;i<14;i++) anim.fireflies.push({ x: hash(i*4.3+2)*W, y: H*(0.16+hash(i*6.1+3)*0.5), ph: i*1.9, sp: 0.6+hash(i*1.7)*0.8, amp: 14+hash(i*2.3)*24, r: 1.5+hash(i*3.1)*1.8, a: 0.28+hash(i*5.3)*0.36 });
    anim.petals = [];
    for(let i=0;i<7;i++) anim.petals.push({ x: hash(i*5.7)*W, y: hash(i*2.9)*H*0.6, sp: 9+hash(i*3.3)*12, ph: i*2.1, r: 2+hash(i*1.1)*2 });
  } else if(th === 'purple'){
    anim.mist = [];
    for(let i=0;i<4;i++) anim.mist.push({ x: hash(i*6.1)*W, y: H*(0.5+hash(i*3.7)*0.26), w: W*(0.3+hash(i*2.2)*0.3), h: H*0.045, sp: 8+hash(i*1.9)*10, a: 0.09+hash(i*4.1)*0.07 });
    anim.motes = [];
    for(let i=0;i<14;i++) anim.motes.push({ x: hash(i*4.7)*W, y: H*(0.18+hash(i*8.3)*0.55), ph: i*1.7, sp: 1.1+hash(i*3.1)*0.9, dy: 5+hash(i*2.3)*7, r: 1.6+hash(i*5.9)*2, col: i%3===0 ? '190,150,255' : '255,190,120' });
  } else if(th === 'cavern'){
    anim.motes = [];
    for(let i=0;i<18;i++) anim.motes.push({ x: hash(i*4.3)*W, y: hash(i*6.7)*H*0.9, r: 1.8+hash(i)*2.6, ph: i*1.7, sp: 1.8+hash(i*3.7)*1.5, dy: 5+hash(i*5.3)*9, col: '125,249,255' });
    anim.glints = [];
    for(let i=0;i<6;i++) anim.glints.push({ x: hash(i*7.7+1)*W, y: H*(0.22+hash(i*4.1)*0.5), ph: i*2.3, sp: 1.4+hash(i*2.9), s: 5+hash(i*1.3)*6 });
  } else if(th === 'night'){
    anim.twinkle = [];
    for(let i=0;i<26;i++) anim.twinkle.push({ x: hash(i*3.3)*W, y: hash(i*7.1)*H*0.52, ph: i*1.3, sp: 1.2+hash(i*2.9)*1.4, a: 0.25+0.55*hash(i*2.2), big: i%6===0 });
    anim.shoot = { next: 2.6, t: -1, x: 0, y: 0 };
    anim.fireflies = [];
    for(let i=0;i<10;i++) anim.fireflies.push({ x: hash(i*5.1+9)*W, y: H*(0.48+hash(i*3.3)*0.3), ph: i*1.3, sp: 0.5+hash(i*2.7)*0.6, amp: 16+hash(i*4.1)*22, r: 1.5+hash(i*1.9)*1.5, a: 0.26+hash(i*6.3)*0.34 });
  } else if(th === 'hell'){
    anim.embers = [];
    for(let i=0;i<26;i++) anim.embers.push({ sp: 0.3+hash(i*1.9), y: hash(i*7.3)*H*1.2, x: hash(i*3.1)*W*1.3, ph: i*1.3, r: 1.6+hash(i*2.3)*2.4, a: 0.3+0.5*hash(i*4.1), gold: i%3===0 });
    anim.smoke = [];
    for(let i=0;i<3;i++) anim.smoke.push({ x: hash(i*4.9)*W, y: H*(0.06+hash(i*2.7)*0.16), w: W*(0.26+hash(i*1.3)*0.2), sp: 6+hash(i*3.1)*7, a: 0.05+hash(i*2.1)*0.05 });
  } else if(th === 'ice'){
    anim.snow = [];
    for(let i=0;i<30;i++) anim.snow.push({ x: hash(i*4.1+1)*W, y: hash(i*7.3+2)*H, r: 1.2+hash(i*2.7)*2.2, sp: 22+hash(i*3.3)*38, ph: i*1.7, sway: 10+hash(i*1.9)*22, a: 0.35+hash(i*5.1)*0.45 });
    anim.glints = [];
    for(let i=0;i<7;i++) anim.glints.push({ x: hash(i*7.7+1)*W, y: H*(0.18+hash(i*4.1)*0.6), ph: i*2.3, sp: 1.4+hash(i*2.9), s: 5+hash(i*1.3)*7 });
  } else if(th === 'cyber'){
    anim.motes = [];
    for(let i=0;i<16;i++) anim.motes.push({ x: hash(i*4.7)*W, y: H*(0.12+hash(i*8.3)*0.7), r: 1.4+hash(i*5.9)*1.8, ph: i*1.7, sp: 1.4+hash(i*3.1)*1.2, dy: 5+hash(i*2.3)*9, col: i%3===0 ? '255,90,230' : '90,240,255' });
    anim.scan = [];
    for(let i=0;i<4;i++) anim.scan.push({ y: H*(0.12+i*0.2), sp: 26+hash(i*2.3)*30, a: 0.05+hash(i*1.7)*0.05, h: 14+hash(i*3.1)*22 });
  } else if(th === 'desert'){
    anim.sand = [];
    for(let i=0;i<26;i++) anim.sand.push({ x: hash(i*3.9)*W, y: H*(0.35+hash(i*6.3)*0.6), len: 12+hash(i*2.1)*26, sp: 90+hash(i*4.7)*140, a: 0.10+hash(i*2.9)*0.16 });
    anim.embers = [];
    for(let i=0;i<14;i++) anim.embers.push({ sp: 0.25+hash(i*1.9)*0.4, y: hash(i*7.3)*H*1.2, x: hash(i*3.1)*W*1.3, ph: i*1.3, r: 1.4+hash(i*2.3)*2, a: 0.25+0.4*hash(i*4.1), col: '255,170,80' });
  } else if(th === 'space'){
    anim.twinkle = [];
    for(let i=0;i<40;i++) anim.twinkle.push({ x: hash(i*3.3)*W, y: hash(i*7.1)*H*0.75, ph: i*1.3, sp: 1.0+hash(i*2.9)*1.5, a: 0.25+0.6*hash(i*2.2), big: i%7===0 });
    anim.motes = [];
    for(let i=0;i<12;i++) anim.motes.push({ x: hash(i*4.3+5)*W, y: hash(i*6.7+1)*H*0.9, r: 1.6+hash(i)*2, ph: i*1.7, sp: 1.2+hash(i*3.7), dy: 4+hash(i*5.3)*7, col: i%2 ? '170,130,255' : '110,235,255' });
  } else if(th === 'abyss'){
    anim.embers = [];
    for(let i=0;i<24;i++) anim.embers.push({ sp: 0.3+hash(i*1.9), y: hash(i*7.3)*H*1.2, x: hash(i*3.1)*W*1.3, ph: i*1.3, r: 1.6+hash(i*2.3)*2.4, a: 0.3+0.5*hash(i*4.1), col: i%3===0 ? '200,120,255' : '255,90,110' });
    anim.ash = [];
    for(let i=0;i<20;i++) anim.ash.push({ x: hash(i*4.9)*W, y: hash(i*2.7)*H, sp: 16+hash(i*3.3)*30, ph: i*2.1, r: 1.2+hash(i*1.3)*1.8, a: 0.2+hash(i*5.7)*0.3 });
  } else if(th === 'aqua'){
    anim.bubbles = [];
    for(let i=0;i<22;i++) anim.bubbles.push({ x: hash(i*3.1)*W, y: hash(i*7.3)*H, r: 2+hash(i*2.7)*4, sp: 18+hash(i*4.3)*30, ph: i*1.7, sway: 8+hash(i)*12, a: 0.22+hash(i*5.1)*0.32 });
    anim.fishes = [];
    for(let i=0;i<6;i++) anim.fishes.push({ y: H*(0.22+hash(i*2.9)*0.4), sp: 14+hash(i*3.7)*18, ph: hash(i*5.3)*W, s: 0.7+hash(i*1.9)*0.7, dir: i%2?1:-1 });
  } else if(th === 'clock'){
    anim.motes = [];
    for(let i=0;i<16;i++) anim.motes.push({ x: hash(i*4.7)*W, y: H*(0.12+hash(i*8.3)*0.7), r: 1.4+hash(i*5.9)*1.8, ph: i*1.7, sp: 1.4+hash(i*3.1)*1.2, dy: 4+hash(i*2.3)*7, col: '255,220,140' });
    anim.glints = [];
    for(let i=0;i<5;i++) anim.glints.push({ x: hash(i*7.7+1)*W, y: H*(0.18+hash(i*4.1)*0.5), ph: i*2.3, sp: 1.2+hash(i*2.9), s: 5+hash(i*1.3)*6 });
  } else if(th === 'mirror'){
    anim.glints = [];
    for(let i=0;i<9;i++) anim.glints.push({ x: hash(i*7.7+1)*W, y: H*(0.14+hash(i*4.1)*0.66), ph: i*2.3, sp: 1.4+hash(i*2.9), s: 5+hash(i*1.3)*7 });
    anim.motes = [];
    for(let i=0;i<14;i++) anim.motes.push({ x: hash(i*4.3)*W, y: hash(i*6.7)*H*0.9, r: 1.6+hash(i)*2, ph: i*1.7, sp: 1.2+hash(i*3.7), dy: 3+hash(i*5.3)*6, col: '220,240,255' });
  } else if(th === 'volt'){
    anim.sparks = [];
    for(let i=0;i<10;i++) anim.sparks.push({ x: hash(i*4.9+1)*W, y: H*(0.10+hash(i*3.3)*0.6), ph: i*2.1, sp: 5+hash(i*2.7)*7, r: 10+hash(i*1.9)*14 });
    anim.motes = [];
    for(let i=0;i<12;i++) anim.motes.push({ x: hash(i*4.7)*W, y: H*(0.14+hash(i*8.3)*0.66), r: 1.4+hash(i*5.9)*1.8, ph: i*1.7, sp: 1.4+hash(i*3.1)*1.2, dy: 4+hash(i*2.3)*8, col: '255,232,110' });
  } else if(th === 'wind'){
    anim.wind = [];
    for(let i=0;i<16;i++) anim.wind.push({ y: H*(0.08+hash(i*3.1)*0.66), len: 40+hash(i*2.7)*90, sp: 120+hash(i*4.1)*170, ph: hash(i*5.7)*W, a: 0.10+hash(i*2.3)*0.16, th: 1.4+hash(i*1.3)*1.6 });
    anim.motes = [];
    for(let i=0;i<10;i++) anim.motes.push({ x: hash(i*4.3)*W, y: hash(i*6.7)*H*0.9, r: 1.8+hash(i)*2.2, ph: i*1.7, sp: 1.4+hash(i*3.7), dy: 5+hash(i*5.3)*7, col: '238,250,210' });
  } else if(th === 'magma'){
    anim.embers = [];
    for(let i=0;i<30;i++) anim.embers.push({ sp: 0.4+hash(i*1.9)*0.7, y: hash(i*7.3)*H*1.2, x: hash(i*3.1)*W*1.3, ph: i*1.3, r: 1.6+hash(i*2.3)*2.6, a: 0.3+0.5*hash(i*4.1), col: i%3===0 ? '255,220,120' : '255,130,50' });
    anim.smoke = [];
    for(let i=0;i<3;i++) anim.smoke.push({ x: hash(i*4.9)*W, y: H*(0.04+hash(i*2.7)*0.14), w: W*(0.26+hash(i*1.3)*0.2), sp: 6+hash(i*3.1)*7, a: 0.05+hash(i*2.1)*0.05 });
  } else if(th === 'library'){
    anim.motes = [];
    for(let i=0;i<20;i++) anim.motes.push({ x: hash(i*4.7)*W, y: H*(0.10+hash(i*8.3)*0.74), r: 1.4+hash(i*5.9)*1.8, ph: i*1.7, sp: 1.0+hash(i*3.1)*1.0, dy: 3+hash(i*2.3)*5, col: '255,224,160' });
    anim.glints = [];
    for(let i=0;i<4;i++) anim.glints.push({ x: hash(i*7.7+1)*W, y: H*(0.12+hash(i*4.1)*0.4), ph: i*2.3, sp: 1.0+hash(i*2.9), s: 5+hash(i*1.3)*5 });
  } else if(th === 'synth'){
    anim.scan = [];
    for(let i=0;i<4;i++) anim.scan.push({ y: H*(0.12+i*0.2), sp: 30+hash(i*2.3)*34, a: 0.05+hash(i*1.7)*0.05, h: 12+hash(i*3.1)*18 });
    anim.motes = [];
    for(let i=0;i<16;i++) anim.motes.push({ x: hash(i*4.7)*W, y: H*(0.12+hash(i*8.3)*0.7), r: 1.4+hash(i*5.9)*1.8, ph: i*1.7, sp: 1.4+hash(i*3.1)*1.2, dy: 5+hash(i*2.3)*9, col: i%3===0 ? '255,90,230' : '90,240,255' });
  } else if(th === 'orbit'){
    anim.twinkle = [];
    for(let i=0;i<44;i++) anim.twinkle.push({ x: hash(i*3.3)*W, y: hash(i*7.1)*H*0.78, ph: i*1.3, sp: 1.0+hash(i*2.9)*1.5, a: 0.25+0.6*hash(i*2.2), big: i%7===0 });
    anim.motes = [];
    for(let i=0;i<10;i++) anim.motes.push({ x: hash(i*4.3+5)*W, y: hash(i*6.7+1)*H*0.9, r: 1.6+hash(i)*2, ph: i*1.7, sp: 1.2+hash(i*3.7), dy: 4+hash(i*5.3)*7, col: i%2 ? '150,190,255' : '120,230,255' });
  } else if(th === 'finale'){
    anim.embers = [];
    for(let i=0;i<26;i++) anim.embers.push({ sp: 0.4+hash(i*1.9)*0.7, y: hash(i*7.3)*H*1.2, x: hash(i*3.1)*W*1.3, ph: i*1.3, r: 1.6+hash(i*2.3)*2.4, a: 0.3+0.5*hash(i*4.1), col: i%3===0 ? '255,220,120' : '255,80,60' });
    anim.ash = [];
    for(let i=0;i<18;i++) anim.ash.push({ x: hash(i*4.9)*W, y: hash(i*2.7)*H, sp: 16+hash(i*3.3)*30, ph: i*2.1, r: 1.2+hash(i*1.3)*1.8, a: 0.2+hash(i*5.7)*0.3 });
  }
  return anim;
}
function drawAmbient(kind, anim, t, boost){
  const m = (lowFx ? 0.55 : 1) * (boost || 1);
  if(!anim) return;
  if(anim.smoke){
    ctx.save(); ctx.fillStyle = 'rgb(40,18,16)';
    for(let i=0;i<Math.min(anim.smoke.length, anim.smoke.length*m);i++){ const s = anim.smoke[i];
      const x = ((s.x + t*s.sp) % (W + s.w)) - s.w*0.5;
      ctx.globalAlpha = s.a; ctx.beginPath(); ctx.ellipse(x, s.y + Math.sin(t*0.4+i)*6, s.w, s.h, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  if(anim.mist){
    ctx.save(); ctx.fillStyle = 'rgb(190,170,230)';
    for(let i=0;i<Math.min(anim.mist.length, anim.mist.length*m);i++){ const s = anim.mist[i];
      const x = ((s.x + t*s.sp) % (W + s.w)) - s.w*0.5;
      ctx.globalAlpha = s.a; ctx.beginPath(); ctx.ellipse(x, s.y, s.w, s.h, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  if(anim.fireflies){
    for(let i=0;i<Math.min(anim.fireflies.length, anim.fireflies.length*m);i++){ const f = anim.fireflies[i];
      const x = ((f.x + Math.sin(t*f.sp + f.ph)*f.amp) % W + W) % W;
      const y = f.y + Math.sin(t*f.sp*1.3 + f.ph*1.7)*f.amp*0.6;
      const a = f.a * (0.5 + 0.5*Math.sin(t*2.6 + f.ph*3));
      ctx.globalAlpha = a; ctx.fillStyle = kind === 'night' ? 'rgb(200,255,220)' : 'rgb(255,248,180)';
      ctx.beginPath(); ctx.arc(x, y, f.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if(anim.petals){
    ctx.save(); ctx.fillStyle = 'rgb(255,235,200)';
    for(let i=0;i<Math.min(anim.petals.length, anim.petals.length*m);i++){ const p = anim.petals[i];
      const x = ((p.x + t*p.sp) % (W+20)) - 10;
      const y = ((p.y + t*p.sp*0.7) % (H*0.7));
      ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.ellipse(x + Math.sin(t*1.6+p.ph)*10, y, p.r, p.r*0.55, t*0.8+p.ph, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  if(anim.motes){
    for(let i=0;i<Math.min(anim.motes.length, anim.motes.length*m);i++){ const mt = anim.motes[i];
      ctx.globalAlpha = 0.28 + 0.3*Math.sin(t*2.5 + mt.ph);
      ctx.fillStyle = 'rgb(' + (mt.col || '125,249,255') + ')';
      const x = ((mt.x + Math.sin(t*0.5 + mt.ph)*20) % W + W) % W;
      const y = ((mt.y + t*mt.dy) % H + H) % H;
      ctx.beginPath(); ctx.arc(x, y, mt.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if(anim.glints){
    ctx.save(); ctx.strokeStyle = 'rgb(180,255,255)';
    for(let i=0;i<Math.min(anim.glints.length, anim.glints.length*m);i++){ const g2 = anim.glints[i];
      const a = Math.pow(0.5 + 0.5*Math.sin(t*g2.sp + g2.ph), 3);
      if(a < 0.08) continue;
      ctx.globalAlpha = a*0.9; ctx.lineWidth = 1.6;
      const x = g2.x, y = g2.y, s = g2.s*(0.4 + a*0.6);
      ctx.beginPath(); ctx.moveTo(x-s, y); ctx.lineTo(x+s, y); ctx.moveTo(x, y-s); ctx.lineTo(x, y+s); ctx.stroke();
    }
    ctx.restore();
  }
  if(anim.twinkle){
    ctx.save(); ctx.fillStyle = 'rgb(235,242,255)';
    for(let i=0;i<Math.min(anim.twinkle.length, anim.twinkle.length*m);i++){ const s = anim.twinkle[i];
      const a = s.a * (0.5 + 0.5*Math.sin(t*s.sp + s.ph));
      ctx.globalAlpha = a;
      if(s.big){ ctx.fillRect(s.x-0.7, s.y-3.2, 1.9, 6.6); ctx.fillRect(s.x-3.2, s.y-0.7, 6.6, 1.9); }
      else ctx.fillRect(s.x, s.y, 2.2, 2.2);
    }
    ctx.restore();
    const sh = anim.shoot;
    if(sh && !lowFx){
      sh.next -= 1/60;
      if(sh.next <= 0 && sh.t < 0){ sh.t = 0; sh.next = 3.4 + Math.random()*4; sh.x = W*(0.15+Math.random()*0.6); sh.y = H*(0.04+Math.random()*0.2); }
      if(sh.t >= 0){
        sh.t += 1/60;
        const k = sh.t/0.55;
        if(k >= 1) sh.t = -1;
        else {
          const px2 = sh.x + k*W*0.28, py2 = sh.y + k*H*0.12;
          ctx.save(); ctx.globalAlpha = Math.sin(k*Math.PI)*0.9;
          const gr = ctx.createLinearGradient(px2-36, py2-14, px2, py2);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.95)');
          ctx.strokeStyle = gr; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(px2-36, py2-14); ctx.lineTo(px2, py2); ctx.stroke();
          ctx.restore();
        }
      }
    }
  }
  if(anim.embers){
    for(let i=0;i<Math.min(anim.embers.length, anim.embers.length*m);i++){ const e = anim.embers[i];
      const y = H - (((t*60*e.sp + e.y) % (H*1.15)) - H*0.08);
      const x = ((e.x + Math.sin(t*1.3 + e.ph)*22) % (W+40) + W+40) % (W+40);
      ctx.globalAlpha = e.a;
      ctx.fillStyle = e.col ? ('rgb(' + e.col + ')') : (e.gold ? 'rgb(255,220,120)' : 'rgb(255,120,60)');
      ctx.beginPath(); ctx.arc(x, y, e.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if(anim.snow){
    ctx.save(); ctx.fillStyle = 'rgb(235,250,255)';
    for(let i=0;i<Math.min(anim.snow.length, Math.ceil(anim.snow.length*m));i++){ const sn = anim.snow[i];
      const y = ((sn.y + t*sn.sp) % (H + 20)) - 10;
      const x = (((sn.x + Math.sin(t*0.9 + sn.ph)*sn.sway + t*6) % (W + 20)) + W + 20) % (W + 20) - 10;
      ctx.globalAlpha = sn.a; ctx.beginPath(); ctx.arc(x, y, sn.r, 0, TAU); ctx.fill();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if(anim.scan){
    ctx.save();
    for(let i=0;i<anim.scan.length;i++){ const sc2 = anim.scan[i]; const y = ((sc2.y + t*sc2.sp) % (H + sc2.h)) - sc2.h;
      ctx.globalAlpha = sc2.a; ctx.fillStyle = i%2 ? 'rgb(255,90,230)' : 'rgb(90,240,255)'; ctx.fillRect(0, y, W, sc2.h);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if(anim.sand){
    ctx.save(); ctx.strokeStyle = 'rgb(245,220,160)'; ctx.lineCap = 'round';
    for(let i=0;i<Math.min(anim.sand.length, Math.ceil(anim.sand.length*m));i++){ const sd = anim.sand[i];
      const x = ((sd.x + t*sd.sp) % (W + 120)) - 60; const y = sd.y + Math.sin(t*1.1 + i)*10;
      ctx.globalAlpha = sd.a; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sd.len, y + 2); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if(anim.ash){
    for(let i=0;i<Math.min(anim.ash.length, Math.ceil(anim.ash.length*m));i++){ const a2 = anim.ash[i];
      const x = ((a2.x + Math.sin(t*0.6 + a2.ph)*18) % W + W) % W; const y = (a2.y + t*a2.sp) % H;
      ctx.globalAlpha = a2.a; ctx.fillStyle = 'rgb(230,190,220)'; ctx.beginPath(); ctx.arc(x, y, a2.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  if(anim.bubbles){
    ctx.save(); ctx.strokeStyle = 'rgb(190,255,246)';
    for(let i=0;i<Math.min(anim.bubbles.length, Math.ceil(anim.bubbles.length*m));i++){ const b = anim.bubbles[i];
      const y = H - (((t*b.sp + b.y) % (H + 30)) - 15);
      const x = ((b.x + Math.sin(t*1.4 + b.ph)*b.sway) % W + W) % W;
      ctx.globalAlpha = b.a; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(x, y, b.r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = b.a*0.6; ctx.fillStyle = 'rgb(220,255,250)'; ctx.beginPath(); ctx.arc(x - b.r*0.3, y - b.r*0.3, b.r*0.25, 0, TAU); ctx.fill();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if(anim.fishes){
    ctx.save();
    for(let i=0;i<anim.fishes.length;i++){ const f = anim.fishes[i];
      const x = ((f.ph + t*f.sp*f.dir) % (W + 120) + (W + 120)) % (W + 120) - 60;
      const y = f.y + Math.sin(t*1.1 + i*1.3)*10;
      ctx.globalAlpha = 0.34; ctx.fillStyle = i%2 ? 'rgb(120,230,220)' : 'rgb(255,200,120)';
      ctx.save(); ctx.translate(x, y); ctx.scale(f.dir * f.s, f.s);
      ctx.beginPath(); ctx.ellipse(0, 0, 16, 6.5, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-26, -7); ctx.lineTo(-26, 7); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if(anim.wind){
    ctx.save(); ctx.strokeStyle = 'rgb(255,255,255)'; ctx.lineCap = 'round';
    for(let i=0;i<Math.ceil(anim.wind.length*m);i++){ const w2 = anim.wind[i];
      const x = ((w2.ph + t*w2.sp) % (W + w2.len + 80)) - w2.len - 40;
      ctx.globalAlpha = w2.a; ctx.lineWidth = w2.th;
      ctx.beginPath(); ctx.moveTo(x, w2.y + Math.sin(t*2 + i)*5); ctx.quadraticCurveTo(x + w2.len*0.5, w2.y - 8 + Math.sin(t*2 + i)*5, x + w2.len, w2.y + Math.sin(t*2 + i)*5); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if(anim.sparks){
    ctx.save(); ctx.strokeStyle = 'rgb(255,238,110)'; ctx.lineCap = 'round';
    for(let i=0;i<Math.ceil(anim.sparks.length*m);i++){ const s2 = anim.sparks[i];
      const a2 = Math.pow(0.5 + 0.5*Math.sin(t*s2.sp + s2.ph), 6);
      if(a2 < 0.15) continue;
      ctx.globalAlpha = a2; ctx.lineWidth = 2;
      const x = s2.x, y = s2.y + Math.sin(t*0.7 + i)*10, r = s2.r*(0.4 + 0.6*a2);
      ctx.beginPath(); ctx.moveTo(x - r, y - r*0.5); ctx.lineTo(x - r*0.1, y); ctx.lineTo(x + r*0.3, y - r*0.4); ctx.lineTo(x + r, y + r*0.4); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
}
function drawBG(th, t, px, py){
  const off = bgCvCache[th] || bakeBG(th);
  // 1:1 device-pixel blit: identity transform, native bitmap size — no scale filter cost
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(off, 0, 0);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const anim = bgAnimData[th] || (bgAnimData[th] = buildAnim(th));
  drawAmbient(th, anim, t, 1);
}
function drawTitleBG(t){
  const off = bgCvCache.title || bakeTitleBG();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(off, 0, 0);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const anim = bgAnimData.title || (bgAnimData.title = buildAnim('hell'));
  const pulse = 0.5 + 0.5*Math.sin(t*1.6);
  drawGlow(W/2, H*0.92, Math.max(W,H)*0.6, 'orange', 0.18 + 0.12*pulse);
  drawGlow(W*0.5, H*0.46, Math.min(W,H)*0.34, 'orange', 0.10 + 0.06*Math.sin(t*2.1 + 1));
  drawAmbient('hell', anim, t, 1);
  drawAmbient('hell', anim, t*1.37 + 9.3, 1);
  ctx.save(); ctx.lineCap = 'round';
  const n = lowFx ? 7 : 14;
  for(let i=0;i<n;i++){
    const k = ((t*(0.22+hash(i*3.7)*0.2) + hash(i*1.9)) % 1);
    const x = W*(0.08 + hash(i*6.1)*0.84) + Math.sin(k*8 + i)*16;
    const y = H*0.94 - k*H*0.9;
    ctx.globalAlpha = Math.sin(k*Math.PI)*0.7;
    ctx.strokeStyle = i%3===0 ? 'rgb(255,224,140)' : 'rgb(255,130,70)';
    ctx.lineWidth = 1.8 + hash(i*2.3)*1.6;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(k*10+i)*3, y - 10 - hash(i*4.7)*10); ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

/* ══════════════════════════════════════════════════════════════════
   RENDERING · world objects
   ══════════════════════════════════════════════════════════════════ */
/* ───────────────────────────── v8 신규 트랩 드로잉 ───────────────────────────── */
function drawSeesaw(o, t){
  const th = (stData && stData.theme) || 'candy';
  const T = TILE_ART[th] || TILE_ART.candy;
  const w = o.w, h = o.h;
  ctx.save();
  // 받침대
  if(o.mode === 'flip'){
    ctx.fillStyle = 'rgba(0,0,0,.36)'; ctx.beginPath(); ctx.ellipse(o.pivotX, o.topY + 13, 16, 5.5, 0, 0, TAU); ctx.fill();
    const bg = ctx.createLinearGradient(o.pivotX - 12, 0, o.pivotX + 12, 0);
    bg.addColorStop(0, T.rockHi); bg.addColorStop(0.5, T.rock); bg.addColorStop(1, T.rockSh);
    ctx.fillStyle = bg; rr(ctx, o.pivotX - 12, o.topY - 2, 24, 26, 5); ctx.fill();
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2.4; rr(ctx, o.pivotX - 12, o.topY - 2, 24, 26, 5); ctx.stroke();
    ctx.fillStyle = '#8f9ab0'; ctx.beginPath(); ctx.arc(o.pivotX, o.topY + 6, 5, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(o.pivotX - 1.4, o.topY + 4.6, 1.6, 0, TAU); ctx.fill();
  } else {
    // 삼각 받침 돌기둥 (아래로 완만히)
    ctx.fillStyle = 'rgba(0,0,0,.34)';
    ctx.beginPath(); ctx.moveTo(o.pivotX - 32, o.topY + 12); ctx.lineTo(o.pivotX + 32, o.topY + 12); ctx.lineTo(o.pivotX + 16, o.topY + 150); ctx.lineTo(o.pivotX - 16, o.topY + 150); ctx.closePath(); ctx.fill();
    // 화강암 쐐기 기둥: 위가 뾰족하고 아래로 넓어지는 받침
    const tg = ctx.createLinearGradient(o.pivotX - 30, 0, o.pivotX + 30, 0);
    tg.addColorStop(0, T.rockHi); tg.addColorStop(0.4, T.rock); tg.addColorStop(0.8, T.rockSh); tg.addColorStop(1, T.rockDeep);
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.moveTo(o.pivotX - 24, o.topY + 14); ctx.lineTo(o.pivotX + 24, o.topY + 14); ctx.lineTo(o.pivotX + 22, o.topY + 80); ctx.lineTo(o.pivotX + 30, o.topY + 150); ctx.lineTo(o.pivotX - 30, o.topY + 150); ctx.lineTo(o.pivotX - 22, o.topY + 80); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.beginPath(); ctx.moveTo(o.pivotX - 20, o.topY + 17); ctx.lineTo(o.pivotX - 7, o.topY + 17); ctx.lineTo(o.pivotX - 12, o.topY + 146); ctx.lineTo(o.pivotX - 25, o.topY + 146); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = T.rockLine; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(o.pivotX - 21, o.topY + 46); ctx.lineTo(o.pivotX + 21, o.topY + 48); ctx.moveTo(o.pivotX - 24, o.topY + 100); ctx.lineTo(o.pivotX + 24, o.topY + 102); ctx.stroke(); ctx.globalAlpha = 1;
    // 꼭대기 철제 축받침
    const cb = ctx.createLinearGradient(0, o.topY + 8, 0, o.topY + 22);
    cb.addColorStop(0, '#98a3ba'); cb.addColorStop(0.5, '#4a5570'); cb.addColorStop(1, '#20263c');
    ctx.fillStyle = cb; rr(ctx, o.pivotX - 28, o.topY + 9, 56, 12, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(10,8,18,.92)'; ctx.lineWidth = 1.9; rr(ctx, o.pivotX - 28, o.topY + 9, 56, 12, 3); ctx.stroke();
    for(const rx of [o.pivotX - 20, o.pivotX + 20]){ ctx.fillStyle = '#151a2c'; ctx.beginPath(); ctx.arc(rx, o.topY + 15, 1.8, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(rx - 0.5, o.topY + 14.4, 0.7, 0, TAU); ctx.fill(); }
  }
  // 널빤지 몸통 (pivot 중심 회전)
  ctx.translate(o.pivotX, o.topY);
  ctx.rotate(o.ang);
  const x0 = o.fspan ? 0 : -o.half;
  ctx.fillStyle = 'rgba(0,0,0,.30)'; rr(ctx, x0 + 3, 4, w, h + 2, 7); ctx.fill();
  ctx.beginPath(); rr(ctx, x0, 0, w, h, 7);
  const pg = ctx.createLinearGradient(0, 0, 0, h);
  if(th === 'candy' || th === 'cavern' || th === 'night'){
    pg.addColorStop(0, '#b98f5e'); pg.addColorStop(0.36, '#8a653e'); pg.addColorStop(0.78, '#5c4226'); pg.addColorStop(1, '#3a2816');
  } else {
    pg.addColorStop(0, PLAT_PAL[th].hi); pg.addColorStop(0.4, PLAT_PAL[th].base); pg.addColorStop(0.8, PLAT_PAL[th].top); pg.addColorStop(1, PLAT_PAL[th].dark);
  }
  ctx.fillStyle = pg; ctx.fill();
  ctx.save(); rr(ctx, x0, 0, w, h, 7); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.30)'; ctx.fillRect(x0, 0, w, 2.4);
  ctx.fillStyle = 'rgba(20,12,8,.36)'; ctx.fillRect(x0, h - 3, w, 3);
  if(th !== 'hell'){
    for(let bx = x0 + 22; bx < x0 + w - 10; bx += 46){
      ctx.fillStyle = 'rgba(20,12,8,.32)'; ctx.fillRect(bx, 1.5, 1.5, h - 3);
      for(const dx of [bx - 6, bx + 6]){
        ctx.fillStyle = '#2a2018'; ctx.beginPath(); ctx.arc(dx, h*0.5, 1.9, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(dx - 0.6, h*0.5 - 0.6, 0.7, 0, TAU); ctx.fill();
      }
    }
  }
  // 양끝 철제 캡
  for(const ex of [x0 + 4, x0 + w - 16]){
    const cg = ctx.createLinearGradient(0, 0, 0, h);
    cg.addColorStop(0, '#98a3ba'); cg.addColorStop(0.5, '#4c5670'); cg.addColorStop(1, '#262d42');
    ctx.fillStyle = cg; rr(ctx, ex, -1, 12, h + 2, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(10,8,16,.9)'; ctx.lineWidth = 1.5; rr(ctx, ex, -1, 12, h + 2, 3); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2.8; rr(ctx, x0, 0, w, h, 7); ctx.stroke();
  // 이끼
  const P = PLAT_PAL[th] || PLAT_PAL.candy;
  for(let mx = x0 + 8; mx < x0 + w - 8; mx += 15){
    ctx.fillStyle = hash(mx*1.3) > 0.5 ? P.rimHi : P.rim; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.ellipse(mx, 0.8, 4.2 + hash(mx)*2.8, 1.5 + hash(mx*2.1)*1.1, 0, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if(o.mode === 'flip' && (o.state === 'warn' || o.state === 'flip')){
    ctx.fillStyle = 'rgba(255,90,60,' + (0.25 + 0.3*Math.abs(Math.sin(t*46))) + ')'; rr(ctx, x0, -2, w, h + 4, 7); ctx.fill();
  }
  ctx.restore();
}

// 낭떠러지 위를 잇는 나무 교량 널빤지 (위장 지면과 확실히 구분되는 다리 재질)
function bakeBridgePlank(g, w, h, th, opt){
  const r = Math.min(6, h*0.4);
  g.fillStyle = 'rgba(0,0,0,.32)'; rr(g, 1.5, 3, w, h, r); g.fill();
  // 3D 두께 립
  g.fillStyle = '#2a1c10'; rr(g, 0, 2.6, w, h, r); g.fill();
  // 목재 면 그라데이션
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#c99d68'); gr.addColorStop(0.42, '#96693f'); gr.addColorStop(1, '#5d4327');
  rr(g, 0, 0, w, h, r); g.fillStyle = gr; g.fill();
  g.save(); rr(g, 0, 0, w, h, r); g.clip();
  // 세로 널빤지 이음새 + 못 머리
  for(let px = 22; px < w - 6; px += 26){
    g.fillStyle = 'rgba(34,20,10,.55)'; g.fillRect(px, 1, 1.6, h - 2);
    g.fillStyle = 'rgba(255,224,170,.14)'; g.fillRect(px + 1.6, 1, 1.2, h - 2);
    for(const nx of [px - 5, px + 6]){
      g.fillStyle = '#2c1e12'; g.beginPath(); g.arc(nx, h*0.30, 1.5, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,240,200,.55)'; g.beginPath(); g.arc(nx - 0.4, h*0.30 - 0.4, 0.6, 0, TAU); g.fill();
    }
  }
  // 윗면 하이라이트 / 아랫면 그늘
  g.fillStyle = 'rgba(255,240,205,.36)'; g.fillRect(0, 1, w, 1.8);
  g.fillStyle = 'rgba(24,12,6,.36)'; g.fillRect(0, h - 3, w, 3);
  g.restore();
  // 양끝 철제 브래킷
  for(const ex of [2, w - 12]){
    const cg = g.createLinearGradient(0, 0, 0, h);
    cg.addColorStop(0, '#98a3ba'); cg.addColorStop(0.5, '#4c5670'); cg.addColorStop(1, '#262d42');
    g.fillStyle = cg; rr(g, ex, 0.4, 10, h - 0.8, 2.5); g.fill();
    g.strokeStyle = 'rgba(10,8,16,.9)'; g.lineWidth = 1.4; rr(g, ex, 0.4, 10, h - 0.8, 2.5); g.stroke();
  }
  // 테마 이끼 한 줌
  const mossCol = (th === 'purple' || th === 'night' || th === 'space' || th === 'cyber') ? '#8a7cc2' : (th === 'cavern' ? '#59a796' : (th === 'hell' ? '#c8562a' : (th === 'ice' ? '#d7f4ff' : (th === 'desert' ? '#d9a85c' : (th === 'abyss' ? '#c9486e' : '#7c9e4a')))));
  for(let mx = 18; mx < w - 14; mx += 48){
    g.fillStyle = mossCol; g.globalAlpha = 0.82;
    g.beginPath(); g.ellipse(mx, 1.4, 4.4 + hash(mx) * 2, 1.5, 0, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  g.strokeStyle = '#170f0a'; g.lineWidth = 2.4; rr(g, 0.8, 0.8, w - 1.6, h - 1.6, r); g.stroke();
}
function bridgeSprite(th, w, h){ return wSprite('br|'+th+'|'+Math.round(w)+'|'+Math.round(h), w, h, g => bakeBridgePlank(g, w, h, th)); }

function drawLinkPlat(o, A, t){
  const th = (stData && stData.theme) || 'candy';
  if(o.state === 'gone') return;
  const sp = bridgeSprite(th, o.w, o.h);
  if(o.state === 'fall'){
    ctx.save(); ctx.translate(o.x + o.w/2, o.y + o.h/2); ctx.rotate(Math.sin(o.t*6)*0.22 + o.t*2.4);
    ctx.drawImage(sp, -o.w/2, -o.h/2, o.w, o.h);
    ctx.restore();
    drawCrackOverlay(o.x, o.y, o.w, o.h, t, o.x, null);
    return;
  }
  const ox = o.state === 'shake' ? Math.sin(t*88 + o.x)*2.4 : 0;
  ctx.drawImage(sp, o.x + ox, o.y, o.w, o.h);
  if(o.state === 'shake') drawCrackOverlay(o.x + ox, o.y, o.w, o.h, t, o.x, '#ff5d5d');
}

function drawPiston(o, t){
  const th = (stData && stData.theme) || 'candy';
  const T = TILE_ART[th] || TILE_ART.candy;
  const fy = o.floorY, x = o.x, w = o.w;
  ctx.save();
  // 바닥에 박힌 철제 해치 (평소엔 평범한 바닥 블록처럼)
  ctx.fillStyle = 'rgba(10,8,16,.5)'; rr(ctx, x + 1, fy - 4, w - 2, 7, 2); ctx.fill();
  const hg = ctx.createLinearGradient(0, fy - 4, 0, fy + 3);
  hg.addColorStop(0, '#8d98b0'); hg.addColorStop(0.5, '#525d78'); hg.addColorStop(1, '#262d44');
  ctx.fillStyle = hg; rr(ctx, x + 2, fy - 3.5, w - 4, 6, 2); ctx.fill();
  ctx.strokeStyle = 'rgba(10,8,18,.9)'; ctx.lineWidth = 1.6; rr(ctx, x + 2, fy - 3.5, w - 4, 6, 2); ctx.stroke();
  for(const rx of [x + 10, x + w - 10]){ ctx.fillStyle = '#171c2e'; ctx.beginPath(); ctx.arc(rx, fy - 0.5, 1.6, 0, TAU); ctx.fill(); }
  ctx.fillStyle = (o.state === 'warn') ? '#ff8a5c' : 'rgba(255,170,90,.55)';
  ctx.beginPath(); ctx.moveTo(x + w/2, fy - 2.4); ctx.lineTo(x + w/2 + 4.5, fy + 1.2); ctx.lineTo(x + w/2 - 4.5, fy + 1.2); ctx.closePath(); ctx.fill();
  if(o.ext > 1){
    const ty = fy - o.ext;
    ctx.fillStyle = 'rgba(0,0,0,.34)'; rr(ctx, x + 3, ty + 4, w, o.ext, 6); ctx.fill();
    const gr = ctx.createLinearGradient(0, ty, 0, ty + o.ext);
    gr.addColorStop(0, T.rockHi); gr.addColorStop(0.25, T.rock); gr.addColorStop(0.8, T.rockSh); gr.addColorStop(1, T.rockDeep);
    rr(ctx, x, ty, w, o.ext, 5); ctx.fillStyle = gr; ctx.fill();
    ctx.save(); rr(ctx, x, ty, w, o.ext, 5); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.24)'; ctx.fillRect(x + 3, ty + 2, w - 6, 3);
    ctx.strokeStyle = T.rockLine; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.3;
    for(let yy = ty + o.ext*0.36; yy < ty + o.ext - 10; yy += o.ext*0.33){ ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,196,120,.88)';
    const cx = x + w/2, cy = ty + o.ext*0.5;
    ctx.beginPath(); ctx.moveTo(cx, cy - 9); ctx.lineTo(cx + 8, cy + 2); ctx.lineTo(cx + 3, cy + 2); ctx.lineTo(cx + 3, cy + 9); ctx.lineTo(cx - 3, cy + 9); ctx.lineTo(cx - 3, cy + 2); ctx.lineTo(cx - 8, cy + 2); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 머리 철판
    const cg = ctx.createLinearGradient(0, ty, 0, ty + 12);
    cg.addColorStop(0, '#98a3ba'); cg.addColorStop(0.5, '#4a5570'); cg.addColorStop(1, '#20263c');
    ctx.fillStyle = cg; rr(ctx, x - 1.5, ty - 1, w + 3, 12, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(10,8,18,.9)'; ctx.lineWidth = 1.8; rr(ctx, x - 1.5, ty - 1, w + 3, 12, 3); ctx.stroke();
    for(const rx of [x + 10, x + w - 10]){ ctx.fillStyle = '#151a2c'; ctx.beginPath(); ctx.arc(rx, ty + 5, 1.8, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(rx - 0.5, ty + 4.4, 0.7, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = '#160f0c'; ctx.lineWidth = 2.8; rr(ctx, x, ty, w, o.ext, 5); ctx.stroke();
  }
  ctx.restore();
}

function drawCrusher(o, t){
  const th = (stData && stData.theme) || 'candy';
  const T = TILE_ART[th] || TILE_ART.candy;
  const jx = (o.state === 'warn') ? Math.sin(t*90)*2.2 : 0;
  const x = o.x + jx, y = o.bottom - o.h, w = o.w, h = o.h;
  ctx.save();
  // 거대한 사슬이 하늘로 매달려 있다
  for(const cx of [x + w*0.2, x + w*0.8]){
    const grd = ctx.createLinearGradient(0, y - 300, 0, y);
    grd.addColorStop(0, 'rgba(16,12,22,0)'); grd.addColorStop(0.35, 'rgba(16,12,22,.55)'); grd.addColorStop(1, 'rgba(16,12,22,.92)');
    ctx.strokeStyle = grd; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx, y - 300); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,208,228,.32)'; ctx.lineWidth = 1.1; ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.moveTo(cx - 0.8, y); ctx.lineTo(cx - 0.8, y - 290); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.fillStyle = 'rgba(0,0,0,.34)'; rr(ctx, x + 3, y + 5, w, h, 8); ctx.fill();
  const gr = ctx.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, T.rockHi); gr.addColorStop(0.32, T.rock); gr.addColorStop(0.75, T.rockSh); gr.addColorStop(1, T.rockDeep);
  rr(ctx, x, y, w, h, 8); ctx.fillStyle = gr; ctx.fill();
  ctx.save(); rr(ctx, x, y, w, h, 8); ctx.clip();
  ctx.strokeStyle = T.rockLine; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.4;
  for(let r=1;r<3;r++){ const yy = y + r*h/3; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
  for(let r=0;r<3;r++){ const yy = y + r*h/3, xo = x + ((r&1)? w*0.36 : w*0.62); ctx.beginPath(); ctx.moveTo(xo, yy); ctx.lineTo(xo, yy + h/3); ctx.stroke(); }
  ctx.globalAlpha = 0.35; ctx.fillStyle = T.rockHi; ctx.fillRect(x + 4, y + 3, w - 8, 4);
  ctx.globalAlpha = 0.42; ctx.fillStyle = T.rockDeep; ctx.fillRect(x, y + h - 14, w, 14);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = T.rockLine; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.8;
  ctx.beginPath(); ctx.moveTo(x + w*0.28, y + 4); ctx.lineTo(x + w*0.34, y + h*0.42); ctx.lineTo(x + w*0.26, y + h - 6); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
  // 아래 압착 철판 + 이빨 리벳
  const cg = ctx.createLinearGradient(0, y + h - 13, 0, y + h + 1);
  cg.addColorStop(0, '#8791a8'); cg.addColorStop(0.55, '#444e68'); cg.addColorStop(1, '#1c2236');
  ctx.fillStyle = cg; rr(ctx, x - 2, y + h - 12, w + 4, 13, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(10,8,18,.92)'; ctx.lineWidth = 1.9; rr(ctx, x - 2, y + h - 12, w + 4, 13, 3); ctx.stroke();
  for(let rx = x + 12; rx < x + w - 6; rx += 22){ ctx.fillStyle = '#151a2c'; ctx.beginPath(); ctx.arc(rx, y + h - 5.5, 2.2, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(rx - 0.6, y + h - 6.2, 0.8, 0, TAU); ctx.fill(); }
  // 모서리 철제 브래킷
  ctx.fillStyle = '#4b5670'; ctx.strokeStyle = 'rgba(10,8,18,.9)'; ctx.lineWidth = 1.6;
  for(const bx of [x + 2, x + w - 16]){ rr(ctx, bx, y + 2, 14, h - 18, 3); ctx.fill(); ctx.stroke(); }
  ctx.strokeStyle = '#140d0b'; ctx.lineWidth = 3.0; rr(ctx, x, y, w, h, 8); ctx.stroke();
  if(o.state === 'warn'){ ctx.fillStyle = 'rgba(255,90,60,' + (0.18 + 0.22*Math.sin(t*50)) + ')'; rr(ctx, x, y, w, h, 8); ctx.fill(); }
  ctx.restore();
}

function drawBarePole(x, yBase, ceil, isGoal){
  const dir = ceil ? 1 : -1, len = isGoal ? 116 : 96, topY = yBase + dir * len;
  ctx.save();
  ctx.translate(x, yBase); if(dir > 0) ctx.rotate(Math.PI);
  ctx.fillStyle = 'rgba(0,0,0,.32)'; rr(ctx, -16, 1, 34, 9, 3); ctx.fill();
  const bg = ctx.createLinearGradient(0, -6, 0, 8);
  bg.addColorStop(0, '#d6def0'); bg.addColorStop(0.5, '#8a97b8'); bg.addColorStop(1, '#404a6e');
  ctx.fillStyle = bg; rr(ctx, -14, -6, 28, 12, 3); ctx.fill();
  ctx.strokeStyle = '#161226'; ctx.lineWidth = 2; rr(ctx, -14, -6, 28, 12, 3); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; rr(ctx, -11, -4.4, 22, 2, 1); ctx.fill();
  ctx.restore();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 6.2; ctx.beginPath(); ctx.moveTo(x, yBase - dir*2); ctx.lineTo(x, topY); ctx.stroke();
  const pg = ctx.createLinearGradient(x - 3, 0, x + 3, 0);
  pg.addColorStop(0, '#fff2d0'); pg.addColorStop(0.45, '#e2c79a'); pg.addColorStop(1, '#8d6e44');
  ctx.strokeStyle = pg; ctx.lineWidth = 3.0; ctx.beginPath(); ctx.moveTo(x, yBase - dir*4); ctx.lineTo(x, topY + dir*4); ctx.stroke();
  ctx.fillStyle = '#2b1220'; ctx.beginPath(); ctx.arc(x, topY + dir*2, 5.2, 0, TAU); ctx.fill();
  ctx.fillStyle = isGoal ? '#ffe066' : '#cfd8ec'; ctx.beginPath(); ctx.arc(x - 0.6, topY + dir*1.4, 3.2, 0, TAU); ctx.fill();
  // 펄럭이던 자리엔 찢어진 천 조각만
  ctx.fillStyle = 'rgba(205,195,175,.7)'; ctx.beginPath(); ctx.moveTo(x, topY + dir*7); ctx.lineTo(x + 11, topY + dir*13); ctx.lineTo(x + 2, topY + dir*20); ctx.closePath(); ctx.fill();
}
function drawClothShape(c, clothW, clothH, col1, col2, t, starToo){
  const wave = Math.sin(t*14)*4, wave2 = Math.sin(t*14+1.4)*3;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(clothW*0.4, -5 + wave, clothW, -2 + wave);
  c.lineTo(clothW*0.88, clothH*0.75 + wave2*0.5);
  c.quadraticCurveTo(clothW*0.5, clothH*0.55 + wave, 0, clothH);
  c.closePath();
  c.fillStyle = col2; c.fill();
  c.strokeStyle = '#2b1220'; c.lineWidth = 2.2; c.lineJoin = 'round'; c.stroke();
  c.fillStyle = col1;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(clothW*0.4, -5 + wave, clothW, -2 + wave);
  c.lineTo(clothW*0.92, clothH*0.55 + wave2*0.4);
  c.quadraticCurveTo(clothW*0.5, clothH*0.32 + wave*0.5, 0, clothH*0.66);
  c.closePath(); c.fill();
  if(starToo){ c.fillStyle = 'rgba(255,255,255,.92)'; star(c, clothW*0.46, clothH*0.34, 8, 5); c.fill(); c.strokeStyle = 'rgba(20,10,24,.55)'; c.lineWidth = 1.2; c.stroke(); }
}

// 가짜 UI 훼이크 오버레이: 진짜 사망 배너 / 진짜 일시정지 창인 척 0.6초 스쳐 지나간다
function drawFakeUiOverlay(t){
  fakeMenuRects = [];
  if(!stData || !stData.fakeUi) return;
  for(const fu of stData.fakeUi){
    if(fu.state !== 'active') continue;
    if(fu.type === 'menu'){ drawFakeMenuOverlay(fu, t); continue; }
    const k = fu.t / fu.dur;
    const a = k < 0.10 ? k/0.10 : (k > 0.84 ? Math.max(0, (1-k)/0.16) : 1);
    if(fu.type === 'death'){
      ctx.save(); ctx.globalAlpha = a;
      const fl = Math.max(0, 1 - fu.t/0.30);
      ctx.fillStyle = 'rgba(255,40,40,' + (0.30*fl + 0.08) + ')'; ctx.fillRect(0,0,W,H);
      ctx.fillStyle = 'rgba(10,4,8,.50)'; ctx.fillRect(0,0,W,H);
      const cy = H*0.40;
      ctx.translate(W/2, cy); ctx.rotate(Math.sin(fu.t*22)*0.02*(fu.t < 0.4 ? 1 : 0));
      const fs = clamp(W*0.13, 44, 96);
      drawSkull(ctx, 0, -fs*0.95, fs*0.32);
      ctx.font = '900 ' + fs + 'px ' + F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = fs*0.16; ctx.strokeStyle = '#2b1220'; ctx.strokeText('사망!', 0, 0);
      ctx.fillStyle = '#ff4d4d'; ctx.fillText('사망!', 0, 0);
      if(fu.t > 0.15){
        const pop = Math.min(1, (fu.t - 0.15)/0.10);
        const fs2 = clamp(W*0.06, 22, 46) * (0.7 + 0.3*easeOutBack(pop));
        ctx.font = '900 ' + fs2 + 'px ' + F_TITLE; ctx.lineWidth = 7; ctx.strokeStyle = '#2b1220';
        ctx.strokeText('(뻥이야 ㅋ)', 0, fs*0.80); ctx.fillStyle = '#ffe066'; ctx.fillText('(뻥이야 ㅋ)', 0, fs*0.80);
      }
      ctx.restore();
    } else {
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8,6,18,.78)'; ctx.fillRect(0,0,W,H);
      const cw = Math.min(W - 36, 360), cx = W/2, cy = H/2;
      const items = ['계속하기','체크포인트로 리스폰','스테이지 처음부터','스테이지 선택','타이틀'];
      const bh = clamp(H*0.066, 40, 54), gap = Math.max(5, Math.min(9, H*0.02));
      const titleH = clamp(H*0.065, 26, 40) + Math.max(8, H*0.03);
      const totalH = titleH + items.length*(bh+gap) + 4;
      let y = Math.max(safeT + 6, cy - totalH/2);
      const tfs = clamp(H*0.062, 22, 38);
      ctx.font = '900 ' + tfs + 'px ' + F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 7; ctx.strokeStyle = '#2b1220'; ctx.strokeText('PAUSED', cx, y + titleH/2 - 4);
      ctx.fillStyle = '#ffe066'; ctx.fillText('PAUSED', cx, y + titleH/2 - 4);
      y += titleH;
      for(let i=0;i<items.length;i++){
        const bx0 = cx - cw/2, r = Math.min(bh*0.34, cw*0.5);
        ctx.fillStyle = i === 0 ? 'rgba(255,154,31,.92)' : 'rgba(58,44,100,.92)';
        rr(ctx, bx0, y, cw, bh, r); ctx.fill();
        ctx.lineWidth = 2.2; ctx.strokeStyle = i === 0 ? '#7a1c12' : '#150d2e'; rr(ctx, bx0, y, cw, bh, r); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '700 ' + clamp(bh*0.38, 13, 20) + 'px ' + F_UI;
        ctx.fillText(items[i], cx, y + bh/2 + 1);
        y += bh + gap;
      }
      if(fu.t > 0.36){
        const pop = Math.min(1, (fu.t - 0.36)/0.08);
        ctx.save(); ctx.translate(cx, cy + 14); ctx.rotate(-0.13);
        const sc = 0.6 + 0.4*easeOutBack(pop); ctx.scale(sc, sc);
        const fs2 = clamp(W*0.11, 40, 84);
        ctx.font = '900 ' + fs2 + 'px ' + F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = fs2*0.18; ctx.strokeStyle = '#2b1220'; ctx.strokeText('뻥ㅋㅋㅋ', 0, 0);
        ctx.fillStyle = '#ff5d5d'; ctx.fillText('뻥ㅋㅋㅋ', 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
  }
}
/* 조작 반전 구간 양끝 표시 — 아주 은은한 보라색 존 틴트 + 세로 물결선 */
function drawRevZoneEdges(t){
  const s = stData; if(!s.revZones) return;
  const vx0 = camX - visW/2 - 30, vx1 = camX + visW/2 + 30;
  const vy0 = camY - visH/2 - 16, vy1 = camY + visH/2 + 16;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for(const z of s.revZones){
    for(let e=0; e<2; e++){
      const ex = z[e];
      if(ex < vx0 || ex > vx1) continue;
      const dirIn = e === 0 ? 1 : -1;
      const pulse = 0.64 + 0.24*Math.sin(t*2.6 + e*1.9 + ex*0.01);
      // 존 안쪽으로 옅게 스며드는 틴트 (12px × 4겹, 그라디언트 없이 저비용)
      for(let k=0;k<4;k++){
        const bw = 12;
        const x = dirIn > 0 ? ex + k*bw : ex - (k+1)*bw;
        ctx.fillStyle = 'rgba(186,130,255,' + (0.10*pulse*(1 - k*0.22)).toFixed(3) + ')';
        ctx.fillRect(x, vy0, bw + 0.5, vy1 - vy0);
      }
      // 세로 물결선 3겹 — 가운데가 가장 밝고 양옆은 희미하게
      for(let k=0;k<3;k++){
        const off = (k-1)*7;
        const amp = k === 1 ? 4.6 : 2.6;
        const sp = k === 1 ? 5.2 : 4.1;
        ctx.beginPath();
        for(let y = vy0; y <= vy1; y += 14){
          const ph = y*0.038 + t*sp + k*2.3 + e*1.1;
          const x = ex + off + Math.sin(ph)*amp + Math.sin(y*0.013 - t*1.7 + k)*amp*0.35;
          if(y === vy0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(208,166,255,' + ((k === 1 ? 0.50 : 0.23)*pulse).toFixed(3) + ')';
        ctx.lineWidth = k === 1 ? 2.4 : 1.2;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
function drawZoneBand(z, x0v, x1v, y0, y1, fill, edge, label, t){
  const a = Math.max(z[0], x0v), b = Math.min(z[1], x1v);
  if(b <= a) return;
  ctx.fillStyle = fill; ctx.fillRect(a, y0, b - a, y1 - y0);
  if(edge){
    ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.setLineDash([8, 10]); ctx.lineDashOffset = -t*20;
    for(const ex of z){ if(ex >= x0v && ex <= x1v){ ctx.beginPath(); ctx.moveTo(ex, y0); ctx.lineTo(ex, y1); ctx.stroke(); } }
    ctx.setLineDash([]);
  }
  if(label){
    const lx = clamp(z[0] + (z[1]-z[0])/2, x0v + 60, x1v - 60);
    if(Math.abs(camX - lx) < visW*0.6){
      const lw = Math.max(84, label.length*12 + 18);
      ctx.font = '700 13px ' + F_PIX; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(10,16,34,.72)'; rr(ctx, lx - lw/2, y0 + 10, lw, 22, 11); ctx.fill();
      ctx.strokeStyle = 'rgba(140,220,255,.8)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#d8f6ff'; ctx.fillText(label, lx, y0 + 21.5);
    }
  }
}
function drawStageFx(t){
  const s = stData; if(!s) return;
  const x0v = camX - visW/2 - 40, x1v = camX + visW/2 + 40;
  const y0 = camY - visH/2 - 16, y1 = camY + visH/2 + 16;
  ctx.save();
  // 부력 구역
  if(s.buoyZones) for(const z of s.buoyZones){
    drawZoneBand(z, x0v, x1v, y0, y1, 'rgba(90,230,220,0.055)', 'rgba(140,250,240,' + (0.28 + 0.1*Math.sin(t*2.4)).toFixed(3) + ')', '부력 ↑', t);
    const a = Math.max(z[0], x0v), b = Math.min(z[1], x1v); if(b <= a) continue;
    for(let i=0;i<7;i++){ const bx = z[0] + hash(i*3.7 + z[0])*(z[1]-z[0]); if(bx < a || bx > b) continue;
      const by = y1 - (((t*34 + i*53) % (y1 - y0)) + (y1 - y0)) % (y1 - y0);
      ctx.strokeStyle = 'rgba(170,255,246,.4)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(bx + Math.sin(t*1.6+i)*8, by, 2.6 + hash(i)*1.8, 0, TAU); ctx.stroke(); }
  }
  // 점프 반전 구역
  if(s.mirrorJumpZones) for(const z of s.mirrorJumpZones){
    drawZoneBand(z, x0v, x1v, y0, y1, 'rgba(200,225,255,0.06)', 'rgba(220,240,255,' + (0.30 + 0.12*Math.sin(t*3.1)).toFixed(3) + ')', '점프 반전!', t);
    const a = Math.max(z[0], x0v), b = Math.min(z[1], x1v); if(b <= a) continue;
    for(let k=0;k<4;k++){ const xx = z[0] + ((hash(k*5.1)*0.8 + 0.1) * (z[1]-z[0])); if(xx < a || xx > b) continue; const yy = y0 + 60 + ((t*40 + k*90) % Math.max(80, y1 - y0 - 120));
      ctx.fillStyle = 'rgba(255,255,255,.20)'; ctx.fillRect(xx, yy, 26, 2); }
  }
  // 관성 구역
  if(s.inertiaZones) for(const z of s.inertiaZones){
    drawZoneBand(z, x0v, x1v, y0, y1, 'rgba(150,120,255,0.055)', 'rgba(190,170,255,' + (0.28 + 0.10*Math.sin(t*2.2)).toFixed(3) + ')', '저중력 관성', t);
  }
  // 상하 조류
  if(s.currents) for(const c of s.currents){
    const a = Math.max(c.x0, x0v), b = Math.min(c.x1, x1v);
    if(b <= a) continue;
    ctx.fillStyle = c.dir < 0 ? 'rgba(120,240,220,0.045)' : 'rgba(255,150,90,0.045)';
    ctx.fillRect(a, y0, b - a, y1 - y0);
    ctx.strokeStyle = c.flipWarn ? 'rgba(255,220,120,.7)' : (c.dir < 0 ? 'rgba(150,250,235,.42)' : 'rgba(255,180,120,.42)');
    ctx.lineWidth = 2; ctx.setLineDash([8, 10]); ctx.lineDashOffset = c.dir < 0 ? t*40 : -t*40;
    for(const ex of [c.x0, c.x1]){ if(ex >= x0v && ex <= x1v){ ctx.beginPath(); ctx.moveTo(ex, y0); ctx.lineTo(ex, y1); ctx.stroke(); } }
    ctx.setLineDash([]);
    for(let i=0;i<9;i++){
      const ax0 = c.x0 + hash(i*3.1 + c.x0)*Math.max(1, c.x1 - c.x0);
      if(ax0 < a || ax0 > b) continue;
      let u = ((t*(c.dir<0?0.55:0.5) + i*0.37) % 1); if(u < 0) u += 1;
      const ay0 = c.dir < 0 ? y1 - u*(y1 - y0) : y0 + u*(y1 - y0);
      ctx.strokeStyle = c.dir < 0 ? 'rgba(160,255,240,.5)' : 'rgba(255,190,130,.5)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ax0, ay0); ctx.lineTo(ax0, ay0 + (c.dir < 0 ? 16 : -16)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ax0 - 5, ay0 + (c.dir < 0 ? 11 : -11)); ctx.lineTo(ax0, ay0 + (c.dir < 0 ? 19 : -19)); ctx.lineTo(ax0 + 5, ay0 + (c.dir < 0 ? 11 : -11)); ctx.stroke();
    }
  }
  // 횡풍
  if(s.winds) for(const w of s.winds){
    const a = Math.max(w.x0, x0v), b = Math.min(w.x1, x1v);
    if(b <= a) continue;
    ctx.fillStyle = w.dir < 0 ? 'rgba(200,240,255,0.04)' : 'rgba(220,255,210,0.04)';
    ctx.fillRect(a, y0, b - a, y1 - y0);
    ctx.strokeStyle = w.flipWarn ? 'rgba(255,225,130,.75)' : 'rgba(230,250,255,.32)'; ctx.lineWidth = 2; ctx.setLineDash([10, 10]);
    for(const ex of [w.x0, w.x1]){ if(ex >= x0v && ex <= x1v){ ctx.beginPath(); ctx.moveTo(ex, y0); ctx.lineTo(ex, y1); ctx.stroke(); } }
    ctx.setLineDash([]);
    for(let i=0;i<10;i++){
      const len = 46 + hash(i*2.7 + w.x0)*54;
      const u = ((t*(0.55 + hash(i)*0.4) + i*0.29) % 1); if(u < 0) u += 1;
      const sx = w.dir > 0 ? (w.x0 - len) + u*(w.x1 - w.x0 + len*2) : w.x1 + len - u*(w.x1 - w.x0 + len*2);
      if(sx + len < a - 30 || sx > b + 30) continue;
      const syy = y0 + 40 + hash(i*4.3 + w.x0)*(y1 - y0 - 80);
      ctx.strokeStyle = w.flipWarn ? 'rgba(255,230,140,.45)' : 'rgba(255,255,255,.30)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(sx, syy); ctx.lineTo(sx + w.dir*len, syy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx + w.dir*(len - 8), syy - 5); ctx.lineTo(sx + w.dir*len, syy); ctx.lineTo(sx + w.dir*(len - 8), syy + 5); ctx.stroke();
    }
    const lx = clamp(w.x0 + (w.x1 - w.x0)/2, x0v + 70, x1v - 70);
    if(Math.abs(camX - lx) < visW*0.6){
      ctx.font = '700 13px ' + F_PIX; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(10,20,34,.72)'; rr(ctx, lx - 44, y0 + 10, 88, 22, 11); ctx.fill();
      ctx.strokeStyle = 'rgba(200,240,255,.8)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#e8fbff'; ctx.fillText(w.dir > 0 ? 'WIND ▶▶' : '◀◀ WIND', lx, y0 + 21.5);
    }
  }
  // 상승 기류
  if(s.updrafts) for(const u of s.updrafts){
    if(u.x + u.w < x0v || u.x > x1v) continue;
    const ub = Math.max(u.yTop, y0), ue = Math.min(u.yBot, y1);
    if(ue > ub){
      const gr = ctx.createLinearGradient(0, ub, 0, ue);
      gr.addColorStop(0, 'rgba(210,250,255,0.02)'); gr.addColorStop(1, 'rgba(210,250,255,0.12)');
      ctx.fillStyle = gr; ctx.fillRect(u.x, ub, u.w, ue - ub);
    }
    ctx.strokeStyle = 'rgba(220,250,255,.36)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
    for(const ex of [u.x, u.x + u.w]){ if(ex >= x0v && ex <= x1v){ ctx.beginPath(); ctx.moveTo(ex, y0); ctx.lineTo(ex, y1); ctx.stroke(); } }
    ctx.setLineDash([]);
    for(let i=0;i<6;i++){
      const px = u.x + 8 + hash(i*3.3 + u.x)*Math.max(1, u.w - 16);
      let v = ((t*0.9 + i*0.23) % 1); if(v < 0) v += 1;
      const py = u.yBot - v*(u.yBot - u.yTop);
      if(py < y0 - 20 || py > y1 + 20) continue;
      ctx.strokeStyle = 'rgba(230,252,255,.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, py + 18); ctx.lineTo(px, py); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - 6, py + 7); ctx.lineTo(px, py); ctx.lineTo(px + 6, py + 7); ctx.stroke();
    }
  }
  // 테슬라 코일
  if(s.teslas) for(const ts of s.teslas){
    if(ts.x < x0v - 60 || ts.x > x1v + 60) continue;
    const gy = groundTopAt(ts.x);
    const baseY = gy != null ? gy : ts.y + ts.r + 42;
    ctx.save();
    // base
    ctx.fillStyle = '#1a1640'; rr(ctx, ts.x - 26, baseY - 14, 52, 14, 4); ctx.fill();
    ctx.strokeStyle = '#8a7cf0'; ctx.lineWidth = 2; rr(ctx, ts.x - 26, baseY - 14, 52, 14, 4); ctx.stroke();
    // coil pillar
    const ph = Math.max(10, baseY - 14 - (ts.y + ts.r));
    ctx.fillStyle = '#2a2460'; ctx.fillRect(ts.x - 8, ts.y + ts.r, 16, ph);
    for(let k=0;k<Math.max(1, Math.floor(ph/8)); k++){ ctx.strokeStyle = 'rgba(190,175,255,.65)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(ts.x, ts.y + ts.r + 6 + k*8, 13, 4, 0, 0, TAU); ctx.stroke(); }
    // orb
    drawGlow(ts.x, ts.y, ts.r*1.9 + ts.pulse*20, 'gold', 0.34 + 0.16*Math.sin(t*5) + ts.pulse*0.3);
    const og = ctx.createRadialGradient(ts.x - ts.r*0.3, ts.y - ts.r*0.3, 2, ts.x, ts.y, ts.r);
    og.addColorStop(0, '#fffbd0'); og.addColorStop(0.5, '#ffe14d'); og.addColorStop(1, '#b0721a');
    ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ts.x, ts.y, ts.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3a2a06'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(ts.x, ts.y, ts.r, 0, TAU); ctx.stroke();
    // arcs (visible always to read as hazard)
    ctx.strokeStyle = 'rgba(255,244,150,' + (0.5 + 0.4*Math.sin(t*22 + ts.x)).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for(let i=0;i<3;i++){ const a0 = t*3 + i*2.1; ctx.beginPath(); ctx.moveTo(ts.x + Math.cos(a0)*ts.r*0.6, ts.y + Math.sin(a0)*ts.r*0.6); ctx.lineTo(ts.x + Math.cos(a0+0.6)*ts.r*1.5, ts.y + Math.sin(a0+0.6)*ts.r*1.5); ctx.lineTo(ts.x + Math.cos(a0+1.1)*ts.r*1.15, ts.y + Math.sin(a0+1.1)*ts.r*1.15); ctx.stroke(); }
    ctx.restore();
  }
  // 차오르는 마그마
  if(s.riseLava) for(const rl of s.riseLava){
    if(rl.x + rl.w < x0v || rl.x > x1v) continue;
    if(rl.y >= s.bottom + 100) continue;
    const bot = camY + visH/2 + 80;
    if(rl.y < bot){
      const lgr = ctx.createLinearGradient(0, rl.y, 0, rl.y + 180);
      lgr.addColorStop(0, '#ffe066'); lgr.addColorStop(0.14, '#ff7a1f'); lgr.addColorStop(0.5, '#c9280c'); lgr.addColorStop(1, '#4a0806');
      ctx.fillStyle = lgr; ctx.fillRect(rl.x, rl.y, rl.w, Math.max(0, bot - rl.y));
      ctx.fillStyle = 'rgba(255,244,170,.92)'; ctx.beginPath(); ctx.moveTo(rl.x, rl.y + 4);
      for(let x = rl.x; x <= rl.x + rl.w; x += 16){ ctx.lineTo(x, rl.y + 4 + Math.sin(t*6 + x*0.05)*3); }
      ctx.lineTo(rl.x + rl.w, rl.y + 14); ctx.lineTo(rl.x, rl.y + 14); ctx.closePath(); ctx.fill();
      if(!rl.on){
        ctx.fillStyle = 'rgba(255,220,150,.75)'; ctx.font = '700 12px ' + F_PIX; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('진입하면 마그마가 차오른다!', rl.x + rl.w/2, rl.y - 14);
      }
    }
  }
  ctx.restore();
}
function drawStageScreenFx(){
  const s = stData, p = player; if(!s || !p) return;
  if(s.blackout){
    const ph = blackoutPhase(s);
    if(ph.st === 1){
      const fl = 0.05 + 0.07*Math.abs(Math.sin(S.t*30));
      ctx.fillStyle = 'rgba(6,8,24,' + (fl * ph.k).toFixed(3) + ')'; ctx.fillRect(0,0,W,H);
    } else if(ph.st === 2){
      const fade = Math.min(1, ph.k*6) * Math.min(1, (1-ph.k)*8);
      const dark = 0.80 * (0.86 + 0.14*Math.abs(Math.sin(S.t*24)));
      ctx.fillStyle = 'rgba(3,4,14,' + (dark * fade).toFixed(3) + ')'; ctx.fillRect(0,0,W,H);
      const sx = W/2 + (p.x + p.w/2 - camX) * scale, sy = H/2 + (p.y + p.h/2 - camY) * scale;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawGlow(sx, sy, 170, 'cyan', 0.34 * fade);
      drawGlow(sx, sy, 72, 'white', 0.30 * fade);
      ctx.restore();
      const fl = ((S.t * 1.7) % 1);
      if(fl < 0.05){ ctx.fillStyle = 'rgba(200,220,255,' + (0.10 + 0.06*Math.sin(S.t*90)).toFixed(3) + ')'; ctx.fillRect(0,0,W,H); }
    }
  }
}

function drawWorld(){
  const s = stData, t = levelT, A = BG_ART[s.theme];
  const left = camX - visW/2 - 90, right = camX + visW/2 + 90;
  for(const sg of s.signs){ if(sg.x > left && sg.x < right) drawSign(sg); }
  for(const ph of s.phantoms){ if(ph.x + ph.w > left && ph.x < right) drawPlat(ph.x, ph.y, ph.w, ph.h, A, 'phantom', t); }
  for(const o of s.solids){
    if(o.kind === 'seesaw' && o.pivotX + o.half + 40 > left && o.pivotX - o.half - 40 < right) drawSeesaw(o, t);
  }
  for(const o of s.solids){
    if(o.x + o.w < left || o.x > right) continue;
    if(o.kind === 'ghost'){ if(o.hitT > 0) drawGhost(o, t); continue; }
    drawSolid(o, A, t);
  }
  drawRevZoneEdges(t);
  drawLowGZones(t);
  drawStageFx(t);
  for(const pd of s.pads){ if(pd.x + pd.w > left && pd.x < right) drawPad(pd, t); }
  for(const h of s.hazards){
    if(h.kind === 'spike'){ if(h.x + h.w > left && h.x < right) drawSpikes(h.x,h.y,h.w,h.h,h.dir,A.spike,A.spikeDark); }
    else if(h.x + (h.w||0) > left - 60 && h.x < right + 60) drawHazard(h, A, t);
  }
  for(const c of s.coins){ if(!c.used && c.x > left && c.x < right) drawCoin(c, t); }
  for(const f of s.flags){ if(f.state !== 'gone' && f.x > left - 70 && f.x < right + 70) drawFlag(f, t); }
  for(const sw of s.saws){ if(sw.x + sw.r > left && sw.x - sw.r < right) drawSaw(sw.x, sw.y, sw.r, sw.spin, '#cfd8e6', '#39425a'); }
  if(s.chaser && s.chaser.x > left - 80) drawChaser(s.chaser, t);
  if(player && (!player.dead || hitstop > 0)) drawPlayer(t);
  drawParts();
  drawTips();
  if(fc.active && ((fc.phase === 'banner' && fc.t > 0.5) || fc.phase === 'drop')){ const fgy = groundTopAt(fc.x + 46); drawSpikeMarker(fc.x, 92, t, fgy == null ? 0 : fgy); }
}

/* ══════════════════════════════════════════════════════════════════
   ART · 테마 타일/오브젝트 스프라이트 (월드 좌표 스프라이트를 오프스크린 캐시)
   ══════════════════════════════════════════════════════════════════ */
function wSprite(key, wW, hW, drawFn){
  let sp = spriteCache[key];
  if(sp) return sp;
  const k = DPR * scale;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(wW*k)); c.height = Math.max(1, Math.ceil(hW*k));
  const g = c.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0);
  try{ drawFn(g); }catch(e){}
  c._ww = wW; c._wh = hW;
  spriteCache[key] = c;
  return c;
}
const TILE_ART = {
  candy:  { cap:'#82a652', capHi:'#cbe08e', capSh:'#5c7c3c', capDeep:'#3b5526',
            rock:'#7f6f5d', rockHi:'#a9977e', rockSh:'#54483a', rockDeep:'#2f2821', rockLine:'#191410', accent:'#f4e6b4' },
  purple: { cap:'#70619e', capHi:'#b7a8e0', capSh:'#4c3f73', capDeep:'#2c264b',
            rock:'#474b6d', rockHi:'#6e7298', rockSh:'#2b2f4c', rockDeep:'#14162c', rockLine:'#0a0b18', accent:'#d9a6ff' },
  cavern: { cap:'#41776d', capHi:'#84bca6', capSh:'#284d45', capDeep:'#16302c',
            rock:'#284650', rockHi:'#426c77', rockSh:'#172e37', rockDeep:'#09181e', rockLine:'#040e12', accent:'#8ef0e2' },
  night:  { cap:'#52848a', capHi:'#9ad3cd', capSh:'#35575e', capDeep:'#1e363d',
            rock:'#394a6f', rockHi:'#5c72a0', rockSh:'#222e4e', rockDeep:'#0e132a', rockLine:'#050814', accent:'#c9b6ff' },
  hell:   { cap:'#633c2c', capHi:'#9e593b', capSh:'#3c2117', capDeep:'#200e09',
            rock:'#402c28', rockHi:'#68463a', rockSh:'#241716', rockDeep:'#0e0808', rockLine:'#040202', accent:'#ff9a3c' },
  ice:    { cap:'#cfefff', capHi:'#ffffff', capSh:'#8fc6e6', capDeep:'#5a93b8',
            rock:'#3a6f92', rockHi:'#69a4c8', rockSh:'#234c6c', rockDeep:'#102c46', rockLine:'#07182a', accent:'#bff3ff' },
  cyber:  { cap:'#ff5df0', capHi:'#ffb8ff', capSh:'#a02a9e', capDeep:'#52104e',
            rock:'#2a2350', rockHi:'#4a427c', rockSh:'#17132e', rockDeep:'#0b081b', rockLine:'#04030c', accent:'#3df5ff' },
  desert: { cap:'#c99a58', capHi:'#f2d195', capSh:'#8a6234', capDeep:'#5a3c1e',
            rock:'#8a5a34', rockHi:'#b98858', rockSh:'#5a3820', rockDeep:'#2e1a0e', rockLine:'#140a04', accent:'#ffcf8a' },
  space:  { cap:'#7d7cff', capHi:'#c9c8ff', capSh:'#4a4a9e', capDeep:'#28285e',
            rock:'#2a2f60', rockHi:'#4c5490', rockSh:'#161a3c', rockDeep:'#0a0c22', rockLine:'#03040e', accent:'#7de8ff' },
  abyss:  { cap:'#8a2a52', capHi:'#e07aa0', capSh:'#5a1836', capDeep:'#330b1e',
            rock:'#3a1a2a', rockHi:'#6a2f4c', rockSh:'#220e19', rockDeep:'#12050c', rockLine:'#070206', accent:'#ff9bb8' },
  aqua:   { cap:'#3fb8ac', capHi:'#9af2e4', capSh:'#267a72', capDeep:'#124a46',
            rock:'#124650', rockHi:'#267686', rockSh:'#0a2e36', rockDeep:'#04181e', rockLine:'#020d12', accent:'#7ff0e0' },
  clock:  { cap:'#c08a3a', capHi:'#ffdf9a', capSh:'#7a5320', capDeep:'#4a3010',
            rock:'#4a3218', rockHi:'#7a562c', rockSh:'#2e1e0e', rockDeep:'#170d06', rockLine:'#0a0502', accent:'#ffd166' },
  mirror: { cap:'#a8c8e8', capHi:'#f2fbff', capSh:'#6a8eb4', capDeep:'#3e5c7e',
            rock:'#2c4560', rockHi:'#4e7090', rockSh:'#1a2c44', rockDeep:'#0c1628', rockLine:'#050a14', accent:'#e0f4ff' },
  volt:   { cap:'#8a7cf0', capHi:'#d0c8ff', capSh:'#5448a8', capDeep:'#2e2870',
            rock:'#1e1a44', rockHi:'#3a327a', rockSh:'#121030', rockDeep:'#080618', rockLine:'#030210', accent:'#ffe14d' },
  wind:   { cap:'#7aa85c', capHi:'#c4e896', capSh:'#4e7a3a', capDeep:'#2e4e26',
            rock:'#46603a', rockHi:'#6e8e58', rockSh:'#2c3e24', rockDeep:'#161f12', rockLine:'#080e06', accent:'#dff6a8' },
  magma:  { cap:'#c85a2a', capHi:'#ffb066', capSh:'#7a3212', capDeep:'#44180a',
            rock:'#2a1614', rockHi:'#4e2a22', rockSh:'#180c0b', rockDeep:'#0b0504', rockLine:'#040202', accent:'#ff8a3d' },
  library:{ cap:'#9a6a34', capHi:'#e8c080', capSh:'#5e3e1c', capDeep:'#38220e',
            rock:'#3e2814', rockHi:'#684626', rockSh:'#28180c', rockDeep:'#140c06', rockLine:'#080402', accent:'#ffd28a' },
  synth:  { cap:'#ff5df0', capHi:'#ffc0ff', capSh:'#a02a9e', capDeep:'#56105a',
            rock:'#1c0e38', rockHi:'#38206a', rockSh:'#100824', rockDeep:'#080414', rockLine:'#03020a', accent:'#3df5ff' },
  orbit:  { cap:'#7a9ad8', capHi:'#cfe2ff', capSh:'#4a6a9e', capDeep:'#283e68',
            rock:'#1e2a4e', rockHi:'#3a4c7e', rockSh:'#121a36', rockDeep:'#080d1e', rockLine:'#02040c', accent:'#8fd8ff' },
  finale: { cap:'#c8302a', capHi:'#ff8a70', capSh:'#7a1412', capDeep:'#440808',
            rock:'#2a0c10', rockHi:'#521a1e', rockSh:'#180608', rockDeep:'#0c0304', rockLine:'#040101', accent:'#ffe066' },
};
for(const _tk in TILE_ART){ const _T = TILE_ART[_tk]; _T.bodyDeep = shade(_T.rockDeep, -0.10); }

/* ── 깔끔한 셀 셰이딩 지형 ─────────────────────────────────────────────
   · 윗면 잔디/이끼/암반 캡은 128px 타일(유기적 실루엣, 배경과 딱 떨어지는 대비)
   · 몸통은 반복 타일 대신 지면 전체에 걸친 단일 수직 그라데이션(rock → rockSh → rockDeep)
   · 아주 절제된 미세 돌/균열 포인트만 256px 타일에 담아 은은하게 얹는다 (가로 지층·얼룩 제거) */
function _groundTopPath(g, SF, topOff, botOff, seed){
  g.beginPath(); g.moveTo(0, SF + topOff);
  for(let x=0;x<=128;x+=4) g.lineTo(x, SF + topOff + Math.sin(x*0.11+seed)*0.8 + Math.sin(x*0.27+seed*2)*0.4);
  for(let x=128;x>=0;x-=4) g.lineTo(x, SF + botOff + Math.sin(x*0.14+seed+0.5)*0.75 + (hash(x*0.33+seed)*1.1-0.55));
  g.closePath();
}

function drawGroundTopArt(g, th){
  const T = TILE_ART[th] || TILE_ART.candy;
  const TW = 128, SF = 10;   // surface line at y=SF (sprite is drawn at o.y - 10 → surface at o.y)
  // 캡 아래 얇은 그림자 띠 — 지면 바로 밑을 어둡게 눌러 캡과 몸통 경계를 깔끔하게
  const ao = g.createLinearGradient(0, SF, 0, SF + 15);
  ao.addColorStop(0, 'rgba(5,3,10,.58)'); ao.addColorStop(0.5, 'rgba(5,3,10,.26)'); ao.addColorStop(1, 'rgba(5,3,10,0)');
  g.fillStyle = ao; g.fillRect(0, SF, TW, 15);
  // 캡 실루엣 4겹: 어두운 외곽 → 아래 그늘 → 본톤 → 윗면 하이라이트
  g.fillStyle = 'rgba(10,7,16,.85)'; _groundTopPath(g, SF, -5.2, 3.0, 0.6); g.fill();
  g.fillStyle = T.capDeep; _groundTopPath(g, SF, -5.4, 1.9, 0.6); g.fill();
  g.fillStyle = T.capSh;   _groundTopPath(g, SF, -5.8, 1.0, 0.6); g.fill();
  g.fillStyle = T.cap;     _groundTopPath(g, SF, -6.2, -0.4, 0.6); g.fill();
  g.fillStyle = T.capHi;   g.globalAlpha = 0.78; _groundTopPath(g, SF, -6.2, -4.7, 0.6); g.fill(); g.globalAlpha = 1;
  // 윗면 또렷한 수평 라인(지면 경계)
  g.fillStyle = 'rgba(255,255,255,.20)'; g.fillRect(0, SF + 1.1, TW, 0.8);
  // ── 테마별 절제된 디테일
  if(th === 'candy'){
    for(let i=0;i<10;i++){
      const x = i*13 + 3 + hash(i*3.1+1)*5, hh = 4 + hash(i*5.3)*5, lean = (i%2 ? 3 : -3);
      g.strokeStyle = i%3===0 ? T.capHi : (i%3===1 ? T.cap : T.capSh);
      g.lineWidth = 1.3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, SF - 5); g.quadraticCurveTo(x + lean*0.5, SF - 5 - hh*0.6, x + lean, SF - 5 - hh); g.stroke();
    }
    for(const fx of [34, 98]){ g.fillStyle = '#f4efd8'; g.beginPath(); g.arc(fx, SF - 5, 1.8, 0, TAU); g.fill(); g.fillStyle = '#e8c05a'; g.beginPath(); g.arc(fx, SF - 5, 0.85, 0, TAU); g.fill(); }
  } else if(th === 'purple'){
    for(const dx2 of [20, 68, 108]){ g.fillStyle = T.accent; g.globalAlpha = 0.75; g.beginPath(); g.arc(dx2, SF - 2.6, 1.5, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    for(let i=0;i<6;i++){ const x = i*21 + 8; g.fillStyle = i%2 ? T.capHi : T.capSh; g.globalAlpha = 0.42; g.beginPath(); g.ellipse(x, SF - 1.5, 5 + hash(i*2.3)*3, 1.6, 0, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  } else if(th === 'cavern'){
    for(const cx of [18, 58, 100]){
      const cw = 4.2 + hash(cx)*2.6, chh = 6 + hash(cx*1.7)*5;
      g.fillStyle = T.accent; g.globalAlpha = 0.88;
      g.beginPath(); g.moveTo(cx-cw/2, SF-4); g.lineTo(cx, SF-4-chh); g.lineTo(cx+cw/2, SF-4); g.closePath(); g.fill();
      g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.72)';
      g.beginPath(); g.moveTo(cx-cw/2, SF-4); g.lineTo(cx, SF-4-chh); g.lineTo(cx-cw*0.1, SF-4); g.closePath(); g.fill();
      g.strokeStyle = T.capDeep; g.globalAlpha = 0.8; g.lineWidth = 0.9; g.beginPath(); g.moveTo(cx-cw/2, SF-4); g.lineTo(cx, SF-4-chh); g.lineTo(cx+cw/2, SF-4); g.stroke(); g.globalAlpha = 1;
    }
    for(let i=0;i<5;i++){ g.fillStyle = 'rgba(170,240,230,.5)'; g.beginPath(); g.arc(i*27+8, SF-1.5+hash(i*3.3)*2, 0.9, 0, TAU); g.fill(); }
  } else if(th === 'night'){
    for(const sx of [18, 54, 90, 118]){ g.fillStyle = 'rgba(230,240,255,.82)'; g.fillRect(sx, SF-8.4, 1.5, 2); g.fillRect(sx-2, SF-7.9, 5.4, 0.7); }
    for(let i=0;i<5;i++){ const x = i*25 + 10; g.fillStyle = T.capHi; g.globalAlpha = 0.4; g.beginPath(); g.ellipse(x, SF - 1.6, 5 + hash(i*1.7)*3, 1.5, 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
  } else if(th === 'hell'){
    for(const cx of [16, 62, 106]){
      g.strokeStyle = T.accent; g.lineWidth = 1.5; g.lineCap = 'round'; g.globalAlpha = 0.75;
      g.beginPath(); g.moveTo(cx, SF-4); g.lineTo(cx+4, SF); g.lineTo(cx+1, SF+4); g.lineTo(cx+5, SF+8); g.stroke(); g.globalAlpha = 1;
    }
    for(let i=0;i<5;i++){ g.fillStyle = 'rgba(255,190,90,.42)'; g.beginPath(); g.arc(i*26+10, SF+6+hash(i)*4, 1.2, 0, TAU); g.fill(); }
  } else if(th === 'ice'){
    for(const cx of [12, 48, 86, 116]){ g.fillStyle = '#ffffff'; g.globalAlpha = 0.75; g.beginPath(); g.moveTo(cx-3, SF-4); g.lineTo(cx, SF-10-hash(cx)*4); g.lineTo(cx+3, SF-4); g.closePath(); g.fill(); }
    g.globalAlpha = 1; for(let i=0;i<5;i++){ g.fillStyle = 'rgba(190,240,255,.7)'; g.beginPath(); g.arc(i*27+10, SF+2+hash(i)*2, 1.1, 0, TAU); g.fill(); }
  } else if(th === 'cyber'){
    g.strokeStyle = T.accent; g.lineWidth = 1.5; g.globalAlpha = 0.7; g.lineCap = 'round';
    for(const cx of [16, 60, 104]){ g.beginPath(); g.moveTo(cx, SF-4); g.lineTo(cx+8, SF-4); g.lineTo(cx+12, SF+2); g.stroke(); }
    g.globalAlpha = 1; for(const dx2 of [40, 92]){ g.fillStyle = '#ff5df0'; g.globalAlpha = 0.8; g.beginPath(); g.arc(dx2, SF-2, 1.5, 0, TAU); g.fill(); } g.globalAlpha = 1;
  } else if(th === 'desert'){
    for(let i=0;i<8;i++){ g.fillStyle = i%2 ? T.capHi : T.capSh; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(i*16+8, SF-2, 6+hash(i)*3, 1.7, 0, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  } else if(th === 'space'){
    for(const sx of [14, 46, 82, 110]){ g.fillStyle = 'rgba(230,240,255,.9)'; g.fillRect(sx, SF-8, 1.6, 2.2); g.fillRect(sx-2.2, SF-7.4, 6, 0.8); }
    for(let i=0;i<4;i++){ g.fillStyle = T.accent; g.globalAlpha = 0.5; g.beginPath(); g.arc(i*30+12, SF-2, 1.1, 0, TAU); g.fill(); } g.globalAlpha = 1;
  } else if(th === 'abyss'){
    for(const cx of [14, 58, 104]){ g.fillStyle = T.accent; g.globalAlpha = 0.75; g.beginPath(); g.moveTo(cx, SF-9); g.lineTo(cx+5, SF-4); g.lineTo(cx, SF+1); g.lineTo(cx-5, SF-4); g.closePath(); g.fill(); }
    g.globalAlpha = 1; for(let i=0;i<5;i++){ g.fillStyle = 'rgba(255,130,170,.4)'; g.beginPath(); g.arc(i*26+12, SF+6+hash(i)*4, 1.2, 0, TAU); g.fill(); }
  }
}

function drawGroundBodyArt(g, th){
  // 미세 돌/균열 포인트 타일 (256×256, 투명 배경) — 몸통 그라데이션 위에 은은하게만 얹는다
  const T = TILE_ART[th] || TILE_ART.candy;
  const TW = 256, TH = 256;
  for(let i=0;i<14;i++){
    const px = hash(i*3.1+th.length)*TW, py = hash(i*7.7+5)*TH, r = 0.8 + hash(i*4.1)*1.3;
    g.fillStyle = i%3===0 ? T.rockHi : T.rockLine; g.globalAlpha = 0.10 + hash(i*1.3)*0.10;
    g.beginPath(); g.ellipse(px, py, r*1.6, r, hash(i)*2, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  g.strokeStyle = T.rockLine; g.globalAlpha = 0.20; g.lineWidth = 1.1; g.lineJoin = 'round';
  for(let i=0;i<2;i++){
    let x = hash(i*9.1+5)*TW, y = 20 + hash(i*2.3+8)*TH*0.55;
    g.beginPath(); g.moveTo(x, y);
    for(let k=0;k<3;k++){ x += (hash(i*3.7+k*1.9)-0.5)*20; y += 8 + hash(i*5.1+k)*10; g.lineTo(x, y); }
    g.stroke();
  }
  g.globalAlpha = 1;
  // 테마 점 포인트 (아주 드물게)
  if(th === 'purple'){
    for(let i=0;i<3;i++){ g.fillStyle = T.accent; g.globalAlpha = 0.34; g.beginPath(); g.arc((i*83+30)%TW, 30+hash(i*3.7)*190, 1.3, 0, TAU); g.fill(); } g.globalAlpha = 1;
  } else if(th === 'cavern'){
    for(let i=0;i<2;i++){ const gx = (i*117+40)%TW, gy = 40+hash(i*4.3)*170; g.fillStyle = T.accent; g.globalAlpha = 0.28; g.beginPath(); g.moveTo(gx-3, gy+8); g.lineTo(gx, gy); g.lineTo(gx+3, gy+8); g.closePath(); g.fill(); } g.globalAlpha = 1;
  } else if(th === 'night'){
    for(let i=0;i<3;i++){ g.fillStyle = 'rgba(210,220,255,.32)'; g.beginPath(); g.arc((i*67+23)%TW, 30+hash(i*3.1)*200, 1.1, 0, TAU); g.fill(); }
  } else if(th === 'hell'){
    g.strokeStyle = T.accent; g.lineWidth = 1.3; g.lineCap = 'round'; g.globalAlpha = 0.32;
    g.beginPath(); g.moveTo(70, 60); g.lineTo(75, 84); g.lineTo(71, 108); g.stroke(); g.globalAlpha = 1;
  }
}

function getGroundTop(th){ return wSprite('gtop|'+th, 128, 40, g => drawGroundTopArt(g, th)); }
function getGroundDetail(th){ return wSprite('gdet|'+th, 256, 256, g => drawGroundBodyArt(g, th)); }

// 지면 몸통: 반복 줄무늬 없이 지면 전체를 가로지르는 단일 수직 그라데이션 + 은은한 디테일 + 윗면 캡
function paintGroundInterior(x0, x1, yTop, y1, th){
  if(x1 <= x0 || y1 <= yTop + 1) return;
  const T = TILE_ART[th] || TILE_ART.candy;
  const gh = Math.min(Math.max(220, y1 - yTop), 520);
  const gr = ctx.createLinearGradient(0, yTop, 0, yTop + gh);
  gr.addColorStop(0, T.rock); gr.addColorStop(0.24, T.rockSh); gr.addColorStop(0.58, T.rockDeep); gr.addColorStop(1, T.bodyDeep || T.rockDeep);
  ctx.fillStyle = gr; ctx.fillRect(x0, yTop + 0.5, x1 - x0, y1 - yTop);
  const det = getGroundDetail(th);
  const dy0 = yTop + 22;
  for(let ty = dy0; ty < y1; ty += 256){
    for(let tx = Math.floor(x0/256)*256; tx < x1; tx += 256) ctx.drawImage(det, tx, ty, 256, 256);
  }
  const top = getGroundTop(th);
  for(let tx = Math.floor(x0/128)*128; tx < x1; tx += 128) ctx.drawImage(top, tx, yTop - 10, 128, 40);
}

const PLAT_PAL = {
  candy:  { hi:'#e6d6b6', base:'#c2ab86', top:'#8c775a', dark:'#5a4a38', outline:'#241c14', rim:'#7c9e4a', rimHi:'#bcd080', accent:'#f4e6b4', face:'#a48d6e' },
  purple: { hi:'#b3b6d4', base:'#6c7094', top:'#484c6e', dark:'#2b2e4c', outline:'#101124', rim:'#8a7cc2', rimHi:'#c6bbf0', accent:'#d9a6ff', face:'#3d4162' },
  cavern: { hi:'#9ed8ce', base:'#426e77', top:'#2b4c55', dark:'#172e35', outline:'#071218', rim:'#59a796', rimHi:'#9fe0c8', accent:'#8ef0e2', face:'#254650' },
  night:  { hi:'#a9bce6', base:'#4b6392', top:'#31436a', dark:'#1b2846', outline:'#080c1c', rim:'#5f8a90', rimHi:'#a5dcd4', accent:'#c9b6ff', face:'#26386a' },
  hell:   { hi:'#e0a27a', base:'#77402f', top:'#4a251e', dark:'#2a1412', outline:'#0c0505', rim:'#c8562a', rimHi:'#ffb066', accent:'#ffb347', face:'#4a241e' },
  ice:    { hi:'#ffffff', base:'#bfeaff', top:'#6fb4d8', dark:'#3a7296', outline:'#0c2a44', rim:'#9fe0f5', rimHi:'#ffffff', accent:'#bff3ff', face:'#5a9cc2' },
  cyber:  { hi:'#b8a8ff', base:'#5a3a8c', top:'#33205c', dark:'#1a1034', outline:'#07040f', rim:'#ff5df0', rimHi:'#ffb8ff', accent:'#3df5ff', face:'#3a2468' },
  desert: { hi:'#ffe7b8', base:'#c9a06a', top:'#946f42', dark:'#5e4426', outline:'#1e1208', rim:'#d9a85c', rimHi:'#ffd9a0', accent:'#ffcf8a', face:'#a07a4e' },
  space:  { hi:'#c9d6ff', base:'#4a5aa8', top:'#2a3272', dark:'#12163e', outline:'#04050f', rim:'#6b8cff', rimHi:'#b3c6ff', accent:'#7de8ff', face:'#34449a' },
  abyss:  { hi:'#ffb8d0', base:'#7a2a4c', top:'#4a1630', dark:'#260a18', outline:'#0a0208', rim:'#c9486e', rimHi:'#ff9bb8', accent:'#ff9bb8', face:'#5a1e38' },
  aqua:   { hi:'#b8fff4', base:'#3a9aa0', top:'#1e5e6c', dark:'#0c303c', outline:'#031018', rim:'#3fd0c0', rimHi:'#9af2e4', accent:'#7ff0e0', face:'#2a7886' },
  clock:  { hi:'#ffe6ae', base:'#b07a30', top:'#6e4818', dark:'#3a2410', outline:'#0e0704', rim:'#d9a84a', rimHi:'#ffe0a0', accent:'#ffd166', face:'#8a5c22' },
  mirror: { hi:'#ffffff', base:'#a8c8e8', top:'#5a7ea6', dark:'#2a4664', outline:'#08121e', rim:'#c0dcf8', rimHi:'#ffffff', accent:'#e0f4ff', face:'#7ea2c8' },
  volt:   { hi:'#d8d0ff', base:'#6a5cc8', top:'#3a307e', dark:'#1a1440', outline:'#05040f', rim:'#8a7cf0', rimHi:'#d0c8ff', accent:'#ffe14d', face:'#4e42a0' },
  wind:   { hi:'#e8ffc0', base:'#7aa858', top:'#466a34', dark:'#22361a', outline:'#070e04', rim:'#8ec468', rimHi:'#d4f0a8', accent:'#dff6a8', face:'#5c8a40' },
  magma:  { hi:'#ffd0a0', base:'#a84a24', top:'#5e2414', dark:'#2a100c', outline:'#0a0302', rim:'#e06a2e', rimHi:'#ffb066', accent:'#ff8a3d', face:'#7a3219' },
  library:{ hi:'#f4d8a8', base:'#a06c38', top:'#5e3e1e', dark:'#2e1c0c', outline:'#0a0502', rim:'#c8924e', rimHi:'#f2c888', accent:'#ffd28a', face:'#7a5028' },
  synth:  { hi:'#ffc0ff', base:'#a03aa8', top:'#5a1c6a', dark:'#260a32', outline:'#08020e', rim:'#ff5df0', rimHi:'#ffb8ff', accent:'#3df5ff', face:'#7a2a88' },
  orbit:  { hi:'#d0e4ff', base:'#5a74b0', top:'#2e4070', dark:'#141e3c', outline:'#03050c', rim:'#7a9ad8', rimHi:'#cfe2ff', accent:'#8fd8ff', face:'#42588e' },
  finale: { hi:'#ffc0a8', base:'#a83a30', top:'#5a1818', dark:'#2a0a0c', outline:'#080202', rim:'#e0503a', rimHi:'#ff9a7a', accent:'#ffe066', face:'#7a2822' },
};
const SPK_PAL = {
  candy:  { a:'#f4f1e8', b:'#c9c6bd', c:'#6e6c6a', d:'#e8a35c', e:'#7a4a22', plate:'#4a4038', plateHi:'#86786a' },
  purple: { a:'#efeaf6', b:'#b9b1cc', c:'#635b7c', d:'#c98cff', e:'#4f3a82', plate:'#3c3654', plateHi:'#726c92' },
  cavern: { a:'#e9f6f3', b:'#a8c9c4', c:'#4e7476', d:'#7fe0d0', e:'#1e5550', plate:'#1f3d44', plateHi:'#4b7e86' },
  night:  { a:'#eef1fb', b:'#b9c2dc', c:'#5c698e', d:'#a394ff', e:'#3a3a7a', plate:'#242c4e', plateHi:'#566292' },
  hell:   { a:'#fff0d2', b:'#e0b37c', c:'#854f30', d:'#ffb347', e:'#6e2a12', plate:'#3e1c16', plateHi:'#8a4a30' },
  ice:    { a:'#f2fdff', b:'#c0e8fa', c:'#5f97b8', d:'#7fe0ff', e:'#1e5570', plate:'#22455e', plateHi:'#557f9a' },
  cyber:  { a:'#fff0ff', b:'#d9a8ff', c:'#7a3b9e', d:'#ff5df0', e:'#5a1a6e', plate:'#24143c', plateHi:'#5c3b8a' },
  desert: { a:'#fff3d6', b:'#e8c088', c:'#8a6234', d:'#ff9a3c', e:'#6e3a12', plate:'#3a2212', plateHi:'#7a522c' },
  space:  { a:'#f0f4ff', b:'#b8c2f0', c:'#5a64a8', d:'#7de8ff', e:'#3a3a8a', plate:'#20264e', plateHi:'#58629a' },
  abyss:  { a:'#ffe6ef', b:'#e0a0bc', c:'#8a3a5c', d:'#ff4d6d', e:'#6e1430', plate:'#3a1224', plateHi:'#7a2a4a' },
  aqua:   { a:'#f0fffc', b:'#b8ece4', c:'#4e8a86', d:'#7ff0e0', e:'#1e5650', plate:'#123c44', plateHi:'#2e6e78' },
  clock:  { a:'#fff4dc', b:'#e8c890', c:'#8a5e2a', d:'#ffd166', e:'#6e4212', plate:'#3e2810', plateHi:'#8a5e28' },
  mirror: { a:'#ffffff', b:'#cfe4f8', c:'#6a90b8', d:'#ff7aa8', e:'#7a2a4a', plate:'#2a3e58', plateHi:'#5e7ea6' },
  volt:   { a:'#fffbd0', b:'#e0d89a', c:'#6a6240', d:'#ffe14d', e:'#4a4212', plate:'#24204a', plateHi:'#56509a' },
  wind:   { a:'#f6ffe4', b:'#cfe4a8', c:'#5e7a44', d:'#ff8a6b', e:'#7a2a1e', plate:'#2c3e20', plateHi:'#5e7e48' },
  magma:  { a:'#fff0d2', b:'#e8b87c', c:'#8a4a26', d:'#ffb347', e:'#6e2a12', plate:'#3a1612', plateHi:'#7e3a2a' },
  library:{ a:'#fff4e0', b:'#e6c898', c:'#8a6238', d:'#e8604a', e:'#6e2418', plate:'#3a2412', plateHi:'#7a5630' },
  synth:  { a:'#fff0ff', b:'#e0a8f4', c:'#8a3a9a', d:'#ff5df0', e:'#5a106a', plate:'#22103c', plateHi:'#5c388a' },
  orbit:  { a:'#f0f6ff', b:'#b8c8f0', c:'#5a6ea8', d:'#8fd8ff', e:'#2a3a7a', plate:'#1e284c', plateHi:'#4a5e92' },
  finale: { a:'#fff4e0', b:'#e8b088', c:'#8a321e', d:'#ffe066', e:'#6e2a0c', plate:'#3a1012', plateHi:'#8a2e2a' },
};

function bakePlatArt(g, w, h, th, variant){
  const P = PLAT_PAL[th] || PLAT_PAL.candy;
  const T = TILE_ART[th] || TILE_ART.candy;
  const r = Math.min(9, h*0.45);
  g.fillStyle = 'rgba(0,0,0,.38)'; rr(g, 3, 5, w, h, r); g.fill();
  const gr = g.createLinearGradient(0, 0, 0, h);
  if(variant === 'move'){
    gr.addColorStop(0, '#b9c4dc'); gr.addColorStop(0.35, '#6b7ea8'); gr.addColorStop(0.7, '#3a4a76'); gr.addColorStop(1, '#202a4e');
  } else {
    gr.addColorStop(0, P.hi); gr.addColorStop(0.30, P.base); gr.addColorStop(0.68, P.top); gr.addColorStop(1, P.dark);
  }
  rr(g, 0, 0, w, h, r); g.fillStyle = gr; g.fill();
  g.save(); rr(g, 0, 0, w, h, r); g.clip();
  // 회화적 빛: 윗면 하이라이트 밴드 + 아래쪽 어두운 바운스
  g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.moveTo(0,0); g.lineTo(w,0); g.lineTo(w,h*0.22); g.quadraticCurveTo(w*0.5, h*0.12, 0, h*0.36); g.closePath(); g.fill();
  const sg = g.createLinearGradient(0, h*0.5, 0, h);
  sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,.46)');
  g.fillStyle = sg; g.fillRect(0, h*0.5, w, h*0.5);
  const eg = g.createLinearGradient(0, 0, w, 0);
  eg.addColorStop(0, 'rgba(255,255,255,.16)'); eg.addColorStop(0.10, 'rgba(255,255,255,0)'); eg.addColorStop(0.90, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,.30)');
  g.fillStyle = eg; g.fillRect(0, 0, w, h);
  // 석재 반점/모트 (미세 노이즈)
  if(variant !== 'move' && variant !== 'slide'){
    for(let i=0;i<Math.max(5, Math.floor(w/11)); i++){
      const sx = hash(i*3.1 + w)*w, sy = hash(i*5.3 + w*1.7)*h;
      g.fillStyle = i%2 ? P.hi : P.dark; g.globalAlpha = 0.20 + hash(i*1.3)*0.16;
      g.beginPath(); g.ellipse(sx, sy, 2.2 + hash(i*2.7)*3.2, 1 + hash(i*4.1)*1.5, hash(i)*1.4, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
    if(w > 46){
      const cx0 = w*(0.3 + hash(w*1.7)*0.4);
      g.strokeStyle = P.outline; g.globalAlpha = 0.4; g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx0, 2); g.lineTo(cx0 + 3, h*0.45); g.lineTo(cx0 - 2, h - 2); g.stroke(); g.globalAlpha = 1;
    }
  }
  if(variant === 'slide'){
    for(let x = -h; x < w + h; x += 26){
      g.fillStyle = 'rgba(20,14,20,.5)';
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + h*0.7, 0); g.lineTo(x + h*0.7 + 10, 0); g.lineTo(x + 10, h); g.closePath(); g.fill();
    }
  } else if(variant === 'move'){
    for(let x = 10; x < w - 6; x += 30){ g.fillStyle = 'rgba(10,14,34,.35)'; g.fillRect(x, 0, 1.6, h); }
  } else {
    // 테마별 은은한 문양 (발판 위에 얇게)
    if(th === 'candy'){
      for(let x = 7; x < w - 6; x += 17){ g.fillStyle = 'rgba(70,52,32,.38)'; g.beginPath(); g.arc(x, h*0.66 + (hash(x*1.7)*h*0.2), 1.4, 0, TAU); g.fill(); }
    } else if(th === 'purple'){
      for(let x = 10; x < w - 6; x += 22){ g.fillStyle = 'rgba(217,166,255,.65)'; g.beginPath(); g.arc(x, h*0.64, 1.3, 0, TAU); g.fill(); }
    } else if(th === 'cavern'){
      for(let x = 14; x < w - 8; x += 28){ g.fillStyle = 'rgba(142,240,226,.45)'; g.beginPath(); g.moveTo(x-3, h-4); g.lineTo(x, h-9); g.lineTo(x+3, h-4); g.closePath(); g.fill(); }
    } else if(th === 'night'){
      for(let i=0;i<Math.max(2, Math.floor(w/46));i++){ const sx = 8 + hash(i*3.3 + w)*((w||40)-16), sy = 5 + hash(i*5.1 + w)*(h-10); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(sx, sy, 1.5, 1.5); }
    } else if(th === 'hell'){
      for(let x = 12; x < w - 8; x += 40){
        g.strokeStyle = P.accent; g.lineWidth = 1.6; g.lineCap = 'round'; g.globalAlpha = .75;
        g.beginPath(); g.moveTo(x, h*0.35); g.lineTo(x+5, h*0.6); g.lineTo(x+1, h*0.84); g.stroke();
        g.strokeStyle = 'rgba(255,244,190,.9)'; g.lineWidth = 0.7; g.globalAlpha = .75;
        g.beginPath(); g.moveTo(x, h*0.35); g.lineTo(x+5, h*0.6); g.stroke(); g.globalAlpha = 1;
      }
    } else if(th === 'ice'){
      for(let x = 10; x < w - 6; x += 22){ g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(x, h*0.62, 1.4, 0, TAU); g.fill(); }
    } else if(th === 'cyber'){
      for(let x = 8; x < w - 6; x += 26){ g.fillStyle = 'rgba(61,245,255,.8)'; g.fillRect(x, h*0.58, 10, 1.5); }
    } else if(th === 'desert'){
      for(let x = 9; x < w - 6; x += 20){ g.fillStyle = 'rgba(90,60,26,.4)'; g.beginPath(); g.arc(x, h*0.64, 1.4, 0, TAU); g.fill(); }
    } else if(th === 'space'){
      for(let x = 12; x < w - 8; x += 34){ g.strokeStyle = 'rgba(125,232,255,.7)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, h*0.5); g.lineTo(x+4, h*0.64); g.lineTo(x+8, h*0.5); g.stroke(); }
    } else if(th === 'abyss'){
      for(let x = 12; x < w - 8; x += 40){ g.strokeStyle = P.accent; g.lineWidth = 1.6; g.lineCap = 'round'; g.globalAlpha = .75; g.beginPath(); g.moveTo(x, h*0.35); g.lineTo(x+4, h*0.6); g.lineTo(x, h*0.84); g.stroke(); g.globalAlpha = 1; }
    }
  }
  g.restore();
  // 두꺼운 인디게임 외곽선 + 안쪽 베벨
  g.strokeStyle = P.outline; g.lineWidth = 2.6; rr(g, 0.8, 0.8, w-1.6, h-1.6, r); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.30)'; g.lineWidth = 1.1; rr(g, 2.5, 2.3, w-5, Math.max(1, h-5.8), Math.max(1, r-2)); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.44)'; rr(g, 4, 1.9, Math.max(0, w-8), 1.5, 0.75); g.fill();
  if(variant === 'move'){
    for(const rx of [7, w-7]) for(const ry of [h*0.5]){ g.fillStyle = '#141c3a'; g.beginPath(); g.arc(rx, ry, 2.2, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(rx-0.5, ry-0.7, 0.8, 0, TAU); g.fill(); }
    return;
  }
  if(variant === 'slide') return;
  // 윗면에 살짝 얹힌 이끼/풀(자연스럽고 작게)
  if(th === 'candy'){
    for(let x = 3; x < w - 4; x += 10){
      const hh = 1.8 + hash(x*1.9)*2.6;
      g.fillStyle = hash(x*2.7) > 0.6 ? P.rimHi : P.rim;
      g.beginPath(); g.moveTo(x, 2); g.lineTo(x + 2.4 + hash(x)*1.6, 2 - hh); g.lineTo(x + 5, 2); g.closePath(); g.fill();
    }
    for(let x = 20; x < w - 10; x += 74){ g.fillStyle = '#f4efd8'; g.beginPath(); g.arc(x, 2.4, 1.7, 0, TAU); g.fill(); g.fillStyle = '#e8c05a'; g.beginPath(); g.arc(x, 2.4, 0.8, 0, TAU); g.fill(); }
  } else if(th === 'purple'){
    for(let x = 3; x < w - 5; x += 14){
      g.fillStyle = hash(x*1.3) > 0.5 ? P.rimHi : P.rim; g.globalAlpha = 0.7;
      g.beginPath(); g.ellipse(x, 1.8, 3.6 + hash(x)*2.6, 1.5 + hash(x*2.1)*1, 0, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  } else if(th === 'cavern'){
    for(let x = 8; x < w - 6; x += 26){
      const cw = 3.4 + hash(x*1.5)*2.4, chh = 4 + hash(x*2.3)*4;
      g.fillStyle = P.rim; g.globalAlpha = 0.9;
      g.beginPath(); g.moveTo(x - cw/2, 2); g.lineTo(x, 2 - chh); g.lineTo(x + cw/2, 2); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.moveTo(x - cw/2, 2); g.lineTo(x, 2 - chh); g.lineTo(x - cw*0.1, 2); g.closePath(); g.fill(); g.globalAlpha = 1;
    }
  } else if(th === 'night'){
    for(let x = 6; x < w - 4; x += 18){
      const hh = 1.6 + hash(x*1.7)*2.2;
      g.fillStyle = hash(x*2.3) > 0.5 ? P.rimHi : P.rim;
      g.beginPath(); g.moveTo(x, 2); g.lineTo(x + 3.4, 2 - hh); g.lineTo(x + 7, 2); g.closePath(); g.fill();
    }
    for(let x = 18; x < w - 8; x += 60){ g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(x, 0.9, 1.6, 1.6); g.fillRect(x-2, 1.4, 5.2, 0.6); }
  } else if(th === 'hell'){
    for(let x = 6; x < w - 4; x += 15){
      const hh = 2.4 + hash(x*1.9)*4.6;
      g.fillStyle = hash(x*2.3) > 0.5 ? P.rimHi : P.rim;
      g.beginPath(); g.moveTo(x-1, 2); g.lineTo(x + 2.6, 2 - hh); g.lineTo(x + 6, 2); g.closePath(); g.fill();
    }
  } else if(th === 'ice'){
    for(let x = 4; x < w - 4; x += 16){ g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(x, 1.6, 1.6, 0, TAU); g.fill(); }
  } else if(th === 'cyber'){
    for(let x = 4; x < w - 4; x += 18){ g.fillStyle = (x % 36) ? P.rim : P.rimHi; g.fillRect(x, 1, 6, 1.8); }
  } else if(th === 'desert'){
    for(let x = 4; x < w - 4; x += 18){ g.fillStyle = P.rimHi; g.globalAlpha = .6; g.beginPath(); g.ellipse(x, 1.8, 4+hash(x)*2, 1.4, 0, 0, TAU); g.fill(); } g.globalAlpha = 1;
  } else if(th === 'space'){
    for(let x = 6; x < w - 4; x += 22){ g.fillStyle = 'rgba(200,230,255,.85)'; g.fillRect(x, 0.8, 1.6, 1.8); }
  } else if(th === 'abyss'){
    for(let x = 5; x < w - 4; x += 16){ const hh = 2 + hash(x*1.7)*3.4; g.fillStyle = hash(x*2.3) > 0.5 ? P.rimHi : P.rim; g.beginPath(); g.moveTo(x-1, 2); g.lineTo(x+2.4, 2-hh); g.lineTo(x+5.8, 2); g.closePath(); g.fill(); }
  }
}

// 가시 날(블레이드)만 그린다 — 발판/금속 밑판 없이 바닥 홈에서 솟은 것처럼 쓸 때
function drawSpikeBlades(g, w, h, th){
  const P = SPK_PAL[th] || SPK_PAL.candy;
  const n = Math.max(1, Math.round(w/22)), tw = w/n;
  for(let i=0;i<n;i++){
    const sx = i*tw;
    g.beginPath(); g.moveTo(sx + 0.6, h); g.lineTo(sx + tw*0.5, 0.8); g.lineTo(sx + tw - 0.6, h); g.closePath();
    const gr = g.createLinearGradient(sx, 0, sx + tw, 0);
    gr.addColorStop(0, P.c); gr.addColorStop(0.30, P.b); gr.addColorStop(0.5, P.a); gr.addColorStop(0.68, P.b); gr.addColorStop(1, P.c);
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    // 팁 쪽 위험한 붉은/따뜻한 기운 + 어두운 base 그림자
    const tg = g.createLinearGradient(0, 0, 0, h);
    tg.addColorStop(0, P.d); tg.addColorStop(0.30, P.d); tg.addColorStop(0.56, 'rgba(0,0,0,0)'); tg.addColorStop(1, 'rgba(0,0,0,.38)');
    g.globalAlpha = 0.72; g.fillStyle = tg; g.fillRect(sx, 0, tw, h); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(0.8, tw*0.055);
    g.beginPath(); g.moveTo(sx + tw*0.5, 1.5); g.lineTo(sx + tw*0.5, h); g.stroke();
    g.fillStyle = 'rgba(10,8,26,.24)'; g.beginPath(); g.moveTo(sx + tw*0.5, 0.8); g.lineTo(sx + tw, h); g.lineTo(sx + tw*0.5, h); g.closePath(); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(12,8,18,.95)'; g.lineWidth = 2.0; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(sx + 0.6, h); g.lineTo(sx + tw*0.5, 0.8); g.lineTo(sx + tw - 0.6, h); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.arc(sx + tw*0.5, 3.4, Math.max(1, tw*0.06), 0, TAU); g.fill();
  }
}
function drawSpikeArt(g, w, h, dir, th){
  const P = SPK_PAL[th] || SPK_PAL.candy;
  g.save();
  if(dir === 'down'){ g.translate(0, h); g.scale(1, -1); }
  const n = Math.max(1, Math.round(w/22)), tw = w/n;
  const bh = Math.min(7, h*0.3);
  for(let i=0;i<n;i++){
    const sx = i*tw;
    // blade
    g.beginPath(); g.moveTo(sx + 0.6, h - bh + 1); g.lineTo(sx + tw*0.5, 0.8); g.lineTo(sx + tw - 0.6, h - bh + 1); g.closePath();
    const gr = g.createLinearGradient(sx, 0, sx + tw, 0);
    gr.addColorStop(0, P.c); gr.addColorStop(0.30, P.b); gr.addColorStop(0.5, P.a); gr.addColorStop(0.68, P.b); gr.addColorStop(1, P.c);
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    const tg = g.createLinearGradient(0, 0, 0, h - bh);
    tg.addColorStop(0, P.d); tg.addColorStop(0.30, P.d); tg.addColorStop(0.54, 'rgba(0,0,0,0)'); tg.addColorStop(1, 'rgba(0,0,0,.35)');
    g.globalAlpha = 0.72; g.fillStyle = tg; g.fillRect(sx, 0, tw, h - bh + 1); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(0.8, tw*0.055);
    g.beginPath(); g.moveTo(sx + tw*0.5, 1.5); g.lineTo(sx + tw*0.5, h - bh); g.stroke();
    g.fillStyle = 'rgba(10,8,26,.24)'; g.beginPath(); g.moveTo(sx + tw*0.5, 0.8); g.lineTo(sx + tw, h - bh + 1); g.lineTo(sx + tw*0.5, h - bh + 1); g.closePath(); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(12,8,18,.95)'; g.lineWidth = 2.0; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(sx + 0.6, h - bh + 1); g.lineTo(sx + tw*0.5, 0.8); g.lineTo(sx + tw - 0.6, h - bh + 1); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.arc(sx + tw*0.5, 3.4, Math.max(1, tw*0.06), 0, TAU); g.fill();
  }
  // base plate + rivets (두꺼운 외곽선, 금속 질감)
  const pg = g.createLinearGradient(0, h - bh, 0, h);
  pg.addColorStop(0, P.plateHi); pg.addColorStop(0.5, P.plate); pg.addColorStop(1, '#0c0b16');
  g.fillStyle = pg; rr(g, 0.5, h - bh + 0.5, w - 1, bh - 1, 2.2); g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(2, h - bh + 1.6, w - 4, 1.2);
  g.strokeStyle = 'rgba(8,5,14,.95)'; g.lineWidth = 1.9; rr(g, 0.5, h - bh + 0.5, w - 1, bh - 1, 2.2); g.stroke();
  for(let i=0;i<n;i++){
    const rx = i*tw + tw*0.5, ry = h - bh*0.45;
    g.fillStyle = 'rgba(10,8,22,.88)'; g.beginPath(); g.arc(rx, ry, 1.6, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.62)'; g.beginPath(); g.arc(rx - 0.5, ry - 0.5, 0.7, 0, TAU); g.fill();
  }
  g.restore();
}
function getSpikeSp(w, h, dir, th){
  return wSprite('spk|'+th+'|'+dir+'|'+Math.round(w)+'|'+Math.round(h), w, h, g => drawSpikeArt(g, w, h, dir, th));
}
function bakeDropArt(g, w, h, th){
  // 테마 돌덩이 + 어두운 철 띠 + 아래로 향한 가시 날 — 지형 재질과 같은 톤
  const T = TILE_ART[th] || TILE_ART.candy;
  const teethH = Math.min(26, h*0.42), bodyH = h - teethH;
  g.save(); rr(g, 0, 0, w, bodyH + 4, 5); g.clip();
  const bg = g.createLinearGradient(0, 0, 0, bodyH);
  bg.addColorStop(0, T.rockHi); bg.addColorStop(0.35, T.rock); bg.addColorStop(1, T.rockSh);
  g.fillStyle = bg; g.fillRect(0, 0, w, bodyH + 2);
  // brick courses
  g.strokeStyle = T.rockLine; g.globalAlpha = .55; g.lineWidth = 1.2;
  const rows = Math.max(1, Math.round(bodyH/15));
  for(let r=1;r<rows;r++){ const yy = r*bodyH/rows; g.beginPath(); g.moveTo(0, yy); g.lineTo(w, yy); g.stroke(); }
  for(let r=0;r<rows;r++){ const yy = r*bodyH/rows, xo = (r & 1) ? w*0.3 : w*0.64; g.beginPath(); g.moveTo(xo, yy); g.lineTo(xo, yy + bodyH/rows); g.stroke(); }
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, 1, w, 2.2);
  g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, bodyH - 3, w, 3);
  // crack detail
  g.strokeStyle = T.rockLine; g.lineWidth = 1; g.globalAlpha = .8;
  g.beginPath(); g.moveTo(w*0.3, 3); g.lineTo(w*0.36, bodyH*0.45); g.lineTo(w*0.28, bodyH - 3); g.stroke(); g.globalAlpha = 1;
  g.restore();
  // iron band
  const cg = g.createLinearGradient(0, bodyH - 4, 0, bodyH + 5);
  cg.addColorStop(0, '#808eae'); cg.addColorStop(0.5, '#3b4669'); cg.addColorStop(1, '#1a2038');
  g.fillStyle = cg; rr(g, -1, bodyH - 4, w + 2, 8, 2.5); g.fill();
  g.strokeStyle = 'rgba(10,8,22,.9)'; g.lineWidth = 1.6; rr(g, -1, bodyH - 4, w + 2, 8, 2.5); g.stroke();
  for(const rx of [w*0.16, w*0.84]){ g.fillStyle = '#161c34'; g.beginPath(); g.arc(rx, bodyH, 1.8, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(rx-0.5, bodyH-0.6, 0.7, 0, TAU); g.fill(); }
  // downward teeth
  g.save(); g.translate(0, h); g.scale(1, -1); drawSpikeBlades(g, w, teethH, th); g.restore();
  // outline
  g.strokeStyle = 'rgba(10,6,18,.9)'; g.lineWidth = 2; rr(g, 0.8, 0.8, w - 1.6, bodyH + 0.6, 5); g.stroke();
}
function drawCrackOverlay(x, y, w, h, t, seed, flashCol){
  ctx.save();
  ctx.strokeStyle = 'rgba(16,8,20,.85)'; ctx.lineWidth = 1.8; ctx.lineJoin = 'round';
  ctx.beginPath();
  const a = x + w*0.22, b = x + w*0.34;
  ctx.moveTo(a, y+1); ctx.lineTo((a+b)/2 + Math.sin(seed||0)*3, y+h*0.5); ctx.lineTo(b, y+h-1);
  const c = x + w*0.62, d = x + w*0.78;
  ctx.moveTo(c, y+1); ctx.lineTo((c+d)/2 + 3, y+h*0.55); ctx.lineTo(d, y+h-1);
  ctx.moveTo(a, y+1); ctx.lineTo(x + w*0.44, y + h*0.3); ctx.lineTo(c, y+1);
  ctx.stroke();
  if(flashCol){
    ctx.globalAlpha = 0.26 + 0.28*Math.sin(t*42);
    ctx.fillStyle = flashCol; rr(ctx, x, y, w, h, 6); ctx.fill();
  }
  ctx.restore();
}

// 그 지점에 다른 지형 조각이 맞닿아 있는지 (지면·발판 이음새 제거용)
function solidNeighborAt(px, py){
  const s = stData; if(!s) return false;
  for(const o of s.solids){
    if(o.kind === 'ghost') continue;
    if(o.kind === 'fragile' || o.kind === 'crumble'){ if(o.state === 'fall' || o.state === 'gone') continue; }
    if(o.kind === 'linkplat'){ if(o.state === 'fall' || o.state === 'gone') continue; }
    if(o.kind === 'slide'){ if(o.state === 'go' || o.state === 'gone') continue; }
    if(px >= o.x && px <= o.x + o.w && py >= o.y && py <= o.y + o.h) return true;
  }
  return false;
}

// 위장 바닥(fragile/slide)이 멀쩡할 때는 옆 지면과 똑같이 화면 바닥까지 깊게 이어져 '창문 뚫린 구멍'처럼 보이지 않는다
function drawDeepGroundChunk(rx, ry, w, th){
  const viewL = camX - visW/2 - 40, viewR = camX + visW/2 + 40;
  const hasL = solidNeighborAt(rx - 2, ry + 4), hasR = solidNeighborAt(rx + w + 2, ry + 4);
  // 이웃 지면과 맞닿은 변은 2px 겹쳐 그려 클리핑 안티앨리어싱 이음새를 없앤다
  const x0 = Math.max(rx - (hasL ? 2 : 0), viewL), x1 = Math.min(rx + w + (hasR ? 2 : 0), viewR);
  if(x1 <= x0) return;
  const bottom = ((stData && stData.bottom) || 440) + 300;
  const y1 = Math.min(bottom, camY + visH/2 + 80);
  if(y1 <= ry + 4) return;
  const leftOpen = !hasL, rightOpen = !hasR;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, ry - 9, x1 - x0, y1 - (ry - 9)); ctx.clip();
  paintGroundInterior(x0, x1, ry, y1, th);
  ctx.restore();
  if(leftOpen && rx >= viewL - 2 && rx <= viewR){
    ctx.fillStyle = 'rgba(10,6,18,.72)'; ctx.fillRect(rx, ry + 3, 2.8, y1 - ry - 3);
    ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(rx + 2.3, ry + 3, 1.4, y1 - ry - 3);
  }
  if(rightOpen && rx + w >= viewL && rx + w <= viewR + 2){
    ctx.fillStyle = 'rgba(10,6,18,.72)'; ctx.fillRect(rx + w - 2.8, ry + 3, 2.8, y1 - ry - 3);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(rx + w - 4, ry + 3, 1.2, y1 - ry - 3);
  }
}

// 부서져 떨어지는 지면 조각(슬래브): 윗면 캡 + 짧은 몸통 + 들쭉날쭉한 아랫면
function drawTrapSlab(x, y, w, th, thick, seed){
  const T = TILE_ART[th] || TILE_ART.candy;
  const r = 5;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(ctx, x + 1.5, y + 2.5, w, thick, r); ctx.fill();
  const gr = ctx.createLinearGradient(0, y, 0, y + thick);
  gr.addColorStop(0, T.rock); gr.addColorStop(0.5, T.rockSh); gr.addColorStop(1, T.rockDeep);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + thick);
  const n = Math.max(3, Math.round(w / 24));
  for(let i = n - 1; i >= 0; i--){
    const xa = x + w * (i + 1) / n, xb = x + w * i / n, mid = (xa + xb) / 2;
    const dip = 1.4 + hash(i * 2.9 + (seed || 0) + x * 0.013) * 3.0;
    ctx.lineTo(mid, y + thick + dip);
    ctx.lineTo(xb, y + thick);
  }
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = gr; ctx.fill();
  ctx.strokeStyle = 'rgba(12,8,18,.92)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(x + r, y + 2.2, w - r * 2, 1.6);
  ctx.fillStyle = T.rockLine; ctx.globalAlpha = 0.26;
  for(let i = 0; i < Math.max(2, Math.round(w / 44)); i++){
    const px = x + 8 + hash(i * 2.7 + (seed || 0)) * (w - 16), py = y + 10 + hash(i * 4.3 + (seed || 0) * 0.7) * (thick - 18);
    ctx.beginPath(); ctx.ellipse(px, py, 1.8 + hash(i) * 1.4, 1.1, 0, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const top = getGroundTop(th);
  for(let tx = Math.floor(x / 128) * 128; tx < x + w; tx += 128) ctx.drawImage(top, tx, y - 10, 128, 40);
}

function drawGround(o, A){
  const th = (stData && stData.theme) || 'candy';
  const viewL = camX - visW/2 - 40, viewR = camX + visW/2 + 40;
  const gx0 = Math.max(o.x, viewL), gx1 = Math.min(o.x + o.w, viewR);
  if(gx1 <= gx0) return;
  const y1 = Math.min(o.y + o.h, camY + visH/2 + 80);
  if(y1 <= o.y + 4) return;
  // 맞닿은 이웃 지면이 있으면 그 변은 외곽선·둥근 모서리 없이 2px 겹쳐 이어 그린다
  const leftEdgeVisible = o.x >= viewL - 2;
  const rightEdgeVisible = o.x + o.w <= viewR + 2;
  const leftOpen = leftEdgeVisible && !solidNeighborAt(o.x - 2, o.y + 4);
  const rightOpen = rightEdgeVisible && !solidNeighborAt(o.x + o.w + 2, o.y + 4);
  const cx0 = Math.max(viewL, (leftEdgeVisible && !leftOpen) ? o.x - 2 : o.x);
  const cx1 = Math.min(viewR, (rightEdgeVisible && !rightOpen) ? o.x + o.w + 2 : o.x + o.w);
  const topY = o.y - 9, R = 7;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx0, y1);
  if(leftOpen){ ctx.lineTo(o.x, topY + R); ctx.quadraticCurveTo(o.x, topY, o.x + R, topY); }
  else ctx.lineTo(cx0, topY);
  if(rightOpen){ ctx.lineTo(o.x + o.w - R, topY); ctx.quadraticCurveTo(o.x + o.w, topY, o.x + o.w, topY + R); }
  else ctx.lineTo(cx1, topY);
  ctx.lineTo(cx1, y1); ctx.closePath(); ctx.clip();
  paintGroundInterior(cx0, cx1, o.y, y1, th);
  if(o.icy){
    const ig = ctx.createLinearGradient(0, o.y - 9, 0, o.y + 24);
    ig.addColorStop(0, 'rgba(232,252,255,.96)'); ig.addColorStop(0.45, 'rgba(150,224,250,.82)'); ig.addColorStop(1, 'rgba(70,160,215,0)');
    ctx.fillStyle = ig; ctx.fillRect(cx0, o.y - 9, cx1 - cx0, 34);
    ctx.fillStyle = 'rgba(255,255,255,.78)'; ctx.fillRect(cx0, o.y - 8.2, cx1 - cx0, 1.8);
    for(let x = Math.floor(cx0/44)*44; x < cx1; x += 44){
      const hh = 5 + hash(x*1.3)*8;
      ctx.fillStyle = 'rgba(205,244,255,.85)';
      ctx.beginPath(); ctx.moveTo(x - 4, o.y + 2); ctx.lineTo(x, o.y + 2 + hh); ctx.lineTo(x + 4, o.y + 2); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
  // 실제로 공중에 드러난 낭떠러지 끝에만 측면 석재 마감
  if(leftOpen && o.x >= viewL - 2 && o.x <= viewR){
    ctx.fillStyle = 'rgba(10,6,18,.72)'; ctx.fillRect(o.x, o.y + 3, 2.8, y1 - o.y - 3);
    ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(o.x + 2.3, o.y + 3, 1.4, y1 - o.y - 3);
  }
  if(rightOpen && o.x + o.w >= viewL && o.x + o.w <= viewR + 2){
    ctx.fillStyle = 'rgba(10,6,18,.72)'; ctx.fillRect(o.x + o.w - 2.8, o.y + 3, 2.8, y1 - o.y - 3);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(o.x + o.w - 4, o.y + 3, 1.2, y1 - o.y - 3);
  }
}

function platSprite(th, w, h, variant){
  return wSprite('pl|'+th+'|'+variant+'|'+Math.round(w)+'|'+Math.round(h), w, h, g => bakePlatArt(g, w, h, th, variant));
}

function drawPlat(x, y, w, h, A, kind, t){
  const th = (stData && stData.theme) || 'candy';
  const variant = kind === 'move' ? 'move' : (kind === 'slide' ? 'slide' : 'plat');
  if(variant === 'slide'){
    const sp = wSprite('slide|'+th+'|'+Math.round(w)+'|'+Math.round(h), w, h, g => bakePlatArt(g, w, h, th, 'slide'));
    ctx.drawImage(sp, x, y, w, h); return;
  }
  const sp = platSprite(th, w, h, variant);
  ctx.drawImage(sp, x, y, w, h);
  if(kind === 'move'){
    // glowing chevrons (animated, on top of the cached metal slab)
    const dir = 1;
    ctx.save();
    ctx.fillStyle = 'rgba(140,235,255,'+(0.55 + 0.35*Math.sin(t*6 + x*0.02))+')';
    for(let i=0;i<3;i++){
      const cx = x + w/2 + (i-1)*16*dir;
      ctx.beginPath(); ctx.moveTo(cx - 5*dir, y+4); ctx.lineTo(cx + 4*dir, y+h/2); ctx.lineTo(cx - 5*dir, y+h-4); ctx.lineTo(cx - 1*dir, y+h/2); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(120,230,255,.5)';
    ctx.beginPath(); ctx.ellipse(x + w/2, y + h + 5, w*0.32, 5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  } else if(kind === 'phantom'){
    ctx.fillStyle = 'rgba(255,255,255,'+(0.42+0.42*Math.sin(t*6 + x))+')';
    ctx.beginPath(); ctx.arc(x + w/2, y + h/2 + 1, 2.6, 0, TAU); ctx.fill();
  }
}

/* ── v13 신규 기믹 렌더링 (6~10 스테이지) ─────────────────────────────── */
function iceSprite(w, h, th){
  return wSprite('ice|'+th+'|'+Math.round(w)+'|'+Math.round(h), w, h, g => {
    const r = 5;
    g.fillStyle = 'rgba(0,0,0,.32)'; rr(g, 2, 4, w, h, r); g.fill();
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(232,251,255,.98)'); gr.addColorStop(0.45, 'rgba(145,222,250,.95)'); gr.addColorStop(1, 'rgba(58,140,200,.95)');
    rr(g, 0, 0, w, h, r); g.fillStyle = gr; g.fill();
    g.save(); rr(g, 0, 0, w, h, r); g.clip();
    g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(0, 1.4, w, 2.2);
    for(let x = -h; x < w + h; x += 34){ g.fillStyle = 'rgba(255,255,255,.20)'; g.beginPath(); g.moveTo(x, h); g.lineTo(x + h*0.9, 0); g.lineTo(x + h*0.9 + 6, 0); g.lineTo(x + 6, h); g.closePath(); g.fill(); }
    g.strokeStyle = 'rgba(40,110,170,.55)'; g.lineWidth = 1.2;
    const nn = Math.max(1, Math.round(w/70));
    for(let i=0;i<nn;i++){ const cx = (i+0.5)*w/nn + hash(w+i)*10 - 5; g.beginPath(); g.moveTo(cx, 1); g.lineTo(cx+4, h*0.5); g.lineTo(cx-2, h-1); g.stroke(); }
    g.restore();
    g.strokeStyle = '#0e3a5c'; g.lineWidth = 2.2; rr(g, 0.8, 0.8, w-1.6, h-1.6, r); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; rr(g, 2.2, 2.0, w-4.4, h-5, Math.max(1, r-1.6)); g.stroke();
    g.fillStyle = 'rgba(190,240,255,.92)';
    g.beginPath(); g.moveTo(w-14, h-1); g.lineTo(w-9, h+7); g.lineTo(w-4, h-1); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(5, h-1); g.lineTo(9, h+5); g.lineTo(13, h-1); g.closePath(); g.fill();
  });
}
function drawConveyor(o, t){
  const w = o.w, h = o.h, x = o.x, y = o.y;
  const base = wSprite('conv|'+Math.round(w)+'|'+Math.round(h), w, h + 8, g => {
    g.translate(0, 2);
    g.fillStyle = 'rgba(0,0,0,.36)'; rr(g, 2, 4, w, h, 5); g.fill();
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#2a2f4a'); gr.addColorStop(0.5, '#151a30'); gr.addColorStop(1, '#0a0d1c');
    rr(g, 0, 0, w, h, 5); g.fillStyle = gr; g.fill();
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(2, 1, w - 4, 1.4);
    g.strokeStyle = '#0a0d1e'; g.lineWidth = 2.2; rr(g, 0.6, 0.6, w - 1.2, h - 1.2, 5); g.stroke();
    for(const rx of [5, w - 5]){ g.fillStyle = '#0b0f20'; g.beginPath(); g.arc(rx, h/2, 4.6, 0, TAU); g.fill(); }
  });
  ctx.drawImage(base, x, y - 2, w, h + 8);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 1, y + 0.5, w - 2, h - 1); ctx.clip();
  const sp = ((t * o.speed * 1.1 * o.dir) % 18 + 18) % 18;
  for(let sx = x - 18 + sp; sx < x + w + 18; sx += 18){
    ctx.fillStyle = 'rgba(120,200,255,.22)'; ctx.fillRect(sx, y + 1, 8, h - 2);
    ctx.fillStyle = 'rgba(8,10,22,.55)'; ctx.fillRect(sx + 8, y + 1, 1.6, h - 2);
  }
  ctx.restore();
  const cA = (o.flipWarn || o.flash > 0) ? '#ffd166' : '#3df5ff';
  ctx.save();
  ctx.fillStyle = cA; ctx.globalAlpha = 0.6 + 0.4*Math.abs(Math.sin(t*6));
  const mid = y + h*0.52;
  for(let ax = x + 20; ax < x + w - 8; ax += 46){
    ctx.beginPath();
    if(o.dir > 0){ ctx.moveTo(ax - 6, mid - 5); ctx.lineTo(ax + 4, mid); ctx.lineTo(ax - 6, mid + 5); ctx.lineTo(ax - 2, mid); }
    else { ctx.moveTo(ax + 6, mid - 5); ctx.lineTo(ax - 4, mid); ctx.lineTo(ax + 6, mid + 5); ctx.lineTo(ax + 2, mid); }
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for(const rx of [x + 5, x + w - 5]){
    ctx.strokeStyle = '#7de8ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(rx, y + h/2, 2.6, t*8*o.dir, t*8*o.dir + 4); ctx.stroke();
  }
  if(o.flash > 0){ ctx.fillStyle = 'rgba(255,209,102,' + Math.min(0.6, o.flash*1.4).toFixed(3) + ')'; rr(ctx, x, y, w, h, 5); ctx.fill(); }
  ctx.restore();
}
function drawRepel(o, t){
  const x = o.x, y = o.y, w = o.w, h = o.h, cx = x + w/2, cy = y + h/2;
  ctx.save();
  const pu = o.pulse > 0 ? o.pulse : 0;
  for(let i=0;i<2;i++){
    const k = ((t*1.4 + i*0.5) % 1 + 1) % 1;
    ctx.globalAlpha = (1-k)*0.45 + pu*0.3; ctx.strokeStyle = '#3df5ff'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(w, h)*0.55 + k*26 + pu*14, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  drawGlow(cx, cy, 52 + pu*30, 'cyan', 0.35 + pu*0.4);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; rr(ctx, x + 2, y + 4, w, h, 10); ctx.fill();
  const gr = ctx.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, '#5b2b8f'); gr.addColorStop(0.5, '#2b1858'); gr.addColorStop(1, '#120a2c');
  rr(ctx, x, y, w, h, 9); ctx.fillStyle = gr; ctx.fill();
  ctx.strokeStyle = '#3df5ff'; ctx.lineWidth = 2.4; rr(ctx, x, y, w, h, 9); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(ctx, x + 4, y + 3, w - 8, 3, 1.5); ctx.fill();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#ff5df0'; ctx.lineWidth = Math.max(4, w*0.12);
  ctx.beginPath(); ctx.arc(cx, cy + h*0.08, w*0.22, Math.PI*0.05, Math.PI*0.95, false); ctx.stroke();
  ctx.strokeStyle = '#3df5ff'; ctx.lineWidth = Math.max(3.4, w*0.1);
  ctx.beginPath(); ctx.moveTo(cx - w*0.22, cy + h*0.14); ctx.lineTo(cx - w*0.22, cy - h*0.16); ctx.moveTo(cx + w*0.22, cy + h*0.14); ctx.lineTo(cx + w*0.22, cy - h*0.16); ctx.stroke();
  ctx.fillStyle = '#7de8ff'; ctx.globalAlpha = 0.75 + 0.25*Math.sin(t*8);
  for(const s2 of [-1, 1]){ ctx.beginPath(); ctx.moveTo(cx + s2*(w*0.5 + 12 + pu*6), cy); ctx.lineTo(cx + s2*(w*0.5 + 5 + pu*4), cy - 5); ctx.lineTo(cx + s2*(w*0.5 + 5 + pu*4), cy + 5); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
function drawIcicleShape(cx, topY, w, h, t, a){
  ctx.save(); ctx.globalAlpha = a==null?1:a;
  const gr = ctx.createLinearGradient(cx - w/2, 0, cx + w/2, 0);
  gr.addColorStop(0, 'rgba(110,190,235,.95)'); gr.addColorStop(0.4, 'rgba(225,250,255,.98)'); gr.addColorStop(1, 'rgba(64,142,204,.95)');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.moveTo(cx - w*0.5, topY); ctx.lineTo(cx + w*0.5, topY); ctx.lineTo(cx + w*0.18, topY + h*0.55); ctx.lineTo(cx, topY + h); ctx.lineTo(cx - w*0.2, topY + h*0.5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(12,50,84,.9)'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.moveTo(cx - w*0.26, topY + 3); ctx.lineTo(cx - w*0.05, topY + h*0.62); ctx.lineTo(cx - w*0.01, topY + h*0.55); ctx.lineTo(cx - w*0.16, topY + 3); ctx.closePath(); ctx.fill();
  const gl = 0.4 + 0.6*Math.abs(Math.sin(t*3 + cx*0.03));
  ctx.globalAlpha = 0.5*gl; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx + w*0.14, topY + h*0.3, 2.2, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawFakeCamp(f, t){
  const x = f.x, y = f.yBase;
  if(f.state === 'gone') return;
  ctx.save();
  // 안전 캠프라는 초록 깃발 (미끼)
  ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x + 26, y - 2); ctx.lineTo(x + 26, y - 76); ctx.stroke();
  ctx.strokeStyle = '#d9b98a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x + 26, y - 4); ctx.lineTo(x + 26, y - 74); ctx.stroke();
  ctx.fillStyle = '#6ee7a0'; ctx.strokeStyle = '#15331f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 26, y - 74); ctx.lineTo(x + 58 + Math.sin(t*5)*3, y - 66 + Math.sin(t*5)*2); ctx.lineTo(x + 44, y - 52); ctx.lineTo(x + 26, y - 56); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 9px ' + F_PIX; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('SAFE', x + 41, y - 64);
  // 돌링 + 장작
  for(let i=0;i<5;i++){ const a = i/5*TAU + 0.4; ctx.fillStyle = '#8a8f9a'; ctx.beginPath(); ctx.ellipse(x - 12 + Math.cos(a)*22, y - 3 + Math.sin(a)*5, 6, 4, 0, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 30, y - 4); ctx.lineTo(x + 6, y - 12); ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 6, y - 12); ctx.stroke();
  // 불꽃
  const fz = f.state === 'fuse' ? 1.5 : 1;
  if(f.state !== 'fuse') drawGlow(x - 10, y - 22, 46, 'orange', 0.35 + 0.12*Math.sin(t*7));
  for(let i=0;i<3;i++){
    const fl = Math.sin(t*13 + i*2.1)*3;
    ctx.fillStyle = i === 0 ? '#ff5a1f' : (i === 1 ? '#ff9f1c' : '#ffe066');
    const hh = (34 - i*7)*fz + (f.state === 'fuse' ? 8 : 0);
    const bx = x - 12 + i*2;
    ctx.beginPath(); ctx.moveTo(bx - 9 + i*2, y - 8); ctx.quadraticCurveTo(bx - 10 + i*2 + fl, y - 8 - hh*0.6, bx, y - 8 - hh); ctx.quadraticCurveTo(bx + 7 + fl*0.5, y - 8 - hh*0.5, bx + 9 - i*2, y - 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
let fakeMenuRects = [];
function drawFakeMenuOverlay(fu, t){
  const a = fu.t < 0.12 ? fu.t/0.12 : (fu.tapped ? Math.max(0, 1 - fu.tapT/0.55) : (fu.t > fu.dur - 0.2 ? Math.max(0, (fu.dur - fu.t)/0.2) : 1));
  ctx.save(); ctx.globalAlpha = Math.max(0, a);
  ctx.fillStyle = 'rgba(8,6,18,.52)'; ctx.fillRect(0,0,W,H);
  const cw = Math.min(W - 28, 360), cx = W/2, cy = H/2;
  const tfs = clamp(Math.min(W*0.085, H*0.15), 24, 56);
  ctx.font = '900 ' + tfs + 'px ' + F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = tfs*0.17; ctx.strokeStyle = '#2b1220'; ctx.strokeText('STAGE CLEAR!', cx, cy - tfs*1.55, W - 24);
  const hg = ctx.createLinearGradient(0, cy - tfs*2.1, 0, cy - tfs*1.05);
  hg.addColorStop(0, '#fff6a8'); hg.addColorStop(0.55, '#ffb703'); hg.addColorStop(1, '#ff5d3d');
  ctx.fillStyle = hg; ctx.fillText('STAGE CLEAR!', cx, cy - tfs*1.55, W - 24);
  const bh = clamp(H*0.088, 42, 58), gap = 12, bw = (cw - gap)/2;
  const panelH = bh + 58;
  rr(ctx, cx - cw/2 - 12, cy - panelH/2 - 6, cw + 24, panelH + 12, 18); ctx.fillStyle = 'rgba(18,12,36,.94)'; ctx.fill();
  ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(255,209,102,.8)'; ctx.stroke();
  ctx.font = '700 ' + clamp(bh*0.36, 13, 19) + 'px ' + F_UI; ctx.fillStyle = 'rgba(255,255,255,.84)';
  ctx.fillText('다음에 할까요?', cx, cy - panelH/2 + 18);
  const cyc = 0.62, swapIdx = Math.floor(fu.t / cyc), local = fu.t % cyc;
  const sw = clamp((local - 0.30) / 0.16, 0, 1), e = easeInOutCubic(sw);
  const slotA0 = swapIdx % 2 === 0 ? 0 : 1;
  const posA = lerp(slotA0, 1 - slotA0, e), posB = 1 - posA;
  const leftC = cx - gap/2 - bw/2, rightC = cx + gap/2 + bw/2;
  const by = cy + 14;
  const drawMB = (lab, pos, primary, lift) => {
    const bx = lerp(leftC, rightC, pos) - bw/2;
    const yy = by - lift;
    const R2 = Math.min(bh*0.34, bw*0.5);
    ctx.fillStyle = 'rgba(0,0,0,.36)'; rr(ctx, bx + 2, yy + bh + 3, bw, 5, R2); ctx.fill();
    rr(ctx, bx, yy + 4, bw, bh, R2); ctx.fillStyle = primary ? '#7a1c12' : '#110b22'; ctx.fill();
    const gr2 = ctx.createLinearGradient(0, yy, 0, yy + bh);
    if(primary){ gr2.addColorStop(0, '#ffe97a'); gr2.addColorStop(0.5, '#ff9a1f'); gr2.addColorStop(1, '#df3a2c'); }
    else { gr2.addColorStop(0, '#b0a4ff'); gr2.addColorStop(0.5, '#6a55ea'); gr2.addColorStop(1, '#3a278f'); }
    rr(ctx, bx, yy, bw, bh, R2); ctx.fillStyle = gr2; ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = primary ? '#2b1220' : '#150d2e'; rr(ctx, bx, yy, bw, bh, R2); ctx.stroke();
    ctx.font = '700 ' + clamp(bh*0.40, 14, 21) + 'px ' + F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(28,10,22,.8)'; ctx.strokeText(lab, bx + bw/2, yy + bh/2 + 2, bw - 14);
    ctx.fillStyle = '#ffffff'; ctx.fillText(lab, bx + bw/2, yy + bh/2 + 1, bw - 14);
    return { x: bx, y: yy, w: bw, h: bh };
  };
  const lift = Math.sin(e*Math.PI)*10;
  fakeMenuRects = [];
  fakeMenuRects[0] = drawMB('다시하기', posA, true, lift);
  fakeMenuRects[1] = drawMB('메뉴', posB, false, lift);
  if(fu.tapped){
    ctx.save(); ctx.translate(cx, cy - tfs*0.15); const sc = 0.7 + 0.3*easeOutBack(Math.min(1, fu.tapT/0.16)); ctx.scale(sc, sc); ctx.rotate(-0.06);
    const bf = clamp(tfs*1.5, 40, 90);
    ctx.font = '900 ' + bf + 'px ' + F_TITLE; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
    ctx.lineWidth = bf*0.18; ctx.strokeStyle = '#2b1220'; ctx.strokeText('뻥!!', 0, 0);
    ctx.fillStyle = '#ff5d5d'; ctx.fillText('뻥!!', 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
function drawLowGZones(t){
  const s = stData; if(!s || !s.lowGZones || !s.lowGZones.length) return;
  const x0v = camX - visW/2 - 30, x1v = camX + visW/2 + 30;
  const y0 = camY - visH/2 - 16, y1 = camY + visH/2 + 16;
  ctx.save();
  for(const z of s.lowGZones){
    const a = Math.max(z[0], x0v), b = Math.min(z[1], x1v);
    if(b <= a) continue;
    ctx.fillStyle = 'rgba(90,170,255,0.055)'; ctx.fillRect(a, y0, b - a, y1 - y0);
    ctx.strokeStyle = 'rgba(150,220,255,' + (0.28 + 0.1*Math.sin(t*2.4)).toFixed(3) + ')'; ctx.lineWidth = 2; ctx.setLineDash([8, 10]); ctx.lineDashOffset = -t*20;
    for(const ex of z){ if(ex >= x0v && ex <= x1v){ ctx.beginPath(); ctx.moveTo(ex, y0); ctx.lineTo(ex, y1); ctx.stroke(); } }
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(180,230,255,.55)';
    const nn = lowFx ? 4 : 8;
    for(let i=0;i<nn;i++){
      const px = z[0] + hash(i*3.7 + z[0]) * (z[1]-z[0]);
      if(px < a || px > b) continue;
      const py = y1 - (((t*26 + i*37) % (y1 - y0)) + (y1 - y0)) % (y1 - y0);
      ctx.beginPath(); ctx.arc(px + Math.sin(t*1.5+i)*8, py, 1.8 + hash(i)*1.2, 0, TAU); ctx.fill();
    }
    const lx = clamp(z[0] + (z[1]-z[0])/2, x0v + 60, x1v - 60);
    if(Math.abs(camX - lx) < visW*0.6){
      ctx.font = '700 13px ' + F_PIX; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(10,16,34,.72)'; rr(ctx, lx - 42, y0 + 10, 84, 22, 11); ctx.fill();
      ctx.strokeStyle = 'rgba(140,220,255,.8)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#bfe9ff'; ctx.fillText('LOW-G', lx, y0 + 21.5);
    }
  }
  ctx.restore();
}
function drawSolid(o, A, t){
  const th = (stData && stData.theme) || 'candy';
  switch(o.kind){
    case 'ground': drawGround(o, A); break;
    case 'plat': drawPlat(o.x, o.y, o.w, o.h, A, 'plat', t); break;
    case 'phantom': break;
    case 'ghost': break;
    case 'crumble': {
      // 낭떠러지 위 나무 널빤지 다리: 밟는 순간 흔들리다 부서져 떨어진다
      const ox = o.state === 'shake' ? Math.sin(t*80 + o.x)*2.6 : 0;
      const oy = o.state === 'shake' ? Math.cos(t*66 + o.x)*1.2 : 0;
      if(o.state !== 'gone') ctx.drawImage(bridgeSprite(th, o.w, o.h), o.x + ox, o.y + oy, o.w, o.h);
      if(o.state === 'shake'){
        drawCrackOverlay(o.x + ox, o.y + oy, o.w, o.h, t, o.x, '#ff5d5d');
      } else if(o.state === 'fall'){
        drawCrackOverlay(o.x, o.y, o.w, o.h, t, o.x, null);
      }
      break;
    }
    case 'fragile': {
      // 역심리: 멀쩡할 땐 옆 지면과 똑같이 깊게 이어진 땅. 점프로 착지한 충격이 크면 그때만 조각이 부서져 떨어진다
      const ox = o.state === 'shake' ? Math.sin(t*84 + o.x)*2.4 : 0;
      if(o.state === 'idle' || o.state === 'shake'){
        drawDeepGroundChunk(o.x + ox, o.y, o.w, th);
        if(o.state === 'shake') drawCrackOverlay(o.x + ox, o.y, o.w, 26, t, o.x + 5, '#ffd166');
      } else if(o.state === 'fall'){
        drawTrapSlab(o.x, o.y, o.w, th, 26, o.x);
      }
      break;
    }
    case 'vanish': {
      // 평소엔 일반 발판과 100% 똑같다. 사라지기 직전/다시 생기는 짧은 순간만 부드럽게 접힌다.
      const onT = o.on || 1.5, offT = o.off || 0.8;
      const cyc = (t + (o.phase || 0)) % (onT + offT);
      if(cyc < onT){
        const a = clamp(Math.min(cyc/0.16, (onT - cyc)/0.14), 0, 1);
        if(a > 0.02){
          const sp = platSprite(th, o.w, o.h, 'plat');
          const sy = o.h * (0.25 + 0.75 * easeOutCubic(a));
          ctx.save(); ctx.globalAlpha = a; ctx.drawImage(sp, o.x, o.y + (o.h - sy), o.w, sy); ctx.restore();
        }
      }
      // 꺼진 동안에는 아무것도 그리지 않는다 (다시 나타날 자리 티저 없음)
      break;
    }
    case 'elevator': {
      // 평범한 발판과 똑같이 보인다. 밟고 잠시 뒤 미세하게 떨리며 움직인다.
      const jx = o.armed ? Math.sin(t*64)*1.1 : 0;
      drawPlat(o.x + jx, o.y, o.w, o.h, A, 'plat', t);
      break;
    }
    case 'move': drawPlat(o.x, o.y, o.w, o.h, A, 'move', t); break;
    case 'slide': {
      if(o.state === 'idle'){
        // 평소엔 옆 지면과 똑같이 깊게 이어진 한 토막 — 함정이 발동하면 얇은 조각이 미끄러져 떨어진다
        drawDeepGroundChunk(o.x, o.y, o.w, th);
      } else if(o.state !== 'gone'){
        const jx = o.state === 'go' ? Math.sin(t*90 + o.x)*Math.max(0, 1 - o.t*4) : 0;
        drawTrapSlab(o.x + jx, o.y, o.w, th, 26, o.x);
        drawCrackOverlay(o.x + jx, o.y, o.w, 26, t, o.x, null);
      }
      break;
    }
    case 'hudplat': drawHudPlat(o, t); break;
    case 'shift': drawGround(o, A); break;
    case 'piston': drawPiston(o, t); break;
    case 'crusher': drawCrusher(o, t); break;
    case 'linkplat': drawLinkPlat(o, A, t); break;
    case 'ice': {
      const sp = iceSprite(o.w, o.h, th);
      ctx.drawImage(sp, o.x, o.y, o.w, o.h);
      break;
    }
    case 'conveyor': drawConveyor(o, t); break;
    case 'repel': drawRepel(o, t); break;
    case 'sink': {
      const sp = wSprite('sand|'+th+'|'+Math.round(o.w)+'|'+o.h, o.w, o.h, g => {
        g.fillStyle = 'rgba(0,0,0,.3)'; rr(g, 2, 4, o.w, o.h, 6); g.fill();
        const gr = g.createLinearGradient(0, 0, 0, o.h); gr.addColorStop(0, '#f0d9a0'); gr.addColorStop(0.4, '#c9a05c'); gr.addColorStop(1, '#7a5628');
        rr(g, 0, 0, o.w, o.h, 6); g.fillStyle = gr; g.fill();
        for(let i=0;i<Math.max(6, o.w/9); i++){ const sx = hash(i*3.1+o.w)*o.w, sy = hash(i*5.3+o.w*3)*o.h; g.fillStyle = i%2 ? 'rgba(255,240,200,.55)' : 'rgba(90,60,24,.45)'; g.beginPath(); g.arc(sx, sy, 1.2 + hash(i)*1.4, 0, TAU); g.fill(); }
        g.fillStyle = 'rgba(255,246,214,.55)'; g.fillRect(3, 1.2, o.w - 6, 1.6);
        g.strokeStyle = '#2a1a0c'; g.lineWidth = 2.2; rr(g, 0.8, 0.8, o.w - 1.6, o.h - 1.6, 6); g.stroke();
      });
      const jx = (o.sink > 0 && player && player.ground === o) ? Math.sin(t*40) : 0;
      ctx.drawImage(sp, o.x + jx, o.y, o.w, o.h);
      if(o.sink > 0){
        ctx.save(); ctx.globalAlpha = 0.5;
        for(let i=0;i<4;i++){ const sx = o.x + 12 + (i+0.5)*(o.w - 24)/4; const ph = ((t*2 + i*0.37) % 1 + 1) % 1; ctx.fillStyle = 'rgba(232,200,130,.75)'; ctx.fillRect(sx, o.y + o.h + ph*22, 1.8, 5); }
        ctx.restore();
      }
      break;
    }
    case 'shrink': {
      if(o.state === 'gone') break;
      const jx = o.state === 'shake' ? Math.sin(t*80)*2.2 : (o.pulse > 0 ? Math.sin(t*60)*1.4*o.pulse : 0);
      const ww = Math.max(8, o.w);
      if(o.state === 'idle' || o.state === 'shake'){
        ctx.drawImage(platSprite(th, ww, o.h, 'plat'), o.x + jx, o.y, ww, o.h);
        if(o.pulse > 0){ ctx.save(); ctx.globalAlpha = Math.min(0.6, o.pulse*0.55); ctx.fillStyle = '#b9a8ff'; rr(ctx, o.x + jx, o.y, ww, o.h, 5); ctx.fill(); ctx.restore(); }
        if(o.state === 'shake') drawCrackOverlay(o.x + jx, o.y, ww, o.h, t, o.x, '#ffd166');
      } else if(o.state === 'fall'){
        ctx.save(); ctx.translate(o.x + ww/2 + jx, o.y + o.h/2); ctx.rotate(o.t*2.2);
        ctx.drawImage(platSprite(th, ww, o.h, 'plat'), -ww/2, -o.h/2, ww, o.h); ctx.restore();
      }
      break;
    }
    case 'domino': {
      if(o.state === 'gone') break;
      const sp2 = platSprite(th, o.w, o.h, 'plat');
      if(o.state === 'idle'){ ctx.drawImage(sp2, o.x, o.y, o.w, o.h); }
      else if(o.state === 'shake'){
        const jx = Math.sin(t*86 + o.idx)*2.4;
        ctx.drawImage(sp2, o.x + jx, o.y, o.w, o.h);
        drawCrackOverlay(o.x + jx, o.y, o.w, o.h, t, o.x, '#ff8a5c');
      } else if(o.state === 'fall'){
        ctx.save(); ctx.translate(o.x + o.w/2, o.y + o.h/2); ctx.rotate((o.idx%2 ? 1 : -1) * Math.min(0.5, o.t*1.8));
        ctx.drawImage(sp2, -o.w/2, -o.h/2, o.w, o.h); ctx.restore();
      }
      break;
    }
    case 'mirage': {
      const sp2 = platSprite(th, o.w, o.h, 'plat');
      const near = player && Math.abs((player.x + player.w/2) - (o.x + o.w/2)) < 200;
      const sh = near ? Math.sin(t*9 + o.x)*1.2 : 0;
      ctx.save();
      if(near) ctx.globalAlpha = 0.94;
      ctx.drawImage(sp2, o.x + sh, o.y, o.w, o.h);
      if(near){
        ctx.globalAlpha = 0.30 + 0.18*Math.sin(t*7); ctx.fillStyle = '#ffe9a8';
        for(let i=0;i<4;i++){ const hx = o.x + (((i*0.27 + t*0.22) % 1) + 1) % 1 * o.w; ctx.fillRect(hx, o.y - 3 - Math.sin(t*6+i)*3, 3, 12); }
      }
      ctx.restore();
      if(o.touched > 0) drawCrackOverlay(o.x, o.y, o.w, o.h, t, o.x, '#ffe9a8');
      break;
    }
    case 'bubble': {
      if(o.state === 'gone') break;
      const wob = o.state === 'warn' ? Math.sin(t*42 + o.x)*1.8 : 0;
      const a = o.state === 'warn' ? 0.7 + 0.3*Math.abs(Math.sin(t*30)) : 1;
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(6,20,30,.32)'; rr(ctx, o.x + 3, o.y + 4, o.w, o.h, o.h/2); ctx.fill();
      const gr = ctx.createLinearGradient(0, o.y, 0, o.y + o.h);
      gr.addColorStop(0, '#d8fffa'); gr.addColorStop(0.4, '#7fe8dc'); gr.addColorStop(1, '#1e7a86');
      rr(ctx, o.x + wob, o.y, o.w, o.h, o.h/2); ctx.fillStyle = gr; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#e8fffc'; rr(ctx, o.x + wob + 1, o.y + 1, o.w - 2, o.h - 2, o.h/2); ctx.stroke();
      ctx.globalAlpha = a * 0.75; ctx.fillStyle = '#ffffff';
      rr(ctx, o.x + wob + 7, o.y + 3, Math.max(4, o.w*0.32), 3.2, 1.6); ctx.fill();
      ctx.restore();
      break;
    }
    case 'cloud': {
      if(o.state === 'gone') break;
      const wob = o.state === 'warn' ? Math.sin(t*50 + o.x)*2.4 : Math.sin(t*1.8 + o.x*0.01)*1.2;
      const a = o.state === 'warn' ? 0.65 + 0.35*Math.sin(t*38) : 1;
      ctx.save(); ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(20,40,60,.28)'; rr(ctx, o.x + 2, o.y + 5, o.w, o.h, o.h/2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      const n = Math.max(3, Math.round(o.w/26));
      for(let i=0;i<n;i++){ const cxx = o.x + (i + 0.5) * o.w / n + wob; ctx.beginPath(); ctx.arc(cxx, o.y + o.h*0.55, o.h*0.62 + (i%2)*2.5, 0, TAU); ctx.fill(); }
      rr(ctx, o.x + wob, o.y + o.h*0.25, o.w, o.h*0.75, o.h*0.35); ctx.fill();
      ctx.fillStyle = '#d8ecf8'; rr(ctx, o.x + wob + 4, o.y + o.h - 4.5, o.w - 8, 3, 1.5); ctx.fill();
      ctx.restore();
      if(o.state === 'warn') drawCrackOverlay(o.x + wob, o.y, o.w, o.h, t, o.x, '#9fd8ff');
      break;
    }
    case 'faux': {
      if(o.state === 'gone') break;
      const wob = o.state === 'warn' ? Math.sin(t*60 + o.x)*1.8 : 0;
      const sp2 = platSprite(th, o.w, o.h, 'plat');
      ctx.save(); ctx.globalAlpha = o.state === 'warn' ? 0.55 + 0.45*Math.abs(Math.sin(t*34)) : 1;
      ctx.drawImage(sp2, o.x + wob, o.y, o.w, o.h);
      const sw = ((t*0.5 + o.x*0.01) % 1);
      const gx = o.x + wob + sw * o.w;
      ctx.globalAlpha *= 0.5;
      const sg = ctx.createLinearGradient(gx - 14, 0, gx + 14, 0); sg.addColorStop(0,'rgba(255,255,255,0)'); sg.addColorStop(0.5,'rgba(255,255,255,.75)'); sg.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(Math.max(o.x + wob, gx - 14), o.y, Math.min(28, o.w), o.h);
      ctx.restore();
      if(o.state === 'warn') drawCrackOverlay(o.x + wob, o.y, o.w, o.h, t, o.x, '#cfeaff');
      break;
    }
    case 'gear': {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,214,120,.26)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(o.gx, o.gy); ctx.lineTo(o.x + o.w/2, o.y + o.h/2); ctx.stroke();
      const sp2 = wSprite('gearp|' + Math.round(o.w), o.w, o.h, g => {
        const gr = g.createLinearGradient(0, 0, 0, o.h);
        gr.addColorStop(0, '#ffe6a8'); gr.addColorStop(0.35, '#d9a03c'); gr.addColorStop(1, '#7a4a14');
        rr(g, 0, 0, o.w, o.h, 5); g.fillStyle = gr; g.fill();
        g.fillStyle = '#3a2410'; for(let x = 8; x < o.w - 8; x += 16){ g.fillRect(x, o.h - 5, 8, 5); }
        g.strokeStyle = '#1a0e04'; g.lineWidth = 2.4; rr(g, 0.8, 0.8, o.w - 1.6, o.h - 1.6, 5); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.5)'; rr(g, 4, 2, o.w - 8, 2, 1); g.fill();
        g.fillStyle = '#2a1808'; g.beginPath(); g.arc(10, o.h*0.5, 2.6, 0, TAU); g.arc(o.w - 10, o.h*0.5, 2.6, 0, TAU); g.fill();
      });
      ctx.drawImage(sp2, o.x, o.y, o.w, o.h);
      ctx.restore();
      break;
    }
    case 'shelf': {
      const gr = ctx.createLinearGradient(o.x, 0, o.x + o.w, 0);
      gr.addColorStop(0, '#5e3a1c'); gr.addColorStop(0.5, '#8a5a2e'); gr.addColorStop(1, '#4a2c14');
      ctx.fillStyle = 'rgba(0,0,0,.32)'; rr(ctx, o.x + 4, o.y + 4, o.w, o.h, 6); ctx.fill();
      rr(ctx, o.x, o.y, o.w, o.h, 6); ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = '#22120a'; ctx.lineWidth = 3; rr(ctx, o.x + 1.2, o.y + 1.2, o.w - 2.4, o.h - 2.4, 6); ctx.stroke();
      const rows = Math.max(2, Math.round(o.h / 52));
      for(let r2=0; r2<rows; r2++){
        const y0 = o.y + 8 + r2 * (o.h - 12) / rows, rh = (o.h - 12) / rows - 6;
        ctx.fillStyle = 'rgba(14,8,4,.88)'; ctx.fillRect(o.x + 7, y0, o.w - 14, rh);
        const cols = ['#c0693a','#8a4a2a','#d9a04a','#5a7a6a','#a03a3a','#c8a86a','#6a4a8a'];
        for(let bx = o.x + 10; bx < o.x + o.w - 14; bx += 9){
          const bh = rh * (0.6 + hash(bx*1.7 + r2*3.1)*0.36);
          ctx.fillStyle = cols[((bx*7 + r2*11) | 0) % cols.length];
          ctx.fillRect(bx, y0 + rh - bh, 6.5, bh);
        }
      }
      break;
    }
    case 'glitch': {
      if(o.solid){
        const fl = o.blink ? (0.35 + 0.65*Math.abs(Math.sin(t*46 + o.x))) : 1;
        ctx.save(); ctx.globalAlpha = fl;
        const gr = ctx.createLinearGradient(0, o.y, 0, o.y + o.h);
        gr.addColorStop(0, '#7df9ff'); gr.addColorStop(0.5, '#3a6af0'); gr.addColorStop(1, '#2a1a6a');
        rr(ctx, o.x, o.y, o.w, o.h, 4); ctx.fillStyle = gr; ctx.fill();
        ctx.strokeStyle = '#e0ffff'; ctx.lineWidth = 2; rr(ctx, o.x + 1, o.y + 1, o.w - 2, o.h - 2, 4); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        for(let i=0;i<3;i++){ const gx = o.x + ((t*260 + i*37) % Math.max(1, o.w - 18)); ctx.fillRect(gx, o.y + 4, 12, 2.4); }
        ctx.restore();
      } else {
        ctx.save(); ctx.globalAlpha = 0.28 + 0.2*Math.abs(Math.sin(t*40));
        ctx.strokeStyle = '#7df9ff'; ctx.lineWidth = 1.6; ctx.setLineDash([6, 6]);
        rr(ctx, o.x, o.y, o.w, o.h, 4); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
      }
      break;
    }
    case 'beat': {
      const bi = beatInfo(o, t);
      if(bi.cur){
        const pulse = 1 - Math.min(1, bi.frac * 1.8);
        ctx.save();
        if(bi.change && bi.frac > 0.70) ctx.globalAlpha = 0.45 + 0.55*Math.abs(Math.sin(t*42));
        ctx.fillStyle = 'rgba(61,245,255,' + (0.10 + 0.16*pulse) + ')'; rr(ctx, o.x - 3, o.y - 3, o.w + 6, o.h + 6, 6); ctx.fill();
        const gr = ctx.createLinearGradient(0, o.y, 0, o.y + o.h);
        gr.addColorStop(0, '#d8ffff'); gr.addColorStop(0.45, '#3df5ff'); gr.addColorStop(1, '#1a5a8a');
        rr(ctx, o.x, o.y, o.w, o.h, 5); ctx.fillStyle = gr; ctx.fill();
        ctx.strokeStyle = '#f0ffff'; ctx.lineWidth = 2; rr(ctx, o.x + 1, o.y + 1, o.w - 2, o.h - 2, 5); ctx.stroke();
        ctx.fillStyle = 'rgba(255,93,240,' + (0.5 + 0.4*pulse) + ')'; ctx.fillRect(o.x + 5, o.y + o.h - 4.5, o.w - 10, 2.6);
        ctx.restore();
      } else if(bi.change && bi.frac > 0.60){
        const fl = 0.35 + 0.65*Math.abs(Math.sin(t*38 + o.x));
        ctx.save(); ctx.globalAlpha = fl;
        ctx.strokeStyle = '#3df5ff'; ctx.lineWidth = 2.4; rr(ctx, o.x + 1, o.y + 1, o.w - 2, o.h - 2, 5); ctx.stroke();
        ctx.fillStyle = 'rgba(61,245,255,.22)'; rr(ctx, o.x + 2, o.y + 2, o.w - 4, o.h - 4, 4); ctx.fill();
        ctx.restore();
      } else {
        ctx.save(); ctx.globalAlpha = 0.20;
        ctx.strokeStyle = '#5a7aa8'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 5]); rr(ctx, o.x, o.y, o.w, o.h, 5); ctx.stroke(); ctx.setLineDash([]);
        ctx.restore();
      }
      break;
    }
    case 'gswitch': {
      const pu = 0.65 + 0.35*Math.sin(t*5 + o.x*0.02);
      drawGlow(o.x + o.w/2, o.y + o.h/2, 54 + o.pulse*26, 'cyan', 0.30 + 0.18*pu + o.pulse*0.3);
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.32)'; rr(ctx, o.x + 2, o.y + 4, o.w, o.h + 4, 6); ctx.fill();
      const gr = ctx.createLinearGradient(0, o.y, 0, o.y + o.h);
      gr.addColorStop(0, '#d8f4ff'); gr.addColorStop(0.5, '#4a9ad8'); gr.addColorStop(1, '#1a3a6a');
      rr(ctx, o.x, o.y, o.w, o.h, 5); ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = '#0a1830'; ctx.lineWidth = 2.2; rr(ctx, o.x + 0.8, o.y + 0.8, o.w - 1.6, o.h - 1.6, 5); ctx.stroke();
      ctx.fillStyle = '#e8f8ff';
      const gcx = o.x + o.w/2, gcy = o.y + o.h/2;
      ctx.beginPath(); ctx.moveTo(gcx, gcy - 5.5); ctx.lineTo(gcx + 7, gcy + 1); ctx.lineTo(gcx + 2.6, gcy + 1); ctx.lineTo(gcx + 2.6, gcy + 5); ctx.lineTo(gcx - 2.6, gcy + 5); ctx.lineTo(gcx - 2.6, gcy + 1); ctx.lineTo(gcx - 7, gcy + 1); ctx.closePath(); ctx.fill();
      ctx.restore();
      break;
    }
  }
}

function drawGhost(o, t){
  const a = clamp(o.hitT/0.55, 0, 1);
  ctx.save();
  ctx.fillStyle = 'rgba(190,235,255,'+(0.42*a)+')'; rr(ctx, o.x, o.y, o.w, o.h, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,255,'+(0.95*a)+')'; ctx.lineWidth = 3; ctx.setLineDash([8,5]); rr(ctx, o.x, o.y, o.w, o.h, 6); ctx.stroke();
  ctx.restore();
}

function drawHudPlat(o, t){
  // 진짜 HUD(데스 패널)와 같은 톤의 깔끔한 슬래브 — 밟으면 잠시 뒤 '무거워!' 하며 glitch한다
  const sh = o.state === 'shake', tired = o.state === 'tired';
  const jx = sh ? Math.sin(t*95) * (1.5 + o.t*5) : (tired ? Math.sin(t*30)*1.1 : 0);
  const x = o.x + jx, w = o.w, top = o.y, ph = Math.max(42, o.h + 26);
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(ctx, x + 4, top + 6, w, ph, 13); ctx.fill();
  const gr = ctx.createLinearGradient(0, top, 0, top + ph);
  if(tired){ gr.addColorStop(0, '#2c2a40'); gr.addColorStop(1, '#191726'); }
  else { gr.addColorStop(0, '#241a3c'); gr.addColorStop(0.55, '#160f2a'); gr.addColorStop(1, '#0f0a1e'); }
  rr(ctx, x, top, w, ph, 12); ctx.fillStyle = gr; ctx.fill();
  ctx.lineWidth = 2.4; ctx.strokeStyle = sh ? 'rgba(255,110,110,.95)' : (tired ? 'rgba(150,140,180,.42)' : 'rgba(255,90,90,.68)');
  rr(ctx, x, top, w, ph, 12); ctx.stroke();
  rr(ctx, x + 5, top + 4, w - 10, 2.6, 1.3); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
  // mini skull + death counter (same family as the real HUD panel)
  drawSkull(ctx, x + 25, top + ph*0.55, 12);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '700 11px ' + F_PIX; ctx.fillStyle = tired ? '#c9c2e2' : '#ff9b9b';
  ctx.fillText(tired ? 'ERROR' : (sh ? 'HEAVY!' : 'DEATH'), x + 46, top + 12);
  ctx.textBaseline = 'alphabetic';
  ctx.font = '900 ' + Math.round(ph*0.5) + 'px ' + F_NUM; ctx.fillStyle = '#ffffff';
  ctx.fillText(String(deathsStage), x + 46, top + ph - 5);
  // right side bait chip
  const chipW = 62, chipX = x + w - chipW - 10, chipY = top + ph/2 - 12;
  rr(ctx, chipX, chipY, chipW, 24, 12);
  ctx.fillStyle = tired ? 'rgba(120,110,150,.25)' : (sh ? 'rgba(255,80,80,.32)' : 'rgba(120,255,170,.16)'); ctx.fill();
  ctx.lineWidth = 1.4; ctx.strokeStyle = tired ? 'rgba(180,170,210,.4)' : (sh ? 'rgba(255,120,120,.8)' : 'rgba(130,255,180,.6)'); ctx.stroke();
  ctx.font = '700 11px ' + F_PIX; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = tired ? '#9c94b8' : (sh ? '#ffd0d0' : '#b8ffcf');
  ctx.fillText(tired ? 'DIZZY' : (sh ? 'UH-OH' : 'SAFE'), chipX + chipW/2, top + ph/2 + 1);
  if(sh){
    ctx.save(); ctx.globalAlpha = 0.22 + 0.22*Math.abs(Math.sin(t*44)); ctx.fillStyle = '#ff5d5d';
    for(let i=0;i<3;i++){ const gy = top + 4 + ((t*260 + i*23) % (ph - 8)); ctx.fillRect(x + 3, gy, w - 6, 1.2); }
    ctx.restore();
  }
  ctx.restore();
}

function drawPad(pd, t){
  const pulse = 0.65 + 0.35*Math.sin(t*5 + pd.x*0.02);
  drawGlow(pd.x + pd.w/2, pd.y + pd.h/2, 62 + pd.pulse*34, 'purple', 0.42 + pd.pulse*0.45);
  const sp = wSprite('pad|'+Math.round(pd.w)+'|'+Math.round(pd.h), pd.w + 10, pd.h + 8, g => {
    g.translate(5, 4);
    g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, 2, 3, pd.w, pd.h, 6); g.fill();
    const gr = g.createLinearGradient(0,0,0,pd.h);
    gr.addColorStop(0, '#a35cff'); gr.addColorStop(0.5, '#7c3fe0'); gr.addColorStop(1, '#3a1a86');
    g.fillStyle = gr; rr(g, 0, 0, pd.w, pd.h, 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)'; rr(g, 2, 1.6, pd.w-4, pd.h*0.34, 4); g.fill();
    g.strokeStyle = '#22103c'; g.lineWidth = 2.4; rr(g, 0.8, 0.8, pd.w-1.6, pd.h-1.6, 6); g.stroke();
    for(let i=0;i<4;i++){ const rx = 6 + i*(pd.w-12)/3, ry = 3.4; g.fillStyle = '#d9b6ff'; g.beginPath(); g.arc(rx, ry, 1.4, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.beginPath(); g.moveTo(pd.w/2, pd.h/2-4.2); g.lineTo(pd.w/2+4.2, pd.h/2); g.lineTo(pd.w/2, pd.h/2+4.2); g.lineTo(pd.w/2-4.2, pd.h/2); g.closePath(); g.fill();
  });
  ctx.drawImage(sp, pd.x - 5, pd.y - 4, pd.w + 10, pd.h + 8);
  ctx.fillStyle = 'rgba(255,255,255,'+(0.5+0.45*pulse)+')';
  const cx = pd.x + pd.w/2;
  const dir = pd.ceil ? 1 : -1;
  for(let i=0;i<2;i++){
    const ay = pd.y + pd.h/2 + (pd.ceil ? 18 : -18) + dir * (i*9 + ((t*32)%9));
    ctx.beginPath(); ctx.moveTo(cx, ay + dir*5); ctx.lineTo(cx - 9, ay - dir*4); ctx.lineTo(cx + 9, ay - dir*4); ctx.closePath(); ctx.fill();
  }
}

function drawSpikes(x, y, w, h, dir, c1, c2){
  const th = (stData && stData.theme) || 'candy';
  if(dir === 'up' || dir === 'down'){
    // 지면 풀/돌 틈에 파인 어두운 홈에서 솟아나온 가시 (스티커처럼 위에 판판하게 얹히지 않음)
    const sp = wSprite('spkS|' + th + '|' + dir + '|' + Math.round(w) + '|' + Math.round(h), w + 8, h + 6, g => {
      g.translate(4, 0);
      const P = SPK_PAL[th] || SPK_PAL.candy;
      // narrow recessed groove cut into the ground surface (y = h)
      g.fillStyle = 'rgba(7,4,14,.92)'; rr(g, -1.5, h - 3.5, w + 3, 8.5, 3); g.fill();
      // blades tucked into the groove
      g.save(); g.beginPath(); g.rect(-1, -4, w + 2, h + 2.5); g.clip();
      drawSpikeBlades(g, w, h, th);
      g.restore();
      const lip = g.createLinearGradient(0, h - 9, 0, h + 4);
      lip.addColorStop(0, 'rgba(7,4,14,0)'); lip.addColorStop(0.55, 'rgba(7,4,14,.34)'); lip.addColorStop(1, 'rgba(7,4,14,.74)');
      g.fillStyle = lip; rr(g, -1.5, h - 3.5, w + 3, 8.5, 3); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.beginPath(); g.moveTo(1, h - 3.2); g.lineTo(w - 1, h - 3.2); g.stroke();
    });
    if(dir === 'up'){
      ctx.drawImage(sp, x - 4, y, w + 8, h + 6);
    } else {
      ctx.save(); ctx.translate(x - 4, y + h); ctx.scale(1, -1); ctx.drawImage(sp, 0, 0, w + 8, h + 6); ctx.restore();
    }
  } else {
    ctx.save();
    ctx.translate(x + w/2, y + h/2);
    ctx.rotate(dir === 'right' ? Math.PI/2 : -Math.PI/2);
    ctx.drawImage(getSpikeSp(h, w, 'up', th), -h/2, -w/2, h, w);
    ctx.restore();
  }
}

function drawDropBlock(x, y, w, h, t){
  if(!isFinite(y) || !isFinite(x)) return;
  const th = (stData && stData.theme) || 'candy';
  const sp = wSprite('drop|'+th+'|'+Math.round(w)+'|'+Math.round(h), w, h, g => bakeDropArt(g, w, h, th));
  ctx.drawImage(sp, x, y, w, h);
}

function drawSpikeMarker(x, w, t, fy){
  if(fy == null) fy = 0;
  const cx = x + w/2;
  const fl = 0.5 + 0.5*Math.sin(t*26);
  ctx.save();
  // column glow
  ctx.fillStyle = 'rgba(255,60,60,'+(0.08 + 0.1*fl)+')';
  ctx.fillRect(x, fy - 900, w, 900);
  // floor strip
  ctx.fillStyle = 'rgba(255,60,60,'+(0.55 + 0.45*fl)+')';
  rr(ctx, x, fy - 8, w, 8, 3); ctx.fill();
  // exclamation triangle
  const ty = fy - 170 - fl*10;
  drawGlow(cx, ty, 46, 'red', 0.55);
  ctx.fillStyle = '#ff3d3d'; ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, ty - 26); ctx.lineTo(cx + 24, ty + 14); ctx.lineTo(cx - 24, ty + 14); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '900 26px '+F_NUM; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', cx, ty + 1);
  ctx.restore();
}

function drawSneakChain(h, t){
  const cx1 = h.x + h.w*0.2 + 3.5, cx2 = h.x + h.w*0.8 - 3.5, top = h.y - 6;
  ctx.save();
  ctx.strokeStyle = 'rgba(14,12,30,.82)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  for(const cx of [cx1, cx2]){
    const grd = ctx.createLinearGradient(0, top - 190, 0, top);
    grd.addColorStop(0, 'rgba(14,12,30,0)'); grd.addColorStop(0.35, 'rgba(14,12,30,.55)'); grd.addColorStop(1, 'rgba(14,12,30,.85)');
    ctx.strokeStyle = grd;
    ctx.beginPath(); ctx.moveTo(cx, top); ctx.lineTo(cx, top - 190); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,200,230,.35)'; ctx.lineWidth = 1.1;
    ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.moveTo(cx - 0.8, top); ctx.lineTo(cx - 0.8, top - 180); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = grd; ctx.lineWidth = 3.4;
  }
  ctx.restore();
}

// warn 상태 공통 렌더: 바닥 틈새가 가운데서부터 서서히 벌어지고, 붉은 기운이 번쩍이며, 먼지가 솟는다
function drawWarnSlot(h, t){
  const k = clamp(h.t / Math.max(0.01, h.delay || 0.3), 0, 1);
  const e = easeOutCubic(k);
  const fl = 0.5 + 0.5*Math.sin(t*52);
  const cx = h.x + h.w/2;
  const sw = lerp(h.w*0.26, h.w + 4, e);
  const sh = lerp(2.6, 8.0, e);
  const sx = cx - sw/2, sy = h.floor - sh*0.5;  // 솟는 순간의 홈(h.floor-4 .. h.floor+4)과 정확히 이어짐
  ctx.save();
  // 바닥에 파인 어두운 틈새(점점 벌어짐)
  ctx.fillStyle = 'rgba(7,4,14,.9)';
  rr(ctx, sx, sy, sw, sh, Math.min(3.2, sh*0.5)); ctx.fill();
  // 틈 안쪽의 따뜻한 경고광
  ctx.fillStyle = 'rgba(255,92,64,' + ((0.34 + 0.42*fl) * (0.45 + 0.55*e)).toFixed(3) + ')';
  rr(ctx, sx + 1.8, sy + 1.1, Math.max(1, sw - 3.6), Math.max(1.2, sh - 2.2), 1.4); ctx.fill();
  // 틈 위를 스치는 미세한 진동선
  ctx.globalAlpha = (0.22 + 0.32*fl) * e;
  ctx.strokeStyle = '#ffb07a'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  const jx = Math.sin(t*66)*1.3;
  ctx.beginPath(); ctx.moveTo(sx - 3 + jx, h.floor - 1); ctx.lineTo(sx + sw + 3 + jx, h.floor - 1); ctx.stroke();
  ctx.restore();
}

function drawHazard(h, A, t){
  const th = (stData && stData.theme) || 'candy';
  if(h.kind === 'anchor'){
    if(h.state === 'warn'){
      const fl = 0.45 + 0.45*Math.abs(Math.sin(t*30));
      ctx.save();
      ctx.fillStyle = 'rgba(255,80,60,' + (0.20 + 0.30*fl) + ')'; rr(ctx, h.x + h.w*0.10, h.floor - 4, h.w*0.80, 5, 2.5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,110,90,' + (0.5 + 0.4*fl) + ')'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.ellipse(h.x + h.w/2, h.floor - 2, h.w*0.52, 7, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,220,200,.85)'; ctx.font = '700 12px ' + F_PIX; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', h.x + h.w/2, h.floor - 22 - fl*6);
      ctx.restore(); return;
    }
    if(h.state === 'idle' || h.state === 'done') return;
    const k = h.state === 'retract' ? 1 - clamp(h.t/0.34, 0, 1) : 1;
    ctx.save(); ctx.globalAlpha = k;
    const acx = h.x + h.w/2, atop = h.y;
    if(h.state === 'fall'){
      ctx.globalAlpha = k*0.35; ctx.strokeStyle = 'rgba(200,240,255,.7)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for(let i=0;i<3;i++){ const sx = acx + (i-1)*12; ctx.beginPath(); ctx.moveTo(sx, atop - 34 - i*12); ctx.lineTo(sx, atop - 4); ctx.stroke(); }
      ctx.globalAlpha = k;
    }
    ctx.strokeStyle = '#9fb2c8'; ctx.lineWidth = 3;
    for(let i=0;i<3;i++){ ctx.beginPath(); ctx.ellipse(acx + (i%2?2:-2), atop - 12 - i*13, 5, 7, 0, 0, TAU); ctx.stroke(); }
    ctx.strokeStyle = '#cfd8e6'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(acx, atop + 8, 7.5, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#8a98ac'; ctx.fillRect(acx - 4, atop + 15, 8, h.h - 30);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(acx - 4, atop + 15, 2.4, h.h - 30);
    ctx.fillStyle = '#7a889c'; rr(ctx, acx - 17, atop + 20, 34, 6, 3); ctx.fill();
    ctx.strokeStyle = '#a8b8cc'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(acx, atop + h.h - 12, 17, Math.PI*0.12, Math.PI*0.88); ctx.stroke();
    ctx.strokeStyle = '#e0eaf6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(acx, atop + h.h - 12, 17, Math.PI*0.25, Math.PI*0.75); ctx.stroke();
    ctx.restore();
    if(h.state === 'land' && h.t < 0.12){ ctx.save(); ctx.globalAlpha = 1 - h.t/0.12; ctx.fillStyle = '#fff'; rr(ctx, h.x - 8, h.floor - 7, h.w + 16, 7, 3); ctx.fill(); ctx.restore(); }
    return;
  }
  if(h.kind === 'symspike'){
    if(h.state === 'warn'){
      const fl = 0.35 + 0.5*Math.abs(Math.sin(t*36));
      ctx.save(); ctx.fillStyle = 'rgba(255,80,60,' + (0.30 + 0.45*fl) + ')';
      ctx.fillRect(h.x + h.w*0.08, h.dir === 'up' ? h.floor - 2.5 : h.ceil, h.w*0.84, 3);
      ctx.fillStyle = 'rgba(255,220,190,.8)';
      for(let i=0;i<4;i++){ const sx = h.x + h.w*(0.18 + i*0.21); ctx.beginPath(); ctx.moveTo(sx, h.dir === 'up' ? h.floor - 2 : h.ceil + 2); ctx.lineTo(sx + 5, h.dir === 'up' ? h.floor - 9 - fl*4 : h.ceil + 9 + fl*4); ctx.lineTo(sx + 10, h.dir === 'up' ? h.floor - 2 : h.ceil + 2); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    const prog = (h.state === 'up') ? spikeUpProg(h) : (h.state === 'down' ? Math.max(0, 1 - easeInCubic(Math.min(1, h.t/0.2))) : 0);
    if(prog > 0.01){
      const sp = wSprite('sym|' + th + '|' + Math.round(h.w) + '|' + Math.round(h.h) + '|' + h.dir, h.w, h.h, g => drawSpikeBlades(g, h.w, h.h, th));
      const hh = h.h * prog;
      ctx.save();
      if(h.dir === 'up'){
        ctx.beginPath(); ctx.rect(h.x - 2, h.floor - hh, h.w + 4, hh + 1.5); ctx.clip();
        ctx.drawImage(sp, h.x, h.floor - h.h, h.w, h.h);
      } else {
        ctx.beginPath(); ctx.rect(h.x - 2, h.ceil - 1, h.w + 4, hh + 2); ctx.clip();
        ctx.translate(0, 2 * h.ceil + h.h); ctx.scale(1, -1);
        ctx.drawImage(sp, h.x, h.ceil, h.w, h.h);
      }
      ctx.restore();
    }
    return;
  }
  if(h.kind === 'shock'){
    const sm = shockMode(h);
    const sy = h.floor;
    ctx.save();
    if(sm === 0){ ctx.globalAlpha = 0.30; ctx.fillStyle = '#3a3050'; ctx.fillRect(h.x + 6, sy - 3, h.w - 12, 3); ctx.globalAlpha = 0.5; ctx.fillStyle = '#7df9ff'; for(let x = h.x + 14; x < h.x + h.w - 14; x += 34){ ctx.fillRect(x, sy - 5, 6, 5); } ctx.restore(); return; }
    if(sm === 1){
      const fl = 0.4 + 0.6*Math.abs(Math.sin(t*42));
      ctx.globalAlpha = fl; ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(h.x + 8, sy - 4);
      const pseed = Math.floor(t*18);
      for(let x = h.x + 8; x <= h.x + h.w - 8; x += 14){ ctx.lineTo(x + 7, sy - (hash(pseed + x*0.37) < 0.5 ? 16 : 8)); }
      ctx.stroke();
      ctx.globalAlpha = fl * 0.5; ctx.fillStyle = '#ffe14d'; ctx.fillRect(h.x + 4, sy - 3, h.w - 8, 3);
      ctx.restore(); return;
    }
    ctx.globalAlpha = 0.20; ctx.fillStyle = '#7df9ff'; ctx.fillRect(h.x + 4, sy - 28, h.w - 8, 28);
    ctx.globalAlpha = 1; ctx.fillStyle = '#d8ffff'; ctx.fillRect(h.x + 6, sy - 4, h.w - 12, 4);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.globalAlpha = 0.9;
    for(let k=0;k<2;k++){
      ctx.beginPath(); const ph2 = Math.floor(t*26) + k*7; ctx.moveTo(h.x + 8, sy - 2);
      for(let x = h.x + 20; x < h.x + h.w - 10; x += 12){ ctx.lineTo(x, sy - 4 - hash(ph2*1.3 + x*0.11)*22); }
      ctx.stroke();
    }
    ctx.restore(); return;
  }
  if(h.kind === 'geyser'){
    const gs = geyserState(h);
    const gcx = h.x + h.w/2;
    ctx.save();
    if(gs.st === 0){
      ctx.globalAlpha = 0.55; ctx.fillStyle = '#ff7a2a'; ctx.beginPath(); ctx.ellipse(gcx, h.floor - 1, h.w*0.42, 4, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.4; ctx.strokeStyle = '#ffcf3d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(gcx, h.floor - 1, h.w*0.46 + 2*Math.sin(t*5), 5, 0, 0, TAU); ctx.stroke();
      ctx.restore(); return;
    }
    if(gs.st === 1){
      const k = gs.k;
      ctx.fillStyle = 'rgba(255,120,40,' + (0.25 + 0.5*k) + ')'; ctx.beginPath(); ctx.ellipse(gcx, h.floor - 1, h.w*(0.42 + 0.2*k), 4 + 4*k, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffd23f'; for(let i=0;i<4;i++){ const bx = gcx + Math.sin(t*9 + i*2)*h.w*0.3; const by = h.floor - 4 - ((t*90 + i*23) % 22); ctx.beginPath(); ctx.arc(bx, by, 2 + k*2, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#ff5a1f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(gcx, h.floor - 1, h.w*0.48, 5, 0, 0, TAU); ctx.stroke();
      ctx.restore(); return;
    }
    const k2 = gs.k, prog = k2 < 0.16 ? k2/0.16 : (k2 > 0.84 ? Math.max(0, 1 - (k2 - 0.84)/0.16) : 1);
    const gh = h.upH * prog, gw = h.w * (0.55 + 0.25*Math.min(1, 4*prog));
    const gr = ctx.createLinearGradient(0, h.floor - gh, 0, h.floor);
    gr.addColorStop(0, '#ffe066'); gr.addColorStop(0.25, '#ff7a1f'); gr.addColorStop(1, '#b8280c');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(gcx - gw*0.5, h.floor);
    for(let i=0;i<=4;i++){ const yy = h.floor - gh * i/4; ctx.lineTo(gcx - gw*0.5 + Math.sin(t*18 + i*1.7)*3, yy); }
    ctx.lineTo(gcx, h.floor - gh - 8);
    for(let i=4;i>=0;i--){ const yy = h.floor - gh * i/4; ctx.lineTo(gcx + gw*0.5 + Math.sin(t*18 + i*1.7 + 1)*3, yy); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,170,.85)'; for(let i=0;i<3;i++){ ctx.beginPath(); ctx.arc(gcx + Math.sin(t*11 + i*2.1)*gw*0.22, h.floor - gh*(0.25 + i*0.25), 3.4, 0, TAU); ctx.fill(); }
    ctx.restore(); return;
  }
  if(h.kind === 'rock'){
    const rs = rockState(h);
    const rcx = h.cx;
    ctx.save();
    if(rs.st === 0){ ctx.globalAlpha = 0.45; ctx.fillStyle = 'rgba(20,8,4,.35)'; ctx.beginPath(); ctx.ellipse(rcx, h.floor - 1, 14, 3.5, 0, 0, TAU); ctx.fill(); ctx.restore(); return; }
    if(rs.st === 1){
      const k = rs.k;
      ctx.fillStyle = 'rgba(10,4,2,' + (0.3 + 0.32*k) + ')'; ctx.beginPath(); ctx.ellipse(rcx, h.floor - 1, 12 + 16*k, 3 + 4*k, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,90,50,' + (0.5 + 0.4*Math.sin(t*40)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(rcx, h.floor - 1, 15 + 18*k, 4 + 4.5*k, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([4,6]); ctx.strokeStyle = 'rgba(255,140,80,.4)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(rcx, h.ceil); ctx.lineTo(rcx, h.floor - 8); ctx.stroke(); ctx.setLineDash([]);
      for(let i=0;i<3;i++){ const yy = h.ceil + ((t*260 + i*37) % Math.max(1, h.floor - h.ceil - 40)); ctx.fillStyle = '#8a5a44'; ctx.fillRect(rcx + (i-1)*8, yy, 5, 5); }
      ctx.restore(); return;
    }
    if(rs.st === 2){
      const ry = h.ceil + (h.floor - h.h - h.ceil) * rs.k * rs.k;
      ctx.globalAlpha = 0.4; ctx.strokeStyle = 'rgba(255,200,170,.6)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for(let i=0;i<3;i++){ const sx = rcx + (i-1)*12; ctx.beginPath(); ctx.moveTo(sx, ry - 26 - i*8); ctx.lineTo(sx, ry - 4); ctx.stroke(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#5a4a52'; ctx.strokeStyle = '#1a1014'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(rcx - 20, ry + 10); ctx.lineTo(rcx - 22, ry + 26); ctx.lineTo(rcx - 8, ry + 42); ctx.lineTo(rcx + 12, ry + 44); ctx.lineTo(rcx + 23, ry + 26); ctx.lineTo(rcx + 17, ry + 8); ctx.lineTo(rcx - 4, ry + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(rcx - 10, ry + 16); ctx.lineTo(rcx + 2, ry + 26); ctx.lineTo(rcx - 4, ry + 36); ctx.stroke();
      ctx.restore(); return;
    }
    const a = Math.max(0, 1 - rs.k);
    ctx.globalAlpha = a * 0.9;
    ctx.fillStyle = '#6a5a60'; ctx.beginPath(); ctx.moveTo(rcx - 22, h.floor); ctx.lineTo(rcx - 16, h.floor - 18); ctx.lineTo(rcx - 2, h.floor - 26); ctx.lineTo(rcx + 16, h.floor - 16); ctx.lineTo(rcx + 22, h.floor); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,170,90,' + a + ')'; for(let i=0;i<4;i++){ const px = rcx + (i-1.5)*13, py = h.floor - 10 - ((t*140 + i*17) % 26); ctx.fillRect(px, py, 3, 3); }
    ctx.restore(); return;
  }
  if(h.kind === 'book'){
    if(h.state === 'idle' || h.state === 'done' || h.state === 'warn') return;
    const a = h.state === 'retract' ? 1 - clamp(h.t/0.3, 0, 1) : 1;
    const bcx = h.x + h.w/2, bcy = h.y + h.h/2;
    ctx.save(); ctx.globalAlpha = a;
    if(h.state === 'fall' || h.state === 'bounce'){ ctx.globalAlpha = a*0.35; ctx.strokeStyle = 'rgba(255,230,190,.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; for(let i=0;i<3;i++){ const sx = h.x + 14 + i*(h.w-28)/2; ctx.beginPath(); ctx.moveTo(sx, h.y - 30 - i*10); ctx.lineTo(sx, h.y - 4); ctx.stroke(); } ctx.globalAlpha = a; }
    const rot = (h.state === 'fall' || h.state === 'bounce') ? Math.sin(h.t*12 + h.x)*0.16 : 0;
    ctx.translate(bcx, bcy); ctx.rotate(rot);
    ctx.fillStyle = '#7a1e1e'; rr(ctx, -h.w/2, -h.h/2, h.w, h.h, 4); ctx.fill();
    ctx.strokeStyle = '#240a0a'; ctx.lineWidth = 2.4; rr(ctx, -h.w/2 + 1, -h.h/2 + 1, h.w - 2, h.h - 2, 4); ctx.stroke();
    ctx.fillStyle = '#f2e6c8'; rr(ctx, -h.w/2 + 6, -h.h/2 + 5, h.w - 10, h.h - 10, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,50,.55)'; ctx.lineWidth = 1.2;
    for(let i=0;i<4;i++){ const yy = -h.h/2 + 13 + i*10; ctx.beginPath(); ctx.moveTo(-h.w/2 + 10, yy); ctx.lineTo(h.w/2 - 8, yy); ctx.stroke(); }
    ctx.fillStyle = '#5a1414'; ctx.fillRect(-h.w/2, -h.h/2, 7, h.h);
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(h.w*0.16, -h.h*0.22, 5, 0, TAU); ctx.fill();
    ctx.restore();
    return;
  }
  if(h.kind === 'bookmark'){
    const bx = h.bookX, fy = h.floor, bw = 34, bh = 78;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.32)'; rr(ctx, bx - bw/2 + 3, fy - bh + 3, bw, bh, 4); ctx.fill();
    const bgr = ctx.createLinearGradient(bx - bw/2, 0, bx + bw/2, 0);
    bgr.addColorStop(0, '#3a2a8a'); bgr.addColorStop(0.5, '#5a3ab0'); bgr.addColorStop(1, '#2e2070');
    rr(ctx, bx - bw/2, fy - bh, bw, bh, 4); ctx.fillStyle = bgr; ctx.fill();
    ctx.strokeStyle = '#150d34'; ctx.lineWidth = 2.4; rr(ctx, bx - bw/2 + 1, fy - bh + 1, bw - 2, bh - 2, 4); ctx.stroke();
    ctx.fillStyle = '#f2e6c8'; ctx.fillRect(bx + bw/2 - 7, fy - bh + 5, 5, bh - 10);
    ctx.fillStyle = '#ffd28a'; ctx.beginPath(); ctx.moveTo(bx - bw/2 + 8, fy - bh + 12); ctx.lineTo(bx + bw/2 - 14, fy - bh + 12); ctx.lineTo(bx + bw/2 - 14, fy - bh + 20); ctx.lineTo(bx - bw/2 + 8, fy - bh + 20); ctx.closePath(); ctx.fill();
    let bprog = 0;
    if(h.state === 'up') bprog = easeOutCubic(Math.min(1, h.t/0.085));
    else if(h.state === 'hold') bprog = 1;
    if(h.state === 'warn'){ const fl = 0.4 + 0.5*Math.abs(Math.sin(t*40)); ctx.globalAlpha = fl; ctx.fillStyle = '#ffd28a'; ctx.fillRect(h.dir > 0 ? bx + bw/2 - 4 : bx - bw/2 - 4, h.y - 2, 8, 4); ctx.globalAlpha = 1; }
    if(bprog > 0.02){
      const len = h.w * bprog, by2 = h.y;
      const gr = ctx.createLinearGradient(h.dir > 0 ? bx : bx - len, 0, h.dir > 0 ? bx + len : bx, 0);
      gr.addColorStop(0, '#ffd28a'); gr.addColorStop(1, '#ff5d4a');
      ctx.fillStyle = gr;
      ctx.beginPath();
      if(h.dir > 0){ ctx.moveTo(bx + bw/2 - 8, by2); ctx.lineTo(bx + len, by2 + h.h/2); ctx.lineTo(bx + bw/2 - 8, by2 + h.h); }
      else { ctx.moveTo(bx - bw/2 + 8, by2); ctx.lineTo(bx - len, by2 + h.h/2); ctx.lineTo(bx - bw/2 + 8, by2 + h.h); }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#3a1a0a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.beginPath(); ctx.arc(bx + h.dir * (bw/2 + len*0.45), by2 + h.h/2, 2.4, 0, TAU); ctx.fill();
    }
    ctx.restore(); return;
  }
  if(h.kind === 'clockpend'){
    const pp = pendPos(h);
    ctx.save();
    ctx.fillStyle = '#3a2a14'; rr(ctx, h.px - 16, h.py - 9, 32, 16, 5); ctx.fill();
    ctx.strokeStyle = '#0e0804'; ctx.lineWidth = 2.2; rr(ctx, h.px - 16, h.py - 9, 32, 16, 5); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(h.px, h.py + 1, 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,4,.9)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h.px, h.py + 2); ctx.lineTo(pp.x, pp.y); ctx.stroke();
    ctx.strokeStyle = '#d9a84a'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(h.px, h.py + 2); ctx.lineTo(pp.x, pp.y); ctx.stroke();
    drawGlow(pp.x, pp.y, 44, 'gold', 0.35);
    const gr = ctx.createRadialGradient(pp.x - 7, pp.y - 8, 2, pp.x, pp.y, h.r);
    gr.addColorStop(0, '#fff0b8'); gr.addColorStop(0.5, '#d9a03c'); gr.addColorStop(1, '#6e4410');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(pp.x, pp.y, h.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#1a0e04'; ctx.lineWidth = 2.8; ctx.beginPath(); ctx.arc(pp.x, pp.y, h.r, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(pp.x - h.r*0.32, pp.y - h.r*0.32, h.r*0.22, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(60,34,8,.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pp.x, pp.y, h.r*0.62, 0, TAU); ctx.stroke();
    ctx.restore(); return;
  }
  if(h.kind === 'hand'){
    const ang = handAngle(h);
    ctx.save();
    ctx.fillStyle = '#2a1a0c'; ctx.beginPath(); ctx.arc(h.cx, h.cy, 20, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(h.cx, h.cy, 15, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(h.cx, h.cy, 5, 0, TAU); ctx.fill();
    ctx.translate(h.cx, h.cy); ctx.rotate(ang);
    const L = h.len, th0 = h.th;
    const gr = ctx.createLinearGradient(0, 0, L, 0);
    gr.addColorStop(0, '#6e5530'); gr.addColorStop(0.5, '#e0c080'); gr.addColorStop(1, '#fff0c0');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.moveTo(0, -th0*0.9); ctx.lineTo(L*0.82, -th0*0.55); ctx.lineTo(L, 0); ctx.lineTo(L*0.82, th0*0.55); ctx.lineTo(0, th0*0.9); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#1a0e04'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.moveTo(10, -th0*0.35); ctx.lineTo(L*0.78, -th0*0.2); ctx.lineTo(L*0.78, 0); ctx.lineTo(10, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.moveTo(L - 4, -th0*1.5); ctx.lineTo(L + 16, 0); ctx.lineTo(L - 4, th0*1.5); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#1a0e04'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore(); return;
  }
  if(h.kind === 'sat'){
    const sp = satPos(h);
    ctx.save();
    ctx.strokeStyle = 'rgba(140,216,255,.22)'; ctx.lineWidth = 2; ctx.setLineDash([7, 9]);
    ctx.beginPath(); ctx.arc(h.cx, h.cy, h.orbitR, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    drawGlow(sp.x, sp.y, h.r*1.9, 'cyan', 0.35);
    ctx.translate(sp.x, sp.y); ctx.rotate(sp.a + Math.PI/2);
    ctx.fillStyle = '#2a4a9a'; rr(ctx, -h.r*1.85, -6, h.r*0.95, 12, 2); ctx.fill(); rr(ctx, h.r*0.9, -6, h.r*0.95, 12, 2); ctx.fill();
    ctx.strokeStyle = '#8fd8ff'; ctx.lineWidth = 1.4; rr(ctx, -h.r*1.85, -6, h.r*0.95, 12, 2); ctx.stroke(); rr(ctx, h.r*0.9, -6, h.r*0.95, 12, 2); ctx.stroke();
    const gr = ctx.createLinearGradient(0, -h.r*0.7, 0, h.r*0.7); gr.addColorStop(0, '#e6f2ff'); gr.addColorStop(0.5, '#9ab0d8'); gr.addColorStop(1, '#4a5a88');
    rr(ctx, -h.r*0.78, -h.r*0.72, h.r*1.56, h.r*1.44, 4); ctx.fillStyle = gr; ctx.fill();
    ctx.strokeStyle = '#101a34'; ctx.lineWidth = 2.2; rr(ctx, -h.r*0.78, -h.r*0.72, h.r*1.56, h.r*1.44, 4); ctx.stroke();
    ctx.fillStyle = '#ff5d6e'; ctx.beginPath(); ctx.arc(0, 0, h.r*0.22, 0, TAU); ctx.fill();
    ctx.restore(); return;
  }
  if(h.kind === 'icicle'){
    if(h.state === 'idle'){
      ctx.save(); ctx.fillStyle = 'rgba(210,245,255,.85)'; rr(ctx, h.x - 6, h.y0 - 8, h.w + 12, 10, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(30,90,130,.7)'; ctx.lineWidth = 1.6; rr(ctx, h.x - 6, h.y0 - 8, h.w + 12, 10, 4); ctx.stroke(); ctx.restore();
      drawIcicleShape(h.x + h.w/2, h.y0, h.w, h.h, t, 1);
    } else if(h.state === 'warn'){
      const k = clamp(h.t / h.delay, 0, 1);
      ctx.save();
      // 바닥 그림자 경고가 점점 커지고 붉은 링이 번쩍인다
      ctx.fillStyle = 'rgba(6,10,24,' + (0.22 + 0.30*k).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(h.x + h.w/2, h.floor - 1, 10 + 20*k, 3 + 4*k, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,70,70,' + (0.55 + 0.4*Math.sin(t*40)).toFixed(3) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(h.x + h.w/2, h.floor - 1, 13 + 22*k, 4 + 5*k, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(255,120,120,.35)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(h.x + h.w/2, h.y0 + h.h); ctx.lineTo(h.x + h.w/2, h.floor - 4); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      drawIcicleShape(h.x + h.w/2 + Math.sin(t*70)*2.2, h.y0, h.w, h.h, t, 1);
    } else if(h.state === 'fall'){
      ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = 'rgba(210,245,255,.8)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for(let i=0;i<3;i++){ const sx = h.x + h.w/2 + (i-1)*9; ctx.beginPath(); ctx.moveTo(sx, h.y - 26 - i*10); ctx.lineTo(sx, h.y - 4); ctx.stroke(); }
      ctx.restore();
      drawIcicleShape(h.x + h.w/2, h.y, h.w, h.h, t, 1);
    } else if(h.state === 'land'){
      const a = Math.max(0, 1 - h.t/0.5);
      ctx.save(); ctx.globalAlpha = a;
      for(let i=0;i<5;i++){ const sx = h.x + h.w/2 + (i-2)*11, sh = 8 + hash(i*3.1)*10; ctx.fillStyle = 'rgba(190,240,255,.9)'; ctx.beginPath(); ctx.moveTo(sx-4, h.floor); ctx.lineTo(sx, h.floor-sh); ctx.lineTo(sx+4, h.floor); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    return;
  }
  if(h.kind === 'laser'){
    const mode = laserMode(h);
    const col = h.col || '#ff3df0';
    ctx.save();
    if(h.axis === 'h'){
      const x0 = h.x, x1 = h.x + h.w, cy = h.cy;
      for(const ex of [x0, x1]){ ctx.fillStyle = '#20263e'; rr(ctx, ex - 7, cy - 9, 14, 18, 4); ctx.fill(); ctx.strokeStyle = '#7de8ff'; ctx.lineWidth = 1.6; rr(ctx, ex - 7, cy - 9, 14, 18, 4); ctx.stroke(); ctx.fillStyle = mode === 2 ? '#ffffff' : col; ctx.beginPath(); ctx.arc(ex, cy, 3.2, 0, TAU); ctx.fill(); }
      if(mode === 0){ ctx.globalAlpha = 0.22; ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.setLineDash([5, 7]); ctx.beginPath(); ctx.moveTo(x0 + 8, cy); ctx.lineTo(x1 - 8, cy); ctx.stroke(); ctx.setLineDash([]); }
      else if(mode === 1){ const fl = 0.35 + 0.55*Math.abs(Math.sin(t*46)); ctx.globalAlpha = fl; ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x0 + 8, cy); ctx.lineTo(x1 - 8, cy); ctx.stroke(); }
      else {
        ctx.globalAlpha = 0.20; ctx.fillStyle = col; ctx.fillRect(x0 + 7, cy - 11, x1 - x0 - 14, 22);
        ctx.globalAlpha = 0.55; ctx.fillStyle = col; ctx.fillRect(x0 + 7, cy - 5, x1 - x0 - 14, 10);
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect(x0 + 7, cy - 2, x1 - x0 - 14, 4);
        ctx.globalAlpha = 0.45 + 0.35*Math.sin(t*30); ctx.fillStyle = '#ffffff'; for(let px = x0 + 20 + ((t*260) % 40); px < x1 - 14; px += 40) ctx.fillRect(px, cy - 2, 12, 4);
      }
    } else {
      const cx = h.cx, y0 = h.y0, y1 = h.y1;
      for(const ey of [y0, y1]){ ctx.fillStyle = '#20263e'; rr(ctx, cx - 9, ey - 7, 18, 14, 4); ctx.fill(); ctx.strokeStyle = '#7de8ff'; ctx.lineWidth = 1.6; rr(ctx, cx - 9, ey - 7, 18, 14, 4); ctx.stroke(); ctx.fillStyle = mode === 2 ? '#ffffff' : col; ctx.beginPath(); ctx.arc(cx, ey, 3.2, 0, TAU); ctx.fill(); }
      if(mode === 0){ ctx.globalAlpha = 0.22; ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.setLineDash([5, 7]); ctx.beginPath(); ctx.moveTo(cx, y0 + 8); ctx.lineTo(cx, y1 - 8); ctx.stroke(); ctx.setLineDash([]); }
      else if(mode === 1){ const fl = 0.35 + 0.55*Math.abs(Math.sin(t*46)); ctx.globalAlpha = fl; ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(cx, y0 + 8); ctx.lineTo(cx, y1 - 8); ctx.stroke(); }
      else {
        ctx.globalAlpha = 0.20; ctx.fillStyle = col; ctx.fillRect(cx - 11, y0 + 7, 22, y1 - y0 - 14);
        ctx.globalAlpha = 0.55; ctx.fillStyle = col; ctx.fillRect(cx - 5, y0 + 7, 10, y1 - y0 - 14);
        ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 2, y0 + 7, 4, y1 - y0 - 14);
        ctx.globalAlpha = 0.45 + 0.35*Math.sin(t*30); ctx.fillStyle = '#ffffff'; for(let py = y0 + 20 + ((t*260) % 40); py < y1 - 14; py += 40) ctx.fillRect(cx - 2, py, 4, 12);
      }
    }
    ctx.restore();
    return;
  }
  if(h.kind === 'wave'){
    const surf = waveSurf(h);
    const bot = camY + visH/2 + 60;
    if(surf < bot){
      ctx.save();
      const gr = ctx.createLinearGradient(0, surf, 0, surf + 190);
      gr.addColorStop(0, '#ffe066'); gr.addColorStop(0.12, '#ff7a1f'); gr.addColorStop(0.45, '#c9280c'); gr.addColorStop(1, '#4a0806');
      ctx.fillStyle = gr; ctx.fillRect(h.x, surf, h.w, bot - surf + 40);
      ctx.fillStyle = 'rgba(255,244,170,.92)';
      ctx.beginPath(); ctx.moveTo(h.x, surf + 4);
      for(let x = h.x; x <= h.x + h.w; x += 16){ ctx.lineTo(x, surf + 4 + Math.sin(t*6 + x*0.05)*3); }
      ctx.lineTo(h.x + h.w, surf + 16); ctx.lineTo(h.x, surf + 16); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,200,90,.65)';
      for(let i=0;i<5;i++){ const bx = h.x + (((hash(i*3.7) * h.w + t*20*(i%2?1:-1)) % h.w) + h.w) % h.w; const by = surf + 20 + ((t*50 + i*40) % 70); ctx.beginPath(); ctx.arc(bx, by, 2 + hash(i)*2.4, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
    return;
  }
  if(h.kind === 'pendulum'){
    const pp = pendPos(h);
    ctx.save();
    ctx.fillStyle = '#3a3f58'; rr(ctx, h.px - 15, h.py - 8, 30, 14, 4); ctx.fill();
    ctx.strokeStyle = '#10121f'; ctx.lineWidth = 2; rr(ctx, h.px - 15, h.py - 8, 30, 14, 4); ctx.stroke();
    ctx.strokeStyle = 'rgba(14,10,24,.9)'; ctx.lineWidth = 5.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(h.px, h.py + 2); ctx.lineTo(pp.x, pp.y); ctx.stroke();
    ctx.strokeStyle = '#a8b6d8'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(h.px, h.py + 2); ctx.lineTo(pp.x, pp.y); ctx.stroke();
    ctx.restore();
    drawSaw(pp.x, pp.y, h.r, t*11 + h.px, '#ffd6c2', '#8a241c');
    return;
  }
  if(h.kind === 'flipspike'){
    if(h.state === 'warn'){ drawWarnSlot(h, t); return; }
    let prog = 0;
    if(h.state === 'up') prog = easeOutCubic(Math.min(1, h.t/0.085));
    else if(h.state === 'hold') prog = 1;
    else if(h.state === 'down') prog = Math.max(0, 1 - easeInCubic(Math.min(1, h.t/0.2)));
    if(prog > 0.01){
      const slot = wSprite('slot|' + th + '|' + Math.round(h.w), h.w + 4, 10, g => {
        g.fillStyle = 'rgba(7,4,14,.92)'; rr(g, 0, 1, h.w + 4, 8, 3); g.fill();
        const rg2 = g.createLinearGradient(0, 1, 0, 9); rg2.addColorStop(0, 'rgba(255,255,255,.18)'); rg2.addColorStop(0.45, 'rgba(0,0,0,.15)'); rg2.addColorStop(1, 'rgba(0,0,0,.6)');
        g.fillStyle = rg2; rr(g, 0, 1, h.w + 4, 8, 3); g.fill();
      });
      ctx.drawImage(slot, h.x - 2, h.floor - 4, h.w + 4, 8);
      const sp = wSprite('blade|' + th + '|' + Math.round(h.w) + '|' + Math.round(h.h), h.w, h.h, g => drawSpikeBlades(g, h.w, h.h, th));
      const hh = h.h * prog;
      ctx.save(); ctx.beginPath(); ctx.rect(h.x - 2, h.floor - hh, h.w + 4, hh + 1.5); ctx.clip();
      ctx.drawImage(sp, h.x, h.floor - h.h, h.w, h.h);
      ctx.restore();
      ctx.fillStyle = 'rgba(8,5,16,.42)'; ctx.fillRect(h.x, h.floor - 1.4, h.w, 1.8);
    }
    return;
  }
  if(h.kind === 'drop'){
    // 발동 전(idle/done)에는 아무것도 그리지 않는다 — 허공에 매달린 사슬/블록 없음
    if(h.state === 'idle' || h.state === 'done') return;
    if(h.state === 'warn'){
      // 0.14초짜리 짧은 바닥 티저만 스친다
      const fl = 0.5 + 0.5*Math.sin(t*46);
      ctx.save();
      ctx.fillStyle = 'rgba(255,80,60,' + (0.22 + 0.34*fl) + ')'; rr(ctx, h.x + h.w*0.15, h.floor - 3, h.w*0.7, 4, 2); ctx.fill();
      ctx.restore();
      return;
    }
    if(h.state === 'fall'){
      // 화면 위에서 떨어지는 중 — 속도선 + 블록
      ctx.save(); ctx.globalAlpha = 0.32; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for(let i=0;i<3;i++){ const sx = h.x + 14 + i*(h.w - 28)/2; ctx.beginPath(); ctx.moveTo(sx, h.y - 40 - (i%2)*16); ctx.lineTo(sx, h.y - 6); ctx.stroke(); }
      ctx.restore();
      drawDropBlock(h.x, h.y, h.w, h.h, t);
    } else if(h.state === 'land' || h.state === 'retract'){
      if(h.state === 'retract'){
        // 다시 위로 스르륵 사라지며 돌아간다 (공중에 다시 떠 보이지 않게 페이드아웃)
        const k = clamp(h.t/0.34, 0, 1);
        ctx.save(); ctx.globalAlpha = 1 - k; drawDropBlock(h.x, h.y, h.w, h.h, t); ctx.restore();
        return;
      }
      drawDropBlock(h.x, h.y, h.w, h.h, t);
      if(h.t < 0.12){
        ctx.save(); ctx.globalAlpha = 1 - h.t/0.12; ctx.fillStyle = '#fff';
        rr(ctx, h.x - 10, h.floor - 8, h.w + 20, 8, 4); ctx.fill(); ctx.restore();
      }
    }
  } else if(h.kind === 'rise' || h.kind === 'land'){
    // 발동 전(idle)에는 평범한 풀밭/돌바닥 그대로 — 가시·경고선 전혀 없음
    if(h.state === 'idle') return;
    let prog = 0;
    if(h.state === 'up') prog = spikeUpProg(h);
    else if(h.state === 'down') prog = Math.max(0, 1 - easeInCubic(Math.min(1, h.t/0.16)));
    if(prog > 0.01){
      const slot = wSprite('slot|' + th + '|' + Math.round(h.w), h.w + 4, 10, g => {
        g.fillStyle = 'rgba(7,4,14,.92)'; rr(g, 0, 1, h.w + 4, 8, 3); g.fill();
        const rg2 = g.createLinearGradient(0, 1, 0, 9); rg2.addColorStop(0, 'rgba(255,255,255,.18)'); rg2.addColorStop(0.45, 'rgba(0,0,0,.15)'); rg2.addColorStop(1, 'rgba(0,0,0,.6)');
        g.fillStyle = rg2; rr(g, 0, 1, h.w + 4, 8, 3); g.fill();
      });
      ctx.drawImage(slot, h.x - 2, h.floor - 4, h.w + 4, 8);
      const sp = wSprite('blade|' + th + '|' + Math.round(h.w) + '|' + Math.round(h.h), h.w, h.h, g => drawSpikeBlades(g, h.w, h.h, th));
      const hh = h.h * prog;
      ctx.save(); ctx.beginPath(); ctx.rect(h.x - 2, h.floor - hh, h.w + 4, hh + 1.5); ctx.clip();
      ctx.drawImage(sp, h.x, h.floor - h.h, h.w, h.h);
      ctx.restore();
      ctx.fillStyle = 'rgba(8,5,16,.42)'; ctx.fillRect(h.x, h.floor - 1.4, h.w, 1.8);
    }
    if(h.state === 'warn'){
      // 경고: 바닥 틈새가 서서히 열리고 붉은 기운이 번쩍인다 (먼지는 warnDustTick이 솟게 함)
      drawWarnSlot(h, t);
    }
  }
}

function drawCoin(c, t){
  if(c.used) return;
  const bob = Math.sin(t*3 + c.x*0.01)*3;
  const sx = Math.abs(Math.cos(t*4 + c.spin));
  drawGlow(c.x, c.y + bob, 30, 'gold', 0.55);
  const sp = wSprite('coin|1', 40, 40, g => {
    g.translate(20, 20);
    const gr = g.createRadialGradient(-5, -6, 1, 0, 0, 16);
    gr.addColorStop(0, '#fff8c9'); gr.addColorStop(0.5, '#ffd23f'); gr.addColorStop(1, '#e0930c');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill();
    g.strokeStyle = '#7a4a08'; g.lineWidth = 2.4; g.stroke();
    g.strokeStyle = '#fff3b0'; g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.stroke();
    g.fillStyle = '#c27a06'; star(g, 0, 0.6, 6.2, 5); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(-5.5, -6.5, 3.4, 1.8, -0.6, 0, TAU); g.fill();
  });
  ctx.save(); ctx.translate(c.x, c.y + bob); ctx.scale(0.28 + 0.72*sx, 1);
  ctx.drawImage(sp, -20, -20, 40, 40);
  ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.45 + 0.5*Math.sin(t*7 + c.x);
  ctx.strokeStyle = '#fffbe0'; ctx.lineWidth = 2;
  const tx = c.x + 13, ty = c.y + bob - 14;
  ctx.beginPath(); ctx.moveTo(tx-5, ty); ctx.lineTo(tx+5, ty); ctx.moveTo(tx, ty-5); ctx.lineTo(tx, ty+5); ctx.stroke();
  ctx.restore();
}

function star(c, x, y, r, n){
  c.beginPath();
  for(let i=0;i<n*2;i++){
    const a = -Math.PI/2 + i*Math.PI/n;
    const rr2 = i%2 ? r*0.45 : r;
    const px = x + Math.cos(a)*rr2, py = y + Math.sin(a)*rr2;
    if(i===0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fill();
}

function drawFlag(f, t){
  if(f.state === 'gone') return;
  if(f.type === 'fakeCamp'){ drawFakeCamp(f, t); return; }
  if(f.type === 'warpSave'){
    drawGlow(f.x, (f.cd > 0 ? f.yBase - 46 : f.yBase - 50), 76, 'purple', (f.cd > 0 ? 0.45 : 0.32) + 0.14*Math.sin(t*5 + f.x));
    ctx.save();
    ctx.strokeStyle = f.passed ? 'rgba(125,249,255,.85)' : (f.cd > 0 ? 'rgba(120,235,255,.88)' : 'rgba(199,125,255,.82)');
    ctx.lineWidth = 2; ctx.setLineDash(f.cd > 0 ? [] : [6, 6]); ctx.lineDashOffset = -t*30;
    ctx.beginPath(); ctx.ellipse(f.x, f.yBase - 46, 30 + Math.sin(t*9)*2, 46, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    if(f.warpFx > 0){ ctx.globalAlpha = f.warpFx*2; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(f.x, f.yBase - 46, 40 - f.warpFx*40, 54 - f.warpFx*30, 0, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  if(f.state === 'fly'){
    // 깃대만 남고 깃발 천이 날아간다
    drawBarePole(f.poleX, f.poleY, f.ceil, f.type === 'goal');
    const k = f.flyK || 0;
    drawGlow(f.x, f.yBase - 30, 70, 'gold', 0.7);
    ctx.save(); ctx.translate(f.x, f.yBase - 26); ctx.rotate(Math.sin(t*16)*0.14 + k*Math.PI*0.6);
    drawClothShape(ctx, 44, 30, '#ffe066', '#ff9f1c', t, true);
    ctx.restore();
    return;
  }
  ctx.save();
  if(f.moved && f.type === 'goal' && f.poleX != null) drawBarePole(f.poleX, f.poleY, f.ceil, true);
  if(f.dcy) ctx.translate(Math.sin(t*36 + f.x*0.3)*1.6, 0);
  drawFlagBody(f, t);
  ctx.restore();
  if(f.type === 'warpSave' && f.cd > 0 && !f.passed){
    ctx.save(); ctx.font = '700 11px ' + F_PIX; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle = 'rgba(8,14,30,.78)'; rr(ctx, f.x - 26, f.yBase - 122, 52, 17, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(120,235,255,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#9feaff'; ctx.fillText('SAFE', f.x, f.yBase - 113); ctx.restore();
  }
}
function drawFlagBody(f, t){
  if(f.state === 'gone') return;
  const isGoal = f.type === 'goal' || f.type === 'flee' || f.type === 'fakeGoal';
  const dir = f.ceil ? 1 : -1;
  const len = isGoal ? 116 : 96;
  const topY = f.yBase + dir * len;
  if(f.passed && !isGoal) drawGlow(f.x, f.yBase - 50, 74, 'cyan', 0.3 + 0.16*Math.sin(t*6 + f.x));
  if(isGoal || f.type === 'flee') drawGlow(f.x, (f.yBase + topY)/2, 84, 'gold', 0.35 + 0.16*Math.sin(t*5 + f.x));
  // pedestal (stone base + metal plate)
  ctx.save();
  ctx.translate(f.x, f.yBase);
  if(dir > 0) ctx.rotate(Math.PI);
  ctx.fillStyle = 'rgba(0,0,0,.32)'; rr(ctx, -16, 1, 34, 9, 3); ctx.fill();
  const bg = ctx.createLinearGradient(0, -6, 0, 8);
  bg.addColorStop(0, '#d6def0'); bg.addColorStop(0.5, '#8a97b8'); bg.addColorStop(1, '#404a6e');
  ctx.fillStyle = bg; rr(ctx, -14, -6, 28, 12, 3); ctx.fill();
  ctx.strokeStyle = '#161226'; ctx.lineWidth = 2; rr(ctx, -14, -6, 28, 12, 3); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; rr(ctx, -11, -4.4, 22, 2, 1); ctx.fill();
  ctx.fillStyle = isGoal ? '#ffe066' : (f.passed ? '#8ef6ff' : '#cfd8ec'); ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, TAU); ctx.fill();
  ctx.restore();
  // pole with light-to-dark shading + outline
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 6.2; ctx.beginPath(); ctx.moveTo(f.x, f.yBase - dir*2); ctx.lineTo(f.x, topY); ctx.stroke();
  const pg = ctx.createLinearGradient(f.x - 3, 0, f.x + 3, 0);
  pg.addColorStop(0, '#fff2d0'); pg.addColorStop(0.45, '#e2c79a'); pg.addColorStop(1, '#8d6e44');
  ctx.strokeStyle = pg; ctx.lineWidth = 3.0; ctx.beginPath(); ctx.moveTo(f.x, f.yBase - dir*4); ctx.lineTo(f.x, topY + dir*4); ctx.stroke();
  // finial orb
  ctx.fillStyle = '#2b1220'; ctx.beginPath(); ctx.arc(f.x, topY + dir*2, 5.2, 0, TAU); ctx.fill();
  ctx.fillStyle = isGoal ? '#ffe066' : (f.passed ? '#8ef6ff' : '#cfd8ec'); ctx.beginPath(); ctx.arc(f.x - 0.6, topY + dir*1.4, 3.2, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(f.x - 1.4, topY + dir*0.6, 1.1, 0, TAU); ctx.fill();
  // cloth
  ctx.save();
  ctx.translate(f.x, topY);
  if(dir > 0) ctx.rotate(Math.PI);
  let col1, col2;
  if(isGoal){ col1 = '#ffe066'; col2 = '#ff9f1c'; }
  else if(f.passed){ col1 = '#8ef6ff'; col2 = '#2f9cff'; }
  else { col1 = '#c2cfe4'; col2 = '#7386a8'; }
  if((f.type === 'fakeBoom' || f.type === 'decoy') && f.state === 'fuse'){ col1 = (Math.sin(t*48) > 0) ? '#ff8a8a' : '#ffffff'; col2 = '#ff3d3d'; }
  const clothH = isGoal ? 46 : 36, clothW = isGoal ? 46 : 38;
  const wave = Math.sin(t*5 + f.x*0.05)*4, wave2 = Math.sin(t*5 + 1.4 + f.x*0.05)*3;
  if(f.state === 'spent'){
    ctx.fillStyle = 'rgba(180,190,210,.55)';
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(22, 12); ctx.lineTo(0, 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 1.8; ctx.stroke();
  } else {
    const pathCloth = ()=>{
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.quadraticCurveTo(clothW*0.32, 1.5 + wave*0.5, clothW*0.62, 6 + wave2);
      ctx.quadraticCurveTo(clothW*0.84, 8 + wave, clothW, 11 + wave);
      ctx.lineTo(clothW - 6, clothH*0.58 + wave*0.6);
      ctx.quadraticCurveTo(clothW*0.55, clothH*0.46 + wave2*0.5, 0, clothH*0.74 + 4);
      ctx.closePath();
    };
    // back layer (darker, slightly offset for 2-ply shading)
    ctx.save(); ctx.translate(3, 4);
    ctx.fillStyle = col2; pathCloth(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,10,24,.65)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.restore();
    // front layer base
    ctx.fillStyle = col2; pathCloth(); ctx.fill();
    ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
    // light upper fold
    ctx.fillStyle = col1;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.quadraticCurveTo(clothW*0.32, 1.5 + wave*0.5, clothW*0.62, 6 + wave2);
    ctx.quadraticCurveTo(clothW*0.84, 8 + wave, clothW, 11 + wave);
    ctx.lineTo(clothW - 2, clothH*0.44 + wave*0.5);
    ctx.quadraticCurveTo(clothW*0.5, clothH*0.28 + wave2*0.4, 0, clothH*0.5 + 4);
    ctx.closePath(); ctx.fill();
    // fold shade streak
    ctx.strokeStyle = 'rgba(20,10,24,.28)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(6, clothH*0.52 + 3); ctx.quadraticCurveTo(clothW*0.5, clothH*0.4 + wave2*0.5, clothW - 8, clothH*0.5 + wave*0.5); ctx.stroke();
    // stitching highlight
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.1; ctx.setLineDash([3,3]);
    ctx.beginPath(); ctx.moveTo(3, clothH*0.7); ctx.quadraticCurveTo(clothW*0.5, clothH*0.54 + wave2*0.5, clothW - 8, clothH*0.58 + wave*0.6); ctx.stroke();
    ctx.setLineDash([]);
    if(isGoal || f.passed){
      ctx.fillStyle = 'rgba(255,255,255,.9)'; star(ctx, clothW*0.44, clothH*0.34 + wave*0.3, 7.5, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(20,10,24,.55)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    if(isGoal){
      const look = clamp(((player ? player.x : f.x) - f.x)/160, -1, 1);
      for(const s2 of [-1, 1]){
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(clothW*0.62 + s2*8, clothH*0.56 + wave*0.4, 5, 6, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#1a0d14'; ctx.beginPath(); ctx.arc(clothW*0.62 + s2*8 + look*2, clothH*0.56 + wave*0.4 + 1, 2.2, 0, TAU); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawSaw(x, y, r, spin, c1, c2){
  const key = 'saw|' + Math.round(r) + '|' + c1 + '|' + c2;
  const sp = wSprite(key, r*2.5, r*2.5, g => {
    g.translate(r*1.25, r*1.25);
    const teeth = 10;
    // 톱니: 어두운 강철 베이스 + 밝은 날 하이라이트
    g.fillStyle = c2; g.beginPath();
    for(let i=0;i<teeth;i++){
      const a0 = i/teeth*TAU, a1 = (i+0.5)/teeth*TAU, a2 = (i+1)/teeth*TAU;
      if(i===0) g.moveTo(Math.cos(a0)*r*0.82, Math.sin(a0)*r*0.82);
      g.lineTo(Math.cos(a1)*r*1.16, Math.sin(a1)*r*1.16);
      g.lineTo(Math.cos(a2)*r*0.82, Math.sin(a2)*r*0.82);
    }
    g.closePath(); g.fill();
    g.strokeStyle = '#100a18'; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke();
    g.strokeStyle = c1; g.lineWidth = 1.4; g.lineJoin = 'round'; g.beginPath();
    for(let i=0;i<teeth;i++){
      const a1 = (i+0.5)/teeth*TAU, a2 = (i+0.5)/teeth*TAU - 0.16;
      g.moveTo(Math.cos(a1)*r*1.12, Math.sin(a1)*r*1.12);
      g.lineTo(Math.cos(a2)*r*0.94, Math.sin(a2)*r*0.94);
    }
    g.stroke();
    // 본체 원판: 강철 그라디언트 + 음각 링
    const bg2 = g.createRadialGradient(-r*0.3, -r*0.35, r*0.1, 0, 0, r*0.9);
    bg2.addColorStop(0, '#ffffff'); bg2.addColorStop(0.42, c1); bg2.addColorStop(1, c2);
    g.fillStyle = bg2; g.beginPath(); g.arc(0, 0, r*0.86, 0, TAU); g.fill();
    g.strokeStyle = '#100a18'; g.lineWidth = 2.6; g.stroke();
    g.strokeStyle = 'rgba(20,12,32,.45)'; g.lineWidth = 2.2; g.beginPath(); g.arc(0, 0, r*0.64, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(20,12,32,.25)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, r*0.74, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, r*0.56, -2.5, -1.2); g.stroke();
    g.fillStyle = c2;
    for(let i=0;i<5;i++){ const a = i/5*TAU; g.beginPath(); g.arc(Math.cos(a)*r*0.48, Math.sin(a)*r*0.48, r*0.075, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.5)';
    for(let i=0;i<5;i++){ const a = i/5*TAU; g.beginPath(); g.arc(Math.cos(a)*r*0.48 - r*0.025, Math.sin(a)*r*0.48 - r*0.025, r*0.025, 0, TAU); g.fill(); }
    g.fillStyle = '#1a1024'; g.beginPath(); g.arc(0, 0, r*0.30, 0, TAU); g.fill();
    g.strokeStyle = '#0d0816'; g.lineWidth = 1.8; g.stroke();
    g.fillStyle = '#ffd166'; g.beginPath(); g.arc(0, 0, r*0.13, 0, TAU); g.fill();
  });
  ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x + 3, y + r*0.95, r*0.72, r*0.2, 0, 0, TAU); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(x, y);
  ctx.globalAlpha = 0.26; ctx.strokeStyle = c1; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.rotate(spin*0.5);
  ctx.beginPath(); ctx.arc(0, 0, r*1.13, 0.2, 1.05); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r*1.13, 3.3, 4.0); ctx.stroke();
  ctx.rotate(-spin*0.5 + spin);
  ctx.globalAlpha = 1;
  ctx.drawImage(sp, -r*1.25, -r*1.25, r*2.5, r*2.5);
  ctx.restore();
}

function drawChaser(c, t){
  ctx.save();
  // red aura (cached glow sprite)
  drawGlow(c.x, c.y, 92, 'red', 0.5);
  // trailing flames
  for(let i=0;i<4;i++){
    const tx = c.x - 34 - i*20 - (Math.sin(t*22+i)*6);
    ctx.fillStyle = i%2 ? 'rgba(255,150,60,.8)' : 'rgba(255,80,50,.7)';
    ctx.beginPath(); ctx.ellipse(tx, c.y + Math.sin(t*18+i)*8, 16 - i*2.4, 9 - i*1.4, 0, 0, TAU); ctx.fill();
  }
  drawSaw(c.x, c.y, 40, c.spin, '#ffd6c2', '#8a241c');
  // angry eyes
  for(const s of [-1,1]){
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(c.x + s*12, c.y - 2, 8, 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1a0d14'; ctx.beginPath(); ctx.arc(c.x + s*12 + 3, c.y - 1, 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c.x + s*20, c.y - 15); ctx.lineTo(c.x + s*5, c.y - 9); ctx.stroke();
  }
  ctx.restore();
}

/* ══════════════════════════════════════════════════════════════════
   CHARACTER — 노란 후드 킹받는 고양이 (chosen design, char-opt-2)
   Local coords: origin = centre of the 30×40 hitbox, feet ≈ y +20.5, faces +x.
   No gradients / shadowBlur — solid fills + outlines only (fast on iOS).
   ══════════════════════════════════════════════════════════════════ */
const CAT_C = {
  line:'#17120f', hood:'#FFC21A', hoodHi:'#FFE066', hoodShade:'#E09A00', hoodDeep:'#B47400',
  fur:'#2f2e34', furHi:'#4a4952', furDark:'#1c1b20', innerEar:'#9a736d',
  eye:'#FFD21F', eyeHi:'#FFE97A', pupil:'#1a1410', white:'#f6f2e4', nose:'#8d6b66', mouth:'#3a1620'
};

function drawCatLeg(c, x, yTop, rot){
  c.save(); c.translate(x, yTop); c.rotate(rot);
  c.fillStyle = CAT_C.fur; c.strokeStyle = CAT_C.line; c.lineWidth = 2.0; c.lineJoin = 'round';
  rr(c, -3.2, -2.4, 6.4, 6.2, 2.6); c.fill(); c.stroke();
  c.beginPath(); c.ellipse(0.6, 4.0, 4.5, 2.9, 0, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(18,14,16,.8)'; c.lineWidth = 1.1; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-1.0, 5.2); c.lineTo(-1.0, 6.6); c.moveTo(1.7, 5.2); c.lineTo(1.7, 6.6); c.stroke();
  c.restore();
}

function drawCatSleeve(c, sx, sy, rot, back){
  c.save(); c.translate(sx, sy); c.rotate(rot);
  c.beginPath();
  c.moveTo(-4.2, -1.5);
  c.bezierCurveTo(-5.8, 2.0, -5.4, 6.6, -4.0, 8.4);
  c.lineTo(4.0, 8.4);
  c.bezierCurveTo(5.4, 6.6, 5.8, 2.0, 4.2, -1.5);
  c.closePath();
  c.fillStyle = back ? CAT_C.hoodShade : CAT_C.hood; c.fill();
  c.strokeStyle = CAT_C.line; c.lineWidth = 2.1; c.lineJoin = 'round'; c.stroke();
  if(!back){
    c.strokeStyle = CAT_C.hoodHi; c.lineWidth = 1.4; c.globalAlpha = 0.8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-2.2, 0.4); c.quadraticCurveTo(-3.2, 3.2, -2.2, 5.6); c.stroke(); c.globalAlpha = 1;
  }
  rr(c, -4.1, 6.5, 8.2, 2.5, 1.2); c.fillStyle = CAT_C.hoodDeep; c.fill();
  c.strokeStyle = CAT_C.line; c.lineWidth = 1.6; rr(c, -4.1, 6.5, 8.2, 2.5, 1.2); c.stroke();
  c.beginPath(); c.ellipse(0.4, 10.2, 3.7, 2.8, 0, 0, TAU);
  c.fillStyle = CAT_C.fur; c.fill(); c.strokeStyle = CAT_C.line; c.lineWidth = 1.8; c.stroke();
  c.strokeStyle = 'rgba(18,14,16,.8)'; c.lineWidth = 0.9; c.beginPath();
  c.moveTo(-1.0, 11.2); c.lineTo(-1.0, 12.4); c.moveTo(1.4, 11.2); c.lineTo(1.4, 12.4); c.stroke();
  c.restore();
}

function drawCatString(c, x, y0, len, curve){
  c.lineCap = 'round';
  c.strokeStyle = CAT_C.line; c.lineWidth = 3.0;
  c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + curve*2, y0 + len*0.5, x + curve, y0 + len); c.stroke();
  c.strokeStyle = CAT_C.white; c.lineWidth = 1.7;
  c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + curve*2, y0 + len*0.5, x + curve, y0 + len); c.stroke();
  c.fillStyle = CAT_C.white; c.strokeStyle = CAT_C.line; c.lineWidth = 1.1;
  rr(c, x + curve - 1.3, y0 + len - 0.8, 2.6, 2.8, 1.1); c.fill(); c.stroke();
}

function drawCatEye(c, ex, ey, wide, blink, side, look, grin){
  if(blink > 0.72 && !wide){
    c.strokeStyle = CAT_C.line; c.lineWidth = 2.0; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ex-4.0, ey+0.4); c.quadraticCurveTo(ex, ey+1.8, ex+4.0, ey+0.4); c.stroke();
    return;
  }
  if(wide){
    const ew = 4.2, eh = 4.4;
    c.beginPath(); c.ellipse(ex, ey, ew, eh, 0, 0, TAU);
    c.fillStyle = CAT_C.eye; c.fill();
    c.beginPath(); c.ellipse(ex, ey+eh*0.28, ew*0.72, eh*0.5, 0, 0, TAU);
    c.fillStyle = CAT_C.eyeHi; c.fill();
    c.beginPath(); c.ellipse(ex + look*0.6, ey, 1.1, 2.6, 0, 0, TAU);
    c.fillStyle = CAT_C.pupil; c.fill();
    c.beginPath(); c.arc(ex - 1.3, ey - 1.5, 0.85, 0, TAU); c.fillStyle = '#ffffff'; c.fill();
    c.strokeStyle = CAT_C.line; c.lineWidth = 1.7;
    c.beginPath(); c.ellipse(ex, ey, ew, eh, 0, 0, TAU); c.stroke();
    c.strokeStyle = CAT_C.furDark; c.lineWidth = 1.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(ex - side*3.2, ey - eh - 2.4); c.quadraticCurveTo(ex, ey - eh - 3.4, ex + side*3.2, ey - eh - 2.2); c.stroke();
    return;
  }
  // smug half-lidded cat eye
  const ew = 4.0, eh = 3.7;
  c.beginPath(); c.ellipse(ex, ey, ew, eh, 0, 0, TAU);
  c.fillStyle = CAT_C.eye; c.fill();
  c.beginPath(); c.ellipse(ex, ey+eh*0.34, ew*0.74, eh*0.5, 0, 0, TAU);
  c.fillStyle = CAT_C.eyeHi; c.fill();
  c.beginPath(); c.ellipse(ex + look*0.5, ey + 0.4, 1.25, eh*0.72, 0, 0, TAU);
  c.fillStyle = CAT_C.pupil; c.fill();
  c.beginPath(); c.arc(ex - 1.4, ey - 0.6, 0.75, 0, TAU); c.fillStyle = '#ffffff'; c.fill();
  c.save();
  c.beginPath(); c.ellipse(ex, ey, ew, eh, 0, 0, TAU); c.clip();
  const lidOuterY = ey - eh*0.35 + (grin ? 0.3 : 0);
  const lidInnerY = ey + eh*0.18 + (grin ? 0.3 : 0);
  c.fillStyle = CAT_C.fur;
  c.beginPath();
  if(side < 0){
    c.moveTo(ex - ew - 1, ey - eh - 1); c.lineTo(ex + ew + 1, ey - eh - 1);
    c.lineTo(ex + ew + 1, lidInnerY); c.lineTo(ex - ew - 1, lidOuterY);
  } else {
    c.moveTo(ex - ew - 1, ey - eh - 1); c.lineTo(ex + ew + 1, ey - eh - 1);
    c.lineTo(ex + ew + 1, lidOuterY); c.lineTo(ex - ew - 1, lidInnerY);
  }
  c.closePath(); c.fill();
  c.strokeStyle = CAT_C.line; c.lineWidth = 1.9; c.lineCap = 'round';
  c.beginPath();
  if(side < 0){ c.moveTo(ex - ew, lidOuterY + 0.5); c.lineTo(ex + ew, lidInnerY - 0.2); }
  else { c.moveTo(ex - ew, lidInnerY - 0.2); c.lineTo(ex + ew, lidOuterY + 0.5); }
  c.stroke();
  c.restore();
  c.strokeStyle = CAT_C.line; c.lineWidth = 1.6;
  c.beginPath(); c.ellipse(ex, ey, ew, eh, 0, 0, TAU); c.stroke();
  c.strokeStyle = CAT_C.furDark; c.lineWidth = 1.4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(ex - side*3.6, ey - eh - 1.6); c.lineTo(ex + side*2.8, ey - eh - 0.6); c.stroke();
}

function drawCat(c, o){
  const t = o.t || 0;
  const blink = clamp(o.blink || 0, 0, 1);
  const look = o.look || 0;
  const mood = o.mood || 'smile';
  const grounded = o.grounded !== false;
  const vy = o.vy || 0; // local vertical velocity (+ = falling)
  const vx = o.vx || 0;
  const dead = !!o.dead;
  const air = !grounded;
  const jumping = air && !dead && vy < -40;
  const falling = air && !dead && !jumping;
  const wide = mood === 'wow' || mood === 'o' || dead;
  const grin = mood === 'grin' && !wide;

  const runAmt = grounded ? clamp(Math.abs(vx) / 330, 0, 1) : 0;
  const ph = (o.runT || 0) * 13.5;
  const stride = Math.sin(ph) * runAmt;
  const bounce = Math.abs(Math.cos(ph)) * runAmt;
  const lean = runAmt * 0.13 + (jumping ? -0.05 : 0) + (falling ? 0.08 : 0);
  const bodyBob = grounded ? -bounce*1.1 : 0;

  c.save();
  c.translate(0, 20); c.rotate(lean + (dead ? 0.22 : 0)); c.translate(0, -20);
  c.lineCap = 'round'; c.lineJoin = 'round';

  // ---- tail (behind everything) ----
  const tailSway = grounded ? Math.sin(t*3.2 + ph*0.5) * (4 + runAmt*2) : Math.sin(t*6)*3;
  const tailX = -24 - runAmt*5;
  const tailY = (grounded ? 2 : (jumping ? 8 : -3)) + tailSway*0.4 + bodyBob;
  c.strokeStyle = CAT_C.line; c.lineWidth = 8.2;
  c.beginPath(); c.moveTo(-11, 9 + bodyBob);
  c.quadraticCurveTo(tailX - 2, 11 + tailSway*0.6, tailX - 3, tailY - 6 - runAmt*4); c.stroke();
  c.strokeStyle = CAT_C.fur; c.lineWidth = 4.6;
  c.beginPath(); c.moveTo(-11, 9 + bodyBob);
  c.quadraticCurveTo(tailX - 2, 11 + tailSway*0.6, tailX - 3, tailY - 6 - runAmt*4); c.stroke();
  c.strokeStyle = CAT_C.furHi; c.lineWidth = 1.3;
  c.beginPath(); c.moveTo(-13, 8.4 + bodyBob);
  c.quadraticCurveTo(tailX - 4, 10 + tailSway*0.5, tailX - 4.6, tailY - 5 - runAmt*4); c.stroke();

  // ---- legs ----
  let legA = 0, legB = 0, liftA = 0, liftB = 0;
  if(grounded){ legA = stride*5.2; legB = -stride*5.2; liftA = Math.max(0, stride)*2.4; liftB = Math.max(0, -stride)*2.4; }
  else if(jumping){ legA = -2.4; legB = 2.0; liftA = 2.6; liftB = 2.2; }
  else { legA = -3.6; legB = 3.8; liftA = 0.4; liftB = 0.6; }
  drawCatLeg(c, -5.4 + legA, 13.1 - liftA + bodyBob*0.3, -0.08 + legA*0.02);
  drawCatLeg(c, 5.2 + legB, 13.1 - liftB + bodyBob*0.3, 0.08 + legB*0.02);

  // ---- arm rotations ----
  let armA = 0.15, armB = -0.15; // back arm, front arm
  if(grounded){ armA = 0.15 + stride*0.55; armB = -0.15 - stride*0.55; }
  else if(jumping){ armA = 0.45; armB = -1.15; }
  else if(falling){ armA = 1.0; armB = -1.0; }
  else if(dead){ armA = 1.1; armB = -1.1; }

  // back sleeve behind torso
  drawCatSleeve(c, -10.0, 0.6 + bodyBob, armA, true);

  // ---- hoodie torso ----
  c.save(); c.translate(0, bodyBob);
  c.beginPath();
  c.moveTo(-10.5, -2.5);
  c.bezierCurveTo(-14.5, 1, -16.5, 8, -16, 14);
  c.quadraticCurveTo(-16, 17.5, -12, 17.5);
  c.lineTo(12, 17.5);
  c.quadraticCurveTo(16, 17.5, 16, 14);
  c.bezierCurveTo(16.5, 8, 14.5, 1, 10.5, -2.5);
  c.closePath();
  c.fillStyle = CAT_C.hood; c.fill();
  c.strokeStyle = CAT_C.line; c.lineWidth = 2.2; c.stroke();
  // back-side shade
  c.save(); c.beginPath();
  c.moveTo(-10.5, -2.5); c.bezierCurveTo(-14.5, 1, -16.5, 8, -16, 14);
  c.quadraticCurveTo(-16, 17.5, -12, 17.5); c.lineTo(-7, 17.5);
  c.bezierCurveTo(-10, 10, -9, 3, -6, -1); c.closePath();
  c.fillStyle = CAT_C.hoodShade; c.globalAlpha = 0.75; c.fill(); c.restore();
  // hem rib band
  rr(c, -15.6, 13.0, 31.2, 4.7, 2.2); c.fillStyle = CAT_C.hoodDeep; c.fill();
  c.strokeStyle = 'rgba(120,70,0,.75)'; c.lineWidth = 1.0;
  c.beginPath(); for(let x=-12.5; x<14; x+=3.4){ c.moveTo(x, 13.5); c.lineTo(x, 17.1); } c.stroke();
  // kangaroo pocket
  c.beginPath();
  c.moveTo(-7, 7.2); c.lineTo(11.5, 7.2); c.lineTo(13.8, 12.8); c.quadraticCurveTo(14.2, 13.6, 13.2, 13.6);
  c.lineTo(-8.6, 13.6); c.quadraticCurveTo(-9.4, 13.6, -9.1, 12.8); c.closePath();
  c.fillStyle = CAT_C.hoodShade; c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1;
  c.strokeStyle = CAT_C.line; c.lineWidth = 1.5; c.stroke();
  c.strokeStyle = CAT_C.hoodHi; c.lineWidth = 1.2; c.globalAlpha = 0.7;
  c.beginPath(); c.moveTo(-6, 8.1); c.lineTo(11, 8.1); c.stroke(); c.globalAlpha = 1;
  // chest highlight
  c.fillStyle = CAT_C.hoodHi; c.globalAlpha = 0.55;
  c.beginPath(); c.ellipse(4, 1.6, 5.5, 2.6, -0.2, 0, TAU); c.fill(); c.globalAlpha = 1;
  c.restore();

  // front sleeve in front of torso
  drawCatSleeve(c, 10.0, 0.4 + bodyBob, armB, false);
  // drawstrings over chest
  drawCatString(c, -1.4, 0.4 + bodyBob, 6.8, 0.35);
  drawCatString(c, 4.6, 0.1 + bodyBob, 7.6, -0.25);

  // ---- head / hood (pivots with torso, slight bob) ----
  c.save();
  c.translate(0, bodyBob*0.5 + (air ? (jumping ? -0.6 : 0.3) : 0));
  const earTilt = jumping ? -0.10 : (falling ? 0.10 : 0);

  // ears poke out above the hood
  c.save(); c.translate(-8.8, -17.4); c.rotate(-0.24 + earTilt); c.scale(1.24, 1.24);
  c.beginPath(); c.moveTo(-4.0, 5.2); c.lineTo(-1.4, -8.6); c.lineTo(5.6, -1.5); c.closePath();
  c.fillStyle = CAT_C.fur; c.fill(); c.strokeStyle = CAT_C.line; c.lineWidth = 1.9; c.stroke();
  c.beginPath(); c.moveTo(-0.8, 2.6); c.lineTo(-0.4, -4.4); c.lineTo(3.0, -0.8); c.closePath();
  c.fillStyle = CAT_C.innerEar; c.fill();
  c.restore();
  c.save(); c.translate(8.3, -18.6); c.rotate(0.30 + earTilt); c.scale(1.24, 1.24);
  c.beginPath(); c.moveTo(-4.2, 4.0); c.lineTo(2.8, -7.8); c.lineTo(5.8, 4.6); c.closePath();
  c.fillStyle = CAT_C.fur; c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-0.9, 2.2); c.lineTo(2.2, -3.8); c.lineTo(3.6, 2.4); c.closePath();
  c.fillStyle = CAT_C.innerEar; c.fill();
  c.restore();

  // hood outer
  c.beginPath();
  c.moveTo(-13.2, -6.5);
  c.bezierCurveTo(-15.8, -17.5, -8.0, -24.4, 1.4, -24.2);
  c.bezierCurveTo(11.0, -24.0, 16.6, -16.8, 15.4, -6.2);
  c.bezierCurveTo(15.0, -1.8, 11.2, 1.6, 6.2, 1.4);
  c.bezierCurveTo(1.6, 2.6, -4.6, 2.4, -8.6, 0.8);
  c.bezierCurveTo(-12.0, -0.8, -13.6, -3.4, -13.2, -6.5);
  c.closePath();
  c.fillStyle = CAT_C.hood; c.fill();
  c.strokeStyle = CAT_C.line; c.lineWidth = 2.2; c.stroke();
  // hood back-side shade
  c.save(); c.beginPath();
  c.moveTo(-13.2, -6.5); c.bezierCurveTo(-15.8, -17.5, -8.0, -24.4, 1.4, -24.2);
  c.bezierCurveTo(-4, -20, -8, -14, -7.5, -8.5); c.bezierCurveTo(-7.2, -4, -5, 0.2, -1, 1.6);
  c.bezierCurveTo(-4.6, 2.4, -8.4, 1.4, -8.6, 0.8);
  c.bezierCurveTo(-12.0, -0.8, -13.6, -3.4, -13.2, -6.5);
  c.closePath(); c.fillStyle = CAT_C.hoodShade; c.globalAlpha = 0.8; c.fill(); c.restore();
  // hood top highlight
  c.strokeStyle = CAT_C.hoodHi; c.lineWidth = 2.0; c.globalAlpha = 0.85;
  c.beginPath(); c.moveTo(-4.5, -22.2); c.quadraticCurveTo(1.5, -23.6, 6.5, -21.6); c.stroke(); c.globalAlpha = 1;

  // hood opening (dark inside)
  c.beginPath(); c.ellipse(2.0, -9.6, 11.8, 11.2, -0.06, 0, TAU);
  c.fillStyle = '#2a1a08'; c.fill();
  c.strokeStyle = '#1a1108'; c.lineWidth = 1.6; c.stroke();

  // face (charcoal cat)
  const fx = 2.2, fy = -9.4;
  c.beginPath(); c.ellipse(fx, fy, 10.6, 10.0, 0, 0, TAU);
  c.fillStyle = CAT_C.fur; c.fill();
  c.strokeStyle = CAT_C.line; c.lineWidth = 1.8; c.stroke();
  c.fillStyle = CAT_C.furHi; c.globalAlpha = 0.32;
  c.beginPath(); c.ellipse(fx+2.4, fy+3.4, 5.6, 4.0, 0, 0, TAU); c.fill(); c.globalAlpha = 1;
  // cheek fluff tufts
  c.fillStyle = CAT_C.fur; c.strokeStyle = CAT_C.line; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(fx-10.2, fy+1.5); c.lineTo(fx-12.8, fy+3.2); c.lineTo(fx-9.6, fy+4.2); c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(fx+10.2, fy+1.6); c.lineTo(fx+13.0, fy+3.4); c.lineTo(fx+9.8, fy+4.4); c.closePath(); c.fill(); c.stroke();

  // eyes
  drawCatEye(c, fx-4.4, fy-0.4, wide, blink, -1, look, grin);
  drawCatEye(c, fx+4.6, fy-0.6, wide, blink, 1, look, grin);

  // nose
  c.beginPath(); c.moveTo(fx+0.4, fy+2.0); c.lineTo(fx-1.2, fy+3.1); c.lineTo(fx+2.0, fy+3.1); c.closePath();
  c.fillStyle = CAT_C.nose; c.fill(); c.strokeStyle = CAT_C.line; c.lineWidth = 1.0; c.stroke();

  // mouth
  if(wide){
    c.beginPath(); c.ellipse(fx+0.5, fy+5.3, 1.9, 2.3, 0, 0, TAU);
    c.fillStyle = '#3a1620'; c.fill(); c.strokeStyle = CAT_C.line; c.lineWidth = 1.4; c.stroke();
  } else {
    const mw = grin ? 1.22 : 1;
    c.strokeStyle = CAT_C.line; c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(fx - 3.6*mw, fy+4.0);
    c.quadraticCurveTo(fx - 1.8*mw, fy+5.8, fx + 0.4, fy+3.9);
    c.quadraticCurveTo(fx + 2.4*mw, fy+5.9, fx + 4.8*mw, fy+3.6);
    c.stroke();
    c.beginPath(); c.moveTo(fx + 4.8*mw, fy+3.6); c.lineTo(fx + 5.5*mw, fy+2.9); c.stroke();
    // tiny white fang
    c.beginPath(); c.moveTo(fx + 1.9, fy+4.6); c.lineTo(fx + 2.9, fy+4.6); c.lineTo(fx + 2.3, fy+6.4); c.closePath();
    c.fillStyle = '#fff8ea'; c.fill(); c.strokeStyle = CAT_C.line; c.lineWidth = 0.9; c.stroke();
    if(grin){
      c.beginPath(); c.moveTo(fx - 1.4, fy+4.6); c.quadraticCurveTo(fx+0.4, fy+7.4, fx+2.4, fy+4.8); c.closePath();
      c.fillStyle = CAT_C.mouth; c.fill();
    }
  }
  // whiskers
  c.strokeStyle = 'rgba(18,14,16,.85)'; c.lineWidth = 1.0;
  c.beginPath();
  c.moveTo(fx-7.6, fy+2.4); c.lineTo(fx-13.2, fy+1.4);
  c.moveTo(fx-7.4, fy+3.8); c.lineTo(fx-12.6, fy+4.8);
  c.moveTo(fx+9.6, fy+2.2); c.lineTo(fx+15.4, fy+1.2);
  c.moveTo(fx+9.4, fy+3.6); c.lineTo(fx+14.8, fy+4.6);
  c.stroke();
  // hood rim highlight
  c.strokeStyle = CAT_C.hoodHi; c.lineWidth = 1.8; c.globalAlpha = 0.8;
  c.beginPath(); c.ellipse(2.0, -9.6, 12.6, 12.0, -0.06, -2.5, -0.6); c.stroke(); c.globalAlpha = 1;

  c.restore(); // head
  c.restore(); // whole character
}

function drawPlayer(t){
  const p = player;
  const g = p.gravitySign;
  const sx = 1 + p.squash*0.62, sy = 1 - p.squash;
  // 고정 스텝 보간: 이전→현재 위치 사이를 renderAlpha로 이어 그려 60/120Hz 모두 매끄럽게
  const rx = p.prevX == null ? p.x : lerp(p.prevX, p.x, renderAlpha);
  const ry = p.prevY == null ? p.y : lerp(p.prevY, p.y, renderAlpha);
  // 접지 그림자 — 발밑에 딱 붙어 붕 뜨지 않고 착지감을 준다 (공중에선 작고 옅게)
  if(!p.dead && g > 0){
    ctx.save();
    ctx.globalAlpha = p.grounded ? 0.32 : 0.13;
    ctx.fillStyle = '#0a0612';
    ctx.beginPath(); ctx.ellipse(rx + p.w/2, ry + p.h + 1.6, p.grounded ? 13.5 : 9, p.grounded ? 3.1 : 2.3, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  ctx.save();
  if(p.invuln > 0){
    ctx.globalAlpha = 0.65 + 0.35*Math.abs(Math.sin(t*36));
    drawGlow(rx + p.w/2, ry + p.h/2, 42, 'cyan', 0.55);
  }
  // 캐릭터 로컬 원점 = 히트박스 중심 (그림자 포함 발바닥 y≈+20.5).
  // drawPlayer 로컬 y=0은 발밑(feetY)이므로, 중심만큼(PHt/2)만 올려야 발끝이 지면 윗선에 빈틈없이 닿는다.
  const feetY = ry + (g > 0 ? p.h : 0);
  ctx.translate(rx + p.w/2, feetY);
  if(g < 0) ctx.rotate(Math.PI);
  ctx.scale(p.facing * (g < 0 ? -1 : 1) * sx, sy);
  ctx.translate(0, -PHt/2);
  drawCat(ctx, {
    t: t, runT: p.runT, blink: p.blink, look: 0.7, mood: p.mood,
    grounded: p.grounded, vy: p.vy * g, vx: p.vx, dead: p.dead
  });
  ctx.restore();
  // gravity direction indicator when inverted
  if(g < 0 && !p.dead){
    ctx.save(); ctx.globalAlpha = 0.55; ctx.strokeStyle = '#c77dff'; ctx.lineWidth = 2.4;
    const ax = rx + p.w/2, ay = ry + p.h + 12;
    ctx.beginPath(); ctx.moveTo(ax, ay + 12); ctx.lineTo(ax, ay); ctx.moveTo(ax-5, ay+6); ctx.lineTo(ax, ay); ctx.lineTo(ax+5, ay+6); ctx.stroke();
    ctx.restore();
  }
}

function drawParts(){
  const ps = stData.parts;
  for(const q of ps){
    const a = clamp(q.life/q.max, 0, 1);
    if(q.kind === 'ring'){
      const k = 1 - a*a;                 // ease-out 확장
      const rad = q.size*(0.35 + k*1.85);
      ctx.globalAlpha = a*0.86; ctx.strokeStyle = q.col; ctx.lineWidth = 5*(a*0.65 + 0.35);
      ctx.beginPath(); ctx.arc(q.x, q.y, rad, 0, TAU); ctx.stroke();
      ctx.globalAlpha = a*0.72; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2*(a*0.6 + 0.4);
      ctx.beginPath(); ctx.arc(q.x, q.y, rad*0.8, 0, TAU); ctx.stroke();
    } else if(q.kind === 'sq'){
      ctx.globalAlpha = Math.min(1, a*1.6); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot || 0);
      ctx.fillStyle = q.col; ctx.fillRect(-q.size/2, -q.size/2, q.size, q.size); ctx.restore();
    } else if(q.kind === 'line'){
      ctx.globalAlpha = Math.min(1, a*1.7); ctx.strokeStyle = q.col; ctx.lineWidth = q.size; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx*0.018, q.y - q.vy*0.018); ctx.stroke();
    } else {
      ctx.globalAlpha = Math.min(1, a*1.5); ctx.fillStyle = q.col;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size*(0.5 + a*0.5), 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawTips(){
  const ts = stData.tips;
  for(const tp of ts){
    const k = tp.t/tp.dur;
    const y = tp.y - k*40;
    ctx.globalAlpha = k < 0.7 ? 1 : Math.max(0, (1-k)/0.3);
    ctx.font = '700 '+tp.size+'px '+F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,8,24,.9)'; ctx.strokeText(tp.text, tp.x, y);
    ctx.fillStyle = tp.col; ctx.fillText(tp.text, tp.x, y);
  }
  ctx.globalAlpha = 1;
}

function drawSign(sg){
  // wooden post with shading + grass tuft base
  ctx.strokeStyle = '#2b1a10'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sg.x, sg.y); ctx.lineTo(sg.x, sg.y - 40); ctx.stroke();
  const pg = ctx.createLinearGradient(sg.x - 3, 0, sg.x + 3, 0);
  pg.addColorStop(0, '#c08a55'); pg.addColorStop(0.5, '#8a5a34'); pg.addColorStop(1, '#4e3019');
  ctx.strokeStyle = pg; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(sg.x, sg.y - 2); ctx.lineTo(sg.x, sg.y - 39); ctx.stroke();
  ctx.fillStyle = '#3f6e2e'; ctx.beginPath(); ctx.ellipse(sg.x, sg.y - 0.5, 9, 2.6, 0, 0, TAU); ctx.fill();
  // board + text are static: baked once per sign at the world render scale (DPR·scale)
  const k = DPR * scale;
  if(!sg._sp || sg._spK !== k || sg._spE !== fontEpoch){
    sg.mw = null;
    if(sg.mw == null){ ctx.font = '700 15px '+F_UI; sg.mw = ctx.measureText(sg.text).width + 24; }
    const tw = sg.w || sg.mw;
    const wCss = tw + 16, hCss = 48, ox = tw/2 + 8, oy = 26;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(wCss*k)); c.height = Math.max(1, Math.ceil(hCss*k));
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0); g.translate(ox, oy);
    // shadow
    g.fillStyle = 'rgba(0,0,0,.36)'; rr(g, -tw/2 + 3, -11, tw, 30, 6); g.fill();
    // plank: wood gradient
    const wg = g.createLinearGradient(0, -14, 0, 15);
    wg.addColorStop(0, '#fbeccb'); wg.addColorStop(0.45, '#e8c894'); wg.addColorStop(1, '#b98a55');
    rr(g, -tw/2, -14, tw, 29, 6); g.fillStyle = wg; g.fill();
    // wood grain
    g.strokeStyle = 'rgba(120,74,34,.35)'; g.lineWidth = 1;
    g.beginPath();
    for(let gy = -9; gy < 12; gy += 6){ g.moveTo(-tw/2 + 6, gy + (hash(gy+sg.x)*2-1)); g.quadraticCurveTo(0, gy + (hash(gy*1.7+sg.x)*3-1.5), tw/2 - 6, gy); }
    g.stroke();
    // top highlight & bottom shade
    g.fillStyle = 'rgba(255,255,255,.45)'; rr(g, -tw/2 + 4, -12.4, tw - 8, 2, 1); g.fill();
    g.fillStyle = 'rgba(70,40,14,.35)'; rr(g, -tw/2 + 4, 10.6, tw - 8, 2, 1); g.fill();
    // nails
    for(const nx of [-tw/2 + 7, tw/2 - 7]){ g.fillStyle = '#3a2416'; g.beginPath(); g.arc(nx, 0, 1.9, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(nx - 0.5, -0.6, 0.7, 0, TAU); g.fill(); }
    // outline
    g.strokeStyle = '#2e1c0e'; g.lineWidth = 3; rr(g, -tw/2, -14, tw, 29, 6); g.stroke();
    // text
    g.font = '700 15px '+F_UI; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,244,214,.6)'; g.fillText(sg.text, 0, 2, tw - 14);
    g.fillStyle = '#3a2416'; g.fillText(sg.text, 0, 1, tw - 14);
    c._wc = wCss; c._hc = hCss; sg._ox = ox; sg._oy = oy;
    sg._sp = c; sg._spK = k; sg._spE = fontEpoch;
  }
  const sp = sg._sp;
  ctx.save(); ctx.translate(sg.x, sg.y - 54); ctx.rotate(sg.rot || 0);
  ctx.drawImage(sp, -sg._ox, -sg._oy, sp._wc, sp._hc);
  ctx.restore();
}

/* ══════════════════════════════════════════════════════════════════
   RENDERING · screen UI, overlays, menus
   ══════════════════════════════════════════════════════════════════ */
let uiBtns = [];

function drawSkull(c, x, y, r){
  c.save(); c.translate(x, y);
  c.strokeStyle = '#2b1220'; c.fillStyle = '#f4f1ff'; c.lineWidth = Math.max(2, r*0.2);
  c.beginPath(); c.arc(0, -r*0.1, r, 0, TAU); c.fill(); c.stroke();
  c.beginPath(); rr(c, -r*0.62, r*0.3, r*1.24, r*0.66, r*0.2); c.fill(); c.stroke();
  c.fillStyle = '#f4f1ff'; c.fillRect(-r*0.8, r*0.16, r*1.6, r*0.34);
  c.fillStyle = '#2b1220';
  c.beginPath(); c.arc(-r*0.4, -r*0.08, r*0.27, 0, TAU); c.fill();
  c.beginPath(); c.arc(r*0.4, -r*0.08, r*0.27, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(0, r*0.2); c.lineTo(-r*0.14, r*0.44); c.lineTo(r*0.14, r*0.44); c.closePath(); c.fill();
  c.fillStyle = '#2b1220';
  for(const dx of [-0.32, 0, 0.32]) c.fillRect(dx*r - r*0.06, r*0.72, r*0.12, r*0.24);
  c.restore();
}

function drawRoundBtn(b, icon, pressed, id){
  // 터치 타겟은 넉넉하게(+12px), 보이는 원은 아주 작고 은은하게
  uiBtns.push({ id: id || 'snd', x: b.x - b.r - 12, y: b.y - b.r - 12, w: b.r*2 + 24, h: b.r*2 + 24 });
  const key = 'rb|' + icon + '|' + (pressed ? 1 : 0) + '|' + b.r.toFixed(1);
  let sp = spriteCache[key];
  if(!sp){
    const r = b.r;
    sp = spriteCache[key] = makeSprite(r*2 + 4, r*2 + 4, g => {
      g.translate(r + 2, r + 2); if(pressed) g.scale(0.92, 0.92);
      g.beginPath(); g.arc(0, 1.2, r, 0, TAU); g.fillStyle = 'rgba(0,0,0,.22)'; g.fill();
      g.beginPath(); g.arc(0, 0, r, 0, TAU);
      g.fillStyle = pressed ? 'rgba(255,255,255,.24)' : 'rgba(14,10,30,.42)'; g.fill();
      g.lineWidth = 1.3; g.strokeStyle = pressed ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.26)'; g.stroke();
      const al = pressed ? 0.95 : 0.68;
      g.fillStyle = icon === 'muted' ? 'rgba(255,150,150,'+al+')' : 'rgba(255,255,255,'+al+')';
      g.strokeStyle = g.fillStyle; g.lineWidth = r*0.13; g.lineCap = 'round'; g.lineJoin = 'round';
      const s = r*0.46;
      if(icon === 'sound' || icon === 'muted'){
        g.beginPath(); g.moveTo(-s*1.0, -s*0.4); g.lineTo(-s*0.5, -s*0.4); g.lineTo(0, -s*0.9); g.lineTo(0, s*0.9); g.lineTo(-s*0.5, s*0.4); g.lineTo(-s*1.0, s*0.4); g.closePath(); g.fill();
        if(icon === 'sound'){
          g.beginPath(); g.arc(s*0.1, 0, s*0.55, -0.9, 0.9); g.stroke();
          g.beginPath(); g.arc(s*0.1, 0, s*0.95, -0.85, 0.85); g.stroke();
        } else {
          g.strokeStyle = '#ff6b6b'; g.beginPath(); g.moveTo(s*0.4, -s*0.5); g.lineTo(s*1.1, s*0.5); g.moveTo(s*1.1, -s*0.5); g.lineTo(s*0.4, s*0.5); g.stroke();
        }
      } else if(icon === 'pause'){
        g.fillRect(-s*0.55, -s*0.75, s*0.38, s*1.5); g.fillRect(s*0.17, -s*0.75, s*0.38, s*1.5);
      } else if(icon === 'play'){
        g.beginPath(); g.moveTo(-s*0.4, -s*0.7); g.lineTo(s*0.7, 0); g.lineTo(-s*0.4, s*0.7); g.closePath(); g.fill();
      }
    });
  }
  blit(sp, b.x - b.r - 2, b.y - b.r - 2);
}

function drawSconf(){
  for(const c of sconf){
    ctx.save(); ctx.globalAlpha = Math.min(1, c.life/0.5);
    ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.col; ctx.fillRect(-c.w/2, -c.h/2, c.w, c.h);
    ctx.restore();
  }
}

function drawHUD(t){
  if(!stData) return;
  const def = STAGES[curStageIdx];
  const us = clamp(W/390, 0.86, 1.18) * (H < 480 ? 0.82 : 1);
  const x0 = 10 + safeL, y0 = 8 + safeT;
  const pw = 194*us, ph = 72*us;
  const baseKey = 'hud|' + curStageIdx + '|' + x0 + '|' + y0 + '|' + pw.toFixed(1) + '|' + ph.toFixed(1) + '|' + us.toFixed(3);
  let sp = spriteCache[baseKey];
  if(!sp){
    sp = spriteCache[baseKey] = { dV: -1, tV: -1 };
    // static panel: rounded bg, border, stage label, skull and "DEATH" caption baked once
    sp.panel = makeSprite(pw + 12, ph + 12, g => {
      const ox = 4, oy = 4;
      rr(g, ox, oy, pw, ph, 14*us); g.fillStyle = 'rgba(12,8,26,.8)'; g.fill();
      g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,90,90,.62)'; g.stroke();
      rr(g, ox+5, oy+4, pw-10, 3, 2); g.fillStyle = 'rgba(255,255,255,.12)'; g.fill();
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.font = '700 '+(10*us)+'px '+F_PIX; g.fillStyle = '#ffd166';
      g.fillText('STAGE '+def.n, ox + 12*us, oy + 16*us);
      g.font = '700 '+(13*us)+'px '+F_UI; g.fillStyle = '#ffffff';
      g.fillText(def.name, ox + 64*us, oy + 16*us, pw - 70*us);
      const rowY = oy + 47*us;
      drawSkull(g, ox + 23*us, rowY, 11.5*us);
      g.font = '700 '+(9*us)+'px '+F_PIX; g.fillStyle = '#ff9b9b'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText('DEATH', ox + 42*us, rowY - 15*us);
    });
  }
  blit(sp.panel, x0 - 4, y0 - 4);
  const rowY = y0 + 47*us;
  // death count: sprite per value (stroked Black Han Sans text is the costliest per-frame call on iOS)
  if(sp.dV !== deathsStage){ sp.dV = deathsStage; sp.deathN = null; sp.deathF = null; }
  if(!sp.deathN){
    const numStr = String(deathsStage);
    const fpx = 27*us;
    _mctx.font = '900 ' + fpx + 'px ' + F_NUM;
    const tw = Math.ceil(_mctx.measureText(numStr).width) + 8;
    const th = Math.ceil(fpx*1.2) + 2;
    const by = Math.round(fpx*0.95) + 1;
    const mk = (fill) => makeSprite(tw, th, g => {
      g.font = '900 ' + fpx + 'px ' + F_NUM; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.lineJoin = 'round'; g.lineWidth = 6*us; g.strokeStyle = 'rgba(20,6,18,.92)';
      g.strokeText(numStr, 4, by);
      g.fillStyle = fill; g.fillText(numStr, 4, by);
    });
    sp.deathN = mk('#ffe9e9'); sp.deathF = mk('#ffffff');
    sp.dx = x0 + 42*us - 4; sp.dy = rowY + 13*us - by;
  }
  const e = deathPop;
  const sc = 1 + 0.8*e*e;
  const cxD = x0 + 42*us, cyD = rowY + 13*us;
  const dn = e > 0.45 ? sp.deathF : sp.deathN;
  ctx.drawImage(dn, cxD + (sp.dx - cxD)*sc, cyD + (sp.dy - cyD)*sc, dn._wc*sc, dn._hc*sc);
  // TOTAL
  const tot = (progress.totalDeaths || 0) + deathsStage;
  if(sp.tV !== tot){
    sp.tV = tot;
    const txt = 'TOTAL ' + tot, fpx = 9.5*us;
    _mctx.font = '700 ' + fpx + 'px ' + F_PIX;
    const tw = Math.ceil(_mctx.measureText(txt).width) + 4;
    const th = Math.ceil(fpx*1.5);
    sp.total = makeSprite(tw, th, g => {
      g.font = '700 ' + fpx + 'px ' + F_PIX; g.fillStyle = '#cfd6ff'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(txt, 2, th/2 + 0.5);
    });
    sp.totW = tw;
  }
  blit(sp.total, x0 + pw - 10*us - sp.totW + 2, rowY + 6*us - sp.total._hc/2);
  if(deathPop > 0.45){
    const k = (1 - deathPop)/0.55;
    ctx.globalAlpha = deathPop;
    ctx.font = '900 ' + (21*us) + 'px ' + F_NUM; ctx.fillStyle = '#ff5d5d'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('+1', x0 + (70 + k*20)*us, rowY + (14 - k*28)*us);
    ctx.globalAlpha = 1;
  }

  // progress bar (flat rects instead of rounded paths)
  const bx0 = x0 + pw + 10, bx1 = hudBtn.pause.x - hudBtn.pause.r - 12;
  if(bx1 - bx0 > 56){
    const by = y0 + 14*us, bw = bx1 - bx0;
    ctx.fillStyle = 'rgba(10,8,22,.7)'; ctx.fillRect(bx0, by-3, bw, 6);
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.strokeRect(bx0, by-3, bw, 6);
    const pr = clamp((player.x + player.w/2) / def.width, 0, 1);
    const fw = Math.max(4, bw*pr);
    ctx.fillStyle = '#ffb703'; ctx.fillRect(bx0, by-3, fw, 6);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx0 + fw, by, 4.5, 0, TAU); ctx.fill();
  }
  drawRoundBtn(hudBtn.snd, muted ? 'muted' : 'sound', pressId === 'snd' && pressT > 0, 'snd');
  drawRoundBtn(hudBtn.pause, 'pause', pressId === 'pause' && pressT > 0, 'pause');

  // status chip
  let chip = null, chipCol = 'rgba(199,125,255,.85)';
  if(lag && lag.active) chip = '렉...?';
  else if(fc && fc.active && fc.phase === 'banner') chip = null;
  else if(player && player.revFlip && !player.dead){ chip = '← → 조작 반전!'; chipCol = 'rgba(255,120,120,.9)'; }
  else if(flipA > 0.5){ chip = '화면 뒤집힘 · 조작 반대'; chipCol = 'rgba(120,180,255,.9)'; }
  else if(toast){ chip = toast.text; }
  else if(player && !player.dead && lowGravityAt(player)){ chip = '저중력 구역 · 높이 붕 뜬다'; chipCol = 'rgba(120,200,255,.9)'; }
  if(chip){
    ctx.font = '700 ' + (15*us) + 'px ' + F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = Math.min(W - 20, ctx.measureText(chip).width + 30*us);
    const cx = W/2, cy = y0 + ph + 22*us;
    rr(ctx, cx - tw/2, cy - 14*us, tw, 28*us, 14*us); ctx.fillStyle = 'rgba(20,10,30,.84)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = chipCol; ctx.stroke();
    ctx.fillStyle = '#f6e6ff'; ctx.fillText(chip, cx, cy + 1, tw - 16*us);
  }
  drawJoystick();
}

/* ── 가상 조이스틱 (터치 모드 왼쪽 절반) ─────────────────────────────
   평소엔 화면에 아무것도 그리지 않는다(100% 투명).
   왼쪽 화면을 누르는 동안에만 그 터치 지점을 중심으로 바깥 링(R 46)과 썸 스틱(R 19)을
   아주 연한 투명(링 alpha .24 · 노브 .25~.28)으로 은은하게 표시하고,
   손가락을 좌우로 밀면 노브가 최대 30px까지 따라오며 ±8px 데드존을 넘으면 이동 입력. */
function drawJoystick(){
  if(!touchMode || !joy.active || S.paused) return;
  const R = JOY.RING, K = JOY.KNOB, PD = 4;
  const rkey = 'joyring|' + R;
  let rs = spriteCache[rkey];
  if(!rs){
    rs = spriteCache[rkey] = makeSprite(R*2 + PD*2, R*2 + PD*2, g => {
      g.translate(R + PD, R + PD);
      g.beginPath(); g.arc(0, 0, R - 2, 0, TAU);
      g.fillStyle = 'rgba(12,9,28,.6)'; g.fill();
      g.lineWidth = 1.8; g.strokeStyle = 'rgba(255,255,255,.92)'; g.stroke();
      g.beginPath(); g.arc(0, 0, R - 9, 0, TAU);
      g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.26)'; g.stroke();
    });
  }
  const kkey = 'joyknob|' + K;
  let ks = spriteCache[kkey];
  if(!ks){
    ks = spriteCache[kkey] = makeSprite(K*2 + PD*2, K*2 + PD*2, g => {
      g.translate(K + PD, K + PD);
      g.beginPath(); g.arc(0, 1.6, K - 0.5, 0, TAU); g.fillStyle = 'rgba(0,0,0,.42)'; g.fill();
      g.beginPath(); g.arc(0, 0, K - 1, 0, TAU);
      const gr = g.createRadialGradient(-K*0.3, -K*0.35, 1, 0, 0, K);
      gr.addColorStop(0, 'rgba(255,255,255,.98)'); gr.addColorStop(0.55, 'rgba(226,232,255,.84)'); gr.addColorStop(1, 'rgba(190,200,240,.66)');
      g.fillStyle = gr; g.fill();
      g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,.95)'; g.stroke();
    });
  }
  const dir = joyDir();
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.drawImage(rs, joy.bx - R - PD, joy.by - R - PD, R*2 + PD*2, R*2 + PD*2);
  ctx.globalAlpha = dir !== 0 ? 0.28 : 0.25;
  ctx.drawImage(ks, joy.bx + joy.dx - K - PD, joy.by + joy.dy - K - PD, K*2 + PD*2, K*2 + PD*2);
  ctx.restore();
}

function drawDeathBubble(t){
  if(!taunt || tauntT < 0 || S.state !== 'play') return;
  const k = tauntT;
  let sc;
  if(k < 0.18){ const p = k/0.18; sc = 0.5 + 0.62*Math.sin(p*Math.PI*0.5) + 0.08*Math.sin(p*Math.PI); }
  else { sc = 1 + Math.sin((k-0.18)*16)*0.035*Math.max(0, 1 - (k-0.18)*4); }
  const fade = k > 1.08 ? Math.max(0, 1 - (k-1.08)/0.22) : 1;
  const fs = clamp(W*0.056, 18, 30);
  ctx.save(); ctx.globalAlpha = fade;
  ctx.font = '700 '+fs+'px '+F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tw = Math.min(W - 30, ctx.measureText(taunt).width + 46);
  const cx = W/2, cy = H*(H < 480 ? 0.33 : 0.27) + Math.sin(k*9)*2;
  ctx.translate(cx, cy); ctx.rotate(Math.sin(k*6)*0.025); ctx.scale(sc, sc);
  ctx.fillStyle = 'rgba(10,6,20,.45)'; rr(ctx, -tw/2 + 4, -fs - 12, tw, fs*2 + 10, 18); ctx.fill();
  ctx.fillStyle = '#fffdf5'; ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 4;
  rr(ctx, -tw/2, -fs - 16, tw, fs*2 + 10, 18); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-16, fs - 8); ctx.lineTo(2, fs + 18); ctx.lineTo(16, fs - 8); ctx.closePath();
  ctx.fillStyle = '#fffdf5'; ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fffdf5'; ctx.fillRect(-13, fs - 13, 26, 9);
  ctx.fillStyle = '#e5383b'; ctx.fillText(taunt, 0, -1, tw - 26);
  ctx.restore();
}

function drawLagOverlay(t){
  ctx.save();
  ctx.fillStyle = 'rgba(6,6,14,.5)'; ctx.fillRect(0,0,W,H);
  const cx = W/2, cy = H/2, s = Math.min(W,H)*0.06;
  for(let i=0;i<10;i++){
    const a = t*5 + i*0.62; const al = 0.12 + 0.88*(i/10);
    ctx.fillStyle = 'rgba(255,255,255,'+al+')';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a)*s, cy + Math.sin(a)*s, s*0.17, 0, TAU); ctx.fill();
  }
  ctx.font = '700 '+clamp(W*0.046,16,24)+'px '+F_PIX; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('버퍼링...', cx, cy + s*2.4);
  ctx.font = '700 '+clamp(W*0.042,14,20)+'px '+F_UI; ctx.fillStyle = '#ffd166';
  ctx.fillText('렉 걸린 척하는 중', cx, cy + s*3.6);
  ctx.restore();
}

function drawFakeClearOverlay(t){
  if(!fc || !fc.active) return;
  if(fc.phase === 'scam'){
    const k = fc.t;
    ctx.save(); ctx.fillStyle = 'rgba(10,6,20,.35)'; ctx.fillRect(0,0,W,H);
    const fs = clamp(W*0.12, 40, 96);
    ctx.translate(W/2, H*0.30 + Math.sin(k*18)*4); ctx.rotate(Math.sin(k*14)*0.05);
    ctx.font = '900 '+fs+'px '+F_TITLE; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
    ctx.lineWidth = fs*0.18; ctx.strokeStyle='#2b1220'; ctx.strokeText('뻥!!', 0, 0, W-26);
    ctx.fillStyle = '#ff5d5d'; ctx.fillText('뻥!!', 0, 0, W-26);
    ctx.font = '700 '+clamp(W*0.045,16,26)+'px '+F_UI; ctx.fillStyle='#fff'; ctx.lineWidth=6; ctx.strokeStyle='rgba(20,8,24,.88)';
    const sub = '가짜 출구였습니다 ㅋㅋ 진짜를 찾아라';
    ctx.strokeText(sub, 0, fs*0.78, W-30); ctx.fillText(sub, 0, fs*0.78, W-30);
    ctx.restore();
    return;
  }
  const isReal = fc.phase === 'real';
  if(fc.phase !== 'banner' && fc.phase !== 'real') return;
  const k = fc.t;
  const fs = clamp(W*0.115, 36, 92);
  ctx.save();
  ctx.fillStyle = isReal ? 'rgba(10,24,16,.22)' : 'rgba(10,6,20,.28)'; ctx.fillRect(0,0,W,H);
  ctx.translate(W/2, H*0.3 + Math.sin(k*10)*4);
  ctx.rotate(Math.sin(k*7)*0.045);
  ctx.font = '900 '+fs+'px '+F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const txt = isReal ? 'REAL CLEAR!' : 'STAGE CLEAR!';
  ctx.lineWidth = fs*0.18; ctx.strokeStyle = '#2b1220'; ctx.lineJoin = 'round'; ctx.strokeText(txt, 0, 0, W - 26);
  const g = ctx.createLinearGradient(0, -fs/2, 0, fs/2);
  if(isReal){ g.addColorStop(0,'#e6fff0'); g.addColorStop(0.55,'#7dffb8'); g.addColorStop(1,'#22c55e'); }
  else { g.addColorStop(0,'#fff6a8'); g.addColorStop(0.55,'#ffb703'); g.addColorStop(1,'#ff5d3d'); }
  ctx.fillStyle = g; ctx.fillText(txt, 0, 0, W - 26);
  ctx.font = '700 '+clamp(W*0.043,15,25)+'px '+F_UI; ctx.fillStyle = '#fff';
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(20,8,24,.88)';
  const sub = isReal ? '진짜 클리어! 인성 회복 완료' : '축하합니다! 인성 시험 합격!';
  ctx.strokeText(sub, 0, fs*0.8); ctx.fillText(sub, 0, fs*0.8);
  ctx.restore();
  if(!isReal && k > 0.6){
    ctx.save(); ctx.globalAlpha = 0.45 + 0.55*Math.abs(Math.sin(k*26));
    ctx.font = '900 '+clamp(W*0.075,24,40)+'px '+F_TITLE; ctx.fillStyle = '#ff5d5d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = '#2b1220'; ctx.strokeText('...?', W/2, H*0.3 + fs*1.35); ctx.fillText('...?', W/2, H*0.3 + fs*1.35);
    ctx.restore();
  }
}

const BTN_PAL = {
  primary:   { c0:'#ffe97a', c1:'#ff9a1f', c2:'#df3a2c', lip:'#7a1c12', outline:'#2b1220', hi:'rgba(255,255,255,.55)' },
  secondary: { c0:'#b0a4ff', c1:'#6a55ea', c2:'#3a278f', lip:'#1f1450', outline:'#150d2e', hi:'rgba(255,255,255,.45)' },
  dark:      { c0:'#63528f', c1:'#3a2c64', c2:'#241a44', lip:'#110b22', outline:'#0b0616', hi:'rgba(255,255,255,.28)' },
  ghost:     { c0:'rgba(70,58,104,.9)', c1:'rgba(38,30,64,.9)', c2:'rgba(24,18,44,.9)', lip:'rgba(10,6,20,.92)', outline:'rgba(255,255,255,.28)', hi:'rgba(255,255,255,.2)' }
};
function btn(id, x, y, w, h, label, opt){
  opt = opt || {};
  uiBtns.push({ id, x, y, w, h });
  const pressed = (pressId === id && pressT > 0);
  const style = opt.style || 'primary';
  const fs = opt.fs || Math.min(h*0.44, w*0.09);
  const col = opt.col || '#ffffff';
  const icon = opt.icon || '';
  const key = 'btn|' + w.toFixed(1) + '|' + h.toFixed(1) + '|' + fs.toFixed(1) + '|' + style + '|' + (pressed ? 1 : 0) + '|' + label + '|' + col + '|' + icon;
  let sp = spriteCache[key];
  if(!sp){
    sp = spriteCache[key] = makeSprite(w + 14, h + 18, g => {
      const X = 5, Y = 3, R = Math.min(h*0.34, w*0.5);
      const pal = BTN_PAL[style] || BTN_PAL.dark;
      const dy = pressed ? 3 : 0;           // 눌리면 3px 쑥 들어간다
      // soft drop shadow
      g.fillStyle = 'rgba(0,0,0,.36)'; rr(g, X + 2, Y + h + 4, w - 4, 5, R); g.fill();
      // 3D lip (base thickness)
      rr(g, X, Y + 4, w, h, R); g.fillStyle = pal.lip; g.fill();
      g.lineWidth = 2.4; g.strokeStyle = pal.outline; rr(g, X, Y + 4, w, h, R); g.stroke();
      // face
      const fy = Y + dy;
      const gr = g.createLinearGradient(0, fy, 0, fy + h);
      gr.addColorStop(0, pal.c0); gr.addColorStop(0.5, pal.c1); gr.addColorStop(1, pal.c2);
      rr(g, X, fy, w, h, R); g.fillStyle = gr; g.fill();
      // top gloss band
      rr(g, X + w*0.03, fy + h*0.08, w*0.94, h*0.30, R*0.72);
      const gl = g.createLinearGradient(0, fy + h*0.08, 0, fy + h*0.08 + h*0.30);
      gl.addColorStop(0, pal.hi); gl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.fill();
      // inner rim light / pressed inner shadow
      rr(g, X + 2.4, fy + 2.4, w - 4.8, h - 4.8, Math.max(2, R - 2));
      g.lineWidth = 1.6; g.strokeStyle = pressed ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.26)'; g.stroke();
      if(pressed){ const ish = g.createLinearGradient(0, fy, 0, fy + h*0.4); ish.addColorStop(0,'rgba(0,0,0,.32)'); ish.addColorStop(1,'rgba(0,0,0,0)'); rr(g, X, fy, w, h, R); g.fillStyle = ish; g.fill(); }
      // outer outline
      rr(g, X, fy, w, h, R); g.lineWidth = 2.6; g.strokeStyle = pal.outline; g.stroke();
      // label (and optional little icon)
      g.font = '700 ' + fs + 'px ' + F_UI; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const lblW = Math.min(w - 26, g.measureText(label).width);
      let tx = X + w/2;
      if(icon){
        const gap = fs*0.38, iw = fs*0.62;
        const gx = X + (w - (lblW + gap + iw))/2;
        g.save(); g.translate(gx + iw/2, fy + h/2 + 1); g.fillStyle = col; g.strokeStyle = col; g.lineJoin = 'round'; g.lineCap = 'round';
        if(icon === 'play'){ g.beginPath(); g.moveTo(-iw*0.34, -iw*0.52); g.lineTo(iw*0.54, 0); g.lineTo(-iw*0.34, iw*0.52); g.closePath(); g.fill(); }
        else if(icon === 'back'){ g.lineWidth = Math.max(2.2, fs*0.2); g.beginPath(); g.moveTo(iw*0.24, -iw*0.42); g.lineTo(-iw*0.28, 0); g.lineTo(iw*0.24, iw*0.42); g.stroke(); }
        else if(icon === 'next'){ g.lineWidth = Math.max(2.2, fs*0.2); g.beginPath(); g.moveTo(-iw*0.24, -iw*0.42); g.lineTo(iw*0.28, 0); g.lineTo(-iw*0.24, iw*0.42); g.stroke(); }
        g.restore();
        tx = gx + iw + gap + lblW/2;
      }
      g.strokeStyle = 'rgba(28,10,22,.82)'; g.lineWidth = Math.max(2, fs*0.16);
      g.strokeText(label, tx, fy + h/2 + 2.2, w - 24);
      g.fillStyle = col; g.fillText(label, tx, fy + h/2 + 1, w - 24);
    });
  }
  blit(sp, x - 5, y - 3);
}

function drawLogo(text, cx, cy, size, t){
  const chars = Array.from(text);
  const cw = size*1.0;
  // each character is baked once as a sprite (the 5-layer shadow + 2 strokes + gradient fill were
  // 32 text draws per frame on the title screen)
  const sw = size*1.5, sh = size*1.9, ox = sw/2, oy = sh*0.42;
  const colsArr = [['#fff6b8','#ffb703','#e5383b'],['#ffe066','#ff7a3d','#c9184a'],['#fff0a8','#ff9f1c','#d62828'],['#ffd166','#ff5d5d','#9d0208']];
  for(let i=0;i<chars.length;i++){
    const px = cx - cw*chars.length/2 + cw*(i + 0.5);
    const wob = Math.sin(t*3.2 + i*0.9)*size*0.035;
    const rot = Math.sin(t*2.4 + i*1.3)*0.04;
    const key = 'logo|' + i + '|' + chars[i] + '|' + size.toFixed(1);
    let sp = spriteCache[key];
    if(!sp){
      sp = spriteCache[key] = makeSprite(sw, sh, g => {
        g.translate(ox, oy);
        g.font = '900 ' + size + 'px ' + F_TITLE; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = '#2b1220';
        for(let k=5;k>0;k--) g.fillText(chars[i], 0, size*0.07*k);
        g.lineJoin = 'round';
        g.lineWidth = size*0.16; g.strokeStyle = '#2b1220'; g.strokeText(chars[i], 0, 0);
        g.lineWidth = size*0.07; g.strokeStyle = '#fff3c4'; g.strokeText(chars[i], 0, 0);
        const gr = g.createLinearGradient(0, -size*0.45, 0, size*0.45);
        const cols = colsArr[i%4];
        gr.addColorStop(0, cols[0]); gr.addColorStop(0.5, cols[1]); gr.addColorStop(1, cols[2]);
        g.fillStyle = gr; g.fillText(chars[i], 0, 0);
      });
    }
    ctx.save(); ctx.translate(px, cy + wob); ctx.rotate(rot);
    ctx.drawImage(sp, -ox, -oy, sw, sh);
    ctx.restore();
  }
}

function drawTitle(){
  const t = S.t, sc = S.sceneT;
  drawTitleBG(t);
  const land = W/H >= 1;
  const short = land && H < 480;
  const lcy = short ? H*0.215 : H*(land ? 0.2 : 0.25);
  const fs = short ? Math.min(W*0.13, H*0.22, 110) : Math.min(W*(land ? 0.16 : 0.235), H*0.19, 168);
  drawLogo('인성맵', W/2, lcy, fs, t);
  // subtitle
  ctx.font = '700 '+clamp(W*0.043,14,22)+'px '+F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(20,8,24,.88)';
  const sub = '체력 같은 건 없다. 인성만 남는다';
  ctx.strokeText(sub, W/2, lcy + fs*0.6 + 8); ctx.fillStyle = '#ffe9c9'; ctx.fillText(sub, W/2, lcy + fs*0.6 + 8);
  // mascot
  const mY = H*(short ? 0.55 : (land ? 0.49 : 0.48)) + Math.sin(t*2.6)*6;
  const mS = short ? clamp(H*0.2, 44, 88) : clamp(Math.min(W*0.3, H*0.19), 64, 140);
  drawGlow(W/2, mY, mS*1.25, 'gold', 0.20 + 0.08*Math.sin(t*2.3));
  ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.ellipse(W/2, mY + mS*0.50, mS*0.31, mS*0.085, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,170,80,.28)'; ctx.beginPath(); ctx.ellipse(W/2, mY + mS*0.50, mS*0.24, mS*0.055, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(W/2, mY);
  const sq = 1 + Math.sin(t*2.6)*0.055; ctx.scale(1/sq, sq);
  const k = mS/46; ctx.scale(k, k);
  const bl = (t % 3.1) < 0.13 ? 1 : 0;
  drawCat(ctx, { t: t, blink: bl, look: Math.sin(t*0.9)*0.8, mood: (Math.sin(t*0.7) > 0.55) ? 'grin' : 'smile', grounded: true, runT: 0 });
  ctx.restore();
  // buttons
  let bw = Math.min(W*0.78, 400), bh = clamp(H*0.075, 48, 64);
  let bx = W/2 - bw/2;
  let by = H*(land ? 0.62 : 0.615);
  if(short){
    bw = Math.min(W*0.3, 230); bh = clamp(H*0.12, 42, 54);
    const gap = 12, y = H*0.69;
    btn('start', W/2 - gap/2 - bw, y, bw, bh, '게임 시작', { style:'primary', icon:'play', fs: clamp(bh*0.42, 18, 24) });
    btn('select', W/2 + gap/2, y, bw, bh, '스테이지 선택', { style:'secondary', fs: clamp(bh*0.38, 16, 22) });
    by = y + bh + 22;
  } else {
    btn('start', bx, by, bw, bh, '게임 시작', { style:'primary', icon:'play', fs: clamp(bh*0.44, 20, 28) });
    by += bh + 12;
    btn('select', bx + bw*0.1, by, bw*0.8, bh*0.82, '스테이지 선택', { style:'secondary', fs: clamp(bh*0.36, 16, 22) });
    by += bh*0.82 + 24;
  }
  const cleared = progress.rec.filter(r => r && r.c).length;
  ctx.font = '700 '+clamp(W*0.034,12,16)+'px '+F_UI; ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(cleared ? ('클리어 '+cleared+'/'+STAGES.length+' · 총 데스 '+(progress.totalDeaths||0)) : '아직 클리어한 스테이지가 없다 · 총 '+STAGES.length+'개', W/2, by);
  ctx.font = '600 '+clamp(W*0.03,11,14)+'px '+F_BODY; ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.fillText(touchMode ? '왼쪽 화면 드래그: 이동 · 오른쪽 화면: 점프' : '← → / A D 이동 · SPACE 점프 · R 리스폰 · ESC 일시정지', W/2, H - safeB - 16, W - 20);
  drawRoundBtn(hudBtn.snd, muted ? 'muted' : 'sound', pressId === 'snd' && pressT > 0, 'snd');
  drawSconf();
}

let selectNodes = [];     // 이번 프레임 월드맵 노드 좌표 (터치 판정·테스트용)
let selSwipe = null;      // 월드맵 좌우 스와이프 추적

function selectCurrentStage(){
  let i = 0;
  while(i < STAGES.length && progress.rec[i+1] && progress.rec[i+1].c) i++;
  return Math.min(i, STAGES.length - 1);
}

function drawGradeBadge(g, x, y, r, d){
  const gd = getGrade(d);
  g.save(); g.translate(x, y);
  g.beginPath(); g.arc(0, 0, r, 0, TAU);
  const gr = g.createRadialGradient(-r*0.3, -r*0.35, 1, 0, 0, r);
  gr.addColorStop(0, gd.c1); gr.addColorStop(1, gd.c2);
  g.fillStyle = gr; g.fill();
  g.lineWidth = Math.max(2, r*0.16); g.strokeStyle = '#2b1220'; g.stroke();
  g.font = '900 ' + Math.round(r*1.25) + 'px ' + F_TITLE; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,8,20,.75)'; g.lineWidth = Math.max(1.5, r*0.14);
  g.strokeText(gd.mark, 0, 1); g.fillStyle = '#fff'; g.fillText(gd.mark, 0, 1);
  g.restore();
}

// 모바일 게임 월드맵: 구불구불 빛나는 점선 + 석재 길 (지나온 길은 밝게 흐르고 잠긴 길은 어둡게)
function drawSelectPath(pts, base, roadW, dotW, t){
  for(let k=0;k<pts.length-1;k++){
    const p1 = pts[k], p2 = pts[k+1];
    const dx = p2.x - p1.x, dy = p2.y - p1.y;
    // 구불구불한 S 커브: 가로 이동이 크면 수평 탄젠트(가로 물결), 세로 이동이 크면 수직 탄젠트(세로 뱀)
    const cp1 = Math.abs(dx) >= Math.abs(dy) ? { x: p1.x + dx*0.52, y: p1.y } : { x: p1.x, y: p1.y + dy*0.52 };
    const cp2 = Math.abs(dx) >= Math.abs(dy) ? { x: p2.x - dx*0.52, y: p2.y } : { x: p2.x, y: p2.y - dy*0.52 };
    const sp = [];
    for(let j=0;j<=22;j++){
      const u = j/22, v = 1 - u;
      const a = v*v*v, b = 3*v*v*u, c = 3*v*u*u, d = u*u*u;
      sp.push({ x: a*p1.x + b*cp1.x + c*cp2.x + d*p2.x, y: a*p1.y + b*cp1.y + c*cp2.y + d*p2.y });
    }
    const lit = stageUnlocked(base + k + 1);
    const strokePath = () => { ctx.beginPath(); ctx.moveTo(sp[0].x, sp[0].y); for(let j=1;j<sp.length;j++) ctx.lineTo(sp[j].x, sp[j].y); };
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const pgc = SELECT_PATH_PAL[Math.min(SELECT_PATH_PAL.length - 1, (typeof selectPage !== 'undefined' ? selectPage : 0))];
    strokePath(); ctx.strokeStyle = 'rgba(8,5,18,.74)'; ctx.lineWidth = roadW + 6; ctx.stroke();
    strokePath(); ctx.strokeStyle = lit ? pgc.road : '#322e4a'; ctx.lineWidth = roadW; ctx.stroke();
    strokePath(); ctx.strokeStyle = lit ? pgc.glowIn : 'rgba(255,255,255,.06)'; ctx.lineWidth = roadW * 0.42; ctx.stroke();
    // 흐르는 발광 점선
    ctx.setLineDash([Math.max(2.2, dotW*0.35), dotW*3.1]); ctx.lineDashOffset = -t * 26;
    if(lit){
      strokePath(); ctx.strokeStyle = pgc.glowOut; ctx.lineWidth = dotW * 2.4; ctx.stroke();
      strokePath(); ctx.strokeStyle = pgc.dot; ctx.lineWidth = dotW; ctx.stroke();
    } else {
      strokePath(); ctx.strokeStyle = 'rgba(170,162,205,.30)'; ctx.lineWidth = dotW * 0.8; ctx.stroke();
    }
    ctx.restore();
  }
}

// 새 테마(11~20) 월드맵 노드용 미니 엠블럼 (이미지 없이 코드로 그리는 썸네일)
function paintNodeTheme(g, th, R){
  const B = BG_ART[th] || BG_ART.candy;
  const cx = 0, cy = -R*0.06;
  g.save();
  if(th === 'aqua'){
    g.strokeStyle = 'rgba(200,255,246,.8)'; g.lineWidth = R*0.05;
    for(const b of [[-R*0.42, R*0.18, R*0.16],[R*0.30, -R*0.32, R*0.13],[R*0.5, R*0.32, R*0.10],[-R*0.12, -R*0.52, R*0.09]]){ g.beginPath(); g.arc(b[0], b[1], b[2], 0, TAU); g.stroke(); }
    g.fillStyle = 'rgba(255,214,140,.85)';
    g.beginPath(); g.ellipse(-R*0.15, R*0.20, R*0.30, R*0.13, -0.15, 0, TAU); g.fill();
    g.beginPath(); g.moveTo(R*0.10, R*0.20); g.lineTo(R*0.34, R*0.04); g.lineTo(R*0.34, R*0.36); g.closePath(); g.fill();
    g.fillStyle = 'rgba(10,40,60,.85)'; g.beginPath(); g.arc(-R*0.27, R*0.16, R*0.035, 0, TAU); g.fill();
    g.fillStyle = 'rgba(14,110,110,.85)'; g.fillRect(-R*0.62, R*0.48, R*1.24, R*0.16);
  } else if(th === 'clock'){
    g.fillStyle = 'rgba(255,214,140,.18)'; g.beginPath(); g.arc(cx, cy, R*0.72, 0, TAU); g.fill();
    g.strokeStyle = '#ffd98a'; g.lineWidth = R*0.08; g.beginPath(); g.arc(cx, cy, R*0.66, 0, TAU); g.stroke();
    g.lineWidth = R*0.045;
    for(let i=0;i<12;i++){ const a = i*TAU/12; g.beginPath(); g.moveTo(cx + Math.cos(a)*R*0.50, cy + Math.sin(a)*R*0.50); g.lineTo(cx + Math.cos(a)*R*0.60, cy + Math.sin(a)*R*0.60); g.stroke(); }
    g.lineWidth = R*0.075; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + R*0.30, cy - R*0.22); g.moveTo(cx, cy); g.lineTo(cx - R*0.36, cy - R*0.14); g.stroke();
    g.fillStyle = '#ffe6a8'; g.beginPath(); g.arc(cx, cy, R*0.09, 0, TAU); g.fill();
  } else if(th === 'mirror'){
    g.fillStyle = 'rgba(200,230,255,.22)'; g.fillRect(cx - R*0.42, cy - R*0.56, R*0.84, R*1.10);
    g.strokeStyle = '#e8f6ff'; g.lineWidth = R*0.07; g.strokeRect(cx - R*0.42, cy - R*0.56, R*0.84, R*1.10);
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(cx - R*0.42, cy + R*0.54); g.lineTo(cx + R*0.30, cy - R*0.40); g.lineTo(cx + R*0.42, cy - R*0.40); g.lineTo(cx - R*0.30, cy + R*0.54); g.closePath(); g.fill();
    g.strokeStyle = '#ffffff'; g.lineWidth = R*0.055; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx + R*0.30, cy - R*0.56); g.lineTo(cx + R*0.30, cy - R*0.22); g.moveTo(cx + R*0.12, cy - R*0.39); g.lineTo(cx + R*0.48, cy - R*0.39); g.stroke();
  } else if(th === 'volt'){
    g.fillStyle = '#ffe14d'; g.beginPath();
    g.moveTo(cx + R*0.16, cy - R*0.64); g.lineTo(cx - R*0.34, cy + R*0.06); g.lineTo(cx - R*0.02, cy + R*0.06); g.lineTo(cx - R*0.18, cy + R*0.64); g.lineTo(cx + R*0.36, cy - R*0.10); g.lineTo(cx + R*0.04, cy - R*0.10); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,244,150,.7)'; g.lineWidth = R*0.05; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - R*0.56, cy); g.lineTo(cx - R*0.38, cy - R*0.10); g.lineTo(cx - R*0.46, cy + R*0.08); g.lineTo(cx - R*0.30, cy + R*0.02); g.stroke();
  } else if(th === 'wind'){
    g.strokeStyle = '#f0ffd8'; g.lineWidth = R*0.075; g.lineCap = 'round';
    for(let k=0;k<3;k++){ g.beginPath(); g.moveTo(cx - R*0.56, cy - R*0.28 + k*R*0.30); g.quadraticCurveTo(cx - R*0.18, cy - R*0.42 + k*R*0.30, cx + R*0.10, cy - R*0.26 + k*R*0.30); g.quadraticCurveTo(cx + R*0.38, cy - R*0.12 + k*R*0.30, cx + R*0.52, cy - R*0.30 + k*R*0.30); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(cx + R*0.18, cy - R*0.34, R*0.22, R*0.10, 0, 0, TAU); g.fill();
  } else if(th === 'magma'){
    g.fillStyle = '#2c1210'; g.beginPath(); g.moveTo(cx - R*0.66, cy + R*0.52); g.lineTo(cx - R*0.08, cy - R*0.52); g.lineTo(cx + R*0.14, cy - R*0.52); g.lineTo(cx + R*0.66, cy + R*0.52); g.closePath(); g.fill();
    g.fillStyle = '#ff7a1f'; g.beginPath(); g.moveTo(cx - R*0.08, cy - R*0.52); g.lineTo(cx - R*0.20, cy - R*0.16); g.lineTo(cx + R*0.02, cy - R*0.02); g.lineTo(cx - R*0.10, cy + R*0.18); g.lineTo(cx + R*0.16, cy + R*0.30); g.lineTo(cx + R*0.28, cy - R*0.14); g.lineTo(cx + R*0.14, cy - R*0.52); g.closePath(); g.fill();
    g.fillStyle = '#ffe066'; g.beginPath(); g.moveTo(cx - R*0.66, cy + R*0.52); g.lineTo(cx + R*0.66, cy + R*0.52); g.lineTo(cx + R*0.52, cy + R*0.36); g.lineTo(cx - R*0.52, cy + R*0.36); g.closePath(); g.fill();
  } else if(th === 'library'){
    const cols = ['#ffd28a','#ff9a7a','#c9b6ff','#9fe0c0'];
    for(let k=0;k<3;k++){ g.fillStyle = cols[k]; g.fillRect(cx - R*0.50 + k*R*0.06, cy + R*0.42 - (k+1)*R*0.22, R*0.88 - k*R*0.08, R*0.19); g.strokeStyle = '#2a180c'; g.lineWidth = R*0.05; g.strokeRect(cx - R*0.50 + k*R*0.06, cy + R*0.42 - (k+1)*R*0.22, R*0.88 - k*R*0.08, R*0.19); }
    g.fillStyle = '#fff4dc'; g.fillRect(cx - R*0.38, cy - R*0.30, R*0.56, R*0.12);
  } else if(th === 'synth'){
    g.fillStyle = '#ff7ad8'; g.beginPath(); g.arc(cx, cy - R*0.12, R*0.40, 0, TAU); g.fill();
    g.fillStyle = '#2a0a4a'; for(let k=0;k<3;k++) g.fillRect(cx - R*0.46, cy - R*0.04 + k*R*0.14, R*0.92, R*0.045 + k*0.02*R);
    g.strokeStyle = '#3df5ff'; g.lineWidth = R*0.055;
    for(let k=0;k<3;k++){ g.beginPath(); g.moveTo(cx - R*0.62, cy + R*0.30 + k*R*0.10); g.lineTo(cx + R*0.62, cy + R*0.30 + k*R*0.10); g.stroke(); }
    for(let k=-2;k<=2;k++){ g.beginPath(); g.moveTo(cx + k*R*0.16, cy + R*0.30); g.lineTo(cx + k*R*0.36, cy + R*0.62); g.stroke(); }
  } else if(th === 'orbit'){
    g.fillStyle = 'rgba(120,210,255,.85)'; g.beginPath(); g.arc(cx - R*0.10, cy, R*0.40, 0, TAU); g.fill();
    g.strokeStyle = '#e8f4ff'; g.lineWidth = R*0.07; g.beginPath(); g.ellipse(cx, cy, R*0.64, R*0.17, -0.4, 0, TAU); g.stroke();
    g.fillStyle = '#ffffff'; for(const st of [[R*0.40,-R*0.42],[R*0.52,-R*0.10],[-R*0.52,R*0.40]]){ g.beginPath(); g.arc(cx+st[0], cy+st[1], R*0.05, 0, TAU); g.fill(); }
  } else if(th === 'finale'){
    g.fillStyle = '#ffe066'; g.beginPath(); g.arc(cx, cy - R*0.10, R*0.42, 0, TAU); g.fill();
    g.fillRect(cx - R*0.26, cy + R*0.16, R*0.52, R*0.30);
    g.fillStyle = '#1a0406'; g.beginPath(); g.arc(cx - R*0.17, cy - R*0.10, R*0.11, 0, TAU); g.arc(cx + R*0.17, cy - R*0.10, R*0.11, 0, TAU); g.fill();
    g.fillRect(cx - R*0.07, cy + R*0.26, R*0.045, R*0.18); g.fillRect(cx + R*0.03, cy + R*0.26, R*0.045, R*0.18);
    g.fillStyle = '#ff4a3a'; g.beginPath(); g.moveTo(cx, cy + R*0.52); g.lineTo(cx - R*0.09, cy + R*0.40); g.lineTo(cx + R*0.09, cy + R*0.40); g.closePath(); g.fill();
  }
  g.restore();
}
const SELECT_PATH_PAL = [
  { road:'#544c7c', glowIn:'rgba(255,225,150,.20)', glowOut:'rgba(255,214,90,.22)', dot:'#ffe9a8' },
  { road:'#4c4a86', glowIn:'rgba(140,225,255,.22)', glowOut:'rgba(125,232,255,.22)', dot:'#bff0ff' },
  { road:'#3e6e72', glowIn:'rgba(140,250,235,.22)', glowOut:'rgba(125,240,230,.24)', dot:'#bffaf2' },
  { road:'#7a4034', glowIn:'rgba(255,190,120,.22)', glowOut:'rgba(255,170,90,.24)', dot:'#ffd6a8' },
];
// 입체 메달/방패 노드: bg_*.jpg 썸네일 + 큰 스테이지 번호 + 등급 배지/자물쇠
function selectNodeSprite(def, i, R, unlocked, isCleared, rec){
  const img = BG_IMGS[def.theme];
  const imgOk = !!(img && img.complete && img.naturalWidth);
  const key = 'mapnode|v14|' + i + '|' + R.toFixed(1) + '|' + (unlocked?1:0) + '|' + (isCleared?1:0) + '|' + (isCleared ? (rec.d+':'+rec.t) : '-') + '|' + (imgOk?1:0);
  let sp = spriteCache[key];
  if(sp) return sp;
  const pad = Math.ceil(R * 0.22) + 8;
  const S = (R + pad) * 2;
  sp = spriteCache[key] = makeSprite(S, S, g => {
    g.translate(S/2, S/2);
    // 접지 그림자
    g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.ellipse(0, R*0.95, R*0.88, R*0.20, 0, 0, TAU); g.fill();
    const rimR = R + R*0.10;
    // 3D 두께 립
    g.fillStyle = !unlocked ? '#12101a' : (isCleared ? '#8a5d10' : '#1b2a46');
    g.beginPath(); g.arc(0, R*0.09, rimR, 0, TAU); g.fill();
    // 바깥 테두리 (금/은/석재)
    const rg = g.createLinearGradient(0, -rimR, 0, rimR);
    if(!unlocked){ rg.addColorStop(0, '#5a5670'); rg.addColorStop(0.5, '#35323f'); rg.addColorStop(1, '#1b1922'); }
    else if(isCleared){ rg.addColorStop(0, '#fff0a0'); rg.addColorStop(0.45, '#ffc93c'); rg.addColorStop(1, '#a86a10'); }
    else { rg.addColorStop(0, '#e6f6ff'); rg.addColorStop(0.45, '#8fd6ff'); rg.addColorStop(1, '#3568b8'); }
    g.beginPath(); g.arc(0, 0, rimR, 0, TAU); g.fillStyle = rg; g.fill();
    g.lineWidth = Math.max(2.6, R*0.075); g.strokeStyle = '#140d18'; g.stroke();
    // 안쪽 원형 썸네일
    g.save(); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.clip();
    if(imgOk){
      const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      const sc = Math.max((R*2)/iw, (R*2)/ih), dw = iw*sc, dh = ih*sc;
      g.drawImage(img, -dw/2, -dh/2 - (dh - R*2)*0.06, dw, dh);
    } else {
      const th = BG_ART[def.theme] || BG_ART.candy;
      const gr2 = g.createLinearGradient(0, -R, 0, R);
      gr2.addColorStop(0, th.sky[1][1]); gr2.addColorStop(0.55, th.gBody); gr2.addColorStop(1, th.gDark);
      g.fillStyle = gr2; g.fillRect(-R, -R, R*2, R*2);
      paintNodeTheme(g, def.theme, R);
    }
    if(!unlocked){
      g.fillStyle = 'rgba(8,8,14,.74)'; g.fillRect(-R, -R, R*2, R*2);
      g.fillStyle = 'rgba(56,58,76,.32)'; g.fillRect(-R, -R, R*2, R*2);
    } else {
      const sc2 = g.createLinearGradient(0, -R*0.1, 0, R);
      sc2.addColorStop(0, 'rgba(8,5,18,0)'); sc2.addColorStop(1, 'rgba(8,5,18,.72)');
      g.fillStyle = sc2; g.fillRect(-R, -R*0.1, R*2, R*1.1);
    }
    // 유리 광택
    const gl = g.createLinearGradient(0, -R, 0, R*0.2);
    gl.addColorStop(0, 'rgba(255,255,255,' + (unlocked ? '.30' : '.08') + ')'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gl; g.beginPath(); g.ellipse(0, -R*0.52, R*0.78, R*0.42, 0, 0, TAU); g.fill();
    g.restore();
    // 안쪽 링
    g.lineWidth = Math.max(2, R*0.055); g.strokeStyle = 'rgba(10,7,16,.85)'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
    g.lineWidth = Math.max(1.2, R*0.03); g.strokeStyle = 'rgba(255,255,255,.30)'; g.beginPath(); g.arc(0, 0, R*0.955, 0, TAU); g.stroke();
    // 큰 스테이지 번호 / 자물쇠
    const num = (def.n < 10 ? '0' : '') + def.n;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    if(unlocked){
      const fs = R * 0.92;
      g.font = '900 ' + fs + 'px ' + F_NUM;
      g.lineWidth = fs*0.20; g.strokeStyle = 'rgba(16,8,20,.92)'; g.strokeText(num, 0, R*0.20);
      if(isCleared){
        const tg = g.createLinearGradient(0, -fs*0.2, 0, fs*0.6);
        tg.addColorStop(0, '#fffbe0'); tg.addColorStop(0.5, '#ffe066'); tg.addColorStop(1, '#ffae1a');
        g.fillStyle = tg; g.fillText(num, 0, R*0.20);
      } else {
        g.fillStyle = '#ffffff'; g.fillText(num, 0, R*0.20);
      }
    } else {
      const ls = R * 0.56;
      g.save(); g.translate(0, -R*0.14);
      g.strokeStyle = '#a7a3bd'; g.lineWidth = ls*0.20; g.lineCap = 'round';
      g.beginPath(); g.arc(0, -ls*0.14, ls*0.34, Math.PI, 0); g.stroke();
      const lg = g.createLinearGradient(0, -ls*0.1, 0, ls*0.6);
      lg.addColorStop(0, '#9a96b4'); lg.addColorStop(1, '#4c4864');
      g.fillStyle = lg; rr(g, -ls*0.5, -ls*0.12, ls, ls*0.68, ls*0.13); g.fill();
      g.strokeStyle = '#16131f'; g.lineWidth = Math.max(1.5, ls*0.075); rr(g, -ls*0.5, -ls*0.12, ls, ls*0.68, ls*0.13); g.stroke();
      g.fillStyle = '#16131f'; g.beginPath(); g.arc(0, ls*0.20, ls*0.09, 0, TAU); g.fill(); g.fillRect(-ls*0.045, ls*0.23, ls*0.09, ls*0.18);
      g.restore();
      const nfs = R * 0.46;
      g.font = '900 ' + nfs + 'px ' + F_NUM;
      g.lineWidth = nfs*0.22; g.strokeStyle = 'rgba(10,8,18,.85)'; g.strokeText(num, 0, R*0.55);
      g.fillStyle = 'rgba(205,200,225,.62)'; g.fillText(num, 0, R*0.55);
    }
    // 클리어 등급 배지 (오른쪽 위) + 금빛 스파클
    if(unlocked && isCleared){
      drawGradeBadge(g, R*0.72, -R*0.72, Math.max(12, R*0.34), rec.d);
      g.fillStyle = '#fff6c4';
      for(const a of [-2.2, -0.9, 0.4]){ const rr2 = R + R*0.10; g.beginPath(); g.arc(Math.cos(a)*rr2, Math.sin(a)*rr2, Math.max(1.4, R*0.035), 0, TAU); g.fill(); }
    }
  });
  return sp;
}

function drawSelect(){
  const t = S.t;
  // 페이지별 배경: 1페이지(1–5) 보랏빛 밤 · 2페이지(6–10) 우주 · 3페이지(11–15) 심해 · 4페이지(16–20) 화산
  const SEL_BG = ['purple','space','aqua','magma'];
  const SEL_TINT = ['rgba(8,6,20,.68)','rgba(9,5,20,.66)','rgba(4,20,32,.60)','rgba(22,6,8,.58)'];
  const pageIdx = Math.max(0, Math.min(SEL_BG.length - 1, selectPage));
  drawBG(SEL_BG[pageIdx], t, t*20, 0);
  ctx.fillStyle = SEL_TINT[pageIdx]; ctx.fillRect(0,0,W,H);
  // 월드맵 위를 떠도는 은은한 반딧불
  ctx.save();
  for(let i=0;i<12;i++){
    const fx = ((hash(i*4.3+2)*W + t*(4+hash(i)*6)) % W + W) % W;
    const fy = H*(0.14+hash(i*6.1+3)*0.8) + Math.sin(t*0.8+i)*8;
    ctx.globalAlpha = 0.12 + 0.22*(0.5+0.5*Math.sin(t*1.6+i*1.7));
    ctx.fillStyle = i%3===0 ? '#ffe9a8' : '#b9a8ff';
    ctx.beginPath(); ctx.arc(fx, fy, 1.2 + hash(i*2.3)*1.6, 0, TAU); ctx.fill();
  }
  ctx.restore();
  const land = W/H >= 1;
  const headFS = clamp(W*0.07, 22, 40) * (H < 480 ? 0.86 : 1);
  const hy = 12 + safeT + headFS*0.62;
  ctx.font = '900 '+headFS+'px '+F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = headFS*0.16; ctx.strokeStyle = '#2b1220'; ctx.strokeText('스테이지 선택', W/2, hy);
  const hg = ctx.createLinearGradient(0, hy - headFS*0.5, 0, hy + headFS*0.5);
  hg.addColorStop(0, '#fff6a8'); hg.addColorStop(0.55, '#ffb703'); hg.addColorStop(1, '#ff9f1c');
  ctx.fillStyle = hg; ctx.fillText('스테이지 선택', W/2, hy);
  // 뒤로 버튼
  const bbh = clamp(H*0.062, 34, 46);
  btn('back', 10 + safeL, 8 + safeT, Math.min(94, W*0.17), bbh, '뒤로', { style:'dark', icon:'back', fs: clamp(bbh*0.4, 12, 17) });
  // 페이지 전환 (◀ 1–5 / 6–10 ▶)
  const pages = Math.ceil(STAGES.length / 5);
  const tabW = clamp(W*0.10, 38, 50), tabH = bbh;
  const lblW = clamp(W*0.19, 92, 140);
  const pgW = tabW*2 + lblW;
  let pgX, pgY;
  if(land){ pgX = W - 52 - safeR - pgW; pgY = 8 + safeT; }
  else { pgX = W/2 - pgW/2; pgY = 8 + safeT + headFS + 10; }
  btn('selPrev', pgX, pgY, tabW, tabH, '◀', { style: selectPage > 0 ? 'secondary' : 'dark', fs: clamp(tabH*0.42, 14, 20) });
  btn('selNext', pgX + tabW + lblW, pgY, tabW, tabH, '▶', { style: selectPage < pages-1 ? 'secondary' : 'dark', fs: clamp(tabH*0.42, 14, 20) });
  rr(ctx, pgX + tabW - 4, pgY, lblW + 8, tabH, tabH/2); ctx.fillStyle = 'rgba(14,10,30,.88)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,209,102,.72)'; ctx.stroke();
  ctx.font = '700 '+clamp(tabH*0.34, 11, 16)+'px '+F_PIX; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#ffe066';
  const p0 = selectPage*5 + 1, p1 = Math.min(STAGES.length, selectPage*5 + 5);
  ctx.fillText('STAGE ' + p0 + '–' + p1, pgX + tabW + lblW/2, pgY + tabH/2 + 1);
  const dotY = pgY + tabH + 7;
  for(let d=0; d<pages; d++){
    const dx = pgX + pgW/2 + (d - (pages-1)/2)*14;
    ctx.beginPath(); ctx.arc(dx, dotY, d === selectPage ? 4 : 2.6, 0, TAU);
    ctx.fillStyle = d === selectPage ? '#ffd166' : 'rgba(255,255,255,.4)'; ctx.fill();
  }
  // ── 월드맵 영역 ──
  const mapTop = pgY + tabH + (land ? 14 : 20);
  const mapBot = H - safeB - 28;
  const span = Math.max(120, mapBot - mapTop);
  const R = land ? clamp(Math.min(W*0.062, span*0.12), 20, 70) : clamp(Math.min(W*0.132, span*0.07), 26, 72);
  const x0 = 10 + safeL, x1 = W - 10 - safeR, cw = x1 - x0;
  const pts = [];
  if(land){
    const rowA = mapTop + R + 48;
    const rowB = mapBot - (R + 54);
    const xs = [0.13, 0.315, 0.50, 0.685, 0.87];
    const ys = [rowB, rowA, rowB, rowA, rowB];
    for(let k=0;k<5;k++) pts.push({ x: x0 + cw*xs[k], y: ys[k] });
  } else {
    const yA = mapTop + R + 48, yB = mapBot - (R + 50);
    const stepY = (yB - yA) / 4;
    const xs = [0.28, 0.72, 0.28, 0.72, 0.44];
    for(let k=0;k<5;k++) pts.push({ x: x0 + cw*xs[k], y: yA + stepY*k });
  }
  const base = selectPage * 5;
  const curStage = selectCurrentStage();
  const bigR = land ? R : R;
  drawSelectPath(pts, base, clamp(bigR*0.40, 11, 24), clamp(bigR*0.16, 4.5, 8.5), t);
  selectNodes = [];
  for(let k=0;k<5;k++){
    const i = base + k;
    if(i >= STAGES.length) break;
    const def = STAGES[i];
    const unlocked = stageUnlocked(i);
    const rec = progress.rec[i+1];
    const isCleared = !!(rec && rec.c);
    const isCur = (i === curStage) && unlocked && !isCleared;
    const cx = pts[k].x, cy = pts[k].y;
    if(isCur){
      // 도전 가능 노드: 은은하게 퍼지는 빛무리 + 링 애니메이션
      drawGlow(cx, cy, R*1.75, 'cyan', 0.16 + 0.06*Math.sin(t*3));
      const pulse = (t*0.75) % 1;
      ctx.save();
      ctx.strokeStyle = 'rgba(150,235,255,' + (0.55*(1-pulse)).toFixed(3) + ')'; ctx.lineWidth = Math.max(2, R*0.055);
      ctx.beginPath(); ctx.arc(cx, cy, R + R*0.16 + pulse*R*0.30, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(150,235,255,' + (0.55 + 0.25*Math.sin(t*4)).toFixed(3) + ')'; ctx.lineWidth = Math.max(2.2, R*0.06);
      ctx.beginPath(); ctx.arc(cx, cy, R + R*0.17, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,233,168,.26)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx, cy, R + R*0.32, 0, TAU); ctx.stroke();
      ctx.restore();
    } else if(isCleared){
      drawGlow(cx, cy, R*1.5, 'gold', 0.15 + 0.05*Math.sin(t*2.2 + i));
    }
    const sp = selectNodeSprite(def, i, R, unlocked, isCleared, rec);
    const pressed = pressId === ('stage:'+i) && pressT > 0;
    const sc = pressed ? 0.95 : 1;
    ctx.drawImage(sp, cx - sp._wc/2*sc, cy - sp._hc/2*sc + (pressed ? 2.5 : 0), sp._wc*sc, sp._hc*sc);
    // 이름 배너
    const nameFs = clamp(R*0.30, 11.5, 15);
    ctx.font = '700 ' + nameFs + 'px ' + F_UI;
    const nameW = ctx.measureText(def.name).width;
    const bw = Math.min(Math.max(R*1.5, nameW + 22), Math.max(R*2.55, nameW + 14));
    const bh = nameFs + 10;
    const by = cy + R + 9;
    rr(ctx, cx - bw/2, by, bw, bh, 7);
    ctx.fillStyle = unlocked ? 'rgba(16,11,32,.92)' : 'rgba(12,10,22,.86)'; ctx.fill();
    ctx.lineWidth = 1.8; ctx.strokeStyle = unlocked ? (isCleared ? 'rgba(255,207,64,.85)' : 'rgba(143,214,255,.85)') : 'rgba(110,104,136,.55)'; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,6,16,.8)';
    ctx.fillStyle = unlocked ? '#ffffff' : 'rgba(205,200,225,.62)';
    ctx.strokeText(def.name, cx, by + bh/2 + 0.5, bw - 8); ctx.fillText(def.name, cx, by + bh/2 + 0.5, bw - 8);
    // 등급/기록 리본
    const ry2 = by + bh + 3, rh = 17;
    let ribTxt, ribCol, ribBg, ribBd;
    if(unlocked && isCleared){
      const gd = getGrade(rec.d);
      ribTxt = '★ ' + gd.mark + ' · ' + rec.d + '데스';
      ribCol = gd.c1; ribBg = 'rgba(18,12,30,.82)'; ribBd = gd.c1;
    } else if(unlocked){
      ribTxt = '▶ 도전 가능';
      ribCol = '#b6f4ff'; ribBg = 'rgba(14,26,40,.82)'; ribBd = 'rgba(140,235,255,.85)';
    } else {
      ribTxt = '잠김';
      ribCol = 'rgba(180,174,205,.75)'; ribBg = 'rgba(12,10,20,.75)'; ribBd = 'rgba(110,104,136,.45)';
    }
    const rFs = clamp(R*0.24, 10, 12.5);
    ctx.font = '700 ' + rFs + 'px ' + F_UI;
    const rw = Math.min(Math.max(R*1.3, ctx.measureText(ribTxt).width + 20), R*2.7);
    rr(ctx, cx - rw/2, ry2, rw, rh, rh/2); ctx.fillStyle = ribBg; ctx.fill();
    ctx.lineWidth = 1.3; ctx.strokeStyle = ribBd; ctx.stroke();
    ctx.fillStyle = ribCol; ctx.fillText(ribTxt, cx, ry2 + rh/2 + 0.5, rw - 10);
    // 현재 도전 가능 노드 위에 노란 후드 고양이 마스코트 — 통통 뛰며 서 있다
    if(isCur){
      const catScale = clamp(R / 40, 0.68, 1.28);
      const bob = Math.abs(Math.sin(t*4.4)) * R*0.10;
      const catX = cx + R*0.02, catFeet = cy - R - R*0.10 - 2 - bob;
      drawGlow(catX, cy - R*0.55, R*1.25, 'gold', 0.18 + 0.07*Math.sin(t*3.2));
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath(); ctx.ellipse(catX, cy - R - R*0.08, R*0.26, R*0.075, 0, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(catX, catFeet - 20.5*catScale);
      const sq = 1 + Math.sin(t*8.8)*0.035;
      ctx.scale(catScale / sq, catScale * sq);
      drawCat(ctx, { t: t, blink: ((t % 3.3) < 0.12) ? 1 : 0, look: Math.sin(t*1.1)*0.8, mood: (Math.sin(t*1.7) > 0.25) ? 'grin' : 'smile', grounded: true, runT: 0 });
      ctx.restore();
    }
    selectNodes.push({ i, x: cx, y: cy, r: R, unlocked, cleared: isCleared, cur: isCur });
    uiBtns.push({ id: 'stage:' + i, x: cx - R*1.18, y: cy - R*1.18, w: R*2.36, h: R*2.36 + bh + rh + 10 });
  }
  // 스와이프 안내
  const hintFs = clamp(W*0.028, 10.5, 13);
  ctx.font = '600 ' + hintFs + 'px ' + F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,.42)';
  ctx.fillText(land ? '← → 스와이프 또는 ◀ ▶ 로 페이지 전환' : '좌우로 스와이프해 페이지 전환', W/2, H - safeB - 9);
  drawRoundBtn(hudBtn.snd, muted ? 'muted' : 'sound', pressId === 'snd' && pressT > 0, 'snd');
}

function drawClearBanner(text, cx, cy, fs, t){
  ctx.save(); ctx.translate(cx, cy + Math.sin(t*5)*4); ctx.rotate(Math.sin(t*4)*0.03);
  ctx.font = '900 '+fs+'px '+F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = fs*0.18; ctx.strokeStyle = '#2b1220'; ctx.strokeText(text, 0, 0, W - 22);
  const g = ctx.createLinearGradient(0, -fs/2, 0, fs/2);
  g.addColorStop(0,'#fff6a8'); g.addColorStop(0.55,'#ffb703'); g.addColorStop(1,'#ff5d3d');
  ctx.fillStyle = g; ctx.fillText(text, 0, 0, W - 22);
  ctx.restore();
}

function statRow(label, val, y, pw){
  const us = clamp(W/390, 0.86, 1.15) * (H < 480 ? 0.88 : 1);
  ctx.font = '600 '+(14*us)+'px '+F_UI; ctx.fillStyle = 'rgba(255,255,255,.74)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, W/2 - pw/2 + 24, y, pw*0.5);
  ctx.font = '700 '+(16*us)+'px '+F_UI; ctx.fillStyle = '#ffe066'; ctx.textAlign = 'right';
  ctx.fillText(val, W/2 + pw/2 - 24, y, pw*0.46);
  ctx.textAlign = 'center';
}

function getGrade(d){
  if(d <= 4) return { mark:'S', title:'성인군자', sub:'인성 만렙. 거짓말을 못 하는 사람.', c1:'#ffe066', c2:'#ff9f1c' };
  if(d <= 15) return { mark:'A', title:'개념 있는 시민', sub:'속아도 두 번까지만 속는다.', c1:'#8be86b', c2:'#2f9e44' };
  if(d <= 34) return { mark:'B', title:'장난꾸러기', sub:'웃으면서 다시 도전하는 타입.', c1:'#4ee1ff', c2:'#2f7cff' };
  if(d <= 65) return { mark:'C', title:'인성 파괴자', sub:'인성맵에 한 판 졌다', c1:'#c77dff', c2:'#7b2cbf' };
  if(d <= 115) return { mark:'D', title:'인성 실종자', sub:'폰은 아직 멀쩡한가요?', c1:'#ff9f43', c2:'#e5383b' };
  return { mark:'F', title:'악마 그 자체', sub:'이 정도면 인성맵이 사과해야겠다', c1:'#ff5d5d', c2:'#9d0208' };
}

function drawClearScreen(){
  const t = S.sceneT, rec = clearRec;
  if(!rec) return;
  const final = S.state === 'final';
  const us = clamp(W/390, 0.86, 1.15);
  ctx.fillStyle = 'rgba(8,6,20,.74)'; ctx.fillRect(0,0,W,H);
  drawSconf();
  const shortH = H < 480;
  const fs = final && shortH ? clamp(Math.min(W*0.105, H*0.145), 30, 80) : clamp(Math.min(W*0.105, H*0.17), 30, 80);
  const bnY = Math.max(safeT + fs*0.62 + 12, H*0.11);
  drawClearBanner(final ? 'ALL CLEAR!' : 'STAGE CLEAR!', W/2, bnY, fs, t);
  const pw = Math.min(W - 28, final ? 470 : 430);
  const rowH = clamp(H*(shortH ? 0.052 : 0.042), shortH ? 21 : 27, 34);
  const gr = (shortH ? 25 : 34) * us;
  const nLinesMini = Math.ceil(STAGES.length / 5);
  const rowHf = final && shortH ? 18 : rowH;
  const grEff = final && shortH ? 26 * us : gr;
  const lineH = final && shortH ? 11 : rowH * 0.62;
  let ph;
  if(!final) ph = 14*us + rowH*1.25 + rowH*4 + 10;
  else ph = 14*us + rowHf*1.15 + grEff*1.72 + 10*us + rowHf + rowHf*0.92 + nLinesMini*lineH + 10*us;
  const px0 = W/2 - pw/2, py0 = bnY + fs*0.62 + 6;
  ctx.fillStyle = 'rgba(18,12,36,.93)'; rr(ctx, px0, py0, pw, ph, 20); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,209,102,.8)'; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let y = py0 + 12*us + rowH*0.6;
  if(!final){
    ctx.font = '700 '+clamp(W*0.048,17,23)+'px '+F_UI; ctx.fillStyle = '#ffffff';
    ctx.fillText('STAGE '+rec.n+' · '+rec.name, W/2, y, pw - 24); y += rowH*1.25;
    statRow('이번 도전 데스', rec.deaths+'회', y, pw); y += rowH;
    statRow('걸린 시간', fmtTime(rec.time), y, pw); y += rowH;
    statRow('최고 기록', rec.best.d+'데스 · '+fmtTime(rec.best.t), y, pw); y += rowH;
    statRow('총 데스', (progress.totalDeaths || 0)+'회', y, pw);
  } else {
    ctx.font = '700 '+clamp(W*0.048,17,23)+'px '+F_UI; ctx.fillStyle = '#ffe066';
    ctx.fillText('최종 인성 등급', W/2, y, pw - 24); y += rowH*1.15;
    const grade = getGrade(progress.totalDeaths || 0);
    const grT = grEff;
    const gx = px0 + 26 + grT, gy = y + grT*0.72;
    ctx.beginPath(); ctx.arc(gx, gy, grT, 0, TAU);
    const gg = ctx.createRadialGradient(gx - grT*0.3, gy - grT*0.35, 3, gx, gy, grT);
    gg.addColorStop(0, grade.c1); gg.addColorStop(1, grade.c2); ctx.fillStyle = gg; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#2b1220'; ctx.stroke();
    ctx.font = '900 '+(grT*0.95)+'px '+F_TITLE; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.fillText(grade.mark, gx, gy + 2);
    const tx = gx + grT + 14;
    ctx.textAlign = 'left';
    ctx.font = '900 '+clamp(W*0.058,21,31)+'px '+F_UI; ctx.fillStyle = grade.c1;
    ctx.fillText(grade.title, tx, gy - grT*0.25, px0 + pw - 18 - tx);
    ctx.font = '600 '+clamp(W*0.033,12,15)+'px '+F_UI; ctx.fillStyle = 'rgba(255,255,255,.82)';
    ctx.fillText(grade.sub, tx, gy + grT*0.62, px0 + pw - 18 - tx);
    ctx.textAlign = 'center';
    y = py0 + 12*us + rowHf*0.6 + rowHf*1.15 + grT*1.72 + 10*us;
    statRow('총 데스', (progress.totalDeaths || 0)+'회', y, pw); y += rowHf;
    const nSt = STAGES.length;
    let sumT = 0; for(let i=1;i<=nSt;i++){ const r = progress.rec[i]; if(r && r.t) sumT += r.t; }
    statRow('총 클리어 타임', fmtTime(sumT), y, pw); y += rowHf*0.92;
    ctx.font = '600 '+clamp(W*0.031,11,13.5)+'px '+F_UI; ctx.fillStyle = 'rgba(255,255,255,.72)';
    for(let ln=0; ln<nLinesMini; ln++){
      let mini = '';
      for(let k2=0;k2<5;k2++){ const i = ln*5 + k2 + 1; if(i > nSt) break; const r = progress.rec[i]; mini += i + (r && r.d!=null ? ' '+r.d+'데스' : ' -') + (k2<4 && i<nSt ? '  ·  ' : ''); }
      ctx.fillText(mini, W/2, y + ln*lineH, pw - 24);
    }
  }
  // buttons
  const bh = final ? clamp(H*(shortH ? 0.056 : 0.066), 36, 54) : clamp(H*0.066, 42, 54);
  const bw = Math.min(pw - 40, 320);
  const rowsBtn = 2, totalB = rowsBtn*bh + (rowsBtn-1)*8 + 14;
  let by = Math.min(py0 + ph + 10, H - safeB - totalB);
  if(!final){
    btn('next', W/2 - bw/2, by, bw, bh, curStageIdx < STAGES.length - 1 ? '다음 스테이지 →' : '결과 보기', { style:'primary', fs: clamp(bh*0.42, 17, 22) });
    by += bh + 8;
    btn('replay', W/2 - bw/2, by, (bw-8)/2, bh*0.92, '다시 하기', { style:'dark', fs: clamp(bh*0.34, 14, 18) });
    btn('toSelect', W/2 + 4, by, (bw-8)/2, bh*0.92, '스테이지 선택', { style:'dark', fs: clamp(bh*0.34, 14, 18) });
  } else {
    btn('toTitle', W/2 - bw/2, by, bw, bh, '타이틀로', { style:'primary', fs: clamp(bh*0.42, 17, 22) });
    by += bh + 8;
    btn('replay', W/2 - bw/2, by, (bw-8)/2, bh*0.92, '다시 하기', { style:'dark', fs: clamp(bh*0.34, 14, 18) });
    btn('toSelect', W/2 + 4, by, (bw-8)/2, bh*0.92, '스테이지 선택', { style:'dark', fs: clamp(bh*0.34, 14, 18) });
  }
}

function drawPauseOverlay(t){
  ctx.fillStyle = 'rgba(8,6,18,.76)'; ctx.fillRect(0,0,W,H);
  const cw = Math.min(W - 36, 360), cx = W/2, cy = H/2;
  const items = [
    { id:'resume', label:'계속하기', style:'primary' },
    { id:'reload', label:'체크포인트로 리스폰', style:'dark' },
    { id:'restart', label:'스테이지 처음부터', style:'dark' },
    { id:'toSelect', label:'스테이지 선택', style:'dark' },
    { id:'toTitle', label:'타이틀', style:'dark' }
  ];
  const bh = clamp(H*0.066, 42, 54), gap = 9;
  const titleH = clamp(H*0.07, 28, 42) + 20;
  const totalH = titleH + items.length*(bh + gap) + 6;
  let y = Math.max(safeT + 8, cy - totalH/2);
  ctx.font = '900 '+clamp(H*0.065, 26, 40)+'px '+F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.strokeStyle = '#2b1220'; ctx.strokeText('PAUSED', cx, y + titleH/2 - 6);
  ctx.fillStyle = '#ffe066'; ctx.fillText('PAUSED', cx, y + titleH/2 - 6);
  y += titleH;
  for(const it of items){ btn(it.id, cx - cw/2, y, cw, bh, it.label, { style: it.style, fs: clamp(bh*0.38, 14, 20) }); y += bh + gap; }
}

/* ══════════════════════════════════════════════════════════════════
   MAIN RENDER + LOOP + ACTIONS
   ══════════════════════════════════════════════════════════════════ */
function renderPlay(){
  if(!stData) return;
  const th = STAGES[curStageIdx].theme;
  drawBG(th, S.state === 'play' ? levelT : S.t, camX*scale, camY*scale);
  if(flipA > 0.02){ ctx.fillStyle = 'rgba(70,30,140,' + (0.22*flipA) + ')'; ctx.fillRect(0,0,W,H); }
  ctx.save();
  ctx.translate(W/2, H/2);
  if(shake > 0) ctx.translate((Math.random()-0.5)*shake*2, (Math.random()-0.5)*shake*2);
  ctx.rotate(flipA*Math.PI + tiltA);
  ctx.scale(scale, scale);
  ctx.translate(-camX, -camY);
  drawWorld();
  ctx.restore();
  drawSconf();
  if(flashRed > 0){
    if(!flashGrad){
      flashGrad = ctx.createRadialGradient(W/2, H/2, Math.min(W,H)*0.25, W/2, H/2, Math.max(W,H)*0.72);
      flashGrad.addColorStop(0, 'rgba(255,60,60,0)'); flashGrad.addColorStop(1, 'rgba(255,40,40,1)');
    }
    ctx.save(); ctx.globalAlpha = 0.55*flashRed; ctx.fillStyle = flashGrad; ctx.fillRect(0,0,W,H); ctx.restore();
  }
  drawStageScreenFx();
  drawHUD(S.t);
  drawFakeUiOverlay(S.t);
  drawFakeClearOverlay(S.t);
  if(lag && lag.active) drawLagOverlay(S.t);
  drawDeathBubble(S.t);
  if(!touchMode && curStageIdx === 0 && keyHintT > 0 && S.state === 'play' && !S.paused){
    ctx.save(); ctx.globalAlpha = Math.min(1, keyHintT);
    ctx.font = '700 '+clamp(W*0.032,11,15)+'px '+F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(10,6,18,.85)';
    const tip = '← → / A D 이동 · SPACE 점프 · R 리스폰 · ESC 일시정지';
    ctx.strokeText(tip, W/2, H - safeB - 14, W - 16); ctx.fillStyle = '#fff'; ctx.fillText(tip, W/2, H - safeB - 14, W - 16);
    ctx.restore();
  }
}

function render(){
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  uiBtns = [];
  if(S.state === 'title'){ drawTitle(); return; }
  if(S.state === 'select'){ drawSelect(); return; }
  renderPlay();
  if(S.state === 'clear' || S.state === 'final') drawClearScreen();
  if(S.paused) drawPauseOverlay(S.t);
}

function doAction(id){
  if(id === 'snd'){ toggleMute(); return; }
  if(id === 'start'){
    let i = 0; while(i < STAGES.length && progress.rec[i+1] && progress.rec[i+1].c) i++;
    if(i >= STAGES.length) i = 0;
    startStage(i); return;
  }
  if(id === 'selPrev'){ selectPage = clamp(selectPage - 1, 0, Math.ceil(STAGES.length/5) - 1); return; }
  if(id === 'selNext'){ selectPage = clamp(selectPage + 1, 0, Math.ceil(STAGES.length/5) - 1); return; }
  if(id === 'select'){ S.state = 'select'; S.sceneT = 0; return; }
  if(id === 'back'){ S.state = 'title'; S.sceneT = 0; return; }
  if(id.indexOf('stage:') === 0){
    const i = parseInt(id.slice(6), 10);
    if(stageUnlocked(i)) startStage(i); else sfx('fake', 0.5);
    return;
  }
  if(id === 'pause'){ S.paused = true; return; }
  if(id === 'resume'){ S.paused = false; return; }
  if(id === 'reload'){ S.paused = false; if(player && !player.dead) forceRespawn(); return; }
  if(id === 'restart' || id === 'replay'){ S.paused = false; startStage(curStageIdx); return; }
  if(id === 'next'){ startStage(Math.min(STAGES.length - 1, curStageIdx + 1)); return; }
  if(id === 'toSelect'){ S.paused = false; S.state = 'select'; S.sceneT = 0; selectPage = Math.floor(curStageIdx/5); setBgm('main'); return; }
  if(id === 'toTitle'){ S.paused = false; S.state = 'title'; S.sceneT = 0; setBgm('main'); return; }
}

let lastT = 0, dtSmooth = 1/60;
function frame(now){
  if(!lastT) lastT = now;
  let raw = (now - lastT)/1000; lastT = now;
  if(!(raw > 0)) raw = 0;
  if(raw > 0.1) raw = 1/60;           // returning from background — avoid a huge jump
  // hard cap at 1/30 s: at most 4 physics steps per frame, even when the device drops frames
  let dt = raw > 1/30 ? 1/30 : (raw < 0.0005 ? 0.0005 : raw);
  dtSmooth += (dt - dtSmooth) * 0.2;   // light smoothing so one long frame doesn't teleport physics
  const step = dtSmooth > 1/30 ? 1/30 : (dtSmooth < 0.0005 ? 0.0005 : dtSmooth);
  audioClock = now;
  requestAnimationFrame(frame);
  if(S.state === 'play' && !S.paused){
    updatePlay(step);
  } else {
    S.t += step; S.sceneT += step;
    if(pressT > 0) pressT -= step;
    updateFX(step);
  }
  render();
}

/* ───────────────────────────── init ───────────────────────────── */
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', ()=> setTimeout(resize, 120));
// ---- hard-block iOS WKWebView / Safari pinch-zoom, double-tap zoom, gesture zoom & overscroll ----
const _noDefault = e => { e.preventDefault(); };
for(const ev of ['gesturestart','gesturechange','gestureend','dblclick']) document.addEventListener(ev, _noDefault, { passive:false });
document.addEventListener('touchstart', _noDefault, { passive:false });
document.addEventListener('touchmove', _noDefault, { passive:false });
cv.addEventListener('touchstart', _noDefault, { passive:false });
cv.addEventListener('touchmove', _noDefault, { passive:false });
cv.addEventListener('touchend', _noDefault, { passive:false });
window.addEventListener('wheel', e => { if(e.ctrlKey) e.preventDefault(); }, { passive:false });
document.addEventListener('contextmenu', _noDefault);
document.addEventListener('selectstart', _noDefault);
document.addEventListener('dragstart', _noDefault);
cv.addEventListener('pointerdown', onPointerDown, { passive:false });
cv.addEventListener('pointermove', onPointerMove, { passive:false });
cv.addEventListener('pointerup', onPointerUp);
cv.addEventListener('pointercancel', onPointerUp);
cv.addEventListener('pointerleave', onPointerUp);
window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
document.addEventListener('visibilitychange', ()=>{
  if(document.hidden) pauseAudioForHide();
  else resumeAudioFromHide();
  lastT = 0;   // returning from background: restart the frame clock cleanly
});
try{ if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) touchMode = true; }catch(e){}
if(navigator.maxTouchPoints > 0 && ('ontouchstart' in window) && W < 900) touchMode = true;
loadBgArt();
resize();
initAudio();
if(progress.totalDeaths || progress.rec.some(r => r && r.c)) setBgm(null);
// 로컬 폰트가 준비된 뒤에 첫 프레임을 그린다 — 시스템 폰트로 한 프레임 그려지는 일 없음
loadGameFonts(() => { lastT = 0; requestAnimationFrame(frame); });

/* debug / test hooks (harmless) */
window.__IM = {
  get state(){ return S.state; }, get paused(){ return S.paused; }, get stage(){ return curStageIdx; }, get clearing(){ return clearing; },
  get player(){ return player; }, get data(){ return stData; }, get deaths(){ return deathsStage; },
  get time(){ return stageTime; }, get flipA(){ return flipA; }, get lag(){ return lag; }, get fc(){ return fc; },
  get touchMode(){ return touchMode; }, get muted(){ return muted; }, get unlocked(){ return unlocked; },
  get fontsReady(){ return fontsReady; }, get fontEpoch(){ return fontEpoch; },
  zone(x){ return touchZone(x); },
  get joy(){ return { active: joy.active, bx: joy.bx, by: joy.by, dx: joy.dx, dy: joy.dy, dir: joyDir() }; },
  get progress(){ return progress; },
  get dpr(){ return DPR; }, get cw(){ return cv.width; }, get ch(){ return cv.height; },
  ctxOpts(){ return { alpha: CTX_OPTS.alpha, desynchronized: !!CTX_OPTS.desynchronized }; },
  get audioMode(){ return audioMode; }, get lowFx(){ return lowFx; },
  sfxCount(){ if(audioMode === 'webaudio') return Object.keys(wbuf).length; let c = 0; for(const k in SFX) c += SFX[k].list.length; return c; },
  sfxFired(){ return Object.assign({}, SFX_LAST); },
  bench(n){ const k = n || 60; const t0 = performance.now(); for(let i=0;i<k;i++) render(); return (performance.now() - t0) / k; },
  start(i){ startStage(i); },
  unlockAll(){ for(let i=1;i<=STAGES.length;i++){ const r = loadStageRec(i) || {}; r.c = 1; if(r.d == null) r.d = 0; if(r.t == null) r.t = 1.0; writeStr('insung.s'+i, JSON.stringify(r)); } progress = loadProgress(); },
  resetProgress(){ try{ for(let i=1;i<=STAGES.length;i++) localStorage.removeItem('insung.s'+i); localStorage.removeItem('insung.totalDeaths'); }catch(e){} progress = loadProgress(); },
  get selectPage(){ return selectPage; }, page(p){ selectPage = clamp(p, 0, Math.ceil(STAGES.length/5) - 1); }, get stages(){ return STAGES.length; },
  themeImg(th){ const im = BG_IMGS[th]; return !!(im && im.complete && im.naturalWidth); },
  themeBg(th){ return !!bgCvCache[th]; },
  jumps(i){ return (STAGES[i] && STAGES[i].jumps) || []; },
  setLT(v){ levelT = v; },
  haz(k){ return stData ? stData.hazards.filter(h => h.kind === k) : []; },
  sol(k){ return stData ? stData.solids.filter(o => o.kind === k) : []; },
  blackoutPh(){ return blackoutPhase(stData); },
  shockModeOf(h){ return shockMode(h); },
  geyserStOf(h){ return geyserState(h); },
  rockStOf(h){ return rockState(h); },
  beatInfoOf(o){ return beatInfo(o, levelT); },
  satPosOf(h){ return satPos(h); },
  handAngOf(h){ return handAngle(h); },
  windPush(){ return windPushAt(player); },
  riseLava(){ return stData ? (stData.riseLava || []) : []; },
  ready(){ return fontsReady; },
  get fakeMenuRects(){ return fakeMenuRects; },
  get levelT(){ return levelT; },
  waveSurfAt(h){ return waveSurf(h); },
  laserModeOf(h){ return laserMode(h); },
  pendPosOf(h){ return pendPos(h); },
  inLowG(){ return lowGravityAt(player); },
  get selectNodes(){ return selectNodes; }, get curStage(){ return selectCurrentStage(); }, get renderAlpha(){ return renderAlpha; },
  get camX(){ return camX; }, get camY(){ return camY; }, get acc(){ return acc; },
  setRec(n, rec){ if(rec == null) writeStr('insung.s'+n, ''); else writeStr('insung.s'+n, JSON.stringify(rec)); progress = loadProgress(); },
  tp(x, y){ if(!player) return; player.x = x; player.y = (y == null) ? -40 : y; player.prevX = player.x; player.prevY = player.y; player.vx = 0; player.vy = 0; player.grounded = false; player.ground = null; player.gravitySign = 1; player.facing = 1; camLook = 0; camLookY = 0; camX = camClampX(x + 15); camY = camClampY(player.y - 0.06*visH); },
  kill(){ kill('fall'); },
  act(id){ doAction(id); },
  setMuted(m){ if(!!m !== muted) toggleMute(); },
  press(on){ mouseJump = !!on; },
  audio(){
    if(audioMode === 'webaudio'){
      const buf = bgmName ? wbuf['bgm_'+bgmName] : null;
      return { unlocked, muted, mode:'webaudio', state: actx ? actx.state : 'none', bufs: Object.keys(wbuf).length,
        bgm: bgmName ? { paused: !bgmSrc, t: bgmSrc ? Math.round((((actx.currentTime - bgmStartedAt) % (buf ? buf.duration : 1)) + 1) % (buf ? buf.duration : 1) * 100)/100 : 0, src: 'bgm_'+bgmName+'.m4a', dur: Math.round((buf ? buf.duration : 0)*10)/10 } : null };
    }
    return { unlocked, muted, mode:audioMode, bgm: bgmCur ? { paused: bgmCur.paused, t: Math.round(bgmCur.currentTime*100)/100, src: bgmCur.src.split('/').pop(), dur: Math.round((bgmCur.duration||0)*10)/10 } : null };
  },
  inp(o){ dbgInp = o; },
  sim(n, o){ dbgInp = Object.assign({left:false, right:false, jump:false}, o||{}); computeInput(); for(let i=0;i<(n||1);i++){ if(clearing) break; stepPhysics(FIXED); } return { dead: player.dead, x: Math.round(player.x*10)/10, y: Math.round(player.y*10)/10, vy: Math.round(player.vy), vx: Math.round(player.vx), grounded: player.grounded, g: player.gravitySign, deaths: deathsStage }; },
  pointer(id, btn, down, x, y){ if(down){ pointers.set(id, btn); } else pointers.delete(id); },
  snap(){ return { state:S.state, paused:S.paused, stage:curStageIdx, px:player&&player.x, py:player&&player.y, vx:player&&player.vx, vy:player&&player.vy,
    grounded:player&&player.grounded, dead:player&&player.dead, deaths:deathsStage, g:player&&player.gravitySign, flipA, touch: touchMode, unlocked, muted, camX:Math.round(camX), camLook:Math.round(camLook),
    revActive: player&&!!player.revActive, revFlip: player&&!!player.revFlip, revIdx: player?player.revIdx:-1, revT: player?player.revT:0, revHold: player?player.revHold:0 }; }
};

})();
