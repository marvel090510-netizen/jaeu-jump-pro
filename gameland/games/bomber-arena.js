/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON BOMBER ARENA — MAZE BLAST  (id: bomber-arena)
 * ----------------------------------------------------------------------------
 *  v4.6 신작 1호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  보드        : 11 x 9 네온 미로 (고정 네온 기둥 + 파괴 가능 블록)
 *
 *  조작
 *    · 화면 D-PAD (상하좌우)         · 보드 위 스와이프
 *    · 키보드 방향키 / WASD          · Space 또는 BOMB 버튼으로 폭탄 설치
 *
 *  시스템
 *    · 폭탄 → 십자 네온 폭발, 블록 파괴, 폭탄이 폭탄을 맞으면 즉시 유폭(연쇄)
 *    · 블록 파괴 시 파워업 드롭 : FIRE+1 / BOMB+1 / SPEED
 *    · 적 처치 콤보 3킬 → CHAIN BLAST FEVER 8초 (관통 슈퍼 폭탄 + 점수 ×2)
 *    · 모든 적 처치 → 출구 게이트 개방 → 게이트 진입 시 스테이지 클리어
 *    · 하트 3개. 적이나 폭발에 닿으면 1개 감소, 0이면 결과 카드.
 *
 *  연출
 *    · 폭발 시 화면 흔들림 + 파티클 + 플래시, 폭탄 점화 스파크,
 *      네온 블록 파편, 픽업 회전 링, 게이트 워프, WebAudio 신스 사운드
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

  var COLS = 11;
  var ROWS = 9;
  var CELL = 40;

  var BOARD = { x: 20, y: 142, w: COLS * CELL, h: ROWS * CELL };
  var FEVER_BAR = { x: 20, y: 510, w: 440, h: 12 };

  var BTN_UP = { x: 64, y: 566, w: 78, h: 62 };
  var BTN_LEFT = { x: 8, y: 632, w: 78, h: 62 };
  var BTN_RIGHT = { x: 120, y: 632, w: 78, h: 62 };
  var BTN_DOWN = { x: 64, y: 698, w: 78, h: 62 };
  var BTN_BOMB = { x: 344, y: 668, r: 84 };

  var BOMB_FUSE = 2.15;      /* 폭탄 점화 시간(초) */
  var FLAME_LIFE = 0.46;     /* 폭발 지속 */
  var FEVER_TIME = 8.0;      /* CHAIN BLAST FEVER */
  var FEVER_KILLS = 3;       /* 콤보 3킬로 피버 */
  var CHAIN_WINDOW = 2.6;    /* 콤보 유지 시간 */
  var STAGE_CLEAR_BONUS = 500;

  var GATE_R = 7;            /* 출구 게이트 위치 */
  var GATE_C = 9;
  var SPAWN_R = 1;
  var SPAWN_C = 1;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#b8f7ff',
    pink: '#ff4fd8',
    violet: '#a98bff',
    gold: '#ffd45c',
    lime: '#8dffc0',
    red: '#ff5470',
    orange: '#ff9a3c',
    ink: '#05060f',
    ink2: '#0a0d1e',
    wall: '#1b2140',
    wall2: '#2a3360',
    block: '#4a1f63',
    block2: '#7a2f9c',
    white: '#eef9ff'
  };

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndInt(a, b) { return Math.floor(rnd(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* 결정적 난수 — 스테이지 배치가 매번 같게 */
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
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

  function cellX(c) { return BOARD.x + c * CELL + CELL / 2; }
  function cellY(r) { return BOARD.y + r * CELL + CELL / 2; }
  function inBox(p, b) {
    if (b.r) {
      var dx = p.x - b.x, dy = p.y - b.y;
      return dx * dx + dy * dy <= b.r * b.r;
    }
    return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
  }
  function inBoard(p) {
    return p.x >= BOARD.x && p.x <= BOARD.x + BOARD.w &&
      p.y >= BOARD.y && p.y <= BOARD.y + BOARD.h;
  }

  /* ==========================================================================
   * 2. 사운드 (WebAudio 신스)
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
          master.gain.value = 0.4;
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
      var len = Math.floor(c.sampleRate * 0.8);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.7);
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
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) {
        o.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.12), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
    }
    function burst(dur, vol, freq, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(freq || 1200, t0);
      f.frequency.exponentialRampToValueAtTime(180, t0 + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.24), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.04);
    }

    return {
      unlock: function () { ac(); },
      step: function () { tone(190, 0.055, 'square', 0.035, 150); },
      place: function () { tone(520, 0.09, 'triangle', 0.1, 300); },
      boom: function () { burst(0.5, 0.3, 1600); tone(96, 0.42, 'sine', 0.2, 34); },
      chain: function () { burst(0.34, 0.2, 2600); tone(140, 0.3, 'sawtooth', 0.14, 50, 0.04); },
      pickup: function () {
        tone(660, 0.09, 'triangle', 0.1, 880);
        tone(990, 0.12, 'triangle', 0.09, 1320, 0.07);
      },
      hit: function () { tone(300, 0.28, 'sawtooth', 0.18, 70); burst(0.24, 0.16, 900); },
      clear: function () {
        var n = [523, 659, 784, 1046];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.24, 'triangle', 0.13, null, i * 0.1); }
      },
      fever: function () {
        var n = [392, 523, 659, 784, 1046, 1318];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.2, 'square', 0.08, null, i * 0.06); }
        burst(0.5, 0.16, 3200);
      },
      over: function () {
        var n = [330, 262, 196, 131];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.34, 'sine', 0.14, null, i * 0.16); }
      },
      gate: function () { tone(440, 0.3, 'sine', 0.11, 1320); tone(880, 0.3, 'triangle', 0.07, 1760, 0.08); },
      ui: function () { tone(420, 0.06, 'square', 0.05, 620); }
    };
  }

  /* ==========================================================================
   * 3. 스테이지 정의
   * ========================================================================== */
  var STAGE_DEFS = [
    { name: '네온 연습장', enemies: 2, density: 0.40, ai: 0.30, power: 1 },
    { name: '전력 회랑', enemies: 2, density: 0.46, ai: 0.36, power: 1 },
    { name: '폭파의 시작', enemies: 3, density: 0.50, ai: 0.42, power: 1 },
    { name: '네온 미궁', enemies: 3, density: 0.54, ai: 0.48, power: 2 },
    { name: '체인 아레나', enemies: 4, density: 0.57, ai: 0.54, power: 2 },
    { name: '고압 지대', enemies: 4, density: 0.60, ai: 0.60, power: 2 },
    { name: '봄버 트랩', enemies: 5, density: 0.62, ai: 0.66, power: 2 },
    { name: '네온 코어', enemies: 5, density: 0.64, ai: 0.73, power: 3 },
    { name: '최종 폭파전', enemies: 6, density: 0.66, ai: 0.82, power: 3 },
    { name: '과열 반응로', enemies: 6, density: 0.68, ai: 0.86, power: 3 },
    { name: '봄버 캐논', enemies: 7, density: 0.69, ai: 0.88, power: 3 },
    { name: '네온 크레이터', enemies: 7, density: 0.70, ai: 0.90, power: 4 },
    { name: '연쇄 폭심', enemies: 7, density: 0.71, ai: 0.92, power: 4 },
    { name: '철벽 미궁', enemies: 8, density: 0.72, ai: 0.94, power: 4 },
    { name: '폭풍의 심장', enemies: 8, density: 0.73, ai: 0.96, power: 4 },
    { name: '과부하 지대', enemies: 8, density: 0.74, ai: 0.98, power: 4 },
    { name: '봄버 오버드라이브', enemies: 9, density: 0.75, ai: 1.00, power: 4 },
    { name: '최후의 폭파전', enemies: 9, density: 0.76, ai: 1.05, power: 4 },
    { name: '네온 아마겟돈', enemies: 10, density: 0.78, ai: 1.10, power: 4 },
    { name: '오버로드 코어', enemies: 11, density: 0.80, ai: 1.15, power: 5 }
  ];

  /* ==========================================================================
   * 4. 프리뷰 (허브 카드)
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#100a26');
    g.addColorStop(1, '#05060f');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    var n = 7;
    var cell = Math.min(w / (n + 1), h / (n + 1));
    var ox = (w - cell * n) / 2;
    var oy = (h - cell * n) / 2;

    c2.fillStyle = 'rgba(77,232,255,0.06)';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        roundRect(c2, ox + c * cell + 1, oy + r * cell + 1, cell - 2, cell - 2, cell * 0.18);
        c2.fill();
      }
    }

    /* 고정 기둥 */
    for (var r2 = 0; r2 < n; r2 += 2) {
      for (var c2e = 0; c2e < n; c2e += 2) {
        c2.fillStyle = '#232b52';
        roundRect(c2, ox + c2e * cell + 1.5, oy + r2 * cell + 1.5, cell - 3, cell - 3, cell * 0.2);
        c2.fill();
        c2.strokeStyle = 'rgba(77,232,255,0.35)';
        c2.lineWidth = 1;
        c2.stroke();
      }
    }
    /* 파괴 블록 */
    var blocks = [[1, 2], [3, 4], [5, 2], [2, 5], [4, 1]];
    for (var i = 0; i < blocks.length; i++) {
      var br = blocks[i][0], bc = blocks[i][1];
      c2.fillStyle = '#5c2478';
      roundRect(c2, ox + bc * cell + 2, oy + br * cell + 2, cell - 4, cell - 4, cell * 0.2);
      c2.fill();
      c2.strokeStyle = 'rgba(255,79,216,0.45)';
      c2.lineWidth = 1;
      c2.stroke();
    }

    /* 십자 폭발 */
    var cx = ox + 3.5 * cell;
    var cy = oy + 3.5 * cell;
    var pulse = 0.55 + Math.sin(t * 6) * 0.25;
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    c2.fillStyle = 'rgba(255,154,60,' + (0.32 * pulse) + ')';
    c2.fillRect(cx - cell * 1.6, cy - cell * 0.3, cell * 3.2, cell * 0.6);
    c2.fillRect(cx - cell * 0.3, cy - cell * 1.6, cell * 0.6, cell * 3.2);
    c2.fillStyle = 'rgba(255,255,255,' + (0.55 * pulse) + ')';
    c2.fillRect(cx - cell * 0.75, cy - cell * 0.14, cell * 1.5, cell * 0.28);
    c2.fillRect(cx - cell * 0.14, cy - cell * 0.75, cell * 0.28, cell * 1.5);
    c2.restore();

    /* 폭탄 */
    c2.save();
    c2.shadowColor = 'rgba(255,79,216,0.9)';
    c2.shadowBlur = cell * 0.9;
    c2.fillStyle = '#160a24';
    c2.beginPath();
    c2.arc(ox + 1.5 * cell, oy + 3.5 * cell, cell * 0.3, 0, TAU);
    c2.fill();
    c2.strokeStyle = '#ff4fd8';
    c2.lineWidth = Math.max(1, cell * 0.06);
    c2.stroke();
    c2.restore();

    /* 플레이어 봇 */
    c2.save();
    c2.shadowColor = 'rgba(77,232,255,0.95)';
    c2.shadowBlur = cell;
    c2.fillStyle = '#9ef7ff';
    roundRect(c2, cx - cell * 0.28, cy + cell * 0.9 - cell * 0.28, cell * 0.56, cell * 0.56, cell * 0.16);
    c2.fill();
    c2.fillStyle = '#0a2b3a';
    c2.fillRect(cx - cell * 0.17, cy + cell * 0.9 - cell * 0.1, cell * 0.34, cell * 0.1);
    c2.restore();

    c2.fillStyle = 'rgba(255,212,92,0.9)';
    c2.font = '700 ' + Math.round(cell * 0.34) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('BOMB!', w / 2, oy + cell * 6.85);
  }

  /* ==========================================================================
   * 5. create()
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 5-1. 스타일 ---------------- */
    var CSS = [
      '.nba-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060f;font-family:', FONT, ';}',
      '.nba-host [hidden]{display:none !important;}',
      '.nba-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nba-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:16px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.14),',
      'rgba(5,6,15,0.9) 55%,rgba(5,6,15,0.97));}',
      '.nba-card{width:min(432px,100%);max-height:96%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(24,13,44,0.97),rgba(7,7,18,0.98));',
      'border:1.5px solid rgba(255,79,216,0.5);box-shadow:0 0 34px rgba(255,79,216,0.18),0 0 70px rgba(77,232,255,0.12);}',
      '.nba-ico{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(255,154,60,0.7));}',
      '.nba-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
      'background:linear-gradient(90deg,#ff9a3c,#ff4fd8,#a98bff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nba-sub{margin-top:5px;font-size:10.5px;letter-spacing:2.2px;color:#ffc2ec;opacity:0.85;}',
      '.nba-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#cfd6ee;}',
      '.nba-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;font-size:12.5px;line-height:1.72;color:#aeb9d8;}',
      '.nba-rules li{display:flex;gap:8px;margin-bottom:3px;}',
      '.nba-rules b{color:#ff9a3c;font-weight:700;flex:0 0 auto;}',
      '.nba-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:14px 18px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#180a12;cursor:pointer;',
      'background:linear-gradient(90deg,#ff9a3c,#ff4fd8 55%,#a98bff);box-shadow:0 6px 24px rgba(255,79,216,0.3);}',
      '.nba-btn:active{transform:scale(0.965);}',
      '.nba-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;border:1px solid rgba(255,79,216,0.45);',
      'background:rgba(255,79,216,0.08);color:#ffd8f3;font-size:14px;font-weight:700;cursor:pointer;}',
      '.nba-btn2:active{transform:scale(0.97);}',
      '.nba-note{margin-top:10px;font-size:11px;line-height:1.6;color:#8b8fae;}',
      '.nba-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
      '.nba-stat{padding:10px 8px;border-radius:12px;background:rgba(255,79,216,0.07);border:1px solid rgba(255,79,216,0.18);}',
      '.nba-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#e2b4d5;}',
      '.nba-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nba-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;color:#ffe08a;}',
      '.nba-over-title.fever{background:linear-gradient(90deg,#ffd45c,#fff3b0,#ffd45c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;text-shadow:0 0 22px rgba(255,212,92,0.4);}',
      '.nba-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px;}',
      '.nba-sbtn{padding:11px 4px;border-radius:12px;border:1px solid rgba(255,79,216,0.3);background:rgba(255,79,216,0.07);',
      'color:#ffe2f6;font-size:12px;font-weight:700;cursor:pointer;}',
      '.nba-sbtn small{display:block;margin-top:2px;font-size:9.5px;color:#c093b5;font-weight:600;}',
      '.nba-sbtn.now{border-color:#ffd45c;box-shadow:0 0 12px rgba(255,212,92,0.35);}',
      '.nba-sbtn.done small{color:#8dffc0;}',
      '.nba-pause-ico{font-size:40px;}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nba-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nba-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nba-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 5-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nba-veil');
    var startCard = el('div', 'nba-card');
    startCard.appendChild(el('div', 'nba-ico', '\uD83E\uDDE8'));
    startCard.appendChild(el('div', 'nba-title', '네온 봄버 아레나'));
    startCard.appendChild(el('div', 'nba-sub', 'MAZE BLAST · 20 STAGES'));
    startCard.appendChild(el('div', 'nba-desc',
      '네온 미로에서 폭탄을 설치해 적 봇을 폭파하세요. ' +
      '블록을 부수면 파워업이 나오고, 연쇄 폭발로 한 번에 쓸어버릴수록 점수가 터집니다.'));
    var rules = el('ul', 'nba-rules');
    var ruleData = [
      ['이동', 'D-PAD · 스와이프 · 방향키/WASD'],
      ['폭탄', 'BOMB 버튼 또는 Space (폭발은 십자)'],
      ['파워업', 'FIRE+1 · BOMB+1 · SPEED'],
      ['연쇄', '폭발이 폭탄을 맞으면 즉시 유폭'],
      ['FEVER', '3킬 콤보 → 8초 ×2 · 관통 슈퍼 폭탄']
    ];
    for (var i = 0; i < ruleData.length; i++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[i][0]));
      li.appendChild(el('span', '', ruleData[i][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nba-btn', '\u25B6 아레나 입장');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    var selBtn = el('button', 'nba-btn2', '\uD83D\uDDC2 스테이지 선택');
    selBtn.type = 'button';
    startCard.appendChild(selBtn);
    startCard.appendChild(el('div', 'nba-note',
      '20 스테이지 · 하트 3 · 한 판 최대 ' + MAX_COINS + '코인'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 5-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nba-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nba-card');
    pauseCard.appendChild(el('div', 'nba-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nba-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nba-desc', '잠시 숨을 고르는 중. 준비되면 이어서 폭파하세요.'));
    var resumeBtn = el('button', 'nba-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nba-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nba-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 5-4. 클리어 화면 ---------------- */
    var clearVeil = el('div', 'nba-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'nba-card');
    var clearIcon = el('div', 'nba-ico', '\uD83D\uDCA5');
    var clearTitle = el('div', 'nba-over-title', 'STAGE CLEAR');
    clearCard.appendChild(clearIcon);
    clearCard.appendChild(clearTitle);
    clearCard.appendChild(el('div', 'nba-sub', 'NEON BOMBER ARENA'));
    var clearStats = el('div', 'nba-stats');
    var statRefs = {};
    var statDefs = [['SCORE', 'score'], ['TIME', 'time'], ['KILLS', 'kills'], ['COINS', 'coins']];
    for (var si = 0; si < statDefs.length; si++) {
      var st = el('div', 'nba-stat');
      st.appendChild(el('span', '', statDefs[si][0]));
      var sv = el('strong', '', '0');
      st.appendChild(sv);
      clearStats.appendChild(st);
      statRefs[statDefs[si][1]] = sv;
    }
    clearCard.appendChild(clearStats);
    var nextBtn = el('button', 'nba-btn', '다음 스테이지 \u25B6');
    nextBtn.type = 'button';
    clearCard.appendChild(nextBtn);
    var retryBtn = el('button', 'nba-btn2', '\u21BA 이 스테이지 다시');
    retryBtn.type = 'button';
    clearCard.appendChild(retryBtn);
    var clearSelBtn = el('button', 'nba-btn2', '\uD83D\uDDC2 스테이지 선택');
    clearSelBtn.type = 'button';
    clearCard.appendChild(clearSelBtn);
    var clearNote = el('div', 'nba-note', '');
    clearCard.appendChild(clearNote);
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 5-5. 게임오버 화면 ---------------- */
    var overVeil = el('div', 'nba-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'nba-card');
    overCard.appendChild(el('div', 'nba-ico', '\uD83D\uDC80'));
    overCard.appendChild(el('div', 'nba-over-title', 'ARENA DOWN'));
    overCard.appendChild(el('div', 'nba-sub', 'NEON BOMBER ARENA'));
    var overStats = el('div', 'nba-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['KILLS', 'kills']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'nba-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nba-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overSelect = el('button', 'nba-btn2', '\uD83D\uDDC2 스테이지 선택');
    overSelect.type = 'button';
    overCard.appendChild(overSelect);
    overCard.appendChild(el('div', 'nba-note', '폭발에 휘말리지 않게, 폭탄을 놓고 빠져나오세요.'));
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 5-6. 스테이지 선택 ---------------- */
    var selVeil = el('div', 'nba-veil');
    selVeil.hidden = true;
    var selCard = el('div', 'nba-card');
    selCard.appendChild(el('div', 'nba-ico', '\uD83D\uDDC2'));
    selCard.appendChild(el('div', 'nba-title', '스테이지 선택'));
    selCard.appendChild(el('div', 'nba-sub', 'SELECT ARENA'));
    var selGrid = el('div', 'nba-grid');
    selCard.appendChild(selGrid);
    var selClose = el('button', 'nba-btn2', '\u2190 돌아가기');
    selClose.type = 'button';
    selCard.appendChild(selClose);
    selVeil.appendChild(selCard);
    host.appendChild(selVeil);

    /* ---------------- 5-7. 게임 상태 ---------------- */
    var grid = [];
    var bombs = [];
    var flames = [];
    var pickups = [];
    var enemies = [];
    var parts = [];
    var texts = [];
    var rings = [];

    var stageIdx = 0;
    var stageDef = STAGE_DEFS[0];
    var stageRng = makeRng(1);
    var score = 0;
    var runScore = 0;
    var lives = 3;
    var kills = 0;
    var totalKills = 0;
    var stageTime = 0;
    var runTime = 0;
    var feverT = 0;
    var chain = 0;
    var chainT = 0;
    var shake = 0;
    var flash = 0;
    var gateOpen = false;
    var gateGlow = 0;
    var cleared = false;
    var over = false;
    var started = false;
    var paused = false;
    var elapsed = 0;
    var clearedFlags = [];
    var lastTs = 0;
    var rafId = 0;
    var destroyed = false;
    var comboShow = 0;
    var coinBank = 0;
    var bestBefore = 0;
    var fpsAvg = 60;
    var fpsAcc = 0;
    var fpsFrames = 0;

    var player = {
      r: SPAWN_R, c: SPAWN_C, pr: SPAWN_R, pc: SPAWN_C,
      moving: false, prog: 0, dir: -1, speed: 4.7,
      maxBombs: 1, power: 1, invuln: 0, alive: true,
      trail: []
    };

    var wantDir = -1;
    var heldDir = -1;
    var swipeDirT = 0;

    function resetPlayerStats() {
      player.maxBombs = 1;
      player.power = 1;
      player.speed = 4.7;
      player.invuln = 1.2;
      player.alive = true;
      player.moving = false;
      player.prog = 0;
      player.dir = -1;
      player.trail.length = 0;
    }

    /* ---------------- 5-8. 보드 생성 ---------------- */
    function buildGrid(idx) {
      var def = STAGE_DEFS[idx];
      stageRng = makeRng(9173 + idx * 733);
      grid = [];
      for (var r = 0; r < ROWS; r++) {
        var row = [];
        for (var c = 0; c < COLS; c++) {
          var solid = (r % 2 === 0 && c % 2 === 0);
          row.push(solid ? 1 : 0);
        }
        grid.push(row);
      }

      /* 스폰 주변 + 게이트 주변은 비워 둔다 */
      var safe = {};
      var safeCells = [
        [SPAWN_R, SPAWN_C], [SPAWN_R, SPAWN_C + 1], [SPAWN_R + 1, SPAWN_C],
        [SPAWN_R + 1, SPAWN_C + 1], [SPAWN_R, SPAWN_C + 2],
        [GATE_R, GATE_C], [GATE_R, GATE_C - 1], [GATE_R - 1, GATE_C],
        [GATE_R - 1, GATE_C - 1], [GATE_R, GATE_C - 2]
      ];
      for (var s = 0; s < safeCells.length; s++) {
        safe[safeCells[s][0] + ':' + safeCells[s][1]] = true;
      }

      var enemySpawns = [
        [ROWS - 2, COLS - 2], [ROWS - 2, 3], [1, COLS - 3],
        [3, COLS - 5], [ROWS - 4, COLS - 2], [5, 7], [7, 3], [3, 5]
      ];
      for (var e = 0; e < enemySpawns.length; e++) {
        var er = enemySpawns[e][0], ec = enemySpawns[e][1];
        safe[er + ':' + ec] = true;
        if (er - 1 >= 0) { safe[(er - 1) + ':' + ec] = true; }
        if (ec - 1 >= 0) { safe[er + ':' + (ec - 1)] = true; }
      }

      for (var rr = 0; rr < ROWS; rr++) {
        for (var cc = 0; cc < COLS; cc++) {
          if (grid[rr][cc] !== 0) { continue; }
          if (safe[rr + ':' + cc]) { continue; }
          if (stageRng() < def.density) {
            grid[rr][cc] = 2;
          }
        }
      }
      return enemySpawns;
    }

    function loadStage(idx) {
      stageIdx = clamp(idx, 0, STAGE_DEFS.length - 1);
      stageDef = STAGE_DEFS[stageIdx];
      var spawns = buildGrid(stageIdx);

      bombs.length = 0;
      flames.length = 0;
      pickups.length = 0;
      enemies.length = 0;
      parts.length = 0;
      texts.length = 0;
      rings.length = 0;

      player.r = SPAWN_R; player.c = SPAWN_C;
      player.pr = SPAWN_R; player.pc = SPAWN_C;
      resetPlayerStats();
      gateOpen = false;
      gateGlow = 0;
      stageTime = 0;
      kills = 0;
      cleared = false;
      over = false;
      feverT = 0;
      chain = 0;
      chainT = 0;
      shake = 0;
      flash = 0;

      var n = stageDef.enemies;
      for (var i = 0; i < n; i++) {
        var sp = spawns[i % spawns.length];
        enemies.push(makeEnemy(sp[0], sp[1], i));
      }
      buildSelect();
    }

    function makeEnemy(r, c, i) {
      var hue = i % 3;
      return {
        r: r, c: c, pr: r, pc: c,
        moving: false, prog: 0, dir: -1,
        speed: 2.05 + stageIdx * 0.13 + (i % 2) * 0.1,
        alive: true,
        think: 0.15 + Math.random() * 0.2,
        hue: hue,
        color: hue === 0 ? '#ff5470' : (hue === 1 ? '#ff9a3c' : '#ff6fd8'),
        wobble: Math.random() * TAU,
        stun: 0
      };
    }

    /* ---------------- 5-9. 이동 판정 ---------------- */
    function inBounds(r, c) {
      return r >= 0 && r < ROWS && c >= 0 && c < COLS;
    }
    function bombAt(r, c) {
      for (var i = 0; i < bombs.length; i++) {
        if (bombs[i].r === r && bombs[i].c === c) { return bombs[i]; }
      }
      return null;
    }
    function walkable(r, c) {
      if (!inBounds(r, c)) { return false; }
      if (grid[r][c] !== 0) { return false; }
      if (bombAt(r, c)) { return false; }
      return true;
    }
    function dirVec(dir) {
      if (dir === 0) { return { dr: -1, dc: 0 }; }
      if (dir === 1) { return { dr: 0, dc: 1 }; }
      if (dir === 2) { return { dr: 1, dc: 0 }; }
      if (dir === 3) { return { dr: 0, dc: -1 }; }
      return { dr: 0, dc: 0 };
    }

    /* ---------------- 5-10. 폭탄/폭발 ---------------- */
    function placeBomb(byPlayer) {
      if (!started || paused || cleared || over || !player.alive) { return false; }
      if (byPlayer === false) { return false; }
      var active = 0;
      for (var i = 0; i < bombs.length; i++) {
        if (bombs[i].owner === 'p') { active++; }
      }
      if (active >= player.maxBombs) { return false; }
      if (bombAt(player.r, player.c)) { return false; }
      if (grid[player.r][player.c] !== 0) { return false; }

      var fever = feverT > 0;
      bombs.push({
        r: player.r, c: player.c,
        t: BOMB_FUSE, max: BOMB_FUSE,
        power: player.power + (fever ? 1 : 0),
        pierce: fever,
        owner: 'p',
        landed: 0
      });
      SFX.place();
      rings.push({ x: cellX(player.c), y: cellY(player.r), r: 8, t: 0, max: 0.35, col: fever ? C.gold : C.pink });
      return true;
    }

    function addFlame(r, c, kind) {
      if (!inBounds(r, c)) { return; }
      for (var i = 0; i < flames.length; i++) {
        if (flames[i].r === r && flames[i].c === c) {
          flames[i].t = Math.max(flames[i].t, FLAME_LIFE * 0.7);
          return;
        }
      }
      flames.push({
        r: r, c: c, t: FLAME_LIFE, max: FLAME_LIFE,
        kind: kind || 'mid',
        seed: Math.random() * TAU
      });
    }

    function destroyBlock(r, c) {
      if (grid[r][c] !== 2) { return; }
      grid[r][c] = 0;
      addScore(10, r, c, false);
      spawnDebris(r, c);
      if (Math.random() < 0.36) {
        var roll = Math.random();
        var type = roll < 0.42 ? 'fire' : (roll < 0.78 ? 'bomb' : 'speed');
        pickups.push({
          r: r, c: c, type: type, t: 0, life: 18, born: 0
        });
        rings.push({ x: cellX(c), y: cellY(r), r: 4, t: 0, max: 0.4, col: C.lime });
      }
    }

    function detonate(bomb, chainDepth) {
      var idx = bombs.indexOf(bomb);
      if (idx < 0) { return; }
      bombs.splice(idx, 1);

      var r0 = bomb.r, c0 = bomb.c;
      var power = bomb.power;
      var pierce = bomb.pierce;
      var hitBombs = [];
      addFlame(r0, c0, 'core');

      for (var d = 0; d < 4; d++) {
        var v = dirVec(d);
        for (var step = 1; step <= power; step++) {
          var r = r0 + v.dr * step;
          var c = c0 + v.dc * step;
          if (!inBounds(r, c)) { break; }
          if (grid[r][c] === 1) { break; }
          if (grid[r][c] === 2) {
            destroyBlock(r, c);
            addFlame(r, c, pierce ? 'mid' : 'end');
            if (!pierce) { break; }
            continue;
          }
          addFlame(r, c, step === power ? 'end' : 'mid');
          var b2 = bombAt(r, c);
          if (b2 && hitBombs.indexOf(b2) < 0) {
            hitBombs.push(b2);
            if (chainDepth < 8) { detonate(b2, chainDepth + 1); }
            continue;
          }
          if (!pierce && step === power) { break; }
        }
      }

      /* 폭발 범위 안의 적/플레이어/픽업 판정 */
      var cells = [];
      cells.push([r0, c0]);
      for (var dd = 0; dd < 4; dd++) {
        var vv = dirVec(dd);
        for (var st = 1; st <= power; st++) {
          var rr = r0 + vv.dr * st, cc = c0 + vv.dc * st;
          if (!inBounds(rr, cc)) { break; }
          if (grid[rr][cc] === 1) { break; }
          cells.push([rr, cc]);
          if (grid[rr][cc] === 2 && !pierce) { break; }
        }
      }
      for (var ci = 0; ci < cells.length; ci++) {
        var cr = cells[ci][0], ccs = cells[ci][1];
        for (var ei = enemies.length - 1; ei >= 0; ei--) {
          var en = enemies[ei];
          if (!en.alive) { continue; }
          if (en.r === cr && en.c === ccs && en.prog < 0.55) {
            killEnemy(en, true);
          }
        }
        if (player.alive && player.r === cr && player.c === ccs && player.prog < 0.5) {
          hitPlayer();
        }
      }

      shake = Math.min(20, shake + (bomb.pierce ? 9 : 6));
      flash = Math.min(1, flash + (bomb.pierce ? 0.5 : 0.32));
      SFX.boom();
      burstParticles(cellX(c0), cellY(r0), bomb.pierce ? 30 : 18, bomb.pierce ? C.gold : C.orange);
      rings.push({
        x: cellX(c0), y: cellY(r0), r: 6, t: 0, max: 0.42,
        col: bomb.pierce ? C.gold : C.orange
      });
    }

    function hitPlayer() {
      if (player.invuln > 0 || !player.alive || cleared || over) { return; }
      lives--;
      player.invuln = 2.1;
      player.moving = false;
      player.prog = 0;
      player.r = SPAWN_R;
      player.c = SPAWN_C;
      player.pr = SPAWN_R;
      player.pc = SPAWN_C;
      player.trail.length = 0;
      shake = 16;
      flash = 0.7;
      SFX.hit();
      burstParticles(cellX(SPAWN_C), cellY(SPAWN_R), 20, C.red);
      if (lives <= 0) {
        lives = 0;
        player.alive = false;
        gameOver();
      }
    }

    function killEnemy(en, byBlast) {
      if (!en.alive) { return; }
      en.alive = false;
      var idx = enemies.indexOf(en);
      if (byBlast && idx >= 0) { enemies.splice(idx, 1); }
      var mult = feverT > 0 ? 2 : 1;
      var base = 120 + stageIdx * 25;
      addScore(base * mult, en.r, en.c, true);
      kills++;
      totalKills++;
      burstParticles(cellX(en.c), cellY(en.r), 16, en.color);
      rings.push({ x: cellX(en.c), y: cellY(en.r), r: 5, t: 0, max: 0.45, col: en.color });
      SFX.chain();

      chain++;
      chainT = CHAIN_WINDOW;
      comboShow = 1.2;
      if (chain >= FEVER_KILLS && feverT <= 0) {
        startFever();
      } else if (feverT > 0) {
        feverT = Math.min(FEVER_TIME + 2, feverT + 0.9);
      }

      if (enemies.length === 0 && !gateOpen) {
        openGate();
      }
    }

    function startFever() {
      feverT = FEVER_TIME;
      chain = 0;
      SFX.fever();
      shake = 12;
      flash = 0.85;
      for (var i = 0; i < 40; i++) {
        burstParticles(cellX(5), cellY(4), 2, i % 2 ? C.gold : C.pink);
      }
      texts.push({
        x: VW / 2, y: BOARD.y + BOARD.h / 2, t: 0, max: 1.6,
        msg: 'CHAIN BLAST FEVER!', col: C.gold, size: 25
      });
    }

    function openGate() {
      gateOpen = true;
      gateGlow = 0;
      SFX.gate();
      texts.push({
        x: cellX(GATE_C), y: cellY(GATE_R) - 26, t: 0, max: 1.6,
        msg: 'GATE OPEN', col: C.lime, size: 16
      });
      rings.push({ x: cellX(GATE_C), y: cellY(GATE_R), r: 6, t: 0, max: 0.9, col: C.lime });
    }

    /* ---------------- 5-11. 픽업 ---------------- */
    function pickupAt(r, c) {
      for (var i = 0; i < pickups.length; i++) {
        if (pickups[i].r === r && pickups[i].c === c) { return pickups[i]; }
      }
      return null;
    }

    function collectPickup(p) {
      var idx = pickups.indexOf(p);
      if (idx >= 0) { pickups.splice(idx, 1); }
      if (p.type === 'fire') {
        player.power = Math.min(7, player.power + 1);
        texts.push({ x: cellX(p.c), y: cellY(p.r), t: 0, max: 0.9, msg: 'FIRE +1', col: C.orange, size: 14 });
      } else if (p.type === 'bomb') {
        player.maxBombs = Math.min(6, player.maxBombs + 1);
        texts.push({ x: cellX(p.c), y: cellY(p.r), t: 0, max: 0.9, msg: 'BOMB +1', col: C.pink, size: 14 });
      } else {
        player.speed = Math.min(8.4, player.speed + 0.65);
        texts.push({ x: cellX(p.c), y: cellY(p.r), t: 0, max: 0.9, msg: 'SPEED UP', col: C.cyan, size: 14 });
      }
      addScore(40, p.r, p.c, false);
      SFX.pickup();
      rings.push({ x: cellX(p.c), y: cellY(p.r), r: 6, t: 0, max: 0.4, col: C.lime });
    }

    /* ---------------- 5-12. 적 AI ---------------- */
    function dangerMap() {
      var d = [];
      for (var r = 0; r < ROWS; r++) {
        var row = [];
        for (var c = 0; c < COLS; c++) { row.push(0); }
        d.push(row);
      }
      for (var i = 0; i < bombs.length; i++) {
        var b = bombs[i];
        d[b.r][b.c] = 1;
        for (var dir = 0; dir < 4; dir++) {
          var v = dirVec(dir);
          for (var st = 1; st <= b.power; st++) {
            var r2 = b.r + v.dr * st, c2 = b.c + v.dc * st;
            if (!inBounds(r2, c2)) { break; }
            if (grid[r2][c2] === 1) { break; }
            d[r2][c2] = 1;
            if (grid[r2][c2] === 2) { break; }
          }
        }
      }
      for (var f = 0; f < flames.length; f++) {
        d[flames[f].r][flames[f].c] = 1;
      }
      return d;
    }

    function bfsNext(startR, startC, targetR, targetC, danger, avoidDanger) {
      if (startR === targetR && startC === targetC) { return { dr: 0, dc: 0 }; }
      var prev = {};
      var q = [[startR, startC]];
      var head = 0;
      prev[startR + ':' + startC] = null;
      var guard = 0;
      while (head < q.length && guard < 400) {
        guard++;
        var cur = q[head++];
        if (cur[0] === targetR && cur[1] === targetC) { break; }
        for (var d = 0; d < 4; d++) {
          var v = dirVec(d);
          var nr = cur[0] + v.dr, nc = cur[1] + v.dc;
          if (!inBounds(nr, nc)) { continue; }
          if (grid[nr][nc] !== 0) { continue; }
          if (bombAt(nr, nc)) { continue; }
          if (avoidDanger && danger[nr][nc] && !(nr === targetR && nc === targetC)) { continue; }
          var key = nr + ':' + nc;
          if (prev[key] !== undefined) { continue; }
          prev[key] = cur;
          q.push([nr, nc]);
        }
      }
      var tk = targetR + ':' + targetC;
      if (prev[tk] === undefined) { return null; }
      var node = [targetR, targetC];
      var back = prev[tk];
      if (!back) { return { dr: 0, dc: 0 }; }
      while (back && !(back[0] === startR && back[1] === startC)) {
        node = back;
        back = prev[back[0] + ':' + back[1]];
      }
      var first = prev[tk];
      var path = [tk];
      var n2 = [targetR, targetC];
      while (prev[n2[0] + ':' + n2[1]]) {
        n2 = prev[n2[0] + ':' + n2[1]];
        path.push(n2[0] + ':' + n2[1]);
      }
      path.reverse();
      var nextKey = path[1] || tk;
      var pr = Number(nextKey.split(':')[0]);
      var pc = Number(nextKey.split(':')[1]);
      return { dr: pr - startR, dc: pc - startC };
    }

    function enemyThink(en, dt) {
      if (!player.alive) { return; }
      var danger = dangerMap();
      var smart = stageDef.ai;

      /* 위험 지역에 있으면 즉시 탈출 */
      var urgent = danger[en.r][en.c] > 0;
      var targetR = player.r, targetC = player.c;

      /* 스마트한 적은 플레이어가 폭탄 옆에 있으면 거리를 둔다 */
      if (Math.random() < smart * 0.25 && !urgent) {
        var away = bfsNext(en.r, en.c, clamp(en.r + (en.r > player.r ? 1 : -1), 0, ROWS - 1),
          clamp(en.c + (en.c > player.c ? 1 : -1), 0, COLS - 1), danger, true);
        if (away) { return applyEnemyDir(en, away); }
      }

      var path = bfsNext(en.r, en.c, targetR, targetC, danger, !urgent);
      if (!path && urgent) {
        path = bfsNext(en.r, en.c, targetR, targetC, danger, false);
      }
      if (path && (path.dr || path.dc)) {
        /* 덜 똑똑한 적은 가끔 엉뚱한 방향으로 */
        if (Math.random() > smart * 0.9 + 0.08) {
          path = randomDir(en, danger);
        }
        return applyEnemyDir(en, path);
      }
      applyEnemyDir(en, randomDir(en, danger));
    }

    function randomDir(en, danger) {
      var opts = [];
      for (var d = 0; d < 4; d++) {
        var v = dirVec(d);
        var nr = en.r + v.dr, nc = en.c + v.dc;
        if (!inBounds(nr, nc)) { continue; }
        if (grid[nr][nc] !== 0) { continue; }
        if (bombAt(nr, nc)) { continue; }
        opts.push({ dr: v.dr, dc: v.dc, safe: danger[nr][nc] ? 0 : 1 });
      }
      if (!opts.length) { return { dr: 0, dc: 0 }; }
      var safe = opts.filter(function (o) { return o.safe; });
      var use = safe.length ? safe : opts;
      return pick(use);
    }

    function applyEnemyDir(en, d) {
      if (!d || (!d.dr && !d.dc)) { return; }
      var nr = en.r + d.dr, nc = en.c + d.dc;
      if (!walkable(nr, nc)) { return; }
      en.pr = en.r; en.pc = en.c;
      en.r = nr; en.c = nc;
      en.moving = true;
      en.prog = 0;
      en.dir = d.dr === -1 ? 0 : (d.dc === 1 ? 1 : (d.dr === 1 ? 2 : 3));
    }

    /* ---------------- 5-13. 점수/이펙트 ---------------- */
    function addScore(n, r, c, popup) {
      var mult = feverT > 0 ? 2 : 1;
      score += n * mult;
      runScore += n * mult;
      if (popup) {
        texts.push({
          x: cellX(c), y: cellY(r) - 8, t: 0, max: 0.9,
          msg: '+' + (n * mult), col: feverT > 0 ? C.gold : C.cyan, size: 15
        });
      }
    }

    function burstParticles(x, y, n, col) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        var sp = rnd(40, 220);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          life: rnd(0.3, 0.75), max: 0.75, col: col,
          size: rnd(1.4, 3.8), grav: 220
        });
      }
    }

    function spawnDebris(r, c) {
      var x = cellX(c), y = cellY(r);
      for (var i = 0; i < 9; i++) {
        var a = Math.random() * TAU;
        var sp = rnd(30, 140);
        parts.push({
          x: x + rnd(-10, 10), y: y + rnd(-10, 10),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
          life: rnd(0.35, 0.8), max: 0.8, col: i % 2 ? C.block2 : C.pink,
          size: rnd(2, 4.4), grav: 260
        });
      }
    }

    /* ---------------- 5-14. 클리어/게임오버 ---------------- */
    function stageClear() {
      if (cleared || over) { return; }
      cleared = true;
      SFX.clear();
      var timeBonus = Math.max(0, Math.round(900 - stageTime * 8));
      score += STAGE_CLEAR_BONUS + timeBonus;
      runScore += STAGE_CLEAR_BONUS + timeBonus;
      clearedFlags[stageIdx] = true;

      var gain = Math.min(MAX_COINS - coinBank, 3 + (feverT > 0 ? 2 : 0) + Math.floor(stageIdx / 3));
      gain = Math.max(0, gain);
      if (gain > 0) {
        coinBank += gain;
        if (typeof A.addCoins === 'function') { A.addCoins(gain, '네온 봄버 아레나 클리어'); }
      }
      try {
        if (typeof A.setBest === 'function' && score > (typeof A.getBest === 'function' ? (A.getBest() || 0) : 0)) {
          A.setBest(score);
        }
      } catch (e) { }

      if (typeof clearTitle.textContent === 'string') {
        clearTitle.textContent = feverT > 0 ? 'FEVER CLEAR!' : 'STAGE CLEAR';
      }
      clearTitle.className = 'nba-over-title' + (feverT > 0 ? ' fever' : '');
      statRefs.score.textContent = score.toLocaleString();
      statRefs.time.textContent = stageTime.toFixed(1) + 's';
      statRefs.kills.textContent = String(kills);
      statRefs.coins.textContent = '+' + gain;
      clearNote.textContent = stageIdx + 1 >= STAGE_DEFS.length
        ? '마지막 아레나 클리어! 수고했어요.'
        : '다음 아레나는 더 똑똑한 적 봇이 기다립니다.';
      if (stageIdx + 1 >= STAGE_DEFS.length) {
        nextBtn.textContent = '\u21BA 처음부터 다시';
      } else {
        nextBtn.textContent = '다음 스테이지 \u25B6';
      }
      clearVeil.hidden = false;
    }

    function gameOver() {
      if (over) { return; }
      over = true;
      SFX.over();
      var gain = Math.min(MAX_COINS - coinBank, Math.floor(runScore / 160));
      gain = Math.max(0, gain);
      if (gain > 0) {
        coinBank += gain;
        if (typeof A.addCoins === 'function') { A.addCoins(gain, '네온 봄버 아레나'); }
      }
      var best = score;
      try {
        if (typeof A.getBest === 'function') { best = Math.max(score, A.getBest() || 0); }
        if (typeof A.setBest === 'function') { A.setBest(score); }
      } catch (e) { }
      overRefs.score.textContent = score.toLocaleString();
      overRefs.best.textContent = best.toLocaleString();
      overRefs.stage.textContent = String(stageIdx + 1);
      overRefs.kills.textContent = String(totalKills);
      overVeil.hidden = false;
    }

    /* ---------------- 5-15. 업데이트 ---------------- */
    function updatePlayer(dt) {
      if (!player.alive || cleared || over) { return; }
      player.invuln = Math.max(0, player.invuln - dt);

      if (player.moving) {
        player.prog += dt * player.speed;
        if (player.prog >= 1) {
          player.prog = 0;
          player.moving = false;
          player.pr = player.r;
          player.pc = player.c;
          var pk = pickupAt(player.r, player.c);
          if (pk) { collectPickup(pk); }
          if (gateOpen && player.r === GATE_R && player.c === GATE_C) {
            stageClear();
            return;
          }
          if (bombAt(player.r, player.c) && grid[player.r][player.c] === 0) {
            /* 폭탄 위에 서 있다 — 다음 이동 때 빠져나오면 된다 */
          }
        }
      }

      if (!player.moving && player.dir >= 0) {
        var v = dirVec(player.dir);
        var nr = player.r + v.dr, nc = player.c + v.dc;
        if (walkable(nr, nc)) {
          player.pr = player.r;
          player.pc = player.c;
          player.r = nr;
          player.c = nc;
          player.moving = true;
          player.prog = 0;
          SFX.step();
          player.trail.push({ r: player.pr, c: player.pc, t: 0.3 });
          if (player.trail.length > 8) { player.trail.shift(); }
        } else {
          /* 막혔을 때는 방향을 유지해, 길이 열리면 바로 이어서 움직인다 */
          player.dir = heldDir >= 0 ? heldDir : -1;
        }
      }
    }

    function updateEnemies(dt) {
      if (!player.alive || cleared || over) { return; }
      for (var i = 0; i < enemies.length; i++) {
        var en = enemies[i];
        if (!en.alive) { continue; }
        en.wobble += dt * 3;

        if (en.moving) {
          en.prog += dt * en.speed;
          if (en.prog >= 1) {
            en.prog = 0;
            en.moving = false;
            en.pr = en.r;
            en.pc = en.c;
          }
        }
        if (!en.moving) {
          en.think -= dt;
          if (en.think <= 0) {
            en.think = 0.24 + Math.random() * 0.2;
            enemyThink(en, dt);
          }
        }

        /* 접촉 판정 */
        if (player.alive && player.invuln <= 0) {
          var dx = cellX(en.c) - cellX(player.c);
          var dy = cellY(en.r) - cellY(player.r);
          if (Math.abs(dx) < CELL * 0.62 && Math.abs(dy) < CELL * 0.62) {
            hitPlayer();
          }
        }
      }
    }

    function updateBombs(dt) {
      for (var i = bombs.length - 1; i >= 0; i--) {
        var b = bombs[i];
        b.t -= dt;
        b.landed += dt;
        if (b.t <= 0) {
          detonate(b, 0);
        }
      }
    }

    function updateFlames(dt) {
      for (var i = flames.length - 1; i >= 0; i--) {
        flames[i].t -= dt;
        if (flames[i].t <= 0) { flames.splice(i, 1); }
      }
    }

    function updatePickups(dt) {
      for (var i = pickups.length - 1; i >= 0; i--) {
        var p = pickups[i];
        p.t += dt;
        p.life -= dt;
        if (p.life <= 0) { pickups.splice(i, 1); }
      }
    }

    function updateFx(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.grav * dt;
        p.vx *= 0.98;
      }
      for (var j = texts.length - 1; j >= 0; j--) {
        texts[j].t += dt;
        texts[j].y -= dt * 26;
        if (texts[j].t >= texts[j].max) { texts.splice(j, 1); }
      }
      for (var k = rings.length - 1; k >= 0; k--) {
        rings[k].t += dt;
        if (rings[k].t >= rings[k].max) { rings.splice(k, 1); }
      }
      for (var m = player.trail.length - 1; m >= 0; m--) {
        player.trail[m].t -= dt;
        if (player.trail[m].t <= 0) { player.trail.splice(m, 1); }
      }
    }

    function step(dt) {
      if (!started || paused || cleared || over) { return; }
      elapsed += dt;
      stageTime += dt;
      runTime += dt;

      if (feverT > 0) {
        feverT = Math.max(0, feverT - dt);
        if (feverT === 0) { chain = 0; }
      }
      if (chainT > 0) {
        chainT -= dt;
        if (chainT <= 0) { chain = 0; }
      }
      comboShow = Math.max(0, comboShow - dt);
      if (swipeDirT > 0) {
        swipeDirT = Math.max(0, swipeDirT - dt);
        if (swipeDirT === 0 && heldDir < 0 && player.dir >= 0) {
          player.dir = -1;
        }
      }
      gateGlow += dt;
      shake = Math.max(0, shake - dt * 34);
      flash = Math.max(0, flash - dt * 2.6);

      updatePlayer(dt);
      updateEnemies(dt);
      updateBombs(dt);
      updateFlames(dt);
      updatePickups(dt);
      updateFx(dt);
    }

    /* ---------------- 5-16. 렌더링 ---------------- */
    var bgCache = null;
    var bgW = 0, bgH = 0;

    function buildBg(w, h) {
      var cv = document.createElement('canvas');
      cv.width = Math.max(2, Math.round(w));
      cv.height = Math.max(2, Math.round(h));
      var c2 = cv.getContext('2d');
      var g = c2.createRadialGradient(w * 0.5, h * 0.18, 10, w * 0.5, h * 0.62, h * 0.85);
      g.addColorStop(0, '#1a1136');
      g.addColorStop(0.55, '#0b0b1c');
      g.addColorStop(1, '#04050c');
      c2.fillStyle = g;
      c2.fillRect(0, 0, w, h);

      /* 바닥 네온 그리드 */
      c2.strokeStyle = 'rgba(77,232,255,0.05)';
      c2.lineWidth = 1;
      for (var y = 0; y < h; y += 36) {
        c2.beginPath();
        c2.moveTo(0, y + 0.5);
        c2.lineTo(w, y + 0.5);
        c2.stroke();
      }
      for (var x = 0; x < w; x += 36) {
        c2.beginPath();
        c2.moveTo(x + 0.5, 0);
        c2.lineTo(x + 0.5, h);
        c2.stroke();
      }

      /* 상단 오라 */
      var g2 = c2.createRadialGradient(w * 0.5, 40, 4, w * 0.5, 40, w * 0.7);
      g2.addColorStop(0, 'rgba(255,79,216,0.16)');
      g2.addColorStop(1, 'rgba(255,79,216,0)');
      c2.fillStyle = g2;
      c2.fillRect(0, 0, w, h * 0.5);

      bgCache = cv;
      bgW = w;
      bgH = h;
    }

    function drawBg() {
      if (!bgCache || bgW !== VW || bgH !== VH) { buildBg(VW, VH); }
      ctx.drawImage(bgCache, 0, 0);
    }

    function drawBoard() {
      /* 보드 프레임 */
      ctx.save();
      ctx.shadowColor = 'rgba(255,79,216,0.25)';
      ctx.shadowBlur = 22;
      ctx.fillStyle = 'rgba(9,10,24,0.92)';
      roundRect(ctx, BOARD.x - 7, BOARD.y - 7, BOARD.w + 14, BOARD.h + 14, 16);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = feverT > 0 ? 'rgba(255,212,92,0.85)' : 'rgba(255,79,216,0.5)';
      ctx.lineWidth = 2;
      roundRect(ctx, BOARD.x - 7, BOARD.y - 7, BOARD.w + 14, BOARD.h + 14, 16);
      ctx.stroke();

      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var x = BOARD.x + c * CELL;
          var y = BOARD.y + r * CELL;
          var v = grid[r][c];

          /* 바닥 */
          ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(20,24,46,0.9)' : 'rgba(16,19,38,0.9)';
          ctx.fillRect(x, y, CELL, CELL);
          ctx.strokeStyle = 'rgba(77,232,255,0.07)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, CELL - 1, CELL - 1);

          if (v === 1) { drawPillar(x, y, r, c); }
          else if (v === 2) { drawBlock(x, y, r, c); }
        }
      }

      drawGate();
    }

    function drawPillar(x, y, r, c) {
      ctx.save();
      var g = ctx.createLinearGradient(x, y, x + CELL, y + CELL);
      g.addColorStop(0, '#232a4e');
      g.addColorStop(1, '#131731');
      ctx.fillStyle = g;
      roundRect(ctx, x + 1, y + 1, CELL - 2, CELL - 2, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(77,232,255,0.30)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      /* 상단 하이라이트 */
      ctx.fillStyle = 'rgba(77,232,255,0.28)';
      roundRect(ctx, x + 4, y + 3, CELL - 8, 3, 1.5);
      ctx.fill();
      /* 내부 회로 점 */
      if ((r * 7 + c * 3) % 5 === 0) {
        ctx.fillStyle = 'rgba(169,139,255,0.55)';
        ctx.beginPath();
        ctx.arc(x + CELL * 0.5, y + CELL * 0.55, 2.4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBlock(x, y, r, c) {
      var t = elapsed;
      ctx.save();
      var g = ctx.createLinearGradient(x, y, x + CELL, y + CELL);
      g.addColorStop(0, '#63257f');
      g.addColorStop(0.55, '#4a1d63');
      g.addColorStop(1, '#331344');
      ctx.fillStyle = g;
      roundRect(ctx, x + 2, y + 2, CELL - 4, CELL - 4, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,79,216,0.45)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      /* 내부 격자 */
      ctx.strokeStyle = 'rgba(255,79,216,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + CELL * 0.5);
      ctx.lineTo(x + CELL - 8, y + CELL * 0.5);
      ctx.moveTo(x + CELL * 0.5, y + 8);
      ctx.lineTo(x + CELL * 0.5, y + CELL - 8);
      ctx.stroke();
      /* 미세 반짝임 */
      var ph = (Math.sin(t * 2 + r * 1.7 + c * 2.3) + 1) / 2;
      ctx.fillStyle = 'rgba(255,180,255,' + (0.06 + ph * 0.1) + ')';
      roundRect(ctx, x + 5, y + 4, CELL - 10, 2, 1);
      ctx.fill();
      ctx.restore();
    }

    function drawGate() {
      var x = cellX(GATE_C), y = cellY(GATE_R);
      var t = elapsed;
      ctx.save();
      ctx.translate(x, y);

      if (gateOpen) {
        ctx.shadowColor = 'rgba(141,255,192,0.9)';
        ctx.shadowBlur = 18;
        ctx.strokeStyle = C.lime;
        ctx.lineWidth = 3;
        var rr = CELL * 0.33 + Math.sin(t * 4) * 2;
        for (var i = 0; i < 3; i++) {
          ctx.globalAlpha = 0.4 + i * 0.22;
          ctx.beginPath();
          ctx.arc(0, 0, rr - i * 5, t * 2 + i, t * 2 + i + Math.PI * 1.4);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(141,255,192,0.18)';
        ctx.beginPath();
        ctx.arc(0, 0, CELL * 0.3, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#eafff4';
        ctx.font = '700 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('EXIT', 0, 0);
      } else {
        var remain = enemies.length;
        ctx.strokeStyle = 'rgba(255,84,112,0.65)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, CELL * 0.31, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,84,112,0.1)';
        ctx.fill();
        ctx.fillStyle = 'rgba(255,180,190,0.95)';
        ctx.font = '800 15px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(remain), 0, 0.5);
        ctx.font = '600 8px ' + FONT;
        ctx.fillStyle = 'rgba(255,150,165,0.8)';
        ctx.fillText('LEFT', 0, CELL * 0.48);
      }
      ctx.restore();
    }

    function drawBombs() {
      for (var i = 0; i < bombs.length; i++) {
        var b = bombs[i];
        var x = cellX(b.c), y = cellY(b.r);
        var pr = clamp(b.t / b.max, 0, 1);
        var pulse = 1 + Math.sin(elapsed * (10 + (1 - pr) * 16)) * 0.09;
        var rad = CELL * 0.31 * pulse;
        var col = b.pierce ? C.gold : C.pink;

        ctx.save();
        ctx.translate(x, y);
        ctx.shadowColor = col;
        ctx.shadowBlur = 16;
        ctx.fillStyle = '#120a1c';
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        /* 심지 */
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,212,92,0.9)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(rad * 0.35, -rad * 0.82);
        ctx.quadraticCurveTo(rad * 0.9, -rad * 1.3, rad * 0.6, -rad * 1.6);
        ctx.stroke();
        var spark = 1.6 + Math.sin(elapsed * 22) * 0.9;
        ctx.fillStyle = '#fff1b8';
        ctx.beginPath();
        ctx.arc(rad * 0.6, -rad * 1.6, spark, 0, TAU);
        ctx.fill();

        /* 남은 시간 링 */
        ctx.strokeStyle = b.pierce ? 'rgba(255,212,92,0.75)' : 'rgba(77,232,255,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, rad + 3.5, -Math.PI / 2, -Math.PI / 2 + TAU * pr);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawFlames() {
      for (var i = 0; i < flames.length; i++) {
        var f = flames[i];
        var k = f.t / f.max;
        var x = BOARD.x + f.c * CELL;
        var y = BOARD.y + f.r * CELL;
        var a = clamp(k * 1.4, 0, 1);
        var flick = 0.85 + Math.sin(elapsed * 26 + f.seed) * 0.15;

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        var g = ctx.createRadialGradient(x + CELL / 2, y + CELL / 2, 2, x + CELL / 2, y + CELL / 2, CELL * 0.72);
        g.addColorStop(0, 'rgba(255,255,255,' + (0.85 * a * flick) + ')');
        g.addColorStop(0.32, 'rgba(255,212,92,' + (0.72 * a * flick) + ')');
        g.addColorStop(0.65, 'rgba(255,120,60,' + (0.38 * a * flick) + ')');
        g.addColorStop(1, 'rgba(255,79,216,0)');
        ctx.fillStyle = g;
        roundRect(ctx, x + 1, y + 1, CELL - 2, CELL - 2, 9);
        ctx.fill();

        /* 십자 코어 */
        ctx.fillStyle = 'rgba(255,255,255,' + (0.75 * a * flick) + ')';
        var pad = CELL * 0.24;
        roundRect(ctx, x + pad, y + CELL * 0.38, CELL - pad * 2, CELL * 0.24, 5);
        ctx.fill();
        roundRect(ctx, x + CELL * 0.38, y + pad, CELL * 0.24, CELL - pad * 2, 5);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawPickups() {
      for (var i = 0; i < pickups.length; i++) {
        var p = pickups[i];
        var x = cellX(p.c), y = cellY(p.r);
        var bob = Math.sin(elapsed * 3.4 + p.c) * 3;
        var col = p.type === 'fire' ? C.orange : (p.type === 'bomb' ? C.pink : C.cyan);
        ctx.save();
        ctx.translate(x, y + bob);
        ctx.shadowColor = col;
        ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(10,14,28,0.9)';
        roundRect(ctx, -CELL * 0.27, -CELL * 0.27, CELL * 0.54, CELL * 0.54, 7);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = col;
        if (p.type === 'fire') {
          ctx.beginPath();
          ctx.moveTo(0, -8);
          ctx.quadraticCurveTo(7, 1, 3, 7);
          ctx.quadraticCurveTo(0, 10, -3, 7);
          ctx.quadraticCurveTo(-7, 1, 0, -8);
          ctx.fill();
        } else if (p.type === 'bomb') {
          ctx.beginPath();
          ctx.arc(0, 1.5, 6.2, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = '#120a1c';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 1.5, 6.2, -0.4, 3.6);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(-7, 2);
          ctx.lineTo(-1, 2);
          ctx.lineTo(2, -6);
          ctx.lineTo(5, 8);
          ctx.lineTo(7, 2);
          ctx.lineTo(9, 2);
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawPlayer() {
      if (!player.alive) { return; }
      var x = lerp(cellX(player.pc), cellX(player.c), easeInOut(clamp(player.prog, 0, 1)));
      var y = lerp(cellY(player.pr), cellY(player.r), easeInOut(clamp(player.prog, 0, 1)));
      var blink = player.invuln > 0 && Math.floor(elapsed * 12) % 2 === 0;

      /* 잔상 */
      for (var i = 0; i < player.trail.length; i++) {
        var tr = player.trail[i];
        ctx.save();
        ctx.globalAlpha = clamp(tr.t * 1.6, 0, 0.35);
        ctx.fillStyle = C.cyan;
        roundRect(ctx, cellX(tr.c) - CELL * 0.2, cellY(tr.r) - CELL * 0.2, CELL * 0.4, CELL * 0.4, 7);
        ctx.fill();
        ctx.restore();
      }

      if (blink) { return; }

      ctx.save();
      ctx.translate(x, y);
      var bob = Math.sin(elapsed * 8) * 1.2;
      ctx.translate(0, bob);
      ctx.shadowColor = feverT > 0 ? C.gold : C.cyan;
      ctx.shadowBlur = 18;
      var g = ctx.createLinearGradient(-12, -12, 12, 12);
      g.addColorStop(0, feverT > 0 ? '#fff3c4' : '#d6fbff');
      g.addColorStop(0.55, feverT > 0 ? C.gold : C.cyan);
      g.addColorStop(1, feverT > 0 ? '#ff9a3c' : '#4a7dff');
      ctx.fillStyle = g;
      roundRect(ctx, -CELL * 0.29, -CELL * 0.29, CELL * 0.58, CELL * 0.58, CELL * 0.16);
      ctx.fill();
      ctx.shadowBlur = 0;

      /* 바이저 */
      ctx.fillStyle = '#071622';
      roundRect(ctx, -CELL * 0.19, -CELL * 0.14, CELL * 0.38, CELL * 0.16, CELL * 0.06);
      ctx.fill();
      ctx.fillStyle = feverT > 0 ? C.gold : C.cyan2;
      var eyeW = CELL * 0.1;
      ctx.fillRect(-CELL * 0.13, -CELL * 0.11, eyeW, CELL * 0.09);
      ctx.fillRect(CELL * 0.03, -CELL * 0.11, eyeW, CELL * 0.09);

      /* 안테나 */
      ctx.strokeStyle = 'rgba(77,232,255,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -CELL * 0.29);
      ctx.lineTo(0, -CELL * 0.44);
      ctx.stroke();
      ctx.fillStyle = feverT > 0 ? C.gold : C.pink;
      ctx.beginPath();
      ctx.arc(0, -CELL * 0.46, 2.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawEnemies() {
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (!e.alive) { continue; }
        var x = lerp(cellX(e.pc), cellX(e.c), easeInOut(clamp(e.prog, 0, 1)));
        var y = lerp(cellY(e.pr), cellY(e.r), easeInOut(clamp(e.prog, 0, 1)));
        var wob = Math.sin(e.wobble) * 2;

        ctx.save();
        ctx.translate(x, y + wob);
        ctx.shadowColor = e.color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.moveTo(0, -CELL * 0.3);
        ctx.lineTo(CELL * 0.3, 0);
        ctx.lineTo(0, CELL * 0.3);
        ctx.lineTo(-CELL * 0.3, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#140818';
        ctx.beginPath();
        ctx.arc(-CELL * 0.09, -CELL * 0.02, CELL * 0.1, 0, TAU);
        ctx.arc(CELL * 0.09, -CELL * 0.02, CELL * 0.1, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff';
        var look = e.dir === 1 ? 1.4 : (e.dir === 3 ? -1.4 : 0);
        ctx.beginPath();
        ctx.arc(-CELL * 0.09 + look, -CELL * 0.02, CELL * 0.036, 0, TAU);
        ctx.arc(CELL * 0.09 + look, -CELL * 0.02, CELL * 0.036, 0, TAU);
        ctx.fill();
        /* 체인 표식 */
        if (chain >= 2) {
          ctx.strokeStyle = 'rgba(255,212,92,0.9)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, CELL * 0.38, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawParticles() {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.col;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.8);
      }
      ctx.globalAlpha = 1;

      for (var j = 0; j < rings.length; j++) {
        var r = rings[j];
        var k = r.t / r.max;
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.strokeStyle = r.col;
        ctx.lineWidth = 2.4 * (1 - k) + 0.6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r + k * 44, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      for (var m = 0; m < texts.length; m++) {
        var tx = texts[m];
        var kk = tx.t / tx.max;
        ctx.globalAlpha = 1 - kk;
        ctx.font = '800 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(2,4,10,0.8)';
        ctx.strokeText(tx.msg, tx.x, tx.y);
        ctx.fillStyle = tx.col;
        ctx.fillText(tx.msg, tx.x, tx.y);
      }
      ctx.globalAlpha = 1;
    }

    function drawHud() {
      /* 상단 타이틀 */
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,194,236,0.8)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('STAGE ' + (stageIdx + 1) + ' / ' + STAGE_DEFS.length, 20, 24);

      ctx.fillStyle = '#eef9ff';
      ctx.font = '800 22px ' + FONT;
      ctx.fillText(stageDef.name, 20, 48);

      ctx.fillStyle = 'rgba(255,194,236,0.75)';
      ctx.font = '600 11px ' + FONT;
      ctx.fillText('SCORE', 20, 74);

      ctx.fillStyle = feverT > 0 ? C.gold : C.cyan2;
      ctx.font = '800 26px ' + FONT;
      ctx.fillText(String(score), 20, 96);

      /* 하트 */
      var hx = VW - 22;
      for (var i = 0; i < 3; i++) {
        var on = i < lives;
        ctx.save();
        ctx.translate(hx - i * 28, 30);
        ctx.fillStyle = on ? C.red : 'rgba(255,84,112,0.16)';
        if (on) { ctx.shadowColor = C.red; ctx.shadowBlur = 10; }
        ctx.beginPath();
        ctx.moveTo(0, 5);
        ctx.bezierCurveTo(-10, -4, -7, -13, 0, -6);
        ctx.bezierCurveTo(7, -13, 10, -4, 0, 5);
        ctx.fill();
        ctx.restore();
      }

      /* 시간 / 적 / 파워업 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(200,214,238,0.75)';
      ctx.font = '600 11px ' + FONT;
      ctx.fillText('TIME ' + stageTime.toFixed(1) + 's', VW - 20, 62);
      ctx.fillStyle = 'rgba(255,154,60,0.9)';
      ctx.fillText('ENEMY ' + enemies.length, VW - 20, 80);

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(200,214,238,0.7)';
      ctx.font = '600 10px ' + FONT;
      ctx.fillText('FIRE ' + player.power + '   BOMB ' + player.maxBombs + '   SPEED ' +
        player.speed.toFixed(1), 20, 118);

      /* 피버 바 */
      var fw = FEVER_BAR.w;
      ctx.fillStyle = 'rgba(255,79,216,0.12)';
      roundRect(ctx, FEVER_BAR.x, FEVER_BAR.y, fw, FEVER_BAR.h, 6);
      ctx.fill();
      if (feverT > 0) {
        var k = feverT / FEVER_TIME;
        var fg = ctx.createLinearGradient(FEVER_BAR.x, 0, FEVER_BAR.x + fw, 0);
        fg.addColorStop(0, C.gold);
        fg.addColorStop(1, C.orange);
        ctx.fillStyle = fg;
        roundRect(ctx, FEVER_BAR.x, FEVER_BAR.y, fw * k, FEVER_BAR.h, 6);
        ctx.fill();
        ctx.fillStyle = '#1a0f00';
        ctx.font = '800 9px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('CHAIN BLAST FEVER ×2', VW / 2, FEVER_BAR.y + FEVER_BAR.h / 2 + 0.5);
      } else {
        var ck = clamp(chain / FEVER_KILLS, 0, 1);
        ctx.fillStyle = 'rgba(255,79,216,0.5)';
        roundRect(ctx, FEVER_BAR.x, FEVER_BAR.y, fw * ck, FEVER_BAR.h, 6);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,194,236,0.75)';
        ctx.font = '700 9px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText(chain > 0 ? ('CHAIN ' + chain + ' / ' + FEVER_KILLS) : 'CHAIN BLAST FEVER', VW / 2, FEVER_BAR.y + FEVER_BAR.h / 2 + 0.5);
      }

      /* 콤보 팝 */
      if (comboShow > 0 && chain > 1) {
        ctx.globalAlpha = clamp(comboShow, 0, 1);
        ctx.fillStyle = C.gold;
        ctx.font = '800 16px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('CHAIN ×' + chain, VW / 2, BOARD.y - 24);
        ctx.globalAlpha = 1;
      }
    }

    function drawControls() {
      var btns = [
        { box: BTN_UP, label: '\u25B2', dir: 0 },
        { box: BTN_LEFT, label: '\u25C0', dir: 3 },
        { box: BTN_RIGHT, label: '\u25B6', dir: 1 },
        { box: BTN_DOWN, label: '\u25BC', dir: 2 }
      ];
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        var held = heldDir === b.dir;
        ctx.save();
        ctx.fillStyle = held ? 'rgba(255,79,216,0.28)' : 'rgba(20,26,52,0.85)';
        roundRect(ctx, b.box.x, b.box.y, b.box.w, b.box.h, 14);
        ctx.fill();
        ctx.strokeStyle = held ? 'rgba(255,212,92,0.9)' : 'rgba(255,79,216,0.4)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = held ? '#fff3c4' : 'rgba(214,236,255,0.9)';
        ctx.font = '800 20px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, b.box.x + b.box.w / 2, b.box.y + b.box.h / 2 + 1);
        ctx.restore();
      }

      /* BOMB 버튼 */
      var bx = BTN_BOMB.x, by = BTN_BOMB.y, br = BTN_BOMB.r;
      var pulse = 1 + Math.sin(elapsed * 4) * 0.03;
      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(pulse, pulse);
      var g = ctx.createRadialGradient(0, -10, 4, 0, 0, br);
      g.addColorStop(0, feverT > 0 ? '#fff0b8' : '#ffd7f6');
      g.addColorStop(0.55, feverT > 0 ? C.gold : C.pink);
      g.addColorStop(1, '#8a1f86');
      ctx.fillStyle = g;
      ctx.shadowColor = feverT > 0 ? C.gold : C.pink;
      ctx.shadowBlur = 26;
      ctx.beginPath();
      ctx.arc(0, 0, br, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#180a1c';
      ctx.font = '900 27px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BOMB', 0, 0);
      ctx.font = '700 10px ' + FONT;
      ctx.fillStyle = 'rgba(24,10,28,0.75)';
      ctx.fillText('SPACE', 0, 24);
      ctx.restore();

      ctx.fillStyle = 'rgba(180,194,222,0.5)';
      ctx.font = '600 10px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('D-PAD · SWIPE · ARROW KEYS', VW / 2, VH - 16);
    }

    function draw() {
      var sx = 0, sy = 0;
      if (shake > 0) {
        sx = rnd(-shake, shake) * 0.5;
        sy = rnd(-shake, shake) * 0.5;
      }
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.save();
      ctx.translate(sx, sy);
      drawBg();
      drawBoard();
      drawPickups();
      drawBombs();
      drawPlayer();
      drawEnemies();
      drawFlames();
      drawParticles();
      drawHud();
      drawControls();
      ctx.restore();

      if (flash > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(flash * 0.5, 0, 0.5);
        ctx.fillStyle = feverT > 0 ? '#ffe9a8' : '#ffd2e8';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      if (feverT > 0) {
        ctx.save();
        var vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.28, VW / 2, VH / 2, VH * 0.72);
        vg.addColorStop(0, 'rgba(255,212,92,0)');
        vg.addColorStop(1, 'rgba(255,180,60,0.22)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.strokeStyle = 'rgba(255,212,92,0.55)';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, VW - 8, VH - 8);
        ctx.restore();
      }
    }

    /* ---------------- 5-17. 루프/리사이즈 ---------------- */
    var k = 1;

    function resize() {
      var rect = host.getBoundingClientRect();
      var w = Math.max(1, rect.width);
      var h = Math.max(1, rect.height);
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      var scale = Math.min(w / VW, h / VH);
      k = scale;
      canvas.style.width = Math.round(VW * scale) + 'px';
      canvas.style.height = Math.round(VH * scale) + 'px';
      canvas.width = Math.max(2, Math.round(VW * scale * dpr));
      canvas.height = Math.max(2, Math.round(VH * scale * dpr));
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
      k = scale * dpr;
      ctx.imageSmoothingEnabled = true;
      bgCache = null;
    }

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
      step(dt);
      draw();
    }

    /* ---------------- 5-18. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) { return { x: -999, y: -999 }; }
      return {
        x: (clientX - r.left) / r.width * VW,
        y: (clientY - r.top) / r.height * VH
      };
    }

    function setDir(d) {
      if (!started || paused || cleared || over) { return; }
      wantDir = d;
      heldDir = d;
      if (!player.moving) {
        player.dir = d;
      }
    }

    /* 스와이프는 한 칸 이상 움직일 시간만큼 방향을 유지한다 */
    function nudgeDir(d) {
      if (!started || paused || cleared || over) { return; }
      wantDir = d;
      if (!player.moving) { player.dir = d; }
      swipeDirT = 0.30;
    }

    var swipe = null;

    function onPointerDown(e) {
      if (paused || !startVeil.hidden || !clearVeil.hidden || !overVeil.hidden || !selVeil.hidden) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      SFX.unlock();

      /* BOMB */
      if (inBox(p, BTN_BOMB)) {
        placeBomb(true);
        e.preventDefault();
        return;
      }
      /* D-PAD */
      var pads = [
        [BTN_UP, 0], [BTN_LEFT, 3], [BTN_RIGHT, 1], [BTN_DOWN, 2]
      ];
      for (var i = 0; i < pads.length; i++) {
        if (inBox(p, pads[i][0])) {
          setDir(pads[i][1]);
          player.dir = pads[i][1];
          e.preventDefault();
          return;
        }
      }
      /* 보드 스와이프 시작 */
      if (inBoard(p)) {
        swipe = { x: p.x, y: p.y, t: performance.now() };
      }
      e.preventDefault();
    }

    function onPointerMove(e) {
      if (!swipe) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      var dx = p.x - swipe.x;
      var dy = p.y - swipe.y;
      if (Math.abs(dx) < 26 && Math.abs(dy) < 26) { return; }
      if (Math.abs(dx) > Math.abs(dy)) {
        nudgeDir(dx > 0 ? 1 : 3);
      } else {
        nudgeDir(dy > 0 ? 2 : 0);
      }
      swipe = { x: p.x, y: p.y, t: performance.now() };
      e.preventDefault();
    }

    function onPointerUp(e) {
      /* 스와이프 직후에는 한 칸 이동할 시간을 주고, 그 외에는 즉시 정지 */
      swipe = null;
      if (swipeDirT > 0) { return; }
      heldDir = -1;
      if (player) { player.dir = -1; }
    }

    var KEYMAP = {
      ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3,
      w: 0, d: 1, s: 2, a: 3, W: 0, D: 1, S: 2, A: 3
    };

    function onKey(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (e.key === ' ' || e.code === 'Space') {
        if (!started || paused || cleared || over) { return; }
        placeBomb(true);
        e.preventDefault();
        return;
      }
      var d = KEYMAP[e.key];
      if (d === undefined) { return; }
      if (!started || paused || cleared || over) { return; }
      setDir(d);
      player.dir = d;
      e.preventDefault();
    }

    function onKeyUp(e) {
      var d = KEYMAP[e.key];
      if (d === undefined) { return; }
      if (heldDir === d) {
        heldDir = -1;
        player.dir = -1;
      }
    }

    function onVisibility() {
      if (document.hidden && started && !cleared && !over) {
        if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(true); }
        setPaused(true);
      }
    }

    /* ---------------- 5-19. 일시정지/시작/재시작 ---------------- */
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

    function togglePause() {
      if (!started || cleared || over) { return; }
      setPaused(!paused);
    }

    function startRun() {
      started = true;
      startVeil.hidden = true;
      selVeil.hidden = true;
      clearVeil.hidden = true;
      overVeil.hidden = true;
      SFX.unlock();
      SFX.ui();
      lastTs = 0;
    }

    function resetRun() {
      score = 0;
      runScore = 0;
      lives = 3;
      kills = 0;
      totalKills = 0;
      stageTime = 0;
      runTime = 0;
      coinBank = 0;
      clearedFlags = [];
      feverT = 0;
      chain = 0;
      chainT = 0;
      startVeil.hidden = false;
      clearVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      selVeil.hidden = true;
      started = false;
      paused = false;
      cleared = false;
      over = false;
      loadStage(0);
    }

    /* ---------------- 5-20. 스테이지 선택 ---------------- */
    function buildSelect() {
      selGrid.textContent = '';
      for (var i = 0; i < STAGE_DEFS.length; i++) {
        (function (idx) {
          var b = el('button', 'nba-sbtn' + (idx === stageIdx ? ' now' : '') +
            (clearedFlags[idx] ? ' done' : ''));
          b.type = 'button';
          b.appendChild(el('span', '', String(idx + 1) + '. ' + STAGE_DEFS[idx].name));
          b.appendChild(el('small', '', '적 ' + STAGE_DEFS[idx].enemies +
            (clearedFlags[idx] ? ' · CLEAR' : '')));
          b.addEventListener('click', function () {
            loadStage(idx);
            startRun();
          });
          selGrid.appendChild(b);
        })(i);
      }
    }

    function openSelect() {
      buildSelect();
      selVeil.hidden = false;
    }

    /* ---------------- 5-21. 정리/공개 ---------------- */
    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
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
      bombs.length = 0;
      flames.length = 0;
      pickups.length = 0;
      enemies.length = 0;
      parts.length = 0;
      texts.length = 0;
      rings.length = 0;
      bgCache = null;
    }

    /* ---------------- 5-22. 이벤트 연결 ---------------- */
    startBtn.addEventListener('click', function () { startRun(); });
    selBtn.addEventListener('click', function () { openSelect(); });
    selClose.addEventListener('click', function () { selVeil.hidden = true; });
    resumeBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      setPaused(false);
    });
    pauseRestartBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      setPaused(false);
      resetRun();
    });
    pauseQuitBtn.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); }
      else if (typeof A.exit === 'function') { A.exit(); }
    });
    nextBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      if (stageIdx + 1 >= STAGE_DEFS.length) {
        resetRun();
      } else {
        loadStage(stageIdx + 1);
        started = true;
        lastTs = 0;
      }
    });
    retryBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      loadStage(stageIdx);
      started = true;
      lastTs = 0;
    });
    clearSelBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      openSelect();
    });
    overRetry.addEventListener('click', function () {
      overVeil.hidden = true;
      resetRun();
      startRun();
    });
    overSelect.addEventListener('click', function () {
      overVeil.hidden = true;
      score = 0; runScore = 0; lives = 3; totalKills = 0; coinBank = 0;
      openSelect();
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    resize();
    loadStage(0);
    startVeil.hidden = false;
    clearVeil.hidden = true;
    overVeil.hidden = true;
    pauseVeil.hidden = true;
    selVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 5-23. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: function () { resetRun(); },
      resize: resize,
      __qa: function () {
        return {
          started: started,
          paused: paused,
          cleared: cleared,
          over: over,
          stage: stageIdx + 1,
          score: score,
          best: (typeof A.getBest === 'function' ? A.getBest() : 0),
          lives: lives,
          kills: totalKills,
          enemies: enemies.length,
          bombs: bombs.length,
          flames: flames.length,
          pickups: pickups.length,
          gateOpen: gateOpen,
          fever: Math.round(feverT * 10) / 10,
          chain: chain,
          power: player.power,
          maxBombs: player.maxBombs,
          speed: Math.round(player.speed * 10) / 10,
          player: { r: player.r, c: player.c, moving: player.moving, invuln: Math.round(player.invuln * 10) / 10 },
          fps: Math.round(fpsAvg)
        };
      },
      __qaMove: function (dir, steps) {
        var n = steps || 1;
        for (var i = 0; i < n; i++) {
          var v = dirVec(dir);
          var nr = player.r + v.dr, nc = player.c + v.dc;
          if (!walkable(nr, nc)) { return false; }
          player.pr = player.r; player.pc = player.c;
          player.r = nr; player.c = nc;
          player.moving = false; player.prog = 0;
          var pk = pickupAt(nr, nc);
          if (pk) { collectPickup(pk); }
          if (gateOpen && nr === GATE_R && nc === GATE_C) { stageClear(); }
        }
        return true;
      },
      __qaBomb: function () { return placeBomb(true); },
      __qaCollect: function (type) {
        collectPickup({ r: player.r, c: player.c, type: type, t: 0, life: 18, born: 0 });
      },
      __qaBombAt: function (r, c, power) {
        bombs.push({
          r: r, c: c, t: BOMB_FUSE, max: BOMB_FUSE,
          power: power || 1, pierce: feverT > 0, owner: 'p', landed: 0
        });
        return true;
      },
      __qaDetonate: function () {
        if (bombs.length) { detonate(bombs[0], 0); return true; }
        return false;
      },
      __qaKillAll: function () {
        while (enemies.length) { killEnemy(enemies[0], true); }
      },
      __qaKillOne: function () {
        if (enemies.length) { killEnemy(enemies[0], true); return true; }
        return false;
      },
      __qaFever: function () {
        startFever();
      },
      __qaTeleport: function (r, c) {
        player.r = r; player.c = c; player.pr = r; player.pc = c;
        player.moving = false; player.prog = 0;
        if (gateOpen && r === GATE_R && c === GATE_C) { stageClear(); }
      },
      __qaDamage: function () { player.invuln = 0; hitPlayer(); },
      __qaHit: function () { player.invuln = 0; hitPlayer(); },
      __qaOpenGate: function () { openGate(); },
      __qaGrid: function () { return grid.map(function (row) { return row.join(''); }); },
      __qaStage: function (i) { loadStage(i); started = true; clearVeil.hidden = true; startVeil.hidden = true; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 6. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'bomber-arena',
    name: '네온 봄버 아레나: 미로 폭파',
    icon: '\uD83E\uDDE8',
    genre: '액션',
    desc: '네온 미로에서 폭탄을 설치해 적 봇을 폭파하는 아케이드. 블록을 부수면 FIRE+1·BOMB+1·SPEED 파워업, 폭탄이 폭탄을 맞으면 즉시 유폭, 3킬 콤보로 CHAIN BLAST FEVER(8초 ×2·관통 슈퍼 폭탄). 20개 스테이지, 점점 똑똑해지는 적 AI.',
    accents: ['#ff4fd8', '#ff9a3c'],
    keywords: '봄버 봄버맨 폭탄 폭파 미로 아레나 네온 bomber bomb maze blast chain fever',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
