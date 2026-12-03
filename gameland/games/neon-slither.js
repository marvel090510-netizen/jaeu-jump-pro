/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON SLITHER WARS — CROWN BATTLE  (id: neon-slither)
 * ----------------------------------------------------------------------------
 *  v5.9 신작 1호 (97번째 · v6.0에서 NEW 해제). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 360도 자유 조향 네온 뱀 서바이벌 아레나.
 *    · 화면 드래그(손가락 방향으로 부드럽게 선회) + 하단 가상 조이스틱 +
 *      좌우 화살표/A·D 키 회전.
 *    · ⚡ BOOST : 몸길이 일부를 태워 고속 질주 — 6대의 스마트 AI 뱀 앞을
 *      가로막아 자기 몸통·벽에 부딪히게 만들면 격파.
 *    · 격파한 AI 뱀은 화려한 대량 네온 오브로 변한다(고득점 먹이).
 *    · 주기적으로 등장하는 👑 왕관 오브 → 👑 KING FEVER 6초
 *      (자석 흡수 반경 2.5배 + 점수 2배 + 적 몸통 정면 충돌 무적)
 *    · 하트 3개 — 벽·적 몸통 충돌 시 1개 차감 후 2초 무적으로 리스폰,
 *      0이면 게임 오버.
 *    · AI 뱀은 오브 사냥 · 플레이어 진로 차단 · 왕관 경쟁을 스스로 판단한다.
 *
 *  연출
 *    · 네온 아레나 링 · 발광 그리드 · 별가루 · 몸통 글로우 트레일 ·
 *      흡수 파티클 · 격파 폭발 링/스파크 · 화면 흔들림 · 피버 골드 비네트 ·
 *      실시간 순위 HUD
 *    · WebAudio — 오브 흡수 핑음(음계 상승) · 부스트 웅 · 격파 폭발 ·
 *      피버 팡파르 · 하트 손실 경고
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

  var HUD_H = 104;
  var CX = 240;                       /* 아레나 중심 */
  var CY = 448;
  var ARENA_R = 210;                  /* 아레나 반경 */
  var WALL_R = ARENA_R - 7;

  var SEG = 4.6;                      /* 몸통 마디 간격(px) */
  var PATH_STEP = 2.4;                /* 경로 기록 간격(px) */
  var HEAD_R = 8.2;
  var BODY_R = 5.4;
  var BASE_LEN = 17;                  /* 시작 몸길이(마디) */
  var MAX_LEN = 78;
  var AI_COUNT = 6;
  var FEVER_TIME = 6;
  var ORB_TARGET = 34;
  var CROWN_EVERY = 13;
  var CROWN_TTL = 11;
  var BOOST_DRAIN = 9.5;              /* 초당 소모 마디 */
  var BOOST_METER_MAX = 1;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#04060f', bg1: '#080e20', bg2: '#0b0820',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff5468', ink: '#eef7ff', dim: '#5d6d92',
    steel: '#7d8cb2', white: '#ffffff'
  };

  var AI_PALETTE = [
    { color: '#ff56d1', name: 'MAGENTA' },
    { color: '#5affc8', name: 'MINT' },
    { color: '#c9a7ff', name: 'VIOLET' },
    { color: '#ffd166', name: 'AMBER' },
    { color: '#ff7a45', name: 'EMBER' },
    { color: '#7d9bff', name: 'COBALT' }
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function angDiff(a, b) {
    var d = (a - b) % TAU;
    if (d > Math.PI) { d -= TAU; }
    if (d < -Math.PI) { d += TAU; }
    return d;
  }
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

  function lighten(hex, t) {
    var h = String(hex || '#3ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(lerp(r, 255, t)); g = Math.round(lerp(g, 255, t)); b = Math.round(lerp(b, 255, t));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* 발광 스프라이트 캐시 — 매 프레임 radial gradient 생성 비용 제거(60fps) */
  var GLOW_CACHE = {};
  function glowSprite(col) {
    var key = col || '#3ee7ff';
    var cv = GLOW_CACHE[key];
    if (cv) { return cv; }
    cv = document.createElement('canvas');
    cv.width = 64; cv.height = 64;
    var g = cv.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, hexA(key, 0.95));
    gr.addColorStop(0.35, hexA(key, 0.32));
    gr.addColorStop(0.7, hexA(key, 0.1));
    gr.addColorStop(1, hexA(key, 0));
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    GLOW_CACHE[key] = cv;
    return cv;
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 흡수 핑 · 부스트 · 격파 폭발 · 피버 · 경고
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
          master.gain.value = 0.32;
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
      var peak = o.gain == null ? 0.11 : o.gain;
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
      f.frequency.setValueAtTime(freq || 1400, t0);
      f.Q.value = 1.1;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.1), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51];
    var step = 0;

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      orb: function (bright) {
        var i = clamp(step++ % 8, 0, 7);
        var f = SCALE[i + 1];
        tone({ freq: bright ? f * 2 : f, dur: 0.055, type: 'triangle', gain: bright ? 0.08 : 0.055 });
      },
      crownPing: function () {
        [1046.5, 1318.5, 1567.98].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'sine', gain: 0.07, delay: i * 0.06 });
        });
      },
      boostStart: function () { tone({ freq: 180, to: 520, dur: 0.22, type: 'sawtooth', gain: 0.06 }); },
      boostLoop: function () { noise(0.08, 0.035, 900, 0, 'highpass'); },
      kill: function (big) {
        noise(0.3, big ? 0.16 : 0.11, 2600);
        tone({ freq: 190, to: 70, dur: 0.22, type: 'sawtooth', gain: 0.1 });
        [659, 880, 1174].forEach(function (f, i) {
          tone({ freq: f, dur: 0.11, type: 'triangle', gain: 0.06, delay: 0.05 + i * 0.05 });
        });
      },
      hurt: function () {
        tone({ freq: 320, to: 90, dur: 0.28, type: 'square', gain: 0.12 });
        noise(0.22, 0.12, 700);
      },
      fever: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'sawtooth', gain: 0.07, delay: i * 0.06 });
        });
        noise(0.35, 0.06, 3200, 0.1, 'highpass');
      },
      rankUp: function () {
        tone({ freq: 880, dur: 0.09, type: 'square', gain: 0.06 });
        tone({ freq: 1174, dur: 0.12, type: 'square', gain: 0.06, delay: 0.07 });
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
   * 2. 배경 (별 · 그리드 · 아레나 글로우)
   * ========================================================================== */
  function buildBackdrop() {
    var cv = document.createElement('canvas');
    cv.width = VW; cv.height = VH;
    var g = cv.getContext('2d');
    var grd = g.createRadialGradient(CX, CY, 40, CX, CY, 520);
    grd.addColorStop(0, '#0d1630');
    grd.addColorStop(0.45, '#080c1c');
    grd.addColorStop(1, '#03040a');
    g.fillStyle = grd;
    g.fillRect(0, 0, VW, VH);

    /* 네온 그리드(아레나 안쪽) */
    g.save();
    g.beginPath();
    g.arc(CX, CY, ARENA_R, 0, TAU);
    g.clip();
    g.strokeStyle = 'rgba(62,231,255,0.055)';
    g.lineWidth = 1;
    for (var x = CX - ARENA_R; x <= CX + ARENA_R; x += 32) {
      g.beginPath(); g.moveTo(x, CY - ARENA_R); g.lineTo(x, CY + ARENA_R); g.stroke();
    }
    for (var y = CY - ARENA_R; y <= CY + ARENA_R; y += 32) {
      g.beginPath(); g.moveTo(CX - ARENA_R, y); g.lineTo(CX + ARENA_R, y); g.stroke();
    }
    /* 방사형 링 */
    g.strokeStyle = 'rgba(201,167,255,0.045)';
    for (var r = 40; r < ARENA_R; r += 40) {
      g.beginPath(); g.arc(CX, CY, r, 0, TAU); g.stroke();
    }
    g.restore();

    /* 아레나 테두리 글로우 */
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (var k = 0; k < 3; k++) {
      g.beginPath();
      g.arc(CX, CY, ARENA_R - k * 0.5, 0, TAU);
      g.strokeStyle = k === 0 ? 'rgba(62,231,255,0.5)' : (k === 1 ? 'rgba(255,86,209,0.16)' : 'rgba(62,231,255,0.08)');
      g.lineWidth = k === 0 ? 2.4 : 8;
      g.stroke();
    }
    g.restore();

    /* 별가루 */
    g.save();
    for (var i = 0; i < 110; i++) {
      var sx = rand(0, VW), sy = rand(0, VH), sr = rand(0.4, 1.5);
      var a = rand(0.08, 0.5);
      g.fillStyle = 'rgba(' + (i % 5 === 0 ? '255,209,102' : '198,235,255') + ',' + a.toFixed(2) + ')';
      g.beginPath(); g.arc(sx, sy, sr, 0, TAU); g.fill();
    }
    g.restore();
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
      '.nsw-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#03050c;font-family:', FONT, ';}',
      '.nsw-host [hidden]{display:none !important;}',
      '.nsw-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nsw-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;background:radial-gradient(120% 90% at 50% 0%,rgba(62,231,255,0.16),rgba(4,6,14,0.94) 55%,rgba(4,6,14,0.985));}',
      '.nsw-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(14,20,44,0.97),rgba(6,8,20,0.99));',
      'border:1.5px solid rgba(62,231,255,0.38);box-shadow:0 0 38px rgba(62,231,255,0.14),0 0 76px rgba(255,86,209,0.12);}',
      '.nsw-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(62,231,255,0.85));}',
      '.nsw-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nsw-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#9fd7ff;opacity:0.9;}',
      '.nsw-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#cfe6f5;}',
      '.nsw-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#aec6db;}',
      '.nsw-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.nsw-rules b{color:#ffd166;font-weight:700;flex:0 0 46px;}',
      '.nsw-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff 58%,#ff56d1);box-shadow:0 6px 24px rgba(62,231,255,0.26);}',
      '.nsw-btn:active{transform:scale(0.965);}',
      '.nsw-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(62,231,255,0.34);',
      'background:rgba(62,231,255,0.08);color:#cdf4ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nsw-btn2:active{transform:scale(0.97);}',
      '.nsw-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#7f9fb3;}',
      '.nsw-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nsw-stat{padding:9px 6px;border-radius:12px;background:rgba(62,231,255,0.07);border:1px solid rgba(62,231,255,0.2);}',
      '.nsw-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#8fc7e0;}',
      '.nsw-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.nsw-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#d8f8ff;}',
      '.nsw-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nsw-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(62,231,255,0.44);}',
      '.nsw-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nsw-veil{padding:6px;}',
      '.nsw-card{padding:10px 13px 8px;border-radius:16px;}',
      '.nsw-ico{font-size:25px;}',
      '.nsw-title{font-size:18px;}',
      '.nsw-sub{font-size:8px;letter-spacing:1.4px;}',
      '.nsw-desc{display:none;}',
      '.nsw-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.nsw-rules li{margin-bottom:0;}',
      '.nsw-rules b{flex:0 0 40px;}',
      '.nsw-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nsw-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nsw-note{display:none;}',
      '.nsw-stats{gap:5px;margin-top:8px;}',
      '.nsw-stat{padding:5px 4px;}',
      '.nsw-stat span{font-size:8.5px;}',
      '.nsw-stat strong{font-size:15px;}',
      '.nsw-over-title{font-size:17px;}',
      '.nsw-scoreline{margin-top:4px;font-size:19px;}',
      '.nsw-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nsw-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nsw-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nsw-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nsw-veil');
    var startCard = el('div', 'nsw-card');
    startCard.appendChild(el('div', 'nsw-ico', '\uD83D\uDC0D'));
    startCard.appendChild(el('div', 'nsw-title', '네온 슬리더 워즈'));
    startCard.appendChild(el('div', 'nsw-sub', 'CROWN BATTLE · 360° ARENA'));
    startCard.appendChild(el('div', 'nsw-desc',
      '360도 자유 조향 네온 뱀으로 아레나를 지배하세요. 6대의 스마트 AI 뱀을 ' +
      '내 몸통 앞에 가로막아 격파하면 화려한 네온 오브가 쏟아집니다.'));
    var rules = el('ul', 'nsw-rules');
    [
      ['조향', '드래그 · 조이스틱 · ←→/A·D'],
      ['부스트', '⚡ 길이 소모 고속 질주'],
      ['격파', 'AI를 내 몸통·벽에 충돌시켜'],
      ['왕관', '👑 흡수 → KING FEVER 6초'],
      ['하트', '3개 · 충돌 시 2초 무적']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nsw-btn', '\uD83D\uDC0D 크라운 배틀 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nsw-note', 'AI 6대 · 왕관 15초마다 · 점수 2배 피버'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nsw-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nsw-card');
    pauseCard.appendChild(el('div', 'nsw-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nsw-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nsw-desc', '아레나가 잠시 멈췄습니다. 준비되면 다시 질주하세요.'));
    var resumeBtn = el('button', 'nsw-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nsw-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nsw-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nsw-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nsw-card gm-result-card');
    overCard.appendChild(el('div', 'nsw-ico', '\uD83D\uDC0D'));
    var overTitle = el('div', 'nsw-over-title hot', 'GAME OVER');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nsw-sub', 'NEON SLITHER WARS · CROWN BATTLE'));
    var overScoreLine = el('div', 'nsw-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nsw-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['길이', 'len'], ['격파', 'kills']].forEach(function (d) {
      var st = el('div', 'nsw-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nsw-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nsw-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nsw-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';                 /* ready | play | over */

    var player = null;
    var snakes = [];                     /* [player, ai...] */
    var orbs = [];
    var crowns = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var stars = [];

    var score = 0;
    var bestScore = 0;
    var hearts = 3;
    var kills = 0;
    var feverT = 0;
    var crownTimer = CROWN_EVERY;
    var invuln = 0;
    var tGlobal = 0;
    var lastTs = 0;
    var fpsAvg = 60, fpsFrames = 0, fpsAcc = 0;
    var lastReported = -1, reportT = 0;
    var respawnFx = 0;

    var shakeT = 0, shakeDur = 0.3, shakeMag = 0;
    var flashT = 0, flashDur = 0.4, flashA = 0, flashCol = '62,231,255';
    var backdrop = null;

    var ui = {
      boost: { x: 392, y: 766, r: 44 },
      pad: { x: 84, y: 766, r: 50 }
    };

    /* 4분할 동시 대전에서는 연출을 가볍게(각 슬롯 60fps 유지) */
    var LOW = (Number(A.multiPlayers) || 1) >= 3;
    var PART_CAP = LOW ? 130 : 420;
    var AI_N = LOW ? 4 : AI_COUNT;
    var ORB_N = LOW ? 22 : ORB_TARGET;

    /* 입력 */
    var pointer = { active: false, id: null, x: 0, y: 0, mode: null };
    var boostHeld = false;
    var keyLeft = false, keyRight = false, keyBoost = false;
    var padVec = { x: 0, y: 0, mag: 0, active: false, id: null };
    var steerTarget = null;

    /* ---------------- 3-6. 헬퍼 ---------------- */
    function toVirtual(cx, cy) {
      var r = canvas.getBoundingClientRect();
      var x = (cx - r.left) / Math.max(1, r.width) * VW;
      var y = (cy - r.top) / Math.max(1, r.height) * VH;
      return { x: x, y: y };
    }

    function addText(x, y, str, color, size, ttl) {
      texts.push({ x: x, y: y, vy: -34, str: str, color: color || C.ink, size: size || 15, t: ttl || 0.85, ttl: ttl || 0.85 });
    }
    function addRing(x, y, r0, r1, color, ttl, w) {
      rings.push({ x: x, y: y, r0: r0, r1: r1, color: color, t: 0, ttl: ttl || 0.5, w: w || 3 });
    }
    function burst(x, y, n, colors, speed, ttl, size) {
      var cnt = LOW ? Math.max(2, Math.round(n * 0.5)) : n;
      for (var i = 0; i < cnt; i++) {
        var a = rand(0, TAU), sp = rand(speed * 0.35, speed);
        if (parts.length >= PART_CAP) { parts.shift(); }
        parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          t: 0, ttl: rand((ttl || 0.5) * 0.6, (ttl || 0.5) * 1.25),
          size: rand((size || 3) * 0.6, (size || 3) * 1.5),
          color: colors[randi(0, colors.length - 1)],
          grav: 0, drag: 0.92
        });
      }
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
      flashCol = col || '62,231,255';
      flashDur = dur || 0.35;
      flashT = flashDur;
    }

    /* ---------------- 3-7. 뱀 생성 · 몸통 계산 ---------------- */
    function makeSnake(o) {
      return {
        ai: !!o.ai,
        x: o.x, y: o.y,
        angle: o.angle || 0,
        target: o.angle || 0,
        speed: o.speed || 118,
        baseSpeed: o.speed || 118,
        boosting: false,
        boostMeter: 1,
        boostTick: 0,
        bodyLen: o.bodyLen || BASE_LEN,
        path: [{ x: o.x, y: o.y }],
        color: o.color || C.cyan,
        name: o.name || 'YOU',
        alive: true,
        respawnT: 0,
        invuln: 0,
        aiT: rand(0, 0.15),
        straightT: 0,
        turnAcc: 0,
        turnWin: 0,
        aggressive: rand(0.2, 0.75),
        wob: rand(0, TAU),
        kills: 0,
        eaten: 0,
        grace: 0,
        glow: o.glow || 1
      };
    }

    function bodyPoints(s, out) {
      var arr = out || [];
      arr.length = 0;
      var need = Math.max(1, Math.round(s.bodyLen));
      var step = SEG;
      var acc = 0;
      var path = s.path;
      var prev = { x: s.x, y: s.y };
      arr.push({ x: s.x, y: s.y });
      for (var i = 0; i < path.length && arr.length < need; i++) {
        var p = path[i];
        var d = dist(prev.x, prev.y, p.x, p.y);
        if (d < 0.001) { continue; }
        while (acc + d >= step && arr.length < need) {
          var r = (step - acc) / d;
          arr.push({ x: lerp(prev.x, p.x, r), y: lerp(prev.y, p.y, r) });
          prev = { x: lerp(prev.x, p.x, r), y: lerp(prev.y, p.y, r) };
          d = dist(prev.x, prev.y, p.x, p.y);
          acc = 0;
        }
        acc += d;
        prev = { x: p.x, y: p.y };
      }
      return arr;
    }

    function recordPath(s) {
      var p0 = s.path[0];
      if (!p0 || dist(p0.x, p0.y, s.x, s.y) >= PATH_STEP) {
        s.path.unshift({ x: s.x, y: s.y });
        var cap = Math.round(MAX_LEN * SEG / PATH_STEP) + 40;
        if (s.path.length > cap) { s.path.length = cap; }
      }
    }

    /* ---------------- 3-8. 공간 해시 (몸통 충돌 · AI 회피) ---------------- */
    var GRID = 26;
    var gridMap = {};
    function gridKey(ix, iy) { return ix * 1000 + iy; }
    function buildGrid() {
      gridMap = {};
      for (var i = 0; i < snakes.length; i++) {
        var s = snakes[i];
        if (!s.alive) { continue; }
        var pts = bodyPoints(s, s._pts || (s._pts = []));
        s._pts = pts;
        for (var k = 2; k < pts.length; k += 1) {
          var ix = Math.floor(pts[k].x / GRID), iy = Math.floor(pts[k].y / GRID);
          var key = gridKey(ix, iy);
          var cell = gridMap[key];
          if (!cell) { cell = gridMap[key] = []; }
          cell.push({ x: pts[k].x, y: pts[k].y, owner: i, idx: k });
          if (cell.length > 40) { break; }
        }
      }
    }
    function queryNear(x, y, r, out) {
      out.length = 0;
      var x0 = Math.floor((x - r) / GRID), x1 = Math.floor((x + r) / GRID);
      var y0 = Math.floor((y - r) / GRID), y1 = Math.floor((y + r) / GRID);
      for (var ix = x0; ix <= x1; ix++) {
        for (var iy = y0; iy <= y1; iy++) {
          var cell = gridMap[gridKey(ix, iy)];
          if (!cell) { continue; }
          for (var i = 0; i < cell.length; i++) { out.push(cell[i]); }
        }
      }
      return out;
    }

    /* ---------------- 3-9. 아레나 · 오브 ---------------- */
    function randPointInArena(margin) {
      var m = margin == null ? 26 : margin;
      for (var i = 0; i < 40; i++) {
        var a = rand(0, TAU), r = Math.sqrt(Math.random()) * (WALL_R - m);
        var x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r;
        if (dist(x, y, player ? player.x : CX, player ? player.y : CY) < 42 && i < 24) { continue; }
        return { x: x, y: y };
      }
      var a2 = rand(0, TAU);
      return { x: CX + Math.cos(a2) * 60, y: CY + Math.sin(a2) * 60 };
    }

    function spawnOrb(x, y, value, color) {
      orbs.push({
        x: x, y: y,
        vx: 0, vy: 0,
        r: value > 20 ? 5.4 : 4.2,
        value: value || 10,
        color: color || (Math.random() < 0.5 ? C.cyan : C.green),
        phase: rand(0, TAU),
        born: 0,
        big: value > 20
      });
    }

    function refillOrbs() {
      var guard = 0;
      while (orbs.length < ORB_N && guard++ < 40) {
        var p = randPointInArena(34);
        spawnOrb(p.x, p.y, 10, Math.random() < 0.5 ? C.cyan : C.green);
      }
    }

    function spawnCrown() {
      var p = randPointInArena(46);
      crowns.push({ x: p.x, y: p.y, t: 0, ttl: CROWN_TTL, phase: rand(0, TAU) });
      addRing(p.x, p.y, 6, 52, C.gold, 0.8, 2.4);
      addText(p.x, p.y - 36, '👑 왕관 등장!', C.gold, 14, 1.5);
      SFX.crownPing();
    }

    /* ---------------- 3-10. 파티클 ---------------- */
    function explodeSnake(s) {
      var pts = s._pts && s._pts.length ? s._pts : bodyPoints(s, []);
      var every = Math.max(1, Math.floor(pts.length / (LOW ? 14 : 22)));
      for (var i = 0; i < pts.length; i += every) {
        var p = pts[i];
        spawnOrb(p.x + rand(-7, 7), p.y + rand(-7, 7), 26, Math.random() < 0.5 ? s.color : C.gold);
        var lo = orbs[orbs.length - 1];
        if (lo) {
          var oa = rand(0, TAU), osp = rand(24, 78);
          lo.vx = Math.cos(oa) * osp;
          lo.vy = Math.sin(oa) * osp;
        }
        burst(p.x, p.y, 4, [s.color, C.white, C.gold], 210, 0.5, 3);
      }
      for (var j = 0; j < pts.length; j += (LOW ? 6 : 3)) {
        if (parts.length >= PART_CAP) { break; }
        parts.push({
          x: pts[j].x, y: pts[j].y, vx: rand(-60, 60), vy: rand(-60, 60),
          t: 0, ttl: rand(0.3, 0.7), size: rand(2, 4.4), color: s.color, grav: 40, drag: 0.94
        });
      }
      addRing(s.x, s.y, 10, 74, s.color, 0.6, 4);
      shake(7, 0.32);
    }

    /* 안전 스폰 — 다른 뱀 머리와 최대한 멀리 */
    function safeSpawn(minHeadDist) {
      var best = null, bestScore = -1;
      for (var i = 0; i < 34; i++) {
        var a = rand(0, TAU), r = Math.sqrt(Math.random()) * (WALL_R - 44);
        var x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r;
        var minD = 9999;
        for (var k = 0; k < snakes.length; k++) {
          var sn = snakes[k];
          if (!sn || !sn.alive) { continue; }
          minD = Math.min(minD, dist(x, y, sn.x, sn.y));
        }
        if (minD > bestScore) { bestScore = minD; best = { x: x, y: y }; }
        if (minD > (minHeadDist || 110)) { return { x: x, y: y }; }
      }
      return best || { x: CX, y: CY + 40 };
    }

    /* ---------------- 3-11. 게임 시작 · 리셋 ---------------- */
    function startRun() {
      score = 0;
      hearts = 3;
      kills = 0;
      feverT = 0;
      invuln = 0;
      crownTimer = CROWN_EVERY - 8;
      over = false;
      overVeil.hidden = true;
      startVeil.hidden = true;
      phase = 'play';
      started = true;
      orbs = [];
      crowns = [];
      parts = [];
      rings = [];
      texts = [];
      banners = [];
      respawnFx = 0;

      var ang0 = rand(-0.4, 0.4) - Math.PI / 2;
      player = makeSnake({
        x: CX, y: CY + 60, angle: ang0, speed: 122,
        color: C.cyan, name: 'YOU', bodyLen: BASE_LEN
      });
      player.isPlayer = true;
      player.grace = 1.8;
      snakes = [player];

      for (var i = 0; i < AI_N; i++) {
        var p = safeSpawn(120);
        var ai = makeSnake({
          ai: true, x: p.x, y: p.y, angle: rand(0, TAU),
          speed: rand(100, 112), color: AI_PALETTE[i].color, name: AI_PALETTE[i].name,
          bodyLen: rand(11, 15)
        });
        ai.grace = 2.2;
        snakes.push(ai);
      }

      refillOrbs();
      addBanner('ARENA OPEN', '360° · 6 AI · KING FEVER', C.cyan, 1.9);
      SFX.crownPing();
    }

    function respawnPlayer() {
      var p = safeSpawn(130);
      player.x = p.x; player.y = p.y;
      player.path = [{ x: p.x, y: p.y }];
      player.angle = rand(0, TAU);
      player.target = player.angle;
      player.invuln = 2;
      player.grace = 0.8;
      invuln = 2;
      player.boosting = false;
      respawnFx = 1;
      addRing(p.x, p.y, 8, 60, C.cyan, 0.7, 4);
      burst(p.x, p.y, 18, [C.cyan, C.white], 200, 0.6, 3);
    }

    function endRun() {
      if (over) { return; }
      over = true;
      phase = 'over';
      player.alive = false;
      SFX.over();
      explodeSnake(player);
      flash(0.55, '255,84,104', 0.5);
      shake(10, 0.5);
      reportScore(true);
      overTitle.textContent = score >= bestScore && score > 0 ? 'NEW RECORD!' : 'GAME OVER';
      overTitle.className = 'nsw-over-title' + (score >= bestScore && score > 0 ? ' hot' : '');
      var rank = playerRank();
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.len.textContent = String(Math.round(player.bodyLen));
      overRefs.kills.textContent = String(kills);
      overNote.textContent = '최종 순위 ' + rank + '위 · 생존 ' + tGlobal.toFixed(1) + '초 · '
        + (feverT > 0 ? '피버 중 종료' : 'KING FEVER ' + Math.round(feverUsed) + '회');
      overVeil.hidden = false;
    }

    var feverUsed = 0;

    /* ---------------- 3-12. 점수 · 순위 ---------------- */
    function addScore(n) {
      var mul = feverT > 0 ? 2 : 1;
      score += Math.round(n * mul);
      reportScore(false);
    }

    function aliveSnakes() {
      var out = [];
      for (var i = 0; i < snakes.length; i++) { if (snakes[i].alive) { out.push(snakes[i]); } }
      return out;
    }

    function playerRank() {
      var list = aliveSnakes();
      var rank = 1;
      for (var i = 0; i < list.length; i++) {
        if (list[i] !== player && list[i].bodyLen > player.bodyLen) { rank++; }
      }
      return rank;
    }

    /* ---------------- 3-13. 먹이 · 플레이어 이동 ---------------- */
    function eatOrbs(dt) {
      var magnet = feverT > 0 ? 70 : 26;
      for (var i = orbs.length - 1; i >= 0; i--) {
        var o = orbs[i];
        var d = dist(o.x, o.y, player.x, player.y);
        var pull = feverT > 0 ? 2.5 : 1;
        if (d < magnet * pull + 8) {
          var a = Math.atan2(player.y - o.y, player.x - o.x);
          var sp = lerp(40, 320, 1 - d / (magnet * pull + 8));
          o.vx = lerp(o.vx, Math.cos(a) * sp, 0.22);
          o.vy = lerp(o.vy, Math.sin(a) * sp, 0.22);
        } else {
          o.vx *= 0.94; o.vy *= 0.94;
        }
        o.x += o.vx * dt; o.y += o.vy * dt;
        d = dist(o.x, o.y, player.x, player.y);
        if (d < HEAD_R + o.r + 1.5) {
          /* 흡수 */
          addScore(o.value);
          player.bodyLen = Math.min(MAX_LEN, player.bodyLen + (o.big ? 0.85 : 0.34));
          player.eaten++;
          orbs.splice(i, 1);
          burst(o.x, o.y, feverT > 0 ? 8 : 5, [o.color, C.white], 130, 0.4, 2.6);
          addRing(o.x, o.y, 2, 16, o.color, 0.3, 1.6);
          if (o.big) { addText(o.x, o.y - 12, '+' + Math.round(o.value * (feverT > 0 ? 2 : 1)), C.gold, 13, 0.6); }
          SFX.orb(o.big);
        }
      }
      /* 왕관 */
      for (var j = crowns.length - 1; j >= 0; j--) {
        var c = crowns[j];
        c.t += dt;
        if (c.t > c.ttl) { crowns.splice(j, 1); continue; }
        var cd = dist(c.x, c.y, player.x, player.y);
        if (cd < 28) {
          crowns.splice(j, 1);
          startFever();
        } else if (feverT > 0 && cd < 120) {
          var ca = Math.atan2(player.y - c.y, player.x - c.x);
          c.x += Math.cos(ca) * 60 * dt;
          c.y += Math.sin(ca) * 60 * dt;
        }
      }
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverUsed++;
      addBanner('👑 KING FEVER!', '자석 2.5배 · 점수 2배 · 몸통 관통', C.gold, 1.8);
      flash(0.32, '255,209,102', 0.5);
      shake(6, 0.4);
      addRing(player.x, player.y, 12, 150, C.gold, 0.9, 4);
      burst(player.x, player.y, 34, [C.gold, C.white, C.cyan], 280, 0.9, 3.4);
      SFX.fever();
    }

    /* ---------------- 3-14. AI 두뇌 ---------------- */
    var probe = [];
    function clearance(s, angle) {
      /* 전방 3방향 레이를 밀어 위험도 측정 */
      var bestD = 999;
      for (var i = 0; i < 26; i++) {
        var d = 10 + i * 7;
        var x = s.x + Math.cos(angle) * d;
        var y = s.y + Math.sin(angle) * d;
        if (dist(x, y, CX, CY) > WALL_R - 6) { bestD = Math.min(bestD, d); break; }
        queryNear(x, y, 10, probe);
        var hit = false;
        for (var k = 0; k < probe.length; k++) {
          var pt = probe[k];
          if (pt.owner === snakes.indexOf(s) && pt.idx < 13) { continue; }
          if (dist(pt.x, pt.y, x, y) < BODY_R + 9) { hit = true; break; }
        }
        if (hit) { bestD = Math.min(bestD, d); break; }
      }
      return bestD;
    }

    function headAhead(s, angle) {
      var x = s.x + Math.cos(angle) * 26;
      var y = s.y + Math.sin(angle) * 26;
      var gap = 999;
      for (var i = 0; i < snakes.length; i++) {
        var o = snakes[i];
        if (o === s || !o.alive) { continue; }
        gap = Math.min(gap, dist(o.x, o.y, x, y));
      }
      return gap;
    }

    function aiThink(s, dt) {
      /* 코일 방지 — 급격히 계속 돌면 잠시 직진 */
      if (s.straightT > 0) {
        s.straightT -= dt;
        s.target = s.angle;
        return;
      }
      s.aiT -= dt;
      if (s.aiT > 0) { return; }
      s.aiT = rand(0.09, 0.16);

      var target = null, best = Infinity;
      var wantCrown = false;
      var crown = crowns[0];

      /* 1) 가까운 오브 */
      for (var i = 0; i < orbs.length; i++) {
        var o = orbs[i];
        var d = dist(o.x, o.y, s.x, s.y);
        if (d < best) { best = d; target = o; }
      }
      /* 2) 왕관 경쟁 — 가끔 */
      if (crown && (Math.random() < 0.35 || dist(crown.x, crown.y, s.x, s.y) < 130)) {
        target = crown; wantCrown = true;
      }
      /* 3) 플레이어 차단 — 공격적으로 */
      if (player && player.alive && Math.random() < s.aggressive * 0.35) {
        var pd = dist(player.x, player.y, s.x, s.y);
        if (pd < 195) {
          var intercept = Math.max(24, pd * 0.45);
          target = {
            x: player.x + Math.cos(player.angle) * intercept,
            y: player.y + Math.sin(player.angle) * intercept
          };
          wantCrown = true;
        }
      }

      var base = target ? Math.atan2(target.y - s.y, target.x - s.x) : s.angle;
      var bestAngle = s.angle, bestScore = -Infinity;
      var offsets = [0, 0.26, -0.26, 0.55, -0.55, 0.9, -0.9, 1.35, -1.35, 1.9, -1.9];
      for (var k = 0; k < offsets.length; k++) {
        var a = s.angle + offsets[k];
        var cl = clearance(s, a);
        var align = Math.cos(angDiff(base, a));
        var wallAhead = cl < 26 ? -260 : 0;
        var headGap = headAhead(s, a);
        var headPen = headGap < 58 ? -250 : 0;
        var scr = Math.min(cl, 130) * 1.6 + align * 62 + wallAhead + headPen - Math.abs(offsets[k]) * 16;
        if (scr > bestScore) { bestScore = scr; bestAngle = a; }
      }
      s.target = bestAngle;

      /* 부스트: 도망/사냥 순간 */
      var boostWant = false;
      if (wantCrown && best < 150 && s.bodyLen > 24 && Math.random() < 0.4) { boostWant = true; }
      if (player && dist(player.x, player.y, s.x, s.y) < 90 && player.bodyLen < s.bodyLen + 10 && Math.random() < 0.25) { boostWant = true; }
      s.wantBoost = boostWant;
    }

    /* ---------------- 3-15. 이동 · 충돌 ---------------- */
    var tmpPts = [];
    function collideOwner(x, y, r, self) {
      queryNear(x, y, r + BODY_R + 2, tmpPts);
      for (var i = 0; i < tmpPts.length; i++) {
        var pt = tmpPts[i];
        if (pt.owner === snakes.indexOf(self)) { continue; }
        if (dist(pt.x, pt.y, x, y) < r + BODY_R) { return pt.owner; }
      }
      return -1;
    }

    function moveSnake(s, dt, isPlayer) {
      var turnRate = isPlayer ? 3.5 : 2.3;
      var speed = s.baseSpeed + tGlobal * 0.55;
      if (s.boosting) { speed *= 1.72; }
      if (!isPlayer) {
        var diff = angDiff(s.target, s.angle);
        var step = clamp(diff, -turnRate * dt, turnRate * dt);
        s.angle += step;
        s.turnAcc = (s.turnAcc || 0) + Math.abs(step);
        s.turnWin = (s.turnWin || 0) + dt;
        if (s.turnWin > 1.1) {
          if (s.turnAcc > 3.4) { s.straightT = 0.85; }
          s.turnAcc = 0;
          s.turnWin = 0;
        }
      }
      s.x += Math.cos(s.angle) * speed * dt;
      s.y += Math.sin(s.angle) * speed * dt;
      recordPath(s);
    }

    function playerInput(dt) {
      /* 회전 입력 우선순위: 키 > 드래그 > 조이스틱 > 자동 */
      var turn = 0;
      if (keyLeft) { turn -= 1; }
      if (keyRight) { turn += 1; }
      if (turn !== 0) {
        player.angle += turn * 3.6 * dt;
        steerTarget = null;
      } else if (padVec.active && padVec.mag > 0.18) {
        steerTarget = Math.atan2(padVec.y, padVec.x);
      } else if (pointer.active) {
        var dx = pointer.x - player.x, dy = pointer.y - player.y;
        if (Math.sqrt(dx * dx + dy * dy) > 16) { steerTarget = Math.atan2(dy, dx); }
      }
      if (steerTarget != null) {
        var diff = angDiff(steerTarget, player.angle);
        var rate = 4.0;
        player.angle += clamp(diff, -rate * dt, rate * dt);
      }

      /* 부스트 */
      var wantBoost = boostHeld || keyBoost;
      if (wantBoost && player.bodyLen > 9) {
        if (!player.boosting) { SFX.boostStart(); }
        player.boosting = true;
        player.bodyLen -= BOOST_DRAIN * dt;
        player.boostMeter = clamp((player.bodyLen - 9) / (BASE_LEN - 2), 0, 1);
        if (Math.random() < dt * 9) { SFX.boostLoop(); }
        if (Math.random() < dt * 40) {
          parts.push({
            x: player.x - Math.cos(player.angle) * 8, y: player.y - Math.sin(player.angle) * 8,
            vx: -Math.cos(player.angle) * rand(30, 90) + rand(-30, 30),
            vy: -Math.sin(player.angle) * rand(30, 90) + rand(-30, 30),
            t: 0, ttl: rand(0.2, 0.45), size: rand(1.6, 3.4),
            color: Math.random() < 0.5 ? C.gold : C.cyan, grav: 0, drag: 0.9
          });
        }
        if (player.bodyLen <= 9) { player.bodyLen = 9; player.boosting = false; }
      } else {
        player.boosting = false;
        player.boostMeter = clamp((player.bodyLen - 9) / (BASE_LEN - 2), 0, 1);
      }
    }

    function collideAll() {
      /* 벽 */
      for (var i = 0; i < snakes.length; i++) {
        var s = snakes[i];
        if (!s.alive) { continue; }
        var d = dist(s.x, s.y, CX, CY);
        if (s.grace > 0) {
          /* 무적 스폰 중에는 죽지 않지만, 벽/몸통에 겹쳐 있으면 안쪽으로 밀고
             스폰 무적을 조금 연장해 갑자기 즉사하지 않게 한다. */
          if (d > WALL_R - 4) {
            var ga = Math.atan2(s.y - CY, s.x - CX);
            s.x = CX + Math.cos(ga) * (WALL_R - 6);
            s.y = CY + Math.sin(ga) * (WALL_R - 6);
            s.angle = ga + Math.PI;
          }
          if (collideOwner(s.x, s.y, HEAD_R, s) >= 0) {
            s.grace = Math.max(s.grace, 0.45);
          }
          continue;
        }
        if (d > WALL_R) {
          if (s === player) {
            if (feverT > 0) {
              /* 피버 중엔 튕겨 나온다 */
              var a = Math.atan2(s.y - CY, s.x - CX);
              s.x = CX + Math.cos(a) * (WALL_R - 2);
              s.y = CY + Math.sin(a) * (WALL_R - 2);
              s.angle = a + Math.PI;
              addRing(s.x, s.y, 4, 26, C.gold, 0.3, 2);
            } else if (player.invuln <= 0) {
              hitPlayer('wall');
            } else {
              var a2 = Math.atan2(s.y - CY, s.x - CX);
              s.x = CX + Math.cos(a2) * (WALL_R - 2);
              s.y = CY + Math.sin(a2) * (WALL_R - 2);
            }
          } else {
            killAI(s, -1);
          }
        }
      }

      /* 몸통 */
      if (player.alive && player.invuln <= 0 && feverT <= 0 && player.grace <= 0) {
        var owner = collideOwner(player.x, player.y, HEAD_R, player);
        if (owner >= 0) { hitPlayer('body'); }
      }
      for (var k = 1; k < snakes.length; k++) {
        var ai = snakes[k];
        if (!ai.alive || ai.grace > 0) { continue; }
        var ow = collideOwner(ai.x, ai.y, HEAD_R, ai);
        if (ow === 0) {
          /* 플레이어 몸통에 자폭 → 플레이어 격파 */
          killAI(ai, 0);
        } else if (ow > 0) {
          killAI(ai, -1);
        }
      }
    }

    function hitPlayer(cause) {
      if (player.invuln > 0 || over) { return; }
      hearts--;
      invuln = 2;
      player.invuln = 2;
      player.bodyLen = Math.max(10, player.bodyLen * 0.8);
      SFX.hurt();
      shake(8, 0.42);
      flash(0.45, '255,84,104', 0.42);
      addRing(player.x, player.y, 8, 96, C.red, 0.6, 4);
      burst(player.x, player.y, 26, [C.red, C.white], 240, 0.65, 3.2);
      addText(player.x, player.y - 26, cause === 'wall' ? '벽 충돌!' : '몸통 충돌!', C.red, 15, 1.0);
      if (hearts <= 0) {
        hearts = 0;
        endRun();
      } else {
        addBanner('♥ -1', '2초 무적 리스폰', C.red, 1.2);
        respawnPlayer();
      }
    }

    function killAI(s, killerIdx) {
      if (!s.alive) { return; }
      s.alive = false;
      s.respawnT = rand(2.8, 4.5);
      explodeSnake(s);
      var bonus = 0;
      if (killerIdx === 0) {
        killerIdx = 0;
        kills++;
        bonus = 160 + Math.round(s.bodyLen * 7);
        addScore(bonus);
        addText(s.x, s.y - 20, '+' + fmt(bonus * (feverT > 0 ? 2 : 1)), C.gold, 16, 1.0);
        addBanner('AI 격파!', s.name + ' +' + fmt(bonus), s.color, 1.1);
        SFX.kill(true);
      } else {
        SFX.kill(false);
      }
      refillOrbs();
    }

    /* ---------------- 3-16. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;

      if (player.invuln > 0) { player.invuln -= dt; if (player.invuln < 0) { player.invuln = 0; } }
      if (player.grace > 0) { player.grace = Math.max(0, player.grace - dt); }
      player.angle = angDiff(player.angle, 0);
      for (var gi = 1; gi < snakes.length; gi++) {
        if (snakes[gi].grace > 0) { snakes[gi].grace = Math.max(0, snakes[gi].grace - dt); }
        snakes[gi].angle = angDiff(snakes[gi].angle, 0);
      }
      if (invuln > 0) { invuln -= dt; }
      if (feverT > 0) {
        feverT -= dt;
        if (feverT <= 0) { feverT = 0; addText(player.x, player.y - 30, 'FEVER END', C.dim, 13, 0.8); }
        if (Math.random() < dt * 26) {
          var a = rand(0, TAU), r = rand(30, 90);
          parts.push({
            x: player.x + Math.cos(a) * r, y: player.y + Math.sin(a) * r,
            vx: Math.cos(a) * -40, vy: Math.sin(a) * -40,
            t: 0, ttl: 0.6, size: rand(1.4, 3), color: C.gold, grav: 0, drag: 0.94
          });
        }
      }
      if (respawnFx > 0) { respawnFx = Math.max(0, respawnFx - dt * 1.6); }

      /* 플레이어 */
      if (player.alive) {
        playerInput(dt);
        moveSnake(player, dt, true);
      }

      /* AI */
      for (var i = 1; i < snakes.length; i++) {
        var s = snakes[i];
        if (!s.alive) {
          s.respawnT -= dt;
          if (s.respawnT <= 0) {
            var p = safeSpawn(120);
            s.x = p.x; s.y = p.y;
            s.grace = 1.2;
            s.angle = rand(0, TAU); s.target = s.angle;
            s.bodyLen = rand(10, 14);
            s.path = [{ x: p.x, y: p.y }];
            s.alive = true;
            s.boosting = false;
            addRing(p.x, p.y, 6, 44, s.color, 0.5, 2.4);
            burst(p.x, p.y, 10, [s.color], 150, 0.5, 2.4);
          }
          continue;
        }
        aiThink(s, dt);
        s.boosting = !!s.wantBoost && s.bodyLen > 20;
        if (s.boosting) {
          s.bodyLen = Math.max(15, s.bodyLen - 3.4 * dt);
          if (Math.random() < dt * 18) {
            parts.push({
              x: s.x - Math.cos(s.angle) * 8, y: s.y - Math.sin(s.angle) * 8,
              vx: rand(-40, 40), vy: rand(-40, 40), t: 0, ttl: 0.3,
              size: rand(1.4, 2.6), color: s.color, grav: 0, drag: 0.9
            });
          }
        }
        moveSnake(s, dt, false);
      }

      buildGrid();
      collideAll();
      if (!over) { eatOrbs(dt); }

      /* AI 오브 흡수 */
      for (var a2 = 1; a2 < snakes.length; a2++) {
        var ai = snakes[a2];
        if (!ai.alive) { continue; }
        for (var j = orbs.length - 1; j >= 0; j--) {
          var o = orbs[j];
          if (dist(o.x, o.y, ai.x, ai.y) < HEAD_R + o.r + 1) {
            ai.bodyLen = Math.min(MAX_LEN - 6, ai.bodyLen + (o.big ? 0.7 : 0.26));
            ai.eaten++;
            orbs.splice(j, 1);
            burst(o.x, o.y, 2, [o.color], 90, 0.3, 2);
          }
        }
      }

      refillOrbs();

      /* 왕관 타이머 */
      crownTimer -= dt;
      if (crownTimer <= 0 && crowns.length === 0) {
        crownTimer = CROWN_EVERY;
        spawnCrown();
      }

      /* 파티클 */
      for (var k = parts.length - 1; k >= 0; k--) {
        var pt = parts[k];
        pt.t += dt;
        if (pt.t >= pt.ttl) { parts.splice(k, 1); continue; }
        pt.vy += pt.grav * dt;
        pt.vx *= Math.pow(pt.drag, dt * 60);
        pt.vy *= Math.pow(pt.drag, dt * 60);
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
      for (var r2 = rings.length - 1; r2 >= 0; r2--) {
        rings[r2].t += dt;
        if (rings[r2].t >= rings[r2].ttl) { rings.splice(r2, 1); }
      }
      for (var t2 = texts.length - 1; t2 >= 0; t2--) {
        var tx = texts[t2];
        tx.t -= dt;
        tx.y += tx.vy * dt;
        tx.vy *= 0.92;
        if (tx.t <= 0) { texts.splice(t2, 1); }
      }
      for (var b2 = banners.length - 1; b2 >= 0; b2--) {
        banners[b2].t += dt;
        if (banners[b2].t >= banners[b2].ttl) { banners.splice(b2, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }

      reportScore(false);
    }

    /* ---------------- 3-17. 그리기 ---------------- */
    function drawSnakeBody(s) {
      var pts = s._pts;
      if (!pts || pts.length < 2) { return; }
      var g = ctx;
      var col = s.color;
      g.lineCap = 'round';
      g.lineJoin = 'round';

      /* 1) 넓은 네온 헤일로 (가산) */
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) { g.lineTo(pts[i].x, pts[i].y); }
      g.strokeStyle = hexA(col, 0.04);
      g.lineWidth = BODY_R * 2.6;
      g.stroke();
      g.restore();

      /* 2) 몸통 본체 (색 유지) */
      g.save();
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (var k = 1; k < pts.length; k++) { g.lineTo(pts[k].x, pts[k].y); }
      g.strokeStyle = hexA(col, 0.92);
      g.lineWidth = BODY_R * 1.75;
      g.stroke();
      /* 3) 같은 색조의 밝은 코어 (겹쳐도 흰색으로 타지 않게) */
      if (!LOW) {
        g.strokeStyle = lighten(col, 0.55);
        g.globalAlpha = 0.4;
        g.lineWidth = Math.max(1, BODY_R * 0.45);
        g.stroke();
        g.globalAlpha = 1;
      }
      g.restore();

      /* 4) 마디 스케일 */
      if (!LOW) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (var m = 4; m < pts.length; m += 3) {
          var t = 1 - m / pts.length;
          g.fillStyle = hexA(col, 0.1 + t * 0.16);
          g.beginPath(); g.arc(pts[m].x, pts[m].y, BODY_R * 0.5, 0, TAU); g.fill();
        }
        g.restore();
      }
    }

    function drawHead(s) {
      var g = ctx;
      var blink = s.invuln > 0 ? (Math.floor(tGlobal * 12) % 2 === 0 ? 0.32 : 1) : 1;
      g.save();
      g.globalAlpha = blink;
      g.globalCompositeOperation = 'lighter';
      /* 오라 */
      var hs = HEAD_R * 7.2;
      g.drawImage(glowSprite(s.color), s.x - hs / 2, s.y - hs / 2, hs, hs);
      /* 머리 */
      g.fillStyle = hexA(s.color, 1);
      g.beginPath(); g.arc(s.x, s.y, HEAD_R, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.beginPath(); g.arc(s.x, s.y, HEAD_R * 0.52, 0, TAU); g.fill();
      g.restore();

      /* 눈 */
      var ex = Math.cos(s.angle), ey = Math.sin(s.angle);
      var px = Math.cos(s.angle + Math.PI / 2), py = Math.sin(s.angle + Math.PI / 2);
      g.save();
      g.globalAlpha = blink;
      for (var k = -1; k <= 1; k += 2) {
        var x = s.x + ex * HEAD_R * 0.36 + px * k * HEAD_R * 0.46;
        var y = s.y + ey * HEAD_R * 0.36 + py * k * HEAD_R * 0.46;
        g.fillStyle = '#04060f';
        g.beginPath(); g.arc(x, y, HEAD_R * 0.28, 0, TAU); g.fill();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.arc(x + ex * 0.6, y + ey * 0.6, HEAD_R * 0.12, 0, TAU); g.fill();
      }
      /* 피버 왕관 */
      if (s === player && feverT > 0) {
        g.font = 'bold 18px ' + FONT;
        g.textAlign = 'center';
        g.fillStyle = C.gold;
        g.shadowColor = C.gold;
        g.shadowBlur = 12;
        g.fillText('\uD83D\uDC51', s.x, s.y - HEAD_R - 8);
        g.shadowBlur = 0;
      }
      g.restore();
    }

    function drawOrbs() {
      var g = ctx;
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < orbs.length; i++) {
        var o = orbs[i];
        var pulse = 0.72 + Math.sin(tGlobal * 4 + o.phase) * 0.28;
        var r = o.r * (o.big ? 1.25 : 1);
        var gs = r * (o.big ? 6.2 : 8.4);
        g.globalAlpha = (o.big ? 0.35 : 0.5) + pulse * (o.big ? 0.3 : 0.5);
        g.drawImage(glowSprite(o.color), o.x - gs / 2, o.y - gs / 2, gs, gs);
        g.globalAlpha = 1;
        g.fillStyle = hexA(o.color, 0.98);
        g.beginPath(); g.arc(o.x, o.y, r, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.65)';
        g.beginPath(); g.arc(o.x - r * 0.25, o.y - r * 0.25, r * 0.3, 0, TAU); g.fill();
        if (o.big) {
          g.strokeStyle = hexA(C.gold, 0.5 * pulse);
          g.lineWidth = 1.4;
          g.beginPath(); g.arc(o.x, o.y, r * 2.2, tGlobal + o.phase, tGlobal + o.phase + 2.1); g.stroke();
        }
      }
      g.restore();
    }

    function drawCrownObj(c) {
      var g = ctx;
      var pulse = 0.75 + Math.sin(tGlobal * 5) * 0.25;
      var fade = c.ttl - c.t < 2 ? (0.4 + 0.6 * Math.abs(Math.sin(tGlobal * 9))) : 1;
      g.save();
      g.globalAlpha = fade;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = fade * (0.55 + pulse * 0.45);
      g.drawImage(glowSprite(C.gold), c.x - 60, c.y - 60, 120, 120);
      g.globalAlpha = fade;
      /* 회전 링 */
      g.strokeStyle = 'rgba(255,209,102,0.65)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(c.x, c.y, 26 + Math.sin(tGlobal * 3) * 3, tGlobal * 1.4, tGlobal * 1.4 + 4.2);
      g.stroke();
      g.restore();

      g.save();
      g.globalAlpha = fade;
      g.font = 'bold 27px ' + FONT;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = C.gold;
      g.shadowBlur = 16;
      g.fillText('\uD83D\uDC51', c.x, c.y + Math.sin(tGlobal * 3) * 2);
      g.restore();
      g.textBaseline = 'alphabetic';

      /* 남은 시간 아크 */
      g.save();
      g.strokeStyle = hexA(C.gold, 0.55);
      g.lineWidth = 3;
      g.beginPath();
      g.arc(c.x, c.y, 34, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - c.t / c.ttl));
      g.stroke();
      g.restore();
    }

    function drawHUD() {
      var g = ctx;
      /* 상단 패널 */
      var grd = g.createLinearGradient(0, 0, 0, HUD_H);
      grd.addColorStop(0, 'rgba(8,14,32,0.96)');
      grd.addColorStop(1, 'rgba(6,9,22,0.72)');
      g.fillStyle = grd;
      g.fillRect(0, 0, VW, HUD_H);
      g.strokeStyle = 'rgba(62,231,255,0.18)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, HUD_H - 1); g.lineTo(VW, HUD_H - 1); g.stroke();

      /* 하트 */
      function heart(x, y, s, filled) {
        g.save();
        g.translate(x, y);
        g.scale(s / 16, s / 16);
        g.beginPath();
        g.moveTo(0, 4);
        g.bezierCurveTo(-2, -2, -9, -3, -9, -8);
        g.bezierCurveTo(-9, -14, -2, -15, 0, -10);
        g.bezierCurveTo(2, -15, 9, -14, 9, -8);
        g.bezierCurveTo(9, -3, 2, -2, 0, 4);
        g.closePath();
        if (filled) {
          g.fillStyle = C.red;
          g.shadowColor = C.red;
          g.shadowBlur = 10;
          g.fill();
        } else {
          g.strokeStyle = 'rgba(255,84,104,0.4)';
          g.lineWidth = 1.6;
          g.stroke();
        }
        g.restore();
      }
      for (var i = 0; i < 3; i++) {
        heart(28 + i * 26, 30, 15, i < hearts);
      }

      /* 점수 */
      g.save();
      g.textAlign = 'center';
      g.fillStyle = 'rgba(143,199,224,0.9)';
      g.font = '700 8.5px ' + FONT;
      g.fillText('SCORE', VW / 2, 18);
      g.fillStyle = C.ink;
      g.font = '800 25px ' + FONT;
      g.shadowColor = 'rgba(62,231,255,0.6)';
      g.shadowBlur = 12;
      g.fillText(fmt(score), VW / 2, 44);
      g.restore();

      /* 순위 */
      var rank = over ? playerRank() : playerRank();
      g.save();
      g.textAlign = 'center';
      var rc = rank === 1 ? C.gold : (rank <= 3 ? C.cyan : C.violet);
      g.fillStyle = 'rgba(143,199,224,0.9)';
      g.font = '700 8.5px ' + FONT;
      g.fillText('RANK', VW - 42, 18);
      g.fillStyle = rc;
      g.font = '800 20px ' + FONT;
      g.shadowColor = rc;
      g.shadowBlur = 10;
      g.fillText(rank + '위', VW - 42, 40);
      g.restore();

      /* 두 번째 줄 */
      g.save();
      /* 길이 */
      g.textAlign = 'left';
      g.font = '700 10px ' + FONT;
      g.fillStyle = 'rgba(143,199,224,0.85)';
      g.fillText('길이', 20, 72);
      g.fillStyle = C.cyan;
      g.font = '800 14px ' + FONT;
      g.fillText(String(Math.round(player ? player.bodyLen : 0)), 46, 73);
      /* 길이 바 */
      var lenPct = clamp(((player ? player.bodyLen : 0) - 9) / (MAX_LEN - 9), 0, 1);
      g.fillStyle = 'rgba(62,231,255,0.14)';
      rr(g, 76, 65, 84, 7, 3.5); g.fill();
      g.fillStyle = hexA(C.cyan, 0.85);
      rr(g, 76, 65, Math.max(3, 84 * lenPct), 7, 3.5); g.fill();

      /* 격파 */
      g.textAlign = 'center';
      g.font = '700 10px ' + FONT;
      g.fillStyle = 'rgba(143,199,224,0.85)';
      g.fillText('격파', VW / 2 - 10, 72);
      g.fillStyle = C.gold;
      g.font = '800 14px ' + FONT;
      g.fillText(String(kills), VW / 2 + 12, 73);

      /* 부스트 게이지 */
      g.textAlign = 'right';
      g.fillStyle = 'rgba(143,199,224,0.85)';
      g.font = '700 10px ' + FONT;
      g.fillText('BOOST', VW - 76, 72);
      g.fillStyle = 'rgba(255,209,102,0.16)';
      rr(g, VW - 68, 65, 52, 7, 3.5); g.fill();
      g.fillStyle = hexA(C.gold, 0.9);
      rr(g, VW - 68, 65, Math.max(3, 52 * (player ? player.boostMeter : 0)), 7, 3.5); g.fill();
      g.restore();

      /* 피버 타이머 바 */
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

    function drawControls() {
      var g = ctx;
      /* 조이스틱 */
      g.save();
      var pad = ui.pad;
      g.strokeStyle = 'rgba(62,231,255,0.22)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(pad.x, pad.y, pad.r, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(62,231,255,0.05)';
      g.beginPath(); g.arc(pad.x, pad.y, pad.r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(201,167,255,0.16)';
      g.beginPath(); g.arc(pad.x, pad.y, pad.r * 0.62, 0, TAU); g.stroke();
      var knobX = pad.x + padVec.x * pad.r * 0.52;
      var knobY = pad.y + padVec.y * pad.r * 0.52;
      g.globalCompositeOperation = 'lighter';
      var kg = g.createRadialGradient(knobX, knobY, 1, knobX, knobY, 20);
      kg.addColorStop(0, 'rgba(62,231,255,0.55)');
      kg.addColorStop(1, 'rgba(62,231,255,0)');
      g.fillStyle = kg;
      g.beginPath(); g.arc(knobX, knobY, 20, 0, TAU); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = padVec.active ? 'rgba(62,231,255,0.85)' : 'rgba(62,231,255,0.42)';
      g.beginPath(); g.arc(knobX, knobY, 9, 0, TAU); g.fill();
      g.fillStyle = 'rgba(143,199,224,0.6)';
      g.font = '700 8px ' + FONT;
      g.textAlign = 'center';
      g.fillText('STEER', pad.x, pad.y + pad.r + 13);
      g.restore();

      /* 부스트 버튼 */
      g.save();
      var b = ui.boost;
      var on = player && player.boosting;
      var pulse = 1 + Math.sin(tGlobal * 6) * 0.03;
      g.translate(b.x, b.y);
      g.scale(pulse, pulse);
      var bg = g.createRadialGradient(0, 0, 4, 0, 0, b.r);
      bg.addColorStop(0, on ? 'rgba(255,209,102,0.55)' : 'rgba(255,209,102,0.14)');
      bg.addColorStop(1, 'rgba(255,209,102,0.02)');
      g.fillStyle = bg;
      g.beginPath(); g.arc(0, 0, b.r, 0, TAU); g.fill();
      g.strokeStyle = on ? 'rgba(255,209,102,0.95)' : 'rgba(255,209,102,0.45)';
      g.lineWidth = on ? 3 : 2;
      g.beginPath(); g.arc(0, 0, b.r, 0, TAU); g.stroke();
      /* 부스트 연료 링(길이에서 남는 만큼) */
      var gage = player ? clamp((player.bodyLen - 9) / (MAX_LEN - 9), 0, 1) : 0;
      g.strokeStyle = 'rgba(255,209,102,0.55)';
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(0, 0, b.r - 5, -Math.PI / 2, -Math.PI / 2 + TAU * gage);
      g.stroke();
      g.fillStyle = on ? '#fff6dc' : 'rgba(255,235,190,0.9)';
      g.font = '800 13px ' + FONT;
      g.textAlign = 'center';
      g.fillText('\u26A1', 0, -2);
      g.font = '700 8px ' + FONT;
      g.fillText('BOOST', 0, 12);
      g.restore();
    }

    function drawEffects() {
      var g = ctx;
      /* 파티클 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var k = 1 - p.t / p.ttl;
        g.globalAlpha = Math.max(0, k);
        g.fillStyle = p.color;
        g.beginPath(); g.arc(p.x, p.y, Math.max(0.4, p.size * (0.3 + k * 0.8)), 0, TAU); g.fill();
      }
      g.restore();
      /* 링 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var r = 0; r < rings.length; r++) {
        var rng = rings[r];
        var kk = 1 - rng.t / rng.ttl;
        g.globalAlpha = Math.max(0, kk * 0.9);
        g.strokeStyle = rng.color;
        g.lineWidth = Math.max(0.5, rng.w * kk);
        g.beginPath();
        g.arc(rng.x, rng.y, lerp(rng.r0, rng.r1, 1 - kk), 0, TAU);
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
      /* 배너 */
      for (var b = 0; b < banners.length; b++) {
        var bn = banners[b];
        var inT = Math.min(1, bn.t / 0.18);
        var outT = Math.min(1, (bn.ttl - bn.t) / 0.4);
        var a = Math.min(inT, outT);
        var y = 200 + (1 - easeOutCubic(inT)) * -18;
        g.save();
        g.globalAlpha = a;
        g.textAlign = 'center';
        g.fillStyle = bn.color;
        g.font = '800 27px ' + FONT;
        g.shadowColor = bn.color;
        g.shadowBlur = 18;
        g.fillText(bn.str, VW / 2, y);
        if (bn.sub) {
          g.shadowBlur = 0;
          g.fillStyle = 'rgba(220,240,255,0.85)';
          g.font = '700 12px ' + FONT;
          g.fillText(bn.sub, VW / 2, y + 20);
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

      if (backdrop) { g.drawImage(backdrop, 0, 0, VW, VH); }

      /* 아레나 회전 아크 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = feverT > 0 ? 'rgba(255,209,102,0.32)' : 'rgba(201,167,255,0.2)';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(CX, CY, ARENA_R - 3, tGlobal * 0.55, tGlobal * 0.55 + 0.9);
      g.stroke();
      g.beginPath();
      g.arc(CX, CY, ARENA_R - 3, tGlobal * 0.55 + Math.PI, tGlobal * 0.55 + Math.PI + 0.6);
      g.stroke();
      g.restore();

      if (phase === 'ready') {
        /* 대기 화면: 미리보기 */
        drawReadyPreview();
        drawHUD();
        return;
      }

      drawOrbs();
      for (var c = 0; c < crowns.length; c++) { drawCrownObj(crowns[c]); }

      /* 뱀 (플레이어 마지막) */
      for (var i = 1; i < snakes.length; i++) {
        if (!snakes[i].alive) { continue; }
        drawSnakeBody(snakes[i]);
      }
      if (player && player.alive) {
        drawSnakeBody(player);
      }

      /* 격파된 뱀의 잔해 */
      for (var j = 1; j < snakes.length; j++) {
        if (snakes[j].alive) { continue; }
      }

      for (var k2 = 1; k2 < snakes.length; k2++) {
        if (snakes[k2].alive) { drawHead(snakes[k2]); }
      }
      if (player && player.alive) { drawHead(player); }

      /* 피버 오라 (HUD 아래 레이어) */
      if (feverT > 0) {
        var a = Math.min(0.3, 0.1 + feverT / FEVER_TIME * 0.2);
        g.save();
        g.beginPath();
        g.arc(CX, CY, ARENA_R + 16, 0, TAU);
        g.clip();
        var vg = g.createRadialGradient(CX, CY, ARENA_R * 0.3, CX, CY, ARENA_R + 16);
        vg.addColorStop(0, 'rgba(255,209,102,0.02)');
        vg.addColorStop(0.62, 'rgba(255,209,102,' + (a * 0.28).toFixed(3) + ')');
        vg.addColorStop(1, 'rgba(255,209,102,' + a.toFixed(3) + ')');
        g.fillStyle = vg;
        g.fillRect(0, 0, VW, VH);
        g.restore();
        /* 피버 링 */
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.strokeStyle = 'rgba(255,209,102,' + (0.5 * Math.min(1, feverT / 1.2)).toFixed(3) + ')';
        g.lineWidth = 3;
        g.beginPath(); g.arc(CX, CY, ARENA_R + 6, 0, TAU); g.stroke();
        g.restore();
      }

      drawEffects();
      drawControls();
      drawHUD();

      /* 플래시 */
      if (flashT > 0) {
        var fa = (flashT / flashDur) * flashA;
        g.fillStyle = 'rgba(' + flashCol + ',' + fa.toFixed(3) + ')';
        g.fillRect(0, 0, VW, VH);
      }
    }

    function drawReadyPreview() {
      var g = ctx;
      g.save();
      g.globalCompositeOperation = 'lighter';
      /* 데모 뱀 */
      var t = tGlobal;
      for (var s = 0; s < 3; s++) {
        var col = [C.cyan, C.pink, C.violet][s];
        g.strokeStyle = hexA(col, 0.1);
        g.lineWidth = 18;
        g.beginPath();
        for (var i = 0; i <= 34; i++) {
          var a = t * (0.6 + s * 0.18) + i * 0.14 + s * 2;
          var r = 62 + i * 3.2 + Math.sin(t + i * 0.3) * 6;
          var x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r;
          if (i === 0) { g.moveTo(x, y); } else { g.lineTo(x, y); }
        }
        g.stroke();
      }
      g.restore();
      var grd = g.createRadialGradient(CX, CY, 20, CX, CY, 170);
      grd.addColorStop(0, 'rgba(62,231,255,0.06)');
      grd.addColorStop(1, 'rgba(62,231,255,0)');
      g.fillStyle = grd;
      g.beginPath(); g.arc(CX, CY, 170, 0, TAU); g.fill();
      g.save();
      g.textAlign = 'center';
      g.fillStyle = 'rgba(220,245,255,0.75)';
      g.font = '700 13px ' + FONT;
      g.fillText('READY · 드래그로 조향 · ⚡ 부스트', CX, CY + 190);
      g.restore();
    }

    /* ---------------- 3-18. 입력 처리 ---------------- */
    function hitCircle(p, c) { return dist(p.x, p.y, c.x, c.y) <= c.r + 8; }

    function onPointerDown(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      try { e.preventDefault(); } catch (err) { }
      SFX.unlock();
      if (phase !== 'play' || over) { return; }

      if (hitCircle(p, ui.boost)) {
        boostHeld = true;
        pointer.id = e.pointerId;
        pointer.mode = 'boost';
        pointer.active = false;
        return;
      }
      if (hitCircle(p, ui.pad)) {
        padVec.active = true;
        padVec.id = e.pointerId;
        updatePad(p);
        return;
      }
      pointer.active = true;
      pointer.id = e.pointerId;
      pointer.mode = 'steer';
      pointer.x = p.x; pointer.y = p.y;
    }

    function updatePad(p) {
      var dx = p.x - ui.pad.x, dy = p.y - ui.pad.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      var maxR = ui.pad.r * 0.78;
      if (len > maxR) { dx *= maxR / len; dy *= maxR / len; len = maxR; }
      padVec.x = dx / maxR; padVec.y = dy / maxR; padVec.mag = len / maxR;
    }

    function onPointerMove(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (padVec.active && padVec.id === e.pointerId) {
        updatePad(p);
        try { e.preventDefault(); } catch (err) { }
        return;
      }
      if (pointer.mode === 'steer' && pointer.id === e.pointerId) {
        pointer.x = p.x; pointer.y = p.y;
        try { e.preventDefault(); } catch (err) { }
      }
    }

    function onPointerUp(e) {
      if (pointer.id === e.pointerId || e.pointerId == null) {
        if (pointer.mode === 'boost') { boostHeld = false; }
    pointer.active = false;
        pointer.mode = null;
        pointer.id = null;
      }
      if (padVec.active && (padVec.id === e.pointerId || e.pointerId == null)) {
        padVec.active = false; padVec.id = null;
        padVec.x = 0; padVec.y = 0; padVec.mag = 0;
      }
    }

    function onKeyDown(e) {
      if (destroyed || paused) { return; }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keyLeft = true; e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keyRight = true; e.preventDefault(); }
      else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'Shift') { keyBoost = true; e.preventDefault(); }
      SFX.unlock();
    }
    function onKeyUp(e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keyLeft = false; }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keyRight = false; }
      else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'Shift') { keyBoost = false; }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-19. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) {
        lastTs = 0;
        boostHeld = false; keyBoost = false;
        pointer.active = false; padVec.active = false;
      }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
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
      snakes = []; orbs = []; crowns = []; parts = []; rings = []; texts = []; banners = []; stars = [];
      player = null;
    }

    /* ---------------- 3-20. 레이아웃 ---------------- */
    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dprCap = LOW ? 1.0 : 1.5;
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

    /* ---------------- 3-21. 루프 · 점수 보고 ---------------- */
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
        var pt = parts[k];
        pt.t += dt;
        if (pt.t >= pt.ttl) { parts.splice(k, 1); continue; }
        pt.vy += pt.grav * dt;
        pt.vx *= Math.pow(pt.drag, dt * 60);
        pt.vy *= Math.pow(pt.drag, dt * 60);
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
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
      for (var b = banners.length - 1; b >= 0; b--) {
        banners[b].t += dt;
        if (banners[b].t >= banners[b].ttl) { banners.splice(b, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      for (var i = orbs.length - 1; i >= 0; i--) {
        orbs[i].phase += dt * 2;
      }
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

    /* ---------------- 3-22. 이벤트 · 부팅 ---------------- */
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
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildBackdrop();
    if (typeof A.best === 'number') { bestScore = A.best; }

    /* 대기 화면용 데모 */
    player = makeSnake({ x: CX, y: CY, angle: 0, speed: 0, color: C.cyan, name: 'YOU' });
    player.alive = false;
    snakes = [player];
    phase = 'ready';

    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-23. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        var aliveAI = 0;
        for (var i = 1; i < snakes.length; i++) { if (snakes[i].alive) { aliveAI++; } }
        return {
          phase: phase, score: Math.round(score), hearts: hearts, kills: kills,
          fever: Number(feverT.toFixed(2)), rank: player && player.alive ? playerRank() : 99,
          crownT: Number(crownTimer.toFixed(2)), grace: player ? Number(player.grace.toFixed(2)) : 0, t: Number(tGlobal.toFixed(1)),
          len: player ? Number(player.bodyLen.toFixed(1)) : 0,
          aiAlive: aliveAI, orbs: orbs.length, crowns: crowns.length,
          x: player ? Math.round(player.x) : 0, y: player ? Math.round(player.y) : 0,
          angle: player ? Number(player.angle.toFixed(2)) : 0,
          boosting: !!(player && player.boosting), over: over, paused: paused,
          fps: Math.round(fpsAvg),
          walls: player ? Math.round(dist(player.x, player.y, CX, CY)) : 0
        };
      },
      __qaStart: function () { startRun(); return this.__qa(); },
      __qaSteer: function (a) { if (player) { player.angle = a; steerTarget = a; } return player ? player.angle : 0; },
      __qaMoveTo: function (x, y) { if (player) { player.x = x; player.y = y; recordPath(player); } return this.__qa(); },
      __qaPlacePlayer: function (x, y, a) {
        if (player) {
          player.x = x; player.y = y; player.path = [{ x: x, y: y }];
          if (a != null) { player.angle = a; steerTarget = a; }
        }
        return this.__qa();
      },
      __qaAi: function (i) {
        var s = snakes[i == null ? 1 : i];
        if (!s) { return null; }
        return { i: i, alive: s.alive, x: Math.round(s.x), y: Math.round(s.y), len: Number(s.bodyLen.toFixed(1)), angle: Number(s.angle.toFixed(2)) };
      },
      __qaSetAi: function (i, x, y, a) {
        var s = snakes[i == null ? 1 : i];
        if (!s) { return null; }
        s.x = x; s.y = y; s.path = [{ x: x, y: y }];
        if (a != null) { s.angle = a; s.target = a; }
        return this.__qaAi(i);
      },
      __qaKillAi: function (i) {
        var idx = i == null ? 1 : i;
        if (snakes[idx] && snakes[idx].alive) { killAI(snakes[idx], 0); }
        return this.__qa();
      },
      __qaCrown: function () { spawnCrown(); return crowns.length; },
      __qaCrownAt: function (x, y) {
        crowns.push({ x: x, y: y, t: 0, ttl: CROWN_TTL, phase: 0 });
        return crowns.length;
      },
      __qaCrownPos: function () { return crowns.map(function (c) { return { x: Math.round(c.x), y: Math.round(c.y), ttl: Number(c.ttl.toFixed(1)) }; }); },
      __qaLen: function () { return player ? Number(player.bodyLen.toFixed(1)) : 0; },
      __qaFever: function (s) { feverT = s || FEVER_TIME; return feverT; },
      __qaBoost: function (v) { boostHeld = !!v; return boostHeld; },
      __qaHit: function () { hitPlayer('qa'); return this.__qa(); },
      __qaOver: function () {
        if (player) { player.invuln = 0; player.grace = 0; player.alive = true; }
        hearts = 1;
        hitPlayer('qa');
        if (!over) { hearts = 0; endRun(); }
        return this.__qa();
      },
      __qaAddScore: function (n) { addScore(n || 500); return Math.round(score); },
      __qaOrb: function (x, y, v) { spawnOrb(x == null ? CX : x, y == null ? CY : y, v || 10); return orbs.length; },
      __qaGrid: function () { return { cells: Object.keys(gridMap).length, snakes: snakes.length }; },
      __qaAiInfo: function () {
        return snakes.slice(1).map(function (s) {
          var pts = s._pts || [];
          var tail = pts.length > 26 ? pts[26] : null;
          return {
            alive: s.alive, len: Math.round(s.bodyLen), name: s.name,
            head: [Math.round(s.x), Math.round(s.y)],
            coil: tail ? Math.round(dist(s.x, s.y, tail.x, tail.y)) : null,
            straightT: Number((s.straightT || 0).toFixed(2))
          };
        });
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-slither',
    title: '네온 슬리더 워즈: 크라운 배틀',
    name: '네온 슬리더 워즈: 크라운 배틀',
    icon: '\uD83D\uDC0D',
    genre: 'action',
    desc: '360도 자유 조향 네온 뱀 서바이벌 아레나! 화면 드래그·가상 조이스틱·좌우 방향키로 부드럽게 선회하며, ⚡ BOOST로 길이 일부를 태워 고속 질주합니다. 6대의 스마트 AI 뱀(오브 사냥 · 플레이어 진로 차단 · 왕관 경쟁) 앞을 가로막아 내 몸통·벽에 부딪히게 만들면 화려한 대량 네온 오브로 폭발! 먹이를 먹을수록 몸이 길어지고 점수가 오릅니다. 주기적으로 등장하는 👑 왕관 오브를 흡수하면 KING FEVER 6초 — 자석 흡수 반경 2.5배 + 점수 2배 + 적 몸통 정면 충돌 무적. 하트 3개(충돌 시 1개 차감 후 2초 무적 리스폰), 실시간 길이/격파/순위 HUD.',
    accents: ['#3ee7ff', '#ff56d1'],
    keywords: '슬리더 스네이크 네온 뱀 서바이벌 아레나 360 자유조향 부스트 왕관 피버 자석 4인 동시대전 릴레이 slither snake io arena battle crown fever',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#04060f');
      bg.addColorStop(0.65, '#0a1024');
      bg.addColorStop(1, '#100a26');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      /* 별가루 */
      for (var si = 0; si < 26; si++) {
        var sx = ((si * 83 + 17) % 100) / 100 * w;
        var sy = ((si * 47 + 11) % 100) / 100 * h;
        var tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.3 + si * 0.6));
        c2.fillStyle = 'rgba(200,250,255,' + (0.22 * tw).toFixed(3) + ')';
        c2.fillRect(sx, sy, 1.5, 1.5);
      }

      var cx = w * 0.5, cy = h * 0.52, R = Math.min(w, h) * 0.4;
      /* 아레나 링 */
      c2.save();
      c2.strokeStyle = 'rgba(62,231,255,0.42)';
      c2.lineWidth = 1.6;
      c2.beginPath(); c2.arc(cx, cy, R, 0, TAU); c2.stroke();
      c2.strokeStyle = 'rgba(201,167,255,0.14)';
      c2.lineWidth = 6;
      c2.beginPath(); c2.arc(cx, cy, R - 3, 0, TAU); c2.stroke();
      c2.restore();

      /* 먹이 오브 */
      c2.save();
      c2.globalCompositeOperation = 'lighter';
      for (var oi = 0; oi < 14; oi++) {
        var oa = oi * 2.399 + t * 0.25;
        var orr = R * (0.3 + ((oi * 37) % 60) / 100);
        var ox = cx + Math.cos(oa) * orr, oy = cy + Math.sin(oa) * orr;
        var op = 0.55 + Math.sin(t * 4 + oi) * 0.35;
        c2.fillStyle = oi % 3 === 0 ? 'rgba(90,255,200,' + op.toFixed(2) + ')' : 'rgba(62,231,255,' + op.toFixed(2) + ')';
        c2.beginPath(); c2.arc(ox, oy, 2.1, 0, TAU); c2.fill();
      }
      c2.restore();

      /* 세 뱀 스파이럴 */
      var cols = ['#3ee7ff', '#ff56d1', '#ffd166'];
      for (var s = 0; s < 3; s++) {
        c2.save();
        c2.globalCompositeOperation = 'lighter';
        c2.strokeStyle = cols[s];
        c2.globalAlpha = 0.16;
        c2.lineWidth = 11;
        c2.beginPath();
        for (var i = 0; i <= 30; i++) {
          var a = t * 0.9 + s * 2.1 + i * 0.15;
          var rr2 = R * 0.2 + i * (R * 0.02);
          var px = cx + Math.cos(a) * rr2, py = cy + Math.sin(a) * rr2 * 0.72;
          if (i === 0) { c2.moveTo(px, py); } else { c2.lineTo(px, py); }
        }
        c2.stroke();
        c2.globalAlpha = 0.85;
        c2.lineWidth = 3.2;
        c2.stroke();
        /* 머리 */
        var ha = t * 0.9 + s * 2.1;
        var hr = R * 0.2;
        c2.fillStyle = '#ffffff';
        c2.beginPath(); c2.arc(cx + Math.cos(ha) * hr, cy + Math.sin(ha) * hr * 0.72, 4.4, 0, TAU); c2.fill();
        c2.restore();
      }

      /* 왕관 */
      c2.save();
      c2.globalCompositeOperation = 'lighter';
      var cg = c2.createRadialGradient(cx, cy - R * 0.62, 1, cx, cy - R * 0.62, 22);
      cg.addColorStop(0, 'rgba(255,209,102,0.5)');
      cg.addColorStop(1, 'rgba(255,209,102,0)');
      c2.fillStyle = cg;
      c2.beginPath(); c2.arc(cx, cy - R * 0.62, 22, 0, TAU); c2.fill();
      c2.font = 'bold ' + Math.round(Math.min(w, h) * 0.17) + 'px ' + FONT;
      c2.textAlign = 'center';
      c2.textBaseline = 'middle';
      c2.fillStyle = '#ffd166';
      c2.fillText('\uD83D\uDC51', cx, cy - R * 0.62 + Math.sin(t * 3) * 2);
      c2.restore();
      c2.textBaseline = 'alphabetic';
    },
    create: create,
    isNew: false
  });
})();
