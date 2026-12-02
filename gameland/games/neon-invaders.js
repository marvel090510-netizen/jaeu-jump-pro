/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON GALAXY INVADERS — SQUADRON STRIKE  (id: neon-invaders)
 * ----------------------------------------------------------------------------
 *  v5.4 신작 2호 (88번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 하단 네온 스타 파이터를 드래그(또는 좌우 키)로 움직이며 자동 연사.
 *      탭(짧게 톡)하면 부스트 연사 1.4초.
 *    · 상단 5열×8행 네온 에일리언 편대(정찰병·방패병·다이빙 공격기·지휘관)가
 *      좌우로 진격하며 주기적으로 급강하 다이빙 공격.
 *    · 매 3웨이브마다 거대 🛸 모선(Mothership) 보스전.
 *    · 파괴 가능한 네온 에너지 방벽 3개 · 격추 시 파워업 드롭
 *      (트윈 레이저 · 스프레드 3발 · 쉴드 회복 · 슬로모).
 *    · 연속 격추 콤보 · 15콤보 → ⚡ HYPER LASER FEVER 8초
 *      (관통 메가 레이저 + 점수 2배 + 네온 잔상).
 *    · 하트 3개 · 웨이브 클리어 보너스.
 *
 *  연출
 *    · 3레이어 스크롤 성운 · 스피드 라인 · 네온 폭발 파티클 · 화면 흔들림
 *    · 적 격추 시 파편 + 충격 링 + 점수 텍스트 · 보스 경보 · 피버 빔
 *    · WebAudio 레이저 · 폭발 · 피격 · 보스 경보 · 파워업 · 피버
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

  var HUD_H = 92;
  var PLAYER_Y = 762;
  var PLAYER_W = 46;
  var PLAYER_H = 34;

  var FORM_COLS = 8;
  var FORM_ROWS = 5;
  var FORM_X0 = 62;
  var FORM_DX = 47;
  var FORM_Y0 = 186;
  var FORM_DY = 45;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
  var EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";

  var C = {
    cyan: '#34e6ff', cyan2: '#c8faff', pink: '#ff4fd8', pink2: '#ffd6f6',
    lime: '#6dffab', gold: '#ffd45c', gold2: '#fff2b0', violet: '#a98bff',
    orange: '#ff9a4d', red: '#ff5470', white: '#eef9ff', ink: '#04060f',
    steel: '#9fb4d8'
  };

  var POWER = [
    { id: 'twin', label: '트윈 레이저', icon: '\u2694', color: '#34e6ff' },
    { id: 'spread', label: '스프레드 3발', icon: '\uD83D\uDD31', color: '#ffd45c' },
    { id: 'shield', label: '쉴드 회복', icon: '\uD83D\uDEE1', color: '#6dffab' },
    { id: 'slow', label: '슬로모', icon: '\u23F3', color: '#a98bff' }
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function dist2(ax, ay, bx, by) { var dx = ax - bx; var dy = ay - by; return dx * dx + dy * dy; }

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
   * 1. WebAudio 신스
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noiseBuf = null;
    var muted = false;

    function allowed() {
      if (typeof api.soundOn === 'boolean') { return api.soundOn; }
      return !muted;
    }
    function ac() {
      if (!allowed()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try { ctx = new AC(); } catch (e) { ctx = null; }
        if (!ctx) { return null; }
        master = ctx.createGain();
        master.gain.value = 0.4;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { } }
      return ctx;
    }
    function tone(o) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(Math.max(24, o.freq), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + o.dur); }
      var peak = o.gain == null ? 0.1 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + o.dur + 0.02);
    }
    function noise(dur, gain, freq, q, delay) {
      var c = ac();
      if (!c) { return; }
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.7), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq || 900;
      f.Q.value = q || 0.9;
      var g = c.createGain();
      g.gain.setValueAtTime(gain || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      laser: function () {
        tone({ freq: 1250, to: 420, dur: 0.07, type: 'square', gain: 0.055 });
        tone({ freq: 820, to: 300, dur: 0.06, type: 'sawtooth', gain: 0.03 });
      },
      enemyShot: function () {
        tone({ freq: 420, to: 200, dur: 0.1, type: 'sawtooth', gain: 0.045 });
      },
      hit: function () {
        noise(0.07, 0.07, 2200, 1.6);
        tone({ freq: 300, to: 180, dur: 0.07, type: 'square', gain: 0.05 });
      },
      explosion: function (big) {
        noise(big ? 0.5 : 0.26, big ? 0.2 : 0.11, big ? 420 : 900, 0.7);
        tone({ freq: big ? 160 : 220, to: 40, dur: big ? 0.5 : 0.26, type: 'sawtooth', gain: big ? 0.14 : 0.08 });
      },
      playerHit: function () {
        tone({ freq: 220, to: 70, dur: 0.4, type: 'sawtooth', gain: 0.15 });
        noise(0.3, 0.15, 520, 0.6);
      },
      powerup: function () {
        [520, 700, 880, 1180].forEach(function (f, i) {
          tone({ freq: f, dur: 0.13, type: 'triangle', gain: 0.09, delay: i * 0.05 });
        });
      },
      fever: function () {
        [392, 523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'square', gain: 0.08, delay: i * 0.055 });
        });
        noise(0.6, 0.08, 1500, 0.9);
      },
      alarm: function () {
        tone({ freq: 300, to: 220, dur: 0.3, type: 'square', gain: 0.09 });
        tone({ freq: 300, to: 220, dur: 0.3, type: 'square', gain: 0.09, delay: 0.38 });
      },
      clear: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'triangle', gain: 0.1, delay: i * 0.085 });
        });
      },
      over: function () {
        [392, 330, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.34, type: 'sawtooth', gain: 0.1, delay: i * 0.13 });
        });
        noise(0.6, 0.1, 300, 0.6);
      },
      ui: function () {
        tone({ freq: 760, to: 980, dur: 0.06, type: 'triangle', gain: 0.08 });
      }
    };
  }

  /* ==========================================================================
   * 2. 카드 프리뷰
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#05061a');
    g.addColorStop(0.5, '#0b1230');
    g.addColorStop(1, '#190b32');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var n1 = c2.createRadialGradient(w * 0.5, h * 0.34, 4, w * 0.5, h * 0.34, w * 0.66);
    n1.addColorStop(0, 'rgba(52,230,255,0.18)');
    n1.addColorStop(1, 'rgba(52,230,255,0)');
    c2.fillStyle = n1;
    c2.fillRect(0, 0, w, h);
    c2.restore();

    /* 별 */
    for (var s = 0; s < 40; s++) {
      c2.globalAlpha = 0.25 + ((s * 37) % 60) / 100;
      c2.fillStyle = s % 4 === 0 ? '#ffd6f6' : '#d8feff';
      c2.fillRect((s * 53) % w, (s * 97) % h, 1.3, 1.3);
    }
    c2.globalAlpha = 1;

    /* 편대 */
    var ew = w * 0.105;
    var eh = ew * 0.8;
    var cols = 6;
    var rows = 4;
    var x0 = (w - cols * ew * 1.32) / 2 + ew * 0.66;
    var y0 = h * 0.3;
    var palette = ['#34e6ff', '#6dffab', '#ff4fd8', '#ffd45c'];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var ex = x0 + c * ew * 1.32;
        var ey = y0 + r * eh * 1.5 + Math.sin(t * 2 + c * 0.6) * 2;
        var col = palette[(r * 2 + c) % palette.length];
        c2.save();
        c2.translate(ex, ey);
        c2.shadowColor = col;
        c2.shadowBlur = 10;
        c2.fillStyle = col;
        c2.beginPath();
        c2.moveTo(0, eh * 0.52);
        c2.lineTo(-ew * 0.5, -eh * 0.34);
        c2.lineTo(-ew * 0.18, -eh * 0.12);
        c2.lineTo(0, -eh * 0.52);
        c2.lineTo(ew * 0.18, -eh * 0.12);
        c2.lineTo(ew * 0.5, -eh * 0.34);
        c2.closePath();
        c2.fill();
        c2.restore();
      }
    }

    /* 플레이어 */
    var px = w * 0.5 + Math.sin(t * 1.2) * w * 0.16;
    var py = h * 0.83;
    c2.save();
    c2.translate(px, py);
    c2.shadowColor = '#34e6ff';
    c2.shadowBlur = 14;
    c2.fillStyle = '#c8faff';
    c2.beginPath();
    c2.moveTo(0, -w * 0.07);
    c2.lineTo(w * 0.075, w * 0.045);
    c2.lineTo(w * 0.022, w * 0.03);
    c2.lineTo(w * 0.022, w * 0.062);
    c2.lineTo(-w * 0.022, w * 0.062);
    c2.lineTo(-w * 0.022, w * 0.03);
    c2.lineTo(-w * 0.075, w * 0.045);
    c2.closePath();
    c2.fill();
    c2.restore();

    /* 레이저 */
    c2.save();
    c2.strokeStyle = 'rgba(52,230,255,0.85)';
    c2.lineWidth = Math.max(1.5, w * 0.009);
    c2.shadowColor = '#34e6ff';
    c2.shadowBlur = 10;
    c2.beginPath();
    c2.moveTo(px, py - w * 0.07);
    c2.lineTo(px - w * 0.01, py - h * 0.5);
    c2.moveTo(px, py - w * 0.07);
    c2.lineTo(px + w * 0.01, py - h * 0.5);
    c2.stroke();
    c2.restore();

    c2.fillStyle = 'rgba(200,250,255,0.97)';
    c2.font = '900 ' + Math.round(h * 0.08) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('INVADERS', w / 2, h * 0.16);
    c2.fillStyle = 'rgba(255,79,216,0.85)';
    c2.font = '700 ' + Math.round(h * 0.036) + 'px ' + FONT;
    c2.fillText('SQUADRON STRIKE', w / 2, h * 0.232);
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
      '.nvi-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nvi-host [hidden]{display:none !important;}',
      '.nvi-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nvi-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.16),',
      'rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));overflow:auto;}',
      '.nvi-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(14,18,46,0.97),rgba(9,5,20,0.98));',
      'border:1.5px solid rgba(255,79,216,0.42);box-shadow:0 0 38px rgba(255,79,216,0.14),0 0 74px rgba(52,230,255,0.10);}',
      '.nvi-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,79,216,0.8));}',
      '.nvi-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#34e6ff,#ff4fd8,#ffd45c);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nvi-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9e9ff;opacity:0.86;}',
      '.nvi-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f4;}',
      '.nvi-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b6c6d8;}',
      '.nvi-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.nvi-rules b{color:#ff4fd8;font-weight:700;flex:0 0 54px;}',
      '.nvi-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#150a1e;cursor:pointer;',
      'background:linear-gradient(90deg,#34e6ff,#a98bff 58%,#ff4fd8);box-shadow:0 6px 24px rgba(255,79,216,0.26);}',
      '.nvi-btn:active{transform:scale(0.965);}',
      '.nvi-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(255,79,216,0.4);',
      'background:rgba(255,79,216,0.08);color:#ffd6f6;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nvi-btn2:active{transform:scale(0.97);}',
      '.nvi-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8798ae;}',
      '.nvi-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nvi-stat{padding:9px 6px;border-radius:12px;background:rgba(255,79,216,0.07);border:1px solid rgba(255,79,216,0.2);}',
      '.nvi-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#f0b6e0;}',
      '.nvi-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nvi-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#ffd6f6;}',
      '.nvi-over-title.hot{background:linear-gradient(90deg,#ffd45c,#ff4fd8,#34e6ff);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nvi-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#c8faff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(52,230,255,0.45);}',
      '.nvi-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nvi-veil{padding:6px;}',
      '.nvi-card{padding:10px 14px 9px;border-radius:16px;}',
      '.nvi-ico{font-size:26px;}',
      '.nvi-title{font-size:18px;}',
      '.nvi-sub{font-size:8px;letter-spacing:1.5px;}',
      '.nvi-desc{display:none;}',
      '.nvi-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.nvi-rules li{margin-bottom:0;}',
      '.nvi-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nvi-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nvi-note{display:none;}',
      '.nvi-stats{gap:5px;margin-top:8px;}',
      '.nvi-stat{padding:5px 4px;}',
      '.nvi-stat span{font-size:8.5px;}',
      '.nvi-stat strong{font-size:15px;}',
      '.nvi-over-title{font-size:18px;}',
      '.nvi-scoreline{margin-top:4px;font-size:19px;}',
      '.nvi-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nvi-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nvi-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nvi-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nvi-veil');
    var startCard = el('div', 'nvi-card');
    startCard.appendChild(el('div', 'nvi-ico', '\uD83D\uDC7E'));
    startCard.appendChild(el('div', 'nvi-title', '네온 갤럭시 인베이더'));
    startCard.appendChild(el('div', 'nvi-sub', 'SQUADRON STRIKE · NEON INVADERS'));
    startCard.appendChild(el('div', 'nvi-desc',
      '화면을 드래그하면 스타 파이터가 따라오고 레이저는 자동 연사됩니다. ' +
      '짧게 톡 치면 부스트 연사! 방벽을 엄폐물로 쓰며 편대를 격추하세요.'));
    var rules = el('ul', 'nvi-rules');
    var ruleData = [
      ['조작', '드래그 이동 · 탭 부스트'],
      ['편대', '5열×8행 진격 · 다이빙'],
      ['보스', '매 3웨이브 🛸 모선전'],
      ['파워업', '트윈 · 스프레드 · 쉴드 · 슬로모'],
      ['피버', '15콤보 → 8초 메가 레이저']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nvi-btn', '\u25B6 웨이브 1 출격');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nvi-note', '하트 3개 · 웨이브마다 편대가 빨라집니다'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nvi-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nvi-card');
    pauseCard.appendChild(el('div', 'nvi-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nvi-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nvi-desc', '엔진을 식히는 중입니다. 준비되면 다시 출격하세요.'));
    var resumeBtn = el('button', 'nvi-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nvi-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nvi-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nvi-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nvi-card gm-result-card');
    overCard.appendChild(el('div', 'nvi-ico', '\uD83D\uDC7E'));
    var overTitle = el('div', 'nvi-over-title', 'SQUADRON DOWN');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nvi-sub', 'NEON GALAXY INVADERS · SQUADRON STRIKE'));
    var overScoreLine = el('div', 'nvi-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nvi-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['WAVE', 'wave'], ['KILLS', 'kills']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'nvi-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nvi-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nvi-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nvi-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';                /* ready | play | waveclear | over */

    var score = 0;
    var bestScore = 0;
    var wave = 1;
    var kills = 0;
    var hearts = 3;
    var maxCombo = 0;

    var combo = 0;
    var comboT = 0;
    var feverT = 0;
    var feverBanner = 0;

    var player = { x: VW / 2, y: PLAYER_Y, vx: 0, invuln: 0, tilt: 0, alive: true };
    var fireT = 0;
    var burstT = 0;
    var burstCd = 0;
    var slowT = 0;
    var twinT = 0;
    var spreadT = 0;
    var shield = 0;

    var enemies = [];
    var bullets = [];
    var ebullets = [];
    var powerups = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var beams = [];

    var form = { x: 0, y: 0, dir: 1, speed: 26, step: 0 };
    var fireTimer = 2;
    var diveTimer = 3.2;
    var waveT = 0;
    var waveClearT = 0;
    var waveBonus = 0;

    var boss = null;
    var bossWarn = 0;

    var shakeT = 0;
    var shakeDur = 0.3;
    var shakeMag = 0;
    var flashT = 0;
    var flashDur = 0.3;
    var flashA = 0;
    var flashCol = '120,240,255';

    var stars = [];
    var nebula = [];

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

    /* ---------------- 3-7. 배경 ---------------- */
    function buildStars() {
      stars = [];
      for (var i = 0; i < 130; i++) {
        stars.push({
          x: Math.random() * VW,
          y: Math.random() * VH,
          z: Math.random() < 0.25 ? 2 : (Math.random() < 0.55 ? 1 : 0),
          s: Math.random() * 1.6 + 0.6
        });
      }
      nebula = [
        { x: 120, y: 220, r: 210, c: 'rgba(52,230,255,0.10)' },
        { x: 380, y: 380, r: 220, c: 'rgba(255,79,216,0.09)' },
        { x: 240, y: 660, r: 240, c: 'rgba(169,139,255,0.07)' }
      ];
    }

    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');
      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#05061a');
      bg.addColorStop(0.4, '#080d24');
      bg.addColorStop(0.78, '#140b2c');
      bg.addColorStop(1, '#05060f');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < nebula.length; i++) {
        var n = nebula[i];
        var rg = g.createRadialGradient(n.x, n.y, 6, n.x, n.y, n.r);
        rg.addColorStop(0, n.c);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg;
        g.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
      }
      g.restore();

      /* 원경 성운 점 */
      g.save();
      for (var d = 0; d < 260; d++) {
        var dx = Math.random() * VW;
        var dy = Math.random() * VH;
        g.globalAlpha = 0.08 + Math.random() * 0.22;
        g.fillStyle = Math.random() < 0.3 ? '#ffd6f6' : '#c8faff';
        g.fillRect(dx, dy, 1.2, 1.2);
      }
      g.restore();

      /* 하단 격자 바닥 */
      g.save();
      g.strokeStyle = 'rgba(52,230,255,0.07)';
      g.lineWidth = 1;
      for (var gy = 700; gy < VH; gy += 22) {
        g.beginPath(); g.moveTo(0, gy); g.lineTo(VW, gy); g.stroke();
      }
      for (var gx = 0; gx < VW; gx += 40) {
        g.beginPath(); g.moveTo(gx, 700); g.lineTo(gx + 30, VH); g.stroke();
      }
      g.restore();

      /* 좌우 레일 */
      g.save();
      var rl = g.createLinearGradient(0, 0, 26, 0);
      rl.addColorStop(0, 'rgba(255,79,216,0.10)');
      rl.addColorStop(1, 'rgba(255,79,216,0)');
      g.fillStyle = rl;
      g.fillRect(0, HUD_H, 26, VH - HUD_H);
      var rr = g.createLinearGradient(VW, 0, VW - 26, 0);
      rr.addColorStop(0, 'rgba(52,230,255,0.10)');
      rr.addColorStop(1, 'rgba(52,230,255,0)');
      g.fillStyle = rr;
      g.fillRect(VW - 26, HUD_H, 26, VH - HUD_H);
      g.strokeStyle = 'rgba(52,230,255,0.18)';
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(10, HUD_H); g.lineTo(10, VH); g.stroke();
      g.beginPath(); g.moveTo(VW - 10, HUD_H); g.lineTo(VW - 10, VH); g.stroke();
      g.restore();

      return cvs;
    }

    /* ---------------- 3-8. 편대 · 웨이브 ---------------- */
    function enemyStats(type, w) {
      var bonus = 1 + (w - 1) * 0.16;
      if (type === 'scout') { return { hp: Math.ceil(1 * bonus), pts: 100, w: 32, h: 24, speed: 1 }; }
      if (type === 'shield') { return { hp: Math.ceil(2 * bonus), pts: 160, w: 34, h: 26, speed: 0.9 }; }
      if (type === 'diver') { return { hp: Math.ceil(1 * bonus), pts: 220, w: 30, h: 26, speed: 1.3 }; }
      return { hp: Math.ceil(3 * bonus), pts: 320, w: 36, h: 30, speed: 0.8 };
    }

    function typeForCell(row, col) {
      if (row === 0) { return 'commander'; }
      if (row === 1 && (col % 2 === 0)) { return 'shield'; }
      if (row >= 3 && (col % 3 === 1)) { return 'diver'; }
      return 'scout';
    }

    function buildFormation() {
      enemies = [];
      form.x = 0;
      form.y = 0;
      form.dir = 1;
      form.speed = 24 + Math.min(30, (wave - 1) * 3);
      for (var r = 0; r < FORM_ROWS; r++) {
        for (var c = 0; c < FORM_COLS; c++) {
          var type = typeForCell(r, c);
          var st = enemyStats(type, wave);
          var bx = FORM_X0 + c * FORM_DX;
          var by = FORM_Y0 + r * FORM_DY;
          enemies.push({
            type: type, row: r, col: c, hp: st.hp, maxHp: st.hp, pts: st.pts,
            w: st.w, h: st.h, x: bx, y: by, bx: bx, by: by,
            state: 'form', t: Math.random() * TAU, hitT: 0,
            dvx: 0, dvy: 0, spin: 0
          });
        }
      }
      fireTimer = 1.6;
      diveTimer = 3.4;
    }

    function startWave(n) {
      wave = n;
      bullets.length = 0;
      ebullets.length = 0;
      powerups.length = 0;
      boss = null;
      bossWarn = 0;
      waveT = 0;
      waveClearT = 0;
      phase = 'play';
      if (n % 3 === 0) {
        buildFormationEmptyBoss();
      } else {
        buildFormation();
        addBanner('WAVE ' + n, '편대 격추 · 15콤보면 하이퍼 레이저', C.cyan, 1.5);
      }
    }

    function buildFormationEmptyBoss() {
      enemies = [];
      bossWarn = 2.1;
      addBanner('WARNING', '거대 모선 접근 중 — 보스전', C.red, 2.1);
      SFX.alarm();
      boss = {
        x: VW / 2, y: 150, w: 210, h: 96, hp: 0, maxHp: 0,
        t: 0, dir: 1, pattern: 'volley', patT: 2.2, shotT: 0.8,
        sweepT: 0, sweepAngle: 0, minionT: 3, hitT: 0, entering: true
      };
      boss.maxHp = 90 + wave * 42;
      boss.hp = boss.maxHp;
      form.speed = 30;
    }

    function formationBounds() {
      var minX = 1e9;
      var maxX = -1e9;
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.state === 'dead') { continue; }
        minX = Math.min(minX, e.x - e.w / 2);
        maxX = Math.max(maxX, e.x + e.w / 2);
      }
      if (minX > maxX) { return null; }
      return { minX: minX, maxX: maxX };
    }

    /* ---------------- 3-9. 방벽 ---------------- */
    var barrierDefs = [
      { cx: 108, cy: 636 },
      { cx: 240, cy: 636 },
      { cx: 372, cy: 636 }
    ];
    var barriers = [];
    function buildBarriers() {
      barriers = [];
      for (var b = 0; b < barrierDefs.length; b++) {
        var def = barrierDefs[b];
        var blocks = [];
        for (var r = 0; r < 4; r++) {
          for (var c = 0; c < 7; c++) {
            /* 아치형: 아래 2줄 가운데를 비운다 */
            if (r >= 2 && c >= 2 && c <= 4) { continue; }
            blocks.push({ x: def.cx - 40 + c * 12, y: def.cy - 22 + r * 12, hp: 3, w: 11, h: 11 });
          }
        }
        barriers.push({ cx: def.cx, blocks: blocks });
      }
    }

    function hitBarrierAt(x, y, dmg, fromPlayer) {
      for (var b = 0; b < barriers.length; b++) {
        var blocks = barriers[b].blocks;
        for (var i = 0; i < blocks.length; i++) {
          var bl = blocks[i];
          if (bl.hp <= 0) { continue; }
          if (x > bl.x - bl.w / 2 && x < bl.x + bl.w / 2 && y > bl.y - bl.h / 2 && y < bl.y + bl.h / 2) {
            if (fromPlayer) { return false; }
            bl.hp -= dmg;
            if (bl.hp <= 0) {
              burst(bl.x, bl.y, C.lime, 4, 130);
            }
            return true;
          }
        }
      }
      return false;
    }

    /* ---------------- 3-10. 연출 헬퍼 ---------------- */
    function burst(x, y, color, n, spd) {
      if (parts.length > 300) { return; }
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        var v = rnd(spd * 0.2, spd);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: rnd(0.24, 0.6), t: 0, size: rnd(1.4, 3.4), color: color, g: 120
        });
      }
    }
    function addText(x, y, text, color, size, life) {
      texts.push({ x: x, y: y, text: text, color: color, size: size || 13, t: 0, life: life || 0.85, vy: -40 });
    }
    function addBanner(title, sub, color, life) {
      banners.push({ title: title, sub: sub || '', color: color || C.cyan, t: 0, life: life || 1.4 });
    }
    function shake(dur, mag) { shakeDur = dur; shakeT = dur; shakeMag = mag; }
    function flash(col, a, dur) { flashCol = col; flashA = a; flashDur = dur; flashT = dur; }

    /* ---------------- 3-11. 점수 · 콤보 · 피버 ---------------- */
    function addScore(base, x, y) {
      var gain = Math.round(base * (feverT > 0 ? 2 : 1));
      score += gain;
      addText(x, y - 12, '+' + fmt(gain), feverT > 0 ? C.gold2 : C.cyan2, 13, 0.8);
      return gain;
    }

    function registerKill(e) {
      kills++;
      combo++;
      comboT = 2.6;
      maxCombo = Math.max(maxCombo, combo);
      if (combo >= 15 && feverT <= 0) { startFever(); }
      addScore(e.pts + Math.min(300, combo * 12), e.x, e.y);
    }

    function startFever() {
      feverT = 8;
      feverBanner = 2;
      addBanner('HYPER LASER!', '8초 메가 레이저 · 점수 2배 · 관통', C.gold, 2);
      SFX.fever();
      flash('255,212,92', 0.18, 0.45);
      shake(0.3, 6);
    }

    /* ---------------- 3-12. 플레이어 ---------------- */
    function playerShoot() {
      if (feverT > 0) {
        /* 피버 동안은 메가 레이저가 대신한다 */
        return;
      }
      var rate = burstT > 0 ? 0.075 : 0.185;
      if (fireT > 0) { return; }
      fireT = rate;
      var px = player.x;
      var py = player.y - 20;
      var spd = 780;
      if (spreadT > 0) {
        bullets.push({ x: px, y: py, vx: 0, vy: -spd, dmg: 1, col: C.gold, big: false });
        bullets.push({ x: px, y: py, vx: -190, vy: -spd * 0.94, dmg: 1, col: C.gold, big: false });
        bullets.push({ x: px, y: py, vx: 190, vy: -spd * 0.94, dmg: 1, col: C.gold, big: false });
      } else if (twinT > 0) {
        bullets.push({ x: px - 11, y: py, vx: 0, vy: -spd, dmg: 1, col: C.cyan, big: false });
        bullets.push({ x: px + 11, y: py, vx: 0, vy: -spd, dmg: 1, col: C.cyan, big: false });
      } else {
        bullets.push({ x: px, y: py, vx: 0, vy: -spd, dmg: 1, col: C.cyan, big: false });
      }
      SFX.laser();
    }

    function hurtPlayer() {
      if (player.invuln > 0 || over) { return; }
      hearts--;
      player.invuln = 1.6;
      combo = 0;
      comboT = 0;
      SFX.playerHit();
      shake(0.45, 10);
      flash('255,84,112', 0.26, 0.45);
      burst(player.x, player.y, C.pink, 22, 260);
      rings.push({ x: player.x, y: player.y, r: 8, vr: 340, t: 0, life: 0.5, col: '255,84,112', lw: 3 });
      if (hearts <= 0) { endRun(); }
    }

    /* ---------------- 3-13. 적 발사 · 다이빙 ---------------- */
    function enemyFire() {
      var pool = [];
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.state === 'form') { pool.push(e); }
      }
      if (!pool.length) { return; }
      var shooter = pick(pool);
      var spd = 250 + Math.min(170, wave * 12);
      ebullets.push({
        x: shooter.x, y: shooter.y + shooter.h * 0.5, vx: 0, vy: spd,
        r: 5, big: false, from: 'enemy'
      });
      SFX.enemyShot();
    }

    function startDive() {
      var pool = [];
      for (var i = 0; i < enemies.length; i++) {
        if (enemies[i].state === 'form') { pool.push(enemies[i]); }
      }
      if (!pool.length) { return; }
      var n = Math.min(2, 1 + Math.floor(wave / 4));
      for (var k = 0; k < n; k++) {
        var e = pick(pool);
        if (e.state !== 'form') { continue; }
        e.state = 'dive';
        e.t = 0;
        var dx = player.x - e.x;
        var dy = player.y - e.y;
        var len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        var spd = 190 + wave * 9;
        e.dvx = dx / len * spd;
        e.dvy = Math.max(110, dy / len * spd);
        e.spin = rnd(-3, 3);
        e.swoop = rnd(-1, 1) > 0 ? 1 : -1;
      }
    }

    /* ---------------- 3-14. 보스 ---------------- */
    function updateBoss(dt) {
      if (!boss) { return; }
      boss.t += dt;
      if (boss.entering) {
        boss.y += (170 - boss.y) * Math.min(1, dt * 3);
        if (Math.abs(boss.y - 170) < 2) { boss.entering = false; boss.y = 170; }
        return;
      }
      boss.x += boss.dir * (44 + wave * 2) * dt;
      if (boss.x < 120) { boss.x = 120; boss.dir = 1; }
      if (boss.x > VW - 120) { boss.x = VW - 120; boss.dir = -1; }

      boss.patT -= dt;
      boss.shotT -= dt;
      if (boss.patT <= 0) {
        var pats = ['volley', 'sweep', 'minions'];
        boss.pattern = pick(pats);
        boss.patT = boss.pattern === 'sweep' ? 5.2 : 4.2;
        if (boss.pattern === 'sweep') { boss.sweepT = 1.15; boss.sweepAngle = 0; SFX.alarm(); }
      }

      if (boss.pattern === 'volley' && boss.shotT <= 0) {
        boss.shotT = Math.max(0.42, 0.95 - wave * 0.02);
        var fan = 7;
        for (var i = 0; i < fan; i++) {
          var a = Math.PI / 2 + (i - (fan - 1) / 2) * 0.2;
          ebullets.push({
            x: boss.x, y: boss.y + boss.h * 0.4,
            vx: Math.cos(a) * 240, vy: Math.sin(a) * 240,
            r: 6, big: true, from: 'boss'
          });
        }
        SFX.enemyShot();
      }

      if (boss.pattern === 'sweep') {
        if (boss.sweepT > 0) {
          boss.sweepT -= dt;
          boss.sweepAngle = Math.sin(boss.t * 2.6) * 0.5;
        } else {
          /* 스윕 빔: 아래로 레이저가 쓸고 내려간다 */
          boss.sweepY = (boss.sweepY || 0) + dt * 420;
          if (Math.abs(player.x - boss.x) < 44 && player.y > boss.y && player.invuln <= 0) {
            hurtPlayer();
          }
          burst(boss.x + rnd(-30, 30), boss.y + 50 + (boss.sweepY % 400), C.pink, 2, 90);
        }
      } else {
        boss.sweepY = 0;
      }

      if (boss.pattern === 'minions') {
        boss.minionT -= dt;
        if (boss.minionT <= 0) {
          boss.minionT = 2.4;
          for (var m = 0; m < 2; m++) {
            var mx = boss.x + rnd(-70, 70);
            enemies.push({
              type: 'scout', row: -1, col: -1, hp: 1, maxHp: 1, pts: 120,
              w: 30, h: 22, x: mx, y: boss.y + 40, bx: mx, by: boss.y + 40,
              state: 'dive', t: 0, hitT: 0, dvx: rnd(-70, 70), dvy: 220, spin: 0, swoop: 1
            });
          }
        }
      }
    }

    function damageBoss(dmg, x, y) {
      if (!boss) { return; }
      boss.hp -= dmg;
      boss.hitT = 0.12;
      burst(x, y, C.gold, 5, 150);
      if (boss.hp <= 0) {
        boss.hp = 0;
        SFX.explosion(true);
        shake(0.7, 16);
        flash('255,212,92', 0.3, 0.7);
        for (var i = 0; i < 46; i++) {
          burst(boss.x + rnd(-90, 90), boss.y + rnd(-40, 40), i % 3 === 0 ? C.gold : (i % 3 === 1 ? C.pink : C.cyan), 5, 340);
        }
        rings.push({ x: boss.x, y: boss.y, r: 20, vr: 520, t: 0, life: 0.9, col: '255,212,92', lw: 4 });
        addScore(1500 + wave * 260, boss.x, boss.y);
        kills += 6;
        boss = null;
        waveClear();
      }
    }

    /* ---------------- 3-15. 웨이브 클리어 · 종료 ---------------- */
    function waveClear() {
      if (phase !== 'play') { return; }
      phase = 'waveclear';
      waveBonus = 300 + wave * 110 + hearts * 60;
      score += waveBonus;
      SFX.clear();
      addBanner('WAVE ' + wave + ' CLEAR', '+' + fmt(waveBonus) + ' 보너스 · 다음 웨이브 준비', C.lime, 2.2);
      flash('109,255,171', 0.14, 0.4);
      waveClearT = 2.3;
    }

    function endRun() {
      if (over) { return; }
      over = true;
      phase = 'over';
      reportScore(true);
      SFX.over();
      shake(0.5, 12);
      flash('255,84,112', 0.24, 0.6);
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 8 + Math.round(score / 420) + wave * 2 + kills);
        try { A.addCoins(coins, '네온 갤럭시 인베이더'); } catch (e) { }
      }
      overTitle.textContent = score >= 26000 ? 'GALAXY LEGEND' : (score >= 12000 ? 'SQUADRON ACE' : 'SQUADRON DOWN');
      overTitle.className = 'nvi-over-title' + (score >= 12000 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.wave.textContent = String(wave);
      overRefs.kills.textContent = String(kills);
      overNote.textContent = '최대 콤보 ' + maxCombo + '연속' + (isBest ? ' · NEW BEST!' : '');
      overVeil.hidden = false;
    }

    /* ---------------- 3-16. 업데이트 ---------------- */
    function updatePlayer(dt) {
      if (player.invuln > 0) { player.invuln = Math.max(0, player.invuln - dt); }
      if (burstT > 0) { burstT = Math.max(0, burstT - dt); }
      if (burstCd > 0) { burstCd = Math.max(0, burstCd - dt); }
      if (twinT > 0) { twinT = Math.max(0, twinT - dt); }
      if (spreadT > 0) { spreadT = Math.max(0, spreadT - dt); }
      if (slowT > 0) { slowT = Math.max(0, slowT - dt); }
      if (feverT > 0) {
        feverT = Math.max(0, feverT - dt);
        if (feverT === 0) { addBanner('FEVER OFF', '콤보를 다시 쌓아 하이퍼 레이저를 충전하세요', C.steel, 1.1); }
      }
      if (feverBanner > 0) { feverBanner = Math.max(0, feverBanner - dt); }
      if (fireT > 0) { fireT -= dt; }
      if (comboT > 0) {
        comboT -= dt;
        if (comboT <= 0 && feverT <= 0) { combo = 0; }
      }
      player.y = PLAYER_Y;
      player.tilt = lerp(player.tilt, clamp(player.vx / 900, -0.4, 0.4), Math.min(1, dt * 8));
      playerShoot();
    }

    function updateEnemies(dt) {
      /* 편대 이동 */
      var alive = 0;
      for (var i = 0; i < enemies.length; i++) {
        if (enemies[i].state !== 'dead') { alive++; }
      }
      if (alive > 0 && boss === null) {
        form.x += form.dir * form.speed * dt;
        var b = formationBounds();
        if (b) {
          if (b.maxX > VW - 24 && form.dir > 0) { form.dir = -1; form.y += 16; form.step++; }
          else if (b.minX < 24 && form.dir < 0) { form.dir = 1; form.y += 16; form.step++; }
        }
        if (form.y > 240) { form.y = 240; }
      }

      for (var j = enemies.length - 1; j >= 0; j--) {
        var e = enemies[j];
        if (e.state === 'dead') { enemies.splice(j, 1); continue; }
        e.t += dt;
        if (e.hitT > 0) { e.hitT = Math.max(0, e.hitT - dt); }
        if (e.state === 'form') {
          var tx = e.bx + form.x;
          var ty = e.by + form.y + Math.sin(e.t * 1.6 + e.col) * 2.5;
          var k = Math.min(1, dt * 7);
          e.x += (tx - e.x) * k;
          e.y += (ty - e.y) * k;
        } else if (e.state === 'dive') {
          e.x += e.dvx * dt;
          e.y += e.dvy * dt;
          e.dvx += Math.sin(e.t * 5) * e.swoop * 160 * dt;
          e.x = clamp(e.x, 20, VW - 20);
          if (e.y > VH + 50) {
            e.state = 'return';
            e.y = -50;
            e.x = clamp(player.x + rnd(-90, 90), 30, VW - 30);
            e.t = 0;
          }
        } else if (e.state === 'return') {
          var tx2 = e.bx + form.x;
          var ty2 = e.by + form.y;
          e.x += (tx2 - e.x) * Math.min(1, dt * 2.4);
          e.y += (ty2 - e.y) * Math.min(1, dt * 2.4);
          if (Math.abs(e.y - ty2) < 8) { e.state = 'form'; }
        }
      }
    }

    function updateBullets(dt) {
      var i, j;
      /* 플레이어 탄 */
      for (i = bullets.length - 1; i >= 0; i--) {
        var b = bullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y < HUD_H - 10 || b.x < -20 || b.x > VW + 20) { bullets.splice(i, 1); continue; }
        var hit = false;
        /* 적 */
        for (j = enemies.length - 1; j >= 0; j--) {
          var e = enemies[j];
          if (e.state === 'dead') { continue; }
          if (Math.abs(b.x - e.x) < e.w * 0.52 && Math.abs(b.y - e.y) < e.h * 0.55) {
            e.hp -= b.dmg;
            e.hitT = 0.12;
            burst(b.x, b.y, C.cyan2, 3, 130);
            if (e.hp <= 0) {
              e.state = 'dead';
              SFX.explosion(false);
              burst(e.x, e.y, e.type === 'commander' ? C.gold : (e.type === 'diver' ? C.pink : C.cyan), 14, 240);
              rings.push({ x: e.x, y: e.y, r: 4, vr: 260, t: 0, life: 0.4, col: '200,250,255', lw: 2 });
              registerKill(e);
              maybeDropPower(e);
              shake(0.1, 2);
            } else {
              SFX.hit();
            }
            hit = true;
            break;
          }
        }
        /* 보스 */
        if (!hit && boss && !boss.entering) {
          if (Math.abs(b.x - boss.x) < boss.w * 0.44 && Math.abs(b.y - boss.y) < boss.h * 0.5) {
            damageBoss(b.dmg, b.x, b.y);
            SFX.hit();
            hit = true;
          }
        }
        if (hit) { bullets.splice(i, 1); }
      }

      /* 적 탄 */
      for (i = ebullets.length - 1; i >= 0; i--) {
        var eb = ebullets[i];
        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        if (eb.y > VH + 20 || eb.y < -30 || eb.x < -20 || eb.x > VW + 20) { ebullets.splice(i, 1); continue; }
        /* 방벽 */
        if (hitBarrierAt(eb.x, eb.y, 1, false)) {
          burst(eb.x, eb.y, C.lime, 3, 110);
          ebullets.splice(i, 1);
          continue;
        }
        /* 플레이어 */
        if (player.invuln <= 0 && Math.abs(eb.x - player.x) < PLAYER_W * 0.42 && Math.abs(eb.y - player.y) < PLAYER_H * 0.5) {
          ebullets.splice(i, 1);
          if (shield > 0) {
            shield = 0;
            player.invuln = 0.8;
            SFX.powerup();
            burst(player.x, player.y, C.lime, 14, 220);
            addText(player.x, player.y - 34, 'SHIELD BREAK', C.lime, 12, 0.8);
          } else {
            hurtPlayer();
          }
        }
      }
    }

    function maybeDropPower(e) {
      var chance = e.type === 'commander' ? 0.34 : (e.type === 'diver' ? 0.14 : 0.09);
      if (Math.random() > chance) { return; }
      var p = pick(POWER);
      powerups.push({ id: p.id, x: e.x, y: e.y, vy: 96, t: 0, spin: Math.random() * TAU });
    }

    function collectPower(p) {
      SFX.powerup();
      burst(p.x, p.y, C.gold, 12, 200);
      if (p.id === 'twin') { twinT = 14; spreadT = 0; addText(player.x, player.y - 36, 'TWIN LASER', C.cyan, 13, 1); }
      else if (p.id === 'spread') { spreadT = 14; twinT = 0; addText(player.x, player.y - 36, 'SPREAD ×3', C.gold, 13, 1); }
      else if (p.id === 'shield') { shield = 1; addText(player.x, player.y - 36, 'SHIELD UP', C.lime, 13, 1); }
      else if (p.id === 'slow') { slowT = 7; addText(player.x, player.y - 36, 'SLOW MOTION', C.violet, 13, 1); }
      addScore(60, p.x, p.y);
    }

    function updatePowerups(dt) {
      for (var i = powerups.length - 1; i >= 0; i--) {
        var p = powerups[i];
        p.t += dt;
        p.y += p.vy * dt;
        p.spin += dt * 3;
        if (p.y > VH + 20) { powerups.splice(i, 1); continue; }
        if (Math.abs(p.x - player.x) < 34 && Math.abs(p.y - player.y) < 30) {
          powerups.splice(i, 1);
          collectPower(p);
        }
      }
    }

    function updateFX(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.t += dt;
        if (p.t >= p.life) { parts.splice(i, 1); continue; }
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.99;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.t += dt;
        if (r.t >= r.life) { rings.splice(i, 1); continue; }
        r.r += r.vr * dt;
        r.vr *= 0.94;
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.t += dt;
        if (tx.t >= tx.life) { texts.splice(i, 1); continue; }
        tx.y += tx.vy * dt;
        tx.vy *= 0.94;
      }
      for (i = banners.length - 1; i >= 0; i--) {
        banners[i].t += dt;
        if (banners[i].t >= banners[i].life) { banners.splice(i, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      /* 별 스크롤 */
      var spd = 26 + wave * 3;
      for (i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.y += (spd * (0.4 + s.z * 0.55)) * dt;
        if (s.y > VH) { s.y -= VH; s.x = Math.random() * VW; }
      }
    }

    function update(dt) {
      updateFX(dt);
      if (phase === 'play') {
        var scale = slowT > 0 ? 0.55 : 1;
        var sdt = dt * scale;
        updatePlayer(sdt);
        updateEnemies(sdt);
        updateBullets(sdt);
        updatePowerups(sdt);

        /* 피버 메가 레이저 판정 */
        if (feverT > 0) {
          var bx = player.x;
          for (var j = enemies.length - 1; j >= 0; j--) {
            var e = enemies[j];
            if (e.state === 'dead') { continue; }
            if (Math.abs(e.x - bx) < 26 && e.y < player.y - 20) {
              e.hp -= 34 * sdt;
              e.hitT = 0.1;
              if (e.hp <= 0) {
                e.state = 'dead';
                SFX.explosion(false);
                burst(e.x, e.y, C.gold, 16, 280);
                registerKill(e);
                maybeDropPower(e);
              }
            }
          }
          if (boss && !boss.entering && Math.abs(boss.x - bx) < boss.w * 0.42) {
            damageBoss(46 * sdt, bx + rnd(-20, 20), boss.y + 30);
          }
        }

        /* 웨이브 진행 */
        waveT += dt;
        if (boss === null) {
          var alive = 0;
          for (var a = 0; a < enemies.length; a++) { if (enemies[a].state !== 'dead') { alive++; } }
          if (alive === 0 && phase === 'play') { waveClear(); }
          fireTimer -= sdt;
          if (fireTimer <= 0) {
            fireTimer = Math.max(0.42, 1.75 - wave * 0.1);
            if (alive > 0) { enemyFire(); }
          }
          diveTimer -= sdt;
          if (diveTimer <= 0) {
            diveTimer = Math.max(1.7, 4.1 - wave * 0.16);
            if (alive > 0) { startDive(); }
          }
        } else {
          updateBoss(sdt);
        }
        if (score !== lastReported && reportT <= 0) { reportScore(false); }
        if (reportT > 0) { reportT -= dt; }
      } else if (phase === 'waveclear') {
        updateBullets(dt);
        updatePowerups(dt);
        if (bossWarn > 0) { bossWarn = Math.max(0, bossWarn - dt); }
        waveClearT -= dt;
        if (waveClearT <= 0) { startWave(wave + 1); }
        if (reportT > 0) { reportT -= dt; }
      } else {
        updateEnemies(dt * 0.4);
        updateFX(0);
        if (bossWarn > 0) { bossWarn = Math.max(0, bossWarn - dt); }
      }
    }

    function reportScore(force) {
      var val = Math.round(score);
      if (!force && val === lastReported) { return; }
      if (!force) {
        if (reportT > 0) { return; }
        reportT = 0.4;
      }
      lastReported = val;
      if (typeof A.setBest === 'function') {
        try { A.setBest(val); } catch (e) { }
      }
    }

    /* ---------------- 3-17. 그리기 ---------------- */
    function drawShipAt(x, y, tilt, alpha, scale) {
      var sc = scale == null ? 1 : scale;
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.translate(x, y);
      ctx.rotate(tilt || 0);
      ctx.scale(sc, sc);

      /* 엔진 불꽃 */
      var flame = 12 + Math.sin(tGlobal * 26) * 4;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var fg = ctx.createLinearGradient(0, 12, 0, 12 + flame);
      fg.addColorStop(0, 'rgba(120,240,255,0.9)');
      fg.addColorStop(1, 'rgba(52,160,255,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-6, 10);
      ctx.lineTo(0, 12 + flame);
      ctx.lineTo(6, 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      /* 본체 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var pg2 = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
      pg2.addColorStop(0, feverT > 0 ? 'rgba(255,212,92,0.35)' : 'rgba(52,230,255,0.32)');
      pg2.addColorStop(1, 'rgba(52,230,255,0)');
      ctx.fillStyle = pg2;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, TAU);
      ctx.fill();
      ctx.restore();
      var bodyG = ctx.createLinearGradient(0, -20, 0, 16);
      bodyG.addColorStop(0, feverT > 0 ? '#fff2b0' : '#e6fdff');
      bodyG.addColorStop(0.45, feverT > 0 ? '#ffd45c' : '#5fd8f5');
      bodyG.addColorStop(1, '#173a5c');
      ctx.fillStyle = bodyG;
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(9, -2);
      ctx.lineTo(21, 9);
      ctx.lineTo(7, 7);
      ctx.lineTo(0, 13);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-21, 9);
      ctx.lineTo(-9, -2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = feverT > 0 ? 'rgba(255,245,200,0.95)' : 'rgba(200,250,255,0.9)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      /* 조종석 */
      ctx.fillStyle = '#0a1c2e';
      ctx.beginPath();
      ctx.ellipse(0, -6, 4.4, 6.6, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = feverT > 0 ? '#fff6cf' : '#9ff5ff';
      ctx.beginPath();
      ctx.ellipse(0, -7, 2.4, 4, 0, 0, TAU);
      ctx.fill();

      /* 윙 라이트 */
      ctx.fillStyle = feverT > 0 ? '#fff2b0' : '#ff4fd8';
      ctx.beginPath(); ctx.arc(-17, 7, 2.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(17, 7, 2.2, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function drawEnemy(e) {
      var type = e.type;
      var col = type === 'commander' ? C.gold : (type === 'shield' ? C.lime : (type === 'diver' ? C.pink : C.cyan));
      var alpha = e.state === 'return' ? 0.6 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(e.x, e.y);
      if (e.state === 'dive') { ctx.rotate(Math.sin(e.t * 6) * 0.22); }
      ctx.shadowColor = col;
      ctx.shadowBlur = 0;
      var w = e.w;
      var h = e.h;

      if (type === 'shield') {
        ctx.fillStyle = 'rgba(12,40,30,0.9)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -h * 0.5);
        ctx.lineTo(w * 0.5, -h * 0.12);
        ctx.lineTo(w * 0.36, h * 0.5);
        ctx.lineTo(-w * 0.36, h * 0.5);
        ctx.lineTo(-w * 0.5, -h * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.16, 0, TAU);
        ctx.fill();
      } else if (type === 'diver') {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.52);
        ctx.lineTo(-w * 0.5, -h * 0.3);
        ctx.lineTo(-w * 0.14, -h * 0.08);
        ctx.lineTo(0, -h * 0.52);
        ctx.lineTo(w * 0.14, -h * 0.08);
        ctx.lineTo(w * 0.5, -h * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(10,8,24,0.75)';
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.13, 0, TAU);
        ctx.fill();
      } else if (type === 'commander') {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        ctx.fillStyle = 'rgba(40,30,8,0.85)';
        ctx.beginPath();
        for (var i = 0; i < 6; i++) {
          var a = i * TAU / 6 - Math.PI / 2;
          var px = Math.cos(a) * w * 0.5;
          var py = Math.sin(a) * h * 0.55;
          if (i === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, -2, w * 0.18, 0, TAU);
        ctx.fill();
        /* 왕관 */
        ctx.beginPath();
        ctx.moveTo(-w * 0.22, -h * 0.46);
        ctx.lineTo(-w * 0.1, -h * 0.66);
        ctx.lineTo(0, -h * 0.48);
        ctx.lineTo(w * 0.1, -h * 0.66);
        ctx.lineTo(w * 0.22, -h * 0.46);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(0, h * 0.5);
        ctx.lineTo(-w * 0.5, -h * 0.34);
        ctx.lineTo(-w * 0.18, -h * 0.12);
        ctx.lineTo(0, -h * 0.5);
        ctx.lineTo(w * 0.18, -h * 0.12);
        ctx.lineTo(w * 0.5, -h * 0.34);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(8,10,24,0.75)';
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.14, 0, TAU);
        ctx.fill();
      }

      if (e.hitT > 0) {
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, w * 0.5, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBoss() {
      if (!boss) { return; }
      var b = boss;
      ctx.save();
      ctx.translate(b.x, b.y);
      var col = b.hitT > 0 ? '#ffffff' : C.pink;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var bgl = ctx.createRadialGradient(0, 0, 10, 0, 0, b.w * 0.72);
      bgl.addColorStop(0, 'rgba(255,79,216,0.20)');
      bgl.addColorStop(1, 'rgba(255,79,216,0)');
      ctx.fillStyle = bgl;
      ctx.beginPath();
      ctx.ellipse(0, 0, b.w * 0.72, b.h * 1.1, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 선체 */
      var g = ctx.createLinearGradient(0, -b.h * 0.6, 0, b.h * 0.6);
      g.addColorStop(0, '#3a1240');
      g.addColorStop(0.45, '#20102f');
      g.addColorStop(1, '#0a0718');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-b.w * 0.5, 0);
      ctx.lineTo(-b.w * 0.36, -b.h * 0.42);
      ctx.lineTo(-b.w * 0.12, -b.h * 0.52);
      ctx.lineTo(b.w * 0.12, -b.h * 0.52);
      ctx.lineTo(b.w * 0.36, -b.h * 0.42);
      ctx.lineTo(b.w * 0.5, 0);
      ctx.lineTo(b.w * 0.3, b.h * 0.5);
      ctx.lineTo(-b.w * 0.3, b.h * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,240,255,0.12)';
      ctx.strokeStyle = 'rgba(255,180,240,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-b.w * 0.4, -b.h * 0.06);
      ctx.lineTo(-b.w * 0.24, -b.h * 0.3);
      ctx.lineTo(b.w * 0.24, -b.h * 0.3);
      ctx.lineTo(b.w * 0.4, -b.h * 0.06);
      ctx.lineTo(b.w * 0.2, b.h * 0.24);
      ctx.lineTo(-b.w * 0.2, b.h * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      /* 사이드 포드 */
      [-1, 1].forEach(function (sgn) {
        ctx.fillStyle = 'rgba(30,12,44,0.95)';
        ctx.strokeStyle = 'rgba(255,79,216,0.8)';
        ctx.lineWidth = 1.6;
        roundRect(ctx, sgn * b.w * 0.3 - 22, -b.h * 0.2, 44, b.h * 0.55, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(120,240,255,0.75)';
        ctx.beginPath();
        ctx.arc(sgn * b.w * 0.3, b.h * 0.3, 3.4, 0, TAU);
        ctx.fill();
      });

      /* 코어 */
      var pulse = 0.7 + Math.sin(tGlobal * 5) * 0.3;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var cg = ctx.createRadialGradient(0, 2, 4, 0, 2, 44);
      cg.addColorStop(0, 'rgba(255,240,255,' + (0.9 * pulse).toFixed(2) + ')');
      cg.addColorStop(0.4, 'rgba(255,79,216,' + (0.55 * pulse).toFixed(2) + ')');
      cg.addColorStop(1, 'rgba(255,79,216,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 2, 44, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ffe9fb';
      ctx.beginPath();
      ctx.ellipse(0, 2, 15, 11, 0, 0, TAU);
      ctx.fill();

      /* 포탑 */
      ctx.fillStyle = 'rgba(255,79,216,0.85)';
      [-0.34, -0.18, 0.18, 0.34].forEach(function (k) {
        ctx.beginPath();
        ctx.arc(b.w * k, b.h * 0.34, 6, 0, TAU);
        ctx.fill();
      });

      /* 엔진 */
      ctx.fillStyle = 'rgba(120,240,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(-b.w * 0.2, -b.h * 0.5, 8, 4, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(b.w * 0.2, -b.h * 0.5, 8, 4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 스윕 빔 */
      if (b.pattern === 'sweep') {
        ctx.save();
        if (b.sweepT > 0) {
          ctx.globalAlpha = 0.25 + Math.sin(tGlobal * 20) * 0.15;
          ctx.strokeStyle = 'rgba(255,84,112,0.9)';
          ctx.lineWidth = 3;
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          ctx.moveTo(b.x, b.y + b.h * 0.4);
          ctx.lineTo(b.x, VH);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = 'rgba(255,120,180,0.95)';
          ctx.lineWidth = 16;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y + b.h * 0.4);
          ctx.lineTo(b.x, VH);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,240,255,0.95)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y + b.h * 0.4);
          ctx.lineTo(b.x, VH);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawBarriers() {
      for (var b = 0; b < barriers.length; b++) {
        var blocks = barriers[b].blocks;
        for (var i = 0; i < blocks.length; i++) {
          var bl = blocks[i];
          if (bl.hp <= 0) { continue; }
          var a = bl.hp / 3;
          ctx.save();
          ctx.globalAlpha = 0.35 + a * 0.55;
          ctx.fillStyle = 'rgba(12,60,44,0.85)';
          roundRect(ctx, bl.x - bl.w / 2, bl.y - bl.h / 2, bl.w, bl.h, 3);
          ctx.fill();
          ctx.strokeStyle = bl.hp === 3 ? 'rgba(109,255,171,0.9)' : (bl.hp === 2 ? 'rgba(200,255,120,0.8)' : 'rgba(255,212,92,0.7)');
          ctx.lineWidth = 1.2;
          roundRect(ctx, bl.x - bl.w / 2, bl.y - bl.h / 2, bl.w, bl.h, 3);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    function drawBullets() {
      var i;
      for (i = 0; i < bullets.length; i++) {
        var b = bullets[i];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = b.col;
        roundRect(ctx, b.x - 2.6, b.y - 16, 5.2, 22, 2.6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y + 2, 2.8, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      for (i = 0; i < ebullets.length; i++) {
        var eb = ebullets[i];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = eb.big ? 'rgba(255,120,220,0.95)' : 'rgba(255,180,90,0.95)';
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, eb.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff6e0';
        ctx.beginPath();
        ctx.arc(eb.x, eb.y, eb.r * 0.45, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawPowerups() {
      for (var i = 0; i < powerups.length; i++) {
        var p = powerups[i];
        var def = null;
        for (var k = 0; k < POWER.length; k++) { if (POWER[k].id === p.id) { def = POWER[k]; } }
        if (!def) { continue; }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.sin(p.spin) * 0.2);
        ctx.fillStyle = 'rgba(8,12,26,0.9)';
        roundRect(ctx, -13, -13, 26, 26, 8);
        ctx.fill();
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2;
        roundRect(ctx, -13, -13, 26, 26, 8);
        ctx.stroke();
        ctx.font = '700 15px ' + EMOJI_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(def.icon, 0, 1);
        ctx.restore();
      }
    }

    function drawFeverBeam() {
      if (feverT <= 0) { return; }
      var x = player.x;
      var y = player.y - 22;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createLinearGradient(x - 26, 0, x + 26, 0);
      g.addColorStop(0, 'rgba(255,212,92,0)');
      g.addColorStop(0.35, 'rgba(255,212,92,0.55)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.65, 'rgba(255,212,92,0.55)');
      g.addColorStop(1, 'rgba(255,212,92,0)');
      ctx.fillStyle = g;
      var wob = Math.sin(tGlobal * 30) * 3;
      ctx.fillRect(x - 26 + wob, 0, 52, y);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(x - 3, 0, 6, y);
      ctx.restore();
    }

    function drawHUD() {
      ctx.save();
      var hg = ctx.createLinearGradient(0, 0, 0, HUD_H);
      hg.addColorStop(0, 'rgba(6,10,24,0.94)');
      hg.addColorStop(1, 'rgba(6,10,24,0.15)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, VW, HUD_H);

      /* 웨이브 칩 */
      ctx.fillStyle = boss ? 'rgba(255,79,216,0.16)' : 'rgba(52,230,255,0.12)';
      roundRect(ctx, 14, 14, 104, 30, 10);
      ctx.fill();
      ctx.strokeStyle = boss ? 'rgba(255,79,216,0.6)' : 'rgba(52,230,255,0.5)';
      ctx.lineWidth = 1.3;
      roundRect(ctx, 14, 14, 104, 30, 10);
      ctx.stroke();
      ctx.fillStyle = boss ? '#ffd6f6' : '#c8faff';
      ctx.font = '800 12.5px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(boss ? '\uD83D\uDEF8 BOSS' : ('WAVE ' + wave), 26, 30);

      /* 하트 */
      ctx.textAlign = 'left';
      for (var h = 0; h < 3; h++) {
        ctx.font = '700 15px ' + EMOJI_FONT;
        ctx.globalAlpha = h < hearts ? 1 : 0.22;
        ctx.fillText('\u2764\uFE0F', 128 + h * 20, 30);
      }
      ctx.globalAlpha = 1;

      /* 점수 */
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(200,250,255,0.72)';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillText('SCORE', 300, 21);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '900 26px ' + FONT;
      ctx.fillText(fmt(score), 300, 48);

      /* 베스트 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(200,250,255,0.55)';
      ctx.font = '800 9px ' + FONT;
      ctx.fillText('BEST', VW - 16, 21);
      ctx.fillStyle = '#ffd45c';
      ctx.font = '900 13px ' + FONT;
      ctx.fillText(fmt(Math.max(bestScore, score)), VW - 16, 37);

      /* 보스 HP */
      if (boss) {
        var bw = VW - 60;
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        roundRect(ctx, 30, 52, bw, 9, 4.5);
        ctx.fill();
        var bg = ctx.createLinearGradient(30, 0, 30 + bw, 0);
        bg.addColorStop(0, '#ff4fd8');
        bg.addColorStop(1, '#ffd45c');
        ctx.fillStyle = bg;
        roundRect(ctx, 30, 52, Math.max(4, bw * (boss.hp / boss.maxHp)), 9, 4.5);
        ctx.fill();
      } else if (combo > 1) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,214,246,0.95)';
        ctx.font = '900 13px ' + FONT;
        ctx.fillText('COMBO ' + combo + (feverT > 0 ? ' · FEVER ' + feverT.toFixed(1) + 's' : ''), VW / 2, 70);
      }

      /* 파워업 타이머 */
      var px2 = 16;
      if (twinT > 0) { drawBuffChip(px2, 84, 'TWIN', twinT / 14, C.cyan); px2 += 92; }
      if (spreadT > 0) { drawBuffChip(px2, 84, 'SPREAD', spreadT / 14, C.gold); px2 += 92; }
      if (shield > 0) { drawBuffChip(px2, 84, 'SHIELD', 1, C.lime); px2 += 92; }
      if (slowT > 0) { drawBuffChip(px2, 84, 'SLOW', slowT / 7, C.violet); }

      ctx.restore();

      /* 좌우 이동 패드 */
      drawPad(PAD_L, 1, padHeld.left);
      drawPad(PAD_R, -1, padHeld.right);
    }

    function drawPad(pad, dir, held) {
      ctx.save();
      ctx.globalAlpha = held ? 0.95 : 0.5;
      ctx.fillStyle = held ? 'rgba(52,230,255,0.28)' : 'rgba(10,20,38,0.55)';
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pad.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = held ? 'rgba(200,250,255,0.95)' : 'rgba(52,230,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pad.r, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = held ? '#ffffff' : 'rgba(200,250,255,0.9)';
      ctx.lineWidth = 3.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pad.x + dir * 9, pad.y - 12);
      ctx.lineTo(pad.x - dir * 7, pad.y);
      ctx.lineTo(pad.x + dir * 9, pad.y + 12);
      ctx.stroke();
      ctx.restore();
    }

    function drawBuffChip(x, y, label, k, col) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, x, y, 84, 14, 7);
      ctx.fill();
      ctx.fillStyle = col;
      roundRect(ctx, x, y, Math.max(4, 84 * clamp(k, 0, 1)), 14, 7);
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#06101c';
      ctx.font = '900 8.5px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + 42, y + 7.5);
      ctx.restore();
    }

    function drawFX() {
      var i;
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var k = 1 - p.t / p.life;
        ctx.save();
        ctx.globalAlpha = k;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * k + 0.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var rk = 1 - r.t / r.life;
        ctx.save();
        ctx.globalAlpha = rk * 0.85;
        ctx.strokeStyle = 'rgba(' + r.col + ',1)';
        ctx.lineWidth = r.lw * rk + 0.4;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      for (i = 0; i < texts.length; i++) {
        var tx = texts[i];
        var tk = 1 - tx.t / tx.life;
        ctx.save();
        ctx.globalAlpha = tk;
        ctx.fillStyle = tx.color;
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0,0,0,0.7)';
        ctx.shadowBlur = 6;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }
      for (i = 0; i < banners.length; i++) {
        var bn = banners[i];
        var bk = bn.t / bn.life;
        var ba = bk < 0.14 ? bk / 0.14 : (bk > 0.8 ? (1 - bk) / 0.2 : 1);
        ctx.save();
        ctx.globalAlpha = clamp(ba, 0, 1);
        ctx.textAlign = 'center';
        ctx.fillStyle = bn.color;
        ctx.font = '900 26px ' + FONT;
        ctx.shadowColor = bn.color;
        ctx.shadowBlur = 18;
        ctx.fillText(bn.title, VW / 2, 500 - bk * 12);
        if (bn.sub) {
          ctx.shadowBlur = 0;
          ctx.globalAlpha = clamp(ba, 0, 1) * 0.9;
          ctx.fillStyle = 'rgba(232,245,255,0.92)';
          ctx.font = '700 12px ' + FONT;
          ctx.fillText(bn.sub, VW / 2, 526 - bk * 12);
        }
        ctx.restore();
      }
    }

    function draw() {
      var ox = 0;
      var oy = 0;
      if (shakeT > 0) {
        var k = shakeT / shakeDur;
        ox = (Math.random() * 2 - 1) * shakeMag * k;
        oy = (Math.random() * 2 - 1) * shakeMag * k;
      }
      ctx.save();
      ctx.translate(ox, oy);
      if (backdrop) { ctx.drawImage(backdrop, 0, 0); }
      else { ctx.fillStyle = '#05060f'; ctx.fillRect(-20, -20, VW + 40, VH + 40); }

      /* 별 */
      ctx.save();
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        ctx.globalAlpha = 0.25 + s.z * 0.28;
        ctx.fillStyle = s.z === 2 ? '#ffd6f6' : '#c8faff';
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }
      ctx.restore();

      /* 스피드 라인 */
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = '#34e6ff';
      ctx.lineWidth = 1;
      for (var l = 0; l < 8; l++) {
        var lx = (l * 67 + tGlobal * 30) % VW;
        ctx.beginPath();
        ctx.moveTo(lx, HUD_H);
        ctx.lineTo(lx - 40, VH);
        ctx.stroke();
      }
      ctx.restore();

      if (feverT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fg = ctx.createRadialGradient(player.x, player.y - 100, 30, player.x, player.y - 100, 380);
        fg.addColorStop(0, 'rgba(255,212,92,0.13)');
        fg.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      drawBarriers();
      for (var e = 0; e < enemies.length; e++) {
        if (enemies[e].state !== 'dead') { drawEnemy(enemies[e]); }
      }
      drawBoss();
      drawPowerups();
      drawBullets();
      drawFeverBeam();

      /* 플레이어 */
      if (!over || phase === 'waveclear') {
        var blink = player.invuln > 0 ? (Math.floor(tGlobal * 14) % 2 === 0 ? 0.35 : 1) : 1;
        drawShipAt(player.x, player.y, player.tilt, blink, 1);
        if (shield > 0) {
          ctx.save();
          ctx.strokeStyle = 'rgba(109,255,171,0.85)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(player.x, player.y, 30 + Math.sin(tGlobal * 4) * 2, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
      }

      drawFX();
      drawHUD();

      if (bossWarn > 0 && boss && boss.entering) {
        ctx.save();
        ctx.globalAlpha = 0.6 + Math.sin(tGlobal * 10) * 0.3;
        ctx.strokeStyle = 'rgba(255,84,112,0.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.strokeRect(16, 120, VW - 32, VH - 200);
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (flashT > 0) {
        ctx.save();
        ctx.globalAlpha = (flashT / flashDur) * flashA;
        ctx.fillStyle = 'rgb(' + flashCol + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
      ctx.restore();
    }

    /* ---------------- 3-18. 루프 ---------------- */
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

      if (paused) { draw(); return; }
      update(rdt);
      draw();
    }

    /* ---------------- 3-19. 입력 ---------------- */
    var pointerActive = false;
    var pointerStart = 0;
    var pointerMoved = 0;
    var pointerLastX = 0;

    /* v5.4 — 좌우 이동 패드(작은 화면에서도 한 손 조작) */
    var PAD_L = { x: 52, y: 800, r: 34 };
    var PAD_R = { x: VW - 52, y: 800, r: 34 };
    var padDir = 0;
    var padHeld = { left: false, right: false };

    function padAt(x, y) {
      if (dist2(x, y, PAD_L.x, PAD_L.y) < PAD_L.r * PAD_L.r * 1.35) { return 'left'; }
      if (dist2(x, y, PAD_R.x, PAD_R.y) < PAD_R.r * PAD_R.r * 1.35) { return 'right'; }
      return null;
    }

    function moveTo(x) {
      player.x = clamp(x, PLAYER_W / 2 + 6, VW - PLAYER_W / 2 - 6);
      player.vx = (player.x - pointerLastX) / 0.016;
      pointerLastX = player.x;
    }

    function onPointerDown(e) {
      if (paused || destroyed || phase !== 'play') { return; }
      var p = toVirtual(e.clientX, e.clientY);
      var pad = padAt(p.x, p.y);
      if (pad) {
        padHeld[pad] = true;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
        SFX.unlock();
        e.preventDefault();
        return;
      }
      pointerActive = true;
      pointerStart = Date.now();
      pointerMoved = 0;
      pointerLastX = player.x;
      moveTo(p.x);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      SFX.unlock();
      e.preventDefault();
    }
    function onPointerMove(e) {
      if (!pointerActive || paused || destroyed) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      pointerMoved += Math.abs(p.x - player.x);
      moveTo(p.x);
      e.preventDefault();
    }
    function onPointerUp(e) {
      padHeld.left = false;
      padHeld.right = false;
      if (!pointerActive) { return; }
      pointerActive = false;
      if (paused || destroyed) { return; }
      var held = Date.now() - pointerStart;
      if (held < 260 && Math.abs(pointerMoved) < 16 && phase === 'play' && burstCd <= 0) {
        burstT = 1.4;
        burstCd = 3.2;
        SFX.powerup();
        addText(player.x, player.y - 40, 'BOOST FIRE!', C.gold2, 13, 0.9);
        rings.push({ x: player.x, y: player.y - 14, r: 6, vr: 220, t: 0, life: 0.36, col: '255,212,92', lw: 2 });
      }
      e.preventDefault();
    }

    var keyState = { left: false, right: false };
    function onKeyDown(e) {
      if (paused || destroyed) { return; }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keyState.left = true; e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keyState.right = true; e.preventDefault(); }
      else if (k === ' ' && phase === 'play') {
        if (burstCd <= 0) {
          burstT = 1.4; burstCd = 3.2;
          SFX.powerup();
          addText(player.x, player.y - 40, 'BOOST FIRE!', C.gold2, 13, 0.9);
        }
        e.preventDefault();
      }
    }
    function onKeyUp(e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keyState.left = false; }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keyState.right = false; }
    }
    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    function keyMove(dt) {
      var spd = 430;
      var left = keyState.left || padHeld.left;
      var right = keyState.right || padHeld.right;
      if (left && !right) { player.x = clamp(player.x - spd * dt, PLAYER_W / 2 + 6, VW - PLAYER_W / 2 - 6); player.tilt = -0.22; }
      if (right && !left) { player.x = clamp(player.x + spd * dt, PLAYER_W / 2 + 6, VW - PLAYER_W / 2 - 6); player.tilt = 0.22; }
    }

    /* ---------------- 3-20. 생명주기 ---------------- */
    function resetState() {
      score = 0;
      bestScore = typeof A.best === 'number' ? A.best : 0;
      wave = 1;
      kills = 0;
      hearts = 3;
      combo = 0;
      comboT = 0;
      maxCombo = 0;
      feverT = 0;
      feverBanner = 0;
      player.x = VW / 2;
      player.y = PLAYER_Y;
      player.invuln = 0;
      player.tilt = 0;
      fireT = 0;
      burstT = 0;
      burstCd = 0;
      twinT = 0;
      spreadT = 0;
      slowT = 0;
      shield = 0;
      bullets.length = 0;
      ebullets.length = 0;
      powerups.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      banners.length = 0;
      form.x = 0; form.y = 0; form.dir = 1;
      boss = null;
      bossWarn = 0;
      waveT = 0;
      waveClearT = 0;
      lastReported = -1;
      reportT = 0;
      over = false;
      paused = false;
      phase = 'ready';
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      buildBarriers();
      buildFormation();
    }

    function startRun() {
      resetState();
      started = true;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      SFX.unlock();
      startWave(1);
      lastTs = 0;
    }

    function setPaused(v) {
      var nextV = !!v;
      if (paused === nextV) { return; }
      if (nextV && phase !== 'play' && phase !== 'waveclear') { return; }
      paused = nextV;
      pauseVeil.hidden = !nextV;
      if (!nextV) { lastTs = 0; }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', nextV ? 'true' : 'false'); }
      } catch (e) { }
    }

    function restart() {
      pauseVeil.hidden = true;
      overVeil.hidden = true;
      paused = false;
      started = false;
      resetState();
      startRun();
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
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
      enemies.length = 0; bullets.length = 0; ebullets.length = 0;
      powerups.length = 0; parts.length = 0; rings.length = 0;
      texts.length = 0; banners.length = 0; beams.length = 0;
      boss = null;
    }

    /* ---------------- 3-21. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); restart(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); restart(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    buildStars();
    backdrop = buildBackdrop();
    if (typeof A.best === 'number') { bestScore = A.best; }
    resize();
    resetState();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* 키 이동은 update 안에서 처리 */
    var _update = update;
    update = function (dt) {
      if (phase === 'play' && !paused) { keyMove(dt); }
      _update(dt);
    };

    /* ---------------- 3-22. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        var alive = 0;
        var diving = 0;
        for (var i = 0; i < enemies.length; i++) {
          if (enemies[i].state !== 'dead') { alive++; }
          if (enemies[i].state === 'dive') { diving++; }
        }
        return {
          phase: phase, wave: wave, score: score, best: Math.max(bestScore, score),
          hearts: hearts, kills: kills, combo: combo, maxCombo: maxCombo,
          fever: Math.round(feverT * 10) / 10, alive: alive, diving: diving,
          bullets: bullets.length, ebullets: ebullets.length, powerups: powerups.length,
          boss: boss ? { hp: Math.round(boss.hp), max: boss.maxHp, pattern: boss.pattern, x: Math.round(boss.x) } : null,
          player: { x: Math.round(player.x), y: Math.round(player.y), invuln: Math.round(player.invuln * 10) / 10 },
          buffs: { twin: Math.round(twinT), spread: Math.round(spreadT), slow: Math.round(slowT), shield: shield, burst: Math.round(burstT * 10) / 10 },
          formX: Math.round(form.x), formY: Math.round(form.y), paused: paused, fps: Math.round(fpsAvg)
        };
      },
      __qaStart: function () { startRun(); return phase; },
      __qaMove: function (x) { player.x = clamp(x, 30, VW - 30); return player.x; },
      __qaTwin: function (v) { twinT = v || 14; return twinT; },
      __qaFever: function () { startFever(); return feverT; },
      __qaPower: function (id) {
        collectPower({ id: id || 'twin', x: player.x, y: player.y });
        return { twin: twinT, spread: spreadT, slow: slowT, shield: shield };
      },
      __qaKillAll: function () {
        var n = 0;
        for (var i = 0; i < enemies.length; i++) {
          var e = enemies[i];
          if (e.state === 'dead') { continue; }
          e.hp = 0;
          e.state = 'dead';
          burst(e.x, e.y, C.cyan, 10, 220);
          registerKill(e);
          n++;
        }
        return n;
      },
      __qaWave: function (n) { startWave(n || 1); return { wave: wave, boss: !!boss }; },
      __qaDive: function () { startDive(); return enemies.filter(function (e) { return e.state === 'dive'; }).length; },
      __qaBossDamage: function (d) { if (boss) { damageBoss(d || 20, boss.x, boss.y); } return boss ? Math.round(boss.hp) : null; },
      __qaHurt: function () { hearts = 1; hurtPlayer(); return hearts; },
      __qaOver: function () { endRun(); return over; },
      __qaSettle: function (step) {
        var n = step || 60;
        for (var i = 0; i < n; i++) { update(1 / 60); }
        return { score: score, phase: phase, alive: enemies.length, hearts: hearts };
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-invaders',
    title: '네온 갤럭시 인베이더: 편대 격추',
    name: '네온 갤럭시 인베이더: 편대 격추',
    icon: '\uD83D\uDC7E',
    genre: '액션',
    desc: '5열×8행 네온 에일리언 편대를 격추하는 고퀄리티 아케이드 슈터. 드래그로 스타 파이터를 조종하고 레이저는 자동 연사, 짧게 톡 치면 부스트 연사! 정찰병·방패병·다이빙 공격기·지휘관이 좌우로 진격하고 급강하하며, 매 3웨이브마다 거대 모선 보스전이 열립니다. 네온 방벽 3개를 엄폐물로 쓰고 파워업(트윈·스프레드·쉴드·슬로모)을 챙기세요. 15콤보면 ⚡ HYPER LASER 8초(관통 메가 레이저·점수 2배).',
    accents: ['#ff4fd8', '#34e6ff'],
    keywords: '갤러그 인베이더 슈팅 슈터 에일리언 편대 격추 보스 모선 레이저 콤보 피버 파워업 아케이드 invaders galaga shmup squadron boss mothership',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
