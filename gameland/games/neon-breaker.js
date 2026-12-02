/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON SMASH BREAKER : 보스 브릭  (id: neon-smash-breaker)
 * ----------------------------------------------------------------------------
 *  v4.2 신작 1호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  구성        : 멀티볼 · 레이저 패들 · 관통 파이어볼 · 자석 캐치
 *                3연속 파괴 콤보 → FEVER TIME(점수 ×2 + 네온 잔상)
 *                웨이브마다 보스 브릭(실드 / 이동 / 분열 패턴)
 *                60fps WebAudio 타격음 · 터치 드래그 + 화면 버튼 + 키보드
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

  var WALL_L = 18;
  var WALL_R = 462;
  var CEIL = 92;              // HUD 아래 = 벽 상단
  var FLOOR_Y = 800;
  var PADDLE_Y = 726;
  var PADDLE_H = 14;
  var PADDLE_BASE_W = 96;
  var BALL_R = 8;

  var COLS = 9;
  var BRICK_W = 44;
  var BRICK_H = 20;
  var BRICK_GAP = 5;
  var GRID_X = (VW - (COLS * BRICK_W + (COLS - 1) * BRICK_GAP)) / 2;
  var GRID_Y = 176;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  /* 팔레트 */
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

  var BRICK_COLORS = ['#38f2ff', '#7bf7a8', '#b79bff', '#ff4fd8', '#ffd23f', '#ffa04a'];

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

  function easeOutCubic(t) {
    var u = 1 - t;
    return 1 - u * u * u;
  }

  function easeInCubic(t) {
    return t * t * t;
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

  function drawHeart(ctx, x, y, s, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 10, s / 10);
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.bezierCurveTo(-9, -2, -6, -10, 0, -5);
    ctx.bezierCurveTo(6, -10, 9, -2, 0, 4);
    ctx.closePath();
    if (filled) {
      ctx.fillStyle = '#ff4fd8';
      ctx.shadowColor = '#ff4fd8';
      ctx.shadowBlur = 8;
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,79,216,0.32)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }

  function star(ctx, x, y, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI * 0.5 + (i / 10) * TAU;
      var rr = i % 2 === 0 ? r : r * 0.44;
      if (i === 0) {
        ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      } else {
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* ==========================================================================
   * 2. 카드 프리뷰 (포털 그리드 카드에서 도는 미니 연출)
   * ========================================================================== */
  function preview(ctx, w, h, time) {
    var t = time || 0;
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#12062a');
    bg.addColorStop(0.55, '#08051c');
    bg.addColorStop(1, '#05030f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    /* 배경 격자 */
    ctx.strokeStyle = 'rgba(56,242,255,0.10)';
    ctx.lineWidth = 1;
    var i;
    for (i = 0; i < 8; i++) {
      var gy = ((i / 8) * h + (t * 12) % (h / 8)) % h;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    /* 벽돌 */
    var cols = 6;
    var bw = (w * 0.82) / cols;
    var bh = Math.max(5, h * 0.035);
    var gx = w * 0.09;
    var gy0 = h * 0.28;
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < cols; c++) {
        if (r === 2 && c === 2) {
          continue;
        }
        var col = BRICK_COLORS[(r * 2 + c) % BRICK_COLORS.length];
        var wob = Math.sin(t * 2 + r + c * 0.6) * 0.5;
        var g = ctx.createLinearGradient(gx + c * bw, gy0 + r * (bh + 4),
          gx + c * bw + bw - 3, gy0 + r * (bh + 4) + bh);
        g.addColorStop(0, mixHex(col, '#ffffff', 0.35 + wob * 0.04));
        g.addColorStop(1, mixHex(col, '#1a0930', 0.45));
        ctx.fillStyle = g;
        roundRect(ctx, gx + c * bw, gy0 + r * (bh + 4), bw - 3, bh, 3);
        ctx.fill();
      }
    }

    /* 보스 브릭 */
    var bx = w * 0.5 + Math.sin(t * 0.9) * w * 0.12;
    var by = h * 0.16;
    ctx.save();
    ctx.shadowColor = '#ff4fd8';
    ctx.shadowBlur = 18;
    var bgg = ctx.createLinearGradient(bx - w * 0.18, by, bx + w * 0.18, by + h * 0.1);
    bgg.addColorStop(0, '#ff8fe4');
    bgg.addColorStop(0.5, '#ff4fd8');
    bgg.addColorStop(1, '#7a2a8f');
    ctx.fillStyle = bgg;
    roundRect(ctx, bx - w * 0.18, by, w * 0.36, h * 0.1, 5);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(bx - w * 0.07, by + h * 0.05, Math.max(2, w * 0.012), 0, TAU);
    ctx.arc(bx + w * 0.07, by + h * 0.05, Math.max(2, w * 0.012), 0, TAU);
    ctx.fill();

    /* 공 + 잔상 */
    var px = w * (0.5 + Math.sin(t * 1.7) * 0.34);
    var py = h * (0.5 + Math.cos(t * 2.1) * 0.24);
    for (i = 5; i > 0; i--) {
      var a = i / 5;
      ctx.fillStyle = rgba('#38f2ff', 0.06 * a);
      ctx.beginPath();
      ctx.arc(px - Math.cos(t * 2.1) * i * 4, py + Math.sin(t * 1.7) * i * 3.4, Math.max(2, w * 0.022) + i, 0, TAU);
      ctx.fill();
    }
    ctx.save();
    ctx.shadowColor = '#38f2ff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#eaf7ff';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.4, w * 0.026), 0, TAU);
    ctx.fill();
    ctx.restore();

    /* 패들 */
    var px2 = w * (0.5 + Math.sin(t * 1.15) * 0.24);
    var py2 = h * 0.84;
    var pw = w * 0.34;
    var pg = ctx.createLinearGradient(px2 - pw / 2, py2, px2 + pw / 2, py2 + h * 0.028);
    pg.addColorStop(0, '#38f2ff');
    pg.addColorStop(0.5, '#eaf7ff');
    pg.addColorStop(1, '#ff4fd8');
    ctx.save();
    ctx.shadowColor = '#38f2ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = pg;
    roundRect(ctx, px2 - pw / 2, py2, pw, h * 0.028, h * 0.014);
    ctx.fill();
    ctx.restore();

    /* 스캔라인 */
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (i = 0; i < h; i += 4) {
      ctx.fillRect(0, i, w, 1);
    }
    var vg = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.3, w * 0.5, h * 0.5, h * 0.9);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  /* ==========================================================================
   * 3. 주입 스타일시트 (destroy 시 제거)
   * ========================================================================== */
  var CSS_TEXT = [
    '.nsb-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
    'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
    'background:#05030f;font-family:', FONT, ';}',
    '.nsb-host [hidden]{display:none !important;}',
    '.nsb-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
    'display:block;touch-action:none;}',
    '.nsb-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
    'justify-content:center;padding:16px;box-sizing:border-box;',
    'background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.14),',
    'rgba(5,3,15,0.88) 55%,rgba(5,3,15,0.97));}',
    '.nsb-card{width:min(430px,100%);max-height:94%;overflow:auto;box-sizing:border-box;',
    'padding:22px 20px 18px;border-radius:22px;text-align:center;color:#e9f7ff;',
    'background:linear-gradient(165deg,rgba(30,10,46,0.97),rgba(8,4,20,0.98));',
    'border:1.5px solid rgba(56,242,255,0.55);',
    'box-shadow:0 0 32px rgba(56,242,255,0.24),0 0 60px rgba(255,79,216,0.16),',
    'inset 0 0 40px rgba(255,79,216,0.07);}',
    '.nsb-icon{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(56,242,255,0.7));}',
    '.nsb-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
    'background:linear-gradient(90deg,#38f2ff,#ff4fd8);-webkit-background-clip:text;',
    'background-clip:text;color:transparent;}',
    '.nsb-genre{margin-top:5px;font-size:10.5px;letter-spacing:2.4px;color:#9fe4ff;opacity:0.85;}',
    '.nsb-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c8d8ea;}',
    '.nsb-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;',
    'font-size:12.5px;line-height:1.7;color:#a9c2d8;}',
    '.nsb-rules li{display:flex;gap:8px;margin-bottom:3px;}',
    '.nsb-rules b{color:#ff8fd8;font-weight:700;flex:0 0 auto;}',
    '.nsb-btn{margin-top:18px;display:inline-flex;align-items:center;justify-content:center;',
    'width:100%;padding:14px 18px;border:0;border-radius:14px;font-size:16px;',
    'font-weight:800;letter-spacing:0.4px;color:#05121a;cursor:pointer;',
    'background:linear-gradient(90deg,#38f2ff,#9df7ff 40%,#ff4fd8);',
    'box-shadow:0 6px 24px rgba(56,242,255,0.32);',
    'transition:transform 0.1s ease,box-shadow 0.1s ease;}',
    '.nsb-btn:active{transform:scale(0.965);}',
    '.nsb-note{margin-top:10px;font-size:11px;line-height:1.6;color:#7f96ad;}',
    '.nsb-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
    '.nsb-stat{padding:10px 8px;border-radius:12px;background:rgba(56,242,255,0.07);',
    'border:1px solid rgba(56,242,255,0.18);}',
    '.nsb-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#8fd4e8;}',
    '.nsb-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;',
    'color:#eaf7ff;font-variant-numeric:tabular-nums;}',
    '.nsb-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;',
    'color:#ff8fd8;}',
    '.nsb-pause-ico{font-size:40px;}'
  ].join('');

  /* ==========================================================================
   * 4. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};

    /* ---------------- 4-1. DOM ---------------- */
    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nsb-style', '1');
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
    host.className = 'nsb-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nsb-cv';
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

    /* 시작 카드 */
    var startVeil = el('div', 'nsb-veil');
    var startCard = el('div', 'nsb-card');
    startCard.appendChild(el('div', 'nsb-icon', '🧱'));
    startCard.appendChild(el('div', 'nsb-title', '네온 스매시 브레이커'));
    startCard.appendChild(el('div', 'nsb-genre', 'BOSS BRICK · NEON BREAKER'));
    startCard.appendChild(el('div', 'nsb-desc',
      '웨이브마다 나타나는 보스 브릭을 부숴라. ' +
      '패들을 밀어 공을 튕기고, 3연속 파괴로 FEVER TIME을 터뜨려 점수를 두 배로.'));

    var ruleList = el('ul', 'nsb-rules');
    var ruleData = [
      ['조작', '드래그 · ←→ / A·D · 화면 ◀ ▶'],
      ['발사', '탭 · Space · RELEASE 버튼'],
      ['파워업', '멀티볼 · 레이저 · 파이어볼 · 자석'],
      ['보스', '실드 타이밍 · 이동 · 분열 패턴']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      ruleList.appendChild(li);
    }
    startCard.appendChild(ruleList);

    var startBtn = el('button', 'nsb-btn', '▶ 스매시 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nsb-note', '하트 3개 · 한 판 최대 40코인 · 포털 일시정지 버튼'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* 결과 카드 */
    var overVeil = el('div', 'nsb-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'nsb-card');
    overCard.appendChild(el('div', 'nsb-over-title', 'GAME OVER'));
    overCard.appendChild(el('div', 'nsb-genre', 'NEON SMASH BREAKER'));

    var stats = el('div', 'nsb-stats');
    var stScore = el('div', 'nsb-stat');
    stScore.appendChild(el('span', '', 'SCORE'));
    var overScore = el('strong', '', '0');
    stScore.appendChild(overScore);
    stats.appendChild(stScore);

    var stBest = el('div', 'nsb-stat');
    stBest.appendChild(el('span', '', 'BEST'));
    var overBest = el('strong', '', '0');
    stBest.appendChild(overBest);
    stats.appendChild(stBest);

    var stWave = el('div', 'nsb-stat');
    stWave.appendChild(el('span', '', 'WAVE'));
    var overWave = el('strong', '', '1');
    stWave.appendChild(overWave);
    stats.appendChild(stWave);

    var stCoin = el('div', 'nsb-stat');
    stCoin.appendChild(el('span', '', 'COINS'));
    var overCoin = el('strong', '', '0 / 40');
    stCoin.appendChild(overCoin);
    stats.appendChild(stCoin);

    overCard.appendChild(stats);
    var overMsg = el('div', 'nsb-desc', '');
    overCard.appendChild(overMsg);
    var restartBtn = el('button', 'nsb-btn', '↻ 다시 도전');
    restartBtn.type = 'button';
    overCard.appendChild(restartBtn);
    overCard.appendChild(el('div', 'nsb-note', '보스의 실드가 열린 순간을 노리세요'));
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* 일시정지 카드 */
    var pauseVeil = el('div', 'nsb-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nsb-card');
    pauseCard.appendChild(el('div', 'nsb-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'nsb-title', '일시정지'));
    pauseCard.appendChild(el('div', 'nsb-desc', '탭하면 계속됩니다'));
    var resumeBtn = el('button', 'nsb-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 4-2. 상태 ---------------- */
    var started = false;
    var paused = false;
    var gameOver = false;
    var t = 0;

    var score = 0;
    var best = (typeof A.best === 'number' && isFinite(A.best)) ? A.best : 0;
    var coins = 0;
    var lives = 3;
    var wave = 1;
    var bricksBroken = 0;
    var bossKills = 0;
    var maxCombo = 0;

    var combo = 0;
    var comboT = 0;
    var feverT = 0;
    var feverPulse = 0;

    var bricks = [];
    var bosses = [];
    var balls = [];
    var powers = [];
    var lasers = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var starsBg = [];
    var bossIntro = 0;
    var waveDelay = 0;
    var banner = null;
    var flash = 0;
    var shakeAmp = 0;
    var shakeX = 0;
    var shakeY = 0;
    var laserCd = 0;
    var launchHint = 0;

    var paddle = {
      x: VW * 0.5,
      w: PADDLE_BASE_W,
      targetW: PADDLE_BASE_W,
      h: PADDLE_H,
      laserT: 0,
      fireT: 0,
      magnetT: 0,
      flash: 0,
      tilt: 0
    };

    var keys = { left: false, right: false };
    var press = { left: false, right: false };
    var pointer = { active: false, x: 0, moved: 0, downAt: 0 };

    for (var si = 0; si < 46; si++) {
      starsBg.push({
        x: rand(0, VW),
        y: rand(CEIL, FLOOR_Y),
        r: rand(0.6, 2.1),
        a: rand(0.12, 0.55),
        sp: rand(4, 18)
      });
    }

    /* ---------------- 4-3. 오디오 ---------------- */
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
        return; /* 포털 신스가 있으면 sfx() 쪽에서 처리 */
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

    /* 포털 신스 우선, 없으면 내부 폴백 */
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
          blip(560, 0.07, 'triangle', 0.05);
          break;
        case 'brick':
          blip(720, 0.05, 'square', 0.045, 920);
          break;
        case 'smash':
          blip(420 + (arg || 0) * 40, 0.12, 'triangle', 0.07, 180);
          break;
        case 'bounce':
          blip(340, 0.06, 'triangle', 0.06, 470);
          break;
        case 'coin':
          blip(980, 0.08, 'triangle', 0.07, 1320);
          break;
        case 'power':
          blip(660, 0.12, 'square', 0.05, 1180);
          break;
        case 'laser':
          blip(1380, 0.05, 'square', 0.03, 640);
          break;
        case 'fire':
          blip(1600, 0.18, 'sawtooth', 0.05, 500);
          break;
        case 'combo':
          blip(620 + Math.min(8, arg || 0) * 90, 0.1, 'triangle', 0.06, 900);
          break;
        case 'fever':
          blip(880, 0.16, 'triangle', 0.07, 1568);
          break;
        case 'boom':
          blip(arg ? 108 : 210, arg ? 0.44 : 0.2, 'sine', 0.08, 40);
          break;
        case 'invalid':
          blip(190, 0.12, 'sawtooth', 0.05, 140);
          break;
        case 'over':
          blip(110, 0.6, 'sine', 0.07, 60);
          break;
        default:
          blip(440, 0.06, 'sine', 0.04);
          break;
      }
    }

    /* ---------------- 4-4. 리사이즈 ---------------- */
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

    /* ---------------- 4-5. 이펙트 ---------------- */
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
        var sp = rand(50, 320);
        parts.push(makeParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
          rand(0.24, 0.68), rand(1.4, 3.8), color, 'spark'));
      }
      if (parts.length > 560) {
        parts.splice(0, parts.length - 560);
      }
    }

    function confettiBurst(x, y, n) {
      var cols = ['#38f2ff', '#ff4fd8', '#ffd23f', '#7bf7a8', '#b79bff'];
      for (var i = 0; i < n; i++) {
        var a = rand(-Math.PI * 0.92, -Math.PI * 0.08);
        var sp = rand(120, 430);
        parts.push(makeParticle(x, y, Math.cos(a) * sp, Math.sin(a) * sp,
          rand(0.5, 1.15), rand(2, 4.6), pick(cols), 'confetti'));
      }
      if (parts.length > 560) {
        parts.splice(0, parts.length - 560);
      }
    }

    function shockRing(x, y, r0, color, strength) {
      var st = strength || 1;
      rings.push({
        x: x, y: y, r: r0, rMax: r0 + 120 * st,
        life: 0.5, max: 0.5, color: color, w: 3.2
      });
    }

    function addText(x, y, txt, color, size) {
      texts.push({ x: x, y: y, txt: txt, color: color || '#fff', size: size || 22, life: 1, max: 1 });
      if (texts.length > 34) {
        texts.shift();
      }
    }

    function shake(a) {
      shakeAmp = Math.max(shakeAmp, a);
    }

    function showBanner(text, sub, color, dur) {
      banner = { text: text, sub: sub || '', color: color || C.white, t: dur || 1.9, max: dur || 1.9 };
    }

    /* ---------------- 4-6. 코인 · 점수 ---------------- */
    function giveCoins(n) {
      var room = MAX_COINS - coins;
      if (room <= 0) {
        return;
      }
      var give = Math.min(n, room);
      coins += give;
      try {
        if (typeof A.addCoins === 'function') {
          A.addCoins(give, 'neon-smash');
        }
      } catch (e) {
        /* 무시 */
      }
    }

    function addScore(n, x, y, color, big) {
      var mult = feverT > 0 ? 2 : 1;
      var gain = Math.round(n * mult);
      score += gain;
      if (x !== undefined) {
        addText(x, y, '+' + gain, color || C.white, big ? 24 : 18);
      }
      return gain;
    }

    /* ---------------- 4-7. 공 ---------------- */
    function ballSpeed() {
      return Math.min(690, 428 + (wave - 1) * 15);
    }

    function makeBall(x, y, speed, ang) {
      return {
        x: x, y: y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        r: BALL_R,
        stuck: false,
        fire: false,
        trail: [],
        spin: rand(0, TAU)
      };
    }

    function spawnStuckBall() {
      var b = makeBall(paddle.x, PADDLE_Y - BALL_R - 2, ballSpeed(), -Math.PI / 2);
      b.stuck = true;
      b.vx = 0;
      b.vy = 0;
      balls.push(b);
    }

    function launchBalls() {
      var launched = false;
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b.stuck) {
          continue;
        }
        b.stuck = false;
        var rel = clamp((b.x - paddle.x) / (paddle.w * 0.5), -1, 1);
        var ang = -Math.PI / 2 + rel * 0.7;
        var sp = ballSpeed();
        b.vx = Math.cos(ang) * sp;
        b.vy = Math.sin(ang) * sp;
        launched = true;
      }
      if (launched) {
        sfx('tap');
        paddle.flash = 0.2;
        sparkBurst(paddle.x, PADDLE_Y - 6, C.cyan, 8);
      }
    }

    /* ---------------- 4-8. 보스 브릭 ---------------- */
    function spawnBoss(kind, waveNo) {
      var kindName = kind === 0 ? '이동' : (kind === 1 ? '실드' : '분열');
      var hp = Math.min(34, 5 + waveNo * 2.4);
      var bw = Math.min(224, 152 + waveNo * 7);
      bosses.push({
        x: VW * 0.5,
        y: 108,
        w: bw,
        h: 46,
        hp: hp,
        maxHp: hp,
        kind: kind,
        kindName: kindName,
        shieldOn: false,
        shieldT: 1.6,
        dir: Math.random() < 0.5 ? -1 : 1,
        speed: 42 + waveNo * 9,
        phase: rand(0, TAU),
        flash: 0,
        splitDone: false,
        dead: false
      });
      bossIntro = 1.4;
      sfx('waveHorn');
      showBanner('보스 브릭 · ' + kindName, kind === 1 ? '실드가 열린 순간을 노려라!' : (kind === 0 ? '움직이는 표적을 맞혀라!' : '분열하면 조각까지 부숴라!'), C.pink, 2.2);
    }

    function bossAt(bx, by, bb) {
      return bx > bb.x && bx < bb.x + bb.w && by > bb.y && by < bb.y + bb.h;
    }

    function hitBoss(bb, ball) {
      if (bb.dead) {
        return false;
      }
      var nx = clamp(ball.x, bb.x, bb.x + bb.w);
      var ny = clamp(ball.y, bb.y, bb.y + bb.h);
      var dx = ball.x - nx;
      var dy = ball.y - ny;
      if (dx * dx + dy * dy > ball.r * ball.r) {
        return false;
      }
      if (bb.kind === 1 && bb.shieldOn) {
        /* 실드 — 반사만 되고 데미지 없음 */
        var cx = bb.x + bb.w * 0.5;
        ball.vy = Math.abs(ball.vy) * (ball.y < bb.y + bb.h * 0.5 ? -1 : 1);
        ball.vx += (ball.x < cx ? -40 : 40);
        ball.y += ball.vy > 0 ? 6 : -6;
        shockRing(ball.x, bb.y + bb.h * 0.5, 16, C.cyan, 0.7);
        addText(ball.x, bb.y - 16, 'SHIELD', C.cyan, 18);
        sfx('invalid');
        bb.flash = 0.2;
        return true;
      }
      bb.hp -= ball.fire ? 2 : 1;
      bb.flash = 0.24;
      shockRing(ball.x, ball.y, 12, C.pink, 0.8);
      sparkBurst(ball.x, ball.y, C.pink, 10);
      addScore(40, ball.x, ball.y - 18, C.pink, false);
      sfx('smash', 3);
      shake(4);
      if (!ball.fire) {
        var ccx = bb.x + bb.w * 0.5;
        var ccy = bb.y + bb.h * 0.5;
        var ox = (bb.w * 0.5 + ball.r) - Math.abs(ball.x - ccx);
        var oy = (bb.h * 0.5 + ball.r) - Math.abs(ball.y - ccy);
        if (ox < oy) {
          ball.vx = -ball.vx;
          ball.x += (ball.x < ccx ? -1 : 1) * ox;
        } else {
          ball.vy = -ball.vy;
          ball.y += (ball.y < ccy ? -1 : 1) * oy;
        }
      }
      if (bb.hp <= 0) {
        killBoss(bb);
      } else if (bb.kind === 2 && !bb.splitDone && bb.hp <= bb.maxHp * 0.5) {
        splitBoss(bb);
      }
      return true;
    }

    function killBoss(bb) {
      if (bb.dead) {
        return;
      }
      bb.dead = true;
      bossKills++;
      addScore(500, bb.x + bb.w * 0.5, bb.y + bb.h * 0.5, C.gold, true);
      giveCoins(3);
      confettiBurst(bb.x + bb.w * 0.5, bb.y + bb.h * 0.5, 34);
      shockRing(bb.x + bb.w * 0.5, bb.y + bb.h * 0.5, 24, C.gold, 1.6);
      flash = Math.max(flash, 0.35);
      shake(16);
      sfx('boom', true);
      addText(bb.x + bb.w * 0.5, bb.y - 24, 'BOSS BREAK!', C.gold, 26);
      for (var i = bosses.length - 1; i >= 0; i--) {
        if (bosses[i] === bb) {
          bosses.splice(i, 1);
        }
      }
      checkWaveClear();
    }

    function splitBoss(bb) {
      bb.splitDone = true;
      var half = bb.w * 0.42;
      var leftHp = Math.max(2, Math.ceil(bb.hp * 0.6));
      var rightHp = Math.max(2, Math.ceil(bb.hp * 0.6));
      var parent = { x: bb.x, y: bb.y, w: bb.w, kind: bb.kind };
      bb.dead = true;
      for (var i = bosses.length - 1; i >= 0; i--) {
        if (bosses[i] === bb) {
          bosses.splice(i, 1);
        }
      }
      var specs = [
        { x: parent.x + half * 0.55, hp: leftHp, dir: -1 },
        { x: parent.x + parent.w * 0.5 + half * 0.55, hp: rightHp, dir: 1 }
      ];
      for (var s = 0; s < specs.length; s++) {
        bosses.push({
          x: clamp(specs[s].x, WALL_L + half * 0.5, WALL_R - half * 0.5),
          y: parent.y + 8,
          w: half,
          h: 38,
          hp: specs[s].hp,
          maxHp: specs[s].hp,
          kind: 2,
          kindName: '분열 조각',
          shieldOn: false,
          shieldT: 1.6,
          dir: specs[s].dir,
          speed: 78,
          phase: rand(0, TAU),
          flash: 0,
          splitDone: true,
          dead: false
        });
      }
      shockRing(bb.x + bb.w * 0.5, bb.y + bb.h * 0.5, 18, C.violet, 1.2);
      sparkBurst(bb.x + bb.w * 0.5, bb.y + bb.h * 0.5, C.violet, 22);
      addText(bb.x + bb.w * 0.5, bb.y - 18, 'SPLIT!', C.violet, 22);
      sfx('boom', false);
      shake(8);
    }

    /* ---------------- 4-9. 벽돌 ---------------- */
    function brickKindFor(r, c, w) {
      if (r === 0 && w >= 2 && (c % 3 === 1)) {
        return 'strong';
      }
      if (w >= 3 && r === 1 && (c % 4 === 2)) {
        return 'explosive';
      }
      if (r === 2 && c === 4) {
        return 'coin';
      }
      return 'normal';
    }

    function buildWave(w) {
      bricks.length = 0;
      bosses.length = 0;
      powers.length = 0;
      lasers.length = 0;
      balls.length = 0;

      var rows = Math.min(8, 3 + Math.floor((w + 1) / 2));
      var pattern = (w - 1) % 4;
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < COLS; c++) {
          if (pattern === 1 && (r + c) % 2 === 0) {
            continue;
          }
          if (pattern === 2 && Math.abs(c - 4) > rows - r) {
            continue;
          }
          if (pattern === 3 && r === 0 && (c === 0 || c === COLS - 1)) {
            continue;
          }
          var kind = brickKindFor(r, c, w);
          var hp = kind === 'strong' ? 2 : 1;
          var col = BRICK_COLORS[(r + (kind === 'strong' ? 3 : 0)) % BRICK_COLORS.length];
          if (kind === 'explosive') {
            col = C.orange;
          } else if (kind === 'coin') {
            col = C.gold;
          }
          bricks.push({
            x: GRID_X + c * (BRICK_W + BRICK_GAP),
            y: GRID_Y + r * (BRICK_H + BRICK_GAP),
            w: BRICK_W,
            h: BRICK_H,
            hp: hp,
            maxHp: hp,
            kind: kind,
            color: col,
            flash: 0,
            dead: false,
            seed: rand(0, TAU)
          });
        }
      }

      var bossKind = (w + 1) % 3; /* 1웨이브: 이동 → 실드 → 분열 */
      spawnBoss(bossKind, w);
      paddle.targetW = PADDLE_BASE_W;
      paddle.laserT = 0;
      paddle.fireT = 0;
      paddle.magnetT = 0;
      paddle.wideT = 0;
      laserCd = 0;
      spawnStuckBall();
      launchHint = 1.6;
      combo = 0;
      comboT = 0;
    }

    function damageBrick(b, ball) {
      if (b.dead) {
        return;
      }
      b.hp -= 1;
      b.flash = 0.18;
      if (b.hp > 0) {
        sfx('brick');
        sparkBurst(ball.x, ball.y, b.color, 5);
        addScore(12, ball.x, ball.y - 14, b.color, false);
        return;
      }
      destroyBrick(b, ball.x, ball.y);
    }

    function destroyBrick(b, hx, hy) {
      if (b.dead) {
        return;
      }
      b.dead = true;
      bricksBroken++;
      combo++;
      comboT = 2.6;
      if (combo > maxCombo) {
        maxCombo = combo;
      }
      if (combo >= 3 && feverT <= 0) {
        startFever();
      }
      var base = b.kind === 'strong' ? 55 : (b.kind === 'explosive' ? 65 : (b.kind === 'coin' ? 45 : 30));
      addScore(base, hx, hy - 16, b.color, combo >= 3);
      sparkBurst(hx, hy, b.color, b.kind === 'explosive' ? 22 : 12);
      shockRing(hx, hy, 8, b.color, b.kind === 'explosive' ? 1.1 : 0.55);
      sfx('smash', Math.min(6, combo));
      shake(b.kind === 'explosive' ? 7 : 2);

      if (b.kind === 'explosive') {
        explodeAt(b.x + b.w * 0.5, b.y + b.h * 0.5);
      }
      if (b.kind === 'coin') {
        giveCoins(2);
        sfx('coin');
        addText(b.x + b.w * 0.5, b.y - 8, '+2🪙', C.gold, 18);
      }
      if (bricksBroken % 8 === 0) {
        giveCoins(1);
      }
      if (Math.random() < 0.17) {
        dropPower(b.x + b.w * 0.5, b.y + b.h * 0.5);
      }
      for (var i = bricks.length - 1; i >= 0; i--) {
        if (bricks[i] === b) {
          bricks.splice(i, 1);
        }
      }
      checkWaveClear();
    }

    function explodeAt(x, y) {
      flash = Math.max(flash, 0.18);
      shockRing(x, y, 18, C.orange, 1.8);
      confettiBurst(x, y, 16);
      sfx('boom', false);
      for (var i = bricks.length - 1; i >= 0; i--) {
        var o = bricks[i];
        if (o.dead) {
          continue;
        }
        if (dist(x, y, o.x + o.w * 0.5, o.y + o.h * 0.5) < 92) {
          o.hp = 0;
          destroyBrick(o, o.x + o.w * 0.5, o.y + o.h * 0.5);
        }
      }
    }

    /* ---------------- 4-10. 파워업 ---------------- */
    var POWER_KINDS = {
      multi: { color: '#7bf7a8', label: '멀티볼' },
      laser: { color: '#38f2ff', label: '레이저' },
      fire: { color: '#ffa04a', label: '파이어볼' },
      magnet: { color: '#b79bff', label: '자석' },
      wide: { color: '#ff4fd8', label: '와이드' },
      coin: { color: '#ffd23f', label: '코인' }
    };

    function dropPower(x, y) {
      var bag = [
        ['multi', 20], ['laser', 22], ['fire', 20], ['magnet', 15], ['wide', 13], ['coin', 10]
      ];
      var sum = 0;
      for (var i = 0; i < bag.length; i++) {
        sum += bag[i][1];
      }
      var r = Math.random() * sum;
      var kind = 'laser';
      for (var k = 0; k < bag.length; k++) {
        r -= bag[k][1];
        if (r <= 0) {
          kind = bag[k][0];
          break;
        }
      }
      powers.push({
        x: x, y: y, vy: 118, kind: kind,
        r: 12, spin: rand(0, TAU), life: 14
      });
    }

    function applyPower(kind) {
      sfx('power');
      paddle.flash = 0.28;
      if (kind === 'multi') {
        var src = null;
        for (var i = 0; i < balls.length; i++) {
          if (!balls[i].stuck) {
            src = balls[i];
            break;
          }
        }
        if (!src && balls.length) {
          src = balls[0];
        }
        var add = Math.min(2, 6 - balls.length);
        for (var a = 0; a < add; a++) {
          var ang = rand(-Math.PI * 0.85, -Math.PI * 0.15);
          var sp = ballSpeed();
          var nb = makeBall(paddle.x + rand(-40, 40), PADDLE_Y - 40, sp, ang);
          balls.push(nb);
          if (src && src.stuck) {
            nb.stuck = false;
          }
        }
        addText(paddle.x, PADDLE_Y - 60, 'MULTI BALL', C.lime, 22);
      } else if (kind === 'laser') {
        paddle.laserT = 9;
        addText(paddle.x, PADDLE_Y - 60, 'LASER PADDLE', C.cyan, 22);
      } else if (kind === 'fire') {
        paddle.fireT = 8;
        addText(paddle.x, PADDLE_Y - 60, 'FIRE BALL', C.orange, 22);
        sfx('fire');
      } else if (kind === 'magnet') {
        paddle.magnetT = 10;
        addText(paddle.x, PADDLE_Y - 60, 'MAGNET CATCH', C.violet, 22);
      } else if (kind === 'wide') {
        paddle.targetW = 148;
        paddle.wideT = 12;
        addText(paddle.x, PADDLE_Y - 60, 'WIDE PADDLE', C.pink, 22);
      } else if (kind === 'coin') {
        giveCoins(3);
        addText(paddle.x, PADDLE_Y - 60, '+3 🪙', C.gold, 22);
        sfx('coin');
      }
    }

    /* ---------------- 4-11. 피버 ---------------- */
    function startFever() {
      feverT = 6;
      feverPulse = 0;
      combo = 0;
      comboT = 0;
      flash = Math.max(flash, 0.3);
      shake(10);
      sfx('fever');
      showBanner('FEVER TIME', '파괴 점수 ×2 · 네온 잔상', C.gold, 1.8);
      shockRing(paddle.x, PADDLE_Y - 30, 30, C.gold, 2.0);
      confettiBurst(paddle.x, PADDLE_Y - 30, 24);
    }

    /* ---------------- 4-12. 웨이브 ---------------- */
    function checkWaveClear() {
      if (waveDelay > 0 || bricks.length > 0 || bosses.length > 0 || gameOver) {
        return;
      }
      waveDelay = 1.3;
      wave++;
      addScore(300, VW * 0.5, 430, C.gold, true);
      giveCoins(2);
      showBanner('WAVE CLEAR', '다음 웨이브 준비…', C.cyan, 1.5);
      confettiBurst(VW * 0.5, 420, 30);
      sfx('finale');
    }

    /* ---------------- 4-13. 판 진행 ---------------- */
    function resetRun() {
      score = 0;
      coins = 0;
      lives = 3;
      wave = 1;
      bricksBroken = 0;
      bossKills = 0;
      maxCombo = 0;
      combo = 0;
      comboT = 0;
      feverT = 0;
      feverPulse = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      powers.length = 0;
      lasers.length = 0;
      balls.length = 0;
      bosses.length = 0;
      bricks.length = 0;
      paddle.x = VW * 0.5;
      paddle.w = PADDLE_BASE_W;
      paddle.targetW = PADDLE_BASE_W;
      paddle.laserT = 0;
      paddle.fireT = 0;
      paddle.magnetT = 0;
      paddle.wideT = 0;
      paddle.flash = 0;
      paddle.tilt = 0;
      shakeAmp = 0;
      flash = 0;
      banner = null;
      waveDelay = 0;
      bossIntro = 0;
      gameOver = false;
      paused = false;
      launchHint = 0;
      keys.left = false;
      keys.right = false;
      press.left = false;
      press.right = false;
      pointer.active = false;
    }

    function startRun() {
      resetRun();
      started = true;
      ensureAudio();
      buildWave(wave);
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
      showBanner('WAVE 1', '공을 발사해 벽돌을 부숴라!', C.cyan, 1.8);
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
        ? '최고 기록! 보스 브릭이 아직 남아 있습니다.'
        : '실드가 열린 순간, 다시 노려보세요.';
      overVeil.hidden = false;
      pauseVeil.hidden = true;
      flash = Math.max(flash, 0.3);
      shake(12);
    }

    function loseLife() {
      lives--;
      combo = 0;
      comboT = 0;
      feverT = 0;
      sfx('invalid');
      shake(10);
      flash = Math.max(flash, 0.22);
      if (lives <= 0) {
        endRun();
        return;
      }
      addText(VW * 0.5, 640, '❤ -1', C.pink, 26);
      spawnStuckBall();
      launchHint = 1.4;
    }

    /* ---------------- 4-14. 일시정지 ---------------- */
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
      pointer.active = false;
      keys.left = false;
      keys.right = false;
      press.left = false;
      press.right = false;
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

    /* ---------------- 4-15. 업데이트 ---------------- */
    function updatePaddle(dt) {
      var des = paddle.x;
      if (pointer.active) {
        des = pointer.x;
      } else {
        var dir = (keys.right || press.right ? 1 : 0) - (keys.left || press.left ? 1 : 0);
        if (dir !== 0) {
          paddle.x += dir * 460 * dt;
          des = paddle.x;
        }
      }
      var half = paddle.w * 0.5;
      des = clamp(des, WALL_L + half, WALL_R - half);
      var prev = paddle.x;
      paddle.x += (des - paddle.x) * Math.min(1, 18 * dt);
      paddle.x = clamp(paddle.x, WALL_L + half, WALL_R - half);
      paddle.tilt = lerp(paddle.tilt, clamp((paddle.x - prev) / (dt * 460 + 0.0001), -1, 1), Math.min(1, 10 * dt));

      paddle.w += (paddle.targetW - paddle.w) * Math.min(1, 8 * dt);
      if (paddle.wideT > 0) {
        paddle.wideT -= dt;
        if (paddle.wideT <= 0) {
          paddle.targetW = PADDLE_BASE_W;
        }
      }
      if (paddle.laserT > 0) {
        paddle.laserT -= dt;
        laserCd -= dt;
        if (laserCd <= 0) {
          laserCd = 0.2;
          lasers.push({ x: paddle.x - paddle.w * 0.42, y: PADDLE_Y - 10, vy: -940 });
          lasers.push({ x: paddle.x + paddle.w * 0.42, y: PADDLE_Y - 10, vy: -940 });
          sfx('laser');
        }
      }
      if (paddle.fireT > 0) {
        paddle.fireT -= dt;
      }
      if (paddle.magnetT > 0) {
        paddle.magnetT -= dt;
      }
      if (paddle.flash > 0) {
        paddle.flash = Math.max(0, paddle.flash - dt * 3);
      }
    }

    function updateBosses(dt) {
      for (var i = bosses.length - 1; i >= 0; i--) {
        var bb = bosses[i];
        if (bb.dead) {
          bosses.splice(i, 1);
          continue;
        }
        bb.phase += dt;
        if (bb.flash > 0) {
          bb.flash = Math.max(0, bb.flash - dt * 3.2);
        }
        if (bb.kind === 0) {
          /* 이동 */
          bb.x += bb.dir * bb.speed * dt;
          if (bb.x < WALL_L + bb.w * 0.5) {
            bb.x = WALL_L + bb.w * 0.5;
            bb.dir = 1;
          }
          if (bb.x > WALL_R - bb.w * 0.5) {
            bb.x = WALL_R - bb.w * 0.5;
            bb.dir = -1;
          }
        } else if (bb.kind === 1) {
          /* 실드 */
          bb.shieldT -= dt;
          if (bb.shieldT <= 0) {
            bb.shieldOn = !bb.shieldOn;
            bb.shieldT = bb.shieldOn ? 1.5 : 1.7;
            if (!bb.shieldOn) {
              sfx('tick');
              addText(bb.x + bb.w * 0.5, bb.y - 12, '실드 OPEN', C.lime, 17);
            }
          }
        } else {
          /* 분열 조각 · 좌우 왕복 */
          bb.x += bb.dir * bb.speed * dt;
          if (bb.x < WALL_L + bb.w * 0.5) {
            bb.x = WALL_L + bb.w * 0.5;
            bb.dir = 1;
          }
          if (bb.x > WALL_R - bb.w * 0.5) {
            bb.x = WALL_R - bb.w * 0.5;
            bb.dir = -1;
          }
          bb.y = 116 + Math.sin(bb.phase * 1.8) * 12;
        }
      }
    }

    function bounceWalls(b) {
      if (b.x - b.r < WALL_L) {
        b.x = WALL_L + b.r;
        b.vx = Math.abs(b.vx);
        sfx('bounce');
        sparkBurst(WALL_L, b.y, C.cyan, 3);
      }
      if (b.x + b.r > WALL_R) {
        b.x = WALL_R - b.r;
        b.vx = -Math.abs(b.vx);
        sfx('bounce');
        sparkBurst(WALL_R, b.y, C.cyan, 3);
      }
      if (b.y - b.r < CEIL) {
        b.y = CEIL + b.r;
        b.vy = Math.abs(b.vy);
        sfx('bounce');
        sparkBurst(b.x, CEIL, C.cyan, 3);
      }
    }

    function bouncePaddle(b) {
      if (b.vy <= 0) {
        return false;
      }
      var top = PADDLE_Y;
      if (b.y + b.r < top || b.y - b.r > top + paddle.h + 8) {
        return false;
      }
      if (Math.abs(b.x - paddle.x) > paddle.w * 0.5 + b.r) {
        return false;
      }
      if (paddle.magnetT > 0) {
        b.stuck = true;
        b.vx = 0;
        b.vy = 0;
        b.y = top - b.r - 2;
        sfx('power');
        addText(b.x, top - 44, 'CATCH', C.violet, 18);
        return true;
      }
      var rel = clamp((b.x - paddle.x) / (paddle.w * 0.5), -1, 1);
      /* 정중앙 반사로 같은 열만 계속 때리는 루프를 막는 미세 각도 지터 */
      var jitter = rand(-0.13, 0.13);
      var ang = -Math.PI / 2 + rel * 0.95 + jitter;
      var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * 1.014;
      sp = clamp(sp, ballSpeed() * 0.92, 690);
      b.vx = Math.cos(ang) * sp;
      b.vy = Math.sin(ang) * sp;
      b.y = top - b.r - 0.6;
      paddle.flash = 0.18;
      sfx('bounce');
      sparkBurst(b.x, top, C.cyan, 5);
      return true;
    }

    function hitBricksForBall(b) {
      if (b.fire) {
        for (var i = bricks.length - 1; i >= 0; i--) {
          var br = bricks[i];
          if (br.dead) {
            continue;
          }
          var nx = clamp(b.x, br.x, br.x + br.w);
          var ny = clamp(b.y, br.y, br.y + br.h);
          var dx = b.x - nx;
          var dy = b.y - ny;
          if (dx * dx + dy * dy <= b.r * b.r) {
            br.hp = 0;
            destroyBrick(br, b.x, b.y);
          }
        }
        return;
      }
      for (var j = bricks.length - 1; j >= 0; j--) {
        var brick = bricks[j];
        if (brick.dead) {
          continue;
        }
        var cx = brick.x + brick.w * 0.5;
        var cy = brick.y + brick.h * 0.5;
        var nx2 = clamp(b.x, brick.x, brick.x + brick.w);
        var ny2 = clamp(b.y, brick.y, brick.y + brick.h);
        var ddx = b.x - nx2;
        var ddy = b.y - ny2;
        if (ddx * ddx + ddy * ddy > b.r * b.r) {
          continue;
        }
        var ox = (brick.w * 0.5 + b.r) - Math.abs(b.x - cx);
        var oy = (brick.h * 0.5 + b.r) - Math.abs(b.y - cy);
        if (ox < oy) {
          b.vx = -b.vx;
          b.x += (b.x < cx ? -1 : 1) * Math.max(0.5, ox);
        } else {
          b.vy = -b.vy;
          b.y += (b.y < cy ? -1 : 1) * Math.max(0.5, oy);
        }
        damageBrick(brick, b);
        return;
      }
    }

    function updateBalls(dt) {
      for (var i = balls.length - 1; i >= 0; i--) {
        var b = balls[i];
        b.fire = paddle.fireT > 0;
        if (b.stuck) {
          b.x = clamp(paddle.x, WALL_L + b.r, WALL_R - b.r);
          b.y = PADDLE_Y - b.r - 2;
          b.trail.length = 0;
          continue;
        }
        b.spin += dt * 9;
        var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        var steps = Math.max(1, Math.ceil(sp * dt / 7));
        var sdt = dt / steps;
        for (var s = 0; s < steps; s++) {
          b.x += b.vx * sdt;
          b.y += b.vy * sdt;
          bounceWalls(b);
          bouncePaddle(b);
          if (b.stuck) {
            break;
          }
          hitBricksForBall(b);
          for (var bi = bosses.length - 1; bi >= 0; bi--) {
            hitBoss(bosses[bi], b);
          }
        }
        /* 잔상 트레일 */
        b.trail.push({ x: b.x, y: b.y, life: 0.34 });
        while (b.trail.length > (feverT > 0 ? 16 : 8)) {
          b.trail.shift();
        }
        for (var ti = b.trail.length - 1; ti >= 0; ti--) {
          b.trail[ti].life -= dt * 2.4;
          if (b.trail[ti].life <= 0) {
            b.trail.splice(ti, 1);
          }
        }
        if (b.y - b.r > FLOOR_Y) {
          sparkBurst(b.x, FLOOR_Y, C.red, 8);
          balls.splice(i, 1);
        }
      }
      if (!gameOver && started && balls.length === 0 && waveDelay <= 0) {
        loseLife();
      }
    }

    function updatePowers(dt) {
      for (var i = powers.length - 1; i >= 0; i--) {
        var p = powers[i];
        p.y += p.vy * dt;
        p.spin += dt * 4;
        p.life -= dt;
        var caught = p.y > PADDLE_Y - 14 && p.y < PADDLE_Y + paddle.h + 10 &&
          Math.abs(p.x - paddle.x) < paddle.w * 0.5 + 14;
        if (caught) {
          applyPower(p.kind);
          powers.splice(i, 1);
          continue;
        }
        if (p.y > FLOOR_Y + 20 || p.life <= 0) {
          powers.splice(i, 1);
        }
      }
    }

    function updateLasers(dt) {
      for (var i = lasers.length - 1; i >= 0; i--) {
        var L = lasers[i];
        L.y += L.vy * dt;
        var hit = false;
        for (var j = bricks.length - 1; j >= 0; j--) {
          var br = bricks[j];
          if (br.dead) {
            continue;
          }
          if (L.x > br.x && L.x < br.x + br.w && L.y > br.y && L.y < br.y + br.h) {
            br.hp = 0;
            destroyBrick(br, L.x, L.y);
            hit = true;
            break;
          }
        }
        if (!hit) {
          for (var k = bosses.length - 1; k >= 0; k--) {
            var bb = bosses[k];
            if (bb.kind === 1 && bb.shieldOn) {
              continue;
            }
            if (bossAt(L.x, L.y, bb)) {
              laserBossHit(bb, L.x, L.y);
              hit = true;
              break;
            }
          }
        }
        if (hit || L.y < CEIL) {
          lasers.splice(i, 1);
        }
      }
    }

    function laserBossHit(bb, x, y) {
      bb.hp -= 1;
      bb.flash = 0.2;
      sparkBurst(x, y, C.cyan, 8);
      addScore(25, x, y - 12, C.cyan, false);
      sfx('smash', 1);
      if (bb.hp <= 0) {
        killBoss(bb);
      } else if (bb.kind === 2 && !bb.splitDone && bb.hp <= bb.maxHp * 0.5) {
        splitBoss(bb);
      }
    }

    function updateFx(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= (1 - 1.5 * dt);
        p.vy = p.vy * (1 - 1.5 * dt) + (p.kind === 'confetti' ? 460 : 220) * dt;
        if (p.life <= 0) {
          parts.splice(i, 1);
        }
      }
      for (var r = rings.length - 1; r >= 0; r--) {
        var ring = rings[r];
        ring.life -= dt;
        ring.r += (ring.rMax - ring.r) * Math.min(1, 7 * dt);
        if (ring.life <= 0) {
          rings.splice(r, 1);
        }
      }
      for (var tI = texts.length - 1; tI >= 0; tI--) {
        var tx = texts[tI];
        tx.life -= dt * 1.25;
        tx.y -= 44 * dt;
        if (tx.life <= 0) {
          texts.splice(tI, 1);
        }
      }
      for (var si = 0; si < starsBg.length; si++) {
        starsBg[si].y += starsBg[si].sp * dt;
        if (starsBg[si].y > FLOOR_Y) {
          starsBg[si].y = CEIL;
          starsBg[si].x = rand(WALL_L, WALL_R);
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
        flash = Math.max(0, flash - dt * 2.4);
      }
      if (banner) {
        banner.t -= dt;
        if (banner.t <= 0) {
          banner = null;
        }
      }
      if (bossIntro > 0) {
        bossIntro -= dt;
      }
      if (launchHint > 0) {
        launchHint -= dt;
      }
      feverPulse += dt * 4.2;
    }

    function update(dt) {
      t += dt;
      updatePaddle(dt);
      updateBosses(dt);
      updateBalls(dt);
      updatePowers(dt);
      updateLasers(dt);
      updateFx(dt);

      if (feverT > 0) {
        feverT -= dt;
        if (feverT <= 0) {
          feverT = 0;
          addText(VW * 0.5, 470, 'FEVER END', C.gold, 22);
        }
      }
      if (comboT > 0) {
        comboT -= dt;
        if (comboT <= 0) {
          combo = 0;
        }
      }
      if (waveDelay > 0) {
        waveDelay -= dt;
        if (waveDelay <= 0) {
          buildWave(wave);
          showBanner('WAVE ' + wave, wave % 3 === 0 ? '보스 패턴이 바뀝니다!' : '벽돌이 더 촘촘해졌습니다', C.cyan, 1.6);
        }
      }
    }

    /* ==========================================================================
     * 4-16. 그리기
     * ========================================================================== */
    function drawBackground() {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#150828');
      g.addColorStop(0.42, '#0a0520');
      g.addColorStop(1, '#04020e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      /* 원근 그리드 */
      ctx.save();
      ctx.strokeStyle = 'rgba(56,242,255,0.075)';
      ctx.lineWidth = 1;
      var i;
      for (i = 0; i <= 12; i++) {
        var gx = WALL_L + (i / 12) * (WALL_R - WALL_L);
        ctx.beginPath();
        ctx.moveTo(gx, CEIL);
        ctx.lineTo(lerp(VW * 0.5, gx, 1.22), VH);
        ctx.stroke();
      }
      for (i = 0; i < 9; i++) {
        var yy = CEIL + Math.pow(i / 9, 1.7) * (VH - CEIL);
        ctx.globalAlpha = 0.5 - i * 0.04;
        ctx.beginPath();
        ctx.moveTo(WALL_L, yy);
        ctx.lineTo(WALL_R, yy);
        ctx.stroke();
      }
      ctx.restore();

      /* 별 */
      for (i = 0; i < starsBg.length; i++) {
        var s = starsBg[i];
        ctx.fillStyle = 'rgba(180,240,255,' + s.a.toFixed(2) + ')';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }

      /* FEVER 배경 글로우 */
      if (feverT > 0) {
        var fg = ctx.createRadialGradient(VW * 0.5, VH * 0.62, 40, VW * 0.5, VH * 0.62, 420);
        var pulse = 0.18 + Math.abs(Math.sin(feverPulse)) * 0.12;
        fg.addColorStop(0, 'rgba(255,210,63,' + (pulse * 0.7).toFixed(3) + ')');
        fg.addColorStop(1, 'rgba(255,210,63,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, CEIL, VW, VH - CEIL);
      }
    }

    function drawWalls() {
      ctx.save();
      var lg = ctx.createLinearGradient(WALL_L - 6, 0, WALL_L + 6, 0);
      lg.addColorStop(0, 'rgba(56,242,255,0)');
      lg.addColorStop(0.5, 'rgba(56,242,255,0.55)');
      lg.addColorStop(1, 'rgba(56,242,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(WALL_L - 7, CEIL, 14, FLOOR_Y - CEIL);
      ctx.fillRect(WALL_R - 7, CEIL, 14, FLOOR_Y - CEIL);

      ctx.strokeStyle = 'rgba(56,242,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(WALL_L, CEIL);
      ctx.lineTo(WALL_R, CEIL);
      ctx.stroke();

      /* 바닥 경고 라인 */
      ctx.strokeStyle = 'rgba(255,90,122,0.5)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(WALL_L, FLOOR_Y);
      ctx.lineTo(WALL_R, FLOOR_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawBricks() {
      for (var i = 0; i < bricks.length; i++) {
        var b = bricks[i];
        if (b.dead) {
          continue;
        }
        var flashK = b.flash > 0 ? b.flash / 0.18 : 0;
        var base = b.color;
        var top = mixHex(base, '#ffffff', 0.34 + flashK * 0.4);
        var bot = mixHex(base, '#120424', 0.5);
        var g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
        g.addColorStop(0, top);
        g.addColorStop(1, bot);
        ctx.fillStyle = g;
        roundRect(ctx, b.x, b.y, b.w, b.h, 5);
        ctx.fill();

        ctx.strokeStyle = rgba('#ffffff', 0.28 + flashK * 0.4);
        ctx.lineWidth = 1;
        roundRect(ctx, b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 5);
        ctx.stroke();

        /* 상단 하이라이트 */
        ctx.fillStyle = rgba('#ffffff', 0.22);
        roundRect(ctx, b.x + 3, b.y + 2.5, b.w - 6, 3, 2);
        ctx.fill();

        if (b.kind === 'strong' && b.hp > 1) {
          ctx.fillStyle = rgba('#ffffff', 0.75);
          ctx.beginPath();
          ctx.arc(b.x + b.w * 0.5, b.y + b.h * 0.5, 2.4, 0, TAU);
          ctx.fill();
        } else if (b.kind === 'explosive') {
          ctx.fillStyle = 'rgba(20,4,0,0.65)';
          ctx.font = '700 11px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('✸', b.x + b.w * 0.5, b.y + b.h * 0.5 + 0.5);
        } else if (b.kind === 'coin') {
          ctx.fillStyle = 'rgba(40,24,0,0.7)';
          ctx.font = '700 11px ' + FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🪙', b.x + b.w * 0.5, b.y + b.h * 0.5 + 0.5);
        }
      }
    }

    function drawBosses() {
      for (var i = 0; i < bosses.length; i++) {
        var bb = bosses[i];
        if (bb.dead) {
          continue;
        }
        var flashK = bb.flash > 0 ? bb.flash / 0.24 : 0;
        var x = bb.x - bb.w * 0.5;
        var y = bb.y;
        ctx.save();
        ctx.shadowColor = '#ff4fd8';
        ctx.shadowBlur = 16 + Math.sin(t * 3) * 5;
        var g = ctx.createLinearGradient(x, y, x, y + bb.h);
        g.addColorStop(0, mixHex('#ff4fd8', '#ffffff', 0.3 + flashK * 0.5));
        g.addColorStop(0.55, bb.kind === 2 ? '#b79bff' : '#ff4fd8');
        g.addColorStop(1, '#5c0f4a');
        ctx.fillStyle = g;
        roundRect(ctx, x, y, bb.w, bb.h, 10);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = rgba('#ffffff', 0.5);
        ctx.lineWidth = 1.4;
        roundRect(ctx, x + 0.5, y + 0.5, bb.w - 1, bb.h - 1, 10);
        ctx.stroke();

        /* 코어 눈 */
        var cx = bb.x;
        var cy = y + bb.h * 0.46;
        var eyeR = 9 + Math.sin(t * 4 + bb.phase) * 1.6;
        ctx.fillStyle = rgba('#ffffff', 0.92);
        ctx.beginPath();
        ctx.arc(cx, cy, eyeR, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#2a0720';
        ctx.beginPath();
        ctx.arc(cx + Math.sin(t * 2 + bb.phase) * 3, cy, eyeR * 0.45, 0, TAU);
        ctx.fill();

        /* 패턴 아이콘 */
        ctx.font = '700 13px ' + FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        var icon = bb.kind === 0 ? '↔' : (bb.kind === 1 ? '🛡' : '✶');
        ctx.fillText(icon, x + 8, y + bb.h * 0.5);

        /* 실드 링 */
        if (bb.kind === 1) {
          if (bb.shieldOn) {
            ctx.strokeStyle = rgba('#38f2ff', 0.85);
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse ? ctx.ellipse(cx, cy, bb.w * 0.56, bb.h * 0.86, 0, 0, TAU) : ctx.arc(cx, cy, bb.w * 0.56, 0, TAU);
            ctx.stroke();
            ctx.strokeStyle = rgba('#38f2ff', 0.25);
            ctx.lineWidth = 8;
            ctx.stroke();
          } else {
            ctx.strokeStyle = rgba('#7bf7a8', 0.4 + Math.abs(Math.sin(t * 6)) * 0.35);
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.arc(cx, cy, bb.w * 0.56, 0, TAU);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        /* HP 핍 */
        var pipW = 6;
        var pipGap = 3;
        var total = bb.maxHp * (pipW + pipGap) - pipGap;
        var px0 = bb.x - total * 0.5;
        for (var h = 0; h < bb.maxHp; h++) {
          ctx.fillStyle = h < bb.hp ? '#ffd23f' : 'rgba(255,255,255,0.14)';
          roundRect(ctx, px0 + h * (pipW + pipGap), y + bb.h + 4, pipW, 3, 1.5);
          ctx.fill();
        }
      }
    }

    function drawPowers() {
      for (var i = 0; i < powers.length; i++) {
        var p = powers[i];
        var info = POWER_KINDS[p.kind] || POWER_KINDS.coin;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.sin(p.spin) * 0.22);
        ctx.shadowColor = info.color;
        ctx.shadowBlur = 12;
        var g = ctx.createRadialGradient(-3, -4, 2, 0, 0, p.r);
        g.addColorStop(0, mixHex(info.color, '#ffffff', 0.55));
        g.addColorStop(1, info.color);
        ctx.fillStyle = g;
        roundRect(ctx, -p.r, -p.r, p.r * 2, p.r * 2, 7);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#0a0418';
        ctx.font = '800 11px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var letter = p.kind === 'multi' ? 'M' : (p.kind === 'laser' ? 'L' : (p.kind === 'fire' ? 'F' : (p.kind === 'magnet' ? 'G' : (p.kind === 'wide' ? 'W' : '¢'))));
        ctx.fillText(letter, p.x, p.y + 0.5);
      }
    }

    function drawLasers() {
      ctx.save();
      ctx.lineCap = 'round';
      for (var i = 0; i < lasers.length; i++) {
        var L = lasers[i];
        var g = ctx.createLinearGradient(L.x, L.y, L.x, L.y + 26);
        g.addColorStop(0, 'rgba(56,242,255,0)');
        g.addColorStop(0.5, 'rgba(220,255,255,0.95)');
        g.addColorStop(1, 'rgba(56,242,255,0.1)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(L.x, L.y);
        ctx.lineTo(L.x, L.y + 26);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBalls() {
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        var hot = b.fire || paddle.fireT > 0;
        var core = hot ? '#ffd9a0' : '#eaf7ff';
        var glow = hot ? '#ff8a3d' : '#38f2ff';

        /* 잔상 */
        for (var k = 0; k < b.trail.length; k++) {
          var tr = b.trail[k];
          var a = Math.max(0, tr.life) * (feverT > 0 ? 0.5 : 0.3);
          if (a <= 0.01) {
            continue;
          }
          ctx.fillStyle = rgba(glow, a * (k / b.trail.length));
          ctx.beginPath();
          ctx.arc(tr.x, tr.y, b.r * (0.35 + 0.6 * (k / Math.max(1, b.trail.length))), 0, TAU);
          ctx.fill();
        }

        ctx.save();
        ctx.shadowColor = glow;
        ctx.shadowBlur = hot ? 20 : 14;
        var bg = ctx.createRadialGradient(b.x - 2, b.y - 3, 1, b.x, b.y, b.r);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.55, core);
        bg.addColorStop(1, glow);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.fill();
        ctx.restore();

        if (b.stuck) {
          ctx.strokeStyle = rgba(glow, 0.45 + Math.sin(t * 8) * 0.25);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r + 6, 0, TAU);
          ctx.stroke();
        }
      }
    }

    function drawPaddle() {
      var x = paddle.x - paddle.w * 0.5;
      var y = PADDLE_Y;
      ctx.save();

      /* 자석 필드 */
      if (paddle.magnetT > 0) {
        ctx.strokeStyle = rgba('#b79bff', 0.32 + Math.sin(t * 6) * 0.15);
        ctx.lineWidth = 2;
        for (var m = 0; m < 3; m++) {
          ctx.beginPath();
          ctx.arc(paddle.x, y + paddle.h * 0.5, paddle.w * 0.5 + 12 + m * 8, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
      }

      ctx.shadowColor = paddle.flash > 0 ? '#ffffff' : '#38f2ff';
      ctx.shadowBlur = 16 + paddle.flash * 40;
      var g = ctx.createLinearGradient(x, y, x, y + paddle.h);
      g.addColorStop(0, '#eaf7ff');
      g.addColorStop(0.42, '#38f2ff');
      g.addColorStop(1, '#1a5f8f');
      ctx.fillStyle = g;
      roundRect(ctx, x, y, paddle.w, paddle.h, paddle.h * 0.5);
      ctx.fill();
      ctx.restore();

      /* 레이저 포신 */
      if (paddle.laserT > 0) {
        ctx.fillStyle = '#ffd23f';
        roundRect(ctx, x + paddle.w * 0.5 - paddle.w * 0.46, y - 7, 5, 8, 2);
        ctx.fill();
        roundRect(ctx, x + paddle.w * 0.5 + paddle.w * 0.46 - 5, y - 7, 5, 8, 2);
        ctx.fill();
      }
      /* 파이어 표시 */
      if (paddle.fireT > 0) {
        ctx.strokeStyle = rgba('#ff8a3d', 0.55 + Math.sin(t * 9) * 0.2);
        ctx.lineWidth = 2;
        roundRect(ctx, x - 2, y - 2, paddle.w + 4, paddle.h + 4, paddle.h * 0.5 + 2);
        ctx.stroke();
      }
      /* 중앙 코어 */
      ctx.fillStyle = rgba('#ffffff', 0.9);
      roundRect(ctx, paddle.x - 7, y + paddle.h * 0.5 - 1.5, 14, 3, 1.5);
      ctx.fill();
    }

    function drawFx() {
      var i;
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = p.kind === 'confetti' ? a : a * 0.95;
        ctx.fillStyle = p.color;
        if (p.kind === 'confetti') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.life * 9);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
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
        var ta = clamp(tx.life, 0, 1);
        ctx.globalAlpha = ta;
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
      /* 상단 패널 */
      var g = ctx.createLinearGradient(0, 0, 0, CEIL);
      g.addColorStop(0, 'rgba(18,7,38,0.97)');
      g.addColorStop(1, 'rgba(8,4,20,0.88)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, CEIL - 4);
      ctx.fillStyle = rgba('#38f2ff', 0.5);
      ctx.fillRect(0, CEIL - 4, VW, 1.4);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = 'rgba(143,212,232,0.85)';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillText('SCORE', 18, 22);

      ctx.fillStyle = '#eaf7ff';
      ctx.font = '800 30px ' + FONT;
      ctx.fillText(String(score), 18, 46);

      ctx.fillStyle = 'rgba(255,210,63,0.85)';
      ctx.font = '700 11px ' + FONT;
      ctx.fillText('BEST ' + best, 18, 72);

      /* 오른쪽 */
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9fe4ff';
      ctx.font = '800 13px ' + FONT;
      ctx.fillText('WAVE ' + wave, VW - 18, 22);

      for (var h = 0; h < 3; h++) {
        drawHeart(ctx, VW - 26 - h * 20, 46, 15, h < lives);
      }

      ctx.fillStyle = '#ffd23f';
      ctx.font = '800 13px ' + FONT;
      ctx.fillText('🪙 ' + coins + ' / ' + MAX_COINS, VW - 18, 72);

      /* 콤보 · 피버 */
      if (combo >= 2) {
        ctx.textAlign = 'center';
        ctx.fillStyle = combo >= 3 ? '#ffd23f' : '#ff9ee8';
        ctx.font = '900 15px ' + FONT;
        ctx.fillText('COMBO ×' + combo, VW * 0.5, 26);
      }
      if (feverT > 0) {
        var ratio = clamp(feverT / 6, 0, 1);
        ctx.fillStyle = 'rgba(255,210,63,0.18)';
        roundRect(ctx, VW * 0.5 - 92, 44, 184, 7, 3.5);
        ctx.fill();
        ctx.fillStyle = '#ffd23f';
        roundRect(ctx, VW * 0.5 - 92, 44, 184 * ratio, 7, 3.5);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.font = '900 12px ' + FONT;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(4,3,16,0.9)';
        ctx.strokeText('FEVER ×2', VW * 0.5, 67);
        ctx.fillStyle = '#ffd23f';
        ctx.fillText('FEVER ×2', VW * 0.5, 67);
      } else if (comboT > 0 && combo > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        roundRect(ctx, VW * 0.5 - 60, 46, 120, 4, 2);
        ctx.fill();
        ctx.fillStyle = '#ff9ee8';
        roundRect(ctx, VW * 0.5 - 60, 46, 120 * clamp(comboT / 2.6, 0, 1), 4, 2);
        ctx.fill();
      }
    }

    /* 화면 하단 버튼 좌표 */
    var BTN = {
      left: { x: 52, y: 790, r: 27 },
      right: { x: 118, y: 790, r: 27 },
      launch: { x: 356, y: 790, w: 128, h: 52 }
    };

    function drawControls() {
      var lb = BTN.left;
      var rb = BTN.right;
      drawPadButton(lb, '◀', press.left || keys.left);
      drawPadButton(rb, '▶', press.right || keys.right);

      var bt = BTN.launch;
      var g = ctx.createLinearGradient(bt.x - bt.w * 0.5, bt.y - bt.h * 0.5, bt.x + bt.w * 0.5, bt.y + bt.h * 0.5);
      g.addColorStop(0, 'rgba(56,242,255,0.95)');
      g.addColorStop(1, 'rgba(255,79,216,0.95)');
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = g;
      roundRect(ctx, bt.x - bt.w * 0.5, bt.y - bt.h * 0.5, bt.w, bt.h, 16);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#05121a';
      ctx.font = '900 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('RELEASE', bt.x, bt.y);
    }

    function drawPadButton(b, icon, on) {
      ctx.save();
      ctx.globalAlpha = on ? 1 : 0.72;
      ctx.fillStyle = on ? 'rgba(56,242,255,0.32)' : 'rgba(12,20,40,0.7)';
      ctx.strokeStyle = on ? 'rgba(56,242,255,0.95)' : 'rgba(56,242,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#eaf7ff';
      ctx.font = '800 18px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, b.x, b.y + 1);
      ctx.restore();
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
      var y = 470 - (1 - k) * 18;
      ctx.font = '900 34px ' + FONT;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(4,3,16,0.85)';
      ctx.strokeText(banner.text, VW * 0.5, y);
      ctx.fillStyle = banner.color;
      ctx.fillText(banner.text, VW * 0.5, y);
      if (banner.sub) {
        ctx.font = '700 14px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeText(banner.sub, VW * 0.5, y + 30);
        ctx.fillStyle = 'rgba(226,240,255,0.92)';
        ctx.fillText(banner.sub, VW * 0.5, y + 30);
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
      ctx.strokeRect(4, CEIL + 2, VW - 8, FLOOR_Y - CEIL - 4);
      ctx.strokeStyle = rgba('#ff4fd8', a * 0.6);
      ctx.lineWidth = 2;
      ctx.strokeRect(9, CEIL + 7, VW - 18, FLOOR_Y - CEIL - 14);
      ctx.restore();
    }

    function drawLaunchHint() {
      if (launchHint <= 0 || gameOver || !started) {
        return;
      }
      var a = 0.55 + Math.sin(t * 6) * 0.35;
      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1) * clamp(launchHint, 0, 1) * 0.95;
      ctx.textAlign = 'center';
      ctx.font = '800 15px ' + FONT;
      ctx.fillStyle = '#9fe4ff';
      ctx.fillText('탭 · SPACE 로 발사', VW * 0.5, PADDLE_Y - 96);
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

      if (shakeAmp > 0.1) {
        ctx.save();
        ctx.translate(shakeX, shakeY);
        drawWalls();
        drawBricks();
        drawBosses();
        drawPowers();
        drawLasers();
        drawPaddle();
        drawBalls();
        ctx.restore();
      } else {
        drawWalls();
        drawBricks();
        drawBosses();
        drawPowers();
        drawLasers();
        drawPaddle();
        drawBalls();
      }

      drawFx();
      drawFeverFrame();
      drawHud();
      drawControls();
      drawBanner();
      drawLaunchHint();
      drawPauseDim();

      if (flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.55).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }

      /* 비네트 */
      var vg = ctx.createRadialGradient(VW * 0.5, VH * 0.45, VH * 0.34, VW * 0.5, VH * 0.5, VH * 0.84);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);
    }

    /* ---------------- 4-17. 입력 ---------------- */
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

    function buttonAt(p) {
      if (!started || gameOver) {
        return null;
      }
      var lb = BTN.left;
      var rb = BTN.right;
      var bt = BTN.launch;
      if (dist(p.x, p.y, lb.x, lb.y) < lb.r + 8) {
        return 'left';
      }
      if (dist(p.x, p.y, rb.x, rb.y) < rb.r + 8) {
        return 'right';
      }
      if (p.x > bt.x - bt.w * 0.5 && p.x < bt.x + bt.w * 0.5 &&
        p.y > bt.y - bt.h * 0.5 && p.y < bt.y + bt.h * 0.5) {
        return 'launch';
      }
      return null;
    }

    function onPointerDown(e) {
      if (paused || gameOver) {
        return;
      }
      var p = toVirtual(e.clientX, e.clientY);
      var btn = buttonAt(p);
      if (btn === 'left') {
        press.left = true;
        return;
      }
      if (btn === 'right') {
        press.right = true;
        return;
      }
      if (btn === 'launch') {
        launchBalls();
        return;
      }
      pointer.active = true;
      pointer.x = p.x;
      pointer.moved = 0;
      pointer.downAt = p.x;
      pointer.y0 = p.y;
      if (!started) {
        return;
      }
      try {
        if (e.pointerId !== undefined && canvas.setPointerCapture) {
          canvas.setPointerCapture(e.pointerId);
        }
      } catch (err) {
        /* 무시 */
      }
    }

    function onPointerMove(e) {
      if (!pointer.active) {
        return;
      }
      var p = toVirtual(e.clientX, e.clientY);
      pointer.moved = Math.max(pointer.moved, Math.abs(p.x - pointer.downAt));
      pointer.x = p.x;
    }

    function onPointerUp(e) {
      press.left = false;
      press.right = false;
      if (pointer.active) {
        var p = toVirtual(e.clientX, e.clientY);
        var tap = Math.abs(p.x - pointer.downAt) < 8 && Math.abs(p.y - (pointer.y0 || p.y)) < 14;
        pointer.active = false;
        if (tap && started && !paused && !gameOver) {
          launchBalls();
        }
      }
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
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        keys.left = true;
        e.preventDefault();
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        keys.right = true;
        e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        if (started && !paused && !gameOver) {
          launchBalls();
          e.preventDefault();
        }
      }
    }

    function onKeyUp(e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        keys.left = false;
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        keys.right = false;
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
      /* 포털 ⏸ 상태도 함께 풀기 */
      try {
        if (typeof A.pause === 'function') {
          /* noop */
        }
      } catch (e) {
        /* 무시 */
      }
    }

    /* ---------------- 4-18. 메인 루프 ---------------- */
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

    /* ---------------- 4-19. 정리 ---------------- */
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
      bricks.length = 0;
      bosses.length = 0;
      balls.length = 0;
      powers.length = 0;
      lasers.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
    }

    function onPauseVeilClick() {
      setPaused(false);
    }

    /* ---------------- 4-20. 초기화 ---------------- */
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
    resumeBtn.addEventListener('click', onResumeClick);
    pauseVeil.addEventListener('click', onPauseVeilClick);

    resize();
    startVeil.hidden = false;
    overVeil.hidden = true;
    pauseVeil.hidden = true;

    /* 시작 화면에서도 배경 연출이 돌도록 기본 웨이브 하나 준비 */
    bossIntro = 0;
    spawnStuckBall();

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
        return {
          started: started,
          paused: paused,
          over: gameOver,
          score: score,
          best: best,
          coins: coins,
          lives: lives,
          wave: wave,
          bricks: bricks.length,
          bosses: bosses.length,
          balls: balls.length,
          combo: combo,
          fever: feverT,
          powers: powers.length,
          ballX: balls.length ? Math.round(balls[0].x) : -1,
          ballY: balls.length ? Math.round(balls[0].y) : -1,
          paddleX: Math.round(paddle.x),
          ballStuck: balls.length ? !!balls[0].stuck : false,
          ballVX: balls.length ? Math.round(balls[0].vx) : 0,
          ballVY: balls.length ? Math.round(balls[0].vy) : 0
        };
      }
    };
  }

  /* ==========================================================================
   * 5. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-smash-breaker',
    name: '네온 스매시 브레이커: 보스 브릭',
    icon: '🧱',
    genre: '액션·아케이드',
    desc: '웨이브마다 등장하는 보스 브릭을 부수는 네온 벽돌깨기. 멀티볼·레이저 패들·관통 파이어볼·자석 캐치, 3연속 파괴 FEVER TIME(×2), 실드·이동·분열 보스 패턴.',
    accents: ['#38f2ff', '#ff4fd8'],
    keywords: '브레이커 벽돌깨기 breakout 벽돌 보스 보스브릭 멀티볼 레이저 파이어볼 자석 네온 아케이드 액션',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
