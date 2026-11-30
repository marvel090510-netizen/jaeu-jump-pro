/* 🎨 네온 땅따먹기 (neon-territory) — 재우의 게임랜드 모듈
 * Paper.io 스타일 영역 점령 게임: 내 영역 밖으로 나가 선을 긋고, 돌아와 감싼 땅을 차지한다.
 * 단일 IIFE, window.GameLand.register 만 사용.
 */
(function () {
  'use strict';

  // ───────────────────────── 상수 ─────────────────────────
  var GAME_ID = 'neon-territory';
  var VW = 480, VH = 854;
  var COLS = 40, ROWS = 56, CELL = 12;
  var AX = 0, AY = 112;
  var AW = COLS * CELL, AH = ROWS * CELL; // 480 x 672 → 784까지
  var N = COLS * ROWS;
  var DX = [1, 0, -1, 0];
  var DY = [0, 1, 0, -1];
  var PLAYER_ID = 1;
  var BOSS_ID = 7;
  var MAX_PARTICLES = 420;
  var COIN_CAP = 40;

  var PALETTE = {
    1: [0, 240, 255],
    2: [255, 61, 240],
    3: [166, 255, 0],
    4: [255, 154, 31],
    5: [176, 123, 255],
    6: [255, 225, 77],
    7: [255, 51, 85]
  };
  var ENEMY_NAMES = { 2: '핑크', 3: '라임', 4: '오렌지', 5: '바이올렛', 6: '옐로', 7: '보스 크림슨' };

  var ITEM_TYPES = {
    speed: { icon: '⚡', name: '스피드 업', color: '#ffe14d' },
    shield: { icon: '🛡️', name: '실드', color: '#7df9ff' },
    freeze: { icon: '❄️', name: '프리즈', color: '#9fd8ff' },
    bomb: { icon: '💣', name: '페인트 폭탄', color: '#ff5d8f' },
    star: { icon: '⭐', name: '보너스 스타', color: '#fff27a' }
  };
  var ITEM_KEYS = ['speed', 'shield', 'freeze', 'bomb', 'star'];
  var ITEM_WEIGHTS = [26, 18, 18, 16, 22];

  function rgba(id, a) {
    var c = PALETTE[id] || [255, 255, 255];
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function hex(id) {
    var c = PALETTE[id] || [255, 255, 255];
    return '#' + ((1 << 24) + (c[0] << 16) + (c[1] << 8) + c[2]).toString(16).slice(1);
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function idx(x, y) { return y * COLS + x; }
  function inBounds(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
  function cellCX(x) { return AX + x * CELL + CELL / 2; }
  function cellCY(y) { return AY + y * CELL + CELL / 2; }
  function weightedPick(keys, weights) {
    var total = 0, i;
    for (i = 0; i < weights.length; i++) total += weights[i];
    var r = Math.random() * total;
    for (i = 0; i < keys.length; i++) {
      r -= weights[i];
      if (r <= 0) return keys[i];
    }
    return keys[keys.length - 1];
  }
  function fmt(n) {
    n = Math.floor(n);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // ───────────────────────── 스타일 ─────────────────────────
  var CSS = [
    '.gl-ntc{position:relative;width:100%;height:100%;overflow:hidden;background:#05030f;',
    'display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;',
    '-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif;}',
    '.gl-ntc [hidden]{display:none!important;}',
    '.gl-ntc canvas.gl-ntc-cv{display:block;touch-action:none;outline:none;}',
    '.gl-ntc .gl-ntc-layer{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;',
    'background:rgba(4,2,16,.62);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);z-index:3;padding:16px;box-sizing:border-box;}',
    '.gl-ntc .gl-ntc-card{width:min(360px,92%);max-height:92%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;border-radius:20px;',
    'background:linear-gradient(160deg,rgba(18,10,48,.96),rgba(8,4,26,.96));color:#eef6ff;text-align:center;',
    'border:1px solid rgba(0,240,255,.45);box-shadow:0 0 24px rgba(0,240,255,.35),0 0 60px rgba(255,61,240,.18),inset 0 0 20px rgba(0,240,255,.08);}',
    '.gl-ntc .gl-ntc-icon{font-size:46px;line-height:1;filter:drop-shadow(0 0 12px rgba(255,61,240,.8));}',
    '.gl-ntc h2{margin:8px 0 4px;font-size:24px;letter-spacing:1px;color:#fff;text-shadow:0 0 10px #00f0ff,0 0 22px #ff3df0;}',
    '.gl-ntc .gl-ntc-sub{margin:0 0 12px;font-size:13px;color:#a9b8ff;}',
    '.gl-ntc ul.gl-ntc-rules{list-style:none;margin:0 0 14px;padding:0;text-align:left;font-size:13px;line-height:1.55;}',
    '.gl-ntc ul.gl-ntc-rules li{padding:5px 8px;margin:4px 0;border-radius:10px;background:rgba(255,255,255,.05);}',
    '.gl-ntc ul.gl-ntc-rules b{color:#00f0ff;}',
    '.gl-ntc .gl-ntc-items{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:0 0 14px;font-size:12px;color:#d6dcff;}',
    '.gl-ntc .gl-ntc-items span{padding:4px 8px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);}',
    '.gl-ntc button.gl-ntc-btn{appearance:none;border:0;cursor:pointer;font:inherit;font-weight:800;font-size:17px;color:#05030f;',
    'padding:12px 28px;border-radius:999px;background:linear-gradient(90deg,#00f0ff,#ff3df0);',
    'box-shadow:0 0 18px rgba(0,240,255,.6),0 0 30px rgba(255,61,240,.35);margin:4px;transition:transform .12s;}',
    '.gl-ntc button.gl-ntc-btn:active{transform:scale(.95);}',
    '.gl-ntc button.gl-ntc-btn.gl-ntc-ghost{background:rgba(255,255,255,.08);color:#e6ecff;box-shadow:none;border:1px solid rgba(255,255,255,.2);}',
    '.gl-ntc .gl-ntc-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 14px;}',
    '.gl-ntc .gl-ntc-stat{padding:9px 6px;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);}',
    '.gl-ntc .gl-ntc-stat small{display:block;font-size:11px;color:#9aa8e8;margin-bottom:2px;}',
    '.gl-ntc .gl-ntc-stat strong{font-size:18px;color:#fff;}',
    '.gl-ntc .gl-ntc-big{font-size:40px;font-weight:900;margin:2px 0;color:#fff;text-shadow:0 0 14px #00f0ff,0 0 30px #ff3df0;}',
    '.gl-ntc .gl-ntc-coins{font-size:15px;color:#ffe14d;margin-bottom:12px;font-weight:700;}',
    '.gl-ntc .gl-ntc-hint{font-size:11px;color:#7f8bc4;margin-top:8px;}'
  ].join('');

  // ───────────────────────── 프리뷰 ─────────────────────────
  function preview(ctx, w, h, t) {
    if (!ctx) return;
    var s = (typeof t === 'number' && isFinite(t)) ? (t > 1000 ? t / 1000 : t) : 0;
    ctx.save();
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0b0326');
    g.addColorStop(1, '#030212');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    var cols = 16, cs = Math.max(4, Math.min(w, h) / 10);
    var rows = Math.ceil(h / cs) + 1;
    cols = Math.ceil(w / cs) + 1;
    // 그리드
    ctx.strokeStyle = 'rgba(120,90,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var off = (s * 6) % cs;
    for (var x = 0; x <= cols; x++) { ctx.moveTo(x * cs, 0); ctx.lineTo(x * cs, h); }
    for (var y = -1; y <= rows; y++) { ctx.moveTo(0, y * cs + off); ctx.lineTo(w, y * cs + off); }
    ctx.stroke();
    // 영역 블록
    var cx = w * 0.42, cy = h * 0.55;
    var pulse = 0.5 + 0.5 * Math.sin(s * 2);
    ctx.fillStyle = 'rgba(0,240,255,' + (0.22 + pulse * 0.1) + ')';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 10;
    ctx.fillRect(cx - cs * 2, cy - cs * 2, cs * 4, cs * 4);
    ctx.strokeRect(cx - cs * 2, cy - cs * 2, cs * 4, cs * 4);
    var ex = w * 0.78, ey = h * 0.25;
    ctx.fillStyle = 'rgba(255,61,240,0.25)';
    ctx.strokeStyle = '#ff3df0';
    ctx.shadowColor = '#ff3df0';
    ctx.fillRect(ex - cs * 1.5, ey - cs * 1.5, cs * 3, cs * 3);
    ctx.strokeRect(ex - cs * 1.5, ey - cs * 1.5, cs * 3, cs * 3);
    // 루프를 그리는 커서
    var L = cs * 3.2;
    var per = 4;
    var ph = (s % per) / per;
    var pts = [
      [cx + cs * 2, cy - cs], [cx + cs * 2 + L, cy - cs],
      [cx + cs * 2 + L, cy - cs - L], [cx, cy - cs - L], [cx, cy - cs * 2]
    ];
    var seg = ph * (pts.length - 1);
    var si = Math.floor(seg), sf = seg - si;
    ctx.strokeStyle = 'rgba(0,240,255,0.85)';
    ctx.lineWidth = Math.max(2, cs * 0.45);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i <= si && i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    var a = pts[Math.min(si, pts.length - 1)], b = pts[Math.min(si + 1, pts.length - 1)];
    var hx = a[0] + (b[0] - a[0]) * sf, hy = a[1] + (b[1] - a[1]) * sf;
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(3, cs * 0.45), 0, Math.PI * 2);
    ctx.fill();
    // 적 커서
    var ea = s * 1.6;
    ctx.shadowColor = '#ff3df0';
    ctx.fillStyle = '#ff3df0';
    ctx.beginPath();
    ctx.arc(ex + Math.cos(ea) * cs * 2.4, ey + Math.sin(ea) * cs * 2.4, Math.max(3, cs * 0.4), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // 타이틀
    ctx.fillStyle = 'rgba(255,255,255,' + (0.75 + pulse * 0.25) + ')';
    ctx.font = 'bold ' + Math.max(10, Math.round(h * 0.1)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('네온 땅따먹기', w / 2, h - h * 0.06);
    ctx.restore();
  }

  // ───────────────────────── 게임 생성 ─────────────────────────
  function create(root, api) {
    api = api || {};
    var destroyed = false;
    var listeners = [];
    var timeouts = [];
    var rafId = 0;
    var resizeObs = null;

    function on(target, type, fn, opts) {
      if (!target || !target.addEventListener) return;
      target.addEventListener(type, fn, opts);
      listeners.push([target, type, fn, opts]);
    }
    function later(fn, ms) {
      var id = setTimeout(function () {
        var k = timeouts.indexOf(id);
        if (k >= 0) timeouts.splice(k, 1);
        if (!destroyed) fn();
      }, ms);
      timeouts.push(id);
      return id;
    }
    function safeCall(name, arg) {
      try {
        if (api && typeof api[name] === 'function') return api[name](arg);
      } catch (e) { /* 포털 오류 무시 */ }
      return undefined;
    }
    function sfx(name, fallback) {
      try {
        var s = api && api.sfx;
        if (!s) return;
        if (typeof s[name] === 'function') s[name]();
        else if (fallback && typeof s[fallback] === 'function') s[fallback]();
      } catch (e) { /* 무시 */ }
    }

    // ── DOM 구성 ──
    var doc = root && root.ownerDocument ? root.ownerDocument : document;
    var styleEl = doc.createElement('style');
    styleEl.setAttribute('data-gl', GAME_ID);
    styleEl.textContent = CSS;
    (doc.head || doc.documentElement || root).appendChild(styleEl);

    var wrap = doc.createElement('div');
    wrap.className = 'gl-ntc';
    var canvas = doc.createElement('canvas');
    canvas.className = 'gl-ntc-cv';
    canvas.setAttribute('tabindex', '0');
    wrap.appendChild(canvas);

    var startLayer = doc.createElement('div');
    startLayer.className = 'gl-ntc-layer';
    startLayer.innerHTML =
      '<div class="gl-ntc-card">' +
      '<div class="gl-ntc-icon">🎨</div>' +
      '<h2>네온 땅따먹기</h2>' +
      '<p class="gl-ntc-sub">선을 긋고, 감싸고, 네온으로 물들여라!</p>' +
      '<ul class="gl-ntc-rules">' +
      '<li>🕹️ <b>스와이프/드래그</b> 또는 <b>방향키·WASD</b>로 방향 전환</li>' +
      '<li>✏️ 내 영역 밖으로 나가면 <b>꼬리 선</b>이 그려져요</li>' +
      '<li>🏠 영역으로 돌아오면 감싼 땅을 <b>전부 점령!</b></li>' +
      '<li>⚠️ 내 꼬리를 밟거나 적이 꼬리를 끊으면 <b>목숨 -1</b></li>' +
      '<li>✂️ 적의 꼬리를 끊거나 포위하면 <b>적 제거</b></li>' +
      '<li>🎯 목표 점령률 달성 시 스테이지 클리어 · 4스테이지마다 <b>보스</b></li>' +
      '<li>🔥 큰 점령을 연속으로 하면 콤보 → <b>FEVER TIME</b></li>' +
      '</ul>' +
      '<div class="gl-ntc-items"><span>⚡ 스피드</span><span>🛡️ 실드</span><span>❄️ 프리즈</span><span>💣 폭탄</span><span>⭐ 보너스</span></div>' +
      '<button type="button" class="gl-ntc-btn" data-act="start">시작하기</button>' +
      '<div class="gl-ntc-hint">PC: 방향키/WASD · P 또는 Esc 일시정지 · Enter 시작</div>' +
      '</div>';
    wrap.appendChild(startLayer);

    var pauseLayer = doc.createElement('div');
    pauseLayer.className = 'gl-ntc-layer';
    pauseLayer.hidden = true;
    pauseLayer.innerHTML =
      '<div class="gl-ntc-card">' +
      '<div class="gl-ntc-icon">⏸️</div>' +
      '<h2>일시정지</h2>' +
      '<p class="gl-ntc-sub">잠깐 숨 고르기. 적들도 멈춰 있어요.</p>' +
      '<button type="button" class="gl-ntc-btn" data-act="resume">계속하기</button>' +
      '<button type="button" class="gl-ntc-btn gl-ntc-ghost" data-act="restart">처음부터</button>' +
      '</div>';
    wrap.appendChild(pauseLayer);

    var resultLayer = doc.createElement('div');
    resultLayer.className = 'gl-ntc-layer';
    resultLayer.hidden = true;
    resultLayer.innerHTML =
      '<div class="gl-ntc-card">' +
      '<div class="gl-ntc-icon" data-r="icon">🏁</div>' +
      '<h2 data-r="title">게임 종료</h2>' +
      '<div class="gl-ntc-big" data-r="score">0</div>' +
      '<div class="gl-ntc-coins" data-r="coins">🪙 +0 코인</div>' +
      '<div class="gl-ntc-stats">' +
      '<div class="gl-ntc-stat"><small>도달 스테이지</small><strong data-r="stage">1</strong></div>' +
      '<div class="gl-ntc-stat"><small>최대 점령률</small><strong data-r="pct">0%</strong></div>' +
      '<div class="gl-ntc-stat"><small>제거한 적</small><strong data-r="kills">0</strong></div>' +
      '<div class="gl-ntc-stat"><small>최대 콤보</small><strong data-r="combo">0</strong></div>' +
      '<div class="gl-ntc-stat"><small>점령한 칸</small><strong data-r="cells">0</strong></div>' +
      '<div class="gl-ntc-stat"><small>피버 횟수</small><strong data-r="fevers">0</strong></div>' +
      '</div>' +
      '<button type="button" class="gl-ntc-btn" data-act="retry">다시 하기</button>' +
      '</div>';
    wrap.appendChild(resultLayer);

    root.appendChild(wrap);

    function rq(sel) { return resultLayer.querySelector('[data-r="' + sel + '"]'); }

    var ctx = canvas.getContext('2d');
    var terrCanvas = doc.createElement('canvas');
    var tctx = terrCanvas.getContext('2d');
    var dpr = 1, pxScale = 1, terrK = 1;

    // ── 게임 상태 ──
    var own = new Uint8Array(N);
    var trail = new Uint8Array(N);
    var visited = new Uint8Array(N);
    var queue = new Int32Array(N);
    var counts = [0, 0, 0, 0, 0, 0, 0, 0];

    var state = 'intro'; // intro | play | clear | ending | over
    var userPaused = false, hostPaused = false, hiddenPaused = false;
    var played = false;
    var gt = 0;            // 게임 시간
    var rt = 0;            // 렌더 시간 (항상 흐름)
    var lastTs = 0;
    var terrDirty = true;

    var painters = [];
    var player = null;
    var items = [];
    var particles = [];
    var rings = [];
    var floats = [];
    var banner = null;
    var shake = 0;
    var flash = 0, flashColor = '255,255,255';

    var G = null; // 판 단위 기록
    var pointer = { down: false, id: -1, ax: 0, ay: 0, moved: false };

    // 패럴랙스 배경 레이어
    var bgStars = [], bgOrbs = [];
    (function initBg() {
      var i;
      for (i = 0; i < 70; i++) {
        bgStars.push({ x: Math.random() * VW, y: Math.random() * VH, z: rand(0.2, 1), tw: rand(0, 6.28) });
      }
      for (i = 0; i < 9; i++) {
        bgOrbs.push({
          x: Math.random() * VW, y: Math.random() * VH, r: rand(40, 110),
          id: randi(1, 6), sp: rand(0.05, 0.18), ph: rand(0, 6.28)
        });
      }
    })();

    function newRunStats() {
      return {
        score: 0, lives: 3, stage: 1, kills: 0, maxCombo: 0, cellsTaken: 0,
        maxPct: 0, fevers: 0, combo: 0, comboT: 0, feverT: 0,
        speedT: 0, freezeT: 0, shield: false, coinsGiven: false,
        target: 30, bossStage: false, bossDefeated: false, stageT: 0,
        itemT: 4, overT: 0, clearT: 0
      };
    }

    // ── 화면 크기 ──
    function resize() {
      if (destroyed) return;
      var w = wrap.clientWidth || (root && root.clientWidth) || VW;
      var h = wrap.clientHeight || (root && root.clientHeight) || VH;
      if (w < 10 || h < 10) { w = VW; h = VH; }
      var sc = Math.min(w / VW, h / VH);
      var cw = Math.max(1, Math.floor(VW * sc));
      var ch = Math.max(1, Math.floor(VH * sc));
      dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      canvas.style.width = cw + 'px';
      canvas.style.height = ch + 'px';
      canvas.width = Math.max(1, Math.round(cw * dpr));
      canvas.height = Math.max(1, Math.round(ch * dpr));
      pxScale = canvas.width / VW;
      var k = clamp(Math.ceil(pxScale), 1, 3);
      if (k !== terrK || terrCanvas.width !== AW * k) {
        terrK = k;
        terrCanvas.width = AW * k;
        terrCanvas.height = AH * k;
      }
      terrDirty = true;
    }

    // ── 보드 유틸 ──
    function claimSquare(id, cx, cy, r, onlyEmpty) {
      for (var y = cy - r; y <= cy + r; y++) {
        for (var x = cx - r; x <= cx + r; x++) {
          if (!inBounds(x, y)) continue;
          var i = idx(x, y);
          if (onlyEmpty && (own[i] !== 0 || trail[i] !== 0)) continue;
          own[i] = id;
        }
      }
      terrDirty = true;
    }
    function squareFree(cx, cy, r) {
      for (var y = cy - r; y <= cy + r; y++) {
        for (var x = cx - r; x <= cx + r; x++) {
          if (!inBounds(x, y)) return false;
          var i = idx(x, y);
          if (own[i] !== 0 || trail[i] !== 0) return false;
        }
      }
      return true;
    }
    function findSpawn(r, minDist) {
      var px = player ? player.x : -99, py = player ? player.y : -99;
      for (var pass = 0; pass < 3; pass++) {
        var md = pass === 0 ? minDist : (pass === 1 ? Math.floor(minDist / 2) : 0);
        var rr = pass === 2 ? 1 : r;
        for (var k = 0; k < 160; k++) {
          var x = randi(rr + 1, COLS - rr - 2);
          var y = randi(rr + 1, ROWS - rr - 2);
          if (Math.abs(x - px) + Math.abs(y - py) < md) continue;
          if (squareFree(x, y, rr)) return { x: x, y: y, r: rr };
        }
      }
      for (var i = 0; i < N; i++) {
        if (own[i] === 0 && trail[i] === 0) return { x: i % COLS, y: Math.floor(i / COLS), r: 0 };
      }
      return null;
    }
    function recount() {
      for (var k = 0; k < counts.length; k++) counts[k] = 0;
      for (var i = 0; i < N; i++) counts[own[i]]++;
    }
    function pctOf(id) { return counts[id] / N * 100; }
    function painterById(id) {
      for (var i = 0; i < painters.length; i++) if (painters[i].id === id) return painters[i];
      return null;
    }
    function nearestOwnCell(p) {
      var best = -1, bd = 1e9;
      for (var i = 0; i < N; i++) {
        if (own[i] !== p.id) continue;
        var x = i % COLS, y = (i / COLS) | 0;
        var d = Math.abs(x - p.x) + Math.abs(y - p.y);
        if (d < bd) { bd = d; best = i; if (d <= 1) break; }
      }
      return best;
    }
    function clearTrail(p) {
      for (var k = 0; k < p.cells.length; k++) {
        var c = p.cells[k];
        if (trail[c] === p.id) trail[c] = 0;
      }
      p.cells.length = 0;
    }

    // ── 페인터 생성 ──
    function makePainter(id, x, y, opts) {
      opts = opts || {};
      return {
        id: id, isPlayer: id === PLAYER_ID, boss: !!opts.boss,
        x: x, y: y, dir: opts.dir != null ? opts.dir : 3, qdir: -1, prog: 0, blocked: false,
        alive: true, cells: [], respawn: 0, invuln: opts.invuln || 0,
        hp: opts.hp || 1, maxHp: opts.hp || 1,
        type: opts.type || 'wander', plan: [], mode: 'home', idle: randi(0, 3),
        baseSpeed: opts.speed || 6, maxTrail: opts.maxTrail || 14, loop: opts.loop || 5,
        huntRange: opts.huntRange || 0, cautious: !!opts.cautious,
        skillT: opts.skillT || 0, warnT: 0, hist: [], spin: 0, hitFx: 0
      };
    }

    function setupStage(stage) {
      own.fill(0);
      trail.fill(0);
      items.length = 0;
      painters.length = 0;
      G.stage = stage;
      G.stageT = 0;
      G.itemT = 3;
      G.bossStage = stage % 4 === 0;
      G.bossDefeated = false;
      G.target = Math.min(26 + stage * 4, 62);
      G.freezeT = 0;

      var px = 20, py = 44;
      player = makePainter(PLAYER_ID, px, py, { dir: 3, invuln: 1.5, speed: 7.2 });
      claimSquare(PLAYER_ID, px, py, 2, false);
      painters.push(player);

      var slots = [[8, 10], [31, 10], [7, 26], [32, 26], [20, 22]];
      var nEnemy = Math.min(1 + Math.floor(stage / 2), 5);
      if (G.bossStage) nEnemy = Math.max(1, nEnemy - 2);
      var spdBase = Math.min(4.6 + stage * 0.3, 7.6);
      var types = ['wander', 'greedy', 'hunter'];
      for (var e = 0; e < nEnemy; e++) {
        var s = slots[e];
        var type = types[(e + stage) % (stage < 3 ? 2 : 3)];
        var en = makePainter(2 + e, s[0], s[1], {
          dir: randi(0, 3), type: type, speed: spdBase + rand(-0.3, 0.3),
          maxTrail: type === 'greedy' ? 18 + stage : 10 + stage,
          loop: type === 'greedy' ? 6 + Math.min(stage, 6) : 4 + Math.min(stage, 4),
          huntRange: type === 'hunter' ? 8 + stage : 0,
          cautious: type !== 'hunter'
        });
        claimSquare(en.id, s[0], s[1], 2, false);
        painters.push(en);
      }
      if (G.bossStage) {
        var tier = stage / 4;
        var boss = makePainter(BOSS_ID, 20, 11, {
          boss: true, hp: 2 + tier, dir: 1, type: 'hunter',
          speed: Math.min(5.8 + tier * 0.5, 8.2), maxTrail: 22 + tier * 4, loop: 8,
          huntRange: 14 + tier * 2, skillT: 6
        });
        claimSquare(BOSS_ID, 20, 11, 3, false);
        painters.push(boss);
        showBanner('⚠️ BOSS STAGE', '보스 크림슨을 쓰러뜨리고 ' + G.target + '% 점령!', 2.6);
      } else {
        showBanner('STAGE ' + stage, '목표 점령률 ' + G.target + '%', 2.0);
      }
      recount();
      terrDirty = true;
    }

    function resetGame() {
      G = newRunStats();
      particles.length = 0;
      rings.length = 0;
      floats.length = 0;
      shake = 0;
      flash = 0;
      setupStage(1);
    }

    // ── 연출 ──
    function burst(x, y, color, n, spd, size) {
      for (var i = 0; i < n; i++) {
        if (particles.length >= MAX_PARTICLES) particles.shift();
        var a = Math.random() * Math.PI * 2;
        var v = rand(0.3, 1) * (spd || 160);
        particles.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: rand(0.4, 0.9), max: 0.9, color: color, size: rand(1.5, size || 4)
        });
      }
    }
    function ring(x, y, color, maxR, w, life) {
      rings.push({ x: x, y: y, r: 4, maxR: maxR || 80, color: color, w: w || 4, life: life || 0.6, max: life || 0.6 });
      if (rings.length > 40) rings.shift();
    }
    function floatText(x, y, text, color, size) {
      floats.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 18, life: 1.1, max: 1.1 });
      if (floats.length > 30) floats.shift();
    }
    function showBanner(text, sub, life) {
      banner = { text: text, sub: sub || '', life: life || 2, max: life || 2 };
    }
    function addShake(v) { shake = Math.min(14, shake + v); }

    // ── 점수 / 콤보 ──
    function multiplier() {
      var m = 1 + Math.max(0, G.combo - 1) * 0.2;
      m = Math.min(m, 3);
      if (G.feverT > 0) m *= 2.5;
      return m;
    }
    function addScore(base, x, y, color) {
      var pts = Math.round(base * multiplier());
      G.score += pts;
      if (x != null) floatText(x, y, '+' + fmt(pts), color || '#fff', pts >= 1000 ? 24 : 18);
      return pts;
    }
    function bumpCombo(x, y) {
      G.combo++;
      G.comboT = 6;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      if (G.combo >= 2) {
        floatText(x, y - 22, G.combo + ' COMBO!', '#ffe14d', 20);
        sfx('combo', 'score');
      }
      if (G.feverT <= 0 && G.combo >= 5 && G.combo % 5 === 0) startFever();
    }
    function startFever() {
      G.feverT = 8;
      G.fevers++;
      flash = 0.6;
      flashColor = '255,120,40';
      addShake(6);
      showBanner('🔥 FEVER TIME', '점수 ×2.5 · 스피드 업!', 1.8);
      sfx('fever', 'combo');
      if (player) {
        ring(cellCX(player.x), cellCY(player.y), 'rgba(255,140,40,1)', 260, 8, 0.9);
        burst(cellCX(player.x), cellCY(player.y), '#ff9a1f', 50, 260, 5);
      }
    }

    // ── 점령 (flood fill) ──
    function capture(p) {
      var trailCount = p.cells.length;
      var sx = 0, sy = 0, k, i;
      for (k = 0; k < p.cells.length; k++) {
        var c = p.cells[k];
        own[c] = p.id;
        if (trail[c] === p.id) trail[c] = 0;
        sx += c % COLS; sy += (c / COLS) | 0;
      }
      p.cells.length = 0;

      visited.fill(0);
      var qh = 0, qt = 0;
      function seed(j) {
        if (!visited[j] && own[j] !== p.id) { visited[j] = 1; queue[qt++] = j; }
      }
      for (var x = 0; x < COLS; x++) { seed(idx(x, 0)); seed(idx(x, ROWS - 1)); }
      for (var y = 0; y < ROWS; y++) { seed(idx(0, y)); seed(idx(COLS - 1, y)); }
      while (qh < qt) {
        var cur = queue[qh++];
        var cx = cur % COLS, cy = (cur / COLS) | 0;
        if (cx > 0) seed(cur - 1);
        if (cx < COLS - 1) seed(cur + 1);
        if (cy > 0) seed(cur - COLS);
        if (cy < ROWS - 1) seed(cur + COLS);
      }
      var gained = trailCount, stolen = 0;
      var victims = {};
      for (i = 0; i < N; i++) {
        if (visited[i] || own[i] === p.id) continue;
        if (own[i] !== 0) stolen++;
        own[i] = p.id;
        visited[i] = 2;
        gained++;
        sx += i % COLS; sy += (i / COLS) | 0;
        if (trail[i] && trail[i] !== p.id) victims[trail[i]] = true;
      }
      // 포위된 머리
      for (k = 0; k < painters.length; k++) {
        var q = painters[k];
        if (q === p || !q.alive) continue;
        var qi = idx(q.x, q.y);
        if (visited[qi] === 2) victims[q.id] = true;
      }
      terrDirty = true;
      recount();

      var mx = cellCX(gained > 0 ? sx / Math.max(1, gained) : p.x);
      var my = cellCY(gained > 0 ? sy / Math.max(1, gained) : p.y);

      if (p.isPlayer) {
        G.cellsTaken += gained;
        if (gained >= 10) bumpCombo(cellCX(p.x), cellCY(p.y));
        var pts = addScore(gained * 10 + stolen * 5, mx, my, '#7df9ff');
        var big = gained >= 40;
        burst(mx, my, '#00f0ff', Math.min(70, 10 + gained), big ? 280 : 170, big ? 6 : 4);
        ring(mx, my, 'rgba(0,240,255,1)', Math.min(240, 40 + gained * 1.5), big ? 7 : 4, 0.7);
        addShake(Math.min(9, 1 + gained / 18));
        if (big) { flash = 0.25; flashColor = '0,240,255'; }
        sfx('score', 'tap');
        if (pts >= 2000) floatText(mx, my - 26, '대박 점령!', '#ff3df0', 22);
      } else {
        burst(mx, my, hex(p.id), Math.min(30, 6 + gained / 2), 120, 3);
        if (stolen > 0 && counts[PLAYER_ID] > 0) ring(mx, my, rgba(p.id, 1), 60 + gained, 3, 0.5);
      }
      for (var vid in victims) {
        if (!Object.prototype.hasOwnProperty.call(victims, vid)) continue;
        var v = painterById(+vid);
        if (v && v.alive) killPainter(v, p, 'enclosed');
      }
      checkTerritoryLoss();
    }

    function checkTerritoryLoss() {
      for (var k = 0; k < painters.length; k++) {
        var q = painters[k];
        if (!q.alive) continue;
        if (counts[q.id] === 0) killPainter(q, null, 'wiped');
      }
    }

    // ── 사망 처리 ──
    function killPainter(v, by, reason) {
      if (!v.alive) return;
      if (v.isPlayer) { hitPlayer(reason, by); return; }
      var hx = cellCX(v.x), hy = cellCY(v.y);
      clearTrail(v);
      burst(hx, hy, hex(v.id), v.boss ? 60 : 34, v.boss ? 300 : 220, 5);
      ring(hx, hy, rgba(v.id, 1), v.boss ? 160 : 90, 5, 0.6);
      sfx('hit', 'tap');
      var byPlayer = by && by.isPlayer;
      if (v.boss) {
        v.hp--;
        addShake(8);
        if (v.hp > 0) {
          if (byPlayer) addScore(500, hx, hy - 10, '#ff7a90');
          floatText(hx, hy - 30, '보스 HP ' + v.hp, '#ff3355', 20);
          var home = nearestOwnCell(v);
          if (home < 0) {
            var sp = findSpawn(2, 12);
            if (sp) { claimSquare(v.id, sp.x, sp.y, sp.r, true); v.x = sp.x; v.y = sp.y; }
          } else { v.x = home % COLS; v.y = (home / COLS) | 0; }
          v.invuln = 1.8; v.prog = 0; v.plan.length = 0; v.mode = 'home'; v.hitFx = 0.6;
          recount();
          return;
        }
        v.alive = false;
        G.bossDefeated = true;
        G.kills++;
        wipeTerritory(v.id);
        addScore(2000, hx, hy - 10, '#ffe14d');
        flash = 0.5; flashColor = '255,51,85';
        addShake(14);
        ring(hx, hy, 'rgba(255,225,77,1)', 300, 9, 1.1);
        burst(hx, hy, '#ffe14d', 80, 360, 6);
        showBanner('👑 보스 격파!', '남은 목표: ' + G.target + '% 점령', 2.0);
        sfx('fever', 'score');
        return;
      }
      v.alive = false;
      v.respawn = Math.max(2.2, 5 - G.stage * 0.25);
      wipeTerritory(v.id);
      addShake(4);
      if (byPlayer) {
        G.kills++;
        addScore(reason === 'enclosed' ? 400 : 250, hx, hy - 10, hex(v.id));
        floatText(hx, hy - 34, reason === 'enclosed' ? '포위 성공!' : '꼬리 컷!', '#ffffff', 18);
        bumpCombo(hx, hy);
      }
    }
    function wipeTerritory(id) {
      for (var i = 0; i < N; i++) if (own[i] === id) own[i] = 0;
      terrDirty = true;
      recount();
    }

    function hitPlayer(reason, by) {
      var p = player;
      if (!p || !p.alive) return;
      var hx = cellCX(p.x), hy = cellCY(p.y);
      if (p.invuln > 0 && reason !== 'wiped') {
        if (reason !== 'self') clearTrail(p);
        return;
      }
      if (G.shield && reason !== 'wiped') {
        G.shield = false;
        clearTrail(p);
        p.invuln = 1.4;
        ring(hx, hy, 'rgba(125,249,255,1)', 110, 6, 0.6);
        burst(hx, hy, '#7df9ff', 30, 200, 4);
        floatText(hx, hy - 20, '실드 방어!', '#7df9ff', 20);
        addShake(5);
        sfx('hit', 'tap');
        if (own[idx(p.x, p.y)] !== PLAYER_ID) respawnPlayerAtHome();
        return;
      }
      clearTrail(p);
      p.alive = false;
      p.respawn = 1.1;
      G.lives--;
      G.combo = 0; G.comboT = 0;
      burst(hx, hy, '#00f0ff', 60, 300, 6);
      burst(hx, hy, '#ffffff', 20, 180, 3);
      ring(hx, hy, 'rgba(255,80,120,1)', 150, 7, 0.8);
      flash = 0.45; flashColor = '255,40,90';
      addShake(12);
      sfx('hit', 'tap');
      var msg = reason === 'self' ? '내 꼬리를 밟았어요!' :
        reason === 'enclosed' ? '포위당했어요!' :
        reason === 'wiped' ? '영역을 모두 잃었어요!' :
        reason === 'boss' ? '보스에게 당했어요!' : '꼬리가 끊겼어요!';
      floatText(hx, hy - 24, msg, '#ff6b8f', 18);
      if (G.lives <= 0) {
        state = 'ending';
        G.overT = 1.6;
        sfx('over', 'hit');
      }
    }

    function respawnPlayerAtHome() {
      var p = player;
      var home = nearestOwnCell(p);
      if (home < 0 || counts[PLAYER_ID] === 0) {
        var sp = findSpawn(2, 8);
        if (sp) {
          claimSquare(PLAYER_ID, sp.x, sp.y, Math.max(1, sp.r), true);
          p.x = sp.x; p.y = sp.y;
        }
        recount();
      } else {
        p.x = home % COLS; p.y = (home / COLS) | 0;
      }
      p.prog = 0; p.blocked = false; p.qdir = -1; p.hist.length = 0;
    }

    function respawnPlayer() {
      var p = player;
      p.alive = true;
      p.invuln = 2.2;
      respawnPlayerAtHome();
      ring(cellCX(p.x), cellCY(p.y), 'rgba(0,240,255,1)', 90, 4, 0.7);
      burst(cellCX(p.x), cellCY(p.y), '#00f0ff', 20, 120, 3);
    }

    function respawnEnemy(e) {
      var sp = findSpawn(2, 12);
      if (!sp) { e.respawn = 1.5; return; }
      claimSquare(e.id, sp.x, sp.y, Math.max(1, sp.r), true);
      e.x = sp.x; e.y = sp.y; e.alive = true; e.prog = 0; e.blocked = false;
      e.invuln = 1.0; e.plan.length = 0; e.mode = 'home'; e.idle = randi(1, 4);
      e.dir = randi(0, 3); e.hist.length = 0;
      recount();
      ring(cellCX(e.x), cellCY(e.y), rgba(e.id, 1), 70, 3, 0.6);
    }

    // ── 아이템 ──
    function spawnItem() {
      if (items.length >= 3) return;
      for (var k = 0; k < 60; k++) {
        var x = randi(2, COLS - 3), y = randi(2, ROWS - 3);
        var i = idx(x, y);
        if (own[i] === PLAYER_ID || trail[i]) continue;
        if (player && Math.abs(x - player.x) + Math.abs(y - player.y) < 5) continue;
        var dup = false;
        for (var j = 0; j < items.length; j++) if (items[j].x === x && items[j].y === y) dup = true;
        if (dup) continue;
        var type = weightedPick(ITEM_KEYS, ITEM_WEIGHTS);
        if (type === 'shield' && G.shield) type = 'star';
        items.push({ x: x, y: y, type: type, life: 13, ph: Math.random() * 6.28 });
        return;
      }
    }
    function checkItems(p) {
      for (var k = items.length - 1; k >= 0; k--) {
        var it = items[k];
        if (Math.abs(it.x - p.x) <= 1 && Math.abs(it.y - p.y) <= 1) {
          items.splice(k, 1);
          applyItem(it);
        }
      }
    }
    function applyItem(it) {
      var info = ITEM_TYPES[it.type];
      var x = cellCX(it.x), y = cellCY(it.y);
      ring(x, y, info.color, 70, 4, 0.5);
      burst(x, y, info.color, 22, 160, 4);
      floatText(x, y - 18, info.icon + ' ' + info.name, info.color, 18);
      sfx('tap');
      if (it.type === 'speed') {
        G.speedT = 6;
      } else if (it.type === 'shield') {
        G.shield = true;
      } else if (it.type === 'freeze') {
        G.freezeT = 4.5;
        flash = 0.3; flashColor = '150,210,255';
      } else if (it.type === 'bomb') {
        paintBomb(player.x, player.y, 7);
      } else if (it.type === 'star') {
        addScore(500, x, y - 36, '#fff27a');
        bumpCombo(x, y);
      }
    }
    function paintBomb(bx, by, r) {
      var wiped = 0, hitIds = {};
      for (var y = by - r; y <= by + r; y++) {
        for (var x = bx - r; x <= bx + r; x++) {
          if (!inBounds(x, y)) continue;
          if ((x - bx) * (x - bx) + (y - by) * (y - by) > r * r) continue;
          var i = idx(x, y);
          if (own[i] > 1) { own[i] = 0; wiped++; }
          if (trail[i] > 1) hitIds[trail[i]] = true;
        }
      }
      for (var k = 0; k < painters.length; k++) {
        var q = painters[k];
        if (q.isPlayer || !q.alive) continue;
        var d2 = (q.x - bx) * (q.x - bx) + (q.y - by) * (q.y - by);
        if (d2 <= r * r && !q.boss) hitIds[q.id] = true;
        if (q.boss && d2 <= r * r) hitIds[q.id] = true;
      }
      var cx = cellCX(bx), cy = cellCY(by);
      ring(cx, cy, 'rgba(255,93,143,1)', r * CELL * 1.3, 10, 0.8);
      ring(cx, cy, 'rgba(255,225,77,1)', r * CELL, 5, 0.6);
      burst(cx, cy, '#ff5d8f', 70, 340, 6);
      flash = 0.4; flashColor = '255,93,143';
      addShake(11);
      sfx('hit', 'tap');
      terrDirty = true;
      recount();
      if (wiped > 0) addScore(wiped * 6, cx, cy - 40, '#ff9ab8');
      for (var id in hitIds) {
        if (!Object.prototype.hasOwnProperty.call(hitIds, id)) continue;
        var v = painterById(+id);
        if (v && v.alive && !(v.boss && v.invuln > 0)) killPainter(v, player, 'bomb');
      }
      checkTerritoryLoss();
    }

    // ── 보스 스킬: 잉크 폭발 ──
    function bossSkill(b, dt) {
      if (b.warnT > 0) {
        b.warnT -= dt;
        if (b.warnT <= 0) {
          var r = 3 + Math.min(2, Math.floor(G.stage / 8));
          var took = 0;
          for (var y = b.y - r; y <= b.y + r; y++) {
            for (var x = b.x - r; x <= b.x + r; x++) {
              if (!inBounds(x, y)) continue;
              if (Math.abs(x - b.x) + Math.abs(y - b.y) > r) continue;
              var i = idx(x, y);
              if (trail[i]) continue;
              if (player && player.alive && player.x === x && player.y === y) continue;
              if (own[i] !== b.id) { own[i] = b.id; took++; }
            }
          }
          var cx = cellCX(b.x), cy = cellCY(b.y);
          ring(cx, cy, 'rgba(255,51,85,1)', r * CELL * 1.6, 7, 0.7);
          burst(cx, cy, '#ff3355', 40, 240, 5);
          addShake(6);
          sfx('hit', 'tap');
          if (took) { terrDirty = true; recount(); checkTerritoryLoss(); }
          b.skillT = Math.max(5, 9.5 - G.stage * 0.2);
        }
        return;
      }
      b.skillT -= dt;
      if (b.skillT <= 0) {
        b.warnT = 1.2;
        floatText(cellCX(b.x), cellCY(b.y) - 30, '잉크 폭발 준비!', '#ff3355', 16);
      }
    }

    // ── AI ──
    function dirOk(p, d, allowReverse) {
      if (!allowReverse && d === (p.dir + 2) % 4) return false;
      var nx = p.x + DX[d], ny = p.y + DY[d];
      if (!inBounds(nx, ny)) return false;
      if (trail[idx(nx, ny)] === p.id) return false;
      return true;
    }
    function safeDirs(p) {
      var out = [];
      for (var d = 0; d < 4; d++) if (dirOk(p, d, false)) out.push(d);
      return out;
    }
    function greedyDir(p, opts, tx, ty, noise) {
      var best = -1, bd = 1e9;
      for (var k = 0; k < opts.length; k++) {
        var d = opts[k];
        var nx = p.x + DX[d], ny = p.y + DY[d];
        var dist = Math.abs(nx - tx) + Math.abs(ny - ty) + Math.random() * (noise || 0.3);
        // 막다른 길 회피: 다음 칸 주변 여유 공간 가산
        var free = 0;
        for (var e = 0; e < 4; e++) {
          var ex = nx + DX[e], ey = ny + DY[e];
          if (inBounds(ex, ey) && trail[idx(ex, ey)] !== p.id) free++;
        }
        dist += (4 - free) * 0.6;
        if (dist < bd) { bd = dist; best = d; }
      }
      return best;
    }
    function makePlan(p) {
      var d = randi(0, 3);
      // 가장자리 쪽이면 안쪽으로
      if (p.x < 5) d = 0; else if (p.x > COLS - 6) d = 2;
      else if (p.y < 5) d = 1; else if (p.y > ROWS - 6) d = 3;
      var a = randi(2, p.loop), b = randi(2, p.loop);
      var s = Math.random() < 0.5 ? 1 : 3;
      p.plan = [
        { dir: d, n: a + 1 },
        { dir: (d + s) % 4, n: b },
        { dir: (d + 2) % 4, n: a + 2 }
      ];
      p.mode = 'plan';
    }
    function nearestPlayerTrail(p) {
      if (!player || !player.alive || player.cells.length === 0) return -1;
      var best = -1, bd = p.huntRange + 1;
      for (var k = 0; k < player.cells.length; k++) {
        var c = player.cells[k];
        var d = Math.abs(c % COLS - p.x) + Math.abs(((c / COLS) | 0) - p.y);
        if (d < bd) { bd = d; best = c; }
      }
      return best;
    }
    function playerThreat(p) {
      if (!player || !player.alive || p.cells.length === 0) return false;
      for (var k = p.cells.length - 1; k >= 0; k -= 2) {
        var c = p.cells[k];
        if (Math.abs(c % COLS - player.x) + Math.abs(((c / COLS) | 0) - player.y) <= 3) return true;
      }
      return false;
    }
    function aiChoose(p) {
      var opts = safeDirs(p);
      if (opts.length === 0) {
        for (var d0 = 0; d0 < 4; d0++) if (dirOk(p, d0, true)) return d0;
        return -1;
      }
      var i = idx(p.x, p.y);
      var inHome = own[i] === p.id;
      if (inHome && p.cells.length === 0) {
        if (p.mode === 'return') { p.mode = 'home'; p.plan.length = 0; p.idle = randi(0, 3); }
        if (p.mode === 'home') {
          if (p.idle > 0) {
            p.idle--;
            var homeOpts = [];
            for (var h = 0; h < opts.length; h++) {
              var hd = opts[h];
              if (own[idx(p.x + DX[hd], p.y + DY[hd])] === p.id) homeOpts.push(hd);
            }
            var pool = homeOpts.length ? homeOpts : opts;
            if (pool.indexOf(p.dir) >= 0 && Math.random() < 0.6) return p.dir;
            return pool[randi(0, pool.length - 1)];
          }
          makePlan(p);
        }
      }
      // 사냥
      if ((p.type === 'hunter' || p.boss) && p.cells.length < p.maxTrail) {
        var tgt = nearestPlayerTrail(p);
        if (tgt >= 0) {
          p.mode = 'hunt';
          return greedyDir(p, opts, tgt % COLS, (tgt / COLS) | 0, 0.2);
        } else if (p.mode === 'hunt') {
          p.mode = p.cells.length ? 'return' : 'home';
        }
      }
      // 위험 판단
      if (p.cells.length > 0) {
        if (p.cells.length >= p.maxTrail) p.mode = 'return';
        else if (p.cautious && playerThreat(p)) p.mode = 'return';
      }
      if (p.mode === 'plan' && p.plan.length) {
        var leg = p.plan[0];
        leg.n--;
        if (leg.n <= 0) p.plan.shift();
        if (opts.indexOf(leg.dir) >= 0) return leg.dir;
        p.plan.length = 0;
        p.mode = p.cells.length ? 'return' : 'home';
      }
      if (p.mode === 'plan' && !p.plan.length) p.mode = p.cells.length ? 'return' : 'home';
      if (p.mode === 'return' || p.cells.length > 0) {
        p.mode = 'return';
        var home = nearestOwnCell(p);
        if (home >= 0) return greedyDir(p, opts, home % COLS, (home / COLS) | 0, 0.25);
      }
      if (opts.indexOf(p.dir) >= 0 && Math.random() < 0.7) return p.dir;
      return opts[randi(0, opts.length - 1)];
    }

    // ── 이동 / 셀 진입 ──
    function speedOf(p) {
      if (p.isPlayer) {
        var s = p.baseSpeed + Math.min(G.stage, 10) * 0.08;
        if (G.speedT > 0) s *= 1.45;
        if (G.feverT > 0) s *= 1.15;
        return s;
      }
      return p.baseSpeed;
    }
    function playerNextDir(p) {
      var d = p.dir;
      if (p.qdir >= 0) {
        var rev = p.qdir === (p.dir + 2) % 4;
        var revOk = !rev || p.cells.length === 0;
        if (revOk) d = p.qdir;
        p.qdir = -1;
      }
      var nx = p.x + DX[d], ny = p.y + DY[d];
      if (!inBounds(nx, ny)) {
        p.dir = d;
        return false;
      }
      p.dir = d;
      return true;
    }
    function chooseNext(p) {
      if (p.isPlayer) {
        p.blocked = !playerNextDir(p);
        return;
      }
      var d = aiChoose(p);
      if (d < 0) { p.blocked = true; return; }
      p.dir = d;
      p.blocked = !inBounds(p.x + DX[d], p.y + DY[d]);
    }
    function arrive(p) {
      p.x += DX[p.dir];
      p.y += DY[p.dir];
      var i = idx(p.x, p.y);
      if (p.isPlayer) checkItems(p);
      var t = trail[i];
      if (t !== 0) {
        if (t === p.id) {
          if (p.isPlayer && p.invuln > 0) return;
          killPainter(p, null, 'self');
          return;
        }
        var other = painterById(t);
        if (other && other.alive) {
          killPainter(other, p, other.isPlayer ? (p.boss ? 'boss' : 'cut') : 'cut');
        }
        if (trail[i] !== 0 && trail[i] !== p.id) {
          // 상대가 살아남은 경우(무적) 꼬리 정리
          trail[i] = 0;
        }
      }
      if (!p.alive) return;
      if (own[i] === p.id) {
        if (p.cells.length > 0) capture(p);
      } else {
        trail[i] = p.id;
        p.cells.push(i);
      }
      if (p.alive) headOn(p);
    }
    function headOn(p) {
      for (var k = 0; k < painters.length; k++) {
        var q = painters[k];
        if (q === p || !q.alive || !p.alive) continue;
        if (q.x !== p.x || q.y !== p.y) continue;
        if (!p.isPlayer && !q.isPlayer) continue;
        var pl = p.isPlayer ? p : q;
        var en = p.isPlayer ? q : p;
        var plSafe = own[idx(pl.x, pl.y)] === PLAYER_ID && pl.cells.length === 0;
        var enSafe = own[idx(en.x, en.y)] === en.id && en.cells.length === 0;
        if (plSafe && !enSafe) killPainter(en, pl, 'cut');
        else if (enSafe && !plSafe) killPainter(pl, en, en.boss ? 'boss' : 'cut');
        else if (!plSafe && !enSafe) {
          if (en.invuln <= 0) killPainter(en, pl, 'cut');
          killPainter(pl, en, en.boss ? 'boss' : 'cut');
        }
      }
    }
    function updatePainter(p, dt) {
      if (p.invuln > 0) p.invuln -= dt;
      if (p.hitFx > 0) p.hitFx -= dt;
      if (!p.alive) {
        p.respawn -= dt;
        if (p.respawn <= 0) {
          if (p.isPlayer) { if (state === 'play') respawnPlayer(); }
          else if (!p.boss) respawnEnemy(p);
        }
        return;
      }
      if (!p.isPlayer && G.freezeT > 0) return;
      if (p.boss) bossSkill(p, dt);
      if (p.boss && p.warnT > 0) return; // 시전 중 정지
      if (p.blocked) {
        chooseNext(p);
        if (p.blocked) { p.prog = 0; return; }
      }
      p.prog += speedOf(p) * dt;
      var guard = 0;
      while (p.prog >= 1 && p.alive && guard++ < 4) {
        p.prog -= 1;
        arrive(p);
        if (!p.alive || state !== 'play') break;
        chooseNext(p);
        if (p.blocked) { p.prog = 0; break; }
      }
    }

    // ── 메인 업데이트 ──
    function update(dt) {
      gt += dt;
      if (state === 'play') {
        G.stageT += dt;
        if (G.comboT > 0 && G.feverT <= 0) {
          G.comboT -= dt;
          if (G.comboT <= 0) G.combo = 0;
        }
        if (G.feverT > 0) {
          G.feverT -= dt;
          if (player && player.alive && Math.random() < 0.6) {
            burst(cellCX(player.x), cellCY(player.y), Math.random() < 0.5 ? '#ff9a1f' : '#ffe14d', 1, 60, 3);
          }
          if (G.feverT <= 0) { G.combo = 0; G.comboT = 0; }
        }
        if (G.speedT > 0) G.speedT -= dt;
        if (G.freezeT > 0) G.freezeT -= dt;
        G.itemT -= dt;
        if (G.itemT <= 0) { spawnItem(); G.itemT = rand(5.5, 8.5); }
        for (var k = items.length - 1; k >= 0; k--) {
          items[k].life -= dt;
          if (items[k].life <= 0) items.splice(k, 1);
        }
        for (var p = 0; p < painters.length; p++) {
          updatePainter(painters[p], dt);
          if (state !== 'play') break;
        }
        var pct = pctOf(PLAYER_ID);
        if (pct > G.maxPct) G.maxPct = pct;
        if (state === 'play' && player.alive && pct >= G.target && (!G.bossStage || G.bossDefeated)) {
          stageClear();
        }
      } else if (state === 'clear') {
        G.clearT -= dt;
        if (Math.random() < 0.5) {
          burst(rand(40, VW - 40), rand(AY + 40, AY + AH - 40), hex(randi(1, 6)), 6, 200, 4);
        }
        if (G.clearT <= 0) {
          state = 'play';
          setupStage(G.stage + 1);
        }
      } else if (state === 'ending') {
        G.overT -= dt;
        if (G.overT <= 0) gameOver();
      }
      updateFx(dt);
    }

    function stageClear() {
      state = 'clear';
      G.clearT = 2.4;
      var timeBonus = Math.max(0, Math.round((90 - G.stageT) * 20));
      var bonus = 500 * G.stage + timeBonus;
      G.score += bonus;
      var extra = '';
      if (G.stage % 3 === 0 && G.lives < 5) { G.lives++; extra = ' · ❤️ +1'; }
      clearTrail(player);
      showBanner('STAGE CLEAR!', '보너스 +' + fmt(bonus) + extra, 2.3);
      flash = 0.4; flashColor = '0,240,255';
      addShake(6);
      ring(VW / 2, AY + AH / 2, 'rgba(0,240,255,1)', 420, 10, 1.2);
      ring(VW / 2, AY + AH / 2, 'rgba(255,61,240,1)', 300, 6, 1.0);
      sfx('clear', 'score');
    }

    function gameOver() {
      state = 'over';
      var coins = Math.floor(G.score / 600) + (G.stage - 1) * 3 + G.kills;
      coins = clamp(coins, 0, COIN_CAP);
      if (!G.coinsGiven) {
        G.coinsGiven = true;
        if (coins > 0) safeCall('addCoins', coins);
        safeCall('setBest', Math.floor(G.score));
      }
      var setT = function (k, v) { var el = rq(k); if (el) el.textContent = v; };
      setT('icon', G.stage >= 4 ? '🏆' : '🎨');
      setT('title', G.stage >= 4 ? '네온 정복자!' : '게임 종료');
      setT('score', fmt(G.score));
      setT('coins', '🪙 +' + coins + ' 코인');
      setT('stage', String(G.stage));
      setT('pct', G.maxPct.toFixed(1) + '%');
      setT('kills', String(G.kills));
      setT('combo', String(G.maxCombo));
      setT('cells', fmt(G.cellsTaken));
      setT('fevers', String(G.fevers));
      resultLayer.hidden = false;
    }

    function updateFx(dt) {
      var k;
      for (k = particles.length - 1; k >= 0; k--) {
        var pa = particles[k];
        pa.life -= dt;
        if (pa.life <= 0) { particles.splice(k, 1); continue; }
        pa.x += pa.vx * dt; pa.y += pa.vy * dt;
        pa.vx *= 0.92; pa.vy *= 0.92;
      }
      for (k = rings.length - 1; k >= 0; k--) {
        var r = rings[k];
        r.life -= dt;
        if (r.life <= 0) { rings.splice(k, 1); continue; }
        r.r += (r.maxR - r.r) * Math.min(1, dt * 7);
      }
      for (k = floats.length - 1; k >= 0; k--) {
        var f = floats[k];
        f.life -= dt;
        if (f.life <= 0) { floats.splice(k, 1); continue; }
        f.y -= 34 * dt;
      }
      if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }
      shake *= Math.pow(0.02, dt);
      if (shake < 0.05) shake = 0;
      if (flash > 0) flash = Math.max(0, flash - dt * 1.6);
    }

    // ── 렌더링 ──
    function renderTerritory() {
      terrDirty = false;
      var c = tctx;
      if (!c) return;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, terrCanvas.width, terrCanvas.height);
      c.setTransform(terrK, 0, 0, terrK, 0, 0);
      // 중립 그리드
      c.fillStyle = 'rgba(10,6,34,0.55)';
      c.fillRect(0, 0, AW, AH);
      c.strokeStyle = 'rgba(110,90,255,0.10)';
      c.lineWidth = 1 / terrK;
      c.beginPath();
      var x, y;
      for (x = 0; x <= COLS; x++) { c.moveTo(x * CELL, 0); c.lineTo(x * CELL, AH); }
      for (y = 0; y <= ROWS; y++) { c.moveTo(0, y * CELL); c.lineTo(AW, y * CELL); }
      c.stroke();
      for (var id = 1; id <= 7; id++) {
        if (!counts[id]) continue;
        c.fillStyle = rgba(id, id === PLAYER_ID ? 0.34 : 0.28);
        c.beginPath();
        for (y = 0; y < ROWS; y++) {
          var runStart = -1;
          for (x = 0; x <= COLS; x++) {
            var is = x < COLS && own[idx(x, y)] === id;
            if (is && runStart < 0) runStart = x;
            if (!is && runStart >= 0) {
              c.rect(runStart * CELL, y * CELL, (x - runStart) * CELL, CELL);
              runStart = -1;
            }
          }
        }
        c.fill();
        // 내부 점 패턴
        c.fillStyle = rgba(id, 0.22);
        c.beginPath();
        for (y = 0; y < ROWS; y += 2) {
          for (x = (y / 2) % 2; x < COLS; x += 2) {
            if (own[idx(x, y)] === id) c.rect(x * CELL + 5, y * CELL + 5, 2, 2);
          }
        }
        c.fill();
        // 경계선
        c.strokeStyle = rgba(id, 0.95);
        c.lineWidth = 1.6;
        c.beginPath();
        for (y = 0; y < ROWS; y++) {
          for (x = 0; x < COLS; x++) {
            if (own[idx(x, y)] !== id) continue;
            var x0 = x * CELL, y0 = y * CELL;
            if (y === 0 || own[idx(x, y - 1)] !== id) { c.moveTo(x0, y0); c.lineTo(x0 + CELL, y0); }
            if (y === ROWS - 1 || own[idx(x, y + 1)] !== id) { c.moveTo(x0, y0 + CELL); c.lineTo(x0 + CELL, y0 + CELL); }
            if (x === 0 || own[idx(x - 1, y)] !== id) { c.moveTo(x0, y0); c.lineTo(x0, y0 + CELL); }
            if (x === COLS - 1 || own[idx(x + 1, y)] !== id) { c.moveTo(x0 + CELL, y0); c.lineTo(x0 + CELL, y0 + CELL); }
          }
        }
        c.stroke();
      }
    }

    function drawBackground(c) {
      var g = c.createLinearGradient(0, 0, 0, VH);
      var fv = G && G.feverT > 0;
      g.addColorStop(0, fv ? '#2a0718' : '#0c0430');
      g.addColorStop(0.55, '#070220');
      g.addColorStop(1, '#02010a');
      c.fillStyle = g;
      c.fillRect(0, 0, VW, VH);
      var camX = player ? (player.x - COLS / 2) * CELL : 0;
      var camY = player ? (player.y - ROWS / 2) * CELL : 0;
      // 레이어 1: 먼 별
      for (var i = 0; i < bgStars.length; i++) {
        var s = bgStars[i];
        var sx = ((s.x - camX * s.z * 0.08 + rt * 4 * s.z) % VW + VW) % VW;
        var sy = ((s.y - camY * s.z * 0.08) % VH + VH) % VH;
        var a = 0.25 + 0.5 * s.z * (0.6 + 0.4 * Math.sin(rt * 2 + s.tw));
        c.fillStyle = 'rgba(200,220,255,' + a.toFixed(3) + ')';
        c.fillRect(sx, sy, 1 + s.z * 1.4, 1 + s.z * 1.4);
      }
      // 레이어 2: 네온 오브
      for (var j = 0; j < bgOrbs.length; j++) {
        var o = bgOrbs[j];
        var ox = o.x + Math.sin(rt * o.sp + o.ph) * 30 - camX * 0.12;
        var oy = o.y + Math.cos(rt * o.sp * 0.8 + o.ph) * 24 - camY * 0.12;
        var rg = c.createRadialGradient(ox, oy, 0, ox, oy, o.r);
        rg.addColorStop(0, rgba(o.id, 0.16));
        rg.addColorStop(1, rgba(o.id, 0));
        c.fillStyle = rg;
        c.fillRect(ox - o.r, oy - o.r, o.r * 2, o.r * 2);
      }
      // 레이어 3: 원근 그리드 (바닥)
      c.save();
      c.strokeStyle = fv ? 'rgba(255,120,60,0.16)' : 'rgba(255,61,240,0.10)';
      c.lineWidth = 1;
      c.beginPath();
      var hor = VH - 40;
      var scroll = (rt * 30 - camY * 0.3) % 40;
      for (var k = 0; k < 8; k++) {
        var yy = hor + ((k * 40 + scroll + 400) % 320) / 320 * 60;
        c.moveTo(0, yy); c.lineTo(VW, yy);
      }
      for (var m = -6; m <= 6; m++) {
        c.moveTo(VW / 2 + m * 30 - camX * 0.2, hor);
        c.lineTo(VW / 2 + m * 120 - camX * 0.4, VH);
      }
      c.stroke();
      c.restore();
    }

    function drawTrails(c) {
      var pulse = 0.65 + 0.35 * Math.sin(rt * 10);
      for (var k = 0; k < painters.length; k++) {
        var p = painters[k];
        if (!p.cells.length) continue;
        c.save();
        c.shadowColor = hex(p.id);
        c.shadowBlur = p.isPlayer ? 10 : 6;
        c.fillStyle = rgba(p.id, p.isPlayer ? 0.55 + pulse * 0.35 : 0.7);
        c.beginPath();
        for (var j = 0; j < p.cells.length; j++) {
          var ci = p.cells[j];
          var x = AX + (ci % COLS) * CELL, y = AY + ((ci / COLS) | 0) * CELL;
          c.rect(x + 2, y + 2, CELL - 4, CELL - 4);
        }
        c.fill();
        // 꼬리 연결선
        c.strokeStyle = rgba(p.id, 0.9);
        c.lineWidth = 2;
        c.beginPath();
        for (var q = 0; q < p.cells.length; q++) {
          var cc = p.cells[q];
          var lx = cellCX(cc % COLS), ly = cellCY((cc / COLS) | 0);
          if (q === 0) c.moveTo(lx, ly); else c.lineTo(lx, ly);
        }
        if (p.alive) c.lineTo(headX(p), headY(p));
        c.stroke();
        c.restore();
      }
    }
    function headX(p) {
      var pr = p.blocked ? 0 : clamp(p.prog, 0, 1);
      return cellCX(p.x) + DX[p.dir] * pr * CELL;
    }
    function headY(p) {
      var pr = p.blocked ? 0 : clamp(p.prog, 0, 1);
      return cellCY(p.y) + DY[p.dir] * pr * CELL;
    }

    function drawItems(c) {
      c.save();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '15px sans-serif';
      for (var k = 0; k < items.length; k++) {
        var it = items[k];
        var info = ITEM_TYPES[it.type];
        var x = cellCX(it.x), y = cellCY(it.y) + Math.sin(rt * 3 + it.ph) * 2.5;
        var blink = it.life < 3 ? (Math.sin(rt * 20) > 0 ? 1 : 0.35) : 1;
        c.globalAlpha = blink;
        c.shadowColor = info.color;
        c.shadowBlur = 14;
        c.strokeStyle = info.color;
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, 10 + Math.sin(rt * 5 + it.ph) * 1.5, 0, Math.PI * 2);
        c.stroke();
        c.fillStyle = 'rgba(0,0,0,0.45)';
        c.fill();
        c.shadowBlur = 0;
        c.fillText(info.icon, x, y + 1);
      }
      c.globalAlpha = 1;
      c.restore();
    }

    function drawPainter(c, p) {
      if (!p.alive) return;
      var x = headX(p), y = headY(p);
      var col = hex(p.id);
      // 잔상 기록
      var spdF = speedOf(p) / 7;
      var len = Math.round(3 + spdF * 5 + (p.isPlayer ? Math.min(G.combo, 8) + (G.feverT > 0 ? 8 : 0) : 0));
      p.hist.push(x, y);
      while (p.hist.length > len * 2) p.hist.splice(0, 2);
      var frozen = !p.isPlayer && G.freezeT > 0;
      c.save();
      for (var h = 0; h < p.hist.length; h += 2) {
        var a = (h / p.hist.length) * 0.5;
        c.fillStyle = (p.isPlayer && G.feverT > 0)
          ? 'hsla(' + ((rt * 300 + h * 20) % 360) + ',100%,60%,' + a.toFixed(3) + ')'
          : rgba(p.id, a.toFixed(3));
        c.beginPath();
        c.arc(p.hist[h], p.hist[h + 1], (p.boss ? 8 : 5) * (0.5 + h / p.hist.length * 0.5), 0, Math.PI * 2);
        c.fill();
      }
      var R = p.boss ? 10 : 7;
      var blink = p.invuln > 0 && Math.sin(rt * 30) > 0;
      c.globalAlpha = blink ? 0.4 : 1;
      c.shadowColor = frozen ? '#9fd8ff' : col;
      c.shadowBlur = p.isPlayer ? 20 : 14;
      c.fillStyle = frozen ? '#bfe6ff' : col;
      c.beginPath();
      c.arc(x, y, R, 0, Math.PI * 2);
      c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(x, y, R * 0.45, 0, Math.PI * 2);
      c.fill();
      // 눈 (진행 방향)
      var ex = DX[p.dir] * R * 0.35, ey = DY[p.dir] * R * 0.35;
      c.fillStyle = '#05030f';
      c.beginPath();
      c.arc(x + ex, y + ey, R * 0.2, 0, Math.PI * 2);
      c.fill();
      if (p.isPlayer && G.shield) {
        c.strokeStyle = 'rgba(125,249,255,' + (0.6 + 0.3 * Math.sin(rt * 6)).toFixed(3) + ')';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(x, y, R + 5, 0, Math.PI * 2);
        c.stroke();
      }
      if (frozen) {
        c.font = '12px sans-serif';
        c.textAlign = 'center';
        c.fillText('❄️', x, y - R - 6);
      }
      if (p.boss) {
        c.font = '14px sans-serif';
        c.textAlign = 'center';
        c.fillText('👑', x, y - R - 8);
        var bw = 36;
        c.fillStyle = 'rgba(0,0,0,0.6)';
        c.fillRect(x - bw / 2, y + R + 5, bw, 4);
        c.fillStyle = '#ff3355';
        c.fillRect(x - bw / 2, y + R + 5, bw * (p.hp / p.maxHp), 4);
        if (p.warnT > 0) {
          var r = 3 + Math.min(2, Math.floor(G.stage / 8));
          c.strokeStyle = 'rgba(255,51,85,' + (0.4 + 0.5 * Math.abs(Math.sin(rt * 14))).toFixed(3) + ')';
          c.lineWidth = 2;
          c.setLineDash([5, 4]);
          c.beginPath();
          c.moveTo(x, y - r * CELL); c.lineTo(x + r * CELL, y); c.lineTo(x, y + r * CELL); c.lineTo(x - r * CELL, y);
          c.closePath();
          c.stroke();
          c.setLineDash([]);
        }
        if (p.hitFx > 0) {
          c.strokeStyle = 'rgba(255,255,255,' + p.hitFx.toFixed(3) + ')';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(x, y, R + 8, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.restore();
    }

    function drawFx(c) {
      var k;
      c.save();
      for (k = 0; k < rings.length; k++) {
        var r = rings[k];
        c.globalAlpha = clamp(r.life / r.max, 0, 1);
        c.strokeStyle = r.color;
        c.lineWidth = r.w * (r.life / r.max) + 0.5;
        c.beginPath();
        c.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        c.stroke();
      }
      for (k = 0; k < particles.length; k++) {
        var p = particles[k];
        c.globalAlpha = clamp(p.life / p.max, 0, 1);
        c.fillStyle = p.color;
        c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      c.globalAlpha = 1;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (k = 0; k < floats.length; k++) {
        var f = floats[k];
        c.globalAlpha = clamp(f.life / f.max * 1.4, 0, 1);
        c.font = 'bold ' + f.size + 'px sans-serif';
        c.lineWidth = 3;
        c.strokeStyle = 'rgba(0,0,0,0.6)';
        c.strokeText(f.text, f.x, f.y);
        c.fillStyle = f.color;
        c.fillText(f.text, f.x, f.y);
      }
      c.restore();
    }

    function drawHUD(c) {
      c.save();
      // 상단 패널
      var hg = c.createLinearGradient(0, 0, 0, AY);
      hg.addColorStop(0, 'rgba(6,3,22,0.95)');
      hg.addColorStop(1, 'rgba(6,3,22,0.55)');
      c.fillStyle = hg;
      c.fillRect(0, 0, VW, AY - 4);
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.fillStyle = '#ffffff';
      c.shadowColor = '#00f0ff';
      c.shadowBlur = 8;
      c.font = 'bold 26px sans-serif';
      c.fillText(fmt(G.score), 16, 30);
      c.shadowBlur = 0;
      c.font = '11px sans-serif';
      c.fillStyle = '#8fa0e8';
      c.fillText('SCORE', 16, 10);
      c.textAlign = 'center';
      c.font = 'bold 15px sans-serif';
      c.fillStyle = G.bossStage ? '#ff6b86' : '#ff9af5';
      c.fillText((G.bossStage ? '👑 ' : '') + 'STAGE ' + G.stage, VW / 2, 18);
      // 목숨
      c.textAlign = 'right';
      c.font = '16px sans-serif';
      var hearts = '';
      for (var i = 0; i < Math.max(0, G.lives); i++) hearts += '❤️';
      c.fillText(hearts || '💔', VW - 54, 28);
      // 일시정지 버튼
      c.strokeStyle = 'rgba(255,255,255,0.5)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(VW - 26, 28, 15, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#ffffff';
      c.fillRect(VW - 31, 21, 3.5, 14);
      c.fillRect(VW - 24.5, 21, 3.5, 14);

      // 점령률 바
      var bx = 16, by = 58, bw = VW - 32, bh = 14;
      var pct = pctOf(PLAYER_ID);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(bx, by, bw, bh);
      var pg = c.createLinearGradient(bx, 0, bx + bw, 0);
      pg.addColorStop(0, '#00f0ff');
      pg.addColorStop(1, G.feverT > 0 ? '#ff9a1f' : '#ff3df0');
      c.fillStyle = pg;
      c.shadowColor = '#00f0ff';
      c.shadowBlur = 8;
      c.fillRect(bx, by, bw * clamp(pct / 100, 0, 1), bh);
      c.shadowBlur = 0;
      // 적 영역 미니 표시
      var ex = bx + bw;
      for (var id = 7; id >= 2; id--) {
        if (!counts[id]) continue;
        var w = bw * counts[id] / N;
        ex -= w;
        c.fillStyle = rgba(id, 0.55);
        c.fillRect(ex, by + bh - 4, w, 4);
      }
      var tx = bx + bw * G.target / 100;
      c.fillStyle = '#ffffff';
      c.fillRect(tx - 1, by - 4, 2, bh + 8);
      c.font = 'bold 10px sans-serif';
      c.textAlign = 'center';
      c.fillText('목표 ' + G.target + '%', clamp(tx, 30, VW - 30), by - 9);
      c.textAlign = 'left';
      c.font = 'bold 12px sans-serif';
      c.fillStyle = '#ffffff';
      c.fillText(pct.toFixed(1) + '%', bx + 4, by + bh / 2 + 1);

      // 콤보 / 배수
      c.textAlign = 'left';
      c.font = 'bold 14px sans-serif';
      var m = multiplier();
      c.fillStyle = G.feverT > 0 ? '#ffb347' : '#ffe14d';
      c.fillText('×' + m.toFixed(1), 16, 92);
      if (G.combo >= 2) {
        c.fillStyle = '#ffffff';
        c.fillText(G.combo + ' COMBO', 62, 92);
        var cw = 90 * clamp((G.feverT > 0 ? G.feverT / 8 : G.comboT / 6), 0, 1);
        c.fillStyle = G.feverT > 0 ? '#ff9a1f' : '#ffe14d';
        c.fillRect(62, 101, cw, 3);
      }
      if (G.bossStage) {
        c.textAlign = 'right';
        c.font = 'bold 12px sans-serif';
        c.fillStyle = G.bossDefeated ? '#a6ff00' : '#ff6b86';
        c.fillText(G.bossDefeated ? '보스 격파 ✔' : '보스 처치 필요', VW - 16, 92);
      } else {
        c.textAlign = 'right';
        c.font = '12px sans-serif';
        c.fillStyle = '#8fa0e8';
        var alive = 0;
        for (var a = 1; a < painters.length; a++) if (painters[a].alive) alive++;
        c.fillText('라이벌 ' + alive + '명', VW - 16, 92);
      }

      // 하단 상태
      var sy = AY + AH + 30;
      c.textAlign = 'left';
      c.font = 'bold 14px sans-serif';
      var sx = 16;
      var tags = [];
      if (G.speedT > 0) tags.push(['⚡ ' + G.speedT.toFixed(1) + 's', '#ffe14d']);
      if (G.shield) tags.push(['🛡️ 실드', '#7df9ff']);
      if (G.freezeT > 0) tags.push(['❄️ ' + G.freezeT.toFixed(1) + 's', '#9fd8ff']);
      if (G.feverT > 0) tags.push(['🔥 FEVER ' + G.feverT.toFixed(1) + 's', '#ff9a1f']);
      for (var t = 0; t < tags.length; t++) {
        var tw = c.measureText ? (c.measureText(tags[t][0]).width || 60) : 60;
        c.fillStyle = 'rgba(255,255,255,0.07)';
        c.fillRect(sx - 6, sy - 13, tw + 12, 26);
        c.fillStyle = tags[t][1];
        c.fillText(tags[t][0], sx, sy);
        sx += tw + 20;
      }
      if (!tags.length && state === 'play') {
        c.fillStyle = 'rgba(160,175,255,0.55)';
        c.font = '12px sans-serif';
        c.fillText(player && player.cells.length ? '🏠 영역으로 돌아가면 점령!' : '스와이프로 방향 전환 · 밖으로 나가 선을 그어요', 16, sy);
      }
      c.restore();
    }

    function drawFeverBorder(c) {
      if (!G || G.feverT <= 0) return;
      c.save();
      var hue = (rt * 240) % 360;
      var a = 0.55 + 0.35 * Math.sin(rt * 12);
      c.lineWidth = 8;
      c.shadowBlur = 24;
      c.shadowColor = 'hsl(' + hue + ',100%,60%)';
      c.strokeStyle = 'hsla(' + hue + ',100%,60%,' + a.toFixed(3) + ')';
      c.strokeRect(4, 4, VW - 8, VH - 8);
      c.shadowBlur = 0;
      c.font = 'bold 18px sans-serif';
      c.textAlign = 'center';
      c.fillStyle = 'hsla(' + ((hue + 60) % 360) + ',100%,70%,' + (0.7 + 0.3 * Math.sin(rt * 9)).toFixed(3) + ')';
      c.fillText('🔥 FEVER TIME ×2.5 🔥', VW / 2, AY + AH + 58);
      c.restore();
    }

    function drawBanner(c) {
      if (!banner) return;
      var t = banner.life / banner.max;
      var inA = clamp((1 - t) * 6, 0, 1), outA = clamp(t * 4, 0, 1);
      var a = Math.min(inA, outA);
      var sc = 0.8 + 0.2 * inA;
      c.save();
      c.globalAlpha = a;
      c.translate(VW / 2, AY + AH * 0.42);
      c.scale(sc, sc);
      c.fillStyle = 'rgba(5,3,20,0.6)';
      c.fillRect(-VW / 2, -42, VW, 84);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 38px sans-serif';
      c.shadowColor = '#ff3df0';
      c.shadowBlur = 20;
      c.fillStyle = '#ffffff';
      c.fillText(banner.text, 0, -10);
      c.shadowBlur = 0;
      c.font = 'bold 15px sans-serif';
      c.fillStyle = '#9ff7ff';
      c.fillText(banner.sub, 0, 24);
      c.restore();
    }

    function render() {
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(pxScale, 0, 0, pxScale, 0, 0);
      drawBackground(ctx);
      if (!G) return;
      ctx.save();
      if (shake > 0) ctx.translate(rand(-shake, shake), rand(-shake, shake));
      // 아레나 프레임
      ctx.save();
      ctx.shadowColor = G.bossStage ? '#ff3355' : '#7a5cff';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = G.bossStage ? 'rgba(255,51,85,0.8)' : 'rgba(140,110,255,0.8)';
      ctx.lineWidth = 2;
      ctx.strokeRect(AX + 1, AY + 1, AW - 2, AH - 2);
      ctx.restore();
      if (terrDirty) renderTerritory();
      ctx.drawImage(terrCanvas, AX, AY, AW, AH);
      if (G.freezeT > 0) {
        ctx.fillStyle = 'rgba(150,210,255,' + (0.06 + 0.04 * Math.sin(rt * 6)).toFixed(3) + ')';
        ctx.fillRect(AX, AY, AW, AH);
      }
      drawTrails(ctx);
      drawItems(ctx);
      for (var k = painters.length - 1; k >= 0; k--) drawPainter(ctx, painters[k]);
      drawFx(ctx);
      ctx.restore();
      drawHUD(ctx);
      drawFeverBorder(ctx);
      drawBanner(ctx);
      if (flash > 0) {
        ctx.fillStyle = 'rgba(' + flashColor + ',' + (flash * 0.5).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (hostPaused && !userPaused && state === 'play') {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⏸ 일시정지', VW / 2, VH / 2);
      }
    }

    function isPaused() { return userPaused || hostPaused || hiddenPaused; }

    function frame(ts) {
      if (destroyed) return;
      rafId = requestAnimationFrame(frame);
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (!(dt > 0)) dt = 0;
      if (dt > 0.05) dt = 0.05;
      try {
        if (!isPaused() && (state === 'play' || state === 'clear' || state === 'ending')) {
          update(dt);
        } else if (state === 'intro' || state === 'over') {
          updateFx(dt);
        }
        if (!isPaused()) rt += dt;
        render();
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) console.error('[neon-territory]', err);
      }
    }

    // ── 게임 흐름 ──
    function startGame() {
      startLayer.hidden = true;
      resultLayer.hidden = true;
      pauseLayer.hidden = true;
      userPaused = false;
      resetGame();
      state = 'play';
      sfx('tap');
      try { if (canvas.focus) canvas.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    }
    function markPlayed() {
      if (played) return;
      played = true;
      safeCall('addPlay');
    }
    function setUserPause(v) {
      if (state !== 'play' && state !== 'clear') v = false;
      userPaused = v;
      pauseLayer.hidden = !v;
      lastTs = 0;
      pointer.down = false;
    }

    function steer(d) {
      if (state !== 'play' || isPaused() || !player || !player.alive) return;
      markPlayed();
      if (d === player.qdir) return;
      player.qdir = d;
      if (player.blocked) {
        chooseNext(player);
      }
    }

    // ── 입력 ──
    function toVirtual(ev) {
      var r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: VW, height: VH };
      var w = r.width || VW, h = r.height || VH;
      return { x: (ev.clientX - r.left) / w * VW, y: (ev.clientY - r.top) / h * VH };
    }
    function onPointerDown(ev) {
      if (state !== 'play') return;
      var v = toVirtual(ev);
      if (v.x > VW - 52 && v.y < 52) {
        setUserPause(!userPaused);
        if (ev.preventDefault) ev.preventDefault();
        return;
      }
      if (isPaused()) return;
      pointer.down = true;
      pointer.id = ev.pointerId;
      pointer.ax = v.x;
      pointer.ay = v.y;
      pointer.moved = false;
      if (ev.preventDefault) ev.preventDefault();
      try { if (canvas.setPointerCapture && ev.pointerId != null) canvas.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }
    }
    function onPointerMove(ev) {
      if (!pointer.down || isPaused()) return;
      if (pointer.id != null && ev.pointerId != null && ev.pointerId !== pointer.id) return;
      var v = toVirtual(ev);
      var dx = v.x - pointer.ax, dy = v.y - pointer.ay;
      var th = 14;
      if (dx * dx + dy * dy < th * th) return;
      var d;
      if (Math.abs(dx) > Math.abs(dy)) d = dx > 0 ? 0 : 2;
      else d = dy > 0 ? 1 : 3;
      steer(d);
      pointer.ax = v.x;
      pointer.ay = v.y;
      pointer.moved = true;
      if (ev.preventDefault) ev.preventDefault();
    }
    function onPointerUp(ev) {
      if (pointer.id != null && ev && ev.pointerId != null && ev.pointerId !== pointer.id) return;
      pointer.down = false;
      pointer.id = -1;
    }
    function isTyping() {
      var ae = doc.activeElement;
      if (!ae || !ae.tagName) return false;
      var tg = String(ae.tagName).toUpperCase();
      return tg === 'INPUT' || tg === 'TEXTAREA' || tg === 'SELECT' || ae.isContentEditable === true;
    }
    function onKeyDown(ev) {
      if (destroyed || isTyping()) return;
      if (!wrap.isConnected && wrap.isConnected !== undefined) return;
      var k = ev.key;
      var map = {
        ArrowRight: 0, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 3,
        d: 0, s: 1, a: 2, w: 3, D: 0, S: 1, A: 2, W: 3
      };
      if (state === 'intro' || state === 'over') {
        if (k === 'Enter' || k === ' ') {
          if (ev.preventDefault) ev.preventDefault();
          startGame();
        }
        return;
      }
      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (state === 'play' || state === 'clear') setUserPause(!userPaused);
        if (ev.preventDefault) ev.preventDefault();
        return;
      }
      if (Object.prototype.hasOwnProperty.call(map, k)) {
        if (ev.preventDefault) ev.preventDefault();
        if (ev.repeat) return;
        steer(map[k]);
      } else if (k === ' ' && state === 'play') {
        if (ev.preventDefault) ev.preventDefault();
      }
    }
    function onVisibility() {
      if (doc.hidden) { hiddenPaused = true; }
      else { hiddenPaused = false; lastTs = 0; }
    }
    function onClick(ev) {
      var t = ev.target;
      while (t && t !== wrap && !(t.getAttribute && t.getAttribute('data-act'))) t = t.parentNode;
      if (!t || t === wrap || !t.getAttribute) return;
      var act = t.getAttribute('data-act');
      if (act === 'start' || act === 'retry') startGame();
      else if (act === 'resume') { setUserPause(false); sfx('tap'); }
      else if (act === 'restart') { setUserPause(false); startGame(); }
    }

    var hasPointer = typeof window !== 'undefined' && 'PointerEvent' in window;
    if (hasPointer) {
      on(canvas, 'pointerdown', onPointerDown);
      on(canvas, 'pointermove', onPointerMove);
      on(canvas, 'pointerup', onPointerUp);
      on(canvas, 'pointercancel', onPointerUp);
    } else {
      var touchWrap = function (fn) {
        return function (ev) {
          var tt = ev.changedTouches && ev.changedTouches[0];
          if (!tt) return;
          fn({ clientX: tt.clientX, clientY: tt.clientY, pointerId: tt.identifier, preventDefault: function () { if (ev.cancelable) ev.preventDefault(); } });
        };
      };
      on(canvas, 'touchstart', touchWrap(onPointerDown), { passive: false });
      on(canvas, 'touchmove', touchWrap(onPointerMove), { passive: false });
      on(canvas, 'touchend', touchWrap(onPointerUp));
      on(canvas, 'touchcancel', touchWrap(onPointerUp));
      on(canvas, 'mousedown', onPointerDown);
      on(window, 'mousemove', onPointerMove);
      on(window, 'mouseup', onPointerUp);
    }
    on(wrap, 'click', onClick);
    on(window, 'keydown', onKeyDown);
    on(doc, 'visibilitychange', onVisibility);
    on(window, 'resize', resize);
    on(window, 'orientationchange', resize);
    if (typeof ResizeObserver !== 'undefined') {
      try {
        resizeObs = new ResizeObserver(function () { resize(); });
        resizeObs.observe(wrap);
      } catch (e) { resizeObs = null; }
    }

    try {
      if (api && typeof api.setPauseHandler === 'function') {
        api.setPauseHandler(function (paused) {
          if (destroyed) return;
          hostPaused = !!paused;
          lastTs = 0;
          pointer.down = false;
        });
      }
    } catch (e) { /* 무시 */ }

    // 인트로 배경용 데모 보드
    G = newRunStats();
    setupStage(1);
    banner = null;
    state = 'intro';
    resize();
    later(resize, 60);
    rafId = requestAnimationFrame(frame);

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) { try { cancelAnimationFrame(rafId); } catch (e) { /* 무시 */ } rafId = 0; }
      for (var i = 0; i < timeouts.length; i++) clearTimeout(timeouts[i]);
      timeouts.length = 0;
      for (var j = 0; j < listeners.length; j++) {
        var l = listeners[j];
        try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) { /* 무시 */ }
      }
      listeners.length = 0;
      if (resizeObs) { try { resizeObs.disconnect(); } catch (e) { /* 무시 */ } resizeObs = null; }
      try {
        if (api && typeof api.setPauseHandler === 'function') api.setPauseHandler(null);
      } catch (e) { /* 무시 */ }
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      painters.length = 0; particles.length = 0; rings.length = 0; floats.length = 0; items.length = 0;
      player = null;
    }

    return { destroy: destroy };
  }

  // ───────────────────────── 등록 ─────────────────────────
  var def = {
    id: GAME_ID,
    title: '네온 땅따먹기',
    icon: '🎨',
    genre: 'action',
    badge: '영역 점령',
    isNew: false,
    accent: '#00f0ff',
    desc: '네온 커서로 선을 긋고 감싸서 땅을 차지! 라이벌 페인터의 꼬리를 끊고 보스를 쓰러뜨려 목표 점령률을 달성하세요.',
    keywords: '네온 땅따먹기 영역 점령 페이퍼리오 io territory paper paint 점령전',
    best: function (v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  };
  try {
    if (typeof window !== 'undefined' && window.GameLand && typeof window.GameLand.register === 'function') {
      window.GameLand.register(def);
    }
  } catch (e) {
    if (typeof console !== 'undefined' && console.error) console.error('[neon-territory] register 실패', e);
  }
})();
