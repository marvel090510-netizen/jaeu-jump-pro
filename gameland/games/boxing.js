/* ============================================================
   🥊 네온 카운터 복싱: 펀치 & 위빙 — GameLand 모듈 (v2.5)
   • 1인칭 네온 링 아레나 — 상대 네온 복서와 라운드제 카운터 파이팅
   • 상대 공격 4종(왼손 잽 · 오른손 훅 · 어퍼컷 · 가드 브레이크)의
     붉은/노란 텔레그래프 실루엣 + 예고음을 보고 회피·가드로 받아친다
   • JUST 회피/가드 → 슬로우 모션 + 황금 카운터 링 → 반격 2.5배 크리티컬
   • 스턴 게이지 full → ⚡ RUSH 피니시 연타 타임, 3라운드마다 챔피언 보스
   • 60fps 캔버스: 링 원근 그리드 · 스포트라이트 · 글러브 잔상 · 히트스톱
     · 화면 흔들림 · 스파크 파티클 · KO 슬로우 연출
   • WebAudio 합성음(타격 · 훅 바람 · 저스트 타임워프 · 링 벨 · KO 팡파르)
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var TAU = Math.PI * 2;
  var STORE_KEY = 'jaeu.gameland.boxing.v1';
  var FONT = 'Pretendard,system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif';

  var C = {
    cyan: '#3ee7ff', mint: '#5affc8', pink: '#ff56d1', violet: '#9b6bff',
    gold: '#ffd166', red: '#ff3b5c', orange: '#ff9d5c', ink: '#eaf9ff',
    dim: '#8fa6c8', mute: '#6d7f9c'
  };

  /* ---------------- 튜닝 ---------------- */
  var JUST_WIN = 0.26;        // 임팩트 직전 JUST 판정 창(초)
  var COUNTER_WIN = 0.95;     // 카운터 찬스 지속(실시간 초)
  var DODGE_T = 0.34;         // 회피 모션
  var PUNCH_CD = 0.19, UPPER_CD = 0.62;
  var STA_MAX = 100, STA_PUNCH = 13, STA_UPPER = 25, STA_REGEN = 32;
  var P_HP_MAX = 100;

  var ATK = {
    jab: { id: 'jab', label: '왼손 잽', en: 'JAB', tel: 0.52, dmg: 6, need: 'any', warn: '#ffd166', heavy: false },
    hook: { id: 'hook', label: '오른손 훅', en: 'HOOK', tel: 0.72, dmg: 13, need: 'dir', warn: '#ffc23d', heavy: true },
    upper: { id: 'upper', label: '어퍼컷', en: 'UPPER', tel: 0.84, dmg: 15, need: 'guard', warn: '#ff6b8a', heavy: true },
    gbreak: { id: 'gbreak', label: '가드 브레이크', en: 'BREAK', tel: 0.98, dmg: 20, need: 'dir', warn: '#ff3b5c', heavy: true }
  };

  var FOES = [
    { name: '시안 스파크', tag: '라이트급', neon: '#3ee7ff', glove: '#9df0ff', body: '#0d2b3f' },
    { name: '핑크 미라지', tag: '미들급', neon: '#ff56d1', glove: '#ffb0ec', body: '#3a1030' },
    { name: '민트 바이퍼', tag: '웰터급', neon: '#5affc8', glove: '#c6ffe8', body: '#0d3326' },
    { name: '오렌지 볼트', tag: '라이트헤비', neon: '#ff9d5c', glove: '#ffd2a8', body: '#3a1d08' },
    { name: '바이올렛 제로', tag: '헤비급', neon: '#9b6bff', glove: '#d5c2ff', body: '#221040' },
    { name: '레드 팬텀', tag: '슈퍼미들', neon: '#ff5c78', glove: '#ffc0cb', body: '#3d0d18' }
  ];
  var CHAMPS = [
    { name: '골드 챔피언', tag: '챔피언 벨트', neon: '#ffd166', glove: '#fff1c2', body: '#3b2a06' },
    { name: '크림슨 타이탄', tag: '챔피언 벨트', neon: '#ff3b5c', glove: '#ffb3c0', body: '#3d0a12' },
    { name: '바이올렛 오버로드', tag: '챔피언 벨트', neon: '#9b6bff', glove: '#d9c8ff', body: '#1f0c40' }
  ];

  /* ---------------- 유틸 ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIn(t) { return t * t * t; }
  function mix(a, b, t) {
    function pc(h) {
      var v = String(h);
      if (v.charAt(0) !== '#' || v.length < 7) return null;
      var r = parseInt(v.substr(1, 2), 16), g = parseInt(v.substr(3, 2), 16), bl = parseInt(v.substr(5, 2), 16);
      return [r, g, bl].every(function (n) { return !isNaN(n); }) ? [r, g, bl] : null;
    }
    var A = pc(a), B = pc(b);
    if (!A) A = pc('#3ee7ff');
    if (!B) B = pc('#04070d');
    return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) + ',' + Math.round(lerp(A[2], B[2], t)) + ')';
  }
  function hexA(hex, a) {
    if (!hex || hex.charAt(0) !== '#') return hex;
    var r = parseInt(hex.substr(1, 2), 16), g = parseInt(hex.substr(3, 2), 16), b = parseInt(hex.substr(5, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  /* ---------------- 합성음 (포털 🔇 연동) ---------------- */
  function createSynth() {
    var actx = null, master = null, lastHit = 0, closed = false;
    function muted() {
      try { if (window.GameLand && GameLand.state && GameLand.state.sound === false) return true; } catch (e) { }
      return false;
    }
    function ac() {
      if (closed || muted()) return null;
      try {
        if (!actx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          actx = new AC();
          master = actx.createGain();
          master.gain.value = 0.36;
          master.connect(actx.destination);
        }
        if (actx.state === 'suspended') { var p = actx.resume(); if (p && p.catch) p.catch(function () { }); }
        return actx;
      } catch (e) { actx = null; return null; }
    }
    function tone(o) {
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var dur = o.dur || 0.12;
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, o.freq || 440), t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      var peak = (o.gain == null ? 0.15 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.04);
    }
    function noise(o) {
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var dur = o.dur || 0.2;
      var len = Math.floor(c.sampleRate * (dur + 0.05));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1200, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t0 + dur);
      f.Q.value = o.q == null ? 1 : o.q;
      var g = c.createGain();
      var peak = (o.gain == null ? 0.16 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.04);
    }
    return {
      unlock: function () { ac(); },
      close: function () {
        closed = true;
        try { if (actx && actx.close) actx.close(); } catch (e) { }
        actx = null; master = null;
      },
      tap: function () { tone({ freq: 760, to: 980, dur: 0.05, type: 'triangle', gain: 0.05 }); },
      bell: function () {
        [0, 0.5].forEach(function (d) {
          tone({ freq: 1046, dur: 1.1, type: 'sine', gain: 0.12, delay: d });
          tone({ freq: 1568, dur: 0.9, type: 'triangle', gain: 0.05, delay: d });
          tone({ freq: 2612, dur: 0.55, type: 'sine', gain: 0.035, delay: d });
          noise({ freq: 3200, to: 900, dur: 0.14, gain: 0.05, q: 2.2, delay: d });
        });
      },
      warn: function (heavy) {
        tone({ freq: heavy ? 520 : 720, to: heavy ? 380 : 620, dur: 0.1, type: 'square', gain: 0.045 });
        tone({ freq: heavy ? 260 : 360, dur: 0.16, type: 'sine', gain: 0.045, delay: 0.02 });
      },
      whoosh: function (heavy) {
        noise({ freq: heavy ? 420 : 900, to: heavy ? 2400 : 3200, dur: heavy ? 0.26 : 0.14, gain: heavy ? 0.16 : 0.09, q: 1.8 });
        if (heavy) tone({ freq: 180, to: 90, dur: 0.2, type: 'sawtooth', gain: 0.035 });
      },
      thud: function (power) {
        var c = ac(); if (!c) return;
        var n = c.currentTime;
        if (n - lastHit < 0.035) return;
        lastHit = n;
        noise({ freq: 520, to: 90, dur: 0.13, gain: 0.2 * (power || 1), filter: 'lowpass', q: 1.2 });
        tone({ freq: 150, to: 52, dur: 0.13, type: 'sine', gain: 0.2 * (power || 1) });
        tone({ freq: 320, to: 140, dur: 0.07, type: 'square', gain: 0.05 * (power || 1) });
      },
      hurt: function () {
        noise({ freq: 780, to: 120, dur: 0.28, gain: 0.2, filter: 'lowpass', q: 1.1 });
        tone({ freq: 210, to: 68, dur: 0.3, type: 'sawtooth', gain: 0.11 });
        tone({ freq: 96, dur: 0.4, type: 'sine', gain: 0.14, delay: 0.02 });
      },
      clank: function () {
        tone({ freq: 1480, to: 1120, dur: 0.1, type: 'triangle', gain: 0.07 });
        noise({ freq: 2600, to: 1400, dur: 0.1, gain: 0.08, q: 3 });
        tone({ freq: 320, dur: 0.1, type: 'sine', gain: 0.07, delay: 0.01 });
      },
      guardBreak: function () {
        noise({ freq: 1600, to: 140, dur: 0.42, gain: 0.2, filter: 'lowpass', q: 1.2 });
        tone({ freq: 300, to: 70, dur: 0.34, type: 'square', gain: 0.1 });
        tone({ freq: 190, to: 60, dur: 0.4, type: 'sawtooth', gain: 0.08, delay: 0.03 });
      },
      just: function () {
        noise({ freq: 300, to: 3200, dur: 0.18, gain: 0.09, q: 2.4 });
        tone({ freq: 1320, to: 1760, dur: 0.3, type: 'sine', gain: 0.08 });
        tone({ freq: 660, to: 220, dur: 0.42, type: 'triangle', gain: 0.09 });
        tone({ freq: 2640, dur: 0.24, type: 'sine', gain: 0.035, delay: 0.06 });
      },
      counter: function () {
        noise({ freq: 2400, to: 420, dur: 0.22, gain: 0.16, q: 1.6 });
        tone({ freq: 1180, to: 620, dur: 0.3, type: 'square', gain: 0.07 });
        tone({ freq: 210, to: 60, dur: 0.26, type: 'sine', gain: 0.2 });
        [1318, 1760, 2093].forEach(function (f, i) { tone({ freq: f, dur: 0.26, type: 'triangle', gain: 0.06, delay: i * 0.05 }); });
      },
      stunFull: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.22, type: 'square', gain: 0.055, delay: i * 0.045 });
        });
      },
      rush: function () {
        noise({ freq: 600, to: 4200, dur: 0.4, gain: 0.14, q: 1.4 });
        [784, 1046, 1318, 1568, 2093].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'triangle', gain: 0.08, delay: 0.05 + i * 0.055 });
        });
        tone({ freq: 130, dur: 0.5, type: 'sawtooth', gain: 0.06 });
      },
      ko: function () {
        noise({ freq: 1400, to: 70, dur: 0.9, gain: 0.24, filter: 'lowpass', q: 1 });
        tone({ freq: 98, to: 42, dur: 0.9, type: 'sine', gain: 0.22 });
        [392, 523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.5, type: 'triangle', gain: 0.075, delay: 0.2 + i * 0.09 });
        });
      },
      clear: function () {
        [659, 784, 1046].forEach(function (f, i) { tone({ freq: f, dur: 0.24, type: 'triangle', gain: 0.07, delay: i * 0.08 }); });
      },
      lose: function () {
        [392, 330, 262, 196, 147].forEach(function (f, i) { tone({ freq: f, dur: 0.38, type: 'sine', gain: 0.13, delay: i * 0.14 }); });
      }
    };
  }

  /* ---------------- 허브 카드 실시간 프리뷰 ---------------- */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0716');
    g.addColorStop(0.52, '#07060f');
    g.addColorStop(1, '#03040a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var cx = w / 2, gy = h * 0.72;
    var unit = Math.min(w, h * 1.6);
    var pulse = 0.5 + 0.5 * Math.sin(t * 0.004);
    var punch = Math.max(0, Math.sin(t * 0.0035));
    var blow = Math.pow(punch, 6);

    // 스포트라이트
    var sg = ctx.createRadialGradient(cx, -h * 0.15, 2, cx, gy, h * 1.1);
    sg.addColorStop(0, 'rgba(255,180,120,.16)');
    sg.addColorStop(0.5, 'rgba(90,160,255,.05)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);

    // 바닥
    ctx.fillStyle = 'rgba(20,30,60,.5)';
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(62,231,255,.16)';
    ctx.lineWidth = 1;
    for (var i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * w * 0.03, gy);
      ctx.lineTo(cx + i * w * 0.28, h);
      ctx.stroke();
    }
    for (var j = 1; j <= 4; j++) {
      var yy = gy + (h - gy) * Math.pow(j / 4, 1.8);
      ctx.beginPath();
      ctx.moveTo(0, yy); ctx.lineTo(w, yy);
      ctx.strokeStyle = 'rgba(62,231,255,' + (0.16 - j * 0.026) + ')';
      ctx.stroke();
    }

    // 로프
    for (var r = 0; r < 3; r++) {
      var ry = gy * 0.34 + r * gy * 0.2;
      ctx.strokeStyle = r === 1 ? 'rgba(255,86,209,.4)' : 'rgba(62,231,255,.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.04, ry);
      ctx.quadraticCurveTo(cx, ry + 4, w * 0.96, ry);
      ctx.stroke();
    }

    // 상대 실루엣
    var sh = h * 0.42;
    var fx = cx + Math.sin(t * 0.0016) * w * 0.02;
    var fy = gy;
    ctx.save();
    ctx.translate(fx, fy);
    var body = h * 0.3;
    ctx.strokeStyle = 'rgba(255,86,209,' + (0.5 + 0.25 * pulse) + ')';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(255,86,209,.8)';
    ctx.shadowBlur = 10;
    // 다리
    ctx.beginPath();
    ctx.moveTo(-h * 0.05, -body * 0.44); ctx.lineTo(-h * 0.065, 0);
    ctx.moveTo(h * 0.05, -body * 0.44); ctx.lineTo(h * 0.065, 0);
    ctx.stroke();
    // 몸통
    ctx.beginPath();
    ctx.moveTo(-h * 0.075, -body * 0.44);
    ctx.lineTo(-h * 0.1, -body * 0.95);
    ctx.lineTo(h * 0.1, -body * 0.95);
    ctx.lineTo(h * 0.075, -body * 0.44);
    ctx.closePath();
    ctx.fillStyle = 'rgba(40,10,40,.85)';
    ctx.fill();
    ctx.stroke();
    // 머리
    ctx.beginPath();
    ctx.arc(0, -body * 1.1, h * 0.055, 0, TAU);
    ctx.fillStyle = 'rgba(40,10,40,.9)';
    ctx.fill();
    ctx.stroke();
    // 글러브 (펀치 사이클)
    [-1, 1].forEach(function (sd) {
      var gxp = sd * (w * 0.085) - sd * blow * w * 0.02;
      var gyp = -body * 0.88;
      var gr = h * 0.05 * (1 + blow * 0.45);
      ctx.strokeStyle = 'rgba(255,86,209,.55)';
      ctx.lineWidth = h * 0.02;
      ctx.beginPath();
      ctx.moveTo(sd * w * 0.075, -body * 0.94);
      ctx.lineTo(gxp, gyp);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gxp, gyp, gr, 0, TAU);
      ctx.fillStyle = sd > 0 ? 'rgba(255,120,210,.95)' : 'rgba(140,220,255,.95)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.6)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
    ctx.restore();
    void sh;

    // 임팩트 스파크
    if (blow > 0.35) {
      var k = (blow - 0.35) / 0.65;
      for (var s2 = 0; s2 < 10; s2++) {
        var a = s2 / 10 * TAU + t * 0.002;
        var rr = (1 - k) * h * 0.16 + 3;
        ctx.fillStyle = 'rgba(255,225,150,' + (k * 0.9) + ')';
        ctx.fillRect(cx + Math.cos(a) * rr, gy - h * 0.3 + Math.sin(a) * rr, 1.6, 1.6);
      }
      ctx.strokeStyle = 'rgba(255,209,102,' + ((1 - k) * 0.6) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, gy - h * 0.3, (1 - k) * h * 0.2 + 4, 0, TAU);
      ctx.stroke();
    }

    // 네온 하단 라인
    ctx.fillStyle = 'rgba(255,209,102,' + (0.1 + 0.12 * pulse) + ')';
    ctx.fillRect(0, h - 2, w, 2);
  }

  /* ============================================================
     create() — 게임 인스턴스
     ============================================================ */
  function create(root, api) {
    api = api || {};
    var SND = createSynth();
    function portal(name, arg) {
      try { var s = api.sfx; if (s && typeof s[name] === 'function') s[name](arg); } catch (e) { }
    }

    /* ---------------- 통산 저장 ---------------- */
    var store = { best: 0, games: 0, bestRound: 0, kos: 0, counters: 0 };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Number(so.best) || 0;
          store.games = Number(so.games) || 0;
          store.bestRound = Number(so.bestRound) || 0;
          store.kos = Number(so.kos) || 0;
          store.counters = Number(so.counters) || 0;
        }
      }
    } catch (e) { }
    function saveStore() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { } }

    /* ---------------- CSS ---------------- */
    var CSS = [
      '#bxWrap{position:relative;width:100%;max-width:680px;margin:0 auto;height:100%;display:flex;flex-direction:column;overflow:hidden;background:#03050c;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';color:#eaf9ff}',
      '#bxWrap *{box-sizing:border-box}',
      '#bxStage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;background:radial-gradient(700px 520px at 50% 40%,#0b1024,#03050c 74%)}',
      '#bxStage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}',
      '#bxWrap .bx-pause{position:absolute;top:78px;right:10px;z-index:9;width:38px;height:38px;border-radius:12px;display:none;align-items:center;justify-content:center;font-size:15px;color:#cfe7ff;background:rgba(10,18,34,.72);border:1px solid rgba(120,180,255,.22);cursor:pointer;font-family:' + FONT + '}',
      '#bxWrap .bx-pause.is-live{display:flex}',
      '#bxWrap .bx-pause.is-on{border-color:rgba(255,209,102,.7);color:#ffd166}',
      /* 시작 카드 */
      '#bxWrap .bx-start{position:absolute;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;padding:10px;background:radial-gradient(600px 440px at 50% 38%,rgba(14,10,26,.7),rgba(3,4,10,.94));backdrop-filter:blur(4px);animation:bxFade .24s ease both;overflow-y:auto}',
      '#bxWrap .bx-start[hidden]{display:none}',
      '@keyframes bxFade{from{opacity:0}to{opacity:1}}',
      '#bxWrap .bx-start-card{width:min(400px,100%);border-radius:20px;padding:14px 13px 13px;text-align:center;background:linear-gradient(180deg,rgba(30,20,44,.97),rgba(7,7,16,.99));border:1px solid rgba(255,120,200,.24);box-shadow:0 30px 70px -30px #000,inset 0 1px 0 rgba(255,255,255,.08)}',
      '#bxWrap .bx-start-emoji{font-size:30px;line-height:1;display:block;filter:drop-shadow(0 0 18px rgba(255,86,209,.7))}',
      '#bxWrap .bx-start-card h3{margin:5px 0 2px;font:900 19px/1.2 ' + FONT + ';letter-spacing:-.03em}',
      '#bxWrap .bx-start-sub{margin:0 0 9px;font:700 10.5px/1.5 ' + FONT + ';color:#8fa6c8;word-break:keep-all}',
      '#bxWrap .bx-rules{display:grid;grid-template-columns:1fr;gap:4px;margin:0 0 8px;text-align:left}',
      '#bxWrap .bx-rules div{display:flex;align-items:center;gap:7px;padding:5px 8px;border-radius:9px;background:rgba(255,255,255,.045);border:1px solid rgba(255,120,200,.12)}',
      '#bxWrap .bx-rules b{flex:0 0 auto;font:900 10.5px/1 ' + FONT + ';color:#ffd166;min-width:74px}',
      '#bxWrap .bx-rules span{font:700 9.5px/1.3 ' + FONT + ';color:#b6c3d9;word-break:keep-all}',
      '#bxWrap .bx-tip{margin:0 0 9px;padding:6px 8px;border-radius:9px;text-align:left;font:700 9px/1.45 ' + FONT + ';color:#ffd9a0;background:rgba(255,209,102,.1);border:1px solid rgba(255,209,102,.22);word-break:keep-all}',
      '#bxWrap .bx-start-best{margin:0 0 2px;font:800 11px/1.4 ' + FONT + ';color:#ffd166}',
      '#bxWrap .bx-start-stat{margin:0 0 9px;font:700 9.5px/1.4 ' + FONT + ';color:#6d7f9c}',
      '#bxWrap .bx-start-btn{display:block;width:100%;min-height:50px;border-radius:14px;border:0;cursor:pointer;color:#25041a;background:linear-gradient(180deg,#ffc6ec,#ff56d1);font:900 15px/1 ' + FONT + ';letter-spacing:.02em;box-shadow:0 12px 26px -14px rgba(255,86,209,.9);transition:transform .08s ease;font-family:' + FONT + '}',
      '#bxWrap .bx-start-btn:active{transform:scale(.97)}',
      '#bxWrap .bx-start-keys{margin:8px 0 0;font:700 8.5px/1.5 ' + FONT + ';color:#5e6f8c;word-break:keep-all}',
      /* 일시정지 */
      '#bxWrap .bx-pauseveil{position:absolute;inset:0;z-index:11;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.72);backdrop-filter:blur(3px);cursor:pointer}',
      '#bxWrap .bx-pauseveil[hidden]{display:none}',
      '#bxWrap .bx-pauseveil div{text-align:center}',
      '#bxWrap .bx-pauseveil b{display:block;font:900 26px/1.2 ' + FONT + ';color:#ffd166;letter-spacing:-.02em}',
      '#bxWrap .bx-pauseveil span{display:block;margin-top:6px;font:700 10px/1.4 ' + FONT + ';color:#8fa6c8}',
      /* 하단 패드 */
      '#bxPad{flex:0 0 auto;display:grid;grid-template-columns:1fr 1fr 1fr;grid-auto-rows:1fr;gap:6px;padding:6px 7px calc(6px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,rgba(6,6,14,0),rgba(4,4,10,.92) 40%);border-top:1px solid rgba(255,86,209,.12);touch-action:manipulation}',
      '#bxPad .bx-btn{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:clamp(56px,7.2vh,84px);padding:3px;border-radius:14px;overflow:hidden;cursor:pointer;color:#fdeeff;font-family:' + FONT + ';border:1.5px solid rgba(255,86,209,.28);background:linear-gradient(180deg,rgba(50,22,54,.95),rgba(12,8,20,.98));transition:transform .06s ease,border-color .12s ease,box-shadow .12s ease;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}',
      '#bxPad .bx-btn:active,#bxPad .bx-btn.is-on{transform:scale(.955);border-color:rgba(255,140,220,.95);box-shadow:0 0 20px -4px rgba(255,86,209,.6),inset 0 0 18px rgba(255,86,209,.16)}',
      '#bxPad .bx-btn b{font:900 18px/1 ' + FONT + ';display:block}',
      '#bxPad .bx-btn small{font:800 8.5px/1.2 ' + FONT + ';letter-spacing:.02em;color:#c9a9c4}',
      '#bxPad .bx-dodge{border-color:rgba(62,231,255,.3);background:linear-gradient(180deg,rgba(18,40,64,.95),rgba(8,12,24,.98))}',
      '#bxPad .bx-dodge b{color:#9df0ff}',
      '#bxPad .bx-dodge small{color:#8fb8cc}',
      '#bxPad .bx-dodge:active,#bxPad .bx-dodge.is-on{border-color:rgba(62,231,255,.95);box-shadow:0 0 20px -4px rgba(62,231,255,.6),inset 0 0 18px rgba(62,231,255,.16)}',
      '#bxPad .bx-guard{border-color:rgba(255,209,102,.34);background:linear-gradient(180deg,rgba(58,44,16,.95),rgba(14,11,6,.98))}',
      '#bxPad .bx-guard b{color:#ffd166}',
      '#bxPad .bx-guard small{color:#c8b183}',
      '#bxPad .bx-guard:active,#bxPad .bx-guard.is-on{border-color:rgba(255,209,102,.95);box-shadow:0 0 20px -4px rgba(255,209,102,.6),inset 0 0 18px rgba(255,209,102,.16)}',
      '#bxPad .bx-punch{grid-column:1 / 3}',
      '#bxPad .bx-punch b{font-size:20px;color:#ffb3e4}',
      '#bxPad .bx-upper{grid-column:3;border-color:rgba(255,209,102,.45);background:linear-gradient(180deg,rgba(64,40,10,.96),rgba(16,10,4,.99))}',
      '#bxPad .bx-upper b{color:#ffe08a;font-size:20px}',
      '#bxPad .bx-upper small{color:#e0bb74}',
      '#bxPad .bx-upper.is-ready{border-color:#ffd166;box-shadow:0 0 24px -2px rgba(255,209,102,.75);animation:bxPulse 1s ease-in-out infinite}',
      '#bxPad .bx-upper.is-ready small{color:#fff3c4}',
      '@keyframes bxPulse{0%,100%{box-shadow:0 0 16px -4px rgba(255,209,102,.5)}50%{box-shadow:0 0 28px 2px rgba(255,209,102,.85)}}',
      '#bxPad .bx-btn .bx-glow{position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(circle at 50% 60%,rgba(255,209,102,.4),transparent 70%);transition:opacity .12s}',
      '#bxPad .bx-btn.is-hot .bx-glow{opacity:1}',
      /* 결과 카드 */
      '#bxWrap .bx-over .gm-overlay-card{width:min(400px,94%);padding:16px 14px}',
      '#bxWrap .bx-reward{margin:-4px 0 10px;font:900 11px/1.4 ' + FONT + ';color:#ffd166}',
      '#bxWrap .bx-ovf{font:700 9px/1.4 ' + FONT + ';color:#6d7f9c;margin:8px 0 0}',
      '@media (min-height:880px){#bxWrap .bx-start-card{width:min(440px,100%);padding:18px 16px}#bxWrap .bx-start-emoji{font-size:36px}#bxWrap .bx-start-card h3{font-size:22px}#bxWrap .bx-start-sub{font-size:11.5px}#bxWrap .bx-rules b{font-size:11.5px;min-width:82px}#bxWrap .bx-rules span{font-size:10.5px}#bxWrap .bx-tip{font-size:10px}#bxWrap .bx-start-btn{min-height:56px;font-size:16px}}',
      '@media (orientation:landscape) and (max-height:520px){#bxPad{grid-template-columns:1fr 1fr 1fr 1fr 1fr;padding:4px 6px}#bxPad .bx-punch{grid-column:4 / 5}#bxPad .bx-upper{grid-column:5 / 6}#bxPad .bx-btn{min-height:44px}#bxPad .bx-btn b{font-size:15px}#bxPad .bx-btn small{font-size:7.5px}}'
    ].join('\n');

    /* ---------------- DOM ---------------- */
    var wrap = document.createElement('div');
    wrap.id = 'bxWrap';
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    wrap.appendChild(styleEl);

    var stage = document.createElement('div');
    stage.id = 'bxStage';
    wrap.appendChild(stage);

    var canvas = document.createElement('canvas');
    stage.appendChild(canvas);
    var ctx = canvas.getContext('2d');

    var pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'bx-pause';
    pauseBtn.id = 'bxPauseBtn';
    pauseBtn.setAttribute('aria-label', '일시정지');
    pauseBtn.textContent = '⏸';
    stage.appendChild(pauseBtn);

    var startEl = document.createElement('div');
    startEl.className = 'bx-start';
    startEl.id = 'bxStart';
    startEl.innerHTML =
      '<div class="bx-start-card">' +
      '<span class="bx-start-emoji">🥊</span>' +
      '<h3>네온 카운터 복싱</h3>' +
      '<p class="bx-start-sub">PUNCH &amp; WEAVING — 예고를 읽고 흘린 뒤 카운터를 꽂아라</p>' +
      '<div class="bx-rules">' +
      '<div><b>왼손 잽</b><span>◀ 또는 ▶ 로 흘리기 (짧은 예고)</span></div>' +
      '<div><b>오른손 훅</b><span>예고 화살표 <b style="color:#9df0ff">방향</b>으로 회피</span></div>' +
      '<div><b>어퍼컷</b><span>🛡️ 가드로 받아내기 (회피 무효)</span></div>' +
      '<div><b>가드 브레이크</b><span>가드 금지! 반드시 회피</span></div>' +
      '</div>' +
      '<p class="bx-tip">예고 링이 <b>금색 구간</b>에 들어올 때 회피·가드하면 <b>JUST</b> → 슬로우 모션 + ⚡ 카운터 찬스!<br>스턴 게이지를 채우면 <b>⚡ RUSH</b> 연타 피니시.</p>' +
      '<p class="bx-start-best" id="bxStartBest">최고 기록 <b>0점</b></p>' +
      '<p class="bx-start-stat" id="bxStartStat">통산 0판 · 최고 라운드 1</p>' +
      '<button type="button" class="bx-start-btn" id="bxStartBtn">▶ 링에 오르기</button>' +
      '<p class="bx-start-keys">PC — A/← 좌회피 · D/→ 우회피 · S/↓ 가드 · J/Z/Space 펀치 · K/X 어퍼 · P 일시정지<br>화면 좌우 스와이프 회피 · 탭 펀치</p>' +
      '</div>';
    stage.appendChild(startEl);

    var pauseVeil = document.createElement('div');
    pauseVeil.className = 'bx-pauseveil';
    pauseVeil.id = 'bxPauseVeil';
    pauseVeil.hidden = true;
    pauseVeil.innerHTML = '<div><b>⏸ 일시정지</b><span>눌러서 계속</span></div>';
    stage.appendChild(pauseVeil);

    var overEl = document.createElement('div');
    overEl.className = 'gm-overlay bx-over';
    overEl.id = 'bxOver';
    overEl.hidden = true;
    stage.appendChild(overEl);

    var pad = document.createElement('div');
    pad.id = 'bxPad';
    pad.innerHTML =
      '<button type="button" class="bx-btn bx-dodge" data-act="left"><b>◀</b><small>좌회피</small><i class="bx-glow"></i></button>' +
      '<button type="button" class="bx-btn bx-guard" data-act="guard"><b>🛡️</b><small>가드</small><i class="bx-glow"></i></button>' +
      '<button type="button" class="bx-btn bx-dodge" data-act="right"><b>▶</b><small>우회피</small><i class="bx-glow"></i></button>' +
      '<button type="button" class="bx-btn bx-punch" data-act="punch"><b>🥊</b><small>펀치</small><i class="bx-glow"></i></button>' +
      '<button type="button" class="bx-btn bx-upper" data-act="upper"><b>⚡</b><small>카운터 어퍼</small><i class="bx-glow"></i></button>';
    wrap.appendChild(pad);

    root.appendChild(wrap);

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'idle', t: 0, paused: false, over: false,
      score: 0, round: 0,
      combo: 0, comboT: 0, maxCombo: 0,
      stun: 0, rushT: 0,
      counterT: 0, slowT: 0, timeScale: 1, hitStop: 0,
      coin: 0, newBest: false, best: 0,
      bannerT: 0, bannerText: '', bannerSub: '', bannerKind: '',
      introT: 0, koT: 0, overDelay: 0, overShown: false, roundClearT: 0,
      shakeMag: 0, shakeT: 0, shakeDur: 1,
      flash: 0, redFlash: 0, goldFlash: 0,
      counters: 0, justs: 0, guards: 0, taken: 0, kos: 0,
      zoom: 1, zoomTarget: 1, slowVeil: 0, frozen: false
    };
    var P = {
      hp: P_HP_MAX, sta: STA_MAX, guard: false, guardHeld: false,
      lean: 0, dodgeDir: 0, dodgeT: 0, dodgeCd: 0,
      punchT: 0, punchCd: 0, punchSide: -1, punchPower: 0,
      upperT: 0, upperCd: 0, broken: 0, hitT: 0
    };
    var O = {
      def: FOES[0], boss: false, hp: 80, hpMax: 80,
      state: 'idle', stateT: 0, idleT: 0.8, tel: 0, telMax: 0,
      atk: null, lastAtk: null, dir: 1, resolved: null, just: false, badDodge: false,
      feint: false, comboLeft: 0, hurt: 0, glow: 0, downT: 0, bobT: 0, scale: 1, flashT: 0, sway: 0
    };

    var parts = [], rings = [], texts = [], trails = [];
    var CSSW = 1, CSSH = 1, DPR = 1, SC = 1, OX = 0, OY = 0;

    /* ---------------- 레이아웃 ---------------- */
    function layout() {
      var r = stage.getBoundingClientRect();
      CSSW = Math.max(1, Math.round(r.width));
      CSSH = Math.max(1, Math.round(r.height));
      DPR = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(CSSW * DPR);
      canvas.height = Math.round(CSSH * DPR);
      canvas.style.width = CSSW + 'px';
      canvas.style.height = CSSH + 'px';
      SC = Math.min(CSSW / VW, CSSH / VH);
      OX = (CSSW - VW * SC) / 2;
      OY = (CSSH - VH * SC) / 2;
    }
    function v2c(cx, cy) {
      var r = canvas.getBoundingClientRect();
      return { x: (cx - r.left - OX) / SC, y: (cy - r.top - OY) / SC };
    }

    /* ---------------- 연출 헬퍼 ---------------- */
    function shake(mag, dur) {
      G.shakeMag = Math.max(G.shakeMag, mag);
      G.shakeT = Math.max(G.shakeT, dur);
      G.shakeDur = Math.max(0.05, dur);
    }
    function hitStop(sec) { G.hitStop = Math.max(G.hitStop, sec); }
    function spark(x, y, n, color, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU, s = (spd || 200) * (0.3 + Math.random() * 0.9);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20,
          life: 0, max: 0.32 + Math.random() * 0.4, c: color,
          r: 1 + Math.random() * 2.2, g: 240
        });
      }
    }
    function burst(x, y, n, color, spd) { spark(x, y, n, color, spd); }
    function ringFX(x, y, r0, r1, dur, color, w) {
      rings.push({ x: x, y: y, r0: r0, r1: r1, t: 0, dur: dur, c: color, w: w || 3 });
    }
    function textPop(x, y, txt, color, size) {
      texts.push({ x: x, y: y, txt: txt, c: color || '#fff', s: size || 18, t: 0, dur: 0.85, vy: -46 });
    }
    function addScore(n) { if (G.phase === 'fight' || G.phase === 'ko') G.score += Math.max(0, Math.round(n)); }

    /* ---------------- 라운드 / 상대 ---------------- */
    function foeFor(n) {
      if (n % 3 === 0) return CHAMPS[Math.floor(n / 3 - 1) % CHAMPS.length];
      return FOES[(n - 1) % FOES.length];
    }
    function idleDelay() {
      var base = clamp(1.08 - (G.round - 1) * 0.055, 0.44, 1.08);
      return base + rnd(0, 0.34);
    }
    function banner(text, sub, kind) {
      G.bannerT = kind === 'rush' ? 1.1 : 1.55;
      G.bannerText = text; G.bannerSub = sub || ''; G.bannerKind = kind || 'round';
    }

    function startRound(n) {
      G.round = n;
      G.maxRound = Math.max(G.maxRound, n);
      var d = foeFor(n);
      var boss = (n % 3 === 0);
      O.def = d; O.boss = boss;
      O.hpMax = Math.round((80 + (n - 1) * 32) * (boss ? 1.9 : 1));
      O.hp = O.hpMax;
      O.state = 'idle'; O.stateT = 0; O.tel = 0; O.atk = null; O.lastAtk = null;
      O.resolved = null; O.just = false; O.badDodge = false; O.feint = false;
      O.comboLeft = 0; O.hurt = 0; O.glow = 0; O.downT = 0; O.flashT = 0;
      O.scale = boss ? 1.12 : 1;
      O.idleT = 1.0;
      P.hp = Math.min(P_HP_MAX, P.hp + (n === 1 ? 0 : 22));
      P.sta = STA_MAX; P.guard = false; P.guardHeld = false;
      P.dodgeT = 0; P.dodgeCd = 0; P.punchT = 0; P.punchCd = 0; P.upperT = 0; P.upperCd = 0;
      P.broken = 0; P.lean = 0; P.hitT = 0;
      G.stun = 0; G.rushT = 0; G.counterT = 0; G.slowT = 0; G.timeScale = 1; G.hitStop = 0;
      G.combo = 0; G.comboT = 0; G.zoomTarget = 1;
      G.phase = 'intro'; G.introT = (n === 1 ? 1.5 : 1.75);
      banner('ROUND ' + n, boss ? ('👑 ' + d.name + ' · CHAMPION') : (d.name + ' · ' + d.tag), boss ? 'boss' : 'round');
      SND.bell();
    }

    function pickAttack() {
      var r = G.round;
      var pool = [['jab', 100]];
      if (r >= 2) { pool.push(['hook', 74]); pool.push(['upper', 52]); }
      if (r >= 3) pool.push(['gbreak', 44]);
      if (r >= 5) { pool[0][1] = 74; pool.push(['hook', 30]); }
      var tot = 0, i;
      for (i = 0; i < pool.length; i++) tot += pool[i][1];
      var v = Math.random() * tot;
      for (i = 0; i < pool.length; i++) { v -= pool[i][1]; if (v <= 0) return ATK[pool[i][0]]; }
      return ATK.jab;
    }

    function beginAttack() {
      if (G.phase !== 'fight') return;
      var a = pickAttack();
      var mul = clamp(1 - (G.round - 1) * 0.042, 0.58, 1);
      O.atk = a;
      O.lastAtk = a;
      O.dir = Math.random() < 0.5 ? -1 : 1;
      O.telMax = a.tel * mul * (O.boss ? 0.92 : 1) * (O.comboLeft > 0 ? 0.8 : 1);
      O.tel = O.telMax;
      O.state = 'windup';
      O.resolved = null; O.just = false; O.badDodge = false;
      O.feint = (G.round >= 4 && !O.boss && Math.random() < 0.16);
      O.glow = 1;
      SND.warn(a.heavy);
      if (O.boss && O.comboLeft > 0) { /* 체인 예고 */ }
    }

    function resolveAttack() {
      var a = O.atk;
      if (!a) { O.state = 'idle'; O.idleT = idleDelay(); return; }
      O.lastAtk = a;
      var just = O.just;
      var bad = O.badDodge;
      O.atk = null;

      if (O.feint) {
        O.feint = false;
        O.state = 'feint'; O.stateT = 0.5;
        O.resolved = null; O.just = false; O.badDodge = false;
        SND.whoosh(false);
        textPop(240, 268, '페이크!', C.violet, 19);
        return;
      }
      if (O.resolved === 'evade') {
        O.state = 'whiff'; O.stateT = 0.5;
        O.resolved = null; O.just = false; O.badDodge = false;
        SND.whoosh(a.heavy);
        addScore(6);
        textPop(240, 268, just ? 'JUST DODGE!' : '회피!', just ? C.gold : C.cyan, just ? 21 : 16);
        if (just) openCounter(); else addStun(0.03);
        return;
      }
      O.just = false; O.badDodge = false;
      if (P.guard) { guardBlock(a, just); return; }
      hitPlayer(a, bad ? 1.15 : 1);
    }

    function guardBlock(a, just) {
      if (a.id === 'gbreak') {
        P.broken = 0.75; P.guard = false; P.guardHeld = false;
        SND.guardBreak();
        hitPlayer(a, 1.35, '가드 브레이크!');
        return;
      }
      if (just) {
        O.state = 'guardRecoil'; O.stateT = 0.72;
        SND.clank(); G.guards++;
        textPop(240, 268, 'JUST GUARD!', C.gold, 21);
        addScore(24); addStun(0.08);
        ringFX(240, 330, 26, 150, 0.45, C.gold, 4);
        openCounter();
        return;
      }
      if (a.id === 'upper') {
        O.state = 'guardRecoil'; O.stateT = 0.76;
        SND.clank(); G.guards++;
        addScore(14); addStun(0.05);
        P.sta = Math.max(0, P.sta - 12);
        textPop(240, 268, '가드!', C.gold, 17);
        ringFX(240, 322, 20, 110, 0.34, 'rgba(255,209,102,.8)', 3);
        return;
      }
      var chip = Math.max(1, Math.round(a.dmg * 0.32));
      P.hp = Math.max(0, P.hp - chip);
      P.sta = Math.max(0, P.sta - 16);
      G.taken++;
      O.state = 'guardRecoil'; O.stateT = 0.6;
      SND.clank();
      shake(7, 0.24); G.redFlash = Math.max(G.redFlash, 0.34);
      addScore(8); addStun(0.02);
      textPop(240, 268, '블록 -' + chip, C.orange, 15);
      if (P.hp <= 0) playerDown();
    }

    function openCounter() {
      G.counterT = COUNTER_WIN;
      G.slowT = COUNTER_WIN;
      G.timeScale = 0.3;
      G.goldFlash = 0.75;
      G.justs++;
      SND.just();
      O.state = 'open'; O.stateT = 3.4;
      addStun(0.12);
      addScore(40);
      ringFX(240, 300, 30, 240, 0.55, C.gold, 6);
    }
    function closeCounter() {
      G.counterT = 0; G.slowT = 0; G.timeScale = 1;
      if (O.state === 'open') { O.state = 'recover'; O.stateT = 0.55; }
    }

    function hitPlayer(a, mult, label) {
      var dmg = Math.round(a.dmg * (mult || 1) * (O.boss ? 1.12 : 1));
      P.hp = Math.max(0, P.hp - dmg);
      P.hitT = 0.42;
      G.taken++;
      G.combo = 0; G.comboT = 0;
      G.redFlash = 1;
      shake(15, 0.42);
      hitStop(0.09);
      SND.hurt();
      SND.thud(1.2);
      spark(230 + rnd(-40, 40), 470 + rnd(-40, 40), 18, C.red, 260);
      textPop(240, 360, '-' + dmg + (label ? ' ' + label : ''), C.red, 21);
      addStun(-0.05);
      O.state = 'strike'; O.stateT = 0.55;
      O.resolved = null;
      if (G.counterT > 0) closeCounter();
      if (P.hp <= 0) playerDown();
    }

    function punchOpponent(dmg, isCounter, isUpper) {
      if (O.state === 'down' || G.phase === 'over') return;
      dmg = Math.max(1, Math.round(dmg));
      O.hp = Math.max(0, O.hp - dmg);
      O.hurt = 0.34; O.flashT = 0.18;
      var hx = 240 + O.dir * 14, hy = 300;
      spark(hx, hy, isCounter ? 34 : 14, isCounter ? C.gold : (isUpper ? C.orange : '#ffe9c0'), isCounter ? 340 : 210);
      ringFX(hx, hy, 5, isCounter ? 128 : 66, 0.4, isCounter ? C.gold : '#fff3d0', isCounter ? 5 : 2.5);
      shake(isCounter ? 20 : (isUpper ? 10 : 7), isCounter ? 0.5 : 0.2);
      hitStop(isCounter ? 0.12 : 0.045);
      SND.thud(isCounter ? 1.7 : (isUpper ? 1.2 : 1));
      textPop(hx, hy - 26, (isCounter ? '⚡' : '') + dmg, isCounter ? C.gold : '#fff', isCounter ? 27 : 17);
      addScore(dmg);
      addStun(isCounter ? 0.30 : 0.014);
      G.combo++; G.comboT = 2.4;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      if (isCounter) G.counters++;
      if (O.hp <= 0) opponentDown();
    }

    function opponentDown() {
      if (O.state === 'down') return;
      O.state = 'down'; O.downT = 0;
      G.phase = 'ko'; G.koT = 2.0;
      G.slowT = 2.0; G.timeScale = 0.38;
      G.flash = 0.95; G.goldFlash = 1;
      shake(26, 0.8);
      G.zoomTarget = 1.07;
      rings.length = 0;
      ringFX(240, 320, 40, 420, 0.9, C.gold, 8);
      for (var i = 0; i < 46; i++) spark(240 + rnd(-44, 44), 320 + rnd(-70, 70), 1, i % 2 ? C.gold : C.orange, 420);
      SND.ko();
      addScore(260 + G.round * 40);
      G.kos++;
      if (G.counterT > 0) { G.counterT = 0; }
    }

    function roundClear() {
      G.phase = 'clear';
      G.roundClearT = 1.35;
      G.timeScale = 1; G.slowT = 0; G.zoomTarget = 1;
      banner('ROUND CLEAR', '+' + U.num(260 + G.round * 40) + ' · HP +22', 'clear');
      SND.clear();
      store.bestRound = Math.max(store.bestRound, G.round);
      saveStore();
    }

    function triggerRush() {
      G.stun = 1; G.rushT = 3.0;
      G.flash = 0.85; G.goldFlash = 1;
      SND.stunFull(); SND.rush();
      banner('⚡ RUSH', '연타 콤보! 지금이다', 'rush');
      ringFX(240, 330, 40, 430, 0.7, C.gold, 7);
      shake(15, 0.5);
      if (O.state !== 'down') { O.state = 'stagger'; O.stateT = 4.2; }
      O.comboLeft = 0;
    }
    function endRush() {
      G.rushT = 0; G.stun = 0;
      if (O.state === 'stagger') { O.state = 'recover'; O.stateT = 0.6; }
      else if (O.state !== 'down') { O.state = 'idle'; O.idleT = 0.55; }
    }
    function addStun(v) {
      if (G.rushT > 0) return;
      G.stun = clamp(G.stun + v, 0, 1);
      if (G.stun >= 1) triggerRush();
    }

    /* ---------------- 플레이어 액션 ---------------- */
    function canAct() { return G.phase === 'fight' && !G.paused; }

    function doDodge(dir) {
      if (!canAct() || G.hitStop > 0) return;
      if (P.broken > 0) { textPop(240, 600, '휘청!', C.red, 16); return; }
      if (P.dodgeCd > 0) return;
      P.dodgeCd = 0.1;
      P.dodgeT = DODGE_T;
      P.dodgeDir = dir;
      P.guard = false; P.guardHeld = false;
      SND.whoosh(false);
      if (O.state === 'windup' && O.atk) {
        var a = O.atk;
        var ok = (a.need === 'any') || (a.need === 'dir' && dir === O.dir);
        if (ok) {
          if (O.resolved !== 'evade') {
            O.resolved = 'evade';
            O.just = O.tel <= JUST_WIN;
            O.badDodge = false;
            spark(190 + dir * 60, 560, 8, C.cyan, 150);
          }
        } else if (O.resolved !== 'evade') {
          O.badDodge = true;
          textPop(240, 560, '빗나감!', C.red, 15);
        }
      }
    }

    function guardPress() {
      if (!canAct()) return;
      P.guard = true; P.guardHeld = true;
      if (O.state === 'windup' && O.atk && O.atk.id !== 'gbreak') {
        if (O.tel <= JUST_WIN) O.just = true;
        if (O.resolved !== 'evade') O.resolved = 'guard';
      }
    }
    function guardRelease() {
      P.guard = false; P.guardHeld = false;
    }

    function doPunch() {
      if (!canAct()) return;
      if (P.punchCd > 0) return;
      var rush = G.rushT > 0;
      P.punchCd = rush ? 0.10 : PUNCH_CD;
      P.punchSide = -P.punchSide;
      P.punchT = 0.26;
      P.punchPower = G.counterT > 0 ? 1 : (rush ? 0.85 : 0.55);
      if (P.sta <= 0.5) { textPop(240, 620, '스태미나!', C.orange, 14); return; }
      P.sta = Math.max(0, P.sta - (rush ? 7 : STA_PUNCH));
      if (G.counterT > 0) { counterPunch(false); return; }
      var mul = 0.6 + 0.4 * clamp(P.sta / 45, 0, 1);
      var base = (9 + Math.min(4, G.combo * 0.25)) * mul * (rush ? 1.9 : 1);
      punchOpponent(base, false, false);
    }

    function doUpper() {
      if (!canAct()) return;
      if (P.upperCd > 0) return;
      P.upperCd = UPPER_CD;
      P.punchT = 0.34; P.punchPower = 1.25; P.punchSide = 1;
      if (P.sta < 12) { textPop(240, 620, '스태미나 부족', C.orange, 14); return; }
      P.sta = Math.max(0, P.sta - STA_UPPER);
      if (G.counterT > 0) { counterPunch(true); return; }
      SND.whoosh(true);
      punchOpponent((15 + G.combo * 0.4) * (G.rushT > 0 ? 1.8 : 1), false, true);
    }

    function counterPunch(isUpper) {
      var dmg = (isUpper ? 26 : 16) * 2.5;
      closeCounter();
      P.punchT = 0.3; P.punchPower = 1;
      P.upperT = isUpper ? 0.34 : 0;
      punchOpponent(dmg, true, isUpper);
      if (O.state !== 'down') { O.state = 'stagger'; O.stateT = 0.85; }
      textPop(240, 232, 'COUNTER!', C.gold, 24);
      ringFX(240, 300, 40, 280, 0.55, C.gold, 7);
      SND.counter();
      shake(21, 0.5);
      G.flash = 0.45;
    }

    /* ---------------- 라운드 종료 / 게임 오버 ---------------- */
    function playerDown() {
      if (G.phase === 'over') return;
      G.phase = 'over'; G.over = true; G.overShown = false; G.overDelay = 1.25;
      G.timeScale = 0.45; G.slowT = 1.5; G.zoomTarget = 1.05;
      P.hp = 0; P.guard = false; P.guardHeld = false;
      G.redFlash = 1; G.flash = 0.7;
      G.counterT = 0;
      shake(24, 0.7);
      SND.lose();
      finishScore();
      pauseBtn.classList.remove('is-live');
    }

    function finishScore() {
      G.coin = clamp(Math.round(G.score / 100) + G.round * 2, 1, 40);
      var prev = 0;
      try { prev = api.getBest ? (api.getBest() || 0) : (store.best || 0); } catch (e) { prev = store.best || 0; }
      G.newBest = G.score > prev;
      G.best = G.newBest ? G.score : prev;
      try { api.setBest(G.score); } catch (e) { }
      try { api.addCoins(G.coin, '네온 카운터 복싱 점수'); } catch (e) { }
      store.games += 1;
      store.best = Math.max(store.best, G.score);
      store.bestRound = Math.max(store.bestRound, G.round);
      store.kos += G.kos;
      store.counters += G.counters;
      savePersist();
    }
    function savePersist() { saveStore(); }

    function showOver() {
      if (G.overShown) return;
      G.overShown = true;
      var title = G.newBest ? '🏆 신기록!' : 'KO 패배';
      var sub = 'ROUND ' + U.num(G.round) + '에서 다운 · 상대 ' + U.num(G.kos) + '명 KO';
      overEl.innerHTML =
        '<div class="gm-overlay-card">' +
        '<span class="gm-result-emoji">' + (G.newBest ? '🏆' : '🥊') + '</span>' +
        '<h3 class="gm-result-title">' + title + '</h3>' +
        '<p class="gm-result-sub">' + sub + '</p>' +
        '<div class="gm-result-grid">' +
        '<div class="gm-result-cell"><small>점수</small><b>' + U.num(G.score) + '</b></div>' +
        '<div class="gm-result-cell"><small>도달 라운드</small><b>' + U.num(G.round) + '</b></div>' +
        '<div class="gm-result-cell"><small>최고 기록</small><b>' + U.num(G.best) + '</b></div>' +
        '</div>' +
        '<p class="bx-reward">🪙 +' + U.num(G.coin) + ' 코인 · ⚡ 카운터 ' + U.num(G.counters) + ' · JUST ' + U.num(G.justs) + ' · 최대 콤보 ' + U.num(G.maxCombo) + '</p>' +
        '<div class="gm-result-btns">' +
        '<button type="button" class="gm-btn gm-btn-primary" id="bxAgain">🔄 다시 하기</button>' +
        '<button type="button" class="gm-btn gm-btn-ghost" id="bxHome">← 포털로</button>' +
        '</div>' +
        '<p class="bx-ovf">통산 ' + U.num(store.games) + '판 · 최고 라운드 ' + U.num(store.bestRound) + ' · KO ' + U.num(store.kos) + '</p>' +
        '</div>';
      overEl.hidden = false;
      var again = overEl.querySelector('#bxAgain');
      var home = overEl.querySelector('#bxHome');
      if (again) again.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); startRun(); });
      if (home) home.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        try { if (api.back) api.back(); } catch (err) { }
      });
    }

    function startRun() {
      G.score = 0; G.round = 0; G.maxRound = 1;
      G.combo = 0; G.comboT = 0; G.maxCombo = 0;
      G.stun = 0; G.rushT = 0; G.counterT = 0; G.slowT = 0; G.timeScale = 1; G.hitStop = 0;
      G.counters = 0; G.justs = 0; G.guards = 0; G.taken = 0; G.kos = 0;
      G.coin = 0; G.newBest = false; G.paused = false; G.over = false; G.overShown = false; G.overDelay = 0;
      G.flash = 0; G.redFlash = 0; G.goldFlash = 0; G.zoom = 1; G.zoomTarget = 1;
      G.bannerT = 0; G.introT = 0; G.koT = 0; G.roundClearT = 0;
      P.hp = P_HP_MAX; P.sta = STA_MAX; P.guard = false; P.guardHeld = false;
      P.dodgeT = 0; P.dodgeCd = 0; P.punchT = 0; P.punchCd = 0; P.upperT = 0; P.upperCd = 0;
      P.broken = 0; P.lean = 0; P.hitT = 0;
      parts.length = 0; rings.length = 0; texts.length = 0;
      startEl.hidden = true; overEl.hidden = true; pauseVeil.hidden = true;
      pauseBtn.classList.add('is-live'); pauseBtn.classList.remove('is-on');
      startRound(1);
      SND.unlock();
      try { api.addPlay(); } catch (e) { }
    }

    function togglePause() {
      if (G.phase !== 'fight' && G.phase !== 'intro') return;
      G.paused = !G.paused;
      pauseBtn.classList.toggle('is-on', G.paused);
      pauseBtn.textContent = G.paused ? '▶' : '⏸';
      pauseVeil.hidden = !G.paused;
      if (G.paused) { P.guard = false; P.guardHeld = false; }
      lastT = 0;
      portal('tap');
    }

    /* ---------------- 스텝 ---------------- */
    function step(dt, rdt) {
      G.t += dt;
      if (O.bobT !== undefined) O.bobT += dt;

      if (G.shakeT > 0) { G.shakeT -= rdt; if (G.shakeT <= 0) { G.shakeT = 0; G.shakeMag = 0; } }
      if (G.flash > 0) G.flash = Math.max(0, G.flash - rdt * 3.2);
      if (G.redFlash > 0) G.redFlash = Math.max(0, G.redFlash - rdt * 3.6);
      if (G.goldFlash > 0) G.goldFlash = Math.max(0, G.goldFlash - rdt * 2.2);
      if (G.bannerT > 0) G.bannerT = Math.max(0, G.bannerT - rdt);
      G.zoom = lerp(G.zoom, G.zoomTarget, Math.min(1, rdt * 5));

      if (G.phase === 'over') {
        if (G.overDelay > 0) { G.overDelay -= rdt; if (G.overDelay <= 0) showOver(); }
      } else if (G.phase === 'ko') {
        G.koT -= rdt;
        if (G.koT <= 0) roundClear();
      } else if (G.phase === 'clear') {
        G.roundClearT -= rdt;
        if (G.roundClearT <= 0) startRound(G.round + 1);
      } else if (G.phase === 'intro') {
        G.introT -= rdt;
        if (G.introT <= 0) {
          G.phase = 'fight';
          banner('FIGHT!', '', 'fight');
          O.idleT = 0.75;
        }
      }

      if (G.slowT > 0) { G.slowT -= rdt; if (G.slowT <= 0) { G.slowT = 0; G.timeScale = 1; } }
      if (G.counterT > 0) { G.counterT -= rdt; if (G.counterT <= 0) closeCounter(); }
      if (G.rushT > 0) { G.rushT -= rdt; if (G.rushT <= 0) endRush(); }

      // 플레이어 타이머
      P.punchCd = Math.max(0, P.punchCd - dt);
      P.upperCd = Math.max(0, P.upperCd - dt);
      P.dodgeCd = Math.max(0, P.dodgeCd - dt);
      P.dodgeT = Math.max(0, P.dodgeT - dt);
      P.punchT = Math.max(0, P.punchT - dt);
      P.upperT = Math.max(0, P.upperT - dt);
      P.broken = Math.max(0, P.broken - dt);
      P.hitT = Math.max(0, P.hitT - dt);
      P.lean = lerp(P.lean, P.dodgeT > 0 ? P.dodgeDir : 0, Math.min(1, dt * 15));
      var regen = STA_REGEN * (P.guard ? 0.25 : 1) * (P.punchT > 0 ? 0.3 : 1);
      if (G.phase === 'fight' || G.phase === 'clear') P.sta = Math.min(STA_MAX, P.sta + regen * dt);
      G.comboT = Math.max(0, G.comboT - dt);
      if (G.comboT <= 0) G.combo = 0;

      // 이펙트
      var i, e;
      for (i = parts.length - 1; i >= 0; i--) {
        e = parts[i];
        e.life += dt;
        if (e.life >= e.max) { parts.splice(i, 1); continue; }
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.vy += e.g * dt; e.vx *= 0.98;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        rings[i].t += dt;
        if (rings[i].t >= rings[i].dur) rings.splice(i, 1);
      }
      for (i = texts.length - 1; i >= 0; i--) {
        e = texts[i]; e.t += dt;
        e.y += e.vy * dt; e.vy *= 0.94;
        if (e.t >= e.dur) texts.splice(i, 1);
      }
      for (i = trails.length - 1; i >= 0; i--) {
        trails[i].life += rdt;
        if (trails[i].life > 0.32) trails.splice(i, 1);
      }

      // 상대 타이머 / AI
      O.hurt = Math.max(0, O.hurt - dt);
      O.flashT = Math.max(0, O.flashT - dt);
      O.glow = Math.max(0, O.glow - dt * 0.9);
      if (O.state === 'down') { O.downT += dt; return; }
      if (G.phase !== 'fight') return;

      if (O.state === 'idle') {
        O.idleT -= dt;
        if (O.idleT <= 0) beginAttack();
      } else if (O.state === 'windup') {
        O.tel -= dt;
        if (O.tel <= 0) { O.tel = 0; resolveAttack(); }
      } else {
        O.stateT -= dt;
        if (O.stateT <= 0) {
          if (O.comboLeft > 0) { O.comboLeft--; beginAttack(); }
          else { O.state = 'idle'; O.idleT = idleDelay(); }
        }
      }
    }

    /* ============================================================
       렌더링
       ============================================================ */
    var GY = 566;          // 상대 발밑 기준선
    var HEADXY = { x: 240, y: 322 };
    var CROWD = [];
    (function () {
      for (var i = 0; i < 132; i++) {
        var row = i % 4;
        CROWD.push({
          x: (i * 137.5) % (VW + 40) - 20,
          y: 46 + row * 46 + ((i * 37) % 26),
          r: 3 + (row * 0.7) + ((i * 13) % 3),
          ph: (i * 1.7) % TAU,
          c: i % 17 === 0 ? '#ff9de0' : (i % 11 === 0 ? '#9df0ff' : '#1a2233')
        });
      }
    })();

    function drawArena(t) {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#05070f');
      g.addColorStop(0.22, '#080c1a');
      g.addColorStop(0.42, '#0c1124');
      g.addColorStop(0.55, '#080b16');
      g.addColorStop(1, '#04060c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      // 스포트라이트 (천장에서 내려오는 빛)
      for (var s = 0; s < 3; s++) {
        var cx = 120 + s * 120 + Math.sin(t * 0.35 + s * 2) * 22;
        var lg = ctx.createLinearGradient(cx, -40, cx + (cx - 240) * 0.5, 620);
        lg.addColorStop(0, s === 1 ? 'rgba(255,200,150,.075)' : 'rgba(130,200,255,.055)');
        lg.addColorStop(0.55, 'rgba(90,150,255,.018)');
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(cx - 16, -20);
        ctx.lineTo(cx + 16, -20);
        ctx.lineTo(cx + 150 + (cx - 240) * 0.4, 620);
        ctx.lineTo(cx - 150 + (cx - 240) * 0.4, 620);
        ctx.closePath();
        ctx.fill();
      }

      // 관중
      for (var i = 0; i < CROWD.length; i++) {
        var c = CROWD[i];
        var tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.6 + c.ph));
        ctx.fillStyle = c.c === '#1a2233' ? 'rgba(24,32,50,.85)' : hexA(c.c, 0.28 + 0.5 * tw);
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.r, 0, TAU);
        ctx.fill();
      }
      // 관중 실루엣 띠
      var cg = ctx.createLinearGradient(0, 190, 0, 300);
      cg.addColorStop(0, 'rgba(4,6,12,.2)');
      cg.addColorStop(1, 'rgba(4,6,12,.85)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 190, VW, 120);

      // 상대 뒤 스포트라이트
      var bg2 = ctx.createRadialGradient(240, 330, 20, 240, 350, 250);
      bg2.addColorStop(0, hexA(O.def.neon, 0.1));
      bg2.addColorStop(0.55, hexA(O.def.neon, 0.035));
      bg2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bg2;
      ctx.beginPath();
      ctx.ellipse(240, 350, 250, 230, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = hexA(O.def.neon, 0.14);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(240, 356, 196, 186, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = hexA(O.def.neon, 0.07);
      ctx.beginPath();
      ctx.ellipse(240, 356, 214, 204, 0, 0, TAU);
      ctx.stroke();

      // 아레나 네온 간판
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var sign = 'JAEU  NEON  RING';
      ctx.font = '900 10px ' + FONT;
      ctx.fillStyle = hexA(O.def.neon, 0.3 + 0.1 * Math.sin(t * 2));
      ctx.shadowColor = hexA(O.def.neon, 0.8);
      ctx.shadowBlur = 12;
      ctx.fillText(sign, 240, 396);
      ctx.shadowBlur = 0;
      ctx.restore();

      // 링 앞치마(apron) 밴드
      var ag = ctx.createLinearGradient(0, 352, 0, 440);
      ag.addColorStop(0, 'rgba(10,16,32,.9)');
      ag.addColorStop(1, 'rgba(6,9,18,.98)');
      ctx.fillStyle = ag;
      ctx.fillRect(0, 352, VW, 96);
      ctx.strokeStyle = hexA(O.def.neon, 0.22);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, 434); ctx.lineTo(VW, 434); ctx.stroke();

      // 포스트 (코너 기둥)
      [22, 458].forEach(function (px2) {
        var pg = ctx.createLinearGradient(px2 - 6, 0, px2 + 6, 0);
        pg.addColorStop(0, 'rgba(20,28,48,.2)');
        pg.addColorStop(0.5, 'rgba(60,80,120,.55)');
        pg.addColorStop(1, 'rgba(12,18,32,.2)');
        ctx.fillStyle = pg;
        ctx.fillRect(px2 - 6, 150, 12, 470);
        ctx.fillStyle = hexA(O.def.neon, 0.55);
        ctx.fillRect(px2 - 2, 150, 2, 470);
      });

      // 로프 3줄
      [236, 292, 348].forEach(function (ry, idx) {
        var col = idx === 1 ? '#ff56d1' : '#3ee7ff';
        ctx.strokeStyle = hexA(col, 0.55);
        ctx.lineWidth = 3.5;
        ctx.shadowColor = hexA(col, 0.8);
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(20, ry);
        ctx.quadraticCurveTo(240, ry + 8, 460, ry);
        ctx.stroke();
        ctx.strokeStyle = hexA(col, 0.18);
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.shadowBlur = 0;
      });

      drawFloor(t);
    }

    function drawFloor(t) {
      var fy = 424;
      var g = ctx.createLinearGradient(0, fy, 0, VH);
      g.addColorStop(0, '#0b1428');
      g.addColorStop(0.4, '#080e1c');
      g.addColorStop(1, '#04060d');
      ctx.fillStyle = g;
      ctx.fillRect(0, fy, VW, VH - fy);

      // 원근 세로선
      ctx.strokeStyle = 'rgba(62,231,255,.085)';
      ctx.lineWidth = 1;
      for (var i = -7; i <= 7; i++) {
        ctx.beginPath();
        ctx.moveTo(240 + i * 3, fy - 4);
        ctx.lineTo(240 + i * 108, VH + 30);
        ctx.stroke();
      }
      // 가로 밴드
      var y = fy, step = 7;
      for (var j = 0; j < 10; j++) {
        y += step; step *= 1.38;
        if (y > VH) break;
        ctx.strokeStyle = 'rgba(62,231,255,' + (0.13 - j * 0.009) + ')';
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VW, y); ctx.stroke();
      }
      // 매트 글로우
      var mg = ctx.createRadialGradient(240, 600, 10, 240, 600, 300);
      mg.addColorStop(0, 'rgba(62,231,255,.09)');
      mg.addColorStop(0.6, 'rgba(255,86,209,.04)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(0, fy, VW, VH - fy);

      // 상대 그림자
      ctx.save();
      ctx.globalAlpha = 0.5;
      var shg = ctx.createRadialGradient(240, GY + 6, 4, 240, GY + 6, 92);
      shg.addColorStop(0, 'rgba(0,0,0,.75)');
      shg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shg;
      ctx.beginPath();
      ctx.ellipse(240, GY + 6, 92, 20, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    /* ---------------- 상대 복서 ---------------- */
    function foePose(t) {
      var s = O.state;
      var bob = Math.sin(O.bobT * 2.3) * 3.2;
      var sway = Math.sin(O.bobT * 1.35) * 3.4;
      var p = {
        rot: 0, tx: sway, ty: bob, headRot: 0, gloveSc: 1,
        gA: { x: 42, y: -296 },   // 상대의 왼손 (우리 화면 오른쪽)
        gB: { x: -42, y: -296 },  // 상대의 오른손
        crouch: 0, arms: 1, ko: 0
      };
      var a = O.atk || O.lastAtk || ATK.jab;
      var prog = O.state === 'windup' ? (1 - clamp(O.tel / (O.telMax || 1), 0, 1)) : 0;
      // 공격하는 손: 회피 방향의 반대쪽에서 날아온다
      var atkSide = (O.dir === -1) ? 1 : -1;   // 1 = 화면 오른쪽 = 상대 왼손
      if (s === 'windup' || s === 'strike' || s === 'whiff' || s === 'feint' || s === 'guardRecoil') {
        if (a.id === 'jab') {
          var tgt = atkSide > 0 ? p.gA : p.gB;
          tgt.x = atkSide * (58 + prog * 14);
          tgt.y = -300 - prog * 12;
          p.rot = atkSide * 0.05 * prog;
          p.ty = bob + prog * 2;
        } else if (a.id === 'hook') {
          var tgt2 = atkSide > 0 ? p.gA : p.gB;
          tgt2.x = atkSide * (70 + prog * 34);
          tgt2.y = -268 + prog * 20;
          p.rot = -atkSide * 0.13 * prog;
          p.ty = bob + 3 * prog;
        } else if (a.id === 'upper') {
          var tgt3 = atkSide > 0 ? p.gA : p.gB;
          tgt3.x = atkSide * (40 + prog * 6);
          tgt3.y = -232 + prog * 26;
          p.crouch = prog * 16;
          p.ty = bob + p.crouch;
          p.rot = 0.04 * atkSide * prog;
        } else {
          // 가드 브레이크 — 양손을 크게 뒤로
          p.gA.x = 42 + prog * 44; p.gA.y = -282 - prog * 10;
          p.gB.x = -42 - prog * 44; p.gB.y = -282 - prog * 10;
          p.rot = 0;
          p.ty = bob - prog * 6;
          p.crouch = -prog * 6;
        }
      }
      if (s === 'strike') {
        var k = clamp(O.stateT / 0.55, 0, 1);
        var ext = Math.sin((1 - k) * Math.PI);
        var tgt4 = atkSide > 0 ? p.gA : p.gB;
        if (a.id === 'hook') {
          tgt4.x = atkSide * 70 - atkSide * 110 * ext;
          tgt4.y = -290 - 24 * ext;
          p.rot = -atkSide * 0.16 * ext;
        } else if (a.id === 'upper') {
          tgt4.x = atkSide * 30;
          tgt4.y = -318 - 10 * ext;
          p.ty = bob + 8 * ext;
        } else {
          tgt4.x = atkSide * 22;
          tgt4.y = -306 - 16 * ext;
          p.ty = bob + 6 * ext;
          p.rot = atkSide * 0.06 * ext;
        }
        p.gloveSc = 1 + ext * 0.55;
      }
      if (s === 'whiff') {
        var k2 = clamp(O.stateT / 0.5, 0, 1);
        var ext2 = Math.sin((1 - k2) * Math.PI);
        var tgt5 = atkSide > 0 ? p.gA : p.gB;
        tgt5.x = atkSide * 70 - atkSide * 130 * ext2;
        tgt5.y = -286 - 22 * ext2;
        p.rot = -atkSide * 0.2 * ext2;
        p.gloveSc = 1 + ext2 * 0.4;
      }
      if (s === 'guardRecoil') {
        var k3 = clamp(O.stateT / 0.72, 0, 1);
        p.rot = 0.12 * k3;
        p.ty = bob + 6 * k3;
        p.gA.y = -310; p.gB.y = -310;
        p.gA.x = 26; p.gB.x = -26;
      }
      if (s === 'stagger' || s === 'open') {
        var k4 = s === 'open' ? 0.55 : clamp(O.stateT / 0.85, 0, 1);
        p.rot = -0.16 * (0.4 + 0.6 * k4);
        p.ty = bob + 12 * k4;
        p.gA.x = 58; p.gA.y = -236;
        p.gB.x = -58; p.gB.y = -236;
        p.headRot = 0.18 * k4;
        p.arms = 0.6;
      }
      if (s === 'hurt') { /* 없음 */ }
      if (s === 'feint') {
        var k5 = clamp(O.stateT / 0.5, 0, 1);
        p.rot = 0.07 * Math.sin((1 - k5) * 12);
      }
      if (s === 'down') {
        var dk = clamp(O.downT * 1.6, 0, 1);
        p.ko = easeOut(dk);
        p.rot = -0.9 * p.ko;
        p.ty = bob + 26 * p.ko;
        p.gA.y = -240 + 40 * p.ko; p.gB.y = -240 + 40 * p.ko;
        p.gA.x = 60 + 30 * p.ko; p.gB.x = -60 - 30 * p.ko;
      }
      return p;
    }

    function drawFoe(t) {
      var p = foePose(t);
      var def = O.def;
      ctx.save();
      ctx.translate(240, GY);
      ctx.scale(O.scale, O.scale);
      ctx.translate(p.tx, p.ty);
      ctx.rotate(p.rot);

      // 텔레그래프 경고 실루엣
      if (O.state === 'windup' && O.atk) {
        var warn = O.atk.warn;
        var prog = 1 - clamp(O.tel / (O.telMax || 1), 0, 1);
        var pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 9));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (0.16 + 0.24 * prog) * pulse;
        ctx.shadowColor = warn;
        ctx.shadowBlur = 46;
        ctx.strokeStyle = warn;
        ctx.lineWidth = 7;
        torsoPath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -356, 34, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      drawFigureBody(p, 1, null);

      ctx.restore();

      // 피격 플래시
      if (O.flashT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = O.flashT * 2.2;
        ctx.fillStyle = 'rgba(255,230,200,.5)';
        ctx.beginPath();
        ctx.ellipse(240, 380, 90, 170, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function torsoPath() {
      ctx.beginPath();
      ctx.moveTo(-56, -300);
      ctx.quadraticCurveTo(-64, -246, -42, -196);
      ctx.lineTo(-32, -164);
      ctx.lineTo(32, -164);
      ctx.lineTo(42, -196);
      ctx.quadraticCurveTo(64, -246, 56, -300);
      ctx.closePath();
    }

    function drawFigureBody(p, alpha, tint) {
      var def = O.def;
      var neon = tint || def.neon;
      var gloveC = tint || def.glove;
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;

      // 다리
      ctx.lineCap = 'round';
      ctx.strokeStyle = hexA(neon, 0.16);
      ctx.lineWidth = 30;
      ctx.beginPath();
      ctx.moveTo(-20, -160); ctx.lineTo(-27, -84); ctx.lineTo(-31, -14);
      ctx.moveTo(20, -160); ctx.lineTo(27, -84); ctx.lineTo(31, -14);
      ctx.stroke();
      var lgx = ctx.createLinearGradient(0, -170, 0, 0);
      lgx.addColorStop(0, hexA(def.body, 1));
      lgx.addColorStop(1, 'rgba(6,10,18,.98)');
      ctx.strokeStyle = lgx;
      ctx.lineWidth = 25;
      ctx.beginPath();
      ctx.moveTo(-20, -160); ctx.lineTo(-27, -84); ctx.lineTo(-31, -14);
      ctx.moveTo(20, -160); ctx.lineTo(27, -84); ctx.lineTo(31, -14);
      ctx.stroke();
      ctx.strokeStyle = hexA(neon, 0.55);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-21, -150); ctx.lineTo(-28, -84); ctx.lineTo(-32, -16);
      ctx.moveTo(21, -150); ctx.lineTo(28, -84); ctx.lineTo(32, -16);
      ctx.stroke();
      // 무릎 패드
      ctx.fillStyle = hexA(neon, 0.22);
      ctx.beginPath(); ctx.ellipse(-27, -84, 15, 9, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(27, -84, 15, 9, 0, 0, TAU); ctx.fill();
      // 신발
      ctx.fillStyle = 'rgba(10,16,28,.98)';
      ctx.beginPath(); ctx.ellipse(-33, -8, 19, 10, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(33, -8, 19, 10, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = hexA(neon, 0.9);
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(-33, -8, 19, 10, 0, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(33, -8, 19, 10, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = hexA(neon, 0.5);
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-48, 1); ctx.lineTo(-18, 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(18, 1); ctx.lineTo(48, 1); ctx.stroke();

      // 몸통
      torsoPath();
      var tg = ctx.createLinearGradient(0, -320, 0, -164);
      tg.addColorStop(0, hexA(def.body, 0.98));
      tg.addColorStop(1, 'rgba(6,10,18,.98)');
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.strokeStyle = hexA(neon, 0.85);
      ctx.lineWidth = 2.4;
      ctx.shadowColor = hexA(neon, 0.8);
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 가슴 네온 라인
      ctx.strokeStyle = hexA(neon, 0.55);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-30, -290); ctx.lineTo(0, -258); ctx.lineTo(30, -290);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -258); ctx.lineTo(0, -200);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-24, -228); ctx.lineTo(24, -228);
      ctx.stroke();

      // 트렁크
      ctx.beginPath();
      ctx.moveTo(-33, -168);
      ctx.lineTo(33, -168);
      ctx.lineTo(38, -118);
      ctx.lineTo(4, -118);
      ctx.lineTo(0, -150);
      ctx.lineTo(-4, -118);
      ctx.lineTo(-38, -118);
      ctx.closePath();
      ctx.fillStyle = hexA(neon, 0.3);
      ctx.fill();
      ctx.strokeStyle = hexA(neon, 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();
      // 벨트
      ctx.fillStyle = hexA(gloveC, 0.85);
      ctx.fillRect(-33, -172, 66, 6);

      // 목
      ctx.fillStyle = 'rgba(10,14,24,.95)';
      ctx.fillRect(-9, -330, 18, 20);

      // 머리
      ctx.save();
      ctx.translate(0, -358);
      ctx.rotate(p.headRot || 0);
      var hg = ctx.createRadialGradient(-8, -12, 4, 0, 0, 40);
      hg.addColorStop(0, hexA(def.body, 1));
      hg.addColorStop(1, 'rgba(6,9,16,.98)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 27, 32, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = hexA(neon, 0.9);
      ctx.lineWidth = 2.2;
      ctx.shadowColor = hexA(neon, 0.85);
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.shadowBlur = 0;
      // 헤드기어
      ctx.strokeStyle = hexA(gloveC, 0.75);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -4, 27, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      // 눈
      var eyeGlow = O.state === 'open' ? 1 : 0.65;
      ctx.fillStyle = O.state === 'open' ? hexA(C.gold, eyeGlow) : hexA(neon, eyeGlow);
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.ellipse(-9, 2, 5.2, 3.4, -0.1, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(9, 2, 5.2, 3.4, 0.1, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      // 마우스가드
      ctx.fillStyle = hexA(gloveC, 0.5);
      ctx.beginPath(); ctx.ellipse(0, 17, 8, 4, 0, 0, TAU); ctx.fill();
      ctx.restore();

      // 팔 + 글러브
      var arms = [
        { g: p.gA, side: 1 },
        { g: p.gB, side: -1 }
      ];
      for (var i = 0; i < 2; i++) {
        var arm = arms[i];
        var sx = arm.side * 52, sy = -300;
        var ex = (arm.g.x + sx) * 0.5 + arm.side * 14;
        var ey = (arm.g.y + sy) * 0.5 + 10;
        ctx.strokeStyle = hexA(neon, 0.13);
        ctx.lineWidth = 20;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(ex, ey, arm.g.x, arm.g.y);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(9,14,24,.97)';
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(ex, ey, arm.g.x, arm.g.y);
        ctx.stroke();
        ctx.strokeStyle = hexA(neon, 0.6);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sx, sy + 6);
        ctx.quadraticCurveTo(ex, ey + 6, arm.g.x, arm.g.y + 6);
        ctx.stroke();
      }
      for (var j = 0; j < 2; j++) {
        var g2 = arms[j].g;
        drawGlove(g2.x, g2.y, 19 * (p.gloveSc || 1), arms[j].side * 0.12, gloveC, gloveC, alpha, true);
      }

      // 챔피언 벨트
      if (O.boss) {
        ctx.save();
        ctx.translate(0, -166);
        ctx.fillStyle = hexA(C.gold, 0.9);
        ctx.shadowColor = hexA(C.gold, 0.9);
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.ellipse(0, 0, 20, 9, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#2a1c04';
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 4.5, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawGlove(x, y, r, rot, c1, c2, alpha, laces, inner) {
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.translate(x, y);
      ctx.rotate(rot || 0);

      // 커프(손목)
      ctx.fillStyle = '#0b1422';
      ctx.beginPath();
      ctx.moveTo(-r * 0.52, r * 0.62);
      ctx.lineTo(r * 0.52, r * 0.62);
      ctx.lineTo(r * 0.68, r * 1.7);
      ctx.lineTo(-r * 0.68, r * 1.7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hexA(c2, 0.5);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // 손목 밴드 + 끈
      ctx.fillStyle = hexA(c1, 0.85);
      ctx.fillRect(-r * 0.56, r * 0.68, r * 1.12, r * 0.13);
      if (laces) {
        ctx.strokeStyle = hexA(c2, 0.35);
        ctx.lineWidth = 1;
        for (var li = 0; li < 3; li++) {
          ctx.beginPath();
          ctx.moveTo(-r * 0.3, r * (0.95 + li * 0.16));
          ctx.lineTo(r * 0.3, r * (0.9 + li * 0.16));
          ctx.stroke();
        }
      }

      // 엄지 (안쪽으로 튀어나온 부분)
      var th = (inner || 1) * 0.66;
      var tg = ctx.createLinearGradient(th * r, -r * 0.2, th * r * 0.2, r * 0.7);
      tg.addColorStop(0, mix(c1, '#05090f', 0.58));
      tg.addColorStop(1, mix(c1, '#05090f', 0.9));
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.ellipse(th * r, r * 0.16, r * 0.34, r * 0.5, (inner || 1) * 0.3, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = hexA(c2, 0.85);
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // 주먹 본체
      var g = ctx.createRadialGradient(-r * 0.3, -r * 0.5, r * 0.05, 0, 0, r * 1.16);
      g.addColorStop(0, mix(c1, '#0a1620', 0.42));
      g.addColorStop(0.5, mix(c1, '#05090f', 0.74));
      g.addColorStop(1, mix(c1, '#05090f', 0.9));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, r * 0.1);
      ctx.quadraticCurveTo(-r * 0.94, -r * 0.82, -r * 0.2, -r * 0.98);
      ctx.quadraticCurveTo(r * 0.72, -r * 1.02, r * 0.88, -r * 0.2);
      ctx.quadraticCurveTo(r * 0.96, r * 0.62, r * 0.3, r * 0.92);
      ctx.quadraticCurveTo(-r * 0.55, r * 1.1, -r * 0.9, r * 0.1);
      ctx.closePath();
      ctx.fill();

      // 너클 라인
      ctx.strokeStyle = hexA(c2, 0.45);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, -r * 0.3);
      ctx.quadraticCurveTo(0, -r * 0.52, r * 0.58, -r * 0.26);
      ctx.stroke();
      ctx.strokeStyle = hexA(c2, 0.2);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, r * 0.16);
      ctx.quadraticCurveTo(0, r * 0.03, r * 0.52, r * 0.2);
      ctx.stroke();
      // 하이라이트
      ctx.strokeStyle = 'rgba(220,250,255,.16)';
      ctx.lineWidth = r * 0.06;
      ctx.beginPath();
      ctx.arc(-r * 0.05, -r * 0.02, r * 0.68, -2.55, -1.42);
      ctx.stroke();
      // 네온 림
      ctx.strokeStyle = c2;
      ctx.lineWidth = 3;
      ctx.shadowColor = c2;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, r * 0.1);
      ctx.quadraticCurveTo(-r * 0.94, -r * 0.82, -r * 0.2, -r * 0.98);
      ctx.quadraticCurveTo(r * 0.72, -r * 1.02, r * 0.88, -r * 0.2);
      ctx.quadraticCurveTo(r * 0.96, r * 0.62, r * 0.3, r * 0.92);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    /* ---------------- 플레이어 글러브 (1인칭) ---------------- */
    var guardLerp = 0;
    function drawForearm(x2, y2, x1, y1, w2, w1, col) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x1 - w1, y1);
      ctx.lineTo(x2 - w2, y2);
      ctx.lineTo(x2 + w2, y2);
      ctx.lineTo(x1 + w1, y1);
      ctx.closePath();
      var g = ctx.createLinearGradient(x2, y2, x1, y1);
      g.addColorStop(0, 'rgba(12,20,34,.98)');
      g.addColorStop(1, 'rgba(4,7,13,.99)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = hexA(col, 0.5);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    function drawGloves(t) {
      var target = P.guard ? 1 : 0;
      guardLerp = lerp(guardLerp, target, 0.22);
      var bob = Math.sin(t * 2.1) * 4;
      var lean = P.lean;
      var baseY = 800 + bob - Math.abs(lean) * 8;
      var lx = 104 - lean * 34, rx = 376 - lean * 34;
      var ly = baseY, ry = baseY;
      var lr = 52, rr = 52;
      var lrot = 0.16, rrot = -0.16;
      if (guardLerp > 0.01) {
        lx = lerp(lx, 198, guardLerp);
        rx = lerp(rx, 282, guardLerp);
        ly = lerp(ly, baseY - 96, guardLerp);
        ry = lerp(ry, baseY - 96, guardLerp);
        lr = lerp(lr, 43, guardLerp);
        rr = lerp(rr, 43, guardLerp);
        lrot = lerp(lrot, -0.1, guardLerp);
        rrot = lerp(rrot, 0.1, guardLerp);
      }
      // 펀치 애니메이션
      var k = P.punchT > 0 ? clamp(1 - P.punchT / 0.28, 0, 1) : -1;
      var out = 0;
      if (k >= 0) out = k < 0.42 ? easeOut(k / 0.42) : 1 - easeIn((k - 0.42) / 0.58);
      var punchLeft = P.punchSide < 0;
      var tx = 240 + P.punchSide * 26, ty = 336;

      // 잔상
      for (var i = 0; i < trails.length; i++) {
        var tr = trails[i];
        var a = (1 - tr.life / 0.32) * 0.26;
        if (a <= 0) continue;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = tr.c;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r * 0.82, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      if (out > 0.02) {
        if (punchLeft) {
          lx = lerp(lx, tx, out); ly = lerp(ly, ty, out); lr = lerp(lr, 24, out);
        } else {
          rx = lerp(rx, tx, out); ry = lerp(ry, ty, out); rr = lerp(rr, 24, out);
        }
        trails.push({
          x: punchLeft ? lx : rx, y: punchLeft ? ly : ry,
          r: punchLeft ? lr : rr, life: 0,
          c: G.counterT > 0 ? C.gold : C.cyan
        });
      }

      var pc = G.counterT > 0 || G.rushT > 0 ? C.gold : C.cyan;
      var pc2 = G.counterT > 0 || G.rushT > 0 ? '#fff4cf' : '#9defff';

      // 바닥 그림자
      ctx.save();
      var sg = ctx.createRadialGradient(240, VH - 10, 20, 240, VH - 10, 250);
      sg.addColorStop(0, 'rgba(0,0,0,.55)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, VH - 150, VW, 150);
      ctx.restore();

      if (out < 0.85) {
        drawForearm(lx, ly + lr * 0.55, 42 + lx * 0.18, VH + 60, 30 * (1 - out * 0.7), 44, pc);
        drawForearm(rx, ry + rr * 0.55, 438 - (480 - rx) * 0.18, VH + 60, 30 * (1 - out * 0.7), 44, pc);
      }
      drawGlove(lx, ly, lr, lrot, pc, pc2, 1, out < 0.5, 1);
      drawGlove(rx, ry, rr, rrot, pc, pc2, 1, out < 0.5, -1);

      // 카운터 찬스: 글러브에 황금 오라
      if (G.counterT > 0 || G.rushT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var oa = 0.16 + 0.1 * Math.sin(t * 12);
        var og = ctx.createRadialGradient(240, 800, 30, 240, 800, 300);
        og.addColorStop(0, 'rgba(255,209,102,' + oa + ')');
        og.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = og;
        ctx.fillRect(0, 560, VW, 300);
        ctx.restore();
      }
    }

    /* ---------------- 이펙트 ---------------- */
    function drawFX() {
      var i, e;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < parts.length; i++) {
        e = parts[i];
        var a = 1 - e.life / e.max;
        ctx.globalAlpha = a;
        ctx.fillStyle = e.c;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r * (0.4 + a), 0, TAU);
        ctx.fill();
      }
      for (i = 0; i < rings.length; i++) {
        e = rings[i];
        var k = e.t / e.dur;
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = e.c;
        ctx.lineWidth = e.w * (1 - k * 0.7);
        ctx.beginPath();
        ctx.arc(e.x, e.y, lerp(e.r0, e.r1, easeOut(k)), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      for (i = 0; i < texts.length; i++) {
        e = texts[i];
        var al = e.t < 0.15 ? e.t / 0.15 : clamp(1 - (e.t - 0.15) / (e.dur - 0.15), 0, 1);
        ctx.save();
        ctx.globalAlpha = al;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 ' + e.s + 'px ' + FONT;
        ctx.fillStyle = e.c;
        ctx.shadowColor = e.c;
        ctx.shadowBlur = 16;
        ctx.fillText(e.txt, e.x, e.y);
        ctx.restore();
      }
    }

    /* ---------------- HUD ---------------- */
    function bar(x, y, w, h, pct, c1, c2, glow) {
      ctx.save();
      ctx.fillStyle = 'rgba(6,10,20,.72)';
      roundRect(x, y, w, h, h / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(140,180,255,.2)';
      ctx.lineWidth = 1;
      roundRect(x, y, w, h, h / 2);
      ctx.stroke();
      var ww = Math.max(0, w - 2) * clamp(pct, 0, 1);
      if (ww > 1) {
        var g = ctx.createLinearGradient(x, y, x + w, y);
        g.addColorStop(0, c1);
        g.addColorStop(1, c2);
        ctx.fillStyle = g;
        if (glow) { ctx.shadowColor = c2; ctx.shadowBlur = 12; }
        roundRect(x + 1, y + 1, ww, h - 2, (h - 2) / 2);
        ctx.fill();
      }
      ctx.restore();
    }
    function roundRect(x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.arcTo(x + w, y, x + w, y + r, r);
      ctx.lineTo(x + w, y + h - r);
      ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
      ctx.lineTo(x + r, y + h);
      ctx.arcTo(x, y + h, x, y + h - r, r);
      ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r);
      ctx.closePath();
    }

    function drawHud(t) {
      ctx.save();
      ctx.textBaseline = 'middle';

      // 라운드
      ctx.textAlign = 'left';
      ctx.font = '900 15px ' + FONT;
      ctx.fillStyle = C.ink;
      ctx.fillText('ROUND ' + Math.max(1, G.round), 18, 22);
      if (O.boss) {
        ctx.font = '900 8.5px ' + FONT;
        ctx.fillStyle = C.gold;
        ctx.fillText('👑 CHAMPION', 18, 38);
      } else {
        ctx.font = '800 8.5px ' + FONT;
        ctx.fillStyle = C.mute;
        ctx.fillText(O.def.tag || '', 18, 38);
      }

      // 점수
      ctx.textAlign = 'right';
      ctx.font = '900 15px ' + FONT;
      ctx.fillStyle = C.gold;
      ctx.fillText(U.num(G.score), VW - 18, 22);
      ctx.font = '800 8.5px ' + FONT;
      ctx.fillStyle = C.mute;
      ctx.fillText('BEST ' + U.num(Math.max(G.best, store.best)), VW - 18, 38);

      // 상대 이름 + HP
      ctx.textAlign = 'center';
      ctx.font = '900 11.5px ' + FONT;
      ctx.fillStyle = hexA(O.def.neon, 0.95);
      ctx.shadowColor = hexA(O.def.neon, 0.8);
      ctx.shadowBlur = 10;
      ctx.fillText(O.def.name.toUpperCase(), 240, 50);
      ctx.shadowBlur = 0;
      var hpPct = O.hp / O.hpMax;
      bar(58, 58, 364, 9, hpPct, hexA(O.def.neon, 0.4), O.def.neon, true);
      // HP 눈금
      ctx.strokeStyle = 'rgba(0,0,0,.55)';
      ctx.lineWidth = 1;
      for (var i = 1; i < 10; i++) {
        var bx = 58 + 364 * (i / 10);
        ctx.beginPath(); ctx.moveTo(bx, 58); ctx.lineTo(bx, 67); ctx.stroke();
      }

      // 콤보
      if (G.combo > 1) {
        var ck = clamp(G.comboT / 2.4, 0, 1);
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.65 * ck;
        ctx.textAlign = 'right';
        ctx.font = '900 22px ' + FONT;
        ctx.fillStyle = C.gold;
        ctx.shadowColor = C.gold;
        ctx.shadowBlur = 16;
        ctx.fillText(G.combo + ' HIT', 462, 640 - (1 - ck) * 14);
        ctx.restore();
      }

      // STUN 게이지
      var stunPct = G.rushT > 0 ? clamp(G.rushT / 3, 0, 1) : G.stun;
      ctx.textAlign = 'left';
      ctx.font = '900 8px ' + FONT;
      ctx.fillStyle = G.rushT > 0 ? C.gold : '#c0a35e';
      ctx.fillText(G.rushT > 0 ? '⚡ RUSH' : 'STUN', 124, 663);
      bar(154, 659, 202, 8, stunPct, 'rgba(255,209,102,.35)', G.rushT > 0 ? '#fff0b8' : C.gold, true);

      // HP / STA
      ctx.textAlign = 'left';
      ctx.font = '900 8px ' + FONT;
      ctx.fillStyle = C.mute;
      ctx.fillText('HP', 30, 690);
      bar(52, 684, 376, 11, P.hp / P_HP_MAX, 'rgba(255,90,120,.3)', P.hp < 30 ? '#ff3b5c' : '#ff6b8a', true);
      ctx.fillStyle = C.mute;
      ctx.fillText('STA', 24, 706);
      bar(52, 702, 376, 4, P.sta / STA_MAX, 'rgba(90,255,220,.3)', '#5affc8', false);

      ctx.restore();
    }

    /* ---------------- 텔레그래프 / 경고 ---------------- */
    function drawTell(t) {
      if (O.state === 'windup' && O.atk) {
        var a = O.atk;
        var p = 1 - clamp(O.tel / (O.telMax || 1), 0, 1);
        var justFrom = 1 - JUST_WIN / (O.telMax || 1);
        var inJust = p >= justFrom;
        var c = inJust ? C.gold : a.warn;
        var cx = 240, cy = 124;
        var w = 226, h = 62;
        ctx.save();
        // 카드
        ctx.fillStyle = 'rgba(6,8,18,.82)';
        roundRect(cx - w / 2, cy - h / 2, w, h, 14);
        ctx.fill();
        ctx.strokeStyle = hexA(c, inJust ? 0.95 : 0.5);
        ctx.lineWidth = inJust ? 2.4 : 1.6;
        if (inJust) { ctx.shadowColor = c; ctx.shadowBlur = 22; }
        roundRect(cx - w / 2, cy - h / 2, w, h, 14);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // 타이머 링
        var rx = cx - 82, ry = cy, rr = 19;
        ctx.beginPath();
        ctx.arc(rx, ry, rr, 0, TAU);
        ctx.strokeStyle = 'rgba(255,255,255,.12)';
        ctx.lineWidth = 3;
        ctx.stroke();
        // JUST 구간
        ctx.beginPath();
        ctx.arc(rx, ry, rr, -Math.PI / 2 + justFrom * TAU, -Math.PI / 2 + TAU);
        ctx.strokeStyle = hexA(C.gold, inJust ? 1 : 0.55);
        ctx.lineWidth = 3;
        ctx.stroke();
        // 진행
        ctx.beginPath();
        ctx.arc(rx, ry, rr, -Math.PI / 2, -Math.PI / 2 + p * TAU);
        ctx.strokeStyle = c;
        ctx.lineWidth = 3.6;
        if (inJust) { ctx.shadowColor = c; ctx.shadowBlur = 14; }
        ctx.stroke();
        ctx.shadowBlur = 0;

        // 방향 글리프
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 16px ' + FONT;
        ctx.fillStyle = c;
        var glyph = a.need === 'guard' ? '🛡' : (a.need === 'any' ? '◀▶' : (O.dir < 0 ? '◀' : '▶'));
        ctx.font = '900 ' + (a.need === 'any' ? 12 : 17) + 'px ' + FONT;
        ctx.fillText(glyph, rx, ry + 1);

        // 공격 이름
        ctx.textAlign = 'left';
        ctx.font = '900 15px ' + FONT;
        ctx.fillStyle = c;
        ctx.fillText(a.label, cx - 54, cy - 9);
        ctx.font = '800 8.5px ' + FONT;
        ctx.fillStyle = C.dim;
        var howto = a.need === 'guard' ? '🛡 가드로 받아내기' : (a.need === 'any' ? '좌·우 아무 쪽으로 회피' : (O.dir < 0 ? '◀ 좌회피로 흘리기' : '▶ 우회피로 흘리기'));
        if (a.id === 'gbreak') howto = (O.dir < 0 ? '◀ 좌회피 필수' : '▶ 우회피 필수') + ' · 가드 금지';
        ctx.fillText(howto, cx - 54, cy + 8);
        ctx.font = '900 7.5px ' + FONT;
        ctx.fillStyle = inJust ? C.gold : 'rgba(255,255,255,.35)';
        ctx.fillText(inJust ? 'NOW!' : a.en, cx + 74, cy + 8);
        ctx.restore();

        // 화면 가장자리 경고
        ctx.save();
        var edge = inJust ? 0.3 : 0.16 + 0.1 * Math.abs(Math.sin(t * 8));
        var eg = ctx.createRadialGradient(240, 400, 220, 240, 400, 520);
        eg.addColorStop(0, 'rgba(0,0,0,0)');
        eg.addColorStop(1, hexA(a.warn, edge));
        ctx.fillStyle = eg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      // 카운터 찬스
      if (G.counterT > 0) {
        var ck = G.counterT / COUNTER_WIN;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var hy = 212;
        ctx.strokeStyle = hexA(C.gold, 0.5 + 0.5 * Math.sin(t * 12));
        ctx.lineWidth = 4;
        ctx.shadowColor = C.gold; ctx.shadowBlur = 24;
        ctx.beginPath();
        ctx.arc(240, hy, 46 + (1 - ck) * 14, 0, TAU);
        ctx.stroke();
        ctx.font = '900 19px ' + FONT;
        ctx.fillStyle = C.gold;
        ctx.fillText('⚡ COUNTER!', 240, hy - 92);
        ctx.shadowBlur = 0;
        ctx.font = '900 12px ' + FONT;
        ctx.fillStyle = '#fff0c0';
        ctx.fillText('지금 펀치! (2.5× 크리티컬)', 240, hy - 70);
        // 남은 시간 링
        ctx.beginPath();
        ctx.arc(240, hy, 40, -Math.PI / 2, -Math.PI / 2 + ck * TAU);
        ctx.strokeStyle = hexA(C.gold, 0.9);
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      // RUSH 연출
      if (G.rushT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var rk = G.rushT / 3;
        for (var i = 0; i < 16; i++) {
          var a2 = i / 16 * TAU + t * 3;
          var len = 120 + (i % 4) * 40;
          var r0 = 150;
          ctx.strokeStyle = hexA(C.gold, 0.12 * rk);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(240 + Math.cos(a2) * r0, 380 + Math.sin(a2) * r0 * 0.8);
          ctx.lineTo(240 + Math.cos(a2) * (r0 + len), 380 + Math.sin(a2) * (r0 + len) * 0.8);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawBanner(t) {
      if (G.phase === 'ko' || G.phase === 'clear') {
        var kk = G.phase === 'ko' ? clamp(1 - G.koT / 2, 0, 1) : 1;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.translate(240, 320);
        ctx.rotate(-0.08);
        var sc = 1 + Math.sin(clamp(kk * 3, 0, 1) * Math.PI) * 0.18;
        ctx.scale(sc, sc);
        ctx.font = '900 68px ' + FONT;
        ctx.fillStyle = C.gold;
        ctx.shadowColor = 'rgba(255,209,102,.95)';
        ctx.shadowBlur = 40;
        ctx.globalAlpha = clamp(kk * 2.2, 0, 1);
        ctx.fillText('K.O.', 0, 0);
        ctx.restore();
      }
      if (G.phase === 'over') {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = clamp((1.25 - G.overDelay) * 1.6, 0, 1);
        ctx.font = '900 46px ' + FONT;
        ctx.fillStyle = C.red;
        ctx.shadowColor = 'rgba(255,59,92,.9)';
        ctx.shadowBlur = 34;
        ctx.fillText('DOWN', 240, 320);
        ctx.restore();
      }
      if (G.bannerT > 0 && G.bannerText) {
        var a = clamp(G.bannerT / 0.35, 0, 1) * clamp((1.55 - G.bannerT) / 0.18, 0, 1);
        var kind = G.bannerKind;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var col = kind === 'boss' ? C.red : (kind === 'rush' ? C.gold : (kind === 'clear' ? C.mint : C.ink));
        var yy = kind === 'rush' ? 196 : 178;
        var pop = 1 + Math.sin(clamp((1.55 - G.bannerT) / 0.25, 0, 1) * Math.PI) * 0.1;
        ctx.translate(240, yy);
        ctx.scale(pop, pop);
        ctx.font = '900 31px ' + FONT;
        ctx.fillStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = 30;
        ctx.fillText(G.bannerText, 0, 0);
        ctx.font = '900 11px ' + FONT;
        ctx.fillStyle = 'rgba(255,255,255,.78)';
        ctx.shadowBlur = 0;
        ctx.fillText(G.bannerSub, 0, 26);
        ctx.restore();
      }
    }

    function drawVignette() {
      var g = ctx.createRadialGradient(240, 400, 190, 240, 400, 560);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,.66)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);
    }

    function drawScreenFX() {
      if (G.redFlash > 0) {
        ctx.fillStyle = 'rgba(255,40,70,' + (0.16 * G.redFlash) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (G.goldFlash > 0) {
        ctx.fillStyle = 'rgba(255,210,110,' + (0.22 * G.goldFlash) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (G.flash > 0) {
        ctx.fillStyle = 'rgba(220,245,255,' + (0.35 * G.flash) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (G.counterT > 0) {
        var g = ctx.createLinearGradient(0, 0, 0, VH);
        g.addColorStop(0, 'rgba(255,190,80,.12)');
        g.addColorStop(0.5, 'rgba(255,190,80,0)');
        g.addColorStop(1, 'rgba(255,190,80,.12)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, VW, VH);
      }
      if (G.paused) {
        ctx.fillStyle = 'rgba(3,5,12,.55)';
        ctx.fillRect(0, 0, VW, VH);
      }
    }

    function drawRails() {
      ctx.fillStyle = '#03040a';
      ctx.fillRect(0, 0, CSSW, CSSH);
      var i;
      var gg = ctx.createLinearGradient(0, 0, 0, CSSH);
      gg.addColorStop(0, 'rgba(20,10,34,.55)');
      gg.addColorStop(0.5, 'rgba(6,10,20,.2)');
      gg.addColorStop(1, 'rgba(12,4,20,.6)');
      ctx.fillStyle = gg;
      ctx.fillRect(0, 0, CSSW, CSSH);
      ctx.strokeStyle = 'rgba(62,231,255,.05)';
      ctx.lineWidth = 1;
      for (i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(0, CSSH * (i / 8));
        ctx.lineTo(CSSW, CSSH * (i / 8));
        ctx.stroke();
      }
      // 좌우 세로 네온 레일
      var lw0 = Math.max(0, OX);
      if (lw0 > 8) {
        ctx.strokeStyle = 'rgba(255,86,209,.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(OX - 3, 0); ctx.lineTo(OX - 3, CSSH); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(CSSW - OX + 3, 0); ctx.lineTo(CSSW - OX + 3, CSSH); ctx.stroke();
        ctx.strokeStyle = 'rgba(62,231,255,.12)';
        ctx.beginPath(); ctx.moveTo(OX - 18, 0); ctx.lineTo(OX - 18, CSSH); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(CSSW - OX + 18, 0); ctx.lineTo(CSSW - OX + 18, CSSH); ctx.stroke();
      }
      var lw = Math.max(0, OX);
      if (lw > 4) {
        var g1 = ctx.createLinearGradient(0, 0, lw, 0);
        g1.addColorStop(0, 'rgba(255,86,209,.05)');
        g1.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g1;
        ctx.fillRect(0, 0, lw, CSSH);
        var g2 = ctx.createLinearGradient(CSSW, 0, CSSW - lw, 0);
        g2.addColorStop(0, 'rgba(62,231,255,.05)');
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g2;
        ctx.fillRect(CSSW - lw, 0, lw, CSSH);
      }
    }

    function draw() {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, CSSW, CSSH);
      drawRails();

      ctx.save();
      ctx.translate(OX, OY);
      ctx.scale(SC, SC);
      ctx.beginPath();
      ctx.rect(0, 0, VW, VH);
      ctx.clip();

      var sx = 0, sy = 0;
      if (G.shakeT > 0) {
        var k = G.shakeT / G.shakeDur;
        sx = (Math.random() * 2 - 1) * G.shakeMag * k;
        sy = (Math.random() * 2 - 1) * G.shakeMag * k * 0.7;
      }
      ctx.save();
      ctx.translate(sx, sy);
      if (Math.abs(G.zoom - 1) > 0.001) {
        ctx.translate(VW / 2, VH * 0.62);
        ctx.scale(G.zoom, G.zoom);
        ctx.translate(-VW / 2, -VH * 0.62);
      }
      ctx.translate(-P.lean * 18, 0);

      var t = G.t;
      drawArena(t);
      drawFoe(t);
      drawGloves(t);
      drawFX();
      ctx.restore();

      drawVignette();
      drawHud(t);
      drawTell(t);
      drawBanner(t);
      drawScreenFX();

      ctx.restore();
    }

    /* ============================================================
       입력
       ============================================================ */
    function keyBlocked(e) {
      var t = e.target;
      if (!t || !t.tagName) return false;
      var tag = t.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
    }

    var keys = { left: false, right: false, guard: false };
    function onKeyDown(e) {
      if (keyBlocked(e)) return;
      var k = e.key;
      if (k === 'p' || k === 'P' || k === 'Escape') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (G.paused) return;
      if (k === 'a' || k === 'A' || k === 'ArrowLeft') {
        e.preventDefault();
        if (!keys.left) { keys.left = true; doDodge(-1); }
      } else if (k === 'd' || k === 'D' || k === 'ArrowRight') {
        e.preventDefault();
        if (!keys.right) { keys.right = true; doDodge(1); }
      } else if (k === 's' || k === 'S' || k === 'ArrowDown' || k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        if (!keys.guard) { keys.guard = true; guardPress(); }
      } else if (k === 'j' || k === 'J' || k === 'z' || k === 'Z' || k === ' ' || k === 'Spacebar') {
        e.preventDefault();
        doPunch();
      } else if (k === 'k' || k === 'K' || k === 'x' || k === 'X') {
        e.preventDefault();
        doUpper();
      }
    }
    function onKeyUp(e) {
      var k = e.key;
      if (k === 'a' || k === 'A' || k === 'ArrowLeft') keys.left = false;
      else if (k === 'd' || k === 'D' || k === 'ArrowRight') keys.right = false;
      else if (k === 's' || k === 'S' || k === 'ArrowDown' || k === 'ArrowUp' || k === 'w' || k === 'W') {
        if (keys.guard) { keys.guard = false; guardRelease(); }
      }
    }
    function onBlur() {
      keys.left = keys.right = keys.guard = false;
      guardRelease();
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    /* 패드 버튼 */
    var btnEls = {};
    Array.prototype.forEach.call(pad.querySelectorAll('.bx-btn'), function (b) {
      var act = b.dataset.act;
      btnEls[act] = b;
      function down(e) {
        e.preventDefault();
        if (b.setPointerCapture && e.pointerId !== undefined) { try { b.setPointerCapture(e.pointerId); } catch (err) { } }
        b.classList.add('is-on');
        if (act === 'left') doDodge(-1);
        else if (act === 'right') doDodge(1);
        else if (act === 'guard') guardPress();
        else if (act === 'punch') doPunch();
        else if (act === 'upper') doUpper();
      }
      function up(e) {
        if (e) e.preventDefault();
        b.classList.remove('is-on');
        if (act === 'guard') guardRelease();
      }
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', function (e) { if (e.pointerType !== 'touch') up(e); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
    var leftBtn = btnEls.left, rightBtn = btnEls.right, upperBtn = btnEls.upper;

    /* 캔버스 제스처 — 좌우 스와이프 회피 · 탭 펀치 */
    var ges = { id: null, x0: 0, y0: 0, x1: 0, y1: 0, t0: 0, moved: false };
    function onCanvasDown(e) {
      if (G.paused) return;
      e.preventDefault();
      var v = v2c(e.clientX, e.clientY);
      ges.id = e.pointerId;
      ges.x0 = v.x; ges.y0 = v.y;
      ges.x1 = v.x; ges.y1 = v.y;
      ges.t0 = Date.now();
      ges.moved = false;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function onCanvasMove(e) {
      if (ges.id === null || e.pointerId !== ges.id) return;
      var v = v2c(e.clientX, e.clientY);
      ges.x1 = v.x; ges.y1 = v.y;
      if (Math.abs(v.x - ges.x0) > 26 || Math.abs(v.y - ges.y0) > 26) ges.moved = true;
    }
    function onCanvasUp(e) {
      if (ges.id === null) return;
      if (e.pointerId !== undefined && e.pointerId !== ges.id) return;
      ges.id = null;
      var dx = ges.x1 - ges.x0, dy = ges.y1 - ges.y0;
      var dtm = Date.now() - ges.t0;
      if (ges.moved && Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) {
        doDodge(dx < 0 ? -1 : 1);
      } else if (ges.moved && dy > 44 && Math.abs(dy) > Math.abs(dx)) {
        guardPress();
        setTimeout(function () { if (!keys.guard) guardRelease(); }, 380);
      } else if (!ges.moved && dtm < 400) {
        doPunch();
      }
    }
    canvas.addEventListener('pointerdown', onCanvasDown);
    canvas.addEventListener('pointermove', onCanvasMove);
    canvas.addEventListener('pointerup', onCanvasUp);
    canvas.addEventListener('pointercancel', function () { ges.id = null; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* 시작 / 일시정지 / 결과 */
    function refreshStartInfo() {
      var b = startEl.querySelector('#bxStartBest');
      var s = startEl.querySelector('#bxStartStat');
      var best = 0;
      try { best = api.getBest ? (api.getBest() || 0) : store.best; } catch (e) { best = store.best; }
      if (b) b.innerHTML = '최고 기록 <b>' + U.num(Math.max(best, store.best)) + '점</b>';
      if (s) s.textContent = '통산 ' + U.num(store.games) + '판 · 최고 라운드 ' + U.num(store.bestRound || 1) + ' · KO ' + U.num(store.kos);
    }
    refreshStartInfo();

    var tmo = [];
    function later(fn, ms) { var id = setTimeout(fn, ms); tmo.push(id); return id; }

    var startBtn = startEl.querySelector('#bxStartBtn');
    if (startBtn) startBtn.addEventListener('click', function (e) { e.preventDefault(); startRun(); });
    pauseBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); togglePause(); });
    pauseVeil.addEventListener('click', function (e) { e.preventDefault(); togglePause(); });

    /* ---------------- 크기 ---------------- */
    var ro = null;
    try {
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { layout(); });
        ro.observe(stage);
      }
    } catch (e) { ro = null; }
    window.addEventListener('resize', layout);
    layout();

    /* ---------------- 루프 ---------------- */
    var raf = 0, lastT = 0, destroyed = false, upperReady = false;
    function loop(ts) {
      if (destroyed) return;
      raf = requestAnimationFrame(loop);
      var now = typeof ts === 'number' ? ts : (performance.now ? performance.now() : Date.now());
      var rdt = lastT ? (now - lastT) / 1000 : 0.016;
      lastT = now;
      if (!isFinite(rdt) || rdt < 0) rdt = 0;
      if (rdt > 0.06) rdt = 0.06;

      if (G.frozen) {
        draw();
        return;
      }
      if (!G.paused) {
        if (G.hitStop > 0) {
          G.hitStop = Math.max(0, G.hitStop - rdt);
        } else {
          step(rdt * G.timeScale, rdt);
        }
      } else {
        G.t += 0.004;
      }
      var ready = G.counterT > 0 || G.rushT > 0;
      if (ready !== upperReady) {
        upperReady = ready;
        if (upperBtn) upperBtn.classList.toggle('is-ready', ready);
      }
      draw();
    }
    raf = requestAnimationFrame(loop);

    /* ---------------- 정리 ---------------- */
    return {
      destroy: function () {
        destroyed = true;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        for (var i = 0; i < tmo.length; i++) clearTimeout(tmo[i]);
        tmo.length = 0;
        if (ro) { try { ro.disconnect(); } catch (e) { } }
        window.removeEventListener('resize', layout);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('blur', onBlur);
        canvas.removeEventListener('pointerdown', onCanvasDown);
        canvas.removeEventListener('pointermove', onCanvasMove);
        canvas.removeEventListener('pointerup', onCanvasUp);
        parts.length = 0; rings.length = 0; texts.length = 0; trails.length = 0;
        SND.close();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function (on) {
        if (on && !G.paused && (G.phase === 'fight' || G.phase === 'intro')) {
          G.paused = true;
          pauseBtn.classList.add('is-on');
          pauseBtn.textContent = '▶';
          pauseVeil.hidden = false;
          P.guard = false; P.guardHeld = false;
        } else if (!on && G.paused) {
          G.paused = false;
          pauseBtn.classList.remove('is-on');
          pauseBtn.textContent = '⏸';
          pauseVeil.hidden = true;
        }
        lastT = 0;
      },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, round: G.round, score: G.score,
            hp: Math.round(P.hp), sta: Math.round(P.sta), boss: !!O.boss,
            foe: { name: O.def.name, hp: Math.round(O.hp), hpMax: O.hpMax, state: O.state, tel: Math.round(O.tel * 1000) / 1000, dir: O.dir,
              atk: (O.atk && O.atk.id) || (O.lastAtk && O.lastAtk.id) || null, feint: !!O.feint, resolved: O.resolved },
            stun: Math.round(G.stun * 1000) / 1000, rushT: Math.round(G.rushT * 100) / 100,
            counterT: Math.round(G.counterT * 100) / 100,
            timeScale: Math.round(G.timeScale * 100) / 100,
            combo: G.combo, counters: G.counters, justs: G.justs, kos: G.kos, taken: G.taken,
            coin: G.coin, newBest: G.newBest, best: G.best, over: G.over,
            banner: G.bannerT > 0 ? G.bannerText : '',
            startOpen: !startEl.hidden, overVisible: !overEl.hidden, pauseVisible: !pauseVeil.hidden,
            geom: { w: CSSW, h: CSSH, scale: Math.round(SC * 1000) / 1000, ox: Math.round(OX), oy: Math.round(OY) },
            padH: Math.round(pad.getBoundingClientRect().height),
            stageH: Math.round(stage.getBoundingClientRect().height),
            parts: parts.length, rings: rings.length
          };
        },
        start: function () { startRun(); },
        dodge: function (d) { doDodge(d < 0 ? -1 : 1); },
        guard: function (on) { if (on === false) guardRelease(); else guardPress(); },
        punch: function () { doPunch(); },
        upper: function () { doUpper(); },
        force: function (type, dir, tel) {
          if (G.phase !== 'fight') return null;
          var a = ATK[type] || ATK.jab;
          O.atk = a; O.lastAtk = a;
          O.dir = dir === -1 ? -1 : 1;
          O.telMax = typeof tel === 'number' ? tel : 0.9;
          O.tel = O.telMax;
          O.state = 'windup'; O.resolved = null; O.just = false; O.badDodge = false; O.feint = false;
          return { type: a.id, dir: O.dir, tel: O.telMax };
        },
        setOppHp: function (v) { O.hp = clamp(v, 0, O.hpMax); },
        setPlayerHp: function (v) { P.hp = clamp(v, 0, P_HP_MAX); },
        setStun: function (v) { G.stun = clamp(v, 0, 1); },
        freeze: function (v) { G.frozen = !!v; lastT = 0; },
        rush: function () { triggerRush(); },
        setRound: function (n) { startRound(clamp(n, 1, 99)); },
        ko: function () { O.hp = 1; punchOpponent(5, false, false); },
        down: function () { P.hp = 1; hitPlayer(ATK.gbreak, 2); },
        openCounter: function () { openCounter(); },
        closeCounter: function () { closeCounter(); },
        tick: function (sec) {
          var n = Math.max(1, Math.round((sec || 1) * 60));
          for (var i = 0; i < n; i++) {
            if (destroyed) break;
            if (G.hitStop > 0) { G.hitStop = Math.max(0, G.hitStop - 1 / 60); continue; }
            step((1 / 60) * G.timeScale, 1 / 60);
          }
        },
        padButtons: function () {
          return Array.prototype.map.call(pad.querySelectorAll('.bx-btn'), function (b) {
            var r = b.getBoundingClientRect();
            return { act: b.dataset.act, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
          });
        },
        canvasBox: function () { var r = canvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; },
        v2c: v2c
      }
    };
  }

  GL.register({
    id: 'boxing',
    title: '네온 카운터 복싱: 펀치 & 위빙',
    icon: '🥊',
    genre: 'action',
    badge: '액션·격투',
    accent: '#ff56d1',
    desc: '예고를 읽고 흘린 뒤 카운터를 꽂는 1인칭 네온 복싱. 잽·훅·어퍼컷·가드 브레이크를 회피·가드로 받아내고 JUST 타이밍 슬로우 모션 카운터, 스턴을 채워 ⚡ RUSH 피니시. 3라운드마다 챔피언 보스.',
    keywords: '복싱 복서 권투 격투 펀치 카운터 boxing punch counter 회피 가드 잽 훅 어퍼컷 보스 라운드 네온 미니게임',
    isNew: false,
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
