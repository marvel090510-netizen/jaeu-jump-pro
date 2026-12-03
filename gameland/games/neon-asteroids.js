/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON ASTEROIDS — HYPER WAVE  (id: neon-asteroids)
 * ----------------------------------------------------------------------------
 *  v6.1 신작 1호 (101번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 360도 관성 회전 + 추진력(Thrust) 네온 우주선. 화면은 사방으로 이어진다.
 *    · 소행성 3단 분열 — 대(大) → 중(中) → 소(小), 부술수록 작고 빨라진다.
 *    · 매 3웨이브마다 난입하는 UFO 보스 — 조준 사격, 격추 시 하트 보너스.
 *    · 10연속 격파 → ⚡ NOVA OVERDRIVE 6초
 *        = 관통 3갈래 플라즈마 빔 + 무적 실드 + 점수 ×2
 *    · 하트 3개 · 피격 시 2초 무적 리스폰 · 웨이브 클리어 보너스.
 *
 *  조작
 *    · 모바일 : 좌측 가상 조이스틱(방향 + 추진) · 우측 대형 FIRE(꾹 누르면 연사)
 *              · ⚡ HYPERSPACE(긴급 워프) · 화면 드래그로 조향 + 자동 추진
 *    · 키보드 : WASD / ←→ 회전 · ↑ 추진 · Space 발사 · Shift 워프 · Esc 일시정지
 *
 *  연출
 *    · 3겹 패럴랙스 성운 · 엔진 화염 · 폭발 파티클/링 · 화면 흔들림 · 피격 플래시
 *    · NOVA 중 별빛 스트릭 · 관통 빔 트레일 · 점수 팝업
 *    · WebAudio — 레이저(일반/오버드라이브) · 폭발 노이즈 · 분열 · 워프 · 노바 팡파르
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

  var SHIP_R = 13;
  var MAX_LIVES = 3;
  var INVULN = 2.0;
  var RESPAWN = 1.45;

  var OVERDRIVE_TIME = 6;
  var STREAK_NEED = 10;
  var WARP_CD = 4.0;

  var SHIP_ACC = 235;
  var SHIP_MAX = 335;
  var SHIP_TURN = 3.5;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  /* 좌측 조이스틱 · 우측 FIRE / HYPERSPACE */
  var JS = { x: 96, y: 740, r: 68, knob: 30 };
  var FB = { x: 386, y: 738, r: 57 };
  var WB = { x: 386, y: 616, r: 38 };

  var C = {
    bg0: '#03040c', bg1: '#070b1c', bg2: '#0c0722',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff5468', ember: '#ff9a3c', ink: '#eef7ff',
    dim: '#5d6d92', white: '#ffffff'
  };

  var ROCK_COL = ['#9fb4d8', '#8ea8d8', '#a8b8e0'];
  var ROCK_EDGE = ['#d9ecff', '#bcd9ff', '#e4f6ff'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

  function angDiff(a, b) {
    var d = (b - a) % TAU;
    if (d > Math.PI) { d -= TAU; }
    if (d < -Math.PI) { d += TAU; }
    return d;
  }
  function angTo(a, b, k) { return a + angDiff(a, b) * k; }
  function dist2(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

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
          master.gain.value = 0.32;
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
      osc.type = o.type || 'square';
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
        var len = Math.floor(c.sampleRate * 0.8);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'lowpass';
      f.frequency.setValueAtTime(freq || 900, t0);
      f.Q.value = q == null ? 1 : q;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.12), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      laser: function (hot) {
        if (hot) {
          tone({ freq: 1500, to: 380, dur: 0.1, type: 'sawtooth', gain: 0.05 });
          tone({ freq: 900, to: 1600, dur: 0.06, type: 'square', gain: 0.03, delay: 0.01 });
        } else {
          tone({ freq: 1120, to: 320, dur: 0.075, type: 'square', gain: 0.045 });
        }
      },
      boom: function (big) {
        noise(big ? 0.5 : 0.3, big ? 0.22 : 0.14, big ? 700 : 1200, 0, 'lowpass', 0.8);
        tone({ freq: big ? 120 : 190, to: big ? 34 : 60, dur: big ? 0.42 : 0.24, type: 'sine', gain: big ? 0.14 : 0.09 });
        if (big) { noise(0.3, 0.1, 2600, 0.02, 'highpass', 1.1); }
      },
      split: function () {
        noise(0.14, 0.08, 2200, 0, 'bandpass', 1.4);
        tone({ freq: 520, to: 300, dur: 0.1, type: 'triangle', gain: 0.05 });
      },
      hit: function () {
        tone({ freq: 240, to: 48, dur: 0.34, type: 'sawtooth', gain: 0.14 });
        noise(0.36, 0.16, 620, 0, 'lowpass', 0.7);
      },
      warp: function () {
        tone({ freq: 140, to: 1500, dur: 0.24, type: 'sine', gain: 0.07 });
        noise(0.26, 0.07, 3200, 0.02, 'highpass', 1.2);
      },
      ufo: function () {
        [330, 440, 330, 520].forEach(function (f, i) {
          tone({ freq: f, dur: 0.11, type: 'sawtooth', gain: 0.05, delay: i * 0.09 });
        });
      },
      nova: function () {
        [392, 523, 659, 784, 1046, 1319].forEach(function (f, i) {
          tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.06, delay: i * 0.055 });
        });
        noise(0.5, 0.1, 2800, 0, 'highpass', 1);
      },
      wave: function () {
        tone({ freq: 523, dur: 0.12, type: 'triangle', gain: 0.06 });
        tone({ freq: 784, dur: 0.16, type: 'triangle', gain: 0.06, delay: 0.11 });
      },
      extra: function () {
        [659, 880, 1175].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.06, delay: i * 0.08 });
        });
      },
      over: function () {
        [440, 349, 262, 175, 131].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'sawtooth', gain: 0.07, delay: i * 0.13 });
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
      '.na-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#03040c;font-family:', FONT, ';}',
      '.na-host [hidden]{display:none !important;}',
      '.na-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.na-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(62,231,255,0.16),rgba(3,4,14,0.93) 55%,rgba(3,4,14,0.985));}',
      '.na-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(14,18,44,0.97),rgba(5,6,18,0.99));',
      'border:1.5px solid rgba(62,231,255,0.4);box-shadow:0 0 38px rgba(62,231,255,0.16),0 0 76px rgba(255,86,209,0.1);}',
      '.na-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(62,231,255,0.85));}',
      '.na-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.na-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9d7ff;opacity:0.9;}',
      '.na-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f5;}',
      '.na-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b0c4d8;}',
      '.na-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.na-rules b{color:#ffd166;font-weight:700;flex:0 0 58px;}',
      '.na-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#5affc8 55%,#ffd166);box-shadow:0 6px 24px rgba(62,231,255,0.28);}',
      '.na-btn:active{transform:scale(0.965);}',
      '.na-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(62,231,255,0.36);',
      'background:rgba(62,231,255,0.08);color:#d9f6ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.na-btn2:active{transform:scale(0.97);}',
      '.na-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8398b0;}',
      '.na-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.na-stat{padding:9px 6px;border-radius:12px;background:rgba(62,231,255,0.08);border:1px solid rgba(62,231,255,0.22);}',
      '.na-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#a8bde0;}',
      '.na-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.na-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#d8f8ff;}',
      '.na-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.na-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(62,231,255,0.46);}',
      '.na-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.na-veil{padding:6px;}',
      '.na-card{padding:10px 13px 8px;border-radius:16px;}',
      '.na-ico{font-size:25px;}',
      '.na-title{font-size:18px;}',
      '.na-sub{font-size:8px;letter-spacing:1.4px;}',
      '.na-desc{display:none;}',
      '.na-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.na-rules li{margin-bottom:0;}',
      '.na-rules b{flex:0 0 46px;}',
      '.na-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.na-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.na-note{display:none;}',
      '.na-stats{gap:5px;margin-top:8px;}',
      '.na-stat{padding:5px 4px;}',
      '.na-stat span{font-size:8.5px;}',
      '.na-stat strong{font-size:15px;}',
      '.na-over-title{font-size:17px;}',
      '.na-scoreline{margin-top:4px;font-size:19px;}',
      '.na-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-na-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'na-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'na-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 2-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'na-veil');
    var startCard = el('div', 'na-card');
    startCard.appendChild(el('div', 'na-ico', '🛸'));
    startCard.appendChild(el('div', 'na-title', '네온 아스테로이드'));
    startCard.appendChild(el('div', 'na-sub', 'HYPER WAVE · 360° THRUST ARCADE'));
    startCard.appendChild(el('div', 'na-desc',
      '관성으로 미끄러지는 네온 우주선으로 거대 소행성을 부수세요. ' +
      '대 → 중 → 소 3단 분열, 난입 UFO 보스, 그리고 10연속 격파의 NOVA OVERDRIVE!'));
    var rules = el('ul', 'na-rules');
    [
      ['조이스틱', '방향 + 추진'],
      ['FIRE', '꾹 누르면 연사'],
      ['⚡ WARP', '긴급 회피'],
      ['NOVA', '10연속 → 6초 ×2'],
      ['목숨', '하트 3개']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'na-btn', '🛸 출격');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'na-note', 'WASD·화살표 회전 / ↑ 추진 / Space 발사 / Shift 워프'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 2-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'na-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'na-card');
    pauseCard.appendChild(el('div', 'na-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'na-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'na-desc', '우주가 잠시 멈췄습니다. 준비되면 이어가세요.'));
    var resumeBtn = el('button', 'na-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'na-btn2', '↺ 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'na-btn2', '← 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 2-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'na-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'na-card gm-result-card');
    overCard.appendChild(el('div', 'na-ico', '🛸'));
    var overTitle = el('div', 'na-over-title hot', 'SHIP LOST');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'na-sub', 'NEON ASTEROIDS · HYPER WAVE'));
    var overScoreLine = el('div', 'na-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'na-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['WAVE', 'wave'], ['MAX STREAK', 'streak']].forEach(function (d) {
      var st = el('div', 'na-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'na-btn', '↻ 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'na-btn2', '← 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'na-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 2-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';              /* ready | play | respawn | over */

    var score = 0;
    var bestScore = (typeof A.best === 'number' ? A.best : 0);
    var lives = MAX_LIVES;
    var wave = 1;
    var streak = 0;
    var maxStreak = 0;
    var kills = 0;
    var elapsed = 0;

    var ship = {
      x: VW / 2, y: 512, vx: 0, vy: 0, a: 0,
      thrusting: false, alive: true, invuln: 0, respawnT: 0, flame: 0
    };

    var rocks = [];
    var bullets = [];
    var ebullets = [];
    var ufo = null;
    var parts = [];
    var rings = [];
    var pops = [];

    var overdrive = 0;
    var overdriveMax = OVERDRIVE_TIME;
    var warpCd = 0;
    var fireCd = 0;
    var fireHeld = false;

    var joyId = null;
    var joyV = { x: 0, y: 0, mag: 0, active: false };
    var steerId = null;
    var steerPt = { x: 0, y: 0 };
    var firePtr = null;

    var keys = {};
    var shakeT = 0, shakeMag = 0;
    var flashT = 0, flashA = 0;
    var waveBanner = 0, waveBannerText = '';
    var novaBanner = 0;
    var bossWarn = 0;
    var streakPop = 0;

    var tGlobal = 0;
    var fpsAvg = 60, fpsAcc = 0, fpsFrames = 0;
    var lastTs = 0;
    var lastReport = -99;
    var bgCanvas = null;

    var stars = [];
    var nebulae = [];

    /* ---------------- 2-6. 이펙트 헬퍼 ---------------- */
    function spawnPart(x, y, o) {
      o = o || {};
      if (parts.length > 430) { parts.shift(); }
      parts.push({
        x: x, y: y,
        vx: o.vx == null ? 0 : o.vx,
        vy: o.vy == null ? 0 : o.vy,
        t: 0, ttl: o.ttl == null ? 0.5 : o.ttl,
        size: o.size == null ? 3 : o.size,
        color: o.color || C.cyan,
        grav: o.grav == null ? 0 : o.grav,
        drag: o.drag == null ? 0.94 : o.drag,
        shape: o.shape || 'circle',
        glow: o.glow !== false
      });
    }
    function burst(x, y, n, o) {
      o = o || {};
      for (var i = 0; i < n; i++) {
        var a = (o.angle == null ? rand(0, TAU) : o.angle + rand(-0.5, 0.5) * (o.spread == null ? 1 : o.spread));
        var sp = rand(o.speedMin == null ? 50 : o.speedMin, o.speedMax == null ? 260 : o.speedMax);
        spawnPart(x, y, {
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          ttl: rand((o.ttl || 0.55) * 0.55, (o.ttl || 0.55) * 1.4),
          size: rand((o.size || 3) * 0.5, (o.size || 3) * 1.5),
          color: o.colors ? pick(o.colors) : (o.color || C.cyan),
          grav: o.grav, drag: o.drag, shape: o.shape || 'circle'
        });
      }
    }
    function ring(x, y, r0, r1, color, ttl, width) {
      if (rings.length > 40) { rings.shift(); }
      rings.push({ x: x, y: y, r0: r0, r1: r1, t: 0, ttl: ttl || 0.5, color: color || C.cyan, w: width || 2 });
    }
    function pop(x, y, text, color, size) {
      if (pops.length > 26) { pops.shift(); }
      pops.push({ x: x, y: y, text: text, t: 0, ttl: 0.85, color: color || C.gold, size: size || 13 });
    }
    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeT = Math.max(shakeT, dur || 0.3);
    }
    function flash(a) {
      flashA = Math.max(flashA, a);
      flashT = Math.max(flashT, 0.26);
    }

    function wrap(o) {
      if (o.x < -40) { o.x += VW + 80; }
      if (o.x > VW + 40) { o.x -= VW + 80; }
      if (o.y < -40) { o.y += VH + 80; }
      if (o.y > VH + 40) { o.y -= VH + 80; }
    }
    function wrapPure(x, y) {
      var nx = x, ny = y;
      if (nx < 0) { nx += VW; }
      if (nx >= VW) { nx -= VW; }
      if (ny < 0) { ny += VH; }
      if (ny >= VH) { ny -= VH; }
      return { x: nx, y: ny };
    }

    /* ---------------- 2-7. 별 · 성운 배경 ---------------- */
    function buildBackdrop() {
      var c = document.createElement('canvas');
      c.width = VW;
      c.height = VH;
      var g = c.getContext('2d');
      var bg = g.createLinearGradient(0, 0, VW * 0.4, VH);
      bg.addColorStop(0, '#05070f');
      bg.addColorStop(0.45, '#070b1c');
      bg.addColorStop(1, '#0b0618');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      /* 성운 덩어리 3겹 */
      var nebs = [
        { x: VW * 0.16, y: VH * 0.22, r: 200, c: '62,231,255', a: 0.16 },
        { x: VW * 0.86, y: VH * 0.40, r: 180, c: '255,86,209', a: 0.13 },
        { x: VW * 0.44, y: VH * 0.80, r: 230, c: '201,167,255', a: 0.11 }
      ];
      nebulae = nebs;
      for (var i = 0; i < nebs.length; i++) {
        var n = nebs[i];
        var rg = g.createRadialGradient(n.x, n.y, 4, n.x, n.y, n.r);
        rg.addColorStop(0, 'rgba(' + n.c + ',' + n.a + ')');
        rg.addColorStop(0.55, 'rgba(' + n.c + ',' + (n.a * 0.4).toFixed(3) + ')');
        rg.addColorStop(1, 'rgba(' + n.c + ',0)');
        g.fillStyle = rg;
        g.beginPath(); g.arc(n.x, n.y, n.r, 0, TAU); g.fill();
      }

      /* 아주 옅은 네온 그리드 */
      g.strokeStyle = 'rgba(62,231,255,0.05)';
      g.lineWidth = 1;
      for (var x = 0; x <= VW; x += 40) {
        g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, VH); g.stroke();
      }
      for (var y = 0; y <= VH; y += 40) {
        g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(VW, y + 0.5); g.stroke();
      }

      /* 먼 별 고정 */
      for (var s = 0; s < 90; s++) {
        var sx = rand(0, VW), sy = rand(0, VH);
        var sr = rand(0.4, 1.1);
        g.fillStyle = 'rgba(200,232,255,' + rand(0.2, 0.6).toFixed(2) + ')';
        g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
      }
      return c;
    }

    function buildStars() {
      stars = [];
      var layers = [
        { n: 42, sp: 12, size: 1.0, a: 0.5 },
        { n: 30, sp: 26, size: 1.5, a: 0.7 },
        { n: 16, sp: 48, size: 2.1, a: 0.9 }
      ];
      for (var l = 0; l < layers.length; l++) {
        var L = layers[l];
        for (var i = 0; i < L.n; i++) {
          stars.push({
            x: rand(0, VW), y: rand(0, VH),
            sp: L.sp * rand(0.7, 1.3), size: L.size * rand(0.7, 1.2),
            a: L.a * rand(0.6, 1), layer: l
          });
        }
      }
    }

    /* ---------------- 2-8. 소행성 ---------------- */
    var ROCK_R = { 3: 42, 2: 25, 1: 13 };
    var ROCK_SCORE = { 3: 20, 2: 50, 1: 100 };

    var rockSeq = 1;

    function makeRockShape(size) {
      var n = size === 3 ? randi(10, 12) : (size === 2 ? randi(8, 10) : randi(7, 9));
      var pts = [];
      for (var i = 0; i < n; i++) {
        var a = (i / n) * TAU;
        var rr2 = ROCK_R[size] * rand(0.74, 1.06);
        pts.push({ a: a, r: rr2 });
      }
      return pts;
    }

    function spawnRock(size, x, y) {
      var r = ROCK_R[size];
      var px = (x == null) ? rand(0, VW) : x;
      var py = (y == null) ? rand(0, VH) : y;
      /* 배에서 너무 가까우면 밀어낸다 */
      var guard = 0;
      while (dist2(px, py, ship.x, ship.y) < (r + 120) * (r + 120) && guard++ < 30) {
        px = rand(0, VW); py = rand(0, VH);
      }
      var ang = rand(0, TAU);
      var sp = rand(16, 46) * (size === 1 ? 1.5 : (size === 2 ? 1.2 : 1)) * (1 + wave * 0.05);
      rocks.push({
        id: rockSeq++,
        size: size, r: r,
        x: px, y: py,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        rot: rand(0, TAU), spin: rand(-0.9, 0.9),
        shape: makeRockShape(size),
        hp: size === 3 ? 2 : 1,
        hitT: 0
      });
    }

    function spawnWave() {
      rocks.length = 0;
      ebullets.length = 0;
      ufo = null;
      var count = Math.min(9, 2 + wave);
      for (var i = 0; i < count; i++) { spawnRock(3); }
      waveBannerText = 'WAVE ' + wave;
      waveBanner = 1.9;
      if (wave % 3 === 0) {
        spawnUfo();
        bossWarn = 2.4;
      }
      SFX.wave();
    }

    function spawnUfo() {
      ufo = {
        x: VW / 2, y: 168,
        vx: rand(60, 90) * (Math.random() < 0.5 ? -1 : 1),
        hp: 12 + wave * 2, hpMax: 12 + wave * 2,
        t: 0, fireT: 1.2, hitT: 0, dead: 0
      };
    }

    function splitRock(r) {
      var next = r.size - 1;
      if (next < 1) { return; }
      var baseA = Math.atan2(r.vy, r.vx);
      for (var i = 0; i < 2; i++) {
        var a = baseA + (i === 0 ? 1 : -1) * rand(0.5, 1.15);
        var sp = rand(56, 118);
        rocks.push({
          id: rockSeq++,
          size: next, r: ROCK_R[next],
          x: r.x + Math.cos(a) * 8, y: r.y + Math.sin(a) * 8,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          rot: rand(0, TAU), spin: rand(-1.6, 1.6),
          shape: makeRockShape(next),
          hp: 1, hitT: 0
        });
      }
    }

    function mult() { return overdrive > 0 ? 2 : 1; }

    function addScore(n, x, y, label) {
      var got = Math.round(n * mult());
      score += got;
      pop(x, y, '+' + fmt(got) + (label ? ' ' + label : ''), overdrive > 0 ? C.gold : C.cyan, 13);
      if (typeof A.setBest === 'function' && score > bestScore) {
        /* 실시간 최고 기록(릴레이 자동 점수 감지용) */
        try { A.setBest(Math.round(score)); } catch (e) { }
        if (typeof A.best === 'number') { bestScore = Math.max(bestScore, A.best); }
      }
    }

    function bumpStreak(n) {
      streak += (n || 1);
      if (streak > maxStreak) { maxStreak = streak; }
      streakPop = 0.5;
      if (overdrive <= 0 && streak >= STREAK_NEED) { startOverdrive(); }
    }

    function startOverdrive() {
      overdrive = OVERDRIVE_TIME;
      overdriveMax = OVERDRIVE_TIME;
      streak = 0;
      novaBanner = 2.4;
      flash(0.45);
      shake(9, 0.5);
      ship.invuln = Math.max(ship.invuln, OVERDRIVE_TIME + 0.4);
      ring(ship.x, ship.y, 10, 260, C.gold, 0.8, 4);
      burst(ship.x, ship.y, 40, { colors: [C.gold, C.cyan, C.white], speedMin: 100, speedMax: 420, ttl: 0.9, size: 4 });
      SFX.nova();
    }

    function destroyRock(r, silent) {
      var i = rocks.indexOf(r);
      if (i < 0) { return; }
      rocks.splice(i, 1);
      kills++;
      addScore(ROCK_SCORE[r.size], r.x, r.y);
      bumpStreak(1);
      var col = r.size === 3 ? C.cyan : (r.size === 2 ? C.violet : C.gold);
      burst(r.x, r.y, r.size === 3 ? 26 : (r.size === 2 ? 18 : 12), {
        colors: [col, C.white, ROCK_EDGE[0]], speedMin: 40, speedMax: r.size === 3 ? 300 : 210,
        ttl: r.size === 3 ? 0.8 : 0.55, size: r.size === 3 ? 4 : 3
      });
      ring(r.x, r.y, r.r * 0.4, r.r * 2.1, col, 0.42, r.size === 3 ? 3 : 2);
      if (!silent) { shake(r.size === 3 ? 5 : 3, 0.22); }
      SFX.boom(r.size === 3);
      splitRock(r);
      if (r.size > 1) { SFX.split(); }
      /* 웨이브 클리어 판정 */
      if (rocks.length === 0 && !ufo) { waveClear(); }
    }

    function destroyUfo() {
      if (!ufo) { return; }
      var u = ufo;
      ufo = null;
      kills += 3;
      addScore(300, u.x, u.y, 'UFO');
      bumpStreak(3);
      burst(u.x, u.y, 44, { colors: [C.pink, C.gold, C.white, C.cyan], speedMin: 80, speedMax: 380, ttl: 1.0, size: 4.4 });
      ring(u.x, u.y, 18, 190, C.pink, 0.7, 4);
      ring(u.x, u.y, 10, 120, C.gold, 0.55, 3);
      shake(11, 0.6);
      flash(0.3);
      SFX.boom(true);
      if (lives < MAX_LIVES) {
        lives++;
        pop(u.x, u.y - 26, '+1 ♥', C.red, 16);
        SFX.extra();
      }
      if (rocks.length === 0) { waveClear(); }
    }

    function waveClear() {
      if (over) { return; }
      var bonus = 120 * wave;
      score += bonus * mult();
      pop(VW / 2, VH * 0.42, 'WAVE CLEAR +' + fmt(bonus), C.green, 17);
      waveBannerText = 'WAVE CLEAR';
      waveBanner = 1.4;
      SFX.wave();
      var self = this;
      /* 잠깐의 숨 고르기 뒤 다음 웨이브 */
      setTimeout(function () {
        if (destroyed || over || paused) { return; }
        wave++;
        spawnWave();
      }, 900);
    }

    /* ---------------- 2-9. 발사 · 워프 ---------------- */
    function shoot() {
      var hot = overdrive > 0;
      fireCd = hot ? 0.072 : 0.15;
      var n = hot ? 3 : 1;
      var spread = 0.2;
      for (var i = 0; i < n; i++) {
        var a = ship.a + (i - (n - 1) / 2) * spread;
        bullets.push({
          x: ship.x + Math.sin(a) * (SHIP_R + 6),
          y: ship.y - Math.cos(a) * (SHIP_R + 6),
          vx: Math.sin(a) * 560 + ship.vx * 0.25,
          vy: -Math.cos(a) * 560 + ship.vy * 0.25,
          ttl: hot ? 1.25 : 1.0,
          r: hot ? 5 : 3.2,
          hot: hot, hits: {}, trail: []
        });
      }
      if (hot) {
        SFX.laser(true);
      } else {
        SFX.laser(false);
      }
    }

    function hyperspace() {
      if (warpCd > 0 || !ship.alive || over) { return; }
      warpCd = WARP_CD;
      burst(ship.x, ship.y, 18, { colors: [C.cyan, C.white], speedMin: 40, speedMax: 180, ttl: 0.5, size: 3 });
      /* 가장 안전한 위치 찾기 */
      var bestP = null, bestD = -1;
      for (var i = 0; i < 26; i++) {
        var px = rand(60, VW - 60), py = rand(HUD_H + 60, VH - 130);
        var d = 9999;
        for (var k = 0; k < rocks.length; k++) {
          d = Math.min(d, dist2(px, py, rocks[k].x, rocks[k].y) - rocks[k].r * rocks[k].r);
        }
        if (ufo) { d = Math.min(d, dist2(px, py, ufo.x, ufo.y) - 2500); }
        if (d > bestD) { bestD = d; bestP = { x: px, y: py }; }
      }
      ship.x = bestP.x; ship.y = bestP.y;
      ship.vx *= 0.2; ship.vy *= 0.2;
      ship.invuln = Math.max(ship.invuln, 1.05);
      ring(ship.x, ship.y, 6, 120, C.cyan, 0.5, 3);
      burst(ship.x, ship.y, 16, { colors: [C.cyan, C.violet], speedMin: 30, speedMax: 160, ttl: 0.5, size: 3 });
      SFX.warp();
    }

    /* ---------------- 2-10. 피격 · 리스폰 · 종료 ---------------- */
    function damageShip() {
      if (over || !ship.alive) { return; }
      if (ship.invuln > 0 || overdrive > 0) { return; }
      lives--;
      streak = 0;
      overdrive = 0;
      burst(ship.x, ship.y, 34, { colors: [C.red, C.gold, C.white], speedMin: 60, speedMax: 340, ttl: 0.9, size: 4.5 });
      ring(ship.x, ship.y, 8, 170, C.red, 0.6, 4);
      shake(13, 0.7);
      flash(0.5);
      SFX.hit();
      if (lives <= 0) {
        ship.alive = false;
        gameOver();
        return;
      }
      ship.alive = false;
      ship.respawnT = RESPAWN;
      phase = 'respawn';
      pop(ship.x, ship.y - 34, '-1 ♥', C.red, 16);
    }

    function respawn() {
      ship.alive = true;
      ship.x = VW / 2; ship.y = VH * 0.58;
      ship.vx = 0; ship.vy = 0; ship.a = 0;
      ship.invuln = INVULN;
      phase = 'play';
      ring(ship.x, ship.y, 4, 96, C.cyan, 0.55, 3);
      burst(ship.x, ship.y, 18, { colors: [C.cyan, C.white], speedMin: 30, speedMax: 180, ttl: 0.6, size: 3 });
    }

    function gameOver() {
      over = true;
      phase = 'over';
      overdrive = 0;
      fireHeld = false;
      var final = Math.round(score);
      if (typeof A.setBest === 'function') { try { A.setBest(final); } catch (e) { } }
      if (typeof A.best === 'number') { bestScore = Math.max(bestScore, A.best); }
      overScoreLine.textContent = fmt(final) + '점';
      overRefs.score.textContent = fmt(final);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.wave.textContent = String(wave);
      overRefs.streak.textContent = String(maxStreak);
      overNote.textContent = '생존 ' + elapsed.toFixed(0) + '초 · 격파 ' + kills + ' · 최고 기록 ' + fmt(bestScore) + '점';
      overVeil.hidden = false;
      SFX.over();
      if (typeof A.addPlay === 'function') { try { A.addPlay(); } catch (e) { } }
      if (typeof A.addCoins === 'function') {
        try { A.addCoins(clamp(Math.round(final / 260), 3, 40), '아스테로이드'); } catch (e) { }
      }
    }

    /* ---------------- 2-11. 업데이트 ---------------- */
    function updateStars(dt) {
      var boost = overdrive > 0 ? 4.2 : 1;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.y += s.sp * dt * boost;
        if (s.y > VH + 4) { s.y = -4; s.x = rand(0, VW); }
      }
    }

    function updateParts(dt) {
      var i, p;
      for (i = parts.length - 1; i >= 0; i--) {
        p = parts[i];
        p.t += dt;
        if (p.t >= p.ttl) { parts.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.t += dt;
        if (r.t >= r.ttl) { rings.splice(i, 1); }
      }
      for (i = pops.length - 1; i >= 0; i--) {
        var q = pops[i];
        q.t += dt;
        q.y -= 34 * dt;
        if (q.t >= q.ttl) { pops.splice(i, 1); }
      }
      if (shakeT > 0) { shakeT -= dt; if (shakeT <= 0) { shakeMag = 0; } }
      if (flashT > 0) { flashT -= dt; }
      if (waveBanner > 0) { waveBanner -= dt; }
      if (novaBanner > 0) { novaBanner -= dt; }
      if (bossWarn > 0) { bossWarn -= dt; }
      if (streakPop > 0) { streakPop -= dt; }
    }

    function shipControl(dt) {
      if (!ship.alive) { return; }
      var thrust = false;
      var mag = 0;

      if (joyV.active && joyV.mag > 0.1) {
        var target = Math.atan2(joyV.x, -joyV.y);
        ship.a = angTo(ship.a, target, 1 - Math.exp(-13 * dt));
        mag = clamp((joyV.mag - 0.1) / 0.9, 0, 1);
        thrust = mag > 0.16;
      } else if (steerId !== null) {
        var dx = steerPt.x - ship.x, dy = steerPt.y - ship.y;
        var dd = Math.sqrt(dx * dx + dy * dy);
        if (dd > 14) {
          var ta = Math.atan2(dx, -dy);
          ship.a = angTo(ship.a, ta, 1 - Math.exp(-11 * dt));
          thrust = dd > 22;
          mag = clamp(dd / 150, 0.35, 1);
        }
      } else {
        var turn = 0;
        if (keys.left) { turn -= 1; }
        if (keys.right) { turn += 1; }
        ship.a += turn * SHIP_TURN * dt;
        thrust = !!keys.up;
        mag = 1;
      }

      ship.thrusting = thrust;
      if (thrust) {
        ship.vx += Math.sin(ship.a) * SHIP_ACC * mag * dt;
        ship.vy += -Math.cos(ship.a) * SHIP_ACC * mag * dt;
        ship.flame = 1;
        if (Math.random() < 0.7) {
          spawnPart(
            ship.x - Math.sin(ship.a) * (SHIP_R + 4) + rand(-2.4, 2.4),
            ship.y + Math.cos(ship.a) * (SHIP_R + 4) + rand(-2.4, 2.4),
            {
              vx: -Math.sin(ship.a) * rand(20, 90) + rand(-20, 20),
              vy: Math.cos(ship.a) * rand(20, 90) + rand(-20, 20),
              ttl: rand(0.18, 0.4), size: rand(2, 4.4),
              color: overdrive > 0 ? pick([C.gold, C.white, C.cyan]) : pick([C.cyan, '#7ff3ff', C.violet]),
              drag: 0.9
            });
        }
      } else {
        ship.flame = Math.max(0, ship.flame - dt * 5);
      }

      /* 관성 + 감쇠 */
      var damp = Math.pow(0.995, dt * 60);
      ship.vx *= damp; ship.vy *= damp;
      var sp = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
      var maxSp = SHIP_MAX * (overdrive > 0 ? 1.12 : 1);
      if (sp > maxSp) {
        ship.vx = ship.vx / sp * maxSp;
        ship.vy = ship.vy / sp * maxSp;
      }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      wrap(ship);

      /* 오버드라이브 잔불 */
      if (overdrive > 0 && Math.random() < 0.5) {
        var oa = rand(0, TAU);
        spawnPart(ship.x + Math.cos(oa) * 16, ship.y + Math.sin(oa) * 16, {
          vx: Math.cos(oa) * rand(10, 80), vy: Math.sin(oa) * 30 - 20,
          ttl: 0.4, size: rand(2, 3.6), color: pick([C.gold, C.cyan]), drag: 0.92
        });
      }
    }

    function update(dt) {
      tGlobal += dt;
      updateStars(dt);
      updateParts(dt);
      updatePopsOnly(dt);

      if (over) { return; }

      elapsed += dt;
      if (warpCd > 0) { warpCd = Math.max(0, warpCd - dt); }
      if (ship.invuln > 0) { ship.invuln = Math.max(0, ship.invuln - dt); }
      if (overdrive > 0) {
        overdrive = Math.max(0, overdrive - dt);
        if (overdrive === 0) {
          streak = 0;
          pop(ship.x, ship.y - 40, 'NOVA END', C.violet, 13);
        }
      }
      if (!ship.alive) {
        ship.respawnT -= dt;
        if (ship.respawnT <= 0 && !over) { respawn(); }
      } else {
        shipControl(dt);
      }

      /* 발사 */
      if (fireCd > 0) { fireCd = Math.max(0, fireCd - dt); }
      if ((fireHeld || keys.fire) && ship.alive && fireCd <= 0) { shoot(); }

      /* 총알 */
      var i, b;
      for (i = bullets.length - 1; i >= 0; i--) {
        b = bullets[i];
        b.ttl -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.trail.push(b.x, b.y);
        if (b.trail.length > 8) { b.trail.splice(0, 2); }
        wrap(b);
        if (b.ttl <= 0) { bullets.splice(i, 1); }
      }

      /* 소행성 */
      for (i = 0; i < rocks.length; i++) {
        var r = rocks[i];
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.rot += r.spin * dt;
        if (r.hitT > 0) { r.hitT -= dt; }
        wrap(r);
      }

      /* UFO */
      if (ufo) {
        var u = ufo;
        u.t += dt;
        u.x += u.vx * dt;
        if (u.x < 70) { u.x = 70; u.vx = Math.abs(u.vx); }
        if (u.x > VW - 70) { u.x = VW - 70; u.vx = -Math.abs(u.vx); }
        u.y = 168 + Math.sin(u.t * 1.5) * 26;
        if (u.hitT > 0) { u.hitT -= dt; }
        u.fireT -= dt;
        if (u.fireT <= 0 && ship.alive) {
          u.fireT = Math.max(0.65, 1.2 - wave * 0.04);
          var aim = Math.atan2(ship.y - u.y, ship.x - u.x);
          var shots = wave >= 6 ? 3 : 1;
          for (var s2 = 0; s2 < shots; s2++) {
            var aa = aim + (s2 - (shots - 1) / 2) * 0.24;
            ebullets.push({
              x: u.x, y: u.y + 12,
              vx: Math.cos(aa) * 190, vy: Math.sin(aa) * 190,
              ttl: 5, r: 5.4
            });
          }
          SFX.laser(false);
        }
      }

      /* 적탄 */
      for (i = ebullets.length - 1; i >= 0; i--) {
        var eb = ebullets[i];
        eb.ttl -= dt;
        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        wrap(eb);
        if (eb.ttl <= 0) { ebullets.splice(i, 1); }
      }

      /* 충돌 — 총알 vs 소행성 */
      for (i = bullets.length - 1; i >= 0; i--) {
        b = bullets[i];
        var hit = false;
        for (var k = rocks.length - 1; k >= 0; k--) {
          var rk = rocks[k];
          if (dist2(b.x, b.y, rk.x, rk.y) > (rk.r + b.r) * (rk.r + b.r)) { continue; }
          if (b.hits[rk.id]) { continue; }
          b.hits[rk.id] = 1;
          rk.hp--;
          rk.hitT = 0.16;
          if (rk.hp <= 0) { destroyRock(rk); }
          else {
            burst(b.x, b.y, 6, { colors: [C.cyan, C.white], speedMin: 40, speedMax: 150, ttl: 0.3, size: 2.4 });
            SFX.split();
          }
          if (!b.hot) { hit = true; break; }
        }
        if (!hit && ufo) {
          var uu = ufo;
          if (dist2(b.x, b.y, uu.x, uu.y) < (44 + b.r) * (44 + b.r) && !b.hits.ufo) {
            b.hits.ufo = 1;
            uu.hp--;
            uu.hitT = 0.16;
            burst(b.x, b.y, 7, { colors: [C.pink, C.white], speedMin: 50, speedMax: 170, ttl: 0.32, size: 2.6 });
            if (uu.hp <= 0) { destroyUfo(); }
            if (!b.hot) { hit = true; }
          }
        }
        if (hit) { bullets.splice(i, 1); }
      }

      /* 충돌 — 배 vs 소행성/적탄/UFO */
      if (ship.alive && ship.invuln <= 0 && overdrive <= 0) {
        for (i = 0; i < rocks.length; i++) {
          var rr2 = rocks[i];
          if (dist2(ship.x, ship.y, rr2.x, rr2.y) < (rr2.r + SHIP_R * 0.82) * (rr2.r + SHIP_R * 0.82)) {
            damageShip();
            break;
          }
        }
        if (ship.alive) {
          for (i = ebullets.length - 1; i >= 0; i--) {
            if (dist2(ship.x, ship.y, ebullets[i].x, ebullets[i].y) < (ebullets[i].r + SHIP_R * 0.8) * (ebullets[i].r + SHIP_R * 0.8)) {
              ebullets.splice(i, 1);
              damageShip();
              break;
            }
          }
        }
        if (ship.alive && ufo && dist2(ship.x, ship.y, ufo.x, ufo.y) < (44 + SHIP_R * 0.8) * (44 + SHIP_R * 0.8)) {
          damageShip();
        }
      }

      /* 실시간 최고 기록(릴레이 자동 점수) */
      if (score > lastReport + 400 && typeof A.setBest === 'function') {
        lastReport = score;
        try { A.setBest(Math.round(score)); } catch (e) { }
      }
    }

    function updatePopsOnly(dt) { /* pops 는 updateParts 에서 처리 */ }

    /* ---------------- 2-12. 그리기 ---------------- */
    function drawBackground() {
      if (bgCanvas) {
        try { ctx.drawImage(bgCanvas, 0, 0, VW, VH); } catch (e) { bgCanvas = null; }
      }
      if (!bgCanvas) {
        ctx.fillStyle = C.bg0;
        ctx.fillRect(0, 0, VW, VH);
      }
      /* 움직이는 별 */
      var streakBoost = overdrive > 0;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        ctx.globalAlpha = s.a;
        ctx.fillStyle = s.layer === 2 ? '#dff4ff' : (s.layer === 1 ? '#a9d7ff' : '#7f9dc4');
        if (streakBoost) {
          ctx.fillRect(s.x - s.size * 0.4, s.y, s.size * 0.85, Math.min(26, s.size * 7));
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size * 0.62, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawShip() {
      if (!ship.alive) { return; }
      var blink = ship.invuln > 0 && overdrive <= 0 && (Math.floor(ship.invuln * 12) % 2 === 0);
      ctx.save();
      ctx.translate(ship.x, ship.y);
      ctx.rotate(ship.a);

      /* 오버드라이브 오라 */
      if (overdrive > 0) {
        var oa = 0.28 + Math.sin(tGlobal * 10) * 0.12;
        var og = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
        og.addColorStop(0, 'rgba(255,209,102,' + oa.toFixed(2) + ')');
        og.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = og;
        ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(62,231,255,' + (0.5 + Math.sin(tGlobal * 14) * 0.25).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 24 + Math.sin(tGlobal * 8) * 2, 0, TAU); ctx.stroke();
      }

      if (blink) { ctx.globalAlpha = 0.4; }

      /* 엔진 화염 */
      if (ship.flame > 0.02) {
        var fl = ship.flame * (0.8 + Math.random() * 0.5);
        var fg = ctx.createLinearGradient(0, 10, 0, 10 + 22 * fl);
        fg.addColorStop(0, overdrive > 0 ? '#ffe9a8' : '#bff6ff');
        fg.addColorStop(0.45, overdrive > 0 ? '#ffb03a' : '#3ee7ff');
        fg.addColorStop(1, 'rgba(62,231,255,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(-5, 9);
        ctx.lineTo(0, 10 + 22 * fl);
        ctx.lineTo(5, 9);
        ctx.closePath();
        ctx.fill();
      }

      /* 본체 */
      ctx.shadowColor = overdrive > 0 ? C.gold : C.cyan;
      ctx.shadowBlur = 18;
      ctx.fillStyle = overdrive > 0 ? 'rgba(255,236,180,0.96)' : 'rgba(210,248,255,0.96)';
      ctx.beginPath();
      ctx.moveTo(0, -SHIP_R - 4);
      ctx.lineTo(SHIP_R * 0.78, SHIP_R * 0.5);
      ctx.lineTo(0, SHIP_R * 0.18);
      ctx.lineTo(-SHIP_R * 0.78, SHIP_R * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.strokeStyle = overdrive > 0 ? '#ffd166' : '#3ee7ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      /* 조종석 */
      ctx.fillStyle = overdrive > 0 ? 'rgba(255,86,209,0.9)' : 'rgba(62,231,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(0, -1.5, 3.4, 5.6, 0, 0, TAU);
      ctx.fill();

      ctx.restore();

      /* 보호막 링 */
      if (overdrive > 0 || ship.invuln > 0) {
        var col = overdrive > 0 ? C.gold : C.cyan;
        var rr3 = SHIP_R + 8 + Math.sin(tGlobal * 7) * 2;
        ctx.strokeStyle = hexA(col, overdrive > 0 ? 0.55 : 0.38);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ship.x, ship.y, rr3, 0, TAU); ctx.stroke();
      }
    }

    function drawRock(r) {
      function paint(ax, ay) {
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(r.rot);
        ctx.beginPath();
        for (var i = 0; i < r.shape.length; i++) {
          var p = r.shape[i];
          var px = Math.cos(p.a) * p.r, py = Math.sin(p.a) * p.r;
          if (i === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
        }
        ctx.closePath();
        var gx = ctx.createRadialGradient(-r.r * 0.25, -r.r * 0.3, 2, 0, 0, r.r * 1.1);
        var base = ROCK_COL[(r.size + r.id) % 3];
        if (r.hitT > 0) { base = '#ffffff'; }
        gx.addColorStop(0, hexA(base, 0.95));
        gx.addColorStop(0.62, hexA(base, 0.5));
        gx.addColorStop(1, 'rgba(10,16,34,0.5)');
        ctx.fillStyle = gx;
        ctx.fill();
        ctx.strokeStyle = r.hitT > 0 ? '#ffffff' : hexA(ROCK_EDGE[r.size % 3], 0.85);
        ctx.lineWidth = r.size === 3 ? 2.2 : 1.6;
        ctx.shadowColor = hexA(ROCK_EDGE[r.size % 3], 0.8);
        ctx.shadowBlur = r.size === 3 ? 14 : 8;
        ctx.stroke();
        ctx.shadowBlur = 0;

        /* 내부 크레이터 */
        ctx.fillStyle = 'rgba(6,10,24,0.34)';
        for (var c = 0; c < 3; c++) {
          var ca = (c / 3) * TAU + r.id;
          ctx.beginPath();
          ctx.arc(Math.cos(ca) * r.r * 0.4, Math.sin(ca) * r.r * 0.4, r.r * 0.16, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      paint(r.x, r.y);
      /* 화면 경계 wrap 보조 */
      if (r.x < r.r) { paint(r.x + VW, r.y); }
      if (r.x > VW - r.r) { paint(r.x - VW, r.y); }
      if (r.y < r.r) { paint(r.x, r.y + VH); }
      if (r.y > VH - r.r) { paint(r.x, r.y - VH); }
    }

    function drawUfo() {
      if (!ufo) { return; }
      var u = ufo;
      var hit = u.hitT > 0;
      ctx.save();
      ctx.translate(u.x, u.y);

      /* 접시 본체 */
      var g = ctx.createLinearGradient(0, -22, 0, 20);
      g.addColorStop(0, hit ? '#ffffff' : '#ff9ae4');
      g.addColorStop(0.5, hit ? '#ffffff' : '#a03a9e');
      g.addColorStop(1, '#280a36');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#ff56d1';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#ff56d1';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.ellipse(0, 6, 42, 14, 0, 0, TAU);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      /* 돔 */
      ctx.beginPath();
      ctx.ellipse(0, -4, 20, 16, 0, Math.PI, TAU);
      ctx.closePath();
      ctx.fillStyle = hit ? '#ffffff' : 'rgba(62,231,255,0.7)';
      ctx.fill(); ctx.stroke();

      /* 조명 */
      for (var i = 0; i < 5; i++) {
        var lx = -30 + i * 15;
        var on = Math.floor(tGlobal * 6 + i) % 2 === 0;
        ctx.fillStyle = on ? '#ffd166' : 'rgba(255,209,102,0.28)';
        ctx.beginPath(); ctx.arc(lx, 8, 3, 0, TAU); ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.restore();

      /* HP 바 */
      var w = 92, hpw = Math.max(0, u.hp / u.hpMax) * w;
      var bx = u.x - w / 2, by = u.y - 34;
      ctx.fillStyle = 'rgba(6,10,24,0.75)';
      rr(ctx, bx, by, w, 6, 3); ctx.fill();
      ctx.fillStyle = u.hp / u.hpMax > 0.4 ? '#ff56d1' : '#ff5468';
      rr(ctx, bx, by, hpw, 6, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(255,86,209,0.55)';
      ctx.lineWidth = 1;
      rr(ctx, bx, by, w, 6, 3); ctx.stroke();

      if (bossWarn > 0) {
        ctx.globalAlpha = 0.55 + Math.sin(tGlobal * 18) * 0.3;
        ctx.strokeStyle = '#ff56d1';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(u.x, u.y, 58 + Math.sin(tGlobal * 6) * 6, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    function drawBullets() {
      var i, b;
      for (i = 0; i < bullets.length; i++) {
        b = bullets[i];
        var col = b.hot ? (overdrive > 0 ? C.gold : C.cyan) : C.cyan;
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = b.hot ? 16 : 9;
        ctx.lineWidth = b.hot ? 4.4 : 2.6;
        ctx.beginPath();
        if (b.trail.length >= 4) {
          ctx.moveTo(b.trail[0], b.trail[1]);
          for (var k = 2; k < b.trail.length; k += 2) {
            ctx.lineTo(b.trail[k], b.trail[k + 1]);
          }
          ctx.lineTo(b.x, b.y);
        } else {
          ctx.moveTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
        if (b.hot) {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath(); ctx.arc(b.x, b.y, 2, 0, TAU); ctx.fill();
        }
      }
      for (i = 0; i < ebullets.length; i++) {
        var eb = ebullets[i];
        ctx.strokeStyle = 'rgba(255,86,209,0.9)';
        ctx.shadowColor = '#ff56d1';
        ctx.shadowBlur = 12;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(eb.x - eb.vx * 0.02, eb.y - eb.vy * 0.02);
        ctx.lineTo(eb.x, eb.y);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ffd0f4';
        ctx.beginPath(); ctx.arc(eb.x, eb.y, eb.r * 0.5, 0, TAU); ctx.fill();
      }
    }

    function drawParts() {
      var i, p;
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        var k = 1 - p.t / p.ttl;
        ctx.globalAlpha = clamp(k, 0, 1);
        ctx.fillStyle = p.color;
        if (p.glow) { ctx.shadowColor = p.color; ctx.shadowBlur = 7; }
        var sz = p.size * (0.4 + k * 0.8);
        if (p.shape === 'square') {
          ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, sz, 0, TAU); ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var t = r.t / r.ttl;
        var rad = lerp(r.r0, r.r1, easeOutCubic(t));
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.w * (1 - t * 0.6);
        ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;

      for (i = 0; i < pops.length; i++) {
        var q = pops[i];
        var qk = 1 - q.t / q.ttl;
        ctx.globalAlpha = clamp(qk, 0, 1);
        ctx.fillStyle = q.color;
        ctx.font = '800 ' + q.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = q.color;
        ctx.shadowBlur = 10;
        ctx.fillText(q.text, q.x, q.y);
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    function drawHud() {
      /* 상단 그라디언트 */
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H + 18);
      g.addColorStop(0, 'rgba(3,6,16,0.92)');
      g.addColorStop(1, 'rgba(3,6,16,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H + 18);

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';

      /* SCORE */
      ctx.font = '700 10px ' + FONT;
      ctx.fillStyle = '#7f9dc4';
      ctx.fillText('SCORE', 16, 20);
      ctx.font = '800 25px ' + FONT;
      ctx.fillStyle = overdrive > 0 ? C.gold : '#eaf9ff';
      ctx.shadowColor = overdrive > 0 ? C.gold : C.cyan;
      ctx.shadowBlur = 12;
      ctx.fillText(fmt(score), 16, 42);
      ctx.shadowBlur = 0;

      /* BEST */
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillStyle = '#6f86ad';
      ctx.fillText('BEST ' + fmt(Math.max(bestScore, score)), 16, 66);

      /* WAVE */
      ctx.textAlign = 'center';
      ctx.font = '700 10px ' + FONT;
      ctx.fillStyle = '#7f9dc4';
      ctx.fillText('WAVE', VW / 2, 18);
      ctx.font = '800 22px ' + FONT;
      ctx.fillStyle = '#d8f8ff';
      ctx.fillText(String(wave), VW / 2, 40);

      /* 하트 */
      ctx.textAlign = 'right';
      for (var i = 0; i < MAX_LIVES; i++) {
        var on = i < lives;
        var hx = VW - 16 - i * 24;
        ctx.font = '800 20px ' + FONT;
        ctx.fillStyle = on ? '#ff5468' : 'rgba(120,140,180,0.28)';
        ctx.shadowColor = on ? '#ff5468' : 'transparent';
        ctx.shadowBlur = on ? 10 : 0;
        ctx.fillText('♥', hx, 22);
      }
      ctx.shadowBlur = 0;

      /* 스트릭 pips */
      if (overdrive > 0) {
        var bw = VW - 32;
        var t = overdrive / overdriveMax;
        ctx.fillStyle = 'rgba(6,10,24,0.7)';
        rr(ctx, 16, 78, bw, 7, 3.5); ctx.fill();
        ctx.fillStyle = C.gold;
        rr(ctx, 16, 78, bw * t, 7, 3.5); ctx.fill();
        ctx.font = '800 9px ' + FONT;
        ctx.textAlign = 'right';
        ctx.fillStyle = '#ffe9a8';
        ctx.fillText('NOVA OVERDRIVE ×2 · ' + overdrive.toFixed(1) + 's', VW - 16, 71);
      } else {
        var pips = STREAK_NEED;
        var gap = 4;
        var pw = (VW - 32 - gap * (pips - 1)) / pips;
        for (var p = 0; p < pips; p++) {
          var px = 16 + p * (pw + gap);
          var filled = p < streak;
          ctx.fillStyle = filled ? (streakPop > 0 ? C.gold : C.cyan) : 'rgba(140,170,210,0.3)';
          if (filled) { ctx.shadowColor = C.cyan; ctx.shadowBlur = 8; }
          rr(ctx, px, 80, pw, 6, 3);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.font = '700 9px ' + FONT;
        ctx.textAlign = 'right';
        ctx.fillStyle = streak > 0 ? '#8fe9ff' : '#5d7699';
        ctx.fillText(streak + '/' + STREAK_NEED + ' NOVA', VW - 16, 72);
      }
    }

    function drawControls() {
      ctx.save();
      /* 조이스틱 */
      ctx.globalAlpha = joyV.active ? 0.95 : 0.62;
      var jg = ctx.createRadialGradient(JS.x, JS.y, 6, JS.x, JS.y, JS.r);
      jg.addColorStop(0, 'rgba(62,231,255,0.16)');
      jg.addColorStop(1, 'rgba(10,20,40,0.55)');
      ctx.fillStyle = jg;
      ctx.beginPath(); ctx.arc(JS.x, JS.y, JS.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(62,231,255,0.48)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(JS.x, JS.y, JS.r, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(62,231,255,0.18)';
      ctx.beginPath(); ctx.arc(JS.x, JS.y, JS.r * 0.55, 0, TAU); ctx.stroke();

      var kx = JS.x + joyV.x * JS.r * 0.72;
      var ky = JS.y + joyV.y * JS.r * 0.72;
      var kg = ctx.createRadialGradient(kx, ky, 2, kx, ky, JS.knob);
      kg.addColorStop(0, 'rgba(220,250,255,0.95)');
      kg.addColorStop(1, 'rgba(62,231,255,0.35)');
      ctx.fillStyle = kg;
      ctx.shadowColor = C.cyan;
      ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(kx, ky, JS.knob * (joyV.active ? 1 : 0.86), 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      /* FIRE */
      var fOn = fireHeld || keys.fire;
      var fg2 = ctx.createRadialGradient(FB.x, FB.y - 8, 6, FB.x, FB.y, FB.r);
      fg2.addColorStop(0, fOn ? 'rgba(255,232,160,0.95)' : 'rgba(62,231,255,0.3)');
      fg2.addColorStop(0.7, fOn ? 'rgba(255,150,60,0.8)' : 'rgba(24,64,120,0.6)');
      fg2.addColorStop(1, 'rgba(8,18,38,0.85)');
      ctx.fillStyle = fg2;
      ctx.beginPath(); ctx.arc(FB.x, FB.y, FB.r * (fOn ? 0.94 : 1), 0, TAU); ctx.fill();
      ctx.strokeStyle = fOn ? 'rgba(255,209,102,0.95)' : 'rgba(62,231,255,0.55)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(FB.x, FB.y, FB.r * (fOn ? 0.94 : 1), 0, TAU); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 17px ' + FONT;
      ctx.fillStyle = fOn ? '#3a1a00' : '#dff6ff';
      ctx.fillText('FIRE', FB.x, FB.y + 1);
      ctx.font = '700 9px ' + FONT;
      ctx.fillStyle = fOn ? 'rgba(58,26,0,0.7)' : 'rgba(180,220,255,0.6)';
      ctx.fillText('HOLD', FB.x, FB.y + 19);

      /* HYPERSPACE */
      var wReady = warpCd <= 0;
      ctx.globalAlpha = wReady ? 0.92 : 0.5;
      ctx.fillStyle = wReady ? 'rgba(201,167,255,0.22)' : 'rgba(40,40,70,0.5)';
      ctx.beginPath(); ctx.arc(WB.x, WB.y, WB.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = wReady ? 'rgba(201,167,255,0.9)' : 'rgba(120,120,160,0.5)';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(WB.x, WB.y, WB.r, 0, TAU); ctx.stroke();
      if (!wReady) {
        ctx.strokeStyle = 'rgba(62,231,255,0.85)';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(WB.x, WB.y, WB.r - 2, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - warpCd / WARP_CD));
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 20px ' + FONT;
      ctx.fillStyle = wReady ? '#efe6ff' : 'rgba(200,200,230,0.6)';
      ctx.fillText('⚡', WB.x, WB.y - 3);
      ctx.font = '800 8.5px ' + FONT;
      ctx.fillText(wReady ? 'WARP' : Math.ceil(warpCd) + 's', WB.x, WB.y + 17);
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    function drawBanners() {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (waveBanner > 0) {
        var a2 = clamp(Math.min(waveBanner / 0.4, (1.9 - waveBanner) / 0.35), 0, 1);
        ctx.globalAlpha = a2;
        ctx.font = '900 40px ' + FONT;
        ctx.fillStyle = 'rgba(216,248,255,0.95)';
        ctx.shadowColor = C.cyan;
        ctx.shadowBlur = 26;
        ctx.fillText(waveBannerText, VW / 2, VH * 0.36);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }

      if (novaBanner > 0) {
        var na = clamp(Math.min(novaBanner / 0.35, (2.4 - novaBanner) / 0.35), 0, 1);
        ctx.globalAlpha = na;
        var pulse = 1 + Math.sin(tGlobal * 16) * 0.03;
        ctx.save();
        ctx.translate(VW / 2, VH * 0.46);
        ctx.scale(pulse, pulse);
        ctx.font = '900 27px ' + FONT;
        ctx.fillStyle = C.gold;
        ctx.shadowColor = C.gold;
        ctx.shadowBlur = 24;
        ctx.fillText('NOVA OVERDRIVE', 0, 0);
        ctx.font = '800 12px ' + FONT;
        ctx.fillStyle = '#ffeebc';
        ctx.shadowBlur = 12;
        ctx.fillText('×2 SCORE · PIERCE BEAM · SHIELD', 0, 24);
        ctx.restore();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }

      if (bossWarn > 0 && ufo) {
        var ba = 0.5 + Math.sin(tGlobal * 12) * 0.35;
        ctx.globalAlpha = clamp(ba, 0, 1);
        ctx.font = '900 15px ' + FONT;
        ctx.fillStyle = C.pink;
        ctx.shadowColor = C.pink;
        ctx.shadowBlur = 14;
        ctx.fillText('⚠ UFO INBOUND', VW / 2, HUD_H + 26);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }

      if (phase === 'respawn' && !over) {
        ctx.globalAlpha = 0.8;
        ctx.font = '800 13px ' + FONT;
        ctx.fillStyle = '#ff9fb0';
        ctx.fillText('리스폰 준비…', VW / 2, VH * 0.5);
        ctx.globalAlpha = 1;
      }
    }

    function draw() {
      var sh = shakeT > 0 ? { x: rand(-1, 1) * shakeMag * (shakeT / 0.35), y: rand(-1, 1) * shakeMag * (shakeT / 0.35) } : { x: 0, y: 0 };
      ctx.save();
      ctx.translate(sh.x, sh.y);
      drawBackground();

      var i;
      for (i = 0; i < rocks.length; i++) { drawRock(rocks[i]); }
      drawUfo();
      drawBullets();
      drawShip();
      drawParts();

      ctx.restore();

      drawHud();
      drawControls();
      drawBanners();

      if (flashT > 0) {
        ctx.globalAlpha = clamp(flashT / 0.26, 0, 1) * flashA;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, VW, VH);
        ctx.globalAlpha = 1;
      }
    }

    /* ---------------- 2-13. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return {
        x: ((clientX - r.left) / Math.max(1, r.width)) * VW,
        y: ((clientY - r.top) / Math.max(1, r.height)) * VH
      };
    }

    function onPointerDown(e) {
      if (destroyed) { return; }
      SFX.unlock();
      if (!started || paused || over) { return; }
      var v = toVirtual(e.clientX, e.clientY);
      try { e.preventDefault(); } catch (err) { }

      if (dist2(v.x, v.y, JS.x, JS.y) < (JS.r * 1.35) * (JS.r * 1.35) && joyId === null) {
        joyId = e.pointerId;
        joyV.active = true;
        updateJoy(v);
        return;
      }
      if (dist2(v.x, v.y, FB.x, FB.y) < (FB.r * 1.22) * (FB.r * 1.22) && firePtr === null) {
        firePtr = e.pointerId;
        fireHeld = true;
        return;
      }
      if (dist2(v.x, v.y, WB.x, WB.y) < (WB.r * 1.3) * (WB.r * 1.3)) {
        hyperspace();
        return;
      }
      /* 화면 드래그 조향 */
      if (steerId === null) {
        steerId = e.pointerId;
        steerPt.x = v.x; steerPt.y = v.y;
      }
    }

    function updateJoy(v) {
      var dx = v.x - JS.x, dy = v.y - JS.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      var max = JS.r;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; len = max; }
      joyV.x = dx / max;
      joyV.y = dy / max;
      joyV.mag = len / max;
    }

    function onPointerMove(e) {
      if (destroyed) { return; }
      if (e.pointerId === joyId) {
        updateJoy(toVirtual(e.clientX, e.clientY));
        try { e.preventDefault(); } catch (err) { }
      } else if (e.pointerId === steerId) {
        var v = toVirtual(e.clientX, e.clientY);
        steerPt.x = v.x; steerPt.y = v.y;
      }
    }

    function onPointerUp(e) {
      if (destroyed) { return; }
      if (e.pointerId === joyId) {
        joyId = null;
        joyV.active = false; joyV.mag = 0; joyV.x = 0; joyV.y = 0;
      } else if (e.pointerId === firePtr) {
        firePtr = null;
        fireHeld = false;
      } else if (e.pointerId === steerId) {
        steerId = null;
      }
    }

    function onKeyDown(e) {
      if (destroyed || paused) { return; }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; }
      if (k === 'ArrowUp' || k === 'w' || k === 'W') { keys.up = true; }
      if (k === 'ArrowDown' || k === 's' || k === 'S') { /* 브레이크 */ }
      if (k === ' ' || k === 'Spacebar') { keys.fire = true; if (e.preventDefault) { e.preventDefault(); } }
      if (k === 'Shift') { hyperspace(); }
      if (k === 'Escape') { setPaused(true); }
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
        if (e.preventDefault) { e.preventDefault(); }
      }
    }
    function onKeyUp(e) {
      if (destroyed) { return; }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = false; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = false; }
      if (k === 'ArrowUp' || k === 'w' || k === 'W') { keys.up = false; }
      if (k === ' ' || k === 'Spacebar') { keys.fire = false; }
    }

    function onVisibility() {
      if (document.hidden && started && !over) { setPaused(true); }
    }

    /* ---------------- 2-14. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) {
        lastTs = 0;
        fireHeld = false; firePtr = null;
        joyId = null; joyV.active = false; joyV.mag = 0; joyV.x = 0; joyV.y = 0;
        steerId = null;
      }
    }

    function startRun() {
      score = 0; lives = MAX_LIVES; wave = 1; streak = 0; maxStreak = 0; kills = 0;
      elapsed = 0; overdrive = 0; warpCd = 0; fireCd = 0; lastReport = -99;
      over = false; phase = 'play';
      ship.x = VW / 2; ship.y = VH * 0.58; ship.vx = 0; ship.vy = 0; ship.a = 0;
      ship.alive = true; ship.invuln = 1.2; ship.respawnT = 0; ship.flame = 0;
      bullets.length = 0; ebullets.length = 0; parts.length = 0; rings.length = 0; pops.length = 0;
      ufo = null;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      paused = false;
      started = true;
      spawnWave();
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
      window.removeEventListener('keyup', onKeyUp);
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
      rocks.length = 0; bullets.length = 0; ebullets.length = 0;
      parts.length = 0; rings.length = 0; pops.length = 0; stars.length = 0;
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

    var loop = function (ts) {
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
    };

    /* ---------------- 2-15. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui();
      startRun();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () {
      SFX.ui(); setPaused(false); startRun();
    });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }
    if (typeof A.best === 'number') { bestScore = A.best; }

    bgCanvas = buildBackdrop();
    buildStars();
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 2-16. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, score: Math.round(score), best: Math.round(bestScore),
          lives: lives, wave: wave, streak: streak, maxStreak: maxStreak,
          overdrive: Math.round(overdrive * 100) / 100, over: over,
          rocks: rocks.length, ufo: ufo ? ufo.hp : 0, bullets: bullets.length,
          fps: Math.round(fpsAvg * 10) / 10, started: started, paused: paused,
          ship: { x: Math.round(ship.x), y: Math.round(ship.y), alive: ship.alive, invuln: Math.round(ship.invuln * 100) / 100 },
          warp: Math.round(warpCd * 100) / 100, kills: kills
        };
      },
      __qaStart: function () { startRun(); return this.__qa(); },
      __qaKill: function (n) {
        for (var i = 0; i < (n || 1); i++) {
          if (!rocks.length) { spawnRock(3); }
          destroyRock(rocks[0], true);
        }
        return this.__qa();
      },
      __qaNova: function () { startOverdrive(); return this.__qa(); },
      __qaBoss: function () { if (!ufo) { spawnUfo(); } return this.__qa(); },
      __qaKillBoss: function () { destroyUfo(); return this.__qa(); },
      __qaHurt: function () { ship.invuln = 0; overdrive = 0; damageShip(); return this.__qa(); },
      __qaOver: function () { lives = 0; ship.alive = false; overdrive = 0; gameOver(); return this.__qa(); },
      __qaFire: function () { shoot(); return this.__qa(); },
      __qaWarp: function () { warpCd = 0; hyperspace(); return this.__qa(); },
      __qaWave: function () { rocks.length = 0; if (ufo) { ufo = null; } waveClear(); return this.__qa(); },
      __qaSetShip: function (x, y, a) {
        ship.x = x == null ? ship.x : x;
        ship.y = y == null ? ship.y : y;
        ship.a = a == null ? ship.a : a;
        return this.__qa();
      }
    };
    return inst;
  }

  /* ==========================================================================
   * 3. 포털 등록 · 카드 프리뷰
   * ========================================================================== */
  GL.register({
    id: 'neon-asteroids',
    title: '네온 아스테로이드: 하이퍼 웨이브',
    name: '네온 아스테로이드: 하이퍼 웨이브',
    icon: '\uD83D\uDEF8',
    genre: 'action',
    isNew: false,
    create: create,
    desc: '관성으로 미끄러지는 360도 네온 우주선으로 거대 소행성을 대 → 중 → 소 3단으로 분열시키는 아케이드 슈터! 좌측 가상 조이스틱(방향 + 추진)과 화면 드래그 조향, 우측 대형 FIRE(꾹 누르면 연사)·⚡ HYPERSPACE(긴급 워프) 버튼, 그리고 WASD/화살표 + Space + Shift 키를 모두 지원합니다. 매 3웨이브마다 난입하는 UFO 보스, 하트 3개와 2초 무적 리스폰, 그리고 10연속 격파에서 터지는 ⚡ NOVA OVERDRIVE(6초 관통 3갈래 플라즈마 빔 + 무적 실드 + 점수 ×2)!',
    accents: ['#3ee7ff', '#ffd166'],
    keywords: '슈터 슈팅 아케이드 소행성 아스테로이드 우주선 관성 추진 조이스틱 웨이브 UFO 보스 피버 노바 오버드라이브 4인 동시대전 릴레이 asteroids shooter wave nova',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#05070f');
      bg.addColorStop(0.5, '#080e22');
      bg.addColorStop(1, '#0b0618');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      /* 별 */
      for (var s = 0; s < 26; s++) {
        var sx = ((s * 97 + t * 18 * (1 + (s % 3))) % (w + 20)) - 10;
        var sy = (s * 61 + t * 26 * (1 + (s % 2))) % h;
        c2.fillStyle = 'rgba(200,232,255,' + (0.25 + (s % 5) * 0.12).toFixed(2) + ')';
        c2.fillRect(sx, sy, 1.6, 1.6 + (s % 3));
      }

      /* 소행성 */
      for (var i = 0; i < 4; i++) {
        var cx = w * (0.18 + i * 0.22) + Math.sin(t * 0.7 + i) * 10;
        var cy = h * (0.22 + (i % 2) * 0.16) + Math.cos(t * 0.5 + i) * 12;
        var rr2 = w * (0.055 + (i % 3) * 0.018);
        c2.beginPath();
        for (var k = 0; k < 9; k++) {
          var a = (k / 9) * Math.PI * 2 + t * 0.2 * (i % 2 ? 1 : -1);
          var rad = rr2 * (0.78 + ((k * 37 + i * 13) % 10) * 0.026);
          var px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
          if (k === 0) { c2.moveTo(px, py); } else { c2.lineTo(px, py); }
        }
        c2.closePath();
        c2.fillStyle = 'rgba(150,175,215,0.42)';
        c2.fill();
        c2.strokeStyle = 'rgba(217,236,255,0.75)';
        c2.lineWidth = 1.4;
        c2.stroke();
      }

      /* 우주선 */
      var shx = w * 0.5, shy = h * 0.62 + Math.sin(t * 1.6) * 4;
      c2.save();
      c2.translate(shx, shy);
      c2.rotate(0.35 + Math.sin(t * 0.9) * 0.18);
      c2.shadowColor = '#3ee7ff';
      c2.shadowBlur = 14;
      c2.fillStyle = 'rgba(214,249,255,0.97)';
      c2.beginPath();
      var sr = Math.min(w, h) * 0.05;
      c2.moveTo(0, -sr * 1.25);
      c2.lineTo(sr * 0.8, sr * 0.55);
      c2.lineTo(0, sr * 0.2);
      c2.lineTo(-sr * 0.8, sr * 0.55);
      c2.closePath();
      c2.fill();
      c2.strokeStyle = '#3ee7ff';
      c2.lineWidth = 1.6;
      c2.stroke();
      /* 화염 */
      var fl = 0.7 + Math.sin(t * 18) * 0.3;
      var fg = c2.createLinearGradient(0, sr * 0.5, 0, sr * 2 * fl);
      fg.addColorStop(0, 'rgba(190,246,255,0.9)');
      fg.addColorStop(1, 'rgba(62,231,255,0)');
      c2.fillStyle = fg;
      c2.beginPath();
      c2.moveTo(-sr * 0.3, sr * 0.5);
      c2.lineTo(0, sr * 1.9 * fl);
      c2.lineTo(sr * 0.3, sr * 0.5);
      c2.closePath();
      c2.fill();
      c2.restore();

      /* 레이저 */
      c2.strokeStyle = 'rgba(62,231,255,0.85)';
      c2.lineWidth = 2;
      c2.shadowColor = '#3ee7ff';
      c2.shadowBlur = 10;
      var lx = shx + Math.sin(0.35) * Math.min(w, h) * 0.16;
      var ly = shy - Math.cos(0.35) * Math.min(w, h) * 0.16;
      c2.beginPath();
      c2.moveTo(lx, ly);
      c2.lineTo(lx + Math.sin(0.35) * 46, ly - Math.cos(0.35) * 46);
      c2.stroke();
      c2.shadowBlur = 0;

      /* 조이스틱 · FIRE */
      c2.strokeStyle = 'rgba(62,231,255,0.5)';
      c2.lineWidth = 1.6;
      c2.beginPath(); c2.arc(w * 0.2, h * 0.86, Math.min(w, h) * 0.1, 0, Math.PI * 2); c2.stroke();
      c2.fillStyle = 'rgba(214,249,255,0.75)';
      c2.beginPath(); c2.arc(w * 0.2 + Math.sin(t) * 4, h * 0.86 - 5, Math.min(w, h) * 0.045, 0, Math.PI * 2); c2.fill();
      var fgr = c2.createRadialGradient(w * 0.8, h * 0.86, 2, w * 0.8, h * 0.86, Math.min(w, h) * 0.095);
      fgr.addColorStop(0, 'rgba(255,209,102,0.6)');
      fgr.addColorStop(1, 'rgba(20,60,110,0.5)');
      c2.fillStyle = fgr;
      c2.beginPath(); c2.arc(w * 0.8, h * 0.86, Math.min(w, h) * 0.095, 0, Math.PI * 2); c2.fill();
      c2.strokeStyle = 'rgba(255,209,102,0.8)';
      c2.beginPath(); c2.arc(w * 0.8, h * 0.86, Math.min(w, h) * 0.095, 0, Math.PI * 2); c2.stroke();
    }
  });
})();
