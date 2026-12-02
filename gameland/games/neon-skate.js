/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON SKATE PARK — HALFPIPE TRICKS  (id: neon-skate)
 * ----------------------------------------------------------------------------
 *  v5.3 신작 2호 (86번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 네온 하프파이프(U자)에서 좌우를 탭/드래그해 펌핑하며 고도를 높인다.
 *    · 립을 넘어 에어 타임에 들어가면 스와이프·버튼으로 트릭(킥플립·360·인디 그랩·립 그라인드).
 *    · 착지 각도가 파이프 접선과 맞으면 PERFECT LANDING(×1.5), 틀어지면 WIPE OUT(하트 -1 · 감점).
 *    · 클린 착지 5연속 → ⚡ SICK TRICK FEVER 8초(점수 2배 · 네온 잔상 불꽃 · 슬로모 에어타임)
 *    · 80초 · 하트 3개. 시간이 끝나거나 하트가 0이면 종료.
 *
 *  연출
 *    · 네온 야경 정적 배경 캐시(별·달·스카이라인·관중·데크) → 60fps
 *    · 보드 잔상 · 펌핑 먼지 · 착지 스톰프 링 · 크래시 스파크 · 슬로모 에어 · 트릭 팝업
 *    · WebAudio 보드 럼블(속도 연동 루프) · 트릭 팝 · 관중 환호 · 착지 스톰프 · 와이프아웃
 *
 *  포털 계약
 *    destroy() · pause()/resume()(입력 가드) · resize() · api.setBest 실시간
 *    종료 시 결과 오버레이(.gm-overlay / .gm-result-card, '다시 도전')
 * ============================================================================
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') { return; }

  /* ==========================================================================
   * 0. 상수 · 팔레트 · 헬퍼
   * ========================================================================== */
  var VW = 480;
  var VH = 854;
  var TAU = Math.PI * 2;
  var MAX_DPR = 2;

  var CX = 240;
  var FLAT = 28;                        /* 바닥 평지 절반 */
  var R = 200;                          /* 트랜지션 반지름 */
  var FLOOR = 720;                      /* 바닥 높이 */
  var LIP_Y = FLOOR - R;                /* 588 */
  var LIP_X = FLAT + R;                 /* 208 */
  var SMAX = FLAT + R * Math.PI / 2;    /* 표면 호 길이 절반 */
  var SKR = 16;                         /* 스케이터 발 높이 */

  var GRAV = 1980;
  var AIR_GRAV = 1560;
  var DRAG = 0.055;
  var PUMP = 236;
  var RUN_TIME = 80;
  var START_HEARTS = 3;
  var FEVER_TIME = 8;
  var TRICK_CHAIN_MAX = 5;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#c8faff',
    pink: '#ff4fd8',
    pink2: '#ffb8f0',
    gold: '#ffd45c',
    gold2: '#fff2b0',
    lime: '#8dffc0',
    violet: '#a98bff',
    red: '#ff5470',
    orange: '#ff9a3c',
    steel: '#9fb4d8',
    white: '#eef9ff',
    ink: '#04060f'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }
  function normAngle(a) {
    a = a % TAU;
    if (a > Math.PI) { a -= TAU; }
    if (a < -Math.PI) { a += TAU; }
    return a;
  }
  function roundRect(g, x, y, w, h, r) {
    var rr = Math.min(r || 0, w * 0.5, h * 0.5);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr);
    g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr);
    g.quadraticCurveTo(x, y, x + rr, y);
    g.closePath();
  }

  /* 표면 함수 — s 는 중앙(0)에서 좌우로 뻗는 호 길이 */
  function surfX(s) {
    var a = Math.abs(s);
    if (a <= FLAT) { return CX + s; }
    var u = clamp(a - FLAT, 0, R * Math.PI / 2);
    var phi = u / R;
    return CX + (s < 0 ? -1 : 1) * (FLAT + R * Math.sin(phi));
  }
  function surfY(s) {
    var a = Math.abs(s);
    var u = clamp(a - FLAT, 0, R * Math.PI / 2);
    var phi = u / R;
    return FLOOR - R * (1 - Math.cos(phi));
  }
  function surfSlope(s) {
    var a = Math.abs(s);
    if (a <= FLAT) { return 0; }
    var phi = clamp((a - FLAT) / R, 0, Math.PI / 2);
    return (s < 0 ? 1 : -1) * Math.sin(phi);
  }
  function surfAngle(s) {
    var a = Math.abs(s);
    if (a <= FLAT) { return 0; }
    var phi = clamp((a - FLAT) / R, 0, Math.PI / 2);
    var dy = (s < 0 ? 1 : -1) * Math.sin(phi);
    return Math.atan2(dy, Math.cos(phi));
  }
  function surfYAtX(x) {
    var d = Math.abs(x - CX);
    if (d <= FLAT) { return FLOOR; }
    if (d >= FLAT + R) { return LIP_Y; }
    var phi = Math.asin(clamp((d - FLAT) / R, 0, 1));
    return FLOOR - R * (1 - Math.cos(phi));
  }
  function sAtX(x) {
    var d = Math.abs(x - CX);
    if (d <= FLAT) { return x - CX; }
    var phi = Math.asin(clamp((d - FLAT) / R, 0, 1));
    return (x < CX ? -1 : 1) * (FLAT + R * phi);
  }

  var TRICKS = [
    { id: 'kickflip', name: 'KICKFLIP', short: 'KICK', pts: 95, dur: 0.26, ico: '\uD83D\uDEF9', key: '1' },
    { id: 'spin', name: '360 SPIN', short: '360', pts: 175, dur: 0.46, ico: '\uD83D\uDD04', key: '2' },
    { id: 'grab', name: 'INDY GRAB', short: 'GRAB', pts: 130, dur: 0.34, ico: '\u270B', key: '3' },
    { id: 'grind', name: 'LIP GRIND', short: 'GRIND', pts: 115, dur: 0.42, ico: '\u26A1', key: '4' }
  ];

  /* ==========================================================================
   * 1. WebAudio 신스 — 보드 럼블 · 트릭 팝 · 관중 환호 · 착지
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noiseBuf = null;
    var rollSrc = null;
    var rollGain = null;
    var rollFilter = null;

    function allowed() {
      if (typeof api.soundOn === 'boolean') { return api.soundOn; }
      return true;
    }
    function ac() {
      if (!allowed()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.34;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var pr = ctx.resume(); if (pr && pr.catch) { pr.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }
    function getNoise(c) {
      if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.2), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
      }
      return noiseBuf;
    }
    function env(node, t0, dur, peak) {
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      node.connect(g); g.connect(master);
      return g;
    }
    function tone(freq, dur, type, peak, slideTo, delay) {
      var c = ac(); if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      o.type = type || 'square';
      o.frequency.setValueAtTime(Math.max(30, freq), t0);
      if (slideTo) { o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur); }
      env(o, t0, dur, peak == null ? 0.11 : peak);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function noise(dur, peak, freq, delay, type) {
      var c = ac(); if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = getNoise(c);
      var f = c.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 1600, t0);
      f.Q.value = 1.2;
      src.connect(f);
      env(f, t0, dur, peak == null ? 0.12 : peak);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    function ensureRoll() {
      var c = ac();
      if (!c || rollSrc) { return; }
      rollSrc = c.createBufferSource();
      rollSrc.buffer = getNoise(c);
      rollSrc.loop = true;
      rollFilter = c.createBiquadFilter();
      rollFilter.type = 'lowpass';
      rollFilter.frequency.value = 420;
      rollGain = c.createGain();
      rollGain.gain.value = 0;
      rollSrc.connect(rollFilter);
      rollFilter.connect(rollGain);
      rollGain.connect(master);
      try { rollSrc.start(); } catch (e) { }
    }

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (rollSrc) { rollSrc.stop(); rollSrc.disconnect(); } } catch (e) { }
        rollSrc = null; rollGain = null; rollFilter = null;
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null;
      },
      ui: function () { tone(780, 0.045, 'square', 0.07); },
      /* 보드 럼블 — 속도·지면 접촉에 따라 게인/커트오프 */
      roll: function (speed, grounded) {
        if (!allowed()) { return; }
        if (!grounded) {
          if (rollGain) { try { rollGain.gain.setTargetAtTime(0, ctx.currentTime, 0.06); } catch (e) { } }
          return;
        }
        ensureRoll();
        if (!rollGain) { return; }
        var k = clamp(Math.abs(speed) / 780, 0, 1);
        try {
          rollGain.gain.setTargetAtTime(0.012 + k * 0.075, ctx.currentTime, 0.05);
          rollFilter.frequency.setTargetAtTime(280 + k * 900, ctx.currentTime, 0.05);
        } catch (e) { }
      },
      pump: function (perfect) {
        noise(0.09, perfect ? 0.1 : 0.06, perfect ? 2400 : 1500, 0, 'highpass');
        tone(perfect ? 520 : 380, 0.06, 'triangle', 0.06, perfect ? 700 : 300);
      },
      pop: function (chain) {
        var f = 620 + Math.min(chain, 6) * 90;
        tone(f, 0.06, 'square', 0.09);
        tone(f * 1.5, 0.07, 'triangle', 0.07, null, 0.045);
        noise(0.05, 0.05, 3200, 0, 'bandpass');
      },
      launch: function () {
        tone(300, 0.16, 'sawtooth', 0.07, 760);
        noise(0.18, 0.06, 2200, 0, 'highpass');
      },
      landPerfect: function () {
        tone(880, 0.07, 'triangle', 0.11);
        tone(1320, 0.12, 'triangle', 0.09, null, 0.06);
      },
      landGood: function () {
        tone(520, 0.08, 'triangle', 0.09, 380);
        noise(0.1, 0.07, 900, 0, 'lowpass');
      },
      landStomp: function () {
        tone(120, 0.14, 'sine', 0.12, 60);
        noise(0.16, 0.09, 620, 0, 'lowpass');
      },
      crash: function () {
        noise(0.34, 0.15, 900, 0, 'lowpass');
        tone(200, 0.24, 'sawtooth', 0.1, 70);
        tone(150, 0.3, 'square', 0.06, 60, 0.08);
      },
      cheer: function (big) {
        noise(big ? 0.7 : 0.42, big ? 0.085 : 0.055, 1500, 0, 'bandpass');
        noise(big ? 0.62 : 0.34, big ? 0.06 : 0.04, 2600, 0.05, 'bandpass');
        if (big) { [523, 659, 784].forEach(function (f, i) { tone(f, 0.14, 'triangle', 0.06, null, i * 0.05); }); }
      },
      fever: function () {
        [392, 523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.15, 'sawtooth', 0.07, null, i * 0.055); });
        noise(0.36, 0.07, 2400, 0, 'bandpass');
      },
      over: function () {
        [440, 349, 262].forEach(function (f, i) { tone(f, 0.2, 'sawtooth', 0.09, null, i * 0.12); });
      }
    };
  }

  /* ==========================================================================
   * 2. 허브 카드 프리뷰
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05071c');
    g.addColorStop(0.48, '#0d1140');
    g.addColorStop(0.76, '#2a1040');
    g.addColorStop(1, '#06070f');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 별 */
    for (var s = 0; s < 40; s++) {
      var sx = ((s * 91.7) % w);
      var sy = ((s * 47.3) % (h * 0.5));
      c2.fillStyle = 'rgba(200,235,255,' + (0.14 + ((s % 5) * 0.09)).toFixed(2) + ')';
      c2.fillRect(sx, sy, s % 7 === 0 ? 2 : 1, s % 7 === 0 ? 2 : 1);
    }
    /* 달 */
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var mg = c2.createRadialGradient(w * 0.76, h * 0.14, 2, w * 0.76, h * 0.14, w * 0.24);
    mg.addColorStop(0, 'rgba(255,110,220,0.34)');
    mg.addColorStop(1, 'rgba(255,110,220,0)');
    c2.fillStyle = mg;
    c2.fillRect(0, 0, w, h * 0.5);
    c2.fillStyle = 'rgba(255,228,250,0.85)';
    c2.beginPath(); c2.arc(w * 0.76, h * 0.14, Math.max(4, w * 0.042), 0, TAU); c2.fill();
    c2.restore();

    /* 하프파이프 */
    var baseY = h * 0.74;
    var rw = w * 0.2;
    var fw = w * 0.3;
    c2.save();
    c2.beginPath();
    c2.moveTo(0, baseY - rw);
    for (var i = 0; i <= 20; i++) {
      var k = i / 20;
      var ang = Math.PI / 2 * (1 - k);
      c2.lineTo(w * 0.5 - fw / 2 - rw * Math.sin(ang), baseY - rw + rw * (1 - Math.cos(ang)));
    }
    c2.lineTo(w * 0.5 + fw / 2, baseY);
    for (var j = 0; j <= 20; j++) {
      var k2 = j / 20;
      var ang2 = Math.PI / 2 * k2;
      c2.lineTo(w * 0.5 + fw / 2 + rw * Math.sin(ang2), baseY - rw * (1 - Math.cos(ang2)));
    }
    c2.lineTo(w, baseY - rw);
    c2.lineTo(w, h);
    c2.lineTo(0, h);
    c2.closePath();
    var pg = c2.createLinearGradient(0, baseY - rw, 0, h);
    pg.addColorStop(0, 'rgba(20,32,64,0.95)');
    pg.addColorStop(1, 'rgba(6,10,24,0.98)');
    c2.fillStyle = pg;
    c2.fill();
    c2.restore();

    /* 네온 표면 */
    c2.save();
    c2.strokeStyle = 'rgba(77,232,255,0.9)';
    c2.lineWidth = 2.6;
    c2.shadowColor = 'rgba(77,232,255,0.9)';
    c2.shadowBlur = 12;
    c2.beginPath();
    c2.moveTo(0, baseY - rw);
    for (var a = 0; a <= 24; a++) {
      var kk = a / 24;
      var an = Math.PI / 2 * (1 - kk);
      c2.lineTo(w * 0.5 - fw / 2 - rw * Math.sin(an), baseY - rw + rw * (1 - Math.cos(an)));
    }
    c2.lineTo(w * 0.5 + fw / 2, baseY);
    for (var b = 0; b <= 24; b++) {
      var k3 = b / 24;
      var an2 = Math.PI / 2 * k3;
      c2.lineTo(w * 0.5 + fw / 2 + rw * Math.sin(an2), baseY - rw * (1 - Math.cos(an2)));
    }
    c2.lineTo(w, baseY - rw);
    c2.stroke();
    c2.restore();

    /* 스케이터 — 좌우로 흔들리며 에어 */
    var px = w * 0.5 + Math.sin(t * 1.35) * w * 0.32;
    var anchorY = baseY - rw + Math.abs(Math.cos(t * 1.35)) * 2;
    var py = anchorY - Math.max(0, Math.sin(t * 1.35 + 0.4)) * h * 0.2;
    c2.save();
    c2.translate(px, py);
    c2.rotate(Math.sin(t * 1.35) * 0.5);
    c2.shadowColor = 'rgba(255,79,216,0.9)';
    c2.shadowBlur = 12;
    c2.strokeStyle = 'rgba(255,79,216,0.95)';
    c2.lineWidth = 2.4;
    c2.beginPath();
    c2.moveTo(-w * 0.05, 0); c2.lineTo(w * 0.05, 0);
    c2.stroke();
    c2.fillStyle = 'rgba(255,79,216,0.9)';
    c2.beginPath(); c2.arc(0, -w * 0.06, w * 0.02, 0, TAU); c2.fill();
    c2.strokeStyle = 'rgba(200,250,255,0.9)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.moveTo(0, 0); c2.lineTo(0, -w * 0.045);
    c2.moveTo(0, -w * 0.03); c2.lineTo(-w * 0.035, -w * 0.05);
    c2.moveTo(0, -w * 0.03); c2.lineTo(w * 0.03, -w * 0.055);
    c2.stroke();
    c2.restore();

    /* 잔상 */
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    for (var q = 1; q <= 4; q++) {
      c2.fillStyle = 'rgba(120,240,255,' + (0.11 / q).toFixed(3) + ')';
      c2.beginPath();
      c2.arc(px - Math.cos(t * 1.35) * q * w * 0.035, py + q * 2, w * 0.02, 0, TAU);
      c2.fill();
    }
    c2.restore();

    c2.fillStyle = 'rgba(200,250,255,0.96)';
    c2.font = '900 ' + Math.round(h * 0.085) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('SICK AIR', w / 2, h * 0.16);
    c2.fillStyle = 'rgba(255,79,216,0.85)';
    c2.font = '700 ' + Math.round(h * 0.04) + 'px ' + FONT;
    c2.fillText('PUMP · POP · LAND', w / 2, h * 0.235);
    c2.textAlign = 'left';
  }

  /* ==========================================================================
   * 3. create()
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.ns-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.ns-host [hidden]{display:none !important;}',
      '.ns-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.ns-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(77,232,255,0.16),',
      'rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));overflow:auto;}',
      '.ns-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(14,20,48,0.97),rgba(8,5,18,0.98));',
      'border:1.5px solid rgba(77,232,255,0.42);box-shadow:0 0 38px rgba(77,232,255,0.14),0 0 74px rgba(255,79,216,0.10);}',
      '.ns-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,212,92,0.8));}',
      '.ns-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#ffd45c,#4de8ff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ns-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9e9ff;opacity:0.86;}',
      '.ns-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f4;}',
      '.ns-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b6c6d8;}',
      '.ns-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.ns-rules b{color:#ffd45c;font-weight:700;flex:0 0 54px;}',
      '.ns-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#150d02;cursor:pointer;',
      'background:linear-gradient(90deg,#ffd45c,#4de8ff 58%,#a98bff);box-shadow:0 6px 24px rgba(77,232,255,0.26);}',
      '.ns-btn:active{transform:scale(0.965);}',
      '.ns-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(77,232,255,0.4);',
      'background:rgba(77,232,255,0.08);color:#cdf3ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.ns-btn2:active{transform:scale(0.97);}',
      '.ns-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8798ae;}',
      '.ns-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.ns-stat{padding:9px 6px;border-radius:12px;background:rgba(77,232,255,0.07);border:1px solid rgba(77,232,255,0.2);}',
      '.ns-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#9fd8e8;}',
      '.ns-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.ns-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#c8faff;}',
      '.ns-over-title.hot{background:linear-gradient(90deg,#ffd45c,#ff4fd8,#4de8ff);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.ns-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#c8faff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(77,232,255,0.45);}',
      '.ns-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.ns-veil{padding:6px;}',
      '.ns-card{padding:10px 14px 9px;border-radius:16px;}',
      '.ns-ico{font-size:26px;}',
      '.ns-title{font-size:18px;}',
      '.ns-sub{font-size:8px;letter-spacing:1.5px;}',
      '.ns-desc{display:none;}',
      '.ns-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.ns-rules li{margin-bottom:0;}',
      '.ns-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.ns-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.ns-note{display:none;}',
      '.ns-stats{gap:5px;margin-top:8px;}',
      '.ns-stat{padding:5px 4px;}',
      '.ns-stat span{font-size:8.5px;}',
      '.ns-stat strong{font-size:15px;}',
      '.ns-over-title{font-size:18px;}',
      '.ns-scoreline{margin-top:4px;font-size:19px;}',
      '.ns-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-ns-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'ns-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'ns-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'ns-veil');
    var startCard = el('div', 'ns-card');
    startCard.appendChild(el('div', 'ns-ico', '\uD83D\uDEF9'));
    startCard.appendChild(el('div', 'ns-title', '네온 스케이트 파크'));
    startCard.appendChild(el('div', 'ns-sub', 'HALFPIPE TRICKS · NEON SKATE PARK'));
    startCard.appendChild(el('div', 'ns-desc',
      '하프파이프 좌우를 탭해 펌핑하면 고도가 올라갑니다. 립을 넘어 뜨면 ' +
      '트릭 버튼과 스와이프로 기술을 섞고, 각도를 맞춰 착지하세요.'));
    var rules = el('ul', 'ns-rules');
    var ruleData = [
      ['펌핑', '좌/우 탭·드래그로 가속'],
      ['에어', '립 통과 → 트릭 4종'],
      ['착지', 'PERFECT ×1.5 · 각도 틀리면 WIPE'],
      ['피버', '클린 착지 5연속 → 8초 2배'],
      ['하트', '3개 · 와이프아웃 시 -1']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'ns-btn', '\u25B6 세션 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'ns-note', '80초 · 하트 3개로 시작 · 클린 착지로 피버를 켜세요'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'ns-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'ns-card');
    pauseCard.appendChild(el('div', 'ns-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'ns-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'ns-desc', '보드를 세워 두고 숨을 고르세요. 준비되면 다시 파크로.'));
    var resumeBtn = el('button', 'ns-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'ns-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'ns-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'ns-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'ns-card gm-result-card');
    overCard.appendChild(el('div', 'ns-ico', '\uD83D\uDEF9'));
    var overTitle = el('div', 'ns-over-title', 'SESSION OVER');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'ns-sub', 'NEON SKATE PARK · HALFPIPE TRICKS'));
    var overScoreLine = el('div', 'ns-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'ns-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['BEST AIR', 'air'], ['TRICKS', 'tricks']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'ns-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'ns-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'ns-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'ns-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';              /* ready | play | over */

    var s = 0;
    var v = 0;
    var air = false;
    var ax = CX, ay = LIP_Y, avx = 0, avy = 0;
    var airT = 0;
    var airHeight = 0;
    var apexY = LIP_Y;
    var chain = 0;
    var airPts = 0;
    var trickId = '';
    var trickT = 0;
    var trickMax = 0;
    var spinExtra = 0;
    var rot = 0;
    var rotVel = 0;

    var score = 0;
    var bestScore = 0;
    var hearts = START_HEARTS;
    var timeLeft = RUN_TIME;
    var cleanStreak = 0;
    var maxClean = 0;
    var feverT = 0;
    var feverBannerT = 0;
    var bestAir = 0;
    var trickCount = 0;
    var lastLand = '';
    var lastLandT = 0;
    var crashT = 0;
    var pumpFlashT = 0;
    var pumpDir = 0;
    var launchFlash = 0;

    var trail = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];

    var shakeT = 0;
    var shakeDur = 0.3;
    var shakeMag = 0;
    var flashT = 0;
    var flashDur = 0.3;
    var flashA = 0;
    var flashCol = '120,240,255';

    var timeScale = 1;
    var slowT = 0;

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60;
    var fpsFrames = 0;
    var fpsAcc = 0;

    var lastReported = -1;
    var reportT = 0;
    var backdrop = null;

    var pointerDown = null;
    var swiped = false;

    /* ---------------- 3-6. 캔버스 · 좌표 ---------------- */
    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      if (cssW < 300) { dpr = Math.min(dpr, 1.3); }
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

    /* ---------------- 3-7. 정적 배경 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      var bg = g.createLinearGradient(0, 0, 0, FLOOR);
      bg.addColorStop(0, '#04050f');
      bg.addColorStop(0.32, '#0a1030');
      bg.addColorStop(0.62, '#1a1146');
      bg.addColorStop(0.86, '#2b1244');
      bg.addColorStop(1, '#150c28');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, FLOOR);

      /* 별 */
      for (var i = 0; i < 170; i++) {
        var sx = Math.random() * VW;
        var sy = Math.random() * (LIP_Y - 40);
        var a = 0.08 + Math.random() * 0.6;
        g.fillStyle = 'rgba(200,235,255,' + a.toFixed(3) + ')';
        var sz = Math.random() < 0.1 ? 2 : 1;
        g.fillRect(sx, sy, sz, sz);
      }

      /* 원경 안개 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var hz = g.createLinearGradient(0, LIP_Y - 120, 0, LIP_Y);
      hz.addColorStop(0, 'rgba(255,79,216,0)');
      hz.addColorStop(1, 'rgba(255,79,216,0.16)');
      g.fillStyle = hz;
      g.fillRect(0, LIP_Y - 120, VW, 120);
      g.restore();

      /* 스카이라인 */
      function skyline(baseY, col, alpha, minH, maxH, seed) {
        g.save();
        g.fillStyle = col;
        g.globalAlpha = alpha;
        var x = -20;
        var k = seed || 1;
        while (x < VW + 40) {
          var w = 16 + ((k * 37) % 30);
          var hh = minH + ((k * 53) % Math.max(1, (maxH - minH)));
          g.fillRect(x, baseY - hh, w, hh);
          g.globalAlpha = alpha * 0.95;
          for (var wy = baseY - hh + 9; wy < baseY - 10; wy += 12) {
            for (var wx = x + 4; wx < x + w - 4; wx += 9) {
              if ((wx + wy + k) % 7 < 2) {
                g.fillStyle = ((wx + k) % 5 === 0) ? 'rgba(255,120,225,0.42)' : 'rgba(120,225,255,0.38)';
                g.fillRect(wx, wy, 2, 3);
                g.fillStyle = col;
              }
            }
          }
          g.globalAlpha = alpha;
          x += w + 4 + ((k * 7) % 10);
          k += 13;
        }
        g.restore();
      }
      skyline(LIP_Y - 6, '#0b1430', 0.96, 80, 230, 3);
      skyline(LIP_Y + 4, '#101a3c', 0.94, 50, 150, 11);

      /* 데크(양쪽) — 파이프 뒤로 이어지는 관중석 */
      function deck(x0, x1) {
        g.save();
        var dg = g.createLinearGradient(0, LIP_Y - 30, 0, LIP_Y + 10);
        dg.addColorStop(0, '#241a44');
        dg.addColorStop(1, '#0d1024');
        g.fillStyle = dg;
        g.fillRect(x0, LIP_Y - 26, x1 - x0, 40);
        g.fillStyle = 'rgba(77,232,255,0.85)';
        g.fillRect(x0, LIP_Y - 27, x1 - x0, 2);
        g.restore();
      }
      deck(0, 56);
      deck(424, VW);

      /* 관중 실루엣 */
      g.save();
      for (var c = 0; c < 18; c++) {
        var side = c % 2 === 0;
        var cxx = side ? 4 + (c * 4.2) % 48 : 432 + (c * 4.2) % 46;
        var cyy = LIP_Y - 28 - (c % 3) * 2;
        g.fillStyle = 'rgba(6,10,22,0.92)';
        g.beginPath();
        g.arc(cxx, cyy - 10, 3.2, 0, TAU);
        g.fill();
        g.fillRect(cxx - 3, cyy - 8, 6, 10);
        if (c % 4 === 0) {
          var col = c % 8 === 0 ? 'rgba(255,120,225,0.85)' : 'rgba(120,240,255,0.85)';
          g.fillStyle = col;
          g.fillRect(cxx + 2, cyy - 4, 2, 2);
        }
      }
      g.restore();

      /* 신스웨이브 태양 */
      var sunY = LIP_Y - 196;
      var sunR = 116;
      g.save();
      var sunG = g.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      sunG.addColorStop(0, 'rgba(255,226,120,0.98)');
      sunG.addColorStop(0.42, 'rgba(255,120,196,0.96)');
      sunG.addColorStop(1, 'rgba(150,70,255,0.92)');
      g.fillStyle = sunG;
      g.beginPath(); g.arc(CX, sunY, sunR, 0, TAU); g.fill();
      g.globalCompositeOperation = 'destination-out';
      for (var sb = 0; sb < 7; sb++) {
        var gapY = sunY + 8 + sb * 15;
        g.fillRect(CX - sunR - 4, gapY, (sunR + 4) * 2, 3 + sb * 1.6);
      }
      g.restore();

      /* 스포트라이트 빔 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      [[-40, 130], [520, 150]].forEach(function (bp, bi) {
        var bg2 = g.createLinearGradient(bp[0], 0, CX + (bi ? 80 : -80), LIP_Y);
        bg2.addColorStop(0, bi ? 'rgba(255,120,225,0.16)' : 'rgba(120,232,255,0.16)');
        bg2.addColorStop(1, 'rgba(120,232,255,0)');
        g.fillStyle = bg2;
        g.beginPath();
        g.moveTo(bp[0], bp[1]);
        g.lineTo(bp[0] + 46, bp[1]);
        g.lineTo(CX + (bi ? 130 : -130), LIP_Y - 40);
        g.lineTo(CX + (bi ? 40 : -40), LIP_Y - 40);
        g.closePath();
        g.fill();
      });
      g.restore();

      /* 하프파이프 내부 채움 */
      g.save();
      g.beginPath();
      g.moveTo(0, LIP_Y);
      for (var sx2 = 0; sx2 <= 40; sx2++) {
        var xx = LIP_X - (LIP_X) * (1 - sx2 / 40);
        g.lineTo(xx, surfYAtX(xx));
      }
      for (var sx3 = 0; sx3 <= 40; sx3++) {
        var xx2 = CX + (LIP_X) * (sx3 / 40);
        g.lineTo(xx2, surfYAtX(xx2));
      }
      g.lineTo(VW, LIP_Y);
      g.lineTo(VW, VH);
      g.lineTo(0, VH);
      g.closePath();
      var pg = g.createLinearGradient(0, LIP_Y, 0, VH);
      pg.addColorStop(0, '#101a35');
      pg.addColorStop(0.42, '#0b1226');
      pg.addColorStop(1, '#05070f');
      g.fillStyle = pg;
      g.fill();
      g.restore();

      /* 바닥 네온 글로우 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var fgl = g.createRadialGradient(CX, FLOOR - 26, 8, CX, FLOOR - 26, 190);
      fgl.addColorStop(0, 'rgba(255,79,216,0.18)');
      fgl.addColorStop(1, 'rgba(255,79,216,0)');
      g.fillStyle = fgl;
      g.fillRect(0, FLOOR - 210, VW, 230);
      g.restore();

      /* 파이프 벽 질감 */
      g.save();
      g.globalAlpha = 0.16;
      for (var ln = 0; ln < 26; ln++) {
        var ly = LIP_Y + 8 + ln * 14;
        g.strokeStyle = ln % 4 === 0 ? 'rgba(77,232,255,0.5)' : 'rgba(120,150,220,0.24)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, ly);
        g.lineTo(VW, ly);
        g.stroke();
      }
      g.restore();

      /* 바닥 무대 + 네온 텍스트 */
      g.save();
      g.fillStyle = 'rgba(4,8,16,0.9)';
      g.fillRect(0, FLOOR + 34, VW, VH - FLOOR - 34);
      g.globalAlpha = 0.09;
      g.strokeStyle = '#4de8ff';
      g.lineWidth = 1;
      for (var hx = -80; hx < VW + 80; hx += 26) {
        g.beginPath();
        g.moveTo(hx, FLOOR + 34);
        g.lineTo(hx + 60, VH);
        g.stroke();
      }
      g.restore();

      g.save();
      g.globalAlpha = 0.30;
      g.fillStyle = 'rgba(77,232,255,0.5)';
      g.fillRect(0, FLOOR + 6, VW, 1.4);
      g.globalAlpha = 0.06;
      g.fillStyle = '#c8faff';
      g.font = '900 12px ' + FONT;
      g.textAlign = 'center';
      g.fillText('NEON SKATE PARK', CX, FLOOR + 18);
      g.restore();

      /* 표면 네온 */
      function pipePath(path) {
        path.moveTo(0, LIP_Y);
        for (var k = 0; k <= 46; k++) {
          var x = LIP_X - LIP_X * (1 - k / 46);
          path.lineTo(x, surfYAtX(x));
        }
        for (var k2 = 0; k2 <= 46; k2++) {
          var x2 = CX + LIP_X * (k2 / 46);
          path.lineTo(x2, surfYAtX(x2));
        }
        path.lineTo(VW, LIP_Y);
      }

      g.save();
      g.beginPath();
      pipePath(g);
      g.strokeStyle = 'rgba(77,232,255,0.28)';
      g.lineWidth = 14;
      g.stroke();
      g.strokeStyle = 'rgba(77,232,255,0.55)';
      g.lineWidth = 6;
      g.stroke();
      g.strokeStyle = 'rgba(220,252,255,0.95)';
      g.lineWidth = 2.2;
      g.stroke();
      g.restore();

      /* 파이프 벽 리브 */
      g.save();
      g.strokeStyle = 'rgba(120,232,255,0.13)';
      g.lineWidth = 1.4;
      for (var ss = -SMAX + 6; ss <= SMAX - 6; ss += 17) {
        var rx = surfX(ss), ry = surfY(ss);
        var phi2 = Math.abs(ss) <= FLAT ? 0 : Math.min((Math.abs(ss) - FLAT) / R, Math.PI / 2);
        var nx2 = (ss < 0 ? 1 : -1) * Math.sin(phi2);
        var ny2 = Math.cos(phi2);
        g.beginPath();
        g.moveTo(rx, ry);
        g.lineTo(rx + nx2 * 20, ry + ny2 * 20);
        g.stroke();
      }
      g.restore();

      /* 코핑(립) */
      [LIP_X, VW - LIP_X].forEach(function (lx, idx) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        var cg = g.createRadialGradient(lx, LIP_Y, 2, lx, LIP_Y, 30);
        cg.addColorStop(0, 'rgba(255,79,216,0.55)');
        cg.addColorStop(1, 'rgba(255,79,216,0)');
        g.fillStyle = cg;
        g.beginPath(); g.arc(lx, LIP_Y, 30, 0, TAU); g.fill();
        g.restore();
        g.fillStyle = 'rgba(255,120,225,0.95)';
        g.beginPath(); g.arc(lx, LIP_Y, 3.4, 0, TAU); g.fill();
      });

      return cvs;
    }

    /* ---------------- 3-8. 이펙트 헬퍼 ---------------- */
    function burst(x, y, color, n, spd, dir) {
      var base = (dir == null) ? rnd(0, TAU) : dir;
      for (var i = 0; i < n; i++) {
        if (parts.length > 300) { parts.shift(); }
        var a = base + rnd(-0.8, 0.8) * (dir == null ? 3.2 : 1);
        var sp = rnd(spd * 0.3, spd);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, ttl: rnd(0.22, 0.6),
          size: rnd(1.2, 3.2),
          color: color,
          grav: 620,
          drag: 0.9
        });
      }
    }
    function addRing(x, y, color, r0, r1, ttl, w) {
      if (rings.length > 30) { rings.shift(); }
      rings.push({ x: x, y: y, r0: r0, r1: r1, life: 0, ttl: ttl || 0.4, color: color, w: w || 2 });
    }
    function addText(x, y, text, color, size, ttl, vy) {
      if (texts.length > 24) { texts.shift(); }
      texts.push({ x: x, y: y, text: text, color: color, size: size || 16, life: 0, ttl: ttl || 0.95, vy: vy == null ? -36 : vy });
    }
    function addBanner(title, sub, color, ttl) {
      banners.length = 0;
      banners.push({ title: title, sub: sub || '', color: color || C.cyan, life: 0, ttl: ttl || 1.4 });
    }
    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeDur = Math.max(shakeDur, dur || 0.24);
      shakeT = Math.max(shakeT, dur || 0.24);
    }
    function flash(col, a, dur) {
      flashCol = col || '120,240,255';
      flashA = Math.max(flashA, a || 0.3);
      flashDur = dur || 0.3;
      flashT = flashDur;
    }

    function updateFX(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.ttl) { parts.splice(i, 1); continue; }
        p.vy += (p.grav || 500) * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (var k = rings.length - 1; k >= 0; k--) {
        rings[k].life += dt;
        if (rings[k].life >= rings[k].ttl) { rings.splice(k, 1); }
      }
      for (var t = texts.length - 1; t >= 0; t--) {
        var tx = texts[t];
        tx.life += dt;
        tx.y += tx.vy * dt;
        tx.vy *= Math.pow(0.93, dt * 60);
        if (tx.life >= tx.ttl) { texts.splice(t, 1); }
      }
      for (var b = banners.length - 1; b >= 0; b--) {
        banners[b].life += dt;
        if (banners[b].life >= banners[b].ttl) { banners.splice(b, 1); }
      }
      if (shakeT > 0) { shakeT -= dt; if (shakeT <= 0) { shakeMag = 0; } }
      if (flashT > 0) { flashT -= dt; }
      if (lastLandT > 0) { lastLandT -= dt; }
      if (pumpFlashT > 0) { pumpFlashT -= dt; }
      if (launchFlash > 0) { launchFlash -= dt; }
    }

    /* ---------------- 3-9. 물리 · 스케이터 ---------------- */
    var MAXV = 980;
    var airDir = 1;

    function skaterX() { return air ? ax : surfX(s); }
    function skaterY() { return air ? ay : surfY(s); }

    function updateSkater(dt) {
      if (crashT > 0) {
        crashT -= dt;
        rot += 9.5 * dt;
        if (crashT <= 0) {
          s = 0; v = 0; air = false; rot = 0;
          ax = CX; ay = FLOOR - SKR;
          trail.length = 0;
          addRing(CX, FLOOR, C.cyan, 8, 60, 0.5, 2);
        }
        return;
      }

      if (!air) {
        var slope = surfSlope(s);
        v += GRAV * slope * dt;
        v *= (1 - DRAG * dt);
        s += v * dt;
        if (s > SMAX) {
          s = SMAX;
          if (v > 40) { launch(1); return; }
          v = 0;
        } else if (s < -SMAX) {
          s = -SMAX;
          if (v < -40) { launch(-1); return; }
          v = 0;
        }
        rot = surfAngle(s);
        /* 접지 스파크 */
        if (Math.abs(v) > 520 && Math.random() < 0.5) {
          var bx = surfX(s), by = surfY(s);
          parts.push({
            x: bx + rnd(-8, 8), y: by - 1,
            vx: -v * 0.16 + rnd(-30, 30), vy: rnd(-60, -10),
            life: 0, ttl: rnd(0.18, 0.4), size: rnd(0.8, 2), color: feverT > 0 ? C.gold2 : C.pink2,
            grav: 420, drag: 0.9
          });
        }
      } else {
        airT += dt;
        avy += AIR_GRAV * dt;
        ax += avx * dt;
        ay += avy * dt;
        ax = clamp(ax, 30, VW - 30);
        var hNow = LIP_Y - (ay + SKR);
        if (hNow > airHeight) { airHeight = hNow; }
        if (avy > 0 && ay >= surfYAtX(ax) - SKR) { land(); return; }
        if (ay > FLOOR + 40) { land(); return; }
      }
    }

    function launch(dir) {
      if (air || crashT > 0) { return; }
      air = true;
      airDir = dir;
      ax = surfX(s);
      ay = surfY(s) - SKR;
      avx = -dir * (18 + Math.abs(v) * 0.014);
      avy = -Math.max(180, Math.abs(v) * 0.98);
      airT = 0;
      airHeight = 0;
      chain = 0;
      airPts = 0;
      trickId = '';
      trickT = 0;
      trickMax = 0;
      s = dir * SMAX;
      launchFlash = 0.3;
      SFX.launch();
      addRing(ax, ay + SKR, C.cyan, 6, 54, 0.4, 2.4);
      burst(ax, ay + SKR, C.cyan2, 10, 220, -Math.PI / 2);
      addText(clamp(ax, 70, 372), ay - 42, 'AIR!', C.cyan2, 15, 0.7);
    }

    function land() {
      air = false;
      var x = clamp(ax, 32, 448);
      var s2 = clamp(sAtX(x), -SMAX, SMAX);
      var tAng = surfAngle(s2);
      var vAng = Math.atan2(avy, avx);
      var diff = Math.abs(normAngle(vAng - tAng));
      if (diff > Math.PI / 2) { diff = Math.PI - diff; }
      var along = avx * Math.cos(tAng) + avy * Math.sin(tAng);
      s = s2;
      v = clamp(along, -MAXV, MAXV);
      rot = tAng;

      var lx = surfX(s2);
      var ly = surfY(s2);
      var h = Math.max(0, Math.round(airHeight));
      var base = 55 + Math.round(airHeight * 1.5) + Math.round(airT * 70);
      var chainMult = 1 + 0.3 * Math.max(0, chain - 1);
      var fev = feverT > 0 ? 2 : 1;
      var landMult = 1;
      var perfect = diff < 0.42;
      var good = diff < 0.95;

      if (!perfect && !good) {
        /* WIPE OUT */
        crashT = 0.95;
        hearts = Math.max(0, hearts - 1);
        cleanStreak = 0;
        trickId = '';
        score = Math.max(0, score - 120);
        SFX.crash();
        SFX.cheer(false);
        shake(11, 0.5);
        flash('255,84,112', 0.3, 0.4);
        addBanner('WIPE OUT', '하트 -1 · 120점 감점', C.red, 1.5);
        addText(lx, ly - 50, 'WIPE OUT', C.red, 20, 1.0);
        burst(lx, ly, C.red, 22, 340);
        addRing(lx, ly, C.red, 6, 70, 0.5, 3);
        lastLand = 'WIPE OUT';
        lastLandT = 1.4;
        emitTrailEnd(lx, ly);
        if (hearts <= 0) { endRun(); }
        return;
      }

      landMult = perfect ? 1.5 : 1;
      var total = Math.round((airPts + base) * chainMult * landMult * fev);
      score += total;

      cleanStreak++;
      if (cleanStreak > maxClean) { maxClean = cleanStreak; }
      if (h > bestAir) { bestAir = h; }

      SFX.landStomp();
      if (perfect) { SFX.landPerfect(); SFX.cheer(true); } else { SFX.landGood(); }
      addRing(lx, ly, perfect ? C.gold : C.cyan, 6, perfect ? 96 : 64, 0.5, perfect ? 3.4 : 2.4);
      burst(lx, ly, perfect ? C.gold : C.cyan2, perfect ? 22 : 12, perfect ? 360 : 240, -Math.PI / 2);
      shake(perfect ? 6.5 : 4, perfect ? 0.32 : 0.22);
      if (perfect) { flash('255,212,92', 0.24, 0.28); }

      var lcx = clamp(lx, 96, 384);
      addText(lcx, ly - 56, (perfect ? 'PERFECT LANDING' : 'GOOD LANDING'), perfect ? C.gold : C.cyan2, perfect ? 17 : 14, 1.0);
      addText(lcx, ly - 78, '+' + fmt(total) + (chain > 1 ? '  ×' + chain + ' CHAIN' : ''), C.white, 19, 1.1);
      if (chain > 1) {
        addText(lcx, ly - 100, chain + ' TRICKS · AIR ' + h + 'px', C.pink2, 12, 1.1);
      }
      lastLand = perfect ? 'PERFECT' : 'GOOD';
      lastLandT = 0.9;
      emitTrailEnd(lx, ly);

      if (cleanStreak >= 5 && feverT <= 0) {
        cleanStreak = 0;
        startFever();
      }
      trickId = '';
      airPts = 0;
      chain = 0;
      reportScore(false);
    }

    function emitTrailEnd(x, y) {
      for (var i = trail.length - 1; i >= 0; i--) {
        var t = trail[i];
        parts.push({
          x: t.x, y: t.y, vx: rnd(-40, 40), vy: rnd(-70, -10),
          life: 0, ttl: rnd(0.3, 0.7), size: rnd(1, 2.6),
          color: i % 2 ? C.pink2 : C.cyan2, grav: 300, drag: 0.92
        });
      }
      trail.length = 0;
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverBannerT = 1.6;
      SFX.fever();
      SFX.cheer(true);
      addBanner('\u26A1 SICK TRICK FEVER', '8초 점수 2배 · 슬로모 에어 · 네온 불꽃', C.gold, 1.8);
      shake(8, 0.4);
      flash('255,212,92', 0.4, 0.42);
      addText(CX, 300, 'SICK TRICK!', C.gold, 30, 1.2);
      burst(CX, 360, C.gold, 34, 520);
    }

    function pump(dir) {
      if (!started || paused || over || destroyed) { return false; }
      if (air || crashT > 0) { return false; }
      var perfect = (v * dir > 40) || (Math.abs(v) < 40 && Math.abs(s) > FLAT * 0.4);
      v += dir * (perfect ? 296 : 158);
      v = clamp(v, -MAXV, MAXV);
      pumpFlashT = 0.26;
      pumpDir = dir;
      /* 가끔 강한 펌프에서 실패해도 파이프 탈출 방지 */
      SFX.pump(perfect);
      var bx = surfX(s), by = surfY(s);
      burst(bx - dir * 8, by, perfect ? C.gold : C.steel, perfect ? 8 : 4, perfect ? 190 : 120, -Math.PI / 2 + dir * 0.4);
      if (perfect) {
        addRing(bx, by, C.gold, 3, 30, 0.3, 2);
      }
      return true;
    }

    function doTrick(id) {
      if (!started || paused || over || destroyed) { return false; }
      if (!air || crashT > 0) { return false; }
      if (trickT < trickMax) { return false; }
      var def = null;
      for (var i = 0; i < TRICKS.length; i++) {
        if (TRICKS[i].id === id) { def = TRICKS[i]; }
      }
      if (!def) { return false; }
      if (chain >= TRICK_CHAIN_MAX) { return false; }
      trickId = id;
      trickT = 0;
      trickMax = def.dur;
      chain++;
      trickCount++;
      var pts = Math.round(def.pts * (1 + 0.25 * (chain - 1)));
      airPts += pts;
      SFX.pop(chain);
      var sx = ax, sy = ay;
      var tx0 = clamp(sx + rnd(-16, 16), 96, 370);
      addText(tx0, sy - 46 - chain * 6, def.name, chain > 1 ? C.gold2 : C.cyan2, chain > 1 ? 16 : 14, 0.9);
      addText(clamp(sx + rnd(-10, 10), 96, 370), sy - 66 - chain * 6, '+' + pts, C.pink2, 12, 0.8);
      burst(sx, sy + SKR * 0.4, chain > 1 ? C.gold : C.pink, 8 + chain * 2, 220);
      if (chain >= 3) { SFX.cheer(true); }
      return true;
    }

    function reportScore(force) {
      var val = Math.round(score);
      if (!force && val === lastReported) { return; }
      if (!force) {
        if (reportT > 0) { return; }
        reportT = 0.4;
      }
      lastReported = val;
      if (typeof A.setBest === 'function') {
        try { A.setBest(val); } catch (e) { }
      }
    }

    /* ---------------- 3-10. 그리기 ---------------- */
    function drawSkater(px, py, angle, alpha, simple) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle);
      ctx.scale(1.5, 1.5);
      ctx.globalAlpha = alpha == null ? 1 : alpha;

      var fever = feverT > 0;
      var bodyCol = fever ? C.gold : C.cyan;
      var glowCol = fever ? 'rgba(255,212,92,0.85)' : 'rgba(77,232,255,0.85)';

      /* 보드 */
      ctx.save();
      if (!simple) {
        ctx.shadowColor = glowCol;
        ctx.shadowBlur = 14;
      }
      ctx.strokeStyle = C.pink;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      var flip = 1;
      if (trickId === 'kickflip' && trickT < trickMax) {
        flip = Math.cos((trickT / trickMax) * TAU);
      }
      ctx.beginPath();
      ctx.moveTo(-13, -3);
      ctx.lineTo(13, -3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220,252,255,0.95)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-13, -3);
      ctx.lineTo(13, -3);
      ctx.stroke();
      /* 휠 */
      ctx.fillStyle = C.gold;
      ctx.beginPath(); ctx.arc(-8, 0, 2.2 * Math.abs(flip), 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(8, 0, 2.2 * Math.abs(flip), 0, TAU); ctx.fill();
      ctx.restore();

      /* 몸통 */
      var crouch = 0;
      if (trickId === 'grab' && trickT < trickMax) { crouch = 5 * Math.sin((trickT / trickMax) * Math.PI); }
      if (!air) { crouch = Math.max(crouch, Math.min(4, Math.abs(v) / 260)); }
      ctx.save();
      if (!simple) {
        ctx.shadowColor = glowCol;
        ctx.shadowBlur = 10;
      }
      ctx.strokeStyle = bodyCol;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      /* 다리 */
      ctx.beginPath();
      ctx.moveTo(-4, -3);
      ctx.lineTo(-2, -13 + crouch * 0.4);
      ctx.moveTo(5, -3);
      ctx.lineTo(3, -13 + crouch * 0.4);
      ctx.stroke();
      /* 몸 */
      ctx.beginPath();
      ctx.moveTo(0, -13 + crouch * 0.4);
      ctx.lineTo(-1, -25 + crouch * 0.8);
      ctx.stroke();
      /* 팔 */
      var armY = -21 + crouch * 0.7;
      ctx.beginPath();
      if (trickId === 'grab' && trickT < trickMax) {
        ctx.moveTo(-1, armY);
        ctx.lineTo(-9, -8);
        ctx.moveTo(-1, armY);
        ctx.lineTo(8, -10);
      } else {
        ctx.moveTo(-1, armY);
        ctx.lineTo(-11, -16 + crouch * 0.6);
        ctx.moveTo(-1, armY);
        ctx.lineTo(10, -27 + crouch * 0.6);
      }
      ctx.stroke();
      /* 머리 */
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.arc(-1, -30 + crouch * 0.9, 4.6, 0, TAU);
      ctx.fill();
      /* 헬멧 라인 */
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-1, -30 + crouch * 0.9, 4.6, -2.4, -0.9);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    function drawTrail() {
      if (trail.length < 2) { return; }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < trail.length; i++) {
        var t = trail[i];
        var k = i / trail.length;
        var a = k * (feverT > 0 ? 0.34 : 0.2);
        ctx.fillStyle = feverT > 0
          ? 'rgba(255,212,92,' + a.toFixed(3) + ')'
          : 'rgba(120,232,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(t.x, t.y - 14, 4 + k * 5, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawTrickButtons() {
      if (!air || crashT > 0) { return; }
      var bw = 106, bh = 46;
      var gap = 8;
      var total = TRICKS.length * bw + (TRICKS.length - 1) * gap;
      var x0 = (VW - total) / 2;
      var y0 = 766;
      ctx.save();
      for (var i = 0; i < TRICKS.length; i++) {
        var t = TRICKS[i];
        var x = x0 + i * (bw + gap);
        var busy = trickT < trickMax;
        var active = trickId === t.id && busy;
        ctx.fillStyle = active ? 'rgba(255,212,92,0.28)' : 'rgba(10,20,38,0.78)';
        roundRect(ctx, x, y0, bw, bh, 12);
        ctx.fill();
        ctx.strokeStyle = active ? C.gold : 'rgba(77,232,255,0.55)';
        ctx.lineWidth = active ? 2 : 1.2;
        roundRect(ctx, x, y0, bw, bh, 12);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = active ? C.gold2 : '#dff3ff';
        ctx.font = '900 13px ' + FONT;
        ctx.fillText(t.ico + ' ' + t.short, x + bw / 2, y0 + 21);
        ctx.font = '700 9px ' + FONT;
        ctx.fillStyle = 'rgba(159,216,232,0.75)';
        ctx.fillText('[' + t.key + ']  +' + t.pts, x + bw / 2, y0 + 36);
      }
      ctx.restore();
    }

    function drawHud() {
      /* 점수 */
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(159,216,232,0.9)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', 24, 34);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '900 34px ' + FONT;
      ctx.shadowColor = 'rgba(77,232,255,0.6)';
      ctx.shadowBlur = 16;
      ctx.fillText(fmt(score), 22, 68);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(159,216,232,0.72)';
      ctx.font = '700 10.5px ' + FONT;
      ctx.fillText('BEST ' + fmt(Math.max(bestScore, score)), 24, 86);

      /* 속도 */
      var spd = Math.round(Math.abs(v) * 0.13);
      ctx.fillStyle = 'rgba(159,216,232,0.9)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SPEED', 24, 110);
      ctx.fillStyle = '#c8faff';
      ctx.font = '900 20px ' + FONT;
      ctx.fillText(String(spd), 22, 132);
      ctx.fillStyle = 'rgba(159,216,232,0.55)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('km/h', 22 + (spd > 99 ? 40 : 26), 132);

      /* 클린 착지 스트릭 */
      ctx.fillStyle = 'rgba(159,216,232,0.75)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('CLEAN', 24, 154);
      for (var i = 0; i < 5; i++) {
        var on = i < cleanStreak;
        ctx.fillStyle = on ? C.lime : 'rgba(80,110,140,0.55)';
        ctx.beginPath();
        ctx.arc(72 + i * 12, 151, on ? 4 : 3, 0, TAU);
        ctx.fill();
      }

      /* 시간 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(159,216,232,0.9)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('TIME', 456, 34);
      ctx.fillStyle = timeLeft <= 10 ? '#ff8fa6' : '#c8faff';
      ctx.font = '900 30px ' + FONT;
      ctx.shadowColor = timeLeft <= 10 ? 'rgba(255,84,112,0.7)' : 'rgba(77,232,255,0.55)';
      ctx.shadowBlur = 14;
      ctx.fillText(Math.max(0, Math.ceil(timeLeft)) + 's', 456, 66);
      ctx.shadowBlur = 0;

      /* 하트 */
      for (var hh = 0; hh < START_HEARTS; hh++) {
        ctx.fillStyle = hh < hearts ? '#ff5470' : 'rgba(90,60,80,0.55)';
        ctx.font = '700 15px ' + FONT;
        ctx.fillText('\u2665', 456 - hh * 20, 90);
      }

      ctx.textAlign = 'left';

      /* 피버 게이지 / 트릭 체인 */
      if (feverT > 0) {
        var fw = 240;
        ctx.fillStyle = 'rgba(10,20,34,0.8)';
        roundRect(ctx, 200, 140, fw, 16, 8);
        ctx.fill();
        ctx.fillStyle = C.gold;
        ctx.shadowColor = C.gold;
        ctx.shadowBlur = 12;
        roundRect(ctx, 201, 141, Math.max(4, (fw - 2) * clamp(feverT / FEVER_TIME, 0, 1)), 14, 7);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#150d02';
        ctx.font = '800 9.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('\u26A1 FEVER ' + feverT.toFixed(1) + 's', 200 + fw / 2, 152);
      } else if (air && chain > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = C.pink2;
        ctx.font = '800 12px ' + FONT;
        ctx.fillText('TRICK CHAIN ×' + chain, 320, 152);
      } else if (air) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(200,250,255,0.8)';
        ctx.font = '800 11px ' + FONT;
        ctx.fillText('에어 타임! 트릭 버튼을 눌러 콤보', 320, 152);
      }

      /* 펌프 표시 */
      if (pumpFlashT > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(pumpFlashT / 0.26, 0, 1) * 0.8;
        ctx.fillStyle = C.gold;
        ctx.font = '900 14px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('PUMP!', pumpDir > 0 ? 420 : 60, 320);
        ctx.restore();
      }

      /* 안내 */
      if (started && !air && !over && trickCount === 0) {
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = 'rgba(200,250,255,0.85)';
        ctx.font = '700 11.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('좌우를 탭해 펌핑 · 립을 넘으면 트릭 버튼', CX, 838);
        ctx.restore();
      }
      ctx.restore();
    }

    function draw() {
      ctx.save();
      if (shakeT > 0) {
        var m = shakeMag * (shakeT / shakeDur);
        ctx.translate(rnd(-m, m), rnd(-m, m));
      }

      if (backdrop) { ctx.drawImage(backdrop, 0, 0); }
      else { ctx.fillStyle = '#04060f'; ctx.fillRect(0, 0, VW, VH); }

      /* 피버 오라 */
      if (feverT > 0) {
        var fa = 0.16 + 0.1 * Math.sin(tGlobal * 8);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fg = ctx.createRadialGradient(CX, FLOOR - 60, 30, CX, FLOOR - 60, 400);
        fg.addColorStop(0, 'rgba(255,212,92,' + (fa * 0.5).toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      /* 립 글로우 펄스 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var pulse = 0.25 + 0.15 * Math.sin(tGlobal * 3.4);
      var lg = ctx.createLinearGradient(0, LIP_Y, 0, LIP_Y + 30);
      lg.addColorStop(0, 'rgba(77,232,255,' + pulse.toFixed(2) + ')');
      lg.addColorStop(1, 'rgba(77,232,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, LIP_Y, VW, 30);
      ctx.restore();

      /* 표면 위 스케이터 그림자 */
      var gx = skaterX();
      var surfaceY = air ? surfYAtX(gx) : surfY(s);
      ctx.save();
      ctx.globalAlpha = air ? clamp(0.35 - airHeight / 900, 0.05, 0.3) : 0.4;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse(gx, surfaceY - 2, 15, 4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      drawTrail();

      /* 스케이터 */
      var px = skaterX();
      var py = air ? ay : surfY(s) - SKR;
      var angle;
      if (crashT > 0) {
        angle = rot;
      } else if (air) {
        var spin = 0;
        if (trickId === 'spin' && trickT < trickMax) {
          spin = (trickT / trickMax) * TAU;
        }
        angle = spin;
      } else {
        angle = surfAngle(s);
      }
      drawSkater(px, py, angle, 1);

      /* 공중 트릭 잔상 */
      if (air && chain > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var q = 1; q <= 3; q++) {
          ctx.globalAlpha = 0.12 / q;
          drawSkater(px - q * 9 * Math.sign(avx || 1), py + q * 3, angle - q * 0.2, 1, true);
        }
        ctx.restore();
      }

      /* 파티클 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var k = 0; k < parts.length; k++) {
        var pt = parts[k];
        var a = 1 - pt.life / pt.ttl;
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.35 + a * 0.75), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (var r = 0; r < rings.length; r++) {
        var rg = rings[r];
        var rk = 1 - rg.life / rg.ttl;
        ctx.globalAlpha = Math.max(0, rk * 0.9);
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(0.6, rg.w * rk);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, lerp(rg.r0, rg.r1, 1 - rk), 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 텍스트 팝업 */
      for (var t = 0; t < texts.length; t++) {
        var tx = texts[t];
        var ta = 1 - tx.life / tx.ttl;
        ctx.save();
        ctx.globalAlpha = Math.max(0, ta);
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = 'rgba(4,6,15,0.85)';
        ctx.strokeText(tx.text, tx.x, tx.y);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }

      /* 배너 */
      for (var bn = 0; bn < banners.length; bn++) {
        var bd = banners[bn];
        var bk = bd.life / bd.ttl;
        var alpha = bk < 0.14 ? bk / 0.14 : (bk > 0.74 ? (1 - bk) / 0.26 : 1);
        var scale = 1 + (1 - Math.min(1, bk / 0.14)) * 0.22;
        ctx.save();
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.translate(CX, 176);
        ctx.scale(scale, scale);
        ctx.textAlign = 'center';
        ctx.font = '900 27px ' + FONT;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(4,6,15,0.8)';
        ctx.strokeText(bd.title, 0, 0);
        ctx.shadowColor = bd.color;
        ctx.shadowBlur = 22;
        ctx.fillStyle = bd.color;
        ctx.fillText(bd.title, 0, 0);
        if (bd.sub) {
          ctx.shadowBlur = 0;
          ctx.font = '700 13px ' + FONT;
          ctx.fillStyle = 'rgba(238,249,255,0.92)';
          ctx.fillText(bd.sub, 0, 24);
        }
        ctx.restore();
      }

      ctx.restore();

      drawHud();
      drawTrickButtons();

      if (flashT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(' + flashCol + ',' + (flashA * (flashT / flashDur)).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
    }

    /* ---------------- 3-11. 루프 ---------------- */
    function update(dt) {
      if (reportT > 0) { reportT -= dt; }
      if (feverT > 0) {
        feverT -= dt;
        if (feverT <= 0) {
          feverT = 0;
          addText(CX, 320, 'FEVER OVER', C.steel, 13, 1.0);
        }
      }
      if (trickT < trickMax) { trickT += dt; }
      if (lastLandT > 0) { lastLandT -= dt; }

      if (started && !over) {
        timeLeft -= dt;
        if (timeLeft <= 0) {
          timeLeft = 0;
          endRun();
        }
      }

      /* 슬로모: 피버 중 에어 타임 */
      var sdt = dt;
      if (feverT > 0 && air && crashT <= 0) { sdt = dt * 0.62; }
      updateSkater(sdt);

      /* 트레일 */
      if (started && !over) {
        if (air || Math.abs(v) > 300) {
          trail.push({ x: skaterX(), y: air ? ay : surfY(s) });
          if (trail.length > 14) { trail.shift(); }
        } else if (trail.length) {
          trail.shift();
        }
      }

      /* 럼블 사운드 */
      if (started && !over) {
        SFX.roll(v, !air && crashT <= 0);
      } else {
        SFX.roll(0, false);
      }

      updateFX(dt);
      if (score !== lastReported && reportT <= 0) { reportScore(false); }
    }

    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;
      tGlobal += rdt;

      fpsFrames++;
      fpsAcc += rdt;
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsFrames = 0;
        fpsAcc = 0;
      }

      if (paused) { return; }
      update(rdt);
      draw();
    }

    /* ---------------- 3-12. 입력 ---------------- */
    function trickAt(x, y) {
      if (!air || crashT > 0) { return null; }
      var bw = 106, bh = 46, gap = 8;
      var total = TRICKS.length * bw + (TRICKS.length - 1) * gap;
      var x0 = (VW - total) / 2;
      var y0 = 766;
      if (y < y0 || y > y0 + bh) { return null; }
      for (var i = 0; i < TRICKS.length; i++) {
        var bx = x0 + i * (bw + gap);
        if (x >= bx && x <= bx + bw) { return TRICKS[i].id; }
      }
      return null;
    }

    function onPointerDown(e) {
      if (!started || paused || over || destroyed) { return; }
      if (e && e.preventDefault) { e.preventDefault(); }
      SFX.unlock();
      var p = toVirtual(e.clientX, e.clientY);
      pointerDown = { x: p.x, y: p.y, t: tGlobal };
      swiped = false;
      var tid = trickAt(p.x, p.y);
      if (tid) {
        doTrick(tid);
        pointerDown = null;
        return;
      }
      if (air) { return; }
      pump(p.x < CX ? -1 : 1);
      try { if (canvas.setPointerCapture && e.pointerId !== undefined) { canvas.setPointerCapture(e.pointerId); } } catch (err) { }
    }

    function onPointerMove(e) {
      if (!started || paused || over || destroyed) { return; }
      if (!pointerDown) { return; }
      if (e && e.preventDefault) { e.preventDefault(); }
      var p = toVirtual(e.clientX, e.clientY);
      var dx = p.x - pointerDown.x;
      var dy = p.y - pointerDown.y;
      if (air && !swiped && (Math.abs(dx) > 42 || Math.abs(dy) > 42) && (tGlobal - pointerDown.t) < 0.5) {
        swiped = true;
        if (Math.abs(dx) > Math.abs(dy)) { doTrick('spin'); }
        else if (dy < 0) { doTrick('grab'); }
        else { doTrick('kickflip'); }
      }
      if (!air && Math.abs(dx) > 26) {
        pump(dx > 0 ? 1 : -1);
        pointerDown.x = p.x;
        pointerDown.y = p.y;
      }
    }

    function onPointerUp(e) {
      pointerDown = null;
      try { if (canvas.releasePointerCapture && e && e.pointerId !== undefined) { canvas.releasePointerCapture(e.pointerId); } } catch (err) { }
    }

    function onKeyDown(e) {
      if (!started || paused || over || destroyed) { return; }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        e.preventDefault();
        if (air) { avx -= 420 * 0.05; } else { pump(-1); }
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        e.preventDefault();
        if (air) { avx += 420 * 0.05; } else { pump(1); }
      } else if (k === '1') { e.preventDefault(); doTrick('kickflip'); }
      else if (k === '2') { e.preventDefault(); doTrick('spin'); }
      else if (k === '3') { e.preventDefault(); doTrick('grab'); }
      else if (k === '4') { e.preventDefault(); doTrick('grind'); }
      else if (k === ' ' || k === 'Spacebar') {
        e.preventDefault();
        if (e.repeat) { return; }
        doTrick('kickflip');
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && !paused) {
        setPaused(true);
      }
    }

    /* ---------------- 3-13. 시작 · 일시정지 · 정리 ---------------- */
    function resetState() {
      score = 0;
      bestScore = (typeof A.getBest === 'function') ? (Number(A.getBest()) || 0) : 0;
      hearts = START_HEARTS;
      timeLeft = RUN_TIME;
      cleanStreak = 0;
      maxClean = 0;
      feverT = 0;
      feverBannerT = 0;
      bestAir = 0;
      trickCount = 0;
      lastLand = '';
      lastLandT = 0;
      crashT = 0;
      s = 0; v = 0;
      air = false;
      ax = CX; ay = FLOOR - SKR; avx = 0; avy = 0;
      airT = 0; airHeight = 0; chain = 0; airPts = 0;
      trickId = ''; trickT = 0; trickMax = 0;
      rot = 0;
      trail.length = 0;
      parts.length = 0; rings.length = 0; texts.length = 0; banners.length = 0;
      shakeT = 0; shakeMag = 0;
      flashT = 0; flashA = 0;
      pumpFlashT = 0;
      launchFlash = 0;
      lastReported = -1;
      reportT = 0;
      over = false;
      paused = false;
      phase = 'play';
      overVeil.hidden = true;
      pauseVeil.hidden = true;
    }

    function startRun() {
      resetState();
      started = true;
      startVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
      addBanner('DROP IN!', '80초 · 하트 3개 · 클린 착지 5연속이면 피버', C.cyan, 1.7);
    }

    function setPaused(v2) {
      var next = !!v2;
      if (paused === next) { return; }
      paused = next;
      pauseVeil.hidden = !next;
      if (!next) { lastTs = 0; }
      if (next) { SFX.roll(0, false); }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', next ? 'true' : 'false'); }
      } catch (e) { }
    }

    function restart() {
      pauseVeil.hidden = true;
      overVeil.hidden = true;
      paused = false;
      started = false;
      startRun();
    }

    function endRun() {
      if (over) { return; }
      over = true;
      SFX.roll(0, false);
      reportScore(true);
      SFX.over();
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 6 + Math.round(trickCount * 1.1) + maxClean);
        try { A.addCoins(coins, '네온 스케이트 파크'); } catch (e) { }
      }
      overTitle.textContent = score >= 8000 ? 'NEON LEGEND' : (score >= 4000 ? 'PARK PRO' : 'SESSION OVER');
      overTitle.className = 'ns-over-title' + (score >= 4000 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.air.textContent = bestAir + 'px';
      overRefs.tricks.textContent = String(trickCount);
      overNote.textContent = '클린 최고 ' + maxClean + '연속' + (isBest ? ' · NEW BEST!' : '');
      overVeil.hidden = false;
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      try { SFX.dispose(); } catch (e) { }
      try { if (styleEl && styleEl.parentNode) { styleEl.parentNode.removeChild(styleEl); } } catch (e) { }
      try { if (host && host.parentNode) { host.parentNode.removeChild(host); } } catch (e) { }
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      backdrop = null;
      trail.length = 0; parts.length = 0; rings.length = 0; texts.length = 0; banners.length = 0;
    }

    /* ---------------- 3-14. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); restart(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); restart(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    backdrop = buildBackdrop();
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-15. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: restart,
      resize: resize,
      __qa: function () {
        return {
          started: started, paused: paused, over: over, phase: phase,
          score: score, best: (typeof A.getBest === 'function') ? (Number(A.getBest()) || 0) : bestScore,
          hearts: hearts, time: Math.round(timeLeft * 10) / 10,
          s: Math.round(s), v: Math.round(v), air: air,
          height: Math.round(airHeight), chain: chain, tricks: trickCount,
          clean: cleanStreak, maxClean: maxClean, fever: Math.round(feverT * 10) / 10,
          bestAir: bestAir, crash: Math.round(crashT * 100) / 100,
          x: Math.round(skaterX()), y: Math.round(skaterY()), fps: Math.round(fpsAvg)
        };
      },
      __qaStart: startRun,
      __qaPump: function (dir) { return pump(dir || 1); },
      __qaBoost: function (spin) {
        var dir = (spin == null ? s : spin) >= 0 ? 1 : -1;
        s = dir * SMAX;
        v = dir * 860;
        launch(dir);
        return { air: air, v: Math.round(v) };
      },
      __qaTrick: function (id) { return doTrick(id); },
      __qaChain: function () {
        var ids = ['kickflip', 'spin', 'grab', 'grind'];
        for (var i = 0; i < ids.length; i++) {
          if (trickT >= trickMax) { doTrick(ids[i]); }
        }
        return chain;
      },
      __qaLandNow: function () {
        if (!air) { return false; }
        ay = surfYAtX(ax) - SKR;
        avy = Math.max(200, avy);
        land();
        return true;
      },
      __qaAirAt: function (x, y, vy) {
        air = true;
        airDir = 1;
        ax = x; ay = y;
        avx = 0;
        avy = vy || 0;
        airT = 0.2;
        return true;
      },
      __qaHurt: function () { hearts = Math.max(0, hearts - 1); if (hearts <= 0) { endRun(); } return hearts; },
      __qaTime: function (t) { timeLeft = Math.max(0, Number(t) || 0); if (timeLeft <= 0) { endRun(); } return timeLeft; },
      __qaOver: function () { endRun(); return over; },
      __qaSetup: function (ss, vv) { s = clamp(Number(ss) || 0, -SMAX, SMAX); v = Number(vv) || 0; air = false; return { s: s, v: v }; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-skate',
    title: '네온 스케이트 파크: 하프파이프 트릭',
    name: '네온 스케이트 파크: 하프파이프 트릭',
    icon: '\uD83D\uDEF9',
    genre: '스피드',
    desc: '네온 하프파이프에서 좌우를 탭해 펌핑하면 고도가 올라갑니다. 립을 넘어 뜨면 킥플립·360 스핀·인디 그랩·립 그라인드 4종 트릭을 섞어 콤보를 만들고, 파이프 각도에 맞춰 착지하세요. PERFECT LANDING은 점수 ×1.5, 각도가 틀어지면 WIPE OUT으로 하트가 줄어듭니다. 클린 착지 5연속이면 ⚡ SICK TRICK FEVER 8초(점수 2배 + 슬로모 에어).',
    accents: ['#4de8ff', '#ff4fd8'],
    keywords: '스케이트 스케이트보드 하프파이프 트릭 에어 킥플립 360 그랩 그라인드 착지 콤보 피버 네온 스포츠 skate skateboard halfpipe trick air kickflip grab grind landing',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
