/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON RAILWAY — SIGNAL CONTROL  (id: neon-railway)
 * ----------------------------------------------------------------------------
 *  v4.8 신작 2호 (80번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *
 *  규칙
 *    · 네온 철도 간선 위로 색깔 열차가 내려온다. 분기기(스위치)를 탭해
 *      열차를 자기 색 역으로 보내면 안전 도착.
 *    · 분기기는 '다음에 도착하는 열차' 하나를 태우고 나면 자동으로 직진 복귀.
 *    · 다른 색 역으로 들어가거나 열차끼리 추돌하면 하트 1 감소 (총 3하트).
 *    · 5대 연속 안전 도착 → EXPRESS FEVER 8초 (점수 x2 · 황금 레일 · 안전 버퍼).
 *    · 웨이브가 오를수록 활성 분기기 수·열차 속도·급행 비율이 올라간다.
 *
 *  연출
 *    · 네온 레일 · 분기기 회전 애니메이션 · 신호등 · 열차 헤드라이트
 *    · 도착 폭죽 · 추돌 스파크 · 화면 흔들림 · WebAudio 철도 사운드
 * ============================================================================
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') {
    return;
  }

  /* ==========================================================================
   * 0. 상수
   * ========================================================================== */
  var VW = 480;
  var VH = 854;
  var TAU = Math.PI * 2;
  var MAX_DPR = 2;
  var MAX_COINS = 40;

  var MAIN_X = 240;
  var RAIL_TOP = 62;
  var RAIL_END = 802;
  var TRAIN_W = 30;
  var TRAIN_H = 44;
  var STATION_X = 76;       /* 좌측 역 (MAIN_X - 164) */
  var STATION_DX = 164;
  var FEVER_TIME = 8.0;
  var FEVER_STREAK = 5;
  var SAFE_BUFFER_TIME = 8.0;
  var COLLIDE_GAP = 34;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#c8faff',
    pink: '#ff4fd8',
    pink2: '#ffc2ef',
    amber: '#ff8a3c',
    amber2: '#ffe0a8',
    lime: '#8dffc0',
    lime2: '#dcffe9',
    gold: '#ffd45c',
    gold2: '#fff3b0',
    violet: '#a98bff',
    red: '#ff5470',
    orange: '#ff9a3c',
    ink: '#04060e',
    ink2: '#080d1c',
    white: '#eef9ff',
    steel: '#8fb6d8'
  };

  /* 역 4곳 — 좌/우 교차, 위에서 아래로 */
  var STATIONS = [
    { gate: 0, side: -1, y: 268, color: C.cyan, name: '시안', code: 'C' },
    { gate: 1, side: 1, y: 420, color: C.pink, name: '마젠타', code: 'M' },
    { gate: 2, side: -1, y: 572, color: C.amber, name: '앰버', code: 'A' },
    { gate: 3, side: 1, y: 724, color: C.lime, name: '그린', code: 'G' }
  ];

  for (var si0 = 0; si0 < STATIONS.length; si0++) {
    STATIONS[si0].x = MAIN_X + STATIONS[si0].side * STATION_DX;
  }

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function rgba(hex, a) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16);
    if (isNaN(n)) { return 'rgba(255,255,255,' + a + ')'; }
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function roundRect(c2, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    c2.beginPath();
    c2.moveTo(x + rr, y);
    c2.arcTo(x + w, y, x + w, y + h, rr);
    c2.arcTo(x + w, y + h, x, y + h, rr);
    c2.arcTo(x, y + h, x, y, rr);
    c2.arcTo(x, y, x + w, y, rr);
    c2.closePath();
  }

  function heartPath(c2, x, y, s) {
    c2.beginPath();
    c2.moveTo(x, y + s * 0.72);
    c2.bezierCurveTo(x - s * 1.35, y - s * 0.12, x - s * 0.55, y - s * 1.05, x, y - s * 0.35);
    c2.bezierCurveTo(x + s * 0.55, y - s * 1.05, x + s * 1.35, y - s * 0.12, x, y + s * 0.72);
    c2.closePath();
  }

  function bezier(p0, p1, p2, t) {
    var u = 1 - t;
    return {
      x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
      y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
    };
  }

  /* ==========================================================================
   * 2. 사운드 (철도 관제실)
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noise = null;
    var on = true;

    function allowed() {
      if (typeof api.soundOn === 'boolean') { return api.soundOn; }
      return on;
    }

    function ac() {
      if (!allowed()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.32;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var p = ctx.resume(); if (p && p.catch) { p.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }

    function noiseBuf(c) {
      if (noise && noise.sampleRate === c.sampleRate) { return noise; }
      var len = Math.floor(c.sampleRate * 1.2);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) {
        var t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.3);
      }
      noise = b;
      return b;
    }

    function tone(freq, dur, type, vol, slideTo, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (slideTo) {
        o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.04);
    }

    function air(dur, vol, freqA, freqB, q) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime;
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q || 1.2;
      f.frequency.setValueAtTime(freqA, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(80, freqB), t0 + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }

    function unlock() { ac(); }

    function tapSwitch(onOff) {
      tone(onOff ? 660 : 440, 0.08, 'square', 0.07, onOff ? 880 : 330);
      air(0.06, 0.05, 3200, 1600, 2.4);
    }
    function chug() {
      tone(88, 0.10, 'triangle', 0.03, 70);
    }
    function arrive(step) {
      var scale = [523.3, 587.3, 659.3, 784.0, 880.0];
      var b = scale[clamp(step, 0, 4)];
      tone(b, 0.16, 'triangle', 0.09, b * 1.01);
      tone(b * 2, 0.22, 'sine', 0.06, b * 2.01, 0.05);
      air(0.12, 0.05, 4200, 2000, 2.0);
    }
    function expressArrive() {
      var seq = [659.3, 880.0, 1046.5, 1318.5];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.20, 'triangle', 0.09, seq[i] * 1.01, i * 0.05);
      }
      air(0.30, 0.08, 5200, 1800, 1.4);
    }
    function wrong() {
      tone(196, 0.30, 'sawtooth', 0.10, 92);
      tone(147, 0.34, 'square', 0.07, 70, 0.05);
      air(0.28, 0.10, 900, 240, 0.8);
    }
    function crash() {
      tone(90, 0.40, 'square', 0.14, 40);
      air(0.55, 0.22, 1800, 120, 0.6);
      tone(240, 0.24, 'sawtooth', 0.08, 60, 0.02);
    }
    function miss() {
      tone(220, 0.18, 'triangle', 0.05, 150);
    }
    function fever() {
      var seq = [392.0, 523.3, 659.3, 784.0, 1046.5, 1318.5, 1568.0];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.32, 'triangle', 0.09, seq[i] * 1.005, i * 0.06);
      }
      air(0.6, 0.09, 400, 4800, 0.6);
    }
    function waveUp() {
      tone(523.3, 0.14, 'square', 0.06, 784.0);
      tone(784.0, 0.20, 'triangle', 0.07, 1046.5, 0.08);
    }
    function coin() {
      tone(1046.5, 0.08, 'square', 0.05, 1046.5);
      tone(1568.0, 0.13, 'sine', 0.06, 1568.0, 0.05);
    }
    function over() {
      var seq = [523.3, 466.2, 392.0, 311.1, 233.1];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.32, 'triangle', 0.09, seq[i] * 0.996, i * 0.12);
      }
    }

    return {
      unlock: unlock, tapSwitch: tapSwitch, chug: chug, arrive: arrive,
      expressArrive: expressArrive, wrong: wrong, crash: crash, miss: miss,
      fever: fever, waveUp: waveUp, coin: coin, over: over
    };
  }

  /* ==========================================================================
   * 3. 정적 배경 — 관제실 / 도시 야경 / 선로 바닥
   * ========================================================================== */
  function buildBackdrop() {
    var cv = document.createElement('canvas');
    cv.width = VW;
    cv.height = VH;
    var g = cv.getContext('2d');

    var sky = g.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#050a18');
    sky.addColorStop(0.32, '#081227');
    sky.addColorStop(0.68, '#06101f');
    sky.addColorStop(1, '#03060e');
    g.fillStyle = sky;
    g.fillRect(0, 0, VW, VH);

    /* 원경 도시 */
    var i;
    for (i = 0; i < 26; i++) {
      var bw = 18 + (i * 13) % 30;
      var bh = 40 + (i * 47) % 150;
      var bx = (i * 53) % VW - 10;
      var by = 520 - bh;
      g.fillStyle = 'rgba(10,20,42,' + (0.55 + (i % 3) * 0.12).toFixed(2) + ')';
      g.fillRect(bx, by, bw, bh + 200);
      /* 창문 */
      for (var wy = by + 8; wy < 520; wy += 13) {
        for (var wx = bx + 4; wx < bx + bw - 4; wx += 8) {
          if (((wx * 7 + wy * 13) % 11) < 4) {
            g.fillStyle = 'rgba(120,220,255,' + (0.06 + ((wx + wy) % 5) * 0.02).toFixed(3) + ')';
            g.fillRect(wx, wy, 2, 2);
          }
        }
      }
    }

    /* 안개 */
    var fog = g.createLinearGradient(0, 430, 0, 620);
    fog.addColorStop(0, 'rgba(20,60,90,0)');
    fog.addColorStop(0.6, 'rgba(30,90,130,0.16)');
    fog.addColorStop(1, 'rgba(6,14,26,0)');
    g.fillStyle = fog;
    g.fillRect(0, 430, VW, 190);

    /* 관제 그리드 */
    g.strokeStyle = 'rgba(77,232,255,0.055)';
    g.lineWidth = 1;
    for (i = 0; i <= 24; i++) {
      g.beginPath();
      g.moveTo(i * 20, 0);
      g.lineTo(i * 20, VH);
      g.stroke();
    }
    for (i = 0; i <= 42; i++) {
      g.beginPath();
      g.moveTo(0, i * 20);
      g.lineTo(VW, i * 20);
      g.stroke();
    }

    /* 상단 신호 갠트리 */
    g.strokeStyle = 'rgba(169,139,255,0.28)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(150, 108);
    g.lineTo(330, 108);
    g.moveTo(160, 108);
    g.lineTo(160, 126);
    g.moveTo(320, 108);
    g.lineTo(320, 126);
    g.stroke();

    /* 바닥 */
    var fl = g.createLinearGradient(0, RAIL_END - 10, 0, VH);
    fl.addColorStop(0, 'rgba(8,16,32,0.2)');
    fl.addColorStop(1, 'rgba(2,4,10,0.95)');
    g.fillStyle = fl;
    g.fillRect(0, RAIL_END - 10, VW, VH - RAIL_END + 10);

    return cv;
  }

  /* ==========================================================================
   * 4. 카드 프리뷰 — 레일 위 열차
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) * 0.001;

    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#061021');
    g.addColorStop(0.5, '#0a1730');
    g.addColorStop(1, '#03060e');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    var mx = w * 0.5;

    /* 세로 간선 */
    c2.strokeStyle = 'rgba(190,230,255,0.30)';
    c2.lineWidth = 2.2;
    c2.beginPath();
    c2.moveTo(mx - 5, 0);
    c2.lineTo(mx - 5, h);
    c2.moveTo(mx + 5, 0);
    c2.lineTo(mx + 5, h);
    c2.stroke();

    /* 침목 */
    c2.strokeStyle = 'rgba(120,160,200,0.20)';
    c2.lineWidth = 1.4;
    for (var y = 6; y < h; y += 12) {
      c2.beginPath();
      c2.moveTo(mx - 11, y);
      c2.lineTo(mx + 11, y);
      c2.stroke();
    }

    /* 분기선 */
    var jy = h * 0.58;
    c2.strokeStyle = 'rgba(77,232,255,0.55)';
    c2.lineWidth = 2.4;
    c2.beginPath();
    c2.moveTo(mx, jy);
    c2.quadraticCurveTo(mx + 34, jy, mx + 58, jy);
    c2.stroke();

    /* 역 */
    var sx = w * 0.86;
    c2.fillStyle = 'rgba(255,79,216,0.18)';
    roundRect(c2, sx - 16, jy - 12, 30, 24, 6);
    c2.fill();
    c2.strokeStyle = 'rgba(255,79,216,0.9)';
    c2.lineWidth = 2;
    roundRect(c2, sx - 16, jy - 12, 30, 24, 6);
    c2.stroke();

    /* 달리는 열차 */
    var ty = ((t * 0.36) % 1) * (jy - 24) + 10;
    var tw = Math.min(w, h) * 0.055;
    var th = tw * 1.6;
    c2.save();
    c2.shadowColor = 'rgba(77,232,255,0.9)';
    c2.shadowBlur = 12;
    c2.fillStyle = '#0d2a3a';
    roundRect(c2, mx - tw / 2, ty - th / 2, tw, th, 4);
    c2.fill();
    c2.strokeStyle = '#4de8ff';
    c2.lineWidth = 1.6;
    roundRect(c2, mx - tw / 2, ty - th / 2, tw, th, 4);
    c2.stroke();
    c2.fillStyle = 'rgba(200,250,255,0.9)';
    c2.fillRect(mx - tw / 2 + 4, ty - th / 2 + 5, tw - 8, 3);
    c2.fillRect(mx - tw / 2 + 4, ty - th / 2 + 12, tw - 8, 3);
    c2.restore();

    /* 신호등 */
    var lights = ['#ff5470', '#ffd45c', '#8dffc0'];
    for (var k = 0; k < 3; k++) {
      c2.fillStyle = (k === 2 && (t % 2) < 1) ? lights[k] : 'rgba(60,70,90,0.7)';
      c2.beginPath();
      c2.arc(w * 0.18, h * 0.34 + k * 12, 4, 0, TAU);
      c2.fill();
    }

    /* 하단 글로우 */
    var lg = c2.createLinearGradient(0, h * 0.86, 0, h);
    lg.addColorStop(0, 'rgba(77,232,255,0)');
    lg.addColorStop(1, 'rgba(77,232,255,0.16)');
    c2.fillStyle = lg;
    c2.fillRect(0, h * 0.86, w, h * 0.14);
  }

  /* ==========================================================================
   * 5. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 5-1. 스타일 ---------------- */
    var CSS = [
      '.nrl-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060e;font-family:', FONT, ';}',
      '.nrl-host [hidden]{display:none !important;}',
      '.nrl-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nrl-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:16px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(77,232,255,0.14),',
      'rgba(4,6,14,0.9) 55%,rgba(4,6,14,0.97));}',
      '.nrl-card{width:min(438px,100%);max-height:96%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(10,22,42,0.97),rgba(5,7,16,0.98));',
      'border:1.5px solid rgba(77,232,255,0.44);box-shadow:0 0 38px rgba(77,232,255,0.16),0 0 74px rgba(141,255,192,0.08);}',
      '.nrl-ico{font-size:44px;line-height:1.1;filter:drop-shadow(0 0 16px rgba(77,232,255,0.75));}',
      '.nrl-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
      'background:linear-gradient(90deg,#4de8ff,#8dffc0,#ffd45c);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nrl-sub{margin-top:5px;font-size:10.5px;letter-spacing:2.3px;color:#8fe8d8;opacity:0.86;}',
      '.nrl-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#cfd9ea;}',
      '.nrl-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;font-size:12.5px;line-height:1.7;color:#aebbd6;}',
      '.nrl-rules li{display:flex;gap:8px;margin-bottom:3px;}',
      '.nrl-rules b{color:#4de8ff;font-weight:700;flex:0 0 66px;}',
      '.nrl-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:14px 18px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04141a;cursor:pointer;',
      'background:linear-gradient(90deg,#4de8ff,#8dffc0 55%,#ffd45c);box-shadow:0 6px 24px rgba(77,232,255,0.26);}',
      '.nrl-btn:active{transform:scale(0.965);}',
      '.nrl-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;border:1px solid rgba(77,232,255,0.42);',
      'background:rgba(77,232,255,0.08);color:#d6f6ff;font-size:14px;font-weight:700;cursor:pointer;}',
      '.nrl-btn2:active{transform:scale(0.97);}',
      '.nrl-note{margin-top:10px;font-size:11px;line-height:1.6;color:#8b93ae;}',
      '.nrl-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
      '.nrl-stat{padding:10px 8px;border-radius:12px;background:rgba(77,232,255,0.07);border:1px solid rgba(77,232,255,0.20);}',
      '.nrl-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#9fd8e0;}',
      '.nrl-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nrl-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;color:#ffe08a;}',
      '.nrl-pause-ico{font-size:40px;}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nrl-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nrl-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nrl-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 5-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nrl-veil');
    var startCard = el('div', 'nrl-card');
    startCard.appendChild(el('div', 'nrl-ico', '\uD83D\uDE82'));
    startCard.appendChild(el('div', 'nrl-title', '네온 레일웨이'));
    startCard.appendChild(el('div', 'nrl-sub', 'SIGNAL CONTROL · RAILWAY DISPATCH'));
    startCard.appendChild(el('div', 'nrl-desc',
      '색깔 열차가 간선을 따라 내려옵니다. 분기기를 탭해 ' +
      '같은 색 네온 역으로 정확히 보내세요. 관제는 실시간입니다.'));
    var rules = el('ul', 'nrl-rules');
    var ruleData = [
      ['분기', '분기기를 탭 → 다음 열차 1대를 역으로'],
      ['자동 복귀', '열차를 태운 분기기는 곧 직진으로 복귀'],
      ['색 일치', '열차 색 = 역 색 (열차에 목적지 번호 표시)'],
      ['사고', '다른 색 역 · 추돌 → 하트 -1 (총 3하트)'],
      ['통과', '역에 못 보내고 터미널로 지나가면 연속 기록 리셋'],
      ['FEVER', '5대 연속 안전 도착 → 8초 ×2 · 황금 레일']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nrl-btn', '\uD83D\uDE82 관제 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nrl-note',
      '분기기 탭 · 키보드 1~4 · Space 시작/재시작 · 한 판 최대 ' + MAX_COINS + '코인'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 5-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nrl-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nrl-card');
    pauseCard.appendChild(el('div', 'nrl-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nrl-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nrl-desc', '신호를 잠시 멈췄습니다. 준비되면 다시 관제하세요.'));
    var resumeBtn = el('button', 'nrl-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nrl-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nrl-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 5-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nrl-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'nrl-card');
    overCard.appendChild(el('div', 'nrl-ico', '\uD83D\uDE82'));
    var overTitle = el('div', 'nrl-title', 'SIGNAL LOST');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nrl-sub', 'NEON RAILWAY CONTROL'));
    var overStats = el('div', 'nrl-stats');
    var overScoreVal = el('strong', '', '0');
    var overWaveVal = el('strong', '', '1');
    var overArrVal = el('strong', '', '0');
    var overCoinVal = el('strong', '', '0');
    var statDefs = [
      ['SCORE', overScoreVal], ['WAVE', overWaveVal],
      ['ARRIVALS', overArrVal], ['COINS', overCoinVal]
    ];
    for (var si = 0; si < statDefs.length; si++) {
      var st = el('div', 'nrl-stat');
      st.appendChild(el('span', '', statDefs[si][0]));
      st.appendChild(statDefs[si][1]);
      overStats.appendChild(st);
    }
    overCard.appendChild(overStats);
    var overBest = el('div', 'nrl-note', '');
    overCard.appendChild(overBest);
    var retryBtn = el('button', 'nrl-btn', '\u21BA 다시 관제');
    retryBtn.type = 'button';
    overCard.appendChild(retryBtn);
    var overQuitBtn = el('button', 'nrl-btn2', '\u2190 포털로');
    overQuitBtn.type = 'button';
    overCard.appendChild(overQuitBtn);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 5-5. 상태 ---------------- */
    var started = false;
    var paused = false;
    var over = false;
    var destroyed = false;
    var rafId = 0;
    var lastTs = 0;
    var fpsAcc = 0;
    var fpsFrames = 0;
    var fpsAvg = 60;
    var runTime = 0;
    var tGlobal = 0;

    var trains = [];
    var junctions = [];
    var sparks = [];
    var texts = [];
    var rings = [];
    var trainId = 0;

    var score = 0;
    var hearts = 3;
    var wave = 1;
    var arrivals = 0;
    var streak = 0;
    var misses = 0;
    var expressCount = 0;
    var feverT = 0;
    var feverCount = 0;
    var shakeT = 0;
    var shakeMag = 0;
    var flashT = 0;
    var flashColor = C.red;
    var coinsEarned = 0;
    var spawnT = 1.0;
    var bestScore = 0;
    var autoSpawn = true;

    var backdrop = null;

    function resetJunctions() {
      junctions = [];
      for (var i = 0; i < STATIONS.length; i++) {
        junctions.push({
          index: i,
          y: STATIONS[i].y,
          side: STATIONS[i].side,
          color: STATIONS[i].color,
          active: false,
          branch: false,
          flip: 0,
          pulse: 0,
          flash: 0,
          claimed: false
        });
      }
      syncActiveJunctions();
    }

    function activeCount() {
      if (wave <= 2) { return 2; }
      if (wave <= 4) { return 3; }
      return 4;
    }

    function syncActiveJunctions() {
      var n = activeCount();
      for (var i = 0; i < junctions.length; i++) {
        junctions[i].active = i < n;
        if (!junctions[i].active) { junctions[i].branch = false; }
      }
    }

    /* ---------------- 5-6. 캔버스 ---------------- */
    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }

    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) { return { x: -999, y: -999 }; }
      return {
        x: (clientX - r.left) / r.width * VW,
        y: (clientY - r.top) / r.height * VH
      };
    }

    /* ---------------- 5-7. 연출 보조 ---------------- */
    function addText(x, y, text, color, size, life) {
      if (texts.length > 26) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color || C.white,
        size: size || 16, life: life || 0.95, max: life || 0.95,
        vy: -44, vx: rnd(-6, 6)
      });
    }

    function addRing(x, y, color, r0, r1, life, width) {
      rings.push({
        x: x, y: y, r: r0 || 6, r1: r1 || 90,
        life: life || 0.5, max: life || 0.5,
        color: color || C.cyan, w: width || 3
      });
    }

    function burstSparks(x, y, color, n, spread) {
      var count = n || 12;
      for (var i = 0; i < count; i++) {
        var a = rnd(0, TAU);
        var sp = rnd(90, 480);
        if (sparks.length > 240) { sparks.shift(); }
        sparks.push({
          x: x, y: y,
          vx: Math.cos(a) * sp * (spread || 1),
          vy: Math.sin(a) * sp * (spread || 1) - 40,
          life: rnd(0.24, 0.62), max: 0.62,
          color: Math.random() < 0.3 ? '#ffffff' : color,
          w: rnd(1, 2.6)
        });
      }
    }

    /* ---------------- 5-8. 속도 / 웨이브 ---------------- */
    function baseSpeed() {
      return Math.min(150, 76 + wave * 7);
    }

    function expressSpeed() {
      return Math.min(188, 118 + wave * 7);
    }

    function expressChance() {
      return Math.min(0.36, 0.05 + wave * 0.032);
    }

    function spawnInterval() {
      return Math.max(0.86, 2.15 - wave * 0.095);
    }

    function nextWave() {
      if (wave >= 15) { return; }
      wave++;
      syncActiveJunctions();
      addText(VW / 2, 190, 'WAVE ' + wave, C.lime, 26, 1.3);
      addText(VW / 2, 218, activeCount() + ' JUNCTIONS LIVE', C.cyan, 12, 1.4);
      SFX.waveUp();
      addRing(VW / 2, 200, C.lime, 14, 150, 0.5, 3);
    }

    /* ---------------- 5-9. 열차 ---------------- */
    function pickActiveGate() {
      var pool = [];
      for (var i = 0; i < junctions.length; i++) {
        if (junctions[i].active) { pool.push(i); }
      }
      return pool.length ? pick(pool) : 0;
    }

    function spawnTrain(opts) {
      opts = opts || {};
      var gate = (opts.gate !== undefined) ? opts.gate : pickActiveGate();
      var st = STATIONS[gate];
      var type = opts.type || (Math.random() < expressChance() ? 'express' : 'normal');
      var sp = opts.speed || (type === 'express' ? expressSpeed() : baseSpeed());
      var tr = {
        id: ++trainId,
        type: type,
        gate: gate,
        color: st.color,
        speed: sp,
        y: (opts.y !== undefined) ? opts.y : (RAIL_TOP - 8),
        py: (opts.y !== undefined) ? opts.y : (RAIL_TOP - 8),
        state: 'main',
        bt: 0,
        x: MAIN_X,
        angle: Math.PI / 2,
        jIndex: -1,
        side: st.side,
        p0: null, p1: null, p2: null,
        born: 0,
        wobble: rnd(0, TAU)
      };
      trains.push(tr);
      return tr;
    }

    function trySpawn() {
      /* 바로 앞 열차와 너무 붙으면 잠시 미룬다 */
      var minY = 9999;
      for (var i = 0; i < trains.length; i++) {
        if (trains[i].state === 'main' && trains[i].y < minY) { minY = trains[i].y; }
      }
      if (minY < RAIL_TOP + 74) {
        spawnT = 0.22;
        return;
      }
      spawnTrain();
      spawnT = spawnInterval();
    }

    function divert(tr, j) {
      tr.state = 'branch';
      tr.bt = 0;
      tr.jIndex = j.index;
      tr.side = j.side;
      tr.p0 = { x: MAIN_X, y: j.y };
      tr.p1 = { x: MAIN_X + j.side * 104, y: j.y };
      tr.p2 = { x: STATIONS[j.index].x - j.side * 32, y: j.y };
      j.branch = false;
      j.flash = 0.5;
      SFX.tapSwitch(true);
    }

    function removeTrain(tr) {
      tr.state = 'gone';
    }

    function arrive(tr) {
      var j = junctions[tr.jIndex];
      if (!j) { removeTrain(tr); return; }
      var sx = STATIONS[j.index].x;
      var sy = j.y;

      if (tr.gate === j.index) {
        arrivals++;
        streak++;
        var base = tr.type === 'express' ? 300 : 100;
        var gain = base + streak * 20;
        addScore(gain);
        addText(sx, sy - 46, '+' + fmt(gain), tr.type === 'express' ? C.gold2 : C.cyan2, tr.type === 'express' ? 20 : 17);
        if (streak > 1) {
          addText(sx, sy - 70, streak + ' SAFE', C.lime, 12, 0.8);
        }
        burstSparks(sx, sy, tr.color, tr.type === 'express' ? 26 : 16, 0.7);
        addRing(sx, sy, tr.color, 8, 76, 0.5, 3);
        if (tr.type === 'express') {
          expressCount++;
          SFX.expressArrive();
          addText(sx, sy - 92, 'EXPRESS BONUS', C.gold, 12, 1.0);
        } else {
          SFX.arrive(streak - 1);
        }
        if (streak >= FEVER_STREAK && feverT <= 0) { startFever(); }
        if (arrivals % 6 === 0) { nextWave(); }
      } else {
        wrongStation(tr, j);
      }
      removeTrain(tr);
    }

    function wrongStation(tr, j) {
      streak = 0;
      hearts = Math.max(0, hearts - 1);
      flashT = 0.45;
      flashColor = C.red;
      shakeT = 0.45;
      shakeMag = 12;
      burstSparks(STATIONS[j.index].x, j.y, C.red, 26, 1);
      addRing(STATIONS[j.index].x, j.y, C.red, 10, 120, 0.5, 4);
      addText(STATIONS[j.index].x, j.y - 62, 'WRONG STATION', C.red, 18, 1.2);
      addText(STATIONS[j.index].x, j.y - 84, STATIONS[j.index].name + ' ≠ ' + STATIONS[tr.gate].name, 'rgba(255,180,190,0.9)', 11, 1.2);
      SFX.wrong();
      if (hearts <= 0) { endRun(); }
    }

    function missTrain(tr) {
      removeTrain(tr);
      misses++;
      var hadStreak = streak;
      streak = 0;
      addText(MAIN_X, RAIL_END - 42, 'TERMINAL PASS', 'rgba(255,180,120,0.95)', 15, 1.0);
      if (hadStreak > 1) {
        addText(MAIN_X, RAIL_END - 64, 'STREAK RESET', 'rgba(255,140,150,0.9)', 11, 1.0);
      }
      addRing(MAIN_X, RAIL_END - 10, C.orange, 8, 70, 0.4, 2);
      SFX.miss();
    }

    function collide(a, b) {
      var cy = (a.y + b.y) / 2;
      removeTrain(a);
      removeTrain(b);
      streak = 0;
      burstSparks(MAIN_X, cy, C.orange, 30, 1.1);
      burstSparks(MAIN_X, cy, C.red, 18, 1.4);
      addRing(MAIN_X, cy, C.red, 10, 150, 0.55, 5);
      addText(MAIN_X, cy - 30, 'COLLISION!', C.red, 24, 1.2);
      shakeT = 0.5;
      shakeMag = 13;
      flashT = 0.4;
      flashColor = C.red;
      SFX.crash();
      hearts = Math.max(0, hearts - 1);
      if (hearts <= 0) { endRun(); }
    }

    function checkCollisions() {
      if (feverT > 0) { return; }
      var main = [];
      for (var i = 0; i < trains.length; i++) {
        if (trains[i].state === 'main') { main.push(trains[i]); }
      }
      if (main.length < 2) { return; }
      main.sort(function (a, b) { return a.y - b.y; });
      for (var k = 0; k < main.length - 1; k++) {
        var a = main[k];
        var b = main[k + 1];
        if (a.state !== 'main' || b.state !== 'main') { continue; }
        if (b.y - a.y < COLLIDE_GAP) {
          collide(a, b);
          return;
        }
      }
    }

    /* ---------------- 5-10. 점수 / 피버 / 종료 ---------------- */
    function addScore(n) {
      score += Math.round(n * (feverT > 0 ? 2 : 1));
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverCount++;
      addText(VW / 2, 176, 'EXPRESS FEVER', C.gold2, 30, 1.4);
      addText(VW / 2, 206, 'GOLDEN RAIL · x2 · SAFETY BUFFER', C.gold, 12, 1.5);
      addRing(VW / 2, 260, C.gold, 14, 178, 0.55, 4);
      addRing(VW / 2, 260, C.gold2, 8, 124, 0.45, 2);
      flashT = 0.3;
      flashColor = C.gold;
      shakeT = 0.3;
      shakeMag = 6;
      SFX.fever();
    }

    function endRun() {
      if (over) { return; }
      over = true;
      var prevBest = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;
      bestScore = Math.max(prevBest, score);
      if (score > prevBest && typeof A.setBest === 'function') {
        try { A.setBest(score); } catch (e) { }
      }
      coinsEarned = clamp(Math.round(score / 700), 1, MAX_COINS);
      if (typeof A.addCoins === 'function') { A.addCoins(coinsEarned, '레일웨이 관제'); }
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      overScoreVal.textContent = fmt(score);
      overWaveVal.textContent = String(wave);
      overArrVal.textContent = String(arrivals);
      overCoinVal.textContent = '+' + coinsEarned;
      overBest.textContent = 'BEST ' + fmt(bestScore) + (score > prevBest && score > 0 ? ' · 신기록!' : '') +
        ' · 급행 ' + expressCount + '대';
      overTitle.textContent = feverCount > 0 ? 'CONTROL MASTER' : 'SIGNAL LOST';
      overVeil.hidden = false;
      SFX.over();
      if (typeof A.toast === 'function') { A.toast('+' + coinsEarned + ' 🪙'); }
    }

    /* ---------------- 5-11. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      if (!started || over) {
        stepParticles(dt);
        return;
      }

      runTime += dt;

      /* 분기기 애니메이션 */
      for (var k = 0; k < junctions.length; k++) {
        var jj = junctions[k];
        var target = jj.branch ? 1 : 0;
        jj.flip += (target - jj.flip) * Math.min(1, dt * 13);
        jj.pulse += dt * 3.2;
        if (jj.flash > 0) { jj.flash -= dt; }
      }

      /* 스폰 */
      spawnT -= dt;
      if (spawnT <= 0) { if (autoSpawn) { trySpawn(); } else { spawnT = 0.4; } }

      /* 열차 이동 */
      for (var i = 0; i < trains.length; i++) {
        var tr = trains[i];
        if (tr.state === 'gone') { continue; }
        tr.born += dt;
        tr.py = tr.y;

        if (tr.state === 'main') {
          tr.y += tr.speed * dt;
          tr.angle = Math.PI / 2;
          for (var j = 0; j < junctions.length; j++) {
            var ju = junctions[j];
            if (ju.active && ju.branch && tr.py <= ju.y + 1 && tr.y >= ju.y + 1) {
              divert(tr, ju);
              break;
            }
          }
          if (tr.state === 'main' && tr.y > RAIL_END - 6) { missTrain(tr); }
        } else if (tr.state === 'branch') {
          tr.bt += dt * tr.speed / 118;
          if (tr.bt >= 1) {
            tr.bt = 1;
            tr.x = tr.p2.x;
            tr.y = tr.p2.y;
            tr.angle = tr.side < 0 ? Math.PI : 0;
            arrive(tr);
          } else {
            var p = bezier(tr.p0, tr.p1, tr.p2, tr.bt);
            tr.x = p.x;
            tr.y = p.y;
            var dx = 2 * (1 - tr.bt) * (tr.p1.x - tr.p0.x) + 2 * tr.bt * (tr.p2.x - tr.p1.x);
            var dy = 2 * (1 - tr.bt) * (tr.p1.y - tr.p0.y) + 2 * tr.bt * (tr.p2.y - tr.p1.y);
            if (Math.abs(dx) + Math.abs(dy) > 0.001) { tr.angle = Math.atan2(dy, dx); }
          }
        }
      }

      /* 제거 */
      var alive = [];
      for (var r = 0; r < trains.length; r++) {
        if (trains[r].state !== 'gone') { alive.push(trains[r]); }
      }
      trains = alive;

      checkCollisions();
      stepParticles(dt);

      /* 피버 */
      if (feverT > 0) {
        feverT -= dt;
        if (feverT <= 0) {
          feverT = 0;
          addText(VW / 2, 170, 'FEVER END', 'rgba(255,212,92,0.8)', 17, 0.9);
        }
      }

      if (shakeT > 0) { shakeT -= dt; }
      if (flashT > 0) { flashT -= dt; }
    }

    function stepParticles(dt) {
      var i;
      for (i = sparks.length - 1; i >= 0; i--) {
        var sp = sparks[i];
        sp.life -= dt;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        sp.vy += 520 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.975;
        sp.vy *= 0.985;
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.life -= dt;
        if (tx.life <= 0) { texts.splice(i, 1); continue; }
        tx.y += tx.vy * dt;
        tx.x += tx.vx * dt;
        tx.vy *= 0.94;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var rg = rings[i];
        rg.life -= dt;
        if (rg.life <= 0) { rings.splice(i, 1); }
      }
    }

    /* ---------------- 5-12. 그리기 : 레일 ---------------- */
    function drawRails() {
      var gold = feverT > 0;
      var railCol = gold ? C.gold : 'rgba(160,205,240,0.60)';
      var tieCol = gold ? 'rgba(255,200,90,0.20)' : 'rgba(120,165,205,0.16)';
      var y;

      /* 침목 */
      ctx.strokeStyle = tieCol;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (y = RAIL_TOP; y < RAIL_END; y += 13) {
        ctx.moveTo(MAIN_X - 15, y);
        ctx.lineTo(MAIN_X + 15, y);
      }
      ctx.stroke();

      /* 레일 2줄 */
      ctx.save();
      ctx.strokeStyle = railCol;
      ctx.lineWidth = 2.6;
      ctx.shadowColor = gold ? 'rgba(255,212,92,0.9)' : 'rgba(120,200,255,0.55)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(MAIN_X - 6, RAIL_TOP);
      ctx.lineTo(MAIN_X - 6, RAIL_END);
      ctx.moveTo(MAIN_X + 6, RAIL_TOP);
      ctx.lineTo(MAIN_X + 6, RAIL_END);
      ctx.stroke();
      ctx.restore();

      /* 중앙 전류 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = gold ? 'rgba(255,230,150,0.55)' : 'rgba(77,232,255,0.22)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash(gold ? [] : [6, 12]);
      ctx.lineDashOffset = -tGlobal * 40;
      ctx.beginPath();
      ctx.moveTo(MAIN_X, RAIL_TOP);
      ctx.lineTo(MAIN_X, RAIL_END);
      ctx.stroke();
      ctx.restore();

      /* 위험 구간 (터미널) */
      var ty = RAIL_END - 30;
      var dg = ctx.createLinearGradient(0, ty, 0, RAIL_END + 6);
      dg.addColorStop(0, 'rgba(255,84,112,0)');
      dg.addColorStop(1, 'rgba(255,84,112,0.22)');
      ctx.fillStyle = dg;
      ctx.fillRect(MAIN_X - 46, ty, 92, RAIL_END - ty + 6);
      ctx.strokeStyle = 'rgba(255,84,112,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(MAIN_X - 40, RAIL_END);
      ctx.lineTo(MAIN_X + 40, RAIL_END);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,140,160,0.7)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('TERMINAL', MAIN_X, RAIL_END + 14);
    }

    function branchCurve(j) {
      return {
        p0: { x: MAIN_X, y: j.y },
        p1: { x: MAIN_X + j.side * 104, y: j.y },
        p2: { x: STATIONS[j.index].x - j.side * 32, y: j.y }
      };
    }

    function drawBranches() {
      for (var i = 0; i < junctions.length; i++) {
        var j = junctions[i];
        var c = branchCurve(j);
        var on = j.active;
        var hot = j.branch || j.flip > 0.05;
        ctx.save();
        ctx.strokeStyle = feverT > 0 ? (on ? 'rgba(255,212,92,0.75)' : 'rgba(255,212,92,0.12)')
          : (on ? (hot ? rgba(j.color, 0.95) : 'rgba(140,190,225,0.42)') : 'rgba(90,110,140,0.12)');
        ctx.lineWidth = hot ? 3.4 : 2.2;
        ctx.beginPath();
        ctx.moveTo(c.p0.x, c.p0.y);
        ctx.quadraticCurveTo(c.p1.x, c.p1.y, c.p2.x, c.p2.y);
        ctx.stroke();
        if (hot) {
          ctx.setLineDash([4, 7]);
          ctx.lineDashOffset = -tGlobal * 34;
          ctx.strokeStyle = rgba(j.color, 0.55);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(c.p0.x, c.p0.y);
          ctx.quadraticCurveTo(c.p1.x, c.p1.y, c.p2.x, c.p2.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    /* ---------------- 5-13. 그리기 : 역 / 분기기 ---------------- */
    function drawStations() {
      for (var i = 0; i < junctions.length; i++) {
        var j = junctions[i];
        var st = STATIONS[i];
        var x = st.x;
        var y = st.y;
        var on = j.active;
        var pulse = 0.5 + 0.5 * Math.sin(j.pulse);
        var alpha = on ? 1 : 0.26;

        ctx.save();
        ctx.globalAlpha = alpha;

        /* 접근로 바닥 */
        var padG = ctx.createLinearGradient(x - 42, 0, x + 42, 0);
        padG.addColorStop(0, rgba(st.color, 0));
        padG.addColorStop(0.5, rgba(st.color, 0.16));
        padG.addColorStop(1, rgba(st.color, 0));
        ctx.fillStyle = padG;
        ctx.fillRect(x - 44, y - 30, 88, 60);

        /* 승강장 */
        ctx.fillStyle = 'rgba(6,14,28,0.92)';
        roundRect(ctx, x - 36, y - 28, 72, 56, 9);
        ctx.fill();
        ctx.strokeStyle = rgba(st.color, on ? 0.85 : 0.3);
        ctx.lineWidth = 2;
        roundRect(ctx, x - 36, y - 28, 72, 56, 9);
        ctx.stroke();

        /* 지붕 라인 */
        ctx.strokeStyle = rgba(st.color, on ? 0.5 + pulse * 0.4 : 0.16);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - 30, y - 20);
        ctx.lineTo(x + 30, y - 20);
        ctx.stroke();

        /* 코드 */
        ctx.fillStyle = rgba(st.color, on ? 0.98 : 0.4);
        ctx.font = '800 19px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(st.code, x, y + 1);

        /* 이름 */
        ctx.font = '700 8.5px ' + FONT;
        ctx.fillStyle = on ? 'rgba(220,240,255,0.75)' : 'rgba(180,190,210,0.4)';
        ctx.fillText(st.name, x, y + 18);

        /* 상태 */
        ctx.font = '700 7.5px ' + FONT;
        ctx.fillStyle = on ? rgba(st.color, 0.75) : 'rgba(150,160,180,0.45)';
        ctx.fillText(on ? 'OPEN' : 'CLOSED', x, y - 12);

        /* 펄스 링 */
        if (on) {
          ctx.strokeStyle = rgba(st.color, 0.30 + pulse * 0.28);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(x, y, 44 + pulse * 4, 0, TAU);
          ctx.stroke();
        }
        if (j.flash > 0) {
          ctx.globalAlpha = clamp(j.flash * 2, 0, 1);
          ctx.fillStyle = rgba(st.color, 0.28);
          roundRect(ctx, x - 40, y - 32, 80, 64, 11);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawJunctions() {
      for (var i = 0; i < junctions.length; i++) {
        var j = junctions[i];
        var on = j.active;
        var x = MAIN_X;
        var y = j.y;
        var pulse = 0.5 + 0.5 * Math.sin(j.pulse);
        var armA = j.side * (Math.PI / 2 + 0.42) * j.flip;

        ctx.save();
        ctx.globalAlpha = on ? 1 : 0.32;

        /* 분기 암 */
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(armA);
        ctx.strokeStyle = on ? (j.flip > 0.1 ? rgba(j.color, 0.95) : 'rgba(180,215,240,0.7)') : 'rgba(120,140,165,0.35)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.lineTo(0, 20);
        ctx.stroke();
        ctx.restore();

        /* 베이스 */
        ctx.fillStyle = 'rgba(8,16,30,0.96)';
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = on ? (j.branch ? rgba(j.color, 0.98) : 'rgba(150,200,235,0.75)') : 'rgba(110,125,150,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, TAU);
        ctx.stroke();

        /* 방향 화살표 */
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(armA);
        ctx.strokeStyle = on ? (j.branch ? C.gold2 : 'rgba(210,240,255,0.9)') : 'rgba(150,165,190,0.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4.5, 4);
        ctx.lineTo(0, 8.5);
        ctx.lineTo(4.5, 4);
        ctx.stroke();
        ctx.restore();

        /* 탭 힌트 */
        if (on) {
          ctx.strokeStyle = j.branch ? rgba(j.color, 0.55 + pulse * 0.35) : 'rgba(140,200,235,' + (0.10 + pulse * 0.10).toFixed(2) + ')';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          ctx.arc(x, y, 26 + (j.branch ? pulse * 4 : 0), 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
          /* 번호 */
          ctx.fillStyle = j.branch ? rgba(j.color, 0.95) : 'rgba(150,190,220,0.55)';
          ctx.font = '800 11px ' + FONT;
          ctx.textAlign = 'center';
          ctx.fillText(String(i + 1), x + 24, y - 18);
        }
        ctx.restore();
      }
    }

    /* ---------------- 5-14. 그리기 : 열차 ---------------- */
    function drawTrainBody(tr, w, h) {
      var col = tr.type === 'express' ? C.gold : tr.color;
      ctx.save();
      ctx.shadowColor = rgba(col, 0.85);
      ctx.shadowBlur = 14;

      var body = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
      body.addColorStop(0, 'rgba(8,18,32,0.98)');
      body.addColorStop(0.5, rgba(col, 0.30));
      body.addColorStop(1, 'rgba(8,18,32,0.98)');
      ctx.fillStyle = body;
      roundRect(ctx, -w / 2, -h / 2, w, h, 7);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.95);
      ctx.lineWidth = 1.8;
      roundRect(ctx, -w / 2, -h / 2, w, h, 7);
      ctx.stroke();
      ctx.shadowBlur = 0;

      /* 전면 유리 (진행 방향 = +y) */
      ctx.fillStyle = rgba(col, 0.55);
      roundRect(ctx, -w / 2 + 5, h / 2 - 13, w - 10, 7, 3);
      ctx.fill();

      /* 측면 창 */
      ctx.fillStyle = 'rgba(200,240,255,0.22)';
      for (var i = 0; i < 2; i++) {
        roundRect(ctx, -w / 2 + 5, -h / 2 + 8 + i * 11, w - 10, 5, 2);
        ctx.fill();
      }

      /* 지붕 라인 */
      ctx.strokeStyle = rgba(col, 0.75);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, -h / 2 + 4);
      ctx.lineTo(w / 2 - 4, -h / 2 + 4);
      ctx.stroke();

      /* 급행 표식 */
      if (tr.type === 'express') {
        ctx.fillStyle = C.gold2;
        ctx.font = '800 7px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('EXP', 0, -h / 2 + 14);
        ctx.strokeStyle = rgba(C.gold, 0.85);
        ctx.lineWidth = 1;
        roundRect(ctx, -w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 9);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTrains() {
      for (var i = 0; i < trains.length; i++) {
        var tr = trains[i];
        if (tr.state === 'gone') { continue; }
        var w = tr.type === 'express' ? 33 : 27;
        var h = tr.type === 'express' ? 50 : 42;
        var col = tr.type === 'express' ? C.gold : tr.color;

        /* 헤드라이트 빔 */
        ctx.save();
        ctx.translate(tr.x, tr.y);
        ctx.rotate(tr.angle - Math.PI / 2);
        ctx.globalCompositeOperation = 'lighter';
        var lg = ctx.createLinearGradient(0, h / 2, 0, h / 2 + 54);
        lg.addColorStop(0, rgba(col, 0.34));
        lg.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(-7, h / 2 - 2);
        ctx.lineTo(7, h / 2 - 2);
        ctx.lineTo(20, h / 2 + 54);
        ctx.lineTo(-20, h / 2 + 54);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        /* 본체 */
        ctx.save();
        ctx.translate(tr.x, tr.y);
        ctx.rotate(tr.angle - Math.PI / 2);
        drawTrainBody(tr, w, h);
        ctx.restore();

        /* 목적지 배지 */
        ctx.save();
        var bx = tr.x + 27;
        var by = tr.y - 2;
        ctx.fillStyle = 'rgba(6,12,24,0.95)';
        ctx.beginPath();
        ctx.arc(bx, by, 9, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = rgba(tr.color, 0.95);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bx, by, 9, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(tr.gate + 1), bx, by + 0.5);
        ctx.restore();

        /* 다음 경로 미리보기 */
        drawProjection(tr);
      }
    }

    function drawProjection(tr) {
      if (!started || over) { return; }
      if (tr.state !== 'main') { return; }
      var y0 = tr.y + 26;
      var yEnd = Math.min(RAIL_END - 4, y0 + 168);
      if (y0 >= yEnd) { return; }

      var nextJ = null;
      for (var i = 0; i < junctions.length; i++) {
        var j = junctions[i];
        if (j.active && j.y > y0 + 2) { nextJ = j; break; }
      }

      ctx.save();
      ctx.setLineDash([2, 7]);
      ctx.lineDashOffset = -tGlobal * 26;
      ctx.lineCap = 'round';

      if (nextJ && nextJ.branch) {
        var c = branchCurve(nextJ);
        ctx.strokeStyle = rgba(nextJ.color, 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(MAIN_X, y0);
        ctx.lineTo(MAIN_X, nextJ.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(c.p0.x, c.p0.y);
        ctx.quadraticCurveTo(c.p1.x, c.p1.y, c.p2.x, c.p2.y);
        ctx.stroke();
      } else {
        ctx.strokeStyle = rgba(tr.color, 0.34);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(MAIN_X, y0);
        ctx.lineTo(MAIN_X, yEnd);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ---------------- 5-15. 그리기 : 파티클 / HUD ---------------- */
    function drawSparks() {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (var i = 0; i < sparks.length; i++) {
        var s = sparks[i];
        var a = clamp(s.life / s.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.w * a;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 0.016, s.y - s.vy * 0.016);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawRings() {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < rings.length; i++) {
        var rg = rings[i];
        var p = 1 - clamp(rg.life / rg.max, 0, 1);
        var r = lerp(rg.r, rg.r1, easeOut(p));
        ctx.globalAlpha = (1 - p) * 0.9;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(0.6, rg.w * (1 - p));
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, r, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTexts() {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < texts.length; i++) {
        var t = texts[i];
        var a = clamp(t.life / t.max, 0, 1);
        var pop = t.max - t.life < 0.12 ? 0.72 + (t.max - t.life) / 0.12 * 0.28 : 1;
        ctx.globalAlpha = Math.min(1, a * 1.55);
        ctx.font = '800 ' + Math.round(t.size * pop) + 'px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(2,4,10,0.7)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }

    function drawHUD() {
      var i;
      var pg = ctx.createLinearGradient(0, 0, 0, 138);
      pg.addColorStop(0, 'rgba(4,8,18,0.88)');
      pg.addColorStop(0.72, 'rgba(4,8,18,0.42)');
      pg.addColorStop(1, 'rgba(4,8,18,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, VW, 138);

      /* SCORE */
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(170,215,240,0.62)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', 16, 26);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '800 27px ' + FONT;
      ctx.fillText(fmt(score), 16, 55);

      /* WAVE */
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(170,215,240,0.62)';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillText('WAVE', VW / 2, 22);
      ctx.fillStyle = feverT > 0 ? C.gold : C.lime;
      ctx.font = '800 24px ' + FONT;
      ctx.fillText(String(wave), VW / 2, 48);

      /* 하트 */
      ctx.textAlign = 'right';
      for (i = 0; i < 3; i++) {
        var hx = VW - 22 - i * 27;
        var hy = 28;
        if (i < hearts) {
          ctx.fillStyle = C.pink;
          heartPath(ctx, hx, hy, 9);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.6)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255,79,216,0.32)';
          ctx.lineWidth = 1.4;
          heartPath(ctx, hx, hy, 9);
          ctx.stroke();
        }
      }

      /* 연속 안전 도착 */
      if (feverT > 0) {
        var fw = VW - 32;
        var fx = 16;
        var fy = 76;
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        roundRect(ctx, fx, fy, fw, 9, 5);
        ctx.fill();
        ctx.fillStyle = C.gold;
        roundRect(ctx, fx, fy, Math.max(5, fw * clamp(feverT / FEVER_TIME, 0, 1)), 9, 5);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.font = '800 10px ' + FONT;
        ctx.fillStyle = C.gold2;
        ctx.fillText('EXPRESS FEVER x2 · SAFETY BUFFER', fx, fy - 5);
        ctx.textAlign = 'right';
        ctx.fillStyle = C.gold;
        ctx.fillText(feverT.toFixed(1) + 's', fx + fw, fy - 5);
      } else {
        ctx.textAlign = 'left';
        ctx.font = '700 9.5px ' + FONT;
        ctx.fillStyle = 'rgba(170,215,240,0.62)';
        ctx.fillText('STREAK', 16, 80);
        for (i = 0; i < FEVER_STREAK; i++) {
          var px = 62 + i * 15;
          var on = i < streak;
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(px, 73, 10, 6, 3) : ctx.rect(px, 73, 10, 6);
          ctx.fillStyle = on ? (i === FEVER_STREAK - 1 ? C.gold : C.lime) : 'rgba(255,255,255,0.13)';
          ctx.fill();
        }
        ctx.textAlign = 'right';
        ctx.font = '700 9.5px ' + FONT;
        ctx.fillStyle = 'rgba(170,215,240,0.62)';
        ctx.fillText('ARRIVALS ' + arrivals + '  ·  MISS ' + misses, VW - 16, 80);
      }

      /* 활성 분기기 */
      ctx.textAlign = 'center';
      ctx.font = '700 9px ' + FONT;
      var live = [];
      for (i = 0; i < junctions.length; i++) {
        if (junctions[i].active) { live.push(i + 1); }
      }
      ctx.fillStyle = 'rgba(160,200,225,0.45)';
      ctx.fillText('JUNCTION ' + live.join(' · ') + ' LIVE · 분기기를 탭', VW / 2, 126);
    }

    function drawFlash() {
      if (flashT <= 0) { return; }
      var a = clamp(flashT / 0.45, 0, 1) * 0.42;
      ctx.fillStyle = rgba(flashColor === C.gold ? C.gold : C.red, a);
      ctx.fillRect(-40, -40, VW + 80, VH + 80);
    }

    function draw() {
      ctx.save();
      if (shakeT > 0) {
        var m = shakeMag * clamp(shakeT / 0.5, 0, 1);
        ctx.translate(rnd(-m, m), rnd(-m, m));
      } else {
        ctx.translate(0, 0);
      }

      if (!backdrop) { backdrop = buildBackdrop(); }
      ctx.drawImage(backdrop, 0, 0, VW, VH);

      drawBranches();
      drawRails();
      drawStations();
      drawJunctions();
      drawTrains();
      drawSparks();
      drawRings();
      drawTexts();

      ctx.restore();

      drawHUD();
      drawFlash();

      /* 비네트 */
      var vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.32, VW / 2, VH / 2, VH * 0.74);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.52)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);

      /* 스캔라인 */
      ctx.save();
      ctx.globalAlpha = 0.04;
      ctx.fillStyle = '#9ad8ff';
      for (var y = 0; y < VH; y += 4) {
        ctx.fillRect(0, y, VW, 1);
      }
      ctx.restore();
    }

    /* ---------------- 5-16. 루프 ---------------- */
    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) { dt = 0.06; }
      if (dt < 0) { dt = 0; }
      fpsAcc += dt;
      fpsFrames++;
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsAcc = 0;
        fpsFrames = 0;
      }
      if (!paused) { update(dt); }
      draw();
    }

    /* ---------------- 5-17. 입력 ---------------- */
    function toggleJunction(i) {
      var j = junctions[i];
      if (!j || !started || paused || over) { return false; }
      if (!j.active) {
        addText(MAIN_X, j.y - 40, 'JUNCTION CLOSED', 'rgba(180,190,210,0.8)', 11, 0.8);
        return false;
      }
      j.branch = !j.branch;
      j.flash = 0.4;
      SFX.tapSwitch(j.branch);
      return j.branch;
    }

    function onPointerDown(e) {
      if (e && e.button !== undefined && e.button > 0) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      var best = -1;
      var bestD = 999;
      for (var i = 0; i < junctions.length; i++) {
        var j = junctions[i];
        if (!j.active) { continue; }
        var dx = p.x - MAIN_X;
        var dy = p.y - j.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < 54 && d < bestD) { bestD = d; best = i; }
      }
      if (best >= 0) { toggleJunction(best); }
      if (e && e.cancelable) { e.preventDefault(); }
    }

    function onKey(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Enter') {
        if (!started || over) {
          startRun();
          SFX.unlock();
        }
        e.preventDefault();
        return;
      }
      if (e.key >= '1' && e.key <= '4') {
        toggleJunction(parseInt(e.key, 10) - 1);
        e.preventDefault();
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && !paused) {
        if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(true); }
        setPaused(true);
      }
    }

    /* ---------------- 5-18. 시작 / 일시정지 / 종료 ---------------- */
    function startRun() {
      trains = [];
      sparks = [];
      texts = [];
      rings = [];
      score = 0;
      hearts = 3;
      wave = 1;
      arrivals = 0;
      streak = 0;
      misses = 0;
      expressCount = 0;
      feverT = 0;
      shakeT = 0;
      flashT = 0;
      coinsEarned = 0;
      spawnT = 1.1;
      runTime = 0;
      resetJunctions();
      over = false;
      started = true;
      paused = false;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
    }

    function setPaused(v) {
      v = !!v;
      if (paused === v) { return; }
      paused = v;
      pauseVeil.hidden = !v;
      if (!v) { lastTs = 0; }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', v ? 'true' : 'false'); }
      } catch (e) { }
    }

    function restart() {
      var wasPaused = paused;
      pauseVeil.hidden = true;
      paused = false;
      startRun();
      lastTs = 0;
      if (wasPaused) {
        try {
          var btn = document.getElementById('glStagePauseBtn');
          if (btn) { btn.setAttribute('aria-pressed', 'false'); }
        } catch (e) { }
      }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      try { styleEl.parentNode && styleEl.parentNode.removeChild(styleEl); } catch (e) { }
      try { host.parentNode && host.parentNode.removeChild(host); } catch (e) { }
      trains = []; sparks = []; texts = []; rings = [];
      backdrop = null;
    }

    /* ---------------- 5-19. 이벤트 ---------------- */
    startBtn.addEventListener('click', function () { startRun(); });
    resumeBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      setPaused(false);
    });
    pauseRestartBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      restart();
    });
    pauseQuitBtn.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); }
      else if (typeof A.exit === 'function') { A.exit(); }
    });
    retryBtn.addEventListener('click', function () { restart(); });
    overQuitBtn.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); }
      else if (typeof A.exit === 'function') { A.exit(); }
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    /* ---------------- 5-20. 시작 ---------------- */
    resize();
    resetJunctions();
    startVeil.hidden = false;
    pauseVeil.hidden = true;
    overVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 5-21. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: restart,
      resize: resize,
      __qa: function () {
        var list = [];
        for (var i = 0; i < trains.length; i++) {
          list.push({
            y: Math.round(trains[i].y), x: Math.round(trains[i].x),
            type: trains[i].type, gate: trains[i].gate, state: trains[i].state
          });
        }
        var js = [];
        for (var k = 0; k < junctions.length; k++) {
          js.push({ y: junctions[k].y, branch: junctions[k].branch, active: junctions[k].active, flip: Math.round(junctions[k].flip * 100) / 100 });
        }
        return {
          started: started, paused: paused, over: over,
          score: score, hearts: hearts, wave: wave, arrivals: arrivals,
          streak: streak, misses: misses, fever: feverT, express: expressCount,
          fps: Math.round(fpsAvg), coins: coinsEarned,
          trains: list, junctions: js,
          best: (typeof A.getBest === 'function') ? (A.getBest() || 0) : bestScore
        };
      },
      __qaStart: startRun,
      __qaClear: function () { trains = []; return true; },
      __qaAutoSpawn: function (v) { autoSpawn = !!v; return autoSpawn; },
      __qaSpawn: function (gate, type, y) {
        var tr = spawnTrain({ gate: (gate === undefined ? 0 : gate), type: type || 'normal', y: y });
        return { y: tr.y, gate: tr.gate, type: tr.type };
      },
      __qaTap: function (i) { return toggleJunction(i); },
      __qaDeliver: function (gate) {
        var j = junctions[gate];
        if (!j) { return false; }
        if (!j.active) { return false; }
        spawnTrain({ gate: gate, y: j.y - 18, type: 'normal' });
        j.branch = true;
        return true;
      },
      __qaGateXY: function (i) { return { x: MAIN_X, y: junctions[i].y }; },
      __qaStationXY: function (i) { return { x: STATIONS[i].x, y: STATIONS[i].y }; },
      __qaCrash: function () {
        var y0 = 470;
        var a = spawnTrain({ gate: 0, y: y0 });
        var b = spawnTrain({ gate: 1, y: y0 + 20 });
        a.speed = 60;
        b.speed = 60;
        checkCollisions();
        return true;
      },
      __qaFever: function () { startFever(); },
      __qaSetWave: function (n) { wave = clamp(n, 1, 15); syncActiveJunctions(); return wave; },
      __qaFast: function (sec) {
        var t = 0;
        var step = 1 / 60;
        while (t < (sec || 1)) { update(step); t += step; }
        return true;
      },
      __qaOver: function () { hearts = 0; endRun(); },
      __qaTouch: function (vx, vy) { return toVirtual(vx, vy); }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 6. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-railway',
    name: '네온 레일웨이: 신호등 관제',
    icon: '\uD83D\uDE82',
    genre: '퍼즐',
    desc: '네온 철도 간선을 내려오는 색깔 열차를 분기기 탭으로 자기 색 역에 배달하는 실시간 관제 퍼즐. 열차 1대를 태우면 분기기는 자동 직진 복귀 · 다른 색 역/추돌은 하트 -1(3하트) · 5대 연속 안전 도착 → EXPRESS FEVER 8초(점수 ×2·황금 레일·안전 버퍼) · 웨이브마다 분기기 2→4개·급행 열차 증가.',
    accents: ['#4de8ff', '#8dffc0'],
    keywords: '철도 기차 열차 레일 분기기 신호 관제 퍼즐 네온 디스패치 railway train switch signal control puzzle dispatch',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
