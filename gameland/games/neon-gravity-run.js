/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON GRAVITY — FLIP RUNNER  (id: neon-gravity-run)
 * ----------------------------------------------------------------------------
 *  v5.2 신작 2호 (84번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 탭(또는 Space/↑/↓) 한 번으로 천장↔바닥 중력을 반전하는 하이퍼 스피드 러너.
 *    · 네온 레이저 장벽 · 회전 톱니 · 움직이는 게이트 · 중력 이상 존을 돌파한다.
 *    · 에너지 코인을 연속 획득하면 콤보 배수 상승, 10콤보에서 ⚡ WARP OVERDRIVE
 *      (4초 무적 돌진 · 장애물 파괴 · 점수 2배).
 *    · 하트 3개. 피격 시 무적 1.2초 · 화면 흔들림 · 슬로모, 하트가 0이면 종료.
 *    · 거리와 웨이브가 오를수록 스피드와 장애물 밀도가 상승(초반 10초는 감 잡기 구간).
 *
 *  연출
 *    · 네온 코리도 정적 배경 캐시 + 패럴랙스 타워 → 60fps
 *    · 러너 잔상 · 중력 반전 충격파 · 워프 터널 링 · WebAudio 신스 효과음
 *
 *  포털 계약
 *    destroy() · pause()/resume()(입력 가드) · resize() · api.setBest 실시간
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

  var CEIL_Y = 150;                 /* 천장 트랙 윗면 */
  var FLOOR_Y = 742;                /* 바닥 트랙 윗면 */
  var RUN_X = 146;                  /* 러너 고정 x */
  var RUN_H = 48;
  var RUN_W = 28;
  var GRAV = 2650;
  var START_SPEED = 300;
  var MAX_SPEED = 900;
  var HEARTS = 3;
  var WARP_TIME = 4;
  var WARP_COMBO = 10;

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
    ink: '#04060f',
    white: '#eef9ff',
    steel: '#9fb4d8'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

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

  function rectCircle(rect, cx, cy, cr) {
    var nx = clamp(cx, rect.x, rect.x + rect.w);
    var ny = clamp(cy, rect.y, rect.y + rect.h);
    var dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy <= cr * cr;
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 반전 · 코인 · 피격 · 워프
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
          master.gain.value = 0.32;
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
      var len = Math.floor(c.sampleRate * 0.7);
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
    function burst(dur, vol, freq, delay, q) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q || 1.1;
      f.frequency.setValueAtTime(freq || 1600, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(90, (freq || 1600) * 0.3), t0 + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.16), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    }

    return {
      unlock: function () { ac(); },
      flip: function () {
        tone(320, 0.1, 'triangle', 0.07, 620);
        burst(0.12, 0.05, 1800, 0, 0.9);
      },
      coin: function (combo) {
        var step = Math.min(12, combo || 0);
        var f = 780 * Math.pow(1.0595, step * 1.4);
        tone(f, 0.08, 'triangle', 0.06, f * 1.4);
      },
      hit: function () {
        tone(120, 0.24, 'sawtooth', 0.12, 60);
        burst(0.3, 0.16, 700, 0, 0.9);
      },
      warp: function () {
        tone(180, 0.5, 'sawtooth', 0.09, 900);
        tone(360, 0.5, 'triangle', 0.06, 1400, 0.04);
        burst(0.6, 0.14, 2600, 0, 1.4);
      },
      smash: function () { tone(220, 0.12, 'square', 0.09, 90); burst(0.16, 0.12, 1200, 0, 1.1); },
      milestone: function () {
        var n = [523, 784, 1046];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.15, 'square', 0.06, null, i * 0.07); }
      },
      anomaly: function () { tone(300, 0.3, 'sine', 0.07, 150); burst(0.25, 0.06, 900, 0, 0.6); },
      over: function () {
        var n = [392, 311, 262, 175];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.3, 'sine', 0.11, null, i * 0.15); }
        burst(0.5, 0.1, 600);
      },
      ui: function () { tone(620, 0.05, 'square', 0.05, 820); },
      dispose: function () {
        try { if (ctx && ctx.close) { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noise = null;
      }
    };
  }

  /* ==========================================================================
   * 2. 허브 카드 프리뷰
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#05061a');
    g.addColorStop(0.5, '#0d1b3e');
    g.addColorStop(1, '#2b0f38');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 별 */
    for (var s = 0; s < 30; s++) {
      var sx = (s * 83.7) % w;
      var sy = (s * 41.3) % h;
      c2.fillStyle = 'rgba(190,230,255,' + (0.1 + (s % 5) * 0.06).toFixed(2) + ')';
      c2.fillRect(sx, sy, 1, 1);
    }

    /* 천장·바닥 레일 */
    var cTop = h * 0.17, cBot = h * 0.84;
    c2.strokeStyle = 'rgba(77,232,255,0.85)';
    c2.lineWidth = 3;
    c2.shadowColor = 'rgba(77,232,255,0.9)';
    c2.shadowBlur = 12;
    c2.beginPath(); c2.moveTo(0, cTop); c2.lineTo(w, cTop); c2.stroke();
    c2.strokeStyle = 'rgba(255,79,216,0.85)';
    c2.shadowColor = 'rgba(255,79,216,0.9)';
    c2.beginPath(); c2.moveTo(0, cBot); c2.lineTo(w, cBot); c2.stroke();
    c2.shadowBlur = 0;

    /* 레이저 */
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var lx = w * 0.72;
    var grd = c2.createLinearGradient(lx, cBottom0(h), lx, cBot);
    grd.addColorStop(0, 'rgba(255,84,112,0.15)');
    grd.addColorStop(0.5, 'rgba(255,84,112,0.85)');
    grd.addColorStop(1, 'rgba(255,84,112,0.2)');
    c2.fillStyle = grd;
    c2.fillRect(lx - 3, cTop, 6, cBot - cTop);
    c2.restore();

    /* 코인 */
    for (var i = 0; i < 5; i++) {
      var cx = w * 0.28 + i * w * 0.09;
      var cy = cBot - h * 0.06 - Math.sin(i * 0.8 + t * 3) * h * 0.012;
      c2.fillStyle = 'rgba(255,212,92,0.9)';
      c2.beginPath();
      c2.arc(cx, cy, 3.4, 0, TAU);
      c2.fill();
    }

    /* 러너 잔상 */
    var rx = w * 0.36, ry = cTop + h * 0.05;
    for (var k = 5; k >= 0; k--) {
      c2.fillStyle = 'rgba(77,232,255,' + (0.05 + (5 - k) * 0.05).toFixed(2) + ')';
      c2.beginPath();
      c2.arc(rx - k * w * 0.035, ry + Math.sin(k * 0.5 + t * 4) * h * 0.012, 7 - k * 0.6, 0, TAU);
      c2.fill();
    }
    c2.fillStyle = 'rgba(200,250,255,0.95)';
    c2.beginPath();
    c2.arc(rx, ry, 7.5, 0, TAU);
    c2.fill();
    c2.strokeStyle = 'rgba(77,232,255,0.9)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.moveTo(rx, ry + 7);
    c2.lineTo(rx, ry + h * 0.06);
    c2.stroke();

    /* 반전 충격파 */
    var pr = (t * 70) % (w * 0.35);
    c2.strokeStyle = 'rgba(255,212,92,' + (0.5 - pr / (w * 0.35) * 0.5).toFixed(2) + ')';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.arc(rx, ry, 8 + pr, 0, TAU);
    c2.stroke();

    c2.fillStyle = 'rgba(200,250,255,0.96)';
    c2.font = '900 ' + Math.round(h * 0.085) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('GRAVITY', w / 2, h * 0.48);
    c2.fillStyle = 'rgba(255,79,216,0.86)';
    c2.font = '700 ' + Math.round(h * 0.04) + 'px ' + FONT;
    c2.fillText('FLIP · DASH · SURVIVE', w / 2, h * 0.55);
    c2.textAlign = 'left';
  }

  function cBottom0(h) { return h * 0.17; }

  /* ==========================================================================
   * 3. create()
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.ng-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.ng-host [hidden]{display:none !important;}',
      '.ng-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.ng-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(169,139,255,0.18),',
      'rgba(4,6,15,0.9) 55%,rgba(4,6,15,0.97));overflow:auto;}',
      '.ng-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(16,18,52,0.97),rgba(8,5,18,0.98));',
      'border:1.5px solid rgba(169,139,255,0.42);box-shadow:0 0 38px rgba(77,232,255,0.14),0 0 74px rgba(169,139,255,0.12);}',
      '.ng-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(169,139,255,0.85));}',
      '.ng-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#8dffc0,#4de8ff,#a98bff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ng-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#b7d9ff;opacity:0.86;}',
      '.ng-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f4;}',
      '.ng-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b6c6d8;}',
      '.ng-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.ng-rules b{color:#8dffc0;font-weight:700;flex:0 0 52px;}',
      '.ng-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04130a;cursor:pointer;',
      'background:linear-gradient(90deg,#8dffc0,#4de8ff 55%,#a98bff);box-shadow:0 6px 24px rgba(77,232,255,0.26);}',
      '.ng-btn:active{transform:scale(0.965);}',
      '.ng-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(77,232,255,0.4);',
      'background:rgba(77,232,255,0.08);color:#cdf3ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.ng-btn2:active{transform:scale(0.97);}',
      '.ng-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8798ae;}',
      '.ng-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.ng-stat{padding:9px 6px;border-radius:12px;background:rgba(169,139,255,0.09);border:1px solid rgba(169,139,255,0.24);}',
      '.ng-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#b9c8f0;}',
      '.ng-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.ng-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#c8faff;}',
      '.ng-over-title.hot{background:linear-gradient(90deg,#8dffc0,#4de8ff,#ff4fd8);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.ng-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#c8faff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(77,232,255,0.45);}',
      '.ng-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.ng-veil{padding:6px;}',
      '.ng-card{padding:10px 14px 9px;border-radius:16px;}',
      '.ng-ico{font-size:26px;}',
      '.ng-title{font-size:18px;}',
      '.ng-sub{font-size:8px;letter-spacing:1.5px;}',
      '.ng-desc{display:none;}',
      '.ng-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.ng-rules li{margin-bottom:0;}',
      '.ng-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.ng-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.ng-note{display:none;}',
      '.ng-stats{gap:5px;margin-top:8px;}',
      '.ng-stat{padding:5px 4px;}',
      '.ng-stat span{font-size:8.5px;}',
      '.ng-stat strong{font-size:15px;}',
      '.ng-over-title{font-size:18px;}',
      '.ng-scoreline{margin-top:4px;font-size:19px;}',
      '.ng-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-ng-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'ng-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'ng-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'ng-veil');
    var startCard = el('div', 'ng-card');
    startCard.appendChild(el('div', 'ng-ico', '\uD83C\uDF0C'));
    startCard.appendChild(el('div', 'ng-title', '네온 그래비티'));
    startCard.appendChild(el('div', 'ng-sub', 'FLIP RUNNER · NEON GRAVITY'));
    startCard.appendChild(el('div', 'ng-desc',
      '탭 한 번으로 천장과 바닥을 오가며 네온 레이저를 뚫고 달리세요. ' +
      '코인을 연속으로 먹으면 워프 오버드라이브가 열립니다.'));
    var rules = el('ul', 'ng-rules');
    var ruleData = [
      ['반전', '탭 · Space · ↑↓ 로 중력 반전'],
      ['장벽', '레이저 · 톱니 · 게이트 돌파'],
      ['코인', '연속 획득 → 콤보 배수'],
      ['워프', '10콤보 → 4초 무적 · 점수 2배'],
      ['하트', '3개 · 피격 후 1.2초 무적']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'ng-btn', '\u25B6 달리기 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'ng-note', '초반 10초는 감 잡기 구간 · 이후 스피드가 크게 붙습니다'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'ng-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'ng-card');
    pauseCard.appendChild(el('div', 'ng-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'ng-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'ng-desc', '중력이 잠시 멈췄습니다. 준비되면 다시 달리세요.'));
    var resumeBtn = el('button', 'ng-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'ng-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'ng-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'ng-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'ng-card gm-result-card');
    overCard.appendChild(el('div', 'ng-ico', '\u26A1'));
    var overTitle = el('div', 'ng-over-title', 'SIGNAL LOST');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'ng-sub', 'NEON GRAVITY · FLIP RUNNER'));
    var overScoreLine = el('div', 'ng-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'ng-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['DISTANCE', 'dist'], ['MAX COMBO', 'combo']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'ng-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'ng-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'ng-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'ng-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;

    var score = 0;
    var bestScore = 0;
    var hearts = HEARTS;
    var combo = 0;
    var maxCombo = 0;
    var comboT = 0;
    var warpT = 0;
    var invT = 0;
    var dist = 0;
    var speed = START_SPEED;
    var elapsed = 0;
    var wave = 1;
    var nextMilestone = 500;

    var gDir = 1;                     /* 1 = 아래(바닥), -1 = 위(천장) */
    var runY = FLOOR_Y - RUN_H / 2;
    var vy = 0;
    var spinT = 0;                    /* 반전 회전 애니메이션 */
    var spinDir = 1;
    var onSurface = true;

    var scroll = 0;
    var obstacles = [];
    var coins = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var ghosts = [];                   /* 잔상 */
    var streaks = [];

    var spawnT = 1.4;
    var coinT = 0.7;
    var lastMilestone = 0;

    var shakeT = 0;
    var shakeDur = 0.3;
    var shakeMag = 0;
    var flashT = 0;
    var flashDur = 0.3;
    var flashA = 0;
    var flashCol = '120,240,255';
    var slowT = 0;
    var timeScale = 1;

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60;
    var fpsFrames = 0;
    var fpsAcc = 0;

    var lastReported = -1;
    var reportT = 0;
    var backdrop = null;
    var warpCount = 0;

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

    /* ---------------- 3-7. 정적 배경 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#050718');
      bg.addColorStop(0.3, '#0a1030');
      bg.addColorStop(0.55, '#150f38');
      bg.addColorStop(0.8, '#190d33');
      bg.addColorStop(1, '#05060f');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      /* 별 */
      for (var i = 0; i < 150; i++) {
        var sx = Math.random() * VW;
        var sy = Math.random() * VH;
        var a = 0.08 + Math.random() * 0.45;
        g.fillStyle = 'rgba(200,235,255,' + a.toFixed(3) + ')';
        g.fillRect(sx, sy, Math.random() < 0.1 ? 2 : 1, Math.random() < 0.1 ? 2 : 1);
      }

      /* 성운 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var n1 = g.createRadialGradient(120, 260, 20, 120, 260, 260);
      n1.addColorStop(0, 'rgba(120,90,255,0.16)');
      n1.addColorStop(1, 'rgba(120,90,255,0)');
      g.fillStyle = n1;
      g.fillRect(0, 0, 400, 560);
      var n2 = g.createRadialGradient(400, 620, 20, 400, 620, 240);
      n2.addColorStop(0, 'rgba(255,79,216,0.13)');
      n2.addColorStop(1, 'rgba(255,79,216,0)');
      g.fillStyle = n2;
      g.fillRect(180, 380, 320, 460);
      g.restore();

      /* 원경 타워 실루엣 */
      g.save();
      g.fillStyle = 'rgba(16,24,54,0.85)';
      var x = -30;
      var k = 7;
      while (x < VW + 60) {
        var w = 12 + ((k * 31) % 24);
        var hh = 40 + ((k * 47) % 120);
        g.fillRect(x, CEIL_Y - 10 - hh, w, hh);
        g.fillStyle = 'rgba(77,232,255,0.10)';
        for (var wy = CEIL_Y - 18 - hh; wy < CEIL_Y - 18; wy += 14) {
          g.fillRect(x + 3, wy, w - 6, 1.5);
        }
        g.fillStyle = 'rgba(16,24,54,0.85)';
        x += w + 6 + ((k * 5) % 10);
        k += 11;
      }
      g.restore();

      /* 코리도 바닥 */
      var fg = g.createLinearGradient(0, FLOOR_Y, 0, VH);
      fg.addColorStop(0, '#08121f');
      fg.addColorStop(1, '#03050c');
      g.fillStyle = fg;
      g.fillRect(0, FLOOR_Y, VW, VH - FLOOR_Y);

      /* 천장 상단 */
      g.fillStyle = '#05070f';
      g.fillRect(0, 0, VW, CEIL_Y - 34);

      /* 원근 그리드(코리도 바닥) */
      g.strokeStyle = 'rgba(77,232,255,0.10)';
      g.lineWidth = 1;
      for (var r = 0; r < 7; r++) {
        var yy = FLOOR_Y + Math.pow(r / 6, 1.6) * (VH - FLOOR_Y);
        g.beginPath(); g.moveTo(0, yy); g.lineTo(VW, yy); g.stroke();
      }
      return cvs;
    }

    /* ---------------- 3-8. 연출 헬퍼 ---------------- */
    function addText(x, y, text, color, size, life) {
      if (texts.length > 22) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color || C.white,
        size: size || 16, life: 0, max: life || 0.8,
        vy: -58, vx: rnd(-12, 12)
      });
    }
    function addBanner(text, sub, color, life) {
      banners.length = 0;
      banners.push({ text: text, sub: sub || '', color: color || C.cyan, life: 0, max: life || 1.4 });
    }
    function addRing(x, y, color, r0, r1, life, width) {
      if (rings.length > 18) { rings.shift(); }
      rings.push({ x: x, y: y, color: color, r0: r0, r1: r1, life: 0, max: life || 0.45, w: width || 3 });
    }
    function burst(x, y, color, n, spd, ang) {
      var count = n || 10;
      for (var i = 0; i < count; i++) {
        var a = (ang === undefined || ang === null) ? rnd(0, TAU) : ang + rnd(-1.2, 1.2);
        var sp = rnd(40, spd || 300);
        if (parts.length > 200) { parts.shift(); }
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp - speed * 0.25, vy: Math.sin(a) * sp,
          life: 0, max: rnd(0.22, 0.6),
          color: Math.random() < 0.22 ? '#ffffff' : color,
          size: rnd(1.2, 3.0), grav: 180
        });
      }
    }
    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeDur = Math.max(0.12, dur || 0.3);
      shakeT = shakeDur;
    }
    function flash(col, a, dur) {
      flashCol = col;
      flashA = a;
      flashDur = Math.max(0.08, dur || 0.28);
      flashT = flashDur;
    }

    /* ---------------- 3-9. 러너 ---------------- */
    function surfaceY() { return gDir > 0 ? FLOOR_Y - RUN_H / 2 : CEIL_Y + RUN_H / 2; }

    function flip() {
      if (!started || paused || over || destroyed) { return; }
      gDir = -gDir;
      var sy = surfaceY();
      vy = (sy - runY > 0 ? 1 : -1) * 180;
      onSurface = false;
      spinT = 0.24;
      spinDir = gDir > 0 ? 1 : -1;
      SFX.flip();
      addRing(RUN_X, runY, C.cyan, 8, 54, 0.34, 2.4);
      burst(RUN_X, runY, C.cyan2, 9, 220);
      shake(1.8, 0.12);

      /* 이상 존 안이면 반전을 두 번 세지 않도록 */
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i];
        if (o.type === 'anomaly' && !o.used &&
          RUN_X > o.x - o.w / 2 && RUN_X < o.x + o.w / 2) {
          o.used = true;
        }
      }
    }

    function enterAnomaly(o) {
      if (o.used) { return; }
      o.used = true;
      gDir = -gDir;
      var sy = surfaceY();
      vy = (sy - runY > 0 ? 1 : -1) * 180;
      onSurface = false;
      spinT = 0.24;
      spinDir = gDir > 0 ? 1 : -1;
      SFX.anomaly();
      addText(RUN_X, runY - 40, 'GRAVITY SHIFT', C.violet, 15, 0.9);
      addRing(RUN_X, runY, C.violet, 10, 90, 0.5, 3);
      shake(3, 0.2);
    }

    /* ---------------- 3-10. 장애물 · 코인 ---------------- */
    function spawnObstacle(type, side, x0, opt) {
      var o = opt || {};
      if (type === 'laser') {
        obstacles.push({
          type: 'laser', x: x0, w: 14, side: side,
          h: o.h || rnd(150, 250), t: rnd(0, TAU), dead: false, born: 0, used: false
        });
      } else if (type === 'saw') {
        obstacles.push({
          type: 'saw', x: x0, w: 52, side: side, r: o.r || 24,
          rot: 0, t: rnd(0, TAU), dead: false, born: 0, used: false
        });
      } else if (type === 'gate') {
        obstacles.push({
          type: 'gate', x: x0, w: 26, side: side, h: o.h || 128,
          y: o.y || (gDir > 0 ? CEIL_Y + 150 : FLOOR_Y - 150),
          a0: o.a0 || (CEIL_Y + 70),
          a1: o.a1 || (FLOOR_Y - 70),
          t: rnd(0, TAU), spd: o.spd || rnd(0.9, 1.5),
          dead: false, born: 0, used: false
        });
      } else if (type === 'anomaly') {
        obstacles.push({
          type: 'anomaly', x: x0, w: 74, side: 0,
          t: rnd(0, TAU), dead: false, born: 0, used: false
        });
      }
    }

    function spawnPattern() {
      var x0 = VW + 70;
      var diff = clamp(elapsed / 70, 0, 1);
      var roll = Math.random();

      /* 초반 10초는 '지금 있는 쪽' 레이저로 반전을 가르친다 */
      if (elapsed < 10) {
        var side = gDir > 0 ? 1 : -1;
        spawnObstacle('laser', side, x0, { h: rnd(120, 170) });
        return;
      }

      if (roll < 0.44) {
        spawnObstacle('laser', Math.random() < 0.5 ? 1 : -1, x0, { h: rnd(140, 210 + diff * 120) });
      } else if (roll < 0.64) {
        spawnObstacle('saw', Math.random() < 0.5 ? 1 : -1, x0, { r: 22 + diff * 8 });
      } else if (roll < 0.82) {
        spawnObstacle('gate', 0, x0, {
          h: 110 + diff * 50,
          a0: CEIL_Y + 80, a1: FLOOR_Y - 80, spd: 0.85 + diff * 1.1
        });
      } else {
        spawnObstacle('anomaly', 0, x0, {});
      }

      /* 후반 복합 패턴 */
      if (elapsed > 22 && Math.random() < 0.34 + diff * 0.2) {
        var follow = x0 + speed * rnd(0.4, 0.52);
        spawnObstacle(Math.random() < 0.5 ? 'laser' : 'saw',
          Math.random() < 0.5 ? 1 : -1, follow,
          { h: rnd(120, 180), r: 22 });
      }
    }

    function spawnCoins() {
      var x0 = VW + 90 + rnd(0, 70);
      var lane = rndi(0, 2);
      var n = rndi(4, 6);
      var spot = 34;
      for (var i = 0; i < n; i++) {
        var cx = x0 + i * spot;
        var cy;
        if (lane === 0) {
          cy = FLOOR_Y - 74 - Math.sin(i * 0.9) * 18;
        } else if (lane === 1) {
          cy = CEIL_Y + 74 + Math.sin(i * 0.9) * 18;
        } else {
          /* 반전 유도 아치 */
          var tt = i / Math.max(1, n - 1);
          cy = lerp(gDir > 0 ? FLOOR_Y - 90 : CEIL_Y + 90, gDir > 0 ? CEIL_Y + 90 : FLOOR_Y - 90, tt);
        }
        coins.push({ x: cx, y: cy, t: rnd(0, TAU), dead: false, born: 0 });
      }
    }

    /* ---------------- 3-11. 충돌 · 피격 ---------------- */
    function runnerRect() {
      return { x: RUN_X - RUN_W / 2, y: runY - RUN_H / 2, w: RUN_W, h: RUN_H };
    }

    function obstacleRect(o) {
      if (o.type === 'laser') {
        if (o.side > 0) { return { x: o.x - o.w / 2, y: FLOOR_Y - o.h, w: o.w, h: o.h }; }
        return { x: o.x - o.w / 2, y: CEIL_Y, w: o.w, h: o.h };
      }
      if (o.type === 'gate') {
        return { x: o.x - o.w / 2, y: o.y - o.h / 2, w: o.w, h: o.h };
      }
      if (o.type === 'anomaly') {
        return { x: o.x - o.w / 2, y: CEIL_Y, w: o.w, h: FLOOR_Y - CEIL_Y };
      }
      return null;
    }

    function destroyObstacle(o) {
      o.dead = true;
      var col = o.type === 'laser' ? C.red : (o.type === 'saw' ? C.orange : (o.type === 'gate' ? C.pink : C.violet));
      burst(o.x, o.type === 'anomaly' ? (CEIL_Y + FLOOR_Y) / 2 : (o.side > 0 ? FLOOR_Y - 60 : CEIL_Y + 60), col, 16, 340);
      addRing(o.x, o.type === 'anomaly' ? (CEIL_Y + FLOOR_Y) / 2 : (o.side > 0 ? FLOOR_Y - 40 : CEIL_Y + 40), col, 6, 70, 0.4, 2.4);
    }

    function hit(o) {
      if (invT > 0) { return; }
      if (warpT > 0) {
        destroyObstacle(o);
        score += 40;
        SFX.smash();
        addText(o.x, (CEIL_Y + FLOOR_Y) / 2, 'SMASH +40', C.gold, 15, 0.7);
        shake(3, 0.16);
        return;
      }
      hearts--;
      invT = 1.2;
      combo = 0;
      comboT = 0;
      slowT = 0.26;
      destroyObstacle(o);
      SFX.hit();
      shake(9, 0.4);
      flash('255,84,112', 0.34, 0.32);
      addText(RUN_X + 20, runY - 40, hearts > 0 ? 'HIT!' : 'DOWN', C.red, 20, 0.9);
      if (hearts <= 0) { endRun(); }
    }

    function collect(c) {
      c.dead = true;
      combo++;
      if (combo > maxCombo) { maxCombo = combo; }
      comboT = 2.6;
      var mult = 1 + Math.min(combo, 20) * 0.1;
      var gm = Math.round(8 * mult * (warpT > 0 ? 2 : 1));
      score += gm;
      SFX.coin(combo);
      burst(c.x, c.y, C.gold, 5, 150);
      if (combo >= WARP_COMBO && warpT <= 0) {
        warpT = WARP_TIME;
        warpCount++;
        SFX.warp();
        addBanner('\u26A1 WARP OVERDRIVE', '4초 무적 돌진 · 장애물 파괴 · 점수 2배', C.gold, 1.5);
        flash('255,212,92', 0.4, 0.4);
        shake(7, 0.4);
        addRing(RUN_X, runY, C.gold, 20, 300, 0.6, 4);
      }
    }

    /* ---------------- 3-12. 업데이트 ---------------- */
    function updateSpeed() {
      if (elapsed < 10) {
        speed = START_SPEED + elapsed * 5.2;
      } else {
        speed = START_SPEED + 52 + Math.min(elapsed - 10, 115) * 4.7;
      }
      speed = Math.min(speed, MAX_SPEED);
    }

    function update(dt, rdt) {
      if (!started) { return; }
      if (paused || over) { return; }

      elapsed += rdt;
      updateSpeed();
      scroll += speed * rdt * 0.6;
      dist += speed * rdt / 10;

      /* 점수(거리) */
      if (!over) {
        var mult = (1 + Math.min(combo, 20) * 0.1) * (warpT > 0 ? 2 : 1);
        score += speed * rdt * 0.055 * mult;
      }

      /* 웨이브 */
      if (dist > wave * 300) {
        wave++;
        addBanner('WAVE ' + wave, 'SPEED ' + Math.round((speed / START_SPEED) * 100) + '%', C.cyan, 1.1);
        SFX.milestone();
      }
      if (dist > nextMilestone) {
        addText(240, 300, fmt(nextMilestone) + ' m', C.gold2, 22, 1.0);
        nextMilestone += 500;
      }

      /* 중력 */
      vy += gDir * GRAV * dt;
      runY += vy * dt;
      var sy = surfaceY();
      if (gDir > 0 && runY >= sy) { runY = sy; vy = 0; onSurface = true; }
      if (gDir < 0 && runY <= sy) { runY = sy; vy = 0; onSurface = true; }
      if (spinT > 0) { spinT = Math.max(0, spinT - rdt); }

      /* 잔상 */
      ghosts.push({ x: RUN_X, y: runY, rot: spinT > 0 ? (1 - spinT / 0.24) * Math.PI * spinDir : 0, life: 0 });
      if (ghosts.length > 9) { ghosts.shift(); }
      for (var gi = 0; gi < ghosts.length; gi++) { ghosts[gi].life += rdt; }

      /* 장애물 */
      var i, o;
      for (i = obstacles.length - 1; i >= 0; i--) {
        o = obstacles[i];
        o.x -= speed * dt;
        o.t += rdt;
        if (o.type === 'saw') { o.rot += dt * 7; }
        if (o.type === 'gate') {
          o.y = (o.a0 + o.a1) / 2 + Math.sin(o.t * o.spd) * ((o.a1 - o.a0) / 2);
        }
        if (o.x < -140) { obstacles.splice(i, 1); continue; }
        if (o.dead) { obstacles.splice(i, 1); continue; }

        var r = runnerRect();
        var touch = false;
        if (o.type === 'laser') {
          var lr = obstacleRect(o);
          touch = !(r.x + r.w < lr.x || lr.x + lr.w < r.x || r.y + r.h < lr.y || lr.y + lr.h < r.y);
        } else if (o.type === 'saw') {
          var scx = o.x;
          var scy = o.side > 0 ? FLOOR_Y - o.r : CEIL_Y + o.r;
          touch = rectCircle(r, scx, scy, o.r - 4);
        } else if (o.type === 'gate') {
          var gr = obstacleRect(o);
          touch = !(r.x + r.w < gr.x || gr.x + gr.w < r.x || r.y + r.h < gr.y || gr.y + gr.h < r.y);
        } else if (o.type === 'anomaly') {
          if (!o.used && RUN_X > o.x - o.w / 2 && RUN_X < o.x + o.w / 2) { enterAnomaly(o); }
        }
        if (touch) { hit(o); }
      }

      /* 코인 */
      for (i = coins.length - 1; i >= 0; i--) {
        var c = coins[i];
        c.x -= speed * dt;
        c.t += rdt * 3.2;
        if (c.x < -60 || c.dead) { coins.splice(i, 1); continue; }
        if (Math.hypot(c.x - RUN_X, c.y - runY) < 30) { collect(c); }
      }

      /* 스폰 */
      spawnT -= rdt;
      if (spawnT <= 0) {
        spawnPattern();
        spawnT = clamp(1.02 - speed * 0.00062, 0.4, 1.0) * rnd(0.85, 1.15);
      }
      coinT -= rdt;
      if (coinT <= 0) {
        spawnCoins();
        coinT = rnd(1.6, 2.5);
      }

      /* 타이머 */
      if (comboT > 0) {
        comboT -= rdt;
        if (comboT <= 0) { combo = 0; }
      }
      if (warpT > 0) {
        warpT = Math.max(0, warpT - rdt);
        if (warpT <= 0) { addBanner('WARP END', '', C.violet, 0.9); }
      }
      if (invT > 0) { invT = Math.max(0, invT - rdt); }

      /* 연출 */
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.x += (p.vx - speed * 0.35) * dt;
        p.y += p.vy * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        rings[i].life += dt;
        if (rings[i].life >= rings[i].max) { rings.splice(i, 1); }
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.life += dt;
        if (tx.life >= tx.max) { texts.splice(i, 1); continue; }
        tx.x += tx.vx * dt - speed * 0.12 * dt;
        tx.y += tx.vy * dt;
        tx.vy *= 0.96;
      }
      for (i = banners.length - 1; i >= 0; i--) {
        banners[i].life += dt;
        if (banners[i].life >= banners[i].max) { banners.splice(i, 1); }
      }

      /* 스피드 스트릭 */
      if (streaks.length < 26 && Math.random() < 0.55) {
        streaks.push({ x: VW + 30, y: rnd(CEIL_Y + 20, FLOOR_Y - 20), len: rnd(30, 110), a: rnd(0.05, 0.22) });
      }
      for (i = streaks.length - 1; i >= 0; i--) {
        var st = streaks[i];
        st.x -= (speed * 1.8) * rdt;
        if (st.x < -140) { streaks.splice(i, 1); }
      }

      /* 실시간 점수 보고 */
      reportT += rdt;
      if (reportT > 0.25) {
        reportT = 0;
        if (Math.floor(score) > lastReported && typeof A.setBest === 'function') {
          lastReported = Math.floor(score);
          try { A.setBest(lastReported); } catch (e) { }
        }
      }
    }

    function endRun() {
      if (over) { return; }
      over = true;
      SFX.over();
      if (typeof A.setBest === 'function') { try { A.setBest(Math.floor(score)); } catch (e) { } }
      var coinsEarned = Math.min(40, Math.round(dist / 60) + Math.floor(maxCombo / 3));
      if (typeof A.addCoins === 'function') { A.addCoins(coinsEarned, '네온 그래비티'); }
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      bestScore = Math.max(bestScore, Math.floor(score));
      if (typeof A.getBest === 'function') {
        try { bestScore = Math.max(bestScore, Number(A.getBest()) || 0); } catch (e) { }
      }
      overTitle.textContent = dist >= 1500 ? 'GRAVITY LEGEND' : (dist >= 700 ? 'HYPER RUNNER' : 'SIGNAL LOST');
      overTitle.className = 'ng-over-title' + (dist >= 700 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.dist.textContent = fmt(dist) + 'm';
      overRefs.combo.textContent = '×' + maxCombo;
      overNote.textContent = '도달 웨이브 ' + wave + ' · 최고 속도 ' + Math.round((speed / START_SPEED) * 100) + '% · 워프 ' + warpCount + '회';
      overVeil.hidden = false;
    }

    /* ---------------- 3-13. 그리기 ---------------- */
    function drawRails() {
      var off = scroll % 80;

      /* 천장 */
      ctx.save();
      ctx.fillStyle = 'rgba(6,10,22,0.92)';
      ctx.fillRect(0, CEIL_Y - 34, VW, 34);
      ctx.strokeStyle = 'rgba(77,232,255,0.9)';
      ctx.shadowColor = 'rgba(77,232,255,0.9)';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, CEIL_Y);
      ctx.lineTo(VW, CEIL_Y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      /* 천장 대시 */
      ctx.strokeStyle = 'rgba(77,232,255,0.35)';
      ctx.lineWidth = 2;
      for (var i = -1; i < 9; i++) {
        var x = i * 80 - off;
        ctx.beginPath();
        ctx.moveTo(x, CEIL_Y - 8);
        ctx.lineTo(x + 34, CEIL_Y - 8);
        ctx.stroke();
      }
      ctx.restore();

      /* 바닥 */
      ctx.save();
      ctx.strokeStyle = 'rgba(255,79,216,0.9)';
      ctx.shadowColor = 'rgba(255,79,216,0.9)';
      ctx.shadowBlur = 16;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, FLOOR_Y);
      ctx.lineTo(VW, FLOOR_Y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,79,216,0.32)';
      ctx.lineWidth = 2;
      for (var j = -1; j < 9; j++) {
        var x2 = j * 80 - off;
        ctx.beginPath();
        ctx.moveTo(x2, FLOOR_Y + 8);
        ctx.lineTo(x2 + 34, FLOOR_Y + 8);
        ctx.stroke();
      }
      ctx.restore();

      /* 중앙 안내선 */
      ctx.save();
      ctx.strokeStyle = 'rgba(150,190,255,0.10)';
      ctx.setLineDash([12, 16]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, (CEIL_Y + FLOOR_Y) / 2);
      ctx.lineTo(VW, (CEIL_Y + FLOOR_Y) / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawDecor() {
      /* 코리도 중앙을 흐르는 홀로그램 링 · 잔해 — 속도감 보강 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var off = (scroll * 0.55) % 300;
      for (var i = -1; i < 3; i++) {
        var bx = i * 300 - off;
        ctx.strokeStyle = 'rgba(120,170,255,0.10)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx + 90, 320, 34, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,79,216,0.09)';
        ctx.beginPath();
        ctx.arc(bx + 220, 540, 50, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(77,232,255,0.07)';
        ctx.beginPath();
        ctx.moveTo(bx + 40, 260);
        ctx.lineTo(bx + 40, 470);
        ctx.stroke();
      }
      /* 떠다니는 잔해 */
      var dOff = (scroll * 1.1) % 240;
      for (var d = -1; d < 4; d++) {
        var dx = d * 240 - dOff;
        var dy = 300 + ((d * 97) % 260);
        ctx.fillStyle = 'rgba(150,200,255,0.16)';
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(tGlobal * 0.6 + d);
        ctx.fillRect(-5, -2, 10, 4);
        ctx.restore();
      }
      ctx.restore();
    }

    function drawObstacles() {
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i];
        if (o.dead) { continue; }
        var pulse = 0.65 + Math.sin(o.t * 6) * 0.35;

        if (o.type === 'laser') {
          var r = obstacleRect(o);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var lg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
          if (o.side > 0) {
            lg.addColorStop(0, 'rgba(255,84,112,0.05)');
            lg.addColorStop(0.7, 'rgba(255,84,112,0.5)');
            lg.addColorStop(1, 'rgba(255,140,150,0.95)');
          } else {
            lg.addColorStop(0, 'rgba(255,140,150,0.95)');
            lg.addColorStop(0.3, 'rgba(255,84,112,0.5)');
            lg.addColorStop(1, 'rgba(255,84,112,0.05)');
          }
          ctx.fillStyle = lg;
          ctx.fillRect(r.x - 4, r.y, r.w + 8, r.h);
          ctx.fillStyle = 'rgba(255,235,240,' + (0.55 + pulse * 0.4).toFixed(2) + ')';
          ctx.fillRect(o.x - 1.6, r.y, 3.2, r.h);
          ctx.restore();

          /* 발사기 노드 */
          ctx.save();
          ctx.fillStyle = 'rgba(20,6,12,0.95)';
          ctx.strokeStyle = 'rgba(255,84,112,0.9)';
          ctx.lineWidth = 2;
          var ny = o.side > 0 ? FLOOR_Y - 10 : CEIL_Y + 10;
          roundRect(ctx, o.x - 13, ny - 8, 26, 16, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,84,112,' + pulse.toFixed(2) + ')';
          ctx.beginPath();
          ctx.arc(o.x, ny, 4, 0, TAU);
          ctx.fill();
          ctx.restore();
        } else if (o.type === 'saw') {
          var sy = o.side > 0 ? FLOOR_Y - o.r : CEIL_Y + o.r;
          ctx.save();
          ctx.translate(o.x, sy);
          ctx.rotate(o.rot);
          ctx.shadowColor = 'rgba(255,154,60,0.9)';
          ctx.shadowBlur = 14;
          ctx.strokeStyle = 'rgba(255,190,120,0.98)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (var k = 0; k < 8; k++) {
            var a = (k / 8) * TAU;
            var rr = o.r * (k % 2 === 0 ? 1 : 0.78);
            ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = 'rgba(255,120,40,0.22)';
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.strokeStyle = 'rgba(255,230,180,0.8)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, o.r * 0.42, 0, TAU);
          ctx.stroke();
          ctx.restore();
        } else if (o.type === 'gate') {
          var gr = obstacleRect(o);
          ctx.save();
          ctx.shadowColor = 'rgba(255,79,216,0.9)';
          ctx.shadowBlur = 12;
          ctx.fillStyle = 'rgba(60,10,50,0.86)';
          roundRect(ctx, gr.x, gr.y, gr.w, gr.h, 8);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,79,216,' + (0.7 + pulse * 0.3).toFixed(2) + ')';
          ctx.lineWidth = 2.4;
          roundRect(ctx, gr.x, gr.y, gr.w, gr.h, 8);
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(255,190,240,0.75)';
          for (var gyy = gr.y + 12; gyy < gr.y + gr.h - 8; gyy += 16) {
            ctx.fillRect(gr.x + 6, gyy, gr.w - 12, 3);
          }
          ctx.restore();
        } else if (o.type === 'anomaly') {
          var ar = obstacleRect(o);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var ag = ctx.createLinearGradient(ar.x, 0, ar.x + ar.w, 0);
          ag.addColorStop(0, 'rgba(169,139,255,0)');
          ag.addColorStop(0.5, 'rgba(169,139,255,' + (0.16 + pulse * 0.12).toFixed(2) + ')');
          ag.addColorStop(1, 'rgba(169,139,255,0)');
          ctx.fillStyle = ag;
          ctx.fillRect(ar.x, ar.y, ar.w, ar.h);
          ctx.strokeStyle = 'rgba(190,160,255,' + (0.5 + pulse * 0.3).toFixed(2) + ')';
          ctx.lineWidth = 2;
          for (var wv = 0; wv < 5; wv++) {
            var wyy = ar.y + 40 + wv * ((ar.h - 80) / 4);
            ctx.beginPath();
            for (var xx = 0; xx <= ar.w; xx += 6) {
              var yy2 = wyy + Math.sin((xx / 16) + o.t * 4 + wv) * 7;
              if (xx === 0) { ctx.moveTo(ar.x + xx, yy2); } else { ctx.lineTo(ar.x + xx, yy2); }
            }
            ctx.stroke();
          }
          ctx.fillStyle = 'rgba(200,180,255,0.9)';
          ctx.font = '800 9px ' + FONT;
          ctx.textAlign = 'center';
          ctx.fillText(o.used ? '▲▼' : 'GRAVITY', o.x, ar.y + 24);
          ctx.restore();
        }
      }
    }

    var coinSprite = null;
    function buildCoinSprite() {
      var size = 40;
      var cvs = document.createElement('canvas');
      cvs.width = size * 2;
      cvs.height = size * 2;
      var g = cvs.getContext('2d');
      g.scale(2, 2);
      var cx = size / 2, cy = size / 2;
      g.save();
      g.globalCompositeOperation = 'lighter';
      var gl = g.createRadialGradient(cx, cy, 1, cx, cy, 20);
      gl.addColorStop(0, 'rgba(255,235,160,0.8)');
      gl.addColorStop(1, 'rgba(255,212,92,0)');
      g.fillStyle = gl;
      g.beginPath(); g.arc(cx, cy, 20, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,206,84,0.96)';
      g.beginPath(); g.ellipse(cx, cy, 6.4, 9.2, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,246,190,0.95)';
      g.lineWidth = 1.6;
      g.beginPath(); g.ellipse(cx, cy, 6.4, 9.2, 0, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(255,255,236,0.92)';
      g.beginPath(); g.ellipse(cx, cy, 2.0, 4.0, 0, 0, TAU); g.fill();
      g.restore();
      return cvs;
    }

    function drawCoins() {
      if (!coinSprite) { coinSprite = buildCoinSprite(); }
      ctx.save();
      for (var i = 0; i < coins.length; i++) {
        var c = coins[i];
        if (c.dead) { continue; }
        var s = 0.74 + Math.abs(Math.sin(c.t)) * 0.26;
        var w = 40 * s;
        ctx.drawImage(coinSprite, c.x - w / 2, c.y - w / 2, w, w);
      }
      ctx.restore();
    }

    function drawRunner() {
      /* 잔상 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var g = 0; g < ghosts.length; g++) {
        var gh = ghosts[g];
        var al = (g / ghosts.length) * 0.32;
        ctx.globalAlpha = al;
        ctx.strokeStyle = warpT > 0 ? C.gold : C.cyan;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(gh.x - (ghosts.length - g) * 9, gh.y, 9, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      var rot = spinT > 0 ? (1 - spinT / 0.24) * Math.PI * spinDir : 0;
      var tilt = gDir > 0 ? 0.1 : -0.1;

      ctx.save();
      ctx.translate(RUN_X, runY);
      ctx.rotate(rot + tilt);

      /* 무적 깜빡임 */
      if (invT > 0 && Math.floor(invT * 14) % 2 === 0) { ctx.globalAlpha = 0.42; }

      /* 워프 오라 */
      if (warpT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var wg = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
        wg.addColorStop(0, 'rgba(255,212,92,0.45)');
        wg.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      /* 몸통 */
      ctx.shadowColor = warpT > 0 ? 'rgba(255,212,92,0.95)' : 'rgba(77,232,255,0.95)';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = 'rgba(200,250,255,0.98)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 9);
      ctx.stroke();

      /* 팔 */
      var swing = Math.sin(tGlobal * 18) * 4;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(-7, 2 + swing);
      ctx.moveTo(0, -4);
      ctx.lineTo(8, 4 - swing);
      ctx.stroke();

      /* 다리 */
      ctx.beginPath();
      ctx.moveTo(0, 9);
      ctx.lineTo(-6, 20 + swing * 0.5);
      ctx.moveTo(0, 9);
      ctx.lineTo(7, 19 - swing * 0.5);
      ctx.stroke();

      /* 머리 */
      ctx.fillStyle = warpT > 0 ? 'rgba(255,240,180,1)' : 'rgba(200,250,255,1)';
      ctx.beginPath();
      ctx.arc(0, -16, 6.6, 0, TAU);
      ctx.fill();
      /* 바이저 */
      ctx.fillStyle = warpT > 0 ? 'rgba(255,140,40,1)' : 'rgba(77,232,255,1)';
      ctx.fillRect(-1, -18, 7, 2.4);
      ctx.restore();

      /* 바닥/천장 접지 이펙트 */
      if (onSurface) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var cy = gDir > 0 ? runY + 22 : runY - 22;
        ctx.fillStyle = warpT > 0 ? 'rgba(255,212,92,0.45)' : 'rgba(77,232,255,0.35)';
        ctx.beginPath();
        ctx.ellipse(RUN_X, cy, 20, 4, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawHud() {
      if (!started) { return; }
      /* 상단 */
      ctx.save();
      ctx.fillStyle = 'rgba(4,8,18,0.72)';
      roundRect(ctx, 10, 10, VW - 20, 52, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(169,139,255,0.3)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, 10, 10, VW - 20, 52, 14);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(170,200,240,0.9)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillText('SCORE', 22, 26);
      ctx.fillStyle = '#eafcff';
      ctx.font = '800 20px ' + FONT;
      ctx.fillText(fmt(score), 22, 45);

      /* 하트 */
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(170,200,240,0.9)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillText('LIFE', 168, 26);
      for (var i = 0; i < HEARTS; i++) {
        var hx = 146 + i * 22;
        var alive = i < hearts;
        ctx.fillStyle = alive ? 'rgba(255,84,112,0.95)' : 'rgba(90,100,120,0.5)';
        ctx.font = '800 15px ' + FONT;
        ctx.fillText(alive ? '\u2665' : '\u2661', hx, 47);
      }

      /* 거리 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(170,200,240,0.9)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillText('DISTANCE', VW - 22, 26);
      ctx.fillStyle = C.cyan2;
      ctx.font = '800 17px ' + FONT;
      ctx.fillText(fmt(dist) + 'm', VW - 22, 45);
      ctx.restore();

      /* 콤보 */
      if (combo > 1) {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = combo >= WARP_COMBO ? C.gold : C.pink2;
        ctx.font = '900 15px ' + FONT;
        ctx.shadowColor = combo >= WARP_COMBO ? 'rgba(255,212,92,0.85)' : 'rgba(255,79,216,0.8)';
        ctx.shadowBlur = 10;
        ctx.fillText('COMBO ×' + combo, 20, 82);
        ctx.restore();
      }

      /* 콤보 게이지 */
      if (combo > 0 && warpT <= 0) {
        ctx.save();
        var cw = 90, cx = 20, cy2 = 88;
        ctx.fillStyle = 'rgba(10,14,30,0.7)';
        roundRect(ctx, cx, cy2, cw, 5, 2.5);
        ctx.fill();
        ctx.fillStyle = combo >= WARP_COMBO ? C.gold : C.cyan;
        roundRect(ctx, cx, cy2, cw * clamp(combo / WARP_COMBO, 0, 1), 5, 2.5);
        ctx.fill();
        ctx.restore();
      }

      /* 워프 게이지 */
      if (warpT > 0) {
        ctx.save();
        var fw = VW - 40;
        var fx = 20, fy = 96;
        ctx.fillStyle = 'rgba(40,26,4,0.82)';
        roundRect(ctx, fx, fy, fw, 16, 8);
        ctx.fill();
        var fg2 = ctx.createLinearGradient(fx, 0, fx + fw, 0);
        fg2.addColorStop(0, C.gold);
        fg2.addColorStop(0.5, C.orange);
        fg2.addColorStop(1, C.pink);
        roundRect(ctx, fx + 1.5, fy + 1.5, (fw - 3) * (warpT / WARP_TIME), 13, 6.5);
        ctx.fillStyle = fg2;
        ctx.fill();
        ctx.fillStyle = '#1a0c02';
        ctx.font = '900 9.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('\u26A1 WARP OVERDRIVE  ' + warpT.toFixed(1) + 's  ·  SCORE ×2', VW / 2, fy + 11.5);
        ctx.restore();
      }

      /* 스피드 미터 */
      ctx.save();
      ctx.fillStyle = 'rgba(150,200,255,0.55)';
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText('SPEED ' + Math.round((speed / START_SPEED) * 100) + '%', VW - 20, 80);
      ctx.restore();

      /* 배너 */
      for (var b = 0; b < banners.length; b++) {
        var bn = banners[b];
        var t = bn.life / bn.max;
        var inA = Math.min(1, t * 6);
        var outA = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
        var al = Math.min(inA, outA);
        var yy = 250 + (1 - Math.min(1, t * 4)) * 18;
        ctx.save();
        ctx.globalAlpha = Math.max(0, al);
        ctx.textAlign = 'center';
        ctx.font = '900 23px ' + FONT;
        var tw = ctx.measureText(bn.text).width;
        var sw2 = 0;
        if (bn.sub) { ctx.font = '700 11.5px ' + FONT; sw2 = ctx.measureText(bn.sub).width; }
        var bw = Math.max(tw, sw2) + 52;
        var bh = bn.sub ? 52 : 40;
        ctx.fillStyle = 'rgba(4,8,18,0.76)';
        roundRect(ctx, VW / 2 - bw / 2, yy - 27, bw, bh, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,220,255,0.18)';
        ctx.lineWidth = 1;
        roundRect(ctx, VW / 2 - bw / 2, yy - 27, bw, bh, 14);
        ctx.stroke();
        ctx.fillStyle = bn.color;
        ctx.font = '900 23px ' + FONT;
        ctx.shadowColor = bn.color;
        ctx.shadowBlur = 18;
        ctx.fillText(bn.text, VW / 2, yy);
        if (bn.sub) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(225,245,255,0.9)';
          ctx.font = '700 11.5px ' + FONT;
          ctx.fillText(bn.sub, VW / 2, yy + 20);
        }
        ctx.restore();
      }
    }

    function draw() {
      ctx.save();
      if (shakeT > 0) {
        var m = shakeMag * (shakeT / shakeDur);
        ctx.translate(rnd(-m, m), rnd(-m, m));
      }

      ctx.drawImage(backdrop, 0, 0);

      /* 패럴랙스 타워 */
      ctx.save();
      ctx.globalAlpha = 0.5;
      var pOff = (scroll * 0.35) % 220;
      for (var i = -1; i < 4; i++) {
        var bx = i * 220 - pOff;
        ctx.fillStyle = 'rgba(30,40,90,0.55)';
        ctx.fillRect(bx, CEIL_Y - 90, 54, 90);
        ctx.fillRect(bx + 70, CEIL_Y - 58, 40, 58);
        ctx.fillStyle = 'rgba(77,232,255,0.25)';
        for (var wy = CEIL_Y - 80; wy < CEIL_Y - 12; wy += 14) {
          ctx.fillRect(bx + 8, wy, 38, 2);
        }
      }
      ctx.restore();

      /* 스피드 스트릭 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var s = 0; s < streaks.length; s++) {
        var st = streaks[s];
        ctx.strokeStyle = 'rgba(150,230,255,' + st.a.toFixed(3) + ')';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x + st.len, st.y);
        ctx.stroke();
      }
      ctx.restore();

      drawDecor();
      drawRails();
      drawObstacles();
      drawCoins();
      drawRunner();

      /* 파티클 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var p = 0; p < parts.length; p++) {
        var pt = parts[p];
        var al = 1 - pt.life / pt.max;
        ctx.globalAlpha = al;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.5 + al * 0.7), 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      /* 충격 링 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var r = 0; r < rings.length; r++) {
        var rg = rings[r];
        var t2 = rg.life / rg.max;
        ctx.globalAlpha = (1 - t2) * 0.85;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = rg.w * (1 - t2 * 0.5);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, lerp(rg.r0, rg.r1, t2), 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      /* 텍스트 */
      for (var tx = 0; tx < texts.length; tx++) {
        var tt = texts[tx];
        var a2 = 1 - tt.life / tt.max;
        ctx.save();
        ctx.globalAlpha = a2;
        ctx.fillStyle = tt.color;
        ctx.font = '800 ' + tt.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.shadowColor = tt.color;
        ctx.shadowBlur = 10;
        ctx.fillText(tt.text, tt.x, tt.y);
        ctx.restore();
      }

      /* 슬로모 비네트 */
      if (slowT > 0) {
        var vg = ctx.createRadialGradient(240, 420, 120, 240, 420, 480);
        vg.addColorStop(0, 'rgba(255,84,112,0)');
        vg.addColorStop(1, 'rgba(255,84,112,' + (slowT / 0.26 * 0.2).toFixed(3) + ')');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, VW, VH);
      }
      ctx.restore();

      drawHud();

      if (flashT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(' + flashCol + ',' + (flashA * (flashT / flashDur)).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
    }

    /* ---------------- 3-14. 루프 ---------------- */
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

      if (slowT > 0) { slowT = Math.max(0, slowT - rdt); }
      timeScale = slowT > 0 ? 0.36 : 1;
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - rdt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - rdt); }

      update(rdt * timeScale, rdt);
      draw();
    }

    /* ---------------- 3-15. 입력 ---------------- */
    function onPointerDown(e) {
      if (!started || paused || over || destroyed) { return; }
      if (e && e.preventDefault) { e.preventDefault(); }
      SFX.unlock();
      flip();
    }

    function onKeyDown(e) {
      if (!started || paused || over || destroyed) { return; }
      var k = e.key;
      if (k === ' ' || k === 'Spacebar' || k === 'ArrowUp' || k === 'ArrowDown' ||
        k === 'w' || k === 'W' || k === 's' || k === 'S') {
        if (e.repeat) { return; }
        e.preventDefault();
        SFX.unlock();
        flip();
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && !paused) {
        if (typeof A.setPauseHandler === 'function') { try { A.setPauseHandler(true); } catch (e) { } }
        setPaused(true);
      }
    }

    /* ---------------- 3-16. 시작 · 일시정지 · 정리 ---------------- */
    function resetState() {
      score = 0;
      bestScore = (typeof A.getBest === 'function') ? (Number(A.getBest()) || 0) : 0;
      hearts = HEARTS;
      combo = 0;
      maxCombo = 0;
      comboT = 0;
      warpT = 0;
      warpCount = 0;
      invT = 0;
      dist = 0;
      speed = START_SPEED;
      elapsed = 0;
      wave = 1;
      nextMilestone = 500;
      gDir = 1;
      runY = FLOOR_Y - RUN_H / 2;
      vy = 0;
      spinT = 0;
      onSurface = true;
      scroll = 0;
      obstacles.length = 0;
      coins.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      banners.length = 0;
      ghosts.length = 0;
      streaks.length = 0;
      spawnT = 1.5;
      coinT = 0.8;
      shakeT = 0;
      flashT = 0;
      slowT = 0;
      timeScale = 1;
      lastReported = -1;
      reportT = 0;
      over = false;
      paused = false;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
    }

    function startRun() {
      resetState();
      started = true;
      startVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
      SFX.milestone();
      addBanner('GO!', '탭으로 중력 반전', C.lime, 1.2);
      /* 시작 코인 안내 */
      for (var i = 0; i < 5; i++) {
        coins.push({ x: VW * 0.55 + i * 34, y: FLOOR_Y - 80 - Math.sin(i * 0.9) * 16, t: rnd(0, TAU), dead: false, born: 0 });
      }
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

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      try { SFX.dispose(); } catch (e) { }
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
      obstacles = []; coins = []; parts = []; rings = []; texts = []; banners = []; ghosts = []; streaks = [];
    }

    /* ---------------- 3-17. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); restart(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); restart(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    backdrop = buildBackdrop();
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-18. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: restart,
      resize: resize,
      __qa: function () {
        return {
          started: started, paused: paused, over: over,
          score: Math.round(score), best: (typeof A.getBest === 'function') ? (Number(A.getBest()) || 0) : bestScore,
          hearts: hearts, combo: combo, maxCombo: maxCombo, warp: Math.round(warpT * 10) / 10,
          dist: Math.round(dist), speed: Math.round(speed), wave: wave,
          dir: gDir, y: Math.round(runY), onSurface: onSurface,
          obstacles: obstacles.length, coins: coins.length, fps: Math.round(fpsAvg)
        };
      },
      __qaStart: startRun,
      __qaFlip: function () { flip(); return gDir; },
      __qaSetSpeed: function (v) { speed = clamp(Number(v) || START_SPEED, 120, MAX_SPEED); return speed; },
      __qaSpawn: function (type, side, x) {
        spawnObstacle(type || 'laser', side || 1, x === undefined ? VW + 60 : x, {});
        return obstacles.length;
      },
      __qaCoin: function (n) {
        for (var i = 0; i < (Number(n) || 1); i++) {
          coins.push({ x: RUN_X + 8, y: runY, t: 0, dead: false, born: 0 });
        }
        return coins.length;
      },
      __qaWarp: function () { warpT = WARP_TIME; return warpT; },
      __qaInvincible: function (n) { invT = Number(n) || 3; return invT; },
      __qaHurt: function () { hit({ type: 'laser', side: 1, x: RUN_X, w: 14, h: 200, dead: false, t: 0 }); return hearts; },
      __qaOver: function () { hearts = 0; endRun(); return over; },
      __qaScore: function (v) { score = Math.max(0, Number(v) || 0); return score; },
      __qaDist: function (v) { dist = Math.max(0, Number(v) || 0); return dist; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-gravity-run',
    title: '네온 그래비티: 중력 반전 러너',
    name: '네온 그래비티: 중력 반전 러너',
    icon: '\uD83C\uDF0C',
    genre: 'speed',
    desc: '탭 한 번으로 천장과 바닥의 중력을 반전시키며 네온 레이저·회전 톱니·움직이는 게이트·중력 이상 존을 돌파하는 하이퍼 스피드 러너. 에너지 코인을 연속으로 먹으면 콤보 배수가 오르고 10콤보에서 ⚡ WARP OVERDRIVE(4초 무적 돌진 · 장애물 파괴 · 점수 2배). 하트 3개, 피격 시 1.2초 무적으로 다시 달립니다.',
    accents: ['#8dffc0', '#a98bff'],
    keywords: '중력 반전 러너 달리기 그래비티 런 스피드 무한 질주 레이저 회전톱니 게이트 워프 오버드라이브 콤보 회피 반사신경 gravity flip runner endless speed warp overdrive',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
