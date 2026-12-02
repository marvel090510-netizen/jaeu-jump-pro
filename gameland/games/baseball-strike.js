/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON STRIKE — HOME RUN DERBY  (id: baseball-strike)
 * ----------------------------------------------------------------------------
 *  v5.1 신작 1호 (81번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 투수가 직구 · 커브 · 슬라이더 · 포크볼 4구종을 구속·코스에 변화를 주며 던진다.
 *    · 공이 홈플레이트에 닿는 순간(타이밍 링이 닫히는 순간) 스윙하면 판정.
 *        PERFECT → 홈런/장타 (콤보 배수 폭발)
 *        GOOD    → 안타
 *        FOUL    → 파울 (콤보 리셋, 스트라이크 아님)
 *        STRIKE  → 헛스윙/지나침 → 스트라이크 1 → 3아웃 경기 종료
 *    · PERFECT 3연속 → 🔥 GRAND SLAM FEVER 10초
 *        (점수 ×2 · 공이 느려짐 · 판정 폭 +0.03s · 골든 네온 연출)
 *    · 콤보가 오를수록 배수 증가 (최대 ×2.8) — 한 번 놓치면 리셋.
 *
 *  연출
 *    · 야간 네온 구장 정적 배경 캐시(관중·펜스·조명탑·잔디) → 60fps
 *    · 구종별 궤적(커브 · 슬라이더 · 포크볼 낙차) + 공 네온 잔상 트레일
 *    · 타격 시 화면 흔들림 · 불꽃 파티클 · 펜스 플래시 · 비거리 표시
 *    · WebAudio 배트 파열음 · 관중 환호 스웰 · 헛스윙 · 파울 · 피버 팡파르
 *
 *  포털 계약
 *    destroy() · pause()/resume()(입력 가드) · resize() · api.setBest(score) 실시간
 *    종료 시 결과 오버레이(.gm-overlay / .gm-result-card, '다시 도전')
 * ============================================================================
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') {
    return;
  }

  /* ==========================================================================
   * 0. 상수
   * ========================================================================== */
  var VW = 480;
  var VH = 854;
  var TAU = Math.PI * 2;
  var MAX_DPR = 2;
  var MAX_COINS = 40;

  var HUD_H = 98;
  var RELEASE = { x: 240, y: 320 };
  var PLATE = { x: 240, y: 664 };
  var ZONE = { x: 202, y: 606, w: 76, h: 60 };
  var FENCE_Y = 408;

  var WINDUP_BASE = 0.60;
  var WINDUP_MIN = 0.34;
  var FEVER_TIME = 10.0;
  var FEVER_SLOW = 1.26;
  var PERFECT_W = 0.075;
  var GOOD_W = 0.175;
  var FOUL_W = 0.265;
  var OUT_LIMIT = 3;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#c8faff',
    pink: '#ff4fd8',
    pink2: '#ffc2ef',
    lime: '#8dffc0',
    gold: '#ffd45c',
    gold2: '#fff3b0',
    violet: '#a98bff',
    red: '#ff5470',
    orange: '#ff9a3c',
    ink: '#05060f',
    white: '#eef9ff',
    steel: '#9fb4d8'
  };

  /* 4구종 — 구속(비행 시간) · 무브먼트 · 색 */
  var PITCH_KINDS = [
    { id: 'fast', name: '직구', en: 'FASTBALL', color: C.red, t: 0.86, bow: 0, drop: 0, spin: 0.4, weight: 34 },
    { id: 'curve', name: '커브', en: 'CURVE', color: C.cyan, t: 1.02, bow: 46, drop: 30, spin: 1.9, weight: 24 },
    { id: 'slider', name: '슬라이더', en: 'SLIDER', color: C.violet, t: 0.92, bow: 62, drop: 12, spin: 1.4, weight: 24 },
    { id: 'fork', name: '포크볼', en: 'FORK', color: C.gold, t: 0.98, bow: 14, drop: 56, spin: 0.9, weight: 18 }
  ];
  var KIND_MAP = {};
  for (var pk = 0; pk < PITCH_KINDS.length; pk++) { KIND_MAP[PITCH_KINDS[pk].id] = PITCH_KINDS[pk]; }

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeOut3(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIn(t) { return t * t; }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function weightedPitch() {
    var total = 0;
    for (var i = 0; i < PITCH_KINDS.length; i++) { total += PITCH_KINDS[i].weight; }
    var r = Math.random() * total;
    for (var j = 0; j < PITCH_KINDS.length; j++) {
      r -= PITCH_KINDS[j].weight;
      if (r <= 0) { return PITCH_KINDS[j]; }
    }
    return PITCH_KINDS[0];
  }

  /* ==========================================================================
   * 2. WebAudio — 배트 파열음 · 관중 환호 · 피버 팡파르
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noise = null;
    var on = true;

    function allowed() {
      if (typeof api.soundOn === 'boolean') { return api.soundOn; }
      return on;
    }
    function ac() {
      if (!allowed()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.42;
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
      var len = Math.floor(c.sampleRate * 1.4);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1);
      }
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
    function burst(dur, vol, freq, delay, type) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var f = c.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.setValueAtTime(freq || 1400, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(80, (freq || 1400) * 0.28), t0 + dur);
      f.Q.value = 1.1;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.2), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.05);
    }
    /* 관중 환호 — 노이즈 스웰 + 랜덤 휘파람 */
    function cheer(power, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var dur = 1.0 + power * 0.7;
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      src.loop = true;
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(760, t0);
      f.frequency.linearRampToValueAtTime(1500, t0 + dur * 0.45);
      f.frequency.linearRampToValueAtTime(520, t0 + dur);
      f.Q.value = 0.75;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.1 + power * 0.16, t0 + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.1);
      for (var i = 0; i < 3 + Math.round(power * 3); i++) {
        var f0 = rnd(1200, 2600);
        tone(f0, rnd(0.1, 0.2), 'sine', 0.05, f0 * rnd(1.1, 1.5), delay ? delay + rnd(0, 0.7) : rnd(0, 0.7));
      }
    }

    return {
      unlock: function () { ac(); },
      windup: function () { tone(180, 0.16, 'sine', 0.05, 120); },
      release: function () { burst(0.12, 0.09, 2600, 0, 'highpass'); },
      swing: function () { burst(0.16, 0.11, 2200, 0, 'bandpass'); },
      crack: function () {
        burst(0.09, 0.34, 3800, 0, 'highpass');
        tone(320, 0.1, 'square', 0.12, 110);
        tone(1480, 0.06, 'triangle', 0.1, 900, 0.01);
      },
      homer: function () {
        burst(0.12, 0.3, 3400, 0, 'highpass');
        tone(260, 0.22, 'sawtooth', 0.14, 90);
        cheer(1.0, 0.05);
      },
      good: function () {
        burst(0.08, 0.2, 2600, 0, 'highpass');
        tone(520, 0.09, 'triangle', 0.1, 380);
        cheer(0.35, 0.08);
      },
      foul: function () {
        burst(0.1, 0.14, 1600, 0, 'bandpass');
        tone(210, 0.12, 'square', 0.08, 150);
      },
      strike: function () {
        tone(120, 0.2, 'sine', 0.12, 70);
        burst(0.1, 0.1, 700, 0, 'lowpass');
      },
      fever: function () {
        var n = [523, 659, 784, 1047, 1318];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.18, 'square', 0.075, null, i * 0.07); }
        cheer(1.3, 0.05);
      },
      out: function () {
        var n = [392, 330, 262, 196];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.26, 'sine', 0.12, null, i * 0.13); }
      },
      ui: function () { tone(560, 0.05, 'square', 0.05, 720); }
    };
  }

  /* ==========================================================================
   * 3. 허브 카드 프리뷰
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#070b24');
    g.addColorStop(0.55, '#141046');
    g.addColorStop(1, '#07181c');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 관중석 점 */
    var rows = 6;
    for (var r = 0; r < rows; r++) {
      var y = h * 0.16 + r * (h * 0.045);
      for (var i = 0; i < 26; i++) {
        var x = ((i * 37 + r * 13) % Math.max(1, w)) + 3;
        c2.fillStyle = ['rgba(77,232,255,0.42)', 'rgba(255,79,216,0.36)', 'rgba(255,212,92,0.3)', 'rgba(220,240,255,0.22)'][(i + r) % 4];
        c2.beginPath();
        c2.arc(x, y + Math.sin(t * 1.4 + i + r) * 1.4, 1.5, 0, TAU);
        c2.fill();
      }
    }

    /* 조명탑 */
    c2.strokeStyle = 'rgba(160,200,255,0.5)';
    c2.lineWidth = 1.5;
    c2.beginPath();
    c2.moveTo(w * 0.16, h * 0.2); c2.lineTo(w * 0.16, h * 0.52);
    c2.moveTo(w * 0.84, h * 0.2); c2.lineTo(w * 0.84, h * 0.52);
    c2.stroke();
    c2.fillStyle = 'rgba(200,245,255,0.85)';
    c2.fillRect(w * 0.13, h * 0.16, w * 0.06, h * 0.035);
    c2.fillRect(w * 0.81, h * 0.16, w * 0.06, h * 0.035);

    /* 펜스 네온 */
    c2.save();
    c2.shadowColor = 'rgba(255,79,216,0.9)';
    c2.shadowBlur = 12;
    c2.strokeStyle = C.pink;
    c2.lineWidth = 2;
    c2.beginPath();
    c2.moveTo(0, h * 0.66);
    c2.quadraticCurveTo(w / 2, h * 0.56, w, h * 0.66);
    c2.stroke();
    c2.restore();

    /* 잔디 */
    var gg = c2.createLinearGradient(0, h * 0.6, 0, h);
    gg.addColorStop(0, 'rgba(13,52,60,0.9)');
    gg.addColorStop(1, 'rgba(5,20,26,0.98)');
    c2.fillStyle = gg;
    c2.fillRect(0, h * 0.6, w, h * 0.4);

    /* 공 궤적 (커브) */
    c2.save();
    c2.strokeStyle = 'rgba(77,232,255,0.55)';
    c2.lineWidth = 2;
    c2.beginPath();
    for (var k = 0; k <= 22; k++) {
      var p = k / 22;
      var bx = lerp(w * 0.5, w * 0.46, p) + Math.sin(p * Math.PI) * (w * 0.12);
      var by = lerp(h * 0.3, h * 0.74, p) - Math.sin(p * Math.PI) * h * 0.04;
      if (k === 0) { c2.moveTo(bx, by); } else { c2.lineTo(bx, by); }
    }
    c2.stroke();
    c2.restore();

    /* 타격 지점 폭발 */
    var pulse = 0.55 + Math.sin(t * 5) * 0.3;
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var rad = c2.createRadialGradient(w * 0.56, h * 0.74, 0, w * 0.56, h * 0.74, w * 0.32);
    rad.addColorStop(0, 'rgba(255,212,92,' + (0.55 * pulse) + ')');
    rad.addColorStop(0.5, 'rgba(255,79,216,' + (0.24 * pulse) + ')');
    rad.addColorStop(1, 'rgba(255,79,216,0)');
    c2.fillStyle = rad;
    c2.fillRect(0, 0, w, h);
    c2.restore();

    /* 공 */
    c2.save();
    c2.shadowColor = 'rgba(255,255,255,0.95)';
    c2.shadowBlur = 14;
    c2.fillStyle = '#ffffff';
    c2.beginPath();
    c2.arc(w * 0.56, h * 0.74, h * 0.035, 0, TAU);
    c2.fill();
    c2.restore();
    c2.strokeStyle = 'rgba(255,84,112,0.9)';
    c2.lineWidth = 1.2;
    c2.beginPath();
    c2.arc(w * 0.56, h * 0.74, h * 0.035, -0.7, 0.5);
    c2.stroke();

    /* 배트 */
    c2.save();
    c2.translate(w * 0.3, h * 0.86);
    c2.rotate(-0.85 + Math.sin(t * 3.2) * 0.12);
    c2.fillStyle = C.gold;
    roundRect(c2, -4, -h * 0.36, 7, h * 0.36, 3.5);
    c2.fill();
    c2.restore();

    c2.fillStyle = 'rgba(255,212,92,0.95)';
    c2.font = '800 ' + Math.round(h * 0.072) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('HOME RUN!', w / 2, h * 0.15);
  }

  /* ==========================================================================
   * 4. create()
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 4-1. 스타일 ---------------- */
    var CSS = [
      '.nbs-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060f;font-family:', FONT, ';}',
      '.nbs-host [hidden]{display:none !important;}',
      '.nbs-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nbs-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(255,79,216,0.16),',
      'rgba(5,6,15,0.9) 55%,rgba(5,6,15,0.97));overflow:auto;}',
      '.nbs-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(20,12,44,0.97),rgba(6,5,16,0.98));',
      'border:1.5px solid rgba(255,79,216,0.46);box-shadow:0 0 38px rgba(255,79,216,0.16),0 0 74px rgba(77,232,255,0.10);}',
      '.nbs-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,154,60,0.8));}',
      '.nbs-title{margin-top:5px;font-size:24px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#ffd45c,#ff4fd8,#4de8ff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nbs-sub{margin-top:4px;font-size:10px;letter-spacing:2.2px;color:#ffc2ef;opacity:0.86;}',
      '.nbs-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d5d3ea;}',
      '.nbs-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.62;color:#b8b6d6;}',
      '.nbs-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.nbs-rules b{color:#ff8ae0;font-weight:700;flex:0 0 58px;}',
      '.nbs-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#180a12;cursor:pointer;',
      'background:linear-gradient(90deg,#ffd45c,#ff4fd8 55%,#a98bff);box-shadow:0 6px 24px rgba(255,79,216,0.3);}',
      '.nbs-btn:active{transform:scale(0.965);}',
      '.nbs-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(255,79,216,0.42);',
      'background:rgba(255,79,216,0.08);color:#ffd9f4;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nbs-btn2:active{transform:scale(0.97);}',
      '.nbs-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8b89ae;}',
      '.nbs-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nbs-stat{padding:9px 6px;border-radius:12px;background:rgba(255,79,216,0.07);border:1px solid rgba(255,79,216,0.20);}',
      '.nbs-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#e3a8d8;}',
      '.nbs-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nbs-over-title{margin-top:2px;font-size:23px;font-weight:800;letter-spacing:1.5px;color:#ffe08a;}',
      '.nbs-over-title.fever{background:linear-gradient(90deg,#ffd45c,#fff3b0,#ffd45c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nbs-scoreline{margin-top:8px;font-size:26px;font-weight:800;color:#fff3b0;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(255,212,92,0.5);}',
      '.nbs-pause-ico{font-size:38px;}',
      /* v5.1 — 짧은 슬롯(4분할 가로형)에서도 시작 카드가 눌리거나 버튼이 잘리지 않게 압축 */
      '@media (max-height:620px){',
      '.nbs-veil{padding:6px;}',
      '.nbs-card{padding:10px 14px 9px;border-radius:16px;}',
      '.nbs-ico{font-size:26px;}',
      '.nbs-title{font-size:18px;}',
      '.nbs-sub{font-size:8.5px;letter-spacing:1.6px;}',
      '.nbs-desc{display:none;}',
      '.nbs-rules{margin-top:6px;font-size:11px;line-height:1.4;}',
      '.nbs-rules li{margin-bottom:0;}',
      '.nbs-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nbs-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nbs-note{display:none;}',
      '.nbs-stats{gap:5px;margin-top:8px;}',
      '.nbs-stat{padding:5px 4px;}',
      '.nbs-stat span{font-size:8.5px;}',
      '.nbs-stat strong{font-size:15px;}',
      '.nbs-over-title{font-size:18px;}',
      '.nbs-scoreline{margin-top:4px;font-size:19px;}',
      '.nbs-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nbs-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nbs-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nbs-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 4-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nbs-veil');
    var startCard = el('div', 'nbs-card');
    startCard.appendChild(el('div', 'nbs-ico', '\u26BE'));
    startCard.appendChild(el('div', 'nbs-title', '네온 스트라이크'));
    startCard.appendChild(el('div', 'nbs-sub', 'HOME RUN DERBY · NEON STRIKE'));
    startCard.appendChild(el('div', 'nbs-desc',
      '투수의 4구종과 구속을 읽고, 공이 홈플레이트에 닿는 순간 스윙하세요. ' +
      'PERFECT 3연속이면 GRAND SLAM FEVER가 터집니다.'));
    var rules = el('ul', 'nbs-rules');
    var ruleData = [
      ['스윙', '화면 탭 · Space · ↓'],
      ['판정', 'PERFECT 장타 · GOOD 안타 · FOUL 파울'],
      ['아웃', 'STRIKE 3개 = 경기 종료'],
      ['FEVER', 'PERFECT 3연속 → 10초 ×2'],
      ['구종', '직구 · 커브 · 슬라이더 · 포크볼']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nbs-btn', '\u25B6 플레이 볼');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nbs-note', '타이밍 링이 닫히는 순간이 스윙 타이밍!'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 4-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nbs-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nbs-card');
    pauseCard.appendChild(el('div', 'nbs-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nbs-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nbs-desc', '숨을 고르는 중. 준비되면 다음 공을 받아 치세요.'));
    var resumeBtn = el('button', 'nbs-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nbs-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nbs-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 4-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nbs-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nbs-card gm-result-card');
    overCard.appendChild(el('div', 'nbs-ico', '\uD83C\uDFC6'));
    var overTitle = el('div', 'nbs-over-title', 'GAME SET');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nbs-sub', 'NEON STRIKE · HOME RUN DERBY'));
    var overScoreLine = el('div', 'nbs-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nbs-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['HOMERUN', 'homer'], ['MAX COMBO', 'combo']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'nbs-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nbs-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nbs-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nbs-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 4-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;

    var phase = 'ready';     /* ready | windup | flight | result | over */
    var phaseT = 0;
    var phaseWait = 0.55;

    var score = 0;
    var bestScore = 0;
    var combo = 0;
    var maxCombo = 0;
    var perfectStreak = 0;
    var strikes = 0;
    var fouls = 0;
    var pitches = 0;
    var homers = 0;
    var hits = 0;
    var level = 1;
    var feverT = 0;
    var feverCount = 0;
    var coinsEarned = 0;
    var lastReported = -1;
    var reportT = 0;

    var windupDur = WINDUP_BASE;
    var hintT = 0;
    var pitch = null;
    var swingT = -1;          /* 스윙 애니메이션 진행(0~1), -1 = 대기 */
    var swingUsed = false;
    var batAngle = 0.62;
    var batterLean = 0;

    var shakeT = 0;
    var shakeMag = 0;
    var flashT = 0;
    var flashA = 0;
    var flashColor = '255,212,92';
    var fenceFlash = 0;
    var feverGlow = 0;

    var ballTrail = [];
    var hitFlies = [];
    var sparks = [];
    var rings = [];
    var texts = [];
    var banners = [];

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAcc = 0;
    var fpsFrames = 0;
    var fpsAvg = 60;

    var backdrop = null;

    /* ---------------- 4-6. 좌표 / 캔버스 ---------------- */
    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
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

    /* ---------------- 4-7. 정적 배경 캐시 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      var sky = g.createLinearGradient(0, 0, 0, VH);
      sky.addColorStop(0, '#04050e');
      sky.addColorStop(0.28, '#0a0d2a');
      sky.addColorStop(0.52, '#171044');
      sky.addColorStop(0.72, '#101a34');
      sky.addColorStop(1, '#061318');
      g.fillStyle = sky;
      g.fillRect(0, 0, VW, VH);

      /* 별 */
      for (var i = 0; i < 110; i++) {
        var sx = Math.random() * VW;
        var sy = Math.random() * (FENCE_Y - 30);
        var a = Math.random() * 0.5 + 0.12;
        g.fillStyle = 'rgba(210,235,255,' + a.toFixed(3) + ')';
        g.fillRect(sx, sy, Math.random() < 0.12 ? 2 : 1, Math.random() < 0.12 ? 2 : 1);
      }

      /* 달빛 번짐 */
      var moon = g.createRadialGradient(392, 128, 4, 392, 128, 128);
      moon.addColorStop(0, 'rgba(150,215,255,0.20)');
      moon.addColorStop(1, 'rgba(150,215,255,0)');
      g.fillStyle = moon;
      g.fillRect(240, 0, 240, 280);
      g.fillStyle = 'rgba(224,246,255,0.85)';
      g.beginPath();
      g.arc(392, 128, 17, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(150,190,230,0.35)';
      g.beginPath();
      g.arc(386, 122, 4, 0, TAU);
      g.arc(397, 134, 3, 0, TAU);
      g.fill();

      /* 관중석 (원호 밴드) */
      g.save();
      g.beginPath();
      g.moveTo(0, 236);
      g.quadraticCurveTo(VW / 2, 168, VW, 236);
      g.lineTo(VW, FENCE_Y + 12);
      g.quadraticCurveTo(VW / 2, FENCE_Y - 44, 0, FENCE_Y + 12);
      g.closePath();
      g.clip();
      var standG = g.createLinearGradient(0, 180, 0, FENCE_Y);
      standG.addColorStop(0, '#0a0b22');
      standG.addColorStop(1, '#141033');
      g.fillStyle = standG;
      g.fillRect(0, 160, VW, FENCE_Y - 150);
      /* 계단 줄 */
      for (var row = 0; row < 15; row++) {
        var ry = 200 + row * 15;
        g.fillStyle = 'rgba(80,120,200,0.06)';
        g.fillRect(0, ry, VW, 1);
      }
      /* 관중 */
      var crowdCols = ['#4de8ff', '#ff4fd8', '#ffd45c', '#a98bff', '#8dffc0', '#eef9ff'];
      for (var cr = 0; cr < 16; cr++) {
        var cy = 202 + cr * 14 + Math.sin(cr) * 2;
        var count = 46 - Math.floor(cr * 1.1);
        for (var ci = 0; ci < count; ci++) {
          var cx = (ci + 0.5) * (VW / count) + Math.sin(cr * 3 + ci) * 3;
          var cc = crowdCols[(cr * 7 + ci * 3) % crowdCols.length];
          g.fillStyle = cc;
          g.globalAlpha = 0.16 + ((cr * 13 + ci * 7) % 10) / 46;
          g.beginPath();
          g.arc(cx, cy, 1.6, 0, TAU);
          g.fill();
        }
      }
      g.globalAlpha = 1;
      g.restore();

      /* 조명탑 */
      function lightTower(x, y) {
        g.strokeStyle = 'rgba(140,180,225,0.42)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(x - 10, y + 70); g.lineTo(x, y);
        g.moveTo(x + 10, y + 70); g.lineTo(x, y);
        g.moveTo(x - 16, y + 34); g.lineTo(x + 16, y + 34);
        g.stroke();
        g.fillStyle = 'rgba(190,240,255,0.95)';
        roundRect(g, x - 22, y - 12, 44, 14, 3);
        g.fill();
        g.save();
        g.globalCompositeOperation = 'lighter';
        var lg = g.createLinearGradient(x, y, x, y + 150);
        lg.addColorStop(0, 'rgba(150,220,255,0.18)');
        lg.addColorStop(1, 'rgba(150,220,255,0)');
        g.fillStyle = lg;
        g.beginPath();
        g.moveTo(x - 20, y + 2);
        g.lineTo(x + 20, y + 2);
        g.lineTo(x + 92, y + 160);
        g.lineTo(x - 92, y + 160);
        g.closePath();
        g.fill();
        g.restore();
      }
      lightTower(58, 150);
      lightTower(422, 150);

      /* 전광판 */
      g.fillStyle = 'rgba(6,8,22,0.92)';
      roundRect(g, 118, 96, 244, 70, 10);
      g.fill();
      g.strokeStyle = 'rgba(77,232,255,0.55)';
      g.lineWidth = 1.6;
      g.stroke();
      g.save();
      g.shadowColor = 'rgba(255,79,216,0.9)';
      g.shadowBlur = 14;
      g.fillStyle = '#ffd8f3';
      g.font = '800 19px ' + FONT;
      g.textAlign = 'center';
      g.fillText('NEON STRIKE PARK', 240, 126);
      g.font = '600 9.5px ' + FONT;
      g.fillStyle = 'rgba(140,235,255,0.85)';
      g.fillText('H O M E   R U N   D E R B Y', 240, 146);
      g.restore();

      /* 펜스 (네온) */
      g.save();
      g.shadowColor = 'rgba(255,79,216,0.85)';
      g.shadowBlur = 16;
      g.strokeStyle = '#ff4fd8';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(0, FENCE_Y + 6);
      g.quadraticCurveTo(VW / 2, FENCE_Y - 46, VW, FENCE_Y + 6);
      g.stroke();
      g.restore();
      /* 펜스 쿠션 */
      g.strokeStyle = 'rgba(120,60,160,0.5)';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(0, FENCE_Y + 12);
      g.quadraticCurveTo(VW / 2, FENCE_Y - 40, VW, FENCE_Y + 12);
      g.stroke();

      /* 펜스 광고 */
      g.fillStyle = 'rgba(255,212,92,0.5)';
      g.font = '700 8px ' + FONT;
      g.textAlign = 'center';
      g.fillText('JAEU', 88, FENCE_Y + 34);
      g.fillText('NEON', 240, FENCE_Y + 30);
      g.fillText('GAMELAND', 392, FENCE_Y + 34);

      /* 잔디 */
      var grass = g.createLinearGradient(0, FENCE_Y - 20, 0, VH);
      grass.addColorStop(0, '#12424a');
      grass.addColorStop(0.35, '#0d3138');
      grass.addColorStop(1, '#061a20');
      g.fillStyle = grass;
      g.beginPath();
      g.moveTo(0, FENCE_Y + 18);
      g.quadraticCurveTo(VW / 2, FENCE_Y - 24, VW, FENCE_Y + 18);
      g.lineTo(VW, VH);
      g.lineTo(0, VH);
      g.closePath();
      g.fill();

      /* 잔디 줄무늬 (원근) */
      g.save();
      g.beginPath();
      g.moveTo(0, FENCE_Y + 18);
      g.quadraticCurveTo(VW / 2, FENCE_Y - 24, VW, FENCE_Y + 18);
      g.lineTo(VW, VH);
      g.lineTo(0, VH);
      g.closePath();
      g.clip();
      for (var st = 0; st < 11; st++) {
        if (st % 2) { continue; }
        var y0 = FENCE_Y + st * 44;
        g.fillStyle = 'rgba(120,255,210,0.035)';
        g.beginPath();
        g.moveTo(-40, y0);
        g.lineTo(VW + 40, y0);
        g.lineTo(VW + 90, y0 + 44);
        g.lineTo(-90, y0 + 44);
        g.closePath();
        g.fill();
      }
      /* 방사형 잔디 결 */
      g.strokeStyle = 'rgba(150,255,225,0.045)';
      g.lineWidth = 1;
      for (var rr = 0; rr < 18; rr++) {
        var ang = -Math.PI / 2 + (rr - 8.5) * 0.16;
        g.beginPath();
        g.moveTo(PLATE.x, PLATE.y);
        g.lineTo(PLATE.x + Math.cos(ang) * 620, PLATE.y + Math.sin(ang) * 620);
        g.stroke();
      }
      g.restore();

      /* 파울 라인 */
      g.strokeStyle = 'rgba(220,255,250,0.35)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(PLATE.x, PLATE.y);
      g.lineTo(PLATE.x - 300, FENCE_Y - 4);
      g.moveTo(PLATE.x, PLATE.y);
      g.lineTo(PLATE.x + 300, FENCE_Y - 4);
      g.stroke();

      /* 마운드 */
      g.save();
      g.shadowColor = 'rgba(77,232,255,0.35)';
      g.shadowBlur = 20;
      g.fillStyle = 'rgba(24,74,84,0.9)';
      g.beginPath();
      g.ellipse(RELEASE.x, RELEASE.y + 18, 74, 26, 0, 0, TAU);
      g.fill();
      g.restore();
      g.strokeStyle = 'rgba(77,232,255,0.4)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(RELEASE.x, RELEASE.y + 18, 74, 26, 0, 0, TAU);
      g.stroke();
      /* 마운드 고무판 */
      g.fillStyle = 'rgba(235,255,255,0.75)';
      roundRect(g, RELEASE.x - 13, RELEASE.y + 10, 26, 6, 2);
      g.fill();

      /* 홈플레이트 */
      g.save();
      g.shadowColor = 'rgba(255,212,92,0.55)';
      g.shadowBlur = 16;
      g.fillStyle = 'rgba(240,250,255,0.92)';
      g.beginPath();
      g.moveTo(PLATE.x - 15, PLATE.y - 8);
      g.lineTo(PLATE.x + 15, PLATE.y - 8);
      g.lineTo(PLATE.x + 15, PLATE.y + 6);
      g.lineTo(PLATE.x, PLATE.y + 16);
      g.lineTo(PLATE.x - 15, PLATE.y + 6);
      g.closePath();
      g.fill();
      g.restore();

      /* 타자석 */
      g.strokeStyle = 'rgba(255,79,216,0.22)';
      g.lineWidth = 1.2;
      roundRect(g, 96, 596, 74, 120, 6);
      g.stroke();
      roundRect(g, 310, 596, 74, 120, 6);
      g.stroke();

      return cvs;
    }

    /* ---------------- 4-8. 연출 헬퍼 ---------------- */
    function addText(x, y, text, color, size, life) {
      if (texts.length > 22) { texts.shift(); }
      texts.push({
        x: x, y: y, text: text, color: color || C.white,
        size: size || 18, life: 0, max: life || 0.9,
        vy: -46, vx: rnd(-6, 6)
      });
    }

    function addBanner(text, sub, color, life) {
      banners.length = 0;
      banners.push({ text: text, sub: sub || '', color: color || C.gold, life: 0, max: life || 1.5 });
    }

    function burstSparks(x, y, color, n, ang, speed) {
      var count = n || 14;
      for (var i = 0; i < count; i++) {
        var a = (ang === undefined || ang === null) ? rnd(0, TAU) : ang + rnd(-1.5, 1.5);
        var sp = rnd(80, speed || 520);
        if (sparks.length > 240) { sparks.shift(); }
        sparks.push({
          x: x, y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: rnd(0.2, 0.6),
          max: 0.6,
          color: Math.random() < 0.3 ? '#ffffff' : color,
          w: rnd(1, 2.8)
        });
      }
    }

    function addRing(x, y, color, r0, r1, life, width) {
      if (rings.length > 16) { rings.shift(); }
      rings.push({ x: x, y: y, color: color, r0: r0, r1: r1, life: 0, max: life || 0.5, w: width || 3 });
    }

    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeT = Math.max(shakeT, dur || 0.25);
    }

    function flash(color, a, dur) {
      flashColor = color;
      flashA = Math.max(flashA, a);
      flashT = Math.max(flashT, dur || 0.3);
    }

    /* ---------------- 4-9. 공 궤적 ---------------- */
    function pitchPos(p) {
      var k = pitch.kind;
      var aimX = pitch.aimX;
      var aimY = pitch.aimY;
      var x = lerp(RELEASE.x, aimX, p);
      var y = lerp(RELEASE.y, aimY, p);
      var e = p;
      if (k.id === 'curve') {
        x += Math.sin(p * Math.PI) * k.bow;
        y += Math.pow(p, 2.3) * k.drop;
      } else if (k.id === 'slider') {
        x += Math.pow(p, 1.6) * k.bow * (pitch.dir);
        y += Math.pow(p, 2.6) * k.drop;
      } else if (k.id === 'fork') {
        x += Math.sin(p * Math.PI) * k.bow * pitch.dir;
        y += Math.pow(p, 3.1) * k.drop;
      }
      var sc = lerp(0.34, 1.0, Math.pow(clamp(p, 0, 1.2), 0.78));
      return { x: x, y: y, s: sc, p: p, e: e };
    }

    /* ---------------- 4-10. 투구 시작 ---------------- */
    function nextPitch() {
      if (over) { return; }
      hints();
      phase = 'ready';
      phaseT = 0;
      phaseWait = max(0.30, 0.72 - level * 0.02);
      windupDur = clamp(WINDUP_BASE - level * 0.024, WINDUP_MIN, WINDUP_BASE);
      pitch = {
        kind: weightedPitch(),
        aimX: PLATE.x + rnd(-1, 1) * (10 + Math.min(38, level * 3)),
        aimY: PLATE.y + rnd(-1, 1) * (6 + Math.min(22, level * 2)),
        dir: Math.random() < 0.5 ? -1 : 1,
        flight: 0,
        t: 0,
        judged: false
      };
      swingUsed = false;
      swingT = -1;
      ballTrail.length = 0;
    }

    function max(a, b) { return a > b ? a : b; }
    function min(a, b) { return a < b ? a : b; }

    function hints() { hintT = 0; }

    function startWindup() {
      if (!pitch || over) { return; }
      phase = 'windup';
      phaseT = 0;
      SFX.windup();
    }

    function releaseBall() {
      if (!pitch) { return; }
      phase = 'flight';
      phaseT = 0;
      pitches += 1;
      var speed = 1 + Math.min(0.62, level * 0.033);
      pitch.flight = pitch.kind.t / speed * (feverT > 0 ? FEVER_SLOW : 1);
      pitch.t = 0;
      SFX.release();
      addRing(RELEASE.x, RELEASE.y, pitch.kind.color, 36, 6, 0.34, 2.4);
    }

    /* ---------------- 4-11. 스윙 · 판정 ---------------- */
    function doSwing() {
      if (!started || paused || over) { return; }
      if (phase === 'ready') {
        /* 투구 전 스윙 — 헛스윙으로 기록하지 않고 살짝만 반응 */
        swingT = 0;
        return;
      }
      if (phase !== 'flight' || !pitch || swingUsed) { return; }
      swingUsed = true;
      swingT = 0;
      SFX.swing();
      ballTrail.length = Math.min(ballTrail.length, 3);
      var remain = pitch.flight - pitch.t;
      judge(remain);
    }

    function judge(remain) {
      var pw = PERFECT_W + (feverT > 0 ? 0.03 : 0);
      var gw = GOOD_W + (feverT > 0 ? 0.03 : 0);
      var abs = Math.abs(remain);
      var kind = pitch.kind;
      var bp = pitchPos(clamp(pitch.t / pitch.flight, 0, 1));
      pitch.judged = true;

      if (abs <= pw) {
        perfect(bp, remain);
      } else if (abs <= gw) {
        good(bp, remain);
      } else if (abs <= FOUL_W && remain > -FOUL_W) {
        foul(bp, remain);
      } else {
        whiff(bp, remain);
      }
    }

    function multiplier() {
      return 1 + Math.min(combo, 12) * 0.15;
    }

    function pushScore(gain) {
      score += Math.round(gain);
      if (score > bestScore) { bestScore = score; }
      lastReported = score;
      reportT = 0.25;
    }

    function perfect(bp, remain) {
      combo += 1;
      hits += 1;
      homers += 1;
      if (combo > maxCombo) { maxCombo = combo; }
      perfectStreak += 1;
      var dist = Math.round(96 + Math.abs(remain) * -120 + rnd(6, 44) + Math.min(30, combo * 2));
      dist = clamp(dist, 92, 148);
      var mult = multiplier() * (feverT > 0 ? 2 : 1);
      var gain = (440 + dist * 1.6) * mult;
      pushScore(gain);

      SFX.homer();
      shake(9, 0.32);
      flash('255,212,92', 0.30, 0.3);
      fenceFlash = 1;
      addBanner('HOME RUN!', dist + 'M · PERFECT', C.gold, 1.25);
      addText(bp.x + 44, bp.y - 34, '+' + fmt(gain), C.gold2, 22, 0.95);
      addText(bp.x + 6, bp.y + 42, 'PERFECT', C.gold, 15, 0.8);
      addRing(bp.x, bp.y, C.gold, 10, 96, 0.5, 4);
      burstSparks(bp.x, bp.y, C.gold, 26, -Math.PI / 3, 640);
      burstSparks(bp.x, bp.y, C.pink, 14, null, 420);

      hitFlies.push({
        x: bp.x, y: bp.y,
        vx: rnd(120, 210), vy: rnd(-560, -430),
        s: 1, life: 0, ttl: 1.05, color: C.gold2
      });

      if (perfectStreak >= 3) {
        startFever();
      }
      phase = 'result';
      phaseT = 0;
      phaseWait = 1.15;
    }

    function good(bp, remain) {
      combo += 1;
      hits += 1;
      if (combo > maxCombo) { maxCombo = combo; }
      perfectStreak = 0;
      var mult = multiplier() * (feverT > 0 ? 2 : 1);
      var gain = 150 * mult;
      pushScore(gain);
      SFX.good();
      shake(4, 0.16);
      addText(bp.x + 10, bp.y - 26, '+' + fmt(gain), C.cyan2, 18, 0.85);
      addText(bp.x + 4, bp.y + 40, 'GOOD', C.cyan, 14, 0.7);
      addRing(bp.x, bp.y, C.cyan, 8, 62, 0.4, 3);
      burstSparks(bp.x, bp.y, C.cyan, 14, -Math.PI / 3, 380);
      hitFlies.push({
        x: bp.x, y: bp.y,
        vx: rnd(60, 120), vy: rnd(-430, -330),
        s: 0.9, life: 0, ttl: 0.8, color: C.cyan2
      });
      phase = 'result';
      phaseT = 0;
      phaseWait = 0.85;
    }

    function foul(bp, remain) {
      combo = 0;
      perfectStreak = 0;
      fouls += 1;
      SFX.foul();
      shake(3, 0.14);
      addText(bp.x, bp.y + 8, 'FOUL', C.orange, 16, 0.8);
      burstSparks(bp.x, bp.y, C.orange, 10, null, 260);
      hitFlies.push({
        x: bp.x, y: bp.y,
        vx: rnd(-190, -110), vy: rnd(-330, -240),
        s: 0.85, life: 0, ttl: 0.7, color: C.orange
      });
      phase = 'result';
      phaseT = 0;
      phaseWait = 0.72;
    }

    function whiff(bp, remain) {
      combo = 0;
      perfectStreak = 0;
      strikes += 1;
      SFX.strike();
      shake(3, 0.16);
      flash('255,84,112', 0.16, 0.24);
      addText(bp.x, bp.y - 10, 'STRIKE', C.red, 18, 0.85);
      addText(bp.x, bp.y + 20, remain > 0 ? '너무 빨랐어요' : '너무 늦었어요', C.steel, 11, 0.7);
      burstSparks(bp.x, bp.y, C.red, 8, null, 220);
      phase = 'result';
      phaseT = 0;
      phaseWait = 0.8;
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverCount += 1;
      perfectStreak = 0;
      SFX.fever();
      shake(10, 0.4);
      flash('255,212,92', 0.42, 0.5);
      addBanner('GRAND SLAM FEVER!', '10초간 점수 ×2 · 공이 느려집니다', C.gold, 1.9);
      addRing(PLATE.x, PLATE.y - 40, C.gold, 20, 260, 0.9, 6);
      burstSparks(PLATE.x, PLATE.y - 60, C.gold, 34, null, 700);
      feverGlow = 1;
    }

    /* ---------------- 4-12. 종료 ---------------- */
    function endRun() {
      if (over) { return; }
      over = true;
      phase = 'over';
      swingT = -1;
      var prevBest = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;
      bestScore = Math.max(prevBest, score, bestScore);
      if (typeof A.setBest === 'function') {
        try { A.setBest(score); } catch (e) { }
      }
      coinsEarned = clamp(Math.round(score / 780) + Math.round(homers / 2), 1, MAX_COINS);
      if (typeof A.addCoins === 'function') { A.addCoins(coinsEarned, '홈런 더비'); }
      if (typeof A.addPlay === 'function') { A.addPlay(); }
      overTitle.textContent = feverCount > 0 ? 'GRAND SLAM LEGEND' : 'GAME SET';
      overTitle.className = 'nbs-over-title' + (feverCount > 0 ? ' fever' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(bestScore);
      overRefs.homer.textContent = String(homers);
      overRefs.combo.textContent = '×' + maxCombo;
      overNote.textContent = 'BEST ' + fmt(bestScore) +
        (score >= prevBest && score > 0 ? ' · 신기록!' : '') +
        ' · ' + pitches + '구 · 파울 ' + fouls + ' · 피버 ' + feverCount + '회';
      overVeil.hidden = false;
      SFX.out();
      if (typeof A.toast === 'function') { A.toast('+' + coinsEarned + ' 🪙'); }
    }

    /* ---------------- 4-13. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      if (fenceFlash > 0) { fenceFlash = Math.max(0, fenceFlash - dt * 1.6); }
      if (feverGlow > 0 && feverT <= 0) { feverGlow = Math.max(0, feverGlow - dt); }

      if (reportT > 0) {
        reportT -= dt;
        if (reportT <= 0 && started && !over && score > 0 && typeof A.setBest === 'function') {
          try { A.setBest(score); } catch (e) { }
        }
      }

      if (feverT > 0) {
        feverT = Math.max(0, feverT - dt);
        if (feverT === 0) { addText(PLATE.x, 420, 'FEVER 종료', C.steel, 14, 0.9); }
      }

      if (started && !over) {
        phaseT += dt;
        if (phase === 'ready') {
          if (phaseT >= phaseWait) { startWindup(); }
        } else if (phase === 'windup') {
          hintT += dt;
          if (phaseT >= windupDur) { releaseBall(); }
        } else if (phase === 'flight') {
          if (!pitch) { phase = 'ready'; phaseT = 0; }
          else {
            pitch.t += dt;
            var bp = pitchPos(clamp(pitch.t / pitch.flight, 0, 1.35));
            if (bp.p <= 1.15) {
              ballTrail.push({ x: bp.x, y: bp.y, s: bp.s, life: 0 });
              if (ballTrail.length > 16) { ballTrail.shift(); }
            }
            if (!pitch.judged && (pitch.flight - pitch.t) < -0.21) {
              /* 배트를 휘두르지 않고 지나감 */
              pitch.judged = true;
              combo = 0;
              perfectStreak = 0;
              strikes += 1;
              SFX.strike();
              flash('255,84,112', 0.14, 0.22);
              addText(bp.x, bp.y - 6, 'STRIKE', C.red, 18, 0.85);
              addText(bp.x, bp.y + 20, '스윙하지 않았어요', C.steel, 11, 0.7);
              phase = 'result';
              phaseT = 0;
              phaseWait = 0.7;
            }
          }
        } else if (phase === 'result') {
          if (phaseT >= phaseWait) {
            if (strikes >= OUT_LIMIT) { endRun(); }
            else { nextPitch(); }
          }
        }
      }

      /* 스윙 애니메이션 */
      if (swingT >= 0) {
        swingT += dt / 0.19;
        if (swingT >= 1) { swingT = -1; }
      }
      var targetAngle = 0.62;
      if (swingT >= 0) {
        if (swingT < 0.34) { targetAngle = lerp(0.62, 1.18, easeOut(swingT / 0.34)); }
        else if (swingT < 0.7) { targetAngle = lerp(1.18, -0.98, easeOut3((swingT - 0.34) / 0.36)); }
        else { targetAngle = lerp(-0.98, 0.62, (swingT - 0.7) / 0.3); }
      }
      batAngle = lerp(batAngle, targetAngle, Math.min(1, dt * 26));
      batterLean = lerp(batterLean, swingT >= 0 ? 1 : 0, Math.min(1, dt * 10));

      /* 판정 후에도 공은 화면 밖으로 계속 날아간다 */
      if (phase === 'result' && pitch && pitch.t < pitch.flight * 1.3) {
        pitch.t += dt;
      }

      /* 파티클 */
      for (var i = sparks.length - 1; i >= 0; i--) {
        var s = sparks[i];
        s.life += dt;
        if (s.life >= s.max) { sparks.splice(i, 1); continue; }
        s.vy += 640 * dt;
        s.vx *= 0.985;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      for (var r = rings.length - 1; r >= 0; r--) {
        rings[r].life += dt;
        if (rings[r].life >= rings[r].max) { rings.splice(r, 1); }
      }
      for (var t = texts.length - 1; t >= 0; t--) {
        var tx = texts[t];
        tx.life += dt;
        if (tx.life >= tx.max) { texts.splice(t, 1); continue; }
        tx.y += tx.vy * dt;
        tx.x += tx.vx * dt;
        tx.vy *= 0.96;
      }
      for (var b = banners.length - 1; b >= 0; b--) {
        banners[b].life += dt;
        if (banners[b].life >= banners[b].max) { banners.splice(b, 1); }
      }
      for (var hf = hitFlies.length - 1; hf >= 0; hf--) {
        var f = hitFlies[hf];
        f.life += dt;
        if (f.life >= f.ttl) { hitFlies.splice(hf, 1); continue; }
        f.vy += 520 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.s *= (1 + dt * 0.5);
      }
      for (var bt = 0; bt < ballTrail.length; bt++) {
        ballTrail[bt].life += dt;
      }
    }

    /* ---------------- 4-14. 그리기 ---------------- */
    function drawPitcher() {
      var t = tGlobal;
      var wp = 0;
      if (phase === 'windup') { wp = clamp(phaseT / windupDur, 0, 1); }
      else if (phase === 'flight') { wp = 1; }
      var bob = Math.sin(t * 2.2) * 2;
      var armA = -1.2 + Math.sin(wp * Math.PI) * -2.0;
      var cx = RELEASE.x;
      var cy = RELEASE.y + 20 + bob;

      ctx.save();
      /* 그림자 */
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, 24, 8, 0, 0, TAU);
      ctx.fill();

      /* 몸통 */
      ctx.shadowColor = 'rgba(77,232,255,0.55)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#123049';
      roundRect(ctx, cx - 14, cy - 44, 28, 46, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,235,255,0.8)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      /* 유니폼 번호 */
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(200,250,255,0.85)';
      ctx.font = '800 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('11', cx, cy - 16);

      /* 다리 */
      ctx.strokeStyle = 'rgba(140,235,255,0.72)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy + 2); ctx.lineTo(cx - 12, cy + 13);
      ctx.moveTo(cx + 6, cy + 2); ctx.lineTo(cx + 12, cy + 13);
      ctx.stroke();

      /* 머리 */
      ctx.shadowColor = 'rgba(77,232,255,0.45)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#1a3d5c';
      ctx.beginPath();
      ctx.arc(cx, cy - 54, 13, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,235,255,0.85)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      /* 모자 챙 */
      ctx.fillStyle = '#0d2438';
      ctx.beginPath();
      ctx.arc(cx, cy - 57, 13, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = '#12314a';
      roundRect(ctx, cx - 3, cy - 60, 17, 4, 2);
      ctx.fill();

      /* 던지는 팔 */
      var sx = cx + 8;
      var sy = cy - 34;
      var ex = sx + Math.cos(armA) * 26;
      var ey = sy + Math.sin(armA) * 26;
      ctx.strokeStyle = 'rgba(160,240,255,0.9)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      /* 손의 공 (투구 전 발광) */
      if (phase === 'windup' || phase === 'ready') {
        var glow = 0.5 + Math.sin(t * 14) * 0.25;
        var kind = pitch ? pitch.kind : null;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = kind ? kind.color : C.white;
        ctx.globalAlpha = glow * 0.75;
        ctx.beginPath();
        ctx.arc(ex, ey, 7 + glow * 3, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawBatter() {
      var bx = 158;
      var by = 742;
      var lean = batterLean;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(bx + 6, by + 6, 30, 9, 0, 0, TAU);
      ctx.fill();

      /* 다리 */
      ctx.strokeStyle = 'rgba(255,150,235,0.8)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 5, by - 34);
      ctx.lineTo(bx - 16 + lean * 8, by);
      ctx.moveTo(bx + 6, by - 34);
      ctx.lineTo(bx + 18 + lean * 6, by);
      ctx.stroke();

      /* 몸통 */
      ctx.shadowColor = 'rgba(255,79,216,0.6)';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#3a1240';
      roundRect(ctx, bx - 14, by - 78, 30, 48, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,140,235,0.9)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,215,250,0.9)';
      ctx.font = '800 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('07', bx + 1, by - 49);

      /* 머리 + 헬멧 */
      ctx.shadowColor = 'rgba(255,79,216,0.5)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#47204f';
      ctx.beginPath();
      ctx.arc(bx + 2 + lean * 3, by - 90, 14, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff4fd8';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(bx + 2 + lean * 3, by - 93, 14, Math.PI * 0.92, TAU * 1.02);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,180,245,0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bx + 2 + lean * 3, by - 90, 14, 0, TAU);
      ctx.stroke();
      /* 챙 */
      ctx.fillStyle = '#ff6fdc';
      roundRect(ctx, bx + 5 + lean * 3, by - 92, 18, 4, 2);
      ctx.fill();

      /* 배트 */
      var px = bx + 12;
      var py = by - 66;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(batAngle);
      ctx.shadowColor = 'rgba(255,212,92,0.85)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#8a5a2a';
      roundRect(ctx, -5, -6, 10, 12, 4);
      ctx.fill();
      var batGrad = ctx.createLinearGradient(0, 0, 0, -96);
      batGrad.addColorStop(0, '#c98f45');
      batGrad.addColorStop(0.6, '#ffd45c');
      batGrad.addColorStop(1, '#fff3b0');
      ctx.fillStyle = batGrad;
      roundRect(ctx, -7, -100, 14, 100, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,220,0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      /* 스윙 잔상 */
      if (swingT >= 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var k = 1 - swingT;
        var a1 = lerp(1.02, -1.0, swingT);
        ctx.strokeStyle = 'rgba(255,212,92,' + (0.55 * k).toFixed(3) + ')';
        ctx.lineWidth = 10 * k + 2;
        ctx.beginPath();
        ctx.arc(px, py, 90, a1 - 0.6, a1 + 0.3);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawBall() {
      if (!pitch) { return; }
      if (phase !== 'flight' && phase !== 'result') { return; }
      if (pitch.judged && phase === 'result' && (pitch.flight - pitch.t) < 0) {
        /* 맞았으면 공은 hitFlies 로 이동 */
        return;
      }
      var p = clamp(pitch.t / pitch.flight, 0, 1.45);
      var bp = pitchPos(p);
      if (bp.y > VH + 40) { return; }

      /* 잔상 */
      for (var i = 0; i < ballTrail.length; i++) {
        var tr = ballTrail[i];
        var a = (i / ballTrail.length);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.32;
        ctx.fillStyle = pitch.kind.color;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, Math.max(1, 8 * tr.s * a), 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      /* 공 본체 */
      var r = 8.5 * bp.s;
      ctx.save();
      ctx.shadowColor = 'rgba(255,255,255,0.95)';
      ctx.shadowBlur = 18 * bp.s;
      var bg = ctx.createRadialGradient(bp.x - r * 0.35, bp.y - r * 0.4, r * 0.1, bp.x, bp.y, r);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.65, '#eef6ff');
      bg.addColorStop(1, '#b9cbe4');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, r, 0, TAU);
      ctx.fill();
      /* 실밥 */
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,84,112,0.9)';
      ctx.lineWidth = Math.max(0.8, r * 0.16);
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, r * 0.72, -0.6 + tGlobal * 8, 0.6 + tGlobal * 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, r * 0.72, Math.PI - 0.6 + tGlobal * 8, Math.PI + 0.6 + tGlobal * 8);
      ctx.stroke();
      ctx.restore();

      /* 구종 색 기운 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = pitch.kind.color;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, r * 1.9, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawTiming() {
      if (phase !== 'flight' || !pitch || pitch.judged) { return; }
      var p = clamp(pitch.t / pitch.flight, 0, 1.3);
      var r = lerp(86, 17, easeIn(clamp(p, 0, 1)));
      var alpha = clamp(1.2 - p, 0, 1);
      var col = feverT > 0 ? C.gold : C.cyan;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.55 * alpha + 0.15;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(PLATE.x, PLATE.y - 24, r, 0, TAU);
      ctx.stroke();
      /* 판정 폭 표시 */
      if (p > 0.75) {
        ctx.globalAlpha = 0.9 * alpha;
        ctx.lineWidth = 5;
        ctx.strokeStyle = C.gold;
        ctx.beginPath();
        ctx.arc(PLATE.x, PLATE.y - 24, 17, -0.4, 0.4);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawStrikeZone() {
      if (phase !== 'flight') { return; }
      var a = 0.28 + Math.sin(tGlobal * 6) * 0.08;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,79,216,' + a.toFixed(3) + ')';
      ctx.lineWidth = 1.4;
      roundRect(ctx, ZONE.x, ZONE.y, ZONE.w, ZONE.h, 4);
      ctx.stroke();
      ctx.restore();
    }

    function drawHitFlies() {
      for (var i = 0; i < hitFlies.length; i++) {
        var f = hitFlies[i];
        var k = 1 - f.life / f.ttl;
        var r = 9 * f.s * (0.6 + k * 0.6);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = Math.max(1, r * 0.4);
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(f.x, f.y, Math.max(1.5, r * 0.7), 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawSparks() {
      if (!sparks.length) { return; }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < sparks.length; i++) {
        var s = sparks[i];
        var k = 1 - s.life / s.max;
        ctx.globalAlpha = Math.max(0, k);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.w;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 0.022, s.y - s.vy * 0.022);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawRings() {
      if (!rings.length) { return; }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k = 1 - r.life / r.max;
        var rr = lerp(r.r1, r.r0, k);
        ctx.globalAlpha = Math.max(0, k * 0.85);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.8, r.w * k);
        ctx.beginPath();
        ctx.arc(r.x, r.y, rr, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTexts() {
      if (!texts.length) { return; }
      ctx.save();
      ctx.textAlign = 'center';
      for (var i = 0; i < texts.length; i++) {
        var t = texts[i];
        var k = 1 - t.life / t.max;
        ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.6));
        ctx.fillStyle = t.color;
        ctx.font = '800 ' + t.size + 'px ' + FONT;
        ctx.shadowColor = 'rgba(0,0,0,0.6)';
        ctx.shadowBlur = 6;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }

    function drawBanner() {
      if (!banners.length) { return; }
      var b = banners[0];
      var k = 1 - b.life / b.max;
      var inT = clamp(b.life / 0.16, 0, 1);
      var outT = clamp((b.max - b.life) / 0.3, 0, 1);
      var a = Math.min(inT, outT);
      var scl = 1 + (1 - easeOut(inT)) * 0.35;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(VW / 2, 206);
      ctx.scale(scl, scl);
      ctx.textAlign = 'center';
      ctx.font = '900 27px ' + FONT;
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 22;
      ctx.fillText(b.text, 0, 0);
      ctx.shadowBlur = 0;
      ctx.font = '700 12px ' + FONT;
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillText(b.sub, 0, 22);
      ctx.restore();
    }

    function drawHUD() {
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(6,8,20,0.95)');
      g.addColorStop(1, 'rgba(6,8,20,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = 'rgba(255,79,216,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 1);
      ctx.lineTo(VW, HUD_H - 1);
      ctx.stroke();

      /* SCORE */
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(180,220,240,0.7)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('S C O R E', 18, 26);
      ctx.fillStyle = C.white;
      ctx.font = '900 30px ' + FONT;
      ctx.fillText(fmt(score), 17, 56);
      /* BEST */
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,212,92,0.75)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('B E S T', 18, 76);
      ctx.fillStyle = C.gold;
      ctx.font = '800 14px ' + FONT;
      ctx.fillText(fmt(Math.max(bestScore, (typeof A.getBest === 'function' ? (A.getBest() || 0) : 0))), 62, 76);

      /* 콤보 */
      var mult = multiplier();
      var cx = 206;
      ctx.textAlign = 'center';
      if (combo > 0) {
        var cg = ctx.createLinearGradient(cx - 42, 0, cx + 42, 0);
        cg.addColorStop(0, 'rgba(255,79,216,0.9)');
        cg.addColorStop(1, 'rgba(77,232,255,0.9)');
        ctx.fillStyle = cg;
        roundRect(ctx, cx - 44, 18, 88, 26, 13);
        ctx.fill();
        ctx.fillStyle = '#0a0616';
        ctx.font = '900 13px ' + FONT;
        ctx.fillText('COMBO ' + combo, cx, 36);
        ctx.fillStyle = C.gold;
        ctx.font = '900 14px ' + FONT;
        ctx.fillText('×' + mult.toFixed(2).replace(/0$/, ''), cx, 60);
      } else {
        ctx.fillStyle = 'rgba(150,170,200,0.55)';
        ctx.font = '800 12px ' + FONT;
        ctx.fillText('COMBO —', cx, 36);
      }

      /* 레벨 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(140,235,255,0.85)';
      ctx.font = '800 11px ' + FONT;
      ctx.fillText('LV ' + level, 396, 30);
      ctx.fillStyle = 'rgba(180,220,240,0.6)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText(pitches + '구', 396, 45);

      /* 아웃 카운트 */
      for (var i = 0; i < OUT_LIMIT; i++) {
        var ox = 414 + i * 19;
        var oy = 40;
        ctx.beginPath();
        ctx.arc(ox, oy, 6, 0, TAU);
        if (i < strikes) {
          ctx.fillStyle = C.red;
          ctx.shadowColor = 'rgba(255,84,112,0.9)';
          ctx.shadowBlur = 10;
          ctx.fill();
          ctx.shadowBlur = 0;
        } else {
          ctx.strokeStyle = 'rgba(255,120,140,0.5)';
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      }
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,120,140,0.8)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('OUT', 406, 76);

      /* 피버 바 */
      if (feverT > 0) {
        var fw = VW * (feverT / FEVER_TIME);
        var fg = ctx.createLinearGradient(0, 0, VW, 0);
        fg.addColorStop(0, '#ffd45c');
        fg.addColorStop(1, '#ff4fd8');
        ctx.fillStyle = fg;
        ctx.fillRect(0, HUD_H - 5, fw, 5);
        ctx.textAlign = 'right';
        ctx.fillStyle = C.gold;
        ctx.font = '900 10px ' + FONT;
        ctx.fillText('🔥 GRAND SLAM FEVER ×2', VW - 14, HUD_H - 11);
      } else {
        /* 피버 게이지 (PERFECT 연속 3) */
        for (var pi = 0; pi < 3; pi++) {
          var fx = VW / 2 - 34 + pi * 26;
          ctx.beginPath();
          ctx.arc(fx, HUD_H - 12, 5, 0, TAU);
          if (pi < perfectStreak) {
            ctx.fillStyle = C.gold;
            ctx.shadowColor = 'rgba(255,212,92,0.9)';
            ctx.shadowBlur = 10;
            ctx.fill();
            ctx.shadowBlur = 0;
          } else {
            ctx.strokeStyle = 'rgba(255,212,92,0.4)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      }
    }

    function drawPitchHint() {
      if (phase !== 'windup' || !pitch) { return; }
      var show = phaseT > windupDur * 0.32;
      if (!show) { return; }
      var a = clamp((phaseT - windupDur * 0.32) / 0.12, 0, 1);
      var k = pitch.kind;
      ctx.save();
      ctx.globalAlpha = a;
      var w = 96;
      var x = VW / 2 - w / 2;
      var y = 196;
      ctx.fillStyle = 'rgba(6,8,20,0.82)';
      roundRect(ctx, x, y, w, 30, 15);
      ctx.fill();
      ctx.strokeStyle = k.color;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = k.color;
      ctx.beginPath();
      ctx.arc(x + 17, y + 15, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#eef9ff';
      ctx.font = '800 13px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(k.name, x + 28, y + 20);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(160,190,220,0.85)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText(k.en, x + w - 10, y + 19);
      ctx.restore();
    }

    function drawSwingButton() {
      var y = 770;
      var w = 250;
      var h = 66;
      var x = VW / 2 - w / 2;
      var active = phase === 'flight';
      ctx.save();
      ctx.globalAlpha = 0.95;
      var g = ctx.createLinearGradient(x, y, x + w, y + h);
      if (active) {
        g.addColorStop(0, 'rgba(255,79,216,0.95)');
        g.addColorStop(1, 'rgba(255,154,60,0.95)');
      } else {
        g.addColorStop(0, 'rgba(90,40,120,0.55)');
        g.addColorStop(1, 'rgba(40,30,80,0.55)');
      }
      ctx.fillStyle = g;
      roundRect(ctx, x, y, w, h, h / 2);
      ctx.fill();
      ctx.strokeStyle = active ? 'rgba(255,220,255,0.9)' : 'rgba(160,140,200,0.4)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = active ? '#1a0614' : 'rgba(210,200,240,0.6)';
      ctx.font = '900 22px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('SWING!', VW / 2, y + 34);
      ctx.font = '700 10px ' + FONT;
      ctx.fillStyle = active ? 'rgba(40,10,30,0.75)' : 'rgba(180,170,210,0.45)';
      ctx.fillText('화면 탭 · SPACE', VW / 2, y + 52);
      ctx.restore();
    }

    function draw() {
      var sx = 0;
      var sy = 0;
      if (shakeT > 0) {
        var k = shakeT / 0.32;
        sx = (Math.random() * 2 - 1) * shakeMag * k * k;
        sy = (Math.random() * 2 - 1) * shakeMag * k * k;
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#05060f';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      ctx.save();
      ctx.translate(sx, sy);

      if (backdrop) { ctx.drawImage(backdrop, 0, 0); }

      /* 관중 반짝임 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < 26; i++) {
        var px = (i * 71 + 13) % VW;
        var py = 210 + ((i * 37) % 180);
        var a = 0.12 + Math.abs(Math.sin(tGlobal * 1.6 + i * 0.7)) * 0.35;
        ctx.globalAlpha = a;
        ctx.fillStyle = i % 3 === 0 ? C.pink : (i % 3 === 1 ? C.cyan : C.gold);
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      drawStrikeZone();
      drawPitcher();
      drawTiming();
      drawBatter();
      drawBall();
      drawHitFlies();
      drawRings();
      drawSparks();
      drawPitchHint();
      drawBanner();
      drawTexts();
      drawHUD();
      drawSwingButton();

      /* 펜스 플래시 */
      if (fenceFlash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fenceFlash * 0.5;
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, FENCE_Y + 6);
        ctx.quadraticCurveTo(VW / 2, FENCE_Y - 46, VW, FENCE_Y + 6);
        ctx.stroke();
        ctx.restore();
      }

      /* 피버 오버레이 */
      if (feverT > 0) {
        var fa = 0.06 + Math.sin(tGlobal * 6) * 0.02;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fg = ctx.createRadialGradient(VW / 2, VH * 0.6, 60, VW / 2, VH * 0.6, VW * 0.85);
        fg.addColorStop(0, 'rgba(255,212,92,0)');
        fg.addColorStop(1, 'rgba(255,160,40,' + fa.toFixed(3) + ')');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      /* 플래시 */
      if (flashT > 0) {
        var fa2 = flashA * (flashT / 0.3);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(' + flashColor + ',' + Math.max(0, fa2).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      ctx.restore();
    }

    /* ---------------- 4-15. 루프 ---------------- */
    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) { dt = 0.06; }
      if (dt < 0) { dt = 0; }
      fpsAcc += dt;
      fpsFrames++;
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsAcc = 0;
        fpsFrames = 0;
      }
      if (!paused) { update(dt); }
      else { tGlobal += dt * 0.2; }
      draw();
    }

    /* ---------------- 4-16. 입력 ---------------- */
    function onPointerDown(e) {
      if (e && e.button !== undefined && e.button > 0) { return; }
      if (paused) { return; }
      SFX.unlock();
      if (!started || over) { return; }
      doSwing();
      if (e && e.cancelable) { e.preventDefault(); }
    }

    function onKey(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (e.code === 'Space' || e.key === ' ' || e.code === 'ArrowDown' || e.key === 'Enter') {
        if (paused) { return; }
        SFX.unlock();
        if (!started || over) {
          if (!over) { startRun(); }
        } else {
          doSwing();
        }
        if (e.cancelable) { e.preventDefault(); }
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && !paused) {
        if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(true); }
        setPaused(true);
      }
    }

    /* ---------------- 4-17. 시작 / 일시정지 / 재시작 / 정리 ---------------- */
    function resetState() {
      score = 0;
      bestScore = (typeof A.getBest === 'function') ? (A.getBest() || 0) : 0;
      combo = 0;
      maxCombo = 0;
      perfectStreak = 0;
      strikes = 0;
      fouls = 0;
      pitches = 0;
      homers = 0;
      hits = 0;
      level = 1;
      feverT = 0;
      feverCount = 0;
      coinsEarned = 0;
      lastReported = -1;
      reportT = 0;
      shakeT = 0;
      flashT = 0;
      fenceFlash = 0;
      feverGlow = 0;
      ballTrail.length = 0;
      hitFlies.length = 0;
      sparks.length = 0;
      rings.length = 0;
      texts.length = 0;
      banners.length = 0;
      swingT = -1;
      swingUsed = false;
      batAngle = 0.62;
      batterLean = 0;
      phase = 'ready';
      phaseT = 0;
      pitch = null;
      over = false;
      paused = false;
    }

    function startRun() {
      resetState();
      started = true;
      startVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      lastTs = 0;
      SFX.unlock();
      addBanner('PLAY BALL!', '타이밍 링이 닫히면 스윙', C.cyan, 1.2);
      nextPitch();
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
      paused = false;
      startRun();
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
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
      pitch = null;
      sparks = []; rings = []; texts = []; banners = []; hitFlies = []; ballTrail = [];
    }

    /* ---------------- 4-18. 이벤트 · 시작 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      setPaused(false);
    });
    pauseRestartBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      restart();
    });
    pauseQuitBtn.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); } else if (typeof A.exit === 'function') { A.exit(); }
    });
    overRetry.addEventListener('click', function () { SFX.ui(); restart(); });
    overQuit.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); } else if (typeof A.exit === 'function') { A.exit(); }
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    resize();
    backdrop = buildBackdrop();
    startVeil.hidden = false;
    pauseVeil.hidden = true;
    overVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 4-19. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: restart,
      resize: resize,
      __qa: function () {
        return {
          started: started, paused: paused, over: over, phase: phase,
          score: score, combo: combo, maxCombo: maxCombo, strikes: strikes,
          fouls: fouls, pitches: pitches, homers: homers, hits: hits,
          level: level, fever: feverT, perfectStreak: perfectStreak,
          fps: Math.round(fpsAvg), best: (typeof A.getBest === 'function') ? (A.getBest() || 0) : bestScore,
          kind: pitch ? pitch.kind.id : null,
          banners: banners.length, bannerLife: banners.length ? +banners[0].life.toFixed(2) : -1,
        };
      },
      __qaStart: startRun,
      __qaSwingAt: function (remain) {
        /* remain(초) 만큼 남은 시점에 스윙한 것과 동일한 판정 */
        if (phase !== 'flight' || !pitch) { return { err: 'not-flight', phase: phase }; }
        swingUsed = true;
        swingT = 0;
        pitch.t = Math.max(0, pitch.flight - remain);
        var before = score;
        judge(remain);
        return { score: score, gain: score - before, combo: combo, strikes: strikes, phase: phase };
      },
      __qaPerfect: function () { return inst.__qaSwingAt(0); },
      __qaFever: function (v) { feverT = v === undefined ? FEVER_TIME : Number(v); perfectStreak = 3; },
      __qaLevel: function (v) { level = Math.max(1, Number(v) || 1); },
      __qaOver: function () { strikes = OUT_LIMIT; endRun(); },
      __qaNext: function () {
        if (phase === 'result') { phaseT = phaseWait; }
        return phase;
      },
      __qaStrike: function () { strikes = Math.min(OUT_LIMIT - 1, 2); return strikes; },
      __qaForce: function (kindId) {
        if (!pitch) { nextPitch(); }
        if (KIND_MAP[kindId]) { pitch.kind = KIND_MAP[kindId]; }
        releaseBall();
        return pitch.kind.id;
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 5. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'baseball-strike',
    name: '네온 스트라이크: 홈런 더비',
    icon: '\u26BE',
    genre: '스포츠',
    desc: '투수의 직구·커브·슬라이더·포크볼과 구속 변화를 읽고 홈플레이트 타이밍에 스윙하는 아케이드 야구. PERFECT 장타 · GOOD 안타 · FOUL 파울 판정, 콤보 배수, 3연속 장타 → 🔥 GRAND SLAM FEVER(10초 ×2). STRIKE 3개면 경기 종료 — 한 방의 쾌감을 노려보세요.',
    accents: ['#ffd45c', '#ff4fd8'],
    keywords: '야구 홈런 홈런더비 타격 스윙 배트 투수 직구 커브 슬라이더 포크볼 스포츠 아케이드 baseball homerun derby swing bat pitch strike arcade',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
