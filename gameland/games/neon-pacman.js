/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON PACRUNNER — CYBER MAZE  (id: neon-pacman)
 * ----------------------------------------------------------------------------
 *  v5.5 신작 2호 (90번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 네온 사이버 미로에서 도트를 먹으며 4마리 네온 고스트를 따돌리고 역전 격추.
 *    · 스와이프 + 하단 4방향 D-패드 + 방향키 · 코너 턴 버퍼링(선입력).
 *    · 도트 전부 수집 → 스테이지 클리어(매 스테이지 새 미로 · 고스트 속도 상승).
 *    · ⚡ 파워 펠릿 7초 취약 → 연속 격추 200 → 400 → 800 → 1,600점 콤보.
 *    · 한 번에 3마리 이상 격추 또는 45초 내 웨이브 클리어 →
 *      🔥 HYPER CHOMP FEVER 8초(속도 부스트 · 점수 2배 · 무적 오라).
 *    · 보너스 사이버 칩(과일) · 하트 3개 · 좌우 워프 터널.
 *
 *  연출
 *    · 네온 더블 라인 미로(스테이지마다 프리렌더) · 도트 펄스 · 스피드 잔상
 *    · 고스트 격추 폭발 링 · 화면 흔들림 · 플래시 · 스코어 팝업 · 피버 오라
 *    · WebAudio 촙촙(교대 음) · 파워 사이렌 · 격추 아르페지오 · 클리어 멜로디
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

  var COLS = 15;
  var ROWS = 19;
  var TILE = 30;
  var MX = 15;                      /* 미로 좌상단 x */
  var MY = 96;                      /* 미로 좌상단 y */
  var MW = COLS * TILE;             /* 450 */
  var MH = ROWS * TILE;             /* 570 */
  var PAD_Y = 770;

  var WALL = 1;
  var OPEN = 0;
  var DOT = 2;
  var PELLET = 3;

  var PLAYER_SPEED = 6.15;
  var GHOST_SPEED = 5.05;
  var FRIGHT_TIME = 7.0;
  var FEVER_TIME = 8.0;
  var CHIP_LIFE = 9.0;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
  var EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";

  var C = {
    cyan: '#34e6ff', cyan2: '#c8faff', pink: '#ff4fd8', pink2: '#ffb8f0',
    lime: '#6dffab', gold: '#ffd45c', gold2: '#fff2b0', violet: '#a98bff',
    orange: '#ff9a4d', red: '#ff5470', white: '#eef9ff', ink: '#04060f',
    steel: '#9fb4d8', blue: '#4d7dff'
  };

  var GHOST_COLORS = ['#ff5470', '#ff4fd8', '#34e6ff', '#ff9a4d'];
  var GHOST_NAMES = ['BLAZE', 'VEX', 'GLITCH', 'EMBER'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function hexA(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substr(0, 2), 16);
    var g = parseInt(h.substr(2, 2), 16);
    var b = parseInt(h.substr(4, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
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
   * 1. WebAudio 신스 — 촙 · 사이렌 · 격추 · 피버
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
      var peak = o.gain == null ? 0.12 : o.gain;
      var atk = o.attack == null ? 0.005 : o.attack;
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
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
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
      chomp: function (alt) {
        tone({ freq: alt ? 320 : 210, to: alt ? 210 : 320, dur: 0.055, type: 'square', gain: 0.055 });
      },
      pellet: function () {
        [220, 330, 440, 660].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'square', gain: 0.07, delay: i * 0.05 });
        });
      },
      siren: function (hi) {
        tone({ freq: hi ? 520 : 380, to: hi ? 380 : 520, dur: 0.22, type: 'sawtooth', gain: 0.045 });
      },
      eatGhost: function (combo) {
        var base = 300 * Math.pow(1.26, Math.min(4, combo || 0));
        [1, 1.5, 2].forEach(function (m, i) {
          tone({ freq: base * m, dur: 0.16, type: 'triangle', gain: 0.10, delay: i * 0.055 });
        });
        noise(0.16, 0.06, 2200, 1.0);
      },
      fever: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'square', gain: 0.05, delay: i * 0.055 });
          tone({ freq: f * 2, dur: 0.16, type: 'sine', gain: 0.045, delay: i * 0.055 + 0.012 });
        });
        noise(0.55, 0.05, 2400, 0.9);
      },
      chip: function () {
        [880, 1174, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.13, type: 'sine', gain: 0.09, delay: i * 0.05 });
        });
      },
      clear: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.30, type: 'triangle', gain: 0.10, delay: i * 0.09 });
        });
      },
      death: function () {
        [620, 520, 420, 320, 240, 160].forEach(function (f, i) {
          tone({ freq: f, to: f * 0.8, dur: 0.22, type: 'sawtooth', gain: 0.08, delay: i * 0.10 });
        });
        noise(0.5, 0.07, 500, 0.6, 0.3);
      },
      over: function () {
        [392, 330, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.34, type: 'square', gain: 0.07, delay: i * 0.14 });
        });
      },
      warn: function () {
        tone({ freq: 880, to: 620, dur: 0.14, type: 'square', gain: 0.055 });
      },
      ui: function () {
        tone({ freq: 760, to: 980, dur: 0.06, type: 'triangle', gain: 0.075 });
      }
    };
  }

  /* ==========================================================================
   * 2. 프리뷰 (허브 카드용 미로 + 고스트)
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#04061a');
    g.addColorStop(0.5, '#081226');
    g.addColorStop(1, '#0a0618');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var rg = c2.createRadialGradient(w * 0.5, h * 0.55, 4, w * 0.5, h * 0.55, w * 0.75);
    rg.addColorStop(0, 'rgba(52,230,255,0.13)');
    rg.addColorStop(0.6, 'rgba(255,79,216,0.07)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c2.fillStyle = rg;
    c2.fillRect(0, 0, w, h);
    c2.restore();

    /* 타이틀 */
    c2.save();
    c2.textAlign = 'center';
    c2.fillStyle = 'rgba(238,249,255,0.94)';
    c2.font = '700 ' + Math.max(9, w * 0.052) + 'px ' + FONT;
    c2.fillText('NEON PACRUNNER', w / 2, h * 0.15);
    c2.fillStyle = 'rgba(52,230,255,0.85)';
    c2.fillRect(w * 0.34, h * 0.185, w * 0.32, 1.4);
    c2.restore();

    /* 네온 미로 라인 — 중간 밴드 */
    var cols = 7, rows = 4;
    var top = h * 0.26;
    var bandH = h * 0.56;
    var tw = w / cols, th = bandH / rows;
    c2.save();
    c2.strokeStyle = 'rgba(52,230,255,0.38)';
    c2.lineWidth = Math.max(1, w * 0.0055);
    c2.shadowColor = 'rgba(52,230,255,0.7)';
    c2.shadowBlur = 7;
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var hsh = (x * 31 + y * 17) % 5;
        if (hsh < 2) { continue; }
        c2.strokeRect(x * tw + tw * 0.16, top + y * th + th * 0.16, tw * 0.68, th * 0.68);
      }
    }
    c2.restore();

    /* 도트 */
    for (var i = 0; i < 22; i++) {
      var dx = (i * 43.7) % (w * 0.86) + w * 0.07;
      var dy = (i * 29.3) % bandH + top + bandH * 0.06;
      var pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * 3 + i));
      c2.fillStyle = 'rgba(200,250,255,' + (0.20 + 0.5 * pulse).toFixed(3) + ')';
      c2.beginPath();
      c2.arc(dx, dy, w * 0.006, 0, TAU);
      c2.fill();
    }

    /* 팩맨 */
    var px = w * 0.5 + Math.sin(t * 1.3) * w * 0.14;
    var py = top + bandH * 0.62;
    var mouth = 0.20 + 0.28 * Math.abs(Math.sin(t * 5.5));
    var pr = w * 0.062;
    c2.save();
    c2.translate(px, py);
    c2.fillStyle = '#ffd45c';
    c2.shadowColor = '#ffd45c';
    c2.shadowBlur = 14;
    c2.beginPath();
    c2.moveTo(0, 0);
    c2.arc(0, 0, pr, mouth * Math.PI, (2 - mouth) * Math.PI);
    c2.closePath();
    c2.fill();
    c2.restore();

    /* 고스트 2 */
    for (var k = 0; k < 2; k++) {
      var gx = w * (0.27 + k * 0.46) + Math.sin(t * 1.6 + k * 2) * w * 0.025;
      var gy = top + bandH * 0.24 + Math.cos(t * 1.2 + k) * h * 0.02;
      drawPreviewGhost(c2, gx, gy, w * 0.052, k === 0 ? '#ff5470' : '#34e6ff', t + k);
    }
  }

  function drawPreviewGhost(g, x, y, r, col, t) {
    g.save();
    g.translate(x, y);
    g.fillStyle = col;
    g.shadowColor = col;
    g.shadowBlur = 12;
    g.beginPath();
    g.arc(0, -r * 0.15, r, Math.PI, 0);
    g.lineTo(r, r * 0.72);
    for (var i = 0; i < 3; i++) {
      var x1 = r - (i * 2 + 1) * (r * 2 / 6);
      g.quadraticCurveTo(x1 + r / 6, r * 0.42 + Math.sin(t * 6 + i) * r * 0.1, x1, r * 0.72);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#f4fbff';
    g.beginPath();
    g.arc(-r * 0.34, -r * 0.18, r * 0.29, 0, TAU);
    g.arc(r * 0.34, -r * 0.18, r * 0.29, 0, TAU);
    g.fill();
    g.fillStyle = '#0a1030';
    g.beginPath();
    g.arc(-r * 0.34 + r * 0.08, -r * 0.18, r * 0.14, 0, TAU);
    g.arc(r * 0.34 + r * 0.08, -r * 0.18, r * 0.14, 0, TAU);
    g.fill();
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
      '.npc-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.npc-host [hidden]{display:none !important;}',
      '.npc-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.npc-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(52,230,255,0.16),',
      'rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));overflow:auto;}',
      '.npc-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(11,24,52,0.97),rgba(7,5,20,0.99));',
      'border:1.5px solid rgba(52,230,255,0.40);box-shadow:0 0 38px rgba(52,230,255,0.13),0 0 74px rgba(255,79,216,0.10);}',
      '.npc-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(52,230,255,0.8));}',
      '.npc-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#34e6ff,#ffd45c,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.npc-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#9fd8e8;opacity:0.88;}',
      '.npc-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f4;}',
      '.npc-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b6c6d8;}',
      '.npc-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.npc-rules b{color:#34e6ff;font-weight:700;flex:0 0 56px;}',
      '.npc-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#06131a;cursor:pointer;',
      'background:linear-gradient(90deg,#34e6ff,#6dffab 55%,#ffd45c);box-shadow:0 6px 24px rgba(52,230,255,0.26);}',
      '.npc-btn:active{transform:scale(0.965);}',
      '.npc-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(52,230,255,0.4);',
      'background:rgba(52,230,255,0.08);color:#cdf3ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.npc-btn2:active{transform:scale(0.97);}',
      '.npc-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8798ae;}',
      '.npc-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.npc-stat{padding:9px 6px;border-radius:12px;background:rgba(52,230,255,0.07);border:1px solid rgba(52,230,255,0.2);}',
      '.npc-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#9fd8e8;}',
      '.npc-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.npc-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#c8faff;}',
      '.npc-over-title.hot{background:linear-gradient(90deg,#34e6ff,#ffd45c,#ff4fd8);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.npc-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#c8faff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(52,230,255,0.45);}',
      '.npc-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.npc-veil{padding:6px;}',
      '.npc-card{padding:10px 14px 9px;border-radius:16px;}',
      '.npc-ico{font-size:26px;}',
      '.npc-title{font-size:18px;}',
      '.npc-sub{font-size:8px;letter-spacing:1.5px;}',
      '.npc-desc{display:none;}',
      '.npc-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.npc-rules li{margin-bottom:0;}',
      '.npc-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.npc-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.npc-note{display:none;}',
      '.npc-stats{gap:5px;margin-top:8px;}',
      '.npc-stat{padding:5px 4px;}',
      '.npc-stat span{font-size:8.5px;}',
      '.npc-stat strong{font-size:15px;}',
      '.npc-over-title{font-size:18px;}',
      '.npc-scoreline{margin-top:4px;font-size:19px;}',
      '.npc-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-npc-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'npc-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'npc-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'npc-veil');
    var startCard = el('div', 'npc-card');
    startCard.appendChild(el('div', 'npc-ico', '\uD83D\uDC7B'));
    startCard.appendChild(el('div', 'npc-title', '네온 팩러너'));
    startCard.appendChild(el('div', 'npc-sub', 'CYBER MAZE · NEON PACRUNNER'));
    startCard.appendChild(el('div', 'npc-desc',
      '네온 사이버 미로의 도트를 전부 먹으면 클리어. 4마리 네온 고스트를 피해 달리고, ' +
      '⚡ 파워 펠릿을 먹으면 7초 동안 역전 — 연속 격추로 1,600점까지 쌓으세요.'));
    var rules = el('ul', 'npc-rules');
    var ruleData = [
      ['조작', '스와이프 · D-패드 · 방향키'],
      ['도트', '전부 먹으면 스테이지 클리어'],
      ['펠릿', '7초 취약 · 200→1,600 콤보'],
      ['피버', '3마리 격추/45초 클리어 → 8초 무적'],
      ['보너스', '사이버 칩 +500 · 하트 3개']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'npc-btn', '\u25B6 미로 진입');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'npc-note', '스테이지마다 새 미로 · 고스트 가속'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'npc-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'npc-card');
    pauseCard.appendChild(el('div', 'npc-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'npc-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'npc-desc', '고스트가 멈췄습니다. 숨을 고르고 다시 달리세요.'));
    var resumeBtn = el('button', 'npc-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'npc-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'npc-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 스테이지 클리어 ---------------- */
    var clearVeil = el('div', 'npc-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'npc-card');
    clearCard.appendChild(el('div', 'npc-ico', '\uD83C\uDF1F'));
    var clearTitle = el('div', 'npc-over-title hot', 'MAZE CLEAR');
    clearCard.appendChild(clearTitle);
    clearCard.appendChild(el('div', 'npc-sub', 'NEON PACRUNNER · NEXT MAZE'));
    var clearLine = el('div', 'npc-scoreline', '+0');
    clearCard.appendChild(clearLine);
    var clearStats = el('div', 'npc-stats');
    var clearRefs = {};
    var clearDefs = [['SCORE', 'score'], ['STAGE', 'stage'], ['CHIPS', 'chips'], ['GHOSTS', 'ghosts']];
    for (var ci = 0; ci < clearDefs.length; ci++) {
      var cst = el('div', 'npc-stat');
      cst.appendChild(el('span', '', clearDefs[ci][0]));
      var csv = el('strong', '', '0');
      cst.appendChild(csv);
      clearStats.appendChild(cst);
      clearRefs[clearDefs[ci][1]] = csv;
    }
    clearCard.appendChild(clearStats);
    var clearNextBtn = el('button', 'npc-btn', '\u25B6 다음 미로');
    clearNextBtn.type = 'button';
    clearCard.appendChild(clearNextBtn);
    var clearEndBtn = el('button', 'npc-btn2', '\uD83C\uDFC1 여기서 마치기');
    clearEndBtn.type = 'button';
    clearCard.appendChild(clearEndBtn);
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 3-5. 결과 화면 ---------------- */
    var overVeil = el('div', 'npc-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'npc-card gm-result-card');
    overCard.appendChild(el('div', 'npc-ico', '\uD83D\uDC7B'));
    var overTitle = el('div', 'npc-over-title', 'PACRUN COMPLETE');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'npc-sub', 'NEON PACRUNNER · CYBER MAZE'));
    var overScoreLine = el('div', 'npc-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'npc-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['GHOSTS', 'ghosts']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'npc-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'npc-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'npc-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'npc-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-6. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';               /* ready | play | dying | clear | over */

    var score = 0;
    var bestScore = 0;
    var stage = 1;
    var lives = 3;
    var dotsLeft = 0;
    var dotsTotal = 0;
    var dotsEaten = 0;
    var ghostsEaten = 0;
    var stageGhosts = 0;
    var chips = 0;

    var frightened = 0;
    var ghostCombo = 0;
    var feverT = 0;
    var feverDur = FEVER_TIME;
    var feverFlash = 0;

    var stageStartT = 0;
    var stageTime = 0;

    var grid = [];
    var tunnelRow = 9;
    var mazeCvs = null;
    var mazeCtx = null;
    var dotPulse = 0;

    var player = null;
    var ghosts = [];
    var spawn = { x: 7, y: 13 };
    var chip = null;
    var chipTile = { x: 7, y: 9 };
    var chipSpawned = [false, false];

    var fxParts = [];
    var fxRings = [];
    var fxTexts = [];
    var banners = [];
    var trail = [];

    var shakeT = 0;
    var shakeDur = 0.3;
    var shakeMag = 0;
    var flashT = 0;
    var flashDur = 0.3;
    var flashA = 0;
    var flashCol = '52,230,255';

    var dyingT = 0;
    var clearT = 0;
    var invulnT = 0;
    var chompAlt = false;
    var sirenT = 0;

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60;
    var fpsFrames = 0;
    var fpsAcc = 0;

    var lastReported = -1;
    var reportT = 0;
    var backdrop = null;
    var glowSprite = null;

    function buildGlowSprite() {
      var cvs = document.createElement('canvas');
      cvs.width = 128;
      cvs.height = 128;
      var g = cvs.getContext('2d');
      var rg = g.createRadialGradient(64, 64, 3, 64, 64, 62);
      rg.addColorStop(0, 'rgba(255,255,255,0.85)');
      rg.addColorStop(0.4, 'rgba(255,255,255,0.22)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, 128, 128);
      return cvs;
    }

    var swipeStart = null;
    var dpadDown = null;

    var HIT_DPAD = {
      up: { x: 214, y: PAD_Y - 58, w: 52, h: 52 },
      down: { x: 214, y: PAD_Y + 58, w: 52, h: 52 },
      left: { x: 214 - 58, y: PAD_Y, w: 52, h: 52 },
      right: { x: 214 + 58, y: PAD_Y, w: 52, h: 52 }
    };
    /* D-패드 중심 보정(480 폭 기준 가운데) */
    var DPAD_C = 240;
    HIT_DPAD = {
      up: { x: DPAD_C - 24, y: 700, w: 48, h: 48 },
      down: { x: DPAD_C - 24, y: 792, w: 48, h: 48 },
      left: { x: DPAD_C - 74, y: 746, w: 48, h: 48 },
      right: { x: DPAD_C + 26, y: 746, w: 48, h: 48 }
    };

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

    /* ---------------- 3-8. 미로 생성 ---------------- */
    function genMaze() {
      var g = [];
      var x, y;
      for (y = 0; y < ROWS; y++) {
        var row = [];
        for (x = 0; x < COLS; x++) { row.push(WALL); }
        g.push(row);
      }
      var cw = 7, ch = 9;
      var vis = [];
      for (y = 0; y < ch; y++) {
        var vrow = [];
        for (x = 0; x < cw; x++) { vrow.push(false); }
        vis.push(vrow);
      }
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      var stack = [[0, 0]];
      vis[0][0] = true;
      g[1][1] = OPEN;
      var guard = 0;
      while (stack.length && guard++ < 2000) {
        var cur = stack[stack.length - 1];
        var cx = cur[0], cy = cur[1];
        var opts = [];
        for (var d = 0; d < 4; d++) {
          var nx = cx + dirs[d][0], ny = cy + dirs[d][1];
          if (nx >= 0 && nx < cw && ny >= 0 && ny < ch && !vis[ny][nx]) { opts.push([nx, ny, dirs[d]]); }
        }
        if (!opts.length) { stack.pop(); continue; }
        var pick = opts[Math.floor(Math.random() * opts.length)];
        var tx = cx * 2 + 1, ty = cy * 2 + 1;
        var ddx = pick[2][0], ddy = pick[2][1];
        g[ty + ddy][tx + ddx] = OPEN;
        g[pick[1] * 2 + 1][pick[0] * 2 + 1] = OPEN;
        vis[pick[1]][pick[0]] = true;
        stack.push([pick[0], pick[1]]);
      }

      /* 루프 추가 — 완벽 미로는 막다른 길이 너무 많아 고스트에 잡히기만 한다 */
      for (y = 1; y < ROWS - 1; y++) {
        for (x = 1; x < COLS - 1; x++) {
          if (g[y][x] !== WALL) { continue; }
          var lr = g[y][x - 1] !== WALL && g[y][x + 1] !== WALL;
          var ud = g[y - 1][x] !== WALL && g[y + 1][x] !== WALL;
          if (lr !== ud && Math.random() < 0.40) { g[y][x] = OPEN; }
        }
      }

      /* 막다른 길 일부 정리 */
      for (y = 2; y < ROWS - 2; y++) {
        for (x = 2; x < COLS - 2; x++) {
          if (g[y][x] === WALL) { continue; }
          var nb = 0;
          if (g[y][x - 1] !== WALL) { nb++; }
          if (g[y][x + 1] !== WALL) { nb++; }
          if (g[y - 1][x] !== WALL) { nb++; }
          if (g[y + 1][x] !== WALL) { nb++; }
          if (nb <= 1 && Math.random() < 0.9) {
            var cand = [];
            if (x > 2 && g[y][x - 1] === WALL) { cand.push([x - 1, y]); }
            if (x < COLS - 3 && g[y][x + 1] === WALL) { cand.push([x + 1, y]); }
            if (y > 2 && g[y - 1][x] === WALL) { cand.push([x, y - 1]); }
            if (y < ROWS - 3 && g[y + 1][x] === WALL) { cand.push([x, y + 1]); }
            if (cand.length) {
              var c = cand[Math.floor(Math.random() * cand.length)];
              g[c[1]][c[0]] = OPEN;
            }
          }
        }
      }

      /* 터널 행 */
      tunnelRow = 9;
      g[tunnelRow][0] = OPEN;
      g[tunnelRow][COLS - 1] = OPEN;

      /* 도트 채우기 */
      for (y = 0; y < ROWS; y++) {
        for (x = 0; x < COLS; x++) {
          if (g[y][x] === OPEN) { g[y][x] = DOT; }
        }
      }
      g[tunnelRow][0] = OPEN;
      g[tunnelRow][COLS - 1] = OPEN;

      /* 파워 펠릿 4개 */
      g[1][1] = PELLET;
      g[1][COLS - 2] = PELLET;
      g[ROWS - 2][1] = PELLET;
      g[ROWS - 2][COLS - 2] = PELLET;

      /* 스폰 · 고스트 자리 · 칩 자리는 도트 없음 */
      spawn = { x: 7, y: 13 };
      if (g[spawn.y][spawn.x] === WALL) { spawn = nearestOpen(g, spawn.x, spawn.y); }
      g[spawn.y][spawn.x] = OPEN;

      var center = { x: 7, y: 9 };
      if (g[center.y][center.x] === WALL) { center = nearestOpen(g, center.x, center.y); }
      chipTile = { x: center.x, y: center.y };

      return g;
    }

    function nearestOpen(g, x, y) {
      for (var r = 1; r < 8; r++) {
        for (var dy = -r; dy <= r; dy++) {
          for (var dx = -r; dx <= r; dx++) {
            var nx = x + dx, ny = y + dy;
            if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && g[ny][nx] !== WALL) { return { x: nx, y: ny }; }
          }
        }
      }
      return { x: 1, y: 1 };
    }

    function walkable(x, y) {
      if (y < 0 || y >= ROWS) { return false; }
      if (x < 0) { x = COLS - 1; }
      if (x >= COLS) { x = 0; }
      return grid[y][x] !== WALL;
    }

    function tileOpen(x, y) {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) { return false; }
      return grid[y][x] !== WALL;
    }

    function countDots() {
      var n = 0;
      for (var y = 0; y < ROWS; y++) {
        for (var x = 0; x < COLS; x++) {
          if (grid[y][x] === DOT || grid[y][x] === PELLET) { n++; }
        }
      }
      return n;
    }

    /* ---------------- 3-9. 엔티티 ---------------- */
    function makeEntity(x, y) {
      return { tx: x, ty: y, dir: { x: 0, y: 0 }, prog: 0 };
    }

    function buildGhosts() {
      ghosts = [];
      var pool = [];
      for (var y = 1; y < ROWS - 1; y++) {
        for (var x = 1; x < COLS - 1; x++) {
          if (grid[y][x] === WALL) { continue; }
          var d = Math.abs(x - chipTile.x) + Math.abs(y - chipTile.y);
          if (d <= 5 && Math.abs(x - spawn.x) + Math.abs(y - spawn.y) > 2) {
            pool.push({ x: x, y: y, d: d });
          }
        }
      }
      pool.sort(function (a, b) { return a.d - b.d; });
      var spread = [];
      for (var pi = 0; pi < pool.length && spread.length < 4; pi++) {
        var okSpot = true;
        for (var sj = 0; sj < spread.length; sj++) {
          if (Math.abs(spread[sj].x - pool[pi].x) + Math.abs(spread[sj].y - pool[pi].y) < 2) { okSpot = false; break; }
        }
        if (okSpot) { spread.push(pool[pi]); }
      }
      pool = spread.length ? spread : pool;
      var corners = [
        { x: 1, y: 1 }, { x: COLS - 2, y: 1 },
        { x: 1, y: ROWS - 2 }, { x: COLS - 2, y: ROWS - 2 }
      ];
      for (var i = 0; i < 4; i++) {
        var spot = pool.length ? pool[Math.min(pool.length - 1, i)] : { x: 7, y: 9 };
        var g = makeEntity(spot.x, spot.y);
        g.home = { x: spot.x, y: spot.y };
        g.color = GHOST_COLORS[i];
        g.name = GHOST_NAMES[i];
        g.houseT = 0.5 + i * 0.8;
        g.eaten = false;
        g.fright = 0;
        g.dir = { x: (i % 2 ? -1 : 1), y: 0 };
        g.corner = corners[i];
        g.wob = Math.random() * TAU;
        ghosts.push(g);
      }
    }

    function resetPositions() {
      player = makeEntity(spawn.x, spawn.y);
      player.dir = { x: 0, y: 0 };
      player.prog = 0;
      buildGhosts();
      frightened = 0;
      ghostCombo = 0;
      chip = null;
      trail.length = 0;
      invulnT = 1.4;
      gPhase = 'scatter';
      gPhaseT = 6.5;
      chaseWave = 0;
    }

    var gPhase = 'scatter';
    var gPhaseT = 5.5;
    var chaseWave = 0;

    function startStage(n) {
      stage = n;
      var tries = 0;
      do {
        grid = genMaze();
        tries++;
      } while (countDots() < 96 && tries < 30);
      dotsTotal = countDots();
      dotsLeft = dotsTotal;
      dotsEaten = 0;
      stageGhosts = 0;
      chipSpawned = [false, false];
      chip = null;
      stageTime = 0;
      stageStartT = tGlobal;
      frightened = 0;
      ghostCombo = 0;
      feverT = 0;
      mazeCvs = buildMazeCanvas();
      resetPositions();
      if (pendingFever) {
        pendingFever = false;
        feverT = feverDur;
        feverFlash = 1;
        addBanner('\uD83D\uDD25 SPEED CLEAR BONUS', '다음 미로 HYPER CHOMP FEVER 8초', C.gold, 2.0);
        SFX.fever();
      }
      phase = 'play';
      clearVeil.hidden = true;
      overVeil.hidden = true;
      addBanner('MAZE ' + n, '도트 ' + dotsTotal + '개 \u00B7 고스트 4', C.cyan, 1.7);
    }

    var pendingFever = false;

    /* ---------------- 3-10. 이동 ---------------- */
    function entityPos(e) {
      var x = e.tx + e.dir.x * e.prog;
      var y = e.ty + e.dir.y * e.prog;
      if (x < -0.5) { x += COLS; }
      if (x > COLS - 0.5) { x -= COLS; }
      return { x: x, y: y };
    }

    function wrapTile(e) {
      if (e.tx < 0) { e.tx = COLS - 1; }
      if (e.tx >= COLS) { e.tx = 0; }
    }

    function setWant(dx, dy) {
      if (!player) { return; }
      if (phase !== 'play') { return; }
      var w = { x: dx, y: dy };
      /* 즉시 반전 */
      if (w.x === -player.dir.x && w.y === -player.dir.y && (player.dir.x || player.dir.y)) {
        player.tx += player.dir.x;
        player.ty += player.dir.y;
        wrapTile(player);
        player.dir = w;
        player.prog = 1 - player.prog;
        return;
      }
      player.want = w;
      if (player.dir.x === 0 && player.dir.y === 0 && walkable(player.tx + w.x, player.ty + w.y)) {
        player.dir = w;
        player.prog = 0;
      }
    }

    function choosePlayerDir() {
      var w = player.want;
      if (w && (w.x || w.y) && walkable(player.tx + w.x, player.ty + w.y)) {
        player.dir = { x: w.x, y: w.y };
        return;
      }
      if (!walkable(player.tx + player.dir.x, player.ty + player.dir.y)) {
        player.dir = { x: 0, y: 0 };
      }
    }

    function ghostTarget(g) {
      if (g.eaten) { return g.home; }
      if (gPhase === 'scatter') { return g.corner; }
      var px = player.tx, py = player.ty;
      var pd = player.dir;
      if (g === ghosts[0]) { return { x: px, y: py }; }
      if (g === ghosts[1]) { return { x: px + pd.x * 4, y: py + pd.y * 4 }; }
      if (g === ghosts[2]) {
        var rot = { x: -pd.y, y: pd.x };
        return { x: px + rot.x * 3 + pd.x * 2, y: py + rot.y * 3 + pd.y * 2 };
      }
      return { x: px - pd.x * 3, y: py - pd.y * 3 };
    }

    function chooseGhostDir(g) {
      var opts = [];
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < 4; d++) {
        if (walkable(g.tx + dirs[d][0], g.ty + dirs[d][1])) { opts.push(dirs[d]); }
      }
      if (!opts.length) { g.dir = { x: 0, y: 0 }; return; }
      var rev = { x: -g.dir.x, y: -g.dir.y };
      var list = [];
      for (var i = 0; i < opts.length; i++) {
        if (opts[i][0] === rev.x && opts[i][1] === rev.y) { continue; }
        list.push(opts[i]);
      }
      if (!list.length) { list = opts; }

      if (g.fright > 0 && !g.eaten) {
        var r = list[Math.floor(Math.random() * list.length)];
        g.dir = { x: r[0], y: r[1] };
        return;
      }
      var tgt = ghostTarget(g);
      var best = list[0];
      var bestD = Infinity;
      for (var k = 0; k < list.length; k++) {
        var nx = g.tx + list[k][0], ny = g.ty + list[k][1];
        var dx = nx - tgt.x, dy = ny - tgt.y;
        var dd = dx * dx + dy * dy;
        if (dd < bestD) { bestD = dd; best = list[k]; }
      }
      g.dir = { x: best[0], y: best[1] };
    }

    function advanceEntity(e, speed, dt, onTile) {
      if (!e.dir.x && !e.dir.y) { e.prog = 0; return; }
      e.prog += speed * dt;
      var guard = 0;
      while (e.prog >= 1 && guard++ < 6) {
        e.prog -= 1;
        e.tx += e.dir.x;
        e.ty += e.dir.y;
        wrapTile(e);
        if (onTile) { onTile(e); }
        if (e === player) { choosePlayerDir(); } else { chooseGhostDir(e); }
        if (!e.dir.x && !e.dir.y) { e.prog = 0; break; }
      }
    }

    /* ---------------- 3-11. 점수 · 연출 헬퍼 ---------------- */
    function reportScore(force) {
      if (typeof A.setBest !== 'function') { return; }
      var v = Math.round(score);
      if (!force && (v === lastReported || reportT > 0)) { return; }
      if (!force && v - lastReported < 30) { return; }
      lastReported = v;
      reportT = 0.4;
      try { A.setBest(v); } catch (e) { }
    }

    function shake(dur, mag) { shakeDur = dur; shakeT = dur; shakeMag = mag; }
    function flash(col, a, dur) { flashCol = col; flashA = a; flashDur = dur; flashT = dur; }

    function addText(x, y, txt, col, size, life) {
      fxTexts.push({ x: x, y: y, txt: txt, col: col || C.gold, size: size || 18, t: 0, dur: life || 1.0, vy: -52 });
      if (fxTexts.length > 26) { fxTexts.shift(); }
    }
    function addBanner(txt, sub, col, life) {
      banners.push({ txt: txt, sub: sub || '', col: col || C.cyan, t: 0, dur: life || 1.7 });
      if (banners.length > 3) { banners.shift(); }
    }
    function burst(x, y, col, n, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        var v = spd * (0.3 + Math.random() * 0.9);
        fxParts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: 0.4 + Math.random() * 0.5, t: 0, col: col,
          size: 1.5 + Math.random() * 2.8, grav: 60
        });
      }
      if (fxParts.length > 300) { fxParts.splice(0, fxParts.length - 300); }
    }
    function addRing(x, y, col, r0, r1, dur) {
      fxRings.push({ x: x, y: y, col: col, r0: r0, r1: r1, t: 0, dur: dur || 0.45 });
      if (fxRings.length > 18) { fxRings.shift(); }
    }

    function tileCenter(tx, ty) {
      return { x: MX + (tx + 0.5) * TILE, y: MY + (ty + 0.5) * TILE };
    }

    /* ---------------- 3-12. 먹기 · 피버 ---------------- */
    function addScore(n) {
      var v = Math.round(n * (feverT > 0 ? 2 : 1));
      score += v;
      reportScore(false);
      return v;
    }

    function onPlayerTile(e) {
      if (phase !== 'play') { return; }
      var x = e.tx, y = e.ty;
      if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
        var v = grid[y][x];
        if (v === DOT) {
          grid[y][x] = OPEN;
          eraseDot(x, y);
          dotsLeft--;
          dotsEaten++;
          var got = addScore(10);
          var p = tileCenter(x, y);
          chompAlt = !chompAlt;
          SFX.chomp(chompAlt);
          burst(p.x, p.y, C.cyan, 3, 60);
          if (dotsEaten % 17 === 0) { addText(p.x, p.y, '+' + got, C.cyan2, 13, 0.7); }
        } else if (v === PELLET) {
          grid[y][x] = OPEN;
          dotsLeft--;
          dotsEaten++;
          var gp = addScore(50);
          var pp = tileCenter(x, y);
          frightened = FRIGHT_TIME;
          ghostCombo = 0;
          for (var i = 0; i < ghosts.length; i++) {
            if (!ghosts[i].eaten) {
              ghosts[i].fright = FRIGHT_TIME;
              ghosts[i].dir = { x: -ghosts[i].dir.x, y: -ghosts[i].dir.y };
            }
          }
          SFX.pellet();
          addBanner('\u26A1 POWER PELLET', '7초간 고스트 취약 \u00B7 연속 격추 200\u21921,600', C.cyan, 1.6);
          addRing(pp.x, pp.y, C.cyan, 8, 140, 0.65);
          burst(pp.x, pp.y, C.cyan, 26, 210);
          flash('52,230,255', 0.14, 0.36);
          shake(0.22, 4);
          addText(pp.x, pp.y - 14, '+' + gp, C.cyan2, 17, 1.0);
        }
      }

      if (chip && chip.x === x && chip.y === y) {
        var cp = tileCenter(x, y);
        var cg = addScore(500);
        chips++;
        chip = null;
        SFX.chip();
        burst(cp.x, cp.y, C.gold, 26, 200);
        addRing(cp.x, cp.y, C.gold, 8, 96, 0.5);
        addText(cp.x, cp.y - 16, '+' + cg + ' CHIP', C.gold, 18, 1.1);
        return;
      }

      /* 칩 스폰 */
      var ratio = dotsTotal ? dotsEaten / dotsTotal : 0;
      if (ratio >= 0.40 && !chipSpawned[0]) {
        chipSpawned[0] = true;
        chip = { x: chipTile.x, y: chipTile.y, t: 0, max: CHIP_LIFE };
        addBanner('\uD83D\uDC8E CYBER CHIP', '중앙에 보너스 칩 등장 (+500)', C.gold, 1.6);
        SFX.chip();
      } else if (ratio >= 0.75 && !chipSpawned[1]) {
        chipSpawned[1] = true;
        chip = { x: chipTile.x, y: chipTile.y, t: 0, max: CHIP_LIFE };
        addBanner('\uD83D\uDC8E CYBER CHIP', '두 번째 보너스 칩 (+500)', C.gold, 1.6);
        SFX.chip();
      }

      if (dotsLeft <= 0) { stageClear(); }
    }

    function startFever() {
      feverT = feverDur;
      feverFlash = 1;
      SFX.fever();
      flash('255,212,92', 0.18, 0.5);
      shake(0.3, 6);
      addBanner('\uD83D\uDD25 HYPER CHOMP FEVER', '8초 \u00B7 속도 부스트 \u00B7 점수 2배 \u00B7 무적', C.gold, 2.0);
      var p = entityPos(player);
      addRing(MX + (p.x + 0.5) * TILE, MY + (p.y + 0.5) * TILE, C.gold, 10, 200, 0.8);
    }

    function eatGhost(g) {
      var p = entityPos(g);
      var px = MX + (p.x + 0.5) * TILE;
      var py = MY + (p.y + 0.5) * TILE;
      ghostCombo++;
      stageGhosts++;
      ghostsEaten++;
      var value = feverT > 0 && !(g.fright > 0) ? 400 : Math.min(1600, 200 * Math.pow(2, Math.max(0, ghostCombo - 1)));
      var got = addScore(value);
      g.eaten = true;
      g.fright = 0;
      g.houseT = 0;
      SFX.eatGhost(ghostCombo - 1);
      burst(px, py, GHOST_COLORS[ghosts.indexOf(g)] || C.pink, 26, 230);
      addRing(px, py, C.gold, 8, 92, 0.5);
      addText(px, py - 18, '+' + got + (ghostCombo > 1 ? ' \u00D7' + ghostCombo : ''), C.gold, 19, 1.1);
      shake(0.18, 4);
      flash('255,212,92', 0.10, 0.26);

      if (ghostCombo >= 3 && feverT <= 0) { startFever(); }
    }

    function stageClear() {
      if (phase !== 'play') { return; }
      phase = 'clear';
      clearT = 0;
      var bonus = 500 + stage * 150 + lives * 80;
      score += bonus;
      reportScore(true);
      SFX.clear();
      flash('255,212,92', 0.18, 0.5);
      shake(0.28, 6);
      if (stageTime < 45) { pendingFever = true; }
      if (typeof A.addCoins === 'function') {
        try { A.addCoins(Math.min(40, 12 + stage * 2 + stageGhosts), '네온 팩러너'); } catch (e) { }
      }
      clearTitle.textContent = 'MAZE ' + stage + ' CLEAR';
      clearLine.textContent = '+' + fmt(bonus) + ' 보너스';
      clearRefs.score.textContent = fmt(score);
      clearRefs.stage.textContent = String(stage);
      clearRefs.chips.textContent = String(chips);
      clearRefs.ghosts.textContent = String(stageGhosts);
      clearNextBtn.textContent = '\u25B6 다음 미로';
      setTimeout(function () {
        if (!destroyed && phase === 'clear') { clearVeil.hidden = false; }
      }, 520);
    }

    function nextStage() {
      clearVeil.hidden = true;
      if (stage >= 99) { endRun('MAX'); return; }
      stage++;
      startStage(stage);
      SFX.ui();
    }

    function die() {
      if (phase !== 'play') { return; }
      phase = 'dying';
      dyingT = 1.7;
      lives--;
      SFX.death();
      shake(0.5, 10);
      flash('255,84,112', 0.22, 0.6);
      var p = entityPos(player);
      burst(MX + (p.x + 0.5) * TILE, MY + (p.y + 0.5) * TILE, C.gold, 40, 260);
      addBanner(lives > 0 ? 'PAC DOWN' : 'GAME OVER', lives > 0 ? ('하트 ' + lives + '개 남음') : '미로가 닫힙니다', C.red, 1.6);
    }

    function endRun(reason) {
      if (over) { return; }
      over = true;
      phase = 'over';
      reportScore(true);
      SFX.over();
      shake(0.4, 8);
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 8 + Math.round(score / 1800) + stage * 2 + stageGhosts);
        try { A.addCoins(coins, '네온 팩러너'); } catch (e) { }
      }
      var t = 'PACRUN COMPLETE';
      if (score >= 60000) { t = 'CYBER LEGEND'; }
      else if (score >= 30000) { t = 'MAZE MASTER'; }
      else if (score >= 12000) { t = 'NEON RUNNER'; }
      overTitle.textContent = t;
      overTitle.className = 'npc-over-title' + (score >= 12000 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.stage.textContent = String(stage);
      overRefs.ghosts.textContent = String(ghostsEaten);
      overNote.textContent = '미로 ' + stage + ' · 도트 ' + dotsEaten + '개 · 칩 ' + chips + '개 · 격추 ' +
        ghostsEaten + '마리' + (isBest ? ' · NEW BEST!' : '');
      overVeil.hidden = false;
    }

    function setPaused(v) {
      var nextV = !!v;
      if (paused === nextV) { return; }
      if (nextV && phase !== 'play') { return; }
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
      resetRun();
      started = true;
      startVeil.hidden = true;
      startStage(1);
      SFX.unlock();
    }

    /* ---------------- 3-13. 업데이트 ---------------- */
    function updateGhosts(dt) {
      for (var i = 0; i < ghosts.length; i++) {
        var g = ghosts[i];
        if (g.houseT > 0) {
          g.houseT -= dt;
          if (g.houseT <= 0) {
            chooseGhostDir(g);
            g.wob = Math.random() * TAU;
          }
          continue;
        }
        if (g.fright > 0 && !g.eaten) {
          g.fright -= dt;
          if (g.fright <= 0) { g.fright = 0; }
        }
        if (g.eaten && !g.dir.x && !g.dir.y) { chooseGhostDir(g); }
        var sp = GHOST_SPEED + (stage - 1) * 0.15;
        if (g.eaten) { sp = 8.4; }
        else if (g.fright > 0) { sp = 3.35; }
        else if (feverT > 0) { sp = sp * 0.92; }
        advanceEntity(g, sp, dt, null);
        g.wob += dt * 4;
        if (g.eaten && g.tx === g.home.x && g.ty === g.home.y && g.prog < 0.2) {
          g.eaten = false;
          g.houseT = 0.9;
          g.dir = { x: 0, y: 0 };
          g.prog = 0;
          addRing(MX + (g.tx + 0.5) * TILE, MY + (g.ty + 0.5) * TILE, g.color, 6, 46, 0.35);
        }
      }
    }

    function collide() {
      if (phase !== 'play' || invulnT > 0) { return; }
      var p = entityPos(player);
      var px = MX + (p.x + 0.5) * TILE;
      var py = MY + (p.y + 0.5) * TILE;
      for (var i = 0; i < ghosts.length; i++) {
        var g = ghosts[i];
        if (g.houseT > 0 || g.eaten) { continue; }
        var gp = entityPos(g);
        var dx = gp.x - p.x;
        var dy = gp.y - p.y;
        if (dx > COLS / 2) { dx -= COLS; }
        if (dx < -COLS / 2) { dx += COLS; }
        if (dx * dx + dy * dy > 0.62 * 0.62) { continue; }
        if (g.fright > 0 || feverT > 0) { eatGhost(g); }
        else { die(); return; }
      }
    }

    function update(dt) {
      if (reportT > 0) { reportT -= dt; }
      if (reportT <= 0 && Math.round(score) !== lastReported) { reportScore(true); }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      if (feverFlash > 0) { feverFlash = Math.max(0, feverFlash - dt * 2); }
      dotPulse += dt;

      if (phase === 'dying') {
        dyingT -= dt;
        if (dyingT <= 0) {
          if (lives <= 0) { endRun('DEAD'); }
          else {
            resetPositions();
            phase = 'play';
            addBanner('READY', '하트 ' + lives + '개 · 잠시 무적', C.cyan, 1.4);
          }
        }
      }

      if (phase === 'play') {
        stageTime += dt;

        gPhaseT -= dt;
        if (gPhaseT <= 0) {
          gPhase = gPhase === 'chase' ? 'scatter' : 'chase';
          gPhaseT = gPhase === 'chase' ? 7.5 : 5.5;
          chaseWave++;
          if (gPhase === 'chase') { SFX.siren(true); }
        }

        if (frightened > 0) {
          frightened -= dt;
          sirenT -= dt;
          if (sirenT <= 0) { sirenT = 0.55; SFX.siren(true); }
          if (frightened <= 0) {
            frightened = 0;
            ghostCombo = 0;
            for (var f = 0; f < ghosts.length; f++) { ghosts[f].fright = 0; }
          }
        }

        if (feverT > 0) {
          feverT -= dt;
          if (feverT <= 0) {
            feverT = 0;
            addBanner('FEVER END', '다시 도트를 먹어라', C.steel, 1.1);
          }
        }

        if (invulnT > 0) { invulnT -= dt; }

        var pspeed = PLAYER_SPEED * (feverT > 0 ? 1.30 : 1);
        advanceEntity(player, pspeed, dt, onPlayerTile);

        /* 스피드 잔상 */
        var pp = entityPos(player);
        trail.push({ x: pp.x, y: pp.y, t: 0, life: feverT > 0 ? 0.42 : 0.18 });
        if (trail.length > 26) { trail.shift(); }

        updateGhosts(dt);
        collide();

        if (chip) {
          chip.t += dt;
          if (chip.t >= chip.max) { chip = null; }
        }
      }

      for (var i = trail.length - 1; i >= 0; i--) {
        trail[i].t += dt;
        if (trail[i].t >= trail[i].life) { trail.splice(i, 1); }
      }
      for (var p = fxParts.length - 1; p >= 0; p--) {
        var pt = fxParts[p];
        pt.t += dt;
        if (pt.t >= pt.life) { fxParts.splice(p, 1); continue; }
        pt.vy += (pt.grav || 60) * dt;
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
        tx.vy *= 0.93;
        if (tx.t >= tx.dur) { fxTexts.splice(tI, 1); }
      }
      for (var bI = banners.length - 1; bI >= 0; bI--) {
        banners[bI].t += dt;
        if (banners[bI].t >= banners[bI].dur) { banners.splice(bI, 1); }
      }
    }

    /* ---------------- 3-14. 배경 · 미로 캔버스 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#04061a');
      bg.addColorStop(0.34, '#070c22');
      bg.addColorStop(0.7, '#0a0720');
      bg.addColorStop(1, '#04040e');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      g.save();
      g.globalCompositeOperation = 'lighter';
      var blobs = [
        [70, 150, 200, 'rgba(52,230,255,0.11)'],
        [420, 300, 220, 'rgba(255,79,216,0.09)'],
        [240, 640, 240, 'rgba(77,125,255,0.08)']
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

      for (var i = 0; i < 120; i++) {
        var sx = (i * 131.7) % VW;
        var sy = (i * 73.9) % VH;
        g.fillStyle = 'rgba(180,220,255,' + (0.05 + ((i * 17) % 20) / 100).toFixed(2) + ')';
        g.beginPath();
        g.arc(sx, sy, 0.7 + ((i * 7) % 8) / 10, 0, TAU);
        g.fill();
      }

      /* 스캔라인 */
      g.save();
      g.globalAlpha = 0.05;
      g.fillStyle = '#7ff0ff';
      for (var y = 0; y < VH; y += 4) { g.fillRect(0, y, VW, 1); }
      g.restore();

      var vg = g.createRadialGradient(VW / 2, VH * 0.46, VH * 0.24, VW / 2, VH * 0.5, VH * 0.76);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = vg;
      g.fillRect(0, 0, VW, VH);
      return cvs;
    }

    function buildMazeCanvas() {
      var sc = 2;
      var cvs = document.createElement('canvas');
      cvs.width = MW * sc;
      cvs.height = MH * sc;
      var g = cvs.getContext('2d');
      g.scale(sc, sc);

      /* 벽 바닥 */
      for (var y = 0; y < ROWS; y++) {
        for (var x = 0; x < COLS; x++) {
          if (grid[y][x] !== WALL) { continue; }
          var px = x * TILE, py = y * TILE;
          roundRect(g, px + 1, py + 1, TILE - 2, TILE - 2, 6);
          var wg = g.createLinearGradient(px, py, px, py + TILE);
          wg.addColorStop(0, 'rgba(18,28,62,0.92)');
          wg.addColorStop(1, 'rgba(9,12,30,0.95)');
          g.fillStyle = wg;
          g.fill();
        }
      }

      /* 네온 더블 라인 — 벽과 통로 경계에만 */
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (var y2 = 0; y2 < ROWS; y2++) {
        for (var x2 = 0; x2 < COLS; x2++) {
          if (grid[y2][x2] !== WALL) { continue; }
          var px2 = x2 * TILE, py2 = y2 * TILE;
          var up = y2 <= 0 || grid[y2 - 1][x2] !== WALL;
          var dn = y2 >= ROWS - 1 || grid[y2 + 1][x2] !== WALL;
          var lf = x2 <= 0 || grid[y2][x2 - 1] !== WALL;
          var rt = x2 >= COLS - 1 || grid[y2][x2 + 1] !== WALL;
          var hue = (x2 + y2) % 6;
          var col = hue < 2 ? 'rgba(52,230,255,0.85)' : (hue < 4 ? 'rgba(169,139,255,0.8)' : 'rgba(255,79,216,0.72)');
          g.strokeStyle = col;
          g.shadowColor = col;
          g.shadowBlur = 7;
          g.lineWidth = 2.1;
          g.beginPath();
          if (up) { g.moveTo(px2 + 1, py2 + 1); g.lineTo(px2 + TILE - 1, py2 + 1); }
          if (dn) { g.moveTo(px2 + 1, py2 + TILE - 1); g.lineTo(px2 + TILE - 1, py2 + TILE - 1); }
          if (lf) { g.moveTo(px2 + 1, py2 + 1); g.lineTo(px2 + 1, py2 + TILE - 1); }
          if (rt) { g.moveTo(px2 + TILE - 1, py2 + 1); g.lineTo(px2 + TILE - 1, py2 + TILE - 1); }
          g.stroke();
        }
      }
      g.shadowBlur = 0;

      /* 도트도 같은 레이어에 미리 그린다 — 프레임마다 160개를 그리지 않도록 */
      mazeCtx = g;
      g.fillStyle = 'rgba(200,250,255,0.82)';
      g.shadowColor = 'rgba(120,240,255,0.9)';
      g.shadowBlur = 4;
      for (var dy = 0; dy < ROWS; dy++) {
        for (var dx = 0; dx < COLS; dx++) {
          if (grid[dy][dx] !== DOT) { continue; }
          g.beginPath();
          g.arc((dx + 0.5) * TILE, (dy + 0.5) * TILE, 2.1, 0, TAU);
          g.fill();
        }
      }
      g.shadowBlur = 0;
      return cvs;
    }

    /* ---------------- 3-15. 그리기 ---------------- */
    function eraseDot(x, y) {
      if (!mazeCtx) { return; }
      mazeCtx.save();
      mazeCtx.globalCompositeOperation = 'destination-out';
      mazeCtx.beginPath();
      mazeCtx.arc((x + 0.5) * TILE, (y + 0.5) * TILE, 7.5, 0, TAU);
      mazeCtx.fill();
      mazeCtx.restore();
    }

    function drawDots() {
      var t = dotPulse;
      for (var y = 0; y < ROWS; y++) {
        for (var x = 0; x < COLS; x++) {
          var v = grid[y][x];
          if (v !== PELLET) { continue; }
          var cx = MX + (x + 0.5) * TILE;
          var cy = MY + (y + 0.5) * TILE;
          {
            var pr = 5.4 + Math.sin(t * 4 + x) * 1.2;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            var rg = ctx.createRadialGradient(cx, cy, 1, cx, cy, pr * 3.4);
            rg.addColorStop(0, 'rgba(200,250,255,0.55)');
            rg.addColorStop(1, 'rgba(52,230,255,0)');
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.arc(cx, cy, pr * 3.4, 0, TAU);
            ctx.fill();
            ctx.restore();
            ctx.fillStyle = C.cyan2;
            ctx.beginPath();
            ctx.arc(cx, cy, pr, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = 'rgba(52,230,255,0.9)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cx, cy, pr + 2.2, 0, TAU);
            ctx.stroke();
          }
        }
      }
    }

    function drawChip() {
      if (!chip) { return; }
      var c = tileCenter(chip.x, chip.y);
      var life = 1 - chip.t / chip.max;
      var blink = life < 0.28 ? (Math.floor(chip.t * 8) % 2 ? 0.25 : 1) : 1;
      var bob = Math.sin(tGlobal * 4) * 3;
      ctx.save();
      ctx.globalAlpha = blink;
      ctx.translate(c.x, c.y + bob);
      ctx.rotate(Math.PI / 4);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,212,92,0.22)';
      ctx.fillRect(-16, -16, 32, 32);
      ctx.globalCompositeOperation = 'source-over';
      var s = 10;
      var grad = ctx.createLinearGradient(-s, -s, s, s);
      grad.addColorStop(0, '#fff2b0');
      grad.addColorStop(0.5, '#ffd45c');
      grad.addColorStop(1, '#ff9a4d');
      ctx.fillStyle = grad;
      ctx.shadowColor = '#ffd45c';
      ctx.shadowBlur = 16;
      roundRect(ctx, -s, -s, s * 2, s * 2, 3);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(40,20,0,0.7)';
      ctx.font = '800 10px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.rotate(-Math.PI / 4);
      ctx.fillText('\uD83D\uDC8E', 0, 0);
      ctx.restore();
    }

    function drawTrail() {
      if (!trail.length) { return; }
      for (var i = 0; i < trail.length; i++) {
        var tr = trail[i];
        var k = 1 - tr.t / tr.life;
        if (k <= 0) { continue; }
        var cx = MX + (tr.x + 0.5) * TILE;
        var cy = MY + (tr.y + 0.5) * TILE;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k * 0.30 * (feverT > 0 ? 1.5 : 0.7);
        ctx.fillStyle = feverT > 0 ? C.gold : C.cyan;
        ctx.beginPath();
        ctx.arc(cx, cy, 11 * k, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawPlayer() {
      if (!player) { return; }
      var p = entityPos(player);
      var cx = MX + (p.x + 0.5) * TILE;
      var cy = MY + (p.y + 0.5) * TILE;
      var moving = !!(player.dir.x || player.dir.y);
      var angle = 0;
      if (player.dir.x > 0) { angle = 0; }
      else if (player.dir.x < 0) { angle = Math.PI; }
      else if (player.dir.y > 0) { angle = Math.PI / 2; }
      else if (player.dir.y < 0) { angle = -Math.PI / 2; }
      else { angle = lastAimAngle; }
      var r = TILE * 0.40;
      var mouth = moving ? (0.16 + 0.13 * Math.abs(Math.sin(tGlobal * 13))) : 0.12;

      if (invulnT > 0 && Math.floor(tGlobal * 10) % 2 === 0) { ctx.globalAlpha = 0.55; }

      if (feverT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var gg = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 3.4);
        gg.addColorStop(0, 'rgba(255,212,92,0.42)');
        gg.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 3.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      var grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r * 1.2);
      grad.addColorStop(0, '#fff6cf');
      grad.addColorStop(0.6, '#ffd45c');
      grad.addColorStop(1, '#ff9a4d');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, mouth * Math.PI, (2 - mouth) * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (glowSprite) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = feverT > 0 ? 0.45 : 0.26;
        ctx.drawImage(glowSprite, cx - r * 2.1, cy - r * 2.1, r * 4.2, r * 4.2);
        ctx.restore();
      }

      /* 눈 */
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = 'rgba(30,16,0,0.85)';
      ctx.beginPath();
      ctx.arc(0, -r * 0.42, r * 0.13, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    var lastAimAngle = 0;

    function drawGhost(g) {
      if (!g) { return; }
      var p = entityPos(g);
      var cx = MX + (p.x + 0.5) * TILE;
      var cy = MY + (p.y + 0.5) * TILE;
      var bob = Math.sin(g.wob) * 1.6;
      var r = TILE * 0.40;
      var fright = g.fright > 0 && !g.eaten;
      var blinkEnd = fright && g.fright < 2.2 && Math.floor(g.fright * 6) % 2 === 0;
      var bodyCol = g.eaten ? null : (fright ? (blinkEnd ? '#eef9ff' : '#4d7dff') : g.color);

      ctx.save();
      if (feverT > 0 && !g.eaten) {
        ctx.globalAlpha = 0.95;
      }

      /* 몸통 */
      if (bodyCol) {
        ctx.save();
        ctx.translate(cx, cy + bob);
        var grad = ctx.createLinearGradient(0, -r, 0, r);
        grad.addColorStop(0, bodyCol);
        grad.addColorStop(1, hexA(bodyCol, 0.55));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, -r * 0.08, r, Math.PI, 0);
        ctx.lineTo(r, r * 0.62);
        var w = r * 2 / 3;
        for (var i = 0; i < 3; i++) {
          var x1 = r - i * w;
          ctx.quadraticCurveTo(x1 - w * 0.5, r * 0.98 + Math.sin(tGlobal * 7 + g.wob + i) * r * 0.12, x1 - w, r * 0.62);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (glowSprite) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = fright ? 0.16 : 0.22;
          ctx.drawImage(glowSprite, cx - r * 1.9, cy + bob - r * 1.9, r * 3.8, r * 3.8);
          ctx.restore();
        }
      }

      /* 눈 */
      if (!g.eaten || true) {
        var ex = g.dir.x * r * 0.18;
        var ey = g.dir.y * r * 0.18 + bob;
        var eyeR = r * 0.29;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.fillStyle = fright ? '#eef9ff' : '#f4fbff';
        ctx.beginPath();
        ctx.arc(-r * 0.33 + ex * 0.4, -r * 0.14 + ey * 0.4, eyeR, 0, TAU);
        ctx.arc(r * 0.33 + ex * 0.4, -r * 0.14 + ey * 0.4, eyeR, 0, TAU);
        ctx.fill();
        ctx.fillStyle = fright ? '#1b2a6b' : '#0a1030';
        ctx.beginPath();
        ctx.arc(-r * 0.33 + ex, -r * 0.14 + ey, eyeR * 0.46, 0, TAU);
        ctx.arc(r * 0.33 + ex, -r * 0.14 + ey, eyeR * 0.46, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawDpad() {
      var keys = [['up', '\u25B2'], ['down', '\u25BC'], ['left', '\u25C0'], ['right', '\u25B6']];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i][0];
        var r = HIT_DPAD[k];
        var on = dpadDown === k;
        ctx.save();
        roundRect(ctx, r.x, r.y, r.w, r.h, 14);
        ctx.fillStyle = on ? 'rgba(52,230,255,0.28)' : 'rgba(12,20,46,0.72)';
        ctx.fill();
        ctx.strokeStyle = on ? 'rgba(52,230,255,0.95)' : 'rgba(52,230,255,0.34)';
        ctx.lineWidth = on ? 2 : 1.2;
        ctx.stroke();
        ctx.fillStyle = on ? C.cyan2 : 'rgba(200,250,255,0.80)';
        ctx.font = '800 16px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(52,230,255,0.7)';
        ctx.shadowBlur = on ? 12 : 5;
        ctx.fillText(keys[i][1], r.x + r.w / 2, r.y + r.h / 2 + 1);
        ctx.restore();
      }

      ctx.save();
      ctx.restore();
    }

    function drawHUD() {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(52,230,255,0.85)';
      ctx.font = '800 9px ' + FONT;
      ctx.fillText('S C O R E', 16, 8);
      ctx.fillStyle = C.white;
      ctx.font = '800 27px ' + FONT;
      ctx.fillText(fmt(score), 14, 19);
      ctx.fillStyle = 'rgba(159,180,216,0.62)';
      ctx.font = '600 9px ' + FONT;
      ctx.fillText('BEST ' + fmt(Math.max(bestScore, score)), 16, 51);
      ctx.restore();

      /* 하트 */
      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.font = '15px ' + EMOJI_FONT;
      var hearts = '';
      for (var h = 0; h < 3; h++) { hearts += (h < lives ? '\u2764\uFE0F' : '\uD83D\uDDA4'); }
      ctx.fillText(hearts, 464, 10);
      ctx.fillStyle = 'rgba(200,250,255,0.82)';
      ctx.font = '800 11px ' + FONT;
      ctx.fillText('MAZE ' + stage, 464, 34);
      ctx.fillStyle = 'rgba(159,180,216,0.6)';
      ctx.font = '600 9px ' + FONT;
      ctx.fillText('GHOSTS ' + ghostsEaten + ' \u00B7 CHIPS ' + chips, 464, 50);
      ctx.restore();

      /* 파워 / 피버 게이지 */
      var bx = 16, by = 68, bw = 448, bh = 8;
      var ratio = 0;
      var active = false;
      if (feverT > 0) { ratio = feverT / feverDur; active = true; }
      else if (frightened > 0) { ratio = frightened / FRIGHT_TIME; active = true; }
      if (active) {
        ctx.save();
        roundRect(ctx, bx, by, bw, bh, 4);
        ctx.fillStyle = 'rgba(8,10,26,0.86)';
        ctx.fill();
        var grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        if (feverT > 0) { grad.addColorStop(0, '#ffd45c'); grad.addColorStop(1, '#ff4fd8'); }
        else { grad.addColorStop(0, '#4d7dff'); grad.addColorStop(1, '#34e6ff'); }
        roundRect(ctx, bx, by, Math.max(2, bw * ratio), bh, 4);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(200,250,255,0.18)';
        ctx.lineWidth = 1;
        roundRect(ctx, bx, by, bw, bh, 4);
        ctx.stroke();
        ctx.restore();
      }

      /* 미로 아래 정보 */
      ctx.save();
      ctx.textBaseline = 'top';
      ctx.font = '700 10px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(200,250,255,0.66)';
      ctx.fillText('\u25CF DOTS ' + dotsLeft + '/' + dotsTotal, 18, 676);
      ctx.textAlign = 'center';
      ctx.fillStyle = frightened > 0 ? C.cyan2 : 'rgba(159,180,216,0.55)';
      ctx.fillText(frightened > 0 ? ('\u26A1 POWER ' + frightened.toFixed(1) + 's') : (feverT > 0 ? ('\uD83D\uDD25 FEVER ' + feverT.toFixed(1) + 's') : 'PAC-RUNNER'), 240, 676);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,212,92,0.7)';
      ctx.fillText('GHOST COMBO ' + ghostCombo, 462, 676);
      ctx.restore();
    }

    function drawFX() {
      for (var r = 0; r < fxRings.length; r++) {
        var ring = fxRings[r];
        var t = ring.t / ring.dur;
        var rad = lerp(ring.r0, ring.r1, easeOutCubic(t));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - t) * 0.7;
        ctx.strokeStyle = ring.col;
        ctx.lineWidth = 2.6 * (1 - t) + 0.6;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, rad, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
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

    function drawBanners() {
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var t = b.t / b.dur;
        var a = Math.min(1, b.t / 0.16, Math.max(0, (1 - t) / 0.3));
        var sc = 1 + 0.06 * Math.sin(Math.min(1, b.t / 0.3) * Math.PI);
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.translate(VW / 2, 360 + i * 46);
        ctx.scale(sc, sc);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 28px ' + FONT;
        ctx.fillStyle = b.col;
        ctx.fillText(b.txt, 0, 0);
        if (b.sub) {
          ctx.shadowBlur = 0;
          ctx.font = '700 12px ' + FONT;
          ctx.fillStyle = 'rgba(238,249,255,0.86)';
          ctx.fillText(b.sub, 0, 25);
        }
        ctx.restore();
      }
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
      else { ctx.fillStyle = '#04060f'; ctx.fillRect(-20, -20, VW + 40, VH + 40); }

      if (feverT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fa = 0.10 + 0.04 * Math.sin(tGlobal * 9);
        var fg = ctx.createRadialGradient(VW / 2, VH * 0.45, 40, VW / 2, VH * 0.45, 430);
        fg.addColorStop(0, 'rgba(255,212,92,' + fa.toFixed(3) + ')');
        fg.addColorStop(0.65, 'rgba(255,79,216,' + (fa * 0.5).toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      /* 미로 프레임 */
      ctx.save();
      roundRect(ctx, MX - 6, MY - 6, MW + 12, MH + 12, 12);
      ctx.fillStyle = 'rgba(4,8,22,0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,230,255,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      if (mazeCvs) { ctx.drawImage(mazeCvs, MX, MY, MW, MH); }
      drawDots();
      drawChip();
      drawTrail();

      if (phase === 'dying' && player) {
        var p = entityPos(player);
        var pcx = MX + (p.x + 0.5) * TILE;
        var pcy = MY + (p.y + 0.5) * TILE;
        var kk = 1 - clamp(dyingT / 1.7, 0, 1);
        ctx.save();
        ctx.translate(pcx, pcy);
        ctx.rotate(kk * 6.0);
        ctx.globalAlpha = 1 - kk * 0.9;
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        var rr = TILE * 0.40 * (1 - kk * 0.75);
        ctx.arc(0, 0, rr, 0.02 * Math.PI, 1.98 * Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        drawPlayer();
      }

      for (var i = 0; i < ghosts.length; i++) { drawGhost(ghosts[i]); }

      drawFX();
      drawHUD();
      drawDpad();
      drawBanners();

      if (flashT > 0) {
        ctx.save();
        ctx.globalAlpha = (flashT / flashDur) * flashA;
        ctx.fillStyle = 'rgb(' + flashCol + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
      ctx.restore();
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
    function inRect(p, r) {
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }

    function dpadAt(p) {
      var keys = ['up', 'down', 'left', 'right'];
      for (var i = 0; i < keys.length; i++) {
        if (inRect(p, HIT_DPAD[keys[i]])) { return keys[i]; }
      }
      return null;
    }

    function dirFor(key) {
      if (key === 'up') { return { x: 0, y: -1 }; }
      if (key === 'down') { return { x: 0, y: 1 }; }
      if (key === 'left') { return { x: -1, y: 0 }; }
      return { x: 1, y: 0 };
    }

    function onPointerDown(e) {
      if (paused || destroyed) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      var k = dpadAt(p);
      SFX.unlock();
      if (k) {
        dpadDown = k;
        var d = dirFor(k);
        lastAimAngle = Math.atan2(d.y, d.x);
        setWant(d.x, d.y);
        e.preventDefault();
        return;
      }
      swipeStart = { x: p.x, y: p.y, t: Date.now() };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      e.preventDefault();
    }

    function onPointerMove(e) {
      if (destroyed) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (dpadDown) {
        if (!dpadAt(p)) { dpadDown = null; }
        return;
      }
      if (swipeStart) {
        var dx = p.x - swipeStart.x;
        var dy = p.y - swipeStart.y;
        if (Math.abs(dx) > 26 || Math.abs(dy) > 26) {
          if (Math.abs(dx) > Math.abs(dy)) { setWant(dx > 0 ? 1 : -1, 0); lastAimAngle = dx > 0 ? 0 : Math.PI; }
          else { setWant(0, dy > 0 ? 1 : -1); lastAimAngle = dy > 0 ? Math.PI / 2 : -Math.PI / 2; }
          swipeStart = { x: p.x, y: p.y, t: Date.now() };
        }
      }
    }

    function onPointerUp(e) {
      dpadDown = null;
      swipeStart = null;
      if (e && e.preventDefault) { e.preventDefault(); }
    }

    function onKeyDown(e) {
      if (paused || destroyed || phase !== 'play' || over) { return; }
      var k = e.key;
      var d = null;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { d = { x: -1, y: 0 }; }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { d = { x: 1, y: 0 }; }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { d = { x: 0, y: -1 }; }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { d = { x: 0, y: 1 }; }
      if (d) {
        lastAimAngle = Math.atan2(d.y, d.x);
        setWant(d.x, d.y);
        e.preventDefault();
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-18. 생명주기 ---------------- */
    function resetRun() {
      score = 0;
      bestScore = typeof A.best === 'number' ? A.best : 0;
      stage = 1;
      lives = 3;
      ghostsEaten = 0;
      stageGhosts = 0;
      chips = 0;
      over = false;
      paused = false;
      pendingFever = false;
      phase = 'ready';
      started = false;
      lastReported = -1;
      reportT = 0;
      fxParts.length = 0; fxRings.length = 0; fxTexts.length = 0; banners.length = 0;
      trail.length = 0;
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
      startStage(1);
      lastTs = 0;
      SFX.unlock();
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
      mazeCvs = null;
      grid = [];
      ghosts = [];
      player = null;
      fxParts.length = 0; fxRings.length = 0; fxTexts.length = 0; banners.length = 0;
      trail.length = 0;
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
      endRun('END');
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
    glowSprite = buildGlowSprite();
    if (typeof A.best === 'number') { bestScore = A.best; }
    resize();
    resetRun();
    startStage(1);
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
        var pp = player ? entityPos(player) : { x: 0, y: 0 };
        var gs = [];
        for (var i = 0; i < ghosts.length; i++) {
          var gp = entityPos(ghosts[i]);
          gs.push({
            x: Math.round(gp.x * 100) / 100, y: Math.round(gp.y * 100) / 100,
            mode: ghosts[i].eaten ? 'eaten' : (ghosts[i].fright > 0 ? 'fright' : (ghosts[i].houseT > 0 ? 'house' : gPhase)),
            house: Math.round(ghosts[i].houseT * 10) / 10
          });
        }
        return {
          phase: phase, stage: stage, score: score, best: Math.max(bestScore, score),
          lives: lives, dotsLeft: dotsLeft, dotsTotal: dotsTotal, eaten: dotsEaten,
          ghostsEaten: ghostsEaten, stageGhosts: stageGhosts, chips: chips,
          frightened: Math.round(frightened * 10) / 10,
          fever: Math.round(feverT * 10) / 10,
          combo: ghostCombo,
          player: { x: Math.round(pp.x * 100) / 100, y: Math.round(pp.y * 100) / 100, dir: player ? player.dir : null },
          ghosts: gs,
          invuln: Math.round(invulnT * 10) / 10,
          paused: paused, over: over, fps: Math.round(fpsAvg),
          mazeHash: (function () {
            var h = 0;
            for (var y = 0; y < ROWS; y++) {
              for (var x = 0; x < COLS; x++) { h = (h * 31 + (grid[y][x] === WALL ? 7 : grid[y][x])) % 1000003; }
            }
            return h;
          })()
        };
      },
      __qaGrid: function () {
        var out = [];
        for (var y = 0; y < ROWS; y++) {
          var line = '';
          for (var x = 0; x < COLS; x++) {
            var v = grid[y][x];
            line += v === WALL ? '#' : (v === DOT ? '.' : (v === PELLET ? 'o' : ' '));
          }
          out.push(line);
        }
        return out;
      },
      __qaDir: function (dx, dy) { setWant(dx, dy); return { dir: player.dir, want: player.want }; },
      __qaPower: function () {
        frightened = FRIGHT_TIME;
        for (var i = 0; i < ghosts.length; i++) { if (!ghosts[i].eaten) { ghosts[i].fright = FRIGHT_TIME; } }
        return frightened;
      },
      __qaFever: function () { startFever(); return feverT; },
      __qaGhostToPlayer: function (idx) {
        if (!ghosts.length || !player) { return null; }
        var g = null;
        if (typeof idx === 'number' && ghosts[idx]) { g = ghosts[idx]; }
        if (!g) {
          for (var i = 0; i < ghosts.length; i++) {
            if (!ghosts[i].eaten && ghosts[i].fright > 0) { g = ghosts[i]; break; }
          }
        }
        if (!g) {
          for (var j = 0; j < ghosts.length; j++) { if (!ghosts[j].eaten) { g = ghosts[j]; break; } }
        }
        if (!g) { return null; }
        g.houseT = 0; g.eaten = false;
        if (frightened > 0) { g.fright = frightened; }
        g.tx = player.tx; g.ty = player.ty; g.prog = 0; g.dir = { x: 0, y: 0 };
        return { tx: g.tx, ty: g.ty, fright: g.fright, i: ghosts.indexOf(g) };
      },
      __qaEatAll: function () {
        var left = 0;
        for (var y = 0; y < ROWS; y++) {
          for (var x = 0; x < COLS; x++) {
            if (grid[y][x] === DOT || grid[y][x] === PELLET) {
              grid[y][x] = OPEN; left++;
            }
          }
        }
        dotsEaten += left;
        dotsLeft = 0;
        stageClear();
        return left;
      },
      __qaSetStage: function (n) { stage = n; startStage(n); return stage; },
      __qaClear: function () { if (phase === 'play') { stageClear(); } return phase; },
      __qaOver: function () { endRun('QA'); return over; },
      __qaChip: function () {
        chip = { x: chipTile.x, y: chipTile.y, t: 0, max: CHIP_LIFE };
        return chipTile;
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-pacman',
    title: '네온 팩러너: 사이버 미로',
    name: '네온 팩러너: 사이버 미로',
    icon: '\uD83D\uDC7B',
    genre: 'action',
    desc: '네온 사이버 미로에서 도트를 먹으며 4마리 네온 고스트를 따돌리는 아케이드 미로 액션. 스와이프·D-패드·방향키에 코너 턴 버퍼링을 붙여 모바일에서도 꺾임이 부드럽습니다. \u26A1 파워 펠릿 7초 취약 → 연속 격추 200\u2192400\u2192800\u21921,600점 콤보, 3마리 이상 격추 또는 45초 내 클리어 시 \uD83D\uDD25 HYPER CHOMP FEVER 8초(속도 부스트 · 점수 2배 · 무적). 스테이지마다 새 미로·고스트 가속, 좌우 워프 터널, 사이버 칩 보너스, 하트 3개.',
    accents: ['#34e6ff', '#ffd45c'],
    keywords: '팩맨 팩러너 미로 아케이드 고스트 유령 파워펠릿 도트 격추 네온 pacman maze ghost chomp arcade',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
