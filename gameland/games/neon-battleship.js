/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON BATTLESHIP — CYBER FLEET CLASH  (id: neon-battleship)
 * ----------------------------------------------------------------------------
 *  v6.3 신작 1호 (105번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr 캡 · 레터박스 · 60fps
 *
 *  규칙
 *    · 8x8 네온 레이더 격자에 5척 함대(항공모함 4 · 전함 3 · 순양함 3 ·
 *      구축함 2 · 초계정 2)를 배치하고, 스마트 헌터-타겟 AI 함대와 포격전.
 *    · 랜덤 배치로 1초 만에 출격 · 탭 회전/직접 배치 지원.
 *    · 명중하면 연속 사격(한 번 더), 3연속 명중 → SONAR LOCK FEVER
 *        = 다음 포격이 3x1 광역 빔 + 점수 x2 (10초)
 *    · 레이더 스캔(3x3 탐지)은 스테이지마다 1회 충전(최대 3)
 *    · 내 함대가 전멸하면 종료, 적 함대 5척을 모두 격침하면 다음 해역.
 *
 *  조작
 *    · 모바일/마우스 : 격자 탭 = 포격 · 배치 · 스캔
 *    · 키보드 : 방향키 커서 · Space/Enter 포격 · S 스캔 · R 회전(배치)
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

  var HUD_H = 96;

  /* 적 레이더 (큰 보드) */
  var N = 8;
  var CE = 46;
  var GXE = 56;
  var GYE = 132;

  /* 내 함대 (작은 보드) */
  var CM = 26;
  var GXM = 24;
  var GYM = 586;

  var MAX_SCANS = 3;
  var FEVER_HITS = 3;
  var FEVER_TIME = 10;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#02070f', bg1: '#041525', bg2: '#020912',
    cyan: '#3ee7ff', cyan2: '#8ff6ff', teal: '#5affc8',
    gold: '#ffd166', pink: '#ff56d1', violet: '#c9a7ff',
    red: '#ff4d5e', orange: '#ff9a3c', ink: '#eaf8ff', dim: '#7d95b3'
  };

  var SHIPS = [
    { key: 'carrier', name: '항공모함', len: 4, color: '#ffd166' },
    { key: 'battleship', name: '전함', len: 3, color: '#3ee7ff' },
    { key: 'cruiser', name: '순양함', len: 3, color: '#5affc8' },
    { key: 'destroyer', name: '구축함', len: 2, color: '#c9a7ff' },
    { key: 'patrol', name: '초계정', len: 2, color: '#ff56d1' }
  ];

  var SEAS = [
    '네온 해협', '크로노 만', '자색 산호초', '심연 회랑',
    '무광 해구', '제로 항로', '홀로그램 해분', '플라즈마 빙해'
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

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

  function idx(r, c) { return r * N + c; }
  function inBoard(r, c) { return r >= 0 && r < N && c >= 0 && c < N; }

  function eX(c) { return GXE + c * CE; }
  function eY(r) { return GYE + r * CE; }
  function eCx(c) { return GXE + c * CE + CE / 2; }
  function eCy(r) { return GYE + r * CE + CE / 2; }
  function mX(c) { return GXM + c * CM; }
  function mY(r) { return GYM + r * CM; }
  function mCx(c) { return GXM + c * CM + CM / 2; }
  function mCy(r) { return GYM + r * CM + CM / 2; }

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
      var peak = o.gain == null ? 0.07 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.01);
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
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.12), t0);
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
      ping: function () {
        tone({ freq: 1180, to: 640, dur: 0.34, type: 'sine', gain: 0.075 });
        tone({ freq: 2360, to: 1280, dur: 0.22, type: 'sine', gain: 0.026, delay: 0.04 });
      },
      cannon: function () {
        noise(0.2, 0.13, 900, 0, 'lowpass', 0.8);
        tone({ freq: 220, to: 74, dur: 0.2, type: 'sawtooth', gain: 0.09 });
      },
      splash: function () {
        noise(0.3, 0.12, 1500, 0, 'highpass', 1.1);
        tone({ freq: 300, to: 150, dur: 0.16, type: 'sine', gain: 0.05 });
      },
      hit: function () {
        noise(0.26, 0.2, 1200, 0, 'lowpass', 0.9);
        tone({ freq: 420, to: 90, dur: 0.24, type: 'square', gain: 0.1 });
      },
      sink: function () {
        noise(0.62, 0.24, 520, 0, 'lowpass', 0.6);
        tone({ freq: 150, to: 36, dur: 0.62, type: 'sine', gain: 0.15 });
        tone({ freq: 96, to: 30, dur: 0.8, type: 'triangle', gain: 0.1, delay: 0.12 });
      },
      beam: function () {
        tone({ freq: 900, to: 2100, dur: 0.26, type: 'sawtooth', gain: 0.075 });
        noise(0.42, 0.14, 2600, 0, 'highpass', 1.4);
      },
      scan: function () {
        [880, 1180, 1560].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'sine', gain: 0.055, delay: i * 0.06 });
        });
      },
      fever: function () {
        [392, 523, 659, 880, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.18, type: 'square', gain: 0.05, delay: i * 0.045 });
        });
        noise(0.5, 0.1, 3200, 0, 'highpass', 1.2);
      },
      place: function () {
        tone({ freq: 520, dur: 0.07, type: 'triangle', gain: 0.06 });
        tone({ freq: 780, dur: 0.09, type: 'triangle', gain: 0.05, delay: 0.05 });
      },
      invalid: function () {
        tone({ freq: 190, to: 120, dur: 0.14, type: 'sawtooth', gain: 0.07 });
      },
      ui: function () { tone({ freq: 720, dur: 0.05, type: 'triangle', gain: 0.045 }); },
      stage: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.065, delay: i * 0.08 });
        });
        noise(0.4, 0.07, 3600, 0, 'highpass', 1);
      },
      lose: function () {
        [392, 311, 262, 196, 147].forEach(function (f, i) {
          tone({ freq: f, dur: 0.28, type: 'sawtooth', gain: 0.08, delay: i * 0.12 });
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
      '.bs-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#02070f;font-family:', FONT, ';}',
      '.bs-host [hidden]{display:none !important;}',
      '.bs-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.bs-veil{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(62,231,255,0.15),rgba(2,7,15,0.93) 55%,rgba(2,7,15,0.985));}',
      '.bs-card{width:min(436px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eaf8ff;',
      'background:linear-gradient(165deg,rgba(8,22,40,0.97),rgba(3,8,18,0.99));',
      'border:1.5px solid rgba(62,231,255,0.42);box-shadow:0 0 38px rgba(62,231,255,0.16),0 0 76px rgba(255,209,102,0.1);}',
      '.bs-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(62,231,255,0.8));}',
      '.bs-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.bs-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9d7ff;opacity:0.9;}',
      '.bs-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f5;}',
      '.bs-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b0c4d8;}',
      '.bs-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.bs-rules b{color:#ffd166;font-weight:700;flex:0 0 66px;}',
      '.bs-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#03121a;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#5affc8 55%,#ffd166);box-shadow:0 6px 24px rgba(62,231,255,0.28);}',
      '.bs-btn:active{transform:scale(0.965);}',
      '.bs-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(62,231,255,0.36);',
      'background:rgba(62,231,255,0.08);color:#d9f6ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.bs-btn2:active{transform:scale(0.97);}',
      '.bs-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8398b0;}',
      '.bs-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.bs-stat{padding:9px 6px;border-radius:12px;background:rgba(62,231,255,0.08);border:1px solid rgba(62,231,255,0.22);}',
      '.bs-stat span{display:block;font-size:9.5px;letter-spacing:1.2px;color:#a8bde0;}',
      '.bs-stat strong{display:block;margin-top:2px;font-size:17px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.bs-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#ffd9dd;}',
      '.bs-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.bs-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(62,231,255,0.46);}',
      '.bs-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.bs-veil{padding:6px;}',
      '.bs-card{padding:10px 13px 8px;border-radius:16px;}',
      '.bs-ico{font-size:25px;}',
      '.bs-title{font-size:18px;}',
      '.bs-sub{font-size:8px;letter-spacing:1.4px;}',
      '.bs-desc{display:none;}',
      '.bs-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.bs-rules li{margin-bottom:0;}',
      '.bs-rules b{flex:0 0 50px;}',
      '.bs-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.bs-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.bs-note{display:none;}',
      '.bs-stats{gap:5px;margin-top:8px;}',
      '.bs-stat{padding:5px 4px;}',
      '.bs-stat span{font-size:8.5px;}',
      '.bs-stat strong{font-size:14px;}',
      '.bs-over-title{font-size:17px;}',
      '.bs-scoreline{margin-top:4px;font-size:19px;}',
      '.bs-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-bs-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'bs-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'bs-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 2-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'bs-veil');
    var startCard = el('div', 'bs-card');
    startCard.appendChild(el('div', 'bs-ico', '\u2693'));
    startCard.appendChild(el('div', 'bs-title', '네온 배틀쉽'));
    startCard.appendChild(el('div', 'bs-sub', 'CYBER FLEET CLASH · 8x8 RADAR WAR'));
    startCard.appendChild(el('div', 'bs-desc',
      '네온 레이더 격자에 5척 함대를 배치하고 적 함대를 먼저 전멸시키세요. ' +
      '명중하면 한 번 더, 3연속 명중이면 광역 소나 빔이 열립니다.'));
    var rules = el('ul', 'bs-rules');
    [
      ['배치', '랜덤 배치 → 출격 (탭 회전)'],
      ['포격', '격자 탭 · 방향키+Space'],
      ['연속', '명중 시 한 번 더'],
      ['FEVER', '3연속 명중 → 3x1 빔'],
      ['스캔', '3x3 탐지 · 스테이지마다']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'bs-btn', '\u2693 출격 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'bs-note', 'S 레이더 스캔 / R 함대 회전 / Esc 일시정지'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 2-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'bs-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'bs-card');
    pauseCard.appendChild(el('div', 'bs-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'bs-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'bs-desc', '레이더가 잠시 멈췄습니다.'));
    var pauseStats = el('div', 'bs-stats');
    var psStage = el('div', 'bs-stat');
    psStage.appendChild(el('span', '', 'STAGE'));
    var psStageV = el('strong', '', '1');
    psStage.appendChild(psStageV);
    var psScore = el('div', 'bs-stat');
    psScore.appendChild(el('span', '', 'SCORE'));
    var psScoreV = el('strong', '', '0');
    psScore.appendChild(psScoreV);
    pauseStats.appendChild(psStage);
    pauseStats.appendChild(psScore);
    pauseCard.appendChild(pauseStats);
    var resumeBtn = el('button', 'bs-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'bs-btn2', '\u21BB 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'bs-btn2', '\u2190 허브로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 2-4. 해역 제압 카드 ---------------- */
    var stageVeil = el('div', 'bs-veil');
    stageVeil.hidden = true;
    var stageCard = el('div', 'bs-card');
    stageCard.appendChild(el('div', 'bs-ico', '\uD83C\uDF0A'));
    stageCard.appendChild(el('div', 'bs-title', '해역 제압'));
    var stageSeaLine = el('div', 'bs-sub', 'AREA CLEARED');
    stageCard.appendChild(stageSeaLine);
    var stageStats = el('div', 'bs-stats');
    var stBonus = el('div', 'bs-stat'); stBonus.appendChild(el('span', '', '해역 보너스'));
    var stBonusV = el('strong', '', '+0'); stBonus.appendChild(stBonusV);
    var stLife = el('div', 'bs-stat'); stLife.appendChild(el('span', '', '잔존 함대'));
    var stLifeV = el('strong', '', '5/5'); stLife.appendChild(stLifeV);
    stageStats.appendChild(stBonus);
    stageStats.appendChild(stLife);
    stageCard.appendChild(stageStats);
    var stageNextBtn = el('button', 'bs-btn', '\u25B6 다음 해역');
    stageNextBtn.type = 'button';
    stageCard.appendChild(stageNextBtn);
    stageCard.appendChild(el('div', 'bs-note', '3.5초 뒤 자동으로 다음 해역이 열립니다.'));
    stageVeil.appendChild(stageCard);
    host.appendChild(stageVeil);

    /* ---------------- 2-5. 결과 카드 ---------------- */
    var overVeil = el('div', 'bs-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'bs-card gm-result-card');
    overCard.appendChild(el('div', 'bs-ico', '\uD83D\uDCA5'));
    var overTitle = el('div', 'bs-over-title', '함대 전멸');
    overCard.appendChild(overTitle);
    var overScoreLine = el('div', 'bs-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'bs-stats');
    var ovStage = el('div', 'bs-stat'); ovStage.appendChild(el('span', '', 'STAGE'));
    var ovStageV = el('strong', '', '1'); ovStage.appendChild(ovStageV);
    var ovSunk = el('div', 'bs-stat'); ovSunk.appendChild(el('span', '', '격침'));
    var ovSunkV = el('strong', '', '0'); ovSunk.appendChild(ovSunkV);
    var ovAcc = el('div', 'bs-stat'); ovAcc.appendChild(el('span', '', '명중률'));
    var ovAccV = el('strong', '', '0%'); ovAcc.appendChild(ovAccV);
    var ovBest = el('div', 'bs-stat'); ovBest.appendChild(el('span', '', 'BEST'));
    var ovBestV = el('strong', '', '0'); ovBest.appendChild(ovBestV);
    overStats.appendChild(ovStage);
    overStats.appendChild(ovSunk);
    overStats.appendChild(ovAcc);
    overStats.appendChild(ovBest);
    overCard.appendChild(overStats);
    var overNote = el('div', 'bs-note', '');
    overCard.appendChild(overNote);
    var overRetry = el('button', 'bs-btn', '\u21BB 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'bs-btn2', '\u2190 허브로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 2-6. 상태 ---------------- */
    var phase = 'title';          /* title | place | play | over */
    var stage = 1;
    var score = 0;
    var bestScore = 0;
    var started = false;
    var paused = false;
    var over = false;
    var destroyed = false;

    var myFleet = [];
    var myGrid = [];              /* 64 : { ship, i } | null */
    var enemyFleet = [];
    var enemyGrid = [];
    var shots = [];               /* 적 해역 : 0 미포격 1 빗나감 2 명중 3 격침 */
    var intel = [];               /* 0 없음 1 빈칸 2 함정 */
    var myShots = [];             /* 내 해역 : 0 1 2 */

    var aiKnow = [];              /* 0 미탐 1 빗나감 2 명중 3 격침 */
    var aiQueue = [];

    var turn = 'player';          /* player | enemy | busy */
    var comboHits = 0;
    var fever = { armed: false, time: 0, orient: 'h', flash: 0 };
    var scans = 1;
    var scanMode = false;

    var selected = -1;            /* 배치 중 선택한 함선 index */
    var placeDir = 'h';
    var hover = { r: -1, c: -1, on: false, board: '' };
    var cursor = { r: 0, c: 0, on: false };

    var totalShotsFired = 0;
    var totalHits = 0;
    var totalSunk = 0;
    var mySunkTotal = 0;
    var stageShipsLost = 0;

    var shake = 0, flash = 0;
    var banner = { text: '', sub: '', t: 0, dur: 0, color: '#3ee7ff' };
    var note = { text: '', t: 0 };

    var timers = [];
    var parts = [];
    var rings = [];
    var pops = [];
    var shells = [];
    var beams = [];
    var ripple = 0;
    var timeAcc = 0;
    var fpsFrames = 0, fpsAcc = 0, fpsAvg = 60;
    var renderT = 0;

    function schedule(delay, fn) { timers.push({ t: delay, fn: fn }); }
    function clearTimers() { timers.length = 0; }

    /* ---------------- 2-7. 함대 배치 ---------------- */
    function emptyGrid() {
      var g = [];
      for (var i = 0; i < N * N; i++) { g.push(null); }
      return g;
    }

    function makeFleet(defs) {
      return defs.map(function (d, k) {
        return {
          key: d.key, name: d.name, len: d.len, color: d.color,
          index: k, r: 0, c: 0, dir: 'h', placed: false,
          hits: [], sunk: false, sunkT: 0
        };
      });
    }

    function cellsOf(ship) {
      var out = [];
      for (var k = 0; k < ship.len; k++) {
        var r = ship.dir === 'v' ? ship.r + k : ship.r;
        var c = ship.dir === 'h' ? ship.c + k : ship.c;
        out.push({ r: r, c: c });
      }
      return out;
    }

    function canPlace(ship, r, c, dir, grid) {
      for (var k = 0; k < ship.len; k++) {
        var rr2 = dir === 'v' ? r + k : r;
        var cc2 = dir === 'h' ? c + k : c;
        if (!inBoard(rr2, cc2)) { return false; }
        if (grid[idx(rr2, cc2)]) { return false; }
      }
      return true;
    }

    function putShip(ship, r, c, dir, grid) {
      ship.r = r; ship.c = c; ship.dir = dir; ship.placed = true;
      ship.hits = [];
      for (var k = 0; k < ship.len; k++) { ship.hits.push(0); }
      var cells = cellsOf(ship);
      for (var i = 0; i < cells.length; i++) {
        grid[idx(cells[i].r, cells[i].c)] = { ship: ship, i: i };
      }
    }

    function removeShip(ship, grid) {
      if (!ship.placed) { return; }
      var cells = cellsOf(ship);
      for (var i = 0; i < cells.length; i++) {
        var k = idx(cells[i].r, cells[i].c);
        if (grid[k] && grid[k].ship === ship) { grid[k] = null; }
      }
      ship.placed = false;
    }

    function randomPlace(grid, defs) {
      grid = grid || emptyGrid();
      var fleet = makeFleet(defs);
      for (var i = 0; i < fleet.length; i++) {
        var ship = fleet[i];
        var ok = false;
        for (var tries = 0; tries < 400 && !ok; tries++) {
          var dir = Math.random() < 0.5 ? 'h' : 'v';
          var r = randi(0, N - (dir === 'v' ? ship.len - 1 : 1));
          var c = randi(0, N - (dir === 'h' ? ship.len - 1 : 1));
          if (canPlace(ship, r, c, dir, grid)) {
            putShip(ship, r, c, dir, grid);
            ok = true;
          }
        }
        if (!ok) {
          /* 아주 드문 실패 — 첫 유효 자리로 */
          for (var r2 = 0; r2 < N && !ok; r2++) {
            for (var c2 = 0; c2 < N && !ok; c2++) {
              if (canPlace(ship, r2, c2, 'h', grid)) { putShip(ship, r2, c2, 'h', grid); ok = true; }
              else if (canPlace(ship, r2, c2, 'v', grid)) { putShip(ship, r2, c2, 'v', grid); ok = true; }
            }
          }
        }
      }
      return { fleet: fleet, grid: grid };
    }

    function allPlaced() {
      for (var i = 0; i < myFleet.length; i++) { if (!myFleet[i].placed) { return false; } }
      return true;
    }

    function myShipsAlive() {
      var n = 0;
      for (var i = 0; i < myFleet.length; i++) { if (!myFleet[i].sunk) { n++; } }
      return n;
    }
    function enemyShipsAlive() {
      var n = 0;
      for (var i = 0; i < enemyFleet.length; i++) { if (!enemyFleet[i].sunk) { n++; } }
      return n;
    }

    /* ---------------- 2-8. 라운드 · 스테이지 ---------------- */
    function resetForPlace(autoRandom) {
      myFleet = makeFleet(SHIPS);
      myGrid = emptyGrid();
      selected = -1;
      placeDir = 'h';
      if (autoRandom !== false) {
        var res = randomPlace(myGrid, SHIPS);
        myFleet = res.fleet;
      }
      phase = 'place';
      startVeil.hidden = true;
      overVeil.hidden = true;
      stageVeil.hidden = true;
      pauseVeil.hidden = true;
      over = false;
      paused = false;
      turn = 'player';
    }

    function beginStage(n) {
      stage = n;
      enemyFleet = makeFleet(SHIPS);
      enemyGrid = emptyGrid();
      aiKnow = [];
      for (var i = 0; i < N * N; i++) { aiKnow.push(0); }
      aiQueue = [];
      var res = randomPlace(enemyGrid, SHIPS);
      enemyFleet = res.fleet;
      enemyGrid = res.grid;

      /* 내 함대는 스테이지마다 정비(전 함대 복귀) */
      myFleet = makeFleet(SHIPS);
      myGrid = emptyGrid();
      var mine = randomPlace(myGrid, SHIPS);
      myFleet = mine.fleet;
      myGrid = mine.grid;
      myShots = [];
      for (var k = 0; k < N * N; k++) { myShots.push(0); }

      shots = [];
      intel = [];
      for (var j = 0; j < N * N; j++) { shots.push(0); intel.push(0); }

      scans = clamp(scans + 1, 0, MAX_SCANS);
      comboHits = 0;
      fever.armed = false;
      fever.time = 0;
      fever.flash = 0;
      scanMode = false;
      stageShipsLost = 0;
      turn = 'player';
      phase = 'play';
      hover.r = -1; hover.c = -1;
      cursor.r = 3; cursor.c = 3;
    }

    function startRun() {
      score = 0;
      stage = 1;
      scans = 1;
      totalShotsFired = 0;
      totalHits = 0;
      totalSunk = 0;
      mySunkTotal = 0;
      stageShipsLost = 0;
      parts.length = 0; rings.length = 0; pops.length = 0; shells.length = 0; beams.length = 0;
      clearTimers();
      resetForPlace(true);
      paused = false;
      started = true;
      paused = false;
      banner.text = ''; banner.t = 0;
      if (typeof A.addPlay === 'function') { try { A.addPlay(); } catch (e) { } }
      reportScore(true);
    }

    function sortie() {
      if (!allPlaced()) {
        note.text = '모든 함대를 배치하세요';
        note.t = 1.8;
        SFX.invalid();
        return;
      }
      SFX.place();
      beginStage(1);
      banner.text = '해역 진입';
      banner.sub = 'STAGE 1 · ' + SEAS[0];
      banner.color = C.cyan;
      banner.t = 1.6; banner.dur = 1.6;
      flash = 0.35;
    }

    function reportScore(force) {
      var sc = Math.floor(score);
      if (typeof A.setBest === 'function') {
        try { A.setBest(sc); } catch (e) { }
      }
      if (force !== true && sc > bestScore) { bestScore = sc; }
      if (sc > bestScore) { bestScore = sc; }
    }

    /* ---------------- 2-9. 점수 · 피버 ---------------- */
    function addScore(n, x, y, label) {
      var mult = fever.time > 0 ? 2 : 1;
      var gain = Math.round(n * mult);
      score += gain;
      if (x !== undefined) {
        addPop(x, y, '+' + fmt(gain) + (mult > 1 ? ' x2' : ''), mult > 1 ? C.gold : '#eaf8ff');
      }
      reportScore();
      return gain;
    }

    function armFever() {
      fever.armed = true;
      fever.time = FEVER_TIME;
      fever.flash = 1;
      fever.orient = 'h';
      comboHits = 0;
      banner.text = 'SONAR LOCK FEVER';
      banner.sub = '광역 소나 빔 · 점수 x2';
      banner.color = C.gold;
      banner.t = 1.9; banner.dur = 1.9;
      flash = 0.5;
      shake = Math.max(shake, 5);
      SFX.fever();
    }

    /* ---------------- 2-10. 포격 ---------------- */
    function shellTo(x1, y1, x0, y0, color, dur) {
      shells.push({
        x0: x0, y0: y0, x1: x1, y1: y1, t: 0, dur: dur || 0.4,
        color: color || C.gold, arc: 54 + Math.random() * 26
      });
    }

    function impact(x, y, big, color) {
      rings.push({ x: x, y: y, r0: 3, r1: big ? 46 : 30, t: 0, dur: big ? 0.55 : 0.4, color: color || C.orange, w: big ? 4 : 2.4 });
      for (var i = 0; i < (big ? 18 : 10); i++) {
        parts.push({
          x: x, y: y,
          vx: rand(-1, 1) * (big ? 210 : 150),
          vy: rand(-1, 1) * (big ? 210 : 150) - 30,
          life: 0, ttl: rand(0.32, 0.8),
          size: rand(1.6, big ? 4.2 : 3.1),
          color: color || C.orange, grav: 230, drag: 0.9
        });
      }
    }

    function playerFire(r, c) {
      if (phase !== 'play' || over || paused) { return; }
      if (turn !== 'player') { return; }
      if (!inBoard(r, c)) { return; }
      if (scanMode) { doScan(r, c); return; }
      if (fever.armed) { fireBeam(r, c); return; }
      if (shots[idx(r, c)] !== 0) {
        note.text = '이미 포격한 좌표입니다';
        note.t = 1.2;
        SFX.invalid();
        return;
      }
      turn = 'busy';
      SFX.cannon();
      var tx = eCx(c), ty = eCy(r);
      shellTo(tx, ty, VW / 2, GYE + 368 + 26, C.gold, 0.38);
      var rr2 = r, cc2 = c;
      schedule(0.38, function () { resolvePlayerShot(rr2, cc2, 1); });
    }

    function fireBeam(r, c) {
      if (phase !== 'play' || over) { return; }
      turn = 'busy';
      SFX.beam();
      var horiz = fever.orient === 'h';
      var cells = [];
      for (var k = -1; k <= 1; k++) {
        var rr2 = horiz ? r : r + k;
        var cc2 = horiz ? c + k : c;
        if (inBoard(rr2, cc2)) { cells.push({ r: rr2, c: cc2 }); }
      }
      var midX = eCx(c), midY = eCy(r);
      beams.push({ x: midX, y: midY, horiz: horiz, t: 0, dur: 0.42 });
      fever.armed = false;
      fever.flash = 1;
      shake = Math.max(shake, 4);
      schedule(0.12, function () {
        var hits = 0;
        for (var i = 0; i < cells.length; i++) {
          var g = resolvePlayerShot(cells[i].r, cells[i].c, 1.6, true);
          if (g > 0) { hits++; }
        }
        if (enemyShipsAlive() === 0) { return; }
        turn = 'player';
        if (hits > 0) {
          note.text = '광역 빔 ' + hits + '칸 명중! 연속 사격';
          note.t = 1.4;
        } else {
          comboHits = 0;
          note.text = '광역 빔 · 빗나감';
          note.t = 1.2;
          if (!over) { schedule(0.35, enemyTurn); }
        }
      });
    }

    function resolvePlayerShot(r, c, mult, silent) {
      var i = idx(r, c);
      if (shots[i] !== 0) {
        /* 이미 격침된 칸/포격된 칸은 빔에서 무시 */
        return 0;
      }
      totalShotsFired++;
      var cell = enemyGrid[i];
      var px = eCx(c), py = eCy(r);
      var gain = 0;
      if (cell) {
        totalHits++;
        shots[i] = 2;
        cell.ship.hits[cell.i] = 1;
        comboHits++;
        impact(px, py, cell.ship.len >= 3, C.orange);
        SFX.hit();
        shake = Math.max(shake, 4);
        gain += addScore(100 * mult, px, py - 8);
        flash = Math.max(flash, 0.14);

        var hullDone = true;
        for (var k = 0; k < cell.ship.len; k++) { if (!cell.ship.hits[k]) { hullDone = false; } }
        if (hullDone && !cell.ship.sunk) {
          cell.ship.sunk = true;
          totalSunk++;
          var b = 400 + cell.ship.len * 60;
          gain += addScore(b * mult, px, py - 26, '격침');
          SFX.sink();
          shake = Math.max(shake, 8);
          flash = Math.max(flash, 0.3);
          var sc = cellsOf(cell.ship);
          for (var q = 0; q < sc.length; q++) {
            shots[idx(sc[q].r, sc[q].c)] = 3;
            var bx = eCx(sc[q].c), by = eCy(sc[q].r);
            for (var bq = 0; bq < 5; bq++) {
              parts.push({
                x: bx + rand(-10, 10), y: by + rand(-10, 10),
                vx: rand(-24, 24), vy: rand(-90, -30),
                life: 0, ttl: rand(0.5, 1.1), size: rand(1.5, 3.4),
                color: '#bff8ff', grav: -30, drag: 0.96
              });
            }
          }
          note.text = cell.ship.name + ' 격침!';
          note.t = 1.6;
          banner.text = cell.ship.name + ' 격침';
          banner.sub = 'ENEMY ' + (5 - enemyShipsAlive()) + ' / 5';
          banner.color = C.teal;
          banner.t = 1.3; banner.dur = 1.3;
        }
        if (comboHits >= FEVER_HITS && !fever.armed) { armFever(); }

        if (enemyShipsAlive() === 0) {
          turn = 'busy';
          schedule(0.55, function () { stageClear(); });
          return gain;
        }
        if (!silent) {
          turn = 'player';
          note.text = '명중! 연속 사격';
          note.t = 0.9;
        }
      } else {
        shots[i] = 1;
        comboHits = 0;
        impact(px, py, false, '#5f8fb0');
        rings.push({ x: px, y: py, r0: 4, r1: 26, t: 0, dur: 0.55, color: hexA(C.cyan, 0.55), w: 1.6 });
        SFX.splash();
        if (!silent) {
          turn = 'enemy';
          schedule(0.5, enemyTurn);
        }
      }
      return gain;
    }

    /* ---------------- 2-11. 스캔 ---------------- */
    function toggleScan() {
      if (phase !== 'play' || turn !== 'player' || over) { return; }
      if (scans <= 0) {
        note.text = '스캔 충전 없음 · 다음 해역에서 +1';
        note.t = 1.6;
        SFX.invalid();
        return;
      }
      scanMode = !scanMode;
      if (scanMode) { note.text = '3x3 스캔 좌표를 탭하세요'; note.t = 1.6; }
      SFX.ui();
    }

    function doScan(r, c) {
      var found = 0;
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          var rr2 = r + dr, cc2 = c + dc;
          if (!inBoard(rr2, cc2)) { continue; }
          var i = idx(rr2, cc2);
          if (intel[i] === 0) {
            intel[i] = enemyGrid[i] ? 2 : 1;
          }
          if (enemyGrid[i]) { found++; }
        }
      }
      scans--;
      scanMode = false;
      SFX.scan();
      rings.push({ x: eCx(c), y: eCy(r), r0: 8, r1: 86, t: 0, dur: 0.85, color: C.cyan, w: 2.4 });
      rings.push({ x: eCx(c), y: eCy(r), r0: 2, r1: 62, t: 0, dur: 0.65, color: hexA(C.teal, 0.8), w: 1.4 });
      note.text = found > 0 ? ('스캔: 함정 반응 ' + found + '칸') : '스캔: 반응 없음';
      note.t = 1.7;
    }

    /* ---------------- 2-12. 적 AI (헌터-타겟) ---------------- */
    function aiCandidates() {
      var out = [], seen = {};
      function add(r2, c2) {
        if (!inBoard(r2, c2)) { return; }
        var k = idx(r2, c2);
        if (aiKnow[k] !== 0 || seen[k]) { return; }
        seen[k] = 1; out.push(k);
      }
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var i = idx(r, c);
          if (aiKnow[i] !== 2) { continue; }
          var hasH = (c > 0 && aiKnow[i - 1] === 2) || (c < N - 1 && aiKnow[i + 1] === 2);
          var hasV = (r > 0 && aiKnow[i - N] === 2) || (r < N - 1 && aiKnow[i + N] === 2);
          if (hasH) {
            var a = c, b = c;
            while (a > 0 && aiKnow[idx(r, a - 1)] === 2) { a--; }
            while (b < N - 1 && aiKnow[idx(r, b + 1)] === 2) { b++; }
            add(r, a - 1); add(r, b + 1);
          }
          if (hasV) {
            var a2 = r, b2 = r;
            while (a2 > 0 && aiKnow[idx(a2 - 1, c)] === 2) { a2--; }
            while (b2 < N - 1 && aiKnow[idx(b2 + 1, c)] === 2) { b2++; }
            add(a2 - 1, c); add(b2 + 1, c);
          }
          if (!hasH && !hasV) {
            add(r - 1, c); add(r + 1, c); add(r, c - 1); add(r, c + 1);
          }
        }
      }
      return out;
    }

    function aiPick() {
      var cands = aiCandidates();
      var smart = clamp(0.55 + stage * 0.09, 0.55, 0.97);
      if (cands.length && Math.random() < smart) {
        /* 가장 긴 축 우선 — 라인 후보 먼저 */
        return pick(cands);
      }
      var even = [], odd = [];
      for (var i = 0; i < N * N; i++) {
        if (aiKnow[i] !== 0) { continue; }
        var r = (i / N) | 0, c = i % N;
        if ((r + c) % 2 === 0) { even.push(i); } else { odd.push(i); }
      }
      var parity = clamp(0.5 + stage * 0.07, 0.5, 0.92);
      if (even.length && (Math.random() < parity || !odd.length)) { return pick(even); }
      if (odd.length) { return pick(odd); }
      if (even.length) { return pick(even); }
      return -1;
    }

    function enemyTurn() {
      if (phase !== 'play' || over || paused) { return; }
      if (turn === 'busy') { return; }
      turn = 'enemy';
      var salvo = stage >= 5 ? 2 : 1;
      fireEnemySalvo(salvo);
    }

    function fireEnemySalvo(left) {
      if (phase !== 'play' || over) { return; }
      if (left <= 0) {
        turn = 'player';
        scanMode = false;
        return;
      }
      var i = aiPick();
      if (i < 0) {
        turn = 'player';
        return;
      }
      var r = (i / N) | 0, c = i % N;
      SFX.cannon();
      var tx = mCx(c), ty = mCy(r);
      shellTo(tx, ty, GXM + 208 + 30, GYM - 24, C.red, 0.32);
      schedule(0.34, function () {
        if (phase !== 'play' || over) { return; }
        var cell = myGrid[idx(r, c)];
        var px = mCx(c), py = mCy(r);
        if (cell) {
          aiKnow[idx(r, c)] = 2;
          myShots[idx(r, c)] = 2;
          cell.ship.hits[cell.i] = 1;
          impact(px, py, cell.ship.len >= 3, C.red);
          SFX.hit();
          shake = Math.max(shake, 5);
          flash = Math.max(flash, 0.16);
          var done = true;
          for (var k = 0; k < cell.ship.len; k++) { if (!cell.ship.hits[k]) { done = false; } }
          if (done && !cell.ship.sunk) {
            cell.ship.sunk = true;
            mySunkTotal++;
            stageShipsLost++;
            SFX.sink();
            shake = Math.max(shake, 8);
            var cells = cellsOf(cell.ship);
            for (var q = 0; q < cells.length; q++) {
              aiKnow[idx(cells[q].r, cells[q].c)] = 3;
              myShots[idx(cells[q].r, cells[q].c)] = 2;
            }
            note.text = cell.ship.name + ' 피격 침몰';
            note.t = 1.6;
            banner.text = cell.ship.name + ' 침몰';
            banner.sub = '잔존 함대 ' + myShipsAlive() + ' / 5';
            banner.color = C.red;
            banner.t = 1.4; banner.dur = 1.4;
            if (myShipsAlive() === 0) {
              schedule(0.7, function () { gameOver(); });
              return;
            }
          }
        } else {
          aiKnow[idx(r, c)] = 1;
          myShots[idx(r, c)] = 1;
          impact(px, py, false, '#3a6b8e');
          SFX.splash();
        }
        schedule(0.42, function () { fireEnemySalvo(left - 1); });
      });
    }

    /* ---------------- 2-13. 해역 제압 · 종료 ---------------- */
    function stageClear() {
      if (phase !== 'play') { return; }
      SFX.stage();
      flash = 0.5;
      shake = Math.max(shake, 6);
      var alive = myShipsAlive();
      var bonus = 500 + alive * 150 + (stageShipsLost === 0 ? 300 : 0);
      score += bonus;
      reportScore();
      stBonusV.textContent = '+' + fmt(bonus);
      stLifeV.textContent = alive + ' / 5';
      stageSeaLine.textContent = 'STAGE ' + stage + ' · ' + SEAS[(stage - 1) % SEAS.length];
      for (var i = 0; i < 26; i++) {
        parts.push({
          x: rand(60, 420), y: rand(140, 500),
          vx: rand(-70, 70), vy: rand(-160, -40),
          life: 0, ttl: rand(0.6, 1.4), size: rand(1.6, 3.6),
          color: pick([C.cyan, C.gold, C.teal, C.pink]), grav: 60, drag: 0.94
        });
      }
      phase = 'stageclear';
      stageVeil.hidden = false;
      schedule(3.5, function () {
        if (phase === 'stageclear') { nextStage(); }
      });
    }

    function nextStage() {
      if (phase !== 'stageclear') { return; }
      stageVeil.hidden = true;
      beginStage(stage + 1);
      banner.text = 'STAGE ' + stage;
      banner.sub = SEAS[(stage - 1) % SEAS.length];
      banner.color = C.cyan;
      banner.t = 1.7; banner.dur = 1.7;
      flash = 0.3;
      SFX.ping();
    }

    function gameOver() {
      if (over) { return; }
      over = true;
      phase = 'over';
      clearTimers();
      var sc = Math.floor(score);
      if (sc > bestScore) { bestScore = sc; }
      reportScore(true);
      overScoreLine.textContent = fmt(sc) + '점';
      ovStageV.textContent = String(stage);
      ovSunkV.textContent = String(totalSunk);
      var acc = totalShotsFired > 0 ? Math.round(totalHits / totalShotsFired * 100) : 0;
      ovAccV.textContent = acc + '%';
      ovBestV.textContent = fmt(Math.max(sc, bestScore));
      overNote.textContent = totalSunk >= 25
        ? '적 함대를 25척 넘게 격침했습니다. 최고의 함대 지휘관!'
        : (stage >= 3 ? '해역 ' + stage + '까지 진격했습니다. 다음엔 더 멀리.' : '레이더 스캔을 아끼지 말고 광역 빔으로 함대를 끊어내세요.');
      overTitle.textContent = '함대 전멸';
      overTitle.classList.add('hot');
      overVeil.hidden = false;
      SFX.lose();
    }

    /* ---------------- 2-14. FX ---------------- */
    function addPop(x, y, text, color) {
      pops.push({ x: x, y: y, text: text, color: color || '#eaf8ff', t: 0, dur: 0.95 });
    }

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
      for (i = shells.length - 1; i >= 0; i--) {
        shells[i].t += dt;
        if (shells[i].t >= shells[i].dur) { shells.splice(i, 1); }
      }
      for (i = beams.length - 1; i >= 0; i--) {
        beams[i].t += dt;
        if (beams[i].t >= beams[i].dur) { beams.splice(i, 1); }
      }
    }

    function drawFx() {
      var i;
      for (i = 0; i < beams.length; i++) {
        var bm = beams[i];
        var k = 1 - bm.t / bm.dur;
        var len = 3 * CE + 18;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k;
        var bw = 16 * k + 4;
        var gx = bm.horiz ? bm.x - len / 2 : bm.x;
        var gy = bm.horiz ? bm.y : bm.y - len / 2;
        var gw = bm.horiz ? len : bw;
        var gh = bm.horiz ? bw : len;
        var lg = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
        lg.addColorStop(0, 'rgba(255,209,102,0.05)');
        lg.addColorStop(0.5, 'rgba(255,240,190,0.95)');
        lg.addColorStop(1, 'rgba(255,209,102,0.05)');
        ctx.fillStyle = lg;
        rr(ctx, gx, gy, gw, gh, bw / 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * k) + ')';
        ctx.fillRect(bm.horiz ? gx : bm.x - 1.2, bm.horiz ? bm.y - 1.2 : gy, bm.horiz ? gw : 2.4, bm.horiz ? 2.4 : gh);
        ctx.restore();
      }

      for (i = 0; i < shells.length; i++) {
        var s = shells[i];
        var t = clamp(s.t / s.dur, 0, 1);
        var x = lerp(s.x0, s.x1, t);
        var y = lerp(s.y0, s.y1, t) - Math.sin(t * Math.PI) * s.arc;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var g2 = ctx.createRadialGradient(x, y, 0, x, y, 9);
        g2.addColorStop(0, 'rgba(255,255,255,0.95)');
        g2.addColorStop(0.45, hexA(s.color, 0.75));
        g2.addColorStop(1, hexA(s.color, 0));
        ctx.fillStyle = g2;
        ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill();
        ctx.strokeStyle = hexA(s.color, 0.35 * (1 - t));
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - (s.x1 - s.x0) * 0.02, y + 6);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      }

      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k2 = 1 - r.t / r.dur;
        var rad = lerp(r.r0, r.r1, easeOutCubic(r.t / r.dur));
        ctx.save();
        ctx.globalAlpha = Math.max(0, k2);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.6, r.w * k2);
        ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, TAU); ctx.stroke();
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

      for (i = 0; i < pops.length; i++) {
        var pp = pops[i];
        var pt = pp.t / pp.dur;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - pt * pt);
        ctx.font = '800 15px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pp.color;
        ctx.shadowColor = pp.color;
        ctx.shadowBlur = 12;
        ctx.fillText(pp.text, pp.x, pp.y - pt * 26);
        ctx.restore();
      }
    }

    /* ---------------- 2-15. 그리기 : 배경 ---------------- */
    var waterCache = null;

    function buildWaterCache() {
      var cv = document.createElement('canvas');
      cv.width = Math.round(VW * 1.5);
      cv.height = Math.round(VH * 1.5);
      var g2 = cv.getContext('2d');
      g2.scale(1.5, 1.5);

      var g = g2.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#03101c');
      g.addColorStop(0.42, '#04182a');
      g.addColorStop(0.75, '#030f1d');
      g.addColorStop(1, '#01060e');
      g2.fillStyle = g;
      g2.fillRect(0, 0, VW, VH);

      var rg = g2.createRadialGradient(VW * 0.5, 300, 40, VW * 0.5, 360, 430);
      rg.addColorStop(0, 'rgba(62,231,255,0.11)');
      rg.addColorStop(1, 'rgba(62,231,255,0)');
      g2.fillStyle = rg;
      g2.fillRect(0, 0, VW, VH);

      /* 정적인 수중 파형 · 광선 */
      g2.save();
      g2.globalAlpha = 0.085;
      g2.strokeStyle = C.cyan;
      g2.lineWidth = 1;
      for (var i = 0; i < 7; i++) {
        var yy = 70 + i * 116;
        g2.beginPath();
        for (var x = 0; x <= VW; x += 32) {
          var y2 = yy + Math.sin(x * 0.018 + i * 1.7) * 5;
          if (x === 0) { g2.moveTo(x, y2); } else { g2.lineTo(x, y2); }
        }
        g2.stroke();
      }
      g2.restore();

      /* 비네트 */
      var vg = g2.createRadialGradient(VW / 2, VH / 2, VH * 0.28, VW / 2, VH / 2, VH * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      g2.fillStyle = vg;
      g2.fillRect(0, 0, VW, VH);

      /* 미세 입자 */
      g2.globalAlpha = 0.16;
      g2.fillStyle = '#9fe8ff';
      for (var k = 0; k < 34; k++) {
        var px = (k * 73) % VW;
        var py = (k * 131) % VH;
        g2.fillRect(px, py, 1.5, 1.5);
      }
      waterCache = cv;
    }

    function drawWater(t) {
      if (!waterCache) { buildWaterCache(); }
      ctx.drawImage(waterCache, 0, 0, VW, VH);

      /* 천천히 흐르는 하이라이트 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      for (var s = 0; s < 3; s++) {
        var sx = (t * 26 + s * 190) % (VW + 160) - 80;
        var sy = 300 + Math.sin(t * 0.7 + s * 2) * 120;
        var hg = ctx.createRadialGradient(sx, sy, 1, sx, sy, 70);
        hg.addColorStop(0, 'rgba(62,231,255,0.055)');
        hg.addColorStop(1, 'rgba(62,231,255,0)');
        ctx.fillStyle = hg;
        ctx.fillRect(sx - 70, sy - 70, 140, 140);
      }
      ctx.restore();
    }

    function panel(x, y, w, h, accent) {
      ctx.save();
      rr(ctx, x, y, w, h, 14);
      ctx.fillStyle = 'rgba(5,20,34,0.86)';
      ctx.fill();
      ctx.strokeStyle = hexA(accent || C.cyan, 0.32);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    function txt(str, x, y, size, color, align, weight) {
      ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
      ctx.textAlign = align || 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color || C.ink;
      ctx.fillText(str, x, y);
    }

    /* ---------------- 2-16. 그리기 : 격자 ---------------- */
    var gridCache = { big: null, small: null };

    function buildGridCache(size, cell, n, accent) {
      var cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      var g2 = cv.getContext('2d');
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          g2.fillStyle = (r + c) % 2 === 0 ? 'rgba(9,32,52,0.86)' : 'rgba(7,25,43,0.86)';
          g2.fillRect(c * cell, r * cell, cell, cell);
        }
      }
      g2.strokeStyle = hexA(accent, 0.16);
      g2.lineWidth = 1;
      for (var i = 0; i <= n; i++) {
        g2.beginPath();
        g2.moveTo(i * cell + 0.5, 0);
        g2.lineTo(i * cell + 0.5, n * cell);
        g2.stroke();
        g2.beginPath();
        g2.moveTo(0, i * cell + 0.5);
        g2.lineTo(n * cell, i * cell + 0.5);
        g2.stroke();
      }
      return cv;
    }

    function ensureGridCaches() {
      if (!gridCache.big) { gridCache.big = buildGridCache(N * CE, CE, N, C.cyan); }
      if (!gridCache.small) { gridCache.small = buildGridCache(N * CM, CM, N, C.teal); }
    }

    function drawGridBase(x, y, cell, n, accent, alpha) {
      if (!gridCache.big) { ensureGridCaches(); }
      var img = (Math.abs(cell - CE) < 0.5) ? gridCache.big : gridCache.small;
      ctx.save();
      ctx.globalAlpha = alpha == null ? 1 : alpha;
      ctx.drawImage(img, x, y);
      ctx.restore();
    }

    function drawHull(x, y, cell, len, dir, color, opts) {
      opts = opts || {};
      var pad = cell * 0.13;
      var w = dir === 'h' ? cell * len : cell;
      var h = dir === 'h' ? cell : cell * len;
      var bx = x + pad, by = y + pad, bw = w - pad * 2, bh = h - pad * 2;
      ctx.save();
      ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
      var g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      if (opts.sunk) {
        g.addColorStop(0, 'rgba(90,20,30,0.95)');
        g.addColorStop(1, 'rgba(40,8,16,0.95)');
      } else {
        g.addColorStop(0, hexA(color, 0.5));
        g.addColorStop(0.55, hexA(color, 0.22));
        g.addColorStop(1, hexA(color, 0.42));
      }
      ctx.fillStyle = g;
      rr(ctx, bx, by, bw, bh, Math.min(bw, bh) * 0.36);
      ctx.fill();
      if (opts.glow !== false) {
        ctx.strokeStyle = hexA(color, 0.18);
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.strokeStyle = hexA(color, opts.sunk ? 0.5 : 0.9);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      /* 함체 무늬 · 선수 */
      ctx.beginPath();
      if (dir === 'h') {
        var mx = bx + bw * 0.66;
        ctx.moveTo(mx, by + bh * 0.22);
        ctx.lineTo(bx + bw - 2, by + bh * 0.5);
        ctx.lineTo(mx, by + bh * 0.78);
      } else {
        var my = by + bh * 0.66;
        ctx.moveTo(bx + bw * 0.22, my);
        ctx.lineTo(bx + bw * 0.5, by + bh - 2);
        ctx.lineTo(bx + bw * 0.78, my);
      }
      ctx.closePath();
      ctx.fillStyle = hexA(color, 0.32);
      ctx.fill();

      /* 갑판 구획 */
      ctx.strokeStyle = hexA(color, 0.45);
      ctx.lineWidth = 1;
      for (var k = 1; k < len; k++) {
        var px = dir === 'h' ? bx + (bw / len) * k : bx;
        var py = dir === 'v' ? by + (bh / len) * k : by;
        ctx.beginPath();
        if (dir === 'h') { ctx.moveTo(px, by + 2); ctx.lineTo(px, by + bh - 2); }
        else { ctx.moveTo(bx + 2, py); ctx.lineTo(bx + bw - 2, py); }
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBigBoard(t) {
      var isPlay = (phase === 'play' || phase === 'stageclear' || phase === 'over');
      panel(GXE - 10, GYE - 10, 368 + 20, 368 + 20, isPlay ? C.cyan : C.teal);

      /* 좌표 라벨 */
      ctx.save();
      ctx.globalAlpha = 0.55;
      for (var c = 0; c < N; c++) {
        txt('ABCDEFGH'.charAt(c), eCx(c), GYE - 17, 9, '#7fb6d6', 'center', 700);
      }
      for (var r = 0; r < N; r++) {
        txt(String(r + 1), GXE - 16, eCy(r), 9, '#7fb6d6', 'center', 700);
      }
      ctx.restore();

      drawGridBase(GXE, GYE, CE, N, isPlay ? C.cyan : C.teal, 1);

      if (isPlay) {
        /* 레이더 스윕 */
        if (phase === 'play' && !over) {
          var cx = GXE + 184, cy = GYE + 184;
          var ang = (t * 0.9) % TAU;
          ctx.save();
          ctx.beginPath();
          ctx.rect(GXE, GYE, N * CE, N * CE);
          ctx.clip();
          ctx.globalCompositeOperation = 'lighter';
          var sweep = ctx.createRadialGradient(cx, cy, 8, cx, cy, 300);
          sweep.addColorStop(0, 'rgba(62,231,255,0.12)');
          sweep.addColorStop(1, 'rgba(62,231,255,0)');
          ctx.fillStyle = sweep;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, 300, ang - 0.5, ang);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(62,231,255,0.35)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(ang) * 280, cy + Math.sin(ang) * 280);
          ctx.stroke();
          ctx.restore();
        }

        /* 함선(격침만 표시) */
        for (var i = 0; i < enemyFleet.length; i++) {
          var sh = enemyFleet[i];
          if (!sh.placed || !sh.sunk) { continue; }
          var x = eX(sh.c), y = eY(sh.r);
          drawHull(x, y, CE, sh.len, sh.dir, '#ff6b78', { sunk: true, alpha: 0.68 });
        }

        /* 칸 상태 */
        for (var rr2 = 0; rr2 < N; rr2++) {
          for (var cc2 = 0; cc2 < N; cc2++) {
            var k = idx(rr2, cc2);
            var px = eCx(cc2), py = eCy(rr2);
            if (shots[k] === 1) {
              ctx.save();
              ctx.fillStyle = 'rgba(110,160,200,0.55)';
              ctx.beginPath(); ctx.arc(px, py, 3.4, 0, TAU); ctx.fill();
              ctx.strokeStyle = 'rgba(150,210,255,0.28)';
              ctx.lineWidth = 1;
              ctx.beginPath(); ctx.arc(px, py, 8.5, 0, TAU); ctx.stroke();
              ctx.restore();
            } else if (shots[k] === 2) {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.strokeStyle = '#ff8a4c';
              ctx.lineWidth = 3.4;
              ctx.lineCap = 'round';
              ctx.shadowColor = '#ff6a3c';
              ctx.shadowBlur = 12;
              ctx.beginPath();
              ctx.moveTo(px - 9, py - 9); ctx.lineTo(px + 9, py + 9);
              ctx.moveTo(px + 9, py - 9); ctx.lineTo(px - 9, py + 9);
              ctx.stroke();
              ctx.restore();
            } else if (shots[k] === 3) {
              /* 격침 함체 위 붉은 코어 */
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              ctx.fillStyle = 'rgba(255,77,94,0.35)';
              ctx.beginPath(); ctx.arc(px, py, 6, 0, TAU); ctx.fill();
              ctx.restore();
            }
            if (intel[k] && shots[k] === 0) {
              if (intel[k] === 2) {
                ctx.save();
                ctx.strokeStyle = hexA(C.gold, 0.85);
                ctx.fillStyle = hexA(C.gold, 0.28);
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(px, py - 7);
                ctx.lineTo(px + 7, py);
                ctx.lineTo(px, py + 7);
                ctx.lineTo(px - 7, py);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();
              } else {
                ctx.save();
                ctx.fillStyle = hexA(C.cyan, 0.5);
                ctx.beginPath(); ctx.arc(px, py, 1.8, 0, TAU); ctx.fill();
                ctx.restore();
              }
            }
          }
        }

        /* 스캔 모드 3x3 프리뷰 */
        if (scanMode && hover.on && hover.board === 'big') {
          ctx.save();
          ctx.strokeStyle = hexA(C.teal, 0.9);
          ctx.fillStyle = hexA(C.teal, 0.14);
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          for (var dr = -1; dr <= 1; dr++) {
            for (var dc = -1; dc <= 1; dc++) {
              var rr3 = hover.r + dr, cc3 = hover.c + dc;
              if (!inBoard(rr3, cc3)) { continue; }
              ctx.fillRect(eX(cc3) + 1, eY(rr3) + 1, CE - 2, CE - 2);
            }
          }
          var rx0 = eX(clamp(hover.c - 1, 0, N - 1)), ry0 = eY(clamp(hover.r - 1, 0, N - 1));
          var rx1 = eX(clamp(hover.c + 1, 0, N - 1)) + CE, ry1 = eY(clamp(hover.r + 1, 0, N - 1)) + CE;
          ctx.strokeRect(rx0, ry0, rx1 - rx0, ry1 - ry0);
          ctx.setLineDash([]);
          ctx.restore();
        }

        /* 광역 빔 프리뷰 */
        if (fever.armed && hover.on && hover.board === 'big') {
          var horiz = fever.orient === 'h';
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (var q = -1; q <= 1; q++) {
            var qr = horiz ? hover.r : hover.r + q;
            var qc = horiz ? hover.c + q : hover.c;
            if (!inBoard(qr, qc)) { continue; }
            ctx.fillStyle = hexA(C.gold, 0.26);
            ctx.fillRect(eX(qc) + 2, eY(qr) + 2, CE - 4, CE - 4);
            ctx.strokeStyle = hexA(C.gold, 0.8);
            ctx.lineWidth = 1.6;
            ctx.strokeRect(eX(qc) + 2, eY(qr) + 2, CE - 4, CE - 4);
          }
          ctx.restore();
        }

        /* 조준 커서 */
        if (hover.on && hover.board === 'big' && !scanMode && !fever.armed && shots[idx(hover.r, hover.c)] === 0) {
          ctx.save();
          ctx.strokeStyle = hexA(C.cyan, 0.85);
          ctx.lineWidth = 2;
          var px4 = eCx(hover.c), py4 = eCy(hover.r);
          var s4 = 15;
          ctx.beginPath();
          ctx.moveTo(px4 - s4, py4 - s4 + 6); ctx.lineTo(px4 - s4, py4 - s4); ctx.lineTo(px4 - s4 + 6, py4 - s4);
          ctx.moveTo(px4 + s4 - 6, py4 - s4); ctx.lineTo(px4 + s4, py4 - s4); ctx.lineTo(px4 + s4, py4 - s4 + 6);
          ctx.moveTo(px4 + s4, py4 + s4 - 6); ctx.lineTo(px4 + s4, py4 + s4); ctx.lineTo(px4 + s4 - 6, py4 + s4);
          ctx.moveTo(px4 - s4 + 6, py4 + s4); ctx.lineTo(px4 - s4, py4 + s4); ctx.lineTo(px4 - s4, py4 + s4 - 6);
          ctx.stroke();
          ctx.restore();
        }

        if (cursor.on && turn === 'player') {
          ctx.save();
          ctx.strokeStyle = hexA(C.gold, 0.9);
          ctx.lineWidth = 2;
          ctx.strokeRect(eX(cursor.c) + 3, eY(cursor.r) + 3, CE - 6, CE - 6);
          ctx.restore();
        }
      } else {
        /* 배치 화면 — 내 함선 */
        var sel = selected >= 0 ? myFleet[selected] : null;
        for (var s2 = 0; s2 < myFleet.length; s2++) {
          var ship2 = myFleet[s2];
          if (!ship2.placed) { continue; }
          var hx = eX(ship2.c), hy = eY(ship2.r);
          drawHull(hx, hy, CE, ship2.len, ship2.dir, ship2.color, {
            alpha: (sel === ship2) ? 0.55 : 0.95
          });
        }
        if (sel && hover.on && hover.board === 'big') {
          var okp = canPlace(sel, hover.r, hover.c, placeDir, myGrid);
          var ws = placeDir === 'h' ? CE * sel.len : CE;
          var hs = placeDir === 'h' ? CE : CE * sel.len;
          ctx.save();
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = okp ? hexA(C.teal, 0.4) : hexA(C.red, 0.38);
          ctx.strokeStyle = okp ? C.teal : C.red;
          ctx.lineWidth = 2;
          rr(ctx, eX(hover.c) + 2, eY(hover.r) + 2, ws - 4, hs - 4, 10);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      /* 프레임 모서리 장식 */
      ctx.save();
      ctx.strokeStyle = hexA(C.cyan, 0.55);
      ctx.lineWidth = 2;
      var bx2 = GXE - 10, by2 = GYE - 10, bw2 = 388, bh2 = 388;
      var L = 16;
      ctx.beginPath();
      ctx.moveTo(bx2, by2 + L); ctx.lineTo(bx2, by2); ctx.lineTo(bx2 + L, by2);
      ctx.moveTo(bx2 + bw2 - L, by2); ctx.lineTo(bx2 + bw2, by2); ctx.lineTo(bx2 + bw2, by2 + L);
      ctx.moveTo(bx2 + bw2, by2 + bh2 - L); ctx.lineTo(bx2 + bw2, by2 + bh2); ctx.lineTo(bx2 + bw2 - L, by2 + bh2);
      ctx.moveTo(bx2 + L, by2 + bh2); ctx.lineTo(bx2, by2 + bh2); ctx.lineTo(bx2, by2 + bh2 - L);
      ctx.stroke();
      ctx.restore();
    }

    function drawMyBoard() {
      panel(GXM - 8, GYM - 8, 208 + 16, 208 + 16, C.teal);
      drawGridBase(GXM, GYM, CM, N, C.teal, 0.95);

      for (var i = 0; i < myFleet.length; i++) {
        var sh = myFleet[i];
        if (!sh.placed) { continue; }
        drawHull(mX(sh.c), mY(sh.r), CM, sh.len, sh.dir, sh.color, {
          sunk: sh.sunk, alpha: sh.sunk ? 0.5 : 0.9, glow: !sh.sunk
        });
      }
      for (var r = 0; r < N; r++) {
        for (var c = 0; c < N; c++) {
          var k = idx(r, c);
          var px = mCx(c), py = mCy(r);
          if (myShots[k] === 1) {
            ctx.fillStyle = 'rgba(120,170,210,0.4)';
            ctx.beginPath(); ctx.arc(px, py, 2, 0, TAU); ctx.fill();
          } else if (myShots[k] === 2) {
            ctx.save();
            ctx.strokeStyle = '#ff6b78';
            ctx.lineWidth = 2.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(px - 5, py - 5); ctx.lineTo(px + 5, py + 5);
            ctx.moveTo(px + 5, py - 5); ctx.lineTo(px - 5, py + 5);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    function drawShipList() {
      var x = 254;
      txt('내 함대', x, GYM - 18, 11, '#9fd6f2', 'left', 800);
      txt('MY FLEET', x + 58, GYM - 18, 8.5, '#5f88a8', 'left', 700);
      for (var i = 0; i < myFleet.length; i++) {
        var sh = myFleet[i];
        var y = GYM + 6 + i * 34;
        ctx.save();
        ctx.globalAlpha = sh.sunk ? 0.4 : 1;
        rr(ctx, x, y, 202, 30, 9);
        ctx.fillStyle = sh.sunk ? 'rgba(60,14,22,0.6)' : 'rgba(8,34,52,0.72)';
        ctx.fill();
        ctx.strokeStyle = hexA(sh.sunk ? C.red : sh.color, 0.32);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = sh.sunk ? 0.45 : 1;
        /* 함선 미니 아이콘 */
        var icx = x + 16, icy = y + 15;
        ctx.fillStyle = hexA(sh.color, 0.85);
        for (var k = 0; k < sh.len; k++) {
          if (sh.dir === 'h' || true) {
            ctx.fillRect(icx - 8 + k * 4.6, icy - 2.4, 3.6, 4.8);
          }
        }
        txt(sh.name, x + 40, y + 12, 11.5, sh.sunk ? '#c88' : '#dff4ff', 'left', 800);
        /* 내구 pips */
        for (var h = 0; h < sh.len; h++) {
          var px2 = x + 40 + h * 11;
          var py2 = y + 22;
          ctx.fillStyle = sh.hits[h] ? C.red : hexA(sh.color, 0.7);
          ctx.fillRect(px2, py2 - 2, 8, 4);
        }
        txt(sh.sunk ? '침몰' : '정상', x + 196, y + 15, 9.5, sh.sunk ? C.red : C.teal, 'right', 800);
        ctx.restore();
      }
    }

    /* ---------------- 2-17. HUD · 상태 · 버튼 ---------------- */
    function drawHud(t) {
      ctx.save();
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(4,18,32,0.96)');
      g.addColorStop(1, 'rgba(3,12,22,0.9)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = hexA(C.cyan, 0.34);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(VW, HUD_H - 0.5);
      ctx.stroke();
      ctx.restore();

      txt('SCORE', 16, 16, 8.5, '#6f9cbb', 'left', 800);
      txt(fmt(score), 16, 38, 25, '#eaf8ff', 'left', 800);

      txt('STAGE', 240, 15, 8.5, '#6f9cbb', 'center', 800);
      txt(String(stage), 240, 38, 22, C.gold, 'center', 800);
      txt(SEAS[(stage - 1) % SEAS.length], 240, 58, 8.5, '#7fb6d6', 'center', 700);

      txt('BEST', 464, 15, 8.5, '#6f9cbb', 'right', 800);
      txt(fmt(Math.max(score, bestScore)), 464, 38, 19, '#cfeaff', 'right', 800);

      /* 피버 게이지 */
      var gy = 74;
      var gw = 448, gx = 16;
      ctx.save();
      rr(ctx, gx, gy, gw, 12, 6);
      ctx.fillStyle = 'rgba(10,32,50,0.9)';
      ctx.fill();
      ctx.strokeStyle = hexA(C.cyan, 0.18);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      if (fever.time > 0) {
        var fk = clamp(fever.time / FEVER_TIME, 0, 1);
        ctx.save();
        rr(ctx, gx, gy, gw * fk, 12, 6);
        var fg = ctx.createLinearGradient(gx, 0, gx + gw, 0);
        fg.addColorStop(0, '#ffd166');
        fg.addColorStop(1, '#ff56d1');
        ctx.fillStyle = fg;
        ctx.shadowColor = C.gold;
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.restore();
        txt('FEVER x2', gx + gw - 8, gy + 6, 9, '#2a1500', 'right', 800);
      } else {
        var ck = comboHits / FEVER_HITS;
        ctx.save();
        rr(ctx, gx, gy, Math.max(6, gw * ck), 12, 6);
        var cg = ctx.createLinearGradient(gx, 0, gx + gw * 0.6, 0);
        cg.addColorStop(0, '#1f8fb0');
        cg.addColorStop(1, C.cyan);
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.restore();
        txt('연속 명중 ' + comboHits + ' / ' + FEVER_HITS, gx + 8, gy + 6, 8.5, ck > 0 ? '#03202c' : '#79a7c2', 'left', 800);
      }

      if (fever.time > 0) {
        txt('FEVER x2', 16, gy + 6, 8.5, '#0a1622', 'left', 800);
      }
    }

    function drawStatus(t) {
      var y = 518;
      if (phase === 'place') {
        /* 배치 안내는 함선 칩 헤더가 담당 */
      } else {
        var sunkN = 5 - enemyShipsAlive();
        txt('적 레이더 · 격침 ' + sunkN + ' / 5', 16, y, 10, '#8fc4e2', 'left', 800);
        for (var si = 0; si < 5; si++) {
          ctx.save();
          ctx.fillStyle = si < sunkN ? C.red : 'rgba(120,160,190,0.22)';
          if (si < sunkN) { ctx.shadowColor = C.red; ctx.shadowBlur = 6; }
          ctx.fillRect(146 + si * 9, y - 3, 6, 6);
          ctx.restore();
        }
      }
      if (phase === 'place') { return; }
      var label, col;
      if (over) { label = '전투 종료'; col = C.red; }
      else if (turn === 'enemy') { label = '적 함대 포격 중…'; col = C.red; }
      else if (scanMode) { label = '스캔 좌표 선택 — 3x3 탐지'; col = C.teal; }
      else if (fever.armed) { label = 'SONAR LOCK FEVER — 광역 빔 조준'; col = C.gold; }
      else if (turn === 'busy') { label = '포격 해석 중…'; col = '#9fc4dc'; }
      else { label = '내 차례 — 좌표를 탭하세요'; col = C.cyan; }
      txt(label, 16, y + 20, 11.5, col, 'left', 800);

      /* 스캔 충전 */
      txt('레이더 스캔', 464, y, 9.5, '#8fc4e2', 'right', 800);
      for (var i = 0; i < MAX_SCANS; i++) {
        var px = 464 - 12 - i * 15;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, y + 20, 5, 0, TAU);
        ctx.fillStyle = i < scans ? hexA(C.teal, 0.95) : 'rgba(120,160,190,0.18)';
        if (i < scans) { ctx.shadowColor = C.teal; ctx.shadowBlur = 8; }
        ctx.fill();
        ctx.restore();
      }
    }

    function btn(x, y, w, h, label, opt) {
      opt = opt || {};
      var active = !!opt.active;
      var dis = !!opt.disabled;
      ctx.save();
      rr(ctx, x, y, w, h, 12);
      if (dis) {
        ctx.fillStyle = 'rgba(18,34,48,0.72)';
      } else if (active) {
        var g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, hexA(C.gold, 0.32));
        g.addColorStop(1, hexA(C.cyan, 0.24));
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = 'rgba(10,36,56,0.9)';
      }
      ctx.fill();
      ctx.strokeStyle = dis ? 'rgba(110,150,180,0.2)' : hexA(active ? C.gold : C.cyan, active ? 0.8 : 0.4);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      txt(label, x + w / 2, y + h / 2 + 0.5, opt.size || 12, dis ? '#5f7c92' : (active ? '#ffe9b0' : '#d8f4ff'), 'center', 800);
    }

    function drawBottomBar() {
      var y = 800;
      if (phase === 'place') {
        btn(16, y, 210, 44, '랜덤 배치', {});
        btn(236, y, 104, 44, '회전 ' + (placeDir === 'h' ? '↔' : '↕'), {});
        btn(350, y, 114, 44, '출격 ▶', { active: allPlaced() });
      } else {
        btn(16, y, 178, 44, scanMode ? '스캔 좌표 탭…' : '레이더 스캔 x' + scans,
          { active: scanMode, disabled: scans <= 0 && !scanMode });
        var orientLabel = fever.armed ? ('빔 ' + (fever.orient === 'h' ? '가로 ↔' : '세로 ↕')) : '광역 빔 대기';
        btn(204, y, 132, 44, orientLabel, { active: fever.armed, disabled: !fever.armed });
        btn(346, y, 118, 44, '일시정지', {});
      }
    }

    function drawPlaceChips() {
      var x = 16, w = 448;
      txt('함대 배치 — 탭 선택 / 격자 탭 배치', x, 512, 10.5, '#9fd6f2', 'left', 800);
      txt('출격 준비 ' + (5 - myFleet.filter(function (s) { return !s.placed; }).length) + ' / 5', x + w, 512, 10, allPlaced() ? C.teal : '#8fb0c8', 'right', 800);
      for (var i = 0; i < myFleet.length; i++) {
        var sh = myFleet[i];
        var y = 526 + i * 52;
        var isSel = selected === i;
        ctx.save();
        rr(ctx, x, y, w, 46, 12);
        ctx.fillStyle = isSel ? hexA(C.cyan, 0.16) : 'rgba(8,30,46,0.78)';
        ctx.fill();
        ctx.strokeStyle = isSel ? hexA(C.cyan, 0.85) : (sh.placed ? hexA(sh.color, 0.42) : 'rgba(120,160,190,0.24)');
        ctx.lineWidth = isSel ? 1.8 : 1.2;
        ctx.stroke();
        ctx.restore();

        /* 미니 함체 */
        var cx0 = x + 22, cy0 = y + 23;
        ctx.save();
        ctx.globalAlpha = sh.placed ? 1 : 0.55;
        ctx.fillStyle = hexA(sh.color, 0.85);
        for (var k = 0; k < sh.len; k++) {
          ctx.fillRect(cx0 + k * 7, cy0 - 4, 6, 8);
        }
        ctx.restore();

        txt(sh.name, x + 22 + 4 * 7 + 8, y + 17, 12, '#e2f4ff', 'left', 800);
        txt(sh.len + '칸', x + 22 + 4 * 7 + 8, y + 32, 9.5, '#8fb0c8', 'left', 700);
        var stateTxt = isSel ? (sh.placed ? '이동 배치 중' : '배치 위치 탭') : (sh.placed ? '배치 완료' : '미배치');
        txt(stateTxt, x + w - 14, y + 23, 10, isSel ? C.gold : (sh.placed ? C.teal : '#8fb0c8'), 'right', 800);
      }
    }

    function drawBanners() {
      if (banner.t > 0) {
        var total = banner.dur || 1.6;
        var k = banner.t / total;
        var a = k > 0.82 ? (1 - k) / 0.18 : Math.min(1, k / 0.25);
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        var y = 300;
        var g = ctx.createLinearGradient(0, y - 30, 0, y + 30);
        g.addColorStop(0, 'rgba(3,12,22,0)');
        g.addColorStop(0.5, 'rgba(3,12,22,0.82)');
        g.addColorStop(1, 'rgba(3,12,22,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y - 30, VW, 60);
        ctx.font = '800 24px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = banner.color;
        ctx.shadowColor = banner.color;
        ctx.shadowBlur = 18;
        ctx.fillText(banner.text, VW / 2, y - 4);
        ctx.shadowBlur = 0;
        ctx.font = '700 10.5px ' + FONT;
        ctx.fillStyle = 'rgba(220,240,255,0.85)';
        ctx.fillText(banner.sub, VW / 2, y + 18);
        ctx.restore();
      }

      if (note.t > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(note.t / 0.5, 0, 1);
        ctx.font = '800 11px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var w = ctx.measureText(note.text).width + 26;
        rr(ctx, VW / 2 - w / 2, 456, w, 24, 12);
        ctx.fillStyle = 'rgba(6,22,36,0.92)';
        ctx.fill();
        ctx.strokeStyle = hexA(C.cyan, 0.3);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#cfeeff';
        ctx.fillText(note.text, VW / 2, 468);
        ctx.restore();
      }

      if (fever.time > 0 || fever.flash > 0) {
        ctx.save();
        if (fever.flash > 0) {
          ctx.globalAlpha = fever.flash * 0.25;
          ctx.fillStyle = C.gold;
          ctx.fillRect(0, 0, VW, VH);
        }
        ctx.restore();
      }

      if (phase === 'place') {
        txt('배치를 마치고 출격을 누르면 해역이 열립니다', VW / 2, 788, 9.5, 'rgba(160,200,225,0.75)', 'center', 600);
      }
    }

    function draw() {
      ctx.save();
      var sh = shake > 0.1 ? shake : 0;
      if (sh) {
        ctx.translate(rand(-sh, sh) * 0.5, rand(-sh, sh) * 0.5);
      }
      drawWater(renderT);

      if (phase === 'title') {
        /* 타이틀 뒤 잔잔한 레이더 */
        ctx.save();
        ctx.globalAlpha = 0.2;
        ensureGridCaches();
        ctx.drawImage(gridCache.big, GXE, GYE);
        ctx.restore();
      } else {
        drawBigBoard(renderT);
        if (phase === 'play' || phase === 'stageclear' || phase === 'over') {
          drawMyBoard();
          drawShipList();
          drawStatus(renderT);
        } else if (phase === 'place') {
          drawStatus(renderT);
          drawPlaceChips();
        }
        drawFx();
        drawHud(renderT);
        drawBottomBar();
        drawBanners();
      }

      if (flash > 0.01) {
        ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.2).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      ctx.restore();
    }

    /* ---------------- 2-18. 입력 ---------------- */
    function toV(e) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / Math.max(1, r.width) * VW,
        y: (e.clientY - r.top) / Math.max(1, r.height) * VH
      };
    }

    function cellAtBig(x, y) {
      if (x < GXE || x >= GXE + N * CE || y < GYE || y >= GYE + N * CE) { return null; }
      return { r: Math.floor((y - GYE) / CE), c: Math.floor((x - GXE) / CE) };
    }

    function onDown(e) {
      if (paused || destroyed) { return; }
      var p = toV(e);
      if (phase === 'title') { return; }
      if (e.preventDefault) { e.preventDefault(); }
      SFX.unlock();

      /* 하단 버튼 */
      if (p.y >= 800 && p.y <= 844) {
        if (phase === 'place') {
          if (p.x >= 16 && p.x <= 226) { doRandom(); return; }
          if (p.x >= 236 && p.x <= 340) { rotateSel(); return; }
          if (p.x >= 350 && p.x <= 464) { sortie(); return; }
        } else {
          if (p.x >= 16 && p.x <= 194) { toggleScan(); return; }
          if (p.x >= 204 && p.x <= 336) { toggleOrient(); return; }
          if (p.x >= 346 && p.x <= 464) { setPaused(true); return; }
        }
      }

      /* 배치 칩 */
      if (phase === 'place') {
        if (p.x >= 16 && p.x <= 464) {
          for (var i = 0; i < myFleet.length; i++) {
            var y = 526 + i * 52;
            if (p.y >= y && p.y <= y + 46) {
              selectShip(i);
              return;
            }
          }
        }
        var cell = cellAtBig(p.x, p.y);
        if (cell) {
          if (selected < 0) {
            /* 배치된 함선 집기 */
            var hitCell = myGrid[idx(cell.r, cell.c)];
            if (hitCell) {
              selected = hitCell.ship.index;
              removeShip(hitCell.ship, myGrid);
              placeDir = hitCell.ship.dir;
              SFX.ui();
            } else {
              note.text = '아래 함선 목록에서 함선을 고르세요';
              note.t = 1.4;
              SFX.invalid();
            }
            return;
          }
          tryPlaceAt(cell.r, cell.c);
        }
        return;
      }

      /* 전투 — 격자 */
      var c2 = cellAtBig(p.x, p.y);
      if (c2) {
        cursor.on = false;
        playerFire(c2.r, c2.c);
      }
    }

    function onMove(e) {
      if (phase === 'title') { return; }
      var p = toV(e);
      var c2 = cellAtBig(p.x, p.y);
      if (c2) {
        hover.on = true; hover.board = 'big'; hover.r = c2.r; hover.c = c2.c;
      } else {
        hover.on = false; hover.board = '';
      }
    }

    function onLeave() {
      hover.on = false;
      hover.board = '';
    }

    function selectShip(i) {
      if (phase !== 'place') { return; }
      var sh = myFleet[i];
      if (selected === i) {
        placeDir = placeDir === 'h' ? 'v' : 'h';
        SFX.ui();
        return;
      }
      if (sh.placed) {
        removeShip(sh, myGrid);
        placeDir = sh.dir;
      }
      selected = i;
      SFX.ui();
      note.text = sh.name + ' — 격자를 탭해 배치';
      note.t = 1.5;
    }

    function rotateSel() {
      if (phase !== 'place') { return; }
      placeDir = placeDir === 'h' ? 'v' : 'h';
      SFX.ui();
    }

    function tryPlaceAt(r, c) {
      if (selected < 0) { return; }
      var sh = myFleet[selected];
      /* 기준점 보정: 길이만큼 격자를 넘지 않게 */
      var rr0 = r, cc0 = c;
      if (placeDir === 'h') { cc0 = clamp(c, 0, N - sh.len); } else { rr0 = clamp(r, 0, N - sh.len); }
      if (!canPlace(sh, rr0, cc0, placeDir, myGrid)) {
        note.text = '여기에는 놓을 수 없습니다';
        note.t = 1.2;
        SFX.invalid();
        shake = Math.max(shake, 2);
        return;
      }
      putShip(sh, rr0, cc0, placeDir, myGrid);
      selected = -1;
      SFX.place();
      note.text = sh.name + ' 배치 완료';
      note.t = 1.1;
    }

    function doRandom() {
      if (phase !== 'place') { return; }
      myGrid = emptyGrid();
      var res = randomPlace(myGrid, SHIPS);
      myFleet = res.fleet;
      myGrid = res.grid;
      selected = -1;
      SFX.place();
      note.text = '함대 랜덤 재배치';
      note.t = 1.2;
    }

    function toggleOrient() {
      if (phase !== 'play' || !fever.armed) { return; }
      fever.orient = fever.orient === 'h' ? 'v' : 'h';
      SFX.ui();
    }

    function onKey(e) {
      if (phase === 'title' || destroyed) { return; }
      var k = e.key;
      if (k === 'Escape') { return; }
      if (phase === 'place') {
        if (k === 'r' || k === 'R') { rotateSel(); e.preventDefault(); }
        if (k === ' ' || k === 'Enter') {
          if (selected >= 0) { tryPlaceAt(cursor.r, cursor.c); } else { sortie(); }
          e.preventDefault();
        }
        if (k === 'ArrowLeft') { cursor.r = clamp(cursor.r - 1, 0, N - 1); cursor.on = true; }
        if (k === 'ArrowRight') { cursor.r = clamp(cursor.r + 1, 0, N - 1); cursor.on = true; }
        if (k === 'ArrowUp') { cursor.c = clamp(cursor.c - 1, 0, N - 1); cursor.on = true; }
        if (k === 'ArrowDown') { cursor.c = clamp(cursor.c + 1, 0, N - 1); cursor.on = true; }
        return;
      }
      if (phase !== 'play') { return; }
      if (k === 'ArrowLeft') { cursor.c = clamp(cursor.c - 1, 0, N - 1); cursor.on = true; e.preventDefault(); }
      if (k === 'ArrowRight') { cursor.c = clamp(cursor.c + 1, 0, N - 1); cursor.on = true; e.preventDefault(); }
      if (k === 'ArrowUp') { cursor.r = clamp(cursor.r - 1, 0, N - 1); cursor.on = true; e.preventDefault(); }
      if (k === 'ArrowDown') { cursor.r = clamp(cursor.r + 1, 0, N - 1); cursor.on = true; e.preventDefault(); }
      if (k === ' ' || k === 'Enter') {
        playerFire(cursor.r, cursor.c);
        e.preventDefault();
      }
      if (k === 's' || k === 'S') { toggleScan(); e.preventDefault(); }
      if (k === 'v' || k === 'V') { toggleOrient(); e.preventDefault(); }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 2-19. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      if (phase === 'stageclear') { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) {
        psStageV.textContent = String(stage);
        psScoreV.textContent = fmt(score);
        scanMode = false;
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
      /* 타이머 */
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
      if (shake > 0) { shake = Math.max(0, shake - dt * 26); }
      if (flash > 0) { flash = Math.max(0, flash - dt * 2.4); }
      if (fever.flash > 0) { fever.flash = Math.max(0, fever.flash - dt * 2); }
      if (fever.time > 0) {
        fever.time = Math.max(0, fever.time - dt);
        if (fever.time === 0) { fever.armed = false; }
      }
      updateFx(dt);
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('pointercancel', onLeave);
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
      timers.length = 0; parts.length = 0; rings.length = 0; pops.length = 0;
      shells.length = 0; beams.length = 0;
    }

    /* ---------------- 2-20. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); startRun(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    stageNextBtn.addEventListener('click', function () { SFX.ui(); nextStage(); });

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('pointercancel', onLeave);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }
    if (typeof A.best === 'number') { bestScore = A.best; }

    phase = 'title';
    myFleet = makeFleet(SHIPS);
    enemyFleet = makeFleet(SHIPS);
    myGrid = emptyGrid();
    enemyGrid = emptyGrid();
    for (var q = 0; q < N * N; q++) { shots.push(0); intel.push(0); myShots.push(0); aiKnow.push(0); }

    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 2-21. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, stage: stage, score: Math.floor(score), best: Math.floor(bestScore),
          turn: turn, paused: paused, over: over,
          combo: comboHits, feverArmed: fever.armed, feverTime: Math.round(fever.time * 10) / 10,
          feverOrient: fever.orient, scans: scans, scanMode: scanMode,
          shots: shots.join(''), myShots: myShots.join(''),
          enemyAlive: enemyShipsAlive(), myAlive: myShipsAlive(),
          enemySunk: 5 - enemyShipsAlive(), totalSunk: totalSunk,
          fired: totalShotsFired, hits: totalHits,
          selected: selected, placeDir: placeDir, placed: myFleet.filter(function (s) { return s.placed; }).length,
          fps: Math.round(fpsAvg * 10) / 10,
          ships: myFleet.map(function (s) {
            return { k: s.key, r: s.r, c: s.c, d: s.dir, p: s.placed, sunk: s.sunk, hits: s.hits.join('') };
          })
        };
      },
      __qaStart: function () { startRun(); },
      __qaSortie: function () { if (phase === 'place') { sortie(); } },
      __qaRandom: function () { if (phase === 'place') { doRandom(); } },
      __qaPlace: function (key, r, c, dir) {
        if (phase !== 'place') { return false; }
        for (var i = 0; i < myFleet.length; i++) {
          if (myFleet[i].key !== key) { continue; }
          removeShip(myFleet[i], myGrid);
          if (canPlace(myFleet[i], r, c, dir || 'h', myGrid)) {
            putShip(myFleet[i], r, c, dir || 'h', myGrid);
            selected = -1;
            return true;
          }
        }
        return false;
      },
      __qaFire: function (r, c) { playerFire(r, c); },
      __qaFever: function () { comboHits = FEVER_HITS - 1; armFever(); },
      __qaOrient: function () { toggleOrient(); },
      __qaScan: function (r, c) { if (phase === 'play') { doScan(r, c); } },
      __qaScanMode: function () { toggleScan(); },
      __qaEnemy: function () { if (phase === 'play') { turn = 'player'; enemyTurn(); } },
      __qaEnemyShot: function () { if (phase === 'play') { fireEnemySalvo(1); } },
      __qaCheatSink: function (n) {
        var need = Math.max(0, Math.min(n == null ? 1 : n, 5));
        for (var i = 0; i < enemyFleet.length && need > 0; i++) {
          var sh = enemyFleet[i];
          if (sh.sunk) { continue; }
          for (var k = 0; k < sh.len; k++) {
            sh.hits[k] = 1;
            shots[idx(sh.dir === 'v' ? sh.r + k : sh.r, sh.dir === 'h' ? sh.c + k : sh.c)] = 2;
          }
          sh.sunk = true;
          for (var q2 = 0; q2 < sh.len; q2++) {
            shots[idx(sh.dir === 'v' ? sh.r + q2 : sh.r, sh.dir === 'h' ? sh.c + q2 : sh.c)] = 3;
          }
          totalSunk++;
          need--;
        }
        if (enemyShipsAlive() === 0) { stageClear(); }
      },
      __qaKillMine: function (n) {
        var need = Math.max(0, Math.min(n == null ? 1 : n, 5));
        for (var i = 0; i < myFleet.length && need > 0; i++) {
          var sh = myFleet[i];
          if (sh.sunk) { continue; }
          for (var k = 0; k < sh.len; k++) {
            sh.hits[k] = 1;
            myShots[idx(sh.dir === 'v' ? sh.r + k : sh.r, sh.dir === 'h' ? sh.c + k : sh.c)] = 2;
          }
          sh.sunk = true; mySunkTotal++; stageShipsLost++;
          need--;
        }
        if (myShipsAlive() === 0) { gameOver(); }
      },
      __qaWin: function () { this.__qaCheatSink(enemyShipsAlive()); },
      __qaOver: function () { this.__qaKillMine(myShipsAlive()); },
      __qaClear: function () { if (phase === 'play') { stageClear(); } },
      __qaNext: function () { if (phase === 'stageclear') { nextStage(); } },
      __qaScore: function (n) { score += Math.max(0, Number(n) || 0); reportScore(); },
      __qaEnemyBoard: function () {
        return enemyFleet.map(function (s) {
          return { k: s.key, r: s.r, c: s.c, d: s.dir, len: s.len, sunk: s.sunk };
        });
      },
      __qaFeverState: function () { return { armed: fever.armed, time: fever.time, orient: fever.orient }; }
    };

    return inst;
  }

  /* ==========================================================================
   * 3. 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-battleship',
    title: '네온 배틀쉽: 사이버 함대 격전',
    name: '네온 배틀쉽: 사이버 함대 격전',
    icon: '\u2693',
    genre: '보드·전략',
    isNew: true,
    create: create,
    desc: '8x8 네온 레이더에 5척 함대(항공모함 4·전함 3·순양함 3·구축함 2·초계정 2)를 배치하고 스마트 헌터-타겟 AI 함대와 격돌하는 전략 해전! 랜덤 배치로 1초 만에 출격하고, 격자 탭·방향키+Space로 포격합니다. 명중하면 한 번 더 쏘고, 3연속 명중이면 SONAR LOCK FEVER — 다음 포격이 3x1 광역 소나 빔 + 점수 x2로 터집니다. 3x3 레이더 스캔은 스테이지마다 충전되고, 적 함대 5척을 모두 격침하면 다음 해역이 열립니다.',
    accents: ['#3ee7ff', '#ffd166'],
    keywords: '배틀쉽 해전 함대 전함 함선 격침 포격 레이더 소나 보드 전략 배치 AI 스캔 피버 4인 동시대전 릴레이 battleship navy fleet naval sonar radar',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#03101c');
      bg.addColorStop(1, '#01060e');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      var rg = c2.createRadialGradient(w * 0.5, h * 0.5, 3, w * 0.5, h * 0.5, w * 0.8);
      rg.addColorStop(0, 'rgba(62,231,255,0.16)');
      rg.addColorStop(1, 'rgba(62,231,255,0)');
      c2.fillStyle = rg;
      c2.fillRect(0, 0, w, h);

      var n = 8;
      var pad = w * 0.12;
      var cell = (w - pad * 2) / n;
      var oy = h * 0.5 - (n * cell) / 2;
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          c2.fillStyle = (r + c) % 2 === 0 ? 'rgba(9,32,52,0.9)' : 'rgba(7,25,43,0.9)';
          c2.fillRect(pad + c * cell, oy + r * cell, cell, cell);
        }
      }
      c2.strokeStyle = 'rgba(62,231,255,0.2)';
      c2.lineWidth = 1;
      for (var i = 0; i <= n; i++) {
        c2.beginPath();
        c2.moveTo(pad + i * cell, oy); c2.lineTo(pad + i * cell, oy + n * cell);
        c2.stroke();
        c2.beginPath();
        c2.moveTo(pad, oy + i * cell); c2.lineTo(pad + n * cell, oy + i * cell);
        c2.stroke();
      }

      /* 적 함대 실루엣 */
      var ships = [[1, 1, 4, '#ffd166'], [4, 6, 3, '#3ee7ff'], [6, 1, 2, '#c9a7ff']];
      for (var s = 0; s < ships.length; s++) {
        var sh = ships[s];
        c2.fillStyle = 'rgba(90,40,50,0.55)';
        c2.strokeStyle = 'rgba(255,107,120,0.55)';
        c2.lineWidth = 1.2;
        rr(c2, pad + sh[1] * cell + 2, oy + sh[0] * cell + 2, sh[2] * cell - 4, cell - 4, cell * 0.3);
        c2.fill(); c2.stroke();
      }

      /* 명중 · 빗나감 */
      var marks = [[2, 2, 2], [5, 3, 1], [3, 5, 2], [6, 4, 1], [1, 6, 2]];
      for (var m = 0; m < marks.length; m++) {
        var mk = marks[m];
        var cx = pad + mk[1] * cell + cell / 2;
        var cy = oy + mk[0] * cell + cell / 2;
        if (mk[2] === 2) {
          c2.strokeStyle = '#ff8a4c';
          c2.lineWidth = Math.max(1.5, cell * 0.11);
          c2.lineCap = 'round';
          c2.beginPath();
          c2.moveTo(cx - cell * 0.2, cy - cell * 0.2); c2.lineTo(cx + cell * 0.2, cy + cell * 0.2);
          c2.moveTo(cx + cell * 0.2, cy - cell * 0.2); c2.lineTo(cx - cell * 0.2, cy + cell * 0.2);
          c2.stroke();
        } else {
          c2.fillStyle = 'rgba(130,180,215,0.6)';
          c2.beginPath(); c2.arc(cx, cy, cell * 0.09, 0, Math.PI * 2); c2.fill();
        }
      }

      /* 레이더 스윕 */
      var ang = (t * 1.1) % (Math.PI * 2);
      var mx2 = pad + n * cell / 2, my2 = oy + n * cell / 2;
      c2.save();
      c2.globalCompositeOperation = 'lighter';
      var sg = c2.createRadialGradient(mx2, my2, 2, mx2, my2, n * cell * 0.7);
      sg.addColorStop(0, 'rgba(62,231,255,0.2)');
      sg.addColorStop(1, 'rgba(62,231,255,0)');
      c2.fillStyle = sg;
      c2.beginPath();
      c2.moveTo(mx2, my2);
      c2.arc(mx2, my2, n * cell * 0.7, ang - 0.55, ang);
      c2.closePath();
      c2.fill();
      c2.restore();

      /* 소나 링 */
      var pr = 0.4 + (t * 0.6) % 1;
      c2.strokeStyle = 'rgba(90,255,200,' + (0.5 * (1 - pr)) + ')';
      c2.lineWidth = 1.6;
      c2.beginPath();
      c2.arc(mx2, my2, pr * n * cell * 0.6, 0, Math.PI * 2);
      c2.stroke();
    }
  });
})();
