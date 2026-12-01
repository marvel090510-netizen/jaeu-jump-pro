/*!
 * ============================================================================
 *  SHADOW ECHO  /  그림자 분신
 *  HTML5 Canvas + WebAudio arcade module for 「🌟 재우의 게임랜드」
 *  ---------------------------------------------------------------------------
 *  GameLand.register({ id, name, icon, genre, desc, accents, preview, create })
 *  Virtual resolution : 480 x 854 (portrait), letterboxed, dpr <= 2
 *  Pure JS module. No HTML markup strings, no external assets, no globals.
 * ============================================================================
 */
(function () {
  'use strict';

  var W = (typeof window !== 'undefined') ? window : null;
  if (!W || !W.GameLand || typeof W.GameLand.register !== 'function') return;

  var GameLand = W.GameLand;

  /* =========================================================================
   *  1. 상수 / 유틸
   * ========================================================================= */

  var VW = 480;
  var VH = 854;
  var TAU = Math.PI * 2;

  var A1 = '#7cf0ff';
  var A2 = '#b06bff';

  var C_PLAYER = '#8df7ff';
  var C_PLAYER_GLOW = 'rgba(141,247,255,';
  var C_MOTE = '#ffe066';
  var C_MOTE_GLOW = 'rgba(255,224,102,';
  var C_PURIFY = '#e9fbff';
  var C_SURGE = '#c08bff';
  var C_DANGER = '#ff3d6e';
  var C_INK = '#eef7ff';

  var ARENA = { x: 24, y: 150, w: VW - 48, h: VH - 150 - 62 };
  var PAD = 18;

  var REC_SEC = 5;           // 그림자로 기록되는 과거 길이(초)
  var REC_HZ = 30;           // 기록 주기
  var REC_MAX = REC_SEC * REC_HZ;
  var GHOST_R = 13;
  var PLAYER_R = 16;

  var COMBO_FEVER = 12;      // 이 콤보에서 피버
  var FEVER_TIME = 8;
  var MAX_HEARTS = 3;
  var COIN_CAP = 40;

  var GHOST_COLORS = ['#7cf0ff', '#b06bff', '#ff6fb5', '#57ffc7', '#ffb347', '#8f9bff', '#ff5f7a', '#63ffe0'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(list) { return list[(Math.random() * list.length) | 0]; }
  function easeOutCubic(t) { var p = 1 - t; return 1 - p * p * p; }
  function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

  function fmt(n) {
    var s = String(Math.max(0, Math.round(n)));
    var out = '';
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += ',';
      out += s.charAt(i);
    }
    return out;
  }

  function rrPath(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function polyPath(ctx, cx, cy, sides, radius, rot) {
    ctx.beginPath();
    for (var i = 0; i < sides; i++) {
      var a = rot + (i / sides) * TAU;
      var px = cx + Math.cos(a) * radius;
      var py = cy + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function inArena(x, y, pad) {
    var p = pad || 0;
    return x > ARENA.x + p && x < ARENA.x + ARENA.w - p &&
           y > ARENA.y + p && y < ARENA.y + ARENA.h - p;
  }

  function clampArena(x, y) {
    return {
      x: clamp(x, ARENA.x + PAD, ARENA.x + ARENA.w - PAD),
      y: clamp(y, ARENA.y + PAD, ARENA.y + ARENA.h - PAD)
    };
  }

  /* =========================================================================
   *  2. 포털 허브 프리뷰
   * ========================================================================= */

  function preview(ctx, w, h, t) {
    if (!ctx || !w || !h) return;

    var s = Math.min(w / VW, h / VH);
    var ox = (w - VW * s) * 0.5;
    var oy = (h - VH * s) * 0.5;

    ctx.save();
    try {
      ctx.translate(ox, oy);
      ctx.scale(s, s);
      ctx.clearRect(0, 0, VW, VH);

      /* 배경 */
      var bg = ctx.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#080617');
      bg.addColorStop(0.5, '#0d0a24');
      bg.addColorStop(1, '#150a2a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, VW, VH);

      /* 아레나 프레임 */
      ctx.strokeStyle = 'rgba(124,240,255,0.22)';
      ctx.lineWidth = 2;
      rrPath(ctx, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 22);
      ctx.stroke();

      /* 격자 */
      ctx.strokeStyle = 'rgba(160,120,255,0.10)';
      ctx.lineWidth = 1;
      for (var gx = 0; gx < 9; gx++) {
        var x = ARENA.x + (ARENA.w / 8) * gx;
        ctx.beginPath();
        ctx.moveTo(x, ARENA.y);
        ctx.lineTo(x, ARENA.y + ARENA.h);
        ctx.stroke();
      }
      for (var gy = 0; gy < 11; gy++) {
        var y = ARENA.y + (ARENA.h / 10) * gy;
        ctx.beginPath();
        ctx.moveTo(ARENA.x, y);
        ctx.lineTo(ARENA.x + ARENA.w, y);
        ctx.stroke();
      }

      /* 플레이어 경로 */
      var cx = VW / 2 + Math.sin(t * 0.9) * 150;
      var cy = VH / 2 + Math.sin(t * 1.31 + 1.2) * 210;

      ctx.globalCompositeOperation = 'lighter';
      for (var k = 0; k < 12; k++) {
        var kp = k / 12;
        var px = VW / 2 + Math.sin((t - kp * 1.1) * 0.9) * 150;
        var py = VH / 2 + Math.sin((t - kp * 1.1) * 1.31 + 1.2) * 210;
        ctx.globalAlpha = (1 - kp) * 0.18;
        ctx.fillStyle = C_PLAYER;
        ctx.beginPath();
        ctx.arc(px, py, 9 * (1 - kp * 0.6), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      /* 그림자 2기 */
      for (var gh = 0; gh < 2; gh++) {
        var phase = t * 0.9 + gh * 2.4 + 1.6;
        var sx = VW / 2 + Math.sin(phase * 0.9) * 150;
        var sy = VH / 2 + Math.sin(phase * 1.31 + 1.2) * 210;
        var col = gh === 0 ? '#b06bff' : '#ff6fb5';
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 26 + Math.sin(t * 2 + gh) * 4, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(sx, sy, 12, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      /* 모트 */
      for (var m = 0; m < 4; m++) {
        var mp = ((t * 0.5 + m * 0.27) % 1);
        var mx = VW / 2 + Math.cos(t * 0.7 + m * 1.9) * (170 - mp * 30);
        var my = ARENA.y + 60 + mp * (ARENA.h - 120);
        var mg = ctx.createRadialGradient(mx, my, 0, mx, my, 20);
        mg.addColorStop(0, 'rgba(255,240,150,0.95)');
        mg.addColorStop(1, 'rgba(255,200,80,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, 20, 0, TAU);
        ctx.fill();
      }

      /* 플레이어 본체 */
      var pg = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, 40);
      pg.addColorStop(0, '#ffffff');
      pg.addColorStop(0.4, C_PLAYER);
      pg.addColorStop(1, 'rgba(141,247,255,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(cx, cy, 40, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#06121c';
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();

      /* 하단 페이드 */
      var fade = ctx.createLinearGradient(0, VH - 120, 0, VH);
      fade.addColorStop(0, 'rgba(8,6,23,0)');
      fade.addColorStop(1, 'rgba(8,6,23,0.92)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, VH - 120, VW, 120);
    } finally {
      ctx.restore();
    }
  }

  /* =========================================================================
   *  3. 등록
   * ========================================================================= */

  GameLand.register({
    id: 'shadow-echo',
    name: '그림자 분신',
    icon: '👤',
    genre: '액션 · 잔상 회피',
    desc: '지나간 내 길이 그림자가 되어 되돌아온다. 빛가루를 모아 콤보를 쌓고, 나보다 빠르게 움직여라.',
    accents: [A1, A2],
    isNew: true,
    preview: preview,
    create: createGame
  });

  /* =========================================================================
   *  4. 본체
   * ========================================================================= */

  function createGame(root, api) {
    if (!root || !root.appendChild) return { destroy: function () {} };
    api = api || {};

    var destroyed = false;
    var paused = false;
    var userPaused = false;
    var playReported = false;
    var rafId = 0;
    var lastTime = 0;
    var nowSec = 0;
    var timers = [];
    var cleanups = [];

    function after(ms, fn) {
      var id = setTimeout(function () {
        var at = timers.indexOf(id);
        if (at >= 0) timers.splice(at, 1);
        if (!destroyed) { try { fn(); } catch (e) {} }
      }, ms);
      timers.push(id);
      return id;
    }

    function on(target, type, fn, opts) {
      if (!target || !target.addEventListener) return;
      target.addEventListener(type, fn, opts || false);
      cleanups.push(function () {
        try { target.removeEventListener(type, fn, opts || false); } catch (e) {}
      });
    }

    function apiCall(name, arg) {
      if (!api) return;
      try {
        if (typeof api[name] === 'function') api[name](arg);
      } catch (e) {}
    }

    /* ------------------------------------------------------------------
     *  4.1 사운드
     * ------------------------------------------------------------------ */

    var actx = null;
    var amaster = null;

    function sfx(name) {
      if (api && api.soundOn === false) return;
      if (api && api.sfx && typeof api.sfx === 'object') {
        var fn = api.sfx[name];
        if (typeof fn === 'function') {
          try { fn.call(api.sfx); } catch (e) {}
        }
        return;
      }
      synth(name);
    }

    function ensureAudio() {
      if (actx) return actx;
      try {
        var AC = W.AudioContext || W.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
        amaster = actx.createGain();
        amaster.gain.value = 0.2;
        amaster.connect(actx.destination);
      } catch (e) {
        actx = null;
        return null;
      }
      return actx;
    }

    function beep(freq, dur, type, vol, endFreq, delay) {
      if (!actx || !amaster) return;
      var t0 = actx.currentTime + (delay || 0);
      var osc = actx.createOscillator();
      var gain = actx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(amaster);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }

    function synth(name) {
      if (!ensureAudio()) return;
      if (actx.state === 'suspended') {
        try { actx.resume(); } catch (e) {}
      }
      switch (name) {
        case 'tap':
          beep(480, 0.07, 'square', 0.14, 720, 0);
          break;
        case 'score':
          beep(720, 0.08, 'triangle', 0.2, 1080, 0);
          break;
        case 'combo':
          beep(880, 0.08, 'square', 0.16, 1180, 0);
          beep(1180, 0.1, 'triangle', 0.14, 1560, 0.05);
          break;
        case 'fever':
          beep(360, 0.18, 'sawtooth', 0.13, 720, 0);
          beep(720, 0.24, 'square', 0.11, 1440, 0.08);
          break;
        case 'hit':
          beep(200, 0.28, 'sawtooth', 0.24, 58, 0);
          break;
        case 'over':
          beep(420, 0.22, 'triangle', 0.2, 210, 0);
          beep(210, 0.34, 'sine', 0.17, 100, 0.14);
          beep(100, 0.5, 'sine', 0.15, 50, 0.32);
          break;
        default:
          beep(600, 0.06, 'sine', 0.1, 600, 0);
      }
    }

    /* ------------------------------------------------------------------
     *  4.2 캔버스 / 레이아웃
     * ------------------------------------------------------------------ */

    var stage = document.createElement('div');
    stage.className = 'sec-stage';

    var canvas = document.createElement('canvas');
    canvas.className = 'sec-canvas';
    canvas.setAttribute('width', String(VW));
    canvas.setAttribute('height', String(VH));

    stage.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    if (!ctx) return { destroy: function () {} };

    var overlayStart = document.createElement('div');
    overlayStart.className = 'sec-overlay sec-overlay--start';
    var overlayEnd = document.createElement('div');
    overlayEnd.className = 'sec-overlay sec-overlay--end';
    stage.appendChild(overlayStart);
    stage.appendChild(overlayEnd);

    var box = { left: 0, top: 0, width: VW, height: VH, scale: 1 };
    var baseScale = 1;
    var dpr = 1;
    var prevRootPos = root.style.position || '';
    var resizeObs = null;

    function layout() {
      var rect = root.getBoundingClientRect();
      var rw = Math.max(1, rect.width);
      var rh = Math.max(1, rect.height);
      var sc = Math.min(rw / VW, rh / VH);

      var cssW = Math.round(VW * sc);
      var cssH = Math.round(VH * sc);
      var left = Math.round((rw - cssW) / 2);
      var top = Math.round((rh - cssH) / 2);

      box.left = left;
      box.top = top;
      box.width = cssW;
      box.height = cssH;
      box.scale = sc;

      canvas.style.left = left + 'px';
      canvas.style.top = top + 'px';
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';

      dpr = Math.min(2, Math.max(1, W.devicePixelRatio || 1));
      var bw = Math.max(1, Math.round(cssW * dpr));
      var bh = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== bw) canvas.width = bw;
      if (canvas.height !== bh) canvas.height = bh;
      baseScale = canvas.width / VW;

      var os = [overlayStart, overlayEnd];
      for (var i = 0; i < os.length; i++) {
        os[i].style.left = left + 'px';
        os[i].style.top = top + 'px';
        os[i].style.width = cssW + 'px';
        os[i].style.height = cssH + 'px';
      }

      if (!bgGrad) rebuildGradients();
    }

    /* ------------------------------------------------------------------
     *  4.3 스타일
     * ------------------------------------------------------------------ */

    var STYLE_ID = 'sec-style-shadow-echo';
    var styleEl = null;
    var styleOwned = false;

    var CSS = [
      '[hidden]{display:none!important}',
      '.sec-stage{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
      '.sec-stage *{box-sizing:border-box}',
      '.sec-canvas{position:absolute;display:block;border-radius:20px;touch-action:none;background:#080617;',
      'box-shadow:0 18px 60px rgba(0,0,0,.55),0 0 90px rgba(176,107,255,.14)}',
      '.sec-overlay{position:absolute;display:flex;align-items:center;justify-content:center;padding:18px;z-index:5}',
      '.sec-card{width:100%;max-width:324px;padding:26px 22px 20px;border-radius:22px;position:relative;',
      'overflow:hidden;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(16,12,38,.96),rgba(26,10,44,.97));',
      'border:1px solid rgba(176,107,255,.34);',
      'box-shadow:inset 0 0 0 1px rgba(124,240,255,.10),0 24px 64px rgba(0,0,0,.62),0 0 70px rgba(176,107,255,.18)}',
      '.sec-card:before{content:"";position:absolute;inset:-45% -55% auto auto;width:220px;height:220px;',
      'background:radial-gradient(circle,rgba(176,107,255,.34),rgba(176,107,255,0) 68%);pointer-events:none}',
      '.sec-card:after{content:"";position:absolute;inset:auto auto -50% -40%;width:240px;height:240px;',
      'background:radial-gradient(circle,rgba(124,240,255,.24),rgba(124,240,255,0) 68%);pointer-events:none}',
      '.sec-kicker{font-size:10px;letter-spacing:.34em;color:#9fd6ea;opacity:.9;margin:0 0 10px;text-transform:uppercase}',
      '.sec-title{margin:0;font-size:31px;line-height:1.08;font-weight:800;letter-spacing:-.02em;',
      'background:linear-gradient(100deg,#b8f7ff,#ffffff 44%,#c9a2ff);-webkit-background-clip:text;background-clip:text;',
      'color:transparent;text-shadow:0 0 34px rgba(176,107,255,.30)}',
      '.sec-sub{margin:5px 0 12px;font-size:10.5px;letter-spacing:.30em;color:rgba(170,200,230,.75)}',
      '.sec-desc{margin:0 0 12px;font-size:12.5px;line-height:1.62;color:rgba(214,232,248,.84);word-break:keep-all}',
      '.sec-how{list-style:none;margin:0 0 16px;padding:10px 12px;border-radius:13px;',
      'background:rgba(10,8,28,.74);border:1px solid rgba(140,160,230,.14);text-align:left}',
      '.sec-how li{font-size:11.5px;line-height:1.6;color:rgba(200,220,244,.9);padding:2px 0;display:flex;gap:8px}',
      '.sec-how b{color:#a8e9ff;font-weight:700;flex:0 0 auto}',
      '.sec-btn{-webkit-appearance:none;appearance:none;cursor:pointer;display:block;width:100%;',
      'padding:14px 12px;border-radius:14px;border:0;font-size:15.5px;font-weight:800;letter-spacing:.08em;',
      'color:#0d0620;background:linear-gradient(100deg,#8bf6ff,#d9c6ff 52%,#e7a8ff);',
      'box-shadow:0 10px 26px rgba(176,107,255,.36),inset 0 0 0 1px rgba(255,255,255,.45);',
      'transition:transform .12s ease,box-shadow .12s ease;font-family:inherit}',
      '.sec-btn:hover{transform:translateY(-1px);box-shadow:0 14px 32px rgba(176,107,255,.5),inset 0 0 0 1px rgba(255,255,255,.6)}',
      '.sec-btn:active{transform:scale(.975)}',
      '.sec-hint{margin:10px 0 0;font-size:10.5px;letter-spacing:.05em;color:rgba(155,180,215,.66)}',
      '.sec-stats{display:flex;gap:8px;margin:0 0 14px}',
      '.sec-stat{flex:1;padding:8px 4px;border-radius:12px;background:rgba(9,8,26,.84);',
      'border:1px solid rgba(140,160,230,.14)}',
      '.sec-stat span{display:block;font-size:9px;letter-spacing:.16em;color:rgba(150,175,210,.82);margin-bottom:3px}',
      '.sec-stat strong{font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums}',
      '.sec-stat--gold strong{color:#ffe066}',
      '.sec-fade{animation:secFade .26s ease both}',
      '@keyframes secFade{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}',
      '@media (max-width:360px){.sec-title{font-size:26px}.sec-card{padding:20px 16px 16px}.sec-desc{font-size:11.5px}}'
    ].join('');

    function injectStyle() {
      styleEl = document.getElementById(STYLE_ID);
      if (styleEl && styleEl.parentNode) { styleOwned = false; return; }
      styleOwned = true;
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
      styleEl.type = 'text/css';
      styleEl.appendChild(document.createTextNode(CSS));
      (document.head || document.body || document.documentElement).appendChild(styleEl);
    }

    /* ------------------------------------------------------------------
     *  4.4 DOM 카드
     * ------------------------------------------------------------------ */

    function el(tag, cls, text) {
      var node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }

    var btnStart = null;
    var btnRestart = null;
    var startCard = null;
    var endCard = null;
    var endTitle = null;
    var endReason = null;
    var endScore = null;
    var endBest = null;
    var endCoins = null;

    function buildStartCard() {
      var card = el('div', 'sec-card sec-fade');
      card.appendChild(el('p', 'sec-kicker', 'ARCADE · SHADOW CHASE'));
      card.appendChild(el('h2', 'sec-title', '그림자 분신'));
      card.appendChild(el('p', 'sec-sub', 'SHADOW ECHO'));
      card.appendChild(el('p', 'sec-desc',
        '지나간 내 길이 그림자가 되어 되돌아옵니다. 빛가루를 모아 콤보를 쌓되, ' +
        '내 그림자와 부딪히면 방어막이 깎입니다.'));

      var ul = el('ul', 'sec-how');
      var rows = [
        ['이동', '드래그 / ← →'],
        ['목표', '빛가루 수집'],
        ['주의', '내 그림자 회피']
      ];
      for (var i = 0; i < rows.length; i++) {
        var li = el('li');
        li.appendChild(el('b', null, rows[i][0]));
        li.appendChild(el('span', null, rows[i][1]));
        ul.appendChild(li);
      }
      card.appendChild(ul);

      btnStart = el('button', 'sec-btn', 'START');
      btnStart.setAttribute('type', 'button');
      card.appendChild(btnStart);
      card.appendChild(el('p', 'sec-hint', '5초마다 과거의 내가 소환됩니다'));

      startCard = card;
      overlayStart.innerHTML = '';
      overlayStart.appendChild(card);
      overlayStart.removeAttribute('hidden');
    }

    function buildEndCard() {
      var card = el('div', 'sec-card sec-fade');
      card.appendChild(el('p', 'sec-kicker', 'RUN COMPLETE'));
      endTitle = el('h2', 'sec-title', '게임 오버');
      card.appendChild(endTitle);

      endReason = el('p', 'sec-sub', '');
      card.appendChild(endReason);

      var stats = el('div', 'sec-stats');
      var s1 = el('div', 'sec-stat');
      s1.appendChild(el('span', null, 'SCORE'));
      endScore = el('strong', null, '0');
      s1.appendChild(endScore);
      var s2 = el('div', 'sec-stat');
      s2.appendChild(el('span', null, 'BEST'));
      endBest = el('strong', null, '0');
      s2.appendChild(endBest);
      var s3 = el('div', 'sec-stat sec-stat--gold');
      s3.appendChild(el('span', null, 'COIN'));
      endCoins = el('strong', null, '+0');
      s3.appendChild(endCoins);
      stats.appendChild(s1);
      stats.appendChild(s2);
      stats.appendChild(s3);
      card.appendChild(stats);

      var ul = el('ul', 'sec-how');
      var tips = [
        ['TIP', '콤보 12에서 FEVER · 그림자가 사냥감'],
        ['TIP', '정화의 빛은 오래된 그림자를 지운다']
      ];
      for (var i = 0; i < tips.length; i++) {
        var li = el('li');
        li.appendChild(el('b', null, tips[i][0]));
        li.appendChild(el('span', null, tips[i][1]));
        ul.appendChild(li);
      }
      card.appendChild(ul);

      btnRestart = el('button', 'sec-btn', 'RESTART');
      btnRestart.setAttribute('type', 'button');
      card.appendChild(btnRestart);

      endCard = card;
      overlayEnd.innerHTML = '';
      overlayEnd.appendChild(card);
      overlayEnd.setAttribute('hidden', '');
    }

    /* ------------------------------------------------------------------
     *  4.5 상태
     * ------------------------------------------------------------------ */

    var state = {
      mode: 'idle',
      score: 0,
      best: 0,
      combo: 0,
      maxCombo: 0,
      hearts: MAX_HEARTS,
      stage: 1,
      collected: 0,
      time: 0,
      fever: 0,
      feverOn: false,
      coins: 0,
      flash: 0,
      flashColor: '255,255,255',
      shake: 0,
      crisis: 0,
      banner: '',
      bannerSub: '',
      bannerT: 0,
      ghostTimer: REC_SEC + 0.6,
      moteTimer: 0.6,
      itemTimer: 9,
      surge: 0,
      overReason: ''
    };

    try {
      if (api && typeof api.getBest === 'function') {
        var gb = api.getBest();
        if (typeof gb === 'number' && isFinite(gb)) state.best = gb;
      } else if (api && typeof api.best === 'number') {
        state.best = api.best;
      }
    } catch (e) {}

    var player = {
      x: VW / 2,
      y: ARENA.y + ARENA.h * 0.55,
      tx: VW / 2,
      ty: ARENA.y + ARENA.h * 0.55,
      r: PLAYER_R,
      invuln: 0,
      trail: [],
      pulse: 0,
      vx: 0,
      vy: 0
    };

    var ghosts = [];
    var motes = [];
    var items = [];
    var parts = [];
    var shocks = [];
    var texts = [];
    var dust = [];
    var trace = [];
    var traceT = 0;
    var bgGrad = null;

    /* ------------------------------------------------------------------
     *  4.6 배경 초기화
     * ------------------------------------------------------------------ */

    function initAmbient() {
      dust.length = 0;
      for (var i = 0; i < 70; i++) {
        dust.push({
          x: rand(0, VW),
          y: rand(0, VH),
          z: rand(0.3, 1),
          r: rand(0.6, 2.2),
          sp: rand(4, 22),
          a: rand(0.1, 0.5),
          hue: Math.random() < 0.6 ? 190 : 280
        });
      }
    }

    function rebuildGradients() {
      if (!ctx) return;
      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#080617');
      bgGrad.addColorStop(0.45, '#0c0922');
      bgGrad.addColorStop(0.8, '#120a28');
      bgGrad.addColorStop(1, '#1a0a2c');
    }

    /* ------------------------------------------------------------------
     *  4.7 시작 / 종료 / 일시정지
     * ------------------------------------------------------------------ */

    function resetState() {
      state.score = 0;
      state.combo = 0;
      state.maxCombo = 0;
      state.hearts = MAX_HEARTS;
      state.stage = 1;
      state.collected = 0;
      state.time = 0;
      state.fever = 0;
      state.feverOn = false;
      state.coins = 0;
      state.flash = 0;
      state.shake = 0;
      state.crisis = 0;
      state.banner = '';
      state.bannerSub = '';
      state.bannerT = 0;
      state.ghostTimer = REC_SEC + 0.6;
      state.moteTimer = 0.3;
      state.itemTimer = 9;
      state.surge = 0;
      state.overReason = '';

      ghosts.length = 0;
      motes.length = 0;
      items.length = 0;
      parts.length = 0;
      shocks.length = 0;
      texts.length = 0;
      trace.length = 0;
      traceT = 0;

      player.x = VW / 2;
      player.y = ARENA.y + ARENA.h * 0.55;
      player.tx = player.x;
      player.ty = player.y;
      player.invuln = 0;
      player.trail.length = 0;
      player.pulse = 0;
      player.vx = 0;
      player.vy = 0;

      lastTime = 0;
    }

    function startGame() {
      if (destroyed) return;
      resetState();
      state.mode = 'playing';
      paused = false;
      userPaused = false;
      if (startCard) overlayStart.setAttribute('hidden', '');
      if (endCard) overlayEnd.setAttribute('hidden', '');
      pushBanner('STAGE 1', '빛가루를 모아라');
      sfx('tap');
      lastTime = 0;
    }

    function gameOver(reason) {
      if (state.mode !== 'playing') return;
      state.mode = 'over';
      state.overReason = reason || '';

      sfx('over');
      state.shake = 20;
      state.flash = 0.5;
      state.flashColor = '255,70,120';
      burst(player.x, player.y, C_DANGER, 44, 430);
      burst(player.x, player.y, '#ffffff', 16, 280);
      shock(player.x, player.y, C_DANGER, 240, 0.9, 4);

      var earned = Math.floor(state.score / 110) + state.maxCombo + (state.stage - 1) * 3;
      state.coins = clamp(earned, 0, COIN_CAP);
      if (state.coins > 0) apiCall('addCoins', state.coins);

      var isRecord = state.score > state.best;
      if (isRecord) {
        state.best = state.score;
        apiCall('setBest', state.best);
      }

      if (endTitle) endTitle.textContent = isRecord ? '기록 갱신' : '게임 오버';
      if (endScore) endScore.textContent = fmt(state.score);
      if (endBest) endBest.textContent = fmt(state.best);
      if (endCoins) endCoins.textContent = '+' + state.coins;
      if (endReason) {
        var msg = 'ECHO CAUGHT YOU';
        if (reason === 'hearts') msg = 'SHIELD BROKEN';
        endReason.textContent = msg + ' · STAGE ' + state.stage;
      }
      if (endCard) {
        overlayEnd.removeAttribute('hidden');
        if (endCard.animate && typeof endCard.animate === 'function') {
          try {
            endCard.animate(
              [{ transform: 'translateY(14px) scale(.96)', opacity: 0 },
               { transform: 'translateY(0) scale(1)', opacity: 1 }],
              { duration: 280, easing: 'cubic-bezier(.2,.9,.3,1)' }
            );
          } catch (e) {}
        }
      }
    }

    function setPaused(v) {
      userPaused = !!v;
      paused = !!v;
      lastTime = 0;
    }

    function isPausedNow() {
      if (paused || userPaused) return true;
      try {
        if (document.hidden) return true;
        if (api && api.paused === true) return true;
        if (api && api.isPaused === true) return true;
      } catch (e) {}
      return false;
    }

    function togglePause() {
      if (state.mode !== 'playing') return;
      setPaused(!(paused || userPaused));
      sfx('tap');
    }

    /* ------------------------------------------------------------------
     *  4.8 이펙트 헬퍼
     * ------------------------------------------------------------------ */

    function pushBanner(title, sub) {
      state.banner = title || '';
      state.bannerSub = sub || '';
      state.bannerT = 1.5;
    }

    function shakeIt(a) {
      state.shake = Math.min(26, state.shake + a);
    }

    function flashIt(rgb, a) {
      state.flashColor = rgb;
      state.flash = Math.max(state.flash, a);
    }

    function burst(x, y, color, count, speed) {
      var n = count || 12;
      var sp = speed || 240;
      for (var i = 0; i < n; i++) {
        var a = rand(0, TAU);
        var v = rand(sp * 0.25, sp);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: rand(0.3, 0.85),
          max: 0.85,
          r: rand(1.1, 3.2),
          color: color,
          drag: rand(0.86, 0.94),
          grav: rand(20, 140),
          kind: Math.random() < 0.25 ? 'line' : 'dot'
        });
      }
      if (parts.length > 420) parts.splice(0, parts.length - 420);
    }

    function shock(x, y, color, maxR, life, width) {
      shocks.push({
        x: x, y: y, r: 6,
        max: maxR || 110,
        life: life || 0.5,
        t: 0,
        color: color || '#fff',
        w: width || 2
      });
      if (shocks.length > 26) shocks.shift();
    }

    function floatText(x, y, text, color, size) {
      texts.push({
        x: x, y: y, vy: -58,
        life: 0.8, t: 0,
        text: text,
        color: color || '#fff',
        size: size || 17
      });
      if (texts.length > 22) texts.shift();
    }

    /* ------------------------------------------------------------------
     *  4.9 그림자 시스템
     * ------------------------------------------------------------------ */

    function recordTrace(dt) {
      traceT += dt;
      var step = 1 / REC_HZ;
      var guard = 0;
      while (traceT >= step && guard < 8) {
        traceT -= step;
        guard++;
        trace.push({ x: player.x, y: player.y });
        if (trace.length > REC_MAX) trace.shift();
      }
    }

    function ghostInterval() {
      var base = Math.max(2.6, REC_SEC - (state.stage - 1) * 0.42);
      if (state.crisis > 0) base *= 0.55;
      return base;
    }

    function maxGhosts() {
      return Math.min(8, 2 + Math.floor(state.stage / 2));
    }

    function spawnGhost() {
      if (trace.length < 8) return;
      if (ghosts.length >= maxGhosts()) {
        ghosts.shift();
      }
      var pts = new Array(trace.length);
      for (var i = 0; i < trace.length; i++) {
        pts[i] = { x: trace[i].x, y: trace[i].y };
      }
      var idx = ghostColorIndex++;
      ghosts.push({
        points: pts,
        idx: 0,
        r: GHOST_R,
        color: GHOST_COLORS[idx % GHOST_COLORS.length],
        x: pts[0].x,
        y: pts[0].y,
        born: 0,
        cool: 0,
        trail: [],
        alpha: 0
      });
      shock(pts[0].x, pts[0].y, ghosts[ghosts.length - 1].color, 120, 0.6, 2);
      burst(pts[0].x, pts[0].y, ghosts[ghosts.length - 1].color, 12, 180);
      sfx('tap');
    }

    var ghostColorIndex = 0;

    function updateGhosts(dt) {
      var step = REC_HZ;
      for (var i = ghosts.length - 1; i >= 0; i--) {
        var g = ghosts[i];
        g.born += dt;
        g.alpha = Math.min(1, g.alpha + dt * 1.6);
        if (g.cool > 0) g.cool -= dt;

        g.idx += dt * step;
        while (g.idx >= g.points.length) g.idx -= g.points.length;
        var at = Math.floor(g.idx) % g.points.length;
        var pt = g.points[at];
        g.x = pt.x;
        g.y = pt.y;

        g.trail.push({ x: g.x, y: g.y });
        if (g.trail.length > 7) g.trail.shift();

        /* 충돌 */
        var dx = g.x - player.x;
        var dy = g.y - player.y;
        var rr = (g.r + player.r) * 0.80;
        if (dx * dx + dy * dy < rr * rr) {
          if (state.feverOn) {
            if (g.cool <= 0) {
              g.cool = 1.4;
              var bonus = 30 * (1 + state.combo * 0.05);
              state.score += Math.round(bonus);
              burst(g.x, g.y, '#ffe066', 16, 240);
              shock(g.x, g.y, '#ffe066', 80, 0.4, 2);
              floatText(g.x, g.y - 12, '+' + Math.round(bonus), '#ffe066', 15);
              sfx('score');
              shakeIt(1.6);
            }
          } else if (player.invuln <= 0 && g.born > 0.5) {
            hitPlayer(g);
          }
        }
      }
    }

    function hitPlayer(g) {
      state.hearts -= 1;
      state.combo = 0;
      player.invuln = 1.6;
      state.shake = Math.min(26, state.shake + 18);
      state.flash = 0.42;
      state.flashColor = '255,60,110';

      sfx('hit');
      burst(player.x, player.y, C_DANGER, 24, 320);
      burst(g.x, g.y, g.color, 14, 220);
      shock(player.x, player.y, C_DANGER, 150, 0.55, 3);
      floatText(player.x, player.y - 20, 'HIT', C_DANGER, 18);

      if (state.hearts <= 0) {
        state.hearts = 0;
        gameOver('hearts');
      }
    }

    /* ------------------------------------------------------------------
     *  4.10 모트 / 아이템
     * ------------------------------------------------------------------ */

    function moteLife() {
      return Math.max(3.0, 6.4 - (state.stage - 1) * 0.32);
    }

    function spawnMote() {
      var maxMotes = Math.min(7, 4 + Math.floor(state.stage / 3));
      if (motes.length >= maxMotes) return;
      var p = null;
      for (var tries = 0; tries < 12; tries++) {
        var x = rand(ARENA.x + 46, ARENA.x + ARENA.w - 46);
        var y = rand(ARENA.y + 46, ARENA.y + ARENA.h - 46);
        var ok = true;
        for (var i = 0; i < ghosts.length; i++) {
          var dx = ghosts[i].x - x;
          var dy = ghosts[i].y - y;
          if (dx * dx + dy * dy < 92 * 92) { ok = false; break; }
        }
        if (ok) { p = { x: x, y: y }; break; }
      }
      if (!p) return;
      motes.push({
        x: p.x, y: p.y, r: 11,
        born: 0,
        life: moteLife(),
        seed: rand(0, 100),
        pull: 0
      });
    }

    function spawnItem() {
      var kind = Math.random() < 0.5 ? 'purify' : 'surge';
      items.push({
        kind: kind,
        x: rand(ARENA.x + 60, ARENA.x + ARENA.w - 60),
        y: rand(ARENA.y + 60, ARENA.y + ARENA.h - 60),
        r: 14,
        born: 0,
        life: 8,
        spin: rand(0, TAU)
      });
    }

    function updateMotes(dt) {
      var magnetR = state.surge > 0 ? 165 : 72;
      for (var i = motes.length - 1; i >= 0; i--) {
        var m = motes[i];
        m.born += dt;
        var dx = player.x - m.x;
        var dy = player.y - m.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;

        if (d < magnetR) {
          var pull = (1 - d / magnetR) * 640 * dt;
          m.x += (dx / d) * pull;
          m.y += (dy / d) * pull;
        }

        if (d < player.r + m.r) {
          motes.splice(i, 1);
          collect(m);
          if (state.mode !== 'playing') return;
          continue;
        }
        if (m.born >= m.life) {
          motes.splice(i, 1);
          burst(m.x, m.y, C_MOTE, 5, 90);
        }
      }

      for (var k = items.length - 1; k >= 0; k--) {
        var it = items[k];
        it.born += dt;
        it.spin += dt * 2;
        var idx = player.x - it.x;
        var idy = player.y - it.y;
        if (idx * idx + idy * idy < (player.r + it.r + 6) * (player.r + it.r + 6)) {
          items.splice(k, 1);
          takeItem(it);
          continue;
        }
        if (it.born >= it.life) items.splice(k, 1);
      }
    }

    function collect(m) {
      var stageMult = 1 + (state.stage - 1) * 0.14;
      var comboMult = 1 + Math.min(state.combo, 40) * 0.1;
      var feverMult = state.feverOn ? 3 : 1;
      var gain = Math.round(15 * stageMult * comboMult * feverMult);

      state.score += gain;
      state.combo += 1;
      state.collected += 1;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      player.pulse = Math.min(1.3, player.pulse + 0.5);
      shakeIt(2);
      flashIt('180,255,230', 0.07);

      burst(m.x, m.y, C_MOTE, 13, 220);
      shock(m.x, m.y, C_MOTE, 74, 0.4, 2);
      floatText(m.x, m.y - 12, '+' + gain, '#ffe066', 16);
      if (state.combo % 5 === 0 && state.combo > 0) sfx('combo');
      else sfx('score');

      if (!state.feverOn && state.combo >= COMBO_FEVER) startFever();

      var want = 1 + Math.floor(state.collected / 10);
      if (want > state.stage && state.stage < 60) stageUp();
    }

    function takeItem(it) {
      if (it.kind === 'purify') {
        if (ghosts.length) {
          var g = ghosts.shift();
          burst(g.x, g.y, '#ffffff', 26, 320);
          shock(g.x, g.y, C_PURIFY, 180, 0.7, 3);
          floatText(g.x, g.y - 14, 'PURIFY', C_PURIFY, 16);
          state.score += 40;
        } else {
          state.score += 20;
          floatText(it.x, it.y - 14, '+20', C_PURIFY, 15);
        }
        flashIt('220,250,255', 0.22);
        shakeIt(6);
      } else {
        state.surge = 5.5;
        flashIt('200,150,255', 0.24);
        floatText(it.x, it.y - 14, 'SURGE', C_SURGE, 16);
        shock(it.x, it.y, C_SURGE, 160, 0.6, 3);
      }
      sfx('combo');
    }

    function stageUp() {
      state.stage += 1;
      pushBanner('STAGE ' + state.stage, state.stage % 3 === 0 ? '위기 웨이브' : '그림자가 빨라진다');
      sfx('combo');
      if (state.stage >= 3 && state.stage % 3 === 0) {
        state.crisis = 2.6;
        flashIt('255,80,120', 0.24);
        spawnGhost();
        spawnGhost();
      }
    }

    /* ------------------------------------------------------------------
     *  4.11 피버
     * ------------------------------------------------------------------ */

    function startFever() {
      state.feverOn = true;
      state.fever = FEVER_TIME;
      state.combo = COMBO_FEVER;
      sfx('fever');
      flashIt('255,255,255', 0.34);
      shakeIt(12);
      pushBanner('FEVER TIME', '그림자가 사냥감이 된다 · 3X');
      shock(player.x, player.y, '#ffffff', 280, 1.0, 5);
      shock(player.x, player.y, '#ffe066', 230, 0.9, 3);
      burst(player.x, player.y, '#ffffff', 30, 400);
    }

    function endFever() {
      state.feverOn = false;
      state.fever = 0;
      state.combo = 0;
      pushBanner('FEVER END', '다시 빛가루를 모아라');
      shock(player.x, player.y, C_PLAYER, 170, 0.6, 2);
    }

    /* ------------------------------------------------------------------
     *  4.12 입력
     * ------------------------------------------------------------------ */

    var keys = { left: false, right: false, up: false, down: false };
    var pointerActive = false;
    var steerX = null;
    var steerY = null;

    function activeIsField() {
      try {
        var ae = document.activeElement;
        if (!ae) return false;
        var tag = (ae.tagName || '').toUpperCase();
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable === true;
      } catch (e) {
        return false;
      }
    }

    function markPlay() {
      if (playReported) return;
      playReported = true;
      apiCall('addPlay');
    }

    function toVirtual(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      var rw = rect.width || 1;
      var rh = rect.height || 1;
      return {
        x: ((clientX - rect.left) / rw) * VW,
        y: ((clientY - rect.top) / rh) * VH
      };
    }

    function handlePointerDown(e) {
      if (destroyed || activeIsField()) return;
      if (state.mode === 'over') return;
      if (state.mode === 'idle') return;

      var v = toVirtual(e.clientX, e.clientY);

      if (isPausedNow()) {
        if (v.x > 130 && v.x < 350 && v.y > 396 && v.y < 470) setPaused(false);
        return;
      }

      var dxp = v.x - (VW - 26);
      var dyp = v.y - 72;
      if (dxp * dxp + dyp * dyp < 26 * 26) {
        togglePause();
        return;
      }

      pointerActive = true;
      steerX = v.x;
      steerY = v.y;
      markPlay();
      if (e.cancelable) {
        try { e.preventDefault(); } catch (err) {}
      }
    }

    function handlePointerMove(e) {
      if (destroyed) return;
      if (state.mode !== 'playing' || isPausedNow()) return;
      var isMouse = !e.pointerType || e.pointerType === 'mouse' || e.pointerType === 'pen';
      if (!pointerActive && !isMouse) return;

      var v = toVirtual(e.clientX, e.clientY);
      steerX = v.x;
      steerY = v.y;
      markPlay();
      if (pointerActive && e.cancelable) {
        try { e.preventDefault(); } catch (err) {}
      }
    }

    function handlePointerUp() {
      pointerActive = false;
    }

    function handleKeyDown(e) {
      if (destroyed || activeIsField()) return;

      var code = e.code || '';
      var key = e.key || '';

      if (state.mode === 'idle') {
        if (code === 'Space' || key === 'Enter' || code === 'Enter' || code === 'NumpadEnter') {
          if (e.cancelable) e.preventDefault();
          startGame();
        }
        return;
      }
      if (state.mode === 'over') {
        if (code === 'Space' || key === 'Enter' || code === 'Enter' || code === 'KeyR') {
          if (e.cancelable) e.preventDefault();
          startGame();
        }
        return;
      }

      if (key === 'p' || key === 'P' || code === 'Escape') {
        if (e.cancelable) e.preventDefault();
        togglePause();
        return;
      }

      if (code === 'ArrowLeft' || code === 'KeyA') { keys.left = true; steerX = null; steerY = null; markPlay(); }
      else if (code === 'ArrowRight' || code === 'KeyD') { keys.right = true; steerX = null; steerY = null; markPlay(); }
      else if (code === 'ArrowUp' || code === 'KeyW') { keys.up = true; steerX = null; steerY = null; markPlay(); }
      else if (code === 'ArrowDown' || code === 'KeyS') { keys.down = true; steerX = null; steerY = null; markPlay(); }
      else if (code === 'Space') { if (e.cancelable) e.preventDefault(); }

      if ((code === 'ArrowLeft' || code === 'ArrowRight' || code === 'ArrowUp' || code === 'ArrowDown' ||
           code === 'Space') && e.cancelable) {
        e.preventDefault();
      }
    }

    function handleKeyUp(e) {
      if (destroyed) return;
      var code = e.code || '';
      if (code === 'ArrowLeft' || code === 'KeyA') keys.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') keys.right = false;
      if (code === 'ArrowUp' || code === 'KeyW') keys.up = false;
      if (code === 'ArrowDown' || code === 'KeyS') keys.down = false;
    }

    function handleBlur() {
      keys.left = keys.right = keys.up = keys.down = false;
      pointerActive = false;
      if (state.mode === 'playing' && !userPaused) setPaused(true);
    }

    function handleVisibility() {
      if (document.hidden && state.mode === 'playing') setPaused(true);
    }

    function handleResize() {
      layout();
    }

    /* ------------------------------------------------------------------
     *  4.13 루프
     * ------------------------------------------------------------------ */

    function frame(now) {
      if (destroyed) return;
      rafId = W.requestAnimationFrame(frame);

      if (!lastTime) lastTime = now;
      var dt = (now - lastTime) / 1000;
      lastTime = now;
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > 0.08) dt = 0.08;

      if (!isPausedNow()) {
        nowSec += dt;
        tick(dt);
      }
      render(nowSec);
    }

    function tick(dt) {
      updateAmbient(dt);

      if (state.mode !== 'playing') {
        updateParticles(dt);
        updateShocks(dt);
        updateTexts(dt);
        if (state.bannerT > 0) state.bannerT -= dt;
        if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.2);
        if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 46);
        return;
      }

      state.time += dt;
      if (state.bannerT > 0) state.bannerT -= dt;
      if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.4);
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 60);
      if (state.crisis > 0) state.crisis = Math.max(0, state.crisis - dt);
      if (state.surge > 0) state.surge = Math.max(0, state.surge - dt);
      if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);
      if (player.pulse > 0) player.pulse = Math.max(0, player.pulse - dt * 2.2);

      if (state.feverOn) {
        state.fever -= dt;
        if (state.fever <= 0) endFever();
      }

      /* 이동 */
      var sp = 430;
      var mvx = ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * sp * dt;
      var mvy = ((keys.down ? 1 : 0) - (keys.up ? 1 : 0)) * sp * dt;
      if (mvx !== 0 || mvy !== 0) {
        player.tx = clamp(player.tx + mvx, ARENA.x + PAD, ARENA.x + ARENA.w - PAD);
        player.ty = clamp(player.ty + mvy, ARENA.y + PAD, ARENA.y + ARENA.h - PAD);
      }
      if (steerX !== null && steerY !== null) {
        var cl = clampArena(steerX, steerY);
        player.tx = cl.x;
        player.ty = cl.y;
      }

      var px = player.x;
      var py = player.y;
      var ease = Math.min(1, dt * 16);
      player.x = lerp(player.x, player.tx, ease);
      player.y = lerp(player.y, player.ty, ease);
      player.vx = (player.x - px) / (dt || 0.016);
      player.vy = (player.y - py) / (dt || 0.016);

      player.trail.push({ x: player.x, y: player.y });
      if (player.trail.length > 14) player.trail.shift();

      recordTrace(dt);

      /* 그림자 소환 */
      state.ghostTimer -= dt;
      if (state.ghostTimer <= 0) {
        spawnGhost();
        state.ghostTimer = ghostInterval();
      }

      /* 모트 */
      state.moteTimer -= dt;
      if (state.moteTimer <= 0) {
        spawnMote();
        state.moteTimer = Math.max(0.38, 0.92 - (state.stage - 1) * 0.05);
      }

      /* 아이템 */
      state.itemTimer -= dt;
      if (state.itemTimer <= 0) {
        spawnItem();
        state.itemTimer = rand(9, 13);
      }

      updateGhosts(dt);
      if (state.mode !== 'playing') return;
      updateMotes(dt);
      updateParticles(dt);
      updateShocks(dt);
      updateTexts(dt);

      if (state.mode !== 'playing') return;

      /* 플레이어 잔불 */
      if (Math.random() < dt * 22) {
        parts.push({
          x: player.x + rand(-6, 6),
          y: player.y + rand(-6, 6),
          vx: rand(-30, 30),
          vy: rand(-40, 10),
          life: rand(0.25, 0.6),
          max: 0.6,
          r: rand(0.8, 1.8),
          color: C_PLAYER,
          drag: 0.9,
          grav: -8,
          kind: 'dot'
        });
      }
    }

    function updateAmbient(dt) {
      var boost = 1 + (state.stage - 1) * 0.1;
      for (var i = 0; i < dust.length; i++) {
        var d = dust[i];
        d.y += d.sp * dt * boost;
        d.x += Math.sin(nowSec * 0.6 + i) * dt * 6;
        if (d.y > VH + 6) {
          d.y = -6;
          d.x = rand(0, VW);
        }
      }
    }

    function updateParticles(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.vy += (p.grav || 0) * dt;
        p.vx *= Math.pow(p.drag || 0.9, dt * 60);
        p.vy *= Math.pow(p.drag || 0.9, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }

    function updateShocks(dt) {
      for (var i = shocks.length - 1; i >= 0; i--) {
        var s = shocks[i];
        s.t += dt;
        s.r = lerp(6, s.max, easeOutCubic(Math.min(1, s.t / s.life)));
        if (s.t >= s.life) shocks.splice(i, 1);
      }
    }

    function updateTexts(dt) {
      for (var i = texts.length - 1; i >= 0; i--) {
        var t = texts[i];
        t.t += dt;
        t.y += t.vy * dt;
        t.vy *= 0.94;
        if (t.t >= t.life) texts.splice(i, 1);
      }
    }

    /* ------------------------------------------------------------------
     *  4.14 렌더
     * ------------------------------------------------------------------ */

    function render(t) {
      if (!ctx) return;
      var s = baseScale;
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.clearRect(0, 0, VW, VH);

      ctx.save();
      if (state.shake > 0.2) {
        var amp = state.shake * 0.5;
        ctx.translate(rand(-amp, amp), rand(-amp, amp));
      }

      drawBackground(t);
      drawArena(t);
      drawGhostTrails(t);
      drawGhosts(t);
      drawMotes(t);
      drawItems(t);
      if (state.mode !== 'idle') drawPlayer(t);
      drawShocks();
      drawParticles();
      drawTexts();

      ctx.restore();

      drawVignette();
      drawHUD(t);
      drawFeverEdges(t);
      drawFlash();
      drawBanner(t);
      if (state.mode === 'idle') drawIdleHint(t);
      if (isPausedNow() && state.mode === 'playing') drawPauseScreen(t);
    }

    function drawBackground(t) {
      if (!bgGrad) rebuildGradients();
      ctx.fillStyle = bgGrad || '#080617';
      ctx.fillRect(0, 0, VW, VH);

      /* 네뷸라 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 3; i++) {
        var bx = VW * (0.5 + Math.sin(t * 0.22 + i * 2.2) * 0.36);
        var by = VH * (0.2 + i * 0.28 + Math.cos(t * 0.18 + i) * 0.1);
        var r = 190 + i * 40;
        var g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(80,60,200,0.16)' : 'rgba(60,200,255,0.11)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(bx - r, by - r, r * 2, r * 2);
      }
      ctx.restore();

      /* 먼지 */
      for (var k = 0; k < dust.length; k++) {
        var d = dust[k];
        ctx.globalAlpha = d.a * 0.8;
        ctx.fillStyle = d.hue === 190 ? 'rgba(150,240,255,1)' : 'rgba(190,140,255,1)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * d.z, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawArena(t) {
      ctx.save();
      rrPath(ctx, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 22);
      ctx.fillStyle = 'rgba(10,8,26,0.55)';
      ctx.fill();

      /* 내부 광원 */
      ctx.save();
      rrPath(ctx, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 22);
      ctx.clip();
      var bloom = ctx.createRadialGradient(VW / 2, ARENA.y + ARENA.h * 0.46, 10, VW / 2, ARENA.y + ARENA.h * 0.46, ARENA.h * 0.72);
      bloom.addColorStop(0, state.feverOn ? 'rgba(255,220,120,0.10)' : 'rgba(120,90,255,0.13)');
      bloom.addColorStop(0.55, 'rgba(80,60,180,0.05)');
      bloom.addColorStop(1, 'rgba(20,10,50,0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
      ctx.restore();

      /* 내부 격자 */
      ctx.save();
      rrPath(ctx, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 22);
      ctx.clip();
      ctx.strokeStyle = 'rgba(140,110,255,0.10)';
      ctx.lineWidth = 1;
      var gap = 58;
      var off = (t * 14) % gap;
      for (var x = ARENA.x - gap; x < ARENA.x + ARENA.w + gap; x += gap) {
        ctx.beginPath();
        ctx.moveTo(x + off, ARENA.y);
        ctx.lineTo(x + off, ARENA.y + ARENA.h);
        ctx.stroke();
      }
      for (var y = ARENA.y - gap; y < ARENA.y + ARENA.h + gap; y += gap) {
        ctx.beginPath();
        ctx.moveTo(ARENA.x, y + off);
        ctx.lineTo(ARENA.x + ARENA.w, y + off);
        ctx.stroke();
      }
      ctx.restore();

      /* 테두리 */
      var glow = state.feverOn ? 'rgba(255,255,255,' : 'rgba(124,240,255,';
      ctx.strokeStyle = glow + '0.45)';
      ctx.lineWidth = 2;
      rrPath(ctx, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 22);
      ctx.stroke();

      ctx.strokeStyle = glow + '0.12)';
      ctx.lineWidth = 8;
      rrPath(ctx, ARENA.x, ARENA.y, ARENA.w, ARENA.h, 22);
      ctx.stroke();

      /* 코너 브래킷 */
      ctx.strokeStyle = glow + '0.85)';
      ctx.lineWidth = 2.5;
      var L = 26;
      var corners = [
        [ARENA.x, ARENA.y, 1, 1],
        [ARENA.x + ARENA.w, ARENA.y, -1, 1],
        [ARENA.x, ARENA.y + ARENA.h, 1, -1],
        [ARENA.x + ARENA.w, ARENA.y + ARENA.h, -1, -1]
      ];
      for (var c = 0; c < corners.length; c++) {
        var cx = corners[c][0];
        var cy = corners[c][1];
        var sx = corners[c][2];
        var sy = corners[c][3];
        ctx.beginPath();
        ctx.moveTo(cx + sx * L, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + sy * L);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawGhostTrails(t) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < ghosts.length; i++) {
        var g = ghosts[i];
        var col = state.feverOn ? '#ffe066' : g.color;
        for (var k = 0; k < g.trail.length; k++) {
          var p = (k + 1) / g.trail.length;
          ctx.globalAlpha = p * 0.20 * g.alpha;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(g.trail[k].x, g.trail[k].y, g.r * p * 0.85, 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function drawGhosts(t) {
      for (var i = 0; i < ghosts.length; i++) {
        var g = ghosts[i];
        var col = state.feverOn ? '#ffe066' : g.color;

        /* 글로우 */
        var gg = ctx.createRadialGradient(g.x, g.y, g.r * 0.3, g.x, g.y, g.r * 2.6);
        gg.addColorStop(0, hexA(col, 0.42));
        gg.addColorStop(0.55, hexA(col, 0.14));
        gg.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r * 2.6, 0, TAU);
        ctx.fill();

        /* 외곽 링 */
        ctx.save();
        ctx.globalAlpha = 0.55 * g.alpha;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = -t * 20;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r + 7 + Math.sin(t * 3 + i) * 2, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        /* 몸통 */
        var bg = ctx.createRadialGradient(g.x - 4, g.y - 5, 2, g.x, g.y, g.r);
        bg.addColorStop(0, hexA(col, 0.85));
        bg.addColorStop(0.6, hexA(col, 0.42));
        bg.addColorStop(1, hexA(col, 0.08));
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = hexA(col, 0.9);
        ctx.lineWidth = 1.6;
        ctx.stroke();

        /* 눈 */
        ctx.fillStyle = 'rgba(6,8,22,0.85)';
        ctx.beginPath();
        ctx.arc(g.x - 4, g.y - 2, 2.2, 0, TAU);
        ctx.arc(g.x + 4, g.y - 2, 2.2, 0, TAU);
        ctx.fill();
      }
    }

    function hexA(hex, a) {
      if (!hex || hex.charAt(0) !== '#') return 'rgba(255,255,255,' + a + ')';
      var r = parseInt(hex.substr(1, 2), 16);
      var g = parseInt(hex.substr(3, 2), 16);
      var b = parseInt(hex.substr(5, 2), 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
    }

    function drawMotes(t) {
      for (var i = 0; i < motes.length; i++) {
        var m = motes[i];
        var frac = m.born / m.life;
        var blink = frac > 0.72 ? (0.4 + 0.6 * Math.abs(Math.sin(t * 12))) : 1;
        var bob = Math.sin(t * 3 + m.seed) * 3;

        ctx.save();
        ctx.globalAlpha = blink;

        var g = ctx.createRadialGradient(m.x, m.y + bob, 0, m.x, m.y + bob, 30);
        g.addColorStop(0, 'rgba(255,240,170,0.95)');
        g.addColorStop(0.45, 'rgba(255,200,80,0.4)');
        g.addColorStop(1, 'rgba(255,190,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y + bob, 30, 0, TAU);
        ctx.fill();

        ctx.fillStyle = '#fffbe8';
        ctx.beginPath();
        polyPath(ctx, m.x, m.y + bob, 4, 8, t * 1.6 + m.seed);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,220,120,0.8)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(m.x, m.y + bob, m.r + 6, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawItems(t) {
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var col = it.kind === 'purify' ? C_PURIFY : C_SURGE;
        var pulse = 1 + Math.sin(t * 4 + it.born) * 0.08;

        var g = ctx.createRadialGradient(it.x, it.y, 2, it.x, it.y, 34);
        g.addColorStop(0, hexA(col, 0.8));
        g.addColorStop(0.5, hexA(col, 0.25));
        g.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(it.x, it.y, 34, 0, TAU);
        ctx.fill();

        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.spin);
        ctx.scale(pulse, pulse);
        polyPath(ctx, 0, 0, it.kind === 'purify' ? 3 : 6, it.r, 0);
        ctx.fillStyle = hexA(col, 0.85);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = 'rgba(10,10,30,0.9)';
        ctx.font = '800 10px "Pretendard", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.kind === 'purify' ? 'P' : 'S', it.x, it.y + 1);
      }
    }

    function drawPlayer(t) {
      var blink = player.invuln > 0 && Math.floor(t * 14) % 2 === 0;

      /* 잔상 트레일 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < player.trail.length; i++) {
        var p = (i + 1) / player.trail.length;
        var spd = clamp(Math.abs(player.vx) / 500 + Math.abs(player.vy) / 500, 0, 1);
        ctx.globalAlpha = p * (0.16 + spd * 0.22);
        ctx.fillStyle = state.feverOn ? '#ffffff' : C_PLAYER;
        ctx.beginPath();
        ctx.arc(player.trail[i].x, player.trail[i].y, player.r * p * 0.8, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      if (blink) return;

      var pr = player.r * (1 + player.pulse * 0.16);

      /* 글로우 */
      var g = ctx.createRadialGradient(player.x, player.y, 2, player.x, player.y, pr * 3.4);
      g.addColorStop(0, C_PLAYER_GLOW + '0.72)');
      g.addColorStop(0.45, C_PLAYER_GLOW + '0.24)');
      g.addColorStop(1, C_PLAYER_GLOW + '0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(player.x, player.y, pr * 3.4, 0, TAU);
      ctx.fill();

      /* 회전 링 */
      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(t * 1.4);
      ctx.strokeStyle = state.feverOn ? '#ffe066' : 'rgba(190,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, pr + 9, 0.2, 1.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, pr + 9, Math.PI + 0.2, Math.PI + 1.6);
      ctx.stroke();
      ctx.restore();

      /* 몸통 */
      var bg = ctx.createRadialGradient(player.x - 4, player.y - 5, 1, player.x, player.y, pr);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.42, state.feverOn ? '#fff6c0' : C_PLAYER);
      bg.addColorStop(1, 'rgba(8,20,36,0.95)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(player.x, player.y, pr, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      /* 코어 점 */
      ctx.fillStyle = 'rgba(4,12,24,0.85)';
      ctx.beginPath();
      ctx.arc(player.x, player.y, pr * 0.38, 0, TAU);
      ctx.fill();

      /* 서지 오라 */
      if (state.surge > 0) {
        ctx.save();
        ctx.globalAlpha = 0.10 + 0.06 * Math.sin(t * 8);
        ctx.strokeStyle = C_SURGE;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 10]);
        ctx.lineDashOffset = -t * 40;
        ctx.beginPath();
        ctx.arc(player.x, player.y, 165, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    function drawShocks() {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < shocks.length; i++) {
        var s = shocks[i];
        var k = s.t / s.life;
        ctx.globalAlpha = Math.max(0, (1 - k) * 0.9);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.max(0.4, s.w * (1 - k));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function drawParticles() {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a * 0.95;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;
        if (p.kind === 'line') {
          ctx.lineWidth = Math.max(1, p.r * 0.8);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.016, p.y - p.vy * 0.016);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (0.4 + a * 0.6), 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function drawTexts() {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < texts.length; i++) {
        var t = texts[i];
        var k = t.t / t.life;
        ctx.globalAlpha = Math.max(0, 1 - k * k);
        ctx.font = '800 ' + t.size + 'px "Pretendard", system-ui, sans-serif';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(4,4,16,0.85)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    /* ------------------------------------------------------------------
     *  4.15 HUD
     * ------------------------------------------------------------------ */

    function drawHUD(t) {
      if (state.mode === 'idle') return;
      ctx.save();

      /* 점수 */
      rrPath(ctx, 14, 14, 178, 60, 16);
      ctx.fillStyle = 'rgba(8,7,24,0.84)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,120,255,0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(160,180,230,0.85)';
      ctx.font = '600 9.5px "Pretendard", system-ui, sans-serif';
      ctx.fillText('SCORE', 28, 34);

      ctx.fillStyle = C_INK;
      ctx.font = '800 29px "Pretendard", system-ui, sans-serif';
      ctx.fillText(fmt(state.score), 28, 63);

      /* 스테이지 */
      rrPath(ctx, 200, 16, 80, 26, 13);
      ctx.fillStyle = 'rgba(10,8,30,0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,120,255,0.26)';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(200,190,255,0.95)';
      ctx.font = '800 11px "Pretendard", system-ui, sans-serif';
      ctx.fillText('STAGE ' + state.stage, 240, 33);

      /* 하트 */
      for (var i = 0; i < MAX_HEARTS; i++) {
        var hx = VW - 24 - i * 26;
        var hy = 26;
        var alive = i < state.hearts;
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.rect(-6.5, -6.5, 13, 13);
        if (alive) {
          ctx.fillStyle = 'rgba(255,80,130,0.92)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,200,220,0.9)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(130,150,190,0.45)';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
        ctx.restore();
      }

      /* 일시정지 */
      ctx.beginPath();
      ctx.arc(VW - 26, 72, 16, 0, TAU);
      ctx.fillStyle = 'rgba(10,8,30,0.8)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,120,255,0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(210,220,255,0.9)';
      ctx.fillRect(VW - 32, 65, 4, 14);
      ctx.fillRect(VW - 24, 65, 4, 14);

      /* 콤보 게이지 */
      var cw = 140;
      var cx = VW / 2 - cw / 2;
      var cy = 88;
      rrPath(ctx, cx, cy, cw, 7, 4);
      ctx.fillStyle = 'rgba(10,8,30,0.85)';
      ctx.fill();
      var frac = state.feverOn ? 1 : clamp(state.combo / COMBO_FEVER, 0, 1);
      if (frac > 0) {
        var g = ctx.createLinearGradient(cx, 0, cx + cw, 0);
        if (state.feverOn) {
          g.addColorStop(0, '#8bf6ff');
          g.addColorStop(0.5, '#ffffff');
          g.addColorStop(1, '#ffe066');
        } else {
          g.addColorStop(0, C_PLAYER);
          g.addColorStop(1, A2);
        }
        ctx.fillStyle = g;
        rrPath(ctx, cx, cy, Math.max(3, cw * frac), 7, 4);
        ctx.fill();
      }

      if (state.combo > 1) {
        ctx.save();
        ctx.translate(VW / 2, 136);
        var pop = 1 + Math.sin(clamp(state.combo / 6, 0, 1) * Math.PI) * 0.05;
        ctx.scale(pop, pop);
        ctx.textAlign = 'center';
        ctx.font = '900 25px "Pretendard", system-ui, sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(4,4,16,0.82)';
        var label = state.feverOn ? ('FEVER x3 · ' + Math.max(0, state.fever).toFixed(1) + 's') : ('COMBO x' + state.combo);
        ctx.strokeText(label, 0, 0);
        ctx.fillStyle = state.feverOn ? '#ffffff' : C_MOTE;
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }

      /* 그림자 수 / 서지 */
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(170,190,230,0.7)';
      ctx.font = '700 9px "Pretendard", system-ui, sans-serif';
      ctx.fillText('ECHO ' + ghosts.length, 16, VH - 24);

      if (state.surge > 0) {
        ctx.textAlign = 'right';
        ctx.fillStyle = C_SURGE;
        ctx.fillText('SURGE ' + state.surge.toFixed(1) + 's', VW - 16, VH - 24);
      }

      ctx.restore();
    }

    function drawVignette() {
      var g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.3, VW / 2, VH / 2, VH * 0.8);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      if (state.crisis > 0) {
        var a = 0.14 + 0.1 * Math.sin(nowSec * 12);
        var cg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.28, VW / 2, VH / 2, VH * 0.74);
        cg.addColorStop(0, 'rgba(255,40,90,0)');
        cg.addColorStop(1, 'rgba(255,40,90,' + clamp(a, 0, 0.4).toFixed(3) + ')');
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, VW, VH);
      }
    }

    function drawFeverEdges(t) {
      if (!state.feverOn) return;
      var a = 0.5 + 0.4 * Math.sin(t * 9);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 3; i++) {
        ctx.globalAlpha = (0.18 - i * 0.045) * a;
        ctx.strokeStyle = i === 0 ? '#ffffff' : (i === 1 ? C_PLAYER : '#ffe066');
        ctx.lineWidth = 9 - i * 3;
        rrPath(ctx, 6 + i * 4, 6 + i * 4, VW - 12 - i * 8, VH - 12 - i * 8, 18);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

    }

    function drawFlash() {
      if (state.flash <= 0) return;
      ctx.save();
      ctx.globalAlpha = state.flash * 0.55;
      ctx.fillStyle = 'rgba(' + state.flashColor + ',1)';
      ctx.fillRect(0, 0, VW, VH);
      ctx.restore();
    }

    function drawBanner(t) {
      if (state.bannerT <= 0 || !state.banner) return;
      var p = state.bannerT / 1.5;
      var a = p > 0.78 ? (1 - p) / 0.22 : clamp(p / 0.3, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = '900 31px "Pretendard", system-ui, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(4,4,16,0.82)';
      ctx.strokeText(state.banner, VW / 2, VH * 0.42);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(state.banner, VW / 2, VH * 0.42);
      if (state.bannerSub) {
        ctx.font = '700 13px "Pretendard", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(190,210,255,0.9)';
        ctx.fillText(state.bannerSub, VW / 2, VH * 0.42 + 26);
      }
      ctx.restore();
    }

    function drawIdleHint(t) {
      ctx.save();
      ctx.globalAlpha = 0.32 + 0.12 * Math.sin(t * 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a9e9ff';
      ctx.font = '700 12px "Pretendard", system-ui, sans-serif';
      ctx.fillText('DRAG TO MOVE · MIND YOUR ECHO', VW / 2, VH - 26);
      ctx.restore();
    }

    function drawPauseScreen(t) {
      ctx.save();
      ctx.fillStyle = 'rgba(5,4,16,0.74)';
      ctx.fillRect(0, 0, VW, VH);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#eef7ff';
      ctx.font = '900 34px "Pretendard", system-ui, sans-serif';
      ctx.fillText('PAUSED', VW / 2, 330);

      ctx.fillStyle = 'rgba(170,190,230,0.8)';
      ctx.font = '600 12px "Pretendard", system-ui, sans-serif';
      ctx.fillText('잠시 숨을 고르세요', VW / 2, 358);

      rrPath(ctx, 130, 396, 220, 74, 18);
      ctx.fillStyle = 'rgba(14,12,38,0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(176,107,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#b6f2ff';
      ctx.font = '800 17px "Pretendard", system-ui, sans-serif';
      ctx.fillText('▶  계속하기', VW / 2, 428);
      ctx.fillStyle = 'rgba(160,180,220,0.7)';
      ctx.font = '600 11px "Pretendard", system-ui, sans-serif';
      ctx.fillText('TAP HERE / P / ESC', VW / 2, 450);

      ctx.fillStyle = 'rgba(160,180,220,0.55)';
      ctx.font = '600 10px "Pretendard", system-ui, sans-serif';
      ctx.fillText('SCORE ' + fmt(state.score) + '  ·  STAGE ' + state.stage, VW / 2, 510);
      ctx.restore();
    }

    /* ------------------------------------------------------------------
     *  4.16 바인딩
     * ------------------------------------------------------------------ */

    function bindAll() {
      on(window, 'resize', handleResize);
      on(window, 'blur', handleBlur);
      on(window, 'orientationchange', handleResize);
      on(document, 'visibilitychange', handleVisibility);
      on(canvas, 'pointerdown', handlePointerDown, { passive: false });
      on(window, 'pointermove', handlePointerMove, { passive: false });
      on(window, 'pointerup', handlePointerUp);
      on(window, 'pointercancel', handlePointerUp);
      on(window, 'keydown', handleKeyDown);
      on(window, 'keyup', handleKeyUp);

      on(btnStart, 'click', function (e) {
        try { e.preventDefault(); } catch (err) {}
        startGame();
      });
      on(btnRestart, 'click', function (e) {
        try { e.preventDefault(); } catch (err) {}
        startGame();
      });

      if (typeof W.ResizeObserver === 'function') {
        try {
          resizeObs = new W.ResizeObserver(function () { handleResize(); });
          resizeObs.observe(root);
        } catch (e) {
          resizeObs = null;
        }
      }
    }

    /* ------------------------------------------------------------------
     *  4.17 파괴
     * ------------------------------------------------------------------ */

    function destroy() {
      if (destroyed) return;
      destroyed = true;

      if (rafId) {
        try { W.cancelAnimationFrame(rafId); } catch (e) {}
        rafId = 0;
      }
      for (var i = 0; i < timers.length; i++) {
        try { clearTimeout(timers[i]); } catch (e) {}
      }
      timers.length = 0;

      if (resizeObs) {
        try { resizeObs.disconnect(); } catch (e) {}
        resizeObs = null;
      }

      for (var c = 0; c < cleanups.length; c++) {
        try { cleanups[c](); } catch (e) {}
      }
      cleanups.length = 0;

      ghosts.length = 0;
      motes.length = 0;
      items.length = 0;
      parts.length = 0;
      shocks.length = 0;
      texts.length = 0;
      dust.length = 0;
      trace.length = 0;

      if (actx) {
        try { actx.close(); } catch (e) {}
        actx = null;
        amaster = null;
      }

      if (styleOwned && styleEl && styleEl.parentNode) {
        try { styleEl.parentNode.removeChild(styleEl); } catch (e) {}
      }
      styleEl = null;
      styleOwned = false;

      if (stage && stage.parentNode) {
        try { stage.parentNode.removeChild(stage); } catch (e) {}
      }

      if (root) {
        try { root.style.position = prevRootPos; } catch (e) {}
      }

      ctx = null;
      canvas = null;
    }

    /* ------------------------------------------------------------------
     *  4.18 부트
     * ------------------------------------------------------------------ */

    injectStyle();

    if (root.style.position === '' || root.style.position === 'static') {
      root.style.position = 'relative';
    }
    root.appendChild(stage);

    initAmbient();
    rebuildGradients();
    layout();

    buildStartCard();
    buildEndCard();
    bindAll();

    rafId = W.requestAnimationFrame(frame);

    if (api && typeof api.setPauseHandler === 'function') {
      api.setPauseHandler(function (v) { setPaused(!!v); });
    }

    return {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      restart: function () { startGame(); },
      setPaused: setPaused,
      getScore: function () { return state.score; },
      __qa: !W.__GL_QA ? undefined : {
        state: function () {
          return {
            mode: state.mode, paused: !!(paused || userPaused),
            score: state.score, combo: state.combo, maxCombo: state.maxCombo,
            hearts: state.hearts, stage: state.stage, collected: state.collected,
            fever: !!state.feverOn, coins: state.coins, time: +state.time.toFixed(1)
          };
        }
      }
    };
  }
})();
