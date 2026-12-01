/*!
 * ============================================================================
 *  POLARITY CORE  /  극성 코어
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
   *  1. 상수 / 수학 유틸
   * ========================================================================= */

  var VW = 480;                // 가상 가로
  var VH = 854;                // 가상 세로
  var TAU = Math.PI * 2;

  var A1 = '#2ef2ff';
  var A2 = '#ff3fa4';

  var C_POS = '#35e9ff';
  var C_POS_SOFT = 'rgba(53,233,255,';
  var C_NEG = '#ff3fa4';
  var C_NEG_SOFT = 'rgba(255,63,164,';
  var C_GOLD = '#ffd447';
  var C_GOLD_SOFT = 'rgba(255,212,71,';
  var C_DANGER = '#ff3b5c';
  var C_INK = '#eaf6ff';

  var MAGNET_R = 196;          // 자기장 반경
  var MAGNET_FORCE = 1260;     // 자기장 인력
  var FEVER_TRIGGER = 12;      // 콤보 12 도달 시 피버
  var FEVER_TIME = 7.5;        // 피버 지속(초)
  var MAX_HEARTS = 3;
  var COIN_CAP = 40;           // 한 판 최대 코인

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(list) { return list[(Math.random() * list.length) | 0]; }
  function easeOutCubic(t) { var p = 1 - t; return 1 - p * p * p; }
  function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }
  function easeInQuad(t) { return t * t; }
  function easeInOutSine(t) { return -(Math.cos(Math.PI * t) - 1) / 2; }

  function fmt(n) {
    var s = String(Math.max(0, Math.round(n)));
    var out = '';
    for (var i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += ',';
      out += s.charAt(i);
    }
    return out;
  }

  function hueColor(t, alpha) {
    var h = (t * 90) % 360;
    if (h < 0) h += 360;
    return 'hsla(' + h.toFixed(1) + ',100%,66%,' + (alpha === undefined ? 1 : alpha) + ')';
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

  function starPath(ctx, cx, cy, spikes, outer, inner, rot) {
    ctx.beginPath();
    for (var i = 0; i < spikes * 2; i++) {
      var r = (i % 2 === 0) ? outer : inner;
      var a = rot + (i / (spikes * 2)) * TAU;
      var px = cx + Math.cos(a) * r;
      var py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  /* =========================================================================
   *  2. 포털 허브 카드 프리뷰 (preview)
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

      /* --- 배경 --- */
      var bg = ctx.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#05060f');
      bg.addColorStop(0.5, '#090b23');
      bg.addColorStop(1, '#150a26');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, VW, VH);

      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 3; i++) {
        var bx = VW * (0.5 + Math.sin(t * 0.42 + i * 2.1) * 0.34);
        var by = VH * (0.16 + i * 0.32 + Math.cos(t * 0.31 + i * 1.3) * 0.08);
        var rad = 150 + i * 46;
        var rg = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
        rg.addColorStop(0, i === 0 ? 'rgba(46,242,255,0.17)' : 'rgba(255,63,164,0.14)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
      }
      ctx.globalCompositeOperation = 'source-over';

      /* --- 별 --- */
      for (var k = 0; k < 44; k++) {
        var sx = (k * 101 + t * 16) % VW;
        var sy = (k * 179 + t * (24 + (k % 5) * 9)) % VH;
        var sz = 0.8 + (k % 3) * 0.75;
        ctx.globalAlpha = 0.18 + 0.62 * ((k % 7) / 7);
        ctx.fillStyle = 'rgba(178,228,255,1)';
        ctx.fillRect(sx, sy, sz, sz * 2.6);
      }
      ctx.globalAlpha = 1;

      /* --- 코어 --- */
      var cx = VW * 0.5 + Math.sin(t * 1.05) * 118;
      var cy = VH - 100;
      var flipped = Math.sin(t * 1.35) > 0;
      var cc = flipped ? C_POS : C_NEG;
      var cg = flipped ? 'rgba(53,233,255,' : 'rgba(255,63,164,';

      var cglow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 92);
      cglow.addColorStop(0, cg + '0.55)');
      cglow.addColorStop(0.55, cg + '0.18)');
      cglow.addColorStop(1, cg + '0)');
      ctx.fillStyle = cglow;
      ctx.beginPath();
      ctx.arc(cx, cy, 92, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = cg + '0.85)';
      ctx.lineWidth = 3;
      for (var r2 = 0; r2 < 3; r2++) {
        ctx.beginPath();
        ctx.arc(cx, cy, 34 + r2 * 9, t * (1.1 + r2 * 0.4) + r2, t * (1.1 + r2 * 0.4) + r2 + 2.1);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(6,8,20,0.9)';
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = cc;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (flipped) {
        ctx.moveTo(cx - 10, cy);
        ctx.lineTo(cx + 10, cy);
      } else {
        ctx.moveTo(cx - 10, cy);
        ctx.lineTo(cx + 10, cy);
      }
      ctx.stroke();
      ctx.beginPath();
      if (!flipped) {
        ctx.moveTo(cx, cy - 10);
        ctx.lineTo(cx, cy + 10);
      }
      ctx.stroke();
      ctx.lineCap = 'butt';

      /* --- 낙하 구체 --- */
      for (var o = 0; o < 5; o++) {
        var p = ((t * 0.42 + o * 0.21) % 1);
        var oy2 = -50 + p * (VH + 70);
        var ox2 = VW * 0.5 + Math.sin(t * 1.15 + o * 2.3) * (120 + (o % 3) * 34);
        var pos = (o % 2 === 0);
        var oc = pos ? C_POS : C_NEG;
        var og = pos ? C_POS_SOFT : C_NEG_SOFT;
        var orad = 16 + (o % 2) * 3;

        ctx.strokeStyle = og + '0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ox2, oy2 - orad - 4);
        ctx.lineTo(ox2, oy2 - orad - 34);
        ctx.stroke();

        var orbg = ctx.createRadialGradient(ox2 - 4, oy2 - 4, 2, ox2, oy2, orad * 1.9);
        orbg.addColorStop(0, '#ffffff');
        orbg.addColorStop(0.35, oc);
        orbg.addColorStop(1, og + '0)');
        ctx.fillStyle = orbg;
        ctx.beginPath();
        ctx.arc(ox2, oy2, orad * 1.9, 0, TAU);
        ctx.fill();

        ctx.fillStyle = '#08101c';
        ctx.beginPath();
        ctx.arc(ox2, oy2, orad * 0.62, 0, TAU);
        ctx.fill();
      }

      /* --- 좌우 네온 기둥 --- */
      ctx.globalCompositeOperation = 'lighter';
      var lg = ctx.createLinearGradient(0, 0, 0, VH);
      lg.addColorStop(0, 'rgba(46,242,255,0)');
      lg.addColorStop(0.6, 'rgba(46,242,255,0.10)');
      lg.addColorStop(1, 'rgba(46,242,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, 3, VH);
      ctx.fillRect(VW - 3, 0, 3, VH);
      ctx.globalCompositeOperation = 'source-over';

      /* --- 하단 페이드 --- */
      var fade = ctx.createLinearGradient(0, VH - 140, 0, VH);
      fade.addColorStop(0, 'rgba(5,6,15,0)');
      fade.addColorStop(1, 'rgba(5,6,15,0.92)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, VH - 140, VW, 140);
    } finally {
      ctx.restore();
    }
  }

  /* =========================================================================
   *  3. 포털 등록
   * ========================================================================= */

  GameLand.register({
    id: 'polarity-core',
    title: '극성 코어',
    icon: '🧲',
    genre: 'action',
    badge: '원버튼 아케이드',
    isNew: false,
    accent: A1,
    desc: '떨어지는 오브의 극성을 내 코어와 맞춰 흡수하라. 탭 한 번으로 극성이 뒤집히고, 콤보가 쌓이면 FEVER가 터진다.',
    keywords: '극성 코어 원버튼 탭 흡수 콤보 피버 polarity core one button absorb',
    preview: preview,
    create: createGame
  });

  /* =========================================================================
   *  4. 게임 본체
   * ========================================================================= */

  function createGame(root, api) {
    if (!root || !root.appendChild) {
      return { destroy: function () {} };
    }
    api = api || {};

    /* ------------------------------------------------------------------
     *  4.1 기본 가드 / 정리 유틸
     * ------------------------------------------------------------------ */

    var destroyed = false;
    var paused = false;          // 내부 일시정지
    var userPaused = false;      // 사용자/탭 전환으로 인한 일시정지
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
     *  4.2 사운드 (포털 api.sfx 우선, 없을 때만 내부 신스)
     * ------------------------------------------------------------------ */

    var actx = null;
    var amaster = null;

    function hasPortalSfx() {
      return !!(api && api.sfx && typeof api.sfx === 'object');
    }

    function sfx(name) {
      if (hasPortalSfx()) {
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

    function noise(dur, vol, delay) {
      if (!actx || !amaster) return;
      var t0 = actx.currentTime + (delay || 0);
      var len = Math.floor(actx.sampleRate * dur);
      if (len <= 0) return;
      var buffer = actx.createBuffer(1, len, actx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      var src = actx.createBufferSource();
      src.buffer = buffer;
      var gain = actx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(gain);
      gain.connect(amaster);
      src.start(t0);
    }

    function synth(name) {
      if (!ensureAudio()) return;
      if (actx.state === 'suspended') {
        try { actx.resume(); } catch (e) {}
      }
      switch (name) {
        case 'tap':
          beep(520, 0.07, 'square', 0.16, 780, 0);
          break;
        case 'score':
          beep(660, 0.09, 'triangle', 0.22, 990, 0);
          beep(990, 0.07, 'sine', 0.12, 1320, 0.03);
          break;
        case 'combo':
          beep(780, 0.08, 'square', 0.18, 1040, 0);
          beep(1040, 0.1, 'triangle', 0.16, 1560, 0.05);
          break;
        case 'fever':
          beep(330, 0.18, 'sawtooth', 0.14, 660, 0);
          beep(660, 0.22, 'square', 0.12, 1320, 0.08);
          beep(1320, 0.3, 'sine', 0.1, 1760, 0.16);
          break;
        case 'hit':
          noise(0.22, 0.28, 0);
          beep(180, 0.26, 'sawtooth', 0.24, 60, 0);
          break;
        case 'over':
          beep(440, 0.22, 'triangle', 0.2, 220, 0);
          beep(220, 0.32, 'sine', 0.18, 110, 0.14);
          beep(110, 0.5, 'sine', 0.16, 55, 0.3);
          break;
        default:
          beep(600, 0.06, 'sine', 0.12, 600, 0);
      }
    }

    /* ------------------------------------------------------------------
     *  4.3 캔버스 / 레이아웃
     * ------------------------------------------------------------------ */

    var stage = document.createElement('div');
    stage.className = 'pcx-stage';

    var canvas = document.createElement('canvas');
    canvas.className = 'pcx-canvas';
    canvas.setAttribute('width', String(VW));
    canvas.setAttribute('height', String(VH));

    stage.appendChild(canvas);

    var ctx = canvas.getContext('2d');
    if (!ctx) {
      return { destroy: function () {} };
    }

    var overlayStart = document.createElement('div');
    overlayStart.className = 'pcx-overlay pcx-overlay--start';
    var overlayEnd = document.createElement('div');
    overlayEnd.className = 'pcx-overlay pcx-overlay--end';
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
     *  4.4 스타일 주입
     * ------------------------------------------------------------------ */

    var STYLE_ID = 'pcx-style-polarity-core';
    var styleEl = null;
    var styleOwned = false;

    var CSS = [
      '[hidden]{display:none!important}',
      '.pcx-stage{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
      '.pcx-stage *{box-sizing:border-box}',
      '.pcx-canvas{position:absolute;display:block;border-radius:20px;touch-action:none;',
      'background:#05060f;box-shadow:0 18px 60px rgba(0,0,0,.55),0 0 90px rgba(46,242,255,.12)}',
      '.pcx-overlay{position:absolute;display:flex;align-items:center;justify-content:center;padding:18px;z-index:5}',
      '.pcx-card{width:100%;max-width:322px;padding:26px 22px 20px;border-radius:22px;position:relative;',
      'overflow:hidden;text-align:center;color:#eaf6ff;',
      'background:linear-gradient(165deg,rgba(13,17,40,.95),rgba(24,10,38,.97));',
      'border:1px solid rgba(46,242,255,.30);',
      'box-shadow:inset 0 0 0 1px rgba(255,63,164,.10),0 24px 64px rgba(0,0,0,.62),0 0 70px rgba(46,242,255,.16)}',
      '.pcx-card:before{content:"";position:absolute;inset:-40% -60% auto auto;width:220px;height:220px;',
      'background:radial-gradient(circle,rgba(255,63,164,.32),rgba(255,63,164,0) 68%);pointer-events:none}',
      '.pcx-card:after{content:"";position:absolute;inset:auto auto -50% -40%;width:240px;height:240px;',
      'background:radial-gradient(circle,rgba(46,242,255,.26),rgba(46,242,255,0) 68%);pointer-events:none}',
      '.pcx-kicker{font-size:10px;letter-spacing:.34em;color:#7fd8ea;opacity:.9;margin:0 0 10px;text-transform:uppercase}',
      '.pcx-title{margin:0;font-size:31px;line-height:1.08;font-weight:800;letter-spacing:-.02em;',
      'background:linear-gradient(100deg,#7ff4ff,#ffffff 42%,#ff8fc6);-webkit-background-clip:text;background-clip:text;',
      'color:transparent;text-shadow:0 0 34px rgba(46,242,255,.28)}',
      '.pcx-sub{margin:5px 0 12px;font-size:10.5px;letter-spacing:.32em;color:rgba(160,200,225,.75)}',
      '.pcx-desc{margin:0 0 12px;font-size:12.5px;line-height:1.62;color:rgba(214,232,248,.82);word-break:keep-all}',
      '.pcx-how{list-style:none;margin:0 0 16px;padding:10px 12px;border-radius:13px;',
      'background:rgba(9,14,32,.72);border:1px solid rgba(120,180,220,.14);text-align:left}',
      '.pcx-how li{font-size:11.5px;line-height:1.6;color:rgba(198,222,242,.9);padding:2px 0;display:flex;gap:8px}',
      '.pcx-how b{color:#8ef4ff;font-weight:700;flex:0 0 auto}',
      '.pcx-btn{-webkit-appearance:none;appearance:none;cursor:pointer;display:block;width:100%;',
      'padding:14px 12px;border-radius:14px;border:0;font-size:15.5px;font-weight:800;letter-spacing:.08em;',
      'color:#04121a;background:linear-gradient(100deg,#5cf0ff,#8affff 45%,#ff9fce);',
      'box-shadow:0 10px 26px rgba(46,242,255,.34),inset 0 0 0 1px rgba(255,255,255,.45);',
      'transition:transform .12s ease,box-shadow .12s ease;font-family:inherit}',
      '.pcx-btn:hover{transform:translateY(-1px);box-shadow:0 14px 32px rgba(46,242,255,.46),inset 0 0 0 1px rgba(255,255,255,.6)}',
      '.pcx-btn:active{transform:scale(.975)}',
      '.pcx-btn--ghost{background:rgba(10,16,34,.9);color:#9de9ff;box-shadow:inset 0 0 0 1px rgba(46,242,255,.4)}',
      '.pcx-hint{margin:10px 0 0;font-size:10.5px;letter-spacing:.06em;color:rgba(150,185,215,.66)}',
      '.pcx-stats{display:flex;gap:8px;margin:0 0 14px}',
      '.pcx-stat{flex:1;padding:8px 4px;border-radius:12px;background:rgba(8,13,30,.8);',
      'border:1px solid rgba(120,180,220,.13)}',
      '.pcx-stat span{display:block;font-size:9px;letter-spacing:.18em;color:rgba(140,180,210,.8);margin-bottom:3px}',
      '.pcx-stat strong{font-size:18px;font-weight:800;color:#eaf6ff;font-variant-numeric:tabular-nums}',
      '.pcx-stat--gold strong{color:#ffd447}',
      '.pcx-over--fade{animation:pcxFade .26s ease both}',
      '@keyframes pcxFade{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}',
      '@media (max-width:360px){.pcx-title{font-size:26px}.pcx-card{padding:20px 16px 16px}.pcx-desc{font-size:11.5px}}'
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
     *  4.5 DOM 카드 생성
     * ------------------------------------------------------------------ */

    function el(tag, cls, text) {
      var node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }

    var btnStart = null;
    var btnRestart = null;
    var endScore = null;
    var endBest = null;
    var endCoins = null;
    var endReason = null;
    var endTitle = null;
    var startCard = null;
    var endCard = null;

    function buildStartCard() {
      var card = el('div', 'pcx-card pcx-over--fade');
      card.appendChild(el('p', 'pcx-kicker', 'ARCADE · ONE BUTTON'));
      card.appendChild(el('h2', 'pcx-title', '극성 코어'));
      card.appendChild(el('p', 'pcx-sub', 'POLARITY CORE'));

      var desc = el('p', 'pcx-desc',
        '떨어지는 오브의 극성을 내 코어와 맞춰 흡수하세요. ' +
        '틀린 극성은 방어막을 깎고, 연속 흡수가 콤보를 쌓아 FEVER를 엽니다.');
      card.appendChild(desc);

      var ul = el('ul', 'pcx-how');
      var rows = [
        ['이동', '드래그 / ← →'],
        ['극성 전환', '탭 / SPACE'],
        ['주의', '폭탄구는 피하기']
      ];
      for (var i = 0; i < rows.length; i++) {
        var li = el('li');
        li.appendChild(el('b', null, rows[i][0]));
        li.appendChild(el('span', null, rows[i][1]));
        ul.appendChild(li);
      }
      card.appendChild(ul);

      btnStart = el('button', 'pcx-btn', 'START');
      btnStart.setAttribute('type', 'button');
      card.appendChild(btnStart);
      card.appendChild(el('p', 'pcx-hint', '코어의 링이 에너지입니다 · 0이 되면 종료'));

      startCard = card;
      overlayStart.innerHTML = '';
      overlayStart.appendChild(card);
      overlayStart.removeAttribute('hidden');
    }

    function buildEndCard() {
      var card = el('div', 'pcx-card pcx-over--fade');
      var kicker = el('p', 'pcx-kicker', 'RUN COMPLETE');
      card.appendChild(kicker);
      endTitle = el('h2', 'pcx-title', '게임 오버');
      card.appendChild(endTitle);

      endReason = el('p', 'pcx-sub', '');
      card.appendChild(endReason);

      var stats = el('div', 'pcx-stats');
      var s1 = el('div', 'pcx-stat');
      s1.appendChild(el('span', null, 'SCORE'));
      endScore = el('strong', null, '0');
      s1.appendChild(endScore);
      var s2 = el('div', 'pcx-stat');
      s2.appendChild(el('span', null, 'BEST'));
      endBest = el('strong', null, '0');
      s2.appendChild(endBest);
      var s3 = el('div', 'pcx-stat pcx-stat--gold');
      s3.appendChild(el('span', null, 'COIN'));
      endCoins = el('strong', null, '+0');
      s3.appendChild(endCoins);
      stats.appendChild(s1);
      stats.appendChild(s2);
      stats.appendChild(s3);
      card.appendChild(stats);

      var ul = el('ul', 'pcx-how');
      var tips = [
        ['TIP', '콤보 12에서 FEVER · 3배 점수'],
        ['TIP', '무지개 오브는 극성 무관 흡수']
      ];
      for (var i = 0; i < tips.length; i++) {
        var li = el('li');
        li.appendChild(el('b', null, tips[i][0]));
        li.appendChild(el('span', null, tips[i][1]));
        ul.appendChild(li);
      }
      card.appendChild(ul);

      btnRestart = el('button', 'pcx-btn', 'RESTART');
      btnRestart.setAttribute('type', 'button');
      card.appendChild(btnRestart);

      endCard = card;
      overlayEnd.innerHTML = '';
      overlayEnd.appendChild(card);
      overlayEnd.setAttribute('hidden', '');
    }

    /* ------------------------------------------------------------------
     *  4.6 게임 상태
     * ------------------------------------------------------------------ */

    var state = {
      mode: 'idle',        // idle | playing | over
      score: 0,
      best: 0,
      combo: 0,
      maxCombo: 0,
      hearts: MAX_HEARTS,
      energy: 100,
      stage: 1,
      absorbed: 0,
      time: 0,
      fever: 0,
      feverOn: false,
      coins: 0,
      flash: 0,
      flashColor: '255,255,255',
      shake: 0,
      crisis: 0,
      banner: '',
      bannerT: 0,
      bannerSub: '',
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

    var core = {
      x: VW / 2,
      tx: VW / 2,
      y: VH - 108,
      r: 34,
      pol: 1,
      spin: 0,
      flipT: 0,
      pulse: 0,
      movev: 0
    };

    var orbs = [];
    var coreTrail = [];
    var parts = [];
    var shocks = [];
    var texts = [];
    var rings = [];
    var stars = [];
    var blobs = [];
    var bgGrad = null;

    var spawnT = 1.1;
    var flipCool = 0;

    /* ------------------------------------------------------------------
     *  4.7 배경/별/네뷸라 초기화
     * ------------------------------------------------------------------ */

    function initAmbient() {
      stars.length = 0;
      for (var i = 0; i < 120; i++) {
        var z = rand(0.25, 1);
        stars.push({
          x: rand(0, VW),
          y: rand(0, VH),
          z: z,
          len: 1 + z * 3.4,
          sp: 12 + z * 46,
          a: 0.18 + z * 0.55
        });
      }
      blobs.length = 0;
      blobs.push({ x: 90, y: 150, r: 200, hue: 186, sp: 0.12, ph: 0 });
      blobs.push({ x: 390, y: 420, r: 230, hue: 330, sp: 0.09, ph: 1.7 });
      blobs.push({ x: 240, y: 700, r: 210, hue: 268, sp: 0.11, ph: 3.1 });
      blobs.push({ x: 170, y: 520, r: 160, hue: 200, sp: 0.14, ph: 4.4 });
      rings.length = 0;
      for (var k = 0; k < 5; k++) {
        rings.push({ r: k * 120, a: 0.1 });
      }
    }

    function rebuildGradients() {
      if (!ctx) return;
      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#04050e');
      bgGrad.addColorStop(0.42, '#070a1f');
      bgGrad.addColorStop(0.78, '#0e0a24');
      bgGrad.addColorStop(1, '#170a28');
    }

    /* ------------------------------------------------------------------
     *  4.8 게임 시작 / 종료 / 일시정지
     * ------------------------------------------------------------------ */

    function resetState() {
      state.score = 0;
      state.combo = 0;
      state.maxCombo = 0;
      state.hearts = MAX_HEARTS;
      state.energy = 100;
      state.stage = 1;
      state.absorbed = 0;
      state.time = 0;
      state.fever = 0;
      state.feverOn = false;
      state.coins = 0;
      state.flash = 0;
      state.shake = 0;
      state.crisis = 0;
      state.banner = '';
      state.bannerT = 0;
      state.bannerSub = '';
      state.overReason = '';

      orbs.length = 0;
      coreTrail.length = 0;
      parts.length = 0;
      shocks.length = 0;
      texts.length = 0;

      core.x = VW / 2;
      core.tx = VW / 2;
      core.pol = 1;
      core.spin = 0;
      core.flipT = 0;
      core.pulse = 0;
      core.movev = 0;

      spawnT = 1.0;
      flipCool = 0;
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
      pushBanner('STAGE 1', '극성을 맞춰 흡수하라');
      sfx('tap');
      lastTime = 0;
    }

    function gameOver(reason) {
      if (state.mode !== 'playing') return;
      state.mode = 'over';
      state.overReason = reason || '';

      sfx('over');
      state.shake = 20;
      state.flash = 0.55;
      state.flashColor = '255,80,120';
      burst(core.x, core.y, C_DANGER, 46, 460);
      burst(core.x, core.y, '#ffffff', 18, 300);
      shock(core.x, core.y, C_DANGER, 220, 0.9, 4);
      shock(core.x, core.y, '#ffffff', 150, 0.7, 2);

      var earned = Math.floor(state.score / 120) + state.maxCombo + (state.stage - 1) * 3;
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
        var msg = 'CORE COLLAPSE';
        if (reason === 'energy') msg = 'ENERGY DEPLETED';
        else if (reason === 'hearts') msg = 'SHIELD BROKEN';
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
      if (state.mode !== 'playing') {
        userPaused = !!v;
        paused = !!v;
        return;
      }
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
     *  4.9 배너 / 이펙트 헬퍼
     * ------------------------------------------------------------------ */

    function pushBanner(title, sub) {
      state.banner = title || '';
      state.bannerSub = sub || '';
      state.bannerT = 1.6;
    }

    function shakeIt(a) {
      state.shake = Math.min(28, state.shake + a);
    }

    function flashIt(rgb, a) {
      state.flashColor = rgb;
      state.flash = Math.max(state.flash, a);
    }

    function burst(x, y, color, count, speed) {
      var n = count || 14;
      var sp = speed || 260;
      for (var i = 0; i < n; i++) {
        var a = rand(0, TAU);
        var v = rand(sp * 0.25, sp);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          life: rand(0.35, 0.9),
          max: 0.9,
          r: rand(1.2, 3.6),
          color: color,
          drag: rand(0.86, 0.94),
          grav: rand(40, 180),
          kind: Math.random() < 0.28 ? 'line' : 'dot'
        });
      }
      if (parts.length > 460) parts.splice(0, parts.length - 460);
    }

    function shock(x, y, color, maxR, life, width) {
      shocks.push({
        x: x, y: y,
        r: 8,
        max: maxR || 120,
        life: life || 0.5,
        t: 0,
        color: color || '#fff',
        w: width || 3
      });
      if (shocks.length > 30) shocks.shift();
    }

    function floatText(x, y, text, color, size) {
      texts.push({
        x: x, y: y,
        vy: -62,
        life: 0.85,
        t: 0,
        text: text,
        color: color || '#fff',
        size: size || 18
      });
      if (texts.length > 24) texts.shift();
    }

    /* ------------------------------------------------------------------
     *  4.10 오브 생성 / 난이도
     * ------------------------------------------------------------------ */

    function stageSpeed() {
      return Math.min(340, 146 + (state.stage - 1) * 21);
    }

    function stageInterval() {
      var base = Math.max(0.28, 0.94 - (state.stage - 1) * 0.072);
      if (state.crisis > 0) base *= 0.42;
      if (state.feverOn) base *= 0.68;
      return base;
    }

    function pollOrbType() {
      var r = Math.random();
      var bombW = state.stage >= 2 ? 0.085 : 0;
      var prismW = state.feverOn ? 0.16 : 0.075;
      var coinW = 0.055;

      if (r < bombW) return 'bomb';
      r -= bombW;
      if (r < prismW) return 'prism';
      r -= prismW;
      if (r < coinW) return 'coin';
      return 'normal';
    }

    function spawnOrb(force) {
      var type = force || pollOrbType();
      var pol = 1;
      var radius = 21;

      if (type === 'normal') {
        pol = Math.random() < 0.5 ? 1 : -1;
        radius = rand(18, 22);
      } else if (type === 'prism') {
        pol = 0;
        radius = 21;
      } else if (type === 'coin') {
        pol = Math.random() < 0.5 ? 1 : -1;
        radius = 17;
      } else if (type === 'bomb') {
        pol = 0;
        radius = 22;
      }

      var margin = 40;
      var x = rand(margin, VW - margin);
      var speed = stageSpeed() * rand(0.9, 1.12);
      if (state.crisis > 0) speed *= 1.14;

      orbs.push({
        type: type,
        pol: pol,
        x: x,
        baseX: x,
        y: -46,
        vx: rand(-14, 14),
        vy: speed,
        r: radius,
        spin: rand(0, TAU),
        spinV: rand(-2.2, 2.2),
        seed: rand(0, 100),
        t: 0,
        sway: rand(0.7, 1.7),
        swayAmp: rand(6, 26),
        hot: 0
      });
    }

    function stageUp() {
      state.stage += 1;
      pushBanner('STAGE ' + state.stage, state.stage % 3 === 0 ? '위기 웨이브 접근' : '속도 상승');
      sfx('combo');
      shock(core.x, core.y, C_POS, 200, 0.85, 2);

      if (state.stage >= 3) {
        state.crisis = 2.5;
        flashIt('255,90,120', 0.22);
      }
      for (var i = 0; i < 3; i++) {
        spawnOrb('normal');
      }
    }

    /* ------------------------------------------------------------------
     *  4.11 입력
     * ------------------------------------------------------------------ */

    var keys = { left: false, right: false };
    var pointerActive = false;
    var pointerX = VW / 2;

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

    function toVirtualX(clientX) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width) return VW / 2;
      return ((clientX - rect.left) / rect.width) * VW;
    }

    function toVirtualY(clientY) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.height) return VH / 2;
      return ((clientY - rect.top) / rect.height) * VH;
    }

    function flipCore() {
      if (state.mode !== 'playing') return;
      if (isPausedNow()) return;
      if (flipCool > 0) return;
      flipCool = 0.075;
      core.pol = core.pol === 1 ? -1 : 1;
      core.flipT = 0.36;
      core.pulse = Math.min(1, core.pulse + 0.7);
      markPlay();
      sfx('tap');
      shock(core.x, core.y, core.pol === 1 ? C_POS : C_NEG, 96, 0.42, 2);
      burst(core.x, core.y, core.pol === 1 ? C_POS : C_NEG, 10, 190);
    }

    function handlePointerDown(e) {
      if (destroyed) return;
      if (activeIsField()) return;

      var vx = toVirtualX(e.clientX);
      var vy = toVirtualY(e.clientY);

      if (state.mode === 'idle') return;

      if (isPausedNow() && state.mode === 'playing') {
        // 일시정지 화면의 재개 버튼
        if (vx > 130 && vx < 350 && vy > 396 && vy < 470) {
          setPaused(false);
          sfx('tap');
        }
        return;
      }

      if (state.mode === 'over') return;

      // 우측 상단 일시정지 버튼
      var dxp = vx - (VW - 30);
      var dyp = vy - 30;
      if (dxp * dxp + dyp * dyp < 26 * 26) {
        togglePause();
        return;
      }

      pointerActive = true;
      pointerX = vx;
      flipCore();
      markPlay();
      try { e.preventDefault(); } catch (err) {}
    }

    function handlePointerMove(e) {
      if (destroyed) return;
      if (!pointerActive) return;
      if (state.mode !== 'playing' || isPausedNow()) return;
      pointerX = toVirtualX(e.clientX);
      core.tx = clamp(pointerX, 42, VW - 42);
      markPlay();
      if (e.cancelable) {
        try { e.preventDefault(); } catch (err) {}
      }
    }

    function handlePointerUp() {
      pointerActive = false;
    }

    function handleKeyDown(e) {
      if (destroyed) return;
      if (activeIsField()) return;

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

      if (code === 'ArrowLeft' || code === 'KeyA') {
        keys.left = true;
        if (e.cancelable) e.preventDefault();
        markPlay();
      } else if (code === 'ArrowRight' || code === 'KeyD') {
        keys.right = true;
        if (e.cancelable) e.preventDefault();
        markPlay();
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' ||
                 code === 'KeyW' || code === 'KeyS' || code === 'KeyJ') {
        if (e.cancelable) e.preventDefault();
        flipCore();
      }
    }

    function handleKeyUp(e) {
      if (destroyed) return;
      var code = e.code || '';
      if (code === 'ArrowLeft' || code === 'KeyA') keys.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') keys.right = false;
    }

    function handleBlur() {
      keys.left = false;
      keys.right = false;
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
     *  4.12 메인 루프
     * ------------------------------------------------------------------ */

    function frame(now) {
      if (destroyed) return;
      rafId = W.requestAnimationFrame(frame);

      if (!lastTime) lastTime = now;
      var dt = (now - lastTime) / 1000;
      lastTime = now;
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > 0.08) dt = 0.08;

      var frozen = isPausedNow();

      if (!frozen) {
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
      if (flipCool > 0) flipCool -= dt;
      if (state.bannerT > 0) state.bannerT -= dt;
      if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.4);
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 60);
      if (state.crisis > 0) {
        state.crisis = Math.max(0, state.crisis - dt);
      }

      /* 피버 */
      if (state.feverOn) {
        state.fever -= dt;
        if (state.fever <= 0) endFever();
      }

      /* 에너지 드레인 */
      var drain = 1.75 + (state.stage - 1) * 0.42 + (state.crisis > 0 ? 2.0 : 0);
      if (state.feverOn) drain *= 0.35;
      state.energy -= drain * dt;
      if (state.energy <= 0) {
        state.energy = 0;
        gameOver('energy');
        return;
      }
      if (state.energy > 100) state.energy = 100;

      /* 코어 이동 */
      core.spin += dt * (1.6 + (state.feverOn ? 5.2 : 0));
      if (core.flipT > 0) core.flipT = Math.max(0, core.flipT - dt * 2.6);
      if (core.pulse > 0) core.pulse = Math.max(0, core.pulse - dt * 2.2);

      var kbd = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (kbd !== 0) {
        core.tx = clamp(core.tx + kbd * 470 * dt, 42, VW - 42);
      }
      if (pointerActive) {
        core.tx = clamp(pointerX, 42, VW - 42);
      }
      var prevX = core.x;
      core.x = lerp(core.x, core.tx, Math.min(1, dt * 15));
      core.movev = (core.x - prevX) / (dt || 0.016);
      coreTrail.push(core.x);
      if (coreTrail.length > 10) coreTrail.shift();

      /* 스폰 */
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnOrb();
        if (state.stage >= 4 && Math.random() < 0.24) spawnOrb();
        if (state.feverOn && Math.random() < 0.3) spawnOrb();
        spawnT = stageInterval() * rand(0.86, 1.14);
      }

      updateOrbs(dt);
      updateParticles(dt);
      updateShocks(dt);
      updateTexts(dt);

      /* 코어 주변 잔불 */
      if (Math.random() < dt * 26) {
        var ang = rand(0, TAU);
        var col = state.feverOn ? hueColor(nowSec, 0.9) : (core.pol === 1 ? C_POS : C_NEG);
        parts.push({
          x: core.x + Math.cos(ang) * core.r * 0.9,
          y: core.y + Math.sin(ang) * core.r * 0.9,
          vx: Math.cos(ang) * rand(10, 40),
          vy: Math.sin(ang) * rand(10, 40) - 20,
          life: rand(0.3, 0.7),
          max: 0.7,
          r: rand(0.8, 2.0),
          color: col,
          drag: 0.9,
          grav: -10,
          kind: 'dot'
        });
      }
    }

    /* ------------------------------------------------------------------
     *  4.13 업데이트: 앰비언트
     * ------------------------------------------------------------------ */

    function updateAmbient(dt) {
      var boost = 1;
      if (state.mode === 'playing') {
        boost = 1 + (state.stage - 1) * 0.12;
        if (state.feverOn) boost *= 1.9;
        if (state.crisis > 0) boost *= 1.4;
      }

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.y += s.sp * dt * boost;
        if (s.y > VH + 10) {
          s.y = -10;
          s.x = rand(0, VW);
        }
      }

      for (var b = 0; b < blobs.length; b++) {
        var bl = blobs[b];
        bl.ph += dt * bl.sp;
        bl.x += Math.sin(bl.ph) * dt * 14;
        bl.y += Math.cos(bl.ph * 0.8) * dt * 8;
      }

      for (var r = 0; r < rings.length; r++) {
        rings[r].r += dt * 34 * boost;
        rings[r].a = Math.max(0, 1 - rings[r].r / 620);
        if (rings[r].r > 620) {
          rings[r].r = rand(0, 90);
          rings[r].a = 1;
        }
      }
    }

    /* ------------------------------------------------------------------
     *  4.14 업데이트: 오브 / 충돌
     * ------------------------------------------------------------------ */

    function updateOrbs(dt) {
      for (var i = orbs.length - 1; i >= 0; i--) {
        var o = orbs[i];
        o.t += dt;
        o.hot = Math.max(0, o.hot - dt * 2);

        o.vy += (state.crisis > 0 ? 24 : 8) * dt;
        o.y += o.vy * dt;

        o.vx += Math.sin(o.seed + o.t * 2.1) * 30 * dt;
        o.vx = clamp(o.vx, -74, 74);
        o.x += o.vx * dt;

        if (o.x < o.r + 4) {
          o.x = o.r + 4;
          o.vx = Math.abs(o.vx) * 0.62;
        } else if (o.x > VW - o.r - 4) {
          o.x = VW - o.r - 4;
          o.vx = -Math.abs(o.vx) * 0.62;
        }

        o.spin += o.spinV * dt;

        /* 자기장: 같은 극성/프리즘은 코어로 끌려온다 */
        if (o.type !== 'bomb') {
          var mdx = core.x - o.x;
          var mdy = core.y - o.y;
          var mdist = Math.sqrt(mdx * mdx + mdy * mdy) || 1;
          var pulled = (o.type === 'prism') || state.feverOn || (o.pol === core.pol);
          if (pulled && mdist < MAGNET_R) {
            var pullPow = (1 - mdist / MAGNET_R) * MAGNET_FORCE * dt;
            o.vx += (mdx / mdist) * pullPow;
            o.vy += (mdy / mdist) * pullPow * 0.55;
            o.vx = clamp(o.vx, -300, 300);
            o.vy = clamp(o.vy, stageSpeed() * 0.9, 720);
          }
        }

        var dx = o.x - core.x;
        var dy = o.y - core.y;
        var reach = (core.r + o.r) * 1.06;
        if (dx * dx + dy * dy <= reach * reach) {
          orbs.splice(i, 1);
          resolveHit(o);
          if (state.mode !== 'playing') return;
          continue;
        }

        if (o.y > VH + 70) {
          orbs.splice(i, 1);
          if (o.type !== 'bomb') {
            parts.push({
              x: o.x,
              y: VH - 4,
              vx: rand(-40, 40),
              vy: rand(-90, -30),
              life: 0.35,
              max: 0.35,
              r: 2,
              color: o.pol === 1 ? C_POS : C_NEG,
              drag: 0.9,
              grav: 60,
              kind: 'dot'
            });
          }
        }
      }
    }

    function resolveHit(o) {
      var fever = state.feverOn || state.fever > 0;

      if (o.type === 'bomb') {
        if (fever) {
          // 피버 중에는 폭탄이 무력화된다
          burst(o.x, o.y, '#ffd447', 22, 300);
          shock(o.x, o.y, '#ffd447', 90, 0.45, 2);
          floatText(o.x, o.y - 10, 'PURGE', C_GOLD, 15);
          state.score += 20;
          sfx('score');
          return;
        }
        damage(o, 'bomb');
        return;
      }

      var match = (o.type === 'prism') || (o.pol === core.pol) || fever;

      if (!match) {
        damage(o, 'polarity');
        return;
      }

      absorb(o, fever);
    }

    function absorb(o, fever) {
      var typeMult = 1;
      if (o.type === 'prism') typeMult = 2.6;
      else if (o.type === 'coin') typeMult = 1.4;

      var stageMult = 1 + (state.stage - 1) * 0.13;
      var comboMult = 1 + Math.min(state.combo, 48) * 0.11;
      var feverMult = fever ? 3 : 1;

      var gain = Math.round(10 * typeMult * stageMult * comboMult * feverMult);

      state.score += gain;
      state.combo += 1;
      state.absorbed += 1;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      state.energy = Math.min(100, state.energy + 4.2 + (o.type === 'prism' ? 5.0 : 0));

      core.pulse = Math.min(1.4, core.pulse + 0.55);
      shakeIt(2.4);
      flashIt(o.type === 'prism' ? '190,255,255' : (core.pol === 1 ? '80,240,255' : '255,90,180'), 0.09);

      var col = state.feverOn ? hueColor(nowSec + o.x * 0.02, 0.95)
        : (o.type === 'prism' ? '#bffcff'
          : (o.type === 'coin' ? C_GOLD
            : (o.pol === 1 ? C_POS : C_NEG)));

      burst(o.x, o.y, col, o.type === 'prism' ? 26 : 15, o.type === 'prism' ? 330 : 250);
      shock(o.x, o.y, col, o.type === 'prism' ? 120 : 70, 0.4, 2);
      floatText(o.x, o.y - 12, '+' + gain, col, 17);

      if (o.type === 'coin') {
        floatText(o.x, o.y - 38, 'COIN', C_GOLD, 13);
      }

      if (fever || state.feverOn) sfx('score');
      else if (state.combo > 0 && state.combo % 5 === 0) sfx('combo');
      else sfx('score');

      if (!state.feverOn && state.combo >= FEVER_TRIGGER) startFever();

      var want = 1 + Math.floor(state.absorbed / 12);
      if (want > state.stage && state.stage < 99) stageUp();
    }

    function damage(o, reason) {
      state.hearts -= 1;
      state.combo = 0;
      state.energy = Math.max(0, state.energy - 10);

      sfx('hit');
      shakeIt(16);
      flashIt('255,60,90', 0.42);
      burst(o.x, o.y, C_DANGER, 26, 340);
      burst(o.x, o.y, '#ffffff', 8, 240);
      shock(o.x, o.y, C_DANGER, 140, 0.55, 3);
      floatText(o.x, o.y - 14, reason === 'bomb' ? 'BOOM' : 'MISS', C_DANGER, 19);

      if (state.hearts <= 0) {
        state.hearts = 0;
        gameOver('hearts');
      }
    }

    /* ------------------------------------------------------------------
     *  4.15 피버
     * ------------------------------------------------------------------ */

    function startFever() {
      state.feverOn = true;
      state.fever = FEVER_TIME;
      state.combo = FEVER_TRIGGER;
      sfx('fever');
      flashIt('255,255,255', 0.36);
      shakeIt(12);
      pushBanner('FEVER TIME', '배수 3X · 전극성 흡수');
      shock(core.x, core.y, '#ffffff', 300, 1.0, 5);
      shock(core.x, core.y, hueColor(nowSec), 240, 0.9, 3);
      burst(core.x, core.y, '#ffffff', 34, 420);
      for (var i = 0; i < 6; i++) {
        floatText(core.x + rand(-60, 60), core.y - rand(30, 90), '3X', C_GOLD, 20);
      }
    }

    function endFever() {
      state.feverOn = false;
      state.fever = 0;
      state.combo = 0;
      pushBanner('FEVER END', '콤보를 다시 쌓아라');
      shock(core.x, core.y, C_POS, 180, 0.6, 2);
    }

    /* ------------------------------------------------------------------
     *  4.16 업데이트: 파티클 / 쇼크 / 텍스트
     * ------------------------------------------------------------------ */

    function updateParticles(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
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
        s.r = lerp(8, s.max, easeOutCubic(Math.min(1, s.t / s.life)));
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
     *  4.17 렌더 진입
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
      drawSpeedLines(t);
      drawMagnetLines(t);
      drawOrbs(t);
      drawCore(t);
      drawShocks();
      drawParticles();
      drawTexts();

      ctx.restore();

      drawVignette();
      drawHUD(t);
      drawFeverEdges(t);
      drawFlash();
      drawBanner(t);

      if (state.mode === 'idle') {
        drawIdleHint(t);
      }
      if (isPausedNow() && state.mode === 'playing') {
        drawPauseScreen(t);
      }
    }

    /* ------------------------------------------------------------------
     *  4.18 렌더: 배경
     * ------------------------------------------------------------------ */

    function drawBackground(t) {
      if (!bgGrad) rebuildGradients();
      ctx.fillStyle = bgGrad || '#05060f';
      ctx.fillRect(0, 0, VW, VH);

      /* 네뷸라 */
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        var g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        var alpha = 0.19 + 0.06 * Math.sin(t * 0.6 + i);
        g.addColorStop(0, 'hsla(' + b.hue + ',95%,62%,' + alpha.toFixed(3) + ')');
        g.addColorStop(0.6, 'hsla(' + b.hue + ',95%,55%,' + (alpha * 0.35).toFixed(3) + ')');
        g.addColorStop(1, 'hsla(' + b.hue + ',95%,50%,0)');
        ctx.fillStyle = g;
        ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';

      /* 별 */
      for (var k = 0; k < stars.length; k++) {
        var st = stars[k];
        ctx.globalAlpha = st.a;
        ctx.fillStyle = st.z > 0.72 ? '#cfefffff' : '#8fb6d4';
        if (st.z > 0.82) {
          ctx.fillRect(st.x, st.y, 1.6, st.len * 1.5);
        } else {
          ctx.fillRect(st.x, st.y, 1.2, 1.2);
        }
      }
      ctx.globalAlpha = 1;

      /* 바닥 그리드 */
      ctx.strokeStyle = 'rgba(70,140,190,0.10)';
      ctx.lineWidth = 1;
      var horizon = VH - 150;
      for (var gx = 0; gx <= 8; gx++) {
        var x0 = VW / 2 + (gx - 4) * 22;
        var x1 = VW / 2 + (gx - 4) * 150;
        ctx.beginPath();
        ctx.moveTo(x0, horizon);
        ctx.lineTo(x1, VH);
        ctx.stroke();
      }
      for (var gy = 0; gy < 7; gy++) {
        var p = gy / 7;
        var y = horizon + Math.pow(p, 1.7) * 150;
        ctx.globalAlpha = 0.08 + p * 0.10;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(VW, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawRings(t) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < rings.length; i++) {
        var r = rings[i];
        if (r.a <= 0.01) continue;
        ctx.globalAlpha = r.a * 0.16;
        ctx.strokeStyle = i % 2 === 0 ? C_POS : C_NEG;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(VW / 2, core.y + 10, r.r, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function drawSpeedLines(t) {
      var intense = state.feverOn ? 1 : (state.crisis > 0 ? 0.7 : 0);
      if (intense <= 0) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var n = 16;
      for (var i = 0; i < n; i++) {
        var seed = i * 37.7;
        var p = ((t * (1.4 + (i % 4) * 0.3) + i * 0.13) % 1);
        var y = p * VH;
        var len = 40 + (i % 5) * 30;
        var alpha = (1 - p) * 0.10 * intense;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(120,240,255,' + alpha.toFixed(3) + ')' : 'rgba(255,120,200,' + alpha.toFixed(3) + ')';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo((seed % VW), y);
        ctx.lineTo((seed % VW), y + len);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ------------------------------------------------------------------
     *  4.19 렌더: 오브
     * ------------------------------------------------------------------ */

    function orbColors(o) {
      if (o.type === 'prism') return { main: '#bdfcff', glow: 'rgba(200,255,255,' };
      if (o.type === 'coin') return { main: C_GOLD, glow: C_GOLD_SOFT };
      if (o.type === 'bomb') return { main: C_DANGER, glow: 'rgba(255,59,92,' };
      if (o.pol === 1) return { main: C_POS, glow: C_POS_SOFT };
      return { main: C_NEG, glow: C_NEG_SOFT };
    }

    function drawMagnetLines(t) {
      if (state.mode === 'idle' || !orbs.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var base = state.feverOn ? 'rgba(200,255,255,' : (core.pol === 1 ? C_POS_SOFT : C_NEG_SOFT);
      for (var i = 0; i < orbs.length; i++) {
        var o = orbs[i];
        if (o.type === 'bomb') continue;
        var on = (o.type === 'prism') || state.feverOn || (o.pol === core.pol);
        if (!on) continue;
        var dx = o.x - core.x;
        var dy = o.y - core.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > MAGNET_R + 24) continue;
        var a = (1 - clamp(d / (MAGNET_R + 24), 0, 1)) * 0.38;
        ctx.strokeStyle = base + a.toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(core.x, core.y);
        var mx = (core.x + o.x) * 0.5 + Math.sin(t * 4.2 + i * 1.7) * 13;
        var my = (core.y + o.y) * 0.5 + Math.cos(t * 3.1 + i * 1.3) * 9;
        ctx.quadraticCurveTo(mx, my, o.x, o.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawOrbs(t) {
      for (var i = 0; i < orbs.length; i++) {
        drawOrb(orbs[i], t);
      }
    }

    function drawOrb(o, t) {
      var c = orbColors(o);
      var isMatch = (o.type === 'prism') || (o.pol === core.pol) || state.feverOn;
      var col = state.feverOn && o.type !== 'bomb' ? hueColor(o.seed * 3.7, 1) : c.main;

      /* 트레일 */
      var speedF = clamp((o.vy - 120) / 240, 0, 1);
      var trailLen = 3 + Math.floor(speedF * 6) + (state.feverOn ? 4 : 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var k = 0; k < trailLen; k++) {
        var p = k / trailLen;
        var yy = o.y - (k + 1) * (6 + o.vy * 0.012);
        var rr = o.r * (1 - p * 0.62);
        ctx.globalAlpha = (1 - p) * 0.16;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(o.x + Math.sin(t * 6 + k) * p * 3, yy, rr, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 글로우 */
      var gg = ctx.createRadialGradient(o.x, o.y, o.r * 0.3, o.x, o.y, o.r * 2.5);
      gg.addColorStop(0, c.glow + '0.5)');
      gg.addColorStop(0.5, c.glow + '0.16)');
      gg.addColorStop(1, c.glow + '0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r * 2.5, 0, TAU);
      ctx.fill();

      /* 본체 */
      var bg = ctx.createRadialGradient(o.x - o.r * 0.35, o.y - o.r * 0.4, o.r * 0.1, o.x, o.y, o.r);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.34, col);
      bg.addColorStop(1, 'rgba(6,10,24,0.94)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.r, 0, TAU);
      ctx.fill();

      /* 링 */
      ctx.lineWidth = 2;
      ctx.strokeStyle = c.glow + '0.85)';
      ctx.stroke();

      /* 매칭 표시 */
      if (!state.feverOn && o.type !== 'bomb') {
        ctx.save();
        ctx.globalAlpha = isMatch ? 0.85 : 0.28;
        ctx.strokeStyle = isMatch ? '#ffffff' : 'rgba(255,120,150,0.8)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash(isMatch ? [4, 5] : [2, 6]);
        ctx.lineDashOffset = -t * 22;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r + 7, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      /* 심볼 */
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(o.spin * 0.5);

      if (o.type === 'normal') {
        ctx.strokeStyle = 'rgba(4,10,22,0.92)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-o.r * 0.44, 0);
        ctx.lineTo(o.r * 0.44, 0);
        if (o.pol === 1) {
          ctx.moveTo(0, -o.r * 0.44);
          ctx.lineTo(0, o.r * 0.44);
        }
        ctx.stroke();
        ctx.lineCap = 'butt';
      } else if (o.type === 'prism') {
        ctx.fillStyle = 'rgba(250,255,255,0.95)';
        starPath(ctx, 0, 0, 4, o.r * 0.62, o.r * 0.2, t * 1.6 + o.seed);
        ctx.fill();
      } else if (o.type === 'coin') {
        ctx.fillStyle = C_GOLD;
        ctx.beginPath();
        ctx.arc(0, 0, o.r * 0.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(60,40,0,0.85)';
        ctx.font = 'bold ' + Math.round(o.r * 0.8) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('C', 0, 1);
      } else if (o.type === 'bomb') {
        starPath(ctx, 0, 0, 8, o.r * 0.86, o.r * 0.5, o.spin);
        ctx.fillStyle = 'rgba(30,0,10,0.85)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,120,150,0.95)';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-o.r * 0.32, -o.r * 0.32);
        ctx.lineTo(o.r * 0.32, o.r * 0.32);
        ctx.moveTo(o.r * 0.32, -o.r * 0.32);
        ctx.lineTo(-o.r * 0.32, o.r * 0.32);
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
      ctx.restore();

      /* 위험 경고 */
      if (o.type === 'bomb' && o.y > 300) {
        ctx.globalAlpha = 0.28 + 0.22 * Math.sin(t * 12 + o.seed);
        ctx.strokeStyle = C_DANGER;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r + 12, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    /* ------------------------------------------------------------------
     *  4.20 렌더: 코어
     * ------------------------------------------------------------------ */

    function drawCore(t) {
      var fever = state.feverOn;
      var col = fever ? hueColor(t * 0.8, 1) : (core.pol === 1 ? C_POS : C_NEG);
      var glowBase = fever ? 'rgba(180,255,255,' : (core.pol === 1 ? C_POS_SOFT : C_NEG_SOFT);

      var pulse = 1 + core.pulse * 0.14 + Math.sin(t * 3.4) * 0.02;

      /* 이동 잔상 트레일 */
      if (coreTrail.length > 2) {
        var spd = clamp(Math.abs(core.movev) / 620, 0, 1);
        if (spd > 0.04) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (var ti = 0; ti < coreTrail.length - 1; ti++) {
            var tp = (ti + 1) / coreTrail.length;
            ctx.globalAlpha = tp * spd * 0.24;
            ctx.fillStyle = state.feverOn ? hueColor(t + ti * 0.2, 1) : col;
            ctx.beginPath();
            ctx.arc(coreTrail[ti], core.y, core.r * (0.35 + tp * 0.55), 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.restore();
        }
      }

      /* 필드 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var fg = ctx.createRadialGradient(core.x, core.y, core.r * 0.4, core.x, core.y, core.r * 3.2);
      fg.addColorStop(0, glowBase + '0.42)');
      fg.addColorStop(0.45, glowBase + '0.14)');
      fg.addColorStop(1, glowBase + '0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(core.x, core.y, core.r * 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 회전 아크 */
      ctx.save();
      ctx.translate(core.x, core.y);
      for (var i = 0; i < 3; i++) {
        var rad = core.r + 12 + i * 8;
        var rot = core.spin * (i % 2 === 0 ? 1 : -1.3) + i * 1.1;
        ctx.strokeStyle = i === 1 ? 'rgba(255,255,255,0.55)' : glowBase + '0.6)';
        ctx.lineWidth = i === 1 ? 1.6 : 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, rad, rot, rot + 1.5 + i * 0.2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, rad, rot + Math.PI, rot + Math.PI + 1.1);
        ctx.stroke();
      }

      /* 6각 프레임 */
      ctx.rotate(core.spin * 0.5);
      polyPath(ctx, 0, 0, 6, core.r + 4, 0);
      ctx.strokeStyle = glowBase + '0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      /* 바디 */
      var bg = ctx.createRadialGradient(
        core.x - core.r * 0.3, core.y - core.r * 0.4, core.r * 0.12,
        core.x, core.y, core.r * pulse
      );
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.3, fever ? '#dffcff' : col);
      bg.addColorStop(0.78, fever ? 'rgba(120,240,255,0.85)' : col);
      bg.addColorStop(1, 'rgba(4,8,20,0.96)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(core.x, core.y, core.r * pulse, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(core.x, core.y, core.r * pulse, 0, TAU);
      ctx.stroke();

      /* 극성 심볼 */
      ctx.save();
      ctx.translate(core.x, core.y);
      ctx.strokeStyle = 'rgba(3,10,20,0.9)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-core.r * 0.42, 0);
      ctx.lineTo(core.r * 0.42, 0);
      if (core.pol === 1 || fever) {
        ctx.moveTo(0, -core.r * 0.42);
        ctx.lineTo(0, core.r * 0.42);
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.restore();

      /* 에너지 링 */
      var frac = clamp(state.energy / 100, 0, 1);
      ctx.save();
      ctx.translate(core.x, core.y);
      ctx.rotate(-Math.PI / 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10,20,40,0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, core.r + 21, 0, TAU);
      ctx.stroke();

      var ecol = frac > 0.45 ? (fever ? '#ffffff' : C_POS) : (frac > 0.22 ? C_GOLD : C_DANGER);
      ctx.strokeStyle = ecol;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, core.r + 21, 0, TAU * frac);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.restore();

      /* 플립 버스트 */
      if (core.flipT > 0) {
        var fp = 1 - core.flipT / 0.36;
        ctx.save();
        ctx.globalAlpha = (1 - fp) * 0.8;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 + (1 - fp) * 3;
        ctx.beginPath();
        ctx.arc(core.x, core.y, core.r + 10 + fp * 70, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      /* 바닥 그림자 */
      ctx.save();
      ctx.globalAlpha = 0.35;
      var sg = ctx.createRadialGradient(core.x, core.y + core.r + 16, 2, core.x, core.y + core.r + 16, core.r * 1.6);
      sg.addColorStop(0, glowBase + '0.55)');
      sg.addColorStop(1, glowBase + '0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(core.x, core.y + core.r + 16, core.r * 1.5, core.r * 0.4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    /* ------------------------------------------------------------------
     *  4.21 렌더: 파티클/쇼크/텍스트
     * ------------------------------------------------------------------ */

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
        ctx.strokeStyle = 'rgba(3,6,16,0.85)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    /* ------------------------------------------------------------------
     *  4.22 렌더: HUD
     * ------------------------------------------------------------------ */

    function drawHUD(t) {
      if (state.mode === 'idle') return;

      ctx.save();

      /* 점수 패널 */
      rrPath(ctx, 14, 14, 182, 62, 16);
      ctx.fillStyle = 'rgba(7,10,24,0.84)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,190,230,0.20)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(140,190,220,0.85)';
      ctx.font = '600 9.5px "Pretendard", system-ui, sans-serif';
      ctx.fillText('SCORE', 28, 34);

      ctx.fillStyle = C_INK;
      ctx.font = '800 30px "Pretendard", system-ui, sans-serif';
      ctx.fillText(fmt(state.score), 28, 64);

      /* 스테이지 뱃지 */
      rrPath(ctx, 204, 16, 78, 26, 13);
      ctx.fillStyle = 'rgba(9,13,30,0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,190,230,0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(160,230,255,0.95)';
      ctx.font = '800 11px "Pretendard", system-ui, sans-serif';
      ctx.fillText('STAGE ' + state.stage, 243, 33);

      /* 콤보 게이지 */
      var comboY = 92;
      var comboW = 132;
      var comboX = VW / 2 - comboW / 2;
      rrPath(ctx, comboX, comboY, comboW, 7, 4);
      ctx.fillStyle = 'rgba(9,13,30,0.85)';
      ctx.fill();

      var frac = state.feverOn ? 1 : clamp(state.combo / FEVER_TRIGGER, 0, 1);
      if (frac > 0) {
        var g = ctx.createLinearGradient(comboX, 0, comboX + comboW, 0);
        if (state.feverOn) {
          g.addColorStop(0, '#7ff4ff');
          g.addColorStop(0.5, '#ffffff');
          g.addColorStop(1, '#ff9fce');
        } else {
          g.addColorStop(0, C_POS);
          g.addColorStop(1, C_NEG);
        }
        ctx.fillStyle = g;
        rrPath(ctx, comboX, comboY, Math.max(3, comboW * frac), 7, 4);
        ctx.fill();
      }

      /* 콤보 텍스트 */
      if (state.combo > 1) {
        var pop = 1 + Math.sin(clamp(state.combo / 6, 0, 1) * Math.PI) * 0.05;
        ctx.save();
        ctx.translate(VW / 2, 140);
        ctx.scale(pop, pop);
        ctx.textAlign = 'center';
        ctx.font = '900 26px "Pretendard", system-ui, sans-serif';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(3,6,18,0.8)';
        var label = state.feverOn ? 'FEVER x3' : 'COMBO x' + state.combo;
        ctx.strokeText(label, 0, 0);
        ctx.fillStyle = state.feverOn ? '#ffffff' : C_GOLD;
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }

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
          ctx.fillStyle = 'rgba(255,70,110,0.92)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,190,210,0.9)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(120,150,180,0.45)';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
        ctx.restore();
      }

      /* 일시정지 버튼 */
      ctx.beginPath();
      ctx.arc(VW - 26, 72, 16, 0, TAU);
      ctx.fillStyle = 'rgba(9,13,30,0.8)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,190,230,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(190,235,255,0.9)';
      ctx.fillRect(VW - 32, 65, 4, 14);
      ctx.fillRect(VW - 24, 65, 4, 14);

      /* 에너지 바 (하단) */
      var ebY = VH - 30;
      var ebX = 16;
      var ebW = VW - 32;
      rrPath(ctx, ebX, ebY, ebW, 10, 5);
      ctx.fillStyle = 'rgba(7,10,24,0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,190,230,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      var ef = clamp(state.energy / 100, 0, 1);
      var eg = ctx.createLinearGradient(ebX, 0, ebX + ebW, 0);
      if (ef > 0.45) {
        eg.addColorStop(0, 'rgba(46,242,255,0.82)');
        eg.addColorStop(1, 'rgba(138,255,224,0.82)');
      } else if (ef > 0.22) {
        eg.addColorStop(0, 'rgba(255,212,71,0.85)');
        eg.addColorStop(1, 'rgba(255,239,159,0.85)');
      } else {
        eg.addColorStop(0, 'rgba(255,59,92,0.9)');
        eg.addColorStop(1, 'rgba(255,154,168,0.9)');
      }
      ctx.fillStyle = eg;
      rrPath(ctx, ebX + 1.5, ebY + 1.5, Math.max(2, (ebW - 3) * ef), 7, 4);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(160,200,225,0.6)';
      ctx.font = '700 8.5px "Pretendard", system-ui, sans-serif';
      ctx.fillText('CORE ENERGY', ebX + 2, ebY - 5);

      ctx.restore();
    }

    function drawVignette() {
      var g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.32, VW / 2, VH / 2, VH * 0.78);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      if (state.crisis > 0) {
        var a = 0.16 + 0.12 * Math.sin(nowSec * 12);
        var cg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.30, VW / 2, VH / 2, VH * 0.72);
        cg.addColorStop(0, 'rgba(255,40,80,0)');
        cg.addColorStop(1, 'rgba(255,40,80,' + clamp(a, 0, 0.4).toFixed(3) + ')');
        ctx.fillStyle = cg;
        ctx.fillRect(0, 0, VW, VH);
      }

      if (state.energy > 0 && state.energy < 26 && state.mode === 'playing') {
        var pulse = 0.10 + 0.10 * Math.sin(nowSec * 8);
        var eg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.34, VW / 2, VH / 2, VH * 0.75);
        eg.addColorStop(0, 'rgba(255,60,80,0)');
        eg.addColorStop(1, 'rgba(255,60,80,' + pulse.toFixed(3) + ')');
        ctx.fillStyle = eg;
        ctx.fillRect(0, 0, VW, VH);
      }
    }

    function drawFeverEdges(t) {
      if (!state.feverOn) return;
      var k = clamp(state.fever / FEVER_TIME, 0, 1);
      var a = 0.5 + 0.4 * Math.sin(t * 9);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 3; i++) {
        ctx.globalAlpha = (0.20 - i * 0.05) * a;
        ctx.strokeStyle = i === 0 ? '#ffffff' : (i === 1 ? C_POS : C_NEG);
        ctx.lineWidth = 10 - i * 3;
        rrPath(ctx, 6 + i * 4, 6 + i * 4, VW - 12 - i * 8, VH - 12 - i * 8, 18);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      /* 좌우 컬러 바 */
      var g1 = ctx.createLinearGradient(0, 0, 40, 0);
      g1.addColorStop(0, 'rgba(46,242,255,' + (0.35 * a).toFixed(3) + ')');
      g1.addColorStop(1, 'rgba(46,242,255,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, 40, VH);
      var g2 = ctx.createLinearGradient(VW, 0, VW - 40, 0);
      g2.addColorStop(0, 'rgba(255,63,164,' + (0.35 * a).toFixed(3) + ')');
      g2.addColorStop(1, 'rgba(255,63,164,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(VW - 40, 0, 40, VH);
      ctx.restore();

      /* 남은 시간 */
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = '800 11px "Pretendard", system-ui, sans-serif';
      ctx.fillText('FEVER ' + k.toFixed(1) + 's', VW / 2, 178);
      ctx.restore();
    }

    function drawFlash() {
      if (state.flash <= 0) return;
      ctx.save();
      ctx.globalAlpha = state.flash * 0.6;
      ctx.fillStyle = 'rgba(' + state.flashColor + ',1)';
      ctx.fillRect(0, 0, VW, VH);
      ctx.restore();
    }

    function drawBanner(t) {
      if (state.bannerT <= 0 || !state.banner) return;
      var p = state.bannerT / 1.6;
      var a = p > 0.75 ? (1 - p) / 0.25 : clamp(p / 0.3, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';

      ctx.font = '900 32px "Pretendard", system-ui, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(3,6,18,0.8)';
      ctx.strokeText(state.banner, VW / 2, VH * 0.34);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(state.banner, VW / 2, VH * 0.34);

      if (state.bannerSub) {
        ctx.font = '700 13px "Pretendard", system-ui, sans-serif';
        ctx.fillStyle = 'rgba(160,230,255,0.9)';
        ctx.fillText(state.bannerSub, VW / 2, VH * 0.34 + 26);
      }
      ctx.restore();
    }

    function drawIdleHint(t) {
      ctx.save();
      ctx.globalAlpha = 0.34 + 0.12 * Math.sin(t * 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#9fe8ff';
      ctx.font = '700 12px "Pretendard", system-ui, sans-serif';
      ctx.fillText('TAP TO FLIP · DRAG TO MOVE', VW / 2, VH - 26);
      ctx.restore();
    }

    function drawPauseScreen(t) {
      ctx.save();
      ctx.fillStyle = 'rgba(4,6,16,0.72)';
      ctx.fillRect(0, 0, VW, VH);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#eaf6ff';
      ctx.font = '900 34px "Pretendard", system-ui, sans-serif';
      ctx.fillText('PAUSED', VW / 2, 330);

      ctx.fillStyle = 'rgba(150,200,230,0.8)';
      ctx.font = '600 12px "Pretendard", system-ui, sans-serif';
      ctx.fillText('잠시 숨을 고르세요', VW / 2, 358);

      rrPath(ctx, 130, 396, 220, 74, 18);
      ctx.fillStyle = 'rgba(12,20,42,0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(46,242,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#9df4ff';
      ctx.font = '800 17px "Pretendard", system-ui, sans-serif';
      ctx.fillText('▶  계속하기', VW / 2, 428);
      ctx.fillStyle = 'rgba(140,180,210,0.7)';
      ctx.font = '600 11px "Pretendard", system-ui, sans-serif';
      ctx.fillText('TAP HERE / P / SPACE', VW / 2, 450);

      ctx.fillStyle = 'rgba(140,180,210,0.55)';
      ctx.font = '600 10px "Pretendard", system-ui, sans-serif';
      ctx.fillText('SCORE ' + fmt(state.score) + '  ·  STAGE ' + state.stage, VW / 2, 510);
      ctx.restore();
    }

    /* ------------------------------------------------------------------
     *  4.23 이벤트 바인딩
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
     *  4.24 파괴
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

      orbs.length = 0;
      coreTrail.length = 0;
      parts.length = 0;
      shocks.length = 0;
      texts.length = 0;
      stars.length = 0;
      blobs.length = 0;
      rings.length = 0;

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
     *  4.25 부트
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

    return {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      setPaused: setPaused,
      getScore: function () { return state.score; }
    };
  }
})();
