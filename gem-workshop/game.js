'use strict';
/* =====================================================================
   보석 공방 매치3 💎  —  gem-workshop
   Full match-3 game: 8x8 board, 6 hand-painted jewels, rockets / bombs /
   prism orbs, special combinations, 15 stages, ice & crate blockers,
   combo fever, hint, auto-shuffle, WebAudio synth + <audio> fallback.
   ===================================================================== */
(function(){
const ROWS=8, COLS=8;
const SP={NONE:0,RH:1,RV:2,BOMB:3,PRISM:4};
const TYPES=6;
const GEM_KEYS=['ruby','sapphire','emerald','topaz','amethyst','aquamarine'];
const GEM_NAMES=['루비','사파이어','에메랄드','토파즈','자수정','아쿠아마린'];
const GEM_COLORS=['#ff5d6c','#4b9bff','#3fd873','#ffd23e','#c068ff','#5ce1f5'];
const GEM_RGB=[[255,93,108],[75,155,255],[63,216,115],[255,210,62],[192,104,255],[92,225,245]];
const SEMI=[0,2,4,7,9,12,14,16,19,21,24,26,28,31,33,36];
const PKEY='gem_workshop_progress_v1';
const SKEY='gem_workshop_settings_v1';
const FEVER_DUR=9.0;
const FEVER_GAIN_GEM=2.3, FEVER_GAIN_CRATE=4, FEVER_GAIN_SPECIAL=2;
const CHIME_SCALE=[0,2,4,7,9,12,14,16,19,21,24,26,28,31]; // major pentatonic ladder: one step per cascade wave
const CHIME_BASE=523.25;
const WINDUP_BASE=0.105; // short squash windup before a match pops
function stageScoreKey(i){ return 'gw_score_'+i; }
function stageStarsKey(i){ return 'gw_stars_'+i; }

/* ---------------- utilities ---------------- */
const clamp=(v,a,b)=>v<a?a:(v>b?b:v);
const lerp=(a,b,t)=>a+(b-a)*t;
const rnd=n=>Math.floor(Math.random()*n);
const easeOutCubic=t=>1-Math.pow(1-t,3);
const easeOutBack=(t,s)=>{ s=s===undefined?1.3:s; t=t-1; return 1+(s+1)*t*t*t+s*t*t; };
const easeOutQuad=t=>1-(1-t)*(1-t);
function fmt(n){ return Math.round(n).toLocaleString('ko-KR'); }
function roundRect(g,x,y,w,h,r){
  if(w<0){x+=w;w=-w;} if(h<0){y+=h;h=-h;}
  r=Math.min(r,w/2,h/2);
  g.beginPath();
  g.moveTo(x+r,y); g.lineTo(x+w-r,y); g.arcTo(x+w,y,x+w,y+r,r);
  g.lineTo(x+w,y+h-r); g.arcTo(x+w,y+h,x+w-r,y+h,r);
  g.lineTo(x+r,y+h); g.arcTo(x,y+h,x,y+h-r,r);
  g.lineTo(x,y+r); g.arcTo(x,y,x+r,y,r); g.closePath();
}
function starPath(g,cx,cy,r1,r2,n){
  n=n||5; g.beginPath();
  for(let i=0;i<n*2;i++){
    const rr=i%2===0?r1:r2; const a=-Math.PI/2+i*Math.PI/n;
    const x=cx+Math.cos(a)*rr, y=cy+Math.sin(a)*rr;
    if(i===0)g.moveTo(x,y); else g.lineTo(x,y);
  }
  g.closePath();
}
function chimeRate(step){ step=clamp(step,0,SEMI.length-1); return Math.pow(2,SEMI[step]/12); }

/* ---------------- asset manifest ---------------- */
const ASSETS={
  title:'assets/title_key.jpg',
  bg0:'assets/bg_workshop.jpg',
  bg1:'assets/bg_night.jpg',
  gem0:'assets/gem_ruby.png', gem1:'assets/gem_sapphire.png', gem2:'assets/gem_emerald.png',
  gem3:'assets/gem_topaz.png', gem4:'assets/gem_amethyst.png', gem5:'assets/gem_aquamarine.png',
  rocket:'assets/sp_rocket.png', bomb:'assets/sp_bomb.png', prism:'assets/sp_prism.png',
  crate:'assets/tile_crate.png', ice:'assets/tile_ice.png', orn:'assets/ornament_tl.png',
  glow:'assets/fx_glow.png', sparkle:'assets/fx_sparkle.png', ring:'assets/fx_ring.png',
  dot:'assets/fx_dot.png', beam:'assets/fx_beam.png', thumb:'assets/thumb.jpg'
};

/* ---------------- global state ---------------- */
const S={
  scene:'title', t:0,
  phase:'busy', overlay:null, paused:false,
  stageIdx:0, stage:null, score:0, moves:0, combo:0, movesPulse:0,
  goals:[], timers:[], hit:[], press:null,
  sel:null, hint:null, idleT:0, validMoves:null,
  swapAnim:null, fallT:0, fallDur:0,
  pops:[], parts:[], rings:[], beams:[], popups:[], flashes:[],
  banner:null, banner2:null, toast:null, comboB:null,
  shakeT:0, shakeMag:0, shakeX:0, shakeY:0, shakeDur:1,
  hitstop:0, scorePulse:0, invalidFx:[], dragTrail:null,
  shuffleFx:0, goalFlash:0, boardFlash:0,
  bonus:null, bonusT:0,
  overlayT:0, ovAnim:0, result:null, resCount:0,
  stats:{hitstops:0, maxCombo:0, clears:0, shocks:0, specials:0, cascadeRings:0, feverTriggers:0, feverSpecials:0, specialBanners:0, comboChimes:0, squashes:0},
  fever:0, feverActive:false, feverT:0, feverPulse:0, feverPending:false, finishing:false,
  squash:new Map(), chimeLog:[], lastChime:null,
  selIdx:0, // stage select remembered
  started:false
};
let PROG={unlocked:1, stars:{}, best:{}};
let SET={muted:false};
let W=800,H=600,DPR=1;
const L={ cell:48, bx:0, by:0, boardW:384, portrait:true, ver:0, u:1, safeT:0, safeB:0, hud:null, panel:null, hitR:0, feverBtn:null };
let grid=[], iceG=[], crateG=[];
let tileIdSeq=0;

const IMG={};
const spr={}; // pre-rendered sprites
const bgCache={key:'', cv:null};
let boardCv=null;

/* ---------------- save / load ---------------- */
function loadSave(){
  try{ const p=JSON.parse(localStorage.getItem(PKEY)||'null'); if(p && typeof p==='object'){ PROG.unlocked=clamp(p.unlocked|0,1,15); PROG.stars=p.stars||{}; PROG.best=p.best||{}; } }catch(e){}
  try{ const s=JSON.parse(localStorage.getItem(SKEY)||'null'); if(s && typeof s==='object'){ SET.muted=!!s.muted; } }catch(e){}
  loadStageKeys();
}
function loadStageKeys(){
  // per-stage records live in their own localStorage keys: gw_score_<stageNo>, gw_stars_<stageNo> (stageNo = 1..15)
  for(let i=0;i<STAGES.length;i++){
    const sNo=i+1;
    try{
      const sc=localStorage.getItem(stageScoreKey(sNo));
      const st=localStorage.getItem(stageStarsKey(sNo));
      if(sc!==null && sc!=='' && isFinite(+sc)) PROG.best[i]=Math.max(PROG.best[i]|0, Math.round(+sc));
      if(st!==null && st!=='' && isFinite(+st)) PROG.stars[i]=clamp(Math.round(+st),0,3);
      if((PROG.stars[i]|0)>0 && i+2>PROG.unlocked) PROG.unlocked=Math.min(STAGES.length, i+2);
    }catch(e){}
  }
}
function writeStageKeys(idx, score, stars){
  const sNo=idx+1;
  try{
    localStorage.setItem(stageScoreKey(sNo), String(Math.max(0, Math.round(score))));
    localStorage.setItem(stageStarsKey(sNo), String(clamp(stars|0,0,3)));
  }catch(e){}
}
function saveProgress(){ try{ localStorage.setItem(PKEY, JSON.stringify(PROG)); }catch(e){} }
function saveSettings(){ try{ localStorage.setItem(SKEY, JSON.stringify(SET)); }catch(e){} }
function totalStars(){ let n=0; for(let i=0;i<STAGES.length;i++){ n += (PROG.stars[i]|0); } return n; }

/* ---------------- stage definitions ---------------- */
const STAGES=[
 {n:1,  title:'첫 불씨',        moves:14, bg:0, s2:3600,  s3:5000,  goals:[{kind:'score', target:2500}], tip:'보석을 스와이프해서 3개 이상 나란히 맞춰 보세요!'},
 {n:2,  title:'토파즈 수집',     moves:15, bg:0, s2:3200,  s3:4600,  goals:[{kind:'collect', type:3, count:12}], tip:'노란 마름모 토파즈를 12개 모으면 클리어!'},
 {n:3,  title:'공방의 주문',     moves:16, bg:0, s2:7500,  s3:10000, goals:[{kind:'score', target:6000}], tip:'4개를 일직선으로 맞추면 로켓이 생겨 한 줄을 지워요!'},
 {n:4,  title:'루비와 사파이어', moves:16, bg:0, s2:5000,  s3:7000,  goals:[{kind:'collect', type:0, count:10},{kind:'collect', type:1, count:10}], tip:'L자·T자 모양으로 맞추면 폭탄 보석이 생겨요!'},
 {n:5,  title:'얼어붙은 작업대', moves:20, bg:1, s2:5200,  s3:7200,  goals:[{kind:'ice', count:0}],
   layout:['........','........','..1..1..','.1.11.1.','........','........','........','........'],
   tip:'얼음 칸은 그 자리의 보석을 맞추면 한 겹씩 깨져요.'},
 {n:6,  title:'에메랄드 행진',   moves:17, bg:1, s2:5500,  s3:7500,  goals:[{kind:'collect', type:2, count:16}], tip:'5개를 일직선으로 맞추면 무지개 프리즘 오브가 나타나요!'},
 {n:7,  title:'서리 결정',       moves:21, bg:1, s2:6800,  s3:9200,  goals:[{kind:'ice', count:0}],
   layout:['........','.1....1.','..1..1..','.1.22.1.','..1..1..','.1....1.','........','........'],
   tip:'두 겹 얼음은 두 번 맞춰야 완전히 깨져요.'},
 {n:8,  title:'잠긴 상자',       moves:18, bg:0, s2:5600,  s3:7600,  goals:[{kind:'crate', count:0}],
   layout:['........','..c..c..','........','........','........','........','..c..c..','........'],
   tip:'상자 옆에서 보석을 터뜨리거나 폭발에 휘말리게 하면 부서져요.'},
 {n:9,  title:'달빛 정원',       moves:20, bg:1, s2:5800,  s3:7800,  goals:[{kind:'collect', type:4, count:14},{kind:'ice', count:0}],
   layout:['........','........','........','...11...','...11...','........','........','........'],
   tip:'특수 보석끼리 바꾸면 엄청난 합성 폭발이 일어나요!'},
 {n:10, title:'별의 잔향',       moves:21, bg:0, s2:9200,  s3:12000, goals:[{kind:'score', target:7000}], tip:'연쇄 콤보를 이어 갈수록 점수가 배로 올라요.'},
 {n:11, title:'상자 속 수정',     moves:22, bg:1, s2:6600,  s3:9000,  goals:[{kind:'crate', count:0},{kind:'ice', count:0}],
   layout:['........','.1.c.c.1','........','.1.c.c.1','........','.1.c.c.1','........','........'],
   tip:'프리즘에 일반 보석을 바꾸면 그 색 보석이 모두 사라져요.'},
 {n:12, title:'쌍둥이 보석',     moves:22, bg:0, s2:7600,  s3:10200, goals:[{kind:'collect', type:5, count:16},{kind:'collect', type:2, count:16}], tip:'하늘색 육각형 아쿠아마린과 초록 에메랄드를 모으세요.'},
 {n:13, title:'빙결의 서고',     moves:24, bg:1, s2:10000, s3:13500, goals:[{kind:'ice', count:0},{kind:'score', target:7500}],
   layout:['........','.1....1.','..1..1..','.1.22.1.','..1..1..','.1....1.','........','........'],
   tip:'로켓은 한 줄을 통째로 지워서 얼음을 한꺼번에 깰 수 있어요.'},
 {n:14, title:'공방 대소동',     moves:23, bg:0, s2:9000,  s3:12000, goals:[{kind:'crate', count:0},{kind:'collect', type:3, count:16}],
   layout:['........','.c.c.c.c','........','........','.c.c.c.c','........','........','........'],
   tip:'폭탄과 로켓을 합치면 거대한 십자 폭발로 상자를 날려요!'},
 {n:15, title:'무지개 프리즘',   moves:26, bg:1, s2:16000, s3:20000, goals:[{kind:'score', target:9500},{kind:'crate', count:0},{kind:'ice', count:0}],
   layout:['........','.1.cc.1.','..1..1..','........','..1..1..','.1.cc.1.','........','........'],
   tip:'모든 목표를 이루고 남은 이동으로 보너스 피버를 터뜨려요!'}
];
/* =====================================================================
   AUDIO — 0ms WebAudio synth buffers (primary) + <audio> m4a fallback
   (WKWebView without AudioContext, e.g. iPhone screen). Sounds are
   rendered procedurally into AudioBuffers at startup – no fetch wait.
   ===================================================================== */
const SFX_VOL={chime:0.62, swap:0.5, invalid:0.55, create:0.62, rocket:0.66, bomb:0.82, prism:0.68,
  combo:0.62, win:0.78, fail:0.62, click:0.5, shuffle:0.5, crack:0.52, crate:0.66, bonus:0.58,
  select:0.4, comboUp:0.72, bgm:1};
const SFX_FILES=['chime','swap','invalid','create','rocket','bomb','prism','combo','win','fail','click','shuffle','crack','crate','bonus'];
const A={ac:null, mode:'none', sr:22050, bufs:{}, master:null, bgmGain:null, bgmSrc:null, bgmOn:false,
  fbPool:{}, fbBgm:null, unlocked:false, built:false};

/* ---------- procedural sample generators (Float32Array, SR=22050) ---------- */
function _bell(out, SR, st, f, d, amp, bright){
  const n=Math.round(SR*d), i0=Math.round(SR*st);
  const parts=[[1,1,7],[2.005,0.42*bright,11],[3.01,0.22*bright,15],[4.07,0.12*bright,20],[5.43,0.07*bright,26],[6.9,0.04*bright,32]];
  for(let i=0;i<n;i++){
    const idx=i0+i; if(idx<0||idx>=out.length) continue;
    const t=i/SR; let s=0;
    for(let k=0;k<parts.length;k++){
      const fr=f*parts[k][0]; if(fr>=SR*0.45) continue;
      s+=parts[k][1]*Math.exp(-t*parts[k][2])*Math.sin(2*Math.PI*fr*t);
    }
    out[idx]+=s*Math.min(1,t/0.004)*amp;
  }
}
function _sweep(out, SR, st, d, f0, f1, amp, envFn){
  const n=Math.round(SR*d), i0=Math.round(SR*st);
  const k=Math.pow(f1/f0, 1/d), lk=Math.log(k);
  for(let i=0;i<n;i++){
    const idx=i0+i; if(idx<0||idx>=out.length) continue;
    const t=i/SR;
    const ph=2*Math.PI*f0*(Math.pow(k,t)-1)/lk;
    out[idx]+=Math.sin(ph)*amp*(envFn?envFn(t,i/SR):1);
  }
}
function _noise(out, SR, st, d, amp, decay, mode, coef){
  const n=Math.round(SR*d), i0=Math.round(SR*st);
  let lo=0; coef=coef||0.15;
  for(let i=0;i<n;i++){
    const idx=i0+i; if(idx<0||idx>=out.length) continue;
    const x=Math.random()*2-1; lo+=(x-lo)*coef;
    const y = mode==='lp' ? lo : (x-lo);
    const t=i/SR;
    out[idx]+=y*amp*Math.exp(-t*(decay||20));
  }
}
const GEN={
  chime(SR){ const o=new Float32Array(Math.round(SR*0.55)); _bell(o,SR,0,880,0.55,1,1); _bell(o,SR,0,1760,0.25,0.22,1.2); _noise(o,SR,0,0.03,0.3,90,'hp',0.05); return o; },
  swap(SR){ const o=new Float32Array(Math.round(SR*0.1)); _sweep(o,SR,0,0.09,480,780,0.5,t=>Math.pow(Math.sin(Math.PI*Math.min(1,t/0.09)),1.2)); _noise(o,SR,0,0.09,0.18,30,'hp',0.05); return o; },
  invalid(SR){ const o=new Float32Array(Math.round(SR*0.28));
    for(const [st,f] of [[0,190],[0.09,140]]){ const n=Math.round(SR*0.09), i0=Math.round(SR*st); for(let i=0;i<n;i++){ const t=i/SR; o[i0+i]+=Math.sin(2*Math.PI*f*t)*Math.exp(-t*28)*0.9; } _noise(o,SR,st,0.09,0.22,42,'lp',0.1); }
    return o; },
  create(SR){ const o=new Float32Array(Math.round(SR*0.55)); _bell(o,SR,0,1318,0.3,0.7,1); _bell(o,SR,0.05,1760,0.35,0.7,1); _bell(o,SR,0.1,2637,0.4,0.6,1); return o; },
  rocket(SR){ const o=new Float32Array(Math.round(SR*0.46));
    _sweep(o,SR,0,0.42,360,1900,0.5,t=>Math.exp(-t*4.2));
    _noise(o,SR,0,0.42,0.75,6,'hp',0.05);
    _noise(o,SR,0.24,0.14,0.45,26,'lp',0.2);
    return o; },
  bomb(SR){ const o=new Float32Array(Math.round(SR*0.66));
    _sweep(o,SR,0,0.6,170,36,1.0,t=>Math.exp(-t*5.5));
    _noise(o,SR,0,0.6,1.15,7,'lp',0.2);
    _noise(o,SR,0,0.3,0.5,20,'hp',0.05);
    return o; },
  prism(SR){ const o=new Float32Array(Math.round(SR*1.05));
    const notes=[880,1108.7,1318.5,1760,2217.5,2637,3520,4186];
    notes.forEach((f,i)=>_bell(o,SR,i*0.055,f,0.6,0.55,1.3));
    _noise(o,SR,0,0.9,0.3,3.5,'hp',0.05);
    return o; },
  combo(SR){ const o=new Float32Array(Math.round(SR*0.62)); _bell(o,SR,0,659.3,0.3,0.6,1); _bell(o,SR,0.07,987.8,0.45,0.7,1); return o; },
  select(SR){ const o=new Float32Array(Math.round(SR*0.07)); const n=o.length; for(let i=0;i<n;i++){ const t=i/SR; o[i]=(Math.sin(2*Math.PI*1240*t)*0.55+Math.sin(2*Math.PI*1860*t)*0.25)*Math.exp(-t*95); } return o; },
  comboUp(SR){ const o=new Float32Array(Math.round(SR*0.62));
    const notes=[523.25,659.25,783.99,1046.5,1318.5];
    notes.forEach((f,i)=>_bell(o,SR,i*0.045,f,0.5,0.62,1.25));
    _bell(o,SR,0.18,1568,0.4,0.34,1.1);
    _noise(o,SR,0.02,0.35,0.12,9,'hp',0.05);
    return o; },
  win(SR){ const o=new Float32Array(Math.round(SR*2.0));
    [[0,523.3],[0.11,659.3],[0.22,784],[0.33,1046.5],[0.46,1318.5],[0.6,1568],[0.74,2093],[0.74,1568]].forEach(([st,f])=>_bell(o,SR,st,f,1.0,0.62,1.2));
    _bell(o,SR,0,261.6,1.5,0.3,0.8);
    _noise(o,SR,0.2,1.4,0.14,3,'hp',0.05);
    return o; },
  fail(SR){ const o=new Float32Array(Math.round(SR*1.45));
    [[0,392],[0.16,329.6],[0.32,261.6],[0.5,196]].forEach(([st,f])=>_bell(o,SR,st,f,0.95,0.6,0.5));
    return o; },
  click(SR){ const o=new Float32Array(Math.round(SR*0.06)); const n=o.length; for(let i=0;i<n;i++){ const t=i/SR; o[i]=Math.sin(2*Math.PI*1100*t)*Math.exp(-t*70)*0.7; } _noise(o,SR,0,0.04,0.25,120,'hp',0.05); return o; },
  shuffle(SR){ const o=new Float32Array(Math.round(SR*0.34)); const n=o.length; let lo=0;
    for(let i=0;i<n;i++){ const t=i/SR; const x=Math.random()*2-1; lo+=(x-lo)*0.4; const e=Math.exp(-Math.pow((t-0.16)/0.09,2)); o[i]=(x-lo)*e*0.8; }
    _sweep(o,SR,0,0.32,500,1300,0.16,t=>Math.exp(-Math.pow((t-0.16)/0.1,2)));
    return o; },
  crack(SR){ const o=new Float32Array(Math.round(SR*0.22)); [0,0.03,0.075,0.11].forEach((st,i)=>_noise(o,SR,st,0.05,(i===0?0.9:0.5)*1.2,110,'hp',0.05)); return o; },
  crate(SR){ const o=new Float32Array(Math.round(SR*0.3)); _noise(o,SR,0,0.28,0.9,22,'lp',0.15); _sweep(o,SR,0,0.2,160,120,0.5,t=>Math.exp(-t*30)); _noise(o,SR,0,0.28,0.4,45,'hp',0.05); return o; },
  bonus(SR){ const o=new Float32Array(Math.round(SR*0.4)); _bell(o,SR,0,1568,0.3,0.7,1.1); _bell(o,SR,0.04,2093,0.3,0.7,1.1); return o; },
  bgm(SR){
    const BPM=92, beat=60/BPM, bars=8, total=bars*4*beat;
    const o=new Float32Array(Math.round(SR*(total+0.6)));
    const chords=[[293.66,349.23,440.0],[233.08,293.66,349.23],[174.61,261.63,349.23],[196.0,261.63,329.63]];
    const mel=[587.33,698.46,783.99,880.0,1046.5,1174.66,1396.9];
    const pat=[0,1,2,1,0,2,1,2];
    for(let bar=0;bar<bars;bar++){
      const ch=chords[bar%4], t0=bar*4*beat, d=4*beat, n=Math.round(SR*d), i0=Math.round(SR*t0);
      for(let i=0;i<n;i++){
        const t=i/SR; const env=Math.min(1,t/0.5)*Math.min(1,(d-t)/0.6); let s=0;
        for(let k=0;k<3;k++){ s+=Math.sin(2*Math.PI*ch[k]*t)*0.085+Math.sin(2*Math.PI*ch[k]*2*t)*0.024; }
        if(i0+i<o.length) o[i0+i]+=s*env*(0.85+0.15*Math.sin(2*Math.PI*0.5*t));
      }
      for(let e=0;e<8;e++) _bell(o,SR,t0+e*beat*0.5, ch[pat[e]]*2, 0.9, 0.19, 1.1);
      if(bar>=2){ _bell(o,SR,t0, mel[(bar*3)%7]*2, 0.7, 0.115, 1.2); _bell(o,SR,t0+2*beat, mel[(bar*3+2)%7]*2, 0.7, 0.115, 1.2); }
      _bell(o,SR,t0, ch[0]/2, 1.1, 0.24, 0.5); _bell(o,SR,t0+2*beat, ch[0]/2, 1.1, 0.2, 0.5);
    }
    for(let k=0;k<bars*3;k++) _bell(o,SR,Math.random()*(total-0.2), [2349.3,2637,3136,3520,4186][rnd(5)], 0.4, 0.045, 1.0);
    for(let i=0;i<o.length;i++){ const t=i/SR; let f=1; if(t<0.8) f=t/0.8; if(t>total-0.4) f=Math.max(0,Math.min(1,(total+0.6-t)/0.6)); o[i]*=f; }
    return o;
  }
};

function makeAudioBuf(name){
  try{
    const data=GEN[name](A.sr);
    const b=A.ac.createBuffer(1,data.length,A.sr);
    b.getChannelData(0).set(data);
    return b;
  }catch(e){ return null; }
}
function buildAllSynth(){
  if(!A.ac || A.built) return; A.built=true;
  for(const n of SFX_FILES.concat(['bgm'])){ if(!A.bufs[n]) A.bufs[n]=makeAudioBuf(n); }
  if(A.ac && A.bgmOn && !A.bgmSrc) startBgm();
}

/* ---------- fallback <audio> path ---------- */
function buildFallbackPool(){
  if(A.fbPool.chime && A.fbPool.chime.length) return;
  for(const n of SFX_FILES){
    const cnt = n==='chime'?5:2; const pool=[];
    for(let i=0;i<cnt;i++){
      const a=new Audio('sfx/'+n+'.m4a'); a.preload='auto';
      try{ a.load(); }catch(e){}
      pool.push(a);
    }
    A.fbPool[n]=pool;
  }
  try{ A.fbBgm=new Audio('sfx/bgm.m4a'); A.fbBgm.loop=true; A.fbBgm.preload='auto'; A.fbBgm.volume=0.42; A.fbBgm.load(); }catch(e){}
}
function fbPlay(name, vol, rate, delaySec){
  const pool=A.fbPool[name]; if(!pool) return;
  let a=pool.find(x=>x.paused||x.ended)||pool[0];
  const go=()=>{ try{ a.pause(); a.currentTime=0; a.playbackRate=rate||1; a.defaultPlaybackRate=rate||1; try{ a.preservesPitch=false; a.webkitPreservesPitch=false; }catch(e){} a.volume=clamp(vol,0,1); const p=a.play(); if(p&&p.catch) p.catch(()=>{}); }catch(e){} };
  if(delaySec>0) setTimeout(go, delaySec*1000); else go();
}

/* ---------- audio manager ---------- */
function unlockAudio(){
  if(A.unlocked){ if(A.ac && A.ac.state==='suspended'){ try{ A.ac.resume(); }catch(e){} } return; }
  A.unlocked=true;
  const AC=window.AudioContext||window.webkitAudioContext;
  if(AC){
    try{
      const ac=new AC(); A.ac=ac; A.mode='webaudio'; A.sr=Math.min(22050, ac.sampleRate);
      A.master=ac.createGain(); A.master.gain.value=SET.muted?0:0.9; A.master.connect(ac.destination);
      A.bgmGain=ac.createGain(); A.bgmGain.gain.value=0.0; A.bgmGain.connect(A.master);
      try{ ac.resume&&ac.resume(); }catch(e){}
      // quick sounds ready instantly, the rest + bgm shortly after
      try{ A.bufs.click=makeAudioBuf('click'); A.bufs.chime=makeAudioBuf('chime'); A.bufs.swap=makeAudioBuf('swap'); }catch(e){}
      setTimeout(buildAllSynth, 25);
      return;
    }catch(e){ A.ac=null; }
  }
  A.mode='audio';
  buildFallbackPool();
  startBgm();
}
function startBgm(){
  if(A.bgmOn) return;
  if(A.mode==='webaudio' && A.ac){
    if(!A.bufs.bgm) { A.bufs.bgm=makeAudioBuf('bgm'); }
    if(!A.bufs.bgm){ A.mode='audio'; buildFallbackPool(); startBgm(); return; }
    try{
      const src=A.ac.createBufferSource(); src.buffer=A.bufs.bgm; src.loop=true;
      src.connect(A.bgmGain); src.start(0);
      A.bgmGain.gain.cancelScheduledValues(A.ac.currentTime);
      A.bgmGain.gain.setValueAtTime(0.0, A.ac.currentTime);
      A.bgmGain.gain.linearRampToValueAtTime(SET.muted?0:0.42, A.ac.currentTime+1.2);
      A.bgmSrc=src; A.bgmOn=true;
    }catch(e){}
  } else if(A.mode==='audio'){
    if(!A.fbBgm) buildFallbackPool();
    if(A.fbBgm){ try{ A.fbBgm.muted=SET.muted; A.fbBgm.volume=0.42; A.fbBgm.playbackRate=1; const p=A.fbBgm.play(); p&&p.catch&&p.catch(()=>{}); A.bgmOn=true; }catch(e){} }
  }
}
function playSfx(name, o){
  if(SET.muted) return;
  if(!A.unlocked) return;
  o=o||{};
  const vol=clamp((o.vol===undefined?1:o.vol)*(SFX_VOL[name]||0.7),0,1), rate=o.rate||1, delay=(o.delay||0)/1000;
  if(A.mode==='webaudio' && A.ac){
    try{
      if(A.ac.state==='suspended'){ try{ A.ac.resume(); }catch(e){} }
      let buf=A.bufs[name];
      if(!buf && GEN[name]){ buf=A.bufs[name]=makeAudioBuf(name); }
      if(!buf) return;
      const src=A.ac.createBufferSource(); src.buffer=buf; src.playbackRate.value=rate;
      const g=A.ac.createGain(); g.gain.value=vol;
      src.connect(g); g.connect(A.master);
      src.start(A.ac.currentTime+Math.max(0,delay));
    }catch(e){}
  } else if(A.mode==='audio'){
    const fbName = A.fbPool[name] ? name : (name==='select' ? 'swap' : (name==='comboUp' ? 'combo' : name));
    fbPlay(fbName, vol, rate, delay);
  }
}
function toggleMute(){
  SET.muted=!SET.muted; saveSettings();
  if(A.ac && A.master){ try{ A.master.gain.value=SET.muted?0:0.9; }catch(e){} }
  if(A.fbBgm){ try{ A.fbBgm.muted=SET.muted; if(!SET.muted && A.fbBgm.paused){ const p=A.fbBgm.play(); p&&p.catch&&p.catch(()=>{}); } }catch(e){} }
  if(!SET.muted){ unlockAudio(); startBgm(); playSfx('click'); }
}
/* ---------- cascade combo chimes: rising pentatonic WebAudio bell ladder ---------- */
function comboChimeFreq(step){
  const idx=clamp(Math.round(step)-1, 0, CHIME_SCALE.length-1);
  return CHIME_BASE*Math.pow(2, CHIME_SCALE[idx]/12);
}
function playComboChime(step, vol){
  const s=clamp(Math.round(step),1,CHIME_SCALE.length);
  const freq=comboChimeFreq(s);
  S.lastChime={step:s, freq:+freq.toFixed(2)};
  S.chimeLog.push({step:s, freq:+freq.toFixed(2), t:+S.t.toFixed(2)});
  if(S.chimeLog.length>32) S.chimeLog.shift();
  S.stats.comboChimes++;
  if(SET.muted || !A.unlocked) return;
  const v=(vol===undefined?0.55:vol);
  if(A.mode==='webaudio' && A.ac){
    try{
      const ac=A.ac;
      if(ac.state==='suspended'){ try{ ac.resume(); }catch(e){} }
      const t0=ac.currentTime+0.012;
      // harmonic bell: fundamental + octave + soft twelfth + sub octave body
      const partials=[[1,1],[2,0.34],[3,0.15],[0.5,0.2]];
      for(let k=0;k<partials.length;k++){
        const o=ac.createOscillator(), g=ac.createGain();
        o.type='sine'; o.frequency.value=freq*partials[k][0];
        const peak=Math.max(0.0003, v*partials[k][1]*0.42);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0+0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0+0.58);
        o.connect(g); g.connect(A.master);
        o.start(t0); o.stop(t0+0.64);
      }
    }catch(e){}
  } else if(A.mode==='audio'){
    // <audio> fallback: pitch the chime sample along the same scale
    try{ playSfx('chime',{rate:freq/880, vol:0.85}); }catch(e){}
  }
}
/* =====================================================================
   BOARD LOGIC — tiles, matches, specials, clears, gravity, goals
   ===================================================================== */
function newTile(t, sp){ return {t:t, sp:sp||0, id:++tileIdSeq, ox:0, oy:0, fall:null, spawnAnim:0}; }

function countLayout(st){
  let iceN=0, crateN=0;
  if(st.layout){ for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ const ch=st.layout[r][c]; if(ch==='c') crateN++; else if(ch==='1'||ch==='2') iceN++; } }
  return {iceN, crateN};
}
function buildGoals(st){
  const cnt=countLayout(st);
  S.goals=st.goals.map(g=>{
    if(g.kind==='ice') return {kind:'ice', target:cnt.iceN, done:0};
    if(g.kind==='crate') return {kind:'crate', target:cnt.crateN, done:0};
    if(g.kind==='collect') return {kind:'collect', type:g.type, target:g.count, done:0};
    return {kind:'score', target:g.target, done:0};
  }).filter(g=> g.kind==='score' || g.target>0);
}
function bumpGoal(kind, type){
  for(const g of S.goals){
    if(g.kind!==kind) continue;
    if(kind==='collect' && g.type!==type) continue;
    if(g.done<g.target){ g.done++; if(g.done===g.target) g.justDone=0.9; }
    g.flash=0.35;
  }
  S.goalFlash=0.3;
}
function goalsDone(){
  for(const g of S.goals){
    if(g.kind==='score'){ if(S.score<g.target) return false; }
    else if(g.done<g.target) return false;
  }
  return true;
}

