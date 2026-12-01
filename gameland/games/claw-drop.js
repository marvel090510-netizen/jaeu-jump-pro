/*!
 * ============================================================================
 *  재우의 게임랜드 · CLAW DROP  (아이디: claw-drop)
 * ----------------------------------------------------------------------------
 *  순수 자바스크립트 모듈. HTML 태그 없이 window.GameLand.register() 로
 *  포털에 등록한다. Canvas 2D 렌더링 + WebAudio 사운드(포털 api.sfx 우선,
 *  없으면 내부 신스로 폴백).
 *
 *  가상 해상도 : 480 x 854 (세로 9:16), 레터박스 + dpr<=2
 *  조작        : 드래그 / ←→·A·D / 화면 버튼으로 크레인 이동,
 *                Space·Enter·DROP 버튼으로 집기
 *  구성        : 집게 그립 판정, 인형 물리, 콤보·FEVER, 웨이브 리필,
 *                과부하 위기 이벤트, 한 판 40코인 상한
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

  var RAIL_Y = 198;        // 레일 높이
  var CLAW_REST_Y = 224;   // 집게 대기 높이
  var FLOOR_Y = 668;       // 인형이 놓이는 바닥
  var BIN_L = 50;          // 인형이 있는 통 왼쪽
  var BIN_R = 368;         // 통 오른쪽
  var CHUTE_X = 408;       // 배출구 중심
  var CLAW_MIN_X = 70;
  var CLAW_MAX_X = 396;

  var CAB = { x: 22, y: 110, w: 436, h: 700 };
  var GLASS = { x: 40, y: 206, w: 400, h: 496 };

  var START_ATTEMPTS = 12;
  var FEVER_COMBO = 3;
  var FEVER_TIME = 7.5;
  var MAX_COINS = 40;

  var DROP_SPEED = 640;    // 집게 하강 속도
  var LIFT_SPEED = 300;    // 상승 속도
  var CARRY_SPEED = 240;   // 이동 속도

  /* ==========================================================================
   * 1. 수학 유틸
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

  function randInt(a, b) {
    return Math.floor(a + Math.random() * (b - a + 1));
  }

  function pick(list) {
    return list[(Math.random() * list.length) | 0];
  }

  function dist(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function easeOutCubic(t) {
    var u = 1 - t;
    return 1 - u * u * u;
  }

  function easeInCubic(t) {
    return t * t * t;
  }

  function easeOutBack(t) {
    var c = 1.7;
    var u = t - 1;
    return 1 + (c + 1) * u * u * u + c * u * u;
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

  function lcg(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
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

  /* ==========================================================================
   * 2. 인형 정의
   * ========================================================================== */
  var TOY_KINDS = {
    plush: { value: 120, weight: 0.82 },
    gold: { value: 640, weight: 1.05 },
    gift: { value: 240, weight: 0.95 },
    bomb: { value: 0, weight: 1.15 },
    star: { value: 200, weight: 0.55 }
  };

  var PLUSH_COLORS = ['#ff8fb1', '#8ef4ff', '#ffd23f', '#b79bff', '#7bf7a8', '#ffa06b'];

  /* ==========================================================================
   * 3. 인형 그리기
   * ========================================================================== */
  function drawStarFace(ctx, r) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI * 0.5 + (i / 10) * TAU;
      var rr = i % 2 === 0 ? r : r * 0.46;
      if (i === 0) {
        ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      } else {
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
    }
    ctx.closePath();
  }

  function drawPlush(ctx, x, y, r, kind, color, opts) {
    var o = opts || {};
    var alpha = o.alpha === undefined ? 1 : o.alpha;
    var ang = o.angle || 0;
    var blink = o.blink || 0;
    var t = o.t || 0;
    var glow = o.glow === undefined ? 10 : o.glow;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(ang);

    if (glow > 0) {
      ctx.shadowColor = color;
      ctx.shadowBlur = glow;
    }

    if (kind === 'gift') {
      var gs = r * 1.65;
      var gx = -gs * 0.5;
      var gy = -gs * 0.5;
      var grad = ctx.createLinearGradient(gx, gy, gx + gs, gy + gs);
      grad.addColorStop(0, mixHex(color, '#ffffff', 0.35));
      grad.addColorStop(1, mixHex(color, '#3a0726', 0.35));
      ctx.fillStyle = grad;
      roundRect(ctx, gx, gy, gs, gs, r * 0.22);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = rgba('#ffffff', 0.55);
      ctx.stroke();
      ctx.fillStyle = rgba('#ffffff', 0.85);
      ctx.fillRect(-r * 0.11, gy, r * 0.22, gs);
      ctx.fillRect(gx, -r * 0.11, gs, r * 0.22);
      ctx.beginPath();
      ctx.arc(-r * 0.26, gy + 2, r * 0.26, Math.PI * 0.15, Math.PI * 1.0);
      ctx.arc(r * 0.26, gy + 2, r * 0.26, Math.PI * 0.0, Math.PI * 0.85);
      ctx.strokeStyle = rgba('#ffffff', 0.75);
      ctx.lineWidth = r * 0.14;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (kind === 'bomb') {
      ctx.fillStyle = '#23253b';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = rgba('#ff6b6b', 0.35);
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.3, r * 0.22, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#c8b6ff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(r * 0.25, -r * 0.85);
      ctx.quadraticCurveTo(r * 0.75, -r * 1.25, r * 0.5, -r * 1.6);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(r * 0.5, -r * 1.62, r * 0.2 + Math.sin(t * 9) * r * 0.05, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (kind === 'star') {
      ctx.fillStyle = rgba(color, 0.9);
      drawStarFace(ctx, r * 1.15);
      ctx.fill();
      ctx.strokeStyle = rgba('#ffffff', 0.7);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#2b1e46';
      ctx.beginPath();
      ctx.arc(-r * 0.24, -r * 0.08, r * 0.09, 0, TAU);
      ctx.arc(r * 0.24, -r * 0.08, r * 0.09, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }

    /* 기본 · 골드 인형 */
    var body = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
    body.addColorStop(0, mixHex(color, '#ffffff', 0.55));
    body.addColorStop(0.55, color);
    body.addColorStop(1, mixHex(color, '#241033', 0.45));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-r * 0.62, -r * 0.72, r * 0.34, 0, TAU);
    ctx.arc(r * 0.62, -r * 0.72, r * 0.34, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba('#ffffff', 0.18);
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.4, r * 0.28, 0, TAU);
    ctx.fill();

    if (kind === 'gold') {
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.95);
      ctx.lineTo(-r * 0.36, -r * 1.45);
      ctx.lineTo(-r * 0.1, -r * 0.98);
      ctx.lineTo(r * 0.2, -r * 1.45);
      ctx.lineTo(r * 0.44, -r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff6c2';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    /* 얼굴 */
    ctx.fillStyle = '#2b1e46';
    if (blink > 0.5) {
      ctx.lineWidth = Math.max(1.4, r * 0.09);
      ctx.strokeStyle = '#2b1e46';
      ctx.beginPath();
      ctx.moveTo(-r * 0.34, -r * 0.05);
      ctx.lineTo(-r * 0.1, -r * 0.05);
      ctx.moveTo(r * 0.1, -r * 0.05);
      ctx.lineTo(r * 0.34, -r * 0.05);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.05, r * 0.1, 0, TAU);
      ctx.arc(r * 0.22, -r * 0.05, r * 0.1, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = rgba('#ffffff', 0.9);
    ctx.beginPath();
    ctx.arc(-r * 0.19, -r * 0.09, r * 0.035, 0, TAU);
    ctx.arc(r * 0.25, -r * 0.09, r * 0.035, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = rgba('#2b1e46', 0.75);
    ctx.lineWidth = Math.max(1.2, r * 0.07);
    ctx.beginPath();
    ctx.arc(0, r * 0.14, r * 0.24, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    ctx.fillStyle = rgba('#ff8fb1', 0.32);
    ctx.beginPath();
    ctx.arc(-r * 0.48, r * 0.16, r * 0.16, 0, TAU);
    ctx.arc(r * 0.48, r * 0.16, r * 0.16, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  /* ==========================================================================
   * 4. 기계(캐비닛) 그리기
   * ========================================================================== */
  function drawMarquee(ctx, t, fever) {
    var mx = CAB.x + 14;
    var my = CAB.y + 8;
    var mw = CAB.w - 28;
    var mh = 58;

    var grad = ctx.createLinearGradient(mx, my, mx, my + mh);
    grad.addColorStop(0, mixHex('#2a1148', '#5a0e3a', fever));
    grad.addColorStop(1, mixHex('#120726', '#2d0720', fever));
    ctx.fillStyle = grad;
    roundRect(ctx, mx, my, mw, mh, 12);
    ctx.fill();
    ctx.strokeStyle = rgba('#ff4fd8', 0.65 + fever * 0.25);
    ctx.lineWidth = 2;
    ctx.stroke();

    var bulbs = Math.floor(mw / 30);
    for (var i = 0; i < bulbs; i++) {
      var bx = mx + 14 + i * ((mw - 28) / Math.max(1, bulbs - 1));
      var on = (Math.floor(t * 4) + i) % 3 !== 0;
      ctx.fillStyle = on ? rgba('#ffd23f', 0.9) : rgba('#ffd23f', 0.2);
      ctx.beginPath();
      ctx.arc(bx, my + 7, 2.4, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, my + mh - 7, 2.4, 0, TAU);
      ctx.fill();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 24px system-ui,sans-serif';
    ctx.fillStyle = '#eaf7ff';
    ctx.shadowColor = '#ff4fd8';
    ctx.shadowBlur = 16;
    ctx.fillText('PRIZE', CAB.x + CAB.w * 0.5, my + mh * 0.5);
    ctx.restore();
  }

  function drawCabinetBack(ctx, t, fever) {
    /* 캐비닛 본체 */
    var body = ctx.createLinearGradient(CAB.x, CAB.y, CAB.x + CAB.w, CAB.y + CAB.h);
    body.addColorStop(0, mixHex('#150b2c', '#2a0620', fever));
    body.addColorStop(0.5, mixHex('#0d0720', '#1c0418', fever));
    body.addColorStop(1, mixHex('#1b0f36', '#2b0622', fever));
    ctx.fillStyle = body;
    roundRect(ctx, CAB.x, CAB.y, CAB.w, CAB.h, 22);
    ctx.fill();

    ctx.strokeStyle = rgba('#38f2ff', 0.35 + fever * 0.2);
    ctx.lineWidth = 2.4;
    roundRect(ctx, CAB.x + 2, CAB.y + 2, CAB.w - 4, CAB.h - 4, 21);
    ctx.stroke();

    /* 유리 안쪽 */
    var inner = ctx.createLinearGradient(0, GLASS.y, 0, GLASS.y + GLASS.h);
    inner.addColorStop(0, mixHex('#0e1b33', '#2b0a26', fever));
    inner.addColorStop(0.55, mixHex('#0a1124', '#200618', fever));
    inner.addColorStop(1, '#050810');
    ctx.fillStyle = inner;
    roundRect(ctx, GLASS.x, GLASS.y, GLASS.w, GLASS.h, 14);
    ctx.fill();

    /* 무대 조명 */
    ctx.save();
    var spot = ctx.createLinearGradient(0, GLASS.y, 0, FLOOR_Y);
    spot.addColorStop(0, 'rgba(190,240,255,0.10)');
    spot.addColorStop(0.55, 'rgba(190,240,255,0.035)');
    spot.addColorStop(1, 'rgba(190,240,255,0)');
    ctx.fillStyle = spot;
    ctx.beginPath();
    ctx.moveTo(GLASS.x + GLASS.w * 0.5 - 30, GLASS.y);
    ctx.lineTo(GLASS.x + GLASS.w * 0.5 + 30, GLASS.y);
    ctx.lineTo(GLASS.x + GLASS.w * 0.9, FLOOR_Y);
    ctx.lineTo(GLASS.x + GLASS.w * 0.1, FLOOR_Y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* 뒷벽 인형 실루엣 */
    ctx.save();
    ctx.globalAlpha = 0.16;
    for (var sh = 0; sh < 5; sh++) {
      var shx = GLASS.x + 54 + sh * 76;
      var shy = GLASS.y + 120 + Math.sin(sh * 1.7) * 16;
      ctx.fillStyle = sh % 2 === 0 ? '#38f2ff' : '#ff4fd8';
      ctx.beginPath();
      ctx.arc(shx, shy, 16, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(shx - 13, shy - 16, 6, 0, TAU);
      ctx.arc(shx + 13, shy - 16, 6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    /* 뒷벽 네온 패널 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 5; i++) {
      var px = GLASS.x + 30 + i * 78;
      var pg = ctx.createLinearGradient(0, GLASS.y, 0, GLASS.y + 220);
      pg.addColorStop(0, rgba(i % 2 === 0 ? '#38f2ff' : '#ff4fd8', 0.10));
      pg.addColorStop(1, rgba(i % 2 === 0 ? '#38f2ff' : '#ff4fd8', 0));
      ctx.fillStyle = pg;
      ctx.fillRect(px, GLASS.y + 4, 40, 220);
    }
    ctx.restore();

    /* 바닥 */
    var floorGrad = ctx.createLinearGradient(0, FLOOR_Y - 24, 0, GLASS.y + GLASS.h);
    floorGrad.addColorStop(0, mixHex('#1a1030', '#3a0a22', fever));
    floorGrad.addColorStop(1, '#07040f');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(GLASS.x + 2, FLOOR_Y, GLASS.w - 4, GLASS.y + GLASS.h - FLOOR_Y - 2);

    ctx.strokeStyle = rgba('#38f2ff', 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(GLASS.x + 6, FLOOR_Y);
    ctx.lineTo(GLASS.x + GLASS.w - 6, FLOOR_Y);
    ctx.stroke();

    /* 바닥 그리드 */
    ctx.strokeStyle = rgba('#38f2ff', 0.08);
    ctx.lineWidth = 1;
    for (var gx = GLASS.x + 20; gx < GLASS.x + GLASS.w - 10; gx += 34) {
      ctx.beginPath();
      ctx.moveTo(gx, FLOOR_Y);
      ctx.lineTo(gx - 18, GLASS.y + GLASS.h - 6);
      ctx.stroke();
    }

    /* 배출구 */
    ctx.save();
    var cg = ctx.createRadialGradient(CHUTE_X, FLOOR_Y + 6, 4, CHUTE_X, FLOOR_Y + 6, 54);
    cg.addColorStop(0, rgba('#ffd23f', 0.35));
    cg.addColorStop(1, rgba('#ffd23f', 0));
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(CHUTE_X, FLOOR_Y + 6, 54, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#05030d';
    roundRect(ctx, CHUTE_X - 26, FLOOR_Y - 26, 52, 30, 10);
    ctx.fill();
    ctx.strokeStyle = rgba('#ffd23f', 0.85);
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 레일 */
    ctx.strokeStyle = rgba('#9fe9ff', 0.35);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(GLASS.x + 10, RAIL_Y);
    ctx.lineTo(GLASS.x + GLASS.w - 10, RAIL_Y);
    ctx.stroke();
    ctx.strokeStyle = rgba('#ffffff', 0.18);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(GLASS.x + 10, RAIL_Y - 2);
    ctx.lineTo(GLASS.x + GLASS.w - 10, RAIL_Y - 2);
    ctx.stroke();

    drawMarquee(ctx, t, fever);
  }

  function drawCabinetFront(ctx, t, fever, lastPrize) {
    /* 유리 반사 */
    ctx.save();
    ctx.beginPath();
    roundRect(ctx, GLASS.x, GLASS.y, GLASS.w, GLASS.h, 14);
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    var ref = ctx.createLinearGradient(GLASS.x, GLASS.y, GLASS.x + 200, GLASS.y + 300);
    ref.addColorStop(0, 'rgba(190,240,255,0.10)');
    ref.addColorStop(0.5, 'rgba(190,240,255,0.02)');
    ref.addColorStop(1, 'rgba(190,240,255,0)');
    ctx.fillStyle = ref;
    ctx.beginPath();
    ctx.moveTo(GLASS.x - 40, GLASS.y + 260);
    ctx.lineTo(GLASS.x + 180, GLASS.y - 40);
    ctx.lineTo(GLASS.x + 250, GLASS.y - 40);
    ctx.lineTo(GLASS.x + 30, GLASS.y + 260);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* 유리 테두리 */
    ctx.strokeStyle = rgba('#bfefff', 0.28);
    ctx.lineWidth = 2;
    roundRect(ctx, GLASS.x, GLASS.y, GLASS.w, GLASS.h, 14);
    ctx.stroke();

    /* 하단 배출 패널 */
    var trayY = 708;
    ctx.fillStyle = '#0b0718';
    roundRect(ctx, 40, trayY, 400, 92, 14);
    ctx.fill();
    ctx.strokeStyle = rgba('#38f2ff', 0.38);
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.save();
    var tg = ctx.createLinearGradient(40, trayY, 440, trayY + 92);
    tg.addColorStop(0, rgba('#38f2ff', 0.09));
    tg.addColorStop(1, rgba('#ff4fd8', 0.09));
    ctx.fillStyle = tg;
    roundRect(ctx, 42, trayY + 2, 396, 88, 13);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 10px system-ui,sans-serif';
    ctx.fillStyle = rgba('#8ee9ff', 0.7);
    ctx.fillText('PRIZE OUT', 58, trayY + 18);

    var shaftGrad = ctx.createLinearGradient(0, trayY + 34, 0, trayY + 84);
    shaftGrad.addColorStop(0, 'rgba(255,210,63,0.20)');
    shaftGrad.addColorStop(1, 'rgba(255,210,63,0.02)');
    ctx.fillStyle = shaftGrad;
    roundRect(ctx, 372, trayY + 26, 54, 60, 10);
    ctx.fill();
    ctx.strokeStyle = rgba('#ffd23f', 0.55);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 13px system-ui,sans-serif';
    ctx.fillStyle = rgba('#ffd23f', 0.75 + 0.2 * Math.sin(t * 4));
    ctx.fillText('▼', 399, trayY + 40);
    ctx.restore();

    if (lastPrize) {
      var lz = clamp(lastPrize.t * 3.4, 0, 1);
      drawPlush(ctx, 240, 752 + Math.sin(lastPrize.t * 3.2) * 2.4, lastPrize.r * (0.7 + lz * 0.3),
        lastPrize.kind, lastPrize.color, {
          t: t,
          glow: 14,
          alpha: 0.95,
          angle: Math.sin(lastPrize.t * 2) * 0.06
        });
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 9px system-ui,sans-serif';
      ctx.fillStyle = rgba('#8ee9ff', 0.6);
      ctx.fillText('LAST PRIZE', 240, 786);
      ctx.restore();
    }
  }

  /* ==========================================================================
   * 5. 집게 그리기
   * ========================================================================== */
  function drawClaw(ctx, x, clawY, open, holding, t) {
    var railX = x;

    /* 트롤리 */
    ctx.save();
    ctx.fillStyle = '#1a1130';
    roundRect(ctx, railX - 22, RAIL_Y - 15, 44, 24, 7);
    ctx.fill();
    ctx.strokeStyle = rgba('#9fe9ff', 0.8);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = rgba('#ff4fd8', 0.9);
    ctx.beginPath();
    ctx.arc(railX, RAIL_Y - 3, 3.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    /* 로프 */
    ctx.strokeStyle = rgba('#cfe9ff', 0.6);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(railX, RAIL_Y + 8);
    ctx.lineTo(x, clawY - 20);
    ctx.stroke();

    /* 집게 머리 */
    ctx.save();
    ctx.translate(x, clawY);
    var glow = holding ? 18 : 10;
    ctx.shadowColor = holding ? '#ffd23f' : '#38f2ff';
    ctx.shadowBlur = glow;
    ctx.fillStyle = holding ? '#ffd23f' : '#38f2ff';
    roundRect(ctx, -15, -20, 30, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#0b0718';
    roundRect(ctx, -11, -17, 22, 12, 4);
    ctx.fill();

    /* 발톱 3개 */
    var spread = 8 + open * 15;
    ctx.strokeStyle = holding ? '#ffe98a' : '#bfefff';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5, -2);
      ctx.quadraticCurveTo(i * spread * 0.6, 12, i * spread, 24 - open * 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i * spread, 24 - open * 12);
      ctx.lineTo(i * spread * 0.75, 32 - open * 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ==========================================================================
   * 6. 포털 프리뷰 (카드 비율 대응 컴팩트 장면)
   * ========================================================================== */
  function preview(ctx, w, h, t) {
    if (!ctx || !(w > 0) || !(h > 0)) {
      return;
    }
    var time = (typeof t === 'number' && isFinite(t)) ? t : 0;
    var minSide = Math.min(w, h);
    var i;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();

    /* 배경 */
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#08040f');
    bg.addColorStop(0.5, '#150a2c');
    bg.addColorStop(1, '#07040e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 배경 네온 블러 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < 4; i++) {
      var bx = w * (0.15 + i * 0.24) + Math.sin(time * 0.6 + i) * w * 0.03;
      var by = h * (0.78 + (i % 2) * 0.06);
      var br = minSide * 0.22;
      var bgr = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      bgr.addColorStop(0, rgba(i % 2 ? '#ff4fd8' : '#38f2ff', 0.14));
      bgr.addColorStop(1, rgba(i % 2 ? '#ff4fd8' : '#38f2ff', 0));
      ctx.fillStyle = bgr;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    /* 캐비닛 */
    var cw = w * 0.78;
    var ch = h * 0.72;
    var cx = (w - cw) * 0.5;
    var cy = h * 0.20;

    ctx.fillStyle = 'rgba(12,7,28,0.92)';
    roundRect(ctx, cx, cy, cw, ch, minSide * 0.05);
    ctx.fill();
    ctx.strokeStyle = rgba('#38f2ff', 0.55);
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 마퀴 */
    ctx.fillStyle = 'rgba(40,10,58,0.95)';
    roundRect(ctx, cx + cw * 0.05, cy + ch * 0.02, cw * 0.9, ch * 0.12, minSide * 0.025);
    ctx.fill();
    ctx.strokeStyle = rgba('#ff4fd8', 0.7);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + Math.max(7, Math.round(minSide * 0.052)) + 'px system-ui,sans-serif';
    ctx.fillStyle = '#eaf7ff';
    ctx.shadowColor = '#ff4fd8';
    ctx.shadowBlur = minSide * 0.06;
    ctx.fillText('PRIZE', cx + cw * 0.5, cy + ch * 0.08);
    ctx.restore();

    /* 인형들 */
    var floorY = cy + ch * 0.82;
    var toyR = minSide * 0.085;
    var colors = ['#ff8fb1', '#8ef4ff', '#ffd23f', '#b79bff', '#7bf7a8'];
    for (i = 0; i < 5; i++) {
      var tx = cx + cw * (0.16 + i * 0.17);
      var bob = Math.sin(time * 1.6 + i * 1.3) * toyR * 0.06;
      drawPlush(ctx, tx, floorY - toyR + bob, toyR, 'plush', colors[i], {
        t: time,
        glow: minSide * 0.04,
        blink: Math.sin(time * 1.1 + i) > 0.96 ? 1 : 0,
        angle: Math.sin(time + i) * 0.05
      });
    }

    /* 바닥 조명 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fg2 = ctx.createLinearGradient(0, floorY - minSide * 0.16, 0, floorY + minSide * 0.02);
    fg2.addColorStop(0, 'rgba(56,242,255,0)');
    fg2.addColorStop(1, 'rgba(56,242,255,0.14)');
    ctx.fillStyle = fg2;
    ctx.fillRect(cx + cw * 0.04, floorY - minSide * 0.16, cw * 0.92, minSide * 0.18);
    ctx.restore();

    ctx.strokeStyle = rgba('#38f2ff', 0.35);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + cw * 0.05, floorY + 2);
    ctx.lineTo(cx + cw * 0.95, floorY + 2);
    ctx.stroke();

    /* 배출구 */
    ctx.fillStyle = 'rgba(255,210,63,0.16)';
    roundRect(ctx, cx + cw * 0.86, floorY - minSide * 0.07, cw * 0.09, minSide * 0.09, minSide * 0.012);
    ctx.fill();
    ctx.strokeStyle = rgba('#ffd23f', 0.6);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    /* 집게 */
    var clawX = cx + cw * (0.5 + Math.sin(time * 0.9) * 0.28);
    var clawY = cy + ch * (0.30 + (Math.sin(time * 0.9 + 2) * 0.5 + 0.5) * 0.28);
    var railY = cy + ch * 0.17;

    ctx.strokeStyle = rgba('#cfe9ff', 0.55);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(clawX, railY);
    ctx.lineTo(clawX, clawY - 8);
    ctx.stroke();

    ctx.save();
    ctx.translate(clawX, clawY);
    ctx.shadowColor = '#38f2ff';
    ctx.shadowBlur = minSide * 0.05;
    ctx.fillStyle = '#38f2ff';
    roundRect(ctx, -minSide * 0.028, -minSide * 0.032, minSide * 0.056, minSide * 0.032, minSide * 0.01);
    ctx.fill();
    ctx.strokeStyle = '#bfefff';
    ctx.lineWidth = Math.max(1.4, minSide * 0.012);
    ctx.lineCap = 'round';
    for (var p = -1; p <= 1; p++) {
      ctx.beginPath();
      ctx.moveTo(p * minSide * 0.012, 0);
      ctx.quadraticCurveTo(p * minSide * 0.05, minSide * 0.03, p * minSide * 0.035, minSide * 0.062);
      ctx.stroke();
    }
    ctx.restore();

    /* 불꽃 */
    for (i = 0; i < 14; i++) {
      var sp = time * (0.6 + (i % 4) * 0.2) + i * 1.7;
      ctx.fillStyle = rgba(i % 3 === 0 ? '#ffd23f' : '#8ef4ff', 0.4);
      ctx.beginPath();
      ctx.arc(
        (Math.sin(sp * 0.8 + i) * 0.5 + 0.5) * w,
        h - ((sp * 46 + i * 37) % h),
        1 + (i % 3) * 0.5, 0, TAU
      );
      ctx.fill();
    }

    /* 하단 어둡게 + 테두리 */
    var shade = ctx.createLinearGradient(0, h * 0.62, 0, h);
    shade.addColorStop(0, 'rgba(5,3,15,0)');
    shade.addColorStop(1, 'rgba(5,3,15,0.5)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);

    var glow = 0.32 + 0.26 * Math.abs(Math.sin(time * 1.5));
    ctx.strokeStyle = rgba('#38f2ff', glow * 0.5);
    ctx.lineWidth = Math.max(2, minSide * 0.02);
    ctx.strokeRect(2, 2, w - 4, h - 4);
    ctx.strokeStyle = rgba('#ff4fd8', glow * 0.3);
    ctx.lineWidth = Math.max(1, minSide * 0.008);
    ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.restore();
  }

  /* ==========================================================================
   * 7. 주입 스타일시트 (destroy 시 제거)
   * ========================================================================== */
  var CSS_TEXT = [
    '.crane-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
    'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    'background:#05030f;font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",',
    'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;}',
    '.crane-host [hidden]{display:none !important;}',
    '.crane-canvas{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
    'display:block;touch-action:none;}',
    '.crane-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
    'justify-content:center;padding:16px;',
    'background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.12),',
    'rgba(5,3,15,0.87) 55%,rgba(5,3,15,0.96));}',
    '.crane-card{width:min(430px,100%);max-height:94%;overflow:auto;box-sizing:border-box;',
    'padding:22px 20px 18px;border-radius:22px;text-align:center;color:#e9f7ff;',
    'background:linear-gradient(165deg,rgba(28,10,44,0.97),rgba(8,4,20,0.98));',
    'border:1.5px solid rgba(255,79,216,0.5);',
    'box-shadow:0 0 32px rgba(255,79,216,0.26),0 0 60px rgba(56,242,255,0.16),',
    'inset 0 0 40px rgba(255,79,216,0.07);}',
    '.crane-icon{font-size:46px;line-height:1.1;',
    'filter:drop-shadow(0 0 14px rgba(255,79,216,0.7));}',
    '.crane-title{margin-top:6px;font-size:26px;font-weight:800;letter-spacing:0.5px;',
    'background:linear-gradient(90deg,#ff4fd8,#38f2ff);-webkit-background-clip:text;',
    'background-clip:text;color:transparent;}',
    '.crane-genre{margin-top:4px;font-size:10.5px;letter-spacing:2.4px;color:#ffb3e3;',
    'opacity:0.85;}',
    '.crane-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c8d8ea;}',
    '.crane-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;',
    'font-size:12.5px;line-height:1.8;color:#a9c2d8;}',
    '.crane-rules li{display:flex;gap:8px;margin-bottom:2px;}',
    '.crane-rules b{color:#ff8fd8;font-weight:700;flex:0 0 auto;}',
    '.crane-btn{margin-top:18px;display:inline-flex;align-items:center;justify-content:center;',
    'width:100%;padding:14px 18px;border:0;border-radius:14px;font-size:16px;',
    'font-weight:800;letter-spacing:0.4px;color:#170617;cursor:pointer;',
    'background:linear-gradient(90deg,#ff4fd8,#ff9ee8 40%,#38f2ff);',
    'box-shadow:0 6px 24px rgba(255,79,216,0.35);',
    'transition:transform 0.1s ease,box-shadow 0.1s ease;}',
    '.crane-btn:active{transform:scale(0.965);box-shadow:0 2px 12px rgba(255,79,216,0.3);}',
    '.crane-note{margin-top:10px;font-size:11px;line-height:1.6;color:#7f96ad;}',
    '.crane-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
    '.crane-stat{padding:10px 8px;border-radius:12px;background:rgba(255,79,216,0.07);',
    'border:1px solid rgba(255,79,216,0.18);}',
    '.crane-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#e79ad2;}',
    '.crane-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;',
    'color:#eaf7ff;font-variant-numeric:tabular-nums;}',
    '.crane-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;',
    'color:#ff8fd8;text-shadow:0 0 18px rgba(255,79,216,0.6);}'
  ].join('');

  /* ==========================================================================
   * 8. 게임 인스턴스
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};

    /* ---------------- 8-1. DOM ---------------- */
    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-crane-style', '1');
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
    host.className = 'crane-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'crane-canvas';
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

    /* ---------------- 8-2. 시작 카드 ---------------- */
    var startVeil = el('div', 'crane-veil');
    var startCard = el('div', 'crane-card');
    startCard.appendChild(el('div', 'crane-icon', '🪝'));
    startCard.appendChild(el('div', 'crane-title', '뽑기 크레인'));
    startCard.appendChild(el('div', 'crane-genre', 'NEON CLAW ARCADE'));
    startCard.appendChild(el(
      'div',
      'crane-desc',
      '집게를 옮겨 인형을 낚아 올려라. ' +
      '무거울수록 잘 미끄러진다. ' +
      '연속 성공으로 콤보를 쌓고, 3연속에서 FEVER를 터뜨려 ' +
      '남은 시도로 최고 점수를 노려보세요.'
    ));

    var ruleList = el('ul', 'crane-rules');
    var ruleData = [
      ['이동', '드래그 · ←→ / A·D · 화면 ◀ ▶'],
      ['집기', 'Space · Enter · DROP 버튼'],
      ['그립', '무게·콤보·FEVER에 따라 성공률 변화'],
      ['FEVER', '3연속 성공 시 그립 상승 + 점수 1.5배']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      ruleList.appendChild(li);
    }
    startCard.appendChild(ruleList);

    var startBtn = el('button', 'crane-btn', '탭하여 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'crane-note', '시도 12회 · 한 판 최대 40코인 · ESC 일시정지'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 8-3. 결과 카드 ---------------- */
    var overVeil = el('div', 'crane-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'crane-card');
    overCard.appendChild(el('div', 'crane-over-title', 'OUT OF TRIES'));
    overCard.appendChild(el('div', 'crane-genre', 'CLAW DROP'));

    var stats = el('div', 'crane-stats');
    var statScore = el('div', 'crane-stat');
    statScore.appendChild(el('span', '', 'SCORE'));
    var overScore = el('strong', '', '0');
    statScore.appendChild(overScore);
    stats.appendChild(statScore);

    var statBest = el('div', 'crane-stat');
    statBest.appendChild(el('span', '', 'BEST'));
    var overBest = el('strong', '', '0');
    statBest.appendChild(overBest);
    stats.appendChild(statBest);

    var statWave = el('div', 'crane-stat');
    statWave.appendChild(el('span', '', 'WAVE'));
    var overWave = el('strong', '', '1');
    statWave.appendChild(overWave);
    stats.appendChild(statWave);

    var statCoin = el('div', 'crane-stat');
    statCoin.appendChild(el('span', '', 'COINS'));
    var overCoin = el('strong', '', '0 / 40');
    statCoin.appendChild(overCoin);
    stats.appendChild(statCoin);

    overCard.appendChild(stats);
    var overMsg = el('div', 'crane-desc', '');
    overCard.appendChild(overMsg);
    var restartBtn = el('button', 'crane-btn', '다시 도전');
    restartBtn.type = 'button';
    overCard.appendChild(restartBtn);
    overCard.appendChild(el('div', 'crane-note', '집게는 정직하게, 인형은 무겁게'));
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 8-4. 상태 ---------------- */
    var started = false;
    var playing = false;
    var paused = false;
    var gameOver = false;
    var animT = 0;

    var score = 0;
    var best = (typeof A.best === 'number' && isFinite(A.best)) ? A.best : 0;
    var combo = 0;
    var mult = 1;
    var comboTimer = 0;
    var fever = false;
    var feverTimer = 0;
    var feverPulse = 0;
    var attempts = START_ATTEMPTS;
    var runCoins = 0;
    var wave = 1;
    var successes = 0;
    var starBoost = false;
    var wavePending = false;

    var phase = 'aim';
    var phaseT = 0;
    var clawX = VW * 0.5;
    var targetX = VW * 0.5;
    var clawY = CLAW_REST_Y;
    var clawOpen = 0.2;
    var swayX = 0;
    var grabTarget = null;
    var held = null;
    var lastPrize = null;
    var midAirChecked = false;

    var shake = 0;
    var shakeX = 0;
    var shakeY = 0;
    var flashWhite = 0;
    var hitFlash = 0;
    var bannerText = '';
    var bannerT = 0;

    var toys = [];
    var particles = [];
    var rings = [];
    var texts = [];

    var keys = { left: false, right: false };
    var press = { left: false, right: false };

    var crisis = { active: false, t: 0, next: 20, sparkT: 0 };

    /* ---------------- 8-5. 오디오 ---------------- */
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

    function blip(freq, dur, type, gain) {
      var ac = ensureAudio();
      if (!ac) {
        return;
      }
      try {
        var osc = ac.createOscillator();
        var g = ac.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, ac.currentTime);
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

    /* api.sfx 는 반드시 객체 메서드로 호출한다 */
    function sfx(name) {
      var bag = A.sfx;
      var used = false;
      try {
        if (bag && typeof bag[name] === 'function') {
          bag[name]();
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
          blip(540, 0.07, 'triangle', 0.05);
          break;
        case 'hit':
          blip(140, 0.18, 'sawtooth', 0.06);
          break;
        case 'score':
          blip(780, 0.09, 'square', 0.035);
          break;
        case 'combo':
          blip(980, 0.11, 'triangle', 0.05);
          break;
        case 'fever':
          blip(300, 0.55, 'sine', 0.07);
          break;
        case 'over':
          blip(110, 0.7, 'sine', 0.08);
          break;
        default:
          blip(440, 0.06, 'sine', 0.04);
          break;
      }
    }

    /* ---------------- 8-6. 리사이즈 ---------------- */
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

    /* ---------------- 8-7. 이펙트 ---------------- */
    function makeParticle(x, y, vx, vy, life, size, color, kind) {
      return {
        x: x, y: y, vx: vx, vy: vy,
        life: life, max: life, size: size,
        color: color, kind: kind || 'spark'
      };
    }

    function sparkBurst(x, y, color, n) {
      for (var i = 0; i < n; i++) {
        var a = rand(0, TAU);
        var sp = rand(50, 300);
        particles.push(makeParticle(
          x, y,
          Math.cos(a) * sp, Math.sin(a) * sp,
          rand(0.24, 0.7), rand(1.4, 3.8), color, 'spark'
        ));
      }
      if (particles.length > 520) {
        particles.splice(0, particles.length - 520);
      }
    }

    function confettiBurst(x, y, n) {
      var cols = ['#ff4fd8', '#38f2ff', '#ffd23f', '#7bf7a8'];
      for (var i = 0; i < n; i++) {
        var a = rand(-Math.PI * 0.9, -Math.PI * 0.1);
        var sp = rand(120, 420);
        particles.push(makeParticle(
          x, y,
          Math.cos(a) * sp, Math.sin(a) * sp,
          rand(0.5, 1.1), rand(2, 4.4), pick(cols), 'confetti'
        ));
      }
      if (particles.length > 520) {
        particles.splice(0, particles.length - 520);
      }
    }

    function shockRing(x, y, r0, color, strength) {
      var st = strength || 1;
      rings.push({
        x: x, y: y, r: r0, rMax: r0 + 120 * st, cur: r0,
        life: 0.5, max: 0.5, color: color, w: 3.2
      });
    }

    function addText(x, y, text, color, size, life) {
      texts.push({
        x: x, y: y, text: text, color: color,
        size: size || 15, life: life || 0.85, max: life || 0.85, vy: -50
      });
    }

    function banner(text, time) {
      bannerText = text;
      bannerT = time;
    }

    function updateFx(dt) {
      var i;
      for (i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= (1 - 2.0 * dt);
        p.vy *= (1 - 2.0 * dt);
        p.vy += (p.kind === 'confetti' ? 220 : 90) * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          rings.splice(i, 1);
          continue;
        }
        var k = 1 - r.life / r.max;
        r.cur = lerp(r.r, r.rMax, easeOutCubic(k));
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.life -= dt;
        if (tx.life <= 0) {
          texts.splice(i, 1);
          continue;
        }
        tx.y += tx.vy * dt;
        tx.vy *= (1 - 1.5 * dt);
      }
    }

    function updateShake(dt) {
      if (shake > 0) {
        shake *= Math.pow(0.0025, dt);
        if (shake < 0.25) {
          shake = 0;
        }
      }
      shakeX = (Math.random() * 2 - 1) * shake;
      shakeY = (Math.random() * 2 - 1) * shake;
      flashWhite = Math.max(0, flashWhite - dt * 3.2);
      hitFlash = Math.max(0, hitFlash - dt * 2.2);
    }

    /* ---------------- 8-8. 인형 물리 ---------------- */
    function spawnToy(kind, x, y, radius) {
      var def = TOY_KINDS[kind] || TOY_KINDS.plush;
      var r = radius;
      if (!r) {
        if (kind === 'gold') {
          r = rand(21, 26);
        } else if (kind === 'star') {
          r = rand(15, 18);
        } else if (kind === 'bomb') {
          r = rand(16, 19);
        } else if (kind === 'gift') {
          r = rand(17, 21);
        } else {
          r = rand(18, 25);
        }
      }
      var color;
      if (kind === 'gold') {
        color = '#ffd75e';
      } else if (kind === 'gift') {
        color = '#ff6bc4';
      } else if (kind === 'bomb') {
        color = '#5b5f7a';
      } else if (kind === 'star') {
        color = '#ffe98a';
      } else {
        color = pick(PLUSH_COLORS);
      }
      toys.push({
        kind: kind,
        x: x,
        y: y,
        vx: rand(-24, 24),
        vy: 0,
        r: r,
        color: color,
        weight: def.weight * (0.9 + r / 90),
        value: def.value,
        held: false,
        ph: rand(0, TAU),
        angle: rand(-0.25, 0.25),
        blink: 0,
        alive: true
      });
    }

    function wavePlan(w) {
      var plan = [];
      var n = 11 + Math.min(4, w - 1);
      for (var i = 0; i < n; i++) {
        plan.push('plush');
      }
      if (w >= 2) {
        plan.push('gold');
        plan.push('gift');
      }
      if (w >= 3) {
        plan.push('bomb');
      }
      if (w >= 4) {
        plan.push('star');
      }
      if (w >= 5) {
        plan.push('bomb');
      }
      if (w >= 6) {
        plan.push('gold');
      }
      for (var j = plan.length - 1; j > 0; j--) {
        var k = randInt(0, j);
        var tmp = plan[j];
        plan[j] = plan[k];
        plan[k] = tmp;
      }
      return plan;
    }

    function fillBin() {
      var kept = [];
      for (var i = 0; i < toys.length; i++) {
        if (toys[i].held) {
          kept.push(toys[i]);
        }
      }
      toys.length = 0;
      for (var k = 0; k < kept.length; k++) {
        toys.push(kept[k]);
      }

      var plan = wavePlan(wave);
      var cols = 6;
      var span = BIN_R - BIN_L - 70;
      for (var s = 0; s < plan.length; s++) {
        var cx = BIN_L + 35 + (s % cols) * (span / (cols - 1));
        var cy = FLOOR_Y - 70 - Math.floor(s / cols) * 16;
        spawnToy(
          plan[s],
          clamp(cx + rand(-9, 9), BIN_L + 22, BIN_R - 22),
          cy
        );
      }
      for (var settle = 0; settle < 110; settle++) {
        stepToys(1 / 60);
      }
    }

    function stepToys(dt) {
      var i;
      var t;
      for (i = 0; i < toys.length; i++) {
        t = toys[i];
        if (t.held || t.chuting) {
          continue;
        }
        t.vy += 1250 * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        t.vx *= (1 - 1.8 * dt);
        if (t.x - t.r < BIN_L) {
          t.x = BIN_L + t.r;
          t.vx = Math.abs(t.vx) * 0.35;
        } else if (t.x + t.r > BIN_R) {
          t.x = BIN_R - t.r;
          t.vx = -Math.abs(t.vx) * 0.35;
        }
        if (t.y + t.r > FLOOR_Y) {
          t.y = FLOOR_Y - t.r;
          if (t.vy > 70) {
            t.vy = -t.vy * 0.2;
          } else {
            t.vy = 0;
          }
          t.vx *= 0.86;
        }
      }

      for (var pass = 0; pass < 2; pass++) {
        for (i = 0; i < toys.length; i++) {
          var a = toys[i];
          if (a.held || a.chuting) {
            continue;
          }
          for (var j = i + 1; j < toys.length; j++) {
            var b = toys[j];
            if (b.held || b.chuting) {
              continue;
            }
            var dx = b.x - a.x;
            var dy = b.y - a.y;
            var d = Math.sqrt(dx * dx + dy * dy) || 0.01;
            var overlap = a.r + b.r - d;
            if (overlap > 0) {
              var nx = dx / d;
              var ny = dy / d;
              var push = overlap * 0.5;
              a.x -= nx * push;
              a.y -= ny * push;
              b.x += nx * push;
              b.y += ny * push;
              if (a.y + a.r > FLOOR_Y) {
                a.y = FLOOR_Y - a.r;
              }
              if (b.y + b.r > FLOOR_Y) {
                b.y = FLOOR_Y - b.r;
              }
              a.x = clamp(a.x, BIN_L + a.r, BIN_R - a.r);
              b.x = clamp(b.x, BIN_L + b.r, BIN_R - b.r);
            }
          }
        }
      }
    }

    function updateToys(dt) {
      stepToys(dt);
      for (var i = 0; i < toys.length; i++) {
        var t = toys[i];
        if (!t.held) {
          t.ph += dt;
        }
        t.blink = (Math.sin(t.ph * 1.3 + t.r) > 0.97) ? 1 : 0;
      }
    }

    /* ---------------- 8-9. 점수 · 코인 · 콤보 ---------------- */
    function addCoin(n) {
      var left = MAX_COINS - runCoins;
      var give = Math.min(n, left);
      if (give <= 0) {
        return;
      }
      runCoins += give;
      for (var i = 0; i < give; i++) {
        try {
          if (typeof A.addCoins === 'function') {
            A.addCoins(1);
          }
        } catch (e) {
          /* 무시 */
        }
      }
    }

    function startFever() {
      fever = true;
      feverTimer = FEVER_TIME;
      feverPulse = 0;
      flashWhite = 0.5;
      shake = Math.max(shake, 12);
      banner('🔥 FEVER TIME', 1.4);
      sfx('fever');
      shockRing(clawX, CLAW_REST_Y + 40, 24, '#ff4fd8', 1.0);
      shockRing(clawX, CLAW_REST_Y + 40, 14, '#38f2ff', 0.8);
      confettiBurst(clawX, CLAW_REST_Y + 60, 26);
    }

    function updateCombo(dt) {
      if (fever) {
        feverTimer -= dt;
        feverPulse += dt;
        comboTimer = 2.8;
        if (feverTimer <= 0) {
          fever = false;
          feverTimer = 0;
          combo = 0;
          mult = 1;
          comboTimer = 0;
          flashWhite = 0.35;
          banner('FEVER END', 1.0);
          sfx('hit');
        }
        return;
      }
      if (comboTimer > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) {
          comboTimer = 0;
          combo = 0;
          mult = 1;
        }
      }
    }

    function breakCombo() {
      if (fever) {
        comboTimer = 2.8;
        return;
      }
      combo = 0;
      mult = 1;
      comboTimer = 0;
    }

    function nextWave() {
      wave += 1;
      attempts += 1;
      fillBin();
      banner('WAVE ' + wave, 1.5);
      sfx('combo');
      addText(VW * 0.5, 300, '+1 시도', '#8ef4ff', 17, 1.1);
    }

    function gripChance(toy) {
      var g = 0.94;
      g += fever ? 0.14 : 0;
      g += Math.min(combo, 6) * 0.015;
      g += starBoost ? 0.35 : 0;
      g -= toy.weight * 0.12;
      g -= crisis.active ? 0.12 : 0;
      if (toy.kind === 'bomb') {
        g += 0.25;
      }
      return clamp(g, 0.06, 0.96);
    }

    /* ---------------- 8-10. 집게 단계 ---------------- */
    function tryDrop() {
      if (!playing || paused || gameOver) {
        return;
      }
      if (phase !== 'aim' || attempts <= 0) {
        return;
      }
      attempts -= 1;
      phase = 'drop';
      phaseT = 0;
      clawOpen = 1;
      sfx('tap');
    }

    function grabAttempt(toy) {
      phase = 'grab';
      phaseT = 0;
      grabTarget = toy;
      clawOpen = 1;
    }

    function resolveGrab() {
      var toy = grabTarget;
      grabTarget = null;
      clawOpen = 0;

      if (!toy) {
        phase = 'return';
        phaseT = 0;
        breakCombo();
        addText(clawX, clawY - 18, 'MISS', '#8ea6c8', 18, 0.9);
        sparkBurst(clawX, clawY + 20, '#7f96ad', 5);
        sfx('tap');
        return;
      }

      if (Math.random() < gripChance(toy)) {
        starBoost = false;
        toy.held = true;
        held = toy;
        phase = 'lift';
        phaseT = 0;
        midAirChecked = false;
        shake = Math.max(shake, 4);
        shockRing(toy.x, toy.y, toy.r, toy.color, 0.45);
        addText(clawX, clawY - 20, 'GRAB!', '#ffd23f', 19, 0.8);
        sfx('tap');
      } else {
        starBoost = false;
        toy.vx = rand(-90, 90);
        toy.vy = -140;
        phase = 'return';
        phaseT = 0;
        breakCombo();
        addText(clawX, clawY - 20, 'MISS', '#ff8fb1', 19, 0.9);
        sparkBurst(toy.x, toy.y - toy.r, '#ff8fb1', 8);
        sfx('hit');
      }
    }

    function dropHeld() {
      if (!held) {
        return;
      }
      var toy = held;
      toy.held = false;
      toy.vy = -60;
      toy.vx = rand(-70, 70);
      held = null;
      phase = 'return';
      phaseT = 0;
      breakCombo();
      addText(toy.x, toy.y - toy.r - 6, '놓쳤다!', '#ff8fb1', 16, 0.9);
      sparkBurst(toy.x, toy.y, toy.color, 6);
      shake = Math.max(shake, 6);
      sfx('hit');
    }

    function deliverPrize(toy) {
      if (!toy) {
        return;
      }
      if (toy.kind === 'bomb') {
        explodeBomb(toy);
        return;
      }
      var gain = (toy.value + toy.r * 4) * mult * (fever ? 1.5 : 1);
      score += Math.round(gain);
      combo += 1;
      comboTimer = 7;
      mult = 1 + Math.min(combo, 10) * 0.2;

      successes += 1;
      addCoin(toy.kind === 'gold' ? 3 : 1);

      if (toy.kind === 'gift') {
        attempts += 3;
        addText(CHUTE_X - 40, 620, '+3 시도', '#8ef4ff', 17, 1.2);
      }
      if (toy.kind === 'star') {
        starBoost = true;
      }

      lastPrize = { kind: toy.kind, color: toy.color, r: Math.min(toy.r, 18), t: 0 };
      addText(CHUTE_X - 30, 620, '+' + Math.round(gain),
        toy.kind === 'gold' ? '#ffd23f' : '#eaf7ff', 20, 1.0);
      confettiBurst(CHUTE_X, FLOOR_Y - 10, toy.kind === 'gold' ? 26 : 14);
      shockRing(CHUTE_X, FLOOR_Y - 8, 16, toy.color, 0.7);
      shake = Math.max(shake, toy.kind === 'gold' ? 9 : 5);
      sfx('score');

      if (!fever && combo >= FEVER_COMBO) {
        startFever();
      }
      if (successes % 5 === 0) {
        wavePending = true;
      }
    }

    function explodeBomb(toy) {
      shake = Math.max(shake, 16);
      flashWhite = 0.6;
      hitFlash = 1;
      attempts = Math.max(0, attempts - 1);
      breakCombo();
      addText(CHUTE_X - 40, 600, 'BOOM! -1', '#ff6b6b', 22, 1.2);
      sparkBurst(toy.x, toy.y, '#ff6b6b', 26);
      sparkBurst(toy.x, toy.y, '#ffd23f', 14);
      shockRing(toy.x, toy.y, 10, '#ff6b6b', 1.1);
      sfx('over');
    }

    /* ---------------- 8-11. 단계별 업데이트 ---------------- */
    function updateClaw(dt) {
      var i;
      var t;

      if (phase === 'aim') {
        if (keys.left || press.left) {
          targetX -= 330 * dt;
        }
        if (keys.right || press.right) {
          targetX += 330 * dt;
        }
        targetX = clamp(targetX, CLAW_MIN_X, CLAW_MAX_X);
        clawX = lerp(clawX, targetX, 1 - Math.pow(0.00002, dt));
        swayX = 0;
        clawOpen = 0.25 + Math.sin(animT * 2.4) * 0.06;
        clawY = lerp(clawY, CLAW_REST_Y, 1 - Math.pow(0.0005, dt));
        return;
      }

      if (phase === 'drop') {
        phaseT += dt;
        clawY += DROP_SPEED * dt;
        clawOpen = 1;
        var best = null;
        var bestD = 1e9;
        for (i = 0; i < toys.length; i++) {
          t = toys[i];
          if (t.held) {
            continue;
          }
          var top = t.y - t.r * 0.72;
          if (clawY + 10 >= top && Math.abs(clawX - t.x) <= t.r * 0.82) {
            var d = Math.abs(clawX - t.x);
            if (d < bestD) {
              bestD = d;
              best = t;
            }
          }
        }
        if (best) {
          clawY = best.y - best.r * 0.72 - 4;
          grabAttempt(best);
          return;
        }
        if (clawY >= FLOOR_Y - 44) {
          clawY = FLOOR_Y - 44;
          grabAttempt(null);
        }
        return;
      }

      if (phase === 'grab') {
        phaseT += dt;
        clawOpen = lerp(clawOpen, 0, 1 - Math.pow(0.001, dt));
        if (phaseT >= 0.26) {
          resolveGrab();
        }
        return;
      }

      if (phase === 'lift') {
        phaseT += dt;
        clawY -= LIFT_SPEED * dt;
        var climb = clamp((clawY - CLAW_REST_Y) / 260, 0, 1);
        swayX = Math.sin(phaseT * 6.4) * (4 + (held ? held.weight : 1) * 3.4) * climb;
        if (held) {
          held.x = clawX + swayX;
          held.y = clawY + 30 + held.r * 0.1;
        }
        if (!midAirChecked && clawY < (CLAW_REST_Y + FLOOR_Y) * 0.5) {
          midAirChecked = true;
          var slip = 0.10 + (held ? held.weight * 0.05 : 0) - (fever ? 0.08 : 0);
          if (Math.random() < slip) {
            dropHeld();
            return;
          }
        }
        if (clawY <= CLAW_REST_Y) {
          clawY = CLAW_REST_Y;
          swayX = 0;
          phase = 'carry';
          phaseT = 0;
        }
        return;
      }

      if (phase === 'carry') {
        phaseT += dt;
        var dx = CHUTE_X - clawX;
        var step = CARRY_SPEED * dt;
        if (Math.abs(dx) <= step) {
          clawX = CHUTE_X;
          phase = 'release';
          phaseT = 0;
        } else {
          clawX += Math.sign(dx) * step;
        }
        swayX = Math.sin(phaseT * 5.2) * 2.6;
        if (held) {
          held.x = clawX + swayX;
          held.y = clawY + 30 + held.r * 0.1;
        }
        return;
      }

      if (phase === 'release') {
        phaseT += dt;
        clawOpen = lerp(clawOpen, 1, 1 - Math.pow(0.0004, dt));
        if (held) {
          held.held = false;
          held.chuting = true;
          held.vy = 260;
          held.vx = 0;
          held.x = CHUTE_X;
          var released = held;
          held = null;
          phase = 'dropPrize';
          phaseT = 0;
          grabTarget = released;
        }
        return;
      }

      if (phase === 'dropPrize') {
        phaseT += dt;
        var prize = grabTarget;
        if (prize) {
          prize.vy += 1500 * dt;
          prize.y += prize.vy * dt;
          if (prize.y > FLOOR_Y + 26) {
            prize.alive = false;
            grabTarget = null;
            deliverPrize(prize);
            for (var r = toys.length - 1; r >= 0; r--) {
              if (!toys[r].alive) {
                toys.splice(r, 1);
              }
            }
            if (wavePending) {
              wavePending = false;
              nextWave();
            }
            phase = 'return';
            phaseT = 0;
          }
        } else {
          phase = 'return';
          phaseT = 0;
        }
        return;
      }

      if (phase === 'return') {
        phaseT += dt;
        clawOpen = lerp(clawOpen, 0.3, 1 - Math.pow(0.05, dt));
        clawY = lerp(clawY, CLAW_REST_Y, 1 - Math.pow(0.02, dt));
        clawX = lerp(clawX, clamp(clawX, CLAW_MIN_X, CLAW_MAX_X), 0.2);
        swayX = 0;
        if (Math.abs(clawY - CLAW_REST_Y) < 2.5 && phaseT > 0.2) {
          clawY = CLAW_REST_Y;
          phase = 'aim';
          phaseT = 0;
          targetX = clawX;
          if (attempts <= 0) {
            endGame();
          }
        }
      }
    }

    function updateCrisis(dt) {
      if (!crisis.active) {
        if (wave >= 2 && !gameOver) {
          crisis.next -= dt;
          if (crisis.next <= 0) {
            crisis.active = true;
            crisis.t = 4.6;
            crisis.sparkT = 0;
            banner('⚡ 과부하!', 1.4);
            shake = Math.max(shake, 10);
            flashWhite = 0.25;
            sfx('hit');
          }
        }
        return;
      }
      crisis.t -= dt;
      crisis.sparkT -= dt;
      if (crisis.sparkT <= 0) {
        crisis.sparkT = rand(0.1, 0.26);
        var sx = rand(GLASS.x + 30, GLASS.x + GLASS.w - 30);
        sparkBurst(sx, rand(230, 640), pick(['#ffd23f', '#38f2ff']), 3);
        shake = Math.max(shake, 3);
      }
      if (crisis.t <= 0) {
        crisis.active = false;
        crisis.next = rand(17, 27);
      }
    }

    /* ---------------- 8-12. 판 시작/종료 ---------------- */
    function resetRun() {
      score = 0;
      combo = 0;
      mult = 1;
      comboTimer = 0;
      fever = false;
      feverTimer = 0;
      feverPulse = 0;
      attempts = START_ATTEMPTS;
      runCoins = 0;
      wave = 1;
      successes = 0;
      starBoost = false;
      wavePending = false;

      phase = 'aim';
      phaseT = 0;
      clawX = VW * 0.5;
      targetX = VW * 0.5;
      clawY = CLAW_REST_Y;
      clawOpen = 0.25;
      swayX = 0;
      grabTarget = null;
      held = null;
      lastPrize = null;
      midAirChecked = false;

      shake = 0;
      shakeX = 0;
      shakeY = 0;
      flashWhite = 0;
      hitFlash = 0;
      bannerT = 1.4;
      bannerText = 'WAVE 1';

      toys.length = 0;
      particles.length = 0;
      rings.length = 0;
      texts.length = 0;

      crisis.active = false;
      crisis.t = 0;
      crisis.next = rand(18, 26);
      crisis.sparkT = 0;

      gameOver = false;
      paused = false;

      fillBin();
    }

    function startGame() {
      ensureAudio();
      resetRun();
      started = true;
      playing = true;
      startVeil.hidden = true;
      overVeil.hidden = true;
      try {
        if (typeof A.addPlay === 'function') {
          A.addPlay();
        }
      } catch (e) {
        /* 무시 */
      }
      sfx('tap');
    }

    function endGame() {
      if (gameOver) {
        return;
      }
      gameOver = true;
      playing = false;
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
      overCoin.textContent = runCoins + ' / ' + MAX_COINS;
      overMsg.textContent = score > prevBest && score > 0
        ? '최고 기록! 집게가 아직 예열 중입니다.'
        : '인형이 미끄러워도, 집게는 다시 내려갑니다.';
      overVeil.hidden = false;
      flashWhite = 0.4;
    }

    /* ---------------- 8-13. 입력 ---------------- */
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

    function toVirtual(ev) {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        return { x: VW * 0.5, y: VH * 0.5 };
      }
      return {
        x: clamp((ev.clientX - rect.left) / rect.width * VW, 0, VW),
        y: clamp((ev.clientY - rect.top) / rect.height * VH, 0, VH)
      };
    }

    var BTN = {
      left: { x: 50, y: 830, r: 19 },
      right: { x: 96, y: 830, r: 19 },
      drop: { x: 240, y: 812, w: 170, h: 36 }
    };

    function inCircle(p, c) {
      return dist(p.x, p.y, c.x, c.y) <= c.r + 8;
    }

    function inRect(p, r) {
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }

    function onPointerDown(ev) {
      if (playing && paused && !gameOver) {
        paused = false;
        lastTs = 0;
        if (ev.cancelable) {
          ev.preventDefault();
        }
        return;
      }
      if (!playing || paused || gameOver) {
        return;
      }
      if (ev.pointerType === 'mouse' && ev.button !== 0) {
        return;
      }
      ensureAudio();
      var p = toVirtual(ev);

      if (inRect(p, BTN.drop)) {
        tryDrop();
        return;
      }
      if (inCircle(p, BTN.left)) {
        press.left = true;
        return;
      }
      if (inCircle(p, BTN.right)) {
        press.right = true;
        return;
      }
      if (p.y < 806) {
        targetX = clamp(p.x, CLAW_MIN_X, CLAW_MAX_X);
        clawX = lerp(clawX, targetX, 0.55);
      }
      if (ev.cancelable) {
        ev.preventDefault();
      }
    }

    function onPointerMove(ev) {
      if (!playing || paused || gameOver) {
        return;
      }
      if (ev.pointerType === 'mouse' && ev.buttons === 0) {
        return;
      }
      var p = toVirtual(ev);
      if (p.y < 806) {
        targetX = clamp(p.x, CLAW_MIN_X, CLAW_MAX_X);
      }
    }

    function onPointerUp() {
      press.left = false;
      press.right = false;
    }

    function onKeyDown(ev) {
      if (isTypingTarget(document.activeElement)) {
        return;
      }
      var k = ev.key;
      if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        if (playing && !paused && !gameOver) {
          ensureAudio();
          tryDrop();
          if (ev.cancelable) {
            ev.preventDefault();
          }
        } else if (!started || gameOver) {
          startGame();
        }
        return;
      }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        keys.left = true;
        if (ev.cancelable) {
          ev.preventDefault();
        }
        return;
      }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        keys.right = true;
        if (ev.cancelable) {
          ev.preventDefault();
        }
        return;
      }
      if (k === 'Escape' || k === 'p' || k === 'P') {
        if (playing && !gameOver) {
          paused = !paused;
        }
        if (ev.cancelable) {
          ev.preventDefault();
        }
      }
    }

    function onKeyUp(ev) {
      var k = ev.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        keys.left = false;
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        keys.right = false;
      }
    }

    function onVisibility() {
      if (document.hidden && playing && !gameOver) {
        paused = true;
        press.left = false;
        press.right = false;
      }
    }

    function onStartClick() {
      ensureAudio();
      startGame();
    }

    function onRestartClick() {
      ensureAudio();
      startGame();
    }

    /* ---------------- 8-14. 루트 업데이트 ---------------- */
    function update(dt) {
      animT += dt;
      if (paused) {
        return;
      }
      if (!started) {
        updateFx(dt);
        updateShake(dt);
        return;
      }
      if (gameOver) {
        updateFx(dt);
        updateShake(dt);
        return;
      }

      updateToys(dt);
      updateClaw(dt);
      if (lastPrize) {
        lastPrize.t += dt;
      }
      updateCrisis(dt);
      updateCombo(dt);
      updateFx(dt);
      updateShake(dt);

      if (bannerT > 0) {
        bannerT -= dt;
      }
    }

    /* ---------------- 8-15. 그리기 : 배경 아케이드 홀 ---------------- */
    var HALL = (function () {
      var rnd = lcg(0x1CE1);
      var bokeh = [];
      var i;
      for (i = 0; i < 16; i++) {
        bokeh.push({
          x: rnd() * VW,
          y: 60 + rnd() * 700,
          r: 20 + rnd() * 70,
          c: rnd() < 0.5 ? '#ff4fd8' : '#38f2ff',
          a: 0.03 + rnd() * 0.06,
          ph: rnd() * TAU
        });
      }
      var signs = [];
      for (i = 0; i < 5; i++) {
        signs.push({
          x: 20 + rnd() * 400,
          y: 40 + rnd() * 90,
          w: 40 + rnd() * 70,
          h: 10 + rnd() * 14,
          c: rnd() < 0.5 ? '#ff6b8a' : '#8ef4ff'
        });
      }
      return { bokeh: bokeh, signs: signs };
    })();

    function drawHall(t) {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#0a0518');
      g.addColorStop(0.45, '#120a26');
      g.addColorStop(1, '#05030d');
      ctx.fillStyle = g;
      ctx.fillRect(-50, -50, VW + 100, VH + 100);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < HALL.bokeh.length; i++) {
        var b = HALL.bokeh[i];
        var pulse = 0.7 + 0.3 * Math.sin(t * 1.2 + b.ph);
        var bg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        bg.addColorStop(0, rgba(b.c, b.a * pulse));
        bg.addColorStop(1, rgba(b.c, 0));
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      for (var s = 0; s < HALL.signs.length; s++) {
        var sg = HALL.signs[s];
        ctx.fillStyle = rgba(sg.c, 0.18 + 0.1 * Math.abs(Math.sin(t * 1.6 + s)));
        roundRect(ctx, sg.x, sg.y, sg.w, sg.h, sg.h * 0.5);
        ctx.fill();
      }

      /* 바닥 반사 */
      var floorG = ctx.createLinearGradient(0, 780, 0, VH);
      floorG.addColorStop(0, 'rgba(56,242,255,0.05)');
      floorG.addColorStop(1, 'rgba(56,242,255,0)');
      ctx.fillStyle = floorG;
      ctx.fillRect(0, 780, VW, VH - 780);
    }

    /* ---------------- 8-16. 그리기 : 게임 월드 ---------------- */
    function drawAimGuide() {
      if (phase !== 'aim' || gameOver || !playing) {
        return;
      }
      ctx.save();
      ctx.strokeStyle = rgba('#8ef4ff', 0.16);
      ctx.lineWidth = 1.4;
      if (ctx.setLineDash) {
        ctx.setLineDash([6, 9]);
      }
      ctx.beginPath();
      ctx.moveTo(clawX, RAIL_Y + 20);
      ctx.lineTo(clawX, FLOOR_Y - 6);
      ctx.stroke();
      if (ctx.setLineDash) {
        ctx.setLineDash([]);
      }
      ctx.fillStyle = rgba('#8ef4ff', 0.35);
      ctx.beginPath();
      ctx.ellipse(clawX, FLOOR_Y - 4, 14, 4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawToys() {
      for (var i = 0; i < toys.length; i++) {
        var t = toys[i];
        if (t.held) {
          continue;
        }
        var tilt = t.angle + Math.sin(t.ph * 1.4) * 0.04;
        drawPlush(ctx, t.x, t.y, t.r, t.kind, t.color, {
          t: animT,
          angle: tilt,
          blink: t.blink,
          glow: fever ? 16 : 10,
          alpha: 1
        });
      }
    }

    function drawHeldToy() {
      if (!held) {
        return;
      }
      drawPlush(ctx, held.x, held.y, held.r, held.kind, held.color, {
        t: animT,
        angle: swayX * 0.02 + Math.sin(animT * 8) * 0.04,
        blink: 0,
        glow: 18,
        alpha: 1
      });
    }

    function drawFx() {
      var i;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k = 1 - r.life / r.max;
        ctx.strokeStyle = rgba(r.color, (1 - k) * 0.7);
        ctx.lineWidth = Math.max(0.6, r.w * (1 - k));
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.cur, 0, TAU);
        ctx.stroke();
      }
      for (i = 0; i < particles.length; i++) {
        var p = particles[i];
        if (!p) {
          continue;
        }
        var pk = clamp(p.life / p.max, 0, 1);
        if (p.kind === 'confetti') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.life * 9);
          ctx.fillStyle = rgba(p.color, pk);
          ctx.fillRect(-p.size * 0.5, -p.size, p.size, p.size * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = rgba(p.color, 0.9 * pk);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.35 + pk * 0.65), 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      for (i = 0; i < texts.length; i++) {
        var tx = texts[i];
        var tk = clamp(tx.life / tx.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = tk;
        ctx.font = '800 ' + Math.round(tx.size * (1 + (1 - tk) * 0.15)) + 'px system-ui,sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = tx.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }
    }

    function drawWorld() {
      ctx.fillStyle = '#05030d';
      ctx.fillRect(-50, -50, VW + 100, VH + 100);

      drawHall(animT);
      drawCabinetBack(ctx, animT, fever ? 0.8 : 0);
      drawToys();
      drawAimGuide();
      drawHeldToy();
      drawClaw(ctx, clawX + swayX, clawY, clawOpen, !!held, animT);
      drawCabinetFront(ctx, animT, fever ? 0.8 : 0, lastPrize);
      drawFx();
    }

    /* ---------------- 8-17. 그리기 : HUD ---------------- */
    function drawHud() {
      if (!started) {
        return;
      }
      ctx.save();
      ctx.textBaseline = 'alphabetic';

      ctx.textAlign = 'left';
      ctx.font = '600 10px system-ui,sans-serif';
      ctx.fillStyle = rgba('#ffb3e3', 0.82);
      ctx.fillText('SCORE', 20, 28);
      ctx.font = '800 27px ui-monospace,Menlo,monospace';
      ctx.fillStyle = '#eaf7ff';
      ctx.shadowColor = rgba('#ff4fd8', 0.7);
      ctx.shadowBlur = 12;
      ctx.fillText(String(score), 20, 56);
      ctx.shadowBlur = 0;

      ctx.textAlign = 'right';
      ctx.font = '600 10px system-ui,sans-serif';
      ctx.fillStyle = rgba('#8ee9ff', 0.82);
      ctx.fillText('BEST', VW - 20, 28);
      ctx.font = '700 15px ui-monospace,Menlo,monospace';
      ctx.fillStyle = rgba('#c9f6ff', 0.92);
      ctx.fillText(String(best), VW - 20, 48);

      ctx.textAlign = 'center';
      ctx.font = '700 11px system-ui,sans-serif';
      ctx.fillStyle = rgba('#ffd9f2', 0.9);
      ctx.fillText('WAVE ' + wave, VW * 0.5, 28);

      /* 시도권 */
      ctx.save();
      ctx.translate(24, 82);
      ctx.strokeStyle = attempts > 0 ? '#ffd23f' : '#7f96ad';
      ctx.lineWidth = 1.6;
      roundRect(ctx, -9, -8, 18, 15, 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 7);
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.font = '700 14px ui-monospace,Menlo,monospace';
      ctx.fillStyle = attempts > 0 ? '#ffd23f' : '#ff8fb1';
      ctx.fillText('x' + attempts, 40, 87);

      /* 코인 */
      ctx.textAlign = 'left';
      ctx.font = '700 12px ui-monospace,Menlo,monospace';
      ctx.fillStyle = rgba('#ffd23f', 0.85);
      ctx.fillText('🪙 ' + runCoins + '/' + MAX_COINS, 84, 87);

      /* 콤보 */
      if (combo > 0) {
        var ck = clamp(comboTimer / 2.8, 0, 1);
        ctx.textAlign = 'center';
        ctx.font = '900 ' + Math.round(30 * (fever ? 1 + Math.sin(feverPulse * 8) * 0.07 : 1)) +
          'px system-ui,sans-serif';
        ctx.fillStyle = fever ? '#ffd23f' : '#8ef4ff';
        ctx.shadowColor = fever ? '#ff4fd8' : '#38f2ff';
        ctx.shadowBlur = 18;
        ctx.fillText('x' + combo, VW * 0.5, 66);
        ctx.shadowBlur = 0;
        ctx.font = '700 10px system-ui,sans-serif';
        ctx.fillStyle = rgba('#eaf7ff', 0.8);
        ctx.fillText('MULTI ' + mult.toFixed(2), VW * 0.5, 84);

        ctx.fillStyle = rgba('#38f2ff', 0.16);
        ctx.fillRect(VW * 0.5 - 56, 92, 112, 3);
        ctx.fillStyle = fever ? rgba('#ffd23f', 0.85) : rgba('#38f2ff', 0.7);
        ctx.fillRect(VW * 0.5 - 56, 92, 112 * ck, 3);
      }

      if (fever) {
        var fk = clamp(feverTimer / FEVER_TIME, 0, 1);
        ctx.fillStyle = rgba('#ff4fd8', 0.2);
        ctx.fillRect(VW * 0.5 - 70, 98, 140, 4);
        var fg = ctx.createLinearGradient(VW * 0.5 - 70, 0, VW * 0.5 + 70, 0);
        fg.addColorStop(0, '#ff4fd8');
        fg.addColorStop(1, '#ffd23f');
        ctx.fillStyle = fg;
        ctx.fillRect(VW * 0.5 - 70, 98, 140 * fk, 4);
      }

      if (starBoost) {
        ctx.textAlign = 'right';
        ctx.font = '700 11px system-ui,sans-serif';
        ctx.fillStyle = '#ffe98a';
        ctx.fillText('★ 다음 집기 보정', VW - 20, 68);
      }

      ctx.restore();
    }

    function drawBanner() {
      if (bannerT <= 0 || !bannerText) {
        return;
      }
      var alpha = clamp(bannerT * 1.6, 0, 1);
      var grow = 1 + Math.max(0, bannerT - 1.2) * 0.1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.round(28 * grow) + 'px system-ui,sans-serif';
      ctx.fillStyle = '#eaf7ff';
      ctx.shadowColor = '#ff4fd8';
      ctx.shadowBlur = 22;
      ctx.fillText(bannerText, VW * 0.5, 300);
      ctx.restore();
    }

    function drawControls() {
      var barY = 806;
      ctx.save();
      ctx.fillStyle = 'rgba(8,5,18,0.94)';
      ctx.fillRect(0, barY, VW, VH - barY);
      ctx.strokeStyle = rgba('#ff4fd8', 0.3);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, barY);
      ctx.lineTo(VW, barY);
      ctx.stroke();

      /* 좌우 버튼 */
      var btns = [
        { c: BTN.left, dir: -1, on: press.left || keys.left },
        { c: BTN.right, dir: 1, on: press.right || keys.right }
      ];
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        ctx.fillStyle = b.on ? rgba('#38f2ff', 0.28) : rgba('#38f2ff', 0.1);
        ctx.beginPath();
        ctx.arc(b.c.x, b.c.y, b.c.r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = rgba('#8ef4ff', b.on ? 0.95 : 0.5);
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = b.on ? '#ffffff' : rgba('#bfefff', 0.85);
        ctx.beginPath();
        ctx.moveTo(b.c.x + b.dir * 6, b.c.y - 7);
        ctx.lineTo(b.c.x + b.dir * 6, b.c.y + 7);
        ctx.lineTo(b.c.x - b.dir * 5, b.c.y);
        ctx.closePath();
        ctx.fill();
      }

      /* 드롭 버튼 */
      var canDrop = phase === 'aim' && attempts > 0 && !paused && !gameOver;
      var dr = BTN.drop;
      var grad = ctx.createLinearGradient(dr.x, 0, dr.x + dr.w, 0);
      if (canDrop) {
        grad.addColorStop(0, '#ff4fd8');
        grad.addColorStop(0.6, '#ff9ee8');
        grad.addColorStop(1, '#38f2ff');
      } else {
        grad.addColorStop(0, 'rgba(120,110,140,0.35)');
        grad.addColorStop(1, 'rgba(70,64,90,0.35)');
      }
      ctx.fillStyle = grad;
      roundRect(ctx, dr.x, dr.y, dr.w, dr.h, 12);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 15px system-ui,sans-serif';
      ctx.fillStyle = canDrop ? '#170617' : 'rgba(230,235,245,0.45)';
      ctx.fillText('DROP', dr.x + dr.w * 0.5, dr.y + dr.h * 0.5);

      ctx.restore();
    }

    function drawFeverBorder() {
      if (!fever) {
        return;
      }
      var pulse = 0.5 + 0.5 * Math.abs(Math.sin(feverPulse * 4.6));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = rgba('#ff4fd8', 0.3 + pulse * 0.36);
      ctx.lineWidth = 10;
      ctx.shadowColor = '#ff4fd8';
      ctx.shadowBlur = 24;
      roundRect(ctx, 5, 5, VW - 10, VH - 10, 18);
      ctx.stroke();
      ctx.strokeStyle = rgba('#38f2ff', 0.16 + pulse * 0.26);
      ctx.lineWidth = 3;
      roundRect(ctx, 12, 12, VW - 24, VH - 24, 14);
      ctx.stroke();
      ctx.restore();
    }

    function drawOverlays() {
      if (hitFlash > 0.001) {
        var g = ctx.createRadialGradient(VW * 0.5, VH * 0.5, VH * 0.22, VW * 0.5, VH * 0.5, VH * 0.78);
        g.addColorStop(0, 'rgba(255,45,85,0)');
        g.addColorStop(1, rgba('#ff2d55', 0.45 * hitFlash));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, VW, VH);
      }
      if (flashWhite > 0.001) {
        ctx.fillStyle = rgba('#ffffff', flashWhite * 0.45);
        ctx.fillRect(0, 0, VW, VH);
      }
      var vg = ctx.createRadialGradient(VW * 0.5, VH * 0.45, VH * 0.35, VW * 0.5, VH * 0.5, VH * 0.82);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.58)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);
    }

    function drawPauseOverlay() {
      if (!paused || !started || gameOver) {
        return;
      }
      ctx.save();
      ctx.fillStyle = 'rgba(5,3,15,0.62)';
      ctx.fillRect(0, 0, VW, VH);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 30px system-ui,sans-serif';
      ctx.fillStyle = '#eaf7ff';
      ctx.shadowColor = '#ff4fd8';
      ctx.shadowBlur = 20;
      ctx.fillText('PAUSED', VW * 0.5, VH * 0.5 - 10);
      ctx.shadowBlur = 0;
      ctx.font = '600 13px system-ui,sans-serif';
      ctx.fillStyle = rgba('#c8d8ea', 0.85);
      ctx.fillText('화면을 탭하면 계속됩니다', VW * 0.5, VH * 0.5 + 26);
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (shake > 0.05) {
        ctx.save();
        ctx.translate(shakeX, shakeY);
        drawWorld();
        ctx.restore();
      } else {
        drawWorld();
      }
      drawHud();
      drawBanner();
      drawOverlays();
      drawFeverBorder();
      drawControls();
      drawPauseOverlay();
    }

    /* ---------------- 8-18. 메인 루프 ---------------- */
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
        update(dt);
      }
      draw();
    }

    /* ---------------- 8-19. 정리 ---------------- */
    function destroy() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      startBtn.removeEventListener('click', onStartClick);
      restartBtn.removeEventListener('click', onRestartClick);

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

      toys.length = 0;
      particles.length = 0;
      rings.length = 0;
      texts.length = 0;
      held = null;
      grabTarget = null;
    }

    /* ---------------- 8-20. 초기화 ---------------- */
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);
    startBtn.addEventListener('click', onStartClick);
    restartBtn.addEventListener('click', onRestartClick);

    resize();
    startVeil.hidden = false;
    overVeil.hidden = true;

    rafId = window.requestAnimationFrame(loop);

    return {
      destroy: destroy,
      pause: function () {
        paused = true;
        press.left = false;
        press.right = false;
      },
      resume: function () {
        paused = false;
        lastTs = 0;
      },
      restart: function () {
        startGame();
      }
    };
  }

  /* ==========================================================================
   * 9. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'claw-drop',
    name: '뽑기 크레인',
    icon: '🪝',
    genre: '아케이드 · 피지컬',
    desc: '네온 뽑기방에서 집게를 옮겨 인형을 낚아 올린다. 무게와 그립, 콤보와 FEVER를 계산해 한 번의 시도로 최고 점수를 노리세요.',
    accents: ['#ff4fd8', '#38f2ff'],
    preview: preview,
    create: create,
    isNew: false
  });
})();
