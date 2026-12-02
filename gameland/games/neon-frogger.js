/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON CYBER FROGGER — HYPER CROSSING  (id: neon-frogger)
 * ----------------------------------------------------------------------------
 *  v5.6 신작 2호 (92번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 사이버 네온 고속도로(호버카 · 스피드 바이크 · 트럭)와 플라즈마 강
 *      (움직이는 에너지 통나무 · 잠수하는 거북이 발판)을 건너
 *      상단 5개의 네온 도킹 베이를 모두 채우면 스테이지 클리어.
 *    · 스와이프 · 하단 4방향 D-패드 · 방향키/WASD. 부드러운 점프 보간 + 착지 파동.
 *    · 통나무 위에서는 통나무 속도로 함께 이동. 화면 밖 이탈 · 차 충돌 · 물 빠짐 → 하트 -1(3개).
 *    · 길 위 💎 네온 젬 + 빠른 연속 전진 콤보 + 도킹 베이 보너스.
 *    · 3연속 무피격 도킹 → ⚡ TURBO HOP FEVER 8초 (점수 2배 · 이동 무적 실드 1회 · 네온 잔상).
 *    · 5개 베이를 다 채우면 다음 스테이지 (속도·장애물 패턴 점진 상향).
 *
 *  연출
 *    · 네온 시티 배경 · 스크롤 플라즈마 강 물결 · 잔상 · 착지 링 · 충돌 폭발 · 화면 흔들림
 *    · WebAudio 점프 뿅 · 도킹 차임 · 젬 획득 · 충돌/물빠짐 · 피버 팡파르
 *
 *  포털 계약
 *    destroy() · pause()/resume()(입력 가드) · resize() · api.setBest 실시간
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

  var HUD_H = 74;
  var BAY_Y = 80;
  var ROW_H = 52;
  var RIVER_Y = 132;              /* 5행 → 132 .. 392 */
  var MEDIAN_Y = 392;             /* 392 .. 420 */
  var ROAD_Y = 420;               /* 4행 → 420 .. 628 */
  var BANK_Y = 628;               /* 628 .. 700 */
  var PAD_Y = 702;

  var COLS = 12;
  var COLW = VW / COLS;           /* 40 */
  var PLAYER_W = 30;
  var PLAYER_H = 28;

  var MAX_STAGE = 8;
  var MAX_HEARTS = 3;
  var FEVER_TIME = 8;
  var DOCK_FEVER = 3;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
  var EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";

  var C = {
    bg0: '#04060f', bg1: '#080c1e',
    cyan: '#34e6ff', cyanSoft: '#c8faff',
    pink: '#ff4fd8', gold: '#ffd45c', green: '#6dffab',
    violet: '#c9a7ff', red: '#ff5468', steel: '#7c8bb0',
    ink: '#eef6ff', dim: '#5a688c',
    road: '#101425', water: '#0a1a3a', bank: '#0d1a1c'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOutSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }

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

  function heartPath(g, cx, cy, s) {
    g.beginPath();
    g.moveTo(cx, cy + s * 0.78);
    g.bezierCurveTo(cx - s * 1.18, cy - s * 0.12, cx - s * 0.56, cy - s * 1.06, cx, cy - s * 0.32);
    g.bezierCurveTo(cx + s * 0.56, cy - s * 1.06, cx + s * 1.18, cy - s * 0.12, cx, cy + s * 0.78);
    g.closePath();
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 점프 뿅 · 도킹 차임 · 젬 · 충돌 · 피버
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
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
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
      hop: function (up) {
        tone({ freq: up ? 360 : 300, to: up ? 720 : 560, dur: 0.10, type: 'triangle', gain: 0.10 });
        tone({ freq: 900, to: 1200, dur: 0.05, type: 'sine', gain: 0.04, delay: 0.02 });
      },
      land: function () {
        noise(0.06, 0.05, 900, 1.2);
        tone({ freq: 180, to: 120, dur: 0.08, type: 'sine', gain: 0.05 });
      },
      dock: function (n) {
        var base = [659, 784, 880, 988, 1175][Math.min(4, n || 0)];
        tone({ freq: base, dur: 0.16, type: 'triangle', gain: 0.10 });
        tone({ freq: base * 1.5, dur: 0.20, type: 'sine', gain: 0.07, delay: 0.07 });
        tone({ freq: base * 2, dur: 0.16, type: 'sine', gain: 0.04, delay: 0.14 });
      },
      gem: function () {
        [1318, 1760, 2093].forEach(function (f, i) {
          tone({ freq: f, dur: 0.12, type: 'triangle', gain: 0.06, delay: i * 0.04 });
        });
      },
      crash: function () {
        noise(0.30, 0.16, 520, 0.6, 0, 'lowpass');
        tone({ freq: 200, to: 70, dur: 0.30, type: 'sawtooth', gain: 0.10 });
      },
      splash: function () {
        noise(0.34, 0.15, 1800, 0.7);
        tone({ freq: 420, to: 120, dur: 0.26, type: 'sine', gain: 0.07 });
      },
      fever: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'square', gain: 0.05, delay: i * 0.055 });
          tone({ freq: f * 2, dur: 0.16, type: 'sine', gain: 0.045, delay: i * 0.055 + 0.012 });
        });
        noise(0.5, 0.05, 2400, 0.9);
      },
      shield: function () {
        [880, 1174, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'sine', gain: 0.07, delay: i * 0.05 });
        });
      },
      clear: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.30, type: 'triangle', gain: 0.10, delay: i * 0.09 });
        });
      },
      over: function () {
        [440, 370, 311, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.34, type: 'sawtooth', gain: 0.07, delay: i * 0.11 });
        });
        noise(0.5, 0.07, 340, 0.6);
      },
      ui: function () {
        tone({ freq: 720, to: 960, dur: 0.06, type: 'triangle', gain: 0.07 });
      },
      warn: function () {
        tone({ freq: 880, to: 640, dur: 0.12, type: 'square', gain: 0.055 });
      }
    };
  }

  /* ==========================================================================
   * 2. 허브 카드 프리뷰 — 네온 강 + 통나무 + 개구리
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) / 1000;
    var bg = c2.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#070b1a');
    bg.addColorStop(0.42, '#0a1830');
    bg.addColorStop(1, '#0b1020');
    c2.fillStyle = bg;
    c2.fillRect(0, 0, w, h);

    /* 물결 */
    for (var i = 0; i < 2; i++) {
      var y = h * (0.16 + i * 0.16);
      c2.strokeStyle = hexA(C.cyan, 0.20);
      c2.lineWidth = 1.2;
      c2.beginPath();
      for (var x = 0; x <= w; x += 6) {
        var yy = y + Math.sin(x * 0.05 + t * 2 + i * 2) * 3;
        if (x === 0) { c2.moveTo(x, yy); } else { c2.lineTo(x, yy); }
      }
      c2.stroke();
    }
    /* 통나무 2개 */
    for (var k = 0; k < 2; k++) {
      var lx = ((t * (34 + k * 16) + k * 90) % (w + 70)) - 40;
      var ly = h * (0.2 + k * 0.17);
      c2.fillStyle = hexA(C.green, 0.35);
      rr(c2, lx, ly - 5, 46, 11, 5.5);
      c2.fill();
      c2.strokeStyle = hexA(C.green, 0.8);
      c2.lineWidth = 1;
      rr(c2, lx, ly - 5, 46, 11, 5.5);
      c2.stroke();
    }
    /* 도로 */
    c2.fillStyle = 'rgba(10,14,28,0.92)';
    c2.fillRect(0, h * 0.56, w, h * 0.24);
    c2.strokeStyle = 'rgba(255,212,92,0.30)';
    c2.setLineDash([8, 8]);
    c2.lineWidth = 1.4;
    c2.beginPath();
    c2.moveTo(0, h * 0.68);
    c2.lineTo(w, h * 0.68);
    c2.stroke();
    c2.setLineDash([]);
    /* 자동차 */
    for (var c2i = 0; c2i < 2; c2i++) {
      var cx = ((t * (70 + c2i * 40) + c2i * 120) % (w + 60)) - 30;
      var cy = h * (0.6 + c2i * 0.12);
      c2.fillStyle = c2i ? hexA(C.pink, 0.85) : hexA(C.gold, 0.85);
      rr(c2, cx, cy, 30, 12, 4);
      c2.fill();
    }
    /* 개구리 */
    var fx = w * 0.5 + Math.sin(t * 1.6) * w * 0.18;
    var fy = h * 0.9 + Math.sin(t * 3.2) * 3;
    c2.save();
    c2.shadowColor = C.green;
    c2.shadowBlur = 12;
    c2.fillStyle = C.green;
    c2.beginPath();
    c2.ellipse(fx, fy, 10, 8, 0, 0, TAU);
    c2.fill();
    c2.restore();
    c2.fillStyle = '#04120c';
    c2.beginPath();
    c2.arc(fx - 4, fy - 3, 1.7, 0, TAU);
    c2.arc(fx + 4, fy - 3, 1.7, 0, TAU);
    c2.fill();
  }

  /* ==========================================================================
   * 3. create() — 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.nfr-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nfr-host [hidden]{display:none !important;}',
      '.nfr-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nfr-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(109,255,171,0.15),rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));}',
      '.nfr-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef6ff;',
      'background:linear-gradient(165deg,rgba(12,26,32,0.97),rgba(6,10,20,0.99));',
      'border:1.5px solid rgba(109,255,171,0.38);box-shadow:0 0 38px rgba(109,255,171,0.12),0 0 74px rgba(52,230,255,0.10);}',
      '.nfr-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(109,255,171,0.85));}',
      '.nfr-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#6dffab,#34e6ff,#ffd45c);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nfr-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#9fe8c4;opacity:0.9;}',
      '.nfr-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#cfeee0;}',
      '.nfr-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#aecddb;}',
      '.nfr-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.nfr-rules b{color:#ffd45c;font-weight:700;flex:0 0 46px;}',
      '.nfr-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#03150e;cursor:pointer;',
      'background:linear-gradient(90deg,#6dffab,#34e6ff 60%,#ffd45c);box-shadow:0 6px 24px rgba(109,255,171,0.24);}',
      '.nfr-btn:active{transform:scale(0.965);}',
      '.nfr-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(109,255,171,0.36);',
      'background:rgba(109,255,171,0.08);color:#cfffe8;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nfr-btn2:active{transform:scale(0.97);}',
      '.nfr-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#7f9fb3;}',
      '.nfr-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nfr-stat{padding:9px 6px;border-radius:12px;background:rgba(109,255,171,0.07);border:1px solid rgba(109,255,171,0.2);}',
      '.nfr-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#8fd7bb;}',
      '.nfr-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef6ff;font-variant-numeric:tabular-nums;}',
      '.nfr-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#cfffe8;}',
      '.nfr-over-title.hot{background:linear-gradient(90deg,#6dffab,#34e6ff,#ffd45c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nfr-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#e8fff4;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(109,255,171,0.42);}',
      '.nfr-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nfr-veil{padding:6px;}',
      '.nfr-card{padding:10px 14px 9px;border-radius:16px;}',
      '.nfr-ico{font-size:26px;}',
      '.nfr-title{font-size:18px;}',
      '.nfr-sub{font-size:8px;letter-spacing:1.5px;}',
      '.nfr-desc{display:none;}',
      '.nfr-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.nfr-rules li{margin-bottom:0;}',
      '.nfr-rules b{flex:0 0 40px;}',
      '.nfr-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nfr-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nfr-note{display:none;}',
      '.nfr-stats{gap:5px;margin-top:8px;}',
      '.nfr-stat{padding:5px 4px;}',
      '.nfr-stat span{font-size:8.5px;}',
      '.nfr-stat strong{font-size:15px;}',
      '.nfr-over-title{font-size:18px;}',
      '.nfr-scoreline{margin-top:4px;font-size:19px;}',
      '.nfr-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nfr-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nfr-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nfr-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nfr-veil');
    var startCard = el('div', 'nfr-card');
    startCard.appendChild(el('div', 'nfr-ico', '\uD83D\uDC38'));
    startCard.appendChild(el('div', 'nfr-title', '네온 사이버 프로거'));
    startCard.appendChild(el('div', 'nfr-sub', 'HYPER CROSSING · CYBER FROGGER'));
    startCard.appendChild(el('div', 'nfr-desc',
      '플라즈마 강과 사이버 고속도로를 건너 상단 5개의 도킹 베이를 모두 채우세요. ' +
      '통나무에 올라타면 함께 흘러가고, 차에 부딪히거나 물에 빠지면 하트가 줄어듭니다.'));
    var rules = el('ul', 'nfr-rules');
    [
      ['조작', '스와이프 · D-패드 · 방향키'],
      ['강', '통나무 타고 이동 · 거북이 잠수 조심'],
      ['도로', '호버카 · 바이크 · 트럭 회피'],
      ['피버', '무피격 도킹 3연속 → 8초'],
      ['보너스', '💎 젬 · 전진 콤보 · 베이 보너스']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nfr-btn', '\u25B6 하이퍼 횡단 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nfr-note', '8개 스테이지 · 하트 3개 · 베이 5곳'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nfr-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nfr-card');
    pauseCard.appendChild(el('div', 'nfr-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nfr-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nfr-desc', '차들이 잠시 멈춰 있어요. 준비되면 다시 건너갑니다.'));
    var resumeBtn = el('button', 'nfr-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nfr-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nfr-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 스테이지 클리어 ---------------- */
    var clearVeil = el('div', 'nfr-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'nfr-card');
    clearCard.appendChild(el('div', 'nfr-ico', '\uD83D\uDEF8'));
    var clearTitle = el('div', 'nfr-over-title hot', 'CROSSING CLEAR');
    clearCard.appendChild(clearTitle);
    clearCard.appendChild(el('div', 'nfr-sub', 'NEON CYBER FROGGER · NEXT SECTOR'));
    var clearLine = el('div', 'nfr-scoreline', '+0');
    clearCard.appendChild(clearLine);
    var clearStats = el('div', 'nfr-stats');
    var clearRefs = {};
    [['SCORE', 'score'], ['STAGE', 'stage'], ['HEARTS', 'hearts'], ['MAX COMBO', 'combo']].forEach(function (d) {
      var st = el('div', 'nfr-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      clearStats.appendChild(st);
      clearRefs[d[1]] = v;
    });
    clearCard.appendChild(clearStats);
    var clearNextBtn = el('button', 'nfr-btn', '\u25B6 다음 섹터');
    clearNextBtn.type = 'button';
    clearCard.appendChild(clearNextBtn);
    var clearEndBtn = el('button', 'nfr-btn2', '\uD83C\uDFC1 여기서 마치기');
    clearEndBtn.type = 'button';
    clearCard.appendChild(clearEndBtn);
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 3-5. 결과 화면 ---------------- */
    var overVeil = el('div', 'nfr-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nfr-card gm-result-card');
    overCard.appendChild(el('div', 'nfr-ico', '\uD83D\uDC38'));
    var overTitle = el('div', 'nfr-over-title', 'CROSSING RUN');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nfr-sub', 'NEON CYBER FROGGER · HYPER CROSSING'));
    var overScoreLine = el('div', 'nfr-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nfr-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['DOCKS', 'docks']].forEach(function (d) {
      var st = el('div', 'nfr-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nfr-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nfr-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nfr-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-6. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';            /* ready | play | clear | over */

    var stage = 1;
    var score = 0;
    var bestScore = 0;
    var hearts = MAX_HEARTS;
    var docksTotal = 0;
    var bays = [false, false, false, false, false];
    var dockStreak = 0;
    var maxCombo = 0;
    var maxMult = 1;
    var combo = 0;
    var comboT = 0;

    var feverT = 0;
    var feverFlash = 0;
    var shield = 0;

    var crossT = 0;
    var crossMax = 22;

    var lanes = [];
    var gems = [];
    var player = null;
    var trail = [];
    var fxParts = [];
    var fxRings = [];
    var fxTexts = [];
    var banners = [];

    var shakeT = 0, shakeDur = 0.3, shakeMag = 0;
    var flashT = 0, flashDur = 0.3, flashA = 0, flashCol = '109,255,171';
    var waterT = 0;

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60, fpsFrames = 0, fpsAcc = 0;
    var lastReported = -1, reportT = 0, pendingScore = -1;
    var backdrop = null;

    var padRects = {};
    var swipe = null;

    var BAY_SLOTS = [60, 140, 220, 300, 380];

    /* ---------------- 3-7. 레이아웃 ---------------- */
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
      computePads();
    }

    function computePads() {
      var cx = VW / 2;
      var w = 54, h = 44;
      padRects.up = { x: cx - w / 2, y: PAD_Y, w: w, h: h };
      padRects.left = { x: cx - w / 2 - 62, y: PAD_Y + 50, w: w, h: h };
      padRects.right = { x: cx + w / 2 + 8, y: PAD_Y + 50, w: w, h: h };
      padRects.down = { x: cx - w / 2, y: PAD_Y + 100, w: w, h: h };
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

    function rowCenter(row) {
      if (row <= 0) { return BAY_Y + ROW_H / 2; }
      if (row <= 5) { return RIVER_Y + (row - 1) * ROW_H + ROW_H / 2; }
      if (row === 6) { return MEDIAN_Y + 14; }
      if (row <= 10) { return ROAD_Y + (row - 7) * ROW_H + ROW_H / 2; }
      return BANK_Y + 52;
    }
    function laneYForRow(row) {
      if (row <= 5) { return RIVER_Y + (row - 1) * ROW_H; }
      return ROAD_Y + (row - 7) * ROW_H;
    }

    /* ---------------- 3-8. 무대 구성 ---------------- */
    var LANE_SPECS = [
      { kind: 'river', type: 'log',    dir: 1,  speed: 52,  len: 3 },
      { kind: 'river', type: 'turtle', dir: -1, speed: 62,  len: 3 },
      { kind: 'river', type: 'log',    dir: 1,  speed: 74,  len: 2 },
      { kind: 'river', type: 'turtle', dir: -1, speed: 48,  len: 3 },
      { kind: 'river', type: 'log',    dir: 1,  speed: 88,  len: 3 },
      { kind: 'road',  type: 'car',    dir: -1, speed: 108, len: 2 },
      { kind: 'road',  type: 'truck',  dir: 1,  speed: 66,  len: 3 },
      { kind: 'road',  type: 'bike',   dir: -1, speed: 132, len: 1 },
      { kind: 'road',  type: 'car',    dir: 1,  speed: 116, len: 2 }
    ];

    function buildStage() {
      var scaleSpeed = 1 + (stage - 1) * 0.13;
      lanes = [];
      for (var i = 0; i < LANE_SPECS.length; i++) {
        var sp = LANE_SPECS[i];
        var lane = {
          kind: sp.kind, type: sp.type, dir: sp.dir,
          y: (sp.kind === 'river') ? RIVER_Y + i * ROW_H : ROAD_Y + (i - 5) * ROW_H,
          h: ROW_H,
          speed: sp.speed * scaleSpeed,
          len: sp.len,
          items: [],
          gapMin: sp.kind === 'river' ? 74 : 96,
          gapMax: sp.kind === 'river' ? 132 : 190
        };
        if (sp.kind === 'road') { lane.gapMax = Math.max(120, 200 - stage * 10); lane.gapMin = Math.max(70, 104 - stage * 5); }
        spawnLane(lane, i);
        lanes.push(lane);
      }
      /* 젬 레인 */
      gems = [];
      for (var g = 0; g < 3; g++) { spawnGem(); }
      crossMax = Math.max(13, 22 - (stage - 1) * 1.1);
      crossT = crossMax;
    }

    function itemWidth(lane) {
      if (lane.type === 'log') { return lane.len * COLW * 0.9; }
      if (lane.type === 'turtle') { return (lane.len * COLW) - 6; }
      if (lane.type === 'truck') { return 96; }
      if (lane.type === 'bike') { return 26; }
      return 56;
    }

    function spawnLane(lane, idx) {
      var w = itemWidth(lane);
      var x = -w + rand(0, 120);
      var guard = 0;
      while (x < VW + 130 && guard < 20) {
        var it = {
          x: x, w: w, type: lane.type,
          surf: 1, diveT: rand(0, 3.4), phase: rand(0, TAU),
          col: (lane.type === 'car') ? (idx % 2 ? C.pink : C.gold) : null
        };
        if (lane.type === 'turtle') { it.diveT = rand(0, 4.2); }
        lane.items.push(it);
        x += w + rand(lane.gapMin, lane.gapMax);
        guard++;
      }
    }

    function spawnGem() {
      var row = randi(1, 10);
      var lane = null;
      if (row <= 5) { lane = lanes[row - 1]; }
      else { lane = lanes[row - 2]; }
      if (!lane) { return; }
      gems.push({
        row: row,
        x: rand(30, VW - 30),
        vx: lane.kind === 'river' ? lane.speed * lane.dir : lane.speed * lane.dir * 0.55,
        y: rowCenter(row) + rand(-8, 8),
        t: rand(0, TAU),
        got: false,
        life: 18
      });
    }

    /* ---------------- 3-9. 점수 · 연출 헬퍼 ---------------- */
    function flushScore() {
      if (typeof A.setBest !== 'function') { return; }
      if (pendingScore < 0 || pendingScore === lastReported || reportT > 0) { return; }
      var v = pendingScore;
      lastReported = v;
      reportT = 0.4;
      try { A.setBest(v); } catch (e) { }
    }
    function reportScore(force) {
      var v = Math.round(score);
      if (v > pendingScore) { pendingScore = v; }
      if (force) { pendingScore = v; lastReported = -1; reportT = 0; flushScore(); return; }
      flushScore();
    }

    function shake(dur, mag) { shakeDur = dur; shakeT = dur; shakeMag = mag; }
    function flash(col, a, dur) { flashCol = col; flashA = a; flashDur = dur; flashT = dur; }
    function addText(x, y, txt, col, size, life) {
      fxTexts.push({ x: x, y: y, txt: txt, col: col || C.gold, size: size || 17, t: 0, dur: life || 0.9, vy: -50 });
      if (fxTexts.length > 22) { fxTexts.shift(); }
    }
    function addBanner(txt, sub, col, life) {
      banners.push({ txt: txt, sub: sub || '', col: col || C.green, t: 0, dur: life || 1.7 });
      if (banners.length > 3) { banners.shift(); }
    }
    function burst(x, y, col, n, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        var v = spd * (0.3 + Math.random() * 0.9);
        fxParts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
          life: 0.35 + Math.random() * 0.5, t: 0, col: col, size: rand(1.4, 2.9), grav: 300
        });
      }
      if (fxParts.length > 320) { fxParts.splice(0, fxParts.length - 320); }
    }
    function addRing(x, y, col, r0, r1, dur) {
      fxRings.push({ x: x, y: y, col: col, r0: r0, r1: r1, t: 0, dur: dur || 0.5 });
      if (fxRings.length > 18) { fxRings.shift(); }
    }

    function comboMult() {
      return 1 + Math.min(4, Math.floor(combo / 3)) * 0.25;
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverFlash = 1;
      shield = Math.max(shield, 1);
      addBanner('\u26A1 TURBO HOP FEVER', '8초 · 점수 2배 · 무적 실드 1회', C.gold, 2.0);
      SFX.fever();
      flash('255,212,92', 0.18, 0.5);
      shake(0.3, 6);
      addRing(player.x, player.y, C.gold, 8, 260, 0.75);
    }

    /* ---------------- 3-10. 플레이어 ---------------- */
    function resetPlayer() {
      player = {
        x: VW / 2, y: BANK_Y + 52, row: 11,
        hopT: 0, hopDur: 0.15, hx0: VW / 2, hy0: BANK_Y + 52, hx1: VW / 2, hy1: BANK_Y + 52,
        hopping: false, dir: 'up', facing: 1,
        onLog: null, grace: 0, invT: 0, alive: true, squash: 0, sink: 0
      };
      crossT = crossMax;
    }

    function hop(dir) {
      if (!player || phase !== 'play' || paused || over) { return; }
      if (player.hopping) { return; }
      if (player.invT > 0 && player.row === 11 && player.grace <= 0) { /* 무적 중에도 이동 가능 */ }
      var nx = player.x, ny = player.y, nr = player.row;
      if (dir === 'left') { nx -= COLW; player.facing = -1; }
      else if (dir === 'right') { nx += COLW; player.facing = 1; }
      else if (dir === 'up') { nr -= 1; }
      else if (dir === 'down') { nr += 1; }

      if (nr < 0) { nr = 0; }
      if (nr > 11) { nr = 11; }
      if (nx < 16) { nx = 16; }
      if (nx > VW - 16) { nx = VW - 16; }

      if (dir === 'up' || dir === 'down') { ny = rowCenter(nr); }
      else { ny = player.y; }

      player.row = nr;
      player.hx0 = player.x; player.hy0 = player.y;
      player.hx1 = nx; player.hy1 = ny;
      player.hopT = 0;
      player.hopping = true;
      player.dir = dir;
      player.onLog = null;
      SFX.hop(dir === 'up');

      if (dir === 'up') {
        combo++;
        comboT = 3.2;
        if (combo > maxCombo) { maxCombo = combo; }
        if (comboMult() > maxMult) { maxMult = comboMult(); }
        var gain = Math.round(10 * comboMult() * (feverT > 0 ? 2 : 1));
        score += gain;
        reportScore(false);
        if (combo % 5 === 0) { addText(player.x, player.y - 26, 'COMBO \u00D7' + comboMult().toFixed(2), C.cyan, 13, 0.8); }
      } else if (dir === 'down') {
        combo = 0;
      }
    }

    function damage(kind) {
      if (!player || over || phase !== 'play') { return; }
      if (player.invT > 0) { return; }
      if (shield > 0) {
        shield--;
        player.invT = 1.3;
        addBanner('SHIELD', '무적 실드가 충격을 흡수했습니다', C.cyan, 1.2);
        SFX.shield();
        burst(player.x, player.y, C.cyan, 22, 170);
        addRing(player.x, player.y, C.cyan, 10, 70, 0.5);
        return;
      }
      hearts = Math.max(0, hearts - 1);
      dockStreak = 0;
      combo = 0;
      shake(0.28, 8);
      flash('255,84,104', 0.2, 0.4);
      if (kind === 'water') { SFX.splash(); }
      else if (kind === 'car') { SFX.crash(); }
      else { SFX.warn(); }
      burst(player.x, player.y, kind === 'water' ? C.cyan : C.red, 24, 200);
      addRing(player.x, player.y, kind === 'water' ? C.cyan : C.red, 6, 64, 0.5);
      addText(player.x, player.y - 20, kind === 'water' ? 'SPLASH' : (kind === 'car' ? 'CRASH' : 'TIME UP'),
        kind === 'water' ? C.cyan : C.red, 15, 0.9);
      player.invT = 1.5;
      resetPlayer();
      player.invT = 1.5;
      if (hearts <= 0) { endRun('NO HEARTS'); }
    }

    function respawnSoft() {
      if (!player) { return; }
      player.x = VW / 2;
      player.y = BANK_Y + 52;
      player.row = 11;
      player.hopping = false;
      player.onLog = null;
      player.hx1 = player.x; player.hy1 = player.y;
      crossT = crossMax;
      addBanner('도킹 베이로!', '상단 5개 베이 중 하나에 정확히 착지하세요', C.steel, 1.3);
    }

    function dockBay(idx) {
      if (bays[idx]) {
        score += 120 * (feverT > 0 ? 2 : 1);
        reportScore(false);
        addText(player.x, player.y - 18, '+120', C.steel, 13, 0.8);
        SFX.ui();
        respawnSoft();
        return;
      }
      bays[idx] = true;
      docksTotal++;
      dockStreak++;
      var bonus = 500 + docksTotal * 120;
      score += Math.round(bonus * (feverT > 0 ? 2 : 1));
      reportScore(true);
      SFX.dock(docksTotal);
      flash('109,255,171', 0.16, 0.4);
      burst(BAY_SLOTS[idx], BAY_Y + 24, C.green, 30, 200);
      addRing(BAY_SLOTS[idx], BAY_Y + 24, C.green, 8, 80, 0.6);
      addText(BAY_SLOTS[idx], BAY_Y + 8, '+' + fmt(bonus), C.green, 17, 1.0);
      combo = 0;
      if (dockStreak >= DOCK_FEVER && feverT <= 0) {
        startFever();
      }
      var filled = 0;
      for (var i = 0; i < bays.length; i++) { if (bays[i]) { filled++; } }
      if (filled >= 5) { finishStage(); return; }
      addBanner('BAY ' + filled + '/5', (dockStreak >= 2 ? dockStreak + '연속 무피격 도킹!' : '다음 베이로 이동'), C.green, 1.2);
      respawnSoft();
    }

    function collectGem(g) {
      if (g.got) { return; }
      g.got = true;
      var gain = Math.round(250 * (feverT > 0 ? 2 : 1));
      score += gain;
      reportScore(false);
      SFX.gem();
      burst(g.x, g.y, C.gold, 16, 150);
      addText(g.x, g.y - 12, '+' + fmt(gain), C.gold, 15, 0.9);
      addRing(g.x, g.y, C.gold, 4, 40, 0.45);
    }

    /* ---------------- 3-11. 업데이트 ---------------- */
    function platformUnder(px, py) {
      /* 현재 행의 통나무/거북이 중 px 를 지지하는 것 */
      var row = player.row;
      if (row < 1 || row > 5) { return null; }
      var lane = lanes[row - 1];
      for (var i = 0; i < lane.items.length; i++) {
        var it = lane.items[i];
        if (px >= it.x - 4 && px <= it.x + it.w + 4) {
          if (it.type === 'turtle' && it.surf <= 0) { continue; }
          return it;
        }
      }
      return null;
    }

    function updateLanes(dt) {
      for (var i = 0; i < lanes.length; i++) {
        var lane = lanes[i];
        var vx = lane.speed * lane.dir;
        for (var k = 0; k < lane.items.length; k++) {
          var it = lane.items[k];
          it.x += vx * dt;
          if (lane.type === 'turtle') {
            it.diveT += dt;
            var cyc = 4.6 + (stage - 1) * 0.18;
            var p = it.diveT % cyc;
            if (p < cyc * 0.58) { it.surf = 1; it.sink = 0; }
            else if (p < cyc * 0.74) { it.surf = 1; it.sink = Math.min(1, (p - cyc * 0.58) / (cyc * 0.16)); }
            else { it.surf = 0; it.sink = 1; }
          }
        }
        /* 랩어라운드 */
        for (var n = lane.items.length - 1; n >= 0; n--) {
          var it2 = lane.items[n];
          if (lane.dir > 0 && it2.x > VW + 60) {
            var minX = VW + 60;
            for (var m = 0; m < lane.items.length; m++) { minX = Math.min(minX, lane.items[m].x); }
            it2.x = minX - it2.w - rand(lane.gapMin, lane.gapMax);
          } else if (lane.dir < 0 && it2.x + it2.w < -60) {
            var maxX = -60;
            for (var m2 = 0; m2 < lane.items.length; m2++) { maxX = Math.max(maxX, lane.items[m2].x + lane.items[m2].w); }
            it2.x = maxX + rand(lane.gapMin, lane.gapMax);
          }
        }
      }
      /* 젬 */
      for (var g = gems.length - 1; g >= 0; g--) {
        var gm = gems[g];
        gm.t += dt;
        gm.life -= dt;
        gm.x += gm.vx * dt;
        if (gm.x < -20) { gm.x = VW + 20; }
        if (gm.x > VW + 20) { gm.x = -20; }
        if (gm.life <= 0) { gems.splice(g, 1); continue; }
        if (gm.got) { gems.splice(g, 1); continue; }
      }
      if (gems.length < 3 && Math.random() < dt * 0.5) { spawnGem(); }
    }

    function updatePlayer(dt) {
      if (!player) { return; }
      if (player.invT > 0) { player.invT -= dt; }
      if (player.grace > 0) { player.grace -= dt; }

      if (player.hopping) {
        player.hopT += dt;
        var k = clamp(player.hopT / player.hopDur, 0, 1);
        var e = easeInOutSine(k);
        player.x = lerp(player.hx0, player.hx1, e);
        player.y = lerp(player.hy0, player.hy1, e) - Math.sin(k * Math.PI) * 10;
        player.squash = Math.sin(k * Math.PI);
        if (k >= 1) {
          player.hopping = false;
          player.x = player.hx1;
          player.y = player.hy1;
          player.squash = 0;
          onLand();
        }
        return;
      }

      player.squash *= 0.86;

      if (player.row >= 1 && player.row <= 5) {
        var lane = lanes[player.row - 1];
        var plat = platformUnder(player.x, player.y);
        if (plat) {
          player.onLog = plat;
          player.x += lane.speed * lane.dir * dt;
          if (player.x < 2 || player.x > VW - 2) {
            addText(player.x < VW / 2 ? 20 : VW - 20, player.y - 20, 'SWEPT', C.red, 15, 1.0);
            damage('water');
            return;
          }
          player.grace = 0.22;
        } else {
          player.onLog = null;
          player.grace -= dt;
          if (player.grace <= 0) { damage('water'); return; }
        }
        /* 젬 수집 (강) */
        checkGems();
      } else if (player.row >= 7 && player.row <= 10) {
        var roadLane = lanes[player.row - 2];
        for (var i = 0; i < roadLane.items.length; i++) {
          var it = roadLane.items[i];
          if (player.x + PLAYER_W * 0.34 > it.x && player.x - PLAYER_W * 0.34 < it.x + it.w) {
            damage('car');
            return;
          }
        }
        checkGems();
      } else if (player.row === 0) {
        /* 베이 착지 */
        var hit = -1;
        for (var b = 0; b < BAY_SLOTS.length; b++) {
          if (Math.abs(player.x - BAY_SLOTS[b]) <= 30) { hit = b; break; }
        }
        if (hit >= 0) { dockBay(hit); }
        else { respawnSoft(); }
      } else if (player.row === 6) {
        checkGems();
      }
    }

    function checkGems() {
      for (var i = 0; i < gems.length; i++) {
        var g = gems[i];
        if (g.got) { continue; }
        if (g.row !== player.row) { continue; }
        if (Math.abs(g.x - player.x) < 24 && Math.abs(g.y - player.y) < 26) { collectGem(g); }
      }
    }

    function onLand() {
      addRing(player.x, player.y + 10, hexA(C.green, 0.9), 4, 26, 0.4);
      SFX.land();
      if (player.row >= 1 && player.row <= 5) {
        var plat = platformUnder(player.x, player.y);
        if (!plat) { player.grace = 0.2; }
        else { player.grace = 0.22; }
      } else if (player.row >= 7 && player.row <= 10) {
        /* 착지 즉시 충돌 판정 */
        var roadLane = lanes[player.row - 2];
        for (var i = 0; i < roadLane.items.length; i++) {
          var it = roadLane.items[i];
          if (player.x + PLAYER_W * 0.34 > it.x && player.x - PLAYER_W * 0.34 < it.x + it.w) {
            damage('car');
            return;
          }
        }
      }
    }

    function finishStage() {
      phase = 'clear';
      var bonus = 1200 + hearts * 200;
      score += bonus;
      reportScore(true);
      SFX.clear();
      flash('200,255,220', 0.24, 0.6);
      shake(0.3, 6);
      for (var i = 0; i < 60; i++) {
        burst(rand(40, VW - 40), rand(BAY_Y, BANK_Y), [C.green, C.cyan, C.gold][i % 3], 1, 120);
      }
      setTimeout(function () {
        if (destroyed || phase !== 'clear') { return; }
        showClearCard(bonus);
      }, 900);
    }

    function showClearCard(bonus) {
      clearTitle.textContent = 'SECTOR CLEAR';
      clearLine.textContent = '+' + fmt(bonus);
      clearRefs.score.textContent = fmt(score);
      clearRefs.stage.textContent = stage + '/' + MAX_STAGE;
      clearRefs.hearts.textContent = hearts + '/' + MAX_HEARTS;
      clearRefs.combo.textContent = 'x' + maxMult.toFixed(2);
      clearNextBtn.textContent = (stage >= MAX_STAGE) ? '\u25B6 마지막 정산' : '\u25B6 다음 섹터';
      clearVeil.hidden = false;
    }

    function nextStage() {
      clearVeil.hidden = true;
      if (stage >= MAX_STAGE) { endRun('ALL CLEAR'); return; }
      stage++;
      bays = [false, false, false, false, false];
      dockStreak = 0;
      buildStage();
      resetPlayer();
      phase = 'play';
      addBanner('STAGE ' + stage, '속도 +' + Math.round((stage - 1) * 13) + '% · 새 장애물 패턴', C.cyan, 1.8);
      lastTs = 0;
    }

    function endRun(reason) {
      if (over) { return; }
      over = true;
      phase = 'over';
      pauseVeil.hidden = true;
      clearVeil.hidden = true;
      reportScore(true);
      SFX.over();
      shake(0.4, 8);
      flash('255,84,104', 0.18, 0.5);
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 8 + Math.round(score / 1400) + docksTotal * 2);
        try { A.addCoins(coins, '네온 사이버 프로거'); } catch (e) { }
      }
      var t = 'CROSSING RUN';
      if (reason === 'ALL CLEAR') { t = 'HYPER FROG MASTER'; }
      else if (score >= 24000) { t = 'NEON LANE LEGEND'; }
      else if (score >= 11000) { t = 'TURBO HOPPER'; }
      overTitle.textContent = t;
      overTitle.className = 'nfr-over-title' + (score >= 11000 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.stage.textContent = stage + '/' + MAX_STAGE;
      overRefs.docks.textContent = docksTotal + '곳';
      overNote.textContent = (reason === 'ALL CLEAR' ? '8개 섹터 전부 돌파!' :
        (reason === 'NO HEARTS' ? '하트를 모두 잃었습니다' : '여기서 마치기')) +
        ' · 최고 콤보 \u00D7' + maxMult.toFixed(2) + ' · 최대 연속 전진 ' + maxCombo +
        (isBest ? ' · NEW BEST!' : '');
      overVeil.hidden = false;
    }

    function setPaused(v) {
      var nextV = !!v;
      if (paused === nextV) { return; }
      if (nextV && phase !== 'play') { return; }
      paused = nextV;
      pauseVeil.hidden = !nextV;
      swipe = null;
      if (!nextV) { lastTs = 0; }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', nextV ? 'true' : 'false'); }
      } catch (e) { }
    }

    function resetRun() {
      score = 0;
      bestScore = typeof A.best === 'number' ? A.best : 0;
      hearts = MAX_HEARTS;
      docksTotal = 0;
      bays = [false, false, false, false, false];
      dockStreak = 0;
      maxCombo = 0;
      maxMult = 1;
      combo = 0;
      comboT = 0;
      feverT = 0;
      shield = 0;
      stage = 1;
      over = false;
      paused = false;
      phase = 'ready';
      started = false;
      lastReported = -1;
      reportT = 0;
      pendingScore = -1;
      trail = [];
      fxParts.length = 0; fxRings.length = 0; fxTexts.length = 0; banners.length = 0;
      shakeT = 0; flashT = 0;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      clearVeil.hidden = true;
      buildStage();
      resetPlayer();
    }

    function startRun() {
      resetRun();
      started = true;
      startVeil.hidden = true;
      phase = 'play';
      SFX.unlock();
      addBanner('STAGE 1', '5개 도킹 베이를 모두 채우세요', C.green, 1.8);
      lastTs = 0;
    }

    /* ---------------- 3-12. 배경 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#060a18');
      bg.addColorStop(0.3, '#0a1430');
      bg.addColorStop(0.55, '#07101f');
      bg.addColorStop(1, '#05070f');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      /* 원경 네온 스카이라인 */
      for (var i = 0; i < 22; i++) {
        var bw = 18 + ((i * 37) % 26);
        var bh = 26 + ((i * 53) % 70);
        var bx = (i * 47) % (VW + 40) - 20;
        g.fillStyle = 'rgba(20,40,70,' + (0.5 + ((i * 13) % 30) / 100).toFixed(2) + ')';
        g.fillRect(bx, BAY_Y - bh, bw, bh);
        g.fillStyle = 'rgba(52,230,255,' + (0.10 + ((i * 7) % 16) / 100).toFixed(2) + ')';
        for (var wy = BAY_Y - bh + 6; wy < BAY_Y - 6; wy += 9) {
          for (var wx = bx + 4; wx < bx + bw - 4; wx += 8) {
            if ((wx + wy + i) % 3 === 0) { g.fillRect(wx, wy, 3, 3); }
          }
        }
      }

      /* 강 */
      var wg = g.createLinearGradient(0, RIVER_Y, 0, RIVER_Y + ROW_H * 5);
      wg.addColorStop(0, '#081a3e');
      wg.addColorStop(0.5, '#0a2450');
      wg.addColorStop(1, '#071430');
      g.fillStyle = wg;
      g.fillRect(0, RIVER_Y, VW, ROW_H * 5);
      for (var r = 0; r <= 5; r++) {
        g.strokeStyle = 'rgba(52,230,255,0.10)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, RIVER_Y + r * ROW_H + 0.5);
        g.lineTo(VW, RIVER_Y + r * ROW_H + 0.5);
        g.stroke();
      }

      /* 중앙 분리대 */
      g.fillStyle = '#0c1424';
      g.fillRect(0, MEDIAN_Y, VW, 28);
      g.strokeStyle = 'rgba(255,212,92,0.35)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(0, MEDIAN_Y + 1);
      g.lineTo(VW, MEDIAN_Y + 1);
      g.moveTo(0, MEDIAN_Y + 27);
      g.lineTo(VW, MEDIAN_Y + 27);
      g.stroke();

      /* 도로 */
      var rg = g.createLinearGradient(0, ROAD_Y, 0, ROAD_Y + ROW_H * 4);
      rg.addColorStop(0, '#0e1222');
      rg.addColorStop(0.5, '#141a2e');
      rg.addColorStop(1, '#0a0e1c');
      g.fillStyle = rg;
      g.fillRect(0, ROAD_Y, VW, ROW_H * 4);
      for (var r2 = 0; r2 <= 4; r2++) {
        g.strokeStyle = 'rgba(200,220,255,0.10)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, ROAD_Y + r2 * ROW_H + 0.5);
        g.lineTo(VW, ROAD_Y + r2 * ROW_H + 0.5);
        g.stroke();
      }
      /* 차선 점선 */
      g.strokeStyle = 'rgba(255,212,92,0.22)';
      g.setLineDash([14, 16]);
      g.lineWidth = 2;
      for (var r3 = 1; r3 < 4; r3++) {
        g.beginPath();
        g.moveTo(0, ROAD_Y + r3 * ROW_H);
        g.lineTo(VW, ROAD_Y + r3 * ROW_H);
        g.stroke();
      }
      g.setLineDash([]);

      /* 시작 잔디 */
      var bg2 = g.createLinearGradient(0, BANK_Y, 0, BANK_Y + 72);
      bg2.addColorStop(0, '#0a1a1a');
      bg2.addColorStop(1, '#0d2420');
      g.fillStyle = bg2;
      g.fillRect(0, BANK_Y, VW, 72);
      g.strokeStyle = 'rgba(109,255,171,0.28)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, BANK_Y + 1);
      g.lineTo(VW, BANK_Y + 1);
      g.stroke();

      return cvs;
    }

    /* ---------------- 3-13. 그리기 ---------------- */
    function drawBayRow() {
      /* 배경 */
      ctx.save();
      var g = ctx.createLinearGradient(0, BAY_Y - 8, 0, BAY_Y + ROW_H);
      g.addColorStop(0, 'rgba(6,12,26,0)');
      g.addColorStop(1, 'rgba(6,26,26,0.9)');
      ctx.fillStyle = g;
      ctx.fillRect(0, BAY_Y - 8, VW, ROW_H + 8);
      ctx.restore();

      for (var i = 0; i < BAY_SLOTS.length; i++) {
        var cx = BAY_SLOTS[i];
        var w = 64, h = 46;
        var x = cx - w / 2, y = BAY_Y + 2;
        var on = bays[i];
        ctx.save();
        if (on) {
          ctx.shadowColor = C.green;
          ctx.shadowBlur = 14;
        }
        ctx.fillStyle = on ? 'rgba(109,255,171,0.20)' : 'rgba(12,20,40,0.9)';
        rr(ctx, x, y, w, h, 10);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = on ? hexA(C.green, 0.9) : 'rgba(90,104,140,0.5)';
        ctx.lineWidth = on ? 2 : 1.4;
        rr(ctx, x, y, w, h, 10);
        ctx.stroke();

        /* 아치 장식 */
        ctx.strokeStyle = on ? hexA(C.green, 0.35) : 'rgba(52,230,255,0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, y + h - 4, w * 0.35, Math.PI, 0);
        ctx.stroke();

        if (on) {
          /* 잡힌 개구리 아이콘 */
          ctx.save();
          ctx.fillStyle = C.green;
          ctx.beginPath();
          ctx.ellipse(cx, y + h * 0.58, 12, 9, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#062018';
          ctx.beginPath();
          ctx.arc(cx - 4.5, y + h * 0.5, 2, 0, TAU);
          ctx.arc(cx + 4.5, y + h * 0.5, 2, 0, TAU);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(124,139,176,0.6)';
          ctx.font = '700 10px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('BAY ' + (i + 1), cx, y + h / 2);
        }
      }
    }

    function drawWater() {
      ctx.save();
      var base = ctx.createLinearGradient(0, RIVER_Y, 0, RIVER_Y + ROW_H * 5);
      base.addColorStop(0, 'rgba(10,32,74,0.55)');
      base.addColorStop(0.5, 'rgba(12,44,96,0.5)');
      base.addColorStop(1, 'rgba(8,24,54,0.55)');
      ctx.fillStyle = base;
      ctx.fillRect(0, RIVER_Y, VW, ROW_H * 5);

      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 5; i++) {
        var y0 = RIVER_Y + i * ROW_H;
        for (var k = 0; k < 2; k++) {
          ctx.strokeStyle = hexA(C.cyan, 0.07 + k * 0.03);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          for (var x = 0; x <= VW; x += 8) {
            var yy = y0 + 16 + k * 16 + Math.sin(x * 0.045 + waterT * 1.6 + i * 1.4 + k) * 3.4;
            if (x === 0) { ctx.moveTo(x, yy); } else { ctx.lineTo(x, yy); }
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawLog(it, y) {
      var h = 38;
      var yy = y + (ROW_H - h) / 2;
      ctx.save();
      ctx.shadowColor = hexA(C.green, 0.7);
      ctx.shadowBlur = 12;
      var g = ctx.createLinearGradient(0, yy, 0, yy + h);
      g.addColorStop(0, 'rgba(109,255,171,0.42)');
      g.addColorStop(0.5, 'rgba(40,190,140,0.30)');
      g.addColorStop(1, 'rgba(16,80,70,0.42)');
      ctx.fillStyle = g;
      rr(ctx, it.x, yy, it.w, h, 12);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = hexA(C.green, 0.85);
      ctx.lineWidth = 1.6;
      rr(ctx, it.x, yy, it.w, h, 12);
      ctx.stroke();
      /* 에너지 결 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 4; i++) {
        var lx = it.x + 8 + ((waterT * 20 + i * (it.w / 4)) % (it.w - 12));
        ctx.fillStyle = hexA(C.green, 0.35);
        ctx.fillRect(lx, yy + 8, 2, h - 16);
      }
      ctx.restore();
      /* 양 끝 발광 */
      ctx.fillStyle = hexA(C.cyanSoft, 0.55);
      ctx.beginPath();
      ctx.arc(it.x + 5, yy + h / 2, 3, 0, TAU);
      ctx.arc(it.x + it.w - 5, yy + h / 2, 3, 0, TAU);
      ctx.fill();
    }

    function drawTurtle(it, y) {
      var n = 3;
      var pad = (it.w - (n - 1) * 6) / n;
      var sink = it.sink || 0;
      for (var i = 0; i < n; i++) {
        var cx = it.x + i * (pad + 6) + pad / 2;
        var cy = y + ROW_H / 2 + sink * 10;
        var sc = 1 - sink * 0.42;
        ctx.save();
        ctx.globalAlpha = it.surf > 0 ? (1 - sink * 0.35) : 0.32;
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        ctx.beginPath();
        for (var k = 0; k < 6; k++) {
          var a = Math.PI / 6 + k * Math.PI / 3;
          var px = Math.cos(a) * 17, py = Math.sin(a) * 13;
          if (k === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
        }
        ctx.closePath();
        var g = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
        g.addColorStop(0, 'rgba(140,255,220,0.55)');
        g.addColorStop(1, 'rgba(20,120,110,0.35)');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = hexA(C.green, 0.75);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = hexA(C.cyanSoft, 0.7);
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, TAU);
        ctx.fill();
        ctx.restore();
        if (sink > 0.4) {
          ctx.strokeStyle = hexA(C.cyan, (1 - sink) * 0.5);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, cy - 6, 16 + sink * 8, 0, TAU);
          ctx.stroke();
        }
      }
    }

    function drawVehicle(lane, it, y) {
      var h = 34;
      var yy = y + (ROW_H - h) / 2;
      var col = it.type === 'bike' ? C.violet : (it.type === 'truck' ? C.cyan : (it.col || C.pink));
      ctx.save();
      /* 헤드라이트 콘 */
      ctx.globalCompositeOperation = 'lighter';
      var dirSign = lane.dir > 0 ? 1 : -1;
      var hx = dirSign > 0 ? it.x + it.w : it.x;
      var cone = ctx.createLinearGradient(hx, 0, hx + dirSign * 52, 0);
      cone.addColorStop(0, hexA(col, 0.34));
      cone.addColorStop(0.55, hexA(col, 0.12));
      cone.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(hx, yy + 8);
      ctx.lineTo(hx + dirSign * 52, yy - 6);
      ctx.lineTo(hx + dirSign * 52, yy + h + 6);
      ctx.lineTo(hx, yy + h - 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      /* 본체 */
      ctx.save();
      ctx.shadowColor = hexA(col, 0.8);
      ctx.shadowBlur = 10;
      var g = ctx.createLinearGradient(0, yy, 0, yy + h);
      g.addColorStop(0, hexA(col, 0.95));
      g.addColorStop(0.55, hexA(col, 0.62));
      g.addColorStop(1, hexA(col, 0.35));
      ctx.fillStyle = g;
      rr(ctx, it.x, yy, it.w, h, it.type === 'bike' ? 13 : 8);
      ctx.fill();
      ctx.restore();

      if (it.type === 'bike') {
        ctx.fillStyle = 'rgba(10,10,26,0.8)';
        ctx.beginPath();
        ctx.arc(it.x + it.w / 2, yy + h * 0.42, 5, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = hexA(C.cyanSoft, 0.8);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(it.x + it.w / 2, yy + h * 0.42, 5, 0, TAU);
        ctx.stroke();
      } else if (it.type === 'truck') {
        ctx.fillStyle = 'rgba(8,16,28,0.55)';
        rr(ctx, it.x + 6, yy + 6, it.w - 12, h * 0.34, 3);
        ctx.fill();
        ctx.fillStyle = hexA(C.cyanSoft, 0.75);
        var cabX = lane.dir > 0 ? it.x + it.w - 26 : it.x + 6;
        rr(ctx, cabX, yy + 5, 20, h - 10, 4);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(8,16,28,0.55)';
        rr(ctx, it.x + 8, yy + 6, it.w - 16, h * 0.4, 4);
        ctx.fill();
        ctx.fillStyle = hexA(C.cyanSoft, 0.8);
        rr(ctx, lane.dir > 0 ? it.x + it.w - 12 : it.x + 6, yy + 8, 6, h - 16, 2);
        ctx.fill();
      }
    }

    function drawGem(g) {
      var s = 10 + Math.sin(g.t * 4) * 1.6;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(Math.sin(g.t * 1.6) * 0.25);
      ctx.globalCompositeOperation = 'lighter';
      var halo = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 2.4);
      halo.addColorStop(0, hexA(C.gold, 0.42));
      halo.addColorStop(0.45, hexA(C.gold, 0.16));
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, s * 2.4, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(g.x, g.y);
      var grd = ctx.createLinearGradient(-s, -s, s, s);
      grd.addColorStop(0, '#fff6c8');
      grd.addColorStop(0.5, C.gold);
      grd.addColorStop(1, '#ff9f43');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.78, -s * 0.15);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.78, -s * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    function drawPlayer() {
      if (!player) { return; }
      var blink = player.invT > 0 && (Math.floor(player.invT * 14) % 2 === 0);
      var squash = player.squash;
      var w = PLAYER_W * (1 + squash * 0.16);
      var h = PLAYER_H * (1 - squash * 0.18);
      var x = player.x, y = player.y;

      /* 그림자 */
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(x, y + 13, w * 0.44, 4.5, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 잔상 트레일 */
      if (feverT > 0 || player.hopping) {
        for (var i = 0; i < trail.length; i++) {
          var t = trail[i];
          var k = 1 - t.life / 0.34;
          ctx.save();
          ctx.globalAlpha = clamp(k, 0, 1) * 0.34;
          ctx.fillStyle = feverT > 0 ? C.gold : C.green;
          ctx.beginPath();
          ctx.ellipse(t.x, t.y, w * 0.36, h * 0.3, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }

      if (blink) { return; }

      ctx.save();
      if (player.invT > 0) { ctx.globalAlpha = 0.85; }
      if (feverT > 0) {
        ctx.shadowColor = C.gold;
        ctx.shadowBlur = 18;
      } else {
        ctx.shadowColor = C.green;
        ctx.shadowBlur = 12;
      }
      var body = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
      body.addColorStop(0, '#b9ffd8');
      body.addColorStop(0.45, C.green);
      body.addColorStop(1, '#1f9d6b');
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.52, h * 0.52, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 다리 */
      ctx.fillStyle = '#1aa06e';
      ctx.beginPath();
      ctx.ellipse(x - w * 0.46, y + h * 0.24, 6, 4, -0.5, 0, TAU);
      ctx.ellipse(x + w * 0.46, y + h * 0.24, 6, 4, 0.5, 0, TAU);
      ctx.fill();

      /* 눈 */
      var ey = y - h * 0.42;
      ctx.fillStyle = '#0b3a28';
      ctx.beginPath();
      ctx.arc(x - w * 0.22, ey, 5.6, 0, TAU);
      ctx.arc(x + w * 0.22, ey, 5.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#eafff5';
      ctx.beginPath();
      ctx.arc(x - w * 0.22 + player.facing * 1.2, ey - 1.2, 2.5, 0, TAU);
      ctx.arc(x + w * 0.22 + player.facing * 1.2, ey - 1.2, 2.5, 0, TAU);
      ctx.fill();

      /* 실드 링 */
      if (shield > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = hexA(C.cyan, 0.55 + 0.25 * Math.sin(tGlobal * 6));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 22 + Math.sin(tGlobal * 4) * 2, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawHUD() {
      /* 배경 띠 */
      ctx.save();
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(6,12,26,0.95)');
      g.addColorStop(1, 'rgba(6,12,26,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.restore();

      ctx.save();
      /* 스테이지 */
      ctx.fillStyle = 'rgba(109,255,171,0.10)';
      rr(ctx, 14, 12, 112, 28, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(109,255,171,0.34)';
      ctx.lineWidth = 1;
      rr(ctx, 14.5, 12.5, 111, 27, 13.5);
      ctx.stroke();
      ctx.fillStyle = C.green;
      ctx.font = '800 12px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('STAGE ' + stage + '/' + MAX_STAGE, 26, 26);

      /* 점수 */
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(124,139,176,0.95)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('SCORE', VW / 2, 18);
      ctx.fillStyle = feverT > 0 ? C.gold : C.ink;
      ctx.font = '800 24px ' + FONT;
      ctx.fillText(fmt(score), VW / 2, 40);

      /* 콤보 */
      if (combo >= 2) {
        ctx.fillStyle = C.cyan;
        ctx.font = '800 11px ' + FONT;
        ctx.fillText('COMBO ' + combo + ' \u00D7' + comboMult().toFixed(2), VW / 2, 56);
      } else if (feverT > 0) {
        ctx.fillStyle = C.gold;
        ctx.font = '800 11px ' + FONT;
        ctx.fillText('\u26A1 FEVER ' + feverT.toFixed(1) + 's', VW / 2, 56);
      }

      /* 하트 */
      for (var h = 0; h < MAX_HEARTS; h++) {
        var on = h < hearts;
        ctx.save();
        if (on) { ctx.shadowColor = C.red; ctx.shadowBlur = 8; ctx.fillStyle = C.red; }
        else { ctx.fillStyle = 'rgba(90,104,140,0.32)'; }
        heartPath(ctx, VW - 22 - h * 22, 24, 8.5);
        ctx.fill();
        ctx.restore();
      }

      /* 시간 바 */
      var ratio = clamp(crossT / crossMax, 0, 1);
      ctx.fillStyle = 'rgba(52,230,255,0.12)';
      rr(ctx, 14, 56, VW - 28, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = ratio < 0.3 ? C.red : (ratio < 0.6 ? C.gold : C.cyan);
      rr(ctx, 14, 56, Math.max(3, (VW - 28) * ratio), 5, 2.5);
      ctx.fill();

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(124,139,176,0.9)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('\uD83D\uDCA0 ' + (shield > 0 ? '실드 ' + shield : '실드 없음'), VW - 16, 70);
      ctx.restore();
    }

    function drawPads() {
      var keys = ['up', 'left', 'right', 'down'];
      var icons = { up: '\u25B2', down: '\u25BC', left: '\u25C0', right: '\u25B6' };
      for (var i = 0; i < keys.length; i++) {
        var r = padRects[keys[i]];
        if (!r) { continue; }
        ctx.save();
        ctx.fillStyle = 'rgba(12,22,38,0.9)';
        rr(ctx, r.x, r.y, r.w, r.h, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(109,255,171,0.38)';
        ctx.lineWidth = 1.4;
        rr(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 12);
        ctx.stroke();
        ctx.fillStyle = C.green;
        ctx.font = '800 18px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(icons[keys[i]], r.x + r.w / 2, r.y + r.h / 2 + 1);
        ctx.restore();
      }
      /* 가운데 표시 */
      ctx.save();
      ctx.fillStyle = 'rgba(109,255,171,0.16)';
      ctx.beginPath();
      ctx.arc(VW / 2, PAD_Y + 72, 15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(109,255,171,0.55)';
      ctx.font = '700 10px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('\uD83D\uDC38', VW / 2, PAD_Y + 72);
      ctx.restore();
    }

    function drawFX() {
      var i, it;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < fxParts.length; i++) {
        it = fxParts[i];
        var k = 1 - it.t / it.life;
        ctx.globalAlpha = clamp(k, 0, 1) * 0.9;
        ctx.fillStyle = it.col;
        var s = it.size * (0.6 + k * 0.7);
        ctx.fillRect(it.x - s / 2, it.y - s / 2, s, s);
      }
      ctx.restore();

      ctx.save();
      for (i = 0; i < fxRings.length; i++) {
        it = fxRings[i];
        var kk = it.t / it.dur;
        ctx.globalAlpha = clamp(1 - kk, 0, 1) * 0.8;
        ctx.strokeStyle = it.col;
        ctx.lineWidth = 2.4 * (1 - kk) + 0.5;
        ctx.beginPath();
        ctx.arc(it.x, it.y, lerp(it.r0, it.r1, easeOutCubic(kk)), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (i = 0; i < fxTexts.length; i++) {
        it = fxTexts[i];
        var k3 = it.t / it.dur;
        ctx.globalAlpha = clamp(1 - k3, 0, 1);
        ctx.fillStyle = it.col;
        ctx.font = '800 ' + it.size + 'px ' + FONT;
        ctx.fillText(it.txt, it.x, it.y);
      }
      ctx.restore();

      if (banners.length) {
        var b = banners[banners.length - 1];
        var t = b.t / b.dur;
        var a = t < 0.14 ? t / 0.14 : (t > 0.76 ? (1 - t) / 0.24 : 1);
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(4,10,18,0.8)';
        rr(ctx, VW / 2 - 152, 300, 304, 60, 15);
        ctx.fill();
        ctx.strokeStyle = hexA(b.col, 0.55);
        ctx.lineWidth = 1.4;
        rr(ctx, VW / 2 - 152, 300, 304, 60, 15);
        ctx.stroke();
        ctx.fillStyle = b.col;
        ctx.font = '800 19px ' + FONT;
        ctx.fillText(b.txt, VW / 2, 322);
        if (b.sub) {
          ctx.fillStyle = 'rgba(220,245,235,0.78)';
          ctx.font = '600 11px ' + FONT;
          ctx.fillText(b.sub, VW / 2, 342);
        }
        ctx.restore();
      }

      if (flashT > 0) {
        ctx.save();
        ctx.globalAlpha = (flashT / flashDur) * flashA;
        ctx.fillStyle = 'rgba(' + flashCol + ',1)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
    }

    function draw() {
      var sx = 0, sy = 0;
      if (shakeT > 0) {
        var k = shakeT / shakeDur;
        sx = (Math.random() * 2 - 1) * shakeMag * k;
        sy = (Math.random() * 2 - 1) * shakeMag * k;
      }
      ctx.save();
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.translate(sx, sy);

      if (backdrop) { ctx.drawImage(backdrop, 0, 0, VW, VH); }
      else { ctx.fillStyle = C.bg0; ctx.fillRect(0, 0, VW, VH); }

      drawBayRow();
      drawWater();

      /* 강 위 통나무/거북이 */
      var i, k;
      for (i = 0; i < 5; i++) {
        var lane = lanes[i];
        if (!lane) { continue; }
        for (k = 0; k < lane.items.length; k++) {
          if (lane.type === 'turtle') { drawTurtle(lane.items[k], lane.y); }
          else { drawLog(lane.items[k], lane.y); }
        }
      }

      /* 도로 차량 */
      for (i = 5; i < lanes.length; i++) {
        var rl = lanes[i];
        for (k = 0; k < rl.items.length; k++) { drawVehicle(rl, rl.items[k], rl.y); }
      }

      /* 젬 */
      for (i = 0; i < gems.length; i++) { if (!gems[i].got) { drawGem(gems[i]); } }

      drawPlayer();
      drawFX();
      drawHUD();
      drawPads();

      ctx.restore();
    }

    /* ---------------- 3-14. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      waterT += dt;
      if (reportT > 0) { reportT -= dt; } else { flushScore(); }
      if (shakeT > 0) { shakeT -= dt; }
      if (flashT > 0) { flashT -= dt; }
      if (feverFlash > 0) { feverFlash -= dt * 2; }

      if (phase === 'play') {
        updateLanes(dt);
        updatePlayer(dt);
        if (comboT > 0) {
          comboT -= dt;
          if (comboT <= 0) { combo = 0; }
        }
        if (feverT > 0) {
          feverT -= dt;
          if (feverT <= 0) {
            feverT = 0;
            addBanner('FEVER END', '무피격 도킹 3연속으로 다시 켜세요', C.steel, 1.2);
          }
        }
        if (player && !player.hopping) {
          crossT -= dt;
          if (crossT <= 0) { crossT = 0; damage('time'); }
        }
        if (player) {
          trail.push({ x: player.x, y: player.y, life: 0.34 });
          for (var i2 = trail.length - 1; i2 >= 0; i2--) {
            trail[i2].life -= dt;
            if (trail[i2].life <= 0) { trail.splice(i2, 1); }
          }
          if (trail.length > 26) { trail.splice(0, trail.length - 26); }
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
      for (var t = fxTexts.length - 1; t >= 0; t--) {
        var tx = fxTexts[t];
        tx.t += dt;
        tx.y += tx.vy * dt;
        tx.vy *= 0.93;
        if (tx.t >= tx.dur) { fxTexts.splice(t, 1); }
      }
      for (var b = banners.length - 1; b >= 0; b--) {
        banners[b].t += dt;
        if (banners[b].t >= banners[b].dur) { banners.splice(b, 1); }
      }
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
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsFrames = 0;
        fpsAcc = 0;
      }

      if (paused) { draw(); return; }
      update(rdt);
      draw();
    }

    /* ---------------- 3-15. 입력 ---------------- */
    function onPointerDown(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      e.preventDefault();
      if (phase !== 'play' || over) { return; }
      SFX.unlock();

      var dirs = ['up', 'left', 'right', 'down'];
      for (var i = 0; i < dirs.length; i++) {
        if (inRect(p, padRects[dirs[i]])) {
          hop(dirs[i]);
          return;
        }
      }
      swipe = { x: p.x, y: p.y, t: Date.now() };
    }

    function onPointerMove(e) {
      if (destroyed || paused || !swipe) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      var dx = p.x - swipe.x, dy = p.y - swipe.y;
      if (Math.abs(dx) > 26 || Math.abs(dy) > 26) {
        if (Math.abs(dx) > Math.abs(dy)) { hop(dx > 0 ? 'right' : 'left'); }
        else { hop(dy > 0 ? 'down' : 'up'); }
        swipe = null;
      }
      e.preventDefault();
    }

    function onPointerUp(e) {
      if (destroyed) { return; }
      swipe = null;
      try { e.preventDefault(); } catch (err) { }
    }

    function onKeyDown(e) {
      if (destroyed || paused || phase !== 'play' || over) { return; }
      var k = e.key;
      var handled = true;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { hop('left'); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { hop('right'); }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { hop('up'); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { hop('down'); }
      else { handled = false; }
      if (handled) { e.preventDefault(); }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-16. 생명주기 ---------------- */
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
      lanes = []; gems = []; trail = []; player = null;
      fxParts.length = 0; fxRings.length = 0; fxTexts.length = 0; banners.length = 0;
    }

    /* ---------------- 3-17. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); startRun(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    clearNextBtn.addEventListener('click', function () { SFX.ui(); nextStage(); });
    clearEndBtn.addEventListener('click', function () {
      SFX.ui();
      clearVeil.hidden = true;
      endRun(stage >= MAX_STAGE ? 'ALL CLEAR' : 'END');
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
    if (typeof A.best === 'number') { bestScore = A.best; }
    resetRun();
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-18. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, stage: stage, score: score, best: Math.max(bestScore, score),
          hearts: hearts, docks: docksTotal, bays: bays.slice(),
          dockStreak: dockStreak, combo: combo, mult: comboMult(), maxCombo: maxCombo,
          fever: Math.round(feverT * 10) / 10, shield: shield,
          x: player ? Math.round(player.x) : 0, row: player ? player.row : -1,
          hopping: player ? player.hopping : false,
          inv: player ? Math.round(player.invT * 10) / 10 : 0,
          time: Math.round(crossT * 10) / 10,
          paused: paused, over: over, fps: Math.round(fpsAvg)
        };
      },
      __qaPads: function () { return padRects; },
      __qaBays: function () { return BAY_SLOTS.slice(); },
      __qaMove: function (dir) { hop(dir); return this.__qa(); },
      __qaSetPos: function (row, x) {
        if (!player) { return null; }
        player.row = row;
        player.x = x;
        player.y = rowCenter(row);
        player.hopping = false;
        player.hx1 = player.x; player.hy1 = player.y;
        player.grace = 0.3;
        return this.__qa();
      },
      __qaPlatform: function (row, x) {
        var lane = lanes[row - 1];
        if (!lane) { return null; }
        for (var i = 0; i < lane.items.length; i++) {
          var it = lane.items[i];
          if (x >= it.x && x <= it.x + it.w) { return { x: it.x, w: it.w, type: it.type, surf: it.surf }; }
        }
        return null;
      },
      __qaLogPos: function (row, i) {
        var lane = lanes[row - 1];
        if (!lane || !lane.items[i]) { return null; }
        return { x: lane.items[i].x + lane.items[i].w / 2, w: lane.items[i].w, type: lane.items[i].type };
      },
      __qaGem: function () {
        if (!gems.length) { spawnGem(); }
        var g = gems[0];
        return { x: g.x, y: g.y, row: g.row };
      },
      __qaGrab: function () {
        var n = 0;
        for (var i = 0; i < gems.length; i++) { if (!gems[i].got) { collectGem(gems[i]); n++; } }
        return n;
      },
      __qaHit: function () { damage('car'); return this.__qa(); },
      __qaDrown: function () { damage('water'); return this.__qa(); },
      __qaFever: function () { startFever(); return feverT; },
      __qaDockAll: function () {
        for (var i = 0; i < bays.length; i++) { bays[i] = true; docksTotal++; }
        finishStage();
        return { phase: phase, score: score };
      },
      __qaNext: function () { nextStage(); return stage; },
      __qaOver: function (why) { endRun(why || 'END'); return over; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-frogger',
    title: '네온 사이버 프로거: 하이퍼 횡단',
    name: '네온 사이버 프로거: 하이퍼 횡단',
    icon: '\uD83D\uDC38',
    genre: 'speed',
    desc: '사이버 네온 고속도로(호버카 \u00B7 스피드 바이크 \u00B7 트럭)와 플라즈마 강(움직이는 에너지 통나무 \u00B7 잠수하는 거북이 발판)을 건너 상단 5개의 네온 도킹 베이를 모두 채우는 아케이드 횡단. 스와이프 + 하단 4방향 D-패드 + 방향키, 부드러운 점프 보간과 착지 파동. 통나무 위에서는 통나무 속도로 함께 이동하고, 화면 밖 이탈 \u00B7 차 충돌 \u00B7 물 빠짐은 하트 -1. \uD83D\uDC8E 네온 젬 + 연속 전진 콤보 + 베이 보너스, 3연속 무피격 도킹이면 \u26A1 TURBO HOP FEVER 8초(점수 2배 \u00B7 무적 실드 1회 \u00B7 네온 잔상). 5개 베이를 채우면 다음 섹터로 속도 상승.',
    accents: ['#6dffab', '#34e6ff'],
    keywords: '프로거 개구리 횡단 길건너기 아케이드 사이버 네온 통나무 거북이 자동차 도로 강 스피드 frogger crossing hop arcade',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: true
  });
})();
