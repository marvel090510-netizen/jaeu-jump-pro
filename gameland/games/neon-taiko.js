/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON TAIKO DRUM — MATSURI BEAT  (id: neon-taiko)
 * ----------------------------------------------------------------------------
 *  v6.0 신작 1호 (99번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 횡스크롤 2버튼(빨간 DON 중앙 타격 / 파란 KAT 테두리 타격) 네온 마츠리 북치기.
 *    · 하단 대형 터치 패드 좌(DON) · 우(KAT) + 키보드 D/F(돈) · J/K(카츠) 동시 지원.
 *    · 노트 3계열 : 일반 돈/카츠 · 대형 황금 노트(양쪽 아무 버튼이나 보너스) ·
 *      드럼롤 연타 노트(지나가는 동안 폭풍 연타 + 불꽃 파티클).
 *    · 3곡 스테이지 — BPM 110 → 135 → 160 자동 진행.
 *    · 15콤보 달성 → 🎆 MATSURI FEVER 6초(황금 레인 + 점수 ×2 + 폭죽 배경).
 *    · 판정 PERFECT / GOOD / MISS + 콤보 배수 + 라이프 게이지 클리어·게임오버.
 *
 *  연출
 *    · 네온 마츠리 배경(도리이 · 등불 · 연등 줄) · 박자 펄스 레인 · 판정 링 ·
 *      타격 파티클 · 불꽃 드럼롤 · 화면 흔들림 · 콤보 팝 · 피버 폭죽
 *    · WebAudio — 묵직한 북소리(DON) · 맑은 림샷(KAT) · 박자 킥/셰이커 ·
 *      피버 팡파르 · 게임오버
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

  var HUD_H = 100;
  var GAUGE_Y = 100;

  var JUDGE_X = 122;
  var DON_Y = 442;
  var KAT_Y = 336;
  var LANE_TOP = 310;
  var LANE_BOT = 468;
  var NOTE_R = 21;

  var PAD_TOP = 626;
  var PAD_DON_X = 138;
  var PAD_KAT_X = 342;
  var PAD_CY = 748;
  var PAD_R = 92;

  var SPD = 430;                     /* 노트 진행 px/s */
  var PERFECT_WIN = 0.078;
  var GOOD_WIN = 0.148;
  var MISS_AFTER = 0.152;
  var LEAD_IN = 1.8;

  var COMBO_FEVER = 15;
  var FEVER_TIME = 6;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#05040d', bg1: '#0d0718', bg2: '#1a0a1e',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff4f68', ember: '#ff9a3c', ink: '#eef7ff',
    dim: '#6a7396', white: '#ffffff'
  };

  var STAGES = [
    { name: '아카리 마츠리', sub: 'AKARI MATSURI', bpm: 110, bars: 18, diff: 1, accent: '#3ee7ff' },
    { name: '네온 하나비', sub: 'NEON HANABI', bpm: 135, bars: 20, diff: 2, accent: '#ff56d1' },
    { name: '미드나잇 다이코', sub: 'MIDNIGHT DAIKO', bpm: 160, bars: 22, diff: 3, accent: '#ffd166' }
  ];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

  function hexA(hex, a) {
    var h = String(hex || '#3ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* 결정론적 난수 — 같은 곡은 같은 채보 */
  function seeded(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return (s >>> 0) / 4294967296;
    };
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 북 · 림샷 · 박자 · 팡파르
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
          master.gain.value = 0.34;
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
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(24, o.freq || 440), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + dur); }
      var g = c.createGain();
      var peak = o.gain == null ? 0.1 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + (o.attack || 0.008));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    }
    function noise(dur, gain, freq, delay, type, q) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.6);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 1500, t0);
      f.Q.value = q == null ? 1.1 : q;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.1), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    var PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      don: function (big) {
        tone({ freq: 186, to: 62, dur: big ? 0.3 : 0.22, type: 'sine', gain: big ? 0.3 : 0.22 });
        tone({ freq: 372, to: 150, dur: 0.09, type: 'triangle', gain: 0.08 });
        noise(big ? 0.14 : 0.09, big ? 0.11 : 0.07, 480, 0, 'lowpass', 0.7);
      },
      kat: function (big) {
        noise(big ? 0.11 : 0.07, big ? 0.2 : 0.14, 3400, 0, 'bandpass', 1.4);
        tone({ freq: 1620, to: 980, dur: 0.05, type: 'square', gain: big ? 0.09 : 0.06 });
      },
      tick: function () { noise(0.035, 0.05, 5200, 0, 'highpass', 1.2); },
      kick: function () { tone({ freq: 96, to: 44, dur: 0.16, type: 'sine', gain: 0.12 }); },
      shaker: function () { noise(0.045, 0.035, 7200, 0, 'highpass', 1.5); },
      fever: function () {
        [523, 659, 784, 1046, 1319].forEach(function (f, i) {
          tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.07, delay: i * 0.07 });
        });
        noise(0.4, 0.09, 2600, 0.1, 'bandpass', 0.8);
      },
      combo: function (n) {
        var f = PENTA[clamp(Math.floor(n / 5), 0, PENTA.length - 1)];
        tone({ freq: f, dur: 0.09, type: 'triangle', gain: 0.06 });
      },
      miss: function () {
        tone({ freq: 168, to: 96, dur: 0.2, type: 'sawtooth', gain: 0.09 });
        noise(0.12, 0.05, 300, 0, 'lowpass', 0.8);
      },
      clear: function () {
        [392, 523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'triangle', gain: 0.08, delay: i * 0.09 });
        });
      },
      over: function () {
        [392, 311, 247, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'sawtooth', gain: 0.07, delay: i * 0.13 });
        });
      },
      ui: function () { tone({ freq: 720, dur: 0.06, type: 'triangle', gain: 0.07 }); }
    };
  }

  /* ==========================================================================
   * 2. 채보 생성 — 패턴 라이브러리 · 결정론적
   * ========================================================================== */
  /* 각 패턴: [박자 오프셋, 레인(0=DON, 1=KAT)] */
  var PATTERNS = {
    quarter: function (d) {
      return d >= 3 ? [[0, 0], [1, 1], [2, 0], [3, 1]] : [[0, 0], [1, 1], [2, 0], [3, 0]];
    },
    eight: function () {
      var out = [];
      for (var i = 0; i < 8; i++) { out.push([i * 0.5, i % 2 ? 1 : 0]); }
      return out;
    },
    synco: function () {
      return [[0, 0], [0.5, 0], [1.5, 1], [2, 0], [2.5, 1], [3, 1]];
    },
    donrush: function () {
      return [[0, 0], [1, 0], [2, 0], [2.5, 0], [3, 0]];
    },
    katroll: function () {
      return [[0, 1], [0.75, 1], [1.5, 1], [2.25, 1], [3, 1]];
    },
    gallop: function () {
      return [[0, 0], [0.5, 1], [0.75, 0], [2, 0], [2.5, 1], [2.75, 0]];
    },
    breakbeat: function () {
      return [[0, 0], [1, 1], [1.5, 0], [2.5, 1], [3, 0], [3.5, 1]];
    }
  };

  function buildChart(stage, seed) {
    var rnd = seeded(seed);
    var beat = 60 / stage.bpm;
    var notes = [];
    var barLen = beat * 4;
    var pool = ['quarter', 'quarter', 'eight', 'synco', 'donrush', 'katroll'];
    if (stage.diff >= 2) { pool.push('gallop', 'synco', 'breakbeat'); }
    if (stage.diff >= 3) { pool.push('eight', 'gallop', 'breakbeat', 'donrush'); }

    var idc = 0;
    for (var b = 0; b < stage.bars; b++) {
      var base = b * barLen;
      var kind = pool[Math.floor(rnd() * pool.length) % pool.length];
      var isFill = (b % 4 === 3);
      var isRoll = (stage.diff >= 2 ? (b % 7 === 5) : (b === stage.bars - 3));

      if (isRoll) {
        /* 드럼롤(1.6박) + 마무리 황금 노트(3.6박) — 두 구간이 겹치지 않게 */
        notes.push({
          id: ++idc, t: base + beat * 1.5, lane: -1, type: 'roll',
          dur: beat * 1.7, need: Math.max(6, Math.round(stage.bpm / 16)),
          hits: 0, judged: false
        });
        notes.push({ id: ++idc, t: base + beat * 3.6, lane: -1, type: 'gold', gold: true, judged: false });
        continue;
      }

      var pat = PATTERNS[kind](stage.diff);
      for (var i = 0; i < pat.length; i++) {
        var off = pat[i][0];
        var lane = pat[i][1];
        if (stage.diff <= 1 && off !== Math.floor(off)) { continue; }   /* 1단계는 8분음 절반만 */
        if (b === 0 && off > 1.5) { continue; }                          /* 첫 마디는 살살 */
        notes.push({ id: ++idc, t: base + off * beat, lane: lane, type: 'normal', judged: false });
      }
      /* 황금 노트 — 마디 첫 박에 확률적으로 */
      if (!isFill && rnd() < 0.22 && b > 1) {
        notes.push({ id: ++idc, t: base, lane: -1, type: 'gold', gold: true, judged: false });
      }
      /* 마디 끝 필인 */
      if (isFill) {
        var f = stage.diff >= 2 ? 4 : 2;
        for (var k = 0; k < f; k++) {
          notes.push({
            id: ++idc, t: base + beat * (2 + k * (4 / (f * 2))), lane: k % 2,
            type: 'normal', judged: false
          });
        }
      }
    }
    /* 같은 시각 중복 제거 */
    notes.sort(function (a, b2) { return a.t - b2.t; });
    var out = [];
    var lastT = -9;
    for (var q = 0; q < notes.length; q++) {
      if (notes[q].t - lastT < 0.055) { continue; }
      out.push(notes[q]);
      lastT = notes[q].t;
    }
    return { notes: out, beat: beat, end: stage.bars * barLen + beat };
  }

  /* ==========================================================================
   * 3. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.ntk-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05040d;font-family:', FONT, ';}',
      '.ntk-host [hidden]{display:none !important;}',
      '.ntk-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.ntk-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(255,86,209,0.16),rgba(6,4,14,0.94) 55%,rgba(6,4,14,0.985));}',
      '.ntk-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(28,14,40,0.97),rgba(8,5,18,0.99));',
      'border:1.5px solid rgba(255,209,102,0.36);box-shadow:0 0 38px rgba(255,86,209,0.16),0 0 76px rgba(255,209,102,0.12);}',
      '.ntk-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,209,102,0.85));}',
      '.ntk-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#ffd166,#ff56d1,#3ee7ff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ntk-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#ffd7a1;opacity:0.9;}',
      '.ntk-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#f0e2ee;}',
      '.ntk-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#cbb6cf;}',
      '.ntk-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.ntk-rules b{color:#ffd166;font-weight:700;flex:0 0 52px;}',
      '.ntk-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#1a0714;cursor:pointer;',
      'background:linear-gradient(90deg,#ffd166,#ff8f4d 40%,#ff56d1);box-shadow:0 6px 24px rgba(255,143,77,0.3);}',
      '.ntk-btn:active{transform:scale(0.965);}',
      '.ntk-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(255,209,102,0.34);',
      'background:rgba(255,209,102,0.08);color:#ffe7bd;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.ntk-btn2:active{transform:scale(0.97);}',
      '.ntk-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#9b8aa8;}',
      '.ntk-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.ntk-stat{padding:9px 6px;border-radius:12px;background:rgba(255,209,102,0.08);border:1px solid rgba(255,209,102,0.2);}',
      '.ntk-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#c4a9bd;}',
      '.ntk-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#fff4e2;font-variant-numeric:tabular-nums;}',
      '.ntk-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#ffe9c9;}',
      '.ntk-over-title.hot{background:linear-gradient(90deg,#ffd166,#ff56d1,#3ee7ff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ntk-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#fff8ee;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(255,143,77,0.46);}',
      '.ntk-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.ntk-veil{padding:6px;}',
      '.ntk-card{padding:10px 13px 8px;border-radius:16px;}',
      '.ntk-ico{font-size:25px;}',
      '.ntk-title{font-size:18px;}',
      '.ntk-sub{font-size:8px;letter-spacing:1.4px;}',
      '.ntk-desc{display:none;}',
      '.ntk-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.ntk-rules li{margin-bottom:0;}',
      '.ntk-rules b{flex:0 0 44px;}',
      '.ntk-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.ntk-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.ntk-note{display:none;}',
      '.ntk-stats{gap:5px;margin-top:8px;}',
      '.ntk-stat{padding:5px 4px;}',
      '.ntk-stat span{font-size:8.5px;}',
      '.ntk-stat strong{font-size:15px;}',
      '.ntk-over-title{font-size:17px;}',
      '.ntk-scoreline{margin-top:4px;font-size:19px;}',
      '.ntk-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-ntk-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'ntk-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'ntk-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'ntk-veil');
    var startCard = el('div', 'ntk-card');
    startCard.appendChild(el('div', 'ntk-ico', '🥁'));
    startCard.appendChild(el('div', 'ntk-title', '네온 타이코 드럼'));
    startCard.appendChild(el('div', 'ntk-sub', 'MATSURI BEAT · 3 SONGS'));
    startCard.appendChild(el('div', 'ntk-desc',
      '마츠리 밤, 네온 북을 두드려라. 빨간 DON은 중앙, 파란 KAT은 테두리 — ' +
      '상대 박자를 읽고 15콤보에서 MATSURI FEVER를 터뜨리세요.'));
    var rules = el('ul', 'ntk-rules');
    [
      ['DON', 'D / F 키 · 왼쪽 패드'],
      ['KAT', 'J / K 키 · 오른쪽 패드'],
      ['황금', '아무 버튼 · 보너스'],
      ['드럼롤', '불꽃 구간 폭풍 연타'],
      ['피버', '15콤보 → 6초 ×2']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'ntk-btn', '🥁 마츠리 비트 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'ntk-note', 'BPM 110 → 135 → 160 · 3곡 연속'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'ntk-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'ntk-card');
    pauseCard.appendChild(el('div', 'ntk-pause-ico', '⏸'));
    pauseCard.appendChild(el('div', 'ntk-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'ntk-desc', '북소리가 잠시 멈췄습니다. 준비되면 이어가세요.'));
    var resumeBtn = el('button', 'ntk-btn', '▶ 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'ntk-btn2', '↺ 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'ntk-btn2', '← 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'ntk-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'ntk-card gm-result-card');
    overCard.appendChild(el('div', 'ntk-ico', '🥁'));
    var overTitle = el('div', 'ntk-over-title hot', 'MATSURI COMPLETE');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'ntk-sub', 'NEON TAIKO DRUM · MATSURI BEAT'));
    var overScoreLine = el('div', 'ntk-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'ntk-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['MAX COMBO', 'combo'], ['PERFECT', 'perfect']].forEach(function (d) {
      var st = el('div', 'ntk-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'ntk-btn', '↻ 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'ntk-btn2', '← 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'ntk-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var godMode = false;
    var phase = 'ready';             /* ready | intro | play | interlude | clear | over */

    var stageIdx = 0;
    var chart = null;
    var notes = [];
    var songT = 0;
    var score = 0;
    var bestScore = (typeof A.best === 'number' ? A.best : 0);
    var combo = 0;
    var maxCombo = 0;
    var life = 78;
    var perfect = 0;
    var good = 0;
    var miss = 0;
    var feverT = 0;
    var feverCount = 0;
    var lastBeat = -99;
    var autoPlay = false;
    var lastReport = -9;
    var introT = 0;
    var interT = 0;
    var endT = 0;

    var parts = [];
    var rings = [];
    var texts = [];
    var fw = [];                    /* 불꽃 */
    var banners = [];
    var shakeT = 0, shakeMag = 0;
    var flashT = 0, flashA = 0;
    var padFlash = [0, 0];
    var padPress = [0, 0];
    var comboPop = 0;
    var judgeFlash = 0;
    var judgeLaneFlash = [0, 0];
    var tGlobal = 0;
    var fpsAvg = 60, fpsAcc = 0, fpsFrames = 0;
    var backdrop = null;

    /* ---------------- 3-6. 이펙트 헬퍼 ---------------- */
    function spawnPart(x, y, o) {
      o = o || {};
      if (parts.length > 420) { parts.shift(); }
      parts.push({
        x: x, y: y,
        vx: o.vx == null ? 0 : o.vx,
        vy: o.vy == null ? 0 : o.vy,
        t: 0, ttl: o.ttl == null ? 0.55 : o.ttl,
        size: o.size == null ? 3 : o.size,
        color: o.color || C.gold,
        grav: o.grav == null ? 420 : o.grav,
        drag: o.drag == null ? 0.9 : o.drag,
        shape: o.shape || 'circle',
        spin: o.spin || 0, rot: 0
      });
    }
    function burst(x, y, n, o) {
      o = o || {};
      var spread = o.spread == null ? TAU : o.spread;
      var baseA = o.angle == null ? 0 : o.angle;
      var cols = o.colors;
      for (var i = 0; i < n; i++) {
        var a = baseA + (Math.random() - 0.5) * spread;
        var sp = rand(o.speedMin == null ? 70 : o.speedMin, o.speedMax == null ? 320 : o.speedMax);
        spawnPart(x, y, {
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          ttl: rand((o.ttl || 0.5) * 0.55, (o.ttl || 0.5) * 1.4),
          size: rand((o.size || 3) * 0.5, (o.size || 3) * 1.6),
          color: cols ? pick(cols) : (o.color || C.gold),
          grav: o.grav, shape: o.shape || 'circle', spin: rand(-8, 8)
        });
      }
    }
    function ring(x, y, r0, r1, color, ttl, width) {
      if (rings.length > 60) { rings.shift(); }
      rings.push({ x: x, y: y, r0: r0, r1: r1, color: color || C.gold, t: 0, ttl: ttl || 0.42, w: width || 3 });
    }
    function text(x, y, str, color, size, ttl) {
      if (texts.length > 24) { texts.shift(); }
      texts.push({ x: x, y: y, str: str, color: color || C.ink, size: size || 20, t: 0, ttl: ttl || 0.6, vy: -52 });
    }
    function banner(str, color, ttl) {
      banners.push({ str: str, color: color || C.gold, t: 0, ttl: ttl || 1.1 });
    }
    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeT = Math.max(shakeT, dur || 0.22);
    }
    function flash(a, dur) { flashA = Math.max(flashA, a); flashT = Math.max(flashT, dur || 0.18); }

    function firework(x, y, color) {
      var n = 26;
      for (var i = 0; i < n; i++) {
        var a = (i / n) * TAU + rand(-0.06, 0.06);
        var sp = rand(90, 210);
        spawnPart(x, y, {
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          ttl: rand(0.6, 1.05), size: rand(1.6, 3.4),
          color: color, grav: 120, drag: 0.965, shape: 'spark'
        });
      }
      ring(x, y, 6, 70, color, 0.5, 2.4);
    }

    /* ---------------- 3-7. 게임 흐름 ---------------- */
    function stageOf(i) { return STAGES[clamp(i, 0, STAGES.length - 1)]; }

    function startRun() {
      SFX.unlock();
      score = 0; combo = 0; maxCombo = 0; perfect = 0; good = 0; miss = 0;
      life = 78; feverT = 0;
      parts.length = 0; rings.length = 0; texts.length = 0; fw.length = 0; banners.length = 0;
      over = false;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      paused = false;
      beginStage(0);
      if (typeof A.addPlay === 'function') { A.addPlay(); }
    }

    function beginStage(i) {
      stageIdx = i;
      var st = stageOf(i);
      chart = buildChart(st, 9182 + i * 7919);
      notes = chart.notes;
      songT = -LEAD_IN;
      endT = chart.end;
      phase = 'intro';
      introT = 2.0;
      lastBeat = -99;
      banner('STAGE ' + (i + 1) + ' · ' + st.name, st.accent, 1.6);
      flash(0.1, 0.3);
    }

    function nextStage() {
      if (stageIdx + 1 >= STAGES.length) {
        finishRun(true);
        return;
      }
      phase = 'interlude';
      interT = 1.7;
      SFX.clear();
      banner('STAGE CLEAR!', C.green, 1.5);
      firework(rand(120, 360), rand(180, 320), C.gold);
      firework(rand(120, 360), rand(180, 320), C.pink);
    }

    function finishRun(cleared) {
      if (over) { return; }
      over = true;
      phase = 'over';
      var total = Math.round(score);
      if (cleared) {
        SFX.clear();
        banner('MATSURI COMPLETE', C.gold, 2.2);
        for (var i = 0; i < 6; i++) {
          firework(rand(80, 400), rand(120, 340), pick([C.gold, C.pink, C.cyan, C.green]));
        }
      } else {
        SFX.over();
      }
      if (typeof A.setBest === 'function') { A.setBest(total); }
      if (typeof A.addCoins === 'function') {
        A.addCoins(clamp(Math.floor(total / 900) + (cleared ? 12 : 3), 0, 40));
      }
      overTitle.textContent = cleared ? 'MATSURI COMPLETE' : 'MATSURI CLOSED';
      overTitle.className = 'ntk-over-title' + (cleared ? ' hot' : '');
      overScoreLine.textContent = fmt(total) + '점';
      overRefs.score.textContent = fmt(total);
      overRefs.best.textContent = fmt(Math.max(total, bestScore));
      overRefs.combo.textContent = String(maxCombo);
      overRefs.perfect.textContent = String(perfect);
      overNote.textContent = cleared
        ? '3곡 완주 · PERFECT ' + perfect + ' · GOOD ' + good + ' · MISS ' + miss
        : 'STAGE ' + (stageIdx + 1) + '에서 라이프 소진 · PERFECT ' + perfect + ' · GOOD ' + good;
      overVeil.hidden = false;
      shake(3, 0.4);
    }

    function failRun() {
      if (over) { return; }
      finishRun(false);
    }

    /* ---------------- 3-8. 판정 ---------------- */
    function comboMult() {
      var m = 1 + Math.min(2, Math.floor(combo / 10) * 0.2);
      if (feverT > 0) { m *= 2; }
      return m;
    }

    function addCombo() {
      combo += 1;
      if (combo > maxCombo) { maxCombo = combo; }
      comboPop = 1;
      if (combo > 0 && combo % 15 === 0 && feverT <= 0) {
        startFever();
      } else if (combo % 5 === 0) {
        SFX.combo(combo);
      }
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverCount += 1;
      SFX.fever();
      flash(0.28, 0.4);
      shake(3.4, 0.4);
      banner('🎆 MATSURI FEVER ×2', C.gold, 1.6);
      for (var i = 0; i < 4; i++) {
        firework(rand(60, 420), rand(120, 330), pick([C.gold, C.pink, C.cyan]));
      }
    }

    function hitNote(n, d, forcedPerfect) {
      n.judged = true;
      var grade = (forcedPerfect || d <= PERFECT_WIN) ? 'PERFECT' : 'GOOD';
      var base = n.type === 'gold' ? 720 : (grade === 'PERFECT' ? 320 : 168);
      var gained = base * comboMult();
      score += gained;
      if (grade === 'PERFECT') { perfect++; life = Math.min(100, life + 0.9); }
      else { good++; life = Math.min(100, life + 0.35); }
      addCombo();

      var lane = n.type === 'gold' ? (Math.random() < 0.5 ? 0 : 1) : n.lane;
      var x = JUDGE_X;
      var y = lane === 0 ? DON_Y : KAT_Y;
      ring(x, y, 12, n.type === 'gold' ? 92 : 58, n.type === 'gold' ? C.gold : (lane === 0 ? C.red : C.cyan), 0.42, 3);
      burst(x, y, n.type === 'gold' ? 26 : 12, {
        colors: n.type === 'gold' ? [C.gold, C.ember, C.white] : (lane === 0 ? [C.red, C.ember, C.gold] : [C.cyan, C.violet, C.white]),
        speedMin: 90, speedMax: 330, ttl: 0.5, size: 3.2, shape: 'spark'
      });
      if (n.type === 'gold') {
        shake(2.4, 0.2);
        flash(0.16, 0.14);
        text(JUDGE_X + 18, y - 44, 'GOLD +' + fmt(Math.round(gained)), C.gold, 15, 0.75);
      }
      if (grade === 'PERFECT') {
        judgeFlash = 1;
        judgeLaneFlash[lane] = 1;
        text(JUDGE_X + 6, y - 30, 'PERFECT', C.gold, 18, 0.55);
      } else {
        text(JUDGE_X + 6, y - 30, 'GOOD', C.cyan, 17, 0.5);
      }
      if (comboPop > 0.9 && combo >= 10) { /* 팝은 draw 에서 */ }
    }

    function missNote(n) {
      n.judged = true;
      miss++;
      combo = 0;
      if (!godMode) { life -= 5.0; }
      SFX.miss();
      shake(1.6, 0.18);
      var lane = n.type === 'gold' ? 0 : n.lane;
      text(JUDGE_X + 6, (lane === 0 ? DON_Y : KAT_Y) - 30, 'MISS', C.red, 17, 0.5);
      burst(JUDGE_X, lane === 0 ? DON_Y : KAT_Y, 6, {
        colors: [C.red, '#7a2030'], speedMin: 30, speedMax: 120, ttl: 0.4, size: 2.4, grav: 200
      });
      if (life <= 0) { life = 0; if (!godMode) { failRun(); } }
    }

    /* 레인별 타격 — 가장 가까운 미판정 노트 */
    function tapPad(lane) {
      if (!started || paused || over || phase !== 'play') { return; }
      SFX.unlock();
      padFlash[lane] = 1;
      padPress[lane] = 1;
      /* 1) 황금 노트 최우선 (양쪽 버튼 공용) */
      var goldBest = null, goldD = 1e9;
      var gi;
      for (gi = 0; gi < notes.length; gi++) {
        var gn = notes[gi];
        if (gn.judged || gn.type !== 'gold') { continue; }
        var gd = Math.abs(songT - gn.t);
        if (gd <= GOOD_WIN && gd < goldD) { goldD = gd; goldBest = gn; }
      }
      if (goldBest) {
        hitNote(goldBest, goldD, false);
        SFX.don(true);
        return;
      }
      /* 2) 드럼롤 구간 */
      for (var r = 0; r < notes.length; r++) {
        var rn = notes[r];
        if (rn.type !== 'roll' || rn.judged) { continue; }
        if (songT >= rn.t - 0.09 && songT <= rn.t + rn.dur + 0.02) {
          rollHit(rn, lane);
          return;
        }
      }
      var best = null, bestD = 1e9;
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.judged || n.type === 'roll') { continue; }
        if (n.type !== 'gold' && n.lane !== lane) { continue; }
        var d = songT - n.t;
        if (d > GOOD_WIN || d < -GOOD_WIN) { continue; }
        var ad = Math.abs(d);
        if (ad < bestD) { bestD = ad; best = n; }
      }
      if (best) {
        hitNote(best, Math.abs(songT - best.t), false);
        if (lane === 0 || best.type === 'gold') { SFX.don(best.type === 'gold'); }
        else { SFX.kat(best.type === 'gold'); }
      } else {
        /* 빈 타격 — 소리만, 페널티 없음 */
        if (lane === 0) { SFX.don(false); } else { SFX.kat(false); }
        var y = lane === 0 ? DON_Y : KAT_Y;
        burst(JUDGE_X, y, 5, { colors: [hexA(C.dim, 0.9)], speedMin: 40, speedMax: 130, ttl: 0.3, size: 2 });
        life = Math.max(0, life - 0.12);
      }
    }

    function rollHit(rn, lane) {
      rn.hits += 1;
      var gained = 82 * comboMult();
      score += gained;
      addCombo();
      life = Math.min(100, life + 0.12);
      var y = 366;
      ring(JUDGE_X, y, 8, 46, lane === 0 ? C.ember : C.cyan, 0.3, 2.4);
      burst(JUDGE_X, y, 8, {
        colors: [C.ember, C.gold, C.white, C.pink],
        speedMin: 90, speedMax: 320, ttl: 0.45, size: 3, grav: 160, shape: 'spark'
      });
      if (lane === 0) { SFX.don(false); } else { SFX.kat(false); }
      shake(1.2, 0.1);
    }

    /* 로컬 멀티(동시 대전/릴레이)에서 실시간 점수 보고 */
    function reportLive() {
      if (!(Number(A.multiPlayers) > 1)) { return; }
      if (tGlobal - lastReport < 0.25) { return; }
      lastReport = tGlobal;
      var v = Math.round(score);
      if (v > 0 && typeof A.setBest === 'function') { A.setBest(v); }
    }

    /* ---------------- 3-9. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;

      /* 이펙트 */
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.t += dt;
        if (p.t >= p.ttl) { parts.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy *= Math.pow(p.drag, dt * 60);
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.spin * dt;
      }
      for (var r = rings.length - 1; r >= 0; r--) {
        rings[r].t += dt;
        if (rings[r].t >= rings[r].ttl) { rings.splice(r, 1); }
      }
      for (var t = texts.length - 1; t >= 0; t--) {
        var tx = texts[t];
        tx.t += dt; tx.y += tx.vy * dt; tx.vy *= 0.92;
        if (tx.t >= tx.ttl) { texts.splice(t, 1); }
      }
      for (var f = fw.length - 1; f >= 0; f--) {
        fw[f].t += dt;
        if (fw[f].t >= fw[f].ttl) { fw.splice(f, 1); }
      }
      for (var bn = banners.length - 1; bn >= 0; bn--) {
        banners[bn].t += dt;
        if (banners[bn].t >= banners[bn].ttl) { banners.splice(bn, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); if (shakeT <= 0) { shakeMag = 0; } }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); if (flashT <= 0) { flashA = 0; } }
      padFlash[0] = Math.max(0, padFlash[0] - dt * 4.4);
      padFlash[1] = Math.max(0, padFlash[1] - dt * 4.4);
      padPress[0] = Math.max(0, padPress[0] - dt * 7);
      padPress[1] = Math.max(0, padPress[1] - dt * 7);
      judgeFlash = Math.max(0, judgeFlash - dt * 3.2);
      judgeLaneFlash[0] = Math.max(0, judgeLaneFlash[0] - dt * 3);
      judgeLaneFlash[1] = Math.max(0, judgeLaneFlash[1] - dt * 3);
      comboPop = Math.max(0, comboPop - dt * 3.4);
      if (feverT > 0) {
        feverT = Math.max(0, feverT - dt);
        if (Math.random() < dt * 3.4) {
          firework(rand(50, 430), rand(70, 300), pick([C.gold, C.pink, C.cyan, C.green]));
        }
      }

      if (phase === 'intro') {
        introT -= dt;
        if (introT <= 0) { phase = 'play'; }
        return;
      }
      if (phase === 'interlude') {
        interT -= dt;
        if (interT <= 0) { beginStage(stageIdx + 1); }
        return;
      }
      if (phase !== 'play') { return; }

      songT += dt;
      reportLive();

      /* 박자 펄스 */
      var st = stageOf(stageIdx);
      var beat = 60 / st.bpm;
      var beatIdx = Math.floor((songT + LEAD_IN) / beat);
      if (beatIdx !== lastBeat && songT > -LEAD_IN + 0.2) {
        lastBeat = beatIdx;
        if (beatIdx % 4 === 0) { SFX.kick(); }
        else { SFX.shaker(); }
        if (beatIdx % 8 === 4) { SFX.tick(); }
      }

      /* 자동 연주(QA) */
      if (autoPlay) {
        for (var a = 0; a < notes.length; a++) {
          var an = notes[a];
          if (an.judged) { continue; }
          if (an.type === 'roll') {
            if (songT >= an.t && songT <= an.t + an.dur && Math.random() < dt * 14) {
              rollHit(an, Math.random() < 0.5 ? 0 : 1);
            }
          } else if (songT >= an.t - 0.004) {
            hitNote(an, 0, true);
          }
        }
      }

      /* 놓친 노트 */
      var i2;
      for (i2 = 0; i2 < notes.length; i2++) {
        var n = notes[i2];
        if (n.judged) { continue; }
        if (n.type === 'roll') {
          if (songT > n.t + n.dur + 0.05) {
            n.judged = true;
            if (n.hits >= n.need) {
              var bonus = 260 + n.hits * 22;
              score += bonus * (feverT > 0 ? 2 : 1);
              text(JUDGE_X + 16, 366 - 40, 'ROLL ' + n.hits + ' HIT +' + fmt(Math.round(bonus)), C.ember, 14, 0.8);
              burst(JUDGE_X, 366, 18, { colors: [C.ember, C.gold, C.pink], speedMin: 60, speedMax: 300, ttl: 0.6, size: 3 });
            }
          }
          continue;
        }
        if (songT - n.t > MISS_AFTER) { missNote(n); }
        if (over) { return; }
      }

      if (songT > endT) {
        if (life > 0) { nextStage(); }
        else { failRun(); }
      }
    }

    /* ---------------- 3-10. 배경(정적) ---------------- */
    function buildBackdrop() {
      var cv = document.createElement('canvas');
      cv.width = VW; cv.height = VH;
      var g = cv.getContext('2d');

      var sky = g.createLinearGradient(0, 0, 0, VH);
      sky.addColorStop(0, '#0a0618');
      sky.addColorStop(0.42, '#160b24');
      sky.addColorStop(0.72, '#2a0f2a');
      sky.addColorStop(1, '#0a0512');
      g.fillStyle = sky;
      g.fillRect(0, 0, VW, VH);

      /* 별 */
      var rnd = seeded(4711);
      for (var i = 0; i < 90; i++) {
        var x = rnd() * VW, y = rnd() * 470;
        var a = 0.12 + rnd() * 0.55;
        g.fillStyle = 'rgba(220,240,255,' + a.toFixed(2) + ')';
        var s = rnd() < 0.85 ? 1 : 1.8;
        g.fillRect(x, y, s, s);
      }

      /* 달 */
      var mg = g.createRadialGradient(372, 128, 6, 372, 128, 90);
      mg.addColorStop(0, 'rgba(255,214,150,0.55)');
      mg.addColorStop(0.35, 'rgba(255,178,120,0.16)');
      mg.addColorStop(1, 'rgba(255,120,90,0)');
      g.fillStyle = mg;
      g.beginPath(); g.arc(372, 128, 90, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,236,206,0.9)';
      g.beginPath(); g.arc(372, 128, 30, 0, TAU); g.fill();

      /* 도리이 실루엣 */
      g.save();
      g.fillStyle = 'rgba(84,20,48,0.85)';
      g.fillRect(40, 300, 18, 210);
      g.fillRect(422, 300, 18, 210);
      g.fillRect(18, 288, 444, 16);
      g.fillRect(34, 314, 412, 10);
      g.fillStyle = 'rgba(255,86,209,0.35)';
      g.fillRect(18, 288, 444, 3);
      g.restore();

      /* 연등 줄 */
      for (var row = 0; row < 2; row++) {
        var y0 = 168 + row * 54;
        g.strokeStyle = 'rgba(255,209,102,0.26)';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(0, y0);
        g.quadraticCurveTo(240, y0 + 30, 480, y0);
        g.stroke();
        for (var k = 0; k < 9; k++) {
          var lx = 26 + k * 54;
          var ly = y0 + 22 - Math.abs(k - 4) * 1.6 + row * 3;
          var col = k % 2 ? 'rgba(255,209,102,' : 'rgba(255,86,209,';
          var lg = g.createRadialGradient(lx, ly, 1, lx, ly, 12);
          lg.addColorStop(0, col + '0.85)');
          lg.addColorStop(1, col + '0)');
          g.fillStyle = lg;
          g.beginPath(); g.arc(lx, ly, 12, 0, TAU); g.fill();
          g.fillStyle = col + '0.75)';
          g.beginPath(); g.arc(lx, ly, 4.4, 0, TAU); g.fill();
        }
      }

      /* 지면 */
      var gg = g.createLinearGradient(0, 560, 0, VH);
      gg.addColorStop(0, 'rgba(12,6,20,0.2)');
      gg.addColorStop(0.3, 'rgba(10,5,18,0.86)');
      gg.addColorStop(1, '#07040f');
      g.fillStyle = gg;
      g.fillRect(0, 560, VW, VH - 560);

      /* 군중 실루엣 */
      g.fillStyle = 'rgba(6,3,12,0.9)';
      var rr = seeded(8123);
      for (var c = 0; c < 26; c++) {
        var cx = c * 19 + rr() * 8;
        var hh = 20 + rr() * 16;
        g.beginPath();
        g.arc(cx, 600 - hh, 7 + rr() * 2, 0, TAU);
        g.fill();
        g.fillRect(cx - 6, 600 - hh, 12, hh + 40);
      }
      return cv;
    }

    /* ---------------- 3-11. 그리기 ---------------- */
    function drawNote(n) {
      var x = JUDGE_X + (n.t - songT) * SPD;
      if (x < -60 || x > VW + 120) { return; }
      var y = n.lane === 0 ? DON_Y : KAT_Y;
      var a = 1;
      if (x < JUDGE_X) { a = clamp(1 - (JUDGE_X - x) / 70, 0, 1); }
      if (n.judged) { a *= 0.0; }
      if (a <= 0.02) { return; }

      ctx.save();
      ctx.globalAlpha = a;

      if (n.type === 'gold') {
        var gy = (DON_Y + KAT_Y) / 2;
        var pulse = 1 + Math.sin(tGlobal * 8) * 0.06;
        var grd = ctx.createRadialGradient(x, gy, 3, x, gy, 44 * pulse);
        grd.addColorStop(0, 'rgba(255,255,235,0.98)');
        grd.addColorStop(0.35, 'rgba(255,209,102,0.95)');
        grd.addColorStop(0.75, 'rgba(255,143,77,0.42)');
        grd.addColorStop(1, 'rgba(255,143,77,0)');
        ctx.fillStyle = grd;
        ctx.beginPath(); ctx.arc(x, gy, 44 * pulse, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,200,0.95)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, gy, 27, 0, TAU); ctx.stroke();
        /* 광선 */
        ctx.save();
        ctx.translate(x, gy);
        ctx.rotate(tGlobal * 2.2);
        ctx.strokeStyle = 'rgba(255,240,190,0.55)';
        ctx.lineWidth = 2;
        for (var s = 0; s < 6; s++) {
          var ang = (s / 6) * TAU;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 30, Math.sin(ang) * 30);
          ctx.lineTo(Math.cos(ang) * 42, Math.sin(ang) * 42);
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = '#fff7e0';
        ctx.font = '800 13px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('GOLD', x, gy + 1);
      } else if (n.lane === 0) {
        /* DON — 중앙 타격 · 채워진 원 */
        var dg = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, NOTE_R + 6);
        dg.addColorStop(0, '#ffd9c8');
        dg.addColorStop(0.35, '#ff6b5e');
        dg.addColorStop(0.8, '#e01f43');
        dg.addColorStop(1, 'rgba(160,10,40,0.9)');
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.arc(x, y, NOTE_R, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,180,0.95)';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(x, y, NOTE_R - 2, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(255,245,225,0.92)';
        ctx.beginPath(); ctx.arc(x, y, 6.4, 0, TAU); ctx.fill();
      } else {
        /* KAT — 테두리 타격 · 링 */
        var kg = ctx.createRadialGradient(x, y, 4, x, y, NOTE_R + 8);
        kg.addColorStop(0, 'rgba(190,252,255,0.24)');
        kg.addColorStop(1, 'rgba(62,231,255,0)');
        ctx.fillStyle = kg;
        ctx.beginPath(); ctx.arc(x, y, NOTE_R + 8, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#8ff4ff';
        ctx.lineWidth = 7.5;
        ctx.beginPath(); ctx.arc(x, y, NOTE_R - 3, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(x, y, NOTE_R - 8, 0, TAU); ctx.stroke();
        ctx.fillStyle = 'rgba(120,240,255,0.22)';
        ctx.beginPath(); ctx.arc(x, y, NOTE_R - 9, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawRoll(n) {
      var x0 = JUDGE_X + (n.t - songT) * SPD;
      var x1 = JUDGE_X + (n.t + n.dur - songT) * SPD;
      if (x1 < -40 || x0 > VW + 60) { return; }
      var y = 366;
      var live = songT >= n.t && songT <= n.t + n.dur;
      ctx.save();
      var g = ctx.createLinearGradient(x0, y - 22, x1, y + 22);
      g.addColorStop(0, 'rgba(255,154,60,0.72)');
      g.addColorStop(0.5, 'rgba(255,209,102,0.9)');
      g.addColorStop(1, 'rgba(255,86,209,0.72)');
      ctx.globalAlpha = live ? 1 : 0.72;
      ctx.fillStyle = g;
      ctx.beginPath();
      var w = Math.max(6, x1 - x0);
      ctx.moveTo(x0, y - 20);
      ctx.lineTo(x0 + w, y - 26);
      ctx.lineTo(x0 + w, y + 26);
      ctx.lineTo(x0, y + 20);
      ctx.closePath();
      ctx.fill();
      /* 쉐브론 */
      ctx.globalAlpha = live ? 0.95 : 0.5;
      ctx.strokeStyle = 'rgba(20,8,26,0.6)';
      ctx.lineWidth = 3;
      for (var cx = x0 + 10; cx < x0 + w; cx += 20) {
        ctx.beginPath();
        ctx.moveTo(cx, y - 14);
        ctx.lineTo(cx + 8, y);
        ctx.lineTo(cx, y + 14);
        ctx.stroke();
      }
      if (live) {
        ctx.globalAlpha = 0.3 + Math.sin(tGlobal * 20) * 0.18;
        ctx.fillStyle = '#fff3cf';
        ctx.fillRect(x0, y - 24, w, 48);
      }
      ctx.restore();
      /* 남은 필요 타격수 */
      ctx.save();
      ctx.globalAlpha = live ? 1 : 0.6;
      ctx.fillStyle = '#2a0d18';
      ctx.font = '800 12px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (live) { ctx.fillText(n.hits + ' / ' + n.need, (x0 + x0 + w) / 2, y + 1); }
      ctx.restore();
    }

    function drawPads() {
      /* 패드 대역 배경 */
      var pg = ctx.createLinearGradient(0, PAD_TOP - 18, 0, VH);
      pg.addColorStop(0, 'rgba(10,4,16,0)');
      pg.addColorStop(0.28, 'rgba(12,5,20,0.9)');
      pg.addColorStop(1, '#08040f');
      ctx.fillStyle = pg;
      ctx.fillRect(0, PAD_TOP - 18, VW, VH - PAD_TOP + 18);

      for (var lane = 0; lane < 2; lane++) {
        var cx = lane === 0 ? PAD_DON_X : PAD_KAT_X;
        var press = padPress[lane];
        var flashA2 = padFlash[lane];
        var r = PAD_R * (1 - press * 0.05);
        var base = lane === 0 ? C.red : C.cyan;

        /* 글로우 */
        var gl = ctx.createRadialGradient(cx, PAD_CY, r * 0.2, cx, PAD_CY, r * 1.75);
        gl.addColorStop(0, hexA(base, 0.26 + flashA2 * 0.3));
        gl.addColorStop(1, hexA(base, 0));
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.arc(cx, PAD_CY, r * 1.75, 0, TAU); ctx.fill();

        /* 몸통 */
        var bg = ctx.createRadialGradient(cx - r * 0.3, PAD_CY - r * 0.4, r * 0.2, cx, PAD_CY, r);
        if (lane === 0) {
          bg.addColorStop(0, flashA2 > 0.4 ? '#ffd8b2' : '#f2555f');
          bg.addColorStop(0.55, '#c81641');
          bg.addColorStop(1, '#5c0824');
        } else {
          bg.addColorStop(0, flashA2 > 0.4 ? '#dcffff' : '#57d9f5');
          bg.addColorStop(0.55, '#1a8fc4');
          bg.addColorStop(1, '#082a45');
        }
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(cx, PAD_CY, r, 0, TAU); ctx.fill();

        /* 테두리 링 */
        ctx.strokeStyle = hexA(base, 0.95);
        ctx.lineWidth = 4 + flashA2 * 5;
        ctx.beginPath(); ctx.arc(cx, PAD_CY, r - 3, 0, TAU); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.18 + flashA2 * 0.55) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(cx, PAD_CY, r - 14, 0, TAU); ctx.stroke();

        /* 내부 문양 */
        if (lane === 0) {
          ctx.fillStyle = 'rgba(255,240,225,' + (0.55 + flashA2 * 0.4) + ')';
          ctx.beginPath(); ctx.arc(cx, PAD_CY, r * 0.34, 0, TAU); ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(230,255,255,' + (0.5 + flashA2 * 0.45) + ')';
          ctx.lineWidth = 9;
          ctx.beginPath(); ctx.arc(cx, PAD_CY, r * 0.44, 0, TAU); ctx.stroke();
        }

        /* 라벨 */
        ctx.fillStyle = lane === 0 ? 'rgba(60,4,18,0.92)' : 'rgba(4,32,50,0.92)';
        ctx.font = '900 22px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(lane === 0 ? 'DON' : 'KAT', cx, PAD_CY - 6);
        ctx.font = '700 11px ' + FONT;
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.fillText(lane === 0 ? '중앙' : '테두리', cx, PAD_CY + 20);
      }

      /* 패드 위 힌트 (키보드) */
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.font = '700 11px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('DON  D / F', PAD_DON_X, PAD_CY + PAD_R + 22);
      ctx.fillText('KAT  J / K', PAD_KAT_X, PAD_CY + PAD_R + 22);
    }

    function drawJudge() {
      var pulse = 1 + Math.sin(tGlobal * 6) * 0.04 + judgeFlash * 0.1;
      var beatPhase = 0;
      var st = stageOf(stageIdx);
      if (st) {
        var bp = ((songT + LEAD_IN) / (60 / st.bpm)) % 1;
        beatPhase = Math.max(0, 1 - bp * 3.4);
      }
      /* 판정 세로 기둥 */
      var jg = ctx.createLinearGradient(JUDGE_X - 26, 0, JUDGE_X + 26, 0);
      jg.addColorStop(0, 'rgba(255,209,102,0)');
      jg.addColorStop(0.5, 'rgba(255,209,102,' + (0.1 + judgeFlash * 0.2) + ')');
      jg.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = jg;
      ctx.fillRect(JUDGE_X - 26, LANE_TOP - 20, 52, LANE_BOT - LANE_TOP + 60);

      for (var lane = 0; lane < 2; lane++) {
        var y = lane === 0 ? DON_Y : KAT_Y;
        var col = lane === 0 ? C.red : C.cyan;
        ctx.save();
        /* 북 몸통 */
        var dg = ctx.createRadialGradient(JUDGE_X - 6, y - 8, 4, JUDGE_X, y, NOTE_R + 22);
        dg.addColorStop(0, 'rgba(70,16,34,0.96)');
        dg.addColorStop(0.62, 'rgba(38,8,22,0.94)');
        dg.addColorStop(1, 'rgba(14,4,12,0.9)');
        ctx.fillStyle = dg;
        ctx.beginPath(); ctx.arc(JUDGE_X, y, NOTE_R + 22, 0, TAU); ctx.fill();
        ctx.strokeStyle = hexA(col, 0.34 + judgeLaneFlash[lane] * 0.5);
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(JUDGE_X, y, NOTE_R + 22, 0, TAU); ctx.stroke();
        ctx.strokeStyle = hexA(col, 0.4 + judgeLaneFlash[lane] * 0.5);
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(JUDGE_X, y, (NOTE_R + 9) * pulse, 0, TAU); ctx.stroke();
        ctx.strokeStyle = hexA(col, 0.16 + beatPhase * 0.4);
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(JUDGE_X, y, (NOTE_R + 9) * (1.25 + beatPhase * 0.3), 0, TAU); ctx.stroke();
        /* 레인 라인 */
        ctx.strokeStyle = hexA(col, 0.14);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(JUDGE_X + NOTE_R + 12, y);
        ctx.lineTo(VW, y);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawEqualizer() {
      var st = stageOf(stageIdx);
      var beat = st ? 60 / st.bpm : 0.5;
      var phaseBeat = ((songT + LEAD_IN) / beat) % 1;
      var pulse = Math.max(0, 1 - phaseBeat * 2.2);
      var n = 20;
      var w = 15, gap = 4.2;
      var total = n * w + (n - 1) * gap;
      var x0 = (VW - total) / 2;
      var baseY = 268;
      var playing = (phase === 'play');
      for (var i = 0; i < n; i++) {
        var k = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
        var env = 0.28 + 0.72 * (1 - k * k);
        var wob = Math.abs(Math.sin(tGlobal * 2.1 + i * 0.9)) * 0.5 + Math.abs(Math.sin(tGlobal * 5.4 + i * 2.3)) * 0.3;
        var lvl = playing ? (env * (0.35 + wob * 0.65) + pulse * 0.42) : env * 0.25;
        lvl = clamp(lvl, 0.05, 1);
        var h = 6 + lvl * 58;
        var x = x0 + i * (w + gap);
        var feverOn = feverT > 0;
        ctx.fillStyle = feverOn ? 'rgba(255,209,102,0.62)' : (i % 2 ? 'rgba(62,231,255,0.42)' : 'rgba(255,86,209,0.46)');
        ctx.beginPath();
        ctx.moveTo(x, baseY);
        ctx.lineTo(x + w * 0.5, baseY - h);
        ctx.lineTo(x + w, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = feverOn ? 'rgba(255,248,214,0.92)' : 'rgba(220,250,255,0.72)';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, baseY - h);
        ctx.lineTo(x + w * 0.5 + 2.2, baseY - h + 7);
        ctx.lineTo(x + w * 0.5 - 2.2, baseY - h + 7);
        ctx.closePath();
        ctx.fill();
      }
      /* 기준선 */
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0 - 8, baseY + 0.5); ctx.lineTo(x0 + total + 8, baseY + 0.5);
      ctx.stroke();
    }

    function drawLanes() {
      var st = stageOf(stageIdx);
      var beat = st ? 60 / st.bpm : 0.5;
      var feverMode = feverT > 0;
      /* 레인 배경 */
      var lg = ctx.createLinearGradient(0, LANE_TOP - 40, 0, LANE_BOT + 40);
      lg.addColorStop(0, 'rgba(30,10,44,0.1)');
      lg.addColorStop(0.5, feverMode ? 'rgba(90,50,10,0.34)' : 'rgba(24,10,38,0.42)');
      lg.addColorStop(1, 'rgba(14,6,24,0.1)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, LANE_TOP - 40, VW, LANE_BOT - LANE_TOP + 90);

      /* 박자 세로선 */
      var step = beat * 2;
      var t0 = Math.floor((songT - 1.2) / step) * step;
      for (var t = t0; t < songT + 1.4; t += step) {
        var x = JUDGE_X + (t - songT) * SPD;
        if (x < JUDGE_X - 30 || x > VW) { continue; }
        var k = clamp(1 - Math.abs(t - songT) / 1.4, 0, 1);
        var strong = Math.abs((t / step) % 2) < 0.01;
        ctx.strokeStyle = feverMode
          ? 'rgba(255,209,102,' + (0.06 + k * (strong ? 0.4 : 0.18)) + ')'
          : 'rgba(201,167,255,' + (0.05 + k * (strong ? 0.3 : 0.13)) + ')';
        ctx.lineWidth = strong ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(x, LANE_TOP - 30);
        ctx.lineTo(x, LANE_BOT + 50);
        ctx.stroke();
      }

      /* 레인 구분선 */
      ctx.strokeStyle = feverMode ? 'rgba(255,209,102,0.35)' : 'rgba(201,167,255,0.2)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, (DON_Y + KAT_Y) / 2);
      ctx.lineTo(VW, (DON_Y + KAT_Y) / 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.moveTo(0, LANE_TOP - 26); ctx.lineTo(VW, LANE_TOP - 26);
      ctx.moveTo(0, LANE_BOT + 44); ctx.lineTo(VW, LANE_BOT + 44);
      ctx.stroke();
    }

    function drawHud() {
      /* 상단 판넬 */
      var hg = ctx.createLinearGradient(0, 0, 0, HUD_H + 16);
      hg.addColorStop(0, 'rgba(8,4,16,0.96)');
      hg.addColorStop(1, 'rgba(8,4,16,0.55)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, VW, HUD_H + 16);

      /* 좌: 점수 */
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(255,209,102,0.7)';
      ctx.font = '800 10px ' + FONT;
      ctx.fillText('SCORE', 16, 24);
      ctx.fillStyle = '#fff6e6';
      ctx.font = '900 27px ' + FONT;
      ctx.fillText(fmt(score), 16, 52);

      /* 중앙: 콤보 */
      if (combo >= 2) {
        var sc = 1 + comboPop * 0.32;
        ctx.save();
        ctx.translate(240, 44);
        ctx.scale(sc, sc);
        ctx.textAlign = 'center';
        var cg = ctx.createLinearGradient(-40, 0, 40, 0);
        cg.addColorStop(0, feverT > 0 ? '#fff2c4' : '#ffd166');
        cg.addColorStop(1, feverT > 0 ? '#ff9a3c' : '#ff56d1');
        ctx.fillStyle = cg;
        ctx.font = '900 30px ' + FONT;
        ctx.fillText(String(combo), 0, 0);
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.font = '800 10px ' + FONT;
        ctx.fillText('COMBO', 0, 14);
        ctx.restore();
      } else {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.font = '800 11px ' + FONT;
        ctx.fillText('COMBO READY', 240, 44);
      }

      /* 우: 스테이지 · BPM */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.font = '800 10px ' + FONT;
      ctx.fillText('STAGE ' + (stageIdx + 1) + ' / ' + STAGES.length, VW - 16, 24);
      var st = stageOf(stageIdx);
      ctx.fillStyle = st ? st.accent : C.cyan;
      ctx.font = '900 19px ' + FONT;
      ctx.fillText('BPM ' + (st ? st.bpm : 110), VW - 16, 48);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '700 11px ' + FONT;
      ctx.fillText(st ? st.name : '', VW - 16, 66);

      /* 라이프 게이지 */
      var gw = VW - 32;
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(16, GAUGE_Y + 1, gw, 8);
      var lk = clamp(life / 100, 0, 1);
      var lg2 = ctx.createLinearGradient(16, 0, 16 + gw, 0);
      lg2.addColorStop(0, lk < 0.3 ? '#ff4f68' : '#5affc8');
      lg2.addColorStop(0.6, lk < 0.3 ? '#ff8f4d' : '#3ee7ff');
      lg2.addColorStop(1, '#ffd166');
      ctx.fillStyle = lg2;
      ctx.fillRect(16, GAUGE_Y + 1, gw * lk, 8);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(15.5, GAUGE_Y + 0.5, gw + 1, 9);

      /* 피버 게이지 */
      if (feverT > 0) {
        ctx.fillStyle = 'rgba(255,209,102,0.9)';
        ctx.fillRect(16, GAUGE_Y + 12, gw * (feverT / FEVER_TIME), 4);
      }
    }

    function drawFeverFx() {
      if (feverT <= 0) { return; }
      var k = Math.min(1, feverT / 0.5);
      var a = 0.16 * k;
      var g = ctx.createLinearGradient(0, LANE_TOP - 40, 0, LANE_BOT + 60);
      g.addColorStop(0, 'rgba(255,209,102,0)');
      g.addColorStop(0.5, 'rgba(255,209,102,' + a + ')');
      g.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, LANE_TOP - 40, VW, LANE_BOT - LANE_TOP + 100);

      ctx.save();
      ctx.strokeStyle = 'rgba(255,225,150,' + (0.22 + Math.sin(tGlobal * 9) * 0.1) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, LANE_TOP - 34);
      ctx.lineTo(VW, LANE_TOP - 34);
      ctx.moveTo(0, LANE_BOT + 52);
      ctx.lineTo(VW, LANE_BOT + 52);
      ctx.stroke();
      ctx.restore();
    }

    function draw() {
      var shakeOff = { x: 0, y: 0 };
      if (shakeT > 0 && shakeMag > 0) {
        var kk = shakeT / 0.3;
        shakeOff.x = (Math.random() * 2 - 1) * shakeMag * kk;
        shakeOff.y = (Math.random() * 2 - 1) * shakeMag * kk;
      }
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.save();
      ctx.translate(shakeOff.x, shakeOff.y);

      if (backdrop) { ctx.drawImage(backdrop, 0, 0, VW, VH); }
      else { ctx.fillStyle = '#05040d'; ctx.fillRect(0, 0, VW, VH); }

      /* 동적 별가루 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var s = 0; s < 22; s++) {
        var sx = ((s * 137 + Math.sin(tGlobal * 0.4 + s) * 40) % VW + VW) % VW;
        var sy = ((s * 89 + 60 + Math.cos(tGlobal * 0.33 + s * 1.7) * 22) % 520 + 520) % 520;
        var al = 0.06 + 0.12 * Math.abs(Math.sin(tGlobal * 1.4 + s));
        ctx.fillStyle = 'rgba(255,220,180,' + al.toFixed(3) + ')';
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.restore();

      drawEqualizer();
      drawLanes();
      drawFeverFx();

      /* 드럼롤 · 노트 */
      var i;
      for (i = 0; i < notes.length; i++) {
        if (notes[i].type === 'roll') { drawRoll(notes[i]); }
      }
      for (i = 0; i < notes.length; i++) {
        if (notes[i].type !== 'roll') { drawNote(notes[i]); }
      }

      drawJudge();
      drawPads();

      /* 이펙트 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var p = 0; p < parts.length; p++) {
        var pp = parts[p];
        var k = 1 - pp.t / pp.ttl;
        ctx.globalAlpha = Math.max(0, k);
        if (pp.shape === 'spark') {
          ctx.strokeStyle = pp.color;
          ctx.lineWidth = Math.max(1, pp.size * 0.9);
          ctx.beginPath();
          ctx.moveTo(pp.x, pp.y);
          ctx.lineTo(pp.x - pp.vx * 0.03, pp.y - pp.vy * 0.03);
          ctx.stroke();
        } else if (pp.shape === 'square') {
          ctx.save();
          ctx.translate(pp.x, pp.y); ctx.rotate(pp.rot);
          ctx.fillStyle = pp.color;
          ctx.fillRect(-pp.size / 2, -pp.size / 2, pp.size, pp.size);
          ctx.restore();
        } else {
          ctx.fillStyle = pp.color;
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, Math.max(0.5, pp.size * (0.3 + k * 0.8)), 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      for (var r = 0; r < rings.length; r++) {
        var rg = rings[r];
        var rk = 1 - rg.t / rg.ttl;
        var rr2 = lerp(rg.r0, rg.r1, 1 - rk);
        ctx.globalAlpha = Math.max(0, rk) * 0.9;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = Math.max(0.8, rg.w * rk);
        ctx.beginPath(); ctx.arc(rg.x, rg.y, rr2, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 판정 텍스트 */
      for (var t = 0; t < texts.length; t++) {
        var tx = texts[t];
        var tk = 1 - tx.t / tx.ttl;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, tk * 1.6));
        ctx.fillStyle = tx.color;
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText(tx.str, tx.x, tx.y);
        ctx.restore();
      }

      /* 배너 */
      for (var b = 0; b < banners.length; b++) {
        var bn = banners[b];
        var bk = bn.t / bn.ttl;
        var a2 = bk < 0.16 ? bk / 0.16 : (bk > 0.72 ? (1 - bk) / 0.28 : 1);
        ctx.save();
        ctx.globalAlpha = clamp(a2, 0, 1);
        ctx.textAlign = 'center';
        ctx.font = '900 25px ' + FONT;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillText(bn.str, 242, 202);
        ctx.fillStyle = bn.color;
        ctx.fillText(bn.str, 240, 200);
        ctx.restore();
      }

      /* 인트로 카운트다운 */
      if (phase === 'intro') {
        var c = clamp(introT, 0, 2);
        var label = c > 1.34 ? 'READY' : (c > 0.67 ? 'SET' : 'GO!');
        ctx.save();
        ctx.textAlign = 'center';
        ctx.globalAlpha = 0.9;
        ctx.font = '900 54px ' + FONT;
        ctx.fillStyle = c > 0.67 ? C.cyan : C.gold;
        ctx.fillText(label, 240, 240);
        ctx.restore();
      }
      if (phase === 'interlude') {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = '900 16px ' + FONT;
        ctx.fillText('NEXT STAGE …', 240, 240);
        ctx.restore();
      }

      /* 붉은 비네트 (라이프 위험) */
      if (life < 30 && phase === 'play') {
        var vg = ctx.createRadialGradient(240, 380, 120, 240, 380, 420);
        vg.addColorStop(0, 'rgba(255,40,70,0)');
        vg.addColorStop(1, 'rgba(255,40,70,' + (0.1 + (1 - life / 30) * 0.22) + ')');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, VW, VH);
      }

      drawHud();
      ctx.restore();

      /* 플래시 */
      if (flashT > 0 && flashA > 0) {
        ctx.save();
        ctx.globalAlpha = flashA * (flashT / 0.4);
        ctx.fillStyle = '#fff3d0';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
    }

    /* ---------------- 3-12. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      var x = ((clientX - r.left) / Math.max(1, r.width)) * VW;
      var y = ((clientY - r.top) / Math.max(1, r.height)) * VH;
      return { x: x, y: y };
    }

    function handleTap(clientX, clientY) {
      var v = toVirtual(clientX, clientY);
      if (v.y < PAD_TOP - 10) { return false; }
      var lane = v.x < 240 ? 0 : 1;
      tapPad(lane);
      return true;
    }

    function onPointerDown(e) {
      if (destroyed) { return; }
      if (!started || paused || over) { return; }
      var consumed = handleTap(e.clientX, e.clientY);
      if (consumed) {
        try { e.preventDefault(); } catch (err) { }
      }
    }

    function onKeyDown(e) {
      if (destroyed || paused) { return; }
      var k = e.key;
      var lower = (typeof k === 'string') ? k.toLowerCase() : '';
      if (!started || over) { return; }
      if (lower === 'd' || lower === 'f' || k === 'ArrowLeft' || k === ' ') {
        if (k === ' ') { if (!e.repeat) { tapPad(0); } e.preventDefault(); return; }
        if (!e.repeat) { tapPad(0); }
        e.preventDefault();
      } else if (lower === 'j' || lower === 'k' || k === 'ArrowRight') {
        if (!e.repeat) { tapPad(1); }
        e.preventDefault();
      } else if (k === 'Escape') {
        setPaused(true);
      }
      SFX.unlock();
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-13. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) { lastTs = 0; }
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
      try { if (styleEl && styleEl.parentNode) { styleEl.parentNode.removeChild(styleEl); } } catch (e) { }
      try { if (host && host.parentNode) { host.parentNode.removeChild(host); } } catch (e) { }
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      backdrop = null;
      notes = []; parts = []; rings = []; texts = []; fw = []; banners = [];
      chart = null;
    }

    /* ---------------- 3-14. 레이아웃 · 루프 ---------------- */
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

    function loop(ts) {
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
    }

    /* ---------------- 3-15. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui();
      started = true;
      startRun();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () {
      SFX.ui(); setPaused(false); started = true; startRun();
    });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildBackdrop();
    if (typeof A.best === 'number') { bestScore = A.best; }

    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-16. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        var pending = 0;
        for (var i = 0; i < notes.length; i++) { if (!notes[i].judged) { pending++; } }
        return {
          phase: phase, stage: stageIdx + 1, songT: Math.round(songT * 1000) / 1000,
          score: Math.round(score), combo: combo, maxCombo: maxCombo, life: Math.round(life * 10) / 10,
          perfect: perfect, good: good, miss: miss,
          fever: Math.round(feverT * 100) / 100, feverCount: feverCount,
          notes: notes.length, pending: pending,
          over: over, fps: Math.round(fpsAvg * 10) / 10,
          parts: parts.length, started: started, paused: paused
        };
      },
      __qaStart: function () { started = true; startRun(); return this.__qa(); },
      __qaAuto: function (sec) {
        autoPlay = true;
        var t = 0, step = 1 / 60;
        var guard = 0;
        while (t < (sec || 10) && guard < 20000) {
          update(step); t += step; guard++;
          if (over) { break; }
        }
        autoPlay = false;
        return this.__qa();
      },
      __qaTap: function (lane) { tapPad(lane || 0); return this.__qa(); },
      __qaSeek: function (t) { songT = t; return this.__qa(); },
      __qaSim: function (sec) {
        var t = 0, step = 1 / 60, guard = 0;
        while (t < (sec || 1) && guard < 30000) { update(step); t += step; guard++; if (over) { break; } }
        return this.__qa();
      },
      __qaFever: function (s) { feverT = s || FEVER_TIME; return this.__qa(); },
      __qaLife: function (v) { life = v == null ? 78 : v; return this.__qa(); },
      __qaGod: function (v) { godMode = !!v; return this.__qa(); },
      __qaNext: function () { nextStage(); return this.__qa(); },
      __qaOver: function () { finishRun(false); return this.__qa(); },
      __qaClear: function () { finishRun(true); return this.__qa(); },
      __qaChart: function () {
        var g = { normal: 0, gold: 0, roll: 0 };
        for (var i = 0; i < notes.length; i++) {
          if (notes[i].type === 'gold') { g.gold++; }
          else if (notes[i].type === 'roll') { g.roll++; }
          else { g.normal++; }
        }
        return g;
      },
      __qaSetStage: function (i) { beginStage(clamp(i || 0, 0, STAGES.length - 1)); return this.__qa(); },
      __qaEnd: function () { songT = endT - 0.05; return this.__qa(); },
      __qaNextNote: function () {
        for (var i = 0; i < notes.length; i++) {
          if (!notes[i].judged && notes[i].type !== 'roll') {
            return { t: notes[i].t, lane: notes[i].lane, type: notes[i].type, idx: i };
          }
        }
        return null;
      },
      __qaNotes: function () {
        var out = [];
        for (var i = 0; i < notes.length; i++) {
          out.push({ t: Math.round(notes[i].t * 1000) / 1000, lane: notes[i].lane, type: notes[i].type, judged: notes[i].judged, hits: notes[i].hits || 0, dur: notes[i].dur || 0 });
        }
        return out;
      },
      __qaNotesSummary: function () {
        var n = 0, g = 0, r = 0, last = 0;
        for (var i = 0; i < notes.length; i++) {
          if (notes[i].type === 'gold') { g++; } else if (notes[i].type === 'roll') { r++; } else { n++; }
          last = Math.max(last, notes[i].t + (notes[i].dur || 0));
        }
        return { normal: n, gold: g, roll: r, lastT: Math.round(last * 100) / 100, end: Math.round(endT * 100) / 100 };
      }
    };
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록 · 카드 프리뷰
   * ========================================================================== */
  GL.register({
    id: 'neon-taiko',
    title: '네온 타이코 드럼: 마츠리 비트',
    name: '네온 타이코 드럼: 마츠리 비트',
    icon: '\uD83E\uDD41',
    genre: 'speed',
    isNew: false,
    create: create,
    desc: '마츠리 밤의 네온 북을 두드리는 2버튼 리듬 액션! 하단 대형 DON(빨강)·KAT(파랑) 패드와 D/F · J/K 키로 횡스크롤 노트를 정확히 타격합니다. 일반 돈/카츠, 양쪽 아무 버튼이나 통하는 대형 황금 노트, 지나가는 동안 폭풍 연타하는 드럼롤 연타 노트까지. 3곡 스테이지(BPM 110 → 135 → 160) · PERFECT/GOOD/MISS 판정 · 콤보 배수 · 라이프 게이지, 그리고 15콤보에서 6초간 황금 레인 + 점수 ×2 + 폭죽이 터지는 MATSURI FEVER!',
    accents: ['#ffd166', '#ff56d1'],
    keywords: '리듬 리듬게임 타이코 북 드럼 마츠리 돈 카츠 2버튼 리듬액션 콤보 피버 판정 4인 동시대전 릴레이 rhythm taiko drum matsuri fever',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: function (c2, w, h, time) {
      var t = (time || 0) / 1000;
      var bg = c2.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a0618');
      bg.addColorStop(0.55, '#200c26');
      bg.addColorStop(1, '#0b0512');
      c2.fillStyle = bg;
      c2.fillRect(0, 0, w, h);

      /* 등불 */
      for (var i = 0; i < 5; i++) {
        var lx = (i + 0.5) * w / 5;
        var ly = h * 0.18 + Math.sin(t * 1.4 + i) * 3;
        var g = c2.createRadialGradient(lx, ly, 1, lx, ly, 14);
        g.addColorStop(0, i % 2 ? 'rgba(255,209,102,0.75)' : 'rgba(255,86,209,0.6)');
        g.addColorStop(1, 'rgba(255,120,80,0)');
        c2.fillStyle = g;
        c2.beginPath(); c2.arc(lx, ly, 14, 0, Math.PI * 2); c2.fill();
      }

      /* 레인 */
      var laneY = [h * 0.36, h * 0.48];
      for (var l = 0; l < 2; l++) {
        c2.strokeStyle = l === 0 ? 'rgba(255,79,104,0.22)' : 'rgba(62,231,255,0.2)';
        c2.lineWidth = 1;
        c2.beginPath(); c2.moveTo(0, laneY[l]); c2.lineTo(w, laneY[l]); c2.stroke();
      }

      /* 노트 */
      for (var n = 0; n < 5; n++) {
        var nx = ((t * 90 + n * (w / 5)) % (w + 60)) - 20;
        var lane = n % 2;
        var y = laneY[lane];
        if (lane === 0) {
          c2.fillStyle = '#ff5468';
          c2.beginPath(); c2.arc(nx, y, 8, 0, Math.PI * 2); c2.fill();
          c2.strokeStyle = 'rgba(255,220,180,0.9)'; c2.lineWidth = 1.4;
          c2.beginPath(); c2.arc(nx, y, 6, 0, Math.PI * 2); c2.stroke();
        } else {
          c2.strokeStyle = '#8ff4ff'; c2.lineWidth = 3.4;
          c2.beginPath(); c2.arc(nx, y, 7, 0, Math.PI * 2); c2.stroke();
        }
      }

      /* 패드 두 개 */
      var pr = Math.min(w, h) * 0.14;
      var pads = [[w * 0.32, h * 0.83, '#c81641', '#ff5468'], [w * 0.68, h * 0.83, '#1a8fc4', '#3ee7ff']];
      for (var p = 0; p < 2; p++) {
        var pg = c2.createRadialGradient(pads[p][0], pads[p][1], 2, pads[p][0], pads[p][1], pr);
        pg.addColorStop(0, pads[p][3]);
        pg.addColorStop(1, pads[p][2]);
        c2.fillStyle = pg;
        c2.beginPath(); c2.arc(pads[p][0], pads[p][1], pr, 0, Math.PI * 2); c2.fill();
        c2.strokeStyle = 'rgba(255,255,255,0.28)';
        c2.lineWidth = 1.6;
        c2.beginPath(); c2.arc(pads[p][0], pads[p][1], pr * 0.7, 0, Math.PI * 2); c2.stroke();
      }

      /* 판정 링 */
      var ringR = 12 + ((t * 40) % 20);
      c2.strokeStyle = 'rgba(255,209,102,' + (0.7 - ((t * 40) % 20) / 28).toFixed(2) + ')';
      c2.lineWidth = 2;
      c2.beginPath(); c2.arc(w * 0.14, laneY[0], ringR, 0, Math.PI * 2); c2.stroke();
    }
  });
})();
