/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON CORE WATERMELON MERGE  (id: watermelon-merge)
 * ----------------------------------------------------------------------------
 *  v4.3 신작 1호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  구성        : 네온 유리 탱크 안에 코어를 떨어뜨려 같은 단계끼리 합체시키는
 *                물리 퍼즐. 체리 → 블루베리 → 라임 → 레몬 → 오렌지 → 사과 →
 *                피치 → 파인애플 → 멜론 → 수박 → 스타 울트라 코어 (11단계).
 *                서브스텝 4회 충돌 해소 · 1.4초 연쇄 콤보 · FEVER TIME(7초 ×2)
 *                위험선 2.2초 경고 · SHAKE 스킬(판당 1회) · WebAudio 합체음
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

  var HUD_H = 104;
  var TANK_L = 28;
  var TANK_R = 452;
  var TANK_W = TANK_R - TANK_L;
  var TANK_TOP = 148;
  var TANK_FLOOR = 806;
  var DROP_Y = 158;
  var DEAD_Y = 236;
  var DANGER_LIMIT = 2.2;

  var GRAVITY = 1580;
  var RESTITUTION = 0.16;
  var WALL_REST = 0.28;
  var SUBSTEPS = 4;
  var MAX_BODIES = 96;
  var DROP_COOLDOWN = 0.42;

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

  /* 11단계 네온 코어 */
  var TIERS = [
    { name: '체리', emoji: '🍒', r: 16, c1: '#ff2f63', c2: '#ff9db4', txt: '#ffd0dc' },
    { name: '블루베리', emoji: '🫐', r: 22, c1: '#4a6bff', c2: '#a9bdff', txt: '#cfd9ff' },
    { name: '라임', emoji: '🍏', r: 29, c1: '#57e05a', c2: '#c3ffb8', txt: '#d6ffcd' },
    { name: '레몬', emoji: '🍋', r: 37, c1: '#f2c400', c2: '#fff3a0', txt: '#fff6c4' },
    { name: '오렌지', emoji: '🍊', r: 46, c1: '#ff8a1f', c2: '#ffd09a', txt: '#ffe0bb' },
    { name: '사과', emoji: '🍎', r: 56, c1: '#ff2f45', c2: '#ff9aa4', txt: '#ffc9cf' },
    { name: '피치', emoji: '🍑', r: 68, c1: '#ff6f9c', c2: '#ffcbd9', txt: '#ffe0e8' },
    { name: '파인애플', emoji: '🍍', r: 81, c1: '#e8a600', c2: '#ffe476', txt: '#fff0b8' },
    { name: '멜론', emoji: '🍈', r: 96, c1: '#7fe04a', c2: '#dcffb0', txt: '#e8ffcf' },
    { name: '수박', emoji: '🍉', r: 112, c1: '#1fbf6a', c2: '#ff7aa8', txt: '#ffd7e4' },
    { name: '스타 울트라', emoji: '⭐', r: 130, c1: '#8a5bff', c2: '#5ff0ff', txt: '#e6f6ff' }
  ];
  var MAX_TIER = TIERS.length - 1;

  /* 합체 점수 (tier 결과물 기준) */
  var MERGE_SCORE = [45, 90, 150, 230, 330, 460, 620, 820, 1080, 1400, 1500];
  var STAR_BONUS = 1500;

  var FONT_SM = '700 11px ' + FONT;
  var FONT_MD = '800 14px ' + FONT;
  var FONT_LG = '900 26px ' + FONT;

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

  function circle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.1, r), 0, TAU);
  }

  function easeOut(t) {
    var k = 1 - clamp(t, 0, 1);
    return 1 - k * k * k;
  }

  function easeOutBack(t) {
    var k = clamp(t, 0, 1);
    var c1 = 1.70158;
    var c3 = c1 + 1;
    return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  }

  /* 시드 난수 (배경 별 배치 고정) */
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

  function num(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString('en-US');
  }

  /* ==========================================================================
   * 2. 네온 코어 그리기 (미리보기 · 본편 공용)
   * ========================================================================== */
  var CORE_SPRITE_SCALE = 2;
  var coreSprites = {};

  /* 스프라이트 1장에 코어 한 단계를 그린다 (원점 = 코어 중심) */
  function paintCore(c2, tier, r) {
    var def = TIERS[tier];
    var TAU2 = Math.PI * 2;

    /* 외곽 네온 글로우 */
    var glow = c2.createRadialGradient(0, 0, r * 0.55, 0, 0, r * 1.45);
    glow.addColorStop(0, rgba(def.c2, 0.26));
    glow.addColorStop(0.55, rgba(def.c1, 0.11));
    glow.addColorStop(1, rgba(def.c1, 0));
    c2.fillStyle = glow;
    c2.beginPath();
    c2.arc(0, 0, r * 1.45, 0, TAU2);
    c2.fill();

    /* 본체 */
    var g = c2.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.12, 0, 0, r * 1.05);
    g.addColorStop(0, def.c2);
    g.addColorStop(0.52, mixHex(def.c1, def.c2, 0.34));
    g.addColorStop(1, def.c1);
    c2.fillStyle = g;
    c2.beginPath();
    c2.arc(0, 0, r, 0, TAU2);
    c2.fill();

    /* 유리 하이라이트 */
    c2.strokeStyle = rgba('#ffffff', 0.42);
    c2.lineWidth = Math.max(1, r * 0.055);
    c2.beginPath();
    c2.arc(0, 0, r * 0.84, Math.PI * 1.04, Math.PI * 1.52);
    c2.stroke();

    /* 네온 링 */
    c2.strokeStyle = rgba(def.c2, 0.72);
    c2.lineWidth = Math.max(1, r * 0.07);
    c2.beginPath();
    c2.arc(0, 0, r * 0.97, 0, TAU2);
    c2.stroke();

    /* 이모지 심볼 */
    if (r > 15) {
      c2.font = '900 ' + Math.round(r * 1.06) + 'px ' + FONT;
      c2.textAlign = 'center';
      c2.textBaseline = 'middle';
      c2.globalAlpha = 0.94;
      c2.fillText(def.emoji, 0, r * 0.04);
      c2.globalAlpha = 1;
    }

    /* 내부 회전 링 (고단계 강조) */
    if (tier >= 6) {
      c2.strokeStyle = rgba(def.txt, 0.5);
      c2.lineWidth = Math.max(1, r * 0.035);
      c2.setLineDash([r * 0.22, r * 0.3]);
      c2.beginPath();
      c2.arc(0, 0, r * 0.62, 0, TAU2);
      c2.stroke();
      c2.setLineDash([]);
    }
  }

  function coreSprite(tier) {
    var key = String(tier);
    if (coreSprites[key]) {
      return coreSprites[key];
    }
    var def = TIERS[tier];
    var r = def.r;
    var pad = r * 1.5;
    var size = Math.ceil(pad * 2 * CORE_SPRITE_SCALE);
    var cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    var c2 = cv.getContext('2d');
    c2.setTransform(CORE_SPRITE_SCALE, 0, 0, CORE_SPRITE_SCALE, size * 0.5, size * 0.5);
    paintCore(c2, tier, r);
    coreSprites[key] = { cv: cv, pad: pad, r: r };
    return coreSprites[key];
  }

  function drawCore(ctx, x, y, tier, r, opts) {
    var o = opts || {};
    var idx = clamp(Math.round(tier), 0, MAX_TIER);
    var sp = coreSprite(idx);
    var alpha = o.alpha === undefined ? 1 : o.alpha;
    var rot = o.rot || 0;
    var k = r / sp.r;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) {
      ctx.rotate(rot);
    }
    ctx.drawImage(sp.cv, -sp.pad * k, -sp.pad * k, sp.pad * 2 * k, sp.pad * 2 * k);
    ctx.restore();

    /* FEVER 펄스 링 (스프라이트와 별도로 살짝 덧그림) */
    if (o.pulse && o.pulse > 1.001) {
      ctx.save();
      ctx.globalAlpha = alpha * 0.5;
      ctx.strokeStyle = rgba(TIERS[idx].c2, 0.5);
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.99, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  /* ==========================================================================
   * 3. 카드 프리뷰
   * ========================================================================== */
  function preview(ctx, w, h, time) {
    var t = time || 0;
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1330');
    bg.addColorStop(0.55, '#080a1c');
    bg.addColorStop(1, '#05030f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var gy = h * 0.8;
    var gl = ctx.createLinearGradient(0, gy - h * 0.4, 0, gy);
    gl.addColorStop(0, 'rgba(56,242,255,0)');
    gl.addColorStop(1, 'rgba(56,242,255,0.09)');
    ctx.fillStyle = gl;
    ctx.fillRect(0, gy - h * 0.4, w, h * 0.4);

    /* 탱크 벽 */
    ctx.strokeStyle = 'rgba(56,242,255,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(w * 0.1, h * 0.16);
    ctx.lineTo(w * 0.1, gy);
    ctx.lineTo(w * 0.9, gy);
    ctx.lineTo(w * 0.9, h * 0.16);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,79,216,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.09);
    ctx.lineTo(w * 0.5, h * 0.16);
    ctx.stroke();

    /* 떨어지는 코어 + 바닥 코어 */
    var dropY = h * (0.18 + 0.14 * (0.5 + 0.5 * Math.sin(t * 1.3)));
    drawCore(ctx, w * 0.5, dropY, 2, Math.min(w, h) * 0.055);

    var base = [
      { x: 0.36, y: 0.72, tier: 8 },
      { x: 0.5, y: 0.755, tier: 9 },
      { x: 0.66, y: 0.72, tier: 5 },
      { x: 0.42, y: 0.62, tier: 4 },
      { x: 0.58, y: 0.6, tier: 3 }
    ];
    for (var i = 0; i < base.length; i++) {
      var b = base[i];
      var rr = Math.min(w, h) * (0.028 + b.tier * 0.0042);
      drawCore(ctx, w * b.x, h * b.y + Math.sin(t * 1.7 + i) * h * 0.004, b.tier, rr);
    }

    /* 합체 링 */
    var k = (t * 0.7) % 1;
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.65;
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(w * 0.59, h * 0.7, k * Math.min(w, h) * 0.12, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(234,247,255,0.82)';
    ctx.font = '800 ' + Math.round(h * 0.032) + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MERGE × FEVER', w * 0.5, h * 0.9);

    var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.3, w * 0.5, h * 0.5, h * 0.92);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  /* ==========================================================================
   * 4. 주입 스타일시트
   * ========================================================================== */
  var CSS_TEXT = [
    '.wmm-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
    'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    'background:#05030f;font-family:', FONT, ';}',
    '.wmm-host [hidden]{display:none !important;}',
    '.wmm-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
    'display:block;touch-action:none;}',
    '.wmm-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
    'justify-content:center;padding:16px;box-sizing:border-box;',
    'background:radial-gradient(120% 90% at 50% 0%,rgba(56,242,255,0.14),',
    'rgba(5,3,15,0.88) 55%,rgba(5,3,15,0.97));}',
    '.wmm-card{width:min(430px,100%);max-height:94%;overflow:auto;box-sizing:border-box;',
    'padding:22px 20px 18px;border-radius:22px;text-align:center;color:#e9f7ff;',
    'background:linear-gradient(165deg,rgba(10,26,48,0.97),rgba(8,4,20,0.98));',
    'border:1.5px solid rgba(56,242,255,0.5);',
    'box-shadow:0 0 32px rgba(56,242,255,0.2),0 0 60px rgba(255,79,216,0.12),',
    'inset 0 0 40px rgba(56,242,255,0.06);}',
    '.wmm-icon{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(56,242,255,0.65));}',
    '.wmm-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
    'background:linear-gradient(90deg,#7bf7a8,#38f2ff,#ff4fd8);-webkit-background-clip:text;',
    'background-clip:text;color:transparent;}',
    '.wmm-genre{margin-top:5px;font-size:10.5px;letter-spacing:2.4px;color:#8fe6ff;opacity:0.85;}',
    '.wmm-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c8d8ea;}',
    '.wmm-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;',
    'font-size:12.5px;line-height:1.7;color:#a9c2d8;}',
    '.wmm-rules li{display:flex;gap:8px;margin-bottom:3px;}',
    '.wmm-rules b{color:#7bf7a8;font-weight:700;flex:0 0 auto;}',
    '.wmm-chain{margin-top:13px;display:flex;flex-wrap:wrap;gap:3px;justify-content:center;',
    'font-size:14px;line-height:1.3;color:#9fb4c8;}',
    '.wmm-chain i{font-style:normal;opacity:0.5;}',
    '.wmm-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;',
    'width:100%;padding:14px 18px;border:0;border-radius:14px;font-size:16px;',
    'font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
    'background:linear-gradient(90deg,#7bf7a8,#38f2ff 55%,#ff4fd8);',
    'box-shadow:0 6px 24px rgba(56,242,255,0.3);}',
    '.wmm-btn:active{transform:scale(0.965);}',
    '.wmm-note{margin-top:10px;font-size:11px;line-height:1.6;color:#7f96ad;}',
    '.wmm-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
    '.wmm-stat{padding:10px 8px;border-radius:12px;background:rgba(56,242,255,0.07);',
    'border:1px solid rgba(56,242,255,0.18);}',
    '.wmm-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#9fd8e8;}',
    '.wmm-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;',
    'color:#eaf7ff;font-variant-numeric:tabular-nums;}',
    '.wmm-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;',
    'color:#ffb3e3;}',
    '.wmm-pause-ico{font-size:40px;}'
  ].join('');

  /* ==========================================================================
   * 5. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};

    /* ---------------- 5-1. DOM ---------------- */
    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-wmm-style', '1');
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
    host.className = 'wmm-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'wmm-cv';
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

    /* 시작 화면 */
    var startVeil = el('div', 'wmm-veil');
    var startCard = el('div', 'wmm-card');
    startCard.appendChild(el('div', 'wmm-icon', '🍉'));
    startCard.appendChild(el('div', 'wmm-title', '네온 코어 수박 머지'));
    startCard.appendChild(el('div', 'wmm-genre', 'NEON CORE · WATERMELON MERGE'));
    startCard.appendChild(el('div', 'wmm-desc',
      '네온 유리 탱크에 코어를 떨어뜨려 같은 단계끼리 합체시키세요. ' +
      '수박 코어 두 개가 만나면 스타 울트라 코어로 폭발하며 1,500점 보너스!'));
    var ruleList = el('ul', 'wmm-rules');
    var ruleData = [
      ['조준', '드래그로 위치 · 떼면 낙하'],
      ['합체', '같은 단계가 닿으면 다음 단계'],
      ['콤보', '1.4초 내 연속 합체 3회 → FEVER ×2'],
      ['SHAKE', '판당 1회 · 끼인 코어 흔들기']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      ruleList.appendChild(li);
    }
    startCard.appendChild(ruleList);

    var chain = el('div', 'wmm-chain');
    for (var ci = 0; ci < TIERS.length; ci++) {
      if (ci > 0) {
        chain.appendChild(el('i', '', '›'));
      }
      chain.appendChild(el('span', '', TIERS[ci].emoji));
    }
    startCard.appendChild(chain);

    var startBtn = el('button', 'wmm-btn', '▶ 코어 투입');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'wmm-note', '위험선 2.2초 초과 시 게임오버 · 한 판 최대 40코인 · 포털 일시정지 버튼'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* 결과 화면 */
    var overVeil = el('div', 'wmm-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'wmm-card');
    overCard.appendChild(el('div', 'wmm-over-title', 'TANK OVERFLOW'));
    overCard.appendChild(el('div', 'wmm-genre', 'NEON CORE · WATERMELON MERGE'));

    var stats = el('div', 'wmm-stats');
    var stScore = el('div', 'wmm-stat');
    stScore.appendChild(el('span', '', 'SCORE'));
    var overScore = el('strong', '', '0');
    stScore.appendChild(overScore);
    stats.appendChild(stScore);

    var stBest = el('div', 'wmm-stat');
    stBest.appendChild(el('span', '', 'BEST'));
    var overBest = el('strong', '', '0');
    stBest.appendChild(overBest);
    stats.appendChild(stBest);

    var stMerge = el('div', 'wmm-stat');
    stMerge.appendChild(el('span', '', 'MERGES'));
    var overMerge = el('strong', '', '0');
    stMerge.appendChild(overMerge);
    stats.appendChild(stMerge);

    var stCoin = el('div', 'wmm-stat');
    stCoin.appendChild(el('span', '', 'COINS'));
    var overCoin = el('strong', '', '0 / 40');
    stCoin.appendChild(overCoin);
    stats.appendChild(stCoin);

    overCard.appendChild(stats);
    var overMsg = el('div', 'wmm-desc', '');
    overCard.appendChild(overMsg);
    var restartBtn = el('button', 'wmm-btn', '↻ 다시 도전');
    restartBtn.type = 'button';
    overCard.appendChild(restartBtn);
    overCard.appendChild(el('div', 'wmm-note', '스타 울트라 코어를 만들면 1,500점 보너스'));
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* 일시정지 화면 */
    var pauseVeil = el('div', 'wmm-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'wmm-card');
    pauseCard.appendChild(el('div', 'wmm-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'wmm-title', '일시정지'));
    pauseCard.appendChild(el('div', 'wmm-desc', '탭하면 계속됩니다'));
    var resumeBtn = el('button', 'wmm-btn', '▶ 계속하기');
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
    var coins = 0;
    var merges = 0;
    var starMade = 0;
    var dropCount = 0;

    var bodies = [];
    var held = null;              /* 조준 중인 코어 */
    var nextTier = 0;
    var cooldown = 0;
    var aimX = VW * 0.5;
    var aiming = false;

    var combo = 0;
    var comboT = 0;
    var bestCombo = 0;
    var feverT = 0;
    var feverPulse = 0;

    var dangerT = 0;
    var dangerPhase = 0;
    var shakeSkill = 1;
    var shakeAmp = 0;
    var shakeX = 0;
    var shakeY = 0;
    var flash = 0;
    var flashColor = '#ffffff';

    var banner = null;
    var parts = [];
    var rings = [];
    var texts = [];
    var sparks = [];
    var dust = [];
    var bubbles = [];

    var stats = { biggest: 0 };

    /* 배경 별 (고정 시드) */
    var rngStars = mulberry32(20261203);
    var stars = [];
    for (var si = 0; si < 78; si++) {
      stars.push({
        x: rngStars() * VW,
        y: rngStars() * VH,
        r: 0.6 + rngStars() * 1.7,
        a: 0.14 + rngStars() * 0.5,
        ph: rngStars() * TAU,
        sp: 0.4 + rngStars() * 1.5
      });
    }
    for (var bi2 = 0; bi2 < 18; bi2++) {
      bubbles.push({
        x: rand(TANK_L + 12, TANK_R - 12),
        y: rand(TANK_TOP + 40, TANK_FLOOR - 20),
        r: rand(1.2, 3.4),
        v: rand(6, 20),
        a: rand(0.06, 0.22)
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

    function sfxMerge(tier, chain) {
      var base = 220 + tier * 52;
      blip(base, 0.16, 'triangle', 0.075, base * 1.7);
      blip(base * 2.01, 0.1, 'sine', 0.035);
      if (chain > 1) {
        blip(base * 1.5 + chain * 22, 0.12, 'square', 0.022);
      }
    }

    function sfxDrop() {
      blip(150, 0.08, 'sine', 0.05, 96);
    }

    function sfxStar() {
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (var i = 0; i < notes.length; i++) {
        (function (f, d) {
          window.setTimeout(function () {
            blip(f, 0.22, 'triangle', 0.06);
          }, d);
        })(notes[i], i * 74);
      }
    }

    function sfxShake() {
      blip(110, 0.26, 'sawtooth', 0.05, 62);
      blip(72, 0.3, 'sine', 0.05);
    }

    function sfxOver() {
      var notes = [392, 329.6, 261.6, 196];
      for (var i = 0; i < notes.length; i++) {
        (function (f, d) {
          window.setTimeout(function () {
            blip(f, 0.3, 'triangle', 0.055);
          }, d);
        })(notes[i], i * 120);
      }
    }

    /* ---------------- 5-4. 파티클 · 연출 헬퍼 ---------------- */
    function addParts(x, y, color, count, power) {
      for (var i = 0; i < count; i++) {
        var a = rand(0, TAU);
        var sp = rand(power * 0.28, power);
        parts.push({
          x: x,
          y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - power * 0.16,
          life: rand(0.32, 0.78),
          max: 0.78,
          r: rand(1.5, 4.4),
          c: color
        });
      }
    }

    function addRing(x, y, r0, r1, color, dur) {
      rings.push({
        x: x, y: y, r0: r0, r1: r1, life: dur || 0.5, max: dur || 0.5, c: color
      });
    }

    function addText(x, y, str, color, size) {
      texts.push({
        x: x, y: y, str: str, c: color || '#eaf7ff',
        size: size || 18, life: 0.95, max: 0.95, vy: -44
      });
    }

    function addSpark(x, y, color) {
      sparks.push({ x: x, y: y, life: 0.34, max: 0.34, c: color });
    }

    function addShake(amount) {
      shakeAmp = Math.min(20, shakeAmp + amount);
    }

    function addFlash(a, color) {
      flash = Math.max(flash, a);
      flashColor = color || '#ffffff';
    }

    function setBanner(text, sub, color, dur) {
      banner = {
        text: text, sub: sub || '', color: color || C.gold,
        t: 0, max: dur || 1.5
      };
    }

    function updateFx(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        p.vy += 720 * dt;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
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
        tx.vy += 42 * dt;
        tx.y += tx.vy * dt;
      }
      for (i = sparks.length - 1; i >= 0; i--) {
        sparks[i].life -= dt;
        if (sparks[i].life <= 0) {
          sparks.splice(i, 1);
        }
      }
      if (banner) {
        banner.t += dt;
        if (banner.t >= banner.max) {
          banner = null;
        }
      }
      if (flash > 0) {
        flash = Math.max(0, flash - dt * 2.6);
      }
      if (shakeAmp > 0.05) {
        shakeAmp *= Math.pow(0.0025, dt);
        shakeX = rand(-shakeAmp, shakeAmp);
        shakeY = rand(-shakeAmp, shakeAmp);
      } else {
        shakeAmp = 0;
        shakeX = 0;
        shakeY = 0;
      }
      for (i = 0; i < bubbles.length; i++) {
        var bb = bubbles[i];
        bb.y -= bb.v * dt;
        if (bb.y < TANK_TOP + 30) {
          bb.y = TANK_FLOOR - 14;
          bb.x = rand(TANK_L + 12, TANK_R - 12);
        }
      }
      if (feverT > 0) {
        feverT = Math.max(0, feverT - dt);
        feverPulse += dt * 7.2;
      }
    }

    /* ---------------- 5-5. 물리 ---------------- */
    function tierRadius(tier) {
      return TIERS[clamp(tier, 0, MAX_TIER)].r;
    }

    function makeBody(tier, x, y) {
      var r = tierRadius(tier);
      var body = {
        tier: tier,
        x: clamp(x, TANK_L + r + 1, TANK_R - r - 1),
        y: y,
        vx: 0,
        vy: 0,
        r: r,
        mass: r * r,
        rot: rand(-0.2, 0.2),
        spin: rand(-0.6, 0.6),
        age: 0,
        born: t,
        pop: 1,
        merged: false,
        dead: false,
        glow: rand(0, TAU)
      };
      return body;
    }

    function bodySpeed(b) {
      return Math.sqrt(b.vx * b.vx + b.vy * b.vy);
    }

    function integrateBody(b, h) {
      if (b.merged || b.dead) {
        return;
      }
      b.vy += GRAVITY * h;
      b.vx *= 0.9992;
      b.vy *= 0.9992;
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.rot += b.spin * h;
      b.age += h;
      if (b.pop > 0) {
        b.pop = Math.max(0, b.pop - h * 5.2);
      }

      /* 벽 */
      var minX = TANK_L + b.r;
      var maxX = TANK_R - b.r;
      if (b.x < minX) {
        b.x = minX;
        if (b.vx < 0) {
          b.vx = -b.vx * WALL_REST;
        }
        b.spin += 0.4 * h * 10;
      } else if (b.x > maxX) {
        b.x = maxX;
        if (b.vx > 0) {
          b.vx = -b.vx * WALL_REST;
        }
        b.spin -= 0.4 * h * 10;
      }

      /* 바닥 */
      var fy = TANK_FLOOR - b.r;
      if (b.y > fy) {
        b.y = fy;
        if (b.vy > 0) {
          b.vy = -b.vy * RESTITUTION;
        }
        if (Math.abs(b.vy) < 26) {
          b.vy = 0;
        }
        b.vx *= 0.9;
        b.spin *= 0.86;
      }

      /* 탱크 상단 (너무 위로 튀지 않게) */
      if (b.y < TANK_TOP + b.r * 0.4) {
        b.y = TANK_TOP + b.r * 0.4;
        if (b.vy < 0) {
          b.vy = -b.vy * 0.2;
        }
      }
    }

    function resolvePair(a, b) {
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var d2 = dx * dx + dy * dy;
      var rr = a.r + b.r;
      if (d2 >= rr * rr) {
        return;
      }
      var d = Math.sqrt(d2);
      var nx;
      var ny;
      if (d < 0.0001) {
        nx = 1;
        ny = 0;
        d = 0.0001;
      } else {
        nx = dx / d;
        ny = dy / d;
      }
      var overlap = rr - d;
      var invA = 1 / a.mass;
      var invB = 1 / b.mass;
      var invSum = invA + invB;
      if (invSum <= 0) {
        return;
      }

      /* 위치 보정 */
      var corr = overlap * 0.72;
      a.x -= nx * corr * (invA / invSum);
      a.y -= ny * corr * (invA / invSum);
      b.x += nx * corr * (invB / invSum);
      b.y += ny * corr * (invB / invSum);

      /* 법선 임펄스 */
      var rvx = b.vx - a.vx;
      var rvy = b.vy - a.vy;
      var rvn = rvx * nx + rvy * ny;
      if (rvn < 0) {
        var j = -(1 + RESTITUTION) * rvn / invSum;
        var jx = nx * j;
        var jy = ny * j;
        a.vx -= jx * invA;
        a.vy -= jy * invA;
        b.vx += jx * invB;
        b.vy += jy * invB;

        /* 접선 마찰 */
        var tx = -ny;
        var ty = nx;
        var rvt = rvx * tx + rvy * ty;
        var jt = -rvt * 0.14 / invSum;
        a.vx -= tx * jt * invA;
        a.vy -= ty * jt * invA;
        b.vx += tx * jt * invB;
        b.vy += ty * jt * invB;

        var impact = Math.abs(rvn);
        if (impact > 260) {
          addSpark((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, TIERS[Math.max(a.tier, b.tier)].c2);
        }
      }
    }

    function stepPhysics(h) {
      var i;
      var j;
      for (i = 0; i < bodies.length; i++) {
        integrateBody(bodies[i], h);
      }
      for (i = 0; i < bodies.length; i++) {
        var a = bodies[i];
        if (a.merged || a.dead) {
          continue;
        }
        for (j = i + 1; j < bodies.length; j++) {
          var b = bodies[j];
          if (b.merged || b.dead) {
            continue;
          }
          resolvePair(a, b);
        }
      }
    }

    /* ---------------- 5-6. 합체 판정 ---------------- */
    function queueMerges() {
      var out = [];
      var i;
      var j;
      for (i = 0; i < bodies.length; i++) {
        var a = bodies[i];
        if (a.merged || a.dead || a.age < 0.035) {
          continue;
        }
        for (j = i + 1; j < bodies.length; j++) {
          var b = bodies[j];
          if (b.merged || b.dead || b.age < 0.035) {
            continue;
          }
          if (a.tier !== b.tier) {
            continue;
          }
          var reach = a.r + b.r + 1.2;
          if (dist(a.x, a.y, b.x, b.y) <= reach) {
            out.push([a, b]);
          }
        }
      }
      return out;
    }

    function doMerge(a, b) {
      a.merged = true;
      b.merged = true;
      var tier = a.tier;
      var mx = (a.x + b.x) * 0.5;
      var my = (a.y + b.y) * 0.5;

      merges += 1;
      if (tier > stats.biggest) {
        stats.biggest = tier;
      }

      /* 콤보 */
      if (comboT > 0) {
        combo += 1;
      } else {
        combo = 1;
      }
      comboT = 1.4;
      if (combo > bestCombo) {
        bestCombo = combo;
      }

      var mult = feverT > 0 ? 2 : 1;
      var gained = MERGE_SCORE[Math.min(tier, MERGE_SCORE.length - 1)] * mult;

      if (tier >= MAX_TIER) {
        /* 스타 울트라 코어끼리 → 대폭발 소멸 */
        starMade += 1;
        var bonus = STAR_BONUS * mult;
        score += bonus;
        addParts(mx, my, TIERS[MAX_TIER].c2, 46, 520);
        addParts(mx, my, C.gold, 30, 380);
        addRing(mx, my, 10, 210, TIERS[MAX_TIER].c2, 0.85);
        addRing(mx, my, 6, 140, C.gold, 0.65);
        addText(mx, my - 22, 'STAR BURST +' + num(bonus), C.gold, 22);
        setBanner('STAR BURST!', '+' + num(bonus) + ' 보너스', C.gold, 1.8);
        addFlash(0.62, '#ffffff');
        addShake(18);
        sfxStar();
        /* 주변 코어 밀어내기 */
        for (var k = 0; k < bodies.length; k++) {
          var o = bodies[k];
          if (o.merged || o.dead) {
            continue;
          }
          var dx = o.x - mx;
          var dy = o.y - my;
          var dd = Math.max(24, Math.sqrt(dx * dx + dy * dy));
          var force = 620 * (1 - clamp(dd / 260, 0, 1));
          o.vx += (dx / dd) * force;
          o.vy += (dy / dd) * force - 90;
        }
        return;
      }

      score += gained;
      var nextT = tier + 1;
      var nb = makeBody(nextT, mx, my);
      nb.vx = (a.vx + b.vx) * 0.5;
      nb.vy = (a.vy + b.vy) * 0.5 - 40;
      nb.spin = rand(-1.4, 1.4);
      nb.pop = 1;
      nb.age = 0.02;
      bodies.push(nb);

      if (nextT > stats.biggest) {
        stats.biggest = nextT;
      }

      var def = TIERS[nextT];
      addParts(mx, my, def.c2, 14 + nextT * 2, 190 + nextT * 22);
      addRing(mx, my, nb.r * 0.5, nb.r * 2.4, def.c2, 0.42);
      addSpark(mx, my, C.white);
      addText(mx, my - nb.r * 0.7, '+' + num(gained), combo >= 2 ? C.gold : C.white, 14 + Math.min(8, combo));
      addShake(1.4 + nextT * 0.42);
      sfxMerge(tier, combo);

      /* FEVER 진입 */
      if (combo >= 3 && feverT <= 0) {
        feverT = 7;
        feverPulse = 0;
        setBanner('FEVER TIME', '7초간 점수 ×2', C.pink, 1.6);
        addFlash(0.3, '#ff4fd8');
        addRing(mx, my, 20, 300, C.pink, 0.8);
        blip(660, 0.2, 'square', 0.05, 990);
        blip(990, 0.3, 'triangle', 0.05);
      } else if (combo >= 3 && combo % 3 === 0) {
        addText(VW * 0.5, 300, combo + ' CHAIN!', C.gold, 20);
      }

      /* 최고 단계 근처 진화 배너 */
      if (nextT === 9 && tier === 8) {
        setBanner('수박 코어!', '스타 울트라까지 한 단계', C.lime, 1.4);
      } else if (nextT === 10) {
        setBanner('스타 울트라 코어!', '두 개를 합치면 STAR BURST', C.violet, 1.6);
      }
    }

    /* ---------------- 5-7. 게임 흐름 ---------------- */
    function currentTierMax() {
      /* 진행에 따라 등장 단계 확장: 초반엔 0~2, 후반엔 0~4 */
      var cap = 2;
      if (dropCount > 26) {
        cap = 4;
      } else if (dropCount > 14) {
        cap = 3;
      } else if (dropCount > 5) {
        cap = 2;
      }
      return cap;
    }

    function randomTier() {
      var cap = currentTierMax();
      var roll = Math.random();
      if (roll < 0.14 && cap >= 1) {
        return Math.min(cap, irand(1, Math.min(2, cap)));
      }
      return irand(0, Math.min(cap, 2));
    }

    function resetRun() {
      bodies.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      sparks.length = 0;
      score = 0;
      coins = 0;
      merges = 0;
      starMade = 0;
      dropCount = 0;
      combo = 0;
      comboT = 0;
      bestCombo = 0;
      feverT = 0;
      feverPulse = 0;
      dangerT = 0;
      dangerPhase = 0;
      shakeSkill = 1;
      cooldown = 0;
      stats.biggest = 0;
      flash = 0;
      shakeAmp = 0;
      banner = null;
      nextTier = randomTier();
      held = makeBody(randomTier(), VW * 0.5, DROP_Y);
      held.vy = 0;
      aimX = VW * 0.5;
      gameOver = false;
      started = true;
      t = 0;
    }

    function startRun() {
      resetRun();
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      blip(320, 0.12, 'triangle', 0.05, 520);
      blip(640, 0.16, 'sine', 0.04);
    }

    function endRun() {
      if (gameOver) {
        return;
      }
      gameOver = true;
      held = null;
      if (score > best) {
        best = score;
        if (typeof A.setBest === 'function') {
          try {
            A.setBest(score);
          } catch (e) {
            /* 무시 */
          }
        }
      }
      var earn = clamp(Math.max(1, Math.round(score / 190) + Math.min(10, Math.floor(merges / 6))), 0, MAX_COINS);
      coins = earn;
      if (typeof A.addCoins === 'function') {
        try {
          A.addCoins(earn, '수박 머지');
        } catch (e) {
          /* 무시 */
        }
      }
      addFlash(0.34, '#ff5a7a');
      addShake(16);
      sfxOver();

      overScore.textContent = num(score);
      overBest.textContent = num(best);
      overMerge.textContent = num(merges);
      overCoin.textContent = coins + ' / ' + MAX_COINS;
      var msg = '최고 단계 ' + TIERS[stats.biggest].emoji + ' ' + TIERS[stats.biggest].name;
      if (starMade > 0) {
        msg += ' · 스타 버스트 ' + starMade + '회';
      }
      msg += ' · 최대 ' + bestCombo + '연쇄';
      overMsg.textContent = msg;
      overVeil.hidden = false;
    }

    function setPaused(v) {
      var next = !!v;
      if (paused === next) {
        return;
      }
      paused = next;
      pauseVeil.hidden = !(paused && started && !gameOver);
      if (!paused) {
        lastTs = 0;
      }
    }

    /* ---------------- 5-8. 조준 · 드롭 ---------------- */
    function clampAim(x, tier) {
      var r = tierRadius(tier === undefined ? (held ? held.tier : 0) : tier);
      return clamp(x, TANK_L + r + 2, TANK_R - r - 2);
    }

    function dropCore() {
      if (!started || paused || gameOver || cooldown > 0 || !held) {
        return;
      }
      var body = makeBody(held.tier, clampAim(aimX, held.tier), DROP_Y);
      body.vy = 80;
      body.age = 0.001;
      body.pop = 1;
      bodies.push(body);
      dropCount += 1;
      addRing(body.x, DROP_Y + body.r * 0.6, 4, body.r * 1.4, TIERS[body.tier].c2, 0.3);
      sfxDrop();

      held = makeBody(nextTier, aimX, DROP_Y);
      held.tier = nextTier;
      held.r = tierRadius(nextTier);
      held.mass = held.r * held.r;
      nextTier = randomTier();
      aimX = clampAim(aimX, held.tier);
      held.x = aimX;
      cooldown = DROP_COOLDOWN;

      if (bodies.length > MAX_BODIES) {
        /* 안전장치: 가장 작은 코어부터 정리 */
        bodies.sort(function (p, q) { return q.r - p.r; });
        bodies.length = MAX_BODIES;
      }
    }

    function useShake() {
      if (!started || paused || gameOver || shakeSkill <= 0) {
        return;
      }
      shakeSkill -= 1;
      addShake(1);
      shakeAmp = 15;
      sfxShake();
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        if (b.merged || b.dead) {
          continue;
        }
        b.vx += rand(-430, 430);
        b.vy -= rand(120, 320);
        b.spin += rand(-3, 3);
      }
      for (var k = 0; k < 26; k++) {
        addParts(rand(TANK_L + 30, TANK_R - 30), TANK_FLOOR - 10, C.cyan, 1, 180);
      }
      addRing(VW * 0.5, TANK_FLOOR - 40, 20, 240, C.cyan, 0.6);
      addFlash(0.14, '#38f2ff');
    }

    /* ---------------- 5-9. 업데이트 ---------------- */
    function updateDanger(dt) {
      var worst = 0;
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        if (b.merged || b.dead || b.age < 0.7) {
          continue;
        }
        if (bodySpeed(b) > 110) {
          continue;
        }
        var over = (DEAD_Y - (b.y - b.r));
        if (over > 0) {
          worst = Math.max(worst, over);
        }
      }
      if (worst > 0) {
        dangerT += dt;
        dangerPhase += dt;
      } else {
        dangerT = Math.max(0, dangerT - dt * 1.8);
        dangerPhase = 0;
      }
      if (dangerT >= DANGER_LIMIT && !gameOver) {
        endRun();
      }
    }

    function update(dt) {
      t += dt;
      if (cooldown > 0) {
        cooldown = Math.max(0, cooldown - dt);
      }
      if (comboT > 0) {
        comboT = Math.max(0, comboT - dt);
        if (comboT === 0) {
          combo = 0;
        }
      }

      var h = dt / SUBSTEPS;
      for (var s = 0; s < SUBSTEPS; s++) {
        stepPhysics(h);
      }

      /* 합체 */
      var pairs = queueMerges();
      for (var i = 0; i < pairs.length; i++) {
        var a = pairs[i][0];
        var b = pairs[i][1];
        if (!a.merged && !b.merged && !a.dead && !b.dead) {
          doMerge(a, b);
        }
      }

      /* 제거 */
      for (var k = bodies.length - 1; k >= 0; k--) {
        if (bodies[k].merged || bodies[k].dead) {
          bodies.splice(k, 1);
        }
      }

      if (held) {
        held.x = clampAim(aimX, held.tier);
        held.y = DROP_Y;
        held.rot = Math.sin(t * 2.4) * 0.06;
      }

      updateDanger(dt);
      updateFx(dt);
    }

    /* ---------------- 5-10. 그리기 ---------------- */
    var bgLayer = null;
    var vigLayer = null;

    function paintBgStatic(c2) {
      var bg = c2.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#081228');
      bg.addColorStop(0.46, '#060915');
      bg.addColorStop(1, '#03020a');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, VW, VH);

      /* 바닥 원근 그리드 */
      c2.save();
      c2.strokeStyle = 'rgba(56,242,255,0.08)';
      c2.lineWidth = 1;
      for (var gy = TANK_FLOOR; gy < VH + 40; gy += 16) {
        var k = (gy - TANK_FLOOR) / 60;
        c2.globalAlpha = Math.max(0, 0.5 - k * 0.3);
        c2.beginPath();
        c2.moveTo(0, gy);
        c2.lineTo(VW, gy);
        c2.stroke();
      }
      c2.globalAlpha = 1;
      c2.restore();

      /* 탱크 뒤 보랏빛 광원 */
      var gl = c2.createRadialGradient(VW * 0.5, TANK_FLOOR - 120, 20, VW * 0.5, TANK_FLOOR - 120, 340);
      gl.addColorStop(0, 'rgba(56,242,255,0.08)');
      gl.addColorStop(0.5, 'rgba(255,79,216,0.045)');
      gl.addColorStop(1, 'rgba(0,0,0,0)');
      c2.fillStyle = gl;
      c2.fillRect(0, HUD_H, VW, VH - HUD_H);
    }

    function paintTankStatic(c2) {
      /* 유리 내부 */
      var inner = c2.createLinearGradient(0, TANK_TOP, 0, TANK_FLOOR);
      inner.addColorStop(0, 'rgba(70,180,255,0.055)');
      inner.addColorStop(0.55, 'rgba(30,90,180,0.035)');
      inner.addColorStop(1, 'rgba(255,79,216,0.05)');
      c2.fillStyle = inner;
      c2.fillRect(TANK_L, TANK_TOP, TANK_W, TANK_FLOOR - TANK_TOP);

      /* 벽 */
      c2.save();
      c2.shadowColor = 'rgba(56,242,255,0.5)';
      c2.shadowBlur = 12;
      c2.strokeStyle = 'rgba(56,242,255,0.72)';
      c2.lineWidth = 2.4;
      c2.beginPath();
      c2.moveTo(TANK_L, TANK_TOP);
      c2.lineTo(TANK_L, TANK_FLOOR);
      c2.lineTo(TANK_R, TANK_FLOOR);
      c2.lineTo(TANK_R, TANK_TOP);
      c2.stroke();
      c2.restore();

      /* 벽 하이라이트 */
      c2.strokeStyle = 'rgba(255,79,216,0.28)';
      c2.lineWidth = 1;
      c2.beginPath();
      c2.moveTo(TANK_L + 3, TANK_TOP + 4);
      c2.lineTo(TANK_L + 3, TANK_FLOOR - 2);
      c2.stroke();

      /* 바닥 광택 */
      var fg = c2.createLinearGradient(0, TANK_FLOOR - 26, 0, TANK_FLOOR);
      fg.addColorStop(0, 'rgba(56,242,255,0)');
      fg.addColorStop(1, 'rgba(56,242,255,0.16)');
      c2.fillStyle = fg;
      c2.fillRect(TANK_L + 2, TANK_FLOOR - 26, TANK_W - 4, 26);

      /* 탱크 상단 마개 라인 */
      c2.strokeStyle = 'rgba(56,242,255,0.22)';
      c2.lineWidth = 1;
      c2.beginPath();
      c2.moveTo(TANK_L, TANK_TOP);
      c2.lineTo(TANK_R, TANK_TOP);
      c2.stroke();

      /* 유리 반사 (좌·우 내벽) */
      var refL = c2.createLinearGradient(TANK_L, 0, TANK_L + 34, 0);
      refL.addColorStop(0, 'rgba(180,240,255,0.09)');
      refL.addColorStop(1, 'rgba(180,240,255,0)');
      c2.fillStyle = refL;
      c2.fillRect(TANK_L + 2, TANK_TOP + 2, 34, TANK_FLOOR - TANK_TOP - 4);
      var refR = c2.createLinearGradient(TANK_R, 0, TANK_R - 26, 0);
      refR.addColorStop(0, 'rgba(255,190,240,0.07)');
      refR.addColorStop(1, 'rgba(255,190,240,0)');
      c2.fillStyle = refR;
      c2.fillRect(TANK_R - 28, TANK_TOP + 2, 26, TANK_FLOOR - TANK_TOP - 4);
    }

    function buildLayers() {
      var W = canvas.width;
      var H = canvas.height;
      if (!W || !H) {
        return;
      }
      bgLayer = document.createElement('canvas');
      bgLayer.width = W;
      bgLayer.height = H;
      var c2 = bgLayer.getContext('2d');
      c2.setTransform(W / VW, 0, 0, H / VH, 0, 0);
      paintBgStatic(c2);
      paintTankStatic(c2);

      vigLayer = document.createElement('canvas');
      vigLayer.width = W;
      vigLayer.height = H;
      var c3 = vigLayer.getContext('2d');
      c3.setTransform(W / VW, 0, 0, H / VH, 0, 0);
      var vg = c3.createRadialGradient(VW * 0.5, VH * 0.46, VH * 0.32, VW * 0.5, VH * 0.5, VH * 0.88);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.5)');
      c3.fillStyle = vg;
      c3.fillRect(0, 0, VW, VH);
    }

    function drawBackground() {
      if (!bgLayer) {
        buildLayers();
      }
      if (bgLayer) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(bgLayer, 0, 0);
        ctx.restore();
      } else {
        paintBgStatic(ctx);
        paintTankStatic(ctx);
      }

      /* 별 (반짝임) */
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var a = s.a * (0.66 + 0.34 * Math.sin(t * s.sp + s.ph));
        ctx.fillStyle = 'rgba(180,226,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }

      /* 떠다니는 기포 */
      for (var b = 0; b < bubbles.length; b++) {
        var bb = bubbles[b];
        ctx.fillStyle = 'rgba(150,235,255,' + bb.a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(bb.x, bb.y, bb.r, 0, TAU);
        ctx.fill();
      }
    }

    function drawTank() {
      var danger = clamp(dangerT / DANGER_LIMIT, 0, 1);
      var pulse = danger > 0 ? (0.5 + 0.5 * Math.sin(dangerPhase * 12)) : 0;

      /* 위험선 */
      ctx.save();
      ctx.setLineDash([9, 8]);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = danger > 0
        ? rgba(C.red, 0.5 + 0.5 * pulse)
        : 'rgba(255,90,122,0.3)';
      ctx.beginPath();
      ctx.moveTo(TANK_L + 3, DEAD_Y);
      ctx.lineTo(TANK_R - 3, DEAD_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '800 9px ' + FONT;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = danger > 0 ? rgba(C.red, 0.7 + 0.3 * pulse) : 'rgba(255,120,150,0.42)';
      ctx.fillText('DANGER LINE', TANK_R - 8, DEAD_Y - 4);
      ctx.restore();

      if (danger > 0) {
        var dg = ctx.createLinearGradient(0, DEAD_Y - 60, 0, DEAD_Y + 26);
        dg.addColorStop(0, 'rgba(255,90,122,0)');
        dg.addColorStop(1, 'rgba(255,90,122,' + (0.16 + 0.16 * pulse).toFixed(3) + ')');
        ctx.fillStyle = dg;
        ctx.fillRect(TANK_L, DEAD_Y - 60, TANK_W, 86);

        var gw = TANK_W - 32;
        ctx.fillStyle = 'rgba(10,4,14,0.72)';
        roundRect(ctx, TANK_L + 16, DEAD_Y + 6, gw, 11, 5);
        ctx.fill();
        ctx.fillStyle = rgba(C.red, 0.72);
        roundRect(ctx, TANK_L + 16, DEAD_Y + 6, gw * danger, 11, 5);
        ctx.fill();
        ctx.fillStyle = rgba('#ffffff', 0.85);
        ctx.font = '800 8.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('OVERFLOW ' + (DANGER_LIMIT - dangerT).toFixed(1) + 's', VW * 0.5, DEAD_Y + 11.5);
      }
    }

    function drawBodies() {
      for (var i = 0; i < bodies.length; i++) {
        var b = bodies[i];
        if (b.merged || b.dead) {
          continue;
        }
        var pop = easeOutBack(1 - b.pop) * 0.999 + 0.001;
        var rr = b.r * clamp(lerp(0.72, 1, pop), 0.6, 1.06);
        drawCore(ctx, b.x, b.y, b.tier, rr, {
          rot: b.rot,
          pulse: 1 + (feverT > 0 ? 0.08 * Math.sin(feverPulse + i) : 0)
        });
      }
    }

    function drawHeld() {
      if (!held || gameOver || !started) {
        return;
      }
      var r = held.r;
      var gx = clampAim(aimX, held.tier);
      var alpha = cooldown > 0 ? 0.42 : 1;

      /* 낙하 가이드 */
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = rgba(TIERS[held.tier].c2, 0.44 * alpha);
      ctx.beginPath();
      ctx.moveTo(gx, DROP_Y + r + 4);
      ctx.lineTo(gx, TANK_FLOOR - 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      /* 고스트 코어 (바닥 착지 지점) */
      ctx.save();
      ctx.globalAlpha = 0.16 * alpha;
      var gr = tierRadius(held.tier);
      drawCore(ctx, gx, TANK_FLOOR - gr, held.tier, gr, { alpha: 0.9 });
      ctx.restore();

      /* 조준 화살표 */
      ctx.save();
      ctx.fillStyle = rgba(TIERS[held.tier].c2, 0.72 * alpha);
      ctx.beginPath();
      ctx.moveTo(gx, TANK_TOP - 2);
      ctx.lineTo(gx - 5.5, TANK_TOP - 11);
      ctx.lineTo(gx + 5.5, TANK_TOP - 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      drawCore(ctx, gx, DROP_Y, held.tier, r * (aiming ? 1.06 : 1), {
        rot: held.rot,
        alpha: alpha
      });
    }

    function drawFx() {
      var i;
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k = 1 - r.life / r.max;
        var rad = lerp(r.r0, r.r1, easeOut(k));
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.8;
        ctx.strokeStyle = r.c;
        ctx.lineWidth = Math.max(1, 4.5 * (1 - k));
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.4 + a * 0.8), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (i = 0; i < sparks.length; i++) {
        var s = sparks[i];
        var sa = clamp(s.life / s.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = sa;
        ctx.strokeStyle = s.c;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(s.x - 7, s.y);
        ctx.lineTo(s.x + 7, s.y);
        ctx.moveTo(s.x, s.y - 7);
        ctx.lineTo(s.x, s.y + 7);
        ctx.stroke();
        ctx.restore();
      }
      for (i = 0; i < texts.length; i++) {
        var tx = texts[i];
        var ta = clamp(tx.life / tx.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(3,2,10,0.8)';
        ctx.strokeText(tx.str, tx.x, tx.y);
        ctx.fillStyle = tx.c;
        ctx.fillText(tx.str, tx.x, tx.y);
        ctx.restore();
      }
    }

    var SHAKE_BTN = { x: 300, y: 66, w: 162, h: 32 };

    function drawHud() {
      var hg = ctx.createLinearGradient(0, 0, 0, HUD_H);
      hg.addColorStop(0, 'rgba(6,14,30,0.96)');
      hg.addColorStop(1, 'rgba(5,6,18,0.82)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = 'rgba(56,242,255,0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(VW, HUD_H - 0.5);
      ctx.stroke();

      /* SCORE */
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillStyle = 'rgba(140,200,225,0.72)';
      ctx.fillText('SCORE', 16, 20);
      ctx.font = '900 27px ' + FONT;
      ctx.fillStyle = C.white;
      ctx.fillText(num(score), 16, 47);

      /* BEST */
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillStyle = 'rgba(140,200,225,0.6)';
      ctx.fillText('BEST', 156, 20);
      ctx.font = '900 17px ' + FONT;
      ctx.fillStyle = rgba(C.gold, 0.92);
      ctx.fillText(num(best), 156, 42);

      /* 콤보 · FEVER */
      if (feverT > 0) {
        ctx.font = '900 11px ' + FONT;
        ctx.fillStyle = rgba(C.pink, 0.7 + 0.3 * Math.sin(feverPulse * 1.7));
        ctx.fillText('FEVER ×2  ' + feverT.toFixed(1) + 's', 16, 62);
      } else if (combo >= 2) {
        ctx.font = '900 11px ' + FONT;
        ctx.fillStyle = rgba(C.gold, 0.9);
        ctx.fillText(combo + ' COMBO', 16, 62);
      } else {
        ctx.font = '700 10px ' + FONT;
        ctx.fillStyle = 'rgba(150,185,210,0.45)';
        ctx.fillText('3연쇄 → FEVER', 16, 62);
      }

      /* NEXT 박스 */
      ctx.fillStyle = 'rgba(56,242,255,0.07)';
      roundRect(ctx, 384, 8, 78, 50, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56,242,255,0.32)';
      ctx.lineWidth = 1;
      roundRect(ctx, 384, 8, 78, 50, 12);
      ctx.stroke();
      ctx.font = '800 8px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(140,200,225,0.7)';
      ctx.fillText('NEXT', 423, 18);
      var nr = Math.min(15, tierRadius(nextTier) * 0.4);
      drawCore(ctx, 423, 36, nextTier, nr, { alpha: 1 });

      /* 진화 도표 */
      var x0 = 16;
      var gap = 23;
      for (var i = 0; i < TIERS.length; i++) {
        var cx = x0 + i * gap;
        var cy = 84;
        var reached = stats.biggest >= i;
        ctx.globalAlpha = reached ? 1 : 0.36;
        ctx.fillStyle = TIERS[i].c1;
        ctx.beginPath();
        ctx.arc(cx, cy, 7.5, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = reached ? TIERS[i].c2 : 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, 7.5, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.font = '700 8.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#0a0418';
        ctx.fillText(String(i + 1), cx, cy + 0.5);
      }

      /* SHAKE 버튼 */
      var ready = shakeSkill > 0 && started && !gameOver;
      var bg2 = ctx.createLinearGradient(SHAKE_BTN.x, SHAKE_BTN.y, SHAKE_BTN.x, SHAKE_BTN.y + SHAKE_BTN.h);
      bg2.addColorStop(0, ready ? 'rgba(56,242,255,0.26)' : 'rgba(90,110,130,0.12)');
      bg2.addColorStop(1, ready ? 'rgba(255,79,216,0.16)' : 'rgba(60,70,90,0.08)');
      ctx.fillStyle = bg2;
      roundRect(ctx, SHAKE_BTN.x, SHAKE_BTN.y, SHAKE_BTN.w, SHAKE_BTN.h, 10);
      ctx.fill();
      ctx.strokeStyle = ready ? 'rgba(56,242,255,0.7)' : 'rgba(120,140,160,0.3)';
      ctx.lineWidth = 1.3;
      roundRect(ctx, SHAKE_BTN.x, SHAKE_BTN.y, SHAKE_BTN.w, SHAKE_BTN.h, 10);
      ctx.stroke();
      ctx.font = '900 11.5px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = ready ? C.white : 'rgba(180,195,210,0.4)';
      ctx.fillText(shakeSkill > 0 ? 'SHAKE  ⚡' : 'SHAKE  ✕', SHAKE_BTN.x + SHAKE_BTN.w * 0.5, SHAKE_BTN.y + SHAKE_BTN.h * 0.5);

      /* 조작 힌트 */
      ctx.font = '700 10px ' + FONT;
      ctx.fillStyle = 'rgba(140,180,205,0.32)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText('드래그 조준 · 떼면 낙하 · ← → 이동 / Space 낙하 / X 셰이크', VW * 0.5, TANK_FLOOR + 24);
      ctx.textAlign = 'left';
    }

    function drawBanner() {
      if (!banner) {
        return;
      }
      var k = banner.t / banner.max;
      var a = k > 0.72 ? (1 - k) / 0.28 : Math.min(1, k / 0.18);
      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var y = 330 - (1 - easeOut(Math.min(1, k * 2.4))) * 18;
      ctx.font = '900 32px ' + FONT;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(4,3,16,0.85)';
      ctx.strokeText(banner.text, VW * 0.5, y);
      ctx.fillStyle = banner.color;
      ctx.fillText(banner.text, VW * 0.5, y);
      if (banner.sub) {
        ctx.font = '800 13px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeText(banner.sub, VW * 0.5, y + 27);
        ctx.fillStyle = 'rgba(232,242,255,0.92)';
        ctx.fillText(banner.sub, VW * 0.5, y + 27);
      }
      ctx.restore();
    }

    function drawFeverFrame() {
      if (feverT <= 0) {
        return;
      }
      var a = 0.3 + Math.abs(Math.sin(feverPulse)) * 0.4;
      ctx.save();
      ctx.strokeStyle = rgba(C.pink, a);
      ctx.lineWidth = 4;
      ctx.strokeRect(4, HUD_H + 2, VW - 8, VH - HUD_H - 8);
      ctx.strokeStyle = rgba(C.cyan, a * 0.6);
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
      drawBackground();

      ctx.save();
      if (shakeAmp > 0.1) {
        ctx.translate(shakeX, shakeY);
      }
      drawTank();
      drawBodies();
      drawFx();
      drawHeld();
      ctx.restore();

      drawFeverFrame();
      drawHud();
      drawBanner();
      drawPauseDim();

      if (flash > 0) {
        ctx.fillStyle = rgba(flashColor, flash * 0.55);
        ctx.fillRect(0, 0, VW, VH);
      }

      if (vigLayer) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(vigLayer, 0, 0);
        ctx.restore();
      } else {
        var vg = ctx.createRadialGradient(VW * 0.5, VH * 0.46, VH * 0.32, VW * 0.5, VH * 0.5, VH * 0.88);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(0,0,0,0.5)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, VW, VH);
      }
    }

    /* ---------------- 5-11. 입력 ---------------- */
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

    function inRect(p, b) {
      return p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h;
    }

    function onPointerDown(e) {
      if (paused || !started || gameOver) {
        return;
      }
      var p = toVirtual(e.clientX, e.clientY);
      if (inRect(p, SHAKE_BTN)) {
        useShake();
        return;
      }
      aiming = true;
      aimX = clampAim(p.x, held ? held.tier : 0);
      if (canvas.setPointerCapture) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (err) {
          /* 무시 */
        }
      }
      e.preventDefault();
    }

    function onPointerMove(e) {
      if (!aiming || paused || !started || gameOver) {
        return;
      }
      var p = toVirtual(e.clientX, e.clientY);
      aimX = clampAim(p.x, held ? held.tier : 0);
      e.preventDefault();
    }

    function onPointerUp(e) {
      if (!aiming) {
        return;
      }
      aiming = false;
      if (paused || !started || gameOver) {
        return;
      }
      if (e && e.clientX !== undefined) {
        var p = toVirtual(e.clientX, e.clientY);
        if (p.y > HUD_H - 6) {
          aimX = clampAim(p.x, held ? held.tier : 0);
        }
      }
      dropCore();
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
      if (!started || paused || gameOver) {
        return;
      }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        aimX = clampAim(aimX - (e.shiftKey ? 8 : 24), held ? held.tier : 0);
        e.preventDefault();
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        aimX = clampAim(aimX + (e.shiftKey ? 8 : 24), held ? held.tier : 0);
        e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar' || k === 'Enter' || k === 'ArrowDown' || k === 's') {
        dropCore();
        e.preventDefault();
      } else if (k === 'Shift' || k === 'x' || k === 'X') {
        useShake();
        e.preventDefault();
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

    /* ---------------- 5-12. 메인 루프 ---------------- */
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

    /* ---------------- 5-13. 정리 ---------------- */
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
      bodies.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      sparks.length = 0;
    }

    /* ---------------- 5-14. 초기화 ---------------- */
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
    pauseVeil.addEventListener('click', onPauseVeilClick);

    resize();
    startVeil.hidden = false;
    overVeil.hidden = true;
    pauseVeil.hidden = true;

    /* 시작 화면 뒤 미리보기용 코어 */
    bodies.push(makeBody(8, VW * 0.34, TANK_FLOOR - 96));
    bodies.push(makeBody(9, VW * 0.5, TANK_FLOOR - 112));
    bodies.push(makeBody(5, VW * 0.64, TANK_FLOOR - 56));
    bodies.push(makeBody(3, VW * 0.28, TANK_FLOOR - 37));
    bodies[0].age = 2;
    bodies[1].age = 2;
    bodies[2].age = 2;
    bodies[3].age = 2;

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
        var bs = [];
        for (var i = 0; i < bodies.length; i++) {
          var b = bodies[i];
          bs.push({
            tier: b.tier,
            x: Math.round(b.x),
            y: Math.round(b.y),
            r: b.r,
            vx: Math.round(b.vx),
            vy: Math.round(b.vy),
            age: Math.round(b.age * 100) / 100
          });
        }
        return {
          started: started,
          paused: paused,
          over: gameOver,
          score: score,
          best: best,
          coins: coins,
          merges: merges,
          combo: combo,
          bestCombo: bestCombo,
          fever: Math.round(feverT * 10) / 10,
          danger: Math.round(dangerT * 100) / 100,
          shake: shakeSkill,
          nextTier: nextTier,
          heldTier: held ? held.tier : null,
          aim: Math.round(aimX),
          biggest: stats.biggest,
          bodies: bs
        };
      }
    };
  }

  /* ==========================================================================
   * 6. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'watermelon-merge',
    name: '네온 코어 수박 머지',
    icon: '🍉',
    genre: '퍼즐',
    desc: '네온 유리 탱크에 코어를 떨어뜨려 같은 단계끼리 합체시키는 물리 퍼즐. 체리에서 스타 울트라 코어까지 11단계 진화, 1.4초 연쇄 콤보 FEVER ×2, 판당 1회 SHAKE 스킬.',
    accents: ['#7bf7a8', '#38f2ff'],
    keywords: '수박 머지 합체 물리 퍼즐 코어 네온 체리 과일 떨어뜨리기 스이카 머지',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
