/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON PET ARENA — EVOLUTION BATTLE  (id: neon-pet-arena)
 * ----------------------------------------------------------------------------
 *  v5.1 신작 2호 (82번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 🍖 먹이(체력 회복+경험치) · 🏋 훈련(공격력+경험치)으로 펫을 키운다.
 *    · 펫은 자동으로 네온 볼트를 쏘고, 아레나를 탭하면 '네온 터치' 추가타.
 *    · 레벨 4 · 8 · 12 에서 3단계 외형 진화
 *        알 → 베이비 → 네온 비스트 → 사이버 드래곤
 *    · 적을 때릴 때마다 에너지가 차오르고, 100% 가 되면 궁극기 3종 사용 가능
 *        ⚡ 네온 브레스(연속 관통 빔) · 🛡️ 실드(6초 피해 75% 감소 + 회복) · 💥 메테오(3연 낙하)
 *    · 웨이브마다 라이벌 펫이 강해지고, 5웨이브마다 보스. 펫 체력이 0이면 종료.
 *    · 콤보(피격 없이 연속 명중) · 크리티컬(18% ×1.8) 로 점수가 불어난다.
 *
 *  연출
 *    · 네온 아레나 정적 배경 캐시(격자 바닥·관중 불빛·기둥) → 60fps
 *    · 진화 단계별 벡터 외형 · 피격 플래시 · 파티클 · 데미지 숫자 · 화면 흔들림
 *    · WebAudio 신스 효과음(타격·크리티컬·진화·궁극기·피격·승리)
 *
 *  포털 계약
 *    destroy() · pause()/resume()(입력 가드) · resize() · api.setBest(score) 실시간
 *    종료 시 결과 오버레이(.gm-overlay / .gm-result-card, '다시 도전')
 * ============================================================================
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') {
    return;
  }

  /* ==========================================================================
   * 0. 상수 · 팔레트
   * ========================================================================== */
  var VW = 480;
  var VH = 854;
  var TAU = Math.PI * 2;
  var MAX_DPR = 2;
  var MAX_COINS = 40;

  var HUD_H = 94;
  var FLOOR_Y = 604;
  var PET = { x: 148, y: 594 };
  var RIVAL = { x: 336, y: 584 };

  var FEED_CD = 2.0;
  var TRAIN_CD = 2.6;
  var TAP_CD = 0.34;
  var TAP_DMG = 0.55;

  var EVO_LEVELS = [4, 8, 12];
  var EVO_NAMES = ['알', '베이비', '네온 비스트', '사이버 드래곤'];
  var EVO_SHORT = ['EGG', 'BABY', 'BEAST', 'DRAGON'];

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#c8faff',
    pink: '#ff4fd8',
    pink2: '#ffc2ef',
    lime: '#8dffc0',
    gold: '#ffd45c',
    gold2: '#fff3b0',
    violet: '#a98bff',
    red: '#ff5470',
    orange: '#ff9a3c',
    ink: '#05060f',
    white: '#eef9ff',
    steel: '#9fb4d8'
  };

  var RIVAL_KINDS = [
    { id: 'slime', name: '네온 슬라임', color: '#8dffc0', hp: 1.00, atk: 1.00 },
    { id: 'drone', name: '프리즘 드론', color: '#4de8ff', hp: 1.08, atk: 1.05 },
    { id: 'wraith', name: '바이올렛 망령', color: '#a98bff', hp: 1.16, atk: 1.10 },
    { id: 'titan', name: '코어 타이탄', color: '#ff9a3c', hp: 1.30, atk: 1.18 }
  ];

  /* 하단 버튼 배치 (가상 좌표) */
  var BTN = {
    breath: { x: 14, y: 674, w: 144, h: 66, label: '네온 브레스', ico: '\u26A1', color: '#4de8ff' },
    shield: { x: 168, y: 674, w: 144, h: 66, label: '실드', ico: '\uD83D\uDEE1', color: '#8dffc0' },
    meteor: { x: 322, y: 674, w: 144, h: 66, label: '메테오', ico: '\uD83D\uDCA5', color: '#ff9a3c' },
    feed: { x: 16, y: 754, w: 216, h: 74, label: '먹이 주기', ico: '\uD83C\uDF56', color: '#ff5470' },
    train: { x: 248, y: 754, w: 216, h: 74, label: '훈련', ico: '\uD83C\uDFCB', color: '#ffd45c' }
  };

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeOut3(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function inBtn(b, x, y) {
    return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  }

  /* ==========================================================================
   * 2. WebAudio 신스
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noise = null;

    function allowed() {
      if (typeof api.soundOn === 'boolean') { return api.soundOn; }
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
          master.gain.value = 0.36;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var p = ctx.resume(); if (p && p.catch) { p.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }
    function noiseBuf(c) {
      if (noise && noise.sampleRate === c.sampleRate) { return noise; }
      var len = Math.floor(c.sampleRate * 0.6);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      noise = b;
      return b;
    }
    function tone(freq, dur, type, vol, slideTo, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (slideTo) { o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur); }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.1), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function burst(dur, vol, freq, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freq || 1600, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(90, (freq || 1600) * 0.3), t0 + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.18), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    }

    return {
      unlock: function () { ac(); },
      shoot: function () { tone(760, 0.06, 'square', 0.055, 420); },
      hit: function () { tone(300, 0.07, 'square', 0.075, 180); burst(0.06, 0.06, 2600); },
      crit: function () {
        tone(320, 0.09, 'square', 0.09, 160);
        tone(1180, 0.12, 'triangle', 0.09, 1720, 0.02);
        burst(0.1, 0.1, 3200);
      },
      hurt: function () { tone(150, 0.16, 'sawtooth', 0.1, 70); burst(0.12, 0.1, 600); },
      feed: function () { tone(520, 0.09, 'triangle', 0.08, 700); tone(780, 0.1, 'triangle', 0.06, 980, 0.07); },
      train: function () { tone(220, 0.1, 'square', 0.08, 340); burst(0.08, 0.07, 1200); },
      level: function () {
        var n = [523, 659, 784, 1046];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.14, 'triangle', 0.09, null, i * 0.07); }
      },
      evolve: function () {
        var n = [392, 523, 659, 784, 1046, 1318];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.22, 'sawtooth', 0.07, null, i * 0.09); }
        burst(0.6, 0.18, 2200);
      },
      breath: function () { tone(180, 0.5, 'sawtooth', 0.1, 720); burst(0.5, 0.16, 2400); },
      shield: function () { tone(420, 0.3, 'sine', 0.1, 900); tone(630, 0.3, 'triangle', 0.06, 1260, 0.06); },
      meteor: function () { tone(90, 0.5, 'sine', 0.14, 40); burst(0.4, 0.18, 900); },
      wave: function () {
        var n = [523, 784, 1046];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.16, 'square', 0.07, null, i * 0.08); }
      },
      over: function () {
        var n = [392, 311, 262, 196];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.3, 'sine', 0.12, null, i * 0.14); }
      },
      ui: function () { tone(620, 0.05, 'square', 0.05, 780); }
    };
  }

  /* ==========================================================================
   * 3. 허브 카드 프리뷰
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0724');
    g.addColorStop(0.5, '#170f3f');
    g.addColorStop(1, '#05151c');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 격자 바닥 */
    c2.strokeStyle = 'rgba(77,232,255,0.10)';
    c2.lineWidth = 1;
    for (var i = 0; i <= 8; i++) {
      var yy = h * 0.62 + i * (h * 0.05);
      c2.beginPath(); c2.moveTo(0, yy); c2.lineTo(w, yy); c2.stroke();
    }
    for (var j = 0; j <= 8; j++) {
      var xx = (j / 8) * w;
      c2.beginPath(); c2.moveTo(w / 2 + (xx - w / 2) * 0.4, h * 0.62); c2.lineTo(xx, h); c2.stroke();
    }

    /* 아레나 링 */
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    c2.strokeStyle = 'rgba(255,79,216,0.55)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.ellipse(w / 2, h * 0.78, w * 0.36, h * 0.08, 0, 0, TAU);
    c2.stroke();
    c2.restore();

    /* 펫 (드래곤 실루엣) */
    c2.save();
    c2.translate(w * 0.3, h * 0.72);
    c2.shadowColor = 'rgba(77,232,255,0.9)';
    c2.shadowBlur = 18;
    c2.fillStyle = 'rgba(30,180,230,0.85)';
    c2.beginPath();
    c2.ellipse(0, -h * 0.06, w * 0.1, h * 0.1, 0, 0, TAU);
    c2.fill();
    c2.fillStyle = 'rgba(140,245,255,0.95)';
    c2.beginPath();
    c2.ellipse(w * 0.06, -h * 0.15, w * 0.055, h * 0.045, -0.2, 0, TAU);
    c2.fill();
    /* 날개 */
    c2.fillStyle = 'rgba(120,220,255,0.55)';
    c2.beginPath();
    c2.moveTo(-w * 0.04, -h * 0.1);
    c2.lineTo(-w * 0.17, -h * 0.19);
    c2.lineTo(-w * 0.05, -h * 0.02);
    c2.closePath();
    c2.fill();
    c2.restore();

    /* 라이벌 */
    c2.save();
    c2.translate(w * 0.72, h * 0.74);
    c2.shadowColor = 'rgba(255,79,216,0.9)';
    c2.shadowBlur = 16;
    c2.fillStyle = 'rgba(210,70,190,0.85)';
    c2.beginPath();
    c2.ellipse(0, -h * 0.05, w * 0.085, h * 0.075, 0, 0, TAU);
    c2.fill();
    c2.fillStyle = '#0a0616';
    c2.beginPath();
    c2.arc(-w * 0.025, -h * 0.06, w * 0.012, 0, TAU);
    c2.arc(w * 0.025, -h * 0.06, w * 0.012, 0, TAU);
    c2.fill();
    c2.restore();

    /* 에너지 볼트 */
    var pulse = 0.5 + Math.sin(t * 6) * 0.4;
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    c2.strokeStyle = 'rgba(255,212,92,' + pulse.toFixed(2) + ')';
    c2.lineWidth = 3;
    c2.beginPath();
    c2.moveTo(w * 0.42, h * 0.68);
    c2.lineTo(w * 0.6, h * 0.7);
    c2.stroke();
    c2.restore();

    c2.fillStyle = 'rgba(141,255,192,0.95)';
    c2.font = '800 ' + Math.round(h * 0.075) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('EVOLVE!', w / 2, h * 0.2);
    c2.fillStyle = 'rgba(200,240,255,0.7)';
    c2.font = '700 ' + Math.round(h * 0.042) + 'px ' + FONT;
    c2.fillText('3단계 진화 배틀', w / 2, h * 0.27);
  }

  /* ==========================================================================
   * 4. create()
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 4-1. 스타일 ---------------- */
    var CSS = [
      '.npa-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060f;font-family:', FONT, ';}',
      '.npa-host [hidden]{display:none !important;}',
      '.npa-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.npa-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(77,232,255,0.16),',
      'rgba(5,6,15,0.9) 55%,rgba(5,6,15,0.97));overflow:auto;}',
      '.npa-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(14,20,48,0.97),rgba(6,5,16,0.98));',
      'border:1.5px solid rgba(77,232,255,0.44);box-shadow:0 0 38px rgba(77,232,255,0.14),0 0 74px rgba(255,79,216,0.10);}',
      '.npa-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(77,232,255,0.8));}',
      '.npa-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#8dffc0,#4de8ff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.npa-sub{margin-top:4px;font-size:10px;letter-spacing:2.1px;color:#a9e9ff;opacity:0.86;}',
      '.npa-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f4;}',
      '.npa-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.62;color:#b6c6d8;}',
      '.npa-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.npa-rules b{color:#8dffc0;font-weight:700;flex:0 0 58px;}',
      '.npa-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#06131a;cursor:pointer;',
      'background:linear-gradient(90deg,#8dffc0,#4de8ff 55%,#a98bff);box-shadow:0 6px 24px rgba(77,232,255,0.28);}',
      '.npa-btn:active{transform:scale(0.965);}',
      '.npa-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(77,232,255,0.42);',
      'background:rgba(77,232,255,0.08);color:#cdf3ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.npa-btn2:active{transform:scale(0.97);}',
      '.npa-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8798ae;}',
      '.npa-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.npa-stat{padding:9px 6px;border-radius:12px;background:rgba(77,232,255,0.07);border:1px solid rgba(77,232,255,0.20);}',
      '.npa-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#9fd8e8;}',
      '.npa-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.npa-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#c8faff;}',
      '.npa-over-title.evo{background:linear-gradient(90deg,#8dffc0,#4de8ff,#ff4fd8);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.npa-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#c8faff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(77,232,255,0.45);}',
      '.npa-pause-ico{font-size:38px;}',
      /* v5.1 — 짧은 슬롯(4분할 가로형)에서도 시작 카드가 눌리거나 버튼이 잘리지 않게 압축 */
      '@media (max-height:620px){',
      '.npa-veil{padding:6px;}',
      '.npa-card{padding:10px 14px 9px;border-radius:16px;}',
      '.npa-ico{font-size:26px;}',
      '.npa-title{font-size:18px;}',
      '.npa-sub{font-size:8.5px;letter-spacing:1.6px;}',
      '.npa-desc{display:none;}',
      '.npa-rules{margin-top:6px;font-size:11px;line-height:1.4;}',
      '.npa-rules li{margin-bottom:0;}',
      '.npa-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.npa-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.npa-note{display:none;}',
      '.npa-stats{gap:5px;margin-top:8px;}',
      '.npa-stat{padding:5px 4px;}',
      '.npa-stat span{font-size:8.5px;}',
      '.npa-stat strong{font-size:15px;}',
      '.npa-over-title{font-size:18px;}',
      '.npa-scoreline{margin-top:4px;font-size:19px;}',
      '.npa-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-npa-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'npa-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'npa-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 4-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'npa-veil');
    var startCard = el('div', 'npa-card');
    startCard.appendChild(el('div', 'npa-ico', '\uD83D\uDC3E'));
    startCard.appendChild(el('div', 'npa-title', '네온 펫 아레나'));
    startCard.appendChild(el('div', 'npa-sub', 'EVOLUTION BATTLE · NEON PET ARENA'));
    startCard.appendChild(el('div', 'npa-desc',
      '먹이와 훈련으로 펫을 키우고, 알 → 베이비 → 네온 비스트 → 사이버 드래곤으로 진화시키세요. ' +
      '펫은 자동으로 싸우고, 당신은 궁극기 타이밍을 잡으면 됩니다.'));
    var rules = el('ul', 'npa-rules');
    var ruleData = [
      ['육성', '🍖 먹이(회복) · 🏋 훈련(공격력)'],
      ['진화', 'LV 4 · 8 · 12 에서 3단계 진화'],
      ['궁극기', '에너지 100% → ⚡🛡️💥'],
      ['추가타', '아레나를 탭하면 네온 터치'],
      ['콤보', '피격 없이 연속 명중 = 점수 증가']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'npa-btn', '\u25B6 배틀 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'npa-note', '5웨이브마다 보스가 등장합니다 · 최고 기록에 도전!'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 4-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'npa-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'npa-card');
    pauseCard.appendChild(el('div', 'npa-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'npa-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'npa-desc', '펫이 숨을 고르는 중입니다. 준비되면 이어서 싸우세요.'));
    var resumeBtn = el('button', 'npa-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'npa-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'npa-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 4-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'npa-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'npa-card gm-result-card');
    overCard.appendChild(el('div', 'npa-ico', '\uD83D\uDC3E'));
    var overTitle = el('div', 'npa-over-title', 'ARENA DOWN');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'npa-sub', 'NEON PET ARENA · EVOLUTION BATTLE'));
    var overScoreLine = el('div', 'npa-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'npa-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['WAVE', 'wave'], ['LEVEL', 'level']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'npa-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'npa-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'npa-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'npa-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 4-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';      /* ready | battle | clear | over */

    var pet = {
      hp: 100, maxHp: 100, atk: 9, level: 1, xp: 0, xpNeed: 30,
      stage: 0, attackT: 1.0, atkInterval: 1.05,
      shieldT: 0, buffT: 0, hurtT: 0, attackAnim: 0, evolveT: 0
    };
    var rival = {
      hp: 70, maxHp: 70, atk: 5, kind: RIVAL_KINDS[0], wave: 1, boss: false,
      attackT: 2.0, atkInterval: 2.0, flashT: 0, hurtAnim: 0, spawn: 0, dead: false
    };

    var bullets = [];
    var shots = [];
    var meteors = [];
    var beam = null;
    var particles = [];
    var rings = [];
    var texts = [];
    var banners = [];

    var energy = 0;
    var combo = 0;
    var maxCombo = 0;
    var wave = 1;
    var score = 0;
    var bestScore = 0;
    var coinsEarned = 0;
    var feedCd = 0;
    var trainCd = 0;
    var tapCd = 0;
    var killCount = 0;
    var evolutions = 0;
    var critCount = 0;
    var clearT = 0;
    var lastReported = -1;
    var reportT = 0;
    var waveBannerT = 0;

    var shakeT = 0;
    var shakeMag = 0;
    var flashT = 0;
    var flashA = 0;
    var flashC = '255,255,255';
    var pressT = { feed: 0, train: 0, breath: 0, shield: 0, meteor: 0 };

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAcc = 0;
    var fpsFrames = 0;
    var fpsAvg = 60;

    var backdrop = null;

    /* ---------------- 4-6. 캔버스 · 좌표 ---------------- */
    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }

    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) { return { x: -999, y: -999 }; }
      return {
        x: (clientX - r.left) / r.width * VW,
        y: (clientY - r.top) / r.height * VH
      };
    }

    /* ---------------- 4-7. 정적 배경 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#05060f');
      bg.addColorStop(0.3, '#0b0a26');
      bg.addColorStop(0.62, '#160f3c');
      bg.addColorStop(1, '#050f16');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      /* 별 · 부유 입자 */
      for (var i = 0; i < 90; i++) {
        var sx = Math.random() * VW;
        var sy = Math.random() * 540;
        g.fillStyle = 'rgba(190,230,255,' + (0.1 + Math.random() * 0.45).toFixed(3) + ')';
        g.fillRect(sx, sy, Math.random() < 0.15 ? 2 : 1, Math.random() < 0.15 ? 2 : 1);
      }

      /* 원형 아레나 뒤 광원 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var halo = g.createRadialGradient(240, 470, 20, 240, 470, 300);
      halo.addColorStop(0, 'rgba(70,150,255,0.16)');
      halo.addColorStop(0.55, 'rgba(255,79,216,0.07)');
      halo.addColorStop(1, 'rgba(255,79,216,0)');
      g.fillStyle = halo;
      g.fillRect(0, 160, VW, 620);
      g.restore();

      /* 좌우 네온 기둥 */
      function pillar(x, col) {
        g.save();
        g.shadowColor = col;
        g.shadowBlur = 16;
        g.strokeStyle = col;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x, 200);
        g.lineTo(x, 596);
        g.stroke();
        g.globalAlpha = 0.3;
        g.lineWidth = 9;
        g.stroke();
        g.restore();
        g.fillStyle = col;
        g.globalAlpha = 0.8;
        roundRect(g, x - 9, 192, 18, 8, 3);
        g.fill();
        g.globalAlpha = 1;
      }
      pillar(30, 'rgba(77,232,255,0.8)');
      pillar(450, 'rgba(255,79,216,0.8)');

      /* 아레나 네온 사인 */
      g.save();
      g.textAlign = 'center';
      g.shadowColor = 'rgba(77,232,255,0.8)';
      g.shadowBlur = 20;
      g.font = '900 25px ' + FONT;
      g.fillStyle = 'rgba(214,246,255,0.92)';
      g.fillText('NEON PET ARENA', 240, 150);
      g.shadowBlur = 0;
      g.font = '700 8.5px ' + FONT;
      g.fillStyle = 'rgba(255,150,235,0.85)';
      g.fillText('E V O L U T I O N   B A T T L E', 240, 170);
      g.restore();

      /* 바닥 격자 */
      g.save();
      g.beginPath();
      g.moveTo(0, 600);
      g.lineTo(VW, 600);
      g.lineTo(VW, VH);
      g.lineTo(0, VH);
      g.closePath();
      g.clip();
      var fg = g.createLinearGradient(0, 590, 0, VH);
      fg.addColorStop(0, '#0d2b3e');
      fg.addColorStop(0.45, '#081a28');
      fg.addColorStop(1, '#04090f');
      g.fillStyle = fg;
      g.fillRect(0, 590, VW, VH - 590);
      g.strokeStyle = 'rgba(77,232,255,0.16)';
      g.lineWidth = 1;
      for (var r = 0; r < 12; r++) {
        var yy = 600 + Math.pow(r / 11, 1.7) * 250;
        g.beginPath(); g.moveTo(0, yy); g.lineTo(VW, yy); g.stroke();
      }
      for (var cc = 0; cc <= 16; cc++) {
        var bx = (cc / 16) * VW;
        g.beginPath();
        g.moveTo(240 + (bx - 240) * 0.18, 600);
        g.lineTo(bx, VH);
        g.stroke();
      }
      g.restore();

      /* 아레나 링 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var k = 0; k < 3; k++) {
        g.strokeStyle = k === 0 ? 'rgba(77,232,255,0.5)' : (k === 1 ? 'rgba(255,79,216,0.34)' : 'rgba(141,255,192,0.22)');
        g.lineWidth = k === 0 ? 2.4 : 1.2;
        g.beginPath();
        g.ellipse(240, 606, 196 - k * 26, 40 - k * 5, 0, 0, TAU);
        g.stroke();
      }
      g.restore();

      /* 원경 관중 불빛 */
      for (var w = 0; w < 46; w++) {
        var wx = Math.random() * VW;
        var wy = 176 + Math.random() * 44;
        g.fillStyle = ['rgba(77,232,255,0.5)', 'rgba(255,79,216,0.45)', 'rgba(255,212,92,0.4)'][w % 3];
        g.beginPath();
        g.arc(wx, wy, 1.6, 0, TAU);
        g.fill();
      }

      /* 상단 페이드 */
      var top = g.createLinearGradient(0, 0, 0, 170);
      top.addColorStop(0, 'rgba(5,6,15,0.95)');
      top.addColorStop(1, 'rgba(5,6,15,0)');
      g.fillStyle = top;
      g.fillRect(0, 0, VW, 170);

      return cvs;
    }

    /* ---------------- 4-8. 연출 헬퍼 ---------------- */
    function addText(x, y, text, color, size, life) {
      if (texts.length > 26) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color || C.white,
        size: size || 18, life: 0, max: life || 0.9,
        vy: -54, vx: rnd(-10, 10)
      });
    }

    function addBanner(text, sub, color, life) {
      banners.length = 0;
      banners.push({ text: text, sub: sub || '', color: color || C.gold, life: 0, max: life || 1.5 });
    }

    function addRing(x, y, color, r0, r1, life, width) {
      if (rings.length > 18) { rings.shift(); }
      rings.push({ x: x, y: y, color: color, r0: r0, r1: r1, life: 0, max: life || 0.5, w: width || 3 });
    }

    function burst(x, y, color, n, speed, ang) {
      var count = n || 10;
      for (var i = 0; i < count; i++) {
        var a = (ang === undefined || ang === null) ? rnd(0, TAU) : ang + rnd(-1.3, 1.3);
        var sp = rnd(50, speed || 340);
        if (particles.length > 220) { particles.shift(); }
        particles.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: 0, max: rnd(0.26, 0.66),
          color: Math.random() < 0.25 ? '#ffffff' : color,
          size: rnd(1.4, 3.4), grav: 320
        });
      }
    }

    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeT = Math.max(shakeT, dur || 0.22);
    }

    function flash(col, a, dur) {
      flashC = col;
      flashA = Math.max(flashA, a);
      flashT = Math.max(flashT, dur || 0.26);
    }

    /* ---------------- 4-9. 펫 성장 ---------------- */
    function xpNeedFor(level) { return Math.round(26 + level * 15); }

    function gainXp(n) {
      pet.xp += n;
      while (pet.xp >= pet.xpNeed && pet.level < 60) {
        pet.xp -= pet.xpNeed;
        pet.level += 1;
        pet.xpNeed = xpNeedFor(pet.level);
        pet.maxHp += 10;
        pet.atk += 2;
        pet.hp = Math.min(pet.maxHp, pet.hp + pet.maxHp * 0.18);
        pet.atkInterval = Math.max(0.52, 1.05 - pet.level * 0.022);
        addText(PET.x + 6, PET.y - 196, 'LEVEL UP ' + pet.level, C.lime, 17, 1.0);
        addRing(PET.x, PET.y - 60, C.lime, 14, 90, 0.55, 4);
        burst(PET.x, PET.y - 70, C.lime, 12, 260);
        SFX.level();
        checkEvolve();
      }
    }

    function checkEvolve() {
      var target = 0;
      for (var i = 0; i < EVO_LEVELS.length; i++) {
        if (pet.level >= EVO_LEVELS[i]) { target = i + 1; }
      }
      if (target > pet.stage) {
        pet.stage = target;
        evolutions += 1;
        pet.maxHp += 26;
        pet.atk += 7;
        pet.hp = Math.min(pet.maxHp, pet.hp + pet.maxHp * 0.35);
        pet.evolveT = 1.6;
        energy = Math.min(100, energy + 30);
        SFX.evolve();
        shake(8, 0.4);
        flash('141,255,192', 0.34, 0.5);
        addBanner('EVOLUTION!', EVO_NAMES[pet.stage] + ' 단계로 진화했습니다', C.lime, 1.9);
        addRing(PET.x, PET.y - 70, C.lime, 20, 190, 0.9, 6);
        burst(PET.x, PET.y - 70, C.lime, 30, 460);
        burst(PET.x, PET.y - 70, C.cyan, 20, 360);
      }
    }

    /* ---------------- 4-10. 전투 ---------------- */
    function petStats() {
      return {
        atk: pet.atk * (pet.buffT > 0 ? 1.35 : 1)
      };
    }

    function fireBolt() {
      var s = petStats();
      var crit = Math.random() < 0.18;
      var dmg = Math.round(s.atk * rnd(0.9, 1.12) * (crit ? 1.8 : 1));
      if (crit) { critCount += 1; }
      bullets.push({
        x: PET.x + 46, y: PET.y - 92 + rnd(-6, 6),
        t: 0, dur: 0.26, dmg: dmg, crit: crit,
        tx: RIVAL.x - 18, ty: RIVAL.y - 62 + rnd(-10, 10)
      });
      pet.attackAnim = 1;
      SFX.shoot();
    }

    function damageRival(dmg, crit, from) {
      if (rival.dead) { return; }
      rival.hp = Math.max(0, rival.hp - dmg);
      rival.flashT = 0.14;
      rival.hurtAnim = 1;
      var mult = 1 + Math.min(combo, 25) * 0.03;
      var gain = Math.round(dmg * mult);
      score += gain;
      if (score > bestScore) { bestScore = score; }
      lastReported = score;
      reportT = 0.3;
      energy = Math.min(100, energy + (crit ? 8 : 5));
      combo += 1;
      if (combo > maxCombo) { maxCombo = combo; }
      var rx = RIVAL.x + rnd(-16, 16);
      var ry = RIVAL.y - 66 + rnd(-14, 14);
      addText(rx, ry, (crit ? '\u2726 ' : '') + fmt(dmg), crit ? C.gold : C.cyan2, crit ? 22 : 16, crit ? 0.95 : 0.7);
      burst(rx, ry, crit ? C.gold : (from === 'beam' ? C.cyan : C.pink), crit ? 14 : 6, crit ? 360 : 220);
      if (crit) {
        shake(5, 0.16);
        addRing(rx, ry, C.gold, 6, 46, 0.35, 3);
        SFX.crit();
      } else {
        SFX.hit();
      }
      if (rival.hp <= 0) { killRival(); }
    }

    function rivalAttack() {
      var dmg = Math.round(rival.atk * rnd(0.85, 1.15));
      shots.push({
        x: RIVAL.x - 26, y: RIVAL.y - 70,
        t: 0, dur: 0.5, dmg: dmg,
        tx: PET.x + 10, ty: PET.y - 66,
        boss: rival.boss
      });
      rival.attackAnim = 1;
      SFX.shoot();
    }

    function hurtPet(dmg) {
      var d = Math.round(dmg * (pet.shieldT > 0 ? 0.25 : 1));
      pet.hp = Math.max(0, pet.hp - d);
      pet.hurtT = 0.24;
      combo = 0;
      shake(4, 0.2);
      flash('255,84,112', 0.12, 0.2);
      addText(PET.x + 4, PET.y - 110, '-' + fmt(d), C.red, 16, 0.75);
      burst(PET.x + 20, PET.y - 70, C.red, 8, 200);
      SFX.hurt();
      if (pet.hp <= 0) { endRun(); }
    }

    function killRival() {
      if (rival.dead) { return; }
      rival.dead = true;
      phase = 'clear';
      clearT = 0;
      killCount += 1;
      var bonus = 220 + wave * 60;
      score += bonus;
      if (score > bestScore) { bestScore = score; }
      lastReported = score;
      addText(RIVAL.x, RIVAL.y - 100, '+' + fmt(bonus), C.gold, 22, 1.1);
      addBanner('WAVE ' + wave + ' CLEAR!', '다음 라이벌이 다가옵니다', C.lime, 1.5);
      addRing(RIVAL.x, RIVAL.y - 60, C.gold, 12, 150, 0.7, 5);
      burst(RIVAL.x, RIVAL.y - 60, C.gold, 26, 420);
      shake(8, 0.35);
      flash('255,212,92', 0.26, 0.4);
      SFX.wave();
      energy = Math.min(100, energy + 20);
      pet.hp = Math.min(pet.maxHp, pet.hp + pet.maxHp * 0.10);
      if (typeof A.setBest === 'function') {
        try { A.setBest(score); } catch (e) { }
      }
    }

    function spawnWave(n) {
      wave = n;
      var kind = RIVAL_KINDS[Math.min(RIVAL_KINDS.length - 1, Math.floor((n - 1) / 2) % RIVAL_KINDS.length)];
      var boss = (n % 5 === 0);
      rival.wave = n;
      rival.kind = kind;
      rival.boss = boss;
      rival.maxHp = Math.round(70 * Math.pow(1.42, n - 1) * kind.hp * (boss ? 2.1 : 1));
      rival.hp = rival.maxHp;
      rival.atk = (5 + n * 2.1) * kind.atk * (boss ? 1.35 : 1);
      rival.atkInterval = Math.max(1.05, 2.05 - n * 0.06);
      rival.attackT = 1.4;
      rival.dead = false;
      rival.spawn = 1;
      rival.flashT = 0;
      rival.hurtAnim = 0;
      phase = 'battle';
      clearT = 0;
      bullets.length = 0;
      shots.length = 0;
      waveBannerT = 1.4;
      addBanner(boss ? '\uD83D\uDC51 BOSS WAVE ' + n : 'WAVE ' + n,
        boss ? rival.kind.name + ' · 보스전' : rival.kind.name, boss ? C.orange : C.cyan, 1.5);
    }

    /* ---------------- 4-11. 궁극기 ---------------- */
    function useSkill(id) {
      if (phase !== 'battle' || over) { return false; }
      if (energy < 100) { addText(VW / 2, 640, '에너지 100% 필요!', C.steel, 13, 0.8); return false; }
      energy = 0;
      pressT[id] = 1;
      var s = petStats();
      if (id === 'breath') {
        beam = { t: 0, dur: 1.15, tick: 0, dmg: Math.round(s.atk * 0.95) };
        SFX.breath();
        shake(7, 0.4);
        addBanner('\u26A1 네온 브레스!', '관통 빔 연사', C.cyan, 1.2);
        return true;
      }
      if (id === 'shield') {
        pet.shieldT = 6;
        pet.hp = Math.min(pet.maxHp, pet.hp + pet.maxHp * 0.15);
        SFX.shield();
        addBanner('\uD83D\uDEE1️ 네온 실드!', '6초간 피해 75% 감소 · 회복', C.lime, 1.3);
        addRing(PET.x, PET.y - 66, C.lime, 20, 96, 0.6, 5);
        return true;
      }
      if (id === 'meteor') {
        for (var i = 0; i < 3; i++) {
          meteors.push({ t: -i * 0.22, dur: 0.42, x: RIVAL.x + rnd(-46, 46), y0: -80, dmg: Math.round(s.atk * 2.3), done: false });
        }
        SFX.meteor();
        shake(9, 0.5);
        addBanner('\uD83D\uDCA5 메테오 스톰!', '3연 낙하 폭격', C.orange, 1.2);
        return true;
      }
      return false;
    }

    /* ---------------- 4-12. 종료 ---------------- */
    function endRun() {
      if (over) { return; }
      over = true;
      phase = 'over';
      bullets.length = 0;
      shots.length = 0;
      meteors.length = 0;
      beam = null;
      var prevBest = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;
      bestScore = Math.max(prevBest, score, bestScore);
      if (typeof A.setBest === 'function') {
        try { A.setBest(score); } catch (e) { }
      }
      coinsEarned = clamp(Math.round(score / 520) + wave, 1, MAX_COINS);
      if (typeof A.addCoins === 'function') { A.addCoins(coinsEarned, '펫 아레나'); }
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      overTitle.textContent = evolutions >= 2 ? 'CYBER DRAGON AWAKENED' : (pet.stage >= 1 ? 'EVOLUTION BATTLE' : 'ARENA DOWN');
      overTitle.className = 'npa-over-title' + (evolutions >= 2 ? ' evo' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.wave.textContent = String(wave);
      overRefs.level.textContent = 'LV ' + pet.level;
      overNote.textContent = '최종 진화 ' + EVO_NAMES[pet.stage] + ' · 최대 콤보 ' + maxCombo +
        ' · 크리티컬 ' + critCount + ' · 격파 ' + killCount +
        (score >= prevBest && score > 0 ? ' · 신기록!' : '');
      overVeil.hidden = false;
      SFX.over();
      if (typeof A.toast === 'function') { A.toast('+' + coinsEarned + ' 🪙'); }
    }

    /* ---------------- 4-13. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      if (waveBannerT > 0) { waveBannerT = Math.max(0, waveBannerT - dt); }

      if (reportT > 0) {
        reportT -= dt;
        if (reportT <= 0 && started && !over && score > 0 && typeof A.setBest === 'function') {
          try { A.setBest(score); } catch (e) { }
        }
      }

      if (feedCd > 0) { feedCd = Math.max(0, feedCd - dt); }
      if (trainCd > 0) { trainCd = Math.max(0, trainCd - dt); }
      if (tapCd > 0) { tapCd = Math.max(0, tapCd - dt); }
      if (pet.shieldT > 0) { pet.shieldT = Math.max(0, pet.shieldT - dt); }
      if (pet.buffT > 0) { pet.buffT = Math.max(0, pet.buffT - dt); }
      if (pet.hurtT > 0) { pet.hurtT = Math.max(0, pet.hurtT - dt); }
      if (pet.evolveT > 0) { pet.evolveT = Math.max(0, pet.evolveT - dt); }
      if (pet.attackAnim > 0) { pet.attackAnim = Math.max(0, pet.attackAnim - dt * 4); }
      var keys = ['feed', 'train', 'breath', 'shield', 'meteor'];
      for (var pi = 0; pi < keys.length; pi++) {
        if (pressT[keys[pi]] > 0) { pressT[keys[pi]] = Math.max(0, pressT[keys[pi]] - dt * 3.2); }
      }

      if (phase === 'clear') {
        clearT += dt;
        if (clearT >= 1.5) { spawnWave(wave + 1); }
      }

      if (phase === 'battle' && started && !over) {
        /* 펫 자동 공격 */
        pet.attackT -= dt;
        if (pet.attackT <= 0) {
          pet.attackT = pet.atkInterval;
          fireBolt();
        }
        /* 라이벌 공격 */
        rival.attackT -= dt;
        if (rival.attackT <= 0) {
          rival.attackT = rival.atkInterval;
          rivalAttack();
        }
      }

      if (rival.flashT > 0) { rival.flashT = Math.max(0, rival.flashT - dt); }
      if (rival.hurtAnim > 0) { rival.hurtAnim = Math.max(0, rival.hurtAnim - dt * 5); }
      if (rival.spawn > 0) { rival.spawn = Math.max(0, rival.spawn - dt * 2.4); }
      if (rival.attackAnim > 0) { rival.attackAnim = Math.max(0, rival.attackAnim - dt * 4); }

      /* 펫 볼트 */
      for (var i = bullets.length - 1; i >= 0; i--) {
        var b = bullets[i];
        b.t += dt;
        if (b.t >= b.dur) {
          damageRival(b.dmg, b.crit, 'bolt');
          bullets.splice(i, 1);
        }
      }
      /* 라이벌 탄 */
      for (var j = shots.length - 1; j >= 0; j--) {
        var sh = shots[j];
        sh.t += dt;
        if (sh.t >= sh.dur) {
          hurtPet(sh.dmg);
          shots.splice(j, 1);
        }
      }
      /* 브레스 빔 */
      if (beam) {
        beam.t += dt;
        beam.tick -= dt;
        if (beam.tick <= 0) {
          beam.tick = 0.13;
          if (!rival.dead) { damageRival(beam.dmg, false, 'beam'); }
        }
        if (beam.t >= beam.dur) { beam = null; }
      }
      /* 메테오 */
      for (var m = meteors.length - 1; m >= 0; m--) {
        var mt = meteors[m];
        mt.t += dt;
        if (!mt.done && mt.t >= mt.dur) {
          mt.done = true;
          if (!rival.dead) {
            damageRival(mt.dmg, false, 'meteor');
            damageRival(mt.dmg, false, 'meteor');
          }
          addRing(mt.x, RIVAL.y - 34, C.orange, 10, 110, 0.5, 5);
          burst(mt.x, RIVAL.y - 34, C.orange, 18, 420);
          shake(6, 0.24);
        }
        if (mt.t >= mt.dur + 0.5) { meteors.splice(m, 1); }
      }

      /* 파티클 */
      for (var p = particles.length - 1; p >= 0; p--) {
        var pp = particles[p];
        pp.life += dt;
        if (pp.life >= pp.max) { particles.splice(p, 1); continue; }
        pp.vy += pp.grav * dt;
        pp.vx *= 0.98;
        pp.x += pp.vx * dt;
        pp.y += pp.vy * dt;
      }
      for (var r = rings.length - 1; r >= 0; r--) {
        rings[r].life += dt;
        if (rings[r].life >= rings[r].max) { rings.splice(r, 1); }
      }
      for (var t = texts.length - 1; t >= 0; t--) {
        var tx = texts[t];
        tx.life += dt;
        if (tx.life >= tx.max) { texts.splice(t, 1); continue; }
        tx.y += tx.vy * dt;
        tx.x += tx.vx * dt;
        tx.vy *= 0.95;
      }
      for (var bn = banners.length - 1; bn >= 0; bn--) {
        banners[bn].life += dt;
        if (banners[bn].life >= banners[bn].max) { banners.splice(bn, 1); }
      }
    }

    /* ---------------- 4-14. 그리기 : 펫 ---------------- */
    function drawPet() {
      var x = PET.x;
      var y = PET.y;
      var t = tGlobal;
      var hurt = pet.hurtT > 0;
      var bob = Math.sin(t * 2.6) * 3;
      var breathe = 1 + Math.sin(t * 3.2) * 0.02;
      var atk = pet.attackAnim;
      var scale = 1 + pet.evolveT * 0.12 + pet.stage * 0.04;

      ctx.save();
      /* 그림자 */
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 40, 10, 0, 0, TAU);
      ctx.fill();

      ctx.translate(x, y + bob);
      ctx.scale(scale, scale);

      if (pet.shieldT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var sa = 0.22 + Math.sin(t * 8) * 0.08;
        ctx.strokeStyle = 'rgba(141,255,192,' + sa.toFixed(3) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -62, 66, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(141,255,192,0.06)';
        ctx.fill();
        ctx.restore();
      }

      var main = hurt ? '#ffd0d8' : (pet.stage >= 2 ? '#5fe0ff' : '#68d8f0');
      var accent = pet.stage >= 3 ? '#ffd45c' : (pet.stage >= 2 ? '#a98bff' : '#8dffc0');

      if (pet.stage === 0) {
        /* 알 */
        var wob = Math.sin(t * 3.4) * 0.05;
        ctx.rotate(wob);
        ctx.shadowColor = 'rgba(77,232,255,0.8)';
        ctx.shadowBlur = 20;
        var eg = ctx.createLinearGradient(0, -96, 0, -18);
        eg.addColorStop(0, '#e8fdff');
        eg.addColorStop(0.55, '#8fe9ff');
        eg.addColorStop(1, '#4fa8d8');
        ctx.fillStyle = hurt ? '#ffffff' : eg;
        ctx.beginPath();
        ctx.ellipse(0, -56, 32, 42, 0, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
        /* 균열 */
        ctx.strokeStyle = 'rgba(255,212,92,0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10, -84); ctx.lineTo(-2, -70); ctx.lineTo(-12, -62); ctx.lineTo(-4, -50);
        ctx.moveTo(9, -78); ctx.lineTo(3, -66); ctx.lineTo(13, -58);
        ctx.stroke();
        /* 반점 */
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(-14, -44, 4, 0, TAU);
        ctx.arc(13, -40, 3, 0, TAU);
        ctx.fill();
      } else if (pet.stage === 1) {
        /* 베이비 */
        var bc = ctx.createLinearGradient(0, -96, 0, -6);
        bc.addColorStop(0, '#bff6ff');
        bc.addColorStop(1, '#3ea8d8');
        /* 꼬리 */
        ctx.strokeStyle = accent;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-24, -30);
        ctx.quadraticCurveTo(-46, -34, -40, -56);
        ctx.stroke();
        ctx.save();
        ctx.shadowColor = accent;
        ctx.shadowBlur = 14;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(-40, -58, 5, 0, TAU);
        ctx.fill();
        ctx.restore();
        /* 몸통 */
        ctx.shadowColor = 'rgba(77,232,255,0.7)';
        ctx.shadowBlur = 18;
        ctx.fillStyle = hurt ? '#ffffff' : bc;
        ctx.beginPath();
        ctx.ellipse(0, -52 * breathe, 34, 36, 0, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
        /* 귀 */
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-20, -80); ctx.lineTo(-26, -102); ctx.lineTo(-6, -86);
        ctx.moveTo(20, -80); ctx.lineTo(26, -102); ctx.lineTo(6, -86);
        ctx.fill();
        /* 발 */
        ctx.fillStyle = '#2f8ab0';
        ctx.beginPath();
        ctx.ellipse(-15, -14, 10, 6, 0, 0, TAU);
        ctx.ellipse(15, -14, 10, 6, 0, 0, TAU);
        ctx.fill();
        /* 눈 */
        drawEye(-13, -58, 8, t);
        drawEye(13, -58, 8, t);
        /* 볼 */
        ctx.fillStyle = 'rgba(255,120,200,0.4)';
        ctx.beginPath();
        ctx.arc(-22, -44, 5, 0, TAU);
        ctx.arc(22, -44, 5, 0, TAU);
        ctx.fill();
        /* 입 */
        ctx.strokeStyle = '#0b3346';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -42, 7, 0.2, Math.PI - 0.2);
        ctx.stroke();
      } else if (pet.stage === 2) {
        /* 네온 비스트 */
        var bg2 = ctx.createLinearGradient(0, -110, 0, 0);
        bg2.addColorStop(0, '#a8f4ff');
        bg2.addColorStop(0.6, '#3cc0ea');
        bg2.addColorStop(1, '#1f6b9c');
        /* 꼬리 */
        ctx.strokeStyle = accent;
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-26, -46);
        ctx.quadraticCurveTo(-58, -54, -50, -84);
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-54, -82); ctx.lineTo(-44, -100); ctx.lineTo(-38, -78);
        ctx.closePath();
        ctx.fill();
        /* 다리 */
        ctx.fillStyle = '#1f6b9c';
        roundRect(ctx, -26, -26, 14, 26, 6); ctx.fill();
        roundRect(ctx, 12, -26, 14, 26, 6); ctx.fill();
        /* 몸통 */
        ctx.shadowColor = 'rgba(77,232,255,0.75)';
        ctx.shadowBlur = 20;
        ctx.fillStyle = hurt ? '#ffffff' : bg2;
        roundRect(ctx, -34, -96, 68, 74, 22);
        ctx.fill();
        ctx.shadowBlur = 0;
        /* 가슴 코어 */
        var core = 0.6 + Math.sin(t * 4) * 0.4;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(141,255,192,' + (0.5 + core * 0.4).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(0, -54, 8 + core * 2, 0, TAU);
        ctx.fill();
        ctx.restore();
        /* 줄무늬 */
        ctx.strokeStyle = 'rgba(169,139,255,0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-22, -84); ctx.lineTo(-8, -70);
        ctx.moveTo(22, -84); ctx.lineTo(8, -70);
        ctx.stroke();
        /* 뿔 */
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-24, -92); ctx.lineTo(-32, -118); ctx.lineTo(-10, -98);
        ctx.moveTo(24, -92); ctx.lineTo(32, -118); ctx.lineTo(10, -98);
        ctx.fill();
        /* 얼굴 */
        drawEye(-13, -72, 9, t, true);
        drawEye(13, -72, 9, t, true);
        /* 송곳니 */
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-7, -56); ctx.lineTo(-3, -48); ctx.lineTo(1, -56);
        ctx.moveTo(7, -56); ctx.lineTo(3, -48); ctx.lineTo(-1, -56);
        ctx.fill();
      } else {
        /* 사이버 드래곤 */
        var dg = ctx.createLinearGradient(0, -130, 0, 0);
        dg.addColorStop(0, '#d8fbff');
        dg.addColorStop(0.5, '#5fd8ff');
        dg.addColorStop(1, '#2a6fb0');
        /* 날개 */
        var wing = 1 + Math.sin(t * 3.4) * 0.12;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(169,139,255,0.55)';
        ctx.beginPath();
        ctx.moveTo(-24, -86);
        ctx.lineTo(-84 * wing, -132);
        ctx.lineTo(-70 * wing, -78);
        ctx.lineTo(-30, -60);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(77,232,255,0.45)';
        ctx.beginPath();
        ctx.moveTo(24, -86);
        ctx.lineTo(84 * wing, -132);
        ctx.lineTo(70 * wing, -78);
        ctx.lineTo(30, -60);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        /* 꼬리 */
        ctx.strokeStyle = accent;
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-26, -50);
        ctx.quadraticCurveTo(-70, -46, -64, -92);
        ctx.stroke();
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.moveTo(-72, -90); ctx.lineTo(-58, -114); ctx.lineTo(-52, -86);
        ctx.closePath();
        ctx.fill();
        /* 다리 */
        ctx.fillStyle = '#2a6fb0';
        roundRect(ctx, -28, -24, 16, 24, 7); ctx.fill();
        roundRect(ctx, 12, -24, 16, 24, 7); ctx.fill();
        /* 몸통 */
        ctx.shadowColor = 'rgba(255,212,92,0.5)';
        ctx.shadowBlur = 22;
        ctx.fillStyle = hurt ? '#ffffff' : dg;
        ctx.beginPath();
        ctx.ellipse(0, -58, 35, 39, 0, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
        /* 목 */
        ctx.strokeStyle = hurt ? '#ffffff' : '#7fe4ff';
        ctx.lineWidth = 23;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(4, -84);
        ctx.quadraticCurveTo(14, -112, 24, -132);
        ctx.stroke();
        /* 머리 */
        var hg = ctx.createLinearGradient(0, -168, 0, -124);
        hg.addColorStop(0, '#e4fcff');
        hg.addColorStop(1, '#5fc8f0');
        ctx.fillStyle = hurt ? '#ffffff' : hg;
        ctx.beginPath();
        ctx.ellipse(26, -146, 26, 19, -0.12, 0, TAU);
        ctx.fill();
        /* 주둥이 */
        ctx.beginPath();
        ctx.ellipse(50, -140, 15, 10, 0.08, 0, TAU);
        ctx.fill();
        /* 턱 */
        ctx.strokeStyle = 'rgba(10,50,80,0.5)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(36, -131);
        ctx.quadraticCurveTo(48, -126, 60, -134);
        ctx.stroke();
        /* 이빨 */
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(44, -128); ctx.lineTo(47, -121); ctx.lineTo(50, -129);
        ctx.closePath();
        ctx.fill();
        /* 콧구멍 */
        ctx.fillStyle = 'rgba(10,40,64,0.7)';
        ctx.beginPath();
        ctx.arc(57, -144, 1.9, 0, TAU);
        ctx.fill();
        /* 뿔 */
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.moveTo(14, -158); ctx.lineTo(4, -190); ctx.lineTo(24, -162);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(32, -162); ctx.lineTo(38, -190); ctx.lineTo(44, -158);
        ctx.closePath();
        ctx.fill();
        /* 눈 */
        drawEye(30, -150, 6, t, true);
        /* 볼 발광 */
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(169,139,255,0.32)';
        ctx.beginPath();
        ctx.ellipse(12, -140, 13, 9, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
        /* 가슴 코어 */
        var core2 = 0.55 + Math.sin(t * 5) * 0.45;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var cg = ctx.createRadialGradient(0, -56, 2, 0, -56, 22);
        cg.addColorStop(0, 'rgba(255,212,92,' + (0.55 + core2 * 0.3).toFixed(2) + ')');
        cg.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, -56, 22, 0, TAU);
        ctx.fill();
        ctx.restore();
        /* 등 가시 */
        ctx.fillStyle = 'rgba(169,139,255,0.9)';
        for (var sp = 0; sp < 3; sp++) {
          ctx.beginPath();
          ctx.moveTo(-10 - sp * 12, -84);
          ctx.lineTo(-14 - sp * 12, -98);
          ctx.lineTo(-4 - sp * 12, -88);
          ctx.closePath();
          ctx.fill();
        }
      }

      /* 공격 시 발광 */
      if (atk > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = atk * 0.5;
        ctx.fillStyle = C.cyan;
        ctx.beginPath();
        ctx.arc(52, -88, 12 + atk * 12, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawEye(x, y, r, t, fierce) {
      var blink = (Math.sin(t * 1.6 + x) > 0.96) ? 0.12 : 1;
      ctx.fillStyle = '#08202c';
      ctx.beginPath();
      ctx.ellipse(x, y, r * 0.72, r * 0.82 * blink, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + r * 0.22, y - r * 0.24, r * 0.26, 0, TAU);
      ctx.fill();
      if (fierce) {
        ctx.strokeStyle = '#08202c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - r * 0.9, y - r * 0.95);
        ctx.lineTo(x + r * 0.85, y - r * 0.55);
        ctx.stroke();
      }
    }

    /* ---------------- 4-15. 그리기 : 라이벌 ---------------- */
    function drawRival() {
      if (rival.dead) { return; }
      var x = RIVAL.x;
      var y = RIVAL.y;
      var t = tGlobal;
      var kind = rival.kind;
      var bob = Math.sin(t * 2.1 + 1) * 4;
      var spawn = rival.spawn;
      var flash = rival.flashT > 0;
      var sc = 1 + spawn * 0.5 + rival.hurtAnim * 0.05;
      var alpha = 1 - spawn * 0.7;

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      /* 보스 오라 */
      if (rival.boss) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var ag = ctx.createRadialGradient(x, y - 70, 8, x, y - 70, 120);
        var ap = 0.18 + Math.sin(t * 3) * 0.06;
        ag.addColorStop(0, 'rgba(255,154,60,' + ap.toFixed(3) + ')');
        ag.addColorStop(1, 'rgba(255,154,60,0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.arc(x, y - 70, 120, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 42, 10, 0, 0, TAU);
      ctx.fill();

      ctx.translate(x, y + bob);
      var bossK = rival.boss ? 1.32 : 1;
      ctx.scale(sc * bossK, sc * bossK);
      var col = flash ? '#ffffff' : kind.color;

      if (rival.boss) {
        ctx.textAlign = 'center';
        ctx.font = '900 22px ' + FONT;
        ctx.fillStyle = 'rgba(255,212,92,0.95)';
        ctx.fillText('\uD83D\uDC51', 0, -112);
      }

      if (kind.id === 'slime') {
        ctx.shadowColor = kind.color;
        ctx.shadowBlur = 18;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(-38, 0);
        ctx.quadraticCurveTo(-44, -70, 0, -78);
        ctx.quadraticCurveTo(44, -70, 38, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(10,8,24,0.85)';
        ctx.beginPath();
        ctx.arc(-13, -42, 7, 0, TAU);
        ctx.arc(13, -42, 7, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(10,8,24,0.85)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, -30, 10, 0.25, Math.PI - 0.25);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(-16, -60, 6, 0, TAU);
        ctx.fill();
      } else if (kind.id === 'drone') {
        ctx.shadowColor = kind.color;
        ctx.shadowBlur = 20;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, -92);
        ctx.lineTo(40, -46);
        ctx.lineTo(0, 0);
        ctx.lineTo(-40, -46);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.shadowBlur = 0;
        /* 회전 링 */
        ctx.save();
        ctx.translate(0, -46);
        ctx.rotate(t * 1.4);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 46, 14, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
        /* 단안 */
        ctx.fillStyle = '#0a0618';
        ctx.beginPath();
        ctx.arc(0, -50, 13, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ff5470';
        ctx.beginPath();
        ctx.arc(0, -50, 6 + Math.sin(t * 6) * 1.5, 0, TAU);
        ctx.fill();
        /* 안테나 */
        ctx.strokeStyle = kind.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -92); ctx.lineTo(0, -110);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, -113, 4, 0, TAU);
        ctx.fill();
      } else if (kind.id === 'wraith') {
        ctx.shadowColor = kind.color;
        ctx.shadowBlur = 22;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(-34, -8);
        ctx.quadraticCurveTo(-40, -86, 0, -96);
        ctx.quadraticCurveTo(40, -86, 34, -8);
        ctx.quadraticCurveTo(18, -22, 0, -8);
        ctx.quadraticCurveTo(-18, -22, -34, -8);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        /* 후드 */
        ctx.fillStyle = 'rgba(8,6,20,0.8)';
        ctx.beginPath();
        ctx.ellipse(0, -62, 22, 24, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ff4fd8';
        ctx.beginPath();
        ctx.ellipse(-9, -64, 4, 6, 0, 0, TAU);
        ctx.ellipse(9, -64, 4, 6, 0, 0, TAU);
        ctx.fill();
        /* 손 */
        ctx.strokeStyle = col;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-30, -50); ctx.lineTo(-44, -30 + Math.sin(t * 3) * 6);
        ctx.moveTo(30, -50); ctx.lineTo(44, -30 - Math.sin(t * 3) * 6);
        ctx.stroke();
      } else {
        /* 타이탄 (보스) */
        ctx.shadowColor = kind.color;
        ctx.shadowBlur = 24;
        ctx.fillStyle = flash ? '#ffffff' : '#3a1d16';
        roundRect(ctx, -46, -104, 92, 100, 16);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.shadowBlur = 0;
        /* 장갑판 */
        ctx.fillStyle = flash ? '#ffffff' : '#5a2a1c';
        roundRect(ctx, -38, -96, 30, 34, 8); ctx.fill();
        roundRect(ctx, 8, -96, 30, 34, 8); ctx.fill();
        roundRect(ctx, -20, -52, 40, 26, 8); ctx.fill();
        /* 코어 */
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var cg2 = ctx.createRadialGradient(0, -62, 2, 0, -62, 22);
        cg2.addColorStop(0, 'rgba(255,154,60,0.95)');
        cg2.addColorStop(1, 'rgba(255,154,60,0)');
        ctx.fillStyle = cg2;
        ctx.beginPath();
        ctx.arc(0, -62, 22, 0, TAU);
        ctx.fill();
        ctx.restore();
        /* 눈 */
        ctx.fillStyle = '#ffd45c';
        ctx.beginPath();
        ctx.ellipse(-17, -76, 7, 5, 0, 0, TAU);
        ctx.ellipse(17, -76, 7, 5, 0, 0, TAU);
        ctx.fill();
        /* 주먹 */
        ctx.fillStyle = flash ? '#ffffff' : '#4a2318';
        ctx.beginPath();
        ctx.arc(-54, -34 + Math.sin(t * 2) * 4, 15, 0, TAU);
        ctx.arc(54, -34 - Math.sin(t * 2) * 4, 15, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    /* ---------------- 4-16. 그리기 : 전투 연출 ---------------- */
    function drawBullets() {
      for (var i = 0; i < bullets.length; i++) {
        var b = bullets[i];
        var k = clamp(b.t / b.dur, 0, 1);
        var x = lerp(b.x, b.tx, easeOut(k));
        var y = lerp(b.y, b.ty, k) - Math.sin(k * Math.PI) * 26;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = b.crit ? C.gold : C.cyan;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 20, y + 6);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = b.crit ? C.gold2 : '#ffffff';
        ctx.shadowColor = b.crit ? C.gold : C.cyan;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(x, y, b.crit ? 7 : 5, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      for (var j = 0; j < shots.length; j++) {
        var s = shots[j];
        var k2 = clamp(s.t / s.dur, 0, 1);
        var sx = lerp(s.x, s.tx, easeOut(k2));
        var sy = lerp(s.y, s.ty, k2) - Math.sin(k2 * Math.PI) * 20;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = C.red;
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 22, sy - 4);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffd0d8';
        ctx.shadowColor = C.red;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(sx, sy, s.boss ? 8 : 5.5, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawBeam() {
      if (!beam) { return; }
      var k = beam.t / beam.dur;
      var a = Math.sin(clamp(k, 0, 1) * Math.PI) * 0.95;
      var y0 = PET.y - 98;
      var y1 = RIVAL.y - 66;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createLinearGradient(PET.x + 30, 0, RIVAL.x, 0);
      g.addColorStop(0, 'rgba(77,232,255,0)');
      g.addColorStop(0.2, 'rgba(120,240,255,' + (a * 0.8).toFixed(2) + ')');
      g.addColorStop(1, 'rgba(255,255,255,' + a.toFixed(2) + ')');
      ctx.fillStyle = g;
      var wobble = Math.sin(tGlobal * 40) * 3;
      ctx.beginPath();
      ctx.moveTo(PET.x + 30, y0 - 10 + wobble);
      ctx.lineTo(RIVAL.x + 10, y1 - 7);
      ctx.lineTo(RIVAL.x + 10, y1 + 7);
      ctx.lineTo(PET.x + 30, y0 + 10 + wobble);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (a * 0.9).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(RIVAL.x, y1, 16 + Math.sin(tGlobal * 30) * 4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawMeteors() {
      for (var i = 0; i < meteors.length; i++) {
        var m = meteors[i];
        if (m.t < 0) { continue; }
        var k = clamp(m.t / m.dur, 0, 1);
        if (k >= 1) { continue; }
        var y = lerp(m.y0, RIVAL.y - 30, easeOut(k));
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var g = ctx.createLinearGradient(m.x, y - 70, m.x, y);
        g.addColorStop(0, 'rgba(255,154,60,0)');
        g.addColorStop(1, 'rgba(255,220,120,0.9)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m.x - 6, y - 74);
        ctx.lineTo(m.x, y);
        ctx.stroke();
        ctx.fillStyle = '#fff3b0';
        ctx.shadowColor = C.orange;
        ctx.shadowBlur = 22;
        ctx.beginPath();
        ctx.arc(m.x, y, 12, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawParticles() {
      if (!particles.length) { return; }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var k = 1 - p.life / p.max;
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.6, p.size * k), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawRings() {
      if (!rings.length) { return; }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k = 1 - r.life / r.max;
        ctx.globalAlpha = Math.max(0, k * 0.85);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.8, r.w * k);
        ctx.beginPath();
        ctx.arc(r.x, r.y, lerp(r.r1, r.r0, k), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTexts() {
      if (!texts.length) { return; }
      ctx.save();
      ctx.textAlign = 'center';
      for (var i = 0; i < texts.length; i++) {
        var t = texts[i];
        var k = 1 - t.life / t.max;
        ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.8));
        ctx.fillStyle = t.color;
        ctx.font = '900 ' + t.size + 'px ' + FONT;
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 6;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }

    function drawBanner() {
      if (!banners.length) { return; }
      var b = banners[0];
      var inT = clamp(b.life / 0.16, 0, 1);
      var outT = clamp((b.max - b.life) / 0.32, 0, 1);
      var a = Math.min(inT, outT);
      if (a <= 0) { return; }
      var scl = 1 + (1 - easeOut(inT)) * 0.3;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(VW / 2, 234);
      ctx.scale(scl, scl);
      ctx.textAlign = 'center';
      ctx.font = '900 25px ' + FONT;
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 20;
      ctx.fillText(b.text, 0, 0);
      ctx.shadowBlur = 0;
      ctx.font = '700 12px ' + FONT;
      ctx.fillStyle = 'rgba(235,250,255,0.85)';
      ctx.fillText(b.sub, 0, 22);
      ctx.restore();
    }

    /* ---------------- 4-17. 그리기 : HUD · 버튼 ---------------- */
    function bar(x, y, w, h, pct, c1, c2, bgA) {
      ctx.fillStyle = 'rgba(255,255,255,' + (bgA || 0.09) + ')';
      roundRect(ctx, x, y, w, h, h / 2);
      ctx.fill();
      if (pct <= 0) { return; }
      var g = ctx.createLinearGradient(x, y, x + w, y);
      g.addColorStop(0, c1);
      g.addColorStop(1, c2);
      ctx.fillStyle = g;
      roundRect(ctx, x, y, Math.max(h, w * clamp(pct, 0, 1)), h, h / 2);
      ctx.fill();
    }

    function drawHUD() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(5,7,18,0.96)');
      g.addColorStop(1, 'rgba(5,7,18,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);

      /* 웨이브 */
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(160,215,240,0.75)';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillText('WAVE', 16, 21);
      ctx.fillStyle = C.white;
      ctx.font = '900 25px ' + FONT;
      ctx.fillText(String(wave), 15, 47);

      /* 점수 */
      ctx.fillStyle = 'rgba(160,215,240,0.7)';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillText('SCORE', 84, 21);
      ctx.fillStyle = C.cyan2;
      ctx.font = '900 19px ' + FONT;
      ctx.fillText(fmt(score), 83, 44);

      /* 콤보 */
      if (combo > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,79,216,0.9)';
        ctx.font = '900 12px ' + FONT;
        ctx.fillText('COMBO ' + combo, 196, 26);
        ctx.fillStyle = 'rgba(255,212,92,0.95)';
        ctx.font = '900 10px ' + FONT;
        ctx.fillText('×' + (1 + Math.min(combo, 25) * 0.03).toFixed(2), 196, 42);
      }

      /* 레벨 · 진화 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(141,255,192,0.9)';
      ctx.font = '900 12px ' + FONT;
      ctx.fillText('LV ' + pet.level, 464, 24);
      ctx.fillStyle = 'rgba(200,235,255,0.72)';
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillText(EVO_NAMES[pet.stage], 464, 40);

      /* 펫 HP · XP */
      var hpPct = pet.hp / pet.maxHp;
      bar(16, 58, 270, 12, hpPct, hpPct > 0.35 ? '#8dffc0' : '#ff5470', hpPct > 0.35 ? '#4de8ff' : '#ff9a3c');
      ctx.textAlign = 'center';
      ctx.fillStyle = hpPct > 0.4 ? 'rgba(6,30,26,0.9)' : 'rgba(255,240,242,0.95)';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillText(Math.ceil(pet.hp) + ' / ' + Math.round(pet.maxHp), 150, 68);

      bar(16, 74, 270, 5, pet.xp / pet.xpNeed, '#a98bff', '#ff4fd8', 0.12);

      /* 에너지 */
      var eg = energy >= 100;
      bar(330, 58, 134, 12, energy / 100, eg ? '#ffd45c' : '#4de8ff', eg ? '#ff4fd8' : '#a98bff');
      ctx.textAlign = 'center';
      ctx.fillStyle = eg ? 'rgba(60,26,6,0.95)' : 'rgba(6,20,34,0.85)';
      ctx.font = '900 8.5px ' + FONT;
      ctx.fillText(eg ? 'READY!' : 'ENERGY ' + Math.floor(energy) + '%', 397, 68);

      /* 보스 표시 */
      if (rival.boss && !rival.dead) {
        ctx.textAlign = 'left';
        ctx.fillStyle = C.orange;
        ctx.font = '900 9.5px ' + FONT;
        ctx.fillText('\uD83D\uDC51 BOSS', 330, 88);
      } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(140,180,215,0.55)';
        ctx.font = '700 9px ' + FONT;
        ctx.fillText('BEST ' + fmt(Math.max(bestScore, (typeof A.getBest === 'function' ? (A.getBest() || 0) : 0))), 330, 88);
      }
    }

    function drawRivalBar() {
      if (rival.dead) { return; }
      var w = 230;
      var x = RIVAL.x - w / 2;
      var y = 466;
      var pct = rival.hp / rival.maxHp;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,210,235,0.82)';
      ctx.font = '800 10px ' + FONT;
      ctx.fillText(rival.kind.name + (rival.boss ? ' \uD83D\uDC51' : ''), x, y - 7);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,220,240,0.65)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText(Math.ceil(rival.hp) + ' / ' + rival.maxHp, x + w, y - 7);
      bar(x, y, w, 9, pct, rival.boss ? '#ff9a3c' : '#ff4fd8', rival.boss ? '#ffd45c' : '#ff8ae0');
      ctx.restore();
    }

    function skillReady() { return energy >= 100 && phase === 'battle'; }

    function drawButton(b, opts) {
      opts = opts || {};
      var press = pressT[opts.key] || 0;
      var dis = !!opts.disabled;
      var scl = 1 - press * 0.06;
      var cx = b.x + b.w / 2;
      var cy = b.y + b.h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scl, scl);
      ctx.translate(-cx, -cy);

      var g = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      if (dis) {
        g.addColorStop(0, 'rgba(40,46,72,0.85)');
        g.addColorStop(1, 'rgba(24,28,46,0.85)');
      } else {
        g.addColorStop(0, opts.hot ? 'rgba(255,212,92,0.95)' : 'rgba(32,52,88,0.95)');
        g.addColorStop(1, opts.hot ? 'rgba(255,154,60,0.95)' : 'rgba(18,26,52,0.95)');
      }
      ctx.fillStyle = g;
      roundRect(ctx, b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      ctx.strokeStyle = dis ? 'rgba(120,140,180,0.28)' : (opts.hot ? 'rgba(255,255,220,0.95)' : b.color);
      ctx.lineWidth = opts.hot ? 2.2 : 1.4;
      ctx.stroke();

      if (opts.hot) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35 + Math.sin(tGlobal * 6) * 0.15;
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 5;
        roundRect(ctx, b.x, b.y, b.w, b.h, 14);
        ctx.stroke();
        ctx.restore();
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = dis ? 'rgba(170,185,210,0.55)' : (opts.hot ? '#2a1206' : '#eef9ff');
      ctx.font = '800 15px ' + FONT;
      ctx.fillText(b.ico + ' ' + b.label, cx, cy - 4);
      ctx.font = '700 9.5px ' + FONT;
      ctx.fillStyle = dis ? 'rgba(150,165,195,0.45)' : (opts.hot ? 'rgba(60,26,6,0.8)' : 'rgba(190,215,240,0.7)');
      ctx.fillText(opts.sub || '', cx, cy + 15);

      /* 쿨다운 오버레이 */
      if (opts.cd && opts.cd > 0) {
        var p = clamp(opts.cd / (opts.cdMax || 1), 0, 1);
        ctx.fillStyle = 'rgba(3,6,14,0.62)';
        roundRect(ctx, b.x, b.y + b.h * (1 - p), b.w, b.h * p, 12);
        ctx.fill();
        ctx.fillStyle = 'rgba(230,245,255,0.9)';
        ctx.font = '900 16px ' + FONT;
        ctx.fillText(opts.cd.toFixed(1), cx, cy + 4);
      }
      ctx.restore();
    }

    function drawPanel() {
      /* 배경 */
      var g = ctx.createLinearGradient(0, 640, 0, VH);
      g.addColorStop(0, 'rgba(6,9,22,0.55)');
      g.addColorStop(1, 'rgba(4,6,16,0.98)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 640, VW, VH - 640);

      /* 에너지 바 */
      var eg = energy >= 100;
      bar(16, 650, 448, 8, energy / 100, eg ? '#ffd45c' : '#4de8ff', eg ? '#ff4fd8' : '#8dffc0', 0.12);

      var ready = skillReady();
      drawButton(BTN.breath, {
        key: 'breath', disabled: !ready, hot: ready,
        sub: ready ? 'READY' : '에너지 100%'
      });
      drawButton(BTN.shield, {
        key: 'shield', disabled: !ready, hot: ready,
        sub: ready ? 'READY' : '에너지 100%'
      });
      drawButton(BTN.meteor, {
        key: 'meteor', disabled: !ready, hot: ready,
        sub: ready ? 'READY' : '에너지 100%'
      });

      drawButton(BTN.feed, {
        key: 'feed', cd: feedCd, cdMax: FEED_CD,
        sub: feedCd > 0 ? '' : 'HP +8% · XP +14',
        hot: false, disabled: feedCd > 0 || phase === 'over'
      });
      drawButton(BTN.train, {
        key: 'train', cd: trainCd, cdMax: TRAIN_CD,
        sub: trainCd > 0 ? '' : 'ATK +1 · XP +9',
        hot: false, disabled: trainCd > 0 || phase === 'over'
      });
    }

    /* ---------------- 4-18. draw ---------------- */
    function draw() {
      var sx = 0;
      var sy = 0;
      if (shakeT > 0) {
        var k = shakeT / 0.25;
        sx = (Math.random() * 2 - 1) * shakeMag * k * k;
        sy = (Math.random() * 2 - 1) * shakeMag * k * k;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#05060f';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      ctx.save();
      ctx.translate(sx, sy);

      if (backdrop) { ctx.drawImage(backdrop, 0, 0); }

      /* 부유 입자 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 18; i++) {
        var px = (i * 97 + 31 + Math.sin(tGlobal * 0.6 + i) * 18) % VW;
        var py = 220 + ((i * 53) % 360) + Math.sin(tGlobal * 1.1 + i * 0.8) * 8;
        ctx.globalAlpha = 0.16 + Math.abs(Math.sin(tGlobal * 1.4 + i)) * 0.3;
        ctx.fillStyle = i % 3 === 0 ? C.pink : (i % 3 === 1 ? C.cyan : C.lime);
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      drawRivalBar();
      drawRival();
      drawPet();
      drawBullets();
      drawBeam();
      drawMeteors();
      drawRings();
      drawParticles();
      drawTexts();
      drawBanner();
      drawHUD();
      drawPanel();

      /* 진화 오라 */
      if (pet.evolveT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var ea = pet.evolveT / 1.6;
        var rg = ctx.createRadialGradient(PET.x, PET.y - 70, 10, PET.x, PET.y - 70, 190);
        rg.addColorStop(0, 'rgba(141,255,192,' + (ea * 0.4).toFixed(3) + ')');
        rg.addColorStop(1, 'rgba(141,255,192,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      if (flashT > 0) {
        var fa = flashA * (flashT / 0.26);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(' + flashC + ',' + Math.max(0, fa).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      ctx.restore();
    }

    /* ---------------- 4-19. 루프 ---------------- */
    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) { dt = 0.06; }
      if (dt < 0) { dt = 0; }
      fpsAcc += dt;
      fpsFrames++;
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsAcc = 0;
        fpsFrames = 0;
      }
      if (!paused) { update(dt); }
      else { tGlobal += dt * 0.2; }
      draw();
    }

    /* ---------------- 4-20. 입력 ---------------- */
    function doFeed() {
      if (phase === 'over' || paused || !started) { return; }
      if (feedCd > 0) { return; }
      feedCd = FEED_CD;
      pressT.feed = 1;
      pet.hp = Math.min(pet.maxHp, pet.hp + pet.maxHp * 0.08);
      gainXp(14);
      energy = Math.min(100, energy + 3);
      addText(PET.x, PET.y - 130, '+HP', C.lime, 14, 0.7);
      burst(PET.x + 10, PET.y - 70, C.lime, 8, 180);
      SFX.feed();
    }

    function doTrain() {
      if (phase === 'over' || paused || !started) { return; }
      if (trainCd > 0) { return; }
      trainCd = TRAIN_CD;
      pressT.train = 1;
      pet.atk += 1;
      gainXp(9);
      energy = Math.min(100, energy + 3);
      addText(PET.x, PET.y - 130, 'ATK +1', C.gold, 14, 0.7);
      burst(PET.x + 10, PET.y - 70, C.gold, 8, 180);
      SFX.train();
    }

    function doTap(x, y) {
      if (phase === 'over' || paused || !started) { return; }
      if (tapCd > 0) { return; }
      if (y < 100 || y > 630) { return; }
      tapCd = TAP_CD;
      var s = petStats();
      var dmg = Math.max(1, Math.round(s.atk * TAP_DMG * rnd(0.9, 1.1)));
      energy = Math.min(100, energy + 3);
      addRing(x, y, C.cyan, 4, 40, 0.32, 2.5);
      burst(x, y, C.cyan, 6, 200);
      pet.attackAnim = 1;
      /* 터치 지점이 라이벌 근처면 직접 피해 */
      var near = Math.abs(x - RIVAL.x) < 100 && Math.abs(y - (RIVAL.y - 60)) < 120;
      if (near && phase === 'battle') { damageRival(dmg, false, 'tap'); }
      else { SFX.ui(); }
    }

    function onPointerDown(e) {
      if (e && e.button !== undefined && e.button > 0) { return; }
      if (paused) { return; }
      SFX.unlock();
      if (!started) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (inBtn(BTN.feed, p.x, p.y)) { doFeed(); }
      else if (inBtn(BTN.train, p.x, p.y)) { doTrain(); }
      else if (inBtn(BTN.breath, p.x, p.y)) { useSkill('breath'); }
      else if (inBtn(BTN.shield, p.x, p.y)) { useSkill('shield'); }
      else if (inBtn(BTN.meteor, p.x, p.y)) { useSkill('meteor'); }
      else if (p.y < 640) { doTap(p.x, p.y); }
      if (e && e.cancelable) { e.preventDefault(); }
    }

    function onKey(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) {
        return;
      }
      var k = e.key;
      if (e.code === 'Space' || k === ' ' || k === 'Enter') {
        if (paused) { return; }
        SFX.unlock();
        if (!started && !over) { startRun(); }
        else { doTap(RIVAL.x, RIVAL.y - 60); }
        if (e.cancelable) { e.preventDefault(); }
        return;
      }
      if (!started || over) { return; }
      if (k === 'a' || k === 'A' || e.code === 'KeyA') { doFeed(); }
      else if (k === 's' || k === 'S' || e.code === 'KeyS') { doTrain(); }
      else if (k === '1' || e.code === 'Digit1') { useSkill('breath'); }
      else if (k === '2' || e.code === 'Digit2') { useSkill('shield'); }
      else if (k === '3' || e.code === 'Digit3') { useSkill('meteor'); }
    }

    function onVisibility() {
      if (document.hidden && started && !over && !paused) {
        if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(true); }
        setPaused(true);
      }
    }

    /* ---------------- 4-21. 시작 · 일시정지 · 정리 ---------------- */
    function resetState() {
      pet.hp = 100; pet.maxHp = 100; pet.atk = 9; pet.level = 1;
      pet.xp = 0; pet.xpNeed = xpNeedFor(1); pet.stage = 0;
      pet.attackT = 1.0; pet.atkInterval = 1.05; pet.shieldT = 0; pet.buffT = 0;
      pet.hurtT = 0; pet.attackAnim = 0; pet.evolveT = 0;
      bullets.length = 0;
      shots.length = 0;
      meteors.length = 0;
      beam = null;
      particles.length = 0;
      rings.length = 0;
      texts.length = 0;
      banners.length = 0;
      energy = 0;
      combo = 0;
      maxCombo = 0;
      score = 0;
      bestScore = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;
      feedCd = 0;
      trainCd = 0;
      tapCd = 0;
      killCount = 0;
      evolutions = 0;
      critCount = 0;
      coinsEarned = 0;
      lastReported = -1;
      reportT = 0;
      shakeT = 0;
      flashT = 0;
      wave = 0;
      over = false;
      paused = false;
      phase = 'ready';
    }

    function startRun() {
      resetState();
      started = true;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
      spawnWave(1);
    }

    function setPaused(v) {
      v = !!v;
      if (paused === v) { return; }
      paused = v;
      pauseVeil.hidden = !v;
      if (!v) { lastTs = 0; }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', v ? 'true' : 'false'); }
      } catch (e) { }
    }

    function restart() {
      pauseVeil.hidden = true;
      paused = false;
      started = false;
      startRun();
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      try {
        if (styleEl && styleEl.parentNode) { styleEl.parentNode.removeChild(styleEl); }
      } catch (e) { }
      try {
        if (host && host.parentNode) { host.parentNode.removeChild(host); }
      } catch (e) { }
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      backdrop = null;
      bullets = []; shots = []; meteors = []; particles = []; rings = []; texts = []; banners = [];
    }

    /* ---------------- 4-22. 이벤트 · 시작 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      setPaused(false);
    });
    pauseRestartBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      restart();
    });
    pauseQuitBtn.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); } else if (typeof A.exit === 'function') { A.exit(); }
    });
    overRetry.addEventListener('click', function () { SFX.ui(); restart(); });
    overQuit.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); } else if (typeof A.exit === 'function') { A.exit(); }
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    resize();
    backdrop = buildBackdrop();
    startVeil.hidden = false;
    pauseVeil.hidden = true;
    overVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 4-23. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: restart,
      resize: resize,
      __qa: function () {
        return {
          started: started, paused: paused, over: over, phase: phase,
          score: score, best: (typeof A.getBest === 'function') ? (A.getBest() || 0) : bestScore,
          wave: wave, hp: Math.round(pet.hp), maxHp: Math.round(pet.maxHp),
          atk: Math.round(pet.atk * 10) / 10, level: pet.level, stage: pet.stage,
          xp: Math.round(pet.xp), energy: Math.round(energy),
          combo: combo, maxCombo: maxCombo, rivalHp: Math.round(rival.hp), rivalMax: Math.round(rival.maxHp),
          boss: rival.boss, evolutions: evolutions, kills: killCount, crits: critCount,
          fps: Math.round(fpsAvg), banners: banners.length
        };
      },
      __qaStart: startRun,
      __qaFeed: doFeed,
      __qaTrain: doTrain,
      __qaSkill: useSkill,
      __qaEnergy: function (v) { energy = clamp(Number(v) || 0, 0, 100); return energy; },
      __qaDamage: function (v) { damageRival(Number(v) || 10, false, 'qa'); return rival.hp; },
      __qaKill: function () { rival.hp = 1; damageRival(5, false, 'qa'); return phase; },
      __qaWave: function (n) { spawnWave(Math.max(1, Number(n) || 1)); return wave; },
      __qaOver: function () { pet.hp = 0.4; hurtPet(99); return over; },
      __qaXp: function (n) { gainXp(Number(n) || 100); return pet.level; },
      __qaTap: function (x, y) { doTap(x === undefined ? RIVAL.x : x, y === undefined ? RIVAL.y - 60 : y); },
      __qaForceEvolve: function () { gainXp(100000); return { level: pet.level, stage: pet.stage }; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 5. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-pet-arena',
    name: '네온 펫 아레나: 진화 배틀',
    icon: '\uD83D\uDC3E',
    genre: '방치/타이쿤',
    desc: '먹이와 훈련으로 펫을 키워 알 → 베이비 → 네온 비스트 → 사이버 드래곤으로 진화시키는 오토 배틀. 펫이 자동으로 네온 볼트를 쏘고, 아레나 탭으로 추가타. 에너지 100%면 ⚡ 네온 브레스 · 🛡️ 실드 · 💥 메테오 3종 궁극기. 웨이브마다 강해지는 라이벌과 5웨이브 보스를 콤보·크리티컬로 격파하세요.',
    accents: ['#8dffc0', '#4de8ff'],
    keywords: '펫 육성 진화 배틀 방치 오토 아레나 궁극기 브레스 실드 메테오 드래곤 키우기 pet evolution idle auto battle arena ultimate dragon grow',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
