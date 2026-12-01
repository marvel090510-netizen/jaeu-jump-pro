/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON MAHJONG SICHUAN — LASER LINK  (id: mahjong-connect)
 * ----------------------------------------------------------------------------
 *  v4.4 신작 1호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  구성        : 네온 심볼 타일(사천성) 퍼즐. 같은 심볼 2개를 보드 밖 우회를
 *                포함한 빈 경로(최대 2회 꺾임 = 3선분)로 이어 제거한다.
 *                연결 성공 시 실제 경로를 따라 시안/마젠타 네온 레이저 빔이
 *                번쩍이며 터지고, 파티클 폭발 + WebAudio 차임 음계가 상승한다.
 *                  · 스테이지 1 「6×8 = 48타일」 → 2 「6×10」 → 3+ 「8×10」
 *                  · 매칭마다 보너스 시간 +2.5초 회복
 *                  · 2.5초 내 연속 매칭 콤보 · 5콤보 → FEVER TIME 8초 (점수 ×2)
 *                  · 스킬 : HINT(판당 3회) / SHUFFLE(판당 2회)
 *                  · 매칭 가능한 쌍이 0개면 자동 무료 셔플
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
  var PANEL_L = 8;
  var PANEL_R = 472;
  var PANEL_TOP = 100;
  var PANEL_BOTTOM = 692;
  var BOARD_TOP = 108;
  var BOARD_BOTTOM = 612;
  var BOARD_L = 16;
  var BOARD_R = 464;

  var BTN_Y = 702;
  var BTN_H = 74;
  var BTN_HINT = { x: 14, y: BTN_Y, w: 222, h: BTN_H };
  var BTN_SHUF = { x: 244, y: BTN_Y, w: 222, h: BTN_H };

  var COMBO_Y = 788;

  var BONUS_TIME = 2.5;         /* 매칭 시 회복 */
  var COMBO_WINDOW = 2.5;       /* 콤보 유지 시간 */
  var COMBO_FEVER = 5;          /* FEVER 진입 콤보 */
  var FEVER_TIME = 8;           /* FEVER 지속 */
  var HINT_MAX = 3;             /* 판당 힌트 */
  var SHUFFLE_MAX = 2;          /* 판당 셔플 */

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

  /* 12종 네온 심볼 */
  var SYMBOLS = [
    { n: '달', e: '\uD83C\uDF19', c1: '#38f2ff', c2: '#c9f8ff' },
    { n: '해', e: '\u2600\uFE0F', c1: '#ffd23f', c2: '#fff3b0' },
    { n: '별', e: '\u2B50', c1: '#ffe066', c2: '#fffbe0' },
    { n: '수정', e: '\uD83D\uDCA0', c1: '#7fd6ff', c2: '#e2f6ff' },
    { n: '불꽃', e: '\uD83D\uDD25', c1: '#ff6a3d', c2: '#ffc2a3' },
    { n: '얼음', e: '\u2744\uFE0F', c1: '#9fe8ff', c2: '#eafcff' },
    { n: '클로버', e: '\uD83C\uDF40', c1: '#7bf7a8', c2: '#d6ffe3' },
    { n: '음표', e: '\uD83C\uDFB5', c1: '#b79bff', c2: '#e6dcff' },
    { n: '열쇠', e: '\uD83D\uDDDD\uFE0F', c1: '#ffcf6b', c2: '#fff0c9' },
    { n: '다이아', e: '\uD83D\uDC8E', c1: '#8affff', c2: '#e6ffff' },
    { n: '대나무', e: '\uD83C\uDF8B', c1: '#a8f07b', c2: '#e3ffd2' },
    { n: '용', e: '\uD83D\uDC09', c1: '#ff4fd8', c2: '#ffd0f2' }
  ];

  /* 스테이지 구성 : 6×8(48) → 6×10(60) → 8×10(80) */
  var STAGE_CONF = [
    { rows: 6, cols: 8, time: 96 },
    { rows: 6, cols: 10, time: 104 },
    { rows: 8, cols: 10, time: 112 }
  ];

  function stageConf(n) {
    if (n <= STAGE_CONF.length) {
      return STAGE_CONF[n - 1];
    }
    return STAGE_CONF[STAGE_CONF.length - 1];
  }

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
    var r = Math.round(lerp(a.r, b.r, t));
    var g = Math.round(lerp(a.g, b.g, t));
    var bl = Math.round(lerp(a.b, b.b, t));
    return 'rgb(' + r + ',' + g + ',' + bl + ')';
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
   * 2. 타일 스프라이트 (오프스크린 캔버스 캐시 · 60fps 유지)
   * ========================================================================== */
  var SPRITE_SCALE = 2;
  var spriteCache = {};

  function paintTile(c2, symIdx, cell) {
    var s = SYMBOLS[symIdx];
    var h = cell * 0.5;

    /* 외곽 네온 글로우 */
    var gl = c2.createRadialGradient(0, 0, cell * 0.18, 0, 0, cell * 0.94);
    gl.addColorStop(0, rgba(s.c1, 0.3));
    gl.addColorStop(0.55, rgba(s.c1, 0.11));
    gl.addColorStop(1, rgba(s.c1, 0));
    c2.fillStyle = gl;
    c2.fillRect(-cell, -cell, cell * 2, cell * 2);

    /* 몸체 */
    var body = c2.createLinearGradient(0, -h, 0, h);
    body.addColorStop(0, '#172a4e');
    body.addColorStop(0.5, '#0b1430');
    body.addColorStop(1, '#060a18');
    roundRectPath(c2, -h + 1, -h + 1, cell - 2, cell - 2, cell * 0.2);
    c2.fillStyle = body;
    c2.fill();

    /* 네온 테두리 */
    c2.lineWidth = Math.max(1.2, cell * 0.05);
    c2.strokeStyle = rgba(s.c1, 0.92);
    c2.stroke();

    /* 내부 프레임 */
    roundRectPath(c2, -h + cell * 0.115, -h + cell * 0.115, cell * 0.77, cell * 0.77, cell * 0.14);
    c2.lineWidth = Math.max(0.9, cell * 0.024);
    c2.strokeStyle = rgba(s.c2, 0.3);
    c2.stroke();

    /* 상단 하이라이트 */
    c2.strokeStyle = rgba('#ffffff', 0.14);
    c2.lineWidth = Math.max(0.8, cell * 0.028);
    c2.beginPath();
    c2.moveTo(-h + cell * 0.2, -h + cell * 0.16);
    c2.lineTo(h - cell * 0.2, -h + cell * 0.16);
    c2.stroke();

    /* 글리프 */
    c2.font = '800 ' + Math.round(cell * 0.56) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.textBaseline = 'middle';
    c2.fillStyle = s.c2;
    c2.shadowColor = s.c1;
    c2.shadowBlur = cell * 0.24;
    c2.fillText(s.e, 0, cell * 0.03);
    c2.shadowBlur = 0;

    /* 모서리 표식 */
    var k = cell * 0.18;
    var o = h - cell * 0.075;
    c2.strokeStyle = rgba(s.c2, 0.5);
    c2.lineWidth = Math.max(0.9, cell * 0.028);
    c2.beginPath();
    c2.moveTo(-o, -o + k);
    c2.lineTo(-o, -o);
    c2.lineTo(-o + k, -o);
    c2.moveTo(o - k, -o);
    c2.lineTo(o, -o);
    c2.lineTo(o, -o + k);
    c2.moveTo(o, o - k);
    c2.lineTo(o, o);
    c2.lineTo(o - k, o);
    c2.moveTo(-o + k, o);
    c2.lineTo(-o, o);
    c2.lineTo(-o, o - k);
    c2.stroke();
  }

  function tileSprite(symIdx, cell) {
    var px = Math.max(18, Math.round(cell));
    var key = symIdx + ':' + px;
    if (spriteCache[key]) {
      return spriteCache[key];
    }
    var pad = Math.round(px * 0.16);
    var draw = px + pad * 2;
    var size = Math.ceil(draw * SPRITE_SCALE);
    var cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    var c2 = cv.getContext('2d');
    c2.setTransform(SPRITE_SCALE, 0, 0, SPRITE_SCALE, size * 0.5, size * 0.5);
    paintTile(c2, symIdx, px);
    spriteCache[key] = { cv: cv, draw: draw, cell: px };
    return spriteCache[key];
  }

  function drawTile(ctx, x, y, symIdx, cell, alpha) {
    var sp = tileSprite(symIdx, cell);
    var a = alpha === undefined ? 1 : alpha;
    if (a <= 0.001) {
      return;
    }
    if (a >= 0.999) {
      ctx.drawImage(sp.cv, x - sp.draw * 0.5, y - sp.draw * 0.5, sp.draw, sp.draw);
      return;
    }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.drawImage(sp.cv, x - sp.draw * 0.5, y - sp.draw * 0.5, sp.draw, sp.draw);
    ctx.restore();
  }

  /* ==========================================================================
   * 3. 카드 프리뷰
   * ========================================================================== */
  function preview(ctx, w, h, time) {
    var t = time || 0;
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a1230');
    bg.addColorStop(0.55, '#080a1e');
    bg.addColorStop(1, '#05030f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 원근 그리드 */
    ctx.strokeStyle = 'rgba(56,242,255,0.09)';
    ctx.lineWidth = 1;
    for (var i = 0; i < 6; i++) {
      var yy = h * (0.18 + i * 0.13);
      ctx.beginPath();
      ctx.moveTo(w * 0.06, yy);
      ctx.lineTo(w * 0.94, yy);
      ctx.stroke();
    }

    var cell = Math.min(w, h) * 0.155;
    var cols = 4;
    var rows = 4;
    var gx = (w - cell * cols) / 2;
    var gy = h * 0.5 - (cell * rows) / 2;

    /* 레이저 경로 (미리보기) */
    var pathA = { x: gx + cell * 0.5, y: gy + cell * 0.5 };
    var pathB = { x: gx + cell * 2.5, y: gy + cell * 1.5 };
    var k = (t * 0.55) % 1.4;
    var alpha = clamp(1.4 - k, 0, 1);

    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var pts = [
      [pathA.x, pathA.y],
      [pathA.x, pathA.y - cell * 0.85],
      [gx + cell * 3.6, pathA.y - cell * 0.85],
      [gx + cell * 3.6, pathB.y],
      [pathB.x, pathB.y]
    ];
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass === 0 ? 'rgba(56,242,255,0.34)' : (pass === 1 ? '#9ff8ff' : '#fff');
      ctx.lineWidth = pass === 0 ? Math.max(3, cell * 0.17) : Math.max(1, cell * 0.045);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var p = 1; p < pts.length; p++) {
        ctx.lineTo(pts[p][0], pts[p][1]);
      }
      ctx.stroke();
    }
    ctx.restore();

    /* 타일 16장 */
    var syms = [
      [0, 3, 5, 0],
      [7, 9, 2, 5],
      [4, 1, 9, 7],
      [2, 6, 1, 4]
    ];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var isEnd = (r === 0 && c === 0) || (r === 1 && c === 2);
        var scale = 1;
        if (isEnd) {
          scale = 1 + 0.1 * Math.sin(t * 6);
        }
        var cc = cell * scale;
        drawTile(ctx, gx + c * cell + cell * 0.5, gy + r * cell + cell * 0.5, syms[r][c], cc, isEnd ? 1 : 0.82);
      }
    }

    /* 커서 링 */
    ctx.strokeStyle = 'rgba(255,79,216,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(gx + cell * 2.5, gy + cell * 1.5, cell * (0.5 + 0.12 * Math.sin(t * 5)), 0, TAU);
    ctx.stroke();

    ctx.fillStyle = 'rgba(234,247,255,0.86)';
    ctx.font = '800 ' + Math.round(h * 0.033) + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('LASER LINK', w * 0.5, h * 0.9);

    var vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.3, w * 0.5, h * 0.5, h * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  /* ==========================================================================
   * 4. 주입 스타일시트
   * ========================================================================== */
  var CSS_TEXT = [
    '.mjc-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
    'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    'background:#05030f;font-family:', FONT, ';}',
    '.mjc-host [hidden]{display:none !important;}',
    '.mjc-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
    'display:block;touch-action:none;}',
    '.mjc-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
    'justify-content:center;padding:16px;box-sizing:border-box;',
    'background:radial-gradient(120% 90% at 50% 0%,rgba(56,242,255,0.14),',
    'rgba(5,3,15,0.88) 55%,rgba(5,3,15,0.97));}',
    '.mjc-card{width:min(430px,100%);max-height:94%;overflow:auto;box-sizing:border-box;',
    'padding:22px 20px 18px;border-radius:22px;text-align:center;color:#e9f7ff;',
    'background:linear-gradient(165deg,rgba(12,26,50,0.97),rgba(8,4,20,0.98));',
    'border:1.5px solid rgba(56,242,255,0.5);',
    'box-shadow:0 0 32px rgba(56,242,255,0.2),0 0 60px rgba(255,79,216,0.12),',
    'inset 0 0 40px rgba(56,242,255,0.06);}',
    '.mjc-icon{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(56,242,255,0.65));}',
    '.mjc-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
    'background:linear-gradient(90deg,#38f2ff,#b79bff,#ff4fd8);-webkit-background-clip:text;',
    'background-clip:text;color:transparent;}',
    '.mjc-genre{margin-top:5px;font-size:10.5px;letter-spacing:2.4px;color:#8fe6ff;opacity:0.85;}',
    '.mjc-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c8d8ea;}',
    '.mjc-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;',
    'font-size:12.5px;line-height:1.7;color:#a9c2d8;}',
    '.mjc-rules li{display:flex;gap:8px;margin-bottom:3px;}',
    '.mjc-rules b{color:#38f2ff;font-weight:700;flex:0 0 auto;}',
    '.mjc-chain{margin-top:13px;display:flex;gap:4px;justify-content:center;font-size:16px;}',
    '.mjc-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;',
    'width:100%;padding:14px 18px;border:0;border-radius:14px;font-size:16px;',
    'font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
    'background:linear-gradient(90deg,#38f2ff,#b79bff 55%,#ff4fd8);',
    'box-shadow:0 6px 24px rgba(56,242,255,0.3);}',
    '.mjc-btn:active{transform:scale(0.965);}',
    '.mjc-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;',
    'border:1px solid rgba(56,242,255,0.45);background:rgba(56,242,255,0.08);',
    'color:#cdefff;font-size:14px;font-weight:700;cursor:pointer;}',
    '.mjc-btn2:active{transform:scale(0.97);}',
    '.mjc-note{margin-top:10px;font-size:11px;line-height:1.6;color:#7f96ad;}',
    '.mjc-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
    '.mjc-stat{padding:10px 8px;border-radius:12px;background:rgba(56,242,255,0.07);',
    'border:1px solid rgba(56,242,255,0.18);}',
    '.mjc-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#9fd8e8;}',
    '.mjc-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;',
    'color:#eaf7ff;font-variant-numeric:tabular-nums;}',
    '.mjc-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;',
    'color:#ffb3e3;}',
    '.mjc-pause-ico{font-size:40px;}'
  ].join('');

  /* ==========================================================================
   * 5. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};

    /* ---------------- 5-1. DOM ---------------- */
    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-mjc-style', '1');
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
    host.className = 'mjc-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'mjc-cv';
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
    var startVeil = el('div', 'mjc-veil');
    var startCard = el('div', 'mjc-card');
    startCard.appendChild(el('div', 'mjc-icon', '\uD83C\uDC04'));
    startCard.appendChild(el('div', 'mjc-title', '네온 마작 사천성: 레이저 링크'));
    startCard.appendChild(el('div', 'mjc-genre', 'NEON MAHJONG · LASER LINK'));
    startCard.appendChild(el('div', 'mjc-desc',
      '같은 심볼 타일 2개를 빈 경로로 이어 제거하세요. ' +
      '보드 밖으로 돌아가는 우회로도 가능하고, 꺾임은 최대 2회(3선분)까지입니다.'));
    var ruleList = el('ul', 'mjc-rules');
    var ruleData = [
      ['연결', '같은 심볼 · 빈 경로 · 꺾임 2회까지'],
      ['레이저', '경로를 따라 시안/마젠타 빔 폭발'],
      ['시간', '매칭마다 +2.5초 회복'],
      ['FEVER', '2.5초 내 연속 매칭 5콤보 → 8초 ×2']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      ruleList.appendChild(li);
    }
    startCard.appendChild(ruleList);

    var chain = el('div', 'mjc-chain');
    var chainSyms = [0, 4, 6, 8, 9, 11];
    for (var ci = 0; ci < chainSyms.length; ci++) {
      chain.appendChild(el('span', '', SYMBOLS[chainSyms[ci]].e));
    }
    startCard.appendChild(chain);

    var startBtn = el('button', 'mjc-btn', '\u25B6 레이저 연결 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'mjc-note',
      '스테이지 1 : 6×8 = 48타일 → 6×10 → 8×10 · HINT 3회 · SHUFFLE 2회 · 한 판 최대 ' + MAX_COINS + '코인'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* 결과 화면 */
    var overVeil = el('div', 'mjc-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'mjc-card');
    overCard.appendChild(el('div', 'mjc-over-title', 'TIME OVER'));
    overCard.appendChild(el('div', 'mjc-genre', 'NEON MAHJONG · LASER LINK'));

    var stats = el('div', 'mjc-stats');
    var overScore = null;
    var overBest = null;
    var overStage = null;
    var overCombo = null;
    var overPairs = null;
    var overCoins = null;
    var statDefs = [
      ['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['MAX COMBO', 'combo'],
      ['PAIRS', 'pairs'], ['COINS', 'coins']
    ];
    var statRefs = {};
    for (var si = 0; si < statDefs.length; si++) {
      var st = el('div', 'mjc-stat');
      st.appendChild(el('span', '', statDefs[si][0]));
      var sv = el('strong', '', '0');
      st.appendChild(sv);
      stats.appendChild(st);
      statRefs[statDefs[si][1]] = sv;
    }
    overScore = statRefs.score;
    overBest = statRefs.best;
    overStage = statRefs.stage;
    overCombo = statRefs.combo;
    overPairs = statRefs.pairs;
    overCoins = statRefs.coins;
    overCard.appendChild(stats);

    var restartBtn = el('button', 'mjc-btn', '\u21BB 다시 도전');
    restartBtn.type = 'button';
    overCard.appendChild(restartBtn);
    var backBtn = el('button', 'mjc-btn2', '\u2190 포털로 돌아가기');
    backBtn.type = 'button';
    overCard.appendChild(backBtn);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* 일시정지 */
    var pauseVeil = el('div', 'mjc-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'mjc-card');
    pauseCard.appendChild(el('div', 'mjc-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'mjc-title', '일시정지'));
    pauseCard.appendChild(el('div', 'mjc-desc', '탭하면 계속됩니다'));
    var resumeBtn = el('button', 'mjc-btn', '\u25B6 계속하기');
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
    var stage = 1;
    var timeLeft = 0;
    var timeMax = 96;

    var combo = 0;
    var comboT = 0;
    var bestCombo = 0;
    var feverT = 0;
    var feverMax = FEVER_TIME;

    var hints = HINT_MAX;
    var shuffles = SHUFFLE_MAX;
    var matches = 0;
    var stageClears = 0;

    var rows = 6;
    var cols = 8;
    var cells = [];
    var cell = 45;
    var ox = 15;
    var oy = 220;
    var tileW = 0;
    var tileH = 0;
    var bx = 15;
    var by = 220;

    var selected = null;          /* {r,c} */
    var cursor = { r: 1, c: 1 };
    var hintPair = null;
    var hintT = 0;
    var stageClearT = 0;
    var stageClearBonus = 0;
    var deadlockT = 0;

    var flash = 0;
    var flashColor = '#ffffff';
    var shakeAmp = 0;
    var shakeX = 0;
    var shakeY = 0;
    var feverPulse = 0;

    var parts = [];
    var rings = [];
    var texts = [];
    var lasers = [];
    var sparks = [];
    var banner = null;

    var rngStars = mulberry32(20261204);
    var stars = [];
    for (var s2 = 0; s2 < 70; s2++) {
      stars.push({
        x: rngStars() * VW,
        y: rngStars() * VH,
        r: 0.5 + rngStars() * 1.6,
        a: 0.1 + rngStars() * 0.45,
        ph: rngStars() * TAU,
        sp: 0.3 + rngStars() * 1.3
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

    function sfxSelect() {
      blip(520, 0.07, 'triangle', 0.045, 660);
    }

    function sfxDeselect() {
      blip(360, 0.06, 'sine', 0.03, 260);
    }

    function sfxMatch(chain, fever) {
      /* 콤보가 올라갈수록 반음씩 상승하는 차임 */
      var step = Math.min(12, chain);
      var base = 392 * Math.pow(1.059463, step * 2);
      blip(base, 0.16, 'triangle', 0.07, base * 1.5);
      blip(base * 2, 0.12, 'sine', 0.032);
      blip(base * 3, 0.09, 'sine', 0.018, base * 3.4, 34);
      if (fever) {
        blip(base * 1.5, 0.26, 'square', 0.02);
      }
    }

    function sfxError() {
      blip(180, 0.14, 'sawtooth', 0.045, 110);
    }

    function sfxSkill() {
      blip(680, 0.1, 'triangle', 0.05, 940);
      blip(1020, 0.09, 'sine', 0.03, 1320, 60);
    }

    function sfxStage() {
      var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      for (var i = 0; i < notes.length; i++) {
        blip(notes[i], 0.2, 'triangle', 0.055, null, i * 82);
      }
    }

    function sfxFever() {
      var notes = [659.25, 830.61, 987.77, 1318.5, 1661.2];
      for (var i = 0; i < notes.length; i++) {
        blip(notes[i], 0.22, 'square', 0.028, null, i * 62);
      }
    }

    function sfxOver() {
      var notes = [392, 329.6, 261.6, 196];
      for (var i = 0; i < notes.length; i++) {
        blip(notes[i], 0.3, 'triangle', 0.05, null, i * 118);
      }
    }

    /* ---------------- 5-4. 연출 헬퍼 ---------------- */
    function addParts(x, y, color, count, power, size) {
      for (var i = 0; i < count; i++) {
        var a = rand(0, TAU);
        var sp = rand(power * 0.25, power);
        parts.push({
          x: x,
          y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - power * 0.1,
          life: rand(0.3, 0.8),
          max: 0.8,
          r: rand(1.3, size || 4.2),
          c: color
        });
      }
    }

    function addSparks(x, y, color, count) {
      for (var i = 0; i < count; i++) {
        var a = rand(0, TAU);
        var sp = rand(90, 420);
        sparks.push({
          x: x,
          y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: rand(0.16, 0.44),
          max: 0.44,
          c: color
        });
      }
    }

    function addRing(x, y, r0, r1, color, dur) {
      rings.push({
        x: x, y: y, r0: r0, r1: r1, life: dur || 0.5, max: dur || 0.5, c: color
      });
    }

    function addText(x, y, text, color, size, life) {
      texts.push({
        x: x, y: y, text: text, c: color, size: size || 18,
        life: life || 0.9, max: life || 0.9, vy: -52
      });
    }

    function addLaser(pts, colorA, colorB) {
      lasers.push({
        pts: pts,
        a: colorA || C.cyan,
        b: colorB || C.pink,
        life: 0.62,
        max: 0.62,
        seed: rand(0, 100)
      });
    }

    function showBanner(text, sub, color, life) {
      banner = {
        text: text, sub: sub || '', c: color || C.cyan,
        life: life || 1.3, max: life || 1.3
      };
    }

    function kick(amp, color) {
      shakeAmp = Math.max(shakeAmp, amp || 6);
      flash = 0.32;
      flashColor = color || '#ffffff';
    }

    /* ---------------- 5-5. 판 · 경로 ---------------- */
    function inGrid(r, c) {
      return r >= 0 && r < cells.length && c >= 0 && c < cells[0].length;
    }

    function isEmpty(r, c) {
      return inGrid(r, c) && cells[r][c] === 0;
    }

    function segClear(r1, c1, r2, c2) {
      if (r1 === r2) {
        var lo = Math.min(c1, c2);
        var hi = Math.max(c1, c2);
        for (var c = lo + 1; c < hi; c++) {
          if (!inGrid(r1, c) || cells[r1][c] !== 0) {
            return false;
          }
        }
        return true;
      }
      if (c1 === c2) {
        var lo2 = Math.min(r1, r2);
        var hi2 = Math.max(r1, r2);
        for (var r = lo2 + 1; r < hi2; r++) {
          if (!inGrid(r, c1) || cells[r][c1] !== 0) {
            return false;
          }
        }
        return true;
      }
      return false;
    }

    /* 사천성 경로 탐색 : 직선 0회 → 1회 꺾임 → 2회 꺾임 */
    function findPath(r1, c1, r2, c2) {
      if (r1 === r2 && c1 === c2) {
        return null;
      }
      /* 0 꺾임 */
      if ((r1 === r2 || c1 === c2) && segClear(r1, c1, r2, c2)) {
        return [[r1, c1], [r2, c2]];
      }
      /* 1 꺾임 */
      var corners = [[r1, c2], [r2, c1]];
      for (var i = 0; i < corners.length; i++) {
        var pr = corners[i][0];
        var pc = corners[i][1];
        if (pr === r2 && pc === c2) {
          continue;
        }
        if (!isEmpty(pr, pc)) {
          continue;
        }
        if (segClear(r1, c1, pr, pc) && segClear(pr, pc, r2, c2)) {
          return [[r1, c1], [pr, pc], [r2, c2]];
        }
      }
      /* 2 꺾임 */
      var rayA = rayCells(r1, c1);
      var rayB = rayCells(r2, c2);
      for (var a = 0; a < rayA.length; a++) {
        var p = rayA[a];
        for (var b = 0; b < rayB.length; b++) {
          var q = rayB[b];
          if (p.r === q.r && p.c === q.c) {
            continue;
          }
          if (p.r !== q.r && p.c !== q.c) {
            continue;
          }
          if (!isEmpty(p.r, p.c) || !isEmpty(q.r, q.c)) {
            continue;
          }
          if (!segClear(p.r, p.c, q.r, q.c)) {
            continue;
          }
          return [[r1, c1], [p.r, p.c], [q.r, q.c], [r2, c2]];
        }
      }
      return null;
    }

    /* 한 칸에서 사방으로 뻗는 빈 칸 목록(막히면 그 전까지) */
    function rayCells(r, c) {
      var out = [];
      var dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (var d = 0; d < dirs.length; d++) {
        var rr = r + dirs[d][0];
        var cc = c + dirs[d][1];
        while (inGrid(rr, cc) && cells[rr][cc] === 0) {
          out.push({ r: rr, c: cc });
          rr += dirs[d][0];
          cc += dirs[d][1];
        }
      }
      return out;
    }

    function collectTiles() {
      var out = [];
      for (var r = 1; r <= rows; r++) {
        for (var c = 1; c <= cols; c++) {
          if (cells[r][c] !== 0) {
            out.push({ r: r, c: c, s: cells[r][c] });
          }
        }
      }
      return out;
    }

    function findAnyPair() {
      var tiles = collectTiles();
      var groups = {};
      for (var i = 0; i < tiles.length; i++) {
        var key = String(tiles[i].s);
        if (!groups[key]) {
          groups[key] = [];
        }
        groups[key].push(tiles[i]);
      }
      var keys = Object.keys(groups);
      for (var k = 0; k < keys.length; k++) {
        var g = groups[keys[k]];
        for (var a = 0; a < g.length; a++) {
          for (var b = a + 1; b < g.length; b++) {
            var path = findPath(g[a].r, g[a].c, g[b].r, g[b].c);
            if (path) {
              return { a: g[a], b: g[b], path: path };
            }
          }
        }
      }
      return null;
    }

    function remainingTiles() {
      var n = 0;
      for (var r = 1; r <= rows; r++) {
        for (var c = 1; c <= cols; c++) {
          if (cells[r][c] !== 0) {
            n++;
          }
        }
      }
      return n;
    }

    /* ---------------- 5-6. 스테이지 생성 ---------------- */
    /* 타일 1겹 바깥(반 칸)까지가 우회 통로 — 렌더 좌표도 같은 규칙 */
    function computeLayout() {
      var availW = BOARD_R - BOARD_L;
      var availH = BOARD_BOTTOM - BOARD_TOP;
      cell = Math.floor(Math.min(availW / (cols + 1), availH / (rows + 1)));
      cell = Math.max(22, cell);
      tileW = cols * cell;
      tileH = rows * cell;
      ox = (VW - tileW) * 0.5;
      oy = BOARD_TOP + (availH - tileH) * 0.5;
      bx = ox - cell * 0.5;
      by = oy - cell * 0.5;
    }

    function cellX(c) {
      return ox + (c - 0.5) * cell;
    }

    function cellY(r) {
      return oy + (r - 0.5) * cell;
    }

    function buildStage() {
      var conf = stageConf(stage);
      rows = conf.rows;
      cols = conf.cols;
      computeLayout();

      cells = [];
      for (var r = 0; r < rows + 2; r++) {
        var row = [];
        for (var c = 0; c < cols + 2; c++) {
          row.push(0);
        }
        cells.push(row);
      }

      var total = rows * cols;
      var pairCount = total / 2;
      var bag = [];
      for (var p = 0; p < pairCount; p++) {
        var sym = p % SYMBOLS.length;
        bag.push(sym);
        bag.push(sym);
      }
      /* 피셔-예이츠 */
      for (var i = bag.length - 1; i > 0; i--) {
        var j = (Math.random() * (i + 1)) | 0;
        var tmp = bag[i];
        bag[i] = bag[j];
        bag[j] = tmp;
      }
      var idx = 0;
      for (var rr = 1; rr <= rows; rr++) {
        for (var cc = 1; cc <= cols; cc++) {
          cells[rr][cc] = bag[idx++] + 1;   /* 0 = 빈 칸, 1.. = 심볼+1 */
        }
      }

      selected = null;
      cursor = { r: 1, c: 1 };
      hintPair = null;
      hintT = 0;

      if (!findAnyPair()) {
        shuffleRemaining(true);
      }
    }

    /* 남은 타일 재배치 */
    function shuffleRemaining(silent) {
      var spots = [];
      var syms = [];
      for (var r = 1; r <= rows; r++) {
        for (var c = 1; c <= cols; c++) {
          if (cells[r][c] !== 0) {
            spots.push({ r: r, c: c });
            syms.push(cells[r][c]);
          }
        }
      }
      if (!spots.length) {
        return false;
      }
      for (var attempt = 0; attempt < 60; attempt++) {
        for (var i = syms.length - 1; i > 0; i--) {
          var j = (Math.random() * (i + 1)) | 0;
          var tmp = syms[i];
          syms[i] = syms[j];
          syms[j] = tmp;
        }
        for (var k = 0; k < spots.length; k++) {
          cells[spots[k].r][spots[k].c] = syms[k];
        }
        if (findAnyPair()) {
          break;
        }
      }
      selected = null;
      hintPair = null;
      hintT = 0;

      if (!silent) {
        sfxSkill();
        showBanner('SHUFFLE', '타일 재배치', C.violet, 1.1);
        for (var s = 0; s < spots.length; s++) {
          if (Math.random() < 0.35) {
            addParts(cellX(spots[s].c), cellY(spots[s].r), C.violet, 2, 120, 3);
          }
        }
      }
      return true;
    }

    /* ---------------- 5-7. 매칭 ---------------- */
    function pathPoints(path) {
      var pts = [];
      for (var i = 0; i < path.length; i++) {
        pts.push([cellX(path[i][1]), cellY(path[i][0])]);
      }
      return pts;
    }

    function resolveMatch(a, b, path) {
      var symA = cells[a.r][a.c];
      var symB = cells[b.r][b.c];
      if (symA === 0 || symB === 0 || symA !== symB) {
        return false;
      }

      cells[a.r][a.c] = 0;
      cells[b.r][b.c] = 0;

      /* 콤보 */
      if (comboT > 0) {
        combo += 1;
      } else {
        combo = 1;
      }
      comboT = COMBO_WINDOW;
      if (combo > bestCombo) {
        bestCombo = combo;
      }

      var feverNow = feverT > 0;
      var base = 110 + stage * 22;
      var mult = 1 + Math.min(combo, 10) * 0.12;
      if (feverNow) {
        mult *= 2;
      }
      var pts = Math.round((base * mult) / 5) * 5;
      score += pts;
      matches += 1;

      /* 시간 회복 */
      timeLeft = Math.min(timeLeft + BONUS_TIME, timeMax + 12);

      /* 연출 */
      var pts2 = pathPoints(path);
      addLaser(pts2, feverNow ? C.gold : C.cyan, feverNow ? C.cyan : C.pink);
      var ci = SYMBOLS[symA - 1] || SYMBOLS[0];
      addParts(cellX(a.c), cellY(a.r), ci.c1, 16, 300, 4.6);
      addParts(cellX(b.c), cellY(b.r), ci.c2, 16, 300, 4.6);
      addSparks(cellX(a.c), cellY(a.r), feverNow ? C.gold : C.cyan, 10);
      addSparks(cellX(b.c), cellY(b.r), feverNow ? C.gold : C.pink, 10);
      addRing(cellX(a.c), cellY(a.r), cell * 0.2, cell * 0.95, feverNow ? C.gold : C.cyan, 0.45);
      addRing(cellX(b.c), cellY(b.r), cell * 0.2, cell * 0.95, feverNow ? C.gold : C.pink, 0.45);
      addText((cellX(a.c) + cellX(b.c)) * 0.5, (cellY(a.r) + cellY(b.r)) * 0.5 - 6,
        '+' + num(pts), feverNow ? C.gold : C.lime, 20, 0.95);
      if (combo >= 2) {
        addText(VW * 0.5, cellY(a.r) - cell * 0.5, combo + ' COMBO', C.pink, 15, 0.7);
      }
      kick(feverNow ? 8 : 4, feverNow ? C.gold : C.cyan);
      sfxMatch(combo, feverNow);
      selected = null;

      /* FEVER 진입 */
      if (combo >= COMBO_FEVER && feverT <= 0) {
        feverT = FEVER_TIME;
        feverMax = FEVER_TIME;
        combo = 0;
        comboT = 0;
        showBanner('FEVER TIME', '8초 · 점수 ×2 · 골드 레이저', C.gold, 1.6);
        sfxFever();
        kick(12, C.gold);
      }

      /* 스테이지 클리어 판정 */
      if (remainingTiles() <= 0) {
        clearStage();
        return true;
      }

      /* 막힘 판정 → 자동 무료 셔플 */
      if (!findAnyPair()) {
        deadlockT = 0.55;
      }
      return true;
    }

    function clearStage() {
      stageClears += 1;
      var bonus = 260 * stage + Math.max(0, Math.round(timeLeft)) * 4;
      score += bonus;
      stageClearBonus = bonus;
      stageClearT = 1.9;
      selected = null;
      hintPair = null;
      showBanner('STAGE ' + stage + ' CLEAR', '+' + num(bonus) + ' 보너스', C.lime, 1.9);
      sfxStage();
      kick(10, C.lime);
      coins += 3;
      try {
        if (typeof A.addCoins === 'function') {
          A.addCoins(3, '마작 스테이지 클리어');
        }
      } catch (e) {
        /* 무시 */
      }
      for (var i = 0; i < 40; i++) {
        addParts(rand(VW * 0.2, VW * 0.8), rand(BOARD_TOP + 40, BOARD_BOTTOM - 40),
          pick([C.cyan, C.pink, C.gold, C.lime]), 2, 220, 4);
      }
    }

    function nextStage() {
      stageClearT = 0;
      stage += 1;
      buildStage();
      var conf = stageConf(stage);
      timeMax = conf.time;
      timeLeft = Math.max(timeLeft, conf.time * 0.72);
      showBanner('STAGE ' + stage, conf.rows + '×' + conf.cols + ' · ' + (conf.rows * conf.cols) + '타일', C.cyan, 1.3);
    }

    /* ---------------- 5-8. 입력 ---------------- */
    function tapCell(r, c) {
      if (!inGrid(r, c) || cells[r][c] === 0) {
        return;
      }
      if (!selected) {
        selected = { r: r, c: c };
        sfxSelect();
        return;
      }
      if (selected.r === r && selected.c === c) {
        selected = null;
        sfxDeselect();
        return;
      }
      var a = selected;
      var b = { r: r, c: c };
      if (cells[a.r][a.c] === cells[b.r][b.c]) {
        var path = findPath(a.r, a.c, b.r, b.c);
        if (path) {
          resolveMatch(a, b, path);
          return;
        }
      }
      sfxError();
      addRing(cellX(c), cellY(r), cell * 0.3, cell * 0.62, C.red, 0.28);
      selected = { r: r, c: c };
      kick(2.5, C.red);
    }

    function useHint() {
      if (hints <= 0) {
        showBanner('HINT 없음', '셔플을 써 보세요', C.red, 0.9);
        kbdBlip();
        return;
      }
      var pair = findAnyPair();
      if (!pair) {
        return;
      }
      hints -= 1;
      hintPair = { a: pair.a, b: pair.b };
      hintT = 2.4;
      sfxSkill();
      kick(2, C.violet);
    }

    function useShuffle() {
      if (shuffles <= 0) {
        showBanner('SHUFFLE 없음', '자동 셔플은 무료입니다', C.red, 0.9);
        kbdBlip();
        return;
      }
      shuffles -= 1;
      shuffleRemaining(false);
    }

    function kbdBlip() {
      blip(220, 0.09, 'square', 0.03, 160);
    }

    /* ---------- 좌표 변환 ---------- */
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
      if (stageClearT > 0) {
        return;
      }
      if (inRect(p, BTN_HINT)) {
        useHint();
        return;
      }
      if (inRect(p, BTN_SHUF)) {
        useShuffle();
        return;
      }
      var c = Math.round((p.x - bx) / cell);
      var r = Math.round((p.y - by) / cell);
      if (r < 1 || r > rows || c < 1 || c > cols) {
        return;
      }
      cursor = { r: r, c: c };
      tapCell(r, c);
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
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
        if (ev.preventDefault) {
          ev.preventDefault();
        }
        var dr = k === 'ArrowUp' ? -1 : (k === 'ArrowDown' ? 1 : 0);
        var dc = k === 'ArrowLeft' ? -1 : (k === 'ArrowRight' ? 1 : 0);
        var nr = clamp(cursor.r + dr, 1, rows);
        var nc = clamp(cursor.c + dc, 1, cols);
        cursor = { r: nr, c: nc };
        if (!cells[nr][nc] && dr) {
          /* 빈 칸이면 반대편에서 다시 시도 */
          cursor = { r: clamp(cursor.r - dr, 1, rows), c: nc };
        }
        sfxSelect();
        return;
      }
      if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
        if (ev.preventDefault) {
          ev.preventDefault();
        }
        if (cells[cursor.r] && cells[cursor.r][cursor.c]) {
          tapCell(cursor.r, cursor.c);
        }
        return;
      }
      if (k === 'h' || k === 'H') {
        useHint();
        return;
      }
      if (k === 's' || k === 'S' || k === 'r' || k === 'R') {
        useShuffle();
        return;
      }
      if (k === 'Escape') {
        selected = null;
      }
    }

    /* ---------------- 5-9. 게임 시작 · 종료 ---------------- */
    function resetRun() {
      score = 0;
      coins = 0;
      matches = 0;
      stage = 1;
      stageClears = 0;
      combo = 0;
      comboT = 0;
      bestCombo = 0;
      feverT = 0;
      hints = HINT_MAX;
      shuffles = SHUFFLE_MAX;
      gameOver = false;
      selected = null;
      hintPair = null;
      hintT = 0;
      stageClearT = 0;
      deadlockT = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      lasers.length = 0;
      sparks.length = 0;
      banner = null;
      buildStage();
      var conf = stageConf(stage);
      timeMax = conf.time;
      timeLeft = conf.time;
      started = true;
      overVeil.hidden = true;
      startVeil.hidden = true;
      pauseVeil.hidden = true;
      showBanner('STAGE 1', '6×8 · 48타일', C.cyan, 1.2);
    }

    function finishRun() {
      if (gameOver) {
        return;
      }
      gameOver = true;
      selected = null;
      var gain = Math.min(MAX_COINS - coins, Math.floor(score / 240));
      if (gain > 0) {
        coins += gain;
        try {
          if (typeof A.addCoins === 'function') {
            A.addCoins(gain, '마작 사천성');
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
      if (overScore) { overScore.textContent = num(score) + (newBest ? ' \u2605' : ''); }
      if (overBest) { overBest.textContent = num(best); }
      if (overStage) { overStage.textContent = String(stage); }
      if (overCombo) { overCombo.textContent = String(bestCombo); }
      if (overPairs) { overPairs.textContent = String(matches); }
      if (overCoins) { overCoins.textContent = '+' + coins; }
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

    /* ---------------- 5-10. 업데이트 ---------------- */
    function update(dt) {
      t += dt;

      if (!started || gameOver) {
        updateFx(dt);
        return;
      }
      if (paused) {
        return;
      }

      if (stageClearT > 0) {
        stageClearT -= dt;
        if (stageClearT <= 0) {
          nextStage();
        }
      } else {
        timeLeft -= dt;
        if (timeLeft <= 0) {
          timeLeft = 0;
          finishRun();
        }
      }

      /* 콤보 창 */
      if (comboT > 0) {
        comboT -= dt;
        if (comboT <= 0) {
          comboT = 0;
          combo = 0;
        }
      }

      /* FEVER */
      if (feverT > 0) {
        feverT -= dt;
        feverPulse += dt * 6;
        if (feverT <= 0) {
          feverT = 0;
          showBanner('FEVER END', '', C.violet, 0.8);
        }
      }

      /* 힌트 펄스 */
      if (hintT > 0) {
        hintT -= dt;
        if (hintT <= 0) {
          hintPair = null;
        }
      }

      /* 자동 무료 셔플 */
      if (deadlockT > 0) {
        deadlockT -= dt;
        if (deadlockT <= 0) {
          deadlockT = 0;
          showBanner('자동 셔플', '남은 짝이 없습니다', C.violet, 1.2);
          shuffleRemaining(true);
        }
      }

      updateFx(dt);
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
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= (1 - 2.6 * dt);
        p.vy = p.vy * (1 - 2.6 * dt) + 120 * dt;
      }
      for (i = sparks.length - 1; i >= 0; i--) {
        var s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= (1 - 4 * dt);
        s.vy *= (1 - 4 * dt);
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
        tx.vy *= (1 - 1.6 * dt);
      }
      for (i = lasers.length - 1; i >= 0; i--) {
        lasers[i].life -= dt;
        if (lasers[i].life <= 0) {
          lasers.splice(i, 1);
        }
      }
      if (banner) {
        banner.life -= dt;
        if (banner.life <= 0) {
          banner = null;
        }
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

    /* ---------------- 5-11. 렌더 ---------------- */
    function drawBackdrop() {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#080f24');
      g.addColorStop(0.45, '#060a1a');
      g.addColorStop(1, '#04040d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      /* 별 */
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var a = s.a * (0.55 + 0.45 * Math.sin(t * s.sp * 2 + s.ph));
        ctx.fillStyle = 'rgba(180,230,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }

      /* 상단 글로우 */
      var top = ctx.createRadialGradient(VW * 0.5, -40, 40, VW * 0.5, -40, 420);
      top.addColorStop(0, 'rgba(56,242,255,0.16)');
      top.addColorStop(1, 'rgba(56,242,255,0)');
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, VW, 300);

      var bot = ctx.createRadialGradient(VW * 0.5, VH + 40, 40, VW * 0.5, VH + 40, 380);
      bot.addColorStop(0, 'rgba(255,79,216,0.12)');
      bot.addColorStop(1, 'rgba(255,79,216,0)');
      ctx.fillStyle = bot;
      ctx.fillRect(0, VH - 300, VW, 300);
    }

    function drawHud() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(9,20,42,0.96)');
      g.addColorStop(1, 'rgba(5,8,20,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);

      ctx.strokeStyle = 'rgba(56,242,255,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(12, HUD_H - 1);
      ctx.lineTo(VW - 12, HUD_H - 1);
      ctx.stroke();

      /* SCORE */
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#7fd8ea';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', 16, 22);
      ctx.fillStyle = '#eaf7ff';
      ctx.font = '900 26px ' + FONT;
      ctx.fillText(num(score), 16, 50);

      /* BEST */
      ctx.textAlign = 'right';
      ctx.fillStyle = '#7fd8ea';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('BEST', VW - 16, 22);
      ctx.fillStyle = '#ffd23f';
      ctx.font = '800 20px ' + FONT;
      ctx.fillText(num(Math.max(best, score)), VW - 16, 48);

      /* STAGE */
      ctx.textAlign = 'center';
      ctx.fillStyle = feverT > 0 ? C.gold : '#c9f8ff';
      ctx.font = '900 17px ' + FONT;
      ctx.fillText('STAGE ' + stage, VW * 0.5, 26);
      ctx.fillStyle = '#8fb6cc';
      ctx.font = '700 11px ' + FONT;
      ctx.fillText('남은 짝 ' + Math.floor(remainingTiles() / 2), VW * 0.5, 44);

      /* 시간 바 */
      var ratio = timeMax > 0 ? clamp(timeLeft / timeMax, 0, 1) : 0;
      var barX = 16;
      var barY = 62;
      var barW = VW - 32;
      var barH = 14;
      roundRectPath(ctx, barX, barY, barW, barH, 7);
      ctx.fillStyle = 'rgba(12,26,46,0.9)';
      ctx.fill();
      if (ratio > 0) {
        var col = ratio > 0.5 ? C.lime : (ratio > 0.25 ? C.gold : C.red);
        var fillW = Math.max(6, barW * ratio);
        roundRectPath(ctx, barX, barY, fillW, barH, 7);
        var fg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        fg.addColorStop(0, rgba(col, 0.65));
        fg.addColorStop(1, rgba(col, 1));
        ctx.fillStyle = fg;
        ctx.fill();
        if (ratio < 0.25) {
          ctx.save();
          ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 10);
          roundRectPath(ctx, barX, barY, fillW, barH, 7);
          ctx.fillStyle = '#ff879b';
          ctx.fill();
          ctx.restore();
        }
      }
      roundRectPath(ctx, barX, barY, barW, barH, 7);
      ctx.strokeStyle = 'rgba(56,242,255,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#04121a';
      ctx.font = '900 10px ' + FONT;
      ctx.fillText(fmtTime(timeLeft), barX + barW * 0.5, barY + 10.5);

      /* 콤보 · 피버 */
      if (combo >= 2) {
        ctx.textAlign = 'left';
        ctx.fillStyle = C.pink;
        ctx.font = '900 13px ' + FONT;
        ctx.fillText(combo + ' COMBO', 16, 92);
      }
      if (feverT > 0) {
        ctx.textAlign = 'right';
        var pulse = 0.7 + 0.3 * Math.sin(feverPulse * 1.6);
        ctx.fillStyle = rgba(C.gold, pulse);
        ctx.font = '900 13px ' + FONT;
        ctx.fillText('FEVER ' + feverT.toFixed(1) + 's', VW - 16, 92);
      }
    }

    function drawPanel() {
      roundRectPath(ctx, PANEL_L, PANEL_TOP, PANEL_R - PANEL_L, PANEL_BOTTOM - PANEL_TOP, 20);
      var g = ctx.createLinearGradient(0, PANEL_TOP, 0, PANEL_BOTTOM);
      g.addColorStop(0, 'rgba(16,34,64,0.62)');
      g.addColorStop(1, 'rgba(6,10,24,0.72)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.7) : 'rgba(56,242,255,0.34)';
      ctx.stroke();

      /* 코너 브래킷 */
      var k = 18;
      ctx.strokeStyle = feverT > 0 ? rgba(C.gold, 0.9) : 'rgba(56,242,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(PANEL_L + 8, PANEL_TOP + 8 + k);
      ctx.lineTo(PANEL_L + 8, PANEL_TOP + 8);
      ctx.lineTo(PANEL_L + 8 + k, PANEL_TOP + 8);
      ctx.moveTo(PANEL_R - 8 - k, PANEL_TOP + 8);
      ctx.lineTo(PANEL_R - 8, PANEL_TOP + 8);
      ctx.lineTo(PANEL_R - 8, PANEL_TOP + 8 + k);
      ctx.moveTo(PANEL_R - 8, PANEL_BOTTOM - 8 - k);
      ctx.lineTo(PANEL_R - 8, PANEL_BOTTOM - 8);
      ctx.lineTo(PANEL_R - 8 - k, PANEL_BOTTOM - 8);
      ctx.moveTo(PANEL_L + 8 + k, PANEL_BOTTOM - 8);
      ctx.lineTo(PANEL_L + 8, PANEL_BOTTOM - 8);
      ctx.lineTo(PANEL_L + 8, PANEL_BOTTOM - 8 - k);
      ctx.stroke();

      /* 보드 외곽 점선 (우회 가능 영역) */
      ctx.save();
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = 'rgba(140,180,255,0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 2, by + 2, cell * (cols + 2) - 4, cell * (rows + 2) - 4);
      ctx.restore();
    }

    function drawBoard() {
      var i, r, c;

      /* 빈 슬롯 윤곽 */
      ctx.strokeStyle = 'rgba(90,140,200,0.13)';
      ctx.lineWidth = 1;
      for (r = 1; r <= rows; r++) {
        for (c = 1; c <= cols; c++) {
          if (cells[r][c] !== 0) {
            continue;
          }
          roundRectPath(ctx, cellX(c) - cell * 0.42, cellY(r) - cell * 0.42, cell * 0.84, cell * 0.84, cell * 0.16);
          ctx.stroke();
        }
      }

      /* 타일 */
      for (r = 1; r <= rows; r++) {
        for (c = 1; c <= cols; c++) {
          var sym = cells[r][c];
          if (sym === 0) {
            continue;
          }
          drawTile(ctx, cellX(c), cellY(r), sym - 1, cell, 1);
        }
      }

      /* 선택 */
      if (selected) {
        var sx = cellX(selected.c);
        var sy = cellY(selected.r);
        var pulse = 0.6 + 0.4 * Math.sin(t * 8);
        ctx.save();
        ctx.strokeStyle = rgba(C.pink, pulse);
        ctx.lineWidth = Math.max(2, cell * 0.06);
        roundRectPath(ctx, sx - cell * 0.46, sy - cell * 0.46, cell * 0.92, cell * 0.92, cell * 0.18);
        ctx.stroke();
        ctx.restore();
        addNothing();
      }

      /* 키보드 커서 */
      if (!selected || cursor.r !== selected.r || cursor.c !== selected.c) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(56,242,255,0.5)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(cellX(cursor.c) - cell * 0.46, cellY(cursor.r) - cell * 0.46, cell * 0.92, cell * 0.92);
        ctx.restore();
      }

      /* 힌트 펄스 */
      if (hintPair && hintT > 0) {
        var cellsHint = [hintPair.a, hintPair.b];
        for (i = 0; i < cellsHint.length; i++) {
          var hx = cellX(cellsHint[i].c);
          var hy = cellY(cellsHint[i].r);
          var kk = (1 - (hintT / 2.4)) * 2;
          var rr = cell * (0.5 + 0.22 * Math.sin(hintT * 9));
          ctx.save();
          ctx.strokeStyle = rgba(C.violet, 0.55 + 0.35 * Math.sin(hintT * 9));
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(hx, hy, rr, 0, TAU);
          ctx.stroke();
          ctx.strokeStyle = rgba(C.violet, 0.25);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(hx, hy, rr + cell * 0.16 * (0.5 + kk), 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    /* (drawBoard 내부 no-op — 예전 후광 코드 자리) */
    function addNothing() { }

    /* 보드 아래 — 스테이지 진행도 */
    function drawProgress() {
      var conf = stageConf(stage);
      var totalPairs = (conf.rows * conf.cols) / 2;
      var leftPairs = remainingTiles() / 2;
      var ratio = totalPairs > 0 ? clamp(1 - leftPairs / totalPairs, 0, 1) : 0;
      var y = Math.min(oy + tileH + 40, PANEL_BOTTOM - 92);
      var x = PANEL_L + 26;
      var w = (PANEL_R - PANEL_L) - 52;

      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = '800 11px ' + FONT;
      ctx.fillStyle = '#8fb6cc';
      ctx.fillText('STAGE ' + stage + ' 진행', x, y - 12);
      ctx.textAlign = 'right';
      ctx.fillStyle = ratio >= 1 ? C.lime : '#cfe8f6';
      ctx.fillText((totalPairs - leftPairs) + ' / ' + totalPairs + ' 짝', x + w, y - 12);

      roundRectPath(ctx, x, y + 2, w, 10, 5);
      ctx.fillStyle = 'rgba(12,26,46,0.85)';
      ctx.fill();
      if (ratio > 0) {
        roundRectPath(ctx, x, y + 2, Math.max(6, w * ratio), 10, 5);
        var g = ctx.createLinearGradient(x, 0, x + w, 0);
        g.addColorStop(0, C.cyan);
        g.addColorStop(1, C.lime);
        ctx.fillStyle = g;
        ctx.fill();
      }
      roundRectPath(ctx, x, y + 2, w, 10, 5);
      ctx.strokeStyle = 'rgba(56,242,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    /* 패널 하단 — 남은 심볼 잔량 */
    function drawLegend() {
      var counts = {};
      for (var r = 1; r <= rows; r++) {
        for (var c = 1; c <= cols; c++) {
          var v = cells[r][c];
          if (v) {
            counts[v] = (counts[v] || 0) + 1;
          }
        }
      }
      var top = PANEL_BOTTOM - 70;
      ctx.save();
      ctx.strokeStyle = 'rgba(56,242,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PANEL_L + 14, top - 6);
      ctx.lineTo(PANEL_R - 14, top - 6);
      ctx.stroke();

      var slotW = (PANEL_R - PANEL_L - 28) / 6;
      for (var i = 0; i < SYMBOLS.length; i++) {
        var col = i % 6;
        var row = Math.floor(i / 6);
        var cx = PANEL_L + 14 + slotW * col + slotW * 0.5;
        var cy = top + 16 + row * 29;
        var n = counts[i + 1] || 0;
        ctx.globalAlpha = n > 0 ? 1 : 0.24;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 15px ' + FONT;
        ctx.fillStyle = SYMBOLS[i].c2;
        ctx.fillText(SYMBOLS[i].e, cx - 12, cy);
        ctx.textAlign = 'left';
        ctx.font = '800 12px ' + FONT;
        ctx.fillStyle = n > 0 ? SYMBOLS[i].c1 : 'rgba(150,180,210,0.6)';
        ctx.fillText('×' + n, cx + 2, cy + 1);
      }
      ctx.restore();
    }

    function drawLasers() {
      for (var i = 0; i < lasers.length; i++) {
        var L = lasers[i];
        var k = 1 - L.life / L.max;
        var pts = L.pts;
        var total = 0;
        var seg = [];
        for (var p = 1; p < pts.length; p++) {
          var dx = pts[p][0] - pts[p - 1][0];
          var dy = pts[p][1] - pts[p - 1][1];
          var d = Math.sqrt(dx * dx + dy * dy);
          seg.push(d);
          total += d;
        }
        if (!total) {
          continue;
        }
        var drawLen = total * Math.min(1, k * 2.2);
        var fade = 1 - k;

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        /* 외곽 글로우 (2겹) */
        ctx.strokeStyle = rgba(L.a, 0.13 * fade);
        ctx.lineWidth = 30;
        strokePartial(pts, seg, drawLen);
        ctx.strokeStyle = rgba(L.a, 0.3 * fade);
        ctx.lineWidth = 14;
        strokePartial(pts, seg, drawLen);

        /* 본 빔 */
        var grad = ctx.createLinearGradient(pts[0][0], pts[0][1],
          pts[pts.length - 1][0], pts[pts.length - 1][1]);
        grad.addColorStop(0, rgba(L.a, 0.95 * fade));
        grad.addColorStop(0.5, rgba('#ffffff', 0.9 * fade));
        grad.addColorStop(1, rgba(L.b, 0.95 * fade));
        ctx.strokeStyle = grad;
        ctx.lineWidth = 4.2;
        strokePartial(pts, seg, drawLen);

        /* 코어 */
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * fade).toFixed(3) + ')';
        ctx.lineWidth = 1.4;
        strokePartial(pts, seg, drawLen);

        /* 진행 헤드 */
        var head = pointAlong(pts, seg, drawLen);
        if (head) {
          var hg = ctx.createRadialGradient(head.x, head.y, 1, head.x, head.y, 26 * fade + 6);
          hg.addColorStop(0, rgba('#ffffff', 0.9 * fade));
          hg.addColorStop(0.4, rgba(L.b, 0.5 * fade));
          hg.addColorStop(1, rgba(L.b, 0));
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(head.x, head.y, 26 * fade + 6, 0, TAU);
          ctx.fill();
        }

        /* 꺾임 지점 노드 */
        for (var q = 1; q < pts.length - 1; q++) {
          ctx.fillStyle = rgba(L.b, 0.8 * fade);
          ctx.beginPath();
          ctx.arc(pts[q][0], pts[q][1], 3.2 * fade + 1, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function strokePartial(pts, seg, len) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      var remain = len;
      for (var i = 0; i < seg.length; i++) {
        if (remain <= 0) {
          break;
        }
        var f = Math.min(1, remain / (seg[i] || 1));
        var x = lerp(pts[i][0], pts[i + 1][0], f);
        var y = lerp(pts[i][1], pts[i + 1][1], f);
        ctx.lineTo(x, y);
        remain -= seg[i];
      }
      ctx.stroke();
    }

    function pointAlong(pts, seg, len) {
      var remain = len;
      for (var i = 0; i < seg.length; i++) {
        if (remain <= seg[i]) {
          var f = seg[i] > 0 ? remain / seg[i] : 0;
          return {
            x: lerp(pts[i][0], pts[i + 1][0], f),
            y: lerp(pts[i][1], pts[i + 1][1], f)
          };
        }
        remain -= seg[i];
      }
      var last = pts[pts.length - 1];
      return { x: last[0], y: last[1] };
    }

    function drawFx() {
      var i;
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k = 1 - r.life / r.max;
        ctx.strokeStyle = rgba(r.c, (1 - k) * 0.75);
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(r.x, r.y, lerp(r.r0, r.r1, k), 0, TAU);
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
      for (i = 0; i < sparks.length; i++) {
        var s = sparks[i];
        var sa = clamp(s.life / s.max, 0, 1);
        ctx.strokeStyle = rgba(s.c, sa);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 0.02, s.y - s.vy * 0.02);
        ctx.stroke();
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

    function drawSkills() {
      drawSkillBtn(BTN_HINT, '\uD83D\uDCA1', 'HINT', hints, HINT_MAX, C.violet, hints > 0);
      drawSkillBtn(BTN_SHUF, '\uD83D\uDD00', 'SHUFFLE', shuffles, SHUFFLE_MAX, C.cyan, shuffles > 0);
    }

    function drawSkillBtn(rect, icon, label, count, max, color, enabled) {
      var a = enabled ? 1 : 0.42;
      ctx.save();
      ctx.globalAlpha = a;
      roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 16);
      var g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
      g.addColorStop(0, rgba(color, 0.22));
      g.addColorStop(1, rgba(color, 0.06));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = rgba(color, 0.55);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 22px ' + FONT;
      ctx.fillStyle = color;
      ctx.fillText(icon, rect.x + 16, rect.y + rect.h * 0.5);

      ctx.fillStyle = '#eaf7ff';
      ctx.font = '900 17px ' + FONT;
      ctx.fillText(label, rect.x + 48, rect.y + rect.h * 0.42);

      ctx.fillStyle = rgba(color, 0.85);
      ctx.font = '700 11px ' + FONT;
      ctx.fillText('판당 ' + max + '회', rect.x + 48, rect.y + rect.h * 0.72);

      /* 남은 횟수 점 */
      for (var i = 0; i < max; i++) {
        var dx = rect.x + rect.w - 22 - i * 15;
        ctx.beginPath();
        ctx.arc(dx, rect.y + rect.h * 0.5, 4.4, 0, TAU);
        ctx.fillStyle = i < count ? rgba(color, 0.95) : 'rgba(140,170,200,0.22)';
        ctx.fill();
      }
      ctx.restore();
    }

    function drawComboBar() {
      var x = 16;
      var y = COMBO_Y + 8;
      var w = VW - 32;
      var h = 22;

      /* 콤보 게이지 (다음 피버까지) */
      var prog = feverT > 0 ? clamp(feverT / feverMax, 0, 1) : clamp(combo / COMBO_FEVER, 0, 1);
      roundRectPath(ctx, x, y, w, h, 11);
      ctx.fillStyle = 'rgba(12,26,46,0.8)';
      ctx.fill();
      if (prog > 0) {
        roundRectPath(ctx, x, y, Math.max(8, w * prog), h, 11);
        var g = ctx.createLinearGradient(x, 0, x + w, 0);
        if (feverT > 0) {
          g.addColorStop(0, rgba(C.gold, 0.8));
          g.addColorStop(1, rgba(C.pink, 0.9));
        } else {
          g.addColorStop(0, rgba(C.cyan, 0.55));
          g.addColorStop(1, rgba(C.violet, 0.85));
        }
        ctx.fillStyle = g;
        ctx.fill();
      }
      roundRectPath(ctx, x, y, w, h, 11);
      ctx.strokeStyle = 'rgba(56,242,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = feverT > 0 ? '#1a1004' : '#cfe8f6';
      ctx.font = '800 12px ' + FONT;
      if (feverT > 0) {
        ctx.fillText('FEVER TIME ×2 · 남은 ' + feverT.toFixed(1) + 's', VW * 0.5, y + h * 0.5 + 0.5);
      } else {
        ctx.fillText(combo > 0 ? (combo + ' COMBO / ' + COMBO_FEVER + ' → FEVER') : ('연속 매칭 ' + COMBO_FEVER + '콤보 → FEVER ×2'), VW * 0.5, y + h * 0.5 + 0.5);
      }
    }

    function drawBanner() {
      if (!banner) {
        return;
      }
      var k = 1 - banner.life / banner.max;
      var a = banner.life > 0.35 ? 1 : clamp(banner.life / 0.35, 0, 1);
      var scale = 1 + 0.12 * Math.max(0, 1 - k * 6);
      var cy = PANEL_TOP + 44;

      ctx.save();
      ctx.globalAlpha = a;
      var band = ctx.createLinearGradient(0, cy - 30, 0, cy + 30);
      band.addColorStop(0, 'rgba(4,6,15,0)');
      band.addColorStop(0.5, 'rgba(4,6,15,0.74)');
      band.addColorStop(1, 'rgba(4,6,15,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, cy - 30, VW, 60);
      ctx.translate(VW * 0.5, cy);
      ctx.scale(scale, scale);

      ctx.font = '900 34px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var g = ctx.createLinearGradient(-160, 0, 160, 0);
      g.addColorStop(0, banner.c);
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(1, banner.c);
      ctx.fillStyle = g;
      ctx.shadowColor = banner.c;
      ctx.shadowBlur = 26;
      ctx.fillText(banner.text, 0, 0);

      if (banner.sub) {
        ctx.shadowBlur = 10;
        ctx.fillStyle = 'rgba(234,247,255,0.92)';
        ctx.font = '700 14px ' + FONT;
        ctx.fillText(banner.sub, 0, 32);
      }
      ctx.restore();
    }

    function drawStageClear() {
      if (stageClearT <= 0) {
        return;
      }
      var a = clamp(stageClearT / 0.5, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.5;
      ctx.fillStyle = '#04060f';
      ctx.fillRect(0, PANEL_TOP, VW, PANEL_BOTTOM - PANEL_TOP);
      ctx.restore();
    }

    function render() {
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      drawBackdrop();

      ctx.save();
      ctx.translate(shakeX, shakeY);

      drawPanel();
      drawBoard();
      drawProgress();
      drawLegend();
      drawLasers();
      drawFx();
      drawStageClear();
      drawSkills();
      drawComboBar();
      drawHud();
      drawBanner();

      ctx.restore();

      if (flash > 0) {
        ctx.fillStyle = rgba(flashColor, flash * 0.35);
        ctx.fillRect(0, 0, VW, VH);
      }

      /* 비네트 */
      var vg = ctx.createRadialGradient(VW * 0.5, VH * 0.48, VH * 0.3, VW * 0.5, VH * 0.48, VH * 0.82);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);
    }

    /* ---------------- 5-12. 루프 ---------------- */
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

    /* ---------------- 5-13. 수명 ---------------- */
    function destroy() {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      canvas.removeEventListener('pointerdown', onPointerDown);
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
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      lasers.length = 0;
      sparks.length = 0;
      cells = [];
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
    }

    /* ---------------- 5-14. 핸들러 ---------------- */
    function onStartClick() {
      SFXUnlock();
      resetRun();
    }

    function onRestartClick() {
      SFXUnlock();
      resetRun();
    }

    function onResumeClick() {
      if (typeof A.setPauseHandler === 'function') {
        setPaused(false);
      }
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
      if (typeof A.setPauseHandler === 'function') {
        /* 포털 버튼 상태도 되돌린다 */
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) {
          btn.setAttribute('aria-pressed', 'false');
        }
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

    /* 시작 화면 뒤 데모 보드 */
    buildStage();
    timeMax = stageConf(1).time;
    timeLeft = timeMax;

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
        var pairs = [];
        var tiles = [];
        for (var r = 1; r <= rows; r++) {
          for (var c = 1; c <= cols; c++) {
            if (cells[r][c] !== 0) {
              tiles.push({ r: r, c: c, s: cells[r][c] });
            }
          }
        }
        var groups = {};
        for (var i = 0; i < tiles.length; i++) {
          var key = String(tiles[i].s);
          if (!groups[key]) {
            groups[key] = [];
          }
          groups[key].push(tiles[i]);
        }
        var keys = Object.keys(groups);
        for (var k = 0; k < keys.length && pairs.length < 12; k++) {
          var g = groups[keys[k]];
          for (var a = 0; a < g.length && pairs.length < 12; a++) {
            for (var b = a + 1; b < g.length && pairs.length < 12; b++) {
              var path = findPath(g[a].r, g[a].c, g[b].r, g[b].c);
              if (path) {
                pairs.push({
                  r1: g[a].r, c1: g[a].c, r2: g[b].r, c2: g[b].c,
                  points: path.length
                });
              }
            }
          }
        }
        return {
          started: started,
          paused: paused,
          over: gameOver,
          stage: stage,
          score: score,
          best: best,
          coins: coins,
          timeLeft: Math.round(timeLeft * 100) / 100,
          combo: combo,
          bestCombo: bestCombo,
          fever: Math.round(feverT * 10) / 10,
          hints: hints,
          shuffles: shuffles,
          matches: matches,
          remaining: remainingTiles(),
          stageClear: Math.round(stageClearT * 100) / 100,
          rows: rows,
          cols: cols,
          cell: cell,
          bx: Math.round(bx * 100) / 100,
          by: Math.round(by * 100) / 100,
          ox: Math.round(ox * 100) / 100,
          oy: Math.round(oy * 100) / 100,
          cellPoint: function (r, c) {
            return { x: cellX(c), y: cellY(r) };
          },
          selected: selected ? { r: selected.r, c: selected.c } : null,
          cursor: { r: cursor.r, c: cursor.c },
          hintActive: !!hintPair,
          pairs: pairs,
          lasers: lasers.length,
          tiles: tiles
        };
      },
      __qaHint: useHint,
      __qaShuffle: useShuffle,
      __qaOver: function () {
        timeLeft = 0.05;
      },
      __qaTap: tapCell,
      __qaFindPath: findPath
    };
  }

  /* ==========================================================================
   * 6. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'mahjong-connect',
    name: '네온 마작 사천성: 레이저 링크',
    icon: '\uD83C\uDC04',
    genre: '퍼즐',
    desc: '같은 네온 심볼 타일 2개를 보드 밖 우회까지 포함한 빈 경로로 이어 제거하는 사천성 퍼즐. 꺾임 최대 2회, 경로를 따라 시안/마젠타 레이저가 폭발하고 5콤보에 FEVER ×2. HINT·SHUFFLE 스킬과 자동 무료 셔플.',
    accents: ['#38f2ff', '#ff4fd8'],
    keywords: '마작 사천성 사천성 마작 연결 레이저 네온 타일 퍼즐 짝맞추기 링크 connect mahjong shisen',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
