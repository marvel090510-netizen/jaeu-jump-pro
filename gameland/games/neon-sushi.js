/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON SUSHI : 마스터 셰프  (id: neon-sushi)
 * ----------------------------------------------------------------------------
 *  v4.2 신작 2호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  구성        : 2단 네온 레일 위를 흐르는 초밥(연어·참치·계란·새우·우니)을
 *                손님 말풍선 주문에 맞춰 탭/서빙
 *                연속 서빙 콤보 → FEVER RUSH(골든 접시 보너스 · 슬로모션)
 *                VIP 3단 주문 · 실수 시 깔끔한 피드백 · 60fps WebAudio 사운드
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

  var HUD_H = 92;
  var RAIL_Y = [452, 582];
  var RAIL_H = 84;
  var PLATE_W = 74;
  var PLATE_H = 58;
  var SPAWN_X = VW + 60;
  var EXIT_X = -70;
  var CUSTOMER_Y = 214;
  var SLOT_X = [96, 240, 384];

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#38f2ff',
    pink: '#ff4fd8',
    gold: '#ffd23f',
    lime: '#7bf7a8',
    violet: '#b79bff',
    red: '#ff5a7a',
    orange: '#ffa04a',
    white: '#eaf7ff',
    ink: '#05030f'
  };

  /* 초밥 정의 — 토핑 색과 이름으로 구분 */
  var SUSHI = [
    { key: 'salmon', name: '연어', top: '#ff8a4a', top2: '#ffd0a8', nori: '#1d2a1c' },
    { key: 'tuna', name: '참치', top: '#e8364f', top2: '#ff8fa0', nori: '#1d2a1c' },
    { key: 'egg', name: '계란', top: '#ffd23f', top2: '#fff2b0', nori: '#1d2a1c' },
    { key: 'shrimp', name: '새우', top: '#ff9db8', top2: '#fff0f4', nori: '#1d2a1c' },
    { key: 'uni', name: '우니', top: '#e59b2a', top2: '#ffd98a', nori: '#1d2a1c' }
  ];

  var GUEST_SKIN = ['#f7d2b4', '#eec09a', '#d49a6a', '#a86b44', '#fbe3cd', '#c98f63'];
  var GUEST_HAIR = ['#241610', '#4a2a16', '#d9a13a', '#15151f', '#7c2d4b', '#3a3a4a'];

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

  function dist(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function parseHex(hex) {
    var h = String(hex === undefined || hex === null ? '#000000' : hex).replace('#', '');
    if (h.length === 3) {
      h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    }
    var n = parseInt(h, 16);
    if (!isFinite(n)) {
      n = 0;
    }
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgba(hex, alpha) {
    var c = parseHex(hex);
    var a = alpha === undefined ? 1 : clamp(alpha, 0, 1);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
  }

  function mixHex(a, b, t) {
    var ca = parseHex(a);
    var cb = parseHex(b);
    var k = clamp(t, 0, 1);
    return 'rgb(' + Math.round(lerp(ca.r, cb.r, k)) + ',' +
      Math.round(lerp(ca.g, cb.g, k)) + ',' +
      Math.round(lerp(ca.b, cb.b, k)) + ')';
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function heartPath(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 10, s / 10);
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.bezierCurveTo(-9, -2, -6, -10, 0, -5);
    ctx.bezierCurveTo(6, -10, 9, -2, 0, 4);
    ctx.closePath();
    ctx.restore();
  }

  function drawHeart(ctx, x, y, s, filled) {
    heartPath(ctx, x, y, s);
    if (filled) {
      ctx.fillStyle = '#ff4fd8';
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,79,216,0.32)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
  }

  /* 손님 얼굴 — 캔버스에서 이모지 폰트에 기대지 않고 직접 그린다 */
  function drawGuest(ctx, x, y, r, variant, mood, time, phase) {
    var skin = GUEST_SKIN[variant % GUEST_SKIN.length];
    var hair = GUEST_HAIR[(variant * 3 + 1) % GUEST_HAIR.length];
    var s = r / 21;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);

    /* 얼굴 */
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, TAU);
    ctx.fill();

    /* 머리 */
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, -2, 15.6, Math.PI * 1.04, Math.PI * 1.96);
    ctx.closePath();
    ctx.fill();
    if (variant % 3 === 0) {
      ctx.beginPath();
      ctx.arc(0, -16, 5.2, 0, TAU);
      ctx.fill();
    } else if (variant % 3 === 1) {
      ctx.beginPath();
      ctx.arc(11, -9, 5.6, 0, TAU);
      ctx.fill();
    }

    /* 볼 */
    ctx.fillStyle = 'rgba(255,120,150,0.26)';
    ctx.beginPath();
    ctx.arc(-8.2, 5, 3.2, 0, TAU);
    ctx.arc(8.2, 5, 3.2, 0, TAU);
    ctx.fill();

    /* 눈 (가끔 깜빡임) */
    var blink = Math.sin(time * 1.7 + phase * 2.3) > 0.985;
    ctx.strokeStyle = '#20161c';
    ctx.fillStyle = '#20161c';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    if (blink) {
      ctx.beginPath();
      ctx.moveTo(-6.6, -0.4);
      ctx.lineTo(-2.4, -0.4);
      ctx.moveTo(2.4, -0.4);
      ctx.lineTo(6.6, -0.4);
      ctx.stroke();
    } else if (mood === 'happy') {
      ctx.beginPath();
      ctx.arc(-4.6, 0.4, 2.1, Math.PI * 1.1, Math.PI * 1.9);
      ctx.arc(4.6, 0.4, 2.1, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-4.6, -0.4, 1.75, 0, TAU);
      ctx.arc(4.6, -0.4, 1.75, 0, TAU);
      ctx.fill();
    }

    /* 입 */
    ctx.strokeStyle = '#8a2030';
    ctx.lineWidth = 1.7;
    if (mood === 'angry') {
      ctx.beginPath();
      ctx.arc(0, 9.4, 4, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();
    } else if (mood === 'happy') {
      ctx.fillStyle = '#8a2030';
      ctx.beginPath();
      ctx.arc(0, 4.2, 4.4, 0, Math.PI);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-2.6, 6);
      ctx.quadraticCurveTo(0, 8.4, 2.6, 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* 주문 칩 — 색 + 이름으로 한눈에 구분 */
  function drawOrderChip(ctx, cx, cy, w, h, type, state, time) {
    var sp = SUSHI[type] || SUSHI[0];
    var done = state === 'done';
    var next = state === 'next';
    var x = cx - w * 0.5;
    var y = cy - h * 0.5;
    ctx.save();
    if (next) {
      ctx.shadowColor = '#ffd23f';
      ctx.shadowBlur = 10 + Math.abs(Math.sin(time * 4)) * 6;
      ctx.strokeStyle = 'rgba(255,210,63,0.95)';
      ctx.lineWidth = 2;
      ctx.fillStyle = rgba(sp.top, 0.26);
    } else {
      ctx.strokeStyle = done ? 'rgba(123,247,168,0.5)' : rgba(sp.top, 0.72);
      ctx.lineWidth = 1.3;
      ctx.fillStyle = done ? 'rgba(123,247,168,0.07)' : rgba(sp.top, 0.24);
    }
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawNigiri(ctx, cx, cy - h * 0.16, Math.min(0.92, w / 40), type, { alpha: done ? 0.3 : 1 });

    ctx.fillStyle = done ? 'rgba(123,247,168,0.75)' : (next ? '#ffffff' : 'rgba(238,247,255,0.78)');
    ctx.font = '700 ' + Math.max(7, Math.min(9.5, w * 0.26)).toFixed(1) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sp.name, cx, cy + h * 0.3);

    if (done) {
      ctx.strokeStyle = 'rgba(123,247,168,0.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + w * 0.16, cy - h * 0.32);
      ctx.lineTo(cx + w * 0.26, cy - h * 0.2);
      ctx.lineTo(cx + w * 0.42, cy - h * 0.42);
      ctx.stroke();
    }
  }

  /* 코인 아이콘 */
  function drawCoin(ctx, x, y, r) {
    ctx.save();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,90,0,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(140,90,0,0.5)';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.55);
    ctx.lineTo(x, y + r * 0.55);
    ctx.stroke();
    ctx.restore();
  }

  /* ==========================================================================
   * 2. 초밥 그리기 (게임 · 프리뷰 · 주문 말풍선 공용)
   * ========================================================================== */
  function drawNigiri(ctx, x, y, s, kind, opts) {
    var o = opts || {};
    var sp = SUSHI[kind] || SUSHI[0];
    var alpha = o.alpha === undefined ? 1 : o.alpha;
    var tilt = o.tilt || 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(s, s);

    /* 밥 */
    var rice = ctx.createLinearGradient(0, -4, 0, 12);
    rice.addColorStop(0, '#ffffff');
    rice.addColorStop(1, '#dfe9f5');
    ctx.fillStyle = rice;
    roundRect(ctx, -15, -2, 30, 13, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,175,200,0.55)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    /* 토핑 */
    var tg = ctx.createLinearGradient(0, -12, 0, 4);
    tg.addColorStop(0, sp.top2);
    tg.addColorStop(0.55, sp.top);
    tg.addColorStop(1, mixHex(sp.top, '#3a1010', 0.35));
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-16, -1);
    ctx.quadraticCurveTo(-17, -11, -6, -12);
    ctx.quadraticCurveTo(4, -14, 15, -10);
    ctx.quadraticCurveTo(19, -4, 15, -1);
    ctx.quadraticCurveTo(0, 3, -16, -1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rgba('#ffffff', 0.45);
    ctx.lineWidth = 0.8;
    ctx.stroke();

    /* 토핑 결 */
    ctx.strokeStyle = rgba('#ffffff', 0.35);
    ctx.lineWidth = 1;
    if (kind === 'shrimp') {
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-11 + i * 8, -10);
        ctx.quadraticCurveTo(-8 + i * 8, -6, -12 + i * 8, -2);
        ctx.stroke();
      }
    } else if (kind === 'egg') {
      ctx.strokeStyle = rgba('#2a1a00', 0.28);
      ctx.beginPath();
      ctx.moveTo(-14, -6);
      ctx.lineTo(13, -6);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-10, -9);
      ctx.quadraticCurveTo(-2, -11, 8, -8);
      ctx.stroke();
    }

    /* 김 */
    ctx.fillStyle = sp.nori;
    roundRect(ctx, -3.5, -12, 7, 20, 1.5);
    ctx.fill();
    ctx.strokeStyle = rgba('#7bf7a8', 0.25);
    ctx.lineWidth = 0.6;
    ctx.stroke();

    ctx.restore();
  }

  /* ==========================================================================
   * 3. 카드 프리뷰
   * ========================================================================== */
  function preview(ctx, w, h, time) {
    var t = time || 0;
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1b0826');
    bg.addColorStop(0.5, '#0b0418');
    bg.addColorStop(1, '#05030f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 손님 + 말풍선 */
    var cx = w * 0.24;
    var cy = h * 0.2;
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.arc(cx, cy, h * 0.075, 0, TAU);
    ctx.fill();
    ctx.font = Math.round(h * 0.085) + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🧑‍🎤', cx, cy + 1);

    ctx.fillStyle = 'rgba(56,242,255,0.16)';
    roundRect(ctx, cx + w * 0.1, cy - h * 0.055, w * 0.34, h * 0.11, h * 0.045);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56,242,255,0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawNigiri(ctx, cx + w * 0.19, cy, h * 0.0026, 0);
    drawNigiri(ctx, cx + w * 0.27, cy, h * 0.0026, 2);

    /* 레일 2단 */
    for (var r = 0; r < 2; r++) {
      var ry = h * (0.52 + r * 0.19);
      var rg = ctx.createLinearGradient(0, ry - 3, 0, ry + 3);
      rg.addColorStop(0, 'rgba(56,242,255,0.9)');
      rg.addColorStop(0.5, 'rgba(255,79,216,0.65)');
      rg.addColorStop(1, 'rgba(56,242,255,0.15)');
      ctx.fillStyle = 'rgba(10,6,22,0.85)';
      ctx.fillRect(0, ry + 2, w, h * 0.05);
      ctx.fillStyle = rg;
      ctx.fillRect(0, ry, w, 2.4);

      for (var i = 0; i < 3; i++) {
        var px = ((t * (24 + r * 9) + i * (w / 3) + r * 40) % (w + 90)) - 45;
        var py = ry - (r === 0 ? 0 : 0) - h * 0.0;
        drawNigiri(ctx, px, py - h * 0.018, h * 0.0022, (i + r) % SUSHI.length);
      }
    }

    /* 골든 접시 */
    var gx = ((t * 40) % (w + 80)) - 40;
    ctx.save();
    ctx.shadowColor = '#ffd23f';
    ctx.shadowBlur = 12;
    ctx.fillStyle = 'rgba(255,210,63,0.35)';
    ctx.beginPath();
    ctx.ellipse ? ctx.ellipse(gx, h * 0.52, w * 0.07, h * 0.014, 0, 0, TAU) : ctx.arc(gx, h * 0.52, w * 0.07, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 ' + Math.round(h * 0.024) + 'px system-ui,sans-serif';
    ctx.fillText('FEVER', w * 0.72, h * 0.86);

    var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.3, w * 0.5, h * 0.5, h * 0.9);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  /* ==========================================================================
   * 4. 주입 스타일시트
   * ========================================================================== */
  var CSS_TEXT = [
    '.nss-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
    'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    'background:#05030f;font-family:', FONT, ';}',
    '.nss-host [hidden]{display:none !important;}',
    '.nss-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
    'display:block;touch-action:none;}',
    '.nss-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
    'justify-content:center;padding:16px;box-sizing:border-box;',
    'background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.16),',
    'rgba(5,3,15,0.88) 55%,rgba(5,3,15,0.97));}',
    '.nss-card{width:min(430px,100%);max-height:94%;overflow:auto;box-sizing:border-box;',
    'padding:22px 20px 18px;border-radius:22px;text-align:center;color:#e9f7ff;',
    'background:linear-gradient(165deg,rgba(34,10,40,0.97),rgba(8,4,20,0.98));',
    'border:1.5px solid rgba(255,79,216,0.55);',
    'box-shadow:0 0 32px rgba(255,79,216,0.24),0 0 60px rgba(56,242,255,0.14),',
    'inset 0 0 40px rgba(56,242,255,0.07);}',
    '.nss-icon{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(255,79,216,0.7));}',
    '.nss-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
    'background:linear-gradient(90deg,#ffd23f,#ff4fd8,#38f2ff);-webkit-background-clip:text;',
    'background-clip:text;color:transparent;}',
    '.nss-genre{margin-top:5px;font-size:10.5px;letter-spacing:2.4px;color:#ffc2ec;opacity:0.85;}',
    '.nss-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c8d8ea;}',
    '.nss-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;',
    'font-size:12.5px;line-height:1.7;color:#a9c2d8;}',
    '.nss-rules li{display:flex;gap:8px;margin-bottom:3px;}',
    '.nss-rules b{color:#ffd23f;font-weight:700;flex:0 0 auto;}',
    '.nss-btn{margin-top:18px;display:inline-flex;align-items:center;justify-content:center;',
    'width:100%;padding:14px 18px;border:0;border-radius:14px;font-size:16px;',
    'font-weight:800;letter-spacing:0.4px;color:#1a0510;cursor:pointer;',
    'background:linear-gradient(90deg,#ffd23f,#ff4fd8 55%,#38f2ff);',
    'box-shadow:0 6px 24px rgba(255,79,216,0.32);}',
    '.nss-btn:active{transform:scale(0.965);}',
    '.nss-note{margin-top:10px;font-size:11px;line-height:1.6;color:#7f96ad;}',
    '.nss-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
    '.nss-stat{padding:10px 8px;border-radius:12px;background:rgba(255,210,63,0.07);',
    'border:1px solid rgba(255,210,63,0.18);}',
    '.nss-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#e8cf95;}',
    '.nss-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;',
    'color:#eaf7ff;font-variant-numeric:tabular-nums;}',
    '.nss-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;',
    'color:#ffb3e3;}',
    '.nss-pause-ico{font-size:40px;}'
  ].join('');

  /* ==========================================================================
   * 5. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};

    /* ---------------- 5-1. DOM ---------------- */
    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nss-style', '1');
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
    host.className = 'nss-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nss-cv';
    host.appendChild(canvas);

    var ctx = canvas.getContext('2d', { alpha: false });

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

    var startVeil = el('div', 'nss-veil');
    var startCard = el('div', 'nss-card');
    startCard.appendChild(el('div', 'nss-icon', '🍣'));
    startCard.appendChild(el('div', 'nss-title', '네온 회전초밥'));
    startCard.appendChild(el('div', 'nss-genre', 'SUSHI CONVEYOR · MASTER CHEF'));
    startCard.appendChild(el('div', 'nss-desc',
      '두 줄로 흐르는 네온 레일에서 손님이 기다리는 초밥을 골라 서빙하세요. ' +
      '5연속 서빙으로 FEVER RUSH를 터뜨리면 레일이 느려지고 점수가 폭발합니다.'));

    var ruleList = el('ul', 'nss-rules');
    var ruleData = [
      ['서빙', '접시 탭 · 1/2 레일 버튼 · Space'],
      ['주문', '말풍선의 다음 초밥과 같은 접시'],
      ['콤보', '5연속 → FEVER RUSH ×2.5 + 슬로모션'],
      ['VIP', '3단 주문 · 3웨이브마다 등장']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      ruleList.appendChild(li);
    }
    startCard.appendChild(ruleList);

    var startBtn = el('button', 'nss-btn', '▶ 셰프 입장');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nss-note', '하트 3개 · 한 판 최대 40코인 · 포털 일시정지 버튼'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    var overVeil = el('div', 'nss-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'nss-card');
    overCard.appendChild(el('div', 'nss-over-title', 'CLOSED'));
    overCard.appendChild(el('div', 'nss-genre', 'NEON SUSHI · MASTER CHEF'));

    var stats = el('div', 'nss-stats');
    var stScore = el('div', 'nss-stat');
    stScore.appendChild(el('span', '', 'SCORE'));
    var overScore = el('strong', '', '0');
    stScore.appendChild(overScore);
    stats.appendChild(stScore);

    var stBest = el('div', 'nss-stat');
    stBest.appendChild(el('span', '', 'BEST'));
    var overBest = el('strong', '', '0');
    stBest.appendChild(overBest);
    stats.appendChild(stBest);

    var stWave = el('div', 'nss-stat');
    stWave.appendChild(el('span', '', 'WAVE'));
    var overWave = el('strong', '', '1');
    stWave.appendChild(overWave);
    stats.appendChild(stWave);

    var stCoin = el('div', 'nss-stat');
    stCoin.appendChild(el('span', '', 'COINS'));
    var overCoin = el('strong', '', '0 / 40');
    stCoin.appendChild(overCoin);
    stats.appendChild(stCoin);

    overCard.appendChild(stats);
    var overMsg = el('div', 'nss-desc', '');
    overCard.appendChild(overMsg);
    var restartBtn = el('button', 'nss-btn', '↻ 다시 도전');
    restartBtn.type = 'button';
    overCard.appendChild(restartBtn);
    overCard.appendChild(el('div', 'nss-note', '골든 접시는 어떤 주문이든 완성합니다'));
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    var pauseVeil = el('div', 'nss-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nss-card');
    pauseCard.appendChild(el('div', 'nss-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'nss-title', '일시정지'));
    pauseCard.appendChild(el('div', 'nss-desc', '탭하면 계속됩니다'));
    var resumeBtn = el('button', 'nss-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 5-2. 상태 ---------------- */
    var started = false;
    var paused = false;
    var gameOver = false;
    var t = 0;

    var score = 0;
    var best = (typeof A.best === 'number' && isFinite(A.best)) ? A.best : 0;
    var coins = 0;
    var lives = 3;
    var wave = 1;
    var served = 0;
    var missed = 0;
    var mistakes = 0;
    var maxStreak = 0;
    var vipDone = 0;

    var streak = 0;
    var FEVER_NEED = 5;
    var feverT = 0;
    var feverPulse = 0;

    var plates = [];
    var customers = [];
    var flies = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var steam = [];
    var bulbs = [];

    var spawnT = 1.0;
    var banner = null;
    var flash = 0;
    var shakeAmp = 0;
    var shakeX = 0;
    var shakeY = 0;
    var waveBanner = 0;

    var SLOTS = 3;

    var keys = { one: false, two: false };
    var pressPick = null;

    for (var bi = 0; bi < 26; bi++) {
      bulbs.push({
        x: rand(0, VW),
        y: rand(96, 140),
        r: rand(1.4, 3.2),
        a: rand(0.2, 0.75),
        ph: rand(0, TAU)
      });
    }
    for (var sti = 0; sti < 14; sti++) {
      steam.push({
        x: rand(40, VW - 40),
        y: rand(300, 700),
        r: rand(6, 18),
        v: rand(8, 22),
        a: rand(0.04, 0.12)
      });
    }

    /* ---------------- 5-3. 오디오 ---------------- */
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

    function blip(freq, dur, type, gain, to) {
      if (!soundAllowed()) {
        return;
      }
      if (A.sfx && typeof A.sfx === 'object') {
        return;
      }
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
        osc.stop(ac.currentTime + dur + 0.03);
      } catch (e) {
        /* 무시 */
      }
    }

    function sfx(name, arg) {
      if (!soundAllowed()) {
        return;
      }
      var used = false;
      try {
        if (A.sfx && typeof A.sfx[name] === 'function') {
          A.sfx[name](arg);
          used = true;
        }
      } catch (e) {
        used = false;
      }
      if (used) {
        return;
      }
      switch (name) {
        case 'tap':
          blip(560, 0.06, 'triangle', 0.05);
          break;
        case 'place':
          blip(320, 0.08, 'sine', 0.05);
          break;
        case 'hit':
          blip(880, 0.08, 'triangle', 0.06, 1120);
          break;
        case 'combo':
          blip(720, 0.1, 'triangle', 0.06, 980);
          break;
        case 'coin':
          blip(980, 0.08, 'triangle', 0.06, 1320);
          break;
        case 'power':
          blip(660, 0.12, 'square', 0.05, 1180);
          break;
        case 'fever':
          blip(880, 0.2, 'triangle', 0.07, 1568);
          break;
        case 'invalid':
          blip(190, 0.12, 'sawtooth', 0.05, 140);
          break;
        case 'over':
          blip(110, 0.6, 'sine', 0.07, 60);
          break;
        case 'finale':
          blip(1046, 0.3, 'sine', 0.07, 1568);
          break;
        default:
          blip(440, 0.06, 'sine', 0.04);
          break;
      }
    }

    /* ---------------- 5-4. 리사이즈 ---------------- */
    var dpr = 1;

    function resize() {
      var w = host.clientWidth || root.clientWidth || VW;
      var h = host.clientHeight || root.clientHeight || VH;
      var s = Math.min(w / VW, h / VH);
      if (!isFinite(s) || s <= 0) {
        s = 1;
      }
      canvas.style.width = Math.round(VW * s) + 'px';
      canvas.style.height = Math.round(VH * s) + 'px';
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      if (dpr < 1) {
        dpr = 1;
      }
      var bw = Math.round(VW * dpr);
      var bh = Math.round(VH * dpr);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
    }

    /* ---------------- 5-5. 이펙트 ---------------- */
    function sparkBurst(x, y, color, n) {
      for (var i = 0; i < n; i++) {
        var a = rand(0, TAU);
        var sp = rand(40, 260);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: rand(0.24, 0.62), max: 0.62,
          size: rand(1.4, 3.6), color: color, kind: 'spark'
        });
      }
      if (parts.length > 460) {
        parts.splice(0, parts.length - 460);
      }
    }

    function confettiBurst(x, y, n) {
      var cols = ['#ffd23f', '#ff4fd8', '#38f2ff', '#7bf7a8', '#b79bff'];
      for (var i = 0; i < n; i++) {
        var a = rand(-Math.PI * 0.9, -Math.PI * 0.1);
        var sp = rand(90, 360);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rand(0.5, 1.05), max: 1.05,
          size: rand(2, 4.4), color: pick(cols), kind: 'confetti'
        });
      }
      if (parts.length > 460) {
        parts.splice(0, parts.length - 460);
      }
    }

    function shockRing(x, y, r0, color, strength) {
      var s = strength || 1;
      rings.push({ x: x, y: y, r: r0, rMax: r0 + 80 * s, life: 0.45, max: 0.45, color: color, w: 3 });
    }

    function addText(x, y, txt, color, size) {
      texts.push({ x: x, y: y, txt: txt, color: color || '#fff', size: size || 20, life: 1, max: 1 });
      if (texts.length > 30) {
        texts.shift();
      }
    }

    function shake(a) {
      shakeAmp = Math.max(shakeAmp, a);
    }

    function showBanner(text, sub, color, dur) {
      banner = { text: text, sub: sub || '', color: color || C.white, t: dur || 1.8, max: dur || 1.8 };
    }

    /* ---------------- 5-6. 점수 · 코인 ---------------- */
    function giveCoins(n) {
      var room = MAX_COINS - coins;
      if (room <= 0) {
        return;
      }
      var give = Math.min(n, room);
      coins += give;
      try {
        if (typeof A.addCoins === 'function') {
          A.addCoins(give, 'neon-sushi');
        }
      } catch (e) {
        /* 무시 */
      }
    }

    function multiplier() {
      var base = 1 + Math.min(1.2, Math.floor(streak / 5) * 0.2);
      return feverT > 0 ? base * 2.5 : base;
    }

    /* ---------------- 5-7. 손님 ---------------- */
    function typeCount() {
      return Math.min(SUSHI.length, 2 + Math.floor(wave / 2));
    }

    function orderLength() {
      if (wave <= 2) {
        return 1;
      }
      if (wave <= 4) {
        return 2;
      }
      return 3;
    }

    function patienceBase() {
      return Math.max(9.5, 17 - wave * 0.75);
    }

    function makeOrder(len) {
      var out = [];
      var maxT = typeCount();
      for (var i = 0; i < len; i++) {
        out.push(irand(0, maxT - 1));
      }
      /* 같은 초밥이 3연속으로 나오면 지루하니 한 번 섞는다 */
      if (out.length === 3 && out[0] === out[1] && out[1] === out[2]) {
        out[2] = (out[2] + 1) % maxT;
      }
      return out;
    }

    function slotX(slot) {
      if (SLOTS === 3) {
        return SLOT_X[slot];
      }
      return 60 + slot * (VW - 120) / (SLOTS - 1);
    }

    function newCustomer(slot, opts) {
      var o = opts || {};
      var vip = !!o.vip;
      var len = vip ? 3 : orderLength();
      /* 손님마다 인내심 시작점을 조금씩 어긋나게 해 한꺼번에 떠나지 않게 */
      var pat = patienceBase() + (vip ? 8 : 0) + slot * 1.5 + rand(0, 1.2);
      var c = {
        slot: slot,
        x: slotX(slot),
        y: CUSTOMER_Y,
        guest: irand(0, 5),
        order: makeOrder(len),
        done: 0,
        patience: pat,
        maxPatience: pat,
        vip: vip,
        state: 'wait',
        anim: 0,
        bob: rand(0, TAU),
        flash: 0,
        born: 0,
        hint: 0
      };
      for (var i = customers.length - 1; i >= 0; i--) {
        if (customers[i].slot === slot) {
          customers.splice(i, 1);
        }
      }
      customers.push(c);
      return c;
    }

    function fillCustomers() {
      customers.length = 0;
      SLOTS = wave >= 5 ? 4 : 3;
      for (var i = 0; i < SLOTS; i++) {
        newCustomer(i, {});
      }
      if (wave % 3 === 0) {
        var vipSlot = 1 % SLOTS;
        newCustomer(vipSlot, { vip: true });
        showBanner('VIP 손님 입장', '3단 주문을 완성하면 큰 보너스!', C.gold, 2.2);
      }
    }

    function bestCustomerFor(type) {
      var best = null;
      var bestScore = -1;
      for (var i = 0; i < customers.length; i++) {
        var c = customers[i];
        if (c.state !== 'wait') {
          continue;
        }
        if (c.order[c.done] !== type) {
          continue;
        }
        /* 남은 인내심이 적을수록, VIP일수록 우선 */
        var urgency = (1 - c.patience / c.maxPatience) + (c.vip ? 0.25 : 0);
        if (urgency > bestScore) {
          bestScore = urgency;
          best = c;
        }
      }
      return best;
    }

    function usedTypes() {
      var out = [];
      for (var i = 0; i < customers.length; i++) {
        var c = customers[i];
        if (c.state === 'wait' && c.order[c.done] !== undefined) {
          out.push(c.order[c.done]);
        }
      }
      return out;
    }

    /* ---------------- 5-8. 접시 ---------------- */
    function spawnPlate() {
      var rail = Math.random() < 0.5 ? 0 : 1;
      /* 그 레일 마지막 접시가 너무 가까우면 반대 레일 */
      for (var i = 0; i < plates.length; i++) {
        if (plates[i].rail === rail && plates[i].x > VW - 86) {
          rail = 1 - rail;
          break;
        }
      }
      var type;
      var want = usedTypes();
      if (want.length && Math.random() < 0.62) {
        type = pick(want);
      } else {
        type = irand(0, typeCount() - 1);
      }
      var golden = Math.random() < (feverT > 0 ? 0.2 : 0.075);
      plates.push({
        type: type,
        x: SPAWN_X + rand(0, 20),
        rail: rail,
        y: RAIL_Y[rail] - 4,
        speed: (rail === 0 ? 122 : 100) + wave * 3.5,
        golden: golden,
        wob: rand(0, TAU),
        dead: false,
        born: 0
      });
    }

    function plateAt(px, py) {
      var bestP = null;
      var bestD = 1e9;
      for (var i = 0; i < plates.length; i++) {
        var p = plates[i];
        if (p.dead) {
          continue;
        }
        var d = dist(px, py, p.x, p.y);
        if (d < 52 && d < bestD) {
          bestD = d;
          bestP = p;
        }
      }
      return bestP;
    }

    function nearestOnRail(rail) {
      var bestP = null;
      for (var i = 0; i < plates.length; i++) {
        var p = plates[i];
        if (p.dead || p.rail !== rail) {
          continue;
        }
        if (!bestP || p.x < bestP.x) {
          bestP = p;
        }
      }
      return bestP;
    }

    function nearestMatching() {
      var bestP = null;
      var bestKey = -1;
      for (var i = 0; i < plates.length; i++) {
        var p = plates[i];
        if (p.dead) {
          continue;
        }
        var score2 = (p.golden ? 4 : 0) + (bestCustomerFor(p.type) ? 2 : 0);
        /* 서빙 게이트에 가까울수록 우선 */
        score2 += (VW - p.x) / VW;
        if (score2 > bestKey) {
          bestKey = score2;
          bestP = p;
        }
      }
      return bestP;
    }

    /* ---------------- 5-9. 서빙 ---------------- */
    function removePlate(p) {
      p.dead = true;
      for (var i = plates.length - 1; i >= 0; i--) {
        if (plates[i] === p) {
          plates.splice(i, 1);
        }
      }
    }

    function servePlate(p) {
      if (!p || p.dead || paused || gameOver || !started) {
        return;
      }
      var target = bestCustomerFor(p.type);
      if (!target && p.golden) {
        /* 골든 접시는 남은 인내심이 가장 적은 손님에게 */
        for (var i = 0; i < customers.length; i++) {
          var c = customers[i];
          if (c.state !== 'wait') {
            continue;
          }
          if (!target || c.patience < target.patience) {
            target = c;
          }
        }
      }
      if (!target) {
        wrongServe(p);
        return;
      }
      removePlate(p);
      var base = p.golden ? 190 : 92;
      var gain = Math.round(base * multiplier());
      score += gain;
      served++;
      streak++;
      if (streak > maxStreak) {
        maxStreak = streak;
      }
      target.done++;
      target.patience = Math.min(target.maxPatience, target.patience + 1.1);
      target.flash = 0.4;
      target.hint = 0.8;

      flies.push({
        x: p.x, y: p.y, tx: target.x, ty: target.y - 6,
        t: 0, dur: 0.26, type: p.type, golden: p.golden, target: target
      });

      addText(target.x, target.y - 108, '+' + gain, p.golden ? C.gold : C.white, p.golden ? 24 : 20);
      sparkBurst(p.x, p.y, p.golden ? C.gold : C.cyan, p.golden ? 16 : 8);
      sfx(p.golden ? 'power' : 'place');
      if (streak > 1) {
        sfx('combo', streak);
      }
      if (p.golden) {
        giveCoins(1);
      }
      if (served % 12 === 0) {
        giveCoins(1);
      }

      if (target.done >= target.order.length) {
        completeCustomer(target);
      }

      if (streak >= FEVER_NEED && feverT <= 0) {
        startFever();
      }
      if (served % 10 === 0) {
        nextWave();
      }
    }

    function wrongServe(p) {
      removePlate(p);
      mistakes++;
      streak = 0;
      shake(6);
      flash = Math.max(flash, 0.14);
      addText(p.x, p.y - 46, '주문 아님', C.red, 19);
      sparkBurst(p.x, p.y, C.red, 8);
      sfx('invalid');
    }

    function completeCustomer(c) {
      var bonus = c.vip ? 420 : (120 + c.order.length * 30);
      var gain = Math.round(bonus * multiplier());
      score += gain;
      if (c.vip) {
        vipDone++;
        giveCoins(2);
      }
      c.state = 'happy';
      c.anim = 1.0;
      confettiBurst(c.x, c.y - 20, c.vip ? 30 : 16);
      shockRing(c.x, c.y - 10, 18, c.vip ? C.gold : C.lime, 1.3);
      addText(c.x, c.y - 132, c.vip ? 'VIP 완성!' : '감사합니다!', c.vip ? C.gold : C.lime, 21);
      sfx(c.vip ? 'finale' : 'hit', 'great');
      if (c.vip) {
        shake(9);
      }
    }

    function customerLeave(c) {
      if (c.state !== 'wait') {
        return;
      }
      c.state = 'angry';
      c.anim = 0.9;
      missed++;
      streak = 0;
      lives--;
      flash = Math.max(flash, 0.2);
      shake(11);
      addText(c.x, c.y - 120, '앗, 갔어요', C.red, 20);
      sparkBurst(c.x, c.y - 10, C.red, 12);
      sfx('invalid');
      try {
        if (navigator.vibrate) {
          navigator.vibrate(50);
        }
      } catch (e) {
        /* 무시 */
      }
      if (lives <= 0) {
        endRun();
      }
    }

    function startFever() {
      feverT = 8;
      feverPulse = 0;
      streak = 0;
      flash = Math.max(flash, 0.3);
      shake(10);
      sfx('fever');
      showBanner('FEVER RUSH', '슬로모션 · 점수 ×2.5 · 골든 접시', C.gold, 1.9);
      shockRing(VW * 0.5, 480, 40, C.gold, 2.2);
      confettiBurst(VW * 0.5, 480, 26);
    }

    function nextWave() {
      wave++;
      waveBanner = 2.2;
      var newSlots = wave >= 5 ? 4 : 3;
      if (newSlots !== SLOTS) {
        SLOTS = newSlots;
        /* 기존 손님 자리 재배치 */
        for (var i = 0; i < customers.length; i++) {
          customers[i].x = slotX(customers[i].slot % SLOTS);
        }
        for (var s = customers.length; s < SLOTS; s++) {
          newCustomer(s, {});
        }
      }
      if (wave % 3 === 0) {
        var vipSlot = (customers.length + 1) % SLOTS;
        newCustomer(vipSlot, { vip: true });
        showBanner('WAVE ' + wave + ' · VIP', '3단 주문 손님이 왔습니다!', C.gold, 2.1);
      } else {
        showBanner('WAVE ' + wave, '레일이 빨라집니다 · 주문이 길어져요', C.cyan, 1.9);
      }
      giveCoins(1);
      sfx('finale');
    }

    /* ---------------- 5-10. 판 진행 ---------------- */
    function resetRun() {
      score = 0;
      coins = 0;
      lives = 3;
      wave = 1;
      served = 0;
      missed = 0;
      mistakes = 0;
      maxStreak = 0;
      vipDone = 0;
      streak = 0;
      feverT = 0;
      feverPulse = 0;
      plates.length = 0;
      customers.length = 0;
      flies.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      spawnT = 0.8;
      banner = null;
      flash = 0;
      shakeAmp = 0;
      shakeX = 0;
      shakeY = 0;
      gameOver = false;
      paused = false;
      pressPick = null;
      keys.one = false;
      keys.two = false;
      SLOTS = 3;
    }

    function startRun() {
      resetRun();
      started = true;
      ensureAudio();
      fillCustomers();
      /* 시작할 때 레일을 미리 채워 첫 서빙이 바로 가능하게 */
      for (var i = 0; i < 4; i++) {
        spawnPlate();
        plates[plates.length - 1].x = VW * 0.62 + i * 78;
      }
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      try {
        if (typeof A.addPlay === 'function') {
          A.addPlay();
        }
      } catch (e) {
        /* 무시 */
      }
      showBanner('영업 시작', '말풍선의 다음 초밥과 같은 접시를 서빙!', C.cyan, 2.2);
      sfx('tap');
    }

    function endRun() {
      if (gameOver) {
        return;
      }
      gameOver = true;
      paused = false;
      var prevBest = best;
      if (score > best) {
        best = score;
        try {
          if (typeof A.setBest === 'function') {
            A.setBest(score);
          }
        } catch (e) {
          /* 무시 */
        }
      }
      sfx('over');
      overScore.textContent = String(score);
      overBest.textContent = String(best);
      overWave.textContent = String(wave);
      overCoin.textContent = coins + ' / ' + MAX_COINS;
      overMsg.textContent = score > prevBest && score > 0
        ? '최고 기록! 오늘 셰프 손은 최고입니다.'
        : '다음 손님은 더 친절하게 모셔 봐요.';
      overVeil.hidden = false;
      pauseVeil.hidden = true;
      flash = Math.max(flash, 0.3);
    }

    function setPaused(v) {
      v = !!v;
      if (v === paused) {
        return;
      }
      if (v && (gameOver || !started)) {
        return;
      }
      paused = v;
      pauseVeil.hidden = !v;
      pressPick = null;
      keys.one = false;
      keys.two = false;
    }

    if (typeof A.setPauseHandler === 'function') {
      try {
        A.setPauseHandler(function (p) {
          setPaused(typeof p === 'boolean' ? p : !paused);
        });
      } catch (e) {
        /* 무시 */
      }
    }

    /* ---------------- 5-11. 업데이트 ---------------- */
    function beltFactor() {
      return feverT > 0 ? 0.52 : 1;
    }

    function updatePlates(dt) {
      var f = beltFactor();
      for (var i = plates.length - 1; i >= 0; i--) {
        var p = plates[i];
        p.x -= p.speed * f * dt;
        p.wob += dt * 3;
        p.born += dt;
        if (p.x < EXIT_X) {
          plates.splice(i, 1);
        }
      }
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = Math.max(0.58, 1.18 - wave * 0.06);
        spawnPlate();
      }
    }

    function updateCustomers(dt) {
      for (var i = customers.length - 1; i >= 0; i--) {
        var c = customers[i];
        c.bob += dt;
        if (c.flash > 0) {
          c.flash = Math.max(0, c.flash - dt * 2.4);
        }
        if (c.hint > 0) {
          c.hint -= dt;
        }
        if (c.state === 'wait') {
          c.patience -= dt;
          if (c.patience <= 0) {
            c.patience = 0;
            customerLeave(c);
          }
        } else {
          c.anim -= dt;
          if (c.anim <= 0) {
            customers.splice(i, 1);
            if (!gameOver) {
              newCustomer(c.slot, {});
            }
          }
        }
      }
      /* 자리가 비면 채운다 */
      if (!gameOver) {
        for (var s = 0; s < SLOTS; s++) {
          var has = false;
          for (var k = 0; k < customers.length; k++) {
            if (customers[k].slot === s) {
              has = true;
              break;
            }
          }
          if (!has) {
            newCustomer(s, {});
          }
        }
      }
    }

    function updateFlies(dt) {
      for (var i = flies.length - 1; i >= 0; i--) {
        var f = flies[i];
        f.t += dt / f.dur;
        if (f.t >= 1) {
          flies.splice(i, 1);
        }
      }
    }

    function updateFx(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= (1 - 1.8 * dt);
        p.vy = p.vy * (1 - 1.8 * dt) + (p.kind === 'confetti' ? 420 : 240) * dt;
        if (p.life <= 0) {
          parts.splice(i, 1);
        }
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.life -= dt;
        r.r += (r.rMax - r.r) * Math.min(1, 7 * dt);
        if (r.life <= 0) {
          rings.splice(i, 1);
        }
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.life -= dt * 1.2;
        tx.y -= 40 * dt;
        if (tx.life <= 0) {
          texts.splice(i, 1);
        }
      }
      for (i = 0; i < steam.length; i++) {
        var s = steam[i];
        s.y -= s.v * dt;
        s.x += Math.sin(t * 0.8 + i) * 6 * dt;
        if (s.y < 200) {
          s.y = 720;
          s.x = rand(30, VW - 30);
        }
      }
      if (shakeAmp > 0.1) {
        shakeAmp *= Math.exp(-6.5 * dt);
        shakeX = (Math.random() * 2 - 1) * shakeAmp;
        shakeY = (Math.random() * 2 - 1) * shakeAmp;
      } else {
        shakeAmp = 0;
        shakeX = 0;
        shakeY = 0;
      }
      if (flash > 0) {
        flash = Math.max(0, flash - dt * 2.6);
      }
      if (banner) {
        banner.t -= dt;
        if (banner.t <= 0) {
          banner = null;
        }
      }
      if (waveBanner > 0) {
        waveBanner -= dt;
      }
    }

    function update(dt) {
      t += dt;
      updatePlates(dt);
      updateCustomers(dt);
      updateFlies(dt);
      updateFx(dt);
      if (feverT > 0) {
        feverT -= dt;
        feverPulse += dt * 4.4;
        if (feverT <= 0) {
          feverT = 0;
          addText(VW * 0.5, 340, 'FEVER END', C.gold, 22);
        }
      }
    }

    /* ==========================================================================
     * 5-12. 그리기
     * ========================================================================== */
    var BTN_RAIL = [
      { x: 24, y: 700, w: 210, h: 56 },
      { x: 246, y: 700, w: 210, h: 56 }
    ];

    function drawBackground() {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#240a2c');
      g.addColorStop(0.38, '#12061f');
      g.addColorStop(1, '#05030f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      /* 벽 타일 */
      ctx.save();
      ctx.strokeStyle = 'rgba(255,79,216,0.07)';
      ctx.lineWidth = 1;
      for (var i = 0; i < 9; i++) {
        var yy = 96 + i * 64;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(VW, yy);
        ctx.stroke();
      }
      for (var j = 0; j < 8; j++) {
        ctx.beginPath();
        ctx.moveTo(j * 68 + 12, 96);
        ctx.lineTo(j * 68 + 12, 700);
        ctx.stroke();
      }
      ctx.restore();

      /* 선반 + 병 */
      ctx.fillStyle = 'rgba(70,26,52,0.55)';
      ctx.fillRect(0, 116, VW, 6);
      for (var b = 0; b < 11; b++) {
        var bx = 24 + b * 42;
        var bh = 14 + (b % 3) * 6;
        ctx.fillStyle = b % 3 === 0 ? 'rgba(56,242,255,0.22)' : (b % 3 === 1 ? 'rgba(255,79,216,0.22)' : 'rgba(123,247,168,0.18)');
        roundRect(ctx, bx, 116 - bh, 10, bh, 3);
        ctx.fill();
      }

      /* 전구 */
      for (var k = 0; k < bulbs.length; k++) {
        var bl = bulbs[k];
        var a = bl.a * (0.6 + Math.abs(Math.sin(t * 1.6 + bl.ph)) * 0.4);
        ctx.fillStyle = 'rgba(255,210,63,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(bl.x, bl.y, bl.r, 0, TAU);
        ctx.fill();
      }

      /* 증기 */
      for (var s = 0; s < steam.length; s++) {
        var sm = steam[s];
        ctx.fillStyle = 'rgba(200,230,255,' + sm.a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, sm.r, 0, TAU);
        ctx.fill();
      }

      /* 노렌 커튼 — 카운터 위 천막 */
      var nw = VW / 5;
      for (var ni = 0; ni < 5; ni++) {
        var nx = ni * nw;
        var ngr = ctx.createLinearGradient(0, 296, 0, 372);
        ngr.addColorStop(0, 'rgba(40,16,52,0.92)');
        ngr.addColorStop(1, 'rgba(22,8,32,0.42)');
        ctx.fillStyle = ngr;
        ctx.fillRect(nx + 2, 296, nw - 4, 72);
        ctx.fillStyle = 'rgba(255,79,216,0.28)';
        ctx.fillRect(nx + 2, 366, nw - 4, 2);
      }
      ctx.strokeStyle = 'rgba(56,242,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 296);
      ctx.lineTo(VW, 296);
      ctx.stroke();

      /* 바닥 */
      var fg = ctx.createLinearGradient(0, 700, 0, VH);
      fg.addColorStop(0, 'rgba(30,10,40,0)');
      fg.addColorStop(1, 'rgba(60,20,60,0.5)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 700, VW, VH - 700);

      /* FEVER 배경광 */
      if (feverT > 0) {
        var fvg = ctx.createRadialGradient(VW * 0.5, 470, 40, VW * 0.5, 470, 420);
        var pulse = 0.14 + Math.abs(Math.sin(feverPulse)) * 0.1;
        fvg.addColorStop(0, 'rgba(255,210,63,' + pulse.toFixed(3) + ')');
        fvg.addColorStop(1, 'rgba(255,210,63,0)');
        ctx.fillStyle = fvg;
        ctx.fillRect(0, HUD_H, VW, VH - HUD_H);
      }
    }

    function drawRails() {
      for (var r = 0; r < 2; r++) {
        var ry = RAIL_Y[r];
        /* 하우징 */
        var hg = ctx.createLinearGradient(0, ry - 34, 0, ry + 42);
        hg.addColorStop(0, 'rgba(20,10,34,0.0)');
        hg.addColorStop(0.35, 'rgba(26,12,40,0.92)');
        hg.addColorStop(1, 'rgba(14,7,26,0.96)');
        ctx.fillStyle = hg;
        ctx.fillRect(0, ry - 34, VW, 76);

        /* 상단 네온 라인 */
        var lg = ctx.createLinearGradient(0, ry - 2, VW, ry + 2);
        lg.addColorStop(0, 'rgba(56,242,255,0.15)');
        lg.addColorStop(0.5, r === 0 ? 'rgba(56,242,255,0.85)' : 'rgba(255,79,216,0.85)');
        lg.addColorStop(1, 'rgba(56,242,255,0.15)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, ry, VW, 2.6);

        /* 흐르는 벨트 홈 */
        ctx.fillStyle = 'rgba(6,3,14,0.85)';
        ctx.fillRect(0, ry + 4, VW, 26);
        var dash = (t * (r === 0 ? 90 : 74)) % 26;
        ctx.fillStyle = 'rgba(120,200,255,0.16)';
        for (var x = -26 + (26 - dash); x < VW; x += 26) {
          ctx.fillRect(x, ry + 7, 12, 3);
          ctx.fillRect(x, ry + 22, 12, 3);
        }

        /* 하단 그림자 */
        var sg = ctx.createLinearGradient(0, ry + 30, 0, ry + 46);
        sg.addColorStop(0, 'rgba(0,0,0,0.42)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, ry + 30, VW, 16);

        /* 레일 번호 (벨트 아래쪽, 접시와 겹치지 않게) */
        ctx.fillStyle = r === 0 ? 'rgba(56,242,255,0.55)' : 'rgba(255,79,216,0.55)';
        ctx.font = '800 10px ' + FONT;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('RAIL ' + (r + 1), VW - 12, ry + 35);
      }
    }

    function drawPlates() {
      for (var i = 0; i < plates.length; i++) {
        var p = plates[i];
        if (p.dead) {
          continue;
        }
        var bob = Math.sin(p.wob) * 1.6;
        ctx.save();
        ctx.translate(p.x, p.y + bob);

        /* 접시 그림자 */
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse ? ctx.ellipse(0, 24, 32, 9, 0, 0, TAU) : ctx.arc(0, 24, 32, 0, TAU);
        ctx.fill();

        /* 접시 */
        var pg = ctx.createLinearGradient(0, 8, 0, 32);
        pg.addColorStop(0, 'rgba(235,248,255,0.92)');
        pg.addColorStop(1, 'rgba(140,170,200,0.55)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse ? ctx.ellipse(0, 18, 33, 11, 0, 0, TAU) : ctx.arc(0, 18, 33, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();

        if (p.golden) {
          ctx.save();
          ctx.shadowColor = '#ffd23f';
          ctx.shadowBlur = 16;
          ctx.strokeStyle = 'rgba(255,210,63,0.95)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse ? ctx.ellipse(0, 18, 35, 12.5, 0, 0, TAU) : ctx.arc(0, 18, 35, 0, TAU);
          ctx.stroke();
          ctx.restore();
          for (var s = 0; s < 3; s++) {
            var a = t * 2.4 + s * 2.1;
            ctx.fillStyle = 'rgba(255,246,180,' + (0.4 + Math.sin(a) * 0.3).toFixed(2) + ')';
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 30, 6 + Math.sin(a) * 5, 1.8, 0, TAU);
            ctx.fill();
          }
        }

        drawNigiri(ctx, 0, 1, 1.14, p.type, { tilt: Math.sin(p.wob) * 0.04 });

        if (p.golden) {
          ctx.fillStyle = 'rgba(60,36,0,0.9)';
          ctx.font = '900 9px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('GOLD', 0, 27);
        }
        ctx.restore();
      }
    }

    function drawCustomer(c) {
      var topY = c.y - 78;
      var w = SLOTS >= 4 ? 108 : 128;
      var h = 158;
      var x = c.x - w * 0.5;
      var isVip = c.vip;
      var accent = c.state === 'angry' ? C.red : (c.state === 'happy' ? C.lime : (isVip ? C.gold : C.cyan));
      var bob = Math.sin(c.bob * 1.6) * 2;

      ctx.save();
      ctx.translate(0, bob);

      /* 카드 */
      var bg = ctx.createLinearGradient(x, topY, x, topY + h);
      bg.addColorStop(0, 'rgba(26,12,40,0.9)');
      bg.addColorStop(1, 'rgba(10,5,20,0.94)');
      ctx.fillStyle = bg;
      roundRect(ctx, x, topY, w, h, 16);
      ctx.fill();
      ctx.strokeStyle = rgba(accent, c.state === 'wait' ? 0.5 : 0.85);
      ctx.lineWidth = isVip ? 2.4 : 1.6;
      roundRect(ctx, x + 0.5, topY + 0.5, w - 1, h - 1, 16);
      ctx.stroke();

      if (isVip) {
        ctx.fillStyle = 'rgba(255,210,63,0.16)';
        roundRect(ctx, x, topY, w, h, 16);
        ctx.fill();
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.moveTo(c.x - 26, topY + 14);
        ctx.lineTo(c.x - 21, topY + 6);
        ctx.lineTo(c.x - 14, topY + 11);
        ctx.lineTo(c.x - 7, topY + 4);
        ctx.lineTo(c.x, topY + 11);
        ctx.lineTo(c.x + 7, topY + 4);
        ctx.lineTo(c.x + 14, topY + 11);
        ctx.lineTo(c.x + 21, topY + 6);
        ctx.lineTo(c.x + 26, topY + 14);
        ctx.closePath();
        ctx.fill();
        ctx.font = '900 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('VIP', c.x + 38, topY + 12);
      }

      /* 아바타 */
      var ax = c.x;
      var ay = topY + 50;
      ctx.fillStyle = rgba(accent, 0.16);
      ctx.beginPath();
      ctx.arc(ax, ay, 26, 0, TAU);
      ctx.fill();
      drawGuest(ctx, ax, ay + 1, 21, c.guest,
        c.state === 'angry' ? 'angry' : (c.state === 'happy' ? 'happy' : 'wait'),
        t, c.bob);

      /* 인내심 링 */
      var ratio = clamp(c.patience / c.maxPatience, 0, 1);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ax, ay, 31, 0, TAU);
      ctx.stroke();
      var pc = ratio > 0.55 ? C.lime : (ratio > 0.28 ? C.gold : C.red);
      ctx.strokeStyle = pc;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ax, ay, 31, -Math.PI / 2, -Math.PI / 2 + TAU * ratio);
      ctx.stroke();
      if (ratio < 0.3 && c.state === 'wait') {
        ctx.strokeStyle = rgba('#ff5a7a', 0.35 + Math.abs(Math.sin(t * 8)) * 0.45);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ax, ay, 36, 0, TAU);
        ctx.stroke();
      }

      /* 말풍선 */
      var bubY = topY + 86;
      var bubH = 62;
      ctx.fillStyle = 'rgba(56,242,255,0.10)';
      roundRect(ctx, x + 8, bubY, w - 16, bubH, 12);
      ctx.fill();
      ctx.strokeStyle = rgba(accent, 0.45);
      ctx.lineWidth = 1.2;
      roundRect(ctx, x + 8, bubY, w - 16, bubH, 12);
      ctx.stroke();
      /* 꼬리 */
      ctx.fillStyle = 'rgba(56,242,255,0.10)';
      ctx.beginPath();
      ctx.moveTo(c.x - 6, bubY);
      ctx.lineTo(c.x + 6, bubY);
      ctx.lineTo(c.x, bubY - 7);
      ctx.closePath();
      ctx.fill();

      var n = c.order.length;
      var inner = w - 20;
      var step = inner / n;
      var chipW = Math.min(38, step - 4);
      for (var i = 0; i < n; i++) {
        var ix = x + 10 + step * (i + 0.5);
        var iy = bubY + bubH * 0.5;
        var state2 = i < c.done ? 'done' : (i === c.done && c.state === 'wait' ? 'next' : 'later');
        drawOrderChip(ctx, ix, iy, chipW, bubH - 10, c.order[i], state2, t);
      }

      /* 진행 표시 */
      if (n > 1) {
        ctx.fillStyle = rgba('#ffffff', 0.1);
        roundRect(ctx, x + 18, topY + h - 12, w - 36, 4, 2);
        ctx.fill();
        ctx.fillStyle = rgba(accent, 0.9);
        roundRect(ctx, x + 18, topY + h - 12, (w - 36) * (c.done / n), 4, 2);
        ctx.fill();
      }

      if (c.flash > 0) {
        ctx.fillStyle = rgba('#ffffff', c.flash * 0.35);
        roundRect(ctx, x, topY, w, h, 16);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawFlies() {
      for (var i = 0; i < flies.length; i++) {
        var f = flies[i];
        var k = f.t < 0.5 ? (f.t * 2) * (f.t * 2) : 1 - (1 - f.t) * (1 - f.t) * 0.2;
        var x = lerp(f.x, f.tx, k);
        var y = lerp(f.y, f.ty, k) - Math.sin(f.t * Math.PI) * 50;
        ctx.save();
        ctx.translate(x, y);
        var sc = lerp(1, 0.55, f.t);
        if (f.golden) {
          ctx.shadowColor = '#ffd23f';
          ctx.shadowBlur = 14;
        }
        drawNigiri(ctx, 0, 0, sc, f.type);
        ctx.restore();
      }
    }

    function drawFx() {
      var i;
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        if (p.kind === 'confetti') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.life * 9);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.4, p.size * a), 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var ra = clamp(r.life / r.max, 0, 1);
        ctx.strokeStyle = rgba(r.color, ra * 0.85);
        ctx.lineWidth = r.w * ra + 0.6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, TAU);
        ctx.stroke();
      }

      for (i = 0; i < texts.length; i++) {
        var tx = texts[i];
        ctx.globalAlpha = clamp(tx.life, 0, 1);
        ctx.font = '800 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(2, tx.size * 0.16);
        ctx.strokeStyle = 'rgba(4,3,16,0.85)';
        ctx.strokeText(tx.txt, tx.x, tx.y);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.txt, tx.x, tx.y);
      }
      ctx.globalAlpha = 1;
    }

    function drawHud() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(36,10,44,0.97)');
      g.addColorStop(1, 'rgba(10,5,20,0.9)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H - 4);
      ctx.fillStyle = rgba('#ff4fd8', 0.5);
      ctx.fillRect(0, HUD_H - 4, VW, 1.4);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(232,207,149,0.85)';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillText('SCORE', 18, 22);

      ctx.fillStyle = '#eaf7ff';
      ctx.font = '800 30px ' + FONT;
      ctx.fillText(String(score), 18, 46);

      ctx.fillStyle = 'rgba(255,210,63,0.85)';
      ctx.font = '700 11px ' + FONT;
      ctx.fillText('BEST ' + best, 18, 72);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffc2ec';
      ctx.font = '800 13px ' + FONT;
      ctx.fillText('WAVE ' + wave, VW - 18, 22);

      for (var h = 0; h < 3; h++) {
        drawHeart(ctx, VW - 26 - h * 20, 46, 15, h < lives);
      }

      ctx.fillStyle = '#ffd23f';
      ctx.font = '800 13px ' + FONT;
      ctx.fillText(coins + ' / ' + MAX_COINS, VW - 18, 72);
      drawCoin(ctx, VW - 96, 72, 6.5);

      /* 서빙 수 */
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(160,220,255,0.8)';
      ctx.font = '700 12px ' + FONT;
      ctx.fillText('서빙 ' + served + ' · 콤보 ' + maxStreak, VW * 0.5, 24);

      /* 스트릭 게이지 */
      var gw = 16;
      var ggap = 5;
      var total = FEVER_NEED * (gw + ggap) - ggap;
      var gx0 = VW * 0.5 - total * 0.5;
      for (var i = 0; i < FEVER_NEED; i++) {
        ctx.fillStyle = i < streak ? '#ffd23f' : 'rgba(255,255,255,0.13)';
        roundRect(ctx, gx0 + i * (gw + ggap), 44, gw, 9, 3);
        ctx.fill();
      }
      if (feverT > 0) {
        ctx.fillStyle = '#ffd23f';
        ctx.font = '900 11px ' + FONT;
        ctx.fillText('FEVER ×2.5', VW * 0.5, 68);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.font = '700 10px ' + FONT;
        ctx.fillText('5연속 → FEVER', VW * 0.5, 68);
      }
    }

    function drawControls() {
      for (var r = 0; r < 2; r++) {
        var b = BTN_RAIL[r];
        var acc = r === 0 ? C.cyan : C.pink;
        var bg = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
        bg.addColorStop(0, rgba(acc, 0.22));
        bg.addColorStop(1, rgba(acc, 0.08));
        ctx.fillStyle = bg;
        roundRect(ctx, b.x, b.y, b.w, b.h, 16);
        ctx.fill();
        ctx.strokeStyle = rgba(acc, 0.7);
        ctx.lineWidth = 1.8;
        roundRect(ctx, b.x, b.y, b.w, b.h, 16);
        ctx.stroke();

        ctx.fillStyle = '#eaf7ff';
        ctx.font = '900 15px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('레일 ' + (r + 1) + ' 서빙', b.x + b.w * 0.5, b.y + b.h * 0.42);
        ctx.font = '700 10px ' + FONT;
        ctx.fillStyle = rgba(acc, 0.85);
        ctx.fillText('가장 왼쪽 접시', b.x + b.w * 0.5, b.y + b.h * 0.72);
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(180,215,240,0.5)';
      ctx.font = '700 11px ' + FONT;
      ctx.fillText('접시를 직접 탭해도 서빙 · 키 1 / 2 · Space 자동', VW * 0.5, 782);
    }

    function drawBanner() {
      if (!banner) {
        return;
      }
      var k = banner.t / banner.max;
      var a = k > 0.7 ? (1 - k) / 0.3 : Math.min(1, k / 0.3);
      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var y = 330 - (1 - k) * 16;
      ctx.font = '900 33px ' + FONT;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(4,3,16,0.85)';
      ctx.strokeText(banner.text, VW * 0.5, y);
      ctx.fillStyle = banner.color;
      ctx.fillText(banner.text, VW * 0.5, y);
      if (banner.sub) {
        ctx.font = '700 13.5px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeText(banner.sub, VW * 0.5, y + 28);
        ctx.fillStyle = 'rgba(230,242,255,0.92)';
        ctx.fillText(banner.sub, VW * 0.5, y + 28);
      }
      ctx.restore();
    }

    function drawFeverFrame() {
      if (feverT <= 0) {
        return;
      }
      var a = 0.35 + Math.abs(Math.sin(feverPulse)) * 0.4;
      ctx.save();
      ctx.strokeStyle = rgba('#ffd23f', a);
      ctx.lineWidth = 4;
      ctx.strokeRect(4, HUD_H + 2, VW - 8, VH - HUD_H - 8);
      ctx.strokeStyle = rgba('#ff4fd8', a * 0.55);
      ctx.lineWidth = 2;
      ctx.strokeRect(9, HUD_H + 7, VW - 18, VH - HUD_H - 18);
      ctx.restore();
    }

    function drawPauseDim() {
      if (!paused || !started || gameOver) {
        return;
      }
      ctx.fillStyle = 'rgba(5,3,15,0.35)';
      ctx.fillRect(0, 0, VW, VH);
    }

    function draw() {
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.clearRect(0, 0, VW, VH);
      drawBackground();

      ctx.save();
      if (shakeAmp > 0.1) {
        ctx.translate(shakeX, shakeY);
      }
      drawRails();
      drawPlates();
      for (var i = 0; i < customers.length; i++) {
        drawCustomer(customers[i]);
      }
      drawFlies();
      drawFx();
      ctx.restore();

      drawFeverFrame();
      drawHud();
      drawControls();
      drawBanner();
      drawPauseDim();

      if (flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.5).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }

      var vg = ctx.createRadialGradient(VW * 0.5, VH * 0.46, VH * 0.34, VW * 0.5, VH * 0.5, VH * 0.86);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.52)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);
    }

    /* ---------------- 5-13. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return { x: 0, y: 0 };
      }
      return {
        x: (clientX - rect.left) / rect.width * VW,
        y: (clientY - rect.top) / rect.height * VH
      };
    }

    function inBtn(p, b) {
      return p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;
    }

    function onPointerDown(e) {
      if (paused || gameOver || !started) {
        return;
      }
      var p = toVirtual(e.clientX, e.clientY);
      for (var r = 0; r < 2; r++) {
        if (inBtn(p, BTN_RAIL[r])) {
          pressPick = r;
          servePlate(nearestOnRail(r));
          return;
        }
      }
      var plate = plateAt(p.x, p.y);
      if (plate) {
        servePlate(plate);
      } else {
        /* 접시가 없는 곳 탭 — 같은 레일의 왼쪽 접시를 서빙(관대한 판정) */
        var rail = Math.abs(p.y - RAIL_Y[0]) < Math.abs(p.y - RAIL_Y[1]) ? 0 : 1;
        if (Math.abs(p.y - RAIL_Y[rail]) < 90) {
          servePlate(nearestOnRail(rail));
        }
      }
    }

    function onPointerUp() {
      pressPick = null;
    }

    function isTypingTarget(node) {
      if (!node || !node.tagName) {
        return false;
      }
      var tag = node.tagName.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return true;
      }
      return node.isContentEditable === true;
    }

    function onKeyDown(e) {
      if (isTypingTarget(e.target)) {
        return;
      }
      var k = e.key;
      if (k === '1') {
        servePlate(nearestOnRail(0));
        e.preventDefault();
      } else if (k === '2') {
        servePlate(nearestOnRail(1));
        e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        if (started && !paused && !gameOver) {
          servePlate(nearestMatching());
          e.preventDefault();
        }
      }
    }

    function onVisibility() {
      if (document.hidden && started && !gameOver) {
        setPaused(true);
      }
    }

    function onStartClick() {
      startRun();
    }

    function onRestartClick() {
      startRun();
    }

    function onResumeClick() {
      setPaused(false);
    }

    function onPauseVeilClick() {
      setPaused(false);
    }

    /* ---------------- 5-14. 메인 루프 ---------------- */
    var lastTs = 0;
    var rafId = 0;

    function loop(ts) {
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) {
        lastTs = ts;
      }
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (!isFinite(dt) || dt <= 0) {
        dt = 0;
      }
      if (dt > 0.05) {
        dt = 0.05;
      }
      if (!paused) {
        if (started && !gameOver) {
          update(dt);
        } else {
          t += dt;
          updateFx(dt);
        }
      }
      draw();
    }

    /* ---------------- 5-15. 정리 ---------------- */
    function destroy() {
      try {
        if (typeof A.setPauseHandler === 'function') {
          A.setPauseHandler(null);
        }
      } catch (e) {
        /* 무시 */
      }
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      startBtn.removeEventListener('click', onStartClick);
      restartBtn.removeEventListener('click', onRestartClick);
      resumeBtn.removeEventListener('click', onResumeClick);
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
      plates.length = 0;
      customers.length = 0;
      flies.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
    }

    /* ---------------- 5-16. 초기화 ---------------- */
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);
    startBtn.addEventListener('click', onStartClick);
    restartBtn.addEventListener('click', onRestartClick);
    resumeBtn.addEventListener('click', onResumeClick);
    pauseVeil.addEventListener('click', onPauseVeilClick);

    resize();
    startVeil.hidden = false;
    overVeil.hidden = true;
    pauseVeil.hidden = true;

    /* 시작 화면 미리보기용 접시 */
    for (var pi = 0; pi < 3; pi++) {
      plates.push({
        type: pi % SUSHI.length,
        x: VW * 0.3 + pi * 96,
        rail: pi % 2,
        y: RAIL_Y[pi % 2] - 4,
        speed: 0,
        golden: false,
        wob: rand(0, TAU),
        dead: false,
        born: 0
      });
    }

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
        startRun();
      },
      resize: resize,
      __qa: function () {
        var ords = [];
        for (var i = 0; i < customers.length; i++) {
          var c = customers[i];
          ords.push({
            slot: c.slot, state: c.state, done: c.done,
            need: c.order[c.done], len: c.order.length,
            pat: Math.round(c.patience * 10) / 10, vip: c.vip
          });
        }
        return {
          started: started,
          paused: paused,
          over: gameOver,
          score: score,
          best: best,
          coins: coins,
          lives: lives,
          wave: wave,
          served: served,
          missed: missed,
          mistakes: mistakes,
          streak: streak,
          fever: Math.round(feverT * 10) / 10,
          plates: plates.map(function (p) {
            return { type: p.type, rail: p.rail, x: Math.round(p.x), golden: p.golden };
          }),
          customers: ords
        };
      }
    };
  }

  /* ==========================================================================
   * 6. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-sushi',
    name: '네온 회전초밥: 마스터 셰프',
    icon: '🍣',
    genre: '스피드·아케이드',
    desc: '2단 네온 레일 위를 흐르는 초밥을 손님 말풍선 주문에 맞춰 서빙하는 스피드 아케이드. 5연속 서빙 FEVER RUSH(×2.5 · 슬로모션 · 골든 접시), 3웨이브마다 VIP 3단 주문.',
    accents: ['#ffd23f', '#ff4fd8'],
    keywords: '초밥 스시 회전초밥 셰프 요리 서빙 스피드 아케이드 콤보 컨베이어 레일 네온',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
