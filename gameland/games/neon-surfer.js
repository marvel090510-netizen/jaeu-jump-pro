/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON SURFER RAID — WAVE RIDER  (id: neon-surfer)
 * ----------------------------------------------------------------------------
 *  v4.7 신작 1호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *
 *  규칙
 *    · 시간에 따라 굽이치는 네온 사인파 파도 위를 달리는 실시간 서핑.
 *    · 홀드(터치/마우스/Space) = 크라우치 + 다운힐 가속 · 게이지 충전
 *    · 놓기 = 파도 마루에서 높이 점프 (충전 + 마루 근접도에 비례)
 *    · 공중 홀드 = 360° 백플립 회전 트릭, 놓으면 회전 정지 → 착지 각도 조절
 *    · 착지 시 파도 기울기와 보드 각도가 맞으면 PERFECT LANDING 부스트
 *    · 부스트 링 통과 = 속도/점수 상승 · 암초/네온 상어는 점프로 회피(하트 3)
 *    · 트릭 5연속 착지 → TIDAL FEVER 8초 (황금 파도 · 무적 · 점수 ×2)
 *
 *  연출
 *    · 정적 배경/능선 캐시(60fps) · 파도 포말 트레일 · 물보라 파티클
 *    · 신스웨이브 WebAudio (점프/플립 틱/퍼펙트 차임/부스트/피버)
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

  var WATER_Y = 566;          /* 파도 기준선 */
  var SURF_X = 136;           /* 서퍼 고정 화면 x */
  var GRAVITY = 1560;         /* 공중 중력 */
  var SPIN_SPEED = 7.0;       /* 공중 회전 속도(rad/s) */
  var FEVER_TIME = 8.0;
  var FEVER_TRICKS = 5;
  var HIT_INVULN = 1.7;
  var BASE_SPEED = 232;
  var MAX_SPEED = 640;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#c8faff',
    pink: '#ff4fd8',
    violet: '#a98bff',
    gold: '#ffd45c',
    gold2: '#fff3b0',
    lime: '#8dffc0',
    red: '#ff5470',
    orange: '#ff9a3c',
    blue: '#4a7dff',
    ink: '#04060f',
    ink2: '#080d20',
    sea1: '#0a2a4a',
    sea2: '#04101f',
    white: '#eef9ff'
  };

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeIn(t) { return t * t; }
  function nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function normAngle(a) {
    a = a % TAU;
    if (a > Math.PI) { a -= TAU; }
    if (a < -Math.PI) { a += TAU; }
    return a;
  }

  function roundRect(c2, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c2.beginPath();
    c2.moveTo(x + r, y);
    c2.arcTo(x + w, y, x + w, y + h, r);
    c2.arcTo(x + w, y + h, x, y + h, r);
    c2.arcTo(x, y + h, x, y, r);
    c2.arcTo(x, y, x + w, y, r);
    c2.closePath();
  }

  function poly(c2, pts) {
    c2.beginPath();
    for (var i = 0; i < pts.length; i++) {
      if (i === 0) { c2.moveTo(pts[i][0], pts[i][1]); }
      else { c2.lineTo(pts[i][0], pts[i][1]); }
    }
    c2.closePath();
  }

  function star(c2, x, y, r1, r2, n, rot) {
    c2.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = rot + i * Math.PI / n;
      var rr = (i % 2 === 0) ? r1 : r2;
      var px = x + Math.cos(a) * rr;
      var py = y + Math.sin(a) * rr;
      if (i === 0) { c2.moveTo(px, py); } else { c2.lineTo(px, py); }
    }
    c2.closePath();
  }

  /* ==========================================================================
   * 2. 사운드 (신스웨이브)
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
          master.gain.value = 0.36;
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
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.4);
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
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.12), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.04);
    }

    function waveSfx(dur, vol, freqA, freqB, hp) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime;
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freqA, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(80, freqB), t0 + dur);
      f.Q.value = 1.1;
      var h = c.createBiquadFilter();
      h.type = 'highpass';
      h.frequency.value = hp || 260;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.16), t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(h);
      h.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }

    function unlock() { ac(); }

    function jump(power) {
      var p = clamp(power || 0.5, 0, 1);
      tone(220 + p * 160, 0.26, 'triangle', 0.13, 620 + p * 320);
      waveSfx(0.24, 0.10, 2400, 700, 500);
    }
    function tick(step) {
      var scale = [523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1174.7, 1318.5];
      tone(scale[step % scale.length], 0.15, 'sine', 0.10, scale[step % scale.length] * 1.02);
      tone(scale[step % scale.length] * 2, 0.09, 'triangle', 0.035);
    }
    function landPerfect() {
      tone(659.3, 0.16, 'triangle', 0.12, 659.3);
      tone(987.8, 0.20, 'sine', 0.11, 987.8, 0.06);
      tone(1318.5, 0.34, 'sine', 0.10, 1318.5, 0.12);
      waveSfx(0.20, 0.09, 3200, 1200, 800);
    }
    function landGood() {
      tone(523.3, 0.14, 'triangle', 0.09, 523.3);
      tone(784.0, 0.18, 'sine', 0.07, 784.0, 0.05);
    }
    function landBad() {
      tone(190, 0.30, 'sawtooth', 0.10, 70);
      waveSfx(0.42, 0.16, 900, 220, 120);
    }
    function ring() {
      tone(880, 0.10, 'square', 0.07, 1320);
      tone(1320, 0.16, 'sine', 0.09, 1760, 0.05);
    }
    function hit() {
      tone(140, 0.34, 'square', 0.13, 50);
      waveSfx(0.44, 0.20, 1300, 180, 100);
    }
    function fever() {
      var seq = [523.3, 659.3, 784.0, 1046.5, 1318.5, 1568.0];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.30, 'triangle', 0.11, seq[i] * 1.01, i * 0.07);
      }
      waveSfx(0.6, 0.10, 400, 4000, 300);
    }
    function coin() {
      tone(1046.5, 0.09, 'square', 0.06, 1046.5);
      tone(1568.0, 0.14, 'sine', 0.07, 1568.0, 0.05);
    }
    function over() {
      var seq = [523.3, 466.2, 392.0, 311.1];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.34, 'triangle', 0.10, seq[i] * 0.995, i * 0.13);
      }
    }

    return {
      unlock: unlock, jump: jump, tick: tick, landPerfect: landPerfect,
      landGood: landGood, landBad: landBad, ring: ring, hit: hit,
      fever: fever, coin: coin, over: over
    };
  }

  /* ==========================================================================
   * 3. 파도 함수 (시간에 따라 흐르는 사인파)
   * ========================================================================== */
  var waveT = 0;

  function surfaceY(wx) {
    var a = Math.sin(wx * 0.0088 + waveT * 0.84) * 74;
    var b = Math.sin(wx * 0.0195 - waveT * 1.34) * 24;
    var c = Math.sin(wx * 0.039 + waveT * 2.05) * 6.5;
    return WATER_Y + a + b + c;
  }

  function surfaceSlope(wx) {
    return (surfaceY(wx + 2) - surfaceY(wx - 2)) / 4;
  }

  /* ==========================================================================
   * 4. 허브 카드 프리뷰 — 파도 위 네온 서퍼
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) * 0.001;

    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#120a2e');
    g.addColorStop(0.45, '#1a0f3c');
    g.addColorStop(0.72, '#0a1a34');
    g.addColorStop(1, '#04060f');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 네온 태양 */
    var sx = w * 0.72, sy = h * 0.30, sr = Math.min(w, h) * 0.17;
    var sg = c2.createRadialGradient(sx, sy, 0, sx, sy, sr * 1.5);
    sg.addColorStop(0, 'rgba(255,79,216,0.55)');
    sg.addColorStop(1, 'rgba(255,79,216,0)');
    c2.fillStyle = sg;
    c2.fillRect(sx - sr * 1.6, sy - sr * 1.6, sr * 3.2, sr * 3.2);
    c2.fillStyle = 'rgba(255,154,60,0.55)';
    c2.beginPath(); c2.arc(sx, sy, sr, 0, TAU); c2.fill();
    c2.strokeStyle = 'rgba(255,79,216,0.8)';
    c2.lineWidth = 2;
    for (var i = 0; i < 4; i++) {
      var yy = sy + sr * 0.18 + i * sr * 0.24;
      c2.beginPath(); c2.moveTo(sx - sr, yy); c2.lineTo(sx + sr, yy); c2.stroke();
    }

    /* 파도 */
    var wy = h * 0.62;
    c2.beginPath();
    c2.moveTo(0, h);
    for (var x = 0; x <= w; x += 4) {
      var y = wy + Math.sin(x / w * 9 + t * 1.4) * h * 0.055 + Math.sin(x / w * 17 - t * 2.1) * h * 0.022;
      c2.lineTo(x, y);
    }
    c2.lineTo(w, h);
    c2.closePath();
    var wg = c2.createLinearGradient(0, wy - 20, 0, h);
    wg.addColorStop(0, 'rgba(77,232,255,0.32)');
    wg.addColorStop(0.5, 'rgba(20,80,150,0.42)');
    wg.addColorStop(1, 'rgba(4,10,24,0.9)');
    c2.fillStyle = wg;
    c2.fill();
    c2.strokeStyle = 'rgba(200,250,255,0.9)';
    c2.lineWidth = 2;
    c2.beginPath();
    for (var x2 = 0; x2 <= w; x2 += 4) {
      var y2 = wy + Math.sin(x2 / w * 9 + t * 1.4) * h * 0.055 + Math.sin(x2 / w * 17 - t * 2.1) * h * 0.022;
      if (x2 === 0) { c2.moveTo(x2, y2); } else { c2.lineTo(x2, y2); }
    }
    c2.stroke();

    /* 포말 */
    for (var k = 0; k < 22; k++) {
      var fx = (k * 37 + t * 60) % w;
      var fy = wy + Math.sin(fx / w * 9 + t * 1.4) * h * 0.055 - 4;
      c2.fillStyle = 'rgba(220,255,255,' + (0.14 + (k % 3) * 0.10) + ')';
      c2.beginPath(); c2.arc(fx, fy, 1 + (k % 3), 0, TAU); c2.fill();
    }

    /* 서퍼 (작게, 살짝 기울여) */
    var px = w * 0.36, py = wy + Math.sin(px / w * 9 + t * 1.4) * h * 0.055;
    var lean = Math.cos(px / w * 9 + t * 1.4) * 0.5;
    c2.save();
    c2.translate(px, py);
    c2.rotate(lean);
    c2.strokeStyle = '#ff4fd8';
    c2.lineWidth = 2.4;
    c2.beginPath(); c2.moveTo(-16, 6); c2.lineTo(16, 6); c2.stroke();
    c2.fillStyle = '#4de8ff';
    c2.beginPath(); c2.arc(0, -6, 4.8, 0, TAU); c2.fill();
    c2.strokeStyle = 'rgba(200,250,255,0.85)';
    c2.lineWidth = 2;
    c2.beginPath(); c2.moveTo(0, -2); c2.lineTo(-2, 5); c2.stroke();
    c2.restore();

    c2.strokeStyle = 'rgba(255,212,92,0.5)';
    c2.lineWidth = 1.6;
    c2.beginPath(); c2.arc(w * 0.68, h * 0.44, 15, 0, TAU); c2.stroke();
    c2.fillStyle = 'rgba(255,212,92,0.12)';
    c2.beginPath(); c2.arc(w * 0.68, h * 0.44, 15, 0, TAU); c2.fill();
  }

  /* ==========================================================================
   * 5. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 5-1. 스타일 ---------------- */
    var CSS = [
      '.nsr-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nsr-host [hidden]{display:none !important;}',
      '.nsr-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nsr-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:16px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(77,232,255,0.16),',
      'rgba(4,6,15,0.9) 55%,rgba(4,6,15,0.97));}',
      '.nsr-card{width:min(436px,100%);max-height:96%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(12,22,48,0.97),rgba(6,7,18,0.98));',
      'border:1.5px solid rgba(77,232,255,0.5);box-shadow:0 0 34px rgba(77,232,255,0.18),0 0 70px rgba(255,79,216,0.12);}',
      '.nsr-ico{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(77,232,255,0.7));}',
      '.nsr-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
      'background:linear-gradient(90deg,#4de8ff,#ff4fd8,#ffd45c);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nsr-sub{margin-top:5px;font-size:10.5px;letter-spacing:2.2px;color:#a9e9ff;opacity:0.85;}',
      '.nsr-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#cfd6ee;}',
      '.nsr-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;font-size:12.5px;line-height:1.72;color:#aeb9d8;}',
      '.nsr-rules li{display:flex;gap:8px;margin-bottom:3px;}',
      '.nsr-rules b{color:#4de8ff;font-weight:700;flex:0 0 auto;}',
      '.nsr-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:14px 18px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff 55%,#ff4fd8);box-shadow:0 6px 24px rgba(77,232,255,0.3);}',
      '.nsr-btn:active{transform:scale(0.965);}',
      '.nsr-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;border:1px solid rgba(77,232,255,0.45);',
      'background:rgba(77,232,255,0.08);color:#d6f6ff;font-size:14px;font-weight:700;cursor:pointer;}',
      '.nsr-btn2:active{transform:scale(0.97);}',
      '.nsr-note{margin-top:10px;font-size:11px;line-height:1.6;color:#8b8fae;}',
      '.nsr-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
      '.nsr-stat{padding:10px 8px;border-radius:12px;background:rgba(77,232,255,0.07);border:1px solid rgba(77,232,255,0.18);}',
      '.nsr-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#a6d8e8;}',
      '.nsr-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nsr-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;color:#ffe08a;}',
      '.nsr-over-title.fever{background:linear-gradient(90deg,#ffd45c,#fff3b0,#ffd45c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;text-shadow:0 0 22px rgba(255,212,92,0.4);}',
      '.nsr-pause-ico{font-size:40px;}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nsr-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nsr-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nsr-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 5-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nsr-veil');
    var startCard = el('div', 'nsr-card');
    startCard.appendChild(el('div', 'nsr-ico', '\uD83C\uDF0A'));
    startCard.appendChild(el('div', 'nsr-title', '네온 서퍼 레이드'));
    startCard.appendChild(el('div', 'nsr-sub', 'WAVE RIDER · ENDLESS NEON SURF'));
    startCard.appendChild(el('div', 'nsr-desc',
      '굽이치는 네온 파도 위를 달리는 실시간 서핑. ' +
      '홀드로 가속·충전하고, 마루에서 놓아 높이 점프한 뒤 ' +
      '공중에서 회전해 파도 결에 맞춰 착지하세요.'));
    var rules = el('ul', 'nsr-rules');
    var ruleData = [
      ['홀드', '크라우치 + 다운힐 가속 · 점프 게이지 충전'],
      ['놓기', '파도 마루에서 높이 점프 (마루일수록 강하게)'],
      ['공중 홀드', '360° 백플립 회전 · 놓으면 회전 정지'],
      ['착지', '파도 기울기와 보드 각도 일치 → PERFECT 부스트'],
      ['링', '부스트 링 통과 → 속도 + 점수'],
      ['회피', '암초 · 네온 상어는 점프로 (하트 3)'],
      ['FEVER', '트릭 5연속 → 8초 황금 파도 · 무적 · ×2']
    ];
    for (var i = 0; i < ruleData.length; i++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[i][0]));
      li.appendChild(el('span', '', ruleData[i][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nsr-btn', '\u25B6 파도 타기 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nsr-note',
      '화면 아무 곳이나 홀드 · Space 홀드/놓기 · 한 판 최대 ' + MAX_COINS + '코인'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 5-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nsr-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nsr-card');
    pauseCard.appendChild(el('div', 'nsr-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nsr-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nsr-desc', '파도가 잠시 멈췄어요. 다시 달릴 준비가 되면 이어서!'));
    var resumeBtn = el('button', 'nsr-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nsr-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nsr-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 5-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nsr-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'nsr-card');
    var overIco = el('div', 'nsr-ico', '\uD83C\uDF0A');
    overCard.appendChild(overIco);
    var overTitle = el('div', 'nsr-title', 'WAVE RIDE END');
    overCard.appendChild(overTitle);
    var overSub = el('div', 'nsr-sub', 'NEON SURFER RAID');
    overCard.appendChild(overSub);
    var overStats = el('div', 'nsr-stats');
    var overScoreVal = el('strong', '', '0');
    var overDistVal = el('strong', '', '0 m');
    var overTrickVal = el('strong', '', '0');
    var overCoinVal = el('strong', '', '0');
    var statDefs = [
      ['SCORE', overScoreVal], ['DISTANCE', overDistVal],
      ['BEST TRICKS', overTrickVal], ['COINS', overCoinVal]
    ];
    for (var s = 0; s < statDefs.length; s++) {
      var st = el('div', 'nsr-stat');
      st.appendChild(el('span', '', statDefs[s][0]));
      st.appendChild(statDefs[s][1]);
      overStats.appendChild(st);
    }
    overCard.appendChild(overStats);
    var overBest = el('div', 'nsr-note', '');
    overCard.appendChild(overBest);
    var retryBtn = el('button', 'nsr-btn', '\u21BA 다시 타기');
    retryBtn.type = 'button';
    overCard.appendChild(retryBtn);
    var overQuitBtn = el('button', 'nsr-btn2', '\u2190 포털로');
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
    var tGlobal = 0;
    var runTime = 0;

    var worldX = 0;
    var speed = BASE_SPEED;
    var distance = 0;
    var score = 0;
    var hearts = 3;
    var bestTricks = 0;
    var ringPass = 0;
    var totalTricks = 0;
    var trickCombo = 0;
    var feverT = 0;
    var feverCount = 0;
    var invuln = 0;
    var boostT = 0;
    var hitFlash = 0;
    var shakeT = 0;
    var shakeAmp = 0;
    var charge = 0;
    var holding = false;
    var tipT = 0;
    var coinsEarned = 0;

    var surfer = {
      x: 0, y: 0, vy: 0, rot: 0, air: false, launchLean: 0,
      airTime: 0, spinHeld: false, lastSlope: 0, leaning: 0
    };

    var rings = [];
    var reefs = [];
    var sharks = [];
    var sprays = [];
    var sparks = [];
    var texts = [];
    var trail = [];

    var nextRingX = 520;
    var nextReefX = 900;
    var nextSharkX = 2000;

    var bgCache = null;
    var ridgeCache = null;
    var ridgeW = 0;
    var bgW = 0;
    var scaleK = 1;

    /* ---------------- 5-6. 배경 캐시 ---------------- */
    function buildBG() {
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      bgW = Math.max(2, Math.round(VW));
      bgCache = document.createElement('canvas');
      bgCache.width = Math.round(VW * dpr);
      bgCache.height = Math.round(VH * dpr);
      var b = bgCache.getContext('2d');
      b.setTransform(dpr, 0, 0, dpr, 0, 0);

      var g = b.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#0a0620');
      g.addColorStop(0.34, '#1b0a38');
      g.addColorStop(0.55, '#2a0f44');
      g.addColorStop(0.72, '#0c2440');
      g.addColorStop(1, '#04060f');
      b.fillStyle = g;
      b.fillRect(0, 0, VW, VH);

      /* 별 */
      var seed = 12345;
      function rng() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
      for (var i = 0; i < 120; i++) {
        var sx = rng() * VW;
        var sy = rng() * (VH * 0.55);
        var sr = 0.5 + rng() * 1.6;
        b.fillStyle = 'rgba(210,240,255,' + (0.18 + rng() * 0.55) + ')';
        b.beginPath(); b.arc(sx, sy, sr, 0, TAU); b.fill();
      }

      /* 네온 태양 */
      var sunX = VW * 0.72;
      var sunY = VH * 0.30;
      var sunR = 74;
      var halo = b.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 2.6);
      halo.addColorStop(0, 'rgba(255,79,216,0.34)');
      halo.addColorStop(0.5, 'rgba(255,79,216,0.10)');
      halo.addColorStop(1, 'rgba(255,79,216,0)');
      b.fillStyle = halo;
      b.fillRect(sunX - sunR * 2.8, sunY - sunR * 2.8, sunR * 5.6, sunR * 5.6);

      var sg = b.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      sg.addColorStop(0, '#ffe08a');
      sg.addColorStop(0.45, '#ff9a3c');
      sg.addColorStop(1, '#ff2fa8');
      b.fillStyle = sg;
      b.beginPath(); b.arc(sunX, sunY, sunR, 0, TAU); b.fill();
      b.fillStyle = 'rgba(20,6,30,0.55)';
      for (var k = 0; k < 7; k++) {
        var sy2 = sunY + sunR * 0.05 + k * sunR * 0.145;
        var hh = 1.4 + k * 0.55;
        b.fillRect(sunX - sunR - 4, sy2, sunR * 2 + 8, hh);
      }

      /* 수평선 글로우 */
      var hg = b.createLinearGradient(0, WATER_Y - 150, 0, WATER_Y + 40);
      hg.addColorStop(0, 'rgba(77,232,255,0)');
      hg.addColorStop(0.75, 'rgba(77,232,255,0.16)');
      hg.addColorStop(1, 'rgba(169,139,255,0.06)');
      b.fillStyle = hg;
      b.fillRect(0, WATER_Y - 150, VW, 190);

      /* 능선 캐시 (주기 함수 → 이음새 자연스럽게) */
      ridgeW = VW * 2;
      ridgeCache = document.createElement('canvas');
      ridgeCache.width = Math.round(ridgeW * dpr);
      ridgeCache.height = Math.round(300 * dpr);
      var r = ridgeCache.getContext('2d');
      r.setTransform(dpr, 0, 0, dpr, 0, 0);

      function ridgeH(x) {
        var u = x / ridgeW * TAU;
        return 46 + Math.sin(u * 2) * 22 + Math.sin(u * 5 + 1.2) * 11 + Math.sin(u * 9 + 0.4) * 4;
      }

      r.beginPath();
      r.moveTo(0, 300);
      for (var x = 0; x <= ridgeW; x += 4) {
        r.lineTo(x, 190 - ridgeH(x));
      }
      r.lineTo(ridgeW, 300);
      r.closePath();
      var rg = r.createLinearGradient(0, 60, 0, 300);
      rg.addColorStop(0, 'rgba(17,8,34,0.97)');
      rg.addColorStop(0.55, 'rgba(9,6,22,0.98)');
      rg.addColorStop(1, 'rgba(5,4,14,0.99)');
      r.fillStyle = rg;
      r.fill();
      r.strokeStyle = 'rgba(169,139,255,0.55)';
      r.lineWidth = 1.2;
      r.stroke();

      /* 능선 위 네온 글로우 */
      r.globalAlpha = 0.16;
      r.strokeStyle = 'rgba(77,232,255,0.9)';
      r.lineWidth = 6;
      r.beginPath();
      for (var x3 = 0; x3 <= ridgeW; x3 += 4) {
        var yy3 = 190 - ridgeH(x3);
        if (x3 === 0) { r.moveTo(x3, yy3); } else { r.lineTo(x3, yy3); }
      }
      r.stroke();
      r.globalAlpha = 1;
    }

    /* ---------------- 5-7. 리사이즈 ---------------- */
    function resize() {
      var rect = host.getBoundingClientRect();
      var w = Math.max(1, rect.width);
      var h = Math.max(1, rect.height);
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      var scale = Math.min(w / VW, h / VH);
      canvas.style.width = Math.round(VW * scale) + 'px';
      canvas.style.height = Math.round(VH * scale) + 'px';
      canvas.width = Math.max(2, Math.round(VW * scale * dpr));
      canvas.height = Math.max(2, Math.round(VH * scale * dpr));
      scaleK = scale * dpr;
      ctx.setTransform(scaleK, 0, 0, scaleK, 0, 0);
      ctx.imageSmoothingEnabled = true;
      buildBG();
    }

    /* ---------------- 5-8. 파티클 ---------------- */
    function addSpray(x, y, vx, vy, n, color, size) {
      for (var i = 0; i < n; i++) {
        if (sprays.length > 240) { break; }
        sprays.push({
          x: x + rnd(-6, 6), y: y + rnd(-4, 4),
          vx: vx + rnd(-70, 70), vy: vy + rnd(-130, 40),
          life: rnd(0.3, 0.85), max: 0.85,
          size: size || rnd(1.2, 3.4),
          color: color || '#c8faff', g: rnd(280, 620)
        });
      }
    }

    function addSpark(x, y, n, color, power) {
      for (var i = 0; i < n; i++) {
        if (sparks.length > 200) { break; }
        var a = rnd(0, TAU);
        var sp = rnd(30, power || 200);
        sparks.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rnd(0.25, 0.8), max: 0.8, size: rnd(1.2, 3), color: color || C.cyan
        });
      }
    }

    function addText(x, y, text, color, size, life) {
      if (texts.length > 30) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color || C.cyan2,
        size: size || 18, life: life || 1.0, max: life || 1.0, vy: -34
      });
    }

    /* ---------------- 5-9. 스폰 ---------------- */
    function spawnRing(wx) {
      var sy = surfaceY(wx);
      var h = rnd(72, 152);
      rings.push({ x: wx, y: sy - h, r: 33, pulse: rnd(0, TAU), got: false });
    }

    function spawnReef(wx) {
      var sy = surfaceY(wx);
      reefs.push({
        x: wx, y: sy, h: rnd(40, 62), w: rnd(18, 27),
        seed: rnd(0, 100), passed: false, dead: false
      });
    }

    function spawnShark(wx) {
      var sy = surfaceY(wx);
      sharks.push({
        x: wx, y: sy + 10, vx: -rnd(90, 150), vy: -rnd(430, 560),
        rot: 0, life: 2.6, alive: true, r: 24
      });
    }

    function spawnAhead() {
      var horizon = worldX + VW + 260;
      while (nextRingX < horizon) {
        /* 암초와 겹치지 않게 */
        var clash = false;
        for (var i = 0; i < reefs.length; i++) {
          if (Math.abs(reefs[i].x - nextRingX) < 90) { clash = true; break; }
        }
        if (!clash) { spawnRing(nextRingX); }
        nextRingX += rnd(560, 880) - Math.min(180, distance * 0.05);
      }
      while (nextReefX < horizon) {
        var clash2 = false;
        for (var j = 0; j < rings.length; j++) {
          if (!rings[j].got && Math.abs(rings[j].x - nextReefX) < 80) { clash2 = true; break; }
        }
        if (!clash2) { spawnReef(nextReefX); }
        nextReefX += rnd(700, 1080) - Math.min(220, distance * 0.06);
      }
      while (nextSharkX < horizon) {
        if (distance > 90) { spawnShark(nextSharkX); }
        nextSharkX += rnd(1300, 2100) - Math.min(340, distance * 0.08);
      }
    }

    /* ---------------- 5-10. 런 초기화 ---------------- */
    function resetRun() {
      worldX = 0;
      speed = BASE_SPEED;
      distance = 0;
      score = 0;
      hearts = 3;
      bestTricks = 0;
      totalTricks = 0;
      trickCombo = 0;
      feverT = 0;
      feverCount = 0;
      invuln = 0;
      boostT = 0;
      hitFlash = 0;
      shakeT = 0;
      shakeAmp = 0;
      charge = 0;
      holding = false;
      tipT = 0;
      coinsEarned = 0;
      ringPass = 0;
      runTime = 0;
      rings = [];
      reefs = [];
      sharks = [];
      sprays = [];
      sparks = [];
      texts = [];
      trail = [];
      nextRingX = 520;
      nextReefX = 940;
      nextSharkX = 2100;
      surfer.x = 0;
      surfer.y = surfaceY(0) - 9;
      surfer.vy = 0;
      surfer.rot = 0;
      surfer.air = false;
      surfer.airTime = 0;
      surfer.leaning = 0;
      score = 0;
      over = false;
      overVeil.hidden = true;
      startVeil.hidden = true;
      pauseVeil.hidden = true;
      spawnAhead();
    }

    function startRun() {
      resetRun();
      started = true;
      lastTs = 0;
      SFX.unlock();
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      addText(SURF_X + 10, 300, 'GO!', C.gold, 30, 0.9);
      addSpray(SURF_X, surfer.y + 8, -80, -50, 16, C.cyan2, 2.4);
    }

    /* ---------------- 5-11. 점프 / 착지 ---------------- */
    function doJump() {
      if (!started || paused || over || surfer.air) { return; }
      var slope = surfaceSlope(worldX);
      var crest = clamp(1 - Math.abs(slope) / 1.15, 0, 1);
      var power = clamp(charge, 0, 1);
      var vy = -(300 + power * 340 + crest * 300);
      surfer.air = true;
      surfer.vy = vy;
      surfer.airTime = 0;
      surfer.rot = 0;
      surfer.launchLean = Math.atan(slope);
      surfer.spinHeld = false;
      surfer._qTick = 0;
      speed = Math.min(MAX_SPEED, speed + 16 + power * 22);
      charge = 0;
      addSpray(SURF_X, surfer.y + 10, -40, 60, 14 + Math.round(power * 10), C.cyan2, 2.6);
      addText(SURF_X + 24, surfer.y - 30, crest > 0.6 ? 'BIG AIR!' : 'JUMP', crest > 0.6 ? C.gold : C.cyan2, 16, 0.7);
      SFX.jump(power * 0.6 + crest * 0.4);
      shakeT = Math.max(shakeT, 0.16);
      shakeAmp = Math.max(shakeAmp, 3);
    }

    function judgeLanding() {
      var slope = surfaceSlope(worldX);
      var slopeA = Math.atan(slope);
      var rider = surfer.launchLean + surfer.rot;
      var err = Math.abs(normAngle(rider - slopeA));
      var tricks = Math.floor((Math.abs(surfer.rot) + 0.02) / TAU);
      var mult = feverT > 0 ? 2 : 1;
      var pts = 0;

      surfer.air = false;
      surfer.vy = 0;
      surfer.rot = 0;
      surfer.airTime = 0;

      if (tricks > 0) {
        totalTricks += tricks;
        if (totalTricks > bestTricks) { bestTricks = totalTricks; }
        pts += tricks * 300 * mult;
        addText(SURF_X + 20, surfer.y - 46, (tricks > 1 ? tricks + 'x ' : '') + 'TRICK +' + fmt(tricks * 300 * mult), C.violet, 16, 0.9);
        addSpark(SURF_X, surfer.y - 10, 12 + tricks * 4, C.violet, 170);
      }

      if (err < 0.30) {
        /* PERFECT */
        trickCombo += Math.max(1, tricks);
        pts += 250 * mult;
        boostT = Math.max(boostT, 1.6);
        speed = Math.min(MAX_SPEED, speed + 52);
        addText(SURF_X + 10, surfer.y - 70, 'PERFECT LANDING', C.gold, 20, 1.05);
        addText(SURF_X + 10, surfer.y - 46, 'BOOST +' + fmt(250 * mult), C.gold2, 14, 0.9);
        addSpark(SURF_X, surfer.y + 4, 26, C.gold, 240);
        addSpray(SURF_X, surfer.y + 8, -120, -40, 24, C.gold2, 2.8);
        SFX.landPerfect();
        shakeT = Math.max(shakeT, 0.2);
        shakeAmp = Math.max(shakeAmp, 4);
        hitFlash = 0;
      } else if (err < 0.85) {
        /* GOOD */
        trickCombo += Math.max(1, tricks);
        pts += 80 * mult;
        speed = Math.min(MAX_SPEED, speed + 16);
        addText(SURF_X + 16, surfer.y - 58, 'GOOD LANDING', C.cyan2, 16, 0.8);
        addSpark(SURF_X, surfer.y + 4, 12, C.cyan, 170);
        addSpray(SURF_X, surfer.y + 8, -90, -20, 14, C.cyan2, 2.2);
        SFX.landGood();
      } else {
        /* WIPEOUT */
        trickCombo = 0;
        speed = Math.max(BASE_SPEED * 0.55, speed * 0.5);
        addText(SURF_X + 10, surfer.y - 54, 'WIPEOUT!', C.red, 20, 1.0);
        addSpray(SURF_X, surfer.y + 10, -160, -120, 40, C.cyan2, 3.4);
        addSpark(SURF_X, surfer.y + 6, 18, C.red, 210);
        SFX.landBad();
        shakeT = Math.max(shakeT, 0.34);
        shakeAmp = Math.max(shakeAmp, 8);
        hitFlash = 0.24;
        invuln = Math.max(invuln, 0.7);
        surfer.leaning = rnd(-0.9, 0.9);
      }

      score += pts;

      if (trickCombo >= FEVER_TRICKS && feverT <= 0) {
        startFever();
      }
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverCount++;
      trickCombo = 0;
      addText(210, 320, 'TIDAL FEVER!', C.gold, 30, 1.5);
      addText(210, 352, 'GOLDEN WAVE · INVINCIBLE · ×2', C.gold2, 14, 1.5);
      addSpark(SURF_X, surfer.y, 46, C.gold, 300);
      SFX.fever();
      shakeT = Math.max(shakeT, 0.4);
      shakeAmp = Math.max(shakeAmp, 7);
    }

    /* ---------------- 5-12. 피격 ---------------- */
    function damage(kind, x, y) {
      if (invuln > 0 || feverT > 0 || over) { return; }
      hearts--;
      invuln = HIT_INVULN;
      hitFlash = 0.34;
      shakeT = Math.max(shakeT, 0.42);
      shakeAmp = Math.max(shakeAmp, 10);
      speed = Math.max(BASE_SPEED * 0.5, speed * 0.52);
      trickCombo = 0;
      addText(SURF_X + 16, y - 40, kind === 'shark' ? 'SHARK BITE!' : 'REEF HIT!', C.red, 18, 1.0);
      addSpray(x, y, -150, -110, 34, C.cyan2, 3.2);
      addSpark(x, y, 20, C.red, 240);
      SFX.hit();
      if (hearts <= 0) {
        endRun();
      }
    }

    function endRun() {
      if (over) { return; }
      over = true;
      holding = false;
      charge = 0;
      surfer.air = false;
      feverT = 0;
      SFX.over();

      var distM = Math.floor(distance);
      var prevBest = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;
      var newBest = false;
      if (typeof A.setBest === 'function') {
        newBest = !!A.setBest(distM);
      }
      coinsEarned = clamp(Math.round(score / 760), 1, MAX_COINS);
      if (score < 200) { coinsEarned = 1; }
      if (typeof A.addCoins === 'function') { A.addCoins(coinsEarned, '서퍼 레이드'); }

      overTitle.textContent = newBest ? 'NEW DISTANCE!' : 'WAVE RIDE END';
      overTitle.className = 'nsr-over-title' + (newBest ? ' fever' : '');
      overScoreVal.textContent = fmt(score);
      overDistVal.textContent = distM + ' m';
      overTrickVal.textContent = String(bestTricks) + '회';
      overCoinVal.textContent = '+' + coinsEarned;
      overBest.textContent = newBest
        ? '최고 거리 갱신! ' + fmt(prevBest) + ' m → ' + fmt(distM) + ' m'
        : '최고 거리 ' + fmt(prevBest) + ' m · 보유 코인은 포털에 저장돼요';
      overVeil.hidden = false;
    }

    /* ---------------- 5-13. 업데이트 ---------------- */
    function update(dt) {
      /* 배경/파도 시간은 시작 전에도 흐른다 */
      waveT += dt;
      tGlobal += dt;

      /* 파티클 */
      var i;
      for (i = sprays.length - 1; i >= 0; i--) {
        var sp = sprays[i];
        sp.life -= dt;
        if (sp.life <= 0) { sprays.splice(i, 1); continue; }
        sp.vy += (sp.g || 400) * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }
      for (i = sparks.length - 1; i >= 0; i--) {
        var sk = sparks[i];
        sk.life -= dt;
        if (sk.life <= 0) { sparks.splice(i, 1); continue; }
        sk.vx *= (1 - 1.6 * dt);
        sk.vy = sk.vy * (1 - 1.6 * dt) + 120 * dt;
        sk.x += sk.vx * dt;
        sk.y += sk.vy * dt;
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.life -= dt;
        if (tx.life <= 0) { texts.splice(i, 1); continue; }
        tx.y += tx.vy * dt;
        tx.vy *= (1 - 1.1 * dt);
      }
      if (shakeT > 0) { shakeT -= dt; if (shakeT <= 0) { shakeT = 0; shakeAmp = 0; } }
      if (hitFlash > 0) { hitFlash = Math.max(0, hitFlash - dt); }
      if (boostT > 0) { boostT = Math.max(0, boostT - dt); }

      if (!started || paused || over) {
        if (!started) {
          /* 시작 전 잔잔한 파도 위 서퍼 */
          surfer.y = surfaceY(0) - 9 + Math.sin(tGlobal * 1.4) * 2;
        }
        return;
      }

      runTime += dt;
      if (tipT < 7) { tipT += dt; }
      if (invuln > 0) { invuln = Math.max(0, invuln - dt); }

      /* FEVER */
      if (feverT > 0) {
        feverT = Math.max(0, feverT - dt);
        if (feverT === 0) {
          addText(210, 300, 'FEVER OVER', C.gold2, 18, 1.0);
        }
      }

      /* 속도 목표 */
      var targetSpeed = BASE_SPEED + Math.min(245, distance * 0.30);
      if (boostT > 0) { targetSpeed += 105; }
      if (feverT > 0) { targetSpeed += 55; }

      var slope = surfaceSlope(worldX);

      if (surfer.air) {
        /* 공중 */
        surfer.airTime += dt;
        if (holding) {
          surfer.rot += SPIN_SPEED * dt;
          surfer.spinHeld = true;
          var before = Math.floor(Math.abs(surfer.rot) / (TAU / 4));
          if (before !== surfer._qTick) {
            surfer._qTick = before;
            SFX.tick(before);
            addSpark(SURF_X + Math.sin(surfer.rot) * 10, surfer.y, 3, C.cyan2, 90);
          }
        }
        surfer.vy += GRAVITY * dt;
        surfer.y += surfer.vy * dt;
        speed += (targetSpeed - speed) * 0.5 * dt;

        var sy = surfaceY(worldX);
        if (surfer.vy > 0 && surfer.y >= sy - 9) {
          surfer.y = sy - 9;
          judgeLanding();
          addSpray(SURF_X, surfer.y + 9, -90, -30, 12, C.cyan2, 2.6);
        }
      } else {
        /* 파도 위 */
        if (holding) {
          charge = Math.min(1, charge + dt * 1.55);
          speed += (170 + Math.max(0, slope) * 210) * dt;
          if (Math.random() < dt * 26) {
            addSpray(SURF_X - 14, surfer.y + 8, -speed * 0.5, -40, 1, C.cyan2, rnd(1.2, 2.6));
          }
        } else {
          speed += (targetSpeed - speed) * 0.75 * dt;
        }
        /* 다운힐 가속 / 업힐 감속 */
        speed += slope * 62 * dt;
        speed = clamp(speed, BASE_SPEED * 0.45, MAX_SPEED);

        worldX += speed * dt;
        distance += speed * dt / 12;

        /* 파도 트레일 */
        var lean = Math.atan(slope);
        surfer.leaning = lerp(surfer.leaning, lean, Math.min(1, dt * 12));
        surfer.x = 0;
        surfer.y = surfaceY(worldX) - 9;

        trail.push({ wx: worldX, y: surfer.y + 8, life: 0.55, max: 0.55 });
        if (trail.length > 110) { trail.shift(); }

        if (Math.random() < dt * 34) {
          addSpray(SURF_X - 16, surfer.y + 9, -speed * 0.55, -rnd(20, 80), 1, C.cyan2, rnd(1, 2.4));
        }
      }

      /* 공중에서도 전진 */
      if (surfer.air) {
        worldX += speed * dt;
        distance += speed * dt / 12;
        trail.push({ wx: worldX, y: surfer.y + 10, life: 0.5, max: 0.5, air: true });
        if (trail.length > 110) { trail.shift(); }
      }

      /* 트레일 수명 */
      for (i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= dt;
        if (trail[i].life <= 0) { trail.splice(i, 1); }
      }

      /* 점수 (거리 기반) */
      var mult = feverT > 0 ? 2 : 1;
      score += speed * dt * 0.42 * mult;

      /* 화면 흔들림 감쇠 */
      if (shakeAmp > 0) { shakeAmp = Math.max(0, shakeAmp - dt * 22); }

      /* 링 / 암초 / 상어 갱신 */
      spawnAhead();

      var sx = SURF_X;
      var sySurf = surfer.y;

      for (i = rings.length - 1; i >= 0; i--) {
        var rg = rings[i];
        if (rg.x < worldX - 80) { rings.splice(i, 1); continue; }
        if (rg.got) { continue; }
        var rScreen = rg.x - worldX + SURF_X;
        /* 링은 화면 좌표에서 서퍼와 판정 */
        if (Math.abs(rScreen - SURF_X - 10) < 30 && Math.abs((rg.y - 0) - (sySurf - 52)) < 46) {
          rg.got = true;
          ringPass++;
          var rp = 150 * mult;
          score += rp;
          speed = Math.min(MAX_SPEED, speed + 34);
          addText(SURF_X + 22, rg.y - 20, 'RING +' + fmt(rp), C.cyan2, 16, 0.95);
          addSpark(rScreen - 10, rg.y, 22, C.cyan2, 220);
          addSpray(rScreen - 10, rg.y, -50, -40, 12, C.gold2, 2.2);
          SFX.ring();
        }
      }

      for (i = reefs.length - 1; i >= 0; i--) {
        var rf = reefs[i];
        if (rf.x < worldX - 120) { reefs.splice(i, 1); continue; }
        var rx = rf.x - worldX + SURF_X;
        if (rx < -80 || rx > VW + 80) { continue; }
        if (rf.dead) { continue; }
        var reefTop = surfaceY(rf.x) - rf.h;
        /* 통과 판정: 서퍼 x가 암초 x를 지나면 */
        if (!rf.passed && worldX > rf.x) {
          rf.passed = true;
          if (sySurf + 12 < reefTop + 4) {
            score += 120 * mult;
            addText(SURF_X + 14, sySurf - 42, 'CLEAN HOP +' + fmt(120 * mult), C.lime, 14, 0.85);
          }
        }
        if (Math.abs(worldX - rf.x) < 20 && sySurf + 10 > reefTop) {
          if (feverT > 0) {
            rf.dead = true;
            score += 200 * mult;
            addSpark(rx, reefTop + 10, 26, C.gold, 260);
            addText(SURF_X + 12, sySurf - 40, 'SMASH +' + fmt(200 * mult), C.gold, 15, 0.9);
          } else {
            damage('reef', SURF_X + 6, sySurf);
            rf.dead = true;
          }
        }
      }

      for (i = sharks.length - 1; i >= 0; i--) {
        var sh = sharks[i];
        sh.life -= dt;
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.vy += 780 * dt;
        sh.rot = Math.atan2(sh.vy, sh.vx) * 0.45;
        if (sh.life <= 0 || sh.y > surfaceY(sh.x) + 160) { sharks.splice(i, 1); continue; }
        var shx = sh.x - worldX + SURF_X;
        if (shx < -100 || shx > VW + 100) { continue; }
        var dx = (shx - SURF_X - 4);
        var dy = (sh.y - (sySurf - 20));
        if (Math.sqrt(dx * dx + dy * dy) < 34) {
          if (feverT > 0) {
            score += 260 * mult;
            addSpark(shx, sh.y, 30, C.gold, 280);
            addText(SURF_X + 10, sySurf - 56, 'SHARK DOWN +' + fmt(260 * mult), C.gold, 15, 1.0);
            sharks.splice(i, 1);
          } else {
            damage('shark', shx, sh.y);
            sharks.splice(i, 1);
          }
        }
      }

      /* 화면 밖 정리 */
      if (rings.length > 26) { rings.splice(0, rings.length - 26); }
      if (reefs.length > 26) { reefs.splice(0, reefs.length - 26); }

      /* 서퍼 화면 좌표 갱신 (충돌용) */
      surfer.x = SURF_X;
    }

    /* ---------------- 5-14. 배경/파도 그리기 ---------------- */
    function drawBackdrop() {
      /* 고정 하늘 */
      if (bgCache) {
        ctx.drawImage(bgCache, 0, 0, VW, VH);
      } else {
        ctx.fillStyle = C.ink;
        ctx.fillRect(0, 0, VW, VH);
      }
      /* 수평선 네온 라인 */
      var hz = ctx.createLinearGradient(0, 0, VW, 0);
      hz.addColorStop(0, 'rgba(77,232,255,0)');
      hz.addColorStop(0.25, 'rgba(77,232,255,0.35)');
      hz.addColorStop(0.6, 'rgba(169,139,255,0.4)');
      hz.addColorStop(1, 'rgba(255,79,216,0)');
      ctx.strokeStyle = hz;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, WATER_Y - 118);
      ctx.lineTo(VW, WATER_Y - 118);
      ctx.stroke();
      /* 태양 글로우 펄스 (동적, 가볍게) */
      var pulse = 0.5 + 0.5 * Math.sin(tGlobal * 1.1);
      ctx.globalAlpha = 0.10 + pulse * 0.08;
      var sunX = VW * 0.72;
      var sunY = VH * 0.30;
      var gg = ctx.createRadialGradient(sunX, sunY, 40, sunX, sunY, 150);
      gg.addColorStop(0, 'rgba(255,79,216,0.9)');
      gg.addColorStop(1, 'rgba(255,79,216,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
      ctx.globalAlpha = 1;
    }

    function wavePath(offsetX, ampScale, phase, baseline) {
      var base = worldX - SURF_X;
      ctx.beginPath();
      ctx.moveTo(-4, VH + 4);
      for (var x = -4; x <= VW + 4; x += 5) {
        var wx = base + x + offsetX;
        var y = surfaceY(wx + phase);
        y = baseline + (y - WATER_Y) * ampScale;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(VW + 4, VH + 4);
      ctx.closePath();
    }

    function drawWater() {
      var base = worldX - SURF_X;
      /* 뒤쪽 파도 (깊이감) */
      var sy = surfaceY(worldX);
      wavePath(58, 0.62, 140, sy + 34);
      var backG = ctx.createLinearGradient(0, sy - 30, 0, VH);
      backG.addColorStop(0, 'rgba(90,60,180,0.30)');
      backG.addColorStop(0.5, 'rgba(30,40,110,0.42)');
      backG.addColorStop(1, 'rgba(3,6,18,0.95)');
      ctx.fillStyle = backG;
      ctx.fill();

      /* 메인 파도 */
      ctx.beginPath();
      ctx.moveTo(-4, VH + 4);
      var firstY = 0;
      for (var x = -4; x <= VW + 4; x += 4) {
        var wx = base + x;
        var y = surfaceY(wx);
        if (x === -4 || firstY === 0) { firstY = y; }
        ctx.lineTo(x, y);
      }
      ctx.lineTo(VW + 4, VH + 4);
      ctx.closePath();
      var mg = ctx.createLinearGradient(0, WATER_Y - 120, 0, VH);
      if (feverT > 0) {
        mg.addColorStop(0, 'rgba(255,224,138,0.55)');
        mg.addColorStop(0.25, 'rgba(255,168,74,0.44)');
        mg.addColorStop(0.62, 'rgba(128,66,28,0.56)');
        mg.addColorStop(1, 'rgba(24,12,6,0.97)');
      } else {
        mg.addColorStop(0, 'rgba(77,232,255,0.34)');
        mg.addColorStop(0.22, 'rgba(52,120,220,0.32)');
        mg.addColorStop(0.6, 'rgba(14,42,80,0.62)');
        mg.addColorStop(1, 'rgba(3,8,20,0.97)');
      }
      ctx.fillStyle = mg;
      ctx.fill();

      /* 크레스트 네온 라인 */
      var lg = ctx.createLinearGradient(0, 0, VW, 0);
      if (feverT > 0) {
        lg.addColorStop(0, '#ffe08a');
        lg.addColorStop(0.5, '#fff3b0');
        lg.addColorStop(1, '#ff9a3c');
      } else {
        lg.addColorStop(0, 'rgba(200,250,255,0.95)');
        lg.addColorStop(0.4, '#4de8ff');
        lg.addColorStop(0.75, '#a98bff');
        lg.addColorStop(1, '#ff4fd8');
      }
      ctx.strokeStyle = lg;
      ctx.lineWidth = feverT > 0 ? 3.2 : 2.4;
      ctx.beginPath();
      for (var x2 = -4; x2 <= VW + 4; x2 += 4) {
        var y2 = surfaceY(base + x2);
        if (x2 === -4) { ctx.moveTo(x2, y2); } else { ctx.lineTo(x2, y2); }
      }
      ctx.stroke();

      /* 포말: 마루 근처 밝은 점 + 크레스트 하이라이트 */
      for (var k = 0; k < 52; k++) {
        var fx = ((k * 43 + worldX * 0.5) % (VW + 40)) - 20;
        var wy = surfaceY(base + fx);
        var sl = surfaceSlope(base + fx);
        var feather = clamp(1 - Math.abs(sl) * 1.6, 0, 1);
        var a = 0.10 + feather * 0.42 + Math.sin(tGlobal * 4 + k) * 0.05;
        ctx.fillStyle = 'rgba(225,252,255,' + Math.max(0.04, a) + ')';
        ctx.beginPath();
        ctx.arc(fx, wy - 1.5 + Math.sin(tGlobal * 3 + k * 1.7) * 1.6, 0.8 + feather * 2.2, 0, TAU);
        ctx.fill();
      }

      /* 심해 반짝임 */
      ctx.globalAlpha = 0.22;
      for (var q = 0; q < 16; q++) {
        var qx = ((q * 61 + worldX * 0.25) % (VW + 60)) - 30;
        var qy = WATER_Y + 40 + ((q * 37) % 220);
        ctx.fillStyle = feverT > 0 ? 'rgba(255,212,92,0.8)' : 'rgba(77,232,255,0.7)';
        ctx.fillRect(qx, qy, 10 + (q % 4) * 6, 1.2);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- 5-15. 오브젝트 그리기 ---------------- */
    function drawRings() {
      for (var i = 0; i < rings.length; i++) {
        var rg = rings[i];
        var sx = rg.x - worldX + SURF_X;
        if (sx < -60 || sx > VW + 60 || rg.got) { continue; }
        var pulse = 0.5 + 0.5 * Math.sin(tGlobal * 3 + rg.pulse);
        ctx.save();
        ctx.translate(sx, rg.y);
        ctx.strokeStyle = feverT > 0 ? 'rgba(255,212,92,0.95)' : 'rgba(255,212,92,0.85)';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, rg.r + pulse * 2, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = feverT > 0 ? 'rgba(255,243,176,0.9)' : 'rgba(77,232,255,0.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, rg.r - 5 + pulse * 2, 0, TAU);
        ctx.stroke();
        /* 회전하는 별 3개 */
        for (var k = 0; k < 3; k++) {
          var a = tGlobal * 1.8 + k * TAU / 3;
          var px = Math.cos(a) * (rg.r + pulse * 2);
          var py = Math.sin(a) * (rg.r + pulse * 2);
          ctx.fillStyle = 'rgba(255,243,176,0.95)';
          ctx.beginPath();
          ctx.arc(px, py, 2.4, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 0.13 + pulse * 0.08;
        ctx.fillStyle = feverT > 0 ? 'rgba(255,212,92,0.9)' : 'rgba(77,232,255,0.9)';
        ctx.beginPath();
        ctx.arc(0, 0, rg.r + 4, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.restore();
      }
    }

    function drawReefs() {
      for (var i = 0; i < reefs.length; i++) {
        var rf = reefs[i];
        var sx = rf.x - worldX + SURF_X;
        if (sx < -70 || sx > VW + 70) { continue; }
        var baseY = surfaceY(rf.x);
        ctx.save();
        ctx.translate(sx, baseY);
        if (rf.dead) { ctx.globalAlpha = 0.25; }
        /* 암초 뿌리 */
        ctx.fillStyle = 'rgba(20,16,46,0.95)';
        poly(ctx, [[-rf.w, 6], [-rf.w * 0.4, -rf.h * 0.55], [0, -rf.h], [rf.w * 0.5, -rf.h * 0.4], [rf.w, 6]]);
        ctx.fill();
        ctx.strokeStyle = feverT > 0 ? 'rgba(255,212,92,0.8)' : 'rgba(255,79,216,0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        /* 네온 이끼 점 */
        ctx.fillStyle = 'rgba(255,79,216,0.6)';
        for (var k = 0; k < 4; k++) {
          ctx.beginPath();
          ctx.arc(-rf.w * 0.4 + k * rf.w * 0.26, -rf.h * (0.2 + (k % 3) * 0.22), 1.4, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawSharks() {
      for (var i = 0; i < sharks.length; i++) {
        var sh = sharks[i];
        var sx = sh.x - worldX + SURF_X;
        if (sx < -80 || sx > VW + 80) { continue; }
        ctx.save();
        ctx.translate(sx, sh.y);
        ctx.rotate(sh.rot);
        /* 몸통 */
        ctx.fillStyle = '#12203f';
        ctx.beginPath();
        ctx.moveTo(-24, 0);
        ctx.quadraticCurveTo(-6, -13, 16, -2);
        ctx.lineTo(26, -8);
        ctx.lineTo(20, 2);
        ctx.quadraticCurveTo(0, 12, -24, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(77,232,255,0.95)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        /* 지느러미 */
        ctx.fillStyle = 'rgba(77,232,255,0.7)';
        poly(ctx, [[-2, -6], [4, -20], [10, -5]]);
        ctx.fill();
        /* 눈 */
        ctx.fillStyle = '#ff5470';
        ctx.beginPath(); ctx.arc(-12, -3, 2.2, 0, TAU); ctx.fill();
        /* 꼬리 */
        ctx.strokeStyle = 'rgba(169,139,255,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(21, 0); ctx.lineTo(32, -7); ctx.moveTo(21, 0); ctx.lineTo(33, 6);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawTrail() {
      if (trail.length < 2) { return; }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var i = trail.length - 1; i > 0; i--) {
        var a = trail[i].life / trail[i].max;
        if (a <= 0) { continue; }
        var x1 = SURF_X - (worldX - trail[i].wx);
        var x2 = SURF_X - (worldX - trail[i - 1].wx);
        if (x1 < -40) { continue; }
        ctx.globalAlpha = a * (trail[i].air ? 0.22 : 0.34);
        ctx.strokeStyle = feverT > 0 ? 'rgba(255,243,176,0.95)' : 'rgba(77,232,255,0.95)';
        ctx.lineWidth = 1.2 + a * (trail[i].air ? 2.4 : 3.6);
        ctx.beginPath();
        ctx.moveTo(x2, trail[i - 1].y);
        ctx.lineTo(x1, trail[i].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawSurfer() {
      var angle;
      if (surfer.air) {
        angle = surfer.launchLean + surfer.rot;
      } else {
        angle = surfer.leaning;
      }
      var y = surfer.y;
      var x = SURF_X;
      var crouch = surfer.air ? 0 : charge * 5;

      /* 보드 그림자 */
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#020817';
      ctx.beginPath();
      ctx.ellipse(x, y + 8, 24, 4.4, angle * 0.5, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      /* 보드 */
      var bg2 = ctx.createLinearGradient(-26, 0, 26, 0);
      if (feverT > 0) {
        bg2.addColorStop(0, '#fff3b0');
        bg2.addColorStop(0.5, '#ffd45c');
        bg2.addColorStop(1, '#ff9a3c');
      } else {
        bg2.addColorStop(0, '#4de8ff');
        bg2.addColorStop(0.55, '#a98bff');
        bg2.addColorStop(1, '#ff4fd8');
      }
      ctx.beginPath();
      ctx.moveTo(-25, 0);
      ctx.quadraticCurveTo(-6, 6.5, 25, -0.5);
      ctx.quadraticCurveTo(-6, 1.6, -25, 0);
      ctx.closePath();
      ctx.fillStyle = bg2;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      /* 보드 네온 라인 */
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-18, 1.6);
      ctx.quadraticCurveTo(0, 4.4, 18, 0.6);
      ctx.stroke();

      /* 다리 */
      ctx.strokeStyle = '#0c2d46';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5, 0.5); ctx.lineTo(-2, -10 + crouch * 0.25);
      ctx.moveTo(4, 0.5); ctx.lineTo(1, -9 + crouch * 0.2);
      ctx.stroke();
      ctx.strokeStyle = '#4de8ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, 0.5); ctx.lineTo(-2, -10 + crouch * 0.25);
      ctx.stroke();

      /* 몸통 */
      ctx.strokeStyle = '#eaf7ff';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(-1, -9 + crouch * 0.2);
      ctx.lineTo(3, -24 + crouch);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(77,232,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-0.4, -11 + crouch * 0.2);
      ctx.lineTo(2.6, -23 + crouch);
      ctx.stroke();

      /* 팔 */
      ctx.strokeStyle = '#dff4ff';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, -21 + crouch);
      ctx.lineTo(-11, -15 + crouch + (surfer.air ? -5 : 0));
      ctx.moveTo(2, -21 + crouch);
      ctx.lineTo(13, -26 + crouch + (surfer.air ? 4 : 0));
      ctx.stroke();

      /* 머리 */
      ctx.fillStyle = '#ffd45c';
      ctx.beginPath();
      ctx.arc(4.4, -30 + crouch, 5.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(4,12,24,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(6,16,30,0.9)';
      ctx.beginPath();
      ctx.ellipse(6.4, -30.6 + crouch, 2.4, 1.7, 0.12, 0, TAU);
      ctx.fill();

      /* 충전 글로우 */
      if (!surfer.air && charge > 0.05) {
        ctx.globalAlpha = 0.22 + charge * 0.4;
        ctx.strokeStyle = charge > 0.85 ? '#ffd45c' : '#4de8ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(1, -14, 16 + charge * 8, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      /* 공중 회전 잔상 */
      if (surfer.air && Math.abs(surfer.rot) > 0.5) {
        ctx.save();
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = C.cyan2;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y - 14, 22, angle - 0.9, angle);
        ctx.stroke();
        ctx.restore();
      }

      /* 무적 깜빡임 */
      if (invuln > 0 && Math.floor(invuln * 12) % 2 === 0) {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = '#ff5470';
        ctx.beginPath();
        ctx.arc(x, y - 16, 20, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    /* ---------------- 5-16. 파티클 그리기 ---------------- */
    function drawParticles() {
      var i;
      for (i = 0; i < sprays.length; i++) {
        var sp = sprays[i];
        var a = clamp(sp.life / sp.max, 0, 1);
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * a, 0, TAU);
        ctx.fill();
      }
      for (i = 0; i < sparks.length; i++) {
        var sk = sparks[i];
        var a2 = clamp(sk.life / sk.max, 0, 1);
        ctx.globalAlpha = a2;
        ctx.strokeStyle = sk.color;
        ctx.lineWidth = sk.size * a2;
        ctx.beginPath();
        ctx.moveTo(sk.x, sk.y);
        ctx.lineTo(sk.x - sk.vx * 0.02, sk.y - sk.vy * 0.02);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- 5-17. HUD ---------------- */
    function heartPath(x, y, s) {
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.72);
      ctx.bezierCurveTo(x - s * 1.35, y - s * 0.12, x - s * 0.55, y - s * 1.05, x, y - s * 0.35);
      ctx.bezierCurveTo(x + s * 0.55, y - s * 1.05, x + s * 1.35, y - s * 0.12, x, y + s * 0.72);
      ctx.closePath();
    }

    function drawHUD() {
      /* 상단 패널 */
      var pg = ctx.createLinearGradient(0, 0, 0, 118);
      pg.addColorStop(0, 'rgba(4,8,20,0.78)');
      pg.addColorStop(1, 'rgba(4,8,20,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, VW, 118);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      /* 점수 */
      ctx.fillStyle = 'rgba(169,233,255,0.72)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', 16, 26);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '800 27px ' + FONT;
      ctx.fillText(fmt(score), 16, 54);

      /* 거리 */
      ctx.fillStyle = 'rgba(169,233,255,0.72)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('DISTANCE', 148, 26);
      ctx.fillStyle = '#4de8ff';
      ctx.font = '800 22px ' + FONT;
      ctx.fillText(Math.floor(distance) + ' m', 148, 52);

      /* 하트 */
      ctx.textAlign = 'right';
      for (var i = 0; i < 3; i++) {
        var hx = VW - 22 - i * 26;
        var hy = 26;
        if (i < hearts) {
          ctx.fillStyle = '#ff4fd8';
          heartPath(hx, hy, 9);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255,79,216,0.32)';
          ctx.lineWidth = 1.4;
          heartPath(hx, hy, 9);
          ctx.stroke();
        }
      }

      /* 속도 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(169,233,255,0.72)';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillText('SPEED', VW - 16, 56);
      ctx.fillStyle = boostT > 0 ? '#ffd45c' : '#8dffc0';
      ctx.font = '800 17px ' + FONT;
      ctx.fillText(Math.round(speed / 6) + ' km/h', VW - 16, 76);

      /* 속도 게이지 */
      var gw = 92, gx = VW - 16 - gw, gy = 84;
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      roundRect(ctx, gx, gy, gw, 5, 3);
      ctx.fill();
      var gp = clamp((speed - BASE_SPEED * 0.4) / (MAX_SPEED - BASE_SPEED * 0.4), 0, 1);
      var vg = ctx.createLinearGradient(gx, 0, gx + gw, 0);
      vg.addColorStop(0, '#4de8ff');
      vg.addColorStop(0.6, '#a98bff');
      vg.addColorStop(1, '#ff4fd8');
      ctx.fillStyle = vg;
      roundRect(ctx, gx, gy, Math.max(3, gw * gp), 5, 3);
      ctx.fill();

      /* 홀드/트릭 (좌하단) */
      if (started && !over) {
        var cw = 108, cx = 16, cy = VH - 26;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        roundRect(ctx, cx, cy, cw, 7, 4);
        ctx.fill();
        var cg = ctx.createLinearGradient(cx, 0, cx + cw, 0);
        cg.addColorStop(0, '#4de8ff');
        cg.addColorStop(1, '#ffd45c');
        ctx.fillStyle = cg;
        roundRect(ctx, cx, cy, Math.max(2, cw * charge), 7, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(200,250,255,0.75)';
        ctx.textAlign = 'left';
        ctx.font = '700 9.5px ' + FONT;
        ctx.fillText(holding && !surfer.air ? 'CHARGING' : (surfer.air ? 'AIR · HOLD=SPIN' : 'HOLD · RELEASE=JUMP'), cx, cy - 6);

        /* 트릭 콤보 */
        if (trickCombo > 0 || feverT > 0) {
          ctx.textAlign = 'left';
          ctx.font = '800 14px ' + FONT;
          ctx.fillStyle = feverT > 0 ? '#ffd45c' : '#a98bff';
          ctx.fillText(feverT > 0 ? 'TIDAL FEVER ×2' : ('TRICK COMBO ' + trickCombo + '/' + FEVER_TRICKS), cx, VH - 52);
        }
      }

      /* 피버 게이지 */
      if (feverT > 0) {
        var fw = VW - 32;
        var fx = 16;
        var fy = 96;
        ctx.fillStyle = 'rgba(255,212,92,0.18)';
        roundRect(ctx, fx, fy, fw, 9, 5);
        ctx.fill();
        var fg = ctx.createLinearGradient(fx, 0, fx + fw, 0);
        fg.addColorStop(0, '#fff3b0');
        fg.addColorStop(1, '#ff9a3c');
        ctx.fillStyle = fg;
        roundRect(ctx, fx, fy, Math.max(3, fw * (feverT / FEVER_TIME)), 9, 5);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe08a';
        ctx.font = '800 10px ' + FONT;
        ctx.fillText('TIDAL FEVER ' + feverT.toFixed(1) + 's', VW / 2, fy + 7.5);
      }

      /* 초반 팁 */
      if (started && !over && tipT < 6.5) {
        var a = clamp(6.5 - tipT, 0, 1);
        ctx.globalAlpha = a * 0.9;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(4,10,22,0.72)';
        roundRect(ctx, 60, VH - 118, VW - 120, 30, 10);
        ctx.fill();
        ctx.fillStyle = '#c8faff';
        ctx.font = '700 12px ' + FONT;
        ctx.fillText(surfer.air ? '공중 홀드 = 회전 · 놓으면 정지' : '홀드 = 가속/충전 · 놓으면 점프', VW / 2, VH - 98);
        ctx.globalAlpha = 1;
      }
    }

    /* ---------------- 5-18. 텍스트 그리기 ---------------- */
    function drawTexts() {
      ctx.textAlign = 'center';
      for (var i = 0; i < texts.length; i++) {
        var tx = texts[i];
        var a = clamp(tx.life / tx.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.font = '800 ' + tx.size + 'px ' + FONT;
        ctx.fillStyle = 'rgba(4,8,18,0.55)';
        ctx.fillText(tx.text, tx.x + 1.5, tx.y + 1.5);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    /* ---------------- 5-19. 렌더 ---------------- */
    function draw() {
      ctx.setTransform(scaleK, 0, 0, scaleK, 0, 0);

      /* 화면 흔들림 */
      var shx = 0, shy = 0;
      if (shakeT > 0 && shakeAmp > 0) {
        shx = rnd(-shakeAmp, shakeAmp);
        shy = rnd(-shakeAmp, shakeAmp);
      }
      ctx.save();
      ctx.translate(shx, shy);

      drawBackdrop();
      drawWater();
      drawTrail();
      drawRings();
      drawReefs();
      drawSharks();
      drawSurfer();
      drawParticles();
      drawTexts();
      ctx.restore();

      /* 피격 붉은 플래시 */
      if (hitFlash > 0) {
        ctx.globalAlpha = hitFlash * 1.4;
        ctx.fillStyle = '#ff2a4a';
        ctx.fillRect(0, 0, VW, VH);
        ctx.globalAlpha = 1;
      }

      /* 피버 황금 비네트 */
      if (feverT > 0) {
        var fv = ctx.createRadialGradient(VW / 2, VH / 2, 120, VW / 2, VH / 2, 480);
        fv.addColorStop(0, 'rgba(255,212,92,0)');
        fv.addColorStop(1, 'rgba(255,154,60,0.22)');
        ctx.fillStyle = fv;
        ctx.fillRect(0, 0, VW, VH);
      }

      drawHUD();
    }

    /* ---------------- 5-20. 루프 ---------------- */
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
      if (!paused) {
        update(dt);
      } else {
        /* 일시정지 중에도 텍스트/파티클은 정지 */
      }
      draw();
    }

    /* ---------------- 5-21. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) { return { x: -999, y: -999 }; }
      return {
        x: (clientX - r.left) / r.width * VW,
        y: (clientY - r.top) / r.height * VH
      };
    }

    function pressStart() {
      if (!started || paused || over) { return; }
      if (!holding) {
        holding = true;
        if (surfer.air) { surfer.spinHeld = true; }
      }
    }

    function pressEnd() {
      if (!started || paused || over) { return; }
      if (holding && !surfer.air) {
        /* 릴리즈 = 점프 */
        doJump();
      }
      holding = false;
    }

    function onPointerDown(e) {
      if (e && e.button !== undefined && e.button > 0) { return; }
      pressStart();
      if (e && e.cancelable) { e.preventDefault(); }
      try {
        if (canvas.setPointerCapture && e.pointerId !== undefined) {
          canvas.setPointerCapture(e.pointerId);
        }
      } catch (err) { }
    }

    function onPointerUp(e) {
      pressEnd();
      if (e && e.cancelable) { e.preventDefault(); }
    }

    function onPointerCancel() {
      holding = false;
    }

    function onKey(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Enter') {
        if (!started || paused || over) { return; }
        if (!e.repeat) { pressStart(); }
        e.preventDefault();
      }
    }

    function onKeyUp(e) {
      if (e.code === 'Space' || e.key === ' ' || e.key === 'ArrowUp' || e.key === 'Enter') {
        pressEnd();
        e.preventDefault();
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && !paused) {
        if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(true); }
        setPaused(true);
      }
    }

    /* ---------------- 5-22. 일시정지 / 재시작 ---------------- */
    function setPaused(v) {
      v = !!v;
      if (paused === v) { return; }
      paused = v;
      pauseVeil.hidden = !v;
      if (v) { holding = false; }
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
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      try { styleEl.parentNode && styleEl.parentNode.removeChild(styleEl); } catch (e) { }
      try { host.parentNode && host.parentNode.removeChild(host); } catch (e) { }
      rings = []; reefs = []; sharks = []; sprays = []; sparks = []; texts = []; trail = [];
      bgCache = null;
      ridgeCache = null;
    }

    /* ---------------- 5-23. 이벤트 연결 ---------------- */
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
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    /* ---------------- 5-24. 시작 ---------------- */
    resize();
    surfer.x = SURF_X;
    surfer.y = surfaceY(0) - 9;
    startVeil.hidden = false;
    pauseVeil.hidden = true;
    overVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 5-25. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: restart,
      resize: resize,
      __qa: function () {
        return {
          started: started,
          paused: paused,
          over: over,
          score: Math.round(score),
          distance: Math.floor(distance),
          hearts: hearts,
          speed: Math.round(speed),
          air: surfer.air,
          charge: Number(charge.toFixed(2)),
          rot: Number(surfer.rot.toFixed(2)),
          heading: Number((surfer.launchLean + surfer.rot).toFixed(2)),
          slope: Number(Math.atan(surfaceSlope(worldX)).toFixed(2)),
          trickCombo: trickCombo,
          tricks: totalTricks,
          bestTricks: bestTricks,
          fever: Number(feverT.toFixed(2)),
          feverCount: feverCount,
          invuln: Number(invuln.toFixed(2)),
          boost: Number(boostT.toFixed(2)),
          rings: rings.length,
          ringPass: ringPass,
          reefs: reefs.length,
          sharks: sharks.length,
          coins: coinsEarned,
          worldX: Math.round(worldX),
          surfY: Math.round(surfer.y),
          wx: worldX,
          fps: Math.round(fpsAvg)
        };
      },
      __qaStart: startRun,
      __qaJump: doJump,
      __qaHold: function (v) { if (v) { pressStart(); } else { pressEnd(); } },
      __qaSpin: function (sec) {
        if (!started || paused || over) { return false; }
        if (!surfer.air) { return false; }
        surfer.rot += (sec || 1) * SPIN_SPEED;
        return true;
      },
      __qaPerfect: function () {
        if (!started || paused || over) { return false; }
        if (!surfer.air) {
          surfer.air = true;
          surfer.vy = 300;
          surfer.launchLean = Math.atan(surfaceSlope(worldX));
          surfer.rot = 0;
          surfer.y = surfaceY(worldX) - 180;
        }
        /* 현재 파도 기울기에 맞춰 보드 각을 정렬하고 즉시 착지 */
        var slopeA = Math.atan(surfaceSlope(worldX));
        var need = normAngle(slopeA - surfer.launchLean);
        surfer.rot = need;
        surfer.y = surfaceY(worldX) - 9;
        surfer.vy = 240;
        judgeLanding();
        return true;
      },
      __qaSpinLand: function (turns) {
        if (!started || paused || over) { return false; }
        var slopeA = Math.atan(surfaceSlope(worldX));
        if (!surfer.air) {
          surfer.air = true;
          surfer.launchLean = slopeA;
        }
        var need = normAngle(slopeA - surfer.launchLean);
        surfer.rot = need + TAU * (turns || 1);
        surfer.y = surfaceY(worldX) - 9;
        surfer.vy = 240;
        judgeLanding();
        return true;
      },
      __qaWipe: function () { if (started && !over) { damage('reef', SURF_X, surfer.y); } },
      __qaFever: function () { if (!started || over) { return false; } startFever(); return true; },
      __qaRing: function () {
        if (!started || over) { return false; }
        rings.push({ x: worldX + 40, y: surfer.y - 52, r: 33, pulse: 0, got: false });
        return true;
      },
      __qaReef: function (d) {
        if (!started || over) { return false; }
        spawnReef(worldX + (d || 300));
        return true;
      },
      __qaShark: function (d) {
        if (!started || over) { return false; }
        spawnShark(worldX + (d || 260));
        return true;
      },
      __qaOver: function () { if (started && !over) { hearts = 0; endRun(); } },
      __qaTouch: function (vx, vy) { return toVirtual(vx, vy); }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 6. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-surfer',
    name: '네온 서퍼 레이드: 파도 웨이브 라이더',
    icon: '\uD83C\uDF0A',
    genre: '스피드',
    desc: '시간에 따라 굽이치는 네온 사인파 파도 위를 달리는 실시간 서핑. 홀드로 가속·충전, 마루에서 놓아 점프, 공중 홀드로 360° 백플립. 파도 기울기에 맞춘 PERFECT LANDING 부스트 · 부스트 링 · 암초/네온 상어 회피(하트 3) · 트릭 5연속 TIDAL FEVER 8초(황금 파도·무적·×2).',
    accents: ['#4de8ff', '#ff4fd8'],
    keywords: '서핑 파도 웨이브 서퍼 스피드 러너 트릭 백플립 점프 네온 신스웨이브 서핑 게임 surf wave rider trick flip jump endless runner',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + ' m';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