function pickType(r,c){
  for(let tries=0;tries<40;tries++){
    const t=rnd(TYPES);
    if(c>=2 && grid[r][c-1] && grid[r][c-2] && grid[r][c-1].t===t && grid[r][c-2].t===t) continue;
    if(r>=2 && grid[r-1][c] && grid[r-2][c] && grid[r-1][c].t===t && grid[r-2][c].t===t) continue;
    return t;
  }
  return rnd(TYPES);
}
function makeBoard(st){
  grid=[]; iceG=[]; crateG=[];
  for(let r=0;r<ROWS;r++){ grid.push(new Array(COLS).fill(null)); iceG.push(new Array(COLS).fill(0)); crateG.push(new Array(COLS).fill(0)); }
  const lay=st.layout;
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
    const ch=lay?lay[r][c]:'.';
    if(ch==='c') crateG[r][c]=1;
    else if(ch==='1'||ch==='2') iceG[r][c]=+ch;
  }
  let guard=0;
  do{
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ if(crateG[r][c]>0){ grid[r][c]=null; continue; } if(!grid[r][c]) grid[r][c]=newTile(pickType(r,c)); }
    guard++;
  } while((findRuns().length>0 || !findValidMove()) && guard<60);
}

/* ---------- runs / matches ---------- */
function findRuns(){
  const runs=[];
  for(let r=0;r<ROWS;r++){
    let c=0;
    while(c<COLS){
      const a=grid[r][c];
      if(!a || a.sp===SP.PRISM){ c++; continue; }
      let e=c+1;
      while(e<COLS){ const b=grid[r][e]; if(b && b.sp!==SP.PRISM && b.t===a.t) e++; else break; }
      if(e-c>=3){ const cells=[]; for(let k=c;k<e;k++) cells.push({r:r,c:k}); runs.push({dir:'h', cells:cells}); }
      c=e;
    }
  }
  for(let c=0;c<COLS;c++){
    let r=0;
    while(r<ROWS){
      const a=grid[r][c];
      if(!a || a.sp===SP.PRISM){ r++; continue; }
      let e=r+1;
      while(e<ROWS){ const b=grid[e][c]; if(b && b.sp!==SP.PRISM && b.t===a.t) e++; else break; }
      if(e-r>=3){ const cells=[]; for(let k=r;k<e;k++) cells.push({r:k,c:c}); runs.push({dir:'v', cells:cells}); }
      r=e;
    }
  }
  return runs;
}
function hasAnyRunFast(){
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS-2;c++){
    const a=grid[r][c], b=grid[r][c+1], d=grid[r][c+2];
    if(a&&b&&d&&a.t>=0&&a.sp!==SP.PRISM&&b.sp!==SP.PRISM&&d.sp!==SP.PRISM&&a.t===b.t&&b.t===d.t) return true;
  }
  for(let c=0;c<COLS;c++) for(let r=0;r<ROWS-2;r++){
    const a=grid[r][c], b=grid[r+1][c], d=grid[r+2][c];
    if(a&&b&&d&&a.t>=0&&a.sp!==SP.PRISM&&b.sp!==SP.PRISM&&d.sp!==SP.PRISM&&a.t===b.t&&b.t===d.t) return true;
  }
  return false;
}
function findValidMove(){
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
    const tl=grid[r][c]; if(!tl) continue;
    for(let d=0;d<2;d++){
      const r2=r+(d===1?1:0), c2=c+(d===0?1:0);
      if(r2>=ROWS||c2>=COLS) continue;
      const t2=grid[r2][c2]; if(!t2) continue;
      if(tl.sp===SP.PRISM || t2.sp===SP.PRISM) return {a:{r:r,c:c}, b:{r:r2,c:c2}};
      if(tl.sp && t2.sp) return {a:{r:r,c:c}, b:{r:r2,c:c2}};
      grid[r][c]=t2; grid[r2][c2]=tl;
      const ok=hasAnyRunFast();
      grid[r][c]=tl; grid[r2][c2]=t2;
      if(ok) return {a:{r:r,c:c}, b:{r:r2,c:c2}};
    }
  }
  return null;
}
function mostCommonType(){
  const cnt=[0,0,0,0,0,0];
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ const tl=grid[r][c]; if(tl && tl.t>=0 && tl.sp!==SP.PRISM) cnt[tl.t]++; }
  let best=0; for(let i=1;i<TYPES;i++) if(cnt[i]>cnt[best]) best=i;
  return best;
}

/* ---------- match groups -> clear set + special spawns ---------- */
function processMatches(swapCells){
  const runs=findRuns();
  if(!runs.length) return null;
  const parent=runs.map((_,i)=>i);
  const find=i=>{ while(parent[i]!==i){ parent[i]=parent[parent[i]]; i=parent[i]; } return i; };
  const owner={};
  runs.forEach((run,i)=>{ run.cells.forEach(p=>{ const k=p.r*COLS+p.c; if(owner[k]!==undefined){ parent[find(i)]=find(owner[k]); } else owner[k]=i; }); });
  const groups={};
  runs.forEach((run,i)=>{ const g=find(i); (groups[g]=groups[g]||[]).push(run); });

  const clear=[]; const clearSet=new Set(); const spawns=[];
  for(const gid in groups){
    const grp=groups[gid];
    const cellMap=new Map();
    let hasH=false, hasV=false, maxLen=0, type=-1;
    for(const run of grp){
      if(run.dir==='h') hasH=true; else hasV=true;
      if(run.cells.length>maxLen) maxLen=run.cells.length;
      const f=run.cells[0]; type=grid[f.r][f.c].t;
      run.cells.forEach(p=>cellMap.set(p.r*COLS+p.c, p));
    }
    let kind=0;
    if(maxLen>=5) kind=SP.PRISM;
    else if(hasH && hasV) kind=SP.BOMB;
    else if(maxLen===4) kind = (grp[0].dir==='h') ? SP.RH : SP.RV;
    let spawnKey=-1;
    if(kind){
      let cands=[]; cellMap.forEach((p,k)=>cands.push({p:p,k:k}));
      const isNormal=o=>{ const tl=grid[o.p.r][o.p.c]; return tl && tl.sp===0; };
      let chosen=null;
      // 1) swapped cell that is a normal gem
      if(swapCells){ const sw=swapCells.filter(o=>cellMap.has(o.r*COLS+o.c)).map(o=>({p:o,k:o.r*COLS+o.c})); chosen=sw.find(isNormal)||null; }
      // 2) for L/T: the intersection cell if normal
      if(!chosen && kind===SP.BOMB){
        const hset=new Set(); grp.filter(r=>r.dir==='h').forEach(r=>r.cells.forEach(p=>hset.add(p.r*COLS+p.c)));
        const inter=[]; grp.filter(r=>r.dir==='v').forEach(r=>r.cells.forEach(p=>{ if(hset.has(p.r*COLS+p.c)) inter.push({p:p,k:p.r*COLS+p.c}); }));
        chosen=inter.find(isNormal)||null;
      }
      // 3) any normal cell in the match
      if(!chosen) chosen=cands.find(isNormal)||null;
      // 4) fallback: swap cell or any
      if(!chosen && swapCells){ const sw=swapCells.filter(o=>cellMap.has(o.r*COLS+o.c)).map(o=>({p:o,k:o.r*COLS+o.c})); chosen=sw[0]||null; }
      if(!chosen) chosen=cands[0];
      spawnKey=chosen.k;
      spawns.push({r:chosen.p.r, c:chosen.p.c, t:type, sp:kind});
    }
    cellMap.forEach((p,k)=>{ if(k!==spawnKey && !clearSet.has(k)){ clearSet.add(k); clear.push(p); } });
  }
  return {clear:clear, spawns:spawns};
}

/* ---------- special swap combinations ---------- */
function specialCombo(ta, tb){
  if(!ta || !tb) return null;
  const a=ta.sp, b=tb.sp;
  if(!a && !b) return null;
  const isR=s=>s===SP.RH||s===SP.RV;
  if(a===SP.PRISM && b===SP.PRISM) return 'prism+prism';
  if(a===SP.PRISM || b===SP.PRISM){
    const other = a===SP.PRISM ? tb : ta;
    if(other.sp===0) return 'prism+normal:'+other.t;
    if(isR(other.sp)) return 'prism+rocket:'+other.t;
    if(other.sp===SP.BOMB) return 'prism+bomb:'+other.t;
    return null;
  }
  if(isR(a) && isR(b)) return 'rocket+rocket';
  if((isR(a)&&b===SP.BOMB)||(a===SP.BOMB&&isR(b))) return 'rocket+bomb';
  if(a===SP.BOMB && b===SP.BOMB) return 'bomb+bomb';
  return null;
}

/* ---------- the big clear resolver (BFS chain reactions) ---------- */
function doClear(cells, opts){
  opts=opts||{};
  const q=cells.slice();
  const queued=new Set(); q.forEach(p=>queued.add(p.r*COLS+p.c));
  const cleared=new Map(); const crateHit=new Set();
  const push=(r,c)=>{ if(r<0||r>=ROWS||c<0||c>=COLS) return; const k=r*COLS+c; if(!queued.has(k)){ queued.add(k); q.push({r:r,c:c}); } };
  let guard=0; let spBomb=0, spRocket=0, spPrism=0;
  while(q.length && guard++<5000){
    const p=q.shift(); const k=p.r*COLS+p.c;
    if(cleared.has(k)) continue;
    if(crateG[p.r][p.c]>0){ cleared.set(k,{crate:true, r:p.r, c:p.c}); crateHit.add(k); continue; }
    const tl=grid[p.r][p.c];
    if(!tl){ cleared.set(k,{empty:true}); continue; }
    cleared.set(k,{r:p.r, c:p.c, tl:tl});
    if(tl.sp===SP.RH){
      addBeam('h', p.r); spRocket++;
      for(let c=0;c<COLS;c++) push(p.r, c);
      for(let c=0;c<COLS;c++) burstTrail(p.r, c, tl.t, 3);
      addFlash(0.07); addHitstop(0.022); addShake(3.4, 0.2);
    } else if(tl.sp===SP.RV){
      addBeam('v', p.c); spRocket++;
      for(let r=0;r<ROWS;r++) push(r, p.c);
      for(let r=0;r<ROWS;r++) burstTrail(r, p.c, tl.t, 3);
      addFlash(0.07); addHitstop(0.022); addShake(3.4, 0.2);
    } else if(tl.sp===SP.BOMB){
      addRingHit(p.r, p.c, 1.25); addRingHit(p.r, p.c, 0.72);
      addSparkleBurst(p.r, p.c, 16);
      for(let dr=-1;dr<=1;dr++) for(let dc=-1;dc<=1;dc++) push(p.r+dr, p.c+dc);
      addFlash(0.17); addHitstop(0.048); addShake(7.2, 0.28); spBomb++;
    } else if(tl.sp===SP.PRISM){
      addRingHit(p.r, p.c, 2.1, true); addRingHit(p.r, p.c, 1.3, true);
      addSparkleBurst(p.r, p.c, 26);
      const col=(opts.prismColor!=null? opts.prismColor : mostCommonType());
      for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ const tt=grid[r][c]; if(tt && tt.t===col && tt.sp!==SP.PRISM) push(r,c); }
      addFlash(0.25); addHitstop(0.065); addShake(8, 0.32); spPrism++;
    }
  }

  let wavePts=0, gemsCleared=0, cxs=0, cys=0, specials=0, iceBroke=false, cratesBroken=0, ringCi=-1;
  const mult=Math.max(1, Math.min(S.combo, 10));
  const feb=(S.feverActive && !S.finishing)?2:1; // workshop fever: every point counts double
  cleared.forEach(e=>{
    if(e.crate || e.empty || !e.tl) return;
    const r=e.r, c=e.c, tl=e.tl;
    if(ringCi<0 && tl.t>=0 && tl.sp!==SP.PRISM) ringCi=tl.t;
    // adjacent crates crack
    for(let d=0;d<4;d++){ const rr=r+(d===0?1:d===1?-1:0), cc=c+(d===2?1:d===3?-1:0);
      if(rr>=0&&rr<ROWS&&cc>=0&&cc<COLS&&crateG[rr][cc]>0) crateHit.add(rr*COLS+cc); }
    addPop(r, c, tl);
    burstGems(r, c, tl.t, tl.sp?18:11);
    if(tl.sp) specials++;
    const pts=((50*mult)+(tl.sp?40*mult:0))*feb;
    wavePts+=pts; gemsCleared++; cxs+=c; cys+=r;
    if(tl.sp!==SP.PRISM && tl.t>=0) bumpGoal('collect', tl.t);
    if(iceG[r][c]>0){ iceG[r][c]--; addBreakFx(r,c,'ice'); if(iceG[r][c]===0){ bumpGoal('ice'); iceBroke=true; } }
    grid[r][c]=null;
  });
  crateHit.forEach(k=>{
    const r=(k/COLS)|0, c=k%COLS;
    if(crateG[r][c]>0){ crateG[r][c]=0; cratesBroken++; wavePts+=100*mult*feb; bumpGoal('crate'); addBreakFx(r,c,'crate'); }
  });
  if(cratesBroken) playSfx('crate',{delay:40});
  if(iceBroke) playSfx('crack',{delay:20, vol:0.8});

  if(opts.spawns && opts.spawns.length){
    opts.spawns.forEach(sp=>{
      const tl=grid[sp.r][sp.c]; if(!tl) return;
      tl.sp=sp.sp; tl.t = (sp.sp===SP.PRISM) ? -1 : sp.t; tl.spawnAnim=0.42;
      addRingHit(sp.r, sp.c, 0.8, sp.sp===SP.PRISM);
      addSparkleBurst(sp.r, sp.c, sp.sp===SP.PRISM?26:14);
      addFlash(0.08); addShake(2.2, 0.18);
      playSfx('create',{delay:70});
    });
  }

  S.score+=wavePts;
  if(wavePts>0){
    S.scorePulse=0.3;
    S.stats.clears++; if(specials) S.stats.specials+=specials;
  }
  if(S.combo>S.stats.maxCombo) S.stats.maxCombo=S.combo;
  if(gemsCleared>0||cratesBroken>0){
    // short impact freeze on every clear wave, deeper as the chain builds
    addHitstop(0.024 + 0.011*Math.min(S.combo,6) + ((spBomb||spPrism)?0.022:0));
    addShake(1.5 + Math.min(2.6, gemsCleared*0.16), 0.16);
    // cascade shockwave ring(s) radiating from the cleared group
    const ax=L.bx+((gemsCleared? cxs/gemsCleared : 3.5)+0.5)*L.cell, ay=L.by+((gemsCleared? cys/gemsCleared : 3.5)+0.5)*L.cell;
    const rrad=1.0 + Math.min(2.4, gemsCleared*0.17) + Math.min(1.3, (S.combo-1)*0.2);
    S.rings.push({x:ax, y:ay, t:0, dur:0.36+Math.min(0.22,(S.combo-1)*0.05), r1:L.cell*rrad*1.9, rainbow:(S.combo>=5), ci:(ringCi<0?6:ringCi)});
    S.stats.cascadeRings++;
    if(S.combo>=3){ S.rings.push({x:ax, y:ay, t:0, dur:0.5, delay:0.07, r1:L.cell*(rrad+0.95)*1.9, rainbow:true, ci:6}); S.stats.cascadeRings++; }
    if(S.feverActive && !S.finishing){ addSparkleBurst(Math.min(ROWS-1, Math.max(0, Math.round(cys/Math.max(1,gemsCleared)))), Math.min(COLS-1, Math.max(0, Math.round(cxs/Math.max(1,gemsCleared)))), 8); }
  }
  // workshop fever gauge fills with everything cleared (frozen while fever is running)
  if(!S.feverActive && !S.finishing){
    const fgain=gemsCleared*FEVER_GAIN_GEM + cratesBroken*FEVER_GAIN_CRATE + specials*FEVER_GAIN_SPECIAL;
    if(fgain>0) addFever(fgain);
  }
  playComboChime(S.combo, 0.5+Math.min(0.28, (S.combo-1)*0.04));
  if(wavePts>0 && gemsCleared>0){
    const px=L.bx+((cxs/gemsCleared)+0.5)*L.cell, py=L.by+((cys/gemsCleared)+0.5)*L.cell;
    addPopup(px, py-6, '+'+fmt(wavePts), S.combo>=4?'#ffd23e':(S.combo>=2?'#ffe37a':'#ffffff'), S.combo>=3?29:23);
    if(S.combo>=2) addPopup(px+L.cell*1.05, py+L.cell*0.55, '×'+S.combo, '#ffd76a', 19);
    if(feb>1) addPopup(px-L.cell*1.05, py+L.cell*0.55, '피버×2', '#ffb347', 17);
  }
  const nCh=Math.min(4, gemsCleared);
  for(let i=0;i<nCh;i++) playSfx('chime',{rate:chimeRate(S.combo-1+i), delay:i*34, vol:0.55});
  if(specials && gemsCleared){
    // specials add their own spark sounds
    if(spBomb) addSfxDelayed('bomb', 20);
    if(spRocket) addSfxDelayed('rocket', 10);
    if(spPrism) addSfxDelayed('prism', 10);
  }
  if(S.combo>=2){
    if(S.combo>S.stats.maxCombo) S.stats.maxCombo=S.combo;
    playSfx('comboUp',{rate:Math.min(1.5, 1+0.045*(S.combo-2)), delay:16, vol:0.95});
    playSfx('combo',{rate:chimeRate(S.combo-1), delay:26});
    addComboBanner(S.combo);
    addShake(2.2+Math.min(9, S.combo*1.5), 0.24);
    if(S.combo>=3) addFlash(0.05+0.02*S.combo);
  }
  return {gems:gemsCleared, pts:wavePts};
}
function clearedHasSpecial(cleared, sp){
  let has=false; cleared.forEach(e=>{ if(e.tl && e.tl.sp===sp) has=true; }); return has;
}
function addSfxDelayed(name, ms){ waitThen(ms/1000, ()=>playSfx(name)); }

/* ---------- workshop fever gauge + fever time ---------- */
function addFever(amount){
  if(S.feverActive || S.finishing || S.fever>=100) return;
  S.fever=clamp(S.fever+amount, 0, 100);
  S.feverPulse=0.28;
  if(S.fever>=100 && !S.feverPending){
    S.feverPending=true;
    waitThen(0.22, ()=>{
      S.feverPending=false;
      if(S.fever>=100 && !S.feverActive && !S.finishing && S.phase!=='over' && !S.overlay) triggerFever();
    });
  }
}
function triggerFever(){
  if(S.feverActive || S.finishing) return false;
  S.feverActive=true; S.feverT=FEVER_DUR; S.fever=100; S.feverPending=false;
  S.stats.feverTriggers++;
  addBanner('공방 피버 타임!', '×2 점수 폭주 · 보너스 특수 보석!', 1.5, '#ffe27a');
  addFlash(0.36); addShake(6.5, 0.3); addHitstop(0.05);
  playSfx('bonus'); addSfxDelayed('create', 50);
  // bonus special jewel drops in
  const cands=[];
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ const tl=grid[r][c]; if(tl && tl.sp===0 && tl.t>=0 && crateG[r][c]===0) cands.push({r:r,c:c}); }
  if(cands.length){
    const p=cands[rnd(cands.length)], tl=grid[p.r][p.c];
    const kinds=[SP.RH,SP.RV,SP.BOMB];
    tl.sp=kinds[rnd(kinds.length)]; tl.spawnAnim=0.5;
    S.stats.feverSpecials++;
    addRingHit(p.r, p.c, 1.0); addSparkleBurst(p.r, p.c, 18);
  }
  for(let k=0;k<6;k++) S.rings.push({x:L.bx+Math.random()*L.boardW, y:L.by+Math.random()*L.boardW, t:0, dur:0.5, delay:k*0.05, r1:L.cell*(1.6+Math.random()*0.8), rainbow:true, ci:6});
  return true;
}
function endFever(){
  if(!S.feverActive) return;
  S.feverActive=false; S.feverT=0; S.fever=0;
  addToast('피버 타임 종료!');
  playSfx('select',{vol:0.6});
}

/* ---------- match windup (squash anticipation) then clear ---------- */
function beginSquash(cells, dur){
  S.squash.clear();
  if(!cells) return;
  for(const p of cells){
    const tl=grid[p.r] && grid[p.r][p.c];
    if(!tl) continue;
    S.squash.set(p.r*COLS+p.c, {t:0, dur: tl.sp===SP.PRISM ? dur*0.55 : dur});
  }
  if(S.squash.size) S.stats.squashes++;
}
function queueMatchClear(mres, opts, windup){
  const wd=(windup===undefined)? clamp(WINDUP_BASE-(S.combo-1)*0.012, 0.065, WINDUP_BASE) : windup;
  if(wd<=0){ doClear(mres.clear, opts); waitThen(0.27, doGravity); return; }
  S.phase='busy';
  beginSquash(mres.clear, wd);
  waitThen(wd, ()=>{
    S.squash.clear();
    doClear(mres.clear, opts);
    waitThen(0.27, doGravity);
  });
}

