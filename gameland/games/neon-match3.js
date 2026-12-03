/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON JEWEL CRUSH — HYPER MATCH-3  (id: neon-match3)
 * ----------------------------------------------------------------------------
 *  v6.0 신작 2호 (100번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 8x8 네온 보석 보드. 스와이프(또는 탭-탭)로 인접 보석을 교환해
 *      3개 이상 같은 색을 맞추면 터지는 정통 매치3 퍼즐.
 *    · 특수 보석 : 4개 일자 → ⚡ 라인 블래스트(그 줄 전체),
 *      L/T자 5개 → 💥 네온 밤(3x3), 5개 일자 → 🌈 프리즘 코어(같은 색 전체 소거).
 *    · 연쇄(Cascade) 배수 · 유효 수 자동 감지(막히면 자동 셔플).
 *    · 스테이지 목표 점수 + 남은 이동 횟수 시스템.
 *    · 5연쇄 이상 또는 특수 보석 3연쇄 → 💎 HYPER CASCADE FEVER 8초
 *      (점수 ×2 + 네온 충격파).
 *
 *  연출
 *    · 네온 보드 글로우 · 젬 버스트 파티클 · 라인 레이저 · 밤 폭발 링 ·
 *      프리즘 무지개 파동 · 부드러운 낙하 트윈 · 화면 흔들림 · 피버 오라
 *    · WebAudio — 교환 틱 · 매치 화음(연쇄 수 상승) · 특수 폭발 · 피버 팡파르
 *
 *  포털 계약
 *    destroy() · pause()/resume()(입력 가드) · resize() · api.setBest 실시간
 *    종료 시 .gm-overlay/.gm-result-card, '다시 도전'
 *    @media (max-height:620px) 4분할 압축 카드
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
  var MAX_DPR = 2;
  var TAU = Math.PI * 2;

  var COLS = 8;
  var ROWS = 8;
  var CELL = 50;
  var BX = (VW - COLS * CELL) / 2;      /* 56 */
  var BY = 190;
  var BOARD_W = COLS * CELL;
  var BOARD_H = ROWS * CELL;
  var GAP = 2.4;

  var HUD_H = 120;
  var PANEL_Y = 620;

  var FEVER_TIME = 8;
  var FEVER_CASCADE = 5;
  var STAGE_MOVES = 22;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#05060f', bg1: '#0a1024', bg2: '#120a24',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff5468', ember: '#ff9a3c', ink: '#eef7ff',
    dim: '#5d6d92', white: '#ffffff'
  };

  /* 색 6종 — 색약 시인성을 위해 모양도 함께 구분 */
  var GEMS = [
    { color: C.pink, dark: '#8a1160', shape: 'diamond', name: 'PINK' },
    { color: C.cyan, dark: '#0a6a86', shape: 'circle', name: 'CYAN' },
    { color: C.gold, dark: '#8a6410', shape: 'triangle', name: 'GOLD' },
    { color: C.green, dark: '#12785c', shape: 'square', name: 'MINT' },
    { color: C.violet, dark: '#5a3d8a', shape: 'star', name: 'VIOLET' },
    { color: C.ember, dark: '#8a4610', shape: 'hex', name: 'AMBER' }
  ];

  var SP_NONE = 0, SP_ROW = 1, SP_COL = 2, SP_BOMB = 3, SP_PRISM = 4;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

  function hexA(hex, a) {
    var h = String(hex || '#3ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function rr(g, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rad, y);
    g.lineTo(x + w - rad, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rad);
    g.lineTo(x + w, y + h - rad);
    g.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    g.lineTo(x + rad, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rad);
    g.lineTo(x, y + rad);
    g.quadraticCurveTo(x, y, x + rad, y);
    g.closePath();
  }

  /* ==========================================================================
   * 1. WebAudio 신스
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null, master = null, noiseBuf = null;

    function allowed() {
      if (api && typeof api.soundOn === 'boolean') { return api.soundOn; }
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
          master.gain.value = 0.3;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var pr = ctx.resume(); if (pr && pr.catch) { pr.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }
    function tone(o) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      var t0 = c.currentTime + (o.delay || 0);
      var dur = o.dur || 0.1;
      var osc = c.createOscillator();
      osc.type = o.type || 'triangle';
      osc.frequency.setValueAtTime(Math.max(24, o.freq || 440), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + dur); }
      var g = c.createGain();
      var peak = o.gain == null ? 0.1 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    }
    function noise(dur, gain, freq, delay, type, q) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.6);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 1500, t0);
      f.Q.value = q == null ? 1.1 : q;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.1), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51, 1567.98];

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      pick: function () { tone({ freq: 860, dur: 0.05, type: 'triangle', gain: 0.06 }); },
      swap: function () {
        tone({ freq: 520, dur: 0.05, type: 'square', gain: 0.06 });
        tone({ freq: 760, dur: 0.05, type: 'triangle', gain: 0.05, delay: 0.03 });
      },
      invalid: function () {
        tone({ freq: 190, to: 130, dur: 0.13, type: 'sawtooth', gain: 0.08 });
      },
      match: function (n, cascade) {
        var base = clamp(cascade, 0, 8);
        var cnt = clamp(n, 1, 5);
        for (var i = 0; i < cnt; i++) {
          var f = SCALE[clamp(base + i, 0, 10)];
          tone({ freq: f, dur: 0.11, type: 'triangle', gain: 0.075, delay: i * 0.045 });
        }
        noise(0.12, 0.05, 3200, 0, 'highpass', 1.2);
      },
      special: function () {
        tone({ freq: 220, to: 660, dur: 0.22, type: 'sawtooth', gain: 0.09 });
        noise(0.24, 0.09, 1800, 0, 'bandpass', 0.9);
      },
      prism: function () {
        [784, 988, 1175, 1397, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.06, delay: i * 0.05 });
        });
      },
      drop: function () { tone({ freq: 320, dur: 0.07, type: 'triangle', gain: 0.05, to: 210 }); },
      fever: function () {
        [523, 659, 784, 1046, 1319, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'sawtooth', gain: 0.06, delay: i * 0.06 });
        });
      },
      clear: function () {
        [523, 659, 784, 1046, 1319].forEach(function (f, i) {
          tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.08, delay: i * 0.08 });
        });
      },
      over: function () {
        [440, 349, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'sawtooth', gain: 0.07, delay: i * 0.12 });
        });
      },
      ui: function () { tone({ freq: 700, dur: 0.06, type: 'triangle', gain: 0.07 }); },
      shuffle: function () {
        for (var i = 0; i < 5; i++) {
          tone({ freq: 400 + i * 90, dur: 0.06, type: 'square', gain: 0.05, delay: i * 0.04 });
        }
      }
    };
  }

  /* ==========================================================================
   * 2. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 2-1. 스타일 ---------------- */
    var CSS = [
      '.nm3-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060f;font-family:', FONT, ';}',
      '.nm3-host [hidden]{display:none !important;}',
      '.nm3-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nm3-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(201,167,255,0.16),rgba(5,6,16,0.94) 55%,rgba(5,6,16,0.985));}',
      '.nm3-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(18,18,46,0.97),rgba(7,8,20,0.99));',
      'border:1.5px solid rgba(201,167,255,0.4);box-shadow:0 0 38px rgba(201,167,255,0.16),0 0 76px rgba(62,231,255,0.12);}',
      '.nm3-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(201,167,255,0.85));}',
      '.nm3-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nm3-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9d7ff;opacity:0.9;}',
      '.nm3-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f5;}',
      '.nm3-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b0c4d8;}',
      '.nm3-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.nm3-rules b{color:#ffd166;font-weight:700;flex:0 0 54px;}',
      '.nm3-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#0a0616;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff 58%,#ff56d1);box-shadow:0 6px 24px rgba(201,167,255,0.28);}',
      '.nm3-btn:active{transform:scale(0.965);}',
      '.nm3-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(201,167,255,0.36);',
      'background:rgba(201,167,255,0.08);color:#e2d9ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nm3-btn2:active{transform:scale(0.97);}',
      '.nm3-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8398b0;}',
      '.nm3-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nm3-stat{padding:9px 6px;border-radius:12px;background:rgba(201,167,255,0.08);border:1px solid rgba(201,167,255,0.22);}',
      '.nm3-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#a8bde0;}',
      '.nm3-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.nm3-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#d8f8ff;}',
      '.nm3-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nm3-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(201,167,255,0.46);}',
      '.nm3-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nm3-veil{padding:6px;}',
      '.nm3-card{padding:10px 13px 8px;border-radius:16px;}',
      '.nm3-ico{font-size:25px;}',
      '.nm3-title{font-size:18px;}',
      '.nm3-sub{font-size:8px;letter-spacing:1.4px;}',
      '.nm3-desc{display:none;}',
      '.nm3-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.nm3-rules li{margin-bottom:0;}',
      '.nm3-rules b{flex:0 0 44px;}',
      '.nm3-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nm3-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nm3-note{display:none;}',
      '.nm3-stats{gap:5px;margin-top:8px;}',
      '.nm3-stat{padding:5px 4px;}',
      '.nm3-stat span{font-size:8.5px;}',
      '.nm3-stat strong{font-size:15px;}',
      '.nm3-over-title{font-size:17px;}',
      '.nm3-scoreline{margin-top:4px;font-size:19px;}',
      '.nm3-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nm3-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nm3-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nm3-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 2-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nm3-veil');
    var startCard = el('div', 'nm3-card');
    startCard.appendChild(el('div', 'nm3-ico', '💎'));
    startCard.appendChild(el('div', 'nm3-title', '네온 주얼 크러시'));
    startCard.appendChild(el('div', 'nm3-sub', 'HYPER MATCH-3 · 8×8'));
    startCard.appendChild(el('div', 'nm3-desc',
      '8×8 네온 보드에서 인접한 보석을 스와이프해 3개 이상 맞추세요. ' +
      '4개는 ⚡ 라인 블래스트, L/T자 5개는 💥 네온 밤, 5개 일자는 🌈 프리즘 코어!'));
    var rules = el('ul', 'nm3-rules');
    [
      ['교환', '스와이프 · 탭-탭'],
      ['특수', '4 / L·T / 5 일자'],
      ['연쇄', 'Cascade 배수'],
      ['피버', '5연쇄 → 8초 ×2'],
      ['목표', '스테이지 점수 · 이동']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nm3-btn', '💎 크러시 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nm3-note', '유효 수 자동 감지 · 막히면 자동 셔플'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 2-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nm3-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nm3-card');
    pauseCard.appendChild(el('div', 'nm3-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'nm3-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nm3-desc', '보드가 잠시 멈췄습니다. 준비되면 이어가세요.'));
    var resumeBtn = el('button', 'nm3-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nm3-btn2', '↺ 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nm3-btn2', '← 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 2-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nm3-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nm3-card gm-result-card');
    overCard.appendChild(el('div', 'nm3-ico', '💎'));
    var overTitle = el('div', 'nm3-over-title hot', 'MOVES OUT');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nm3-sub', 'NEON JEWEL CRUSH · HYPER MATCH-3'));
    var overScoreLine = el('div', 'nm3-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nm3-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['MAX CASCADE', 'cascade']].forEach(function (d) {
      var st = el('div', 'nm3-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nm3-btn', '↻ 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nm3-btn2', '← 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nm3-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 2-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';              /* ready | intro | idle | swap | clear | fall | stageclear | over */

    var board = new Array(ROWS * COLS).fill(null);
    var score = 0;
    var bestScore = (typeof A.best === 'number' ? A.best : 0);
    var stage = 1;
    var stageGoal = 1600;
    var stageBase = 0;
    var moves = STAGE_MOVES;
    var cascade = 0;
    var maxCascade = 0;
    var feverT = 0;
    var comboShow = 0;
    var phaseT = 0;

    var sel = -1;                     /* 선택된 칸 */
    var drag = null;                  /* {startR,startC,x,y,moved} */
    var pendingSwap = null;           /* {a,b,valid} */
    var pendingHits = null;
    var lastSwapAt = 0;

    var parts = [];
    var rings = [];
    var texts = [];
    var beams = [];
    var banners = [];
    var shakeT = 0, shakeMag = 0;
    var flashT = 0, flashA = 0;
    var tGlobal = 0;
    var fpsAvg = 60, fpsAcc = 0, fpsFrames = 0;
    var idleHintT = 0;
    var hintPair = null;
    var backdrop = null;
    var shuffleT = 0;
    var stageClearT = 0;
    var introT = 0;
    var lastReport = -9;

    /* ---------------- 2-6. 이펙트 헬퍼 ---------------- */
    function spawnPart(x, y, o) {
      o = o || {};
      if (parts.length > 460) { parts.shift(); }
      parts.push({
        x: x, y: y,
        vx: o.vx == null ? 0 : o.vx,
        vy: o.vy == null ? 0 : o.vy,
        t: 0, ttl: o.ttl == null ? 0.5 : o.ttl,
        size: o.size == null ? 3 : o.size,
        color: o.color || C.gold,
        grav: o.grav == null ? 380 : o.grav,
        drag: o.drag == null ? 0.92 : o.drag,
        shape: o.shape || 'circle',
        spin: o.spin || 0, rot: 0
      });
    }
    function burst(x, y, n, o) {
      o = o || {};
      var spread = o.spread == null ? TAU : o.spread;
      var baseA = o.angle == null ? 0 : o.angle;
      for (var i = 0; i < n; i++) {
        var a = baseA + (Math.random() - 0.5) * spread;
        var sp = rand(o.speedMin == null ? 60 : o.speedMin, o.speedMax == null ? 300 : o.speedMax);
        spawnPart(x, y, {
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          ttl: rand((o.ttl || 0.5) * 0.55, (o.ttl || 0.5) * 1.35),
          size: rand((o.size || 3) * 0.5, (o.size || 3) * 1.55),
          color: o.colors ? pick(o.colors) : (o.color || C.gold),
          grav: o.grav, shape: o.shape || 'circle', spin: rand(-9, 9)
        });
      }
    }
    function ring(x, y, r0, r1, color, ttl, width) {
      if (rings.length > 70) { rings.shift(); }
      rings.push({ x: x, y: y, r0: r0, r1: r1, color: color || C.gold, t: 0, ttl: ttl || 0.4, w: width || 3 });
    }
    function text(x, y, str, color, size, ttl) {
      if (texts.length > 22) { texts.shift(); }
      texts.push({ x: x, y: y, str: str, color: color || C.ink, size: size || 18, t: 0, ttl: ttl || 0.7, vy: -46 });
    }
    function banner(str, color, ttl) {
      banners.push({ str: str, color: color || C.gold, t: 0, ttl: ttl || 1.1 });
    }
    function shake(mag, dur) { shakeMag = Math.max(shakeMag, mag); shakeT = Math.max(shakeT, dur || 0.2); }
    function flash(a, dur) { flashA = Math.max(flashA, a); flashT = Math.max(flashT, dur || 0.16); }
    function beam(x0, y0, x1, y1, color, ttl, w) {
      beams.push({ x0: x0, y0: y0, x1: x1, y1: y1, color: color || C.gold, t: 0, ttl: ttl || 0.32, w: w || 12 });
    }

    /* ---------------- 2-7. 보드 코어 ---------------- */
    function idx(r, c) { return r * COLS + c; }
    function inB(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS; }
    function getT(r, c) { return inB(r, c) ? board[idx(r, c)] : null; }
    function cxOf(c) { return BX + c * CELL + CELL / 2; }
    function cyOf(r) { return BY + r * CELL + CELL / 2; }

    function newTile(color, sp) {
      return { color: color == null ? randi(0, GEMS.length - 1) : color, sp: sp || 0, ox: 0, oy: 0, pop: 0, sc: 0, wob: rand(0, 6.28) };
    }

    function clearBoard() {
      for (var i = 0; i < board.length; i++) { board[i] = null; }
    }

    function fillBoard() {
      /* 초기 보드는 즉시 매치가 없도록 */
      var guard = 0;
      do {
        clearBoard();
        for (var r = 0; r < ROWS; r++) {
          for (var c = 0; c < COLS; c++) {
            var col, tries = 0;
            do {
              col = randi(0, GEMS.length - 1);
              tries++;
            } while (tries < 30 && makesImmediate(r, c, col));
            board[idx(r, c)] = newTile(col, 0);
          }
        }
        guard++;
      } while (guard < 40 && findRuns().length > 0);
      if (findRuns().length > 0) {
        /* 마지막 안전망 */
        for (var i2 = 0; i2 < board.length; i2++) { if (board[i2]) { board[i2].color = i2 % GEMS.length; } }
      }
      for (var k = 0; k < board.length; k++) { if (board[k]) { board[k].oy = -rand(40, 300); } }
    }

    function makesImmediate(r, c, color) {
      var n = 0, cc;
      for (cc = c - 1; cc >= 0 && getT(r, cc) && getT(r, cc).color === color; cc--) { n++; }
      if (n >= 2) { return true; }
      n = 0;
      for (var rr = r - 1; rr >= 0 && getT(rr, c) && getT(rr, c).color === color; rr--) { n++; }
      return n >= 2;
    }

    /* 3개 이상 런 찾기 */
    function findRuns() {
      var runs = [];
      var r, c, col, run;
      for (r = 0; r < ROWS; r++) {
        c = 0;
        while (c < COLS) {
          var t = getT(r, c);
          if (!t) { c++; continue; }
          col = t.color;
          var c0 = c;
          while (c + 1 < COLS) {
            var t2 = getT(r, c + 1);
            if (!t2 || t2.color !== col) { break; }
            c++;
          }
          var len = c - c0 + 1;
          if (len >= 3) { runs.push({ dir: 'h', r: r, c0: c0, len: len, color: col }); }
          c++;
        }
      }
      for (c = 0; c < COLS; c++) {
        r = 0;
        while (r < ROWS) {
          var tv = getT(r, c);
          if (!tv) { r++; continue; }
          col = tv.color;
          var r0 = r;
          while (r + 1 < ROWS) {
            var tv2 = getT(r + 1, c);
            if (!tv2 || tv2.color !== col) { break; }
            r++;
          }
          var len2 = r - r0 + 1;
          if (len2 >= 3) { runs.push({ dir: 'v', c: c, r0: r0, len: len2, color: col }); }
          r++;
        }
      }
      return runs;
    }

    /* 매치 수집 + 특수 보석 결정 + 기존 특수 연쇄 */
    function collectMatches() {
      var runs = findRuns();
      if (!runs.length) { return null; }

      var hits = {};
      var hitList = [];
      var i, k, run;
      function addHit(r, c) {
        if (!inB(r, c)) { return; }
        var id = idx(r, c);
        if (hits[id]) { return; }
        hits[id] = 1;
        hitList.push(id);
      }
      for (i = 0; i < runs.length; i++) {
        run = runs[i];
        if (run.dir === 'h') { for (k = 0; k < run.len; k++) { addHit(run.r, run.c0 + k); } }
        else { for (k = 0; k < run.len; k++) { addHit(run.r0 + k, run.c); } }
      }

      /* 기존 특수 보석 연쇄 발동 */
      var triggered = [];
      var guard = 0;
      var grew = true;
      while (grew && guard < 6) {
        grew = false;
        guard++;
        for (i = 0; i < hitList.length; i++) {
          var id2 = hitList[i];
          var t = board[id2];
          if (!t || !t.sp || t.__trig) { continue; }
          t.__trig = 1;
          triggered.push(id2);
          var r2 = Math.floor(id2 / COLS), c2 = id2 % COLS;
          if (t.sp === SP_ROW) {
            for (k = 0; k < COLS; k++) { if (!hits[idx(r2, k)]) { addHit(r2, k); grew = true; } }
            beam(BX, cyOf(r2), BX + BOARD_W, cyOf(r2), C.gold, 0.34, 14);
          } else if (t.sp === SP_COL) {
            for (k = 0; k < ROWS; k++) { if (!hits[idx(k, c2)]) { addHit(k, c2); grew = true; } }
            beam(cxOf(c2), BY, cxOf(c2), BY + BOARD_H, C.cyan, 0.34, 14);
          } else if (t.sp === SP_BOMB) {
            for (var dr = -1; dr <= 1; dr++) {
              for (var dc = -1; dc <= 1; dc++) {
                if (!inB(r2 + dr, c2 + dc)) { continue; }
                if (!hits[idx(r2 + dr, c2 + dc)]) { addHit(r2 + dr, c2 + dc); grew = true; }
              }
            }
            ring(cxOf(c2), cyOf(r2), 8, CELL * 1.9, C.ember, 0.42, 6);
          } else if (t.sp === SP_PRISM) {
            for (k = 0; k < board.length; k++) {
              var tk = board[k];
              if (tk && tk.color === t.color && !hits[k]) { addHit(Math.floor(k / COLS), k % COLS); grew = true; }
            }
            ring(cxOf(c2), cyOf(r2), 10, CELL * 3.2, C.violet, 0.55, 5);
          }
        }
      }

      /* 새 특수 보석 결정 */
      var specials = {};
      function mark(id3, sp, color, weight) {
        var cur = specials[id3];
        if (cur && cur.w >= weight) { return; }
        specials[id3] = { sp: sp, color: color, w: weight };
      }
      /* 5개 일자 → 프리즘 */
      for (i = 0; i < runs.length; i++) {
        run = runs[i];
        if (run.len < 5) { continue; }
        var mid = run.dir === 'h' ? idx(run.r, run.c0 + (run.len >> 1)) : idx(run.r0 + (run.len >> 1), run.c);
        mark(mid, SP_PRISM, run.color, 4);
      }
      /* L/T 교차 → 밤 */
      for (i = 0; i < hitList.length; i++) {
        var hid = hitList[i];
        var hr = Math.floor(hid / COLS), hc = hid % COLS;
        var hLen = 0, vLen = 0;
        for (k = 0; k < runs.length; k++) {
          var rn = runs[k];
          if (rn.dir === 'h' && rn.r === hr && hc >= rn.c0 && hc < rn.c0 + rn.len) { hLen = Math.max(hLen, rn.len); }
          if (rn.dir === 'v' && rn.c === hc && hr >= rn.r0 && hr < rn.r0 + rn.len) { vLen = Math.max(vLen, rn.len); }
        }
        if (hLen >= 3 && vLen >= 3 && hLen < 5 && vLen < 5) {
          var tt = board[hid];
          if (tt) { mark(hid, SP_BOMB, tt.color, 3); }
        }
      }
      /* 4개 일자 → 라인 */
      for (i = 0; i < runs.length; i++) {
        run = runs[i];
        if (run.len !== 4) { continue; }
        var mid2 = run.dir === 'h' ? idx(run.r, run.c0 + 1 + (run.len >> 1)) : idx(run.r0 + 1 + (run.len >> 1), run.c);
        mark(mid2, run.dir === 'h' ? SP_ROW : SP_COL, run.color, 2);
      }

      return { hits: hits, hitList: hitList, specials: specials, triggered: triggered, runs: runs };
    }

    /* 즉시 매치가 생기는지 (교환 유효성) */
    function hasMatchAt() {
      var runs = findRuns();
      return runs.length > 0;
    }

    function wouldMatch(r1, c1, r2, c2) {
      var a = getT(r1, c1), b = getT(r2, c2);
      if (!a || !b) { return false; }
      board[idx(r1, c1)] = b; board[idx(r2, c2)] = a;
      var ok = hasMatchAt();
      board[idx(r1, c1)] = a; board[idx(r2, c2)] = b;
      return ok;
    }

    function validMovesList(limit) {
      var out = [];
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          if (c + 1 < COLS && wouldMatch(r, c, r, c + 1)) { out.push([r, c, r, c + 1]); }
          if (r + 1 < ROWS && wouldMatch(r, c, r + 1, c)) { out.push([r, c, r + 1, c]); }
          if (limit && out.length >= limit) { return out; }
        }
      }
      return out;
    }

    /* ---------------- 2-8. 스코어 · 피버 ---------------- */
    function mult() {
      var m = 1 + Math.min(3, cascade * 0.28);
      if (feverT > 0) { m *= 2; }
      return m;
    }

    function startFever() {
      feverT = FEVER_TIME;
      SFX.fever();
      flash(0.24, 0.35);
      shake(3.2, 0.36);
      banner('💎 HYPER CASCADE FEVER ×2', C.violet, 1.7);
      ring(240, BY + BOARD_H / 2, 20, 420, C.violet, 0.65, 8);
      for (var i = 0; i < 3; i++) {
        ring(rand(BX, BX + BOARD_W), rand(BY, BY + BOARD_H), 6, 160, pick([C.cyan, C.pink, C.gold]), 0.5, 4);
      }
    }

    function stageGoalFor(s) { return Math.round(1500 + (s - 1) * 1150); }

    function beginStage(s) {
      stage = s;
      stageGoal = stageGoalFor(s);
      stageBase = score;
      moves = STAGE_MOVES;
      cascade = 0;
      fillBoard();
      phase = 'intro';
      introT = 1.1;
      banner('STAGE ' + s + ' · 목표 ' + fmt(stageGoal) + '점', C.cyan, 1.5);
    }

    function startRun() {
      SFX.unlock();
      score = 0; stage = 1; cascade = 0; maxCascade = 0; feverT = 0;
      over = false; sel = -1; drag = null; pendingSwap = null; hintPair = null;
      parts.length = 0; rings.length = 0; texts.length = 0; beams.length = 0; banners.length = 0;
      startVeil.hidden = true; overVeil.hidden = true; pauseVeil.hidden = true;
      paused = false;
      beginStage(1);
      if (typeof A.addPlay === 'function') { A.addPlay(); }
    }

    function finishRun(clearedAll) {
      if (over) { return; }
      over = true;
      phase = 'over';
      var total = Math.round(score);
      if (clearedAll) { SFX.clear(); } else { SFX.over(); }
      if (typeof A.setBest === 'function') { A.setBest(total); }
      if (typeof A.addCoins === 'function') {
        A.addCoins(clamp(Math.floor(total / 1200) + stage * 2, 0, 40));
      }
      overTitle.textContent = clearedAll ? 'NEON OVERLOAD' : 'MOVES OUT';
      overTitle.className = 'nm3-over-title' + (clearedAll ? ' hot' : '');
      overScoreLine.textContent = fmt(total) + '점';
      overRefs.score.textContent = fmt(total);
      overRefs.best.textContent = fmt(Math.max(total, bestScore));
      overRefs.stage.textContent = String(stage);
      overRefs.cascade.textContent = String(maxCascade);
      overNote.textContent = 'STAGE ' + stage + ' · 최대 ' + maxCascade + '연쇄 · 남은 이동 ' + moves;
      overVeil.hidden = false;
      shake(2.6, 0.4);
    }

    /* ---------------- 2-9. 교환 · 클리어 · 낙하 ---------------- */
    function attemptSwap(r1, c1, r2, c2) {
      if (phase !== 'idle' || over || !started) { return false; }
      var a = getT(r1, c1), b = getT(r2, c2);
      if (!a || !b) { return false; }
      var valid = wouldMatch(r1, c1, r2, c2) || a.sp === SP_PRISM || b.sp === SP_PRISM;
      board[idx(r1, c1)] = b; board[idx(r2, c2)] = a;
      /* 시각 오프셋 : 새 칸 기준으로 이전 위치만큼 밀어 둔다 */
      b.ox = (c1 - c2) * CELL; b.oy = (r1 - r2) * CELL;
      a.ox = (c2 - c1) * CELL; a.oy = (r2 - r1) * CELL;
      pendingSwap = { r1: r1, c1: c1, r2: r2, c2: c2, a: a, b: b, valid: valid };
      phase = 'swap';
      phaseT = 0;
      sel = -1;
      hintPair = null;
      if (valid) { SFX.swap(); } else { SFX.invalid(); }
      return true;
    }

    function swapBack() {
      var p = pendingSwap;
      if (!p) { return; }
      board[idx(p.r1, p.c1)] = p.a;
      board[idx(p.r2, p.c2)] = p.b;
      p.a.ox = (p.c2 - p.c1) * CELL; p.a.oy = (p.r2 - p.r1) * CELL;
      p.b.ox = (p.c1 - p.c2) * CELL; p.b.oy = (p.r1 - p.r2) * CELL;
      pendingSwap = null;
      shake(1.6, 0.16);
      phase = 'idle';
      phaseT = 0;
    }

    function applyClear(res) {
      var hitList = res.hitList;
      var specials = res.specials;
      var i, id, t;
      var gained = 0;
      var clearedCount = 0;
      var specialActivated = res.triggered.length;

      for (i = 0; i < hitList.length; i++) {
        id = hitList[i];
        t = board[id];
        if (!t) { continue; }
        var r = Math.floor(id / COLS), c = id % COLS;
        var keep = specials[id];
        if (keep && !t.sp) {
          /* 특수 보석 생성 — 이 칸은 남기고 새 특수로 교체 */
          var ng = newTile(keep.color, keep.sp);
          ng.sc = 1;
          board[id] = ng;
          ring(cxOf(c), cyOf(r), 6, CELL * 0.95, keep.sp === SP_PRISM ? C.violet : (keep.sp === SP_BOMB ? C.ember : C.gold), 0.5, 4);
          burst(cxOf(c), cyOf(r), 10, {
            colors: [GEMS[keep.color].color, C.white], speedMin: 40, speedMax: 180, ttl: 0.45, size: 2.6
          });
          SFX.special();
          continue;
        }
        /* 기존 특수 보석이 터지면 화려하게 */
        if (t.sp) {
          specialActivated++;
          if (t.sp === SP_PRISM) { SFX.prism(); flash(0.12, 0.2); }
          ring(cxOf(c), cyOf(r), 4, CELL * 1.4, GEMS[t.color].color, 0.4, 4);
        }
        clearedCount++;
        gained += 62 * (1 + cascade * 0.3);
        burst(cxOf(c), cyOf(r), 7, {
          colors: [GEMS[t.color].color, GEMS[t.color].dark, C.white],
          speedMin: 60, speedMax: 240, ttl: 0.5, size: 3, shape: 'square', grav: 260
        });
        board[id] = null;
      }

      if (clearedCount > 0) { SFX.match(clearedCount, cascade); }
      if (specialActivated >= 2) { SFX.special(); }

      var bonus = specialActivated * 220;
      gained = gained * mult() + bonus;
      score += gained;
      if (gained > 0) {
        text(240, BY - 18, '+' + fmt(Math.round(gained)), C.gold, 18, 0.75);
      }
      if (clearedCount >= 8) { shake(2.2, 0.2); }

      /* 피버 조건 */
      if (cascade + 1 >= FEVER_CASCADE || specialActivated >= 3) {
        if (feverT <= 0) { startFever(); }
      }
      if (specialActivated >= 3 && feverT > 0) { feverT = Math.min(FEVER_TIME + 2, feverT + 1.5); }
    }

    function applyGravity() {
      for (var c = 0; c < COLS; c++) {
        var write = ROWS - 1;
        for (var r = ROWS - 1; r >= 0; r--) {
          var t = board[idx(r, c)];
          if (!t) { continue; }
          if (r !== write) {
            board[idx(write, c)] = t;
            board[idx(r, c)] = null;
            t.oy -= (write - r) * CELL;
          }
          write--;
        }
        var above = 0;
        for (var rr = write; rr >= 0; rr--) {
          var nt = newTile(randi(0, GEMS.length - 1), 0);
          nt.oy = -(CELL * (write - rr + 1) + above * 4);
          board[idx(rr, c)] = nt;
          above++;
        }
      }
    }

    function settleAll() {
      for (var i = 0; i < board.length; i++) {
        var t = board[i];
        if (t) { t.ox = 0; t.oy = 0; t.sc = 0; t.pop = 0; }
      }
    }

    /* --------------- 2-10. 상태 진행 --------------- */
    function afterSwapPhase() {
      var p = pendingSwap;
      pendingSwap = null;
      if (!p) { phase = 'idle'; return; }
      if (!p.valid) { swapBack(); return; }
      /* 유효 교환 — 이동 소모, 프리즘 단독 교환은 즉시 발동 */
      moves = Math.max(0, moves - 1);
      cascade = 0;
      if (p.a.sp === SP_PRISM || p.b.sp === SP_PRISM) {
        var prismTile = p.a.sp === SP_PRISM ? p.a : p.b;
        var other = p.a.sp === SP_PRISM ? p.b : p.a;
        var setColor = other ? other.color : randi(0, GEMS.length - 1);
        prismTile.color = setColor;
        var hits = {};
        var list = [];
        var prismIdx = board.indexOf(prismTile);
        for (var i = 0; i < board.length; i++) {
          var tk = board[i];
          if (tk && tk.color === setColor) {
            hits[i] = 1;
            list.push(i);
          }
        }
        if (prismIdx >= 0 && !hits[prismIdx]) { hits[prismIdx] = 1; list.push(prismIdx); }
        var res = { hits: hits, hitList: list, specials: {}, triggered: [], runs: [] };
        applyClear(res);
        phase = 'clear';
        phaseT = 0;
        return;
      }
      var found = collectMatches();
      if (!found) { phase = 'idle'; return; }
      pendingHits = found;
      applyClear(found);
      phase = 'clear';
      phaseT = 0;
    }

    function afterClearPhase() {
      applyGravity();
      phase = 'fall';
      phaseT = 0;
      if (Math.random() < 0.35) { SFX.drop(); }
    }

    function afterFallPhase() {
      /* 낙하 후 연쇄 확인 */
      var found = collectMatches();
      if (found) {
        cascade++;
        if (cascade > maxCascade) { maxCascade = cascade; }
        applyClear(found);
        phase = 'clear';
        phaseT = 0;
        comboShow = 1;
        if (cascade >= 2) {
          banner('CASCADE ×' + (cascade + 1) + '!', C.cyan, 0.7);
        }
        return;
      }
      cascade = 0;
      phase = 'idle';
      phaseT = 0;
      /* 목표 달성 */
      if (score - stageBase >= stageGoal) {
        var bonus = moves * 90;
        score += bonus;
        stageClearT = 1.5;
        phase = 'stageclear';
        SFX.clear();
        banner('STAGE CLEAR! +' + fmt(bonus), C.green, 1.5);
        flash(0.16, 0.3);
        shake(2.4, 0.3);
        return;
      }
      /* 이동 소진 */
      if (moves <= 0) { finishRun(false); return; }
      /* 유효 수 없음 → 자동 셔플 */
      if (validMovesList(1).length === 0) { doShuffle(); }
      idleHintT = 0;
    }

    function doShuffle() {
      SFX.shuffle();
      banner('NO MOVES · SHUFFLE!', C.gold, 1.0);
      shake(1.8, 0.24);
      var colors = [];
      for (var i = 0; i < board.length; i++) { if (board[i]) { colors.push(board[i].color); } }
      var guard = 0;
      do {
        /* 색만 무작위 재배치(특수 보석은 고정) */
        var pool = colors.slice();
        for (var p = pool.length - 1; p > 0; p--) {
          var q = Math.floor(Math.random() * (p + 1));
          var tmp = pool[p]; pool[p] = pool[q]; pool[q] = tmp;
        }
        var k = 0;
        for (var j = 0; j < board.length; j++) {
          if (board[j] && !board[j].sp) { board[j].color = pool[k++]; }
        }
        guard++;
      } while (guard < 60 && (findRuns().length > 0 || validMovesList(1).length === 0));
      if (findRuns().length > 0 || validMovesList(1).length === 0) {
        fillBoard();
      } else {
        for (var s = 0; s < board.length; s++) { if (board[s]) { board[s].sc = 0.6; } }
      }
      phase = 'fall';
      phaseT = 0;
    }

    /* 로컬 멀티(동시 대전/릴레이)에서 실시간 점수 보고 */
    function reportLive() {
      if (!(Number(A.multiPlayers) > 1)) { return; }
      if (tGlobal - lastReport < 0.25) { return; }
      lastReport = tGlobal;
      var v = Math.round(score);
      if (v > 0 && typeof A.setBest === 'function') { A.setBest(v); }
    }

    /* ---------------- 2-11. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      reportLive();

      /* 파티클 */
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.t += dt;
        if (p.t >= p.ttl) { parts.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.spin * dt;
      }
      for (var r = rings.length - 1; r >= 0; r--) {
        rings[r].t += dt;
        if (rings[r].t >= rings[r].ttl) { rings.splice(r, 1); }
      }
      for (var t = texts.length - 1; t >= 0; t--) {
        var tx = texts[t];
        tx.t += dt; tx.y += tx.vy * dt; tx.vy *= 0.92;
        if (tx.t >= tx.ttl) { texts.splice(t, 1); }
      }
      for (var b = beams.length - 1; b >= 0; b--) {
        beams[b].t += dt;
        if (beams[b].t >= beams[b].ttl) { beams.splice(b, 1); }
      }
      for (var bn = banners.length - 1; bn >= 0; bn--) {
        banners[bn].t += dt;
        if (banners[bn].t >= banners[bn].ttl) { banners.splice(bn, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); if (shakeT <= 0) { shakeMag = 0; } }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); if (flashT <= 0) { flashA = 0; } }
      if (comboShow > 0) { comboShow = Math.max(0, comboShow - dt * 2.2); }
      if (feverT > 0) { feverT = Math.max(0, feverT - dt); }

      /* 젬 트윈 */
      var moving = false;
      for (var g = 0; g < board.length; g++) {
        var gt = board[g];
        if (!gt) { continue; }
        if (gt.ox !== 0) {
          gt.ox += (0 - gt.ox) * (1 - Math.exp(-dt * 22));
          if (Math.abs(gt.ox) < 0.5) { gt.ox = 0; } else { moving = true; }
        }
        if (gt.oy !== 0) {
          gt.oy += (0 - gt.oy) * (1 - Math.exp(-dt * 20));
          if (Math.abs(gt.oy) < 0.5) { gt.oy = 0; } else { moving = true; }
        }
        if (gt.sc > 0) { gt.sc = Math.max(0, gt.sc - dt * 3.4); }
      }

      if (phase === 'intro') {
        introT -= dt;
        if (introT <= 0) { phase = 'idle'; phaseT = 0; }
        return;
      }
      if (phase === 'swap') {
        phaseT += dt;
        if (phaseT >= 0.155) { afterSwapPhase(); }
        return;
      }
      if (phase === 'clear') {
        phaseT += dt;
        if (phaseT >= 0.19) { afterClearPhase(); }
        return;
      }
      if (phase === 'fall') {
        phaseT += dt;
        if (phaseT > 0.06 && !moving) { phaseT = 0; afterFallPhase(); }
        return;
      }
      if (phase === 'stageclear') {
        stageClearT -= dt;
        if (stageClearT <= 0) { beginStage(stage + 1); }
        return;
      }
      if (phase === 'idle') {
        /* 방치 힌트 */
        idleHintT += dt;
        if (idleHintT > 5 && !hintPair) {
          var vm = validMovesList(1);
          if (vm.length) { hintPair = vm[0]; }
        }
      }
    }

    /* ---------------- 2-12. 배경 ---------------- */
    function buildBackdrop() {
      var cv = document.createElement('canvas');
      cv.width = VW; cv.height = VH;
      var g = cv.getContext('2d');
      var sky = g.createLinearGradient(0, 0, 0, VH);
      sky.addColorStop(0, '#070a18');
      sky.addColorStop(0.45, '#0a0f26');
      sky.addColorStop(0.8, '#120a24');
      sky.addColorStop(1, '#05060f');
      g.fillStyle = sky;
      g.fillRect(0, 0, VW, VH);

      /* 별 */
      var rnd = Math.random;
      for (var i = 0; i < 70; i++) {
        g.fillStyle = 'rgba(200,230,255,' + (0.06 + rnd() * 0.28).toFixed(2) + ')';
        g.fillRect(rnd() * VW, rnd() * 520, rnd() < 0.8 ? 1 : 2, rnd() < 0.8 ? 1 : 2);
      }
      /* 보드 뒤 후광 */
      var hg = g.createRadialGradient(240, BY + BOARD_H / 2, 40, 240, BY + BOARD_H / 2, 330);
      hg.addColorStop(0, 'rgba(90,60,160,0.3)');
      hg.addColorStop(0.6, 'rgba(40,30,100,0.12)');
      hg.addColorStop(1, 'rgba(10,10,30,0)');
      g.fillStyle = hg;
      g.fillRect(0, 0, VW, VH);
      /* 바닥 그리드 */
      g.strokeStyle = 'rgba(120,160,255,0.06)';
      g.lineWidth = 1;
      for (var gy = 620; gy < VH; gy += 26) {
        g.beginPath(); g.moveTo(0, gy + 0.5); g.lineTo(VW, gy + 0.5); g.stroke();
      }
      for (var gx = 0; gx < VW; gx += 26) {
        g.beginPath(); g.moveTo(gx + 0.5, 620); g.lineTo(gx + 0.5, VH); g.stroke();
      }
      return cv;
    }

    /* ---------------- 2-13. 젬 그리기 ---------------- */
    function gemPathOn(g, shape, x, y, r) {
      g.beginPath();
      if (shape === 'circle') {
        g.arc(x, y, r, 0, TAU);
      } else if (shape === 'diamond') {
        g.moveTo(x, y - r);
        g.lineTo(x + r * 0.82, y);
        g.lineTo(x, y + r);
        g.lineTo(x - r * 0.82, y);
        g.closePath();
      } else if (shape === 'square') {
        var s2 = r * 0.8;
        rr(g, x - s2, y - s2, s2 * 2, s2 * 2, r * 0.24);
      } else if (shape === 'triangle') {
        g.moveTo(x, y - r);
        g.lineTo(x + r * 0.92, y + r * 0.72);
        g.lineTo(x - r * 0.92, y + r * 0.72);
        g.closePath();
      } else if (shape === 'star') {
        for (var i = 0; i < 10; i++) {
          var ang = -Math.PI / 2 + (i * Math.PI) / 5;
          var rad = i % 2 ? r * 0.46 : r;
          var px = x + Math.cos(ang) * rad;
          var py = y + Math.sin(ang) * rad;
          if (i === 0) { g.moveTo(px, py); } else { g.lineTo(px, py); }
        }
        g.closePath();
      } else {
        for (var k = 0; k < 6; k++) {
          var a2 = -Math.PI / 2 + (k * Math.PI) / 3;
          var hx = x + Math.cos(a2) * r;
          var hy = y + Math.sin(a2) * r;
          if (k === 0) { g.moveTo(hx, hy); } else { g.lineTo(hx, hy); }
        }
        g.closePath();
      }
    }

    function gemPath(shape, x, y, r) {
      ctx.beginPath();
      if (shape === 'circle') {
        ctx.arc(x, y, r, 0, TAU);
      } else if (shape === 'diamond') {
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r * 0.82, y);
        ctx.lineTo(x, y + r);
        ctx.lineTo(x - r * 0.82, y);
        ctx.closePath();
      } else if (shape === 'square') {
        var s2 = r * 0.8;
        rr(ctx, x - s2, y - s2, s2 * 2, s2 * 2, r * 0.24);
      } else if (shape === 'triangle') {
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r * 0.92, y + r * 0.72);
        ctx.lineTo(x - r * 0.92, y + r * 0.72);
        ctx.closePath();
      } else if (shape === 'star') {
        for (var i = 0; i < 10; i++) {
          var ang = -Math.PI / 2 + (i * Math.PI) / 5;
          var rad = i % 2 ? r * 0.46 : r;
          var px = x + Math.cos(ang) * rad;
          var py = y + Math.sin(ang) * rad;
          if (i === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
        }
        ctx.closePath();
      } else {
        for (var k = 0; k < 6; k++) {
          var a2 = -Math.PI / 2 + (k * Math.PI) / 3;
          var hx = x + Math.cos(a2) * r;
          var hy = y + Math.sin(a2) * r;
          if (k === 0) { ctx.moveTo(hx, hy); } else { ctx.lineTo(hx, hy); }
        }
        ctx.closePath();
      }
    }

    /* 젬 본체 스프라이트 캐시 — 매 프레임 그라디언트 생성 비용 제거 */
    var GEM_SPR = {};
    var SPR_S = 160, SPR_C = 80, SPR_R = 42;
    function gemSprite(colorIdx) {
      if (GEM_SPR[colorIdx]) { return GEM_SPR[colorIdx]; }
      var gem = GEMS[colorIdx] || GEMS[0];
      var cv = document.createElement('canvas');
      cv.width = SPR_S; cv.height = SPR_S;
      var g = cv.getContext('2d');
      var gl = g.createRadialGradient(SPR_C, SPR_C, SPR_R * 0.3, SPR_C, SPR_C, SPR_R * 1.8);
      gl.addColorStop(0, hexA(gem.color, 0.42));
      gl.addColorStop(0.6, hexA(gem.color, 0.16));
      gl.addColorStop(1, hexA(gem.color, 0));
      g.fillStyle = gl;
      g.beginPath(); g.arc(SPR_C, SPR_C, SPR_R * 1.8, 0, TAU); g.fill();

      g.save();
      g.translate(SPR_C, SPR_C);
      var grd = g.createLinearGradient(-SPR_R, -SPR_R, SPR_R, SPR_R);
      grd.addColorStop(0, '#ffffff');
      grd.addColorStop(0.32, gem.color);
      grd.addColorStop(1, gem.dark);
      gemPathOn(g, gem.shape, 0, 0, SPR_R);
      g.fillStyle = grd;
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.6)';
      g.lineWidth = 2;
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.42)';
      g.beginPath();
      g.ellipse(-SPR_R * 0.28, -SPR_R * 0.34, SPR_R * 0.24, SPR_R * 0.15, -0.6, 0, TAU);
      g.fill();
      g.restore();
      GEM_SPR[colorIdx] = cv;
      return cv;
    }

    function drawGem(t, x, y, size, alpha, selected) {
      var gem = GEMS[t.color] || GEMS[0];
      var r = size * 0.4;
      var wob = 1 + Math.sin(tGlobal * 3 + (t.wob || 0)) * 0.02;
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.translate(x, y);

      ctx.scale(wob, wob);

      /* 몸통 (캐시된 스프라이트) */
      var spr = gemSprite(t.color);
      var sw = SPR_S * (r / SPR_R);
      ctx.drawImage(spr, -sw / 2, -sw / 2, sw, sw);

      /* 특수 표식 */
      if (t.sp) {
        ctx.save();
        if (t.sp === SP_PRISM) {
          var pg = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
          pg.addColorStop(0, 'rgba(255,255,255,0.95)');
          pg.addColorStop(0.5, 'rgba(255,86,209,0.7)');
          pg.addColorStop(1, 'rgba(62,231,255,0.5)');
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.9)';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, TAU); ctx.stroke();
        } else if (t.sp === SP_BOMB) {
          ctx.fillStyle = 'rgba(20,6,20,0.78)';
          ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ffd166';
          ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#ff9a3c';
          ctx.lineWidth = 2;
          for (var s = 0; s < 8; s++) {
            var aa = (s / 8) * TAU;
            ctx.beginPath();
            ctx.moveTo(Math.cos(aa) * r * 0.5, Math.sin(aa) * r * 0.5);
            ctx.lineTo(Math.cos(aa) * r * 0.72, Math.sin(aa) * r * 0.72);
            ctx.stroke();
          }
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.95)';
          ctx.lineWidth = 3.4;
          ctx.beginPath(); ctx.arc(0, 0, r * 0.86, 0, TAU); ctx.stroke();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          if (t.sp === SP_ROW) {
            ctx.fillRect(-r * 0.62, -1.6, r * 1.24, 3.2);
          } else {
            ctx.fillRect(-1.6, -r * 0.62, 3.2, r * 1.24);
          }
        }
        ctx.restore();
      }

      if (selected) {
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.6 + Math.sin(tGlobal * 8) * 0.28) + ')';
        ctx.lineWidth = 2.4;
        gemPath(gem.shape, 0, 0, r * 1.18);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ---------------- 2-14. 그리기 ---------------- */
    function drawBoard(dt) {
      /* 보드 배경 */
      ctx.save();
      var bg = ctx.createLinearGradient(BX - 10, BY - 10, BX + BOARD_W + 10, BY + BOARD_H + 10);
      bg.addColorStop(0, 'rgba(14,18,40,0.94)');
      bg.addColorStop(0.5, 'rgba(10,12,30,0.94)');
      bg.addColorStop(1, 'rgba(20,12,38,0.94)');
      ctx.fillStyle = bg;
      rr(ctx, BX - 10, BY - 10, BOARD_W + 20, BOARD_H + 20, 18);
      ctx.fill();
      ctx.strokeStyle = feverT > 0 ? 'rgba(255,209,102,0.8)' : 'rgba(201,167,255,0.4)';
      ctx.lineWidth = feverT > 0 ? 2.6 : 1.6;
      ctx.stroke();

      /* 셀 격자 */
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var x = BX + c * CELL, y = BY + r * CELL;
          ctx.fillStyle = ((r + c) % 2 === 0) ? 'rgba(255,255,255,0.028)' : 'rgba(255,255,255,0.012)';
          rr(ctx, x + GAP, y + GAP, CELL - GAP * 2, CELL - GAP * 2, 9);
          ctx.fill();
        }
      }
      ctx.restore();

      /* 선택 칸 */
      if (sel >= 0) {
        var sr = Math.floor(sel / COLS), sc = sel % COLS;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        rr(ctx, BX + sc * CELL + 3, BY + sr * CELL + 3, CELL - 6, CELL - 6, 10);
        ctx.stroke();
        ctx.restore();
      }

      /* 힌트 */
      if (hintPair && phase === 'idle') {
        var hr = Math.floor(tGlobal * 3) % 2;
        var cells = [[hintPair[0], hintPair[1]], [hintPair[2], hintPair[3]]];
        ctx.save();
        for (var hh = 0; hh < 2; hh++) {
          var cc2 = cells[hh];
          ctx.strokeStyle = 'rgba(255,209,102,' + (0.3 + 0.4 * ((hh === hr) ? 1 : 0.4)) + ')';
          ctx.lineWidth = 2.2;
          rr(ctx, BX + cc2[1] * CELL + 4, BY + cc2[0] * CELL + 4, CELL - 8, CELL - 8, 10);
          ctx.stroke();
        }
        ctx.restore();
      }

      /* 젬 */
      for (var i = 0; i < board.length; i++) {
        var t = board[i];
        if (!t) { continue; }
        var r2 = Math.floor(i / COLS), c2 = i % COLS;
        var x2 = cxOf(c2) + t.ox;
        var y2 = cyOf(r2) + t.oy;
        if (y2 < BY - CELL * 2.2 || y2 > BY + BOARD_H + CELL) { continue; }
        var sc = 1 - (t.sc || 0) * 0.4;
        drawGem(t, x2, y2, CELL * sc, 1, sel === i);
      }
    }

    function drawBeams() {
      for (var i = 0; i < beams.length; i++) {
        var b = beams[i];
        var k = 1 - b.t / b.ttl;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.max(0, k) * 0.85;
        var g = ctx.createLinearGradient(b.x0, b.y0, b.x1, b.y1);
        g.addColorStop(0, hexA(b.color, 0.1));
        g.addColorStop(0.5, hexA(b.color, 0.95));
        g.addColorStop(1, hexA(b.color, 0.1));
        ctx.strokeStyle = g;
        ctx.lineWidth = Math.max(1, b.w * k);
        ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke();
        ctx.restore();
      }
    }

    function drawHud() {
      var hg = ctx.createLinearGradient(0, 0, 0, HUD_H + 20);
      hg.addColorStop(0, 'rgba(6,8,20,0.96)');
      hg.addColorStop(1, 'rgba(6,8,20,0.4)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, VW, HUD_H + 20);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(201,167,255,0.75)';
      ctx.font = '800 10px ' + FONT;
      ctx.fillText('SCORE', 16, 24);
      ctx.fillStyle = '#f2f8ff';
      ctx.font = '900 27px ' + FONT;
      ctx.fillText(fmt(score), 16, 52);

      /* 스테이지 */
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.font = '800 10px ' + FONT;
      ctx.fillText('STAGE', 240, 20);
      ctx.fillStyle = C.cyan;
      ctx.font = '900 22px ' + FONT;
      ctx.fillText(String(stage), 240, 42);

      /* 이동 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,209,102,0.75)';
      ctx.font = '800 10px ' + FONT;
      ctx.fillText('MOVES', VW - 16, 20);
      ctx.fillStyle = moves <= 3 ? C.red : '#ffe9b8';
      ctx.font = '900 25px ' + FONT;
      ctx.fillText(String(moves), VW - 16, 46);

      /* 목표 진행 바 */
      var prog = clamp((score - stageBase) / Math.max(1, stageGoal), 0, 1);
      var bx = 16, by = 62, bw = VW - 32, bh = 12;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      rr(ctx, bx, by, bw, bh, 6);
      ctx.fill();
      var pg2 = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      pg2.addColorStop(0, C.cyan);
      pg2.addColorStop(0.6, C.violet);
      pg2.addColorStop(1, C.pink);
      ctx.fillStyle = pg2;
      if (prog > 0) { rr(ctx, bx, by, Math.max(6, bw * prog), bh, 6); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      rr(ctx, bx + 0.5, by + 0.5, bw - 1, bh - 1, 6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = '800 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(fmt(Math.max(0, score - stageBase)) + ' / ' + fmt(stageGoal), 240, by + 9.4);

      /* 피버 바 */
      if (feverT > 0) {
        ctx.fillStyle = 'rgba(255,209,102,0.9)';
        ctx.fillRect(bx, by + bh + 3, bw * (feverT / (FEVER_TIME + 2)), 4);
      } else {
        ctx.fillStyle = 'rgba(201,167,255,0.22)';
        ctx.fillRect(bx, by + bh + 3, bw * clamp(cascade / FEVER_CASCADE, 0, 1), 4);
      }

      /* 콤보 */
      if (cascade >= 2) {
        ctx.save();
        ctx.textAlign = 'center';
        var cg = ctx.createLinearGradient(200, 0, 280, 0);
        cg.addColorStop(0, C.cyan);
        cg.addColorStop(1, C.pink);
        ctx.fillStyle = cg;
        ctx.font = '900 ' + (18 + cascade * 2) + 'px ' + FONT;
        ctx.fillText('CASCADE ×' + (cascade + 1), 240, 112);
        ctx.restore();
      }
    }

    function drawPanel() {
      var y = PANEL_Y;
      ctx.save();
      /* 특수 보석 범례 */
      var items = [
        ['⚡', '4개 → 한 줄', C.gold],
        ['💥', 'L/T → 3×3', C.ember],
        ['🌈', '5개 → 같은 색', C.violet]
      ];
      for (var i = 0; i < items.length; i++) {
        var x = 24 + i * 152;
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        rr(ctx, x - 6, y, 142, 46, 10);
        ctx.fill();
        ctx.strokeStyle = hexA(items[i][2], 0.3);
        ctx.lineWidth = 1;
        rr(ctx, x - 6, y, 142, 46, 10);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.font = '700 14px ' + FONT;
        ctx.fillStyle = items[i][2];
        ctx.fillText(items[i][0], x + 4, y + 20);
        ctx.font = '700 10.5px ' + FONT;
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillText(items[i][1], x + 4, y + 36);
      }

      /* 상태 문구 */
      ctx.textAlign = 'center';
      var msg = '';
      if (phase === 'idle') { msg = '보석을 스와이프해 3개 이상 맞추세요'; }
      else if (phase === 'swap') { msg = '……'; }
      else if (phase === 'clear' || phase === 'fall') { msg = 'CASCADE!'; }
      else if (phase === 'intro') { msg = 'STAGE ' + stage + ' 시작!'; }
      else if (phase === 'stageclear') { msg = 'STAGE CLEAR!'; }
      ctx.font = '800 12px ' + FONT;
      ctx.fillStyle = feverT > 0 ? C.gold : 'rgba(255,255,255,0.5)';
      ctx.fillText(feverT > 0 ? '💎 HYPER CASCADE FEVER ×2' : msg, 240, y + 78);

      /* 피버 남은 시간 */
      if (feverT > 0) {
        ctx.fillStyle = 'rgba(255,209,102,0.14)';
        rr(ctx, 90, y + 92, 300, 8, 4);
        ctx.fill();
        ctx.fillStyle = C.gold;
        rr(ctx, 90, y + 92, 300 * (feverT / (FEVER_TIME + 2)), 8, 4);
        ctx.fill();
      }

      /* 하단 푸터 — BEST · 스테이지 목표 */
      var fy = 722;
      ctx.strokeStyle = 'rgba(201,167,255,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(32, fy); ctx.lineTo(VW - 32, fy);
      ctx.stroke();
      for (var d = 0; d < 9; d++) {
        ctx.fillStyle = 'rgba(201,167,255,0.2)';
        ctx.beginPath();
        ctx.arc(52 + d * 47, fy + 16, 2, 0, TAU);
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,209,102,0.65)';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillText('BEST', 32, fy + 52);
      ctx.fillStyle = 'rgba(255,245,220,0.9)';
      ctx.font = '900 17px ' + FONT;
      ctx.fillText(fmt(Math.max(bestScore, score)), 32, fy + 74);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(62,231,255,0.65)';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillText('STAGE GOAL', VW - 32, fy + 52);
      ctx.fillStyle = 'rgba(220,250,255,0.9)';
      ctx.font = '900 17px ' + FONT;
      ctx.fillText(fmt(stageGoal), VW - 32, fy + 74);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.26)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('👆 스와이프 · 탭-탭 교환', 240, fy + 54);
      ctx.fillText('막히면 자동 셔플', 240, fy + 72);
      ctx.restore();
    }

    function draw() {
      var off = { x: 0, y: 0 };
      if (shakeT > 0 && shakeMag > 0) {
        var k = shakeT / 0.3;
        off.x = (Math.random() * 2 - 1) * shakeMag * k;
        off.y = (Math.random() * 2 - 1) * shakeMag * k;
      }
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.save();
      ctx.translate(off.x, off.y);

      if (backdrop) { ctx.drawImage(backdrop, 0, 0, VW, VH); }
      else { ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, VW, VH); }

      /* 피버 오라 */
      if (feverT > 0) {
        var fa = 0.06 + Math.sin(tGlobal * 6) * 0.03;
        var fg = ctx.createRadialGradient(240, BY + BOARD_H / 2, 60, 240, BY + BOARD_H / 2, 360);
        fg.addColorStop(0, 'rgba(255,209,102,' + fa + ')');
        fg.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, VW, VH);
      }

      drawHud();
      drawBoard();
      drawBeams();

      /* 파티클 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var p = 0; p < parts.length; p++) {
        var pp = parts[p];
        var kk = 1 - pp.t / pp.ttl;
        ctx.globalAlpha = Math.max(0, kk);
        if (pp.shape === 'square') {
          ctx.save();
          ctx.translate(pp.x, pp.y); ctx.rotate(pp.rot);
          ctx.fillStyle = pp.color;
          ctx.fillRect(-pp.size / 2, -pp.size / 2, pp.size, pp.size);
          ctx.restore();
        } else if (pp.shape === 'spark') {
          ctx.strokeStyle = pp.color;
          ctx.lineWidth = Math.max(1, pp.size * 0.9);
          ctx.beginPath();
          ctx.moveTo(pp.x, pp.y);
          ctx.lineTo(pp.x - pp.vx * 0.03, pp.y - pp.vy * 0.03);
          ctx.stroke();
        } else {
          ctx.fillStyle = pp.color;
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, Math.max(0.5, pp.size * (0.3 + kk * 0.8)), 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      for (var r = 0; r < rings.length; r++) {
        var rg = rings[r];
        var rk = 1 - rg.t / rg.ttl;
        ctx.globalAlpha = Math.max(0, rk) * 0.9;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(0.8, rg.w * rk);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, lerp(rg.r0, rg.r1, 1 - rk), 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 텍스트 */
      for (var t = 0; t < texts.length; t++) {
        var tx = texts[t];
        var tk = 1 - tx.t / tx.ttl;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, tk * 1.5));
        ctx.fillStyle = tx.color;
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText(tx.str, tx.x, tx.y);
        ctx.restore();
      }

      drawPanel();

      /* 배너 */
      for (var b = 0; b < banners.length; b++) {
        var bn = banners[b];
        var bk = bn.t / bn.ttl;
        var a2 = bk < 0.15 ? bk / 0.15 : (bk > 0.72 ? (1 - bk) / 0.28 : 1);
        ctx.save();
        ctx.globalAlpha = clamp(a2, 0, 1);
        ctx.textAlign = 'center';
        ctx.font = '900 22px ' + FONT;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillText(bn.str, 242, BY - 46);
        ctx.fillStyle = bn.color;
        ctx.fillText(bn.str, 240, BY - 48);
        ctx.restore();
      }

      /* 인트로 */
      if (phase === 'intro') {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.globalAlpha = clamp(introT, 0, 1) * 0.95;
        ctx.font = '900 30px ' + FONT;
        ctx.fillStyle = C.cyan;
        ctx.fillText('STAGE ' + stage, 240, BY + BOARD_H / 2 - 6);
        ctx.font = '800 13px ' + FONT;
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillText('목표 ' + fmt(stageGoal) + '점 · 이동 ' + STAGE_MOVES + '회', 240, BY + BOARD_H / 2 + 20);
        ctx.restore();
      }

      ctx.restore();

      if (flashT > 0 && flashA > 0) {
        ctx.save();
        ctx.globalAlpha = flashA * (flashT / 0.35);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
    }

    /* ---------------- 2-15. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / Math.max(1, r.width)) * VW,
        y: ((clientY - r.top) / Math.max(1, r.height)) * VH
      };
    }
    function cellAt(vx, vy) {
      var c = Math.floor((vx - BX) / CELL);
      var r = Math.floor((vy - BY) / CELL);
      if (!inB(r, c)) { return -1; }
      return idx(r, c);
    }

    function onPointerDown(e) {
      if (destroyed || !started || paused || over) { return; }
      SFX.unlock();
      var v = toVirtual(e.clientX, e.clientY);
      var id = cellAt(v.x, v.y);
      if (id < 0) { return; }
      if (phase !== 'idle') { return; }
      try { e.preventDefault(); } catch (err) { }
      var r = Math.floor(id / COLS), c = id % COLS;
      drag = { r: r, c: c, x: v.x, y: v.y, moved: false };
      hintPair = null;
      idleHintT = 0;
      /* 탭-탭 */
      if (sel >= 0 && sel !== id) {
        var sr = Math.floor(sel / COLS), sc = sel % COLS;
        if (Math.abs(sr - r) + Math.abs(sc - c) === 1) {
          attemptSwap(sr, sc, r, c);
          drag = null;
          return;
        }
      }
      sel = id;
      SFX.pick();
    }

    function onPointerMoveReal(e) {
      if (destroyed || !drag || paused || over) { return; }
      var v = toVirtual(e.clientX, e.clientY);
      var dx = v.x - drag.x, dy = v.y - drag.y;
      if (Math.abs(dx) < CELL * 0.32 && Math.abs(dy) < CELL * 0.32) { return; }
      var r0 = drag.r, c0 = drag.c;
      var r2 = r0, c2 = c0;
      if (Math.abs(dx) > Math.abs(dy)) { c2 += dx > 0 ? 1 : -1; }
      else { r2 += dy > 0 ? 1 : -1; }
      drag = null;
      if (!inB(r2, c2)) { return; }
      attemptSwap(r0, c0, r2, c2);
    }

    function onPointerUp(e) {
      if (destroyed) { return; }
      drag = null;
    }

    function onKeyDown(e) {
      if (destroyed || paused) { return; }
      if (e.key === 'Escape') { setPaused(true); }
    }

    function onVisibility() {
      if (document.hidden && started && !over && (phase === 'idle' || phase === 'swap' || phase === 'fall' || phase === 'clear')) {
        setPaused(true);
      }
    }

    /* ---------------- 2-16. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) { lastTs = 0; drag = null; }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMoveReal);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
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
      board = new Array(ROWS * COLS).fill(null);
      parts = []; rings = []; texts = []; beams = []; banners = [];
    }

    /* ---------------- 2-17. 레이아웃 · 루프 ---------------- */
    var lastTs = 0;

    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dprCap = (Number(A.multiPlayers) || 1) >= 3 ? 1.15 : 1.5;
      var dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      if (cssW < 300) { dpr = Math.min(dpr, 1.3); }
      if (cssW > 640) { dpr = Math.min(dpr, 1.25); }
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }

    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;

      fpsFrames++;
      fpsAcc += rdt;
      if (fpsAcc >= 0.5) { fpsAvg = fpsFrames / fpsAcc; fpsFrames = 0; fpsAcc = 0; }

      if (paused) { draw(); return; }
      update(rdt);
      draw();
    }

    /* ---------------- 2-18. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui();
      started = true;
      startRun();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () {
      SFX.ui(); setPaused(false); started = true; startRun();
    });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMoveReal);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildBackdrop();
    if (typeof A.best === 'number') { bestScore = A.best; }

    fillBoard();
    settleAll();
    phase = 'ready';

    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 2-19. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        var filled = 0;
        for (var i = 0; i < board.length; i++) { if (board[i]) { filled++; } }
        return {
          phase: phase, stage: stage, score: Math.round(score), moves: moves,
          cascade: cascade, maxCascade: maxCascade, fever: Math.round(feverT * 100) / 100,
          filled: filled, over: over, fps: Math.round(fpsAvg * 10) / 10,
          goal: stageGoal, stageScore: Math.round(score - stageBase),
          valid: (phase === 'idle' ? validMovesList(1).length : -1),
          sel: sel, started: started, paused: paused
        };
      },
      __qaStart: function () { started = true; startRun(); settleAll(); phase = 'idle'; return this.__qa(); },
      __qaBoard: function () {
        var out = [];
        for (var r = 0; r < ROWS; r++) {
          var row = [];
          for (var c = 0; c < COLS; c++) {
            var t = getT(r, c);
            row.push(t ? (t.color + (t.sp ? ':' + t.sp : '')) : '-');
          }
          out.push(row.join(' '));
        }
        return out;
      },
      __qaValidMoves: function () { return validMovesList(0); },
      __qaSwap: function (r1, c1, r2, c2) {
        phase = 'idle';
        attemptSwap(r1, c1, r2, c2);
        return { phase: phase, valid: pendingSwap ? pendingSwap.valid : null };
      },
      __qaResolve: function (maxSteps) {
        var steps = 0;
        var guard = 0;
        while (guard++ < (maxSteps || 40)) {
          var res = collectMatches();
          if (!res) { break; }
          if (steps > 0) {
            cascade += 1;
            if (cascade > maxCascade) { maxCascade = cascade; }
          }
          applyClear(res);
          applyGravity();
          settleAll();
          steps++;
        }
        cascade = 0;
        phase = 'idle';
        return { steps: steps, qa: this.__qa() };
      },
      __qaSet: function (r, c, color, sp) {
        if (!inB(r, c)) { return false; }
        board[idx(r, c)] = newTile(color == null ? 0 : color, sp || 0);
        return true;
      },
      __qaColor: function (r, c) { var t = getT(r, c); return t ? t.color : -1; },
      __qaFillRow: function (r, color) {
        for (var c = 0; c < COLS; c++) { board[idx(r, c)] = newTile(color == null ? 0 : color, 0); }
        return this.__qa();
      },
      __qaFever: function (s) { feverT = s || FEVER_TIME; return this.__qa(); },
      __qaMoves: function (n) { moves = n == null ? 0 : n; return this.__qa(); },
      __qaGoal: function (n) { stageGoal = n == null ? 1 : n; return this.__qa(); },
      __qaStage: function (s) { beginStage(s || 2); settleAll(); phase = 'idle'; return this.__qa(); },
      __qaShuffle: function () { doShuffle(); settleAll(); phase = 'idle'; return this.__qa(); },
      __qaCascade: function (n) { cascade = n || 0; return this.__qa(); },
      __qaOver: function () { finishRun(false); return this.__qa(); },
      __qaClearAll: function () { finishRun(true); return this.__qa(); },
      __qaFindRuns: function () { return findRuns(); }
    };
    return inst;
  }

  /* ==========================================================================
   * 3. 포털 등록 · 카드 프리뷰
   * ========================================================================== */
  GL.register({
    id: 'neon-match3',
    title: '네온 주얼 크러시: 하이퍼 매치3',
    name: '네온 주얼 크러시: 하이퍼 매치3',
    icon: '\uD83D\uDC8E',
    genre: 'puzzle',
    isNew: false,
    create: create,
    desc: '8×8 네온 보드에서 스와이프(또는 탭-탭)로 인접 보석을 교환해 3개 이상 맞추면 터지는 정통 매치3 퍼즐! 4개 일자 → ⚡ 라인 블래스트(한 줄 전체), L/T자 5개 → 💥 네온 밤(3×3 폭발), 5개 일자 → 🌈 프리즘 코어(같은 색 전체 소거). 연쇄(Cascade) 배수 · 유효 수 자동 감지(막히면 자동 셔플) · 스테이지 목표 점수와 남은 이동 횟수 시스템, 그리고 5연쇄 이상에서 8초간 점수 ×2 + 네온 충격파가 터지는 HYPER CASCADE FEVER까지.',
    accents: ['#c9a7ff', '#3ee7ff'],
    keywords: '매치3 매치쓰리 퍼즐 보석 젬 크러시 캔디 연쇄 콤보 특수보석 프리즘 피버 4인 동시대전 릴레이 match3 match-3 jewel crush puzzle cascade prism fever',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#080b1c');
      bg.addColorStop(1, '#120a24');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      var n = 5;
      var cs = Math.min(w, h) / (n + 1.4);
      var ox = (w - cs * n) / 2;
      var oy = (h - cs * n) / 2;

      var shapes = ['diamond', 'circle', 'triangle', 'square', 'star', 'hex'];
      var cols = ['#ff56d1', '#3ee7ff', '#ffd166', '#5affc8', '#c9a7ff', '#ff9a3c'];

      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          var k = (r * 7 + c * 3) % 6;
          var x = ox + c * cs + cs / 2;
          var y = oy + r * cs + cs / 2;
          var bob = Math.sin(t * 2.2 + r * 0.7 + c * 0.4) * cs * 0.05;
          var rad = cs * 0.32;

          c2.save();
          c2.translate(x, y + bob);
          var grd = c2.createLinearGradient(-rad, -rad, rad, rad);
          grd.addColorStop(0, 'rgba(255,255,255,0.95)');
          grd.addColorStop(0.35, cols[k]);
          grd.addColorStop(1, 'rgba(10,10,30,0.9)');
          c2.fillStyle = grd;

          var sh = shapes[k];
          c2.beginPath();
          if (sh === 'circle') { c2.arc(0, 0, rad, 0, Math.PI * 2); }
          else if (sh === 'square') { c2.rect(-rad * 0.8, -rad * 0.8, rad * 1.6, rad * 1.6); }
          else if (sh === 'triangle') { c2.moveTo(0, -rad); c2.lineTo(rad * 0.9, rad * 0.7); c2.lineTo(-rad * 0.9, rad * 0.7); c2.closePath(); }
          else if (sh === 'diamond') { c2.moveTo(0, -rad); c2.lineTo(rad * 0.82, 0); c2.lineTo(0, rad); c2.lineTo(-rad * 0.82, 0); c2.closePath(); }
          else if (sh === 'star') {
            for (var i = 0; i < 10; i++) {
              var a = -Math.PI / 2 + (i * Math.PI) / 5;
              var rr2 = i % 2 ? rad * 0.46 : rad;
              if (i === 0) { c2.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
              else { c2.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
            }
            c2.closePath();
          } else {
            for (var j = 0; j < 6; j++) {
              var a2 = -Math.PI / 2 + (j * Math.PI) / 3;
              if (j === 0) { c2.moveTo(Math.cos(a2) * rad, Math.sin(a2) * rad); }
              else { c2.lineTo(Math.cos(a2) * rad, Math.sin(a2) * rad); }
            }
            c2.closePath();
          }
          c2.fill();
          c2.strokeStyle = 'rgba(255,255,255,0.45)';
          c2.lineWidth = 1;
          c2.stroke();
          c2.restore();
        }
      }

      /* 스캔 라인 */
      var scanY = (t * 90) % (h + 40) - 20;
      var sg = c2.createLinearGradient(0, scanY - 14, 0, scanY + 14);
      sg.addColorStop(0, 'rgba(201,167,255,0)');
      sg.addColorStop(0.5, 'rgba(201,167,255,0.22)');
      sg.addColorStop(1, 'rgba(201,167,255,0)');
      c2.fillStyle = sg;
      c2.fillRect(0, scanY - 14, w, 28);
    }
  });
})();
