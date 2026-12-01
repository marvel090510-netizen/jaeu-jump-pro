/*!
 * ============================================================================
 *  RING SYNC  /  링 싱크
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

  var A1 = '#ffcf5c';
  var A2 = '#5ce1e6';

  var C_GOLD = '#ffcf5c';
  var C_GOLD_SOFT = 'rgba(255,207,92,';
  var C_TEAL = '#5ce1e6';
  var C_TEAL_SOFT = 'rgba(92,225,230,';
  var C_PERFECT = '#ffffff';
  var C_MISS = '#ff4d6d';
  var C_INK = '#eef7ff';

  var DIAL = { cx: 240, cy: 456, R: 152, core: 44 };

  var COMBO_FEVER = 12;
  var FEVER_TIME = 8;
  var MAX_HEARTS = 3;
  var COIN_CAP = 40;
  var STAGE_STEP = 8;          // 몇 히트마다 스테이지 업

  var BASE_HALF = 0.40;        // 표적 반각(라디안)
  var MIN_HALF = 0.15;
  var BASE_SPEED = 1.55;       // 침 각속도(rad/s)
  var MAX_SPEED = 4.2;
  var BASE_LIFE = 3.5;
  var MIN_LIFE = 1.7;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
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

  /* 가장 짧은 부호 있는 각도 차이 (-PI..PI) */
  function angDiff(a, b) {
    var d = (a - b) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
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

  function withAlpha(hex, a) {
    if (!hex || hex.charAt(0) !== '#') return 'rgba(255,255,255,' + a + ')';
    var r = parseInt(hex.substr(1, 2), 16);
    var g = parseInt(hex.substr(3, 2), 16);
    var b = parseInt(hex.substr(5, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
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

      var bg = ctx.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#0a0710');
      bg.addColorStop(0.5, '#120c1e');
      bg.addColorStop(1, '#1a0d22');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, VW, VH);

      var cx = DIAL.cx;
      var cy = DIAL.cy;
      var R = DIAL.R;

      /* 후광 */
      var halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, R * 2.1);
      halo.addColorStop(0, 'rgba(255,207,92,0.16)');
      halo.addColorStop(0.5, 'rgba(92,225,230,0.06)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(cx - R * 2.1, cy - R * 2.1, R * 4.2, R * 4.2);

      /* 눈금 */
      for (var i = 0; i < 60; i++) {
        var a = (i / 60) * TAU;
        var inner = R - (i % 5 === 0 ? 14 : 7);
        ctx.strokeStyle = i % 5 === 0 ? 'rgba(255,220,150,0.55)' : 'rgba(120,160,200,0.22)';
        ctx.lineWidth = i % 5 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        ctx.stroke();
      }

      /* 링 */
      ctx.strokeStyle = 'rgba(255,207,92,0.35)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();

      /* 표적 호 */
      var targetA = t * 0.9 + 0.6;
      var half = 0.34;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(92,225,230,0.28)';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(cx, cy, R, targetA - half, targetA + half);
      ctx.stroke();
      ctx.strokeStyle = C_TEAL;
      ctx.lineWidth = 22;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(cx, cy, R, targetA - half * 0.28, targetA + half * 0.28);
      ctx.stroke();
      ctx.restore();

      /* 침 */
      var pa = t * 1.6;
      var tipX = cx + Math.cos(pa) * (R + 6);
      var tipY = cy + Math.sin(pa) * (R + 6);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(pa) * 18, cy + Math.sin(pa) * 18);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.lineCap = 'butt';

      var pg = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, 26);
      pg.addColorStop(0, 'rgba(255,255,255,0.95)');
      pg.addColorStop(0.4, 'rgba(255,207,92,0.55)');
      pg.addColorStop(1, 'rgba(255,207,92,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 26, 0, TAU);
      ctx.fill();

      /* 중앙 */
      ctx.fillStyle = '#0b0a18';
      ctx.beginPath();
      ctx.arc(cx, cy, DIAL.core, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,207,92,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = C_GOLD;
      ctx.font = '800 20px "Pretendard", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SYNC', cx, cy + 1);

      /* 하단 페이드 */
      var fade = ctx.createLinearGradient(0, VH - 120, 0, VH);
      fade.addColorStop(0, 'rgba(10,7,16,0)');
      fade.addColorStop(1, 'rgba(10,7,16,0.95)');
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
    id: 'ring-sync',
    name: '링 싱크',
    icon: '🎯',
    genre: '아케이드 · 정밀 타이밍',
    desc: '회전하는 침이 표적 호에 들어오는 순간을 노려라. 정중앙에 가까울수록 PERFECT, 연속 적중이 배수를 키운다.',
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
          beep(620, 0.06, 'square', 0.12, 880, 0);
          break;
        case 'score':
          beep(760, 0.08, 'triangle', 0.2, 1140, 0);
          break;
        case 'combo':
          beep(880, 0.07, 'square', 0.16, 1320, 0);
          beep(1320, 0.09, 'triangle', 0.13, 1760, 0.05);
          break;
        case 'fever':
          beep(400, 0.18, 'sawtooth', 0.13, 800, 0);
          beep(800, 0.24, 'square', 0.11, 1600, 0.08);
          break;
        case 'hit':
          beep(180, 0.3, 'sawtooth', 0.24, 52, 0);
          break;
        case 'over':
          beep(400, 0.22, 'triangle', 0.2, 200, 0);
          beep(200, 0.34, 'sine', 0.17, 96, 0.14);
          beep(96, 0.5, 'sine', 0.15, 48, 0.32);
          break;
        default:
          beep(600, 0.06, 'sine', 0.1, 600, 0);
      }
    }

    /* ------------------------------------------------------------------
     *  4.2 캔버스 / 레이아웃
     * ------------------------------------------------------------------ */

    var stage = document.createElement('div');
    stage.className = 'rs-stage';

    var canvas = document.createElement('canvas');
    canvas.className = 'rs-canvas';
    canvas.setAttribute('width', String(VW));
    canvas.setAttribute('height', String(VH));

    stage.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    if (!ctx) return { destroy: function () {} };

    var overlayStart = document.createElement('div');
    overlayStart.className = 'rs-overlay rs-overlay--start';
    var overlayEnd = document.createElement('div');
    overlayEnd.className = 'rs-overlay rs-overlay--end';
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

    var STYLE_ID = 'rs-style-ring-sync';
    var styleEl = null;
    var styleOwned = false;

    var CSS = [
      '[hidden]{display:none!important}',
      '.rs-stage{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
      '.rs-stage *{box-sizing:border-box}',
      '.rs-canvas{position:absolute;display:block;border-radius:20px;touch-action:none;background:#0a0710;',
      'box-shadow:0 18px 60px rgba(0,0,0,.55),0 0 90px rgba(255,207,92,.12)}',
      '.rs-overlay{position:absolute;display:flex;align-items:center;justify-content:center;padding:18px;z-index:5}',
      '.rs-card{width:100%;max-width:324px;padding:26px 22px 20px;border-radius:22px;position:relative;',
      'overflow:hidden;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(16,12,24,.985),rgba(24,10,22,.99));',
      'border:1px solid rgba(255,207,92,.34);',
      'box-shadow:inset 0 0 0 1px rgba(92,225,230,.10),0 24px 64px rgba(0,0,0,.62),0 0 70px rgba(255,207,92,.16)}',
      '.rs-card:before{content:"";position:absolute;inset:-45% -55% auto auto;width:220px;height:220px;',
      'background:radial-gradient(circle,rgba(255,207,92,.30),rgba(255,207,92,0) 68%);pointer-events:none}',
      '.rs-card:after{content:"";position:absolute;inset:auto auto -50% -40%;width:240px;height:240px;',
      'background:radial-gradient(circle,rgba(92,225,230,.22),rgba(92,225,230,0) 68%);pointer-events:none}',
      '.rs-kicker{font-size:10px;letter-spacing:.34em;color:#e8c489;opacity:.9;margin:0 0 10px;text-transform:uppercase}',
      '.rs-title{margin:0;font-size:31px;line-height:1.08;font-weight:800;letter-spacing:-.02em;',
      'background:linear-gradient(100deg,#fff3cf,#ffffff 42%,#d6fbff);-webkit-background-clip:text;background-clip:text;',
      'color:transparent;text-shadow:0 0 34px rgba(255,207,92,.28)}',
      '.rs-sub{margin:5px 0 12px;font-size:10.5px;letter-spacing:.30em;color:rgba(220,200,170,.75)}',
      '.rs-desc{margin:0 0 12px;font-size:12.5px;line-height:1.62;color:rgba(238,244,252,.92);word-break:keep-all}',
      '.rs-how{list-style:none;margin:0 0 16px;padding:10px 12px;border-radius:13px;',
      'background:rgba(14,10,22,.74);border:1px solid rgba(200,170,120,.16);text-align:left}',
      '.rs-how li{font-size:11.5px;line-height:1.6;color:rgba(228,238,250,.95);padding:2px 0;display:flex;gap:8px}',
      '.rs-how b{color:#ffd98a;font-weight:700;flex:0 0 auto}',
      '.rs-btn{-webkit-appearance:none;appearance:none;cursor:pointer;display:block;width:100%;',
      'padding:14px 12px;border-radius:14px;border:0;font-size:15.5px;font-weight:800;letter-spacing:.08em;',
      'color:#1a1204;background:linear-gradient(100deg,#ffe08a,#fff4cf 50%,#a8f4f7);',
      'box-shadow:0 10px 26px rgba(255,207,92,.32),inset 0 0 0 1px rgba(255,255,255,.45);',
      'transition:transform .12s ease,box-shadow .12s ease;font-family:inherit}',
      '.rs-btn:hover{transform:translateY(-1px);box-shadow:0 14px 32px rgba(255,207,92,.45),inset 0 0 0 1px rgba(255,255,255,.6)}',
      '.rs-btn:active{transform:scale(.975)}',
      '.rs-hint{margin:10px 0 0;font-size:10.5px;letter-spacing:.05em;color:rgba(200,180,150,.68)}',
      '.rs-stats{display:flex;gap:8px;margin:0 0 14px}',
      '.rs-stat{flex:1;padding:8px 4px;border-radius:12px;background:rgba(14,10,22,.86);',
      'border:1px solid rgba(200,170,120,.16)}',
      '.rs-stat span{display:block;font-size:9px;letter-spacing:.16em;color:rgba(210,190,160,.82);margin-bottom:3px}',
      '.rs-stat strong{font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums}',
      '.rs-stat--gold strong{color:#ffcf5c}',
      '.rs-fade{animation:rsFade .26s ease both}',
      '@keyframes rsFade{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}',
      '@media (max-width:360px){.rs-title{font-size:26px}.rs-card{padding:20px 16px 16px}.rs-desc{font-size:11.5px}}'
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
      var card = el('div', 'rs-card rs-fade');
      card.appendChild(el('p', 'rs-kicker', 'ARCADE · PURE TIMING'));
      card.appendChild(el('h2', 'rs-title', '링 싱크'));
      card.appendChild(el('p', 'rs-sub', 'RING SYNC'));
      card.appendChild(el('p', 'rs-desc',
        '회전하는 침이 표적 호에 닿는 순간을 노리세요. ' +
        '호의 정중앙일수록 PERFECT, 놓치면 방어막이 깎입니다.'));

      var ul = el('ul', 'rs-how');
      var rows = [
        ['조작', '탭 / 클릭 / SPACE'],
        ['목표', '표적 호 중앙에 맞추기'],
        ['주의', '시간 초과 = 방어막 -1']
      ];
      for (var i = 0; i < rows.length; i++) {
        var li = el('li');
        li.appendChild(el('b', null, rows[i][0]));
        li.appendChild(el('span', null, rows[i][1]));
        ul.appendChild(li);
      }
      card.appendChild(ul);

      btnStart = el('button', 'rs-btn', 'START');
      btnStart.setAttribute('type', 'button');
      card.appendChild(btnStart);
      card.appendChild(el('p', 'rs-hint', '콤보 12에서 FEVER · 3배 점수'));

      startCard = card;
      overlayStart.innerHTML = '';
      overlayStart.appendChild(card);
      overlayStart.removeAttribute('hidden');
    }

    function buildEndCard() {
      var card = el('div', 'rs-card rs-fade');
      card.appendChild(el('p', 'rs-kicker', 'RUN COMPLETE'));
      endTitle = el('h2', 'rs-title', '게임 오버');
      card.appendChild(endTitle);

      endReason = el('p', 'rs-sub', '');
      card.appendChild(endReason);

      var stats = el('div', 'rs-stats');
      var s1 = el('div', 'rs-stat');
      s1.appendChild(el('span', null, 'SCORE'));
      endScore = el('strong', null, '0');
      s1.appendChild(endScore);
      var s2 = el('div', 'rs-stat');
      s2.appendChild(el('span', null, 'BEST'));
      endBest = el('strong', null, '0');
      s2.appendChild(endBest);
      var s3 = el('div', 'rs-stat rs-stat--gold');
      s3.appendChild(el('span', null, 'COIN'));
      endCoins = el('strong', null, '+0');
      s3.appendChild(endCoins);
      stats.appendChild(s1);
      stats.appendChild(s2);
      stats.appendChild(s3);
      card.appendChild(stats);

      var ul = el('ul', 'rs-how');
      var tips = [
        ['TIP', 'PERFECT 연속이 배수를 키운다'],
        ['TIP', '황금 표적은 2배 · 코인 보너스']
      ];
      for (var i = 0; i < tips.length; i++) {
        var li = el('li');
        li.appendChild(el('b', null, tips[i][0]));
        li.appendChild(el('span', null, tips[i][1]));
        ul.appendChild(li);
      }
      card.appendChild(ul);

      btnRestart = el('button', 'rs-btn', 'RESTART');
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
      hits: 0,
      perfects: 0,
      taps: 0,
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
      spawnT: 0.5,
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

    var needle = {
      ang: -Math.PI / 2,
      dir: 1,
      speed: BASE_SPEED,
      trail: []
    };

    var target = null;      // { ang, half, life, maxLife, kind, blink, drift }
    var parts = [];
    var shocks = [];
    var texts = [];
    var rings = [];
    var stars = [];
    var bgGrad = null;
    var tapCool = 0;
    var hitFlash = 0;
    var lastGrade = '';
    var lastGradeT = 0;

    /* ------------------------------------------------------------------
     *  4.6 배경 초기화
     * ------------------------------------------------------------------ */

    function initAmbient() {
      stars.length = 0;
      for (var i = 0; i < 90; i++) {
        stars.push({
          x: rand(0, VW),
          y: rand(0, VH),
          z: rand(0.3, 1),
          r: rand(0.6, 2),
          sp: rand(6, 26),
          a: rand(0.12, 0.5),
          hue: Math.random() < 0.55 ? 42 : 186
        });
      }
      rings.length = 0;
      for (var k = 0; k < 4; k++) {
        rings.push({ r: k * 120, a: 0.12 });
      }
    }

    function rebuildGradients() {
      if (!ctx) return;
      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#0a0710');
      bgGrad.addColorStop(0.45, '#0e0a1a');
      bgGrad.addColorStop(0.8, '#150d20');
      bgGrad.addColorStop(1, '#1c0e24');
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
      state.hits = 0;
      state.perfects = 0;
      state.taps = 0;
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
      state.spawnT = 0.45;
      state.overReason = '';

      needle.ang = -Math.PI / 2;
      needle.dir = 1;
      needle.speed = BASE_SPEED;
      needle.trail.length = 0;

      target = null;
      parts.length = 0;
      shocks.length = 0;
      texts.length = 0;
      tapCool = 0;
      hitFlash = 0;
      lastGrade = '';
      lastGradeT = 0;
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
      pushBanner('STAGE 1', '표적을 맞춰라');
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
      state.flashColor = '255,90,120';
      burst(DIAL.cx, DIAL.cy, C_MISS, 42, 380);
      burst(DIAL.cx, DIAL.cy, '#ffffff', 16, 260);
      shock(DIAL.cx, DIAL.cy, C_MISS, 240, 0.9, 4);

      var earned = Math.floor(state.score / 140) + state.maxCombo + (state.stage - 1) * 3;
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
        var msg = 'SYNC LOST';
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
     *  4.8 이펙트
     * ------------------------------------------------------------------ */

    function pushBanner(title, sub) {
      state.banner = title || '';
      state.bannerSub = sub || '';
      state.bannerT = 1.4;
    }

    function shakeIt(a) {
      state.shake = Math.min(26, state.shake + a);
    }

    function flashIt(rgb, a) {
      state.flashColor = rgb;
      state.flash = Math.max(state.flash, a);
    }

    function tipPos(ang, r) {
      var rr = r === undefined ? DIAL.R : r;
      return { x: DIAL.cx + Math.cos(ang) * rr, y: DIAL.cy + Math.sin(ang) * rr };
    }

    function burst(x, y, color, count, speed) {
      var n = count || 12;
      var sp = speed || 240;
      for (var i = 0; i < n; i++) {
        var a = rand(0, TAU);
        var v = rand(sp * 0.22, sp);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: rand(0.28, 0.8),
          max: 0.8,
          r: rand(1, 3),
          color: color,
          drag: rand(0.86, 0.94),
          grav: rand(20, 120),
          kind: Math.random() < 0.28 ? 'line' : 'dot'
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
      if (shocks.length > 24) shocks.shift();
    }

    function floatText(x, y, text, color, size) {
      texts.push({
        x: x, y: y, vy: -54,
        life: 0.8, t: 0,
        text: text,
        color: color || '#fff',
        size: size || 17
      });
      if (texts.length > 20) texts.shift();
    }

    /* ------------------------------------------------------------------
     *  4.9 표적
     * ------------------------------------------------------------------ */

    function targetHalf() {
      return Math.max(MIN_HALF, BASE_HALF - (state.stage - 1) * 0.022);
    }

    function targetLife() {
      return Math.max(MIN_LIFE, BASE_LIFE - (state.stage - 1) * 0.15);
    }

    function spawnTarget() {
      var kind = 'normal';
      var r = Math.random();
      if (state.stage >= 2 && r < 0.12) kind = 'gold';
      else if (state.stage >= 3 && r < 0.26) kind = 'blink';

      var half = targetHalf();
      if (kind === 'gold') half *= 0.72;
      if (kind === 'blink') half *= 1.15;

      /* 대부분은 침의 진행 방향 앞쪽에, 가끔은 반대쪽에 배치해 리듬을 만든다 */
      var ang;
      if (Math.random() < 0.72) {
        ang = needle.ang + needle.dir * rand(0.55, 2.05);
      } else {
        ang = needle.ang - needle.dir * rand(0.7, 1.9);
      }

      target = {
        ang: ang,
        half: half,
        life: targetLife(),
        maxLife: targetLife(),
        kind: kind,
        era: 0,
        drift: kind === 'gold' ? rand(-0.12, 0.12) : 0
      };
    }

    function updateTarget(dt) {
      if (!target) {
        state.spawnT -= dt;
        if (state.spawnT <= 0) spawnTarget();
        return;
      }
      target.life -= dt;
      target.era += dt;
      target.ang += target.drift * dt;
      if (target.life <= 0) {
        expireTarget();
      }
    }

    function expireTarget() {
      if (!target) return;
      var p = tipPos(target.ang);
      burst(p.x, p.y, C_MISS, 16, 220);
      shock(p.x, p.y, C_MISS, 110, 0.5, 2);
      floatText(DIAL.cx, DIAL.cy - 10, 'TIME OUT', C_MISS, 15);
      sfx('hit');
      shakeIt(12);
      flashIt('255,60,90', 0.3);
      state.combo = 0;
      state.hearts -= 1;
      target = null;
      state.spawnT = 0.55;
      if (state.hearts <= 0) {
        state.hearts = 0;
        gameOver('hearts');
      }
    }

    /* ------------------------------------------------------------------
     *  4.10 판정
     * ------------------------------------------------------------------ */

    function gradeOf(p) {
      if (p >= 0.86) return 'PERFECT';
      if (p >= 0.55) return 'GREAT';
      return 'GOOD';
    }

    function baseOf(grade) {
      if (grade === 'PERFECT') return 34;
      if (grade === 'GREAT') return 20;
      return 11;
    }

    function tryHit() {
      if (state.mode !== 'playing') return;
      if (isPausedNow()) return;
      if (tapCool > 0) return;
      if (!target) return;
      tapCool = 0.14;
      state.taps += 1;
      markPlay();

      if (target.kind === 'blink') {
        var phase = target.era % 0.34;
        if (phase > 0.20) {
          whiff(tipPos(target.ang).x, tipPos(target.ang).y);
          return;
        }
      }

      var d = Math.abs(angDiff(needle.ang, target.ang));
      if (d > target.half) {
        whiff(tipPos(target.ang).x, tipPos(target.ang).y);
        return;
      }

      hitTarget(d);
    }

    function whiff(x, y) {
      state.combo = 0;
      sfx('hit');
      flashIt('255,80,90', 0.16);
      burst(x, y, C_MISS, 8, 160);
      floatText(DIAL.cx, DIAL.cy + 46, 'MISS', C_MISS, 15);
      shakeIt(6);
    }

    function hitTarget(d) {
      var p = 1 - d / target.half;
      var grade = gradeOf(p);
      var base = baseOf(grade);

      var stageMult = 1 + (state.stage - 1) * 0.12;
      var comboMult = 1 + Math.min(state.combo, 40) * 0.08;
      var feverMult = state.feverOn ? 3 : 1;
      var kindMult = target.kind === 'gold' ? 2 : 1;
      var gain = Math.round(base * stageMult * comboMult * feverMult * kindMult);

      state.score += gain;
      state.combo += 1;
      state.hits += 1;
      if (grade === 'PERFECT') state.perfects += 1;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;

      lastGrade = grade;
      lastGradeT = 0.9;
      hitFlash = 1;

      var p2 = tipPos(target.ang);
      var col = grade === 'PERFECT' ? C_PERFECT : (grade === 'GREAT' ? C_GOLD : C_TEAL);

      burst(p2.x, p2.y, col, grade === 'PERFECT' ? 24 : 14, grade === 'PERFECT' ? 330 : 230);
      shock(p2.x, p2.y, col, grade === 'PERFECT' ? 150 : 96, 0.45, 2);
      shock(DIAL.cx, DIAL.cy, withAlpha(col, 0.5), DIAL.R * 1.5, 0.5, 2);
      floatText(p2.x, p2.y - 16, '+' + gain, col, grade === 'PERFECT' ? 20 : 16);

      if (grade === 'PERFECT') {
        shakeIt(6);
        flashIt('235,255,255', 0.1);
        floatText(DIAL.cx, DIAL.cy - 26, 'PERFECT', C_PERFECT, 22);
        sfx('combo');
      } else {
        shakeIt(2.4);
        sfx('score');
      }

      if (state.combo % 5 === 0 && state.combo > 0 && grade !== 'PERFECT') sfx('combo');

      /* 다음 표적 */
      target = null;
      state.spawnT = grade === 'PERFECT' ? 0.18 : 0.34;

      /* 속도 상승 */
      needle.speed = Math.min(MAX_SPEED, BASE_SPEED + (state.stage - 1) * 0.2 + state.combo * 0.012);
      if (Math.random() < 0.18) needle.dir = -needle.dir;

      if (!state.feverOn && state.combo >= COMBO_FEVER) startFever();

      var want = 1 + Math.floor(state.hits / STAGE_STEP);
      if (want > state.stage && state.stage < 60) stageUp();
    }

    function stageUp() {
      state.stage += 1;
      pushBanner('STAGE ' + state.stage, '회전이 빨라진다');
      sfx('combo');
      shock(DIAL.cx, DIAL.cy, C_GOLD, DIAL.R * 1.6, 0.7, 2);

      if (state.stage >= 3 && state.stage % 3 === 0) {
        state.crisis = 2.4;
        flashIt('255,80,120', 0.2);
        needle.dir = -needle.dir;
        pushBanner('REVERSE', '침의 방향이 뒤집힌다');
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
      pushBanner('FEVER TIME', '3배 · 표적이 넓어진다');
      shock(DIAL.cx, DIAL.cy, '#ffffff', DIAL.R * 1.8, 0.9, 5);
      shock(DIAL.cx, DIAL.cy, C_GOLD, DIAL.R * 1.4, 0.8, 3);
      burst(DIAL.cx, DIAL.cy, '#ffffff', 30, 360);
      if (target) target.half *= 1.25;
    }

    function endFever() {
      state.feverOn = false;
      state.fever = 0;
      state.combo = 0;
      pushBanner('FEVER END', '콤보를 다시 쌓아라');
      shock(DIAL.cx, DIAL.cy, C_TEAL, DIAL.R * 1.4, 0.6, 2);
    }

    /* ------------------------------------------------------------------
     *  4.12 입력
     * ------------------------------------------------------------------ */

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
      if (state.mode === 'over' || state.mode === 'idle') return;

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

      if (e.cancelable) {
        try { e.preventDefault(); } catch (err) {}
      }
      tryHit();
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

      if (code === 'Space' || key === 'Enter' || code === 'NumpadEnter' || code === 'KeyJ') {
        if (e.cancelable) e.preventDefault();
        tryHit();
      }
    }

    function handleKeyUp() {}

    function handleBlur() {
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
        if (lastGradeT > 0) lastGradeT -= dt;
        return;
      }

      state.time += dt;
      if (state.bannerT > 0) state.bannerT -= dt;
      if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.4);
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 60);
      if (state.crisis > 0) state.crisis = Math.max(0, state.crisis - dt);
      if (tapCool > 0) tapCool = Math.max(0, tapCool - dt);
      if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt * 3.2);
      if (lastGradeT > 0) lastGradeT -= dt;

      if (state.feverOn) {
        state.fever -= dt;
        if (state.fever <= 0) endFever();
      }

      /* 침 회전 */
      var spd = needle.speed * (state.feverOn ? 1.05 : 1);
      needle.ang += needle.dir * spd * dt;
      if (needle.ang > Math.PI * 3) needle.ang -= TAU * 2;
      if (needle.ang < -Math.PI * 3) needle.ang += TAU * 2;

      needle.trail.push(needle.ang);
      if (needle.trail.length > 10) needle.trail.shift();

      updateTarget(dt);
      updateParticles(dt);
      updateShocks(dt);
      updateTexts(dt);

      if (state.mode !== 'playing') return;

      /* 침 끝 잔불 */
      if (Math.random() < dt * 30) {
        var tp = tipPos(needle.ang);
        parts.push({
          x: tp.x, y: tp.y,
          vx: rand(-40, 40),
          vy: rand(-40, 40),
          life: rand(0.2, 0.5),
          max: 0.5,
          r: rand(0.8, 1.8),
          color: state.feverOn ? '#ffffff' : C_GOLD,
          drag: 0.9,
          grav: 10,
          kind: 'dot'
        });
      }
    }

    function updateAmbient(dt) {
      var boost = 1 + (state.stage - 1) * 0.08;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.y += s.sp * dt * boost;
        if (s.y > VH + 6) {
          s.y = -6;
          s.x = rand(0, VW);
        }
      }
      for (var r = 0; r < rings.length; r++) {
        rings[r].r += dt * 26 * boost;
        rings[r].a = Math.max(0, 0.12 * (1 - rings[r].r / 560));
        if (rings[r].r > 560) {
          rings[r].r = rand(0, 80);
          rings[r].a = 0.12;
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
      drawRings(t);
      if (state.mode === 'idle') {
        drawIdleGlow(t);
      } else {
        drawDial(t);
        drawTarget(t);
        drawNeedle(t);
        drawCore(t);
      }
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
      ctx.fillStyle = bgGrad || '#0a0710';
      ctx.fillRect(0, 0, VW, VH);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 3; i++) {
        var bx = VW * (0.5 + Math.sin(t * 0.2 + i * 2.3) * 0.34);
        var by = VH * (0.24 + i * 0.26 + Math.cos(t * 0.16 + i) * 0.09);
        var r = 180 + i * 40;
        var g = ctx.createRadialGradient(bx, by, 0, bx, by, r);
        g.addColorStop(0, i % 2 === 0 ? 'rgba(255,180,80,0.10)' : 'rgba(80,220,230,0.09)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(bx - r, by - r, r * 2, r * 2);
      }
      ctx.restore();

      for (var k = 0; k < stars.length; k++) {
        var st = stars[k];
        ctx.globalAlpha = st.a;
        ctx.fillStyle = st.hue === 42 ? 'rgba(255,220,150,1)' : 'rgba(160,235,245,1)';
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r * st.z, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawIdleGlow(t) {
      var g = ctx.createRadialGradient(DIAL.cx, DIAL.cy, 10, DIAL.cx, DIAL.cy, 300);
      g.addColorStop(0, 'rgba(255,207,92,0.10)');
      g.addColorStop(0.45, 'rgba(92,225,230,0.05)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(DIAL.cx, DIAL.cy, 300, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = 'rgba(255,207,92,0.10)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 12]);
      ctx.beginPath();
      ctx.arc(DIAL.cx, DIAL.cy, DIAL.R + 40 + Math.sin(t * 0.8) * 10, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawRings(t) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < rings.length; i++) {
        var r = rings[i];
        if (r.a <= 0.005) continue;
        ctx.globalAlpha = r.a;
        ctx.strokeStyle = i % 2 === 0 ? C_GOLD : C_TEAL;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(DIAL.cx, DIAL.cy, r.r, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function drawDial(t) {
      var cx = DIAL.cx;
      var cy = DIAL.cy;
      var R = DIAL.R;

      /* 후광 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var halo = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2.2);
      var base = state.feverOn ? 'rgba(255,255,255,' : C_GOLD_SOFT;
      halo.addColorStop(0, base + '0.16)');
      halo.addColorStop(0.55, base + '0.05)');
      halo.addColorStop(1, base + '0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 2.2, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 바깥 링 */
      ctx.strokeStyle = 'rgba(255,207,92,0.30)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,240,200,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();

      /* 눈금 */
      for (var i = 0; i < 60; i++) {
        var a = (i / 60) * TAU;
        var major = i % 5 === 0;
        var inner = R - (major ? 16 : 8);
        ctx.strokeStyle = major ? 'rgba(255,220,150,0.6)' : 'rgba(140,170,210,0.22)';
        ctx.lineWidth = major ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * (R - 2), cy + Math.sin(a) * (R - 2));
        ctx.stroke();
      }

      /* 외곽 장식 링 */
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.18);
      ctx.strokeStyle = withAlpha(state.feverOn ? '#ffffff' : C_TEAL, 0.10);
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 14]);
      ctx.beginPath();
      ctx.arc(0, 0, R + 62, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = withAlpha(C_GOLD, 0.08);
      for (var sp = 0; sp < 12; sp++) {
        var sa = (sp / 12) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(sa) * (R + 34), Math.sin(sa) * (R + 34));
        ctx.lineTo(Math.cos(sa) * (R + 52), Math.sin(sa) * (R + 52));
        ctx.stroke();
      }
      ctx.restore();

      /* 내부 트랙 */
      ctx.strokeStyle = 'rgba(120,150,190,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.62, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.34, 0, TAU);
      ctx.stroke();
    }

    function drawTarget(t) {
      if (!target) return;

      var cx = DIAL.cx;
      var cy = DIAL.cy;
      var R = DIAL.R;
      var col = target.kind === 'gold' ? C_GOLD : (state.feverOn ? '#ffffff' : C_TEAL);

      var visible = true;
      if (target.kind === 'blink') {
        var phase = target.era % 0.34;
        visible = phase <= 0.20;
      }
      if (!visible) return;

      var a0 = target.ang - target.half;
      var a1 = target.ang + target.half;

      ctx.save();
      ctx.lineCap = 'round';

      /* 바깥 후광 */
      ctx.strokeStyle = withAlpha(col, 0.18);
      ctx.lineWidth = 34;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a1);
      ctx.stroke();

      /* 본체 */
      ctx.strokeStyle = withAlpha(col, 0.55);
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a1);
      ctx.stroke();

      /* PERFECT 존 */
      var ph = target.half * 0.30;
      ctx.strokeStyle = withAlpha(col, 0.95);
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.arc(cx, cy, R, target.ang - ph, target.ang + ph);
      ctx.stroke();

      ctx.lineCap = 'butt';
      ctx.restore();

      /* 중심 마커 */
      var p = tipPos(target.ang, R);
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(target.ang) * (R - 22), cy + Math.sin(target.ang) * (R - 22));
      ctx.lineTo(cx + Math.cos(target.ang) * (R + 22), cy + Math.sin(target.ang) * (R + 22));
      ctx.stroke();
      ctx.restore();

      /* 남은 시간 아크 */
      var frac = clamp(target.life / target.maxLife, 0, 1);
      ctx.save();
      ctx.strokeStyle = frac < 0.34 ? C_MISS : withAlpha(col, 0.9);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 26, -Math.PI / 2, -Math.PI / 2 + TAU * frac);
      ctx.stroke();
      ctx.restore();

      if (target.kind === 'gold') {
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 9);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(cx, cy, R + 34, a0, a1);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawNeedle(t) {
      var cx = DIAL.cx;
      var cy = DIAL.cy;
      var R = DIAL.R;
      var col = state.feverOn ? '#ffffff' : C_GOLD;

      /* 잔상 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < needle.trail.length; i++) {
        var p = (i + 1) / needle.trail.length;
        var a = needle.trail[i];
        ctx.globalAlpha = p * 0.22;
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (R * 0.42), cy + Math.sin(a) * (R * 0.42));
        ctx.lineTo(cx + Math.cos(a) * (R + 10), cy + Math.sin(a) * (R + 10));
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 침 본체 */
      var inner = R * 0.3;
      var outer = R + 18;
      var grad = ctx.createLinearGradient(
        cx + Math.cos(needle.ang) * inner, cy + Math.sin(needle.ang) * inner,
        cx + Math.cos(needle.ang) * outer, cy + Math.sin(needle.ang) * outer
      );
      grad.addColorStop(0, 'rgba(255,255,255,0.15)');
      grad.addColorStop(0.5, withAlpha(col, 0.75));
      grad.addColorStop(1, '#ffffff');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(needle.ang) * inner, cy + Math.sin(needle.ang) * inner);
      ctx.lineTo(cx + Math.cos(needle.ang) * outer, cy + Math.sin(needle.ang) * outer);
      ctx.stroke();
      ctx.lineCap = 'butt';

      /* 끝 광원 */
      var tip = tipPos(needle.ang, outer);
      var g = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, 28);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.42, withAlpha(col, 0.5));
      g.addColorStop(1, withAlpha(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 28, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 4.6, 0, TAU);
      ctx.fill();
    }

    function drawCore(t) {
      var cx = DIAL.cx;
      var cy = DIAL.cy;
      var r = DIAL.core * (1 + hitFlash * 0.08);

      var g = ctx.createRadialGradient(cx - 6, cy - 8, 2, cx, cy, r);
      g.addColorStop(0, '#1a1626');
      g.addColorStop(0.7, '#120e1e');
      g.addColorStop(1, '#0a0710');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = state.feverOn ? '#ffffff' : withAlpha(C_GOLD, 0.75);
      ctx.lineWidth = 2;
      ctx.stroke();

      /* 회전 링 */
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.9);
      ctx.strokeStyle = withAlpha(state.feverOn ? '#ffffff' : C_TEAL, 0.55);
      ctx.lineWidth = 1.6;
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, r + 8 + i * 6, i * 2, i * 2 + 1.4);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = state.feverOn ? '#ffffff' : C_GOLD;
      ctx.font = '800 15px "Pretendard", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.feverOn ? 'FEVER' : 'SYNC', cx, cy + 1);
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
        ctx.strokeStyle = 'rgba(6,4,12,0.86)';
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
      ctx.fillStyle = 'rgba(14,10,20,0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,207,92,0.26)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(210,190,150,0.85)';
      ctx.font = '600 9.5px "Pretendard", system-ui, sans-serif';
      ctx.fillText('SCORE', 28, 34);

      ctx.fillStyle = C_INK;
      ctx.font = '800 29px "Pretendard", system-ui, sans-serif';
      ctx.fillText(fmt(state.score), 28, 63);

      /* 스테이지 */
      rrPath(ctx, 200, 16, 80, 26, 13);
      ctx.fillStyle = 'rgba(14,10,20,0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,207,92,0.3)';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,224,160,0.95)';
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
          ctx.fillStyle = 'rgba(255,90,130,0.92)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,210,220,0.9)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(150,150,180,0.45)';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
        ctx.restore();
      }

      /* 일시정지 */
      ctx.beginPath();
      ctx.arc(VW - 26, 72, 16, 0, TAU);
      ctx.fillStyle = 'rgba(14,10,20,0.82)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,207,92,0.32)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(235,235,245,0.9)';
      ctx.fillRect(VW - 32, 65, 4, 14);
      ctx.fillRect(VW - 24, 65, 4, 14);

      /* 콤보 게이지 */
      var cw = 140;
      var cx = VW / 2 - cw / 2;
      var cy = 88;
      rrPath(ctx, cx, cy, cw, 7, 4);
      ctx.fillStyle = 'rgba(14,10,20,0.86)';
      ctx.fill();
      var frac = state.feverOn ? 1 : clamp(state.combo / COMBO_FEVER, 0, 1);
      if (frac > 0) {
        var g = ctx.createLinearGradient(cx, 0, cx + cw, 0);
        if (state.feverOn) {
          g.addColorStop(0, '#ffffff');
          g.addColorStop(1, '#ffe066');
        } else {
          g.addColorStop(0, C_TEAL);
          g.addColorStop(1, C_GOLD);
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
        ctx.strokeStyle = 'rgba(6,4,12,0.84)';
        var label = state.feverOn ? ('FEVER x3 · ' + Math.max(0, state.fever).toFixed(1) + 's') : ('COMBO x' + state.combo);
        ctx.strokeText(label, 0, 0);
        ctx.fillStyle = state.feverOn ? '#ffffff' : C_GOLD;
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }

      /* 정확도 */
      var acc = state.taps > 0 ? Math.round((state.hits / state.taps) * 100) : 0;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(210,190,150,0.72)';
      ctx.font = '700 10px "Pretendard", system-ui, sans-serif';
      ctx.fillText('ACC ' + acc + '%', 16, VH - 26);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,224,160,0.8)';
      ctx.fillText('PERFECT ' + state.perfects, VW - 16, VH - 26);

      /* 등급 팝업 */
      if (lastGradeT > 0 && lastGrade) {
        var k = 1 - lastGradeT / 0.9;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - k * k) * 0.9;
        ctx.textAlign = 'center';
        ctx.font = '900 15px "Pretendard", system-ui, sans-serif';
        ctx.fillStyle = lastGrade === 'PERFECT' ? '#ffffff' : (lastGrade === 'GREAT' ? C_GOLD : C_TEAL);
        ctx.fillText(lastGrade, VW / 2, DIAL.cy + DIAL.R + 62);
        ctx.restore();
      }

      ctx.restore();
    }

    function drawVignette() {
      var g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.3, VW / 2, VH / 2, VH * 0.8);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.58)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      if (state.crisis > 0) {
        var a = 0.12 + 0.1 * Math.sin(nowSec * 12);
        var cg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.28, VW / 2, VH / 2, VH * 0.74);
        cg.addColorStop(0, 'rgba(255,50,90,0)');
        cg.addColorStop(1, 'rgba(255,50,90,' + clamp(a, 0, 0.4).toFixed(3) + ')');
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, VW, VH);
      }

      if (state.hearts === 1 && state.mode === 'playing') {
        var pulse = 0.07 + 0.07 * Math.sin(nowSec * 7);
        var eg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.34, VW / 2, VH / 2, VH * 0.75);
        eg.addColorStop(0, 'rgba(255,60,90,0)');
        eg.addColorStop(1, 'rgba(255,60,90,' + pulse.toFixed(3) + ')');
        ctx.fillStyle = eg;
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
        ctx.strokeStyle = i === 0 ? '#ffffff' : (i === 1 ? C_GOLD : C_TEAL);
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
      var p = state.bannerT / 1.4;
      var a = p > 0.78 ? (1 - p) / 0.22 : clamp(p / 0.3, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = '900 31px "Pretendard", system-ui, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(6,4,12,0.84)';
      ctx.strokeText(state.banner, VW / 2, 250);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(state.banner, VW / 2, 250);
      if (state.bannerSub) {
        ctx.font = '700 13px "Pretendard", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,230,180,0.9)';
        ctx.fillText(state.bannerSub, VW / 2, 276);
      }
      ctx.restore();
    }

    function drawIdleHint(t) {
      ctx.save();
      ctx.globalAlpha = 0.32 + 0.12 * Math.sin(t * 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe6b0';
      ctx.font = '700 12px "Pretendard", system-ui, sans-serif';
      ctx.fillText('TAP WHEN THE NEEDLE ENTERS THE ARC', VW / 2, VH - 26);
      ctx.restore();
    }

    function drawPauseScreen(t) {
      ctx.save();
      ctx.fillStyle = 'rgba(8,5,14,0.76)';
      ctx.fillRect(0, 0, VW, VH);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#eef7ff';
      ctx.font = '900 34px "Pretendard", system-ui, sans-serif';
      ctx.fillText('PAUSED', VW / 2, 330);

      ctx.fillStyle = 'rgba(210,190,160,0.8)';
      ctx.font = '600 12px "Pretendard", system-ui, sans-serif';
      ctx.fillText('잠시 숨을 고르세요', VW / 2, 358);

      rrPath(ctx, 130, 396, 220, 74, 18);
      ctx.fillStyle = 'rgba(20,14,26,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,207,92,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#ffe6a8';
      ctx.font = '800 17px "Pretendard", system-ui, sans-serif';
      ctx.fillText('▶  계속하기', VW / 2, 428);
      ctx.fillStyle = 'rgba(210,190,160,0.75)';
      ctx.font = '600 11px "Pretendard", system-ui, sans-serif';
      ctx.fillText('TAP HERE / P / ESC', VW / 2, 450);

      ctx.fillStyle = 'rgba(210,190,160,0.55)';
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

      parts.length = 0;
      shocks.length = 0;
      texts.length = 0;
      stars.length = 0;
      rings.length = 0;
      target = null;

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
            hearts: state.hearts, stage: state.stage, hits: state.hits,
            perfects: state.perfects, taps: state.taps, fever: !!state.feverOn, coins: state.coins,
            time: +state.time.toFixed(1)
          };
        }
      }
    };
  }
})();
