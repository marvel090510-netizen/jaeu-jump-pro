/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON COIN PUSHER — ARCADE JACKPOT  (id: coin-pusher)
 * ----------------------------------------------------------------------------
 *  v4.4 신작 2호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  구성        : 원근감 있는 네온 아케이드 코인 푸셔 머신.
 *                  · 상단 드로퍼가 좌우로 왕복(또는 탭/드래그 조준)에서 코인 투입
 *                  · 왕복하는 네온 푸셔 선반이 테이블 위 코인·골드바·럭키 다이아·
 *                    미스터리 캡슐을 앞쪽 드롭존으로 밀어냄
 *                  · 좌우 사이드(거터)로 빠지면 소멸
 *                  · 콤보 게이지 100% → JACKPOT FEVER 10초
 *                    (사이드 가드 벽 자동 상승 + 보너스 코인 15개 · 다이아 2개 샤워)
 *                  · HOLD / AUTO DROP 토글(방치형 손맛) + BUMP(흔들기) 스킬
 *  물리        : 2.5D 테이블 · 프레임당 서브스텝 2회 · 질량 ∝ r² 원형 충돌 해소
 *  한 판 코인 : 최대 40 (포털 상한과 동일)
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

  var HUD_H = 96;
  var FIELD_TOP = 200;
  var FIELD_BOTTOM = 690;
  var TABLE_D = FIELD_BOTTOM - FIELD_TOP;     /* 490 */
  var WALL = 214;                             /* 테이블 반폭 (world px) */
  var GUTTER_X = 202;                         /* 이 밖 + 앞쪽이면 거터 */
  var GUTTER_Y = 320;
  var COIN_R = 17;
  var MAX_ON_TABLE = 120;

  var PUSH_BASE = 165;
  var PUSH_AMP = 65;
  var PUSH_SPEED = 2.0;                       /* rad/s */
  var PRESSURE_DEPTH = 210;                   /* 푸셔 압력이 전달되는 깊이 */
  var DROP_Y = 244;                           /* 투입 코인 착지 깊이 */

  var ROUND_TIME = 90;
  var TANK_MAX = 26;
  var TANK_START = 20;
  var TANK_RATE = 0.85;                       /* 초당 1개 충전 */
  var DROP_COOLDOWN = 0.11;

  var FEVER_TIME = 10;
  var FEVER_GAUGE = 100;

  var BUMP_COOLDOWN = 7;

  var BTN_Y = 742;
  var BTN_H = 70;
  var BTN_AUTO = { x: 14, y: BTN_Y, w: 222, h: BTN_H };
  var BTN_BUMP = { x: 244, y: BTN_Y, w: 222, h: BTN_H };
  var GAUGE_Y = 822;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#38f2ff',
    pink: '#ff4fd8',
    gold: '#ffd23f',
    lime: '#7bf7a8',
    violet: '#b79bff',
    red: '#ff5a7a',
    white: '#eaf7ff',
    ink: '#05030f'
  };

  var KINDS = {
    coin: { r: 17, score: 10, c1: '#c98a12', c2: '#ffe066', edge: '#fff6c9', label: '10' },
    chip: { r: 16, score: 30, c1: '#0e7f9c', c2: '#7fe8ff', edge: '#d8fbff', label: '30' },
    gold: { r: 20, score: 60, c1: '#b8781a', c2: '#ffd479', edge: '#fff0c2', label: '60' },
    gem: { r: 15, score: 150, c1: '#a41f8c', c2: '#ff9be8', edge: '#ffd9f6', label: '150' },
    capsule: { r: 18, score: 80, c1: '#4a2fa8', c2: '#b79bff', edge: '#e8e0ff', label: '?' }
  };

  var KIND_LIST = ['coin', 'coin', 'coin', 'coin', 'chip', 'gold', 'gem', 'capsule'];

  /* ==========================================================================
   * 1. 수학 · 색 헬퍼
   * ========================================================================== */
  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rand(a, b) {
    return a + Math.random() * (b - a);
  }

  function irand(a, b) {
    return Math.floor(rand(a, b + 1));
  }

  function pick(list) {
    return list[(Math.random() * list.length) | 0];
  }

  function parseHex(hex) {
    var h = String(hex === undefined || hex === null ? '#000000' : hex).replace('#', '');
    if (h.length === 3) {
      h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    }
    return {
      r: parseInt(h.substring(0, 2), 16) || 0,
      g: parseInt(h.substring(2, 4), 16) || 0,
      b: parseInt(h.substring(4, 6), 16) || 0
    };
  }

  function rgba(hex, a) {
    var p = parseHex(hex);
    return 'rgba(' + p.r + ',' + p.g + ',' + p.b + ',' + a + ')';
  }

  function mixHex(h1, h2, t) {
    var a = parseHex(h1);
    var b = parseHex(h2);
    return 'rgb(' + Math.round(lerp(a.r, b.r, t)) + ',' +
      Math.round(lerp(a.g, b.g, t)) + ',' +
      Math.round(lerp(a.b, b.b, t)) + ')';
  }

  function num(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString('en-US');
  }

  function fmtTime(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function roundRectPath(c2, x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    c2.beginPath();
    c2.moveTo(x + rr, y);
    c2.lineTo(x + w - rr, y);
    c2.quadraticCurveTo(x + w, y, x + w, y + rr);
    c2.lineTo(x + w, y + h - rr);
    c2.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    c2.lineTo(x + rr, y + h);
    c2.quadraticCurveTo(x, y + h, x, y + h - rr);
    c2.lineTo(x, y + rr);
    c2.quadraticCurveTo(x, y, x + rr, y);
    c2.closePath();
  }

  /* ==========================================================================
   * 2. 원근 투영 (world px → 화면)
   * ========================================================================== */
  var PERSP_NEAR = 1.0;
  var PERSP_FAR = 0.64;

  function perspK(t) {
    return lerp(PERSP_FAR, PERSP_NEAR, t);
  }

  function project(x, y) {
    var t = clamp(y / TABLE_D, 0, 1);
    var k = perspK(t);
    return {
      x: VW * 0.5 + x * k,
      y: FIELD_TOP + y * (0.84 + 0.16 * t),
      k: k,
      t: t
    };
  }

  /* ==========================================================================
   * 3. 코인 그리기 (본편 · 프리뷰 공용)
   * ========================================================================== */
  function drawCoinShape(ctx, x, y, r, kind, rot, opts) {
    var o = opts || {};
    var def = KINDS[kind] || KINDS.coin;
    var alpha = o.alpha === undefined ? 1 : o.alpha;
    if (alpha <= 0.002) {
      return;
    }
    var squash = o.squash === undefined ? 0.88 : o.squash;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(1, squash);

    /* 그림자 */
    if (!o.noShadow) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.24, r * 1.02, r * 0.94, 0, 0, TAU);
      ctx.fill();
    }

    if (kind === 'gold') {
      /* 골드바 : 둥근 막대 */
      var bw = r * 1.5;
      var bh = r * 0.92;
      roundRectPath(ctx, -bw, -bh, bw * 2, bh * 2, bh * 0.28);
      var gg = ctx.createLinearGradient(0, -bh, 0, bh);
      gg.addColorStop(0, def.c2);
      gg.addColorStop(0.45, def.c1);
      gg.addColorStop(1, mixHex(def.c1, '#3a2205', 0.45));
      ctx.fillStyle = gg;
      ctx.fill();
      ctx.strokeStyle = def.edge;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(-bw * 0.72, -bh * 0.62, bw * 1.44, bh * 0.2);
      ctx.restore();
      return;
    }

    /* 본체 */
    var g = ctx.createRadialGradient(-r * 0.3, -r * 0.36, r * 0.1, 0, 0, r * 1.04);
    g.addColorStop(0, def.c2);
    g.addColorStop(0.55, mixHex(def.c1, def.c2, 0.4));
    g.addColorStop(1, mixHex(def.c1, '#120a20', 0.35));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();

    /* 테두리 */
    ctx.strokeStyle = def.edge;
    ctx.lineWidth = Math.max(1, r * 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.94, 0, TAU);
    ctx.stroke();

    /* 안쪽 링 */
    ctx.strokeStyle = rgba('#ffffff', 0.4);
    ctx.lineWidth = Math.max(0.8, r * 0.07);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, TAU);
    ctx.stroke();

    /* 회전 마크 */
    ctx.save();
    ctx.rotate(rot || 0);
    if (kind === 'gem') {
      ctx.fillStyle = rgba('#ffffff', 0.85);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.44);
      ctx.lineTo(r * 0.36, 0);
      ctx.lineTo(0, r * 0.44);
      ctx.lineTo(-r * 0.36, 0);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'capsule') {
      ctx.fillStyle = rgba('#ffffff', 0.9);
      ctx.font = '900 ' + Math.round(r * 1.05) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, r * 0.04);
    } else if (kind === 'chip') {
      ctx.strokeStyle = rgba('#ffffff', 0.8);
      ctx.lineWidth = Math.max(1, r * 0.16);
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -r * 0.4);
      ctx.lineTo(r * 0.4, r * 0.4);
      ctx.moveTo(r * 0.4, -r * 0.4);
      ctx.lineTo(-r * 0.4, r * 0.4);
      ctx.stroke();
    } else {
      ctx.fillStyle = rgba('#5a3402', 0.72);
      ctx.font = '900 ' + Math.round(r * 0.9) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.label, 0, r * 0.06);
    }
    ctx.restore();

    /* 하이라이트 */
    ctx.strokeStyle = rgba('#ffffff', 0.35);
    ctx.lineWidth = Math.max(0.8, r * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, Math.PI * 1.08, Math.PI * 1.5);
    ctx.stroke();

    ctx.restore();
  }

  /* ==========================================================================
   * 3-1. 코인 스프라이트 캐시 (본편 60fps — 매 프레임 그라디언트 재생성 제거)
   * ========================================================================== */
  var coinSprites = {};

  function coinSprite(kind) {
    var key = String(kind);
    var cached = coinSprites[key];
    if (cached) {
      return cached;
    }
    var r = (KINDS[kind] || KINDS.coin).r;
    var draw = Math.ceil(r * 2 * 1.9);
    var ss = 2;
    var cv = document.createElement('canvas');
    cv.width = Math.ceil(draw * ss);
    cv.height = Math.ceil(draw * ss);
    var c2 = cv.getContext('2d');
    c2.setTransform(ss, 0, 0, ss, cv.width * 0.5, cv.height * 0.5);
    drawCoinShape(c2, 0, 0, r, kind, 0, { squash: 1, noShadow: true });
    coinSprites[key] = { cv: cv, draw: draw, r: r };
    return coinSprites[key];
  }

  function blitCoin(ctx, x, y, radius, kind, rot) {
    var sp = coinSprite(kind);
    var k = radius / sp.r;
    var w = sp.draw * k;
    var h = w * 0.84;
    ctx.save();
    ctx.translate(x, y);
    if (rot) {
      ctx.rotate(rot);
    }
    ctx.drawImage(sp.cv, -w * 0.5, -h * 0.5, w, h);
    ctx.restore();
  }

  /* ==========================================================================
   * 4. 카드 프리뷰
   * ========================================================================== */
  function preview(ctx, w, h, time) {
    var t = time || 0;
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0b1026');
    bg.addColorStop(0.55, '#080a1c');
    bg.addColorStop(1, '#05030f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var top = h * 0.2;
    var bot = h * 0.85;
    var nearHalf = w * 0.44;
    var farHalf = nearHalf * 0.64;

    /* 테이블 */
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - farHalf, top);
    ctx.lineTo(w * 0.5 + farHalf, top);
    ctx.lineTo(w * 0.5 + nearHalf, bot);
    ctx.lineTo(w * 0.5 - nearHalf, bot);
    ctx.closePath();
    var tg = ctx.createLinearGradient(0, top, 0, bot);
    tg.addColorStop(0, 'rgba(24,40,78,0.9)');
    tg.addColorStop(1, 'rgba(10,14,32,0.95)');
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(56,242,255,0.5)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    /* 푸셔 선반 */
    var pushT = 0.5 + 0.5 * Math.sin(t * 1.5);
    var pushY = top + (bot - top) * (0.16 + pushT * 0.1);
    var pushHalf = lerp(farHalf, nearHalf, (pushY - top) / (bot - top));
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - farHalf, top);
    ctx.lineTo(w * 0.5 + farHalf, top);
    ctx.lineTo(w * 0.5 + pushHalf, pushY);
    ctx.lineTo(w * 0.5 - pushHalf, pushY);
    ctx.closePath();
    ctx.fillStyle = 'rgba(60,90,150,0.35)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,79,216,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 코인들 */
    var cols = 6;
    var rows = 5;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var tt = 0.28 + r * 0.13;
        var yy = top + (bot - top) * tt;
        var half = lerp(farHalf, nearHalf, tt);
        var xx = w * 0.5 + ((c / (cols - 1)) * 2 - 1) * half * 0.72;
        var kind = (r === 2 && c === 3) ? 'gem' : ((r === 1 && c === 1) ? 'gold' : 'coin');
        var rr = w * 0.03 * lerp(0.7, 1.0, tt);
        drawCoinShape(ctx, xx, yy + Math.sin(t * 2 + r + c) * 1.2, rr, kind, t * 0.6 + c, { squash: 0.8 });
      }
    }

    /* 떨어지는 코인 */
    var dropY = top - h * 0.06 + (h * 0.1) * ((t * 0.7) % 1);
    drawCoinShape(ctx, w * 0.5 + farHalf * 0.2, dropY, w * 0.032, 'coin', t * 2, { squash: 0.8 });

    /* 조준선 */
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(56,242,255,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + farHalf * 0.2, 0);
    ctx.lineTo(w * 0.5 + farHalf * 0.2, top + 12);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(234,247,255,0.86)';
    ctx.font = '800 ' + Math.round(h * 0.033) + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COIN PUSHER', w * 0.5, h * 0.93);

    var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.3, w * 0.5, h * 0.5, h * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  /* ==========================================================================
   * 5. 주입 스타일시트
   * ========================================================================== */
  var CSS_TEXT = [
    '.ncp-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
    'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    'background:#05030f;font-family:', FONT, ';}',
    '.ncp-host [hidden]{display:none !important;}',
    '.ncp-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
    'display:block;touch-action:none;}',
    '.ncp-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
    'justify-content:center;padding:16px;box-sizing:border-box;',
    'background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.14),',
    'rgba(5,3,15,0.88) 55%,rgba(5,3,15,0.97));}',
    '.ncp-card{width:min(430px,100%);max-height:94%;overflow:auto;box-sizing:border-box;',
    'padding:22px 20px 18px;border-radius:22px;text-align:center;color:#e9f7ff;',
    'background:linear-gradient(165deg,rgba(30,18,54,0.97),rgba(8,4,20,0.98));',
    'border:1.5px solid rgba(255,79,216,0.45);',
    'box-shadow:0 0 32px rgba(255,79,216,0.18),0 0 60px rgba(56,242,255,0.12),',
    'inset 0 0 40px rgba(255,79,216,0.06);}',
    '.ncp-icon{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(255,210,63,0.65));}',
    '.ncp-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
    'background:linear-gradient(90deg,#ffd23f,#ff4fd8,#38f2ff);-webkit-background-clip:text;',
    'background-clip:text;color:transparent;}',
    '.ncp-genre{margin-top:5px;font-size:10.5px;letter-spacing:2.4px;color:#ffb3e3;opacity:0.85;}',
    '.ncp-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c8d8ea;}',
    '.ncp-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;',
    'font-size:12.5px;line-height:1.7;color:#a9c2d8;}',
    '.ncp-rules li{display:flex;gap:8px;margin-bottom:3px;}',
    '.ncp-rules b{color:#ffd23f;font-weight:700;flex:0 0 auto;}',
    '.ncp-chain{margin-top:13px;display:flex;gap:7px;justify-content:center;font-size:15px;}',
    '.ncp-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;',
    'width:100%;padding:14px 18px;border:0;border-radius:14px;font-size:16px;',
    'font-weight:800;letter-spacing:0.4px;color:#1a0a12;cursor:pointer;',
    'background:linear-gradient(90deg,#ffd23f,#ff9bd8 55%,#7fe8ff);',
    'box-shadow:0 6px 24px rgba(255,79,216,0.28);}',
    '.ncp-btn:active{transform:scale(0.965);}',
    '.ncp-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;',
    'border:1px solid rgba(255,79,216,0.42);background:rgba(255,79,216,0.08);',
    'color:#ffd6f2;font-size:14px;font-weight:700;cursor:pointer;}',
    '.ncp-btn2:active{transform:scale(0.97);}',
    '.ncp-note{margin-top:10px;font-size:11px;line-height:1.6;color:#a58fa8;}',
    '.ncp-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
    '.ncp-stat{padding:10px 8px;border-radius:12px;background:rgba(255,79,216,0.07);',
    'border:1px solid rgba(255,79,216,0.18);}',
    '.ncp-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#e8a6cf;}',
    '.ncp-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;',
    'color:#eaf7ff;font-variant-numeric:tabular-nums;}',
    '.ncp-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;',
    'color:#ffd23f;}',
    '.ncp-pause-ico{font-size:40px;}'
  ].join('');

  /* ==========================================================================
   * 6. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};

    /* ---------------- 6-1. DOM ---------------- */
    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-ncp-style', '1');
    styleEl.textContent = CSS_TEXT;
    document.head.appendChild(styleEl);

    try {
      var rootPos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!rootPos || rootPos === 'static') {
        root.style.position = 'relative';
      }
    } catch (e) {
      /* 무시 */
    }

    var host = document.createElement('div');
    host.className = 'ncp-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'ncp-cv';
    host.appendChild(canvas);

    var ctx = canvas.getContext('2d', { alpha: false });

    /* v4.4 — 정적 배경 레이어 캐시 (머신·테이블·거터를 1회만 렌더 → 60fps) */
    var bgLayer = document.createElement('canvas');
    var bgCtx = bgLayer.getContext('2d');
    var vigLayer = document.createElement('canvas');

    function el(tag, className, text) {
      var node = document.createElement(tag);
      if (className) {
        node.className = className;
      }
      if (text !== undefined && text !== null) {
        node.textContent = text;
      }
      return node;
    }

    /* 시작 화면 */
    var startVeil = el('div', 'ncp-veil');
    var startCard = el('div', 'ncp-card');
    startCard.appendChild(el('div', 'ncp-icon', '\uD83E\uDE99'));
    startCard.appendChild(el('div', 'ncp-title', '네온 코인 푸셔: 아케이드 잭팟'));
    startCard.appendChild(el('div', 'ncp-genre', 'NEON COIN PUSHER · ARCADE JACKPOT'));
    startCard.appendChild(el('div', 'ncp-desc',
      '테이블 위로 코인을 떨어뜨리고, 왕복하는 네온 푸셔 선반으로 코인 뭉치를 ' +
      '앞쪽 드롭존까지 밀어내세요. 골드바와 럭키 다이아가 함께 쏟아집니다.'));
    var ruleList = el('ul', 'ncp-rules');
    var ruleData = [
      ['투입', '탭/드래그로 조준 · 누르면 연사'],
      ['AUTO', '자동 사격 토글 (방치형)'],
      ['BUMP', '테이블 흔들기 (7초 쿨)'],
      ['JACKPOT', '게이지 100% → FEVER 10초']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      ruleList.appendChild(li);
    }
    startCard.appendChild(ruleList);

    var chain = el('div', 'ncp-chain');
    chain.appendChild(el('span', '', '\uD83E\uDE99'));
    chain.appendChild(el('span', '', '\u25C8'));
    chain.appendChild(el('span', '', '\uD83D\uDFE8'));
    chain.appendChild(el('span', '', '\uD83D\uDC8E'));
    chain.appendChild(el('span', '', '\u2726'));
    startCard.appendChild(chain);

    var startBtn = el('button', 'ncp-btn', '\u25B6 코인 투입');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'ncp-note',
      '90초 라운드 · 코인 탱크는 자동 충전 · 한 판 최대 ' + MAX_COINS + '코인'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* 결과 화면 */
    var overVeil = el('div', 'ncp-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'ncp-card');
    overCard.appendChild(el('div', 'ncp-over-title', 'TIME OVER'));
    overCard.appendChild(el('div', 'ncp-genre', 'NEON COIN PUSHER · ARCADE JACKPOT'));

    var stats = el('div', 'ncp-stats');
    var statRefs = {};
    var statDefs = [
      ['SCORE', 'score'], ['BEST', 'best'], ['COLLECTED', 'collected'],
      ['JACKPOTS', 'jackpots'], ['DROPS', 'drops'], ['COINS', 'coins']
    ];
    for (var si = 0; si < statDefs.length; si++) {
      var st = el('div', 'ncp-stat');
      st.appendChild(el('span', '', statDefs[si][0]));
      var sv = el('strong', '', '0');
      st.appendChild(sv);
      stats.appendChild(st);
      statRefs[statDefs[si][1]] = sv;
    }
    overCard.appendChild(stats);

    var restartBtn = el('button', 'ncp-btn', '\u21BB 다시 도전');
    restartBtn.type = 'button';
    overCard.appendChild(restartBtn);
    var backBtn = el('button', 'ncp-btn2', '\u2190 포털로 돌아가기');
    backBtn.type = 'button';
    overCard.appendChild(backBtn);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* 일시정지 */
    var pauseVeil = el('div', 'ncp-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'ncp-card');
    pauseCard.appendChild(el('div', 'ncp-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'ncp-title', '일시정지'));
    pauseCard.appendChild(el('div', 'ncp-desc', '탭하면 계속됩니다'));
    var resumeBtn = el('button', 'ncp-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 6-2. 상태 ---------------- */
    var started = false;
    var paused = false;
    var gameOver = false;
    var t = 0;

    var score = 0;
    var best = 0;
    try {
      if (typeof A.getBest === 'function') {
        best = Number(A.getBest()) || 0;
      } else if (typeof A.best === 'number' && isFinite(A.best)) {
        best = A.best;
      }
    } catch (e) {
      best = 0;
    }

    var coinsEarned = 0;
    var timeLeft = ROUND_TIME;
    var tank = TANK_START;
    var tankT = 0;
    var auto = false;
    var drops = 0;
    var collected = 0;
    var jackpots = 0;
    var comboCount = 0;

    var gauge = 0;
    var feverT = 0;
    var feverShower = 0;
    var feverShowerT = 0;

    var bumpCd = 0;
    var bumpShake = 0;

    var aimX = 0;
    var aimDir = 1;
    var holdDrop = false;
    var dropCd = 0;
    var holding = false;

    var pusherPhase = 0;
    var pusherY = PUSH_BASE;
    var prevPusherY = PUSH_BASE;

    var coins = [];          /* 테이블 위 코인 */
    var flying = [];         /* 투입 중(낙하) 코인 */
    var tray = [];           /* 획득 연출 */
    var parts = [];
    var rings = [];
    var texts = [];
    var floaties = [];

    var flash = 0;
    var flashColor = '#ffffff';
    var shakeAmp = 0;
    var shakeX = 0;
    var shakeY = 0;

    var banner = null;
    var rngStars = mulberry32(20261205);
    var stars = [];
    for (var s2 = 0; s2 < 64; s2++) {
      stars.push({
        x: rngStars() * VW,
        y: rngStars() * VH,
        r: 0.5 + rngStars() * 1.5,
        a: 0.08 + rngStars() * 0.4,
        ph: rngStars() * TAU,
        sp: 0.3 + rngStars() * 1.2
      });
    }

    /* ---------------- 6-3. 오디오 ---------------- */
    var audioCtx = null;

    function ensureAudio() {
      if (audioCtx) {
        return audioCtx;
      }
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (Ctor) {
          audioCtx = new Ctor();
        }
      } catch (err) {
        audioCtx = null;
      }
      return audioCtx;
    }

    function soundAllowed() {
      return A.soundOn !== false;
    }

    function blip(freq, dur, type, gain, to, delay) {
      if (!soundAllowed()) {
        return;
      }
      var run = function () {
        var ac = ensureAudio();
        if (!ac) {
          return;
        }
        try {
          var osc = ac.createOscillator();
          var g = ac.createGain();
          osc.type = type || 'sine';
          osc.frequency.setValueAtTime(freq, ac.currentTime);
          if (to) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), ac.currentTime + dur);
          }
          g.gain.setValueAtTime(0.0001, ac.currentTime);
          g.gain.exponentialRampToValueAtTime(gain || 0.06, ac.currentTime + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
          osc.connect(g);
          g.connect(ac.destination);
          osc.start();
          osc.stop(ac.currentTime + dur + 0.04);
        } catch (e) {
          /* 무시 */
        }
      };
      if (delay) {
        window.setTimeout(run, delay);
      } else {
        run();
      }
    }

    function sfxDrop() {
      blip(920, 0.06, 'triangle', 0.035, 620);
      blip(300, 0.08, 'sine', 0.03, 210);
    }

    function sfxClink(v) {
      var base = 640 + Math.random() * 260;
      blip(base, 0.07, 'triangle', 0.03 + (v || 0) * 0.01, base * 0.72);
    }

    function sfxCollect(kind) {
      if (kind === 'gem') {
        blip(1046, 0.16, 'triangle', 0.07);
        blip(1568, 0.2, 'sine', 0.05, null, 60);
      } else if (kind === 'gold') {
        blip(784, 0.14, 'triangle', 0.06);
        blip(1174, 0.16, 'sine', 0.04, null, 50);
      } else {
        blip(660, 0.1, 'triangle', 0.045, 880);
      }
    }

    function sfxJackpot() {
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568];
      for (var i = 0; i < notes.length; i++) {
        blip(notes[i], 0.24, 'square', 0.028, null, i * 74);
      }
    }

    function sfxBump() {
      blip(90, 0.28, 'sawtooth', 0.06, 48);
      blip(180, 0.12, 'sine', 0.04);
    }

    function sfxOver() {
      var notes = [392, 329.6, 261.6, 196];
      for (var i = 0; i < notes.length; i++) {
        blip(notes[i], 0.3, 'triangle', 0.05, null, i * 118);
      }
    }

    /* ---------------- 6-4. 연출 헬퍼 ---------------- */
    function addParts(x, y, color, count, power, size) {
      for (var i = 0; i < count; i++) {
        var a = rand(0, TAU);
        var sp = rand(power * 0.25, power);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - power * 0.14,
          life: rand(0.3, 0.8), max: 0.8,
          r: rand(1.2, size || 4),
          c: color
        });
      }
    }

    function addRing(x, y, r0, r1, color, dur) {
      rings.push({ x: x, y: y, r0: r0, r1: r1, life: dur || 0.5, max: dur || 0.5, c: color });
    }

    function addText(x, y, text, color, size, life) {
      texts.push({
        x: x, y: y, text: text, c: color, size: size || 18,
        life: life || 0.9, max: life || 0.9, vy: -58
      });
    }

    function showBanner(text, sub, color, life) {
      banner = { text: text, sub: sub || '', c: color || C.gold, life: life || 1.3, max: life || 1.3 };
    }

    function kick(amp, color) {
      shakeAmp = Math.max(shakeAmp, amp || 6);
      flash = 0.3;
      flashColor = color || '#ffffff';
    }

    /* ---------------- 6-5. 코인 생성 · 물리 ---------------- */
    function spawnCoin(x, y, kind, vy) {
      if (coins.length >= MAX_ON_TABLE) {
        return null;
      }
      var def = KINDS[kind] || KINDS.coin;
      var c = {
        x: clamp(x, -WALL + def.r, WALL - def.r),
        y: y,
        vx: rand(-8, 8),
        vy: vy === undefined ? 30 : vy,
        r: def.r,
        kind: kind,
        rot: rand(0, TAU),
        spin: rand(-2.4, 2.4),
        lit: 0
      };
      coins.push(c);
      return c;
    }

    function seedTable() {
      coins.length = 0;
      var rowsN = 7;
      for (var r = 0; r < rowsN; r++) {
        var y = 254 + r * 31;
        var n = 11;
        for (var i = 0; i < n; i++) {
          var x = -198 + 396 * (i / (n - 1));
          var kind = 'coin';
          var roll = Math.random();
          if (roll > 0.94) {
            kind = 'gem';
          } else if (roll > 0.86) {
            kind = 'gold';
          } else if (roll > 0.74) {
            kind = 'chip';
          } else if (roll > 0.7) {
            kind = 'capsule';
          }
          spawnCoin(x + rand(-3, 3), y + rand(-4, 4), kind, 0);
        }
      }
    }

    function dropCoin(x, kind) {
      if (tank < 1) {
        return false;
      }
      tank -= 1;
      drops += 1;
      var k = kind || 'coin';
      flying.push({
        x: clamp(x, -170, 170),
        y: 24,
        vy: 55,
        r: KINDS[k].r,
        kind: k,
        rot: rand(0, TAU),
        spin: rand(-4, 4)
      });
      sfxDrop();
      return true;
    }

    function resolveCollisions() {
      var i, j;
      /* y 순으로 정렬해 인접 밴드만 검사 (O(n²) → O(n·k)) */
      coins.sort(function (a, b) { return a.y - b.y; });
      var n = coins.length;
      for (i = 0; i < n; i++) {
        var a = coins[i];
        var band = a.y + a.r + 22;
        for (j = i + 1; j < n; j++) {
          var b = coins[j];
          if (b.y - b.r > band) {
            break;
          }
          var dx = b.x - a.x;
          var dy = b.y - a.y;
          var rr = a.r + b.r;
          if (dx > rr || dx < -rr || dy > rr || dy < -rr) {
            continue;
          }
          var d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 < 0.0001) {
            continue;
          }
          var d = Math.sqrt(d2);
          var nx = dx / d;
          var ny = dy / d;
          var overlap = rr - d;
          var ma = a.r * a.r;
          var mb = b.r * b.r;
          var mt = ma + mb;
          a.x -= nx * overlap * (mb / mt);
          a.y -= ny * overlap * (mb / mt);
          b.x += nx * overlap * (ma / mt);
          b.y += ny * overlap * (ma / mt);

          var rvx = b.vx - a.vx;
          var rvy = b.vy - a.vy;
          var vn = rvx * nx + rvy * ny;
          if (vn > 0) {
            continue;
          }
          var e = 0.1;
          var imp = -(1 + e) * vn / (1 / ma + 1 / mb);
          a.vx -= imp * nx / ma;
          a.vy -= imp * ny / ma;
          b.vx += imp * nx / mb;
          b.vy += imp * ny / mb;
          if (Math.abs(vn) > 18) {
            a.lit = Math.max(a.lit, 0.3);
            b.lit = Math.max(b.lit, 0.3);
            if (Math.random() < 0.08) {
              sfxClink(Math.min(1, Math.abs(vn) / 120));
            }
          }
        }
      }
    }
    function pushByPlate(dt, plateVel) {
      for (var i = 0; i < coins.length; i++) {
        var c = coins[i];
        if (c.y - c.r * 0.55 < pusherY) {
          c.y = pusherY + c.r * 0.55;
          if (plateVel > 0) {
            c.vy = Math.max(c.vy, plateVel * 0.9 + 6);
          } else {
            c.vy = Math.max(c.vy, 0);
          }
        } else if (plateVel > 4 && c.y < pusherY + PRESSURE_DEPTH) {
          /* 압력 전달 : 푸셔가 밀어붙일 때 코인 더미 전체가 앞으로 흐른다 */
          var w = 1 - (c.y - pusherY) / PRESSURE_DEPTH;
          c.vy += plateVel * 1.8 * w * w * dt;
        }
        /* 앞쪽 사이드 거터 */
        if (c.y > GUTTER_Y && Math.abs(c.x) > GUTTER_X && feverT <= 0) {
          c.fall = true;
        }
        /* 뒤/옆 벽 (앞쪽은 열려 있음) */
        if (c.y < GUTTER_Y) {
          if (c.x < -WALL + c.r) {
            c.x = -WALL + c.r;
            c.vx = Math.abs(c.vx) * 0.25 + 4;
          } else if (c.x > WALL - c.r) {
            c.x = WALL - c.r;
            c.vx = -Math.abs(c.vx) * 0.25 - 4;
          }
        } else {
          if (c.x < -WALL + c.r) {
            c.x = -WALL + c.r;
            c.vx = Math.abs(c.vx) * 0.2;
          } else if (c.x > WALL - c.r) {
            c.x = WALL - c.r;
            c.vx = -Math.abs(c.vx) * 0.2;
          }
        }
        if (c.y < c.r) {
          c.y = c.r;
          c.vy = Math.max(c.vy, 0);
        }
      }
    }

    function collectCoin(c) {
      var def = KINDS[c.kind] || KINDS.coin;
      var mult = feverT > 0 ? 1.5 : 1;
      var gain = Math.round(def.score * mult);
      score += gain;
      collected += 1;
      comboCount += 1;

      var p = project(c.x, TABLE_D - 4);
      addText(p.x, p.y - 18, '+' + gain, c.kind === 'gem' ? C.pink : (c.kind === 'gold' ? C.gold : C.lime), c.kind === 'gem' ? 22 : 17, 1);
      addParts(p.x, p.y, KINDS[c.kind].c2, c.kind === 'gem' ? 22 : 10, 260, 4.4);
      addRing(p.x, p.y, 6, 34, KINDS[c.kind].c2, 0.45);
      sfxCollect(c.kind);
      tray.push({ kind: c.kind, t: 0, x: rand(-40, 40) });

      /* 게이지 */
      if (feverT <= 0) {
        gauge = Math.min(FEVER_GAUGE, gauge + 5 + def.score / 12);
        if (gauge >= FEVER_GAUGE) {
          startFever();
        }
      }
      if (c.kind === 'gem' || c.kind === 'gold') {
        timeLeft = Math.min(ROUND_TIME, timeLeft + 1.5);
      }
      if (c.kind === 'capsule') {
        /* 미스터리 : 즉시 보너스 코인 샤워 */
        for (var i = 0; i < 4; i++) {
          var ang = rand(-1, 1);
          flying.push({
            x: c.x + ang * 30, y: 30, vy: 30, r: KINDS.coin.r,
            kind: 'coin', rot: rand(0, TAU), spin: rand(-4, 4)
          });
        }
        showBanner('MYSTERY', '보너스 코인 4개', C.violet, 1);
      }
    }

    function startFever() {
      feverT = FEVER_TIME;
      jackpots += 1;
      gauge = 0;
      feverShower = 15;
      feverShowerT = 0.35;
      showBanner('JACKPOT FEVER', '사이드 가드 상승 · 코인 샤워 10초', C.gold, 1.8);
      sfxJackpot();
      kick(14, C.gold);
      for (var i = 0; i < 26; i++) {
        var p = project(rand(-150, 150), rand(0, 120));
        toParts(p.x, p.y);
      }
    }

    function toParts(x, y) {
      addParts(x, y, pick([C.gold, C.pink, C.cyan]), 3, 220, 4);
    }

    function stepPhysics(dt) {
      var i, c;

      /* 투입 중 코인 → 테이블 */
      for (i = flying.length - 1; i >= 0; i--) {
        var f = flying[i];
        f.y += f.vy * dt * 1.9;
        f.vy += 320 * dt;
        f.rot += f.spin * dt * 0.4;
        if (f.y >= DROP_Y) {
          spawnCoin(f.x, DROP_Y + 4, f.kind, 40);
          flying.splice(i, 1);
          var p0 = project(f.x, DROP_Y + 4);
          addRing(p0.x, p0.y, 4, 20, C.gold, 0.3);
        }
      }

      /* 푸셔 */
      prevPusherY = pusherY;
      pusherPhase += dt * PUSH_SPEED;
      pusherY = PUSH_BASE + PUSH_AMP * Math.sin(pusherPhase);

      var plateVel = (pusherY - prevPusherY) / Math.max(dt, 0.0001);
      var sub = 2;
      var sdt = dt / sub;
      for (var s = 0; s < sub; s++) {
        for (i = 0; i < coins.length; i++) {
          c = coins[i];
          c.vx *= (1 - 1.0 * sdt);
          c.vy *= (1 - 1.0 * sdt);
          c.x += c.vx * sdt;
          c.y += c.vy * sdt;
          c.rot += c.spin * sdt * 0.25;
          if (c.lit > 0) {
            c.lit -= sdt * 2.4;
          }
        }
        resolveCollisions();
        pushByPlate(sdt, plateVel);
      }

      /* 획득 · 거터 처리 */
      for (i = coins.length - 1; i >= 0; i--) {
        c = coins[i];
        if (c.fall) {
          c.fallT = (c.fallT || 0) + dt;
          if (c.fallT > 0.28) {
            var p = project(c.x, c.y);
            addParts(p.x, p.y, '#5a6a86', 4, 90, 3);
            coins.splice(i, 1);
          }
          continue;
        }
        if (c.y >= TABLE_D - 4) {
          collectCoin(c);
          coins.splice(i, 1);
        }
      }

      /* 탱크 충전 */
      tankT += dt;
      while (tankT >= TANK_RATE) {
        tankT -= TANK_RATE;
        if (tank < TANK_MAX) {
          tank += 1;
        }
      }

      /* 푸셔 소리 */
      if (Math.abs(pusherY - prevPusherY) > 0.6 && Math.random() < 0.02) {
        blip(58 + Math.random() * 10, 0.14, 'sine', 0.012);
      }
    }

    /* ---------------- 6-6. 입력 ---------------- */
    function toVirtual(ev) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return null;
      }
      return {
        x: (ev.clientX - rect.left) / rect.width * VW,
        y: (ev.clientY - rect.top) / rect.height * VH
      };
    }

    function inRect(p, r) {
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }

    function aimFromScreen(vx) {
      var k = perspK(46 / TABLE_D);
      return clamp((vx - VW * 0.5) / k, -160, 160);
    }

    function onPointerDown(ev) {
      if (!started || paused || gameOver) {
        return;
      }
      if (ev.preventDefault) {
        ev.preventDefault();
      }
      var p = toVirtual(ev);
      if (!p) {
        return;
      }
      if (inRect(p, BTN_AUTO)) {
        auto = !auto;
        blip(auto ? 780 : 420, 0.1, 'triangle', 0.05);
        showBanner(auto ? 'AUTO DROP ON' : 'AUTO DROP OFF', auto ? '자동으로 코인을 투입합니다' : '직접 조준해서 투입하세요', auto ? C.lime : C.cyan, 0.9);
        return;
      }
      if (inRect(p, BTN_BUMP)) {
        useBump();
        return;
      }
      if (p.y > FIELD_TOP - 40 && p.y < FIELD_BOTTOM + 30) {
        aimX = aimFromScreen(p.x);
        holding = true;
        dropCd = 0;
        if (tank >= 1) {
          dropCoin(aimX);
          dropCd = DROP_COOLDOWN;
        }
      }
    }

    function onPointerMove(ev) {
      if (!started || paused || gameOver) {
        return;
      }
      if (!holding) {
        return;
      }
      var p = toVirtual(ev);
      if (!p) {
        return;
      }
      aimX = aimFromScreen(p.x);
    }

    function onPointerUp() {
      holding = false;
    }

    function useBump() {
      if (bumpCd > 0) {
        blip(200, 0.1, 'square', 0.03, 140);
        return;
      }
      bumpCd = BUMP_COOLDOWN;
      bumpShake = 1;
      sfxBump();
      kick(9, C.violet);
      for (var i = 0; i < coins.length; i++) {
        var c = coins[i];
        c.vx += rand(-120, 120);
        c.vy += rand(-40, 90);
        c.spin += rand(-4, 4);
      }
      showBanner('BUMP', '테이블 흔들기', C.violet, 0.85);
    }

    function onKeyDown(ev) {
      if (!started || gameOver || paused) {
        return;
      }
      var ae = document.activeElement;
      if (ae) {
        var tag = (ae.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable) {
          return;
        }
      }
      var k = ev.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight') {
        if (ev.preventDefault) {
          ev.preventDefault();
        }
        aimX = clamp(aimX + (k === 'ArrowLeft' ? -16 : 16), -160, 160);
        return;
      }
      if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        if (ev.preventDefault) {
          ev.preventDefault();
        }
        if (tank >= 1) {
          dropCoin(aimX);
        }
        return;
      }
      if (k === 'a' || k === 'A') {
        auto = !auto;
        blip(auto ? 780 : 420, 0.1, 'triangle', 0.05);
        return;
      }
      if (k === 'b' || k === 'B') {
        useBump();
      }
    }

    /* ---------------- 6-7. 시작 · 종료 ---------------- */
    function resetRun() {
      score = 0;
      coinsEarned = 0;
      timeLeft = ROUND_TIME;
      tank = TANK_START;
      tankT = 0;
      drops = 0;
      collected = 0;
      jackpots = 0;
      comboCount = 0;
      gauge = 0;
      feverT = 0;
      feverShower = 0;
      bumpCd = 0;
      bumpShake = 0;
      aimX = 0;
      holdDrop = false;
      dropCd = 0;
      holding = false;
      auto = false;
      gameOver = false;
      pusherPhase = 0;
      pusherY = PUSH_BASE;
      coins.length = 0;
      flying.length = 0;
      tray.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      floaties.length = 0;
      banner = null;
      seedTable();
      started = true;
      overVeil.hidden = true;
      startVeil.hidden = true;
      pauseVeil.hidden = true;
      showBanner('ARCADE START', '90초 · 코인을 밀어내세요', C.gold, 1.2);
    }

    function finishRun() {
      if (gameOver) {
        return;
      }
      gameOver = true;
      var gain = Math.min(MAX_COINS - coinsEarned, Math.floor(score / 200));
      if (gain > 0) {
        coinsEarned += gain;
        try {
          if (typeof A.addCoins === 'function') {
            A.addCoins(gain, '코인 푸셔');
          }
        } catch (e) {
          /* 무시 */
        }
      }
      var newBest = false;
      if (score > best) {
        best = score;
        newBest = true;
        try {
          if (typeof A.setBest === 'function') {
            A.setBest(score);
          }
        } catch (e) {
          /* 무시 */
        }
      }
      if (statRefs.score) { statRefs.score.textContent = num(score) + (newBest ? ' \u2605' : ''); }
      if (statRefs.best) { statRefs.best.textContent = num(best); }
      if (statRefs.collected) { statRefs.collected.textContent = num(collected); }
      if (statRefs.jackpots) { statRefs.jackpots.textContent = num(jackpots); }
      if (statRefs.drops) { statRefs.drops.textContent = num(drops); }
      if (statRefs.coins) { statRefs.coins.textContent = '+' + coinsEarned; }
      overVeil.hidden = false;
      sfxOver();
      kick(8, C.red);
    }

    function setPaused(v) {
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (!paused) {
        lastTs = 0;
      }
    }

    /* ---------------- 6-8. 업데이트 ---------------- */
    function updateFx(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= (1 - 2.4 * dt);
        p.vy = p.vy * (1 - 2.4 * dt) + 160 * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        rings[i].life -= dt;
        if (rings[i].life <= 0) {
          rings.splice(i, 1);
        }
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.life -= dt;
        if (tx.life <= 0) {
          texts.splice(i, 1);
          continue;
        }
        tx.y += tx.vy * dt;
        tx.vy *= (1 - 1.8 * dt);
      }
      for (i = tray.length - 1; i >= 0; i--) {
        tray[i].t += dt;
        if (tray[i].t > 1.1) {
          tray.splice(i, 1);
        }
      }
      if (banner) {
        banner.life -= dt;
        if (banner.life <= 0) {
          banner = null;
        }
      }
      if (bumpShake > 0) {
        bumpShake = Math.max(0, bumpShake - dt * 1.8);
      }
      if (shakeAmp > 0) {
        shakeAmp = Math.max(0, shakeAmp - dt * 34);
        shakeX = rand(-shakeAmp, shakeAmp);
        shakeY = rand(-shakeAmp, shakeAmp);
      } else {
        shakeX = 0;
        shakeY = 0;
      }
      if (flash > 0) {
        flash = Math.max(0, flash - dt * 2.4);
      }
    }

    function update(dt) {
      t += dt;

      if (!started || gameOver) {
        updateFx(dt);
        return;
      }
      if (paused) {
        return;
      }

      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        finishRun();
        updateFx(dt);
        return;
      }

      if (bumpCd > 0) {
        bumpCd = Math.max(0, bumpCd - dt);
      }

      /* 자동 조준 */
      if (auto) {
        aimX += aimDir * dt * 105;
        if (aimX > 150) {
          aimX = 150;
          aimDir = -1;
        } else if (aimX < -150) {
          aimX = -150;
          aimDir = 1;
        }
      }

      /* FEVER */
      if (feverT > 0) {
        feverT -= dt;
        if (feverShower > 0) {
          feverShowerT -= dt;
          if (feverShowerT <= 0) {
            feverShowerT = 0.14;
            feverShower -= 1;
            var kind = (feverShower === 14 || feverShower === 7) ? 'gem' : 'coin';
            flying.push({
              x: rand(-150, 150), y: 20, vy: 30,
              r: KINDS[kind].r, kind: kind, rot: rand(0, TAU), spin: rand(-4, 4)
            });
          }
        }
        if (feverT <= 0) {
          feverT = 0;
          showBanner('FEVER END', '', C.violet, 0.8);
        }
      }

      /* 투입 쿨다운 · HOLD 연사 */
      if (dropCd > 0) {
        dropCd -= dt;
      }
      if ((holding || auto) && dropCd <= 0 && tank >= 1) {
        dropCoin(aimX);
        dropCd = auto ? 0.42 : DROP_COOLDOWN;
      }

      stepPhysics(dt);
      updateFx(dt);
    }

    /* ---------------- 6-9. 렌더 ---------------- */
    function drawBackdrop() {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#0b0d22');
      g.addColorStop(0.45, '#070718');
      g.addColorStop(1, '#04030c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      var top = ctx.createRadialGradient(VW * 0.5, 60, 30, VW * 0.5, 60, 380);
      top.addColorStop(0, 'rgba(255,79,216,0.16)');
      top.addColorStop(1, 'rgba(255,79,216,0)');
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, VW, 380);
    }

    function drawStars() {
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var a = s.a * (0.55 + 0.45 * Math.sin(t * s.sp * 2 + s.ph));
        ctx.fillStyle = 'rgba(200,225,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
    }

    function drawMachineHeader() {
      /* 머신 상단 프레임 */
      roundRectPath(ctx, 8, 98, VW - 16, FIELD_TOP - 106, 18);
      var g = ctx.createLinearGradient(0, 98, 0, FIELD_TOP - 8);
      g.addColorStop(0, 'rgba(30,18,54,0.9)');
      g.addColorStop(1, 'rgba(10,8,26,0.9)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.8) : 'rgba(255,79,216,0.4)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 13px ' + FONT;
      ctx.fillStyle = '#ffb3e3';
      ctx.fillText('ARCADE JACKPOT', VW * 0.5, 118);
    }

    function drawDropper() {
      /* 드로퍼 레일 */
      var railY = 148;
      ctx.strokeStyle = 'rgba(56,242,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(52, railY);
      ctx.lineTo(VW - 52, railY);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56,242,255,0.16)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(52, railY);
      ctx.lineTo(VW - 52, railY);
      ctx.stroke();

      /* 드로퍼 본체 */
      var dx = VW * 0.5 + aimX * perspK(46 / TABLE_D);
      ctx.save();
      roundRectPath(ctx, dx - 26, railY - 16, 52, 30, 10);
      var dg = ctx.createLinearGradient(0, railY - 16, 0, railY + 14);
      dg.addColorStop(0, '#3d6ea8');
      dg.addColorStop(1, '#152238');
      ctx.fillStyle = dg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      /* 드로퍼 안 코인 */
      drawCoinShape(ctx, dx, railY - 1, 11, feverT > 0 ? 'gold' : 'coin', t * 1.4, { squash: 0.92, noShadow: true });

      /* 조준 점선 */
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.6) : 'rgba(56,242,255,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(dx, railY + 16);
      ctx.lineTo(dx, FIELD_TOP + 26);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      /* 착지 링 */
      var land = project(aimX, 46);
      ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.9) : rgba(C.cyan, 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(land.x, land.y, 20, 9, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.35) : rgba(C.cyan, 0.3);
      ctx.beginPath();
      ctx.ellipse(land.x, land.y, 13 + 3 * Math.sin(t * 6), 5.5 + 1.5 * Math.sin(t * 6), 0, 0, TAU);
      ctx.stroke();
    }

    function tablePoly() {
      var bl = project(-WALL, 0);
      var br = project(WALL, 0);
      var fr = project(WALL, TABLE_D);
      var fl = project(-WALL, TABLE_D);
      return [bl, br, fr, fl];
    }

    function drawTable() {
      var poly = tablePoly();

      /* 받침 */
      ctx.beginPath();
      ctx.moveTo(poly[0].x - 10, poly[0].y);
      ctx.lineTo(poly[1].x + 10, poly[1].y);
      ctx.lineTo(poly[2].x + 10, poly[2].y + 26);
      ctx.lineTo(poly[3].x - 10, poly[3].y + 26);
      ctx.closePath();
      ctx.fillStyle = 'rgba(10,14,30,0.9)';
      ctx.fill();

      /* 표면 */
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      ctx.lineTo(poly[1].x, poly[1].y);
      ctx.lineTo(poly[2].x, poly[2].y);
      ctx.lineTo(poly[3].x, poly[3].y);
      ctx.closePath();
      var g = ctx.createLinearGradient(0, FIELD_TOP, 0, FIELD_BOTTOM);
      g.addColorStop(0, 'rgba(26,40,80,0.95)');
      g.addColorStop(0.55, 'rgba(14,22,48,0.96)');
      g.addColorStop(1, 'rgba(8,12,28,0.98)');
      ctx.fillStyle = g;
      ctx.fill();

      /* 원근 그리드 */
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(56,242,255,0.09)';
      ctx.lineWidth = 1;
      for (var i = -5; i <= 5; i++) {
        var a = project(i * 42, 0);
        var b = project(i * 42, TABLE_D);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      for (var d = 1; d <= 9; d++) {
        var y = TABLE_D * (d / 10);
        var l = project(-WALL, y);
        var r = project(WALL, y);
        ctx.beginPath();
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();
      }
      ctx.restore();

      /* 중앙 로고 */
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 40px ' + FONT;
      ctx.fillStyle = '#7fe8ff';
      ctx.fillText('JACKPOT', VW * 0.5, project(0, 330).y);
      ctx.restore();

      /* 사이드 레일 */
      ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.85) : 'rgba(255,79,216,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      ctx.lineTo(poly[3].x, poly[3].y);
      ctx.moveTo(poly[1].x, poly[1].y);
      ctx.lineTo(poly[2].x, poly[2].y);
      ctx.stroke();

      /* 뒤쪽 벽 */
      var bk = project(-WALL, 0);
      var bkR = project(WALL, 0);
      ctx.strokeStyle = 'rgba(56,242,255,0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(bk.x, bk.y);
      ctx.lineTo(bkR.x, bk.y);
      ctx.stroke();

      /* 앞쪽 드롭 립 */
      var fl = project(-WALL, TABLE_D);
      var fr = project(WALL, TABLE_D);
      var lip = ctx.createLinearGradient(0, fl.y, 0, fl.y + 20);
      lip.addColorStop(0, rgba(C.gold, 0.95));
      lip.addColorStop(0.4, rgba('#fff3b0', 0.55));
      lip.addColorStop(1, rgba(C.gold, 0.08));
      ctx.fillStyle = lip;
      ctx.fillRect(fl.x, fl.y, fr.x - fl.x, 18);
      ctx.strokeStyle = rgba('#fff6c9', 0.95);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fl.x, fl.y);
      ctx.lineTo(fr.x, fl.y);
      ctx.stroke();

      /* 립 아래 네온 라인 */
      ctx.strokeStyle = rgba(C.gold, 0.35);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fl.x + 10, fl.y + 20);
      ctx.lineTo(fr.x - 10, fl.y + 20);
      ctx.stroke();
    }

    function drawGutters() {
      var y0 = GUTTER_Y;
      var y1 = TABLE_D;
      var sides = [-1, 1];
      for (var s = 0; s < 2; s++) {
        var side = sides[s];
        var a = project(side * GUTTER_X, y0);
        var b = project(side * WALL, y0);
        var c = project(side * (WALL + 6), y1);
        var d = project(side * (GUTTER_X - 6), y1);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        var g = ctx.createLinearGradient(0, a.y, 0, c.y);
        g.addColorStop(0, 'rgba(4,4,10,0.55)');
        g.addColorStop(1, 'rgba(2,2,6,0.92)');
        ctx.fillStyle = g;
        ctx.fill();

        ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.9) : rgba(C.pink, 0.55);
        ctx.lineWidth = feverT > 0 ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();

      }
    }

    /* FEVER 사이드 가드 벽 (동적) */
    function drawGuards() {
      if (feverT <= 0) {
        return;
      }
      var y0 = GUTTER_Y;
      var y1 = TABLE_D;
      var sides = [-1, 1];
      for (var s = 0; s < 2; s++) {
        var side = sides[s];
        var a = project(side * GUTTER_X, y0);
        var d = project(side * (GUTTER_X - 6), y1);
        var gh = ctx.createLinearGradient(0, a.y, 0, d.y);
        gh.addColorStop(0, rgba(C.gold, 0.1));
        gh.addColorStop(0.5, rgba(C.gold, 0.42));
        gh.addColorStop(1, rgba(C.gold, 0.16));
        ctx.fillStyle = gh;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x + side * 9, a.y);
        ctx.lineTo(d.x + side * 9, d.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = rgba(C.gold, 0.85);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x + side * 9, a.y);
        ctx.lineTo(d.x + side * 9, d.y);
        ctx.stroke();
      }
    }

    function drawPusher() {
      var frontY = pusherY;
      var l = project(-WALL, 0);
      var r = project(WALL, 0);
      var fl = project(-WALL, frontY);
      var fr = project(WALL, frontY);

      /* 상판 */
      ctx.beginPath();
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(r.x, r.y);
      ctx.lineTo(fr.x, fr.y);
      ctx.lineTo(fl.x, fl.y);
      ctx.closePath();
      var g = ctx.createLinearGradient(0, l.y, 0, fl.y);
      g.addColorStop(0, 'rgba(20,32,64,0.96)');
      g.addColorStop(0.5, 'rgba(30,48,92,0.94)');
      g.addColorStop(1, 'rgba(16,26,52,0.96)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(140,200,255,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();

      /* 전진 방향 셰브런 */
      ctx.save();
      var ch = project(0, frontY * 0.62);
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = feverT > 0 ? C.gold : '#8fd8ff';
      ctx.lineWidth = 3;
      for (var cv = 0; cv < 3; cv++) {
        var cy2 = ch.y + cv * 12;
        var hw = 26 - cv * 5;
        ctx.beginPath();
        ctx.moveTo(ch.x - hw, cy2 - 8);
        ctx.lineTo(ch.x, cy2 + 2);
        ctx.lineTo(ch.x + hw, cy2 - 8);
        ctx.stroke();
      }
      ctx.restore();

      /* 전면 페이스 */
      var fh = 16;
      ctx.beginPath();
      ctx.moveTo(fl.x, fl.y);
      ctx.lineTo(fr.x, fr.y);
      ctx.lineTo(fr.x, fr.y + fh);
      ctx.lineTo(fl.x, fl.y + fh);
      ctx.closePath();
      var fg = ctx.createLinearGradient(0, fl.y, 0, fl.y + fh);
      fg.addColorStop(0, '#5a8fd8');
      fg.addColorStop(1, '#16233c');
      ctx.fillStyle = fg;
      ctx.fill();

      /* 네온 앞날 */
      ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.95) : rgba(C.cyan, 0.9);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(fl.x, fl.y);
      ctx.lineTo(fr.x, fr.y);
      ctx.stroke();

      /* 표면 무늬 (리지) */
      for (var i = 1; i < 8; i++) {
        var yy = lerp(0, frontY, i / 8);
        var a = project(-WALL, yy);
        var b = project(WALL, yy);
        ctx.strokeStyle = i === 7 ? 'rgba(150,210,255,0.32)' : 'rgba(120,180,255,0.12)';
        ctx.lineWidth = i === 7 ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      /* 상판 라벨 */
      var mid = project(0, frontY * 0.5);
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 15px ' + FONT;
      ctx.fillStyle = feverT > 0 ? C.gold : '#9fd8ff';
      ctx.fillText('N E O N   P U S H E R', mid.x, mid.y);
      ctx.restore();

      /* 앞 모서리 볼트 */
      var bl = project(-WALL + 10, frontY);
      var brr = project(WALL - 10, frontY);
      ctx.fillStyle = 'rgba(190,230,255,0.85)';
      ctx.beginPath();
      ctx.arc(bl.x, bl.y + 6, 3, 0, TAU);
      ctx.arc(brr.x, brr.y + 6, 3, 0, TAU);
      ctx.fill();
    }

    function drawCoinsOnTable() {
      var i;
      var behind = [];
      var front = [];
      for (i = 0; i < coins.length; i++) {
        if (coins[i].y < pusherY) {
          behind.push(coins[i]);
        } else {
          front.push(coins[i]);
        }
      }
      behind.sort(function (a, b) { return a.y - b.y; });
      front.sort(function (a, b) { return a.y - b.y; });

      for (i = 0; i < behind.length; i++) {
        drawOneCoin(behind[i], 0.5);
      }
      drawPusher();
      for (i = 0; i < front.length; i++) {
        drawOneCoin(front[i], 1);
      }
    }

    function drawOneCoin(c, alpha) {
      var p = project(c.x, c.y);
      var rr = c.r * p.k;
      var a = alpha;
      if (c.fall) {
        a *= Math.max(0, 1 - (c.fallT || 0) / 0.28);
      }
      if (a <= 0.02) {
        return;
      }
      ctx.save();
      ctx.globalAlpha = a;
      /* 바닥 그림자 */
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + rr * 0.16, rr * 0.98, rr * 0.55, 0, 0, TAU);
      ctx.fill();
      blitCoin(ctx, p.x, p.y, rr, c.kind, c.rot);
      ctx.restore();
      if (c.lit > 0) {
        ctx.strokeStyle = rgba('#ffffff', c.lit * 0.9);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr * 1.06, 0, TAU);
        ctx.stroke();
      }
    }

    function drawFlying() {
      for (var i = 0; i < flying.length; i++) {
        var f = flying[i];
        var p = project(f.x, Math.max(0, f.y));
        var k = perspK(clamp(f.y / TABLE_D, 0, 1));
        var yy = p.y - (40 - Math.min(40, f.y)) * 0.7;
        blitCoin(ctx, p.x, yy, f.r * k, f.kind, f.rot);
      }
    }

    function drawTray() {
      var y = FIELD_BOTTOM + 12;
      roundRectPath(ctx, 40, y, VW - 80, 34, 14);
      var g = ctx.createLinearGradient(0, y, 0, y + 34);
      g.addColorStop(0, 'rgba(40,28,20,0.9)');
      g.addColorStop(1, 'rgba(12,8,16,0.95)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,63,0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 11px ' + FONT;
      ctx.fillStyle = 'rgba(255,230,160,0.55)';
      ctx.fillText('DROP ZONE', VW * 0.5, y + 17);

      for (var i = 0; i < tray.length; i++) {
        var it = tray[i];
        var k = it.t / 1.1;
        var yy = y + 6 + k * 14;
        var a = 1 - k;
        drawCoinShape(ctx, VW * 0.5 + it.x * 0.2, yy, 10 * (1 - k * 0.4), it.kind, it.t * 3, { alpha: a, squash: 0.8, noShadow: true });
      }
    }

    function drawHud() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(18,10,34,0.96)');
      g.addColorStop(1, 'rgba(5,5,16,0.5)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);

      ctx.strokeStyle = 'rgba(255,79,216,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, HUD_H - 1);
      ctx.lineTo(VW - 12, HUD_H - 1);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#e8a6cf';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', 16, 22);
      ctx.fillStyle = '#eaf7ff';
      ctx.font = '900 26px ' + FONT;
      ctx.fillText(num(score), 16, 50);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#e8a6cf';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('BEST', VW - 16, 22);
      ctx.fillStyle = '#ffd23f';
      ctx.font = '800 20px ' + FONT;
      ctx.fillText(num(Math.max(best, score)), VW - 16, 48);

      ctx.textAlign = 'center';
      ctx.fillStyle = feverT > 0 ? C.gold : '#cfe8f6';
      ctx.font = '900 22px ' + FONT;
      ctx.fillText(fmtTime(timeLeft), VW * 0.5, 34);
      ctx.fillStyle = '#9db0c8';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText(feverT > 0 ? 'JACKPOT FEVER' : 'ROUND 90s', VW * 0.5, 48);

      /* 코인 탱크 */
      var tx = 16;
      var ty = 60;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#cfe8f6';
      ctx.font = '800 10px ' + FONT;
      ctx.fillText('COIN', tx, ty + 9);
      for (var i = 0; i < 12; i++) {
        var filled = tank >= (i + 1) * 2;
        ctx.beginPath();
        ctx.arc(tx + 42 + i * 9, ty + 5.5, 3.3, 0, TAU);
        ctx.fillStyle = filled ? C.gold : 'rgba(140,170,200,0.2)';
        ctx.fill();
      }
      ctx.fillStyle = '#9db0c8';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('×' + tank, tx + 42 + 12 * 9 + 6, ty + 9);

      /* 잭팟 게이지 */
      var gx = VW - 16 - 118;
      var gy = ty + 1;
      roundRectPath(ctx, gx, gy, 118, 10, 5);
      ctx.fillStyle = 'rgba(30,20,40,0.9)';
      ctx.fill();
      var prog = feverT > 0 ? feverT / FEVER_TIME : gauge / FEVER_GAUGE;
      if (prog > 0) {
        roundRectPath(ctx, gx, gy, Math.max(5, 118 * prog), 10, 5);
        var gg = ctx.createLinearGradient(gx, 0, gx + 118, 0);
        gg.addColorStop(0, C.pink);
        gg.addColorStop(1, C.gold);
        ctx.fillStyle = gg;
        ctx.fill();
      }
      roundRectPath(ctx, gx, gy, 118, 10, 5);
      ctx.strokeStyle = 'rgba(255,210,63,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillStyle = feverT > 0 ? C.gold : '#9db0c8';
      ctx.font = '800 9px ' + FONT;
      ctx.fillText(feverT > 0 ? ('FEVER ' + feverT.toFixed(1) + 's') : 'JACKPOT', VW - 16, gy + 22);
    }

    function drawButtons() {
      drawButton(BTN_AUTO, '\u25B6', auto ? 'AUTO DROP' : 'HOLD / TAP', auto ? '자동 투입 켜짐' : '누르고 있으면 연사', auto ? C.lime : C.cyan, true, auto);
      var cd = bumpCd / BUMP_COOLDOWN;
      drawButton(BTN_BUMP, '\uD83D\uDCA5', 'BUMP', bumpCd > 0 ? ('쿨 ' + bumpCd.toFixed(1) + 's') : '테이블 흔들기', C.violet, bumpCd <= 0, false, cd);
    }

    function drawButton(rect, icon, label, sub, color, enabled, active, cd) {
      ctx.save();
      ctx.globalAlpha = enabled ? 1 : 0.55;
      roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 16);
      var g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
      g.addColorStop(0, rgba(color, active ? 0.34 : 0.2));
      g.addColorStop(1, rgba(color, 0.06));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = rgba(color, active ? 0.9 : 0.45);
      ctx.lineWidth = active ? 2 : 1.4;
      ctx.stroke();

      if (cd !== undefined && cd > 0) {
        roundRectPath(ctx, rect.x, rect.y, rect.w * (1 - cd), rect.h, 16);
        ctx.fillStyle = rgba(color, 0.12);
        ctx.fill();
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 20px ' + FONT;
      ctx.fillStyle = color;
      ctx.fillText(icon, rect.x + 14, rect.y + rect.h * 0.5);

      ctx.fillStyle = '#eaf7ff';
      ctx.font = '900 15px ' + FONT;
      ctx.fillText(label, rect.x + 44, rect.y + rect.h * 0.4);
      ctx.fillStyle = rgba(color, 0.85);
      ctx.font = '700 10.5px ' + FONT;
      ctx.fillText(sub, rect.x + 44, rect.y + rect.h * 0.68);
      ctx.restore();
    }

    function drawGaugeBar() {
      var x = 16;
      var y = GAUGE_Y;
      var w = VW - 32;
      var h = 20;
      roundRectPath(ctx, x, y, w, h, 10);
      ctx.fillStyle = 'rgba(22,14,34,0.85)';
      ctx.fill();
      var prog = feverT > 0 ? clamp(feverT / FEVER_TIME, 0, 1) : clamp(gauge / FEVER_GAUGE, 0, 1);
      if (prog > 0) {
        roundRectPath(ctx, x, y, Math.max(7, w * prog), h, 10);
        var g = ctx.createLinearGradient(x, 0, x + w, 0);
        if (feverT > 0) {
          g.addColorStop(0, C.gold);
          g.addColorStop(1, C.pink);
        } else {
          g.addColorStop(0, rgba(C.pink, 0.6));
          g.addColorStop(1, rgba(C.gold, 0.9));
        }
        ctx.fillStyle = g;
        ctx.fill();
      }
      roundRectPath(ctx, x, y, w, h, 10);
      ctx.strokeStyle = 'rgba(255,210,63,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 11px ' + FONT;
      ctx.fillStyle = feverT > 0 ? '#2a1600' : '#e8d1a0';
      ctx.fillText(feverT > 0
        ? ('JACKPOT FEVER · ' + feverT.toFixed(1) + 's · 점수 ×1.5')
        : ('JACKPOT 게이지 ' + Math.round(gauge) + '%'), VW * 0.5, y + h * 0.5 + 0.5);
    }

    function drawFx() {
      var i;
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k = 1 - r.life / r.max;
        ctx.strokeStyle = rgba(r.c, (1 - k) * 0.75);
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, lerp(r.r0, r.r1, k), lerp(r.r0, r.r1, k) * 0.5, 0, 0, TAU);
        ctx.stroke();
      }
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.fillStyle = rgba(p.c, a);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.7), 0, TAU);
        ctx.fill();
      }
      for (i = 0; i < texts.length; i++) {
        var tx = texts[i];
        var ta = clamp(tx.life / tx.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillStyle = tx.c;
        ctx.shadowColor = tx.c;
        ctx.shadowBlur = 12;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }
    }

    function drawBanner() {
      if (!banner) {
        return;
      }
      var k = 1 - banner.life / banner.max;
      var a = banner.life > 0.3 ? 1 : clamp(banner.life / 0.3, 0, 1);
      var cy = 178;
      var scale = 1 + 0.1 * Math.max(0, 1 - k * 7);

      ctx.save();
      ctx.globalAlpha = a;
      var band = ctx.createLinearGradient(0, cy - 26, 0, cy + 26);
      band.addColorStop(0, 'rgba(4,4,14,0)');
      band.addColorStop(0.5, 'rgba(4,4,14,0.78)');
      band.addColorStop(1, 'rgba(4,4,14,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, cy - 26, VW, 52);

      ctx.translate(VW * 0.5, cy);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 30px ' + FONT;
      var g = ctx.createLinearGradient(-140, 0, 140, 0);
      g.addColorStop(0, banner.c);
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, banner.c);
      ctx.fillStyle = g;
      ctx.shadowColor = banner.c;
      ctx.shadowBlur = 22;
      ctx.fillText(banner.text, 0, 0);
      if (banner.sub) {
        ctx.shadowBlur = 8;
        ctx.fillStyle = 'rgba(234,247,255,0.9)';
        ctx.font = '700 12px ' + FONT;
        ctx.fillText(banner.sub, 0, 26);
      }
      ctx.restore();
    }

    function render() {
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      drawBackdrop();

      ctx.save();
      ctx.translate(shakeX, shakeY);
      if (bumpShake > 0) {
        ctx.translate(rand(-2, 2) * bumpShake, rand(-1.5, 1.5) * bumpShake);
      }

      ctx.drawImage(bgLayer, 0, 0, VW, VH);
      drawStars();
      drawGuards();
      drawDropper();
      drawCoinsOnTable();
      drawFlying();
      drawTray();
      drawFx();
      drawHud();
      drawButtons();
      drawGaugeBar();
      drawBanner();

      ctx.restore();

      if (vigLayer.width > 2) {
        ctx.drawImage(vigLayer, 0, 0, VW, VH);
      }
      if (flash > 0) {
        ctx.fillStyle = rgba(flashColor, flash * 0.32);
        ctx.fillRect(0, 0, VW, VH);
      }
    }

    /* 정적 레이어 1회 렌더 */
    function buildLayers() {
      var w = canvas.width;
      var h = canvas.height;
      if (w < 4 || h < 4) {
        return;
      }
      bgLayer.width = w;
      bgLayer.height = h;
      vigLayer.width = w;
      vigLayer.height = h;

      var real = ctx;
      ctx = bgCtx;
      ctx.setTransform(w / VW, 0, 0, h / VH, 0, 0);
      ctx.clearRect(0, 0, VW, VH);
      drawBackdrop();
      drawMachineHeader();
      drawTable();
      drawGutters();
      ctx = real;

      var v = vigLayer.getContext('2d');
      v.setTransform(1, 0, 0, 1, 0, 0);
      v.clearRect(0, 0, w, h);
      v.setTransform(w / VW, 0, 0, h / VH, 0, 0);
      var vg = v.createRadialGradient(VW * 0.5, VH * 0.46, VH * 0.3, VW * 0.5, VH * 0.46, VH * 0.84);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.45)');
      v.fillStyle = vg;
      v.fillRect(0, 0, VW, VH);
    }

    /* ---------------- 6-10. 루프 ---------------- */
    var rafId = 0;
    var lastTs = 0;

    function loop(ts) {
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) {
        lastTs = ts;
      }
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (!isFinite(dt) || dt < 0) {
        dt = 0;
      }
      dt = Math.min(dt, 0.05);
      update(dt);
      render();
    }

    function onVisibility() {
      if (document.hidden) {
        lastTs = 0;
      }
    }

    /* ---------------- 6-11. 수명 ---------------- */
    function destroy() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      startBtn.removeEventListener('click', onStartClick);
      restartBtn.removeEventListener('click', onRestartClick);
      resumeBtn.removeEventListener('click', onResumeClick);
      backBtn.removeEventListener('click', onBackClick);
      pauseVeil.removeEventListener('click', onPauseVeilClick);

      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
      if (host && host.parentNode) {
        host.parentNode.removeChild(host);
      }
      if (audioCtx) {
        try {
          audioCtx.close();
        } catch (e) {
          /* 무시 */
        }
        audioCtx = null;
      }
      coins.length = 0;
      flying.length = 0;
      tray.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
    }

    function resize() {
      var rect = host.getBoundingClientRect();
      var availW = rect.width || VW;
      var availH = rect.height || VH;
      var scale = Math.min(availW / VW, availH / VH);
      var dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      var cssW = Math.max(1, Math.floor(VW * scale));
      var cssH = Math.max(1, Math.floor(VH * scale));
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.floor(cssW * dpr));
      canvas.height = Math.max(1, Math.floor(cssH * dpr));
      buildLayers();
    }

    /* ---------------- 6-12. 핸들러 ---------------- */
    function onStartClick() {
      SFXUnlock();
      resetRun();
    }

    function onRestartClick() {
      SFXUnlock();
      resetRun();
    }

    function onResumeClick() {
      setPaused(false);
    }

    function onBackClick() {
      if (typeof A.back === 'function') {
        A.back();
      } else {
        location.hash = '#/';
      }
    }

    function onPauseVeilClick() {
      setPaused(false);
      var btn = document.getElementById('glStagePauseBtn');
      if (btn) {
        btn.setAttribute('aria-pressed', 'false');
      }
    }

    function SFXUnlock() {
      try {
        var ac = ensureAudio();
        if (ac && ac.state === 'suspended' && ac.resume) {
          ac.resume();
        }
      } catch (e) {
        /* 무시 */
      }
    }

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) {
        setPaused(v);
      });
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);
    startBtn.addEventListener('click', onStartClick);
    restartBtn.addEventListener('click', onRestartClick);
    resumeBtn.addEventListener('click', onResumeClick);
    backBtn.addEventListener('click', onBackClick);
    pauseVeil.addEventListener('click', onPauseVeilClick);

    resize();
    startVeil.hidden = false;
    overVeil.hidden = true;
    pauseVeil.hidden = true;

    /* 시작 화면 뒤 데모 테이블 */
    seedTable();
    pusherY = PUSH_BASE;
    prevPusherY = PUSH_BASE;

    rafId = window.requestAnimationFrame(loop);

    return {
      destroy: destroy,
      pause: function () {
        setPaused(true);
      },
      resume: function () {
        setPaused(false);
        lastTs = 0;
      },
      restart: function () {
        resetRun();
      },
      resize: resize,
      __qa: function () {
        return {
          started: started,
          paused: paused,
          over: gameOver,
          score: score,
          best: best,
          timeLeft: Math.round(timeLeft * 100) / 100,
          tank: tank,
          auto: auto,
          drops: drops,
          collected: collected,
          jackpots: jackpots,
          gauge: Math.round(gauge * 10) / 10,
          fever: Math.round(feverT * 10) / 10,
          bumpCd: Math.round(bumpCd * 10) / 10,
          onTable: coins.length,
          flying: flying.length,
          pusherY: Math.round(pusherY * 10) / 10,
          aimX: Math.round(aimX),
          coins: coinsEarned,
          kinds: (function () {
            var out = {};
            for (var i = 0; i < coins.length; i++) {
              out[coins[i].kind] = (out[coins[i].kind] || 0) + 1;
            }
            return out;
          })(),
          geometry: {
            fieldTop: FIELD_TOP,
            fieldBottom: FIELD_BOTTOM,
            wall: WALL,
            gutterX: GUTTER_X,
            gutterY: GUTTER_Y
          }
        };
      },
      __qaDrop: function (x, kind) {
        aimX = clamp(Number(x) || 0, -160, 160);
        return dropCoin(aimX, kind);
      },
      __qaBump: useBump,
      __qaAuto: function (v) {
        auto = !!v;
      },
      __qaFever: startFever,
      __qaOver: function () {
        timeLeft = 0.05;
      },
      __qaCoins: function () {
        var ys = [];
        for (var i = 0; i < coins.length; i++) {
          ys.push([Math.round(coins[i].x), Math.round(coins[i].y)]);
        }
        ys.sort(function (a, b) { return a[1] - b[1]; });
        return ys;
      },
      __qaSim: function (sec) {
        var n = Math.round(clamp(Number(sec) || 1, 0.1, 30) * 60);
        for (var i = 0; i < n; i++) {
          update(1 / 60);
        }
        return { score: score, collected: collected, onTable: coins.length };
      },
      __qaFill: function (n) {
        tank = clamp(Number(n) || 0, 0, TANK_MAX);
      }
    };
  }

  /* ==========================================================================
   * 7. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'coin-pusher',
    name: '네온 코인 푸셔: 아케이드 잭팟',
    icon: '\uD83E\uDE99',
    genre: '방치',
    desc: '원근감 있는 네온 아케이드 코인 푸셔. 드로퍼에서 코인을 떨어뜨리면 왕복하는 푸셔 선반이 코인·골드바·럭키 다이아·미스터리 캡슐을 드롭존으로 밀어냅니다. 100% 게이지에 JACKPOT FEVER 10초(사이드 가드 + 코인 샤워), AUTO DROP·BUMP 스킬.',
    accents: ['#ffd23f', '#ff4fd8'],
    keywords: '코인 푸셔 동전 밀기 아케이드 잭팟 방치 네온 코인푸셔 코인푸셔머신 카지노 메달',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