/* ---------- gravity & refill ---------- */
function doGravity(){
  let maxDur=0.12;
  for(let c=0;c<COLS;c++){
    let r=ROWS-1;
    while(r>=0){
      if(crateG[r][c]>0){ r--; continue; }
      // find segment [segTop..segBot] of non-crate cells ending at r
      const segBot=r; let segTop=r;
      while(segTop-1>=0 && crateG[segTop-1][c]===0) segTop--;
      let w=segBot;
      for(let rr=segBot; rr>=segTop; rr--){
        const tl=grid[rr][c];
        if(tl){
          if(w!==rr){
            grid[w][c]=tl; grid[rr][c]=null;
            const dist=w-rr;
            tl.fall={fr:rr, t:0, dur:0.13+dist*0.045};
            if(tl.fall.dur>maxDur) maxDur=tl.fall.dur;
          }
          w--;
        }
      }
      // spawn new tiles for remaining empty cells segTop..w
      for(let rr=w; rr>=segTop; rr--){
        const k=w-rr;
        const fr=segTop-1-Math.min(k, 3); // stack just above the segment
        const nt=newTile(rnd(TYPES));
        const dist=rr-fr;
        nt.fall={fr:fr, t:0, dur:0.15+dist*0.038};
        if(nt.fall.dur>maxDur) maxDur=nt.fall.dur;
        grid[rr][c]=nt;
      }
      r=segTop-1;
    }
  }
  S.phase='falling'; S.fallT=0; S.fallDur=maxDur;
}

function updateFall(dt){
  if(S.phase!=='falling') return;
  S.fallT+=dt;
  let done=true;
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
    const tl=grid[r][c];
    if(tl && tl.fall){ tl.fall.t+=dt; if(tl.fall.t>=tl.fall.dur) tl.fall=null; }
  }
  if(S.fallT>=S.fallDur){
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ const tl=grid[r][c]; if(tl) tl.fall=null; }
    afterFall();
  }
}
function afterFall(){
  const mres=processMatches(null);
  if(mres && (mres.clear.length>0 || mres.spawns.length>0)){
    S.combo=Math.min(S.combo+1, 30);
    S.phase='busy';
    queueMatchClear(mres, {spawns:mres.spawns});
  } else {
    settle();
  }
}

/* ---------- shuffle ---------- */
function shuffleBoard(){
  const tiles=[];
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) if(grid[r][c]) tiles.push(grid[r][c]);
  for(let tries=0;tries<80;tries++){
    const pairs=tiles.map(tl=>({t:tl.t, sp:tl.sp}));
    for(let i=pairs.length-1;i>0;i--){ const j=rnd(i+1); const tmp=pairs[i]; pairs[i]=pairs[j]; pairs[j]=tmp; }
    tiles.forEach((tl,i)=>{ tl.t=pairs[i].t; tl.sp=pairs[i].sp; tl.spawnAnim=0.35; });
    if(findRuns().length===0 && findValidMove()) break;
  }
}
function autoShuffle(){
  S.phase='busy'; S.sel=null; S.hint=null;
  addBanner('이동할 수 있는 수가 없어요!', '보드를 다시 섞습니다', 1.15, '#ffe27a');
  playSfx('shuffle');
  waitThen(0.55, ()=>{
    shuffleBoard(); S.shuffleFx=0.55; playSfx('create',{vol:0.7});
    waitThen(0.55, ()=>{
      const mres=processMatches(null);
      if(mres && (mres.clear.length>0 || mres.spawns.length>0)){ S.combo=1; queueMatchClear(mres,{spawns:mres.spawns}); }
      else settle();
    });
  });
}

/* ---------- settle / win / lose ---------- */
function settle(){
  if(S.phase==='over' || S.overlay) return;
  if(goalsDone()){ victory(); return; }
  if(S.moves<=0){ fail(); return; }
  if(!findValidMove()){ autoShuffle(); return; }
  S.phase='idle'; S.idleT=0; S.hint=null; S.combo=0;
}
function consumeMove(){
  S.moves=Math.max(0, S.moves-1);
  S.movesPulse=0.34;
}
function victory(){
  S.phase='busy'; S.sel=null; S.hint=null; S.combo=0; S.idleT=0; S.finishing=true;
  const st=S.stage; const rem=Math.max(0,S.moves);
  addBanner('STAGE CLEAR!', st.n+'번 스테이지 클리어', 1.6, '#ffe27a');
  playSfx('win'); addShake(4); addFlash(0.2);
  for(let i=0;i<12;i++) addFirework();
  for(let i=0;i<14;i++) addConfetti();
  if(rem>0){
    S.bonus={left:rem, t:0.9, total:rem};
    addBanner2('남은 이동 보너스 피버! +'+rem, 1.7);
  } else {
    waitThen(1.15, ()=>showResult(true));
  }
}
function fail(){
  S.phase='busy'; S.sel=null; S.hint=null; S.combo=0; S.finishing=true;
  addBanner('아쉬워요…', '이동 횟수가 끝났어요', 1.2, '#ffb3b3');
  playSfx('fail');
  waitThen(1.0, ()=>showResult(false));
}
function updateBonus(dt){
  if(!S.bonus) return;
  const b=S.bonus; b.t-=dt;
  if(b.t<=0 && b.left>0){
    b.left--; S.moves=b.left; S.score+=150; S.movesPulse=0.3;
    const r=rnd(ROWS), c=rnd(COLS);
    addPopup(L.bx+(c+0.5)*L.cell, L.by+(r+0.5)*L.cell, '+150', '#ffe27a', 23);
    addFirework(r, c); addShake(2.5);
    const idx=b.total-b.left;
    playSfx('chime',{rate:chimeRate(2+idx), vol:0.9}); playSfx('bonus',{rate:1+0.035*idx, vol:0.55, delay:20});
    b.t=0.17;
    if(b.left===0){ S.bonus=null; waitThen(0.8, ()=>showResult(true)); }
  }
}
function showResult(win){
  S.bonus=null;
  const st=S.stage, idx=S.stageIdx;
  let stars=0; if(win){ stars=1+(S.score>=st.s2?1:0)+(S.score>=st.s3?1:0); }
  const prevBest=PROG.best[idx]|0;
  const prevStars=PROG.stars[idx]|0;
  const newRecord=win && S.score>prevBest;
  S.result={win:win, stars:stars, score:S.score, best:Math.max(prevBest,S.score), newRecord:newRecord,
    maxCombo:S.stats.maxCombo|0, newStars: win && stars>prevStars, prevStars:prevStars, stageNo:st.n};
  if(win){
    PROG.best[idx]=Math.max(prevBest,S.score);
    PROG.stars[idx]=Math.max(prevStars,stars);
    writeStageKeys(idx, PROG.best[idx], PROG.stars[idx]);
    if(idx+2>PROG.unlocked) PROG.unlocked=Math.min(STAGES.length, idx+2);
    saveProgress();
  }
  S.overlay = win?'result':'fail'; S.ovAnim=0; S.resCount=0; S.phase='over'; S.overlayT=0; S.starChimes=0;
  if(win){ for(let i=0;i<22;i++) addConfetti(); playSfx('create',{vol:0.8}); }
}

/* ---------- special combination executor ---------- */
function execSpecialCombo(combo, a, b){
  const ta=grid[b.r][b.c], tb=grid[a.r][a.c];
  const cells=[]; let prismColor=null;
  const add=(r,c)=>{ if(r>=0&&r<ROWS&&c>=0&&c<COLS) cells.push({r:r,c:c}); };
  S.stats.shocks++;
  let bText='', bSub='';
  if(combo==='rocket+rocket'){
    if(ta) ta.sp=SP.RH; if(tb) tb.sp=SP.RV;
    add(b.r,b.c); add(a.r,a.c);
    addRingHit(a.r, a.c, 1.1); addRingHit(b.r, b.c, 1.1);
    addShake(13, 0.34); addFlash(0.44); addHitstop(0.06); playSfx('rocket');
    bText='더블 로켓 종횡 폭발!'; bSub='가로+세로 한 번에!';
  } else if(combo==='rocket+bomb'){
    for(let d=-1;d<=1;d++){ for(let c=0;c<COLS;c++) add(b.r+d,c); for(let r=0;r<ROWS;r++) add(r,b.c+d); }
    addBeam('h', b.r); addBeam('v', b.c);
    addRingHit(b.r, b.c, 2.2); addRingHit(b.r, b.c, 1.4); addSparkleBurst(b.r, b.c, 26);
    addShake(18, 0.38); addFlash(0.62); addHitstop(0.09); playSfx('bomb'); playSfx('rocket',{delay:70});
    bText='로켓+폭탄 십자 대폭발!'; bSub='세 줄을 통째로 날려요!';
  } else if(combo==='bomb+bomb'){
    for(let dr=-2;dr<=2;dr++) for(let dc=-2;dc<=2;dc++) add(b.r+dr, b.c+dc);
    addRingHit(b.r, b.c, 2.6); addRingHit(b.r, b.c, 1.55); addSparkleBurst(b.r, b.c, 30);
    addShake(21, 0.4); addFlash(0.66); addHitstop(0.105); playSfx('bomb'); playSfx('bomb',{delay:90, vol:0.8});
    bText='폭탄+폭탄 연쇄 대폭발!'; bSub='5×5 초토화!';
  } else if(combo.indexOf('prism+normal:')===0){
    prismColor=+combo.split(':')[1]; add(b.r,b.c); add(a.r,a.c);
    addShake(10, 0.32); addFlash(0.46); addHitstop(0.068); playSfx('prism'); addRingHit(b.r,b.c,2.4,true); addRingHit(b.r,b.c,1.5,true);
    bText='프리즘 폭발!'; bSub=GEM_NAMES[prismColor]+' 보석 모두 소멸!';
  } else if(combo.indexOf('prism+rocket:')===0 || combo.indexOf('prism+bomb:')===0){
    const isR=combo.indexOf('prism+rocket:')===0; prismColor=+combo.split(':')[1];
    let k=0;
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ const tl=grid[r][c]; if(tl && tl.t===prismColor && tl.sp===0){ tl.sp = isR ? ((k++%2)?SP.RV:SP.RH) : SP.BOMB; tl.spawnAnim=0.4; } }
    add(b.r,b.c); add(a.r,a.c);
    addRingHit(b.r, b.c, 2.2, true); addSparkleBurst(b.r, b.c, 22);
    addShake(14, 0.34); addFlash(0.54); addHitstop(0.08); playSfx('prism'); playSfx(isR?'rocket':'bomb',{delay:280});
    bText='프리즘+특수 연쇄 폭발!'; bSub='모든 '+GEM_NAMES[prismColor]+' 보석이 특수 보석으로!';
  } else if(combo==='prism+prism'){
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ if(crateG[r][c]>0 || grid[r][c]) add(r,c); }
    addRingHit(b.r, b.c, 3.0, true); addRingHit(b.r, b.c, 1.9, true); addSparkleBurst(b.r, b.c, 38);
    addShake(26, 0.46); addFlash(0.78); addHitstop(0.135); playSfx('prism'); playSfx('bomb',{delay:240});
    bText='프리즘+프리즘 무지개 대폭발!'; bSub='보드 전체 소멸!';
  }
  if(bText){
    addBanner(bText, bSub, 1.28, '#fff0a8');
    S.stats.specialBanners++;
    // extra golden core flash at the junction so special combos read as the biggest hit on screen
    addSparkleBurst(b.r, b.c, 14);
  }
  doClear(cells, {prismColor:prismColor});
  waitThen(0.32, doGravity);
}

/* ---------- timers ---------- */
function waitThen(delay, fn){ S.timers.push({left:delay, fn:fn}); }
function runTimers(dt){
  for(let i=0;i<S.timers.length;i++){
    const tm=S.timers[i]; tm.left-=dt;
    if(tm.left<=0){ S.timers.splice(i,1); i--; try{ tm.fn(); }catch(e){ console.error(e); } }
  }
}

/* ---------- stages ---------- */
function startStage(idx){
  idx=clamp(idx,0,STAGES.length-1);
  const st=STAGES[idx];
  S.scene='play'; S.stageIdx=idx; S.stage=st; S.selIdx=idx;
  S.score=0; S.moves=st.moves; S.combo=0; S.movesPulse=0; S.sel=null; S.hint=null; S.idleT=0; S.validMoves=null;
  S.swapAnim=null; S.fallT=0; S.fallDur=0; S.bonus=null; S.result=null;
  S.pops.length=0; S.parts.length=0; S.rings.length=0; S.beams.length=0; S.popups.length=0; S.flashes.length=0;
  S.banner=null; S.banner2=null; S.toast=null; S.comboB=null; S.timers.length=0; S.paused=false;
  S.hitstop=0; S.scorePulse=0; S.invalidFx.length=0; S.dragTrail=null; dragging=null;
  S.stats={hitstops:0, maxCombo:0, clears:0, shocks:0, specials:0, cascadeRings:0, feverTriggers:0, feverSpecials:0, specialBanners:0, comboChimes:0, squashes:0};
  S.fever=0; S.feverActive=false; S.feverT=0; S.feverPulse=0; S.feverPending=false; S.finishing=false;
  S.squash.clear(); S.chimeLog.length=0; S.lastChime=null;
  S.overlay='intro'; S.ovAnim=0; S.overlayT=0; S.phase='busy';
  S.shuffleFx=0; S.shakeT=0; S.shakeMag=0; S.goalFlash=0; S.boardFlash=0;
  makeBoard(st); buildGoals(st); S.hit.length=0;
  if(A.unlocked) startBgm();
  invalidateBg();
}
function retryStage(){ startStage(S.stageIdx); }
function nextStage(){ if(S.stageIdx+1<STAGES.length) startStage(S.stageIdx+1); }
function gotoTitle(){ S.scene='title'; S.overlay=null; S.paused=false; S.phase='busy'; S.timers.length=0; S.sel=null; S.validMoves=null; S.hint=null; S.dragTrail=null; dragging=null; S.hit.length=0; invalidateBg(); }
function gotoSelect(){ S.scene='select'; S.overlay=null; S.paused=false; S.phase='busy'; S.timers.length=0; S.selIdx=clamp(S.stageIdx,0,STAGES.length-1); S.sel=null; S.validMoves=null; S.hint=null; S.dragTrail=null; dragging=null; S.hit.length=0; invalidateBg(); }
/* =====================================================================
   FX — pooled particles, rings, beams, pops, popups, banners, shake
   ===================================================================== */
const PARTS=[]; for(let i=0;i<440;i++) PARTS.push({alive:false});
const MOTES=[]; for(let i=0;i<28;i++) MOTES.push({x:Math.random(), y:Math.random(), r:2+Math.random()*5, sp:0.008+Math.random()*0.022, ph:Math.random()*6.28, ci:rnd(6)});

function spawnPart(x,y,vx,vy,g,drag,life,size,rot,vr,kind,ci,alpha){
  for(let i=0;i<PARTS.length;i++){
    const p=PARTS[i];
    if(!p.alive){ p.alive=true; p.x=x; p.y=y; p.vx=vx; p.vy=vy; p.g=g; p.drag=drag; p.life=life; p.max=life; p.size=size; p.rot=rot; p.vr=vr; p.kind=kind; p.ci=ci; p.alpha=alpha; return p; }
  }
  return null;
}
function cellCx(c){ return L.bx+(c+0.5)*L.cell; }
function cellCy(r){ return L.by+(r+0.5)*L.cell; }

function burstGems(r,c,type,n){
  const cx=cellCx(c), cy=cellCy(r), cs=L.cell;
  const ci=(type>=0 && type<TYPES)?type:rnd(6);
  for(let i=0;i<n;i++){
    const a=Math.random()*6.283, sp=(0.9+Math.random()*3.7)*cs;
    const rk=Math.random();
    const kind = rk<0.28?3:(rk<0.58?1:(rk<0.82?2:0));
    spawnPart(cx+(Math.random()-0.5)*cs*0.3, cy+(Math.random()-0.5)*cs*0.3,
      Math.cos(a)*sp, Math.sin(a)*sp - cs*0.9, kind===3?cs*9.5:cs*7.5, kind===3?1.5:2.2, kind===3?0.34+Math.random()*0.32:0.42+Math.random()*0.4,
      kind===3?cs*(0.15+Math.random()*0.2):cs*(0.10+Math.random()*0.2), Math.random()*6.28, (Math.random()-0.5)*(kind===3?13:9), kind,
      kind===2?(Math.random()<0.5?6:7):ci, 0.95);
  }
  // center impact flash
  spawnPart(cx, cy, 0, 0, 0, 0, 0.2, cs*0.46, 0, 0.5, 1, 6, 0.95);
}
function burstTrail(r,c,type,n){
  const cx=cellCx(c), cy=cellCy(r), cs=L.cell;
  const ci=(type>=0&&type<TYPES)?type:rnd(6);
  for(let i=0;i<n;i++){
    spawnPart(cx+(Math.random()-0.5)*cs*0.7, cy+(Math.random()-0.5)*cs*0.7,
      (Math.random()-0.5)*cs*1.6, (Math.random()-0.5)*cs*1.6, 0, 3, 0.3+Math.random()*0.3,
      cs*(0.1+Math.random()*0.16), Math.random()*6.28, (Math.random()-0.5)*6, 1, i%2?ci:6, 0.9);
  }
}
function addSparkleBurst(r,c,n){
  const cx=cellCx(c), cy=cellCy(r), cs=L.cell;
  for(let i=0;i<n;i++){
    const a=Math.random()*6.283, sp=(1.2+Math.random()*3.2)*cs;
    spawnPart(cx, cy, Math.cos(a)*sp, Math.sin(a)*sp, cs*2, 2.5, 0.45+Math.random()*0.4,
      cs*(0.12+Math.random()*0.2), Math.random()*6.28, (Math.random()-0.5)*8, Math.random()<0.5?1:2, Math.random()<0.4?7:rnd(6), 1);
  }
}
function addPop(r,c,tl){
  S.pops.push({r:r, c:c, t:0, dur:0.36, t0:tl.t, sp:tl.sp});
  if(S.pops.length>70) S.pops.splice(0, S.pops.length-70);
}
function addBreakFx(r,c,kind){
  const cx=cellCx(c), cy=cellCy(r), cs=L.cell;
  const n=kind==='ice'?10:12;
  for(let i=0;i<n;i++){
    const a=Math.random()*6.283, sp=(1+Math.random()*2.8)*cs;
    if(kind==='ice') spawnPart(cx+(Math.random()-0.5)*cs*0.6, cy+(Math.random()-0.5)*cs*0.6, Math.cos(a)*sp, Math.sin(a)*sp-cs, cs*8, 2, 0.4+Math.random()*0.3, cs*(0.12+Math.random()*0.2), Math.random()*6.28, (Math.random()-0.5)*8, Math.random()<0.5?2:0, Math.random()<0.6?8:6, 0.95);
    else spawnPart(cx+(Math.random()-0.5)*cs*0.6, cy+(Math.random()-0.5)*cs*0.6, Math.cos(a)*sp, Math.sin(a)*sp-cs, cs*9, 2, 0.45+Math.random()*0.35, cs*(0.14+Math.random()*0.2), Math.random()*6.28, (Math.random()-0.5)*9, Math.random()<0.4?1:0, 9, 0.95);
  }
}
function addRingHit(r,c,radCells,rainbow){
  S.rings.push({x:cellCx(c), y:cellCy(r), t:0, dur:0.42, r1:L.cell*radCells*1.9, rainbow:!!rainbow, ci:rainbow?6:rnd(6)});
  if(S.rings.length>40) S.rings.shift();
}
function addBeam(dir, idx){
  S.beams.push({dir:dir, idx:idx, t:0, dur:0.44});
  if(S.beams.length>24) S.beams.shift();
}
function addPopup(x,y,text,color,size){
  S.popups.push({x:x, y:y, text:text, color:color||'#fff', size:size||22, t:0, dur:0.95});
  if(S.popups.length>24) S.popups.shift();
}
function addBanner(text, sub, dur, color){
  S.banner={text:text, sub:sub||'', t:0, dur:dur||1.1, color:color||'#fff3c4'};
}
function addBanner2(text, dur){
  S.banner2={text:text, t:0, dur:dur||1.5};
}
function addToast(text){ S.toast={text:text, t:0, dur:1.3}; }
function addShake(mag, dur){
  S.shakeMag=Math.max(S.shakeMag, mag);
  const d=dur||0.28;
  S.shakeT=Math.max(S.shakeT, d); S.shakeDur=Math.max(0.05, S.shakeT);
}
function addFlash(a){ S.boardFlash=Math.max(S.boardFlash, a); }
function addHitstop(sec){ S.hitstop=Math.max(S.hitstop, Math.min(0.14, sec)); S.stats.hitstops++; }
function addComboBanner(n){
  const sub = n>=7 ? '전설의 연쇄!!!' : (n>=5 ? '폭발적 연쇄!!' : (n>=4 ? '화려한 연쇄!' : (n>=3 ? '불꽃 연쇄!' : '연쇄 콤보!')));
  S.comboB={n:n, sub:sub, t:0, dur: n>=5?1.28:(n>=3?1.08:0.95)};
}
function addInvalidFx(r,c){
  S.invalidFx.push({r:r, c:c, t:0, dur:0.34});
  if(S.invalidFx.length>8) S.invalidFx.shift();
}
function addFirework(r0,c0){
  const r=(r0===undefined)?rnd(ROWS):r0, c=(c0===undefined)?rnd(COLS):c0;
  const cx=cellCx(c), cy=cellCy(r), cs=L.cell;
  S.rings.push({x:cx, y:cy, t:0, dur:0.55, r1:cs*(1.2+Math.random()*0.8), rainbow:Math.random()<0.4, ci:rnd(10)});
  const n=16;
  for(let i=0;i<n;i++){
    const a=i/n*6.283+Math.random()*0.3, sp=(1.6+Math.random()*2.4)*cs;
    spawnPart(cx, cy, Math.cos(a)*sp, Math.sin(a)*sp, cs*4, 2.4, 0.55+Math.random()*0.4, cs*(0.12+Math.random()*0.18), Math.random()*6.28, (Math.random()-0.5)*8, Math.random()<0.5?1:2, [6,7,0,1,2,3,4,5][rnd(8)], 1);
  }
}
function addConfetti(){
  const cs=L.cell;
  spawnPart(Math.random()*W, -20-Math.random()*H*0.3, (Math.random()-0.5)*60, 60+Math.random()*120, 130, 0.6, 2.0+Math.random()*1.1, cs*(0.14+Math.random()*0.16), Math.random()*6.28, (Math.random()-0.5)*10, 1, [0,1,2,3,4,5,6,7][rnd(8)], 1);
}

function updateShake(dt){
  if(S.shakeT>0){
    S.shakeT-=dt;
    const k=Math.max(0, S.shakeT/Math.max(0.05, S.shakeDur))*S.shakeMag;
    S.shakeX=(Math.random()*2-1)*k; S.shakeY=(Math.random()*2-1)*k;
    if(S.shakeT<=0){ S.shakeMag=0; S.shakeX=0; S.shakeY=0; S.shakeDur=1; }
  }
}
function updateFx(dt){
  // pops
  for(let i=S.pops.length-1;i>=0;i--){ const p=S.pops[i]; p.t+=dt; if(p.t>=p.dur) S.pops.splice(i,1); }
  // match windup squash clocks (tiles waiting to pop)
  if(S.squash.size){ S.squash.forEach(v=>{ v.t+=dt; }); }
  // particles
  for(let i=0;i<PARTS.length;i++){
    const p=PARTS[i]; if(!p.alive) continue;
    p.life-=dt; if(p.life<=0){ p.alive=false; continue; }
    p.vy+=p.g*dt; p.x+=p.vx*dt; p.y+=p.vy*dt;
    if(p.drag>0){ const d=Math.max(0,1-p.drag*dt); p.vx*=d; }
    p.rot+=p.vr*dt;
  }
  // rings
  for(let i=S.rings.length-1;i>=0;i--){ const r=S.rings[i]; if(r.delay>0){ r.delay-=dt; continue; } r.t+=dt; if(r.t>=r.dur) S.rings.splice(i,1); }
  // beams
  for(let i=S.beams.length-1;i>=0;i--){ const b=S.beams[i]; b.t+=dt; if(b.t>=b.dur) S.beams.splice(i,1); }
  // popups
  for(let i=S.popups.length-1;i>=0;i--){ const p=S.popups[i]; p.t+=dt; if(p.t>=p.dur) S.popups.splice(i,1); }
  // invalid swap markers
  for(let i=S.invalidFx.length-1;i>=0;i--){ const x=S.invalidFx[i]; x.t+=dt; if(x.t>=x.dur) S.invalidFx.splice(i,1); }
  // banners
  if(S.banner){ S.banner.t+=dt; if(S.banner.t>=S.banner.dur) S.banner=null; }
  if(S.banner2){ S.banner2.t+=dt; if(S.banner2.t>=S.banner2.dur) S.banner2=null; }
  if(S.comboB){ S.comboB.t+=dt; if(S.comboB.t>=S.comboB.dur) S.comboB=null; }
  if(S.toast){ S.toast.t+=dt; if(S.toast.t>=S.toast.dur) S.toast=null; }
  if(S.boardFlash>0) S.boardFlash=Math.max(0, S.boardFlash-dt*1.6);
  if(S.movesPulse>0) S.movesPulse=Math.max(0,S.movesPulse-dt);
  if(S.goalFlash>0) S.goalFlash=Math.max(0,S.goalFlash-dt);
  if(S.scorePulse>0) S.scorePulse=Math.max(0,S.scorePulse-dt);
  if(S.feverPulse>0) S.feverPulse=Math.max(0,S.feverPulse-dt);
  if(S.shuffleFx>0) S.shuffleFx=Math.max(0,S.shuffleFx-dt);
  updateShake(dt);
}

