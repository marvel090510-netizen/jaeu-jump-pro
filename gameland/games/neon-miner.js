/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON MINER — DEEP SHAFT  (id: neon-miner)
 * ----------------------------------------------------------------------------
 *  v6.2 신작 1호 (103번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 네온 지하 광산을 아래로 파 내려가며 광물(시안 쿼츠·에메랄드·루비·골드·
 *      다이아)을 캐고, 지상 기지(elevator)로 돌아와 판매 → 드릴/연료/가방 3종
 *      업그레이드로 더 깊은 심층(지하 100m+)에 도전하는 채굴 방치·액션.
 *    · 3하트 · 지뢰/용암 회피(지뢰는 폭발, 용암은 통과 불가)
 *    · 연속 채굴 콤보 8 → ⛏ HYPER DRILL FEVER 6초
 *        = 암반 일격 파괴 + 점수 ×2 + 네온 파편 폭발
 *    · 기지에 서 있으면 채굴 드론이 최고 심도에 비례해 자동 수익(방치 요소)
 *
 *  조작
 *    · 모바일 : 하단 D패드(4방향, 꾹 누르면 연속) · 화면 스와이프 · 탭
 *    · 키보드 : WASD / 화살표 · U 업그레이드 · E 기지로 · Esc 일시정지
 *
 *  연출
 *    · 네온 암반 타일 · 광맥 발광 · 드릴 스파크 · 폭발/용암 버블 · 화면 흔들림
 *    · 심도 눈금 · 콤보 게이지 · 피버 배너 · 판매 코인 팝업 · WebAudio 채굴음
 *
 *  포털 계약
 *    destroy() · pause()/resume() · resize() · api.setPauseHandler · api.setBest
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
  var TAU = Math.PI * 2;

  var HUD_H = 108;
  var PLAY_TOP = HUD_H + 10;

  var COLS = 9;
  var CELL = 46;
  var GX = (VW - COLS * CELL) / 2;
  var ROW_M = 3;                       /* 한 줄 = 3m */
  var MAX_ROW = 400;                   /* 지하 1,200m */

  var BASE_ROW = 0;
  var START_COL = 4;

  var MAX_HEARTS = 3;
  var FEVER_TIME = 6;
  var FEVER_COMBO = 8;
  var COMBO_WINDOW = 2.4;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#04060e', bg1: '#060b1a', bg2: '#0a0518',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff5468', ember: '#ff9a3c', ink: '#eef7ff',
    dim: '#5d6d92', white: '#ffffff', rock0: '#0d1730', rock1: '#070d1e'
  };

  /* 광물 등급표 — from(등장 심도 m) · w(가중치) */
  var ORES = {
    quartz:  { key: 'quartz',  name: '시안 쿼츠', short: '쿼츠',   value: 14,  color: '#3ee7ff', glow: '#9df3ff', hard: 1.00, from: 0,   w: 46 },
    emerald: { key: 'emerald', name: '에메랄드',  short: '에메랄드', value: 52,  color: '#5affc8', glow: '#b6ffe6', hard: 1.18, from: 12,  w: 24 },
    ruby:    { key: 'ruby',    name: '루비',      short: '루비',    value: 118, color: '#ff5468', glow: '#ffb0bb', hard: 1.36, from: 45,  w: 15 },
    gold:    { key: 'gold',    name: '골드',      short: '골드',    value: 265, color: '#ffd166', glow: '#fff0b8', hard: 1.56, from: 80,  w: 9 },
    diamond: { key: 'diamond', name: '다이아',    short: '다이아',  value: 680, color: '#c9f0ff', glow: '#ffffff', hard: 1.9,  from: 130, w: 4 }
  };
  var ORE_KEYS = ['quartz', 'emerald', 'ruby', 'gold', 'diamond'];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function hexA(hex, a) {
    var h = String(hex || '#3ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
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

  function cellCenterX(c) { return GX + c * CELL + CELL / 2; }
  function cellTopY(r) { return PLAY_TOP + r * CELL; }
  function cellCenterY(r) { return PLAY_TOP + r * CELL + CELL / 2; }
  function depthOf(r) { return Math.max(0, r) * ROW_M; }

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
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(Math.max(24, o.freq || 440), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + dur); }
      var g = c.createGain();
      var peak = o.gain == null ? 0.07 : o.gain;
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
      drill: function () {
        noise(0.09, 0.05, 1500, 0, 'bandpass', 2.4);
        tone({ freq: 190, to: 150, dur: 0.08, type: 'sawtooth', gain: 0.028 });
      },
      crack: function (deep) {
        noise(deep ? 0.34 : 0.22, deep ? 0.19 : 0.13, deep ? 760 : 1300, 0, 'lowpass', 0.9);
        tone({ freq: deep ? 96 : 150, to: 48, dur: deep ? 0.3 : 0.18, type: 'sine', gain: 0.1 });
      },
      ore: function (k) {
        var base = { quartz: 660, emerald: 740, ruby: 830, gold: 940, diamond: 1180 }[k] || 660;
        tone({ freq: base, dur: 0.1, type: 'triangle', gain: 0.06 });
        tone({ freq: base * 1.5, dur: 0.13, type: 'triangle', gain: 0.05, delay: 0.055 });
        if (k === 'gold' || k === 'diamond') {
          tone({ freq: base * 2, dur: 0.16, type: 'sine', gain: 0.04, delay: 0.12 });
        }
      },
      boom: function (big) {
        noise(big ? 0.52 : 0.3, big ? 0.24 : 0.15, big ? 620 : 1100, 0, 'lowpass', 0.7);
        tone({ freq: big ? 118 : 176, to: 30, dur: big ? 0.44 : 0.26, type: 'sine', gain: big ? 0.16 : 0.1 });
      },
      hurt: function () {
        tone({ freq: 300, to: 60, dur: 0.32, type: 'sawtooth', gain: 0.416 * 0.32 });
        noise(0.34, 0.13, 540, 0, 'lowpass', 0.7);
      },
      sell: function (big) {
        [523, 659, 784].forEach(function (f, i) {
          tone({ freq: f, dur: 0.12, type: 'triangle', gain: 0.055, delay: i * 0.06 });
        });
        if (big) {
          [1046, 1318].forEach(function (f, i) {
            tone({ freq: f, dur: 0.18, type: 'sine', gain: 0.05, delay: 0.2 + i * 0.08 });
          });
        }
      },
      upgrade: function () {
        [392, 523, 659, 880].forEach(function (f, i) {
          tone({ freq: f, dur: 0.14, type: 'triangle', gain: 0.06, delay: i * 0.055 });
        });
      },
      fever: function () {
        [392, 494, 587, 784, 988, 1175].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'square', gain: 0.05, delay: i * 0.05 });
        });
        noise(0.5, 0.09, 3000, 0, 'highpass', 1.1);
      },
      rescue: function () {
        [330, 392, 523, 392].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.06, delay: i * 0.09 });
        });
      },
      mile: function () {
        [523, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.2, type: 'sine', gain: 0.06, delay: i * 0.07 });
        });
      },
      over: function () {
        [440, 349, 262, 175, 131].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'sawtooth', gain: 0.07, delay: i * 0.13 });
        });
      },
      ui: function () { tone({ freq: 700, dur: 0.05, type: 'triangle', gain: 0.05 }); }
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
      '.nm-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060e;font-family:', FONT, ';}',
      '.nm-host [hidden]{display:none !important;}',
      '.nm-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nm-veil{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(62,231,255,0.15),rgba(4,6,14,0.93) 55%,rgba(4,6,14,0.985));}',
      '.nm-card{width:min(436px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(13,18,44,0.97),rgba(5,6,18,0.99));',
      'border:1.5px solid rgba(62,231,255,0.4);box-shadow:0 0 38px rgba(62,231,255,0.16),0 0 76px rgba(255,209,102,0.1);}',
      '.nm-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(62,231,255,0.8));}',
      '.nm-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nm-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9d7ff;opacity:0.9;}',
      '.nm-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f5;}',
      '.nm-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b0c4d8;}',
      '.nm-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.nm-rules b{color:#ffd166;font-weight:700;flex:0 0 62px;}',
      '.nm-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#5affc8 55%,#ffd166);box-shadow:0 6px 24px rgba(62,231,255,0.28);}',
      '.nm-btn:active{transform:scale(0.965);}',
      '.nm-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(62,231,255,0.36);',
      'background:rgba(62,231,255,0.08);color:#d9f6ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nm-btn2:active{transform:scale(0.97);}',
      '.nm-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8398b0;}',
      '.nm-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nm-stat{padding:9px 6px;border-radius:12px;background:rgba(62,231,255,0.08);border:1px solid rgba(62,231,255,0.22);}',
      '.nm-stat span{display:block;font-size:9.5px;letter-spacing:1.2px;color:#a8bde0;}',
      '.nm-stat strong{display:block;margin-top:2px;font-size:17px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.nm-over-title{margin-top:2px;font-size:21px;font-weight:800;letter-spacing:1.2px;color:#d8f8ff;}',
      '.nm-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nm-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(62,231,255,0.46);}',
      '.nm-pause-ico{font-size:38px;}',
      /* 업그레이드 바텀시트 */
      '.nm-sheet{position:absolute;left:0;right:0;bottom:0;z-index:9;padding:12px 12px calc(12px + env(safe-area-inset-bottom,0px));',
      'box-sizing:border-box;color:#eaf8ff;transform:translateY(104%);transition:transform 0.24s cubic-bezier(.2,.9,.25,1);',
      'background:linear-gradient(180deg,rgba(9,14,34,0.97),rgba(4,6,17,0.995));',
      'border-top:1.5px solid rgba(62,231,255,0.42);box-shadow:0 -14px 40px rgba(0,0,0,0.55);}',
      '.nm-sheet.on{transform:translateY(0);}',
      '.nm-sheet-h{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;}',
      '.nm-sheet-h b{font-size:14px;font-weight:800;letter-spacing:0.4px;color:#d8f8ff;}',
      '.nm-sheet-h span{font-size:11px;color:#8fb0cc;font-variant-numeric:tabular-nums;}',
      '.nm-sheet-x{width:30px;height:30px;flex:0 0 30px;border-radius:10px;border:1px solid rgba(62,231,255,0.34);',
      'background:rgba(62,231,255,0.1);color:#cdf3ff;font-size:15px;font-weight:800;cursor:pointer;}',
      '.nm-up{display:flex;align-items:center;gap:9px;padding:9px 10px;margin-bottom:7px;border-radius:14px;',
      'background:rgba(62,231,255,0.055);border:1px solid rgba(62,231,255,0.2);}',
      '.nm-up-ico{width:34px;height:34px;flex:0 0 34px;border-radius:10px;display:flex;align-items:center;justify-content:center;',
      'font-size:17px;background:rgba(62,231,255,0.12);border:1px solid rgba(62,231,255,0.26);}',
      '.nm-up-txt{flex:1 1 auto;min-width:0;text-align:left;}',
      '.nm-up-txt b{display:block;font-size:12.5px;font-weight:800;color:#e6f8ff;}',
      '.nm-up-txt em{display:block;font-style:normal;font-size:10.5px;color:#9fbdd6;margin-top:1px;}',
      '.nm-up-txt i{display:block;font-style:normal;font-size:10px;color:#f5c76a;margin-top:2px;font-variant-numeric:tabular-nums;}',
      '.nm-up-btn{flex:0 0 82px;padding:9px 4px;border-radius:11px;border:0;font-size:12px;font-weight:800;cursor:pointer;',
      'color:#04121a;background:linear-gradient(90deg,#3ee7ff,#5affc8);font-variant-numeric:tabular-nums;}',
      '.nm-up-btn:disabled{background:rgba(120,150,180,0.24);color:#7f95ab;cursor:default;}',
      '.nm-sheet-f{display:flex;gap:7px;margin-top:3px;}',
      '.nm-sheet-f button{flex:1 1 0;padding:10px 6px;border-radius:12px;border:1px solid rgba(255,209,102,0.4);',
      'background:rgba(255,209,102,0.1);color:#ffe6a8;font-size:12px;font-weight:800;cursor:pointer;}',
      '.nm-sheet-f button.sell{border-color:rgba(90,255,200,0.42);background:rgba(90,255,200,0.1);color:#b9ffe9;}',
      '@media (max-height:620px){',
      '.nm-veil{padding:6px;}',
      '.nm-card{padding:10px 13px 8px;border-radius:16px;}',
      '.nm-ico{font-size:25px;}',
      '.nm-title{font-size:18px;}',
      '.nm-sub{font-size:8px;letter-spacing:1.4px;}',
      '.nm-desc{display:none;}',
      '.nm-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.nm-rules li{margin-bottom:0;}',
      '.nm-rules b{flex:0 0 48px;}',
      '.nm-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nm-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nm-note{display:none;}',
      '.nm-stats{gap:5px;margin-top:8px;}',
      '.nm-stat{padding:5px 4px;}',
      '.nm-stat span{font-size:8.5px;}',
      '.nm-stat strong{font-size:14px;}',
      '.nm-over-title{font-size:16px;}',
      '.nm-scoreline{margin-top:4px;font-size:19px;}',
      '.nm-pause-ico{font-size:25px;}',
      '.nm-sheet{padding:8px 8px calc(8px + env(safe-area-inset-bottom,0px));}',
      '.nm-up{padding:6px 7px;margin-bottom:5px;gap:6px;}',
      '.nm-up-ico{width:26px;height:26px;flex:0 0 26px;font-size:13px;}',
      '.nm-up-txt b{font-size:11px;}',
      '.nm-up-txt em{font-size:9px;}',
      '.nm-up-txt i{display:none;}',
      '.nm-up-btn{flex:0 0 70px;padding:7px 3px;font-size:11px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nm-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nm-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nm-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 2-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nm-veil');
    var startCard = el('div', 'nm-card');
    startCard.appendChild(el('div', 'nm-ico', '⛏️'));
    startCard.appendChild(el('div', 'nm-title', '네온 던전 마이너'));
    startCard.appendChild(el('div', 'nm-sub', 'DEEP SHAFT · IDLE MINING ACTION'));
    startCard.appendChild(el('div', 'nm-desc',
      '네온 지하 광산을 파 내려가 광물을 캐고, 기지로 돌아와 판매하세요. ' +
      '드릴·연료·가방을 업그레이드하면 지하 100m 심층의 다이아 광맥이 기다립니다.'));
    var rules = el('ul', 'nm-rules');
    [
      ['이동', 'D패드 · 스와이프 · WASD'],
      ['채굴', '방향 유지 = 자동 굴착'],
      ['기지', '⬆ 버튼으로 귀환·판매'],
      ['FEVER', '8콤보 → 6초 ×2'],
      ['위험', '지뢰·용암 · 하트 3']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nm-btn', '⛏️ 채굴 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nm-note', 'U 업그레이드 / E 기지로 / Esc 일시정지'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 2-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nm-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nm-card');
    pauseCard.appendChild(el('div', 'nm-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'nm-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nm-desc', '갱도가 잠시 멈췄습니다. 준비되면 이어가세요.'));
    var resumeBtn = el('button', 'nm-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nm-btn2', '↺ 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nm-btn2', '← 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 2-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nm-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nm-card gm-result-card');
    overCard.appendChild(el('div', 'nm-ico', '⛏️'));
    var overTitle = el('div', 'nm-over-title hot', 'SHAFT COLLAPSED');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nm-sub', 'NEON MINER · DEEP SHAFT'));
    var overScoreLine = el('div', 'nm-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nm-stats');
    var overRefs = {};
    [['CREDITS', 'score'], ['BEST', 'best'], ['DEPTH', 'depth'], ['ORE', 'ore']].forEach(function (d) {
      var st = el('div', 'nm-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nm-btn', '↻ 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nm-btn2', '← 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nm-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 2-5. 업그레이드 바텀시트 ---------------- */
    var sheet = el('div', 'nm-sheet');
    var sheetHead = el('div', 'nm-sheet-h');
    var sheetTitle = el('b', '', '⬆ 장비 업그레이드');
    var sheetCoins = el('span', '', '0');
    var sheetX = el('button', 'nm-sheet-x', '✕');
    sheetX.type = 'button';
    sheetHead.appendChild(sheetTitle);
    sheetHead.appendChild(sheetCoins);
    sheetHead.appendChild(sheetX);
    sheet.appendChild(sheetHead);

    var upRowDefs = [
      { key: 'drill', ico: '🛠', name: '드릴 파워', unit: 'Lv' },
      { key: 'fuel', ico: '⛽', name: '연료 탱크', unit: 'Lv' },
      { key: 'bag', ico: '🎒', name: '수납 가방', unit: 'Lv' }
    ];
    var upRows = {};
    upRowDefs.forEach(function (d) {
      var row = el('div', 'nm-up');
      row.appendChild(el('div', 'nm-up-ico', d.ico));
      var txt = el('div', 'nm-up-txt');
      var b = el('b', '', d.name + ' Lv.1');
      var em = el('em', '', '');
      var i = el('i', '', '');
      txt.appendChild(b); txt.appendChild(em); txt.appendChild(i);
      row.appendChild(txt);
      var btn = el('button', 'nm-up-btn', '0');
      btn.type = 'button';
      row.appendChild(btn);
      sheet.appendChild(row);
      upRows[d.key] = { row: row, b: b, em: em, i: i, btn: btn };
    });

    var sheetFoot = el('div', 'nm-sheet-f');
    var sheetSell = el('button', 'sell', '💰 광물 판매');
    var sheetUp = el('button', '', '⬆ 기지로');
    sheetSell.type = 'button';
    sheetUp.type = 'button';
    sheetFoot.appendChild(sheetSell);
    sheetFoot.appendChild(sheetUp);
    sheet.appendChild(sheetFoot);
    host.appendChild(sheet);

    /* ---------------- 2-6. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var lastTs = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';                 /* ready | play | over */
    var sheetOpen = false;
    var time = 0;

    var rows = [];                       /* rows[r] = { cells: [...] } */
    var player = {
      row: BASE_ROW, col: START_COL,
      px: cellCenterX(START_COL), py: cellCenterY(BASE_ROW),
      face: 0,                           /* 0 down, 1 left, 2 up, 3 right */
      moving: null,
      digging: null,                     /* {r,c,prog,hp} */
      drillSpin: 0,
      lamp: 1
    };
    var camY = -80;
    var shake = 0;
    var flash = 0;

    var hearts = MAX_HEARTS;
    var fuel = 62;
    var bagUsed = 0;
    var bag = [];                        /* [{k, v}] */
    var credits = 0;
    var bestScore = (typeof A.best === 'number' ? A.best : 0);
    var maxDepth = 0;
    var oreCount = 0;
    var combo = 0;
    var comboT = 0;
    var fever = 0;
    var feverFired = false;
    var hurtCd = 0;
    var idleAcc = 0;
    var lastReport = -1;
    var reportT = 0;
    var market = 1;
    var marketT = 0;
    var mileT = 0;
    var hintT = 0;
    var hintMsg = '';
    var digSndT = 0;
    var toastT = 0;
    var toastMsg = '';
    var rescueT = 0;

    var parts = [];
    var pops = [];
    var dust = [];
    var bgCanvas = null;
    var rockSprites = [];

    for (var di = 0; di < 26; di++) {
      dust.push({ x: rand(0, VW), y: rand(PLAY_TOP, VH), vx: rand(-8, 8), vy: rand(-14, 6), s: rand(0.8, 2), a: rand(0.1, 0.34) });
    }

    /* 장비 */
    var gear = {
      drill: 1,
      fuel: 1,
      bag: 1
    };

    function drillPower() { return 1 + (gear.drill - 1) * 0.62; }
    function fuelMax() { return 60 + (gear.fuel - 1) * 30; }
    function bagMax() { return 10 + (gear.bag - 1) * 4; }
    function upCost(k) {
      var base = { drill: 65, fuel: 55, bag: 60 }[k];
      var gr = { drill: 1.78, fuel: 1.7, bag: 1.74 }[k];
      return Math.round(base * Math.pow(gr, gear[k] - 1));
    }
    function droneRate() { return (2 + maxDepth * 0.62) * market; }

    /* ---------------- 2-7. 월드 생성 ---------------- */
    function oreFor(depth) {
      var pool = [];
      for (var i = 0; i < ORE_KEYS.length; i++) {
        var o = ORES[ORE_KEYS[i]];
        if (depth >= o.from) { pool.push({ k: o.key, w: o.w + Math.max(0, (depth - o.from) * 0.08) }); }
      }
      var total = 0;
      for (var j = 0; j < pool.length; j++) { total += pool[j].w; }
      var roll = Math.random() * total;
      for (var m = 0; m < pool.length; m++) {
        roll -= pool[m].w;
        if (roll <= 0) { return pool[m].k; }
      }
      return 'quartz';
    }

    function genRow(r) {
      var depth = depthOf(r);
      var cells = [];
      var c;
      if (r <= BASE_ROW) {
        for (c = 0; c < COLS; c++) { cells.push({ t: 'empty' }); }
        return { r: r, cells: cells };
      }
      var lavaN = 0;
      for (c = 0; c < COLS; c++) {
        var roll = Math.random();
        var oreP = 0.13 + Math.min(0.1, depth * 0.00065);
        var caveP = 0.055 + (r > 40 ? 0.02 : 0);
        if (roll < caveP * 0.55) {
          cells.push({ t: 'empty' });
        } else if (roll < caveP * 0.55 + oreP) {
          var k = oreFor(depth);
          cells.push({ t: 'ore', k: k, hp: ORES[k].hard * (1 + depth / 260), dug: 0 });
        } else if (roll < caveP * 0.55 + oreP + (0.006 + Math.min(0.022, depth * 0.00016)) && r > 4 && lavaN < 2) {
          lavaN++;
          cells.push({ t: 'lava' });
        } else if (roll < caveP * 0.55 + oreP + (0.006 + Math.min(0.022, depth * 0.00016)) + (0.008 + Math.min(0.026, depth * 0.0002)) && r > 3) {
          cells.push({ t: 'mine' });
        } else {
          var hard = 0.55 + Math.min(0.62, depth * 0.0022) + rand(-0.06, 0.1);
          cells.push({ t: 'rock', hp: Math.max(0.4, hard), dug: 0 });
        }
      }
      /* 한 줄이 용암으로 완전히 막히지 않도록 보정 */
      var solidLava = 0;
      for (c = 0; c < COLS; c++) { if (cells[c].t === 'lava') { solidLava++; } }
      if (solidLava > 2) {
        for (c = COLS - 1; c >= 0 && solidLava > 2; c--) {
          if (cells[c].t === 'lava') { cells[c] = { t: 'rock', hp: 0.7, dug: 0 }; solidLava--; }
        }
      }
      return { r: r, cells: cells };
    }

    function ensureRow(r) {
      if (r < 0 || r > MAX_ROW) { return null; }
      while (rows.length <= r) {
        rows.push(genRow(rows.length));
      }
      return rows[r];
    }
    function cellAt(r, c) {
      if (c < 0 || c >= COLS || r < 0 || r > MAX_ROW) { return null; }
      var row = ensureRow(r);
      return row ? row.cells[c] : null;
    }

    function resetWorld() {
      rows = [];
      (function () {
        for (var r = 0; r <= 6; r++) { ensureRow(r); }
      })();
    }

    /* ---------------- 2-8. 이펙트 ---------------- */
    function burst(x, y, n, o) {
      o = o || {};
      for (var i = 0; i < n; i++) {
        var a = o.angle == null ? rand(0, TAU) : o.angle + rand(-0.6, 0.6);
        var sp = rand(o.spd0 == null ? 40 : o.spd0, o.spd1 == null ? 180 : o.spd1);
        parts.push({
          x: x, y: y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.lift || 0),
          life: 0, ttl: rand(0.3, o.ttl || 0.7),
          size: rand(1.4, o.size || 3.4),
          color: o.colors ? pick(o.colors) : (o.color || C.cyan),
          grav: o.grav == null ? 320 : o.grav,
          shape: o.shape || 'circle'
        });
      }
      if (parts.length > 420) { parts.splice(0, parts.length - 420); }
    }
    function ring(x, y, r1, color, ttl) {
      parts.push({ x: x, y: y, vx: 0, vy: 0, life: 0, ttl: ttl || 0.4, size: 2.4, color: color || C.cyan, grav: 0, shape: 'ring', r0: 4, r1: r1 || 44 });
    }
    function pop(x, y, text, color, size) {
      pops.push({ x: x, y: y, text: text, color: color || C.ink, life: 0, ttl: 0.95, size: size || 13 });
      if (pops.length > 26) { pops.shift(); }
    }
    function toast(msg, t) {
      toastMsg = msg; toastT = t || 1.7;
    }
    function shakeBy(v) { shake = Math.min(16, shake + v); }
    function flashBy(v) { flash = Math.min(1, flash + v); }

    function worldOf(r, c) { return { x: cellCenterX(c), y: cellCenterY(r) }; }

    /* ---------------- 2-9. 플레이어 동작 ---------------- */
    var intent = { dx: 0, dy: 0 };

    function setIntent(dx, dy) {
      intent.dx = dx; intent.dy = dy;
      if (dx < 0) { player.face = 1; }
      else if (dx > 0) { player.face = 3; }
      else if (dy < 0) { player.face = 2; }
      else if (dy > 0) { player.face = 0; }
    }
    function clearIntent() { intent.dx = 0; intent.dy = 0; }

    function atBase() { return player.row <= BASE_ROW && !player.moving; }

    function startMove(dx, dy) {
      var nr = player.row + dy, nc = player.col + dx;
      var cell = cellAt(nr, nc);
      if (!cell) { return false; }
      if (cell.t === 'lava') {
        hurt('용암이 흐릅니다! 우회하세요');
        return false;
      }
      player.moving = {
        fx: player.px, fy: player.py,
        tx: cellCenterX(nc), ty: cellCenterY(nr),
        t: 0, dur: 0.105, r: nr, c: nc
      };
      player.row = nr; player.col = nc;
      if (fuel > 0) { fuel = Math.max(0, fuel - 0.34); }
      burst(player.px, player.py + 8, 3, { color: hexA(C.cyan, 0.5), spd0: 10, spd1: 46, ttl: 0.34, grav: 90 });
      return true;
    }

    function beginDig(cell, r, c) {
      if (cell.t === 'mine') {
        mineBlast(r, c);
        return false;
      }
      if (cell.t === 'lava') {
        hurt('용암은 뚫을 수 없습니다');
        return false;
      }
      player.digging = { r: r, c: c, prog: 0, hp: cell.hp || 0.6, t: 0 };
      return true;
    }

    function completeDig() {
      var d = player.digging;
      if (!d) { return; }
      var cell = cellAt(d.r, d.c);
      player.digging = null;
      if (!cell) { return; }
      var w = worldOf(d.r, d.c);

      if (cell.t === 'ore') {
        var o = ORES[cell.k];
        addCombo();
        var mult = (fever > 0 ? 2 : 1);
        if (bagUsed < bagMax()) {
          bag.push({ k: cell.k });
          bagUsed++;
          oreCount++;
          /* 콤보 크레딧 — 판매와 별개로 즉시 소액 적립 */
          var bonus = Math.round((2 + combo * 0.9) * mult);
          credits += bonus;
          pop(w.x, w.y - 8, '+' + fmt(bonus), o.glow, 12);
        } else {
          pop(w.x, w.y - 8, '가방 FULL', C.ember, 11);
          toast('가방이 가득 찼습니다 · 기지에서 판매하세요', 1.4);
        }
        burst(w.x, w.y, fever > 0 ? 20 : 12, { colors: [o.color, o.glow, C.white], spd0: 60, spd1: 220, size: 3.6, ttl: 0.7, lift: 30 });
        ring(w.x, w.y, fever > 0 ? 52 : 36, o.color, 0.42);
        SFX.ore(cell.k);
        shakeBy(fever > 0 ? 4.5 : 2.4);
      } else {
        burst(w.x, w.y, 10, { colors: ['#8db4e0', '#4d6d96', C.cyan], spd0: 40, spd1: 170, size: 3, ttl: 0.55 });
        SFX.crack(d.r > 45);
        shakeBy(1.6);
      }

      var wasOre = cell.t === 'ore';
      cell.t = 'empty';
      cell.hp = 0;
      cell.k = null;
      fuel = Math.max(0, fuel - (wasOre ? 1.0 : 0.85));
      /* 파낸 자리로 자동 전진 */
      player.moving = {
        fx: player.px, fy: player.py,
        tx: w.x, ty: w.y, t: 0, dur: 0.09,
        r: d.r, c: d.c
      };
      player.row = d.r; player.col = d.c;
      var dep = depthOf(d.r);
      if (dep > maxDepth) {
        maxDepth = dep;
        if (maxDepth >= mileT + 30) {
          mileT = Math.floor(maxDepth / 30) * 30;
          var bb = 60 + mileT * 4;
          credits += bb;
          pop(w.x, w.y - 24, 'DEPTH ' + mileT + 'm +' + fmt(bb), C.gold, 14);
          SFX.mile();
          ring(w.x, w.y, 70, C.gold, 0.6);
        }
        if (dep >= 100 && mileT < 90) {
          /* 100m 첫 도달 보너스 */
          mileT = 90;
          credits += 400;
          toast('지하 100m 심층 도달! +400 크레딧', 2.2);
          SFX.mile();
        }
      }
    }

    function addCombo() {
      combo++;
      comboT = COMBO_WINDOW;
      if (combo >= FEVER_COMBO && fever <= 0 && !feverFired) {
        triggerFever();
      }
    }

    function triggerFever() {
      fever = FEVER_TIME;
      feverFired = true;
      combo = 0;
      toast('⛏ HYPER DRILL FEVER! 암반 일격 파괴 · 점수 ×2', 2.4);
      SFX.fever();
      shakeBy(9);
      flashBy(0.5);
      var w = { x: player.px, y: player.py };
      burst(w.x, w.y, 34, { colors: [C.gold, C.cyan, C.white, C.pink], spd0: 90, spd1: 330, size: 4.4, ttl: 0.9, lift: 40 });
      ring(w.x, w.y, 96, C.gold, 0.7);
    }

    function hurt(msg) {
      if (hurtCd > 0 || over) { return; }
      hurtCd = 1.2;
      hearts = Math.max(0, hearts - 1);
      flashBy(0.72);
      shakeBy(10);
      SFX.hurt();
      combo = 0;
      pop(player.px, player.py - 22, '-1 ♥', C.red, 14);
      if (msg) { toast(msg, 1.3); }
      burst(player.px, player.py, 16, { colors: [C.red, C.pink, C.white], spd0: 50, spd1: 210, size: 3.4 });
      if (hearts <= 0) {
        gameOver();
      }
    }

    function mineBlast(r, c) {
      var cell = cellAt(r, c);
      if (!cell || cell.t !== 'mine') { return; }
      var w = worldOf(r, c);
      cell.t = 'empty';
      burst(w.x, w.y, 30, { colors: [C.ember, C.red, C.gold, '#6a2a12'], spd0: 80, spd1: 320, size: 4.6, ttl: 0.8, lift: 30 });
      ring(w.x, w.y, 78, C.ember, 0.55);
      SFX.boom(true);
      shakeBy(13);
      flashBy(0.55);
      hurt('지뢰 폭발!');
      player.moving = { fx: player.px, fy: player.py, tx: w.x, ty: w.y, t: 0, dur: 0.12, r: r, c: c };
      player.row = r; player.col = c;
      fuel = Math.max(0, fuel - 1);
    }

    function hurtLavaTouch(r, c) {
      var w = worldOf(r, c);
      if (hurtCd > 0) { return; }
      hurt('용암에 닿았습니다');
      burst(w.x, w.y, 12, { colors: [C.ember, C.gold, C.red], spd0: 40, spd1: 150, size: 3.4, lift: 40 });
    }

    function rescue() {
      var lost = 0;
      if (bagUsed > 0) {
        lost = Math.ceil(bagUsed * 0.5);
        bagUsed -= lost;
        bag.length = bagUsed;
      }
      player.moving = null;
      player.digging = null;
      player.row = BASE_ROW;
      player.col = START_COL;
      player.px = cellCenterX(START_COL);
      player.py = cellCenterY(BASE_ROW);
      fuel = fuelMax() * 0.35;
      rescueT = 2.2;
      SFX.rescue();
      toast('연료 고갈 · 구조대가 기지로 끌어올렸습니다' + (lost ? ' (광물 -' + lost + ')' : ''), 2.6);
      clearIntent();
    }

    function sellAll(silent) {
      if (!bagUsed) { return 0; }
      var total = 0;
      for (var i = 0; i < bag.length; i++) {
        var o = ORES[bag[i].k];
        total += Math.round(o.value * market * (fever > 0 ? 2 : 1));
      }
      credits += total;
      bag.length = 0;
      bagUsed = 0;
      if (!silent) {
        pop(player.px, player.py - 26, '+' + fmt(total) + ' 크레딧', C.green, 16);
        SFX.sell(total >= 400);
        ring(player.px, player.py, 54, C.green, 0.5);
      }
      return total;
    }

    function arriveBase() {
      if (player.row !== BASE_ROW) { return; }
      if (bagUsed > 0) { sellAll(false); }
      if (hearts < MAX_HEARTS) {
        hearts = MAX_HEARTS;
        pop(player.px, player.py - 40, '♥ 충전', C.pink, 12);
      }
      comboT = 0; combo = 0;
    }

    function tryAct() {
      if (!intent.dx && !intent.dy) { return; }
      if (player.digging || player.moving) { return; }
      var dx = intent.dx, dy = intent.dy;
      var nr = player.row + dy, nc = player.col + dx;
      var cell = cellAt(nr, nc);
      if (!cell) { return; }
      if (cell.t === 'empty') {
        startMove(dx, dy);
        return;
      }
      if (cell.t === 'lava') {
        hurtLavaTouch(nr, nc);
        return;
      }
      /* 고체 → 굴착 시작 */
      beginDig(cell, nr, nc);
    }

    function upgradeRowApply(key) {
      var cost = upCost(key);
      if (credits < cost) { toast('크레딧이 부족합니다', 1.1); SFX.ui(); return false; }
      credits -= cost;
      gear[key]++;
      if (key === 'fuel') { fuel = Math.min(fuelMax(), fuel + 30); }
      SFX.upgrade();
      toast('장비 업그레이드! ' + ({ drill: '드릴 파워', fuel: '연료 탱크', bag: '수납 가방' }[key]) + ' Lv.' + gear[key], 1.8);
      renderSheet();
      return true;
    }

    /* ---------------- 2-10. 입력 ---------------- */
    var keys = {};
    var ptr = null;
    var dpadCenter = { x: 104, y: 754, r: 66 };

    var btnUp = { x: 350, y: 690, w: 118, h: 46 };
    var btnBase = { x: 350, y: 744, w: 118, h: 46 };

    function hitRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
    function hitCircle(p, c) { var dx = p.x - c.x, dy = p.y - c.y; return dx * dx + dy * dy <= c.r * c.r; }

    function openSheet() {
      if (!started || over) { return; }
      sheetOpen = true;
      sheet.classList.add('on');
      player.digging = null;
      clearIntent();
      renderSheet();
      SFX.ui();
    }
    function closeSheet() {
      sheetOpen = false;
      sheet.classList.remove('on');
      SFX.ui();
    }

    function renderSheet() {
      sheetCoins.textContent = '🪙 ' + fmt(credits) + ' 크레딧';
      upRowDefs.forEach(function (d) {
        var r = upRows[d.key];
        var lv = gear[d.key];
        var cost = upCost(d.key);
        r.b.textContent = d.name + ' Lv.' + lv;
        if (d.key === 'drill') { r.em.textContent = '굴착 속도 ×' + (1 + (lv - 1) * 0.62).toFixed(2) + ' · 심층 암반 대응'; }
        if (d.key === 'fuel') { r.em.textContent = '연료 ' + fuelMax() + ' → ' + (60 + lv * 30) + ' · 심층 왕복 여유'; }
        if (d.key === 'bag') { r.em.textContent = '수납 ' + bagMax() + ' → ' + (10 + lv * 4) + ' 칸 · 한 번에 더 많이'; }
        r.i.textContent = '다음 ' + fmt(cost) + ' 크레딧';
        r.btn.textContent = fmt(cost);
        r.btn.disabled = credits < cost;
      });
    }

    function elevator() {
      if (!started || over) { return; }
      player.digging = null;
      clearIntent();
      if (player.row <= BASE_ROW) { arriveBase(); return; }
      var dep = depthOf(player.row);
      var cost = Math.max(1.5, dep * 0.12);
      fuel = Math.max(0, fuel - cost);
      player.row = BASE_ROW;
      player.col = START_COL;
      player.px = cellCenterX(START_COL);
      player.py = cellCenterY(BASE_ROW);
      player.moving = null;
      camY = Math.min(camY, cellCenterY(BASE_ROW) - VH * 0.62);
      SFX.ui();
      burst(player.px, player.py, 14, { colors: [C.cyan, C.white, C.violet], spd0: 40, spd1: 180, size: 3, lift: 40 });
      toast('기지 복귀 · 광물 자동 판매', 1.4);
      arriveBase();
    }

    function toVirtual(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) / Math.max(1, rect.width) * VW,
        y: (e.clientY - rect.top) / Math.max(1, rect.height) * VH
      };
    }

    function dpadDir(p) {
      var dx = p.x - dpadCenter.x, dy = p.y - dpadCenter.y;
      if (dx * dx + dy * dy > (dpadCenter.r + 26) * (dpadCenter.r + 26)) { return null; }
      if (Math.abs(dx) < 14 && Math.abs(dy) < 14) { return null; }
      if (Math.abs(dx) > Math.abs(dy)) { return { dx: dx > 0 ? 1 : -1, dy: 0 }; }
      return { dx: 0, dy: dy > 0 ? 1 : -1 };
    }

    function onPointerDown(e) {
      if (destroyed || !started || over || paused) { return; }
      var p = toVirtual(e);
      if (sheetOpen) { return; }
      if (hitRect(p, btnUp)) { openSheet(); return; }
      if (hitRect(p, btnBase)) { elevator(); return; }
      var dir = null;
      if (hitCircle(p, dpadCenter)) {
        dir = dpadDir(p);
        if (!dir) { dir = { dx: 0, dy: 1 }; }
        ptr = { mode: 'pad', id: e.pointerId };
        setIntent(dir.dx, dir.dy);
        tryAct();
        if (e.preventDefault) { e.preventDefault(); }
        return;
      }
      ptr = { mode: 'swipe', id: e.pointerId, sx: p.x, sy: p.y, active: false };
      if (e.preventDefault) { e.preventDefault(); }
    }

    function onPointerMove(e) {
      if (destroyed || !ptr || ptr.id !== e.pointerId) { return; }
      var p = toVirtual(e);
      if (ptr.mode === 'pad') {
        var dir = dpadDir(p);
        if (dir) { setIntent(dir.dx, dir.dy); }
        return;
      }
      var dx = p.x - ptr.sx, dy = p.y - ptr.sy;
      if (!ptr.active && Math.abs(dx) + Math.abs(dy) > 12) { ptr.active = true; }
      if (ptr.active) {
        if (Math.abs(dx) > Math.abs(dy) * 1.15) { setIntent(dx > 0 ? 1 : -1, 0); }
        else if (Math.abs(dy) > Math.abs(dx) * 1.15) { setIntent(0, dy > 0 ? 1 : -1); }
      }
      if (e.preventDefault) { e.preventDefault(); }
    }

    function onPointerUp(e) {
      if (destroyed) { return; }
      if (!ptr || (e && e.pointerId != null && ptr.id !== e.pointerId)) { return; }
      ptr = null;
      clearIntent();
    }

    function onKeyDown(e) {
      if (destroyed || !started || over) { return; }
      var k = e.key;
      if (k === 'Escape') { setPaused(!paused); return; }
      if (k === 'u' || k === 'U') { if (sheetOpen) { closeSheet(); } else { openSheet(); } return; }
      if (k === 'e' || k === 'E') { elevator(); return; }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { setIntent(-1, 0); tryAct(); if (e.preventDefault) { e.preventDefault(); } return; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { setIntent(1, 0); tryAct(); if (e.preventDefault) { e.preventDefault(); } return; }
      if (k === 'ArrowUp' || k === 'w' || k === 'W') { setIntent(0, -1); tryAct(); if (e.preventDefault) { e.preventDefault(); } return; }
      if (k === 'ArrowDown' || k === 's' || k === 'S') { setIntent(0, 1); tryAct(); if (e.preventDefault) { e.preventDefault(); } return; }
    }
    function onKeyUp(e) {
      if (destroyed) { return; }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ArrowRight' || k === 'd' || k === 'D' ||
        k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'ArrowDown' || k === 's' || k === 'S') {
        clearIntent();
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over) { setPaused(true); }
    }

    /* ---------------- 2-11. 업데이트 ---------------- */
    function update(dt) {
      time += dt;
      if (shake > 0) { shake = Math.max(0, shake - dt * 34); }
      if (flash > 0) { flash = Math.max(0, flash - dt * 2.2); }
      if (hurtCd > 0) { hurtCd -= dt; }
      if (toastT > 0) { toastT -= dt; }
      if (rescueT > 0) { rescueT -= dt; }

      /* 시장 등락 */
      marketT += dt;
      market = 0.92 + Math.sin(marketT * 0.19) * 0.16 + Math.sin(marketT * 0.07 + 1.3) * 0.06;

      if (paused || over) { updateFx(dt); return; }

      /* 피버 */
      if (fever > 0) {
        fever = Math.max(0, fever - dt);
        if (fever <= 0) { feverFired = false; combo = 0; }
        if (Math.random() < dt * 26) {
          burst(player.px + rand(-16, 16), player.py + rand(-16, 16), 1,
            { colors: [C.gold, C.cyan, C.white], spd0: 20, spd1: 90, size: 3.4, ttl: 0.6, lift: 30 });
        }
      }

      /* 콤보 감쇠 */
      if (comboT > 0) {
        comboT -= dt;
        if (comboT <= 0) { combo = 0; if (fever <= 0) { feverFired = false; } }
      }

      /* 이동 트윈 */
      if (player.moving) {
        var mv = player.moving;
        mv.t += dt;
        var k = clamp(mv.t / mv.dur, 0, 1);
        var e = easeOutCubic(k);
        player.px = lerp(mv.fx, mv.tx, e);
        player.py = lerp(mv.fy, mv.ty, e);
        if (k >= 1) {
          player.moving = null;
          player.px = mv.tx; player.py = mv.ty;
          if (player.row <= BASE_ROW) { arriveBase(); }
          /* 연속 입력 유지 시 다음 동작 */
        }
        player.drillSpin += (fever > 0 ? 26 : 12) * dt;
        updateFx(dt);
        updateCamera(dt);
        return;
      }

      /* 굴착 */
      if (player.digging) {
        var d = player.digging;
        var cell = cellAt(d.r, d.c);
        if (!cell || cell.t === 'empty') {
          player.digging = null;
        } else {
          if (fuel <= 0) {
            player.digging = null;
            rescue();
            updateFx(dt); updateCamera(dt);
            return;
          }
          var rate = (drillPower() / Math.max(0.3, d.hp)) * (fever > 0 ? 26 : 1);
          d.prog += dt * rate;
          player.drillSpin += (fever > 0 ? 34 : 20) * dt;
          digSndT -= dt;
          if (digSndT <= 0) {
            digSndT = fever > 0 ? 0.045 : 0.1;
            SFX.drill();
            var w = worldOf(d.r, d.c);
            burst(w.x + rand(-10, 10), w.y + rand(4, 16), fever > 0 ? 3 : 1,
              { colors: ['#9fd0ff', C.cyan, '#dff6ff'], spd0: 30, spd1: 150, size: 2.6, ttl: 0.35, angle: -1.9, grav: 420 });
            if (fever > 0) { shakeBy(0.5); }
          }
          if (d.prog >= 1) {
            completeDig();
          }
        }
        updateFx(dt);
        updateCamera(dt);
        return;
      }

      /* 입력 → 행동 */
      if (intent.dx || intent.dy) {
        tryAct();
      }

      /* 기지 방치 수익 */
      if (player.row <= BASE_ROW) {
        var gain = droneRate() * dt;
        credits += gain;
        idleAcc += gain;
        if (idleAcc >= 5) {
          pop(player.px + rand(-26, 26), player.py - rand(6, 30), '+' + fmt(idleAcc), C.green, 11);
          idleAcc = 0;
        }
      }

      updateFx(dt);
      updateCamera(dt);

      /* 최고 기록 실시간 보고 */
      reportT -= dt;
      if (reportT <= 0) {
        reportT = 0.8;
        var sc = Math.floor(credits);
        if (sc > bestScore) {
          bestScore = sc;
          if (typeof A.setBest === 'function') { try { A.setBest(sc); } catch (e) { } }
        }
      }
    }

    function updateCamera(dt) {
      var target = player.py - VH * 0.62;
      if (player.row <= BASE_ROW) { target = -82; }
      var k = 1 - Math.pow(0.0016, dt);
      camY = lerp(camY, clamp(target, -82, MAX_ROW * CELL), Math.min(1, k));
    }

    function updateFx(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.ttl) { parts.splice(i, 1); continue; }
        if (p.shape === 'ring') { continue; }
        p.vy += p.grav * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.92, dt * 60);
      }
      for (var j = pops.length - 1; j >= 0; j--) {
        var q = pops[j];
        q.life += dt;
        q.y -= dt * 26;
        if (q.life >= q.ttl) { pops.splice(j, 1); }
      }
      for (var k = 0; k < dust.length; k++) {
        var s = dust[k];
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.y < PLAY_TOP) { s.y = VH; s.x = rand(0, VW); }
        if (s.x < 0) { s.x = VW; }
        if (s.x > VW) { s.x = 0; }
      }
    }

    /* ---------------- 2-12. 그리기 ---------------- */
    function buildRockSprites() {
      var TS = CELL - 3;
      for (var v = 0; v < 3; v++) {
        var c = document.createElement('canvas');
        c.width = Math.round(TS * 2);
        c.height = Math.round(TS * 2);
        var g = c.getContext('2d');
        g.scale(2, 2);
        var rg = g.createLinearGradient(0, 0, TS, TS);
        rg.addColorStop(0, '#12203c');
        rg.addColorStop(0.55, '#0c1528');
        rg.addColorStop(1, '#070d1c');
        g.fillStyle = rg;
        rr(g, 0, 0, TS, TS, 7);
        g.fill();
        g.strokeStyle = 'rgba(88,132,190,0.26)';
        g.lineWidth = 1;
        g.stroke();
        g.strokeStyle = 'rgba(70,110,160,0.28)';
        g.lineWidth = 1;
        if (v === 0) {
          g.beginPath();
          g.moveTo(7, TS * 0.32);
          g.lineTo(TS * 0.44, TS * 0.46);
          g.lineTo(TS * 0.62, TS * 0.72);
          g.stroke();
          g.beginPath();
          g.moveTo(TS - 8, TS * 0.22);
          g.lineTo(TS * 0.66, TS * 0.4);
          g.stroke();
        } else if (v === 1) {
          g.beginPath();
          g.moveTo(TS * 0.18, TS - 6);
          g.lineTo(TS * 0.36, TS * 0.52);
          g.lineTo(TS * 0.72, TS * 0.3);
          g.stroke();
        } else {
          g.beginPath();
          g.moveTo(6, TS * 0.62);
          g.lineTo(TS * 0.4, TS * 0.54);
          g.lineTo(TS * 0.58, TS * 0.18);
          g.stroke();
          g.beginPath();
          g.moveTo(TS * 0.5, TS - 7);
          g.lineTo(TS * 0.62, TS * 0.66);
          g.stroke();
        }
        rockSprites.push(c);
      }
    }

    function buildBackdropCache() {
      if (!canvas.width || !canvas.height) { return; }
      if (!bgCanvas) { bgCanvas = document.createElement('canvas'); }
      bgCanvas.width = canvas.width;
      bgCanvas.height = canvas.height;
      var g = bgCanvas.getContext('2d');
      g.setTransform(bgCanvas.width / VW, 0, 0, bgCanvas.height / VH, 0, 0);
      var grad = g.createLinearGradient(0, 0, 0, VH);
      grad.addColorStop(0, '#050a18');
      grad.addColorStop(0.45, '#060814');
      grad.addColorStop(1, '#0a0518');
      g.fillStyle = grad;
      g.fillRect(0, 0, VW, VH);
      var r1 = g.createRadialGradient(VW * 0.2, VH * 0.22, 6, VW * 0.2, VH * 0.22, VW * 0.8);
      r1.addColorStop(0, 'rgba(62,231,255,0.10)');
      r1.addColorStop(1, 'rgba(62,231,255,0)');
      g.fillStyle = r1;
      g.fillRect(0, 0, VW, VH);
      var r2 = g.createRadialGradient(VW * 0.86, VH * 0.72, 6, VW * 0.86, VH * 0.72, VW * 0.7);
      r2.addColorStop(0, 'rgba(255,86,209,0.09)');
      r2.addColorStop(1, 'rgba(255,86,209,0)');
      g.fillStyle = r2;
      g.fillRect(0, 0, VW, VH);
      g.strokeStyle = 'rgba(70,110,160,0.07)';
      g.lineWidth = 1;
      for (var y = 0; y < VH; y += 46) {
        g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(VW, y + 0.5); g.stroke();
      }
    }

    function drawBackdrop() {
      if (bgCanvas) {
        ctx.drawImage(bgCanvas, 0, 0, VW, VH);
        for (var di2 = 0; di2 < dust.length; di2++) {
          var dd = dust[di2];
          ctx.fillStyle = 'rgba(160,220,255,' + dd.a.toFixed(2) + ')';
          ctx.fillRect(dd.x, dd.y, dd.s, dd.s);
        }
        return;
      }
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#050a18');
      g.addColorStop(0.45, '#060814');
      g.addColorStop(1, '#0a0518');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      /* 성운 */
      var r1 = ctx.createRadialGradient(VW * 0.2, VH * 0.22, 6, VW * 0.2, VH * 0.22, VW * 0.8);
      r1.addColorStop(0, 'rgba(62,231,255,0.10)');
      r1.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = r1;
      ctx.fillRect(0, 0, VW, VH);
      var r2 = ctx.createRadialGradient(VW * 0.86, VH * 0.72, 6, VW * 0.86, VH * 0.72, VW * 0.7);
      r2.addColorStop(0, 'rgba(255,86,209,0.09)');
      r2.addColorStop(1, 'rgba(255,86,209,0)');
      ctx.fillStyle = r2;
      ctx.fillRect(0, 0, VW, VH);

      for (var i = 0; i < dust.length; i++) {
        var d = dust[i];
        ctx.fillStyle = 'rgba(160,220,255,' + d.a.toFixed(2) + ')';
        ctx.fillRect(d.x, d.y, d.s, d.s);
      }
    }

    function drawBase() {
      var y = cellTopY(BASE_ROW) - camY;
      if (y < PLAY_TOP - 120 || y > VH + 60) { return; }
      var top = y - 30;
      /* 기지 플랫폼 */
      var g = ctx.createLinearGradient(0, top, 0, y + CELL);
      g.addColorStop(0, 'rgba(18,32,62,0.98)');
      g.addColorStop(1, 'rgba(8,14,30,0.98)');
      ctx.fillStyle = g;
      ctx.fillRect(0, top, VW, 30 + CELL);
      ctx.strokeStyle = 'rgba(62,231,255,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, top + 0.5); ctx.lineTo(VW, top + 0.5); ctx.stroke();
      /* 네온 스트립 */
      for (var x = 6; x < VW; x += 26) {
        ctx.fillStyle = 'rgba(62,231,255,' + (0.18 + 0.1 * Math.sin(time * 2 + x * 0.08)).toFixed(2) + ')';
        ctx.fillRect(x, top + 5, 16, 2);
      }

      /* 엘리베이터 (col 4) */
      var ex = cellCenterX(START_COL);
      ctx.fillStyle = 'rgba(62,231,255,0.10)';
      rr(ctx, ex - 22, top + 8, 44, CELL + 12, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(62,231,255,0.7)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = 'rgba(62,231,255,0.9)';
      ctx.font = '700 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⬆', ex, top + 22);
      ctx.font = '700 8px ' + FONT;
      ctx.fillStyle = 'rgba(169,215,255,0.85)';
      ctx.fillText('BASE', ex, top + CELL + 6);

      /* 판매 터미널 */
      var tx = cellCenterX(7);
      ctx.fillStyle = 'rgba(90,255,200,0.12)';
      rr(ctx, tx - 18, top + 12, 36, 32, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,255,200,0.65)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(180,255,232,0.9)';
      ctx.font = '800 11px ' + FONT;
      ctx.fillText('SELL', tx, top + 29);
      ctx.font = '700 7.5px ' + FONT;
      ctx.fillStyle = 'rgba(150,230,210,0.8)';
      ctx.fillText('SELL', tx, top + 48);

      /* 기지 위 지표 */
      ctx.fillStyle = 'rgba(3,6,14,0.65)';
      ctx.fillRect(0, top - 52, VW, 52);
      ctx.fillStyle = 'rgba(62,231,255,0.75)';
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText('SURFACE STATION · 0m', 12, top - 34);
      ctx.fillStyle = 'rgba(140,175,205,0.75)';
      ctx.font = '700 8px ' + FONT;
      ctx.fillText('드론 자동 채굴 +' + fmt(droneRate()) + '/s · 심도 비례', 12, top - 20);
    }

    function tileRound(r, c) { return { x: GX + c * CELL + 1.5, y: cellTopY(r) + 1.5, w: CELL - 3, h: CELL - 3 }; }

    function drawCell(r, c, cell) {
      var b = tileRound(r, c);
      var sy = b.y - camY;
      if (sy > VH + 40 || sy + b.h < PLAY_TOP - 40) { return; }

      if (cell.t === 'empty') {
        ctx.fillStyle = 'rgba(8,14,28,0.55)';
        rr(ctx, b.x, sy, b.w, b.h, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(62,231,255,0.06)';
        ctx.lineWidth = 1;
        ctx.stroke();
        return;
      }

      if (cell.t === 'lava') {
        var lg = ctx.createLinearGradient(b.x, sy, b.x, sy + b.h);
        lg.addColorStop(0, '#ff8a2b');
        lg.addColorStop(0.5, '#ff4d2b');
        lg.addColorStop(1, '#ffb347');
        ctx.fillStyle = lg;
        rr(ctx, b.x, sy, b.w, b.h, 7);
        ctx.fill();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#3d0a06';
        for (var i = 0; i < 3; i++) {
          var bx = b.x + 8 + ((i * 13 + time * 9) % (b.w - 16));
          var by = sy + b.h - 6 - Math.abs(Math.sin(time * 1.6 + i)) * 12;
          ctx.beginPath(); ctx.arc(bx, by, 3.2, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255,209,102,0.75)';
        ctx.lineWidth = 1.2;
        rr(ctx, b.x, sy, b.w, b.h, 7);
        ctx.stroke();
        return;
      }

      if (cell.t === 'mine') {
        var pulse = 0.55 + 0.45 * Math.sin(time * 6 + r);
        var mg = ctx.createLinearGradient(b.x, sy, b.x, sy + b.h);
        mg.addColorStop(0, '#2a1020');
        mg.addColorStop(1, '#160812');
        ctx.fillStyle = mg;
        rr(ctx, b.x, sy, b.w, b.h, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,84,104,0.9)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.save();
        ctx.shadowColor = C.red;
        ctx.shadowBlur = 12 * pulse;
        ctx.fillStyle = 'rgba(255,86,110,' + (0.55 + pulse * 0.4).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(b.x + b.w / 2, sy + b.h / 2, 7.5, 0, TAU); ctx.fill();
        ctx.restore();
        var sxc = b.x + b.w / 2, syc = sy + b.h / 2;
        ctx.fillStyle = '#ffd7dd';
        rr(ctx, sxc - 6.5, syc - 7, 13, 11, 4.5);
        ctx.fill();
        ctx.fillStyle = '#5c1020';
        ctx.beginPath(); ctx.arc(sxc - 3, syc - 2, 1.9, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(sxc + 3, syc - 2, 1.9, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffd7dd';
        rr(ctx, sxc - 3.4, syc + 4, 6.8, 3.4, 1.6);
        ctx.fill();
        ctx.fillStyle = 'rgba(92,16,32,0.9)';
        ctx.fillRect(sxc - 0.7, syc + 4, 1.4, 3.4);
        return;
      }

      /* 암반 / 광물 — 미리 그려 둔 스프라이트 */
      var spr = rockSprites[(r * 7 + c * 3) % 3] || rockSprites[0];
      if (spr) {
        ctx.drawImage(spr, b.x, sy, b.w, b.h);
      } else {
        ctx.fillStyle = '#0c1528';
        rr(ctx, b.x, sy, b.w, b.h, 7);
        ctx.fill();
      }

      if (cell.t === 'ore' && cell.k) {
        var o = ORES[cell.k];
        var gl = 0.7 + 0.3 * Math.sin(time * 3 + (r + c) * 0.9);
        ctx.save();
        ctx.shadowColor = o.color;
        ctx.shadowBlur = 10 * gl;
        ctx.fillStyle = hexA(o.color, 0.9);
        var cx = b.x + b.w * 0.5, cy = sy + b.h * 0.52;
        if (cell.k === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(cx, cy - 10); ctx.lineTo(cx + 8, cy - 2);
          ctx.lineTo(cx + 5, cy + 9); ctx.lineTo(cx - 5, cy + 9);
          ctx.lineTo(cx - 8, cy - 2); ctx.closePath();
          ctx.fill();
        } else if (cell.k === 'gold') {
          rr(ctx, cx - 9, cy - 6, 18, 12, 3); ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(cx - 9, cy + 5); ctx.lineTo(cx - 3, cy - 8);
          ctx.lineTo(cx + 9, cy - 3); ctx.lineTo(cx + 4, cy + 8);
          ctx.closePath(); ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = hexA(o.glow, 0.55 + gl * 0.3);
        ctx.beginPath(); ctx.arc(cx - 3, cy - 3, 2.2, 0, TAU); ctx.fill();
      }

      /* 굴착 중인 타일 */
      if (player.digging && player.digging.r === r && player.digging.c === c) {
        var pr = clamp(player.digging.prog, 0, 1);
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, sy + b.h / 2, b.w * 0.38, -Math.PI / 2, -Math.PI / 2 + TAU * pr);
        ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        rr(ctx, b.x, sy, b.w, b.h, 7);
        ctx.fill();
      }
    }

    function faceAngle() {
      return player.face === 0 ? Math.PI / 2 : player.face === 1 ? Math.PI : player.face === 2 ? -Math.PI / 2 : 0;
    }

    function drawPlayer() {
      var x = player.px;
      var y = player.py - camY;
      var dig = !!player.digging || !!player.moving;
      var a = faceAngle();

      /* 램프 빛 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var lg = ctx.createRadialGradient(x, y, 4, x, y, 88);
      lg.addColorStop(0, 'rgba(62,231,255,0.20)');
      lg.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(x, y, 88, 0, TAU); ctx.fill();
      ctx.restore();

      /* 그림자 */
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(x, y + 15, 13, 4.5, 0, 0, TAU); ctx.fill();

      /* 몸체 */
      ctx.save();
      ctx.translate(x, y);
      var bodyG = ctx.createLinearGradient(0, -16, 0, 16);
      bodyG.addColorStop(0, '#2ee7ff');
      bodyG.addColorStop(1, '#1478b8');
      ctx.fillStyle = bodyG;
      rr(ctx, -11, -8, 22, 22, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(214,249,255,0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      /* 헬멧 */
      ctx.fillStyle = '#d9fbff';
      ctx.beginPath(); ctx.arc(0, -10, 8.5, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(62,231,255,0.9)';
      ctx.beginPath(); ctx.arc(0, -10, 6.4, Math.PI, TAU); ctx.fill();
      /* 헤드 램프 */
      ctx.save();
      ctx.shadowColor = C.gold; ctx.shadowBlur = 10;
      ctx.fillStyle = C.gold;
      ctx.beginPath(); ctx.arc(0, -15, 2.6, 0, TAU); ctx.fill();
      ctx.restore();

      /* 드릴 팔 */
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = '#9fd0ff';
      rr(ctx, 10, -3.4, 8, 6.8, 3);
      ctx.fill();
      ctx.save();
      ctx.translate(20, 0);
      if (dig) { ctx.rotate(player.drillSpin * 3.2); }
      ctx.fillStyle = fever > 0 ? C.gold : '#dff6ff';
      ctx.beginPath();
      ctx.moveTo(0, -5); ctx.lineTo(7, 0); ctx.lineTo(0, 5); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = fever > 0 ? '#fff3c8' : '#9fd0ff';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      ctx.restore();

      /* 피버 오라 */
      if (fever > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var og = ctx.createRadialGradient(0, 0, 6, 0, 0, 34);
        og.addColorStop(0, 'rgba(255,209,102,0.42)');
        og.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = og;
        ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,209,102,' + (0.4 + 0.3 * Math.sin(time * 9)).toFixed(2) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, 20 + Math.sin(time * 5) * 2.4, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawFx() {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var k = 1 - p.life / p.ttl;
        var sy = p.y - camY;
        if (sy < -40 || sy > VH + 40) { continue; }
        if (p.shape === 'ring') {
          ctx.globalAlpha = Math.max(0, k * 0.9);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.6, p.size * k);
          ctx.beginPath();
          ctx.arc(p.x, sy, lerp(p.r0 || 4, p.r1 || 40, 1 - k), 0, TAU);
          ctx.stroke();
        } else {
          ctx.globalAlpha = Math.max(0, k);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, sy, Math.max(0.4, p.size * (0.4 + k * 0.8)), 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      for (var j = 0; j < pops.length; j++) {
        var q = pops[j];
        var qk = 1 - q.life / q.ttl;
        ctx.globalAlpha = Math.max(0, Math.min(1, qk * 1.6));
        ctx.fillStyle = q.color;
        ctx.font = '800 ' + q.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(q.text, q.x, q.y - camY);
      }
      ctx.globalAlpha = 1;
    }

    function drawDepthRuler() {
      var top = Math.max(BASE_ROW, Math.floor((camY - PLAY_TOP + 0) / CELL) - 1);
      var bottom = Math.min(MAX_ROW, Math.ceil((camY + VH) / CELL) + 1);
      for (var r = top; r <= bottom; r++) {
        var sy = cellTopY(r) - camY;
        if (sy < PLAY_TOP || sy > VH) { continue; }
        var isMile = r % 10 === 0;
        ctx.fillStyle = isMile ? 'rgba(255,209,102,0.55)' : 'rgba(140,180,215,0.22)';
        ctx.fillRect(VW - 9, sy, isMile ? 6 : 3, 1);
        if (isMile) {
          ctx.fillStyle = 'rgba(255,209,102,0.8)';
          ctx.font = '700 8px ' + FONT;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText((r * ROW_M) + 'm', VW - 12, sy + 5);
        }
      }
    }

    function drawHud() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(6,10,24,0.97)');
      g.addColorStop(1, 'rgba(6,10,24,0.86)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.fillStyle = 'rgba(62,231,255,0.5)';
      ctx.fillRect(0, HUD_H - 1.5, VW, 1.5);

      /* 하트 */
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < MAX_HEARTS; i++) {
        var on = i < hearts;
        ctx.save();
        if (on) { ctx.shadowColor = C.pink; ctx.shadowBlur = 9; }
        ctx.fillStyle = on ? C.pink : 'rgba(255,86,209,0.16)';
        ctx.font = '700 15px ' + FONT;
        ctx.fillText('♥', 12 + i * 17, 18);
        ctx.restore();
      }

      /* 크레딧 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,209,102,0.95)';
      ctx.font = '800 16px ' + FONT;
      ctx.fillText(fmt(credits), VW - 12, 18);
      ctx.fillStyle = 'rgba(160,190,215,0.75)';
      ctx.font = '700 8px ' + FONT;
      ctx.fillText('CREDITS · BEST ' + fmt(bestScore), VW - 12, 33);

      /* 연료 게이지 */
      var fy = 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(150,195,225,0.85)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillText('FUEL', 12, fy + 4);
      var fbx = 48, fbw = 166;
      ctx.fillStyle = 'rgba(62,231,255,0.12)';
      rr(ctx, fbx, fy - 4, fbw, 10, 5); ctx.fill();
      var fp = clamp(fuel / fuelMax(), 0, 1);
      var fg = ctx.createLinearGradient(fbx, 0, fbx + fbw, 0);
      fg.addColorStop(0, fp < 0.25 ? C.red : C.cyan);
      fg.addColorStop(1, fp < 0.25 ? C.ember : C.green);
      ctx.fillStyle = fg;
      rr(ctx, fbx, fy - 4, Math.max(0, fbw * fp), 10, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(120,190,225,0.35)';
      ctx.lineWidth = 1;
      rr(ctx, fbx, fy - 4, fbw, 10, 5); ctx.stroke();

      /* 가방 게이지 */
      ctx.fillStyle = 'rgba(150,195,225,0.85)';
      ctx.font = '700 8.5px ' + FONT;
      ctx.fillText('BAG', 228, fy + 4);
      var bbx = 258, bbw = 100;
      ctx.fillStyle = 'rgba(90,255,200,0.12)';
      rr(ctx, bbx, fy - 4, bbw, 10, 5); ctx.fill();
      var bp = clamp(bagUsed / bagMax(), 0, 1);
      ctx.fillStyle = bp >= 1 ? C.ember : C.green;
      rr(ctx, bbx, fy - 4, Math.max(0, bbw * bp), 10, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(120,225,195,0.35)';
      ctx.lineWidth = 1;
      rr(ctx, bbx, fy - 4, bbw, 10, 5); ctx.stroke();
      ctx.fillStyle = 'rgba(190,235,220,0.9)';
      ctx.font = '700 8px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(bagUsed + '/' + bagMax(), bbx + bbw + 4, fy + 4);

      /* 심도 */
      ctx.fillStyle = 'rgba(220,240,255,0.95)';
      ctx.font = '800 15px ' + FONT;
      ctx.fillText(Math.round(depthOf(player.row)) + 'm', 12, 76);
      ctx.fillStyle = 'rgba(150,185,215,0.72)';
      ctx.font = '700 8px ' + FONT;
      ctx.fillText('DEPTH · MAX ' + maxDepth + 'm', 12, 90);

      /* 업그레이드 레벨 요약 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(170,205,230,0.8)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('DR' + gear.drill + ' · FU' + gear.fuel + ' · BG' + gear.bag, VW - 12, 76);
      ctx.fillStyle = 'rgba(255,209,102,0.75)';
      ctx.fillText('MARKET ×' + market.toFixed(2), VW - 12, 90);

      /* 콤보 / 피버 */
      if (fever > 0) {
        var ft = '⛏ HYPER DRILL FEVER ' + fever.toFixed(1) + 's';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,209,102,0.95)';
        ctx.font = '800 12px ' + FONT;
        ctx.fillText(ft, VW / 2, 66);
        ctx.fillStyle = 'rgba(255,209,102,0.18)';
        ctx.fillRect(VW / 2 - 110, 73, 220, 3);
        ctx.fillStyle = C.gold;
        ctx.fillRect(VW / 2 - 110, 73, 220 * (fever / FEVER_TIME), 3);
      } else if (combo > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(62,231,255,0.95)';
        ctx.font = '800 13px ' + FONT;
        ctx.fillText('COMBO ×' + combo, VW / 2, 66);
        ctx.fillStyle = 'rgba(62,231,255,0.16)';
        ctx.fillRect(VW / 2 - 52, 73, 104, 3);
        ctx.fillStyle = C.cyan;
        ctx.fillRect(VW / 2 - 52, 73, 104 * clamp(comboT / COMBO_WINDOW, 0, 1), 3);
      }
    }

    function drawControls() {
      /* D패드 */
      var cx = dpadCenter.x, cy = dpadCenter.y, r = dpadCenter.r;
      ctx.save();
      ctx.fillStyle = 'rgba(9,16,36,0.66)';
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(62,231,255,0.32)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(62,231,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, r - 13, 0, TAU); ctx.stroke();

      var dirs = [
        { dx: 0, dy: -1, x: cx, y: cy - 40, g: '▲' },
        { dx: 0, dy: 1, x: cx, y: cy + 40, g: '▼' },
        { dx: -1, dy: 0, x: cx - 40, y: cy, g: '◀' },
        { dx: 1, dy: 0, x: cx + 40, y: cy, g: '▶' }
      ];
      for (var i = 0; i < dirs.length; i++) {
        var d = dirs[i];
        var on = intent.dx === d.dx && intent.dy === d.dy;
        ctx.fillStyle = on ? 'rgba(62,231,255,0.34)' : 'rgba(62,231,255,0.12)';
        ctx.beginPath(); ctx.arc(d.x, d.y, 17, 0, TAU); ctx.fill();
        ctx.fillStyle = on ? '#eaffff' : 'rgba(190,235,255,0.82)';
        ctx.font = '700 13px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(d.g, d.x, d.y + 1);
      }
      /* 중앙 드릴 아이콘 */
      ctx.fillStyle = 'rgba(255,209,102,0.16)';
      ctx.beginPath(); ctx.arc(cx, cy, 20, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,209,102,0.92)';
      ctx.font = '700 15px ' + FONT;
      ctx.fillText(fever > 0 ? '⚡' : '⛏', cx, cy + 1);
      ctx.restore();

      /* 우측 버튼 */
      var btns = [
        { r: btnUp, label: '⬆ 업그레이드', sub: 'U', accent: C.cyan },
        { r: btnBase, label: '🏠 기지로', sub: '판매 · 회복', accent: C.gold }
      ];
      for (var k = 0; k < btns.length; k++) {
        var b = btns[k].r;
        ctx.save();
        ctx.fillStyle = 'rgba(10,18,40,0.82)';
        rr(ctx, b.x, b.y, b.w, b.h, 13); ctx.fill();
        ctx.strokeStyle = hexA(btns[k].accent, 0.55);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#eaf9ff';
        ctx.font = '800 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(btns[k].label, b.x + b.w / 2, b.y + b.h / 2 - 4);
        ctx.fillStyle = 'rgba(150,190,220,0.7)';
        ctx.font = '700 8px ' + FONT;
        ctx.fillText(btns[k].sub, b.x + b.w / 2, b.y + b.h / 2 + 10);
        ctx.restore();
      }

      /* 가방이 가득 찼을 때 기지 버튼 강조 */
      if (bagUsed >= bagMax()) {
        var pulse = 0.4 + 0.4 * Math.sin(time * 6);
        ctx.strokeStyle = 'rgba(255,209,102,' + pulse.toFixed(2) + ')';
        ctx.lineWidth = 2;
        rr(ctx, btnBase.x - 2, btnBase.y - 2, btnBase.w + 4, btnBase.h + 4, 15);
        ctx.stroke();
      }
      if (fuel <= fuelMax() * 0.2 && player.row > 0) {
        var pf = 0.35 + 0.4 * Math.sin(time * 7);
        ctx.strokeStyle = 'rgba(255,84,104,' + pf.toFixed(2) + ')';
        ctx.lineWidth = 2;
        rr(ctx, btnBase.x - 2, btnBase.y - 2, btnBase.w + 4, btnBase.h + 4, 15);
        ctx.stroke();
      }
    }

    function drawBanners() {
      if (toastT > 0 && toastMsg) {
        var a = Math.min(1, toastT * 2.4);
        ctx.globalAlpha = a;
        ctx.font = '700 11px ' + FONT;
        var w = ctx.measureText(toastMsg).width + 26;
        ctx.fillStyle = 'rgba(6,12,28,0.92)';
        rr(ctx, VW / 2 - w / 2, HUD_H + 8, w, 26, 13); ctx.fill();
        ctx.strokeStyle = 'rgba(62,231,255,0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#dff6ff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(toastMsg, VW / 2, HUD_H + 21);
        ctx.globalAlpha = 1;
      }
      if (rescueT > 0) {
        var aa = Math.min(1, rescueT);
        ctx.globalAlpha = aa * 0.5;
        ctx.fillStyle = C.red;
        ctx.fillRect(0, HUD_H, VW, 4);
        ctx.globalAlpha = 1;
      }
    }

    function draw() {
      var sx = 0, sy = 0;
      if (shake > 0.2) {
        sx = rand(-shake, shake);
        sy = rand(-shake, shake);
      }
      ctx.save();
      ctx.translate(sx, sy);
      drawBackdrop();

      /* 월드 컷 (HUD 아래) */
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, PLAY_TOP - 6, VW, VH - PLAY_TOP + 6);
      ctx.clip();

      drawDepthRuler();

      /* 베이스 줄보다 위쪽은 지표 처리 */
      var r0 = Math.max(BASE_ROW, Math.floor((camY - PLAY_TOP) / CELL) - 2);
      var r1 = Math.min(MAX_ROW, Math.ceil((camY + VH) / CELL) + 2);
      for (var r = r0; r <= r1; r++) {
        var row = rows[r] ? rows[r] : ensureRow(r);
        if (!row) { continue; }
        for (var c = 0; c < COLS; c++) {
          drawCell(r, c, row.cells[c]);
        }
      }
      drawBase();
      drawPlayer();
      drawFx();
      ctx.restore();

      /* HUD · 컨트롤 */
      drawHud();
      if (!over) { drawControls(); }
      drawBanners();

      if (flash > 0.01) {
        ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.22).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      ctx.restore();
    }

    /* ---------------- 2-13. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) {
        player.digging = null;
        clearIntent();
        if (sheetOpen) { closeSheet(); }
      }
    }

    function startRun() {
      hearts = MAX_HEARTS;
      fuel = fuelMax();
      bagUsed = 0; bag.length = 0;
      credits = 0; oreCount = 0;
      maxDepth = 0; combo = 0; comboT = 0; fever = 0; feverFired = false;
      hurtCd = 0; idleAcc = 0; mileT = 0; lastReport = -1; reportT = 0;
      marketT = 0; market = 1; toastT = 0; rescueT = 0;
      parts.length = 0; pops.length = 0;
      player.row = BASE_ROW; player.col = START_COL;
      player.px = cellCenterX(START_COL);
      player.py = cellCenterY(BASE_ROW);
      player.moving = null; player.digging = null; player.face = 0;
      camY = -82;
      over = false; phase = 'play';
      gear = { drill: 1, fuel: 1, bag: 1 };
      resetWorld();
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      sheetOpen = false;
      sheet.classList.remove('on');
      paused = false;
      started = true;
      renderSheet();
      if (typeof A.addPlay === 'function') { try { A.addPlay(); } catch (e) { } }
    }

    function gameOver() {
      if (over) { return; }
      over = true;
      phase = 'over';
      player.digging = null;
      clearIntent();
      if (sheetOpen) { closeSheet(); }
      if (bagUsed > 0) { sellAll(true); }
      var sc = Math.floor(credits);
      if (sc > bestScore) { bestScore = sc; }
      if (typeof A.setBest === 'function') { try { A.setBest(bestScore); } catch (e) { } }
      overScoreLine.textContent = fmt(sc) + ' 크레딧';
      overRefs.score.textContent = fmt(sc);
      overRefs.best.textContent = fmt(Math.max(sc, bestScore));
      overRefs.depth.textContent = maxDepth + 'm';
      overRefs.ore.textContent = oreCount + '개';
      overNote.textContent = maxDepth >= 100
        ? '지하 100m 심층까지 파 내려갔습니다! 다음엔 더 깊이.'
        : '드릴·연료·가방을 올리면 더 깊은 광맥이 열립니다.';
      overVeil.hidden = false;
      SFX.over();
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
      rows.length = 0; parts.length = 0; pops.length = 0; dust.length = 0;
      rockSprites.length = 0; bgCanvas = null;
    }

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
      buildBackdropCache();
    }

    var fpsFrames = 0, fpsAcc = 0, fpsAvg = 60;

    var loop = function (ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;
      fpsFrames++;
      fpsAcc += rdt;
      if (fpsAcc >= 0.5) { fpsAvg = fpsFrames / fpsAcc; fpsFrames = 0; fpsAcc = 0; }
      if (paused) { draw(); return; }
      update(rdt);
      draw();
    };

    /* ---------------- 2-14. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); startRun(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    sheetX.addEventListener('click', closeSheet);
    sheetSell.addEventListener('click', function () {
      if (player.row <= BASE_ROW) { sellAll(false); } else { toast('기지에서만 판매할 수 있습니다 · ⬆ 기지로', 1.6); SFX.ui(); }
      renderSheet();
    });
    sheetUp.addEventListener('click', function () { closeSheet(); elevator(); });
    upRowDefs.forEach(function (d) {
      upRows[d.key].btn.addEventListener('click', function () { upgradeRowApply(d.key); });
    });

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
    if (typeof A.best === 'number') { bestScore = A.best; }

    buildRockSprites();
    resetWorld();
    resize();
    renderSheet();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 2-15. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, score: Math.floor(credits), best: Math.floor(bestScore),
          depth: depthOf(player.row), maxDepth: maxDepth,
          row: player.row, col: player.col,
          hearts: hearts, fuel: Math.round(fuel * 10) / 10, fuelMax: fuelMax(),
          bag: bagUsed, bagMax: bagMax(), ore: oreCount,
          combo: combo, fever: Math.round(fever * 10) / 10,
          gear: { drill: gear.drill, fuel: gear.fuel, bag: gear.bag },
          market: Math.round(market * 100) / 100,
          digging: !!player.digging, moving: !!player.moving,
          sheet: sheetOpen, paused: paused, over: over, fps: Math.round(fpsAvg)
        };
      },
      __qaStart: function () { startRun(); return this.__qa(); },
      __qaGive: function (k, n) {
        var key = ORES[k] ? k : 'quartz';
        for (var i = 0; i < (n || 1); i++) {
          if (bagUsed < bagMax()) { bag.push({ k: key }); bagUsed++; oreCount++; }
        }
        return this.__qa();
      },
      __qaFuel: function (v) { fuel = (v == null ? fuelMax() : v); return this.__qa(); },
      __qaCredits: function (v) { credits = Math.max(0, Number(v) || 0); return this.__qa(); },
      __qaHearts: function (v) { hearts = (v == null ? MAX_HEARTS : v); return this.__qa(); },
      __qaGoto: function (r, c) {
        ensureRow(Math.min(MAX_ROW, r + 2));
        player.row = clamp(r, 0, MAX_ROW);
        player.col = clamp(c == null ? START_COL : c, 0, COLS - 1);
        player.moving = null; player.digging = null;
        player.px = cellCenterX(player.col);
        player.py = cellCenterY(player.row);
        if (player.row > 0) { maxDepth = Math.max(maxDepth, depthOf(player.row)); }
        else { arriveBase(); }
        camY = clamp(player.py - VH * 0.62, -82, MAX_ROW * CELL);
        return this.__qa();
      },
      __qaDig: function (n) {
        var k = n || 1;
        var guard = 0;
        while (k > 0 && guard < 400) {
          guard++;
          if (!player.digging) {
            var nr = player.row + 1, nc = player.col;
            var cell = cellAt(nr, nc);
            if (!cell) { break; }
            if (cell.t === 'empty') {
              player.row = nr;
              player.px = cellCenterX(nc); player.py = cellCenterY(nr);
              continue;
            }
            if (cell.t === 'lava') { break; }
            player.digging = { r: nr, c: nc, prog: 0, hp: cell.hp || 0.6, t: 0 };
          }
          completeDig();
          k--;
        }
        return this.__qa();
      },
      __qaSell: function () { sellAll(false); return this.__qa(); },
      __qaUpgrade: function (key) { upgradeRowApply(key); return this.__qa(); },
      __qaFever: function () { fever = FEVER_TIME; feverFired = true; return this.__qa(); },
      __qaHurt: function () { hurtCd = 0; hearts = Math.max(0, hearts - 1); if (hearts <= 0) { gameOver(); } return this.__qa(); },
      __qaMine: function (r, c) { mineBlast(r, c); return this.__qa(); },
      __qaRescue: function () { fuel = 0; rescue(); return this.__qa(); },
      __qaOver: function () { hearts = 0; gameOver(); return this.__qa(); },
      __qaOpenSheet: function () { openSheet(); return this.__qa(); },
      __qaCloseSheet: function () { closeSheet(); return this.__qa(); },
      __qaElevator: function () { elevator(); return this.__qa(); },
      __qaCell: function (r, c) { var cl = cellAt(r, c); return cl ? { t: cl.t, k: cl.k || null, hp: cl.hp || 0 } : null; },
      __qaSetIntent: function (dx, dy) { setIntent(dx, dy); return this.__qa(); },
      __qaClearIntent: function () { clearIntent(); return this.__qa(); },
      __qaWorld: function (r0, r1) {
        var out = [];
        for (var r = r0; r <= r1; r++) {
          var row = ensureRow(r);
          if (!row) { continue; }
          out.push(row.cells.map(function (c) { return c.t === 'ore' ? 'o' : c.t === 'rock' ? 'r' : c.t === 'mine' ? 'm' : c.t === 'lava' ? 'l' : '.'; }).join(''));
        }
        return out;
      }
    };
    return inst;
  }

  /* ==========================================================================
   * 3. 포털 등록 · 카드 프리뷰
   * ========================================================================== */
  GL.register({
    id: 'neon-miner',
    title: '네온 던전 마이너: 지하 채굴',
    name: '네온 던전 마이너: 지하 채굴',
    icon: '\u26CF\uFE0F',
    genre: '방치/타이쿤',
    isNew: false,
    create: create,
    desc: '네온 지하 광산을 파 내려가 광물(시안 쿼츠·에메랄드·루비·골드·다이아)을 캐고, 지상 기지로 돌아와 판매하는 채굴 방치·액션! 하단 D패드(꾹 누르면 연속)와 스와이프·WASD/화살표로 이동·굴착하고, 상단 업그레이드 바텀시트에서 드릴 파워·연료 탱크·수납 가방을 올려 지하 100m 심층에 도전합니다. 지뢰는 폭발하고 용암은 통과 불가(하트 3개), 연속 채굴 8콤보에서 ⛏ HYPER DRILL FEVER 6초 = 암반 일격 파괴 + 점수 ×2 + 네온 파편 폭발! 기지에 서 있으면 채굴 드론이 최고 심도에 비례해 자동 수익을 냅니다.',
    accents: ['#3ee7ff', '#ffd166'],
    keywords: '채굴 광산 광부 마이너 마이닝 던전 지하 방치 타이쿤 업그레이드 드릴 연료 가방 광물 다이아 쿼츠 에메랄드 루비 골드 피버 콤보 4인 동시대전 릴레이 miner mining idle dig',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#05090f');
      bg.addColorStop(0.5, '#060a18');
      bg.addColorStop(1, '#0a0518');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      var rg = c2.createRadialGradient(w * 0.5, h * 0.42, 4, w * 0.5, h * 0.42, w * 0.7);
      rg.addColorStop(0, 'rgba(62,231,255,0.16)');
      rg.addColorStop(1, 'rgba(62,231,255,0)');
      c2.fillStyle = rg;
      c2.fillRect(0, 0, w, h);

      /* 암반 격자 */
      var cell = w / 7;
      for (var r = 0; r < 8; r++) {
        for (var c = 0; c < 7; c++) {
          var x = c * cell + cell * 0.06;
          var y = h * 0.2 + r * cell * 0.92;
          if (y > h) { continue; }
          c2.fillStyle = 'rgba(14,24,46,0.9)';
          c2.beginPath();
          var rad = cell * 0.14;
          c2.moveTo(x + rad, y);
          c2.lineTo(x + cell * 0.88 - rad, y);
          c2.quadraticCurveTo(x + cell * 0.88, y, x + cell * 0.88, y + rad);
          c2.lineTo(x + cell * 0.88, y + cell * 0.8 - rad);
          c2.quadraticCurveTo(x + cell * 0.88, y + cell * 0.8, x + cell * 0.88 - rad, y + cell * 0.8);
          c2.lineTo(x + rad, y + cell * 0.8);
          c2.quadraticCurveTo(x, y + cell * 0.8, x, y + cell * 0.8 - rad);
          c2.lineTo(x, y + rad);
          c2.quadraticCurveTo(x, y, x + rad, y);
          c2.fill();
          c2.strokeStyle = 'rgba(88,140,200,0.18)';
          c2.lineWidth = 0.8;
          c2.stroke();
        }
      }

      /* 광맥 */
      var ores = [
        [1, 2, '#3ee7ff'], [3, 1, '#5affc8'], [5, 3, '#ff5468'],
        [2, 5, '#ffd166'], [4, 5, '#c9f0ff'], [6, 2, '#3ee7ff'], [0, 5, '#5affc8']
      ];
      for (var i = 0; i < ores.length; i++) {
        var ox = ores[i][0] * cell + cell * 0.47;
        var oy = h * 0.2 + ores[i][1] * cell * 0.92 + cell * 0.4;
        var gl = 0.55 + 0.45 * Math.sin(t * 3 + i);
        c2.save();
        c2.shadowColor = ores[i][2];
        c2.shadowBlur = 12 * gl;
        c2.fillStyle = ores[i][2];
        c2.beginPath();
        c2.moveTo(ox, oy - cell * 0.2);
        c2.lineTo(ox + cell * 0.17, oy);
        c2.lineTo(ox, oy + cell * 0.2);
        c2.lineTo(ox - cell * 0.17, oy);
        c2.closePath();
        c2.fill();
        c2.restore();
      }

      /* 광부 */
      var mx = w * 0.36, my = h * 0.52 + Math.sin(t * 2.2) * 3;
      c2.save();
      c2.translate(mx, my);
      var bg2 = c2.createLinearGradient(0, -16, 0, 16);
      bg2.addColorStop(0, '#2ee7ff');
      bg2.addColorStop(1, '#1478b8');
      c2.fillStyle = bg2;
      c2.beginPath();
      c2.arc(0, 0, w * 0.055, 0, Math.PI * 2);
      c2.fill();
      c2.fillStyle = '#d9fbff';
      c2.beginPath();
      c2.arc(0, -w * 0.024, w * 0.038, Math.PI, Math.PI * 2);
      c2.fill();
      c2.fillStyle = '#ffd166';
      c2.beginPath();
      c2.arc(0, -w * 0.055, w * 0.014, 0, Math.PI * 2);
      c2.fill();
      /* 드릴 */
      c2.save();
      c2.rotate(Math.PI / 2 + Math.sin(t * 9) * 0.12);
      c2.fillStyle = '#dff6ff';
      c2.beginPath();
      c2.moveTo(w * 0.05, -w * 0.02);
      c2.lineTo(w * 0.11, 0);
      c2.lineTo(w * 0.05, w * 0.02);
      c2.closePath();
      c2.fill();
      c2.restore();
      c2.restore();

      /* 스파크 */
      for (var s = 0; s < 6; s++) {
        var sx2 = mx + w * 0.10 + Math.cos(t * 3 + s) * w * 0.05;
        var sy2 = my + w * 0.06 + Math.sin(t * 4 + s) * w * 0.04;
        c2.fillStyle = 'rgba(255,209,102,' + (0.35 + 0.4 * Math.sin(t * 6 + s)).toFixed(2) + ')';
        c2.fillRect(sx2, sy2, 2, 2);
      }

      /* 심도 게이지 */
      c2.strokeStyle = 'rgba(255,209,102,0.5)';
      c2.lineWidth = 1.6;
      c2.beginPath();
      c2.moveTo(w * 0.9, h * 0.18);
      c2.lineTo(w * 0.9, h * 0.82);
      c2.stroke();
      c2.fillStyle = 'rgba(255,209,102,0.9)';
      c2.beginPath();
      c2.arc(w * 0.9, h * 0.82 - (h * 0.55) * (0.5 + 0.5 * Math.sin(t * 0.5)), 3.4, 0, Math.PI * 2);
      c2.fill();
    }
  });
})();
