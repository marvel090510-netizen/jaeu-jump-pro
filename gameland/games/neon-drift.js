/* 🚓 네온 추격 드리프트 — GameLand module (id: neon-drift)
 * 탑다운 네온 레이서: 꾹 눌러 드리프트, 떼면 직진 복귀.
 * 가상 해상도 480×854, 단일 IIFE, window.GameLand.register 만 사용.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  /* ───────────────────────── 상수 ───────────────────────── */
  var ID = 'neon-drift';
  var W = 480, H = 854, CARY = 640;
  var STEP = 10;                 // 트랙 샘플 간격(월드 단위)
  var COIN_CAP = 40;             // 한 판 최대 코인
  var FEVER_DUR = 8;             // 피버 지속(초)
  var FEVER_MUL = 2.5;           // 피버 배수
  var START_TIME = 32;           // 시작 제한시간
  var MAX_TIME = 60;             // 시간 상한
  var COMBO_WINDOW = 4.2;        // 콤보 유지 시간
  var FIRST_FEVER = 8;           // 첫 피버 콤보
  var FONT = "'Pretendard','Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif";
  var RIVAL_COLORS = ['#ffcf3f', '#3fffb2', '#ff6b3f', '#b46bff', '#3fa9ff', '#ff8fd8'];
  var ITEM_INFO = {
    nitro: { icon: '⚡', color: '#ffe14d', name: '니트로' },
    shield: { icon: '🛡️', color: '#5ff6ff', name: '실드' },
    magnet: { icon: '🧲', color: '#ff5fd2', name: '자석' }
  };
  var PALETTES = [
    { name: '네온 시티', a: '#00f0ff', b: '#ff2bd6', sky0: '#12002e', sky1: '#2a0050', road: '#0d0820', grid: 'rgba(0,240,255,', ground: '#07031a', win: '#7af9ff' },
    { name: '선셋 하이웨이', a: '#ffb13b', b: '#ff3b7a', sky0: '#2a0618', sky1: '#4a0d2a', road: '#1a0a16', grid: 'rgba(255,120,80,', ground: '#12030d', win: '#ffc46b' },
    { name: '애시드 캐니언', a: '#7dff3b', b: '#3bc4ff', sky0: '#021a14', sky1: '#063028', road: '#06140f', grid: 'rgba(125,255,59,', ground: '#020d09', win: '#b6ff8a' },
    { name: '퍼플 스톰', a: '#c86bff', b: '#ffe23b', sky0: '#0e0226', sky1: '#1e0640', road: '#0c0620', grid: 'rgba(200,107,255,', ground: '#06021a', win: '#e3b4ff' }
  ];

  // 각 스테이지가 끝나는 누적 거리(체크포인트 위치)
  var CHECKS = (function () {
    var a = [], acc = 0;
    for (var s = 1; s <= 99; s++) { acc += 3000 + s * 400; a.push(acc); }
    return a;
  })();

  /* ───────────────────────── 유틸 ───────────────────────── */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function approach(v, t, s) { return v < t ? Math.min(t, v + s) : Math.max(t, v - s); }
  function sign(v) { return v > 0 ? 1 : (v < 0 ? -1 : 0); }
  function damp(rate, dt) { return 1 - Math.exp(-rate * dt); }
  function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function stageAt(d) {
    for (var i = 0; i < CHECKS.length; i++) { if (d < CHECKS[i]) return i + 1; }
    return CHECKS.length;
  }
  function stageStart(st) { return st <= 1 ? 0 : CHECKS[st - 2]; }
  function palette(st) { return PALETTES[(Math.max(1, st) - 1) % PALETTES.length]; }

  // 스테이지 난이도 곡선
  function stageParams(st) {
    var s = Math.max(0, st - 1);
    return {
      speed: Math.min(540, 330 + s * 21),
      width: Math.max(64, 118 - s * 5.5),
      curvMax: Math.min(0.0062, 0.0026 + s * 0.00042),
      maxA: Math.min(0.6, 0.32 + s * 0.035),
      straightChance: Math.max(0.12, 0.42 - s * 0.035),
      gap: Math.max(105, 230 - s * 12),
      rivalP: Math.min(0.32, 0.13 + s * 0.022),
      coneP: Math.min(0.22, 0.07 + s * 0.016),
      fog: st >= 4 ? Math.min(0.9, 0.42 + (st - 4) * 0.07) : 0,
      police: st % 3 === 0
    };
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // 공용 자동차 그리기 (게임 + 프리뷰)
  function drawCarShape(ctx, x, y, ang, body, accent, alpha, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    if (!opts.ghost) {
      ctx.globalAlpha = alpha * 0.28;
      ctx.fillStyle = accent;
      rr(ctx, -20, -29, 40, 58, 15); ctx.fill();
      ctx.globalAlpha = alpha * 0.14;
      rr(ctx, -26, -35, 52, 70, 20); ctx.fill();
    }
    ctx.globalAlpha = alpha;
    if (!opts.ghost) {
      ctx.fillStyle = '#05050a';
      ctx.fillRect(-15, -17, 5, 10); ctx.fillRect(10, -17, 5, 10);
      ctx.fillRect(-15, 8, 5, 10); ctx.fillRect(10, 8, 5, 10);
    }
    ctx.fillStyle = body;
    rr(ctx, -12, -22, 24, 44, 7); ctx.fill();
    if (opts.ghost) { ctx.restore(); return; }
    ctx.fillStyle = accent;
    ctx.fillRect(-2, -22, 4, 44);
    ctx.fillStyle = 'rgba(8,16,36,0.92)';
    rr(ctx, -9, -11, 18, 9, 3); ctx.fill();
    ctx.fillStyle = 'rgba(8,16,36,0.75)';
    rr(ctx, -8, 7, 16, 7, 3); ctx.fill();
    ctx.fillStyle = '#fffbe0';
    ctx.fillRect(-10, -23, 5, 3); ctx.fillRect(5, -23, 5, 3);
    ctx.fillStyle = '#ff2a4a';
    ctx.fillRect(-10, 20, 6, 3); ctx.fillRect(4, 20, 6, 3);
    if (opts.siren != null) {
      var on = Math.floor(opts.siren * 8) % 2 === 0;
      ctx.fillStyle = on ? '#ff2a4a' : '#2a6bff';
      ctx.fillRect(-9, -3, 9, 5);
      ctx.fillStyle = on ? '#2a6bff' : '#ff2a4a';
      ctx.fillRect(0, -3, 9, 5);
      ctx.globalAlpha = alpha * 0.35;
      ctx.fillStyle = on ? '#ff2a4a' : '#2a6bff';
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /* ───────────────────────── 허브 프리뷰 ───────────────────────── */
  function preview(ctx, w, h, t) {
    if (!ctx) return;
    var s = (typeof t === 'number' && isFinite(t)) ? t : 0;
    if (s > 500) s = s / 1000;
    w = w || 240; h = h || 160;
    ctx.save();
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#16003a');
    g.addColorStop(1, '#05010f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 패럴랙스 그리드
    ctx.strokeStyle = 'rgba(0,240,255,0.12)';
    ctx.lineWidth = 1;
    var gs = 22, off = (s * 30) % gs;
    for (var gy = -gs + off; gy < h; gy += gs) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
    for (var gx = 0; gx < w; gx += gs) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    // 와인딩 도로
    var scroll = s * 140;
    var rw = Math.max(26, w * 0.17);
    function cx(y) { var d = scroll + (h - y); return w / 2 + Math.sin(d * 0.012) * w * 0.2 + Math.sin(d * 0.031) * w * 0.05; }
    ctx.fillStyle = '#0d0820';
    ctx.beginPath();
    var y;
    for (y = -10; y <= h + 10; y += 6) { if (y === -10) ctx.moveTo(cx(y) - rw, y); else ctx.lineTo(cx(y) - rw, y); }
    for (y = h + 10; y >= -10; y -= 6) ctx.lineTo(cx(y) + rw, y);
    ctx.closePath();
    ctx.fill();
    var side, k;
    for (side = -1; side <= 1; side += 2) {
      for (k = 0; k < 2; k++) {
        ctx.strokeStyle = side < 0 ? (k ? '#00f0ff' : 'rgba(0,240,255,0.25)') : (k ? '#ff2bd6' : 'rgba(255,43,214,0.25)');
        ctx.lineWidth = k ? 2 : 7;
        ctx.beginPath();
        for (y = -10; y <= h + 10; y += 6) { var ex = cx(y) + side * rw; if (y === -10) ctx.moveTo(ex, y); else ctx.lineTo(ex, y); }
        ctx.stroke();
      }
    }
    // 차선 점선
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (y = -20 + (scroll % 24); y < h; y += 24) { ctx.beginPath(); ctx.moveTo(cx(y), y); ctx.lineTo(cx(y + 10), y + 10); ctx.stroke(); }
    // 자동차 + 드리프트 트레일
    var carY = h * 0.72;
    var ccx = cx(carY) + Math.sin(s * 2.2) * rw * 0.45;
    var slope = (cx(carY - 8) - cx(carY + 8)) / 16;
    var ang = Math.atan(slope) + Math.sin(s * 2.2 + 0.6) * 0.45;
    for (var i = 1; i <= 12; i++) {
      var ty = carY + i * 5;
      var tx = cx(ty) + Math.sin((s - i * 0.035) * 2.2) * rw * 0.45;
      ctx.globalAlpha = (1 - i / 13) * 0.6;
      ctx.fillStyle = 'hsl(' + ((s * 120 + i * 18) % 360) + ',100%,60%)';
      ctx.beginPath(); ctx.arc(tx, ty, 3.2 - i * 0.18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    var sc = Math.max(0.5, Math.min(1.1, h / 200));
    ctx.save();
    ctx.translate(ccx, carY);
    ctx.scale(sc, sc);
    drawCarShape(ctx, 0, 0, ang, '#ff2bd6', '#00f0ff', 1);
    ctx.restore();
    // 스파크
    for (var p = 0; p < 6; p++) {
      var ph = (s * 3 + p * 0.17) % 1;
      ctx.globalAlpha = 1 - ph;
      ctx.fillStyle = p % 2 ? '#ffe14d' : '#00f0ff';
      ctx.fillRect(ccx + Math.sin(p * 7.1) * 14 * ph - 1, carY + 18 * sc + ph * 26, 2, 2);
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold ' + Math.max(10, Math.round(h * 0.09)) + 'px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe14d';
    var pulse = 0.6 + 0.4 * Math.sin(s * 6);
    ctx.globalAlpha = pulse;
    ctx.fillText('DRIFT x' + (1 + Math.floor(s * 2) % 9), 8, Math.max(14, h * 0.12));
    ctx.restore();
  }

  /* ───────────────────────── 스타일 ───────────────────────── */
  var CSS = [
    '.gl-ndr{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#05010f;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';}',
    '.gl-ndr [hidden]{display:none!important;}',
    '.gl-ndr .gl-ndr-cv{display:block;touch-action:none;outline:none;}',
    '.gl-ndr .gl-ndr-card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(88%,400px);max-height:92%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;border-radius:20px;background:rgba(10,4,28,0.92);border:2px solid rgba(0,240,255,0.55);box-shadow:0 0 24px rgba(0,240,255,0.35),inset 0 0 22px rgba(255,43,214,0.18);color:#eafcff;text-align:center;z-index:5;}',
    '.gl-ndr .gl-ndr-title{margin:0 0 4px;font-size:26px;font-weight:900;letter-spacing:-0.5px;color:#fff;text-shadow:0 0 10px #ff2bd6,0 0 22px #00f0ff;}',
    '.gl-ndr .gl-ndr-sub{margin:0 0 12px;font-size:13px;color:#9fe9ff;opacity:.9;}',
    '.gl-ndr .gl-ndr-how{list-style:none;margin:0 0 14px;padding:0;text-align:left;font-size:13.5px;line-height:1.5;}',
    '.gl-ndr .gl-ndr-how li{padding:6px 8px;margin-bottom:5px;border-radius:10px;background:rgba(0,240,255,0.07);border:1px solid rgba(0,240,255,0.16);}',
    '.gl-ndr .gl-ndr-how b{color:#ffe14d;}',
    '.gl-ndr .gl-ndr-btn{appearance:none;border:0;cursor:pointer;margin-top:4px;padding:13px 26px;border-radius:999px;font:900 18px ' + FONT + ';color:#12002e;background:linear-gradient(90deg,#00f0ff,#ff2bd6);box-shadow:0 0 16px rgba(255,43,214,0.6);}',
    '.gl-ndr .gl-ndr-btn:active{transform:scale(0.96);}',
    '.gl-ndr .gl-ndr-rows{margin:10px 0 14px;display:grid;grid-template-columns:1fr auto;gap:6px 12px;text-align:left;font-size:14.5px;}',
    '.gl-ndr .gl-ndr-rows span:nth-child(even){text-align:right;font-weight:800;color:#fff;}',
    '.gl-ndr .gl-ndr-big{font-size:40px;font-weight:900;color:#ffe14d;text-shadow:0 0 14px rgba(255,225,77,0.7);margin:4px 0;}',
    '.gl-ndr .gl-ndr-new{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:12px;background:#ff2bd6;color:#fff;}',
    '.gl-ndr .gl-ndr-rank{font-size:15px;color:#9fe9ff;margin-bottom:4px;}',
    '.gl-ndr .gl-ndr-keys{font-size:11.5px;color:#9fe9ff;opacity:.75;margin-top:10px;}'
  ].join('\n');

  var START_HTML = [
    '<div class="gl-ndr-title">🚓 네온 추격 드리프트</div>',
    '<div class="gl-ndr-sub">경찰을 따돌려라! 가장자리 드리프트로 도주하라!</div>',
    '<ul class="gl-ndr-how">',
    '<li>🖐️ <b>꾹 누르기 / Space</b> = 드리프트, 손을 떼면 직진 복귀</li>',
    '<li>↔️ <b>드래그 · ← → · A D</b> 로 조향 (안 누르면 자동 차선 유지)</li>',
    '<li>🔥 도로 <b>가장자리에 붙어 길게</b> 드리프트할수록 점수↑ · 연속 성공 = 콤보 → <b>FEVER</b></li>',
    '<li>⏱️ <b>체크포인트</b> 통과 시 시간 연장 · 라이벌·콘·경찰과 충돌하면 시간 감소</li>',
    '<li>⚡ 니트로 · 🛡️ 실드 · 🧲 자석 · 바닥 화살표 패드 = 부스트</li>',
    '</ul>',
    '<button type="button" class="gl-ndr-btn" data-act="start">🏁 출발!</button>',
    '<div class="gl-ndr-keys">PC: Space/Shift 드리프트 · ←→/A·D 조향 · Enter 시작</div>'
  ].join('');

  var RESULT_HTML = [
    '<div class="gl-ndr-title">🏁 레이스 종료</div>',
    '<div class="gl-ndr-rank" data-k="rank"></div>',
    '<div class="gl-ndr-big" data-k="score">0</div>',
    '<div class="gl-ndr-rows">',
    '<span>🏆 최고 기록</span><span data-k="best">0</span>',
    '<span>📏 주행 거리</span><span data-k="dist">0</span>',
    '<span>🚩 도달 스테이지</span><span data-k="stage">1</span>',
    '<span>🔗 최고 콤보</span><span data-k="combo">0</span>',
    '<span>💨 최고 드리프트</span><span data-k="drift">0</span>',
    '<span>😎 니어미스</span><span data-k="near">0</span>',
    '<span>🚨 경찰 따돌림</span><span data-k="escape">0</span>',
    '<span>🪙 획득 코인</span><span data-k="coins">0</span>',
    '</div>',
    '<button type="button" class="gl-ndr-btn" data-act="retry">🔁 다시 달리기</button>'
  ].join('');

  /* ───────────────────────── 게임 인스턴스 ───────────────────────── */
  function create(root, api) {
    api = api || {};
    var destroyed = false;
    var listeners = [];
    var raf = 0;
    var lastTs = 0;
    var paused = false;
    var bestScore = 0;
    try { if (typeof api.getBest === 'function') bestScore = Number(api.getBest()) || 0; } catch (e0) { bestScore = 0; }

    function on(target, type, fn, opts) {
      if (!target || !target.addEventListener) return;
      target.addEventListener(type, fn, opts || false);
      listeners.push([target, type, fn, opts || false]);
    }
    function sfx(name) {
      try { var s = api && api.sfx; if (s && typeof s[name] === 'function') s[name](); } catch (e) { /* 무시 */ }
    }
    function call(name, arg) {
      try { if (api && typeof api[name] === 'function') return api[name](arg); } catch (e) { /* 무시 */ }
      return undefined;
    }

    /* DOM 구성 */
    var doc = root && root.ownerDocument ? root.ownerDocument : document;
    var style = doc.createElement('style');
    style.setAttribute('data-gl', ID);
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);

    var wrap = doc.createElement('div');
    wrap.className = 'gl-ndr';
    var canvas = doc.createElement('canvas');
    canvas.className = 'gl-ndr-cv';
    canvas.width = W; canvas.height = H;
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('aria-label', '네온 드리프트 레이서 게임 화면');
    wrap.appendChild(canvas);
    var startCard = doc.createElement('div');
    startCard.className = 'gl-ndr-card';
    startCard.innerHTML = START_HTML;
    wrap.appendChild(startCard);
    var resultCard = doc.createElement('div');
    resultCard.className = 'gl-ndr-card';
    resultCard.innerHTML = RESULT_HTML;
    resultCard.hidden = true;
    wrap.appendChild(resultCard);
    root.appendChild(wrap);
    var ctx = canvas.getContext('2d');

    function q(card, k) { return card.querySelector('[data-k="' + k + '"]'); }
    function setText(card, k, v) { var el = q(card, k); if (el) el.textContent = v; }

    /* 크기 / 레터박스 */
    var viewScale = 1, lastRW = -1, lastRH = -1, lastDpr = -1;
    function checkResize() {
      var rw = wrap.clientWidth || root.clientWidth || W;
      var rh = wrap.clientHeight || root.clientHeight || 0;
      if (rh < 50) rh = rw * H / W;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      if (rw === lastRW && rh === lastRH && dpr === lastDpr) return;
      lastRW = rw; lastRH = rh; lastDpr = dpr;
      var sc = Math.min(rw / W, rh / H);
      if (!(sc > 0)) sc = 1;
      canvas.style.width = Math.round(W * sc) + 'px';
      canvas.style.height = Math.round(H * sc) + 'px';
      canvas.width = Math.max(1, Math.round(W * sc * dpr));
      canvas.height = Math.max(1, Math.round(H * sc * dpr));
      viewScale = canvas.width / W;
    }

    /* ───── 상태 ───── */
    var T, car, objs, parts, rings, pops, banners, skids, ghosts, S, cam;
    var input = { left: false, right: false, driftKey: false, pointer: false, pid: null, startX: 0, touchSteer: 0 };
    var gtime = 0;

    // 빌딩 레이어(패럴랙스용) — 인스턴스마다 한 번 생성
    var city = [];
    (function buildCity() {
      for (var layer = 0; layer < 2; layer++) {
        var arr = [];
        for (var i = 0; i < 26; i++) {
          arr.push({
            x: rand(0, 640), y: rand(0, 1000),
            w: rand(30, 70) * (layer ? 1.25 : 0.8), h: rand(30, 80) * (layer ? 1.25 : 0.8),
            hue: Math.random() < 0.5 ? 0 : 1, win: randi(2, 4)
          });
        }
        city.push(arr);
      }
    })();
    var dust = [];
    for (var di = 0; di < 40; di++) dust.push({ x: rand(0, W), y: rand(0, H), z: rand(0.4, 1) });

    /* ───── 트랙 ───── */
    function newTrack() {
      T = { i0: 0, x: [], w: [], genA: 0, genX: 0, segTarget: 0, segRate: 0.002, segHold: 20 };
    }
    function genPoint() {
      var i = T.i0 + T.x.length;
      var d = i * STEP;
      var p = stageParams(stageAt(d));
      if (i < 45) { T.x.push(0); T.w.push(p.width + 18); return; }
      if (Math.abs(T.genA - T.segTarget) < 1e-6) {
        T.segHold--;
        if (T.segHold <= 0) {
          if (Math.random() < p.straightChance) {
            T.segTarget = 0;
          } else {
            var mag = rand(0.22, p.maxA);
            var sg = T.genA > 0.05 ? -1 : (T.genA < -0.05 ? 1 : (Math.random() < 0.5 ? -1 : 1));
            if (Math.random() < 0.18) sg = -sg;
            T.segTarget = sg * mag;
          }
          if (T.genX > 900) T.segTarget = -Math.abs(T.segTarget) - 0.12;
          else if (T.genX < -900) T.segTarget = Math.abs(T.segTarget) + 0.12;
          T.segTarget = clamp(T.segTarget, -p.maxA, p.maxA);
          T.segRate = rand(p.curvMax * 0.55, p.curvMax);
          T.segHold = randi(6, 28);
        }
      }
      T.genA = approach(T.genA, T.segTarget, T.segRate * STEP);
      T.genX += Math.tan(T.genA) * STEP;
      var lastW = T.w[T.w.length - 1];
      T.x.push(T.genX);
      T.w.push(approach(lastW, p.width, 0.35));
    }
    function ensureTrack(toD) {
      var need = Math.ceil(toD / STEP) + 2;
      var guard = 0;
      while (T.i0 + T.x.length < need && guard++ < 5000) genPoint();
    }
    function trimTrack(behindD) {
      var keep = Math.floor(behindD / STEP) - T.i0;
      if (keep > 200) {
        T.x.splice(0, keep);
        T.w.splice(0, keep);
        T.i0 += keep;
      }
    }
    function sampleArr(arr, d) {
      var f = d / STEP - T.i0;
      var n = arr.length - 1;
      if (f <= 0) return arr[0];
      if (f >= n) return arr[n];
      var i = f | 0, t = f - i;
      return arr[i] + (arr[i + 1] - arr[i]) * t;
    }
    function cxAt(d) { return sampleArr(T.x, d); }
    function twAt(d) { return sampleArr(T.w, d); }
    function angAt(d) { return Math.atan2(cxAt(d + STEP) - cxAt(d - STEP), STEP * 2); }

    /* ───── 리셋 ───── */
    function resetRun(demo) {
      newTrack();
      ensureTrack(1900);
      car = {
        x: 0, d: 0, ang: 0, vang: 0, slip: 0, speed: demo ? 280 : 0,
        drifting: false, driftDir: 1, driftPts: 0, driftTime: 0, edge: 0,
        boostT: 0, nitroT: 0, magnetT: 0, shield: false,
        trail: [], ghostT: 0, offroad: false, sparkT: 0
      };
      objs = []; parts = []; rings = []; pops = []; banners = []; skids = []; ghosts = [];
      S = {
        state: demo ? 'ready' : 'play', score: 0, timeLeft: START_TIME, stage: 1,
        combo: 0, comboT: 0, maxCombo: 0, fever: 0, nextFever: FIRST_FEVER,
        coins: 0, bestDrift: 0, invuln: 0, police: null, escapes: 0, nearMiss: 0,
        played: false, lastBeep: 99, overT: 0, shake: 0, flash: 0, flashColor: '#ffffff',
        hintT: 0, drifted: false, hits: 0, spawnD: 620, earned: 0, newBest: false, runT: 0,
        policeDelay: 0, resultShown: true
      };
      cam = { x: 0, d: 0, lead: 0 };
    }

    /* ───── 이펙트 ───── */
    function burst(x, d, n, color, spd, life, size, kind) {
      for (var i = 0; i < n; i++) {
        if (parts.length > 650) parts.shift();
        var a = Math.random() * Math.PI * 2, v = spd * rand(0.3, 1);
        parts.push({
          x: x, d: d, vx: Math.cos(a) * v, vd: Math.sin(a) * v,
          life: life * rand(0.6, 1), max: life, size: size * rand(0.6, 1.3),
          color: Array.isArray(color) ? pick(color) : color, kind: kind || 'spark', drag: 2.4
        });
      }
    }
    function ring(x, d, color, maxR, life, width) {
      if (rings.length > 40) rings.shift();
      rings.push({ x: x, d: d, r: 6, max: maxR || 90, life: life || 0.5, t: 0, color: color, w: width || 4 });
    }
    function popup(x, d, text, color, size) {
      if (pops.length > 30) pops.shift();
      pops.push({ x: x, d: d, text: text, color: color || '#fff', size: size || 20, life: 1.1, t: 0 });
    }
    function banner(text, sub, color, life) {
      banners.push({ text: text, sub: sub || '', color: color || '#00f0ff', life: life || 1.8, t: 0 });
      if (banners.length > 3) banners.shift();
    }
    function shake(v) { S.shake = Math.max(S.shake, v); }
    function flash(color, a) { S.flash = Math.max(S.flash, a); S.flashColor = color; }

    /* ───── 콤보 / 점수 ───── */
    function comboMult() { return 1 + Math.min(S.combo, 24) * 0.15; }
    function feverMul() { return S.fever > 0 ? FEVER_MUL : 1; }
    function totalMult() { return comboMult() * feverMul(); }
    function addCombo() {
      S.combo++;
      S.comboT = COMBO_WINDOW;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      if (S.combo >= S.nextFever && S.fever <= 0) startFever();
    }
    function breakCombo() {
      if (S.combo >= 3) popup(car.x, car.d + 50, '콤보 끊김', '#ff6b8a', 16);
      S.combo = 0;
      S.comboT = 0;
    }
    function startFever() {
      S.fever = FEVER_DUR;
      S.nextFever = S.combo + 10;
      banner('🔥 FEVER TIME!', '모든 점수 ×' + FEVER_MUL + ' · 속도 업', '#ff8a2b', 2.2);
      ring(car.x, car.d, '#ff8a2b', 220, 0.8, 8);
      ring(car.x, car.d, '#ffe14d', 160, 0.6, 5);
      burst(car.x, car.d, 46, ['#ff8a2b', '#ffe14d', '#ff2bd6'], 420, 0.9, 4);
      shake(10);
      flash('#ff8a2b', 0.35);
      sfx('fever');
    }

    /* ───── 드리프트 ───── */
    function startDrift(steer) {
      car.drifting = true;
      car.driftPts = 0;
      car.driftTime = 0;
      var turn = angAt(car.d + 230) - angAt(car.d + 20);
      if (Math.abs(steer) > 0.2) car.driftDir = sign(steer);
      else if (Math.abs(turn) > 0.04) car.driftDir = sign(turn);
      else {
        var off = car.x - cxAt(car.d);
        car.driftDir = off > 0 ? -1 : 1;
      }
      burst(car.x, car.d - 18, 10, '#ffffff', 160, 0.4, 3, 'smoke');
      sfx('tap');
      if (S.state === 'play' && !S.drifted) S.drifted = true;
    }
    function endDrift(success) {
      if (!car.drifting) return;
      car.drifting = false;
      var pts = car.driftPts, t = car.driftTime;
      car.driftPts = 0; car.driftTime = 0;
      if (S.state !== 'play') return;
      if (!success) {
        if (pts > 40) popup(car.x, car.d + 40, '드리프트 실패', '#ff4b6b', 18);
        breakCombo();
        return;
      }
      if (t < 0.35 || pts < 20) return;
      var gain = Math.round(pts * totalMult());
      S.score += gain;
      if (gain > S.bestDrift) S.bestDrift = gain;
      addCombo();
      var label = t > 2.4 ? 'INSANE!' : (t > 1.4 ? 'GREAT!' : 'NICE!');
      var col = t > 2.4 ? '#ff2bd6' : (t > 1.4 ? '#ffe14d' : '#00f0ff');
      popup(car.x, car.d + 60, label + ' +' + fmt(gain), col, t > 2.4 ? 26 : 22);
      ring(car.x, car.d, col, 70 + Math.min(120, t * 40), 0.5, 4);
      burst(car.x, car.d, 14 + Math.min(30, Math.floor(t * 8)), [col, '#ffffff'], 260, 0.6, 3);
      if (t > 1.4) shake(3 + Math.min(5, t));
      if (S.combo > 1) sfx('combo'); else sfx('score');
    }

    /* ───── 스폰 ───── */
    function spawnPattern(d) {
      var st = stageAt(d), p = stageParams(st);
      // 체크포인트 근처는 비움
      var cp = CHECKS[st - 1];
      if (Math.abs(cp - d) < 90 || Math.abs(stageStart(st) - d) < 60) return;
      var r = Math.random();
      var lane, k;
      if (r < 0.27) {
        lane = rand(-0.6, 0.6);
        var wave = Math.random() < 0.5;
        for (k = 0; k < 6; k++) {
          objs.push({ type: 'coin', d: d + k * 34, lane: wave ? clamp(lane + Math.sin(k * 0.9) * 0.35, -0.8, 0.8) : lane, x: 0, spin: rand(0, 6), free: false });
        }
        return;
      }
      r -= 0.27;
      if (r < p.rivalP) {
        lane = pick([-0.55, 0, 0.55]) + rand(-0.12, 0.12);
        objs.push({
          type: 'rival', d: d + 260, lane: lane, baseLane: lane, x: 0,
          speed: p.speed * rand(0.45, 0.7), color: pick(RIVAL_COLORS),
          weave: rand(0, 6), weaveAmp: st >= 3 ? rand(0.08, 0.28) : 0, passed: false, ang: 0
        });
        return;
      }
      r -= p.rivalP;
      if (r < p.coneP) {
        if (st < 3 || Math.random() < 0.4) {
          lane = Math.random() < 0.5 ? rand(-0.75, -0.25) : rand(0.25, 0.75);
          for (k = 0; k < 3; k++) objs.push({ type: 'cone', d: d + k * 18, lane: lane + (k - 1) * 0.12, x: 0, fly: null });
        } else {
          var side = Math.random() < 0.5 ? -1 : 1;
          for (k = 0; k < 4; k++) objs.push({ type: 'cone', d: d + k * 70, lane: side * (k % 2 ? 0.45 : -0.45), x: 0, fly: null });
        }
        return;
      }
      r -= p.coneP;
      if (r < 0.12) {
        objs.push({ type: 'pad', d: d, lane: rand(-0.5, 0.5), x: 0, used: false });
        return;
      }
      r -= 0.12;
      if (r < 0.075) {
        var kr = Math.random();
        var kind = kr < 0.36 ? 'nitro' : (kr < 0.7 ? 'shield' : 'magnet');
        objs.push({ type: 'item', kind: kind, d: d, lane: rand(-0.55, 0.55), x: 0, bob: rand(0, 6) });
        return;
      }
      if (Math.random() < 0.5) objs.push({ type: 'coin', d: d, lane: rand(-0.6, 0.6), x: 0, spin: rand(0, 6), free: false });
    }
    function spawnAhead() {
      var guard = 0;
      while (S.spawnD < car.d + 1150 && guard++ < 40) {
        spawnPattern(S.spawnD);
        var p = stageParams(stageAt(S.spawnD));
        S.spawnD += p.gap * rand(0.8, 1.35);
      }
    }

    /* ───── 경찰 웨이브 ───── */
    function startPolice() {
      S.police = { t: 19, spawnT: 1.2, hits: 0, count: 0 };
      banner('🚨 경찰 추격!', '뒤에서 오는 경찰차를 피해 도주하라', '#ff3b5c', 2.2);
      sfx('hit');
    }
    function spawnPolice() {
      var hw = twAt(car.d);
      var lane = clamp((car.x - cxAt(car.d)) / hw, -0.9, 0.9);
      var p = stageParams(S.stage);
      objs.push({ type: 'police', d: car.d - 360, lane: lane, x: 0, speed: p.speed * rand(1.14, 1.26), passed: false, siren: rand(0, 1), ang: 0, escaped: false });
      S.police.count++;
    }
    function updatePolice(dt) {
      var P = S.police;
      if (!P) return;
      P.t -= dt;
      P.spawnT -= dt;
      if (P.t > 3 && P.spawnT <= 0) {
        spawnPolice();
        P.spawnT = Math.max(2.0, 3.8 - S.stage * 0.1);
      }
      if (P.t <= 0) {
        var alive = false;
        for (var i = 0; i < objs.length; i++) if (objs[i].type === 'police' && !objs[i].dead) { alive = true; break; }
        if (!alive) {
          var bonus = Math.round((P.hits === 0 ? 1500 : 500) * totalMult());
          S.score += bonus;
          S.escapes++;
          banner(P.hits === 0 ? '완벽 도주!' : '도주 성공', '+' + fmt(bonus) + '점', '#5ff6ff', 2);
          ring(car.x, car.d, '#5ff6ff', 200, 0.7, 6);
          sfx('score');
          S.police = null;
        }
      }
    }

    /* ───── 충돌 ───── */
    function smash(o, color) {
      o.dead = true;
      burst(o.x, o.d, 30, [color, '#ffffff', '#ffe14d'], 380, 0.8, 4);
      ring(o.x, o.d, color, 110, 0.5, 5);
      shake(8);
    }
    function hitCar(o, penalty, color) {
      if (S.state !== 'play') return;
      if (car.nitroT > 0) {
        smash(o, color);
        var g = Math.round(250 * totalMult());
        S.score += g;
        popup(o.x, o.d + 30, '박살! +' + fmt(g), '#ffe14d', 20);
        sfx('score');
        return;
      }
      if (S.invuln > 0) return;
      if (car.shield) {
        car.shield = false;
        smash(o, color);
        S.invuln = 0.9;
        popup(car.x, car.d + 40, '실드 방어!', '#5ff6ff', 20);
        ring(car.x, car.d, '#5ff6ff', 120, 0.5, 6);
        sfx('hit');
        return;
      }
      o.dead = true;
      burst(o.x, o.d, 26, [color, '#ff4b6b', '#ffffff'], 340, 0.7, 4);
      S.timeLeft -= penalty;
      S.hits++;
      if (S.police && o.type === 'police') S.police.hits++;
      car.speed *= 0.5;
      endDrift(false);
      breakCombo();
      S.invuln = 1.2;
      shake(14);
      flash('#ff2a4a', 0.4);
      popup(car.x, car.d + 50, '-' + penalty + '초', '#ff4b6b', 24);
      sfx('hit');
    }
    function applyItem(o) {
      var info = ITEM_INFO[o.kind];
      o.dead = true;
      if (o.kind === 'nitro') { car.nitroT = 3.5; car.speed += 120; shake(6); sfx('fever'); }
      else if (o.kind === 'shield') { car.shield = true; sfx('score'); }
      else { car.magnetT = 9; sfx('score'); }
      popup(o.x, o.d + 30, info.icon + ' ' + info.name + '!', info.color, 22);
      ring(o.x, o.d, info.color, 100, 0.5, 5);
      burst(o.x, o.d, 18, [info.color, '#ffffff'], 240, 0.6, 3);
    }

    /* ───── 업데이트 ───── */
    function steerInput() {
      if (S.state !== 'play') return 0;
      var k = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      return clamp(k + input.touchSteer, -1, 1);
    }
    function wantDrift() {
      if (S.state === 'play') return input.driftKey || input.pointer;
      if (S.state === 'ready') {
        var turn = Math.abs(angAt(car.d + 200) - angAt(car.d));
        return turn > 0.18 || (car.drifting && turn > 0.08);
      }
      return false;
    }

    function updateCar(dt) {
      var p = stageParams(S.stage);
      var steer = steerInput();
      var cx = cxAt(car.d), hw = twAt(car.d);
      var off = car.x - cx;
      var offN = off / hw;
      car.offroad = Math.abs(offN) > 1;
      var look = 150 + car.speed * 0.15;
      var laneT = steer * 0.8;
      var aheadX = cxAt(car.d + look) + laneT * twAt(car.d + look);
      var pathA = Math.atan2(aheadX - car.x, look);

      var want = wantDrift() && S.state !== 'over';
      if (!car.drifting && want && car.speed > 170 && !car.offroad) startDrift(steer);
      if (car.drifting && !want) endDrift(true);

      var targetV, rate;
      if (car.drifting) {
        if (Math.abs(steer) > 0.5 && sign(steer) !== car.driftDir && car.driftTime > 0.25) {
          // 반대 방향 조향 = 카운터 드리프트 (방향 전환)
          car.driftDir = sign(steer);
          burst(car.x, car.d - 16, 6, '#ffffff', 120, 0.4, 3, 'smoke');
        }
        targetV = pathA + car.driftDir * 0.36 + steer * 0.22;
        rate = 3.0;
        car.slip = lerp(car.slip, car.driftDir * (0.5 + Math.abs(steer) * 0.15), damp(7, dt));
      } else {
        targetV = pathA;
        rate = 1.45 + Math.abs(steer) * 0.6;
        car.slip = lerp(car.slip, 0, damp(9, dt));
      }
      if (S.state === 'over') { targetV = car.vang; }
      car.vang = approach(car.vang, clamp(targetV, -1.1, 1.1), rate * dt);
      car.ang = car.vang + car.slip;

      // 속도
      var target = p.speed;
      if (car.drifting) target *= 0.92;
      if (car.offroad) target *= 0.55;
      if (car.boostT > 0) target += 170;
      if (car.nitroT > 0) target += 260;
      if (S.fever > 0) target += 50;
      if (S.state === 'ready') target = 300;
      if (S.state === 'over') target = 0;
      car.speed = approach(car.speed, target, (car.speed < target ? 240 : 380) * dt);

      var dx = Math.sin(car.vang) * car.speed * dt;
      var dd = Math.cos(car.vang) * car.speed * dt;
      car.x += dx;
      car.d += dd;
      if (S.state === 'play') S.score += dd * 0.05 * feverMul();

      // 벽 / 오프로드
      cx = cxAt(car.d); hw = twAt(car.d);
      off = car.x - cx;
      var wall = hw + 30;
      if (Math.abs(off) > wall) {
        car.x = cx + sign(off) * (wall - 2);
        var rel = car.vang - angAt(car.d);
        car.vang = angAt(car.d) - rel * 0.4 - sign(off) * 0.15;
        car.speed *= 0.62;
        burst(car.x + sign(off) * 12, car.d, 18, ['#ffe14d', '#ffffff', '#ff8a2b'], 300, 0.5, 3);
        shake(9);
        if (S.state === 'play') {
          endDrift(false);
          if (car.shield) {
            car.shield = false;
            popup(car.x, car.d + 40, '실드 방어!', '#5ff6ff', 18);
          } else if (S.invuln <= 0) {
            S.timeLeft -= 1.5;
            S.invuln = 0.6;
            popup(car.x, car.d + 40, '벽 충돌 -1.5초', '#ff4b6b', 18);
            flash('#ff2a4a', 0.25);
          }
          sfx('hit');
        }
      }
      if (car.offroad && car.drifting) endDrift(false);
      if (car.offroad && car.speed > 120) {
        car.sparkT -= dt;
        if (car.sparkT <= 0) {
          car.sparkT = 0.05;
          burst(car.x, car.d - 18, 2, '#8a7a6a', 90, 0.5, 4, 'smoke');
        }
      }

      // 드리프트 점수
      car.edge = clamp(Math.abs(off) / hw, 0, 1);
      if (car.drifting) {
        car.driftTime += dt;
        var slipAbs = Math.abs(car.slip);
        var edgeBoost = 1 + car.edge * car.edge * 2.5;
        var sp = clamp(car.speed / 400, 0.4, 1.6);
        car.driftPts += (60 + slipAbs * 200) * edgeBoost * sp * dt;
        // 타이어 스키드 + 스파크
        var ca = Math.cos(car.ang), sa = Math.sin(car.ang);
        var rx = -sa * 16, rd = -ca * 16; // 뒤쪽 축
        var lx = ca * 11, ld = -sa * 11;
        skids.push({ x1: car.x + rx - lx, d1: car.d + rd - ld, x2: car.x + rx + lx, d2: car.d + rd + ld, life: 2.6, hue: (gtime * 90) % 360, fever: S.fever > 0 });
        if (skids.length > 420) skids.shift();
        if (Math.random() < 0.6) {
          parts.push({ x: car.x + rx + (Math.random() < 0.5 ? -lx : lx), d: car.d + rd, vx: rand(-60, 60), vd: rand(-120, -30), life: 0.45, max: 0.45, size: rand(1.5, 3), color: car.edge > 0.75 ? '#ffe14d' : '#9ff', kind: 'spark', drag: 3 });
        }
        if (Math.random() < 0.35) burst(car.x + rx, car.d + rd, 1, 'rgba(230,230,255,1)', 50, 0.7, 8, 'smoke');
      }

      // 트레일 & 잔상
      car.trail.push({ x: car.x - Math.sin(car.ang) * 20, d: car.d - Math.cos(car.ang) * 20 });
      var maxTrail = 10 + Math.floor(clamp((car.speed - 250) / 12, 0, 22)) + (S.fever > 0 ? 8 : 0);
      while (car.trail.length > maxTrail) car.trail.shift();
      car.ghostT -= dt;
      if ((car.speed > p.speed * 1.12 || S.fever > 0 || car.nitroT > 0) && car.ghostT <= 0) {
        car.ghostT = 0.045;
        ghosts.push({ x: car.x, d: car.d, ang: car.ang, life: 0.32, hue: (gtime * 200) % 360 });
        if (ghosts.length > 14) ghosts.shift();
      }
      if (car.nitroT > 0 && Math.random() < 0.8) {
        parts.push({ x: car.x - Math.sin(car.ang) * 24 + rand(-5, 5), d: car.d - Math.cos(car.ang) * 24, vx: rand(-30, 30), vd: rand(-260, -160), life: 0.3, max: 0.3, size: rand(3, 6), color: pick(['#ffe14d', '#ff8a2b', '#ffffff']), kind: 'spark', drag: 1 });
      }
    }

    function updateObjects(dt) {
      var play = S.state === 'play';
      var carLane = (car.x - cxAt(car.d)) / twAt(car.d);
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.dead) continue;
        if (o.type === 'rival') {
          o.weave += dt * 1.6;
          o.lane = o.baseLane + Math.sin(o.weave) * o.weaveAmp;
          var od = o.d;
          o.d += o.speed * dt;
          o.ang = Math.atan2(cxAt(o.d + 20) + o.lane * twAt(o.d + 20) - (cxAt(od) + o.lane * twAt(od)), Math.max(1, o.d + 20 - od));
        } else if (o.type === 'police') {
          o.siren += dt;
          if (o.d < car.d + 30) o.lane = approach(o.lane, carLane, 0.85 * dt);
          else { o.lane = approach(o.lane, o.lane >= 0 ? 1.4 : -1.4, 0.7 * dt); o.speed += 50 * dt; }
          var pd = o.d;
          o.d += o.speed * dt;
          o.ang = clamp((o.lane - (o.prevLane == null ? o.lane : o.prevLane)) * 8, -0.5, 0.5) + angAt(o.d) * 0.8;
          o.prevLane = o.lane;
          if (o.d < car.d - 520 && pd < o.d) {
            // 너무 뒤로 처짐 = 따돌림
            o.dead = true;
            if (play) { popup(car.x, car.d - 60, '따돌림!', '#5ff6ff', 16); S.score += Math.round(120 * totalMult()); }
          }
        } else if (o.type === 'item') {
          o.bob += dt * 4;
        } else if (o.type === 'coin') {
          o.spin += dt * 6;
        }

        // 위치 계산
        if (o.type === 'coin' && o.free) {
          var mdx = car.x - o.x, mdd = car.d - o.d;
          var md = Math.sqrt(mdx * mdx + mdd * mdd) || 1;
          var v = 520 + car.speed;
          o.x += mdx / md * v * dt;
          o.d += mdd / md * v * dt;
        } else if (o.type === 'cone' && o.fly) {
          o.x += o.fly.vx * dt; o.d += o.fly.vd * dt; o.fly.rot += o.fly.vr * dt;
          o.fly.life -= dt;
          if (o.fly.life <= 0) o.dead = true;
          continue;
        } else {
          o.x = cxAt(o.d) + o.lane * twAt(o.d);
        }
        if (!play) continue;

        var dx = o.x - car.x, dd = o.d - car.d;
        var adx = Math.abs(dx), add = Math.abs(dd);
        if (o.type === 'coin') {
          if (car.magnetT > 0 && !o.free && adx < 170 && add < 200) o.free = true;
          if (adx < 26 && add < 28) {
            o.dead = true;
            S.coins++;
            S.score += Math.round(10 * totalMult());
            burst(o.x, o.d, 6, ['#ffe14d', '#fff3a0'], 140, 0.35, 2.5);
            sfx('tap');
          }
        } else if (o.type === 'pad') {
          if (!o.used && adx < 36 && add < 30) {
            o.used = true;
            car.boostT = 1.4;
            car.speed += 90;
            popup(car.x, car.d + 40, 'BOOST!', '#5ff6ff', 20);
            ring(car.x, car.d, '#5ff6ff', 90, 0.4, 4);
            shake(4);
            sfx('score');
          }
        } else if (o.type === 'item') {
          if (adx < 32 && add < 34) applyItem(o);
        } else if (o.type === 'cone') {
          if (adx < 20 && add < 24) {
            o.fly = { vx: sign(dx || 1) * rand(160, 260), vd: car.speed * 0.9 + 80, rot: 0, vr: rand(-12, 12), life: 0.8 };
            burst(o.x, o.d, 10, ['#ff8a2b', '#ffffff'], 200, 0.4, 3);
            if (car.nitroT > 0 || S.invuln > 0) { sfx('tap'); continue; }
            if (car.shield) { car.shield = false; popup(car.x, car.d + 40, '실드 방어!', '#5ff6ff', 18); sfx('hit'); continue; }
            S.timeLeft -= 1;
            car.speed *= 0.8;
            endDrift(false);
            S.invuln = 0.35;
            shake(5);
            popup(car.x, car.d + 40, '콘 충돌 -1초', '#ff8a2b', 18);
            sfx('hit');
          }
        } else if (o.type === 'rival' || o.type === 'police') {
          var col = o.type === 'police' ? '#ff3b5c' : o.color;
          if (adx < 23 && add < 40) {
            hitCar(o, o.type === 'police' ? 4 : 3, col);
          } else if (o.type === 'rival' && !o.passed && dd < -42) {
            o.passed = true;
            if (adx < 52) {
              var g = Math.round(80 * totalMult());
              S.score += g;
              S.nearMiss++;
              S.comboT = Math.max(S.comboT, COMBO_WINDOW);
              popup(car.x, car.d + 40, '니어미스 +' + g, '#b46bff', 18);
              burst((o.x + car.x) / 2, car.d, 8, '#b46bff', 160, 0.4, 2.5);
              sfx('tap');
            }
          } else if (o.type === 'police' && !o.passed && dd > 42) {
            o.passed = true;
            if (adx < 52) {
              var pg = Math.round(150 * totalMult());
              S.score += pg;
              S.nearMiss++;
              popup(car.x, car.d + 40, '아슬아슬! +' + pg, '#5f8bff', 18);
              sfx('tap');
            }
          }
        }
      }
      // 정리
      var keep = [];
      for (var j = 0; j < objs.length; j++) {
        var ob = objs[j];
        if (ob.dead) continue;
        if (ob.d < car.d - 480 && ob.type !== 'police') continue;
        if (ob.type === 'police' && ob.d > car.d + 1300) continue;
        keep.push(ob);
      }
      objs = keep;
    }

    function updateFx(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        var dr = Math.exp(-p.drag * dt);
        p.vx *= dr; p.vd *= dr;
        p.x += p.vx * dt; p.d += p.vd * dt;
        if (p.kind === 'smoke') p.size += dt * 14;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.t += dt;
        if (r.t >= r.life) { rings.splice(i, 1); continue; }
        r.r = 6 + (r.max - 6) * (1 - Math.pow(1 - r.t / r.life, 3));
      }
      for (i = pops.length - 1; i >= 0; i--) {
        pops[i].t += dt;
        pops[i].d += dt * 60;
        if (pops[i].t >= pops[i].life) pops.splice(i, 1);
      }
      for (i = banners.length - 1; i >= 0; i--) {
        banners[i].t += dt;
        if (banners[i].t >= banners[i].life) banners.splice(i, 1);
      }
      for (i = skids.length - 1; i >= 0; i--) {
        skids[i].life -= dt;
        if (skids[i].life <= 0 || skids[i].d1 < car.d - 400) skids.splice(i, 1);
      }
      for (i = ghosts.length - 1; i >= 0; i--) {
        ghosts[i].life -= dt;
        if (ghosts[i].life <= 0) ghosts.splice(i, 1);
      }
      S.shake = Math.max(0, S.shake - dt * 30);
      S.flash = Math.max(0, S.flash - dt * 1.6);
    }

    function update(dt) {
      gtime += dt;
      ensureTrack(car.d + 1700);
      trimTrack(car.d - 700);

      if (S.state === 'play') {
        S.runT += dt;
        S.hintT += dt;
        S.timeLeft -= dt;
        if (S.invuln > 0) S.invuln -= dt;
        if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0 && S.combo > 0) { S.combo = 0; } }
        if (S.fever > 0) {
          S.fever -= dt;
          if (S.fever <= 0) { S.fever = 0; banner('FEVER 종료', '', '#ffb13b', 1.0); }
          if (Math.random() < 0.5) burst(car.x + rand(-W / 2, W / 2), car.d + rand(-100, 600), 1, pick(['#ff8a2b', '#ffe14d', '#ff2bd6']), 40, 0.8, 3);
        }
        if (car.boostT > 0) car.boostT -= dt;
        if (car.nitroT > 0) car.nitroT -= dt;
        if (car.magnetT > 0) car.magnetT -= dt;
        var sec = Math.ceil(S.timeLeft);
        if (S.timeLeft < 5.5 && sec !== S.lastBeep && sec > 0) { S.lastBeep = sec; sfx('tap'); }
        spawnAhead();
        updatePolice(dt);
        // 체크포인트
        if (car.d >= CHECKS[S.stage - 1]) passCheckpoint();
        if (S.timeLeft <= 0) { S.timeLeft = 0; gameOver(); }
        if (S.policeDelay > 0) {
          S.policeDelay -= dt;
          if (S.policeDelay <= 0) { S.policeDelay = 0; if (!S.police) startPolice(); }
        }
      } else if (S.state === 'over') {
        S.overT += dt;
        if (!S.resultShown && S.overT >= 1.3) { S.resultShown = true; showResults(); }
      }
      updateCar(dt);
      updateObjects(dt);
      updateFx(dt);

      // 카메라
      var camTX = car.x * 0.65 + cxAt(car.d + 260) * 0.35;
      cam.x = lerp(cam.x, camTX, damp(4, dt));
      cam.lead = lerp(cam.lead, clamp((car.speed - 330) * 0.12, -10, 60), damp(2, dt));
      cam.d = car.d + cam.lead;
    }

    function passCheckpoint() {
      var cpD = CHECKS[S.stage - 1];
      S.stage++;
      var bonus = Math.max(6, 15 - S.stage);
      S.timeLeft = Math.min(MAX_TIME, S.timeLeft + bonus);
      var g = Math.round(300 * S.stage * feverMul());
      S.score += g;
      var pal = palette(S.stage);
      var sub = '+' + bonus + '초 · +' + fmt(g) + '점';
      if (S.stage === 4) sub += ' · 🌙 야간 안개 구간';
      else if (S.stage % 4 === 1 && S.stage > 1) sub += ' · ' + pal.name;
      banner('STAGE ' + S.stage, sub, pal.a, 2.0);
      ring(car.x, cpD, pal.a, 260, 0.8, 7);
      ring(car.x, cpD, pal.b, 190, 0.6, 4);
      burst(car.x, cpD, 40, [pal.a, pal.b, '#ffffff'], 380, 0.8, 3.5);
      flash('#ffffff', 0.25);
      shake(6);
      sfx('score');
      if (stageParams(S.stage).police && !S.police) S.policeDelay = 1.6;
    }

    function gameOver() {
      if (S.state !== 'play') return;
      if (car.drifting) { car.drifting = false; car.driftPts = 0; }
      S.state = 'over';
      S.overT = 0;
      input.pointer = false; input.driftKey = false; input.touchSteer = 0;
      banner('TIME OVER', '시간 종료!', '#ff3b6b', 2.5);
      shake(10);
      flash('#ff2a4a', 0.35);
      sfx('over');
      var final = Math.floor(S.score);
      var coins = Math.floor(S.coins / 3) + (S.stage - 1) * 2 + Math.floor(final / 4000);
      coins = clamp(coins, 0, COIN_CAP);
      S.earned = coins;
      if (coins > 0) call('addCoins', coins);
      S.newBest = final > bestScore;
      if (S.newBest) bestScore = final;
      call('setBest', final);
      S.resultShown = false;
    }

    function rankText(score) {
      if (score >= 60000) return '🏆 전설의 드리프트 킹';
      if (score >= 30000) return '💎 네온 레전드';
      if (score >= 15000) return '🔥 하이웨이 에이스';
      if (score >= 6000) return '⚡ 스트리트 레이서';
      return '🚗 루키 드라이버';
    }

    function showResults() {
      if (destroyed) return;
      var final = Math.floor(S.score);
      setText(resultCard, 'rank', rankText(final));
      setText(resultCard, 'score', fmt(final) + '점');
      var bestEl = q(resultCard, 'best');
      if (bestEl) {
        bestEl.textContent = fmt(bestScore) + '점';
        if (S.newBest) {
          var tag = doc.createElement('span');
          tag.className = 'gl-ndr-new';
          tag.textContent = 'NEW!';
          bestEl.appendChild(tag);
        }
      }
      setText(resultCard, 'dist', fmt(car.d / 10) + ' m');
      setText(resultCard, 'stage', 'STAGE ' + S.stage);
      setText(resultCard, 'combo', S.maxCombo + ' 콤보');
      setText(resultCard, 'drift', fmt(S.bestDrift) + '점');
      setText(resultCard, 'near', S.nearMiss + '회');
      setText(resultCard, 'escape', S.escapes + '회');
      setText(resultCard, 'coins', '+' + S.earned + ' (최대 ' + COIN_CAP + ')');
      resultCard.hidden = false;
      var btn = resultCard.querySelector('[data-act="retry"]');
      if (btn && btn.focus) { try { btn.focus(); } catch (e) { /* 무시 */ } }
    }

    function startRun() {
      if (destroyed) return;
      startCard.hidden = true;
      resultCard.hidden = true;
      resetRun(false);
      input.pointer = false; input.driftKey = false; input.touchSteer = 0;
      banner('READY · GO!', '꾹 눌러 드리프트!', '#00f0ff', 1.6);
      sfx('tap');
      lastTs = 0;
      try { canvas.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    }

    function markPlay() {
      if (S.state === 'play' && !S.played) {
        S.played = true;
        call('addPlay');
      }
    }

    /* ───── 렌더 ───── */
    function SX(x) { return x - cam.x + W / 2; }
    function SY(d) { return CARY - (d - cam.d); }

    function drawBackground(c) {
      var pal = palette(S.stage);
      var night = S.stage >= 4;
      var g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pal.sky0);
      g.addColorStop(1, night ? '#020008' : pal.sky1);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      // 1층: 원거리 그리드
      var gs = 64;
      var oy = ((cam.d * 0.15) % gs + gs) % gs;
      var ox = ((-cam.x * 0.15) % gs + gs) % gs;
      c.strokeStyle = pal.grid + (night ? 0.07 : 0.11) + ')';
      c.lineWidth = 1;
      c.beginPath();
      var y, x;
      for (y = oy - gs; y < H; y += gs) { c.moveTo(0, y); c.lineTo(W, y); }
      for (x = ox - gs; x < W; x += gs) { c.moveTo(x, 0); c.lineTo(x, H); }
      c.stroke();
      // 2·3층: 빌딩 옥상(패럴랙스)
      for (var layer = 0; layer < 2; layer++) {
        var f = layer ? 0.62 : 0.34;
        var arr = city[layer];
        var tileW = 640, tileH = 1000;
        for (var i = 0; i < arr.length; i++) {
          var b = arr[i];
          var bx = ((b.x - cam.x * f) % tileW + tileW) % tileW - 80;
          var by = ((b.y + cam.d * f) % tileH + tileH) % tileH - 100;
          if (bx > W || by > H || bx + b.w < 0 || by + b.h < 0) continue;
          c.fillStyle = layer ? 'rgba(14,8,34,0.95)' : 'rgba(10,6,26,0.85)';
          c.fillRect(bx, by, b.w, b.h);
          c.strokeStyle = (b.hue ? pal.b : pal.a);
          c.globalAlpha = layer ? 0.55 : 0.28;
          c.lineWidth = layer ? 1.5 : 1;
          c.strokeRect(bx + 0.5, by + 0.5, b.w - 1, b.h - 1);
          c.fillStyle = pal.win;
          c.globalAlpha = layer ? 0.5 : 0.25;
          var cols = b.win;
          for (var wy = 0; wy < 2; wy++) {
            for (var wx = 0; wx < cols; wx++) {
              if ((i + wx + wy) % 3 === 0) continue;
              c.fillRect(bx + 6 + wx * ((b.w - 12) / cols), by + 6 + wy * (b.h / 2 - 4), 4, 4);
            }
          }
          c.globalAlpha = 1;
        }
      }
      // 4층: 먼지/별
      for (var k = 0; k < dust.length; k++) {
        var dp = dust[k];
        var dy = ((dp.y + cam.d * dp.z * 0.9) % H + H) % H;
        var dx = ((dp.x - cam.x * dp.z * 0.9) % W + W) % W;
        c.fillStyle = 'rgba(255,255,255,' + (0.15 + dp.z * 0.35) + ')';
        c.fillRect(dx, dy, 1.5 + dp.z, 1.5 + dp.z + (car.speed > 400 ? dp.z * 6 : 0));
      }
    }

    function drawRoad(c) {
      var pal = palette(S.stage);
      var d0 = Math.floor((cam.d - (H - CARY) - 60) / STEP) * STEP;
      var d1 = cam.d + CARY + 60;
      var L = [], R = [], D = [], d;
      for (d = d0; d <= d1; d += STEP * 2) {
        var cx = cxAt(d), hw = twAt(d);
        L.push(SX(cx - hw)); R.push(SX(cx + hw)); D.push(d);
      }
      var n = D.length, i;
      // 갓길 그림자
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath();
      for (i = 0; i < n; i++) { if (i === 0) c.moveTo(L[i] - 34, SY(D[i])); else c.lineTo(L[i] - 34, SY(D[i])); }
      for (i = n - 1; i >= 0; i--) c.lineTo(R[i] + 34, SY(D[i]));
      c.closePath();
      c.fill();
      // 노면
      c.fillStyle = pal.road;
      c.beginPath();
      for (i = 0; i < n; i++) { if (i === 0) c.moveTo(L[i], SY(D[i])); else c.lineTo(L[i], SY(D[i])); }
      for (i = n - 1; i >= 0; i--) c.lineTo(R[i], SY(D[i]));
      c.closePath();
      c.fill();
      // 럼블 스트립
      for (i = 0; i < n - 1; i++) {
        var alt = Math.floor(D[i] / 60) % 2 === 0;
        c.strokeStyle = alt ? 'rgba(255,255,255,0.55)' : pal.b;
        c.lineWidth = 6;
        c.beginPath(); c.moveTo(L[i] + 3, SY(D[i])); c.lineTo(L[i + 1] + 3, SY(D[i + 1])); c.stroke();
        c.strokeStyle = alt ? 'rgba(255,255,255,0.55)' : pal.a;
        c.beginPath(); c.moveTo(R[i] - 3, SY(D[i])); c.lineTo(R[i + 1] - 3, SY(D[i + 1])); c.stroke();
      }
      // 네온 엣지(글로우 2패스)
      var feverHue = S.fever > 0 ? 'hsl(' + ((gtime * 220) % 360) + ',100%,60%)' : null;
      for (var pass = 0; pass < 2; pass++) {
        c.lineWidth = pass ? 2.5 : 10;
        c.globalAlpha = pass ? 1 : 0.22;
        c.strokeStyle = feverHue || pal.a;
        c.beginPath();
        for (i = 0; i < n; i++) { if (i === 0) c.moveTo(L[i], SY(D[i])); else c.lineTo(L[i], SY(D[i])); }
        c.stroke();
        c.strokeStyle = feverHue || pal.b;
        c.beginPath();
        for (i = 0; i < n; i++) { if (i === 0) c.moveTo(R[i], SY(D[i])); else c.lineTo(R[i], SY(D[i])); }
        c.stroke();
      }
      c.globalAlpha = 1;
      // 중앙 점선
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.lineWidth = 3;
      c.beginPath();
      for (d = Math.floor(d0 / 80) * 80; d <= d1; d += 80) {
        c.moveTo(SX(cxAt(d)), SY(d));
        c.lineTo(SX(cxAt(d + 36)), SY(d + 36));
      }
      c.stroke();
      // 가로등 기둥 (속도감)
      for (d = Math.floor(d0 / 160) * 160; d <= d1; d += 160) {
        var cxl = cxAt(d), hwl = twAt(d);
        for (var s = -1; s <= 1; s += 2) {
          var px = SX(cxl + s * (hwl + 46)), py = SY(d);
          c.fillStyle = s < 0 ? pal.a : pal.b;
          c.globalAlpha = 0.18;
          c.beginPath(); c.arc(px, py, 16, 0, Math.PI * 2); c.fill();
          c.globalAlpha = 1;
          c.beginPath(); c.arc(px, py, 4, 0, Math.PI * 2); c.fill();
        }
      }
      // 체크포인트 게이트
      var cp = CHECKS[S.stage - 1];
      if (cp > d0 && cp < d1) {
        var gx = cxAt(cp), gw = twAt(cp), gy = SY(cp);
        var sq = 12, cnt = Math.ceil(gw * 2 / sq);
        for (var k = 0; k < cnt; k++) {
          c.fillStyle = k % 2 ? '#ffffff' : '#111111';
          c.fillRect(SX(gx - gw) + k * sq, gy - 6, sq, 6);
          c.fillStyle = k % 2 ? '#111111' : '#ffffff';
          c.fillRect(SX(gx - gw) + k * sq, gy, sq, 6);
        }
        var pul = 0.5 + 0.5 * Math.sin(gtime * 8);
        c.fillStyle = pal.a;
        c.globalAlpha = 0.5 + pul * 0.5;
        c.fillRect(SX(gx - gw) - 10, gy - 14, 8, 28);
        c.fillRect(SX(gx + gw) + 2, gy - 14, 8, 28);
        c.globalAlpha = 1;
        c.font = '900 18px ' + FONT;
        c.textAlign = 'center';
        c.fillStyle = '#ffffff';
        c.fillText('CHECKPOINT', SX(gx), gy - 14);
      }
    }

    function drawSkids(c) {
      c.lineCap = 'round';
      for (var i = 0; i < skids.length; i++) {
        var s = skids[i];
        var a = clamp(s.life / 2.6, 0, 1);
        c.strokeStyle = s.fever ? 'hsla(' + s.hue + ',100%,60%,' + (a * 0.55) + ')' : 'rgba(150,240,255,' + (a * 0.35) + ')';
        c.lineWidth = 4;
        c.fillStyle = c.strokeStyle;
        c.fillRect(SX(s.x1) - 2, SY(s.d1) - 2, 4, 4);
        c.fillRect(SX(s.x2) - 2, SY(s.d2) - 2, 4, 4);
      }
      c.lineCap = 'butt';
    }

    function drawObjects(c) {
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        var x = SX(o.x), y = SY(o.d);
        if (y < -60 || y > H + 60 || x < -60 || x > W + 60) continue;
        if (o.type === 'coin') {
          var sc = Math.abs(Math.cos(o.spin));
          c.fillStyle = 'rgba(255,225,77,0.25)';
          c.beginPath(); c.arc(x, y, 13, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#ffd23f';
          c.beginPath(); c.ellipse(x, y, Math.max(1.5, 8 * sc), 8, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#fff6b0';
          c.fillRect(x - 1, y - 4, 2, 8);
        } else if (o.type === 'pad') {
          var ph = (gtime * 3) % 1;
          c.save();
          c.translate(x, y);
          c.rotate(angAt(o.d));
          c.fillStyle = 'rgba(0,240,255,0.12)';
          c.fillRect(-28, -26, 56, 52);
          c.strokeStyle = o.used ? 'rgba(0,240,255,0.3)' : '#5ff6ff';
          c.lineWidth = 4;
          for (var k = 0; k < 3; k++) {
            var cy = 16 - k * 15 - ph * 15;
            c.globalAlpha = o.used ? 0.3 : (0.4 + 0.6 * ((k + ph) / 3));
            c.beginPath(); c.moveTo(-18, cy + 8); c.lineTo(0, cy - 4); c.lineTo(18, cy + 8); c.stroke();
          }
          c.globalAlpha = 1;
          c.restore();
        } else if (o.type === 'item') {
          var info = ITEM_INFO[o.kind];
          var by = y + Math.sin(o.bob) * 3;
          c.fillStyle = info.color;
          c.globalAlpha = 0.25 + 0.15 * Math.sin(o.bob * 2);
          c.beginPath(); c.arc(x, by, 22, 0, Math.PI * 2); c.fill();
          c.globalAlpha = 1;
          c.strokeStyle = info.color;
          c.lineWidth = 2.5;
          c.beginPath();
          for (var h = 0; h < 6; h++) {
            var a = h / 6 * Math.PI * 2 + gtime;
            if (h === 0) c.moveTo(x + Math.cos(a) * 16, by + Math.sin(a) * 16);
            else c.lineTo(x + Math.cos(a) * 16, by + Math.sin(a) * 16);
          }
          c.closePath();
          c.stroke();
          c.font = '18px ' + FONT;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(info.icon, x, by + 1);
          c.textBaseline = 'alphabetic';
        } else if (o.type === 'cone') {
          c.save();
          c.translate(x, y);
          if (o.fly) { c.rotate(o.fly.rot); c.globalAlpha = clamp(o.fly.life / 0.8, 0, 1); }
          c.fillStyle = 'rgba(255,138,43,0.25)';
          c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#ff8a2b';
          c.beginPath(); c.arc(0, 0, 8, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#ffffff';
          c.lineWidth = 2;
          c.beginPath(); c.arc(0, 0, 5, 0, Math.PI * 2); c.stroke();
          c.restore();
        } else if (o.type === 'rival') {
          drawCarShape(c, x, y, o.ang, o.color, o.color, 1);
        } else if (o.type === 'police') {
          drawCarShape(c, x, y, o.ang, '#e8eef8', '#2a6bff', 1, { siren: o.siren });
        }
      }
      // 화면 아래(후방) 경찰 경고
      for (var j = 0; j < objs.length; j++) {
        var po = objs[j];
        if (po.type !== 'police') continue;
        var py = SY(po.d);
        if (py > H - 10 && py < H + 520) {
          var px = clamp(SX(po.x), 20, W - 20);
          var on = Math.floor(gtime * 8) % 2 === 0;
          c.fillStyle = on ? '#ff2a4a' : '#2a6bff';
          c.globalAlpha = clamp(1 - (py - H) / 520, 0.3, 1);
          c.beginPath(); c.moveTo(px, H - 44); c.lineTo(px - 14, H - 20); c.lineTo(px + 14, H - 20); c.closePath(); c.fill();
          c.font = 'bold 12px ' + FONT;
          c.textAlign = 'center';
          c.fillText('🚨', px, H - 50);
          c.globalAlpha = 1;
        }
      }
    }

    function trailColor(i, n) {
      if (S.fever > 0) return 'hsl(' + ((gtime * 300 + i * 25) % 360) + ',100%,62%)';
      if (car.nitroT > 0) return i % 2 ? '#ffe14d' : '#ff8a2b';
      var pal = palette(S.stage);
      return S.combo >= 4 ? pal.b : pal.a;
    }

    function drawCarAndTrail(c) {
      var n = car.trail.length, i;
      var widthBase = 4 + clamp((car.speed - 250) / 60, 0, 6) + Math.min(S.combo, 10) * 0.4;
      for (i = 1; i < n; i++) {
        var a = car.trail[i - 1], b = car.trail[i];
        var t = i / n;
        c.strokeStyle = trailColor(i, n);
        c.globalAlpha = t * 0.7;
        c.lineWidth = widthBase * t;
        c.beginPath(); c.moveTo(SX(a.x), SY(a.d)); c.lineTo(SX(b.x), SY(b.d)); c.stroke();
      }
      c.globalAlpha = 1;
      for (i = 0; i < ghosts.length; i++) {
        var g = ghosts[i];
        drawCarShape(c, SX(g.x), SY(g.d), g.ang, 'hsl(' + g.hue + ',100%,60%)', '#fff', clamp(g.life / 0.32, 0, 1) * 0.35, { ghost: true });
      }
      var cx = SX(car.x), cy = SY(car.d);
      var blink = S.invuln > 0 && Math.floor(gtime * 16) % 2 === 0;
      if (!blink) {
        var body = S.fever > 0 ? 'hsl(' + ((gtime * 200) % 360) + ',100%,62%)' : '#ff2bd6';
        drawCarShape(c, cx, cy, car.ang, body, car.nitroT > 0 ? '#ffe14d' : '#00f0ff', 1);
      }
      if (car.shield) {
        c.strokeStyle = '#5ff6ff';
        c.globalAlpha = 0.55 + 0.25 * Math.sin(gtime * 6);
        c.lineWidth = 3;
        c.beginPath(); c.arc(cx, cy, 34, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = 0.12;
        c.fillStyle = '#5ff6ff';
        c.fill();
        c.globalAlpha = 1;
      }
      if (car.magnetT > 0) {
        c.strokeStyle = '#ff5fd2';
        c.globalAlpha = 0.3;
        c.lineWidth = 1.5;
        var mr = 40 + ((gtime * 90) % 120);
        c.beginPath(); c.arc(cx, cy, mr, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = 1;
      }
      // 드리프트 라이브 미터
      if (car.drifting && S.state === 'play' && car.driftTime > 0.15) {
        var pts = Math.round(car.driftPts * totalMult());
        c.font = '900 18px ' + FONT;
        c.textAlign = 'center';
        c.fillStyle = car.edge > 0.75 ? '#ffe14d' : '#ffffff';
        c.fillText('DRIFT ' + fmt(pts), cx, cy - 50);
        if (car.edge > 0.6) {
          c.font = 'bold 12px ' + FONT;
          c.fillStyle = '#ffe14d';
          c.fillText('EDGE ×' + (1 + car.edge * car.edge * 2.5).toFixed(1), cx, cy - 34);
        }
        var bw = 60, fill = clamp(car.driftTime / 3, 0, 1);
        c.fillStyle = 'rgba(255,255,255,0.18)';
        c.fillRect(cx - bw / 2, cy + 36, bw, 4);
        c.fillStyle = fill >= 0.8 ? '#ff2bd6' : (fill > 0.45 ? '#ffe14d' : '#00f0ff');
        c.fillRect(cx - bw / 2, cy + 36, bw * fill, 4);
      }
    }

    function drawFx(c) {
      var i;
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        var x = SX(p.x), y = SY(p.d);
        if (p.kind === 'smoke') {
          c.globalAlpha = a * 0.18;
          c.fillStyle = p.color;
          c.beginPath(); c.arc(x, y, p.size, 0, Math.PI * 2); c.fill();
        } else {
          c.globalAlpha = a;
          c.fillStyle = p.color;
          c.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
        }
      }
      c.globalAlpha = 1;
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        c.strokeStyle = r.color;
        c.globalAlpha = clamp(1 - r.t / r.life, 0, 1);
        c.lineWidth = r.w;
        c.beginPath(); c.arc(SX(r.x), SY(r.d), r.r, 0, Math.PI * 2); c.stroke();
      }
      c.globalAlpha = 1;
      c.textAlign = 'center';
      for (i = 0; i < pops.length; i++) {
        var pp = pops[i];
        var pa = clamp(1 - pp.t / pp.life, 0, 1);
        var scl = pp.t < 0.12 ? 0.6 + pp.t / 0.12 * 0.5 : 1.1 - Math.min(0.1, (pp.t - 0.12));
        c.globalAlpha = pa;
        c.font = '900 ' + Math.round(pp.size * scl) + 'px ' + FONT;
        c.fillStyle = 'rgba(0,0,0,0.5)';
        c.fillText(pp.text, SX(pp.x) + 2, SY(pp.d) + 2);
        c.fillStyle = pp.color;
        c.fillText(pp.text, SX(pp.x), SY(pp.d));
      }
      c.globalAlpha = 1;
    }

    function drawFog(c) {
      var fog = stageParams(S.stage).fog;
      if (fog <= 0) return;
      var cx = SX(car.x), cy = SY(car.d);
      var g = c.createRadialGradient(cx, cy - 140, 50, cx, cy - 140, 440);
      g.addColorStop(0, 'rgba(3,0,12,0)');
      g.addColorStop(0.5, 'rgba(3,0,12,' + (fog * 0.55).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(3,0,12,' + fog.toFixed(3) + ')');
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      // 헤드라이트(가산 합성)
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.translate(cx, cy);
      c.rotate(car.ang);
      var hg = c.createLinearGradient(0, -22, 0, -330);
      hg.addColorStop(0, 'rgba(255,245,200,0.22)');
      hg.addColorStop(1, 'rgba(255,245,200,0)');
      c.fillStyle = hg;
      c.beginPath();
      c.moveTo(-10, -22); c.lineTo(-120, -330); c.lineTo(120, -330); c.lineTo(10, -22);
      c.closePath();
      c.fill();
      c.restore();
    }

    function drawHUD(c) {
      var pal = palette(S.stage);
      // 상단 바
      var tg = c.createLinearGradient(0, 0, 0, 92);
      tg.addColorStop(0, 'rgba(5,1,15,0.85)');
      tg.addColorStop(1, 'rgba(5,1,15,0)');
      c.fillStyle = tg;
      c.fillRect(0, 0, W, 92);
      // 시간
      var low = S.timeLeft < 6;
      var tb = low && Math.floor(gtime * 6) % 2 === 0;
      c.textAlign = 'left';
      c.font = '900 24px ' + FONT;
      c.fillStyle = tb ? '#ff4b6b' : '#ffffff';
      c.fillText('⏱ ' + S.timeLeft.toFixed(1), 14, 34);
      c.fillStyle = 'rgba(255,255,255,0.15)';
      c.fillRect(14, 44, 130, 6);
      c.fillStyle = low ? '#ff4b6b' : pal.a;
      c.fillRect(14, 44, 130 * clamp(S.timeLeft / MAX_TIME, 0, 1), 6);
      // 점수
      c.textAlign = 'center';
      c.font = '900 30px ' + FONT;
      c.fillStyle = '#ffffff';
      c.fillText(fmt(S.score), W / 2, 38);
      c.font = 'bold 11px ' + FONT;
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillText('SCORE', W / 2, 54);
      // 스테이지 + 진행도
      c.textAlign = 'right';
      c.font = '900 18px ' + FONT;
      c.fillStyle = pal.a;
      c.fillText('STAGE ' + S.stage, W - 14, 32);
      var s0 = stageStart(S.stage), s1 = CHECKS[S.stage - 1];
      var prog = clamp((car.d - s0) / (s1 - s0), 0, 1);
      c.fillStyle = 'rgba(255,255,255,0.15)';
      c.fillRect(W - 124, 44, 110, 6);
      c.fillStyle = pal.b;
      c.fillRect(W - 124, 44, 110 * prog, 6);
      c.font = 'bold 10px ' + FONT;
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillText('🚩 ' + Math.max(0, Math.round((s1 - car.d) / 10)) + 'm', W - 14, 64);
      // 콤보
      if (S.combo > 0) {
        c.textAlign = 'center';
        var pulse = 1 + Math.max(0, 0.25 - (COMBO_WINDOW - S.comboT)) * 1.2;
        c.font = '900 ' + Math.round(20 * pulse) + 'px ' + FONT;
        c.fillStyle = S.fever > 0 ? '#ff8a2b' : '#ffe14d';
        c.fillText(S.combo + ' COMBO  ×' + totalMult().toFixed(2), W / 2, 80);
        c.fillStyle = 'rgba(255,255,255,0.15)';
        c.fillRect(W / 2 - 60, 87, 120, 3);
        c.fillStyle = S.fever > 0 ? '#ff8a2b' : '#ffe14d';
        c.fillRect(W / 2 - 60, 87, 120 * clamp(S.comboT / COMBO_WINDOW, 0, 1), 3);
        if (S.fever <= 0) {
          c.font = 'bold 10px ' + FONT;
          c.fillStyle = 'rgba(255,255,255,0.55)';
          c.fillText('FEVER까지 ' + Math.max(0, S.nextFever - S.combo), W / 2, 102);
        }
      }
      // 피버 게이지
      if (S.fever > 0) {
        c.textAlign = 'center';
        c.font = '900 15px ' + FONT;
        c.fillStyle = 'hsl(' + ((gtime * 300) % 360) + ',100%,65%)';
        c.fillText('🔥 FEVER ×' + FEVER_MUL + '  ' + S.fever.toFixed(1) + 's', W / 2, 104);
      }
      // 속도계
      var sx = 54, sy = H - 52;
      var frac = clamp(car.speed / 820, 0, 1);
      c.lineWidth = 6;
      c.strokeStyle = 'rgba(255,255,255,0.15)';
      c.beginPath(); c.arc(sx, sy, 34, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
      c.strokeStyle = car.nitroT > 0 ? '#ffe14d' : (car.boostT > 0 ? '#5ff6ff' : pal.a);
      c.beginPath(); c.arc(sx, sy, 34, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * frac)); c.stroke();
      c.textAlign = 'center';
      c.font = '900 18px ' + FONT;
      c.fillStyle = '#ffffff';
      c.fillText(String(Math.round(car.speed * 0.42)), sx, sy + 6);
      c.font = 'bold 9px ' + FONT;
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillText('km/h', sx, sy + 20);
      // 아이템 슬롯
      var slots = [];
      if (car.nitroT > 0) slots.push({ k: 'nitro', f: car.nitroT / 3.5 });
      if (car.magnetT > 0) slots.push({ k: 'magnet', f: car.magnetT / 9 });
      if (car.shield) slots.push({ k: 'shield', f: 1 });
      for (var i = 0; i < slots.length; i++) {
        var info = ITEM_INFO[slots[i].k];
        var ix = W - 34 - i * 50, iy = H - 46;
        c.fillStyle = 'rgba(10,4,28,0.75)';
        c.beginPath(); c.arc(ix, iy, 20, 0, Math.PI * 2); c.fill();
        c.strokeStyle = info.color;
        c.lineWidth = 3;
        c.beginPath(); c.arc(ix, iy, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(slots[i].f, 0, 1)); c.stroke();
        c.font = '17px ' + FONT;
        c.textBaseline = 'middle';
        c.fillText(info.icon, ix, iy + 1);
        c.textBaseline = 'alphabetic';
      }
      // 경찰 웨이브 표시
      if (S.police) {
        var on = Math.floor(gtime * 5) % 2 === 0;
        c.font = '900 14px ' + FONT;
        c.textAlign = 'center';
        c.fillStyle = on ? '#ff3b5c' : '#5f8bff';
        c.fillText('🚨 추격 중 ' + Math.max(0, S.police.t).toFixed(0) + 's', W / 2, H - 22);
      }
      // 초반 튜토리얼 힌트
      if (S.state === 'play' && !S.drifted && S.hintT > 1.5) {
        var ha = 0.6 + 0.4 * Math.sin(gtime * 5);
        c.globalAlpha = ha;
        c.fillStyle = 'rgba(10,4,28,0.8)';
        rr(c, W / 2 - 130, H - 150, 260, 40, 20); c.fill();
        c.strokeStyle = '#00f0ff';
        c.lineWidth = 2;
        rr(c, W / 2 - 130, H - 150, 260, 40, 20); c.stroke();
        c.font = '900 16px ' + FONT;
        c.textAlign = 'center';
        c.fillStyle = '#ffffff';
        c.fillText('🖐️ 커브에서 꾹 눌러 드리프트!', W / 2, H - 124);
        c.globalAlpha = 1;
      }
    }

    function drawBanners(c) {
      c.textAlign = 'center';
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var t = b.t / b.life;
        var a = t < 0.1 ? t / 0.1 : (t > 0.8 ? (1 - t) / 0.2 : 1);
        var slide = t < 0.1 ? (1 - t / 0.1) * 60 : 0;
        var y = 250 + i * 70;
        c.globalAlpha = clamp(a, 0, 1) * 0.75;
        c.fillStyle = 'rgba(5,1,15,0.85)';
        c.fillRect(0, y - 36, W, b.sub ? 58 : 44);
        c.globalAlpha = clamp(a, 0, 1);
        c.fillStyle = b.color;
        c.fillRect(0, y - 36, W, 2);
        c.fillRect(0, y + (b.sub ? 20 : 6), W, 2);
        c.font = '900 30px ' + FONT;
        c.fillStyle = '#ffffff';
        c.fillText(b.text, W / 2 + slide, y - 4);
        if (b.sub) {
          c.font = 'bold 14px ' + FONT;
          c.fillStyle = b.color;
          c.fillText(b.sub, W / 2 - slide, y + 14);
        }
      }
      c.globalAlpha = 1;
    }

    function drawFeverBorder(c) {
      if (S.fever <= 0 && car.nitroT <= 0) return;
      var hue = (gtime * 260) % 360;
      var pulse = 0.5 + 0.5 * Math.sin(gtime * 10);
      var fever = S.fever > 0;
      for (var k = 0; k < 3; k++) {
        c.strokeStyle = fever ? 'hsl(' + ((hue + k * 40) % 360) + ',100%,60%)' : '#ffe14d';
        c.globalAlpha = (0.65 - k * 0.2) * (0.6 + pulse * 0.4) * (fever ? 1 : 0.5);
        c.lineWidth = 6 + k * 8;
        c.strokeRect(0, 0, W, H);
      }
      c.globalAlpha = 1;
      if (fever) {
        var vg = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.7);
        vg.addColorStop(0, 'rgba(255,120,40,0)');
        vg.addColorStop(1, 'rgba(255,90,40,' + (0.12 + pulse * 0.08).toFixed(3) + ')');
        c.fillStyle = vg;
        c.fillRect(0, 0, W, H);
      }
    }

    function render() {
      if (!ctx) return;
      var c = ctx;
      c.setTransform(viewScale, 0, 0, viewScale, 0, 0);
      c.save();
      if (S.shake > 0.05 && !paused) {
        c.translate(rand(-S.shake, S.shake), rand(-S.shake, S.shake));
      }
      drawBackground(c);
      drawRoad(c);
      drawSkids(c);
      drawObjects(c);
      drawCarAndTrail(c);
      drawFx(c);
      drawFog(c);
      c.restore();
      drawFeverBorder(c);
      if (S.state !== 'ready') drawHUD(c);
      drawBanners(c);
      if (S.flash > 0) {
        c.globalAlpha = S.flash;
        c.fillStyle = S.flashColor;
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
      }
      if (paused) {
        c.fillStyle = 'rgba(5,1,15,0.6)';
        c.fillRect(0, 0, W, H);
        c.textAlign = 'center';
        c.font = '900 34px ' + FONT;
        c.fillStyle = '#ffffff';
        c.fillText('⏸ 일시정지', W / 2, H / 2);
      }
    }

    /* ───── 루프 ───── */
    var rafFn = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;
    var cafFn = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : null;
    function frame(ts) {
      raf = 0;
      if (destroyed) return;
      schedule();
      if (typeof ts !== 'number') ts = Date.now();
      var dt = lastTs ? (ts - lastTs) / 1000 : 1 / 60;
      lastTs = ts;
      if (!(dt > 0)) dt = 1 / 60;
      if (dt > 0.05) dt = 0.05;
      checkResize();
      if (!paused) update(dt);
      render();
    }
    var fallbackTimer = 0;
    function schedule() {
      if (destroyed) return;
      if (rafFn) raf = rafFn(frame);
      else fallbackTimer = setTimeout(function () { fallbackTimer = 0; frame(Date.now()); }, 16);
    }

    /* ───── 입력 ───── */
    function typingTarget() {
      var ae = doc.activeElement;
      if (!ae) return false;
      var tag = (ae.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable === true;
    }
    function toVirtualX(e) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      if (!rect || !rect.width) return W / 2;
      return (e.clientX - rect.left) / rect.width * W;
    }
    function onPointerDown(e) {
      if (paused || destroyed) return;
      if (S.state !== 'play') return;
      if (e.button != null && e.button > 0) return;
      if (e.cancelable && e.preventDefault) e.preventDefault();
      input.pointer = true;
      input.pid = e.pointerId;
      input.startX = toVirtualX(e);
      input.touchSteer = 0;
      try { if (canvas.setPointerCapture && e.pointerId != null) canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      markPlay();
    }
    function onPointerMove(e) {
      if (paused || !input.pointer) return;
      if (input.pid != null && e.pointerId != null && e.pointerId !== input.pid) return;
      var vx = toVirtualX(e);
      var range = 70;
      var dx = vx - input.startX;
      if (dx > range) { input.startX = vx - range; dx = range; }
      if (dx < -range) { input.startX = vx + range; dx = -range; }
      input.touchSteer = clamp(dx / range, -1, 1);
    }
    function onPointerUp(e) {
      if (input.pid != null && e && e.pointerId != null && e.pointerId !== input.pid) return;
      input.pointer = false;
      input.pid = null;
      input.touchSteer = 0;
    }
    function keyName(e) { return e.code || e.key || ''; }
    function onKeyDown(e) {
      if (destroyed || typingTarget()) return;
      var k = keyName(e);
      var key = e.key || '';
      if ((k === 'Enter' || key === 'Enter' || k === 'NumpadEnter') && !paused) {
        if (S.state === 'ready' && !startCard.hidden) { e.preventDefault(); startRun(); return; }
        if (S.state === 'over' && !resultCard.hidden) { e.preventDefault(); startRun(); return; }
      }
      if (paused || S.state !== 'play') return;
      var handled = true;
      if (k === 'Space' || key === ' ' || k === 'ShiftLeft' || k === 'ShiftRight' || key === 'Shift') input.driftKey = true;
      else if (k === 'ArrowLeft' || k === 'KeyA' || key === 'ArrowLeft' || key === 'a' || key === 'A') input.left = true;
      else if (k === 'ArrowRight' || k === 'KeyD' || key === 'ArrowRight' || key === 'd' || key === 'D') input.right = true;
      else if (k === 'ArrowUp' || k === 'ArrowDown') handled = true;
      else handled = false;
      if (handled) {
        if (e.preventDefault) e.preventDefault();
        markPlay();
      }
    }
    function onKeyUp(e) {
      if (destroyed) return;
      var k = keyName(e);
      var key = e.key || '';
      if (k === 'Space' || key === ' ' || k === 'ShiftLeft' || k === 'ShiftRight' || key === 'Shift') input.driftKey = false;
      else if (k === 'ArrowLeft' || k === 'KeyA' || key === 'ArrowLeft' || key === 'a' || key === 'A') input.left = false;
      else if (k === 'ArrowRight' || k === 'KeyD' || key === 'ArrowRight' || key === 'd' || key === 'D') input.right = false;
    }
    function clearInput() {
      input.left = false; input.right = false; input.driftKey = false;
      input.pointer = false; input.pid = null; input.touchSteer = 0;
    }
    function onBlur() { clearInput(); }
    function onContext(e) { if (e.preventDefault) e.preventDefault(); }
    function onCardClick(e) {
      var t = e.target;
      while (t && t !== wrap && !(t.getAttribute && t.getAttribute('data-act'))) t = t.parentNode;
      if (!t || t === wrap || !t.getAttribute) return;
      var act = t.getAttribute('data-act');
      if ((act === 'start' || act === 'retry') && !paused) startRun();
    }
    function onResize() { lastRW = -1; checkResize(); }

    on(canvas, 'pointerdown', onPointerDown);
    on(canvas, 'contextmenu', onContext);
    on(window, 'pointermove', onPointerMove);
    on(window, 'pointerup', onPointerUp);
    on(window, 'pointercancel', onPointerUp);
    on(window, 'keydown', onKeyDown);
    on(window, 'keyup', onKeyUp);
    on(window, 'blur', onBlur);
    on(window, 'resize', onResize);
    on(startCard, 'click', onCardClick);
    on(resultCard, 'click', onCardClick);

    function onPause(p) {
      paused = !!p;
      lastTs = 0;
      clearInput();
    }
    if (typeof api.setPauseHandler === 'function') {
      try { api.setPauseHandler(onPause); } catch (e1) { /* 무시 */ }
    }

    /* 시작: 데모 주행 + 시작 카드 */
    resetRun(true);
    checkResize();
    render();
    schedule();

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (raf && cafFn) cafFn(raf);
      raf = 0;
      if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = 0; }
      for (var j = 0; j < listeners.length; j++) {
        var l = listeners[j];
        try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) { /* 무시 */ }
      }
      listeners.length = 0;
      if (typeof api.setPauseHandler === 'function') {
        try { api.setPauseHandler(null); } catch (e2) { /* 무시 */ }
      }
      if (style.parentNode) style.parentNode.removeChild(style);
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      objs = []; parts = []; rings = []; pops = []; banners = []; skids = []; ghosts = [];
    }

    return { destroy: destroy };
  }

  /* ───────────────────────── 등록 ───────────────────────── */
  var def = {
    id: ID,
    title: '네온 추격 드리프트',
    icon: '🚓',
    genre: 'action',
    badge: '경찰 추격 레이싱',
    isNew: false,
    accent: '#00f0ff',
    desc: '경찰을 따돌리며 네온 도심을 질주! 가장자리 드리프트로 콤보를 쌓고 체크포인트를 통과해 도주하세요. 니트로·실드·자석 아이템과 FEVER 질주.',
    keywords: '네온 추격 드리프트 경찰 추격전 레이싱 드리프트 자동차 질주 도주 카체이스 racing drift police chase',
    best: function (v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  };
  if (window.GameLand && typeof window.GameLand.register === 'function') {
    window.GameLand.register(def);
  }
})();