/* ---------- asset loading & sprite caches ---------- */
const IMGKEYS=Object.keys(ASSETS);
function loadAll(done){
  let left=IMGKEYS.length, failed=[];
  IMGKEYS.forEach(k=>{
    const im=new Image();
    im.onload=()=>{ IMG[k]=im; if(--left===0) done(failed); };
    im.onerror=()=>{ failed.push(k); IMG[k]=null; if(--left===0) done(failed); };
    im.src=ASSETS[k];
  });
}
function mkCanvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
function fitCanvas(img, size){
  const c=mkCanvas(size,size), g=c.getContext('2d');
  g.imageSmoothingEnabled=true; g.imageSmoothingQuality='high';
  if(img) g.drawImage(img, 0,0, size,size);
  return c;
}
function tintCanvas(img, size, color){
  const c=fitCanvas(img, size), g=c.getContext('2d');
  g.globalCompositeOperation='source-in'; g.fillStyle=color; g.fillRect(0,0,size,size);
  return c;
}
function buildRainbowRing(size){
  const c=mkCanvas(size,size), g=c.getContext('2d');
  const R=size*0.5-2;
  g.lineWidth=size*0.09; g.lineCap='round';
  const N=36;
  for(let i=0;i<N;i++){
    g.beginPath(); g.strokeStyle='hsl('+(i*360/N)+',100%,64%)';
    g.arc(size/2, size/2, R, i/N*6.283-0.04, (i+1)/N*6.283+0.04); g.stroke();
  }
  return c;
}
function buildGlossMask(img, size){
  const c=fitCanvas(img, size), g=c.getContext('2d');
  g.globalCompositeOperation='source-atop';
  const lg=g.createLinearGradient(size*0.12, size*0.06, size*0.72, size*0.88);
  lg.addColorStop(0,'rgba(255,255,255,0.42)'); lg.addColorStop(0.3,'rgba(255,255,255,0.12)'); lg.addColorStop(0.56,'rgba(255,255,255,0)');
  g.fillStyle=lg; g.fillRect(0,0,size,size);
  g.strokeStyle='rgba(255,255,255,0.52)'; g.lineWidth=size*0.028; g.lineCap='round';
  g.beginPath(); g.moveTo(size*0.26, size*0.40); g.quadraticCurveTo(size*0.29, size*0.22, size*0.46, size*0.17); g.stroke();
  g.fillStyle='rgba(255,255,255,0.68)';
  g.beginPath(); g.ellipse(size*0.60, size*0.21, size*0.05, size*0.028, -0.45, 0, 6.283); g.fill();
  return c;
}
const RICH_SIZE=192, RICH_INNER=160;
function buildGemRich(img, ci){
  const RS=RICH_SIZE, IN=RICH_INNER, off=(RS-IN)/2;
  const c=mkCanvas(RS,RS), g=c.getContext('2d');
  g.imageSmoothingEnabled=true; g.imageSmoothingQuality='high';
  if(!img) return c;
  const halo=tintCanvas(img, IN, '#07030d');
  // soft colour bloom + crisp dark rim so each jewel stands out on the dark board
  g.save(); g.translate(RS/2, RS/2);
  g.shadowColor=GEM_COLORS[ci]; g.shadowBlur=9;
  g.globalAlpha=0.55; g.scale(1.055,1.055); g.drawImage(halo, -IN/2,-IN/2,IN,IN);
  g.restore();
  g.save(); g.translate(RS/2, RS/2); g.scale(1.02,1.02); g.globalAlpha=0.9; g.drawImage(halo, -IN/2,-IN/2,IN,IN); g.restore();
  g.drawImage(img, off, off, IN, IN);
  g.drawImage(buildGlossMask(img, IN), off, off, IN, IN);
  return c;
}
function buildSprites(){
  const GS=160;
  spr.gems=[]; for(let i=0;i<TYPES;i++) spr.gems[i]=fitCanvas(IMG['gem'+i], GS);
  spr.gemRich=[]; for(let i=0;i<TYPES;i++) spr.gemRich[i]=buildGemRich(IMG['gem'+i], i);
  spr.rocket=fitCanvas(IMG.rocket, GS); spr.bomb=fitCanvas(IMG.bomb, GS); spr.prism=fitCanvas(IMG.prism, GS);
  spr.crate=fitCanvas(IMG.crate, GS); spr.ice=fitCanvas(IMG.ice, GS);
  spr.orn=IMG.orn;
  // mini icons 48px
  spr.miniGem=[]; for(let i=0;i<TYPES;i++) spr.miniGem[i]=fitCanvas(IMG['gem'+i], 96);
  spr.miniIce=fitCanvas(IMG.ice, 96); spr.miniCrate=fitCanvas(IMG.crate, 96);
  // fx
  spr.glow=tintCanvas(IMG.glow, 128, '#ffffff');
  spr.glowGold=tintCanvas(IMG.glow, 128, '#ffd76a');
  spr.dot=[]; for(let i=0;i<TYPES;i++) spr.dot[i]=tintCanvas(IMG.dot, 48, GEM_COLORS[i]);
  spr.dot[6]=tintCanvas(IMG.dot, 48, '#fff6d8'); spr.dot[7]=tintCanvas(IMG.dot, 48, '#ffd24a');
  spr.dot[8]=tintCanvas(IMG.dot, 48, '#9fe9ff'); spr.dot[9]=tintCanvas(IMG.dot, 48, '#c98f57');
  spr.spark=[]; for(let i=0;i<TYPES;i++) spr.spark[i]=tintCanvas(IMG.sparkle, 64, GEM_COLORS[i]);
  spr.spark[6]=tintCanvas(IMG.sparkle, 64, '#ffffff'); spr.spark[7]=tintCanvas(IMG.sparkle, 64, '#ffe27a');
  spr.spark[8]=tintCanvas(IMG.sparkle, 64, '#bfefff'); spr.spark[9]=tintCanvas(IMG.sparkle, 64, '#d9a066');
  spr.ring=[]; for(let i=0;i<TYPES;i++) spr.ring[i]=tintCanvas(IMG.ring, 128, GEM_COLORS[i]);
  spr.ring[6]=tintCanvas(IMG.ring, 128, '#ffd76a');
  spr.ringWhite=tintCanvas(IMG.ring, 128, '#ffffff');
  spr.prismRing=buildRainbowRing(160);
  spr.beam=IMG.beam;
}
/* =====================================================================
   RENDER CORE — layout, cached backgrounds/board/buttons, icons, tiles, FX
   ===================================================================== */
let satEl=null, sabEl=null, cvEl=null, ctx=null;

function computeLayout(){
  L.W=W; L.H=H; L.safeT=satEl? (satEl.offsetHeight||0):0; L.safeB=sabEl? (sabEl.offsetHeight||0):0;
  L.portrait = W <= H*1.02;
  L.u = L.portrait ? clamp(W/390, 0.82, 1.65) : clamp(H/390, 0.82, 1.5);
  L.us = L.portrait ? L.u : Math.min(L.u, 1.3);
  const u=L.u;
  const FIT=8.295; // 8 cells + ornament overhang on both sides
  if(L.portrait){
    const top=L.safeT+3;
    L.topY=top; L.topH=clamp(Math.round(46*u), 44, 62);
    const hudY=top+L.topH+4;
    const hudH=clamp(Math.round(W*0.215), 74, 146);
    L.hud={x:8, y:hudY, w:W-16, h:hudH};
    const stripH=clamp(Math.round(W*0.102), 38, 64);
    L.strip={x:8, y:hudY+hudH+5, w:W-16, h:stripH};
    L.feverBtn={x:8, y:L.strip.y+stripH+5, w:W-16, h:44};
    const boardTop=L.feverBtn.y+44+6;
    const bottomLimit=H-L.safeB-8;
    const hintH=clamp(Math.round(50*Math.min(u,1.25)), 46, 62);
    const availH=bottomLimit-boardTop-hintH-14;
    let cell=Math.floor(Math.min((W-4)/FIT, availH/FIT));
    cell=Math.max(18, cell);
    L.cell=cell; L.boardW=cell*8;
    L.bx=Math.round((W-L.boardW)/2);
    L.by=boardTop+Math.round(Math.max(0,availH-L.boardW)*0.40);
    const hw=clamp(Math.round(178*u), 156, 250);
    L.hintBtn={x:Math.round((W-hw)/2), y:Math.min(L.by+L.boardW+12, bottomLimit-hintH), w:hw, h:hintH};
    L.boardPad=Math.max(4, Math.round(cell*0.15));
    L.side=null;
  } else {
    const us=L.us;
    const pw=clamp(Math.round(W*0.30), 250, 360);
    const py=L.safeT+6, ph=H-L.safeT-L.safeB-12;
    let cell=Math.floor(Math.min((W-24-pw-12)/FIT, ph/FIT));
    cell=Math.max(18, cell);
    L.cell=cell; L.boardW=cell*8;
    L.boardPad=Math.max(4, Math.round(cell*0.15));
    const blockW=L.boardW+2*L.boardPad;
    const groupW=pw+12+blockW;
    const gx=Math.round((W-groupW)/2);
    L.side={x:gx, y:py, w:pw, h:ph};
    L.bx=gx+pw+12+L.boardPad;
    L.by=py+Math.round((ph-L.boardW)/2);
    const hintH=clamp(Math.round(46*us), 46, 58);
    L.hintBtn={x:L.side.x+12, y:L.side.y+L.side.h-10-hintH, w:pw-24, h:hintH};
    // fever bar sits between the moves/score block and the goal list
    const dRow=clamp(Math.round(46*us), 44, 58);
    const rowY=py+Math.round(10*us);
    const blockY=rowY+dRow+56*us;
    const cd=clamp(Math.round(pw*0.30), 60, 96*us);
    L.feverBtn={x:L.side.x+12, y:Math.round(blockY+cd+8*us), w:pw-24, h:44};
    L.hud=null; L.strip=null; L.topY=0; L.topH=0;
  }
  L.ver++;
  bgCache.key='';
  buildBoardCache();
  buildLogo();
}

function drawCover(g, img, w, h, fx, fy, zoom){
  if(!img) return;
  const iw=img.width, ih=img.height;
  const s=Math.max(w/iw, h/ih)*(zoom||1);
  const dw=iw*s, dh=ih*s;
  g.drawImage(img, (w-dw)*(fx===undefined?0.5:fx), (h-dh)*(fy===undefined?0.5:fy), dw, dh);
}
function invalidateBg(){ bgCache.key=''; }
function ensureBg(){
  const bgIdx = S.scene==='play' && S.stage ? (S.stage.bg===1?1:0) : (S.scene==='select'?1:0);
  const key = S.scene+'|'+bgIdx+'|'+W+'x'+H+'|'+DPR;
  if(bgCache.key===key && bgCache.cv) return;
  bgCache.key=key;
  const c=mkCanvas(Math.max(2,Math.round(W*DPR)), Math.max(2,Math.round(H*DPR)));
  const g=c.getContext('2d'); g.scale(DPR,DPR);
  let img;
  if(S.scene==='title') img=IMG.title||IMG.bg0;
  else if(S.scene==='select') img=IMG.bg1||IMG.bg0;
  else img=(bgIdx===1?IMG.bg1:IMG.bg0)||IMG.title;
  drawCover(g, img, W, H, 0.5, S.scene==='title'?0.45:0.5, S.scene==='play'?1.06:1.0);
  // readability darkening
  const grd=g.createLinearGradient(0,0,0,H);
  if(S.scene==='title'){
    grd.addColorStop(0,'rgba(12,6,22,0.62)'); grd.addColorStop(0.3,'rgba(12,6,22,0.14)'); grd.addColorStop(0.55,'rgba(12,6,22,0.12)'); grd.addColorStop(1,'rgba(10,5,16,0.82)');
  } else if(S.scene==='play'){
    grd.addColorStop(0,'rgba(10,5,18,0.6)'); grd.addColorStop(0.3,'rgba(10,5,18,0.26)'); grd.addColorStop(0.7,'rgba(10,5,18,0.36)'); grd.addColorStop(1,'rgba(8,4,14,0.74)');
  } else {
    grd.addColorStop(0,'rgba(8,6,22,0.7)'); grd.addColorStop(0.4,'rgba(8,6,22,0.46)'); grd.addColorStop(1,'rgba(6,4,16,0.82)');
  }
  g.fillStyle=grd; g.fillRect(0,0,W,H);
  const vg=g.createRadialGradient(W/2,H/2, Math.min(W,H)*0.3, W/2,H/2, Math.max(W,H)*0.74);
  vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(4,2,10,0.6)');
  g.fillStyle=vg; g.fillRect(0,0,W,H);
  bgCache.cv=c;
}

/* ---------- board panel pre-render ---------- */
function drawOrn(g, cornerX, cornerY, size, sx, sy){
  const img=spr.orn; if(!img) return;
  const h=size*(img.height/img.width);
  g.save(); g.translate(cornerX, cornerY); g.scale(sx, sy);
  g.drawImage(img, 0, 0, size, h);
  g.restore();
}
function buildBoardCache(){
  const cw=L.boardW+2*L.boardPad;
  const c=mkCanvas(Math.max(2,Math.round(cw*DPR)), Math.max(2,Math.round(cw*DPR)));
  const g=c.getContext('2d'); g.scale(DPR,DPR);
  const x0=L.boardPad, y0=L.boardPad, bw=L.boardW, cs=L.cell, r=cs*0.34;
  // panel
  roundRect(g, x0-2, y0-2, bw+4, bw+4, r);
  const grd=g.createLinearGradient(0, y0, 0, y0+bw);
  grd.addColorStop(0,'rgba(58,31,62,0.88)'); grd.addColorStop(0.5,'rgba(32,16,40,0.9)'); grd.addColorStop(1,'rgba(18,9,26,0.92)');
  g.fillStyle=grd; g.fill();
  g.lineWidth=Math.max(2.2, cs*0.06); g.strokeStyle='rgba(255,214,130,0.62)'; g.stroke();
  roundRect(g, x0+3, y0+3, bw-6, bw-6, r-2); g.lineWidth=1.4; g.strokeStyle='rgba(255,232,170,0.22)'; g.stroke();
  // cell wells
  for(let rr=0; rr<ROWS; rr++) for(let cc=0; cc<COLS; cc++){
    const cx=x0+(cc+0.5)*cs, cy=y0+(rr+0.5)*cs, s=cs*0.92;
    roundRect(g, cx-s/2, cy-s/2, s, s, cs*0.22);
    g.fillStyle = ((rr+cc)&1) ? 'rgba(255,240,210,0.075)' : 'rgba(0,0,0,0.20)';
    g.fill();
    g.lineWidth=1; g.strokeStyle='rgba(255,255,255,0.05)'; g.stroke();
  }
  // corner ornaments (kept inside the cache canvas = screen edge)
  const os=cs*0.82, ex=os*0.14;
  drawOrn(g, x0-ex, y0-ex, os, 1, 1);
  drawOrn(g, x0+bw+ex, y0-ex, os, -1, 1);
  drawOrn(g, x0-ex, y0+bw+ex, os, 1, -1);
  drawOrn(g, x0+bw+ex, y0+bw+ex, os, -1, -1);
  boardCv=c;
}

/* ---------- logo pre-render ---------- */
function buildLogo(){
  const maxW=(L.portrait? Math.min(W*0.9, 580) : Math.min(W*0.44, 520));
  const cc=mkCanvas(8,8).getContext('2d');
  let size=maxW/4.5;
  cc.font=size+'px GWTitle';
  let tw=cc.measureText('보석 공방').width;
  if(tw>maxW*0.98) size*=maxW*0.98/tw;
  const subSize=size*0.36;
  const hgt=size*1.05+subSize*1.55+size*0.5;
  const c=mkCanvas(Math.max(2,Math.ceil(maxW*DPR)), Math.max(2,Math.ceil(hgt*DPR)));
  const g=c.getContext('2d'); g.scale(DPR,DPR);
  const cx=maxW/2;
  g.textAlign='center'; g.textBaseline='middle';
  // badge "매치 3"
  const badgeW=subSize*4.7, badgeH=subSize*1.62, byy=size*1.0;
  roundRect(g, cx-badgeW/2, byy, badgeW, badgeH, badgeH/2);
  g.fillStyle='rgba(44,18,50,0.86)'; g.fill();
  g.lineWidth=Math.max(2, subSize*0.12); g.strokeStyle='rgba(255,214,130,0.92)'; g.stroke();
  g.font=Math.round(subSize)+'px GWBody'; g.fillStyle='#ffe9a8';
  g.fillText('매 치 3', cx, byy+badgeH/2+1);
  // title
  g.font=size+'px GWTitle';
  const ty=size*0.56;
  g.save();
  g.shadowColor='rgba(255,150,50,0.95)'; g.shadowBlur=size*0.42; g.shadowOffsetY=size*0.05;
  g.lineWidth=size*0.17; g.strokeStyle='#3c1a08'; g.lineJoin='round'; g.strokeText('보석 공방', cx, ty);
  g.restore();
  const gr=g.createLinearGradient(0, size*0.02, 0, size*1.02);
  gr.addColorStop(0,'#fffbe8'); gr.addColorStop(0.42,'#ffe27a'); gr.addColorStop(0.78,'#ffb33e'); gr.addColorStop(1,'#ff9440');
  g.lineWidth=size*0.055; g.strokeStyle='#4a1f08'; g.lineJoin='round'; g.strokeText('보석 공방', cx, ty);
  g.fillStyle=gr; g.fillText('보석 공방', cx, ty);
  // sparkle accents baked
  if(IMG.sparkle){
    g.save(); g.globalCompositeOperation='lighter';
    const sp=tintCanvas(IMG.sparkle, 64, '#fff6c8');
    g.drawImage(sp, cx-tw/2- size*0.42, ty-size*0.42, size*0.42, size*0.42);
    g.drawImage(sp, cx+tw/2- size*0.06, ty-size*0.2, size*0.3, size*0.3);
    g.restore();
  }
  L.logo={cv:c, w:maxW, h:hgt};
}

/* ---------- cached button textures (no per-frame gradients) ---------- */
const TEX=new Map();
function btnTex(kind, w, h, r){
  const key=kind+'_'+Math.round(w)+'x'+Math.round(h)+'_'+Math.round(r)+'_'+DPR;
  let t=TEX.get(key); if(t) return t;
  const c=mkCanvas(Math.max(2,Math.round(w*DPR)), Math.max(2,Math.round(h*DPR)));
  const g=c.getContext('2d'); g.scale(DPR,DPR);
  if(kind==='gold'){
    roundRect(g,1.5,1.5,w-3,h-3,r);
    const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'#fff3b0'); gr.addColorStop(0.45,'#ffce52'); gr.addColorStop(1,'#f0901d');
    g.fillStyle=gr; g.fill(); g.lineWidth=2.4; g.strokeStyle='rgba(255,250,220,0.95)'; g.stroke();
    roundRect(g,5,h*0.12,w-10,h*0.34,r*0.7); g.fillStyle='rgba(255,255,255,0.22)'; g.fill();
  } else if(kind==='dark'){
    roundRect(g,1.5,1.5,w-3,h-3,r);
    const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(72,41,94,0.94)'); gr.addColorStop(1,'rgba(28,14,42,0.95)');
    g.fillStyle=gr; g.fill(); g.lineWidth=2.2; g.strokeStyle='rgba(255,214,130,0.62)'; g.stroke();
  } else if(kind==='round'){
    g.beginPath(); g.arc(w/2,h/2,Math.min(w,h)/2-1.5,0,6.283);
    const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(78,45,102,0.94)'); gr.addColorStop(1,'rgba(26,13,40,0.95)');
    g.fillStyle=gr; g.fill(); g.lineWidth=2.1; g.strokeStyle='rgba(255,214,130,0.65)'; g.stroke();
  } else if(kind==='chip'){
    roundRect(g,0.5,0.5,w-1,h-1,r); g.fillStyle='rgba(16,8,28,0.78)'; g.fill(); g.lineWidth=1.5; g.strokeStyle='rgba(255,214,130,0.4)'; g.stroke();
  } else if(kind==='card'){
    roundRect(g,1,1,w-2,h-2,r);
    const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(64,36,88,0.94)'); gr.addColorStop(1,'rgba(28,14,44,0.95)');
    g.fillStyle=gr; g.fill(); g.lineWidth=2; g.strokeStyle='rgba(255,214,130,0.55)'; g.stroke();
  } else if(kind==='cardLock'){
    roundRect(g,1,1,w-2,h-2,r); g.fillStyle='rgba(16,11,28,0.82)'; g.fill(); g.lineWidth=1.6; g.strokeStyle='rgba(140,130,160,0.35)'; g.stroke();
  } else if(kind==='cardGold'){
    roundRect(g,1,1,w-2,h-2,r);
    const gr=g.createLinearGradient(0,0,0,h); gr.addColorStop(0,'rgba(120,72,44,0.95)'); gr.addColorStop(1,'rgba(58,26,36,0.95)');
    g.fillStyle=gr; g.fill(); g.lineWidth=2.6; g.strokeStyle='rgba(255,224,120,0.95)'; g.stroke();
  }
  t=c; if(TEX.size>160) TEX.clear(); TEX.set(key,t); return t;
}

/* ---------- hit regions / buttons ---------- */
function addHit(id,x,y,w,h,fn){ S.hit.push({id:id,x:x,y:y,w:w,h:h,fn:fn}); }
function hitTest(x,y){
  for(let i=S.hit.length-1;i>=0;i--){ const h=S.hit[i]; if(x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h) return h; }
  return null;
}
function isPress(id){ return S.press && S.press.id===id && S.press.t>0; }
function drawBtn(id, x,y,w,h, kind, label, o){
  o=o||{};
  const pressed=isPress(id);
  ctx.save();
  if(pressed){ const cx=x+w/2, cy=y+h/2; ctx.translate(cx,cy); ctx.scale(0.94,0.94); ctx.translate(-cx,-cy); }
  const r=o.r!==undefined?o.r:Math.min(h/2, w/2);
  ctx.drawImage(btnTex(kind, w, h, r), x, y, w, h);
  if(o.icon){
    const ix=(o.iconX!==undefined)? x+o.iconX : x+h*0.52;
    drawIcon(ctx, o.icon, ix, y+h/2, o.iconS||h*0.5, o.iconColor||(kind==='gold'?'#4a2606':'#ffe9b0'));
  }
  if(label){
    ctx.font=o.font||('bold '+Math.round(h*0.42)+'px GWBody');
    ctx.textAlign='center'; ctx.textBaseline='middle';
    const tx=(o.tx!==undefined)? x+o.tx : (o.icon? x+w/2+h*0.14 : x+w/2);
    if(kind==='gold'){
      ctx.fillStyle='rgba(92,42,0,0.35)'; ctx.fillText(label, tx, y+h/2+2);
      ctx.fillStyle=o.color||'#4a2304'; ctx.fillText(label, tx, y+h/2);
    } else {
      ctx.fillStyle='rgba(0,0,0,0.5)'; ctx.fillText(label, tx, y+h/2+1.5);
      ctx.fillStyle=o.color||'#fff2d2'; ctx.fillText(label, tx, y+h/2);
    }
  }
  ctx.restore();
  if(o.onTap) addHit(id, x, y, w, h, o.onTap);
}
function drawIcon(g, name, cx, cy, s, color){
  g.save(); g.translate(cx, cy);
  g.strokeStyle=color; g.fillStyle=color;
  g.lineWidth=Math.max(2, s*0.15); g.lineCap='round'; g.lineJoin='round';
  if(name==='back'){
    g.beginPath(); g.moveTo(s*0.18,-s*0.4); g.lineTo(-s*0.24,0); g.lineTo(s*0.18,s*0.4); g.stroke();
  } else if(name==='sound' || name==='mute'){
    g.beginPath(); g.moveTo(-s*0.44,-s*0.15); g.lineTo(-s*0.22,-s*0.15); g.lineTo(s*0.04,-s*0.4); g.lineTo(s*0.04,s*0.4); g.lineTo(-s*0.22,s*0.15); g.lineTo(-s*0.44,s*0.15); g.closePath(); g.fill();
    if(name==='sound'){
      g.beginPath(); g.arc(s*0.08,0,s*0.24,-0.85,0.85); g.stroke();
      g.beginPath(); g.arc(s*0.08,0,s*0.44,-0.85,0.85); g.stroke();
    } else {
      g.beginPath(); g.moveTo(s*0.24,-s*0.22); g.lineTo(s*0.5,s*0.22); g.moveTo(s*0.5,-s*0.22); g.lineTo(s*0.24,s*0.22); g.stroke();
    }
  } else if(name==='full'){
    const a=s*0.38, b=s*0.17;
    g.beginPath();
    for(const q of [[-1,-1],[1,-1],[1,1],[-1,1]]){ g.moveTo(q[0]*a, q[1]*(a-b)); g.lineTo(q[0]*a, q[1]*a); g.lineTo(q[0]*(a-b), q[1]*a); }
    g.stroke();
  } else if(name==='pause'){
    g.fillRect(-s*0.28,-s*0.34,s*0.2,s*0.68); g.fillRect(s*0.08,-s*0.34,s*0.2,s*0.68);
  } else if(name==='lock'){
    g.lineWidth=Math.max(2, s*0.13);
    g.beginPath(); g.arc(0,-s*0.08,s*0.26,Math.PI,0); g.stroke();
    roundRect(g,-s*0.36,-s*0.1,s*0.72,s*0.52,s*0.1); g.fill();
  } else if(name==='star'){
    starPath(g, 0, 0, s*0.48, s*0.21, 5); g.fill();
  } else if(name==='hint'){
    g.save(); g.rotate(Math.PI/4); starPath(g, 0, 0, s*0.48, s*0.17, 4); g.fill(); g.restore();
  } else if(name==='check'){
    g.beginPath(); g.moveTo(-s*0.34,0); g.lineTo(-s*0.08,s*0.28); g.lineTo(s*0.38,-s*0.28); g.stroke();
  }
  g.restore();
}

/* ---------- ambient motes ---------- */
function drawMotes(t, alphaMul){
  ctx.save(); ctx.globalCompositeOperation='lighter';
  const a0=alphaMul===undefined?1:alphaMul;
  for(let i=0;i<MOTES.length;i++){
    const m=MOTES[i];
    const y=(((m.y - t*m.sp) % 1)+1)%1 * H;
    const x=m.x*W + Math.sin(t*0.55+m.ph)*W*0.02;
    const a=(0.16+0.16*Math.sin(t*1.7+m.ph))*a0;
    if(a<=0.01) continue;
    const s=m.r*3.2;
    ctx.globalAlpha=a; ctx.drawImage(spr.dot[m.ci], x-s/2, y-s/2, s, s);
  }
  ctx.restore();
}

