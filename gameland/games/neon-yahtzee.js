/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON YAHTZEE DICE — 5 DICE JACKPOT  (id: neon-yahtzee)
 * ----------------------------------------------------------------------------
 *  v5.7 신작 2호 (94번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 60fps
 *
 *  규칙
 *    · 5개의 네온 주사위를 턴당 최대 3번 굴려 12개 족보를 채우는 정통 야추.
 *    · 주사위 탭 = HOLD(잠금), 🎲 굴리기 버튼, 아직 비어 있는 모든 칸에
 *      현재 주사위 기준 예상 점수를 실시간 미리보기(0점 vs 고득점 구분).
 *    · 상단 6종(1~6 눈 합계) + 상단 63점 이상 +35 보너스
 *      하단 6종(초이스 · 포카드 · 풀하우스 · 스몰/라지 스트레이트 · 야추 50점)
 *    · 스페셜 족보 달성 시 🔥 LUCKY ROLL FEVER — 다음 턴 획득 점수 ×1.5 +
 *      네온 골드 오라.
 *    · 12턴 완료 시 최종 점수 + 상단 보너스 정산.
 *
 *  연출
 *    · 네온 다이스 트레이 · 주사위 굴림 회전/바운스 · HOLD 자석 링 ·
 *      점수 미리보기 하이라이트 · 잭팟 버스트 · 골드 피버 오라
 *    · WebAudio 주사위 딸깍 · 잠금 틱 · 족보 기록 차임 · 야추 팡파르
 *
 *  포털 계약
 *    destroy() · pause()/resume()(입력 가드) · resize() · api.setBest 실시간
 *    종료 시 결과 오버레이(.gm-overlay / .gm-result-card, '다시 도전')
 *    @media (max-height:620px) 4분할 압축 카드 — 12칸 점수표가 스크롤 없이
 *    한눈에 들어오는 고정 레이아웃
 * ============================================================================
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') { return; }

  /* ==========================================================================
   * 0. 상수 · 족보 · 헬퍼
   * ========================================================================== */
  var VW = 480;
  var VH = 854;
  var MAX_DPR = 2;
  var TAU = Math.PI * 2;

  var HUD_H = 62;
  var DICE_Y = 86;
  var DIE = 70;
  var DIE_GAP = 9;
  var ROLL_Y = 202;
  var ROLL_H = 52;
  var STRIP_Y = 262;
  var BOARD_Y = 300;
  var ROW_H = 36;
  var TOTAL_ROWS = 12;

  var UPPER_TARGET = 63;
  var UPPER_BONUS = 35;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#04060f', bg1: '#0a0a22', bg2: '#170a2a',
    cyan: '#34e6ff', cyanSoft: '#c8faff',
    pink: '#ff4fd8', gold: '#ffd45c', green: '#6dffab',
    violet: '#c9a7ff', red: '#ff5468', orange: '#ff9a3c',
    steel: '#7c8bb0', ink: '#eef6ff', dim: '#61708f', line: 'rgba(120,150,220,0.16)'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

  function rr(g, x, y, w, h, r) {
    var rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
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

  function hexA(hex, a) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ---------------- 족보 정의 ---------------- */
  var CATS = [
    { id: 'ones',   up: true, face: 1, icon: '\u2680', name: '1 눈',   rule: '1 눈 합계' },
    { id: 'twos',   up: true, face: 2, icon: '\u2681', name: '2 눈',   rule: '2 눈 합계' },
    { id: 'threes', up: true, face: 3, icon: '\u2682', name: '3 눈',   rule: '3 눈 합계' },
    { id: 'fours',  up: true, face: 4, icon: '\u2683', name: '4 눈',   rule: '4 눈 합계' },
    { id: 'fives',  up: true, face: 5, icon: '\u2684', name: '5 눈',   rule: '5 눈 합계' },
    { id: 'sixes',  up: true, face: 6, icon: '\u2685', name: '6 눈',   rule: '6 눈 합계' },
    { id: 'choice', name: '초이스',           rule: '5개 전체 합',        special: false },
    { id: 'four',   name: '포카드',           rule: '같은 눈 4개 = 전체 합', special: true },
    { id: 'full',   name: '풀하우스',         rule: '3+2 = 25',            special: true },
    { id: 'small',  name: '스몰 스트레이트',  rule: '4연속 = 15',          special: true },
    { id: 'large',  name: '라지 스트레이트',  rule: '5연속 = 30',          special: true },
    { id: 'yacht',  name: '네온 야추',        rule: '5개 동일 = 50',       special: true }
  ];
  var CAT_MAP = {};
  for (var ci = 0; ci < CATS.length; ci++) { CAT_MAP[CATS[ci].id] = CATS[ci]; }

  function counts(dice) {
    var c = [0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < dice.length; i++) { c[dice[i]]++; }
    return c;
  }
  function diceSum(dice) {
    var s = 0;
    for (var i = 0; i < dice.length; i++) { s += dice[i]; }
    return s;
  }
  function hasStraight(dice, len) {
    var seen = [false, false, false, false, false, false, false];
    for (var i = 0; i < dice.length; i++) { seen[dice[i]] = true; }
    var run = 0;
    for (var f = 1; f <= 6; f++) {
      if (seen[f]) { run++; if (run >= len) { return true; } }
      else { run = 0; }
    }
    return false;
  }
  function scoreFor(id, dice) {
    var c = counts(dice);
    var sum = diceSum(dice);
    switch (id) {
      case 'ones': return c[1] * 1;
      case 'twos': return c[2] * 2;
      case 'threes': return c[3] * 3;
      case 'fours': return c[4] * 4;
      case 'fives': return c[5] * 5;
      case 'sixes': return c[6] * 6;
      case 'choice': return sum;
      case 'four':
        for (var f = 1; f <= 6; f++) { if (c[f] >= 4) { return sum; } }
        return 0;
      case 'full': {
        var three = false, two = false, five = false;
        for (var g = 1; g <= 6; g++) {
          if (c[g] === 5) { five = true; }
          if (c[g] >= 3) { three = true; }
          else if (c[g] === 2) { two = true; }
        }
        return (three && two) || five ? 25 : 0;
      }
      case 'small': return hasStraight(dice, 4) ? 15 : 0;
      case 'large': return hasStraight(dice, 5) ? 30 : 0;
      case 'yacht':
        for (var k = 1; k <= 6; k++) { if (c[k] === 5) { return 50; } }
        return 0;
    }
    return 0;
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 주사위 딸깍 · 잠금 틱 · 기록 차임 · 잭팟 팡파르
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null, master = null, noiseBuf = null, muted = false;

    function allowed() {
      if (typeof api.soundOn === 'boolean') { return api.soundOn; }
      return !muted;
    }
    function ac() {
      if (!allowed()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try { ctx = new AC(); } catch (e) { ctx = null; }
        if (!ctx) { return null; }
        master = ctx.createGain();
        master.gain.value = 0.40;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
      return ctx;
    }
    function tone(o) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, o.freq), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur); }
      var peak = o.gain == null ? 0.12 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack == null ? 0.006 : o.attack));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + o.dur + 0.02);
    }
    function noise(dur, gain, freq, q, delay, type) {
      var c = ac();
      if (!c) { return; }
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.4), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.value = freq || 1400;
      f.Q.value = q == null ? 1.0 : q;
      var g = c.createGain();
      g.gain.setValueAtTime(gain || 0.08, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      roll: function () {
        for (var i = 0; i < 4; i++) {
          noise(0.05, 0.05, 2200 + i * 260, 1.4, i * 0.055);
          tone({ freq: 320 + i * 90, to: 180, dur: 0.05, type: 'square', gain: 0.025, delay: i * 0.055 });
        }
      },
      settle: function () {
        noise(0.08, 0.07, 900, 1.0);
        tone({ freq: 260, to: 150, dur: 0.10, type: 'triangle', gain: 0.06 });
      },
      hold: function (on) {
        tone({ freq: on ? 880 : 620, to: on ? 1240 : 520, dur: 0.07, type: 'triangle', gain: 0.06 });
      },
      record: function (pts) {
        var base = 440 + Math.min(8, Math.floor(pts / 8)) * 55;
        tone({ freq: base, dur: 0.12, type: 'triangle', gain: 0.08 });
        tone({ freq: base * 1.5, dur: 0.14, type: 'sine', gain: 0.05, delay: 0.06 });
      },
      jackpot: function () {
        [523, 659, 784, 1046, 1318, 1568, 2093].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'square', gain: 0.045, delay: i * 0.06 });
          tone({ freq: f * 2, dur: 0.2, type: 'sine', gain: 0.035, delay: i * 0.06 + 0.01 });
        });
        noise(0.5, 0.05, 2600, 0.9);
      },
      fever: function () {
        [784, 988, 1175, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.06, delay: i * 0.07 });
        });
      },
      turn: function () {
        tone({ freq: 660, dur: 0.09, type: 'sine', gain: 0.05 });
        tone({ freq: 990, dur: 0.11, type: 'sine', gain: 0.04, delay: 0.08 });
      },
      warn: function () {
        tone({ freq: 300, to: 220, dur: 0.1, type: 'square', gain: 0.045 });
      },
      over: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.08, delay: i * 0.1 });
        });
        tone({ freq: 1568, dur: 0.5, type: 'sine', gain: 0.05, delay: 0.42 });
      },
      ui: function () {
        tone({ freq: 720, to: 960, dur: 0.06, type: 'triangle', gain: 0.07 });
      }
    };
  }

  /* ==========================================================================
   * 2. 허브 카드 프리뷰 — 굴러가는 네온 주사위 5개 + 골드 오라
   * ========================================================================== */
  var PIPS = {
    1: [[1, 1]],
    2: [[0, 0], [2, 2]],
    3: [[0, 0], [1, 1], [2, 2]],
    4: [[0, 0], [2, 0], [0, 2], [2, 2]],
    5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
    6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]]
  };

  function drawPips(g, cx, cy, size, face, col) {
    var p = PIPS[face] || PIPS[1];
    var step = size * 0.26;
    g.fillStyle = col;
    for (var i = 0; i < p.length; i++) {
      g.beginPath();
      g.arc(cx + (p[i][0] - 1) * step, cy + (p[i][1] - 1) * step, size * 0.085, 0, TAU);
      g.fill();
    }
  }

  function preview(c2, w, h, time) {
    var t = (time || 0) / 1000;
    var bg = c2.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#05060f');
    bg.addColorStop(0.6, '#0d0a26');
    bg.addColorStop(1, '#1c0b2c');
    c2.fillStyle = bg;
    c2.fillRect(0, 0, w, h);

    /* 골드 오라 */
    var aura = c2.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.52);
    aura.addColorStop(0, 'rgba(255,212,92,0.16)');
    aura.addColorStop(0.5, 'rgba(255,79,216,0.06)');
    aura.addColorStop(1, 'rgba(255,212,92,0)');
    c2.fillStyle = aura;
    c2.fillRect(0, 0, w, h);

    var ds = Math.min(w * 0.155, h * 0.19);
    var gap = ds * 0.14;
    var total = ds * 5 + gap * 4;
    var x0 = (w - total) / 2;
    var cy = h * 0.5;
    for (var i = 0; i < 5; i++) {
      var bob = Math.sin(t * 2.6 + i * 0.8) * ds * 0.08;
      var rot = Math.sin(t * 1.7 + i * 1.3) * 0.22;
      var dx = x0 + i * (ds + gap) + ds / 2;
      var dy = cy + bob;
      c2.save();
      c2.translate(dx, dy);
      c2.rotate(rot);
      c2.fillStyle = i === 2 ? 'rgba(40,30,14,0.98)' : 'rgba(10,20,40,0.96)';
      rr(c2, -ds / 2, -ds / 2, ds, ds, ds * 0.2);
      c2.fill();
      c2.strokeStyle = i === 2 ? 'rgba(255,212,92,0.95)' : 'rgba(52,230,255,0.8)';
      c2.lineWidth = 1.6;
      rr(c2, -ds / 2 + 0.8, -ds / 2 + 0.8, ds - 1.6, ds - 1.6, ds * 0.2);
      c2.stroke();
      var face = [5, 3, 6, 2, 4][i];
      drawPips(c2, 0, 0, ds, face, i === 2 ? '#ffd45c' : '#c8faff');
      c2.restore();
    }

    /* 스파클 */
    for (var s = 0; s < 8; s++) {
      var sx = ((s * 71 + 19) % 100) / 100 * w;
      var sy = h * (0.12 + ((s * 37) % 76) / 100);
      var a = 0.25 + 0.6 * Math.abs(Math.sin(t * 2.4 + s));
      c2.fillStyle = 'rgba(255,212,92,' + (a * 0.7).toFixed(3) + ')';
      c2.fillRect(sx, sy, 1.6, 1.6);
    }

    /* 점수판 라인 */
    c2.strokeStyle = 'rgba(52,230,255,0.16)';
    c2.lineWidth = 1;
    for (var r = 0; r < 4; r++) {
      var yy = h * 0.76 + r * h * 0.045;
      c2.beginPath();
      c2.moveTo(w * 0.16, yy);
      c2.lineTo(w * 0.84, yy);
      c2.stroke();
    }
    c2.fillStyle = 'rgba(255,212,92,0.55)';
    c2.fillRect(w * 0.62, h * 0.755, w * 0.18, 2);
  }

  /* ==========================================================================
   * 3. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.nyz-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nyz-host [hidden]{display:none !important;}',
      '.nyz-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nyz-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(255,212,92,0.12),rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));}',
      '.nyz-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef6ff;',
      'background:linear-gradient(165deg,rgba(16,14,40,0.97),rgba(6,8,20,0.99));',
      'border:1.5px solid rgba(255,212,92,0.38);box-shadow:0 0 38px rgba(255,212,92,0.12),0 0 74px rgba(52,230,255,0.10);}',
      '.nyz-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,212,92,0.85));}',
      '.nyz-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#ffd45c,#ff4fd8,#34e6ff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nyz-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#ffe6a8;opacity:0.9;}',
      '.nyz-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#e6e0f5;}',
      '.nyz-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#c9c4dd;}',
      '.nyz-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.nyz-rules b{color:#ffd45c;font-weight:700;flex:0 0 62px;}',
      '.nyz-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#1a1204;cursor:pointer;',
      'background:linear-gradient(90deg,#ffd45c,#ff9a3c 55%,#ff4fd8);box-shadow:0 6px 24px rgba(255,212,92,0.24);}',
      '.nyz-btn:active{transform:scale(0.965);}',
      '.nyz-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(255,212,92,0.36);',
      'background:rgba(255,212,92,0.08);color:#ffe9b8;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nyz-btn2:active{transform:scale(0.97);}',
      '.nyz-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#9d95b3;}',
      '.nyz-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nyz-stat{padding:9px 6px;border-radius:12px;background:rgba(255,212,92,0.07);border:1px solid rgba(255,212,92,0.2);}',
      '.nyz-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#d8c48a;}',
      '.nyz-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef6ff;font-variant-numeric:tabular-nums;}',
      '.nyz-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#fff6d8;}',
      '.nyz-over-title.hot{background:linear-gradient(90deg,#ffd45c,#ff4fd8,#34e6ff);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nyz-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#fff9e8;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(255,212,92,0.44);}',
      '.nyz-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nyz-veil{padding:6px;}',
      '.nyz-card{padding:10px 14px 9px;border-radius:16px;}',
      '.nyz-ico{font-size:26px;}',
      '.nyz-title{font-size:18px;}',
      '.nyz-sub{font-size:8px;letter-spacing:1.5px;}',
      '.nyz-desc{display:none;}',
      '.nyz-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.nyz-rules li{margin-bottom:0;}',
      '.nyz-rules b{flex:0 0 56px;}',
      '.nyz-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nyz-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nyz-note{display:none;}',
      '.nyz-stats{gap:5px;margin-top:8px;}',
      '.nyz-stat{padding:5px 4px;}',
      '.nyz-stat span{font-size:8.5px;}',
      '.nyz-stat strong{font-size:15px;}',
      '.nyz-over-title{font-size:18px;}',
      '.nyz-scoreline{margin-top:4px;font-size:19px;}',
      '.nyz-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nyz-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nyz-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nyz-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nyz-veil');
    var startCard = el('div', 'nyz-card');
    startCard.appendChild(el('div', 'nyz-ico', '\uD83C\uDFB2'));
    startCard.appendChild(el('div', 'nyz-title', '네온 야추 다이스'));
    startCard.appendChild(el('div', 'nyz-sub', '5 DICE JACKPOT \u00B7 NEON YAHTZEE'));
    startCard.appendChild(el('div', 'nyz-desc',
      '5개의 주사위를 턴당 최대 3번 굴려 12칸 점수판을 채우세요. ' +
      '주사위를 탭하면 잠기고, 비어 있는 칸에는 지금 주사위 기준 예상 점수가 실시간으로 보입니다.'));
    var rules = el('ul', 'nyz-rules');
    [
      ['상단', '1~6 눈 합계 \u00B7 63점 이상 +35'],
      ['하단', '초이스 \u00B7 포카드 \u00B7 풀하우스'],
      ['스트레이트', '4연속 15 \u00B7 5연속 30'],
      ['야추', '5개 동일 = 50점'],
      ['피버', '스페셜 족보 → 다음 턴 \u00D71.5']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nyz-btn', '\u25B6 야추 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nyz-note', '12턴 점수판 \u00B7 HOLD \u00B7 실시간 예상 점수'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nyz-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nyz-card');
    pauseCard.appendChild(el('div', 'nyz-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nyz-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nyz-desc', '주사위가 잠시 멈췄습니다. 준비되면 이어서 굴리세요.'));
    var resumeBtn = el('button', 'nyz-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nyz-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nyz-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nyz-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nyz-card gm-result-card');
    overCard.appendChild(el('div', 'nyz-ico', '\uD83C\uDFB2'));
    var overTitle = el('div', 'nyz-over-title', 'DICE JACKPOT');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nyz-sub', 'NEON YAHTZEE \u00B7 5 DICE JACKPOT'));
    var overScoreLine = el('div', 'nyz-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nyz-stats');
    var overRefs = {};
    [['TOTAL', 'total'], ['UPPER', 'upper'], ['BONUS', 'bonus'], ['JACKPOTS', 'jack']].forEach(function (d) {
      var st = el('div', 'nyz-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nyz-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nyz-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nyz-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';            /* ready | play | over */

    var dice = [1, 2, 3, 4, 5];
    var holds = [false, false, false, false, false];
    var rollFinal = [1, 2, 3, 4, 5];
    var scores = {};
    var turn = 1;
    var rollsLeft = 3;
    var rolled = false;
    var rolling = false;
    var rollT = 0;
    var rollDur = 0.52;
    var rollFaceT = 0;

    var feverNext = false;
    var feverBonus = 0;
    var jackpots = 0;
    var bestScore = 0;

    var fxParts = [];
    var fxTexts = [];
    var burst = null;
    var glowPulse = 0;

    var shakeT = 0, shakeDur = 0.3, shakeMag = 0;
    var flashT = 0, flashDur = 0.4, flashA = 0, flashCol = '255,212,92';

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60, fpsFrames = 0, fpsAcc = 0;
    var lastReported = -1, reportT = 0, pendingScore = -1;
    var backdrop = null;
    var rowRects = [];
    var dieRects = [];
    var rollRect = { x: 36, y: ROLL_Y, w: VW - 72, h: ROLL_H };

    /* ---------------- 3-6. 레이아웃 ---------------- */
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
      layout();
    }

    function layout() {
      dieRects = [];
      var total = DIE * 5 + DIE_GAP * 4;
      var x0 = (VW - total) / 2;
      for (var i = 0; i < 5; i++) {
        dieRects.push({ x: x0 + i * (DIE + DIE_GAP), y: DICE_Y, w: DIE, h: DIE });
      }
      rowRects = [];
      var y = BOARD_Y;
      for (var k = 0; k < 6; k++) {
        rowRects.push({ cat: CATS[k], x: 20, y: y, w: VW - 40, h: ROW_H - 4 });
        y += ROW_H;
      }
      y += 30; /* 상단 보너스 줄 */
      for (var m = 6; m < 12; m++) {
        rowRects.push({ cat: CATS[m], x: 20, y: y, w: VW - 40, h: ROW_H - 4 });
        y += ROW_H;
      }
    }

    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (clientX - r.left) / Math.max(1, r.width) * VW,
        y: (clientY - r.top) / Math.max(1, r.height) * VH
      };
    }
    function inRect(p, r) {
      return !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }

    /* ---------------- 3-7. 배경 ---------------- */
    function buildBackdrop() {
      var c = document.createElement('canvas');
      c.width = VW; c.height = VH;
      var g = c.getContext('2d');
      var grad = g.createLinearGradient(0, 0, 0, VH);
      grad.addColorStop(0, C.bg0);
      grad.addColorStop(0.42, C.bg1);
      grad.addColorStop(1, C.bg2);
      g.fillStyle = grad;
      g.fillRect(0, 0, VW, VH);

      var neb = g.createRadialGradient(VW * 0.5, VH * 0.22, 8, VW * 0.5, VH * 0.22, VW * 0.8);
      neb.addColorStop(0, 'rgba(255,212,92,0.10)');
      neb.addColorStop(0.55, 'rgba(255,79,216,0.05)');
      neb.addColorStop(1, 'rgba(255,212,92,0)');
      g.fillStyle = neb;
      g.fillRect(0, 0, VW, VH);
      var neb2 = g.createRadialGradient(VW * 0.12, VH * 0.78, 6, VW * 0.12, VH * 0.78, VW * 0.7);
      neb2.addColorStop(0, 'rgba(52,230,255,0.08)');
      neb2.addColorStop(1, 'rgba(52,230,255,0)');
      g.fillStyle = neb2;
      g.fillRect(0, 0, VW, VH);

      /* 네온 그리드 */
      for (var x = 0; x <= VW; x += 40) {
        g.strokeStyle = 'rgba(52,230,255,0.045)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x + 0.5, 0);
        g.lineTo(x + 0.5, VH);
        g.stroke();
      }
      for (var y = 0; y <= VH; y += 40) {
        g.strokeStyle = 'rgba(255,79,216,0.035)';
        g.beginPath();
        g.moveTo(0, y + 0.5);
        g.lineTo(VW, y + 0.5);
        g.stroke();
      }

      /* 별 */
      for (var i = 0; i < 70; i++) {
        var sx = rand(0, VW), sy = rand(0, VH), a = rand(0.1, 0.5);
        g.fillStyle = 'rgba(220,240,255,' + a.toFixed(2) + ')';
        g.fillRect(sx, sy, rand(0.6, 1.6), rand(0.6, 1.6));
      }

      /* 하단 유리 반사 */
      var refl = g.createLinearGradient(0, VH * 0.72, 0, VH);
      refl.addColorStop(0, 'rgba(255,212,92,0)');
      refl.addColorStop(1, 'rgba(255,212,92,0.035)');
      g.fillStyle = refl;
      g.fillRect(0, VH * 0.72, VW, VH * 0.28);
      return c;
    }

    /* ---------------- 3-8. 점수 계산 ---------------- */
    function upperSum() {
      var s = 0;
      for (var i = 0; i < 6; i++) {
        var v = scores[CATS[i].id];
        if (typeof v === 'number') { s += v; }
      }
      return s;
    }
    function lowerSum() {
      var s = 0;
      for (var i = 6; i < 12; i++) {
        var v = scores[CATS[i].id];
        if (typeof v === 'number') { s += v; }
      }
      return s;
    }
    function upperBonus() { return upperSum() >= UPPER_TARGET ? UPPER_BONUS : 0; }
    function totalNow() { return upperSum() + upperBonus() + lowerSum(); }

    function previewFor(cat) {
      if (cat.up) { return scoreFor(cat.id, dice); }
      return scoreFor(cat.id, dice);
    }

    function bestOpenCat() {
      if (!rolled) { return null; }
      var best = null, bv = 0;
      for (var i = 0; i < CATS.length; i++) {
        var c = CATS[i];
        if (typeof scores[c.id] === 'number') { continue; }
        var v = scoreFor(c.id, dice);
        if (v > bv) { bv = v; best = c.id; }
      }
      return best;
    }

    /* ---------------- 3-9. 진행 ---------------- */
    function resetRun() {
      dice = [1, 2, 3, 4, 5];
      holds = [false, false, false, false, false];
      scores = {};
      turn = 1;
      rollsLeft = 3;
      rolled = false;
      rolling = false;
      rollT = 0;
      feverNext = false;
      feverBonus = 0;
      jackpots = 0;
      over = false;
      phase = 'play';
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      startVeil.hidden = true;
      fxParts = [];
      fxTexts = [];
      burst = null;
      lastReported = -1;
      pendingScore = -1;
      reportT = 0;
      glowPulse = 0;
      lastTs = 0;
      addText('TURN 1', VW / 2, 192, C.cyan, 1.0, 12);
      SFX.unlock();
    }

    function beginRoll() {
      if (phase !== 'play' || rolling || over) { return false; }
      if (rollsLeft <= 0) {
        SFX.warn();
        addText('굴리기 횟수를 다 썼어요 · 칸을 선택!', VW / 2, 192, C.orange, 1.0, 11);
        return false;
      }
      rollsLeft--;
      rolling = true;
      rollT = 0;
      rollFaceT = 0;
      rollFinal = [];
      for (var i = 0; i < 5; i++) {
        rollFinal.push(holds[i] ? dice[i] : randi(1, 6));
      }
      SFX.roll();
      return true;
    }

    function finishRoll() {
      rolling = false;
      dice = rollFinal.slice();
      rolled = true;
      SFX.settle();
      addText(rollsLeft > 0 ? ('남은 굴림 ' + rollsLeft + '회') : '칸을 선택하세요', VW / 2, 192, rollsLeft > 0 ? C.cyanSoft : C.gold, 0.9, 11);
      /* 미리보기 중 최고점 반짝임 */
      var best = bestOpenCat();
      if (best) {
        for (var i = 0; i < rowRects.length; i++) {
          if (rowRects[i].cat.id === best) {
            glowPulse = 0.7;
            break;
          }
        }
      }
    }

    function toggleHold(i) {
      if (phase !== 'play' || rolling || !rolled || over) { return false; }
      holds[i] = !holds[i];
      SFX.hold(holds[i]);
      fxParts.push({
        x: dieRects[i].x + DIE / 2, y: dieRects[i].y + DIE / 2,
        vx: 0, vy: -30, life: 0.4, max: 0.4, size: 2.4, col: holds[i] ? C.gold : C.steel
      });
      return holds[i];
    }

    function specialHit(cat, pts) {
      return !!(cat.special && pts > 0);
    }

    function record(catId) {
      var cat = CAT_MAP[catId];
      if (!cat || phase !== 'play' || over) { return false; }
      if (typeof scores[cat.id] === 'number') { return false; }
      if (!rolled || rolling) {
        SFX.warn();
        addText('먼저 주사위를 굴리세요', VW / 2, 192, C.orange, 1.0, 11);
        return false;
      }
      var base = scoreFor(cat.id, dice);
      var applied = base;
      if (base > 0 && feverNext) {
        applied = Math.round(base * 1.5);
        feverBonus += applied - base;
        feverNext = false;
        addText('LUCKY \u00D71.5 +' + fmt(applied - base), VW / 2, 192, C.gold, 1.2, 12);
      }
      scores[cat.id] = applied;
      var rearm = specialHit(cat, base);
      if (rearm) {
        feverNext = true;
        jackpots++;
        burst = { t: 0, dur: 1.1, title: cat.name.toUpperCase() + '!', pts: applied, col: cat.id === 'yacht' ? C.gold : C.pink };
        SFX.jackpot();
        shake(0.3, 7);
        flash('255,212,92', 0.16, 0.5);
        for (var i = 0; i < 30; i++) {
          var a = rand(0, TAU), sp = rand(40, 220);
          fxParts.push({
            x: VW / 2, y: 330, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
            life: rand(0.3, 0.9), max: 0.9, size: rand(1.4, 3.4), col: i % 3 === 0 ? C.gold : (i % 3 === 1 ? C.pink : C.cyan)
          });
        }
      } else {
        SFX.record(applied);
        addText(cat.name + ' +' + fmt(applied), VW / 2, 246, applied > 0 ? C.green : C.dim, 1.1, 12);
      }
      if (rearm && base > 0) { SFX.fever(); }

      reportScore(true);
      if (turn >= TOTAL_ROWS) {
        endGame();
        return true;
      }
      turn++;
      rollsLeft = 3;
      holds = [false, false, false, false, false];
      rolled = false;
      rolling = false;
      SFX.turn();
      addText('TURN ' + turn + ' \u00B7 \u00B7 \u00B7', VW / 2, 192, C.cyan, 0.9, 11);
      return true;
    }

    function endGame() {
      if (over) { return; }
      over = true;
      phase = 'over';
      pauseVeil.hidden = true;
      overVeil.hidden = false;
      var total = totalNow();
      reportScore(true);
      SFX.over();
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(total); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 8 + Math.round(total / 120) + jackpots * 2);
        try { A.addCoins(coins, '네온 야추 다이스'); } catch (e) { }
      }
      var t = 'DICE JACKPOT';
      if (total >= 330) { t = 'NEON YAHTZEE LEGEND'; }
      else if (total >= 260) { t = 'LUCKY DICE MASTER'; }
      else if (total >= 190) { t = 'GOLD ROLLER'; }
      overTitle.textContent = t;
      overTitle.className = 'nyz-over-title' + (total >= 260 ? ' hot' : '');
      overScoreLine.textContent = fmt(total) + '점';
      overRefs.total.textContent = fmt(total);
      overRefs.upper.textContent = fmt(upperSum());
      overRefs.bonus.textContent = '+' + fmt(upperBonus());
      overRefs.jack.textContent = String(jackpots);
      overNote.textContent = '상단 ' + fmt(upperSum()) + '/63 \u00B7 피버 보너스 +' + fmt(feverBonus) +
        (isBest ? ' \u00B7 NEW BEST!' : '');
    }

    /* ---------------- 3-10. 점수 보고 ---------------- */
    function reportScore(force) {
      if (typeof A.setBest !== 'function') { return; }
      var total = totalNow();
      if (!force && total === lastReported) { return; }
      if (!force && tGlobal - reportT < 0.4) { pendingScore = total; return; }
      lastReported = total;
      reportT = tGlobal;
      pendingScore = -1;
      try {
        var isBest = A.setBest(total);
        if (isBest) { bestScore = Math.max(bestScore, total); }
      } catch (e) { }
    }

    /* ---------------- 3-11. 연출 ---------------- */
    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeDur = Math.max(shakeDur, dur || 0.25);
      shakeT = shakeDur;
    }
    function flash(col, a, dur) {
      flashCol = col;
      flashA = Math.max(flashA, a);
      flashDur = dur || 0.4;
      flashT = flashDur;
    }
    function addText(txt, x, y, col, life, size) {
      fxTexts.push({ txt: txt, x: x, y: y, col: col, life: life || 1, max: life || 1, size: size || 12 });
      if (fxTexts.length > 8) { fxTexts.shift(); }
    }

    function update(dt) {
      tGlobal += dt;
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); flashA = flashA * Math.pow(0.02, dt); }
      if (glowPulse > 0) { glowPulse = Math.max(0, glowPulse - dt * 0.9); }
      if (pendingScore >= 0 && tGlobal - reportT > 0.4) { reportScore(true); }

      if (rolling) {
        rollT += dt;
        rollFaceT += dt;
        if (rollFaceT >= 0.055) {
          rollFaceT = 0;
          for (var i = 0; i < 5; i++) {
            if (!holds[i]) { dice[i] = randi(1, 6); }
          }
        }
        if (rollT >= rollDur) { finishRoll(); }
      }

      if (burst) {
        burst.t += dt;
        if (burst.t >= burst.dur) { burst = null; }
      }

      for (var p = fxParts.length - 1; p >= 0; p--) {
        var pt = fxParts[p];
        pt.life -= dt;
        if (pt.life <= 0) { fxParts.splice(p, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 150 * dt;
        pt.vx *= Math.pow(0.2, dt);
      }
      for (var t = fxTexts.length - 1; t >= 0; t--) {
        var tx = fxTexts[t];
        tx.life -= dt;
        tx.y -= 9 * dt;
        if (tx.life <= 0) { fxTexts.splice(t, 1); }
      }
    }

    /* ---------------- 3-12. 그리기 ---------------- */
    function drawDie(i) {
      var r = dieRects[i];
      var held = holds[i];
      var col = held ? C.gold : C.cyan;
      var bob = rolling ? Math.sin(rollT * 40 + i * 1.7) * 3 : 0;
      var rot = rolling ? Math.sin(rollT * 30 + i) * 0.16 : 0;
      var x = r.x, y = r.y + bob;

      if (rolling) {
        ctx.globalAlpha = 0.9;
      }
      ctx.save();
      ctx.translate(x + DIE / 2, y + DIE / 2);
      ctx.rotate(rot);

      /* 그림자 */
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      rr(ctx, -DIE / 2 + 3, -DIE / 2 + 5, DIE, DIE, 14);
      ctx.fill();

      /* 본체 */
      var g = ctx.createLinearGradient(0, -DIE / 2, 0, DIE / 2);
      if (held) {
        g.addColorStop(0, 'rgba(48,38,14,0.99)');
        g.addColorStop(1, 'rgba(24,18,6,0.99)');
      } else {
        g.addColorStop(0, 'rgba(18,34,58,0.99)');
        g.addColorStop(1, 'rgba(8,14,28,0.99)');
      }
      ctx.fillStyle = g;
      rr(ctx, -DIE / 2, -DIE / 2, DIE, DIE, 14);
      ctx.fill();

      /* 테두리 · 글로우 */
      ctx.strokeStyle = hexA(col, held ? 0.95 : 0.55);
      ctx.lineWidth = held ? 2.2 : 1.4;
      rr(ctx, -DIE / 2 + 1, -DIE / 2 + 1, DIE - 2, DIE - 2, 13);
      ctx.stroke();
      if (held) {
        ctx.strokeStyle = hexA(C.gold, 0.16);
        ctx.lineWidth = 6;
        rr(ctx, -DIE / 2 + 1, -DIE / 2 + 1, DIE - 2, DIE - 2, 13);
        ctx.stroke();
      }
      /* 상단 하이라이트 */
      var hl = ctx.createLinearGradient(0, -DIE / 2, 0, 0);
      hl.addColorStop(0, 'rgba(255,255,255,0.10)');
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hl;
      rr(ctx, -DIE / 2 + 2, -DIE / 2 + 2, DIE - 4, DIE / 2, 11);
      ctx.fill();

      drawPips(ctx, 0, 0, DIE, dice[i], held ? '#ffe9b0' : '#e8feff');

      ctx.restore();
      ctx.globalAlpha = 1;

      if (held) {
        var label = 'HOLD';
        ctx.font = '800 9px ' + FONT;
        var tw = ctx.measureText(label).width + 14;
        ctx.fillStyle = 'rgba(255,212,92,0.92)';
        rr(ctx, x + DIE / 2 - tw / 2, y + DIE - 4, tw, 15, 7);
        ctx.fill();
        ctx.fillStyle = '#231800';
        ctx.textAlign = 'center';
        ctx.fillText(label, x + DIE / 2, y + DIE + 7);
        ctx.textAlign = 'left';
      }
    }

    function drawMiniDie(x, y, size, face, col) {
      ctx.fillStyle = 'rgba(8,16,30,0.95)';
      rr(ctx, x, y, size, size, 4);
      ctx.fill();
      ctx.strokeStyle = hexA(col, 0.7);
      ctx.lineWidth = 1;
      rr(ctx, x + 0.5, y + 0.5, size - 1, size - 1, 4);
      ctx.stroke();
      drawPips(ctx, x + size / 2, y + size / 2, size, face, col);
    }

    function drawRow(rect, cat, idx) {
      var recorded = typeof scores[cat.id] === 'number';
      var val = recorded ? scores[cat.id] : (rolled ? scoreFor(cat.id, dice) : null);
      var best = !recorded && rolled && bestOpenCat() === cat.id;
      var y = rect.y;
      var h = rect.h;

      /* 배경 */
      var bg;
      if (recorded) {
        bg = 'rgba(52,230,255,0.045)';
      } else if (best) {
        bg = 'rgba(255,212,92,0.10)';
      } else {
        bg = idx % 2 ? 'rgba(12,20,40,0.55)' : 'rgba(9,16,32,0.45)';
      }
      ctx.fillStyle = bg;
      rr(ctx, rect.x, y, rect.w, h, 8);
      ctx.fill();

      if (recorded) {
        ctx.strokeStyle = 'rgba(52,230,255,0.20)';
        ctx.lineWidth = 1;
        rr(ctx, rect.x + 0.5, y + 0.5, rect.w - 1, h - 1, 8);
        ctx.stroke();
      } else if (best) {
        ctx.strokeStyle = 'rgba(255,212,92,' + (0.6 + 0.3 * Math.sin(tGlobal * 5)).toFixed(2) + ')';
        ctx.lineWidth = 1.6;
        rr(ctx, rect.x + 0.5, y + 0.5, rect.w - 1, h - 1, 8);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(120,150,220,0.10)';
        ctx.lineWidth = 1;
        rr(ctx, rect.x + 0.5, y + 0.5, rect.w - 1, h - 1, 8);
        ctx.stroke();
      }

      /* 왼쪽 아이콘 / 라벨 */
      var labelCol = recorded ? C.dim : (best ? C.gold : C.ink);
      ctx.textAlign = 'left';
      if (cat.up) {
        drawMiniDie(rect.x + 12, y + 8, 18, cat.face,
          recorded ? C.dim : (cat.face <= 3 ? C.cyan : C.pink));
        ctx.font = '800 13px ' + FONT;
        ctx.fillStyle = labelCol;
        ctx.fillText(cat.name, rect.x + 40, y + 16);
        ctx.font = '600 9px ' + FONT;
        ctx.fillStyle = C.dim;
        ctx.fillText(cat.rule, rect.x + 40, y + 28);
      } else {
        ctx.fillStyle = recorded ? hexA(C.dim, 0.6) : (cat.id === 'choice' ? C.cyan : C.pink);
        ctx.beginPath();
        ctx.moveTo(rect.x + 21, y + 9);
        ctx.lineTo(rect.x + 27, y + 15);
        ctx.lineTo(rect.x + 21, y + 21);
        ctx.lineTo(rect.x + 15, y + 15);
        ctx.closePath();
        ctx.fill();
        ctx.font = '800 13px ' + FONT;
        ctx.fillStyle = labelCol;
        ctx.fillText(cat.name, rect.x + 40, y + 16);
        ctx.font = '600 9px ' + FONT;
        ctx.fillStyle = C.dim;
        ctx.fillText(cat.rule, rect.x + 40, y + 28);
      }

      /* 오른쪽 점수 */
      ctx.textAlign = 'right';
      if (recorded) {
        ctx.font = '800 16px ' + FONT;
        ctx.fillStyle = C.cyanSoft;
        ctx.fillText(fmt(val), rect.x + rect.w - 34, y + 23);
        ctx.font = '800 11px ' + FONT;
        ctx.fillStyle = C.green;
        ctx.fillText('\u2713', rect.x + rect.w - 14, y + 22);
      } else if (val != null) {
        var isZero = val === 0;
        ctx.font = '800 16px ' + FONT;
        ctx.fillStyle = isZero ? 'rgba(97,112,143,0.65)' : (best ? C.gold : C.cyanSoft);
        ctx.fillText(isZero ? '0' : fmt(val), rect.x + rect.w - 16, y + 23);
        if (best) {
          ctx.font = '800 12px ' + FONT;
          ctx.fillStyle = C.gold;
          ctx.fillText('\u2605', rect.x + rect.w - 44, y + 22);
        }
        if (feverNext && val > 0) {
          ctx.font = '700 9px ' + FONT;
          ctx.fillStyle = hexA(C.gold, 0.8);
          ctx.fillText('\u00D71.5', rect.x + rect.w - 78, y + 22);
        }
      } else {
        ctx.font = '800 16px ' + FONT;
        ctx.fillStyle = 'rgba(97,112,143,0.30)';
        ctx.fillText('\u2014', rect.x + rect.w - 16, y + 23);
      }
      ctx.textAlign = 'left';
    }

    function drawBoard() {
      /* 상단 6줄 */
      for (var i = 0; i < 6; i++) { drawRow(rowRects[i], CATS[i], i); }

      /* 상단 보너스 줄 */
      var by = BOARD_Y + ROW_H * 6 + 3;
      var bh = 24;
      var us = upperSum();
      var got = us >= UPPER_TARGET;
      ctx.fillStyle = got ? 'rgba(255,212,92,0.14)' : 'rgba(255,212,92,0.05)';
      rr(ctx, 20, by, VW - 40, bh, 7);
      ctx.fill();
      ctx.strokeStyle = got ? 'rgba(255,212,92,0.6)' : 'rgba(255,212,92,0.18)';
      ctx.lineWidth = 1;
      rr(ctx, 20.5, by + 0.5, VW - 41, bh - 1, 7);
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.font = '800 11px ' + FONT;
      ctx.fillStyle = got ? C.gold : '#d8c48a';
      ctx.fillText('상단 보너스', 32, by + 16);
      ctx.font = '600 9px ' + FONT;
      ctx.fillStyle = C.dim;
      ctx.fillText(got ? '달성! +35' : '63점 이상 +35', 108, by + 16);
      ctx.textAlign = 'right';
      ctx.font = '800 11px ' + FONT;
      ctx.fillStyle = got ? C.gold : C.cyanSoft;
      ctx.fillText(fmt(us) + ' / 63', VW - 32, by + 16);
      ctx.textAlign = 'left';

      /* 하단 6줄 */
      for (var k = 6; k < 12; k++) { drawRow(rowRects[k], CATS[k], k); }

      /* 합계 줄 */
      var ty = BOARD_Y + ROW_H * 12 + 33;
      ctx.fillStyle = 'rgba(52,230,255,0.08)';
      rr(ctx, 20, ty, VW - 40, 28, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,230,255,0.32)';
      ctx.lineWidth = 1;
      rr(ctx, 20.5, ty + 0.5, VW - 41, 27, 8);
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.font = '800 13px ' + FONT;
      ctx.fillStyle = C.ink;
      ctx.fillText('합계', 32, ty + 19);
      ctx.textAlign = 'right';
      ctx.font = '800 18px ' + FONT;
      ctx.fillStyle = C.cyanSoft;
      ctx.fillText(fmt(totalNow()), VW - 32, ty + 20);
      ctx.textAlign = 'left';
    }

    function drawHUD() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(4,8,20,0.96)');
      g.addColorStop(1, 'rgba(4,8,20,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = 'rgba(255,212,92,0.30)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(VW, HUD_H - 0.5);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = C.dim;
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('SCORE', 16, 17);
      ctx.fillStyle = C.ink;
      ctx.font = '800 23px ' + FONT;
      ctx.fillText(fmt(totalNow()), 16, 40);

      ctx.textAlign = 'center';
      ctx.fillStyle = C.dim;
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('TURN', VW / 2, 15);
      ctx.fillStyle = C.gold;
      ctx.font = '800 20px ' + FONT;
      ctx.fillText(turn + '/' + TOTAL_ROWS, VW / 2, 38);
      /* 12칸 진행 점 */
      for (var i = 0; i < TOTAL_ROWS; i++) {
        var px = VW / 2 - 33 + i * 6;
        var done = i < (turn - 1) || (phase === 'over' && i < TOTAL_ROWS);
        ctx.fillStyle = done ? C.gold : 'rgba(97,112,143,0.35)';
        ctx.fillRect(px, 45, 4, 3);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = C.dim;
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('BEST', VW - 16, 17);
      ctx.fillStyle = C.gold;
      ctx.font = '800 19px ' + FONT;
      ctx.fillText(fmt(Math.max(bestScore, totalNow())), VW - 16, 39);
    }

    function drawDiceArea() {
      /* 트레이 */
      var trayX = 30, trayY = DICE_Y - 10, trayW = VW - 60, trayH = DIE + 26;
      ctx.fillStyle = 'rgba(10,18,36,0.55)';
      rr(ctx, trayX, trayY, trayW, trayH, 16);
      ctx.fill();
      ctx.strokeStyle = feverNext ? 'rgba(255,212,92,' + (0.45 + 0.3 * Math.sin(tGlobal * 4)).toFixed(2) + ')' : 'rgba(52,230,255,0.20)';
      ctx.lineWidth = feverNext ? 1.8 : 1;
      rr(ctx, trayX + 0.5, trayY + 0.5, trayW - 1, trayH - 1, 16);
      ctx.stroke();
      if (feverNext) {
        var fg = ctx.createRadialGradient(VW / 2, DICE_Y + DIE / 2, 10, VW / 2, DICE_Y + DIE / 2, 220);
        fg.addColorStop(0, 'rgba(255,212,92,0.10)');
        fg.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(trayX, trayY - 10, trayW, trayH + 20);
      }
      for (var i = 0; i < 5; i++) { drawDie(i); }
    }

    function drawRollButton() {
      var can = rollsLeft > 0 && !rolling && phase === 'play';
      var r = rollRect;
      var g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y);
      if (feverNext) {
        g.addColorStop(0, can ? '#ffd45c' : 'rgba(120,104,60,0.55)');
        g.addColorStop(0.55, can ? '#ffb04c' : 'rgba(100,86,50,0.5)');
        g.addColorStop(1, can ? '#ff4fd8' : 'rgba(90,74,52,0.5)');
      } else {
        g.addColorStop(0, can ? '#34e6ff' : 'rgba(60,86,110,0.5)');
        g.addColorStop(0.6, can ? '#7d8bff' : 'rgba(54,72,96,0.5)');
        g.addColorStop(1, can ? '#ff4fd8' : 'rgba(48,62,84,0.5)');
      }
      ctx.fillStyle = g;
      rr(ctx, r.x, r.y, r.w, r.h, 14);
      ctx.fill();
      if (can) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        rr(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 14);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.font = '800 17px ' + FONT;
      ctx.fillStyle = can ? '#03121a' : 'rgba(210,230,250,0.55)';
      var label;
      if (rolling) { label = '\uD83C\uDFB2 굴리는 중...'; }
      else if (rollsLeft > 0) { label = '\uD83C\uDFB2 굴리기 (' + rollsLeft + '회 남음)'; }
      else if (rolled) { label = '\u25B6 점수판에서 칸을 선택!'; }
      else { label = '\uD83C\uDFB2 굴리기'; }
      ctx.fillText(label, VW / 2, r.y + 32);
      ctx.textAlign = 'left';
    }

    function drawStrip() {
      var y = STRIP_Y;
      if (feverNext) {
        ctx.fillStyle = 'rgba(255,212,92,0.14)';
        rr(ctx, 30, y, VW - 60, 24, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,212,92,0.6)';
        ctx.lineWidth = 1;
        rr(ctx, 30.5, y + 0.5, VW - 61, 23, 12);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = '800 11px ' + FONT;
        ctx.fillStyle = '#ffe9b0';
        ctx.fillText('\uD83D\uDD25 LUCKY ROLL FEVER \u00B7 이번 턴 점수 \u00D71.5', VW / 2, y + 16);
        ctx.textAlign = 'left';
      } else {
        var us = upperSum();
        var left = UPPER_TARGET - us;
        ctx.textAlign = 'center';
        ctx.font = '700 10px ' + FONT;
        ctx.fillStyle = us >= UPPER_TARGET ? C.green : C.dim;
        ctx.fillText(us >= UPPER_TARGET ? '상단 보너스 +35 확보!' : ('상단 보너스까지 ' + Math.max(0, left) + '점'), VW / 2, y + 15);
        /* 게이지 */
        ctx.fillStyle = 'rgba(255,212,92,0.12)';
        rr(ctx, VW / 2 - 90, y + 19, 180, 3, 2);
        ctx.fill();
        ctx.fillStyle = us >= UPPER_TARGET ? C.gold : C.cyan;
        rr(ctx, VW / 2 - 90, y + 19, 180 * Math.min(1, us / UPPER_TARGET), 3, 2);
        ctx.fill();
        ctx.textAlign = 'left';
      }
      /* 메시지 */
      for (var i = 0; i < fxTexts.length; i++) {
        var t = fxTexts[i];
        var a = Math.min(1, t.life / t.max * 1.8);
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.font = '800 ' + t.size + 'px ' + FONT;
        ctx.fillStyle = t.col;
        ctx.fillText(t.txt, t.x, t.y);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      }
    }

    function drawHint() {
      ctx.textAlign = 'center';
      ctx.font = '600 9.5px ' + FONT;
      ctx.fillStyle = 'rgba(120,140,180,0.75)';
      ctx.fillText('주사위 탭 = HOLD \u00B7 점수판 탭 = 기록 \u00B7 12턴', VW / 2, VH - 18);
      ctx.textAlign = 'left';
    }

    function drawBurst() {
      if (!burst) { return; }
      var k = burst.t / burst.dur;
      var a = k < 0.12 ? k / 0.12 : 1 - Math.max(0, (k - 0.55) / 0.45);
      var sc = k < 0.3 ? easeOutBack(k / 0.3) : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.translate(VW / 2, 330);
      ctx.scale(sc, sc);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,212,92,0.16)';
      rr(ctx, -150, -46, 300, 86, 20);
      ctx.fill();
      ctx.strokeStyle = hexA(C.gold, 0.7);
      ctx.lineWidth = 1.6;
      rr(ctx, -149.5, -45.5, 299, 85, 20);
      ctx.stroke();
      ctx.fillStyle = burst.col;
      ctx.font = '800 26px ' + FONT;
      ctx.fillText(burst.title, 0, -8);
      ctx.fillStyle = '#fff6d8';
      ctx.font = '800 20px ' + FONT;
      ctx.fillText('+' + fmt(burst.pts) + ' \u00B7 FEVER READY', 0, 22);
      ctx.textAlign = 'left';
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      var sx = 0, sy = 0;
      if (shakeT > 0) {
        var kk = shakeT / shakeDur;
        sx = (Math.random() * 2 - 1) * shakeMag * kk;
        sy = (Math.random() * 2 - 1) * shakeMag * kk;
        ctx.translate(sx, sy);
      }

      if (backdrop) { ctx.drawImage(backdrop, 0, 0); }
      else { ctx.fillStyle = C.bg0; ctx.fillRect(0, 0, VW, VH); }

      /* 피버 오라 */
      if (feverNext) {
        var vg = ctx.createRadialGradient(VW / 2, 180, 40, VW / 2, 180, 360);
        vg.addColorStop(0, 'rgba(255,212,92,' + (0.06 + 0.02 * Math.sin(tGlobal * 4)).toFixed(3) + ')');
        vg.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, VW, 420);
      }

      drawHUD();
      drawDiceArea();
      drawRollButton();
      drawStrip();
      drawBoard();
      drawHint();
      drawBurst();

      /* 파티클 */
      for (var i = 0; i < fxParts.length; i++) {
        var p = fxParts[i];
        var pa = Math.max(0, p.life / p.max);
        ctx.fillStyle = hexA(p.col, pa);
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }

      if (flashT > 0) {
        ctx.fillStyle = 'rgba(' + flashCol + ',' + (flashA * 0.5).toFixed(3) + ')';
        ctx.fillRect(-10, -10, VW + 20, VH + 20);
      }
    }

    /* ---------------- 3-13. 루프 ---------------- */
    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;

      fpsFrames++;
      fpsAcc += rdt;
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsFrames = 0;
        fpsAcc = 0;
      }

      if (paused) { draw(); return; }
      update(rdt);
      draw();
    }

    /* ---------------- 3-14. 입력 ---------------- */
    function onPointerDown(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      e.preventDefault();
      if (phase !== 'play' || over) { return; }
      SFX.unlock();

      for (var i = 0; i < dieRects.length; i++) {
        if (inRect(p, dieRects[i])) { toggleHold(i); return; }
      }
      if (inRect(p, rollRect)) { beginRoll(); return; }
      for (var r = 0; r < rowRects.length; r++) {
        if (inRect(p, rowRects[r])) {
          if (typeof scores[rowRects[r].cat.id] === 'number') {
            SFX.warn();
            return;
          }
          record(rowRects[r].cat.id);
          return;
        }
      }
    }

    function onKeyDown(e) {
      if (destroyed || paused || phase !== 'play' || over) { return; }
      var k = e.key;
      var handled = true;
      if (k === ' ' || k === 'Enter' || k === 'Spacebar') { beginRoll(); }
      else if (k === '1' || k === '2' || k === '3' || k === '4' || k === '5') {
        var idx = Number(k) - 1;
        toggleHold(idx);
        if (rolled && !rolling) {
          for (var i = 0; i < CATS.length; i++) { /* noop */ }
        }
      } else if (k === 'ArrowDown') { toggleHold(0); }
      else { handled = false; }
      if (handled) { e.preventDefault(); }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-15. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) { lastTs = 0; }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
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
      fxParts = []; fxTexts = []; rowRects = []; dieRects = [];
    }

    /* ---------------- 3-16. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui();
      started = true;
      resetRun();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () {
      SFX.ui(); setPaused(false); started = true; resetRun();
    });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); started = true; resetRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildBackdrop();
    if (typeof A.best === 'number') { bestScore = A.best; }
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-17. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, turn: turn, rollsLeft: rollsLeft, dice: dice.slice(), holds: holds.slice(),
          rolled: rolled, rolling: rolling, feverNext: feverNext, jackpots: jackpots,
          upper: upperSum(), bonus: upperBonus(), lower: lowerSum(), total: totalNow(),
          feverBonus: feverBonus, filled: Object.keys(scores).length,
          paused: paused, over: over, started: started, fps: Math.round(fpsAvg),
          bestOpen: bestOpenCat()
        };
      },
      __qaCats: function () {
        return CATS.map(function (c) { return { id: c.id, name: c.name, up: !!c.up, special: !!c.special }; });
      },
      __qaPreview: function () {
        var out = {};
        for (var i = 0; i < CATS.length; i++) {
          if (typeof scores[CATS[i].id] === 'number') { continue; }
          out[CATS[i].id] = scoreFor(CATS[i].id, dice);
        }
        return out;
      },
      __qaScores: function () {
        var o = {};
        for (var k in scores) { if (Object.prototype.hasOwnProperty.call(scores, k)) { o[k] = scores[k]; } }
        return o;
      },
      __qaRoll: function () { return beginRoll(); },
      __qaRollNow: function () {
        if (phase !== 'play' || rollsLeft <= 0) { return false; }
        rollsLeft--;
        for (var i = 0; i < 5; i++) {
          if (!holds[i]) { dice[i] = randi(1, 6); }
        }
        rolled = true;
        return true;
      },
      __qaSetDice: function (arr) {
        if (!arr || arr.length !== 5) { return dice.slice(); }
        for (var i = 0; i < 5; i++) { dice[i] = clamp(Number(arr[i]) || 1, 1, 6); }
        rolled = true;
        rolling = false;
        return dice.slice();
      },
      __qaHold: function (i) { return toggleHold(i); },
      __qaPick: function (id) { return record(id); },
      __qaFever: function () { feverNext = true; return feverNext; },
      __qaFillRandom: function () {
        while (turn <= TOTAL_ROWS) {
          for (var i = 0; i < CATS.length; i++) {
            if (typeof scores[CATS[i].id] !== 'number') {
              scores[CATS[i].id] = randi(0, 30);
              break;
            }
          }
          turn++;
        }
        return this.__qa();
      },
      __qaOver: function () { endGame(); return over; },
      __qaLayout: function () {
        return { rows: rowRects.map(function (r) { return { id: r.cat.id, y: r.y, h: r.h }; }), dice: dieRects.slice(), roll: rollRect, boardBottom: rowRects[11].y + rowRects[11].h };
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-yahtzee',
    title: '네온 야추 다이스: 5주사위 잭팟',
    name: '네온 야추 다이스: 5주사위 잭팟',
    icon: '\uD83C\uDFB2',
    genre: 'board',
    desc: '5개의 네온 주사위를 턴당 최대 3번 굴려 12칸 점수판을 채우는 정통 야추(Yacht Dice). 주사위 탭으로 HOLD(잠금), 🎲 굴리기 버튼, 비어 있는 모든 칸에 현재 주사위 기준 예상 점수를 실시간 미리보기(0점 vs 고득점 직관 구분). 상단 6종(1~6 눈 합계 · 63점 이상 +35 보너스) + 하단 6종(초이스 · 포카드 · 풀하우스 · 스몰/라지 스트레이트 · 야추 50점). 스페셜 족보 달성 시 🔥 LUCKY ROLL FEVER — 다음 턴 점수 ×1.5 + 네온 골드 오라. 12턴 완료 시 최종 점수와 상단 보너스를 정산합니다.',
    accents: ['#ffd45c', '#ff4fd8'],
    keywords: '야추 요트 다이스 주사위 보드게임 점수판 풀하우스 포카드 스트레이트 잭팟 네온 5주사위 yahtzee yacht dice board game',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
