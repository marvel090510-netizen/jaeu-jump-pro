/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON SLASH DOJO — CORE CLEAVE  (id: neon-slash)
 * ----------------------------------------------------------------------------
 *  v4.8 신작 1호 (79번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *
 *  규칙
 *    · 화면 아래에서 포물선으로 솟구치는 네온 에너지 코어를 드래그 검기로 벤다.
 *    · 한 번의 스와이프로 3개 이상 베면 BLITZ COMBO (+보너스).
 *    · 가시 폭탄 오브를 베면 하트 1 감소 (총 3하트) + 화면 흔들림 + 붉은 플래시.
 *    · 코어를 놓고 떨어뜨리면 콤보 리셋 + 게이지 -12%, 8개 누적 시 하트 1 감소.
 *    · 12콤보 또는 게이지 100% → SAMURAI FEVER 8초 (황금 검기 · 폭탄 무효 · 점수 x2).
 *
 *  연출
 *    · 정적 배경(도장·토리이·달·산) 캐시로 60fps · 검기 글로우 트레일
 *    · 절단 2조각 물리 분리 · 스파크 파티클 · 화면 흔들림 · 붉은 플래시
 *    · WebAudio 검풍/타격/블리츠/폭발/피버 사운드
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

  var PLAY_TOP = 122;        /* 코어가 살아 있는 상단 한계 */
  var FLOOR_Y = 806;         /* 낙하 판정 바닥 */
  var SPAWN_Y = VH + 46;
  var GRAVITY = 820;
  var CORE_R = 21;
  var BOMB_R = 24;
  var FEVER_TIME = 8.0;
  var FEVER_COMBO = 12;
  var MISS_LIMIT = 8;
  var TRAIL_LIFE = 0.20;
  var TRAIL_MAX = 26;
  var SPAWN_BASE = 1.02;
  var SPAWN_MIN = 0.33;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#c8faff',
    pink: '#ff4fd8',
    pink2: '#ffc2ef',
    lime: '#8dffc0',
    lime2: '#dcffe9',
    gold: '#ffd45c',
    gold2: '#fff3b0',
    violet: '#a98bff',
    red: '#ff5470',
    orange: '#ff9a3c',
    ink: '#05060f',
    ink2: '#0a0b1e',
    white: '#eef9ff',
    steel: '#9fb4d8'
  };

  var CORE_KINDS = [
    { key: 'cyan', color: C.cyan, score: 30, glyph: '\u2726' },
    { key: 'pink', color: C.pink, score: 30, glyph: '\u2726' },
    { key: 'lime', color: C.lime, score: 30, glyph: '\u2726' }
  ];

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeOutCubic(t) { var u = 1 - t; return 1 - u * u * u; }
  function nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function rgba(hex, a) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16);
    if (isNaN(n)) { return 'rgba(255,255,255,' + a + ')'; }
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function segDist(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len2 = dx * dx + dy * dy;
    var t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
    t = clamp(t, 0, 1);
    var qx = x1 + dx * t;
    var qy = y1 + dy * t;
    var ex = px - dx * 0 - qx;
    var ey = py - 0 - qy;
    return Math.sqrt(ex * ex + ey * ey);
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

  function polygon(c2, x, y, r, n, rot) {
    c2.beginPath();
    for (var i = 0; i < n; i++) {
      var a = rot + i * TAU / n;
      var px = x + Math.cos(a) * r;
      var py = y + Math.sin(a) * r;
      if (i === 0) { c2.moveTo(px, py); } else { c2.lineTo(px, py); }
    }
    c2.closePath();
  }

  /* ==========================================================================
   * 2. 사운드 (신스 사무라이)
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
        var t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.35);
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
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + 0.01);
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
      f.Q.value = q || 1.4;
      f.frequency.setValueAtTime(freqA, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(80, freqB), t0 + dur);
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

    function slash() {
      air(0.20, 0.11, 4200, 900, 0.9);
      tone(760, 0.10, 'triangle', 0.035, 320);
    }
    function cut(combo) {
      var step = clamp(combo, 0, 12);
      var base = 420 * Math.pow(1.0595, step * 1.5);
      tone(base, 0.14, 'square', 0.055, base * 1.5);
      air(0.16, 0.10, 3000, 800, 1.6);
    }
    function gold() {
      tone(988, 0.12, 'triangle', 0.09, 1318);
      tone(1568, 0.20, 'sine', 0.08, 1976, 0.05);
      air(0.14, 0.06, 5200, 2600, 2.0);
    }
    function blitz(n) {
      var seq = [523.3, 659.3, 784.0, 1046.5, 1318.5];
      for (var i = 0; i < Math.min(5, n + 1); i++) {
        tone(seq[i], 0.16, 'triangle', 0.075, seq[i] * 1.01, i * 0.035);
      }
      air(0.26, 0.10, 5200, 1400, 1.1);
    }
    function bomb() {
      tone(120, 0.36, 'square', 0.14, 42);
      tone(70, 0.44, 'sawtooth', 0.10, 30);
      air(0.46, 0.20, 1400, 140, 0.7);
    }
    function miss() {
      tone(196, 0.16, 'triangle', 0.06, 130);
    }
    function fever() {
      var seq = [392.0, 523.3, 659.3, 784.0, 1046.5, 1318.5, 1568.0];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.34, 'triangle', 0.09, seq[i] * 1.005, i * 0.06);
      }
      air(0.6, 0.09, 400, 5000, 0.6);
    }
    function coin() {
      tone(1046.5, 0.08, 'square', 0.055, 1046.5);
      tone(1568.0, 0.13, 'sine', 0.06, 1568.0, 0.05);
    }
    function over() {
      var seq = [523.3, 466.2, 392.0, 311.1, 233.1];
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.32, 'triangle', 0.09, seq[i] * 0.996, i * 0.12);
      }
    }

    return {
      unlock: unlock, slash: slash, cut: cut, gold: gold, blitz: blitz,
      bomb: bomb, miss: miss, fever: fever, coin: coin, over: over
    };
  }

  /* ==========================================================================
   * 3. 정적 배경 (도장 · 토리이 · 달) — 한 번만 그려 캐시
   * ========================================================================== */
  function buildBackdrop() {
    var cv = document.createElement('canvas');
    cv.width = VW;
    cv.height = VH;
    var g = cv.getContext('2d');

    /* 밤하늘 */
    var sky = g.createLinearGradient(0, 0, 0, VH);
    sky.addColorStop(0, '#080419');
    sky.addColorStop(0.34, '#120a2e');
    sky.addColorStop(0.62, '#150a24');
    sky.addColorStop(0.84, '#0a0718');
    sky.addColorStop(1, '#04030c');
    g.fillStyle = sky;
    g.fillRect(0, 0, VW, VH);

    /* 달 */
    var mx = 379, my = 165, mr = 43;
    var halo = g.createRadialGradient(mx, my, 0, mx, my, mr * 3.1);
    halo.addColorStop(0, 'rgba(255,212,120,0.30)');
    halo.addColorStop(0.4, 'rgba(255,150,180,0.10)');
    halo.addColorStop(1, 'rgba(255,120,200,0)');
    g.fillStyle = halo;
    g.fillRect(mx - mr * 3.2, my - mr * 3.2, mr * 6.4, mr * 6.4);
    g.fillStyle = '#ffe6a8';
    g.beginPath();
    g.arc(mx, my, mr, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(226,178,120,0.35)';
    g.beginPath(); g.arc(mx - 18, my - 12, 13, 0, TAU); g.fill();
    g.beginPath(); g.arc(mx + 16, my + 18, 9, 0, TAU); g.fill();
    g.beginPath(); g.arc(mx + 6, my - 26, 6, 0, TAU); g.fill();

    /* 별 */
    var i;
    for (i = 0; i < 90; i++) {
      var sx = (i * 97.3) % VW;
      var sy = ((i * 53.7) % 560) + 8;
      var sa = 0.10 + ((i * 37) % 60) / 190;
      var sr = ((i * 13) % 10) === 0 ? 1.7 : 0.9;
      g.fillStyle = 'rgba(210,235,255,' + sa.toFixed(2) + ')';
      g.beginPath();
      g.arc(sx, sy, sr, 0, TAU);
      g.fill();
    }

    /* 원경 산 능선 */
    function ridge(colorTop, colorBot, baseY, amp, step, seed) {
      g.beginPath();
      g.moveTo(0, VH);
      g.lineTo(0, baseY);
      for (var x = 0; x <= VW; x += step) {
        var y = baseY - Math.abs(Math.sin((x + seed) * 0.011)) * amp - Math.sin((x + seed) * 0.031) * amp * 0.32;
        g.lineTo(x, y);
      }
      g.lineTo(VW, VH);
      g.closePath();
      var lg = g.createLinearGradient(0, baseY - amp, 0, VH);
      lg.addColorStop(0, colorTop);
      lg.addColorStop(1, colorBot);
      g.fillStyle = lg;
      g.fill();
    }
    ridge('rgba(58,30,94,0.72)', 'rgba(10,6,24,0.9)', 566, 96, 8, 40);
    ridge('rgba(34,18,62,0.9)', 'rgba(6,4,16,0.98)', 632, 62, 6, 210);

    /* 토리이 (도장 입구) */
    function torii(ax, stroke) {
      g.save();
      g.strokeStyle = stroke;
      g.lineCap = 'round';
      g.shadowColor = stroke;
      g.shadowBlur = 14;
      /* 기둥 */
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(ax - 58, 338);
      g.lineTo(ax - 67, 614);
      g.moveTo(ax + 58, 338);
      g.lineTo(ax + 67, 614);
      g.stroke();
      /* 상단 가로 (가운데가 살짝 처지는 곡선) */
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(ax - 96, 328);
      g.quadraticCurveTo(ax, 350, ax + 96, 328);
      g.stroke();
      /* 처마 끝 */
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(ax - 96, 328);
      g.lineTo(ax - 114, 318);
      g.moveTo(ax + 96, 328);
      g.lineTo(ax + 114, 318);
      g.stroke();
      /* 두 번째 가로대 */
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(ax - 70, 372);
      g.lineTo(ax + 70, 372);
      g.stroke();
      /* 등롱 */
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(ax - 58, 380);
      g.lineTo(ax - 58, 396);
      g.moveTo(ax + 58, 380);
      g.lineTo(ax + 58, 396);
      g.stroke();
      g.fillStyle = 'rgba(255,150,120,0.16)';
      g.beginPath();
      g.ellipse(ax - 58, 408, 9, 12, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(ax + 58, 408, 9, 12, 0, 0, TAU);
      g.fill();
      g.restore();
    }
    torii(240, 'rgba(126,72,196,0.30)');

    /* 바닥 */
    var fl = g.createLinearGradient(0, FLOOR_Y - 40, 0, VH);
    fl.addColorStop(0, 'rgba(20,14,44,0)');
    fl.addColorStop(0.4, 'rgba(16,10,36,0.7)');
    fl.addColorStop(1, 'rgba(4,3,10,0.96)');
    g.fillStyle = fl;
    g.fillRect(0, FLOOR_Y - 40, VW, VH - FLOOR_Y + 40);

    /* 바닥 원근 그리드 */
    g.strokeStyle = 'rgba(77,232,255,0.12)';
    g.lineWidth = 1;
    for (i = 0; i <= 12; i++) {
      var t = i / 12;
      var bx = -160 + t * (VW + 320);
      g.beginPath();
      g.moveTo(240 + (bx - 240) * 0.22, FLOOR_Y);
      g.lineTo(bx, VH + 10);
      g.stroke();
    }
    for (i = 0; i < 5; i++) {
      var yy = FLOOR_Y + Math.pow(i / 4, 1.7) * 52;
      g.strokeStyle = 'rgba(255,79,216,' + (0.16 - i * 0.026).toFixed(3) + ')';
      g.beginPath();
      g.moveTo(0, yy);
      g.lineTo(VW, yy);
      g.stroke();
    }

    /* 바닥 네온 라인 */
    var lineG = g.createLinearGradient(0, 0, VW, 0);
    lineG.addColorStop(0, 'rgba(77,232,255,0)');
    lineG.addColorStop(0.2, 'rgba(77,232,255,0.8)');
    lineG.addColorStop(0.5, 'rgba(255,79,216,0.9)');
    lineG.addColorStop(0.8, 'rgba(77,232,255,0.8)');
    lineG.addColorStop(1, 'rgba(77,232,255,0)');
    g.strokeStyle = lineG;
    g.lineWidth = 2.4;
    g.shadowColor = 'rgba(77,232,255,0.9)';
    g.shadowBlur = 14;
    g.beginPath();
    g.moveTo(0, FLOOR_Y);
    g.lineTo(VW, FLOOR_Y);
    g.stroke();
    g.shadowBlur = 0;

    /* 좌우 대나무 그림자 */
    function bamboo(x0, dir) {
      g.save();
      g.globalAlpha = 0.20;
      g.strokeStyle = '#1e3a4a';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(x0, 150);
      g.bezierCurveTo(x0 + 14 * dir, 320, x0 - 10 * dir, 500, x0 + 6 * dir, 700);
      g.stroke();
      g.lineWidth = 3;
      for (var k = 0; k < 5; k++) {
        var ly = 220 + k * 108;
        g.beginPath();
        g.moveTo(x0 + 4 * dir, ly);
        g.lineTo(x0 + 54 * dir, ly - 26);
        g.moveTo(x0 + 4 * dir, ly + 14);
        g.lineTo(x0 + 46 * dir, ly + 40);
        g.stroke();
      }
      g.restore();
    }
    bamboo(34, 1);
    bamboo(452, -1);

    return cv;
  }

  /* ==========================================================================
   * 4. 허브 카드 프리뷰 — 코어를 베는 검기
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) * 0.001;

    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0520');
    g.addColorStop(0.5, '#170b32');
    g.addColorStop(1, '#04030c');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 달 */
    c2.fillStyle = 'rgba(255,230,168,0.16)';
    c2.beginPath();
    c2.arc(w * 0.76, h * 0.26, Math.min(w, h) * 0.15, 0, TAU);
    c2.fill();

    /* 궤도 링 */
    c2.strokeStyle = 'rgba(169,139,255,0.28)';
    c2.lineWidth = 1.4;
    c2.beginPath();
    c2.arc(w * 0.5, h * 0.55, Math.min(w, h) * 0.36, 0, TAU);
    c2.stroke();

    /* 떠오르는 코어 3개 */
    var defs = [
      { x: 0.26, y: 0.44, c: '#4de8ff', ph: 0.0 },
      { x: 0.52, y: 0.32, c: '#ff4fd8', ph: 1.1 },
      { x: 0.74, y: 0.50, c: '#8dffc0', ph: 2.2 }
    ];
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i];
      var cx = d.x * w;
      var cy = d.y * h + Math.sin(t * 1.6 + d.ph) * h * 0.03;
      var r = Math.min(w, h) * 0.10;
      var rg = c2.createRadialGradient(cx, cy, 0, cx, cy, r * 2.2);
      rg.addColorStop(0, rgba(d.c, 0.5));
      rg.addColorStop(1, rgba(d.c, 0));
      c2.fillStyle = rg;
      c2.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
      c2.strokeStyle = rgba(d.c, 0.95);
      c2.lineWidth = 2;
      c2.beginPath();
      c2.arc(cx, cy, r, 0, TAU);
      c2.stroke();
      c2.fillStyle = rgba(d.c, 0.22);
      c2.beginPath();
      c2.arc(cx, cy, r * 0.86, 0, TAU);
      c2.fill();
      c2.fillStyle = '#ffffff';
      c2.beginPath();
      c2.arc(cx, cy, r * 0.20, 0, TAU);
      c2.fill();
    }

    /* 검기 궤적 */
    var sweep = (t * 0.9) % 1;
    var a0 = -0.6;
    var a1 = a0 + sweep * 2.6;
    var R = Math.min(w, h) * 0.46;
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    c2.lineCap = 'round';
    for (var k = 0; k < 3; k++) {
      c2.strokeStyle = k === 0 ? 'rgba(255,255,255,0.9)' : (k === 1 ? 'rgba(255,212,92,0.55)' : 'rgba(255,79,216,0.35)');
      c2.lineWidth = k === 0 ? 3 : (k === 1 ? 9 : 16);
      c2.beginPath();
      c2.arc(w * 0.5, h * 0.62, R - k * 4, a0, a1);
      c2.stroke();
    }
    c2.restore();

    /* 스파크 */
    for (var s = 0; s < 10; s++) {
      var sa = a1 + (s - 5) * 0.06;
      var sr = R + ((s * 17) % 22);
      var sx2 = w * 0.5 + Math.cos(sa) * sr;
      var sy2 = h * 0.62 + Math.sin(sa) * sr * 0.72;
      c2.fillStyle = 'rgba(255,240,190,' + (0.75 - s * 0.06).toFixed(2) + ')';
      c2.beginPath();
      c2.arc(sx2, sy2, 1.6 + (s % 3) * 0.7, 0, TAU);
      c2.fill();
    }
  }

  /* ==========================================================================
   * 5. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 5-1. 스타일 ---------------- */
    var CSS = [
      '.nsl-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060f;font-family:', FONT, ';}',
      '.nsl-host [hidden]{display:none !important;}',
      '.nsl-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nsl-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:16px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.16),',
      'rgba(5,6,15,0.9) 55%,rgba(5,6,15,0.97));}',
      '.nsl-card{width:min(438px,100%);max-height:96%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(20,12,44,0.97),rgba(6,5,16,0.98));',
      'border:1.5px solid rgba(255,79,216,0.46);box-shadow:0 0 38px rgba(255,79,216,0.16),0 0 74px rgba(77,232,255,0.10);}',
      '.nsl-ico{font-size:44px;line-height:1.1;filter:drop-shadow(0 0 16px rgba(255,79,216,0.75));}',
      '.nsl-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
      'background:linear-gradient(90deg,#4de8ff,#ff4fd8,#ffd45c);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nsl-sub{margin-top:5px;font-size:10.5px;letter-spacing:2.3px;color:#ffc2ef;opacity:0.86;}',
      '.nsl-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#d5d3ea;}',
      '.nsl-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;font-size:12.5px;line-height:1.7;color:#b8b6d6;}',
      '.nsl-rules li{display:flex;gap:8px;margin-bottom:3px;}',
      '.nsl-rules b{color:#ff8ae0;font-weight:700;flex:0 0 62px;}',
      '.nsl-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:14px 18px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#160a1a;cursor:pointer;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff 52%,#ff4fd8);box-shadow:0 6px 24px rgba(255,79,216,0.26);}',
      '.nsl-btn:active{transform:scale(0.965);}',
      '.nsl-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;border:1px solid rgba(255,79,216,0.42);',
      'background:rgba(255,79,216,0.08);color:#ffd9f4;font-size:14px;font-weight:700;cursor:pointer;}',
      '.nsl-btn2:active{transform:scale(0.97);}',
      '.nsl-note{margin-top:10px;font-size:11px;line-height:1.6;color:#8b89ae;}',
      '.nsl-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
      '.nsl-stat{padding:10px 8px;border-radius:12px;background:rgba(255,79,216,0.07);border:1px solid rgba(255,79,216,0.20);}',
      '.nsl-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#e3a8d8;}',
      '.nsl-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nsl-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;color:#ffe08a;}',
      '.nsl-over-title.fever{background:linear-gradient(90deg,#ffd45c,#fff3b0,#ffd45c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nsl-pause-ico{font-size:40px;}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nsl-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nsl-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nsl-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 5-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nsl-veil');
    var startCard = el('div', 'nsl-card');
    startCard.appendChild(el('div', 'nsl-ico', '\u2694\uFE0F'));
    startCard.appendChild(el('div', 'nsl-title', '네온 슬래시 도장'));
    startCard.appendChild(el('div', 'nsl-sub', 'CORE CLEAVE · SAMURAI SLASH DOJO'));
    startCard.appendChild(el('div', 'nsl-desc',
      '어둠 속 도장 마당, 아래에서 솟구치는 네온 코어를 ' +
      '한 번의 검기로 베어내세요. 많이, 한 번에, 정확하게.'));
    var rules = el('ul', 'nsl-rules');
    var ruleData = [
      ['베기', '화면을 드래그해 검기를 긋고 코어를 절단'],
      ['BLITZ', '한 번의 스와이프로 3개 이상 → 보너스'],
      ['폭탄', '가시 폭탄을 베면 하트 -1 (총 3하트)'],
      ['놓침', '코어를 떨어뜨리면 콤보 리셋 · 게이지 -12%'],
      ['MISS 8', '8개 누적 시 하트 1 감소'],
      ['FEVER', '12콤보 또는 게이지 100% → 8초 황금 검기 ×2']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nsl-btn', '\u2694\uFE0F 검을 뽑아라');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nsl-note',
      '드래그로 베기 · Space 시작/재시작 · 한 판 최대 ' + MAX_COINS + '코인'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 5-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nsl-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nsl-card');
    pauseCard.appendChild(el('div', 'nsl-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nsl-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nsl-desc', '숨을 고르는 중. 준비되면 다시 검을 들죠.'));
    var resumeBtn = el('button', 'nsl-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nsl-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nsl-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 5-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nsl-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'nsl-card');
    overCard.appendChild(el('div', 'nsl-ico', '\u2694\uFE0F'));
    var overTitle = el('div', 'nsl-title', 'CLEAVE END');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nsl-sub', 'NEON SLASH DOJO'));
    var overStats = el('div', 'nsl-stats');
    var overScoreVal = el('strong', '', '0');
    var overComboVal = el('strong', '', '0');
    var overCutsVal = el('strong', '', '0');
    var overCoinVal = el('strong', '', '0');
    var statDefs = [
      ['SCORE', overScoreVal], ['BEST COMBO', overComboVal],
      ['CLEAVES', overCutsVal], ['COINS', overCoinVal]
    ];
    for (var si = 0; si < statDefs.length; si++) {
      var st = el('div', 'nsl-stat');
      st.appendChild(el('span', '', statDefs[si][0]));
      st.appendChild(statDefs[si][1]);
      overStats.appendChild(st);
    }
    overCard.appendChild(overStats);
    var overBest = el('div', 'nsl-note', '');
    overCard.appendChild(overBest);
    var retryBtn = el('button', 'nsl-btn', '\u21BA 다시 베기');
    retryBtn.type = 'button';
    overCard.appendChild(retryBtn);
    var overQuitBtn = el('button', 'nsl-btn2', '\u2190 포털로');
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

    var cores = [];
    var halves = [];
    var sparks = [];
    var texts = [];
    var trail = [];
    var rings = [];

    var score = 0;
    var combo = 0;
    var bestCombo = 0;
    var comboGrace = 0;
    var gauge = 0;
    var hearts = 3;
    var misses = 0;
    var cuts = 0;
    var blitzCount = 0;
    var feverT = 0;
    var feverCount = 0;
    var invuln = 0;
    var shakeT = 0;
    var shakeMag = 0;
    var flashT = 0;
    var flashA = 0;
    var coinsEarned = 0;
    var level = 1;
    var spawnT = 0.8;
    var burstQueue = 0;
    var burstGap = 0;
    var bestScore = 0;

    var stroke = { active: false, count: 0, x: 0, y: 0, px: 0, py: 0, moved: 0 };

    var backdrop = null;

    /* ---------------- 5-6. 좌표 변환 / 캔버스 ---------------- */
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

    /* ---------------- 5-7. 보조 연출 ---------------- */
    function addText(x, y, text, color, size, life) {
      if (texts.length > 26) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color || C.white,
        size: size || 16, life: life || 0.95, max: life || 0.95,
        vy: -46, vx: rnd(-8, 8)
      });
    }

    function burstSparks(x, y, color, n, ang) {
      var count = n || 12;
      for (var i = 0; i < count; i++) {
        var a = (ang !== undefined && ang !== null) ? ang + rnd(-1.9, 1.9) : rnd(0, TAU);
        var sp = rnd(160, 620);
        if (sparks.length > 260) { sparks.shift(); }
        sparks.push({
          x: x, y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: rnd(0.24, 0.58),
          max: 0.58,
          color: Math.random() < 0.28 ? '#ffffff' : color,
          w: rnd(1.0, 2.8)
        });
      }
    }

    function addRing(x, y, color, r0, r1, life, width) {
      rings.push({
        x: x, y: y, r: r0 || 6, r1: r1 || 90,
        life: life || 0.5, max: life || 0.5,
        color: color || C.cyan, w: width || 3
      });
    }

    function makeHalves(c, ang) {
      var cutA = (typeof ang === 'number') ? ang : rnd(0, Math.PI);
      var nx = -Math.sin(cutA);
      var ny = Math.cos(cutA);
      var push = rnd(56, 108);
      for (var i = 0; i < 2; i++) {
        var dir = i === 0 ? 1 : -1;
        halves.push({
          x: c.x, y: c.y,
          vx: c.vx * 0.55 + nx * push * dir + rnd(-18, 18),
          vy: c.vy * 0.28 + ny * push * dir - rnd(20, 70),
          r: c.r,
          cutA: cutA,
          side: dir,
          rot: 0,
          vrot: rnd(-3.6, 3.6) * dir,
          color: c.color,
          gold: !!c.gold,
          life: 0.95,
          max: 0.95
        });
      }
      /* 절단면 섬광 */
      ctx.save();
      addRing(c.x, c.y, c.gold ? C.gold : c.color, 8, 62, 0.34, 2.4);
      ctx.restore();
    }

    /* ---------------- 5-8. 스폰 ---------------- */
    function speedScale() {
      return 1 + Math.min(0.42, (level - 1) * 0.045);
    }

    function spawnInterval() {
      var v = SPAWN_BASE - (level - 1) * 0.072;
      return clamp(v, SPAWN_MIN, SPAWN_BASE);
    }

    function spawnCore(o) {
      o = o || {};
      var kind = o.kind || 'core';
      var tint = o.color || pick(CORE_KINDS).color;
      var c = {
        kind: kind,
        x: o.x !== undefined ? o.x : VW * 0.5 + rnd(-1, 1) * rnd(76, 186),
        y: o.y !== undefined ? o.y : SPAWN_Y + rnd(0, 54),
        vx: o.vx !== undefined ? o.vx : rnd(-42, 42),
        vy: o.vy !== undefined ? o.vy : -rnd(900, 1075) * speedScale(),
        r: kind === 'bomb' ? BOMB_R : CORE_R,
        color: kind === 'bomb' ? C.red : tint,
        gold: !!o.gold,
        spin: rnd(0, TAU),
        vspin: rnd(-1.7, 1.7),
        pulse: rnd(0, TAU),
        still: !!o.still,
        dead: false,
        cut: false
      };
      c.x = clamp(c.x, 52, VW - 52);
      cores.push(c);
      /* 지면에서 솟구치는 스파크 */
      if (!c.still && o.y === undefined) {
        for (var si2 = 0; si2 < 6; si2++) {
          sparks.push({
            x: c.x + rnd(-10, 10), y: FLOOR_Y + rnd(-4, 6),
            vx: rnd(-60, 60), vy: rnd(-220, -90),
            life: rnd(0.22, 0.46), max: 0.46,
            color: c.kind === 'bomb' ? C.red : c.color, w: rnd(1, 2.2)
          });
        }
        rings.push({ x: c.x, y: FLOOR_Y, r: 4, r1: 30, life: 0.3, max: 0.3, color: c.color, w: 2 });
      }
      return c;
    }

    function spawnPattern() {
      var bombChance = clamp(0.09 + (level - 1) * 0.017, 0.09, 0.27);
      var n = 1;
      if (level >= 3 && Math.random() < 0.34) { n = 2; }
      if (level >= 7 && Math.random() < 0.26) { n = 3; }
      if (level >= 10 && Math.random() < 0.16) { n = 4; }
      var baseX = VW * 0.5 + rnd(-1, 1) * rnd(30, 130);
      for (var i = 0; i < n; i++) {
        var isBomb = (Math.random() < bombChance) && !(n >= 3 && i === 0);
        var off = (i - (n - 1) / 2) * rnd(96, 128);
        spawnCore({
          kind: isBomb ? 'bomb' : 'core',
          x: baseX + off,
          y: SPAWN_Y + rnd(0, 30) + i * 26,
          vx: rnd(-30, 30),
          vy: -rnd(880, 1060) * speedScale(),
          gold: !isBomb && Math.random() < 0.11
        });
      }
    }

    /* ---------------- 5-9. 점수 / 피버 / 피해 ---------------- */
    function addScore(n) {
      score += Math.round(n * (feverT > 0 ? 2 : 1));
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverCount++;
      gauge = 100;
      addText(VW / 2, 300, 'SAMURAI FEVER', C.gold2, 32, 1.4);
      addText(VW / 2, 336, 'GOLDEN BLADE · x2 · BOMB DEFLECT', C.gold, 13, 1.6);
      addRing(VW / 2, 430, C.gold, 12, 196, 0.6, 4);
      addRing(VW / 2, 430, C.gold2, 8, 138, 0.5, 2);
      shakeT = 0.35;
      shakeMag = 6;
      flashT = 0.3;
      flashA = 0.22;
      SFX.fever();
    }

    function damage() {
      hearts = Math.max(0, hearts - 1);
      if (hearts <= 0) { endRun(); }
    }

    function cutCore(c, ang) {
      if (c.dead || c.cut) { return false; }
      c.cut = true;
      c.dead = true;
      cuts++;
      combo++;
      if (combo > bestCombo) { bestCombo = combo; }
      comboGrace = 2.5;
      var base = c.gold ? 150 : 30;
      var comboBonus = Math.min(combo, 30) * (c.gold ? 6 : 4);
      var gain = base + comboBonus;
      addScore(gain);
      gauge = clamp(gauge + (c.gold ? 17 : 8), 0, 100);
      makeHalves(c, ang);
      burstSparks(c.x, c.y, c.color, c.gold ? 24 : 14, ang);
      addText(c.x, c.y - 26, (c.gold ? 'CRIT +' : '+') + fmt(gain), c.gold ? C.gold2 : c.color, c.gold ? 21 : 16);
      if (c.gold) { SFX.gold(); } else { SFX.cut(combo); }
      if (feverT <= 0 && (combo >= FEVER_COMBO || gauge >= 100)) {
        startFever();
      }
      return true;
    }

    function bombHit(c) {
      if (c.dead) { return; }
      c.dead = true;
      if (feverT > 0) {
        addScore(160);
        gauge = 100;
        burstSparks(c.x, c.y, C.gold, 26, 0);
        addText(c.x, c.y - 28, 'DEFLECT +160', C.gold2, 19);
        addRing(c.x, c.y, C.gold, 10, 96, 0.4, 3);
        SFX.gold();
        return;
      }
      burstSparks(c.x, c.y, C.red, 34, 0);
      burstSparks(c.x, c.y, C.orange, 18, 0);
      addRing(c.x, c.y, C.red, 10, 150, 0.5, 5);
      shakeT = 0.52;
      shakeMag = 14;
      flashT = 0.44;
      flashA = 0.52;
      combo = 0;
      comboGrace = 0;
      gauge = clamp(gauge - 30, 0, 100);
      addText(c.x, c.y - 30, 'BOMB!', C.red, 25);
      SFX.bomb();
      damage();
    }

    function missCore(c) {
      c.dead = true;
      if (c.kind === 'bomb') { return; }
      misses++;
      combo = 0;
      comboGrace = 0;
      gauge = clamp(gauge - 12, 0, 100);
      SFX.miss();
      addText(c.x, FLOOR_Y - 30, 'MISS', 'rgba(255,130,160,0.92)', 15);
      if (misses >= MISS_LIMIT) {
        misses = 0;
        addText(VW / 2, FLOOR_Y - 78, 'MISS 8 · HEART -1', C.red, 19, 1.2);
        flashT = 0.32;
        flashA = 0.30;
        shakeT = 0.26;
        shakeMag = 7;
        damage();
      }
    }

    /* ---------------- 5-10. 검기 입력 판정 ---------------- */
    function strokeBegin(x, y) {
      if (!started || paused || over || destroyed) { return; }
      stroke.active = true;
      stroke.count = 0;
      stroke.x = x; stroke.y = y;
      stroke.px = x; stroke.py = y;
      stroke.moved = 0;
      trail.length = 0;
      trail.push({ x: x, y: y, life: TRAIL_LIFE, max: TRAIL_LIFE });
      SFX.slash();
    }

    function strokeMove(x, y) {
      if (!stroke.active || paused || destroyed) { return; }
      var dx = x - stroke.px;
      var dy = y - stroke.py;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < 5) { return; }
      var ang = Math.atan2(dy, dx);
      slashSegment(stroke.px, stroke.py, x, y, ang);
      stroke.px = x; stroke.py = y;
      stroke.moved += d;
      trail.push({ x: x, y: y, life: TRAIL_LIFE, max: TRAIL_LIFE });
      if (trail.length > TRAIL_MAX) { trail.shift(); }
    }

    function strokeEnd() {
      if (!stroke.active) { return; }
      stroke.active = false;
      if (stroke.count >= 3) {
        /* BLITZ COMBO */
        blitzCount++;
        var bonus = 70 * stroke.count;
        addScore(bonus);
        gauge = clamp(gauge + 10 + stroke.count * 3, 0, 100);
        addText(VW / 2, 250, 'BLITZ COMBO x' + stroke.count, C.gold2, 27, 1.3);
        addText(VW / 2, 282, '+' + fmt(bonus), C.gold, 17, 1.3);
        addRing(VW / 2, 300, C.cyan, 14, 128, 0.34, 2.4);
        SFX.blitz(stroke.count);
      }
      stroke.count = 0;
    }

    function slashSegment(x1, y1, x2, y2, ang) {
      var hit = 0;
      for (var i = cores.length - 1; i >= 0; i--) {
        var c = cores[i];
        if (c.dead) { continue; }
        var d = segDist(c.x, c.y, x1, y1, x2, y2);
        if (d <= c.r + 7) {
          if (c.kind === 'bomb') {
            bombHit(c);
          } else if (cutCore(c, ang)) {
            stroke.count++;
            hit++;
          }
        }
      }
      if (hit > 0 && stroke.moved > 0) {
        addRing((x1 + x2) / 2, (y1 + y2) / 2, feverT > 0 ? C.gold : C.cyan2, 6, 34 + hit * 10, 0.26, 2);
      }
      return hit;
    }

    function autoSlashAll() {
      var n = 0;
      for (var i = cores.length - 1; i >= 0; i--) {
        var c = cores[i];
        if (c.dead) { continue; }
        if (c.kind === 'bomb') { bombHit(c); } else if (cutCore(c, rnd(0, Math.PI))) { n++; }
      }
      return n;
    }

    /* ---------------- 5-11. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;

      if (!started || over) {
        /* 대기 화면에서도 파티클은 천천히 정리 */
        stepParticles(dt);
        return;
      }

      runTime += dt;
      level = 1 + Math.min(11, Math.floor(runTime / 15));

      /* 스폰 */
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnPattern();
        spawnT = spawnInterval();
      }

      /* 코어 이동 */
      for (var i = cores.length - 1; i >= 0; i--) {
        var c = cores[i];
        if (c.dead) { cores.splice(i, 1); continue; }
        if (!c.still) {
          c.vy += GRAVITY * dt;
          c.y += c.vy * dt;
          c.x += c.vx * dt;
          if (c.x < c.r + 4) { c.x = c.r + 4; c.vx = Math.abs(c.vx) * 0.82; }
          if (c.x > VW - c.r - 4) { c.x = VW - c.r - 4; c.vx = -Math.abs(c.vx) * 0.82; }
        }
        c.spin += c.vspin * dt;
        c.pulse += dt * 5.4;
        if (c.y > FLOOR_Y + 26 && c.vy > 0) {
          if (c.kind === 'bomb') { c.dead = true; }
          else { missCore(c); }
        }
      }

      /* 반토막 물리 */
      for (var h = halves.length - 1; h >= 0; h--) {
        var hl = halves[h];
        hl.life -= dt;
        if (hl.life <= 0) { halves.splice(h, 1); continue; }
        hl.vy += GRAVITY * 0.86 * dt;
        hl.x += hl.vx * dt;
        hl.y += hl.vy * dt;
        hl.rot += hl.vrot * dt;
        hl.vx *= 0.995;
      }

      stepParticles(dt);

      /* 콤보 유지 시간 */
      if (combo > 0) {
        comboGrace -= dt;
        if (comboGrace <= 0) { combo = 0; }
      }

      /* 게이지 자연 감소 */
      if (feverT > 0) {
        feverT -= dt;
        if (feverT <= 0) {
          feverT = 0;
          gauge = 0;
          addText(VW / 2, 300, 'FEVER END', 'rgba(255,212,92,0.8)', 18, 0.9);
        }
      } else if (gauge > 0) {
        gauge = Math.max(0, gauge - dt * 2.6);
      }

      if (invuln > 0) { invuln -= dt; }
      if (shakeT > 0) { shakeT -= dt; }
      if (flashT > 0) { flashT -= dt; }
    }

    function stepParticles(dt) {
      var i;
      for (i = sparks.length - 1; i >= 0; i--) {
        var sp = sparks[i];
        sp.life -= dt;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        sp.vy += 640 * dt;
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
      for (i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= dt;
        if (trail[i].life <= 0) { trail.splice(i, 1); }
      }
    }

    /* ---------------- 5-12. 그리기 : 배경 ---------------- */
    function drawBackground() {
      if (!backdrop) { backdrop = buildBackdrop(); }
      ctx.drawImage(backdrop, 0, 0, VW, VH);

      /* 흐르는 안개 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 3; i++) {
        var y = 300 + i * 148 + Math.sin(tGlobal * 0.5 + i) * 10;
        var g = ctx.createLinearGradient(0, y - 40, 0, y + 40);
        g.addColorStop(0, 'rgba(120,60,200,0)');
        g.addColorStop(0.5, 'rgba(120,60,200,0.055)');
        g.addColorStop(1, 'rgba(120,60,200,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y - 40, VW, 80);
      }
      ctx.restore();

      /* 떠다니는 꽃잎 */
      ctx.save();
      for (var p = 0; p < 16; p++) {
        var px = ((p * 71 + tGlobal * (14 + p * 2)) % (VW + 60)) - 30;
        var py = 140 + ((p * 137 + tGlobal * 26) % 600);
        var sway = Math.sin(tGlobal * 1.4 + p) * 9;
        ctx.globalAlpha = 0.22 + (p % 4) * 0.06;
        ctx.fillStyle = p % 3 === 0 ? '#ff9ad5' : '#c9a8ff';
        ctx.beginPath();
        ctx.ellipse(px + sway, py, 3.1, 1.7, tGlobal * 1.2 + p, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    /* ---------------- 5-13. 그리기 : 코어 ---------------- */
    var glowCache = {};

    function glowSprite(color) {
      if (glowCache[color]) { return glowCache[color]; }
      var s = document.createElement('canvas');
      s.width = 128;
      s.height = 128;
      var g = s.getContext('2d');
      var rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      rg.addColorStop(0, rgba(color, 0.80));
      rg.addColorStop(0.32, rgba(color, 0.34));
      rg.addColorStop(1, rgba(color, 0));
      g.fillStyle = rg;
      g.fillRect(0, 0, 128, 128);
      glowCache[color] = s;
      return s;
    }

    function drawCore(c) {
      if (c.kind === 'bomb') { drawBomb(c); return; }
      var col = c.gold ? C.gold : c.color;
      var pulse = 0.5 + 0.5 * Math.sin(c.pulse);
      var r = c.r;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var gs = glowSprite(col);
      var gsz = r * (4.2 + pulse * 0.7);
      ctx.globalAlpha = c.gold ? 0.95 : 0.72;
      ctx.drawImage(gs, c.x - gsz / 2, c.y - gsz / 2, gsz, gsz);
      ctx.restore();

      ctx.save();
      ctx.translate(c.x, c.y);

      /* 바깥 링 */
      ctx.strokeStyle = rgba(col, 0.95);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();

      /* 내부 디스크 */
      var disc = ctx.createRadialGradient(-r * 0.3, -r * 0.34, 1, 0, 0, r);
      disc.addColorStop(0, rgba(col, 0.55));
      disc.addColorStop(1, rgba(col, 0.10));
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(0, 0, r - 2, 0, TAU);
      ctx.fill();

      /* 회전 삼각형 */
      ctx.save();
      ctx.rotate(c.spin);
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.7;
      polygon(ctx, 0, 0, r * 0.62, 3, 0);
      ctx.stroke();
      ctx.restore();

      /* 코어 중심 */
      ctx.fillStyle = c.gold ? '#fff8d8' : '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.20 + pulse * 1.2, 0, TAU);
      ctx.fill();

      /* 궤도 입자 */
      for (var i = 0; i < 3; i++) {
        var a = c.spin * 1.6 + i * TAU / 3;
        var ox = Math.cos(a) * (r + 6);
        var oy = Math.sin(a) * (r + 6);
        ctx.fillStyle = rgba(col, 0.85);
        ctx.beginPath();
        ctx.arc(ox, oy, 1.8, 0, TAU);
        ctx.fill();
      }

      /* 골드 왕관 */
      if (c.gold) {
        ctx.strokeStyle = rgba(C.gold2, 0.9);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, r + 5 + pulse * 2.4, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBomb(c) {
      var pulse = 0.5 + 0.5 * Math.sin(c.pulse * 1.4);
      var r = c.r;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var gs = glowSprite(C.red);
      var gsz = r * (3.6 + pulse * 1.0);
      ctx.globalAlpha = 0.62;
      ctx.drawImage(gs, c.x - gsz / 2, c.y - gsz / 2, gsz, gsz);
      ctx.restore();

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.spin * 0.5);

      /* 가시 8개 */
      ctx.strokeStyle = rgba(C.red, 0.9);
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (var i = 0; i < 8; i++) {
        var a = i * TAU / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r - 2), Math.sin(a) * (r - 2));
        ctx.lineTo(Math.cos(a) * (r + 8 + pulse * 2), Math.sin(a) * (r + 8 + pulse * 2));
        ctx.stroke();
      }

      /* 몸체 */
      var body = ctx.createRadialGradient(-r * 0.3, -r * 0.34, 1, 0, 0, r);
      body.addColorStop(0, 'rgba(90,16,30,1)');
      body.addColorStop(0.7, 'rgba(40,6,16,1)');
      body.addColorStop(1, 'rgba(18,2,8,1)');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(C.red, 0.95);
      ctx.lineWidth = 2.2;
      ctx.stroke();

      /* 경고 X */
      ctx.strokeStyle = rgba(C.orange, 0.95);
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      var q = r * 0.42;
      ctx.beginPath();
      ctx.moveTo(-q, -q); ctx.lineTo(q, q);
      ctx.moveTo(q, -q); ctx.lineTo(-q, q);
      ctx.stroke();

      /* 위험 펄스 링 */
      ctx.strokeStyle = 'rgba(255,84,112,' + (0.55 - pulse * 0.35).toFixed(2) + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r + 13 + pulse * 5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    function drawIdleCores() {
      var t = tGlobal;
      var defs = [
        { x: 122, y: 330, c: C.cyan, ph: 0 },
        { x: 300, y: 262, c: C.pink, ph: 1.4 },
        { x: 214, y: 452, c: C.lime, ph: 2.6 }
      ];
      for (var i = 0; i < defs.length; i++) {
        var d = defs[i];
        var fake = {
          x: d.x, y: d.y + Math.sin(t * 1.5 + d.ph) * 12,
          r: CORE_R, color: d.c, gold: false,
          spin: t * 1.1 + d.ph, pulse: t * 3 + d.ph, kind: 'core', dead: false
        };
        drawCore(fake);
      }
    }

    /* ---------------- 5-14. 그리기 : 반토막 / 파티클 ---------------- */
    function drawHalves() {
      for (var i = 0; i < halves.length; i++) {
        var h = halves[i];
        var a = clamp(h.life / h.max, 0, 1);
        var col = h.gold ? C.gold : h.color;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(h.x, h.y);
        ctx.rotate(h.cutA);
        ctx.beginPath();
        if (h.side > 0) { ctx.arc(0, 0, h.r, Math.PI, TAU); }
        else { ctx.arc(0, 0, h.r, 0, Math.PI); }
        ctx.closePath();
        var fg = ctx.createLinearGradient(0, -h.r, 0, h.r);
        fg.addColorStop(0, rgba(col, 0.92));
        fg.addColorStop(0.55, rgba(col, 0.55));
        fg.addColorStop(1, rgba(col, 0.26));
        ctx.fillStyle = fg;
        ctx.fill();
        ctx.strokeStyle = rgba(col, 0.92);
        ctx.lineWidth = 1.7;
        ctx.stroke();
        /* 절단면 광 */
        ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.9).toFixed(2) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-h.r, 0);
        ctx.lineTo(h.r, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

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
        ctx.lineTo(s.x - s.vx * 0.018, s.y - s.vy * 0.018);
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
        var r = lerp(rg.r, rg.r1, easeOutCubic(p));
        var a = (1 - p) * 0.9;
        ctx.globalAlpha = a;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(0.6, rg.w * (1 - p));
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, r, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTrail() {
      if (trail.length < 2) { return; }
      var col = feverT > 0 ? C.gold : C.cyan2;
      var col2 = feverT > 0 ? C.gold2 : C.pink;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (var pass = 0; pass < 3; pass++) {
        var baseW = pass === 0 ? 17 : (pass === 1 ? 8 : 2.8);
        var baseA = pass === 0 ? 0.10 : (pass === 1 ? 0.26 : 0.95);
        for (var i = 1; i < trail.length; i++) {
          var p0 = trail[i - 1];
          var p1 = trail[i];
          var f = clamp(p1.life / p1.max, 0, 1);
          if (f <= 0) { continue; }
          ctx.globalAlpha = baseA * f;
          ctx.strokeStyle = pass === 2 ? col : (pass === 1 ? col : col2);
          ctx.lineWidth = baseW * f;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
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
        var pop = t.max - t.life < 0.12 ? 0.7 + (t.max - t.life) / 0.12 * 0.3 : 1;
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.font = '800 ' + Math.round(t.size * pop) + 'px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(2,2,10,0.66)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }

    /* ---------------- 5-15. 그리기 : HUD ---------------- */
    function drawHUD() {
      var i;
      /* 상단 패널 */
      var pg = ctx.createLinearGradient(0, 0, 0, 132);
      pg.addColorStop(0, 'rgba(6,4,18,0.86)');
      pg.addColorStop(0.7, 'rgba(6,4,18,0.42)');
      pg.addColorStop(1, 'rgba(6,4,18,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(0, 0, VW, 132);

      /* SCORE */
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(200,220,255,0.62)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', 16, 26);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '800 28px ' + FONT;
      ctx.fillText(fmt(score), 16, 55);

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

      /* MISS 핍 */
      ctx.fillStyle = 'rgba(200,220,255,0.5)';
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText('MISS', VW - 16 - MISS_LIMIT * 11 - 8, 54);
      ctx.textAlign = 'right';
      for (i = 0; i < MISS_LIMIT; i++) {
        var px = VW - 16 - (MISS_LIMIT - i) * 11;
        var on = i < misses;
        ctx.beginPath();
        ctx.arc(px + 4, 50, 3.1, 0, TAU);
        ctx.fillStyle = on ? C.red : 'rgba(255,255,255,0.16)';
        ctx.fill();
      }

      /* 게이지 */
      var gx = 16, gy = 84, gw = VW - 32, gh = 9;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      roundRect(ctx, gx, gy, gw, gh, 5);
      ctx.fill();
      var gp = feverT > 0 ? clamp(feverT / FEVER_TIME, 0, 1) : clamp(gauge / 100, 0, 1);
      if (gp > 0.001) {
        if (feverT > 0) {
          ctx.fillStyle = C.gold;
        } else {
          var gg = ctx.createLinearGradient(gx, 0, gx + gw, 0);
          gg.addColorStop(0, C.cyan);
          gg.addColorStop(0.55, C.pink);
          gg.addColorStop(1, C.gold);
          ctx.fillStyle = gg;
        }
        roundRect(ctx, gx, gy, Math.max(5, gw * gp), gh, 5);
        ctx.fill();
      }
      /* 게이지 눈금 */
      ctx.strokeStyle = 'rgba(6,4,18,0.55)';
      ctx.lineWidth = 1;
      for (i = 1; i < 4; i++) {
        var tx = gx + gw * (i / 4);
        ctx.beginPath();
        ctx.moveTo(tx, gy + 1);
        ctx.lineTo(tx, gy + gh - 1);
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillStyle = feverT > 0 ? C.gold2 : 'rgba(200,220,255,0.62)';
      ctx.fillText(feverT > 0 ? ('SAMURAI FEVER · ' + feverT.toFixed(1) + 's') : ('BLADE GAUGE · LV ' + level), gx, gy - 5);

      ctx.textAlign = 'right';
      ctx.fillStyle = feverT > 0 ? C.gold : 'rgba(200,220,255,0.7)';
      ctx.fillText(feverT > 0 ? 'x2 SCORE' : (Math.round(gauge) + '%'), gx + gw, gy - 5);

      /* 콤보 */
      if (combo >= 2) {
        var cScale = 1 + Math.min(0.5, (comboGrace > 2.2 ? 0.3 : 0));
        ctx.save();
        ctx.textAlign = 'center';
        ctx.globalAlpha = clamp(comboGrace / 2.5, 0, 1) * 0.95 + 0.05;
        ctx.font = '800 ' + Math.round(30 * cScale) + 'px ' + FONT;
        var ccol = feverT > 0 ? C.gold : (combo >= 12 ? C.pink : (combo >= 6 ? C.violet : C.cyan));
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(4,3,12,0.7)';
        ctx.strokeText(combo + ' COMBO', VW / 2, 152);
        ctx.fillStyle = ccol;
        ctx.fillText(combo + ' COMBO', VW / 2, 152);
        ctx.font = '700 9.5px ' + FONT;
        ctx.fillStyle = 'rgba(220,235,255,0.55)';
        ctx.fillText(feverT > 0 ? 'BOMBS ARE HARMLESS' : 'KEEP THE BLADE MOVING', VW / 2, 168);
        ctx.restore();
      }
    }

    function drawFeverAura() {
      if (feverT <= 0) { return; }
      var p = 0.5 + 0.5 * Math.sin(tGlobal * 7);
      var g = ctx.createRadialGradient(VW / 2, VH * 0.55, VH * 0.18, VW / 2, VH * 0.55, VH * 0.72);
      g.addColorStop(0, 'rgba(255,212,92,0)');
      g.addColorStop(0.75, 'rgba(255,180,60,' + (0.05 + p * 0.035).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,120,40,' + (0.14 + p * 0.05).toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      /* 황금 스캔라인 */
      ctx.save();
      ctx.globalAlpha = 0.10 + p * 0.05;
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 1;
      var yy = (tGlobal * 220) % VH;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(VW, yy);
      ctx.stroke();
      ctx.restore();
    }

    function drawFlash() {
      if (flashT <= 0) { return; }
      var a = clamp(flashT / 0.45, 0, 1) * flashA;
      ctx.fillStyle = 'rgba(255,60,90,' + a.toFixed(3) + ')';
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

      drawBackground();

      /* 검기 아래 잔상 글로우 */
      drawFeverAura();

      if (!started || over) { drawIdleCores(); }

      for (var i = 0; i < cores.length; i++) {
        if (!cores[i].dead) { drawCore(cores[i]); }
      }
      drawHalves();
      drawSparks();
      drawRings();
      drawTrail();
      drawTexts();

      ctx.restore();

      /* HUD는 흔들림 없이 */
      drawHUD();
      drawFlash();

      /* 가장자리 비네트 */
      var vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.30, VW / 2, VH / 2, VH * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);

      /* 미세 스캔라인 */
      ctx.save();
      ctx.globalAlpha = 0.045;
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
      if (!paused) {
        update(dt);
      }
      draw();
    }

    /* ---------------- 5-17. 입력 ---------------- */
    function onPointerDown(e) {
      if (e && e.button !== undefined && e.button > 0) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      strokeBegin(p.x, p.y);
      if (e && e.cancelable) { e.preventDefault(); }
      try {
        if (canvas.setPointerCapture && e.pointerId !== undefined) {
          canvas.setPointerCapture(e.pointerId);
        }
      } catch (err) { }
    }

    function onPointerMove(e) {
      if (!stroke.active) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      strokeMove(p.x, p.y);
      if (e && e.cancelable) { e.preventDefault(); }
    }

    function onPointerUp() {
      strokeEnd();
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
      cores = [];
      halves = [];
      sparks = [];
      texts = [];
      trail = [];
      rings = [];
      score = 0;
      combo = 0;
      bestCombo = 0;
      comboGrace = 0;
      gauge = 0;
      hearts = 3;
      misses = 0;
      cuts = 0;
      blitzCount = 0;
      feverT = 0;
      invuln = 0;
      shakeT = 0;
      flashT = 0;
      coinsEarned = 0;
      level = 1;
      spawnT = 0.65;
      runTime = 0;
      stroke.active = false;
      stroke.count = 0;
      over = false;
      started = true;
      paused = false;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
    }

    function endRun() {
      if (over) { return; }
      over = true;
      stroke.active = false;
      var prevBest = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;
      bestScore = Math.max(prevBest, score);
      if (score > prevBest && typeof A.setBest === 'function') {
        try { A.setBest(score); } catch (e) { }
      }
      coinsEarned = clamp(Math.round(score / 620), 1, MAX_COINS);
      if (typeof A.addCoins === 'function') { A.addCoins(coinsEarned, '슬래시 도장'); }
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      overScoreVal.textContent = fmt(score);
      overComboVal.textContent = String(bestCombo);
      overCutsVal.textContent = String(cuts);
      overCoinVal.textContent = '+' + coinsEarned;
      overBest.textContent = 'BEST ' + fmt(bestScore) + (score > prevBest && score > 0 ? ' · 신기록!' : '') +
        ' · BLITZ ' + blitzCount + '회';
      overTitle.textContent = feverCount > 0 ? 'SAMURAI LEGEND' : 'CLEAVE END';
      overTitle.className = 'nsl-title' + (feverCount > 0 ? ' fever' : '');
      overVeil.hidden = false;
      SFX.over();
      if (typeof A.toast === 'function') { A.toast('+' + coinsEarned + ' 🪙'); }
    }

    function setPaused(v) {
      v = !!v;
      if (paused === v) { return; }
      paused = v;
      pauseVeil.hidden = !v;
      if (v) { stroke.active = false; }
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
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      try { styleEl.parentNode && styleEl.parentNode.removeChild(styleEl); } catch (e) { }
      try { host.parentNode && host.parentNode.removeChild(host); } catch (e) { }
      cores = []; halves = []; sparks = []; texts = []; trail = []; rings = [];
      backdrop = null;
      glowCache = {};
    }

    /* ---------------- 5-19. 이벤트 연결 ---------------- */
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
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    /* ---------------- 5-20. 시작 ---------------- */
    resize();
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
        return {
          started: started, paused: paused, over: over,
          score: score, combo: combo, bestCombo: bestCombo,
          hearts: hearts, gauge: Math.round(gauge), fever: feverT,
          misses: misses, cuts: cuts, blitz: blitzCount,
          level: level, fps: Math.round(fpsAvg),
          coins: coinsEarned, cores: cores.length,
          best: (typeof A.getBest === 'function') ? (A.getBest() || 0) : bestScore
        };
      },
      __qaStart: startRun,
      __qaSpawn: function (n) {
        var out = [];
        var total = n || 3;
        for (var i = 0; i < total; i++) {
          var c = spawnCore({
            x: 108 + i * 132, y: 430, vx: 0, vy: 0, still: true,
            color: CORE_KINDS[i % CORE_KINDS.length].color
          });
          out.push({ x: c.x, y: c.y });
        }
        return out;
      },
      __qaSpawnBomb: function (x, y) {
        var c = spawnCore({ kind: 'bomb', x: x || 240, y: y || 430, vx: 0, vy: 0, still: true });
        return { x: c.x, y: c.y };
      },
      __qaCutAll: autoSlashAll,
      __qaSlash: function (x1, y1, x2, y2) {
        return slashSegment(x1, y1, x2, y2, Math.atan2(y2 - y1, x2 - x1));
      },
      __qaBlitz: function (n) {
        stroke.count = n || 3;
        strokeEnd();
        return blitzCount;
      },
      __qaFever: startFever,
      __qaGauge: function (v) { gauge = clamp(v, 0, 100); },
      __qaMiss: function () { misses = MISS_LIMIT - 1; return misses; },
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
    id: 'neon-slash',
    name: '네온 슬래시 도장: 코어 베기',
    icon: '\u2694\uFE0F',
    genre: '액션',
    desc: '아래에서 포물선으로 솟구치는 네온 코어를 드래그 검기로 베는 쾌감 액션. 한 스와이프 3개 이상 BLITZ COMBO · 가시 폭탄(하트 3) · 놓침 8회 = 하트 -1 · 12콤보/게이지 100% → SAMURAI FEVER 8초(황금 검기·폭탄 무효·점수 ×2).',
    accents: ['#ff4fd8', '#4de8ff'],
    keywords: '슬래시 베기 검 도장 사무라이 액션 스와이프 코어 콤보 피버 네온 slash samurai sword swipe slice combo fever',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