/* ---------- tiles ---------- */
function drawGemSprite(tl, x, y, sc, cs, t){
  const S_=cs*sc;
  if(tl.sp===SP.PRISM){
    const rs=S_*1.04;
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.8+0.2*Math.sin(t*5);
    ctx.translate(x,y); ctx.rotate(t*0.7); ctx.drawImage(spr.prismRing, -rs/2,-rs/2, rs, rs); ctx.restore();
    ctx.save(); ctx.translate(x,y);
    const s2=S_*0.96*(1+0.035*Math.sin(t*4));
    ctx.drawImage(spr.prism, -s2/2,-s2/2, s2, s2); ctx.restore();
    return;
  }
  if(tl.sp===SP.BOMB){
    const ci=tl.t>=0?tl.t:4, rs=S_*1.0;
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.5+0.22*Math.sin(t*6);
    ctx.drawImage(spr.ring[ci], x-rs/2, y-rs/2, rs, rs); ctx.restore();
    ctx.save(); ctx.translate(x,y);
    const s2=S_*0.99*(1+0.04*Math.sin(t*6));
    ctx.drawImage(spr.bomb, -s2/2,-s2/2, s2, s2); ctx.restore();
    return;
  }
  if(tl.sp===SP.RH || tl.sp===SP.RV){
    const ci=tl.t>=0?tl.t:3, rs=S_*0.98;
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.45+0.2*Math.sin(t*6+1);
    ctx.drawImage(spr.ring[ci], x-rs/2, y-rs/2, rs, rs); ctx.restore();
    ctx.save(); ctx.translate(x,y); if(tl.sp===SP.RV) ctx.rotate(Math.PI/2);
    const s2=S_*1.0; ctx.drawImage(spr.rocket, -s2/2,-s2/2, s2, s2); ctx.restore();
    return;
  }
  const rich=spr.gemRich[clamp(tl.t,0,TYPES-1)];
  const s=S_*1.08;
  ctx.drawImage(rich, x-s/2, y-s/2, s, s);
}
function drawIceCell(x, y, cs, layers){
  const s=cs*0.95;
  ctx.save();
  ctx.globalAlpha = layers>=2 ? 0.9 : 0.6;
  roundRect(ctx, x-s/2, y-s/2, s, s, cs*0.2); ctx.clip();
  ctx.drawImage(spr.ice, x-s/2, y-s/2, s, s);
  ctx.restore();
  ctx.save();
  roundRect(ctx, x-s/2+1, y-s/2+1, s-2, s-2, cs*0.2);
  ctx.lineWidth=Math.max(2, cs*0.05);
  ctx.strokeStyle = layers>=2 ? 'rgba(228,250,255,0.95)' : 'rgba(186,234,255,0.66)';
  ctx.stroke();
  if(layers>=2){
    ctx.globalAlpha=0.9; ctx.drawImage(spr.spark[8], x+s*0.22, y-s*0.42, cs*0.34, cs*0.34);
  }
  ctx.restore();
}
function renderTiles(t){
  const cs=L.cell;
  ctx.save();
  ctx.beginPath(); ctx.rect(L.bx-cs*0.03, L.by-cs*0.03, L.boardW+cs*0.06, L.boardW+cs*0.06); ctx.clip();
  // valid-move markers around the selected gem (drawn under the gems so they glow through)
  if(S.sel && S.validMoves && S.validMoves.length){
    for(const v of S.validMoves){
      const vx=L.bx+(v.c+0.5)*cs, vy=L.by+(v.r+0.5)*cs;
      const pl=0.5+0.5*Math.sin(t*7 - (v.r+v.c)*0.4);
      ctx.save(); ctx.globalCompositeOperation='lighter';
      ctx.globalAlpha=0.30+0.34*pl;
      const gs=cs*(1.05+0.12*pl);
      ctx.drawImage(spr.glowGold, vx-gs/2, vy-gs/2, gs, gs);
      ctx.globalAlpha=0.55+0.35*pl;
      const rs=cs*(0.94+0.05*pl);
      ctx.drawImage(spr.ring[6], vx-rs/2, vy-rs/2, rs, rs);
      ctx.restore();
      const dx=Math.sign(S.sel.c - v.c), dy=Math.sign(S.sel.r - v.r);
      const bob=cs*(0.36+0.05*Math.sin(t*9));
      const ax=vx+dx*bob, ay=vy+dy*bob;
      ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.7+0.3*pl;
      ctx.strokeStyle='#ffe98a'; ctx.lineWidth=Math.max(2,cs*0.075); ctx.lineCap='round'; ctx.lineJoin='round';
      ctx.beginPath();
      if(dx){ ctx.moveTo(ax-dx*cs*0.10, ay-cs*0.11); ctx.lineTo(ax+dx*cs*0.07, ay); ctx.lineTo(ax-dx*cs*0.10, ay+cs*0.11); }
      else { ctx.moveTo(ax-cs*0.11, ay-dy*cs*0.10); ctx.lineTo(ax, ay+dy*cs*0.07); ctx.lineTo(ax+cs*0.11, ay-dy*cs*0.10); }
      ctx.stroke(); ctx.restore();
    }
  }
  for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
    const cx=L.bx+(c+0.5)*cs, cy=L.by+(r+0.5)*cs;
    if(crateG[r][c]>0){
      const s=cs*0.96;
      ctx.drawImage(spr.crate, cx-s/2, cy-s/2, s, s);
      continue;
    }
    const tl=grid[r][c]; if(!tl) continue;
    let px=cx+tl.ox, py=cy+tl.oy, sc=1;
    if(tl.fall){
      const p=clamp(tl.fall.t/tl.fall.dur,0,1), e=easeOutBack(p, 1.05);
      py=cy+(tl.fall.fr-r)*cs*(1-e);
    }
    if(tl.spawnAnim>0){ const p=1-tl.spawnAnim/0.42; sc*=1+0.24*Math.sin(Math.PI*clamp(p,0,1)); }
    if(S.shuffleFx>0){ const p=1-S.shuffleFx/0.55; sc*=1+0.16*Math.sin(Math.PI*clamp(p,0,1)); }
    // windup squash anticipation: matched gems flatten + glint right before they pop
    let sq=null, sqx=1, sqy=1;
    if(S.squash.size){ sq=S.squash.get(r*COLS+c); }
    if(sq){
      const p=clamp(sq.t/sq.dur,0,1), e=p*p;
      sqx=1+0.24*e; sqy=1-0.36*e;
      ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.32+0.42*e;
      const gs=cs*(1.14+0.16*e); ctx.drawImage(spr.glowGold, px-gs/2, py-gs/2, gs, gs); ctx.restore();
    }
    const sel=S.sel && S.sel.r===r && S.sel.c===c;
    const hintA=S.hint && S.hint.a.r===r && S.hint.a.c===c;
    const hintB=S.hint && S.hint.b.r===r && S.hint.b.c===c;
    const hint=hintA||hintB;
    if(hint){ drawHintFx(px, py, cs, t); sc*=1.05+0.04*Math.sin(t*7); }
    if(sel){ drawSelectBg(px, py, cs, t); sc*=1.09+0.035*Math.sin(t*9); }
    const wig = hint ? Math.sin(t*11 + (hintB?1.6:0))*0.13 : 0;
    if(wig){ ctx.save(); ctx.translate(px,py); ctx.rotate(wig); if(sq) ctx.scale(sqx,sqy); drawGemSprite(tl, 0, 0, sc, cs, t); ctx.restore(); }
    else if(sq){ ctx.save(); ctx.translate(px,py); ctx.scale(sqx,sqy); drawGemSprite(tl, 0, 0, sc, cs, t); ctx.restore(); }
    else drawGemSprite(tl, px, py, sc, cs, t);
    // intermittent twinkle on normal gems (deterministic phase per cell, cheap)
    if(!tl.sp && !hint && !sel){
      const ph=((r*5+c*3)%11)*0.57;
      const tw=Math.pow(Math.max(0, Math.sin(t*1.15+ph)), 8);
      if(tw>0.04){
        ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=tw*0.85;
        const gs=cs*(0.26+0.12*tw);
        ctx.drawImage(spr.spark[6], px-cs*0.24-gs/2, py-cs*0.26-gs/2, gs, gs);
        ctx.restore();
      }
    }
    if(sel){ drawSelectRing(px, py, cs, t); }
    if(iceG[r][c]>0) drawIceCell(px, py, cs, iceG[r][c]);
  }
  // hint arrow between the hint pair
  if(S.hint){
    const a=S.hint.a, b=S.hint.b;
    if(grid[a.r] && grid[a.r][a.c] && grid[b.r] && grid[b.r][b.c]){
      drawHintArrow(L.bx+(a.c+0.5)*cs, L.by+(a.r+0.5)*cs, L.bx+(b.c+0.5)*cs, L.by+(b.r+0.5)*cs, cs, t);
    }
  }
  ctx.restore();
}
function drawSelectBg(x,y,cs,t){
  const pulse=0.5+0.5*Math.sin(t*9);
  ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.42+0.2*pulse;
  const gs=cs*(1.55+0.12*pulse);
  ctx.drawImage(spr.glowGold, x-gs/2, y-gs/2, gs, gs);
  ctx.restore();
}
function drawSelectRing(x,y,cs,t){
  ctx.save(); ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=0.9+0.1*Math.sin(t*9);
  let rs=cs*1.16;
  ctx.save(); ctx.translate(x,y); ctx.rotate(t*1.7); ctx.drawImage(spr.ring[6], -rs/2,-rs/2, rs, rs); ctx.restore();
  ctx.globalAlpha=0.5+0.2*Math.sin(t*9+1.3);
  rs=cs*1.04;
  ctx.save(); ctx.translate(x,y); ctx.rotate(-t*1.15); ctx.drawImage(spr.ring[6], -rs/2,-rs/2, rs, rs); ctx.restore();
  ctx.restore();
  // golden corner brackets
  const hf=cs*0.53, ln=cs*0.19;
  ctx.save(); ctx.strokeStyle='#ffe27a'; ctx.lineWidth=Math.max(2.4, cs*0.075); ctx.lineCap='round'; ctx.lineJoin='round';
  ctx.shadowColor='rgba(255,190,60,0.95)'; ctx.shadowBlur=cs*0.16;
  ctx.beginPath();
  ctx.moveTo(x-hf+ln, y-hf); ctx.lineTo(x-hf, y-hf); ctx.lineTo(x-hf, y-hf+ln);
  ctx.moveTo(x+hf-ln, y-hf); ctx.lineTo(x+hf, y-hf); ctx.lineTo(x+hf, y-hf+ln);
  ctx.moveTo(x-hf+ln, y+hf); ctx.lineTo(x-hf, y+hf); ctx.lineTo(x-hf, y+hf-ln);
  ctx.moveTo(x+hf-ln, y+hf); ctx.lineTo(x+hf, y+hf); ctx.lineTo(x+hf, y+hf-ln);
  ctx.stroke(); ctx.restore();
}
function drawHintFx(x,y,cs,t){
  const pulse=0.5+0.5*Math.sin(t*5.2);
  const gs=cs*(1.25+0.22*pulse);
  ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.42+0.34*pulse;
  ctx.drawImage(spr.glowGold, x-gs/2, y-gs/2, gs, gs);
  ctx.restore();
  const rs=cs*(1.02+0.06*pulse);
  ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.45+0.4*pulse;
  ctx.translate(x,y); ctx.rotate(t*0.9); ctx.drawImage(spr.ring[6], -rs/2,-rs/2, rs, rs); ctx.restore();
  // orbiting twinkles
  ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.6+0.3*pulse;
  const oa=t*2.4, or=cs*0.44, sz=cs*0.24;
  ctx.drawImage(spr.spark[6], x+Math.cos(oa)*or-sz/2, y+Math.sin(oa)*or-sz/2, sz, sz);
  ctx.drawImage(spr.spark[6], x-Math.cos(oa)*or-sz/2, y-Math.sin(oa)*or-sz/2, sz*0.8, sz*0.8);
  ctx.restore();
}
function drawHintArrow(ax,ay,bx,by,cs,t){
  const dx=bx-ax, dy=by-ay, len=Math.hypot(dx,dy)||1;
  const ux=dx/len, uy=dy/len;
  ctx.save(); ctx.globalCompositeOperation='lighter';
  const grd=ctx.createLinearGradient(ax,ay,bx,by);
  grd.addColorStop(0,'rgba(255,226,122,0)'); grd.addColorStop(0.5,'rgba(255,226,122,0.5)'); grd.addColorStop(1,'rgba(255,226,122,0)');
  ctx.strokeStyle=grd; ctx.lineWidth=cs*0.1; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(ax+ux*cs*0.28, ay+uy*cs*0.28); ctx.lineTo(bx-ux*cs*0.28, by-uy*cs*0.28); ctx.stroke();
  const px=-uy, py=ux, w=cs*0.13;
  for(let k=0;k<2;k++){
    const tt=((t*1.6+k*0.5)%1); const mx=ax+dx*(0.30+0.40*tt), my=ay+dy*(0.30+0.40*tt);
    const al=Math.sin(Math.PI*tt);
    ctx.globalAlpha=0.9*al; ctx.strokeStyle='#fff0b0'; ctx.lineWidth=Math.max(2,cs*0.085); ctx.lineCap='round'; ctx.lineJoin='round';
    ctx.beginPath(); ctx.moveTo(mx-ux*cs*0.08+px*w, my-uy*cs*0.08+py*w); ctx.lineTo(mx+ux*cs*0.10, my+uy*cs*0.10); ctx.lineTo(mx-ux*cs*0.08-px*w, my-uy*cs*0.08-py*w); ctx.stroke();
  }
  ctx.restore();
}

