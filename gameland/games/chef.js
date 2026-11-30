/* ============================================================
   🍔 네온 야식 셰프: 스피드 오더 — GameLand 모듈 (v2.6)
   ------------------------------------------------------------
   • 야간 네온 푸드트럭 키친 아케이드 — 최대 3명 손님의 야식 주문을
     재료 6종(번·패티·치즈·상추·소스·사이드)으로 빠르게 쌓아 🛎️ 서빙
   • 패티 굽기 타이밍 미니게이지 — 노릇노릇 골든 굽기면 콤보 + 보너스
   • 5연속 퍼펙트 → ⚡ NEON FEAST 피버 8초 (점수 ×2.5 · 자동 골든 굽기 ·
     손님 인내심 정지)
   • 매 3웨이브마다 3단 풀코스 VIP 손님 (제한 시간 + 고보상)
   • 60fps 캔버스: 네온 스카이라인 · 탄젠트 낙하 · 그릴 스파크 · 서빙 궤적
     · 퍼펙트 플래시/화면 흔들림 · WebAudio 합성음(포털 🔇 연동)
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 760;
  var TAU = Math.PI * 2;
  var STORE_KEY = 'jaeu.gameland.chef.v1';
  var FONT = 'Pretendard,system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif';
  var EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","EmojiOne Color",sans-serif';

  var C = {
    cyan: '#3ee7ff', mint: '#5affc8', pink: '#ff56d1', violet: '#9b6bff',
    gold: '#ffd166', red: '#ff3b5c', orange: '#ff9d5c', ink: '#eaf9ff',
    dim: '#8fa6c8', mute: '#6d7f9c'
  };

  /* ---------------- 튜닝 ---------------- */
  var COOK_DUR = 2.0;          // 패티가 타기까지 (초)
  var GOLD_A = 0.40, GOLD_B = 0.82;  // 골든 굽기 창 (cook 0~1)
  var FEVER_TIME = 8;
  var FEVER_MULT = 2.5;
  var FEVER_CHAIN = 5;
  var HEARTS = 3;
  var SERVE_PER_WAVE = 5;
  var MAX_CUS = 3;
  var CUS_Y = 48, CUS_H = 190, CUS_W = 146, CUS_GAP = 6;
  var CUS_X0 = (VW - (CUS_W * 3 + CUS_GAP * 2)) / 2;
  var RAIL_Y = CUS_Y + CUS_H + 6;   // 244
  var PLATE_Y = 668;

  /* ---------------- 재료 ---------------- */
  var ING = [
    { key: 'bun', label: '번', emoji: '🍞', col: '#f2c47e', w: 140, h: 22 },
    { key: 'patty', label: '패티', emoji: '🥩', col: '#b46a3c', w: 148, h: 18 },
    { key: 'cheese', label: '치즈', emoji: '🧀', col: '#ffc53d', w: 144, h: 10 },
    { key: 'lettuce', label: '상추', emoji: '🥬', col: '#5fd07a', w: 152, h: 12 },
    { key: 'sauce', label: '소스', emoji: '🥫', col: '#ff5a3c', w: 122, h: 6 },
    { key: 'side', label: '사이드', emoji: '🍟', col: '#ff8a3d', w: 58, h: 22 }
  ];

  /* ---------------- 레시피 (웨이브마다 조합 확장) ---------------- */
  var RECIPES = [
    { id: 'cheese', name: '치즈버거', icon: '🍔', seq: [0, 1, 2, 0], tier: 0 },
    { id: 'hotdog', name: '핫도그', icon: '🌭', seq: [0, 1, 4, 0], tier: 0 },
    { id: 'taco', name: '타코', icon: '🌮', seq: [0, 1, 3, 4, 0], tier: 1 },
    { id: 'setmenu', name: '야식 세트', icon: '🍟', seq: [0, 1, 2, 0, 5], tier: 1 },
    { id: 'double', name: '더블버거', icon: '🍔', seq: [0, 1, 2, 1, 2, 0], tier: 2 },
    { id: 'ramen', name: '치즈 라면', icon: '🍜', seq: [2, 1, 4, 2], tier: 2 },
    { id: 'chicken', name: '치킨 박스', icon: '🍗', seq: [1, 1, 4, 1], tier: 2 },
    { id: 'deluxe', name: '트리플 딜럭스', icon: '👑', seq: [0, 1, 2, 3, 4, 1, 2, 0], tier: 3 }
  ];
  var REC_MAP = {};
  RECIPES.forEach(function (r) { REC_MAP[r.id] = r; });

  /* ---------------- 손님 외형 ---------------- */
  var FACES = ['cat', 'robot', 'alien', 'human', 'ghost', 'cat', 'robot'];
  var NEONS = ['#3ee7ff', '#ff56d1', '#5affc8', '#ffd166', '#9b6bff', '#ff9d5c', '#ff6b8a'];
  var NAMES = ['네온냥', '로보', '그린', '미스터K', '루나', '스파키', '핑크비', '달토끼', '치즈맨', '별이'];

  /* ---------------- 유틸 ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIn(t) { return t * t * t; }
  function easeBack(t) { var c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function hexA(hex, a) {
    if (!hex || hex.charAt(0) !== '#') return hex;
    var r = parseInt(hex.substr(1, 2), 16), g = parseInt(hex.substr(3, 2), 16), b = parseInt(hex.substr(5, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU); }

  /* ---------------- 합성음 (포털 🔇 연동) ---------------- */
  function createSynth() {
    var actx = null, master = null, closed = false, noiseBuf = null;
    function muted() {
      try { if (window.GameLand && GameLand.state && GameLand.state.sound === false) return true; } catch (e) { }
      return false;
    }
    function ac() {
      if (closed || muted()) return null;
      try {
        if (!actx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          actx = new AC();
          master = actx.createGain();
          master.gain.value = 0.34;
          master.connect(actx.destination);
        }
        if (actx.state === 'suspended') { var p = actx.resume(); if (p && p.catch) p.catch(function () { }); }
        return actx;
      } catch (e) { actx = null; return null; }
    }
    function tone(o) {
      var c = ac(); if (!c) return;
      try {
        var t0 = c.currentTime + (o.delay || 0);
        var dur = o.dur || 0.12;
        var osc = c.createOscillator(), g = c.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(Math.max(20, o.freq || 440), t0);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
        var peak = (o.gain == null ? 0.15 : o.gain);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        if (o.filter) {
          var f = c.createBiquadFilter();
          f.type = o.filter;
          f.frequency.value = o.fq || 1200;
          osc.connect(f); f.connect(g);
        } else {
          osc.connect(g);
        }
        g.connect(master);
        osc.start(t0); osc.stop(t0 + dur + 0.04);
      } catch (e) { }
    }
    function noise(o) {
      var c = ac(); if (!c) return;
      try {
        if (!noiseBuf) {
          var len = Math.floor(c.sampleRate * 0.7);
          noiseBuf = c.createBuffer(1, len, c.sampleRate);
          var d = noiseBuf.getChannelData(0);
          for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        }
        var t0 = c.currentTime + (o.delay || 0);
        var dur = o.dur || 0.16;
        var src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
        src.buffer = noiseBuf;
        f.type = o.filter || 'bandpass';
        f.frequency.setValueAtTime(o.freq || 1400, t0);
        if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t0 + dur);
        f.Q.value = o.q || 1.1;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.2 : o.gain, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t0); src.stop(t0 + dur + 0.03);
      } catch (e) { }
    }
    return {
      tap: function (i) {
        var f = [520, 300, 660, 740, 420, 560][i % 6] || 500;
        tone({ freq: f, to: f * 1.35, dur: 0.075, type: 'triangle', gain: 0.11 });
        if (i === 1) noise({ freq: 2200, to: 900, dur: 0.16, gain: 0.1, filter: 'bandpass', q: 0.8 });
      },
      sizzle: function () { noise({ freq: 3400, to: 1500, dur: 0.3, gain: 0.055, q: 0.7 }); },
      golden: function () {
        tone({ freq: 1180, dur: 0.1, type: 'triangle', gain: 0.13 });
        tone({ freq: 1760, dur: 0.16, type: 'sine', gain: 0.1, delay: 0.055 });
      },
      burn: function () {
        tone({ freq: 150, to: 90, dur: 0.24, type: 'sawtooth', gain: 0.08 });
        noise({ freq: 700, to: 240, dur: 0.26, gain: 0.07, filter: 'lowpass' });
      },
      bell: function () {
        tone({ freq: 1320, dur: 0.18, type: 'sine', gain: 0.15 });
        tone({ freq: 990, dur: 0.34, type: 'sine', gain: 0.13, delay: 0.11 });
      },
      perfect: function (n) {
        var base = 660 * Math.pow(1.06, Math.min(8, n || 0));
        [0, 0.07, 0.14, 0.22].forEach(function (d, i) {
          tone({ freq: base * [1, 1.26, 1.5, 2][i], dur: 0.14, type: 'triangle', gain: 0.1, delay: d });
        });
      },
      fever: function () {
        [0, 1, 2, 3, 4, 5].forEach(function (i) {
          tone({ freq: 440 * Math.pow(1.122, i), dur: 0.18, type: 'square', gain: 0.055, delay: i * 0.075 });
        });
        noise({ freq: 900, to: 5200, dur: 0.5, gain: 0.07, filter: 'highpass' });
      },
      wrong: function () {
        tone({ freq: 200, to: 120, dur: 0.2, type: 'square', gain: 0.08 });
        tone({ freq: 150, to: 96, dur: 0.24, type: 'square', gain: 0.07, delay: 0.09 });
      },
      leave: function () {
        tone({ freq: 420, to: 210, dur: 0.3, type: 'sine', gain: 0.1 });
        tone({ freq: 300, to: 140, dur: 0.4, type: 'sine', gain: 0.08, delay: 0.14 });
      },
      clear: function () { noise({ freq: 500, to: 2400, dur: 0.2, gain: 0.07, filter: 'bandpass', q: 1.6 }); },
      over: function () {
        [520, 420, 320, 220, 160].forEach(function (f, i) {
          tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.1, delay: i * 0.13 });
        });
      },
      ui: function () { tone({ freq: 720, to: 980, dur: 0.08, type: 'triangle', gain: 0.1 }); },
      close: function () {
        closed = true;
        try { if (actx) { var p = actx.close(); if (p && p.catch) p.catch(function () { }); } } catch (e) { }
        actx = null; master = null;
      }
    };
  }

  /* ============================================================
     허브 카드 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#120a22');
    g.addColorStop(0.55, '#0a0718');
    g.addColorStop(1, '#04030c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var p = 0.5 + 0.5 * Math.sin(t * 0.0022);
    var cyc = (t * 0.00042) % 1;                  // 0~1 쌓기 사이클
    var stacks = [4, 6, 5];
    var burger = [0, 1, 2, 1, 3, 2, 0];

    // 스카이라인
    ctx.fillStyle = 'rgba(255,86,209,.10)';
    for (var i = 0; i < 9; i++) {
      var bw = w * 0.09, bh = h * (0.12 + 0.09 * ((i * 37) % 5) / 4);
      ctx.fillRect(w * 0.02 + i * (bw * 1.12), h * 0.36 - bh, bw * 0.86, bh);
    }
    // 어닝
    for (var s = 0; s < 12; s++) {
      ctx.fillStyle = s % 2 ? 'rgba(255,86,209,.55)' : 'rgba(62,231,255,.45)';
      var sw = w / 12;
      ctx.beginPath();
      ctx.moveTo(s * sw, 0);
      ctx.lineTo((s + 1) * sw, 0);
      ctx.lineTo((s + 1) * sw - 2, h * 0.11);
      ctx.lineTo(s * sw + 2, h * 0.11);
      ctx.closePath();
      ctx.fill();
    }
    // 손님 카드
    for (var k = 0; k < 3; k++) {
      var cw = w * 0.26, chh = h * 0.3, cx = w * 0.075 + k * (w * 0.29);
      var acc = ['#3ee7ff', '#ff56d1', '#5affc8'][k];
      ctx.save();
      rr(ctx, cx, h * 0.17, cw, chh, w * 0.035);
      ctx.fillStyle = 'rgba(16,12,30,.9)';
      ctx.fill();
      ctx.strokeStyle = hexA(acc, 0.5 + 0.3 * p);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // 말풍선 점
      for (var b = 0; b < stacks[k]; b++) {
        ctx.fillStyle = hexA(acc, 0.75);
        ctx.fillRect(cx + cw * 0.12 + b * cw * 0.16, h * 0.21, cw * 0.11, cw * 0.11);
      }
      // 얼굴
      ctx.fillStyle = hexA(acc, 0.2);
      circle(ctx, cx + cw / 2, h * 0.36, cw * 0.19);
      ctx.fill();
      ctx.strokeStyle = hexA(acc, 0.9);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = hexA(acc, 0.95);
      circle(ctx, cx + cw / 2 - cw * 0.07, h * 0.355, 1.5); ctx.fill();
      circle(ctx, cx + cw / 2 + cw * 0.07, h * 0.355, 1.5); ctx.fill();
      // 인내심
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      rr(ctx, cx + cw * 0.12, h * 0.44, cw * 0.76, h * 0.018, h * 0.01);
      ctx.fill();
      ctx.fillStyle = k === 1 ? '#ffd166' : hexA(acc, .85);
      rr(ctx, cx + cw * 0.12, h * 0.44, cw * 0.76 * (0.9 - 0.5 * p), h * 0.018, h * 0.01);
      ctx.fill();
      ctx.restore();
    }
    // 트레이 + 버거 쌓기
    var trayY = h * 0.9, midx = w * 0.5;
    var n = Math.min(burger.length, 1 + Math.floor(cyc * burger.length * 1.15));
    var yy = trayY;
    for (var q = 0; q < n; q++) {
      var id = burger[q % burger.length];
      var iw = w * (id === 0 ? 0.32 : id === 1 ? 0.28 : id === 3 ? 0.32 : 0.3);
      var ih = Math.max(3, iw * [0.14, 0.1, 0.07, 0.08, 0.05, 0.13][id]);
      ctx.fillStyle = ['#f2c47e', '#b46a3c', '#ffc53d', '#5fd07a', '#ff5a3c', '#ff8a3d'][id];
      rr(ctx, midx - iw / 2, yy - ih, iw, ih, ih * 0.5);
      ctx.fill();
      yy -= ih * 0.82;
    }
    // 트레이
    ctx.fillStyle = 'rgba(255,255,255,.1)';
    rr(ctx, midx - w * 0.24, trayY, w * 0.48, h * 0.03, h * 0.015);
    ctx.fill();
    ctx.strokeStyle = 'rgba(62,231,255,.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 그릴 스파크
    for (var f = 0; f < 5; f++) {
      var ft = (t * 0.0012 + f * 0.23) % 1;
      ctx.fillStyle = 'rgba(255,190,90,' + (0.65 * (1 - ft)) + ')';
      circle(ctx, midx - w * 0.2 + f * w * 0.1, trayY - ft * h * 0.16, 1.4);
      ctx.fill();
    }
    // 네온 타이틀
    ctx.save();
    ctx.font = '900 ' + Math.round(h * 0.085) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255,86,209,.9)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = p > 0.5 ? '#ffb3e4' : '#ff56d1';
    ctx.fillText('🍔 SPEED ORDER', w * 0.5, h * 0.56);
    ctx.restore();
  }

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    api = api || {};
    var SND = createSynth();

    /* ---------------- 통산 저장 ---------------- */
    var store = { best: 0, games: 0, served: 0, perfects: 0, bestCombo: 0, bestWave: 1 };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Number(so.best) || 0;
          store.games = Number(so.games) || 0;
          store.served = Number(so.served) || 0;
          store.perfects = Number(so.perfects) || 0;
          store.bestCombo = Number(so.bestCombo) || 0;
          store.bestWave = Number(so.bestWave) || 1;
        }
      }
    } catch (e) { }
    function saveStore() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { } }

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'start', paused: false, frozen: false, t: 0,
      score: 0, combo: 0, chain: 0, served: 0, perfects: 0, burnts: 0, wrongs: 0, misses: 0,
      hearts: HEARTS, wave: 1, fever: 0, vipNext: false, spawnT: 1.4,
      stack: [], customers: [], over: false, best: store.best, newBest: false, coin: 0,
      maxCombo: 0, shift: 0, shakeT: 0, shakeMag: 0, flash: 0, flashCol: '#fff',
      bannerT: 0, bannerDur: 1, bannerTxt: '', bannerSub: '', bannerKind: 'wave',
      nextCid: 1, serveFlash: 0, zoom: 1
    };
    var parts = [], texts = [], flights = [], rings = [];

    /* ---------------- CSS ---------------- */
    var CSS = [
      '#chWrap{position:relative;width:100%;max-width:680px;margin:0 auto;height:100%;display:flex;flex-direction:column;overflow:hidden;background:#05040e;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';color:#eaf9ff}',
      '#chWrap *{box-sizing:border-box}',
      /* 상단 HUD */
      '#chTop{flex:0 0 auto;display:flex;align-items:center;gap:4px;padding:5px 7px 4px;background:linear-gradient(180deg,rgba(20,10,32,.98),rgba(8,6,18,.82));border-bottom:1px solid rgba(255,86,209,.16);z-index:6}',
      '#chTop .ch-pill{display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:8px;background:rgba(8,10,24,.72);border:1px solid rgba(120,160,255,.16);font:800 10.5px/1.15 ' + FONT + ';font-variant-numeric:tabular-nums;white-space:nowrap}',
      '#chTop .ch-pill span{font-size:10px;opacity:.9}',
      '#chTop .ch-pill b{font-weight:900}',
      '#chTop .ch-score{color:#ffd166;border-color:rgba(255,209,102,.28)}',
      '#chTop .ch-wave{color:#9df0ff;border-color:rgba(62,231,255,.26)}',
      '#chTop .ch-combo{color:#ffb3e4;border-color:rgba(255,86,209,.3);opacity:0;transform:scale(.9);transition:opacity .15s,transform .15s}',
      '#chTop .ch-combo.is-on{opacity:1;transform:scale(1)}',
      '#chTop .ch-feverpill{color:#ffd9f4;border-color:rgba(255,86,209,.7);background:rgba(60,10,50,.85);box-shadow:0 0 14px -2px rgba(255,86,209,.7);animation:chFevPulse .8s ease-in-out infinite}',
      '#chTop .ch-feverpill[hidden]{display:none}',
      '@keyframes chFevPulse{0%,100%{box-shadow:0 0 10px -4px rgba(255,86,209,.6)}50%{box-shadow:0 0 18px 0 rgba(255,86,209,.9)}}',
      '#chTop .ch-hearts{margin-left:auto;font-size:12px;letter-spacing:1px;color:#ff5c78;text-shadow:0 0 10px rgba(255,60,100,.7);white-space:nowrap}',
      '#chTop .ch-pause{width:28px;height:26px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:12px;color:#cfe7ff;background:rgba(255,255,255,.06);border:1px solid rgba(120,180,255,.22);cursor:pointer;font-family:' + FONT + '}',
      '#chTop .ch-pause.is-on{color:#ffd166;border-color:rgba(255,209,102,.6)}',
      /* 무대 */
      '#chStage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;background:radial-gradient(600px 400px at 50% 40%,rgba(60,20,70,.5),#05040e 78%)}',
      '#chStage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}',
      /* 하단 패드 */
      '#chPad{flex:0 0 auto;display:grid;grid-template-columns:repeat(6,1fr);gap:4px;padding:5px 6px calc(5px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,rgba(6,4,14,0),rgba(10,6,20,.96) 38%);border-top:1px solid rgba(255,86,209,.14);touch-action:manipulation}',
      '#chPad .ch-ing{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:clamp(48px,6.2vh,70px);padding:2px;border-radius:12px;overflow:hidden;cursor:pointer;color:#eaf9ff;font-family:' + FONT + ';border:1.5px solid rgba(120,160,255,.2);background:linear-gradient(180deg,rgba(26,20,46,.96),rgba(10,8,20,.98));transition:transform .06s ease,border-color .12s ease,box-shadow .12s ease;touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
      '#chPad .ch-ing:active{transform:scale(.94)}',
      '#chPad .ch-ing .ch-ing-emo{font-size:19px;line-height:1;filter:drop-shadow(0 0 6px rgba(120,200,255,.35))}',
      '#chPad .ch-ing b{font:900 9px/1.1 ' + FONT + ';color:#cfe3ff;letter-spacing:-.01em}',
      '#chPad .ch-ing .ch-kbd{display:none;position:absolute;top:2px;right:4px;font:800 7.5px/1 ' + FONT + ';color:#7f90b0}',
      '#chPad .ch-ing.is-flip{border-color:rgba(255,209,102,.95);box-shadow:0 0 18px -3px rgba(255,209,102,.7),inset 0 0 16px rgba(255,209,102,.18);animation:chFlip 0.8s ease-in-out infinite}',
      '#chPad .ch-ing.is-flip b{color:#ffe08a}',
      '#chPad .ch-ing.is-flip::after{content:"골든!";position:absolute;top:1px;right:3px;font:900 6.5px/1 ' + FONT + ';color:#ffd166;letter-spacing:0}',
      '@keyframes chFlip{0%,100%{box-shadow:0 0 12px -4px rgba(255,209,102,.5)}50%{box-shadow:0 0 24px 1px rgba(255,209,102,.9)}}',
      '#chPad .ch-btn{grid-column:span 2;display:flex;align-items:center;justify-content:center;gap:5px;min-height:clamp(44px,5.4vh,60px);padding:2px 4px;border-radius:13px;cursor:pointer;font-family:' + FONT + ';touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:transform .06s ease,box-shadow .12s ease,border-color .12s ease}',
      '#chPad .ch-btn:active{transform:scale(.97)}',
      '#chPad .ch-btn span{font-size:17px;line-height:1}',
      '#chPad .ch-btn b{font:900 12.5px/1 ' + FONT + ';letter-spacing:-.01em}',
      '#chPad .ch-btn .ch-kbd{display:none;font:800 8px/1 ' + FONT + ';opacity:.6}',
      '#chPad .ch-bin{background:linear-gradient(180deg,rgba(50,20,34,.95),rgba(16,8,16,.98));border:1.5px solid rgba(255,90,120,.34);color:#ffc3cf}',
      '#chPad .ch-bin:active{border-color:rgba(255,90,120,.9);box-shadow:0 0 18px -4px rgba(255,90,120,.6)}',
      '#chPad .ch-serve{grid-column:span 4;background:linear-gradient(180deg,#ffe6a8,#ffc23d 45%,#ff9d2e);border:1.5px solid rgba(255,220,140,.9);color:#3a1a02;box-shadow:0 8px 22px -12px rgba(255,180,60,.9)}',
      '#chPad .ch-serve b{font:900 15px/1 ' + FONT + '}',
      '#chPad .ch-serve span{font-size:19px}',
      '#chPad .ch-serve:active{transform:scale(.97);box-shadow:0 0 22px -4px rgba(255,200,80,.95)}',
      '#chPad .ch-serve.is-ready{animation:chServe 0.7s ease-in-out infinite}',
      '@keyframes chServe{0%,100%{box-shadow:0 8px 22px -12px rgba(255,180,60,.9)}50%{box-shadow:0 0 26px 0 rgba(255,220,120,.95)}}',
      '@media (hover:hover) and (pointer:fine){#chPad .ch-ing .ch-kbd,#chPad .ch-btn .ch-kbd{display:block}}',
      /* 시작 카드 */
      '#chWrap .ch-start{position:absolute;inset:0;z-index:14;display:flex;align-items:center;justify-content:center;padding:10px;background:radial-gradient(600px 440px at 50% 38%,rgba(40,10,50,.72),rgba(4,3,10,.95));backdrop-filter:blur(4px);animation:chFade .24s ease both;overflow-y:auto}',
      '#chWrap .ch-start[hidden]{display:none}',
      '@keyframes chFade{from{opacity:0}to{opacity:1}}',
      '#chWrap .ch-card{width:min(400px,100%);border-radius:20px;padding:13px 13px 12px;text-align:center;background:linear-gradient(180deg,rgba(38,18,50,.97),rgba(8,6,16,.99));border:1px solid rgba(255,150,80,.28);box-shadow:0 30px 70px -30px #000,inset 0 1px 0 rgba(255,255,255,.08)}',
      '#chWrap .ch-emoji{font-size:30px;line-height:1;display:block;filter:drop-shadow(0 0 18px rgba(255,160,60,.75))}',
      '#chWrap .ch-card h3{margin:5px 0 1px;font:900 19px/1.18 ' + FONT + ';letter-spacing:-.03em}',
      '#chWrap .ch-sub{margin:0 0 8px;font:800 10px/1.4 ' + FONT + ';color:#ffb46b;letter-spacing:.06em}',
      '#chWrap .ch-rules{display:grid;grid-template-columns:1fr;gap:3px;margin:0 0 7px;text-align:left}',
      '#chWrap .ch-rules div{display:flex;align-items:center;gap:6px;padding:4px 7px;border-radius:8px;background:rgba(255,255,255,.045);border:1px solid rgba(255,150,80,.12)}',
      '#chWrap .ch-rules b{flex:0 0 auto;font:900 10px/1 ' + FONT + ';color:#ffd166;min-width:66px}',
      '#chWrap .ch-rules span{font:700 9px/1.32 ' + FONT + ';color:#b9c6db;word-break:keep-all}',
      '#chWrap .ch-tip{margin:0 0 8px;padding:5px 8px;border-radius:8px;text-align:left;font:700 8.8px/1.45 ' + FONT + ';color:#ffd9a0;background:rgba(255,209,102,.1);border:1px solid rgba(255,209,102,.22);word-break:keep-all}',
      '#chWrap .ch-start-best{margin:0 0 1px;font:800 11px/1.35 ' + FONT + ';color:#ffd166}',
      '#chWrap .ch-start-stat{margin:0 0 8px;font:700 9px/1.4 ' + FONT + ';color:#6d7f9c}',
      '#chWrap .ch-start-btn{display:block;width:100%;min-height:50px;border-radius:14px;border:0;cursor:pointer;color:#2a1202;background:linear-gradient(180deg,#ffe6a8,#ffb43d 60%,#ff8a2e);font:900 15px/1 ' + FONT + ';letter-spacing:.02em;box-shadow:0 12px 26px -14px rgba(255,180,60,.95);transition:transform .08s ease}',
      '#chWrap .ch-start-btn:active{transform:scale(.97)}',
      '#chWrap .ch-start-keys{margin:7px 0 0;font:700 8px/1.5 ' + FONT + ';color:#5e6f8c;word-break:keep-all}',
      /* 일시정지 */
      '#chWrap .ch-pauseveil{position:absolute;inset:0;z-index:13;display:flex;align-items:center;justify-content:center;background:rgba(4,3,12,.74);backdrop-filter:blur(3px);cursor:pointer}',
      '#chWrap .ch-pauseveil[hidden]{display:none}',
      '#chWrap .ch-pauseveil b{display:block;font:900 25px/1.2 ' + FONT + ';color:#ffd166;letter-spacing:-.02em;text-align:center}',
      '#chWrap .ch-pauseveil span{display:block;margin-top:6px;font:700 10px/1.4 ' + FONT + ';color:#8fa6c8;text-align:center}',
      /* 결과 카드 */
      '#chOver{z-index:15}',
      '#chOver .gm-overlay-card{width:min(400px,94%);padding:15px 14px}',
      '#chOver .ch-reward{margin:-6px 0 8px;font:900 11px/1.4 ' + FONT + ';color:#ffd166}',
      '#chOver .gm-result-grid{margin-bottom:7px}',
      '@media (min-height:880px){#chWrap .ch-card{width:min(440px,100%);padding:16px 16px 14px}#chWrap .ch-emoji{font-size:36px}#chWrap .ch-card h3{font-size:22px}#chWrap .ch-sub{font-size:11px}#chWrap .ch-rules b{font-size:11px;min-width:74px}#chWrap .ch-rules span{font-size:10px}#chWrap .ch-tip{font-size:9.6px}#chWrap .ch-start-btn{min-height:56px;font-size:16px}}',
      '@media (max-height:620px){#chPad .ch-ing{min-height:44px}#chPad .ch-btn{min-height:40px}#chWrap .ch-emoji{font-size:24px}#chWrap .ch-card h3{font-size:17px}#chWrap .ch-rules div{padding:3px 6px}}',
      '@media (orientation:landscape) and (max-height:520px){#chPad{grid-template-columns:repeat(6,1fr)}#chPad .ch-bin{grid-column:span 2}#chPad .ch-serve{grid-column:span 4}#chPad .ch-ing{min-height:40px}#chPad .ch-ing .ch-ing-emo{font-size:15px}#chPad .ch-ing b{font-size:8px}}'
    ].join('\n');

    /* ---------------- DOM ---------------- */
    var wrap = document.createElement('div');
    wrap.id = 'chWrap';
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    wrap.appendChild(styleEl);

    var top = document.createElement('div');
    top.id = 'chTop';
    top.innerHTML =
      '<div class="ch-pill ch-score"><span aria-hidden="true">🪙</span><b id="chScore">0</b></div>' +
      '<div class="ch-pill ch-wave">WAVE <b id="chWave">1</b></div>' +
      '<div class="ch-pill ch-combo" id="chComboPill"><span aria-hidden="true">🔥</span><b id="chCombo">0</b></div>' +
      '<div class="ch-pill ch-feverpill" id="chFeverPill" hidden><span aria-hidden="true">⚡</span><b id="chFeverT">0.0</b>s</div>' +
      '<div class="ch-hearts" id="chHearts">❤❤❤</div>' +
      '<button class="ch-pause" id="chPauseBtn" type="button" aria-label="일시정지">⏸</button>';
    wrap.appendChild(top);

    var stage = document.createElement('div');
    stage.id = 'chStage';
    wrap.appendChild(stage);

    var canvas = document.createElement('canvas');
    stage.appendChild(canvas);
    var ctx = canvas.getContext('2d');

    var pad = document.createElement('div');
    pad.id = 'chPad';
    var padHtml = '';
    for (var pi = 0; pi < ING.length; pi++) {
      padHtml += '<button class="ch-ing" type="button" data-ing="' + pi + '" aria-label="' + ING[pi].label + ' 넣기">' +
        '<span class="ch-ing-emo" aria-hidden="true">' + ING[pi].emoji + '</span>' +
        '<b>' + ING[pi].label + '</b>' +
        '<kbd class="ch-kbd">' + (pi + 1) + '</kbd></button>';
    }
    padHtml += '<button class="ch-btn ch-bin" id="chBin" type="button"><span aria-hidden="true">🗑️</span><b>비우기</b><kbd class="ch-kbd">C</kbd></button>';
    padHtml += '<button class="ch-btn ch-serve" id="chServe" type="button"><span aria-hidden="true">🛎️</span><b>서빙!</b><kbd class="ch-kbd">Space</kbd></button>';
    pad.innerHTML = padHtml;
    wrap.appendChild(pad);

    /* 시작 카드 */
    var startEl = document.createElement('div');
    startEl.className = 'ch-start';
    startEl.innerHTML =
      '<div class="ch-card">' +
      '<span class="ch-emoji" aria-hidden="true">🍔</span>' +
      '<h3>네온 야식 셰프</h3>' +
      '<p class="ch-sub">SPEED ORDER · NEON FEAST</p>' +
      '<div class="ch-rules">' +
      '<div><b>① 주문 확인</b><span>손님 말풍선의 재료 순서대로 쌓기</span></div>' +
      '<div><b>② 재료 6종</b><span>번 · 패티 · 치즈 · 상추 · 소스 · 사이드</span></div>' +
      '<div><b>③ 골든 굽기</b><span>패티가 노래지는 순간 🥩 한 번 더!</span></div>' +
      '<div><b>④ 서빙</b><span>🛎️ 서빙! 또는 손님 카드 탭</span></div>' +
      '</div>' +
      '<p class="ch-tip">⚡ 5연속 퍼펙트 → 8초 <b>NEON FEAST</b> 피버! 점수 ×2.5 · 자동 골든 · 인내심 정지. 매 3웨이브마다 3단 풀코스 VIP가 옵니다.</p>' +
      '<p class="ch-start-best" id="chStartBest">최고 기록 <b>0점</b></p>' +
      '<p class="ch-start-stat" id="chStartStat"></p>' +
      '<button class="ch-start-btn" id="chStartBtn" type="button">🛎️ 영업 시작</button>' +
      '<p class="ch-start-keys">PC: 1~6 재료 · Space/Enter 서빙 · Backspace/C 비우기 · P/Esc 일시정지</p>' +
      '</div>';
    wrap.appendChild(startEl);
    var startBestEl = startEl.querySelector('#chStartBest');
    var startStatEl = startEl.querySelector('#chStartStat');

    /* 일시정지 */
    var pauseVeil = document.createElement('div');
    pauseVeil.className = 'ch-pauseveil';
    pauseVeil.hidden = true;
    pauseVeil.innerHTML = '<div><b>⏸ 일시정지</b><span>화면을 탭하면 계속</span></div>';
    wrap.appendChild(pauseVeil);

    /* 결과 카드 */
    var overEl = document.createElement('div');
    overEl.className = 'gm-overlay';
    overEl.id = 'chOver';
    overEl.hidden = true;
    overEl.innerHTML =
      '<div class="gm-overlay-card">' +
      '<span class="gm-result-emoji" id="chOverEmo" aria-hidden="true">🍔</span>' +
      '<h3 class="gm-result-title" id="chOverTitle">영업 종료!</h3>' +
      '<p class="gm-result-sub" id="chOverSub"></p>' +
      '<div class="gm-result-grid">' +
      '<div class="gm-result-cell"><small>점수</small><b id="chOverScore">0</b></div>' +
      '<div class="gm-result-cell"><small>서빙</small><b id="chOverServed">0</b></div>' +
      '<div class="gm-result-cell"><small>퍼펙트</small><b id="chOverPerf">0</b></div>' +
      '</div>' +
      '<div class="gm-result-grid">' +
      '<div class="gm-result-cell"><small>최고 콤보</small><b id="chOverCombo">0</b></div>' +
      '<div class="gm-result-cell"><small>도달 웨이브</small><b id="chOverWave">1</b></div>' +
      '<div class="gm-result-cell"><small>획득 코인</small><b id="chOverCoin">0</b></div>' +
      '</div>' +
      '<p class="ch-reward" id="chOverReward"></p>' +
      '<div class="gm-result-btns">' +
      '<button class="gm-btn gm-btn-primary" id="chRetry" type="button">🔁 다시하기</button>' +
      '<button class="gm-btn" id="chHome" type="button">← 포털로</button>' +
      '</div>' +
      '</div>';
    wrap.appendChild(overEl);
    root.appendChild(wrap);

    var scoreEl = top.querySelector('#chScore');
    var waveEl = top.querySelector('#chWave');
    var comboPill = top.querySelector('#chComboPill');
    var feverPill = top.querySelector('#chFeverPill');
    var feverTEl = top.querySelector('#chFeverT');
    var comboEl = top.querySelector('#chCombo');
    var heartsEl = top.querySelector('#chHearts');
    var pauseBtn = top.querySelector('#chPauseBtn');
    var ingBtns = pad.querySelectorAll('.ch-ing');
    var binBtn = pad.querySelector('#chBin');
    var serveBtn = pad.querySelector('#chServe');

    /* ---------------- 크기 ---------------- */
    var CSSW = 0, CSSH = 0, SC = 1, OX = 0, OY = 0, DPR = 1;
    function layout() {
      var r = stage.getBoundingClientRect();
      CSSW = Math.max(1, Math.round(r.width));
      CSSH = Math.max(1, Math.round(r.height));
      DPR = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(CSSW * DPR));
      canvas.height = Math.max(1, Math.round(CSSH * DPR));
      SC = Math.min(CSSW / VW, CSSH / VH);
      OX = (CSSW - VW * SC) / 2;
      OY = (CSSH - VH * SC) / 2;
    }
    function v2c(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return { x: (clientX - r.left - OX) / SC, y: (clientY - r.top - OY) / SC };
    }

    /* ---------------- HUD ---------------- */
    function updateHud() {
      scoreEl.textContent = U.num(G.score);
      waveEl.textContent = String(G.wave);
      comboEl.textContent = G.combo > 1 ? ('x' + G.combo) : '0';
      comboPill.classList.toggle('is-on', G.combo > 1);
      var h = '';
      for (var i = 0; i < HEARTS; i++) h += i < G.hearts ? '❤' : '🤍';
      heartsEl.textContent = h;
      syncFever();
    }
    function syncFever() {
      var on = G.fever > 0;
      if (feverPill.hidden === on) feverPill.hidden = !on;
      if (on) feverTEl.textContent = G.fever.toFixed(1);
    }
    function popScore() {
      scoreEl.parentNode.style.transform = 'scale(1.14)';
      setTimeout(function () { if (scoreEl.parentNode) scoreEl.parentNode.style.transform = ''; }, 130);
    }

    /* ---------------- 진행 ---------------- */
    function waveFor(served) { return 1 + Math.floor(served / SERVE_PER_WAVE); }
    function menuFor(wave) {
      var maxTier = wave <= 1 ? 0 : (wave <= 3 ? 1 : (wave <= 5 ? 2 : 3));
      var out = [];
      for (var i = 0; i < RECIPES.length; i++) if (RECIPES[i].tier <= maxTier) out.push(RECIPES[i]);
      return out;
    }
    function recipeById(id) {
      for (var i = 0; i < RECIPES.length; i++) if (RECIPES[i].id === id) return RECIPES[i];
      return RECIPES[0];
    }

    function reset() {
      G.score = 0; G.combo = 0; G.chain = 0; G.served = 0; G.perfects = 0; G.burnts = 0;
      G.wrongs = 0; G.misses = 0; G.hearts = HEARTS; G.wave = 1; G.fever = 0;
      G.vipNext = false; G.spawnT = 1.0; G.stack.length = 0; G.customers.length = 0;
      G.over = false; G.newBest = false; G.coin = 0; G.maxCombo = 0; G.shift = 0;
      G.shakeT = 0; G.shakeMag = 0; G.flash = 0; G.bannerT = 0; G.zoom = 1;
      parts.length = 0; texts.length = 0; flights.length = 0; rings.length = 0;
      updateHud();
      syncPad();
    }

    function startRun() {
      SND.ui();
      reset();
      G.phase = 'play';
      G.paused = false;
      startEl.hidden = true;
      overEl.hidden = true;
      pauseVeil.hidden = true;
      pauseBtn.classList.remove('is-on');
      pauseBtn.textContent = '⏸';
      banner('영업 시작!', '손님 주문을 받아요', 'wave', 1.4);
      spawnCustomer(0, 1.6);
      G.spawnT = 2.6;
      try { api.addPlay(); } catch (e) { }
    }

    function endRun() {
      if (G.over) return;
      G.over = true;
      G.phase = 'over';
      SND.over();
      var bv = G.score;
      G.newBest = bv > store.best;
      if (G.newBest) store.best = bv;
      store.games += 1;
      store.served += G.served;
      store.perfects += G.perfects;
      store.bestCombo = Math.max(store.bestCombo, G.maxCombo);
      store.bestWave = Math.max(store.bestWave, G.wave);
      saveStore();
      try { api.setBest(bv); } catch (e) { }
      var coin = clamp(Math.round(bv / 100) + G.served, 1, 40);
      G.coin = coin;
      try { api.addCoins(coin, '네온 야식 셰프 점수'); } catch (e) { }
      overEl.querySelector('#chOverEmo').textContent = G.newBest ? '🏆' : (G.served >= 12 ? '🍔' : '🌙');
      overEl.querySelector('#chOverTitle').textContent = G.newBest ? '최고 기록 갱신!' : '영업 종료!';
      var sub = 'WAVE ' + G.wave + '까지 · ' + G.served + '접시 서빙';
      if (G.misses) sub += ' · 손님 ' + G.misses + '명 놓침';
      overEl.querySelector('#chOverSub').textContent = sub;
      overEl.querySelector('#chOverScore').textContent = U.num(bv);
      overEl.querySelector('#chOverServed').textContent = U.num(G.served);
      overEl.querySelector('#chOverPerf').textContent = U.num(G.perfects);
      overEl.querySelector('#chOverCombo').textContent = 'x' + U.num(G.maxCombo);
      overEl.querySelector('#chOverWave').textContent = String(G.wave);
      overEl.querySelector('#chOverCoin').textContent = '+' + U.num(coin);
      overEl.querySelector('#chOverReward').textContent = G.newBest ? 'NEW BEST · 최고 기록을 넘었어요!' : ('최고 기록 ' + U.num(store.best) + '점');
      overEl.hidden = false;
      updateHud();
      pauseBtn.classList.remove('is-on');
    }

    function refreshStartInfo() {
      var best = 0;
      try { best = api.getBest ? (api.getBest() || 0) : 0; } catch (e) { best = 0; }
      var b = Math.max(best, store.best);
      if (startBestEl) startBestEl.innerHTML = '최고 기록 <b>' + U.num(b) + '점</b>';
      if (startStatEl) {
        startStatEl.textContent = '통산 ' + U.num(store.games) + '판 · 서빙 ' + U.num(store.served) +
          ' · 퍼펙트 ' + U.num(store.perfects) + ' · 최고 콤보 x' + U.num(store.bestCombo);
      }
    }

    /* ---------------- 배너 ---------------- */
    function banner(txt, sub, kind, dur) {
      G.bannerTxt = txt; G.bannerSub = sub || ''; G.bannerKind = kind || 'wave';
      G.bannerDur = dur || 1.2; G.bannerT = G.bannerDur;
    }

    /* ---------------- 손님 ---------------- */
    function curRecipe(c) {
      var i = c.course;
      if (i >= c.queue.length) i = c.queue.length - 1;
      if (i < 0) i = 0;
      return c.queue[i] || c.recipe;
    }

    function freeSlot() {
      var used = [false, false, false];
      for (var i = 0; i < G.customers.length; i++) {
        if (G.customers[i].slot >= 0 && G.customers[i].slot < 3) used[G.customers[i].slot] = true;
      }
      for (var s = 0; s < 3; s++) if (!used[s]) return s;
      return -1;
    }

    function makeCustomer(slot, recipe, vip, course) {
      var idx = G.nextCid++;
      var pmax = clamp(16 - (G.wave - 1) * 0.62, 7.5, 16) + (recipe.seq.length - 4) * 1.5;
      var c = {
        id: idx, slot: slot, vip: !!vip, course: course || 0,
        queue: [recipe], recipe: recipe,
        patience: pmax, pmax: pmax,
        state: 'wait', exitT: 0, t0: G.t,
        neon: NEONS[idx % NEONS.length], face: FACES[idx % FACES.length],
        name: NAMES[idx % NAMES.length],
        bob: Math.random() * TAU, mood: 0, pop: 0, hitT: 0
      };
      if (vip) {
        var menu = menuFor(G.wave);
        var q = [];
        q.push(recipe);
        q.push(pick(menu));
        var dl = menu.filter(function (r) { return r.seq.length >= 5; });
        q.push(dl.length ? pick(dl) : pick(menu));
        c.queue = q;
        c.recipe = q[0];
        var extra = 0;
        q.forEach(function (r) { extra += r.seq.length; });
        c.pmax = 12 + extra * 1.1;
        c.patience = c.pmax;
        c.neon = '#ffd166';
        c.face = 'human';
        c.name = 'VIP 셰프';
      }
      c.x = CUS_X0 + slot * (CUS_W + CUS_GAP);
      c.pop = 0;
      return c;
    }

    function spawnCustomer(slot, patienceBonus) {
      var menu = menuFor(G.wave);
      var r = pick(menu);
      var vip = false;
      if (G.vipNext && G.wave % 3 === 0) { vip = true; G.vipNext = false; }
      var s = (typeof slot === 'number') ? slot : freeSlot();
      if (s < 0) return null;
      var c = makeCustomer(s, r, vip);
      if (vip) { c.patience = c.pmax + 2; }
      if (patienceBonus) c.patience = Math.min(c.pmax, c.patience + patienceBonus);
      G.customers.push(c);
      if (vip) {
        banner('👑 VIP 풀코스!', '3단 코스 · 시간 제한', 'vip', 1.6);
        SND.bell();
      } else {
        SND.ui();
      }
      return c;
    }

    function spawnGap() {
      return Math.max(1.55, 3.0 - (G.wave - 1) * 0.13);
    }

    function activeWaiting() {
      var out = [];
      for (var i = 0; i < G.customers.length; i++) if (G.customers[i].state === 'wait') out.push(G.customers[i]);
      return out;
    }

    function abandon(c) {
      c.state = 'sad';
      c.exitT = 0.75;
      G.hearts -= 1;
      G.misses += 1;
      G.combo = 0; G.chain = 0;
      SND.leave();
      G.shakeMag = 9; G.shakeT = 0.32;
      text(c.x + CUS_W / 2, CUS_Y + 60, '놓쳤다…', C.red, 15);
      for (var i = 0; i < 10; i++) {
        parts.push({
          x: c.x + CUS_W / 2 + rnd(-24, 24), y: CUS_Y + 150,
          vx: rnd(-40, 40), vy: rnd(-90, -30), g: 60, life: 0.8, t: 0,
          size: rnd(1.5, 3), col: C.red, kind: 'dot'
        });
      }
      updateHud();
      if (G.hearts <= 0) { G.hearts = 0; updateHud(); endRun(); }
    }

    /* ---------------- 스택 ---------------- */
    function flipCandidate() {
      var best = -1, bestScore = 1e9;
      for (var i = 0; i < G.stack.length; i++) {
        var it = G.stack[i];
        if (it.ing !== 1 || it.golden || it.burnt) continue;
        if (it.cook < GOLD_A || it.cook > GOLD_B) continue;
        var d = Math.abs(it.cook - (GOLD_A + GOLD_B) / 2);
        if (d < bestScore) { bestScore = d; best = i; }
      }
      return best;
    }

    function addIng(id) {
      if (G.phase !== 'play' || G.paused) return;
      if (id === 1) {
        var fi = flipCandidate();
        if (fi >= 0) { flipLayer(fi, true); return; }
      }
      if (G.stack.length >= 12) { nope(); return; }
      var it = { ing: id, golden: false, burnt: false, cook: 0, pop: 0, wob: 0, born: G.t };
      G.stack.push(it);
      SND.tap(id);
      if (id === 1) SND.sizzle();
      popAt(id);
      syncPad();
    }

    function flipLayer(idx, byPlayer) {
      var it = G.stack[idx];
      if (!it || it.golden || it.burnt) return;
      it.golden = true;
      it.cook = (GOLD_A + GOLD_B) / 2;
      it.pop = 1;
      SND.golden();
      var pos = layerXY(idx);
      var topL = layerXY(Math.max(0, G.stack.length - 1));
      text(122, topL.y + 2, '골든!', C.gold, 13);
      for (var i = 0; i < 8; i++) {
        parts.push({
          x: pos.x + rnd(-30, 30), y: pos.y - 4,
          vx: rnd(-50, 50), vy: rnd(-80, -20), g: 120, life: 0.55, t: 0,
          size: rnd(1.4, 2.8), col: C.gold, kind: 'spark'
        });
      }
      if (byPlayer) G.zoom = 1.012;
      syncPad();
    }

    function burntFx(it) {
      SND.burn();
      var idx = G.stack.indexOf(it);
      var pos = idx >= 0 ? layerXY(idx) : { x: 240, y: 560 };
      text(pos.x, pos.y - 12, '탄 냄새…', C.red, 12);
      for (var i = 0; i < 7; i++) {
        parts.push({
          x: pos.x + rnd(-24, 24), y: pos.y - 2,
          vx: rnd(-14, 14), vy: rnd(-46, -18), g: -8, life: 0.9, t: 0,
          size: rnd(2.5, 5), col: 'rgba(90,90,100,', kind: 'smoke'
        });
      }
      G.combo = 0; G.chain = 0; updateHud();
    }

    function clearStack(silent) {
      if (!G.stack.length) return;
      if (!silent) {
        SND.clear();
        var n = G.stack.length;
        for (var i = 0; i < n; i++) {
          var pos = layerXY(i);
          for (var k = 0; k < 3; k++) {
            parts.push({
              x: pos.x + rnd(-30, 30), y: pos.y,
              vx: rnd(-130, 130), vy: rnd(-150, -40), g: 420, life: 0.5, t: 0,
              size: rnd(1.5, 3), col: ING[G.stack[i].ing].col, kind: 'dot'
            });
          }
        }
        text(240, PLATE_Y - 90, '비움!', C.dim, 12);
      }
      G.stack.length = 0;
      syncPad();
    }

    function nope() {
      SND.wrong();
      G.shakeMag = 3; G.shakeT = 0.12;
    }

    /* ---------------- 서빙 ---------------- */
    function seqEq(a, seq) {
      if (!a || a.length !== seq.length) return false;
      for (var i = 0; i < seq.length; i++) if (a[i] !== seq[i]) return false;
      return true;
    }
    function stackSeq() { return G.stack.map(function (s) { return s.ing; }); }
    function isMatch(c) {
      if (!c || c.state !== 'wait' || !G.stack.length) return false;
      var seq = curRecipe(c).seq;
      if (G.stack.length !== seq.length) return false;
      for (var i = 0; i < seq.length; i++) if (G.stack[i].ing !== seq[i]) return false;
      return true;
    }

    function autoTarget() {
      var list = activeWaiting();
      if (!list.length) return null;
      var match = null;
      for (var i = 0; i < list.length; i++) if (isMatch(list[i])) { match = list[i]; break; }
      if (match) return match;
      var low = list[0];
      for (var j = 1; j < list.length; j++) {
        if (list[j].patience / list[j].pmax < low.patience / low.pmax) low = list[j];
      }
      return low;
    }

    function serve(targetIdx) {
      if (G.phase !== 'play' || G.paused) return;
      if (!G.stack.length) { nope(); return; }
      var c = null;
      if (typeof targetIdx === 'number') {
        for (var i = 0; i < G.customers.length; i++) {
          if (G.customers[i].slot === targetIdx && G.customers[i].state === 'wait') { c = G.customers[i]; break; }
        }
      }
      if (!c) c = autoTarget();
      if (!c) { nope(); return; }

      var seq = curRecipe(c).seq;
      var ok = seqEq(stackSeq(), seq);
      var burnt = false, patties = 0, golds = 0;
      for (var k = 0; k < G.stack.length; k++) {
        var it = G.stack[k];
        if (it.burnt) burnt = true;
        if (it.ing === 1) { patties++; if (it.golden) golds++; }
      }
      var allGold = patties > 0 && golds === patties;
      var base = 60 + seq.length * 22;
      var fever = G.fever > 0 ? FEVER_MULT : 1;
      var gain = 0, grade = 'wrong';

      SND.bell();
      flyDish(c);

      if (!ok) {
        grade = 'wrong';
        G.combo = 0; G.chain = 0; G.wrongs += 1;
        c.patience = Math.max(0.6, c.patience * 0.6);
        c.hitT = 0.45;
        SND.wrong();
        G.shakeMag = 8; G.shakeT = 0.26;
        text(c.x + CUS_W / 2, CUS_Y + 40, '주문이 달라요!', C.red, 13);
      } else if (burnt) {
        grade = 'burnt';
        G.combo = 0; G.chain = 0; G.burnts += 1;
        gain = Math.round(base * 0.3 * fever);
        G.score += gain;
        c.state = 'meh'; c.exitT = 0.55;
        text(c.x + CUS_W / 2, CUS_Y + 40, '탄 맛… +' + gain, '#ff8a6a', 12);
        G.served += 1;
      } else if (allGold) {
        grade = 'perfect';
        G.combo += 1; G.chain += 1; G.perfects += 1;
        G.maxCombo = Math.max(G.maxCombo, G.combo);
        var mult = 1 + Math.min(1.0, (G.combo - 1) * 0.08);
        gain = Math.round((base + 28 * golds) * mult * fever);
        G.score += gain;
        G.served += 1;
        c.state = 'happy'; c.exitT = 0.55;
        c.happyT = 0.55;
        SND.perfect(G.combo);
        G.flash = 0.28; G.flashCol = '#ffd9a0';
        G.shakeMag = 4; G.shakeT = 0.16;
        text(c.x + CUS_W / 2, CUS_Y + 34, 'PERFECT +' + gain, C.gold, 15);
        if (G.combo >= 2) text(c.x + CUS_W / 2, CUS_Y + 54, '콤보 x' + G.combo, C.pink, 11);
        for (var p = 0; p < 14; p++) {
          parts.push({
            x: c.x + CUS_W / 2 + rnd(-40, 40), y: CUS_Y + 150 + rnd(-40, 30),
            vx: rnd(-90, 90), vy: rnd(-150, -40), g: 190, life: 0.7, t: 0,
            size: rnd(1.5, 3.4), col: p % 2 ? C.gold : C.pink, kind: 'star'
          });
        }
        if (G.chain >= FEVER_CHAIN) startFever();
      } else {
        grade = 'good';
        G.combo = 0; G.chain = 0;
        gain = Math.round(base * 0.62 * fever);
        G.score += gain;
        G.served += 1;
        c.state = 'happy'; c.exitT = 0.5;
        c.happyT = 0.5;
        c.mood = 1;
        text(c.x + CUS_W / 2, CUS_Y + 38, 'GOOD +' + gain, C.mint, 13);
      }

      // VIP 코스 진행
      if (c.vip && ok) {
        c.course += 1;
        if (c.course >= c.queue.length) {
          var bonus = 240 * G.wave;
          G.score += bonus;
          text(c.x + CUS_W / 2, CUS_Y + 70, 'VIP 완료! +' + U.num(bonus), C.gold, 14);
          G.flash = 0.4; G.flashCol = '#ffe6a8';
          SND.fever();
        } else {
          c.recipe = curRecipe(c);
          c.patience = Math.min(c.pmax, c.patience + c.pmax * 0.5);
          c.state = 'wait';
          c.exitT = 0;
          text(c.x + CUS_W / 2, CUS_Y + 70, '코스 ' + (c.course + 1) + '/3', C.gold, 11);
        }
      } else if (c.vip) {
        c.patience = Math.max(0.8, c.patience * 0.8);
      }

      clearStack(true);
      G.stack.length = 0;
      G.flash = Math.max(G.flash, grade === 'perfect' ? 0.28 : 0.1);
      popScore();
      updateHud();
      checkWave();
      syncPad();
    }

    function flyDish(c) {
      var seq = stackSeq();
      flights.push({
        x0: 240, y0: PLATE_Y - 40, x1: c.x + CUS_W / 2, y1: CUS_Y + 140,
        t: 0, dur: 0.3, seq: seq.slice(0, 6), col: c.neon, vip: c.vip
      });
    }

    function checkWave() {
      var w = waveFor(G.served);
      if (w !== G.wave) {
        G.wave = w;
        updateHud();
        var unlocked = null;
        var menu = menuFor(w);
        for (var i = 0; i < menu.length; i++) if (menu[i].tier === (w <= 1 ? 0 : (w <= 3 ? 1 : (w <= 5 ? 2 : 3)))) unlocked = menu[i];
        var sub = unlocked ? ('신메뉴 ' + unlocked.icon + ' ' + unlocked.name) : '';
        banner('WAVE ' + w, sub, 'wave', 1.5);
        if (w % 3 === 0) {
          G.vipNext = true;
          G.spawnT = Math.min(G.spawnT, 0.5);
        }
        SND.bell();
      }
    }

    /* ---------------- 피버 ---------------- */
    function startFever() {
      G.fever = FEVER_TIME;
      G.chain = 0;
      G.flash = 0.55; G.flashCol = '#ff9de8';
      G.shakeMag = 11; G.shakeT = 0.4;
      banner('⚡ NEON FEAST', '점수 ×2.5 · 자동 골든 · 인내심 정지', 'fever', 2.0);
      SND.fever();
      for (var i = 0; i < 26; i++) {
        parts.push({
          x: rnd(40, VW - 40), y: rnd(200, PLATE_Y),
          vx: rnd(-120, 120), vy: rnd(-220, -60), g: 180, life: 1.0, t: 0,
          size: rnd(1.6, 3.8), col: pick([C.pink, C.gold, C.cyan, C.violet]), kind: 'star'
        });
      }
      updateHud();
    }
    function endFever() {
      G.fever = 0;
      banner('피버 종료', '', 'end', 1.0);
      updateHud();
    }

    /* ---------------- 이펙트 ---------------- */
    function popAt(id) {
      var pos = layerXY(G.stack.length - 1);
      for (var i = 0; i < 4; i++) {
        parts.push({
          x: pos.x + rnd(-26, 26), y: pos.y,
          vx: rnd(-60, 60), vy: rnd(-70, -10), g: 220, life: 0.35, t: 0,
          size: rnd(1.2, 2.4), col: ING[id].col, kind: 'dot'
        });
      }
    }
    function text(x, y, txt, col, size) {
      texts.push({ x: x, y: y, txt: txt, col: col || '#fff', size: size || 12, t: 0, dur: 0.95 });
    }

    function layerXY(idx) {
      var y = PLATE_Y - 4;
      var out = { x: 240, y: y, w: 152, h: 20 };
      for (var i = 0; i <= idx && i < G.stack.length; i++) {
        var it = G.stack[i];
        var w = ING[it.ing].w, h = ING[it.ing].h;
        if (it.ing === 5) { w = ING[5].w; h = ING[5].h; }
        out.x = 240; out.y = y - h / 2; out.w = w; out.h = h;
        y -= (h - 2);
      }
      return { x: out.x, y: out.y, w: out.w, h: out.h, baseY: y };
    }

    /* ---------------- 시뮬레이션 ---------------- */
    function stepSim(dt) {
      G.shift += dt;
      var i, c;

      for (i = G.customers.length - 1; i >= 0; i--) {
        c = G.customers[i];
        if (c.state === 'wait') {
          if (G.fever <= 0) c.patience -= dt;
          if (c.hitT > 0) c.hitT = Math.max(0, c.hitT - dt);
          if (c.patience <= 0) { c.patience = 0; abandon(c); continue; }
        } else {
          c.exitT -= dt;
          if (c.happyT > 0) c.happyT = Math.max(0, c.happyT - dt);
          if (c.exitT <= 0) G.customers.splice(i, 1);
        }
      }

      // 스폰
      G.spawnT -= dt;
      if (G.spawnT <= 0) {
        if (G.customers.length < MAX_CUS) {
          spawnCustomer();
          G.spawnT = spawnGap();
        } else {
          G.spawnT = 0.4;
        }
      }

      // 패티 굽기
      for (i = 0; i < G.stack.length; i++) {
        var it = G.stack[i];
        if (it.ing !== 1 || it.golden || it.burnt) continue;
        it.cook += dt / COOK_DUR;
        if (G.fever > 0 && it.cook >= 0.58) { it.golden = true; it.pop = 1; }
        else if (it.cook >= 1) { it.cook = 1; it.burnt = true; burntFx(it); }
      }

      if (G.fever > 0) {
        G.fever -= dt;
        if (G.fever <= 0) endFever();
        else syncFever();
      }

      // 애니메이션 보정
      for (i = G.stack.length - 1; i >= 0; i--) {
        var s = G.stack[i];
        if (s.pop > 0) s.pop = Math.max(0, s.pop - dt * 3.4);
      }
      for (i = 0; i < G.customers.length; i++) {
        var cu = G.customers[i];
        if (cu.pop < 1) cu.pop = Math.min(1, cu.pop + dt * 4.2);
      }
      G.flash = Math.max(0, G.flash - dt * 2.4);
      G.zoom = lerp(G.zoom, 1, Math.min(1, dt * 9));
      G.shakeT = Math.max(0, G.shakeT - dt);
      if (G.bannerT > 0) G.bannerT = Math.max(0, G.bannerT - dt);
      syncPad();
    }

    function stepFx(dt) {
      var i, p;
      for (i = parts.length - 1; i >= 0; i--) {
        p = parts[i];
        p.t += dt;
        if (p.t >= p.life) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += (p.g || 0) * dt;
      }
      for (i = texts.length - 1; i >= 0; i--) {
        texts[i].t += dt;
        if (texts[i].t >= texts[i].dur) texts.splice(i, 1);
      }
      for (i = flights.length - 1; i >= 0; i--) {
        flights[i].t += dt;
        if (flights[i].t >= flights[i].dur) flights.splice(i, 1);
      }
      for (i = rings.length - 1; i >= 0; i--) {
        rings[i].t += dt;
        if (rings[i].t >= rings[i].dur) rings.splice(i, 1);
      }
    }

    function step(dt) {
      G.t += dt;
      if (G.paused) return;
      stepFx(dt);
      if (G.phase === 'play') stepSim(dt);
    }

    /* ---------------- 패드 동기화 ---------------- */
    var padState = { flip: false, ready: false };
    function syncPad() {
      var fl = G.phase === 'play' && !G.paused && flipCandidate() >= 0;
      if (fl !== padState.flip) {
        padState.flip = fl;
        if (ingBtns[1]) ingBtns[1].classList.toggle('is-flip', fl);
      }
      var ready = G.phase === 'play' && G.stack.length > 0 && activeWaiting().some(isMatch);
      if (ready !== padState.ready) {
        padState.ready = ready;
        serveBtn.classList.toggle('is-ready', ready);
      }
    }

    /* ============================================================
       드로잉
       ============================================================ */
    function shakeOffset() {
      if (G.shakeT <= 0) return { x: 0, y: 0 };
      var k = G.shakeT / 0.4;
      var m = G.shakeMag * Math.min(1, k) * k;
      return { x: (Math.random() * 2 - 1) * m, y: (Math.random() * 2 - 1) * m };
    }

    /* ---------------- 재료 조각 ---------------- */
    function pieceH(id, w) {
      var base = ING[id].h, bw = ING[id].w;
      return base * (w / bw);
    }

    function drawPiece(g, id, cx, cy, w, opt) {
      opt = opt || {};
      var h = pieceH(id, w);
      var top = cy - h / 2, left = cx - w / 2;
      var golden = !!opt.golden, burnt = !!opt.burnt;
      if (id === 0) {
        // 번 (둥근 돔)
        var bg = g.createLinearGradient(0, top, 0, top + h);
        bg.addColorStop(0, burnt ? '#6a4a30' : '#f6d089');
        bg.addColorStop(0.55, burnt ? '#503524' : '#e0a75a');
        bg.addColorStop(1, burnt ? '#33200f' : '#b9741f');
        g.beginPath();
        g.moveTo(left, top + h * 0.78);
        g.quadraticCurveTo(left, top, cx - w * 0.2, top);
        g.quadraticCurveTo(cx, top - h * 0.16, cx + w * 0.2, top);
        g.quadraticCurveTo(left + w, top, left + w, top + h * 0.78);
        g.quadraticCurveTo(cx, top + h * 1.06, left, top + h * 0.78);
        g.closePath();
        g.fillStyle = bg;
        g.fill();
        g.strokeStyle = burnt ? 'rgba(120,80,50,.7)' : 'rgba(255,226,170,.6)';
        g.lineWidth = 1;
        g.stroke();
        g.strokeStyle = 'rgba(150,96,36,.45)';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(left + w * 0.04, top + h * 0.82);
        g.quadraticCurveTo(cx, top + h * 1.0, left + w * 0.96, top + h * 0.82);
        g.stroke();
        // 참깨
        g.fillStyle = 'rgba(255,246,220,.8)';
        for (var s = 0; s < 3; s++) {
          g.beginPath();
          g.ellipse(cx - w * 0.16 + s * w * 0.15, top + h * 0.34, w * 0.02, h * 0.08, -0.3, 0, TAU);
          g.fill();
        }
      } else if (id === 1) {
        // 패티 (굽기 상태)
        var pg = g.createLinearGradient(0, top, 0, top + h);
        if (burnt) {
          pg.addColorStop(0, '#3a241c'); pg.addColorStop(0.5, '#241410'); pg.addColorStop(1, '#100706');
        } else if (golden) {
          pg.addColorStop(0, '#d98b41'); pg.addColorStop(0.42, '#a95c22'); pg.addColorStop(1, '#6d3512');
        } else {
          pg.addColorStop(0, '#c0785e'); pg.addColorStop(0.5, '#8d4730'); pg.addColorStop(1, '#5c2a1c');
        }
        rr(g, left, top, w, h, h / 2);
        g.fillStyle = pg;
        g.fill();
        g.strokeStyle = burnt ? 'rgba(90,60,50,.8)' : 'rgba(255,190,120,.35)';
        g.lineWidth = 1;
        g.stroke();
        // 그을음 / 하이라이트
        g.strokeStyle = burnt ? 'rgba(0,0,0,.55)' : 'rgba(90,44,20,.5)';
        g.lineWidth = 1.4;
        for (var m = 0; m < 2; m++) {
          g.beginPath();
          g.moveTo(cx - w * 0.24 + m * w * 0.42, top + h * 0.32);
          g.lineTo(cx - w * 0.1 + m * w * 0.42, top + h * 0.68);
          g.stroke();
        }
        if (golden) {
          g.strokeStyle = 'rgba(255,232,150,.75)';
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(left + w * 0.1, top + h * 0.26);
          g.quadraticCurveTo(cx, top - h * 0.1, left + w * 0.9, top + h * 0.26);
          g.stroke();
        }
      } else if (id === 2) {
        // 치즈
        var cg = g.createLinearGradient(0, top, 0, top + h);
        cg.addColorStop(0, '#ffe082'); cg.addColorStop(1, '#f0a81e');
        rr(g, left, top, w, h * 0.92, h * 0.22);
        g.fillStyle = cg;
        g.fill();
        g.strokeStyle = 'rgba(255,236,160,.7)';
        g.lineWidth = 1;
        g.stroke();
        // 흘러내리는 치즈
        g.fillStyle = '#f5b324';
        for (var d = 0; d < 3; d++) {
          var dx = left + w * (0.22 + d * 0.28);
          g.beginPath();
          g.moveTo(dx - w * 0.05, top + h * 0.7);
          g.quadraticCurveTo(dx, top + h * 1.5, dx + w * 0.05, top + h * 0.7);
          g.closePath();
          g.fill();
        }
      } else if (id === 3) {
        // 양상추 (물결 잎)
        var lg = g.createLinearGradient(0, top, 0, top + h);
        lg.addColorStop(0, '#8ef0a4'); lg.addColorStop(1, '#3f9e5a');
        g.beginPath();
        var steps = 8;
        var stepW = w / steps;
        g.moveTo(left, top + h * 0.55);
        for (var q = 0; q < steps; q++) {
          var x0 = left + q * stepW;
          g.quadraticCurveTo(x0 + stepW * 0.5, top + h * (q % 2 ? 0.05 : 0.02), x0 + stepW, top + h * 0.55);
        }
        g.lineTo(left + w, top + h * 0.86);
        for (var q2 = steps - 1; q2 >= 0; q2--) {
          var x1 = left + q2 * stepW;
          g.quadraticCurveTo(x1 + stepW * 0.5, top + h * 1.15, x1, top + h * 0.86);
        }
        g.closePath();
        g.fillStyle = lg;
        g.fill();
        g.strokeStyle = 'rgba(150,255,180,.45)';
        g.lineWidth = 1;
        g.stroke();
      } else if (id === 4) {
        // 특제소스 (지그재그)
        g.strokeStyle = '#ff5a3c';
        g.lineWidth = Math.max(2, h * 0.7);
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(left, cy);
        for (var s4 = 1; s4 <= 6; s4++) {
          g.lineTo(left + (w / 6) * s4, cy + (s4 % 2 ? -h * 0.3 : h * 0.3));
        }
        g.stroke();
        g.strokeStyle = 'rgba(255,190,120,.55)';
        g.lineWidth = Math.max(0.8, h * 0.16);
        g.stroke();
        g.lineCap = 'butt';
      } else {
        // 사이드 (감튀 박스)
        var bw2 = w * 0.92, bh2 = h * 0.86;
        g.fillStyle = '#ffd166';
        for (var fr = 0; fr < 4; fr++) {
          g.save();
          g.translate(cx - bw2 * 0.3 + fr * bw2 * 0.2, top + bh2 * 0.16);
          g.rotate((fr - 1.5) * 0.12);
          g.fillRect(-bw2 * 0.055, -h * 0.3, bw2 * 0.11, h * 0.42);
          g.restore();
        }
        var sg = g.createLinearGradient(0, top + bh2 * 0.3, 0, top + bh2);
        sg.addColorStop(0, '#ff6a4d'); sg.addColorStop(1, '#c8301c');
        g.beginPath();
        g.moveTo(cx - bw2 / 2, top + bh2 * 0.34);
        g.lineTo(cx + bw2 / 2, top + bh2 * 0.34);
        g.lineTo(cx + bw2 * 0.4, top + bh2);
        g.lineTo(cx - bw2 * 0.4, top + bh2);
        g.closePath();
        g.fillStyle = sg;
        g.fill();
        g.strokeStyle = 'rgba(255,190,150,.5)';
        g.lineWidth = 1;
        g.stroke();
      }
    }

    /* ---------------- 벡터 아이콘 ---------------- */
    function drawIngIcon(g, id, cx, cy, s) {
      var col = ING[id].col;
      rr(g, cx - s / 2, cy - s / 2, s, s, s * 0.3);
      g.fillStyle = 'rgba(255,255,255,.06)';
      g.fill();
      g.strokeStyle = hexA(col, 0.5);
      g.lineWidth = 1;
      g.stroke();

      var u = s / 13;
      g.save();
      g.translate(cx, cy);
      if (id === 0) {
        g.fillStyle = '#f2c47e';
        g.beginPath();
        g.moveTo(-5 * u, 2.6 * u);
        g.quadraticCurveTo(-5 * u, -3.4 * u, 0, -3.6 * u);
        g.quadraticCurveTo(5 * u, -3.4 * u, 5 * u, 2.6 * u);
        g.quadraticCurveTo(0, 4.4 * u, -5 * u, 2.6 * u);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(255,246,220,.85)';
        g.fillRect(-2.4 * u, -2.2 * u, 1.1 * u, 0.8 * u);
        g.fillRect(1.2 * u, -1.8 * u, 1.1 * u, 0.8 * u);
      } else if (id === 1) {
        g.fillStyle = '#b46a3c';
        rr(g, -4.6 * u, -1.8 * u, 9.2 * u, 3.6 * u, 1.8 * u);
        g.fill();
        g.strokeStyle = 'rgba(70,34,16,.75)';
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(-2.6 * u, -1 * u); g.lineTo(-1.2 * u, 1 * u); g.stroke();
        g.beginPath(); g.moveTo(1.2 * u, -1 * u); g.lineTo(2.6 * u, 1 * u); g.stroke();
      } else if (id === 2) {
        g.fillStyle = '#ffc53d';
        g.beginPath();
        g.moveTo(-4.6 * u, 2.4 * u);
        g.lineTo(-4.6 * u, -2.2 * u);
        g.lineTo(4.6 * u, -2.2 * u);
        g.lineTo(4.6 * u, 2.4 * u);
        g.lineTo(2.2 * u, 1 * u);
        g.lineTo(0, 3.2 * u);
        g.lineTo(-2.2 * u, 1 * u);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(255,240,180,.9)';
        g.fillRect(-3.6 * u, -1.6 * u, 7.2 * u, 0.9 * u);
      } else if (id === 3) {
        g.fillStyle = '#5fd07a';
        for (var i = 0; i < 3; i++) {
          g.beginPath();
          g.arc(-3.2 * u + i * 3.2 * u, 0.6 * u, 2.2 * u, Math.PI * 1.05, Math.PI * 1.95);
          g.fill();
        }
        g.fillStyle = 'rgba(150,255,180,.6)';
        g.fillRect(-4.6 * u, 1.6 * u, 9.2 * u, 1);
      } else if (id === 4) {
        g.fillStyle = '#ff5a3c';
        g.beginPath();
        g.moveTo(0, -4.2 * u);
        g.quadraticCurveTo(3.8 * u, 0.4 * u, 3.2 * u, 2 * u);
        g.quadraticCurveTo(0, 4.4 * u, -3.2 * u, 2 * u);
        g.quadraticCurveTo(-3.8 * u, 0.4 * u, 0, -4.2 * u);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(255,200,150,.75)';
        g.beginPath(); g.arc(-1 * u, 0.4 * u, 1 * u, 0, TAU); g.fill();
      } else {
        g.fillStyle = '#ffd166';
        for (var f = 0; f < 3; f++) g.fillRect(-3.4 * u + f * 2.4 * u, -4.4 * u, 1.4 * u, 4 * u);
        g.fillStyle = '#ff6a4d';
        g.beginPath();
        g.moveTo(-4.2 * u, -1 * u);
        g.lineTo(4.2 * u, -1 * u);
        g.lineTo(3.2 * u, 4 * u);
        g.lineTo(-3.2 * u, 4 * u);
        g.closePath();
        g.fill();
      }
      g.restore();
    }

    function drawMiniDish(g, rec, cx, bottomY, w) {
      var seq = rec.seq;
      var y = bottomY;
      for (var i = 0; i < seq.length; i++) {
        var id = seq[i];
        var h = Math.max(2.2, pieceH(id, w));
        var pw = w * (ING[id].w / ING[0].w);
        g.save();
        g.translate(cx, y - h / 2);
        drawPiece(g, id, 0, 0, pw, {});
        g.restore();
        y -= (h - 1.1);
      }
    }

    /* ---------------- 하늘 · 어닝 ---------------- */
    function drawSky() {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#150a26');
      g.addColorStop(0.35, '#1b0a2c');
      g.addColorStop(0.7, '#0d0719');
      g.addColorStop(1, '#05030c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      // 별
      for (var i = 0; i < 26; i++) {
        var sx = ((i * 97) % 470) + 5;
        var sy = ((i * 53) % 220) + 6;
        var tw = 0.35 + 0.35 * Math.sin(G.t * 1.6 + i * 1.7);
        ctx.fillStyle = 'rgba(200,220,255,' + tw.toFixed(3) + ')';
        ctx.fillRect(sx, sy, 1.4, 1.4);
      }
      // 네온 문(moon)
      var mg = ctx.createRadialGradient(404, 26, 2, 404, 26, 42);
      mg.addColorStop(0, 'rgba(255,220,180,.28)');
      mg.addColorStop(1, 'rgba(255,160,220,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(356, -20, 96, 96);
      circle(ctx, 404, 26, 11);
      ctx.fillStyle = 'rgba(255,236,210,.92)';
      ctx.fill();

      // 창틀 네온 (좌우)
      ctx.fillStyle = 'rgba(62,231,255,.10)';
      ctx.fillRect(0, 0, 10, VH);
      ctx.fillStyle = 'rgba(255,86,209,.10)';
      ctx.fillRect(VW - 10, 0, 10, VH);
    }

    function drawAwning() {
      var H = 30, stripes = 12, sw = VW / stripes;
      for (var i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,86,209,.62)' : 'rgba(62,231,255,.5)';
        ctx.beginPath();
        ctx.moveTo(i * sw, 0);
        ctx.lineTo((i + 1) * sw, 0);
        ctx.lineTo((i + 1) * sw - 3, H - 4);
        ctx.quadraticCurveTo((i + 0.5) * sw, H + 4, i * sw + 3, H - 4);
        ctx.closePath();
        ctx.fill();
      }
      // 전구 줄
      ctx.strokeStyle = 'rgba(255,220,150,.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, H + 2);
      ctx.quadraticCurveTo(VW / 2, H + 10, VW, H + 2);
      ctx.stroke();
      for (var b = 0; b < 9; b++) {
        var bx = 26 + b * 54;
        var by = H + 4 + Math.sin((b / 8) * Math.PI) * 5;
        var on = 0.55 + 0.45 * Math.sin(G.t * 2 + b * 0.9);
        var rg = ctx.createRadialGradient(bx, by, 0, bx, by, 12);
        rg.addColorStop(0, 'rgba(255,230,160,' + (0.5 * on).toFixed(2) + ')');
        rg.addColorStop(1, 'rgba(255,200,120,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(bx - 12, by - 12, 24, 24);
        ctx.fillStyle = 'rgba(255,240,200,' + (0.85 * on).toFixed(2) + ')';
        circle(ctx, bx, by, 2);
        ctx.fill();
      }
    }

    /* ---------------- 손님 캐릭터 ---------------- */
    function drawChar(g, cx, cy, s, c) {
      var acc = c.neon;
      var bob = Math.sin(G.t * 2.1 + c.bob) * 1.4;
      var angry = c.state === 'sad' || c.state === 'meh' || c.hitT > 0;
      var happy = c.state === 'happy';
      g.save();
      g.translate(cx, cy + bob);

      // 몸통
      var bw = 30 * s, bh = 21 * s;
      rr(g, -bw / 2, 0, bw, bh, 8 * s);
      g.fillStyle = hexA(acc, angry ? 0.1 : 0.17);
      g.fill();
      g.strokeStyle = hexA(acc, 0.8);
      g.lineWidth = 1.4;
      g.stroke();
      // 팔
      g.strokeStyle = hexA(acc, 0.7);
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-bw / 2, bh * 0.35);
      g.lineTo(-bw / 2 - 4 * s, bh * 0.85);
      g.moveTo(bw / 2, bh * 0.35);
      g.lineTo(bw / 2 + 4 * s, bh * 0.85);
      g.stroke();

      // 머리
      var hr = 12 * s;
      circle(g, 0, -8 * s, hr);
      g.fillStyle = 'rgba(10,8,20,.94)';
      g.fill();
      g.strokeStyle = acc;
      g.lineWidth = 1.6;
      g.shadowColor = hexA(acc, 0.85);
      g.shadowBlur = 9;
      g.stroke();
      g.shadowBlur = 0;

      // 얼굴 장식
      if (c.face === 'cat') {
        g.fillStyle = hexA(acc, 0.9);
        g.beginPath(); g.moveTo(-9 * s, -17 * s); g.lineTo(-5 * s, -25 * s); g.lineTo(-1.5 * s, -16 * s); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(9 * s, -17 * s); g.lineTo(5 * s, -25 * s); g.lineTo(1.5 * s, -16 * s); g.closePath(); g.fill();
      } else if (c.face === 'robot') {
        g.strokeStyle = hexA(acc, 0.9);
        g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(0, -19 * s); g.lineTo(0, -25 * s); g.stroke();
        circle(g, 0, -26 * s, 1.9 * s);
        g.fillStyle = acc; g.fill();
      } else if (c.face === 'alien') {
        g.strokeStyle = hexA(acc, 0.9);
        g.lineWidth = 1.3;
        g.beginPath();
        g.moveTo(-5 * s, -18 * s); g.quadraticCurveTo(-9 * s, -25 * s, -6 * s, -27 * s);
        g.moveTo(5 * s, -18 * s); g.quadraticCurveTo(9 * s, -25 * s, 6 * s, -27 * s);
        g.stroke();
        g.fillStyle = acc;
        circle(g, -6 * s, -27 * s, 1.3 * s); g.fill();
        circle(g, 6 * s, -27 * s, 1.3 * s); g.fill();
      } else if (c.face === 'ghost') {
        g.strokeStyle = hexA(acc, 0.55);
        g.lineWidth = 1.6;
        g.beginPath();
        g.ellipse(0, -8 * s, hr + 2.5 * s, hr + 2.5 * s, 0, Math.PI * 1.05, Math.PI * 1.95);
        g.stroke();
      } else {
        g.fillStyle = hexA(acc, 0.55);
        g.beginPath();
        g.arc(0, -8.5 * s, hr * 0.98, Math.PI * 1.05, Math.PI * 1.95);
        g.fill();
      }

      // 눈
      var blink = Math.sin(G.t * 1.3 + c.bob * 4) > 0.985 ? 0.2 : 1;
      g.fillStyle = angry ? '#ff8fa6' : '#eaf9ff';
      g.save();
      g.translate(0, -9 * s);
      g.beginPath();
      g.ellipse(-4.2 * s, 0, 1.9 * s, 2.2 * s * blink, 0, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(4.2 * s, 0, 1.9 * s, 2.2 * s * blink, 0, 0, TAU);
      g.fill();
      g.restore();

      // 입
      g.strokeStyle = angry ? '#ff8fa6' : hexA(acc, 0.95);
      g.lineWidth = 1.4;
      g.beginPath();
      if (happy) {
        g.arc(0, -4 * s, 4 * s, 0.15 * Math.PI, 0.85 * Math.PI);
      } else if (angry) {
        g.arc(0, -1 * s, 3.6 * s, 1.15 * Math.PI, 1.85 * Math.PI);
      } else {
        g.arc(0, -5 * s, 3.2 * s, 0.2 * Math.PI, 0.8 * Math.PI);
      }
      g.stroke();
      g.restore();
    }

    /* ---------------- 손님 카드 ---------------- */
    function drawCustomer(g, c) {
      var x = c.x, y = CUS_Y, w = CUS_W, h = CUS_H;
      var acc = c.neon;
      var pr = clamp(c.patience / c.pmax, 0, 1);
      var urgent = pr < 0.32 && c.state === 'wait';
      var match = isMatch(c);
      var pop = easeBack(clamp(c.pop, 0, 1));
      var dy = (1 - pop) * -26 + (c.state === 'happy' ? -Math.sin(clamp(c.happyT / 0.55, 0, 1) * Math.PI) * 6 : 0);

      g.save();
      g.translate(0, dy);
      g.globalAlpha = clamp(c.pop * 1.4, 0, 1);

      rr(g, x, y, w, h, 16);
      var bg = g.createLinearGradient(x, y, x, y + h);
      if (c.state === 'happy') { bg.addColorStop(0, 'rgba(20,44,32,.96)'); bg.addColorStop(1, 'rgba(8,18,14,.97)'); }
      else if (c.state === 'sad' || c.state === 'meh') { bg.addColorStop(0, 'rgba(48,16,24,.96)'); bg.addColorStop(1, 'rgba(14,6,10,.97)'); }
      else { bg.addColorStop(0, 'rgba(24,16,42,.95)'); bg.addColorStop(1, 'rgba(8,6,18,.97)'); }
      g.fillStyle = bg;
      g.fill();

      var bc = match ? C.gold : (urgent ? C.red : acc);
      var alpha = match ? 0.95 : (urgent ? 0.5 + 0.35 * Math.sin(G.t * 9) : 0.42);
      g.strokeStyle = hexA(bc, alpha);
      g.lineWidth = match ? 2.2 : 1.3;
      if (match || urgent) { g.shadowColor = hexA(bc, 0.8); g.shadowBlur = 12; }
      g.stroke();
      g.shadowBlur = 0;

      // 말풍선
      var bx = x + 6, by = y + 6, bw = w - 12, bh = 60;
      rr(g, bx, by, bw, bh, 10);
      g.fillStyle = 'rgba(255,255,255,.055)';
      g.fill();
      g.strokeStyle = hexA(acc, 0.22);
      g.lineWidth = 1;
      g.stroke();
      g.beginPath();
      g.moveTo(x + w / 2 - 7, by + bh - 1);
      g.lineTo(x + w / 2, by + bh + 7);
      g.lineTo(x + w / 2 + 7, by + bh - 1);
      g.fillStyle = 'rgba(255,255,255,.055)';
      g.fill();

      // 메뉴 아이콘(미니 접시) + 이름
      drawMiniDish(g, curRecipe(c), bx + 16, by + 38, 26);
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '900 10.5px ' + FONT;
      g.fillStyle = c.vip ? C.gold : '#dbe8ff';
      g.fillText(c.vip ? ('VIP ' + (c.course + 1) + '/3') : c.name, bx + 32, by + 13);

      // 재료 순서 칩
      var seq = curRecipe(c).seq;
      for (var i = 0; i < seq.length; i++) {
        var col = i % 4, row = Math.floor(i / 4);
        var chx = bx + 33 + col * 19.5, chy = by + 21 + row * 19;
        drawIngIcon(g, seq[i], chx + 8, chy + 8, 15);
      }

      // 캐릭터
      drawChar(g, x + w / 2, y + 114, 1.06, c);

      // VIP 왕관
      if (c.vip) {
        g.save();
        g.translate(x + w / 2, y + 74);
        g.fillStyle = '#ffd166';
        g.beginPath();
        g.moveTo(-9, 4); g.lineTo(-9, -4); g.lineTo(-4.5, 0); g.lineTo(0, -6); g.lineTo(4.5, 0); g.lineTo(9, -4); g.lineTo(9, 4);
        g.closePath();
        g.fill();
        g.restore();
      }

      // 인내심 게이지
      var pby = y + h - 19;
      rr(g, x + 12, pby, w - 24, 8, 4);
      g.fillStyle = 'rgba(255,255,255,.09)';
      g.fill();
      if (pr > 0.001) {
        var pcol = pr > 0.6 ? C.mint : (pr > 0.3 ? C.gold : C.red);
        rr(g, x + 12, pby, Math.max(6, (w - 24) * pr), 8, 4);
        g.fillStyle = hexA(pcol, 0.92);
        g.fill();
      }
      g.font = '800 8.5px ' + FONT;
      g.textAlign = 'right';
      g.fillStyle = 'rgba(200,220,255,.5)';
      g.fillText(Math.ceil(c.patience) + 's', x + w - 12, pby - 6);

      // 매치 표시 — 지금 서빙 가능
      if (match) {
        var bl = 0.78 + 0.22 * Math.sin(G.t * 6);
        g.save();
        g.globalAlpha = clamp(c.pop, 0, 1) * bl;
        rr(g, x + w / 2 - 26, pby - 29, 52, 15, 7);
        g.fillStyle = '#ffd166';
        g.fill();
        g.font = '900 9.5px ' + FONT;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = '#3a1a02';
        g.fillText('서빙 가능', x + w / 2, pby - 21);
        g.restore();
      }

      // 기분 표시 — 하트
      if (c.state === 'happy') {
        var hk = 0.55 - clamp(c.happyT, 0, 0.55);
        drawHeart(g, x + w / 2 - 12, y + 92 - hk * 26, 5, C.pink, 0.9);
        drawHeart(g, x + w / 2 + 10, y + 86 - hk * 34, 4, '#ff9de8', 0.7);
      }

      g.restore();
    }

    /* ---------------- 주문 레일 ---------------- */
    function drawRail() {
      var y = RAIL_Y;
      ctx.fillStyle = 'rgba(62,231,255,.07)';
      ctx.fillRect(0, y, VW, 16);
      ctx.strokeStyle = 'rgba(62,231,255,.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y + 15);
      ctx.lineTo(VW, y + 15);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,86,209,.55)';
      ctx.fillRect(0, y + 6, VW, 1);
      ctx.font = '900 8px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(120,220,255,.6)';
      ctx.fillText('ORDER UP', 8, y + 13);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,150,220,.55)';
      ctx.fillText('NEON NIGHT TRUCK', VW - 8, y + 13);

    }

    function drawHeart(g, cx, cy, s, col, alpha) {
      g.save();
      g.globalAlpha = alpha == null ? 1 : alpha;
      g.translate(cx, cy);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, s * 0.85);
      g.bezierCurveTo(-s * 1.35, -s * 0.1, -s * 0.6, -s * 1.05, 0, -s * 0.4);
      g.bezierCurveTo(s * 0.6, -s * 1.05, s * 1.35, -s * 0.1, 0, s * 0.85);
      g.closePath();
      g.fill();
      g.restore();
    }

    /* ---------------- 메뉴 보드 ---------------- */
    function drawMenuBoard() {
      var bx = 34, by = 402, bw = VW - 68, bh = 144;
      ctx.save();
      // 프레임
      rr(ctx, bx, by, bw, bh, 12);
      ctx.fillStyle = 'rgba(10,6,20,.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,150,80,.16)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // 상단 헤더
      ctx.font = '900 10px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,190,120,.55)';
      ctx.fillText('NEON MENU', bx + 12, by + 13);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(120,220,255,.42)';
      ctx.fillText('24H OPEN', bx + bw - 12, by + 13);
      ctx.strokeStyle = 'rgba(255,150,80,.12)';
      ctx.beginPath();
      ctx.moveTo(bx + 10, by + 24);
      ctx.lineTo(bx + bw - 10, by + 24);
      ctx.stroke();

      var items = [REC_MAP.cheese, REC_MAP.hotdog, REC_MAP.taco, REC_MAP.ramen];
      var prices = ['3,000', '2,500', '3,500', '3,800'];
      var cw = (bw - 24) / 2, chh = 53;
      for (var i = 0; i < items.length; i++) {
        var col = i % 2, row = Math.floor(i / 2);
        var cx = bx + 12 + col * cw;
        var cy = by + 30 + row * chh;
        ctx.globalAlpha = 0.62;
        drawMiniDish(ctx, items[i], cx + 16, cy + 44, 30);
        ctx.globalAlpha = 0.85;
        ctx.font = '900 11px ' + FONT;
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(230,240,255,.78)';
        ctx.fillText(items[i].name, cx + 38, cy + 20);
        ctx.font = '800 10px ' + FONT;
        ctx.fillStyle = 'rgba(255,209,102,.62)';
        ctx.fillText(prices[i] + '원', cx + 38, cy + 36);
      }
      ctx.restore();
    }

    /* ---------------- 주방 · 그릴 · 스택 ---------------- */
    function drawKitchen() {
      // 벽
      var wg = ctx.createLinearGradient(0, RAIL_Y + 16, 0, PLATE_Y + 40);
      wg.addColorStop(0, 'rgba(24,12,38,.9)');
      wg.addColorStop(0.5, 'rgba(14,8,24,.95)');
      wg.addColorStop(1, 'rgba(8,5,14,1)');
      ctx.fillStyle = wg;
      ctx.fillRect(0, RAIL_Y + 16, VW, PLATE_Y + 40 - RAIL_Y);

      // 벽 타일 라인
      ctx.strokeStyle = 'rgba(120,160,255,.045)';
      ctx.lineWidth = 1;
      for (var gx = 0; gx < VW; gx += 40) {
        ctx.beginPath(); ctx.moveTo(gx, RAIL_Y + 16); ctx.lineTo(gx, PLATE_Y + 30); ctx.stroke();
      }
      for (var gy = RAIL_Y + 20; gy < PLATE_Y + 30; gy += 34) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(VW, gy); ctx.stroke();
      }

      // 벽면 네온 사인
      var pulse = 0.55 + 0.45 * Math.sin(G.t * 1.7);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 24px ' + FONT;
      ctx.globalAlpha = 0.10 + 0.05 * pulse;
      ctx.fillStyle = '#ff56d1';
      ctx.fillText('SPEED ORDER', VW / 2, 312);
      ctx.globalAlpha = 0.13;
      ctx.font = '900 9.5px ' + FONT;
      ctx.fillStyle = '#3ee7ff';
      ctx.fillText('2 4 H   ·   N E O N   N I G H T   K I T C H E N', VW / 2, 334);
      ctx.restore();

      drawMenuBoard();

      // 히트 램프 (왼쪽 매다는 조명)
      var lx = 56;
      var flick = 0.78 + 0.22 * Math.sin(G.t * 2.6);
      var lg = ctx.createLinearGradient(lx, 600, lx, PLATE_Y - 4);
      lg.addColorStop(0, 'rgba(255,190,110,' + (0.15 * flick).toFixed(3) + ')');
      lg.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(lx - 10, 602);
      ctx.lineTo(lx + 10, 602);
      ctx.lineTo(lx + 62, PLATE_Y - 8);
      ctx.lineTo(lx - 62, PLATE_Y - 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(200,220,255,.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx, 548);
      ctx.lineTo(lx, 592);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,220,160,' + (0.7 * flick).toFixed(2) + ')';
      ctx.beginPath();
      ctx.moveTo(lx - 13, 602);
      ctx.quadraticCurveTo(lx, 586, lx + 13, 602);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,245,200,' + (0.9 * flick).toFixed(2) + ')';
      circle(ctx, lx, 600, 2.6);
      ctx.fill();

      // 열기 글로우
      var hg = ctx.createRadialGradient(VW / 2, PLATE_Y - 30, 10, VW / 2, PLATE_Y - 30, 210);
      hg.addColorStop(0, 'rgba(255,150,80,.10)');
      hg.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, PLATE_Y - 240, VW, 260);

      // 김 (steam)
      for (var s = 0; s < 4; s++) {
        var ph = (G.t * 0.28 + s * 0.72) % 1.7;
        var alpha = 0.07 * (1 - ph / 1.7);
        if (alpha <= 0) continue;
        ctx.strokeStyle = 'rgba(220,235,255,' + alpha.toFixed(3) + ')';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        var bx = 190 + s * 34;
        ctx.moveTo(bx, PLATE_Y - 18 - ph * 34);
        ctx.quadraticCurveTo(bx + Math.sin(G.t * 0.9 + s) * 9, PLATE_Y - 42 - ph * 34, bx + Math.sin(G.t * 1.2 + s) * 7, PLATE_Y - 66 - ph * 34);
        ctx.stroke();
        ctx.lineCap = 'butt';
      }

      // 카운터 상판
      var cg = ctx.createLinearGradient(0, PLATE_Y - 6, 0, PLATE_Y + 30);
      cg.addColorStop(0, 'rgba(70,40,80,.55)');
      cg.addColorStop(1, 'rgba(16,10,24,.95)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, PLATE_Y - 2, VW, 32);
      ctx.strokeStyle = 'rgba(255,150,80,.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, PLATE_Y - 2);
      ctx.lineTo(VW, PLATE_Y - 2);
      ctx.stroke();

      // 그릴 불빛 (앞쪽)
      var fire = 0.4 + 0.3 * Math.sin(G.t * 5);
      var fg = ctx.createLinearGradient(0, PLATE_Y + 30, 0, PLATE_Y + 96);
      fg.addColorStop(0, 'rgba(255,140,60,' + (0.12 * fire).toFixed(3) + ')');
      fg.addColorStop(1, 'rgba(120,20,10,0)');
      ctx.fillStyle = fg;
      ctx.fillRect(0, PLATE_Y + 30, VW, 70);
      ctx.fillStyle = 'rgba(10,6,14,.96)';
      ctx.fillRect(0, PLATE_Y + 30, VW, VH - PLATE_Y - 30);
      ctx.strokeStyle = 'rgba(255,120,60,.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, PLATE_Y + 42);
      ctx.lineTo(VW, PLATE_Y + 42);
      ctx.stroke();

      // 하단 소품 — 벨 · 병 · OPEN 사인
      ctx.save();
      ctx.globalAlpha = 0.85;
      // 벨
      ctx.fillStyle = 'rgba(255,209,102,.85)';
      ctx.beginPath();
      ctx.arc(392, PLATE_Y + 62, 8, Math.PI, TAU);
      ctx.fill();
      ctx.fillRect(390, PLATE_Y + 61, 4, 5);
      ctx.fillStyle = 'rgba(255,230,160,.9)';
      ctx.fillRect(382, PLATE_Y + 66, 20, 2.5);
      // 병
      ctx.fillColor = '#ff5a3c';
      ctx.fillStyle = 'rgba(255,90,60,.8)';
      rr(ctx, 56, PLATE_Y + 48, 10, 22, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,209,102,.8)';
      rr(ctx, 70, PLATE_Y + 52, 10, 18, 3);
      ctx.fill();
      // OPEN 사인
      ctx.font = '900 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(90,255,200,' + (0.35 + 0.3 * Math.sin(G.t * 2.4)).toFixed(2) + ')';
      ctx.fillText('O P E N', VW / 2, PLATE_Y + 74);
      ctx.restore();

      // 그릴 스파크 (패티가 구워질 때)
      var cooking = 0;
      for (var i = 0; i < G.stack.length; i++) if (G.stack[i].ing === 1 && !G.stack[i].golden && !G.stack[i].burnt) cooking++;
      if (cooking) {
        for (var f = 0; f < 6; f++) {
          var ft = (G.t * 1.4 + f * 0.31) % 1;
          var fx = 170 + ((f * 47) % 140);
          ctx.fillStyle = 'rgba(255,' + (150 + Math.round(80 * ft)) + ',80,' + (0.55 * (1 - ft)).toFixed(2) + ')';
          circle(ctx, fx + Math.sin(ft * 9 + f) * 8, PLATE_Y + 4 - ft * 46, 1.6);
          ctx.fill();
        }
      }
    }

    function drawPlate() {
      // 접시
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(VW / 2, PLATE_Y + 6, 104, 14, 0, 0, TAU);
      ctx.fillStyle = 'rgba(30,40,70,.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,220,255,.4)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(VW / 2, PLATE_Y + 3, 92, 10, 0, 0, TAU);
      ctx.strokeStyle = 'rgba(255,150,80,.35)';
      ctx.stroke();
      ctx.restore();
    }

    function drawStack() {
      if (!G.stack.length) {
        // 빈 접시 안내
        ctx.save();
        ctx.globalAlpha = 0.3 + 0.12 * Math.sin(G.t * 2.4);
        ctx.font = '800 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#8fa6c8';
        ctx.fillText('재료를 탭해서 쌓아 올려요', VW / 2, PLATE_Y - 20);
        ctx.restore();
        return;
      }
      for (var i = 0; i < G.stack.length; i++) {
        var it = G.stack[i];
        var p = layerXY(i);
        var pop = it.pop;
        var lift = pop > 0 ? -easeOut(1 - pop) * 0 : 0;
        var yo = pop > 0 ? -Math.sin(pop * Math.PI) * 6 : 0;
        var squash = pop > 0 ? 1 + 0.14 * Math.sin(pop * Math.PI) : 1;
        ctx.save();
        ctx.translate(p.x, p.y + yo);
        ctx.scale(squash, 2 - squash);
        drawPiece(ctx, it.ing, 0, 0, p.w, { golden: it.golden, burnt: it.burnt });
        ctx.restore();
      }

      drawGrillPanel();
    }

    /* ---------------- 그릴 패널 ---------------- */
    function grillFocus() {
      var best = -1, bestV = 2;
      for (var i = 0; i < G.stack.length; i++) {
        var it = G.stack[i];
        if (it.ing !== 1) continue;
        if (it.golden || it.burnt) continue;
        if (it.cook < bestV) { bestV = it.cook; best = i; }
      }
      return best;
    }

    function drawGrillPanel() {
      var hasPatty = false, allGold = true, anyBurnt = false;
      for (var i = 0; i < G.stack.length; i++) {
        if (G.stack[i].ing !== 1) continue;
        hasPatty = true;
        if (!G.stack[i].golden) allGold = false;
        if (G.stack[i].burnt) anyBurnt = true;
      }
      if (!hasPatty) return;

      var px = 318, py = 548, pw = 108, ph = 96;
      ctx.save();
      rr(ctx, px, py, pw, ph, 10);
      ctx.fillStyle = 'rgba(8,6,16,.82)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,150,80,.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '900 9px ' + FONT;
      ctx.fillStyle = 'rgba(255,190,120,.8)';
      ctx.fillText('GRILL', px + 9, py + 14);
      drawPiece(ctx, 1, px + pw - 26, py + 14, 30, {});

      var fi = grillFocus();
      var gx = px + 9, gy = py + 30, gw = pw - 18, gh = 12;
      rr(ctx, gx, gy, gw, gh, 6);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      ctx.fill();
      rr(ctx, gx + gw * GOLD_A, gy, gw * (GOLD_B - GOLD_A), gh, 4);
      ctx.fillStyle = hexA(C.gold, 0.55);
      ctx.fill();

      var cook = fi >= 0 ? G.stack[fi].cook : 1;
      if (fi >= 0) {
        var cw = gw * clamp(cook, 0, 1);
        rr(ctx, gx, gy, Math.max(3, cw), gh, 6);
        ctx.fillStyle = cook > GOLD_B ? '#ff6a4d' : '#ffe0a0';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(gx + cw - 1.5, gy - 2, 3, gh + 4);
      }
      rr(ctx, gx, gy, gw, gh, 6);
      ctx.strokeStyle = hexA(C.gold, 0.5);
      ctx.lineWidth = 1;
      ctx.stroke();

      var msg = '', col = C.dim;
      if (anyBurnt && fi < 0) { msg = 'BURNT! 탄 냄새'; col = '#ff8a6a'; }
      else if (allGold) { msg = 'ALL GOLDEN'; col = C.gold; }
      else if (fi >= 0) {
        if (cook < GOLD_A) { msg = '익는 중…'; col = '#ffd9a0'; }
        else if (cook <= GOLD_B) { msg = '지금 뒤집기!'; col = C.gold; }
        else { msg = '곧 타요!'; col = '#ff8a6a'; }
      }
      ctx.font = '900 9.5px ' + FONT;
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.fillText(msg, px + pw / 2, py + 60);
      ctx.font = '800 8.5px ' + FONT;
      ctx.fillStyle = 'rgba(160,190,220,.65)';
      ctx.fillText('패티 버튼으로 뒤집기', px + pw / 2, py + 78);
      ctx.restore();
    }

    /* ---------------- 이펙트 ---------------- */
    function drawEffects() {
      var i, p;
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        var k = 1 - p.t / p.life;
        if (p.kind === 'star') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.t * 6);
          ctx.globalAlpha = Math.max(0, k);
          ctx.fillStyle = p.col;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
        } else if (p.kind === 'smoke') {
          ctx.globalAlpha = 0.28 * k;
          ctx.fillStyle = 'rgba(120,120,140,' + (0.5 * k).toFixed(2) + ')';
          circle(ctx, p.x, p.y, p.size * (1.6 - k));
          ctx.fill();
        } else if (p.kind === 'spark') {
          ctx.globalAlpha = Math.max(0, k);
          ctx.strokeStyle = p.col;
          ctx.lineWidth = Math.max(0.7, p.size * 0.9);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
        } else {
          ctx.globalAlpha = Math.max(0, k);
          ctx.fillStyle = p.col;
          circle(ctx, p.x, p.y, Math.max(0.4, p.size * (0.4 + k * 0.7)));
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // 서빙 궤적
      for (i = 0; i < flights.length; i++) {
        var f = flights[i];
        var t = clamp(f.t / f.dur, 0, 1);
        var e = easeOut(t);
        var x = lerp(f.x0, f.x1, e);
        var y = lerp(f.y0, f.y1, e) - Math.sin(t * Math.PI) * 54;
        // 잔상
        for (var j = 1; j <= 4; j++) {
          var tt = clamp(t - j * 0.055, 0, 1);
          var ex = lerp(f.x0, f.x1, easeOut(tt));
          var ey = lerp(f.y0, f.y1, easeOut(tt)) - Math.sin(tt * Math.PI) * 54;
          ctx.globalAlpha = (0.22 - j * 0.045) * (1 - t * 0.4);
          ctx.strokeStyle = f.col;
          ctx.lineWidth = 5 - j;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.translate(x, y);
        ctx.shadowColor = hexA(f.col, 0.9);
        ctx.shadowBlur = 12;
        ctx.fillStyle = 'rgba(255,245,220,.92)';
        rr(ctx, -16, -5, 32, 10, 5);
        ctx.fill();
        ctx.restore();
        ctx.lineCap = 'butt';
      }

      // 텍스트
      for (i = 0; i < texts.length; i++) {
        var tx = texts[i];
        var tk = clamp(tx.t / tx.dur, 0, 1);
        var sc = tk < 0.18 ? easeBack(tk / 0.18) : 1;
        ctx.save();
        ctx.globalAlpha = tk > 0.7 ? (1 - (tk - 0.7) / 0.3) : 1;
        ctx.translate(tx.x, tx.y - tk * 26);
        ctx.scale(sc, sc);
        ctx.font = '900 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(4,3,10,.8)';
        ctx.strokeText(tx.txt, 0, 0);
        ctx.fillStyle = tx.col;
        ctx.fillText(tx.txt, 0, 0);
        ctx.restore();
      }

      // 링
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var rk = r.t / r.dur;
        ctx.globalAlpha = 1 - rk;
        ctx.strokeStyle = r.col;
        ctx.lineWidth = 3 * (1 - rk);
        circle(ctx, r.x, r.y, r.r0 + (r.r1 - r.r0) * rk);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- 피버 · 배너 ---------------- */
    function drawFever() {
      if (G.fever <= 0) return;
      var k = clamp(G.fever / FEVER_TIME, 0, 1);
      var pulse = 0.55 + 0.45 * Math.sin(G.t * 9);
      // 화면 테두리 네온
      var eg = ctx.createLinearGradient(0, 0, 0, VH);
      eg.addColorStop(0, 'rgba(255,86,209,.30)');
      eg.addColorStop(0.5, 'rgba(155,107,255,.10)');
      eg.addColorStop(1, 'rgba(255,86,209,.30)');
      ctx.fillStyle = eg;
      ctx.fillRect(0, 0, 8, VH);
      ctx.fillRect(VW - 8, 0, 8, VH);
      ctx.globalAlpha = 0.5 + 0.3 * pulse;
      ctx.strokeStyle = '#ff9de8';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, VW - 4, VH - 4);
      ctx.globalAlpha = 1;

      // 게이지
      var gy = 266, gw = 400, gx = (VW - gw) / 2;
      rr(ctx, gx, gy, gw, 13, 6.5);
      ctx.fillStyle = 'rgba(10,6,20,.7)';
      ctx.fill();
      rr(ctx, gx, gy, gw * k, 13, 6.5);
      var fg = ctx.createLinearGradient(gx, 0, gx + gw, 0);
      fg.addColorStop(0, '#ff56d1');
      fg.addColorStop(0.5, '#ffd166');
      fg.addColorStop(1, '#3ee7ff');
      ctx.fillStyle = fg;
      ctx.fill();
      // 남은 시간은 상단 ⚡ 칩으로 표시
    }

    function drawBanner() {
      if (G.bannerT <= 0) return;
      var t = 1 - G.bannerT / G.bannerDur;
      var k = G.bannerT / G.bannerDur;
      var sc = t < 0.2 ? easeBack(t / 0.2) : 1;
      var alpha = k < 0.25 ? k / 0.25 : 1;
      var col = G.bannerKind === 'fever' ? '#ff9de8' : (G.bannerKind === 'vip' ? '#ffd166' : '#9df0ff');
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(VW / 2, 322);
      ctx.scale(sc, sc);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 30px ' + FONT;
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(4,3,10,.85)';
      ctx.strokeText(G.bannerTxt, 0, 0);
      ctx.fillStyle = col;
      ctx.fillText(G.bannerTxt, 0, 0);
      if (G.bannerSub) {
        ctx.font = '800 10.5px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeText(G.bannerSub, 0, 26);
        ctx.fillStyle = 'rgba(235,245,255,.92)';
        ctx.fillText(G.bannerSub, 0, 26);
      }
      ctx.restore();
    }

    function drawVignette() {
      var vg = ctx.createRadialGradient(VW / 2, VH * 0.5, VH * 0.28, VW / 2, VH * 0.5, VH * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);
    }

    function draw() {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, CSSW, CSSH);
      // 레터박스 배경
      var bg = ctx.createLinearGradient(0, 0, 0, CSSH);
      bg.addColorStop(0, '#0b0618');
      bg.addColorStop(1, '#030209');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, CSSW, CSSH);

      ctx.save();
      ctx.translate(OX, OY);
      ctx.scale(SC, SC);
      var sh = shakeOffset();
      ctx.translate(sh.x, sh.y);
      if (G.zoom !== 1) {
        ctx.translate(VW / 2, VH * 0.72);
        ctx.scale(G.zoom, G.zoom);
        ctx.translate(-VW / 2, -VH * 0.72);
      }

      drawSky();
      for (var i = 0; i < G.customers.length; i++) drawCustomer(ctx, G.customers[i]);
      drawRail();
      drawKitchen();
      drawPlate();
      drawStack();
      drawEffects();
      drawFever();
      drawBanner();
      drawVignette();

      if (G.flash > 0) {
        ctx.fillStyle = hexA(G.flashCol, Math.min(0.55, G.flash * 0.7));
        ctx.fillRect(-40, -40, VW + 80, VH + 80);
      }
      drawAwning();
      ctx.restore();
    }

    /* ============================================================
       입력
       ============================================================ */
    function keyBlocked(e) {
      var t = e.target;
      if (!t || !t.tagName) return false;
      var tag = t.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
    }

    function onKeyDown(e) {
      if (keyBlocked(e)) return;
      var k = e.key;
      if (k === 'p' || k === 'P' || k === 'Escape') {
        e.preventDefault();
        if (G.phase === 'play') togglePause();
        return;
      }
      if (G.phase === 'start' && (k === 'Enter' || k === ' ' || k === 'Spacebar')) {
        e.preventDefault();
        startRun();
        return;
      }
      if (G.phase === 'over' && (k === 'Enter' || k === ' ' || k === 'Spacebar')) {
        e.preventDefault();
        startRun();
        return;
      }
      if (G.phase !== 'play' || G.paused) return;
      if (k >= '1' && k <= '6') {
        e.preventDefault();
        addIng(parseInt(k, 10) - 1);
        return;
      }
      if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        e.preventDefault();
        serve();
        return;
      }
      if (k === 'Backspace' || k === 'c' || k === 'C' || k === 'Delete') {
        e.preventDefault();
        clearStack(false);
        return;
      }
    }
    window.addEventListener('keydown', onKeyDown);

    /* ---------------- 터치 제스처 ---------------- */
    var ges = { id: null, x0: 0, y0: 0, x1: 0, y1: 0, moved: false, t0: 0 };
    function onDown(e) {
      if (G.phase !== 'play' || G.paused) return;
      e.preventDefault();
      var v = v2c(e.clientX, e.clientY);
      ges.id = e.pointerId;
      ges.x0 = v.x; ges.y0 = v.y; ges.x1 = v.x; ges.y1 = v.y;
      ges.moved = false; ges.t0 = Date.now();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function onMove(e) {
      if (ges.id === null || e.pointerId !== ges.id) return;
      var v = v2c(e.clientX, e.clientY);
      ges.x1 = v.x; ges.y1 = v.y;
      if (Math.abs(v.x - ges.x0) > 24 || Math.abs(v.y - ges.y0) > 24) ges.moved = true;
    }
    function onUp(e) {
      if (ges.id === null) return;
      if (e.pointerId !== undefined && e.pointerId !== ges.id) return;
      ges.id = null;
      if (G.phase !== 'play' || G.paused) return;
      var dx = ges.x1 - ges.x0, dy = ges.y1 - ges.y0;
      var dtm = Date.now() - ges.t0;
      if (ges.moved && dy > 44 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        clearStack(false);
        return;
      }
      if (ges.moved) return;
      if (dtm > 600) return;
      // 손님 카드 탭 → 서빙
      for (var i = 0; i < G.customers.length; i++) {
        var c = G.customers[i];
        if (c.state !== 'wait') continue;
        if (ges.x0 >= c.x && ges.x0 <= c.x + CUS_W && ges.y0 >= CUS_Y && ges.y0 <= CUS_Y + CUS_H) {
          serve(c.slot);
          return;
        }
      }
      // 굽기 게이지 / 스택 탭 → 골든 뒤집기
      if (ges.y0 > 320) {
        var fi = flipCandidate();
        if (fi >= 0) flipLayer(fi, true);
        else if (ges.y0 > PLATE_Y - 130 && ges.y0 < PLATE_Y - 30) nope();
      }
    }
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', function () { ges.id = null; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    /* ---------------- 버튼 ---------------- */
    var ingHandlers = [];
    Array.prototype.forEach.call(ingBtns, function (b, idx) {
      var fn = function (e) {
        e.preventDefault();
        if (G.phase === 'start') { startRun(); return; }
        addIng(idx);
      };
      b.addEventListener('pointerdown', fn);
      ingHandlers.push({ el: b, fn: fn });
    });
    var binFn = function (e) { e.preventDefault(); if (G.phase === 'play') clearStack(false); };
    var serveFn = function (e) { e.preventDefault(); if (G.phase === 'play') serve(); };
    binBtn.addEventListener('pointerdown', binFn);
    serveBtn.addEventListener('pointerdown', serveFn);

    function togglePause() {
      if (G.phase !== 'play') return;
      G.paused = !G.paused;
      pauseVeil.hidden = !G.paused;
      pauseBtn.classList.toggle('is-on', G.paused);
      pauseBtn.textContent = G.paused ? '▶' : '⏸';
      if (G.paused) pauseVeil.querySelector('b').textContent = '⏸ 일시정지';
    }
    function onPauseBtn(e) { e.preventDefault(); e.stopPropagation(); togglePause(); }
    function onVeil(e) { e.preventDefault(); togglePause(); }
    pauseBtn.addEventListener('click', onPauseBtn);
    pauseVeil.addEventListener('click', onVeil);

    var startBtn = startEl.querySelector('#chStartBtn');
    var onStart = function (e) { e.preventDefault(); startRun(); };
    if (startBtn) startBtn.addEventListener('click', onStart);

    var retryBtn = overEl.querySelector('#chRetry');
    var homeBtn = overEl.querySelector('#chHome');
    var onRetry = function (e) { e.preventDefault(); startRun(); };
    var onHome = function (e) {
      e.preventDefault();
      try { if (api.back) api.back(); else location.hash = '#/'; } catch (err) { }
    };
    if (retryBtn) retryBtn.addEventListener('click', onRetry);
    if (homeBtn) homeBtn.addEventListener('click', onHome);

    /* ---------------- 리사이즈 ---------------- */
    var ro = null;
    try {
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function () { layout(); });
        ro.observe(stage);
      }
    } catch (e) { ro = null; }
    var onResize = function () { layout(); };
    var onBlur = function () { };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.addEventListener('blur', onBlur);

    layout();
    reset();
    refreshStartInfo();
    draw();

    /* ---------------- 루프 ---------------- */
    var raf = 0, lastT = 0, destroyed = false;
    function loop(ts) {
      if (destroyed) return;
      raf = requestAnimationFrame(loop);
      var now = typeof ts === 'number' ? ts : (performance.now ? performance.now() : Date.now());
      var rdt = lastT ? (now - lastT) / 1000 : 0.016;
      lastT = now;
      if (!isFinite(rdt) || rdt < 0) rdt = 0;
      if (rdt > 0.06) rdt = 0.06;
      if (G.frozen) { draw(); return; }
      step(rdt);
      draw();
    }
    raf = requestAnimationFrame(loop);

    /* ---------------- 정리 ---------------- */
    return {
      destroy: function () {
        destroyed = true;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        if (ro) { try { ro.disconnect(); } catch (e) { } }
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('orientationchange', onResize);
        window.removeEventListener('blur', onBlur);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('contextmenu', function () { });
        for (var i = 0; i < ingHandlers.length; i++) ingHandlers[i].el.removeEventListener('pointerdown', ingHandlers[i].fn);
        binBtn.removeEventListener('pointerdown', binFn);
        serveBtn.removeEventListener('pointerdown', serveFn);
        pauseBtn.removeEventListener('click', onPauseBtn);
        pauseVeil.removeEventListener('click', onVeil);
        if (startBtn) startBtn.removeEventListener('click', onStart);
        if (retryBtn) retryBtn.removeEventListener('click', onRetry);
        if (homeBtn) homeBtn.removeEventListener('click', onHome);
        parts.length = 0; texts.length = 0; flights.length = 0; rings.length = 0;
        G.stack.length = 0; G.customers.length = 0;
        SND.close();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function (on) {
        if (on && G.phase === 'play' && !G.paused) { G.paused = true; pauseVeil.hidden = false; pauseBtn.classList.add('is-on'); pauseBtn.textContent = '▶'; }
        else if (!on && G.paused) { G.paused = false; pauseVeil.hidden = true; pauseBtn.classList.remove('is-on'); pauseBtn.textContent = '⏸'; }
        lastT = 0;
      },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          var cs = [];
          for (var i = 0; i < G.customers.length; i++) {
            var c = G.customers[i];
            cs.push({
              id: c.id, slot: c.slot, state: c.state, vip: c.vip, course: c.course,
              recipe: curRecipe(c).id, seq: curRecipe(c).seq.slice(),
              patience: Math.round(c.patience * 100) / 100, pmax: Math.round(c.pmax * 100) / 100
            });
          }
          return {
            phase: G.phase, paused: G.paused, score: G.score, combo: G.combo, chain: G.chain,
            served: G.served, perfects: G.perfects, burnts: G.burnts, wrongs: G.wrongs, misses: G.misses,
            hearts: G.hearts, wave: G.wave, fever: Math.round(G.fever * 100) / 100, vipNext: G.vipNext,
            stack: G.stack.map(function (s) { return { ing: s.ing, golden: s.golden, burnt: s.burnt, cook: Math.round(s.cook * 100) / 100 }; }),
            customers: cs, over: G.over, best: store.best, coin: G.coin,
            flipReady: flipCandidate() >= 0,
            bannerT: Math.round(G.bannerT * 100) / 100, bannerTxt: G.bannerTxt, bannerDur: G.bannerDur,
            startOpen: !startEl.hidden, overVisible: !overEl.hidden, pauseVisible: !pauseVeil.hidden,
            geom: { w: CSSW, h: CSSH, scale: Math.round(SC * 1000) / 1000, ox: Math.round(OX), oy: Math.round(OY) },
            pads: Array.prototype.map.call(pad.querySelectorAll('button'), function (b) {
              var r = b.getBoundingClientRect();
              return { id: b.dataset.ing != null ? ('ing' + b.dataset.ing) : b.id, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
            })
          };
        },
        start: function () { startRun(); },
        addIng: function (i) { addIng(i | 0); },
        flip: function () { var i = flipCandidate(); if (i >= 0) { flipLayer(i, true); return true; } return false; },
        serve: function (slot) { serve(typeof slot === 'number' ? slot : undefined); },
        clear: function () { clearStack(false); },
        setPatience: function (slot, v) {
          for (var i = 0; i < G.customers.length; i++) if (G.customers[i].slot === slot) G.customers[i].patience = v;
        },
        spawn: function (slot, recipeId, vip) {
          var r = recipeId ? recipeById(recipeId) : pick(menuFor(G.wave));
          if (typeof slot !== 'number') slot = freeSlot();
          if (slot < 0) return null;
          var c = makeCustomer(slot, r, !!vip);
          G.customers.push(c);
          return c.slot;
        },
        clearCustomers: function () { G.customers.length = 0; },
        setWave: function (n) { G.wave = Math.max(1, n | 0); G.vipNext = G.wave % 3 === 0; updateHud(); },
        setServed: function (n) { G.served = Math.max(0, n | 0); G.wave = waveFor(G.served); updateHud(); },
        fever: function () { startFever(); },
        setFever: function (v) { G.fever = Math.max(0, v); updateHud(); },
        forceOver: function () { G.hearts = 0; updateHud(); endRun(); },
        setScore: function (v) { G.score = Math.max(0, v | 0); updateHud(); },
        freeze: function (v) { G.frozen = !!v; lastT = 0; },
        tick: function (sec) {
          var n = Math.max(1, Math.round((sec || 1) * 60));
          for (var i = 0; i < n; i++) {
            if (destroyed) break;
            step(1 / 60);
          }
        },
        tapCustomer: function (slot) { serve(slot); },
        padBoxes: function () {
          return Array.prototype.map.call(pad.querySelectorAll('button'), function (b) {
            var r = b.getBoundingClientRect();
            return { id: b.dataset.ing != null ? ('ing' + b.dataset.ing) : b.id, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) };
          });
        },
        stageBox: function () { var r = stage.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; },
        canvasBox: function () { var r = canvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; },
        customerBoxes: function () {
          var out = [];
          var r = canvas.getBoundingClientRect();
          for (var i = 0; i < G.customers.length; i++) {
            var c = G.customers[i];
            out.push({
              slot: c.slot,
              x: Math.round(r.left + OX + c.x * SC), y: Math.round(r.top + OY + CUS_Y * SC),
              w: Math.round(CUS_W * SC), h: Math.round(CUS_H * SC)
            });
          }
          return out;
        },
        v2c: v2c
      }
    };
  }

  GL.register({
    id: 'chef',
    title: '네온 야식 셰프: 스피드 오더',
    icon: '🍔',
    genre: 'action',
    badge: '스피드·쿠킹',
    accent: '#ff9d5c',
    desc: '야간 네온 푸드트럭에서 3명 손님의 야식 주문을 재료 6종으로 빠르게 쌓아 서빙하는 스피드 쿠킹 액션. 패티 골든 굽기 타이밍, 5연속 퍼펙트 → ⚡ NEON FEAST 피버(×2.5), 매 3웨이브 3단 풀코스 VIP.',
    keywords: '요리 셰프 쿠킹 햄버거 버거 패스트푸드 야식 주문 서빙 타이밍 chef cooking burger order serve speed 네온 미니게임',
    isNew: false,
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
