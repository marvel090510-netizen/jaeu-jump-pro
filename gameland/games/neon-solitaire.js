/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON SOLITAIRE — CYBER KLONDIKE  (id: neon-solitaire)
 * ----------------------------------------------------------------------------
 *  v6.1 신작 2호 (102번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 정통 클론다이크 — 7열 태블로 + 4 파운데이션 + 스톡/웨이스트.
 *    · 원탭 자동 이동(파운데이션 우선 → 태블로) 과 카드/스택 드래그 이동 둘 다.
 *    · UNDO · HINT · AUTO FINISH · 포기 버튼.
 *    · 파운데이션에 연속 4장 올리면 👑 ROYAL CASCADE FEVER 8초
 *        = 점수 ×2 + 네온 카드 트레일.
 *    · 클리어 시 시간/이동 효율 보너스 + 결과 카드, 막히면 게임오버 카드.
 *
 *  조작
 *    · 모바일 : 카드 탭(자동 이동) · 카드/스택 드래그 · 상단 스톡 탭(뒤집기)
 *    · 키보드 : U 실행취소 · H 힌트 · A 자동 완성 · Esc 일시정지
 *
 *  연출
 *    · 네온 벡터 카드(수트 글리프) · 이동 트레일 · 파운데이션 프리즘 링 ·
 *      피버 카드 트레일 · 화면 흔들림 없이 차분한 60fps
 *    · WebAudio — 카드 플릭 · 스냅 · 파운데이션 차임 · 피버 팡파르 · 클리어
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
  var TAU = Math.PI * 2;

  var HUD_H = 96;

  var CW = 58;
  var CH = 80;
  var GAP = 5;
  var X0 = 22;
  var COLW = CW + GAP;
  var TOP_Y = 112;
  var TAB_Y = 218;
  var FAN_DOWN = 11;
  var FAN_UP = 26;

  var BAR_Y = 790;
  var BAR_H = 44;

  var FEVER_TIME = 8;
  var FEVER_NEED = 4;
  var FEVER_WINDOW = 5;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#05060f', bg1: '#080d20', bg2: '#0d0820',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff5468', ink: '#eef7ff', dim: '#5d6d92', white: '#ffffff'
  };

  var SUIT_GLYPH = ['\u2660', '\u2665', '\u2666', '\u2663'];
  var SUIT_NAME = ['SPADE', 'HEART', 'DIAMOND', 'CLUB'];
  var SUIT_RED = [false, true, true, false];

  var RANK_TXT = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function isRed(s) { return SUIT_RED[s] === true; }
  function mmss(sec) {
    var s = Math.max(0, Math.floor(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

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
          master.gain.value = 0.28;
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
      var peak = o.gain == null ? 0.08 : o.gain;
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
        var len = Math.floor(c.sampleRate * 0.5);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'highpass';
      f.frequency.setValueAtTime(freq || 2200, t0);
      f.Q.value = q == null ? 0.9 : q;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.06), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51];

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      pick: function () { tone({ freq: 760, dur: 0.04, type: 'triangle', gain: 0.05 }); },
      flick: function () { noise(0.09, 0.035, 3400, 0, 'highpass', 1.2); },
      snap: function () {
        tone({ freq: 480, dur: 0.05, type: 'triangle', gain: 0.06 });
        noise(0.06, 0.03, 2600, 0.01, 'highpass', 1);
      },
      bad: function () { tone({ freq: 200, to: 140, dur: 0.11, type: 'sawtooth', gain: 0.06 }); },
      fond: function (n) {
        var base = clamp(n, 0, 9);
        tone({ freq: SCALE[base], dur: 0.14, type: 'triangle', gain: 0.08 });
        tone({ freq: SCALE[base] * 1.5, dur: 0.12, type: 'sine', gain: 0.04, delay: 0.02 });
      },
      flip: function () { tone({ freq: 620, to: 880, dur: 0.07, type: 'triangle', gain: 0.045 }); },
      fever: function () {
        [523, 659, 784, 1046, 1319, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'sawtooth', gain: 0.055, delay: i * 0.055 });
        });
      },
      hint: function () {
        tone({ freq: 880, dur: 0.08, type: 'sine', gain: 0.05 });
        tone({ freq: 1175, dur: 0.1, type: 'sine', gain: 0.045, delay: 0.08 });
      },
      win: function () {
        [523, 659, 784, 1046, 1319, 1568, 2093].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'triangle', gain: 0.07, delay: i * 0.1 });
        });
      },
      over: function () {
        [440, 349, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'sawtooth', gain: 0.06, delay: i * 0.12 });
        });
      },
      ui: function () { tone({ freq: 700, dur: 0.05, type: 'triangle', gain: 0.06 }); }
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
      '.ns-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060f;font-family:', FONT, ';}',
      '.ns-host [hidden]{display:none !important;}',
      '.ns-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.ns-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(201,167,255,0.16),rgba(5,6,16,0.94) 55%,rgba(5,6,16,0.985));}',
      '.ns-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(18,16,46,0.97),rgba(6,7,20,0.99));',
      'border:1.5px solid rgba(201,167,255,0.4);box-shadow:0 0 38px rgba(201,167,255,0.16),0 0 76px rgba(62,231,255,0.1);}',
      '.ns-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(201,167,255,0.85));}',
      '.ns-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ns-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9d7ff;opacity:0.9;}',
      '.ns-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f5;}',
      '.ns-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b0c4d8;}',
      '.ns-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.ns-rules b{color:#ffd166;font-weight:700;flex:0 0 56px;}',
      '.ns-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#0a0616;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff 58%,#ff56d1);box-shadow:0 6px 24px rgba(201,167,255,0.28);}',
      '.ns-btn:active{transform:scale(0.965);}',
      '.ns-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(201,167,255,0.36);',
      'background:rgba(201,167,255,0.08);color:#e2d9ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.ns-btn2:active{transform:scale(0.97);}',
      '.ns-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8398b0;}',
      '.ns-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.ns-stat{padding:9px 6px;border-radius:12px;background:rgba(201,167,255,0.08);border:1px solid rgba(201,167,255,0.22);}',
      '.ns-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#a8bde0;}',
      '.ns-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.ns-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#d8f8ff;}',
      '.ns-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ns-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(201,167,255,0.46);}',
      '.ns-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.ns-veil{padding:6px;}',
      '.ns-card{padding:10px 13px 8px;border-radius:16px;}',
      '.ns-ico{font-size:25px;}',
      '.ns-title{font-size:18px;}',
      '.ns-sub{font-size:8px;letter-spacing:1.4px;}',
      '.ns-desc{display:none;}',
      '.ns-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.ns-rules li{margin-bottom:0;}',
      '.ns-rules b{flex:0 0 44px;}',
      '.ns-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.ns-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.ns-note{display:none;}',
      '.ns-stats{gap:5px;margin-top:8px;}',
      '.ns-stat{padding:5px 4px;}',
      '.ns-stat span{font-size:8.5px;}',
      '.ns-stat strong{font-size:15px;}',
      '.ns-over-title{font-size:17px;}',
      '.ns-scoreline{margin-top:4px;font-size:19px;}',
      '.ns-pause-ico{font-size:25px;}',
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

    /* ---------------- 2-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'ns-veil');
    var startCard = el('div', 'ns-card');
    startCard.appendChild(el('div', 'ns-ico', '🃏'));
    startCard.appendChild(el('div', 'ns-title', '네온 솔리테어'));
    startCard.appendChild(el('div', 'ns-sub', 'CYBER KLONDIKE · 7 TABLO · 4 FOUNDATION'));
    startCard.appendChild(el('div', 'ns-desc',
      '정통 클론다이크를 네온 벡터 카드로. 카드를 탭하면 알아서 갈 곳으로 날아가고, ' +
      '드래그로 원하는 자리에 직접 옮길 수도 있어요.'));
    var rules = el('ul', 'ns-rules');
    [
      ['탭', '자동 이동'],
      ['드래그', '자유 이동'],
      ['UNDO', '실행 취소'],
      ['FEVER', '4연속 → 8초 ×2'],
      ['목표', '52장 올 클리어']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'ns-btn', '🃏 카드 돌리기');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'ns-note', 'U 실행취소 · H 힌트 · A 자동 완성 · Esc 일시정지'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 2-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'ns-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'ns-card');
    pauseCard.appendChild(el('div', 'ns-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'ns-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'ns-desc', '카드가 잠시 멈췄습니다. 준비되면 이어가세요.'));
    var resumeBtn = el('button', 'ns-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'ns-btn2', '↺ 새 판');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'ns-btn2', '← 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 2-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'ns-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'ns-card gm-result-card');
    overCard.appendChild(el('div', 'ns-ico', '🃏'));
    var overTitle = el('div', 'ns-over-title hot', 'GAME OVER');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'ns-sub', 'NEON SOLITAIRE · CYBER KLONDIKE'));
    var overScoreLine = el('div', 'ns-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'ns-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['TIME', 'time'], ['MOVES', 'moves']].forEach(function (d) {
      var st = el('div', 'ns-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'ns-btn', '↻ 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'ns-btn2', '← 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'ns-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 2-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var won = false;
    var phase = 'ready';        /* ready | intro | play | over | win */

    var tab = [[], [], [], [], [], [], []];
    var fnd = [0, 0, 0, 0];     /* 수트별 올라간 최고 랭크 (0=없음) */
    var stock = [];
    var waste = [];

    var score = 0;
    var bestScore = (typeof A.best === 'number' ? A.best : 0);
    var moves = 0;
    var elapsed = 0;
    var passes = 0;

    var history = [];

    var fever = 0;
    var feverMax = FEVER_TIME;
    var foundStreak = 0;
    var lastFoundAt = -99;

    var hint = null;
    var hintT = 0;
    var autoOn = false;
    var autoT = 0;
    var hoverCard = null;

    var drag = null;
    var flyers = [];
    var parts = [];
    var trail = [];
    var glowT = 0;

    var tGlobal = 0;
    var fpsAvg = 60, fpsAcc = 0, fpsFrames = 0;
    var lastTs = 0;
    var bgCanvas = null;

    /* ---------------- 2-6. 덱 · 규칙 ---------------- */
    function cardOf(r, s, up) { return { r: r, s: s, up: up !== false }; }

    function buildDeck() {
      var d = [];
      for (var s = 0; s < 4; s++) {
        for (var r = 1; r <= 13; r++) { d.push(cardOf(r, s, false)); }
      }
      /* Fisher-Yates */
      for (var i = d.length - 1; i > 0; i--) {
        var j = randi(0, i);
        var t = d[i]; d[i] = d[j]; d[j] = t;
      }
      return d;
    }

    function deal() {
      tab = [[], [], [], [], [], [], []];
      fnd = [0, 0, 0, 0];
      stock = [];
      waste = [];
      var deck = buildDeck();
      var k = 0;
      for (var c = 0; c < 7; c++) {
        for (var i = 0; i <= c; i++) {
          var card = deck[k++];
          card.up = (i === c);
          tab[c].push(card);
        }
      }
      while (k < deck.length) { stock.push(deck[k++]); }
    }

    function colX(c) { return X0 + c * COLW; }

    function tabCardY(col, i) {
      var y = TAB_Y;
      var list = tab[col];
      for (var k = 0; k < i; k++) {
        y += (list[k] && list[k].up) ? FAN_UP : FAN_DOWN;
      }
      return y;
    }

    function tabHeight(col) {
      var list = tab[col];
      if (!list.length) { return CH; }
      return tabCardY(col, list.length - 1) + CH - TAB_Y;
    }

    function canToFnd(card) { return fnd[card.s] === card.r - 1; }

    function canToTab(card, col) {
      var list = tab[col];
      if (!list.length) { return card.r === 13; }
      var top = list[list.length - 1];
      if (!top.up) { return false; }
      return top.r === card.r + 1 && isRed(top.s) !== isRed(card.s);
    }

    function snapshot() {
      var s = { tab: [], fnd: fnd.slice(), stock: [], waste: [], score: score, moves: moves, streak: foundStreak };
      for (var c = 0; c < 7; c++) {
        s.tab.push(tab[c].map(function (x) { return { r: x.r, s: x.s, up: x.up }; }));
      }
      s.stock = stock.map(function (x) { return { r: x.r, s: x.s, up: x.up }; });
      s.waste = waste.map(function (x) { return { r: x.r, s: x.s, up: x.up }; });
      return s;
    }
    function pushHistory() {
      history.push(snapshot());
      if (history.length > 220) { history.shift(); }
    }
    function restore(s) {
      for (var c = 0; c < 7; c++) {
        tab[c] = s.tab[c].map(function (x) { return { r: x.r, s: x.s, up: x.up }; });
      }
      fnd = s.fnd.slice();
      stock = s.stock.map(function (x) { return { r: x.r, s: x.s, up: x.up }; });
      waste = s.waste.map(function (x) { return { r: x.r, s: x.s, up: x.up }; });
      score = s.score;
      moves = s.moves;
      foundStreak = s.streak || 0;
      hint = null;
    }

    function undo() {
      if (!started || over || paused || !history.length) { return; }
      var s = history.pop();
      restore(s);
      SFX.flick();
      pops('UNDO', C.violet);
    }

    function mult() { return fever > 0 ? 2 : 1; }

    function addScore(n) {
      score += Math.round(n * mult());
    }

    var toasts = [];
    function pops(text, color) {
      if (toasts.length > 3) { toasts.shift(); }
      toasts.push({ text: text, color: color || C.gold, t: 0, ttl: 1.1 });
    }

    function flyer(card, from, to, kind) {
      if (flyers.length > 30) { flyers.shift(); }
      flyers.push({
        card: card, x0: from.x, y0: from.y, x1: to.x, y1: to.y,
        t: 0, ttl: 0.2, kind: kind || 'move'
      });
    }

    function spawnPart(x, y, o) {
      o = o || {};
      if (parts.length > 220) { parts.shift(); }
      parts.push({
        x: x, y: y,
        vx: o.vx == null ? 0 : o.vx,
        vy: o.vy == null ? 0 : o.vy,
        t: 0, ttl: o.ttl == null ? 0.5 : o.ttl,
        size: o.size == null ? 2.6 : o.size,
        color: o.color || C.gold,
        grav: o.grav == null ? 120 : o.grav,
        drag: o.drag == null ? 0.93 : o.drag
      });
    }

    /* ---------------- 2-7. 이동 ---------------- */
    function flipTop(col) {
      var list = tab[col];
      if (list.length) {
        var last = list[list.length - 1];
        if (!last.up) {
          last.up = true;
          addScore(5);
          var p = cardTopLeft('tab', col, list.length - 1);
          spawnPart(p.x + CW / 2, p.y + CH / 2, { vx: 0, vy: -30, ttl: 0.4, color: C.cyan, size: 2 });
          SFX.flip();
        }
      }
    }

    function cardTopLeft(from, col, idx) {
      if (from === 'tab') { return { x: colX(col), y: tabCardY(col, idx) }; }
      if (from === 'waste') { return { x: colX(1), y: TOP_Y }; }
      return { x: 0, y: 0 };
    }

    function moveCards(from, col, idx, toKind, toIdx) {
      var moving = [];
      var src = [];
      if (from === 'tab') {
        src = tab[col];
        moving = src.splice(idx);
      } else if (from === 'waste') {
        if (!waste.length) { return false; }
        moving = [waste.pop()];
      } else {
        return false;
      }
      if (!moving.length) { return false; }

      var startPos = cardTopLeft(from, col, idx);
      pushHistory();

      if (toKind === 'fnd') {
        var card = moving[0];
        fnd[card.s] = card.r;
        addScore(10);
        registerFoundation(card);
        var fx = colX(3 + card.s);
        flyer(card, startPos, { x: fx, y: TOP_Y }, 'fnd');
        SFX.fond(card.r - 1);
        /* 파운데이션 링 */
        for (var i = 0; i < 12; i++) {
          spawnPart(fx + CW / 2, TOP_Y + CH / 2, {
            vx: rand(-90, 90), vy: rand(-140, -20), ttl: 0.65,
            color: pick([C.gold, C.cyan, C.violet]), size: rand(1.6, 3.2), grav: 220
          });
        }
      } else {
        var dest = tab[toIdx];
        var dy = dest.length ? tabCardY(toIdx, dest.length - 1) + (dest.length ? FAN_UP : 0) : TAB_Y;
        if (dest.length) {
          var lastC = dest[dest.length - 1];
          dy = tabCardY(toIdx, dest.length - 1) + (lastC.up ? FAN_UP : FAN_DOWN);
        }
        for (var m = 0; m < moving.length; m++) {
          dest.push(moving[m]);
          flyer(moving[m], startPos, { x: colX(toIdx), y: dy + (m === 0 ? 0 : 0) }, 'move');
        }
        if (from === 'waste') { addScore(5); } else { addScore(3); }
        SFX.snap();
      }

      if (from === 'tab') { flipTop(col); }
      moves++;
      hint = null;
      checkWin();
      return true;
    }

    function registerFoundation(card) {
      var now = elapsed;
      if (now - lastFoundAt <= FEVER_WINDOW) {
        foundStreak++;
      } else {
        foundStreak = 1;
      }
      lastFoundAt = now;
      if (foundStreak >= FEVER_NEED && fever <= 0) {
        startFever();
        foundStreak = 0;
      }
    }

    function startFever() {
      fever = FEVER_TIME;
      feverMax = FEVER_TIME;
      pops('👑 ROYAL CASCADE ×2', C.gold);
      SFX.fever();
      var fx = colX(3), fy = TOP_Y;
      for (var i = 0; i < 30; i++) {
        spawnPart(fx + rand(0, CW * 4), fy + rand(0, CH), {
          vx: rand(-60, 60), vy: rand(-160, -40), ttl: rand(0.5, 1.0),
          color: pick([C.gold, C.cyan, C.pink, C.violet]), size: rand(1.8, 3.6), grav: 180
        });
      }
    }

    function drawStock() {
      if (over || paused) { return; }
      pushHistory();
      if (stock.length === 0) {
        if (!waste.length) { return; }
        passes++;
        while (waste.length) {
          var c = waste.pop();
          c.up = false;
          stock.push(c);
        }
        addScore(-20);
        if (score < 0) { score = 0; }
        SFX.flick();
      } else {
        var card = stock.pop();
        card.up = true;
        waste.push(card);
        SFX.flick();
      }
      moves++;
      hint = null;
      checkStuck();
    }

    /* ---------------- 2-8. 자동 이동 · 힌트 ---------------- */
    function autoTargetFor(card, fromCol) {
      if (canToFnd(card)) { return { kind: 'fnd', idx: card.s }; }
      for (var c = 0; c < 7; c++) {
        if (fromCol === c && fromCol >= 0) { continue; }
        if (canToTab(card, c)) { return { kind: 'tab', idx: c }; }
      }
      return null;
    }

    function tapCard(from, col, idx) {
      if (from === 'waste') {
        if (!waste.length) { return; }
        var wc = waste[waste.length - 1];
        var tgt = autoTargetFor(wc, -1);
        if (!tgt) { SFX.bad(); wobble(colX(1), TOP_Y); return; }
        moveCards('waste', 1, 0, tgt.kind, tgt.idx);
        return;
      }
      var list = tab[col];
      if (idx < 0 || idx >= list.length) { return; }
      var card = list[idx];
      if (!card.up) { SFX.bad(); return; }
      if (idx === list.length - 1) {
        var t2 = autoTargetFor(card, col);
        if (t2) { moveCards('tab', col, idx, t2.kind, t2.idx); return; }
      }
      /* 스택의 맨 위가 아니면: 옮길 수 있는 열로 자동 이동 시도 */
      if (idx < list.length - 1) {
        for (var c = 0; c < 7; c++) {
          if (c === col) { continue; }
          if (canToTab(card, c)) {
            /* 스택 전체가 규칙상 연속인지 확인 */
            var ok = true;
            for (var k = idx; k < list.length - 1; k++) {
              if (list[k + 1].r !== list[k].r - 1 || isRed(list[k + 1].s) === isRed(list[k].s)) { ok = false; break; }
            }
            if (ok) { moveCards('tab', col, idx, 'tab', c); return; }
          }
        }
      }
      SFX.bad();
      wobble(colX(col), tabCardY(col, idx));
    }

    var wobbles = [];
    function wobble(x, y) { wobbles.push({ x: x, y: y, t: 0, ttl: 0.3 }); }

    function findHint() {
      /* 1) 파운데이션 */
      if (waste.length && canToFnd(waste[waste.length - 1])) {
        return { from: 'waste', col: 1, idx: 0, kind: 'fnd', idx2: waste[waste.length - 1].s };
      }
      for (var c = 0; c < 7; c++) {
        var list = tab[c];
        if (!list.length) { continue; }
        var top = list[list.length - 1];
        if (top.up && canToFnd(top)) { return { from: 'tab', col: c, idx: list.length - 1, kind: 'fnd', idx2: top.s }; }
      }
      /* 2) 뒤집힌 카드를 드러내는 이동 */
      for (var c2 = 0; c2 < 7; c2++) {
        var l2 = tab[c2];
        for (var i = 0; i < l2.length; i++) {
          if (!l2[i].up) { continue; }
          if (i > 0 && l2[i - 1].up) { continue; }  /* 스택 시작점만 */
          for (var d = 0; d < 7; d++) {
            if (d === c2) { continue; }
            if (canToTab(l2[i], d)) {
              return { from: 'tab', col: c2, idx: i, kind: 'tab', idx2: d };
            }
          }
        }
      }
      /* 3) 웨이스트 → 태블로 */
      if (waste.length) {
        for (var d2 = 0; d2 < 7; d2++) {
          if (canToTab(waste[waste.length - 1], d2)) {
            return { from: 'waste', col: 1, idx: 0, kind: 'tab', idx2: d2 };
          }
        }
      }
      /* 4) 스톡 */
      if (stock.length || waste.length) {
        return { from: 'stock', col: 0, idx: 0, kind: 'stock', idx2: 0 };
      }
      return null;
    }

    function showHint() {
      if (!started || over || paused) { return; }
      hint = findHint();
      hintT = 2.4;
      if (hint) { SFX.hint(); } else { pops('이동 가능한 수가 없어요', C.violet); }
    }

    function autoStep() {
      /* 파운데이션에 올릴 수 있는 카드 하나를 옮긴다 */
      if (waste.length && canToFnd(waste[waste.length - 1])) {
        moveCards('waste', 1, 0, 'fnd', waste[waste.length - 1].s);
        return true;
      }
      for (var c = 0; c < 7; c++) {
        var list = tab[c];
        if (!list.length) { continue; }
        var top = list[list.length - 1];
        if (top.up && canToFnd(top)) {
          moveCards('tab', c, list.length - 1, 'fnd', top.s);
          return true;
        }
      }
      return false;
    }

    function toggleAuto() {
      if (!started || over || paused) { return; }
      autoOn = !autoOn;
      autoT = 0;
      SFX.ui();
      pops(autoOn ? 'AUTO FINISH ON' : 'AUTO FINISH OFF', autoOn ? C.green : C.violet);
      if (autoOn && stock.length && !autoStep()) { drawStock(); }
    }

    /* ---------------- 2-9. 승리 · 게임오버 ---------------- */
    function totalFnd() { return fnd[0] + fnd[1] + fnd[2] + fnd[3]; }

    function checkWin() {
      if (totalFnd() >= 52) { winGame(); }
    }

    function checkStuck() {
      if (over || won) { return; }
      if (stock.length || waste.length) { return; }
      if (findHint()) { return; }
      gameOver('no-moves');
    }

    function winGame() {
      if (over || won) { return; }
      won = true;
      over = true;
      phase = 'win';
      autoOn = false;
      fever = 0;
      var bonus = 4000 + Math.max(0, 4000 - Math.round(elapsed) * 10 - moves * 8);
      score += bonus;
      var final = Math.round(score);
      if (typeof A.setBest === 'function') { try { A.setBest(final); } catch (e) { } }
      if (typeof A.best === 'number') { bestScore = Math.max(bestScore, A.best); }
      overTitle.textContent = 'ROYAL CLEAR';
      overScoreLine.textContent = fmt(final) + '점';
      overRefs.score.textContent = fmt(final);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.time.textContent = mmss(elapsed);
      overRefs.moves.textContent = String(moves);
      overNote.textContent = '클리어 보너스 +' + fmt(bonus) + '점 · 52장 완성 · 최고 기록 ' + fmt(bestScore) + '점';
      overCard.querySelector('.ns-ico').textContent = '👑';
      overVeil.hidden = false;
      SFX.win();
      if (typeof A.addPlay === 'function') { try { A.addPlay(); } catch (e) { } }
      if (typeof A.addCoins === 'function') { try { A.addCoins(40, '솔리테어 클리어'); } catch (e) { } }
      for (var i = 0; i < 46; i++) {
        spawnPart(rand(X0, VW - X0), rand(TOP_Y, TAB_Y + 120), {
          vx: rand(-80, 80), vy: rand(-200, -40), ttl: rand(0.6, 1.3),
          color: pick([C.gold, C.cyan, C.pink, C.violet]), size: rand(2, 4), grav: 200
        });
      }
    }

    function gameOver(reason) {
      if (over || won) { return; }
      over = true;
      phase = 'over';
      autoOn = false;
      fever = 0;
      var final = Math.round(score);
      if (typeof A.setBest === 'function') { try { A.setBest(final); } catch (e) { } }
      if (typeof A.best === 'number') { bestScore = Math.max(bestScore, A.best); }
      overTitle.textContent = reason === 'giveup' ? 'GAME OVER' : 'NO MOVES LEFT';
      overScoreLine.textContent = fmt(final) + '점';
      overRefs.score.textContent = fmt(final);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.time.textContent = mmss(elapsed);
      overRefs.moves.textContent = String(moves);
      overNote.textContent = '파운데이션 ' + totalFnd() + '/52 · 다시 도전하면 새 덱으로 시작해요';
      overVeil.hidden = false;
      SFX.over();
      if (typeof A.addPlay === 'function') { try { A.addPlay(); } catch (e) { } }
      if (typeof A.addCoins === 'function') { try { A.addCoins(clamp(Math.round(final / 220), 3, 40), '솔리테어'); } catch (e) { } }
    }

    /* ---------------- 2-10. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      if (glowT < 1) { glowT += dt * 0.6; }

      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.t += dt;
        if (p.t >= p.ttl) { parts.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (var f = flyers.length - 1; f >= 0; f--) {
        var fl = flyers[f];
        fl.t += dt;
        if (fever > 0 && Math.random() < 0.8) {
          spawnPart(lerp(fl.x0, fl.x1, fl.t / fl.ttl) + CW / 2, lerp(fl.y0, fl.y1, fl.t / fl.ttl) + CH / 2, {
            vx: rand(-20, 20), vy: rand(-30, 10), ttl: 0.35,
            color: pick([C.gold, C.cyan]), size: rand(1.4, 2.6), grav: 30
          });
        }
        if (fl.t >= fl.ttl) { flyers.splice(f, 1); }
      }
      for (var w = wobbles.length - 1; w >= 0; w--) {
        wobbles[w].t += dt;
        if (wobbles[w].t >= wobbles[w].ttl) { wobbles.splice(w, 1); }
      }
      for (var tt = toasts.length - 1; tt >= 0; tt--) {
        toasts[tt].t += dt;
        if (toasts[tt].t >= toasts[tt].ttl) { toasts.splice(tt, 1); }
      }

      if (!started || over || paused) { return; }

      elapsed += dt;
      if (fever > 0) {
        fever = Math.max(0, fever - dt);
        if (fever === 0) { pops('FEVER END', C.violet); }
      }
      if (hintT > 0) {
        hintT -= dt;
        if (hintT <= 0) { hint = null; }
      }

      if (autoOn) {
        autoT += dt;
        if (autoT >= 0.22) {
          autoT = 0;
          if (!autoStep()) {
            if (stock.length || waste.length) { drawStock(); }
            else { autoOn = false; checkStuck(); }
          }
        }
      }

      /* 실시간 최고 기록(릴레이 자동 점수) */
      if (score > lastReport + 60 && typeof A.setBest === 'function') {
        lastReport = score;
        try { A.setBest(Math.round(score)); } catch (e) { }
      }
    }

    var lastReport = -99;

    /* ---------------- 2-11. 그리기 ---------------- */
    function buildBackdrop() {
      var c = document.createElement('canvas');
      c.width = VW;
      c.height = VH;
      var g = c.getContext('2d');
      var bg = g.createLinearGradient(0, 0, VW * 0.5, VH);
      bg.addColorStop(0, '#05060f');
      bg.addColorStop(0.5, '#080d20');
      bg.addColorStop(1, '#0d0722');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      var nebs = [
        { x: VW * 0.14, y: VH * 0.12, r: 190, c: '201,167,255', a: 0.17 },
        { x: VW * 0.9, y: VH * 0.5, r: 210, c: '62,231,255', a: 0.11 },
        { x: VW * 0.4, y: VH * 0.9, r: 220, c: '255,86,209', a: 0.1 }
      ];
      for (var i = 0; i < nebs.length; i++) {
        var n = nebs[i];
        var rg = g.createRadialGradient(n.x, n.y, 4, n.x, n.y, n.r);
        rg.addColorStop(0, 'rgba(' + n.c + ',' + n.a + ')');
        rg.addColorStop(1, 'rgba(' + n.c + ',0)');
        g.fillStyle = rg;
        g.beginPath(); g.arc(n.x, n.y, n.r, 0, TAU); g.fill();
      }

      g.strokeStyle = 'rgba(201,167,255,0.045)';
      g.lineWidth = 1;
      for (var x = 0; x <= VW; x += 40) {
        g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, VH); g.stroke();
      }
      for (var y = 0; y <= VH; y += 40) {
        g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(VW, y + 0.5); g.stroke();
      }
      for (var s = 0; s < 70; s++) {
        g.fillStyle = 'rgba(220,235,255,' + rand(0.12, 0.42).toFixed(2) + ')';
        g.beginPath(); g.arc(rand(0, VW), rand(0, VH), rand(0.4, 1.0), 0, TAU); g.fill();
      }
      return c;
    }

    function cardFace(card, x, y, w, h, alpha, isTop) {
      var red = isRed(card.s);
      var ink = red ? '#ff8fa6' : '#d8ecff';
      var deep = red ? '#3a0a1c' : '#0a1730';
      var ww = w, hh = h;

      /* 본체 */
      var g = ctx.createLinearGradient(x, y, x, y + hh);
      g.addColorStop(0, red ? 'rgba(92,24,52,0.99)' : 'rgba(22,40,74,0.99)');
      g.addColorStop(1, red ? 'rgba(40,10,24,0.995)' : 'rgba(9,18,38,0.995)');
      ctx.fillStyle = g;
      rr(ctx, x, y, ww, hh, 7);
      ctx.fill();

      /* 테두리 */
      ctx.strokeStyle = red ? 'rgba(255,140,168,0.72)' : 'rgba(170,210,255,0.66)';
      ctx.lineWidth = 1.3;
      rr(ctx, x, y, ww, hh, 7);
      ctx.stroke();

      /* 안쪽 라인 */
      ctx.strokeStyle = red ? 'rgba(255,120,150,0.16)' : 'rgba(140,190,255,0.14)';
      ctx.lineWidth = 1;
      rr(ctx, x + 3, y + 3, ww - 6, hh - 6, 5);
      ctx.stroke();

      /* 랭크 · 수트 */
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ink;
      ctx.font = '800 16px ' + FONT;
      ctx.fillText(RANK_TXT[card.r], x + 12, y + 14);
      ctx.font = '700 12px ' + FONT;
      ctx.fillText(SUIT_GLYPH[card.s], x + 12, y + 28);

      /* 중앙 수트 (큰 글리프) */
      ctx.globalAlpha = alpha == null ? 0.9 : alpha;
      ctx.font = '700 33px ' + FONT;
      ctx.fillStyle = red ? 'rgba(255,143,166,0.9)' : 'rgba(216,236,255,0.85)';
      ctx.shadowColor = red ? 'rgba(255,84,104,0.55)' : 'rgba(62,231,255,0.5)';
      ctx.shadowBlur = isTop ? 12 : 6;
      ctx.fillText(SUIT_GLYPH[card.s], x + ww / 2, y + hh / 2 + 4);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      /* 우하단 미니 */
      ctx.save();
      ctx.translate(x + ww - 11, y + hh - 15);
      ctx.rotate(Math.PI);
      ctx.fillStyle = ink;
      ctx.font = '800 11px ' + FONT;
      ctx.fillText(RANK_TXT[card.r], 0, 0);
      ctx.restore();
    }

    function cardBack(x, y, w, h) {
      ctx.save();
      rr(ctx, x, y, w, h, 7);
      ctx.clip();
      var g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#141c3e');
      g.addColorStop(0.5, '#1d1450');
      g.addColorStop(1, '#0c1028');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);

      ctx.strokeStyle = 'rgba(62,231,255,0.26)';
      ctx.lineWidth = 1;
      for (var i = -h; i < w + h; i += 8) {
        ctx.beginPath();
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i - h, y + h);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(201,167,255,0.58)';
      ctx.lineWidth = 1.2;
      rr(ctx, x + 6, y + 6, w - 12, h - 12, 5);
      ctx.stroke();
      ctx.fillStyle = 'rgba(201,167,255,0.7)';
      ctx.font = '700 16px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('\u2726', x + w / 2, y + h / 2);
      ctx.restore();

      ctx.strokeStyle = 'rgba(120,160,255,0.52)';
      ctx.lineWidth = 1.3;
      rr(ctx, x, y, w, h, 7);
      ctx.stroke();
    }

    function slot(x, y, w, h, label, active) {
      ctx.strokeStyle = active ? 'rgba(255,209,102,0.85)' : 'rgba(120,160,220,0.28)';
      ctx.lineWidth = active ? 2 : 1.4;
      rr(ctx, x, y, w, h, 7);
      ctx.stroke();
      if (label) {
        ctx.fillStyle = active ? 'rgba(255,209,102,0.92)' : 'rgba(150,180,225,0.5)';
        ctx.font = '700 ' + (label.length === 1 ? 16 : 8.5) + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + w / 2, y + h / 2);
      }
    }

    function drawHud() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H + 16);
      g.addColorStop(0, 'rgba(4,6,16,0.94)');
      g.addColorStop(1, 'rgba(4,6,16,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H + 16);

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      ctx.font = '700 9.5px ' + FONT;
      ctx.fillStyle = '#7f9dc4';
      ctx.fillText('SCORE', 16, 18);
      ctx.font = '800 24px ' + FONT;
      ctx.fillStyle = fever > 0 ? C.gold : '#eaf9ff';
      ctx.shadowColor = fever > 0 ? C.gold : C.violet;
      ctx.shadowBlur = 12;
      ctx.fillText(fmt(score), 16, 40);
      ctx.shadowBlur = 0;

      ctx.font = '700 9px ' + FONT;
      ctx.fillStyle = '#6f86ad';
      ctx.fillText('BEST ' + fmt(Math.max(bestScore, score)), 16, 64);

      /* 중앙: TIME / MOVES */
      ctx.textAlign = 'center';
      ctx.font = '800 15px ' + FONT;
      ctx.fillStyle = '#d8f8ff';
      ctx.fillText(mmss(elapsed), VW / 2, 24);
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillStyle = '#7f9dc4';
      ctx.fillText('MOVES ' + moves, VW / 2, 42);
      ctx.fillText('FND ' + totalFnd() + '/52', VW / 2, 58);

      /* 우측: 피버 표시 */
      ctx.textAlign = 'right';
      if (fever > 0) {
        ctx.font = '800 11px ' + FONT;
        ctx.fillStyle = C.gold;
        ctx.shadowColor = C.gold;
        ctx.shadowBlur = 10;
        ctx.fillText('👑 CASCADE ×2', VW - 16, 22);
        ctx.shadowBlur = 0;
        var bw = 96, t = fever / feverMax;
        ctx.fillStyle = 'rgba(6,10,24,0.8)';
        rr(ctx, VW - 16 - bw, 34, bw, 7, 3.5); ctx.fill();
        ctx.fillStyle = C.gold;
        rr(ctx, VW - 16 - bw, 34, bw * t, 7, 3.5); ctx.fill();
      } else {
        var pips = FEVER_NEED;
        for (var p = 0; p < pips; p++) {
          var filled = p < foundStreak;
          ctx.fillStyle = filled ? C.gold : 'rgba(150,170,210,0.22)';
          if (filled) { ctx.shadowColor = C.gold; ctx.shadowBlur = 8; }
          ctx.beginPath();
          ctx.arc(VW - 20 - (pips - 1 - p) * 15, 24, 4.4, 0, TAU);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.font = '700 8px ' + FONT;
        ctx.fillStyle = '#6f86ad';
        ctx.fillText('ROYAL STREAK', VW - 16, 42);
      }

      /* 진행바 */
      var prog = totalFnd() / 52;
      ctx.fillStyle = 'rgba(120,150,200,0.16)';
      rr(ctx, 16, 78, VW - 32, 4, 2); ctx.fill();
      var pg = ctx.createLinearGradient(16, 0, VW - 16, 0);
      pg.addColorStop(0, C.cyan);
      pg.addColorStop(0.5, C.violet);
      pg.addColorStop(1, C.gold);
      ctx.fillStyle = pg;
      rr(ctx, 16, 78, (VW - 32) * prog, 4, 2); ctx.fill();
    }

    function drawTopRow() {
      /* 스톡 */
      var sx = colX(0);
      if (stock.length) {
        cardBack(sx, TOP_Y, CW, CH);
        /* 남은 장수 */
        ctx.fillStyle = 'rgba(6,10,24,0.82)';
        rr(ctx, sx + CW - 22, TOP_Y + CH - 18, 20, 15, 5); ctx.fill();
        ctx.fillStyle = '#bfd8ff';
        ctx.font = '800 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(stock.length), sx + CW - 12, TOP_Y + CH - 10);
      } else {
        slot(sx, TOP_Y, CW, CH, waste.length ? '↻' : '', !!waste.length);
      }

      /* 웨이스트 */
      var wx = colX(1);
      if (waste.length) {
        if (waste.length > 1) {
          cardBack(wx - 3, TOP_Y - 2, CW, CH);
        }
        cardFace(waste[waste.length - 1], wx, TOP_Y, CW, CH, 0.95, true);
      } else {
        slot(wx, TOP_Y, CW, CH, '', false);
      }

      /* 파운데이션 4 */
      for (var s = 0; s < 4; s++) {
        var fx = colX(3 + s);
        var rank = fnd[s];
        if (rank > 0) {
          cardFace({ r: rank, s: s, up: true }, fx, TOP_Y, CW, CH, 0.9, true);
          /* 프리즘 링 */
          var pulse = 0.22 + Math.sin(tGlobal * 3 + s) * 0.08;
          ctx.strokeStyle = hexA([C.cyan, C.pink, C.violet, C.gold][s], pulse + 0.25);
          ctx.lineWidth = 1.6;
          rr(ctx, fx - 2, TOP_Y - 2, CW + 4, CH + 4, 8);
          ctx.stroke();
        } else {
          slot(fx, TOP_Y, CW, CH, SUIT_GLYPH[s], canPlaceAce(s));
        }
      }
    }

    function canPlaceAce(s) {
      if (fnd[s] !== 0) { return false; }
      if (waste.length && waste[waste.length - 1].r === 1 && waste[waste.length - 1].s === s) { return true; }
      for (var c = 0; c < 7; c++) {
        var l = tab[c];
        if (l.length) {
          var t = l[l.length - 1];
          if (t.up && t.r === 1 && t.s === s) { return true; }
        }
      }
      return false;
    }

    function drawTableau() {
      for (var c = 0; c < 7; c++) {
        var x = colX(c);
        slot(x, TAB_Y, CW, CH, tab[c].length ? '' : 'K', false);
        var list = tab[c];
        for (var i = 0; i < list.length; i++) {
          var y = tabCardY(c, i);
          var card = list[i];
          if (!card.up) {
            cardBack(x, y, CW, CH);
          } else {
            cardFace(card, x, y, CW, CH, 0.95, i === list.length - 1);
          }
        }
      }
    }

    function drawDrag() {
      if (!drag || !drag.active) { return; }
      var list = drag.cards;
      for (var i = 0; i < list.length; i++) {
        var x = drag.x;
        var y = drag.y + i * FAN_UP;
        ctx.save();
        ctx.shadowColor = fever > 0 ? C.gold : C.cyan;
        ctx.shadowBlur = 18;
        cardFace(list[i], x, y, CW, CH, 1, true);
        ctx.restore();
      }
    }

    function drawFlyers() {
      for (var i = 0; i < flyers.length; i++) {
        var f = flyers[i];
        var t = easeOutCubic(clamp(f.t / f.ttl, 0, 1));
        var x = lerp(f.x0, f.x1, t);
        var y = lerp(f.y0, f.y1, t);
        ctx.globalAlpha = 1 - t * 0.15;
        cardFace(f.card, x, y, CW, CH, 1, true);
        ctx.globalAlpha = 1;
      }
    }

    function drawHint() {
      if (!hint || hintT <= 0) { return; }
      var a = 0.35 + Math.sin(tGlobal * 8) * 0.3;
      ctx.strokeStyle = 'rgba(255,209,102,' + a.toFixed(2) + ')';
      ctx.lineWidth = 2.6;
      var x, y;
      if (hint.from === 'stock') {
        x = colX(0); y = TOP_Y;
      } else if (hint.from === 'waste') {
        x = colX(1); y = TOP_Y;
      } else {
        x = colX(hint.col); y = tabCardY(hint.col, hint.idx);
      }
      rr(ctx, x - 3, y - 3, CW + 6, CH + 6, 9);
      ctx.stroke();
      if (hint.kind === 'fnd') {
        var fx = colX(3 + hint.idx2);
        ctx.strokeStyle = 'rgba(90,255,200,' + a.toFixed(2) + ')';
        rr(ctx, fx - 3, TOP_Y - 3, CW + 6, CH + 6, 9);
        ctx.stroke();
      } else if (hint.kind === 'tab') {
        var tx = colX(hint.idx2);
        ctx.strokeStyle = 'rgba(90,255,200,' + a.toFixed(2) + ')';
        rr(ctx, tx - 3, TAB_Y - 3, CW + 6, CH + 6, 9);
        ctx.stroke();
      }
    }

    function drawBar() {
      var labels = [
        { k: 'undo', t: '↩ UNDO', on: history.length > 0 },
        { k: 'hint', t: '💡 HINT', on: true },
        { k: 'auto', t: autoOn ? '⏹ AUTO' : '⚡ AUTO', on: true },
        { k: 'giveup', t: '🏳 포기', on: true }
      ];
      var bw = (VW - 28 - 3 * 8) / 4;
      for (var i = 0; i < labels.length; i++) {
        var b = labels[i];
        var x = 14 + i * (bw + 8);
        var on = b.on;
        var active = (b.k === 'auto' && autoOn);
        var g = ctx.createLinearGradient(x, BAR_Y, x, BAR_Y + BAR_H);
        if (active) {
          g.addColorStop(0, 'rgba(90,255,200,0.32)');
          g.addColorStop(1, 'rgba(20,80,70,0.55)');
        } else {
          g.addColorStop(0, 'rgba(40,60,110,0.5)');
          g.addColorStop(1, 'rgba(12,18,38,0.65)');
        }
        ctx.fillStyle = g;
        rr(ctx, x, BAR_Y, bw, BAR_H, 12);
        ctx.fill();
        ctx.strokeStyle = active ? 'rgba(90,255,200,0.8)' : (on ? 'rgba(62,231,255,0.36)' : 'rgba(120,140,180,0.2)');
        ctx.lineWidth = 1.4;
        rr(ctx, x, BAR_Y, bw, BAR_H, 12);
        ctx.stroke();
        ctx.fillStyle = on ? (active ? '#d8fff4' : '#dff2ff') : 'rgba(150,170,200,0.45)';
        ctx.font = '800 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.t, x + bw / 2, BAR_Y + BAR_H / 2 + 1);
      }
    }

    function drawParts() {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var k = 1 - p.t / p.ttl;
        ctx.globalAlpha = clamp(k, 0, 1);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + k * 0.7), 0, TAU);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      for (var w = 0; w < wobbles.length; w++) {
        var wb = wobbles[w];
        var wk = 1 - wb.t / wb.ttl;
        ctx.globalAlpha = wk * 0.7;
        ctx.strokeStyle = C.red;
        ctx.lineWidth = 2;
        var off = Math.sin(wb.t * 40) * 4 * wk;
        rr(ctx, wb.x + off, wb.y, CW, CH, 7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawToasts() {
      for (var i = 0; i < toasts.length; i++) {
        var tst = toasts[i];
        var k = 1 - tst.t / tst.ttl;
        ctx.globalAlpha = clamp(k * 1.2, 0, 1);
        ctx.font = '900 15px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = tst.color;
        ctx.shadowColor = tst.color;
        ctx.shadowBlur = 14;
        ctx.fillText(tst.text, VW / 2, VH * 0.66 - tst.t * 22);
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    }

    function drawFeverEdge() {
      if (fever <= 0) { return; }
      var t = fever / feverMax;
      var pulse = 0.5 + Math.sin(tGlobal * 8) * 0.25;
      var g = ctx.createLinearGradient(0, 0, 0, 34);
      g.addColorStop(0, 'rgba(255,209,102,' + (0.18 * pulse * t + 0.06).toFixed(2) + ')');
      g.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, 34);
      ctx.strokeStyle = 'rgba(255,209,102,' + (0.4 * pulse).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, VW - 2, VH - 2);
    }

    function draw() {
      ctx.save();
      if (bgCanvas) {
        try { ctx.drawImage(bgCanvas, 0, 0, VW, VH); } catch (e) { bgCanvas = null; }
      }
      if (!bgCanvas) {
        ctx.fillStyle = C.bg0;
        ctx.fillRect(0, 0, VW, VH);
      }

      drawTopRow();
      if (started && !over) {
        ctx.globalAlpha = 0.4;
        ctx.font = '700 10px ' + FONT;
        ctx.fillStyle = '#7fa8d0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('카드 탭 = 자동 이동 · 드래그 = 자유 이동 · 스톡 탭 = 뒤집기', VW / 2, 762);
        ctx.globalAlpha = 1;
      }
      drawTableau();
      drawHint();
      drawDrag();
      drawFlyers();
      drawParts();
      drawBar();
      drawHud();
      drawToasts();
      drawFeverEdge();
      ctx.restore();
    }

    /* ---------------- 2-12. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / Math.max(1, r.width)) * VW,
        y: ((clientY - r.top) / Math.max(1, r.height)) * VH
      };
    }

    function hitTabCard(vx, vy) {
      for (var c = 0; c < 7; c++) {
        var list = tab[c];
        if (!list.length) { continue; }
        if (vx < colX(c) - 3 || vx > colX(c) + CW + 3) { continue; }
        for (var i = list.length - 1; i >= 0; i--) {
          var y = tabCardY(c, i);
          var nextY = (i === list.length - 1) ? y + CH : tabCardY(c, i + 1);
          if (vy >= y && vy < nextY) {
            return { col: c, idx: i, y: y };
          }
        }
      }
      return null;
    }

    function inRect(x, y, w, h, vx, vy) { return vx >= x && vx <= x + w && vy >= y && vy <= y + h; }

    function onPointerDown(e) {
      if (destroyed) { return; }
      SFX.unlock();
      if (!started || paused || over) { return; }
      var v = toVirtual(e.clientX, e.clientY);
      try { e.preventDefault(); } catch (err) { }

      /* 하단 바 */
      var bw = (VW - 28 - 3 * 8) / 4;
      if (v.y >= BAR_Y - 6 && v.y <= BAR_Y + BAR_H + 6) {
        for (var i = 0; i < 4; i++) {
          var bx = 14 + i * (bw + 8);
          if (v.x >= bx && v.x <= bx + bw) {
            if (i === 0) { undo(); }
            else if (i === 1) { showHint(); }
            else if (i === 2) { toggleAuto(); }
            else { SFX.ui(); gameOver('giveup'); }
            return;
          }
        }
      }

      /* 스톡 */
      if (inRect(colX(0) - 4, TOP_Y - 4, CW + 8, CH + 8, v.x, v.y)) {
        drawStock();
        return;
      }

      /* 웨이스트 */
      if (waste.length && inRect(colX(1) - 4, TOP_Y - 4, CW + 8, CH + 8, v.x, v.y)) {
        drag = {
          from: 'waste', col: 1, idx: 0,
          cards: [waste[waste.length - 1]],
          dx: v.x - colX(1), dy: v.y - TOP_Y,
          x: colX(1), y: TOP_Y, sx: v.x, sy: v.y,
          active: false
        };
        SFX.pick();
        return;
      }

      /* 태블로 */
      var hit = hitTabCard(v.x, v.y);
      if (hit) {
        var list = tab[hit.col];
        var card = list[hit.idx];
        if (!card.up) {
          /* 맨 위 뒤집힌 카드는 뒤집기 */
          if (hit.idx === list.length - 1) {
            SFX.bad();
          }
          return;
        }
        drag = {
          from: 'tab', col: hit.col, idx: hit.idx,
          cards: list.slice(hit.idx),
          dx: v.x - colX(hit.col), dy: v.y - hit.y,
          x: colX(hit.col), y: hit.y, sx: v.x, sy: v.y,
          active: false
        };
        SFX.pick();
        return;
      }
    }

    function onPointerMove(e) {
      if (destroyed || !drag) { return; }
      var v = toVirtual(e.clientX, e.clientY);
      if (!drag.active) {
        var d = Math.abs(v.x - drag.sx) + Math.abs(v.y - drag.sy);
        if (d < 7) { return; }
        drag.active = true;
      }
      drag.x = clamp(v.x - drag.dx, -CW * 0.5, VW - CW * 0.5);
      drag.y = clamp(v.y - drag.dy, -CH * 0.4, VH - CH * 0.6);
      try { e.preventDefault(); } catch (err) { }
    }

    function onPointerUp(e) {
      if (destroyed || !drag) { return; }
      var v = toVirtual(e.clientX, e.clientY);
      var d = drag;
      drag = null;

      if (!d.active) {
        /* 탭 */
        tapCard(d.from, d.col, d.idx);
        return;
      }

      /* 드롭 대상 판정 — 드래그 카드 중앙 상단 기준 */
      var cx = d.x + CW / 2;
      var cy = d.y + 18;

      /* 파운데이션 */
      if (d.cards.length === 1) {
        var card = d.cards[0];
        for (var s = 0; s < 4; s++) {
          var fx = colX(3 + s);
          if (inRect(fx - 6, TOP_Y - 10, CW + 12, CH + 20, cx, cy)) {
            if (card.s === s && canToFnd(card)) {
              moveCards(d.from, d.col, d.idx, 'fnd', s);
            } else {
              SFX.bad();
              wobble(fx, TOP_Y);
            }
            return;
          }
        }
      }

      /* 태블로 열 */
      var col = -1;
      for (var c = 0; c < 7; c++) {
        if (cx >= colX(c) - (COLW / 2) && cx <= colX(c) + CW + (COLW / 2)) {
          col = c;
          break;
        }
      }
      if (col >= 0) {
        if (col === d.col && d.from === 'tab') { return; }
        var first = d.cards[0];
        if (canToTab(first, col)) {
          /* 드롭 위치가 열 안이면 */
          if (cx >= colX(col) - 10 && cx <= colX(col) + CW + 10) {
            moveCards(d.from, d.col, d.idx, 'tab', col);
          } else {
            SFX.bad();
          }
        } else {
          SFX.bad();
          var ty = tab[col].length ? tabCardY(col, tab[col].length - 1) : TAB_Y;
          wobble(colX(col), ty);
        }
        return;
      }
      SFX.bad();
    }

    function onKeyDown(e) {
      if (destroyed || paused) { return; }
      var k = e.key;
      if (k === 'u' || k === 'U') { undo(); }
      if (k === 'h' || k === 'H') { showHint(); }
      if (k === 'a' || k === 'A') { toggleAuto(); }
      if (k === 'Escape') { setPaused(true); }
    }

    function onVisibility() {
      if (document.hidden && started && !over) { setPaused(true); }
    }

    /* ---------------- 2-13. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) { lastTs = 0; drag = null; }
    }

    function startRun() {
      deal();
      score = 0; moves = 0; elapsed = 0; passes = 0;
      history = [];
      fever = 0; foundStreak = 0; lastFoundAt = -99;
      hint = null; hintT = 0; autoOn = false; autoT = 0;
      over = false; won = false; phase = 'play';
      lastReport = -99;
      flyers = []; parts = []; toasts = []; wobbles = [];
      overCard.querySelector('.ns-ico').textContent = '🃏';
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      paused = false;
      started = true;
      if (typeof A.addPlay === 'function') { try { A.addPlay(); } catch (e) { } }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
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
      bgCanvas = null;
      tab = [[], [], [], [], [], [], []];
      stock = []; waste = [];
      flyers = []; parts = []; history = [];
    }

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

    /* ---------------- 2-14. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui();
      startRun();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); startRun(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }
    if (typeof A.best === 'number') { bestScore = A.best; }

    bgCanvas = buildBackdrop();
    deal();
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 2-15. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, score: Math.round(score), best: Math.round(bestScore),
          moves: moves, time: Math.round(elapsed), fever: Math.round(fever * 100) / 100,
          streak: foundStreak, fnd: totalFnd(), fndArr: fnd.slice(),
          stock: stock.length, waste: waste.length,
          tab: tab.map(function (c) { return c.length; }),
          up: tab.map(function (c) { return c.filter(function (x) { return x.up; }).length; }),
          over: over, won: won, started: started, paused: paused,
          auto: autoOn, fps: Math.round(fpsAvg * 10) / 10, history: history.length,
          hint: hint ? 1 : 0
        };
      },
      __qaStart: function () { startRun(); return this.__qa(); },
      __qaTap: function (from, col, idx) { tapCard(from, col, idx); return this.__qa(); },
      __qaStock: function () { drawStock(); return this.__qa(); },
      __qaAuto: function (n) {
        var k = 0;
        for (var i = 0; i < (n || 1); i++) {
          if (autoStep()) { k++; }
          else if (stock.length || waste.length) { drawStock(); }
          else { break; }
        }
        return { steps: k, qa: this.__qa() };
      },
      __qaHint: function () { showHint(); return this.__qa(); },
      __qaUndo: function () { undo(); return this.__qa(); },
      __qaFever: function () {
        /* 파운데이션에 카드 4장 연속 올려 피버 강제 발동 */
        for (var i = 0; i < FEVER_NEED; i++) {
          var s = i % 4;
          var rank = fnd[s] + 1;
          if (rank > 13) { continue; }
          fnd[s] = rank;
          registerFoundation({ r: rank, s: s });
        }
        return this.__qa();
      },
      __qaFill: function () {
        /* 클리어 카드 검증용 — 파운데이션 52장 완성 */
        fnd = [13, 13, 13, 13];
        checkWin();
        return this.__qa();
      },
      __qaStuck: function () { stock = []; waste = []; tab = [[], [], [], [], [], [], []]; checkStuck(); return this.__qa(); },
      __qaGiveUp: function () { gameOver('giveup'); return this.__qa(); },
      __qaSetDeck: function () {
        /* 검증용 고정 덱 — 각 수트 A~K 순서로 태블로에 깔아 자동 완성 검증 */
        tab = [[], [], [], [], [], [], []];
        fnd = [0, 0, 0, 0];
        stock = []; waste = [];
        for (var s = 0; s < 4; s++) {
          for (var r = 1; r <= 13; r++) { tab[s].push(cardOf(r, s, true)); }
        }
        return this.__qa();
      },
      __qaScenario: function () {
        /* 드래그·스택 이동 검증용 고정 국면: K♠ 위에 Q♥-J♠ 스택이 올라갈 수 있는 상태 */
        tab = [[], [], [], [], [], [], []];
        fnd = [0, 0, 0, 0];
        stock = []; waste = [];
        tab[0].push(cardOf(13, 0, true));
        tab[1].push(cardOf(12, 1, true));
        tab[1].push(cardOf(11, 0, true));
        tab[2].push(cardOf(9, 3, true));
        history = [];
        over = false; won = false; phase = 'play';
        return this.__qa();
      },
      __qaLayout: function () {
        return { cw: CW, ch: CH, top: TOP_Y, tab: TAB_Y, x0: X0, colw: COLW };
      },
      __qaBoard: function () {
        return {
          tab: tab.map(function (c) {
            return c.map(function (x) { return (x.up ? '+' : '-') + RANK_TXT[x.r] + SUIT_NAME[x.s][0]; }).join(' ');
          }),
          fnd: fnd.slice(),
          stock: stock.map(function (x) { return RANK_TXT[x.r] + SUIT_NAME[x.s][0]; }).join(' '),
          waste: waste.map(function (x) { return RANK_TXT[x.r] + SUIT_NAME[x.s][0]; }).join(' '),
          total: tab.reduce(function (a, c) { return a + c.length; }, 0) + stock.length + waste.length + fnd[0] + fnd[1] + fnd[2] + fnd[3]
        };
      },
      __qaCardXY: function (from, col, idx) {
        if (from === 'waste') { return { x: colX(1), y: TOP_Y }; }
        if (from === 'stock') { return { x: colX(0), y: TOP_Y }; }
        return { x: colX(col), y: tabCardY(col, idx) };
      },
      __qaHintInfo: function () { return hint; }
    };
    return inst;
  }

  /* ==========================================================================
   * 3. 포털 등록 · 카드 프리뷰
   * ========================================================================== */
  GL.register({
    id: 'neon-solitaire',
    title: '네온 솔리테어: 사이버 클론다이크',
    name: '네온 솔리테어: 사이버 클론다이크',
    icon: '\uD83C\uDCCF',
    genre: 'board',
    isNew: false,
    create: create,
    desc: '정통 클론다이크를 네온 벡터 카드로 즐기는 보드 게임! 7열 태블로 + 4 파운데이션 + 스톡/웨이스트, 카드를 탭하면 파운데이션 우선으로 알아서 날아가는 원탭 자동 이동과 스택 드래그 이동을 모두 지원합니다. UNDO · HINT · AUTO FINISH 버튼으로 손맛 편하게, 파운데이션에 연속 4장을 올리면 8초간 점수 ×2 + 네온 카드 트레일이 터지는 👑 ROYAL CASCADE FEVER! 클리어 시 시간·이동 효율 보너스까지.',
    accents: ['#c9a7ff', '#3ee7ff'],
    keywords: '카드 솔리테어 클론다이크 카드놀이 보드 퍼즐 자동이동 실행취소 힌트 자동완성 피버 4인 동시대전 릴레이 solitaire klondike cards patience',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#05060f');
      bg.addColorStop(0.55, '#0b0a24');
      bg.addColorStop(1, '#0d0722');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      /* 성운 */
      var rg = c2.createRadialGradient(w * 0.2, h * 0.25, 4, w * 0.2, h * 0.25, w * 0.6);
      rg.addColorStop(0, 'rgba(201,167,255,0.22)');
      rg.addColorStop(1, 'rgba(201,167,255,0)');
      c2.fillStyle = rg;
      c2.fillRect(0, 0, w, h);

      var cw = w * 0.17, ch = cw * 1.38;
      var gx = w * 0.09, gy = h * 0.14;
      var gapx = (w - gx * 2 - cw) / 6;

      function card(x, y, red, glyph, faceUp) {
        var g = c2.createLinearGradient(x, y, x, y + ch);
        if (faceUp) {
          g.addColorStop(0, red ? 'rgba(64,16,36,0.98)' : 'rgba(16,30,58,0.98)');
          g.addColorStop(1, red ? 'rgba(26,6,16,0.99)' : 'rgba(7,14,30,0.99)');
        } else {
          g.addColorStop(0, 'rgba(20,26,58,0.98)');
          g.addColorStop(1, 'rgba(12,16,40,0.99)');
        }
        c2.fillStyle = g;
        c2.beginPath();
        var r = cw * 0.12;
        c2.moveTo(x + r, y); c2.lineTo(x + cw - r, y);
        c2.quadraticCurveTo(x + cw, y, x + cw, y + r);
        c2.lineTo(x + cw, y + ch - r);
        c2.quadraticCurveTo(x + cw, y + ch, x + cw - r, y + ch);
        c2.lineTo(x + r, y + ch);
        c2.quadraticCurveTo(x, y + ch, x, y + ch - r);
        c2.lineTo(x, y + r);
        c2.quadraticCurveTo(x, y, x + r, y);
        c2.closePath();
        c2.fill();
        c2.strokeStyle = faceUp ? (red ? 'rgba(255,120,150,0.6)' : 'rgba(140,190,255,0.55)') : 'rgba(120,160,255,0.45)';
        c2.lineWidth = 1.2;
        c2.stroke();
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        if (faceUp) {
          c2.fillStyle = red ? 'rgba(255,143,166,0.95)' : 'rgba(216,236,255,0.9)';
          c2.font = '700 ' + (cw * 0.52) + 'px ' + FONT;
          c2.fillText(glyph, x + cw / 2, y + ch / 2 + 1);
        } else {
          c2.fillStyle = 'rgba(201,167,255,0.6)';
          c2.font = '700 ' + (cw * 0.4) + 'px ' + FONT;
          c2.fillText('\u2726', x + cw / 2, y + ch / 2);
        }
      }

      /* 태블로 7열 */
      for (var c = 0; c < 7; c++) {
        var x = gx + c * (cw + gapx);
        var rows = c + 1;
        for (var i = 0; i < rows; i++) {
          var y = gy + i * (ch * 0.26);
          var face = (i === rows - 1);
          card(x, y, (i + c) % 2 === 0, (i + c) % 2 === 0 ? '\u2665' : '\u2660', face);
        }
      }

      /* 떠오르는 카드 한 장 */
      var fx = w * 0.5 + Math.sin(t * 1.2) * w * 0.05;
      var fy = h * 0.66 + Math.cos(t * 1.5) * 4;
      c2.save();
      c2.shadowColor = '#c9a7ff';
      c2.shadowBlur = 16;
      card(fx, fy, true, '\u2666', true);
      c2.restore();

      /* 피버 링 */
      var pulse = 0.35 + Math.sin(t * 3) * 0.2;
      c2.strokeStyle = 'rgba(255,209,102,' + pulse.toFixed(2) + ')';
      c2.lineWidth = 1.8;
      c2.beginPath();
      c2.arc(w * 0.5, h * 0.4, w * 0.34 + Math.sin(t * 2) * 3, 0, Math.PI * 2);
      c2.stroke();
    }
  });
})();