/* ---------- FX layer ---------- */
function renderFx(t){
  const cs=L.cell, bx=L.bx, by=L.by, bw=L.boardW;
  // beams
  for(const b of S.beams){
    const p=clamp(b.t/b.dur,0,1);
    const a=Math.pow(1-p,1.4)*(p<0.14? p/0.14:1);
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=a;
    if(b.dir==='h'){
      const cy=by+(b.idx+0.5)*cs, hh=cs*0.9;
      ctx.drawImage(spr.beam, bx-cs*0.3, cy-hh/2, bw+cs*0.6, hh);
      ctx.fillStyle='rgba(255,252,235,0.9)'; ctx.fillRect(bx, cy-cs*0.055, bw, cs*0.11);
    } else {
      const cxx=bx+(b.idx+0.5)*cs, hw=cs*0.9;
      ctx.save(); ctx.translate(cxx, by+bw/2); ctx.rotate(Math.PI/2);
      ctx.drawImage(spr.beam, -bw/2-cs*0.3, -hw/2, bw+cs*0.6, hw);
      ctx.fillStyle='rgba(255,252,235,0.9)'; ctx.fillRect(-bw/2, -cs*0.055, bw, cs*0.11);
      ctx.restore();
    }
    ctx.restore();
  }
  // rings (shockwaves: coloured ring + hot white inner core)
  for(const r of S.rings){
    if(r.delay>0) continue;
    const p=clamp(r.t/r.dur,0,1);
    const rad=lerp(cs*0.25, r.r1, easeOutCubic(p));
    ctx.save(); ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=Math.pow(1-p,1.2)*0.95;
    const img=r.rainbow? spr.prismRing : spr.ring[r.ci%7];
    ctx.drawImage(img, r.x-rad, r.y-rad, rad*2, rad*2);
    ctx.globalAlpha=Math.pow(1-p,1.6)*0.55;
    const rad2=rad*0.84;
    ctx.drawImage(spr.ringWhite, r.x-rad2, r.y-rad2, rad2*2, rad2*2);
    ctx.restore();
  }
  // popping tiles — squashed gems rubber-band up into a bright burst
  for(const pp of S.pops){
    const p=clamp(pp.t/pp.dur,0,1);
    const cx=bx+(pp.c+0.5)*cs, cy=by+(pp.r+0.5)*cs;
    let sx, sy, a, flashA, fp;
    if(p<0.2){ const q=p/0.2; sx=lerp(1.24,1.34,q); sy=lerp(0.64,0.5,q); a=1; flashA=0.25*q; fp=0; }
    else { const q=(p-0.2)/0.8, e=easeOutBack(q,1.7); sx=lerp(1.34,1.62,e); sy=lerp(0.5,1.62,e); a=1-q*q; flashA=(1-q)*0.95; fp=q; }
    ctx.save(); ctx.globalAlpha=a;
    ctx.translate(cx, cy); ctx.scale(sx, sy);
    const S_=cs;
    if(pp.sp===SP.PRISM) ctx.drawImage(spr.prism, -S_/2,-S_/2,S_,S_);
    else if(pp.sp===SP.BOMB) ctx.drawImage(spr.bomb, -S_/2,-S_/2,S_,S_);
    else if(pp.sp===SP.RH || pp.sp===SP.RV){ if(pp.sp===SP.RV) ctx.rotate(Math.PI/2); ctx.drawImage(spr.rocket, -S_/2,-S_/2,S_,S_); }
    else ctx.drawImage(spr.gems[clamp(pp.t0,0,TYPES-1)], -S_*0.48,-S_*0.48,S_*0.96,S_*0.96);
    ctx.restore();
    // white flash
    if(flashA>0.01){
      ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=Math.min(0.92, flashA);
      const gs=cs*(1.12+0.85*fp);
      ctx.drawImage(spr.glow, cx-gs/2, cy-gs/2, gs, gs);
      ctx.restore();
    }
  }
  // glowing particles (dots & stars, additive)
  ctx.save(); ctx.globalCompositeOperation='lighter';
  for(let i=0;i<PARTS.length;i++){
    const p=PARTS[i]; if(!p.alive || p.kind===3) continue;
    const lr=p.life/p.max;
    const a=Math.min(1, lr*1.7)*p.alpha;
    if(a<=0.01) continue;
    ctx.globalAlpha=a;
    const img = p.kind===0 ? spr.dot[p.ci%10] : spr.spark[p.ci%10];
    const sz = p.kind===0 ? p.size*1.9 : p.size*2.4;
    if(p.kind===0){ ctx.drawImage(img, p.x-sz/2, p.y-sz/2, sz, sz); }
    else { ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot); ctx.drawImage(img, -sz/2,-sz/2, sz, sz); ctx.restore(); }
  }
  ctx.restore();
  // gem shards (crisp coloured fragments, normal compositing)
  for(let i=0;i<PARTS.length;i++){
    const p=PARTS[i]; if(!p.alive || p.kind!==3) continue;
    const lr=p.life/p.max;
    const a=Math.min(1, lr*2.2)*p.alpha;
    if(a<=0.01) continue;
    const sz=p.size*2.2;
    ctx.save(); ctx.globalAlpha=a; ctx.translate(p.x,p.y); ctx.rotate(p.rot);
    ctx.fillStyle=GEM_COLORS[p.ci%6]||'#ffffff';
    ctx.beginPath(); ctx.moveTo(0,-sz*0.55); ctx.lineTo(sz*0.46, sz*0.36); ctx.lineTo(-sz*0.42, sz*0.42); ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.moveTo(0,-sz*0.55); ctx.lineTo(sz*0.46, sz*0.36); ctx.lineTo(0, sz*0.12); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // board flash
  if(S.boardFlash>0.002){
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=Math.min(0.75,S.boardFlash);
    ctx.fillStyle='#fff3d6'; ctx.fillRect(bx, by, bw, bw); ctx.restore();
  }
  // invalid swap markers (red crossed frames)
  for(const x of S.invalidFx){
    const p=clamp(x.t/x.dur,0,1);
    const cx=bx+(x.c+0.5)*cs, cy=by+(x.r+0.5)*cs;
    const rr=cs*(0.44+0.04*Math.sin(p*18));
    ctx.save(); ctx.globalAlpha=(1-p)*0.95; ctx.strokeStyle='#ff6b6b'; ctx.lineWidth=Math.max(2.4,cs*0.075); ctx.lineCap='round';
    roundRect(ctx, cx-rr, cy-rr, rr*2, rr*2, cs*0.22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx-rr*0.34, cy-rr*0.34); ctx.lineTo(cx+rr*0.34, cy+rr*0.34); ctx.moveTo(cx+rr*0.34, cy-rr*0.34); ctx.lineTo(cx-rr*0.34, cy+rr*0.34); ctx.stroke();
    ctx.restore();
  }
  // score popups (punch-in + rise)
  for(const p of S.popups){
    const pr=clamp(p.t/p.dur,0,1);
    const yy=p.y-easeOutCubic(pr)*cs*1.5;
    const a=pr<0.62?1:(1-pr)/0.38;
    let psc=1;
    if(pr<0.16) psc=lerp(0.5,1.28, easeOutBack(pr/0.16,2.2));
    else if(pr<0.3) psc=lerp(1.28,1,(pr-0.16)/0.14);
    ctx.save(); ctx.globalAlpha=a; ctx.translate(p.x, yy); ctx.scale(psc, psc);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font='bold '+Math.round(p.size)+'px GWBody';
    ctx.lineWidth=Math.max(3,p.size*0.24); ctx.strokeStyle='rgba(30,12,40,0.92)'; ctx.lineJoin='round';
    ctx.strokeText(p.text, 0, 0); ctx.fillStyle=p.color; ctx.fillText(p.text, 0, 0);
    ctx.restore();
  }
  // swipe trail while a drag is in progress
  if(S.dragTrail){
    const d=S.dragTrail, dx=d.x-d.x0, dy=d.y-d.y0, dl=Math.hypot(dx,dy);
    if(dl>cs*0.10){
      const ux=dx/dl, uy=dy/dl;
      ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.lineCap='round';
      const grd=ctx.createLinearGradient(d.x0,d.y0,d.x,d.y);
      grd.addColorStop(0,'rgba(255,230,140,0)'); grd.addColorStop(0.45,'rgba(255,214,96,0.55)'); grd.addColorStop(1,'rgba(255,246,200,0.92)');
      ctx.strokeStyle=grd; ctx.lineWidth=cs*0.13;
      ctx.beginPath(); ctx.moveTo(d.x0+ux*cs*0.18, d.y0+uy*cs*0.18); ctx.lineTo(d.x, d.y); ctx.stroke();
      const px=-uy, py=ux, w=cs*0.16;
      ctx.fillStyle='rgba(255,246,200,0.95)';
      ctx.beginPath(); ctx.moveTo(d.x+ux*cs*0.12, d.y+uy*cs*0.12); ctx.lineTo(d.x+px*w, d.y+py*w); ctx.lineTo(d.x-px*w, d.y-py*w); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}
function renderBanners(t){
  const cs=L.cell;
  if(S.banner){
    const b=S.banner, p=clamp(b.t/b.dur,0,1);
    let sc=1;
    if(p<0.16) sc=lerp(0.45,1.12, easeOutBack(p/0.16,2.2));
    else if(p<0.3) sc=lerp(1.12,1,(p-0.16)/0.14);
    const a=p>0.78? Math.max(0,1-(p-0.78)/0.22) : 1;
    const cx=L.bx+L.boardW/2, cy=L.by+L.boardW*0.36;
    ctx.save(); ctx.globalAlpha=a; ctx.translate(cx, cy); ctx.scale(sc, sc);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    const maxBW=L.boardW*0.90/sc;
    let fsz=Math.round(cs*0.82);
    ctx.font=fsz+'px GWTitle';
    let tw=ctx.measureText(b.text).width;
    if(tw>maxBW){ fsz=Math.max(Math.round(cs*0.36), Math.floor(fsz*maxBW/tw)); ctx.font=fsz+'px GWTitle'; }
    ctx.lineWidth=Math.max(4, fsz*0.16); ctx.strokeStyle='rgba(38,14,44,0.92)'; ctx.lineJoin='round';
    ctx.strokeText(b.text, 0, 0);
    ctx.fillStyle=b.color; ctx.fillText(b.text, 0, 0);
    if(b.sub){
      let fsb=Math.round(cs*0.36);
      ctx.font='bold '+fsb+'px GWBody';
      const sw0=ctx.measureText(b.sub).width;
      if(sw0>maxBW){ fsb=Math.max(11, Math.floor(fsb*maxBW/sw0)); ctx.font='bold '+fsb+'px GWBody'; }
      ctx.lineWidth=Math.max(3, fsb*0.22); ctx.strokeText(b.sub, 0, cs*0.72); ctx.fillStyle='#fff3d4'; ctx.fillText(b.sub, 0, cs*0.72);
    }
    ctx.restore();
  }
  if(S.banner2){
    const b=S.banner2, p=clamp(b.t/b.dur,0,1);
    let sc=1; if(p<0.18) sc=lerp(0.5,1.1, easeOutBack(p/0.18,2)); else if(p<0.32) sc=lerp(1.1,1,(p-0.18)/0.14);
    const a=p>0.8? Math.max(0,1-(p-0.8)/0.2):1;
    const cx=L.bx+L.boardW/2, cy=L.by+L.boardW*0.68;
    ctx.save(); ctx.globalAlpha=a; ctx.translate(cx, cy); ctx.scale(sc, sc);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.font=Math.round(cs*0.52)+'px GWTitle';
    ctx.lineWidth=Math.max(4, cs*0.1); ctx.strokeStyle='rgba(38,14,44,0.92)'; ctx.lineJoin='round';
    ctx.strokeText(b.text, 0, 0); ctx.fillStyle='#ffe27a'; ctx.fillText(b.text, 0, 0);
    ctx.restore();
  }
  if(S.comboB){
    const b=S.comboB, p=clamp(b.t/b.dur,0,1);
    let sc;
    if(p<0.13) sc=lerp(0.35,1.30, easeOutBack(p/0.13,2.6));
    else if(p<0.25) sc=lerp(1.30,1,(p-0.13)/0.12);
    else sc=1+0.025*Math.sin(t*16);
    const a=p>0.74? Math.max(0,1-(p-0.74)/0.26) : 1;
    const cx=L.bx+L.boardW/2, cy=L.by+L.boardW*0.44;
    ctx.save(); ctx.globalAlpha=a;
    // warm burst + rotating rays behind the text
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.translate(cx, cy);
    ctx.globalAlpha=a*(0.5+0.18*Math.sin(t*14));
    const gs=cs*(4.4+1.0*(b.n>=5?1:0.5))*sc*0.9;
    ctx.drawImage(spr.glowGold, -gs/2, -gs/2, gs, gs);
    ctx.globalAlpha=a*0.38; ctx.rotate(t*0.55);
    for(let k=0;k<8;k++){
      ctx.rotate(Math.PI/4);
      const rw=cs*0.34, rl=cs*(3.0+0.5*Math.sin(t*9+k));
      const rg=ctx.createLinearGradient(0,0,rl,0);
      rg.addColorStop(0,'rgba(255,224,120,0.7)'); rg.addColorStop(1,'rgba(255,224,120,0)');
      ctx.fillStyle=rg; ctx.beginPath(); ctx.moveTo(cs*0.5,-rw/2); ctx.lineTo(rl,-rw*0.1); ctx.lineTo(rl,rw*0.1); ctx.lineTo(cs*0.5,rw/2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // gold-gradient combo text
    ctx.save(); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.rotate(-0.045+0.02*Math.sin(t*18));
    ctx.textAlign='center'; ctx.textBaseline='middle';
    const fsz=Math.round(cs*0.98);
    ctx.font=fsz+'px GWTitle';
    const label='COMBO ×'+b.n;
    ctx.lineJoin='round';
    ctx.lineWidth=Math.max(5, cs*0.17); ctx.strokeStyle='rgba(46,12,36,0.94)'; ctx.strokeText(label, 0, 0);
    const tg=ctx.createLinearGradient(0,-fsz*0.55,0,fsz*0.55);
    if(b.n>=5){ tg.addColorStop(0,'#fffdf0'); tg.addColorStop(0.35,'#ffe680'); tg.addColorStop(0.7,'#ff9c2e'); tg.addColorStop(1,'#ff5e3a'); }
    else if(b.n>=3){ tg.addColorStop(0,'#fffbe6'); tg.addColorStop(0.45,'#ffd64a'); tg.addColorStop(1,'#ff9a2a'); }
    else { tg.addColorStop(0,'#fffbe6'); tg.addColorStop(0.55,'#ffe27a'); tg.addColorStop(1,'#ffb53e'); }
    ctx.fillStyle=tg; ctx.fillText(label, 0, 0);
    ctx.lineWidth=Math.max(3, cs*0.04); ctx.strokeStyle='rgba(255,250,220,0.35)'; ctx.strokeText(label, 0, 0);
    if(b.sub){
      const sf=Math.round(cs*0.34);
      ctx.font='bold '+sf+'px GWBody';
      ctx.lineWidth=Math.max(3, cs*0.085); ctx.strokeStyle='rgba(46,12,36,0.92)';
      ctx.strokeText(b.sub, 0, cs*0.82); ctx.fillStyle='#fff4d2'; ctx.fillText(b.sub, 0, cs*0.82);
    }
    ctx.restore();
    ctx.restore();
  }
}
/* =====================================================================
   SCREENS — title, stage select, play HUD, overlays
   ===================================================================== */
function txt(s,x,y,font,color,align,stroke,sw){
  ctx.font=font; ctx.textAlign=align||'left'; ctx.textBaseline='middle';
  if(stroke){ ctx.lineJoin='round'; ctx.lineWidth=sw||3; ctx.strokeStyle=stroke; ctx.strokeText(s,x,y); }
  ctx.fillStyle=color; ctx.fillText(s,x,y);
}
function ellipsis(s, maxW){
  ctx.font=ctx.font;
  if(ctx.measureText(s).width<=maxW) return s;
  let t=s;
  while(t.length>1 && ctx.measureText(t+'…').width>maxW) t=t.slice(0,-1);
  return t+'…';
}
function wrapLines(text, maxW){
  const words=text.split(' ');
  const lines=[]; let cur='';
  for(const w of words){
    const test=cur? cur+' '+w : w;
    if(ctx.measureText(test).width>maxW && cur){ lines.push(cur); cur=w; } else cur=test;
  }
  if(cur) lines.push(cur);
  return lines;
}
function goalInfo(g){
  if(g.kind==='score') return {icon:'star', ci:6, text:fmt(g.target)+'점', done:S.score>=g.target};
  if(g.kind==='collect') return {icon:'gem', ci:g.type, text:GEM_NAMES[g.type]+' '+(g.target-g.done)+'개', done:g.done>=g.target};
  if(g.kind==='ice') return {icon:'ice', text:'얼음 '+(g.target-g.done)+'칸', done:g.done>=g.target};
  return {icon:'crate', text:'상자 '+(g.target-g.done)+'개', done:g.done>=g.target};
}
function goalIntroText(g){
  if(g.kind==='score') return '점수 '+fmt(g.target)+'점 달성';
  if(g.kind==='collect') return GEM_NAMES[g.type]+' '+g.target+'개 모으기';
  if(g.kind==='ice') return '얼음 '+g.target+'칸 깨기';
  return '상자 '+g.target+'개 부수기';
}
function drawGoalIcon(icon, ci, cx, cy, s, done){
  if(icon==='gem') ctx.drawImage(spr.miniGem[ci], cx-s/2, cy-s/2, s, s);
  else if(icon==='ice'){
    ctx.save(); roundRect(ctx, cx-s/2, cy-s/2, s, s, s*0.24); ctx.clip(); ctx.drawImage(spr.miniIce, cx-s/2, cy-s/2, s, s); ctx.restore();
    ctx.save(); roundRect(ctx, cx-s/2, cy-s/2, s, s, s*0.24); ctx.lineWidth=1.5; ctx.strokeStyle='rgba(200,240,255,0.8)'; ctx.stroke(); ctx.restore();
  } else if(icon==='crate') ctx.drawImage(spr.miniCrate, cx-s/2, cy-s/2, s, s);
  else { ctx.save(); starPath(ctx, cx, cy, s*0.52, s*0.23, 5); ctx.fillStyle='#ffd24a'; ctx.fill(); ctx.lineWidth=1.5; ctx.strokeStyle='#7a4a10'; ctx.stroke(); ctx.restore(); }
  if(done){
    ctx.save(); ctx.beginPath(); ctx.arc(cx+s*0.34, cy-s*0.32, s*0.28, 0, 6.283); ctx.fillStyle='#3ddc84'; ctx.fill();
    drawIcon(ctx, 'check', cx+s*0.34, cy-s*0.32, s*0.34, '#0c2a16'); ctx.restore();
  }
}

/* ---------------- TITLE ---------------- */
function renderTitle(t){
  ctx.drawImage(bgCache.cv, 0, 0, W, H);
  drawMotes(t, 1);
  // logo
  let tagY=0;
  if(L.logo){
    const maxW=Math.min(L.logo.w, W-20);
    const sc=maxW/L.logo.w, lw=maxW, lh=L.logo.h*sc;
    const lx=(W-lw)/2;
    const ly=L.portrait? Math.max(L.safeT+14, H*0.14) : Math.max(L.safeT+6, H*0.055);
    ctx.drawImage(L.logo.cv, lx, ly, lw, lh);
    // bobbing gem ornaments around the badge
    const bob=Math.sin(t*2)*4*L.u, gs=lw*0.15;
    ctx.save(); ctx.translate(lx+lw*0.075, ly+lh*0.80+bob); ctx.rotate(-0.2+Math.sin(t*1.3)*0.1); ctx.drawImage(spr.gems[0], -gs/2,-gs/2,gs,gs); ctx.restore();
    ctx.save(); ctx.translate(lx+lw*0.925, ly+lh*0.82-bob); ctx.rotate(0.22+Math.sin(t*1.5)*0.1); ctx.drawImage(spr.gems[1], -gs/2,-gs/2,gs,gs); ctx.restore();
    // tagline
    tagY=ly+lh+gs*(L.portrait?0.42:0.30);
    txt('마법 보석 공방 퍼즐', W/2, tagY, Math.round(clamp(17*L.u, 14, 26))+'px GWBody', '#ffeab8', 'center', 'rgba(30,12,40,0.88)', 4);
  }
  // start button
  const bw=clamp(W*0.68, 220, 360*Math.min(L.u,1.3)), bh=clamp(Math.round(64*L.u), 54, 96);
  const byy=L.portrait? H*0.585 : Math.max(tagY+15*L.u+bh/2, H*0.5);
  drawBtn('title-start', Math.round((W-bw)/2), Math.round(byy), bw, bh, 'gold', '시작하기', {
    font:'bold '+Math.round(bh*0.44)+'px GWTitle', onTap:()=>{ gotoSelect(); }
  });
  // progress line
  const progY=byy+bh+Math.round((L.portrait?26:20)*L.u);
  txt('최고 스테이지  '+PROG.unlocked+' / 15   ·   ★ '+totalStars()+' / '+(STAGES.length*3), W/2, progY, Math.round(clamp(15*L.u,13,22))+'px GWBody', '#ffe2a8', 'center', 'rgba(25,10,35,0.85)', 3.5);
  // bottom tip
  txt('스와이프로 보석을 맞추고, 특수 보석 콤보를 터뜨려요!', W/2, H-L.safeB-Math.round(20*L.u), Math.round(clamp(13*L.u,11,18))+'px GWBody', 'rgba(255,238,205,0.82)', 'center', 'rgba(20,8,30,0.7)', 3);
  // round buttons
  const d=clamp(Math.round(46*L.u), 44, 60);
  drawBtn('title-snd', W-10-d, L.safeT+8, d, d, 'round', '', {icon: SET.muted?'mute':'sound', iconS:d*0.5, onTap:()=>{ toggleMute(); }});
  drawBtn('title-full', W-10-d*2-8, L.safeT+8, d, d, 'round', '', {icon:'full', iconS:d*0.46, onTap:()=>{ toggleFullscreen(); }});
}

/* ---------------- STAGE SELECT ---------------- */
function renderSelect(t){
  ctx.drawImage(bgCache.cv, 0, 0, W, H);
  drawMotes(t, 0.85);
  const top=L.safeT+8;
  const d=clamp(Math.round(46*L.u), 44, 60);
  drawBtn('sel-back', 10, top, d, d, 'round', '', {icon:'back', iconS:d*0.48, onTap:()=>{ gotoTitle(); }});
  // total stars badge (crisp pill on the right of the header)
  const fSt=Math.round(clamp(15*L.u,13,22));
  ctx.font='bold '+fSt+'px GWBody';
  const stTxt=totalStars()+' / '+(STAGES.length*3);
  const stTw=ctx.measureText(stTxt).width;
  const chipH=Math.round(clamp(32*L.u, 28, 44));
  const chipW=Math.round(chipH*0.86 + stTw + 14);
  const chipX=W-10-chipW, chipY=top+Math.round((d-chipH)/2);
  roundRect(ctx, chipX, chipY, chipW, chipH, chipH/2); ctx.fillStyle='rgba(20,11,32,0.84)'; ctx.fill();
  ctx.lineWidth=1.8; ctx.strokeStyle='rgba(255,214,130,0.62)'; ctx.stroke();
  const stR=chipH*0.30;
  ctx.save(); starPath(ctx, chipX+chipH*0.48, top+d/2, stR, stR*0.44, 5); ctx.fillStyle='#ffd24a'; ctx.fill(); ctx.lineWidth=1.4; ctx.strokeStyle='#8a5210'; ctx.stroke(); ctx.restore();
  txt(stTxt, chipX+chipH*0.84, top+d/2+0.5, 'bold '+fSt+'px GWBody', '#ffe9b0', 'left');
  // title — sized to fit between the back button and the badge
  const titleAvail=chipX-10-(10+d+8);
  let tfs=Math.round(clamp(27*L.u, 22, 40));
  ctx.font=tfs+'px GWTitle';
  let ttw=ctx.measureText('스테이지 선택').width;
  if(ttw>titleAvail){ tfs=Math.max(16, Math.floor(tfs*titleAvail/ttw)); }
  txt('스테이지 선택', W/2, top+d/2, tfs+'px GWTitle', '#ffe9b0', 'center', 'rgba(24,10,40,0.9)', 5);

  const areaY=top+d+Math.round(12*L.u), areaH=H-areaY-L.safeB-14;
  const cols=L.portrait?3:5, rows=Math.ceil(STAGES.length/cols);
  const gap=Math.max(8, Math.round(10*L.u));
  const areaW=W-20;
  const cardW=(areaW-gap*(cols-1))/cols;
  const cardH=Math.min((areaH-gap*(rows-1))/rows, cardW*1.22);
  const gridH=cardH*rows+gap*(rows-1);
  const gridY=areaY+Math.max(0,(areaH-gridH)*0.45);
  const cur=PROG.unlocked-1;
  for(let i=0;i<STAGES.length;i++){
    const st=STAGES[i];
    const col=i%cols, row=Math.floor(i/cols);
    const x=Math.round(10+col*(cardW+gap)), y=Math.round(gridY+row*(cardH+gap));
    const unlocked=i<PROG.unlocked;
    const kind = !unlocked ? 'cardLock' : (i===cur ? 'cardGold' : 'card');
    const pressed=isPress('st'+i);
    ctx.save();
    if(pressed){ ctx.translate(x+cardW/2, y+cardH/2); ctx.scale(0.95,0.95); ctx.translate(-x-cardW/2, -y-cardH/2); }
    ctx.drawImage(btnTex(kind, cardW, cardH, 14*L.u), x, y, cardW, cardH);
    if(unlocked && i===cur){
      ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.45+0.3*Math.sin(t*4);
      const pad=6*L.u; const rs=Math.max(cardW,cardH)*1.32;
      // soft pulsing glow behind current stage
      ctx.drawImage(spr.glowGold, x+cardW/2-rs/2, y+cardH/2-rs/2, rs, rs);
      ctx.restore();
      ctx.drawImage(btnTex('cardGold', cardW, cardH, 14*L.u), x, y, cardW, cardH);
    }
    const cx=x+cardW/2;
    if(unlocked){
      txt(String(i+1), cx, y+cardH*0.34, Math.round(cardH*0.30)+'px GWTitle', i===cur?'#fff3c4':'#ffe9b0', 'center', 'rgba(30,12,40,0.9)', 4);
      ctx.font=Math.round(clamp(cardH*0.125, 10, 18))+'px GWBody';
      const nm=ellipsis(st.title, cardW-10);
      txt(nm, cx, y+cardH*0.60, ctx.font, 'rgba(255,242,214,0.92)', 'center');
      // stars (1~3 from gw_stars_<n>) + best score (gw_score_<n>)
      const sr=Math.max(6, Math.min(cardW*0.118, 13*L.u));
      const got=PROG.stars[i]|0;
      const hasBest=(PROG.best[i]|0)>0;
      const starY=y+cardH*(hasBest?0.765:0.80);
      for(let j=0;j<3;j++){
        const sx=cx+(j-1)*sr*2.2;
        ctx.save(); starPath(ctx, sx, starY, sr, sr*0.44, 5);
        if(j<got){
          ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.34; const gs=sr*3.4; ctx.drawImage(spr.glowGold, sx-gs/2, starY-gs/2, gs, gs); ctx.restore();
          ctx.fillStyle='#ffd24a'; ctx.fill(); ctx.lineWidth=1.2; ctx.strokeStyle='#8a5210'; ctx.stroke();
        } else { ctx.fillStyle='rgba(255,255,255,0.14)'; ctx.fill(); }
        ctx.restore();
      }
      if(hasBest){
        const bfs=Math.round(clamp(cardH*0.082, 9, 13));
        txt('최고 '+fmt(PROG.best[i]), cx, y+cardH*0.925, 'bold '+bfs+'px GWBody', 'rgba(255,226,150,0.82)', 'center');
      }
    } else {
      drawIcon(ctx, 'lock', cx, y+cardH*0.42, cardH*0.36, 'rgba(190,180,210,0.55)');
      txt(String(i+1), cx, y+cardH*0.74, Math.round(cardH*0.2)+'px GWTitle', 'rgba(160,150,185,0.6)', 'center');
    }
    ctx.restore();
    addHit('st'+i, x, y, cardW, cardH, ()=>{
      if(unlocked){ startStage(i); }
      else { playSfx('invalid'); addToast('이전 스테이지를 먼저 클리어하세요!'); }
    });
  }
  renderToast(t);
}

/* ---------------- PLAY HUD ---------------- */
function moveCounterDraw(cx, cy, d, t){
  const st=S.stage;
  ctx.save();
  // circle
  ctx.beginPath(); ctx.arc(cx, cy, d/2, 0, 6.283);
  ctx.fillStyle='rgba(255,196,64,0.13)'; ctx.fill();
  ctx.lineWidth=Math.max(3, d*0.05); ctx.strokeStyle = S.moves<=3 ? 'rgba(255,120,120,0.95)' : 'rgba(255,214,130,0.95)'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, d/2 - d*0.075, 0, 6.283); ctx.lineWidth=1.2; ctx.strokeStyle='rgba(255,240,200,0.28)'; ctx.stroke();
  // number
  const pulse = S.movesPulse>0 ? 1+0.22*Math.sin(Math.PI*clamp(S.movesPulse/0.34,0,1)) : 1;
  const lowPulse = S.moves<=3 ? 1+0.06*Math.sin(t*9) : 1;
  ctx.translate(cx, cy); ctx.scale(pulse*lowPulse, pulse*lowPulse);
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font=Math.round(d*0.46)+'px GWTitle';
  ctx.lineWidth=Math.max(3, d*0.06); ctx.lineJoin='round'; ctx.strokeStyle='rgba(30,12,40,0.9)';
  ctx.strokeText(String(S.moves), 0, -d*0.08);
  ctx.fillStyle = S.moves<=3 ? '#ff8b8b' : '#fff7e0'; ctx.fillText(String(S.moves), 0, -d*0.08);
  ctx.font='bold '+Math.round(d*0.17)+'px GWBody';
  ctx.fillStyle='#ffe3a0'; ctx.fillText('이동', 0, d*0.29);
  ctx.restore();
}
function drawScoreBlock(x, y, w, t, compact){
  const st=S.stage;
  const u=L.us;
  const lab=Math.round(clamp(12*u, 11, 18))+'px GWBody';
  const bigS=Math.round(clamp((compact?28:32)*u, 24, 46));
  const big=bigS+'px GWTitle';
  const scoreGoal=S.goals.find(g=>g.kind==='score');
  txt('점수', x, y, lab, '#ffd98e', 'left');
  if(scoreGoal) txt('목표 '+fmt(scoreGoal.target), x+w, y, lab, S.score>=scoreGoal.target?'#8ff0a8':'rgba(255,233,184,0.85)', 'right');
  else txt('3★ '+fmt(st.s3), x+w, y, lab, 'rgba(255,233,184,0.85)', 'right');
  // big score (pops on gain)
  const sp=S.scorePulse>0 ? 1+0.15*Math.sin(Math.PI*clamp(S.scorePulse/0.3,0,1)) : 1;
  const hot=S.scorePulse>0;
  ctx.save(); ctx.translate(x, y+bigS*0.66); ctx.scale(sp, sp);
  txt(fmt(S.score), 0, 0, big, hot?'#ffe680':'#fff8e6', 'left', 'rgba(30,12,40,0.85)', 4);
  ctx.restore();
  // progress bar
  const bh=Math.max(7, Math.round(9*u));
  const by=y+bigS*0.66+bigS*0.56;
  const target=scoreGoal? scoreGoal.target : st.s3;
  const p=clamp(S.score/target, 0, 1);
  roundRect(ctx, x, by, w, bh, bh/2); ctx.fillStyle='rgba(0,0,0,0.45)'; ctx.fill();
  if(p>0){ roundRect(ctx, x, by, Math.max(bh, w*p), bh, bh/2); ctx.fillStyle = (scoreGoal && S.score>=scoreGoal.target)? '#5ce08a' : '#ffc94a'; ctx.fill(); }
  ctx.lineWidth=1; ctx.strokeStyle='rgba(255,240,200,0.28)'; roundRect(ctx, x, by, w, bh, bh/2); ctx.stroke();
  // 2★ / 3★ threshold ticks inside the bar
  for(const th of [st.s2, st.s3]){
    if(th>0 && th<target){
      const fx=x+w*(th/target);
      ctx.save(); ctx.fillStyle= S.score>=th ? '#ffe27a' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(fx-1, by-1.5, 2, bh+3); ctx.restore();
    }
  }
}
function topButtons(y, h, backFn, ids){
  // [back][pause] ... [sound][full]
  const d=h;
  drawBtn(ids[0], 6, y, d, d, 'round', '', {icon:'back', iconS:d*0.5, onTap: backFn});
  drawBtn(ids[1], 6+d+6, y, d, d, 'round', '', {icon:'pause', iconS:d*0.44, onTap:()=>{ S.paused=true; S.overlay='pause'; S.ovAnim=0; }});
  drawBtn(ids[2], W-6-d, y, d, d, 'round', '', {icon: SET.muted?'mute':'sound', iconS:d*0.5, onTap:()=>{ toggleMute(); }});
  drawBtn(ids[3], W-6-d*2-6, y, d, d, 'round', '', {icon:'full', iconS:d*0.46, onTap:()=>{ toggleFullscreen(); }});
}
/* ---------- workshop fever gauge bar (also a ≥44px touch target) ---------- */
function drawFeverBar(t){
  const r=L.feverBtn; if(!r) return;
  const x=r.x, y=r.y, w=r.w, h=r.h;
  const active=S.feverActive;
  const full=!active && S.fever>=100;
  const frac=active? clamp(S.feverT/FEVER_DUR,0,1) : clamp(S.fever/100,0,1);
  // outer glow when full or burning
  if(active || full){
    const pl=0.5+0.5*Math.sin(t*(active?9:6));
    ctx.save(); ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=(active?0.42:0.34)+0.22*pl;
    const gw=w*1.05, gh=h*2.4;
    ctx.drawImage(spr.glowGold, x+w/2-gw/2, y+h/2-gh/2, gw, gh);
    ctx.restore();
  }
  // track
  roundRect(ctx, x, y, w, h, h/2);
  ctx.fillStyle='rgba(18,10,30,0.86)'; ctx.fill();
  // fill
  const iw=w-4, ih=h-4;
  if(frac>0.001){
    ctx.save(); roundRect(ctx, x+2, y+2, iw, ih, ih/2); ctx.clip();
    const fw=Math.max(ih*0.9, iw*frac);
    const g=ctx.createLinearGradient(x, y, x, y+h);
    if(active){ g.addColorStop(0,'#fff7b8'); g.addColorStop(0.45,'#ffd23e'); g.addColorStop(1,'#ff7e1a'); }
    else if(full){ g.addColorStop(0,'#fff1a0'); g.addColorStop(0.5,'#ffc53a'); g.addColorStop(1,'#ff7418'); }
    else { g.addColorStop(0,'#ffb14a'); g.addColorStop(0.5,'#ff8d2c'); g.addColorStop(1,'#e45f18'); }
    ctx.fillStyle=g; ctx.fillRect(x+2, y+2, fw, ih);
    // travelling sheen
    const sh=((t*110)%(iw+160))-80;
    const sg=ctx.createLinearGradient(x+sh-46,0,x+sh+46,0);
    sg.addColorStop(0,'rgba(255,255,255,0)'); sg.addColorStop(0.5,'rgba(255,255,255,'+(active?0.5:0.34)+')'); sg.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=sg; ctx.fillRect(x+2, y+2, iw, ih);
    // top gloss line
    ctx.fillStyle='rgba(255,255,255,0.16)'; ctx.fillRect(x+2, y+3, iw, ih*0.3);
    ctx.restore();
  }
  // bump flash when gauge rises
  if(S.feverPulse>0.01){
    ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=Math.min(0.5, S.feverPulse*1.6);
    roundRect(ctx, x+2, y+2, iw, ih, ih/2); ctx.fillStyle='#fff3c0'; ctx.fill(); ctx.restore();
  }
  // border
  roundRect(ctx, x+0.75, y+0.75, w-1.5, h-1.5, h/2); ctx.lineWidth=2;
  ctx.strokeStyle = active ? 'rgba(255,244,180,0.98)' : (full ? 'rgba(255,240,150,0.96)' : 'rgba(255,214,130,0.58)'); ctx.stroke();
  // label
  const fs=Math.round(clamp(h*0.43, 12, 20));
  let label;
  if(active) label='피버 타임 ×2  ·  '+Math.max(1, Math.ceil(S.feverT))+'초';
  else if(full) label='공방 피버 MAX!';
  else label='공방 피버  '+Math.floor(S.fever)+'%';
  ctx.font='bold '+fs+'px GWBody'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.lineJoin='round'; ctx.lineWidth=Math.max(3, fs*0.3); ctx.strokeStyle='rgba(28,11,38,0.9)';
  ctx.strokeText(label, x+w/2, y+h/2+1);
  ctx.fillStyle = active ? '#fffbe8' : (full ? '#fff6c4' : '#fff2d6');
  const pz = (active||full) ? 1+0.035*Math.sin(t*11) : 1;
  ctx.save(); ctx.translate(x+w/2, y+h/2+1); ctx.scale(pz,pz);
  ctx.strokeText(label, 0, 0); ctx.fillText(label, 0, 0); ctx.restore();
  addHit('f-fever', x, y, w, h, ()=>{
    if(S.feverActive || S.overlay || S.phase==='over') return;
    if(S.fever>=100){ triggerFever(); }
    else { playSfx('select',{vol:0.7}); addToast('보석을 터뜨려 공방 피버를 채워요!'); }
  });
}
function renderHudPortrait(t){
  const st=S.stage;
  const th=L.topH;
  topButtons(L.topY, th, ()=>{ gotoSelect(); }, ['p-back','p-pause','p-snd','p-full']);
  const label='STAGE '+st.n+' · '+st.title;
  const cx=(6+th+6+th+6 + W-6-th-6-th)/2;
  ctx.font='bold '+Math.round(clamp(14*L.u,13,20))+'px GWBody';
  txt(ellipsis(label, W-4*(th+8)-12), cx, L.topY+th/2, ctx.font, '#ffe9b0', 'center', 'rgba(24,10,40,0.9)', 3.5);

  // main hud card
  const h=L.hud;
  roundRect(ctx, h.x, h.y, h.w, h.h, 18*L.u); ctx.fillStyle='rgba(20,11,32,0.78)'; ctx.fill();
  ctx.lineWidth=2; ctx.strokeStyle='rgba(255,214,130,0.55)'; ctx.stroke();
  const d=h.h-Math.round(12*L.u);
  const mcx=h.x+9*L.u+d/2, mcy=h.y+h.h/2;
  moveCounterDraw(mcx, mcy, d, t);
  const sx=h.x+9*L.u+d+Math.round(12*L.u);
  const sw=h.x+h.w-14*L.u-sx;
  drawScoreBlock(sx, h.y+h.h*0.27, sw, t, true);

  // goal strip
  const sp=L.strip;
  roundRect(ctx, sp.x, sp.y, sp.w, sp.h, sp.h/2); ctx.fillStyle='rgba(20,11,32,0.78)'; ctx.fill();
  ctx.lineWidth=1.8; ctx.strokeStyle='rgba(255,214,130,0.45)'; ctx.stroke();
  const iy=sp.y+sp.h/2;
  txt('목표', sp.x+16*L.u, iy, 'bold '+Math.round(clamp(13*L.u,12,18))+'px GWBody', '#ffd98e', 'left');
  const font='bold '+Math.round(clamp(14.5*L.u,13,21))+'px GWBody';
  ctx.font=font;
  const items=S.goals.map(goalInfo);
  const isz=Math.round(sp.h*0.56);
  let widths=items.map(it=> isz+6+ctx.measureText(it.text).width + (it.done?isz*0.5:0));
  let total=widths.reduce((a,b)=>a+b,0)+10*(items.length-1);
  let startX=sp.x+58*L.u;
  let avail=sp.x+sp.w-12*L.u-startX;
  let scale= total>avail ? avail/total : 1;
  let x=startX + (total<avail ? Math.min(18, (avail-total)*0.2) : 0);
  items.forEach((it,i)=>{
    const fi=S.goals[i];
    const w=widths[i]*scale;
    const fl=fi && fi.flash>0 ? fi.flash/0.35 : 0;
    if(fl>0){ ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.4*fl; const gs=sp.h*1.5; ctx.drawImage(spr.glowGold, x-w/2-gs/2, iy-gs/2, gs, gs); ctx.restore(); }
    const s=isz*scale;
    drawGoalIcon(it.icon, it.ci, x+s/2, iy, s, it.done);
    ctx.font=(scale<0.9? 'bold '+Math.round(clamp(13*L.u,12,19)*scale+1)+'px GWBody' : font);
    ctx.textAlign='left'; ctx.textBaseline='middle';
    ctx.fillStyle= it.done ? '#8ff0a8' : '#fff2d2';
    ctx.fillText(it.text, x+s+6*scale, iy+1);
    x+=w+10*scale;
  });

  // hint button
  const hb=L.hintBtn;
  drawBtn('p-hint', hb.x, hb.y, hb.w, hb.h, 'dark', '힌트 보기', {
    icon:'hint', iconX: hb.h*0.66, iconColor:'#ffe27a', iconS: hb.h*0.46,
    tx: hb.w/2 + hb.h*0.18, font:'bold '+Math.round(clamp(16*L.u,14,22))+'px GWBody',
    onTap:()=>{ if(S.phase==='idle' && !S.overlay){ S.idleT=3.25; S.hint=null; } }
  });
  drawFeverBar(t);
}
function renderHudLandscape(t){
  const st=S.stage, p=L.side, u=L.us;
  roundRect(ctx, p.x, p.y, p.w, p.h, 20*u); ctx.fillStyle='rgba(18,10,30,0.78)'; ctx.fill();
  ctx.lineWidth=2; ctx.strokeStyle='rgba(255,214,130,0.52)'; ctx.stroke();
  const d=clamp(Math.round(46*u), 44, 58), rowY=p.y+Math.round(10*u);
  const gap=Math.round(6*u);
  drawBtn('p-back', p.x+10*u, rowY, d, d, 'round', '', {icon:'back', iconS:d*0.5, onTap:()=>{ gotoSelect(); }});
  drawBtn('p-pause', p.x+10*u+d+gap, rowY, d, d, 'round', '', {icon:'pause', iconS:d*0.44, onTap:()=>{ S.paused=true; S.overlay='pause'; S.ovAnim=0; }});
  drawBtn('p-snd', p.x+p.w-10*u-d, rowY, d, d, 'round', '', {icon: SET.muted?'mute':'sound', iconS:d*0.5, onTap:()=>{ toggleMute(); }});
  drawBtn('p-full', p.x+p.w-10*u-d*2-gap, rowY, d, d, 'round', '', {icon:'full', iconS:d*0.46, onTap:()=>{ toggleFullscreen(); }});
  // stage label
  txt('STAGE '+st.n, p.x+14*u, rowY+d+16*u, 'bold '+Math.round(13*u)+'px GWBody', '#ffd98e', 'left');
  ctx.font=Math.round(21*u)+'px GWTitle';
  txt(ellipsis(st.title, p.w-28*u), p.x+14*u, rowY+d+40*u, ctx.font, '#fff3d4', 'left', 'rgba(30,12,40,0.85)', 3.5);
  // moves + score
  const blockY=rowY+d+56*u;
  const cd=Math.round(clamp(p.w*0.30, 60, 96*u));
  const mcx=p.x+14*u+cd/2, mcy=blockY+cd/2;
  moveCounterDraw(mcx, mcy, cd, t);
  const sx=p.x+14*u+cd+12*u, sw=p.w-28*u-cd-12*u;
  drawScoreBlock(sx, blockY+10*u, sw, t, false);
  // workshop fever gauge bar sits right under the moves/score block
  const fb=L.feverBtn;
  drawFeverBar(t);
  // goals
  const hb=L.hintBtn;
  const gTop=fb.y+fb.h+Math.round(9*u);
  txt('목표', p.x+16*u, gTop, 'bold '+Math.round(15*u)+'px GWBody', '#ffd98e', 'left');
  let gy=gTop+Math.round(15*u);
  const rowGap=Math.max(2, Math.round(3*u));
  let rowH=clamp(Math.round(27*u), 24, 36);
  const gBottom=hb.y - 7*u;
  if(S.goals.length){
    const goalsAvail=gBottom - gy;
    const need=rowH*S.goals.length + rowGap*(S.goals.length-1);
    if(need > goalsAvail) rowH=Math.max(12, Math.floor((goalsAvail - rowGap*(S.goals.length-1))/S.goals.length));
  }
  const isz=Math.round(rowH*0.82);
  for(const g of S.goals){
    const it=goalInfo(g), w=p.w-28*u;
    roundRect(ctx, p.x+14*u, gy, w, rowH, rowH/2); ctx.fillStyle='rgba(255,236,190,0.07)'; ctx.fill();
    drawGoalIcon(it.icon, it.ci, p.x+14*u+rowH*0.58, gy+rowH/2, isz, it.done);
    ctx.font='bold '+Math.round(rowH*0.5)+'px GWBody'; ctx.textAlign='left'; ctx.textBaseline='middle';
    ctx.fillStyle= it.done?'#8ff0a8':'#fff2d2';
    ctx.fillText(ellipsis(it.text, w-rowH*1.6), p.x+14*u+rowH*1.15, gy+rowH/2+1);
    gy+=rowH+rowGap;
  }
  // stage tip card when there is spare room above the hint button (wide desktop)
  if(gBottom - gy > 70*u){
    const tipY=gy+10*u, pw=p.w-28*u;
    ctx.font='bold '+Math.round(12*u)+'px GWBody';
    const lines=wrapLines(st.tip, pw-16*u);
    const lh=18*u, boxH=lines.length*lh+26*u;
    const tipMaxH=Math.max(0, gBottom-tipY-10*u);
    if(tipMaxH>26*u){
      roundRect(ctx, p.x+14*u, tipY, pw, Math.min(boxH, tipMaxH), 12*u);
      ctx.fillStyle='rgba(255,236,190,0.06)'; ctx.fill();
      ctx.lineWidth=1; ctx.strokeStyle='rgba(255,214,130,0.25)'; ctx.stroke();
      txt('공방 팁', p.x+22*u, tipY+13*u, 'bold '+Math.round(12*u)+'px GWBody', '#ffd98e', 'left');
      let ly=tipY+29*u;
      for(const ln of lines){ if(ly>gBottom-8*u) break; txt(ln, p.x+22*u, ly, 'bold '+Math.round(12*u)+'px GWBody', 'rgba(255,238,205,0.85)', 'left'); ly+=lh; }
    }
  }
  drawBtn('p-hint', hb.x, hb.y, hb.w, hb.h, 'dark', '힌트 보기', {
    icon:'hint', iconX: hb.h*0.66, iconColor:'#ffe27a', iconS: hb.h*0.46,
    tx: hb.w/2 + hb.h*0.18, font:'bold '+Math.round(16*u)+'px GWBody',
    onTap:()=>{ if(S.phase==='idle' && !S.overlay){ S.idleT=3.25; S.hint=null; } }
  });
}

/* ---------------- OVERLAYS ---------------- */
function dimScreen(a){ ctx.fillStyle='rgba(8,4,16,'+a+')'; ctx.fillRect(0,0,W,H); }
function renderIntro(){
  dimScreen(0.66);
  const st=S.stage, port=L.portrait;
  function metrics(u){
    const cw=Math.min(W-(port?28:70), 420*u), pad=22*u, lineH=30*u;
    ctx.font='bold '+Math.round(14*u)+'px GWBody';
    const tipLines=wrapLines(st.tip, cw-pad*2);
    const bh=Math.max(46, 54*u);
    const ch=pad*1.05 + 34*u + 44*u + 8*u + S.goals.length*lineH + 4*u + 40*u + tipLines.length*21*u + 6*u + bh + pad*0.9;
    return {cw:cw, pad:pad, lineH:lineH, tipLines:tipLines, bh:bh, ch:ch};
  }
  let u=Math.min(L.u,1.3);
  let m=metrics(u);
  for(let it=0; it<7 && m.ch > H-L.safeT-L.safeB-8; it++){ u*=0.94; m=metrics(u); }
  const cw=m.cw, pad=m.pad, lineH=m.lineH, tipLines=m.tipLines, bh=m.bh, ch=m.ch;
  const x=Math.round((W-cw)/2), y=Math.round((H-ch)/2);
  roundRect(ctx, x, y, cw, ch, 24*u);
  ctx.fillStyle='rgba(24,12,38,0.96)'; ctx.fill();
  ctx.lineWidth=2.6; ctx.strokeStyle='rgba(255,214,130,0.75)'; ctx.stroke();
  let cy=y+pad*1.05;
  txt('STAGE '+st.n, W/2, cy+12*u, 'bold '+Math.round(16*u)+'px GWBody', '#ffd98e', 'center');
  cy+=34*u;
  txt(st.title, W/2, cy+15*u, Math.round(31*u)+'px GWTitle', '#fff3d4', 'center', 'rgba(30,12,40,0.9)', 4);
  cy+=44*u;
  // divider
  ctx.beginPath(); ctx.moveTo(x+pad*1.4, cy); ctx.lineTo(x+cw-pad*1.4, cy); ctx.lineWidth=1.5; ctx.strokeStyle='rgba(255,214,130,0.3)'; ctx.stroke();
  cy+=8*u;
  // goals
  for(const g of S.goals){
    const icon = g.kind==='score'?'star': g.kind==='collect'?'gem': g.kind==='ice'?'ice':'crate';
    const s=26*u, ix=x+cw/2 - Math.min(cw*0.36, 120*u);
    drawGoalIcon(icon, g.type|0, ix+s/2, cy+lineH/2-2*u, s, false);
    txt(goalIntroText(g), ix+s+10*u, cy+lineH/2-1*u, 'bold '+Math.round(16*u)+'px GWBody', '#fff2d2', 'left');
    cy+=lineH;
  }
  cy+=4*u;
  // moves chip
  const mc='이동 횟수  '+st.moves+'번';
  ctx.font='bold '+Math.round(15*u)+'px GWBody';
  const mw=ctx.measureText(mc).width+36*u;
  roundRect(ctx, W/2-mw/2, cy, mw, 30*u, 15*u); ctx.fillStyle='rgba(255,196,64,0.16)'; ctx.fill();
  ctx.lineWidth=1.5; ctx.strokeStyle='rgba(255,214,130,0.6)'; ctx.stroke();
  txt(mc, W/2, cy+15.5*u, 'bold '+Math.round(15*u)+'px GWBody', '#ffe27a', 'center');
  cy+=40*u;
  // tip
  ctx.font='bold '+Math.round(14*u)+'px GWBody'; ctx.fillStyle='rgba(255,235,200,0.88)'; ctx.textAlign='center'; ctx.textBaseline='middle';
  for(const ln of tipLines){ ctx.fillText(ln, W/2, cy+10*u); cy+=21*u; }
  cy+=6*u;
  // start button
  const bw=cw-pad*2.2;
  drawBtn('intro-go', Math.round(W/2-bw/2), Math.round(cy), Math.round(bw), Math.round(bh), 'gold', '도전 시작!', {
    font:'bold '+Math.round(Math.min(23*u, bh*0.5))+'px GWTitle',
    onTap:()=>{ S.overlay=null; S.phase='idle'; S.idleT=0; S.hint=null; startBgm();
      if(!A.bgmOn) startBgm(); }
  });
}
function renderPause(){
  dimScreen(0.7);
  function metrics(u){
    const cw=Math.min(W-36, 340*u), pad=22*u, bw=cw-pad*2, bh=Math.max(46, 52*u), gap=10*u;
    const ch=pad*1.0 + 44*u + 20*u + 4*(bh+gap) - gap + pad*0.7;
    return {cw:cw, pad:pad, bw:bw, bh:bh, gap:gap, ch:ch};
  }
  let u=Math.min(L.u,1.3);
  let m=metrics(u);
  for(let it=0; it<7 && m.ch > H-L.safeT-L.safeB-8; it++){ u*=0.94; m=metrics(u); }
  const cw=m.cw, pad=m.pad, bw=m.bw, bh=m.bh, gap=m.gap, ch=m.ch;
  const x=Math.round((W-cw)/2), y=Math.round((H-ch)/2);
  roundRect(ctx, x, y, cw, ch, 24*u); ctx.fillStyle='rgba(24,12,38,0.97)'; ctx.fill();
  ctx.lineWidth=2.6; ctx.strokeStyle='rgba(255,214,130,0.75)'; ctx.stroke();
  txt('잠시 멈춤', W/2, y+pad+14*u, Math.round(30*u)+'px GWTitle', '#ffe9b0', 'center', 'rgba(30,12,40,0.9)', 4);
  txt('STAGE '+S.stage.n+' · '+S.stage.title, W/2, y+pad+46*u, 'bold '+Math.round(14*u)+'px GWBody', 'rgba(255,233,184,0.85)', 'center');
  let by=y+pad+70*u;
  const bx=Math.round(W/2-bw/2);
  drawBtn('pause-resume', bx, Math.round(by), Math.round(bw), Math.round(bh), 'gold', '계속하기', {font:'bold '+Math.round(Math.min(22*u,bh*0.48))+'px GWTitle', onTap:()=>{ S.paused=false; S.overlay=null; S.idleT=0; }});
  by+=bh+gap;
  drawBtn('pause-retry', bx, Math.round(by), Math.round(bw), Math.round(bh), 'dark', '다시 시작', {font:'bold '+Math.round(Math.min(20*u,bh*0.44))+'px GWBody', onTap:()=>{ retryStage(); }});
  by+=bh+gap;
  drawBtn('pause-select', bx, Math.round(by), Math.round(bw), Math.round(bh), 'dark', '스테이지 선택', {font:'bold '+Math.round(Math.min(20*u,bh*0.44))+'px GWBody', onTap:()=>{ gotoSelect(); }});
  by+=bh+gap;
  drawBtn('pause-snd', bx, Math.round(by), Math.round(bw), Math.round(bh), 'dark', SET.muted?'소리 켜기':'소리 끄기', {font:'bold '+Math.round(Math.min(20*u,bh*0.44))+'px GWBody', icon: SET.muted?'mute':'sound', iconX: bw*0.24, tx: bw*0.55, onTap:()=>{ toggleMute(); }});
}
let starGrad=null, starGradR=0;
function drawBigStars(cx, cy, stars, anim, u, R0){
  const R=R0||Math.min(W,H)*0.075, gap=R*2.5;
  if(!starGrad || starGradR!==R){
    starGradR=R; starGrad=ctx.createLinearGradient(0,-R,0,R);
    starGrad.addColorStop(0,'#fff3a8'); starGrad.addColorStop(0.55,'#ffd13e'); starGrad.addColorStop(1,'#f09a1e');
  }
  for(let j=0;j<3;j++){
    const sx=cx+(j-1)*gap, sy=cy + (j===1? -R*0.28:0);
    const t0=0.2+j*0.2;
    let sc=0.2, earned=j<stars;
    if(anim>t0) sc=lerp(0.3, 1, easeOutBack(clamp((anim-t0)/0.3,0,1), 2.4));
    else if(!earned) sc=0.85;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, sc); ctx.rotate((j-1)*0.12);
    // glow for earned
    if(earned && anim>t0){ ctx.save(); ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.55; const gs=R*4.2; ctx.drawImage(spr.glowGold, -gs/2,-gs/2, gs, gs); ctx.restore(); }
    starPath(ctx, 0, 0, R, R*0.45, 5);
    if(earned){
      ctx.fillStyle=starGrad; ctx.fill(); ctx.lineWidth=Math.max(2,R*0.1); ctx.strokeStyle='#8a5210'; ctx.lineJoin='round'; ctx.stroke();
      ctx.lineWidth=1.6; ctx.strokeStyle='rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(0,0,R*0.62, Math.PI*1.1, Math.PI*1.9); ctx.stroke();
    } else {
      ctx.fillStyle='rgba(255,255,255,0.08)'; ctx.fill(); ctx.lineWidth=Math.max(2,R*0.08); ctx.strokeStyle='rgba(255,225,160,0.35)'; ctx.join='round'; ctx.stroke();
    }
    ctx.restore();
  }
}
function renderResult(){
  const r=S.result; if(!r) return;
  dimScreen(0.74);
  const um=Math.min(L.u,1.25), pad=18;
  const cw=Math.min(W-(L.portrait?24:70), 430*um);
  const ch=Math.min(H-L.safeT-L.safeB-16, 470*um);
  const x=Math.round((W-cw)/2), y=Math.round((H-ch)/2);
  const nBtn=(r.win && S.stageIdx+1<STAGES.length)?3:2;
  const bh=Math.max(46, Math.min(58, Math.round(ch*0.12)));
  const gap=Math.max(6, Math.round(ch*0.018));
  const bw=cw-pad*2.2, bx=Math.round(W/2-bw/2);
  let by=y+ch-pad-bh;
  const btnTop=by-(nBtn-1)*(bh+gap);
  const contentTop=y+pad, contentBottom=btnTop-8, Hc=Math.max(60, contentBottom-contentTop);
  const Y=f=>contentTop+Hc*f;
  roundRect(ctx, x, y, cw, ch, 26*um); ctx.fillStyle='rgba(24,12,38,0.97)'; ctx.fill();
  ctx.lineWidth=2.8; ctx.strokeStyle='rgba(255,214,130,0.8)'; ctx.stroke();
  // title
  const fTitle=clamp(Math.round(Hc*0.115), 18, 34);
  txt(r.win?'STAGE CLEAR!':'STAGE FAILED', W/2, Y(0.06), fTitle+'px GWTitle', r.win?'#ffe27a':'#ffb3b3', 'center', 'rgba(30,12,40,0.92)', Math.max(3,fTitle*0.16));
  const fSub=clamp(Math.round(Hc*0.062), 11, 17);
  const subTxt=(r.win && S.stageIdx>=STAGES.length-1) ? ('축하합니다! 모든 스테이지 클리어!') : (S.stage.n+'번 스테이지 · '+S.stage.title);
  txt(subTxt, W/2, Y(0.155), 'bold '+fSub+'px GWBody', 'rgba(255,233,184,0.9)', 'center');
  // stars earned
  const starR=clamp(Math.round(Hc*0.13), 15, 40);
  drawBigStars(W/2, Y(0.385), r.win?r.stars:0, S.ovAnim, um, starR);
  // score
  const fLab=clamp(Math.round(Hc*0.06), 11, 15);
  txt('점수', W/2, Y(0.59), 'bold '+fLab+'px GWBody', '#ffd98e', 'center');
  const fScore=clamp(Math.round(Hc*0.17), 26, 50);
  txt(fmt(Math.round(S.resCount||0)), W/2, Y(0.71), fScore+'px GWTitle', '#fff8e6', 'center', 'rgba(30,12,40,0.9)', Math.max(4,fScore*0.11));
  // stat chips: max combo + best score with NEW badge
  const fStat=clamp(Math.round(Hc*0.062), 11, 16);
  ctx.font='bold '+fStat+'px GWBody';
  const mcTxt='최대 콤보 ×'+Math.max(1, r.maxCombo|0);
  const bestTxt='최고 '+fmt(r.best);
  const bTw=ctx.measureText(bestTxt).width;
  const w1=ctx.measureText(mcTxt).width + fStat*1.7;
  const newW=r.newRecord? Math.max(40, fStat*3.0) : 0;
  const w2=bTw + fStat*1.7 + (r.newRecord? newW+4 : 0);
  const gp=fStat*0.6;
  const chH=fStat*1.8, rowY=Y(0.875);
  let csx=W/2-(w1+gp+w2)/2;
  roundRect(ctx, csx, rowY-chH/2, w1, chH, chH/2); ctx.fillStyle='rgba(255,236,190,0.10)'; ctx.fill(); ctx.lineWidth=1.2; ctx.strokeStyle='rgba(255,214,130,0.45)'; ctx.stroke();
  txt(mcTxt, csx+w1/2, rowY+0.5, 'bold '+fStat+'px GWBody', '#ffe9b0', 'center');
  csx+=w1+gp;
  roundRect(ctx, csx, rowY-chH/2, w2, chH, chH/2); ctx.fillStyle='rgba(255,236,190,0.10)'; ctx.fill(); ctx.lineWidth=1.2; ctx.strokeStyle='rgba(255,214,130,0.45)'; ctx.stroke();
  txt(bestTxt, csx+fStat*0.85, rowY+0.5, 'bold '+fStat+'px GWBody', '#ffe9b0', 'left');
  if(r.newRecord){
    const nx=csx+fStat*0.85+bTw+4+newW/2, nh=fStat*1.45;
    ctx.save(); ctx.translate(nx, rowY+0.5); const pu=1+0.07*Math.sin(S.t*8); ctx.scale(pu,pu);
    roundRect(ctx, -newW/2, -nh/2, newW, nh, nh/2); ctx.fillStyle='#ff5d6c'; ctx.fill(); ctx.lineWidth=1.4; ctx.strokeStyle='#ffe9b0'; ctx.stroke();
    txt('NEW!', 0, 1, 'bold '+Math.max(9,Math.round(fStat*0.85))+'px GWTitle', '#fff', 'center'); ctx.restore();
  }
  // buttons (bottom-up)
  drawBtn('res-select', bx, Math.round(by), Math.round(bw), bh, 'dark', '스테이지 선택', {font:'bold '+Math.round(bh*0.44)+'px GWBody', onTap:()=>{ gotoSelect(); }});
  by-=bh+gap;
  drawBtn('res-retry', bx, Math.round(by), Math.round(bw), bh, 'dark', r.win?'다시 하기':'다시 도전', {font:'bold '+Math.round(bh*0.44)+'px GWBody', onTap:()=>{ retryStage(); }});
  by-=bh+gap;
  if(nBtn===3){
    drawBtn('res-next', bx, Math.round(by), Math.round(bw), bh, 'gold', '다음 스테이지', {font:'bold '+Math.round(bh*0.46)+'px GWTitle', onTap:()=>{ nextStage(); }});
  }
}
function renderFail(){
  const r=S.result; if(!r) return;
  dimScreen(0.74);
  const um=Math.min(L.u,1.25), pad=18;
  const cw=Math.min(W-(L.portrait?24:70), 420*um);
  const ch=Math.min(H-L.safeT-L.safeB-16, 430*um);
  const x=Math.round((W-cw)/2), y=Math.round((H-ch)/2);
  const bh=Math.max(46, Math.min(58, Math.round(ch*0.12)));
  const gap=Math.max(6, Math.round(ch*0.018));
  const bw=cw-pad*2.2, bx=Math.round(W/2-bw/2);
  let by=y+ch-pad-bh;
  const btnTop=by-(2-1)*(bh+gap);
  const contentTop=y+pad, contentBottom=btnTop-8, Hc=Math.max(60, contentBottom-contentTop);
  const Y=f=>contentTop+Hc*f;
  roundRect(ctx, x, y, cw, ch, 26*um); ctx.fillStyle='rgba(24,12,38,0.97)'; ctx.fill();
  ctx.lineWidth=2.8; ctx.strokeStyle='rgba(255,170,150,0.7)'; ctx.stroke();
  const fTitle=clamp(Math.round(Hc*0.13), 19, 32);
  txt('아쉬워요!', W/2, Y(0.08), fTitle+'px GWTitle', '#ffb3b3', 'center', 'rgba(30,12,40,0.92)', Math.max(3,fTitle*0.16));
  const fSub=clamp(Math.round(Hc*0.065), 11, 17);
  txt(S.stage.n+'번 스테이지 · '+S.stage.title, W/2, Y(0.20), 'bold '+fSub+'px GWBody', 'rgba(255,233,184,0.9)', 'center');
  // remaining goals
  const nG=Math.max(1, S.goals.length);
  const gTop=Y(0.28), gBot=Y(0.70);
  const rowGap=Math.max(2, Math.round(Hc*0.012));
  const rowH=clamp(Math.floor((gBot-gTop-rowGap*(nG-1))/nG), 20, 34);
  const totG=nG*rowH+rowGap*(nG-1);
  let gy=gTop+Math.max(0,(gBot-gTop-totG)/2);
  for(const g of S.goals){
    const it=goalInfo(g);
    const done=it.done;
    roundRect(ctx, x+pad, gy, cw-pad*2, rowH, rowH/2); ctx.fillStyle='rgba(255,236,190,0.07)'; ctx.fill();
    drawGoalIcon(it.icon, it.ci, x+pad+rowH*0.6, gy+rowH/2, rowH*0.74, done);
    ctx.font='bold '+Math.round(rowH*0.48)+'px GWBody'; ctx.textAlign='left'; ctx.textBaseline='middle';
    ctx.fillStyle=done?'#8ff0a8':'#fff2d2';
    ctx.fillText(ellipsis((done?'완료: ':'남은 목표: ')+it.text, cw-pad*2-rowH*1.5), x+pad+rowH*1.2, gy+rowH/2+1);
    gy+=rowH+rowGap;
  }
  const fScore=clamp(Math.round(Hc*0.10), 18, 26);
  txt('점수 '+fmt(r.score), W/2, Y(0.775), fScore+'px GWTitle', '#fff8e6', 'center', 'rgba(30,12,40,0.9)', 4);
  // max combo · best line
  const fStat=clamp(Math.round(Hc*0.058), 11, 15);
  ctx.font='bold '+fStat+'px GWBody';
  const mcLine='최대 콤보 ×'+Math.max(1, r.maxCombo|0)+'  ·  최고 '+fmt(r.best);
  txt(ellipsis(mcLine, cw-pad*2), W/2, Y(0.865), 'bold '+fStat+'px GWBody', '#ffe9b0', 'center');
  // stage tip (as many lines as fit)
  const fTip=clamp(Math.round(Hc*0.06), 11, 15);
  const tipTop=Y(0.945), lh=fTip*1.5;
  const maxLines=Math.floor((contentBottom-tipTop)/lh)+1;
  if(maxLines>0){
    ctx.font='bold '+fTip+'px GWBody';
    const tips=wrapLines(S.stage.tip, cw-pad*3);
    let ty=tipTop;
    for(let i=0;i<tips.length && i<maxLines;i++){
      ctx.fillStyle='rgba(255,235,200,0.75)'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(tips[i], W/2, ty); ty+=lh;
    }
  }
  drawBtn('fail-select', bx, Math.round(by), Math.round(bw), bh, 'dark', '스테이지 선택', {font:'bold '+Math.round(bh*0.44)+'px GWBody', onTap:()=>{ gotoSelect(); }});
  by-=bh+gap;
  drawBtn('fail-retry', bx, Math.round(by), Math.round(bw), bh, 'gold', '다시 도전', {font:'bold '+Math.round(bh*0.46)+'px GWTitle', onTap:()=>{ retryStage(); }});
}
function renderToast(t){
  if(!S.toast) return;
  const b=S.toast, p=clamp(b.t/b.dur,0,1);
  const a=p<0.18? p/0.18 : (p>0.75? (1-p)/0.25 : 1);
  ctx.save(); ctx.globalAlpha=a; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.font='bold '+Math.round(15*Math.min(L.u,1.3))+'px GWBody';
  const tw=ctx.measureText(b.text).width+34*Math.min(L.u,1.3), hh=40*Math.min(L.u,1.3);
  const cx=W/2, cy=H-(L.safeB+ (L.portrait?80:54));
  roundRect(ctx, cx-tw/2, cy-hh/2, tw, hh, hh/2); ctx.fillStyle='rgba(22,12,34,0.94)'; ctx.fill();
  ctx.lineWidth=1.5; ctx.strokeStyle='rgba(255,214,130,0.62)'; ctx.stroke();
  ctx.fillStyle='#fff2d2'; ctx.fillText(b.text, cx, cy+1);
  ctx.restore();
}
function renderFeverAura(t){
  if(!S.feverActive) return;
  const cs=L.cell, bx=L.bx, by=L.by, bw=L.boardW;
  const pulse=0.5+0.5*Math.sin(t*7);
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  // radiant border frame around the board
  const pad=cs*0.34;
  const grd=ctx.createLinearGradient(bx, by, bx+bw, by+bw);
  grd.addColorStop(0,'rgba(255,220,110,'+(0.42+0.22*pulse).toFixed(3)+')');
  grd.addColorStop(0.5,'rgba(255,150,70,'+(0.30+0.16*pulse).toFixed(3)+')');
  grd.addColorStop(1,'rgba(255,236,140,'+(0.42+0.22*pulse).toFixed(3)+')');
  ctx.strokeStyle=grd; ctx.lineWidth=Math.max(4, cs*0.13); ctx.lineJoin='round';
  roundRect(ctx, bx-pad, by-pad, bw+pad*2, bw+pad*2, cs*0.5); ctx.stroke();
  // warm corner auras
  const gs=cs*(2.6+0.5*pulse);
  ctx.globalAlpha=0.30+0.14*pulse;
  ctx.drawImage(spr.glowGold, bx-gs*0.42, by-gs*0.42, gs, gs);
  ctx.drawImage(spr.glowGold, bx+bw-gs*0.58, by-gs*0.42, gs, gs);
  ctx.drawImage(spr.glowGold, bx-gs*0.42, by+bw-gs*0.58, gs, gs);
  ctx.drawImage(spr.glowGold, bx+bw-gs*0.58, by+bw-gs*0.58, gs, gs);
  // orbiting rim sparkles
  const m=cs*0.55, x0=bx-m, y0=by-m, ww=bw+m*2, hh=bw+m*2;
  for(let i=0;i<12;i++){
    const su=(((t*0.11 + i/12)%1)+1)%1, s=su*4; let px, py;
    if(s<1){ px=x0+ww*s; py=y0; }
    else if(s<2){ px=x0+ww; py=y0+hh*(s-1); }
    else if(s<3){ px=x0+ww*(1-(s-2)); py=y0+hh; }
    else { px=x0; py=y0+hh*(1-(s-3)); }
    const tw=0.55+0.45*Math.sin(t*9+i*1.7);
    const sz=cs*(0.26+0.16*tw);
    ctx.globalAlpha=0.5+0.45*tw;
    ctx.save(); ctx.translate(px,py); ctx.rotate(t*1.6+i); ctx.drawImage(spr.spark[(i%2)?7:6], -sz/2,-sz/2, sz,sz); ctx.restore();
  }
  // interior twinkles
  for(let i=0;i<7;i++){
    const fx=Math.sin(i*12.9898)*43758.5453, fy=Math.sin((i+3)*78.233)*12543.123;
    const rr=fx-Math.floor(fx), cc=fy-Math.floor(fy);
    const tw=Math.pow(Math.max(0, Math.sin(t*3.2+i*1.9)), 3);
    if(tw<0.08) continue;
    const sz=cs*(0.2+0.2*tw);
    ctx.globalAlpha=tw*0.85;
    ctx.drawImage(spr.spark[(i%3===0)?6:7], bx+rr*bw-sz/2, by+cc*bw-sz/2, sz, sz);
  }
  ctx.restore();
}
function renderPlay(t){
  ctx.drawImage(bgCache.cv, 0, 0, W, H);
  drawMotes(t, 0.85);
  ctx.save(); ctx.translate(S.shakeX, S.shakeY);
  ctx.drawImage(boardCv, L.bx-L.boardPad, L.by-L.boardPad, L.boardW+2*L.boardPad, L.boardW+2*L.boardPad);
  renderTiles(t);
  renderFx(t);
  renderBanners(t);
  ctx.restore();
  renderFeverAura(t);
  if(L.portrait) renderHudPortrait(t); else renderHudLandscape(t);
  renderToast(t);
  if(S.overlay){
    const pre=S.hit.length;
    if(S.overlay==='intro') renderIntro();
    else if(S.overlay==='pause') renderPause();
    else if(S.overlay==='result') renderResult();
    else if(S.overlay==='fail') renderFail();
    if(S.overlay) S.hit.splice(0, pre); // modal: only overlay buttons are tappable
  }
}
/* =====================================================================
   MAIN — input, swap flow, update loop, init, debug API
   ===================================================================== */
let dragging=null;
let fpsAvg=60, frameCount=0, lastFpsT=0, lastTs=0;
let resizePending=false;
let dprCap=2, slowStreak=0;
let frozen=false, adaptive=true;

function cellFromPoint(x,y){
  const c=Math.floor((x-L.bx)/L.cell), r=Math.floor((y-L.by)/L.cell);
  if(r<0||r>=ROWS||c<0||c>=COLS) return null;
  return {r:r, c:c};
}

function startSwapAnim(a,b,cb){
  S.phase='swapping';
  S.swapAnim={a:a, b:b, t:0, dur:0.145, cb:cb};
}
function updateSwapAnim(dt){
  const sw=S.swapAnim; if(!sw) return;
  sw.t+=dt;
  const p=Math.min(1, sw.t/sw.dur), e=1-Math.pow(1-p,3);
  const ta=grid[sw.a.r][sw.a.c], tb=grid[sw.b.r][sw.b.c];
  if(ta){ ta.ox=(sw.b.c-sw.a.c)*L.cell*(1-e); ta.oy=(sw.b.r-sw.a.r)*L.cell*(1-e); }
  if(tb){ tb.ox=(sw.a.c-sw.b.c)*L.cell*(1-e); tb.oy=(sw.a.r-sw.b.r)*L.cell*(1-e); }
  if(p>=1){
    if(ta){ ta.ox=0; ta.oy=0; }
    if(tb){ tb.ox=0; tb.oy=0; }
    const cb=sw.cb; S.swapAnim=null;
    if(cb) cb();
  }
}
function trySwap(a,b){
  if(S.scene!=='play' || S.overlay || S.paused || S.phase!=='idle') return false;
  if(!a || !b) return false;
  if(Math.abs(a.r-b.r)+Math.abs(a.c-b.c)!==1) return false;
  const ta=grid[a.r][a.c], tb=grid[b.r][b.c];
  if(!ta || !tb){ S.sel=null; playSfx('invalid',{vol:0.6}); return false; }
  S.sel=null; S.validMoves=null; S.hint=null; S.idleT=0;
  grid[a.r][a.c]=tb; grid[b.r][b.c]=ta;
  playSfx('swap',{vol:0.75});
  startSwapAnim(a, b, ()=>{
    const combo=specialCombo(ta, tb);
    if(combo){
      consumeMove(); S.phase='busy'; S.combo=1;
      execSpecialCombo(combo, a, b);
      return;
    }
    const mres=processMatches([b, a]);
    if(mres && (mres.clear.length>0 || mres.spawns.length>0)){
      consumeMove(); S.phase='busy'; S.combo=1;
      queueMatchClear(mres, {spawns:mres.spawns});
    } else {
      grid[a.r][a.c]=ta; grid[b.r][b.c]=tb;
      addInvalidFx(a.r, a.c); addInvalidFx(b.r, b.c);
      startSwapAnim(a, b, ()=>{
        S.phase='idle'; playSfx('invalid',{vol:0.7}); addShake(2.8, 0.2); S.idleT=0;
      });
    }
  });
  return true;
}

/* ---------------- selection helpers ---------------- */
function canSwapMatch(a,b){
  const ta=grid[a.r][a.c], tb=grid[b.r][b.c];
  if(!ta||!tb) return false;
  if(specialCombo(ta,tb)) return true;
  grid[a.r][a.c]=tb; grid[b.r][b.c]=ta;
  const ok=hasAnyRunFast();
  grid[a.r][a.c]=ta; grid[b.r][b.c]=tb;
  return ok;
}
function validPartnersFor(r,c){
  const out=[];
  if(r<0||r>=ROWS||c<0||c>=COLS || crateG[r][c]>0 || !grid[r][c]) return out;
  const dirs=[[-1,0],[1,0],[0,-1],[0,1]];
  for(const d of dirs){
    const rr=r+d[0], cc=c+d[1];
    if(rr<0||rr>=ROWS||cc<0||cc>=COLS) continue;
    if(crateG[rr][cc]>0 || !grid[rr][cc]) continue;
    if(canSwapMatch({r:r,c:c},{r:rr,c:cc})) out.push({r:rr,c:cc});
  }
  return out;
}
function setSel(p){
  if(!p){ S.sel=null; S.validMoves=null; return; }
  S.sel={r:p.r, c:p.c}; S.validMoves=validPartnersFor(p.r,p.c);
}
function isAdjacent(a,b){ return !!(a && b && Math.abs(a.r-b.r)+Math.abs(a.c-b.c)===1); }

/* ---------------- pointer input ---------------- */
function onPointerDown(e){
  if(e.pointerType==='mouse' && e.button!==0) return;
  if(e.isPrimary===false) return;
  if(dragging && e.pointerId!==undefined && dragging.id!==undefined && e.pointerId!==dragging.id) return;
  e.preventDefault();
  unlockAudio(); startBgm();
  const x=e.clientX, y=e.clientY;
  const h=hitTest(x,y);
  if(h){
    S.press={id:h.id, t:0.2};
    playSfx('click',{vol:0.75});
    dragging=null; S.dragTrail=null; setSel(null); S.hint=null; S.idleT=0;
    try{ h.fn(); }catch(err){ console.error(err); }
    return;
  }
  if(S.scene!=='play' || S.overlay || S.paused) return;
  if(S.phase!=='idle') return;
  const p=cellFromPoint(x,y);
  if(!p) return;
  S.idleT=0; S.hint=null;
  if(crateG[p.r][p.c]>0 || !grid[p.r][p.c]){ playSfx('invalid',{vol:0.5}); setSel(null); return; }
  const prev=S.sel;
  if(prev && isAdjacent(prev, p)){
    // tapping a partner of the selected gem swaps right away (no wait for release)
    setSel(null); dragging=null; S.dragTrail=null;
    trySwap(prev, p);
    return;
  }
  const same = !!(prev && prev.r===p.r && prev.c===p.c);
  if(!same){ setSel(p); playSfx('select',{vol:0.9}); }
  dragging={r:p.r, c:p.c, x0:x, y0:y, id:e.pointerId, same:same};
  S.dragTrail={x0:cellCx(p.c), y0:cellCy(p.r), x:x, y:y};
}
function onPointerMove(e){
  if(!dragging) return;
  if(e.pointerId!==undefined && dragging.id!==undefined && e.pointerId!==dragging.id) return;
  e.preventDefault();
  const dx=e.clientX-dragging.x0, dy=e.clientY-dragging.y0;
  if(S.dragTrail){ S.dragTrail.x=e.clientX; S.dragTrail.y=e.clientY; }
  if(Math.hypot(dx,dy) >= L.cell*0.30){
    let dr=0, dc=0;
    if(Math.abs(dx)>Math.abs(dy)) dc=dx>0?1:-1; else dr=dy>0?1:-1;
    const from={r:dragging.r, c:dragging.c};
    const to={r:dragging.r+dr, c:dragging.c+dc};
    dragging=null; S.dragTrail=null;
    if(to.r>=0 && to.r<ROWS && to.c>=0 && to.c<COLS) trySwap(from, to);
  }
}
function onPointerUp(e){
  if(!dragging) return;
  if(e.pointerId!==undefined && dragging.id!==undefined && e.pointerId!==dragging.id) return;
  const d=dragging; dragging=null; S.dragTrail=null;
  if(S.scene!=='play' || S.overlay || S.paused || S.phase!=='idle') return;
  if(crateG[d.r][d.c]>0 || !grid[d.r][d.c]) return;
  // gem was selected on pointerdown; releasing on the same gem again deselects it
  if(d.same && S.sel && S.sel.r===d.r && S.sel.c===d.c){ setSel(null); }
}
function onPointerCancel(){ dragging=null; S.dragTrail=null; }

/* ---------------- fullscreen ---------------- */
function toggleFullscreen(){
  const el=document.documentElement;
  const req=el.requestFullscreen||el.webkitRequestFullscreen;
  const isFs=document.fullscreenElement||document.webkitFullscreenElement;
  if(!isFs){
    if(req){
      try{ const p=req.call(el); if(p&&p.catch) p.catch(()=>{ addToast('전체화면을 켤 수 없어요'); }); }
      catch(err){ addToast('전체화면을 켤 수 없어요'); }
    } else addToast('이 기기에서는 전체화면 버튼이 지원되지 않아요');
  } else {
    const ex=document.exitFullscreen||document.webkitExitFullscreen;
    try{ ex.call(document); }catch(err){}
  }
}

/* ---------------- update ---------------- */
function update(dt){
  dt=Math.min(dt, 0.05);
  S.t+=dt;
  if(S.press && S.press.t>0) S.press.t=Math.max(0, S.press.t-dt);
  if(S.scene==='play'){
    if(!S.paused){
      if(S.hitstop>0){
        // impact freeze: simulation & particles hold still for a few frames, only the shake continues
        S.hitstop=Math.max(0, S.hitstop-dt);
        updateShake(dt);
      } else {
        runTimers(dt);
        if(S.swapAnim) updateSwapAnim(dt);
        updateFall(dt);
        updateBonus(dt);
        if(S.feverActive && !S.overlay && S.phase!=='over'){ S.feverT-=dt; if(S.feverT<=0) endFever(); }
        if(S.phase==='idle' && !S.overlay){
          S.idleT+=dt;
          if(!S.hint && S.idleT>3.2){ const mv=findValidMove(); if(mv) S.hint={a:mv.a, b:mv.b, t:0}; }
          if(S.hint) S.hint.t+=dt;
        }
        for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){ const tl=grid[r][c]; if(tl && tl.spawnAnim>0) tl.spawnAnim-=dt; }
        for(const g of S.goals){ if(g.flash>0) g.flash-=dt; if(g.justDone>0) g.justDone-=dt; }
        updateFx(dt);
      }
    }
    if(S.overlay){
      S.ovAnim+=dt; S.overlayT+=dt;
      if(S.overlay==='result' && S.result){
        S.resCount=Math.min(S.result.score, (S.resCount||0)+Math.max(80, S.result.score*dt*2.4));
        const th=[0.24, 0.44, 0.64];
        while(S.starChimes<S.result.stars && S.ovAnim>=th[S.starChimes]){
          S.starChimes++;
          playSfx('chime',{rate:chimeRate(3+S.starChimes*2), vol:0.95});
          for(let k=0;k<6;k++) addConfetti();
        }
      }
    }
  } else {
    if(S.toast){ S.toast.t+=dt; if(S.toast.t>=S.toast.dur) S.toast=null; }
  }
}
function render(){
  S.hit.length=0;
  ensureBg();
  const t=S.t;
  if(S.scene==='title') renderTitle(t);
  else if(S.scene==='select') renderSelect(t);
  else renderPlay(t);
}
function frame(ts){
  if(frozen) return;
  requestAnimationFrame(frame);
  if(!lastTs) lastTs=ts;
  let dt=(ts-lastTs)/1000; lastTs=ts;
  if(dt<0 || dt>0.12) dt=0.016;
  update(dt);
  render();
  frameCount++;
  if(ts-lastFpsT>=500){
    fpsAvg=frameCount*1000/(ts-lastFpsT); frameCount=0; lastFpsT=ts;
    // adaptive resolution: if the device struggles, step render scale down (2 -> 1.5 -> 1)
    if(adaptive && fpsAvg<46 && dprCap>1 && S.scene==='play' && S.t>1.5){
      slowStreak++;
      if(slowStreak>=2){ dprCap=Math.max(1, dprCap-0.5); slowStreak=0; requestResize(); }
    } else slowStreak=0;
  }
}
function setFrozen(v){
  v=!!v;
  if(v===frozen) return;
  frozen=v;
  if(!frozen){ lastTs=0; requestAnimationFrame(frame); }
}

/* ---------------- resize ---------------- */
function applySize(force){
  const vv=window.visualViewport;
  const nw=Math.max(200, Math.round(vv? vv.width : window.innerWidth));
  const nh=Math.max(200, Math.round(vv? vv.height : window.innerHeight));
  const nd=Math.min(window.devicePixelRatio||1, dprCap);
  if(!force && nw===W && nh===H && nd===DPR) return;
  W=nw; H=nh; DPR=nd;
  cvEl.width=Math.max(2, Math.round(W*DPR));
  cvEl.height=Math.max(2, Math.round(H*DPR));
  cvEl.style.width=W+'px'; cvEl.style.height=H+'px';
  ctx.setTransform(DPR,0,0,DPR,0,0);
  ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality='high';
  computeLayout();
}
function requestResize(){
  if(resizePending) return;
  resizePending=true;
  requestAnimationFrame(()=>{ resizePending=false; applySize(); });
}

/* ---------------- init ---------------- */
function hideLoading(){
  const el=document.getElementById('loading');
  if(!el) return;
  el.style.opacity='0';
  setTimeout(()=>{ if(el.parentNode) el.parentNode.removeChild(el); }, 450);
}
function init(){
  cvEl=document.getElementById('cv');
  ctx=cvEl.getContext('2d', {alpha:false});
  satEl=document.getElementById('sat'); sabEl=document.getElementById('sab');
  loadSave();
  window.addEventListener('resize', requestResize);
  window.addEventListener('orientationchange', ()=>setTimeout(requestResize, 160));
  if(window.visualViewport){
    window.visualViewport.addEventListener('resize', requestResize);
    window.visualViewport.addEventListener('scroll', requestResize);
  }
  cvEl.addEventListener('pointerdown', onPointerDown, {passive:false});
  cvEl.addEventListener('pointermove', onPointerMove, {passive:false});
  cvEl.addEventListener('pointerup', onPointerUp);
  cvEl.addEventListener('pointercancel', onPointerCancel);
  cvEl.addEventListener('contextmenu', e=>e.preventDefault());
  document.addEventListener('gesturestart', e=>e.preventDefault());
  document.addEventListener('dblclick', e=>e.preventDefault());
  document.addEventListener('wheel', e=>{ if(e.ctrlKey) e.preventDefault(); }, {passive:false});
  document.addEventListener('visibilitychange', ()=>{ lastTs=0; });
  loadAll(()=>{
    buildSprites();
    const fontsReady=(document.fonts && document.fonts.load)
      ? Promise.all([document.fonts.load('40px GWTitle'), document.fonts.load('bold 40px GWBody'), document.fonts.load('40px GWBody')]).catch(()=>{}).then(()=>document.fonts.ready.catch(()=>{}))
      : Promise.resolve();
    Promise.race([fontsReady, new Promise(r=>setTimeout(r, 2200))]).then(()=>{
      applySize();
      hideLoading();
      requestAnimationFrame(frame);
      window.GW.ready=true;
    });
  });
}

/* ---------------- debug / test API ---------------- */
window.GW={
  get S(){ return S; },
  get grid(){ return grid; },
  get ice(){ return iceG; },
  get crate(){ return crateG; },
  get L(){ return L; },
  snapshot(){
    return {
      scene:S.scene, phase:S.phase, overlay:S.overlay, paused:S.paused,
      stage:S.stage? S.stage.n:0, stageIdx:S.stageIdx, score:S.score, moves:S.moves, combo:S.combo,
      goals:S.goals.map(g=>({kind:g.kind, type:g.type, target:g.target, done:g.done})),
      unlocked:PROG.unlocked, stars:PROG.stars, result:S.result, bonus:S.bonus?true:false,
      hint: S.hint? true:false,
      layout:{bx:L.bx, by:L.by, cell:L.cell, boardW:L.boardW, portrait:L.portrait},
      viewport:{W:W, H:H, dpr:DPR},
      audio:{mode:A.mode, unlocked:A.unlocked, bufs:Object.keys(A.bufs).length, built:A.built, bgmOn:A.bgmOn},
      muted:SET.muted,
      fx:{hitstop:+S.hitstop.toFixed(3), hitstops:S.stats.hitstops, maxCombo:S.stats.maxCombo, clears:S.stats.clears,
          shocks:S.stats.shocks, specials:S.stats.specials, comboB:S.comboB?S.comboB.n:0, banner:S.banner?S.banner.text:null,
          bannerSub:S.banner?S.banner.sub:null, cascadeRings:S.stats.cascadeRings, specialBanners:S.stats.specialBanners, comboChimes:S.stats.comboChimes, squashes:S.stats.squashes,
          popups:S.popups.length, rings:S.rings.length, beams:S.beams.length, flash:+S.boardFlash.toFixed(3),
          shakeMag:+S.shakeMag.toFixed(2), parts:PARTS.filter(p=>p.alive).length, invalid:S.invalidFx.length, scorePulse:+S.scorePulse.toFixed(2)},
      fever:{gauge:+S.fever.toFixed(1), active:S.feverActive, t:+S.feverT.toFixed(2), triggers:S.stats.feverTriggers, specials:S.stats.feverSpecials, pulse:+S.feverPulse.toFixed(2)},
      squash:S.squash.size, lastChime:S.lastChime, chimeLog:S.chimeLog.slice(-8),
      sel:S.sel? {r:S.sel.r, c:S.sel.c}:null, validMoves:S.validMoves? S.validMoves.length:0,
      hintPair:S.hint? {a:S.hint.a, b:S.hint.b}:null, idleT:+S.idleT.toFixed(2)
    };
  },
  hits(){ return S.hit.map(h=>({id:h.id, x:h.x, y:h.y, w:h.w, h:h.h})); },
  layout(){ return {W:W, H:H, dpr:DPR, portrait:L.portrait, u:L.u, us:L.us, cell:L.cell, boardW:L.boardW, bx:L.bx, by:L.by, boardPad:L.boardPad,
    safeT:L.safeT, safeB:L.safeB, topY:L.topY, topH:L.topH, hud:L.hud, strip:L.strip, side:L.side, hintBtn:L.hintBtn, feverBtn:L.feverBtn}; },
  stageKeys(){
    const out={scores:{}, stars:{}};
    for(let i=1;i<=STAGES.length;i++){
      try{ out.scores[i]=localStorage.getItem(stageScoreKey(i)); out.stars[i]=localStorage.getItem(stageStarsKey(i)); }catch(e){}
    }
    return out;
  },
  setFever(v){ if(S.feverActive) return S.fever; S.fever=clamp(+v||0,0,100); if(S.fever>=100 && !S.feverPending){ S.feverPending=true; waitThen(0.05, ()=>{ S.feverPending=false; if(S.fever>=100 && !S.feverActive && !S.finishing && S.phase!=='over' && !S.overlay) triggerFever(); }); } return S.fever; },
  feverNow(){ return triggerFever(); },
  endFever(){ endFever(); },
  comboChimeFreq: comboChimeFreq,
  boardTypes(){ return grid.map(row=>row.map(tl=> tl? ({t:tl.t, sp:tl.sp}):null)); },
  cellCenter(r,c){ return {x:L.bx+(c+0.5)*L.cell, y:L.by+(r+0.5)*L.cell}; },
  findValidMove(){ return findValidMove(); },
  trySwap(a,b){ return trySwap(a,b); },
  canSwapMatch: canSwapMatch, validPartnersFor: validPartnersFor,
  autoMove(){ const mv=findValidMove(); if(!mv) return null; trySwap(mv.a, mv.b); return mv; },
  bestMove(){
    let best=null, bestScore=-1;
    const tryCand=(a,b)=>{
      const ta=grid[a.r][a.c], tb=grid[b.r][b.c];
      if(!ta || !tb) return;
      let sc=0;
      const combo=specialCombo(ta,tb);
      if(combo){ sc=1200; if(combo==='prism+prism') sc=2000; else if(combo.indexOf('prism+')===0) sc=1500; }
      else {
        grid[a.r][a.c]=tb; grid[b.r][b.c]=ta;
        const runs=findRuns();
        grid[a.r][a.c]=ta; grid[b.r][b.c]=tb;
        if(runs.length){
          const cellSet=new Set(); let hasH=false, hasV=false, maxLen=0;
          for(const run of runs){ if(run.dir==='h') hasH=true; else hasV=true; if(run.cells.length>maxLen) maxLen=run.cells.length; run.cells.forEach(p=>cellSet.add(p.r*COLS+p.c)); }
          sc=cellSet.size*10;
          if(maxLen>=5) sc+=90; else if(hasH&&hasV) sc+=70; else if(maxLen===4) sc+=45;
          cellSet.forEach(k=>{
            const r=(k/COLS)|0, c=k%COLS; const tl0=(r===a.r&&c===a.c)?tb:(r===b.r&&c===b.c)?ta:grid[r][c];
            if(tl0){
              for(const g of S.goals){ if(g.kind==='collect' && g.type===tl0.t && g.done<g.target) sc+=14; }
              if(iceG[r][c]>0) sc+=26;
              if(tl0.sp) sc+=30;
            }
            for(let d2=0;d2<4;d2++){ const rr=r+(d2===0?1:d2===1?-1:0), cc=c+(d2===2?1:d2===3?-1:0); if(rr>=0&&rr<ROWS&&cc>=0&&cc<COLS&&crateG[rr][cc]>0) sc+=24; }
          });
        }
      }
      if(sc>bestScore){ bestScore=sc; best={a:a, b:b, score:sc}; }
    };
    for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++){
      if(c+1<COLS) tryCand({r:r,c:c},{r:r,c:c+1});
      if(r+1<ROWS) tryCand({r:r,c:c},{r:r+1,c:c});
    }
    return best;
  },
  botMove(){ const mv=this.bestMove(); if(!mv) return null; trySwap(mv.a, mv.b); return mv; },
  dismissOverlay(){ if(S.overlay==='intro'){ S.overlay=null; S.phase='idle'; S.idleT=0; S.hint=null; } },
  startStage: startStage, retryStage: retryStage, nextStage: nextStage,
  gotoTitle: gotoTitle, gotoSelect: gotoSelect,
  place(r,c,t,sp){ grid[r][c]=newTile(t, sp||0); },
  setScore(v){ S.score=v; },
  setMoves(v){ S.moves=v; },
  clearIce(){ for(let r=0;r<ROWS;r++) for(let c=0;c<COLS;c++) iceG[r][c]=0; },
  fps(){ return fpsAvg; },
  freeze(v){ setFrozen(v); return frozen; },
  isFrozen(){ return frozen; },
  setDprCap(v){ dprCap=clamp(v,1,3); requestResize(); return dprCap; },
  setAdaptive(v){ adaptive=!!v; return adaptive; },
  relayout(){ applySize(true); return {safeT:L.safeT, safeB:L.safeB}; },
  redraw(){ if(frozen){ bgCache.key=''; ensureBg(); render(); } return frozen; },
  forceHint(){ const mv=findValidMove(); if(mv){ S.hint={a:mv.a, b:mv.b, t:0}; S.idleT=3.3; } return mv; },
  settleNow(){ if(S.scene==='play' && !S.overlay && S.phase!=='over') settle(); },
  toggleFullscreen: toggleFullscreen
};

init();
})();
