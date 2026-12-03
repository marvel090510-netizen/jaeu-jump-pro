/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON BURGER RUSH — CYBER KITCHEN  (id: neon-burger)
 * ----------------------------------------------------------------------------
 *  v6.3 신작 2호 (106번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr 캡 · 레터박스 · 60fps
 *
 *  규칙
 *    · 손님 주문표(아래번 → 패티 → 치즈 → 양상추 → 토마토 → 소스 → 윗번)를 보고
 *      하단 7종 재료 대형 버튼을 순서대로 탭해 버거를 완성·서빙하는 키친 러시.
 *    · 실수하면 잘못된 재료가 쌓이고(하트 -1 · 콤보 리셋) → 버리기로 비워야 함.
 *    · 손님 인내심이 0이 되면 하트 -1. 하트 3개 · 제한시간 90초(서빙마다 +2.5초)
 *    · 5연속 퍼펙트 서빙 → CHEF RUSH FEVER 6초
 *        = 점수 x2 + 황금 버거 1탭 완성 + 네온 불꽃
 *
 *  조작
 *    · 모바일/마우스 : 재료 대형 버튼 탭 · 서빙 바 탭 · 버리기
 *    · 키보드 : 1~7 재료 · Space 서빙 · Backspace 버리기
 *
 *  포털 계약
 *    destroy() · pause()/resume() · resize() · api.setPauseHandler · api.setBest
 *    종료 시 .gm-overlay / .gm-result-card + '다시 도전'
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
  var TAU = Math.PI * 2;

  var HUD_H = 92;
  var ORDER_Y = 96, ORDER_H = 192;
  var STACK_Y = 292, STACK_H = 190;
  var GRID_Y = 490, GRID_CW = 108, GRID_CH = 88, GRID_GAP = 6;
  var SERVE_Y = 682, SERVE_H = 76;
  var STAT_Y = 764;

  var SHIFT_TIME = 90;
  var SHIFT_CAP = 120;
  var SERVE_TIME_BONUS = 2.5;
  var MAX_HEARTS = 3;
  var FEVER_TIME = 6;
  var PERFECT_STREAK = 5;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#0a0512', bg1: '#12081c', bg2: '#05040c',
    cyan: '#3ee7ff', teal: '#5affc8', gold: '#ffd166', pink: '#ff56d1',
    violet: '#c9a7ff', red: '#ff4d5e', orange: '#ff9a3c', ink: '#fff4ea',
    dim: '#a48fb0', cream: '#ffe9c8'
  };

  /* 재료 7종 — 주문 순서는 항상 아래번(0) … 윗번(6) */
  var ING = [
    { key: 'bun-b', name: '아래번', short: '아래번', color: '#f0b56a', dark: '#a8703a' },
    { key: 'patty', name: '패티', short: '패티', color: '#a8603a', dark: '#69351b' },
    { key: 'cheese', name: '치즈', short: '치즈', color: '#ffd166', dark: '#c99a2a' },
    { key: 'lettuce', name: '양상추', short: '양상추', color: '#5affc8', dark: '#27a97f' },
    { key: 'tomato', name: '토마토', short: '토마토', color: '#ff5468', dark: '#b32538' },
    { key: 'sauce', name: '소스', short: '소스', color: '#ff9a3c', dark: '#c2620f' },
    { key: 'bun-t', name: '윗번', short: '윗번', color: '#e8a866', dark: '#a06f38' }
  ];

  var CUSTOMERS = [
    { name: '네온 셰프', color: '#3ee7ff', mood: ['\u25C9 \u25C9', '\u25C9 \u25C9'] },
    { name: '홀로그램 손님', color: '#ff56d1', mood: [] },
    { name: '사이버 러너', color: '#5affc8', mood: [] },
    { name: '플라즈마 아가씨', color: '#c9a7ff', mood: [] },
    { name: '네온 아이', color: '#ffd166', mood: [] },
    { name: '크롬 드라이버', color: '#ff9a3c', mood: [] }
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

  function hexA(hex, a) {
    var h = String(hex || '#3ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function rr(g, x, y, w, h, r) {
    var rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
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

  function ingRect(i) {
    var col = i % 4, row = (i / 4) | 0;
    return {
      x: 12 + col * (GRID_CW + GRID_GAP),
      y: GRID_Y + row * (GRID_CH + 8),
      w: GRID_CW, h: GRID_CH
    };
  }
  var SERVE_RECT = { x: 12, y: SERVE_Y, w: 456, h: SERVE_H };
  var TRASH_RECT = { x: 374, y: STACK_Y + STACK_H - 54, w: 90, h: 44 };

  /* ==========================================================================
   * 1. WebAudio 신스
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
          master.gain.value = 0.3;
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
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(Math.max(24, o.freq || 440), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + dur); }
      var g = c.createGain();
      var peak = o.gain == null ? 0.06 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    }
    function noise(dur, gain, freq, delay, type, q) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.8);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'lowpass';
      f.frequency.setValueAtTime(freq || 900, t0);
      f.Q.value = q == null ? 1 : q;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.1), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      sizzle: function () { noise(0.22, 0.05, 2400, 0, 'bandpass', 2.2); },
      place: function (k) {
        var base = [420, 300, 520, 640, 470, 560, 460][k] || 480;
        tone({ freq: base, dur: 0.07, type: 'triangle', gain: 0.055 });
        noise(0.07, 0.03, 1800, 0, 'bandpass', 1.6);
      },
      crunch: function () { noise(0.14, 0.08, 3200, 0, 'highpass', 1.1); },
      squish: function () { tone({ freq: 260, to: 420, dur: 0.12, type: 'sine', gain: 0.06 }); },
      sauce: function () { tone({ freq: 700, to: 300, dur: 0.14, type: 'sawtooth', gain: 0.045 }); },
      serve: function () {
        [880, 1174, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.06, delay: i * 0.06 });
        });
        tone({ freq: 2349, dur: 0.3, type: 'sine', gain: 0.035, delay: 0.16 });
      },
      perfect: function () {
        [659, 880, 1046, 1318, 1760].forEach(function (f, i) {
          tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.055, delay: i * 0.05 });
        });
        noise(0.28, 0.05, 4200, 0, 'highpass', 1.2);
      },
      error: function () {
        tone({ freq: 200, to: 110, dur: 0.2, type: 'sawtooth', gain: 0.09 });
        noise(0.16, 0.08, 700, 0, 'lowpass', 0.8);
      },
      trash: function () { noise(0.24, 0.08, 900, 0, 'lowpass', 0.7); tone({ freq: 180, to: 120, dur: 0.16, type: 'triangle', gain: 0.05 }); },
      fever: function () {
        [392, 523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'square', gain: 0.045, delay: i * 0.045 });
        });
        noise(0.5, 0.09, 3600, 0, 'highpass', 1.2);
      },
      tick: function () { tone({ freq: 1180, dur: 0.05, type: 'square', gain: 0.045 }); },
      warn: function () { tone({ freq: 440, dur: 0.14, type: 'square', gain: 0.07 }); tone({ freq: 330, dur: 0.14, type: 'square', gain: 0.06, delay: 0.16 }); },
      ui: function () { tone({ freq: 760, dur: 0.05, type: 'triangle', gain: 0.045 }); },
      levelup: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.06, delay: i * 0.07 });
        });
      },
      over: function () {
        [440, 370, 294, 220, 165].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'sawtooth', gain: 0.07, delay: i * 0.12 });
        });
      }
    };
  }

  /* ==========================================================================
   * 2. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 2-1. 스타일 ---------------- */
    var CSS = [
      '.bb-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#0a0512;font-family:', FONT, ';}',
      '.bb-host [hidden]{display:none !important;}',
      '.bb-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.bb-veil{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(255,86,209,0.15),rgba(10,5,18,0.94) 55%,rgba(10,5,18,0.99));}',
      '.bb-card{width:min(436px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#fff4ea;',
      'background:linear-gradient(165deg,rgba(34,12,42,0.97),rgba(10,4,16,0.99));',
      'border:1.5px solid rgba(255,86,209,0.4);box-shadow:0 0 38px rgba(255,86,209,0.16),0 0 76px rgba(62,231,255,0.1);}',
      '.bb-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,209,102,0.8));}',
      '.bb-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#ffd166,#ff56d1,#3ee7ff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.bb-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#ffc7ef;opacity:0.9;}',
      '.bb-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#f0dbe8;}',
      '.bb-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#d9c2d6;}',
      '.bb-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.bb-rules b{color:#ffd166;font-weight:700;flex:0 0 66px;}',
      '.bb-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#1a0713;cursor:pointer;',
      'background:linear-gradient(90deg,#ffd166,#ff9a3c 45%,#ff56d1);box-shadow:0 6px 24px rgba(255,140,80,0.3);}',
      '.bb-btn:active{transform:scale(0.965);}',
      '.bb-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(255,86,209,0.36);',
      'background:rgba(255,86,209,0.08);color:#ffe2f5;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.bb-btn2:active{transform:scale(0.97);}',
      '.bb-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#b394ae;}',
      '.bb-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.bb-stat{padding:9px 6px;border-radius:12px;background:rgba(255,209,102,0.08);border:1px solid rgba(255,209,102,0.22);}',
      '.bb-stat span{display:block;font-size:9.5px;letter-spacing:1.2px;color:#e2c8bd;}',
      '.bb-stat strong{display:block;margin-top:2px;font-size:17px;font-weight:800;color:#fff4ea;font-variant-numeric:tabular-nums;}',
      '.bb-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#ffd9dd;}',
      '.bb-over-title.hot{background:linear-gradient(90deg,#ffd166,#ff56d1,#3ee7ff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.bb-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#fff6ee;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(255,209,102,0.46);}',
      '.bb-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.bb-veil{padding:6px;}',
      '.bb-card{padding:10px 13px 8px;border-radius:16px;}',
      '.bb-ico{font-size:25px;}',
      '.bb-title{font-size:18px;}',
      '.bb-sub{font-size:8px;letter-spacing:1.4px;}',
      '.bb-desc{display:none;}',
      '.bb-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.bb-rules li{margin-bottom:0;}',
      '.bb-rules b{flex:0 0 50px;}',
      '.bb-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.bb-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.bb-note{display:none;}',
      '.bb-stats{gap:5px;margin-top:8px;}',
      '.bb-stat{padding:5px 4px;}',
      '.bb-stat span{font-size:8.5px;}',
      '.bb-stat strong{font-size:14px;}',
      '.bb-over-title{font-size:17px;}',
      '.bb-scoreline{margin-top:4px;font-size:19px;}',
      '.bb-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-bb-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'bb-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'bb-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 2-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'bb-veil');
    var startCard = el('div', 'bb-card');
    startCard.appendChild(el('div', 'bb-ico', '\uD83C\uDF54'));
    startCard.appendChild(el('div', 'bb-title', '네온 버거 러시'));
    startCard.appendChild(el('div', 'bb-sub', 'CYBER KITCHEN · HYPER BURGER RUSH'));
    startCard.appendChild(el('div', 'bb-desc',
      '주문표를 보고 재료를 순서대로 탭해 버거를 완성하세요. ' +
      '빠를수록 팁이 커지고, 5연속 퍼펙트면 황금 버거 피버가 열립니다.'));
    var rules = el('ul', 'bb-rules');
    [
      ['재료', '1~7 버튼 · 순서대로'],
      ['서빙', '완성 후 Space · 서빙 바'],
      ['실수', '하트 -1 → 버리기'],
      ['FEVER', '퍼펙트 5 → 황금 버거'],
      ['제한', '90초 · 하트 3개']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'bb-btn', '\uD83C\uDF54 셰프 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'bb-note', '1~7 재료 / Space 서빙 / Backspace 버리기 / Esc 일시정지'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 2-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'bb-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'bb-card');
    pauseCard.appendChild(el('div', 'bb-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'bb-title', 'KITCHEN PAUSED'));
    pauseCard.appendChild(el('div', 'bb-desc', '그릴이 잠시 꺼졌습니다.'));
    var pauseStats = el('div', 'bb-stats');
    var psScore = el('div', 'bb-stat'); psScore.appendChild(el('span', '', 'SCORE'));
    var psScoreV = el('strong', '', '0'); psScore.appendChild(psScoreV);
    var psServed = el('div', 'bb-stat'); psServed.appendChild(el('span', '', '서빙'));
    var psServedV = el('strong', '', '0'); psServed.appendChild(psServedV);
    pauseStats.appendChild(psScore);
    pauseStats.appendChild(psServed);
    pauseCard.appendChild(pauseStats);
    var resumeBtn = el('button', 'bb-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'bb-btn2', '\u21BB 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'bb-btn2', '\u2190 허브로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 2-4. 결과 카드 ---------------- */
    var overVeil = el('div', 'bb-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'bb-card gm-result-card');
    overCard.appendChild(el('div', 'bb-ico', '\uD83D\uDD14'));
    var overTitle = el('div', 'bb-over-title', 'SHIFT OVER');
    overCard.appendChild(overTitle);
    var overScoreLine = el('div', 'bb-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'bb-stats');
    var ovServed = el('div', 'bb-stat'); ovServed.appendChild(el('span', '', '서빙'));
    var ovServedV = el('strong', '', '0'); ovServed.appendChild(ovServedV);
    var ovCombo = el('div', 'bb-stat'); ovCombo.appendChild(el('span', '', '최고 콤보'));
    var ovComboV = el('strong', '', '0'); ovCombo.appendChild(ovComboV);
    var ovPerfect = el('div', 'bb-stat'); ovPerfect.appendChild(el('span', '', 'PERFECT'));
    var ovPerfectV = el('strong', '', '0'); ovPerfect.appendChild(ovPerfectV);
    var ovBest = el('div', 'bb-stat'); ovBest.appendChild(el('span', '', 'BEST'));
    var ovBestV = el('strong', '', '0'); ovBest.appendChild(ovBestV);
    overStats.appendChild(ovServed);
    overStats.appendChild(ovCombo);
    overStats.appendChild(ovPerfect);
    overStats.appendChild(ovBest);
    overCard.appendChild(overStats);
    var overNote = el('div', 'bb-note', '');
    overCard.appendChild(overNote);
    var overRetry = el('button', 'bb-btn', '\u21BB 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'bb-btn2', '\u2190 허브로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 2-5. 상태 ---------------- */
    var phase = 'title';        /* title | play | over */
    var started = false;
    var paused = false;
    var over = false;
    var destroyed = false;

    var score = 0;
    var bestScore = 0;
    var timeLeft = SHIFT_TIME;
    var hearts = MAX_HEARTS;
    var served = 0;
    var combo = 0;
    var bestCombo = 0;
    var perfects = 0;
    var perfectStreak = 0;
    var level = 1;
    var order = [];
    var stack = [];
    var dirty = false;
    var orderPatience = 10;
    var orderPatienceMax = 10;
    var orderMistakes = 0;
    var orderStartedAt = 0;
    var elapsed = 0;

    var fever = { on: false, time: 0, flash: 0 };
    var customer = { idx: 0, next: 1, next2: 2, mood: 0, shake: 0 };
    var banner = { text: '', sub: '', t: 0, dur: 0, color: '#ffd166' };
    var note = { text: '', t: 0 };
    var shake = 0, flash = 0;
    var shakeAmt = 0;

    var timers = [];
    var parts = [];
    var rings = [];
    var pops = [];
    var flyers = [];
    var renderT = 0;
    var fpsFrames = 0, fpsAcc = 0, fpsAvg = 60;

    function schedule(delay, fn) { timers.push({ t: delay, fn: fn }); }
    function clearTimers() { timers.length = 0; }

    /* ---------------- 2-6. 주문 · 레벨 ---------------- */
    function orderLen() {
      var base = 4 + Math.min(3, Math.floor((level - 1) / 2));
      if (fever.on) { base = Math.min(base, 5); }
      return base;
    }

    function makeOrder() {
      var len = orderLen();
      var mid = [];
      var prev = -1, prev2 = -1;
      for (var i = 0; i < len - 2; i++) {
        var k = randi(1, 5);
        var guard = 0;
        while ((k === prev && k === prev2) && guard < 12) { k = randi(1, 5); guard++; }
        mid.push(k);
        prev2 = prev; prev = k;
      }
      order = [0].concat(mid).concat([6]);
      stack = [];
      dirty = false;
      orderMistakes = 0;
      orderPatienceMax = patienceMax();
      orderPatience = orderPatienceMax;
      orderStartedAt = elapsed;
      customer.idx = customer.next;
      customer.next = customer.next2;
      customer.next2 = randi(0, CUSTOMERS.length - 1);
      customer.mood = 0;
      customer.shake = 0;
    }

    function patienceMax() {
      var base = 13.5 - (level - 1) * 0.85;
      if (fever.on) { base = Math.max(base, 8.5); }
      return Math.max(5.5, base);
    }

    function stackDone() {
      if (stack.length !== order.length) { return false; }
      for (var i = 0; i < order.length; i++) { if (stack[i] !== order[i]) { return false; } }
      return true;
    }

    /* ---------------- 2-7. 게임 시작 · 종료 ---------------- */
    function startRun() {
      score = 0;
      timeLeft = SHIFT_TIME;
      hearts = MAX_HEARTS;
      served = 0;
      combo = 0;
      bestCombo = 0;
      perfects = 0;
      perfectStreak = 0;
      level = 1;
      elapsed = 0;
      fever.on = false; fever.time = 0; fever.flash = 0;
      parts.length = 0; rings.length = 0; pops.length = 0; flyers.length = 0;
      clearTimers();
      customer.next = 1; customer.next2 = 2;
      makeOrder();
      phase = 'play';
      paused = false;
      over = false;
      started = true;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      banner.text = '주방 오픈';
      banner.sub = '재료를 순서대로 탭!';
      banner.color = C.gold;
      banner.t = 1.5; banner.dur = 1.5;
      note.t = 0;
      reportScore();
      if (typeof A.addPlay === 'function') { try { A.addPlay(); } catch (e) { } }
    }

    function reportScore() {
      if (typeof A.setBest === 'function') {
        try { A.setBest(Math.floor(score)); } catch (e) { }
      }
      if (score > bestScore) { bestScore = score; }
    }

    function addScore(n, x, y, label, color) {
      var mult = fever.on ? 2 : 1;
      var gain = Math.round(n * mult);
      score += gain;
      if (x !== undefined) {
        pops.push({
          x: x, y: y, text: (label ? label + ' ' : '+') + fmt(gain) + (mult > 1 ? ' x2' : ''),
          color: color || (mult > 1 ? C.gold : '#fff4ea'), t: 0, dur: 0.9, size: 15
        });
      }
      reportScore();
      return gain;
    }

    function gameOver(reason) {
      if (over) { return; }
      over = true;
      phase = 'over';
      clearTimers();
      reportScore();
      overScoreLine.textContent = fmt(score) + '점';
      ovServedV.textContent = String(served);
      ovComboV.textContent = 'x' + bestCombo;
      ovPerfectV.textContent = String(perfects);
      ovBestV.textContent = fmt(Math.max(score, bestScore));
      overTitle.textContent = reason === 'time' ? '영업 종료' : '주방 마감';
      overTitle.classList.add('hot');
      overNote.textContent = served >= 20
        ? '오늘 ' + served + '개 서빙! 전설의 사이버 셰프입니다.'
        : (served >= 10 ? '주문이 점점 길어집니다. 황금 버거 피버를 노려 보세요.' : '재료 순서만 기억하면 금방 빨라집니다. 다시 도전!');
      overVeil.hidden = false;
      SFX.over();
    }

    /* ---------------- 2-8. 재료 탭 ---------------- */
    function tapIngredient(i) {
      if (phase !== 'play' || over || paused) { return; }
      if (fever.on) {
        /* 피버 중에도 정상 조리는 가능 */
      }
      SFX.unlock();
      var need = stack.length < order.length ? order[stack.length] : -1;
      var rect = ingRect(i);
      var cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;

      if (dirty || need !== i) {
        /* 실수 — 잘못된 재료가 쌓인다 */
        stack.push(i);
        dirty = true;
        hearts--;
        combo = 0;
        perfectStreak = 0;
        orderMistakes++;
        SFX.error();
        shake = Math.max(shake, 6);
        shakeAmt = Math.max(shakeAmt, 4);
        customer.shake = 0.4;
        customer.mood = 2;
        flash = Math.max(flash, 0.2);
        addPopText(cx, cy - 20, '실수!', C.red);
        for (var k = 0; k < 8; k++) {
          parts.push({
            x: cx, y: cy, vx: rand(-120, 120), vy: rand(-140, -20),
            life: 0, ttl: rand(0.3, 0.6), size: rand(1.6, 3.2), color: C.red, grav: 260, drag: 0.9
          });
        }
        note.text = '잘못된 재료! 버리기로 비우세요';
        note.t = 1.5;
        if (hearts <= 0) {
          hearts = 0;
          schedule(0.45, function () { gameOver('hearts'); });
        }
        return;
      }

      /* 정상 */
      stack.push(i);
      var layerScore = 15;
      addScore(layerScore, cx, cy - 24, '+');
      if (i === 1) { SFX.sizzle(); }
      else if (i === 3) { SFX.crunch(); }
      else if (i === 2) { SFX.squish(); }
      else if (i === 5) { SFX.sauce(); }
      else { SFX.place(i); }
      for (var q = 0; q < 5; q++) {
        parts.push({
          x: cx + rand(-14, 14), y: cy, vx: rand(-60, 60), vy: rand(-120, -30),
          life: 0, ttl: rand(0.25, 0.55), size: rand(1.4, 2.8),
          color: ING[i].color, grav: 300, drag: 0.9
        });
      }
      customer.mood = 1;
      if (stackDone()) {
        note.text = '완성! 서빙하세요';
        note.t = 1.2;
        SFX.perfect();
      }
    }

    function addPopText(x, y, text, color, size) {
      pops.push({ x: x, y: y, text: text, color: color || '#fff4ea', t: 0, dur: 0.9, size: size || 15 });
    }

    /* ---------------- 2-9. 서빙 ---------------- */
    function serve(golden) {
      if (phase !== 'play' || over || paused) { return; }
      if (fever.on) {
        if (!golden) {
          if (!stackDone()) {
            note.text = '아직 완성되지 않았습니다';
            note.t = 1.1;
            SFX.ui();
            return;
          }
        }
      } else if (!stackDone()) {
        note.text = '주문과 다릅니다 — ' + (dirty ? '버리기로 비우세요' : '재료를 더 쌓으세요');
        note.t = 1.4;
        shakeAmt = Math.max(shakeAmt, 2.5);
        SFX.ui();
        return;
      }

      var perfect = golden ? true : (orderMistakes === 0 && (elapsed - orderStartedAt) <= orderPatienceMax * 0.55);
      var tipRatio = clamp(orderPatience / orderPatienceMax, 0, 1);
      var base = 90 + Math.round(tipRatio * 130) + stack.length * 8;
      if (perfect) { base += 100; perfects++; perfectStreak++; }
      else { perfectStreak = 0; }
      combo++;
      if (combo > bestCombo) { bestCombo = combo; }

      var comboBonus = Math.min(140, combo * 12);
      var gain = addScore(base + comboBonus, 240, STACK_Y + 40, golden ? '황금 버거' : '서빙', golden ? C.gold : C.teal);

      served++;
      timeLeft = Math.min(SHIFT_CAP, timeLeft + SERVE_TIME_BONUS);

      /* 연출 */
      SFX.serve();
      if (perfect) { SFX.perfect(); }
      flash = Math.max(flash, 0.22);
      shakeAmt = Math.max(shakeAmt, 2);
      banner.text = golden ? 'GOLDEN BURGER!' : (perfect ? 'PERFECT!' : 'SERVED!');
      banner.sub = '+' + fmt(gain) + ' · 콤보 x' + combo;
      banner.color = golden ? C.gold : (perfect ? C.teal : C.cyan);
      banner.t = 0.9; banner.dur = 0.9;

      for (var i = 0; i < (golden ? 22 : 14); i++) {
        parts.push({
          x: rand(150, 330), y: rand(STACK_Y + 60, STACK_Y + 150),
          vx: rand(-180, 180), vy: rand(-260, -60),
          life: 0, ttl: rand(0.4, 0.95), size: rand(1.8, 4),
          color: pick([C.gold, C.teal, C.cyan, C.pink]), grav: 340, drag: 0.92
        });
      }
      flyers.push({ x: 240, y: STACK_Y + 80, t: 0, dur: 0.55 });

      /* 레벨업 */
      var newLevel = 1 + Math.floor(served / 5);
      if (newLevel > level) {
        level = newLevel;
        SFX.levelup();
        banner.text = 'LV ' + level;
        banner.sub = '주문이 ' + orderLen() + '단 · 인내심 단축';
        banner.color = C.gold;
        banner.t = 1.6; banner.dur = 1.6;
        flash = Math.max(flash, 0.3);
      }

      /* 피버 */
      if (perfectStreak >= PERFECT_STREAK && !fever.on) { startFever(); }

      makeOrder();
    }

    function trash() {
      if (phase !== 'play' || over) { return; }
      if (!stack.length && !dirty) { SFX.ui(); return; }
      stack = [];
      dirty = false;
      combo = 0;
      SFX.trash();
      note.text = '버거를 버렸습니다';
      note.t = 1.1;
      for (var i = 0; i < 8; i++) {
        parts.push({
          x: 240 + rand(-30, 30), y: STACK_Y + 120 + rand(-20, 20),
          vx: rand(-100, 100), vy: rand(-30, 90),
          life: 0, ttl: rand(0.3, 0.7), size: rand(1.5, 3), color: '#8a6a7a', grav: 320, drag: 0.92
        });
      }
    }

    function startFever() {
      fever.on = true;
      fever.time = FEVER_TIME;
      fever.flash = 1;
      perfectStreak = 0;
      banner.text = 'CHEF RUSH FEVER';
      banner.sub = '점수 x2 · 황금 버거 1탭 완성';
      banner.color = C.gold;
      banner.t = 2; banner.dur = 2;
      flash = 0.5;
      shakeAmt = Math.max(shakeAmt, 5);
      SFX.fever();
      orderPatience = Math.max(orderPatience, 4);
    }

    /* ---------------- 2-10. FX ---------------- */
    function updateFx(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.ttl) { parts.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        rings[i].t += dt;
        if (rings[i].t >= rings[i].dur) { rings.splice(i, 1); }
      }
      for (i = pops.length - 1; i >= 0; i--) {
        pops[i].t += dt;
        if (pops[i].t >= pops[i].dur) { pops.splice(i, 1); }
      }
      for (i = flyers.length - 1; i >= 0; i--) {
        flyers[i].t += dt;
        if (flyers[i].t >= flyers[i].dur) { flyers.splice(i, 1); }
      }
    }

    function drawFx() {
      var i;
      for (i = 0; i < flyers.length; i++) {
        var f = flyers[i];
        var k = f.t / f.dur;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.translate(f.x, f.y - k * 90);
        ctx.rotate(k * 0.9);
        ctx.scale(1 - k * 0.5, 1 - k * 0.5);
        ctx.fillStyle = hexA(C.gold, 0.4);
        ctx.beginPath(); ctx.ellipse(0, 0, 34, 22, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var pk = 1 - p.life / p.ttl;
        ctx.globalAlpha = Math.max(0, pk);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.4, p.size * (0.4 + pk * 0.7)), 0, TAU); ctx.fill();
      }
      ctx.restore();

      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var kk = 1 - r.t / r.dur;
        ctx.save();
        ctx.globalAlpha = Math.max(0, kk);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.6, (r.w || 2) * kk);
        ctx.beginPath();
        ctx.arc(r.x, r.y, lerp(r.r0, r.r1, easeOutCubic(r.t / r.dur)), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      for (i = 0; i < pops.length; i++) {
        var pp = pops[i];
        var pt = pp.t / pp.dur;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - pt * pt);
        ctx.font = '800 ' + (pp.size || 15) + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pp.color;
        ctx.shadowColor = pp.color;
        ctx.shadowBlur = 12;
        ctx.fillText(pp.text, pp.x, pp.y - pt * 28);
        ctx.restore();
      }
    }

    /* ---------------- 2-11. 재료 · 버거 아이콘 ---------------- */
    function drawIngIcon(kind, cx, cy, w, h, alpha) {
      var ing = ING[kind];
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      var x = cx - w / 2, y = cy - h / 2;
      ctx.shadowColor = ing.color;
      ctx.shadowBlur = 10;

      if (kind === 0) {
        /* 아래번 */
        var g0 = ctx.createLinearGradient(x, y, x, y + h);
        g0.addColorStop(0, '#f7c98d');
        g0.addColorStop(1, '#c98a48');
        ctx.fillStyle = g0;
        rr(ctx, x, y + h * 0.18, w, h * 0.66, h * 0.26);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(120,70,30,0.35)';
        rr(ctx, x + w * 0.06, y + h * 0.68, w * 0.88, h * 0.14, h * 0.06);
        ctx.fill();
      } else if (kind === 1) {
        /* 패티 */
        var g1 = ctx.createLinearGradient(x, y, x, y + h);
        g1.addColorStop(0, '#b06840');
        g1.addColorStop(1, '#5f2d15');
        ctx.fillStyle = g1;
        rr(ctx, x, y + h * 0.24, w, h * 0.52, h * 0.24);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,180,120,0.35)';
        ctx.lineWidth = 1.6;
        for (var i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(x + w * 0.18, y + h * (0.36 + i * 0.12));
          ctx.lineTo(x + w * 0.82, y + h * (0.32 + i * 0.12));
          ctx.stroke();
        }
      } else if (kind === 2) {
        /* 치즈 */
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.04, y + h * 0.36);
        ctx.lineTo(x + w * 0.96, y + h * 0.32);
        ctx.lineTo(x + w * 0.9, y + h * 0.58);
        ctx.lineTo(x + w * 0.78, y + h * 0.46);
        ctx.lineTo(x + w * 0.66, y + h * 0.62);
        ctx.lineTo(x + w * 0.5, y + h * 0.46);
        ctx.lineTo(x + w * 0.34, y + h * 0.6);
        ctx.lineTo(x + w * 0.2, y + h * 0.44);
        ctx.lineTo(x + w * 0.08, y + h * 0.56);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(x + w * 0.16, y + h * 0.36, w * 0.5, h * 0.05);
      } else if (kind === 3) {
        /* 양상추 */
        ctx.fillStyle = '#5affc8';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.02, y + h * 0.5);
        for (var j = 0; j <= 6; j++) {
          var fx = x + w * (0.02 + j * 0.16);
          ctx.quadraticCurveTo(fx + w * 0.04, y + h * (j % 2 ? 0.34 : 0.58), fx + w * 0.08, y + h * 0.46);
        }
        ctx.lineTo(x + w * 0.98, y + h * 0.6);
        ctx.lineTo(x + w * 0.02, y + h * 0.62);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(10,80,60,0.4)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (kind === 4) {
        /* 토마토 */
        var g4 = ctx.createLinearGradient(x, y, x, y + h);
        g4.addColorStop(0, '#ff7a88');
        g4.addColorStop(1, '#b3202f');
        ctx.fillStyle = g4;
        rr(ctx, x, y + h * 0.3, w, h * 0.4, h * 0.2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        rr(ctx, x + w * 0.14, y + h * 0.36, w * 0.3, h * 0.08, 3);
        ctx.fill();
      } else if (kind === 5) {
        /* 소스 */
        ctx.fillStyle = '#ff9a3c';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.06, y + h * 0.42);
        for (var s = 0; s <= 4; s++) {
          var sx = x + w * (0.06 + s * 0.22);
          ctx.quadraticCurveTo(sx + w * 0.1, y + h * 0.66, sx + w * 0.11, y + h * 0.44);
        }
        ctx.lineTo(x + w * 0.96, y + h * 0.38);
        ctx.lineTo(x + w * 0.04, y + h * 0.34);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        /* 윗번 */
        var g6 = ctx.createLinearGradient(x, y, x, y + h);
        g6.addColorStop(0, '#ffd9a0');
        g6.addColorStop(1, '#c07a35');
        ctx.fillStyle = g6;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.02, y + h * 0.7);
        ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.02, x + w * 0.98, y + h * 0.7);
        ctx.lineTo(x + w * 0.98, y + h * 0.74);
        ctx.lineTo(x + w * 0.02, y + h * 0.74);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        for (var t = 0; t < 4; t++) {
          var tx = x + w * (0.28 + (t % 2) * 0.26) + (t > 1 ? w * 0.08 : 0);
          var ty = y + h * (0.34 + (t > 1 ? 0.18 : 0));
          ctx.beginPath();
          ctx.ellipse(tx, ty, w * 0.035, h * 0.03, 0.3, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    /* ---------------- 2-12. 배경 (사이버 키친) ---------------- */
    function drawKitchen(t) {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#12061c');
      g.addColorStop(0.35, '#170a22');
      g.addColorStop(0.7, '#0c0616');
      g.addColorStop(1, '#06030c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      /* 벽 타일 */
      ctx.save();
      ctx.globalAlpha = 0.13;
      ctx.strokeStyle = C.pink;
      ctx.lineWidth = 1;
      for (var x = 0; x <= VW; x += 48) {
        ctx.beginPath(); ctx.moveTo(x, HUD_H); ctx.lineTo(x, 470); ctx.stroke();
      }
      for (var y = HUD_H + 24; y <= 470; y += 42) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VW, y); ctx.stroke();
      }
      ctx.restore();

      /* 네온 사인 */
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.font = '800 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = hexA(C.pink, 0.9);
      ctx.shadowColor = C.pink;
      ctx.shadowBlur = 16;
      ctx.fillText('CYBER KITCHEN · 24H', 240, HUD_H + 6);
      ctx.restore();

      /* 걸린 조명 */
      for (var i = 0; i < 4; i++) {
        var lx = 52 + i * 126;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,209,102,0.18)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(lx, HUD_H - 6);
        ctx.lineTo(lx, HUD_H + 26 + Math.sin(t * 1.2 + i) * 1.5);
        ctx.stroke();
        var lg = ctx.createRadialGradient(lx, HUD_H + 32, 1, lx, HUD_H + 32, 26);
        lg.addColorStop(0, 'rgba(255,209,102,0.5)');
        lg.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(lx, HUD_H + 32, 26, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffe6a8';
        ctx.beginPath(); ctx.arc(lx, HUD_H + 30, 3.4, 0, TAU); ctx.fill();
        ctx.restore();
      }

      /* 하단 카운터 */
      var cg = ctx.createLinearGradient(0, 452, 0, 520);
      cg.addColorStop(0, 'rgba(40,16,44,0.9)');
      cg.addColorStop(1, 'rgba(12,5,18,0.95)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 452, VW, 78);
      ctx.save();
      ctx.strokeStyle = hexA(C.cyan, 0.32);
      ctx.lineWidth = 2;
      ctx.shadowColor = C.cyan;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, 453);
      ctx.lineTo(VW, 453);
      ctx.stroke();
      ctx.restore();

      /* 김 · 연기 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var s = 0; s < 10; s++) {
        var sx2 = 60 + ((s * 97 + t * 14) % 380);
        var sy2 = 430 - ((t * 22 + s * 41) % 170);
        var a = clamp((430 - sy2) / 170, 0, 1) * 0.06;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffd9f0';
        ctx.beginPath();
        ctx.arc(sx2, sy2, 12 + Math.sin(t + s) * 4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function txt(str, x, y, size, color, align, weight) {
      ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
      ctx.textAlign = align || 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color || C.ink;
      ctx.fillText(str, x, y);
    }

    function panel(x, y, w, h, accent, radius) {
      ctx.save();
      rr(ctx, x, y, w, h, radius == null ? 14 : radius);
      ctx.fillStyle = 'rgba(20,8,28,0.92)';
      ctx.fill();
      ctx.strokeStyle = hexA(accent || C.pink, 0.3);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    /* ---------------- 2-13. 손님 ---------------- */
    function drawCustomer(cx, cy, r, idx, mood, patienceRatio, active) {
      var col = CUSTOMERS[idx % CUSTOMERS.length].color;
      ctx.save();
      /* 후광 */
      var rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 1.5);
      rg.addColorStop(0, hexA(col, active ? 0.28 : 0.12));
      rg.addColorStop(1, hexA(col, 0));
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(cx, cy, r * 1.5, 0, TAU); ctx.fill();

      /* 안테나 */
      ctx.strokeStyle = hexA(col, 0.8);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy - r - r * 0.34);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(cx, cy - r - r * 0.36, 2.4, 0, TAU); ctx.fill();

      /* 머리 */
      var hg = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      hg.addColorStop(0, hexA(col, 0.4));
      hg.addColorStop(1, hexA(col, 0.12));
      ctx.fillStyle = hg;
      rr(ctx, cx - r, cy - r, r * 2, r * 2, r * 0.42);
      ctx.fill();
      ctx.strokeStyle = hexA(col, 0.85);
      ctx.lineWidth = 1.6;
      ctx.stroke();

      /* 눈 */
      var eyeY = cy - r * 0.16;
      var blink = (Math.sin(renderT * 2 + idx) > 0.94) ? 0.2 : 1;
      ctx.fillStyle = '#fff6ff';
      ctx.shadowColor = col;
      ctx.shadowBlur = 10;
      if (mood >= 2) {
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#ff6b78';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.5, eyeY - 3); ctx.lineTo(cx - r * 0.14, eyeY + 2);
        ctx.moveTo(cx - r * 0.14, eyeY - 3); ctx.lineTo(cx - r * 0.5, eyeY + 2);
        ctx.moveTo(cx + r * 0.14, eyeY - 3); ctx.lineTo(cx + r * 0.5, eyeY + 2);
        ctx.moveTo(cx + r * 0.5, eyeY - 3); ctx.lineTo(cx + r * 0.14, eyeY + 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(cx - r * 0.32, eyeY, r * 0.15, r * 0.19 * blink, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx + r * 0.32, eyeY, r * 0.15, r * 0.19 * blink, 0, 0, TAU);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      /* 입 */
      ctx.strokeStyle = hexA(col, 0.9);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (mood === 1) {
        ctx.arc(cx, cy + r * 0.2, r * 0.26, 0.15 * Math.PI, 0.85 * Math.PI);
      } else if (mood >= 2) {
        ctx.arc(cx, cy + r * 0.48, r * 0.2, 1.15 * Math.PI, 1.85 * Math.PI);
      } else {
        ctx.moveTo(cx - r * 0.24, cy + r * 0.3);
        ctx.lineTo(cx + r * 0.24, cy + r * 0.3);
      }
      ctx.stroke();

      /* 인내심 링 */
      if (active) {
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.22, -Math.PI * 0.5, Math.PI * 1.5);
        ctx.stroke();
        var pc = patienceRatio > 0.55 ? C.teal : (patienceRatio > 0.28 ? C.gold : C.red);
        ctx.strokeStyle = pc;
        ctx.shadowColor = pc;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.22, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * clamp(patienceRatio, 0, 1));
        ctx.stroke();
      }
      ctx.restore();
    }

    /* ---------------- 2-14. 주문 패널 ---------------- */
    function drawOrderPanel(t) {
      panel(12, ORDER_Y, 456, ORDER_H, C.pink);
      var pr = (orderPatience / orderPatienceMax);
      var csh = customer.shake > 0 ? Math.sin(t * 60) * 3 * customer.shake : 0;
      drawCustomer(60 + csh, ORDER_Y + 56, 24, customer.idx, customer.mood, pr, true);

      txt(CUSTOMERS[customer.idx % CUSTOMERS.length].name, 60, ORDER_Y + 100, 9.5, '#e8c8e4', 'center', 700);
      txt(pr > 0.3 ? '주문 접수' : '인내심 위험!', 60, ORDER_Y + 116, 8.5,
        pr > 0.3 ? '#a98ea8' : C.red, 'center', 700);

      /* 대기 손님 */
      txt('다음', 424, ORDER_Y + 22, 8.5, '#b28ba8', 'center', 700);
      drawCustomer(404, ORDER_Y + 52, 13, customer.next, 0, 1, false);
      drawCustomer(444, ORDER_Y + 52, 13, customer.next2, 0, 1, false);

      /* 주문 스택 (아래 → 위) */
      var rows = order.length;
      var rowH = Math.min(23, Math.floor((ORDER_H - 40) / Math.max(1, rows)));
      var bx = 112, bw = 232;
      var blockH = rows * rowH;
      var topY = ORDER_Y + 22 + Math.max(0, Math.floor((ORDER_H - 34 - blockH) / 2));
      txt('주문표', bx, ORDER_Y + 14, 9, '#c9a7c0', 'left', 800);
      txt('아래에서 위로', bx + bw, ORDER_Y + 14, 8.5, '#8f7288', 'right', 600);

      for (var r = 0; r < rows; r++) {
        var k = order.length - 1 - r;                 /* 위에서부터 그리기 */
        var y = topY + r * rowH;
        var ing = ING[order[k]];
        var done = k < stack.length;
        var isNext = k === stack.length;
        ctx.save();
        ctx.globalAlpha = done ? 0.42 : 1;
        rr(ctx, bx, y, bw, rowH - 3, 7);
        ctx.fillStyle = isNext ? hexA(ing.color, 0.22) : 'rgba(255,255,255,0.045)';
        ctx.fill();
        ctx.strokeStyle = isNext ? hexA(ing.color, 0.95) : 'rgba(255,255,255,0.1)';
        ctx.lineWidth = isNext ? 1.8 : 1;
        ctx.stroke();
        ctx.restore();

        /* 컬러 칩 */
        ctx.save();
        ctx.globalAlpha = done ? 0.4 : 1;
        ctx.fillStyle = ing.color;
        if (isNext) { ctx.shadowColor = ing.color; ctx.shadowBlur = 10; }
        rr(ctx, bx + 5, y + (rowH - 3) / 2 - (rowH - 12) / 2, 14, Math.max(8, rowH - 12), 4);
        ctx.fill();
        ctx.restore();

        txt(ing.name, bx + 26, y + (rowH - 3) / 2, 10.5, done ? '#7e6b78' : '#f6e6f2', 'left', 800);
        if (done) {
          txt('\u2713', bx + bw - 10, y + (rowH - 3) / 2, 11, C.teal, 'right', 800);
        } else if (isNext) {
          txt('\u25C0 지금', bx + bw - 10, y + (rowH - 3) / 2, 9.5, ing.color, 'right', 800);
        } else {
          txt(String(order[k] + 1), bx + bw - 10, y + (rowH - 3) / 2, 9, '#8f7288', 'right', 700);
        }
      }
    }

    /* ---------------- 2-15. 조립 영역 ---------------- */
    function drawStackLayer(kind, cx, baseY, w, h, alpha, ghost) {
      var ing = ING[kind];
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      var x = cx - w / 2, y = baseY - h;
      if (ghost) {
        ctx.strokeStyle = hexA(ing.color, 0.55);
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.6;
        rr(ctx, x, y, w, h, h * 0.34);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        return;
      }
      ctx.shadowColor = ing.color;
      ctx.shadowBlur = 8;
      if (kind === 0) {
        var g0 = ctx.createLinearGradient(x, y, x, y + h);
        g0.addColorStop(0, '#f7c98d'); g0.addColorStop(1, '#b87a3c');
        ctx.fillStyle = g0;
        rr(ctx, x, y + h * 0.1, w, h * 0.9, h * 0.4);
        ctx.fill();
      } else if (kind === 1) {
        var g1 = ctx.createLinearGradient(x, y, x, y + h);
        g1.addColorStop(0, '#a95f38'); g1.addColorStop(1, '#5a2a13');
        ctx.fillStyle = g1;
        rr(ctx, x + w * 0.02, y + h * 0.12, w * 0.96, h * 0.8, h * 0.3);
        ctx.fill();
      } else if (kind === 2) {
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.02, y + h * 0.2);
        ctx.lineTo(x + w * 0.98, y + h * 0.18);
        ctx.lineTo(x + w * 0.92, y + h * 0.82);
        ctx.lineTo(x + w * 0.8, y + h * 0.62);
        ctx.lineTo(x + w * 0.64, y + h * 0.88);
        ctx.lineTo(x + w * 0.46, y + h * 0.64);
        ctx.lineTo(x + w * 0.28, y + h * 0.86);
        ctx.lineTo(x + w * 0.1, y + h * 0.6);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 3) {
        ctx.fillStyle = '#5affc8';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.02, y + h * 0.4);
        for (var j = 0; j <= 5; j++) {
          var fx = x + w * (0.02 + j * 0.19);
          ctx.quadraticCurveTo(fx + w * 0.05, y + h * (j % 2 ? 0.15 : 0.65), fx + w * 0.1, y + h * 0.4);
        }
        ctx.lineTo(x + w * 0.98, y + h * 0.72);
        ctx.lineTo(x + w * 0.02, y + h * 0.76);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 4) {
        var g4 = ctx.createLinearGradient(x, y, x, y + h);
        g4.addColorStop(0, '#ff7a88'); g4.addColorStop(1, '#a91d2c');
        ctx.fillStyle = g4;
        rr(ctx, x + w * 0.03, y + h * 0.22, w * 0.94, h * 0.58, h * 0.28);
        ctx.fill();
      } else if (kind === 5) {
        ctx.fillStyle = '#ff9a3c';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.04, y + h * 0.32);
        for (var s = 0; s <= 3; s++) {
          var sx = x + w * (0.04 + s * 0.28);
          ctx.quadraticCurveTo(sx + w * 0.14, y + h * 0.72, sx + w * 0.15, y + h * 0.34);
        }
        ctx.lineTo(x + w * 0.96, y + h * 0.28);
        ctx.lineTo(x + w * 0.04, y + h * 0.24);
        ctx.closePath();
        ctx.fill();
      } else {
        var g6 = ctx.createLinearGradient(x, y, x, y + h);
        g6.addColorStop(0, '#ffd9a0'); g6.addColorStop(1, '#b8762f');
        ctx.fillStyle = g6;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.02, y + h * 0.86);
        ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.02, x + w * 0.98, y + h * 0.86);
        ctx.lineTo(x + w * 0.98, y + h * 0.9);
        ctx.lineTo(x + w * 0.02, y + h * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        for (var q = 0; q < 5; q++) {
          var tx = x + w * (0.24 + (q % 3) * 0.2) + (q > 2 ? w * 0.1 : 0);
          var ty = y + h * (0.42 + (q > 2 ? 0.2 : 0));
          ctx.beginPath(); ctx.ellipse(tx, ty, w * 0.018, h * 0.04, 0.3, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawAssembly(t) {
      var x = 12, y = STACK_Y, w = 456, h = STACK_H;
      panel(x, y, w, h, fever.on ? C.gold : C.orange);

      /* 접시 */
      var plateY = y + h - 30;
      ctx.save();
      var pg = ctx.createLinearGradient(0, plateY - 12, 0, plateY + 16);
      pg.addColorStop(0, 'rgba(255,255,255,0.16)');
      pg.addColorStop(1, 'rgba(255,255,255,0.03)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.ellipse(200, plateY, 108, 15, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = hexA(C.cyan, 0.45);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(200, plateY, 108, 15, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();

      /* 쌓인 버거 */
      var n = stack.length;
      var maxShow = Math.max(order.length, n, 1);
      var lh = Math.min(24, Math.floor((h - 62) / Math.max(3, maxShow)));
      var bob = Math.sin(t * 2.4) * 1.2;
      for (var i = 0; i < n; i++) {
        var kind = stack[i];
        var lw = kind === 2 || kind === 3 ? 156 : 146;
        var by = plateY - 4 - i * (lh - 1) + bob * (i === n - 1 ? 1 : 0.4);
        var bad = dirty && i >= 0;
        drawStackLayer(kind, 200, by, lw - (i === n - 1 ? 0 : 2), lh, bad ? 0.9 : 1, false);
      }
      /* 다음 재료 고스트 */
      if (!dirty && n < order.length) {
        var nx = order[n];
        drawStackLayer(nx, 200, plateY - 4 - n * (lh - 1) + Math.sin(t * 3) * 2 - 2, 150, lh, 1, true);
      }
      if (dirty) {
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.sin(t * 8) * 0.2;
        txt('실수한 버거 — 버리기 필요', 200, y + 20, 10, C.red, 'center', 800);
        ctx.restore();
      }

      /* 진행 표시 */
      txt('조립 ' + Math.min(n, order.length) + ' / ' + order.length, 34, y + 20, 10.5, '#e6c8bc', 'left', 800);
      if (stackDone()) {
        ctx.save();
        ctx.globalAlpha = 0.6 + Math.sin(t * 6) * 0.4;
        txt('완성! 서빙하세요', 372, y + 20, 10, C.teal, 'right', 800);
        ctx.restore();
      } else if (n < order.length && !dirty) {
        txt('다음: ' + ING[order[n]].name, 372, y + 20, 10, ING[order[n]].color, 'right', 800);
      }

      /* 버리기 버튼 */
      var tr = TRASH_RECT;
      ctx.save();
      rr(ctx, tr.x, tr.y, tr.w, tr.h, 11);
      ctx.fillStyle = (dirty || n > 0) ? 'rgba(255,77,94,0.16)' : 'rgba(255,255,255,0.04)';
      ctx.fill();
      ctx.strokeStyle = (dirty || n > 0) ? hexA(C.red, 0.7) : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      txt('버리기', tr.x + tr.w / 2, tr.y + tr.h / 2 - 4, 11.5, (dirty || n > 0) ? '#ffc9cf' : '#7d6b78', 'center', 800);
      txt('Backspace', tr.x + tr.w / 2, tr.y + tr.h / 2 + 11, 8, (dirty || n > 0) ? '#e08f98' : '#6a5a68', 'center', 600);
    }

    /* ---------------- 2-16. 재료 버튼 ---------------- */
    function drawIngredientGrid(t) {
      var nextNeeded = (!dirty && stack.length < order.length) ? order[stack.length] : -1;
      for (var i = 0; i < ING.length; i++) {
        var r = ingRect(i);
        var ing = ING[i];
        var isNext = i === nextNeeded;
        var pulse = isNext ? 0.5 + Math.sin(t * 5) * 0.5 : 0;

        ctx.save();
        rr(ctx, r.x, r.y, r.w, r.h, 14);
        var g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
        g.addColorStop(0, isNext ? hexA(ing.color, 0.24) : 'rgba(30,14,40,0.92)');
        g.addColorStop(1, isNext ? hexA(ing.color, 0.1) : 'rgba(14,6,20,0.95)');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = isNext ? hexA(ing.color, 0.7 + pulse * 0.3) : hexA(ing.color, 0.24);
        ctx.lineWidth = isNext ? 2 : 1.2;
        if (isNext) { ctx.shadowColor = ing.color; ctx.shadowBlur = 14 + pulse * 10; }
        ctx.stroke();
        ctx.restore();

        drawIngIcon(i, r.x + r.w / 2, r.y + 34, r.w * 0.58, r.h * 0.46, 1);

        txt(ing.name, r.x + r.w / 2, r.y + r.h - 20, 11.5, isNext ? '#fff6ee' : '#e2ccd8', 'center', 800);

        /* 키 번호 */
        ctx.save();
        ctx.fillStyle = isNext ? hexA(ing.color, 0.9) : 'rgba(255,255,255,0.12)';
        rr(ctx, r.x + 6, r.y + 6, 17, 15, 5);
        ctx.fill();
        ctx.restore();
        txt(String(i + 1), r.x + 14.5, r.y + 13.5, 9, isNext ? '#1a0d14' : '#b9a2b2', 'center', 800);
      }
    }

    /* ---------------- 2-17. 서빙 바 ---------------- */
    function drawServeBar(t) {
      var r = SERVE_RECT;
      var ready = stackDone() || fever.on;
      var pulse = Math.sin(t * 6) * 0.5 + 0.5;
      ctx.save();
      rr(ctx, r.x, r.y, r.w, r.h, 16);
      var g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
      if (fever.on) {
        g.addColorStop(0, 'rgba(255,209,102,0.4)');
        g.addColorStop(0.5, 'rgba(255,150,60,0.34)');
        g.addColorStop(1, 'rgba(255,86,209,0.32)');
      } else if (ready) {
        g.addColorStop(0, 'rgba(62,231,255,0.28)');
        g.addColorStop(1, 'rgba(90,255,200,0.24)');
      } else {
        g.addColorStop(0, 'rgba(28,14,36,0.9)');
        g.addColorStop(1, 'rgba(14,7,20,0.94)');
      }
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = fever.on ? hexA(C.gold, 0.9) : (ready ? hexA(C.teal, 0.85) : 'rgba(255,255,255,0.14)');
      ctx.lineWidth = ready || fever.on ? 2.2 : 1.2;
      if (ready || fever.on) { ctx.shadowColor = fever.on ? C.gold : C.teal; ctx.shadowBlur = 16 + pulse * 12; }
      ctx.stroke();
      ctx.restore();

      if (fever.on) {
        drawIngIcon(6, r.x + 40, r.y + r.h / 2, 46, 30, 1);
        drawIngIcon(1, r.x + 40, r.y + r.h / 2 + 6, 52, 22, 1);
        txt('황금 버거 1탭 완성', r.x + 84, r.y + r.h / 2 - 9, 15, '#fff1c8', 'left', 800);
        txt('CHEF RUSH FEVER · ' + fever.time.toFixed(1) + 's · 점수 x2', r.x + 84, r.y + r.h / 2 + 13, 9.5, '#ffe0a0', 'left', 700);
      } else if (ready) {
        txt('서빙하기', r.x + r.w / 2 - 20, r.y + r.h / 2 - 9, 19, '#ecfffb', 'center', 800);
        txt('Space · 벨을 눌러 손님에게', r.x + r.w / 2 - 20, r.y + r.h / 2 + 14, 9.5, '#a9f5e2', 'center', 700);
        /* 벨 */
        ctx.save();
        ctx.fillStyle = hexA(C.gold, 0.9);
        ctx.beginPath();
        ctx.arc(r.x + r.w - 46, r.y + r.h / 2 - 2, 15, Math.PI, TAU);
        ctx.fill();
        ctx.fillRect(r.x + r.w - 62, r.y + r.h / 2 - 2, 32, 5);
        ctx.beginPath();
        ctx.arc(r.x + r.w - 46, r.y + r.h / 2 - 18, 3.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else {
        txt('버거를 완성하면 서빙할 수 있어요', r.x + r.w / 2, r.y + r.h / 2 - 6, 12.5, '#9c849c', 'center', 700);
        txt('Space 서빙 · Backspace 버리기', r.x + r.w / 2, r.y + r.h / 2 + 14, 9, '#7e6b7d', 'center', 600);
      }
    }

    /* ---------------- 2-18. HUD ---------------- */
    function drawHud(t) {
      ctx.save();
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(26,8,34,0.98)');
      g.addColorStop(1, 'rgba(12,4,18,0.94)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = hexA(C.pink, 0.34);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(VW, HUD_H - 0.5);
      ctx.stroke();
      ctx.restore();

      txt('SCORE', 16, 14, 8.5, '#b98aa8', 'left', 800);
      txt(fmt(score), 16, 34, 25, '#fff4ea', 'left', 800);

      txt('TIME', 240, 13, 8.5, '#b98aa8', 'center', 800);
      var tcol = timeLeft > 30 ? '#ecfffb' : (timeLeft > 12 ? C.gold : C.red);
      txt(timeLeft.toFixed(1), 240, 33, 21, tcol, 'center', 800);

      /* 하트 */
      txt('하트', 464, 12, 8.5, '#b98aa8', 'right', 800);
      for (var i = 0; i < MAX_HEARTS; i++) {
        var hx = 464 - i * 22;
        var on = i < hearts;
        ctx.save();
        ctx.globalAlpha = on ? 1 : 0.22;
        ctx.fillStyle = on ? C.red : '#6a4a55';
        if (on) { ctx.shadowColor = C.red; ctx.shadowBlur = 10; }
        ctx.beginPath();
        var hy = 33;
        ctx.moveTo(hx - 8, hy - 2);
        ctx.bezierCurveTo(hx - 8, hy - 10, hx, hy - 9, hx, hy - 3);
        ctx.bezierCurveTo(hx, hy - 9, hx + 8, hy - 10, hx + 8, hy - 2);
        ctx.bezierCurveTo(hx + 8, hy + 5, hx, hy + 8, hx, hy + 11);
        ctx.bezierCurveTo(hx, hy + 8, hx - 8, hy + 5, hx - 8, hy - 2);
        ctx.fill();
        ctx.restore();
      }

      /* 시간 게이지 */
      var bx = 16, bw = 448, by = 48, bh = 9;
      ctx.save();
      rr(ctx, bx, by, bw, bh, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.restore();
      var ratio = clamp(timeLeft / SHIFT_CAP, 0, 1);
      ctx.save();
      rr(ctx, bx, by, Math.max(4, bw * ratio), bh, 5);
      var tg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      if (timeLeft > 30) { tg.addColorStop(0, '#3ee7ff'); tg.addColorStop(1, '#5affc8'); }
      else if (timeLeft > 12) { tg.addColorStop(0, '#ffd166'); tg.addColorStop(1, '#ff9a3c'); }
      else { tg.addColorStop(0, '#ff4d5e'); tg.addColorStop(1, '#ff9a3c'); }
      ctx.fillStyle = tg;
      if (timeLeft <= 12) { ctx.shadowColor = C.red; ctx.shadowBlur = 12 + Math.sin(t * 10) * 6; }
      ctx.fill();
      ctx.restore();

      /* 콤보 · 레벨 · 서빙 */
      txt('콤보 x' + combo, 16, 74, 12, combo >= 5 ? C.gold : '#e0c8d6', 'left', 800);
      txt('LV ' + level, 240, 74, 12, '#e0c8d6', 'center', 800);
      txt('서빙 ' + served, 464, 74, 12, '#e0c8d6', 'right', 800);

      /* 퍼펙트 스트릭 */
      for (var p = 0; p < PERFECT_STREAK; p++) {
        var px = 168 + p * 14;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, 74, 4, 0, TAU);
        ctx.fillStyle = p < perfectStreak ? C.teal : 'rgba(255,255,255,0.12)';
        if (p < perfectStreak) { ctx.shadowColor = C.teal; ctx.shadowBlur = 8; }
        ctx.fill();
        ctx.restore();
      }
      if (fever.on) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        txt('FEVER x2', 300, 74, 11, C.gold, 'left', 800);
        ctx.restore();
      }
    }

    /* ---------------- 2-19. 배너 · 노트 ---------------- */
    function drawBanners(t) {
      if (banner.t > 0) {
        var total = banner.dur || 1.5;
        var k = banner.t / total;
        var a = k > 0.82 ? (1 - k) / 0.18 : Math.min(1, k / 0.22);
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        var y = 300;
        var g = ctx.createLinearGradient(0, y - 34, 0, y + 34);
        g.addColorStop(0, 'rgba(10,4,18,0)');
        g.addColorStop(0.5, 'rgba(10,4,18,0.86)');
        g.addColorStop(1, 'rgba(10,4,18,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y - 34, VW, 68);
        ctx.font = '800 25px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = banner.color;
        ctx.shadowColor = banner.color;
        ctx.shadowBlur = 18;
        ctx.fillText(banner.text, VW / 2, y - 5);
        ctx.shadowBlur = 0;
        ctx.font = '700 10.5px ' + FONT;
        ctx.fillStyle = 'rgba(255,240,250,0.9)';
        ctx.fillText(banner.sub, VW / 2, y + 18);
        ctx.restore();
      }

      if (note.t > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(note.t / 0.45, 0, 1);
        ctx.font = '800 11px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var w = ctx.measureText(note.text).width + 28;
        rr(ctx, VW / 2 - w / 2, STAT_Y + 2, w, 26, 13);
        ctx.fillStyle = 'rgba(20,8,28,0.94)';
        ctx.fill();
        ctx.strokeStyle = hexA(C.pink, 0.34);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffe2f5';
        ctx.fillText(note.text, VW / 2, STAT_Y + 15);
        ctx.restore();
      } else {
        txt('1~7 재료 · Space 서빙 · Backspace 버리기', VW / 2, STAT_Y + 15, 9.5, 'rgba(190,150,190,0.6)', 'center', 600);
      }

      if (fever.on) {
        ctx.save();
        ctx.globalAlpha = 0.14 + Math.sin(t * 8) * 0.05;
        var fg = ctx.createRadialGradient(VW / 2, VH * 0.55, 40, VW / 2, VH * 0.55, 420);
        fg.addColorStop(0, 'rgba(255,209,102,0.8)');
        fg.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
    }

    function draw() {
      ctx.save();
      if (shakeAmt > 0.1) {
        ctx.translate(rand(-shakeAmt, shakeAmt) * 0.6, rand(-shakeAmt, shakeAmt) * 0.6);
      }
      drawKitchen(renderT);
      if (phase !== 'title') {
        drawOrderPanel(renderT);
        drawAssembly(renderT);
        drawIngredientGrid(renderT);
        drawServeBar(renderT);
        drawHud(renderT);
        drawFx();
        drawBanners(renderT);
      }
      if (flash > 0.01) {
        ctx.fillStyle = 'rgba(255,235,210,' + (flash * 0.22).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      ctx.restore();
    }

    /* ---------------- 2-20. 입력 ---------------- */
    function toV(e) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / Math.max(1, r.width) * VW,
        y: (e.clientY - r.top) / Math.max(1, r.height) * VH
      };
    }

    function hitRect(p, r) {
      return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }

    function onDown(e) {
      if (paused || destroyed || phase !== 'play') { return; }
      if (e.preventDefault) { e.preventDefault(); }
      SFX.unlock();
      var p = toV(e);

      for (var i = 0; i < ING.length; i++) {
        if (hitRect(p, ingRect(i))) { tapIngredient(i); return; }
      }
      if (hitRect(p, SERVE_RECT)) {
        if (fever.on) { serve(true); } else { serve(false); }
        return;
      }
      if (hitRect(p, TRASH_RECT)) { trash(); return; }
    }

    function onKey(e) {
      if (destroyed) { return; }
      var k = e.key;
      if (k === 'Escape') { return; }
      if (phase !== 'play') { return; }
      if (k >= '1' && k <= '7') {
        tapIngredient(parseInt(k, 10) - 1);
        e.preventDefault();
        return;
      }
      if (k === ' ' || k === 'Enter') {
        if (fever.on) { serve(true); } else { serve(false); }
        e.preventDefault();
        return;
      }
      if (k === 'Backspace' || k === 'Delete' || k === 'b' || k === 'B') {
        trash();
        e.preventDefault();
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over) { setPaused(true); }
    }

    /* ---------------- 2-21. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) {
        psScoreV.textContent = fmt(score);
        psServedV.textContent = String(served);
      }
    }

    var rafId = 0;
    var lastTs = 0;

    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dprCap = (Number(A.multiPlayers) || 1) >= 3 ? 1.15 : 1.5;
      var dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      if (cssW < 300) { dpr = Math.min(dpr, 1.3); }
      if (cssW > 640) { dpr = Math.min(dpr, 1.25); }
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }

    var loop = function (ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;
      renderT += rdt;
      fpsFrames++;
      fpsAcc += rdt;
      if (fpsAcc >= 0.5) { fpsAvg = fpsFrames / fpsAcc; fpsFrames = 0; fpsAcc = 0; }

      if (paused) { draw(); return; }
      update(rdt);
      draw();
    };

    function update(dt) {
      var i;
      for (i = timers.length - 1; i >= 0; i--) {
        timers[i].t -= dt;
        if (timers[i].t <= 0) {
          var fn = timers[i].fn;
          timers.splice(i, 1);
          try { fn(); } catch (e) { /* 무시 */ }
        }
      }
      if (banner.t > 0) { banner.t -= dt; }
      if (note.t > 0) { note.t -= dt; }
      if (shakeAmt > 0) { shakeAmt = Math.max(0, shakeAmt - dt * 26); }
      if (flash > 0) { flash = Math.max(0, flash - dt * 2.4); }
      if (fever.flash > 0) { fever.flash = Math.max(0, fever.flash - dt * 2); }
      if (customer.shake > 0) { customer.shake = Math.max(0, customer.shake - dt * 2); }
      updateFx(dt);
      if (phase !== 'play' || over) { return; }

      elapsed += dt;
      timeLeft = Math.max(0, timeLeft - dt);
      if (fever.on) {
        fever.time -= dt;
        if (fever.time <= 0) {
          fever.on = false;
          fever.time = 0;
          banner.text = 'FEVER 종료';
          banner.sub = '다시 퍼펙트 5연속!';
          banner.color = C.cyan;
          banner.t = 1.2; banner.dur = 1.2;
        }
      }
      /* 손님 인내심 */
      orderPatience -= dt;
      if (orderPatience <= 0) {
        orderPatience = 0;
        hearts--;
        combo = 0;
        perfectStreak = 0;
        customer.mood = 2;
        customer.shake = 0.6;
        SFX.warn();
        shakeAmt = Math.max(shakeAmt, 5);
        flash = Math.max(flash, 0.25);
        banner.text = '손님 이탈!';
        banner.sub = '하트 -1';
        banner.color = C.red;
        banner.t = 1.3; banner.dur = 1.3;
        for (var q = 0; q < 12; q++) {
          parts.push({
            x: 60 + rand(-18, 18), y: ORDER_Y + 56 + rand(-16, 16),
            vx: rand(-140, 140), vy: rand(-160, -20),
            life: 0, ttl: rand(0.35, 0.8), size: rand(1.6, 3.4), color: C.red, grav: 300, drag: 0.9
          });
        }
        if (hearts <= 0) {
          hearts = 0;
          gameOver('hearts');
          return;
        }
        makeOrder();
      }
      /* 시간 경고음 */
      if (timeLeft <= 10 && timeLeft > 0) {
        var s = Math.floor(timeLeft);
        if (s !== lastTickSec) { lastTickSec = s; SFX.tick(); }
      }
      if (timeLeft <= 0) {
        timeLeft = 0;
        gameOver('time');
      }
    }

    var lastTickSec = -1;

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      try { SFX.dispose(); } catch (e) { }
      try { if (styleEl && styleEl.parentNode) { styleEl.parentNode.removeChild(styleEl); } } catch (e) { }
      try { if (host && host.parentNode) { host.parentNode.removeChild(host); } } catch (e) { }
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      timers.length = 0; parts.length = 0; rings.length = 0; pops.length = 0; flyers.length = 0;
    }

    /* ---------------- 2-22. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); startRun(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }
    if (typeof A.best === 'number') { bestScore = A.best; }

    order = [0, 1, 2, 6];
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 2-23. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, score: Math.floor(score), best: Math.floor(bestScore),
          time: Math.round(timeLeft * 10) / 10, hearts: hearts, combo: combo, bestCombo: bestCombo,
          perfects: perfects, perfectStreak: perfectStreak, level: level, served: served,
          fever: fever.on, feverTime: Math.round(fever.time * 10) / 10,
          order: order.join(''), stack: stack.join(''), dirty: dirty,
          patience: Math.round(orderPatience * 10) / 10, patienceMax: Math.round(orderPatienceMax * 10) / 10,
          done: stackDone(), paused: paused, over: over, fps: Math.round(fpsAvg * 10) / 10
        };
      },
      __qaStart: function () { startRun(); },
      __qaTap: function (i) { tapIngredient(i); },
      __qaServe: function () { serve(false); },
      __qaGolden: function () { serve(true); },
      __qaFever: function () { perfectStreak = PERFECT_STREAK - 1; startFever(); },
      __qaFill: function () {
        stack = [];
        dirty = false;
        for (var i = 0; i < order.length; i++) { stack.push(order[i]); }
        return stackDone();
      },
      __qaComplete: function () { this.__qaFill(); serve(false); },
      __qaError: function () {
        var wrong = 1;
        while (wrong < 7 && wrong === order[Math.min(stack.length, order.length - 1)]) { wrong++; }
        tapIngredient(wrong);
      },
      __qaTrash: function () { trash(); },
      __qaPatience: function () { orderPatience = 0.05; },
      __qaSetTime: function (v) { timeLeft = Math.max(0, Number(v) || 0); },
      __qaSetHearts: function (v) { hearts = Math.max(0, Math.min(MAX_HEARTS, Number(v) || 0)); },
      __qaOrder: function (n, mid) {
        if (n == null) { n = 6; }
        var arr = [0];
        if (mid && mid.length) {
          for (var i = 0; i < mid.length; i++) { arr.push(mid[i]); }
        } else {
          for (var k = 0; k < n - 2; k++) { arr.push(randi(1, 5)); }
        }
        arr.push(6);
        order = arr;
        stack = [];
        dirty = false;
        orderMistakes = 0;
        orderPatienceMax = patienceMax();
        orderPatience = orderPatienceMax;
        return order.join('');
      },
      __qaOver: function () { gameOver('time'); },
      __qaAddScore: function (n) { score += Math.max(0, Number(n) || 0); reportScore(); },
      __qaSetLevel: function (n) { level = Math.max(1, Number(n) || 1); orderPatienceMax = patienceMax(); orderPatience = orderPatienceMax; }
    };

    return inst;
  }

  /* ==========================================================================
   * 3. 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-burger',
    title: '네온 버거 러시: 사이버 키친',
    name: '네온 버거 러시: 사이버 키친',
    icon: '\uD83C\uDF54',
    genre: '스피드',
    isNew: true,
    create: create,
    desc: '손님 주문표(아래번 → 패티 → 치즈 → 양상추 → 토마토 → 소스 → 윗번)를 보고 하단 7종 재료 대형 버튼을 순서대로 탭해 버거를 완성·서빙하는 하이퍼 키친 러시! 1~7 키와 Space 서빙도 지원하고, 실수하면 하트 -1·콤보 리셋 후 버리기로 비워야 합니다. 5연속 퍼펙트 서빙이면 CHEF RUSH FEVER 6초 — 점수 x2 + 황금 버거 1탭 완성 + 네온 불꽃! 제한시간 90초(서빙마다 +2.5초)와 하트 3개로 버티는 스피드 챌린지.',
    accents: ['#ffd166', '#ff56d1'],
    keywords: '버거 버거가게 키친 쿠킹 요리 햄버거 스피드 러시 주문 재료 셰프 피버 콤보 퍼펙트 4인 동시대전 릴레이 burger kitchen cooking chef rush',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#16081f');
      bg.addColorStop(1, '#06030c');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      var rg = c2.createRadialGradient(w * 0.5, h * 0.55, 4, w * 0.5, h * 0.55, w * 0.8);
      rg.addColorStop(0, 'rgba(255,209,102,0.16)');
      rg.addColorStop(1, 'rgba(255,209,102,0)');
      c2.fillStyle = rg;
      c2.fillRect(0, 0, w, h);

      /* 접시 */
      c2.fillStyle = 'rgba(255,255,255,0.1)';
      c2.beginPath();
      c2.ellipse(w / 2, h * 0.76, w * 0.36, h * 0.045, 0, 0, Math.PI * 2);
      c2.fill();
      c2.strokeStyle = 'rgba(62,231,255,0.4)';
      c2.lineWidth = 1.4;
      c2.stroke();

      /* 버거 5단 */
      var layers = [0, 1, 2, 3, 4, 6];
      var bw = w * 0.44;
      var lh = h * 0.062;
      var by = h * 0.75;
      var cols = ['#f7c98d', '#8d4a25', '#ffd166', '#5affc8', '#ff5468', '#e8a866'];
      for (var i = 0; i < layers.length; i++) {
        var y = by - (i + 1) * (lh * 0.86);
        var ww = bw * (i === 2 || i === 3 ? 1.1 : 1);
        c2.fillStyle = cols[i];
        c2.globalAlpha = 0.95;
        rr(c2, w / 2 - ww / 2, y, ww, lh, lh * 0.4);
        c2.fill();
      }
      c2.globalAlpha = 1;

      /* 김 */
      c2.save();
      c2.globalCompositeOperation = 'lighter';
      for (var s = 0; s < 6; s++) {
        var sy = h * 0.48 - ((t * 26 + s * 37) % (h * 0.3));
        c2.globalAlpha = 0.12 * (1 - (h * 0.48 - sy) / (h * 0.3));
        c2.fillStyle = '#ffd9f0';
        c2.beginPath();
        c2.arc(w * (0.36 + (s % 3) * 0.14), sy, w * 0.045, 0, Math.PI * 2);
        c2.fill();
      }
      c2.restore();

      /* 주문 칩 */
      for (var k = 0; k < 3; k++) {
        c2.fillStyle = 'rgba(255,255,255,0.1)';
        rr(c2, w * 0.08, h * 0.1 + k * h * 0.075, w * 0.32, h * 0.05, 4);
        c2.fill();
        c2.fillStyle = cols[(k * 2 + 1) % cols.length];
        c2.globalAlpha = 0.9;
        rr(c2, w * 0.09, h * 0.108 + k * h * 0.075, w * 0.045, h * 0.034, 3);
        c2.fill();
        c2.globalAlpha = 1;
      }
      /* 타이머 링 */
      c2.strokeStyle = 'rgba(255,209,102,0.7)';
      c2.lineWidth = 2;
      c2.beginPath();
      c2.arc(w * 0.84, h * 0.16, w * 0.07, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (0.35 + 0.3 * Math.sin(t)));
      c2.stroke();
    }
  });
})();
