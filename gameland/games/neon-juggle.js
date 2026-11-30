/* 🤹 네온 서커스 저글링 — GameLand module (id: neon-juggle)
 * 물리 저글링: 중력으로 떨어지는 네온 공·곤봉·횃불을 탭하거나 손으로 받아 다시 띄워라.
 * v3.8 밸런스: 1스테이지 중력 0.90배 · 출현 간격 1.1s→0.85s · 받기 판정 폭 +30px · 클리어 토스 10회
 * 가상 해상도 480×854, 단일 IIFE, window.GameLand.register 만 사용.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  /* ───────────────────────── 상수 ───────────────────────── */
  var ID = 'neon-juggle';
  var W = 480, H = 854;
  var GRAV = 900;                // 기본 중력(px/s²)
  var HAND_Y = 768;              // 손(패들) 높이
  var HAND_W = 128;              // 손 폭
  var FLOOR_Y = 836;             // 무대 바닥 — 여기에 닿으면 실수
  var PZ_TOP = 590;              // 퍼펙트 존 상단
  var PZ_BOT = 748;              // 퍼펙트 존 하단
  var TAP_MIN_Y = 250;           // 이보다 높이 있는 물체는 탭 불가(너무 이름)
  var COIN_CAP = 40;             // 한 판 최대 코인
  var FEVER_DUR = 8;             // 피버 지속(초)
  var FEVER_MUL = 2.5;           // 피버 배수
  var FIRST_FEVER = 10;          // 첫 피버 콤보
  var START_LIVES = 3;
  var MAX_LIVES = 5;
  var BOSS_EVERY = 5;
  var FONT = "'Pretendard','Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif";

  // 오브젝트 종류 — g: 중력 배수, toss: 토스 힘 배수, wall: 벽 반발, pts: 기본 점수
  var TYPES = {
    ball:   { name: '네온 공',   r: 21, g: 1.0,  toss: 1.0,  wall: 0.75, pts: 10, color: '#00f0ff', glow: '#7af9ff', spin: 0 },
    club:   { name: '곤봉',      r: 24, g: 1.05, toss: 1.0,  wall: 0.6,  pts: 12, color: '#ff2bd6', glow: '#ff8fe8', spin: 7 },
    torch:  { name: '횃불',      r: 22, g: 1.1,  toss: 1.0,  wall: 0.6,  pts: 15, color: '#ff8a2b', glow: '#ffd08a', spin: 5 },
    bouncy: { name: '탱탱볼',    r: 17, g: 0.9,  toss: 1.15, wall: 1.0,  pts: 12, color: '#7dff3b', glow: '#c4ff9a', spin: 0 },
    pin:    { name: '볼링핀',    r: 26, g: 1.45, toss: 0.84, wall: 0.4,  pts: 25, color: '#ffe14d', glow: '#fff1a8', spin: 3 },
    bomb:   { name: '폭탄',      r: 20, g: 1.15, toss: 1.0,  wall: 0.7,  pts: 0,  color: '#ff3b5c', glow: '#ff8a9c', spin: 2 },
    star:   { name: '보너스 별', r: 20, g: 0.5,  toss: 1.0,  wall: 0.9,  pts: 150, color: '#ffe14d', glow: '#fffbe0', spin: 2 }
  };
  var PALETTES = [
    { name: '핑크 빅탑',   a: '#ff2bd6', b: '#00f0ff', bg0: '#1a0030', bg1: '#06010f', stripe: 'rgba(255,43,214,' },
    { name: '시안 서커스', a: '#00f0ff', b: '#ffe14d', bg0: '#001a2e', bg1: '#02060f', stripe: 'rgba(0,240,255,' },
    { name: '선셋 링',     a: '#ff8a2b', b: '#ff2bd6', bg0: '#2a0816', bg1: '#0c0207', stripe: 'rgba(255,138,43,' },
    { name: '애시드 쇼',   a: '#7dff3b', b: '#c86bff', bg0: '#04200e', bg1: '#020a05', stripe: 'rgba(125,255,59,' },
    { name: '퍼플 매직',   a: '#c86bff', b: '#7dff3b', bg0: '#160430', bg1: '#06010f', stripe: 'rgba(200,107,255,' }
  ];

  /* ───────────────────────── 유틸 ───────────────────────── */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function damp(rate, dt) { return 1 - Math.exp(-rate * dt); }
  function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function isBossStage(st) { return st % BOSS_EVERY === 0; }
  function palette(st) { return PALETTES[(Math.max(1, st) - 1) % PALETTES.length]; }

  // v3.8 밸런스 — 1스테이지는 "첫 판"이므로 중력·출현 간격·받기 판정을 부드럽게
  function catchPad(st) { return st === 1 ? 30 : (st === 2 ? 12 : 0); }

  // 스테이지 난이도 곡선
  function stageParams(st) {
    var s = Math.max(0, st - 1);
    var pool = ['ball'];
    if (st >= 2) pool.push('club');
    if (st >= 3) pool.push('torch', 'bouncy');
    if (st >= 4) pool.push('pin');
    if (st >= 7) pool.push('pin', 'torch');
    return {
      count: Math.min(7, 2 + Math.floor(s * 0.75)),       // 동시에 띄워야 하는 개수
      need: st === 1 ? 10 : 12 + s * 4,                   // 스테이지 클리어 토스 수
      gravMul: st === 1 ? 0.9 : Math.min(1.35, 1 + s * 0.035),  // 점점 빨라지는 중력
      pool: pool,
      bombEvery: st >= 2 ? Math.max(3.2, 8.5 - s * 0.45) : 0,
      starEvery: Math.max(7, 13 - s * 0.3),
      wind: st >= 3,
      windEvery: Math.max(5.5, 12 - s * 0.5),
      windPow: Math.min(340, 140 + s * 18)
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

  function starPath(ctx, x, y, r1, r2, n, rot) {
    ctx.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = rot + i * Math.PI / n - Math.PI / 2;
      var rad = i % 2 ? r2 : r1;
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
  }

  /* 공용 오브젝트 그리기 (게임 + 프리뷰) */
  function drawObject(ctx, type, x, y, rot, t, alpha, scale) {
    var d = TYPES[type] || TYPES.ball;
    var r = d.r * (scale || 1);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    // 바깥 글로우
    var ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * 0.22;
    ctx.fillStyle = d.color;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = ga;
    ctx.rotate(rot || 0);
    if (type === 'ball' || type === 'bouncy') {
      ctx.fillStyle = '#0a0418';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = d.color;
      ctx.stroke();
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.32, r * 0.2, 0, Math.PI * 2); ctx.fill();
      if (type === 'bouncy') {
        ctx.strokeStyle = d.glow;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.8, t * 6, t * 6 + Math.PI); ctx.stroke();
      }
    } else if (type === 'club' || type === 'torch') {
      // 손잡이
      ctx.fillStyle = '#1a0a2a';
      rr(ctx, -4, -2, 8, r * 1.2, 3); ctx.fill();
      ctx.strokeStyle = d.color; ctx.lineWidth = 2;
      rr(ctx, -4, -2, 8, r * 1.2, 3); ctx.stroke();
      // 머리
      ctx.fillStyle = type === 'torch' ? '#2a1206' : '#0a0418';
      ctx.beginPath(); ctx.ellipse(0, -r * 0.45, r * 0.42, r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = d.color; ctx.stroke();
      ctx.fillStyle = d.glow;
      ctx.fillRect(-r * 0.4, -r * 0.5, r * 0.8, 3);
      if (type === 'torch') {
        var fl = 1 + Math.sin(t * 24) * 0.15;
        ctx.fillStyle = 'rgba(255,90,20,0.85)';
        ctx.beginPath(); ctx.ellipse(0, -r * 1.25, r * 0.38 * fl, r * 0.6 * fl, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,230,120,0.95)';
        ctx.beginPath(); ctx.ellipse(0, -r * 1.15, r * 0.2 * fl, r * 0.34 * fl, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (type === 'pin') {
      ctx.fillStyle = '#f4f0ff';
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.42, -r * 0.9, r * 0.24, -r * 0.35);
      ctx.quadraticCurveTo(r * 0.7, r * 0.2, r * 0.36, r);
      ctx.lineTo(-r * 0.36, r);
      ctx.quadraticCurveTo(-r * 0.7, r * 0.2, -r * 0.24, -r * 0.35);
      ctx.quadraticCurveTo(-r * 0.42, -r * 0.9, 0, -r);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = d.color; ctx.stroke();
      ctx.fillStyle = '#ff2a4a';
      ctx.fillRect(-r * 0.27, -r * 0.42, r * 0.54, 3);
      ctx.fillRect(-r * 0.3, -r * 0.3, r * 0.6, 3);
    } else if (type === 'bomb') {
      ctx.fillStyle = '#14060c';
      ctx.beginPath(); ctx.arc(0, 2, r, 0, Math.PI * 2); ctx.fill();
      var blink = Math.floor(t * 8) % 2 === 0;
      ctx.lineWidth = 3; ctx.strokeStyle = blink ? '#ff3b5c' : '#ff9aa9'; ctx.stroke();
      ctx.fillStyle = '#3a1a24';
      ctx.fillRect(-5, -r - 3, 10, 7);
      ctx.strokeStyle = '#ffcf9a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -r - 3); ctx.quadraticCurveTo(6, -r - 12, 10, -r - 10); ctx.stroke();
      ctx.fillStyle = blink ? '#ffe14d' : '#ff8a2b';
      ctx.beginPath(); ctx.arc(10, -r - 10, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff3b5c';
      ctx.font = '900 ' + Math.round(r * 0.9) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 3);
      ctx.textBaseline = 'alphabetic';
    } else if (type === 'star') {
      ctx.fillStyle = d.color;
      starPath(ctx, 0, 0, r, r * 0.45, 5, 0);
      ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
    ctx.restore();
  }

  /* 손(패들) 그리기 */
  function drawHands(ctx, x, y, w, accent, accent2, pump, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    var lift = -pump * 14;
    // 글로우 바
    ctx.globalAlpha *= 0.3;
    ctx.fillStyle = accent;
    rr(ctx, x - w / 2 - 8, y - 10 + lift, w + 16, 26, 13); ctx.fill();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    // 연결 아크(트램펄린)
    ctx.strokeStyle = accent2;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + 14, y + lift);
    ctx.quadraticCurveTo(x, y + 10 + lift + pump * 10, x + w / 2 - 14, y + lift);
    ctx.stroke();
    // 장갑 두 개
    for (var s = -1; s <= 1; s += 2) {
      var gx = x + s * (w / 2 - 14);
      ctx.fillStyle = '#f6f0ff';
      ctx.beginPath(); ctx.ellipse(gx, y + lift, 17, 13, s * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = accent; ctx.stroke();
      ctx.fillStyle = accent;
      ctx.fillRect(gx - 9, y + 11 + lift, 18, 6);
      // 팔(아래로)
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(gx, y + 18 + lift); ctx.lineTo(gx + s * 10, y + 70); ctx.stroke();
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
    g.addColorStop(0, '#1a0030');
    g.addColorStop(1, '#05010f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 서커스 텐트 줄무늬 (회전)
    var cx = w / 2, cy = -h * 0.15;
    var R = Math.max(w, h) * 1.4;
    for (var i = 0; i < 14; i++) {
      var a0 = s * 0.15 + i * Math.PI / 7;
      ctx.fillStyle = i % 2 ? 'rgba(255,43,214,0.10)' : 'rgba(0,240,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
      ctx.lineTo(cx + Math.cos(a0 + Math.PI / 14) * R, cy + Math.sin(a0 + Math.PI / 14) * R);
      ctx.closePath();
      ctx.fill();
    }
    // 스포트라이트
    for (var k = 0; k < 2; k++) {
      var sx = w * (0.5 + Math.sin(s * 0.9 + k * 2.4) * 0.35);
      var sg = ctx.createLinearGradient(0, 0, 0, h);
      sg.addColorStop(0, k ? 'rgba(0,240,255,0.0)' : 'rgba(255,43,214,0.0)');
      sg.addColorStop(1, k ? 'rgba(0,240,255,0.18)' : 'rgba(255,43,214,0.18)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(w * (k ? 0.85 : 0.15), 0);
      ctx.lineTo(sx - w * 0.16, h);
      ctx.lineTo(sx + w * 0.16, h);
      ctx.closePath();
      ctx.fill();
    }
    // 저글링 3개 (캐스케이드 궤적)
    var sc = Math.max(0.45, Math.min(1, h / 230));
    var handY = h * 0.86;
    var types = ['ball', 'club', 'torch'];
    for (var j = 0; j < 3; j++) {
      var ph = (s * 0.9 + j / 3) % 1;
      var side = Math.floor((s * 0.9 + j / 3) % 2) === 0 ? 1 : -1;
      var px = cx + side * (1 - 2 * ph) * w * 0.2;
      var py = handY - Math.sin(ph * Math.PI) * h * 0.62;
      for (var tr = 1; tr <= 7; tr++) {
        var ph2 = ph - tr * 0.018;
        if (ph2 < 0) break;
        ctx.globalAlpha = (1 - tr / 8) * 0.45;
        ctx.fillStyle = TYPES[types[j]].color;
        ctx.beginPath();
        ctx.arc(cx + side * (1 - 2 * ph2) * w * 0.2, handY - Math.sin(ph2 * Math.PI) * h * 0.62, 5 * sc * (1 - tr / 9), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawObject(ctx, types[j], px, py, s * 6 + j, s, 1, sc * 0.8);
    }
    drawHands(ctx, cx, handY, w * 0.42, '#ff2bd6', '#00f0ff', Math.max(0, Math.sin(s * 5.6)) * 0.6, 1);
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(s * 6);
    ctx.font = 'bold ' + Math.max(10, Math.round(h * 0.09)) + 'px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('PERFECT ×' + (1 + Math.floor(s * 2) % 12), 8, Math.max(14, h * 0.12));
    ctx.restore();
  }

  /* ───────────────────────── 스타일 ───────────────────────── */
  var CSS = [
    '.gl-njg{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#05010f;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';}',
    '.gl-njg [hidden]{display:none!important;}',
    '.gl-njg .gl-njg-cv{display:block;touch-action:none;outline:none;}',
    '.gl-njg .gl-njg-card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(88%,400px);max-height:92%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;border-radius:20px;background:rgba(14,3,30,0.93);border:2px solid rgba(255,43,214,0.55);box-shadow:0 0 24px rgba(255,43,214,0.35),inset 0 0 22px rgba(0,240,255,0.16);color:#fdeaff;text-align:center;z-index:5;}',
    '.gl-njg .gl-njg-title{margin:0 0 4px;font-size:26px;font-weight:900;letter-spacing:-0.5px;color:#fff;text-shadow:0 0 10px #ff2bd6,0 0 22px #00f0ff;}',
    '.gl-njg .gl-njg-sub{margin:0 0 12px;font-size:13px;color:#ffb4f0;opacity:.9;}',
    '.gl-njg .gl-njg-how{list-style:none;margin:0 0 14px;padding:0;text-align:left;font-size:13.5px;line-height:1.5;}',
    '.gl-njg .gl-njg-how li{padding:6px 8px;margin-bottom:5px;border-radius:10px;background:rgba(255,43,214,0.07);border:1px solid rgba(255,43,214,0.18);}',
    '.gl-njg .gl-njg-how b{color:#ffe14d;}',
    '.gl-njg .gl-njg-btn{appearance:none;border:0;cursor:pointer;margin-top:4px;padding:13px 26px;border-radius:999px;font:900 18px ' + FONT + ';color:#1a0030;background:linear-gradient(90deg,#ff2bd6,#ffe14d);box-shadow:0 0 16px rgba(255,43,214,0.6);}',
    '.gl-njg .gl-njg-btn:active{transform:scale(0.96);}',
    '.gl-njg .gl-njg-rows{margin:10px 0 14px;display:grid;grid-template-columns:1fr auto;gap:6px 12px;text-align:left;font-size:14.5px;}',
    '.gl-njg .gl-njg-rows span:nth-child(even){text-align:right;font-weight:800;color:#fff;}',
    '.gl-njg .gl-njg-big{font-size:40px;font-weight:900;color:#ffe14d;text-shadow:0 0 14px rgba(255,225,77,0.7);margin:4px 0;}',
    '.gl-njg .gl-njg-new{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:12px;background:#ff2bd6;color:#fff;}',
    '.gl-njg .gl-njg-rank{font-size:15px;color:#ffb4f0;margin-bottom:4px;}',
    '.gl-njg .gl-njg-keys{font-size:11.5px;color:#ffb4f0;opacity:.75;margin-top:10px;}'
  ].join('\n');

  var START_HTML = [
    '<div class="gl-njg-title">🤹 네온 서커스 저글링</div>',
    '<div class="gl-njg-sub">떨어지는 네온 소품을 하나도 놓치지 마라!</div>',
    '<ul class="gl-njg-how">',
    '<li>👆 <b>떨어지는 물체를 탭</b>하면 위로 토스 · 바닥의 <b>골든 존</b>에서 치면 PERFECT</li>',
    '<li>🧤 <b>드래그 · ← →</b> 로 손 이동, <b>Space</b> 또는 빈 곳 탭 = 손 토스 (닿는 순간이 PERFECT)</li>',
    '<li>🔥 PERFECT 연속 = 콤보 → <b>FEVER TIME</b> (점수 ×' + FEVER_MUL + ' · 슬로 모션)</li>',
    '<li>🎳 볼링핀은 무겁고 🟢 탱탱볼은 통통 · 💣 <b>폭탄은 절대 건드리지 마!</b> · ⭐ 별 = 보너스</li>',
    '<li>💨 3스테이지부터 돌풍 · 5스테이지마다 <b>단장 보스</b> — 높이 던져 맞혀라!</li>',
    '</ul>',
    '<button type="button" class="gl-njg-btn" data-act="start">🎪 공연 시작!</button>',
    '<div class="gl-njg-keys">PC: ←→/A·D 이동 · Space/↑ 토스 · 클릭으로 직접 토스 · Enter 시작</div>'
  ].join('');

  var RESULT_HTML = [
    '<div class="gl-njg-title">🎪 공연 종료</div>',
    '<div class="gl-njg-rank" data-k="rank"></div>',
    '<div class="gl-njg-big" data-k="score">0</div>',
    '<div class="gl-njg-rows">',
    '<span>🏆 최고 기록</span><span data-k="best">0</span>',
    '<span>🎪 도달 스테이지</span><span data-k="stage">1</span>',
    '<span>🤹 총 토스</span><span data-k="tosses">0</span>',
    '<span>✨ PERFECT</span><span data-k="perfect">0</span>',
    '<span>🔗 최고 콤보</span><span data-k="combo">0</span>',
    '<span>🎩 보스 격파</span><span data-k="boss">0</span>',
    '<span>⭐ 보너스 별</span><span data-k="stars">0</span>',
    '<span>🪙 획득 코인</span><span data-k="coins">0</span>',
    '</div>',
    '<button type="button" class="gl-njg-btn" data-act="retry">🔁 다시 공연하기</button>'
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
    wrap.className = 'gl-njg';
    var canvas = doc.createElement('canvas');
    canvas.className = 'gl-njg-cv';
    canvas.width = W; canvas.height = H;
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('aria-label', '네온 서커스 저글링 게임 화면');
    wrap.appendChild(canvas);
    var startCard = doc.createElement('div');
    startCard.className = 'gl-njg-card';
    startCard.innerHTML = START_HTML;
    wrap.appendChild(startCard);
    var resultCard = doc.createElement('div');
    resultCard.className = 'gl-njg-card';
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

    /* ───── 배경 데이터(인스턴스마다 한 번) ───── */
    var crowd = [];
    (function buildCrowd() {
      for (var row = 0; row < 2; row++) {
        var arr = [];
        var n = row ? 16 : 22;
        for (var i = 0; i < n; i++) {
          arr.push({ x: i * (row ? 38 : 28) + rand(-6, 6), r: rand(9, 14) * (row ? 1.3 : 1), ph: rand(0, 6.28), lit: Math.random() < 0.3 });
        }
        crowd.push(arr);
      }
    })();
    var dust = [];
    for (var di = 0; di < 46; di++) dust.push({ x: rand(0, W), y: rand(0, H), z: rand(0.3, 1), tw: rand(0, 6.28) });
    var bulbs = [];
    for (var bi = 0; bi < 18; bi++) bulbs.push({ x: (bi + 0.5) * W / 18, ph: bi * 0.7 });

    /* ───── 상태 ───── */
    var objs, parts, rings, pops, banners, spawns, hands, boss, wind, S;
    var input = { left: false, right: false, drag: false, pid: null, dragX: W / 2 };
    var gtime = 0;
    var uid = 1;

    function resetRun(demo) {
      objs = []; parts = []; rings = []; pops = []; banners = []; spawns = [];
      hands = { x: W / 2, vx: 0, pump: 0, buffer: 0, cd: 0, targetX: W / 2 };
      boss = null;
      wind = { t: 0, dir: 1, pow: 0, warn: 0, next: 9, streak: [] };
      S = {
        state: demo ? 'ready' : 'play', score: 0, stage: 1, lives: START_LIVES,
        combo: 0, maxCombo: 0, fever: 0, nextFever: FIRST_FEVER, tosses: 0, perfects: 0,
        stageTosses: 0, bombT: 6, starT: 9, refillT: 0.4, played: false, overT: 0,
        shake: 0, flash: 0, flashColor: '#ffffff', hitStop: 0, invuln: 0, earned: 0,
        newBest: false, bossKills: 0, stars: 0, drops: 0, runT: 0, hintT: 0,
        stageT: 0, clearT: 0, resultShown: true, demo: !!demo
      };
    }

    /* ───── 이펙트 ───── */
    function burst(x, y, n, color, spd, life, size, kind) {
      for (var i = 0; i < n; i++) {
        if (parts.length > 700) parts.shift();
        var a = Math.random() * Math.PI * 2, v = spd * rand(0.3, 1);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: life * rand(0.6, 1), max: life, size: size * rand(0.6, 1.3),
          color: Array.isArray(color) ? pick(color) : color, kind: kind || 'spark',
          drag: kind === 'smoke' ? 1.5 : 2.6, g: kind === 'ember' ? -120 : (kind === 'confetti' ? 260 : 0),
          rot: rand(0, 6.28)
        });
      }
    }
    function ring(x, y, color, maxR, life, width) {
      if (rings.length > 40) rings.shift();
      rings.push({ x: x, y: y, r: 6, max: maxR || 90, life: life || 0.5, t: 0, color: color, w: width || 4 });
    }
    function popup(x, y, text, color, size) {
      if (pops.length > 30) pops.shift();
      pops.push({ x: clamp(x, 50, W - 50), y: y, text: text, color: color || '#fff', size: size || 20, life: 1.0, t: 0 });
    }
    function banner(text, sub, color, life) {
      banners.push({ text: text, sub: sub || '', color: color || '#ff2bd6', life: life || 1.8, t: 0 });
      if (banners.length > 3) banners.shift();
    }
    function shake(v) { S.shake = Math.max(S.shake, v); }
    function flash(color, a) { S.flash = Math.max(S.flash, a); S.flashColor = color; }

    /* ───── 콤보 / 점수 ───── */
    function comboMult() { return 1 + Math.min(S.combo, 30) * 0.1; }
    function feverMul() { return S.fever > 0 ? FEVER_MUL : 1; }
    function totalMult() { return comboMult() * feverMul(); }
    function addScore(base) {
      if (S.state !== 'play') return 0;
      var v = Math.round(base * totalMult());
      S.score += v;
      return v;
    }
    function addCombo(n) {
      S.combo += n || 1;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      if (S.combo >= S.nextFever && S.fever <= 0) startFever();
      else if (S.combo > 0 && S.combo % 5 === 0) sfx('combo');
    }
    function breakCombo(reason) {
      if (S.combo >= 3) popup(hands.x, HAND_Y - 120, reason || '콤보 끊김', '#ff6b8a', 16);
      S.combo = 0;
    }
    function startFever() {
      S.fever = FEVER_DUR;
      S.nextFever = S.combo + 12;
      banner('🔥 FEVER TIME!', '점수 ×' + FEVER_MUL + ' · 슬로 모션 · 손 토스 전부 PERFECT', '#ff8a2b', 2.2);
      ring(W / 2, H / 2, '#ff8a2b', 320, 0.9, 10);
      ring(W / 2, H / 2, '#ffe14d', 220, 0.7, 6);
      burst(W / 2, H / 2, 56, ['#ff8a2b', '#ffe14d', '#ff2bd6', '#00f0ff'], 480, 1.0, 4, 'confetti');
      shake(10);
      flash('#ff8a2b', 0.35);
      sfx('fever');
    }

    /* ───── 오브젝트 생성 ───── */
    function makeObj(type, x, y, vx, vy, extra) {
      var d = TYPES[type];
      var o = {
        id: uid++, type: type, x: x, y: y, vx: vx || 0, vy: vy || 0, r: d.r,
        rot: rand(0, 6.28), vrot: d.spin * (Math.random() < 0.5 ? -1 : 1),
        trail: [], cd: 0, age: 0, perfect: false, dead: false, gift: false,
        hitBoss: 0, inZone: false, emberT: 0, pinHits: 0
      };
      if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k];
      objs.push(o);
      return o;
    }
    function isJuggle(o) { return o.type !== 'bomb' && o.type !== 'star'; }
    function juggleCount() {
      var n = 0;
      for (var i = 0; i < objs.length; i++) if (!objs[i].dead && isJuggle(objs[i]) && !objs[i].gift) n++;
      for (var j = 0; j < spawns.length; j++) if (spawns[j].juggle) n++;
      return n;
    }
    function hasType(type) {
      for (var i = 0; i < objs.length; i++) if (objs[i].type === type && !objs[i].dead) return true;
      for (var j = 0; j < spawns.length; j++) if (spawns[j].type === type) return true;
      return false;
    }
    function queueSpawn(type, x, delay, juggle) {
      spawns.push({ type: type, x: clamp(x, 40, W - 40), t: delay, max: delay, juggle: !!juggle });
    }
    function pickSpawnX() {
      // 기존 물체와 겹치지 않는 열을 고른다
      var best = W / 2, bestD = -1;
      for (var k = 0; k < 6; k++) {
        var x = rand(70, W - 70), dmin = 9999;
        for (var i = 0; i < objs.length; i++) dmin = Math.min(dmin, Math.abs(objs[i].x - x));
        for (var j = 0; j < spawns.length; j++) dmin = Math.min(dmin, Math.abs(spawns[j].x - x));
        if (dmin > bestD) { bestD = dmin; best = x; }
      }
      return best;
    }
    function refill() {
      var p = stageParams(S.stage);
      var target = isBossStage(S.stage) ? Math.max(2, p.count - 2) : p.count;
      if (S.state === 'ready') target = 3;
      if (juggleCount() < target) {
        var type = pick(S.state === 'ready' ? ['ball', 'club', 'torch'] : p.pool);
        // 새로 등장한 무거운 볼링핀은 무대에 한 개쯤은 꼭 섞어 준다
        if (S.state === 'play' && S.stage >= 4 && !hasType('pin') && Math.random() < 0.5) type = 'pin';
        queueSpawn(type, pickSpawnX(), S.state === 'ready' ? 0.4 : (S.stage === 1 ? 0.85 : 1.1), true);
        S.refillT = S.state === 'ready' ? 1.0 : (S.stage === 1 ? 1.1 : 1.4);
      }
    }

    /* ───── 토스 ───── */
    function aimToss(o, apexY, targetX) {
      var d = TYPES[o.type];
      var g = GRAV * d.g * gravScale();
      var apex = apexY + (1 - d.toss) * 260;           // 무거우면 덜 올라감
      apex = clamp(apex, isBossStage(S.stage) ? 40 : 90, o.y - 60);
      var h = Math.max(60, o.y - apex);
      var vy = -Math.sqrt(2 * g * h);
      var tUp = -vy / g;
      var tx = targetX == null ? clamp(W - o.x + rand(-60, 60), 70, W - 70) : targetX;
      o.vy = vy;
      o.vx = clamp((tx - o.x) / (tUp * 2), -260, 260);
      o.vrot = (d.spin || 2) * (o.vx >= 0 ? 1 : -1) * rand(0.8, 1.3);
    }
    function bossAimX() { return boss ? clamp(boss.x + rand(-30, 30), 60, W - 60) : null; }

    function tossObj(o, quality, via) {
      if (o.dead) return;
      var perfect = quality === 'perfect';
      var bump = quality === 'bump';
      var easy = S.stage === 1;
      var apex = perfect ? rand(120, 170) : (bump ? rand(300, 360) : (easy ? rand(240, 300) : rand(190, 250)));
      var tx = null;
      if (boss && perfect) { apex = 30; tx = bossAimX(); }
      aimToss(o, apex, tx);
      o.cd = 0.22;
      o.perfect = perfect;
      o.inZone = false;
      hands.pump = via === 'hand' ? 1 : hands.pump;
      if (S.state !== 'play') {
        burst(o.x, o.y, 6, TYPES[o.type].color, 160, 0.35, 2.5);
        return;
      }
      S.tosses++;
      S.stageTosses += bump ? 0 : 1;
      var base = TYPES[o.type].pts;
      var color = TYPES[o.type].color;
      if (perfect) {
        S.perfects++;
        addCombo(1);
        var v = addScore(base * 2.5);
        popup(o.x, o.y - 34, 'PERFECT +' + v, '#ffe14d', 20);
        ring(o.x, o.y, '#ffe14d', 70, 0.35, 4);
        ring(o.x, o.y, color, 46, 0.3, 3);
        burst(o.x, o.y, 16, ['#ffe14d', color, '#ffffff'], 300, 0.5, 3);
        S.hitStop = Math.max(S.hitStop, 0.04);
        shake(3);
        sfx('combo');
      } else if (bump) {
        var vb = addScore(base * 0.4);
        popup(o.x, o.y - 30, 'BUMP +' + vb, '#9fe9ff', 14);
        burst(o.x, o.y, 6, color, 140, 0.3, 2);
        sfx('tap');
      } else {
        var vg = addScore(base);
        popup(o.x, o.y - 30, 'GOOD +' + vg, '#ffffff', 16);
        burst(o.x, o.y, 9, [color, '#ffffff'], 200, 0.4, 2.5);
        shake(1.5);
        sfx('hit');
      }
      if (o.type === 'pin') { o.pinHits++; shake(4); }
      if (o.type === 'torch') burst(o.x, o.y - 20, 8, ['#ff8a2b', '#ffe14d'], 120, 0.5, 3, 'ember');
      if (!isBossStage(S.stage) && S.stageTosses >= stageParams(S.stage).need && S.clearT <= 0) stageClear();
    }

    function hitBomb(o, how) {
      if (o.dead) return;
      o.dead = true;
      ring(o.x, o.y, '#ff3b5c', 160, 0.6, 8);
      ring(o.x, o.y, '#ffe14d', 100, 0.45, 4);
      burst(o.x, o.y, 44, ['#ff3b5c', '#ff8a2b', '#ffe14d', '#ffffff'], 460, 0.8, 4);
      burst(o.x, o.y, 14, 'rgba(120,100,140,0.6)', 90, 1.1, 9, 'smoke');
      shake(14);
      flash('#ff3b5c', 0.4);
      sfx('hit');
      if (S.state !== 'play') return;
      popup(o.x, o.y - 40, how === 'hand' ? '💥 손에서 펑!' : '💥 폭탄 건드림!', '#ff3b5c', 22);
      loseLife('bomb');
    }
    function collectStar(o) {
      if (o.dead) return;
      o.dead = true;
      ring(o.x, o.y, '#ffe14d', 110, 0.5, 5);
      burst(o.x, o.y, 26, ['#ffe14d', '#fffbe0', '#ff2bd6'], 320, 0.7, 3.5, 'confetti');
      if (S.state !== 'play') return;
      S.stars++;
      var v = addScore(TYPES.star.pts);
      addCombo(2);
      popup(o.x, o.y - 30, '⭐ 보너스 +' + v, '#ffe14d', 22);
      sfx('score');
      if (boss) damageBoss(2, o.x, o.y);
    }

    function loseLife(why) {
      if (S.state !== 'play') return;
      breakCombo(why === 'bomb' ? '콤보 폭발…' : '콤보 끊김');
      if (S.invuln > 0 && why !== 'bomb') return;
      S.lives--;
      S.drops++;
      S.invuln = 0.6;
      shake(9);
      flash('#ff2a4a', 0.3);
      if (S.lives <= 0) { S.lives = 0; gameOver(); }
      else sfx('hit');
    }

    function dropObj(o) {
      if (o.dead) return;
      o.dead = true;
      if (o.type === 'bomb') {
        ring(o.x, FLOOR_Y, '#ff8a2b', 90, 0.5, 5);
        burst(o.x, FLOOR_Y, 20, ['#ff8a2b', '#ffe14d', '#ff3b5c'], 260, 0.6, 3);
        shake(4);
        if (S.state === 'play') { var v = addScore(30); popup(o.x, FLOOR_Y - 40, '피했다! +' + v, '#7dff3b', 16); }
        return;
      }
      if (o.type === 'star') { burst(o.x, FLOOR_Y, 10, '#ffe14d', 120, 0.4, 2); return; }
      ring(o.x, FLOOR_Y, '#ff2a4a', 100, 0.5, 6);
      burst(o.x, FLOOR_Y - 6, 24, [TYPES[o.type].color, '#ff2a4a', '#ffffff'], 300, 0.6, 3);
      if (S.state === 'play' && !o.gift) {
        popup(o.x, FLOOR_Y - 50, '떨어뜨림! ♥-1', '#ff4b6b', 20);
        loseLife('drop');
      } else if (S.state === 'play') {
        popup(o.x, FLOOR_Y - 50, '선물 놓침', '#ff9aa9', 15);
        breakCombo();
      }
    }

    /* ───── 스테이지 ───── */
    function stageClear() {
      S.clearT = 1.2;
      var bonus = addScore(150 * S.stage);
      S.stage++;
      S.stageTosses = 0;
      S.stageT = 0;
      var pal = palette(S.stage);
      if (isBossStage(S.stage)) {
        banner('🎩 단장 등장!', '높이 던져서 단장을 맞혀라 · 클리어 보너스 +' + bonus, '#ff3b5c', 2.6);
        startBoss();
      } else {
        var p = stageParams(S.stage);
        var sub = '동시 ' + p.count + '개 · 보너스 +' + bonus;
        if (S.stage === 2) sub += ' · 곤봉 & 💣 등장';
        else if (S.stage === 3) sub += ' · 횃불·탱탱볼 · 💨 돌풍';
        else if (S.stage === 4) sub += ' · 🎳 무거운 볼링핀';
        banner('STAGE ' + S.stage, sub, pal.a, 2.0);
      }
      ring(W / 2, H * 0.45, pal.a, 300, 0.8, 7);
      ring(W / 2, H * 0.45, pal.b, 210, 0.6, 4);
      burst(W / 2, H * 0.45, 46, [pal.a, pal.b, '#ffffff'], 420, 0.9, 3.5, 'confetti');
      flash('#ffffff', 0.22);
      shake(6);
      sfx('score');
    }

    function startBoss() {
      var lvl = Math.floor(S.stage / BOSS_EVERY);
      var hp = 14 + lvl * 8;
      boss = {
        x: W / 2, y: 118, vx: 70 + lvl * 15, hp: hp, max: hp, t: 0, patT: 2.6,
        hurt: 0, lvl: lvl, entering: 1.4, dying: 0, hat: 0, last: ''
      };
      wind.t = 0; wind.warn = 0;
    }

    function damageBoss(n, x, y) {
      if (!boss || boss.dying > 0 || boss.entering > 0) return;
      var dmg = n * (S.fever > 0 ? 2 : 1);
      boss.hp -= dmg;
      boss.hurt = 0.25;
      ring(x, y, '#ffe14d', 80, 0.4, 5);
      burst(x, y, 18, ['#ffe14d', '#ff3b5c', '#ffffff'], 320, 0.5, 3);
      shake(5);
      sfx('hit');
      if (S.state === 'play') {
        var v = addScore(60 * dmg);
        popup(x, y + 40, '🎯 -' + dmg + ' (+' + v + ')', '#ffe14d', 18);
      }
      if (boss.hp <= 0) defeatBoss();
    }

    function defeatBoss() {
      boss.hp = 0;
      boss.dying = 1.6;
      S.bossKills++;
      var v = addScore(1200 * (boss.lvl || 1));
      banner('🎉 단장 격파!', '+' + fmt(v) + '점 · ♥ +1', '#ffe14d', 2.6);
      ring(boss.x, boss.y, '#ffe14d', 360, 1.0, 10);
      ring(boss.x, boss.y, '#ff2bd6', 260, 0.8, 6);
      burst(boss.x, boss.y, 90, ['#ffe14d', '#ff2bd6', '#00f0ff', '#ffffff'], 560, 1.2, 4.5, 'confetti');
      flash('#ffffff', 0.5);
      shake(16);
      sfx('fever');
      S.lives = Math.min(MAX_LIVES, S.lives + 1);
      // 남은 폭탄은 불꽃으로 변해 무해하게 사라진다
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.type === 'bomb' && !o.dead) { o.dead = true; burst(o.x, o.y, 14, ['#ffe14d', '#ff8a2b'], 240, 0.6, 3, 'confetti'); }
        if (o.gift) o.gift = false; // 선물받은 물체는 이제 정식 물체
      }
    }

    function bossThrow(type, vx, vy, gift) {
      var o = makeObj(type, boss.x, boss.y + 34, vx, vy, { gift: !!gift, cd: 0.3 });
      burst(boss.x, boss.y + 34, 6, TYPES[type].color, 120, 0.3, 2);
      return o;
    }

    function bossPattern() {
      var lvl = boss.lvl;
      var opts = ['fan', 'rain', 'gift', 'star'];
      if (lvl >= 1) opts.push('gust');
      if (lvl >= 2) opts.push('fan', 'spiral');
      var pat = pick(opts);
      if (pat === boss.last) pat = pick(opts);
      boss.last = pat;
      boss.hat = 0.5;
      sfx('tap');
      var i;
      if (pat === 'fan') {
        var n = 3 + Math.min(2, lvl);
        for (i = 0; i < n; i++) bossThrow('bomb', (i - (n - 1) / 2) * 110, rand(-60, 20));
        popup(boss.x, boss.y + 70, '💣 부채꼴 폭탄!', '#ff3b5c', 16);
      } else if (pat === 'rain') {
        var cols = 4 + Math.min(2, lvl);
        var skip = randi(0, cols - 1);
        for (i = 0; i < cols; i++) {
          if (i === skip) continue;
          queueSpawn('bomb', 50 + i * (W - 100) / (cols - 1), 0.9 + i * 0.12, false);
        }
        popup(boss.x, boss.y + 70, '☔ 폭탄 비!', '#ff3b5c', 16);
      } else if (pat === 'gift') {
        bossThrow(pick(['ball', 'club', 'pin', 'bouncy']), rand(-120, 120), -80, true);
        popup(boss.x, boss.y + 70, '🎁 하나 더 받아라!', '#00f0ff', 16);
      } else if (pat === 'star') {
        bossThrow('star', rand(-140, 140), -120);
        if (lvl >= 1) bossThrow('bomb', rand(-140, 140), -60);
        popup(boss.x, boss.y + 70, '⭐ 별 선물?', '#ffe14d', 16);
      } else if (pat === 'gust') {
        startWind(Math.random() < 0.5 ? -1 : 1, 260 + lvl * 30, 0.7);
      } else if (pat === 'spiral') {
        for (i = 0; i < 6; i++) {
          var a = i / 6 * Math.PI + Math.PI;
          bossThrow(i % 2 ? 'bomb' : 'star', Math.cos(a) * 180, Math.sin(a) * 90 + 60);
        }
        popup(boss.x, boss.y + 70, '🌀 회오리 쇼!', '#c86bff', 16);
      }
    }

    function updateBoss(dt) {
      if (!boss) return;
      boss.t += dt;
      if (boss.hurt > 0) boss.hurt -= dt;
      if (boss.hat > 0) boss.hat -= dt;
      if (boss.entering > 0) {
        boss.entering -= dt;
        return;
      }
      if (boss.dying > 0) {
        boss.dying -= dt;
        if (Math.random() < 0.6) burst(boss.x + rand(-50, 50), boss.y + rand(-40, 40), 3, ['#ffe14d', '#ff2bd6'], 200, 0.5, 3);
        if (boss.dying <= 0) {
          boss = null;
          S.stage++;
          S.stageTosses = 0;
          var pal = palette(S.stage);
          banner('STAGE ' + S.stage, '앙코르! 더 많은 소품이 쏟아진다', pal.a, 2.0);
        }
        return;
      }
      boss.x += boss.vx * dt;
      if (boss.x < 80) { boss.x = 80; boss.vx = Math.abs(boss.vx); }
      if (boss.x > W - 80) { boss.x = W - 80; boss.vx = -Math.abs(boss.vx); }
      boss.patT -= dt;
      if (boss.patT <= 0) {
        bossPattern();
        boss.patT = Math.max(1.6, rand(2.6, 3.6) - boss.lvl * 0.25);
      }
      // 위로 날아온 물체가 단장에게 맞음
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.dead || !isJuggle(o) || o.vy >= 0 || o.hitBoss > 0) continue;
        if (o.y - o.r < boss.y + 44 && o.y > boss.y - 60 && Math.abs(o.x - boss.x) < 62 + o.r * 0.5) {
          o.hitBoss = 0.5;
          o.vy = Math.abs(o.vy) * 0.25 + 40;
          o.vx = (o.x - boss.x) * 3;
          damageBoss(o.perfect ? 2 : 1, o.x, o.y - o.r);
        }
      }
    }

    /* ───── 바람 ───── */
    function startWind(dir, pow, warn) {
      wind.dir = dir;
      wind.pow = pow;
      wind.warn = warn == null ? 1.1 : warn;
      wind.t = 2.6;
      if (S.state === 'play') {
        banner(dir > 0 ? '💨 돌풍 →' : '← 돌풍 💨', '물체가 옆으로 밀려난다!', '#9fe9ff', 1.4);
        sfx('tap');
      }
    }
    function windForce() { return (wind.warn <= 0 && wind.t > 0) ? wind.dir * wind.pow * Math.min(1, wind.t / 0.5) : 0; }

    function gravScale() {
      var gm = S.state === 'play' ? stageParams(S.stage).gravMul : 0.85;
      if (S.fever > 0) gm *= 0.78;
      return gm;
    }

    /* ───── 손 토스 ───── */
    function handToss() {
      if (hands.cd > 0) return;
      hands.cd = 0.1;
      hands.buffer = 0.14;          // 잠깐 뒤에 닿는 물체도 PERFECT 처리
      hands.pump = 1;
      var any = false;
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.dead || o.cd > 0) continue;
        if (Math.abs(o.x - hands.x) > HAND_W / 2 + o.r + catchPad(S.stage)) continue;
        if (o.y < HAND_Y - 130 || o.y > HAND_Y + 16 + catchPad(S.stage)) continue;
        if (o.vy < -40) continue;
        if (o.type === 'bomb') { hitBomb(o, 'hand'); any = true; continue; }
        if (o.type === 'star') { collectStar(o); any = true; continue; }
        var perfect = o.y >= HAND_Y - 64 || S.fever > 0;
        tossObj(o, perfect ? 'perfect' : 'good', 'hand');
        any = true;
      }
      if (any) hands.buffer = 0;
      else sfx('tap');
    }

    function handContact(o) {
      if (o.type === 'bomb') { hitBomb(o, 'hand'); return; }
      if (o.type === 'star') { collectStar(o); return; }
      if (hands.buffer > 0 || S.fever > 0) { hands.buffer = 0; tossObj(o, 'perfect', 'hand'); return; }
      if (o.type === 'bouncy') { tossObj(o, 'good', 'hand'); return; }
      tossObj(o, 'bump', 'hand');
    }

    /* ───── 업데이트 ───── */
    function updateObjects(dt) {
      var wf = windForce();
      var gs = gravScale();
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.dead) continue;
        var d = TYPES[o.type];
        o.age += dt;
        if (o.cd > 0) o.cd -= dt;
        if (o.hitBoss > 0) o.hitBoss -= dt;
        o.vy += GRAV * d.g * gs * dt;
        o.vx += wf * (o.type === 'pin' ? 0.45 : (o.type === 'bouncy' || o.type === 'star' ? 1.3 : 1)) * dt;
        o.vx *= 1 - damp(0.25, dt);
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.rot += o.vrot * dt;
        if (o.type === 'star') o.rot += dt * 2;
        // 벽 반사
        if (o.x < o.r) { o.x = o.r; o.vx = Math.abs(o.vx) * d.wall; if (o.type === 'bouncy') burst(o.x, o.y, 5, d.color, 120, 0.3, 2); }
        if (o.x > W - o.r) { o.x = W - o.r; o.vx = -Math.abs(o.vx) * d.wall; if (o.type === 'bouncy') burst(o.x, o.y, 5, d.color, 120, 0.3, 2); }
        // 천장 — 보스가 없으면 살짝 반사
        if (!boss && o.y < -160 && o.vy < 0) o.vy *= 0.5;
        // 트레일 (속도·콤보 비례 길이)
        var sp = Math.sqrt(o.vx * o.vx + o.vy * o.vy);
        var maxTrail = Math.min(22, 4 + Math.floor(sp / 90) + Math.min(10, S.combo >> 1) + (S.fever > 0 ? 6 : 0));
        o.trail.push(o.x, o.y);
        while (o.trail.length > maxTrail * 2) o.trail.splice(0, 2);
        // 횃불 불씨
        if (o.type === 'torch') {
          o.emberT -= dt;
          if (o.emberT <= 0) { o.emberT = 0.05; burst(o.x, o.y, 1, ['#ff8a2b', '#ffe14d'], 40, 0.5, 2.5, 'ember'); }
        }
        // 퍼펙트 존 진입 알림
        var inZone = o.vy > 0 && o.y >= PZ_TOP && o.y <= PZ_BOT && isJuggle(o);
        if (inZone && !o.inZone) ring(o.x, o.y, 'rgba(255,225,77,0.8)', o.r * 2.2, 0.25, 2);
        o.inZone = inZone;
        // 손과 접촉
        var pad = (S.state === 'play' ? catchPad(S.stage) : 0);
        if (o.vy > 0 && o.cd <= 0 && o.y + o.r * 0.6 >= HAND_Y - 14 - pad * 0.4 && o.y < HAND_Y + 22 + pad && Math.abs(o.x - hands.x) < HAND_W / 2 + o.r * 0.4 + pad) {
          if (S.state === 'ready') tossObj(o, Math.random() < 0.7 ? 'perfect' : 'good', 'hand');
          else handContact(o);
          continue;
        }
        // 바닥
        if (o.y - o.r > FLOOR_Y - 10) dropObj(o);
      }
      for (var j = objs.length - 1; j >= 0; j--) if (objs[j].dead) objs.splice(j, 1);
    }

    function updateSpawns(dt) {
      for (var i = spawns.length - 1; i >= 0; i--) {
        var s = spawns[i];
        s.t -= dt;
        if (s.t <= 0) {
          spawns.splice(i, 1);
          var o = makeObj(s.type, s.x, -30, rand(-30, 30), s.type === 'bomb' ? rand(120, 200) : rand(40, 110));
          if (s.type === 'star') o.vy = 20;
        }
      }
    }

    function updateDemoAI(dt) {
      // 시작 카드 뒤에서 자동 저글링
      var target = null, ty = -1;
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.vy > 0 && o.y > ty && isJuggle(o)) { ty = o.y; target = o; }
      }
      if (target) hands.targetX = clamp(target.x + target.vx * 0.2, HAND_W / 2, W - HAND_W / 2);
      hands.x += (hands.targetX - hands.x) * damp(7, dt);
      for (var j = 0; j < objs.length; j++) {
        var b = objs[j];
        if (b.vy > 0 && b.y > 640 && b.y < 700 && b.cd <= 0 && Math.abs(b.x - hands.x) > HAND_W * 0.6 && Math.random() < 0.06) tossObj(b, 'perfect', 'tap');
      }
    }

    function updateHands(dt) {
      if (hands.cd > 0) hands.cd -= dt;
      if (hands.buffer > 0) hands.buffer -= dt;
      hands.pump = Math.max(0, hands.pump - dt * 4);
      if (S.state !== 'play') return;
      var prev = hands.x;
      var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (input.drag) {
        hands.x += (input.dragX - hands.x) * damp(20, dt);
      } else if (dir) {
        hands.vx += (dir * 660 - hands.vx) * damp(14, dt);
        hands.x += hands.vx * dt;
      } else {
        hands.vx *= 1 - damp(12, dt);
        hands.x += hands.vx * dt;
      }
      hands.x = clamp(hands.x, HAND_W / 2 - 10, W - HAND_W / 2 + 10);
      if (input.drag) hands.vx = (hands.x - prev) / Math.max(dt, 1e-3);
    }

    function updateFx(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        var dr = 1 - damp(p.drag, dt);
        p.vx *= dr; p.vy *= dr;
        p.vy += p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += dt * 6;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.t += dt;
        if (r.t >= r.life) { rings.splice(i, 1); continue; }
        r.r = 6 + (r.max - 6) * (1 - Math.pow(1 - r.t / r.life, 3));
      }
      for (i = pops.length - 1; i >= 0; i--) {
        var pp = pops[i];
        pp.t += dt;
        pp.y -= 46 * dt;
        if (pp.t >= pp.life) pops.splice(i, 1);
      }
      for (i = banners.length - 1; i >= 0; i--) {
        banners[i].t += dt;
        if (banners[i].t >= banners[i].life) banners.splice(i, 1);
      }
      // 바람 줄무늬
      if (wind.t > 0 && wind.warn <= 0 && Math.random() < 0.7) {
        wind.streak.push({ x: wind.dir > 0 ? -60 : W + 60, y: rand(80, H - 120), len: rand(40, 110), sp: rand(600, 900), a: rand(0.2, 0.5) });
      }
      for (i = wind.streak.length - 1; i >= 0; i--) {
        var st = wind.streak[i];
        st.x += st.sp * wind.dir * dt;
        if (st.x < -200 || st.x > W + 200) wind.streak.splice(i, 1);
      }
      if (wind.streak.length > 60) wind.streak.splice(0, wind.streak.length - 60);
      S.shake = Math.max(0, S.shake - dt * 30);
      S.flash = Math.max(0, S.flash - dt * 1.6);
    }

    function update(rawDt) {
      var dt = rawDt;
      if (S.hitStop > 0) { S.hitStop -= rawDt; dt = rawDt * 0.2; }
      gtime += rawDt;
      updateFx(rawDt);
      if (S.state === 'ready') {
        updateDemoAI(dt);
        S.refillT -= dt;
        if (S.refillT <= 0) refill();
        updateSpawns(dt);
        updateObjects(dt);
        updateHands(dt);
        return;
      }
      if (S.state === 'over') {
        S.overT += rawDt;
        updateObjects(dt * 0.35);
        if (S.overT > 1.3 && !S.resultShown) { S.resultShown = true; showResults(); }
        return;
      }
      // play
      S.runT += dt;
      S.stageT += dt;
      S.hintT += dt;
      if (S.invuln > 0) S.invuln -= dt;
      if (S.clearT > 0) S.clearT -= dt;
      if (S.fever > 0) {
        S.fever -= dt;
        if (S.fever <= 0) { S.fever = 0; banner('FEVER 종료', '', '#ffb13b', 1.0); }
        if (Math.random() < 0.4) burst(rand(0, W), rand(60, H - 120), 1, pick(['#ff8a2b', '#ffe14d', '#ff2bd6']), 40, 0.8, 3, 'confetti');
      }
      var p = stageParams(S.stage);
      // 보충
      S.refillT -= dt;
      if (S.refillT <= 0) { refill(); if (S.refillT <= 0) S.refillT = 0.3; }
      // 특수: 폭탄 / 별
      if (!boss && p.bombEvery > 0) {
        S.bombT -= dt;
        if (S.bombT <= 0) { S.bombT = p.bombEvery * rand(0.75, 1.25); queueSpawn('bomb', pickSpawnX(), 1.0, false); }
      }
      if (!boss) {
        S.starT -= dt;
        if (S.starT <= 0) { S.starT = p.starEvery * rand(0.8, 1.3); queueSpawn('star', pickSpawnX(), 0.8, false); }
      }
      // 바람
      if (wind.warn > 0) wind.warn -= dt;
      else if (wind.t > 0) wind.t -= dt;
      if (!boss && p.wind) {
        wind.next -= dt;
        if (wind.next <= 0) { wind.next = p.windEvery * rand(0.8, 1.3); startWind(Math.random() < 0.5 ? -1 : 1, p.windPow); }
      }
      updateBoss(dt);
      updateSpawns(dt);
      updateHands(dt);
      updateObjects(dt);
    }

    /* ───── 종료 / 결과 ───── */
    function gameOver() {
      if (S.state !== 'play') return;
      S.state = 'over';
      S.overT = 0;
      clearInput();
      banner('공연 끝!', '모든 생명을 잃었다', '#ff3b6b', 2.5);
      shake(12);
      flash('#ff2a4a', 0.35);
      sfx('over');
      var final = Math.floor(S.score);
      var coins = Math.floor(final / 1500) + (S.stage - 1) * 2 + S.bossKills * 4 + Math.floor(S.stars / 2);
      coins = clamp(coins, 0, COIN_CAP);
      S.earned = coins;
      if (coins > 0) call('addCoins', coins);
      S.newBest = final > bestScore;
      if (S.newBest) bestScore = final;
      call('setBest', final);
      S.resultShown = false;
    }

    function rankText(score) {
      if (score >= 60000) return '🏆 전설의 서커스 스타';
      if (score >= 30000) return '💎 네온 링마스터';
      if (score >= 14000) return '🔥 무대의 주인공';
      if (score >= 5000) return '⚡ 숙련 저글러';
      return '🎈 견습 광대';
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
          tag.className = 'gl-njg-new';
          tag.textContent = 'NEW!';
          bestEl.appendChild(tag);
        }
      }
      setText(resultCard, 'stage', 'STAGE ' + S.stage);
      setText(resultCard, 'tosses', fmt(S.tosses) + '회');
      var rate = S.tosses ? Math.round(S.perfects / S.tosses * 100) : 0;
      setText(resultCard, 'perfect', fmt(S.perfects) + '회 (' + rate + '%)');
      setText(resultCard, 'combo', S.maxCombo + ' 콤보');
      setText(resultCard, 'boss', S.bossKills + '명');
      setText(resultCard, 'stars', S.stars + '개');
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
      clearInput();
      banner('🎪 SHOW TIME!', '떨어지는 소품을 탭하거나 손으로 받아라', '#ff2bd6', 1.8);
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
    function drawBackground(c) {
      var pal = palette(S.stage);
      var g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pal.bg0);
      g.addColorStop(1, pal.bg1);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      var par = (hands.x - W / 2) / (W / 2);   // 손 위치 기반 패럴랙스
      // 1층: 빅탑 텐트 줄무늬
      var cx = W / 2 - par * 10, cy = -160;
      var R = 1300;
      var spin = gtime * 0.05 + (S.fever > 0 ? gtime * 0.25 : 0);
      for (var i = 0; i < 20; i++) {
        var a0 = spin + i * Math.PI / 10;
        c.fillStyle = pal.stripe + (i % 2 ? 0.08 : 0.03) + ')';
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
        c.lineTo(cx + Math.cos(a0 + Math.PI / 20) * R, cy + Math.sin(a0 + Math.PI / 20) * R);
        c.closePath();
        c.fill();
      }
      // 2층: 반짝이는 먼지/별
      for (var k = 0; k < dust.length; k++) {
        var dp = dust[k];
        var dx = ((dp.x - par * 30 * dp.z) % W + W) % W;
        var dy = ((dp.y + gtime * 12 * dp.z) % H + H) % H;
        var tw = 0.5 + 0.5 * Math.sin(gtime * 3 + dp.tw);
        c.fillStyle = 'rgba(255,255,255,' + (0.08 + dp.z * 0.3 * tw) + ')';
        c.fillRect(dx, dy, 1 + dp.z * 1.5, 1 + dp.z * 1.5);
      }
      // 3층: 스포트라이트
      for (var s = 0; s < 3; s++) {
        var sx = W * (0.5 + Math.sin(gtime * (0.5 + s * 0.17) + s * 2.1) * 0.42) - par * 20;
        var top = W * (0.12 + s * 0.38);
        var sg = c.createLinearGradient(0, 0, 0, H);
        var col = s === 1 ? pal.b : pal.a;
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(1, 'rgba(255,255,255,' + (S.fever > 0 ? 0.12 : 0.06) + ')');
        c.fillStyle = sg;
        c.beginPath();
        c.moveTo(top, 0);
        c.lineTo(sx - 70, H);
        c.lineTo(sx + 70, H);
        c.closePath();
        c.fill();
        c.globalAlpha = 0.18;
        c.fillStyle = col;
        c.beginPath(); c.ellipse(sx, FLOOR_Y + 4, 80, 12, 0, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
      }
      // 꼬마전구 줄
      c.strokeStyle = 'rgba(255,255,255,0.18)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, 58);
      c.quadraticCurveTo(W / 2, 96, W, 58);
      c.stroke();
      for (var b = 0; b < bulbs.length; b++) {
        var bx = bulbs[b].x;
        var tt = bx / W;
        var by = (1 - tt) * (1 - tt) * 58 + 2 * (1 - tt) * tt * 96 + tt * tt * 58;
        var lit = (Math.floor(gtime * (S.fever > 0 ? 10 : 3)) + b) % 3 !== 0;
        c.fillStyle = lit ? (b % 2 ? pal.a : pal.b) : 'rgba(255,255,255,0.15)';
        c.beginPath(); c.arc(bx, by + 4, lit ? 3.4 : 2.4, 0, Math.PI * 2); c.fill();
      }
    }

    function drawStage(c) {
      var pal = palette(S.stage);
      // 무대 바닥 (링)
      var fg = c.createLinearGradient(0, FLOOR_Y - 30, 0, H);
      fg.addColorStop(0, 'rgba(30,8,50,0.9)');
      fg.addColorStop(1, 'rgba(8,2,16,1)');
      c.fillStyle = fg;
      c.beginPath();
      c.moveTo(0, FLOOR_Y - 6);
      c.quadraticCurveTo(W / 2, FLOOR_Y - 26, W, FLOOR_Y - 6);
      c.lineTo(W, H); c.lineTo(0, H);
      c.closePath();
      c.fill();
      c.strokeStyle = pal.a;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, FLOOR_Y - 6);
      c.quadraticCurveTo(W / 2, FLOOR_Y - 26, W, FLOOR_Y - 6);
      c.stroke();
      c.globalAlpha = 0.25;
      c.lineWidth = 9;
      c.stroke();
      c.globalAlpha = 1;
      // 4층: 관객 실루엣 (가장 가까운 패럴랙스)
      var par = (hands.x - W / 2) / (W / 2);
      for (var row = 0; row < 2; row++) {
        var arr = crowd[row];
        var off = -par * (row ? 26 : 12);
        var baseY = row ? H + 8 : H - 4;
        for (var i = 0; i < arr.length; i++) {
          var p = arr[i];
          var span = row ? 16 * 38 : 22 * 28;
          var x = ((p.x + off) % span + span) % span - 20;
          var bob = Math.sin(gtime * (S.fever > 0 ? 9 : 3) + p.ph) * (S.fever > 0 ? 4 : 1.5);
          c.fillStyle = row ? 'rgba(4,1,10,0.96)' : 'rgba(14,4,28,0.9)';
          c.beginPath(); c.arc(x, baseY - p.r * 2.4 + bob, p.r, 0, Math.PI * 2); c.fill();
          rr(c, x - p.r * 1.4, baseY - p.r * 1.5 + bob, p.r * 2.8, p.r * 2.2, p.r);
          c.fill();
          if (p.lit) {
            c.fillStyle = (i % 2 ? pal.a : pal.b);
            c.globalAlpha = 0.5 + 0.5 * Math.sin(gtime * 5 + p.ph);
            c.fillRect(x + p.r * 0.6, baseY - p.r * 3.6 + bob, 2.5, 2.5);
            c.globalAlpha = 1;
          }
        }
      }
    }

    function drawZone(c) {
      // 퍼펙트(골든) 존 가이드
      var pulse = 0.5 + 0.5 * Math.sin(gtime * 4);
      var zg = c.createLinearGradient(0, PZ_TOP, 0, PZ_BOT);
      zg.addColorStop(0, 'rgba(255,225,77,0)');
      zg.addColorStop(1, 'rgba(255,225,77,' + (0.05 + pulse * 0.04) + ')');
      c.fillStyle = zg;
      c.fillRect(0, PZ_TOP, W, PZ_BOT - PZ_TOP);
      c.strokeStyle = 'rgba(255,225,77,' + (0.18 + pulse * 0.12) + ')';
      c.lineWidth = 1;
      c.setLineDash ? c.setLineDash([6, 8]) : null;
      c.beginPath(); c.moveTo(0, PZ_TOP); c.lineTo(W, PZ_TOP); c.stroke();
      c.setLineDash ? c.setLineDash([]) : null;
      if (S.state === 'play' && S.hintT < 7) {
        c.font = 'bold 12px ' + FONT;
        c.textAlign = 'left';
        c.fillStyle = 'rgba(255,225,77,0.7)';
        c.fillText('✨ GOLDEN ZONE — 여기서 탭하면 PERFECT', 10, PZ_TOP + 16);
      }
    }

    function drawWind(c) {
      if (wind.warn > 0 && wind.t > 0) {
        c.globalAlpha = 0.5 + 0.5 * Math.sin(gtime * 20);
        c.font = '900 22px ' + FONT;
        c.textAlign = 'center';
        c.fillStyle = '#9fe9ff';
        c.fillText(wind.dir > 0 ? '💨 ⟶ ⟶' : '⟵ ⟵ 💨', W / 2, 200);
        c.globalAlpha = 1;
      }
      c.lineWidth = 2;
      for (var i = 0; i < wind.streak.length; i++) {
        var s = wind.streak[i];
        c.strokeStyle = 'rgba(159,233,255,' + s.a + ')';
        c.beginPath();
        c.moveTo(s.x, s.y);
        c.lineTo(s.x - s.len * wind.dir, s.y);
        c.stroke();
      }
    }

    function drawBoss(c) {
      if (!boss) return;
      var ent = boss.entering > 0 ? boss.entering / 1.4 : 0;
      var x = boss.x, y = boss.y - ent * 200 + Math.sin(boss.t * 2.4) * 6;
      var dy = boss.dying > 0 ? (1.6 - boss.dying) * 220 : 0;
      y += dy;
      var hurt = boss.hurt > 0;
      c.save();
      c.translate(x, y);
      if (boss.dying > 0) c.rotate((1.6 - boss.dying) * 2.5);
      // 글로우
      c.globalAlpha = 0.25;
      c.fillStyle = hurt ? '#ffffff' : '#ff3b5c';
      c.beginPath(); c.arc(0, 0, 70, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 1;
      // 몸통(연미복)
      c.fillStyle = hurt ? '#ffe0e6' : '#2a0612';
      c.beginPath();
      c.moveTo(-34, 20); c.lineTo(34, 20); c.lineTo(44, 62); c.lineTo(-44, 62);
      c.closePath(); c.fill();
      c.strokeStyle = '#ff3b5c'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#ffe14d';
      c.fillRect(-3, 26, 6, 6); c.fillRect(-3, 40, 6, 6);
      // 얼굴
      c.fillStyle = '#ffe6d0';
      c.beginPath(); c.arc(0, 0, 26, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ff2bd6'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#14060c';
      var blink = Math.floor(boss.t * 1.3) % 5 === 0;
      if (hurt || blink) { c.fillRect(-12, -4, 8, 2); c.fillRect(4, -4, 8, 2); }
      else { c.beginPath(); c.arc(-8, -3, 3.5, 0, Math.PI * 2); c.arc(8, -3, 3.5, 0, Math.PI * 2); c.fill(); }
      // 콧수염
      c.strokeStyle = '#14060c'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-14, 9); c.quadraticCurveTo(-6, 4, 0, 8); c.quadraticCurveTo(6, 4, 14, 9); c.stroke();
      // 실크햇 (패턴 시작 시 들썩)
      var hl = boss.hat > 0 ? -10 * Math.sin(boss.hat / 0.5 * Math.PI) : 0;
      c.fillStyle = '#14060c';
      c.fillRect(-30, -26 + hl, 60, 6);
      c.fillRect(-20, -62 + hl, 40, 38);
      c.strokeStyle = '#ff3b5c'; c.lineWidth = 2;
      c.strokeRect(-20, -62 + hl, 40, 38);
      c.fillStyle = '#ff3b5c';
      c.fillRect(-20, -34 + hl, 40, 6);
      // 지휘봉
      c.strokeStyle = '#ffe14d'; c.lineWidth = 4;
      var wa = Math.sin(boss.t * 4) * 0.6;
      c.beginPath(); c.moveTo(34, 26); c.lineTo(34 + Math.cos(wa - 0.8) * 40, 26 + Math.sin(wa - 0.8) * 40); c.stroke();
      c.restore();
      if (boss.dying > 0 || boss.entering > 0) return;
      // 맞힐 수 있는 영역 표시
      c.strokeStyle = 'rgba(255,225,77,' + (0.2 + 0.15 * Math.sin(gtime * 6)) + ')';
      c.lineWidth = 2;
      c.beginPath(); c.arc(x, y + 6, 66, 0, Math.PI * 2); c.stroke();
    }

    function drawBossBar(c) {
      if (!boss || boss.entering > 0) return;
      var w = 260, x = W / 2 - w / 2, y = 108;
      c.fillStyle = 'rgba(0,0,0,0.5)';
      rr(c, x - 4, y - 4, w + 8, 18, 8); c.fill();
      c.fillStyle = '#ff3b5c';
      rr(c, x, y, Math.max(0.01, w * clamp(boss.hp / boss.max, 0, 1)), 10, 5); c.fill();
      c.font = 'bold 11px ' + FONT;
      c.textAlign = 'center';
      c.fillStyle = '#ffffff';
      c.fillText('🎩 단장 Lv.' + boss.lvl + '  ' + Math.max(0, Math.ceil(boss.hp)) + '/' + boss.max, W / 2, y + 30);
    }

    function drawSpawns(c) {
      for (var i = 0; i < spawns.length; i++) {
        var s = spawns[i];
        var k = 1 - s.t / s.max;
        var col = s.type === 'bomb' ? '#ff3b5c' : (s.type === 'star' ? '#ffe14d' : TYPES[s.type].color);
        c.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(gtime * 10));
        c.strokeStyle = col;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(s.x - 14, 8); c.lineTo(s.x, 24 + k * 6); c.lineTo(s.x + 14, 8);
        c.stroke();
        c.globalAlpha = 0.12 * k;
        c.fillStyle = col;
        c.fillRect(s.x - 16, 0, 32, 140 * k);
        c.globalAlpha = 1;
        if (s.type === 'bomb') {
          c.font = 'bold 14px ' + FONT;
          c.textAlign = 'center';
          c.fillStyle = '#ff3b5c';
          c.fillText('💣', s.x, 46);
        }
      }
    }

    function drawObjects(c) {
      var i, j, o;
      // 트레일
      for (i = 0; i < objs.length; i++) {
        o = objs[i];
        var col = S.fever > 0 ? null : TYPES[o.type].color;
        var n = o.trail.length / 2;
        for (j = 0; j < n - 1; j++) {
          var k = (j + 1) / n;
          c.globalAlpha = k * (o.perfect ? 0.55 : 0.32);
          c.fillStyle = col || ('hsl(' + ((gtime * 360 + j * 22) % 360) + ',100%,60%)');
          c.beginPath();
          c.arc(o.trail[j * 2], o.trail[j * 2 + 1], o.r * 0.55 * k + 1, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.globalAlpha = 1;
      for (i = 0; i < objs.length; i++) {
        o = objs[i];
        if (o.inZone) {
          c.strokeStyle = 'rgba(255,225,77,' + (0.5 + 0.4 * Math.sin(gtime * 20)) + ')';
          c.lineWidth = 2.5;
          c.beginPath(); c.arc(o.x, o.y, o.r + 9, 0, Math.PI * 2); c.stroke();
        }
        if (o.gift) {
          c.font = 'bold 12px ' + FONT;
          c.textAlign = 'center';
          c.fillStyle = '#00f0ff';
          c.fillText('🎁', o.x, o.y - o.r - 12);
        }
        drawObject(c, o.type, o.x, o.y, o.rot, gtime, 1, 1);
        // 화면 위로 나간 물체 표시
        if (o.y < -o.r) {
          c.fillStyle = TYPES[o.type].color;
          c.beginPath();
          c.moveTo(o.x, 6); c.lineTo(o.x - 8, 20); c.lineTo(o.x + 8, 20);
          c.closePath(); c.fill();
        }
      }
    }

    function drawFx(c) {
      var i;
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        c.globalAlpha = 1 - r.t / r.life;
        c.strokeStyle = r.color;
        c.lineWidth = r.w * (1 - r.t / r.life) + 0.5;
        c.beginPath(); c.arc(r.x, r.y, r.r, 0, Math.PI * 2); c.stroke();
      }
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = p.life / p.max;
        c.globalAlpha = a;
        c.fillStyle = p.color;
        if (p.kind === 'smoke') {
          c.beginPath(); c.arc(p.x, p.y, p.size * (2 - a), 0, Math.PI * 2); c.fill();
        } else if (p.kind === 'confetti') {
          c.save();
          c.translate(p.x, p.y);
          c.rotate(p.rot);
          c.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
          c.restore();
        } else {
          c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }
      }
      c.globalAlpha = 1;
      c.textAlign = 'center';
      for (i = 0; i < pops.length; i++) {
        var pp = pops[i];
        var k = pp.t / pp.life;
        var sc = k < 0.15 ? 0.6 + k / 0.15 * 0.5 : 1.1 - Math.min(0.1, (k - 0.15));
        c.globalAlpha = 1 - Math.max(0, k - 0.6) / 0.4;
        c.font = '900 ' + Math.round(pp.size * sc) + 'px ' + FONT;
        c.fillStyle = 'rgba(0,0,0,0.5)';
        c.fillText(pp.text, pp.x + 2, pp.y + 2);
        c.fillStyle = pp.color;
        c.fillText(pp.text, pp.x, pp.y);
      }
      c.globalAlpha = 1;
    }

    function drawFeverBorder(c) {
      if (S.fever <= 0) return;
      var a = 0.55 + 0.35 * Math.sin(gtime * 10);
      var hue = (gtime * 220) % 360;
      for (var k = 0; k < 3; k++) {
        c.strokeStyle = 'hsla(' + ((hue + k * 40) % 360) + ',100%,60%,' + (a * (1 - k * 0.3)) + ')';
        c.lineWidth = 10 - k * 3;
        c.strokeRect(5 + k * 4, 5 + k * 4, W - 10 - k * 8, H - 10 - k * 8);
      }
    }

    function drawHUD(c) {
      var pal = palette(S.stage);
      var tg = c.createLinearGradient(0, 0, 0, 100);
      tg.addColorStop(0, 'rgba(5,1,15,0.85)');
      tg.addColorStop(1, 'rgba(5,1,15,0)');
      c.fillStyle = tg;
      c.fillRect(0, 0, W, 100);
      // 생명
      c.textAlign = 'left';
      c.font = '20px ' + FONT;
      var hs = '';
      for (var i = 0; i < MAX_LIVES; i++) hs += i < S.lives ? '♥' : '♡';
      c.fillStyle = S.invuln > 0 && Math.floor(gtime * 12) % 2 ? '#ffffff' : '#ff3b6b';
      c.fillText(hs, 14, 32);
      c.font = 'bold 10px ' + FONT;
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fillText('LIFE', 14, 48);
      // 점수
      c.textAlign = 'center';
      c.font = '900 30px ' + FONT;
      c.fillStyle = '#ffffff';
      c.fillText(fmt(S.score), W / 2, 36);
      c.font = 'bold 11px ' + FONT;
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillText('SCORE', W / 2, 52);
      // 스테이지 + 진행도
      c.textAlign = 'right';
      c.font = '900 18px ' + FONT;
      c.fillStyle = isBossStage(S.stage) ? '#ff3b5c' : pal.a;
      c.fillText((isBossStage(S.stage) ? '🎩 BOSS ' : 'STAGE ') + S.stage, W - 14, 30);
      if (!isBossStage(S.stage)) {
        var need = stageParams(S.stage).need;
        var prog = clamp(S.stageTosses / need, 0, 1);
        c.fillStyle = 'rgba(255,255,255,0.15)';
        c.fillRect(W - 124, 40, 110, 6);
        c.fillStyle = pal.b;
        c.fillRect(W - 124, 40, 110 * prog, 6);
        c.font = 'bold 10px ' + FONT;
        c.fillStyle = 'rgba(255,255,255,0.6)';
        c.fillText('토스 ' + Math.min(S.stageTosses, need) + '/' + need, W - 14, 60);
      }
      // 콤보
      if (S.combo > 0) {
        c.textAlign = 'center';
        var pulse = 1 + Math.min(0.3, S.combo * 0.01);
        c.font = '900 ' + Math.round(19 * pulse) + 'px ' + FONT;
        c.fillStyle = S.fever > 0 ? '#ff8a2b' : '#ffe14d';
        c.fillText(S.combo + ' COMBO  ×' + totalMult().toFixed(1), W / 2, 76);
        if (S.fever <= 0) {
          c.font = 'bold 10px ' + FONT;
          c.fillStyle = 'rgba(255,255,255,0.55)';
          c.fillText('FEVER까지 PERFECT ' + Math.max(0, S.nextFever - S.combo), W / 2, 92);
        }
      }
      // 피버 게이지
      if (S.fever > 0) {
        c.fillStyle = 'rgba(255,255,255,0.15)';
        c.fillRect(W / 2 - 80, 88, 160, 5);
        c.fillStyle = 'hsl(' + ((gtime * 300) % 360) + ',100%,60%)';
        c.fillRect(W / 2 - 80, 88, 160 * clamp(S.fever / FEVER_DUR, 0, 1), 5);
        c.font = '900 13px ' + FONT;
        c.textAlign = 'center';
        c.fillStyle = '#ff8a2b';
        c.fillText('🔥 FEVER ×' + FEVER_MUL, W / 2, 108);
      }
      // 첫 몇 초 조작 힌트
      if (S.hintT < 5 && S.state === 'play') {
        c.globalAlpha = Math.min(1, (5 - S.hintT) / 1.5);
        c.font = 'bold 13px ' + FONT;
        c.textAlign = 'center';
        c.fillStyle = '#ffffff';
        c.fillText('👆 물체 탭 = 토스 · 손 드래그 / ←→ · Space = 손 토스', W / 2, HAND_Y + 52);
        c.globalAlpha = 1;
      }
    }

    function drawBanners(c) {
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var k = b.t / b.life;
        var ease = k < 0.15 ? k / 0.15 : 1;
        var a = k > 0.75 ? (1 - k) / 0.25 : 1;
        var y = 300 + i * 70;
        c.globalAlpha = a;
        c.textAlign = 'center';
        c.font = '900 ' + Math.round(34 * (0.7 + 0.3 * ease)) + 'px ' + FONT;
        c.fillStyle = 'rgba(0,0,0,0.45)';
        c.fillText(b.text, W / 2 + 2, y + 2);
        c.fillStyle = b.color;
        c.fillText(b.text, W / 2, y);
        if (b.sub) {
          c.font = 'bold 14px ' + FONT;
          c.fillStyle = '#ffffff';
          c.fillText(b.sub, W / 2, y + 26);
        }
      }
      c.globalAlpha = 1;
    }

    function render() {
      if (!ctx) return;
      var c = ctx;
      c.setTransform(viewScale, 0, 0, viewScale, 0, 0);
      c.globalAlpha = 1;
      drawBackground(c);
      c.save();
      if (S.shake > 0) c.translate(rand(-S.shake, S.shake), rand(-S.shake, S.shake));
      drawStage(c);
      if (S.state !== 'ready') drawZone(c);
      drawWind(c);
      drawBoss(c);
      drawSpawns(c);
      drawObjects(c);
      var pal = palette(S.stage);
      var ha = S.invuln > 0 && Math.floor(gtime * 14) % 2 ? 0.4 : 1;
      drawHands(c, hands.x, HAND_Y, HAND_W, S.fever > 0 ? '#ff8a2b' : pal.a, pal.b, hands.pump, ha);
      if (hands.buffer > 0) {
        c.strokeStyle = 'rgba(255,225,77,' + (hands.buffer / 0.14) + ')';
        c.lineWidth = 3;
        c.beginPath(); c.ellipse(hands.x, HAND_Y, HAND_W / 2 + 10, 22, 0, 0, Math.PI * 2); c.stroke();
      }
      drawFx(c);
      c.restore();
      drawFeverBorder(c);
      if (S.state !== 'ready') { drawHUD(c); drawBossBar(c); }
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
    function toVirtual(e) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      if (!rect || !rect.width || !rect.height) return { x: W / 2, y: H / 2 };
      var cx = Number(e.clientX), cy = Number(e.clientY);
      if (!isFinite(cx)) cx = rect.left + rect.width / 2;
      if (!isFinite(cy)) cy = rect.top + rect.height / 2;
      return { x: (cx - rect.left) / rect.width * W, y: (cy - rect.top) / rect.height * H };
    }
    // 탭 지점에서 토스할 물체 찾기 (폭탄은 판정이 더 좁다)
    function findTapTarget(px, py) {
      var best = null, bestY = -1, bomb = null;
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (o.dead) continue;
        var dx = o.x - px, dy = o.y - py;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (o.type === 'bomb') { if (dist < o.r + 4) bomb = o; continue; }
        if (dist < o.r + 26 && o.y > bestY) { best = o; bestY = o.y; }
      }
      return best || bomb;
    }
    function onPointerDown(e) {
      if (paused || destroyed) return;
      if (S.state !== 'play') return;
      if (e.button != null && e.button > 0) return;
      if (e.cancelable && e.preventDefault) e.preventDefault();
      markPlay();
      var v = toVirtual(e);
      var o = findTapTarget(v.x, v.y);
      if (o) {
        if (o.type === 'bomb') { hitBomb(o, 'tap'); return; }
        if (o.type === 'star') { collectStar(o); return; }
        if (o.cd > 0) return;
        if (o.y < TAP_MIN_Y) { popup(o.x, o.y + 40, '너무 높아요!', '#9fe9ff', 14); return; }
        var perfect = (o.vy > 0 && o.y >= PZ_TOP) || (S.fever > 0 && o.vy > 0 && o.y >= PZ_TOP - 120);
        tossObj(o, perfect ? 'perfect' : 'good', 'tap');
        return;
      }
      // 빈 곳: 손을 그쪽으로 끌고 손 토스
      input.drag = true;
      input.pid = e.pointerId;
      input.dragX = v.x;
      try { if (canvas.setPointerCapture && e.pointerId != null) canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      if (v.y > PZ_TOP - 60) handToss();
    }
    function onPointerMove(e) {
      if (paused || !input.drag) return;
      if (input.pid != null && e.pointerId != null && e.pointerId !== input.pid) return;
      input.dragX = toVirtual(e).x;
    }
    function onPointerUp(e) {
      if (input.pid != null && e && e.pointerId != null && e.pointerId !== input.pid) return;
      input.drag = false;
      input.pid = null;
    }
    function keyName(e) { return e.code || e.key || ''; }
    function isLeft(k, key) { return k === 'ArrowLeft' || k === 'KeyA' || key === 'ArrowLeft' || key === 'a' || key === 'A'; }
    function isRight(k, key) { return k === 'ArrowRight' || k === 'KeyD' || key === 'ArrowRight' || key === 'd' || key === 'D'; }
    function isToss(k, key) { return k === 'Space' || key === ' ' || k === 'ArrowUp' || k === 'KeyW' || key === 'w' || key === 'W'; }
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
      if (isToss(k, key)) { if (!e.repeat) handToss(); }
      else if (isLeft(k, key)) { input.left = true; input.drag = false; }
      else if (isRight(k, key)) { input.right = true; input.drag = false; }
      else if (k === 'ArrowDown') handled = true;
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
      if (isLeft(k, key)) input.left = false;
      else if (isRight(k, key)) input.right = false;
    }
    function clearInput() {
      input.left = false; input.right = false;
      input.drag = false; input.pid = null;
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
      if (!destroyed) render();
    }
    if (typeof api.setPauseHandler === 'function') {
      try { api.setPauseHandler(onPause); } catch (e1) { /* 무시 */ }
    }

    /* 시작: 데모 저글링 + 시작 카드 */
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
      objs = []; parts = []; rings = []; pops = []; banners = []; spawns = [];
      boss = null;
    }

    return {
      destroy: destroy,
      // 검수 전용 훅 — 평소에는 존재하지 않음(window.__GL_QA 를 켯을 때만)
      __qa: window.__GL_QA ? {
        state: function () {
          return {
            state: S.state, stage: S.stage, score: S.score, lives: S.lives, tosses: S.tosses,
            stageTosses: S.stageTosses, need: stageParams(S.stage).need, fever: S.fever,
            handX: Math.round(hands.x),
            objs: objs.filter(function (o) { return !o.dead; }).map(function (o) {
              return { x: Math.round(o.x), y: Math.round(o.y), vy: Math.round(o.vy), t: o.type };
            })
          };
        },
        press: function (x) { hands.x = x; hands.targetX = x; },
        tap: function () { handToss(); },
        tick: function (dt) { update(dt || 0.016); }
      } : undefined
    };
  }

  /* ───────────────────────── 등록 ───────────────────────── */
  var def = {
    id: ID,
    title: '네온 서커스 저글링',
    icon: '🤹',
    genre: 'action',
    badge: '물리 저글링',
    isNew: false,
    accent: '#ff2bd6',
    desc: '떨어지는 네온 공·곤봉·횃불을 탭으로 띄워라! 골든 존 PERFECT로 콤보를 쌓아 FEVER, 5스테이지마다 단장 보스.',
    keywords: '네온 서커스 저글링 저글링 공 던지기 서커스 물리 콤보 저글 juggling circus',
    best: function (v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  };
  if (window.GameLand && typeof window.GameLand.register === 'function') {
    window.GameLand.register(def);
  }
})();
