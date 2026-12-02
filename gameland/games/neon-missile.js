/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON MISSILE COMMAND — DOME DEFENSE  (id: neon-missile)
 * ----------------------------------------------------------------------------
 *  v5.7 신작 1호 (93번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 하단 6개의 네온 사이버 시티와 3개의 요격 미사일 기지(좌·중·우)를 지킨다.
 *    · 하늘을 탭/클릭하면 가장 가까운 잔탄 기지에서 요격 미사일이 발사되어
 *      목표 좌표에서 확장되는 네온 플라즈마 충격파를 터뜨린다.
 *    · 적 탄두 : 일반 탄도 미사일 · 공중 분열 MIRV · 충격파를 회피하는
 *      스마트 펄스 폭탄 · 상공을 가로지르며 투하하는 스텔스 폭격기.
 *    · 12연속 요격 → ⚡ AEGIS OVERDRIVE FEVER 8초 (충격파 1.45배 · 점수 2배 ·
 *      기지 장전 가속).
 *    · 웨이브 종료 시 남은 도시 x100 + 남은 요격탄 x15 보너스.
 *      3웨이브마다 파괴된 도시 1개 복구. 6개 도시 전멸 시 게임 오버.
 *
 *  연출
 *    · 네온 스타필드 · 사이버 스카이라인 · 플라즈마 충격파 링 · 트레일 ·
 *      폭발 파티클 · 화면 흔들림 · 피버 비네트
 *    · WebAudio 발사 슈웅 · 플라즈마 폭발 · 콤보 차임 · 도시 피격 경고 ·
 *      웨이브 클리어 팡파르
 *
 *  포털 계약
 *    destroy() · pause()/resume()(포인터·키 가드) · resize() · api.setBest 실시간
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
  var MAX_DPR = 2;
  var TAU = Math.PI * 2;

  var HUD_H = 64;
  var GROUND_Y = 792;
  var BASE_Y = 678;                 /* 기지 상단 */
  var BASE_W = 58;
  var BASE_H = 40;
  var CITY_Y = 740;                 /* 도시 상단 */
  var CITY_W = 62;
  var CITY_H = 44;

  var BASE_X = [80, 240, 400];
  var CITY_X = [45, 125, 205, 285, 365, 435];

  var FEVER_TIME = 8;
  var FEVER_STREAK = 12;
  var WAVE_CLEAR_HOLD = 1.9;
  var SHOCK_LIFE = 0.56;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#04060f', bg1: '#080d22', bg2: '#130a26',
    cyan: '#34e6ff', cyanSoft: '#c8faff',
    pink: '#ff4fd8', gold: '#ffd45c', green: '#6dffab',
    violet: '#c9a7ff', red: '#ff5468', orange: '#ff9a3c',
    steel: '#7c8bb0', ink: '#eef6ff', dim: '#5a688c'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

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

  /* ==========================================================================
   * 1. WebAudio 신스 — 발사 슈웅 · 플라즈마 폭발 · 콤보 · 경고 · 팡파르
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
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 1400, t0);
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
      fire: function () {
        noise(0.16, 0.055, 2600, 0.9, 0, 'bandpass');
        tone({ freq: 760, to: 220, dur: 0.16, type: 'sawtooth', gain: 0.045 });
        tone({ freq: 1180, to: 420, dur: 0.10, type: 'triangle', gain: 0.035, delay: 0.01 });
      },
      blast: function () {
        noise(0.34, 0.13, 700, 0.7, 0, 'lowpass');
        tone({ freq: 130, to: 42, dur: 0.34, type: 'sawtooth', gain: 0.09 });
        tone({ freq: 620, to: 180, dur: 0.16, type: 'triangle', gain: 0.04, delay: 0.02 });
      },
      combo: function (n) {
        var f = 620 + Math.min(10, n) * 44;
        tone({ freq: f, dur: 0.09, type: 'triangle', gain: 0.055 });
        tone({ freq: f * 1.5, dur: 0.10, type: 'sine', gain: 0.035, delay: 0.035 });
      },
      cityHit: function () {
        noise(0.42, 0.16, 480, 0.6, 0, 'lowpass');
        tone({ freq: 220, to: 60, dur: 0.42, type: 'square', gain: 0.075 });
        tone({ freq: 880, to: 620, dur: 0.14, type: 'sawtooth', gain: 0.04, delay: 0.02 });
      },
      dry: function () {
        tone({ freq: 210, to: 160, dur: 0.06, type: 'square', gain: 0.045 });
      },
      fever: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'square', gain: 0.045, delay: i * 0.055 });
          tone({ freq: f * 2, dur: 0.16, type: 'sine', gain: 0.04, delay: i * 0.055 + 0.012 });
        });
        noise(0.5, 0.045, 2400, 0.9);
      },
      waveClear: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.28, type: 'triangle', gain: 0.09, delay: i * 0.08 });
        });
        tone({ freq: 1568, dur: 0.4, type: 'sine', gain: 0.05, delay: 0.34 });
      },
      restore: function () {
        [784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'sine', gain: 0.06, delay: i * 0.06 });
        });
      },
      warn: function () {
        tone({ freq: 880, to: 640, dur: 0.12, type: 'square', gain: 0.05 });
      },
      over: function () {
        [440, 370, 311, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.34, type: 'sawtooth', gain: 0.07, delay: i * 0.11 });
        });
        noise(0.5, 0.06, 340, 0.6);
      },
      ui: function () {
        tone({ freq: 720, to: 960, dur: 0.06, type: 'triangle', gain: 0.07 });
      }
    };
  }

  /* ==========================================================================
   * 2. 허브 카드 프리뷰 — 네온 스카이라인 + 요격 궤적 + 충격파
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) / 1000;
    var bg = c2.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#04060f');
    bg.addColorStop(0.55, '#0a1030');
    bg.addColorStop(1, '#1b0c2c');
    c2.fillStyle = bg;
    c2.fillRect(0, 0, w, h);

    /* 별 */
    for (var i = 0; i < 26; i++) {
      var sx = ((i * 97 + 13) % 100) / 100 * w;
      var sy = ((i * 53 + 7) % 46) / 46 * h * 0.62;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i));
      c2.fillStyle = 'rgba(200,250,255,' + (0.25 * tw).toFixed(3) + ')';
      c2.fillRect(sx, sy, 1.4, 1.4);
    }

    /* 스카이라인 */
    var baseY = h * 0.82;
    for (var b = 0; b < 7; b++) {
      var bw = w / 7 + 1;
      var bh = h * (0.10 + ((b * 37) % 9) / 45);
      var bx = b * (w / 7);
      c2.fillStyle = 'rgba(12,22,48,0.95)';
      c2.fillRect(bx, baseY - bh, bw - 2, bh);
      c2.strokeStyle = 'rgba(52,230,255,0.32)';
      c2.lineWidth = 1;
      c2.strokeRect(bx + 0.5, baseY - bh + 0.5, bw - 3, bh - 1);
      for (var wy = 0; wy < 4; wy++) {
        for (var wx = 0; wx < 2; wx++) {
          var lit = Math.sin(t * 2 + b * 1.7 + wy + wx) > -0.2;
          c2.fillStyle = lit ? 'rgba(255,79,216,0.55)' : 'rgba(52,230,255,0.16)';
          c2.fillRect(bx + 5 + wx * (bw / 2 - 3), baseY - bh + 6 + wy * (bh / 5), 4, 3);
        }
      }
    }
    c2.fillStyle = 'rgba(52,230,255,0.20)';
    c2.fillRect(0, baseY, w, 1.5);

    /* 요격 궤적 */
    var cx = w * 0.5, cy = baseY - h * 0.06;
    var p = (t * 0.55) % 1;
    var tx = w * (0.22 + 0.56 * ((t * 0.17) % 1));
    var ty = h * (0.16 + 0.18 * Math.abs(Math.sin(t * 0.9)));
    var px = lerp(cx, tx, p), py = lerp(cy, ty, p);
    c2.strokeStyle = 'rgba(109,255,171,0.85)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.moveTo(cx, cy);
    c2.lineTo(px, py);
    c2.stroke();
    c2.fillStyle = '#eafff6';
    c2.beginPath();
    c2.arc(px, py, 2.6, 0, TAU);
    c2.fill();

    /* 충격파 */
    var sr = (t * 46) % 42 + 4;
    var sa = 1 - sr / 48;
    c2.strokeStyle = 'rgba(52,230,255,' + (0.75 * sa).toFixed(3) + ')';
    c2.lineWidth = 2.5;
    c2.beginPath();
    c2.arc(tx, ty, sr, 0, TAU);
    c2.stroke();
    c2.strokeStyle = 'rgba(255,79,216,' + (0.4 * sa).toFixed(3) + ')';
    c2.lineWidth = 1;
    c2.beginPath();
    c2.arc(tx, ty, sr * 0.66, 0, TAU);
    c2.stroke();

    /* 적 탄두 */
    var ex = w * (0.72 + 0.08 * Math.sin(t * 1.1));
    var ey = h * (0.12 + 0.42 * ((t * 0.22) % 1));
    c2.strokeStyle = 'rgba(255,84,104,0.55)';
    c2.lineWidth = 1.4;
    c2.beginPath();
    c2.moveTo(ex, ey);
    c2.lineTo(ex + 3, ey - 14);
    c2.stroke();
    c2.fillStyle = '#ff5468';
    c2.beginPath();
    c2.arc(ex, ey, 2.8, 0, TAU);
    c2.fill();

    /* 도시 불빛 */
    c2.fillStyle = 'rgba(109,255,171,0.9)';
    c2.fillRect(w * 0.42, baseY - 3, 6, 3);
    c2.fillRect(w * 0.5, baseY - 3, 6, 3);
    c2.fillStyle = 'rgba(255,212,92,0.85)';
    c2.fillRect(w * 0.58, baseY - 3, 6, 3);
  }

  /* ==========================================================================
   * 3. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.nms-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nms-host [hidden]{display:none !important;}',
      '.nms-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nms-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(52,230,255,0.16),rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));}',
      '.nms-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef6ff;',
      'background:linear-gradient(165deg,rgba(10,20,44,0.97),rgba(6,8,20,0.99));',
      'border:1.5px solid rgba(52,230,255,0.38);box-shadow:0 0 38px rgba(52,230,255,0.14),0 0 74px rgba(255,79,216,0.10);}',
      '.nms-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(52,230,255,0.85));}',
      '.nms-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#34e6ff,#c9a7ff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nms-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#8fd7ff;opacity:0.9;}',
      '.nms-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#cfe6f5;}',
      '.nms-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#aec6db;}',
      '.nms-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.nms-rules b{color:#ffd45c;font-weight:700;flex:0 0 48px;}',
      '.nms-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#03121a;cursor:pointer;',
      'background:linear-gradient(90deg,#34e6ff,#c9a7ff 60%,#ff4fd8);box-shadow:0 6px 24px rgba(52,230,255,0.24);}',
      '.nms-btn:active{transform:scale(0.965);}',
      '.nms-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(52,230,255,0.36);',
      'background:rgba(52,230,255,0.08);color:#cdf4ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nms-btn2:active{transform:scale(0.97);}',
      '.nms-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#7f9fb3;}',
      '.nms-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nms-stat{padding:9px 6px;border-radius:12px;background:rgba(52,230,255,0.07);border:1px solid rgba(52,230,255,0.2);}',
      '.nms-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#8fc7e0;}',
      '.nms-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef6ff;font-variant-numeric:tabular-nums;}',
      '.nms-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#d8f8ff;}',
      '.nms-over-title.hot{background:linear-gradient(90deg,#34e6ff,#ffd45c,#ff4fd8);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nms-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(52,230,255,0.44);}',
      '.nms-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nms-veil{padding:6px;}',
      '.nms-card{padding:10px 14px 9px;border-radius:16px;}',
      '.nms-ico{font-size:26px;}',
      '.nms-title{font-size:18px;}',
      '.nms-sub{font-size:8px;letter-spacing:1.5px;}',
      '.nms-desc{display:none;}',
      '.nms-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.nms-rules li{margin-bottom:0;}',
      '.nms-rules b{flex:0 0 42px;}',
      '.nms-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nms-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nms-note{display:none;}',
      '.nms-stats{gap:5px;margin-top:8px;}',
      '.nms-stat{padding:5px 4px;}',
      '.nms-stat span{font-size:8.5px;}',
      '.nms-stat strong{font-size:15px;}',
      '.nms-over-title{font-size:18px;}',
      '.nms-scoreline{margin-top:4px;font-size:19px;}',
      '.nms-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nms-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nms-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nms-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nms-veil');
    var startCard = el('div', 'nms-card');
    startCard.appendChild(el('div', 'nms-ico', '\uD83D\uDE80'));
    startCard.appendChild(el('div', 'nms-title', '네온 미사일 커맨드'));
    startCard.appendChild(el('div', 'nms-sub', 'DOME DEFENSE · NEON MISSILE COMMAND'));
    startCard.appendChild(el('div', 'nms-desc',
      '하단 6개의 네온 사이버 시티를 지키세요. 하늘을 탭하면 가장 가까운 잔탄 기지에서 ' +
      '요격 미사일이 발사되어 목표 지점에 플라즈마 충격파를 터뜨립니다.'));
    var rules = el('ul', 'nms-rules');
    [
      ['조작', '하늘 탭 · 클릭 · 방향키+Space'],
      ['요격', '가장 가까운 잔탄 기지에서 발사'],
      ['적', '탄도 · MIRV 분열 · 스마트 · 폭격기'],
      ['피버', '12연속 요격 → 8초 AEGIS'],
      ['복구', '3웨이브마다 도시 1개 복구']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nms-btn', '\u25B6 돔 디펜스 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nms-note', '하트 대신 도시 6개 · 기지 3곳 · 무한 웨이브'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nms-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nms-card');
    pauseCard.appendChild(el('div', 'nms-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nms-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nms-desc', '하늘이 잠시 멈췄습니다. 준비되면 다시 요격을 시작하세요.'));
    var resumeBtn = el('button', 'nms-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nms-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nms-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nms-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nms-card gm-result-card');
    overCard.appendChild(el('div', 'nms-ico', '\uD83D\uDE80'));
    var overTitle = el('div', 'nms-over-title', 'CITY DEFENDER');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nms-sub', 'NEON MISSILE COMMAND · DOME DEFENSE'));
    var overScoreLine = el('div', 'nms-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nms-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['WAVE', 'wave'], ['MAX COMBO', 'combo']].forEach(function (d) {
      var st = el('div', 'nms-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nms-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nms-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nms-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';            /* ready | play | clear | over */

    var score = 0;
    var bestScore = 0;
    var wave = 1;
    var streak = 0;
    var maxStreak = 0;
    var feverT = 0;
    var feverSince = 0;
    var waveT = 0;
    var clearT = 0;
    var waveBonus = 0;
    var lastWaveBonus = { city: 0, ammo: 0, total: 0 };

    var cities = [];
    var bases = [];
    var enemies = [];
    var shots = [];
    var shocks = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var stars = [];
    var skyline = [];

    var spawnPlan = [];
    var spawnCursor = 0;

    var crossX = VW / 2, crossY = 220;
    var pointerSeen = false;

    var shakeT = 0, shakeDur = 0.3, shakeMag = 0;
    var flashT = 0, flashDur = 0.4, flashA = 0, flashCol = '52,230,255';

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60, fpsFrames = 0, fpsAcc = 0;
    var lastReported = -1, reportT = 0, pendingScore = -1;
    var backdrop = null;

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
    }

    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (clientX - r.left) / Math.max(1, r.width) * VW,
        y: (clientY - r.top) / Math.max(1, r.height) * VH
      };
    }

    /* ---------------- 3-7. 배경 ---------------- */
    function buildBackdrop() {
      var c = document.createElement('canvas');
      c.width = VW; c.height = VH;
      var g = c.getContext('2d');
      var grad = g.createLinearGradient(0, 0, 0, VH);
      grad.addColorStop(0, C.bg0);
      grad.addColorStop(0.42, '#070d24');
      grad.addColorStop(0.72, '#0d0c2a');
      grad.addColorStop(1, C.bg2);
      g.fillStyle = grad;
      g.fillRect(0, 0, VW, VH);

      /* 성운 */
      var neb = g.createRadialGradient(VW * 0.24, VH * 0.30, 10, VW * 0.24, VH * 0.30, VW * 0.72);
      neb.addColorStop(0, 'rgba(52,230,255,0.09)');
      neb.addColorStop(1, 'rgba(52,230,255,0)');
      g.fillStyle = neb;
      g.fillRect(0, 0, VW, VH);
      var neb2 = g.createRadialGradient(VW * 0.82, VH * 0.46, 8, VW * 0.82, VH * 0.46, VW * 0.62);
      neb2.addColorStop(0, 'rgba(255,79,216,0.10)');
      neb2.addColorStop(1, 'rgba(255,79,216,0)');
      g.fillStyle = neb2;
      g.fillRect(0, 0, VW, VH);

      /* 별 */
      stars = [];
      for (var i = 0; i < 120; i++) {
        var s = { x: rand(0, VW), y: rand(HUD_H, GROUND_Y - 10), r: rand(0.5, 1.7), a: rand(0.18, 0.78), p: rand(0, TAU) };
        stars.push(s);
        g.fillStyle = 'rgba(210,245,255,' + s.a.toFixed(2) + ')';
        g.fillRect(s.x, s.y, s.r, s.r);
      }

      /* 스카이라인 실루엣 */
      skyline = [];
      var x = -8;
      while (x < VW + 10) {
        var bw = rand(20, 46);
        var bh = rand(26, 92);
        skyline.push({ x: x, w: bw, h: bh, tone: Math.random() < 0.5 ? 0 : 1 });
        x += bw + rand(3, 9);
      }
      for (var k = 0; k < skyline.length; k++) {
        var b = skyline[k];
        var by = GROUND_Y - 30 - b.h;
        g.fillStyle = b.tone ? 'rgba(12,18,40,0.92)' : 'rgba(16,20,48,0.92)';
        g.fillRect(b.x, by, b.w, b.h + 30);
        g.strokeStyle = b.tone ? 'rgba(255,79,216,0.18)' : 'rgba(52,230,255,0.20)';
        g.lineWidth = 1;
        g.strokeRect(b.x + 0.5, by + 0.5, b.w - 1, b.h - 1);
        for (var wy = 0; wy < Math.floor(b.h / 14); wy++) {
          for (var wx = 0; wx < Math.max(1, Math.floor(b.w / 12)); wx++) {
            if (Math.random() < 0.55) {
              g.fillStyle = Math.random() < 0.5 ? 'rgba(52,230,255,0.24)' : 'rgba(255,79,216,0.20)';
              g.fillRect(b.x + 4 + wx * 11, by + 6 + wy * 13, 4, 3);
            }
          }
        }
      }

      /* 지평선 글로우 */
      var hg = g.createLinearGradient(0, GROUND_Y - 70, 0, GROUND_Y + 8);
      hg.addColorStop(0, 'rgba(52,230,255,0)');
      hg.addColorStop(0.72, 'rgba(52,230,255,0.10)');
      hg.addColorStop(1, 'rgba(109,255,171,0.32)');
      g.fillStyle = hg;
      g.fillRect(0, GROUND_Y - 70, VW, 78);

      /* 지면 */
      var gg = g.createLinearGradient(0, GROUND_Y, 0, VH);
      gg.addColorStop(0, 'rgba(10,26,26,0.98)');
      gg.addColorStop(1, 'rgba(3,8,12,1)');
      g.fillStyle = gg;
      g.fillRect(0, GROUND_Y, VW, VH - GROUND_Y);
      g.strokeStyle = 'rgba(109,255,171,0.55)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, GROUND_Y + 0.75);
      g.lineTo(VW, GROUND_Y + 0.75);
      g.stroke();
      for (var gx = 0; gx <= VW; gx += 32) {
        g.strokeStyle = 'rgba(109,255,171,0.10)';
        g.beginPath();
        g.moveTo(gx, GROUND_Y);
        g.lineTo(gx + (gx - VW / 2) * 0.35, VH);
        g.stroke();
      }
      return c;
    }

    /* ---------------- 3-8. 무대 초기화 ---------------- */
    function resetBoard() {
      cities = [];
      for (var i = 0; i < CITY_X.length; i++) {
        cities.push({
          i: i, x: CITY_X[i], y: CITY_Y, w: CITY_W, h: CITY_H,
          alive: true, hue: i % 2 ? 1 : 0, hitT: 0, smokeT: rand(0, 1)
        });
      }
      bases = [];
      for (var b = 0; b < BASE_X.length; b++) {
        bases.push({ i: b, x: BASE_X[b], y: BASE_Y, w: BASE_W, h: BASE_H, ammo: 0, max: 0, alive: true, flashT: 0, cool: 0 });
      }
      enemies = [];
      shots = [];
      shocks = [];
      parts = [];
      rings = [];
      texts = [];
      banners = [];
      spawnPlan = [];
      spawnCursor = 0;
      waveT = 0;
      clearT = 0;
      cityCountCache = -1;
    }

    var cityCountCache = -1;

    function resetRun() {
      resetBoard();
      score = 0;
      wave = 1;
      streak = 0;
      maxStreak = 0;
      feverT = 0;
      waveBonus = 0;
      lastWaveBonus = { city: 0, ammo: 0, total: 0 };
      over = false;
      phase = 'play';
      lastReported = -1;
      pendingScore = -1;
      reportT = 0;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      startVeil.hidden = true;
      fillAmmo();
      prepareWave();
      addBanner('WAVE 1', '6개 도시를 지켜라', C.cyan, 1.8);
      SFX.unlock();
      lastTs = 0;
    }

    function fillAmmo() {
      for (var i = 0; i < bases.length; i++) {
        var b = bases[i];
        if (!b.alive) { b.ammo = 0; b.max = 0; continue; }
        b.max = 10 + Math.min(10, wave * 2);
        b.ammo = b.max;
        b.cool = 0;
      }
    }

    function prepareWave() {
      spawnPlan = [];
      spawnCursor = 0;
      waveT = 0;
      var n = Math.min(34, 8 + wave * 3);
      var gap = Math.max(0.42, 0.92 - wave * 0.035);
      var prevBomber = -9;
      for (var i = 0; i < n; i++) {
        var t = 0.9 + i * gap + rand(0, 0.35);
        var type = 'normal';
        var r = Math.random();
        if (wave >= 4 && i - prevBomber > 6 && r > 0.88) {
          type = 'bomber';
          prevBomber = i;
        } else if (wave >= 3 && r > 0.76) {
          type = 'smart';
        } else if (wave >= 2 && r > 0.62) {
          type = 'mirv';
        }
        spawnPlan.push({ t: t, type: type });
      }
    }

    /* ---------------- 3-9. 오브젝트 생성 ---------------- */
    function aliveCities() {
      var n = 0;
      for (var i = 0; i < cities.length; i++) { if (cities[i].alive) { n++; } }
      return n;
    }

    function totalAmmo() {
      var n = 0;
      for (var i = 0; i < bases.length; i++) { n += bases[i].ammo; }
      return n;
    }

    function pickTarget() {
      var pool = [];
      for (var i = 0; i < cities.length; i++) {
        if (cities[i].alive) { pool.push({ x: cities[i].x + rand(-16, 16), y: cities[i].y + 8, city: i }); }
      }
      if (!pool.length) { return { x: rand(40, VW - 40), y: CITY_Y + 10, city: -1 }; }
      var t = pool[randi(0, pool.length - 1)];
      if (Math.random() < 0.22) {
        var live = [];
        for (var b = 0; b < bases.length; b++) { if (bases[b].alive) { live.push(bases[b]); } }
        if (live.length) {
          var bb = live[randi(0, live.length - 1)];
          return { x: bb.x + rand(-10, 10), y: bb.y + 6, base: bb.i };
        }
      }
      return t;
    }

    function makeEnemy(type, x, y, opt) {
      var o = opt || {};
      var tg = o.target || pickTarget();
      var e = {
        type: type,
        x: x, y: y,
        tx: tg.x, ty: tg.y,
        targetCity: tg.city == null ? -1 : tg.city,
        targetBase: tg.base == null ? -1 : tg.base,
        speed: o.speed || (48 + Math.min(46, wave * 4)),
        vx: 0, vy: 0,
        alive: true,
        t: 0,
        trail: [],
        seed: rand(0, TAU),
        splitY: o.splitY || (190 + rand(0, 150)),
        split: false,
        evadeT: 0,
        dropT: 0.5,
        drops: 0,
        dirX: o.dirX || (Math.random() < 0.5 ? -1 : 1),
        wob: rand(0, TAU)
      };
      if (type === 'bomber') {
        e.y = 96;
        e.x = e.dirX > 0 ? -30 : VW + 30;
        e.tx = e.dirX > 0 ? VW + 40 : -40;
        e.ty = e.y;
        e.speed = 66;
        e.drops = 3;
        e.dropT = 0.85;
      } else if (type === 'smart') {
        e.speed = 44 + Math.min(34, wave * 3.2);
      } else if (type === 'mirv') {
        e.speed = 42 + Math.min(30, wave * 3.0);
      } else if (type === 'child') {
        e.speed = 60 + Math.min(50, wave * 4.2);
      } else if (type === 'bomb') {
        e.speed = 62 + Math.min(48, wave * 3.6);
      }
      enemies.push(e);
      return e;
    }

    function spawnPlanned(type) {
      if (type === 'bomber') {
        makeEnemy('bomber', 0, 96, {});
        SFX.warn();
      } else {
        makeEnemy(type, rand(28, VW - 28), -16, {});
      }
    }

    /* ---------------- 3-10. 요격 · 충격파 ---------------- */
    function fireAt(vx, vy) {
      if (destroyed || paused || phase !== 'play' || over) { return false; }
      if (vy < HUD_H + 4 || vy > GROUND_Y - 4) { return false; }
      var best = -1, bd = 1e9;
      for (var i = 0; i < bases.length; i++) {
        var b = bases[i];
        if (!b.alive || b.ammo <= 0) { continue; }
        var d = Math.abs(b.x - vx) + Math.abs(b.y - vy) * 0.15;
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) {
        SFX.dry();
        addText('요격탄 소진', clamp(vx, 80, VW - 80), clamp(vy, HUD_H + 30, GROUND_Y - 30), C.red, 0.85);
        return false;
      }
      var base = bases[best];
      base.ammo--;
      base.flashT = 0.22;
      var mx = base.x, my = base.y + 6;
      var ang = Math.atan2(vy - my, vx - mx);
      var sp = 560 * (feverT > 0 ? 1.55 : 1);
      shots.push({
        x: mx, y: my, sx: mx, sy: my,
        tx: vx, ty: vy,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        t: 0,
        trail: []
      });
      for (var p = 0; p < 6; p++) {
        parts.push({
          x: mx + rand(-4, 4), y: my + rand(-2, 2),
          vx: rand(-40, 40), vy: rand(20, 90),
          life: rand(0.15, 0.34), max: 0.34, size: rand(1, 2.6),
          col: C.cyan
        });
      }
      SFX.fire();
      return true;
    }

    function detonate(x, y) {
      var maxR = (feverT > 0 ? 70 : 48);
      shocks.push({ x: x, y: y, r: 4, maxR: maxR, t: 0, killed: 0, delay: 0 });
      for (var i = 0; i < 18; i++) {
        var a = rand(0, TAU), sp = rand(40, 210);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rand(0.22, 0.6), max: 0.6, size: rand(1.2, 3.2),
          col: i % 3 === 0 ? C.pink : (i % 3 === 1 ? C.cyan : C.cyanSoft)
        });
      }
      rings.push({ x: x, y: y, r: 6, maxR: maxR * 1.15, t: 0, life: 0.5, col: C.cyan });
      shake(0.16, 4.5);
      SFX.blast();
    }

    /* ---------------- 3-11. 명중 처리 ---------------- */
    function killEnemy(e) {
      if (!e.alive) { return 0; }
      e.alive = false;
      var base = e.type === 'mirv' ? 200 : (e.type === 'smart' ? 250 : (e.type === 'bomber' ? 400 : (e.type === 'child' ? 130 : 100)));
      var mult = feverT > 0 ? 2 : 1;
      var comboBonus = 1 + Math.min(1.2, Math.floor(streak / 5) * 0.15);
      var pts = Math.round(base * mult * comboBonus);
      score += pts;
      streak++;
      if (streak > maxStreak) { maxStreak = streak; }
      addText('+' + fmt(pts), e.x, e.y - 6, feverT > 0 ? C.gold : C.green, 0.8);
      for (var i = 0; i < 8; i++) {
        var a = rand(0, TAU), sp = rand(30, 140);
        parts.push({
          x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rand(0.16, 0.42), max: 0.42, size: rand(1, 2.4),
          col: i % 2 ? C.orange : C.gold
        });
      }
      SFX.combo(streak);
      if (streak >= FEVER_STREAK) {
        startFever();
      }
      reportScore();
      return pts;
    }

    function startFever() {
      streak = 0;
      feverT = FEVER_TIME;
      feverSince = tGlobal;
      addBanner('\u26A1 AEGIS OVERDRIVE', '충격파 1.45\u00D7 \u00B7 점수 2\u00D7 \u00B7 장전 가속', C.gold, 1.7);
      addText('OVERDRIVE!', VW / 2, 250, C.gold, 1.4, 24);
      flash('255,212,92', 0.16, 0.5);
      shake(0.22, 6);
      SFX.fever();
      for (var i = 0; i < 34; i++) {
        var a = rand(0, TAU), sp = rand(60, 250);
        parts.push({
          x: VW / 2, y: 300, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rand(0.3, 0.8), max: 0.8, size: rand(1.4, 3.4), col: i % 2 ? C.gold : C.cyan
        });
      }
    }

    function damageCity(idx) {
      var c = cities[idx];
      if (!c || !c.alive) { return; }
      c.alive = false;
      c.hitT = 1;
      cityCountCache = -1;
      streak = 0;
      shake(0.4, 9);
      flash('255,84,104', 0.17, 0.5);
      SFX.cityHit();
      for (var i = 0; i < 26; i++) {
        var a = rand(0, TAU), sp = rand(40, 230);
        parts.push({
          x: c.x + rand(-22, 22), y: c.y + rand(0, c.h),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: rand(0.3, 0.9), max: 0.9, size: rand(1.2, 3.6),
          col: i % 3 === 0 ? C.red : (i % 3 === 1 ? C.orange : C.steel)
        });
      }
      rings.push({ x: c.x, y: c.y + 20, r: 8, maxR: 80, t: 0, life: 0.7, col: C.red });
      addText('도시 피격!', c.x, c.y - 14, C.red, 1.1);
      addBanner('CITY LOST', '남은 도시 ' + aliveCities() + '/6', C.red, 1.4);
      if (aliveCities() <= 0) { endRun('ALL CITIES LOST'); }
    }

    function damageBase(idx) {
      var b = bases[idx];
      if (!b || !b.alive) { return; }
      b.alive = false;
      b.ammo = 0;
      b.max = 0;
      b.flashT = 0.3;
      streak = 0;
      shake(0.3, 7);
      flash('255,154,60', 0.15, 0.45);
      SFX.cityHit();
      for (var i = 0; i < 22; i++) {
        var a = rand(0, TAU), sp = rand(40, 180);
        parts.push({
          x: b.x + rand(-20, 20), y: b.y + rand(-6, 18),
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          life: rand(0.25, 0.7), max: 0.7, size: rand(1.2, 3.2),
          col: i % 2 ? C.orange : C.steel
        });
      }
      addText('기지 파괴!', b.x, b.y - 16, C.orange, 1.1);
    }

    /* ---------------- 3-12. 웨이브 ---------------- */
    function clearWave() {
      phase = 'clear';
      clearT = WAVE_CLEAR_HOLD;
      var ac = aliveCities(), am = totalAmmo();
      var cb = ac * 100, ab = am * 15;
      lastWaveBonus = { city: cb, ammo: ab, total: cb + ab };
      waveBonus += cb + ab;
      score += cb + ab;
      reportScore(true);
      SFX.waveClear();
      addBanner('WAVE ' + wave + ' CLEAR', '+' + fmt(cb + ab) + ' \u00B7 도시 ' + ac + '\u00D7100 \u00B7 요격탄 ' + am + '\u00D715', C.green, 1.8);
      if (wave % 3 === 0) {
        var restored = null;
        for (var i = 0; i < cities.length; i++) {
          if (!cities[i].alive) { cities[i].alive = true; cities[i].hitT = 0; restored = cities[i]; break; }
        }
        var rb = null;
        for (var b = 0; b < bases.length; b++) {
          if (!bases[b].alive) { bases[b].alive = true; rb = bases[b]; break; }
        }
        if (restored) {
          rings.push({ x: restored.x, y: restored.y + 20, r: 6, maxR: 90, t: 0, life: 0.8, col: C.green });
          addText('도시 복구!', restored.x, restored.y - 18, C.green, 1.4);
        }
        if (rb) { addText('기지 재건!', rb.x, rb.y - 18, C.green, 1.4); }
        if (restored || rb) { SFX.restore(); }
      }
    }

    function nextWave() {
      wave++;
      phase = 'play';
      waveT = 0;
      clearT = 0;
      fillAmmo();
      prepareWave();
      addBanner('WAVE ' + wave, wave % 3 === 0 ? '3웨이브마다 도시 복구' : '적 탄두 ' + (8 + wave * 3) + '발', C.cyan, 1.5);
    }

    function endRun(reason) {
      if (over) { return; }
      over = true;
      phase = 'over';
      pauseVeil.hidden = true;
      overVeil.hidden = false;
      reportScore(true);
      SFX.over();
      shake(0.5, 10);
      flash('255,84,104', 0.2, 0.6);
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 8 + Math.round(score / 900) + maxStreak);
        try { A.addCoins(coins, '네온 미사일 커맨드'); } catch (e) { }
      }
      var t = 'CITY DEFENDER';
      if (score >= 40000) { t = 'NEON SAVIOR'; }
      else if (score >= 20000) { t = 'AEGIS COMMANDER'; }
      else if (score >= 9000) { t = 'DOME GUARDIAN'; }
      overTitle.textContent = t;
      overTitle.className = 'nms-over-title' + (score >= 20000 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.wave.textContent = String(wave);
      overRefs.combo.textContent = String(maxStreak);
      overNote.textContent = (reason === 'ALL CITIES LOST' ? '6개 도시가 모두 파괴되었습니다' : '돔 디펜스 종료') +
        ' \u00B7 웨이브 보너스 ' + fmt(waveBonus) + (isBest ? ' \u00B7 NEW BEST!' : '');
    }

    /* ---------------- 3-13. 연출 ---------------- */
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
      texts.push({ txt: txt, x: x, y: y, col: col, life: life || 0.9, max: life || 0.9, size: size || 13 });
      if (texts.length > 30) { texts.shift(); }
    }
    function addBanner(k, s, col, life) {
      banners.push({ k: k, s: s, col: col, life: life || 1.6, max: life || 1.6 });
      if (banners.length > 3) { banners.shift(); }
    }

    /* ---------------- 3-14. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      if (feverT > 0) {
        feverT = Math.max(0, feverT - dt);
        if (feverT === 0) { addText('OVERDRIVE END', VW / 2, 250, C.dim, 1.0); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); flashA = flashA * Math.pow(0.02, dt); }
      if (pendingScore >= 0 && tGlobal - reportT > 0.4) { reportScore(true); }

      for (var i = cities.length - 1; i >= 0; i--) {
        if (cities[i].hitT > 0) { cities[i].hitT = Math.max(0, cities[i].hitT - dt); }
        cities[i].smokeT += dt;
      }
      for (var b = 0; b < bases.length; b++) {
        if (bases[b].flashT > 0) { bases[b].flashT = Math.max(0, bases[b].flashT - dt); }
        if (bases[b].cool > 0) { bases[b].cool = Math.max(0, bases[b].cool - dt); }
      }

      updateStars(dt);
      updateParticles(dt);

      if (phase === 'clear') {
        clearT -= dt;
        updateShots(dt);
        updateShocks(dt);
        updateEnemies(dt);
        if (clearT <= 0) { nextWave(); }
        return;
      }
      if (phase !== 'play') { return; }

      waveT += dt;
      while (spawnCursor < spawnPlan.length && waveT >= spawnPlan[spawnCursor].t) {
        spawnPlanned(spawnPlan[spawnCursor].type);
        spawnCursor++;
      }
      updateEnemies(dt);
      updateShots(dt);
      updateShocks(dt);

      if (spawnCursor >= spawnPlan.length && enemies.length === 0 && waveT > 2.2) {
        clearWave();
      }
    }

    function updateStars(dt) {
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.a = 0.18 + 0.6 * Math.abs(Math.sin(tGlobal * 0.9 + s.p));
      }
    }

    function updateParticles(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 190 * dt;
        p.vx *= Math.pow(0.14, dt);
      }
      for (var r = rings.length - 1; r >= 0; r--) {
        var g = rings[r];
        g.t += dt;
        if (g.t >= g.life) { rings.splice(r, 1); continue; }
        g.r = lerp(6, g.maxR, easeOutCubic(g.t / g.life));
      }
      for (var k = texts.length - 1; k >= 0; k--) {
        var tx = texts[k];
        tx.life -= dt;
        tx.y -= 26 * dt;
        if (tx.life <= 0) { texts.splice(k, 1); }
      }
      for (var m = banners.length - 1; m >= 0; m--) {
        banners[m].life -= dt;
        if (banners[m].life <= 0) { banners.splice(m, 1); }
      }
    }

    function updateEnemies(dt) {
      for (var i = enemies.length - 1; i >= 0; i--) {
        var e = enemies[i];
        if (!e.alive) { enemies.splice(i, 1); continue; }
        e.t += dt;
        e.trail.push({ x: e.x, y: e.y });
        if (e.trail.length > 14) { e.trail.shift(); }

        if (e.type === 'bomber') {
          e.x += e.dirX * e.speed * dt;
          e.y = 96 + Math.sin(tGlobal * 1.4 + e.seed) * 8;
          e.dropT -= dt;
          if (e.dropT <= 0 && e.drops > 0 && e.x > 40 && e.x < VW - 40) {
            e.drops--;
            e.dropT = 1.05;
            makeEnemy('bomb', e.x, e.y + 12, {});
            SFX.warn();
          }
          if (e.x < -60 || e.x > VW + 60) { e.alive = false; enemies.splice(i, 1); }
          continue;
        }

        /* 스마트 펄스: 충격파를 피해 옆으로 회피 */
        var ex = e.tx - e.x, ey = e.ty - e.y;
        var d = Math.sqrt(ex * ex + ey * ey) || 1;
        var vx = ex / d * e.speed;
        var vy = ey / d * e.speed;
        if (e.type === 'smart') {
          var near = null, nd = 1e9;
          for (var s = 0; s < shocks.length; s++) {
            if (shocks[s].t > 0.3) { continue; }
            var dd = dist(e.x, e.y, shocks[s].x, shocks[s].y);
            if (dd < nd) { nd = dd; near = shocks[s]; }
          }
          if (near && nd < 150) {
            var away = e.x < near.x ? -1 : 1;
            var k = (1 - nd / 150);
            vx += away * e.speed * 2.2 * k;
            vy *= 1 - 0.28 * k;
            e.evadeT = 0.18;
          }
          if (e.evadeT > 0 && near) {
            e.evadeT -= dt;
            e.x += (e.x < near.x ? -1 : 1) * e.speed * 1.1 * dt;
          }
        }

        e.x += vx * dt;
        e.y += vy * dt;

        if (e.type === 'mirv' && !e.split && e.y >= e.splitY) {
          e.split = true;
          e.alive = false;
          enemies.splice(i, 1);
          for (var c = 0; c < 3; c++) {
            var child = makeEnemy('child', e.x + rand(-8, 8), e.y + rand(-4, 4), { speed: e.speed * 1.45 });
            child.speed = e.speed * 1.45;
          }
          addText('MIRV SPLIT!', e.x, e.y - 10, C.pink, 0.9);
          SFX.warn();
          continue;
        }

        /* 목표 도달 판정 */
        var targetY = e.targetBase >= 0 ? (bases[e.targetBase] ? bases[e.targetBase].y + 4 : GROUND_Y - 10) : (CITY_Y + 12);
        if (e.y >= targetY || dist(e.x, e.y, e.tx, e.ty) < 7) {
          e.alive = false;
          enemies.splice(i, 1);
          if (e.targetBase >= 0 && bases[e.targetBase]) {
            damageBase(e.targetBase);
          } else if (e.targetCity >= 0) {
            damageCity(e.targetCity);
          } else {
            var nearCity = -1, ncd = 44;
            for (var ci = 0; ci < cities.length; ci++) {
              if (!cities[ci].alive) { continue; }
              var cd = Math.abs(cities[ci].x - e.x);
              if (cd < ncd) { ncd = cd; nearCity = ci; }
            }
            if (nearCity >= 0) { damageCity(nearCity); }
            else {
              shake(0.2, 4);
              for (var pp = 0; pp < 10; pp++) {
                parts.push({
                  x: e.x, y: GROUND_Y - 2, vx: rand(-60, 60), vy: rand(-90, -20),
                  life: rand(0.2, 0.5), max: 0.5, size: rand(1, 2.6), col: C.orange
                });
              }
            }
          }
        }
      }
    }

    function updateShots(dt) {
      for (var i = shots.length - 1; i >= 0; i--) {
        var s = shots[i];
        s.t += dt;
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 10) { s.trail.shift(); }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        var reached = (s.vx > 0 ? s.x >= s.tx : s.x <= s.tx) && (s.vy > 0 ? s.y >= s.ty : s.y <= s.ty);
        if (reached || s.y < HUD_H + 2 || dist(s.x, s.y, s.tx, s.ty) < 9) {
          shots.splice(i, 1);
          detonate(s.tx, s.ty);
        }
      }
    }

    function updateShocks(dt) {
      for (var i = shocks.length - 1; i >= 0; i--) {
        var s = shocks[i];
        s.t += dt;
        if (s.t < 0.18) {
          s.r = 4 + (s.maxR - 4) * easeOutCubic(s.t / 0.18);
        } else {
          s.r = s.maxR;
        }
        if (s.t < 0.34) {
          var hits = 0;
          for (var e = enemies.length - 1; e >= 0; e--) {
            var en = enemies[e];
            if (!en.alive) { continue; }
            if (dist(en.x, en.y, s.x, s.y) <= s.r + 6) {
              killEnemy(en);
              hits++;
            }
          }
          if (hits > 1) {
            var bonus = Math.round((hits - 1) * 60 * (feverT > 0 ? 2 : 1));
            score += bonus;
            addText('MULTI \u00D7' + hits + ' +' + fmt(bonus), s.x, s.y - 22, C.gold, 1.0, 14);
            reportScore();
          }
        }
        if (s.t >= SHOCK_LIFE) { shocks.splice(i, 1); }
      }
    }

    /* ---------------- 3-15. 그리기 ---------------- */
    function drawCity(c) {
      if (!c.alive) {
        ctx.fillStyle = 'rgba(20,22,34,0.9)';
        rr(ctx, c.x - c.w / 2, c.y + c.h - 20, c.w, 20, 4);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,84,104,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(c.x - c.w / 2 + 8, c.y + c.h - 16);
        ctx.lineTo(c.x + c.w / 2 - 8, c.y + c.h - 4);
        ctx.moveTo(c.x + c.w / 2 - 8, c.y + c.h - 16);
        ctx.lineTo(c.x - c.w / 2 + 8, c.y + c.h - 4);
        ctx.stroke();
        /* 잔해 연기 */
        var st = (c.smokeT * 26) % 30;
        ctx.fillStyle = 'rgba(90,104,140,' + (0.16 * (1 - st / 30)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(c.x + Math.sin(c.smokeT * 1.4 + c.i) * 10, c.y + 6 - st * 0.7, 4 + st * 0.22, 0, TAU);
        ctx.fill();
        return;
      }
      var col = c.hue ? C.pink : C.cyan;
      var col2 = c.hue ? C.violet : C.green;
      /* 본체 */
      var g = ctx.createLinearGradient(c.x, c.y, c.x, c.y + c.h);
      g.addColorStop(0, 'rgba(16,32,58,0.98)');
      g.addColorStop(1, 'rgba(8,14,28,0.98)');
      ctx.fillStyle = g;
      rr(ctx, c.x - c.w / 2, c.y, c.w, c.h, 4);
      ctx.fill();
      ctx.strokeStyle = hexA(col, 0.55);
      ctx.lineWidth = 1.2;
      rr(ctx, c.x - c.w / 2 + 0.5, c.y + 0.5, c.w - 1, c.h - 1, 4);
      ctx.stroke();
      /* 창문 */
      for (var r = 0; r < 3; r++) {
        for (var q = 0; q < 4; q++) {
          var lit = ((c.i * 7 + r * 3 + q * 5) % 5) < 3;
          ctx.fillStyle = lit ? hexA(col2, 0.7) : hexA(col, 0.16);
          ctx.fillRect(c.x - c.w / 2 + 7 + q * 12, c.y + 7 + r * 10, 5, 5);
        }
      }
      /* 지붕 안테나 */
      ctx.strokeStyle = hexA(col, 0.8);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x, c.y - 8);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(c.x, c.y - 9, 1.8, 0, TAU);
      ctx.fill();
      /* 베이스 접지광 */
      ctx.fillStyle = hexA(col, 0.20);
      ctx.fillRect(c.x - c.w / 2, c.y + c.h - 2, c.w, 2);
      if (c.hitT > 0) {
        ctx.fillStyle = 'rgba(255,84,104,' + (c.hitT * 0.5).toFixed(3) + ')';
        rr(ctx, c.x - c.w / 2, c.y, c.w, c.h, 4);
        ctx.fill();
      }
    }

    function drawBase(b) {
      var col = b.alive ? C.cyan : C.red;
      var g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      g.addColorStop(0, b.alive ? 'rgba(18,40,60,0.98)' : 'rgba(30,16,22,0.96)');
      g.addColorStop(1, 'rgba(6,12,22,0.98)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(b.x - b.w / 2, b.y + b.h);
      ctx.lineTo(b.x - b.w / 2 + 7, b.y + 6);
      ctx.lineTo(b.x + b.w / 2 - 7, b.y + 6);
      ctx.lineTo(b.x + b.w / 2, b.y + b.h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hexA(col, b.alive ? 0.72 : 0.4);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      /* 3연장 포탑 */
      for (var i = 0; i < 3; i++) {
        var ax = b.x - 15 + i * 15;
        ctx.fillStyle = b.alive ? hexA(C.cyan, 0.85) : 'rgba(120,130,150,0.45)';
        ctx.beginPath();
        ctx.arc(ax, b.y + 8, 3.4, Math.PI, TAU);
        ctx.fill();
        ctx.strokeStyle = hexA(col, 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ax, b.y + 8);
        ctx.lineTo(ax, b.y + (b.flashT > 0 ? 1 : 2));
        ctx.stroke();
      }
      /* 탄약 핍 */
      var px = b.x - 20;
      for (var k = 0; k < 5; k++) {
        var on = b.max > 0 && b.ammo > (k * b.max / 5);
        ctx.fillStyle = on ? C.green : 'rgba(90,104,140,0.32)';
        ctx.fillRect(px + k * 8.5, b.y + 25, 5.5, 4);
      }
      /* 탄약 숫자 */
      ctx.fillStyle = b.alive ? C.cyanSoft : C.dim;
      ctx.font = '700 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(b.alive ? String(b.ammo) : 'X', b.x, b.y + 42);
      ctx.textAlign = 'left';
      if (b.flashT > 0) {
        ctx.fillStyle = 'rgba(52,230,255,' + (b.flashT * 3).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(b.x, b.y + 4, Math.max(1, 16 * (1 - b.flashT / 0.22) + 4), 0, TAU);
        ctx.fill();
      }
    }

    function drawEnemy(e) {
      var isSmart = e.type === 'smart';
      var col = e.type === 'bomber' ? C.violet : (isSmart ? C.pink : (e.type === 'mirv' ? C.violet : C.red));
      /* 트레일 */
      if (e.trail.length > 1) {
        for (var i = 1; i < e.trail.length; i++) {
          var a = i / e.trail.length;
          ctx.strokeStyle = hexA(col, 0.05 + a * 0.34);
          ctx.lineWidth = 1 + a * 1.8;
          ctx.beginPath();
          ctx.moveTo(e.trail[i - 1].x, e.trail[i - 1].y);
          ctx.lineTo(e.trail[i].x, e.trail[i].y);
          ctx.stroke();
        }
      }
      /* 목표 조준 링 */
      if (e.type !== 'bomber' && e.type !== 'child' && e.type !== 'bomb') {
        var pulse = 0.5 + 0.5 * Math.sin(tGlobal * 6 + e.seed);
        var tvy = Math.min(GROUND_Y - 6, e.ty);
        ctx.strokeStyle = hexA(col, 0.16 + pulse * 0.20);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(e.tx, tvy, 7 + pulse * 3, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(e.tx - 12, tvy);
        ctx.lineTo(e.tx - 5, tvy);
        ctx.moveTo(e.tx + 5, tvy);
        ctx.lineTo(e.tx + 12, tvy);
        ctx.moveTo(e.tx, tvy - 12);
        ctx.lineTo(e.tx, tvy - 5);
        ctx.moveTo(e.tx, tvy + 5);
        ctx.lineTo(e.tx, tvy + 12);
        ctx.stroke();
      }
      if (e.type === 'bomber') {
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.scale(e.dirX > 0 ? 1 : -1, 1);
        ctx.fillStyle = 'rgba(201,167,255,0.22)';
        ctx.beginPath();
        ctx.moveTo(26, 0);
        ctx.lineTo(4, -9);
        ctx.lineTo(-20, -6);
        ctx.lineTo(-26, 0);
        ctx.lineTo(-20, 6);
        ctx.lineTo(4, 9);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = hexA(col, 0.85);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = hexA(C.cyan, 0.85);
        ctx.fillRect(-4, -2, 8, 4);
        ctx.restore();
        return;
      }
      /* 본체 */
      var glow = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, 14);
      glow.addColorStop(0, hexA(col, 0.85));
      glow.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 14, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff2f4';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.type === 'child' ? 2.2 : 3.0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.type === 'child' ? 4.2 : 5.4, 0, TAU);
      ctx.globalAlpha = 0.35;
      ctx.fill();
      ctx.globalAlpha = 1;
      if (e.type === 'mirv') {
        ctx.strokeStyle = hexA(C.violet, 0.8);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 8 + Math.sin(tGlobal * 5 + e.seed) * 2, 0, TAU);
        ctx.stroke();
      }
      if (isSmart) {
        ctx.strokeStyle = hexA(C.pink, 0.65);
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(e.x, e.y, 9, tGlobal * 2, tGlobal * 2 + Math.PI * 1.2);
        ctx.stroke();
      }
      if (e.type === 'bomb') {
        ctx.strokeStyle = hexA(C.orange, 0.7);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(e.x - 3, e.y - 5);
        ctx.lineTo(e.x + 3, e.y + 5);
        ctx.stroke();
      }
    }

    function drawShot(s) {
      if (s.trail.length > 1) {
        for (var i = 1; i < s.trail.length; i++) {
          var a = i / s.trail.length;
          ctx.strokeStyle = 'rgba(109,255,171,' + (a * 0.7).toFixed(3) + ')';
          ctx.lineWidth = 1 + a * 2;
          ctx.beginPath();
          ctx.moveTo(s.trail[i - 1].x, s.trail[i - 1].y);
          ctx.lineTo(s.trail[i].x, s.trail[i].y);
          ctx.stroke();
        }
      }
      var g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 9);
      g.addColorStop(0, 'rgba(234,255,246,0.95)');
      g.addColorStop(0.4, 'rgba(109,255,171,0.55)');
      g.addColorStop(1, 'rgba(109,255,171,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f2fff9';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.4, 0, TAU);
      ctx.fill();
    }

    function drawShock(s) {
      var k = s.t / SHOCK_LIFE;
      var a = s.t < 0.28 ? 1 : Math.max(0, 1 - (s.t - 0.28) / (SHOCK_LIFE - 0.28));
      var fever = feverT > 0;
      ctx.strokeStyle = hexA(fever ? C.gold : C.cyan, 0.85 * a);
      ctx.lineWidth = 2.6 * (1 - k * 0.4);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = hexA(C.pink, 0.45 * a);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.74, 0, TAU);
      ctx.stroke();
      var g = ctx.createRadialGradient(s.x, s.y, s.r * 0.2, s.x, s.y, s.r);
      g.addColorStop(0, hexA(fever ? C.gold : C.cyan, 0.13 * a));
      g.addColorStop(0.7, hexA(C.violet, 0.07 * a));
      g.addColorStop(1, hexA(C.cyan, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();
    }

    function drawHUD() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(4,8,20,0.96)');
      g.addColorStop(1, 'rgba(4,8,20,0.62)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = 'rgba(52,230,255,0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(VW, HUD_H - 0.5);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = C.dim;
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('SCORE', 16, 18);
      ctx.fillStyle = C.ink;
      ctx.font = '800 24px ' + FONT;
      ctx.fillText(fmt(score), 16, 42);

      ctx.textAlign = 'center';
      ctx.fillStyle = C.dim;
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('WAVE', VW / 2, 16);
      ctx.fillStyle = C.cyan;
      ctx.font = '800 21px ' + FONT;
      ctx.fillText(String(wave), VW / 2, 40);
      /* 도시 6개 아이콘 */
      for (var i = 0; i < cities.length; i++) {
        var cx = VW / 2 - 33 + i * 13;
        ctx.fillStyle = cities[i].alive ? hexA(cities[i].hue ? C.pink : C.cyan, 0.9) : 'rgba(90,104,140,0.35)';
        ctx.fillRect(cx, 47, 7, 7);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = C.dim;
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('BEST', VW - 16, 18);
      ctx.fillStyle = C.gold;
      ctx.font = '800 20px ' + FONT;
      ctx.fillText(fmt(Math.max(bestScore, score)), VW - 16, 41);

      /* 콤보 · 피버 */
      var chipY = HUD_H + 8 + (feverT > 0 ? 26 : 0);
      if (streak > 1) {
        var cw = 16 + String(streak).length * 9 + 58;
        ctx.fillStyle = 'rgba(52,230,255,0.12)';
        rr(ctx, 16, chipY, cw, 24, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(52,230,255,0.45)';
        ctx.lineWidth = 1;
        rr(ctx, 16.5, chipY + 0.5, cw - 1, 23, 12);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillStyle = C.cyanSoft;
        ctx.font = '800 12px ' + FONT;
        ctx.fillText('\u26A1 ' + streak + ' COMBO', 26, chipY + 17);
        /* 게이지 */
        var gw = 34;
        ctx.fillStyle = 'rgba(52,230,255,0.18)';
        ctx.fillRect(26 + String(streak).length * 9 + 8, chipY + 9, gw, 6);
        ctx.fillStyle = C.gold;
        ctx.fillRect(26 + String(streak).length * 9 + 8, chipY + 9, gw * Math.min(1, streak / FEVER_STREAK), 6);
      }

      if (feverT > 0) {
        var fw = VW - 32;
        ctx.fillStyle = 'rgba(255,212,92,0.16)';
        rr(ctx, 16, HUD_H + 8, fw, 22, 11);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,212,92,0.28)';
        rr(ctx, 16, HUD_H + 8, fw * (feverT / FEVER_TIME), 22, 11);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,212,92,0.7)';
        ctx.lineWidth = 1;
        rr(ctx, 16.5, HUD_H + 8.5, fw - 1, 21, 11);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff6d8';
        ctx.font = '800 12px ' + FONT;
        ctx.fillText('\u26A1 AEGIS OVERDRIVE ' + feverT.toFixed(1) + 's', VW / 2, HUD_H + 24);
      }
    }

    function drawBanners() {
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var k = 1 - b.life / b.max;
        var a = b.life < 0.35 ? b.life / 0.35 : Math.min(1, k * 5);
        var y = 150 + i * 60 + (1 - Math.min(1, k * 4)) * -14;
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.fillStyle = hexA(b.col, 0.10);
        rr(ctx, VW / 2 - 180, y - 30, 360, 56, 16);
        ctx.fill();
        ctx.strokeStyle = hexA(b.col, 0.34);
        ctx.lineWidth = 1;
        rr(ctx, VW / 2 - 179.5, y - 29.5, 359, 55, 16);
        ctx.stroke();
        ctx.fillStyle = b.col;
        ctx.font = '800 22px ' + FONT;
        ctx.fillText(b.k, VW / 2, y - 3);
        ctx.fillStyle = C.cyanSoft;
        ctx.font = '600 12px ' + FONT;
        ctx.fillText(b.s, VW / 2, y + 15);
        ctx.globalAlpha = 1;
      }
      for (var t = 0; t < texts.length; t++) {
        var x = texts[t];
        var ta = Math.min(1, x.life / x.max * 1.6);
        ctx.globalAlpha = ta;
        ctx.textAlign = 'center';
        ctx.fillStyle = x.col;
        ctx.font = '800 ' + x.size + 'px ' + FONT;
        ctx.fillText(x.txt, x.x, x.y);
        ctx.globalAlpha = 1;
      }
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

      /* 별 반짝임 */
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        ctx.fillStyle = 'rgba(210,245,255,' + s.a.toFixed(2) + ')';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }

      /* 피버 비네트 */
      if (feverT > 0) {
        var vg = ctx.createRadialGradient(VW / 2, VH * 0.45, VH * 0.18, VW / 2, VH * 0.45, VH * 0.62);
        vg.addColorStop(0, 'rgba(255,212,92,0)');
        vg.addColorStop(1, 'rgba(255,212,92,' + (0.10 + 0.04 * Math.sin(tGlobal * 6)).toFixed(3) + ')');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, VW, VH);
      }

      for (var b = 0; b < bases.length; b++) { drawBase(bases[b]); }
      for (var c = 0; c < cities.length; c++) { drawCity(cities[c]); }

      for (var e = 0; e < enemies.length; e++) { drawEnemy(enemies[e]); }
      for (var sh = 0; sh < shots.length; sh++) { drawShot(shots[sh]); }
      for (var sk = 0; sk < shocks.length; sk++) { drawShock(shocks[sk]); }

      /* 링 */
      for (var r = 0; r < rings.length; r++) {
        var g2 = rings[r];
        var ra = 1 - g2.t / g2.life;
        ctx.strokeStyle = hexA(g2.col, 0.55 * ra);
        ctx.lineWidth = 2 * ra + 0.6;
        ctx.beginPath();
        ctx.arc(g2.x, g2.y, g2.r, 0, TAU);
        ctx.stroke();
      }

      /* 파티클 */
      for (var p = 0; p < parts.length; p++) {
        var pt = parts[p];
        var pa = Math.max(0, pt.life / pt.max);
        ctx.fillStyle = hexA(pt.col, pa);
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }

      /* 조준 크로스헤어 */
      if (pointerSeen && phase === 'play' && !paused) {
        ctx.strokeStyle = 'rgba(52,230,255,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(crossX, crossY, 9, 0, TAU);
        ctx.moveTo(crossX - 15, crossY);
        ctx.lineTo(crossX - 5, crossY);
        ctx.moveTo(crossX + 5, crossY);
        ctx.lineTo(crossX + 15, crossY);
        ctx.moveTo(crossX, crossY - 15);
        ctx.lineTo(crossX, crossY - 5);
        ctx.moveTo(crossX, crossY + 5);
        ctx.lineTo(crossX, crossY + 15);
        ctx.stroke();
      }

      drawBanners();
      drawHUD();

      if (flashT > 0) {
        ctx.fillStyle = 'rgba(' + flashCol + ',' + (flashA * 0.5).toFixed(3) + ')';
        ctx.fillRect(-12, -12, VW + 24, VH + 24);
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
    function onPointerDown(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      e.preventDefault();
      if (phase !== 'play' || over) { return; }
      crossX = p.x; crossY = p.y;
      pointerSeen = true;
      SFX.unlock();
      fireAt(p.x, p.y);
    }

    function onPointerMove(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      crossX = p.x; crossY = p.y;
      pointerSeen = true;
    }

    function onKeyDown(e) {
      if (destroyed || paused || phase !== 'play' || over) { return; }
      var k = e.key;
      var handled = true;
      var step = e.shiftKey ? 46 : 18;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { crossX = clamp(crossX - step, 8, VW - 8); pointerSeen = true; }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { crossX = clamp(crossX + step, 8, VW - 8); pointerSeen = true; }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { crossY = clamp(crossY - step, HUD_H + 12, GROUND_Y - 12); pointerSeen = true; }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { crossY = clamp(crossY + step, HUD_H + 12, GROUND_Y - 12); pointerSeen = true; }
      else if (k === ' ' || k === 'Enter' || k === 'Spacebar') { fireAt(crossX, crossY); }
      else { handled = false; }
      if (handled) { e.preventDefault(); }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-18. 점수 보고 ---------------- */
    function reportScore(force) {
      if (typeof A.setBest !== 'function') { return; }
      if (!force && score === lastReported) { return; }
      if (!force && tGlobal - reportT < 0.4) { pendingScore = score; return; }
      lastReported = score;
      reportT = tGlobal;
      pendingScore = -1;
      try {
        var isBest = A.setBest(Math.round(score));
        if (isBest) { bestScore = Math.max(bestScore, score); }
      } catch (e) { }
    }

    /* ---------------- 3-19. 생명주기 ---------------- */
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
      canvas.removeEventListener('pointermove', onPointerMove);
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
      cities = []; bases = []; enemies = []; shots = []; shocks = [];
      parts = []; rings = []; texts = []; banners = []; stars = []; skyline = [];
    }

    /* ---------------- 3-20. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui();
      started = true;
      resetRun();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () {
      SFX.ui();
      setPaused(false);
      started = true;
      resetRun();
    });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); started = true; resetRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildBackdrop();
    if (typeof A.best === 'number') { bestScore = A.best; }
    resetBoard();
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-21. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, wave: wave, score: score, best: Math.max(bestScore, score),
          streak: streak, maxStreak: maxStreak,
          fever: Math.round(feverT * 10) / 10,
          cities: aliveCities(), ammo: totalAmmo(),
          enemies: enemies.length, shots: shots.length, shock: shocks.length,
          paused: paused, over: over, started: started,
          fps: Math.round(fpsAvg),
          cross: { x: Math.round(crossX), y: Math.round(crossY) },
          waveBonus: waveBonus, lastBonus: lastWaveBonus
        };
      },
      __qaCities: function () {
        return cities.map(function (c) { return { i: c.i, x: c.x, y: c.y, alive: c.alive }; });
      },
      __qaBases: function () {
        return bases.map(function (b) { return { i: b.i, x: b.x, y: b.y, alive: b.alive, ammo: b.ammo, max: b.max }; });
      },
      __qaFire: function (x, y) { return fireAt(x, y); },
      __qaSpawn: function (type, x, y) {
        var t = type || 'normal';
        var e = makeEnemy(t, x == null ? rand(60, VW - 60) : x, y == null ? (t === 'bomber' ? 96 : 20) : y, {});
        return { type: e.type, x: e.x, y: e.y, tx: e.tx, ty: e.ty };
      },
      __qaKillAll: function () {
        var n = 0;
        for (var i = enemies.length - 1; i >= 0; i--) {
          if (enemies[i].alive) { killEnemy(enemies[i]); n++; }
        }
        return n;
      },
      __qaShock: function (x, y) { detonate(x, y); return this.__qa(); },
      __qaHitCity: function (i) { damageCity(i == null ? 0 : i); return this.__qa(); },
      __qaHitBase: function (i) { damageBase(i == null ? 0 : i); return this.__qa(); },
      __qaFever: function () { startFever(); return feverT; },
      __qaStreak: function (n) {
        streak = n || FEVER_STREAK;
        if (streak >= FEVER_STREAK) { startFever(); }
        return this.__qa();
      },
      __qaClearWave: function () { clearWave(); return this.__qa(); },
      __qaNextWave: function () { nextWave(); return this.__qa(); },
      __qaSetWave: function (n) { wave = Math.max(1, n || 1); fillAmmo(); prepareWave(); return wave; },
      __qaOver: function (why) { endRun(why || 'END'); return over; },
      __qaEnemies: function () {
        return enemies.map(function (e) { return { type: e.type, x: Math.round(e.x), y: Math.round(e.y), alive: e.alive }; });
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-missile',
    title: '네온 미사일 커맨드: 돔 디펜스',
    name: '네온 미사일 커맨드: 돔 디펜스',
    icon: '\uD83D\uDE80',
    genre: 'action',
    desc: '하단 6개의 네온 사이버 시티와 3개의 요격 기지를 지키는 클래식 미사일 커맨드. 하늘을 탭/클릭하면 가장 가까운 잔탄 기지에서 요격 미사일이 발사되어 목표 좌표에 확장되는 네온 플라즈마 충격파를 터뜨립니다. 일반 탄도 · 공중 분열 MIRV · 충격파를 회피하는 스마트 펄스 · 상공을 가로지르는 스텔스 폭격기까지 4종 탄두. 12연속 요격이면 ⚡ AEGIS OVERDRIVE 8초(충격파 1.45배 · 점수 2배 · 장전 가속). 웨이브 종료 시 남은 도시 ×100 + 요격탄 ×15 보너스, 3웨이브마다 도시 1개 복구, 6개 도시 전멸 시 게임 오버.',
    accents: ['#34e6ff', '#ff4fd8'],
    keywords: '미사일커맨드 미사일 요격 돔디펜스 디펜스 방어 슈팅 네온 아케이드 탄도 MIRV 폭격기 도시 기지 missile command dome defense intercept arcade',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
