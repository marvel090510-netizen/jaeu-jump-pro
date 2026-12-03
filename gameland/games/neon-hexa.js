/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON HEXA PUZZLE — TRIPLE LINE  (id: neon-hexa)
 * ----------------------------------------------------------------------------
 *  v5.9 신작 2호 (98번째 · v6.0에서 NEW 해제). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 37칸 육각 벌집 보드(한 변 4 = 반지름 3 헥사 그리드) 위에
 *      3개의 폴리헥스 네온 블록을 드래그 앤 드롭으로 배치하는 퍼즐.
 *    · 손가락에 가려지지 않도록 블록은 손가락 위쪽에 떠서 따라오고,
 *      고스트 프리뷰 + 배치 가능 칸 하이라이트를 보여준다.
 *    · 3개 축(가로 · 60° 대각선 · 120° 대각선) 중 어느 방향이든
 *      한 줄을 꽉 채우면 레이저 빔이 지나가며 그 줄이 소거된다.
 *    · 동시 2줄 이상 소거 또는 3연속 콤보 → 💎 PRISM FEVER 10초
 *      (점수 2배 + 보너스 💣 폭탄 + 🌈 와일드 싱글 헥스 지급)
 *    · 20개 스테이지 진행형 — 스테이지 목표 줄 달성 시 다음 스테이지,
 *      상위 스테이지는 고정 크리스탈 장애물 셀이 늘어난다.
 *    · 보드에 남은 3개 블록 중 어느 것도 놓을 곳이 없으면 게임 오버.
 *
 *  연출
 *    · 네온 헥사 그리드 글로우 · 배치 파동 · 줄 소거 레이저 빔 · 파티클 ·
 *      화면 흔들림 · 피버 프리즘 오라 · 스테이지 클리어 팡파르
 *    · WebAudio — 배치 틱음 · 줄 소거 화음(동시 줄 수에 따라 상승) ·
 *      피버 차임 · 스테이지 클리어 팡파르 · 게임 오버
 *
 *  포털 계약
 *    destroy() · pause()/resume()(입력 가드) · resize() · api.setBest 실시간
 *    종료 시 .gm-overlay/.gm-result-card, '다시 도전'
 *    @media (max-height:620px) 4분할 압축 카드
 * ============================================================================
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') { return; }

  /* ==========================================================================
   * 0. 상수 · 팔레트 · 헬퍼
   * ========================================================================== */
  var VW = 480;
  var VH = 854;
  var MAX_DPR = 2;
  var TAU = Math.PI * 2;
  var SQ3 = Math.sqrt(3);

  var HUD_H = 104;
  var SIDE = 4;                       /* 한 변 4 → 반지름 3 · 37칸 */
  var RING = SIDE - 1;
  var HEX_S = 36;                     /* 보드 헥스 외접원 반지름 */
  var BOARD_CX = 240;
  var BOARD_CY = 330;
  var TRAY_Y = 612;
  var TRAY_XS = [112, 240, 368];
  var TRAY_S = 26;

  var STAGE_COUNT = 20;
  var FEVER_TIME = 10;
  var COMBO_FEVER = 3;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#04060f', bg1: '#0a0d22', bg2: '#0e0822',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff5468', ink: '#eef7ff', dim: '#5d6d92',
    steel: '#7d8cb2', white: '#ffffff'
  };

  var COLORS = [C.cyan, C.pink, C.green, C.gold, C.violet];
  var COLOR_NAMES = ['CYAN', 'PINK', 'MINT', 'GOLD', 'VIOLET'];

  var HEX_DIRS = [
    [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

  function rr(g, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rad, y);
    g.lineTo(x + w - rad, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rad);
    g.lineTo(x + w, y + h - rad);
    g.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    g.lineTo(x + rad, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rad);
    g.lineTo(x, y + rad);
    g.quadraticCurveTo(x, y, x + rad, y);
    g.closePath();
  }

  function hexA(hex, a) {
    var h = String(hex || '#3ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 배치 틱 · 줄 소거 화음 · 피버 · 팡파르
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null, master = null, noiseBuf = null;

    function allowed() {
      if (api && typeof api.soundOn === 'boolean') { return api.soundOn; }
      return true;
    }
    function ac() {
      if (!allowed()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.3;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var pr = ctx.resume(); if (pr && pr.catch) { pr.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }
    function tone(o) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      var t0 = c.currentTime + (o.delay || 0);
      var dur = o.dur || 0.1;
      var osc = c.createOscillator();
      osc.type = o.type || 'triangle';
      osc.frequency.setValueAtTime(Math.max(24, o.freq || 440), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + dur); }
      var g = c.createGain();
      var peak = o.gain == null ? 0.1 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }
    function noise(dur, gain, freq, delay, type) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.5);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 1500, t0);
      f.Q.value = 1.1;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.1), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51];

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      place: function () {
        tone({ freq: 330, dur: 0.07, type: 'square', gain: 0.07 });
        tone({ freq: 660, dur: 0.05, type: 'triangle', gain: 0.05, delay: 0.02 });
      },
      pick: function () { tone({ freq: 880, dur: 0.05, type: 'triangle', gain: 0.06 }); },
      invalid: function () {
        tone({ freq: 180, to: 120, dur: 0.14, type: 'sawtooth', gain: 0.09 });
      },
      clear: function (lines) {
        var n = clamp(lines, 1, 4);
        for (var i = 0; i < n * 2; i++) {
          tone({ freq: SCALE[clamp(i + (n - 1), 0, 9)], dur: 0.12, type: 'triangle', gain: 0.08, delay: i * 0.055 });
        }
        noise(0.2, 0.07, 2600, 0, 'highpass');
      },
      prism: function () {
        [659, 784, 988, 1175, 1319, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'sawtooth', gain: 0.06, delay: i * 0.06 });
        });
        noise(0.35, 0.05, 3400, 0.05, 'highpass');
      },
      bomb: function () {
        noise(0.28, 0.16, 700);
        tone({ freq: 120, to: 50, dur: 0.3, type: 'sawtooth', gain: 0.11 });
      },
      stage: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.1, delay: i * 0.09 });
        });
      },
      over: function () {
        [392, 311, 233, 175].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'sawtooth', gain: 0.09, delay: i * 0.12 });
        });
      },
      ui: function () { tone({ freq: 660, dur: 0.05, type: 'square', gain: 0.06 }); }
    };
  }

  /* ==========================================================================
   * 2. 육각 좌표 · 보드 구성
   * ========================================================================== */
  function hexKey(q, r) { return q + ',' + r; }

  function buildCells() {
    var out = [];
    for (var q = -RING; q <= RING; q++) {
      for (var r = -RING; r <= RING; r++) {
        if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > RING) { continue; }
        out.push({ q: q, r: r });
      }
    }
    return out;
  }

  function hexToPixel(q, r, s, cx, cy) {
    return {
      x: (cx == null ? BOARD_CX : cx) + SQ3 * s * (q + r / 2),
      y: (cy == null ? BOARD_CY : cy) + 1.5 * s * r
    };
  }

  function pixelToHex(x, y, s, cx, cy) {
    var px = x - (cx == null ? BOARD_CX : cx);
    var py = y - (cy == null ? BOARD_CY : cy);
    var q = (SQ3 / 3 * px - py / 3) / s;
    var r = (2 / 3 * py) / s;
    /* 큐브 반올림 */
    var cxq = q, cz = r, cyv = -q - r;
    var rx = Math.round(cxq), rz = Math.round(cz), ry = Math.round(cyv);
    var dx = Math.abs(rx - cxq), dz = Math.abs(rz - cz), dy = Math.abs(ry - cyv);
    if (dx > dy && dx > dz) { rx = -rz - ry; }
    else if (dy > dz) { ry = -rx - rz; }
    else { rz = -rx - ry; }
    return { q: rx, r: rz };
  }

  function buildLines(cells) {
    var axes = [[], [], []];
    var map = [{}, {}, {}];
    var i;
    for (i = 0; i < cells.length; i++) {
      var c = cells[i];
      var keys = [c.r, c.q, c.q + c.r];       /* 0: 가로(r 고정) 1: 60°(q 고정) 2: 120°(q+r 고정) */
      for (var a = 0; a < 3; a++) {
        var k = keys[a];
        if (!map[a][k]) { map[a][k] = []; }
        map[a][k].push(c);
      }
    }
    for (var ax = 0; ax < 3; ax++) {
      var keys2 = Object.keys(map[ax]);
      for (var ki = 0; ki < keys2.length; ki++) {
        var line = map[ax][keys2[ki]];
        line.sort(function (p, q2) { return p.q - q2.q || p.r - q2.r; });
        if (line.length >= 3) {
          axes[ax].push({ axis: ax, cells: line, key: keys2[ki], len: line.length });
        }
      }
    }
    return axes;
  }

  var ALL_CELLS = buildCells();
  var ALL_LINES = buildLines(ALL_CELLS);

  /* 폴리헥스 3칸 조각 — 회전 변형 포함 */
  function rot(q, r, n) {
    var res = { q: q, r: r };
    for (var i = 0; i < n; i++) {
      var nq = -res.r, nr = res.q + res.r;
      res = { q: nq, r: nr };
    }
    return res;
  }
  function makePiece(cells, color) {
    var minq = 99, minr = 99;
    var i;
    for (i = 0; i < cells.length; i++) {
      minq = Math.min(minq, cells[i].q);
      minr = Math.min(minr, cells[i].r);
    }
    var norm = cells.map(function (c) { return { q: c.q - minq, r: c.r - minr }; });
    return { cells: norm, color: color, size: norm.length };
  }

  var BASE_SHAPES = [
    [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 2, r: 0 }],                 /* 가로 3 */
    [{ q: 0, r: 0 }, { q: 1, r: -1 }, { q: 2, r: -2 }],               /* 60° 3 */
    [{ q: 0, r: 0 }, { q: 0, r: 1 }, { q: 0, r: 2 }],                 /* 120° 3 */
    [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: -1 }],                /* 삼각형 */
    [{ q: 0, r: 0 }, { q: 1, r: 0 }],                                 /* 2칸 (가끔) */
    [{ q: 0, r: 0 }]                                                  /* 싱글 (가끔) */
  ];

  function newRandomPiece(minQ) {
    var roll = Math.random();
    var shape;
    if (roll < 0.12) { shape = BASE_SHAPES[5]; }
    else if (roll < 0.28) { shape = BASE_SHAPES[4]; }
    else { shape = pick(BASE_SHAPES.slice(0, 4)); }
    var color = pick(COLORS);
    return makePiece(shape, color);
  }

  /* 헥사 타일 스프라이트 캐시 — 매 프레임 그라디언트/패스 생성 비용 제거 */
  var TILE_CACHE = {};
  function hexTileSprite(color, kind) {
    var key = kind + '|' + (color || 'none');
    var hit = TILE_CACHE[key];
    if (hit) { return hit; }
    var S = 80;
    var cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    var g = cv.getContext('2d');
    var cx = S / 2, cy = S / 2, rad = S * 0.46;
    function path() {
      g.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = (Math.PI / 180) * (-90 + 60 * i);
        var px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
        if (i === 0) { g.moveTo(px, py); } else { g.lineTo(px, py); }
      }
      g.closePath();
    }
    if (kind === 'empty') {
      path();
      g.fillStyle = 'rgba(16,24,52,0.62)';
      g.fill();
      g.strokeStyle = 'rgba(120,170,220,0.22)';
      g.lineWidth = 1.2;
      g.stroke();
      g.beginPath();
      for (var k = 0; k < 6; k++) {
        var a2 = (Math.PI / 180) * (-90 + 60 * k);
        var qx = cx + Math.cos(a2) * rad * 0.7, qy = cy + Math.sin(a2) * rad * 0.7;
        if (k === 0) { g.moveTo(qx, qy); } else { g.lineTo(qx, qy); }
      }
      g.closePath();
      g.strokeStyle = 'rgba(62,231,255,0.08)';
      g.lineWidth = 1;
      g.stroke();
    } else if (kind === 'crystal') {
      path();
      var cg = g.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
      cg.addColorStop(0, 'rgba(120,150,200,0.32)');
      cg.addColorStop(0.5, 'rgba(60,80,120,0.55)');
      cg.addColorStop(1, 'rgba(150,190,255,0.22)');
      g.fillStyle = cg;
      g.fill();
      g.strokeStyle = 'rgba(180,220,255,0.6)';
      g.lineWidth = 1.6;
      g.stroke();
      g.beginPath();
      g.moveTo(cx, cy - rad * 0.55);
      g.lineTo(cx + rad * 0.4, cy);
      g.lineTo(cx, cy + rad * 0.55);
      g.lineTo(cx - rad * 0.4, cy);
      g.closePath();
      g.fillStyle = 'rgba(210,235,255,0.22)';
      g.fill();
      g.strokeStyle = 'rgba(220,245,255,0.5)';
      g.lineWidth = 1;
      g.stroke();
    } else {
      var col = color;
      path();
      var fg = g.createLinearGradient(cx, cy - rad, cx, cy + rad);
      fg.addColorStop(0, hexA(col, 0.9));
      fg.addColorStop(1, hexA(col, 0.4));
      g.fillStyle = fg;
      g.fill();
      g.strokeStyle = hexA(col, 0.98);
      g.lineWidth = 1.8;
      g.stroke();
      /* 내부 링 */
      g.beginPath();
      for (var m = 0; m < 6; m++) {
        var a3 = (Math.PI / 180) * (-90 + 60 * m);
        var rx = cx + Math.cos(a3) * rad * 0.62, ry = cy + Math.sin(a3) * rad * 0.62;
        if (m === 0) { g.moveTo(rx, ry); } else { g.lineTo(rx, ry); }
      }
      g.closePath();
      g.strokeStyle = 'rgba(255,255,255,0.26)';
      g.lineWidth = 1;
      g.stroke();
    }
    TILE_CACHE[key] = cv;
    return cv;
  }

  /* ==========================================================================
   * 3. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.nhx-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nhx-host [hidden]{display:none !important;}',
      '.nhx-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nhx-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;background:radial-gradient(120% 90% at 50% 0%,rgba(201,167,255,0.16),rgba(4,6,14,0.94) 55%,rgba(4,6,14,0.985));}',
      '.nhx-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(16,20,46,0.97),rgba(7,8,20,0.99));',
      'border:1.5px solid rgba(201,167,255,0.4);box-shadow:0 0 38px rgba(201,167,255,0.16),0 0 76px rgba(62,231,255,0.12);}',
      '.nhx-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(201,167,255,0.85));}',
      '.nhx-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nhx-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#9fd7ff;opacity:0.9;}',
      '.nhx-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#cfe6f5;}',
      '.nhx-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#aec6db;}',
      '.nhx-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.nhx-rules b{color:#ffd166;font-weight:700;flex:0 0 46px;}',
      '.nhx-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#0a0616;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff 58%,#ff56d1);box-shadow:0 6px 24px rgba(201,167,255,0.28);}',
      '.nhx-btn:active{transform:scale(0.965);}',
      '.nhx-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(201,167,255,0.36);',
      'background:rgba(201,167,255,0.08);color:#e2d9ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nhx-btn2:active{transform:scale(0.97);}',
      '.nhx-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#7f9fb3;}',
      '.nhx-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nhx-stat{padding:9px 6px;border-radius:12px;background:rgba(201,167,255,0.08);border:1px solid rgba(201,167,255,0.22);}',
      '.nhx-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#a8bde0;}',
      '.nhx-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.nhx-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#d8f8ff;}',
      '.nhx-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nhx-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(201,167,255,0.46);}',
      '.nhx-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nhx-veil{padding:6px;}',
      '.nhx-card{padding:10px 13px 8px;border-radius:16px;}',
      '.nhx-ico{font-size:25px;}',
      '.nhx-title{font-size:18px;}',
      '.nhx-sub{font-size:8px;letter-spacing:1.4px;}',
      '.nhx-desc{display:none;}',
      '.nhx-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.nhx-rules li{margin-bottom:0;}',
      '.nhx-rules b{flex:0 0 40px;}',
      '.nhx-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nhx-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nhx-note{display:none;}',
      '.nhx-stats{gap:5px;margin-top:8px;}',
      '.nhx-stat{padding:5px 4px;}',
      '.nhx-stat span{font-size:8.5px;}',
      '.nhx-stat strong{font-size:15px;}',
      '.nhx-over-title{font-size:17px;}',
      '.nhx-scoreline{margin-top:4px;font-size:19px;}',
      '.nhx-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nhx-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nhx-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nhx-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nhx-veil');
    var startCard = el('div', 'nhx-card');
    startCard.appendChild(el('div', 'nhx-ico', '\uD83D\uDD37'));
    startCard.appendChild(el('div', 'nhx-title', '네온 헥사 퍼즐'));
    startCard.appendChild(el('div', 'nhx-sub', 'TRIPLE LINE · 37 HEX BOARD'));
    startCard.appendChild(el('div', 'nhx-desc',
      '37칸 육각 벌집 보드에 3개의 네온 폴리헥스 블록을 놓으세요. ' +
      '가로 · 60° · 120° 세 방향 중 한 줄을 꽉 채우면 레이저가 지나가며 소거됩니다.'));
    var rules = el('ul', 'nhx-rules');
    [
      ['보드', '37칸 · 세 방향 21줄'],
      ['블록', '3개씩 · 드래그 앤 드롭'],
      ['소거', '한 줄 완성 → 레이저'],
      ['피버', '2줄 동시 · 3연속 콤보'],
      ['보너스', '💣 폭탄 · 🌈 와일드']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nhx-btn', '\uD83D\uDD37 트리플 라인 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nhx-note', '20 스테이지 · 상위 스테이지 크리스탈 장애물'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nhx-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nhx-card');
    pauseCard.appendChild(el('div', 'nhx-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nhx-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nhx-desc', '보드가 잠시 멈췄습니다. 준비되면 다시 이어가세요.'));
    var resumeBtn = el('button', 'nhx-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nhx-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nhx-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nhx-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nhx-card gm-result-card');
    overCard.appendChild(el('div', 'nhx-ico', '\uD83D\uDD37'));
    var overTitle = el('div', 'nhx-over-title hot', 'BOARD LOCKED');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nhx-sub', 'NEON HEXA PUZZLE · TRIPLE LINE'));
    var overScoreLine = el('div', 'nhx-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nhx-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['LINES', 'lines']].forEach(function (d) {
      var st = el('div', 'nhx-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nhx-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nhx-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nhx-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';                /* ready | play | over */

    var board = {};                     /* hexKey → cell */
    var cellList = [];
    var tray = [null, null, null];
    var sel = -1;
    var drag = null;                    /* {idx, piece, x, y, anchor:{q,r}, valid} */
    var hoverCell = null;

    var score = 0;
    var bestScore = 0;
    var stage = 1;
    var stageLines = 0;
    var stageTarget = 6;
    var totalLines = 0;
    var combo = 0;
    var maxCombo = 0;
    var feverT = 0;
    var bombCount = 0;
    var wildCount = 0;
    var bombMode = false;

    var parts = [];
    var rings = [];
    var texts = [];
    var beams = [];
    var banners = [];
    var stars = [];
    var waveCells = [];

    var tGlobal = 0;
    var lastTs = 0;
    var fpsAvg = 60, fpsFrames = 0, fpsAcc = 0;
    var lastReported = -1, reportT = 0;

    var shakeT = 0, shakeDur = 0.3, shakeMag = 0;
    var flashT = 0, flashDur = 0.4, flashA = 0, flashCol = '201,167,255';
    var backdrop = null;

    var pendingWild = false;
    var hoverTray = -1;

    var ui = {
      bomb: { x: 120, y: 758, r: 38 },
      wild: { x: 240, y: 758, r: 38 },
      stageBar: { x: 24, y: 96, w: 432, h: 6 }
    };

    /* ---------------- 3-6. 보드 초기화 ---------------- */
    function cellAt(q, r) { return board[hexKey(q, r)] || null; }

    function initBoard() {
      board = {};
      cellList = [];
      for (var i = 0; i < ALL_CELLS.length; i++) {
        var a = ALL_CELLS[i];
        var p = hexToPixel(a.q, a.r, HEX_S);
        var c = {
          q: a.q, r: a.r, key: hexKey(a.q, a.r),
          x: p.x, y: p.y,
          color: null, crystal: false, pop: 0, hit: 0, born: 0
        };
        board[c.key] = c;
        cellList.push(c);
      }
    }

    function placeCrystals(n) {
      if (n <= 0) { return; }
      /* 대칭 배치 — 중심에서 링 2의 셀들 */
      var ring2 = cellList.filter(function (c) {
        return Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r)) === 2;
      });
      var chosen = [];
      var guard = 0;
      while (chosen.length < n && guard++ < 120) {
        var c = pick(ring2);
        if (chosen.indexOf(c) >= 0) { continue; }
        chosen.push(c);
        var m = cellAt(-c.q, -c.r);
        if (m && chosen.indexOf(m) < 0 && chosen.length < n) { chosen.push(m); }
      }
      for (var i = 0; i < chosen.length; i++) {
        chosen[i].crystal = true;
        chosen[i].color = null;
      }
    }

    function emptyCells() {
      var out = [];
      for (var i = 0; i < cellList.length; i++) {
        var c = cellList[i];
        if (!c.crystal && !c.color) { out.push(c); }
      }
      return out;
    }

    /* ---------------- 3-7. 조각 · 배치 ---------------- */
    function refillTray() {
      for (var i = 0; i < 3; i++) {
        if (!tray[i]) { tray[i] = newRandomPiece(); }
      }
    }

    function newTray() {
      tray = [newRandomPiece(), newRandomPiece(), newRandomPiece()];
      sel = -1;
    }

    function canPlace(piece, aq, ar, ignoreIdx) {
      if (!piece) { return false; }
      for (var i = 0; i < piece.cells.length; i++) {
        var lq = piece.cells[i].q + aq;
        var lr = piece.cells[i].r + ar;
        var c = cellAt(lq, lr);
        if (!c) { return false; }
        if (c.crystal) { return false; }
        if (c.color) { return false; }
      }
      return true;
    }

    function pieceFits(piece) {
      for (var i = 0; i < cellList.length; i++) {
        var c = cellList[i];
        if (c.crystal) { continue; }
        if (canPlace(piece, c.q, c.r)) { return true; }
      }
      return false;
    }

    function anyFits() {
      for (var i = 0; i < 3; i++) {
        if (tray[i] && pieceFits(tray[i])) { return true; }
      }
      return false;
    }

    function place(piece, aq, ar, idx) {
      var cells = [];
      for (var i = 0; i < piece.cells.length; i++) {
        var lq = piece.cells[i].q + aq;
        var lr = piece.cells[i].r + ar;
        var c = cellAt(lq, lr);
        if (!c) { return false; }
        cells.push(c);
      }
      for (var k = 0; k < cells.length; k++) {
        cells[k].color = piece.color;
        cells[k].pop = 1;
        cells[k].born = tGlobal;
        var a = rand(0, TAU);
        parts.push({
          x: cells[k].x, y: cells[k].y,
          vx: Math.cos(a) * rand(30, 90), vy: Math.sin(a) * rand(30, 90),
          t: 0, ttl: rand(0.2, 0.45), size: rand(1.6, 3.2),
          color: piece.color, grav: 30, drag: 0.9
        });
      }
      addScore(cells.length * 12);
      SFX.place();

      if (idx >= 0 && idx < 3) { tray[idx] = null; }
      sel = -1;

      /* 줄 소거 판정 */
      var cleared = findFullLines();
      if (cleared.length) {
        clearLines(cleared);
      } else {
        combo = 0;
      }

      /* 트레이 리필 */
      var empty = 0;
      for (var t = 0; t < 3; t++) { if (!tray[t]) { empty++; } }
      if (empty === 3) { newTray(); }
      else if (empty > 0) { refillTray(); }

      /* 스테이지 진행 */
      if (stageLines >= stageTarget && stage < STAGE_COUNT) {
        nextStage();
      } else if (stageLines >= stageTarget && stage >= STAGE_COUNT) {
        addBanner('20 STAGE CLEAR!', '엔드리스 모드 · 계속 도전', C.gold, 2.4);
        stageLines = 0;
        stageTarget = 999;
        addScore(6000);
      }

      /* 게임 오버 판정 */
      if (!anyFits() && bombCount <= 0) {
        endRun();
      }
      return true;
    }

    function findFullLines() {
      var out = [];
      for (var a = 0; a < 3; a++) {
        var lines = ALL_LINES[a];
        for (var i = 0; i < lines.length; i++) {
          var ln = lines[i];
          var full = true;
          for (var k = 0; k < ln.cells.length; k++) {
            var c = cellAt(ln.cells[k].q, ln.cells[k].r);
            if (!c || c.crystal || !c.color) { full = false; break; }
          }
          if (full) { out.push(ln); }
        }
      }
      return out;
    }

    function clearLines(lines) {
      var cellsCleared = 0;
      var mono = 0;
      var i, k;
      for (i = 0; i < lines.length; i++) {
        var ln = lines[i];
        var col = null, same = true;
        for (k = 0; k < ln.cells.length; k++) {
          var c = cellAt(ln.cells[k].q, ln.cells[k].r);
          if (!c) { continue; }
          if (col == null) { col = c.color; }
          else if (c.color !== col && c.color !== 'wild' && col !== 'wild') { same = false; }
        }
        if (same) { mono++; }
        /* 레이저 빔 */
        var h0 = hexToPixel(ln.cells[0].q, ln.cells[0].r, HEX_S);
        var h1 = hexToPixel(ln.cells[ln.cells.length - 1].q, ln.cells[ln.cells.length - 1].r, HEX_S);
        beams.push({
          x0: h0.x, y0: h0.y, x1: h1.x, y1: h1.y,
          color: col || C.white, t: 0, ttl: 0.55, ttl0: 0.55,
          axis: ln.axis
        });
        for (k = 0; k < ln.cells.length; k++) {
          var cc = cellAt(ln.cells[k].q, ln.cells[k].r);
          if (!cc || cc.crystal || !cc.color) { continue; }
          cellsCleared++;
          var colr = cc.color === 'wild' ? C.gold : cc.color;
          cc.color = null;
          cc.pop = 1;
          for (var p = 0; p < 5; p++) {
            var a2 = rand(0, TAU);
            parts.push({
              x: cc.x, y: cc.y,
              vx: Math.cos(a2) * rand(50, 190), vy: Math.sin(a2) * rand(50, 190),
              t: 0, ttl: rand(0.3, 0.7), size: rand(1.8, 4),
              color: colr, grav: 80, drag: 0.92
            });
          }
          rings.push({ x: cc.x, y: cc.y, r0: 3, r1: 20, color: colr, t: 0, ttl: 0.4, w: 2 });
        }
      }

      totalLines += lines.length;
      stageLines += lines.length;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);

      var base = 0;
      for (i = 0; i < lines.length; i++) { base += 90 + lines[i].len * 26; }
      base += cellsCleared * 8;
      base += mono * 150;
      if (lines.length >= 2) { base = Math.round(base * 1.5); }
      addScore(base);

      var midX = VW / 2, midY = BOARD_CY - 60;
      addText(midX, midY, '+' + fmt(base * (feverT > 0 ? 2 : 1)), lines.length >= 2 ? C.gold : C.cyan, lines.length >= 2 ? 20 : 16, 0.9);
      if (mono > 0) { addText(midX, midY + 22, 'MONO +' + fmt(mono * 150), C.violet, 13, 0.9); }

      shake(3 + lines.length * 2, 0.26);
      SFX.clear(lines.length);

      if (lines.length >= 2) {
        addBanner(lines.length + ' LINE BURST!', 'PRISM FEVER 발동', C.gold, 1.5);
        startFever(true);
      } else if (combo >= COMBO_FEVER) {
        addBanner(combo + ' COMBO!', 'PRISM FEVER 발동', C.violet, 1.5);
        startFever(true);
        combo = 0;
      }
    }

    /* ---------------- 3-8. 피버 · 폭탄 · 와일드 ---------------- */
    function startFever(bonus) {
      feverT = FEVER_TIME;
      flash(0.28, '255,209,102', 0.45);
      shake(5, 0.35);
      rings.push({ x: VW / 2, y: BOARD_CY, r0: 20, r1: 260, color: C.gold, t: 0, ttl: 0.9, w: 4 });
      SFX.prism();
      if (bonus) {
        bombCount += 1;
        wildCount += 1;
        addText(VW / 2, BOARD_CY - 18, '💣 +1 · 🌈 +1', C.gold, 15, 1.4);
      }
    }

    function useBomb(q, r) {
      var c = cellAt(q, r);
      if (!c || bombCount <= 0) { return false; }
      bombCount--;
      bombMode = false;
      var hitCells = [c];
      for (var i = 0; i < HEX_DIRS.length; i++) {
        var n = cellAt(q + HEX_DIRS[i][0], r + HEX_DIRS[i][1]);
        if (n) { hitCells.push(n); }
      }
      var n2 = 0;
      for (var k = 0; k < hitCells.length; k++) {
        var hc = hitCells[k];
        if (hc.crystal) { continue; }
        if (!hc.color) { continue; }
        var col = hc.color === 'wild' ? C.gold : hc.color;
        hc.color = null;
        hc.pop = 1;
        n2++;
        for (var p = 0; p < 7; p++) {
          var a = rand(0, TAU);
          parts.push({
            x: hc.x, y: hc.y, vx: Math.cos(a) * rand(60, 240), vy: Math.sin(a) * rand(60, 240),
            t: 0, ttl: rand(0.35, 0.8), size: rand(2, 5), color: col, grav: 90, drag: 0.9
          });
        }
        rings.push({ x: hc.x, y: hc.y, r0: 4, r1: 30, color: C.gold, t: 0, ttl: 0.5, w: 3 });
      }
      addScore(60 + n2 * 30);
      shake(7, 0.4);
      flash(0.3, '255,209,102', 0.3);
      SFX.bomb();
      addText(c.x, c.y - 20, '💣 BOOM +' + fmt(60 + n2 * 30), C.gold, 15, 1.0);
      startFever(false);
      return true;
    }

    function placeWild(q, r) {
      var c = cellAt(q, r);
      if (!c || c.crystal || c.color || wildCount <= 0) { return false; }
      wildCount--;
      c.color = 'wild';
      c.pop = 1;
      c.born = tGlobal;
      addScore(40);
      SFX.place();
      var cleared = findFullLines();
      if (cleared.length) { clearLines(cleared); }
      if (stageLines >= stageTarget && stage < STAGE_COUNT) { nextStage(); }
      if (!anyFits() && bombCount <= 0) { endRun(); }
      return true;
    }

    /* ---------------- 3-9. 스테이지 ---------------- */
    function nextStage() {
      var bonus = 300 + stage * 220;
      addScore(bonus);
      addBanner('STAGE ' + stage + ' CLEAR!', '+' + fmt(bonus) + ' · STAGE ' + (stage + 1), C.gold, 2.2);
      SFX.stage();
      flash(0.22, '255,209,102', 0.4);
      stage++;
      stageLines = 0;
      stageTarget = stageTargetFor(stage);
      initBoard();
      placeCrystals(crystalCountFor(stage));
      newTray();
      /* 스테이지 시작 시 자동으로 놓을 수 있게 보정 */
      var guard = 0;
      while (!anyFits() && guard++ < 30) { newTray(); }
      addRing(VW / 2, BOARD_CY, 10, 250, C.cyan, 0.8, 3);
    }

    function stageTargetFor(s) {
      return 4 + Math.floor(s * 1.6);
    }
    function crystalCountFor(s) {
      if (s < 3) { return 0; }
      return Math.min(8, Math.floor((s - 1) / 2));
    }

    function addRing(x, y, r0, r1, color, ttl, w) {
      rings.push({ x: x, y: y, r0: r0, r1: r1, color: color, t: 0, ttl: ttl || 0.5, w: w || 3 });
    }

    function addText(x, y, str, color, size, ttl) {
      texts.push({ x: x, y: y, vy: -30, str: str, color: color || C.ink, size: size || 15, t: ttl || 0.85, ttl: ttl || 0.85 });
    }

    function addBanner(str, sub, color, ttl) {
      banners.push({ str: str, sub: sub || '', color: color || C.gold, t: 0, ttl: ttl || 1.6 });
    }

    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeDur = Math.max(shakeDur, dur || 0.26);
      shakeT = shakeDur;
    }
    function flash(a, col, dur) {
      flashA = Math.max(flashA, a);
      flashCol = col || '201,167,255';
      flashDur = dur || 0.35;
      flashT = flashDur;
    }

    function addScore(n) {
      var mul = feverT > 0 ? 2 : 1;
      score += Math.round(n * mul);
      reportScore(false);
    }

    /* ---------------- 3-10. 시작 · 종료 ---------------- */
    function startRun() {
      score = 0;
      stage = 1;
      stageLines = 0;
      stageTarget = stageTargetFor(1);
      totalLines = 0;
      combo = 0;
      maxCombo = 0;
      feverT = 0;
      bombCount = 0;
      wildCount = 0;
      bombMode = false;
      over = false;
      overVeil.hidden = true;
      startVeil.hidden = true;
      started = true;
      phase = 'play';
      parts = []; rings = []; texts = []; beams = []; banners = []; waveCells = [];
      initBoard();
      placeCrystals(crystalCountFor(1));
      newTray();
      var guard = 0;
      while (!anyFits() && guard++ < 30) { newTray(); }
      addBanner('STAGE 1', '목표 ' + stageTarget + '줄 · 37 HEX', C.cyan, 1.8);
      SFX.ui();
    }

    function endRun() {
      if (over) { return; }
      over = true;
      phase = 'over';
      SFX.over();
      shake(8, 0.5);
      flash(0.4, '255,84,104', 0.5);
      reportScore(true);
      overTitle.textContent = score > bestScore && score > 0 ? 'NEW RECORD!' : 'BOARD LOCKED';
      overTitle.className = 'nhx-over-title' + (score > bestScore && score > 0 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.stage.textContent = String(stage);
      overRefs.lines.textContent = String(totalLines);
      overNote.textContent = '최대 콤보 ' + maxCombo + ' · 놓을 곳 없음 · 다시 도전해 보세요';
      overVeil.hidden = false;
    }

    function reportScore(force) {
      if (typeof A.setBest !== 'function') { return; }
      if (!force && Math.round(score) === lastReported) { return; }
      if (!force && tGlobal - reportT < 0.4) { return; }
      lastReported = Math.round(score);
      reportT = tGlobal;
      try {
        var isBest = A.setBest(Math.round(score));
        if (isBest) { bestScore = Math.max(bestScore, score); }
      } catch (e) { }
    }

    /* ---------------- 3-11. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;

      if (feverT > 0) {
        feverT -= dt;
        if (feverT <= 0) {
          feverT = 0;
          addText(VW / 2, BOARD_CY - 40, 'PRISM OFF', C.dim, 13, 0.8);
        }
        if (Math.random() < dt * 30) {
          parts.push({
            x: rand(30, VW - 30), y: rand(BOARD_CY - 170, BOARD_CY + 170),
            vx: rand(-24, 24), vy: rand(-70, -24),
            t: 0, ttl: rand(0.5, 1.0), size: rand(1.4, 3),
            color: Math.random() < 0.5 ? C.gold : C.cyan, grav: 0, drag: 0.96
          });
        }
      }

      for (var i = cellList.length - 1; i >= 0; i--) {
        var c = cellList[i];
        if (c.pop > 0) { c.pop = Math.max(0, c.pop - dt * 3.2); }
        if (c.hit > 0) { c.hit = Math.max(0, c.hit - dt * 4); }
      }

      for (var k = parts.length - 1; k >= 0; k--) {
        var p = parts[k];
        p.t += dt;
        if (p.t >= p.ttl) { parts.splice(k, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (var r = rings.length - 1; r >= 0; r--) {
        rings[r].t += dt;
        if (rings[r].t >= rings[r].ttl) { rings.splice(r, 1); }
      }
      for (var t = texts.length - 1; t >= 0; t--) {
        var tx = texts[t];
        tx.t -= dt; tx.y += tx.vy * dt; tx.vy *= 0.92;
        if (tx.t <= 0) { texts.splice(t, 1); }
      }
      for (var b = beams.length - 1; b >= 0; b--) {
        beams[b].t += dt;
        if (beams[b].t >= beams[b].ttl) { beams.splice(b, 1); }
      }
      for (var bn = banners.length - 1; bn >= 0; bn--) {
        banners[bn].t += dt;
        if (banners[bn].t >= banners[bn].ttl) { banners.splice(bn, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      reportScore(false);
    }

    /* ---------------- 3-12. 그리기 ---------------- */
    function hexPath(g, x, y, s) {
      g.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = (Math.PI / 180) * (-90 + 60 * i);
        var px = x + Math.cos(a) * s, py = y + Math.sin(a) * s;
        if (i === 0) { g.moveTo(px, py); } else { g.lineTo(px, py); }
      }
      g.closePath();
    }

    function drawBackdropStatic() {
      if (backdrop) {
        ctx.drawImage(backdrop, 0, 0, VW, VH);
        return;
      }
      ctx.fillStyle = '#04060f';
      ctx.fillRect(0, 0, VW, VH);
    }

    function buildStaticBackdrop() {
      var cv = document.createElement('canvas');
      cv.width = VW; cv.height = VH;
      var g = cv.getContext('2d');
      var grd = g.createRadialGradient(BOARD_CX, BOARD_CY, 40, BOARD_CX, BOARD_CY, 560);
      grd.addColorStop(0, '#101636');
      grd.addColorStop(0.5, '#080b1c');
      grd.addColorStop(1, '#03040a');
      g.fillStyle = grd;
      g.fillRect(0, 0, VW, VH);

      /* 배경 헥사 패턴 */
      g.strokeStyle = 'rgba(201,167,255,0.05)';
      g.lineWidth = 1;
      for (var r = -6; r <= 6; r++) {
        for (var q = -6; q <= 6; q++) {
          var p = hexToPixel(q, r, HEX_S);
          if (p.x < -40 || p.x > VW + 40 || p.y < -40 || p.y > VH + 40) { continue; }
          hexPath(g, p.x, p.y, HEX_S * 0.92);
          g.stroke();
        }
      }
      /* 별가루 */
      for (var i = 0; i < 90; i++) {
        var x = rand(0, VW), y = rand(0, VH);
        g.fillStyle = 'rgba(' + (i % 6 === 0 ? '255,209,102' : '200,235,255') + ',' + rand(0.06, 0.4).toFixed(2) + ')';
        g.beginPath(); g.arc(x, y, rand(0.4, 1.4), 0, TAU); g.fill();
      }
      /* 보드 외곽 헤일로 */
      var hg = g.createRadialGradient(BOARD_CX, BOARD_CY, 60, BOARD_CX, BOARD_CY, 230);
      hg.addColorStop(0, 'rgba(62,231,255,0.07)');
      hg.addColorStop(1, 'rgba(62,231,255,0)');
      g.fillStyle = hg;
      g.beginPath(); g.arc(BOARD_CX, BOARD_CY, 230, 0, TAU); g.fill();
      return cv;
    }

    function drawBoard() {
      var g = ctx;
      for (var i = 0; i < cellList.length; i++) {
        var c = cellList[i];
        var ss = HEX_S * 0.94;
        var col = c.crystal ? null : c.color;
        var kind = c.crystal ? 'crystal' : (col ? 'fill' : 'empty');
        var sprite = hexTileSprite(col === 'wild' ? C.gold : col, kind);
        var d = ss * 2.12;
        g.drawImage(sprite, c.x - d / 2, c.y - d / 2, d, d);

        if (col && c.pop > 0) {
          g.save();
          g.globalAlpha = c.pop * 0.75;
          g.strokeStyle = '#ffffff';
          g.lineWidth = 2;
          hexPath(g, c.x, c.y, ss * (1 + (1 - c.pop) * 0.25));
          g.stroke();
          g.restore();
        }
        if (col && c.color === 'wild') {
          g.save();
          g.font = 'bold ' + Math.round(ss * 0.9) + 'px ' + FONT;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = 'rgba(255,255,255,0.92)';
          g.fillText('\uD83C\uDF08', c.x, c.y);
          g.textBaseline = 'alphabetic';
          g.restore();
        }
      }
      /* 보드 외곽 헥사 프레임 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var fr = HEX_S * SQ3 * (RING + 0.62);
      function framePath(rad) {
        g.beginPath();
        for (var v = 0; v < 6; v++) {
          var a = (Math.PI / 180) * (-90 + 60 * v);
          var fx = BOARD_CX + Math.cos(a) * rad, fy = BOARD_CY + Math.sin(a) * rad;
          if (v === 0) { g.moveTo(fx, fy); } else { g.lineTo(fx, fy); }
        }
        g.closePath();
      }
      framePath(fr);
      g.strokeStyle = feverT > 0 ? 'rgba(255,209,102,0.2)' : 'rgba(201,167,255,0.16)';
      g.lineWidth = 2;
      g.stroke();
      g.restore();
    }

    function drawGhost() {
      if (!drag || !drag.piece) { return; }
      var g = ctx;
      var piece = drag.piece;
      var aq = drag.anchor.q, ar = drag.anchor.r;
      /* 손가락 위로 떠서 따라오는 집어든 블록 */
      g.save();
      g.globalAlpha = 0.92;
      drawPiece(g, piece, drag.x, drag.y, HEX_S * 0.6, true, tGlobal);
      g.restore();
      g.save();
      g.globalAlpha = 0.35;
      g.strokeStyle = hexA(piece.color, 0.8);
      g.lineWidth = 1.2;
      g.setLineDash([3, 5]);
      g.beginPath();
      g.moveTo(drag.x, drag.y + 16);
      g.lineTo(hexToPixel(aq, ar, HEX_S).x, hexToPixel(aq, ar, HEX_S).y);
      g.stroke();
      g.setLineDash([]);
      g.restore();
      var ok = canPlace(piece, aq, ar);
      var col = ok ? piece.color : C.red;
      for (var i = 0; i < piece.cells.length; i++) {
        var lq = piece.cells[i].q + aq;
        var lr = piece.cells[i].r + ar;
        var p = hexToPixel(lq, lr, HEX_S);
        g.save();
        g.globalAlpha = 0.55;
        hexPath(g, p.x, p.y, HEX_S * 0.94);
        g.fillStyle = hexA(col, ok ? 0.45 : 0.3);
        g.fill();
        g.strokeStyle = hexA(col, ok ? 0.95 : 0.7);
        g.lineWidth = 2;
        g.stroke();
        g.restore();
      }
      /* 배치 불가 사유 */
      if (!ok) {
        g.save();
        g.textAlign = 'center';
        g.fillStyle = 'rgba(255,84,104,0.9)';
        g.font = '700 11px ' + FONT;
        g.fillText('여기엔 놓을 수 없어요', VW / 2, BOARD_CY + 205);
        g.restore();
      }
    }

    function drawTray() {
      var g = ctx;
      /* 트레이 받침 */
      g.save();
      var tg = g.createLinearGradient(0, TRAY_Y - 74, 0, TRAY_Y + 70);
      tg.addColorStop(0, 'rgba(10,14,34,0.9)');
      tg.addColorStop(1, 'rgba(6,8,20,0.7)');
      g.fillStyle = tg;
      rr(g, 14, TRAY_Y - 78, VW - 28, 148, 18);
      g.fill();
      g.strokeStyle = 'rgba(201,167,255,0.16)';
      g.lineWidth = 1;
      g.stroke();
      g.restore();

      for (var i = 0; i < 3; i++) {
        var px = TRAY_XS[i], py = TRAY_Y;
        var piece = tray[i];
        if (!piece) {
          g.save();
          g.strokeStyle = 'rgba(120,170,220,0.14)';
          g.lineWidth = 1.4;
          g.setLineDash([4, 5]);
          hexPath(g, px, py, TRAY_S);
          g.stroke();
          g.restore();
          continue;
        }
        if (drag && drag.idx === i) { continue; }
        var isSel = sel === i;
        var isHot = isSel || (hoverCell && hoverTray === i);
        var sc = isHot ? 1.1 : 1;
        drawPiece(g, piece, px, py, TRAY_S * sc, isHot, tGlobal + i);
        if (isSel) {
          g.save();
          g.strokeStyle = hexA(piece.color, 0.9);
          g.lineWidth = 2;
          rr(g, px - 52, py - 52, 104, 104, 16);
          g.stroke();
          g.restore();
        }
        /* 숫자 키 안내 */
        g.save();
        g.textAlign = 'center';
        g.fillStyle = 'rgba(143,199,224,0.5)';
        g.font = '700 9px ' + FONT;
        g.fillText(String(i + 1), px, py + 62);
        g.restore();
      }
    }

    function drawPiece(g, piece, cx, cy, s, glow, phase) {
      var col = piece.color;
      /* 조각 중심 계산 */
      var minX = 9999, maxX = -9999, minY = 9999, maxY = -9999;
      var i, pts = [];
      for (i = 0; i < piece.cells.length; i++) {
        var p = hexToPixel(piece.cells[i].q, piece.cells[i].r, s, 0, 0);
        pts.push(p);
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
      }
      var ox = (minX + maxX) / 2, oy = (minY + maxY) / 2;
      if (glow) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.5 + Math.sin(phase * 4) * 0.18;
        var gl = g.createRadialGradient(cx, cy, 2, cx, cy, s * 2.6);
        gl.addColorStop(0, hexA(col, 0.4));
        gl.addColorStop(1, hexA(col, 0));
        g.fillStyle = gl;
        g.beginPath(); g.arc(cx, cy, s * 2.6, 0, TAU); g.fill();
        g.restore();
      }
      for (i = 0; i < pts.length; i++) {
        var x = cx + pts[i].x - ox, y = cy + pts[i].y - oy;
        hexPath(g, x, y, s * 0.94);
        var fg = g.createLinearGradient(x, y - s, x, y + s);
        fg.addColorStop(0, hexA(col, 0.9));
        fg.addColorStop(1, hexA(col, 0.45));
        g.fillStyle = fg;
        g.fill();
        g.strokeStyle = hexA(col, 1);
        g.lineWidth = 1.5;
        g.stroke();
      }
    }

    function drawEffects() {
      var g = ctx;
      /* 레이저 빔 */
      for (var b = 0; b < beams.length; b++) {
        var bm = beams[b];
        var k = bm.t / bm.ttl;
        var grow = Math.min(1, k / 0.35);
        var fade = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65;
        var ex = lerp(bm.x0, bm.x1, grow), ey = lerp(bm.y0, bm.y1, grow);
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = Math.max(0, fade);
        g.strokeStyle = bm.color;
        g.lineWidth = 14;
        g.globalAlpha *= 0.2;
        g.beginPath(); g.moveTo(bm.x0, bm.y0); g.lineTo(ex, ey); g.stroke();
        g.globalAlpha = Math.max(0, fade);
        g.strokeStyle = hexA(bm.color, 0.9);
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(bm.x0, bm.y0); g.lineTo(ex, ey); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.95)';
        g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(bm.x0, bm.y0); g.lineTo(ex, ey); g.stroke();
        /* 선두 스파크 */
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(ex, ey, 5 * (1 - k) + 1.5, 0, TAU); g.fill();
        g.restore();
      }

      /* 파티클 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var kk = 1 - p.t / p.ttl;
        g.globalAlpha = Math.max(0, kk);
        g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, Math.max(0.4, p.size * (0.3 + kk * 0.8)), 0, TAU); g.fill();
      }
      g.restore();

      /* 링 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var r = 0; r < rings.length; r++) {
        var rng = rings[r];
        var k2 = 1 - rng.t / rng.ttl;
        g.globalAlpha = Math.max(0, k2 * 0.9);
        g.strokeStyle = rng.color;
        g.lineWidth = Math.max(0.5, rng.w * k2);
        g.beginPath();
        g.arc(rng.x, rng.y, lerp(rng.r0, rng.r1, 1 - k2), 0, TAU);
        g.stroke();
      }
      g.restore();

      /* 텍스트 */
      g.save();
      g.textAlign = 'center';
      for (var t = 0; t < texts.length; t++) {
        var tx = texts[t];
        g.globalAlpha = Math.max(0, Math.min(1, tx.t / 0.35));
        g.fillStyle = tx.color;
        g.font = '800 ' + tx.size + 'px ' + FONT;
        g.shadowColor = tx.color;
        g.shadowBlur = 8;
        g.fillText(tx.str, tx.x, tx.y);
      }
      g.restore();
    }

    function drawHUD() {
      var g = ctx;
      var grd = g.createLinearGradient(0, 0, 0, HUD_H);
      grd.addColorStop(0, 'rgba(8,12,30,0.96)');
      grd.addColorStop(1, 'rgba(6,9,22,0.7)');
      g.fillStyle = grd;
      g.fillRect(0, 0, VW, HUD_H);
      g.strokeStyle = 'rgba(201,167,255,0.18)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, HUD_H - 1); g.lineTo(VW, HUD_H - 1); g.stroke();

      /* 스테이지 */
      g.save();
      g.textAlign = 'left';
      g.fillStyle = 'rgba(143,199,224,0.9)';
      g.font = '700 8.5px ' + FONT;
      g.fillText('STAGE', 20, 22);
      g.fillStyle = C.violet;
      g.font = '800 20px ' + FONT;
      g.shadowColor = C.violet; g.shadowBlur = 10;
      g.fillText(String(stage), 20, 45);
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(143,199,224,0.65)';
      g.font = '700 10px ' + FONT;
      g.fillText('/ ' + STAGE_COUNT, 48, 45);
      g.restore();

      /* 점수 */
      g.save();
      g.textAlign = 'center';
      g.fillStyle = 'rgba(143,199,224,0.9)';
      g.font = '700 8.5px ' + FONT;
      g.fillText('SCORE', VW / 2, 22);
      g.fillStyle = C.ink;
      g.font = '800 24px ' + FONT;
      g.shadowColor = 'rgba(201,167,255,0.6)';
      g.shadowBlur = 12;
      g.fillText(fmt(score), VW / 2, 47);
      g.restore();

      /* 콤보 */
      g.save();
      g.textAlign = 'right';
      g.fillStyle = 'rgba(143,199,224,0.9)';
      g.font = '700 8.5px ' + FONT;
      g.fillText('COMBO', VW - 20, 22);
      g.fillStyle = combo >= 2 ? C.gold : C.steel;
      g.font = '800 20px ' + FONT;
      g.fillText('x' + Math.max(1, combo), VW - 20, 45);
      g.restore();

      /* 스테이지 진행 바 */
      var pct = clamp(stageLines / Math.max(1, stageTarget), 0, 1);
      g.save();
      g.fillStyle = 'rgba(201,167,255,0.14)';
      rr(g, 20, 74, VW - 40, 9, 4.5); g.fill();
      g.fillStyle = C.violet;
      g.shadowColor = C.violet; g.shadowBlur = 8;
      rr(g, 20, 74, Math.max(4, (VW - 40) * pct), 9, 4.5); g.fill();
      g.shadowBlur = 0;
      g.textAlign = 'left';
      g.fillStyle = 'rgba(220,240,255,0.85)';
      g.font = '700 9.5px ' + FONT;
      g.fillText('목표 ' + stageTarget + '줄', 20, 68);
      g.textAlign = 'right';
      g.fillText(stageLines + ' / ' + stageTarget, VW - 20, 68);
      g.restore();

      /* 피버 바 */
      if (feverT > 0) {
        g.save();
        g.fillStyle = 'rgba(255,209,102,0.18)';
        g.fillRect(0, HUD_H - 4, VW, 4);
        g.fillStyle = C.gold;
        g.shadowColor = C.gold; g.shadowBlur = 10;
        g.fillRect(0, HUD_H - 4, VW * (feverT / FEVER_TIME), 4);
        g.restore();
      }
    }

    function drawSideItems() {
      var g = ctx;
      var filled = 0;
      for (var i = 0; i < cellList.length; i++) { if (cellList[i].color) { filled++; } }
      var emptyN = 0;
      for (var j = 0; j < cellList.length; j++) { if (!cellList[j].color && !cellList[j].crystal) { emptyN++; } }

      /* 폭탄 */
      g.save();
      var b = ui.bomb;
      var bOn = bombMode && bombCount > 0;
      g.translate(b.x, b.y);
      var bg = g.createRadialGradient(0, 0, 2, 0, 0, b.r);
      bg.addColorStop(0, bOn ? 'rgba(255,209,102,0.5)' : 'rgba(255,209,102,0.11)');
      bg.addColorStop(1, 'rgba(255,209,102,0)');
      g.fillStyle = bg;
      g.beginPath(); g.arc(0, 0, b.r, 0, TAU); g.fill();
      g.strokeStyle = bombCount > 0 ? (bOn ? 'rgba(255,209,102,0.95)' : 'rgba(255,209,102,0.52)') : 'rgba(120,150,180,0.25)';
      g.lineWidth = bOn ? 3 : 1.8;
      g.beginPath(); g.arc(0, 0, b.r, 0, TAU); g.stroke();
      g.fillStyle = bombCount > 0 ? '#fff3d0' : 'rgba(150,175,200,0.5)';
      g.font = '700 21px ' + FONT;
      g.textAlign = 'center';
      g.fillText('\uD83D\uDCA3', 0, 5);
      g.font = '800 10px ' + FONT;
      g.fillText('x' + bombCount, 0, b.r - 4);
      g.restore();
      g.save();
      g.textAlign = 'center';
      g.fillStyle = 'rgba(143,199,224,0.6)';
      g.font = '700 9.5px ' + FONT;
      g.fillText('폭탄 · 7칸', b.x, b.y + b.r + 13);
      g.restore();

      /* 와일드 */
      g.save();
      var w = ui.wild;
      g.translate(w.x, w.y);
      var wg = g.createRadialGradient(0, 0, 2, 0, 0, w.r);
      wg.addColorStop(0, wildCount > 0 ? 'rgba(201,167,255,0.45)' : 'rgba(201,167,255,0.08)');
      wg.addColorStop(1, 'rgba(201,167,255,0)');
      g.fillStyle = wg;
      g.beginPath(); g.arc(0, 0, w.r, 0, TAU); g.fill();
      g.strokeStyle = wildCount > 0 ? 'rgba(201,167,255,0.82)' : 'rgba(120,150,180,0.25)';
      g.lineWidth = 1.8;
      g.beginPath(); g.arc(0, 0, w.r, 0, TAU); g.stroke();
      g.fillStyle = wildCount > 0 ? '#efe6ff' : 'rgba(150,175,200,0.5)';
      g.font = '700 19px ' + FONT;
      g.textAlign = 'center';
      g.fillText('\uD83C\uDF08', 0, 6);
      g.font = '800 10px ' + FONT;
      g.fillText('x' + wildCount, 0, w.r - 4);
      g.restore();
      g.save();
      g.textAlign = 'center';
      g.fillStyle = 'rgba(143,199,224,0.6)';
      g.font = '700 9.5px ' + FONT;
      g.fillText('와일드 · 1칸', w.x, w.y + w.r + 13);
      g.restore();

      /* 보드 현황 */
      g.save();
      g.textAlign = 'left';
      g.fillStyle = 'rgba(143,199,224,0.75)';
      g.font = '700 9px ' + FONT;
      g.fillText('BOARD', 340, 738);
      g.fillStyle = C.cyan;
      g.font = '800 15px ' + FONT;
      g.fillText(filled + ' / 37', 340, 757);
      g.fillStyle = 'rgba(143,199,224,0.7)';
      g.font = '700 9.5px ' + FONT;
      g.fillText('빈 칸 ' + emptyN, 340, 773);
      g.restore();

      /* 안내 */
      if (bombMode) {
        g.save();
        g.textAlign = 'center';
        g.fillStyle = C.gold;
        g.font = '700 11px ' + FONT;
        g.fillText('💣 터뜨릴 칸을 탭하세요', VW / 2, 700);
        g.restore();
      } else if (pendingWild) {
        g.save();
        g.textAlign = 'center';
        g.fillStyle = C.gold;
        g.font = '700 11px ' + FONT;
        g.fillText('🌈 놓을 빈 칸을 탭하세요', VW / 2, 700);
        g.restore();
      }
    }

    function drawBanners() {
      var g = ctx;
      for (var b = 0; b < banners.length; b++) {
        var bn = banners[b];
        var inT = Math.min(1, bn.t / 0.2);
        var outT = Math.min(1, (bn.ttl - bn.t) / 0.5);
        var a = Math.min(inT, outT);
        var y = BOARD_CY - 30 + (1 - easeOutCubic(inT)) * -20;
        g.save();
        g.globalAlpha = Math.max(0, a);
        g.textAlign = 'center';
        /* 배경 띠 */
        var bw = 300;
        g.fillStyle = 'rgba(6,10,24,0.62)';
        rr(g, VW / 2 - bw / 2, y - 30, bw, 54, 14);
        g.fill();
        g.strokeStyle = hexA(bn.color, 0.5);
        g.lineWidth = 1.2;
        g.stroke();
        g.fillStyle = bn.color;
        g.font = '800 24px ' + FONT;
        g.shadowColor = bn.color;
        g.shadowBlur = 16;
        g.fillText(bn.str, VW / 2, y);
        if (bn.sub) {
          g.shadowBlur = 0;
          g.fillStyle = 'rgba(220,240,255,0.85)';
          g.font = '700 11px ' + FONT;
          g.fillText(bn.sub, VW / 2, y + 17);
        }
        g.restore();
      }
    }

    function draw() {
      var g = ctx;
      var offset = { x: 0, y: 0 };
      if (shakeT > 0) {
        var k = shakeT / shakeDur;
        var m = shakeMag * k * k;
        offset.x = rand(-m, m); offset.y = rand(-m, m);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      var sc = canvas.width / VW;
      g.setTransform(sc, 0, 0, sc, offset.x * sc, offset.y * sc);

      drawBackdropStatic();

      if (phase === 'ready') {
        drawReadyPreview();
        drawHUD();
        return;
      }

      drawBoard();
      drawGhost();
      drawTray();
      drawEffects();
      drawSideItems();
      drawHUD();
      drawBanners();

      /* 피버 오라 */
      if (feverT > 0) {
        var a = Math.min(0.26, 0.07 + feverT / FEVER_TIME * 0.18);
        g.save();
        g.beginPath();
        g.arc(BOARD_CX, BOARD_CY, HEX_S * SQ3 * (RING + 0.9), 0, TAU);
        g.clip();
        var vg = g.createRadialGradient(BOARD_CX, BOARD_CY, 90, BOARD_CX, BOARD_CY, HEX_S * SQ3 * (RING + 0.9));
        vg.addColorStop(0, 'rgba(255,209,102,0.015)');
        vg.addColorStop(0.6, 'rgba(255,209,102,' + (a * 0.3).toFixed(3) + ')');
        vg.addColorStop(1, 'rgba(255,209,102,' + a.toFixed(3) + ')');
        g.fillStyle = vg;
        g.fillRect(0, 0, VW, VH);
        g.restore();
      }

      if (flashT > 0) {
        var fa = (flashT / flashDur) * flashA;
        g.fillStyle = 'rgba(' + flashCol + ',' + fa.toFixed(3) + ')';
        g.fillRect(0, 0, VW, VH);
      }
    }

    function drawReadyPreview() {
      var g = ctx;
      var t = tGlobal;
      /* 데모 보드 */
      for (var i = 0; i < cellList.length; i++) {
        var c = cellList[i];
        var wave = (Math.sin(t * 1.6 + (c.q + c.r) * 0.5) + 1) / 2;
        hexPath(g, c.x, c.y, HEX_S * 0.9);
        g.fillStyle = 'rgba(16,24,52,' + (0.35 + wave * 0.25).toFixed(2) + ')';
        g.fill();
        g.strokeStyle = 'rgba(120,170,220,' + (0.12 + wave * 0.2).toFixed(2) + ')';
        g.lineWidth = 1;
        g.stroke();
      }
      /* 지나가는 레이저 */
      var sweep = (t * 0.6) % 1;
      var y = BOARD_CY - 160 + sweep * 320;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(62,231,255,' + (0.35 * Math.sin(sweep * Math.PI)).toFixed(2) + ')';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(60, y); g.lineTo(VW - 60, y); g.stroke();
      g.restore();

      /* 데모 조각 */
      var demo = makePiece([{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 0, r: -1 }], C.cyan);
      drawPiece(g, demo, VW / 2, BOARD_CY + 10 + Math.sin(t * 2) * 6, HEX_S * 0.8, true, t);

      g.save();
      g.textAlign = 'center';
      g.fillStyle = 'rgba(220,240,255,0.72)';
      g.font = '700 12.5px ' + FONT;
      g.fillText('세 방향 중 한 줄을 채우면 레이저 소거', VW / 2, BOARD_CY + 190);
      g.restore();
    }

    /* ---------------- 3-13. 입력 ---------------- */
    function toVirtual(cx, cy) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (cx - r.left) / Math.max(1, r.width) * VW,
        y: (cy - r.top) / Math.max(1, r.height) * VH
      };
    }

    function inRect(p, x, y, w, h) {
      return p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
    }

    function trayHit(p) {
      for (var i = 0; i < 3; i++) {
        var dx = p.x - TRAY_XS[i], dy = p.y - TRAY_Y;
        if (dx * dx + dy * dy < 56 * 56) { return i; }
      }
      return -1;
    }

    function cellHit(p) {
      var h = pixelToHex(p.x, p.y, HEX_S);
      var c = cellAt(h.q, h.r);
      if (!c) { return null; }
      if (Math.hypot(c.x - p.x, c.y - p.y) > HEX_S * 1.02) { return null; }
      return c;
    }

    function anchorFor(p, piece) {
      var h = pixelToHex(p.x, p.y, HEX_S);
      /* 조각의 중심 셀이 손가락 아래에 오도록 보정 */
      var aq = h.q, ar = h.r;
      return { q: aq, r: ar };
    }

    function onPointerDown(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      try { e.preventDefault(); } catch (err) { }
      SFX.unlock();
      if (phase !== 'play' || over) { return; }

      /* 폭탄 모드 */
      if (bombMode) {
        var bc = cellHit(p);
        if (bc) { useBomb(bc.q, bc.r); return; }
        bombMode = false;
        SFX.ui();
        return;
      }

      /* 아이템 버튼 */
      var bd = Math.hypot(p.x - ui.bomb.x, p.y - ui.bomb.y);
      if (bd < ui.bomb.r + 6) {
        if (bombCount > 0) { bombMode = !bombMode; SFX.ui(); }
        else { SFX.invalid(); }
        return;
      }
      var wd = Math.hypot(p.x - ui.wild.x, p.y - ui.wild.y);
      if (wd < ui.wild.r + 6) {
        if (wildCount > 0) {
          wildCount--;
          sel = -1;
          addBanner('🌈 WILD READY', '원하는 빈 칸을 탭', C.gold, 1.4);
          SFX.ui();
          pendingWild = true;
        } else { SFX.invalid(); }
        return;
      }

      /* 와일드 배치 대기 */
      if (pendingWild) {
        var wc = cellHit(p);
        if (wc) {
          wildCount++;
          if (placeWild(wc.q, wc.r)) { pendingWild = false; }
          else { SFX.invalid(); }
          return;
        }
        pendingWild = false;
      }

      /* 트레이 선택 · 드래그 시작 */
      var ti = trayHit(p);
      if (ti >= 0 && tray[ti]) {
        sel = ti;
        drag = {
          idx: ti, piece: tray[ti],
          x: p.x, y: p.y - 70,
          startX: p.x, startY: p.y,
          anchor: { q: 0, r: 0 },
          moved: false,
          valid: false,
          pointerId: e.pointerId
        };
        drag.anchor = anchorFor({ x: p.x, y: p.y - 70 }, drag.piece);
        drag.valid = canPlace(drag.piece, drag.anchor.q, drag.anchor.r);
        SFX.pick();
        return;
      }

      /* 보드 탭 → 선택된 조각 배치 시도 */
      var c2 = cellHit(p);
      if (c2 && sel >= 0 && tray[sel]) {
        var piece = tray[sel];
        if (canPlace(piece, c2.q, c2.r)) {
          place(piece, c2.q, c2.r, sel);
          return;
        }
        /* 중심 보정: 조각 중앙이 탭한 칸에 오도록 */
        var mid = piece.cells[Math.floor(piece.cells.length / 2)];
        var aq = c2.q - mid.q, ar = c2.r - mid.r;
        if (canPlace(piece, aq, ar)) {
          place(piece, aq, ar, sel);
          return;
        }
        SFX.invalid();
        c2.hit = 1;
        return;
      }
      sel = -1;
    }

    function onPointerMove(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (drag) {
        try { e.preventDefault(); } catch (err) { }
        drag.moved = drag.moved || Math.hypot(p.x - drag.startX, p.y - drag.startY) > 8;
        drag.x = p.x;
        drag.y = p.y - 70;
        drag.anchor = anchorFor({ x: drag.x, y: drag.y }, drag.piece);
        drag.valid = canPlace(drag.piece, drag.anchor.q, drag.anchor.r);
      }
    }

    function onPointerUp(e) {
      if (destroyed) { return; }
      if (!drag) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      var piece = drag.piece;
      var idx = drag.idx;
      drag.anchor = anchorFor({ x: p.x, y: p.y - 70 }, drag.piece);
      drag.x = p.x; drag.y = p.y - 70;
      var aq = drag.anchor.q, ar = drag.anchor.r;

      /* 손가락 위치가 트레이 위면 취소(끌어 올린 지점 기준) */
      var overTray = p.y > TRAY_Y - 60;
      if (overTray && !drag.moved) {
        drag = null;
        return;
      }
      if (canPlace(piece, aq, ar)) {
        drag = null;
        place(piece, aq, ar, idx);
      } else {
        /* 마지막으로 보드 위에 겹쳤는지 재확인 */
        if (!overTray) {
          var bc = cellHit({ x: drag.x, y: drag.y });
          if (bc) {
            var mid = piece.cells[Math.floor(piece.cells.length / 2)];
            if (canPlace(piece, bc.q - mid.q, bc.r - mid.r)) {
              drag = null;
              place(piece, bc.q - mid.q, bc.r - mid.r, idx);
              return;
            }
          }
        }
        SFX.invalid();
        drag = null;
      }
    }

    function onKeyDown(e) {
      if (destroyed || paused) { return; }
      var k = e.key;
      if (k >= '1' && k <= '3') {
        var i = Number(k) - 1;
        if (tray[i]) { sel = i; SFX.pick(); }
        e.preventDefault();
      } else if (k === 'b' || k === 'B') {
        if (bombCount > 0) { bombMode = !bombMode; SFX.ui(); }
        e.preventDefault();
      } else if (k === 'Escape') {
        sel = -1; bombMode = false; pendingWild = false;
      }
      SFX.unlock();
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-14. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) { lastTs = 0; drag = null; }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      try { SFX.dispose(); } catch (e) { }
      try { if (styleEl && styleEl.parentNode) { styleEl.parentNode.removeChild(styleEl); } } catch (e) { }
      try { if (host && host.parentNode) { host.parentNode.removeChild(host); } } catch (e) { }
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      backdrop = null;
      board = {}; cellList = []; tray = [null, null, null];
      parts = []; rings = []; texts = []; beams = []; banners = [];
    }

    /* ---------------- 3-15. 레이아웃 · 루프 ---------------- */
    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dprCap = (Number(A.multiPlayers) || 1) >= 3 ? 1.15 : 1.5;
      var dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      if (cssW < 300) { dpr = Math.min(dpr, 1.3); }
      if (cssW > 640) { dpr = Math.min(dpr, 1.35); }
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }

    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;

      fpsFrames++;
      fpsAcc += rdt;
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsFrames = 0;
        fpsAcc = 0;
      }

      if (paused) { draw(); return; }
      if (phase === 'play' && !over) { update(rdt); }
      else { tGlobal += rdt; updateFxOnly(rdt); }
      draw();
    }

    function updateFxOnly(dt) {
      for (var k = parts.length - 1; k >= 0; k--) {
        var p = parts[k];
        p.t += dt;
        if (p.t >= p.ttl) { parts.splice(k, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      for (var r = rings.length - 1; r >= 0; r--) {
        rings[r].t += dt;
        if (rings[r].t >= rings[r].ttl) { rings.splice(r, 1); }
      }
      for (var t = texts.length - 1; t >= 0; t--) {
        var tx = texts[t];
        tx.t -= dt; tx.y += tx.vy * dt; tx.vy *= 0.92;
        if (tx.t <= 0) { texts.splice(t, 1); }
      }
      for (var b = beams.length - 1; b >= 0; b--) {
        beams[b].t += dt;
        if (beams[b].t >= beams[b].ttl) { beams.splice(b, 1); }
      }
      for (var bn = banners.length - 1; bn >= 0; bn--) {
        banners[bn].t += dt;
        if (banners[bn].t >= banners[bn].ttl) { banners.splice(bn, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
    }

    /* ---------------- 3-16. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui();
      startRun();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () {
      SFX.ui(); setPaused(false); startRun();
    });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildStaticBackdrop();
    if (typeof A.best === 'number') { bestScore = A.best; }

    initBoard();
    placeCrystals(0);
    phase = 'ready';

    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-17. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        var filled = 0, crystals = 0;
        for (var i = 0; i < cellList.length; i++) {
          if (cellList[i].color) { filled++; }
          if (cellList[i].crystal) { crystals++; }
        }
        return {
          phase: phase, score: Math.round(score), stage: stage, lines: totalLines,
          stageLines: stageLines, target: stageTarget, combo: combo,
          fever: Number(feverT.toFixed(2)), filled: filled, crystals: crystals,
          cells: cellList.length, bomb: bombCount, wild: wildCount,
          tray: tray.map(function (p) { return p ? p.size : 0; }),
          fits: anyFits(), over: over, paused: paused, fps: Math.round(fpsAvg)
        };
      },
      __qaStart: function () { startRun(); return this.__qa(); },
      __qaBoard: function () {
        var rows = [];
        for (var r = -RING; r <= RING; r++) {
          var line = '';
          for (var q = -RING; q <= RING; q++) {
            var c = cellAt(q, r);
            if (!c) { line += '  '; }
            else if (c.crystal) { line += '##'; }
            else if (c.color) { line += '()'; }
            else { line += '..'; }
          }
          rows.push(line);
        }
        return rows;
      },
      __qaFillLine: function (axis, idx) {
        var lines = ALL_LINES[axis == null ? 0 : axis];
        var ln = lines[idx == null ? 0 : idx];
        if (!ln) { return null; }
        reportScore(true);
        var placed = 0;
        for (var i = 0; i < ln.cells.length; i++) {
          var c = cellAt(ln.cells[i].q, ln.cells[i].r);
          if (!c || c.crystal) { continue; }
          c.color = COLORS[i % COLORS.length];
          placed++;
        }
        var cleared = findFullLines();
        if (cleared.length) { clearLines(cleared); }
        reportScore(true);
        return { axis: ln.axis, len: ln.len, placed: placed, cleared: cleared.length, score: Math.round(score) };
      },
      __qaFillAll: function () {
        var n = 0;
        for (var i = 0; i < cellList.length; i++) {
          if (!cellList[i].crystal) { cellList[i].color = COLORS[i % COLORS.length]; n++; }
        }
        return n;
      },
      __qaClearBoard: function () {
        for (var i = 0; i < cellList.length; i++) { cellList[i].color = null; }
        return true;
      },
      __qaReport: function () { reportScore(true); return Math.round(score); },
      __qaPlace: function (idx, q, r) {
        var piece = tray[idx == null ? 0 : idx];
        if (!piece) { return false; }
        if (!canPlace(piece, q, r)) { return false; }
        return place(piece, q, r, idx == null ? 0 : idx);
      },
      __qaRandomPlace: function (idx) {
        var piece = tray[idx == null ? 0 : idx];
        if (!piece) { return false; }
        var empties = emptyCells();
        for (var i = 0; i < empties.length; i++) {
          if (canPlace(piece, empties[i].q, empties[i].r)) {
            return place(piece, empties[i].q, empties[i].r, idx == null ? 0 : idx);
          }
        }
        return false;
      },
      __qaTray: function () {
        return tray.map(function (p) {
          return p ? { size: p.size, color: p.color, cells: p.cells } : null;
        });
      },
      __qaMultiClear: function (n) {
        var want = clamp(n || 2, 2, 3);
        var pick2 = [];
        for (var a = 0; a < want; a++) { pick2.push(ALL_LINES[a][3]); }
        for (var i = 0; i < pick2.length; i++) {
          var ln = pick2[i];
          for (var k = 0; k < ln.cells.length; k++) {
            var c = cellAt(ln.cells[k].q, ln.cells[k].r);
            if (c && !c.crystal) { c.color = COLORS[(i + k) % COLORS.length]; }
          }
        }
        var cleared = findFullLines();
        if (cleared.length) { clearLines(cleared); }
        reportScore(true);
        return { cleared: cleared.length, fever: Number(feverT.toFixed(2)), score: Math.round(score), bomb: bombCount, wild: wildCount };
      },
      __qaGive: function (b, w) { bombCount += (b == null ? 1 : b); wildCount += (w == null ? 1 : w); return { bomb: bombCount, wild: wildCount }; },
      __qaBomb: function (q, r) { var c = cellAt(q == null ? 0 : q, r == null ? 0 : r); return c ? useBomb(c.q, c.r) : false; },
      __qaWild: function (q, r) { return placeWild(q == null ? 0 : q, r == null ? 0 : r); },
      __qaFever: function (s) { feverT = s || FEVER_TIME; return feverT; },
      __qaSetStage: function (n) { stage = clamp(n || 1, 1, STAGE_COUNT); stageTarget = stageTargetFor(stage); stageLines = 0; initBoard(); placeCrystals(crystalCountFor(stage)); newTray(); return this.__qa(); },
      __qaNextStage: function () { nextStage(); return this.__qa(); },
      __qaFits: function () { return anyFits(); },
      __qaOver: function () { endRun(); return this.__qa(); },
      __qaCrystals: function (n) { initBoard(); placeCrystals(n || 4); return this.__qa(); },
      __qaEmptyCount: function () { return emptyCells().length; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-hexa',
    title: '네온 헥사 퍼즐: 트리플 라인',
    name: '네온 헥사 퍼즐: 트리플 라인',
    icon: '\uD83D\uDD37',
    genre: 'puzzle',
    desc: '37칸 육각 벌집 보드(한 변 4 헥사 그리드)에 3개의 네온 폴리헥스 블록을 드래그 앤 드롭으로 배치하는 퍼즐! 손가락에 가려지지 않게 블록이 위쪽에 떠서 따라오고 고스트 프리뷰로 놓일 자리를 미리 보여줍니다. 가로 · 60° 대각선 · 120° 대각선 세 축 중 어느 방향이든 한 줄을 꽉 채우면 레이저 빔이 지나가며 소거. 동시 2줄 이상 또는 3연속 콤보 소거 시 💎 PRISM FEVER 10초(점수 2배 + 💣 폭탄 · 🌈 와일드 싱글 헥스 지급). 20개 스테이지 진행형 — 목표 줄을 달성하면 다음 스테이지, 상위 스테이지는 고정 크리스탈 장애물 셀이 늘어납니다. 남은 3개 블록 중 어느 것도 놓을 곳이 없으면 게임 오버.',
    accents: ['#c9a7ff', '#3ee7ff'],
    keywords: '헥사 육각 퍼즐 폴리헥스 블록 트리플 라인 레이저 소거 프리즘 피버 크리스탈 20스테이지 4인 동시대전 릴레이 hexa hex puzzle triple line polyhex prism fever',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#04060f');
      bg.addColorStop(0.6, '#0c0d26');
      bg.addColorStop(1, '#120a2a');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      /* 별가루 */
      for (var si = 0; si < 24; si++) {
        var sx = ((si * 73 + 19) % 100) / 100 * w;
        var sy = ((si * 41 + 7) % 100) / 100 * h;
        var tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.2 + si * 0.8));
        c2.fillStyle = 'rgba(210,240,255,' + (0.2 * tw).toFixed(3) + ')';
        c2.fillRect(sx, sy, 1.5, 1.5);
      }

      var cx = w / 2, cy = h * 0.5, s = Math.min(w, h) * 0.085;
      var cols = ['#3ee7ff', '#ff56d1', '#5affc8', '#ffd166', '#c9a7ff'];
      function hexp(x, y, rad) {
        c2.beginPath();
        for (var i = 0; i < 6; i++) {
          var a = (Math.PI / 180) * (-90 + 60 * i);
          var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
          if (i === 0) { c2.moveTo(px, py); } else { c2.lineTo(px, py); }
        }
        c2.closePath();
      }
      /* 보드 */
      var RING2 = 3;
      for (var q = -RING2; q <= RING2; q++) {
        for (var r = -RING2; r <= RING2; r++) {
          if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > RING2) { continue; }
          var x = cx + Math.sqrt(3) * s * (q + r / 2);
          var y = cy + 1.5 * s * r;
          var dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
          var wave = (Math.sin(t * 2 - dist * 0.9) + 1) / 2;
          hexp(x, y, s * 0.9);
          c2.fillStyle = 'rgba(18,26,58,' + (0.45 + wave * 0.3).toFixed(2) + ')';
          c2.fill();
          c2.strokeStyle = 'rgba(201,167,255,' + (0.16 + wave * 0.3).toFixed(2) + ')';
          c2.lineWidth = 1;
          c2.stroke();
          /* 일부 셀 컬러 */
          if ((q * 3 + r * 5 + 9) % 11 === 0) {
            c2.fillStyle = cols[(Math.abs(q + r) + 1) % cols.length];
            c2.globalAlpha = 0.55 + wave * 0.3;
            hexp(x, y, s * 0.78);
            c2.fill();
            c2.globalAlpha = 1;
          }
        }
      }
      /* 데모 조각 */
      var px0 = cx + s * 0.9, py0 = cy + s * 3.4 + Math.sin(t * 1.8) * s * 0.25;
      var tri = [[0, 0], [1, 0], [0, -1]];
      for (var k = 0; k < tri.length; k++) {
        var tx = px0 + Math.sqrt(3) * s * 0.62 * (tri[k][0] + tri[k][1] / 2);
        var ty = py0 + 1.5 * s * 0.62 * tri[k][1];
        hexp(tx, ty, s * 0.56);
        c2.fillStyle = 'rgba(62,231,255,0.7)';
        c2.fill();
        c2.strokeStyle = '#8ff2ff';
        c2.lineWidth = 1.2;
        c2.stroke();
      }
      /* 레이저 */
      var sweep = (t * 0.5) % 1;
      c2.save();
      c2.globalCompositeOperation = 'lighter';
      c2.strokeStyle = 'rgba(255,209,102,' + (0.4 * Math.sin(sweep * Math.PI)).toFixed(2) + ')';
      c2.lineWidth = 2;
      c2.beginPath();
      c2.moveTo(cx - s * 3, cy - s * 3 + sweep * s * 6);
      c2.lineTo(cx + s * 3, cy - s * 3 + sweep * s * 6);
      c2.stroke();
      c2.restore();
    },
    create: create,
    isNew: false
  });
})();
