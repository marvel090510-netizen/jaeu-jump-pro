/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON ALCHEMY LAB — ELEMENT FUSION  (id: neon-alchemy)
 * ----------------------------------------------------------------------------
 *  v4.7 신작 2호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  보드        : 6 x 7 네온 비커 격자
 *
 *  규칙
 *    · 같은 등급 원소 구슬을 8방향 인접으로 한붓그리기 (3개 이상)
 *    · 손을 떼면 마지막 칸에 상위 원소(+1단계) 탄생 : H₂ → He → Li → … → Ne
 *    · 4개 이상 연결 → 주변 4칸 스플래시 합성(+1) · 6개 이상 → 같은 등급 전체 공명 폭발
 *    · 4연속 콤보 체인 → FUSION FEVER 3턴 (2개만 이어도 합성 · ×2 · 골든 비커)
 *    · 스테이지 모드 : 제한 턴 안에 목표 원소 단계 달성 → 클리어
 *    · 무한 연금 모드 : 최고 원소 / 하이스코어 도전
 *
 *  연출
 *    · 정적 실험실 배경 캐시 · 오브 스프라이트 캐시(60fps) · 합성 스플래시/공명 링
 *    · 비커 거품 파티클 · WebAudio 유리/합성/공명 사운드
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

  var COLS = 6;
  var ROWS = 7;
  var CELL = 68;
  var BOARD = { x: 36, y: 150, w: COLS * CELL, h: ROWS * CELL };

  var BTN_HINT = { x: 36, y: 700, w: 128, h: 54 };
  var BTN_RESET = { x: 176, y: 700, w: 128, h: 54 };
  var BTN_SELECT = { x: 316, y: 700, w: 128, h: 54 };

  var ENERGY = { x: 36, y: 676, w: 408, h: 14 };

  var MAX_TIER = 10;
  var FEVER_CHAIN = 4;
  var FEVER_TURNS = 3;
  var HINT_MAX = 3;
  var HINT_COST = 25;
  var INF_MOVES = 45;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var TIERS = [
    null,
    { sym: 'H\u2082', name: '수소', color: '#4de8ff', deep: '#0a3d4d' },
    { sym: 'He', name: '헬륨', color: '#5aa8ff', deep: '#0b2c55' },
    { sym: 'Li', name: '리튬', color: '#7f7bff', deep: '#201a55' },
    { sym: 'Be', name: '베릴륨', color: '#a98bff', deep: '#2a1a55' },
    { sym: 'B', name: '붕소', color: '#d06bff', deep: '#3a1450' },
    { sym: 'C', name: '탄소', color: '#ff4fd8', deep: '#4a0c3c' },
    { sym: 'N', name: '질소', color: '#ff5aa8', deep: '#4d0a28' },
    { sym: 'O', name: '산소', color: '#ff8a5c', deep: '#4d1a0c' },
    { sym: 'F', name: '플루오린', color: '#ffb03c', deep: '#4d2c08' },
    { sym: 'Ne', name: '네온 스타 코어', color: '#ffd45c', deep: '#4d3608' }
  ];

  var STAGES = [
    { name: '첫 번째 비커', target: 3, moves: 20, blocks: [] },
    { name: '수소의 방울', target: 3, moves: 18, blocks: [[0, 5], [6, 0]] },
    { name: '리튬의 빛', target: 4, moves: 20, blocks: [] },
    { name: '베릴륨 합성', target: 4, moves: 18, blocks: [[3, 2], [3, 3], [0, 0]] },
    { name: '붕소 반응로', target: 5, moves: 20, blocks: [[1, 0], [5, 5]] },
    { name: '탄소 결정', target: 5, moves: 20, blocks: [[0, 5], [1, 5], [5, 0], [6, 0]] },
    { name: '질소 폭풍', target: 6, moves: 20, blocks: [[3, 2], [3, 3]] },
    { name: '산소 공명', target: 6, moves: 20, blocks: [[0, 0], [0, 5], [3, 2], [3, 3], [6, 2]] },
    { name: '플루오린 코어', target: 7, moves: 22, blocks: [[1, 3], [5, 2]] },
    { name: '네온 전야', target: 7, moves: 20, blocks: [[0, 0], [0, 5], [3, 2], [3, 3], [6, 0], [6, 5]] },
    { name: '스타 코어 직전', target: 8, moves: 24, blocks: [[0, 2], [6, 3]] },
    { name: '네온 스타 코어', target: 9, moves: 26, blocks: [[0, 2], [0, 3], [3, 0], [3, 5], [6, 2], [6, 3]] },
    { name: '재결정 회랑', target: 5, moves: 18, blocks: [[2, 2], [4, 3]] },
    { name: '플루오린 폭주', target: 6, moves: 18, blocks: [[0, 0], [6, 5], [3, 3]] },
    { name: '네온 재림', target: 7, moves: 20, blocks: [[1, 1], [1, 4], [5, 2]] },
    { name: '공명 과부하', target: 7, moves: 18, blocks: [[0, 2], [6, 3], [3, 0], [3, 5]] },
    { name: '스타 시드', target: 8, moves: 22, blocks: [[2, 2], [4, 3], [0, 5]] },
    { name: '임계 합성', target: 8, moves: 20, blocks: [[0, 0], [0, 5], [3, 2], [3, 3], [6, 0]] },
    { name: '네온 피날레', target: 9, moves: 26, blocks: [[1, 2], [5, 3]] },
    { name: '코어 오버클럭', target: 9, moves: 28, blocks: [[0, 2], [0, 3], [3, 0], [3, 5], [6, 2], [6, 3]] }
  ];

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeOutBack(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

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

  function hexA(hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var r = parseInt(h.slice(0, 2), 16);
    var g = parseInt(h.slice(2, 4), 16);
    var b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  /* ==========================================================================
   * 2. 사운드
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
          master.gain.value = 0.34;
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
      var len = Math.floor(c.sampleRate * 1.1);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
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

    function fizz(dur, vol, f1, f2) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime;
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(f1, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(80, f2), t0 + dur);
      f.Q.value = 0.9;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.12), t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }

    function unlock() { ac(); }
    function pick() {
      tone(880, 0.06, 'sine', 0.05, 980);
    }
    function link(step) {
      var base = 523.3 * Math.pow(1.0595, Math.min(12, step || 0));
      tone(base, 0.07, 'triangle', 0.045, base * 1.02);
    }
    function fizzle() {
      fizz(0.22, 0.10, 1800, 500);
    }
    function fuse(tier) {
      var t = clamp(tier || 1, 1, MAX_TIER);
      var freq = 330 + t * 58;
      tone(freq, 0.20, 'triangle', 0.11, freq * 1.5);
      tone(freq * 1.5, 0.24, 'sine', 0.08, freq * 1.98, 0.04);
      fizz(0.20, 0.07, 1200 + t * 220, 500);
    }
    function splash() {
      tone(392, 0.14, 'sine', 0.08, 784);
      tone(587.3, 0.18, 'triangle', 0.06, 1174.7, 0.03);
      fizz(0.24, 0.08, 2400, 900);
    }
    function resonance() {
      var seq = [261.6, 392.0, 523.3, 784.0, 1046.5];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.36, 'triangle', 0.10, seq[i] * 1.005, i * 0.05);
      }
      fizz(0.55, 0.18, 3000, 220);
    }
    function fever() {
      var seq = [523.3, 659.3, 784.0, 1046.5, 1318.5, 1568.0, 2093.0];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.28, 'triangle', 0.085, seq[i] * 1.01, i * 0.055);
      }
      fizz(0.5, 0.10, 400, 3600);
    }
    function hint() {
      tone(1046.5, 0.09, 'sine', 0.06, 1200);
      tone(1318.5, 0.12, 'sine', 0.05, 1400, 0.06);
    }
    function shuffleSfx() {
      fizz(0.36, 0.14, 600, 2400);
      tone(196, 0.22, 'sawtooth', 0.05, 392);
    }
    function clear() {
      var seq = [523.3, 659.3, 784.0, 1046.5, 1318.5];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.34, 'triangle', 0.10, seq[i] * 1.002, i * 0.10);
      }
      fizz(0.6, 0.08, 800, 4000);
    }
    function fail() {
      var seq = [392.0, 329.6, 261.6];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.32, 'triangle', 0.09, seq[i] * 0.99, i * 0.12);
      }
    }
    function coin() {
      tone(1046.5, 0.08, 'square', 0.05, 1046.5);
      tone(1568.0, 0.13, 'sine', 0.06, 1568.0, 0.05);
    }
    function gold() {
      tone(1568.0, 0.12, 'sine', 0.08, 2093.0);
      tone(2093.0, 0.18, 'triangle', 0.05, 2637.0, 0.05);
    }

    return {
      unlock: unlock, pick: pick, link: link, fizzle: fizzle, fuse: fuse,
      splash: splash, resonance: resonance, fever: fever, hint: hint,
      shuffle: shuffleSfx, clear: clear, fail: fail, coin: coin, gold: gold
    };
  }

  /* ==========================================================================
   * 3. 허브 카드 프리뷰 — 비커 격자와 합성 경로
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) * 0.001;

    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0a1e');
    g.addColorStop(0.55, '#12102e');
    g.addColorStop(1, '#05060f');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 실험실 선반 실루엣 */
    c2.strokeStyle = 'rgba(77,232,255,0.13)';
    c2.lineWidth = 1;
    for (var i = 0; i < 5; i++) {
      var yy = h * 0.16 + i * h * 0.13;
      c2.beginPath(); c2.moveTo(0, yy); c2.lineTo(w, yy); c2.stroke();
    }

    var cols = 5, rows = 4;
    var cell = Math.min(w / 6.0, h / 5.2);
    var ox = (w - cell * cols) / 2;
    var oy = (h - cell * rows) / 2 + cell * 0.12;

    c2.fillStyle = 'rgba(10,24,40,0.7)';
    roundRect(c2, ox - cell * 0.22, oy - cell * 0.22, cell * (cols + 0.44), cell * (rows + 0.44), cell * 0.24);
    c2.fill();
    c2.strokeStyle = 'rgba(77,232,255,0.28)';
    c2.lineWidth = 1.4;
    c2.stroke();

    var pal = ['#4de8ff', '#5aa8ff', '#a98bff', '#ff4fd8', '#ffb03c'];
    var map = [
      [2, 2, 1, 3, 1],
      [1, 2, 1, 3, 2],
      [3, 1, 2, 1, 3],
      [1, 3, 1, 2, 1]
    ];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var tier = map[r][c];
        var cx = ox + c * cell + cell / 2;
        var cy = oy + r * cell + cell / 2 + Math.sin(t * 2 + r + c) * cell * 0.02;
        var rr = cell * 0.32;
        var col = pal[Math.min(pal.length - 1, tier - 1)];
        var og = c2.createRadialGradient(cx - rr * 0.3, cy - rr * 0.3, rr * 0.15, cx, cy, rr);
        og.addColorStop(0, '#ffffff');
        og.addColorStop(0.35, col);
        og.addColorStop(1, 'rgba(6,10,24,0.9)');
        c2.fillStyle = og;
        c2.beginPath(); c2.arc(cx, cy, rr, 0, TAU); c2.fill();
        c2.strokeStyle = 'rgba(255,255,255,0.55)';
        c2.lineWidth = 1;
        c2.beginPath(); c2.arc(cx, cy, rr, 0, TAU); c2.stroke();
      }
    }

    /* 합성 경로 3개 */
    var path = [[2, 1], [2, 2], [3, 2]];
    c2.strokeStyle = 'rgba(77,232,255,0.9)';
    c2.lineWidth = cell * 0.10;
    c2.lineCap = 'round';
    c2.lineJoin = 'round';
    c2.beginPath();
    for (var p = 0; p < path.length; p++) {
      var px = ox + path[p][1] * cell + cell / 2;
      var py = oy + path[p][0] * cell + cell / 2;
      if (p === 0) { c2.moveTo(px, py); } else { c2.lineTo(px, py); }
    }
    c2.stroke();

    /* 마지막 칸 상위 원소 */
    var lx = ox + path[2][1] * cell + cell / 2;
    var ly = oy + path[2][0] * cell + cell / 2;
    var pulse = 0.5 + 0.5 * Math.sin(t * 4);
    c2.strokeStyle = 'rgba(255,212,92,' + (0.5 + pulse * 0.5) + ')';
    c2.lineWidth = 2;
    c2.beginPath(); c2.arc(lx, ly, cell * 0.42 + pulse * 2, 0, TAU); c2.stroke();
    c2.fillStyle = 'rgba(255,212,92,0.16)';
    c2.beginPath(); c2.arc(lx, ly, cell * 0.42, 0, TAU); c2.fill();

    c2.fillStyle = 'rgba(255,243,176,0.95)';
    c2.font = '800 ' + Math.round(cell * 0.30) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.textBaseline = 'middle';
    c2.fillText('+1', lx, ly);
  }

  /* ==========================================================================
   * 4. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 4-1. 스타일 ---------------- */
    var CSS = [
      '.nal-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060f;font-family:', FONT, ';}',
      '.nal-host [hidden]{display:none !important;}',
      '.nal-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nal-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:16px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(169,139,255,0.18),',
      'rgba(5,6,15,0.9) 55%,rgba(5,6,15,0.97));}',
      '.nal-card{width:min(436px,100%);max-height:96%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(18,16,44,0.97),rgba(6,7,18,0.98));',
      'border:1.5px solid rgba(169,139,255,0.5);box-shadow:0 0 34px rgba(169,139,255,0.2),0 0 70px rgba(77,232,255,0.12);}',
      '.nal-ico{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(169,139,255,0.75));}',
      '.nal-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nal-sub{margin-top:5px;font-size:10.5px;letter-spacing:2.2px;color:#cbb8ff;opacity:0.85;}',
      '.nal-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#cfd6ee;}',
      '.nal-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;font-size:12.5px;line-height:1.72;color:#aeb9d8;}',
      '.nal-rules li{display:flex;gap:8px;margin-bottom:3px;}',
      '.nal-rules b{color:#a98bff;font-weight:700;flex:0 0 auto;}',
      '.nal-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:14px 18px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#0a0618;cursor:pointer;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff 55%,#ff4fd8);box-shadow:0 6px 24px rgba(169,139,255,0.3);}',
      '.nal-btn:active{transform:scale(0.965);}',
      '.nal-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;border:1px solid rgba(169,139,255,0.45);',
      'background:rgba(169,139,255,0.08);color:#e6ddff;font-size:14px;font-weight:700;cursor:pointer;}',
      '.nal-btn2:active{transform:scale(0.97);}',
      '.nal-note{margin-top:10px;font-size:11px;line-height:1.6;color:#8b8fae;}',
      '.nal-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
      '.nal-stat{padding:10px 8px;border-radius:12px;background:rgba(169,139,255,0.08);border:1px solid rgba(169,139,255,0.2);}',
      '.nal-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#c3b6e8;}',
      '.nal-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nal-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;color:#ffe08a;}',
      '.nal-over-title.fever{background:linear-gradient(90deg,#ffd45c,#fff3b0,#ffd45c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;text-shadow:0 0 22px rgba(255,212,92,0.4);}',
      '.nal-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px;}',
      '.nal-sbtn{padding:11px 4px;border-radius:12px;border:1px solid rgba(169,139,255,0.3);background:rgba(169,139,255,0.07);',
      'color:#ece4ff;font-size:12px;font-weight:700;cursor:pointer;}',
      '.nal-sbtn small{display:block;margin-top:3px;font-size:9.5px;color:#b9a9dd;font-weight:600;}',
      '.nal-sbtn.now{border-color:#ffd45c;box-shadow:0 0 12px rgba(255,212,92,0.35);}',
      '.nal-pause-ico{font-size:40px;}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nal-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nal-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nal-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 4-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nal-veil');
    var startCard = el('div', 'nal-card');
    startCard.appendChild(el('div', 'nal-ico', '\uD83E\uDDEA'));
    startCard.appendChild(el('div', 'nal-title', '네온 앨케미 랩'));
    startCard.appendChild(el('div', 'nal-sub', 'ELEMENT FUSION · 12 STAGES'));
    startCard.appendChild(el('div', 'nal-desc',
      '네온 비커 격자에서 같은 등급 원소를 한붓그리기로 이어 ' +
      '더 높은 원소를 합성하세요. 마지막 칸에 +1단계 원소가 탄생합니다.'));
    var rules = el('ul', 'nal-rules');
    var ruleData = [
      ['연결', '같은 원소 3개 이상 · 8방향 한붓그리기'],
      ['합성', '손을 떼면 마지막 칸이 +1단계 원소로'],
      ['스플래시', '4개 이상 연결 → 주변 4칸 +1단계'],
      ['공명', '6개 이상 연결 → 같은 등급 전체 폭발'],
      ['FEVER', '4연속 콤보 → 3턴 · 2개 합성 · ×2 · 골든'],
      ['목표', 'H₂ → He → Li → Be → B → C → N → O → F → Ne']
    ];
    for (var i = 0; i < ruleData.length; i++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[i][0]));
      li.appendChild(el('span', '', ruleData[i][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nal-btn', '\u25B6 스테이지 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    var infBtn = el('button', 'nal-btn2', '\u267E 무한 연금 모드 (45턴)');
    infBtn.type = 'button';
    startCard.appendChild(infBtn);
    var selBtn2 = el('button', 'nal-btn2', '\uD83D\uDDC2 스테이지 선택');
    selBtn2.type = 'button';
    startCard.appendChild(selBtn2);
    startCard.appendChild(el('div', 'nal-note',
      '12 스테이지 · 한 판 최대 ' + MAX_COINS + '코인 · 최고 기록은 포털에 저장'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 4-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nal-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nal-card');
    pauseCard.appendChild(el('div', 'nal-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nal-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nal-desc', '실험을 잠시 멈췄어요. 비커가 식기 전에 돌아오세요.'));
    var resumeBtn = el('button', 'nal-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nal-btn2', '\u21BA 스테이지 다시');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nal-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 4-4. 스테이지 선택 ---------------- */
    var selVeil = el('div', 'nal-veil');
    selVeil.hidden = true;
    var selCard = el('div', 'nal-card');
    selCard.appendChild(el('div', 'nal-ico', '\uD83D\uDDC2'));
    selCard.appendChild(el('div', 'nal-title', '스테이지 선택'));
    selCard.appendChild(el('div', 'nal-sub', 'SELECT EXPERIMENT'));
    var selGrid = el('div', 'nal-grid');
    var selBtns = [];
    for (var si = 0; si < STAGES.length; si++) {
      (function (idx) {
        var b = el('button', 'nal-sbtn');
        b.type = 'button';
        b.appendChild(el('b', '', (idx + 1) + ''));
        b.appendChild(el('small', '', '목표 ' + TIERS[STAGES[idx].target].sym));
        b.addEventListener('click', function () {
          selVeil.hidden = true;
          startStage(idx, true);
        });
        selGrid.appendChild(b);
        selBtns.push(b);
      })(si);
    }
    selCard.appendChild(selGrid);
    var selClose = el('button', 'nal-btn2', '\u2715 닫기');
    selClose.type = 'button';
    selCard.appendChild(selClose);
    selVeil.appendChild(selCard);
    host.appendChild(selVeil);

    /* ---------------- 4-5. 클리어 화면 ---------------- */
    var clearVeil = el('div', 'nal-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'nal-card');
    clearCard.appendChild(el('div', 'nal-ico', '\u2728'));
    var clearTitle = el('div', 'nal-title', 'STAGE CLEAR');
    clearCard.appendChild(clearTitle);
    var clearSub = el('div', 'nal-sub', 'ELEMENT SYNTHESIS COMPLETE');
    clearCard.appendChild(clearSub);
    var clearDesc = el('div', 'nal-desc', '');
    clearCard.appendChild(clearDesc);
    var clearStats = el('div', 'nal-stats');
    var clScore = el('strong', '', '0');
    var clMoves = el('strong', '', '0');
    var clTier = el('strong', '', '0');
    var clBest = el('strong', '', '0');
    var clearDefs = [['SCORE', clScore], ['남은 턴', clMoves], ['최고 원소', clTier], ['최고 기록', clBest]];
    for (var cs = 0; cs < clearDefs.length; cs++) {
      var cst = el('div', 'nal-stat');
      cst.appendChild(el('span', '', clearDefs[cs][0]));
      cst.appendChild(clearDefs[cs][1]);
      clearStats.appendChild(cst);
    }
    clearCard.appendChild(clearStats);
    var nextBtn = el('button', 'nal-btn', '\u25B6 다음 스테이지');
    nextBtn.type = 'button';
    clearCard.appendChild(nextBtn);
    var clearSelBtn = el('button', 'nal-btn2', '\uD83D\uDDC2 스테이지 선택');
    clearSelBtn.type = 'button';
    clearCard.appendChild(clearSelBtn);
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 4-6. 결과 화면 ---------------- */
    var overVeil = el('div', 'nal-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'nal-card');
    overCard.appendChild(el('div', 'nal-ico', '\uD83E\uDDEA'));
    var overTitle = el('div', 'nal-title', 'LAB SHUTDOWN');
    overCard.appendChild(overTitle);
    var overSub = el('div', 'nal-sub', 'EXPERIMENT REPORT');
    overCard.appendChild(overSub);
    var overDesc = el('div', 'nal-desc', '');
    overCard.appendChild(overDesc);
    var overStats = el('div', 'nal-stats');
    var ovScore = el('strong', '', '0');
    var ovMoves = el('strong', '', '0');
    var ovBest = el('strong', '', '0');
    var ovCoins = el('strong', '', '0');
    var overDefs = [['SCORE', ovScore], ['사용 턴', ovMoves], ['최고 원소', ovBest], ['COINS', ovCoins]];
    for (var os = 0; os < overDefs.length; os++) {
      var ost = el('div', 'nal-stat');
      ost.appendChild(el('span', '', overDefs[os][0]));
      ost.appendChild(overDefs[os][1]);
      overStats.appendChild(ost);
    }
    overCard.appendChild(overStats);
    var retryBtn = el('button', 'nal-btn', '\u21BA 다시 실험');
    retryBtn.type = 'button';
    overCard.appendChild(retryBtn);
    var overSelBtn = el('button', 'nal-btn2', '\uD83D\uDDC2 스테이지 선택');
    overSelBtn.type = 'button';
    overCard.appendChild(overSelBtn);
    var overQuitBtn = el('button', 'nal-btn2', '\u2190 포털로');
    overQuitBtn.type = 'button';
    overCard.appendChild(overQuitBtn);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 4-7. 상태 ---------------- */
    var started = false;
    var paused = false;
    var over = false;
    var cleared = false;
    var destroyed = false;
    var rafId = 0;
    var lastTs = 0;
    var fpsAcc = 0;
    var fpsFrames = 0;
    var fpsAvg = 60;
    var tGlobal = 0;

    var mode = 'stage';           /* 'stage' | 'inf' */
    var stageIdx = 0;
    var board = [];               /* board[r][c] = cell | null | blocked cell */
    var blockedMap = {};
    var movesLeft = 0;
    var movesUsed = 0;
    var score = 0;
    var bestTier = 1;
    var chain = 0;
    var bestChain = 0;
    var feverTurns = 0;
    var feverCount = 0;
    var energy = 0;
    var hintsLeft = HINT_MAX;
    var clearedStages = {};
    var path = [];
    var dragging = false;
    var hintCells = [];
    var hintT = 0;
    var shakeT = 0;
    var shakeAmp = 0;
    var flashT = 0;
    var flashColor = 'rgba(255,212,92,0.4)';
    var comboT = 0;
    var pendingTimer = 0;
    var bannerT = 0;
    var bannerText = '';
    var bannerSub = '';
    var bannerColor = '#ffd45c';

    var bubbles = [];
    var sparks = [];
    var rings = [];
    var texts = [];
    var orbs = [];                /* 스프라이트 캐시 */
    var goldOrbs = {};
    var bgCache = null;
    var boardCache = null;
    var orbPx = 0;
    var scaleK = 1;

    /* ---------------- 4-8. 원소/보드 헬퍼 ---------------- */
    function isBlocked(r, c) {
      return !!blockedMap[r + ':' + c];
    }

    function cellAt(r, c) {
      if (r < 0 || c < 0 || r >= ROWS || c >= COLS) { return null; }
      return board[r] ? board[r][c] : null;
    }

    function isPlayable(r, c) {
      var cell = cellAt(r, c);
      return !!(cell && !cell.blocked);
    }

    function makeOrb(tier) {
      return {
        tier: tier,
        gold: false,
        pop: 0,
        born: 1,
        bob: rnd(0, TAU),
        glow: 0,
        blocked: false
      };
    }

    function makeBlocked() {
      return { tier: 0, blocked: true, gold: false, pop: 0, born: 1, bob: 0, glow: 0 };
    }

    function randTier(maxTier) {
      /* 낮은 등급이 흔하지만, 상위 2단계는 조금 더 자주 (합성 사다리 확보) */
      var weights = [];
      var total = 0;
      for (var t = 1; t <= maxTier; t++) {
        var w = Math.pow(0.62, t - 1) * (t === 1 ? 1.35 : 1);
        if (t === maxTier) { w *= 2.6; }
        else if (t === maxTier - 1) { w *= 1.5; }
        weights.push(w);
        total += w;
      }
      var pick = Math.random() * total;
      for (var i = 0; i < weights.length; i++) {
        pick -= weights[i];
        if (pick <= 0) { return i + 1; }
      }
      return 1;
    }

    function spawnMaxTier() {
      if (mode === 'inf') {
        return clamp(bestTier - 1, 1, 8);
      }
      var target = STAGES[stageIdx].target;
      return clamp(target - 2, 1, 6);
    }

    function buildBoard() {
      var i, j;
      board = [];
      blockedMap = {};
      var st = (mode === 'stage') ? STAGES[stageIdx] : null;
      if (st && st.blocks) {
        for (i = 0; i < st.blocks.length; i++) {
          blockedMap[st.blocks[i][0] + ':' + st.blocks[i][1]] = true;
        }
      }
      var maxT = spawnMaxTier();
      for (i = 0; i < ROWS; i++) {
        var row = [];
        for (j = 0; j < COLS; j++) {
          if (isBlocked(i, j)) { row.push(makeBlocked()); }
          else { row.push(makeOrb(randTier(maxT))); }
        }
        board.push(row);
      }
      /* 최소 한 개의 3-연결이 생길 때까지 재생성 */
      var tries = 0;
      while (!findGroup(3) && tries < 40) {
        for (i = 0; i < ROWS; i++) {
          for (j = 0; j < COLS; j++) {
            if (!isBlocked(i, j)) { board[i][j] = makeOrb(randTier(maxT)); }
          }
        }
        tries++;
      }
      path = [];
      dragging = false;
    }

    /* ---------------- 4-9. 그룹 탐색 ---------------- */
    var NEI = [
      [-1, -1], [-1, 0], [-1, 1],
      [0, -1], [0, 1],
      [1, -1], [1, 0], [1, 1]
    ];

    function chainIn(comp, need) {
      if (!comp || comp.length < need) { return null; }
      var set = {};
      var i;
      for (i = 0; i < comp.length; i++) { set[comp[i][0] + ':' + comp[i][1]] = true; }
      var walk = [];
      var used = {};
      function dfs(r, c) {
        walk.push([r, c]);
        used[r + ':' + c] = true;
        if (walk.length >= need) { return true; }
        for (var k = 0; k < NEI.length; k++) {
          var nr = r + NEI[k][0];
          var nc = c + NEI[k][1];
          var kk = nr + ':' + nc;
          if (set[kk] && !used[kk]) {
            if (dfs(nr, nc)) { return true; }
          }
        }
        walk.pop();
        used[r + ':' + c] = false;
        return false;
      }
      if (dfs(comp[0][0], comp[0][1])) { return walk.slice(); }
      return null;
    }

    function findGroup(minLen, onlyTier) {
      var seen = {};
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var cell = cellAt(r, c);
          if (!cell || cell.blocked || seen[r + ':' + c]) { continue; }
          var tier = cell.tier;
          if (onlyTier && tier !== onlyTier) { continue; }
          var queue = [[r, c]];
          var comp = [];
          seen[r + ':' + c] = true;
          while (queue.length) {
            var cur = queue.shift();
            comp.push(cur);
            for (var k = 0; k < NEI.length; k++) {
              var nr = cur[0] + NEI[k][0];
              var nc = cur[1] + NEI[k][1];
              var ncell = cellAt(nr, nc);
              if (!ncell || ncell.blocked || seen[nr + ':' + nc]) { continue; }
              if (ncell.tier !== tier) { continue; }
              seen[nr + ':' + nc] = true;
              queue.push([nr, nc]);
            }
          }
          if (comp.length >= minLen) {
            var chain = chainIn(comp, minLen);
            if (chain) { return chain; }
          }
        }
      }
      return null;
    }

    function hasAnyMove() {
      var need = feverTurns > 0 ? 2 : 3;
      return !!findGroup(need);
    }

    /* ---------------- 4-10. 오브 스프라이트 캐시 ---------------- */
    function buildOrbSprites() {
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      orbPx = CELL;
      orbs = [];
      goldOrbs = {};
      for (var t = 1; t <= MAX_TIER; t++) {
        orbs[t] = makeOrbSprite(TIERS[t], false, dpr);
        goldOrbs[t] = makeOrbSprite(TIERS[t], true, dpr);
      }
    }

    function makeOrbSprite(def, gold, dpr) {
      var size = Math.round(CELL * dpr);
      var cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      var c2 = cv.getContext('2d');
      c2.setTransform(dpr, 0, 0, dpr, 0, 0);
      var cx = CELL / 2;
      var cy = CELL / 2;
      var r = CELL * 0.355;

      /* 외곽 글로우 */
      var gl = c2.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.5);
      gl.addColorStop(0, hexA(gold ? '#ffd45c' : def.color, 0.55));
      gl.addColorStop(1, hexA(gold ? '#ffd45c' : def.color, 0));
      c2.fillStyle = gl;
      c2.beginPath(); c2.arc(cx, cy, r * 1.5, 0, TAU); c2.fill();

      /* 몸통 */
      var body = c2.createRadialGradient(cx - r * 0.36, cy - r * 0.42, r * 0.14, cx, cy, r);
      body.addColorStop(0, '#ffffff');
      body.addColorStop(0.26, def.color);
      body.addColorStop(0.78, hexA(def.color, 0.92));
      body.addColorStop(1, def.deep);
      c2.fillStyle = body;
      c2.beginPath(); c2.arc(cx, cy, r, 0, TAU); c2.fill();

      /* 유리 테두리 */
      c2.strokeStyle = 'rgba(255,255,255,0.68)';
      c2.lineWidth = 1.4;
      c2.beginPath(); c2.arc(cx, cy, r - 0.7, 0, TAU); c2.stroke();

      /* 상단 하이라이트 */
      c2.fillStyle = 'rgba(255,255,255,0.5)';
      c2.beginPath();
      c2.ellipse(cx - r * 0.30, cy - r * 0.44, r * 0.34, r * 0.20, -0.5, 0, TAU);
      c2.fill();

      /* 골든 링 */
      if (gold) {
        c2.strokeStyle = '#fff3b0';
        c2.lineWidth = 2.6;
        c2.beginPath(); c2.arc(cx, cy, r + 2.6, 0, TAU); c2.stroke();
        c2.strokeStyle = 'rgba(255,154,60,0.85)';
        c2.lineWidth = 1.2;
        c2.beginPath(); c2.arc(cx, cy, r + 5.2, 0, TAU); c2.stroke();
      }

      /* 기호 */
      c2.fillStyle = '#f7ffff';
      c2.font = '800 ' + Math.round(CELL * (def.sym.length > 2 ? 0.24 : 0.30)) + 'px ' + FONT;
      c2.textAlign = 'center';
      c2.textBaseline = 'middle';
      c2.fillText(def.sym, cx, cy + 0.5);

      /* 등급 숫자 */
      c2.fillStyle = 'rgba(4,10,24,0.55)';
      c2.font = '800 ' + Math.round(CELL * 0.15) + 'px ' + FONT;
      c2.textAlign = 'right';
      c2.textBaseline = 'alphabetic';
      c2.fillText(String(def === TIERS[MAX_TIER] ? MAX_TIER : TIERS.indexOf(def)), cx + r * 0.72, cy + r * 0.76);

      return cv;
    }

    /* ---------------- 4-11. 배경 캐시 ---------------- */
    function buildBG() {
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      bgCache = document.createElement('canvas');
      bgCache.width = Math.round(VW * dpr);
      bgCache.height = Math.round(VH * dpr);
      var b = bgCache.getContext('2d');
      b.setTransform(dpr, 0, 0, dpr, 0, 0);

      var g = b.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#0a0820');
      g.addColorStop(0.42, '#141034');
      g.addColorStop(0.78, '#0a1024');
      g.addColorStop(1, '#04060f');
      b.fillStyle = g;
      b.fillRect(0, 0, VW, VH);

      /* 실험실 벽 타일 */
      b.strokeStyle = 'rgba(120,110,220,0.10)';
      b.lineWidth = 1;
      for (var x = 0; x <= VW; x += 40) {
        b.beginPath(); b.moveTo(x, 0); b.lineTo(x, VH); b.stroke();
      }
      for (var y = 0; y <= VH; y += 40) {
        b.beginPath(); b.moveTo(0, y); b.lineTo(VW, y); b.stroke();
      }

      /* 상단 형광등 */
      var lg = b.createLinearGradient(0, 0, 0, 120);
      lg.addColorStop(0, 'rgba(120,200,255,0.16)');
      lg.addColorStop(1, 'rgba(120,200,255,0)');
      b.fillStyle = lg;
      b.fillRect(0, 0, VW, 120);
      b.fillStyle = 'rgba(180,240,255,0.5)';
      b.fillRect(40, 8, VW - 80, 3);
      b.fillStyle = 'rgba(120,200,255,0.16)';
      b.fillRect(40, 12, VW - 80, 8);

      /* 하단 은은한 빛 */
      var bg2 = b.createRadialGradient(VW / 2, VH * 0.5, 60, VW / 2, VH * 0.5, VW * 0.85);
      bg2.addColorStop(0, 'rgba(169,139,255,0.10)');
      bg2.addColorStop(1, 'rgba(169,139,255,0)');
      b.fillStyle = bg2;
      b.fillRect(0, 0, VW, VH);

      /* 격자 슬롯 */
      boardCache = document.createElement('canvas');
      boardCache.width = Math.round(VW * dpr);
      boardCache.height = Math.round(VH * dpr);
      var bc = boardCache.getContext('2d');
      bc.setTransform(dpr, 0, 0, dpr, 0, 0);

      var bgp = bc.createLinearGradient(BOARD.x, BOARD.y, BOARD.x, BOARD.y + BOARD.h);
      bgp.addColorStop(0, 'rgba(12,20,42,0.92)');
      bgp.addColorStop(1, 'rgba(7,10,26,0.95)');
      bc.fillStyle = bgp;
      roundRect(bc, BOARD.x - 8, BOARD.y - 8, BOARD.w + 16, BOARD.h + 16, 20);
      bc.fill();
      bc.strokeStyle = 'rgba(77,232,255,0.30)';
      bc.lineWidth = 1.6;
      bc.stroke();

      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var cx = BOARD.x + c * CELL;
          var cy = BOARD.y + r * CELL;
          bc.fillStyle = (r + c) % 2 === 0 ? 'rgba(20,32,62,0.72)' : 'rgba(15,24,50,0.72)';
          roundRect(bc, cx + 3, cy + 3, CELL - 6, CELL - 6, 12);
          bc.fill();
          bc.strokeStyle = 'rgba(120,150,220,0.15)';
          bc.lineWidth = 1;
          bc.stroke();
        }
      }
    }

    /* ---------------- 4-12. 파티클 ---------------- */
    function addBubble(x, y, n, color) {
      for (var i = 0; i < n; i++) {
        if (bubbles.length > 150) { break; }
        bubbles.push({
          x: x + rnd(-12, 12), y: y + rnd(-10, 10),
          r: rnd(1.2, 4.2), vy: rnd(-70, -22),
          life: rnd(0.5, 1.3), max: 1.3, color: color || '#4de8ff'
        });
      }
    }

    function addSpark(x, y, n, color, power) {
      for (var i = 0; i < n; i++) {
        if (sparks.length > 180) { break; }
        var a = rnd(0, TAU);
        var sp = rnd(30, power || 180);
        sparks.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: rnd(0.25, 0.8), max: 0.8, size: rnd(1.2, 3.2), color: color || '#4de8ff'
        });
      }
    }

    function addRing(x, y, color, size, maxSize) {
      rings.push({ x: x, y: y, color: color || '#4de8ff', r: size || 8, max: maxSize || 70, life: 0.7, maxLife: 0.7 });
    }

    function showBanner(text, sub, color, dur) {
      bannerText = text;
      bannerSub = sub || '';
      bannerColor = color || '#ffd45c';
      bannerT = dur || 1.8;
    }

    function addText(x, y, text, color, size, life) {
      if (texts.length > 26) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color || '#c8faff',
        size: size || 16, life: life || 1.0, max: life || 1.0, vy: -30
      });
    }

    /* ---------------- 4-13. 합성 로직 ---------------- */
    function cellsCenter(r, c) {
      return { x: BOARD.x + c * CELL + CELL / 2, y: BOARD.y + r * CELL + CELL / 2 };
    }

    function checkTarget() {
      if (mode !== 'stage') {
        return false;
      }
      var target = STAGES[stageIdx].target;
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var cell = cellAt(r, c);
          if (cell && !cell.blocked && cell.tier >= target) {
            stageClear(r, c);
            return true;
          }
        }
      }
      return false;
    }

    function stageClear(r, c) {
      if (cleared) { return; }
      cleared = true;
      var bonus = movesLeft * 50;
      score += bonus;
      if (typeof A.addCoins === 'function') {
        A.addCoins(3 + Math.floor((stageIdx + 1) / 3), '앨케미 스테이지');
      }
      if (typeof A.setBest === 'function') { A.setBest(Math.round(score)); }
      SFX.clear();

      var center = cellsCenter(r, c);
      addRing(center.x, center.y, '#ffd45c', 10, 150);
      addRing(center.x, center.y, '#4de8ff', 6, 110);
      addSpark(center.x, center.y, 50, '#ffd45c', 320);
      addBubble(center.x, center.y, 26, '#ffd45c');
      showBanner('STAGE CLEAR!', '+' + fmt(bonus) + ' TURN BONUS · 남은 ' + movesLeft + '턴', '#ffd45c', 2.2);
      flashT = 0.5;
      flashColor = 'rgba(255,212,92,0.32)';
      shakeT = 0.4;
      shakeAmp = 7;

      clearTitle.textContent = 'STAGE ' + (stageIdx + 1) + ' CLEAR';
      clearDesc.textContent = '목표 원소 ' + TIERS[STAGES[stageIdx].target].sym +
        ' 달성! 남은 ' + movesLeft + '턴 × 50 = +' + fmt(bonus) + '점 보너스.';
      clScore.textContent = fmt(score);
      clMoves.textContent = String(movesLeft);
      clTier.textContent = TIERS[Math.min(MAX_TIER, bestTier)].sym;
      var prev = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;
      clBest.textContent = fmt(Math.max(prev, score));
      nextBtn.textContent = (stageIdx + 1 >= STAGES.length) ? '\u267E 무한 연금 도전' : '\u25B6 다음 스테이지';
      clearedStages[stageIdx] = true;
      pendingTimer = window.setTimeout(function () {
        pendingTimer = 0;
        if (!destroyed) { clearVeil.hidden = false; }
      }, 620);
    }

    function spawnGold(count) {
      var candidates = [];
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var cell = cellAt(r, c);
          if (cell && !cell.blocked && !cell.gold) { candidates.push([r, c]); }
        }
      }
      for (var i = 0; i < count && candidates.length; i++) {
        var idx = randi(0, candidates.length - 1);
        var rc = candidates.splice(idx, 1)[0];
        var cl = cellAt(rc[0], rc[1]);
        cl.gold = true;
        cl.glow = 1;
        var p = cellsCenter(rc[0], rc[1]);
        addSpark(p.x, p.y, 10, '#ffd45c', 140);
      }
    }

    function startFever() {
      feverTurns = FEVER_TURNS;
      feverCount++;
      chain = 0;
      bestChain = Math.max(bestChain, FEVER_CHAIN);
      spawnGold(3);
      showBanner('FUSION FEVER!', '3턴 · 2개 합성 · 점수 ×2 · 골든 비커', '#ffd45c', 1.9);
      addRing(VW / 2, 320, '#ffd45c', 20, 260);
      addSpark(VW / 2, 320, 40, '#ffd45c', 280);
      flashT = 0.45;
      flashColor = 'rgba(255,212,92,0.28)';
      SFX.fever();
    }

    function endFever() {
      feverTurns = 0;
      addText(VW / 2, 320, 'FEVER OVER', '#ffd45c', 16, 0.9);
    }

    function gravity() {
      for (var c = 0; c < COLS; c++) {
        var segStart = 0;
        for (var r = 0; r <= ROWS; r++) {
          if (r === ROWS || (board[r] && board[r][c] && board[r][c].blocked)) {
            compactSegment(c, segStart, r - 1);
            segStart = r + 1;
          }
        }
      }
    }

    function compactSegment(c, top, bottom) {
      if (bottom < top) { return; }
      var stack = [];
      var r;
      for (r = top; r <= bottom; r++) {
        var cell = board[r][c];
        if (cell && !cell.blocked) { stack.push(cell); }
      }
      var maxT = spawnMaxTier();
      var idx = stack.length - 1;
      for (r = bottom; r >= top; r--) {
        if (idx >= 0) {
          board[r][c] = stack[idx];
          idx--;
        } else {
          var n = makeOrb(randTier(maxT));
          n.born = 0;
          n.pop = 0.55;
          board[r][c] = n;
        }
      }
    }

    function resolvePath() {
      if (!dragging) { return; }
      dragging = false;
      var minLen = feverTurns > 0 ? 2 : 3;
      if (path.length < minLen) {
        if (path.length > 0) { SFX.fizzle(); }
        for (var q = 0; q < path.length; q++) {
          var pc = cellAt(path[q][0], path[q][1]);
          if (pc) { pc.glow = Math.max(pc.glow, 0.4); }
        }
        path = [];
        return;
      }

      var tier = cellAt(path[0][0], path[0][1]).tier;
      var last = path[path.length - 1];
      var finalCell = cellAt(last[0], last[1]);
      var isGold = !!finalCell.gold;
      var gain = 1 + (isGold ? 1 : 0);
      var newTier = Math.min(MAX_TIER, tier + gain);
      var mult = feverTurns > 0 ? 2 : 1;

      /* 점수 */
      var base = path.length * (12 + tier * 7) + newTier * 55 + (isGold ? 120 : 0);
      var chainBonus = 1 + chain * 0.12;
      var pts = Math.round(base * chainBonus * mult);
      score += pts;

      /* 경로 오브 제거 + 파티클 */
      var i;
      for (i = 0; i < path.length - 1; i++) {
        var rc = path[i];
        var cell = cellAt(rc[0], rc[1]);
        if (!cell) { continue; }
        var p = cellsCenter(rc[0], rc[1]);
        addSpark(p.x, p.y, 7, TIERS[cell.tier].color, 140);
        addBubble(p.x, p.y, 5, TIERS[cell.tier].color);
        board[rc[0]][rc[1]] = null;
      }

      /* 마지막 칸 → 상위 원소 */
      var lc = cellsCenter(last[0], last[1]);
      finalCell.tier = newTier;
      finalCell.gold = false;
      finalCell.pop = 1;
      finalCell.glow = 1;
      addRing(lc.x, lc.y, TIERS[newTier].color, 10, 58 + newTier * 4);
      addSpark(lc.x, lc.y, 14 + newTier, TIERS[newTier].color, 200 + newTier * 12);
      addBubble(lc.x, lc.y, 8, TIERS[newTier].color);
      var lty = lc.y - 44;
      if (lty < 176) { lty = lc.y + 52; }
      if (isGold) {
        addText(lc.x, lty, 'GOLD +2', '#ffd45c', 14, 0.9);
        SFX.gold();
      }
      SFX.fuse(newTier);

      if (newTier > bestTier) {
        bestTier = newTier;
        addText(VW / 2, 140, 'NEW ' + TIERS[newTier].sym + ' ' + TIERS[newTier].name, TIERS[newTier].color, 13, 1.1);
      }
      if (newTier >= MAX_TIER) {
        score += 2000 * mult;
        addText(VW / 2, BOARD.y - 18, 'NEON STAR CORE! +' + fmt(2000 * mult), '#ffd45c', 20, 1.6);
        addRing(lc.x, lc.y, '#fff3b0', 20, 200);
        flashT = 0.5;
        flashColor = 'rgba(255,212,92,0.3)';
        shakeT = 0.35;
        shakeAmp = 6;
        SFX.coin();
      }

      /* 4개 이상 스플래시 */
      if (path.length >= 4) {
        var splashN = 0;
        for (i = 0; i < 4; i++) {
          var nr = last[0] + (i === 0 ? -1 : i === 1 ? 1 : 0);
          var nc = last[1] + (i === 2 ? -1 : i === 3 ? 1 : 0);
          var ncell = cellAt(nr, nc);
          if (!ncell || ncell.blocked) { continue; }
          if (ncell.tier < MAX_TIER) {
            ncell.tier = ncell.tier + 1;
            ncell.pop = 1;
            ncell.glow = 1;
            splashN++;
            var np = cellsCenter(nr, nc);
            addSpark(np.x, np.y, 6, TIERS[ncell.tier].color, 130);
            addRing(np.x, np.y, TIERS[ncell.tier].color, 4, 34);
            if (ncell.tier > bestTier) { bestTier = ncell.tier; }
          }
        }
        if (splashN > 0) {
          addText(lc.x, lc.y + 34, 'SPLASH ×' + splashN, '#8dffc0', 14, 0.9);
          SFX.splash();
        }
      }

      /* 6개 이상 공명 폭발 */
      if (path.length >= 6) {
        var boom = 0;
        for (var br = 0; br < ROWS; br++) {
          for (var bc = 0; bc < COLS; bc++) {
            var bcell = cellAt(br, bc);
            if (!bcell || bcell.blocked) { continue; }
            if (bcell.tier === tier) {
              if (br === last[0] && bc === last[1]) { continue; }
              var bp = cellsCenter(br, bc);
              addSpark(bp.x, bp.y, 6, TIERS[tier].color, 160);
              addBubble(bp.x, bp.y, 4, TIERS[tier].color);
              board[br][bc] = null;
              boom++;
            }
          }
        }
        if (boom > 0) {
          score += boom * 30 * mult;
          addRing(lc.x, lc.y, TIERS[tier].color, 20, 240);
          addText(VW / 2, BOARD.y + BOARD.h * 0.55, 'RESONANCE ×' + boom + ' +' + fmt(boom * 30 * mult), TIERS[tier].color, 18, 1.3);
          flashT = 0.3;
          flashColor = hexA(TIERS[tier].color, 0.26);
          shakeT = 0.3;
          shakeAmp = 6;
          SFX.resonance();
        }
      }

      /* 턴 / 콤보 / 에너지 */
      movesLeft = Math.max(0, movesLeft - 1);
      movesUsed++;
      chain++;
      comboT = 1.6;
      bestChain = Math.max(bestChain, chain);

      energy = Math.min(100, energy + path.length * 5 + newTier * 2);
      if (energy >= 100) {
        energy = 0;
        movesLeft += 2;
        addText(VW / 2, BOARD.y - 18, 'ENERGY OVERFLOW +2 TURN', '#8dffc0', 15, 1.3);
        SFX.coin();
      }

      path = [];
      gravity();

      if (feverTurns > 0) {
        feverTurns--;
        if (feverTurns > 0) {
          spawnGold(1);
        } else {
          endFever();
        }
      } else if (chain >= FEVER_CHAIN) {
        startFever();
      }

      /* 목표 달성? */
      var done = checkTarget();
      if (done) { return; }

      /* 이동 불가 → 셔플 */
      if (!hasAnyMove()) {
        doShuffle();
      }

      if (movesLeft <= 0) {
        runOver();
      }
    }

    function doShuffle(silent) {
      var maxT = spawnMaxTier();
      var guard = 0;
      do {
        for (var r = 0; r < ROWS; r++) {
          for (var c = 0; c < COLS; c++) {
            var cell = cellAt(r, c);
            if (cell && !cell.blocked) {
              cell.tier = randTier(maxT);
              cell.gold = false;
              cell.born = 0;
              cell.pop = 0.5;
            }
          }
        }
        guard++;
      } while (!hasAnyMove() && guard < 30);
      if (!silent) {
        addText(VW / 2, BOARD.y + BOARD.h * 0.5, 'NO MOVES · RESHUFFLE', '#a98bff', 17, 1.3);
        SFX.shuffle();
      }
    }

    function runOver() {
      if (over || cleared) { return; }
      over = true;
      dragging = false;
      path = [];
      SFX.fail();
      var coins = clamp(Math.round(score / 620), 1, MAX_COINS);
      if (typeof A.addCoins === 'function') { A.addCoins(coins, '앨케미 랩'); }
      if (typeof A.setBest === 'function') { A.setBest(Math.round(score)); }
      var prev = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;

      overTitle.textContent = 'TURNS OVER';
      overDesc.textContent = mode === 'inf'
        ? '무한 연금 종료! 최고 원소 ' + TIERS[bestTier].sym + ' ' + TIERS[bestTier].name + '까지 합성했어요.'
        : '턴을 모두 사용했어요. 목표는 ' + TIERS[STAGES[stageIdx].target].sym + ' 였습니다.';
      ovScore.textContent = fmt(score);
      ovMoves.textContent = String(movesUsed);
      ovBest.textContent = TIERS[bestTier].sym;
      ovCoins.textContent = '+' + coins;
      var note = overDesc.textContent + ' (최고 기록 ' + fmt(prev) + ')';
      overDesc.textContent = note;
      overVeil.hidden = false;
    }

    /* ---------------- 4-14. 스테이지 시작 ---------------- */
    function resetState() {
      if (pendingTimer) { try { window.clearTimeout(pendingTimer); } catch (e) { } pendingTimer = 0; }
      score = 0;
      bestTier = 1;
      chain = 0;
      bestChain = 0;
      feverTurns = 0;
      feverCount = 0;
      energy = 0;
      hintsLeft = HINT_MAX;
      path = [];
      dragging = false;
      hintCells = [];
      hintT = 0;
      cleared = false;
      over = false;
      movesUsed = 0;
      bubbles = [];
      sparks = [];
      rings = [];
      texts = [];
      shakeT = 0;
      flashT = 0;
      pendingTimer = 0;
      clearVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      selVeil.hidden = true;
    }

    function startStage(idx, keepScore) {
      mode = 'stage';
      stageIdx = clamp(idx, 0, STAGES.length - 1);
      if (!keepScore) {
        resetState();
      } else {
        resetState();
      }
      started = true;
      movesLeft = STAGES[stageIdx].moves;
      buildBoard();
      startVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      showBanner('STAGE ' + (stageIdx + 1), STAGES[stageIdx].name + ' · 목표 ' + TIERS[STAGES[stageIdx].target].sym, '#4de8ff', 1.7);
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var cell = cellAt(r, c);
          if (cell && !cell.blocked) { cell.pop = rnd(0.2, 0.9); }
        }
      }
    }

    function startInfinite() {
      mode = 'inf';
      resetState();
      started = true;
      movesLeft = INF_MOVES;
      buildBoard();
      startVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      showBanner('INFINITE ALCHEMY', INF_MOVES + '턴 · 최고 원소에 도전', '#ffd45c', 1.8);
    }

    function nextStage() {
      if (mode === 'inf') { startInfinite(); return; }
      if (stageIdx + 1 >= STAGES.length) {
        startInfinite();
      } else {
        startStage(stageIdx + 1, false);
      }
    }

    /* ---------------- 4-15. 힌트 ---------------- */
    function useHint() {
      if (!started || paused || over || cleared || dragging) { return; }
      if (hintsLeft <= 0) {
        addText(VW / 2, BOARD.y - 16, 'HINT 없음', '#ff5470', 14, 0.9);
        SFX.fizzle();
        return;
      }
      var group = findGroup(feverTurns > 0 ? 2 : 3);
      if (!group) {
        addText(VW / 2, BOARD.y - 16, '이동 가능한 연결이 없어요', '#ff5470', 14, 0.9);
        return;
      }
      hintsLeft--;
      hintCells = group;
      hintT = 2.4;
      score = Math.max(0, score - HINT_COST);
      addText(VW / 2, BOARD.y - 16, 'HINT -' + HINT_COST + ' (' + hintsLeft + '회)', '#ffd45c', 14, 1.0);
      SFX.hint();
    }

    /* ---------------- 4-16. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) { return { x: -999, y: -999 }; }
      return {
        x: (clientX - r.left) / r.width * VW,
        y: (clientY - r.top) / r.height * VH
      };
    }

    function cellFromPoint(p) {
      var c = Math.floor((p.x - BOARD.x) / CELL);
      var r = Math.floor((p.y - BOARD.y) / CELL);
      if (r < 0 || c < 0 || r >= ROWS || c >= COLS) { return null; }
      return { r: r, c: c };
    }

    function inBtn(p, b) {
      return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    }

    function pathIndex(r, c) {
      for (var i = 0; i < path.length; i++) {
        if (path[i][0] === r && path[i][1] === c) { return i; }
      }
      return -1;
    }

    function isAdjacent(a, b) {
      return Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1 &&
        !(a[0] === b[0] && a[1] === b[1]);
    }

    function tryStartPath(r, c) {
      var cell = cellAt(r, c);
      if (!cell || cell.blocked) { return false; }
      path = [[r, c]];
      cell.glow = 1;
      dragging = true;
      SFX.pick();
      return true;
    }

    function tryExtendPath(r, c) {
      if (!dragging || !path.length) { return; }
      var last = path[path.length - 1];
      if (last[0] === r && last[1] === c) { return; }
      /* 백트래킹: 바로 이전 칸으로 돌아가면 마지막 해제 */
      if (path.length >= 2) {
        var prev = path[path.length - 2];
        if (prev[0] === r && prev[1] === c) {
          path.pop();
          SFX.pick();
          return;
        }
      }
      if (pathIndex(r, c) >= 0) { return; }
      var cell = cellAt(r, c);
      if (!cell || cell.blocked) { return; }
      var head = cellAt(path[0][0], path[0][1]);
      if (cell.tier !== head.tier) { return; }
      if (!isAdjacent(last, [r, c])) { return; }
      path.push([r, c]);
      cell.glow = 1;
      SFX.link(path.length);
    }

    function onPointerDown(e) {
      if (e && e.button !== undefined && e.button > 0) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (e && e.cancelable) { e.preventDefault(); }
      try {
        if (canvas.setPointerCapture && e.pointerId !== undefined) {
          canvas.setPointerCapture(e.pointerId);
        }
      } catch (err) { }
      canvas._lastPos = p;

      if (!started || paused || over || cleared) {
        return;
      }
      if (inBtn(p, BTN_HINT)) { useHint(); return; }
      if (inBtn(p, BTN_RESET)) { startStage(stageIdx, false); return; }
      if (inBtn(p, BTN_SELECT)) { selVeil.hidden = false; return; }

      var rc = cellFromPoint(p);
      if (rc) { tryStartPath(rc.r, rc.c); }
    }

    function onPointerMove(e) {
      if (!dragging) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (e && e.cancelable) { e.preventDefault(); }
      var rc = cellFromPoint(p);
      if (rc) { tryExtendPath(rc.r, rc.c); }
    }

    function onPointerUp(e) {
      if (dragging) {
        if (e && e.cancelable) { e.preventDefault(); }
        resolvePath();
      }
    }

    function onPointerCancel() {
      dragging = false;
      path = [];
    }

    function onKey(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (!started || paused || over) { return; }
      if (e.key === 'h' || e.key === 'H') {
        useHint();
        e.preventDefault();
      } else if (e.key === 'r' || e.key === 'R') {
        if (mode === 'inf') { startInfinite(); } else { startStage(stageIdx, false); }
        e.preventDefault();
      } else if (e.key === 'Escape') {
        dragging = false;
        path = [];
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && !cleared && !paused) {
        if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(true); }
        setPaused(true);
      }
    }

    /* ---------------- 4-17. 일시정지 ---------------- */
    function setPaused(v) {
      v = !!v;
      if (paused === v) { return; }
      paused = v;
      pauseVeil.hidden = !v;
      if (v) { dragging = false; }
      if (!v) { lastTs = 0; }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', v ? 'true' : 'false'); }
      } catch (e) { }
    }

    function restart() {
      pauseVeil.hidden = true;
      paused = false;
      if (mode === 'inf') { startInfinite(); } else { startStage(stageIdx, false); }
      lastTs = 0;
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', 'false'); }
      } catch (e) { }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      if (pendingTimer) { try { window.clearTimeout(pendingTimer); } catch (e) { } }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      try { styleEl.parentNode && styleEl.parentNode.removeChild(styleEl); } catch (e) { }
      try { host.parentNode && host.parentNode.removeChild(host); } catch (e) { }
      board = [];
      bubbles = []; sparks = []; rings = []; texts = [];
      orbs = []; goldOrbs = {};
      bgCache = null;
      boardCache = null;
    }

    /* ---------------- 4-18. 리사이즈 ---------------- */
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
      buildOrbSprites();
    }

    /* ---------------- 4-19. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      var i;

      /* 파티클 */
      for (i = bubbles.length - 1; i >= 0; i--) {
        var bb = bubbles[i];
        bb.life -= dt;
        if (bb.life <= 0) { bubbles.splice(i, 1); continue; }
        bb.y += bb.vy * dt;
        bb.x += Math.sin(tGlobal * 3 + bb.y * 0.05) * 12 * dt;
      }
      for (i = sparks.length - 1; i >= 0; i--) {
        var sk = sparks[i];
        sk.life -= dt;
        if (sk.life <= 0) { sparks.splice(i, 1); continue; }
        sk.vx *= (1 - 1.8 * dt);
        sk.vy = sk.vy * (1 - 1.8 * dt) + 160 * dt;
        sk.x += sk.vx * dt;
        sk.y += sk.vy * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var rg = rings[i];
        rg.life -= dt;
        if (rg.life <= 0) { rings.splice(i, 1); continue; }
        rg.r = lerp(rg.r, rg.max, Math.min(1, dt * 6));
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.life -= dt;
        if (tx.life <= 0) { texts.splice(i, 1); continue; }
        tx.y += tx.vy * dt;
        tx.vy *= (1 - 1.2 * dt);
      }
      if (hintT > 0) { hintT = Math.max(0, hintT - dt); }
      if (shakeT > 0) { shakeT -= dt; if (shakeT <= 0) { shakeAmp = 0; } }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      if (comboT > 0) { comboT = Math.max(0, comboT - dt); }
      if (bannerT > 0) { bannerT = Math.max(0, bannerT - dt); }

      if (!started || paused || over) { return; }

      /* 오브 애니메이션 */
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var cell = cellAt(r, c);
          if (!cell) { continue; }
          if (cell.pop > 0) { cell.pop = Math.max(0, cell.pop - dt * 2.6); }
          if (cell.born < 1) { cell.born = Math.min(1, cell.born + dt * 3.2); }
          if (cell.glow > 0) { cell.glow = Math.max(0, cell.glow - dt * 1.4); }
        }
      }

      /* 피버 중 골든 깜빡임 */
      if (feverTurns > 0 && Math.random() < dt * 1.6) {
        spawnGold(1);
      }
    }

    /* ---------------- 4-20. 그리기 ---------------- */
    function drawBackdrop() {
      if (bgCache) {
        ctx.drawImage(bgCache, 0, 0, VW, VH);
      } else {
        ctx.fillStyle = '#05060f';
        ctx.fillRect(0, 0, VW, VH);
      }

      /* 실험실 거품 (동적, 가벼움) */
      for (var i = 0; i < 18; i++) {
        var x = ((i * 53 + tGlobal * 8) % (VW + 40)) - 20;
        var y = VH - ((i * 97 + tGlobal * 26) % (VH * 0.9));
        var a = 0.05 + (i % 3) * 0.03;
        ctx.fillStyle = 'rgba(160,220,255,' + a + ')';
        ctx.beginPath();
        ctx.arc(x, y, 1.5 + (i % 4), 0, TAU);
        ctx.fill();
      }
    }

    function drawBoardFrame() {
      if (boardCache) {
        ctx.drawImage(boardCache, 0, 0, VW, VH);
      }

      /* 피버 보더 */
      if (feverTurns > 0) {
        var pulse = 0.5 + 0.5 * Math.sin(tGlobal * 6);
        ctx.strokeStyle = 'rgba(255,212,92,' + (0.35 + pulse * 0.45) + ')';
        ctx.lineWidth = 2.6;
        roundRect(ctx, BOARD.x - 10, BOARD.y - 10, BOARD.w + 20, BOARD.h + 20, 22);
        ctx.stroke();
      }

      /* 경로 연결선 */
      if (path.length > 1) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = feverTurns > 0 ? 'rgba(255,212,92,0.35)' : 'rgba(77,232,255,0.35)';
        ctx.lineWidth = 16;
        ctx.beginPath();
        for (var i = 0; i < path.length; i++) {
          var p = cellsCenter(path[i][0], path[i][1]);
          if (i === 0) { ctx.moveTo(p.x, p.y); } else { ctx.lineTo(p.x, p.y); }
        }
        ctx.stroke();
        ctx.strokeStyle = feverTurns > 0 ? '#fff3b0' : '#c8faff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (var j = 0; j < path.length; j++) {
          var q = cellsCenter(path[j][0], path[j][1]);
          if (j === 0) { ctx.moveTo(q.x, q.y); } else { ctx.lineTo(q.x, q.y); }
        }
        ctx.stroke();
      }
    }

    function drawBlockedCell(r, c) {
      var x = BOARD.x + c * CELL;
      var y = BOARD.y + r * CELL;
      ctx.save();
      ctx.fillStyle = 'rgba(8,10,22,0.95)';
      roundRect(ctx, x + 5, y + 5, CELL - 10, CELL - 10, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,130,180,0.5)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,130,180,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 22, y + 22); ctx.lineTo(x + CELL - 22, y + CELL - 22);
      ctx.moveTo(x + CELL - 22, y + 22); ctx.lineTo(x + 22, y + CELL - 22);
      ctx.stroke();
      ctx.fillStyle = 'rgba(150,160,200,0.55)';
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('LOCK', x + CELL / 2, y + CELL - 14);
      ctx.restore();
    }

    function drawOrbs() {
      var feverMode = feverTurns > 0;
      for (var r = 0; r < ROWS; r++) {
        for (var c = 0; c < COLS; c++) {
          var cell = cellAt(r, c);
          if (!cell) { continue; }
          if (cell.blocked) { drawBlockedCell(r, c); continue; }

          var center = cellsCenter(r, c);
          var isPath = pathIndex(r, c) >= 0;
          var isHint = false;
          for (var h = 0; h < hintCells.length; h++) {
            if (hintCells[h][0] === r && hintCells[h][1] === c) { isHint = true; break; }
          }
          var bob = Math.sin(tGlobal * 2.2 + cell.bob) * 1.8;
          var scale = 1;
          if (cell.pop > 0) { scale = 1 + easeOutBack(1 - cell.pop) * 0.22 - cell.pop * 0.05; }
          scale *= 0.6 + 0.4 * easeOut(cell.born);
          if (isPath) { scale *= 1.10; }

          var sprite = cell.gold ? goldOrbs[cell.tier] : orbs[cell.tier];
          if (!sprite) { continue; }

          /* 선택 글로우 */
          if (isPath || cell.glow > 0) {
            ctx.globalAlpha = isPath ? 0.55 : cell.glow * 0.45;
            ctx.fillStyle = cell.gold ? 'rgba(255,212,92,0.8)' : hexA(TIERS[cell.tier].color, 0.8);
            ctx.beginPath();
            ctx.arc(center.x, center.y + bob, CELL * 0.44 * scale, 0, TAU);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
          /* 힌트 펄스 */
          if (isHint && hintT > 0) {
            var hp = 0.5 + 0.5 * Math.sin(tGlobal * 8);
            ctx.strokeStyle = 'rgba(255,212,92,' + (0.4 + hp * 0.6) + ')';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(center.x, center.y + bob, CELL * 0.46 + hp * 3, 0, TAU);
            ctx.stroke();
          }
          /* 골든 별 */
          if (cell.gold) {
            var gp = 0.5 + 0.5 * Math.sin(tGlobal * 5 + cell.bob);
            ctx.fillStyle = 'rgba(255,243,176,' + (0.4 + gp * 0.6) + ')';
            ctx.beginPath();
            ctx.arc(center.x + CELL * 0.30, center.y - CELL * 0.30 + bob, 3.2 + gp * 1.4, 0, TAU);
            ctx.fill();
          }

          var ds = CELL * scale;
          ctx.drawImage(sprite, center.x - ds / 2, center.y - ds / 2 + bob, ds, ds);

          /* 경로 순번 */
          if (isPath) {
            var order = pathIndex(r, c) + 1;
            ctx.fillStyle = 'rgba(4,10,24,0.85)';
            ctx.beginPath();
            ctx.arc(center.x - CELL * 0.30, center.y - CELL * 0.30 + bob, 8.5, 0, TAU);
            ctx.fill();
            ctx.fillStyle = '#fff3b0';
            ctx.font = '800 10px ' + FONT;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(order), center.x - CELL * 0.30, center.y - CELL * 0.29 + bob);
            ctx.textBaseline = 'alphabetic';
          }
        }
      }
      /* 피버 골든 틴트 */
      if (feverMode) {
        ctx.globalAlpha = 0.05 + 0.03 * Math.sin(tGlobal * 6);
        ctx.fillStyle = '#ffd45c';
        roundRect(ctx, BOARD.x - 8, BOARD.y - 8, BOARD.w + 16, BOARD.h + 16, 20);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    function drawParticles() {
      var i;
      for (i = 0; i < bubbles.length; i++) {
        var bb = bubbles[i];
        var a = clamp(bb.life / bb.max, 0, 1);
        ctx.globalAlpha = a * 0.65;
        ctx.strokeStyle = bb.color;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(bb.x, bb.y, bb.r, 0, TAU);
        ctx.stroke();
      }
      for (i = 0; i < sparks.length; i++) {
        var sk = sparks[i];
        var a2 = clamp(sk.life / sk.max, 0, 1);
        ctx.globalAlpha = a2;
        ctx.strokeStyle = sk.color;
        ctx.lineWidth = sk.size * a2;
        ctx.beginPath();
        ctx.moveTo(sk.x, sk.y);
        ctx.lineTo(sk.x - sk.vx * 0.018, sk.y - sk.vy * 0.018);
        ctx.stroke();
      }
      for (i = 0; i < rings.length; i++) {
        var rg = rings[i];
        var a3 = clamp(rg.life / rg.maxLife, 0, 1);
        ctx.globalAlpha = a3 * 0.7;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 2 + a3 * 3;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawTexts() {
      ctx.textAlign = 'center';
      for (var i = 0; i < texts.length; i++) {
        var tx = texts[i];
        var a = clamp(tx.life / tx.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.font = '800 ' + tx.size + 'px ' + FONT;
        ctx.fillStyle = 'rgba(4,8,18,0.6)';
        ctx.fillText(tx.text, tx.x + 1.5, tx.y + 1.5);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    /* ---------------- 4-21. HUD ---------------- */
    function drawTierBadge(tier, x, y, size) {
      var sprite = orbs[tier];
      if (sprite) {
        ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      }
    }

    function drawHUD() {
      /* 상단 패널 */
      var pg = ctx.createLinearGradient(0, 0, 0, 140);
      pg.addColorStop(0, 'rgba(6,8,22,0.88)');
      pg.addColorStop(1, 'rgba(6,8,22,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, VW, 140);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      /* 스테이지 / 모드 */
      ctx.fillStyle = 'rgba(190,180,240,0.75)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText(mode === 'inf' ? 'INFINITE ALCHEMY' : ('STAGE ' + (stageIdx + 1) + ' / ' + STAGES.length), 20, 28);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '800 17px ' + FONT;
      ctx.fillText(mode === 'inf' ? '무한 연금 모드' : STAGES[stageIdx].name, 20, 52);

      /* 점수 */
      ctx.fillStyle = 'rgba(190,180,240,0.75)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', 20, 78);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '800 23px ' + FONT;
      ctx.fillText(fmt(score), 20, 104);

      /* 턴 */
      ctx.fillStyle = 'rgba(190,180,240,0.75)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText(mode === 'inf' ? 'TURNS' : 'TURNS LEFT', 176, 78);
      ctx.fillStyle = movesLeft <= 3 ? '#ff5470' : '#8dffc0';
      ctx.font = '800 23px ' + FONT;
      ctx.fillText(String(movesLeft), 176, 104);

      /* 목표 / 최고 */
      var showTier = mode === 'inf' ? bestTier : STAGES[stageIdx].target;
      var pw = 116, px = VW - 20 - pw, py = 38;
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(190,180,240,0.75)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText(mode === 'inf' ? 'BEST ELEMENT' : 'TARGET', VW - 20, 26);
      ctx.fillStyle = hexA(TIERS[showTier].color, 0.12);
      roundRect(ctx, px, py, pw, 40, 12);
      ctx.fill();
      ctx.strokeStyle = hexA(TIERS[showTier].color, 0.5);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      drawTierBadge(showTier, px + 21, py + 20, 30);
      ctx.textAlign = 'left';
      ctx.fillStyle = TIERS[showTier].color;
      ctx.font = '800 13px ' + FONT;
      ctx.fillText(TIERS[showTier].sym, px + 40, py + 19);
      ctx.fillStyle = 'rgba(210,205,235,0.85)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText(showTier + '단계', px + 40, py + 32);

      /* 콤보 / 피버 */
      ctx.textAlign = 'left';
      if (feverTurns > 0 || chain > 0) {
        var fp = 0.5 + 0.5 * Math.sin(tGlobal * 6);
        ctx.fillStyle = 'rgba(8,10,26,0.78)';
        roundRect(ctx, 172, 106, 132, 19, 9);
        ctx.fill();
        if (feverTurns > 0) {
          ctx.fillStyle = 'rgba(255,212,92,' + (0.75 + fp * 0.25) + ')';
          ctx.font = '800 11.5px ' + FONT;
          ctx.fillText('FUSION FEVER · ' + feverTurns + '턴', 182, 120);
        } else {
          ctx.fillStyle = '#c9b6ff';
          ctx.font = '800 11px ' + FONT;
          ctx.fillText('COMBO CHAIN ' + chain + '/' + FEVER_CHAIN, 182, 120);
        }
      }

      /* 에너지 바 */
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRect(ctx, ENERGY.x, ENERGY.y, ENERGY.w, ENERGY.h, 7);
      ctx.fill();
      var eg = ctx.createLinearGradient(ENERGY.x, 0, ENERGY.x + ENERGY.w, 0);
      eg.addColorStop(0, '#4de8ff');
      eg.addColorStop(0.6, '#a98bff');
      eg.addColorStop(1, '#ffd45c');
      ctx.fillStyle = eg;
      roundRect(ctx, ENERGY.x, ENERGY.y, Math.max(4, ENERGY.w * energy / 100), ENERGY.h, 7);
      ctx.fill();
      ctx.fillStyle = 'rgba(190,180,240,0.85)';
      ctx.font = '700 10.5px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText('ELEMENT ENERGY', ENERGY.x, ENERGY.y - 7);
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(energy) + '%', ENERGY.x + ENERGY.w, ENERGY.y - 7);

      /* 버튼 */
      drawButton(BTN_HINT, 'HINT', hintsLeft + '회', hintsLeft > 0);
      drawButton(BTN_RESET, 'RESET', '이번 판', true);
      drawButton(BTN_SELECT, 'STAGE', '선택', true);

      /* 하단 도움말 */
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(190,200,230,0.6)';
      ctx.font = '700 11px ' + FONT;
      var tip = feverTurns > 0
        ? 'FEVER · 2개만 이어도 합성! 골든 비커는 +2단계'
        : '같은 원소 3개 이상을 이어서 손을 떼면 +1단계';
      ctx.fillText(tip, VW / 2, 786);
      ctx.fillStyle = 'rgba(150,160,200,0.45)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('4개 이상 = 주변 스플래시 · 6개 이상 = 같은 등급 공명 폭발', VW / 2, 806);
    }

    function drawButton(b, label, sub, enabled) {
      var active = enabled !== false;
      ctx.save();
      ctx.fillStyle = active ? 'rgba(169,139,255,0.12)' : 'rgba(120,120,150,0.08)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 13);
      ctx.fill();
      ctx.strokeStyle = active ? 'rgba(169,139,255,0.5)' : 'rgba(120,130,160,0.3)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = active ? '#e6ddff' : 'rgba(170,175,200,0.6)';
      ctx.font = '800 13px ' + FONT;
      ctx.fillText(label, b.x + b.w / 2, b.y + 24);
      ctx.fillStyle = active ? 'rgba(190,175,240,0.75)' : 'rgba(150,155,180,0.45)';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillText(sub, b.x + b.w / 2, b.y + 40);
      ctx.restore();
    }

    /* ---------------- 4-22. 렌더 ---------------- */
    function draw() {
      ctx.setTransform(scaleK, 0, 0, scaleK, 0, 0);

      var shx = 0, shy = 0;
      if (shakeT > 0 && shakeAmp > 0) {
        shx = rnd(-shakeAmp, shakeAmp);
        shy = rnd(-shakeAmp, shakeAmp);
      }
      ctx.save();
      ctx.translate(shx, shy);

      drawBackdrop();
      drawBoardFrame();
      if (started) {
        drawOrbs();
      }
      drawParticles();
      drawTexts();
      ctx.restore();

      if (bannerT > 0) {
        var ba = Math.min(1, bannerT * 2.4);
        var bh = bannerSub ? 88 : 58;
        var by = 340 - bh / 2;
        ctx.globalAlpha = ba;
        ctx.fillStyle = 'rgba(6,8,22,0.84)';
        roundRect(ctx, 48, by, VW - 96, bh, 18);
        ctx.fill();
        ctx.strokeStyle = hexA(bannerColor, 0.55);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = bannerColor;
        ctx.font = '800 25px ' + FONT;
        ctx.fillText(bannerText, VW / 2, by + (bannerSub ? 38 : 38));
        if (bannerSub) {
          ctx.fillStyle = 'rgba(255,243,176,0.9)';
          ctx.font = '700 11.5px ' + FONT;
          ctx.fillText(bannerSub, VW / 2, by + 62);
        }
        ctx.textAlign = 'left';
        ctx.globalAlpha = 1;
      }

      if (flashT > 0) {
        ctx.globalAlpha = flashT * 1.4;
        ctx.fillStyle = flashColor;
        ctx.fillRect(0, 0, VW, VH);
        ctx.globalAlpha = 1;
      }

      if (started) { drawHUD(); }
    }

    /* ---------------- 4-23. 루프 ---------------- */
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

    /* ---------------- 4-24. 이벤트 연결 ---------------- */
    startBtn.addEventListener('click', function () { startStage(stageIdx, false); });
    infBtn.addEventListener('click', function () { startInfinite(); });
    selBtn2.addEventListener('click', function () { selVeil.hidden = false; });
    selClose.addEventListener('click', function () { selVeil.hidden = true; });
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
    nextBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      nextStage();
    });
    clearSelBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      selVeil.hidden = false;
    });
    retryBtn.addEventListener('click', function () {
      overVeil.hidden = true;
      if (mode === 'inf') { startInfinite(); } else { startStage(stageIdx, false); }
    });
    overSelBtn.addEventListener('click', function () {
      overVeil.hidden = true;
      selVeil.hidden = false;
    });
    overQuitBtn.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); }
      else if (typeof A.exit === 'function') { A.exit(); }
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    /* ---------------- 4-25. 시작 ---------------- */
    resize();
    board = [];
    for (var rr = 0; rr < ROWS; rr++) {
      var row = [];
      for (var cc = 0; cc < COLS; cc++) { row.push(null); }
      board.push(row);
    }
    startVeil.hidden = false;
    pauseVeil.hidden = true;
    selVeil.hidden = true;
    clearVeil.hidden = true;
    overVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 4-26. QA 훅 ---------------- */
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
          cleared: cleared,
          mode: mode,
          stage: stageIdx + 1,
          target: mode === 'stage' ? STAGES[stageIdx].target : 0,
          moves: movesLeft,
          used: movesUsed,
          score: Math.round(score),
          chain: chain,
          bestChain: bestChain,
          fever: feverTurns,
          feverCount: feverCount,
          energy: Math.round(energy),
          hints: hintsLeft,
          bestTier: bestTier,
          pathLen: path.length,
          dragging: dragging,
          fps: Math.round(fpsAvg),
          board: { x: BOARD.x, y: BOARD.y, cols: COLS, rows: ROWS, cell: CELL }
        };
      },
      __qaCell: function (r, c) {
        var cell = cellAt(r, c);
        if (!cell) { return null; }
        return { tier: cell.tier, gold: !!cell.gold, blocked: !!cell.blocked };
      },
      __qaSetTier: function (r, c, t) {
        var cell = cellAt(r, c);
        if (!cell || cell.blocked) { return false; }
        cell.tier = clamp(t, 1, MAX_TIER);
        cell.pop = 1;
        return true;
      },
      __qaFind: function (n) {
        var g = findGroup(n || (feverTurns > 0 ? 2 : 3));
        return g ? g.slice() : null;
      },
      __qaPath: function (pts) {
        if (!started || paused || over || cleared) { return false; }
        if (!pts || !pts.length) { return false; }
        if (!tryStartPath(pts[0][0], pts[0][1])) { return false; }
        for (var i = 1; i < pts.length; i++) {
          tryExtendPath(pts[i][0], pts[i][1]);
        }
        var len = path.length;
        resolvePath();
        return len;
      },
      __qaFindTier: function (t, n) {
        var g = findGroup(n || 3, t);
        return g ? g.slice() : null;
      },
      __qaFuseTier: function (t, n) {
        var g = findGroup(n || 3, t);
        if (!g) { return 0; }
        if (!tryStartPath(g[0][0], g[0][1])) { return 0; }
        for (var i = 1; i < g.length; i++) { tryExtendPath(g[i][0], g[i][1]); }
        var len = path.length;
        resolvePath();
        return len;
      },
      __qaFuse: function (n) {
        var g = findGroup(n || (feverTurns > 0 ? 2 : 3));
        if (!g) { return 0; }
        var pts = g.slice(0, Math.max(n || 3, g.length));
        if (!tryStartPath(pts[0][0], pts[0][1])) { return 0; }
        for (var i = 1; i < pts.length; i++) { tryExtendPath(pts[i][0], pts[i][1]); }
        var len = path.length;
        resolvePath();
        return len;
      },
      __qaFever: function () { if (!started || over) { return false; } startFever(); return true; },
      __qaHint: useHint,
      __qaShuffle: function () { doShuffle(); },
      __qaTarget: function () {
        if (mode !== 'stage' || !started || over) { return false; }
        var t = STAGES[stageIdx].target;
        for (var r = 0; r < ROWS; r++) {
          for (var c = 0; c < COLS; c++) {
            var cell = cellAt(r, c);
            if (cell && !cell.blocked) {
              cell.tier = t;
              cell.pop = 1;
              if (t > bestTier) { bestTier = t; }
              return checkTarget();
            }
          }
        }
        return false;
      },
      __qaMoves: function (n) { movesLeft = Math.max(0, n); return movesLeft; },
      __qaGold: function () { spawnGold(3); return true; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 5. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-alchemy',
    name: '네온 앨케미 랩: 원소 합성',
    icon: '\uD83E\uDDEA',
    genre: '퍼즐',
    desc: '6×7 네온 비커 격자에서 같은 등급 원소 구슬을 8방향 한붓그리기로 이어 손을 떼면 마지막 칸에 +1단계 원소가 탄생. 4개 이상 연결 시 주변 4칸 스플래시, 6개 이상은 같은 등급 공명 폭발. H₂→He→Li→…→네온 스타 코어 10단계 · 12 스테이지 · 무한 연금 · 4연속 FUSION FEVER(3턴·2개 합성·×2·골든 비커).',
    accents: ['#a98bff', '#4de8ff'],
    keywords: '원소 합성 퍼즐 앨케미 연금술 비커 2048 머지 머지 퍼즐 네온 원소 연결 one stroke connect element fusion alchemy puzzle match',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
