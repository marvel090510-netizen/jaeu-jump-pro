/* 🤺 네온 펜싱 듀얼 — GameLand module (id: neon-fencing)
 * 사이드뷰 1:1 네온 펜싱: 거리 조절 · 런지 · 패리 · 리포스트 · 플레슈.
 * 가상 해상도 480×854, 단일 IIFE, window.GameLand.register 만 사용.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  /* ───────────────────────── 상수 ───────────────────────── */
  var ID = 'neon-fencing';
  var W = 480, H = 854;
  var GROUND = 520;              // 피스트 바닥 화면 y
  var WORLD = 720;               // 피스트 월드 폭
  var PISTE_L = 46, PISTE_R = 674;
  var REACH = 104;               // 런지 임팩트 시 몸통 간 최대 거리
  var LUNGE_STEP = 46;           // 런지 전진 거리
  var LUNGE_DUR = 0.2;           // 런지 전체 시간
  var IMPACT_T = 0.13;           // 런지 시작 후 임팩트 시점
  var MIN_GAP = 44;              // 두 선수 최소 간격
  var COIN_CAP = 40;             // 한 판 최대 코인
  var FEVER_DUR = 9;             // 피버 지속(초)
  var FEVER_MUL = 2.5;           // 피버 배수
  var FEVER_STEP = 6;            // 피버 발동 콤보 간격
  var BOUT_TIME = 60;            // 경기 제한시간
  var MAX_LIVES = 3;
  var BASE_PARRY = 0.24;         // 기본 패리 자세 유지
  var BASE_PERFECT = 0.09;       // 퍼펙트 패리 판정
  var COST_LUNGE = 18, COST_PARRY = 8, COST_FLECHE = 25;
  var FONT = "'Pretendard','Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif";
  var P_COLOR = '#2bf3ff', P_GLOW = '#00b8ff';

  // AI 스타일 — 경기마다 순환하며 단계별로 강해짐
  var STYLES = {
    rookie: { key: 'rookie', title: '견습 검객', names: ['루키 진', '루키 하랑', '루키 도윤'], color: '#7dff6b', tele: 0.62, aggr: 0.45, parry: 0.12, evade: 0.08, feint: 0, fleche: 0, dbl: 0, speed: 110, pref: 200, touches: 3, desc: '느린 예비동작 · 패리 거의 없음' },
    guard: { key: 'guard', title: '철벽 디펜더', names: ['아이언 세라', '아이언 무진', '아이언 루나'], color: '#ffd23f', tele: 0.55, aggr: 0.3, parry: 0.46, evade: 0.12, feint: 0, fleche: 0, dbl: 0.1, speed: 118, pref: 182, touches: 3, desc: '패리 후 반격이 특기' },
    rush: { key: 'rush', title: '번개 러셔', names: ['볼트 카이', '볼트 미르', '볼트 한결'], color: '#ff8a2b', tele: 0.46, aggr: 0.9, parry: 0.14, evade: 0.05, feint: 0.05, fleche: 0.28, dbl: 0.1, speed: 172, pref: 160, touches: 3, desc: '쉴 새 없는 공격 · 플레슈 돌진' },
    phantom: { key: 'phantom', title: '환영 페인터', names: ['미라주 엘', '미라주 소이', '미라주 레온'], color: '#b46bff', tele: 0.5, aggr: 0.62, parry: 0.24, evade: 0.22, feint: 0.4, fleche: 0.12, dbl: 0.1, speed: 150, pref: 190, touches: 3, desc: '페인트(속임수) 공격에 주의' },
    boss: { key: 'boss', title: '네온 챔피언', names: ['챔피언 아스트라', '크롬 마에스트로', '플라즈마 황제'], color: '#ff2b6b', tele: 0.44, aggr: 0.76, parry: 0.34, evade: 0.14, feint: 0.25, fleche: 0.3, dbl: 0.38, speed: 165, pref: 176, touches: 5, desc: '연속 공격 · 페인트 · 플레슈 총동원' }
  };
  var STYLE_ORDER = ['rookie', 'guard', 'rush', 'phantom'];

  var ITEMS = [
    { id: 'stam', icon: '🧃', name: '스태미나 드링크', desc: '최대 스태미나 +20 · 회복 +15%' },
    { id: 'parry', icon: '🛡️', name: '패리 확장', desc: '패리 판정 시간 +0.05초' },
    { id: 'focus', icon: '🎯', name: '집중의 눈', desc: '퍼펙트 패리 판정 +0.03초' },
    { id: 'blade', icon: '🗡️', name: '롱 블레이드', desc: '공격 사거리 +10' },
    { id: 'legs', icon: '⚡', name: '번개 스텝', desc: '이동 속도 +15%' },
    { id: 'heart', icon: '❤️', name: '응급 키트', desc: '라이프 +1 (최대 3)' },
    { id: 'fleche', icon: '🌠', name: '플레슈 코어', desc: '다음 경기 필살 게이지 가득' },
    { id: 'fever', icon: '🔥', name: '피버 엔진', desc: '피버 지속 +2초' }
  ];

  /* ───────────────────────── 유틸 ───────────────────────── */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function damp(rate, dt) { return 1 - Math.exp(-rate * dt); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); }
  function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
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

  // 경기 번호 → 상대 설정
  function boutStyle(n) {
    if (n % 5 === 0) return STYLES.boss;
    return STYLES[STYLE_ORDER[((n - 1) % 5) % 4]];
  }
  function boutOpponent(n) {
    var st = boutStyle(n);
    var cycle = Math.floor((n - 1) / 5);
    var k = clamp((n - 1) / 16, 0, 1);
    var name = st.names[cycle % st.names.length];
    return {
      style: st,
      name: name,
      title: (cycle > 0 && st.key !== 'boss' ? '엘리트 ' : '') + st.title,
      color: st.color,
      tele: Math.max(0.26, st.tele * (1 - 0.38 * k)),
      aggr: Math.min(1.4, st.aggr * (1 + 0.45 * k)),
      parry: Math.min(0.62, st.parry + 0.16 * k),
      evade: Math.min(0.35, st.evade + 0.08 * k),
      feint: Math.min(0.5, st.feint + (n > 6 ? 0.08 : 0)),
      fleche: Math.min(0.45, st.fleche + (n > 7 ? 0.08 : 0)),
      dbl: Math.min(0.55, st.dbl + 0.12 * k),
      hide: clamp((n - 6) * 0.05, 0, 0.4),   // 고레벨: 예고 링이 늦게 나타남
      speed: st.speed * (1 + 0.2 * k),
      pref: st.pref,
      touches: st.touches,
      boss: st.key === 'boss',
      level: n
    };
  }

  /* ───────────────────────── 펜서 포즈 / 그리기 ───────────────────────── */
  // p: { x(화면), facing, lunge 0..1, arm 0..1, guard 0..1, stagger 0..1, bob, color, glow, alpha, ghost, hit, tele, scale }
  function fencerJoints(p) {
    var f = p.facing, x = p.x, G = p.ground == null ? GROUND : p.ground;
    var l = clamp(p.lunge || 0, 0, 1), a = clamp(p.arm || 0, 0, 1), g = clamp(p.guard || 0, 0, 1), s = clamp(p.stagger || 0, 0, 1);
    var bob = p.bob || 0;
    var J = {};
    J.hip = { x: x - f * s * 6, y: G - 80 + bob * 3 + l * 16 };
    J.bFoot = { x: x - f * (34 + l * 30), y: G };
    J.fFoot = { x: x + f * (30 + l * 48), y: G };
    J.bKnee = { x: x - f * (24 + l * 18), y: G - 40 + l * 12 };
    J.fKnee = { x: x + f * (30 + l * 40), y: G - 44 + l * 6 };
    J.neck = { x: x + f * (5 + l * 16 - s * 16), y: J.hip.y - 58 + l * 4 + s * 4 };
    J.head = { x: J.neck.x + f * (3 - s * 4), y: J.neck.y - 16 };
    J.sh = { x: J.neck.x + f * 3, y: J.neck.y + 5 };
    J.hand = { x: J.sh.x + f * (22 + a * 30 - g * 6), y: J.sh.y + 12 - a * 10 - g * 18 };
    J.elbow = { x: lerp(J.sh.x, J.hand.x, 0.5) + 0, y: lerp(J.sh.y, J.hand.y, 0.5) + 6 * (1 - a) };
    var ang = -0.16 + a * 0.16 - g * 0.95 + s * 0.6;
    var bl = 94;
    J.tip = { x: J.hand.x + Math.cos(ang) * bl * f, y: J.hand.y + Math.sin(ang) * bl };
    var raise = 1 - l;
    J.bHand = { x: lerp(J.sh.x - f * 44, J.sh.x - f * 24, raise), y: lerp(J.hip.y - 6, J.sh.y - 30, raise) };
    J.bElbow = { x: lerp(J.sh.x - f * 24, J.sh.x - f * 22, raise), y: lerp(J.sh.y + 10, J.sh.y - 6, raise) };
    return J;
  }

  function strokeLimbs(ctx, J, w) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(J.bFoot.x, J.bFoot.y); ctx.lineTo(J.bKnee.x, J.bKnee.y); ctx.lineTo(J.hip.x, J.hip.y);
    ctx.lineTo(J.fKnee.x, J.fKnee.y); ctx.lineTo(J.fFoot.x, J.fFoot.y);
    ctx.moveTo(J.hip.x, J.hip.y); ctx.lineTo(J.neck.x, J.neck.y);
    ctx.moveTo(J.sh.x, J.sh.y); ctx.lineTo(J.elbow.x, J.elbow.y); ctx.lineTo(J.hand.x, J.hand.y);
    ctx.moveTo(J.sh.x, J.sh.y); ctx.lineTo(J.bElbow.x, J.bElbow.y); ctx.lineTo(J.bHand.x, J.bHand.y);
    ctx.stroke();
  }

  function drawFencer(ctx, p) {
    var J = fencerJoints(p);
    var f = p.facing;
    var alpha = p.alpha == null ? 1 : p.alpha;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (p.ghost) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = p.color;
      strokeLimbs(ctx, J, 7);
      ctx.beginPath(); ctx.moveTo(J.hand.x, J.hand.y); ctx.lineTo(J.tip.x, J.tip.y); ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(J.head.x, J.head.y, 12, 0, Math.PI * 2); ctx.fillStyle = p.color; ctx.fill();
      ctx.restore();
      return J;
    }
    // 바닥 그림자 / 반사
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillStyle = p.glow || p.color;
    ctx.beginPath(); ctx.ellipse((J.bFoot.x + J.fFoot.x) / 2, GROUND + 3, Math.abs(J.fFoot.x - J.bFoot.x) / 2 + 14, 6, 0, 0, Math.PI * 2); ctx.fill();
    // 글로우 레이어
    ctx.globalAlpha = alpha * 0.18;
    ctx.strokeStyle = p.glow || p.color;
    strokeLimbs(ctx, J, 20);
    ctx.globalAlpha = alpha * 0.35;
    strokeLimbs(ctx, J, 12);
    // 본체
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = p.hit > 0 ? '#ffffff' : '#eaf6ff';
    strokeLimbs(ctx, J, 7);
    ctx.strokeStyle = p.color;
    strokeLimbs(ctx, J, 2.5);
    // 칼
    var bladeCol = p.tele > 0 ? 'rgba(255,60,90,' : (p.guard > 0.3 ? 'rgba(120,255,200,' : 'rgba(255,255,255,');
    ctx.strokeStyle = bladeCol + '0.28)';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(J.hand.x, J.hand.y); ctx.lineTo(J.tip.x, J.tip.y); ctx.stroke();
    ctx.strokeStyle = bladeCol + '1)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(J.hand.x, J.hand.y); ctx.lineTo(J.tip.x, J.tip.y); ctx.stroke();
    // 가드(벨 가드)
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.ellipse(J.hand.x + f * 4, J.hand.y, 3, 7, 0, 0, Math.PI * 2); ctx.fill();
    // 칼끝 빛
    ctx.globalAlpha = alpha * (0.5 + (p.arm || 0) * 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(J.tip.x, J.tip.y, 3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = alpha;
    // 마스크
    ctx.fillStyle = '#0a0c1a';
    ctx.beginPath(); ctx.arc(J.head.x, J.head.y, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = p.hit > 0 ? '#ffffff' : p.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (var m = -1; m <= 1; m++) {
      ctx.beginPath();
      ctx.moveTo(J.head.x + f * 2, J.head.y + m * 5);
      ctx.lineTo(J.head.x + f * 11, J.head.y + m * 5);
      ctx.stroke();
    }
    // 바이브 (목 보호대)
    ctx.fillStyle = p.color;
    ctx.fillRect(J.head.x - 6, J.head.y + 10, 12, 3);
    ctx.restore();
    return J;
  }

  /* ───────────────────────── 허브 프리뷰 ───────────────────────── */
  function preview(ctx, w, h, t) {
    if (!ctx) return;
    var s = (typeof t === 'number' && isFinite(t)) ? t : 0;
    if (s > 500) s = s / 1000;
    s = s % 3600;
    w = w || 240; h = h || 160;
    ctx.save();
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#14002e');
    g.addColorStop(1, '#03010c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 스포트라이트
    for (var k = 0; k < 3; k++) {
      var sx = w * (0.2 + k * 0.3) + Math.sin(s * 0.8 + k * 2) * w * 0.08;
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = k === 1 ? '#ff2bd6' : '#2bf3ff';
      ctx.beginPath(); ctx.moveTo(sx - 6, 0); ctx.lineTo(sx + 6, 0); ctx.lineTo(sx + w * 0.16, h * 0.86); ctx.lineTo(sx - w * 0.16, h * 0.86); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 관중 라인
    ctx.fillStyle = 'rgba(40,20,80,0.9)';
    for (var c = 0; c < 26; c++) {
      var cx = (c / 25) * w;
      ctx.beginPath(); ctx.arc(cx, h * 0.5 + Math.sin(s * 4 + c) * 1.5, w * 0.022, 0, Math.PI * 2); ctx.fill();
    }
    // 피스트
    var gy = h * 0.84;
    ctx.fillStyle = '#0c0a24';
    ctx.fillRect(0, gy, w, h - gy);
    ctx.strokeStyle = '#2bf3ff';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,43,214,0.6)';
    ctx.beginPath(); ctx.moveTo(w / 2, gy); ctx.lineTo(w / 2, h); ctx.stroke();
    // 결투 애니메이션: 1.6초 주기 — 공격, 패리, 리포스트
    var cyc = s % 1.6;
    var lungeA = cyc < 0.5 ? Math.sin(cyc / 0.5 * Math.PI) : 0;
    var lungeB = cyc > 0.7 && cyc < 1.2 ? Math.sin((cyc - 0.7) / 0.5 * Math.PI) : 0;
    var guardB = cyc > 0.2 && cyc < 0.5 ? 1 : 0;
    var guardA = cyc > 0.85 && cyc < 1.15 ? 1 : 0;
    var sc = h / 330;
    ctx.save();
    ctx.translate(0, gy);
    ctx.scale(sc, sc);
    ctx.translate(0, -GROUND);
    var cxm = w / 2 / sc;
    var bobA = Math.sin(s * 5) * 1, bobB = Math.sin(s * 5 + 1.3) * 1;
    for (var tr = 3; tr >= 1; tr--) {
      if (lungeA > 0.3) drawFencer(ctx, { x: cxm - 82 - tr * 8, facing: 1, lunge: lungeA, arm: lungeA, color: P_COLOR, ghost: true, alpha: 0.12 * (4 - tr) });
      if (lungeB > 0.3) drawFencer(ctx, { x: cxm + 82 + tr * 8, facing: -1, lunge: lungeB, arm: lungeB, color: '#ff2bd6', ghost: true, alpha: 0.12 * (4 - tr) });
    }
    var JA = drawFencer(ctx, { x: cxm - 82 + lungeA * 26, facing: 1, lunge: lungeA, arm: lungeA, guard: guardA, bob: bobA, color: P_COLOR, glow: P_GLOW });
    drawFencer(ctx, { x: cxm + 82 - lungeB * 26, facing: -1, lunge: lungeB, arm: lungeB, guard: guardB, bob: bobB, color: '#ff2bd6', glow: '#ff2bd6' });
    // 블레이드 충돌 스파크
    if (lungeA > 0.8 || lungeB > 0.8) {
      var spx = lungeA > 0.8 ? JA.tip.x : cxm;
      for (var sp = 0; sp < 8; sp++) {
        var an = sp / 8 * Math.PI * 2 + s * 7;
        ctx.strokeStyle = sp % 2 ? '#ffe14d' : '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(spx + Math.cos(an) * 6, JA.tip.y + Math.sin(an) * 6);
        ctx.lineTo(spx + Math.cos(an) * 18, JA.tip.y + Math.sin(an) * 18);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(s * 6);
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold ' + Math.max(10, Math.round(h * 0.09)) + 'px ' + FONT;
    ctx.textAlign = 'left';
    ctx.fillText(cyc < 0.8 ? 'PARRY!' : 'RIPOSTE!', 8, Math.max(14, h * 0.13));
    ctx.restore();
  }

  /* ───────────────────────── 스타일 ───────────────────────── */
  var CSS = [
    '.gl-nfc{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#04010d;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';}',
    '.gl-nfc [hidden]{display:none!important;}',
    '.gl-nfc .gl-nfc-cv{display:block;touch-action:none;outline:none;}',
    '.gl-nfc .gl-nfc-card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(90%,410px);max-height:94%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;border-radius:20px;background:rgba(8,4,26,0.93);border:2px solid rgba(43,243,255,0.55);box-shadow:0 0 24px rgba(43,243,255,0.35),inset 0 0 22px rgba(255,43,214,0.18);color:#eafcff;text-align:center;z-index:5;}',
    '.gl-nfc .gl-nfc-title{margin:0 0 4px;font-size:25px;font-weight:900;letter-spacing:-0.5px;color:#fff;text-shadow:0 0 10px #ff2bd6,0 0 22px #2bf3ff;}',
    '.gl-nfc .gl-nfc-sub{margin:0 0 12px;font-size:13px;color:#9fe9ff;opacity:.9;}',
    '.gl-nfc .gl-nfc-how{list-style:none;margin:0 0 12px;padding:0;text-align:left;font-size:13px;line-height:1.5;}',
    '.gl-nfc .gl-nfc-how li{padding:6px 8px;margin-bottom:5px;border-radius:10px;background:rgba(43,243,255,0.07);border:1px solid rgba(43,243,255,0.16);}',
    '.gl-nfc .gl-nfc-how b{color:#ffe14d;}',
    '.gl-nfc .gl-nfc-btn{appearance:none;border:0;cursor:pointer;margin-top:4px;padding:13px 26px;border-radius:999px;font:900 18px ' + FONT + ';color:#12002e;background:linear-gradient(90deg,#2bf3ff,#ff2bd6);box-shadow:0 0 16px rgba(255,43,214,0.6);}',
    '.gl-nfc .gl-nfc-btn:active{transform:scale(0.96);}',
    '.gl-nfc .gl-nfc-rows{margin:10px 0 14px;display:grid;grid-template-columns:1fr auto;gap:6px 12px;text-align:left;font-size:14px;}',
    '.gl-nfc .gl-nfc-rows span:nth-child(even){text-align:right;font-weight:800;color:#fff;}',
    '.gl-nfc .gl-nfc-big{font-size:40px;font-weight:900;color:#ffe14d;text-shadow:0 0 14px rgba(255,225,77,0.7);margin:4px 0;}',
    '.gl-nfc .gl-nfc-new{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:12px;background:#ff2bd6;color:#fff;}',
    '.gl-nfc .gl-nfc-rank{font-size:15px;color:#9fe9ff;margin-bottom:4px;}',
    '.gl-nfc .gl-nfc-keys{font-size:11.5px;color:#9fe9ff;opacity:.75;margin-top:10px;}',
    '.gl-nfc .gl-nfc-items{display:flex;flex-direction:column;gap:8px;margin:10px 0 4px;}',
    '.gl-nfc .gl-nfc-item{appearance:none;cursor:pointer;display:flex;align-items:center;gap:12px;text-align:left;padding:12px 14px;border-radius:14px;border:1.5px solid rgba(43,243,255,0.4);background:rgba(43,243,255,0.08);color:#eafcff;font:600 14px ' + FONT + ';}',
    '.gl-nfc .gl-nfc-item:active{transform:scale(0.97);}',
    '.gl-nfc .gl-nfc-item i{font-style:normal;font-size:28px;}',
    '.gl-nfc .gl-nfc-item b{display:block;font-size:15.5px;color:#ffe14d;}',
    '.gl-nfc .gl-nfc-item small{display:block;font-size:12.5px;color:#bfefff;opacity:.9;}',
    '.gl-nfc .gl-nfc-next{font-size:13px;color:#ffb4e6;margin-top:6px;}'
  ].join('\n');

  var START_HTML = [
    '<div class="gl-nfc-title">🤺 네온 펜싱 듀얼</div>',
    '<div class="gl-nfc-sub">네온 피스트 위의 1:1 검투, 챔피언을 쓰러뜨려라!</div>',
    '<ul class="gl-nfc-how">',
    '<li>↔️ <b>◀ 후퇴 · ▶ 전진</b> (A·D / ← →) 로 거리를 재라 — 상대 공격은 물러나서 <b>헛치게</b> 할 수도 있다</li>',
    '<li>⚔️ <b>런지</b> (J / Space) : 사거리 안에서 찌르기 · 🛡️ <b>패리</b> (K / Shift) : 막기</li>',
    '<li>🔴 상대 공격 전 <b>빨간 링</b>이 줄어든다 — 링이 닫히는 순간 패리하면 <b>PERFECT!</b></li>',
    '<li>⚡ 패리 성공 직후 런지 = <b>리포스트</b> (막을 수 없는 반격, 고득점)</li>',
    '<li>🌠 필살 게이지가 차면 <b>플레슈</b> (L / F) 돌진 · 경기 사이 <b>아이템</b> 선택 · 5경기마다 <b>👑 챔피언</b></li>',
    '<li>🔥 연속 터치·패리로 콤보 ' + FEVER_STEP + ' 달성 시 <b>FEVER</b> (점수 ×' + FEVER_MUL + ')</li>',
    '</ul>',
    '<button type="button" class="gl-nfc-btn" data-act="start">🤺 앙 가르드!</button>',
    '<div class="gl-nfc-keys">PC: A·D 이동 · J 런지 · K 패리 · L 플레슈 · Enter 시작 · 1/2/3 아이템</div>'
  ].join('');

  var SHOP_HTML = [
    '<div class="gl-nfc-title" data-k="shopTitle">🏅 승리!</div>',
    '<div class="gl-nfc-sub">다음 경기 전에 장비 하나를 골라라</div>',
    '<div class="gl-nfc-items" data-k="items"></div>',
    '<div class="gl-nfc-next" data-k="next"></div>'
  ].join('');

  var RESULT_HTML = [
    '<div class="gl-nfc-title">🏁 경기 종료</div>',
    '<div class="gl-nfc-rank" data-k="rank"></div>',
    '<div class="gl-nfc-big" data-k="score">0</div>',
    '<div class="gl-nfc-rows">',
    '<span>🏆 최고 기록</span><span data-k="best">0</span>',
    '<span>🤺 승리한 경기</span><span data-k="wins">0</span>',
    '<span>🚩 도달 경기</span><span data-k="bout">1</span>',
    '<span>👑 챔피언 격파</span><span data-k="boss">0</span>',
    '<span>🔗 최고 콤보</span><span data-k="combo">0</span>',
    '<span>✨ 퍼펙트 패리</span><span data-k="perfect">0</span>',
    '<span>⚡ 리포스트 / 플레슈</span><span data-k="ripo">0</span>',
    '<span>🪙 획득 코인</span><span data-k="coins">0</span>',
    '</div>',
    '<button type="button" class="gl-nfc-btn" data-act="retry">🔁 다시 도전</button>'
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
      if (S && S.demo) return;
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
    wrap.className = 'gl-nfc';
    var canvas = doc.createElement('canvas');
    canvas.className = 'gl-nfc-cv';
    canvas.width = W; canvas.height = H;
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('aria-label', '네온 펜싱 듀얼 게임 화면');
    wrap.appendChild(canvas);
    var startCard = doc.createElement('div');
    startCard.className = 'gl-nfc-card';
    startCard.innerHTML = START_HTML;
    wrap.appendChild(startCard);
    var shopCard = doc.createElement('div');
    shopCard.className = 'gl-nfc-card';
    shopCard.innerHTML = SHOP_HTML;
    shopCard.hidden = true;
    wrap.appendChild(shopCard);
    var resultCard = doc.createElement('div');
    resultCard.className = 'gl-nfc-card';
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
    var S = null, P = null, A = null, O = null, cam = { x: (WORLD - W) / 2 };
    var parts = [], rings = [], pops = [], banners = [];
    var input = { left: false, right: false, demoDir: 0 };
    var ptrs = {};                 // pointerId → 버튼 id
    var btnDown = { back: false, fwd: false, parry: 0, lunge: 0, fleche: 0 };
    var gtime = 0;

    // 패럴랙스 레이어 — 인스턴스마다 한 번 생성
    var stars = [], crowd = [], lights = [];
    (function buildScene() {
      var i;
      for (i = 0; i < 60; i++) stars.push({ x: rand(0, 900), y: rand(130, 330), r: rand(0.5, 1.8), tw: rand(0, 6) });
      for (var row = 0; row < 3; row++) {
        for (i = 0; i < 34; i++) {
          crowd.push({ row: row, x: i * 26 + rand(-6, 6) + row * 9, h: rand(0.85, 1.15), ph: rand(0, 6), phone: Math.random() < 0.18, hue: Math.random() < 0.5 ? 0 : 1 });
        }
      }
      for (i = 0; i < 5; i++) lights.push({ x: 80 + i * 150, ph: rand(0, 6), col: i % 2 ? '#ff2bd6' : '#2bf3ff' });
    })();

    function newFencer(side, x, color, glow) {
      return {
        side: side, x: x, facing: side === 'p' ? 1 : -1, state: 'idle', st: 0, dur: 0, kind: '',
        baseX: x, step: 0, impact: IMPACT_T, ldur: LUNGE_DUR, resolved: false, whiff: false, recFrom: x,
        parryLen: BASE_PARRY, riposteT: 0, hit: 0, vx: 0, seed: rand(0, 6),
        vis: { lunge: 0, arm: 0.15, guard: 0, stagger: 0 }, trail: [], trailT: 0,
        color: color, glow: glow, reachBonus: 0, moveDir: 0,
        cd: 1, reactT: 0, reactLen: 0, followUp: '', pressT: 0
      };
    }

    function freshUpgrades() {
      return { stamMax: 100, regen: 22, parry: 0, perfect: 0, reach: 0, speed: 1, fever: 0, flecheStart: false };
    }

    function resetRun(demo) {
      parts = []; rings = []; pops = []; banners = [];
      S = {
        state: demo ? 'ready' : 'intro', demo: !!demo, score: 0, lives: MAX_LIVES, bout: 1,
        combo: 0, maxCombo: 0, fever: 0, nextFever: FEVER_STEP, special: 0, stam: 100,
        up: freshUpgrades(), pTouch: 0, aTouch: 0, timeLeft: BOUT_TIME, sudden: false, phase2: false,
        flawless: true, lastTouch: '', stT: 0, introDur: 1.8, wonBout: false,
        wins: 0, bosses: 0, perfects: 0, parries: 0, ripostes: 0, fleches: 0, dodges: 0, touches: 0,
        played: false, shake: 0, flash: 0, flashColor: '#ffffff', slow: 0, buf: null, bufT: 0,
        tiredT: 0, earned: 0, newBest: false, resultShown: true, shopItems: [], hintT: 0, feverPulse: 0
      };
      startBout(demo ? 1 + Math.floor(Math.random() * 5) : 1, true);
    }

    function startBout(n, silent) {
      S.bout = n;
      O = boutOpponent(n);
      S.pTouch = 0; S.aTouch = 0; S.timeLeft = BOUT_TIME; S.sudden = false; S.phase2 = false;
      S.flawless = true; S.lastTouch = ''; S.buf = null;
      S.stam = S.up.stamMax;
      if (S.up.flecheStart) { S.special = 100; S.up.flecheStart = false; }
      P = newFencer('p', 260, P_COLOR, P_GLOW);
      A = newFencer('a', 460, O.color, O.color);
      P.reachBonus = S.up.reach;
      A.reachBonus = O.boss ? 6 : 0;
      cam.x = (WORLD - W) / 2;
      S.state = S.demo ? 'ready' : 'intro';
      S.stT = 0;
      S.introDur = 1.9;
      if (!silent && !S.demo) {
        if (O.boss) banner('👑 챔피언전!', O.name + ' · ' + O.touches + '점 선취', '#ff2b6b', 2.0);
        else banner('BOUT ' + n, O.title + ' ' + O.name, O.color, 1.8);
        sfx('tap');
      }
    }

    function resetPositions() {
      var sp = (P.x + A.x) / 2;
      sp = clamp(sp, 200, WORLD - 200);
      P.x = sp - 100; A.x = sp + 100;
      var fs = [P, A];
      for (var i = 0; i < 2; i++) {
        var f = fs[i];
        f.state = 'idle'; f.st = 0; f.riposteT = 0; f.whiff = false; f.trail.length = 0;
        f.reactT = 0; f.followUp = ''; f.cd = 0.8; f.vx = 0;
      }
      S.buf = null;
    }

    /* ───── 이펙트 ───── */
    function burst(x, y, n, color, spd, life, size, grav) {
      for (var i = 0; i < n; i++) {
        if (parts.length > 600) parts.shift();
        var a = Math.random() * Math.PI * 2, v = spd * rand(0.3, 1);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (grav ? spd * 0.3 : 0),
          life: life * rand(0.6, 1), max: life, size: size * rand(0.6, 1.3),
          color: Array.isArray(color) ? pick(color) : color, grav: grav || 0
        });
      }
    }
    function ring(x, y, color, maxR, life, width) {
      if (rings.length > 40) rings.shift();
      rings.push({ x: x, y: y, r: 6, max: maxR || 90, life: life || 0.5, t: 0, color: color, w: width || 4 });
    }
    function popup(x, y, text, color, size) {
      if (pops.length > 24) pops.shift();
      pops.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 20, life: 1.1, t: 0 });
    }
    function banner(text, sub, color, life) {
      banners.push({ text: text, sub: sub || '', color: color || P_COLOR, life: life || 1.8, t: 0 });
      if (banners.length > 3) banners.shift();
    }
    function shake(v) { S.shake = Math.max(S.shake, v); }
    function flash(color, a) { S.flash = Math.max(S.flash, a); S.flashColor = color; }

    /* ───── 콤보 / 점수 ───── */
    function comboMult() { return 1 + Math.min(Math.floor(S.combo / 2), 10) * 0.2; }
    function totalMult() { return comboMult() * (S.fever > 0 ? FEVER_MUL : 1); }
    function addScore(base, x, y, label, color) {
      if (S.demo) return 0;
      var pts = Math.round(base * totalMult());
      S.score += pts;
      popup(x, y, (label ? label + ' ' : '') + '+' + pts, color || '#ffe14d', label ? 20 : 16);
      return pts;
    }
    function addCombo() {
      if (S.demo) return;
      S.combo++;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      if (S.combo >= 3 && S.combo % 3 === 0) sfx('combo');
      if (S.combo >= S.nextFever && S.fever <= 0) startFever();
    }
    function breakCombo() {
      if (S.demo) return;
      if (S.combo >= 3) popup(P.x, GROUND - 210, '콤보 끊김', '#ff6b8a', 16);
      S.combo = 0;
      S.nextFever = FEVER_STEP;
    }
    function startFever() {
      S.fever = FEVER_DUR + S.up.fever;
      S.nextFever = S.combo + FEVER_STEP;
      banner('🔥 FEVER TIME!', '점수 ×' + FEVER_MUL + ' · 패리 확대 · 스태미나 회복', '#ff8a2b', 2.2);
      ring(P.x, GROUND - 90, '#ff8a2b', 240, 0.8, 8);
      ring(P.x, GROUND - 90, '#ffe14d', 170, 0.6, 5);
      burst(P.x, GROUND - 90, 50, ['#ff8a2b', '#ffe14d', '#ff2bd6'], 420, 0.9, 4);
      shake(9);
      flash('#ff8a2b', 0.35);
      sfx('fever');
    }
    function addSpecial(v) {
      if (S.demo) return;
      var before = S.special;
      S.special = Math.min(100, S.special + v);
      if (before < 100 && S.special >= 100) {
        popup(P.x, GROUND - 230, '🌠 플레슈 준비!', '#9f7bff', 20);
        sfx('combo');
      }
    }

    /* ───── 판정 헬퍼 ───── */
    function other(f) { return f === P ? A : P; }
    function dist() { return A.x - P.x; }
    function parryLenFor(f) {
      if (f === P) return BASE_PARRY + S.up.parry + (S.fever > 0 ? 0.06 : 0);
      return f.reactLen || 0.24;
    }
    function perfectWin() { return BASE_PERFECT + S.up.perfect + (S.fever > 0 ? 0.03 : 0); }
    function tipOf(f) { return fencerJoints({ x: f.x, facing: f.facing, lunge: f.vis.lunge, arm: f.vis.arm, guard: f.vis.guard, stagger: f.vis.stagger }).tip; }
    function canAct(f) { return f.state === 'idle'; }

    function startAttack(f, kind, windup) {
      f.state = 'windup'; f.st = 0; f.dur = Math.max(0, windup); f.kind = kind;
      f.resolved = false; f.whiff = false; f.teleEl = 0;
      if (f === A && kind !== 'riposte') f.teleTotal = f.dur + (kind === 'fleche' ? 0.2 : IMPACT_T);
      else if (f === A) f.teleTotal = f.dur + IMPACT_T;
    }

    function beginLunge(f) {
      var o = other(f);
      var d = Math.abs(o.x - f.x);
      f.state = 'lunge'; f.st = 0; f.baseX = f.x; f.resolved = false;
      if (f.kind === 'fleche') {
        f.step = clamp(d - MIN_GAP, 0, 210);
        f.impact = Math.max(IMPACT_T, f.step / 900);
        f.ldur = f.impact + 0.14;
        burst(f.x, GROUND - 60, 14, [f.color, '#ffffff'], 220, 0.4, 3);
        ring(f.x, GROUND - 70, f.color, 80, 0.35, 3);
      } else {
        f.step = Math.min(LUNGE_STEP + (f.kind === 'riposte' ? 30 : 0), Math.max(0, d - MIN_GAP));
        f.impact = IMPACT_T;
        f.ldur = LUNGE_DUR;
      }
      f.teleTotal = (f.teleEl || 0) + f.impact; // 예고 링이 정확히 임팩트 순간에 닫히도록
      if (f === P || !S.demo) sfx('tap');
    }

    function resolveImpact(att) {
      var def = other(att);
      var d = Math.abs(def.x - att.x);
      var reach = REACH + att.reachBonus + (att.kind === 'riposte' ? 22 : 0) + (att.kind === 'fleche' ? 12 : 0);
      if (d > reach) { onWhiff(att, def); return; }
      var unparryable = att === P && att.kind === 'riposte';
      if (def.state === 'parry' && !unparryable) {
        var perfect = def === P && def.st <= perfectWin() + 0.02; // 프레임 오차 허용
        onParry(def, att, perfect);
        return;
      }
      onTouch(att, def);
    }

    function clashPoint(a, b) {
      var ta = tipOf(a), tb = tipOf(b);
      return { x: (ta.x + tb.x) / 2, y: (ta.y + tb.y) / 2 };
    }

    function onWhiff(att, def) {
      att.whiff = true;
      if (S.demo) return;
      if (att === A) {
        S.dodges++;
        addScore(30, P.x, GROUND - 200, '회피!', '#7dffcf');
        addCombo();
        popup(A.x, GROUND - 190, '헛침 → 찬스!', '#ffe14d', 16);
      } else {
        popup(P.x + 60, GROUND - 180, '빗나감', '#9fb4c8', 15);
      }
    }

    function onParry(def, att, perfect) {
      var cp = clashPoint(def, att);
      att.state = 'stagger'; att.st = 0; att.hit = 0.12;
      att.dur = att === P ? 0.3 : (perfect ? 0.78 : 0.56);
      if (att.kind === 'fleche') att.dur += 0.15;
      def.state = 'idle'; def.st = 0;
      burst(cp.x, cp.y, perfect ? 34 : 18, perfect ? ['#ffffff', '#7dffcf', '#ffe14d'] : ['#ffffff', '#9fe9ff'], perfect ? 380 : 260, 0.5, 3);
      ring(cp.x, cp.y, perfect ? '#7dffcf' : '#ffffff', perfect ? 120 : 70, 0.45, perfect ? 6 : 3);
      shake(perfect ? 7 : 4);
      if (def === P) {
        S.parries++;
        def.riposteT = att.dur + 0.06;
        var counter = att.kind === 'riposte';
        if (perfect) {
          S.perfects++;
          addScore(80 + (counter ? 60 : 0), P.x, GROUND - 210, counter ? '카운터 퍼펙트!' : 'PERFECT!', '#7dffcf');
          addSpecial(35);
          flash('#7dffcf', 0.22);
          S.slow = Math.max(S.slow, 0.28);
          sfx('combo');
        } else {
          addScore(40 + (counter ? 60 : 0), P.x, GROUND - 210, counter ? '카운터 패리' : '패리', '#bff6ff');
          addSpecial(15);
          sfx('hit');
        }
        addCombo();
        popup(P.x, GROUND - 240, '⚡ 리포스트!', '#ffe14d', 18);
        // 챔피언/디펜더 연속 공격
        if (!S.demo && Math.random() < O.dbl) { att.dur = Math.min(att.dur, 0.24); att.followUp = 'dbl'; }
        else if (S.demo && Math.random() < 0.2) att.followUp = 'dbl';
      } else {
        // AI가 막음 → AI 리포스트 (예고 링 표시)
        if (!S.demo) popup(A.x, GROUND - 200, '막혔다!', '#ff8fb0', 17);
        startAttack(A, 'riposte', Math.max(0.28, O.tele * 0.7));
        sfx('hit');
      }
    }

    function onTouch(att, def) {
      var tp = tipOf(att);
      def.state = 'stagger'; def.st = 0; def.dur = 1.0; def.hit = 0.35; def.riposteT = 0;
      att.riposteT = 0;
      burst(tp.x, tp.y, 40, [att.color, '#ffffff', '#ffe14d'], 420, 0.7, 4);
      ring(tp.x, tp.y, att.color, 150, 0.6, 6);
      ring(tp.x, tp.y, '#ffffff', 90, 0.4, 3);
      shake(10);
      flash(att.color, 0.3);
      S.slow = Math.max(S.slow, 0.55);
      S.lastTouch = att.side;
      S.state = 'point'; S.stT = 0;
      if (S.demo) return;
      if (att === P) {
        S.pTouch++; S.touches++;
        var base = att.kind === 'riposte' ? 250 : (att.kind === 'fleche' ? 300 : 100);
        var label = att.kind === 'riposte' ? '리포스트 투셰!' : (att.kind === 'fleche' ? '플레슈 투셰!' : 'TOUCHÉ!');
        if (att.kind === 'riposte') S.ripostes++;
        if (att.kind === 'fleche') S.fleches++;
        addScore(base, A.x, GROUND - 230, label, '#ffe14d');
        addCombo();
        addSpecial(22);
        banner('TOUCHÉ!', '득점 ' + S.pTouch + ' : ' + S.aTouch, P_COLOR, 1.1);
        sfx('score');
      } else {
        S.aTouch++;
        S.flawless = false;
        breakCombo();
        popup(P.x, GROUND - 220, '피격!', '#ff4b6b', 22);
        banner('실점', '득점 ' + S.pTouch + ' : ' + S.aTouch, '#ff4b6b', 1.1);
        sfx('hit');
      }
    }

    /* ───── 플레이어 행동 ───── */
    function markPlay() {
      if (!S.demo && !S.played && (S.state === 'fight' || S.state === 'intro')) {
        S.played = true;
        call('addPlay');
      }
    }
    function tired() {
      if (S.tiredT > 0) return;
      S.tiredT = 0.8;
      popup(P.x, GROUND - 200, '숨이 차다!', '#ff9b6b', 16);
    }
    function doLunge() {
      if (!canAct(P)) return false;
      if (P.riposteT > 0) {
        startAttack(P, 'riposte', 0.02);
        S.stam = Math.max(0, S.stam - 6);
        P.riposteT = 0;
        aiReact('riposte');
        return true;
      }
      if (S.stam < COST_LUNGE && !S.demo) { tired(); return true; }
      if (!S.demo) S.stam -= COST_LUNGE;
      startAttack(P, 'lunge', 0.05);
      aiReact('lunge');
      return true;
    }
    function doParry() {
      if (!canAct(P)) return false;
      if (S.stam < COST_PARRY && !S.demo) { tired(); return true; }
      if (!S.demo) S.stam -= COST_PARRY;
      P.state = 'parry'; P.st = 0; P.parryLen = parryLenFor(P);
      return true;
    }
    function doFleche() {
      if (!canAct(P)) return false;
      if (S.special < 100 && !S.demo) { popup(P.x, GROUND - 200, '게이지 부족', '#9f7bff', 15); return true; }
      if (S.stam < COST_FLECHE && !S.demo) { tired(); return true; }
      if (!S.demo) { S.stam -= COST_FLECHE; S.special = 0; }
      startAttack(P, 'fleche', 0.1);
      banner('🌠 플레슈!', '', '#9f7bff', 0.9);
      aiReact('fleche');
      sfx('fever');
      return true;
    }
    function queueAction(act) {
      if (paused || destroyed || !S) return;
      if (S.state !== 'fight' && S.state !== 'intro') return;
      markPlay();
      S.buf = act; S.bufT = 0.16;
    }
    function runBuffer(dt) {
      if (!S.buf) return;
      S.bufT -= dt;
      if (S.state === 'fight') {
        var used = false;
        if (S.buf === 'lunge') used = doLunge();
        else if (S.buf === 'parry') used = doParry();
        else if (S.buf === 'fleche') used = doFleche();
        if (used) { S.buf = null; return; }
      }
      if (S.bufT <= 0 && S.state !== 'intro') S.buf = null;
    }

    /* ───── AI ───── */
    function aiReact(kind) {
      if (A.state !== 'idle' && A.state !== 'backstep') return;
      if (kind === 'riposte') return;
      var pp = O.parry * (kind === 'fleche' ? 0.35 : 1);
      if (S.demo) pp = 0.3;
      var expectImpact = (kind === 'fleche' ? 0.1 + 0.2 : 0.05 + IMPACT_T);
      var r = Math.random();
      if (r < pp) {
        A.reactT = Math.max(0.01, expectImpact - rand(0.1, 0.16));
        A.reactLen = 0.26;
      } else if (r < pp + O.evade && A.x < PISTE_R - 60) {
        A.state = 'backstep'; A.st = 0; A.dur = 0.24; A.vx = 290;
      }
    }

    function aiStartAttack(fast) {
      var tele = O.tele * (S.phase2 ? 0.85 : 1) * (fast ? 0.6 : 1);
      if (!fast && Math.random() < O.feint) startAttack(A, 'feint', tele * rand(0.6, 0.85));
      else startAttack(A, 'lunge', tele);
      A.cd = rand(0.55, 1.25) / Math.max(0.3, O.aggr);
    }

    function aiThink(dt) {
      var d = dist();
      A.cd -= dt;
      if (A.reactT > 0) {
        A.reactT -= dt;
        if (A.reactT <= 0 && A.state === 'idle') { A.state = 'parry'; A.st = 0; A.parryLen = A.reactLen; }
      }
      if (A.state !== 'idle') { A.moveDir = 0; return; }
      if (A.followUp === 'dbl') {
        A.followUp = '';
        startAttack(A, 'lunge', Math.max(0.24, O.tele * 0.6));
        if (!S.demo) popup(A.x, GROUND - 200, '연속 공격!', '#ff6b8a', 16);
        return;
      }
      if (A.followUp === 'feintFollow') {
        A.followUp = '';
        if (P.state === 'precover' || P.state === 'parry') { startAttack(A, 'lunge', Math.max(0.22, O.tele * 0.5)); return; }
      }
      // 헛친 플레이어를 응징
      if (P.state === 'recover' && P.whiff && d <= LUNGE_STEP + REACH && A.cd < 0.6) { aiStartAttack(true); return; }
      var reachD = LUNGE_STEP + REACH - 6;
      var agg = O.aggr * (S.phase2 ? 1.25 : 1) * (S.demo ? 0.9 : 1);
      if (A.cd <= 0 && d <= reachD && Math.random() < agg * dt * 2.4) { aiStartAttack(false); return; }
      if (A.cd <= 0 && d > 175 && d < 330 && Math.random() < O.fleche * dt * 0.9) {
        startAttack(A, 'fleche', O.tele + 0.32);
        A.cd = rand(1.4, 2.2);
        if (!S.demo) popup(A.x, GROUND - 215, '‼ 플레슈 돌진', '#ff4b6b', 17);
        return;
      }
      // 풋워크: 선호 거리 유지 + 리듬감 있는 흔들기
      // 공격 준비가 되면 일정 시간 동안 사거리 안으로 압박 (수비적인 플레이어 상대)
      if (A.cd <= 0 && d > reachD && A.pressT <= 0) A.pressT = rand(0.9, 1.8);
      if (A.pressT > 0) A.pressT -= dt;
      var want = A.pressT > 0 ? reachD - 14 : O.pref + Math.sin(gtime * 1.7 + A.seed) * 26;
      if (d > want + 12) A.moveDir = -1;
      else if (d < want - 14) A.moveDir = 1;
      else A.moveDir = 0;
      A.x += A.moveDir * O.speed * dt;
    }

    // 데모(시작 화면) 자동 조종
    function autopilot(dt) {
      var d = dist();
      input.demoDir = 0;
      if (A.state === 'windup' && A.kind !== 'feint') {
        var tti = (A.dur - A.st) + (A.kind === 'fleche' ? 0.2 : IMPACT_T);
        if (tti < 0.11 && P.state === 'idle') { doParry(); return; }
      }
      if (P.riposteT > 0 && P.state === 'idle') { doLunge(); return; }
      if (P.state !== 'idle') return;
      if (d > 150) input.demoDir = 1;
      else if (d < 108) input.demoDir = -1;
      else if (Math.random() < dt * 1.3) doLunge();
    }

    /* ───── 펜서 업데이트 ───── */
    function updateFencer(f, dt) {
      f.st += dt;
      if (f.hit > 0) f.hit -= dt;
      if (f.riposteT > 0) f.riposteT -= dt;
      if (f.state === 'windup' || (f.state === 'lunge' && !f.resolved)) f.teleEl = (f.teleEl || 0) + dt;
      var tl = 0, ta = 0.15, tg = 0, ts = 0;
      switch (f.state) {
        case 'windup':
          ta = f.kind === 'fleche' ? 0.35 : 0.02;
          tl = f.kind === 'fleche' ? 0.15 : 0;
          if (f.st >= f.dur) {
            if (f.kind === 'feint') {
              f.state = 'recover'; f.st = 0; f.dur = 0.16; f.whiff = false; f.step = 0; f.recFrom = f.x;
              if (f === A) {
                A.followUp = 'feintFollow';
                if (!S.demo && P.state === 'precover') popup(A.x, GROUND - 200, '페인트!', '#b46bff', 17);
              }
            } else beginLunge(f);
          }
          break;
        case 'lunge':
          var k = easeOut(f.st / f.impact);
          f.x = f.baseX + f.facing * f.step * k;
          tl = f.kind === 'fleche' ? 0.7 : k; ta = 1;
          if (f.st >= f.impact && !f.resolved) {
            f.resolved = true;
            resolveImpact(f);
            if (f.state !== 'lunge') { syncVis(f, dt, tl, ta, tg, ts); return; }
            if (S.state === 'point') { f.state = 'recover'; f.st = 0; f.dur = 0.5; f.recFrom = f.x; f.step = 0; }
          }
          if (f.state === 'lunge' && f.st >= f.ldur) {
            f.state = 'recover'; f.st = 0; f.dur = f.whiff ? 0.55 : 0.3; f.recFrom = f.x;
          }
          break;
        case 'recover':
          var rk = clamp(f.st / Math.max(0.01, f.dur), 0, 1);
          f.x = f.recFrom - f.facing * f.step * 0.45 * easeOut(rk);
          tl = 1 - easeOut(rk * 1.4); ta = 1 - rk * 0.85;
          if (f.st >= f.dur) { f.state = 'idle'; f.st = 0; f.whiff = false; }
          break;
        case 'parry':
          tg = 1; ta = 0.3;
          if (f.st >= f.parryLen) { f.state = 'precover'; f.st = 0; f.dur = 0.26; }
          break;
        case 'precover':
          tg = 1 - f.st / f.dur; ta = 0.25;
          if (f.st >= f.dur) { f.state = 'idle'; f.st = 0; }
          break;
        case 'stagger':
          ts = 1 - clamp(f.st / f.dur, 0, 1) * 0.6; ta = 0;
          f.x -= f.facing * 40 * dt * (1 - clamp(f.st / f.dur, 0, 1));
          if (f.st >= f.dur) { f.state = 'idle'; f.st = 0; }
          break;
        case 'backstep':
          f.x -= f.facing * f.vx * dt;
          if (f.st >= f.dur) { f.state = 'idle'; f.st = 0; f.vx = 0; }
          break;
        default:
          break;
      }
      syncVis(f, dt, tl, ta, tg, ts);
    }
    function syncVis(f, dt, tl, ta, tg, ts) {
      var v = f.vis;
      if (f.state === 'lunge') { v.lunge = tl; v.arm = ta; }
      else { v.lunge = lerp(v.lunge, tl, damp(18, dt)); v.arm = lerp(v.arm, ta, damp(16, dt)); }
      v.guard = lerp(v.guard, tg, damp(30, dt));
      v.stagger = lerp(v.stagger, ts, damp(14, dt));
      // 잔상 트레일
      f.trailT -= dt;
      var fast = f.state === 'lunge' || f.state === 'backstep' || (f === P && S.fever > 0 && (f.moveDir !== 0 || f.state !== 'idle'));
      if (fast && f.trailT <= 0) {
        f.trailT = f.state === 'lunge' && f.kind === 'fleche' ? 0.012 : 0.03;
        f.trail.unshift({ x: f.x, lunge: v.lunge, arm: v.arm, guard: v.guard, life: 0.28 });
        if (f.trail.length > 10) f.trail.pop();
      }
      for (var i = f.trail.length - 1; i >= 0; i--) {
        f.trail[i].life -= dt;
        if (f.trail[i].life <= 0) f.trail.splice(i, 1);
      }
    }

    function separate() {
      var gap = A.x - P.x;
      if (gap < MIN_GAP) {
        var ov = MIN_GAP - gap;
        var pLock = P.state === 'lunge', aLock = A.state === 'lunge';
        if (pLock && !aLock) A.x += ov;
        else if (aLock && !pLock) P.x -= ov;
        else { P.x -= ov / 2; A.x += ov / 2; }
      }
      P.x = clamp(P.x, PISTE_L, PISTE_R - MIN_GAP);
      A.x = clamp(A.x, PISTE_L + MIN_GAP, PISTE_R);
      if (A.x - P.x < MIN_GAP) {
        if (P.x <= PISTE_L + 0.5) A.x = P.x + MIN_GAP;
        else P.x = A.x - MIN_GAP;
      }
    }

    /* ───── 경기 진행 ───── */
    function fightStep(dt) {
      if (S.demo) autopilot(dt);
      else runBuffer(dt);
      // 이동
      P.moveDir = 0;
      if (P.state === 'idle') {
        var dir = S.demo ? input.demoDir : ((input.right || btnDown.fwd ? 1 : 0) - (input.left || btnDown.back ? 1 : 0));
        P.moveDir = dir;
        P.x += dir * 170 * S.up.speed * (S.fever > 0 ? 1.12 : 1) * dt;
      }
      aiThink(dt);
      // 임팩트 순서를 공정하게: 먼저 시작한 쪽 우선
      if (P.state === 'lunge' && A.state === 'lunge' && A.st > P.st) { updateFencer(A, dt); if (S.state === 'fight' || S.state === 'ready') updateFencer(P, dt); }
      else { updateFencer(P, dt); if (S.state === 'fight' || S.state === 'ready') updateFencer(A, dt); }
      separate();
      // 스태미나
      if (!S.demo) {
        if (P.state === 'idle' || P.state === 'backstep') {
          S.stam = Math.min(S.up.stamMax, S.stam + S.up.regen * (S.fever > 0 ? 1.6 : 1) * dt);
        }
        if (S.tiredT > 0) S.tiredT -= dt;
      }
    }

    function pointStep(dt) {
      updateFencer(P, dt);
      updateFencer(A, dt);
      separate();
      if (S.stT < 1.25) return;
      if (S.demo) { resetPositions(); S.state = 'ready'; return; }
      if (O.boss && !S.phase2 && S.pTouch >= 3 && S.pTouch < O.touches) {
        S.phase2 = true;
        banner('⚠ 챔피언 각성!', '공격이 더 빠르고 거세진다', '#ff2b6b', 1.8);
        flash('#ff2b6b', 0.3);
        shake(8);
      }
      if (S.sudden) { if (S.lastTouch === 'p') boutWin(); else boutLose(); return; }
      if (S.pTouch >= O.touches) { boutWin(); return; }
      if (S.aTouch >= O.touches) { boutLose(); return; }
      resetPositions();
      S.state = 'intro'; S.stT = 0; S.introDur = 1.0;
    }

    function boutWin() {
      S.state = 'boutEnd'; S.stT = 0; S.wonBout = true;
      S.wins++;
      var bonus = 500 + 100 * S.bout;
      var tags = '';
      if (S.flawless) { bonus += 300; tags += ' · 완벽 승리'; }
      if (O.boss) { S.bosses++; bonus += 2000; tags += ' · 챔피언 격파'; }
      S.score += bonus;
      var sub = '보너스 +' + fmt(bonus) + tags;
      banner(O.boss ? '👑 챔피언 격파!' : '🏅 BOUT WIN!', sub, '#ffe14d', 2.1);
      burst(A.x, GROUND - 120, 70, ['#ffe14d', P_COLOR, '#ff2bd6', '#ffffff'], 480, 1.2, 4, 600);
      ring(P.x, GROUND - 100, '#ffe14d', 260, 0.9, 8);
      flash('#ffe14d', 0.3);
      shake(8);
      sfx('score');
      if (O.boss) sfx('fever');
    }

    function boutLose() {
      S.state = 'boutEnd'; S.stT = 0; S.wonBout = false;
      S.lives--;
      breakCombo();
      banner('💔 패배…', S.lives > 0 ? '남은 라이프 ' + S.lives + ' · 같은 경기 재도전' : '라이프 소진', '#ff4b6b', 2.1);
      flash('#ff2a4a', 0.3);
      shake(9);
      sfx('over');
    }

    function timeUp() {
      if (S.pTouch > S.aTouch) { banner('⏱ 시간 종료', '판정승!', '#ffe14d', 1.2); boutWin(); }
      else if (S.aTouch > S.pTouch) { banner('⏱ 시간 종료', '판정패', '#ff4b6b', 1.2); boutLose(); }
      else if (!S.sudden) {
        S.sudden = true;
        banner('⚡ 서든데스!', '먼저 찌르는 쪽이 승리', '#ff8a2b', 1.8);
        sfx('combo');
      }
    }

    function openShop() {
      S.state = 'shop';
      var pool = ITEMS.filter(function (it) {
        if (it.id === 'heart' && S.lives >= MAX_LIVES) return false;
        if (it.id === 'parry' && S.up.parry >= 0.15) return false;
        if (it.id === 'focus' && S.up.perfect >= 0.09) return false;
        if (it.id === 'blade' && S.up.reach >= 40) return false;
        if (it.id === 'legs' && S.up.speed >= 1.6) return false;
        return true;
      });
      S.shopItems = shuffle(pool.slice()).slice(0, 3);
      var box = q(shopCard, 'items');
      if (box) {
        var html = '';
        for (var i = 0; i < S.shopItems.length; i++) {
          var it = S.shopItems[i];
          html += '<button type="button" class="gl-nfc-item" data-item="' + i + '"><i>' + it.icon + '</i><span><b>' + (i + 1) + '. ' + it.name + '</b><small>' + it.desc + '</small></span></button>';
        }
        box.innerHTML = html;
      }
      var nx = boutOpponent(S.bout + 1);
      setText(shopCard, 'shopTitle', O.boss ? '👑 챔피언 격파!' : '🏅 BOUT ' + S.bout + ' 승리!');
      setText(shopCard, 'next', '다음 상대 · BOUT ' + (S.bout + 1) + ' — ' + (nx.boss ? '👑 ' : '') + nx.title + ' ' + nx.name + ' (' + nx.style.desc + ')');
      shopCard.hidden = false;
    }

    function chooseItem(i) {
      if (destroyed || paused || !S || S.state !== 'shop') return;
      var it = S.shopItems[i];
      if (!it) return;
      var u = S.up;
      if (it.id === 'stam') { u.stamMax = Math.min(180, u.stamMax + 20); u.regen *= 1.15; }
      else if (it.id === 'parry') u.parry += 0.05;
      else if (it.id === 'focus') u.perfect += 0.03;
      else if (it.id === 'blade') u.reach += 10;
      else if (it.id === 'legs') u.speed += 0.15;
      else if (it.id === 'heart') S.lives = Math.min(MAX_LIVES, S.lives + 1);
      else if (it.id === 'fleche') u.flecheStart = true;
      else if (it.id === 'fever') u.fever += 2;
      shopCard.hidden = true;
      sfx('tap');
      startBout(S.bout + 1, false);
      popup(P.x, GROUND - 230, it.icon + ' ' + it.name, '#ffe14d', 18);
      try { canvas.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    }

    function gameOver() {
      S.state = 'over'; S.stT = 0;
      var final = Math.floor(S.score);
      var coins = Math.floor(final / 900) + S.wins * 2 + S.bosses * 6 + Math.floor(S.perfects / 3);
      coins = clamp(coins, 0, COIN_CAP);
      S.earned = coins;
      if (coins > 0) call('addCoins', coins);
      S.newBest = final > bestScore;
      if (S.newBest) bestScore = final;
      call('setBest', final);
      S.resultShown = false;
      banner('GAME OVER', '최종 ' + fmt(final) + '점', '#ff4b6b', 2.2);
    }

    function rankText(score) {
      if (score >= 40000) return '👑 네온 그랜드마스터';
      if (score >= 20000) return '💎 피스트의 전설';
      if (score >= 9000) return '🔥 챔피언 킬러';
      if (score >= 3500) return '⚔️ 숙련 펜서';
      return '🤺 루키 펜서';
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
          tag.className = 'gl-nfc-new';
          tag.textContent = 'NEW!';
          bestEl.appendChild(tag);
        }
      }
      setText(resultCard, 'wins', S.wins + '승');
      setText(resultCard, 'bout', 'BOUT ' + S.bout);
      setText(resultCard, 'boss', S.bosses + '회');
      setText(resultCard, 'combo', S.maxCombo + ' 콤보');
      setText(resultCard, 'perfect', S.perfects + '회');
      setText(resultCard, 'ripo', S.ripostes + ' / ' + S.fleches);
      setText(resultCard, 'coins', '+' + S.earned + ' (최대 ' + COIN_CAP + ')');
      resultCard.hidden = false;
      var btn = resultCard.querySelector('[data-act="retry"]');
      if (btn && btn.focus) { try { btn.focus(); } catch (e) { /* 무시 */ } }
    }

    function startRun() {
      if (destroyed) return;
      startCard.hidden = true;
      resultCard.hidden = true;
      shopCard.hidden = true;
      clearInput();
      resetRun(false);
      S.stT = 0;
      banner('BOUT 1', O.title + ' ' + O.name, O.color, 1.8);
      sfx('tap');
      lastTs = 0;
      try { canvas.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    }

    /* ───── 메인 업데이트 ───── */
    function update(rawDt) {
      gtime += rawDt;
      if (S.shake > 0) S.shake = Math.max(0, S.shake - rawDt * 30);
      if (S.flash > 0) S.flash = Math.max(0, S.flash - rawDt * 1.6);
      var dt = rawDt;
      if (S.slow > 0) { S.slow -= rawDt; dt = rawDt * 0.35; }
      S.stT += rawDt;
      switch (S.state) {
        case 'ready':
          fightStep(dt);
          break;
        case 'intro':
          updateFencer(P, dt); updateFencer(A, dt); separate();
          if (S.stT >= S.introDur) { S.state = 'fight'; S.stT = 0; sfx('tap'); }
          break;
        case 'fight':
          fightStep(dt);
          if (S.state === 'fight') {
            if (S.fever > 0) {
              S.fever -= dt;
              if (S.fever <= 0) { S.fever = 0; popup(P.x, GROUND - 220, '피버 종료', '#ffb46b', 15); }
            }
            if (!S.sudden) {
              S.timeLeft -= dt;
              if (S.timeLeft <= 0) { S.timeLeft = 0; timeUp(); }
            }
          }
          break;
        case 'point':
          pointStep(dt);
          break;
        case 'boutEnd':
          updateFencer(P, dt); updateFencer(A, dt); separate();
          if (S.stT >= 2.1) {
            if (S.wonBout) openShop();
            else if (S.lives > 0) startBout(S.bout, false);
            else gameOver();
          }
          break;
        case 'over':
          updateFencer(P, dt); updateFencer(A, dt);
          if (!S.resultShown && S.stT >= 1.6) { S.resultShown = true; showResults(); }
          break;
        default:
          break;
      }
      // 카메라
      var mid = (P.x + A.x) / 2;
      cam.x = lerp(cam.x, clamp(mid - W / 2, 0, WORLD - W), damp(5, rawDt));
      // 이펙트
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= rawDt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.vx *= 1 - damp(2.6, rawDt);
        p.vy = p.vy * (1 - damp(2.6, rawDt)) + p.grav * rawDt;
        p.x += p.vx * rawDt; p.y += p.vy * rawDt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.t += rawDt;
        if (r.t >= r.life) { rings.splice(i, 1); continue; }
        r.r = lerp(6, r.max, easeOut(r.t / r.life));
      }
      for (i = pops.length - 1; i >= 0; i--) {
        pops[i].t += rawDt;
        if (pops[i].t >= pops[i].life) pops.splice(i, 1);
      }
      for (i = banners.length - 1; i >= 0; i--) {
        banners[i].t += rawDt;
        if (banners[i].t >= banners[i].life) banners.splice(i, 1);
      }
      if (btnDown.parry > 0) btnDown.parry -= rawDt;
      if (btnDown.lunge > 0) btnDown.lunge -= rawDt;
      if (btnDown.fleche > 0) btnDown.fleche -= rawDt;
    }

    /* ───── 렌더 ───── */
    var BTN = {
      back: { x: 14, y: 668, w: 104, h: 150, icon: '◀', label: '후퇴', key: 'A' },
      fwd: { x: 126, y: 668, w: 104, h: 150, icon: '▶', label: '전진', key: 'D' },
      parry: { x: 250, y: 668, w: 104, h: 150, icon: '🛡️', label: '패리', key: 'K' },
      lunge: { x: 362, y: 668, w: 104, h: 150, icon: '⚔️', label: '런지', key: 'J' },
      fleche: { x: 250, y: 612, w: 216, h: 46, icon: '🌠', label: '플레슈', key: 'L' }
    };
    var BTN_ORDER = ['back', 'fwd', 'parry', 'lunge', 'fleche'];

    function drawBackground(c) {
      var g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0d0028');
      g.addColorStop(0.45, '#1a0440');
      g.addColorStop(0.62, '#080218');
      g.addColorStop(1, '#03010a');
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      var i, x;
      // 레이어 1: 별/돔 조명 (0.15)
      var o1 = cam.x * 0.15;
      for (i = 0; i < stars.length; i++) {
        var st = stars[i];
        x = ((st.x - o1) % 900 + 900) % 900 - 200;
        if (x < -10 || x > W + 10) continue;
        c.globalAlpha = 0.35 + 0.35 * Math.sin(gtime * 2 + st.tw);
        c.fillStyle = '#cfe9ff';
        c.fillRect(x, st.y, st.r, st.r);
      }
      c.globalAlpha = 1;
      // 레이어 2: 회전 스포트라이트 (0.3)
      var o2 = cam.x * 0.3;
      for (i = 0; i < lights.length; i++) {
        var L = lights[i];
        var lx = L.x - o2;
        var sw = Math.sin(gtime * 0.7 + L.ph) * 90;
        var fv = S && S.fever > 0 ? 0.2 : 0.09;
        c.globalAlpha = fv;
        c.fillStyle = L.col;
        c.beginPath();
        c.moveTo(lx - 5, 150); c.lineTo(lx + 5, 150);
        c.lineTo(lx + sw + 70, GROUND); c.lineTo(lx + sw - 70, GROUND);
        c.closePath(); c.fill();
        c.globalAlpha = 0.9;
        c.beginPath(); c.arc(lx, 150, 5, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
      // 레이어 3: 아레나 전광판 (0.4)
      var o3 = cam.x * 0.4;
      c.save();
      c.translate(-o3, 0);
      c.strokeStyle = 'rgba(255,43,214,0.55)';
      c.lineWidth = 2;
      rr(c, 160, 178, 340, 52, 10); c.stroke();
      c.fillStyle = 'rgba(30,0,50,0.6)'; c.fill();
      c.font = '900 22px ' + FONT;
      c.textAlign = 'center';
      c.fillStyle = '#ff9be8';
      c.globalAlpha = 0.75 + 0.25 * Math.sin(gtime * 3);
      c.fillText('NEON FENCING ARENA', 330, 212);
      c.globalAlpha = 1;
      c.restore();
      // 레이어 4: 관중 (0.55 ~ 0.75)
      for (i = 0; i < crowd.length; i++) {
        var cr = crowd[i];
        var par = 0.55 + cr.row * 0.1;
        x = cr.x - cam.x * par - 40;
        if (x < -20 || x > W + 20) continue;
        var cy = 320 + cr.row * 38;
        var jump = S && (S.state === 'point' || S.state === 'boutEnd' || S.fever > 0) ? Math.max(0, Math.sin(gtime * 9 + cr.ph)) * 6 : Math.sin(gtime * 2 + cr.ph) * 1.2;
        c.fillStyle = cr.row === 2 ? '#1b0b3a' : (cr.row === 1 ? '#140830' : '#0e0524');
        c.beginPath(); c.arc(x, cy - 16 * cr.h - jump, 8 * cr.h, 0, Math.PI * 2); c.fill();
        rr(c, x - 11 * cr.h, cy - 8 * cr.h - jump, 22 * cr.h, 30, 7); c.fill();
        if (cr.phone) {
          c.globalAlpha = 0.5 + 0.5 * Math.sin(gtime * 5 + cr.ph);
          c.fillStyle = cr.hue ? '#2bf3ff' : '#ff2bd6';
          c.fillRect(x + 6, cy - 30 * cr.h - jump, 3, 5);
          c.globalAlpha = 1;
        }
      }
      // 레이어 5: LED 펜스 (0.85)
      var o5 = cam.x * 0.85;
      c.fillStyle = '#07021a';
      c.fillRect(0, 432, W, 48);
      c.fillStyle = S && S.fever > 0 ? '#ff8a2b' : P_COLOR;
      c.fillRect(0, 432, W, 2);
      c.font = '800 15px ' + FONT;
      c.textAlign = 'left';
      var msg = S && S.fever > 0 ? '🔥 FEVER TIME 🔥 FEVER TIME 🔥 ' : 'EN GARDE · PRÊT · ALLEZ · 앙 가르드 · ';
      c.fillStyle = S && S.fever > 0 ? '#ffd08a' : 'rgba(170,240,255,0.75)';
      var tw = msg.length * 11;
      var off = ((gtime * 60 + o5) % tw + tw) % tw;
      for (x = -off; x < W; x += tw) c.fillText(msg, x, 462);
    }

    function wx(x) { return x - cam.x; }

    function drawPiste(c) {
      var ox = -cam.x;
      // 바닥
      var fg = c.createLinearGradient(0, GROUND - 30, 0, 600);
      fg.addColorStop(0, '#120a32');
      fg.addColorStop(1, '#04010c');
      c.fillStyle = fg;
      c.fillRect(0, 480, W, 125);
      // 피스트 판
      c.fillStyle = '#16123c';
      c.beginPath();
      c.moveTo(PISTE_L - 14 + ox, GROUND - 12); c.lineTo(PISTE_R + 14 + ox, GROUND - 12);
      c.lineTo(PISTE_R + 34 + ox, GROUND + 26); c.lineTo(PISTE_L - 34 + ox, GROUND + 26);
      c.closePath(); c.fill();
      // 경고 구역 (양 끝 2m)
      c.fillStyle = 'rgba(255,138,43,0.22)';
      c.fillRect(PISTE_L - 14 + ox, GROUND - 12, 70, 38);
      c.fillRect(PISTE_R - 56 + ox, GROUND - 12, 70, 38);
      // 가장자리 네온
      for (var k = 0; k < 2; k++) {
        c.strokeStyle = k ? '#2bf3ff' : 'rgba(43,243,255,0.25)';
        c.lineWidth = k ? 2 : 8;
        c.beginPath(); c.moveTo(PISTE_L - 14 + ox, GROUND - 12); c.lineTo(PISTE_R + 14 + ox, GROUND - 12); c.stroke();
        c.strokeStyle = k ? '#ff2bd6' : 'rgba(255,43,214,0.25)';
        c.beginPath(); c.moveTo(PISTE_L - 34 + ox, GROUND + 26); c.lineTo(PISTE_R + 34 + ox, GROUND + 26); c.stroke();
      }
      // 라인: 센터, 앙가르드, 엔드
      var lines = [{ x: WORLD / 2, c: '#ffffff', w: 3 }, { x: WORLD / 2 - 100, c: 'rgba(255,255,255,0.5)', w: 2 }, { x: WORLD / 2 + 100, c: 'rgba(255,255,255,0.5)', w: 2 }, { x: PISTE_L, c: '#ff4b6b', w: 3 }, { x: PISTE_R, c: '#ff4b6b', w: 3 }];
      for (var i = 0; i < lines.length; i++) {
        var lx = lines[i].x + ox;
        if (lx < -40 || lx > W + 40) continue;
        c.strokeStyle = lines[i].c;
        c.lineWidth = lines[i].w;
        c.beginPath(); c.moveTo(lx, GROUND - 12); c.lineTo(lx + (lx - W / 2) * 0.05, GROUND + 26); c.stroke();
      }
      // 반사광 그리드
      c.strokeStyle = 'rgba(43,243,255,0.07)';
      c.lineWidth = 1;
      for (var gx = -((cam.x * 1.3) % 40); gx < W + 40; gx += 40) {
        c.beginPath(); c.moveTo(gx, GROUND + 28); c.lineTo(gx + (gx - W / 2) * 0.4, 605); c.stroke();
      }
    }

    function drawRangeHint(c) {
      if (!S || S.demo || (S.state !== 'fight' && S.state !== 'intro')) return;
      var r0 = P.x + MIN_GAP, r1 = P.x + LUNGE_STEP + REACH + P.reachBonus;
      var inR = A.x <= r1;
      c.globalAlpha = inR ? 0.5 : 0.22;
      c.fillStyle = inR ? '#7dffcf' : P_COLOR;
      c.fillRect(wx(r0), GROUND + 4, Math.max(0, r1 - r0), 4);
      c.globalAlpha = 1;
      if (inR) {
        c.fillStyle = '#7dffcf';
        c.beginPath(); c.moveTo(wx(r1), GROUND + 2); c.lineTo(wx(r1) - 6, GROUND + 12); c.lineTo(wx(r1) + 6, GROUND + 12); c.closePath(); c.fill();
      }
    }

    function poseOf(f, extra) {
      var p = {
        x: wx(f.x), facing: f.facing, lunge: f.vis.lunge, arm: f.vis.arm, guard: f.vis.guard,
        stagger: f.vis.stagger, bob: f.state === 'idle' ? Math.sin(gtime * (f.moveDir ? 11 : 3.5) + f.seed) : 0,
        color: f.color, glow: f.glow, hit: f.hit, tele: f === A && (f.state === 'windup' || (f.state === 'lunge' && !f.resolved)) ? 1 : 0
      };
      if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) p[k] = extra[k];
      return p;
    }

    function drawFencers(c) {
      var fs = [A, P];
      for (var n = 0; n < 2; n++) {
        var f = fs[n];
        var tcol = f === P && S.fever > 0 ? null : f.color;
        for (var i = f.trail.length - 1; i >= 0; i--) {
          var tr = f.trail[i];
          var col = tcol || 'hsl(' + ((gtime * 360 + i * 30) % 360) + ',100%,60%)';
          drawFencer(c, { x: wx(tr.x), facing: f.facing, lunge: tr.lunge, arm: tr.arm, guard: tr.guard, color: col, ghost: true, alpha: (tr.life / 0.28) * 0.28 });
        }
      }
      // 앞뒤: 공격 중인 선수를 위에
      var first = P.state === 'lunge' ? A : P, second = first === P ? A : P;
      drawFencer(c, poseOf(first));
      drawFencer(c, poseOf(second));
      // 리포스트 가능 표시
      if (P.riposteT > 0 && S.state === 'fight') {
        var J = fencerJoints(poseOf(P));
        c.globalAlpha = 0.6 + 0.4 * Math.sin(gtime * 20);
        c.strokeStyle = '#ffe14d';
        c.lineWidth = 3;
        c.beginPath(); c.arc(J.hand.x, J.hand.y, 18, 0, Math.PI * 2); c.stroke();
        c.globalAlpha = 1;
      }
      // 패리 자세 표시
      var pf = [P, A];
      for (var m = 0; m < 2; m++) {
        if (pf[m].state !== 'parry') continue;
        var JP = fencerJoints(poseOf(pf[m]));
        c.globalAlpha = 0.35;
        c.strokeStyle = '#7dffcf';
        c.lineWidth = 3;
        c.beginPath(); c.arc(JP.hand.x + pf[m].facing * 20, JP.hand.y - 20, 34, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9); c.stroke();
        c.globalAlpha = 1;
      }
    }

    // AI 예고: 줄어드는 빨간 링 + 느낌표
    function drawTelegraph(c) {
      var live = A.state === 'windup' || (A.state === 'lunge' && !A.resolved);
      if (!live || !A.teleTotal) return;
      var J = fencerJoints(poseOf(A));
      var el = A.teleEl || 0;
      var remain = Math.max(0, A.teleTotal - el);
      var prog = clamp(el / A.teleTotal, 0, 1);
      var perfectZone = remain <= perfectWin() && A.kind !== 'feint';
      if (prog < O.hide && remain > 0.2) return; // 숙련된 상대는 예비동작을 숨긴다
      var col = perfectZone ? '#7dffcf' : (A.kind === 'fleche' ? '#ff8a2b' : '#ff3b5c');
      var rad = 12 + 48 * (1 - prog);
      c.save();
      c.strokeStyle = col;
      c.lineWidth = 3;
      c.globalAlpha = 0.9;
      c.beginPath(); c.arc(J.hand.x, J.hand.y, rad, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 0.35;
      c.lineWidth = 2;
      c.beginPath(); c.arc(J.hand.x, J.hand.y, 12, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
      c.font = '900 26px ' + FONT;
      c.textAlign = 'center';
      c.fillStyle = col;
      var jit = A.kind === 'feint' ? Math.sin(gtime * 50) * 2 : 0;
      c.fillText(A.kind === 'fleche' ? '‼' : '!', J.head.x + jit, J.head.y - 26);
      if (A.kind === 'fleche') {
        c.globalAlpha = 0.25 + 0.25 * Math.sin(gtime * 25);
        c.fillStyle = '#ff8a2b';
        c.fillRect(wx(P.x), GROUND - 4, Math.max(0, A.x - P.x), 6);
      }
      c.restore();
    }

    function drawFx(c) {
      var i;
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        c.globalAlpha = clamp(p.life / p.max, 0, 1);
        c.fillStyle = p.color;
        c.fillRect(wx(p.x) - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        c.globalAlpha = clamp(1 - r.t / r.life, 0, 1);
        c.strokeStyle = r.color;
        c.lineWidth = r.w;
        c.beginPath(); c.arc(wx(r.x), r.y, r.r, 0, Math.PI * 2); c.stroke();
      }
      c.globalAlpha = 1;
      c.textAlign = 'center';
      for (i = 0; i < pops.length; i++) {
        var po = pops[i];
        var k = po.t / po.life;
        c.globalAlpha = clamp(1.4 - k * 1.4, 0, 1);
        c.font = '900 ' + po.size + 'px ' + FONT;
        c.fillStyle = 'rgba(0,0,0,0.6)';
        c.fillText(po.text, wx(po.x) + 2, po.y - k * 46 + 2);
        c.fillStyle = po.color;
        c.fillText(po.text, wx(po.x), po.y - k * 46);
      }
      c.globalAlpha = 1;
    }

    function drawHUD(c) {
      c.save();
      // 상단 바
      c.fillStyle = 'rgba(6,2,20,0.78)';
      c.fillRect(0, 0, W, 148);
      c.fillStyle = S.fever > 0 ? '#ff8a2b' : 'rgba(43,243,255,0.45)';
      c.fillRect(0, 147, W, 2);
      c.font = '900 22px ' + FONT;
      c.textAlign = 'left';
      c.fillStyle = '#ffe14d';
      c.fillText('⭐ ' + fmt(S.score), 14, 32);
      c.textAlign = 'right';
      var hearts = '';
      for (var h = 0; h < MAX_LIVES; h++) hearts += h < S.lives ? '❤️' : '🖤';
      c.font = '18px ' + FONT;
      c.fillText(hearts, W - 12, 31);
      c.textAlign = 'center';
      c.font = '800 13px ' + FONT;
      c.fillStyle = O.boss ? '#ff6b9b' : '#9fe9ff';
      c.fillText((O.boss ? '👑 ' : '') + 'BOUT ' + S.bout + ' · ' + O.title, W / 2, 26);
      // 스코어보드
      rr(c, 12, 44, 176, 64, 12);
      c.fillStyle = 'rgba(43,243,255,0.1)'; c.fill();
      c.strokeStyle = 'rgba(43,243,255,0.6)'; c.lineWidth = 1.5; c.stroke();
      rr(c, W - 188, 44, 176, 64, 12);
      c.fillStyle = 'rgba(255,43,107,0.1)'; c.fill();
      c.strokeStyle = O.color; c.stroke();
      c.textAlign = 'left';
      c.font = '800 14px ' + FONT;
      c.fillStyle = P_COLOR;
      c.fillText('🤺 YOU', 24, 66);
      c.textAlign = 'right';
      c.fillStyle = O.color;
      c.fillText(O.name, W - 24, 66);
      var i;
      for (i = 0; i < O.touches; i++) {
        var lit = i < S.pTouch;
        c.fillStyle = lit ? P_COLOR : 'rgba(255,255,255,0.15)';
        c.beginPath(); c.arc(30 + i * 30, 88, lit ? 9 : 7, 0, Math.PI * 2); c.fill();
        var litA = i < S.aTouch;
        c.fillStyle = litA ? O.color : 'rgba(255,255,255,0.15)';
        c.beginPath(); c.arc(W - 30 - i * 30, 88, litA ? 9 : 7, 0, Math.PI * 2); c.fill();
      }
      // 중앙 타이머 + 점수
      c.textAlign = 'center';
      c.font = '900 34px ' + FONT;
      c.fillStyle = '#ffffff';
      c.fillText(S.pTouch + ' : ' + S.aTouch, W / 2, 84);
      c.font = '800 15px ' + FONT;
      var low = S.timeLeft < 10 && !S.sudden;
      c.fillStyle = S.sudden ? '#ff8a2b' : (low ? '#ff4b6b' : '#bfefff');
      c.fillText(S.sudden ? '⏱ 서든데스' : '⏱ ' + Math.ceil(S.timeLeft), W / 2, 104);
      // 콤보 / 피버
      c.textAlign = 'left';
      c.font = '800 15px ' + FONT;
      if (S.fever > 0) {
        c.fillStyle = '#ff8a2b';
        c.fillText('🔥 FEVER ×' + FEVER_MUL + '  ' + S.fever.toFixed(1) + 's', 14, 134);
      } else {
        c.fillStyle = S.combo > 0 ? '#ffe14d' : 'rgba(255,255,255,0.5)';
        c.fillText('🔗 ' + S.combo + ' 콤보 ×' + comboMult().toFixed(1), 14, 134);
      }
      var fp = S.fever > 0 ? S.fever / (FEVER_DUR + S.up.fever) : clamp(1 - (S.nextFever - S.combo) / FEVER_STEP, 0, 1);
      rr(c, 220, 124, 246, 12, 6);
      c.fillStyle = 'rgba(255,255,255,0.1)'; c.fill();
      if (fp > 0) {
        rr(c, 220, 124, Math.max(12, 246 * fp), 12, 6);
        c.fillStyle = S.fever > 0 ? '#ff8a2b' : '#ff2bd6'; c.fill();
      }
      c.restore();
    }

    function drawControls(c) {
      c.save();
      c.fillStyle = 'rgba(4,1,14,0.85)';
      c.fillRect(0, 604, W, H - 604);
      // 스태미나 바
      var sp = S.stam / S.up.stamMax;
      c.font = '800 13px ' + FONT;
      c.textAlign = 'left';
      c.fillStyle = '#9fe9ff';
      c.fillText('💨 스태미나', 16, 630);
      rr(c, 16, 638, 214, 14, 7);
      c.fillStyle = 'rgba(255,255,255,0.1)'; c.fill();
      if (sp > 0.01) {
        rr(c, 16, 638, Math.max(14, 214 * sp), 14, 7);
        c.fillStyle = sp < 0.25 ? '#ff6b6b' : (S.fever > 0 ? '#ffb13b' : '#7dffcf'); c.fill();
      }
      for (var b = 0; b < BTN_ORDER.length; b++) {
        var id = BTN_ORDER[b], r = BTN[id];
        var pressed = id === 'back' ? btnDown.back : (id === 'fwd' ? btnDown.fwd : btnDown[id] > 0);
        var enabled = true, label = r.label, icon = r.icon, hot = false;
        if (id === 'lunge') {
          if (P.riposteT > 0) { label = '리포스트'; icon = '⚡'; hot = true; }
          else if (S.stam < COST_LUNGE) enabled = false;
        } else if (id === 'parry') {
          if (S.stam < COST_PARRY) enabled = false;
          if (A.state === 'windup' || (A.state === 'lunge' && !A.resolved)) hot = true;
        } else if (id === 'fleche') {
          enabled = S.special >= 100;
          hot = enabled;
        }
        c.globalAlpha = enabled ? 1 : 0.45;
        rr(c, r.x, r.y + (pressed ? 3 : 0), r.w, r.h, 18);
        var base = id === 'lunge' ? 'rgba(255,43,107,' : (id === 'parry' ? 'rgba(125,255,207,' : (id === 'fleche' ? 'rgba(159,123,255,' : 'rgba(43,243,255,'));
        c.fillStyle = base + (pressed ? '0.4)' : '0.14)');
        c.fill();
        c.lineWidth = hot ? 3 + Math.sin(gtime * 14) * 1.2 : 2;
        c.strokeStyle = hot ? '#ffe14d' : base + '0.85)';
        c.stroke();
        if (id === 'fleche') {
          var fpv = clamp(S.special / 100, 0, 1);
          if (fpv > 0) {
            rr(c, r.x + 4, r.y + 4, Math.max(8, (r.w - 8) * fpv), r.h - 8, 14);
            c.fillStyle = base + (hot ? '0.45)' : '0.25)');
            c.fill();
          }
          c.textAlign = 'center';
          c.font = '900 17px ' + FONT;
          c.fillStyle = '#ffffff';
          c.fillText(icon + ' ' + label + (hot ? ' 준비!' : ' ' + Math.floor(S.special) + '%'), r.x + r.w / 2, r.y + 30);
        } else {
          c.textAlign = 'center';
          c.font = '36px ' + FONT;
          c.fillStyle = '#ffffff';
          c.fillText(icon, r.x + r.w / 2, r.y + 72 + (pressed ? 3 : 0));
          c.font = '900 18px ' + FONT;
          c.fillStyle = hot ? '#ffe14d' : '#eafcff';
          c.fillText(label, r.x + r.w / 2, r.y + 112 + (pressed ? 3 : 0));
          c.font = '700 11px ' + FONT;
          c.fillStyle = 'rgba(200,240,255,0.5)';
          c.fillText(r.key, r.x + r.w / 2, r.y + 136);
        }
      }
      c.globalAlpha = 1;
      c.restore();
    }

    function hintText() {
      if (S.bout !== 1 || S.state !== 'fight') return '';
      if ((A.state === 'windup' || (A.state === 'lunge' && !A.resolved)) && A.kind !== 'feint') return '🔴 링이 초록으로 닫힐 때 🛡️ 패리!';
      if (P.riposteT > 0) return '⚡ 지금 런지 = 리포스트!';
      if (S.special >= 100) return '🌠 플레슈 준비 완료 — 멀리서 돌진!';
      if (A.state === 'recover' && A.whiff) return '💥 상대가 헛쳤다 — 반격!';
      if (A.x > P.x + LUNGE_STEP + REACH + P.reachBonus) return '▶ 전진해서 사거리(초록 막대) 안으로';
      return '⚔️ 런지로 찌르거나, 상대 공격을 기다려 패리';
    }

    function drawOverlayText(c) {
      c.save();
      c.textAlign = 'center';
      var ht = hintText();
      if (ht) {
        c.font = '800 15px ' + FONT;
        rr(c, 40, 160, W - 80, 30, 15);
        c.fillStyle = 'rgba(0,0,0,0.45)'; c.fill();
        c.fillStyle = '#ffe14d';
        c.fillText(ht, W / 2, 181);
      }
      if (S.state === 'intro') {
        var k = S.stT / S.introDur;
        var txt = k < 0.4 ? '앙 가르드' : (k < 0.75 ? '프레…' : '알레!');
        c.font = '900 46px ' + FONT;
        c.globalAlpha = 0.85;
        c.fillStyle = k < 0.75 ? '#ffffff' : '#ffe14d';
        c.fillText(txt, W / 2, 300);
        c.globalAlpha = 1;
      }
      if (P.x <= PISTE_L + 30 && S.state === 'fight') {
        c.font = '800 14px ' + FONT;
        c.fillStyle = '#ff8a2b';
        c.fillText('⚠ 피스트 끝! 더 물러날 수 없다', W / 2, 590);
      }
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var t = b.t / b.life;
        var a = t < 0.12 ? t / 0.12 : (t > 0.8 ? (1 - t) / 0.2 : 1);
        var scl = t < 0.12 ? 1.4 - t / 0.12 * 0.4 : 1;
        var by = 250 + i * 70;
        c.globalAlpha = clamp(a, 0, 1);
        c.save();
        c.translate(W / 2, by);
        c.scale(scl, scl);
        c.font = '900 36px ' + FONT;
        c.fillStyle = 'rgba(0,0,0,0.5)';
        c.fillText(b.text, 2, 2);
        c.fillStyle = b.color;
        c.fillText(b.text, 0, 0);
        if (b.sub) {
          c.font = '700 15px ' + FONT;
          c.fillStyle = '#ffffff';
          c.fillText(b.sub, 0, 26);
        }
        c.restore();
      }
      c.globalAlpha = 1;
      c.restore();
    }

    function drawFeverBorder(c) {
      if (!S || S.fever <= 0) return;
      var pulse = 0.55 + 0.45 * Math.sin(gtime * 10);
      var hue = (gtime * 220) % 360;
      c.save();
      for (var k = 0; k < 3; k++) {
        c.globalAlpha = (0.5 - k * 0.14) * pulse;
        c.strokeStyle = 'hsl(' + ((hue + k * 40) % 360) + ',100%,60%)';
        c.lineWidth = 14 - k * 4;
        c.strokeRect(k * 4 + 3, k * 4 + 3, W - k * 8 - 6, H - k * 8 - 6);
      }
      c.restore();
    }

    function render() {
      if (!ctx || !S) return;
      var c = ctx;
      c.setTransform(viewScale, 0, 0, viewScale, 0, 0);
      c.save();
      if (S.shake > 0.05 && !paused) c.translate(rand(-S.shake, S.shake), rand(-S.shake, S.shake));
      drawBackground(c);
      drawPiste(c);
      drawRangeHint(c);
      drawFencers(c);
      drawTelegraph(c);
      drawFx(c);
      c.restore();
      if (S.state !== 'ready') {
        drawHUD(c);
        drawControls(c);
        drawOverlayText(c);
      } else {
        c.save();
        c.fillStyle = 'rgba(4,1,14,0.85)';
        c.fillRect(0, 604, W, H - 604);
        c.restore();
      }
      drawFeverBorder(c);
      if (S.flash > 0) {
        c.globalAlpha = Math.min(1, S.flash);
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
    var fallbackTimer = 0;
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
      if (!rect || !rect.width || !rect.height) return { x: -1, y: -1 };
      return { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
    }
    function buttonAt(v) {
      for (var i = 0; i < BTN_ORDER.length; i++) {
        var r = BTN[BTN_ORDER[i]];
        var pad = 6;
        if (v.x >= r.x - pad && v.x <= r.x + r.w + pad && v.y >= r.y - pad && v.y <= r.y + r.h + pad) return BTN_ORDER[i];
      }
      return '';
    }
    function refreshMoveButtons() {
      var b = false, f = false;
      for (var k in ptrs) {
        if (!Object.prototype.hasOwnProperty.call(ptrs, k)) continue;
        if (ptrs[k] === 'back') b = true;
        if (ptrs[k] === 'fwd') f = true;
      }
      btnDown.back = b; btnDown.fwd = f;
    }
    function pressAction(id) {
      if (id === 'parry' || id === 'lunge' || id === 'fleche') {
        btnDown[id] = 0.14;
        queueAction(id);
      }
    }
    function onPointerDown(e) {
      if (paused || destroyed || !S) return;
      if (S.state !== 'fight' && S.state !== 'intro') return;
      if (e.button != null && e.button > 0) return;
      if (e.cancelable && e.preventDefault) e.preventDefault();
      var id = buttonAt(toVirtual(e));
      if (!id) return;
      var pid = e.pointerId != null ? e.pointerId : 'm';
      if (id === 'back' || id === 'fwd') {
        ptrs[pid] = id;
        refreshMoveButtons();
        markPlay();
      } else {
        pressAction(id);
      }
      try { if (canvas.setPointerCapture && e.pointerId != null) canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    }
    function onPointerMove(e) {
      if (paused || destroyed) return;
      var pid = e.pointerId != null ? e.pointerId : 'm';
      if (!ptrs[pid]) return;
      var id = buttonAt(toVirtual(e));
      // 이동 버튼 사이로 엄지를 미끄러뜨리면 방향 전환
      if ((id === 'back' || id === 'fwd') && id !== ptrs[pid]) { ptrs[pid] = id; refreshMoveButtons(); }
    }
    function onPointerUp(e) {
      var pid = e && e.pointerId != null ? e.pointerId : 'm';
      if (ptrs[pid]) { delete ptrs[pid]; refreshMoveButtons(); }
    }
    function keyName(e) { return e.code || e.key || ''; }
    function isKey(e, codes, keys) {
      var k = keyName(e), key = e.key || '';
      return codes.indexOf(k) >= 0 || keys.indexOf(key) >= 0;
    }
    function onKeyDown(e) {
      if (destroyed || typingTarget() || !S) return;
      if (isKey(e, ['Enter', 'NumpadEnter'], ['Enter']) && !paused) {
        if (S.state === 'ready' && !startCard.hidden) { e.preventDefault(); startRun(); return; }
        if (S.state === 'over' && !resultCard.hidden) { e.preventDefault(); startRun(); return; }
      }
      if (paused) return;
      if (S.state === 'shop') {
        var n = isKey(e, ['Digit1', 'Numpad1'], ['1']) ? 0 : (isKey(e, ['Digit2', 'Numpad2'], ['2']) ? 1 : (isKey(e, ['Digit3', 'Numpad3'], ['3']) ? 2 : -1));
        if (n >= 0) { if (e.preventDefault) e.preventDefault(); chooseItem(n); }
        return;
      }
      if (S.state !== 'fight' && S.state !== 'intro') return;
      var handled = true;
      if (isKey(e, ['ArrowLeft', 'KeyA'], ['ArrowLeft', 'a', 'A'])) { input.left = true; markPlay(); }
      else if (isKey(e, ['ArrowRight', 'KeyD'], ['ArrowRight', 'd', 'D'])) { input.right = true; markPlay(); }
      else if (isKey(e, ['KeyJ', 'Space'], ['j', 'J', ' '])) { if (!e.repeat) pressAction('lunge'); }
      else if (isKey(e, ['KeyK', 'ShiftLeft', 'ShiftRight'], ['k', 'K', 'Shift'])) { if (!e.repeat) pressAction('parry'); }
      else if (isKey(e, ['KeyL', 'KeyF'], ['l', 'L', 'f', 'F'])) { if (!e.repeat) pressAction('fleche'); }
      else if (isKey(e, ['ArrowUp', 'ArrowDown'], [])) handled = true;
      else handled = false;
      if (handled && e.preventDefault) e.preventDefault();
    }
    function onKeyUp(e) {
      if (destroyed) return;
      if (isKey(e, ['ArrowLeft', 'KeyA'], ['ArrowLeft', 'a', 'A'])) input.left = false;
      else if (isKey(e, ['ArrowRight', 'KeyD'], ['ArrowRight', 'd', 'D'])) input.right = false;
    }
    function clearInput() {
      input.left = false; input.right = false; input.demoDir = 0;
      for (var k in ptrs) if (Object.prototype.hasOwnProperty.call(ptrs, k)) delete ptrs[k];
      btnDown.back = false; btnDown.fwd = false; btnDown.parry = 0; btnDown.lunge = 0; btnDown.fleche = 0;
      if (S) S.buf = null;
    }
    function onBlur() { clearInput(); }
    function onContext(e) { if (e.preventDefault) e.preventDefault(); }
    function onCardClick(e) {
      if (paused || destroyed) return;
      var t = e.target;
      while (t && t !== wrap && !(t.getAttribute && (t.getAttribute('data-act') || t.getAttribute('data-item')))) t = t.parentNode;
      if (!t || t === wrap || !t.getAttribute) return;
      var act = t.getAttribute('data-act');
      if (act === 'start' || act === 'retry') { startRun(); return; }
      var item = t.getAttribute('data-item');
      if (item != null && item !== '') chooseItem(Number(item));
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
    on(shopCard, 'click', onCardClick);
    on(resultCard, 'click', onCardClick);

    function onPause(p) {
      paused = !!p;
      lastTs = 0;
      clearInput();
    }
    if (typeof api.setPauseHandler === 'function') {
      try { api.setPauseHandler(onPause); } catch (e1) { /* 무시 */ }
    }

    /* 시작: 데모 결투 + 시작 카드 */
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
      parts = []; rings = []; pops = []; banners = [];
      for (var k in ptrs) if (Object.prototype.hasOwnProperty.call(ptrs, k)) delete ptrs[k];
    }

    return { destroy: destroy };
  }

  /* ───────────────────────── 등록 ───────────────────────── */
  var def = {
    id: ID,
    title: '네온 펜싱 듀얼',
    icon: '🤺',
    genre: '스포츠',
    badge: '펜싱 대전',
    isNew: false,
    accent: '#2bf3ff',
    desc: '거리를 재고, 빨간 링이 닫힐 때 패리! 리포스트·플레슈로 AI 검객들을 꺾고 5경기마다 등장하는 챔피언에 도전하라.',
    keywords: '네온 펜싱 듀얼 검객 패리 런지 플레슈 대전 스포츠 fencing duel parry',
    best: function (v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  };
  if (window.GameLand && typeof window.GameLand.register === 'function') {
    window.GameLand.register(def);
  }
})();
