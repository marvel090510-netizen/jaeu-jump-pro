/* ============================================================
   🚀 네온 궤도 슈터: 360° 코어 디펜스 — GameLand 모듈 (v2.4)
   • 중앙 에너지 코어를 지키며 궤도를 360° 회전하는 슈팅 디펜스
   • 소행성 · 분열 큐브 · 돌진 스피더 · 저격 드론 · 3웨이브마다 거대 궤도 보스
   • 오브 → 레벨업 → 무기/스킬 3선 택(트윈 샷 · 호밍 미사일 · 위성 포탑 · 피어싱 레이저 · 연사 · EMP 코일 · 추진기 · 실드 회복)
   • 60fps 캔버스: 별빛 패럴랙스 · 탄도 트레일 · 폭발 파티클 · 히트 스톱 · 화면 흔들림 · EMP 충격파 링
   • WebAudio 합성음(레이저 연사 · 폭발 · 레벨업 · 보스 경고 · EMP)
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var CX = 240, CY = 404;          // 코어 중심(가상 좌표)
  var ORBIT_R = 140;               // 전투기 궤도 반지름
  var CORE_R = 34;                 // 코어 반지름
  var SPAWN_R = 372;               // 적 스폰 반지름
  var TAU = Math.PI * 2;
  var STORE_KEY = 'jaeu.gameland.orbital-shooter.v1';
  var FONT = 'Pretendard,system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif';

  var C = {
    cyan: '#3ee7ff', mint: '#5affc8', pink: '#ff56d1', violet: '#9b6bff',
    gold: '#ffd166', red: '#ff3b5c', orange: '#ff9d5c', ink: '#eaf9ff',
    dim: '#8fa6c8', mute: '#6d7f9c'
  };

  var KIND = {
    asteroid: { r: 16, hp: 3, spd: 34, score: 10, xp: 1, color: '#8fd8ff' },
    cube: { r: 15, hp: 5, spd: 29, score: 18, xp: 2, color: '#5affc8' },
    cubeMini: { r: 9, hp: 2, spd: 46, score: 8, xp: 1, color: '#5affc8' },
    speeder: { r: 11, hp: 3, spd: 30, score: 22, xp: 2, color: '#ff9d5c' },
    sniper: { r: 13, hp: 4, spd: 42, score: 30, xp: 3, color: '#ff56d1' },
    boss: { r: 40, hp: 60, spd: 0, score: 320, xp: 16, color: '#ff3b6b' }
  };

  var CARDS = {
    twin: { ico: '🔱', name: '트윈 샷', accent: C.cyan, max: 3, info: function (lv) { return (lv + 1) + '갈래 동시 사격 — 사선이 넓어집니다'; } },
    homing: { ico: '🚀', name: '호밍 미사일', accent: C.orange, max: 3, info: function (lv) { return lv ? '미사일 피해 +1 · 발사 간격 단축' : '가장 가까운 적을 추적하는 유도 미사일'; } },
    sentry: { ico: '🛰️', name: '궤도 위성 포탑', accent: C.mint, max: 3, info: function (lv) { return '코어를 도는 자동 위성 포탑 ' + (lv ? '1기 추가' : '배치'); } },
    pierce: { ico: '🔺', name: '피어싱 레이저', accent: C.violet, max: 3, info: function (lv) { return '레이저 관통 +1 · 빔이 굵어집니다'; } },
    rapid: { ico: '⚡', name: '연사 속도', accent: C.gold, max: 4, info: function () { return '연사 간격 12% 단축'; } },
    empc: { ico: '💠', name: 'EMP 코일', accent: C.cyan, max: 3, info: function () { return 'EMP 충전 18% 단축 · 충격파 피해 +2'; } },
    thruster: { ico: '🌀', name: '추진기 과부하', accent: C.pink, max: 3, info: function () { return '궤도 회전 속도 16% 증가'; } }
  };

  /* ---------------- 유틸 ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pickOne(a) { return a[Math.floor(Math.random() * a.length)]; }
  function normAng(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
  function px(a, r) { return CX + Math.cos(a) * r; }
  function py(a, r) { return CY + Math.sin(a) * r; }
  function posOf(a, r) { return { x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r }; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function hexA(hex, a) {
    if (!hex || hex.charAt(0) !== '#') return hex;
    var r = parseInt(hex.substr(1, 2), 16), g = parseInt(hex.substr(3, 2), 16), b = parseInt(hex.substr(5, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ---------------- 합성음 (포털 🔇 연동) ---------------- */
  function createSynth() {
    var actx = null, master = null, lastShoot = 0;
    function muted() {
      try { if (window.GameLand && GameLand.state && GameLand.state.sound === false) return true; } catch (e) { }
      return false;
    }
    function ac() {
      if (muted()) return null;
      try {
        if (!actx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          actx = new AC();
          master = actx.createGain();
          master.gain.value = 0.34;
          master.connect(actx.destination);
        }
        if (actx.state === 'suspended') {
          var p = actx.resume();
          if (p && p.catch) p.catch(function () { });
        }
        return actx;
      } catch (e) { actx = null; return null; }
    }
    function tone(o) {
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, o.freq || 440), t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + (o.dur || 0.12));
      var peak = (o.gain == null ? 0.16 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.12));
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + (o.dur || 0.12) + 0.03);
    }
    function noise(o) {
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var len = Math.floor(c.sampleRate * ((o.dur || 0.2) + 0.05));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1200, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t0 + (o.dur || 0.2));
      f.Q.value = o.q == null ? 0.9 : o.q;
      var g = c.createGain();
      var peak = (o.gain == null ? 0.18 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.2));
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + (o.dur || 0.2) + 0.03);
    }
    return {
      unlock: function () { ac(); },
      shoot: function () {
        var c = ac(); if (!c) return;
        var n = c.currentTime;
        if (n - lastShoot < 0.055) return;
        lastShoot = n;
        tone({ freq: 1680, to: 980, dur: 0.045, type: 'square', gain: 0.028 });
        tone({ freq: 2600, to: 1800, dur: 0.03, type: 'triangle', gain: 0.012 });
      },
      boom: function (big) {
        if (big) {
          noise({ freq: 900, to: 70, dur: 0.6, gain: 0.26, filter: 'lowpass', q: 1.1 });
          tone({ freq: 160, to: 36, dur: 0.55, type: 'sine', gain: 0.22 });
          tone({ freq: 420, to: 90, dur: 0.28, type: 'sawtooth', gain: 0.06 });
        } else {
          noise({ freq: 1100, to: 180, dur: 0.16, gain: 0.13, filter: 'lowpass', q: 1 });
          tone({ freq: 300, to: 90, dur: 0.12, type: 'sine', gain: 0.08 });
        }
      },
      level: function () {
        [659, 880, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.11, delay: i * 0.06 });
        });
      },
      emp: function () {
        noise({ freq: 220, to: 3600, dur: 0.26, gain: 0.2, q: 1.6 });
        [880, 587, 293, 146].forEach(function (f, i) {
          tone({ freq: f, to: f * 0.5, dur: 0.3, type: 'sine', gain: 0.14, delay: i * 0.05 });
        });
        noise({ freq: 2600, to: 120, dur: 0.5, gain: 0.12, filter: 'lowpass', q: 0.8, delay: 0.06 });
      },
      empReady: function () {
        tone({ freq: 1320, dur: 0.1, type: 'triangle', gain: 0.07 });
        tone({ freq: 1760, dur: 0.14, type: 'sine', gain: 0.06, delay: 0.06 });
      },
      hurt: function () {
        tone({ freq: 240, to: 80, dur: 0.3, type: 'sawtooth', gain: 0.1 });
        noise({ freq: 700, to: 140, dur: 0.24, gain: 0.11, filter: 'lowpass', q: 1.1 });
      },
      alarm: function () {
        [0, 0.34, 0.68].forEach(function (d) {
          tone({ freq: 196, to: 148, dur: 0.26, type: 'sawtooth', gain: 0.075, delay: d });
        });
      },
      snipe: function () {
        tone({ freq: 1180, to: 520, dur: 0.09, type: 'square', gain: 0.035 });
      },
      pickup: function () {
        tone({ freq: 1240, to: 1720, dur: 0.06, type: 'triangle', gain: 0.055 });
      },
      dash: function () {
        noise({ freq: 500, to: 2600, dur: 0.18, gain: 0.1, q: 1.5 });
        tone({ freq: 260, to: 720, dur: 0.16, type: 'sawtooth', gain: 0.05 });
      },
      waveStart: function () {
        [523, 659, 784].forEach(function (f, i) { tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.075, delay: i * 0.07 }); });
      },
      waveClear: function () {
        [784, 1046, 1318].forEach(function (f, i) { tone({ freq: f, dur: 0.22, type: 'sine', gain: 0.08, delay: i * 0.08 }); });
      },
      bossDown: function () {
        noise({ freq: 1400, to: 60, dur: 0.9, gain: 0.24, filter: 'lowpass', q: 1 });
        [392, 523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.42, type: 'triangle', gain: 0.11, delay: 0.14 + i * 0.1 });
        });
      },
      lose: function () {
        [440, 330, 262, 196].forEach(function (f, i) { tone({ freq: f, dur: 0.3, type: 'sine', gain: 0.14, delay: i * 0.12 }); });
      }
    };
  }

  /* ---------------- 허브 카드 프리뷰 ---------------- */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#071026');
    g.addColorStop(0.55, '#060b1c');
    g.addColorStop(1, '#03060f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var cx = w / 2, cy = h * 0.52;
    var unit = Math.min(w, h);

    // 별
    for (var i = 0; i < 26; i++) {
      var sa = i * 2.39996 + t * 0.00006 * (1 + (i % 3));
      var sr = (0.16 + (i % 7) * 0.11) * unit;
      var sx = cx + Math.cos(sa) * sr, sy = cy + Math.sin(sa) * sr;
      var al = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.002 + i));
      ctx.fillStyle = 'rgba(170,220,255,' + al + ')';
      ctx.fillRect(sx, sy, 1.4, 1.4);
    }

    // 궤도 링
    var oR = unit * 0.3;
    ctx.beginPath();
    ctx.arc(cx, cy, oR, 0, TAU);
    ctx.strokeStyle = 'rgba(62,231,255,.20)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 코어 글로우
    var rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, unit * 0.24);
    rg.addColorStop(0, 'rgba(120,250,255,.5)');
    rg.addColorStop(0.4, 'rgba(62,231,255,.14)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(cx, cy, unit * 0.24, 0, TAU); ctx.fill();

    var pr = unit * 0.055 * (1 + Math.sin(t * 0.004) * 0.07);
    ctx.beginPath();
    for (var k = 0; k < 6; k++) {
      var ka = k / 6 * TAU + t * 0.0004;
      var kx = cx + Math.cos(ka) * pr, ky = cy + Math.sin(ka) * pr;
      if (k === 0) ctx.moveTo(kx, ky); else ctx.lineTo(kx, ky);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(200,250,255,.85)';
    ctx.fill();
    ctx.strokeStyle = '#3ee7ff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // 적
    var ef = [[0.4, 1.0, '#8fd8ff'], [2.1, 0.82, '#5affc8'], [3.5, 0.95, '#ff9d5c'], [4.9, 0.72, '#ff56d1'], [1.3, 0.6, '#ff8fb0']];
    for (var e = 0; e < ef.length; e++) {
      var ea = ef[e][0] + t * 0.00022 * (1 + (e % 2) * 0.5);
      var er = unit * 0.3 * ef[e][1];
      var ex = cx + Math.cos(ea) * er, ey = cy + Math.sin(ea) * er;
      ctx.beginPath();
      ctx.arc(ex, ey, Math.max(1.6, unit * 0.014), 0, TAU);
      ctx.fillStyle = ef[e][2];
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 전투기 + 탄도
    var pa = -Math.PI / 2 + t * 0.0006;
    var ppx = cx + Math.cos(pa) * oR, ppy = cy + Math.sin(pa) * oR;
    for (var b = 0; b < 3; b++) {
      var k2 = ((t * 0.0009 + b * 0.33) % 1);
      var br = oR + k2 * unit * 0.16;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(pa) * (br - unit * 0.05), cy + Math.sin(pa) * (br - unit * 0.05));
      ctx.lineTo(cx + Math.cos(pa) * br, cy + Math.sin(pa) * br);
      ctx.strokeStyle = 'rgba(190,250,255,' + (0.85 * (1 - k2)) + ')';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(ppx, ppy);
    ctx.rotate(pa + Math.PI / 2);
    var ss = Math.max(3.4, unit * 0.032);
    ctx.beginPath();
    ctx.moveTo(0, -ss);
    ctx.lineTo(ss * 0.62, ss * 0.5);
    ctx.lineTo(0, ss * 0.24);
    ctx.lineTo(-ss * 0.62, ss * 0.5);
    ctx.closePath();
    ctx.fillStyle = '#eafcff';
    ctx.shadowColor = '#3ee7ff';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.restore();

    // 확산 링
    var sp = (t % 1400) / 1400;
    ctx.beginPath();
    ctx.arc(cx, cy, unit * 0.06 + sp * unit * 0.34, 0, TAU);
    ctx.strokeStyle = 'rgba(62,231,255,' + (0.4 * (1 - sp)) + ')';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + Math.max(7, h * 0.085) + 'px ' + FONT;
    ctx.fillStyle = 'rgba(190,245,255,.9)';
    ctx.shadowColor = 'rgba(62,231,255,.8)';
    ctx.shadowBlur = 10;
    ctx.fillText('360° CORE', w / 2, h * 0.13);
    ctx.shadowBlur = 0;
    ctx.font = '800 ' + Math.max(5, h * 0.048) + 'px ' + FONT;
    ctx.fillStyle = 'rgba(143,166,200,.8)';
    ctx.fillText('ORBITAL DEFENSE', w / 2, h * 0.87);
  }

  /* ---------------- 게임 ---------------- */
  function create(root, api) {
    api = api || {};
    var SND = createSynth();
    function portal(name, arg) {
      try { var s = api.sfx; if (s && typeof s[name] === 'function') s[name](arg); } catch (e) { }
    }

    /* ---------- 통산 저장 ---------- */
    var store = { best: 0, games: 0, kills: 0, bestWave: 0, maxLevel: 1 };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Number(so.best) || 0;
          store.games = Number(so.games) || 0;
          store.kills = Number(so.kills) || 0;
          store.bestWave = Number(so.bestWave) || 0;
          store.maxLevel = Number(so.maxLevel) || 1;
        }
      }
    } catch (e) { }
    function saveStore() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { } }

    /* ---------- CSS ---------- */
    var CSS = [
      '#osWrap{position:relative;width:100%;max-width:680px;margin:0 auto;height:100%;display:flex;flex-direction:column;overflow:hidden;background:#03060f;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';color:#e8f6ff}',
      '#osWrap *{box-sizing:border-box}',
      '#osStage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;background:radial-gradient(700px 500px at 50% 42%,#081226,#03060f 72%)}',
      '#osStage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}',
      '#osWrap .os-pause{position:absolute;top:8px;right:8px;z-index:9;width:38px;height:38px;border-radius:12px;display:none;align-items:center;justify-content:center;font-size:15px;color:#cfe7ff;background:rgba(10,18,34,.72);border:1px solid rgba(120,180,255,.22);cursor:pointer}',
      '#osWrap .os-pause.is-live{display:flex}',
      '#osWrap .os-pause.is-on{border-color:rgba(255,209,102,.7);color:#ffd166}',
      /* 시작 카드 */
      '#osWrap .os-start{position:absolute;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;padding:12px;background:radial-gradient(600px 420px at 50% 40%,rgba(10,18,36,.72),rgba(3,5,12,.92));backdrop-filter:blur(4px);animation:osFade .24s ease both}',
      '#osWrap .os-start[hidden]{display:none}',
      '@keyframes osFade{from{opacity:0}to{opacity:1}}',
      '#osWrap .os-start-card{width:min(390px,100%);max-height:100%;overflow-y:auto;border-radius:20px;padding:16px 14px 14px;text-align:center;background:linear-gradient(180deg,rgba(22,32,60,.97),rgba(7,11,22,.99));border:1px solid rgba(120,180,255,.24);box-shadow:0 30px 70px -30px #000,inset 0 1px 0 rgba(255,255,255,.08)}',
      '#osWrap .os-start-emoji{font-size:32px;line-height:1;display:block;filter:drop-shadow(0 0 18px rgba(62,231,255,.65))}',
      '#osWrap .os-start-card h3{margin:6px 0 3px;font:900 19px/1.2 ' + FONT + ';letter-spacing:-.03em}',
      '#osWrap .os-start-sub{margin:0 0 11px;font:700 10.5px/1.5 ' + FONT + ';color:#8fa6c8}',
      '#osWrap .os-how{display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:0 0 11px}',
      '#osWrap .os-how div{display:flex;align-items:center;gap:6px;padding:6px 7px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(120,180,255,.1);text-align:left}',
      '#osWrap .os-how b{flex:0 0 auto;font:800 11px/1 ' + FONT + ';color:#9df0ff;min-width:32px}',
      '#osWrap .os-how span{font:700 9px/1.3 ' + FONT + ';color:#a9b9d0}',
      '#osWrap .os-start-best{margin:0 0 3px;font:800 11px/1.4 ' + FONT + ';color:#ffd166}',
      '#osWrap .os-start-stat{margin:0 0 11px;font:700 9.5px/1.4 ' + FONT + ';color:#6d7f9c}',
      '#osWrap .os-start-btn{display:block;width:100%;min-height:50px;border-radius:14px;border:0;cursor:pointer;color:#04121a;background:linear-gradient(180deg,#a6f7ff,#43e0ff);font:900 15px/1 ' + FONT + ';letter-spacing:.02em;box-shadow:0 12px 26px -14px rgba(62,231,255,.9);transition:transform .08s ease}',
      '#osWrap .os-start-btn:active{transform:scale(.97)}',
      '#osWrap .os-start-keys{margin:9px 0 0;font:700 8.5px/1.5 ' + FONT + ';color:#5e6f8c;word-break:keep-all}',
      /* 레벨업 카드 */
      '#osWrap .os-pick{position:absolute;inset:0;z-index:14;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;background:radial-gradient(520px 380px at 50% 44%,rgba(10,20,42,.8),rgba(3,5,12,.93));backdrop-filter:blur(5px);animation:osFade .2s ease both}',
      '#osWrap .os-pick[hidden]{display:none}',
      '#osWrap .os-pick-head{width:min(380px,100%);display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding:0 2px}',
      '#osWrap .os-pick-head b{font:900 16px/1 ' + FONT + ';color:#9df0ff;letter-spacing:.06em;text-shadow:0 0 16px rgba(62,231,255,.7)}',
      '#osWrap .os-pick-head span{font:800 9.5px/1 ' + FONT + ';color:#8fa6c8}',
      '#osWrap .os-cards{width:min(380px,100%);display:flex;flex-direction:column;gap:7px}',
      '#osWrap .os-card{display:flex;align-items:center;gap:9px;width:100%;min-height:60px;padding:9px 10px;border-radius:14px;text-align:left;cursor:pointer;color:#eaf9ff;font-family:' + FONT + ';border:1.5px solid rgba(120,180,255,.28);background:linear-gradient(180deg,rgba(26,40,70,.96),rgba(9,15,28,.99));transition:transform .07s ease,border-color .12s ease,box-shadow .15s ease}',
      '#osWrap .os-card:active{transform:scale(.98)}',
      '#osWrap .os-card.is-new{border-color:var(--acc,#3ee7ff);box-shadow:0 0 22px -8px var(--acc,#3ee7ff)}',
      '#osWrap .os-card-ico{flex:0 0 auto;width:36px;height:36px;border-radius:11px;display:flex;align-items:center;justify-content:center;font-size:18px;background:rgba(62,231,255,.1);border:1px solid var(--acc,#3ee7ff)}',
      '#osWrap .os-card-main{flex:1 1 auto;min-width:0}',
      '#osWrap .os-card-main b{display:block;font:900 13px/1.25 ' + FONT + '}',
      '#osWrap .os-card-main p{margin:2px 0 0;font:700 9.5px/1.4 ' + FONT + ';color:#9fb2cd;word-break:keep-all}',
      '#osWrap .os-card-side{flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:3px}',
      '#osWrap .os-card-side em{font:900 8px/1 ' + FONT + ';font-style:normal;color:#ffd166;padding:2px 5px;border-radius:6px;background:rgba(255,209,102,.14)}',
      '#osWrap .os-card-side i{font:900 10px/1 ' + FONT + ';font-style:normal;color:#6d7f9c}',
      '#osWrap .os-pick-hint{margin:2px 0 0;font:700 9px/1.4 ' + FONT + ';color:#5e6f8c}',
      /* 하단 조작 패드 */
      '#osWrap .os-pad{flex:0 0 auto;display:grid;grid-template-columns:1fr 1fr 1.15fr 1.15fr;gap:6px;padding:6px 7px calc(6px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,rgba(6,10,20,0),rgba(4,7,14,.9) 42%);border-top:1px solid rgba(62,231,255,.1);touch-action:manipulation}',
      '#osWrap .os-btn{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:clamp(64px,8.2vh,92px);padding:4px;border-radius:14px;overflow:hidden;cursor:pointer;color:#dff6ff;font-family:' + FONT + ';border:1.5px solid rgba(62,231,255,.3);background:linear-gradient(180deg,rgba(24,42,72,.95),rgba(8,14,27,.98));transition:transform .06s ease,border-color .12s ease,box-shadow .12s ease;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
      '#osWrap .os-btn:active,#osWrap .os-btn.is-on{transform:scale(.955);border-color:rgba(62,231,255,.9);box-shadow:0 0 20px -4px rgba(62,231,255,.55),inset 0 0 18px rgba(62,231,255,.16)}',
      '#osWrap .os-btn b{font:900 17px/1 ' + FONT + ';display:block}',
      '#osWrap .os-btn small{font:800 8px/1.2 ' + FONT + ';letter-spacing:.03em;color:#8fa6c8}',
      '#osWrap .os-btn.os-emp{border-color:rgba(255,209,102,.32)}',
      '#osWrap .os-btn.os-emp b{color:#ffd166}',
      '#osWrap .os-emp-fill{position:absolute;left:0;right:0;bottom:0;height:0%;background:linear-gradient(180deg,rgba(255,209,102,.34),rgba(255,209,102,.1));transition:height .1s linear;pointer-events:none}',
      '#osWrap .os-btn.os-emp.is-ready{border-color:rgba(255,209,102,.95);box-shadow:0 0 22px -2px rgba(255,209,102,.55);animation:osPulse 1.15s ease-in-out infinite}',
      '@keyframes osPulse{0%,100%{box-shadow:0 0 16px -4px rgba(255,209,102,.45)}50%{box-shadow:0 0 26px 2px rgba(255,209,102,.7)}}',
      '#osWrap .os-flip b{color:#ffa4e9}',
      /* 결과 카드 */
      '#osWrap .os-over .gm-overlay-card{width:min(400px,94%);padding:18px 15px}',
      '#osWrap .os-reward{margin:-4px 0 12px;font:900 11px/1.4 ' + FONT + ';color:#ffd166}',
      '#osWrap .os-ovf{font:700 9px/1.4 ' + FONT + ';color:#6d7f9c;margin:8px 0 0}',
      '@media (min-height:900px){#osWrap .os-start-card{width:min(440px,100%);padding:20px 18px}#osWrap .os-start-emoji{font-size:38px}#osWrap .os-start-card h3{font-size:22px}#osWrap .os-start-sub{font-size:12px}#osWrap .os-how div{padding:8px 9px}#osWrap .os-how b{font-size:12px}#osWrap .os-how span{font-size:10px}#osWrap .os-start-btn{min-height:56px;font-size:16px}#osWrap .os-start-keys{font-size:9.5px}',
      '@media (min-height:900px){#osWrap .os-pick-head,#osWrap .os-cards{width:min(440px,100%)}#osWrap .os-card{min-height:70px;padding:11px 12px}#osWrap .os-card-main b{font-size:15px}#osWrap .os-card-main p{font-size:11px}#osWrap .os-card-ico{width:42px;height:42px;font-size:21px}#osWrap .os-pick-head b{font-size:18px}}'
    ].join('\n');

    /* ---------- DOM ---------- */
    var wrap = document.createElement('div');
    wrap.id = 'osWrap';
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    wrap.appendChild(styleEl);

    var stage = document.createElement('div');
    stage.id = 'osStage';
    wrap.appendChild(stage);

    var canvas = document.createElement('canvas');
    stage.appendChild(canvas);
    var ctx = canvas.getContext('2d');

    var pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'os-pause';
    pauseBtn.id = 'osPauseBtn';
    pauseBtn.setAttribute('aria-label', '일시정지');
    pauseBtn.textContent = '⏸';
    stage.appendChild(pauseBtn);

    var startEl = document.createElement('div');
    startEl.className = 'os-start';
    startEl.innerHTML =
      '<div class="os-start-card">' +
      '<span class="os-start-emoji">🚀</span>' +
      '<h3>네온 궤도 슈터</h3>' +
      '<p class="os-start-sub">360° 코어 디펜스 — 궤도를 돌며 코어를 지켜라</p>' +
      '<div class="os-how">' +
      '<div><b>◀ ▶</b><span>좌우 회전 · 자동 연사</span></div>' +
      '<div><b>⚡</b><span>EMP 충격파 (게이지 충전)</span></div>' +
      '<div><b>🔄</b><span>방향 전환 대시</span></div>' +
      '<div><b>TAP</b><span>그 방향으로 조준 회전</span></div>' +
      '</div>' +
      '<p class="os-start-best" id="osStartBest">최고 기록 <b>0점</b></p>' +
      '<p class="os-start-stat" id="osStartStat">통산 0판</p>' +
      '<button type="button" class="os-start-btn" id="osStartBtn">▶ 출격</button>' +
      '<p class="os-start-keys">PC — A/D · ←/→ 회전 / Space EMP / Shift 대시 / P 일시정지</p>' +
      '</div>';
    stage.appendChild(startEl);

    var pickEl = document.createElement('div');
    pickEl.className = 'os-pick';
    pickEl.id = 'osPick';
    pickEl.hidden = true;
    pickEl.innerHTML =
      '<div class="os-pick-head"><b>LEVEL UP</b><span id="osPickSub">LV 2 · 강화 선택</span></div>' +
      '<div class="os-cards" id="osCards"></div>' +
      '<p class="os-pick-hint">카드를 탭하거나 <b>1 · 2 · 3</b> 키</p>';
    stage.appendChild(pickEl);

    var overEl = document.createElement('div');
    overEl.className = 'gm-overlay os-over';
    overEl.id = 'osOver';
    overEl.hidden = true;
    stage.appendChild(overEl);

    var pad = document.createElement('div');
    pad.className = 'os-pad';
    pad.innerHTML =
      '<button type="button" class="os-btn os-left" data-act="left"><b>◀</b><small>회전</small></button>' +
      '<button type="button" class="os-btn os-right" data-act="right"><b>▶</b><small>회전</small></button>' +
      '<button type="button" class="os-btn os-emp" data-act="emp" id="osEmpBtn"><span class="os-emp-fill" id="osEmpFill"></span><b>⚡</b><small>EMP</small></button>' +
      '<button type="button" class="os-btn os-flip" data-act="flip"><b>🔄</b><small>대시</small></button>';
    wrap.appendChild(pad);

    root.appendChild(wrap);

    var empBtn = pad.querySelector('#osEmpBtn');
    var empFill = pad.querySelector('#osEmpFill');
    var cardsEl = pickEl.querySelector('#osCards');
    var pickSub = pickEl.querySelector('#osPickSub');

    function refreshStartText() {
      var b = startEl.querySelector('#osStartBest');
      var s = startEl.querySelector('#osStartStat');
      if (b) b.innerHTML = '최고 기록 <b>' + U.num(store.best) + '점</b>';
      if (s) s.textContent = '통산 ' + U.num(store.games) + '판 · 최고 웨이브 ' + U.num(store.bestWave) + ' · 누적 처치 ' + U.num(store.kills);
    }
    refreshStartText();

    /* ---------- 레이아웃 ---------- */
    var cssW = 0, cssH = 0, dprNow = 1, scale = 1, ox = 0, oy = 0;
    function layout() {
      var bw = stage.clientWidth, bh = stage.clientHeight;
      if (bw < 8 || bh < 8) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      cssW = bw; cssH = bh; dprNow = dpr;
      canvas.width = Math.round(bw * dpr);
      canvas.height = Math.round(bh * dpr);
      canvas.style.width = bw + 'px';
      canvas.style.height = bh + 'px';
      scale = Math.min(bw / VW, bh / VH);
      ox = (bw - VW * scale) / 2;
      oy = (bh - VH * scale) / 2;
      // 하단 패드와 일시정지 버튼을 게임 화면 폭에 맞춥니다
      var fw = Math.round(VW * scale);
      pad.style.width = Math.max(fw, Math.min(cssW - 12, 320)) + 'px';
      pad.style.maxWidth = '100%';
      pad.style.marginLeft = 'auto';
      pad.style.marginRight = 'auto';
      pauseBtn.style.left = Math.max(6, Math.round(ox + fw - 46)) + 'px';
      pauseBtn.style.right = 'auto';
    }
    layout();
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(wrap);
      ro.observe(stage);
    }
    window.addEventListener('resize', layout);

    function v2c(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (clientX - r.left - ox) / (scale || 1),
        y: (clientY - r.top - oy) / (scale || 1)
      };
    }

    /* ---------- 상태 ---------- */
    var G = {
      phase: 'idle', paused: false, fast: false,
      t: 0, score: 0, wave: 0, waveState: 'idle', waveT: 0, introT: 0, clearT: 0, spawnEvents: [],
      kills: 0, level: 1, xp: 0, xpNeed: 10,
      coreHp: 10, coreMax: 10,
      combo: 0, comboT: 0, mult: 1,
      emp: 0, empReady: false,
      pick: null, pickQueue: 0,
      boss: null, bossWarnT: 0, bannerT: 0, bannerText: '', bannerSub: '',
      hitStop: 0, flash: 0, redFlash: 0, coreGuard: 0,
      over: false, coins: 0, newBest: false, bestScore: store.best, overAt: 0,
      extra: null
    };
    var P = { angle: -Math.PI / 2, dir: 1, base: 2.7, fireT: 0, missileT: 1.1, dashT: 0, dashCd: 0, dashDir: 1, invuln: 0, trail: [], aim: null, holdDir: 0 };
    var W = { twin: 0, homing: 0, sentry: 0, pierce: 0, rapid: 0, empc: 0, thruster: 0 };
    var enemies = [], bolts = [], ebullets = [], orbs = [], parts = [], rings = [], texts = [], sats = [];
    var eidSeq = 0;
    var keys = { left: false, right: false };
    var SHAKE = { mag: 0, t: 0, dur: 0.001, x: 0, y: 0 };

    function shake(mag, dur) {
      SHAKE.mag = Math.max(SHAKE.mag, mag);
      SHAKE.dur = Math.max(SHAKE.dur, dur || 0.22);
      SHAKE.t = SHAKE.dur;
    }
    function updateShake(dt) {
      if (SHAKE.t > 0) {
        SHAKE.t = Math.max(0, SHAKE.t - dt);
        var k = SHAKE.t / SHAKE.dur;
        var m = SHAKE.mag * k * k;
        SHAKE.x = (Math.random() * 2 - 1) * m;
        SHAKE.y = (Math.random() * 2 - 1) * m;
      } else { SHAKE.x = 0; SHAKE.y = 0; SHAKE.mag = 0; }
    }

    /* ---------- 별 / 글로우 스프라이트 ---------- */
    var STARS = [];
    for (var si = 0; si < 124; si++) {
      STARS.push({
        a: Math.random() * TAU,
        r: 22 + Math.pow(Math.random(), 0.68) * 620,
        z: 0.22 + Math.random() * 0.78,
        tw: Math.random() * TAU,
        s: 0.5 + Math.random() * 1.6
      });
    }
    var GLOW = {};
    function glowSprite(color) {
      if (GLOW[color]) return GLOW[color];
      var c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      var g = c.getContext('2d');
      var rg = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      rg.addColorStop(0, hexA(color, 1));
      rg.addColorStop(0.3, hexA(color, 0.5));
      rg.addColorStop(0.65, hexA(color, 0.12));
      rg.addColorStop(1, hexA(color, 0));
      g.fillStyle = rg;
      g.fillRect(0, 0, 64, 64);
      GLOW[color] = c;
      return c;
    }
    function glowAt(x, y, r, color, alpha) {
      var sp = glowSprite(color);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sp, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }

    /* ---------- 수치 ---------- */
    function fireInterval() { return 0.17 * Math.pow(0.88, W.rapid); }
    function rotSpeed() { return P.base * (1 + 0.16 * W.thruster); }
    function empCharge() { return 13 * Math.pow(0.82, W.empc); }
    function empDamage() { return 7 + W.empc * 2; }

    /* ---------- FX ---------- */
    function burst(x, y, n, color, spd, size) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU, v = spd * (0.35 + Math.random() * 0.9);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: 0.35 + Math.random() * 0.55, max: 0.9, color: color,
          size: size * (0.5 + Math.random()), rot: Math.random() * TAU, spin: (Math.random() - 0.5) * 8
        });
      }
      if (parts.length > 420) parts.splice(0, parts.length - 420);
    }
    function addText(x, y, txt, color, size) {
      texts.push({ x: x, y: y, vy: -36, life: 0.8, max: 0.8, text: txt, color: color || C.ink, size: size || 12 });
    }

    /* ---------- 웨이브 ---------- */
    function waveHint(n) {
      if (n === 2) return '분열하는 네온 큐브 주의';
      if (n === 3) return '거대 궤도 보스 접근';
      if (n === 4) return '코어로 돌진하는 스피더';
      if (n === 6) return '보스 웨이브';
      if (n >= 7) return '궤도 밖 저격 드론 출현';
      return '코어를 지켜라';
    }
    function pickKind(n) {
      var r = Math.random();
      if (n >= 7 && r < 0.17) return 'sniper';
      if (n >= 5 && r < 0.42) return 'speeder';
      if (n >= 3 && r < 0.68) return 'cube';
      return 'asteroid';
    }
    function buildWave(n) {
      var ev = [], t = 0.3;
      if (n % 3 === 0) {
        ev.push({ t: 1.4, kind: 'boss', ang: Math.random() * TAU });
        var extra = Math.min(8, 2 + Math.floor(n / 3) * 2);
        for (var i = 0; i < extra; i++) {
          t = 2.6 + i * 1.4;
          ev.push({ t: t, kind: i % 2 ? 'cube' : 'asteroid', ang: Math.random() * TAU });
        }
        return ev;
      }
      var count = Math.min(26, 5 + n * 2);
      var gap = Math.max(0.26, 0.74 - n * 0.028);
      for (var j = 0; j < count; j++) {
        t += gap * (0.7 + Math.random() * 0.7);
        ev.push({ t: t, kind: pickKind(n), ang: Math.random() * TAU });
      }
      return ev;
    }
    function startWave(n) {
      G.wave = n;
      G.waveT = 0;
      G.clearT = 0;
      G.introT = 0.85;
      G.waveState = 'intro';
      var boss = n % 3 === 0;
      G.bannerText = boss ? 'BOSS WAVE ' + n : 'WAVE ' + n;
      G.bannerSub = boss ? '⚠ 거대 궤도 보스 접근' : waveHint(n);
      G.bannerT = boss ? 2.0 : 1.5;
      G.spawnEvents = buildWave(n);
      if (boss) { G.bossWarnT = 2.1; SND.alarm(); }
      else SND.waveStart();
    }
    function updateWave(dt) {
      if (G.waveState === 'intro') {
        G.introT -= dt;
        if (G.introT <= 0) G.waveState = 'active';
        return;
      }
      if (G.waveState === 'active') {
        G.waveT += dt;
        while (G.spawnEvents.length && G.spawnEvents[0].t <= G.waveT) {
          var ev = G.spawnEvents.shift();
          spawnEnemy(ev.kind, ev.ang);
        }
        if (!G.spawnEvents.length && !enemies.length) {
          G.waveState = 'clear';
          G.clearT = 1.15;
          var bonus = 40 * G.wave;
          G.score += bonus;
          addText(CX, CY - 120, 'WAVE CLEAR +' + U.num(bonus), C.gold, 16);
          SND.waveClear();
        }
        return;
      }
      if (G.waveState === 'clear') {
        G.clearT -= dt;
        if (G.clearT <= 0) startWave(G.wave + 1);
      }
    }

    /* ---------- 적 ---------- */
    function spawnEnemy(kind, ang) {
      var k = KIND[kind];
      if (!k) return null;
      if (typeof ang !== 'number' || !isFinite(ang)) ang = Math.random() * TAU;
      ang = normAng(ang);
      var d = Math.abs(normAng(ang - P.angle));
      if (kind !== 'boss' && d < 0.3) ang = normAng(ang + Math.PI);
      var w = G.wave || 1;
      var hpScale = kind === 'boss' ? 10 : 0.55;
      var hp = Math.round(k.hp + Math.max(0, w - 1) * hpScale * (kind === 'cubeMini' ? 0.4 : 1));
      var rad = kind === 'boss' ? 214 : SPAWN_R;
      var e = {
        id: ++eidSeq, kind: kind, ang: ang, rad: rad,
        x: px(ang, rad), y: py(ang, rad),
        r: k.r, hp: hp, maxHp: hp,
        spd: k.spd * (1 + Math.max(0, w - 1) * 0.035),
        score: k.score, xp: k.xp, color: k.color,
        spin: Math.random() * TAU, t: 0, flash: 0, stun: 0, spawnT: 0.42,
        state: 'move', chargeT: 0, vx: 0, vy: 0, fireT: 1.1 + Math.random() * 1.2,
        gen: 0, enrage: false, pat: 0, seed: Math.random() * 10, minionT: 3.2
      };
      enemies.push(e);
      if (kind === 'boss') { G.boss = e; }
      rings.push({ x: e.x, y: e.y, r0: 4, r1: kind === 'boss' ? 90 : 34, t: 0, dur: 0.5, color: k.color, w: 2 });
      return e;
    }

    function damageEnemy(e, dmg, silent) {
      if (!e || e.hp <= 0) return;
      e.hp -= dmg;
      e.flash = 0.1;
      if (e.hp <= 0) { killEnemy(e, silent); }
    }

    function killEnemy(e, silent) {
      var idx = enemies.indexOf(e);
      if (idx < 0) return;
      enemies.splice(idx, 1);
      var big = e.kind === 'boss';
      if (e === G.boss) G.boss = null;
      G.kills += 1;
      var gain = Math.round(e.score * G.mult);
      G.score += gain;
      G.combo += 1;
      G.comboT = 1.9;
      G.mult = clamp(1 + (G.combo - 1) * 0.06, 1, 3);
      burst(e.x, e.y, big ? 110 : 16, e.color, big ? 340 : 150, big ? 5.2 : 2.6);
      rings.push({ x: e.x, y: e.y, r0: big ? 10 : 4, r1: big ? 240 : 34, t: 0, dur: big ? 0.9 : 0.34, color: big ? C.gold : e.color, w: big ? 5 : 1.6 });
      shake(big ? 22 : 5, big ? 0.6 : 0.16);
      G.hitStop = Math.max(G.hitStop, big ? 0.16 : 0.028);
      addText(e.x, e.y, '+' + U.num(gain), big ? C.gold : '#dff6ff', big ? 22 : 12);

      var orbN = big ? 8 : Math.min(4, Math.max(1, e.xp));
      var orbVal = big ? 2 : 1;
      for (var k = 0; k < orbN; k++) spawnOrb(e.x, e.y, orbVal);

      if (big) {
        SND.bossDown();
        G.coreHp = Math.min(G.coreMax, G.coreHp + 1);
        G.flash = 0.6;
        addText(CX, CY - 90, 'BOSS DOWN! 코어 +1', C.gold, 16);
      } else if (!silent) {
        SND.boom(false);
      }

      if (e.kind === 'cube' && e.gen < 1) {
        for (var j = 0; j < 2; j++) {
          var sub = spawnEnemy('cubeMini', normAng(e.ang + (j ? 0.18 : -0.18)));
          if (sub) {
            sub.rad = Math.max(CORE_R + 34, e.rad + 8);
            sub.x = px(sub.ang, sub.rad);
            sub.y = py(sub.ang, sub.rad);
            sub.spawnT = 0.18;
            sub.hp = Math.max(1, Math.round(sub.hp * 0.7));
            sub.maxHp = sub.hp;
          }
        }
      }
    }

    function spawnOrb(x, y, val) {
      var a = Math.random() * TAU;
      orbs.push({ x: x, y: y, vx: Math.cos(a) * rnd(30, 90), vy: Math.sin(a) * rnd(30, 90), t: 0, val: val, r: val > 1 ? 6 : 5 });
    }

    function fireEnemyAimed(e, count, spread, speed) {
      var pc = posOf(P.angle, ORBIT_R);
      var base = Math.atan2(pc.y - e.y, pc.x - e.x);
      for (var i = 0; i < count; i++) {
        var a = base + (i - (count - 1) / 2) * spread;
        ebullets.push({ x: e.x + Math.cos(a) * (e.r + 4), y: e.y + Math.sin(a) * (e.r + 4), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 5, t: 0 });
      }
      SND.snipe();
    }
    function fireEnemyRadial(e, count, speed, off) {
      for (var i = 0; i < count; i++) {
        var a = off + i / count * TAU;
        ebullets.push({ x: e.x + Math.cos(a) * (e.r + 2), y: e.y + Math.sin(a) * (e.r + 2), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 5.5, t: 0 });
      }
    }

    function updateEnemies(dt) {
      for (var i = enemies.length - 1; i >= 0; i--) {
        var e = enemies[i];
        if (!e) continue;
        e.t += dt;
        if (e.spawnT > 0) e.spawnT -= dt;
        if (e.flash > 0) e.flash -= dt;
        if (e.stun > 0) { e.stun -= dt; continue; }

        var dx = e.x - CX, dy = e.y - CY;
        var rad = Math.sqrt(dx * dx + dy * dy) || 0.001;
        var ang = Math.atan2(dy, dx);

        if (e.kind === 'asteroid' || e.kind === 'cube' || e.kind === 'cubeMini') {
          rad -= e.spd * dt;
          ang += Math.sin(e.t * 1.2 + e.seed) * 0.5 * dt;
          e.spin += dt * (e.kind === 'asteroid' ? 1.1 : 1.6);
        } else if (e.kind === 'speeder') {
          if (e.state === 'move') {
            rad -= e.spd * dt;
            ang += 0.28 * dt;
            if (rad < 244) { e.state = 'charge'; e.chargeT = 0.55; }
          } else if (e.state === 'charge') {
            e.chargeT -= dt;
            if (e.chargeT <= 0) {
              e.state = 'dash';
              var ta = Math.atan2(CY - e.y, CX - e.x);
              e.vx = Math.cos(ta) * 430;
              e.vy = Math.sin(ta) * 430;
              e.trailDash = 0;
            }
          } else {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
            rad = Math.sqrt((e.x - CX) * (e.x - CX) + (e.y - CY) * (e.y - CY));
            ang = Math.atan2(e.y - CY, e.x - CX);
            if (Math.random() < dt * 30) {
              parts.push({ x: e.x, y: e.y, vx: rnd(-20, 20), vy: rnd(-20, 20), life: 0.3, max: 0.3, color: C.orange, size: 2.4, rot: 0, spin: 0 });
            }
          }
        } else if (e.kind === 'sniper') {
          if (rad > 302) {
            rad -= e.spd * dt;
          } else {
            ang += 0.2 * dt;
            e.fireT -= dt;
            if (e.fireT <= 0) {
              e.fireT = Math.max(1.8, 2.9 - G.wave * 0.06);
              fireEnemyAimed(e, 1, 0, 195);
            }
          }
        } else if (e.kind === 'boss') {
          ang += 0.19 * dt;
          rad = 210 + Math.sin(e.t * 0.9) * 16;
          if (!e.enrage && e.hp <= e.maxHp * 0.55) {
            e.enrage = true;
            e.fireT = 0.7;
            addText(e.x, e.y - 60, 'OVERDRIVE!', C.red, 16);
            shake(10, 0.4);
            burst(e.x, e.y, 40, C.red, 200, 3.4);
          }
          e.fireT -= dt;
          if (e.fireT <= 0) {
            if (e.pat % 2 === 0) fireEnemyRadial(e, e.enrage ? 18 : 13, e.enrage ? 165 : 140, e.t * 0.7);
            else fireEnemyAimed(e, 3, 0.18, 210);
            e.pat += 1;
            e.fireT = e.enrage ? 1.7 : 2.4;
          }
          if (e.enrage) {
            e.minionT -= dt;
            if (e.minionT <= 0) {
              e.minionT = 4.4;
              var mm = spawnEnemy(Math.random() < 0.5 ? 'cube' : 'asteroid', normAng(e.ang + rnd(-0.5, 0.5)));
              if (mm) { mm.rad = 260; mm.x = px(mm.ang, mm.rad); mm.y = py(mm.ang, mm.rad); }
            }
          }
        }

        if (e.kind !== 'speeder' || e.state !== 'dash') {
          e.ang = ang;
          e.rad = rad;
          e.x = CX + Math.cos(ang) * rad;
          e.y = CY + Math.sin(ang) * rad;
        } else {
          e.ang = Math.atan2(e.y - CY, e.x - CX);
          e.rad = Math.sqrt((e.x - CX) * (e.x - CX) + (e.y - CY) * (e.y - CY));
        }

        // 코어 침투
        var reach = CORE_R + e.r * 0.55;
        if (e.kind !== 'boss' && rad <= reach) {
          enemies.splice(i, 1);
          burst(e.x, e.y, 22, e.color, 180, 3);
          rings.push({ x: e.x, y: e.y, r0: 4, r1: 70, t: 0, dur: 0.4, color: C.red, w: 2.4 });
          damageCore(1);
          continue;
        }
      }
    }

    /* ---------- 탄 ---------- */
    function fireBolts() {
      var n = 1 + W.twin;
      var spread = 0.12;
      for (var i = 0; i < n; i++) {
        var a = P.angle + (i - (n - 1) / 2) * spread;
        var s = posOf(a, ORBIT_R + 15);
        bolts.push({
          x: s.x, y: s.y, vx: Math.cos(a) * 590, vy: Math.sin(a) * 590,
          life: 1.15, pierce: W.pierce, kind: W.pierce > 0 ? 'laser' : 'bolt',
          dmg: 1, hit: [], target: null, homing: 0
        });
      }
      // 머즐 파티클
      var m = posOf(P.angle, ORBIT_R + 16);
      for (var k = 0; k < 3; k++) {
        parts.push({ x: m.x, y: m.y, vx: Math.cos(P.angle) * rnd(30, 90) + rnd(-25, 25), vy: Math.sin(P.angle) * rnd(30, 90) + rnd(-25, 25), life: 0.18, max: 0.18, color: C.cyan, size: 1.8, rot: 0, spin: 0 });
      }
      SND.shoot();
    }

    function fireMissile() {
      var s = posOf(P.angle, ORBIT_R + 12);
      var tgt = nearestEnemy(s.x, s.y, 460);
      var a = tgt ? Math.atan2(tgt.y - s.y, tgt.x - s.x) : P.angle;
      bolts.push({
        x: s.x, y: s.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
        life: 2.6, pierce: 0, kind: 'missile', dmg: 2 + W.homing,
        hit: [], target: tgt, homing: 4.6
      });
    }

    function nearestEnemy(x, y, maxD) {
      var best = null, bd = maxD * maxD;
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        var d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }

    function updateBolts(dt) {
      for (var i = bolts.length - 1; i >= 0; i--) {
        var b = bolts[i];
        b.life -= dt;
        if (b.kind === 'missile') {
          if (!b.target || b.target.hp <= 0 || enemies.indexOf(b.target) < 0) b.target = nearestEnemy(b.x, b.y, 420);
          if (b.target) {
            var want = Math.atan2(b.target.y - b.y, b.target.x - b.x);
            var cur = Math.atan2(b.vy, b.vx);
            var d2 = normAng(want - cur);
            var na = cur + clamp(d2, -b.homing * dt, b.homing * dt);
            var spd = Math.min(430, Math.sqrt(b.vx * b.vx + b.vy * b.vy) + 240 * dt);
            b.vx = Math.cos(na) * spd;
            b.vy = Math.sin(na) * spd;
          }
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        var rr2 = (b.x - CX) * (b.x - CX) + (b.y - CY) * (b.y - CY);
        if (b.life <= 0 || rr2 > 460 * 460) { bolts.splice(i, 1); continue; }

        var removed = false;
        for (var j = 0; j < enemies.length; j++) {
          var e = enemies[j];
          var dx = e.x - b.x, dy = e.y - b.y;
          if (dx * dx + dy * dy > (e.r + 6) * (e.r + 6)) continue;
          if (b.hit.indexOf(e.id) >= 0) continue;
          b.hit.push(e.id);
          if (b.kind === 'missile') {
            // 미사일 폭발
            burst(b.x, b.y, 14, C.orange, 150, 2.6);
            rings.push({ x: b.x, y: b.y, r0: 3, r1: 28, t: 0, dur: 0.26, color: C.orange, w: 2 });
            damageEnemy(e, b.dmg);
            bolts.splice(i, 1); removed = true;
            break;
          }
          damageEnemy(e, b.dmg);
          if (b.pierce > 0) {
            b.pierce -= 1;
          } else {
            burst(b.x, b.y, 4, C.cyan, 90, 1.6);
            bolts.splice(i, 1); removed = true;
            break;
          }
        }
        if (removed) continue;
      }
    }

    function updateEBullets(dt) {
      var pc = posOf(P.angle, ORBIT_R);
      for (var i = ebullets.length - 1; i >= 0; i--) {
        var b = ebullets[i];
        b.t += dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        var cdx = b.x - CX, cdy = b.y - CY;
        var cr = Math.sqrt(cdx * cdx + cdy * cdy);
        if (cr < CORE_R * 0.86) {
          // 코어 실드가 흡수 — 피해 없이 파문만 남깁니다
          ebullets.splice(i, 1);
          rings.push({ x: b.x, y: b.y, r0: 3, r1: 20, t: 0, dur: 0.26, color: C.mint, w: 1.6 });
          continue;
        }
        if (cr > 520) { ebullets.splice(i, 1); continue; }
        var pdx = b.x - pc.x, pdy = b.y - pc.y;
        if (pdx * pdx + pdy * pdy < 15 * 15) {
          ebullets.splice(i, 1);
          if (P.invuln <= 0) {
            P.invuln = 0.85;
            damageCore(1);
          }
          continue;
        }
      }
    }

    /* ---------- 코어 / 플레이어 ---------- */
    function damageCore(n) {
      if (G.phase !== 'run') return;
      if (G.coreGuard > 0) return;
      G.coreGuard = 0.9;
      G.coreHp -= n;
      G.redFlash = 1;
      G.flash = Math.max(G.flash, 0.35);
      shake(13, 0.4);
      SND.hurt();
      rings.push({ x: CX, y: CY, r0: CORE_R, r1: CORE_R + 60, t: 0, dur: 0.45, color: C.red, w: 3 });
      if (G.coreHp <= 0) { G.coreHp = 0; gameOver(); }
    }

    function doFlip() {
      if (G.phase !== 'run' || G.paused || G.pick) return;
      if (P.dashCd > 0) return;
      P.dir *= -1;
      P.dashDir = P.dir;
      P.dashT = 0.16;
      P.dashCd = 1.05;
      P.invuln = Math.max(P.invuln, 0.42);
      P.aim = null;
      var p = posOf(P.angle, ORBIT_R);
      for (var i = 0; i < 16; i++) {
        var a = P.angle + Math.PI + rnd(-0.7, 0.7);
        parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * rnd(60, 170), vy: Math.sin(a) * rnd(60, 170), life: rnd(0.2, 0.4), max: 0.4, color: C.pink, size: 2.4, rot: 0, spin: 0 });
      }
      rings.push({ x: p.x, y: p.y, r0: 5, r1: 48, t: 0, dur: 0.34, color: C.pink, w: 2 });
      SND.dash();
    }

    function useEmp() {
      if (G.phase !== 'run' || G.paused || G.pick || !G.empReady) return;
      G.empReady = false;
      G.emp = 0;
      var list = enemies.slice();
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (enemies.indexOf(e) < 0) continue;
        e.stun = Math.max(e.stun, 0.9);
        damageEnemy(e, empDamage(), true);
      }
      ebullets.length = 0;
      rings.push({ x: CX, y: CY, r0: CORE_R, r1: 500, t: 0, dur: 0.8, color: C.gold, w: 7 });
      rings.push({ x: CX, y: CY, r0: CORE_R * 0.6, r1: 430, t: 0, dur: 0.55, color: '#ffffff', w: 2.5 });
      for (var k = 0; k < 40; k++) {
        var a = Math.random() * TAU;
        parts.push({ x: CX + Math.cos(a) * CORE_R, y: CY + Math.sin(a) * CORE_R, vx: Math.cos(a) * rnd(240, 470), vy: Math.sin(a) * rnd(240, 470), life: rnd(0.3, 0.7), max: 0.7, color: C.gold, size: 3, rot: 0, spin: 0 });
      }
      G.flash = 0.55;
      G.hitStop = Math.max(G.hitStop, 0.06);
      shake(17, 0.5);
      SND.emp();
      addText(CX, CY - 96, 'EMP 충격파!', C.gold, 17);
      syncHud();
    }

    function updatePlayer(dt) {
      var spd = rotSpeed();
      if (P.dashCd > 0) P.dashCd = Math.max(0, P.dashCd - dt);
      if (P.invuln > 0) P.invuln = Math.max(0, P.invuln - dt);

      if (P.dashT > 0) {
        P.dashT -= dt;
        P.angle += P.dashDir * 3.4 * dt;
      } else if (P.aim !== null) {
        var d = normAng(P.aim - P.angle);
        if (Math.abs(d) < 0.02) {
          P.aim = null;
          if (P.holdDir) P.angle += P.holdDir * spd * 1.2 * dt;
        } else {
          P.angle += clamp(d, -spd * 1.55 * dt, spd * 1.55 * dt);
        }
      } else if (keys.left || keys.right) {
        P.angle += (keys.right ? 1 : -1) * spd * dt;
      }

      P.fireT -= dt;
      if (P.fireT <= 0) { fireBolts(); P.fireT += fireInterval(); }
      if (W.homing > 0) {
        P.missileT -= dt;
        if (P.missileT <= 0) { fireMissile(); P.missileT = 2.3 - W.homing * 0.3; }
      }

      var pc = posOf(P.angle, ORBIT_R);
      P.trail.push({ x: pc.x, y: pc.y });
      if (P.trail.length > 15) P.trail.shift();
    }

    function updateSats(dt) {
      var n = W.sentry;
      if (n <= 0) { sats.length = 0; return; }
      while (sats.length < n) sats.push({ a: 0, fireT: 0.5 });
      if (sats.length > n) sats.length = n;
      for (var i = 0; i < sats.length; i++) {
        var s = sats[i];
        s.a = G.t * 1.45 + i * TAU / n;
        s.fireT -= dt;
        if (s.fireT <= 0) {
          s.fireT = 1.15;
          var p = posOf(s.a, 92);
          var tgt = nearestEnemy(p.x, p.y, 430);
          var a = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : s.a;
          bolts.push({ x: p.x, y: p.y, vx: Math.cos(a) * 510, vy: Math.sin(a) * 510, life: 0.95, pierce: 0, kind: 'sat', dmg: 1, hit: [], target: null, homing: 0 });
        }
      }
    }

    function updateOrbs(dt) {
      var pc = posOf(P.angle, ORBIT_R);
      for (var i = orbs.length - 1; i >= 0; i--) {
        var o = orbs[i];
        o.t += dt;
        var dx = pc.x - o.x, dy = pc.y - o.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (o.t > 0.22 && d < 170) {
          o.vx += dx / d * 620 * dt;
          o.vy += dy / d * 620 * dt;
        }
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.vx *= (1 - 1.7 * dt);
        o.vy *= (1 - 1.7 * dt);
        if (d < 17) {
          orbs.splice(i, 1);
          addXp(o.val);
          SND.pickup();
          for (var k = 0; k < 5; k++) {
            parts.push({ x: o.x, y: o.y, vx: rnd(-60, 60), vy: rnd(-60, 60), life: 0.26, max: 0.26, color: o.val > 1 ? C.gold : C.cyan, size: 2, rot: 0, spin: 0 });
          }
          continue;
        }
        if (o.t > 10) orbs.splice(i, 1);
      }
    }

    function addXp(n) {
      G.xp += n;
      while (G.xp >= G.xpNeed) {
        G.xp -= G.xpNeed;
        G.level += 1;
        G.xpNeed = Math.round(10 + G.level * 7);
        G.pickQueue += 1;
      }
    }

    function updateFX(dt) {
      updateShake(dt);
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= (1 - 2.4 * dt);
        p.vy *= (1 - 2.4 * dt);
        p.rot += p.spin * dt;
      }
      for (var j = rings.length - 1; j >= 0; j--) {
        var r = rings[j];
        r.t += dt;
        if (r.t >= r.dur) rings.splice(j, 1);
      }
      for (var k = texts.length - 1; k >= 0; k--) {
        var tx = texts[k];
        tx.life -= dt;
        if (tx.life <= 0) { texts.splice(k, 1); continue; }
        tx.y += tx.vy * dt;
        tx.vy *= (1 - 1.4 * dt);
      }
    }

    /* ---------- 레벨업 카드 ---------- */
    function newCard(k) {
      var d = CARDS[k], lv = W[k];
      return { kind: 'card', key: k, lv: lv, isNew: lv === 0, ico: d.ico, title: d.name, accent: d.accent, desc: d.info(lv), max: d.max };
    }
    function healCard() {
      return { kind: 'heal', key: 'heal', lv: 0, isNew: false, ico: '💖', title: '코어 실드 회복', accent: C.red, desc: '코어 에너지를 2칸 즉시 회복', max: 0 };
    }
    function buildCards() {
      var keysArr = ['twin', 'homing', 'sentry', 'pierce', 'rapid', 'empc', 'thruster'];
      var pool = [];
      for (var i = 0; i < keysArr.length; i++) {
        var k = keysArr[i];
        if (W[k] < CARDS[k].max) pool.push(newCard(k));
      }
      if (G.coreHp < G.coreMax) pool.push(healCard());
      var news = [], rest = [];
      for (var j = 0; j < pool.length; j++) { (pool[j].isNew ? news : rest).push(pool[j]); }
      shuffle(rest);
      var out = [];
      if (news.length) out.push(pickOne(news));
      for (var a = 0; a < rest.length && out.length < 3; a++) out.push(rest[a]);
      var all = shuffle(pool.slice());
      for (var b = 0; b < all.length && out.length < 3; b++) if (out.indexOf(all[b]) < 0) out.push(all[b]);
      while (out.length < 3) out.push(healCard());
      return out;
    }
    function openPick() {
      if (G.phase !== 'run' || G.pickQueue <= 0) return;
      G.pick = { cards: buildCards() };
      renderPick();
      pickEl.hidden = false;
      SND.level();
      try { portal('power'); } catch (e) { }
    }
    function renderPick() {
      cardsEl.textContent = '';
      G.pick.cards.forEach(function (card, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'os-card' + (card.isNew ? ' is-new' : '');
        b.style.setProperty('--acc', card.accent);
        b.dataset.i = String(i);
        var tag = card.isNew ? 'NEW' : (card.kind === 'heal' ? '회복' : 'Lv.' + card.lv + ' → ' + (card.lv + 1));
        b.innerHTML =
          '<span class="os-card-ico">' + card.ico + '</span>' +
          '<span class="os-card-main"><b>' + card.title + '</b><p>' + card.desc + '</p></span>' +
          '<span class="os-card-side"><em>' + tag + '</em><i>' + (i + 1) + '</i></span>';
        b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); chooseCard(i); });
        cardsEl.appendChild(b);
      });
      pickSub.textContent = 'LV ' + G.level + ' · 강화 선택' + (G.pickQueue > 1 ? ' (+' + (G.pickQueue - 1) + ')' : '');
    }
    function chooseCard(i) {
      if (!G.pick) return;
      var c = G.pick.cards[i];
      if (!c) return;
      if (c.kind === 'heal') G.coreHp = Math.min(G.coreMax, G.coreHp + 2);
      else W[c.key] = Math.min(CARDS[c.key].max, W[c.key] + 1);
      G.pick = null;
      G.pickQueue = Math.max(0, G.pickQueue - 1);
      pickEl.hidden = true;
      SND.pickup();
      try { portal('tap'); } catch (e) { }
      if (G.pickQueue > 0) openPick();
      syncHud();
    }

    /* ---------- 시작 / 종료 ---------- */
    function hideAll() {
      startEl.hidden = true;
      pickEl.hidden = true;
      overEl.hidden = true;
      pauseBtn.classList.add('is-live');
      pauseBtn.classList.remove('is-on');
    }
    function startRun() {
      G.phase = 'run';
      G.over = false;
      G.paused = false;
      G.t = 0; G.score = 0; G.wave = 0; G.waveT = 0; G.introT = 0; G.clearT = 0;
      G.kills = 0; G.level = 1; G.xp = 0; G.xpNeed = 10;
      G.coreHp = 10; G.coreMax = 10;
      G.combo = 0; G.comboT = 0; G.mult = 1;
      G.emp = 0; G.empReady = false;
      G.pick = null; G.pickQueue = 0;
      G.boss = null; G.bossWarnT = 0; G.bannerT = 0; G.bannerText = ''; G.bannerSub = '';
      G.hitStop = 0; G.flash = 0; G.redFlash = 0; G.coreGuard = 0;
      G.coins = 0; G.newBest = false;
      W.twin = W.homing = W.sentry = W.pierce = W.rapid = W.empc = W.thruster = 0;
      P.angle = -Math.PI / 2; P.dir = 1; P.fireT = 0; P.missileT = 1.1;
      P.dashT = 0; P.dashCd = 0; P.invuln = 0; P.aim = null; P.holdDir = 0;
      P.trail.length = 0;
      enemies.length = 0; bolts.length = 0; ebullets.length = 0; orbs.length = 0;
      parts.length = 0; rings.length = 0; texts.length = 0; sats.length = 0;
      keys.left = false; keys.right = false;
      hideAll();
      syncHud();
      startWave(1);
      SND.unlock();
      try { api.addPlay(); } catch (e) { }
    }

    function gameOver() {
      if (G.phase === 'over') return;
      G.phase = 'over';
      G.over = true;
      G.overAt = G.t;
      var prevBest = 0;
      try { prevBest = api.getBest ? (api.getBest() || 0) : (store.best || 0); } catch (e) { prevBest = store.best || 0; }
      G.newBest = G.score > prevBest;
      G.bestScore = G.newBest ? G.score : prevBest;
      G.coins = clamp(Math.round(G.score / 100) + Math.floor(G.wave / 2), 1, 40);
      try { api.setBest(G.score); } catch (e) { }
      try { api.addCoins(G.coins, '네온 궤도 슈터 점수'); } catch (e) { }
      store.games += 1;
      store.kills += G.kills;
      store.best = Math.max(store.best, G.score);
      store.bestWave = Math.max(store.bestWave, G.wave);
      store.maxLevel = Math.max(store.maxLevel, G.level);
      saveStore();
      P.aim = null;
      shake(20, 0.6);
      burst(CX, CY, 70, C.cyan, 300, 4.5);
      rings.push({ x: CX, y: CY, r0: CORE_R, r1: 400, t: 0, dur: 0.9, color: C.red, w: 5 });
      SND.boom(true);
      SND.lose();
      showOver();
      pauseBtn.classList.remove('is-live');
    }

    function showOver() {
      var title = G.newBest ? '🏆 신기록!' : '코어 방어 종료';
      overEl.innerHTML =
        '<div class="gm-overlay-card">' +
        '<span class="gm-result-emoji">' + (G.newBest ? '🏆' : '🚀') + '</span>' +
        '<h3 class="gm-result-title">' + title + '</h3>' +
        '<p class="gm-result-sub">웨이브 ' + U.num(G.wave) + ' 까지 방어 · 처치 ' + U.num(G.kills) + ' · LV ' + U.num(G.level) + '</p>' +
        '<div class="gm-result-grid">' +
        '<div class="gm-result-cell"><small>점수</small><b>' + U.num(G.score) + '</b></div>' +
        '<div class="gm-result-cell"><small>도달 웨이브</small><b>' + U.num(G.wave) + '</b></div>' +
        '<div class="gm-result-cell"><small>최고 기록</small><b>' + U.num(G.bestScore) + '</b></div>' +
        '</div>' +
        '<p class="os-reward">🪙 +' + U.num(G.coins) + ' 코인 지급</p>' +
        '<div class="gm-result-btns">' +
        '<button type="button" class="gm-btn gm-btn-primary" id="osAgain">🔄 다시 하기</button>' +
        '<button type="button" class="gm-btn gm-btn-ghost" id="osHome">← 포털로</button>' +
        '</div>' +
        '<p class="os-ovf">통산 ' + U.num(store.games) + '판 · 최고 웨이브 ' + U.num(store.bestWave) + '</p>' +
        '</div>';
      overEl.hidden = false;
      var again = overEl.querySelector('#osAgain');
      var home = overEl.querySelector('#osHome');
      if (again) again.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); startRun(); });
      if (home) home.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        try { if (api.back) api.back(); } catch (err) { }
      });
    }

    function togglePause() {
      if (G.phase !== 'run') return;
      G.paused = !G.paused;
      pauseBtn.classList.toggle('is-on', G.paused);
      pauseBtn.textContent = G.paused ? '▶' : '⏸';
      if (!G.paused) lastT = 0;
      try { portal('tap'); } catch (e) { }
    }

    /* ---------- 입력 ---------- */
    var ptr = { id: null, x0: 0, y0: 0, lx: 0, mode: null };

    function onCanvasDown(e) {
      if (G.phase !== 'run' || G.paused || G.pick) return;
      e.preventDefault();
      var v = v2c(e.clientX, e.clientY);
      ptr.id = e.pointerId;
      ptr.x0 = v.x; ptr.y0 = v.y; ptr.lx = v.x;
      ptr.mode = 'aim';
      var a = Math.atan2(v.y - CY, v.x - CX);
      P.aim = a;
      var d = normAng(a - P.angle);
      P.holdDir = Math.abs(d) < 0.03 ? (P.dir || 1) : (d > 0 ? 1 : -1);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function onCanvasMove(e) {
      if (ptr.id === null || e.pointerId !== ptr.id) return;
      var v = v2c(e.clientX, e.clientY);
      if (Math.abs(v.x - ptr.x0) > 13 && ptr.mode !== 'drag') {
        ptr.mode = 'drag';
        P.aim = null;
      }
      if (ptr.mode === 'drag') {
        P.angle += (v.x - ptr.lx) * 0.0125;
      }
      ptr.lx = v.x;
    }
    function onCanvasUp(e) {
      if (ptr.id === null) return;
      if (e.pointerId !== undefined && e.pointerId !== ptr.id) return;
      // 탭(끌지 않은 입력)은 그 방향으로 계속 회전 — 끌었으면 그 자리에서 멈춤
      if (ptr.mode === 'drag') P.aim = null;
      P.holdDir = 0;
      ptr.id = null;
      ptr.mode = null;
    }

    canvas.addEventListener('pointerdown', onCanvasDown);
    canvas.addEventListener('pointermove', onCanvasMove);
    canvas.addEventListener('pointerup', onCanvasUp);
    canvas.addEventListener('pointercancel', onCanvasUp);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function bindHold(btn, on, off) {
      function down(e) {
        e.preventDefault();
        if (btn.setPointerCapture && e.pointerId !== undefined) { try { btn.setPointerCapture(e.pointerId); } catch (err) { } }
        btn.classList.add('is-on');
        on();
      }
      function up(e) {
        if (e) e.preventDefault();
        btn.classList.remove('is-on');
        if (off) off();
      }
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') up(e); });
    }

    bindHold(pad.querySelector('.os-left'), function () { keys.left = true; P.aim = null; }, function () { keys.left = false; });
    bindHold(pad.querySelector('.os-right'), function () { keys.right = true; P.aim = null; }, function () { keys.right = false; });
    bindHold(empBtn, function () { useEmp(); }, null);
    bindHold(pad.querySelector('.os-flip'), function () { doFlip(); }, null);

    var startBtn = startEl.querySelector('#osStartBtn');
    if (startBtn) startBtn.addEventListener('click', function (e) { e.preventDefault(); startRun(); });
    pauseBtn.addEventListener('click', function (e) { e.preventDefault(); togglePause(); });

    function keyBlocked(e) {
      var t = e.target;
      if (!t || !t.tagName) return false;
      var tag = t.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
    }
    function onKeyDown(e) {
      if (keyBlocked(e)) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        keys.left = true; P.aim = null; e.preventDefault();
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        keys.right = true; P.aim = null; e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar') {
        e.preventDefault();
        if (G.phase === 'idle' || G.phase === 'over') startRun();
        else if (G.pick) { /* 카드 선택 대기 */ }
        else useEmp();
      } else if (k === 'Shift') {
        e.preventDefault();
        doFlip();
      } else if (k === 'Enter') {
        if (G.phase === 'idle' || G.phase === 'over') { e.preventDefault(); startRun(); }
        else if (G.pick) { e.preventDefault(); chooseCard(0); }
      } else if (k === 'p' || k === 'P' || k === 'Escape') {
        e.preventDefault();
        togglePause();
      } else if (G.pick && (k === '1' || k === '2' || k === '3')) {
        e.preventDefault();
        chooseCard(parseInt(k, 10) - 1);
      }
    }
    function onKeyUp(e) {
      if (keyBlocked(e)) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
    }
    function onBlur() { keys.left = false; keys.right = false; }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    /* ---------- HUD 동기화 ---------- */
    function syncHud() {
      if (!empFill || !empBtn) return;
      var pct = Math.round((G.empReady ? 1 : G.emp) * 100);
      empFill.style.height = pct + '%';
      empBtn.classList.toggle('is-ready', !!G.empReady);
    }

    /* ---------- 스텝 ---------- */
    var lastTransient = 0;
    function step(dt) {
      if (G.hitStop > 0) { G.hitStop -= dt; dt *= 0.16; }
      G.t += dt;
      if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.6);
      if (G.coreGuard > 0) G.coreGuard = Math.max(0, G.coreGuard - dt);
      if (G.redFlash > 0) G.redFlash = Math.max(0, G.redFlash - dt * 1.7);
      if (G.bannerT > 0) G.bannerT -= dt;
      if (G.bossWarnT > 0) G.bossWarnT -= dt;
      if (G.comboT > 0) {
        G.comboT -= dt;
        if (G.comboT <= 0) { G.combo = 0; G.mult = 1; }
      }
      updatePlayer(dt);
      updateWave(dt);
      updateEnemies(dt);
      updateBolts(dt);
      updateEBullets(dt);
      updateOrbs(dt);
      updateSats(dt);
      updateFX(dt);
      if (!G.empReady) {
        G.emp = Math.min(1, G.emp + dt / empCharge());
        if (G.emp >= 1) { G.empReady = true; SND.empReady(); }
      }
      if (G.pickQueue > 0 && !G.pick) openPick();
      syncHud();
      lastTransient = G.t;
    }

    /* ---------- 그리기 ---------- */
    var hudScrim = null;
    function rr(x, y, w, h, r) {
      r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    var bgCache = null;
    function bakeBG() {
      var c = document.createElement('canvas');
      c.width = VW; c.height = VH;
      var g2 = c.getContext('2d');
      var g = g2.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#050a18');
      g.addColorStop(0.5, '#070d20');
      g.addColorStop(1, '#03060f');
      g2.fillStyle = g;
      g2.fillRect(0, 0, VW, VH);

      var r1 = g2.createRadialGradient(CX, CY, 16, CX, CY, 440);
      r1.addColorStop(0, 'rgba(62,231,255,.13)');
      r1.addColorStop(0.42, 'rgba(70,80,220,.06)');
      r1.addColorStop(1, 'rgba(0,0,0,0)');
      g2.fillStyle = r1;
      g2.fillRect(0, 0, VW, VH);

      var r2 = g2.createRadialGradient(CX + 150, 170, 10, CX + 150, 170, 300);
      r2.addColorStop(0, 'rgba(255,86,209,.08)');
      r2.addColorStop(1, 'rgba(0,0,0,0)');
      g2.fillStyle = r2;
      g2.fillRect(0, 0, VW, VH);
      bgCache = c;
    }

    function drawBG(t) {
      if (!bgCache) bakeBG();
      ctx.drawImage(bgCache, 0, 0);

      // 별 (궤도 회전 패럴랙스)
      var i, s, a, x, y, al;
      ctx.fillStyle = 'rgba(170,215,255,1)';
      for (i = 0; i < STARS.length; i++) {
        s = STARS[i];
        a = s.a + t * (0.012 + s.z * 0.05);
        x = CX + Math.cos(a) * s.r;
        y = CY + Math.sin(a) * s.r * 0.98;
        if (x < -4 || x > VW + 4 || y < -4 || y > VH + 4) continue;
        al = (0.16 + s.z * 0.55) * (0.7 + 0.3 * Math.sin(t * 1.7 + s.tw));
        ctx.globalAlpha = al > 1 ? 1 : al;
        ctx.fillRect(x, y, s.s, s.s);
      }
      ctx.globalAlpha = 1;

      // 극좌표 그리드
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(t * 0.02);
      ctx.strokeStyle = 'rgba(80,150,220,.055)';
      ctx.lineWidth = 1;
      for (var gr = 1; gr <= 3; gr++) {
        ctx.beginPath();
        ctx.arc(0, 0, 90 * gr + 30, 0, TAU);
        ctx.stroke();
      }
      for (var sp = 0; sp < 12; sp++) {
        var sa = sp / 12 * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(sa) * 60, Math.sin(sa) * 60);
        ctx.lineTo(Math.cos(sa) * 420, Math.sin(sa) * 420);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawOrbit(t) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(CX, CY, ORBIT_R, 0, TAU);
      ctx.strokeStyle = 'rgba(62,231,255,.16)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 9]);
      ctx.lineDashOffset = -t * 26;
      ctx.stroke();
      ctx.setLineDash([]);

      // 궤도 마커
      for (var i = 0; i < 24; i++) {
        var a = i / 24 * TAU + t * 0.05;
        var len = i % 6 === 0 ? 7 : 3;
        ctx.beginPath();
        ctx.moveTo(CX + Math.cos(a) * (ORBIT_R - 5), CY + Math.sin(a) * (ORBIT_R - 5));
        ctx.lineTo(CX + Math.cos(a) * (ORBIT_R - 5 - len), CY + Math.sin(a) * (ORBIT_R - 5 - len));
        ctx.strokeStyle = i % 6 === 0 ? 'rgba(90,255,200,.45)' : 'rgba(62,231,255,.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawCore(t) {
      var pulse = 1 + Math.sin(t * 2.4) * 0.05;
      glowAt(CX, CY, 150, C.cyan, 0.55);
      glowAt(CX, CY, 76, C.mint, 0.3);

      // 회전 아크
      for (var i = 0; i < 3; i++) {
        var a0 = t * (0.7 + i * 0.35) + i * 2.1;
        ctx.beginPath();
        ctx.arc(CX, CY, 46 + i * 8, a0, a0 + 1.15);
        ctx.strokeStyle = i === 1 ? 'rgba(90,255,200,.55)' : 'rgba(62,231,255,.5)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // 실드 헥사곤
      var hr = CORE_R + 9;
      ctx.beginPath();
      for (var k = 0; k < 6; k++) {
        var ka = k / 6 * TAU + t * 0.3;
        var kx = CX + Math.cos(ka) * hr, ky = CY + Math.sin(ka) * hr;
        if (k === 0) ctx.moveTo(kx, ky); else ctx.lineTo(kx, ky);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(140,250,255,.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // 코어 본체
      var cg = ctx.createRadialGradient(CX - 6, CY - 8, 2, CX, CY, CORE_R * pulse);
      cg.addColorStop(0, '#ffffff');
      cg.addColorStop(0.28, '#bdf7ff');
      cg.addColorStop(0.62, '#3ee7ff');
      cg.addColorStop(1, 'rgba(30,120,190,.9)');
      ctx.beginPath();
      ctx.arc(CX, CY, CORE_R * pulse, 0, TAU);
      ctx.fillStyle = cg;
      ctx.fill();

      // 에너지 균열
      ctx.save();
      ctx.beginPath();
      ctx.arc(CX, CY, CORE_R * 0.82, 0, TAU);
      ctx.clip();
      ctx.strokeStyle = 'rgba(4,20,40,.5)';
      ctx.lineWidth = 2;
      for (var j = 0; j < 4; j++) {
        var ja = t * 0.9 + j * 1.7;
        ctx.beginPath();
        ctx.moveTo(CX + Math.cos(ja) * 6, CY + Math.sin(ja) * 6);
        ctx.lineTo(CX + Math.cos(ja) * 34, CY + Math.sin(ja) * 34);
        ctx.stroke();
      }
      ctx.restore();

      // 코어 HP 링
      var hpRatio = clamp(G.coreHp / G.coreMax, 0, 1);
      var start = -Math.PI / 2;
      ctx.beginPath();
      ctx.arc(CX, CY, CORE_R + 17, start, start + TAU);
      ctx.strokeStyle = 'rgba(120,160,200,.16)';
      ctx.lineWidth = 4;
      ctx.stroke();
      if (hpRatio > 0) {
        ctx.beginPath();
        ctx.arc(CX, CY, CORE_R + 17, start, start + TAU * hpRatio);
        ctx.strokeStyle = hpRatio <= 0.3 ? C.red : (hpRatio <= 0.6 ? C.gold : C.mint);
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }

    function drawOrbs() {
      for (var i = 0; i < orbs.length; i++) {
        var o = orbs[i];
        var col = o.val > 1 ? C.gold : C.cyan;
        glowAt(o.x, o.y, o.r * 4.4, col, 0.8);
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * (0.9 + 0.15 * Math.sin(G.t * 8 + o.t * 4)), 0, TAU);
        ctx.fillStyle = o.val > 1 ? '#fff2c0' : '#dcfeff';
        ctx.fill();
      }
    }

    function drawEnemies(t) {
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        var alpha = e.spawnT > 0 ? clamp(1 - e.spawnT / 0.42, 0.12, 1) : 1;
        ctx.globalAlpha = alpha;
        if (e.flash > 0) {
          glowAt(e.x, e.y, e.r * 3, '#ffffff', 0.9);
        } else {
          glowAt(e.x, e.y, e.r * (e.kind === 'boss' ? 4.6 : 3), e.color, e.kind === 'boss' ? 0.5 : 0.35);
        }

        if (e.kind === 'asteroid') {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(e.spin);
          ctx.beginPath();
          for (var p = 0; p < 7; p++) {
            var pa = p / 7 * TAU;
            var pr = e.r * (0.78 + 0.26 * Math.sin(p * 2.1 + e.seed));
            if (p === 0) ctx.moveTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
            else ctx.lineTo(Math.cos(pa) * pr, Math.sin(pa) * pr);
          }
          ctx.closePath();
          ctx.fillStyle = e.flash > 0 ? 'rgba(230,252,255,.95)' : 'rgba(22,32,56,.95)';
          ctx.fill();
          ctx.strokeStyle = e.color;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-e.r * 0.4, -e.r * 0.2);
          ctx.lineTo(e.r * 0.15, e.r * 0.1);
          ctx.lineTo(e.r * 0.45, -e.r * 0.35);
          ctx.strokeStyle = 'rgba(143,216,255,.4)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        } else if (e.kind === 'cube' || e.kind === 'cubeMini') {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(e.spin);
          var s = e.r;
          ctx.beginPath();
          ctx.rect(-s, -s, s * 2, s * 2);
          ctx.fillStyle = e.flash > 0 ? 'rgba(230,255,250,.95)' : 'rgba(14,44,42,.94)';
          ctx.fill();
          ctx.strokeStyle = e.color;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.rect(-s * 0.44, -s * 0.44, s * 0.88, s * 0.88);
          ctx.strokeStyle = hexA(C.mint, 0.85);
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        } else if (e.kind === 'speeder') {
          ctx.save();
          ctx.translate(e.x, e.y);
          ctx.rotate(Math.atan2(CY - e.y, CX - e.x));
          var ch = e.state === 'charge' ? (0.5 + 0.5 * Math.sin(t * 26)) : 0;
          ctx.beginPath();
          ctx.moveTo(e.r * 1.25, 0);
          ctx.lineTo(-e.r * 0.8, e.r * 0.85);
          ctx.lineTo(-e.r * 0.35, 0);
          ctx.lineTo(-e.r * 0.8, -e.r * 0.85);
          ctx.closePath();
          ctx.fillStyle = e.flash > 0 ? '#fff' : (e.state === 'charge' ? hexA(C.red, 0.35 + ch * 0.5) : hexA(C.orange, 0.85));
          ctx.fill();
          ctx.strokeStyle = e.state === 'charge' ? C.red : C.orange;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        } else if (e.kind === 'sniper') {
          ctx.save();
          ctx.translate(e.x, e.y);
          var aimA = Math.atan2(posOf(P.angle, ORBIT_R).y - e.y, posOf(P.angle, ORBIT_R).x - e.x);
          var charging = e.fireT < 0.55;
          ctx.rotate(aimA);
          ctx.beginPath();
          ctx.rect(e.r * 0.5, -2, e.r * 1.5, 4);
          ctx.fillStyle = charging ? C.red : hexA(C.pink, 0.55);
          ctx.fill();
          ctx.beginPath();
          for (var hh = 0; hh < 6; hh++) {
            var ha = hh / 6 * TAU;
            if (hh === 0) ctx.moveTo(Math.cos(ha) * e.r, Math.sin(ha) * e.r);
            else ctx.lineTo(Math.cos(ha) * e.r, Math.sin(ha) * e.r);
          }
          ctx.closePath();
          ctx.fillStyle = e.flash > 0 ? '#fff' : 'rgba(40,14,40,.94)';
          ctx.fill();
          ctx.strokeStyle = C.pink;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r + 6 + Math.sin(t * 3 + e.seed) * 2, 0, TAU);
          ctx.strokeStyle = charging ? hexA(C.red, 0.8) : hexA(C.pink, 0.35);
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (e.kind === 'boss') {
          ctx.save();
          ctx.translate(e.x, e.y);
          // 외곽 회전 링
          for (var b2 = 0; b2 < 2; b2++) {
            ctx.beginPath();
            var br = e.r + 14 + b2 * 11;
            ctx.arc(0, 0, br, t * (b2 ? -0.9 : 1.2), t * (b2 ? -0.9 : 1.2) + 2.1);
            ctx.strokeStyle = b2 ? 'rgba(255,209,102,.6)' : hexA(C.red, 0.7);
            ctx.lineWidth = 3;
            ctx.stroke();
          }
          ctx.rotate(e.ang + Math.PI / 2);
          ctx.beginPath();
          for (var hx = 0; hx < 6; hx++) {
            var hx2 = hx / 6 * TAU + Math.PI / 6;
            var hxx = Math.cos(hx2) * e.r, hyy = Math.sin(hx2) * e.r;
            if (hx === 0) ctx.moveTo(hxx, hyy); else ctx.lineTo(hxx, hyy);
          }
          ctx.closePath();
          ctx.fillStyle = e.flash > 0 ? 'rgba(240,255,255,.95)' : (e.enrage ? 'rgba(60,10,24,.96)' : 'rgba(34,12,30,.96)');
          ctx.fill();
          ctx.strokeStyle = e.enrage ? C.orange : C.red;
          ctx.lineWidth = 3;
          ctx.stroke();
          // 눈
          var eg = ctx.createRadialGradient(0, 0, 1, 0, 0, e.r * 0.5);
          eg.addColorStop(0, '#fff');
          eg.addColorStop(0.4, e.enrage ? '#ffb36b' : '#ff8fb0');
          eg.addColorStop(1, 'rgba(255,59,92,0)');
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 0.5, 0, TAU);
          ctx.fillStyle = eg;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 0.2 * (0.85 + 0.15 * Math.sin(t * 6)), 0, TAU);
          ctx.fillStyle = '#fff';
          ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;

        // 스피더 돌진 텔레그래프
        if (e.kind === 'speeder' && e.state === 'charge') {
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(CX, CY);
          ctx.strokeStyle = 'rgba(255,59,92,' + (0.18 + 0.3 * Math.abs(Math.sin(t * 18))) + ')';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 6]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    function drawSats() {
      for (var i = 0; i < sats.length; i++) {
        var s = sats[i];
        var p = posOf(s.a, 92);
        glowAt(p.x, p.y, 18, C.mint, 0.7);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(s.a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(5, 5);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fillStyle = '#eafff8';
        ctx.fill();
        ctx.strokeStyle = C.mint;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawBolts() {
      for (var i = 0; i < bolts.length; i++) {
        var b = bolts[i];
        var len = b.kind === 'missile' ? 12 : (b.kind === 'sat' ? 12 : (b.kind === 'laser' ? 26 : 18));
        var nx = b.vx, ny = b.vy;
        var nl = Math.sqrt(nx * nx + ny * ny) || 1;
        nx /= nl; ny /= nl;
        if (b.kind === 'missile') {
          glowAt(b.x, b.y, 15, C.orange, 0.85);
          ctx.beginPath();
          ctx.arc(b.x, b.y, 3.2, 0, TAU);
          ctx.fillStyle = '#ffe6c2';
          ctx.fill();
        } else {
          var w = b.kind === 'laser' ? 3.4 : 2.4;
          ctx.beginPath();
          ctx.moveTo(b.x - nx * len * 1.7, b.y - ny * len * 1.7);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = b.kind === 'sat' ? hexA(C.mint, 0.5) : hexA(C.cyan, 0.5);
          ctx.lineWidth = w * 2.6;
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(b.x - nx * len, b.y - ny * len);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = b.kind === 'sat' ? '#e4fff6' : '#eafeff';
          ctx.lineWidth = w;
          ctx.stroke();
          ctx.lineCap = 'butt';
        }
      }
    }

    function drawPlayer(t) {
      // 잔상
      for (var i = 0; i < P.trail.length; i++) {
        var tr = P.trail[i];
        var k = i / P.trail.length;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, 1.5 + k * 3.4, 0, TAU);
        ctx.fillStyle = 'rgba(62,231,255,' + (k * 0.3) + ')';
        ctx.fill();
      }
      var pc = posOf(P.angle, ORBIT_R);
      if (P.invuln > 0) glowAt(pc.x, pc.y, 30, C.pink, 0.5);
      glowAt(pc.x, pc.y, 26, C.cyan, 0.75);

      ctx.save();
      ctx.translate(pc.x, pc.y);
      ctx.rotate(P.angle + Math.PI / 2);
      // 엔진 불꽃
      var fl = 5 + Math.random() * 5;
      ctx.beginPath();
      ctx.moveTo(-3.2, 7);
      ctx.lineTo(0, 7 + fl);
      ctx.lineTo(3.2, 7);
      ctx.closePath();
      ctx.fillStyle = hexA(C.cyan, 0.75);
      ctx.fill();
      // 기체
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(7.4, 6.5);
      ctx.lineTo(3.2, 3.4);
      ctx.lineTo(-3.2, 3.4);
      ctx.lineTo(-7.4, 6.5);
      ctx.closePath();
      ctx.fillStyle = '#f2feff';
      ctx.shadowColor = C.cyan;
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // 조종석
      ctx.beginPath();
      ctx.arc(0, -3.6, 2.4, 0, TAU);
      ctx.fillStyle = C.mint;
      ctx.fill();
      ctx.restore();

      // 조준 보조선
      if (P.aim !== null) {
        ctx.beginPath();
        ctx.moveTo(pc.x, pc.y);
        ctx.lineTo(CX + Math.cos(P.aim) * 260, CY + Math.sin(P.aim) * 260);
        ctx.strokeStyle = 'rgba(62,231,255,.16)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    function drawEBullets() {
      for (var i = 0; i < ebullets.length; i++) {
        var b = ebullets[i];
        glowAt(b.x, b.y, b.r * 4.6, C.red, 0.8);
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.fillStyle = '#ffd0da';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.5, 0, TAU);
        ctx.fillStyle = '#fff';
        ctx.fill();
      }
    }

    function drawFX() {
      // 파티클
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var k = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        if (p.rot) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.4, p.size * k), 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      // 링
      for (var j = 0; j < rings.length; j++) {
        var r = rings[j];
        var kk = clamp(r.t / r.dur, 0, 1);
        var rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - kk, 2));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, TAU);
        ctx.strokeStyle = hexA(r.color, (1 - kk) * 0.9);
        ctx.lineWidth = Math.max(0.5, r.w * (1 - kk));
        ctx.stroke();
      }
      // 텍스트
      for (var m = 0; m < texts.length; m++) {
        var tx = texts[m];
        var a = clamp(tx.life / tx.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.fillStyle = tx.color;
        ctx.shadowColor = hexA(tx.color, 0.8);
        ctx.shadowBlur = 12;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      ctx.textBaseline = 'alphabetic';
    }

    function drawHUD(t) {
      if (!hudScrim) {
        hudScrim = ctx.createLinearGradient(0, 0, 0, 94);
        hudScrim.addColorStop(0, 'rgba(3,6,15,.92)');
        hudScrim.addColorStop(1, 'rgba(3,6,15,0)');
      }
      ctx.fillStyle = hudScrim;
      ctx.fillRect(0, 0, VW, 94);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillStyle = 'rgba(143,166,200,.85)';
      ctx.fillText('SCORE', 16, 21);
      ctx.font = '900 25px ' + FONT;
      ctx.fillStyle = C.ink;
      ctx.fillText(U.num(G.score), 16, 45);

      // 웨이브 pill
      var wtxt = 'WAVE ' + Math.max(1, G.wave);
      ctx.font = '900 12px ' + FONT;
      var ww = ctx.measureText(wtxt).width;
      rr(CX - ww / 2 - 12, 11, ww + 24, 22, 11);
      ctx.fillStyle = 'rgba(62,231,255,.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(62,231,255,.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#bdf4ff';
      ctx.fillText(wtxt, CX, 27);

      // 코어 게이지 (우상단은 일시정지 버튼 자리라 VW-64에서 끊습니다)
      var cells = 10, cw = 7, gap = 2.4;
      var totalW = cells * cw + (cells - 1) * gap;
      var edge = VW - 64;
      var bx = edge - totalW;
      ctx.textAlign = 'right';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillStyle = 'rgba(143,166,200,.85)';
      ctx.fillText('CORE ' + G.coreHp + '/' + G.coreMax, edge, 19);
      for (var i = 0; i < cells; i++) {
        var on = i < G.coreHp;
        rr(bx + i * (cw + gap), 24, cw, 10, 2.6);
        ctx.fillStyle = on ? (G.coreHp <= 3 ? C.red : (G.coreHp <= 6 ? C.gold : C.mint)) : 'rgba(120,150,190,.18)';
        ctx.fill();
      }

      // XP
      var xw = VW - 32;
      rr(16, 60, xw, 6, 3);
      ctx.fillStyle = 'rgba(120,150,190,.16)';
      ctx.fill();
      var xpP = clamp(G.xp / G.xpNeed, 0, 1);
      if (xpP > 0) {
        rr(16, 60, Math.max(3, xw * xpP), 6, 3);
        ctx.fillStyle = C.cyan;
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.font = '900 9px ' + FONT;
      ctx.fillStyle = '#9df0ff';
      ctx.fillText('LV ' + G.level, 16, 56);
      ctx.textAlign = 'right';
      ctx.font = '800 9px ' + FONT;
      ctx.fillStyle = 'rgba(143,166,200,.75)';
      ctx.fillText(Math.floor(G.xp) + ' / ' + G.xpNeed, VW - 16, 56);

      // 보스 바
      if (G.boss) {
        var bw2 = VW - 48;
        ctx.textAlign = 'left';
        ctx.font = '800 9px ' + FONT;
        ctx.fillStyle = G.boss.enrage ? C.orange : '#ffb3c6';
        ctx.fillText(G.boss.enrage ? 'ORBITAL BOSS · OVERDRIVE' : 'ORBITAL BOSS', 24, 80);
        rr(24, 84, bw2, 7, 3.5);
        ctx.fillStyle = 'rgba(120,40,60,.55)';
        ctx.fill();
        var pr = clamp(G.boss.hp / G.boss.maxHp, 0, 1);
        rr(24, 84, Math.max(4, bw2 * pr), 7, 3.5);
        ctx.fillStyle = pr < 0.35 ? C.red : (G.boss.enrage ? C.orange : C.pink);
        ctx.fill();
      }

      // 콤보
      if (G.combo >= 2) {
        ctx.textAlign = 'left';
        ctx.font = '900 15px ' + FONT;
        ctx.fillStyle = G.mult >= 2.4 ? C.gold : C.cyan;
        ctx.shadowColor = hexA(ctx.fillStyle === C.gold ? C.gold : C.cyan, 0.8);
        ctx.shadowBlur = 12;
        ctx.fillText('COMBO ' + G.combo + '  ×' + G.mult.toFixed(2), 16, 742);
        ctx.shadowBlur = 0;
      }
      // EMP 준비 표시
      if (G.empReady) {
        ctx.textAlign = 'right';
        ctx.font = '900 10px ' + FONT;
        ctx.fillStyle = C.gold;
        ctx.fillText('⚡ EMP READY', VW - 16, 742);
      }
      ctx.textBaseline = 'alphabetic';
    }

    function drawBanner(t) {
      if (G.bannerT > 0) {
        var a = clamp(G.bannerT * 1.8, 0, 1);
        var boss = G.wave % 3 === 0;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 34px ' + FONT;
        ctx.fillStyle = boss ? C.red : C.ink;
        ctx.shadowColor = boss ? 'rgba(255,59,92,.9)' : 'rgba(62,231,255,.85)';
        ctx.shadowBlur = 26;
        ctx.fillText(G.bannerText, CX, 300);
        ctx.shadowBlur = 0;
        ctx.font = '800 12px ' + FONT;
        ctx.fillStyle = boss ? '#ffb3c6' : C.dim;
        ctx.fillText(G.bannerSub, CX, 332);
        ctx.restore();
      }
      if (G.bossWarnT > 0) {
        var k = 0.5 + 0.5 * Math.sin(t * 16);
        ctx.fillStyle = 'rgba(255,59,92,' + (0.06 + 0.08 * k) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (G.paused) {
        ctx.fillStyle = 'rgba(3,6,15,.62)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 26px ' + FONT;
        ctx.fillStyle = C.ink;
        ctx.fillText('⏸ 일시정지', CX, CY - 20);
        ctx.font = '700 11px ' + FONT;
        ctx.fillStyle = C.dim;
        ctx.fillText('오른쪽 위 버튼 또는 P 로 계속', CX, CY + 14);
        ctx.textBaseline = 'alphabetic';
      }
    }

    function draw() {
      ctx.setTransform(dprNow, 0, 0, dprNow, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = '#03060f';
      ctx.fillRect(0, 0, cssW, cssH);

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      ctx.beginPath();
      ctx.rect(0, 0, VW, VH);
      ctx.clip();

      var t = G.t;
      ctx.save();
      ctx.translate(SHAKE.x, SHAKE.y);
      drawBG(t);
      drawOrbit(t);
      drawCore(t);
      drawOrbs();
      drawEnemies(t);
      drawSats();
      drawBolts();
      drawPlayer(t);
      drawEBullets();
      drawFX();
      ctx.restore();

      drawHUD(t);
      drawBanner(t);

      if (G.redFlash > 0) {
        ctx.fillStyle = 'rgba(255,59,92,' + (0.26 * G.redFlash) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (G.flash > 0) {
        ctx.fillStyle = 'rgba(205,250,255,' + (0.3 * G.flash) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      ctx.restore();
    }

    /* ---------- 루프 ---------- */
    var raf = 0, lastT = 0, destroyed = false;
    function loop(ts) {
      if (destroyed) return;
      raf = requestAnimationFrame(loop);
      var nowTs = typeof ts === 'number' ? ts : (performance.now ? performance.now() : Date.now());
      var dt = lastT ? (nowTs - lastT) / 1000 : 0.016;
      lastT = nowTs;
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > 0.06) dt = 0.06;

      if (G.phase === 'run' && !G.paused && !G.pick) {
        step(dt * (G.fast ? 2.4 : 1));
      } else {
        G.t += dt * 0.55;
        if (G.phase === 'idle') P.angle += dt * 0.32;
        updateShake(dt);
      }
      draw();
    }
    raf = requestAnimationFrame(loop);

    syncHud();

    /* ---------- 정리 ---------- */
    return {
      destroy: function () {
        destroyed = true;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        if (ro) { try { ro.disconnect(); } catch (e) { } }
        window.removeEventListener('resize', layout);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        canvas.removeEventListener('pointerdown', onCanvasDown);
        canvas.removeEventListener('pointermove', onCanvasMove);
        canvas.removeEventListener('pointerup', onCanvasUp);
        canvas.removeEventListener('pointercancel', onCanvasUp);
        enemies.length = 0; bolts.length = 0; ebullets.length = 0; orbs.length = 0;
        parts.length = 0; rings.length = 0; texts.length = 0; sats.length = 0;
        GLOW = {};
        bgCache = null;
        hudScrim = null;
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function (on) {
        if (on && G.phase === 'run') { G.paused = true; pauseBtn.classList.add('is-on'); pauseBtn.textContent = '▶'; }
        else if (!on && G.phase === 'run') { G.paused = false; pauseBtn.classList.remove('is-on'); pauseBtn.textContent = '⏸'; }
        lastT = 0;
      },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, fast: G.fast,
            wave: G.wave, waveState: G.waveState,
            score: G.score, kills: G.kills,
            level: G.level, xp: Math.round(G.xp), xpNeed: G.xpNeed,
            coreHp: G.coreHp, coreMax: G.coreMax,
            combo: G.combo, mult: r2(G.mult),
            emp: r3(G.emp), empReady: G.empReady,
            over: G.over, coins: G.coins, newBest: G.newBest, best: G.bestScore,
            angle: r3(P.angle), dir: P.dir, orbitR: ORBIT_R, aim: P.aim === null ? null : r3(P.aim), holdDir: P.holdDir, keys: { l: keys.left, r: keys.right }, dashT: r3(P.dashT),
            cards: { twin: W.twin, homing: W.homing, sentry: W.sentry, pierce: W.pierce, rapid: W.rapid, empc: W.empc, thruster: W.thruster },
            counts: { enemies: enemies.length, bolts: bolts.length, ebullets: ebullets.length, orbs: orbs.length, parts: parts.length },
            boss: G.boss ? { hp: Math.round(G.boss.hp), maxHp: G.boss.maxHp, rad: Math.round(G.boss.rad), ang: r3(G.boss.ang), enrage: !!G.boss.enrage } : null,
            pick: G.pick ? G.pick.cards.map(function (c) { return { key: c.key, lv: c.lv, isNew: !!c.isNew, title: c.title }; }) : null,
            pickVisible: !pickEl.hidden,
            overVisible: !overEl.hidden,
            startOpen: !startEl.hidden,
            banner: G.bannerT > 0 ? G.bannerText : '',
            overlay: !!stage.querySelector('.gm-overlay:not([hidden])'),
            geom: { w: Math.round(cssW), h: Math.round(cssH), scale: r3(scale), ox: Math.round(ox), oy: Math.round(oy) },
            padH: Math.round(pad.getBoundingClientRect().height),
            stageH: Math.round(stage.getBoundingClientRect().height)
          };
        },
        start: function () { startRun(); },
        setAngle: function (a) { P.angle = a; },
        player: function () { var p = posOf(P.angle, ORBIT_R); return { x: p.x, y: p.y, angle: P.angle }; },
        v2c: v2c,
        canvasBox: function () { var r = canvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; },
        nearest: function () {
          var p = posOf(P.angle, ORBIT_R);
          var e = nearestEnemy(p.x, p.y, 4000);
          if (!e) return null;
          return { id: e.id, kind: e.kind, x: Math.round(e.x), y: Math.round(e.y), rad: Math.round(e.rad), ang: r3(e.ang), hp: e.hp };
        },
        angleTo: function (x, y) { return Math.atan2(y - CY, x - CX); },
        fire: function () { fireBolts(); },
        emp: function () { useEmp(); },
        setEmp: function (v) { G.emp = clamp(v, 0, 1); G.empReady = G.emp >= 1; syncHud(); },
        flip: function () { doFlip(); },
        spawn: function (kind, ang, rad) {
          var e = spawnEnemy(kind, ang);
          if (e && typeof rad === 'number') { e.rad = rad; e.x = px(e.ang, rad); e.y = py(e.ang, rad); }
          return e ? e.id : null;
        },
        bossNow: function () { var e = spawnEnemy('boss', P.angle + Math.PI); return e ? e.id : null; },
        hurtCore: function (n) { G.coreGuard = 0; damageCore(n || 1); },
        addXp: function (n) { addXp(n || 1); },
        levelUpNow: function () {
          G.level += 1;
          G.xpNeed = Math.round(10 + G.level * 7);
          G.pickQueue += 1;
          if (!G.pick && G.phase === 'run') openPick();
        },
        pick: function (i) { chooseCard(i); },
        setSpeed: function (v) { G.fast = !!v; },
        setWave: function (n) { startWave(n); },
        clearEnemies: function () { enemies.length = 0; G.boss = null; },
        killAll: function () {
          var list = enemies.slice();
          for (var i = 0; i < list.length; i++) { if (list[i].hp > 0) killEnemy(list[i], true); }
        },
        forceOver: function () { if (G.phase !== 'run') startRun(); G.coreHp = 1; G.coreGuard = 0; damageCore(1); },
        tick: function (sec) {
          var n = Math.max(1, Math.round((sec || 1) * 60));
          for (var i = 0; i < n; i++) {
            if (G.phase === 'run' && !G.paused && !G.pick) step(1 / 60);
          }
        },
        padButtons: function () {
          return Array.prototype.map.call(pad.querySelectorAll('.os-btn'), function (b) {
            var r = b.getBoundingClientRect();
            return { act: b.dataset.act, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
          });
        }
      }
    };
  }

  GL.register({
    id: 'orbital-shooter',
    title: '네온 궤도 슈터: 360° 코어 디펜스',
    icon: '🚀',
    genre: 'action',
    badge: '액션·슈팅',
    accent: '#5affc8',
    desc: '코어를 지키며 360° 궤도를 도는 슈팅 디펜스. 자동 연사로 소행성·분열 큐브·돌진 스피더·저격 드론을 막고 3웨이브마다 궤도 보스를 격파하세요.',
    keywords: '슈팅 슈터 사격 궤도 orbital 360 코어 디펜스 디펜스 타워디펜스 우주 shooter auto 연사 emp 레벨업 보스 네온 미니게임',
    isNew: false,
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
