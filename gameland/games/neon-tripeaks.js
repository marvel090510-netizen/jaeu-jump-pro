/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON TRIPEAKS — PYRAMID CARDS  (id: neon-tripeaks)
 * ----------------------------------------------------------------------------
 *  v5.5 신작 1호 (89번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 세 개의 네온 피라미드(3+6+9+10 = 28장) + 스톡/웨이스트 24장 = 52장 한 덱.
 *    · 웨이스트 맨 위 카드와 숫자가 ±1(A↔K 순환)인 "열린" 카드를 탭하면
 *      포물선을 그리며 웨이스트로 날아간다.
 *    · 연속 제거 스트릭 콤보 ×1.5 ~ ×3.0 · 5연속이면 🔥 ROYAL FEVER 10초
 *      (점수 2배 + 모든 카드 와일드 매칭 + 황금 네온 오라).
 *    · 🌟 와일드 카드(아무 카드나 제거) · 🔄 덱 리필 / 힌트 하이라이트.
 *    · 피크(Peak) 3개를 비우면 +1,500점 & +15초 턴 보너스.
 *    · 24개 피라미드 포메이션 스테이지 + 180초 아케이드 타이머(스테이지마다 단축).
 *
 *  연출
 *    · 네온 카지노 성운 배경 · 카드 스프라이트 캐시(52장) → 60fps
 *    · 카드 플립 잔상 · 포물선 비행 · 스파크 · 충격 링 · 화면 흔들림 · 플래시
 *    · 스트릭/피버 배너 · 점수 팝업 · 힌트 펄스 · 피크 골든 빔
 *    · WebAudio 카드 플립 · 스냅(스트릭 음정 상승) · 피크 차임 · 피버 팡파르
 *
 *  포털 계약
 *    destroy() · pause()/resume()(포인터·키 입력 가드) · resize() · api.setBest 실시간
 *    종료 시 결과 오버레이(.gm-overlay / .gm-result-card, '다시 도전')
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
  var MAX_DPR = 2;

  var CARD_W = 76;
  var CARD_H = 106;
  var ROW_GAP = 64;
  var TABLE_TOP = 112;
  var TABLE_L = 12;
  var TABLE_R = 468;
  var SPACING = (TABLE_R - TABLE_L - CARD_W) / 9;   /* 하단 10장 기준 간격 */
  var CX = (TABLE_L + TABLE_R) / 2;

  var ROWS = [3, 6, 9, 10];
  /* 각 피라미드 i 는 하단 3i..3i+3 을 쓰고, 위로 3i+1·3i+2 → 3i+0.5·1.5·2.5 → 3i+1.5 */
  var UNIT_ROWS = [
    [1.5, 4.5, 7.5],
    [1, 2, 4, 5, 7, 8],
    [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5, 7.5, 8.5],
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  ];

  var MAX_STAGE = 20;
  var STAGE_TIME = 180;
  var FEVER_TIME = 10;
  var DEAL_TIME = 0.5;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
  var EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";

  var SUITS = [
    { key: 'spade', sym: '\u2660', color: '#34e6ff', light: '#c8faff', deep: '#0b3d52' },
    { key: 'heart', sym: '\u2665', color: '#ff4fd8', light: '#ffd6f6', deep: '#5a1046' },
    { key: 'diamond', sym: '\u2666', color: '#ffd45c', light: '#fff2b0', deep: '#5c4209' },
    { key: 'club', sym: '\u2663', color: '#6dffab', light: '#dcffe9', deep: '#0c4a2c' }
  ];
  var RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  var C = {
    cyan: '#34e6ff', cyan2: '#c8faff', pink: '#ff4fd8', pink2: '#ffb8f0',
    lime: '#6dffab', gold: '#ffd45c', gold2: '#fff2b0', violet: '#a98bff',
    orange: '#ff9a4d', red: '#ff5470', white: '#eef9ff', ink: '#04060f',
    steel: '#9fb4d8'
  };

  /* 24개 피라미드 포메이션 — stage 마다 모양이 눈에 띄게 달라진다 */
  var FORMATIONS = [
    { name: '클래식 피라미드', spread: 1.00, arc: 0, skew: 0, zig: 0, lift: 0, gap: 1.00 },
    { name: '와이드 피라미드', spread: 1.00, arc: 0, skew: 0, zig: 0, lift: 0, gap: 1.08 },
    { name: '컴팩트 피라미드', spread: 0.88, arc: 0, skew: 0, zig: 0, lift: 0, gap: 0.94 },
    { name: '스카이 아치', spread: 0.96, arc: 26, skew: 0, zig: 0, lift: -8, gap: 1.00 },
    { name: '리버스 아치', spread: 0.96, arc: -24, skew: 0, zig: 0, lift: 6, gap: 1.00 },
    { name: '지그재그', spread: 0.98, arc: 0, skew: 0, zig: 14, lift: 0, gap: 1.00 },
    { name: '슬랜트', spread: 0.97, arc: 0, skew: 0.10, zig: 0, lift: 0, gap: 1.00 },
    { name: '리버스 슬랜트', spread: 0.97, arc: 0, skew: -0.10, zig: 0, lift: 0, gap: 1.00 },
    { name: '트리플 피크', spread: 0.95, arc: 0, skew: 0, zig: 0, lift: -20, gap: 1.04 },
    { name: '딥 밸리', spread: 0.95, arc: 0, skew: 0, zig: 0, lift: 18, gap: 1.04 },
    { name: '네온 파도', spread: 0.99, arc: 18, skew: 0, zig: 6, lift: 0, gap: 1.02 },
    { name: '크리스탈', spread: 0.86, arc: 12, skew: 0, zig: 0, lift: -6, gap: 0.92 },
    { name: '스프레드 아치', spread: 1.00, arc: 32, skew: 0, zig: 0, lift: 0, gap: 0.98 },
    { name: '플랫 테이블', spread: 0.99, arc: 0, skew: 0, zig: 0, lift: 0, gap: 1.12 },
    { name: '스텝 래더', spread: 0.97, arc: 0, skew: 0.055, zig: 10, lift: 0, gap: 1.03 },
    { name: '웨이브 리버스', spread: 1.00, arc: -18, skew: 0, zig: -8, lift: 4, gap: 1.02 },
    { name: '하이 피크', spread: 0.93, arc: 0, skew: 0, zig: 0, lift: -26, gap: 1.06 },
    { name: '로우 피크', spread: 0.93, arc: 0, skew: 0, zig: 0, lift: 24, gap: 1.06 },
    { name: '미러 슬랜트', spread: 0.96, arc: 8, skew: -0.07, zig: 0, lift: -10, gap: 1.00 },
    { name: '네뷸라', spread: 0.92, arc: 22, skew: 0.04, zig: -6, lift: -12, gap: 0.96 },
    { name: '타이트 코어', spread: 0.84, arc: 0, skew: 0, zig: 0, lift: 0, gap: 0.90 },
    { name: '더블 웨이브', spread: 1.00, arc: 24, skew: 0, zig: 12, lift: 0, gap: 1.05 },
    { name: '스타 게이트', spread: 0.90, arc: -14, skew: 0.09, zig: 0, lift: -16, gap: 1.00 },
    { name: '로얄 크라운', spread: 0.98, arc: 16, skew: 0, zig: 0, lift: -22, gap: 1.02 }
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }
  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }

  function roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 플립 · 스냅 · 스트릭 · 피크 · 피버
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noiseBuf = null;
    var muted = false;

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
      var peak = o.gain == null ? 0.13 : o.gain;
      var atk = o.attack == null ? 0.006 : o.attack;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + o.dur + 0.02);
    }
    function noise(dur, gain, hp, q, delay) {
      var c = ac();
      if (!c) { return; }
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hp || 1200;
      f.Q.value = q || 1.0;
      var g = c.createGain();
      g.gain.setValueAtTime(gain || 0.1, t0);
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
      flip: function () {
        noise(0.09, 0.07, 2400, 0.8);
        tone({ freq: 520, to: 720, dur: 0.07, type: 'triangle', gain: 0.06 });
      },
      snap: function (streak) {
        var k = Math.min(14, streak || 0);
        var f = 430 * Math.pow(1.0595, k * 1.5);
        tone({ freq: f, to: f * 1.42, dur: 0.09, type: 'triangle', gain: 0.12 });
        tone({ freq: f * 2, dur: 0.05, type: 'sine', gain: 0.05, delay: 0.012 });
        noise(0.045, 0.04, 3400, 1.2);
      },
      streak: function (level) {
        var base = [523, 659, 784, 1046][Math.min(3, Math.max(0, level - 1))] || 523;
        tone({ freq: base, dur: 0.10, type: 'sine', gain: 0.085 });
        tone({ freq: base * 1.5, dur: 0.12, type: 'triangle', gain: 0.06, delay: 0.05 });
      },
      peak: function () {
        [784, 988, 1175, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.30, type: 'triangle', gain: 0.10, delay: i * 0.055 });
        });
        noise(0.34, 0.05, 2600, 1.1);
      },
      fever: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'square', gain: 0.055, delay: i * 0.058 });
          tone({ freq: f * 2, dur: 0.18, type: 'sine', gain: 0.05, delay: i * 0.058 + 0.01 });
        });
        noise(0.6, 0.06, 2000, 0.9);
      },
      wild: function () {
        [880, 1174, 1568, 2093].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'sine', gain: 0.075, delay: i * 0.04 });
        });
      },
      refill: function () {
        noise(0.26, 0.10, 1800, 0.7);
        tone({ freq: 300, to: 620, dur: 0.18, type: 'triangle', gain: 0.07 });
      },
      hint: function () {
        tone({ freq: 1046, dur: 0.07, type: 'sine', gain: 0.07 });
        tone({ freq: 1318, dur: 0.09, type: 'sine', gain: 0.05, delay: 0.06 });
      },
      clear: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.30, type: 'triangle', gain: 0.10, delay: i * 0.085 });
        });
      },
      over: function () {
        [440, 370, 311, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.34, type: 'sawtooth', gain: 0.075, delay: i * 0.11 });
        });
        noise(0.55, 0.08, 340, 0.6);
      },
      stuck: function () {
        tone({ freq: 300, to: 150, dur: 0.4, type: 'square', gain: 0.07 });
      },
      warn: function () {
        tone({ freq: 880, to: 620, dur: 0.14, type: 'square', gain: 0.06 });
      },
      ui: function () {
        tone({ freq: 760, to: 980, dur: 0.06, type: 'triangle', gain: 0.075 });
      }
    };
  }

  /* 벡터 수트 — 이모지 폰트는 카드 위에서 색이 제각각이라 직접 그린다 */
  function pathSuit(g, suitIdx, cx, cy, r) {
    g.beginPath();
    if (suitIdx === 1) {
      g.moveTo(cx, cy + r * 0.86);
      g.bezierCurveTo(cx - r * 1.30, cy - r * 0.12, cx - r * 0.52, cy - r * 1.08, cx, cy - r * 0.36);
      g.bezierCurveTo(cx + r * 0.52, cy - r * 1.08, cx + r * 1.30, cy - r * 0.12, cx, cy + r * 0.86);
      g.closePath();
    } else if (suitIdx === 2) {
      g.moveTo(cx, cy - r);
      g.lineTo(cx + r * 0.72, cy);
      g.lineTo(cx, cy + r);
      g.lineTo(cx - r * 0.72, cy);
      g.closePath();
    } else if (suitIdx === 0) {
      g.moveTo(cx, cy - r);
      g.bezierCurveTo(cx + r * 0.22, cy - r * 0.52, cx + r * 0.88, cy - r * 0.12, cx + r * 0.88, cy + r * 0.22);
      g.bezierCurveTo(cx + r * 0.88, cy + r * 0.64, cx + r * 0.30, cy + r * 0.74, cx, cy + r * 0.42);
      g.bezierCurveTo(cx - r * 0.30, cy + r * 0.74, cx - r * 0.88, cy + r * 0.64, cx - r * 0.88, cy + r * 0.22);
      g.bezierCurveTo(cx - r * 0.88, cy - r * 0.12, cx - r * 0.22, cy - r * 0.52, cx, cy - r);
      g.closePath();
      g.moveTo(cx, cy + r * 0.24);
      g.lineTo(cx + r * 0.32, cy + r * 0.92);
      g.lineTo(cx - r * 0.32, cy + r * 0.92);
      g.closePath();
    } else {
      g.arc(cx, cy - r * 0.46, r * 0.47, 0, TAU);
      g.closePath();
      g.moveTo(cx - r * 0.52 + r * 0.47, cy + r * 0.16);
      g.arc(cx - r * 0.52, cy + r * 0.16, r * 0.47, 0, TAU);
      g.closePath();
      g.moveTo(cx + r * 0.52 + r * 0.47, cy + r * 0.16);
      g.arc(cx + r * 0.52, cy + r * 0.16, r * 0.47, 0, TAU);
      g.closePath();
      g.moveTo(cx, cy + r * 0.18);
      g.lineTo(cx + r * 0.32, cy + r * 0.92);
      g.lineTo(cx - r * 0.32, cy + r * 0.92);
      g.closePath();
    }
  }


  /* ==========================================================================
   * 2. 카드 프리뷰 (허브 카드용 미니 피라미드)
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05061a');
    g.addColorStop(0.55, '#0d0a22');
    g.addColorStop(1, '#140a26');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 네온 워시 */
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var rg = c2.createRadialGradient(w * 0.5, h * 0.42, 4, w * 0.5, h * 0.42, w * 0.62);
    rg.addColorStop(0, 'rgba(255,79,216,0.16)');
    rg.addColorStop(0.55, 'rgba(52,230,255,0.10)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c2.fillStyle = rg;
    c2.fillRect(0, 0, w, h);
    c2.restore();

    /* 별 */
    for (var i = 0; i < 34; i++) {
      var sx = (i * 97.13) % w;
      var sy = (i * 53.7) % h;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.9 + i * 1.7));
      c2.fillStyle = 'rgba(200,250,255,' + (0.10 + 0.4 * tw).toFixed(3) + ')';
      c2.fillRect(sx, sy, 1.6, 1.6);
    }

    var cw = w * 0.100;
    var ch = cw * 1.38;
    var rows = [3, 6, 9, 10];
    var baseY = h * 0.715;
    var gap = ch * 0.44;
    var span = w * 0.74;
    for (var r = 0; r < 4; r++) {
      var n = rows[r];
      var step = span / 9;
      var y = baseY - (3 - r) * gap;
      for (var k = 0; k < n; k++) {
        var ux = (r === 0) ? [1.5, 4.5, 7.5][k] : (r === 1 ? [1, 2, 4, 5, 7, 8][k] : (r === 2 ? (0.5 + k) : k));
        var x = w / 2 + (ux - 4.5) * step;
        var bob = Math.sin(t * 1.5 + r * 0.7 + k * 0.5) * ch * 0.02;
        drawMini(c2, x - cw / 2, y - ch / 2 + bob, cw, ch, (r + k) % 4, t, k);
      }
    }

    /* 타이틀 */
    c2.save();
    c2.textAlign = 'center';
    c2.fillStyle = 'rgba(238,249,255,0.92)';
    c2.font = '700 ' + Math.max(9, w * 0.055) + 'px ' + FONT;
    c2.fillText('NEON TRIPEAKS', w / 2, h * 0.16);
    c2.fillStyle = 'rgba(255,79,216,0.85)';
    c2.fillRect(w * 0.34, h * 0.19, w * 0.32, 1.4);
    c2.restore();
  }

  function drawMini(g, x, y, w, h, suit, t, k) {
    var s = SUITS[suit];
    var pulse = 0.55 + 0.45 * Math.abs(Math.sin(t * 1.8 + k));
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate(Math.sin(t * 0.6 + k) * 0.03);
    roundRect(g, -w / 2, -h / 2, w, h, w * 0.14);
    var gr = g.createLinearGradient(0, -h / 2, 0, h / 2);
    gr.addColorStop(0, 'rgba(22,30,62,0.96)');
    gr.addColorStop(1, 'rgba(8,8,22,0.98)');
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = Math.max(0.8, w * 0.025);
    g.strokeStyle = s.color;
    g.globalAlpha = 1;
    g.stroke();
    g.globalAlpha = 0.42 + 0.5 * pulse;
    g.fillStyle = s.color;
    g.shadowColor = s.color;
    g.shadowBlur = 8;
    pathSuit(g, suit, 0, h * 0.04, w * 0.30);
    g.fill();
    g.shadowBlur = 0;
    g.globalAlpha = 0.85;
    g.font = '700 ' + (h * 0.20) + 'px ' + FONT;
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(RANK_LABELS[1 + ((k * 3 + suit) % 13)], -w / 2 + w * 0.12, -h / 2 + h * 0.07);
    g.restore();
  }

  /* ==========================================================================
   * 3. create() — 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.ntp-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05050f;font-family:', FONT, ';}',
      '.ntp-host [hidden]{display:none !important;}',
      '.ntp-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.ntp-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.15),',
      'rgba(5,5,15,0.94) 55%,rgba(5,5,15,0.985));overflow:auto;}',
      '.ntp-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(20,16,48,0.97),rgba(9,6,20,0.99));',
      'border:1.5px solid rgba(255,79,216,0.40);box-shadow:0 0 38px rgba(255,79,216,0.13),0 0 74px rgba(52,230,255,0.10);}',
      '.ntp-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,79,216,0.8));}',
      '.ntp-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#ffd45c,#ff4fd8,#34e6ff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ntp-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#f0b8e4;opacity:0.88;}',
      '.ntp-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#e2d3ee;}',
      '.ntp-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#c6b8d8;}',
      '.ntp-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.ntp-rules b{color:#ffd45c;font-weight:700;flex:0 0 58px;}',
      '.ntp-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#1a0813;cursor:pointer;',
      'background:linear-gradient(90deg,#ffd45c,#ff4fd8 55%,#a98bff);box-shadow:0 6px 24px rgba(255,79,216,0.26);}',
      '.ntp-btn:active{transform:scale(0.965);}',
      '.ntp-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(255,79,216,0.4);',
      'background:rgba(255,79,216,0.08);color:#ffd9f4;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.ntp-btn2:active{transform:scale(0.97);}',
      '.ntp-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#9782a8;}',
      '.ntp-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.ntp-stat{padding:9px 6px;border-radius:12px;background:rgba(255,79,216,0.07);border:1px solid rgba(255,79,216,0.2);}',
      '.ntp-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#dda9d0;}',
      '.ntp-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.ntp-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#ffd9f4;}',
      '.ntp-over-title.hot{background:linear-gradient(90deg,#ffd45c,#ff4fd8,#34e6ff);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.ntp-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#ffe6f7;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(255,79,216,0.42);}',
      '.ntp-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.ntp-veil{padding:6px;}',
      '.ntp-card{padding:10px 14px 9px;border-radius:16px;}',
      '.ntp-ico{font-size:26px;}',
      '.ntp-title{font-size:18px;}',
      '.ntp-sub{font-size:8px;letter-spacing:1.5px;}',
      '.ntp-desc{display:none;}',
      '.ntp-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.ntp-rules li{margin-bottom:0;}',
      '.ntp-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.ntp-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.ntp-note{display:none;}',
      '.ntp-stats{gap:5px;margin-top:8px;}',
      '.ntp-stat{padding:5px 4px;}',
      '.ntp-stat span{font-size:8.5px;}',
      '.ntp-stat strong{font-size:15px;}',
      '.ntp-over-title{font-size:18px;}',
      '.ntp-scoreline{margin-top:4px;font-size:19px;}',
      '.ntp-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-ntp-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'ntp-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'ntp-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'ntp-veil');
    var startCard = el('div', 'ntp-card');
    startCard.appendChild(el('div', 'ntp-ico', '\uD83C\uDCCF'));
    startCard.appendChild(el('div', 'ntp-title', '네온 트라이픽스'));
    startCard.appendChild(el('div', 'ntp-sub', 'PYRAMID CARDS · NEON TRIPEAKS'));
    startCard.appendChild(el('div', 'ntp-desc',
      '세 개의 네온 피라미드에 깔린 28장을 모두 걷어내면 클리어. 웨이스트 맨 위 카드와 ' +
      '숫자가 ±1인 카드(A↔K 순환)를 탭하면 카드가 포물선을 그리며 날아갑니다.'));
    var rules = el('ul', 'ntp-rules');
    var ruleData = [
      ['매칭', '웨이스트 ±1 (A↔K 순환)'],
      ['열림', '위에 덮인 카드가 없어야 탭 가능'],
      ['스트릭', '연속 제거 ×1.5 ~ ×3.0'],
      ['피버', '5연속 → 10초 올 와일드 · 점수 2배'],
      ['피크', '한 피라미드 완성 +1,500 · +15초']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'ntp-btn', '\u25B6 스테이지 1 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'ntp-note', '24개 포메이션 · 180초 아케이드 타이머'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'ntp-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'ntp-card');
    pauseCard.appendChild(el('div', 'ntp-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'ntp-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'ntp-desc', '덱을 내려놓고 잠시 숨을 고르세요. 준비되면 이어서 갑니다.'));
    var resumeBtn = el('button', 'ntp-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'ntp-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'ntp-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 스테이지 클리어 ---------------- */
    var clearVeil = el('div', 'ntp-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'ntp-card');
    clearCard.appendChild(el('div', 'ntp-ico', '\uD83C\uDF1F'));
    var clearTitle = el('div', 'ntp-over-title hot', 'PYRAMID CLEAR');
    clearCard.appendChild(clearTitle);
    clearCard.appendChild(el('div', 'ntp-sub', 'NEON TRIPEAKS · NEXT STAGE'));
    var clearLine = el('div', 'ntp-scoreline', '+0');
    clearCard.appendChild(clearLine);
    var clearStats = el('div', 'ntp-stats');
    var clearRefs = {};
    var clearDefs = [['SCORE', 'score'], ['STAGE', 'stage'], ['TIME BONUS', 'bonus'], ['PEAKS', 'peaks']];
    for (var ci = 0; ci < clearDefs.length; ci++) {
      var cst = el('div', 'ntp-stat');
      cst.appendChild(el('span', '', clearDefs[ci][0]));
      var csv = el('strong', '', '0');
      cst.appendChild(csv);
      clearStats.appendChild(cst);
      clearRefs[clearDefs[ci][1]] = csv;
    }
    clearCard.appendChild(clearStats);
    var clearNextBtn = el('button', 'ntp-btn', '\u25B6 다음 피라미드');
    clearNextBtn.type = 'button';
    clearCard.appendChild(clearNextBtn);
    var clearEndBtn = el('button', 'ntp-btn2', '\uD83C\uDFC1 여기서 마치기');
    clearEndBtn.type = 'button';
    clearCard.appendChild(clearEndBtn);
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 3-5. 결과 화면 ---------------- */
    var overVeil = el('div', 'ntp-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'ntp-card gm-result-card');
    overCard.appendChild(el('div', 'ntp-ico', '\uD83C\uDCCF'));
    var overTitle = el('div', 'ntp-over-title', 'TRIPEAKS RUN');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'ntp-sub', 'NEON TRIPEAKS · PYRAMID CARDS'));
    var overScoreLine = el('div', 'ntp-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'ntp-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['MAX STREAK', 'streak']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'ntp-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'ntp-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'ntp-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'ntp-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-6. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';               /* ready | deal | play | clear | over */

    var score = 0;
    var bestScore = 0;
    var stage = 1;
    var stageScore = 0;
    var stagePeaks = 0;
    var stageCleared = 0;
    var timeLeft = STAGE_TIME;
    var timeMax = STAGE_TIME;

    var streak = 0;
    var maxStreak = 0;
    var feverT = 0;
    var feverDur = FEVER_TIME;
    var feverFlash = 0;

    var wilds = 3;
    var refills = 2;
    var hints = 3;
    var wildArmed = false;
    var hintCard = null;
    var hintT = 0;

    var cards = [];                    /* 28장 */
    var stock = [];
    var waste = [];
    var peaksDone = [false, false, false];
    var formation = FORMATIONS[0];
    var formationIdx = 0;

    var fxFly = [];
    var fxParts = [];
    var fxRings = [];
    var fxTexts = [];
    var fxBeams = [];
    var banners = [];

    var shakeT = 0;
    var shakeDur = 0.3;
    var shakeMag = 0;
    var flashT = 0;
    var flashDur = 0.3;
    var flashA = 0;
    var flashCol = '255,79,216';

    var stuckT = 0;
    var stuckWarn = 0;
    var timeWarned = false;
    var dealT = 0;

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60;
    var fpsFrames = 0;
    var fpsAcc = 0;

    var lastReported = -1;
    var reportT = 0;
    var backdrop = null;
    var sprites = {};
    var backSprite = null;
    var glowSprite = null;

    var pointerDownAt = null;
    var pointerMoved = false;

    /* ---------------- 3-7. 캔버스 · 좌표 ---------------- */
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

    /* ---------------- 3-8. 카드 스프라이트 캐시 ---------------- */
    function makeCardSprite(suitIdx, rank) {
      var s = SUITS[suitIdx];
      var sc = 2;
      var cvs = document.createElement('canvas');
      cvs.width = CARD_W * sc;
      cvs.height = CARD_H * sc;
      var g = cvs.getContext('2d');
      g.scale(sc, sc);

      /* 그림자 */
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = 6;
      g.shadowOffsetY = 3;
      roundRect(g, 1.5, 1.5, CARD_W - 3, CARD_H - 3, 10);
      g.fillStyle = '#0a0c1e';
      g.fill();
      g.restore();

      /* 카드 면 */
      roundRect(g, 1.5, 1.5, CARD_W - 3, CARD_H - 3, 10);
      var grad = g.createLinearGradient(0, 0, CARD_W * 0.55, CARD_H);
      grad.addColorStop(0, '#232e62');
      grad.addColorStop(0.42, '#182046');
      grad.addColorStop(1, '#0b0d24');
      g.fillStyle = grad;
      g.fill();

      /* 안쪽 네온 라인 */
      roundRect(g, 4.5, 4.5, CARD_W - 9, CARD_H - 9, 7);
      g.strokeStyle = 'rgba(255,255,255,0.08)';
      g.lineWidth = 1;
      g.stroke();

      /* 코너 글로우 */
      var cg = g.createRadialGradient(CARD_W * 0.16, CARD_H * 0.14, 1, CARD_W * 0.16, CARD_H * 0.14, 46);
      cg.addColorStop(0, hexA(s.color, 0.30));
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = cg;
      roundRect(g, 1.5, 1.5, CARD_W - 3, CARD_H - 3, 10);
      g.fill();

      /* 테두리 */
      roundRect(g, 1.5, 1.5, CARD_W - 3, CARD_H - 3, 10);
      g.strokeStyle = hexA(s.color, 0.66);
      g.lineWidth = 1.4;
      g.stroke();

      /* 상단 랭크 */
      g.textAlign = 'left';
      g.textBaseline = 'top';
      g.fillStyle = s.color;
      g.font = '800 21px ' + FONT;
      g.fillText(RANK_LABELS[rank], CARD_W * 0.12, CARD_H * 0.065);
      g.save();
      g.fillStyle = s.color;
      g.shadowColor = hexA(s.color, 0.8);
      g.shadowBlur = 6;
      pathSuit(g, suitIdx, CARD_W * 0.21, CARD_H * 0.315, 5.4);
      g.fill();
      g.restore();

      /* 중앙 수트 워터마크 */
      g.save();
      g.globalAlpha = 0.88;
      g.fillStyle = hexA(s.color, 0.55);
      g.strokeStyle = s.color;
      g.lineWidth = 1.6;
      g.shadowColor = hexA(s.color, 0.9);
      g.shadowBlur = 12;
      pathSuit(g, suitIdx, CARD_W * 0.53, CARD_H * 0.445, 12.5);
      g.fill();
      g.stroke();
      g.restore();

      /* 우하단 미러 랭크 */
      g.save();
      g.translate(CARD_W - 1.5, CARD_H - 1.5);
      g.rotate(Math.PI);
      g.textAlign = 'left';
      g.textBaseline = 'top';
      g.fillStyle = hexA(s.color, 0.62);
      g.font = '700 11px ' + FONT;
      g.fillText(RANK_LABELS[rank], CARD_W * 0.10, CARD_H * 0.07);
      g.restore();

      /* 하이라이트 */
      var hg = g.createLinearGradient(0, 0, 0, CARD_H * 0.34);
      hg.addColorStop(0, 'rgba(255,255,255,0.10)');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = hg;
      roundRect(g, 1.5, 1.5, CARD_W - 3, CARD_H * 0.34, 10);
      g.fill();

      return cvs;
    }

    function makeBackSprite() {
      var sc = 2;
      var cvs = document.createElement('canvas');
      cvs.width = CARD_W * sc;
      cvs.height = CARD_H * sc;
      var g = cvs.getContext('2d');
      g.scale(sc, sc);
      roundRect(g, 1.5, 1.5, CARD_W - 3, CARD_H - 3, 10);
      var grad = g.createLinearGradient(0, 0, CARD_W, CARD_H);
      grad.addColorStop(0, '#241a54');
      grad.addColorStop(0.5, '#151038');
      grad.addColorStop(1, '#0a0a20');
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = 'rgba(255,79,216,0.45)';
      g.lineWidth = 1.4;
      g.stroke();
      /* 다이아몬드 격자 */
      g.save();
      roundRect(g, 1.5, 1.5, CARD_W - 3, CARD_H - 3, 10);
      g.clip();
      g.strokeStyle = 'rgba(52,230,255,0.13)';
      g.lineWidth = 1;
      for (var i = -CARD_H; i < CARD_W + CARD_H; i += 11) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i + CARD_H, CARD_H);
        g.stroke();
        g.beginPath();
        g.moveTo(i + CARD_H, 0);
        g.lineTo(i, CARD_H);
        g.stroke();
      }
      g.restore();
      /* 엠블럼 */
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 22px ' + FONT;
      g.fillStyle = 'rgba(255,212,92,0.85)';
      g.shadowColor = 'rgba(255,79,216,0.8)';
      g.shadowBlur = 10;
      g.fillText('\uD83C\uDCCF', CARD_W / 2, CARD_H / 2);
      g.restore();
      return cvs;
    }

    function hexA(hex, a) {
      var h = hex.replace('#', '');
      var r = parseInt(h.substr(0, 2), 16);
      var g = parseInt(h.substr(2, 2), 16);
      var b = parseInt(h.substr(4, 2), 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
    }

    function spriteFor(card) {
      var key = card.suit + '-' + card.rank;
      var s = sprites[key];
      if (!s) { s = makeCardSprite(card.suit, card.rank); sprites[key] = s; }
      return s;
    }

    function buildGlowSprite() {
      var cvs = document.createElement('canvas');
      cvs.width = 128;
      cvs.height = 128;
      var g = cvs.getContext('2d');
      var rg = g.createRadialGradient(64, 64, 2, 64, 64, 62);
      rg.addColorStop(0, 'rgba(255,255,255,0.9)');
      rg.addColorStop(0.35, 'rgba(255,255,255,0.28)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, 128, 128);
      return cvs;
    }

    /* ---------------- 3-9. 포메이션 · 딜 ---------------- */
    function shuffle(arr) {
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    }

    function buildFormation(idx) {
      var f = FORMATIONS[idx % FORMATIONS.length];
      var gap = ROW_GAP * f.gap;
      var out = [];
      for (var r = 0; r < 4; r++) {
        var units = UNIT_ROWS[r];
        for (var k = 0; k < units.length; k++) {
          var u = units[k];
          var x = CX + (u - 4.5) * SPACING * f.spread - CARD_W / 2;
          if (f.zig) { x += (r % 2 === 0 ? -f.zig : f.zig) * (1 - Math.abs(u - 4.5) / 6); }
          var y = TABLE_TOP + r * gap;
          if (f.arc) { y += f.arc * Math.sin(Math.PI * clamp(u / 9, 0, 1)) * 0.55; }
          if (f.skew) { y += f.skew * (u - 4.5) * 12; }
          if (r === 0) { y += f.lift; }
          out.push({ r: r, u: u, x: x, y: y });
        }
      }
      return out;
    }

    function buildDeck() {
      var deck = [];
      for (var s = 0; s < 4; s++) {
        for (var r = 1; r <= 13; r++) { deck.push({ suit: s, rank: r }); }
      }
      return shuffle(deck);
    }

    function pyramidOf(card) {
      /* 카드가 속한 피라미드 인덱스(공유 카드는 2개) */
      var list = [];
      for (var i = 0; i < 3; i++) {
        var lo = i * 3, hi = i * 3 + 3;
        if (card.u >= lo - 0.01 && card.u <= hi + 0.01 && card.r >= 0) {
          /* 상단 카드도 해당 피라미드 영역 안에 있는지 */
          if (card.r === 0) {
            if (Math.abs(card.u - (i * 3 + 1.5)) < 0.01) { list.push(i); }
          } else { list.push(i); }
        }
      }
      return list;
    }

    function recomputeFree() {
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (c.out) { c.free = false; continue; }
        var free = true;
        for (var j = 0; j < cards.length; j++) {
          var o = cards[j];
          if (o.out || o.r !== c.r + 1) { continue; }
          if (Math.abs(o.u - c.u) <= 0.55) { free = false; break; }
        }
        c.free = free;
      }
    }

    function dealStage(n) {
      formationIdx = (n - 1) % FORMATIONS.length;
      formation = FORMATIONS[formationIdx];
      var pos = buildFormation(formationIdx);
      cards = [];
      var deck = null;
      var tries = 0;
      do {
        deck = buildDeck();
        /* 28장 태블로 + 24장 스톡 */
        cards = [];
        for (var i = 0; i < pos.length; i++) {
          var d = deck[i];
          cards.push({
            id: i, suit: d.suit, rank: d.rank,
            r: pos[i].r, u: pos[i].u, x: pos[i].x, y: pos[i].y,
            out: false, free: false, scale: 0, flip: 0,
            glow: 0, pop: 0, peak: false,
            px: pos[i].x, py: pos[i].y
          });
        }
        stock = [];
        for (var k = pos.length; k < deck.length; k++) {
          stock.push({ suit: deck[k].suit, rank: deck[k].rank });
        }
        waste = [];
        recomputeFree();
        /* 시작 카드 */
        var first = stock.pop();
        waste.push(first);
        tries++;
      } while (!hasAnyMove() && tries < 26);
      waste = [waste[waste.length - 1]];

      /* 카드마다 피라미드 소속 */
      for (var c = 0; c < cards.length; c++) {
        cards[c].pyr = pyramidOf(cards[c]);
        cards[c].peak = false;
      }
      peaksDone = [false, false, false];
      stagePeaks = 0;
      streak = 0;
      feverT = 0;
      wildArmed = false;
      hintCard = null;
      hintT = 0;
      wilds = 3;
      refills = 2;
      hints = 3;
      stageCleared = 0;
      stuckT = 0;
      timeWarned = false;
      timeMax = Math.max(120, STAGE_TIME - (n - 1) * 3);
      timeLeft = timeMax;
      dealT = 0;
      phase = 'deal';
      recomputeFree();
    }

    function hasAnyMove() {
      for (var i = 0; i < cards.length; i++) {
        if (cards[i].out || !cards[i].free) { continue; }
        if (cardMatches(cards[i])) { return true; }
      }
      return false;
    }

    function cardMatches(card) {
      if (card.out || !card.free) { return false; }
      if (feverT > 0) { return true; }
      var w = waste[waste.length - 1];
      if (!w) { return false; }
      var d = Math.abs(card.rank - w.rank);
      return d === 1 || d === 12;
    }

    function freeCards() {
      var out = [];
      for (var i = 0; i < cards.length; i++) {
        if (!cards[i].out && cards[i].free) { out.push(cards[i]); }
      }
      return out;
    }

    function multFor(s) {
      if (s >= 8) { return 3.0; }
      if (s >= 6) { return 2.5; }
      if (s >= 4) { return 2.0; }
      if (s >= 2) { return 1.5; }
      return 1.0;
    }

    /* ---------------- 3-10. 점수 · 연출 헬퍼 ---------------- */
    function reportScore(force) {
      if (typeof A.setBest !== 'function') { return; }
      var v = Math.round(score);
      if (!force && (v === lastReported || reportT > 0)) { return; }
      if (!force && v - lastReported < 24) { return; }
      lastReported = v;
      reportT = 0.4;
      try { A.setBest(v); } catch (e) { }
    }

    function shake(dur, mag) {
      shakeDur = dur; shakeT = dur; shakeMag = mag;
    }
    function flash(col, a, dur) {
      flashCol = col; flashA = a; flashDur = dur; flashT = dur;
    }
    function addText(x, y, txt, col, size, life) {
      fxTexts.push({
        x: x, y: y, txt: txt, col: col || C.gold,
        size: size || 20, t: 0, dur: life || 1.1, vy: -46
      });
      if (fxTexts.length > 24) { fxTexts.shift(); }
    }
    function addBanner(txt, sub, col, life) {
      banners.push({ txt: txt, sub: sub || '', col: col || C.gold, t: 0, dur: life || 1.8 });
      if (banners.length > 3) { banners.shift(); }
    }
    function burst(x, y, col, n, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        var v = spd * (0.35 + Math.random() * 0.85);
        fxParts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
          life: 0.45 + Math.random() * 0.55, t: 0, col: col,
          size: 1.6 + Math.random() * 2.6, grav: 320
        });
      }
      if (fxParts.length > 320) { fxParts.splice(0, fxParts.length - 320); }
    }
    function addRing(x, y, col, r0, r1, dur) {
      fxRings.push({ x: x, y: y, col: col, r0: r0, r1: r1, t: 0, dur: dur || 0.5 });
      if (fxRings.length > 20) { fxRings.shift(); }
    }
    function addBeam(x, y, col) {
      fxBeams.push({ x: x, y: y, col: col, t: 0, dur: 0.85 });
      if (fxBeams.length > 8) { fxBeams.shift(); }
    }

    /* ---------------- 3-11. 게임 플레이 ---------------- */
    function startFever() {
      feverT = feverDur;
      feverFlash = 1;
      addBanner('\uD83D\uDD25 ROYAL FEVER', '10초 · 전 카드 와일드 · 점수 2배', C.gold, 2.0);
      SFX.fever();
      flash('255,212,92', 0.20, 0.55);
      shake(0.3, 6);
      addRing(CX, 300, C.gold, 10, 320, 0.8);
    }

    function removeCard(card, viaWild) {
      if (card.out || !card.free) { return false; }
      if (!viaWild && !cardMatches(card)) { return false; }

      card.out = true;
      card.free = false;
      card.outT = 0;

      streak++;
      if (streak > maxStreak) { maxStreak = streak; }
      var mult = multFor(streak) * (feverT > 0 ? 2 : 1);
      var gain = Math.round(120 * mult);
      score += gain;
      stageScore += gain;
      stageCleared++;
      reportScore(false);

      /* 웨이스트는 즉시 갱신 — 빠른 연쇄 입력이 가능해야 한다 */
      waste.push({ suit: card.suit, rank: card.rank });
      if (waste.length > 10) { waste.splice(0, waste.length - 10); }

      var wpos = wastePos();
      fxFly.push({
        suit: card.suit, rank: card.rank,
        sx: card.x, sy: card.y, tx: wpos.x, ty: wpos.y,
        t: 0, dur: 0.40, rot: rand(-0.5, 0.5), scale: 1,
        trail: 0
      });

      SFX.snap(streak);
      burst(card.x + CARD_W / 2, card.y + CARD_H / 2, SUITS[card.suit].color, viaWild ? 16 : 9, 130);
      addText(card.x + CARD_W / 2, card.y + CARD_H * 0.35, '+' + fmt(gain), SUITS[card.suit].light, 17, 0.9);

      if (streak >= 2) {
        addText(card.x + CARD_W / 2, card.y + CARD_H * 0.35 - 20, '\u00D7' + multFor(streak).toFixed(1) + ' STREAK', C.gold, 13, 0.9);
        if (streak === 2 || streak === 4 || streak === 6 || streak === 8) { SFX.streak(streak / 2); }
      }

      recomputeFree();
      checkPeaks();
      checkStageClear();
      if (streak >= 5 && feverT <= 0) { startFever(); }
      scheduleStuckCheck();
      return true;
    }

    function checkPeaks() {
      for (var p = 0; p < 3; p++) {
        if (peaksDone[p]) { continue; }
        var total = 0, gone = 0;
        for (var i = 0; i < cards.length; i++) {
          var c = cards[i];
          if (!c.pyr || c.pyr.indexOf(p) < 0) { continue; }
          total++;
          if (c.out) { gone++; }
        }
        if (total > 0 && gone >= total) {
          peaksDone[p] = true;
          stagePeaks++;
          score += 1500;
          stageScore += 1500;
          timeLeft = Math.min(timeMax, timeLeft + 15);
          reportScore(true);
          var peakX = CX + (p - 1) * 3 * SPACING * 0.9;
          addBeam(peakX, TABLE_TOP + 60, C.gold);
          addText(peakX, TABLE_TOP + 30, '+1,500', C.gold, 22, 1.3);
          addBanner('PEAK ' + (p + 1) + ' CLEAR', '+1,500점 · +15초 턴 보너스', C.gold, 1.5);
          addRing(peakX, TABLE_TOP + 70, C.gold, 12, 150, 0.7);
          burst(peakX, TABLE_TOP + 70, C.gold, 34, 210);
          SFX.peak();
          shake(0.26, 5);
          flash('255,212,92', 0.14, 0.4);
        }
      }
    }

    function checkStageClear() {
      if (stageCleared < cards.length) { return; }
      if (phase !== 'play') { return; }
      finishStage();
    }

    function finishStage() {
      phase = 'clear';
      var timeBonus = Math.round(timeLeft) * 20;
      var stockBonus = stock.length * 30;
      var bonus = timeBonus + stockBonus;
      score += bonus;
      reportScore(true);
      SFX.clear();
      flash('255,212,92', 0.18, 0.5);
      shake(0.3, 6);
      if (typeof A.addCoins === 'function') {
        try { A.addCoins(Math.min(40, 14 + stage * 2 + stagePeaks * 2), '네온 트라이픽스'); } catch (e) { }
      }
      clearTitle.textContent = stage >= MAX_STAGE ? 'ROYAL CLEAR' : ('PYRAMID ' + stage + ' CLEAR');
      clearLine.textContent = '+' + fmt(bonus) + ' 보너스';
      clearRefs.score.textContent = fmt(score);
      clearRefs.stage.textContent = stage + '/' + MAX_STAGE;
      clearRefs.bonus.textContent = fmt(timeBonus) + '+' + fmt(stockBonus);
      clearRefs.peaks.textContent = stagePeaks + '/3';
      clearNextBtn.textContent = stage >= MAX_STAGE ? '\uD83C\uDFC1 최종 결산' : '\u25B6 다음 피라미드';
      clearVeil.hidden = false;
    }

    function nextStage() {
      clearVeil.hidden = true;
      if (stage >= MAX_STAGE) { endRun('ROYAL CLEAR'); return; }
      stage++;
      stageScore = 0;
      dealStage(stage);
      SFX.ui();
    }

    function drawStock() {
      if (phase !== 'play') { return; }
      if (!stock.length) {
        SFX.stuck();
        addBanner('STOCK EMPTY', stock.length ? '' : '\uD83D\uDD04 리필로 웨이스트를 되돌리세요', C.pink, 1.3);
        shake(0.16, 3);
        return;
      }
      var card = stock.pop();
      waste.push(card);
      if (waste.length > 10) { waste.splice(0, waste.length - 10); }
      streak = 0;
      wildArmed = false;
      hintT = 0;
      hintCard = null;
      SFX.flip();
      addRing(wastePos().x, wastePos().y + CARD_H / 2, C.cyan, 6, 66, 0.35);
      recomputeFree();
      scheduleStuckCheck();
    }

    function useWild() {
      if (phase !== 'play') { return; }
      if (wilds <= 0) { SFX.warn(); addBanner('와일드 없음', '리필/힌트를 사용해 보세요', C.pink, 1.1); return; }
      wildArmed = !wildArmed;
      SFX.ui();
      if (wildArmed) {
        addBanner('\uD83C\uDF1F WILD', '제거할 카드를 탭하세요', C.gold, 1.2);
      }
    }

    function useRefillOrHint() {
      if (phase !== 'play') { return; }
      if (stock.length === 0) {
        if (refills <= 0) {
          SFX.warn();
          addBanner('리필 없음', '스톡이 비었습니다', C.pink, 1.1);
          return;
        }
        var top = waste[waste.length - 1];
        var rest = waste.slice(0, waste.length - 1);
        if (!rest.length) {
          SFX.warn();
          addBanner('리필할 카드 없음', '웨이스트에 되돌릴 카드가 없습니다', C.pink, 1.2);
          return;
        }
        waste = top ? [top] : [];
        stock = shuffle(rest.concat(stock));
        refills--;
        streak = 0;
        SFX.refill();
        addBanner('\uD83D\uDD04 DECK REFILL', '웨이스트 ' + rest.length + '장을 스톡으로', C.cyan, 1.4);
        flash('52,230,255', 0.10, 0.34);
      } else {
        if (hints <= 0) {
          SFX.warn();
          addBanner('힌트 없음', '직접 찾아보세요', C.pink, 1.1);
          return;
        }
        var pick = null;
        for (var i = 0; i < cards.length; i++) {
          if (cardMatches(cards[i])) { pick = cards[i]; break; }
        }
        if (!pick) {
          /* 매칭 카드가 없으면 그냥 스톡을 여는 것이 답 */
          hints--;
          SFX.hint();
          addBanner('HINT', '지금은 스톡을 여는 것이 답입니다', C.cyan, 1.4);
          hintT = 2.2;
          hintCard = null;
          return;
        }
        hints--;
        hintCard = pick;
        hintT = 3.0;
        SFX.hint();
        addRing(pick.x + CARD_W / 2, pick.y + CARD_H / 2, C.gold, 8, 78, 0.5);
      }
    }

    function scheduleStuckCheck() {
      stuckT = 0.55;
    }

    function checkStuck(dt) {
      if (phase !== 'play' || over) { return; }
      if (stuckT <= 0) { return; }
      stuckT -= dt;
      if (stuckT > 0) { return; }
      if (hasAnyMove()) { stuckT = 0; return; }
      if (stock.length > 0) { stuckT = 0; return; }
      if (wilds > 0 || refills > 0) { stuckT = 0; return; }
      endRun('NO MOVES');
      addBanner('NO MOVES', '덱이 막혔습니다', C.red, 1.6);
    }

    function endRun(reason) {
      if (over) { return; }
      over = true;
      phase = 'over';
      wildArmed = false;
      reportScore(true);
      SFX.over();
      shake(0.4, 8);
      flash('255,84,112', 0.18, 0.5);
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 8 + Math.round(score / 2400) + stage * 2 + stagePeaks * 2);
        try { A.addCoins(coins, '네온 트라이픽스'); } catch (e) { }
      }
      var t = 'TRIPEAKS RUN';
      if (reason === 'ROYAL CLEAR' || score >= 60000) { t = 'ROYAL TRIPEAKS'; }
      else if (score >= 30000) { t = 'NEON CARD MASTER'; }
      else if (score >= 12000) { t = 'PYRAMID HUNTER'; }
      overTitle.textContent = t;
      overTitle.className = 'ntp-over-title' + (score >= 12000 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.stage.textContent = stage + '/' + MAX_STAGE;
      overRefs.streak.textContent = maxStreak + '연속';
      overNote.textContent = (reason === 'TIME UP' ? '시간 종료' :
        (reason === 'NO MOVES' ? '더 둘 카드가 없습니다' :
          (reason === 'ROYAL CLEAR' ? '20개 피라미드 전부 클리어!' : '여기서 마치기'))) +
        ' · 피크 ' + stagePeaks + '/3 · 와일드 ' + wilds + '장 남음' + (isBest ? ' · NEW BEST!' : '');
      overVeil.hidden = false;
    }

    function setPaused(v) {
      var nextV = !!v;
      if (paused === nextV) { return; }
      if (nextV && phase !== 'play' && phase !== 'deal') { return; }
      paused = nextV;
      pauseVeil.hidden = !nextV;
      if (!nextV) { lastTs = 0; }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', nextV ? 'true' : 'false'); }
      } catch (e) { }
    }

    function restart() {
      pauseVeil.hidden = true;
      overVeil.hidden = true;
      clearVeil.hidden = true;
      paused = false;
      started = false;
      resetRun();
      startRun();
    }

    /* ---------------- 3-12. 배경 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#0a0618');
      bg.addColorStop(0.32, '#0d0a24');
      bg.addColorStop(0.62, '#140a2c');
      bg.addColorStop(1, '#06040f');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      /* 성운 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var blobs = [
        [96, 170, 210, 'rgba(255,79,216,0.11)'],
        [400, 280, 230, 'rgba(52,230,255,0.10)'],
        [240, 560, 260, 'rgba(169,139,255,0.08)'],
        [60, 700, 180, 'rgba(255,212,92,0.05)']
      ];
      for (var b = 0; b < blobs.length; b++) {
        var bl = blobs[b];
        var rg = g.createRadialGradient(bl[0], bl[1], 4, bl[0], bl[1], bl[2]);
        rg.addColorStop(0, bl[3]);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg;
        g.fillRect(bl[0] - bl[2], bl[1] - bl[2], bl[2] * 2, bl[2] * 2);
      }
      g.restore();

      /* 별 */
      for (var i = 0; i < 110; i++) {
        var sx = (i * 137.51) % VW;
        var sy = (i * 79.13) % VH;
        var r = 0.6 + ((i * 37) % 10) / 10;
        g.fillStyle = 'rgba(210,240,255,' + (0.08 + ((i * 13) % 22) / 100).toFixed(2) + ')';
        g.beginPath();
        g.arc(sx, sy, r, 0, TAU);
        g.fill();
      }

      /* 카지노 조명 빔 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var k = 0; k < 5; k++) {
        var x0 = 60 + k * 90;
        var lg = g.createLinearGradient(x0, 0, x0 + 40, 520);
        lg.addColorStop(0, 'rgba(255,79,216,0.055)');
        lg.addColorStop(1, 'rgba(255,79,216,0)');
        g.fillStyle = lg;
        g.beginPath();
        g.moveTo(x0 - 16, 0);
        g.lineTo(x0 + 16, 0);
        g.lineTo(x0 + 74, 540);
        g.lineTo(x0 + 26, 540);
        g.closePath();
        g.fill();
      }
      g.restore();

      /* 바닥 원근 그리드 */
      g.save();
      g.strokeStyle = 'rgba(52,230,255,0.10)';
      g.lineWidth = 1;
      for (var y = 640; y < 860; y += 18) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(VW, y);
        g.stroke();
      }
      for (var vx = -6; vx <= 6; vx++) {
        g.beginPath();
        g.moveTo(VW / 2 + vx * 26, 640);
        g.lineTo(VW / 2 + vx * 130, 860);
        g.stroke();
      }
      g.restore();

      /* 비네트 */
      var vg = g.createRadialGradient(VW / 2, VH * 0.46, VH * 0.20, VW / 2, VH * 0.5, VH * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.52)');
      g.fillStyle = vg;
      g.fillRect(0, 0, VW, VH);

      return cvs;
    }

    /* ---------------- 3-13. 좌표 ---------------- */
    function wastePos() { return { x: 202, y: 468 }; }
    function stockPos() { return { x: 54, y: 468 }; }

    var HIT_WILD = { x: 18, y: 610, w: 210, h: 66 };
    var HIT_REFILL = { x: 252, y: 610, w: 210, h: 66 };

    /* ---------------- 3-14. 그리기 ---------------- */
    function drawCardImg(card, x, y, alpha, scale, rot) {
      var img = spriteFor(card);
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      if (rot) {
        ctx.translate(x + CARD_W / 2, y + CARD_H / 2);
        ctx.rotate(rot);
        ctx.scale(scale || 1, scale || 1);
        ctx.drawImage(img, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
      } else {
        var s = scale || 1;
        var w = CARD_W * s, h = CARD_H * s;
        ctx.drawImage(img, x + (CARD_W - w) / 2, y + (CARD_H - h) / 2, w, h);
      }
      ctx.restore();
    }

    function drawTableau() {
      var pulse = 0.5 + 0.5 * Math.sin(tGlobal * 4.2);
      for (var i = 0; i < cards.length; i++) {
        var c = cards[i];
        if (c.out) { continue; }
        var isMatch = cardMatches(c);
        var x = c.x, y = c.y;
        if (c.scale < 1) {
          /* 딜 애니메이션: 위에서 떨어진다 */
          var t = c.scale;
          y -= (1 - t) * 62;
        }
        if (isMatch) { y -= 1.5 + pulse * 1.5; }

        if (isMatch) {
          ctx.save();
          ctx.globalAlpha = 0.10 + pulse * 0.10;
          var glow = glowSprite || buildGlowSprite();
          ctx.drawImage(glow, x + CARD_W / 2 - 60, y + CARD_H / 2 - 60, 120, 120);
          ctx.restore();
        }

        drawCardImg(c, x, y, c.free ? 1 : 0.76, c.scale);

        if (!c.free) {
          ctx.save();
          ctx.globalAlpha = 0.20;
          roundRect(ctx, x, y, CARD_W, CARD_H, 10);
          ctx.fillStyle = '#05060f';
          ctx.fill();
          ctx.restore();
        }

        if (isMatch) {
          ctx.save();
          roundRect(ctx, x + 0.8, y + 0.8, CARD_W - 1.6, CARD_H - 1.6, 10);
          ctx.strokeStyle = SUITS[c.suit].light;
          ctx.globalAlpha = 0.38 + pulse * 0.5;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();
        }

        if (hintCard === c && hintT > 0) {
          ctx.save();
          var k = 0.5 + 0.5 * Math.sin(tGlobal * 9);
          roundRect(ctx, x - 3, y - 3, CARD_W + 6, CARD_H + 6, 12);
          ctx.strokeStyle = C.gold;
          ctx.globalAlpha = 0.45 + 0.55 * k;
          ctx.lineWidth = 2.6;
          ctx.stroke();
          ctx.restore();
        }

        if (wildArmed && c.free) {
          ctx.save();
          roundRect(ctx, x - 2, y - 2, CARD_W + 4, CARD_H + 4, 11);
          ctx.strokeStyle = 'rgba(255,212,92,' + (0.4 + 0.4 * Math.sin(tGlobal * 7)) + ')';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        }
      }
    }

    function drawFlying() {
      for (var i = 0; i < fxFly.length; i++) {
        var f = fxFly[i];
        var t = clamp(f.t / f.dur, 0, 1);
        var e = easeOutCubic(t);
        var mx = (f.sx + f.tx) / 2 + (f.sy < f.ty ? 26 : -26);
        var my = Math.min(f.sy, f.ty) - 120;
        var x = (1 - e) * (1 - e) * f.sx + 2 * (1 - e) * e * mx + e * e * f.tx;
        var y = (1 - e) * (1 - e) * f.sy + 2 * (1 - e) * e * my + e * e * f.ty;
        var rot = f.rot * (1 - e);
        var sc = lerp(1, 0.74, e);
        drawCardImg(f, x, y, 0.94, sc, rot);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.30 * (1 - t);
        ctx.fillStyle = SUITS[f.suit].color;
        ctx.beginPath();
        ctx.arc(x + CARD_W * sc / 2, y + CARD_H * sc / 2, 10 + 16 * (1 - t), 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawDeck() {
      var sp = stockPos();
      var wp = wastePos();

      /* STOCK */
      if (stock.length) {
        for (var i = Math.min(3, stock.length - 1); i >= 0; i--) {
          ctx.save();
          ctx.globalAlpha = 0.55 + i * 0.12;
          ctx.drawImage(backSprite || (backSprite = makeBackSprite()), sp.x + i * 1.6, sp.y - i * 1.6, CARD_W, CARD_H);
          ctx.restore();
        }
        /* 카운트 배지 */
        ctx.save();
        roundRect(ctx, sp.x + CARD_W - 20, sp.y - 10, 34, 22, 11);
        ctx.fillStyle = 'rgba(6,10,24,0.94)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(52,230,255,0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = C.cyan2;
        ctx.font = '700 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(stock.length), sp.x + CARD_W - 3, sp.y + 1);
        ctx.restore();
      } else {
        ctx.save();
        roundRect(ctx, sp.x, sp.y, CARD_W, CARD_H, 10);
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(159,180,216,0.34)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(159,180,216,0.5)';
        ctx.font = '600 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('EMPTY', sp.x + CARD_W / 2, sp.y + CARD_H / 2);
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = 'rgba(200,250,255,0.62)';
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('STOCK \u00B7 ' + stock.length, sp.x + CARD_W / 2, sp.y + CARD_H + 6);
      ctx.restore();

      /* WASTE */
      var vis = Math.min(4, waste.length);
      for (var w = vis - 1; w > 0; w--) {
        var idx = waste.length - 1 - w;
        if (idx < 0) { continue; }
        var card = waste[idx];
        ctx.save();
        ctx.globalAlpha = 0.42 + (vis - w) * 0.12;
        ctx.translate(wp.x + CARD_W / 2, wp.y + CARD_H / 2);
        ctx.rotate((w % 2 ? 1 : -1) * 0.035 * w);
        ctx.drawImage(spriteFor(card), -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H);
        ctx.restore();
      }
      var top = waste[waste.length - 1];
      if (top) {
        var beat = 1 + 0.012 * Math.sin(tGlobal * 5);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.20;
        var gl = glowSprite || buildGlowSprite();
        ctx.drawImage(gl, wp.x + CARD_W / 2 - 78, wp.y + CARD_H / 2 - 78, 156, 156);
        ctx.restore();
        drawCardImg(top, wp.x, wp.y, 1, beat);
        ctx.save();
        roundRect(ctx, wp.x, wp.y, CARD_W, CARD_H, 10);
        ctx.strokeStyle = C.gold;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = 'rgba(255,212,92,0.78)';
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('WASTE \u00B7 \u00B11', wp.x + CARD_W / 2, wp.y + CARD_H + 6);
      ctx.restore();

      /* 가운데 매칭 안내 */
      var cx = (sp.x + CARD_W + wp.x) / 2 + 6;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(238,249,255,0.82)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('NEXT', cx, 492);
      var wtxt = top ? RANK_LABELS[top.rank] : '-';
      ctx.font = '800 32px ' + FONT;
      ctx.fillStyle = top ? SUITS[top.suit].light : C.steel;
      ctx.shadowColor = top ? SUITS[top.suit].color : '#000';
      ctx.shadowBlur = 14;
      ctx.fillText(wtxt, cx, 520);
      ctx.shadowBlur = 0;
      ctx.font = '700 10px ' + FONT;
      ctx.fillStyle = 'rgba(200,250,255,0.62)';
      ctx.fillText('\u00B11 \u00B7 A\u2194K', cx, 548);
      ctx.restore();
    }

    function drawItems() {
      drawItemBtn(HIT_WILD, '\uD83C\uDF1F', 'WILD', wildArmed ? 'ARMED' : ('\u00D7' + wilds), wilds > 0, wildArmed);
      drawItemBtn(HIT_REFILL, '\uD83D\uDD04', stock.length === 0 ? 'REFILL' : 'HINT',
        stock.length === 0 ? ('\u00D7' + refills) : ('\u00D7' + hints), (stock.length === 0 ? refills : hints) > 0, false);
    }

    function drawItemBtn(r, ico, label, count, on, armed) {
      ctx.save();
      roundRect(ctx, r.x, r.y, r.w, r.h, 16);
      var g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
      if (armed) {
        g.addColorStop(0, 'rgba(255,212,92,0.30)');
        g.addColorStop(1, 'rgba(255,79,216,0.16)');
      } else {
        g.addColorStop(0, 'rgba(52,230,255,0.12)');
        g.addColorStop(1, 'rgba(20,12,40,0.62)');
      }
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = on ? (armed ? 'rgba(255,212,92,0.9)' : 'rgba(52,230,255,0.42)') : 'rgba(159,180,216,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.globalAlpha = on ? 1 : 0.42;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '22px ' + EMOJI_FONT;
      ctx.fillText(ico, r.x + 16, r.y + r.h / 2 - 1);
      ctx.font = '800 14px ' + FONT;
      ctx.fillStyle = armed ? C.gold : C.cyan2;
      ctx.fillText(label, r.x + 50, r.y + r.h / 2 - 9);
      ctx.font = '700 11px ' + FONT;
      ctx.fillStyle = 'rgba(200,230,255,0.66)';
      ctx.fillText(count, r.x + 50, r.y + r.h / 2 + 12);

      /* 우측 키 힌트 */
      ctx.textAlign = 'right';
      ctx.font = '600 9px ' + FONT;
      ctx.fillStyle = 'rgba(159,180,216,0.5)';
      ctx.fillText(armed ? '카드 탭' : 'W / R', r.x + r.w - 12, r.y + r.h - 12);
      ctx.restore();
    }

    function drawHUD() {
      /* 점수 */
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255,79,216,0.9)';
      ctx.font = '800 9px ' + FONT;
      ctx.fillText('S C O R E', 18, 10);
      ctx.fillStyle = C.white;
      ctx.font = '800 30px ' + FONT;
      ctx.fillText(fmt(score), 16, 22);
      ctx.restore();

      /* 스테이지 */
      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(200,250,255,0.8)';
      ctx.font = '800 12px ' + FONT;
      ctx.fillText('STAGE ' + stage + '/' + MAX_STAGE, 464, 12);
      ctx.fillStyle = 'rgba(159,180,216,0.66)';
      ctx.font = '600 9px ' + FONT;
      ctx.fillText(formation.name, 464, 28);
      var sec = Math.max(0, Math.ceil(timeLeft));
      var mm = Math.floor(sec / 60), ss = sec % 60;
      var low = timeLeft < 30;
      ctx.fillStyle = low ? (Math.floor(tGlobal * 3) % 2 ? '#ff5470' : '#ffd45c') : 'rgba(200,250,255,0.86)';
      ctx.font = '800 18px ' + FONT;
      ctx.fillText((mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss, 464, 40);
      ctx.restore();

      /* 시간 바 */
      var bx = 16, by = 70, bw = 448, bh = 8;
      ctx.save();
      roundRect(ctx, bx, by, bw, bh, 4);
      ctx.fillStyle = 'rgba(8,10,26,0.86)';
      ctx.fill();
      var ratio = clamp(timeLeft / timeMax, 0, 1);
      var g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      if (ratio > 0.5) { g.addColorStop(0, '#34e6ff'); g.addColorStop(1, '#6dffab'); }
      else if (ratio > 0.25) { g.addColorStop(0, '#6dffab'); g.addColorStop(1, '#ffd45c'); }
      else { g.addColorStop(0, '#ffd45c'); g.addColorStop(1, '#ff5470'); }
      roundRect(ctx, bx, by, Math.max(2, bw * ratio), bh, 4);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,250,255,0.16)';
      ctx.lineWidth = 1;
      roundRect(ctx, bx, by, bw, bh, 4);
      ctx.stroke();
      ctx.restore();

      /* 칩 */
      var cy = 86;
      /* 스트릭 */
      var mult = multFor(streak);
      ctx.save();
      roundRect(ctx, 16, cy, 118, 20, 10);
      ctx.fillStyle = feverT > 0 ? 'rgba(255,212,92,0.18)' : 'rgba(255,79,216,0.10)';
      ctx.fill();
      ctx.strokeStyle = feverT > 0 ? 'rgba(255,212,92,0.55)' : 'rgba(255,79,216,0.30)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '800 10px ' + FONT;
      ctx.fillStyle = feverT > 0 ? C.gold : C.pink2;
      ctx.fillText((feverT > 0 ? '\uD83D\uDD25 ' : '') + 'STREAK \u00D7' + mult.toFixed(1), 26, cy + 10);
      ctx.restore();


      /* 피크 */
      ctx.save();
      roundRect(ctx, 340, cy, 124, 20, 10);
      ctx.fillStyle = 'rgba(52,230,255,0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,230,255,0.26)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '800 10px ' + FONT;
      ctx.fillStyle = C.cyan2;
      ctx.fillText('PEAKS ' + stagePeaks + '/3', 350, cy + 10);
      for (var p = 0; p < 3; p++) {
        ctx.beginPath();
        ctx.arc(424 + p * 13, cy + 10, 3.4, 0, TAU);
        ctx.fillStyle = peaksDone[p] ? C.gold : 'rgba(159,180,216,0.22)';
        ctx.fill();
      }
      ctx.restore();

      /* 피버 게이지 */
      if (feverT > 0) {
        var fr = clamp(feverT / feverDur, 0, 1);
        ctx.save();
        roundRect(ctx, 146, cy, 184, 20, 10);
        var fg = ctx.createLinearGradient(146, 0, 330, 0);
        fg.addColorStop(0, 'rgba(255,212,92,0.30)');
        fg.addColorStop(1, 'rgba(255,79,216,0.26)');
        ctx.fillStyle = fg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,212,92,0.7)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        roundRect(ctx, 146, cy, Math.max(2, 184 * fr), 20, 10);
        ctx.fillStyle = 'rgba(255,212,92,0.20)';
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 10.5px ' + FONT;
        ctx.fillStyle = C.gold2;
        ctx.fillText('\uD83D\uDD25 ROYAL FEVER ' + feverT.toFixed(1) + 's', 238, cy + 10);
        ctx.restore();
      } else {
        for (var di = 0; di < 5; di++) {
          var don = streak > di;
          ctx.beginPath();
          ctx.arc(152 + di * 12, cy + 10, 3.2, 0, TAU);
          ctx.fillStyle = don ? C.pink : 'rgba(159,180,216,0.22)';
          ctx.fill();
        }
      }
    }

    function drawBanners() {
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var t = b.t / b.dur;
        var inA = Math.min(1, b.t / 0.16);
        var a = Math.min(inA, Math.max(0, (1 - t) / 0.28));
        var sc = 1 + 0.06 * Math.sin(Math.min(1, b.t / 0.3) * Math.PI);
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.translate(VW / 2, 438 + (i * 46));
        ctx.scale(sc, sc);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 27px ' + FONT;
        ctx.fillStyle = b.col;
        ctx.fillText(b.txt, 0, 0);
        if (b.sub) {
          ctx.shadowBlur = 0;
          ctx.font = '700 12px ' + FONT;
          ctx.fillStyle = 'rgba(238,249,255,0.86)';
          ctx.fillText(b.sub, 0, 28);
        }
        ctx.restore();
      }
    }

    function drawFX() {
      /* 빔 */
      for (var i = 0; i < fxBeams.length; i++) {
        var bm = fxBeams[i];
        var t = bm.t / bm.dur;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - t) * 0.55;
        var g = ctx.createLinearGradient(bm.x, bm.y - 120, bm.x, bm.y + 160);
        g.addColorStop(0, 'rgba(255,212,92,0)');
        g.addColorStop(0.5, bm.col);
        g.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = g;
        var w = 14 * (1 - t) + 3;
        ctx.fillRect(bm.x - w / 2, bm.y - 120, w, 280);
        ctx.restore();
      }

      /* 링 */
      for (var r = 0; r < fxRings.length; r++) {
        var ring = fxRings[r];
        var rt = ring.t / ring.dur;
        var rad = lerp(ring.r0, ring.r1, easeOutCubic(rt));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - rt) * 0.7;
        ctx.strokeStyle = ring.col;
        ctx.lineWidth = 2.4 * (1 - rt) + 0.6;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, rad, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      /* 파티클 */
      for (var p = 0; p < fxParts.length; p++) {
        var pt = fxParts[p];
        var life = pt.t / pt.life;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.max(0, 1 - life) * 0.9;
        ctx.fillStyle = pt.col;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (1 - life * 0.6), 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      /* 텍스트 */
      for (var k = 0; k < fxTexts.length; k++) {
        var tx = fxTexts[k];
        var lt = tx.t / tx.dur;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - lt);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.fillStyle = tx.col;
        ctx.fillText(tx.txt, tx.x, tx.y);
        ctx.restore();
      }
    }

    function drawDust() {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 14; i++) {
        var x = ((i * 97.7 + tGlobal * (8 + (i % 5) * 4)) % (VW + 40)) - 20;
        var y = ((i * 61.3 + tGlobal * (5 + (i % 4) * 3)) % (VH + 40)) - 20;
        var a = 0.05 + 0.10 * Math.abs(Math.sin(tGlobal * 0.7 + i));
        ctx.fillStyle = 'rgba(200,250,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(x, y, 1.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function draw() {
      var ox = 0, oy = 0;
      if (shakeT > 0) {
        var k = shakeT / shakeDur;
        ox = (Math.random() * 2 - 1) * shakeMag * k;
        oy = (Math.random() * 2 - 1) * shakeMag * k;
      }
      ctx.save();
      ctx.translate(ox, oy);
      if (backdrop) { ctx.drawImage(backdrop, -10, -10, VW + 20, VH + 20); }
      else { ctx.fillStyle = '#05060f'; ctx.fillRect(-20, -20, VW + 40, VH + 40); }
      drawDust();

      /* 피버 오라 */
      if (feverT > 0) {
        var a = 0.12 + 0.05 * Math.sin(tGlobal * 8);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fg = ctx.createRadialGradient(VW / 2, VH * 0.5, 30, VW / 2, VH * 0.5, 420);
        fg.addColorStop(0, 'rgba(255,212,92,' + a.toFixed(3) + ')');
        fg.addColorStop(0.6, 'rgba(255,79,216,' + (a * 0.5).toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      drawTableau();
      drawFlying();
      drawDeck();
      drawFX();
      drawItems();
      drawHUD();
      drawBanners();

      ctx.save();
      ctx.fillStyle = 'rgba(200,230,255,0.32)';
      ctx.font = '600 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('탭/클릭: 카드 선택  \u00B7  \u2190\u2192 이동  \u00B7  Enter 선택  \u00B7  Space 스톡', VW / 2, 706);
      ctx.fillStyle = 'rgba(159,180,216,0.30)';
      ctx.fillText('피크 3개를 모두 비우면 스테이지 보너스 \u00B7 5연속 제거 = ROYAL FEVER', VW / 2, 724);
      ctx.restore();

      if (flashT > 0) {
        ctx.save();
        ctx.globalAlpha = (flashT / flashDur) * flashA;
        ctx.fillStyle = 'rgb(' + flashCol + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
      ctx.restore();
    }

    /* ---------------- 3-15. 업데이트 ---------------- */
    function update(dt) {
      if (reportT > 0) { reportT -= dt; }
      if (reportT <= 0 && Math.round(score) !== lastReported) { reportScore(true); }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      if (feverFlash > 0) { feverFlash = Math.max(0, feverFlash - dt * 2); }

      if (phase === 'deal') {
        dealT += dt;
        for (var d = 0; d < cards.length; d++) {
          cards[d].scale = clamp((dealT - d * 0.012) * 3.6, 0, 1);
        }
        if (dealT > 0.95) {
          phase = 'play';
          for (var s = 0; s < cards.length; s++) { cards[s].scale = 1; }
        }
      }

      if (phase === 'play') {
        timeLeft -= dt;
        if (timeLeft <= 30 && timeLeft > 0 && !timeWarned) {
          timeWarned = true;
          SFX.warn();
          addBanner('TIME WARNING', '30초 남았습니다', C.red, 1.4);
        }
        if (timeLeft <= 0) {
          timeLeft = 0;
          endRun('TIME UP');
        }
        if (feverT > 0) {
          feverT -= dt;
          if (feverT <= 0) {
            feverT = 0;
            streak = 0;
            addBanner('FEVER END', '스트릭이 초기화됩니다', C.steel, 1.2);
          }
        }
        checkStuck(dt);
      }

      if (hintT > 0) {
        hintT -= dt;
        if (hintT <= 0) { hintCard = null; }
      }

      for (var i = fxFly.length - 1; i >= 0; i--) {
        var f = fxFly[i];
        f.t += dt;
        f.trail -= dt;
        if (f.trail <= 0 && f.t < f.dur * 0.9) {
          f.trail = 0.028;
          fxParts.push({
            x: f.sx + (f.tx - f.sx) * (f.t / f.dur) + rand(-6, 6),
            y: f.sy + (f.ty - f.sy) * (f.t / f.dur) + rand(-6, 6),
            vx: rand(-16, 16), vy: rand(-26, 6), life: 0.4, t: 0,
            col: SUITS[f.suit].color, size: rand(1.2, 2.4), grav: 20
          });
        }
        if (f.t >= f.dur) {
          var wpos = wastePos();
          addRing(wpos.x + CARD_W / 2, wpos.y + CARD_H / 2, SUITS[f.suit].color, 6, 46, 0.32);
          fxFly.splice(i, 1);
        }
      }

      for (var p = fxParts.length - 1; p >= 0; p--) {
        var pt = fxParts[p];
        pt.t += dt;
        if (pt.t >= pt.life) { fxParts.splice(p, 1); continue; }
        pt.vy += (pt.grav || 300) * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }

      for (var r = fxRings.length - 1; r >= 0; r--) {
        fxRings[r].t += dt;
        if (fxRings[r].t >= fxRings[r].dur) { fxRings.splice(r, 1); }
      }
      for (var tI = fxTexts.length - 1; tI >= 0; tI--) {
        var tx = fxTexts[tI];
        tx.t += dt;
        tx.y += tx.vy * dt;
        tx.vy *= 0.94;
        if (tx.t >= tx.dur) { fxTexts.splice(tI, 1); }
      }
      for (var bI = banners.length - 1; bI >= 0; bI--) {
        banners[bI].t += dt;
        if (banners[bI].t >= banners[bI].dur) { banners.splice(bI, 1); }
      }
      for (var bmI = fxBeams.length - 1; bmI >= 0; bmI--) {
        fxBeams[bmI].t += dt;
        if (fxBeams[bmI].t >= fxBeams[bmI].dur) { fxBeams.splice(bmI, 1); }
      }
    }

    /* ---------------- 3-16. 루프 ---------------- */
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

      if (paused) { draw(); return; }
      update(rdt);
      draw();
    }

    /* ---------------- 3-17. 입력 ---------------- */
    function cardAt(x, y) {
      for (var i = cards.length - 1; i >= 0; i--) {
        var c = cards[i];
        if (c.out) { continue; }
        if (x >= c.x && x <= c.x + CARD_W && y >= c.y && y <= c.y + CARD_H) { return c; }
      }
      return null;
    }

    function inRect(p, r) {
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }

    function tapAt(p) {
      if (phase !== 'play' || paused || over) { return; }
      SFX.unlock();

      if (inRect(p, HIT_WILD)) { useWild(); return; }
      if (inRect(p, HIT_REFILL)) { useRefillOrHint(); return; }

      var sp = stockPos();
      if (p.x >= sp.x - 8 && p.x <= sp.x + CARD_W + 8 && p.y >= sp.y - 8 && p.y <= sp.y + CARD_H + 8) {
        drawStock();
        return;
      }

      var card = cardAt(p.x, p.y);
      if (!card) { return; }

      if (wildArmed) {
        if (!card.free) {
          SFX.warn();
          addBanner('덮인 카드', '위에 카드가 없는 것만 지울 수 있어요', C.pink, 1.2);
          return;
        }
        wilds--;
        wildArmed = false;
        removeCard(card, true);
        SFX.wild();
        burst(card.x + CARD_W / 2, card.y + CARD_H / 2, C.gold, 26, 190);
        addText(card.x + CARD_W / 2, card.y + CARD_H * 0.3, 'WILD', C.gold, 18, 1.0);
        return;
      }

      if (!card.free) {
        SFX.warn();
        shake(0.10, 2);
        addText(card.x + CARD_W / 2, card.y + 16, 'COVERED', C.steel, 12, 0.6);
        return;
      }

      if (cardMatches(card)) {
        removeCard(card, false);
      } else {
        var w = waste[waste.length - 1];
        SFX.warn();
        shake(0.10, 2);
        addText(card.x + CARD_W / 2, card.y + 16, (w ? RANK_LABELS[w.rank] : '-') + ' \u00B11', C.steel, 12, 0.6);
      }
    }

    function onPointerDown(e) {
      if (paused || destroyed) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      pointerDownAt = { x: p.x, y: p.y, t: Date.now() };
      pointerMoved = false;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      e.preventDefault();
    }
    function onPointerMove(e) {
      if (!pointerDownAt || destroyed) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (Math.abs(p.x - pointerDownAt.x) > 10 || Math.abs(p.y - pointerDownAt.y) > 10) { pointerMoved = true; }
    }
    function onPointerUp(e) {
      if (destroyed || paused) { pointerDownAt = null; return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (pointerDownAt && !pointerMoved) { tapAt(p); }
      pointerDownAt = null;
      e.preventDefault();
    }

    function onKeyDown(e) {
      if (paused || destroyed || phase !== 'play' || over) { return; }
      var k = e.key;
      if (k === ' ' || k === 'Spacebar' || k === 'ArrowDown') {
        drawStock(); e.preventDefault(); return;
      }
      if (k === 'w' || k === 'W') { useWild(); e.preventDefault(); return; }
      if (k === 'r' || k === 'R' || k === 'h' || k === 'H') { useRefillOrHint(); e.preventDefault(); return; }
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp') {
        var pool = [];
        for (var i = 0; i < cards.length; i++) { if (cardMatches(cards[i])) { pool.push(cards[i]); } }
        if (!pool.length) { return; }
        var idx = hintCard ? pool.indexOf(hintCard) : -1;
        idx = k === 'ArrowLeft' || k === 'ArrowUp' ? idx - 1 : idx + 1;
        if (idx < 0) { idx = pool.length - 1; }
        if (idx >= pool.length) { idx = 0; }
        hintCard = pool[idx];
        hintT = 2.4;
        SFX.hint();
        e.preventDefault();
        return;
      }
      if (k === 'Enter') {
        if (hintCard && cardMatches(hintCard)) { removeCard(hintCard, false); hintCard = null; hintT = 0; }
        else { useRefillOrHint(); }
        e.preventDefault();
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && (phase === 'play' || phase === 'deal')) { setPaused(true); }
    }

    /* ---------------- 3-18. 생명주기 ---------------- */
    function resetRun() {
      score = 0;
      bestScore = typeof A.best === 'number' ? A.best : 0;
      stage = 1;
      stageScore = 0;
      stagePeaks = 0;
      maxStreak = 0;
      streak = 0;
      feverT = 0;
      over = false;
      paused = false;
      phase = 'ready';
      started = false;
      lastReported = -1;
      reportT = 0;
      fxFly.length = 0; fxParts.length = 0; fxRings.length = 0;
      fxTexts.length = 0; fxBeams.length = 0; banners.length = 0;
      shakeT = 0; flashT = 0;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      clearVeil.hidden = true;
    }

    function startRun() {
      resetRun();
      started = true;
      startVeil.hidden = true;
      clearVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      dealStage(1);
      lastTs = 0;
      SFX.unlock();
      addBanner('STAGE 1', formation.name + ' \u00B7 180초', C.gold, 1.8);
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
      sprites = {};
      backSprite = null;
      glowSprite = null;
      cards = [];
      stock = [];
      waste = [];
      fxFly.length = 0; fxParts.length = 0; fxRings.length = 0;
      fxTexts.length = 0; fxBeams.length = 0; banners.length = 0;
    }

    /* ---------------- 3-19. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); restart(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); restart(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    clearNextBtn.addEventListener('click', function () { SFX.ui(); nextStage(); });
    clearEndBtn.addEventListener('click', function () {
      SFX.ui();
      clearVeil.hidden = true;
      if (stage >= MAX_STAGE) { endRun('ROYAL CLEAR'); }
      else { endRun('END'); }
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildBackdrop();
    backSprite = makeBackSprite();
    glowSprite = buildGlowSprite();
    if (typeof A.best === 'number') { bestScore = A.best; }
    resize();
    resetRun();
    /* 시작 화면 뒤에도 한 판 깔아 둔다 */
    dealStage(1);
    phase = 'ready';
    started = false;
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-20. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, stage: stage, score: score, best: Math.max(bestScore, score),
          streak: streak, mult: multFor(streak), maxStreak: maxStreak,
          fever: Math.round(feverT * 10) / 10,
          free: freeCards().length, matchable: (function () {
            var n = 0;
            for (var i = 0; i < cards.length; i++) { if (cardMatches(cards[i])) { n++; } }
            return n;
          })(),
          remaining: cards.length - stageCleared,
          stock: stock.length, waste: waste.length,
          wasteTop: waste.length ? RANK_LABELS[waste[waste.length - 1].rank] : null,
          wilds: wilds, refills: refills, hints: hints,
          peaks: stagePeaks,
          time: Math.round(timeLeft * 10) / 10,
          formation: formation.name,
          paused: paused, over: over, fps: Math.round(fpsAvg)
        };
      },
      __qaFree: function () {
        var out = [];
        for (var i = 0; i < cards.length; i++) {
          var c = cards[i];
          if (c.out || !c.free) { continue; }
          out.push({
            id: c.id, rank: RANK_LABELS[c.rank], suit: c.suit, r: c.r, u: c.u,
            x: c.x + CARD_W / 2, y: c.y + CARD_H / 2, match: cardMatches(c),
            covered: !c.free
          });
        }
        return out;
      },
      __qaLayout: function () {
        return {
          cw: CARD_W, ch: CARD_H, vw: VW, vh: VH,
          stock: stockPos(), waste: wastePos(), wild: HIT_WILD, refill: HIT_REFILL
        };
      },
      __qaTap: function (id) {
        var c = null;
        for (var i = 0; i < cards.length; i++) { if (cards[i].id === id) { c = cards[i]; } }
        if (!c) { return false; }
        if (wildArmed) { wilds--; wildArmed = false; return removeCard(c, true); }
        return removeCard(c, false);
      },
      __qaCancelWild: function () { wildArmed = false; },
      __qaStock: function (n) {
        for (var i = 0; i < (n || 1); i++) { drawStock(); }
        return stock.length;
      },
      __qaWild: function () { useWild(); return wildArmed; },
      __qaRefill: function () { useRefillOrHint(); return { stock: stock.length, refills: refills, hints: hints }; },
      __qaFever: function () { startFever(); return feverT; },
      __qaSetTime: function (t) { timeLeft = t; return timeLeft; },
      __qaAuto: function (n) {
        var done = 0;
        for (var k = 0; k < (n || 10); k++) {
          var pick = null;
          for (var i = 0; i < cards.length; i++) { if (cardMatches(cards[i])) { pick = cards[i]; break; } }
          if (!pick) {
            if (stock.length) { drawStock(); continue; }
            break;
          }
          removeCard(pick, false);
          done++;
        }
        return { done: done, score: score, remaining: cards.length - stageCleared };
      },
      __qaPeak: function () {
        /* 피크 보너스 경로 검증: 남은 카드를 모두 지운다 */
        for (var i = 0; i < cards.length; i++) { cards[i].out = true; }
        stageCleared = cards.length;
        recomputeFree();
        checkPeaks();
        checkStageClear();
        return { peaks: stagePeaks, score: score };
      },
      __qaClear: function () {
        if (phase !== 'play') { return phase; }
        finishStage();
        return phase;
      },
      __qaOver: function (reason) { endRun(reason || 'TIME UP'); return over; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-tripeaks',
    title: '네온 트라이픽스: 피라미드 카드',
    name: '네온 트라이픽스: 피라미드 카드',
    icon: '\uD83C\uDCCF',
    genre: '보드',
    desc: '세 개의 네온 피라미드 28장 + 스톡 24장으로 즐기는 스피드 트라이픽스 솔리테어. 웨이스트 맨 위 카드와 \u00B11(A\u2194K 순환)인 열린 카드를 탭하면 카드가 포물선을 그리며 날아갑니다. 연속 제거 스트릭 \u00D71.5~\u00D73.0, 5연속이면 \uD83D\uDD25 ROYAL FEVER 10초(점수 2배 \u00B7 전 카드 와일드 \u00B7 황금 네온 오라). \uD83C\uDF1F 와일드 카드 \u00B7 \uD83D\uDD04 덱 리필/힌트, 피크 클리어 +1,500점. 24개 피라미드 포메이션과 180초 아케이드 타이머.',
    accents: ['#ff4fd8', '#ffd45c'],
    keywords: '트라이픽스 카드 솔리테어 피라미드 카드게임 카드놀이 보드 네온 로얄 피버 스트릭 와일드 tripeaks solitaire pyramid card',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
