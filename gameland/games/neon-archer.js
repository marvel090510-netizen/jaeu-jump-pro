/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON ARCHER — WIND OF THE BULLSEYE  (id: neon-archer)
 * ----------------------------------------------------------------------------
 *  v5.2 신작 1호 (83번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 궁수에서 손가락을 끌어 각도·장력을 잡고 놓으면 화살이 포물선으로 날아간다.
 *    · 바람(수평 가속)이 매 라운드 바뀌고, 과녁은 좌우·상하·원형으로 움직인다.
 *    · 과녁 점수 : 불스아이 10 · 안쪽 링 6 · 바깥 링 3 · 황금 과녁 15
 *    · 불스아이/황금 명중 시 화살 +1, 라운드 클리어 시 화살 +3
 *    · 3연속 불스아이 → 🔥 EAGLE EYE FEVER 10초 (조준 가이드 연장 + 점수 2배)
 *    · 화살이 모두 떨어지고 날아가는 화살도 없으면 종료
 *
 *  연출
 *    · 네온 밤하늘 정적 배경 캐시(별·달·스카이라인·바닥 격자) → 60fps
 *    · 화살 궤적 네온 잔상 · 명중 파티클·충격 링·화면 흔들림·불스아이 슬로모
 *    · 활시위 텐션 게이지 · 바람 입자 흐름 · WebAudio 활시위/풍절음/명중음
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

  var GROUND_Y = 748;                 /* 바닥 윗면 */
  var BOW_X = 108;                    /* 활 손 위치 */
  var BOW_Y = GROUND_Y - 56;
  var GRAVITY = 980;                  /* px/s^2 */
  var WIND_ACC = 206;                 /* 바람 가속 계수 */
  var START_ARROWS = 10;
  var MAX_FLIGHT = 3;
  var FEVER_TIME = 10;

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
  function angDiff(a, b) {
    var d = (a - b) % TAU;
    if (d > Math.PI) { d -= TAU; }
    if (d < -Math.PI) { d += TAU; }
    return d;
  }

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
   * 1. WebAudio 신스 — 활시위 · 풍절음 · 명중음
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
          master.gain.value = 0.34;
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
      f.frequency.exponentialRampToValueAtTime(Math.max(90, (freq || 1600) * 0.28), t0 + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.18), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    }

    return {
      unlock: function () { ac(); },
      draw: function () { tone(150, 0.22, 'sawtooth', 0.035, 250); burst(0.18, 0.03, 620); },
      release: function () {
        tone(210, 0.10, 'triangle', 0.10, 92);
        burst(0.10, 0.12, 2400, 0, 0.8);
        tone(1180, 0.12, 'sine', 0.05, 620, 0.01);
      },
      whoosh: function () { burst(0.22, 0.045, 900, 0, 0.5); },
      hit: function () {
        tone(190, 0.09, 'square', 0.09, 110);
        burst(0.09, 0.10, 1500, 0, 1.4);
      },
      bull: function () {
        var n = [660, 880, 1320, 1760];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.16, 'triangle', 0.085, null, i * 0.055); }
        burst(0.2, 0.12, 3200, 0, 1.8);
      },
      gold: function () {
        var n = [784, 988, 1175, 1568, 1976];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.2, 'sine', 0.075, null, i * 0.06); }
      },
      deflect: function () {
        tone(420, 0.09, 'square', 0.07, 210);
        burst(0.16, 0.1, 4200, 0, 3.2);
      },
      land: function () { burst(0.12, 0.045, 420, 0, 0.8); },
      fever: function () {
        var n = [392, 523, 659, 784, 1046, 1318];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.24, 'sawtooth', 0.06, null, i * 0.07); }
        burst(0.55, 0.12, 2600, 0, 1.2);
      },
      round: function () {
        var n = [523, 659, 784, 1046];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.16, 'triangle', 0.07, null, i * 0.075); }
      },
      empty: function () { tone(160, 0.12, 'square', 0.06, 120); },
      over: function () {
        var n = [392, 330, 262, 196];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.3, 'sine', 0.11, null, i * 0.14); }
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
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05061a');
    g.addColorStop(0.45, '#101a3e');
    g.addColorStop(1, '#2a1240');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 별 */
    for (var s = 0; s < 34; s++) {
      var sx = ((s * 97.3) % w);
      var sy = ((s * 53.7) % (h * 0.68));
      c2.fillStyle = 'rgba(190,230,255,' + (0.16 + ((s % 5) * 0.08)).toFixed(2) + ')';
      c2.fillRect(sx, sy, s % 7 === 0 ? 2 : 1, s % 7 === 0 ? 2 : 1);
    }

    /* 달 */
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var mg = c2.createRadialGradient(w * 0.74, h * 0.16, 2, w * 0.74, h * 0.16, w * 0.2);
    mg.addColorStop(0, 'rgba(255,90,220,0.38)');
    mg.addColorStop(1, 'rgba(255,90,220,0)');
    c2.fillStyle = mg;
    c2.fillRect(0, 0, w, h * 0.5);
    c2.fillStyle = 'rgba(255,226,252,0.82)';
    c2.beginPath();
    c2.arc(w * 0.74, h * 0.16, Math.max(5, w * 0.05), 0, TAU);
    c2.fill();
    c2.restore();

    /* 바닥 */
    c2.fillStyle = 'rgba(6,10,24,0.9)';
    c2.fillRect(0, h * 0.82, w, h * 0.18);
    c2.strokeStyle = 'rgba(77,232,255,0.55)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.moveTo(0, h * 0.82);
    c2.lineTo(w, h * 0.82);
    c2.stroke();

    /* 궤적 점선 */
    var px0 = w * 0.18, py0 = h * 0.74;
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 14; i++) {
      var tt = i / 13;
      var xx = px0 + tt * w * 0.62;
      var yy = py0 - Math.sin(tt * Math.PI * 0.92) * h * 0.34 + tt * h * 0.06;
      c2.fillStyle = 'rgba(77,232,255,' + (0.85 - tt * 0.6).toFixed(2) + ')';
      c2.beginPath();
      c2.arc(xx, yy, 2.4 - tt * 1.2, 0, TAU);
      c2.fill();
    }
    c2.restore();

    /* 과녁 */
    var tx = w * 0.8, ty = h * 0.46 + Math.sin(t * 1.7) * h * 0.02;
    var R = Math.max(10, w * 0.115);
    c2.save();
    c2.shadowColor = 'rgba(255,79,216,0.9)';
    c2.shadowBlur = 14;
    c2.strokeStyle = 'rgba(255,79,216,0.95)';
    c2.lineWidth = 2.2;
    c2.beginPath(); c2.arc(tx, ty, R, 0, TAU); c2.stroke();
    c2.strokeStyle = 'rgba(255,212,92,0.85)';
    c2.lineWidth = 1.6;
    c2.beginPath(); c2.arc(tx, ty, R * 0.66, 0, TAU); c2.stroke();
    c2.strokeStyle = 'rgba(200,250,255,0.9)';
    c2.beginPath(); c2.arc(tx, ty, R * 0.32, 0, TAU); c2.stroke();
    c2.fillStyle = 'rgba(255,255,255,0.9)';
    c2.beginPath(); c2.arc(tx, ty, 2.4, 0, TAU); c2.fill();
    c2.restore();

    /* 화살 */
    c2.save();
    c2.strokeStyle = 'rgba(200,250,255,0.95)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.moveTo(tx - w * 0.1, ty + h * 0.02);
    c2.lineTo(tx - R * 0.1, ty + R * 0.05);
    c2.stroke();

    /* 궁수 실루엣 */
    c2.fillStyle = 'rgba(77,232,255,0.85)';
    c2.beginPath();
    c2.arc(w * 0.15, h * 0.62, w * 0.026, 0, TAU);
    c2.fill();
    c2.strokeStyle = 'rgba(77,232,255,0.85)';
    c2.lineWidth = Math.max(2, w * 0.016);
    c2.beginPath();
    c2.moveTo(w * 0.15, h * 0.65);
    c2.lineTo(w * 0.155, h * 0.74);
    c2.moveTo(w * 0.15, h * 0.68);
    c2.lineTo(w * 0.185, h * 0.66);
    c2.stroke();
    /* 활 */
    c2.strokeStyle = 'rgba(255,212,92,0.95)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.arc(w * 0.185, h * 0.66, w * 0.05, -1.1, 1.1);
    c2.stroke();
    c2.restore();

    c2.fillStyle = 'rgba(200,250,255,0.96)';
    c2.font = '900 ' + Math.round(h * 0.085) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('BULLSEYE', w / 2, h * 0.16);

    c2.fillStyle = 'rgba(255,79,216,0.85)';
    c2.font = '700 ' + Math.round(h * 0.04) + 'px ' + FONT;
    c2.fillText('WIND · FOCUS · RELEASE', w / 2, h * 0.235);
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
      '.na-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.na-host [hidden]{display:none !important;}',
      '.na-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.na-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(77,232,255,0.16),',
      'rgba(4,6,15,0.9) 55%,rgba(4,6,15,0.97));overflow:auto;}',
      '.na-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(14,20,48,0.97),rgba(8,5,18,0.98));',
      'border:1.5px solid rgba(77,232,255,0.42);box-shadow:0 0 38px rgba(77,232,255,0.14),0 0 74px rgba(255,79,216,0.10);}',
      '.na-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,212,92,0.8));}',
      '.na-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#ffd45c,#4de8ff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.na-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9e9ff;opacity:0.86;}',
      '.na-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f4;}',
      '.na-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b6c6d8;}',
      '.na-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.na-rules b{color:#ffd45c;font-weight:700;flex:0 0 52px;}',
      '.na-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#150d02;cursor:pointer;',
      'background:linear-gradient(90deg,#ffd45c,#4de8ff 58%,#a98bff);box-shadow:0 6px 24px rgba(77,232,255,0.26);}',
      '.na-btn:active{transform:scale(0.965);}',
      '.na-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(77,232,255,0.4);',
      'background:rgba(77,232,255,0.08);color:#cdf3ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.na-btn2:active{transform:scale(0.97);}',
      '.na-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8798ae;}',
      '.na-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.na-stat{padding:9px 6px;border-radius:12px;background:rgba(77,232,255,0.07);border:1px solid rgba(77,232,255,0.2);}',
      '.na-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#9fd8e8;}',
      '.na-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.na-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#c8faff;}',
      '.na-over-title.hot{background:linear-gradient(90deg,#ffd45c,#ff4fd8,#4de8ff);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.na-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#c8faff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(77,232,255,0.45);}',
      '.na-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.na-veil{padding:6px;}',
      '.na-card{padding:10px 14px 9px;border-radius:16px;}',
      '.na-ico{font-size:26px;}',
      '.na-title{font-size:18px;}',
      '.na-sub{font-size:8px;letter-spacing:1.5px;}',
      '.na-desc{display:none;}',
      '.na-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.na-rules li{margin-bottom:0;}',
      '.na-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.na-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.na-note{display:none;}',
      '.na-stats{gap:5px;margin-top:8px;}',
      '.na-stat{padding:5px 4px;}',
      '.na-stat span{font-size:8.5px;}',
      '.na-stat strong{font-size:15px;}',
      '.na-over-title{font-size:18px;}',
      '.na-scoreline{margin-top:4px;font-size:19px;}',
      '.na-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-na-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'na-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'na-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'na-veil');
    var startCard = el('div', 'na-card');
    startCard.appendChild(el('div', 'na-ico', '\uD83C\uDFF9'));
    startCard.appendChild(el('div', 'na-title', '네온 아처'));
    startCard.appendChild(el('div', 'na-sub', 'WIND OF THE BULLSEYE · NEON ARCHER'));
    startCard.appendChild(el('div', 'na-desc',
      '바람을 읽고, 각도와 장력을 맞춰 화살을 쏘세요. 움직이는 네온 과녁의 불스아이를 꿰뚫으면 ' +
      '화살이 돌아옵니다.'));
    var rules = el('ul', 'na-rules');
    var ruleData = [
      ['조준', '궁수에서 드래그 → 놓으면 발사'],
      ['바람', 'HUD의 풍향·풍속만큼 화살이 휜다'],
      ['과녁', '불스아이 10 · 링 6/3 · 황금 15'],
      ['화살', '불스아이/황금 명중 +1 · 라운드 +3'],
      ['피버', '3연속 불스아이 → 10초 점수 2배']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'na-btn', '\u25B6 사격 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'na-note', '화살 10발로 시작 · 라운드마다 바람이 거세집니다'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'na-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'na-card');
    pauseCard.appendChild(el('div', 'na-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'na-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'na-desc', '활시위를 느슨하게. 준비되면 다시 조준하세요.'));
    var resumeBtn = el('button', 'na-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'na-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'na-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'na-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'na-card gm-result-card');
    overCard.appendChild(el('div', 'na-ico', '\uD83C\uDFAF'));
    var overTitle = el('div', 'na-over-title', 'ARROWS OUT');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'na-sub', 'NEON ARCHER · WIND OF THE BULLSEYE'));
    var overScoreLine = el('div', 'na-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'na-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['BULLSEYE', 'bull'], ['ROUND', 'round']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'na-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'na-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'na-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'na-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';            /* ready | play | clear | over */
    var overShown = false;

    var score = 0;
    var bestScore = 0;
    var arrows = START_ARROWS;
    var round = 1;
    var roundNeed = 5;
    var roundKills = 0;
    var roundClearT = 0;
    var combo = 0;
    var maxCombo = 0;
    var bullseyes = 0;
    var bullStreak = 0;
    var throws = 0;
    var hits = 0;
    var goldHits = 0;
    var feverT = 0;
    var feverBannerT = 0;

    var wind = 0;
    var windTarget = 0;
    var windTimer = 0;
    var windStreaks = [];

    var aimAngle = -0.72;
    var aimPower = 0.52;
    var aiming = false;
    var charging = false;
    var chargeT = 0;
    var bowKick = 0;
    var releaseT = 0;

    var arrowsF = [];
    var targets = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var spawnT = 0;
    var spawnQueue = 0;

    var timeScale = 1;
    var slowT = 0;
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
      /* 4분할 등 작은 슬롯에서는 백킹 해상도를 낮춰 60fps 사수 */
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
      bg.addColorStop(0, '#04060f');
      bg.addColorStop(0.28, '#0a1030');
      bg.addColorStop(0.58, '#1c123f');
      bg.addColorStop(0.78, '#2a1240');
      bg.addColorStop(1, '#080a18');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      /* 별 */
      for (var i = 0; i < 150; i++) {
        var sx = Math.random() * VW;
        var sy = Math.random() * 640;
        var a = 0.1 + Math.random() * 0.55;
        g.fillStyle = 'rgba(200,235,255,' + a.toFixed(3) + ')';
        var s = Math.random() < 0.12 ? 2 : 1;
        g.fillRect(sx, sy, s, s);
      }

      /* 달 + 글로우 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var glow = g.createRadialGradient(372, 132, 6, 372, 132, 130);
      glow.addColorStop(0, 'rgba(255,120,225,0.30)');
      glow.addColorStop(0.5, 'rgba(255,90,220,0.10)');
      glow.addColorStop(1, 'rgba(255,90,220,0)');
      g.fillStyle = glow;
      g.fillRect(220, 0, 300, 300);
      var mg2 = g.createRadialGradient(366, 124, 4, 372, 132, 30);
      mg2.addColorStop(0, 'rgba(255,238,252,0.98)');
      mg2.addColorStop(0.55, 'rgba(255,214,246,0.9)');
      mg2.addColorStop(1, 'rgba(226,150,225,0.55)');
      g.fillStyle = mg2;
      g.beginPath();
      g.arc(372, 132, 27, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(196,120,210,0.20)';
      g.beginPath();
      g.arc(364, 124, 7, 0, TAU);
      g.arc(381, 141, 4.5, 0, TAU);
      g.arc(370, 143, 3, 0, TAU);
      g.fill();
      g.restore();
      /* 초승달 음영 — 빛 합성 모드를 끄고 어둡게 깎는다 */
      g.save();
      g.globalCompositeOperation = 'source-over';
      var shade = g.createRadialGradient(388, 122, 2, 388, 122, 26);
      shade.addColorStop(0, 'rgba(10,8,26,0.94)');
      shade.addColorStop(0.72, 'rgba(10,8,26,0.88)');
      shade.addColorStop(1, 'rgba(10,8,26,0)');
      g.fillStyle = shade;
      g.beginPath();
      g.arc(388, 122, 26, 0, TAU);
      g.fill();
      g.restore();

      /* 원경 스카이라인 */
      function skyline(baseY, col, alpha, minH, maxH, seed) {
        g.save();
        g.fillStyle = col;
        g.globalAlpha = alpha;
        var x = -20;
        var k = seed || 1;
        while (x < VW + 40) {
          var w = 14 + ((k * 37) % 26);
          var h = minH + ((k * 53) % Math.max(1, (maxH - minH)));
          g.fillRect(x, baseY - h, w, h);
          /* 창문 불빛 */
          g.globalAlpha = alpha * 0.9;
          for (var wy = baseY - h + 8; wy < baseY - 8; wy += 11) {
            for (var wx = x + 4; wx < x + w - 4; wx += 8) {
              if ((wx + wy + k) % 7 < 2) {
                g.fillStyle = ((wx + k) % 5 === 0) ? 'rgba(255,120,225,0.5)' : 'rgba(120,225,255,0.45)';
                g.fillRect(wx, wy, 2, 3);
                g.fillStyle = col;
              }
            }
          }
          g.globalAlpha = alpha;
          x += w + 3 + ((k * 7) % 9);
          k += 13;
        }
        g.restore();
      }
      skyline(520, '#0c1430', 0.95, 60, 180, 3);
      skyline(560, '#111a3c', 0.9, 40, 120, 11);

      /* 수평 안개 */
      var haze = g.createLinearGradient(0, 470, 0, 620);
      haze.addColorStop(0, 'rgba(255,79,216,0)');
      haze.addColorStop(0.55, 'rgba(120,60,190,0.16)');
      haze.addColorStop(1, 'rgba(77,232,255,0.05)');
      g.fillStyle = haze;
      g.fillRect(0, 470, VW, 160);

      /* 사격장 바닥 */
      g.save();
      var fg = g.createLinearGradient(0, 700, 0, VH);
      fg.addColorStop(0, '#0a1526');
      fg.addColorStop(0.35, '#080f1e');
      fg.addColorStop(1, '#03060d');
      g.fillStyle = fg;
      g.fillRect(0, GROUND_Y, VW, VH - GROUND_Y);
      /* 원근 격자 */
      g.strokeStyle = 'rgba(77,232,255,0.16)';
      g.lineWidth = 1;
      for (var r = 0; r < 9; r++) {
        var yy = GROUND_Y + Math.pow(r / 8, 1.7) * (VH - GROUND_Y);
        g.beginPath(); g.moveTo(0, yy); g.lineTo(VW, yy); g.stroke();
      }
      for (var cc = 0; cc <= 14; cc++) {
        var bx = (cc / 14) * VW;
        g.beginPath();
        g.moveTo(240 + (bx - 240) * 0.12, GROUND_Y);
        g.lineTo(bx, VH);
        g.stroke();
      }
      /* 네온 바닥 라인 */
      g.strokeStyle = 'rgba(77,232,255,0.85)';
      g.lineWidth = 2.4;
      g.shadowColor = 'rgba(77,232,255,0.9)';
      g.shadowBlur = 14;
      g.beginPath(); g.moveTo(0, GROUND_Y); g.lineTo(VW, GROUND_Y); g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255,79,216,0.45)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, GROUND_Y + 5); g.lineTo(VW, GROUND_Y + 5); g.stroke();
      g.restore();

      /* 사수 위치 표시 링 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = 'rgba(255,212,92,0.35)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(96, GROUND_Y + 2, 64, 15, 0, 0, TAU);
      g.stroke();
      g.restore();

      /* 상단 페이드 */
      var top = g.createLinearGradient(0, 0, 0, 110);
      top.addColorStop(0, 'rgba(4,6,15,0.94)');
      top.addColorStop(1, 'rgba(4,6,15,0)');
      g.fillStyle = top;
      g.fillRect(0, 0, VW, 110);

      return cvs;
    }

    /* ---------------- 3-8. 연출 헬퍼 ---------------- */
    function addText(x, y, text, color, size, life) {
      if (texts.length > 24) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color || C.white,
        size: size || 18, life: 0, max: life || 0.9,
        vy: -62, vx: rnd(-14, 14)
      });
    }
    function addBanner(text, sub, color, life) {
      banners.length = 0;
      banners.push({ text: text, sub: sub || '', color: color || C.gold, life: 0, max: life || 1.5 });
    }
    function addRing(x, y, color, r0, r1, life, width) {
      if (rings.length > 20) { rings.shift(); }
      rings.push({ x: x, y: y, color: color, r0: r0, r1: r1, life: 0, max: life || 0.5, w: width || 3 });
    }
    function burst(x, y, color, n, speed, ang) {
      var count = n || 10;
      for (var i = 0; i < count; i++) {
        var a = (ang === undefined || ang === null) ? rnd(0, TAU) : ang + rnd(-1.3, 1.3);
        var sp = rnd(50, speed || 340);
        if (parts.length > 220) { parts.shift(); }
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: 0, max: rnd(0.26, 0.7),
          color: Math.random() < 0.25 ? '#ffffff' : color,
          size: rnd(1.4, 3.4), grav: 300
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

    /* ---------------- 3-9. 과녁 ---------------- */
    function targetCount() { return Math.min(2 + Math.ceil(round * 0.8), 6); }
    function roundNeedFor(r) { return 4 + Math.ceil(r * 0.8); }

    function spawnTarget(force) {
      var alive = 0;
      for (var i = 0; i < targets.length; i++) { if (!targets[i].dead) { alive++; } }
      if (!force && alive >= targetCount()) { return; }

      var r = round;
      var R = clamp(36 - (r - 1) * 1.0, 26, 36);
      var gold = (r >= 2 && Math.random() < 0.15);
      if (gold) { R = Math.max(18, R - 9); }

      var motions = ['h', 'v'];
      if (r >= 2) { motions.push('c'); }
      if (r >= 3) { motions.push('d'); }
      var motion = pick(motions);

      var x0 = 0, y0 = 0, amp = 0, tries = 0, ok = false;
      while (tries < 24 && !ok) {
        tries++;
        if (motion === 'h') {
          amp = rnd(32, 64);
          x0 = rnd(226 + amp, 440 - amp);
          y0 = rnd(150, 520);
        } else if (motion === 'v') {
          amp = rnd(40, 78);
          x0 = rnd(238, 438);
          y0 = rnd(180 + amp, 500 - amp);
        } else if (motion === 'c') {
          amp = rnd(34, 58);
          x0 = rnd(258 + amp, 428 - amp);
          y0 = rnd(200 + amp * 0.7, 490 - amp * 0.7);
        } else {
          amp = rnd(36, 62);
          x0 = rnd(244 + amp, 428 - amp);
          y0 = rnd(180 + amp * 0.5, 500 - amp * 0.5);
        }
        ok = true;
        for (var j = 0; j < targets.length; j++) {
          var t2 = targets[j];
          if (t2.dead) { continue; }
          if (Math.hypot(t2.hx - x0, t2.hy - y0) < (R + t2.R) * 2 + 22) { ok = false; break; }
        }
      }
      if (!ok) { x0 = rnd(250, 420); y0 = rnd(180, 480); amp = 30; }

      var spd = clamp(0.34 + r * 0.1, 0.34, 1.7) * (0.82 + Math.random() * 0.42);
      var shield = null;
      if (r >= 3) {
        var chance = clamp(0.18 + (r - 3) * 0.12, 0, 0.72);
        if (Math.random() < chance) {
          shield = {
            a: rnd(0, TAU),
            span: rnd(1.05, 1.75),
            spd: (Math.random() < 0.5 ? -1 : 1) * rnd(0.55, 0.9 + r * 0.09)
          };
        }
      }

      targets.push({
        hx: x0, hy: y0, x: x0, y: y0, R: R, kind: gold ? 'gold' : 'normal',
        motion: motion, phase: rnd(0, TAU), speed: spd, amp: amp,
        shield: shield, dead: false, born: 0, hitT: 0, pulse: rnd(0, TAU)
      });

      /* 등장 연출 */
      addRing(x0, y0, gold ? C.gold : C.cyan, R * 0.4, R * 2.1, 0.45, 2);
    }

    function resetTargets() {
      targets.length = 0;
      var n = targetCount();
      for (var i = 0; i < n; i++) { spawnTarget(true); }
    }

    function updateTargets(dt) {
      for (var i = 0; i < targets.length; i++) {
        var t = targets[i];
        t.born = Math.min(1, t.born + dt * 3.4);
        t.pulse += dt * 2.2;
        if (t.hitT > 0) { t.hitT = Math.max(0, t.hitT - dt); }
        if (t.dead) { continue; }
        t.phase += t.speed * dt;
        var s = Math.sin(t.phase);
        if (t.motion === 'h') {
          t.x = t.hx + s * t.amp;
          t.y = t.hy;
        } else if (t.motion === 'v') {
          t.x = t.hx;
          t.y = t.hy + s * t.amp;
        } else if (t.motion === 'c') {
          t.x = t.hx + Math.cos(t.phase) * t.amp;
          t.y = t.hy + Math.sin(t.phase) * t.amp * 0.72;
        } else {
          t.x = t.hx + s * t.amp;
          t.y = t.hy + Math.cos(t.phase) * t.amp * 0.55;
        }
        if (t.shield) { t.shield.a += t.shield.spd * dt; }
      }
      /* 사라진 과녁 정리 */
      for (var k = targets.length - 1; k >= 0; k--) {
        if (targets[k].dead && targets[k].hitT <= 0) { targets.splice(k, 1); }
      }
    }

    /* ---------------- 3-10. 화살 ---------------- */
    function fire() {
      if (!started || paused || over || destroyed) { return; }
      if (arrows <= 0) {
        SFX.empty();
        addText(BOW_X + 40, BOW_Y - 40, '화살 없음', C.red, 16, 0.8);
        return;
      }
      if (arrowsF.length >= MAX_FLIGHT) { return; }
      arrows--;
      throws++;
      var ang = aimAngle;
      var pow = clamp(aimPower, 0.12, 1);
      var sp = 620 + pow * 800;
      arrowsF.push({
        x: BOW_X + Math.cos(ang) * 30,
        y: BOW_Y + Math.sin(ang) * 30,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        rot: ang,
        trail: [],
        dead: false,
        life: 0
      });
      bowKick = 1;
      releaseT = 0.16;
      SFX.release();
      SFX.whoosh();
      burst(BOW_X + Math.cos(ang) * 32, BOW_Y + Math.sin(ang) * 32, C.cyan2, 7, 190, ang);
      shake(2.4, 0.16);
    }

    function landArrow(a) {
      a.dead = true;
      SFX.land();
      addRing(a.x, Math.min(a.y, GROUND_Y - 2), C.steel, 2, 16, 0.32, 1.5);
      burst(a.x, Math.min(a.y, GROUND_Y - 2), 'rgba(160,200,255,0.8)', 5, 130);
    }

    function deflectTarget(t, a) {
      a.dead = true;
      SFX.deflect();
      addText(t.x, t.y - t.R - 16, 'BLOCK', C.pink, 15, 0.8);
      addRing(t.x, t.y, C.pink, t.R + 10, t.R + 34, 0.35, 2.5);
      burst(a.x, a.y, C.pink, 10, 220);
      t.hitT = 0.22;
      shake(3, 0.2);
    }

    function hitTarget(t, a, dist) {
      a.dead = true;
      hits++;
      var ratio = dist / t.R;
      var pts = 0;
      var label = '';
      var isBull = false;

      if (t.kind === 'gold') {
        pts = 15;
        label = 'GOLD +1';
        goldHits++;
        arrows += 1;
        SFX.gold();
      } else if (ratio < 0.38) {
        pts = 10;
        label = 'BULLSEYE';
        isBull = true;
        bullseyes++;
        bullStreak++;
        arrows += 1;
        SFX.bull();
      } else if (ratio < 0.72) {
        pts = 6;
        label = 'RING 6';
        bullStreak = 0;
        SFX.hit();
      } else {
        pts = 3;
        label = 'RING 3';
        bullStreak = 0;
        SFX.hit();
      }

      combo++;
      if (combo > maxCombo) { maxCombo = combo; }
      var mult = 1 + Math.min(combo, 12) * 0.12;
      var mult2 = feverT > 0 ? 2 : 1;
      var gain = Math.round(pts * mult * mult2);
      score += gain;

      t.dead = true;
      t.hitT = 0.3;
      roundKills++;

      addText(t.x, t.y - t.R - 8, '+' + fmt(gain), isBull ? C.gold : (t.kind === 'gold' ? C.gold2 : C.cyan2),
        isBull ? 24 : 19, isBull ? 1.1 : 0.85);
      if (label) {
        addText(t.x, t.y + t.R + 18, label, isBull ? C.gold : C.pink2, isBull ? 16 : 13, 0.9);
      }
      addRing(t.x, t.y, isBull ? C.gold : (t.kind === 'gold' ? C.gold : C.cyan), t.R * 0.3, t.R * 3.1, 0.5, isBull ? 4 : 2.6);
      burst(t.x, t.y, isBull ? C.gold : (t.kind === 'gold' ? C.gold2 : C.cyan), isBull ? 30 : 18, isBull ? 480 : 330);

      if (isBull) {
        slowT = 0.3;
        shake(9, 0.34);
        flash('255,212,92', 0.36, 0.3);
      } else if (t.kind === 'gold') {
        shake(5, 0.26);
        flash('255,240,170', 0.26, 0.26);
      } else {
        shake(3.2, 0.18);
      }

      if (bullStreak >= 3 && feverT <= 0) {
        bullStreak = 0;
        startFever();
      }

      spawnT = Math.max(spawnT, 0.32);
      if (roundKills >= roundNeed) { roundClear(); }
    }

    function updateArrows(dt) {
      for (var i = 0; i < arrowsF.length; i++) {
        var a = arrowsF[i];
        if (a.dead) { continue; }
        a.life += dt;
        var steps = Math.max(1, Math.min(6, Math.ceil(Math.hypot(a.vx, a.vy) * dt / 5)));
        var h = dt / steps;
        for (var s = 0; s < steps; s++) {
          a.vx += wind * WIND_ACC * h;
          a.vy += GRAVITY * h;
          a.x += a.vx * h;
          a.y += a.vy * h;
          a.rot = Math.atan2(a.vy, a.vx);

          /* 충돌 */
          for (var j = 0; j < targets.length; j++) {
            var t = targets[j];
            if (t.dead) { continue; }
            var dx = a.x - t.x;
            var dy = a.y - t.y;
            var d = Math.hypot(dx, dy);
            if (t.shield && d > t.R + 4 && d < t.R + 24) {
              var ang = Math.atan2(dy, dx);
              if (Math.abs(angDiff(ang, t.shield.a)) < t.shield.span * 0.5) {
                deflectTarget(t, a);
                break;
              }
            }
            if (d <= t.R) {
              hitTarget(t, a, d);
              break;
            }
          }
          if (a.dead) { break; }
          if (a.y > GROUND_Y - 2 || a.x > VW + 60 || a.x < -60 || a.y < -80) {
            landArrow(a);
            break;
          }
        }
        if (!a.dead) {
          a.trail.push({ x: a.x, y: a.y });
          if (a.trail.length > 16) { a.trail.shift(); }
        }
      }
      for (var k = arrowsF.length - 1; k >= 0; k--) {
        if (arrowsF[k].dead) { arrowsF.splice(k, 1); }
      }
    }

    /* ---------------- 3-11. 라운드 · 피버 · 종료 ---------------- */
    function startFever() {
      feverT = FEVER_TIME;
      feverBannerT = 1.6;
      SFX.fever();
      addBanner('\uD83D\uDD25 EAGLE EYE FEVER', '조준 가이드 연장 · 점수 2배 10초', C.gold, 1.7);
      shake(7, 0.4);
      flash('255,212,92', 0.4, 0.4);
      burst(240, 420, C.gold, 40, 520);
    }

    function roundClear() {
      if (phase === 'clear' || over) { return; }
      phase = 'clear';
      roundClearT = 1.15;
      arrows += 3;
      score += 20 * round;
      SFX.round();
      addBanner('ROUND ' + round + ' CLEAR', '+' + fmt(20 * round) + '점 · 화살 +3', C.lime, 1.4);
      flash('141,255,192', 0.22, 0.35);
      addRing(240, 420, C.lime, 40, 380, 0.7, 3);
      for (var i = 0; i < targets.length; i++) {
        if (!targets[i].dead) {
          burst(targets[i].x, targets[i].y, C.lime, 8, 220);
          targets[i].dead = true;
        }
      }
    }

    function nextRound() {
      round++;
      roundKills = 0;
      roundNeed = roundNeedFor(round);
      phase = 'play';
      windTimer = 0;
      windTarget = clamp(rnd(-1, 1) * (0.34 + round * 0.11), -1, 1);
      addBanner('ROUND ' + round, '바람 ' + (Math.abs(windTarget) * 5 + 1).toFixed(1) + ' · 과녁 ' + roundNeed + '개', C.cyan, 1.3);
      resetTargets();
      SFX.round();
      if (arrows <= 0) { endRun(); }
    }

    function endRun() {
      if (over) { return; }
      over = true;
      phase = 'over';
      timeScale = 1;
      slowT = 0;
      aiming = false;
      charging = false;
      arrowsF.length = 0;
      SFX.over();
      if (typeof A.setBest === 'function') { try { A.setBest(score); } catch (e) { } }
      var coins = Math.min(40, Math.round(score / 55) + bullseyes * 2);
      if (typeof A.addCoins === 'function') { A.addCoins(coins, '네온 아처'); }
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      bestScore = Math.max(bestScore, score);
      if (typeof A.getBest === 'function') {
        try { bestScore = Math.max(bestScore, Number(A.getBest()) || 0); } catch (e) { }
      }
      overTitle.textContent = bullseyes >= 12 ? 'LEGENDARY ARCHER' : (bullseyes >= 6 ? 'EAGLE EYE' : 'ARROWS OUT');
      overTitle.className = 'na-over-title' + (bullseyes >= 6 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.bull.textContent = String(bullseyes);
      overRefs.round.textContent = 'R' + round;
      var acc = throws ? Math.round(hits / throws * 100) : 0;
      overNote.textContent = '명중률 ' + acc + '% · 최대 콤보 ×' + (1 + Math.min(maxCombo, 12) * 0.12).toFixed(2) +
        ' · 황금 과녁 ' + goldHits + '회';
      overVeil.hidden = false;
      overShown = true;
    }

    /* ---------------- 3-12. 업데이트 ---------------- */
    function update(dt, rdt) {
      if (!started) { return; }

      if (!paused && !over) {
        /* 피버 */
        if (feverT > 0) {
          feverT = Math.max(0, feverT - rdt);
          if (feverT <= 0) {
            addBanner('FEVER END', '다시 3연속 불스아이에 도전!', C.violet, 1.1);
          }
        }
        if (feverBannerT > 0) { feverBannerT = Math.max(0, feverBannerT - rdt); }

        /* 바람 변화 */
        windTimer += rdt;
        if (windTimer > 7.5) {
          windTimer = 0;
          windTarget = clamp(rnd(-1, 1) * (0.34 + round * 0.11), -1, 1);
        }
        wind = lerp(wind, windTarget, Math.min(1, rdt * 0.9));

        /* 조준 */
        if (charging) {
          chargeT += rdt;
          aimPower = clamp(0.16 + chargeT / 1.05, 0.16, 1);
        }

        updateTargets(dt);
        updateArrows(dt);

        /* 과녁 리스폰 */
        if (spawnT > 0) { spawnT = Math.max(0, spawnT - dt); }
        if (phase === 'play' && spawnT <= 0) {
          var alive = 0;
          for (var i = 0; i < targets.length; i++) { if (!targets[i].dead) { alive++; } }
          if (alive < targetCount()) { spawnTarget(false); spawnT = 0.4; }
        }

        /* 라운드 클리어 타이머 */
        if (phase === 'clear') {
          roundClearT -= rdt;
          if (roundClearT <= 0) { nextRound(); }
        }

        /* 종료 판정 */
        if (!over && arrows <= 0 && arrowsF.length === 0 && phase === 'play') {
          endRun();
        }
      }

      /* 연출 감쇠 (일시정지 중에도 자연스럽게 멈추도록) */
      if (slowT > 0) { slowT = Math.max(0, slowT - rdt); }
      timeScale = slowT > 0 ? 0.34 : 1;
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - rdt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - rdt); }
      if (bowKick > 0) { bowKick = Math.max(0, bowKick - rdt * 6); }
      if (releaseT > 0) { releaseT = Math.max(0, releaseT - rdt); }

      var i2;
      for (i2 = parts.length - 1; i2 >= 0; i2--) {
        var p = parts[i2];
        p.life += dt;
        if (p.life >= p.max) { parts.splice(i2, 1); continue; }
        p.vy += p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (i2 = rings.length - 1; i2 >= 0; i2--) {
        rings[i2].life += dt;
        if (rings[i2].life >= rings[i2].max) { rings.splice(i2, 1); }
      }
      for (i2 = texts.length - 1; i2 >= 0; i2--) {
        var tx = texts[i2];
        tx.life += dt;
        if (tx.life >= tx.max) { texts.splice(i2, 1); continue; }
        tx.x += tx.vx * dt;
        tx.y += tx.vy * dt;
        tx.vy *= 0.965;
      }
      for (i2 = banners.length - 1; i2 >= 0; i2--) {
        banners[i2].life += dt;
        if (banners[i2].life >= banners[i2].max) { banners.splice(i2, 1); }
      }

      /* 바람 입자 */
      for (i2 = windStreaks.length - 1; i2 >= 0; i2--) {
        var ws = windStreaks[i2];
        ws.x += (ws.sp + wind * 260) * dt;
        if (ws.x < -60 || ws.x > VW + 60) { windStreaks.splice(i2, 1); }
      }
      if (windStreaks.length < 16 && Math.abs(wind) > 0.08 && Math.random() < 0.3) {
        windStreaks.push({
          x: wind > 0 ? -30 : VW + 30,
          y: rnd(90, GROUND_Y - 40),
          len: rnd(18, 54),
          sp: wind > 0 ? rnd(60, 140) : -rnd(60, 140),
          a: rnd(0.05, 0.2)
        });
      }

      /* 실시간 점수 보고 */
      reportT += rdt;
      if (reportT > 0.25) {
        reportT = 0;
        if (score > lastReported && typeof A.setBest === 'function') {
          lastReported = score;
          try { A.setBest(score); } catch (e) { }
        }
      }
    }

    /* ---------------- 3-13. 그리기 ---------------- */
    /* 과녁 스프라이트 캐시 — 4분할에서도 60fps 유지 (매 프레임 그라디언트/섀도 제거) */
    var spriteCache = {};
    function targetSprite(kind, R) {
      var rr = Math.max(8, Math.round(R));
      var key = kind + '_' + rr;
      if (spriteCache[key]) { return spriteCache[key]; }
      var pad = Math.ceil(rr * 2.1);
      var size = pad * 2;
      var cvs = document.createElement('canvas');
      cvs.width = size * 2;
      cvs.height = size * 2;
      var g = cvs.getContext('2d');
      g.scale(2, 2);
      var cx = pad, cy = pad;
      var col = (kind === 'gold') ? '#ffd45c' : '#4de8ff';

      /* 글로우 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var gl = g.createRadialGradient(cx, cy, rr * 0.2, cx, cy, rr * 2.0);
      gl.addColorStop(0, kind === 'gold' ? 'rgba(255,212,92,0.30)' : 'rgba(77,232,255,0.22)');
      gl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl;
      g.beginPath();
      g.arc(cx, cy, rr * 2.0, 0, TAU);
      g.fill();
      g.restore();

      /* 판 */
      var disc = g.createRadialGradient(cx - rr * 0.3, cy - rr * 0.35, rr * 0.1, cx, cy, rr);
      if (kind === 'gold') {
        disc.addColorStop(0, 'rgba(90,66,10,0.92)');
        disc.addColorStop(1, 'rgba(38,24,4,0.94)');
      } else {
        disc.addColorStop(0, 'rgba(10,32,52,0.92)');
        disc.addColorStop(1, 'rgba(4,12,24,0.94)');
      }
      g.fillStyle = disc;
      g.beginPath();
      g.arc(cx, cy, rr, 0, TAU);
      g.fill();

      /* 링 */
      g.shadowColor = col;
      g.shadowBlur = 12;
      g.strokeStyle = col;
      g.lineWidth = 2.6;
      g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.stroke();
      g.lineWidth = 1.8;
      g.strokeStyle = kind === 'gold' ? 'rgba(255,242,176,0.95)' : 'rgba(200,250,255,0.9)';
      g.beginPath(); g.arc(cx, cy, rr * 0.72, 0, TAU); g.stroke();
      g.lineWidth = 1.6;
      g.strokeStyle = kind === 'gold' ? '#ffd45c' : '#ff4fd8';
      g.beginPath(); g.arc(cx, cy, rr * 0.4, 0, TAU); g.stroke();
      g.shadowBlur = 0;

      spriteCache[key] = { cvs: cvs, pad: pad };
      return spriteCache[key];
    }

    function drawTarget(t) {
      var born = t.born;
      var sc = 1 + (1 - born) * 0.45;
      var alpha = born;
      var R = t.R * sc;

      var sp = targetSprite(t.kind, t.R);
      var pad = sp.pad * sc;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(sp.cvs, t.x - pad, t.y - pad, pad * 2, pad * 2);

      /* 불스아이 점 */
      var bp = 0.7 + Math.sin(t.pulse) * 0.3;
      ctx.fillStyle = t.kind === 'gold' ? 'rgba(255,255,220,0.95)' : 'rgba(255,255,255,0.92)';
      ctx.beginPath(); ctx.arc(t.x, t.y, 2.6 * bp, 0, TAU); ctx.fill();

      /* 황금 별 */
      if (t.kind === 'gold') {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.rotate(t.pulse * 0.4);
        ctx.strokeStyle = 'rgba(255,240,170,' + (0.5 + bp * 0.4).toFixed(2) + ')';
        ctx.lineWidth = 1.2;
        for (var s2 = 0; s2 < 4; s2++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(t.R * 0.55, 0);
          ctx.lineTo(t.R * 1.25, 0);
          ctx.stroke();
        }
        ctx.restore();
      }

      /* 방해 실드 */
      if (t.shield && !t.dead) {
        var sh = t.shield;
        ctx.save();
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = 'rgba(255,79,216,0.95)';
        ctx.shadowColor = 'rgba(255,79,216,0.9)';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(t.x, t.y, R + 14, sh.a - sh.span / 2, sh.a + sh.span / 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,200,240,0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(t.x, t.y, R + 14, sh.a - sh.span / 2, sh.a + sh.span / 2);
        ctx.stroke();
        /* 실드 끝 노드 */
        var e1 = sh.a - sh.span / 2, e2 = sh.a + sh.span / 2;
        ctx.fillStyle = 'rgba(255,150,235,0.95)';
        ctx.beginPath();
        ctx.arc(t.x + Math.cos(e1) * (R + 14), t.y + Math.sin(e1) * (R + 14), 2.6, 0, TAU);
        ctx.arc(t.x + Math.cos(e2) * (R + 14), t.y + Math.sin(e2) * (R + 14), 2.6, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      /* 피격 플래시 */
      if (t.hitT > 0) {
        ctx.globalAlpha = alpha * Math.min(1, t.hitT * 3);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath(); ctx.arc(t.x, t.y, R * 1.12, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawArcher() {
      var ang = aimAngle;
      var pow = aimPower;
      var kick = bowKick;
      var sway = Math.sin(tGlobal * 1.6) * 1.2;

      ctx.save();
      /* 그림자 */
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(BOW_X - 14, GROUND_Y + 1, 26, 6, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;

      /* 다리 */
      ctx.strokeStyle = 'rgba(120,200,235,0.9)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(BOW_X - 16, GROUND_Y - 34 + sway);
      ctx.lineTo(BOW_X - 24, GROUND_Y - 1);
      ctx.moveTo(BOW_X - 12, GROUND_Y - 34 + sway);
      ctx.lineTo(BOW_X - 2, GROUND_Y - 1);
      ctx.stroke();

      /* 몸통 */
      var bodyG = ctx.createLinearGradient(BOW_X - 26, GROUND_Y - 70, BOW_X + 6, GROUND_Y - 20);
      bodyG.addColorStop(0, 'rgba(30,120,180,0.95)');
      bodyG.addColorStop(1, 'rgba(12,52,92,0.95)');
      ctx.fillStyle = bodyG;
      roundRect(ctx, BOW_X - 26, GROUND_Y - 70 + sway, 22, 40, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(77,232,255,0.75)';
      ctx.lineWidth = 1.4;
      roundRect(ctx, BOW_X - 26, GROUND_Y - 70 + sway, 22, 40, 9);
      ctx.stroke();

      /* 머리 */
      ctx.fillStyle = 'rgba(190,235,255,0.95)';
      ctx.beginPath();
      ctx.arc(BOW_X - 14, GROUND_Y - 78 + sway, 9, 0, TAU);
      ctx.fill();
      /* 눈빛 */
      ctx.fillStyle = 'rgba(77,232,255,1)';
      ctx.fillRect(BOW_X - 9,GROUND_Y - 80 + sway, 4, 2);

      /* 뒤로 묶은 머리 */
      ctx.strokeStyle = 'rgba(255,79,216,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(BOW_X - 21, GROUND_Y - 80 + sway);
      ctx.quadraticCurveTo(BOW_X - 34, GROUND_Y - 76 + sway, BOW_X - 30, GROUND_Y - 64 + sway);
      ctx.stroke();

      /* 활 + 조준 팔 (회전) */
      ctx.save();
      ctx.translate(BOW_X - 4, BOW_Y + sway);
      ctx.rotate(ang + kick * -0.06);
      /* 팔 */
      ctx.strokeStyle = 'rgba(120,200,235,0.92)';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(-2, 2);
      ctx.lineTo(-6, 10);
      ctx.stroke();

      /* 활 몸체 */
      ctx.shadowColor = 'rgba(255,212,92,0.95)';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(255,212,92,0.98)';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(0, 0, 25, -1.06, 1.06);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 25, -1.06, 1.06);
      ctx.stroke();
      ctx.shadowBlur = 0;

      /* 시위 */
      var tipY = Math.sin(1.06) * 25;
      var tipX = Math.cos(1.06) * 25;
      var pull = 5 + pow * 17;
      ctx.strokeStyle = 'rgba(200,250,255,0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tipX, -tipY);
      ctx.lineTo(tipX - pull, 0);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      /* 걸린 화살 (조준 중) */
      if (aiming || charging) {
        ctx.strokeStyle = 'rgba(200,250,255,0.95)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tipX - pull, 0);
        ctx.lineTo(tipX - pull + 40, 0);
        ctx.stroke();
        ctx.fillStyle = C.cyan2;
        ctx.beginPath();
        ctx.moveTo(tipX - pull + 44, 0);
        ctx.lineTo(tipX - pull + 36, -3);
        ctx.lineTo(tipX - pull + 36, 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      /* 텐션 게이지 (조준 중) */
      if (aiming || charging) {
        var gx = BOW_X + 18, gy = GROUND_Y - 96;
        var gw = 74, gh = 7;
        ctx.save();
        roundRect(ctx, gx, gy, gw, gh, 3.5);
        ctx.fillStyle = 'rgba(4,10,20,0.75)';
        ctx.fill();
        var grd = ctx.createLinearGradient(gx, 0, gx + gw, 0);
        grd.addColorStop(0, C.cyan);
        grd.addColorStop(0.62, C.gold);
        grd.addColorStop(1, C.pink);
        roundRect(ctx, gx + 1, gy + 1, Math.max(2, (gw - 2) * pow), gh - 2, 3);
        ctx.fillStyle = grd;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1;
        roundRect(ctx, gx, gy, gw, gh, 3.5);
        ctx.stroke();
        ctx.fillStyle = 'rgba(200,240,255,0.85)';
        ctx.font = '700 8px ' + FONT;
        ctx.textAlign = 'left';
        ctx.fillText('POWER ' + Math.round(pow * 100) + '%', gx, gy - 4);
        ctx.restore();
      }
      ctx.restore();
    }

    function drawAimGuide() {
      if (!(aiming || charging) || over || paused) { return; }
      var ang = aimAngle;
      var pow = clamp(aimPower, 0.12, 1);
      var sp = 620 + pow * 800;
      var px = BOW_X + Math.cos(ang) * 30;
      var py = BOW_Y + Math.sin(ang) * 30;
      var vx = Math.cos(ang) * sp;
      var vy = Math.sin(ang) * sp;
      var step = 0.045;
      var total = feverT > 0 ? 1.25 : 0.7;
      var n = Math.floor(total / step);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < n; i++) {
        vx += wind * WIND_ACC * step;
        vy += GRAVITY * step;
        px += vx * step;
        py += vy * step;
        if (py > GROUND_Y || px > VW + 20) { break; }
        var a = (1 - i / n) * (feverT > 0 ? 0.9 : 0.55);
        ctx.fillStyle = feverT > 0
          ? 'rgba(255,212,92,' + a.toFixed(3) + ')'
          : 'rgba(120,240,255,' + a.toFixed(3) + ')';
        var rad = feverT > 0 ? 2.6 : 2.0;
        ctx.beginPath();
        ctx.arc(px, py, rad * (1 - i / n * 0.4), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawArrow(a) {
      /* 잔상 */
      if (a.trail && a.trail.length > 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var i = 0; i < a.trail.length - 1; i++) {
          var t0 = a.trail[i];
          var t1 = a.trail[i + 1];
          var al = (i / a.trail.length) * 0.65;
          ctx.strokeStyle = feverT > 0
            ? 'rgba(255,212,92,' + al.toFixed(3) + ')'
            : 'rgba(77,232,255,' + al.toFixed(3) + ')';
          ctx.lineWidth = 1 + (i / a.trail.length) * 3.4;
          ctx.beginPath();
          ctx.moveTo(t0.x, t0.y);
          ctx.lineTo(t1.x, t1.y);
          ctx.stroke();
        }
        ctx.restore();
      }
      /* 화살 몸체 */
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.shadowColor = feverT > 0 ? 'rgba(255,212,92,0.95)' : 'rgba(120,240,255,0.95)';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = '#eafcff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      /* 깃 */
      ctx.strokeStyle = feverT > 0 ? C.gold : C.pink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-24, 0); ctx.lineTo(-30, -4);
      ctx.moveTo(-24, 0); ctx.lineTo(-30, 4);
      ctx.stroke();
      /* 촉 */
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(4, -3.6);
      ctx.lineTo(4, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawScene() {
      ctx.drawImage(backdrop, 0, 0);

      /* 바람 흐름 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < windStreaks.length; i++) {
        var ws = windStreaks[i];
        ctx.strokeStyle = feverT > 0
          ? 'rgba(255,212,92,' + ws.a.toFixed(3) + ')'
          : 'rgba(150,230,255,' + ws.a.toFixed(3) + ')';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(ws.x, ws.y);
        ctx.lineTo(ws.x - Math.sign(ws.sp) * ws.len, ws.y + 2);
        ctx.stroke();
      }
      ctx.restore();

      /* 과녁 */
      for (var j = 0; j < targets.length; j++) {
        drawTarget(targets[j]);
      }

      /* 조준 가이드 */
      drawAimGuide();

      /* 날아가는 화살 */
      for (var k = 0; k < arrowsF.length; k++) {
        drawArrow(arrowsF[k]);
      }

      /* 궁수 */
      drawArcher();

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
        var rad = lerp(rg.r0, rg.r1, t2);
        ctx.globalAlpha = (1 - t2) * 0.9;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = rg.w * (1 - t2 * 0.5);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rad, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      /* 점수 텍스트 */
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
        vg.addColorStop(0, 'rgba(255,212,92,0)');
        vg.addColorStop(1, 'rgba(255,212,92,' + (slowT / 0.3 * 0.18).toFixed(3) + ')');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, VW, VH);
      }
    }

    function drawHud() {
      /* 상단 패널 */
      ctx.save();
      ctx.fillStyle = 'rgba(4,8,18,0.72)';
      roundRect(ctx, 10, 10, VW - 20, 54, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(77,232,255,0.28)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, 10, 10, VW - 20, 54, 14);
      ctx.stroke();

      /* 점수 */
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(150,215,240,0.9)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillText('SCORE', 22, 27);
      ctx.fillStyle = '#eafcff';
      ctx.font = '800 20px ' + FONT;
      ctx.fillText(fmt(score), 22, 47);

      /* 라운드 */
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(150,215,240,0.9)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillText('ROUND', 240, 27);
      ctx.fillStyle = C.gold;
      ctx.font = '800 19px ' + FONT;
      ctx.fillText(String(round), 240, 47);

      /* 화살 아이콘 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(150,215,240,0.9)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillText('ARROWS', VW - 22, 27);
      var shown = Math.min(arrows, 6);
      var ax = VW - 24;
      if (arrows > 6) {
        ctx.fillStyle = '#eafcff';
        ctx.font = '800 13px ' + FONT;
        ctx.fillText('×' + arrows, VW - 24, 46);
        ax = VW - 46;
      }
      for (var i = 0; i < shown; i++) {
        ctx.strokeStyle = C.cyan2;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(ax, 44);
        ctx.lineTo(ax - 12, 44);
        ctx.stroke();
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.moveTo(ax, 44);
        ctx.lineTo(ax - 4, 41.5);
        ctx.lineTo(ax - 4, 46.5);
        ctx.closePath();
        ctx.fill();
        ax -= 16;
      }
      if (arrows <= 0) {
        ctx.fillStyle = C.red;
        ctx.font = '800 13px ' + FONT;
        ctx.fillText('0', VW - 24, 46);
      }
      ctx.restore();

      /* 바람 게이지 */
      ctx.save();
      var wx = 20, wy = 76, ww = 150, wh = 20;
      ctx.fillStyle = 'rgba(4,8,18,0.68)';
      roundRect(ctx, wx, wy, ww, wh, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(77,232,255,0.22)';
      ctx.lineWidth = 1;
      roundRect(ctx, wx, wy, ww, wh, 10);
      ctx.stroke();
      /* 중심선 */
      ctx.strokeStyle = 'rgba(160,220,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy + 3);
      ctx.lineTo(wx + ww / 2, wy + wh - 3);
      ctx.stroke();
      var mag = Math.abs(wind);
      var dir = wind >= 0 ? 1 : -1;
      var barW = (ww / 2 - 4) * mag;
      var bx = dir > 0 ? wx + ww / 2 : wx + ww / 2 - barW;
      var wcol = mag > 0.66 ? C.red : (mag > 0.33 ? C.gold : C.cyan);
      ctx.fillStyle = wcol;
      roundRect(ctx, bx, wy + 4, Math.max(1, barW), wh - 8, 4);
      ctx.fill();
      ctx.fillStyle = '#dff3ff';
      ctx.font = '700 8px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText('WIND', wx + 6, wy + wh / 2 + 3);
      ctx.textAlign = 'center';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillStyle = wcol;
      ctx.fillText((dir > 0 ? '\u25B6 ' : '\u25C0 ') + mag.toFixed(1), wx + ww / 2, wy + wh / 2 + 3.5);
      ctx.restore();

      /* 콤보 */
      if (combo > 1) {
        ctx.save();
        ctx.textAlign = 'center';
        var cs = 1 + Math.min(combo, 12) * 0.02;
        ctx.translate(360, 92);
        ctx.scale(cs, cs);
        ctx.fillStyle = combo >= 8 ? C.gold : C.pink2;
        ctx.font = '900 16px ' + FONT;
        ctx.shadowColor = combo >= 8 ? 'rgba(255,212,92,0.8)' : 'rgba(255,79,216,0.8)';
        ctx.shadowBlur = 10;
        ctx.fillText('COMBO ×' + combo, 0, 0);
        ctx.restore();
      }

      /* 피버 게이지 */
      if (feverT > 0) {
        ctx.save();
        var fw = VW - 40;
        var fx = 20, fy = 104;
        ctx.fillStyle = 'rgba(40,16,6,0.8)';
        roundRect(ctx, fx, fy, fw, 15, 7.5);
        ctx.fill();
        var fg2 = ctx.createLinearGradient(fx, 0, fx + fw, 0);
        fg2.addColorStop(0, C.gold);
        fg2.addColorStop(0.5, C.orange);
        fg2.addColorStop(1, C.pink);
        roundRect(ctx, fx + 1.5, fy + 1.5, (fw - 3) * (feverT / FEVER_TIME), 12, 6);
        ctx.fillStyle = fg2;
        ctx.fill();
        ctx.fillStyle = '#1a0c04';
        ctx.font = '900 9px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('\uD83D\uDD25 EAGLE EYE FEVER  ' + feverT.toFixed(1) + 's  ·  SCORE ×2', VW / 2, fy + 11);
        ctx.restore();
      }

      /* 불스아이 연속 표시 */
      if (bullStreak > 0 && feverT <= 0) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,212,92,0.92)';
        ctx.font = '800 10px ' + FONT;
        ctx.fillText('BULLSEYE ' + bullStreak + '/3 \u2192 FEVER', VW / 2, feverT > 0 ? 132 : 96);
        ctx.restore();
      }

      /* 배너 */
      for (var b = 0; b < banners.length; b++) {
        var bn = banners[b];
        var t = bn.life / bn.max;
        var inA = Math.min(1, t * 6);
        var outA = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
        var al = Math.min(inA, outA);
        var yy = 200 + (1 - Math.min(1, t * 4)) * 18;
        ctx.save();
        ctx.globalAlpha = Math.max(0, al);
        ctx.textAlign = 'center';
        ctx.font = '900 24px ' + FONT;
        var tw = ctx.measureText(bn.text).width;
        var sw2 = 0;
        if (bn.sub) { ctx.font = '700 11.5px ' + FONT; sw2 = ctx.measureText(bn.sub).width; }
        var bw = Math.max(tw, sw2) + 52;
        var bh = bn.sub ? 52 : 40;
        ctx.fillStyle = 'rgba(4,8,18,0.74)';
        roundRect(ctx, VW / 2 - bw / 2, yy - 27, bw, bh, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,220,255,0.18)';
        ctx.lineWidth = 1;
        roundRect(ctx, VW / 2 - bw / 2, yy - 27, bw, bh, 14);
        ctx.stroke();
        ctx.fillStyle = bn.color;
        ctx.font = '900 24px ' + FONT;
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

    function drawFlash() {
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
      drawFlash();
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
      var dt = rdt * (slowT > 0 ? 0.34 : 1);
      update(dt, rdt);
      draw();
    }

    /* ---------------- 3-15. 입력 ---------------- */
    function updateAimFromPoint(px, py) {
      var dx = px - BOW_X;
      var dy = py - BOW_Y;
      var dist = Math.hypot(dx, dy);
      var ang = Math.atan2(dy, dx);
      if (dx < 6) { ang = -1.42; }
      aimAngle = clamp(ang, -1.5, -0.03);
      aimPower = clamp((dist - 34) / 300, 0.14, 1);
    }

    function onPointerDown(e) {
      if (!started || paused || over || destroyed) { return; }
      if (e && e.preventDefault) { e.preventDefault(); }
      SFX.unlock();
      var p = toVirtual(e.clientX, e.clientY);
      aiming = true;
      charging = false;
      updateAimFromPoint(p.x, p.y);
      SFX.draw();
      try { if (canvas.setPointerCapture && e.pointerId !== undefined) { canvas.setPointerCapture(e.pointerId); } } catch (err) { }
    }

    function onPointerMove(e) {
      if (!aiming || paused || over) { return; }
      if (e && e.preventDefault) { e.preventDefault(); }
      var p = toVirtual(e.clientX, e.clientY);
      updateAimFromPoint(p.x, p.y);
    }

    function onPointerUp(e) {
      if (!aiming) { return; }
      aiming = false;
      if (paused || over) { return; }
      try { if (canvas.releasePointerCapture && e && e.pointerId !== undefined) { canvas.releasePointerCapture(e.pointerId); } } catch (err) { }
      fire();
    }

    function onPointerCancel() {
      aiming = false;
    }

    function onKeyDown(e) {
      if (!started || paused || over || destroyed) { return; }
      var k = e.key;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') {
        aimAngle = clamp(aimAngle - 0.06, -1.5, -0.03);
        e.preventDefault();
      } else if (k === 'ArrowDown' || k === 's' || k === 'S') {
        aimAngle = clamp(aimAngle + 0.06, -1.5, -0.03);
        e.preventDefault();
      } else if (k === ' ' || k === 'Spacebar') {
        e.preventDefault();
        if (e.repeat) { return; }
        if (!charging) {
          charging = true;
          chargeT = 0;
          SFX.unlock();
          SFX.draw();
        }
      }
    }

    function onKeyUp(e) {
      var k = e.key;
      if (k === ' ' || k === 'Spacebar') {
        if (charging) {
          charging = false;
          chargeT = 0;
          if (!paused && !over && started) { fire(); }
        }
        try { e.preventDefault(); } catch (err) { }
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
      arrows = START_ARROWS;
      round = 1;
      roundKills = 0;
      roundNeed = roundNeedFor(1);
      roundClearT = 0;
      combo = 0;
      maxCombo = 0;
      bullseyes = 0;
      bullStreak = 0;
      throws = 0;
      hits = 0;
      goldHits = 0;
      feverT = 0;
      feverBannerT = 0;
      wind = 0;
      windTarget = clamp(rnd(-0.5, 0.5), -1, 1);
      windTimer = 0;
      windStreaks.length = 0;
      arrowsF.length = 0;
      targets.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      banners.length = 0;
      spawnT = 0.6;
      timeScale = 1;
      slowT = 0;
      shakeT = 0;
      flashT = 0;
      aimAngle = -0.72;
      aimPower = 0.52;
      aiming = false;
      charging = false;
      chargeT = 0;
      bowKick = 0;
      releaseT = 0;
      lastReported = -1;
      reportT = 0;
      over = false;
      overShown = false;
      paused = false;
      phase = 'play';
      overVeil.hidden = true;
      pauseVeil.hidden = true;
    }

    function startRun() {
      resetState();
      started = true;
      startVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
      SFX.round();
      resetTargets();
      addBanner('ROUND 1', '바람 ' + (Math.abs(windTarget) * 5 + 1).toFixed(1) + ' · 과녁 ' + roundNeed + '개', C.cyan, 1.4);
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
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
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
      arrowsF = []; targets = []; parts = []; rings = []; texts = []; banners = [];
    }

    /* ---------------- 3-17. 이벤트 · 부팅 ---------------- */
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
    window.addEventListener('keyup', onKeyUp);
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
          started: started, paused: paused, over: over, phase: phase,
          score: score, best: (typeof A.getBest === 'function') ? (Number(A.getBest()) || 0) : bestScore,
          arrows: arrows, round: round, roundKills: roundKills, roundNeed: roundNeed,
          combo: combo, maxCombo: maxCombo, bullseyes: bullseyes, bullStreak: bullStreak,
          throws: throws, hits: hits, gold: goldHits, fever: Math.round(feverT * 10) / 10,
          wind: Math.round(wind * 100) / 100,
          flying: arrowsF.length, targets: targets.filter(function (t) { return !t.dead; }).length,
          aiming: aiming, fps: Math.round(fpsAvg)
        };
      },
      __qaStart: startRun,
      __qaAim: function (ang, pow) {
        if (typeof ang === 'number') { aimAngle = clamp(ang, -1.5, -0.03); }
        if (typeof pow === 'number') { aimPower = clamp(pow, 0.14, 1); }
        aiming = true;
        return { angle: aimAngle, power: aimPower };
      },
      __qaFire: function () { aiming = false; fire(); return arrows; },
      __qaShootAt: function (idx) {
        /* QA — 실제 물리로 과녁 중심을 맞추는 발사각/파워를 수치 탐색 */
        var t = targets[Number(idx) || 0];
        if (!t || t.dead) {
          t = null;
          for (var q = 0; q < targets.length; q++) { if (!targets[q].dead) { t = targets[q]; break; } }
        }
        if (!t || t.dead) { return null; }
        var bestA = aimAngle, bestP = aimPower, found = false, bp = 1;
        for (var pi = 0; pi < 8 && !found; pi++) {
          var pow = 1 - pi * 0.075;
          for (var ai = 0; ai < 150; ai++) {
            var ang = -1.48 + ai * 0.0096;
            var sp = 620 + pow * 800;
            var px = BOW_X + Math.cos(ang) * 30;
            var py = BOW_Y + Math.sin(ang) * 30;
            var vx = Math.cos(ang) * sp;
            var vy = Math.sin(ang) * sp;
            var h = 1 / 120;
            for (var s = 0; s < 300; s++) {
              vx += wind * WIND_ACC * h;
              vy += GRAVITY * h;
              px += vx * h;
              py += vy * h;
              if (py > GROUND_Y || px > VW + 40) { break; }
              var tt = (s + 1) * h;
              var ph = t.phase + t.speed * tt;
              var txx = t.x, tyy = t.y;
              if (t.motion === 'h') { txx = t.hx + Math.sin(ph) * t.amp; tyy = t.hy; }
              else if (t.motion === 'v') { txx = t.hx; tyy = t.hy + Math.sin(ph) * t.amp; }
              else if (t.motion === 'c') { txx = t.hx + Math.cos(ph) * t.amp; tyy = t.hy + Math.sin(ph) * t.amp * 0.72; }
              else { txx = t.hx + Math.sin(ph) * t.amp; tyy = t.hy + Math.cos(ph) * t.amp * 0.55; }
              if (Math.hypot(px - txx, py - tyy) < t.R * 0.3) { found = true; bestA = ang; bestP = pow; bp = pow; break; }
            }
            if (found) { break; }
          }
        }
        if (!found) { return null; }
        aimAngle = bestA; aimPower = bp; aiming = false; fire();
        return { angle: Math.round(bestA * 1000) / 1000, power: Math.round(bp * 1000) / 1000 };
      },
      __qaAddArrows: function (n) { arrows = Math.max(0, arrows + (Number(n) || 0)); return arrows; },
      __qaFever: function () { startFever(); return feverT; },
      __qaWind: function (v) { wind = clamp(Number(v) || 0, -1, 1); windTarget = wind; return wind; },
      __qaKill: function (i) {
        var t = targets[Number(i) || 0];
        if (!t || t.dead) { return null; }
        t.dead = true; roundKills++;
        burst(t.x, t.y, C.cyan, 12, 260);
        if (roundKills >= roundNeed) { roundClear(); }
        return roundKills;
      },
      __qaClearRound: function () { while (roundKills < roundNeed) { roundKills++; } roundClear(); return roundKills; },
      __qaOver: function () { arrows = 0; endRun(); return over; },
      __qaScore: function (v) { score = Math.max(0, Number(v) || 0); return score; },
      __qaNextRound: function () { nextRound(); return round; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-archer',
    title: '네온 아처: 바람의 명궁',
    name: '네온 아처: 바람의 명궁',
    icon: '\uD83C\uDFF9',
    genre: '스포츠',
    desc: '바람을 뚫고 움직이는 네온 과녁을 꿰뚫는 포물선 활쏘기. 드래그로 각도·장력을 잡고 놓으면 화살이 날아갑니다. 불스아이 10점·링 6/3점·황금 과녁 15점, 3연속 불스아이면 🔥 EAGLE EYE FEVER로 조준 가이드가 길어지고 점수가 2배. 방해 실드와 점점 거세지는 바람을 읽으며 화살 10발로 최고 점수에 도전하세요.',
    accents: ['#ffd45c', '#4de8ff'],
    keywords: '활 양궁 궁수 화살 과녁 불스아이 바람 포물선 사격 명중 콤보 피버 아처 archer bow arrow target wind bullseye parabola shooter',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
