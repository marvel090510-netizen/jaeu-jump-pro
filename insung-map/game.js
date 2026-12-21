'use strict';
(function(){
/* ══════════════════════════════════════════════════════════════════
   인성맵 😈 — full-screen canvas arcade (king-bad trap platformer)
   ══════════════════════════════════════════════════════════════════ */
const cv = document.getElementById('cv');
const CTX_OPTS = { alpha: false, desynchronized: true };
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

/* ───────────────────────────── fonts ───────────────────────────── */
const F_TITLE = '"Black Han Sans","Jua","Arial Black",Impact,sans-serif';
const F_UI    = '"Jua","Pretendard",system-ui,-apple-system,sans-serif';
const F_PIX   = '"Galmuri11","Press Start 2P","Courier New",monospace';
const F_NUM   = '"Black Han Sans",Impact,"Arial Black",sans-serif';
const F_BODY  = '"Pretendard",system-ui,-apple-system,sans-serif';

/* ───────────────────────────── canvas sizing ───────────────────────────── */
let touchUI = { left:{x:0,y:0,r:44}, right:{x:0,y:0,r:44}, jump:{x:0,y:0,r:48} };
let hudBtn = { snd:{x:0,y:0,r:22}, pause:{x:0,y:0,r:22} };

function computeBtns(){
  const r = clamp(Math.min(W*0.118, H*0.135), 34, 54);
  const y0 = H - safeB - 18 - r;
  touchUI.left  = { x: 16 + r,           y: y0,        r };
  touchUI.right = { x: 16 + r*3 + 12,    y: y0,        r };
  touchUI.jump  = { x: W - 18 - r*1.12,  y: y0 - 12,   r: r*1.12 };
  const bs = clamp(Math.min(W*0.118, H*0.12), 36, 48);
  hudBtn.snd   = { x: W - 10 - safeR - bs/2,           y: 10 + safeT + bs/2, r: bs/2 };
  hudBtn.pause = { x: W - 10 - safeR - bs*1.5 - 8,     y: 10 + safeT + bs/2, r: bs/2 };
}
let safeL = 0, safeR = 0;
let _lastW = 0, _lastH = 0, _lastDPR = 0;
function resize(){
  const nw = Math.max(280, window.innerWidth || 390);
  const nh = Math.max(360, window.innerHeight || 844);
  // DPR cap 1.5 — iPhone DPR 3 @2x was 4x the fill-rate for no visible gain on this art style
  const ndpr = Math.min(1.5, window.devicePixelRatio || 1);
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

/* ───────────────────────────── audio (<audio> only: works on iPhone WKWebView) ───────────────────────────── */
const SFX_NAMES = ['ui','jump','land','bonk','trap','crumble','death','respawn','checkpoint','fake','coin','saw','gravity','launch','clear'];
const SFX_VOL = { ui:.35, jump:.42, land:.4, bonk:.5, trap:.5, crumble:.45, death:.62, respawn:.4, checkpoint:.5, fake:.5, coin:.42, saw:.45, gravity:.5, launch:.48, clear:.6 };
// Pooled <audio> elements only (created once in initAudio — never `new Audio()` per play).
// Sounds that overlap need 2 voices; single-shot ones use 1, which also halves the iOS unlock work.
const SFX_POOL = { ui:2, jump:2, land:2, trap:2, death:2, fake:2, coin:2, saw:2, launch:2, clear:2 };
// Minimum gap (ms) between two plays of the same sound — blocks machine-gun retriggers that stutter iOS audio
const SFX_GAP = { ui:30, jump:45, land:50, bonk:40, trap:50, crumble:60, death:20, respawn:60, checkpoint:60, fake:80, coin:60, saw:70, gravity:80, launch:60, clear:150 };
const SFX_LAST = {};
const SFX = {};
const BGMS = {};
let bgmCur = null, muted = false, audioReady = false, unlocked = false;
let audioClock = (typeof performance !== 'undefined' ? performance.now() : 0);

function initAudio(){
  try{
    for(const n of SFX_NAMES){
      const cnt = SFX_POOL[n] || 1;
      const list = [];
      for(let i=0;i<cnt;i++){ const a = new Audio('sfx/'+n+'.m4a'); a.preload='auto'; list.push(a); }
      SFX[n] = { i:0, list };
    }
    BGMS.main = new Audio('sfx/bgm_main.m4a'); BGMS.main.loop = true; BGMS.main.preload='auto'; BGMS.main.volume = 0.34;
    BGMS.hell = new Audio('sfx/bgm_hell.m4a'); BGMS.hell.loop = true; BGMS.hell.preload='auto'; BGMS.hell.volume = 0.36;
    muted = (readStr('insung.mute') === '1');
    audioReady = true;
  }catch(e){ audioReady = false; }
}
function sfx(name, vol){
  if(muted || !audioReady) return;
  const s = SFX[name]; if(!s) return;
  const now = audioClock;
  if(now - (SFX_LAST[name] || -1e9) < (SFX_GAP[name] || 40)) return;
  SFX_LAST[name] = now;
  const list = s.list;
  let a = null;
  for(let k=0;k<list.length;k++){
    const cand = list[(s.i + k) % list.length];
    if(cand.paused || cand.ended){ a = cand; s.i = (s.i + k + 1) % list.length; break; }
  }
  if(!a){ a = list[s.i]; s.i = (s.i + 1) % list.length; }
  try{
    if(!a.paused){ a.pause(); }
    a.currentTime = 0;
    a.volume = clamp((SFX_VOL[name]||0.45) * (vol==null?1:vol), 0, 1);
    const pr = a.play();
    if(pr && pr.catch) pr.catch(()=>{});
  }catch(e){}
}
function unlockAudio(){
  if(!audioReady) return;
  if(!unlocked){
    unlocked = true;
    for(const n of SFX_NAMES){
      for(const a of SFX[n].list){
        try{
          a.muted = true;
          const pr = a.play();
          if(pr && pr.then){ pr.then(()=>{ try{ a.pause(); a.currentTime=0; a.muted=false; }catch(e){} }).catch(()=>{ try{a.muted=false;}catch(e){} }); }
          else { a.pause(); a.currentTime = 0; a.muted = false; }
        }catch(e){ try{ a.muted=false; }catch(_){} }
      }
    }
  }
  if(bgmCur && !muted){ try{ const pr = bgmCur.play(); if(pr&&pr.catch) pr.catch(()=>{}); }catch(e){} }
}
function setBgm(which){
  if(!audioReady) return;
  const next = which ? BGMS[which] : null;
  if(bgmCur === next) return;
  if(bgmCur){ try{ bgmCur.pause(); }catch(e){} }
  bgmCur = next;
  if(bgmCur && !muted && unlocked){ try{ bgmCur.currentTime = 0; const pr = bgmCur.play(); if(pr&&pr.catch) pr.catch(()=>{}); }catch(e){} }
}
function toggleMute(){
  muted = !muted;
  writeStr('insung.mute', muted ? '1' : '0');
  if(muted){ for(const k in BGMS){ try{ BGMS[k].pause(); }catch(e){} } }
  else if(bgmCur){ try{ const pr = bgmCur.play(); if(pr&&pr.catch) pr.catch(()=>{}); }catch(e){} }
}

/* ───────────────────────────── storage (per-item keys, never written on load) ───────────────────────────── */
function readStr(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function writeStr(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
function loadStageRec(n){ try{ const o = JSON.parse(readStr('insung.s'+n) || 'null'); return (o && typeof o==='object') ? o : null; }catch(e){ return null; } }
function loadProgress(){
  const rec = [null,null,null,null,null,null];
  for(let i=1;i<=5;i++) rec[i] = loadStageRec(i);
  return { rec, totalDeaths: parseInt(readStr('insung.totalDeaths')||'0',10) || 0 };
}
function stageUnlocked(i){ return i===0 || !!(progress.rec[i] && progress.rec[i].c); }

/* ───────────────────────────── level builders ───────────────────────────── */
function G(s,x0,x1,top){ top = top||0; s.solids.push({x:x0,y:top,w:x1-x0,h:480-top,kind:'ground'}); }
function PL(s,x,y,w,kind,ex){
  const o = Object.assign({x,y,w,h:16,kind:kind||'plat'}, ex||{});
  if(o.kind==='vanish'){ o.on = o.on||1.5; o.off = o.off||0.8; o.phase = o.phase||0; o.active = true; }
  if(o.kind==='crumble'){ o.delay = o.delay||0.46; o.state='idle'; o.t=0; o.vy=0; o.y0=y; }
  if(o.kind==='hudplat'){ o.t=0; o.state='idle'; o.solid=true; o.angry=0; }
  if(o.kind==='ghost'){ o.hitT=0; }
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
  s.hazards.push({kind:'drop', x, w, h, y0: s.top-30, floor: floorY, triggerX0:trigX0, triggerX1:trigX1, warn: warn||0.5, speed: speed||1550, state:'idle', t:0, vy:0, armed:true});
}
function RISE(s,x,w,h,floorY,trigX0,trigX1,delay,upTime){
  s.hazards.push({kind:'rise', x, w, h, floor:floorY, triggerX0:trigX0, triggerX1:trigX1, delay: delay==null?0.2:delay, upTime: upTime||0.55, state:'idle', t:0});
}
function LAND(s,x,w,floorY,h,delay){
  s.hazards.push({kind:'land', x, w, h: h||66, floor:floorY, delay: delay==null?0.28:delay, state:'idle', t:0});
}
function PAD(s,x,w,surfY,ceil,lock){
  s.pads.push({ x, w, y: ceil ? surfY : surfY-16, h:16, surface:surfY, ceil:!!ceil, cd:0, pulse:0, lock:!!lock });
}
function FLAG(s,x,yBase,type,ex){
  const f = Object.assign({ x, yBase, type:type||'real', passed:false, state:'idle', t:0, hopT:0, hopFrom:null, hopTo:null, hopDur:0.26 }, ex||{});
  s.flags.push(f); return f;
}
function COIN(s,x,y){ s.coins.push({ x, y: (y==null?-52:y), r:15, used:false, spin: Math.random()*6 }); }
function SIGN(s,x,y,text,w){ s.signs.push({ x, y, text, w: w||undefined, rot:(hash(x)*0.1-0.05) }); }

const STAGES = [
/* ───────────────────────────── STAGE 1 ───────────────────────────── */
{
  n:1, name:'믿음의 발판', desc:'평범한 척하는 함정들', theme:'candy', width:5320, top:-820, bottom:440, startX:90,
  build(s){
    // A · 순진한 튜토리얼 → 투명 천장 블록 + 착지 2연타
    G(s, 0, 640);
    G(s, 790, 1010);
    G(s, 1135, 1900);
    SIGN(s, 150, 0, '← → 이동');
    SIGN(s, 420, 0, '점프: SPACE / 버튼');
    PL(s, 1060, -226, 92, 'ghost', {h:56});          // 투명 천장 블록 (밑면 -170)
    LAND(s, 1140, 78, 0, 66, 0.30);
    SIGN(s, 1260, 0, '여긴 안전 ㅎ');
    FLAG(s, 1470, 0, 'real');
    SPKG(s, 1550, 1640);
    DROP(s, 1860, 84, 66, 0, 1720, 1840, 0.50, 1550);
    // B · 무너지는 다리
    PL(s, 1930, -10, 86, 'crumble', {delay:.46});
    PL(s, 2078, -10, 86, 'crumble', {delay:.44});
    PL(s, 2226, -10, 86, 'crumble', {delay:.42});
    PL(s, 2374, -10, 86, 'crumble', {delay:.40});
    PL(s, 2522, -10, 86, 'crumble', {delay:.38});
    // C · 좁은 발판 + 2연타
    G(s, 2660, 3400);
    FLAG(s, 2770, 0, 'real');
    SPKG(s, 2990, 3080);
    DROP(s, 3290, 80, 66, 0, 3160, 3280, 0.50, 1550);
    MOVE(s, 3440, -10, 92, 3620, -10, 118);
    PL(s, 3800, -60, 62, 'plat');
    PL(s, 3910, -120, 78, 'plat');
    LAND(s, 3910, 78, -120, 66, 0.28);
    PL(s, 4040, -60, 62, 'plat');
    // D · 깃발 앞 바닥 슬라이드 배신
    G(s, 4160, 4900);
    FLAG(s, 4270, 0, 'real');
    SPKG(s, 4470, 4560);
    RISE(s, 4770, 84, 76, 0, 4740, 4860, 0.22, 0.5);
    s.solids.push({x:4900, y:0, w:240, h:18, kind:'slide', state:'idle', t:0, vy:0});
    const gf = FLAG(s, 5090, 0, 'goal'); gf.hit = [-198, 120];
    SIGN(s, 4350, 0, '깃발은 안전♡');
  }
},
/* ───────────────────────────── STAGE 2 ───────────────────────────── */
{
  n:2, name:'가짜 세이브', desc:'그 깃발은 세이브가 아니다', theme:'purple', width:6060, top:-820, bottom:440, startX:90,
  build(s){
    // A · 가짜 세이브 #1
    G(s, 0, 950);
    FLAG(s, 470, 0, 'fakeBoom');
    SPKG(s, 700, 790);
    G(s, 1080, 2000);
    FLAG(s, 1170, 0, 'real');
    RISE(s, 1400, 110, 76, 0, 1370, 1530, 0.20, 0.55);
    DROP(s, 1900, 84, 66, 0, 1760, 1880, 0.50, 1550);
    // B · HUD 데스 패널 & 유령 발판 (구덩이 2000~2380)
    PL(s, 2140, -34, 190, 'hudplat');
    PH(s, 2050, -150, 200);
    G(s, 2380, 3300);
    FLAG(s, 2470, 0, 'real');
    SPKG(s, 2620, 2710);
    FLAG(s, 2880, 0, 'fakeLaunch');
    DROP(s, 3190, 80, 66, 0, 2950, 3100, 0.50, 1550);
    // C · 상승 가시 + 2층으로 옮김 ㅋ
    G(s, 3440, 4400);
    SPKG(s, 3560, 3650);
    RISE(s, 3800, 110, 76, 0, 3770, 3940, 0.18, 0.5);
    FLAG(s, 4050, 0, 'upflag');
    PL(s, 3960, -520, 360, 'plat', {oneway:true});
    PL(s, 4400, -560, 66, 'plat', {oneway:true});
    PL(s, 4520, -500, 74, 'plat', {oneway:true});
    LAND(s, 4520, 74, -500, 66, 0.28);
    PL(s, 4640, -440, 420, 'plat', {oneway:true});
    FLAG(s, 4750, -440, 'real');
    SPKG(s, 4880, 4970, -440);
    PL(s, 5140, -380, 62, 'plat', {oneway:true});
    PL(s, 5260, -320, 62, 'plat', {oneway:true});
    // D · 최종 구간
    G(s, 5380, 6060, -260);
    FLAG(s, 5520, -260, 'fakeBoom');
    SPKG(s, 5630, 5720, -260);
    FLAG(s, 5900, -260, 'goal');
    SIGN(s, 4560, -440, '미안, 2층으로 옮김 ㅋ');
  }
},
/* ───────────────────────────── STAGE 3 ───────────────────────────── */
{
  n:3, name:'도망치는 출구', desc:'깃발이 도망친다', theme:'cavern', width:5060, top:-820, bottom:440, startX:90,
  build(s){
    // A · 동굴 입구, 낙하 천장 가시
    G(s, 0, 600);
    G(s, 740, 2150);
    SIGN(s, 130, 0, '조심히 가세요 ㅎ');
    DROP(s, 1120, 90, 70, 0, 990, 1100, 0.50, 1600);
    FLAG(s, 1310, 0, 'real');
    SPKG(s, 1500, 1590);
    DROP(s, 1840, 84, 70, 0, 1710, 1820, 0.50, 1600);
    // B · 도망치는 깃발 + 조작 반전 구간 (rev 2380~3210)
    G(s, 2290, 2560);
    G(s, 2700, 2960);
    G(s, 3100, 3640);
    s.revZones = [[2380, 3210]];
    SIGN(s, 2420, 0, '← → 바뀜 ㅋㅋ');
    SPKG(s, 2820, 2910);
    SPKG(s, 3360, 3450);
    DROP(s, 3490, 84, 70, 0, 3130, 3260, 0.50, 1600);
    FLAG(s, 2520, 0, 'flee', {pos:[[2520,0],[3120,0],[3880,-440],[4640,-440]], next:1, ground:true});
    // C · 숨겨진 상단 루트 (지그재그)
    PL(s, 3160, -100, 78, 'plat', {faint:true});
    PL(s, 3270, -215, 78, 'plat', {faint:true});
    PL(s, 3140, -335, 78, 'plat', {faint:true});
    // D · 상단 루트 + 점프 리듬 가시 발판
    PL(s, 3300, -460, 260, 'plat', {faint:true});
    PL(s, 3700, -460, 260, 'plat', {faint:true});
    FLAG(s, 3740, -460, 'real');
    // 도망치는 깃발은 U2 위 3880 으로, 그 다음 최종 4640 으로
    PL(s, 4100, -460, 90, 'plat', {faint:true});
    PL(s, 4250, -460, 80, 'plat', {faint:true});
    LAND(s, 4250, 80, -460, 66, 0.28);
    PL(s, 4400, -460, 80, 'plat', {faint:true});
    LAND(s, 4400, 80, -460, 66, 0.28);
    PL(s, 4560, -460, 210, 'plat', {faint:true});
    LAND(s, 4560, 100, -460, 66, 0.28);
  }
},
/* ───────────────────────────── STAGE 4 ───────────────────────────── */
{
  n:4, name:'중력 반전의 밤', desc:'천장이 바닥이다', theme:'night', width:5760, top:-820, bottom:440, startX:90,
  build(s){
    // A · 중력 반전 입문
    G(s, 0, 900);
    SPKG(s, 300, 380);
    PAD(s, 600, 96, 0, false);
    PL(s, 520, -330, 620, 'plat', {h:60});       // C1 밑면 -270
    PL(s, 1270, -330, 660, 'plat', {h:60});      // C2 밑면 -270
    SPK(s, 1480, -270, 80, 44, 'down');
    PAD(s, 1740, 96, -270, true);
    G(s, 1400, 2500);
    FLAG(s, 1830, 0, 'real');
    SPKG(s, 2080, 2170);
    // B · 가짜 코인 & 톱날 & 가짜 렉
    G(s, 2640, 4100);
    COIN(s, 2800, -52);
    SPKG(s, 3330, 3420);
    FLAG(s, 3520, 0, 'real');
    COIN(s, 3680, -52);
    s.lag = { x0: 3740, x1: 3810, dur: 0.9, active:false, done:false, t:0 };
    DROP(s, 3900, 90, 70, 0, 3770, 3860, 0.44, 1650);
    // C · 사라지는 발판
    PL(s, 4130, -10, 110, 'vanish', {on:1.5, off:.8, phase:0});
    PL(s, 4280, -10, 110, 'vanish', {on:1.5, off:.8, phase:1.0});
    G(s, 4430, 4960);
    FLAG(s, 4520, 0, 'real');
    SPKG(s, 4640, 4730);
    // D · 화면 뒤집힘 + 천장 출구
    PAD(s, 4860, 96, 0, false, true);
    PL(s, 4800, -330, 780, 'plat', {h:60});      // C3 밑면 -270 (4800~5580)
    SPK(s, 5150, -270, 84, 44, 'down');
    s.flipZone = [4930, 5760];
    const gf = FLAG(s, 5480, -270, 'goal'); gf.hit = [-314, 118]; gf.ceil = true;
    SIGN(s, 5000, -270, '화면 뒤집힘 ㅋ');
  }
},
/* ───────────────────────────── STAGE 5 ───────────────────────────── */
{
  n:5, name:'최종 인성 시험', desc:'도망쳐도 톱날은 따라온다', theme:'hell', width:6300, top:-820, bottom:440, startX:90,
  build(s){
    s.chaser = { startX: 430, speed: 205 };
    // A
    G(s, 0, 1200);
    SIGN(s, 120, 0, '최종 인성 시험 ♥');
    SPKG(s, 560, 650);
    FLAG(s, 800, 0, 'real');
    FLAG(s, 1030, 0, 'fakeBoom');
    PL(s, 1230, -10, 100, 'crumble', {delay:.42});
    PL(s, 1360, -10, 100, 'crumble', {delay:.42});
    PL(s, 1490, -10, 100, 'crumble', {delay:.42});
    // B
    G(s, 1620, 2900);
    RISE(s, 1760, 110, 76, 0, 1730, 1890, 0.18, 0.5);
    FLAG(s, 2000, 0, 'real');
    SPKG(s, 2450, 2540);
    DROP(s, 2790, 74, 70, 0, 2660, 2770, 0.46, 1650);
    // 사라지는 발판 구덩이 (2900~3420)
    PL(s, 2930, -10, 110, 'vanish', {on:1.25, off:.65, phase:0});
    PL(s, 3080, -20, 110, 'vanish', {on:1.25, off:.65, phase:0.45});
    PL(s, 3230, -10, 110, 'vanish', {on:1.25, off:.65, phase:0});
    // C · 조작 반전 + 역발사
    G(s, 3420, 3700);
    FLAG(s, 3500, 0, 'real');
    s.revZones = [[3560, 4140]];
    SIGN(s, 3570, 0, '또 바뀜 ㅋ');
    PL(s, 3840, -20, 84, 'plat');
    G(s, 4064, 4400);
    FLAG(s, 4230, 0, 'fakeLaunch');
    // D · 가짜 STAGE CLEAR
    G(s, 4540, 6300);
    FLAG(s, 4900, 0, 'fakeGoal');
    SIGN(s, 4620, 0, '거의 다 왔다!');
  }
},
];

/* ────────── level build helpers (iframe-free, run per stage start) ────────── */
function buildStageData(def){
  const s = Object.assign({}, def, { solids:[], hazards:[], pads:[], flags:[], coins:[], signs:[], phantoms:[], saws:[], pending:[], parts:[], tips:[] });
  def.build(s);
  for(const o of s.solids){ if(o.kind === 'slide'){ o.x0 = o.x; o.y0 = o.y; } }
  s.fc = { active:false, phase:'', t:0, x:0 };
  return s;
}

/* ══════════════════════════════════════════════════════════════════
   GAME STATE
   ══════════════════════════════════════════════════════════════════ */
const S = { state:'title', paused:false, t:0, sceneT:0, mode:'clear' };
let progress = loadProgress();
let curStageIdx = 0;
let stData = null;
let player = null;
let respawn = { x:90, yBase:0 };
let deathsStage = 0, stageTime = 0, levelT = 0, deadT = 0;
let taunt = null, tauntT = -1, deathPop = 0;
let hitstop = 0, shake = 0, flashRed = 0, flashCol = null;
let clearing = false, clearT = 0, clearRec = null;
let lag = null, fc = null;
let acc = 0;
let camX = 0, camY = -190;
let flipA = 0, tiltA = 0, tiltVel = 0, tiltPulse = 0, flipLocked = false;
let bgmHintShown = false;
let pressId = null, pressT = 0;
let toast = null, toastT = 0;
let keyHintT = 0;

const FIXED = 1/120;
const GRAV = 2100, RUN = 330, ACC = 3400, AIR_ACC = 2400, FRIC = 3800, AIR_FRIC = 700;
const JUMP = 860, JUMP_CUT = 420, MAXFALL = 1180, COYOTE = 0.1, BUFFER = 0.12;
const PW = 30, PHt = 40;

const TAUNTS_GEN = [
  '이걸 속네 ㅋ', '침착해... 폰 던지지 마', '깃발은 장식이야', '한 번 더? ㅋㅋ',
  '인성 테스트 통과 중 ♡', '방금 뭐였지? ㅋ', '또 속았네 ㅋㅋ', '픽클이 웃고 있다',
  '눈 감고도 되나? ㅋ', '후다닥 다시 가자 ㅋ', '이게 인성맵이지 ㅋㅋ', '아깝다 ㅋ 한 번 더'
];
const TAUNTS_CAUSE = {
  fall: ['바닥이 배신함 ㅋ', '봐, 거기 바닥 없잖아 ㅋ', '중력은 원래 배신자야'],
  spike: ['가시는 아프다 ㅋ', '눈 뜨고 걸어 ㅋ', '가시랑 친해졌네 ㅋ'],
  bonk: ['천장에 뭐가 있었네 ㅋ', '머리 조심 ㅎㅎ', '투명 블록 ㅋㅋ'],
  fakeBoom: ['그건 세이브가 아니야 ㅋㅋ', '폭발하는 깃발도 있냐고 ㅋ', '세이브된 줄 알았지? ㅋ'],
  fakeLaunch: ['역발사 ㅋㅋㅋ', '날아가라 얍!', '뒤로 가라고 ㅋㅋ'],
  rise: ['발밑을 조심해 ㅋ', '바닥이랑 친하지 마'],
  land: ['발판이 뜨겁다 ㅋ', '계속 뛰어 ㅋㅋ'],
  drop: ['천장에서 뭐가 떨어진다 ㅋ', '머리 위 조심 ㅎ'],
  saw: ['톱날은 인성이 없다', '톱날한테 따라잡혔다 ㅋㅋ', '톱날아 너무해'],
  fakecoin: ['동전 줍지 말랬잖아 ㅋ', '공짜는 없어 ㅋ'],
  fakeclear: ['클리어라며 ㅋㅋㅋㅋ', '1초 만에 또 속았네 ㅋ', '진짜 클리어는 다음에 ㅋ'],
  void: ['중력에 실려 우주로 ㅋ', '하늘로 날아갔다 ㅋ'],
  slide: ['깃발은 장식이야', '바닥이 먼저 갔다 ㅋ']
};

function pickTaunt(cause){
  const arr = TAUNTS_CAUSE[cause];
  if(arr && Math.random() < 0.72) return arr[(Math.random()*arr.length)|0];
  return TAUNTS_GEN[(Math.random()*TAUNTS_GEN.length)|0];
}

/* ───────────────────────────── particles / tips ───────────────────────────── */
function addPart(p){ if(stData && stData.parts.length < 420) stData.parts.push(p); }
function burstDust(x,y,n,dir){
  for(let i=0;i<(n||5);i++){
    addPart({ x:x+(Math.random()-.5)*10, y:y+(Math.random()-.5)*4, vx:(Math.random()-.5)*80+(dir||0)*40, vy:-Math.random()*90-10,
      life:0.42+Math.random()*0.25, max:0.6, size:3+Math.random()*5, col:'rgba(255,255,255,.75)', kind:'dot', grav:-30, drag:2.2 });
  }
}
function burstSparks(x,y,n,col){
  for(let i=0;i<(n||8);i++){
    const a = Math.random()*TAU, sp = 120+Math.random()*260;
    addPart({ x, y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp-60, life:0.32+Math.random()*0.3, max:0.6, size:2.5+Math.random()*2.5,
      col: col||'#ffe066', kind:'dot', grav:700, drag:1.0 });
  }
}
function burstRing(x,y,col,r){
  addPart({ x, y, vx:0, vy:0, life:0.36, max:0.36, size:r||26, col:col||'#ffffff', kind:'ring', grav:0, drag:0 });
}
function burstDebris(x,y){
  const cols = ['#ff8a5c','#ff5d5d','#d6335a','#ffd166','#ffffff','#ffe9c9','#2b1220'];
  for(let i=0;i<16;i++){
    const a = Math.random()*TAU, sp = 120+Math.random()*360;
    addPart({ x:x+(Math.random()-.5)*12, y:y+(Math.random()-.5)*16, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp-220,
      life:0.55+Math.random()*0.35, max:0.9, size:4+Math.random()*6, col:cols[(Math.random()*cols.length)|0], kind:'sq',
      grav:1700, drag:0.6, rot:Math.random()*6, vr:(Math.random()-.5)*18 });
  }
  burstRing(x,y,'#ff6b6b',30);
}
function burstText(x,y,text,col,size){
  if(!stData) return;
  stData.tips.push({ x, y, text, col: col||'#ffffff', t:0, dur:1.0, size: size||18 });
}
function addShake(v){ shake = Math.max(shake, v); }

/* ───────────────────────────── player ───────────────────────────── */
function makePlayer(x, yBase){
  return { x, y: yBase-PHt, w:PW, h:PHt, vx:0, vy:0, grounded:false, ground:null, coyote:0, buffer:0,
    jumping:false, jumpHeld:false, facing:1, gravitySign:1, flipCd:0, dead:false, squash:0, squashV:0,
    blinkT: 2.0, blink:0, invuln:0.2, mood:'smile', runT:0 };
}

/* ───────────────────────────── stage lifecycle ───────────────────────────── */
function startStage(i){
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
  camX = camClampX(player.x + player.w/2 + 70);
  camY = camClampY(player.y + player.h/2 - 0.06*visH);
  S.state = 'play'; S.paused = false; S.sceneT = 0;
  keyHintT = (curStageIdx === 0) ? 7 : 0;
  setBgm(def.n === 5 ? 'hell' : 'main');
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
  p.dead = false; p.x = respawn.x; p.y = respawn.yBase - p.h; p.vx = 0; p.vy = 0;
  p.grounded = false; p.ground = null; p.coyote = 0; p.buffer = 0; p.jumping = false;
  p.gravitySign = 1; p.flipCd = 0; p.facing = 1; p.invuln = 0.25; p.squash = 0.35; p.squashV = 0; p.mood = 'smile';
  deadT = 0;
  camX = camClampX(p.x + p.w/2 + 60);
  camY = camClampY(p.y + p.h/2 - 0.06*visH);
  flipA = 0; tiltA = 0; flipLocked = false;
}
function p_respawnFx(){
  sfx('respawn');
  burstRing(player.x+15, player.y+20, '#7df9ff', 28);
  burstDust(player.x+15, player.y+40, 6, 0);
}
function respawnPlayer(){
  resetDynamics();
  placeAtRespawn();
  p_respawnFx();
}
function resetDynamics(){
  const s = stData, p = player;
  for(const o of s.solids){
    if(o.kind==='crumble'){ o.state='idle'; o.t=0; o.vy=0; o.y=o.y0; }
    else if(o.kind==='vanish'){ o.active = true; }
    else if(o.kind==='slide'){ o.state='idle'; o.t=0; o.vy=0; o.x=o.x0||o.x; o.y=o.y0||0; }
    else if(o.kind==='hudplat'){ o.state='idle'; o.t=0; o.solid=true; o.angry=0; }
    else if(o.kind==='ghost'){ o.hitT=0; }
  }
  for(const h of s.hazards){
    if(h.kind==='drop'){ if(h.dynamic){ h.state='done'; } else { h.state='idle'; h.t=0; h.vy=0; h.armed=true; } }
    else if(h.kind==='rise' || h.kind==='land'){ h.state='idle'; h.t=0; }
  }
  for(const f of s.flags){
    if(f.type==='fakeBoom' || f.type==='fakeLaunch' || f.type==='upflag' || f.type==='fakeGoal'){ f.state='idle'; f.t=0; }
    if(f.type==='flee'){ f.x = f.pos[0][0]; f.yBase = f.pos[0][1]; f.next = 1; f.hopT = 0; f.hopTo=null; f.state='idle'; }
  }
  for(const c of s.coins){ c.used = false; }
  for(const pd of s.pads){ pd.cd = 0; pd.pulse = 0; }
  s.saws.length = 0; s.pending.length = 0;
  if(s.chaser){ s.chaser.x = Math.min(s.chaser.x, respawn.x - 780); s.chaser.started = false; s.chaser.spin = 0; s.chaser.y = -34; const gy = groundTopAt(s.chaser.x); if(gy!==null) s.chaser.y = gy - 34; }
  if(lag){ lag.active = false; lag.done = false; lag.t = 0; }
  fc.active = false; fc.phase=''; fc.t = 0;
  clearing = false;
}

function groundTopAt(x){
  const s = stData;
  for(const o of s.solids){
    if(o.kind!=='ground' && o.kind!=='plat' && o.kind!=='slide') continue;
    if(x >= o.x && x <= o.x+o.w) return o.y;
  }
  return null;
}
function solidActive(o){
  switch(o.kind){
    case 'crumble': return o.state==='idle' || o.state==='shake';
    case 'vanish': return !!o.active;
    case 'slide': return o.state==='idle';
    case 'hudplat': return !!o.solid;
    default: return true;
  }
}

/* ───────────────────────────── kill / respawn ───────────────────────────── */
function kill(cause){
  const p = player;
  if(!p || p.dead || clearing || S.state !== 'play') return;
  if(p.flipCd > 0.3) return; // tiny grace right after gravity flip
  p.dead = true; deadT = 0;
  deathsStage++;
  deathPop = 1;
  hitstop = 0.085;
  shake = Math.max(shake, 15);
  flashRed = 1;
  taunt = pickTaunt(cause); tauntT = 0;
  sfx('death');
  burstDebris(p.x+p.w/2, p.y+p.h/2);
  if(cause==='fakeBoom'){ sfx('fake'); }
  // reset trap states that triggered this life quickly (dynamics reset on respawn)
}

/* ───────────────────────────── input ───────────────────────────── */
const keys = new Set();
let touchMode = false;
const pointers = new Map(); // pointerId -> 'left'|'right'|'jump'
let mouseJump = false;
let prevJumpDown = false;
const input = { left:false, right:false, jump:false };

let dbgInp = null;
function computeInput(){
  if(dbgInp){ input.left = !!dbgInp.left; input.right = !!dbgInp.right; input.jump = !!dbgInp.jump; return; }
  let l=false, r=false, j=false;
  if(keys.has('ArrowLeft') || keys.has('KeyA')) l = true;
  if(keys.has('ArrowRight') || keys.has('KeyD')) r = true;
  if(keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW')) j = true;
  for(const v of pointers.values()){ if(v==='left') l=true; else if(v==='right') r=true; else if(v==='jump') j=true; }
  if(mouseJump) j = true;
  input.left = l; input.right = r; input.jump = j;
}
function hitTouch(x,y){
  const hit=(c,k)=> Math.hypot(x-c.x, y-c.y) <= c.r + 10;
  if(hit(touchUI.jump,'jump')) return 'jump';
  if(hit(touchUI.left,'left')) return 'left';
  if(hit(touchUI.right,'right')) return 'right';
  return null;
}

function onKeyDown(e){
  const c = e.code;
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(c)) e.preventDefault();
  unlockAudio();
  if(!e.repeat){
    if(S.state==='title'){
      if(c==='Enter' || c==='Space'){ sfx('ui'); doAction('start'); return; }
    } else if(S.state==='select'){
      if(c==='Escape'){ doAction('back'); return; }
      if(c>='Digit1' && c<='Digit5'){ doAction('stage:'+((+c.slice(5))-1)); return; }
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
  if(e.pointerType==='touch') touchMode = true;
  const x = e.clientX, y = e.clientY;
  if(Math.hypot(x-hudBtn.snd.x, y-hudBtn.snd.y) <= hudBtn.snd.r + 6){ sfx('ui'); toggleMute(); return; }
  if(Math.hypot(x-hudBtn.pause.x, y-hudBtn.pause.y) <= hudBtn.pause.r + 6){ sfx('ui'); S.paused = true; return; }
  if(touchMode){
    const hit = hitTouch(x,y);
    if(hit){
      pointers.set(e.pointerId, hit);
      if(hit === 'jump' && player && !player.dead) player.buffer = BUFFER;
      try{ cv.setPointerCapture(e.pointerId); }catch(_){}
    }
  } else if(e.pointerType==='mouse' && e.button===0){
    mouseJump = true;
    if(player && !player.dead) player.buffer = BUFFER;
  }
}
function onPointerMove(e){
  if(!touchMode || !pointers.has(e.pointerId)) return;
  const cur = pointers.get(e.pointerId);
  if(cur === 'jump') return;
  const hit = hitTouch(e.clientX, e.clientY);
  if(hit === 'left' || hit === 'right') pointers.set(e.pointerId, hit);
  else if(hit === null) pointers.set(e.pointerId, 'none');
}
function onPointerUp(e){
  pointers.delete(e.pointerId);
  if(e.pointerType === 'mouse') mouseJump = false;
}

/* ══════════════════════════════════════════════════════════════════
   UPDATE
   ══════════════════════════════════════════════════════════════════ */
function inRevZone(p){
  const s = stData; if(!s.revZones) return false;
  const cx = p.x + p.w/2;
  for(const z of s.revZones){ if(cx >= z[0] && cx <= z[1]) return true; }
  return false;
}

function updateDynamics(dt){
  const s = stData, p = player, t = levelT;
  for(const o of s.solids){
    if(o.kind === 'move'){
      o.t += dt;
      const u = (o.t*o.speed + (o.phase||0)) % (2*o.L);
      const k = (u < o.L ? u : 2*o.L - u) / o.L;
      const nx = o.ax + (o.bx-o.ax)*k, ny = o.ay + (o.by-o.ay)*k;
      o.dx = nx - o.x; o.dy = ny - o.y; o.x = nx; o.y = ny;
    } else if(o.kind === 'vanish'){
      o.active = ((t + o.phase) % (o.on + o.off)) < o.on;
    } else if(o.kind === 'crumble'){
      if(o.state === 'shake'){
        o.t += dt;
        if(o.t >= o.delay){ o.state = 'fall'; o.vy = 0; o.t = 0; }
      } else if(o.state === 'fall'){
        o.t += dt; o.vy += 2500*dt; o.y += o.vy*dt;
        if(o.y > s.bottom + 160) o.state = 'gone';
      }
    } else if(o.kind === 'slide'){
      if(o.state === 'go'){
        o.t += dt;
        if(o.t < 0.14){ o.x += 1450*dt; }
        else { o.vy += 2800*dt; o.x += 560*dt; o.y += o.vy*dt; if(o.y > s.bottom + 200) o.state = 'gone'; }
      }
    } else if(o.kind === 'hudplat'){
      if(o.state === 'shake'){
        o.t += dt;
        if(o.t >= 0.86 && !p.dead){
          o.state = 'tired'; o.t = 0; o.solid = false;
          p.vy = -920; p.vx = (p.x + p.w/2 < o.x + o.w/2 ? -1 : 1) * 240;
          p.grounded = false; p.ground = null; p.jumping = false; p.coyote = 0;
          sfx('launch'); addShake(10);
          burstText(o.x + o.w/2, o.y - 26, '무거워!! 으악!', '#ffd166', 20);
          burstSparks(o.x + o.w/2, o.y, 14, '#ff8a5c');
        }
      } else if(o.state === 'tired'){
        o.t += dt;
        if(o.t >= 1.1){ o.state = 'idle'; o.t = 0; o.solid = true; o.angry = 0; }
      }
    } else if(o.kind === 'ghost'){
      if(o.hitT > 0) o.hitT -= dt;
    }
  }
  for(const pd of s.pads){ if(pd.cd > 0) pd.cd -= dt; if(pd.pulse > 0) pd.pulse -= dt*2.4; }

  for(const h of s.hazards){
    if(h.kind === 'drop'){
      if(h.state === 'idle'){
        if(h.armed && !p.dead && p.x + p.w > h.triggerX0 && p.x < h.triggerX1 && Math.abs((p.y+p.h) - h.floor) < 430){
          h.state = 'warn'; h.t = 0; h.armed = false; sfx('trap', 0.7);
        }
      } else if(h.state === 'warn'){
        h.t += dt;
        if(h.t >= h.warn){ h.state = 'fall'; h.t = 0; h.vy = 0; h.y = h.y0; }
      } else if(h.state === 'fall'){
        h.t += dt; h.vy += 4200*dt;
        h.y += Math.max(h.speed, h.vy) * dt;
        if(h.y + h.h >= h.floor){
          h.y = h.floor - h.h; h.state = 'land'; h.t = 0;
          addShake(6); sfx('trap', 1.0);
          burstDust(h.x + h.w/2, h.floor, 8, 0);
          burstSparks(h.x + h.w/2, h.floor - 6, 8, '#ffb066');
        }
      } else if(h.state === 'land'){
        h.t += dt;
        if(h.t >= (h.dynamic ? 0.75 : 0.9)){ h.state = 'retract'; h.t = 0; }
      } else if(h.state === 'retract'){
        h.t += dt; h.y -= 2800*dt;
        if(h.y + h.h <= h.y0 + h.h){ h.state = h.dynamic ? 'done' : 'done'; }
      }
    } else if(h.kind === 'rise'){
      if(h.state === 'idle'){
        if(!p.dead && p.x + p.w > h.triggerX0 && p.x < h.triggerX1 && Math.abs((p.y+p.h) - h.floor) < 130){
          h.state = 'warn'; h.t = 0; sfx('trap', 0.7);
        }
      } else if(h.state === 'warn'){
        h.t += dt; if(h.t >= h.delay){ h.state = 'up'; h.t = 0; sfx('trap'); }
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
        }
      } else if(h.state === 'warn'){
        h.t += dt; if(h.t >= h.delay){ h.state = 'up'; h.t = 0; sfx('trap'); }
      } else if(h.state === 'up'){
        h.t += dt; if(h.t >= 0.5){ h.state = 'down'; h.t = 0; }
      } else if(h.state === 'down'){
        h.t += dt; if(h.t >= 0.14){ h.state = 'cool'; h.t = 0; }
      } else if(h.state === 'cool'){
        h.t += dt; if(h.t >= 0.3){ h.state = 'idle'; h.t = 0; }
      }
    }
  }

  // fake flags (boom fuse / flee hops)
  for(const f of s.flags){
    if(f.type === 'fakeBoom' && f.state === 'fuse'){
      f.t += dt;
      if(f.t >= 0.22){
        f.state = 'gone';
        sfx('fake'); addShake(12);
        burstSparks(f.x+8, f.yBase-60, 26, '#ff5d5d');
        burstRing(f.x+8, f.yBase-60, '#ff8a5c', 46);
        burstDebris(f.x+8, f.yBase-50);
        if(!p.dead && Math.hypot(p.x+p.w/2 - (f.x+8), p.y+p.h/2 - (f.yBase-46)) < 104) kill('fakeBoom');
      }
    } else if(f.type === 'flee'){
      if(f.hopTo){
        f.hopT += dt / f.hopDur;
        const k = Math.min(1, f.hopT);
        f.x = lerp(f.hopFrom[0], f.hopTo[0], k);
        const arc = Math.sin(k*Math.PI) * Math.min(90, Math.abs(f.hopTo[0]-f.hopFrom[0])*0.35 + Math.abs(f.hopTo[1]-f.hopFrom[1])*0.09);
        f.yBase = lerp(f.hopFrom[1], f.hopTo[1], k) - arc;
        if(k >= 1){ f.hopTo = null; f.hopT = 0; }
      } else if(!p.dead && f.next < f.pos.length){
        const cx = p.x + p.w/2;
        if(Math.abs(cx - f.x) < 330){
          f.hopFrom = [f.x, f.yBase]; f.hopTo = f.pos[f.next]; f.next++; f.hopT = 0;
          f.hopDur = (Math.abs(f.hopTo[1]-f.hopFrom[1]) > 100) ? 0.62 : 0.24;
          sfx('launch', 0.8);
          burstDust(f.x, f.yBase, 6, 0);
          burstText(f.x, f.yBase-120, f.next>=f.pos.length ? '잡을 수 있으면 잡아봐 ㅋ' : 'ㅌㅌ', '#ffe066', 17);
        }
      }
    }
  }

  // saws
  for(let i=s.saws.length-1;i>=0;i--){
    const sw = s.saws[i];
    sw.x += sw.vx*dt; sw.y += sw.vy*dt; sw.life -= dt; sw.spin += dt*22;
    if(sw.life <= 0 || sw.x < camX - visW || sw.x > camX + visW*1.6 + 400 || sw.y < s.top - 100 || sw.y > s.bottom + 100) s.saws.splice(i,1);
  }
  for(let i=s.pending.length-1;i>=0;i--){
    const q = s.pending[i]; q.t -= dt;
    if(q.t <= 0){ s.saws.push({ x:q.x, y:q.y, r:26, vx:q.vx, vy:0, life:3.2, spin:Math.random()*6 }); sfx('saw', 0.7); s.pending.splice(i,1); }
  }
  // chaser saw (stage 5)
  if(s.chaser){
    const c = s.chaser;
    if(!p.dead && !fc.active && !clearing && p.x > c.startX) c.started = true;
    if(c.started && !p.dead && !fc.active && !clearing){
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
  levelT += dt;
  updateDynamics(dt);

  // jump edge detection (buffer)
  const jumpDown = input.jump;
  if(jumpDown && !prevJumpDown && !p.dead) p.buffer = BUFFER;
  prevJumpDown = jumpDown;
  p.jumpHeld = jumpDown;

  const g = p.gravitySign;
  if(p.buffer > 0) p.buffer -= dt;
  if(p.coyote > 0) p.coyote -= dt;
  if(p.invuln > 0) p.invuln -= dt;
  if(p.flipCd > 0) p.flipCd -= dt;

  // horizontal input
  let ix = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const reversed = inRevZone(p);
  if(reversed) ix = -ix;
  if(p.dead) ix = 0;

  const acc = p.grounded ? ACC : AIR_ACC;
  if(ix !== 0){
    p.vx = approach(p.vx, ix*RUN, acc*dt);
    p.facing = ix > 0 ? 1 : -1;
    if(p.grounded && Math.random() < dt*14) burstDust(p.x + p.w/2 - p.facing*10, p.y + (g>0 ? p.h : 0), 1, -p.facing);
  } else {
    p.vx = approach(p.vx, 0, (p.grounded ? FRIC : AIR_FRIC)*dt);
  }

  // jump
  if(p.buffer > 0 && p.coyote > 0 && !p.dead){
    p.vy = -JUMP*g; p.buffer = 0; p.coyote = 0; p.grounded = false; p.ground = null;
    p.jumping = true; p.squash = -0.3; p.squashV = 0;
    sfx('jump', Math.abs(p.vx) > 40 ? 1 : 0.85);
    burstDust(p.x + p.w/2, p.y + (g>0 ? p.h : 0), 5, 0);
  }
  if(p.jumping && !p.jumpHeld && p.vy*g < -JUMP_CUT){ p.vy = -JUMP_CUT*g; p.jumping = false; }
  if(p.vy*g >= 0) p.jumping = false;

  // gravity
  p.vy += GRAV*g*dt;
  if(p.vy*g > MAXFALL) p.vy = MAXFALL*g;

  // carried by moving platform
  if(p.grounded && p.ground && p.ground.kind === 'move'){ p.x += p.ground.dx; p.y += p.ground.dy; }

  // ---- X move & collide
  p.x += p.vx*dt;
  for(const o of s.solids){
    if(!solidActive(o) || o.oneway) continue;
    if(!ov(p,o)) continue;
    const pcx = p.x + p.w/2, ocx = o.x + o.w/2;
    if(p.vx > 0 || (p.vx === 0 && pcx < ocx)){ p.x = o.x - p.w; }
    else { p.x = o.x + o.w; }
    p.vx = 0;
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
    if(!solidActive(o)) continue;
    if(o.oneway && p.vy < 0) continue;
    if(!ov(p,o)) continue;
    if(p.vy > 0){
      p.y = o.y - p.h;
      if(g > 0){ p.grounded = true; p.ground = o; }
      p.vy = 0;
    } else if(p.vy < 0){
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
  if(p.grounded){
    p.coyote = COYOTE;
    if(!wasGrounded && vyBefore*g > 430){
      p.squash = 0.32; p.squashV = 0;
      sfx('land', clamp(vyBefore/1100, 0.5, 1));
      burstDust(p.x + p.w/2, p.y + (g>0 ? p.h : 0), 5, 0);
      if(vyBefore*g > 900) addShake(3);
    }
    // special grounds
    if(p.ground){
      const o = p.ground;
      if(o.kind === 'crumble' && o.state === 'idle'){ o.state = 'shake'; o.t = 0; sfx('crumble', 0.8); }
      if(o.kind === 'hudplat' && o.state === 'idle'){ o.state = 'shake'; o.t = 0; sfx('trap', 0.7); }
      if(o.kind === 'slide' && o.state === 'idle'){
        o.state = 'go'; o.t = 0; o.vy = 0;
        sfx('launch', 0.9); addShake(9);
        burstText(o.x + o.w/2, o.y - 20, '바닥이 도망간다 ㅋ', '#ffe066', 18);
        burstDust(o.x + o.w/2, o.y, 10, 0);
      }
    }
  } else if(wasGrounded && prevGround && prevGround.kind === 'ghost'){}

  // squash spring
  p.squashV += (-p.squash*260 - p.squashV*20) * dt;
  p.squash = clamp(p.squash + p.squashV*dt, -0.42, 0.45);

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

  // ---- hazards collision
  if(!p.dead && !clearing){
    _hr.x = p.x+3; _hr.y = p.y+3; _hr.w = p.w-6; _hr.h = p.h-6;
    _pr.x = p.x; _pr.y = p.y; _pr.w = p.w; _pr.h = p.h;
    for(const h of s.hazards){
      let rect = null;
      if(h.kind === 'spike'){ rect = h; }
      else if(h.kind === 'drop'){
        if(h.state === 'fall' || h.state === 'land'){ _hz.x = h.x; _hz.y = h.y; _hz.w = h.w; _hz.h = h.h; rect = _hz; }
      } else if(h.kind === 'rise' || h.kind === 'land'){
        if(h.state === 'up' && h.t > 0.035){
          const prog = Math.min(1, h.t/0.05);
          _hz.x = h.x; _hz.y = h.floor - h.h*prog; _hz.w = h.w; _hz.h = h.h*prog; rect = _hz;
        }
      }
      if(rect && ov(_hr, rect)){
        const cause = (h.kind === 'drop') ? 'drop' : (h.kind === 'rise') ? 'rise' : (h.kind === 'land') ? 'land' : 'spike';
        kill(cause); return;
      }
    }
    // saws
    for(const sw of s.saws){
      if(distPointRect(sw.x, sw.y, _pr) < sw.r - 4){ kill('saw'); return; }
    }
    // chaser
    if(s.chaser && s.chaser.started){
      const c = s.chaser;
      if(distPointRect(c.x, c.y, _pr) < 40){ kill('saw'); return; }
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
        burstRing(p.x+p.w/2, p.y+p.h/2, '#c77dff', 40);
        burstSparks(p.x+p.w/2, p.y+p.h/2, 12, '#c77dff');
        burstText(p.x+p.w/2, p.y-14, p.gravitySign<0 ? '중력 반전!' : '원래대로!', '#c77dff', 18);
        break;
      }
    }
  }

  // ---- coins (fake)
  if(!p.dead && !clearing){
    for(const c of s.coins){
      if(c.used) continue;
      _coinR.x = c.x - 18; _coinR.y = c.y - 18;
      if(ov(p, _coinR)){
        c.used = true; c.spin = 0;
        sfx('coin');
        burstText(c.x, c.y-24, '동전 획득!', '#ffd23f', 17);
        burstSparks(c.x, c.y, 8, '#ffd23f');
        s.saws.push({ x: p.x + 600, y: p.y + p.h*0.75, r:26, vx:-880, vy:0, life:3.2, spin:0 });
        s.pending.push({ t:0.34, x: p.x + 640, y: p.y + p.h*0.75, vx:-940 });
        sfx('saw', 0.75);
      }
    }
  }

  // ---- flags
  if(!p.dead && !clearing){
    for(const f of s.flags){
      if(f.state === 'gone' || f.state === 'spent' || f.state === 'fuse') continue;
      const fr = flagRect(f);
      if(!ov(p, fr)) continue;
      if(f.type === 'real'){
        if(!f.passed){
          f.passed = true; f.state = 'lit';
          respawn = { x: f.x - 14, yBase: f.yBase };
          sfx('checkpoint'); addShake(4);
          burstRing(f.x, f.yBase-60, '#7df9ff', 44);
          burstSparks(f.x, f.yBase-70, 14, '#7df9ff');
          burstText(f.x, f.yBase-116, '세이브!', '#7df9ff', 20);
        }
      } else if(f.type === 'goal'){
        beginClear(); return;
      } else if(f.type === 'fakeGoal'){
        startFakeClear(); return;
      } else if(f.type === 'fakeBoom'){
        f.state = 'fuse'; f.t = 0; sfx('trap');
        burstText(f.x, f.yBase-118, '세이브...?', '#ff8a8a', 18);
      } else if(f.type === 'fakeLaunch'){
        f.state = 'spent';
        p.vx = -p.facing * 1150; p.vy = -790; p.grounded = false; p.ground = null; p.coyote = 0; p.jumping = false;
        p.squash = -0.3; p.squashV = 0;
        sfx('launch'); addShake(10);
        burstRing(f.x, f.yBase-50, '#ff8fab', 40);
        burstText(p.x+p.w/2, p.y-18, '역발사!!', '#ff8fab', 22);
      } else if(f.type === 'upflag'){
        f.state = 'spent';
        sfx('checkpoint', 0.9); sfx('launch');
        p.vx = 0; p.vy = -1660; p.grounded = false; p.ground = null; p.coyote = 0; p.jumping = false; p.facing = 1;
        p.squash = -0.35; p.squashV = 0;
        addShake(8);
        burstRing(f.x, f.yBase-50, '#ffe066', 44);
        burstText(f.x+10, f.yBase-130, '미안, 2층으로 옮김 ㅋ', '#ffe066', 22);
        toast = { text:'세이브 완료... 라고 할 뻔 ㅋ', t:1.6 };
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
        s.hazards.push({ kind:'drop', x: fc.x, y: s.top-30, w:92, h:78, y0: s.top-30, floor:0, state:'fall', t:0, vy:0, armed:false, speed:1700, dynamic:true });
        fc.phase = 'drop'; fc.t = 0; sfx('trap'); addShake(11);
      }
    } else if(fc.phase === 'drop'){
      if(fc.t >= 0.95){
        fc.phase = 'real'; fc.t = 0;
        sfx('clear'); spawnScreenConfetti(70);
        burstSparks(p.x+p.w/2, p.y+10, 16, '#ffd23f');
      }
    } else if(fc.phase === 'real'){
      if(fc.t >= 0.95){ fc.active = false; beginClear(); }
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
  S.mode = (n === 5) ? 'final' : 'clear';
  burstRing(player.x+player.w/2, player.y+player.h/2, '#ffd23f', 60);
  burstSparks(player.x+player.w/2, player.y+player.h/2, 22, '#ffd23f');
}

function startFakeClear(){
  if(fc.active || clearing) return;
  fc.active = true; fc.phase = 'banner'; fc.t = 0;
  fc.x = clamp(player.x + player.w/2 - 46, 0, stData.width - 92);
  sfx('clear'); addShake(6); spawnScreenConfetti(80);
  stData.saws.length = 0; stData.pending.length = 0;
}

/* ───────────────────────────── FX (parts / tips / screen confetti) ───────────────────────────── */
let sconf = [];
function spawnScreenConfetti(n){
  const cols = ['#ffd23f','#ff5d5d','#4ee1ff','#8be86b','#c77dff','#ff9f43','#ffffff'];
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
  const tx = camClampX(p.x + p.w/2 + (p.dead ? 0 : p.facing*36));
  const ty = camClampY(p.y + p.h/2 - 0.06*visH);
  const k = 1 - Math.exp(-dt * (p.dead ? 2.5 : 8));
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
    if(p.dead){ deadT += dt; if(deadT >= 0.45) respawnPlayer(); }
    return;
  }
  if(clearing){
    clearT += dt;
    if(clearT >= 0.95){ S.state = (S.mode === 'final') ? 'final' : 'clear'; S.sceneT = 0; if(S.mode === 'final') setBgm('main'); }
    return;
  }
  if(lag && lag.active){
    lag.t += dt;
    if(lag.t >= lag.dur){
      lag.active = false; lag.done = true;
      sfx('trap'); addShake(9);
      burstText(p.x+p.w/2, p.y-26, 'ㅋㅋㅋ 렉 아님', '#ffd166', 20);
    }
    return;
  }
  if(p.dead){
    deadT += dt;
    if(deadT >= 0.45) respawnPlayer();
    return;
  }
  stageTime += dt;
  acc += dt; let n = 0;
  while(acc >= FIXED && n < 6 && !p.dead && !clearing && S.state === 'play'){
    stepPhysics(FIXED); acc -= FIXED; n++;
  }
  if(p.dead || clearing || n >= 6) acc = 0;
  postStep(dt);
  updateCamera(dt);
  const pf = (flipLocked || (s.flipZone && p.x+p.w/2 >= s.flipZone[0] && p.x+p.w/2 <= s.flipZone[1])) ? 1 : 0;
  flipA = approach(flipA, pf, dt*4.4);
  const targ = (p.gravitySign < 0 ? Math.sin(levelT*2.6)*0.034 : 0) + Math.sin(levelT*1.7)*0.004 + tiltPulse*Math.sin(levelT*42)*0.055;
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
function invalidateRenderCaches(){
  bgCvCache = {}; bgAnimData = {};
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

/* Bake every static backdrop layer of a theme into one offscreen canvas (W×H CSS px).
   Per frame we then blit that single canvas + draw a handful of cheap animated atoms. */
function bakeBG(th){
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(W)); off.height = Math.max(1, Math.round(H));
  const oc = off.getContext('2d');
  const saved = ctx; ctx = oc;
  try{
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
    }
    bgAnimData[th] = anim;
  } finally { ctx = saved; }
  bgCvCache[th] = off;
  return off;
}

function drawBG(th, t, px, py){
  const off = bgCvCache[th] || bakeBG(th);
  ctx.drawImage(off, 0, 0, W, H);
  const anim = bgAnimData[th];
  if(!anim) return;
  if(anim.kind === 'candy' && anim.clouds){
    ctx.save(); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.42;
    for(const c of anim.clouds){
      const x = ((c.x + t*c.sp) % (W + 160)) - 80;
      const y = c.y, sc = c.s;
      ctx.beginPath(); ctx.ellipse(x, y, 60*sc, 20*sc, 0, 0, TAU);
      ctx.ellipse(x+34*sc, y-11*sc, 40*sc, 22*sc, 0, 0, TAU);
      ctx.ellipse(x-34*sc, y-4*sc, 36*sc, 16*sc, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  } else if(anim.kind === 'purple' && anim.fire){
    ctx.save(); ctx.fillStyle = 'rgb(255,170,90)';
    for(const f of anim.fire){
      ctx.globalAlpha = 0.5 + 0.3*Math.sin(t*f.sp + f.ph);
      const x = ((f.x + Math.sin(t*0.6 + f.ph)*f.amp*2) % W + W) % W;
      const y = f.y + Math.sin(t*f.sp + f.ph)*8;
      ctx.beginPath(); ctx.arc(x, y, f.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  } else if(anim.kind === 'cavern' && anim.motes){
    ctx.save(); ctx.fillStyle = 'rgb(125,249,255)';
    for(const m of anim.motes){
      ctx.globalAlpha = 0.3 + 0.3*Math.sin(t*2.5 + m.ph);
      const x = ((m.x + Math.sin(t*0.5 + m.ph)*20) % W + W) % W;
      const y = ((m.y + t*m.dy) % H + H) % H;
      ctx.beginPath(); ctx.arc(x, y, m.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
  } else if(anim.kind === 'night' && anim.twinkle){
    ctx.save(); ctx.fillStyle = 'rgb(230,240,255)';
    for(const s of anim.twinkle){
      ctx.globalAlpha = s.a * (0.5 + 0.5*Math.sin(t*s.sp + s.ph));
      ctx.fillRect(s.x, s.y, 2.4, 2.4);
    }
    ctx.restore();
  } else if(anim.kind === 'hell' && anim.embers){
    for(const e of anim.embers){
      const y = H - (((t*60*e.sp + e.y) % (H*1.15)) - H*0.08);
      const x = ((e.x + Math.sin(t*1.3 + e.ph)*22) % (W+40) + W+40) % (W+40);
      ctx.globalAlpha = e.a;
      ctx.fillStyle = e.gold ? 'rgb(255,220,120)' : 'rgb(255,120,60)';
      ctx.beginPath(); ctx.arc(x, y, e.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}


/* ══════════════════════════════════════════════════════════════════
   RENDERING · world objects
   ══════════════════════════════════════════════════════════════════ */
function drawWorld(){
  const s = stData, t = levelT, A = BG_ART[s.theme];
  const left = camX - visW/2 - 90, right = camX + visW/2 + 90;
  for(const sg of s.signs){ if(sg.x > left && sg.x < right) drawSign(sg); }
  for(const ph of s.phantoms){ if(ph.x + ph.w > left && ph.x < right) drawPlat(ph.x, ph.y, ph.w, ph.h, A, 'phantom', t); }
  for(const o of s.solids){
    if(o.x + o.w < left || o.x > right) continue;
    if(o.kind === 'ghost'){ if(o.hitT > 0) drawGhost(o, t); continue; }
    drawSolid(o, A, t);
  }
  for(const pd of s.pads) drawPad(pd, t);
  for(const h of s.hazards){
    if(h.kind === 'spike'){ if(h.x + h.w > left && h.x < right) drawSpikes(h.x,h.y,h.w,h.h,h.dir,A.spike,A.spikeDark); }
    else drawHazard(h, A, t);
  }
  for(const c of s.coins) drawCoin(c, t);
  for(const f of s.flags) drawFlag(f, t);
  for(const sw of s.saws) drawSaw(sw.x, sw.y, sw.r, sw.spin, '#dfe8f5', '#3a4466');
  if(s.chaser && s.chaser.x > left - 80) drawChaser(s.chaser, t);
  if(player && (!player.dead || hitstop > 0)) drawPlayer(t);
  drawParts();
  drawTips();
  if(fc.active && ((fc.phase === 'banner' && fc.t > 0.5) || fc.phase === 'drop')) drawSpikeMarker(fc.x, 92, t);
}

function drawGround(o, A){
  // cull to the visible horizontal span — a 3000px ground used to rebuild its whole grid every frame
  const viewL = camX - visW/2 - 40, viewR = camX + visW/2 + 40;
  const gx0 = Math.max(o.x, viewL), gx1 = Math.min(o.x + o.w, viewR);
  if(gx1 <= gx0) return;
  const y1 = Math.min(o.y + o.h, camY + visH/2 + 60);
  const gw = gx1 - gx0;
  ctx.fillStyle = A.gBody; ctx.fillRect(gx0, o.y, gw, y1 - o.y);
  const stepN = Math.max(1, Math.round(o.w/96)), gstep = o.w/stepN;
  ctx.strokeStyle = A.gLine; ctx.lineWidth = 2; ctx.globalAlpha = 0.6;
  ctx.beginPath();
  for(let y = o.y + 30; y < y1; y += 32){ ctx.moveTo(gx0, y); ctx.lineTo(gx1, y); }
  const i0 = Math.max(1, Math.ceil((gx0 - o.x)/gstep)), i1 = Math.min(stepN - 1, Math.floor((gx1 - o.x)/gstep));
  let row = 0;
  for(let y = o.y + 30; y < y1; y += 32, row++){
    const off = row%2 ? gstep/2 : 0;
    for(let i=i0;i<=i1;i++){
      const bx = o.x + i*gstep + off;
      if(bx > gx0 && bx < gx1 - 2){ ctx.moveTo(bx, y); ctx.lineTo(bx, Math.min(y+32, y1)); }
    }
  }
  ctx.stroke(); ctx.globalAlpha = 1;
  if(y1 > o.y + 120){
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(gx0, o.y + 80, gw, Math.min(60, y1 - o.y - 80));
    ctx.fillStyle = 'rgba(0,0,0,.26)'; ctx.fillRect(gx0, o.y + 140, gw, Math.max(0, y1 - o.y - 140));
  }
  // top cap in flat bands (was a linear gradient allocated every frame)
  ctx.fillStyle = A.gTop; rr(ctx, gx0, o.y, gw, 15, 5); ctx.fill();
  ctx.fillStyle = A.gTop2; ctx.globalAlpha = 0.55; ctx.fillRect(gx0 + 3, o.y + 10, Math.max(0, gw - 6), 4); ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.fillRect(gx0 + 4, o.y + 2, Math.max(0, gw - 8), 2.5);
  ctx.strokeStyle = 'rgba(8,5,18,.65)'; ctx.lineWidth = 2.5; ctx.strokeRect(gx0 + 1, o.y + 1, gw - 2, Math.max(0, y1 - o.y - 2));
  if(stData.theme === 'candy'){
    ctx.fillStyle = A.gTop;
    const sx0 = Math.ceil(Math.max(o.x, gx0)/28)*28, sx1 = Math.min(o.x + o.w - 8, gx1);
    for(let x = sx0; x < sx1; x += 28){
      const hh = 6 + hash(x)*8;
      ctx.beginPath(); ctx.moveTo(x, o.y + 1); ctx.lineTo(x+4, o.y - hh); ctx.lineTo(x+8, o.y + 1); ctx.closePath(); ctx.fill();
    }
  } else if(stData.theme === 'hell'){
    ctx.fillStyle = 'rgba(255,170,80,.55)';
    const sx0 = Math.ceil(Math.max(o.x, gx0)/60)*60, sx1 = Math.min(o.x + o.w - 20, gx1);
    for(let x = sx0; x < sx1; x += 60){
      const hh = 4 + hash(x*1.3)*7;
      ctx.beginPath(); ctx.moveTo(x, o.y + 1); ctx.lineTo(x+9, o.y - hh); ctx.lineTo(x+16, o.y + 1); ctx.closePath(); ctx.fill();
    }
  }
}

function drawPlat(x, y, w, h, A, kind, t){
  ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, x+3, y+5, w, h, 6); ctx.fill();
  ctx.fillStyle = A.plat; rr(ctx, x, y, w, h, 6); ctx.fill();
  ctx.fillStyle = A.platTop; ctx.globalAlpha = 0.9; rr(ctx, x, y, w, Math.min(h, h*0.44), 6); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = A.platDark; ctx.globalAlpha = 0.7; ctx.fillRect(x+3, y + h - 4, Math.max(0, w-6), 2.5); ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(10,6,20,.7)'; ctx.lineWidth = 2.5; rr(ctx, x, y, w, h, 6); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.38)'; ctx.fillRect(x+5, y+3, Math.max(0, w-10), 2.5);
  if(kind === 'phantom'){
    ctx.fillStyle = 'rgba(255,255,255,'+(0.45+0.45*Math.sin(t*6 + x))+')';
    ctx.beginPath(); ctx.arc(x + w/2, y + h/2 + 1, 2.6, 0, TAU); ctx.fill();
  }
}

function drawSolid(o, A, t){
  switch(o.kind){
    case 'ground': drawGround(o, A); break;
    case 'plat': drawPlat(o.x, o.y, o.w, o.h, A, 'plat', t); break;
    case 'phantom': break;
    case 'ghost': break;
    case 'crumble': {
      const ox = o.state === 'shake' ? Math.sin(t*80 + o.x)*2.6 : 0;
      const oy = o.state === 'shake' ? Math.cos(t*66 + o.x)*1.2 : 0;
      drawPlat(o.x + ox, o.y + oy, o.w, o.h, A, 'crumble', t);
      ctx.strokeStyle = o.state === 'shake' ? '#fff' : 'rgba(20,8,16,.7)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(o.x+ox + o.w*0.25, o.y+oy+1); ctx.lineTo(o.x+ox + o.w*0.36, o.y+oy + o.h*0.6); ctx.lineTo(o.x+ox + o.w*0.28, o.y+oy + o.h-1);
      ctx.moveTo(o.x+ox + o.w*0.66, o.y+oy+1); ctx.lineTo(o.x+ox + o.w*0.58, o.y+oy + o.h*0.55); ctx.lineTo(o.x+ox + o.w*0.72, o.y+oy + o.h-1);
      ctx.stroke();
      if(o.state === 'shake'){
        ctx.save(); ctx.globalAlpha = 0.4 + 0.4*Math.sin(t*40);
        ctx.fillStyle = '#ff5d5d'; rr(ctx, o.x+ox, o.y+oy, o.w, o.h, 6); ctx.fill(); ctx.restore();
      }
      break;
    }
    case 'vanish': {
      if(o.active){
        drawGlow(o.x + o.w/2, o.y + o.h/2, Math.max(o.w, o.h)*0.8, 'cyan', 0.5);
        ctx.fillStyle = A.plat; rr(ctx, o.x, o.y, o.w, o.h, 6); ctx.fill();
        ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85; rr(ctx, o.x, o.y, o.w, o.h*0.45, 6); ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; rr(ctx, o.x, o.y, o.w, o.h, 6); ctx.stroke();
        ctx.fillStyle = A.accent;
        for(let i=0;i<2;i++){ ctx.beginPath(); ctx.arc(o.x + 12 + i*(o.w-24), o.y + o.h/2, 3.4, 0, TAU); ctx.fill(); }
      } else {
        ctx.save(); ctx.setLineDash([7,6]);
        ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 2; rr(ctx, o.x, o.y, o.w, o.h, 6); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.05)'; rr(ctx, o.x, o.y, o.w, o.h, 6); ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'move': {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, o.x+3, o.y+5, o.w, o.h, 7); ctx.fill();
      ctx.fillStyle = '#4d5c88'; rr(ctx, o.x, o.y, o.w, o.h, 7); ctx.fill();
      ctx.fillStyle = '#9db0d6'; ctx.globalAlpha = 0.95; rr(ctx, o.x, o.y, o.w, o.h*0.62, 7); ctx.fill();
      ctx.fillStyle = '#f4f8ff'; ctx.globalAlpha = 0.9; rr(ctx, o.x, o.y, o.w, o.h*0.32, 7); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#1a1330'; ctx.lineWidth = 2.6; rr(ctx, o.x, o.y, o.w, o.h, 7); ctx.stroke();
      // chevrons
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      const dir = o.bx >= o.ax ? 1 : -1;
      for(let i=0;i<3;i++){
        const cx = o.x + o.w/2 + (i-1)*16*dir;
        ctx.beginPath(); ctx.moveTo(cx - 5*dir, o.y+4); ctx.lineTo(cx + 4*dir, o.y+o.h/2); ctx.lineTo(cx - 5*dir, o.y+o.h-4); ctx.lineTo(cx - 1*dir, o.y+o.h/2); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(120,230,255,.6)';
      ctx.beginPath(); ctx.ellipse(o.x + o.w/2, o.y + o.h + 5, o.w*0.32, 5, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'slide': {
      ctx.fillStyle = A.gBody; rr(ctx, o.x, o.y, o.w, o.h, 5); ctx.fill();
      ctx.fillStyle = A.gTop; rr(ctx, o.x, o.y, o.w, o.h*0.55, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(8,5,18,.75)'; ctx.lineWidth = 2.5; rr(ctx, o.x, o.y, o.w, o.h, 5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(o.x+4, o.y+2, o.w-8, 2.5);
      // hazard stripes left end
      ctx.save(); rr(ctx, o.x, o.y, o.w, o.h, 5); ctx.clip();
      for(let x = o.x; x < o.x + o.w; x += 26){
        ctx.fillStyle = (Math.floor((x-o.x)/26) % 2) ? 'rgba(20,14,20,.55)' : 'rgba(255,220,80,.65)';
        ctx.beginPath(); ctx.moveTo(x, o.y+o.h); ctx.lineTo(x+10, o.y); ctx.lineTo(x+20, o.y); ctx.lineTo(x+10, o.y+o.h); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'hudplat': drawHudPlat(o, t); break;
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
  const sh = o.state === 'shake';
  const sx = sh ? Math.sin(t*75) * (2 + o.t*6) : (o.state === 'tired' ? Math.sin(t*30)*1 : 0);
  const x = o.x + sx, y = o.y, w = o.w, h = o.h;
  ctx.save();
  // little legs
  ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  const legPh = sh ? Math.sin(t*40)*5 : Math.sin(t*6)*1.5;
  ctx.beginPath();
  ctx.moveTo(x + 26, y + h); ctx.lineTo(x + 24 + legPh, y + h + 9);
  ctx.moveTo(x + w - 26, y + h); ctx.lineTo(x + w - 24 - legPh, y + h + 9);
  ctx.stroke();
  // panel
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, x+4, y+6, w, h, 14); ctx.fill();
  rr(ctx, x, y, w, h, 14); ctx.fillStyle = sh ? '#3a1a34' : '#241638'; ctx.fill();
  rr(ctx, x, y, w, h*0.48, 14); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = sh ? '#ff5d5d' : (o.state === 'tired' ? '#8a7ca8' : 'rgba(255,90,90,.85)'); ctx.stroke();
  rr(ctx, x+4, y+4, w-8, 3.5, 2); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill();
  // skull
  drawSkull(ctx, x + 28, y + h/2, 14);
  // text
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '700 8px '+F_PIX; ctx.fillStyle = '#ff9b9b';
  ctx.fillText(o.state === 'tired' ? 'DIZZY' : (sh ? '윽!! 무거워!!' : 'DEATH'), x + 48, y + 12);
  ctx.font = '900 27px '+F_NUM; ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(String(deathsStage), x + 48, y + h - 7);
  // angry eyes right
  const ex = x + w - 34, ey = y + h/2;
  if(o.state === 'tired'){
    ctx.strokeStyle = '#cfc6e8'; ctx.lineWidth = 2.4;
    for(const s of [-1,1]){ ctx.beginPath(); ctx.moveTo(ex + s*9 - 5, ey - 5); ctx.lineTo(ex + s*9 + 5, ey + 5); ctx.moveTo(ex + s*9 + 5, ey - 5); ctx.lineTo(ex + s*9 - 5, ey + 5); ctx.stroke(); }
  } else {
    for(const s of [-1,1]){
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + s*10, ey, 7, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a0d14'; ctx.beginPath(); ctx.arc(ex + s*10, ey+1, 3.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = 2.4; ctx.beginPath();
      ctx.moveTo(ex + s*10 - s*7, ey - 11); ctx.lineTo(ex + s*10 + s*4, ey - 6); ctx.stroke();
    }
  }
  if(sh){
    ctx.fillStyle = 'rgba(255,80,80,'+(0.2 + 0.25*Math.abs(Math.sin(t*30)))+')';
    rr(ctx, x, y, w, h, 14); ctx.fill();
  }
  ctx.restore();
}

function drawPad(pd, t){
  const pulse = 0.65 + 0.35*Math.sin(t*5 + pd.x*0.02);
  drawGlow(pd.x + pd.w/2, pd.y + pd.h/2, 58 + pd.pulse*30, 'purple', 0.42 + pd.pulse*0.4);
  ctx.fillStyle = '#9b4dff'; rr(ctx, pd.x, pd.y, pd.w, pd.h, 6); ctx.fill();
  ctx.fillStyle = '#e2b6ff'; rr(ctx, pd.x, pd.y, pd.w, pd.h*0.5, 6); ctx.fill();
  ctx.lineWidth = 2.4; ctx.strokeStyle = '#2b1220'; rr(ctx, pd.x, pd.y, pd.w, pd.h, 6); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,'+(0.55+0.4*pulse)+')';
  const cx = pd.x + pd.w/2;
  const dir = pd.ceil ? 1 : -1; // arrows point away from surface
  for(let i=0;i<2;i++){
    const ay = pd.y + pd.h/2 + (pd.ceil ? 16 : -16) + dir * (i*9 + ((t*30)%9));
    ctx.beginPath(); ctx.moveTo(cx, ay + dir*5); ctx.lineTo(cx - 9, ay - dir*4); ctx.lineTo(cx + 9, ay - dir*4); ctx.closePath(); ctx.fill();
  }
}

function drawSpikes(x, y, w, h, dir, c1, c2){
  if(dir === 'up' || dir === 'down'){
    const n = Math.max(1, Math.round(w/22));
    const tw = w/n;
    for(let i=0;i<n;i++){
      const sx = x + i*tw;
      ctx.beginPath();
      if(dir === 'up'){ ctx.moveTo(sx, y+h); ctx.lineTo(sx+tw/2, y); ctx.lineTo(sx+tw, y+h); }
      else { ctx.moveTo(sx, y); ctx.lineTo(sx+tw/2, y+h); ctx.lineTo(sx+tw, y); }
      ctx.fillStyle = c1; ctx.fill();
      ctx.fillStyle = c2; ctx.globalAlpha = 0.38; ctx.fillRect(sx + 1, dir === 'up' ? y + h - 4 : y, tw - 2, 4); ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(20,8,16,.85)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.beginPath();
      if(dir === 'up'){ ctx.moveTo(sx+tw/2, y+3); ctx.lineTo(sx+tw*0.24, y+h-3); }
      else { ctx.moveTo(sx+tw/2, y+h-3); ctx.lineTo(sx+tw*0.24, y+3); }
      ctx.stroke();
    }
  } else {
    const n = Math.max(1, Math.round(h/22));
    const th = h/n;
    for(let i=0;i<n;i++){
      const sy = y + i*th;
      ctx.beginPath();
      if(dir === 'left'){ ctx.moveTo(x+w, sy); ctx.lineTo(x, sy+th/2); ctx.lineTo(x+w, sy+th); }
      else { ctx.moveTo(x, sy); ctx.lineTo(x+w, sy+th/2); ctx.lineTo(x, sy+th); }
      ctx.fillStyle = c1; ctx.fill(); ctx.strokeStyle = 'rgba(20,8,16,.85)'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
}

function drawDropBlock(x, y, w, h, t){
  if(!isFinite(y) || !isFinite(x)) return;
  // metal head + teeth down
  const headH = Math.min(26, h*0.5);
  ctx.fillStyle = '#8a9cc0'; rr(ctx, x-4, y, w+8, headH, 6); ctx.fill();
  ctx.fillStyle = '#e6eefc'; ctx.globalAlpha = 0.9; rr(ctx, x-4, y, w+8, headH*0.45, 6); ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = '#1a1330'; ctx.lineWidth = 2.6; rr(ctx, x-4, y, w+8, headH, 6); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  for(let i=0;i<3;i++){ ctx.beginPath(); ctx.arc(x + w*(0.2 + 0.3*i) + 4, y + headH/2, 3.2, 0, TAU); ctx.fill(); }
  drawSpikes(x, y + headH - 1, w, h - headH + 1, 'down', '#ffcf3d', '#8a3a0c');
  // motion streaks
  if(h > 0 && Math.abs(player && 0) === 0){}
}

function drawSpikeMarker(x, w, t){
  const cx = x + w/2;
  const fl = 0.5 + 0.5*Math.sin(t*26);
  ctx.save();
  // column glow
  ctx.fillStyle = 'rgba(255,60,60,'+(0.08 + 0.1*fl)+')';
  ctx.fillRect(x, -900, w, 900);
  // floor strip
  ctx.fillStyle = 'rgba(255,60,60,'+(0.55 + 0.45*fl)+')';
  rr(ctx, x, -8, w, 8, 3); ctx.fill();
  // exclamation triangle
  const ty = -170 - fl*10;
  drawGlow(cx, ty, 46, 'red', 0.55);
  ctx.fillStyle = '#ff3d3d'; ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, ty - 26); ctx.lineTo(cx + 24, ty + 14); ctx.lineTo(cx - 24, ty + 14); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = '900 26px '+F_NUM; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('!', cx, ty + 1);
  ctx.restore();
}

function drawHazard(h, A, t){
  if(h.kind === 'drop'){
    if(h.state === 'warn'){
      // hanging spikes at top shaking
      const y0 = h.y0 + (h.y0 < -800 ? 60 : 0);
      ctx.save(); const shx = Math.sin(t*60)*3;
      ctx.globalAlpha = 0.5 + 0.5*Math.abs(Math.sin(t*22));
      drawDropBlock(h.x + shx, h.y0, h.w, h.h, t);
      // warning column + floor strip
      const fl = 0.5 + 0.5*Math.sin(t*26);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,60,60,'+(0.07 + 0.1*fl)+')';
      ctx.fillRect(h.x, h.floor - 420, h.w, 420);
      ctx.fillStyle = 'rgba(255,60,60,'+(0.55 + 0.45*fl)+')';
      rr(ctx, h.x, h.floor - 8, h.w, 8, 3); ctx.fill();
      const cx = h.x + h.w/2, ty = h.floor - 150 - fl*10;
      drawGlow(cx, ty, 44, 'red', 0.5);
      ctx.fillStyle = '#ff3d3d'; ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, ty - 26); ctx.lineTo(cx + 24, ty + 14); ctx.lineTo(cx - 24, ty + 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '900 26px '+F_NUM; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, ty + 1);
      ctx.restore();
    } else if(h.state === 'fall'){
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
      for(let i=0;i<3;i++) ctx.strokeRect(h.x + 12 + i*(h.w-24)/3, h.y - 46, 4, 40 + i*10);
      ctx.restore();
      drawDropBlock(h.x, h.y, h.w, h.h, t);
    } else if(h.state === 'land' || h.state === 'retract'){
      drawDropBlock(h.x, h.y, h.w, h.h, t);
      if(h.state === 'land' && h.t < 0.12){
        ctx.save(); ctx.globalAlpha = 1 - h.t/0.12; ctx.fillStyle = '#fff';
        rr(ctx, h.x - 10, h.floor - 8, h.w + 20, 8, 4); ctx.fill(); ctx.restore();
      }
    }
  } else if(h.kind === 'rise' || h.kind === 'land'){
    let prog = 0;
    if(h.state === 'warn') prog = 0.12 + 0.06*Math.sin(t*40);
    else if(h.state === 'up') prog = Math.min(1, h.t/0.05);
    else if(h.state === 'down') prog = Math.max(0, 1 - h.t/0.16);
    if(prog > 0){
      const hh = h.h * prog;
      drawSpikes(h.x, h.floor - hh, h.w, hh, 'up', A.spike, A.spikeDark);
    }
    if(h.state === 'warn'){
      const fl = 0.5 + 0.5*Math.sin(t*30);
      ctx.save(); ctx.fillStyle = 'rgba(255,80,60,'+(0.35 + 0.4*fl)+')';
      rr(ctx, h.x, h.floor - 5, h.w, 5, 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,80,60,'+(0.12+0.1*fl)+')';
      rr(ctx, h.x, h.floor - 34, h.w, 34, 6); ctx.fill();
      ctx.restore();
    }
  }
}

function drawCoin(c, t){
  if(c.used) return;
  const bob = Math.sin(t*3 + c.x*0.01)*3;
  const sx = Math.abs(Math.cos(t*4 + c.spin));
  drawGlow(c.x, c.y + bob, 28, 'gold', 0.55);
  ctx.save();
  ctx.translate(c.x, c.y + bob);
  ctx.scale(0.3 + 0.7*sx, 1);
  ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#8a5a0a'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(-2, -2, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
  ctx.restore();
  // twinkle
  ctx.save(); ctx.globalAlpha = 0.5 + 0.5*Math.sin(t*7 + c.x);
  ctx.strokeStyle = '#fffbe0'; ctx.lineWidth = 2;
  const tx = c.x + 13, ty = c.y - 14;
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
  const isGoal = f.type === 'goal' || f.type === 'flee' || f.type === 'fakeGoal';
  const dir = f.ceil ? 1 : -1;
  const len = isGoal ? 116 : 96;
  const topY = f.yBase + dir * len;
  // pulsing save-zone glow for lit checkpoints (sprite blit instead of radial gradient per frame)
  if(f.passed && !isGoal){
    drawGlow(f.x, f.yBase - 50, 70, 'cyan', 0.3 + 0.16*Math.sin(t*6 + f.x));
  }
  if(isGoal || f.type === 'flee'){
    drawGlow(f.x, (f.yBase + topY)/2, 80, 'gold', 0.35 + 0.16*Math.sin(t*5 + f.x));
  }
  // pole
  ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(f.x, f.yBase); ctx.lineTo(f.x, topY); ctx.stroke();
  ctx.strokeStyle = '#e9d8b8'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(f.x-1.4, f.yBase); ctx.lineTo(f.x-1.4, topY + (dir < 0 ? 5 : -5)); ctx.stroke();
  // base knob
  ctx.fillStyle = '#2b1220'; ctx.beginPath(); ctx.arc(f.x, f.yBase, 6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(f.x, f.yBase, 3, 0, TAU); ctx.fill();
  // cloth
  ctx.save();
  ctx.translate(f.x, topY);
  if(dir > 0) ctx.rotate(Math.PI);
  let col1, col2;
  if(isGoal){ col1 = '#ffe066'; col2 = '#ff9f1c'; }
  else if(f.passed){ col1 = '#8ef6ff'; col2 = '#2f9cff'; }
  else { col1 = '#b7c4dc'; col2 = '#7386a8'; }
  if(f.type === 'fakeBoom' && f.state === 'fuse'){ col1 = (Math.sin(t*48) > 0) ? '#ff8a8a' : '#ffffff'; col2 = '#ff3d3d'; }
  const clothH = isGoal ? 44 : 34, clothW = isGoal ? 44 : 36;
  const wave = Math.sin(t*5 + f.x*0.05)*4;
  if(f.state === 'spent'){
    ctx.fillStyle = 'rgba(180,190,210,.5)';
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(22, 12); ctx.lineTo(0, 20); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = col2; ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 5); ctx.quadraticCurveTo(clothW*0.55, 4 + wave*0.4, clothW, 10 + wave);
    ctx.lineTo(clothW - 6, clothH*0.55 + wave*0.6);
    ctx.quadraticCurveTo(clothW*0.5, clothH*0.44, 0, clothH*0.72 + 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = col1;
    ctx.beginPath();
    ctx.moveTo(0, 5); ctx.quadraticCurveTo(clothW*0.55, 4 + wave*0.4, clothW, 10 + wave);
    ctx.lineTo(clothW - 2, clothH*0.42 + wave*0.5);
    ctx.quadraticCurveTo(clothW*0.5, clothH*0.3, 0, clothH*0.5 + 4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2b1220'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 5); ctx.quadraticCurveTo(clothW*0.55, 4 + wave*0.4, clothW, 10 + wave);
    ctx.lineTo(clothW - 6, clothH*0.55 + wave*0.6);
    ctx.quadraticCurveTo(clothW*0.5, clothH*0.44, 0, clothH*0.72 + 4);
    ctx.closePath(); ctx.stroke();
    if(isGoal || f.passed){
      ctx.fillStyle = 'rgba(255,255,255,.85)'; star(ctx, clothW*0.44, clothH*0.34 + wave*0.3, 7, 5);
    }
    if(isGoal){
      // cute watching eyes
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
  ctx.save(); ctx.translate(x, y); ctx.rotate(spin);
  const teeth = 10;
  ctx.fillStyle = c2; ctx.beginPath();
  for(let i=0;i<teeth;i++){
    const a0 = i/teeth*TAU, a1 = (i+0.5)/teeth*TAU, a2 = (i+1)/teeth*TAU;
    if(i===0) ctx.moveTo(Math.cos(a0)*r*0.82, Math.sin(a0)*r*0.82);
    ctx.lineTo(Math.cos(a1)*r*1.14, Math.sin(a1)*r*1.14);
    ctx.lineTo(Math.cos(a2)*r*0.82, Math.sin(a2)*r*0.82);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1a1024'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, 0, r*0.86, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.32)'; ctx.beginPath(); ctx.arc(0, 0, r*0.58, 0, TAU); ctx.fill();
  ctx.fillStyle = c2; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(0, 0, r*0.86, 0, Math.PI); ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = '#1a1024'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(0, 0, r*0.86, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#1a1024'; ctx.beginPath(); ctx.arc(0, 0, r*0.28, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, 0, r*0.12, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r*0.6, -2.4, -1.2); ctx.stroke();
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
  const bodyBob = grounded ? -bounce*1.1 + Math.sin(t*2.4)*0.35 : 0;

  c.save();
  if(air && !dead){
    const st = clamp(Math.abs(vy) / 1600, 0, 0.12);
    c.scale(1 - st*0.35, 1 + st);
  }
  c.translate(0, 20.5); c.rotate(lean + (dead ? 0.22 : 0)); c.translate(0, -20.5);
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
  drawCatLeg(c, -5.4 + legA, 13.4 - liftA + bodyBob*0.3, -0.08 + legA*0.02);
  drawCatLeg(c, 5.2 + legB, 13.4 - liftB + bodyBob*0.3, 0.08 + legB*0.02);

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
  ctx.save();
  if(p.invuln > 0){
    ctx.globalAlpha = 0.65 + 0.35*Math.abs(Math.sin(t*36));
    drawGlow(p.x + p.w/2, p.y + p.h/2, 42, 'cyan', 0.55);
  }
  ctx.translate(p.x + p.w/2, p.y + p.h/2);
  if(g < 0) ctx.rotate(Math.PI);
  ctx.scale(p.facing * (g < 0 ? -1 : 1) * sx, sy);
  drawCat(ctx, {
    t: t, runT: p.runT, blink: p.blink, look: 0.7, mood: p.mood,
    grounded: p.grounded, vy: p.vy * g, vx: p.vx, dead: p.dead
  });
  ctx.restore();
  // gravity direction indicator when inverted
  if(g < 0 && !p.dead){
    ctx.save(); ctx.globalAlpha = 0.55; ctx.strokeStyle = '#c77dff'; ctx.lineWidth = 2.4;
    const ax = p.x + p.w/2, ay = p.y + p.h + 12;
    ctx.beginPath(); ctx.moveTo(ax, ay + 12); ctx.lineTo(ax, ay); ctx.moveTo(ax-5, ay+6); ctx.lineTo(ax, ay); ctx.lineTo(ax+5, ay+6); ctx.stroke();
    ctx.restore();
  }
}

function drawParts(){
  const ps = stData.parts;
  for(const q of ps){
    const a = clamp(q.life/q.max, 0, 1);
    if(q.kind === 'ring'){
      const k = 1 - a;
      ctx.globalAlpha = a*0.9; ctx.strokeStyle = q.col; ctx.lineWidth = 3.5*(a*0.7 + 0.3);
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size*(0.4 + k*1.6), 0, TAU); ctx.stroke();
    } else if(q.kind === 'sq'){
      ctx.globalAlpha = Math.min(1, a*1.6); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot || 0);
      ctx.fillStyle = q.col; ctx.fillRect(-q.size/2, -q.size/2, q.size, q.size); ctx.restore();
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
  ctx.strokeStyle = '#3a2416'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sg.x, sg.y); ctx.lineTo(sg.x, sg.y - 40); ctx.stroke();
  ctx.font = '700 15px '+F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if(sg.mw == null) sg.mw = ctx.measureText(sg.text).width + 24;
  const tw = sg.w || sg.mw;
  ctx.save(); ctx.translate(sg.x, sg.y - 54); ctx.rotate(sg.rot || 0);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, -tw/2 + 3, -11, tw, 28, 6); ctx.fill();
  ctx.fillStyle = '#f3e0b8'; ctx.strokeStyle = '#3a2416'; ctx.lineWidth = 3; rr(ctx, -tw/2, -14, tw, 28, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#3a2416'; ctx.fillText(sg.text, 0, 1, tw - 10);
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
  uiBtns.push({ id: id || 'snd', x: b.x - b.r - 4, y: b.y - b.r - 4, w: b.r*2 + 8, h: b.r*2 + 8 });
  ctx.save(); ctx.translate(b.x, b.y); if(pressed) ctx.scale(0.9, 0.9);
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU);
  ctx.fillStyle = 'rgba(14,10,28,.78)'; ctx.fill();
  ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = b.r*0.13; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const s = b.r*0.5;
  if(icon === 'sound' || icon === 'muted'){
    ctx.beginPath(); ctx.moveTo(-s*1.0, -s*0.4); ctx.lineTo(-s*0.5, -s*0.4); ctx.lineTo(0, -s*0.9); ctx.lineTo(0, s*0.9); ctx.lineTo(-s*0.5, s*0.4); ctx.lineTo(-s*1.0, s*0.4); ctx.closePath(); ctx.fill();
    if(icon === 'sound'){
      ctx.beginPath(); ctx.arc(s*0.1, 0, s*0.55, -0.9, 0.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(s*0.1, 0, s*0.95, -0.85, 0.85); ctx.stroke();
    } else {
      ctx.strokeStyle = '#ff5d5d'; ctx.beginPath(); ctx.moveTo(s*0.4, -s*0.5); ctx.lineTo(s*1.1, s*0.5); ctx.moveTo(s*1.1, -s*0.5); ctx.lineTo(s*0.4, s*0.5); ctx.stroke();
    }
  } else if(icon === 'pause'){
    ctx.fillRect(-s*0.55, -s*0.75, s*0.38, s*1.5); ctx.fillRect(s*0.17, -s*0.75, s*0.38, s*1.5);
  } else if(icon === 'play'){
    ctx.beginPath(); ctx.moveTo(-s*0.4, -s*0.7); ctx.lineTo(s*0.7, 0); ctx.lineTo(-s*0.4, s*0.7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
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
  ctx.save();
  rr(ctx, x0, y0, pw, ph, 14*us);
  ctx.fillStyle = 'rgba(12,8,26,.8)'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,90,90,.62)'; ctx.stroke();
  rr(ctx, x0+5, y0+4, pw-10, 3, 2); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
  // stage line
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '700 '+(10*us)+'px '+F_PIX; ctx.fillStyle = '#ffd166';
  ctx.fillText('STAGE '+def.n, x0 + 12*us, y0 + 16*us);
  ctx.font = '700 '+(13*us)+'px '+F_UI; ctx.fillStyle = '#ffffff';
  ctx.fillText(def.name, x0 + 64*us, y0 + 16*us, pw - 70*us);
  // death row
  const rowY = y0 + 47*us;
  drawSkull(ctx, x0 + 23*us, rowY, 11.5*us);
  ctx.font = '700 '+(9*us)+'px '+F_PIX; ctx.fillStyle = '#ff9b9b'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('DEATH', x0 + 42*us, rowY - 15*us);
  const e = deathPop;
  const sc = 1 + 0.8*e*e;
  ctx.save();
  ctx.translate(x0 + 42*us, rowY + 13*us); ctx.scale(sc, sc);
  ctx.font = '900 '+(27*us)+'px '+F_NUM; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const numStr = String(deathsStage);
  ctx.lineWidth = 6*us; ctx.strokeStyle = 'rgba(20,6,18,.92)'; ctx.lineJoin = 'round'; ctx.strokeText(numStr, 0, 0);
  ctx.fillStyle = e > 0.45 ? '#ffffff' : '#ffe9e9';
  ctx.fillText(numStr, 0, 0);
  ctx.restore();
  // TOTAL
  const tot = (progress.totalDeaths || 0) + deathsStage;
  ctx.font = '700 '+(9.5*us)+'px '+F_PIX; ctx.fillStyle = '#cfd6ff'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  ctx.fillText('TOTAL '+tot, x0 + pw - 10*us, rowY + 6*us);
  if(deathPop > 0.45){
    const k = (1 - deathPop)/0.55;
    ctx.globalAlpha = deathPop;
    ctx.font = '900 '+(21*us)+'px '+F_NUM; ctx.fillStyle = '#ff5d5d'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('+1', x0 + (70 + k*20)*us, rowY + (14 - k*28)*us);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // progress bar
  const bx0 = x0 + pw + 10, bx1 = hudBtn.pause.x - hudBtn.pause.r - 12;
  if(bx1 - bx0 > 56){
    const by = y0 + 14*us, bw = bx1 - bx0;
    rr(ctx, bx0, by-3, bw, 6, 3); ctx.fillStyle = 'rgba(10,8,22,.7)'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.stroke();
    const pr = clamp((player.x + player.w/2) / def.width, 0, 1);
    const fw = Math.max(4, bw*pr);
    rr(ctx, bx0, by-3, fw, 6, 3); ctx.fillStyle = '#ffb703'; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx0 + fw, by, 4.5, 0, TAU); ctx.fill();
  }
  drawRoundBtn(hudBtn.snd, muted ? 'muted' : 'sound', pressId === 'snd' && pressT > 0, 'snd');
  drawRoundBtn(hudBtn.pause, 'pause', pressId === 'pause' && pressT > 0, 'pause');

  // status chip
  let chip = null, chipCol = 'rgba(199,125,255,.85)';
  if(lag && lag.active) chip = '렉...?';
  else if(fc && fc.active && fc.phase === 'banner') chip = null;
  else if(inRevZone(player) && !player.dead){ chip = '← → 조작 반전!'; chipCol = 'rgba(255,120,120,.9)'; }
  else if(flipA > 0.5){ chip = '화면 뒤집힘 ㅋㅋ (조작 반대)'; chipCol = 'rgba(120,180,255,.9)'; }
  else if(toast){ chip = toast.text; }
  if(chip){
    ctx.font = '700 '+(15*us)+'px '+F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = Math.min(W - 20, ctx.measureText(chip).width + 30*us);
    const cx = W/2, cy = y0 + ph + 22*us;
    rr(ctx, cx - tw/2, cy - 14*us, tw, 28*us, 14*us); ctx.fillStyle = 'rgba(20,10,30,.84)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = chipCol; ctx.stroke();
    ctx.fillStyle = '#f6e6ff'; ctx.fillText(chip, cx, cy + 1, tw - 16*us);
  }
}

function drawTouchUI(t){
  if(!touchMode || !player) return;
  let pl = false, pr = false, pj = false;
  for(const v of pointers.values()){ if(v === 'left') pl = true; if(v === 'right') pr = true; if(v === 'jump') pj = true; }
  pl = pl || keys.has('ArrowLeft') || keys.has('KeyA');
  pr = pr || keys.has('ArrowRight') || keys.has('KeyD');
  const drawPad = (b, dir, pressed, label) => {
    ctx.save(); ctx.translate(b.x, b.y); const k = pressed ? 0.92 : 1; ctx.scale(k, k);
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU);
    ctx.fillStyle = pressed ? 'rgba(255,255,255,.26)' : 'rgba(16,10,30,.42)'; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = pressed ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.4)'; ctx.stroke();
    ctx.fillStyle = pressed ? '#fff' : 'rgba(255,255,255,.85)';
    const s = b.r*0.42;
    ctx.beginPath();
    if(dir < 0){ ctx.moveTo(-s, 0); ctx.lineTo(s*0.6, -s); ctx.lineTo(s*0.6, s); }
    else { ctx.moveTo(s, 0); ctx.lineTo(-s*0.6, -s); ctx.lineTo(-s*0.6, s); }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  };
  drawPad(touchUI.left, -1, pl);
  drawPad(touchUI.right, 1, pr);
  const b = touchUI.jump;
  ctx.save(); ctx.translate(b.x, b.y); const k = pj ? 0.92 : 1; ctx.scale(k, k);
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fillStyle = pj ? '#ff8a4a' : '#ff6b4a'; ctx.fill();
  ctx.beginPath(); ctx.arc(-b.r*0.16, -b.r*0.18, b.r*0.68, 0, TAU); ctx.fillStyle = pj ? 'rgba(255,233,168,.5)' : 'rgba(255,179,92,.38)'; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU);
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.stroke();
  if(pj){ ctx.beginPath(); ctx.arc(0, 0, b.r - 5, 0, TAU); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.fillStyle = '#fff'; const s = b.r*0.38;
  ctx.beginPath(); ctx.moveTo(0, -s*1.2); ctx.lineTo(s, 0.0); ctx.lineTo(-s, 0.0); ctx.closePath(); ctx.fill();
  ctx.fillRect(-s*0.34, 0, s*0.68, s*0.95);
  ctx.font = '700 '+(b.r*0.34)+'px '+F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(60,10,20,.85)'; ctx.strokeText('점프', 0, b.r*0.62); ctx.fillStyle = '#fff'; ctx.fillText('점프', 0, b.r*0.62);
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
  ctx.fillText('렉 걸린 척하는 중 ㅋ', cx, cy + s*3.6);
  ctx.restore();
}

function drawFakeClearOverlay(t){
  if(!fc || !fc.active) return;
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
  const sub = isReal ? '진짜 클리어! 인성 회복 완료 ♥' : '축하합니다! 인성 테스트 통과!!';
  ctx.strokeText(sub, 0, fs*0.8); ctx.fillText(sub, 0, fs*0.8);
  ctx.restore();
  if(!isReal && k > 0.6){
    ctx.save(); ctx.globalAlpha = 0.45 + 0.55*Math.abs(Math.sin(k*26));
    ctx.font = '900 '+clamp(W*0.075,24,40)+'px '+F_TITLE; ctx.fillStyle = '#ff5d5d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = '#2b1220'; ctx.strokeText('...?', W/2, H*0.3 + fs*1.35); ctx.fillText('...?', W/2, H*0.3 + fs*1.35);
    ctx.restore();
  }
}

function btn(id, x, y, w, h, label, opt){
  opt = opt || {};
  uiBtns.push({ id, x, y, w, h });
  const pressed = (pressId === id && pressT > 0);
  ctx.save();
  ctx.translate(x + w/2, y + h/2); const sc = pressed ? 0.95 : 1; ctx.scale(sc, sc); ctx.translate(-w/2, -h/2);
  const style = opt.style || 'primary';
  ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(ctx, 3, 6, w, h, h*0.32); ctx.fill();
  let g;
  if(style === 'primary'){ g = ctx.createLinearGradient(0,0,0,h); g.addColorStop(0,'#ffe066'); g.addColorStop(0.5,'#ff9f1c'); g.addColorStop(1,'#e5383b'); }
  else if(style === 'secondary'){ g = ctx.createLinearGradient(0,0,0,h); g.addColorStop(0,'#7c6bf0'); g.addColorStop(1,'#3d2a86'); }
  else if(style === 'dark'){ g = ctx.createLinearGradient(0,0,0,h); g.addColorStop(0,'#3a2a5c'); g.addColorStop(1,'#1d1334'); }
  else g = 'rgba(20,12,34,.8)';
  rr(ctx, 0, 0, w, h, h*0.32); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = Math.max(2.5, h*0.06); ctx.strokeStyle = style === 'ghost' ? 'rgba(255,255,255,.35)' : '#2b1220'; ctx.stroke();
  rr(ctx, w*0.06, h*0.1, w*0.88, h*0.28, h*0.14); ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fill();
  const fs = opt.fs || Math.min(h*0.44, w*0.09);
  ctx.font = '700 '+fs+'px '+F_UI; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(43,18,32,.9)'; ctx.fillText(label, w/2 + 2, h/2 + 2.5, w - 18);
  ctx.fillStyle = opt.col || '#ffffff'; ctx.fillText(label, w/2, h/2, w - 18);
  ctx.restore();
}

function drawLogo(text, cx, cy, size, t){
  const chars = Array.from(text);
  const cw = size*0.94;
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 '+size+'px '+F_TITLE;
  for(let i=0;i<chars.length;i++){
    const px = cx - cw*chars.length/2 + cw*(i + 0.5);
    const wob = Math.sin(t*3.2 + i*0.9)*size*0.035;
    const rot = Math.sin(t*2.4 + i*1.3)*0.04;
    ctx.save(); ctx.translate(px, cy + wob); ctx.rotate(rot);
    ctx.fillStyle = '#2b1220';
    for(let k=5;k>0;k--) ctx.fillText(chars[i], 0, size*0.07*k);
    ctx.lineJoin = 'round';
    ctx.lineWidth = size*0.16; ctx.strokeStyle = '#2b1220'; ctx.strokeText(chars[i], 0, 0);
    ctx.lineWidth = size*0.07; ctx.strokeStyle = '#fff3c4'; ctx.strokeText(chars[i], 0, 0);
    const g = ctx.createLinearGradient(0, -size*0.45, 0, size*0.45);
    const cols = [['#fff6b8','#ffb703','#e5383b'],['#ffe066','#ff7a3d','#c9184a'],['#fff0a8','#ff9f1c','#d62828'],['#ffd166','#ff5d5d','#9d0208']][i%4];
    g.addColorStop(0, cols[0]); g.addColorStop(0.5, cols[1]); g.addColorStop(1, cols[2]);
    ctx.fillStyle = g; ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function drawTitle(){
  const t = S.t, sc = S.sceneT;
  drawBG('hell', t, t*26, 0);
  if(!titleVigGrad){
    titleVigGrad = ctx.createLinearGradient(0,0,0,H);
    titleVigGrad.addColorStop(0,'rgba(8,4,14,.28)'); titleVigGrad.addColorStop(0.5,'rgba(8,4,14,0)'); titleVigGrad.addColorStop(1,'rgba(8,4,14,.6)');
  }
  ctx.fillStyle = titleVigGrad; ctx.fillRect(0,0,W,H);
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
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(W/2, mY + mS*0.50, mS*0.30, mS*0.08, 0, 0, TAU); ctx.fill();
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
    btn('start', W/2 - gap/2 - bw, y, bw, bh, '▶  게임 시작', { style:'primary', fs: clamp(bh*0.42, 18, 24) });
    btn('select', W/2 + gap/2, y, bw, bh, '스테이지 선택', { style:'secondary', fs: clamp(bh*0.38, 16, 22) });
    by = y + bh + 22;
  } else {
    btn('start', bx, by, bw, bh, '▶  게임 시작', { style:'primary', fs: clamp(bh*0.44, 20, 28) });
    by += bh + 12;
    btn('select', bx + bw*0.1, by, bw*0.8, bh*0.82, '스테이지 선택', { style:'secondary', fs: clamp(bh*0.36, 16, 22) });
    by += bh*0.82 + 24;
  }
  const cleared = progress.rec.filter(r => r && r.c).length;
  ctx.font = '700 '+clamp(W*0.034,12,16)+'px '+F_UI; ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(cleared ? ('클리어 '+cleared+'/5 · 총 데스 '+(progress.totalDeaths||0)) : '아직 클리어한 스테이지가 없다 ㅋ', W/2, by);
  ctx.font = '600 '+clamp(W*0.03,11,14)+'px '+F_BODY; ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.fillText(touchMode ? '왼쪽: 이동 · 오른쪽: 점프' : '← → / A D 이동 · SPACE 점프 · R 리스폰 · ESC 일시정지', W/2, H - safeB - 16, W - 20);
  drawRoundBtn(hudBtn.snd, muted ? 'muted' : 'sound', pressId === 'snd' && pressT > 0, 'snd');
  drawSconf();
}

function drawSelect(){
  const t = S.t;
  drawBG('purple', t, t*20, 0);
  ctx.fillStyle = 'rgba(8,6,20,.66)'; ctx.fillRect(0,0,W,H);
  const land = W/H >= 1;
  const headFS = clamp(W*0.08, 24, 44);
  const hy = 30 + safeT + headFS*0.5;
  ctx.font = '900 '+headFS+'px '+F_TITLE; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = headFS*0.16; ctx.lineJoin = 'round'; ctx.strokeStyle = '#2b1220'; ctx.strokeText('스테이지 선택', W/2, hy);
  ctx.fillStyle = '#ffe066'; ctx.fillText('스테이지 선택', W/2, hy);
  const bbh = clamp(H*0.06, 38, 48);
  btn('back', 12 + safeL, 14 + safeT, 94, bbh, '← 뒤로', { style:'dark', fs: clamp(bbh*0.4, 13, 17) });
  const topY = 30 + safeT + headFS + 20;
  const bottomPad = 18 + safeB;
  const cols = land ? (W >= 760 ? 3 : 2) : (W >= 560 ? 2 : 1);
  const rows = Math.ceil(5/cols);
  const gap = Math.min(14, W*0.03);
  const gridW = Math.min(W - 24, cols === 1 ? 470 : (cols === 2 ? 700 : 920));
  const gx = (W - gridW)/2;
  const cardW = (gridW - gap*(cols-1))/cols;
  const cardH = Math.min((H - topY - bottomPad - gap*(rows-1))/rows, cols === 1 ? 126 : 250);
  for(let i=0;i<5;i++){
    const col = i % cols, row = (i/cols)|0;
    drawStageCard(STAGES[i], i, gx + col*(cardW+gap), topY + row*(cardH+gap), cardW, cardH, t);
  }
  drawRoundBtn(hudBtn.snd, muted ? 'muted' : 'sound', pressId === 'snd' && pressT > 0, 'snd');
}

function drawStageCard(def, i, x, y, w, h, t){
  const unlocked = stageUnlocked(i);
  const rec = progress.rec[i+1];
  const th = BG_ART[def.theme];
  uiBtns.push({ id:'stage:'+i, x, y, w, h });
  const pressed = pressId === ('stage:'+i) && pressT > 0;
  ctx.save();
  ctx.translate(x + w/2, y + h/2); const sc = pressed ? 0.96 : 1; ctx.scale(sc, sc); ctx.translate(-w/2, -h/2);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; rr(ctx, 3, 6, w, h, 16); ctx.fill();
  const g = ctx.createLinearGradient(0,0,0,h);
  if(unlocked){ g.addColorStop(0, th.gTop); g.addColorStop(0.55, th.gBody); g.addColorStop(1, th.gDark); }
  else { g.addColorStop(0,'#3a3550'); g.addColorStop(1,'#1d1a2c'); }
  rr(ctx, 0, 0, w, h, 16); ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = unlocked ? (rec ? '#ffe066' : 'rgba(255,255,255,.55)') : 'rgba(255,255,255,.2)'; ctx.stroke();
  const nfs = Math.min(h*0.36, 44);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '900 '+nfs+'px '+F_NUM;
  ctx.fillStyle = 'rgba(20,8,24,.55)'; ctx.fillText('0'+def.n, 20, h*0.34 + 2);
  ctx.fillStyle = unlocked ? '#ffffff' : '#8b86a0'; ctx.fillText('0'+def.n, 18, h*0.34);
  const nw = ctx.measureText('0'+def.n).width;
  const tx = 18 + nw + 10;
  const tfs = Math.min(h*0.25, 26);
  ctx.font = '700 '+tfs+'px '+F_UI; ctx.fillStyle = unlocked ? '#ffffff' : '#9a95b0';
  ctx.fillText(def.name, tx, h*0.32, w - tx - 10);
  ctx.font = '600 '+Math.min(h*0.15, 14.5)+'px '+F_UI; ctx.fillStyle = unlocked ? 'rgba(255,255,255,.82)' : 'rgba(255,255,255,.4)';
  ctx.fillText(def.desc, tx, h*0.32 + tfs*0.92, w - tx - 10);
  const sfs = Math.min(h*0.145, 14);
  ctx.font = '700 '+sfs+'px '+F_PIX;
  const by = h - sfs*1.4;
  if(!unlocked){
    // lock icon
    ctx.fillStyle = '#ff9b9b';
    rr(ctx, 18, by - 8, 12, 10, 2); ctx.fill();
    ctx.strokeStyle = '#ff9b9b'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(24, by - 8, 4.5, Math.PI, 0); ctx.stroke();
    ctx.fillText('이전 스테이지 클리어 필요', 38, by - 2);
  } else if(rec && rec.c){
    ctx.fillStyle = '#ffe066'; ctx.fillText('★ 클리어', 18, by - 2);
    ctx.fillStyle = '#e6e9ff'; ctx.fillText('최고 '+rec.d+'데스 · '+fmtTime(rec.t), 18 + 86, by - 2, w - 100);
  } else {
    ctx.fillStyle = '#b8ffcf'; ctx.fillText('▶ 도전 가능', 18, by - 2);
  }
  ctx.restore();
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
  const us = clamp(W/390, 0.86, 1.15);
  ctx.font = '600 '+(14*us)+'px '+F_UI; ctx.fillStyle = 'rgba(255,255,255,.74)'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, W/2 - pw/2 + 24, y, pw*0.5);
  ctx.font = '700 '+(16*us)+'px '+F_UI; ctx.fillStyle = '#ffe066'; ctx.textAlign = 'right';
  ctx.fillText(val, W/2 + pw/2 - 24, y, pw*0.46);
  ctx.textAlign = 'center';
}

function getGrade(d){
  if(d <= 2) return { mark:'S', title:'성인군자', sub:'인성 만렙. 거짓말을 못 하는 사람.', c1:'#ffe066', c2:'#ff9f1c' };
  if(d <= 8) return { mark:'A', title:'개념 있는 시민', sub:'속아도 두 번까지만 속는다.', c1:'#8be86b', c2:'#2f9e44' };
  if(d <= 18) return { mark:'B', title:'장난꾸러기', sub:'웃으면서 다시 도전하는 타입.', c1:'#4ee1ff', c2:'#2f7cff' };
  if(d <= 35) return { mark:'C', title:'인성 파괴자', sub:'인성맵이 당신을 이겼다 ㅋ', c1:'#c77dff', c2:'#7b2cbf' };
  if(d <= 65) return { mark:'D', title:'인성 실종자', sub:'폰은 아직 멀쩡한가? ㅋㅋ', c1:'#ff9f43', c2:'#e5383b' };
  return { mark:'F', title:'악마 그 자체', sub:'이 정도면 인성맵이 사과해야 함', c1:'#ff5d5d', c2:'#9d0208' };
}

function drawClearScreen(){
  const t = S.sceneT, rec = clearRec;
  if(!rec) return;
  const final = S.state === 'final';
  const us = clamp(W/390, 0.86, 1.15);
  ctx.fillStyle = 'rgba(8,6,20,.74)'; ctx.fillRect(0,0,W,H);
  drawSconf();
  const fs = clamp(W*0.105, 32, 80);
  const bnY = Math.max(safeT + fs*0.72 + 14, H*0.13);
  drawClearBanner(final ? 'ALL CLEAR!' : 'STAGE CLEAR!', W/2, bnY, fs, t);
  const pw = Math.min(W - 28, final ? 470 : 430);
  const rowH = clamp(H*0.042, 27, 34);
  let ph;
  if(!final) ph = 16*us + rowH*1.25 + rowH*4 + 12;
  else ph = 16*us + rowH*1.15 + (28*us + 68*us) + rowH*2 + 24*us + 14;
  const px0 = W/2 - pw/2, py0 = bnY + fs*0.66 + 6;
  ctx.fillStyle = 'rgba(18,12,36,.93)'; rr(ctx, px0, py0, pw, ph, 20); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,209,102,.8)'; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let y = py0 + 16*us + rowH*0.6;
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
    const gr = 34*us;
    const gx = px0 + 26 + gr, gy = y + gr*0.72;
    ctx.beginPath(); ctx.arc(gx, gy, gr, 0, TAU);
    const gg = ctx.createRadialGradient(gx - gr*0.3, gy - gr*0.35, 3, gx, gy, gr);
    gg.addColorStop(0, grade.c1); gg.addColorStop(1, grade.c2); ctx.fillStyle = gg; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#2b1220'; ctx.stroke();
    ctx.font = '900 '+(gr*0.95)+'px '+F_TITLE; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.fillText(grade.mark, gx, gy + 2);
    const tx = gx + gr + 14;
    ctx.textAlign = 'left';
    ctx.font = '900 '+clamp(W*0.058,21,31)+'px '+F_UI; ctx.fillStyle = grade.c1;
    ctx.fillText(grade.title, tx, gy - gr*0.25, px0 + pw - 18 - tx);
    ctx.font = '600 '+clamp(W*0.033,12,15)+'px '+F_UI; ctx.fillStyle = 'rgba(255,255,255,.82)';
    ctx.fillText(grade.sub, tx, gy + gr*0.62, px0 + pw - 18 - tx);
    ctx.textAlign = 'center';
    y += gr*1.72 + 12*us;
    statRow('총 데스', (progress.totalDeaths || 0)+'회', y, pw); y += rowH;
    let sumT = 0; for(let i=1;i<=5;i++){ const r = progress.rec[i]; if(r && r.t) sumT += r.t; }
    statRow('총 클리어 타임', fmtTime(sumT), y, pw); y += rowH;
    ctx.font = '600 '+clamp(W*0.031,11,13.5)+'px '+F_UI; ctx.fillStyle = 'rgba(255,255,255,.72)';
    let mini = '';
    for(let i=1;i<=5;i++){ const r = progress.rec[i]; mini += i + (r && r.d!=null ? ' '+r.d+'데스' : ' -') + (i<5 ? '  ·  ' : ''); }
    ctx.fillText(mini, W/2, y, pw - 24);
  }
  // buttons
  const bh = clamp(H*0.066, 42, 54);
  const bw = Math.min(pw - 40, 320);
  const rowsBtn = 2, totalB = rowsBtn*bh + (rowsBtn-1)*8 + 16;
  let by = Math.min(py0 + ph + 14, H - safeB - totalB);
  if(!final){
    btn('next', W/2 - bw/2, by, bw, bh, curStageIdx < 4 ? '다음 스테이지 →' : '결과 보기', { style:'primary', fs: clamp(bh*0.42, 17, 22) });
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
  drawHUD(S.t);
  drawTouchUI(S.t);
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
    let i = 0; while(i < 5 && progress.rec[i+1] && progress.rec[i+1].c) i++;
    if(i > 4) i = 0;
    startStage(i); return;
  }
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
  if(id === 'toSelect'){ S.paused = false; S.state = 'select'; S.sceneT = 0; setBgm('main'); return; }
  if(id === 'toTitle'){ S.paused = false; S.state = 'title'; S.sceneT = 0; setBgm('main'); return; }
}

let lastT = 0, dtSmooth = 1/60;
function frame(now){
  if(!lastT) lastT = now;
  let raw = (now - lastT)/1000; lastT = now;
  if(!(raw > 0)) raw = 0;
  if(raw > 0.1) raw = 1/60;           // returning from background — avoid a huge jump
  let dt = raw > 0.05 ? 0.05 : (raw < 0.0005 ? 0.0005 : raw);
  dtSmooth += (dt - dtSmooth) * 0.2;   // light smoothing so one long frame doesn't teleport physics
  const step = dtSmooth > 0.05 ? 0.05 : (dtSmooth < 0.0005 ? 0.0005 : dtSmooth);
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
  if(document.hidden){ for(const k in BGMS){ try{ BGMS[k].pause(); }catch(e){} } }
  else if(bgmCur && !muted && unlocked){ try{ const pr = bgmCur.play(); if(pr && pr.catch) pr.catch(()=>{}); }catch(e){} }
});
try{ if(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) touchMode = true; }catch(e){}
if(navigator.maxTouchPoints > 0 && ('ontouchstart' in window) && W < 900) touchMode = true;
resize();
initAudio();
if(progress.totalDeaths || progress.rec.some(r => r && r.c)) setBgm(null);
requestAnimationFrame(frame);

/* debug / test hooks (harmless) */
window.__IM = {
  get state(){ return S.state; }, get paused(){ return S.paused; }, get stage(){ return curStageIdx; },
  get player(){ return player; }, get data(){ return stData; }, get deaths(){ return deathsStage; },
  get time(){ return stageTime; }, get flipA(){ return flipA; }, get lag(){ return lag; }, get fc(){ return fc; },
  get touchMode(){ return touchMode; }, get muted(){ return muted; }, get unlocked(){ return unlocked; },
  get progress(){ return progress; },
  get dpr(){ return DPR; }, get cw(){ return cv.width; }, get ch(){ return cv.height; },
  ctxOpts(){ return { alpha: CTX_OPTS.alpha, desynchronized: !!CTX_OPTS.desynchronized }; },
  sfxCount(){ let c = 0; for(const k in SFX) c += SFX[k].list.length; return c; },
  bench(n){ const k = n || 60; const t0 = performance.now(); for(let i=0;i<k;i++) render(); return (performance.now() - t0) / k; },
  start(i){ startStage(i); },
  unlockAll(){ for(let i=1;i<=5;i++){ const r = loadStageRec(i) || {}; r.c = 1; if(r.d == null) r.d = 0; if(r.t == null) r.t = 1.0; writeStr('insung.s'+i, JSON.stringify(r)); } progress = loadProgress(); },
  resetProgress(){ try{ for(let i=1;i<=5;i++) localStorage.removeItem('insung.s'+i); localStorage.removeItem('insung.totalDeaths'); }catch(e){} progress = loadProgress(); },
  tp(x, y){ if(!player) return; player.x = x; player.y = (y == null) ? -40 : y; player.vx = 0; player.vy = 0; player.grounded = false; player.ground = null; player.gravitySign = 1; player.facing = 1; camX = camClampX(x + 15); camY = camClampY(player.y - 0.06*visH); },
  kill(){ kill('fall'); },
  act(id){ doAction(id); },
  setMuted(m){ if(!!m !== muted) toggleMute(); },
  press(on){ mouseJump = !!on; },
  audio(){ return { unlocked, muted, bgm: bgmCur ? { paused: bgmCur.paused, t: Math.round(bgmCur.currentTime*100)/100, src: bgmCur.src.split('/').pop(), dur: Math.round((bgmCur.duration||0)*10)/10 } : null }; },
  inp(o){ dbgInp = o; },
  pointer(id, btn, down, x, y){ if(down){ pointers.set(id, btn); } else pointers.delete(id); },
  snap(){ return { state:S.state, paused:S.paused, stage:curStageIdx, px:player&&player.x, py:player&&player.y, vx:player&&player.vx, vy:player&&player.vy,
    grounded:player&&player.grounded, dead:player&&player.dead, deaths:deathsStage, g:player&&player.gravitySign, flipA, touch: touchMode, unlocked, muted }; }
};

})();
