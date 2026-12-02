/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON BILLIARDS — 8-BALL TRICKSHOT  (id: neon-billiards)
 * ----------------------------------------------------------------------------
 *  v5.3 신작 1호 (85번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 당구공을 드래그해 조준(각도)과 장력(파워)을 잡고 놓으면 큐가 찔러 나간다.
 *    · 6포켓 테이블 · 쿠션 반사 · 공끼리 탄성 충돌 · 포켓 흡입 판정.
 *    · 솔리드 100 · 스트라이프 150 · 8볼 300 · 트릭볼 +500(+샷 2개) · 랙 클리어 +1000
 *    · 연속 포팅 콤보 배수 최대 ×2.5 · 3연속 포팅 → 🔥 BREAK FEVER 10초(점수 2배 + 가이드 연장 + 네온 오라)
 *    · 8볼을 먼저 넣으면 FOUL(-샷 1), 수구를 넣으면 SCRATCH(-샷 1)
 *
 *  연출
 *    · 네온 당구대 정적 배경 캐시(펠트·쿠션·포켓·조명) → 60fps
 *    · 공 잔상 트레일 · 충돌 스파크 · 쿠션 플래시 · 포켓 드롭 링 · 화면 흔들림
 *    · 조준 가이드(고스트볼 + 목적구 진행선 + 쿠션 반사각) · 파워 게이지 · 큐 스틱 애니메이션
 *    · WebAudio 큐 타격음/공 부딪힘/쿠션/포켓 드롭/피버
 *
 *  포털 계약
 *    destroy() · pause()/resume()(포인터·키 입력 가드) · resize() · api.setBest 실시간
 *    종료 시 결과 오버레이(.gm-overlay / .gm-result-card, '다시 도전')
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
  var TAU = Math.PI * 2;
  var MAX_DPR = 2;

  /* 테이블 경계(펠트 안쪽) */
  var L = 32, T = 178, R = 448, B = 744;
  var CX = (L + R) / 2;
  var BR = 10.4;                       /* 공 반지름 */
  var POCKET_R = 20.5;
  var POCKETS = [
    { x: L, y: T }, { x: CX, y: T }, { x: R, y: T },
    { x: L, y: B }, { x: CX, y: B }, { x: R, y: B }
  ];

  var START_SHOTS = 16;
  var FEVER_TIME = 10;
  var MAX_SPEED = 2300;
  var FRICTION = 168;                  /* 구름 저항 px/s^2 */
  var WALL_E = 0.86;                   /* 쿠션 반발 */
  var BALL_E = 0.955;                  /* 공끼리 반발 */
  var CUE_HOME = { x: CX, y: 668 };

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#c8faff',
    pink: '#ff4fd8',
    pink2: '#ffb8f0',
    gold: '#ffd45c',
    gold2: '#fff2b0',
    lime: '#8dffc0',
    violet: '#a98bff',
    red: '#ff5470',
    orange: '#ff9a3c',
    steel: '#9fb4d8',
    white: '#eef9ff',
    ink: '#04060f'
  };

  var NUM_COLOR = {
    1: '#ffd45c', 2: '#3f7dff', 3: '#ff4f5e', 4: '#b06bff',
    5: '#ff9a3c', 6: '#35d98a', 7: '#c23a5e', 8: '#141826',
    9: '#ffd45c', 10: '#3f7dff', 11: '#ff4f5e', 12: '#b06bff',
    13: '#ff9a3c', 14: '#35d98a', 15: '#c23a5e'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }

  function roundRect(g, x, y, w, h, r) {
    var rr = Math.min(r || 0, w * 0.5, h * 0.5);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr);
    g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr);
    g.quadraticCurveTo(x, y, x + rr, y);
    g.closePath();
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 큐 타격 · 공 충돌 · 쿠션 · 포켓
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noiseBuf = null;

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
        try { var pr = ctx.resume(); if (pr && pr.catch) { pr.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }
    function env(node, t0, dur, peak) {
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      node.connect(g); g.connect(master);
      return g;
    }
    function tone(freq, dur, type, peak, slideTo, delay) {
      var c = ac(); if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(30, freq), t0);
      if (slideTo) { o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur); }
      env(o, t0, dur, peak == null ? 0.12 : peak);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }
    function noise(dur, peak, freq, delay, q) {
      var c = ac(); if (!c) { return; }
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.4), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freq || 1800, t0);
      f.Q.value = q == null ? 1.1 : q;
      src.connect(f);
      env(f, t0, dur, peak == null ? 0.14 : peak);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null;
      },
      ui: function () { tone(760, 0.045, 'square', 0.075); },
      cue: function (power) {
        var p = clamp(power, 0, 1);
        noise(0.055, 0.13 + p * 0.1, 2400 - p * 700, 0, 1.6);
        tone(190 - p * 40, 0.09, 'triangle', 0.11 + p * 0.06, 96);
        tone(880 + p * 260, 0.03, 'square', 0.05);
      },
      click: function (v) {
        var s = clamp(v / 1500, 0.08, 1);
        tone(1500 + s * 900, 0.035, 'sine', 0.05 + s * 0.08, 1000);
        noise(0.03, 0.03 + s * 0.05, 4200, 0, 2.4);
      },
      rail: function (v) {
        var s = clamp(v / 1500, 0.08, 1);
        tone(150, 0.075, 'sine', 0.04 + s * 0.07, 90);
        noise(0.045, 0.025 + s * 0.04, 700, 0, 0.9);
      },
      pocket: function () {
        tone(420, 0.12, 'triangle', 0.11, 210);
        tone(240, 0.16, 'sine', 0.09, 120, 0.07);
        noise(0.14, 0.06, 900, 0.02, 0.8);
      },
      foul: function () {
        tone(220, 0.16, 'sawtooth', 0.09, 130);
        tone(165, 0.2, 'sawtooth', 0.08, 100, 0.1);
      },
      clear: function () {
        [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.14, 'triangle', 0.1, null, i * 0.075); });
      },
      fever: function () {
        [392, 523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.16, 'sawtooth', 0.075, null, i * 0.06); });
        noise(0.3, 0.07, 2600, 0, 1.4);
      },
      combo: function (n) {
        var f = 520 + Math.min(n, 12) * 62;
        tone(f, 0.07, 'square', 0.07);
        tone(f * 1.5, 0.09, 'triangle', 0.06, null, 0.05);
      },
      trick: function () {
        tone(1046, 0.1, 'triangle', 0.1);
        tone(1318, 0.1, 'triangle', 0.09, null, 0.08);
        tone(1568, 0.16, 'triangle', 0.08, null, 0.16);
      },
      over: function () {
        [440, 349, 262].forEach(function (f, i) { tone(f, 0.2, 'sawtooth', 0.09, null, i * 0.12); });
      }
    };
  }

  /* ==========================================================================
   * 2. 허브 카드 프리뷰
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05071a');
    g.addColorStop(0.5, '#0d1636');
    g.addColorStop(1, '#1a0f34');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 조명 */
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var lg = c2.createRadialGradient(w * 0.5, h * 0.34, 4, w * 0.5, h * 0.34, w * 0.62);
    lg.addColorStop(0, 'rgba(77,232,255,0.20)');
    lg.addColorStop(1, 'rgba(77,232,255,0)');
    c2.fillStyle = lg;
    c2.fillRect(0, 0, w, h);
    c2.restore();

    /* 테이블 */
    var tw = w * 0.72, th = h * 0.6;
    var tx = (w - tw) / 2, ty = h * 0.3;
    c2.save();
    c2.shadowColor = 'rgba(77,232,255,0.55)';
    c2.shadowBlur = 16;
    roundRect(c2, tx, ty, tw, th, th * 0.12);
    var fg = c2.createLinearGradient(tx, ty, tx, ty + th);
    fg.addColorStop(0, '#123a4a');
    fg.addColorStop(1, '#07202c');
    c2.fillStyle = fg;
    c2.fill();
    c2.restore();
    c2.strokeStyle = 'rgba(77,232,255,0.85)';
    c2.lineWidth = 2;
    roundRect(c2, tx, ty, tw, th, th * 0.12);
    c2.stroke();

    /* 포켓 */
    var pr = Math.max(3, w * 0.026);
    [[tx, ty], [tx + tw / 2, ty], [tx + tw, ty], [tx, ty + th], [tx + tw / 2, ty + th], [tx + tw, ty + th]].forEach(function (p) {
      c2.fillStyle = '#02040a';
      c2.beginPath(); c2.arc(p[0], p[1], pr, 0, TAU); c2.fill();
      c2.strokeStyle = 'rgba(255,79,216,0.8)';
      c2.lineWidth = 1.4;
      c2.stroke();
    });

    /* 공 랙 */
    var br2 = Math.max(3.4, w * 0.032);
    var rk = [
      [0, 0], [-1, 1], [1, 1], [-2, 2], [0, 2], [2, 2], [-1.5, 3], [-0.5, 3], [0.5, 3], [1.5, 3]
    ];
    var cols = ['#ffd45c', '#3f7dff', '#ff4f5e', '#b06bff', '#ff9a3c', '#35d98a', '#141826', '#3f7dff', '#ff4f5e', '#ffd45c'];
    for (var i = 0; i < rk.length; i++) {
      var bx = tx + tw * 0.5 + rk[i][0] * br2 * 2.3;
      var by = ty + th * 0.26 + rk[i][1] * br2 * 2.05;
      c2.save();
      c2.shadowColor = cols[i];
      c2.shadowBlur = 8;
      var bg2 = c2.createRadialGradient(bx - br2 * 0.3, by - br2 * 0.3, 1, bx, by, br2);
      bg2.addColorStop(0, '#ffffff');
      bg2.addColorStop(0.32, cols[i]);
      bg2.addColorStop(1, 'rgba(6,10,20,0.9)');
      c2.fillStyle = bg2;
      c2.beginPath(); c2.arc(bx, by, br2, 0, TAU); c2.fill();
      c2.restore();
    }

    /* 수구 + 조준선 */
    var qx = tx + tw * 0.5, qy = ty + th * 0.8;
    var ang = -Math.PI / 2 + Math.sin(t * 0.9) * 0.4;
    c2.save();
    c2.strokeStyle = 'rgba(200,250,255,0.7)';
    c2.lineWidth = 1.4;
    c2.setLineDash([4, 4]);
    c2.beginPath();
    c2.moveTo(qx, qy);
    c2.lineTo(qx + Math.cos(ang) * th * 0.42, qy + Math.sin(ang) * th * 0.42);
    c2.stroke();
    c2.setLineDash([]);
    c2.shadowColor = '#ffffff';
    c2.shadowBlur = 12;
    var qg = c2.createRadialGradient(qx - br2 * 0.3, qy - br2 * 0.3, 1, qx, qy, br2);
    qg.addColorStop(0, '#ffffff');
    qg.addColorStop(0.55, '#dff6ff');
    qg.addColorStop(1, 'rgba(120,180,210,0.9)');
    c2.fillStyle = qg;
    c2.beginPath(); c2.arc(qx, qy, br2, 0, TAU); c2.fill();
    c2.restore();

    /* 큐 스틱 */
    c2.save();
    c2.translate(qx, qy);
    c2.rotate(ang);
    c2.strokeStyle = 'rgba(255,212,92,0.9)';
    c2.lineWidth = 2.4;
    c2.beginPath();
    c2.moveTo(-br2 - 4 - Math.sin(t * 2) * 3, 0);
    c2.lineTo(-br2 - th * 0.3, 0);
    c2.stroke();
    c2.restore();

    c2.fillStyle = 'rgba(200,250,255,0.96)';
    c2.font = '900 ' + Math.round(h * 0.085) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('8-BALL', w / 2, h * 0.16);
    c2.fillStyle = 'rgba(255,79,216,0.85)';
    c2.font = '700 ' + Math.round(h * 0.04) + 'px ' + FONT;
    c2.fillText('AIM · POWER · BREAK FEVER', w / 2, h * 0.235);
    c2.textAlign = 'left';
  }

  /* ==========================================================================
   * 3. create()
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.nb-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nb-host [hidden]{display:none !important;}',
      '.nb-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nb-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(77,232,255,0.16),',
      'rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));overflow:auto;}',
      '.nb-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(14,20,48,0.97),rgba(8,5,18,0.98));',
      'border:1.5px solid rgba(77,232,255,0.42);box-shadow:0 0 38px rgba(77,232,255,0.14),0 0 74px rgba(255,79,216,0.10);}',
      '.nb-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,212,92,0.8));}',
      '.nb-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#ffd45c,#4de8ff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nb-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9e9ff;opacity:0.86;}',
      '.nb-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f4;}',
      '.nb-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b6c6d8;}',
      '.nb-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.nb-rules b{color:#ffd45c;font-weight:700;flex:0 0 54px;}',
      '.nb-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#150d02;cursor:pointer;',
      'background:linear-gradient(90deg,#ffd45c,#4de8ff 58%,#a98bff);box-shadow:0 6px 24px rgba(77,232,255,0.26);}',
      '.nb-btn:active{transform:scale(0.965);}',
      '.nb-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(77,232,255,0.4);',
      'background:rgba(77,232,255,0.08);color:#cdf3ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nb-btn2:active{transform:scale(0.97);}',
      '.nb-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8798ae;}',
      '.nb-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nb-stat{padding:9px 6px;border-radius:12px;background:rgba(77,232,255,0.07);border:1px solid rgba(77,232,255,0.2);}',
      '.nb-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#9fd8e8;}',
      '.nb-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nb-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#c8faff;}',
      '.nb-over-title.hot{background:linear-gradient(90deg,#ffd45c,#ff4fd8,#4de8ff);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nb-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#c8faff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(77,232,255,0.45);}',
      '.nb-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nb-veil{padding:6px;}',
      '.nb-card{padding:10px 14px 9px;border-radius:16px;}',
      '.nb-ico{font-size:26px;}',
      '.nb-title{font-size:18px;}',
      '.nb-sub{font-size:8px;letter-spacing:1.5px;}',
      '.nb-desc{display:none;}',
      '.nb-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.nb-rules li{margin-bottom:0;}',
      '.nb-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nb-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nb-note{display:none;}',
      '.nb-stats{gap:5px;margin-top:8px;}',
      '.nb-stat{padding:5px 4px;}',
      '.nb-stat span{font-size:8.5px;}',
      '.nb-stat strong{font-size:15px;}',
      '.nb-over-title{font-size:18px;}',
      '.nb-scoreline{margin-top:4px;font-size:19px;}',
      '.nb-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nb-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nb-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nb-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nb-veil');
    var startCard = el('div', 'nb-card');
    startCard.appendChild(el('div', 'nb-ico', '\uD83C\uDFB1'));
    startCard.appendChild(el('div', 'nb-title', '네온 포켓볼'));
    startCard.appendChild(el('div', 'nb-sub', '8-BALL TRICKSHOT · NEON BILLIARDS'));
    startCard.appendChild(el('div', 'nb-desc',
      '펠트에 손가락을 대고 당겨 조준과 장력을 잡은 뒤 놓으면 큐가 찔러 나갑니다. ' +
      '쿠션을 타고 흐르는 네온 공을 포켓에 밀어 넣으세요.'));
    var rules = el('ul', 'nb-rules');
    var ruleData = [
      ['조준', '드래그 → 놓으면 샷'],
      ['배점', '솔리드 100 · 스트라이프 150'],
      ['콤보', '연속 포팅 배수 최대 ×2.5'],
      ['피버', '3연속 포팅 → 10초 점수 2배'],
      ['주의', '8볼 먼저 넣으면 FOUL']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nb-btn', '\u25B6 브레이크 샷 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nb-note', '샷 16개로 시작 · 랙을 모두 비우면 샷 3개 추가'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nb-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nb-card');
    pauseCard.appendChild(el('div', 'nb-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nb-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nb-desc', '큐를 세워 두고 숨을 고르세요. 준비되면 다시 조준합니다.'));
    var resumeBtn = el('button', 'nb-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nb-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nb-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nb-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nb-card gm-result-card');
    overCard.appendChild(el('div', 'nb-ico', '\uD83C\uDFB1'));
    var overTitle = el('div', 'nb-over-title', 'RACKS DONE');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nb-sub', 'NEON BILLIARDS · 8-BALL TRICKSHOT'));
    var overScoreLine = el('div', 'nb-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nb-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['POTTED', 'potted'], ['MAX COMBO', 'combo']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'nb-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nb-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nb-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nb-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';               /* ready | play | clear | over */
    var score = 0;
    var bestScore = 0;
    var shotsLeft = START_SHOTS;
    var shotsTaken = 0;
    var combo = 0;
    var maxCombo = 0;
    var potStreak = 0;
    var potsTotal = 0;
    var potsThisShot = 0;
    var feverT = 0;
    var feverBannerT = 0;
    var trickNum = 0;
    var rackIndex = 0;
    var rackT = 0;
    var hintT = 4;

    var balls = [];
    var cue = null;
    var aiming = false;
    var aimAngle = -Math.PI / 2;
    var aimPower = 0.6;
    var shotLive = false;
    var settleT = 0;
    var cueKick = 0;
    var cueKickT = 0;

    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var flashes = [];

    var shakeT = 0;
    var shakeDur = 0.3;
    var shakeMag = 0;
    var flashT = 0;
    var flashDur = 0.3;
    var flashA = 0;
    var flashCol = '120,240,255';

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60;
    var fpsFrames = 0;
    var fpsAcc = 0;

    var lastReported = -1;
    var reportT = 0;
    var backdrop = null;

    /* ---------------- 3-6. 캔버스 · 좌표 ---------------- */
    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      if (cssW < 300) { dpr = Math.min(dpr, 1.3); }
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

    /* ---------------- 3-7. 정적 배경(당구대 캐시) ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      /* 방 배경 */
      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#04060f');
      bg.addColorStop(0.34, '#0a1024');
      bg.addColorStop(0.7, '#141033');
      bg.addColorStop(1, '#06080f');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      /* 바닥 격자 */
      g.save();
      g.strokeStyle = 'rgba(77,232,255,0.06)';
      g.lineWidth = 1;
      for (var gx = -240; gx < VW + 240; gx += 34) {
        g.beginPath();
        g.moveTo(gx, 0);
        g.lineTo(gx + 260, VH);
        g.stroke();
      }
      g.restore();

      /* 조명 글로우 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var lg = g.createRadialGradient(CX, 420, 30, CX, 420, 470);
      lg.addColorStop(0, 'rgba(77,232,255,0.14)');
      lg.addColorStop(0.55, 'rgba(169,139,255,0.06)');
      lg.addColorStop(1, 'rgba(77,232,255,0)');
      g.fillStyle = lg;
      g.fillRect(0, 60, VW, VH - 60);
      /* 스포트 2줄 */
      for (var s = 0; s < 2; s++) {
        var sy = 262 + s * 400;
        var sg = g.createRadialGradient(CX, sy, 4, CX, sy, 200);
        sg.addColorStop(0, 'rgba(200,250,255,0.10)');
        sg.addColorStop(1, 'rgba(200,250,255,0)');
        g.fillStyle = sg;
        g.fillRect(CX - 220, sy - 220, 440, 440);
      }
      g.restore();

      /* 테이블 프레임 */
      var FX = L - 17, FY = T - 17, FW = (R - L) + 34, FH = (B - T) + 34;
      g.save();
      g.shadowColor = 'rgba(77,232,255,0.55)';
      g.shadowBlur = 26;
      roundRect(g, FX, FY, FW, FH, 20);
      var fg = g.createLinearGradient(FX, FY, FX + FW, FY + FH);
      fg.addColorStop(0, '#1b1030');
      fg.addColorStop(0.4, '#241641');
      fg.addColorStop(0.7, '#16102c');
      fg.addColorStop(1, '#0c0a1c');
      g.fillStyle = fg;
      g.fill();
      g.restore();

      /* 프레임 네온 엣지 */
      g.save();
      g.strokeStyle = 'rgba(255,79,216,0.55)';
      g.lineWidth = 2.4;
      roundRect(g, FX + 1.5, FY + 1.5, FW - 3, FH - 3, 19);
      g.stroke();
      g.strokeStyle = 'rgba(77,232,255,0.30)';
      g.lineWidth = 1;
      roundRect(g, FX + 6, FY + 6, FW - 12, FH - 12, 15);
      g.stroke();
      g.restore();

      /* 펠트 */
      var felt = g.createRadialGradient(CX, (T + B) * 0.5, 60, CX, (T + B) * 0.5, 420);
      felt.addColorStop(0, '#15515f');
      felt.addColorStop(0.55, '#0e3b49');
      felt.addColorStop(1, '#08252f');
      g.fillStyle = felt;
      g.fillRect(L, T, R - L, B - T);

      /* 펠트 미세 노이즈 */
      g.save();
      g.globalAlpha = 0.05;
      for (var n = 0; n < 900; n++) {
        g.fillStyle = n % 3 === 0 ? '#9ff5ff' : '#04222b';
        g.fillRect(L + Math.random() * (R - L), T + Math.random() * (B - T), 1.4, 1.4);
      }
      g.restore();

      /* 펠트 중앙 로고 링 */
      g.save();
      g.strokeStyle = 'rgba(200,250,255,0.07)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(CX, (T + B) * 0.5, 118, 0, TAU); g.stroke();
      g.beginPath(); g.arc(CX, (T + B) * 0.5, 96, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(200,250,255,0.05)';
      g.font = '900 30px ' + FONT;
      g.textAlign = 'center';
      g.fillText('8', CX, (T + B) * 0.5 + 11);
      g.restore();

      /* 쿠션 베벨 */
      function cushion(x, y, w, h, dir) {
        g.save();
        var cg;
        if (dir === 'top') {
          cg = g.createLinearGradient(0, y, 0, y + h);
          cg.addColorStop(0, '#2c1b4e');
          cg.addColorStop(1, '#0c2b34');
        } else if (dir === 'bottom') {
          cg = g.createLinearGradient(0, y, 0, y + h);
          cg.addColorStop(0, '#0c2b34');
          cg.addColorStop(1, '#2c1b4e');
        } else if (dir === 'left') {
          cg = g.createLinearGradient(x, 0, x + w, 0);
          cg.addColorStop(0, '#2c1b4e');
          cg.addColorStop(1, '#0c2b34');
        } else {
          cg = g.createLinearGradient(x, 0, x + w, 0);
          cg.addColorStop(0, '#0c2b34');
          cg.addColorStop(1, '#2c1b4e');
        }
        g.fillStyle = cg;
        g.fillRect(x, y, w, h);
        g.restore();
      }
      cushion(L, T, R - L, 11, 'top');
      cushion(L, B - 11, R - L, 11, 'bottom');
      cushion(L, T, 11, B - T, 'left');
      cushion(R - 11, T, 11, B - T, 'right');

      /* 펠트 경계 네온 라인 */
      g.save();
      g.strokeStyle = 'rgba(77,232,255,0.42)';
      g.lineWidth = 1.6;
      g.strokeRect(L + 0.5, T + 0.5, R - L - 1, B - T - 1);
      g.restore();

      /* 다이아몬드 사이트 */
      g.save();
      g.fillStyle = 'rgba(255,212,92,0.55)';
      for (var d = 1; d <= 7; d++) {
        if (d === 4) { continue; }
        var dx = L + (R - L) * d / 8;
        g.beginPath(); g.arc(dx, T - 9, 2.1, 0, TAU); g.fill();
        g.beginPath(); g.arc(dx, B + 9, 2.1, 0, TAU); g.fill();
      }
      for (var d2 = 1; d2 <= 3; d2++) {
        var dy = T + (B - T) * d2 / 4;
        g.beginPath(); g.arc(L - 9, dy, 2.1, 0, TAU); g.fill();
        g.beginPath(); g.arc(R + 9, dy, 2.1, 0, TAU); g.fill();
      }
      g.restore();

      /* 포켓 */
      for (var p = 0; p < POCKETS.length; p++) {
        var pk = POCKETS[p];
        g.save();
        g.shadowColor = 'rgba(255,79,216,0.8)';
        g.shadowBlur = 12;
        var pg = g.createRadialGradient(pk.x, pk.y, 1, pk.x, pk.y, POCKET_R);
        pg.addColorStop(0, '#000000');
        pg.addColorStop(0.72, '#05070d');
        pg.addColorStop(1, '#101a2a');
        g.fillStyle = pg;
        g.beginPath(); g.arc(pk.x, pk.y, POCKET_R, 0, TAU); g.fill();
        g.restore();
        g.strokeStyle = 'rgba(255,79,216,0.7)';
        g.lineWidth = 2;
        g.beginPath(); g.arc(pk.x, pk.y, POCKET_R - 1, 0, TAU); g.stroke();
        g.strokeStyle = 'rgba(77,232,255,0.25)';
        g.lineWidth = 4;
        g.beginPath(); g.arc(pk.x, pk.y, POCKET_R + 3, 0, TAU); g.stroke();
      }

      return cvs;
    }

    /* ---------------- 3-8. 공 · 랙 ---------------- */
    function makeBall(num, x, y) {
      return {
        num: num,
        x: x, y: y, vx: 0, vy: 0,
        r: BR,
        isCue: num === 0,
        stripe: num >= 9,
        color: num === 0 ? '#f2f8ff' : (NUM_COLOR[num] || '#dddddd'),
        active: true,
        potting: false,
        potT: 0,
        px: 0, py: 0,
        trail: [],
        rot: rnd(0, TAU),
        spin: rnd(-2, 2),
        trick: false,
        hitT: 0
      };
    }

    function rackPositions() {
      var list = [];
      var nums = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];
      var positions = [];
      var x0 = CX, y0 = 300;
      var dx = BR * 2.08;
      var dy = dx * 0.87;
      for (var row = 0; row < 5; row++) {
        for (var i = 0; i <= row; i++) {
          positions.push({ x: x0 + (i - row / 2) * dx, y: y0 + row * dy });
        }
      }
      /* 8볼은 3번째 줄 가운데 */
      var eightIdx = 3 + 1; /* row2 의 가운데(index 1) */
      var order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
      for (var s = order.length - 1; s > 0; s--) {
        var j = rndi(0, s);
        var tmp = order[s]; order[s] = order[j]; order[j] = tmp;
      }
      var out = [];
      var k = 0;
      for (var p = 0; p < positions.length; p++) {
        var num = (p === eightIdx) ? 8 : nums[order[k++]];
        out.push({ num: num, x: positions[p].x, y: positions[p].y });
      }
      return out;
    }

    function newRack(resetCue) {
      balls.length = 0;
      cue = makeBall(0, CUE_HOME.x, CUE_HOME.y);
      balls.push(cue);
      var rp = rackPositions();
      for (var i = 0; i < rp.length; i++) {
        balls.push(makeBall(rp[i].num, rp[i].x, rp[i].y));
      }
      chooseTrickBall();
      if (resetCue) {
        cue.x = CUE_HOME.x; cue.y = CUE_HOME.y;
        cue.vx = 0; cue.vy = 0;
      }
      parts.length = 0;
      rings.length = 0;
    }

    function chooseTrickBall() {
      var cands = [];
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (b.isCue || b.num === 8 || !b.active) { continue; }
        cands.push(b);
      }
      for (var k = 0; k < balls.length; k++) { balls[k].trick = false; }
      if (!cands.length) { trickNum = 0; return; }
      var t = pick(cands);
      t.trick = true;
      trickNum = t.num;
    }

    /* ---------------- 3-9. 이펙트 헬퍼 ---------------- */
    function burst(x, y, color, n, spd, dir) {
      var base = (dir == null) ? rnd(0, TAU) : dir;
      for (var i = 0; i < n; i++) {
        if (parts.length > 320) { parts.shift(); }
        var a = base + rnd(-0.7, 0.7) * (dir == null ? 3.2 : 1);
        var sp = rnd(spd * 0.32, spd);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, ttl: rnd(0.24, 0.62),
          size: rnd(1.2, 3.4),
          color: color,
          drag: 0.9
        });
      }
    }
    function addRing(x, y, color, r0, r1, ttl, w) {
      if (rings.length > 40) { rings.shift(); }
      rings.push({ x: x, y: y, r0: r0, r1: r1, life: 0, ttl: ttl || 0.4, color: color, w: w || 2 });
    }
    function addText(x, y, text, color, size, ttl, vy) {
      if (texts.length > 26) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color,
        size: size || 16, life: 0, ttl: ttl || 0.9,
        vy: vy == null ? -34 : vy
      });
    }
    function addBanner(title, sub, color, ttl) {
      banners.length = 0;
      banners.push({ title: title, sub: sub || '', color: color || C.cyan, life: 0, ttl: ttl || 1.4 });
    }
    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeDur = Math.max(shakeDur, dur || 0.24);
      shakeT = Math.max(shakeT, dur || 0.24);
    }
    function flash(col, a, dur) {
      flashCol = col || '120,240,255';
      flashA = Math.max(flashA, a || 0.3);
      flashDur = dur || 0.3;
      flashT = flashDur;
    }

    function updateFX(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.ttl) { parts.splice(i, 1); continue; }
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (var k = rings.length - 1; k >= 0; k--) {
        var r = rings[k];
        r.life += dt;
        if (r.life >= r.ttl) { rings.splice(k, 1); }
      }
      for (var t = texts.length - 1; t >= 0; t--) {
        var tx = texts[t];
        tx.life += dt;
        tx.y += tx.vy * dt;
        tx.vy *= Math.pow(0.92, dt * 60);
        if (tx.life >= tx.ttl) { texts.splice(t, 1); }
      }
      for (var b = banners.length - 1; b >= 0; b--) {
        banners[b].life += dt;
        if (banners[b].life >= banners[b].ttl) { banners.splice(b, 1); }
      }
      if (shakeT > 0) { shakeT -= dt; if (shakeT <= 0) { shakeMag = 0; } }
      if (flashT > 0) { flashT -= dt; }
      if (cueKickT > 0) { cueKickT -= dt; cueKick = Math.max(0, cueKickT / 0.16); }
    }

    /* ---------------- 3-10. 물리 ---------------- */
    function speedOf(b) { return hypot(b.vx, b.vy); }

    function anyMoving() {
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b.active || b.potting) { continue; }
        if (speedOf(b) > 3) { return true; }
      }
      return false;
    }
    function anyPotting() {
      for (var i = 0; i < balls.length; i++) {
        if (balls[i].potting) { return true; }
      }
      return false;
    }
    function allStopped() { return !anyMoving() && !anyPotting(); }

    function canShoot() {
      if (!started || paused || over || destroyed) { return false; }
      if (phase !== 'play') { return false; }
      if (shotsLeft <= 0) { return false; }
      if (shotLive) { return false; }
      if (!cue || !cue.active || cue.potting) { return false; }
      return allStopped();
    }

    function pocketNear(x, y, pad) {
      var best = null, bd = 1e9;
      for (var i = 0; i < POCKETS.length; i++) {
        var d = hypot(x - POCKETS[i].x, y - POCKETS[i].y);
        if (d < bd) { bd = d; best = POCKETS[i]; }
      }
      if (bd <= (pad || POCKET_R * 0.92)) { return best; }
      return null;
    }

    function wallHit(b, side, sp) {
      var col = side === 'x' ? C.cyan : C.pink;
      addRing(b.x, b.y, col, 4, 26, 0.3, 1.8);
      burst(b.x, b.y, col, 4, 130);
      if (sp > 160) { SFX.rail(sp); }
      if (sp > 900) { shake(2.6, 0.12); }
    }

    function collideBalls() {
      for (var i = 0; i < balls.length; i++) {
        var a = balls[i];
        if (!a.active || a.potting) { continue; }
        for (var j = i + 1; j < balls.length; j++) {
          var b = balls[j];
          if (!b.active || b.potting) { continue; }
          var dx = b.x - a.x;
          var dy = b.y - a.y;
          var d2 = dx * dx + dy * dy;
          var min = a.r + b.r;
          if (d2 >= min * min || d2 < 0.0001) { continue; }
          var d = Math.sqrt(d2);
          var nx = dx / d, ny = dy / d;
          var overlap = min - d;
          a.x -= nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.y += ny * overlap * 0.5;

          var rvx = b.vx - a.vx;
          var rvy = b.vy - a.vy;
          var vn = rvx * nx + rvy * ny;
          if (vn >= 0) { continue; }
          var imp = -(1 + BALL_E) * vn * 0.5;
          a.vx -= imp * nx;
          a.vy -= imp * ny;
          b.vx += imp * nx;
          b.vy += imp * ny;

          var power = Math.abs(vn);
          if (power > 45) {
            var mx = a.x + nx * a.r;
            var my = a.y + ny * a.r;
            addRing(mx, my, power > 700 ? C.gold : C.cyan2, 2, 8 + power * 0.016, 0.22, 1.4);
            burst(mx, my, power > 700 ? C.gold2 : C.cyan2, power > 700 ? 8 : 4, 90 + power * 0.12);
            a.hitT = 0.1; b.hitT = 0.1;
            if (power > 70) { SFX.click(power); }
            if (power > 900) { shake(2.8, 0.12); }
          }
        }
      }
    }

    function stepPhysics(dt) {
      var maxSp = 0;
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (b.active && !b.potting) { maxSp = Math.max(maxSp, speedOf(b)); }
      }
      var steps = clamp(Math.ceil(maxSp * dt / 4), 1, 8);
      var h = dt / steps;
      for (var s = 0; s < steps; s++) {
        for (var k = 0; k < balls.length; k++) {
          var ball = balls[k];
          if (!ball.active || ball.potting) { continue; }

          /* 적분 */
          ball.x += ball.vx * h;
          ball.y += ball.vy * h;

          /* 구름 저항 */
          var sp = speedOf(ball);
          if (sp > 0) {
            var ns = sp - FRICTION * h;
            if (ns < 7) { ball.vx = 0; ball.vy = 0; }
            else { ball.vx *= ns / sp; ball.vy *= ns / sp; }
          }
          /* 회전 연출 */
          ball.rot += ball.spin * h * (0.4 + sp / 900);

          /* 포켓 */
          var pk = pocketNear(ball.x, ball.y, POCKET_R * 0.9);
          if (pk) { potBall(ball, pk); continue; }

          /* 쿠션 */
          if (ball.x < L + ball.r) {
            ball.x = L + ball.r;
            if (ball.vx < 0) { wallHit(ball, 'x', -ball.vx); ball.vx = -ball.vx * WALL_E; ball.vy *= 0.985; }
          } else if (ball.x > R - ball.r) {
            ball.x = R - ball.r;
            if (ball.vx > 0) { wallHit(ball, 'x', ball.vx); ball.vx = -ball.vx * WALL_E; ball.vy *= 0.985; }
          }
          if (ball.y < T + ball.r) {
            ball.y = T + ball.r;
            if (ball.vy < 0) { wallHit(ball, 'y', -ball.vy); ball.vy = -ball.vy * WALL_E; ball.vx *= 0.985; }
          } else if (ball.y > B - ball.r) {
            ball.y = B - ball.r;
            if (ball.vy > 0) { wallHit(ball, 'y', ball.vy); ball.vy = -ball.vy * WALL_E; ball.vx *= 0.985; }
          }

          /* 속도 상한 */
          var cap = speedOf(ball);
          if (cap > MAX_SPEED) { ball.vx *= MAX_SPEED / cap; ball.vy *= MAX_SPEED / cap; }
        }
        collideBalls();
      }

      /* 잔상 트레일 */
      for (var t = 0; t < balls.length; t++) {
        var bb = balls[t];
        if (!bb.active || bb.potting) { continue; }
        if (speedOf(bb) > 220) {
          bb.trail.push({ x: bb.x, y: bb.y });
          if (bb.trail.length > 9) { bb.trail.shift(); }
        } else if (bb.trail.length) {
          bb.trail.shift();
        }
      }
    }

    /* ---------------- 3-11. 포켓 · 득점 ---------------- */
    function potBall(b, pk) {
      if (!b.active || b.potting) { return; }
      b.potting = true;
      b.potT = 0;
      b.px = pk.x;
      b.py = pk.y;
      b.vx = 0; b.vy = 0;
      b.trail.length = 0;
      SFX.pocket();
      addRing(pk.x, pk.y, C.pink, 6, 34, 0.45, 3);
      burst(pk.x, pk.y, C.pink2, 12, 190);

      if (b.isCue) {
        /* SCRATCH */
        shotsLeft = Math.max(0, shotsLeft - 1);
        combo = 0;
        potStreak = 0;
        addText(CX, (T + B) * 0.55, 'SCRATCH  -1 SHOT', C.red, 17, 1.1);
        addBanner('SCRATCH', '수구를 넣었습니다 · 샷 -1', C.red, 1.2);
        SFX.foul();
        shake(4, 0.26);
        flash('255,84,112', 0.2, 0.3);
        return;
      }

      if (b.num === 8) {
        var others = 0;
        for (var i = 0; i < balls.length; i++) {
          var o = balls[i];
          if (o.active && !o.potting && !o.isCue && o.num !== 8) { others++; }
        }
        if (others > 0) {
          /* EARLY 8 FOUL */
          shotsLeft = Math.max(0, shotsLeft - 1);
          combo = 0;
          potStreak = 0;
          SFX.foul();
          shake(5, 0.3);
          flash('255,84,112', 0.24, 0.32);
          addText(CX, (T + B) * 0.5, 'FOUL · 8 EARLY', C.red, 19, 1.2);
          addBanner('FOUL', '8볼을 먼저 넣었습니다 · 샷 -1', C.red, 1.4);
          b.potting = false;
          b.potT = 0;
          b.active = true;
          b.x = CX; b.y = (T + B) * 0.5;
          b.vx = 0; b.vy = 0;
          return;
        }
        /* 랙 클리어 */
        var mult0 = Math.min(2.5, 1 + Math.min(combo, 15) * 0.1);
        var base0 = 300;
        var gain0 = Math.round(base0 * mult0 * (feverT > 0 ? 2 : 1));
        score += gain0;
        potsTotal++;
        combo++;
        potsThisShot++;
        if (combo > maxCombo) { maxCombo = combo; }
        addText(pk.x, pk.y - 26, '+' + fmt(gain0), C.gold, 22, 1.1);
        rackClear();
        return;
      }

      /* 일반 볼 */
      var base = b.stripe ? 150 : 100;
      var mult = Math.min(2.5, 1 + Math.min(combo, 15) * 0.1);
      var gain = Math.round(base * mult * (feverT > 0 ? 2 : 1));
      score += gain;
      potsTotal++;
      potsThisShot++;
      combo++;
      potStreak++;
      if (combo > maxCombo) { maxCombo = combo; }
      if (combo >= 2) { SFX.combo(combo); } else { SFX.click(900); }

      addText(b.x, b.y - 18, '+' + fmt(gain), b.trick ? C.gold : C.cyan2, b.trick ? 22 : 18, 1.0);
      if (mult > 1.02) {
        addText(b.x, b.y + 6, 'x' + mult.toFixed(1) + (feverT > 0 ? ' · FEVER' : ''), C.pink2, 12, 1.0);
      }
      if (b.trick) {
        score += 500;
        shotsLeft += 2;
        SFX.trick();
        addBanner('\uD83C\uDFAF TRICK SHOT!', '+500점 · 샷 +2', C.gold, 1.5);
        addRing(b.x, b.y, C.gold, 8, 88, 0.6, 3.4);
        burst(b.x, b.y, C.gold, 26, 420);
        flash('255,212,92', 0.26, 0.3);
        shake(6, 0.3);
        b.trick = false;
        chooseTrickBall();
      }
      if (potStreak >= 3) { potStreak = 0; startFever(); }
      else if (potStreak === 2) { addText(b.x, b.y - 40, 'STREAK 2/3', C.gold2, 12, 0.8); }
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverBannerT = 1.8;
      SFX.fever();
      addBanner('\uD83D\uDD25 BREAK FEVER', '10초간 점수 2배 · 가이드 연장', C.gold, 1.8);
      shake(8, 0.4);
      flash('255,212,92', 0.4, 0.42);
      for (var i = 0; i < POCKETS.length; i++) {
        addRing(POCKETS[i].x, POCKETS[i].y, C.gold, 4, 54, 0.7, 3);
      }
      burst(CX, (T + B) * 0.5, C.gold, 36, 520);
    }

    function rackClear() {
      if (phase === 'clear' || over) { return; }
      phase = 'clear';
      rackT = 1.6;
      score += 1000;
      shotsLeft += 3;
      rackIndex++;
      SFX.clear();
      addBanner('RACK ' + rackIndex + ' CLEAR', '+1,000점 · 샷 +3', C.lime, 1.8);
      addRing(CX, (T + B) * 0.5, C.lime, 30, 420, 0.9, 3.4);
      flash('141,255,192', 0.26, 0.4);
      shake(5, 0.34);
      for (var i = 0; i < balls.length; i++) {
        if (balls[i].active && !balls[i].isCue) { burst(balls[i].x, balls[i].y, C.lime, 5, 180); }
      }
    }

    function afterShot() {
      if (potsThisShot === 0) {
        combo = 0;
        potStreak = 0;
      }
      potsThisShot = 0;
      if (shotsLeft <= 0) { endRun(); return; }
      if (phase === 'clear') { return; }
    }

    function reportScore(force) {
      var v = Math.round(score);
      if (!force && v === lastReported) { return; }
      if (!force) {
        if (reportT > 0) { return; }
        reportT = 0.4;
      }
      lastReported = v;
      if (typeof A.setBest === 'function') {
        try { A.setBest(v); } catch (e) { }
      }
    }

    /* ---------------- 3-12. 조준 가이드 ---------------- */
    function castRay(ox, oy, dx, dy) {
      var bestT = 3000;
      var type = null, target = null, nx = 0, ny = 0;
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b.active || b.potting || b === cue) { continue; }
        var ex = b.x - ox;
        var ey = b.y - oy;
        var proj = ex * dx + ey * dy;
        if (proj <= 0) { continue; }
        var perp2 = ex * ex + ey * ey - proj * proj;
        var rr = b.r * 2;
        if (perp2 >= rr * rr) { continue; }
        var t = proj - Math.sqrt(rr * rr - perp2);
        if (t > 0.5 && t < bestT) { bestT = t; type = 'ball'; target = b; }
      }
      var cand = [];
      if (dx > 0.0001) { cand.push({ t: (R - BR - ox) / dx, nx: -1, ny: 0 }); }
      if (dx < -0.0001) { cand.push({ t: (L + BR - ox) / dx, nx: 1, ny: 0 }); }
      if (dy > 0.0001) { cand.push({ t: (B - BR - oy) / dy, nx: 0, ny: -1 }); }
      if (dy < -0.0001) { cand.push({ t: (T + BR - oy) / dy, nx: 0, ny: 1 }); }
      for (var c = 0; c < cand.length; c++) {
        var cc = cand[c];
        if (!(cc.t > 0.5) || cc.t >= bestT) { continue; }
        var hx = ox + dx * cc.t;
        var hy = oy + dy * cc.t;
        if (hx < L + BR - 0.6 || hx > R - BR + 0.6) { continue; }
        if (hy < T + BR - 0.6 || hy > B - BR + 0.6) { continue; }
        bestT = cc.t; type = 'wall'; nx = cc.nx; ny = cc.ny; target = null;
      }
      return { t: bestT, x: ox + dx * bestT, y: oy + dy * bestT, type: type, ball: target, nx: nx, ny: ny };
    }

    function drawGuide() {
      if (!canShoot() || !cue) { return; }
      var ox = cue.x, oy = cue.y;
      var dx = Math.cos(aimAngle), dy = Math.sin(aimAngle);
      var fever = feverT > 0;
      var hit = castRay(ox, oy, dx, dy);
      var hx = hit.x, hy = hit.y;
      var dist = hypot(hx - ox, hy - oy);
      if (dist > 1200) { dist = 1200; }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      /* 1차 조준선 */
      ctx.strokeStyle = fever ? 'rgba(255,212,92,' + (0.85) + ')' : 'rgba(200,250,255,0.62)';
      ctx.lineWidth = fever ? 2.6 : 1.9;
      ctx.setLineDash([9, 7]);
      ctx.lineDashOffset = -(tGlobal * 60) % 16;
      ctx.beginPath();
      ctx.moveTo(ox + dx * (BR + 2), oy + dy * (BR + 2));
      ctx.lineTo(ox + dx * dist, oy + dy * dist);
      ctx.stroke();
      ctx.setLineDash([]);

      if (hit.type === 'ball' && hit.ball) {
        var b = hit.ball;
        /* 고스트볼 */
        ctx.strokeStyle = fever ? 'rgba(255,212,92,0.95)' : 'rgba(200,250,255,0.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(hx, hy, BR, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(200,250,255,0.1)';
        ctx.fill();

        /* 목적구 진행선 */
        var odx = b.x - hx, ody = b.y - hy;
        var od = hypot(odx, ody) || 1;
        odx /= od; ody /= od;
        var oh = castRay(b.x, b.y, odx, ody);
        var olen = Math.min(oh.t, 150);
        ctx.strokeStyle = 'rgba(255,79,216,0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x + odx * (BR + 2), b.y + ody * (BR + 2));
        ctx.lineTo(b.x + odx * olen, b.y + ody * olen);
        ctx.stroke();
        /* 화살촉 */
        var tipx = b.x + odx * olen, tipy = b.y + ody * olen;
        ctx.fillStyle = 'rgba(255,79,216,0.85)';
        ctx.beginPath();
        ctx.moveTo(tipx, tipy);
        ctx.lineTo(tipx - odx * 8 - ody * 4, tipy - ody * 8 + odx * 4);
        ctx.lineTo(tipx - odx * 8 + ody * 4, tipy - ody * 8 - odx * 4);
        ctx.closePath(); ctx.fill();
      } else if (hit.type === 'wall') {
        /* 쿠션 반사각 */
        var rdx = dx - 2 * (dx * hit.nx + dy * hit.ny) * hit.nx;
        var rdy = dy - 2 * (dx * hit.nx + dy * hit.ny) * hit.ny;
        var seg = fever ? 260 : 170;
        var hit2 = castRay(hx + rdx * 0.6, hy + rdy * 0.6, rdx, rdy);
        var segLen = Math.min(seg, hit2.t + 0.6);
        ctx.strokeStyle = fever ? 'rgba(255,212,92,0.55)' : 'rgba(77,232,255,0.45)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + rdx * segLen, hy + rdy * segLen);
        ctx.stroke();
        ctx.setLineDash([]);

        /* 피버: 2차 반사까지 */
        if (fever && hit2.type === 'wall') {
          var r2x = rdx - 2 * (rdx * hit2.nx + rdy * hit2.ny) * hit2.nx;
          var r2y = rdy - 2 * (rdx * hit2.nx + rdy * hit2.ny) * hit2.ny;
          ctx.strokeStyle = 'rgba(255,212,92,0.3)';
          ctx.setLineDash([4, 9]);
          ctx.beginPath();
          ctx.moveTo(hit2.x, hit2.y);
          ctx.lineTo(hit2.x + r2x * 200, hit2.y + r2y * 200);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
      ctx.restore();
    }

    /* ---------------- 3-13. 그리기 ---------------- */
    function drawBall(b, ghost) {
      var scale = 1;
      var x = b.x, y = b.y;
      if (b.potting) {
        var k = clamp(b.potT / 0.36, 0, 1);
        scale = Math.max(0.12, 1 - k * 0.92);
        x = lerp(b.x, b.px, k * k);
        y = lerp(b.y, b.py, k * k);
      }
      var r = b.r * scale * (ghost ? 0.6 : 1);

      if (!ghost && b.trail.length > 1) {
        for (var t = 0; t < b.trail.length; t++) {
          var tp = b.trail[t];
          var a = (t / b.trail.length) * 0.22;
          ctx.fillStyle = 'rgba(120,220,255,' + a.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, b.r * (0.35 + 0.55 * t / b.trail.length), 0, TAU);
          ctx.fill();
        }
      }

      ctx.save();
      ctx.shadowColor = b.isCue ? 'rgba(200,250,255,0.85)' : 'rgba(77,232,255,0.65)';
      ctx.shadowBlur = b.isCue ? 12 : 9;

      /* 본체 */
      if (b.stripe && !b.isCue) {
        var wg = ctx.createRadialGradient(x - r * 0.34, y - r * 0.36, r * 0.1, x, y, r);
        wg.addColorStop(0, '#ffffff');
        wg.addColorStop(0.72, '#e8f4ff');
        wg.addColorStop(1, '#9fb6cc');
        ctx.fillStyle = wg;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();

        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, r * 0.99, 0, TAU); ctx.clip();
        var band = ctx.createLinearGradient(x - r, y, x + r, y);
        band.addColorStop(0, 'rgba(0,0,0,0.42)');
        band.addColorStop(0.42, b.color);
        band.addColorStop(1, 'rgba(0,0,0,0.4)');
        ctx.fillStyle = band;
        ctx.fillRect(x - r, y - r * 0.52, r * 2, r * 1.04);
        ctx.restore();
      } else {
        var bg = ctx.createRadialGradient(x - r * 0.36, y - r * 0.4, r * 0.08, x, y, r * 1.02);
        if (b.isCue) {
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(0.55, '#f2fbff');
          bg.addColorStop(1, '#9db6c8');
        } else {
          bg.addColorStop(0, 'rgba(255,255,255,0.95)');
          bg.addColorStop(0.24, b.color);
          bg.addColorStop(1, 'rgba(4,8,18,0.92)');
        }
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }

      /* 테두리 */
      ctx.strokeStyle = b.isCue ? 'rgba(200,250,255,0.9)' : 'rgba(4,10,18,0.55)';
      ctx.lineWidth = Math.max(0.8, r * 0.09);
      ctx.beginPath(); ctx.arc(x, y, r * 0.96, 0, TAU); ctx.stroke();

      /* 하이라이트 */
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(x - r * 0.34, y - r * 0.36, r * 0.2, 0, TAU);
      ctx.fill();

      /* 번호 */
      if (!b.isCue && r > 4) {
        ctx.fillStyle = '#f7fbff';
        ctx.beginPath(); ctx.arc(x, y, r * 0.46, 0, TAU); ctx.fill();
        ctx.fillStyle = '#0a0f1a';
        ctx.font = '800 ' + Math.max(6, Math.round(r * 0.72)) + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(b.num), x, y + 0.5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
      }

      /* 트릭 표식 */
      if (b.trick && !ghost) {
        var pulse = 0.5 + 0.5 * Math.sin(tGlobal * 4.4);
        ctx.strokeStyle = 'rgba(255,212,92,' + (0.55 + pulse * 0.45).toFixed(2) + ')';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -tGlobal * 24;
        ctx.beginPath(); ctx.arc(x, y, r + 5 + pulse * 2.4, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    function drawCue() {
      if (!cue || !cue.active || cue.potting) { return; }
      var ang = aimAngle;
      var pull = 14 + aimPower * 46;
      if (!canShoot()) { pull = 14; }
      if (cueKickT > 0) { pull = 14 - 20 * cueKick; }
      var bx = cue.x - Math.cos(ang) * (BR + pull);
      var by = cue.y - Math.sin(ang) * (BR + pull);
      var len = 150;
      var tx = bx - Math.cos(ang) * len;
      var ty = by - Math.sin(ang) * len;

      ctx.save();
      ctx.lineCap = 'round';
      /* 프레임 밖(HUD·파워 게이지)으로 삐져나가지 않게 클립 */
      roundRect(ctx, L - 16, T - 16, (R - L) + 32, (B - T) + 32, 19);
      ctx.clip();
      /* 그림자 */
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(bx + 2, by + 3); ctx.lineTo(tx + 2, ty + 3); ctx.stroke();
      /* 큐대 */
      var cg = ctx.createLinearGradient(bx, by, tx, ty);
      cg.addColorStop(0, '#fff2b0');
      cg.addColorStop(0.16, '#ffd45c');
      cg.addColorStop(0.55, '#c98a2e');
      cg.addColorStop(1, '#3a2410');
      ctx.strokeStyle = cg;
      ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      /* 팁 */
      ctx.strokeStyle = 'rgba(200,250,255,0.95)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - Math.cos(ang) * 5, by - Math.sin(ang) * 5);
      ctx.stroke();
      ctx.restore();
    }

    function drawScene() {
      if (backdrop) {
        ctx.drawImage(backdrop, 0, 0);
      } else {
        ctx.fillStyle = '#04060f';
        ctx.fillRect(0, 0, VW, VH);
      }

      /* 피버 오라 */
      if (feverT > 0) {
        var fa = 0.3 + 0.18 * Math.sin(tGlobal * 7);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,212,92,' + fa.toFixed(3) + ')';
        ctx.lineWidth = 8;
        roundRect(ctx, L - 6, T - 6, (R - L) + 12, (B - T) + 12, 16);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,79,216,' + (fa * 0.7).toFixed(3) + ')';
        ctx.lineWidth = 3;
        roundRect(ctx, L - 2, T - 2, (R - L) + 4, (B - T) + 4, 14);
        ctx.stroke();
        ctx.restore();
      }

      /* 포켓 펄스 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var p = 0; p < POCKETS.length; p++) {
        var pk = POCKETS[p];
        var pa = 0.08 + 0.06 * Math.sin(tGlobal * 2.4 + p);
        var pg = ctx.createRadialGradient(pk.x, pk.y, 2, pk.x, pk.y, POCKET_R * 2.2);
        pg.addColorStop(0, 'rgba(255,79,216,' + pa.toFixed(3) + ')');
        pg.addColorStop(1, 'rgba(255,79,216,0)');
        ctx.fillStyle = pg;
        ctx.beginPath(); ctx.arc(pk.x, pk.y, POCKET_R * 2.2, 0, TAU); ctx.fill();
      }
      ctx.restore();

      drawGuide();

      /* 공 */
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b.active) { continue; }
        drawBall(b, false);
      }

      drawCue();

      /* 파티클 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var k = 0; k < parts.length; k++) {
        var pt = parts[k];
        var a = 1 - pt.life / pt.ttl;
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.3 + a * 0.8), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (var r = 0; r < rings.length; r++) {
        var rg = rings[r];
        var rk = 1 - rg.life / rg.ttl;
        ctx.globalAlpha = Math.max(0, rk * 0.9);
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(0.6, rg.w * rk);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, lerp(rg.r0, rg.r1, 1 - rk), 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 텍스트 팝업 */
      for (var t = 0; t < texts.length; t++) {
        var tx = texts[t];
        var ta = 1 - tx.life / tx.ttl;
        ctx.save();
        ctx.globalAlpha = Math.max(0, ta);
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.4;
        ctx.strokeStyle = 'rgba(4,6,15,0.85)';
        ctx.strokeText(tx.text, tx.x, tx.y);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }

      /* 배너 */
      for (var bn = 0; bn < banners.length; bn++) {
        var bd = banners[bn];
        var bk = bd.life / bd.ttl;
        var alpha = bk < 0.14 ? bk / 0.14 : (bk > 0.74 ? (1 - bk) / 0.26 : 1);
        var scale = 1 + (1 - Math.min(1, bk / 0.14)) * 0.22;
        ctx.save();
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.translate(CX, (T + B) * 0.66);
        ctx.scale(scale, scale);
        ctx.textAlign = 'center';
        ctx.font = '900 29px ' + FONT;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(4,6,15,0.8)';
        ctx.strokeText(bd.title, 0, 0);
        ctx.shadowColor = bd.color;
        ctx.shadowBlur = 22;
        ctx.fillStyle = bd.color;
        ctx.fillText(bd.title, 0, 0);
        if (bd.sub) {
          ctx.shadowBlur = 0;
          ctx.font = '700 14px ' + FONT;
          ctx.fillStyle = 'rgba(238,249,255,0.92)';
          ctx.fillText(bd.sub, 0, 26);
        }
        ctx.restore();
      }
    }

    function drawHud() {
      /* 점수 */
      ctx.save();
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(159,216,232,0.9)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', 24, 34);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '900 34px ' + FONT;
      ctx.shadowColor = 'rgba(77,232,255,0.6)';
      ctx.shadowBlur = 16;
      ctx.fillText(fmt(score), 22, 68);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(159,216,232,0.72)';
      ctx.font = '700 10.5px ' + FONT;
      ctx.fillText('BEST ' + fmt(Math.max(bestScore, score)), 24, 86);

      /* 샷 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(159,216,232,0.9)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SHOTS', 456, 34);
      ctx.fillStyle = shotsLeft > 3 ? '#c8faff' : '#ff8fa6';
      ctx.font = '900 30px ' + FONT;
      ctx.shadowColor = shotsLeft > 3 ? 'rgba(77,232,255,0.55)' : 'rgba(255,84,112,0.7)';
      ctx.shadowBlur = 14;
      ctx.fillText(String(shotsLeft), 456, 66);
      ctx.shadowBlur = 0;

      /* 콤보 */
      if (combo > 1) {
        var mult = Math.min(2.5, 1 + Math.min(combo, 15) * 0.1);
        ctx.fillStyle = '#ffb8f0';
        ctx.font = '800 13px ' + FONT;
        ctx.fillText('COMBO ×' + mult.toFixed(1), 456, 88);
      }

      /* 트릭 칩 */
      ctx.textAlign = 'left';
      var chipW = 132, chipH = 24;
      ctx.fillStyle = 'rgba(255,212,92,0.12)';
      roundRect(ctx, 22, 98, chipW, chipH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,212,92,0.45)';
      ctx.lineWidth = 1;
      roundRect(ctx, 22, 98, chipW, chipH, 12);
      ctx.stroke();
      ctx.fillStyle = '#ffd45c';
      ctx.font = '800 11.5px ' + FONT;
      ctx.fillText('\uD83C\uDFAF TRICK ' + (trickNum ? trickNum + '번 볼' : '—'), 32, 114);
      ctx.restore();

      /* 피버 게이지 */
      if (phase === 'play' || feverT > 0) {
        var gx = 172, gy = 103, gw = 284, gh = 13;
        ctx.save();
        ctx.fillStyle = 'rgba(10,20,34,0.8)';
        roundRect(ctx, gx, gy, gw, gh, 6.5);
        ctx.fill();
        var ratio = feverT > 0 ? (feverT / FEVER_TIME) : (potStreak / 3);
        var col = feverT > 0 ? C.gold : C.cyan;
        if (ratio > 0) {
          ctx.fillStyle = col;
          ctx.shadowColor = col;
          ctx.shadowBlur = 12;
          roundRect(ctx, gx + 1, gy + 1, Math.max(3, (gw - 2) * clamp(ratio, 0, 1)), gh - 2, 5.5);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.fillStyle = feverT > 0 ? '#150d02' : 'rgba(238,249,255,0.8)';
        ctx.font = '800 9px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText(feverT > 0 ? ('\uD83D\uDD25 FEVER ' + feverT.toFixed(1) + 's') : ('POT STREAK ' + potStreak + '/3'),
          gx + gw / 2, gy + 10);
        ctx.restore();
      }

      /* 파워 게이지 (조준 중) */
      if (canShoot() || aiming) {
        var px = 76, py = 796, pw = 328, ph = 12;
        ctx.save();
        ctx.fillStyle = 'rgba(8,14,26,0.85)';
        roundRect(ctx, px, py, pw, ph, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(77,232,255,0.35)';
        ctx.lineWidth = 1;
        roundRect(ctx, px, py, pw, ph, 6);
        ctx.stroke();
        var pwg = ctx.createLinearGradient(px, 0, px + pw, 0);
        pwg.addColorStop(0, '#4de8ff');
        pwg.addColorStop(0.55, '#8dffc0');
        pwg.addColorStop(1, '#ff4fd8');
        ctx.fillStyle = pwg;
        roundRect(ctx, px + 1, py + 1, Math.max(3, (pw - 2) * clamp(aimPower, 0, 1)), ph - 2, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(200,250,255,0.8)';
        ctx.font = '800 8.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('POWER ' + Math.round(aimPower * 100) + '%', px + pw / 2, py - 5);
        ctx.restore();
      }

      /* 힌트 */
      if (hintT > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(hintT, 0, 1) * 0.9;
        ctx.fillStyle = 'rgba(200,250,255,0.9)';
        ctx.font = '700 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('당구대를 드래그해 조준 · 놓으면 샷', CX, 830);
        ctx.restore();
      }

      /* 플래시 */
      if (flashT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(' + flashCol + ',' + (flashA * (flashT / flashDur)).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
    }

    function draw() {
      ctx.save();
      if (shakeT > 0) {
        var m = shakeMag * (shakeT / shakeDur);
        ctx.translate(rnd(-m, m), rnd(-m, m));
      }
      drawScene();
      ctx.restore();
      drawHud();
    }

    /* ---------------- 3-14. 루프 ---------------- */
    function update(dt) {
      if (reportT > 0) { reportT -= dt; }
      if (feverT > 0) {
        feverT -= dt;
        if (feverT <= 0) {
          feverT = 0;
          addText(CX, (T + B) * 0.3, 'FEVER OVER', C.steel, 13, 1.0);
        }
      }
      if (hintT > 0) { hintT -= dt; }
      if (rackT > 0) {
        rackT -= dt;
        if (rackT <= 0 && phase === 'clear') {
          phase = 'play';
          newRack(true);
          addBanner('NEW RACK', '샷 ' + shotsLeft + '개 남음', C.cyan, 1.2);
        }
      }

      /* 포켓 애니메이션 */
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!b.potting) { continue; }
        b.potT += dt;
        if (b.potT >= 0.36) {
          b.potting = false;
          b.potT = 0;
          b.active = false;
          if (b.isCue) {
            b.active = true;
            b.x = CUE_HOME.x;
            b.y = CUE_HOME.y;
            b.vx = 0; b.vy = 0;
            b.trail.length = 0;
            addRing(CUE_HOME.x, CUE_HOME.y, C.cyan, 6, 40, 0.4, 2);
          }
        }
      }

      if (anyMoving()) { stepPhysics(dt); }

      if (shotLive && !anyMoving() && !anyPotting()) {
        settleT += dt;
        if (settleT > 0.28) {
          settleT = 0;
          shotLive = false;
          afterShot();
        }
      }

      /* 실시간 최고 기록 보고 */
      if (feverT <= 0 && reportT <= 0 && score !== lastReported) { reportScore(false); }

      updateFX(dt);
    }

    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;
      tGlobal += rdt;

      fpsFrames++;
      fpsAcc += rdt;
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsFrames = 0;
        fpsAcc = 0;
      }

      if (paused) { return; }
      update(rdt);
      draw();
    }

    /* ---------------- 3-15. 입력 ---------------- */
    function updateAim(px, py) {
      if (!cue) { return; }
      var dx = px - cue.x;
      var dy = py - cue.y;
      var d = hypot(dx, dy);
      if (d < 6) { return; }
      aimAngle = Math.atan2(dy, dx);
      aimPower = clamp((d - 46) / 210, 0.1, 1);
    }

    function onPointerDown(e) {
      if (!canShoot()) { return; }
      if (e && e.preventDefault) { e.preventDefault(); }
      SFX.unlock();
      var p = toVirtual(e.clientX, e.clientY);
      aiming = true;
      hintT = 0;
      updateAim(p.x, p.y);
      SFX.ui();
      try { if (canvas.setPointerCapture && e.pointerId !== undefined) { canvas.setPointerCapture(e.pointerId); } } catch (err) { }
    }

    function onPointerMove(e) {
      if (!aiming || paused || over) { return; }
      if (e && e.preventDefault) { e.preventDefault(); }
      var p = toVirtual(e.clientX, e.clientY);
      updateAim(p.x, p.y);
    }

    function onPointerUp(e) {
      if (!aiming) { return; }
      aiming = false;
      if (paused || over) { return; }
      try { if (canvas.releasePointerCapture && e && e.pointerId !== undefined) { canvas.releasePointerCapture(e.pointerId); } } catch (err) { }
      fire();
    }

    function onPointerCancel() { aiming = false; }

    function onKeyDown(e) {
      if (!started || paused || over || destroyed) { return; }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
        aimAngle -= 0.035; e.preventDefault();
      } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
        aimAngle += 0.035; e.preventDefault();
      } else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        aimPower = clamp(aimPower + 0.04, 0.1, 1); e.preventDefault();
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        aimPower = clamp(aimPower - 0.04, 0.1, 1); e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        e.preventDefault();
        if (e.repeat) { return; }
        fire();
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && !paused) {
        setPaused(true);
      }
    }

    /* ---------------- 3-16. 샷 ---------------- */
    function fire(angle, power) {
      if (!canShoot()) { return false; }
      var ang = (typeof angle === 'number') ? angle : aimAngle;
      var pw = clamp((typeof power === 'number') ? power : aimPower, 0.1, 1);
      if (cue.potting) { return false; }
      var sp = 420 + pw * 1420;
      cue.vx = Math.cos(ang) * sp;
      cue.vy = Math.sin(ang) * sp;
      cue.spin = rnd(-3, 3);
      shotsLeft = Math.max(0, shotsLeft - 1);
      shotsTaken++;
      potsThisShot = 0;
      shotLive = true;
      settleT = 0;
      cueKickT = 0.16;
      SFX.cue(pw);
      burst(cue.x + Math.cos(ang) * BR, cue.y + Math.sin(ang) * BR, C.cyan2, 8, 200, ang);
      addRing(cue.x, cue.y, C.cyan, 6, 26, 0.26, 2);
      shake(2.2 + pw * 3.4, 0.16);
      aiming = false;
      return true;
    }

    /* ---------------- 3-17. 시작 · 일시정지 · 정리 ---------------- */
    function resetState() {
      score = 0;
      bestScore = (typeof A.getBest === 'function') ? (Number(A.getBest()) || 0) : 0;
      shotsLeft = START_SHOTS;
      shotsTaken = 0;
      combo = 0;
      maxCombo = 0;
      potStreak = 0;
      potsTotal = 0;
      potsThisShot = 0;
      feverT = 0;
      feverBannerT = 0;
      rackIndex = 0;
      rackT = 0;
      hintT = 4.5;
      aiming = false;
      aimAngle = -Math.PI / 2;
      aimPower = 0.62;
      shotLive = false;
      settleT = 0;
      cueKickT = 0;
      cueKick = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      banners.length = 0;
      shakeT = 0; shakeMag = 0;
      flashT = 0; flashA = 0;
      lastReported = -1;
      reportT = 0;
      over = false;
      paused = false;
      phase = 'play';
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      newRack(true);
    }

    function startRun() {
      resetState();
      started = true;
      startVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
      addBanner('BREAK!', '샷 ' + shotsLeft + '개 · 랙을 모두 비우면 샷 +3', C.cyan, 1.6);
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
      overVeil.hidden = true;
      paused = false;
      started = false;
      startRun();
    }

    function endRun() {
      if (over) { return; }
      over = true;
      phase = 'over';
      aiming = false;
      reportScore(true);
      SFX.over();
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 6 + Math.round(potsTotal * 1.6) + rackIndex * 5);
        try { A.addCoins(coins, '네온 포켓볼'); } catch (e) { }
      }
      overTitle.textContent = rackIndex >= 2 ? 'NEON LEGEND' : (rackIndex >= 1 ? 'RACK CLEARED' : 'RACKS DONE');
      overTitle.className = 'nb-over-title' + (rackIndex >= 1 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.potted.textContent = String(potsTotal);
      overRefs.combo.textContent = '×' + (maxCombo > 0 ? (1 + Math.min(maxCombo, 15) * 0.1).toFixed(1) : '1.0');
      overNote.textContent = '샷 ' + shotsTaken + '개 · 포팅 ' + potsTotal + '개 · 랙 ' + rackIndex + '개' +
        (isBest ? ' · NEW BEST!' : '');
      overVeil.hidden = false;
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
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
      balls.length = 0;
      parts.length = 0; rings.length = 0; texts.length = 0; banners.length = 0;
    }

    /* ---------------- 3-18. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); restart(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); restart(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    backdrop = buildBackdrop();
    resize();
    newRack(true);
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-19. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: restart,
      resize: resize,
      __qa: function () {
        var active = 0;
        for (var i = 0; i < balls.length; i++) {
          if (balls[i].active && !balls[i].isCue && !balls[i].potting) { active++; }
        }
        return {
          started: started, paused: paused, over: over, phase: phase,
          score: score, best: (typeof A.getBest === 'function') ? (Number(A.getBest()) || 0) : bestScore,
          shots: shotsLeft, taken: shotsTaken, potted: potsTotal, combo: combo, maxCombo: maxCombo,
          potStreak: potStreak, fever: Math.round(feverT * 10) / 10,
          activeBalls: active, trick: trickNum, aiming: aiming,
          angle: Math.round(aimAngle * 1000) / 1000, power: Math.round(aimPower * 100) / 100,
          moving: anyMoving(), fps: Math.round(fpsAvg)
        };
      },
      __qaStart: startRun,
      __qaShoot: function (ang, pow) { return fire(ang, pow); },
      __qaAim: function (ang, pow) {
        if (typeof ang === 'number') { aimAngle = ang; }
        if (typeof pow === 'number') { aimPower = clamp(pow, 0.1, 1); }
        aiming = true;
        return { angle: aimAngle, power: aimPower };
      },
      __qaDrop: function (num) {
        for (var i = 0; i < balls.length; i++) {
          var b = balls[i];
          if (!b.active || b.potting) { continue; }
          if (num === undefined || b.num === num || (num === 'any' && !b.isCue)) {
            var pk = pocketNear(b.x, b.y, 9999);
            potBall(b, pk);
            return { num: b.num, from: { x: Math.round(b.x), y: Math.round(b.y) } };
          }
        }
        return null;
      },
      __qaFever: function () { startFever(); return feverT; },
      __qaClearRack: function () {
        for (var i = 0; i < balls.length; i++) {
          if (balls[i].active && !balls[i].isCue && balls[i].num !== 8) {
            balls[i].active = false;
          }
        }
        var eight = null;
        for (var k = 0; k < balls.length; k++) { if (balls[k].num === 8) { eight = balls[k]; } }
        if (eight && eight.active) { potBall(eight, pocketNear(eight.x, eight.y, 9999)); }
        return phase;
      },
      __qaSmartShot: function () {
        var best = null;
        for (var i = 0; i < balls.length; i++) {
          var b = balls[i];
          if (!b.active || b.isCue || b.potting || b.num === 8) { continue; }
          for (var p = 0; p < POCKETS.length; p++) {
            var pk = POCKETS[p];
            var pdx = pk.x - b.x, pdy = pk.y - b.y;
            var pd = hypot(pdx, pdy);
            if (pd < 20) { continue; }
            pdx /= pd; pdy /= pd;
            var ghostX = b.x - pdx * BR * 2;
            var ghostY = b.y - pdy * BR * 2;
            var adx = ghostX - cue.x, ady = ghostY - cue.y;
            var ad = hypot(adx, ady);
            if (ad < 30) { continue; }
            adx /= ad; ady /= ad;
            /* 경로 방해 검사 */
            var blocked = false;
            for (var k = 0; k < balls.length; k++) {
              var o = balls[k];
              if (!o.active || o.potting || o === b || o === cue) { continue; }
              /* 수구 → 고스트볼 경로 */
              var ex = o.x - cue.x, ey = o.y - cue.y;
              var proj = ex * adx + ey * ady;
              if (proj > 0 && proj < ad) {
                var perp = Math.abs(ex * ady - ey * adx);
                if (perp < BR * 1.7) { blocked = true; break; }
              }
              /* 목적구 → 포켓 경로 */
              var ox = o.x - b.x, oy = o.y - b.y;
              var proj2 = ox * pdx + oy * pdy;
              if (proj2 > 0 && proj2 < pd) {
                var perp2 = Math.abs(ox * pdy - oy * pdx);
                if (perp2 < BR * 1.75) { blocked = true; break; }
              }
            }
            if (blocked) { continue; }
            var score2 = pd + ad * 0.4;
            if (!best || score2 < best.score) {
              best = { score: score2, angle: Math.atan2(ady, adx), power: clamp(0.4 + ad / 900, 0.42, 0.95), num: b.num };
            }
          }
        }
        if (!best) { return null; }
        aimAngle = best.angle;
        aimPower = best.power;
        if (!fire(best.angle, best.power)) { return null; }
        return best;
      },
      __qaOver: function () { shotsLeft = 0; endRun(); return over; },
      __qaCue: function () { return cue ? { x: Math.round(cue.x), y: Math.round(cue.y) } : null; },
      __qaStop: function () {
        for (var i = 0; i < balls.length; i++) { balls[i].vx = 0; balls[i].vy = 0; }
        return true;
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-billiards',
    title: '네온 포켓볼: 8볼 트릭샷',
    name: '네온 포켓볼: 8볼 트릭샷',
    icon: '\uD83C\uDFB1',
    genre: '스포츠',
    desc: '드래그로 조준과 장력을 잡고 놓으면 큐가 찔러 나가는 네온 8볼 트릭샷. 6포켓 테이블에서 쿠션 반사를 읽고 솔리드 100점·스트라이프 150점·8볼 300점을 노리세요. 연속 포팅 콤보는 최대 ×2.5, 3연속 포팅이면 🔥 BREAK FEVER 10초(점수 2배·가이드 연장). 황금 링이 감긴 트릭볼을 넣으면 +500점과 샷 2개, 랙을 모두 비우면 +1,000점과 샷 3개가 돌아옵니다.',
    accents: ['#ffd45c', '#4de8ff'],
    keywords: '당구 포켓볼 8볼 큐 큐대 공 포켓 트릭샷 조준 쿠션 콤보 피버 빌리어드 billiards pool 8ball cue pocket trick cushion break',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
