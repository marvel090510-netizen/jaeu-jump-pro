/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON PIANO TILES : HYPER TOUCH  (id: piano-tiles)
 * ----------------------------------------------------------------------------
 *  v4.3 신작 2호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  구성        : 4레인 고속 네온 타일 리듬 아케이드. 타일을 칠 때마다 해당 음계가
 *                WebAudio 신스 피아노로 울리고 화음·배경 펄스가 터진다.
 *                곡 3종(월광 네온 115 · 터키 사이버 행진곡 142 · 하이퍼 캐논 168 BPM)
 *                단타 · 롱노트(지속 빔) · 골든 타일(코인 +2) · PERFECT/GREAT/GOOD
 *                15콤보 → FEVER OVERDRIVE(무지개 레인 · 점수 ×2) · 하트 3개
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
  var LANES = 4;
  var LANE_W = VW / LANES;
  var JUDGE_Y = 690;
  var TILE_H = 132;
  var LEAD_IN = 2.6;
  var MAX_TILE_DRAW = 3.0;

  var WIN_PERFECT = 0.055;
  var WIN_GREAT = 0.115;
  var WIN_GOOD = 0.185;
  var WIN_MISS = 0.235;

  var FEVER_COMBO = 15;
  var MAX_HEARTS = 3;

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

  var LANE_C = [
    { main: '#38f2ff', sub: '#b6fbff', glow: 'rgba(56,242,255,' },
    { main: '#ff4fd8', sub: '#ffc7f3', glow: 'rgba(255,79,216,' },
    { main: '#7bf7a8', sub: '#d6ffe3', glow: 'rgba(123,247,168,' },
    { main: '#ffd23f', sub: '#fff2b0', glow: 'rgba(255,210,63,' }
  ];

  /* 곡 3종 — 음계는 A 단조 펜타토닉 기반 */
  var SONGS = [
    {
      id: 'moon',
      icon: '🌙',
      name: '월광 네온',
      tag: '입문',
      bpm: 115,
      speed: 520,
      beats: 96,
      seed: 1105,
      laneMotif: [0, 1, 2, 1, 3, 2, 1, 0, 2, 3, 1, 2],
      density: 0.46,
      holdChance: 0.1,
      goldChance: 0.05,
      doubleChance: 0.02,
      scale: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
      bass: 110.0,
      accent: '#38f2ff',
      desc: '느린 4분음 타일로 손을 데우는 입문곡. 롱노트가 많아 화음을 즐기기 좋아요.'
    },
    {
      id: 'turk',
      icon: '⚡',
      name: '터키 사이버 행진곡',
      tag: '표준',
      bpm: 142,
      speed: 700,
      beats: 128,
      seed: 7421,
      laneMotif: [0, 2, 1, 3, 0, 3, 1, 2, 0, 1, 3, 2, 1, 0],
      density: 0.62,
      holdChance: 0.11,
      goldChance: 0.06,
      doubleChance: 0.06,
      scale: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25],
      bass: 123.47,
      accent: '#ffd23f',
      desc: '행진곡 리듬의 8분음 러시. 좌우 교차 레인과 2연타가 본격적으로 들어옵니다.'
    },
    {
      id: 'canon',
      icon: '🔥',
      name: '하이퍼 캐논 오버드라이브',
      tag: '마스터',
      bpm: 168,
      speed: 900,
      beats: 160,
      seed: 9163,
      laneMotif: [0, 1, 2, 3, 3, 2, 1, 0, 2, 0, 3, 1, 0, 3, 2, 1],
      density: 0.78,
      holdChance: 0.09,
      goldChance: 0.05,
      doubleChance: 0.14,
      scale: [261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 622.25, 698.46],
      bass: 130.81,
      accent: '#ff4fd8',
      desc: '168 BPM 16분음 폭풍. 더블 노트와 롱노트가 겹치는 진짜 마스터 코스.'
    }
  ];

  /* ==========================================================================
   * 1. 헬퍼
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
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.34);
    ctx.bezierCurveTo(x - s * 0.62, y - s * 0.18, x - s * 0.34, y - s * 0.72, x, y - s * 0.26);
    ctx.bezierCurveTo(x + s * 0.34, y - s * 0.72, x + s * 0.62, y - s * 0.18, x, y + s * 0.34);
    ctx.closePath();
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

  function num(n) {
    return Math.round(Number(n) || 0).toLocaleString('en-US');
  }

  function laneCenter(lane) {
    return LANE_W * lane + LANE_W * 0.5;
  }

  /* ==========================================================================
   * 2. 카드 프리뷰
   * ========================================================================== */
  function preview(ctx, w, h, time) {
    var t = time || 0;
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#14061f');
    bg.addColorStop(0.52, '#0a0618');
    bg.addColorStop(1, '#04030d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var lw = w / 4;
    for (var i = 0; i < 4; i++) {
      var acc = LANE_C[i];
      var lg = ctx.createLinearGradient(0, 0, 0, h);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(1, acc.glow + '0.16)');
      ctx.fillStyle = lg;
      ctx.fillRect(i * lw + 1.5, 0, lw - 3, h);
      ctx.fillStyle = acc.glow + '0.06)';
      ctx.fillRect(i * lw + 1.5, 0, lw - 3, h);
    }

    /* 떨어지는 타일 */
    var base = h * 0.14;
    var flow = (t * h * 0.42) % (h * 1.1);
    for (var k = 0; k < 5; k++) {
      var yy = base + ((k * h * 0.22 + flow) % (h * 0.94));
      var lane = (k * 3 + Math.floor(t * 1.4)) % 4;
      var acc2 = LANE_C[lane];
      var th = h * 0.16;
      var g2 = ctx.createLinearGradient(0, yy, 0, yy + th);
      g2.addColorStop(0, rgba(acc2.sub, 0.25));
      g2.addColorStop(0.35, rgba(acc2.main, 0.92));
      g2.addColorStop(1, rgba(acc2.main, 0.4));
      ctx.fillStyle = g2;
      roundRect(ctx, lane * lw + 5, yy, lw - 10, th, 7);
      ctx.fill();
      ctx.strokeStyle = rgba(acc2.sub, 0.72);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    /* 판정선 */
    var jy = h * 0.82;
    var jg = ctx.createLinearGradient(0, jy - 2, 0, jy + 2);
    jg.addColorStop(0, 'rgba(255,79,216,0.15)');
    jg.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    jg.addColorStop(1, 'rgba(255,79,216,0.15)');
    ctx.fillStyle = jg;
    ctx.fillRect(0, jy - 1.5, w, 3);

    /* 키 패드 */
    for (var p = 0; p < 4; p++) {
      var acc3 = LANE_C[p];
      ctx.fillStyle = acc3.glow + '0.16)';
      roundRect(ctx, p * lw + 6, jy + h * 0.04, lw - 12, h * 0.09, 8);
      ctx.fill();
      ctx.strokeStyle = acc3.glow + '0.62)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    var flashK = (t * 1.4) % 1;
    ctx.save();
    ctx.globalAlpha = 1 - flashK;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.62, jy, flashK * w * 0.16, 0, TAU);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(234,247,255,0.86)';
    ctx.font = '800 ' + Math.round(h * 0.031) + 'px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HYPER TOUCH', w * 0.5, h * 0.95);

    var vg = ctx.createRadialGradient(w * 0.5, h * 0.55, h * 0.28, w * 0.5, h * 0.55, h * 0.92);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  /* ==========================================================================
   * 3. 주입 스타일시트
   * ========================================================================== */
  var CSS_TEXT = [
    '.pnt-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
    'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    'background:#05030f;font-family:', FONT, ';}',
    '.pnt-host [hidden]{display:none !important;}',
    '.pnt-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
    'display:block;touch-action:none;}',
    '.pnt-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
    'justify-content:center;padding:14px;box-sizing:border-box;',
    'background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.15),',
    'rgba(5,3,15,0.88) 55%,rgba(5,3,15,0.97));}',
    '.pnt-card{width:min(440px,100%);max-height:96%;overflow:auto;box-sizing:border-box;',
    'padding:20px 18px 16px;border-radius:22px;text-align:center;color:#e9f7ff;',
    'background:linear-gradient(165deg,rgba(30,8,36,0.97),rgba(8,4,20,0.98));',
    'border:1.5px solid rgba(255,79,216,0.5);',
    'box-shadow:0 0 32px rgba(255,79,216,0.22),0 0 60px rgba(56,242,255,0.12),',
    'inset 0 0 40px rgba(56,242,255,0.06);}',
    '.pnt-icon{font-size:44px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(255,79,216,0.7));}',
    '.pnt-title{margin-top:5px;font-size:24px;font-weight:800;letter-spacing:0.3px;',
    'background:linear-gradient(90deg,#ffd23f,#ff4fd8,#38f2ff);-webkit-background-clip:text;',
    'background-clip:text;color:transparent;}',
    '.pnt-genre{margin-top:4px;font-size:10px;letter-spacing:2.4px;color:#ffc2ec;opacity:0.85;}',
    '.pnt-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#c8d8ea;}',
    '.pnt-songs{display:flex;flex-direction:column;gap:8px;margin-top:13px;}',
    '.pnt-song{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;',
    'border-radius:14px;border:1.4px solid rgba(56,242,255,0.24);cursor:pointer;',
    'background:linear-gradient(100deg,rgba(56,242,255,0.09),rgba(255,79,216,0.07));',
    'color:#e9f7ff;text-align:left;font-family:inherit;}',
    '.pnt-song:active{transform:scale(0.98);}',
    '.pnt-song b{display:block;font-size:14px;font-weight:800;letter-spacing:0.2px;}',
    '.pnt-song em{display:block;margin-top:2px;font-style:normal;font-size:10.5px;',
    'letter-spacing:1.2px;color:#9fd8e8;}',
    '.pnt-song .pnt-ico{font-size:24px;flex:0 0 auto;filter:drop-shadow(0 0 8px rgba(255,79,216,0.5));}',
    '.pnt-song .pnt-tag{margin-left:auto;flex:0 0 auto;padding:4px 8px;border-radius:9px;',
    'font-size:10px;font-weight:800;letter-spacing:0.6px;background:rgba(255,210,63,0.14);',
    'color:#ffd88a;border:1px solid rgba(255,210,63,0.3);}',
    '.pnt-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;',
    'font-size:12px;line-height:1.66;color:#a9c2d8;}',
    '.pnt-rules li{display:flex;gap:8px;margin-bottom:2px;}',
    '.pnt-rules b{color:#ffd23f;font-weight:700;flex:0 0 auto;}',
    '.pnt-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;',
    'width:100%;padding:13px 18px;border:0;border-radius:14px;font-size:15.5px;',
    'font-weight:800;letter-spacing:0.4px;color:#1a0510;cursor:pointer;',
    'background:linear-gradient(90deg,#ffd23f,#ff4fd8 55%,#38f2ff);',
    'box-shadow:0 6px 24px rgba(255,79,216,0.3);}',
    '.pnt-btn:active{transform:scale(0.965);}',
    '.pnt-note{margin-top:9px;font-size:10.5px;line-height:1.55;color:#7f96ad;}',
    '.pnt-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
    '.pnt-stat{padding:9px 6px;border-radius:12px;background:rgba(56,242,255,0.07);',
    'border:1px solid rgba(56,242,255,0.18);}',
    '.pnt-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#9fd8e8;}',
    '.pnt-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;',
    'color:#eaf7ff;font-variant-numeric:tabular-nums;}',
    '.pnt-over-title{margin-top:2px;font-size:23px;font-weight:800;letter-spacing:2px;',
    'color:#ffb3e3;}',
    '.pnt-grade{margin-top:6px;font-size:15px;font-weight:900;letter-spacing:3px;color:#ffd23f;}',
    '.pnt-pause-ico{font-size:40px;}'
  ].join('');

  /* ==========================================================================
   * 4. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};

    /* ---------------- 4-1. DOM ---------------- */
    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-pnt-style', '1');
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
    host.className = 'pnt-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'pnt-cv';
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

    /* 시작 · 곡 선택 카드 */
    var startVeil = el('div', 'pnt-veil');
    var startCard = el('div', 'pnt-card');
    startCard.appendChild(el('div', 'pnt-icon', '🎹'));
    startCard.appendChild(el('div', 'pnt-title', '네온 피아노 타일'));
    startCard.appendChild(el('div', 'pnt-genre', 'HYPER TOUCH · 4 LANE RHYTHM'));
    startCard.appendChild(el('div', 'pnt-desc',
      '4레인으로 떨어지는 네온 타일을 정확히 쳐서 멜로디를 연주하세요. ' +
      '칠 때마다 신스 피아노 음이 울리고, 15콤보에서 FEVER OVERDRIVE가 터집니다.'));

    var songBox = el('div', 'pnt-songs');
    var songBtns = [];
    for (var sIdx = 0; sIdx < SONGS.length; sIdx++) {
      var song = SONGS[sIdx];
      var sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'pnt-song';
      sb.setAttribute('data-song', song.id);
      var ico = el('span', 'pnt-ico', song.icon);
      sb.appendChild(ico);
      var txtWrap = document.createElement('span');
      txtWrap.appendChild(el('b', '', song.name));
      txtWrap.appendChild(el('em', '', song.bpm + ' BPM · ' + song.tag));
      sb.appendChild(txtWrap);
      sb.appendChild(el('span', 'pnt-tag', song.tag));
      songBox.appendChild(sb);
      songBtns.push(sb);
    }
    startCard.appendChild(songBox);

    var ruleList = el('ul', 'pnt-rules');
    var ruleData = [
      ['조작', 'D F J K 또는 1 2 3 4 · 모바일 4레인 터치'],
      ['판정', 'PERFECT > GREAT > GOOD · 놓치면 하트 -1'],
      ['롱노트', '누르고 있는 동안 지속 빔 + 점수'],
      ['FEVER', '15콤보 → 무지개 레인 · 점수 ×2']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      ruleList.appendChild(li);
    }
    startCard.appendChild(ruleList);
    startCard.appendChild(el('div', 'pnt-note', '하트 3개 · 한 판 최대 40코인 · 포털 일시정지 버튼'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* 결과 카드 */
    var overVeil = el('div', 'pnt-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'pnt-card');
    overCard.appendChild(el('div', 'pnt-over-title', 'STAGE CLEAR'));
    overCard.appendChild(el('div', 'pnt-genre', 'NEON PIANO TILES · HYPER TOUCH'));
    var gradeEl = el('div', 'pnt-grade', '');
    overCard.appendChild(gradeEl);

    var stats = el('div', 'pnt-stats');
    var stScore = el('div', 'pnt-stat');
    stScore.appendChild(el('span', '', 'SCORE'));
    var overScore = el('strong', '', '0');
    stScore.appendChild(overScore);
    stats.appendChild(stScore);

    var stBest = el('div', 'pnt-stat');
    stBest.appendChild(el('span', '', 'BEST'));
    var overBest = el('strong', '', '0');
    stBest.appendChild(overBest);
    stats.appendChild(stBest);

    var stCombo = el('div', 'pnt-stat');
    stCombo.appendChild(el('span', '', 'MAX COMBO'));
    var overCombo = el('strong', '', '0');
    stCombo.appendChild(overCombo);
    stats.appendChild(stCombo);

    var stAcc = el('div', 'pnt-stat');
    stAcc.appendChild(el('span', '', 'ACCURACY'));
    var overAcc = el('strong', '', '0%');
    stAcc.appendChild(overAcc);
    stats.appendChild(stAcc);

    var stPerfect = el('div', 'pnt-stat');
    stPerfect.appendChild(el('span', '', 'PERFECT'));
    var overPerfect = el('strong', '', '0');
    stPerfect.appendChild(overPerfect);
    stats.appendChild(stPerfect);

    var stCoin = el('div', 'pnt-stat');
    stCoin.appendChild(el('span', '', 'COINS'));
    var overCoin = el('strong', '', '0 / 40');
    stCoin.appendChild(overCoin);
    stats.appendChild(stCoin);

    overCard.appendChild(stats);
    var overMsg = el('div', 'pnt-desc', '');
    overCard.appendChild(overMsg);
    var retryBtn = el('button', 'pnt-btn', '↻ 같은 곡 다시');
    retryBtn.type = 'button';
    overCard.appendChild(retryBtn);
    var pickBtn = el('button', 'pnt-btn', '🎵 곡 다시 고르기');
    pickBtn.type = 'button';
    overCard.appendChild(pickBtn);
    overCard.appendChild(el('div', 'pnt-note', '골든 타일은 코인 +2 · 콤보를 끊지 않습니다'));
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* 일시정지 카드 */
    var pauseVeil = el('div', 'pnt-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'pnt-card');
    pauseCard.appendChild(el('div', 'pnt-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'pnt-title', '일시정지'));
    pauseCard.appendChild(el('div', 'pnt-desc', '탭하면 계속됩니다'));
    var resumeBtn = el('button', 'pnt-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 4-2. 상태 ---------------- */
    var started = false;
    var paused = false;
    var gameOver = false;
    var cleared = false;
    var t = 0;

    var song = SONGS[0];
    var songIndex = 0;
    var beat = 60 / SONGS[0].bpm;
    var notes = [];
    var totalNotes = 0;
    var totalJudged = 0;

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
    var golden = 0;

    var hearts = MAX_HEARTS;
    var combo = 0;
    var maxCombo = 0;
    var counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    var fever = false;

    var laneGlow = [0, 0, 0, 0];
    var lanePress = [0, 0, 0, 0];
    var laneHeld = [false, false, false, false];
    var activeHolds = [null, null, null, null];

    var partList = [];
    var ringList = [];
    var popList = [];
    var laneBurst = [];
    var flash = 0;
    var flashColor = '#ffffff';
    var shakeAmp = 0;
    var shakeX = 0;
    var shakeY = 0;

    var banner = null;
    var startAt = 0;
    var endT = 0;
    var pulseBeat = -1;
    var beatPulse = 0;

    var stars = [];
    var rngS = mulberry32(7712);
    for (var si = 0; si < 64; si++) {
      stars.push({
        x: rngS() * VW,
        y: rngS() * VH,
        r: 0.5 + rngS() * 1.6,
        a: 0.12 + rngS() * 0.42,
        ph: rngS() * TAU,
        sp: 0.5 + rngS() * 1.6
      });
    }

    /* ---------------- 4-3. 채보 생성 ---------------- */
    function makeNote(t0, order, lane, type, dur) {
      return {
        t: t0,
        n: order,
        lane: lane,
        type: type,
        dur: dur || 0,
        hit: false,
        judged: false,
        holding: false,
        holdTick: 0,
        pop: 0,
        res: ''
      };
    }

    function buildChart(sg) {
      var rng = mulberry32(sg.seed);
      var unit = (60 / sg.bpm) * 0.5;
      var units = Math.round(sg.beats * 2);
      var list = [];
      var busy = [-1, -1, -1, -1];
      var motif = sg.laneMotif;
      var idx = 0;
      var lastLane = -1;
      var n = 0;
      var startUnit = Math.max(6, Math.round(LEAD_IN / unit));

      for (var u = startUnit; u < units; u++) {
        var t0 = u * unit;
        var p = sg.density;
        if (u % 8 === 0) {
          p += 0.26;
        }
        if (u % 4 === 2) {
          p -= 0.1;
        }
        if (u % 16 === 15) {
          p += 0.14;
        }
        if (rng() > p) {
          continue;
        }
        var lane = motif[idx % motif.length];
        idx += 1;
        if (lane === lastLane && rng() < 0.42) {
          lane = (lane + 1 + Math.floor(rng() * 3)) % 4;
        }
        if (busy[lane] > t0) {
          continue;
        }
        var type = 'tap';
        var dur = 0;
        var isHold = rng() < sg.holdChance && u % 2 === 0 && (u + 5 < units);
        if (isHold) {
          type = 'hold';
          dur = unit * (2 + Math.floor(rng() * 3));
          busy[lane] = t0 + dur + unit * 0.6;
        } else if (rng() < sg.goldChance) {
          type = 'gold';
        }
        list.push(makeNote(t0, n, lane, type, dur));
        n += 1;
        lastLane = lane;

        if (sg.doubleChance > 0 && !isHold && u % 2 === 0 && rng() < sg.doubleChance) {
          var l2 = (lane + 2 + Math.floor(rng() * 2)) % 4;
          if (l2 !== lane && busy[l2] <= t0) {
            list.push(makeNote(t0, n, l2, 'tap', 0));
            n += 1;
          }
        }
      }

      list.sort(function (a, b) {
        if (Math.abs(a.t - b.t) > 0.0001) {
          return a.t - b.t;
        }
        return a.lane - b.lane;
      });
      for (var q = 0; q < list.length; q++) {
        list[q].n = q;
      }
      return list;
    }

    /* ---------------- 4-4. 오디오 ---------------- */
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

    function pianoNote(freq, gain, dur, opts) {
      if (!soundAllowed()) {
        return;
      }
      var ac = ensureAudio();
      if (!ac) {
        return;
      }
      var o = opts || {};
      try {
        var t0 = ac.currentTime + (o.delay || 0);
        var g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.28), t0 + 0.16);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        g.connect(ac.destination);

        var o1 = ac.createOscillator();
        o1.type = o.type || 'triangle';
        o1.frequency.setValueAtTime(freq, t0);
        o1.connect(g);
        o1.start(t0);
        o1.stop(t0 + dur + 0.04);

        var o2 = ac.createOscillator();
        o2.type = 'sine';
        o2.frequency.setValueAtTime(freq * 2.005, t0);
        var g2 = ac.createGain();
        g2.gain.value = 0.24;
        o2.connect(g2);
        g2.connect(g);
        o2.start(t0);
        o2.stop(t0 + dur * 0.8 + 0.04);

        var o3 = ac.createOscillator();
        o3.type = 'sine';
        o3.frequency.setValueAtTime(freq * 3.01, t0);
        var g3 = ac.createGain();
        g3.gain.value = 0.08;
        o3.connect(g3);
        g3.connect(g);
        o3.start(t0);
        o3.stop(t0 + dur * 0.55 + 0.04);
      } catch (e) {
        /* 무시 */
      }
    }

    function kick(gain) {
      if (!soundAllowed()) {
        return;
      }
      var ac = ensureAudio();
      if (!ac) {
        return;
      }
      try {
        var t0 = ac.currentTime;
        var osc = ac.createOscillator();
        var g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(92, t0);
        osc.frequency.exponentialRampToValueAtTime(44, t0 + 0.16);
        g.gain.setValueAtTime(Math.max(0.0001, gain || 0.03), t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
        osc.connect(g);
        g.connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + 0.24);
      } catch (e) {
        /* 무시 */
      }
    }

    function sfxHit(judgment, lane, note) {
      var base = song.scale[(lane * 2 + (note.n % 2)) % song.scale.length];
      if (judgment === 'PERFECT') {
        pianoNote(base, 0.1, 0.6);
        pianoNote(base * 1.5, 0.035, 0.45, { delay: 0.006 });
      } else if (judgment === 'GREAT') {
        pianoNote(base, 0.075, 0.5);
      } else {
        pianoNote(base * 0.5, 0.06, 0.36);
      }
      if (fever) {
        pianoNote(base * 2, 0.03, 0.3, { delay: 0.02 });
      }
    }

    function sfxGold() {
      pianoNote(1046.5, 0.06, 0.4);
      pianoNote(1318.5, 0.05, 0.45, { delay: 0.06 });
      pianoNote(1568.0, 0.04, 0.5, { delay: 0.12 });
    }

    function sfxMiss() {
      if (!soundAllowed()) {
        return;
      }
      var ac = ensureAudio();
      if (!ac) {
        return;
      }
      try {
        var t0 = ac.currentTime;
        var osc = ac.createOscillator();
        var g = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, t0);
        osc.frequency.exponentialRampToValueAtTime(70, t0 + 0.2);
        g.gain.setValueAtTime(0.045, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
        osc.connect(g);
        g.connect(ac.destination);
        osc.start(t0);
        osc.stop(t0 + 0.26);
      } catch (e) {
        /* 무시 */
      }
    }

    function sfxFever() {
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        pianoNote(notes[i], 0.07, 0.55, { delay: i * 0.055 });
      }
    }

    function sfxFinish(good) {
      var seq = good
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [392, 349.23, 293.66, 246.94];
      for (var i = 0; i < seq.length; i++) {
        pianoNote(seq[i], 0.075, 0.55, { delay: i * 0.11 });
      }
    }

    /* ---------------- 4-5. 연출 헬퍼 ---------------- */
    function addParts(x, y, color, count, power, dirY) {
      for (var i = 0; i < count; i++) {
        var a = rand(0, TAU);
        var sp = rand(power * 0.3, power);
        partList.push({
          x: x,
          y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp + (dirY || 0),
          life: rand(0.24, 0.6),
          max: 0.6,
          r: rand(1.4, 3.8),
          c: color
        });
      }
    }

    function addRing(x, y, r0, r1, color, dur) {
      ringList.push({ x: x, y: y, r0: r0, r1: r1, life: dur || 0.4, max: dur || 0.4, c: color });
    }

    function addPop(x, y, text, color, size) {
      popList.push({
        x: x, y: y, text: text, c: color || '#eaf7ff',
        size: size || 20, life: 0.7, max: 0.7, vy: -58
      });
    }

    function addLaneBurst(lane, color) {
      laneBurst.push({ lane: lane, life: 0.36, max: 0.36, c: color });
    }

    function addShake(a) {
      shakeAmp = Math.min(16, shakeAmp + a);
    }

    function addFlash(a, color) {
      flash = Math.max(flash, a);
      flashColor = color || '#ffffff';
    }

    function setBanner(text, sub, color, dur) {
      banner = { text: text, sub: sub || '', color: color || C.gold, t: 0, max: dur || 1.4 };
    }

    function updateFx(dt) {
      var i;
      for (i = partList.length - 1; i >= 0; i--) {
        var p = partList[i];
        p.life -= dt;
        if (p.life <= 0) {
          partList.splice(i, 1);
          continue;
        }
        p.vy += 760 * dt;
        p.vx *= 0.98;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (i = ringList.length - 1; i >= 0; i--) {
        ringList[i].life -= dt;
        if (ringList[i].life <= 0) {
          ringList.splice(i, 1);
        }
      }
      for (i = popList.length - 1; i >= 0; i--) {
        var pp = popList[i];
        pp.life -= dt;
        if (pp.life <= 0) {
          popList.splice(i, 1);
          continue;
        }
        pp.vy += 30 * dt;
        pp.y += pp.vy * dt;
      }
      for (i = laneBurst.length - 1; i >= 0; i--) {
        laneBurst[i].life -= dt;
        if (laneBurst[i].life <= 0) {
          laneBurst.splice(i, 1);
        }
      }
      for (i = 0; i < 4; i++) {
        laneGlow[i] = Math.max(0, laneGlow[i] - dt * 3.1);
        lanePress[i] = Math.max(0, lanePress[i] - dt * 5.2);
      }
      if (flash > 0) {
        flash = Math.max(0, flash - dt * 2.9);
      }
      if (shakeAmp > 0.05) {
        shakeAmp *= Math.pow(0.002, dt);
        shakeX = rand(-shakeAmp, shakeAmp);
        shakeY = rand(-shakeAmp, shakeAmp);
      } else {
        shakeAmp = 0;
        shakeX = 0;
        shakeY = 0;
      }
      if (banner) {
        banner.t += dt;
        if (banner.t >= banner.max) {
          banner = null;
        }
      }
      beatPulse = Math.max(0, beatPulse - dt * 3.4);
    }

    /* ---------------- 4-6. 곡 진행 · 판정 ---------------- */
    function resetRun(idx) {
      songIndex = clamp(idx, 0, SONGS.length - 1);
      song = SONGS[songIndex];
      beat = 60 / song.bpm;
      notes = buildChart(song);
      totalNotes = notes.length;
      totalJudged = 0;
      score = 0;
      coins = 0;
      golden = 0;
      hearts = MAX_HEARTS;
      combo = 0;
      maxCombo = 0;
      counts = { perfect: 0, great: 0, good: 0, miss: 0 };
      fever = false;
      laneGlow = [0, 0, 0, 0];
      lanePress = [0, 0, 0, 0];
      laneHeld = [false, false, false, false];
      activeHolds = [null, null, null, null];
      partList.length = 0;
      ringList.length = 0;
      popList.length = 0;
      laneBurst.length = 0;
      flash = 0;
      shakeAmp = 0;
      banner = null;
      pulseBeat = -1;
      beatPulse = 0;
      t = 0;
      started = true;
      gameOver = false;
      cleared = false;
      endT = 0;
      for (var j = 0; j < notes.length; j++) {
        endT = Math.max(endT, notes[j].t + notes[j].dur);
      }
      endT += 1.8;
    }

    function startSong(idx) {
      resetRun(idx);
      ensureAudio();
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      setBanner(song.icon + ' ' + song.name, song.bpm + ' BPM · ' + song.tag, song.accent, 1.7);
    }

    function showPicker() {
      started = false;
      gameOver = false;
      cleared = false;
      overVeil.hidden = true;
      startVeil.hidden = false;
      pauseVeil.hidden = true;
      sfxFinish(true);
    }

    function accuracy() {
      var judged = counts.perfect + counts.great + counts.good + counts.miss;
      if (!judged) {
        return 0;
      }
      return (counts.perfect * 1 + counts.great * 0.7 + counts.good * 0.4) / judged;
    }

    function gradeOf(acc, miss, full) {
      if (full && acc >= 0.98 && miss === 0) {
        return 'SSS';
      }
      if (acc >= 0.94 && miss === 0) {
        return 'S';
      }
      if (acc >= 0.86) {
        return 'A';
      }
      if (acc >= 0.74) {
        return 'B';
      }
      if (acc >= 0.6) {
        return 'C';
      }
      return 'D';
    }

    function endRun(isClear) {
      if (gameOver) {
        return;
      }
      gameOver = true;
      cleared = !!isClear;
      for (var i = 0; i < 4; i++) {
        activeHolds[i] = null;
        laneHeld[i] = false;
      }
      var acc = accuracy();
      var grade = gradeOf(acc, counts.miss, isClear);
      var coinGain = clamp(Math.round(score / 240) + golden * 2, 1, MAX_COINS);
      coins = coinGain;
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
      if (typeof A.addCoins === 'function') {
        try {
          A.addCoins(coinGain, '피아노 타일');
        } catch (e) {
          /* 무시 */
        }
      }

      overCard.children[0].textContent = isClear ? 'STAGE CLEAR' : 'STAGE FAILED';
      gradeEl.textContent = grade;
      overScore.textContent = num(score);
      overBest.textContent = num(best);
      overCombo.textContent = num(maxCombo);
      overAcc.textContent = Math.round(acc * 100) + '%';
      overPerfect.textContent = num(counts.perfect);
      overCoin.textContent = coins + ' / ' + MAX_COINS;
      overMsg.textContent = song.icon + ' ' + song.name + ' · PERFECT ' + counts.perfect +
        ' / GREAT ' + counts.great + ' / GOOD ' + counts.good + ' / MISS ' + counts.miss +
        (isClear ? ' · 마지막까지 완주!' : ' · 하트를 모두 잃었습니다');
      overVeil.hidden = false;
      sfxFinish(isClear);
      addFlash(isClear ? 0.32 : 0.36, isClear ? '#ffd23f' : '#ff5a7a');
      addShake(isClear ? 8 : 14);
    }

    function penalty(reason) {
      hearts -= 1;
      combo = 0;
      fever = false;
      addFlash(0.32, '#ff5a7a');
      addShake(reason === 'empty' ? 6 : 9);
      addPop(VW * 0.5, JUDGE_Y - 130, reason === 'empty' ? 'EMPTY LANE' : 'MISS', C.red, 20);
      sfxMiss();
      if (hearts <= 0) {
        hearts = 0;
        endRun(false);
      }
    }

    function noteY(note, now) {
      return JUDGE_Y - (note.t - now) * song.speed;
    }

    function judgeText(res) {
      if (res === 'PERFECT') {
        return { text: 'PERFECT', color: C.gold, size: 22 };
      }
      if (res === 'GREAT') {
        return { text: 'GREAT', color: C.cyan, size: 19 };
      }
      if (res === 'GOOD') {
        return { text: 'GOOD', color: C.lime, size: 17 };
      }
      return { text: 'MISS', color: C.red, size: 18 };
    }

    function scoreFor(res, note) {
      var base = res === 'PERFECT' ? 120 : (res === 'GREAT' ? 82 : 46);
      if (note.type === 'gold') {
        base += 60;
      }
      var bonus = Math.min(110, combo * 2);
      return Math.round((base + bonus) * (fever ? 2 : 1));
    }

    function registerHit(note, res) {
      note.hit = true;
      note.judged = true;
      note.res = res;
      note.pop = 1;
      totalJudged += 1;
      if (res === 'PERFECT') {
        counts.perfect += 1;
      } else if (res === 'GREAT') {
        counts.great += 1;
      } else {
        counts.good += 1;
      }
      combo += 1;
      if (combo > maxCombo) {
        maxCombo = combo;
      }
      var gained = scoreFor(res, note);
      score += gained;

      var x = laneCenter(note.lane);
      laneGlow[note.lane] = 1;
      addLaneBurst(note.lane, LANE_C[note.lane].main);
      addRing(x, JUDGE_Y, 8, 54, LANE_C[note.lane].sub, 0.32);
      addParts(x, JUDGE_Y - 8, LANE_C[note.lane].sub, res === 'PERFECT' ? 12 : 6, 230, -80);
      var jt = judgeText(res);
      addPop(x, JUDGE_Y - 62, jt.text, jt.color, jt.size);
      sfxHit(res, note.lane, note);

      if (note.type === 'gold') {
        golden += 1;
        coins = clamp(coins + 0, 0, MAX_COINS);
        addPop(x, JUDGE_Y - 96, 'GOLD +2🪙', C.gold, 15);
        addParts(x, JUDGE_Y - 40, C.gold, 14, 280, -120);
        sfxGold();
      }

      if (!fever && combo >= FEVER_COMBO) {
        fever = true;
        setBanner('FEVER OVERDRIVE', '콤보 ' + combo + ' · 점수 ×2', C.pink, 2.1);
        addFlash(0.26, '#ff4fd8');
        for (var l = 0; l < 4; l++) {
          laneGlow[l] = 1;
          addRing(laneCenter(l), JUDGE_Y, 10, 120, LANE_C[l].main, 0.6);
        }
        sfxFever();
      } else if (fever && combo % 10 === 0) {
        addPop(VW * 0.5, 320, combo + ' COMBO ×2', C.gold, 20);
      }
    }

    function emptyTap(lane) {
      lanePress[lane] = 1;
      laneGlow[lane] = 0.4;
      penalty('empty');
    }

    function tryHit(lane) {
      if (!started || paused || gameOver) {
        return;
      }
      lanePress[lane] = 1;
      var now = t;
      var target = null;
      var bestDiff = 99;
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.lane !== lane || n.judged) {
          continue;
        }
        var diff = Math.abs(now - n.t);
        if (diff < bestDiff) {
          bestDiff = diff;
          target = n;
        }
      }
      if (!target || bestDiff > WIN_GOOD) {
        emptyTap(lane);
        return;
      }
      var res = bestDiff <= WIN_PERFECT ? 'PERFECT' : (bestDiff <= WIN_GREAT ? 'GREAT' : 'GOOD');
      registerHit(target, res);

      if (target.type === 'hold') {
        target.holding = true;
        activeHolds[lane] = target;
        laneHeld[lane] = true;
        addPop(laneCenter(lane), JUDGE_Y - 96, 'HOLD', LANE_C[lane].sub, 13);
      } else {
        laneHeld[lane] = true;
      }
    }

    function releaseLane(lane) {
      laneHeld[lane] = false;
      var hold = activeHolds[lane];
      if (!hold) {
        return;
      }
      activeHolds[lane] = null;
      hold.holding = false;
      if (t >= hold.t + hold.dur - 0.12) {
        /* 끝까지 유지 → 이미 완료 처리됨 */
        return;
      }
      /* 일찍 놓침 — 콤보만 끊고 하트는 유지 */
      hold.judged = true;
      counts.good += 1;
      totalJudged += 1;
      combo = 0;
      fever = false;
      addPop(laneCenter(lane), JUDGE_Y - 70, 'HOLD BREAK', C.violet, 14);
    }

    function updateHolds(dt) {
      for (var l = 0; l < 4; l++) {
        var h = activeHolds[l];
        if (!h) {
          continue;
        }
        if (t >= h.t + h.dur) {
          activeHolds[l] = null;
          h.holding = false;
          score += Math.round((110 + h.dur * 90) * (fever ? 2 : 1));
          combo += 1;
          if (combo > maxCombo) {
            maxCombo = combo;
          }
          laneGlow[l] = 1;
          addRing(laneCenter(l), JUDGE_Y, 12, 86, LANE_C[l].main, 0.5);
          addParts(laneCenter(l), JUDGE_Y - 10, LANE_C[l].sub, 12, 260, -130);
          addPop(laneCenter(l), JUDGE_Y - 66, 'HOLD PERFECT', C.gold, 15);
          pianoNote(song.scale[(l * 2 + 3) % song.scale.length], 0.08, 0.6);
        } else {
          score += Math.round(26 * dt * (fever ? 2 : 1));
          h.holdTick += dt;
          if (h.holdTick > 0.11) {
            h.holdTick = 0;
            addParts(laneCenter(l), JUDGE_Y - 8, LANE_C[l].sub, 2, 90, -70);
            if (Math.random() < 0.4) {
              pianoNote(song.scale[l] * 2, 0.02, 0.18);
            }
          }
        }
      }
    }

    function updateMisses() {
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.judged || n.holding) {
          continue;
        }
        if (t > n.t + WIN_MISS) {
          n.judged = true;
          n.res = 'MISS';
          totalJudged += 1;
          counts.miss += 1;
          penalty('miss');
          if (gameOver) {
            return;
          }
        }
      }
    }

    function update(dt) {
      t += dt;
      updateMisses();
      if (gameOver) {
        updateFx(dt);
        return;
      }
      updateHolds(dt);
      updateFx(dt);

      /* 배경 비트 펄스 */
      var bi = Math.floor(t / beat);
      if (bi !== pulseBeat) {
        pulseBeat = bi;
        beatPulse = 1;
        kick(bi % 4 === 0 ? 0.045 : 0.022);
      }

      if (t > endT && totalJudged >= totalNotes) {
        endRun(true);
      }
    }

    /* ---------------- 4-7. 그리기 ---------------- */
    function drawBackground() {
      var bg = ctx.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#12061e');
      bg.addColorStop(0.42, '#0a0618');
      bg.addColorStop(1, '#03020a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, VW, VH);

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var a = s.a * (0.6 + 0.4 * Math.sin(t * s.sp + s.ph));
        ctx.fillStyle = 'rgba(190,226,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }

      /* 무대 바닥 광원 */
      var glow = ctx.createRadialGradient(VW * 0.5, JUDGE_Y + 40, 20, VW * 0.5, JUDGE_Y + 40, 380);
      glow.addColorStop(0, 'rgba(255,79,216,0.14)');
      glow.addColorStop(0.45, 'rgba(56,242,255,0.07)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, HUD_H, VW, VH - HUD_H);

      /* 원경 스크린 라인 */
      ctx.save();
      ctx.globalAlpha = 0.16 + beatPulse * 0.1;
      ctx.strokeStyle = 'rgba(255,79,216,0.5)';
      ctx.lineWidth = 1;
      for (var k = 0; k < 4; k++) {
        var yy = JUDGE_Y - 200 - k * 44;
        ctx.beginPath();
        ctx.moveTo(40, yy);
        ctx.lineTo(VW - 40, yy);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawLanes() {
      for (var l = 0; l < LANES; l++) {
        var acc = LANE_C[l];
        var x = l * LANE_W;

        /* 기본 레인 */
        var lg = ctx.createLinearGradient(0, HUD_H, 0, VH);
        lg.addColorStop(0, acc.glow + '0.02)');
        lg.addColorStop(0.62, acc.glow + '0.05)');
        lg.addColorStop(1, acc.glow + '0.14)');
        ctx.fillStyle = lg;
        ctx.fillRect(x + 1.5, HUD_H, LANE_W - 3, VH - HUD_H);

        /* 히트 라이트업 */
        var lit = Math.max(laneGlow[l], lanePress[l] * 0.8);
        if (lit > 0.01) {
          var lg2 = ctx.createLinearGradient(0, HUD_H, 0, JUDGE_Y + 90);
          lg2.addColorStop(0, acc.glow + '0)');
          lg2.addColorStop(0.7, acc.glow + (0.05 + lit * 0.16).toFixed(3) + ')');
          lg2.addColorStop(1, acc.glow + (0.1 + lit * 0.34).toFixed(3) + ')');
          ctx.fillStyle = lg2;
          ctx.fillRect(x + 1.5, HUD_H, LANE_W - 3, JUDGE_Y + 90 - HUD_H);
        }

        /* FEVER 무지개 레인 */
        if (fever) {
          var hue = (t * 220 + l * 90) % 360;
          ctx.save();
          ctx.globalAlpha = 0.1 + 0.07 * Math.sin(t * 9 + l);
          ctx.fillStyle = 'hsl(' + hue.toFixed(0) + ',100%,60%)';
          ctx.fillRect(x + 2, HUD_H, LANE_W - 4, VH - HUD_H);
          ctx.restore();
        }

        /* 레인 구분선 */
        ctx.strokeStyle = 'rgba(140,200,235,0.09)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, HUD_H);
        ctx.lineTo(x + 0.5, VH);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(140,200,235,0.09)';
      ctx.beginPath();
      ctx.moveTo(VW - 0.5, HUD_H);
      ctx.lineTo(VW - 0.5, VH);
      ctx.stroke();

      /* 스크롤 스피드 라인 — 낙하 속도감 */
      if (started && !gameOver) {
        ctx.save();
        var span = 62;
        var off = (t * song.speed * 0.5) % span;
        ctx.strokeStyle = 'rgba(159,216,255,0.5)';
        ctx.lineWidth = 1;
        for (var k = 0; k < 14; k++) {
          var yy = HUD_H + ((k * span + off) % (VH - HUD_H));
          var fade = Math.min(1, (yy - HUD_H) / 220) * 0.12;
          ctx.globalAlpha = fade;
          ctx.beginPath();
          ctx.moveTo(0, yy);
          ctx.lineTo(VW, yy);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawJudgeLine() {
      var jy = JUDGE_Y;
      ctx.save();
      ctx.shadowColor = 'rgba(255,79,216,0.8)';
      ctx.shadowBlur = 14;
      var jg = ctx.createLinearGradient(0, jy - 2, 0, jy + 2);
      jg.addColorStop(0, 'rgba(255,79,216,0.2)');
      jg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      jg.addColorStop(1, 'rgba(255,79,216,0.2)');
      ctx.fillStyle = jg;
      ctx.fillRect(0, jy - 1.6, VW, 3.2);
      ctx.restore();

      /* 판정 존 */
      var zg = ctx.createLinearGradient(0, jy + 3, 0, jy + 34);
      zg.addColorStop(0, 'rgba(255,255,255,0.1)');
      zg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = zg;
      ctx.fillRect(0, jy + 3, VW, 32);

      /* 키 패드 */
      var keyLabels = ['D', 'F', 'J', 'K'];
      for (var l = 0; l < LANES; l++) {
        var acc = LANE_C[l];
        var px = l * LANE_W + 6;
        var pw = LANE_W - 12;
        var py = jy + 12;
        var ph = 74;
        var lit = Math.max(lanePress[l], laneGlow[l] * 0.6);

        var pg = ctx.createLinearGradient(0, py, 0, py + ph);
        pg.addColorStop(0, acc.glow + (0.1 + lit * 0.4).toFixed(3) + ')');
        pg.addColorStop(1, acc.glow + (0.03 + lit * 0.18).toFixed(3) + ')');
        ctx.fillStyle = pg;
        roundRect(ctx, px, py, pw, ph, 12);
        ctx.fill();

        ctx.strokeStyle = acc.glow + (0.4 + lit * 0.55).toFixed(3) + ')';
        ctx.lineWidth = 1.4 + lit * 1.6;
        roundRect(ctx, px, py, pw, ph, 12);
        ctx.stroke();

        ctx.fillStyle = lit > 0.4 ? '#ffffff' : rgba(acc.sub, 0.72);
        ctx.font = '900 20px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(keyLabels[l], px + pw * 0.5, py + ph * 0.44);
        ctx.font = '800 9px ' + FONT;
        ctx.fillStyle = 'rgba(220,240,255,0.4)';
        ctx.fillText(String(l + 1), px + pw * 0.5, py + ph * 0.78);

        /* 히트 시 방사 링 */
        if (lit > 0.5) {
          ctx.strokeStyle = acc.glow + ((lit - 0.5) * 1.2).toFixed(3) + ')';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(px + pw * 0.5, py + ph * 0.5, 18 + (1 - lit) * 34, 0, TAU);
          ctx.stroke();
        }
      }
    }

    function tileRect(lane) {
      return { x: lane * LANE_W + 7, w: LANE_W - 14 };
    }

    function drawTiles() {
      var now = t;
      var acc = song.accent;
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.judged && !n.holding) {
          continue;
        }
        var y = noteY(n, now);
        var tail = n.type === 'hold' ? n.dur * song.speed : 0;
        if (y < HUD_H - TILE_H * 1.6 && y + tail < HUD_H) {
          continue;
        }
        if (y > VH + 20) {
          continue;
        }
        var laneAcc = LANE_C[n.lane];
        var r = tileRect(n.lane);

        if (n.type === 'hold') {
          var bottom = y + tail;
          var top = Math.min(y, bottom);
          var hh = Math.max(TILE_H * 0.6, Math.abs(tail));
          var beam = n.holding ? 1 : 0.6;
          var hg = ctx.createLinearGradient(0, top, 0, top + hh);
          hg.addColorStop(0, rgba(laneAcc.main, 0.42 * beam));
          hg.addColorStop(0.4, rgba(laneAcc.main, 0.26 * beam));
          hg.addColorStop(1, rgba(laneAcc.sub, 0.14 * beam));
          ctx.fillStyle = hg;
          roundRect(ctx, r.x + 8, top + TILE_H * 0.4, r.w - 16, Math.max(8, hh - TILE_H * 0.4), 10);
          ctx.fill();
          ctx.strokeStyle = rgba(laneAcc.sub, 0.36 * beam);
          ctx.lineWidth = 1.2;
          ctx.stroke();

          /* 지속 빔 */
          if (n.holding) {
            var bg3 = ctx.createLinearGradient(0, y, 0, VH);
            bg3.addColorStop(0, rgba(laneAcc.sub, 0.5));
            bg3.addColorStop(0.3, rgba(laneAcc.main, 0.16));
            bg3.addColorStop(1, rgba(laneAcc.main, 0));
            ctx.fillStyle = bg3;
            ctx.fillRect(r.x + 12, y, r.w - 24, VH - y);
          }
        }

        /* 타일 본체 */
        var ty = y - TILE_H;
        var g;
        if (n.type === 'gold') {
          g = ctx.createLinearGradient(0, ty, 0, ty + TILE_H);
          g.addColorStop(0, 'rgba(255,242,176,0.96)');
          g.addColorStop(0.45, 'rgba(255,210,63,0.95)');
          g.addColorStop(1, 'rgba(214,150,20,0.9)');
        } else {
          g = ctx.createLinearGradient(0, ty, 0, ty + TILE_H);
          g.addColorStop(0, rgba(laneAcc.sub, 0.34));
          g.addColorStop(0.32, rgba(laneAcc.main, 0.96));
          g.addColorStop(1, rgba(laneAcc.main, 0.46));
        }
        ctx.save();
        if (n.type === 'gold') {
          ctx.shadowColor = 'rgba(255,210,63,0.75)';
          ctx.shadowBlur = 16;
        } else {
          ctx.shadowColor = laneAcc.glow + '0.6)';
          ctx.shadowBlur = 10;
        }
        ctx.fillStyle = g;
        roundRect(ctx, r.x, ty, r.w, TILE_H, 9);
        ctx.fill();
        ctx.restore();

        /* 상단 하이라이트 */
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        roundRect(ctx, r.x + 4, ty + 5, r.w - 8, 4, 2);
        ctx.fill();

        /* 테두리 */
        ctx.strokeStyle = n.type === 'gold' ? 'rgba(255,255,255,0.85)' : rgba(laneAcc.sub, 0.8);
        ctx.lineWidth = 1.5;
        roundRect(ctx, r.x, ty, r.w, TILE_H, 9);
        ctx.stroke();

        /* 내부 심볼 */
        if (n.type === 'gold') {
          ctx.font = '900 30px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🪙', r.x + r.w * 0.5, ty + TILE_H * 0.48);
        } else if (n.type === 'hold') {
          ctx.strokeStyle = rgba('#ffffff', 0.7);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(r.x + r.w * 0.5, ty + TILE_H * 0.5, 9, 0, TAU);
          ctx.stroke();
          ctx.fillStyle = rgba('#ffffff', 0.7);
          ctx.beginPath();
          ctx.arc(r.x + r.w * 0.5, ty + TILE_H * 0.5, 3.4, 0, TAU);
          ctx.fill();
        } else {
          ctx.strokeStyle = rgba('#ffffff', 0.28);
          ctx.lineWidth = 1.2;
          var cx = r.x + r.w * 0.5;
          var cy = ty + TILE_H * 0.5;
          ctx.beginPath();
          ctx.moveTo(cx - 9, cy);
          ctx.lineTo(cx + 9, cy);
          ctx.moveTo(cx, cy - 9);
          ctx.lineTo(cx, cy + 9);
          ctx.stroke();
        }

        /* 히트 팝 */
        if (n.pop > 0) {
          ctx.save();
          ctx.globalAlpha = n.pop;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          roundRect(ctx, r.x - (1 - n.pop) * 12, ty - (1 - n.pop) * 12, r.w + (1 - n.pop) * 24, TILE_H + (1 - n.pop) * 24, 12);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    function drawFx() {
      var i;
      for (i = 0; i < ringList.length; i++) {
        var rg = ringList[i];
        var k = 1 - rg.life / rg.max;
        var radius = lerp(rg.r0, rg.r1, k);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.85;
        ctx.strokeStyle = rg.c;
        ctx.lineWidth = Math.max(1, 4 * (1 - k));
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, radius, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      for (i = 0; i < partList.length; i++) {
        var p = partList[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.35 + a * 0.85), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (i = 0; i < popList.length; i++) {
        var pp = popList[i];
        var pa = clamp(pp.life / pp.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = pa;
        ctx.font = '900 ' + pp.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(3,2,10,0.82)';
        ctx.strokeText(pp.text, pp.x, pp.y);
        ctx.fillStyle = pp.c;
        ctx.fillText(pp.text, pp.x, pp.y);
        ctx.restore();
      }
    }

    function drawHud() {
      var hg = ctx.createLinearGradient(0, 0, 0, HUD_H);
      hg.addColorStop(0, 'rgba(12,6,26,0.97)');
      hg.addColorStop(1, 'rgba(5,5,16,0.8)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = 'rgba(255,79,216,0.26)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(VW, HUD_H - 0.5);
      ctx.stroke();

      /* 곡 정보 */
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = '800 11px ' + FONT;
      ctx.fillStyle = 'rgba(190,228,248,0.86)';
      ctx.fillText(song.icon + ' ' + song.name, 16, 22);
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillStyle = 'rgba(160,192,218,0.62)';
      ctx.fillText(song.bpm + ' BPM · ' + song.tag, 16, 36);

      /* SCORE */
      ctx.font = '800 9px ' + FONT;
      ctx.fillStyle = 'rgba(160,205,230,0.6)';
      ctx.fillText('SCORE', 16, 58);
      ctx.font = '900 24px ' + FONT;
      ctx.fillStyle = C.white;
      ctx.fillText(num(score), 16, 82);

      /* BEST */
      ctx.font = '800 8.5px ' + FONT;
      ctx.fillStyle = 'rgba(160,205,230,0.45)';
      ctx.fillText('BEST', 172, 58);
      ctx.font = '900 15px ' + FONT;
      ctx.fillStyle = rgba(C.gold, 0.86);
      ctx.fillText(num(best), 172, 76);

      /* 콤보 */
      if (combo >= 2) {
        ctx.textAlign = 'center';
        ctx.font = '900 30px ' + FONT;
        ctx.fillStyle = fever ? rgba(C.pink, 0.7 + 0.3 * Math.sin(t * 10)) : C.gold;
        ctx.fillText(String(combo), VW * 0.5, 44);
        ctx.font = '800 9px ' + FONT;
        ctx.fillStyle = fever ? rgba(C.pink, 0.9) : 'rgba(220,235,250,0.6)';
        ctx.fillText(fever ? 'FEVER ×2' : 'COMBO', VW * 0.5, 58);
      }

      /* 하트 */
      for (var h = 0; h < MAX_HEARTS; h++) {
        var hx = VW - 26 - h * 26;
        var on = h < hearts;
        ctx.save();
        ctx.globalAlpha = on ? 1 : 0.22;
        ctx.fillStyle = on ? '#ff4f7a' : '#9fb4c8';
        heartPath(ctx, hx, 30, 17);
        ctx.fill();
        if (on) {
          ctx.strokeStyle = 'rgba(255,190,210,0.8)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      /* 진행 바 */
      var prog = clamp(t / Math.max(0.001, endT), 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, 16, 88, VW - 32, 4, 2);
      ctx.fill();
      var pg2 = ctx.createLinearGradient(16, 0, VW - 16, 0);
      pg2.addColorStop(0, '#38f2ff');
      pg2.addColorStop(0.5, '#ff4fd8');
      pg2.addColorStop(1, '#ffd23f');
      ctx.fillStyle = pg2;
      roundRect(ctx, 16, 88, Math.max(2, (VW - 32) * prog), 4, 2);
      ctx.fill();

      /* 남은 타일 */
      ctx.textAlign = 'right';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillStyle = 'rgba(160,190,215,0.4)';
      ctx.fillText(totalJudged + ' / ' + totalNotes, VW - 16, 84);
    }

    function drawComboBloom() {
      if (combo < 5) {
        return;
      }
      var a = clamp((combo - 5) / 40, 0, 0.55);
      var g = ctx.createRadialGradient(VW * 0.5, JUDGE_Y - 120, 20, VW * 0.5, JUDGE_Y - 120, 260);
      g.addColorStop(0, (fever ? 'rgba(255,79,216,' : 'rgba(56,242,255,') + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, HUD_H, VW, VH - HUD_H);
    }

    function drawBanner() {
      if (!banner) {
        return;
      }
      var k = banner.t / banner.max;
      var a = k > 0.86 ? (1 - k) / 0.14 : Math.min(1, k / 0.12);
      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var y = 300;
      ctx.font = '900 29px ' + FONT;
      var tw = ctx.measureText(banner.text).width;
      ctx.fillStyle = 'rgba(4,2,12,0.68)';
      roundRect(ctx, VW * 0.5 - tw * 0.5 - 18, y - 26, tw + 36, 44, 15);
      ctx.fill();
      ctx.strokeStyle = rgba(banner.color, 0.5);
      ctx.lineWidth = 1.4;
      roundRect(ctx, VW * 0.5 - tw * 0.5 - 18, y - 26, tw + 36, 44, 15);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(4,2,12,0.9)';
      ctx.strokeText(banner.text, VW * 0.5, y);
      ctx.save();
      ctx.shadowColor = banner.color;
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(banner.text, VW * 0.5, y);
      ctx.restore();
      ctx.fillStyle = banner.color;
      ctx.fillText(banner.text, VW * 0.5, y);
      if (banner.sub) {
        ctx.font = '800 13px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeText(banner.sub, VW * 0.5, y + 27);
        ctx.fillStyle = 'rgba(234,247,255,0.92)';
        ctx.fillText(banner.sub, VW * 0.5, y + 27);
      }
      ctx.restore();
    }

    function drawFeverFrame() {
      if (!fever) {
        return;
      }
      ctx.save();
      for (var i = 0; i < 3; i++) {
        var hue = (t * 200 + i * 40) % 360;
        ctx.globalAlpha = 0.32 - i * 0.09;
        ctx.strokeStyle = 'hsl(' + hue.toFixed(0) + ',100%,62%)';
        ctx.lineWidth = 3 - i * 0.6;
        ctx.strokeRect(3 + i * 4, HUD_H + 2 + i * 4, VW - 6 - i * 8, VH - HUD_H - 6 - i * 8);
      }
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
      if (started && !gameOver) {
        drawLanes();
        drawJudgeLine();
        drawTiles();
        drawComboBloom();
        drawFx();
      } else {
        drawLanes();
        drawJudgeLine();
        drawFx();
      }
      ctx.restore();

      drawFeverFrame();
      drawHud();
      drawBanner();
      drawPauseDim();

      if (flash > 0) {
        ctx.fillStyle = rgba(flashColor, flash * 0.55);
        ctx.fillRect(0, 0, VW, VH);
      }

      var vg = ctx.createRadialGradient(VW * 0.5, VH * 0.46, VH * 0.34, VW * 0.5, VH * 0.5, VH * 0.9);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.52)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);
    }

    /* ---------------- 4-8. 입력 ---------------- */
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

    function laneAtX(x) {
      return clamp(Math.floor(x / LANE_W), 0, LANES - 1);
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

    var pointerLane = {};
    var lanePointerCount = [0, 0, 0, 0];

    function onPointerDown(e) {
      if (paused || !started || gameOver) {
        return;
      }
      var p = toVirtual(e.clientX, e.clientY);
      if (p.y < HUD_H - 4) {
        return;
      }
      var lane = laneAtX(p.x);
      pointerLane[e.pointerId] = lane;
      lanePointerCount[lane] += 1;
      if (canvas.setPointerCapture) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch (err) {
          /* 무시 */
        }
      }
      tryHit(lane);
      e.preventDefault();
    }

    function onPointerUp(e) {
      var lane = pointerLane[e.pointerId];
      if (lane === undefined) {
        return;
      }
      delete pointerLane[e.pointerId];
      lanePointerCount[lane] = Math.max(0, lanePointerCount[lane] - 1);
      if (lanePointerCount[lane] === 0) {
        releaseLane(lane);
      }
    }

    var KEY_MAP = {
      'd': 0, 'D': 0, '1': 0,
      'f': 1, 'F': 1, '2': 1,
      'j': 2, 'J': 2, '3': 2,
      'k': 3, 'K': 3, '4': 3
    };

    function onKeyDown(e) {
      if (isTypingTarget(e.target)) {
        return;
      }
      if (!started || paused || gameOver) {
        return;
      }
      if (e.repeat) {
        e.preventDefault();
        return;
      }
      var lane = KEY_MAP[e.key];
      if (lane === undefined) {
        return;
      }
      e.preventDefault();
      laneHeld[lane] = true;
      tryHit(lane);
    }

    function onKeyUp(e) {
      var lane = KEY_MAP[e.key];
      if (lane === undefined) {
        return;
      }
      releaseLane(lane);
    }

    function onVisibility() {
      if (document.hidden && started && !gameOver) {
        setPaused(true);
      }
    }

    function onSongClick(e) {
      var btn = e.currentTarget;
      var id = btn.getAttribute('data-song');
      var idx = 0;
      for (var i = 0; i < SONGS.length; i++) {
        if (SONGS[i].id === id) {
          idx = i;
        }
      }
      startSong(idx);
    }

    function onRetryClick() {
      startSong(songIndex);
    }

    function onPickClick() {
      showPicker();
    }

    function onResumeClick() {
      setPaused(false);
    }

    function onPauseVeilClick() {
      setPaused(false);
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

    /* ---------------- 4-9. 메인 루프 ---------------- */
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
          t += dt * 0.6;
          updateFx(dt);
        }
      }
      draw();
    }

    /* ---------------- 4-10. 정리 ---------------- */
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
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      for (var i = 0; i < songBtns.length; i++) {
        songBtns[i].removeEventListener('click', onSongClick);
      }
      retryBtn.removeEventListener('click', onRetryClick);
      pickBtn.removeEventListener('click', onPickClick);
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
      notes.length = 0;
      partList.length = 0;
      ringList.length = 0;
      popList.length = 0;
      laneBurst.length = 0;
    }

    /* ---------------- 4-11. 초기화 ---------------- */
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

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) {
        setPaused(v);
      });
    }

    for (var bi = 0; bi < songBtns.length; bi++) {
      songBtns[bi].addEventListener('click', onSongClick);
    }
    retryBtn.addEventListener('click', onRetryClick);
    pickBtn.addEventListener('click', onPickClick);
    resumeBtn.addEventListener('click', onResumeClick);
    pauseVeil.addEventListener('click', onPauseVeilClick);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    resize();
    startVeil.hidden = false;
    overVeil.hidden = true;
    pauseVeil.hidden = true;
    notes = buildChart(SONGS[0]);
    totalNotes = notes.length;
    endT = 2;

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
        startSong(songIndex);
      },
      resize: resize,
      __qa: function () {
        var up = [];
        for (var i = 0; i < notes.length && up.length < 6; i++) {
          var n = notes[i];
          if (!n.judged && !n.holding && n.t >= t - 0.05) {
            up.push({ lane: n.lane, dt: Math.round((n.t - t) * 1000) / 1000, type: n.type, dur: n.dur });
          }
        }
        return {
          started: started,
          paused: paused,
          over: gameOver,
          cleared: cleared,
          song: song.id,
          bpm: song.bpm,
          score: score,
          best: best,
          coins: coins,
          golden: golden,
          combo: combo,
          maxCombo: maxCombo,
          hearts: hearts,
          fever: fever,
          t: Math.round(t * 100) / 100,
          endT: Math.round(endT * 100) / 100,
          totalNotes: totalNotes,
          judged: totalJudged,
          counts: counts,
          accuracy: Math.round(accuracy() * 1000) / 1000,
          lanes: [laneCenter(0), laneCenter(1), laneCenter(2), laneCenter(3)],
          judgeY: JUDGE_Y,
          upcoming: up
        };
      }
    };
  }

  /* ==========================================================================
   * 5. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'piano-tiles',
    name: '네온 피아노 타일: 하이퍼 터치',
    icon: '🎹',
    genre: '스피드',
    desc: '4레인 고속 네온 타일 리듬 아케이드. 타일을 칠 때마다 신스 피아노 음이 울리고, 곡 3종(월광 네온 115 · 터키 사이버 행진곡 142 · 하이퍼 캐논 168 BPM) · 롱노트 · 골든 타일 · 15콤보 FEVER OVERDRIVE.',
    accents: ['#ff4fd8', '#ffd23f'],
    keywords: '피아노 타일 리듬 음악 리듬게임 신스 멜로디 4레인 하이퍼 터치 스피드 아케이드',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
