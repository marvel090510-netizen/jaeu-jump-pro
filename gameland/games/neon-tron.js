/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON LIGHT CYCLE — TRON ARENA BATTLE  (id: neon-tron)
 * ----------------------------------------------------------------------------
 *  v5.8 신작 1호 (95번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 눈부신 네온 레이저 궤적을 남기며 질주하는 라이트 사이클 아레나 배틀.
 *    · 3대의 스마트 AI 라이벌(전방 위험 회피 + 상대 진로 차단)과 대결한다.
 *      라이벌을 내 궤적·벽·장애물에 부딪히게 만들어 격파한다.
 *    · 조작 : 스와이프 · 하단 4방향 D-패드 · 방향키/WASD
 *             180도 즉각 역주행은 자폭 방지 가드로 무시된다.
 *    · ⚡ BOOST : 일시 가속(게이지 소모). 길게 누르면 계속 가속.
 *    · ⚡ 에너지 코어 획득 → HYPER PHASE FEVER 6초
 *              (점수 2배 + 적 궤적 통과 무적!)
 *    · 점수 : 생존 시간 + AI 격파 보너스 + 라운드 클리어 보너스.
 *    · 라운드 클리어마다 AI 속도 상승 · 장애물 블록 추가 (무한 라운드, 15+)
 *    · 하트 3개 — 충돌 시 라운드 재시작, 하트 0 → 최종 게임 오버.
 *    · 40초가 지나면 SUDDEN DEATH — 아레나가 안쪽으로 조여온다.
 *
 *  연출
 *    · 네온 그리드 아레나 · 글로우 트레일 · 부스트 불꽃 · 폭발 파티클/링 ·
 *      화면 흔들림 · 피버 골드 비네트 · 서든 데스 경고
 *    · WebAudio 엔진 윙윙 · 부스트 웅 · 회전 틱 · AI 격파 폭발 · 피버 차임 ·
 *      라운드 클리어 팡파르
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

  var HUD_H = 118;
  var ARENA_X = 20;
  var ARENA_Y = 134;
  var CELL = 10;
  var GW = 44;
  var GH = 47;
  var ARENA_W = GW * CELL;          /* 440 */
  var ARENA_H = GH * CELL;          /* 470 */
  var ARENA_R = ARENA_X + ARENA_W;   /* 460 */
  var ARENA_B = ARENA_Y + ARENA_H;   /* 604 */

  var DX = [0, 1, 0, -1];            /* 0 up · 1 right · 2 down · 3 left */
  var DY = [-1, 0, 1, 0];
  var DIR_NAME = ['up', 'right', 'down', 'left'];

  var FEVER_TIME = 6;
  var SUDDEN_AT = 40;
  var SHRINK_EVERY = 3.0;
  var KILL_BONUS = 320;
  var KILL_BONUS_AI = 170;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#04060f', bg1: '#070d21', bg2: '#0d0a24',
    cyan: '#3ee7ff', pink: '#ff56d1', green: '#5affc8', gold: '#ffd166',
    violet: '#c9a7ff', red: '#ff5468', ink: '#eef7ff', dim: '#5d6d92',
    steel: '#7d8cb2'
  };
  var CYCLE_COLORS = [C.cyan, C.pink, C.green, C.gold];

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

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

  function hexA(hex, a) {
    var h = String(hex || '#3ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function cellX(cx) { return ARENA_X + cx * CELL + CELL / 2; }
  function cellY(cy) { return ARENA_Y + cy * CELL + CELL / 2; }
  function toCX(x) { return Math.floor((x - ARENA_X) / CELL); }
  function toCY(y) { return Math.floor((y - ARENA_Y) / CELL); }

  /* ==========================================================================
   * 1. WebAudio 신스 — 엔진 윙윙 · 부스트 · 회전 틱 · 폭발 · 피버 · 팡파르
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
      var peak = o.gain == null ? 0.12 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      var filt = c.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = o.cut || 4200;
      osc.connect(filt); filt.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }
    function noise(dur, gain, freq, delay) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.5);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(freq || 2200, t0);
      f.frequency.exponentialRampToValueAtTime(180, t0 + dur);
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.16), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try {
          if (ctx && ctx.state !== 'closed') { ctx.close(); }
        } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      turn: function () { tone({ freq: 1500, dur: 0.035, type: 'square', gain: 0.055, cut: 5200 }); },
      boost: function () { tone({ freq: 150, to: 640, dur: 0.28, type: 'sawtooth', gain: 0.075, cut: 1700 }); },
      boostEnd: function () { tone({ freq: 520, to: 210, dur: 0.16, type: 'sawtooth', gain: 0.05, cut: 1400 }); },
      engine: function (pitch) {
        tone({ freq: 62 + pitch * 26, dur: 0.2, type: 'sawtooth', gain: 0.05, cut: 420 });
        tone({ freq: 124 + pitch * 52, dur: 0.16, type: 'triangle', gain: 0.03, cut: 900 });
      },
      core: function () {
        [880, 1174, 1568].forEach(function (f, i) { tone({ freq: f, dur: 0.1, type: 'triangle', gain: 0.09, delay: i * 0.055 }); });
      },
      fever: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.14, type: 'sawtooth', gain: 0.08, delay: i * 0.06, cut: 3600 });
        });
      },
      crash: function () {
        noise(0.34, 0.19, 2600);
        tone({ freq: 190, to: 52, dur: 0.32, type: 'sawtooth', gain: 0.11, cut: 1200 });
      },
      kill: function () {
        noise(0.22, 0.14, 3200);
        [392, 523, 784, 1046].forEach(function (f, i) { tone({ freq: f, dur: 0.11, type: 'square', gain: 0.075, delay: i * 0.045 }); });
      },
      clear: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.1, delay: i * 0.075 });
        });
      },
      sudden: function () {
        noise(0.18, 0.12, 900);
        tone({ freq: 300, to: 150, dur: 0.3, type: 'sawtooth', gain: 0.08, cut: 900 });
      },
      over: function () {
        [440, 370, 311, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'sawtooth', gain: 0.1, delay: i * 0.12, cut: 1800 });
        });
      },
      ui: function () { tone({ freq: 820, dur: 0.05, type: 'square', gain: 0.07 }); }
    };
  }

  /* ==========================================================================
   * 2. 허브 카드 프리뷰 — 두 대의 사이클이 궤적을 남기고 부딪힌다
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) / 1000;
    var bg = c2.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#04060f');
    bg.addColorStop(0.6, '#081027');
    bg.addColorStop(1, '#140a26');
    c2.fillStyle = bg;
    c2.fillRect(0, 0, w, h);

    /* 별 */
    for (var i = 0; i < 22; i++) {
      var sx = ((i * 83 + 17) % 100) / 100 * w;
      var sy = ((i * 47 + 11) % 58) / 58 * h;
      var tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.2 + i * 0.7));
      c2.fillStyle = 'rgba(200,250,255,' + (0.2 * tw).toFixed(3) + ')';
      c2.fillRect(sx, sy, 1.5, 1.5);
    }

    /* 아레나 바닥 */
    var ax = w * 0.08, ay = h * 0.16, aw = w * 0.84, ah = h * 0.66;
    c2.fillStyle = 'rgba(8,16,38,0.92)';
    c2.fillRect(ax, ay, aw, ah);
    c2.strokeStyle = 'rgba(62,231,255,0.30)';
    c2.lineWidth = 1;
    for (var gx = 0; gx <= 8; gx++) {
      c2.globalAlpha = 0.22;
      c2.beginPath(); c2.moveTo(ax + gx / 8 * aw, ay); c2.lineTo(ax + gx / 8 * aw, ay + ah); c2.stroke();
      c2.beginPath(); c2.moveTo(ax, ay + gx / 8 * ah); c2.lineTo(ax + aw, ay + gx / 8 * ah); c2.stroke();
    }
    c2.globalAlpha = 1;
    c2.strokeStyle = 'rgba(62,231,255,0.72)';
    c2.lineWidth = 2;
    c2.strokeRect(ax + 0.5, ay + 0.5, aw - 1, ah - 1);

    /* 두 사이클 궤적 — 서로를 향해 꺾이며 교차 */
    var seq = Math.floor(t * 1.6) % 4;
    var pts = [
      [{ x: 0.16, y: 0.78 }, { x: 0.16, y: 0.40 }, { x: 0.56, y: 0.40 }, { x: 0.56, y: 0.66 }],
      [{ x: 0.84, y: 0.24 }, { x: 0.84, y: 0.58 }, { x: 0.44, y: 0.58 }, { x: 0.44, y: 0.32 }],
      [{ x: 0.16, y: 0.78 }, { x: 0.36, y: 0.78 }, { x: 0.36, y: 0.28 }, { x: 0.72, y: 0.28 }],
      [{ x: 0.84, y: 0.24 }, { x: 0.60, y: 0.24 }, { x: 0.60, y: 0.74 }, { x: 0.26, y: 0.74 }]
    ];
    var prog = (t * 0.62) % 1;
    function drawTrail(p, col) {
      var total = 0, lens = [];
      for (var k = 1; k < p.length; k++) {
        var d = Math.hypot((p[k].x - p[k - 1].x) * aw, (p[k].y - p[k - 1].y) * ah);
        lens.push(d); total += d;
      }
      var want = total * (0.30 + 0.70 * prog);
      var cx = p[0].x, cy = p[0].y;
      c2.strokeStyle = hexA(col, 0.28);
      c2.lineWidth = 6;
      c2.lineCap = 'round';
      c2.beginPath();
      c2.moveTo(ax + cx * aw, ay + cy * ah);
      var done = 0;
      for (var k2 = 1; k2 < p.length; k2++) {
        var seg = lens[k2 - 1];
        var take = Math.min(seg, Math.max(0, want - done));
        var kk = seg > 0 ? take / seg : 0;
        var nx = lerp(p[k2 - 1].x, p[k2].x, kk), ny = lerp(p[k2 - 1].y, p[k2].y, kk);
        c2.lineTo(ax + nx * aw, ay + ny * ah);
        cx = nx; cy = ny;
        done += seg;
        if (done >= want) { break; }
      }
      c2.stroke();
      c2.strokeStyle = hexA(col, 0.95);
      c2.lineWidth = 1.6;
      c2.stroke();
      /* 머리 */
      c2.fillStyle = '#ffffff';
      c2.beginPath(); c2.arc(ax + cx * aw, ay + cy * ah, 2.6, 0, TAU); c2.fill();
      c2.fillStyle = hexA(col, 0.9);
      c2.beginPath(); c2.arc(ax + cx * aw, ay + cy * ah, 4.6, 0, TAU); c2.fill();
    }
    drawTrail(pts[seq], C.cyan);
    drawTrail(pts[(seq + 1) % 4], C.pink);

    /* 에너지 코어 */
    var cr = 4 + Math.sin(t * 3) * 1.2;
    var ccx = ax + aw * 0.5, ccy = ay + ah * 0.5;
    c2.strokeStyle = 'rgba(255,209,102,0.85)';
    c2.lineWidth = 1.6;
    c2.beginPath(); c2.arc(ccx, ccy, cr + 3, 0, TAU); c2.stroke();
    c2.fillStyle = '#fff3c4';
    c2.beginPath(); c2.arc(ccx, ccy, cr * 0.55, 0, TAU); c2.fill();

    /* 상단 HUD 라인 */
    c2.fillStyle = 'rgba(62,231,255,0.75)';
    c2.fillRect(ax, ay - 7, aw * 0.52, 2);
    c2.fillStyle = 'rgba(255,86,209,0.6)';
    c2.fillRect(ax, ay - 7 + 4, aw * 0.24, 1.4);
  }

  /* ==========================================================================
   * 3. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.ntr-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.ntr-host [hidden]{display:none !important;}',
      '.ntr-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.ntr-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;background:radial-gradient(120% 90% at 50% 0%,rgba(62,231,255,0.17),rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));}',
      '.ntr-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(10,20,44,0.97),rgba(6,8,20,0.99));',
      'border:1.5px solid rgba(62,231,255,0.4);box-shadow:0 0 38px rgba(62,231,255,0.15),0 0 76px rgba(255,86,209,0.12);}',
      '.ntr-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(255,86,209,0.85));}',
      '.ntr-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ntr-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#8fd7ff;opacity:0.9;}',
      '.ntr-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#cfe6f5;}',
      '.ntr-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#aec6db;}',
      '.ntr-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.ntr-rules b{color:#ffd166;font-weight:700;flex:0 0 46px;}',
      '.ntr-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04121c;cursor:pointer;',
      'background:linear-gradient(90deg,#3ee7ff,#c9a7ff 58%,#ff56d1);box-shadow:0 6px 24px rgba(62,231,255,0.26);}',
      '.ntr-btn:active{transform:scale(0.965);}',
      '.ntr-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(62,231,255,0.36);',
      'background:rgba(62,231,255,0.08);color:#cdf4ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.ntr-btn2:active{transform:scale(0.97);}',
      '.ntr-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#7f9fb3;}',
      '.ntr-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.ntr-stat{padding:9px 6px;border-radius:12px;background:rgba(62,231,255,0.07);border:1px solid rgba(62,231,255,0.2);}',
      '.ntr-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#8fc7e0;}',
      '.ntr-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.ntr-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#d8f8ff;}',
      '.ntr-over-title.hot{background:linear-gradient(90deg,#3ee7ff,#ffd166,#ff56d1);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ntr-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(62,231,255,0.44);}',
      '.ntr-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.ntr-veil{padding:6px;}',
      '.ntr-card{padding:10px 13px 8px;border-radius:16px;}',
      '.ntr-ico{font-size:25px;}',
      '.ntr-title{font-size:18px;}',
      '.ntr-sub{font-size:8px;letter-spacing:1.4px;}',
      '.ntr-desc{display:none;}',
      '.ntr-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.ntr-rules li{margin-bottom:0;}',
      '.ntr-rules b{flex:0 0 40px;}',
      '.ntr-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.ntr-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.ntr-note{display:none;}',
      '.ntr-stats{gap:5px;margin-top:8px;}',
      '.ntr-stat{padding:5px 4px;}',
      '.ntr-stat span{font-size:8.5px;}',
      '.ntr-stat strong{font-size:15px;}',
      '.ntr-over-title{font-size:17px;}',
      '.ntr-scoreline{margin-top:4px;font-size:19px;}',
      '.ntr-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-ntr-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'ntr-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'ntr-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'ntr-veil');
    var startCard = el('div', 'ntr-card');
    startCard.appendChild(el('div', 'ntr-ico', '\u26A1'));
    startCard.appendChild(el('div', 'ntr-title', '네온 라이트 사이클'));
    startCard.appendChild(el('div', 'ntr-sub', 'TRON LIGHT CYCLE · ARENA BATTLE'));
    startCard.appendChild(el('div', 'ntr-desc',
      '네온 레이저 궤적을 남기며 질주하세요. 3대의 AI 라이벌을 내 궤적과 벽에 ' +
      '부딪히게 만들어 격파하면 라운드 클리어!'));
    var rules = el('ul', 'ntr-rules');
    [
      ['조작', '스와이프 · D-패드 · 방향키'],
      ['부스트', '⚡ BOOST 길게 눌러 가속'],
      ['코어', '획득 → 6초 HYPER PHASE'],
      ['피버', '점수 2배 + 적 궤적 무적'],
      ['하트', '3개 · 충돌 시 라운드 재시작']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'ntr-btn', '\u26A1 트론 배틀 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'ntr-note', '무한 라운드 · 40초 뒤 서든 데스 · AI는 라운드마다 빨라집니다'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'ntr-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'ntr-card');
    pauseCard.appendChild(el('div', 'ntr-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'ntr-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'ntr-desc', '아레나가 잠시 멈췄습니다. 준비되면 다시 질주하세요.'));
    var resumeBtn = el('button', 'ntr-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'ntr-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'ntr-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'ntr-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'ntr-card gm-result-card');
    overCard.appendChild(el('div', 'ntr-ico', '\u26A1'));
    var overTitle = el('div', 'ntr-over-title hot', 'GAME OVER');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'ntr-sub', 'NEON LIGHT CYCLE · ARENA BATTLE'));
    var overScoreLine = el('div', 'ntr-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'ntr-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['ROUND', 'round'], ['AI KILLS', 'kills']].forEach(function (d) {
      var st = el('div', 'ntr-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'ntr-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'ntr-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'ntr-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';              /* ready | play | respawn | clear | over */

    var score = 0;
    var bestScore = 0;
    var hearts = 3;
    var round = 1;
    var roundT = 0;
    var feverT = 0;
    var killCount = 0;
    var roundKills = 0;
    var respawnT = 0;
    var clearT = 0;
    var clearBonus = 0;
    var shrinkRing = 0;
    var shrinkT = SHRINK_EVERY;
    var sudden = false;

    var occ = new Uint8Array(GW * GH);
    var blocks = [];
    var cycles = [];
    var cores = [];
    var coreSpawnT = 1.2;
    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var stars = [];
    var sparks = [];

    var boostHeld = false;
    var boostPointers = {};
    var padRects = {};
    var padPressed = {};
    var swipe = null;

    var tGlobal = 0;
    var crashLog = [];
    var lastTs = 0;
    var fpsAvg = 60, fpsFrames = 0, fpsAcc = 0;
    var lastReported = -1, reportT = 0, pendingScore = -1;
    var engineT = 0;

    var shakeT = 0, shakeDur = 0.3, shakeMag = 0;
    var flashT = 0, flashDur = 0.4, flashA = 0, flashCol = '62,231,255';
    var backdrop = null;
    var arenaCache = null, blockCache = null, arenaCacheDirty = true, blockDirty = true;

    /* ---------------- 3-6. 레이아웃 · 좌표 ---------------- */
    function resize() {
      var box = host.getBoundingClientRect();
      var W = Math.max(120, Math.floor(box.width || VW));
      var H = Math.max(200, Math.floor(box.height || VH));
      var scale = Math.min(W / VW, H / VH);
      var cssW = Math.floor(VW * scale);
      var cssH = Math.floor(VH * scale);
      var dprCap = (Number(A.multiPlayers) || 1) >= 3 ? 1.25 : MAX_DPR;
      var dpr = Math.min(dprCap, window.devicePixelRatio || 1);
      if (cssW < 300) { dpr = Math.min(dpr, 1.3); }
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.imageSmoothingEnabled = true;
      computePads();
    }

    function computePads() {
      var bw = 70, bh = 54;
      var cx = 148;
      padRects.up = { x: cx - bw / 2, y: 646, w: bw, h: bh };
      padRects.left = { x: cx - bw / 2 - 80, y: 708, w: bw, h: bh };
      padRects.right = { x: cx + bw / 2 + 10, y: 708, w: bw, h: bh };
      padRects.down = { x: cx - bw / 2, y: 770, w: bw, h: bh };
      padRects.boost = { x: 292, y: 672, w: 158, h: 128 };
    }

    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (clientX - r.left) / Math.max(1, r.width) * VW,
        y: (clientY - r.top) / Math.max(1, r.height) * VH
      };
    }

    function inRect(p, r) {
      return !!r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    }

    /* ---------------- 3-7. 배경 ---------------- */
    function buildBackdrop() {
      var c = document.createElement('canvas');
      c.width = VW;
      c.height = VH;
      var g = c.getContext('2d');
      var grad = g.createLinearGradient(0, 0, 0, VH);
      grad.addColorStop(0, '#04060f');
      grad.addColorStop(0.35, '#070d21');
      grad.addColorStop(0.72, '#090b1e');
      grad.addColorStop(1, '#0d0a24');
      g.fillStyle = grad;
      g.fillRect(0, 0, VW, VH);

      /* 성운 */
      var neb = g.createRadialGradient(VW * 0.16, VH * 0.20, 10, VW * 0.16, VH * 0.20, 280);
      neb.addColorStop(0, 'rgba(62,231,255,0.16)');
      neb.addColorStop(1, 'rgba(62,231,255,0)');
      g.fillStyle = neb;
      g.fillRect(0, 0, VW, VH);
      var neb2 = g.createRadialGradient(VW * 0.88, VH * 0.42, 10, VW * 0.88, VH * 0.42, 260);
      neb2.addColorStop(0, 'rgba(255,86,209,0.14)');
      neb2.addColorStop(1, 'rgba(255,86,209,0)');
      g.fillStyle = neb2;
      g.fillRect(0, 0, VW, VH);
      return c;
    }

    function initStars() {
      stars = [];
      for (var i = 0; i < 54; i++) {
        stars.push({
          x: rand(4, VW - 4), y: rand(HUD_H + 4, VH - 10),
          r: rand(0.7, 1.9), s: rand(0.6, 2.2), p: rand(0, TAU),
          col: Math.random() < 0.3 ? 'rgba(255,86,209,' : 'rgba(190,244,255,'
        });
      }
    }

    /* ---------------- 3-8. 아레나 그리드 ---------------- */
    function occAt(cx, cy) {
      if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) { return 5; }
      return occ[cy * GW + cx];
    }
    function mark(cx, cy, v) {
      if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) { return; }
      occ[cy * GW + cx] = v;
    }
    function freeCell(cx, cy) {
      if (cx < 1 || cy < 1 || cx >= GW - 1 || cy >= GH - 1) { return false; }
      return occ[cy * GW + cx] === 0;
    }

    function buildBlocks() {
      var want = Math.min(15, Math.max(0, (round - 1) * 2));
      var placed = 0, guard = 0;
      while (placed < want && guard++ < 400) {
        var horizontal = Math.random() < 0.5;
        var len = randi(1, 3);
        var cx = randi(4, GW - 5);
        var cy = randi(4, GH - 5);
        var ok = true;
        for (var k = 0; k < len; k++) {
          var tx = cx + (horizontal ? k : 0);
          var ty = cy + (horizontal ? 0 : k);
          if (!freeCell(tx, ty)) { ok = false; break; }
          /* 스폰 경로 근처는 비워 둔다 */
          for (var s = 0; s < SPAWNS.length; s++) {
            var sp = SPAWNS[s];
            if (Math.abs(tx - sp.cx) < 5 && Math.abs(ty - sp.cy) < 5) { ok = false; break; }
          }
          if (!ok) { break; }
          /* 아직 블록이 아닌 셀 */
          if (occAt(tx, ty) !== 0) { ok = false; break; }
        }
        if (!ok) { continue; }
        for (var k2 = 0; k2 < len; k2++) {
          var bx = cx + (horizontal ? k2 : 0);
          var by = cy + (horizontal ? 0 : k2);
          mark(bx, by, 5);
          blocks.push({ cx: bx, cy: by });
        }
        placed++;
      }
    }

    /* ---------------- 3-9. 사이클 스폰 ---------------- */
    var SPAWNS = [
      { cx: 10, cy: GH - 8, dir: 0 },          /* 플레이어 · 좌하단 ↑ */
      { cx: GW - 11, cy: 7, dir: 2 },          /* AI1 · 우상단 ↓ */
      { cx: 6, cy: 9, dir: 1 },                /* AI2 · 좌상단 → */
      { cx: GW - 7, cy: GH - 10, dir: 3 }      /* AI3 · 우하단 ← */
    ];
    var AI_NAMES = ['RIVAL-A', 'RIVAL-B', 'RIVAL-C'];
    var AI_AGGRO = [0.55, 0.8, 0.35];

    function makeCycle(i, sp) {
      var base = i === 0 ? 104 : Math.min(148, 84 + round * 2.6);
      var cyc = {
        i: i,
        idx: i + 1,
        ai: i > 0,
        name: i === 0 ? 'YOU' : AI_NAMES[i - 1],
        aggro: i === 0 ? 0 : AI_AGGRO[i - 1],
        x: cellX(sp.cx),
        y: cellY(sp.cy),
        dir: sp.dir,
        baseSpeed: base,
        speed: base,
        alive: true,
        boost: 0,
        boostMeter: 1,
        turnCd: 0,
        thinkT: 0.08,
        color: CYCLE_COLORS[i],
        path: [{ x: cellX(sp.cx), y: cellY(sp.cy) }],
        dieX: 0, dieY: 0,
        trailT: 0
      };
      return cyc;
    }

    function spawnAll() {
      occ = new Uint8Array(GW * GH);
      blocks = [];
      blockDirty = true;
      buildBlocks();
      cycles = [];
      for (var i = 0; i < SPAWNS.length; i++) {
        var c = makeCycle(i, SPAWNS[i]);
        cycles.push(c);
        mark(SPAWNS[i].cx, SPAWNS[i].cy, c.idx);
      }
      cores = [];
      coreSpawnT = 1.0;
      spawnCore();
    }

    function spawnCore() {
      if (phase === 'over') { return; }
      for (var tries = 0; tries < 90; tries++) {
        var cx = randi(3, GW - 4);
        var cy = randi(3, GH - 4);
        if (occAt(cx, cy) !== 0) { continue; }
        var x = cellX(cx), y = cellY(cy);
        var far = true;
        for (var i = 0; i < cycles.length; i++) {
          if (!cycles[i].alive) { continue; }
          if (dist(x, y, cycles[i].x, cycles[i].y) < 78) { far = false; break; }
        }
        if (!far) { continue; }
        cores.push({ x: x, y: y, t: 0, pulse: rand(0, TAU) });
        coreSpawnT = 4.5;
        return;
      }
      coreSpawnT = 1.4;
    }

    function resetArena() {
      boostHeld = false;
      boostPointers = {};
      padPressed = {};
      feverT = 0;
      roundT = 0;
      shrinkRing = 0;
      shrinkT = SHRINK_EVERY;
      sudden = false;
      roundKills = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      spawnAll();
      phase = 'play';
    }

    /* ---------------- 3-10. 이펙트 ---------------- */
    function addPart(x, y, vx, vy, col, ttl, size, grav, shape) {
      if (parts.length > 420) { parts.shift(); }
      parts.push({
        x: x, y: y, vx: vx, vy: vy, life: 0, ttl: ttl || 0.6,
        col: col || C.cyan, size: size || 2.4,
        grav: grav == null ? 30 : grav, shape: shape || 'dot', rot: rand(0, TAU),
        spin: rand(-6, 6)
      });
    }
    function burst(x, y, n, col, power) {
      for (var i = 0; i < n; i++) {
        var a = rand(0, TAU);
        var sp = rand(50, power || 230);
        addPart(x, y, Math.cos(a) * sp, Math.sin(a) * sp, col, rand(0.35, 0.95), rand(1.4, 3.6), 60, Math.random() < 0.3 ? 'spark' : 'dot');
      }
    }
    function addRing(x, y, r0, r1, col, ttl, w) {
      if (rings.length > 26) { rings.shift(); }
      rings.push({ x: x, y: y, r0: r0, r1: r1, life: 0, ttl: ttl || 0.5, col: col || C.cyan, w: w || 2.4 });
    }
    function addText(txt, x, y, col, life, size) {
      if (texts.length > 26) { texts.shift(); }
      texts.push({ txt: txt, x: x, y: y, col: col || '#eaffff', life: 0, ttl: life || 0.9, size: size || 13 });
    }
    function addBanner(kick, sub, col, life) {
      banners.length = 0;
      banners.push({ kick: kick, sub: sub || '', col: col || C.cyan, life: 0, ttl: life || 1.8 });
    }
    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag);
      shakeDur = Math.max(shakeDur, dur || 0.26);
      shakeT = shakeDur;
    }
    function flash(col, a, dur) {
      flashCol = col; flashA = a; flashDur = dur || 0.3; flashT = flashDur;
    }
    function updateFx(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.ttl) { parts.splice(i, 1); continue; }
        p.vy += p.grav * dt;
        p.vx *= Math.pow(0.9, dt * 60);
        p.vy *= Math.pow(0.93, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
      }
      for (var j = rings.length - 1; j >= 0; j--) {
        rings[j].life += dt;
        if (rings[j].life >= rings[j].ttl) { rings.splice(j, 1); }
      }
      for (var k = texts.length - 1; k >= 0; k--) {
        texts[k].life += dt;
        texts[k].y -= 26 * dt;
        if (texts[k].life >= texts[k].ttl) { texts.splice(k, 1); }
      }
      for (var b = banners.length - 1; b >= 0; b--) {
        banners[b].life += dt;
        if (banners[b].life >= banners[b].ttl) { banners.splice(b, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      for (var s = sparks.length - 1; s >= 0; s--) {
        sparks[s].life += dt;
        if (sparks[s].life >= sparks[s].ttl) { sparks.splice(s, 1); }
      }
    }

    /* ---------------- 3-11. 피버 · 코어 ---------------- */
    function startFever(sec) {
      feverT = Math.max(feverT, sec || FEVER_TIME);
      addBanner('HYPER PHASE', '적 궤적 통과 무적 · 점수 2배', C.gold, 1.9);
      flash('255,209,102', 0.18, 0.32);
      shake(6, 0.3);
      SFX.fever();
      for (var i = 0; i < 26; i++) {
        var a = rand(0, TAU);
        addPart(cycles[0].x, cycles[0].y, Math.cos(a) * rand(60, 220), Math.sin(a) * rand(60, 220), C.gold, rand(0.4, 0.9), rand(1.6, 3.4), 40, 'spark');
      }
    }

    function updateCores(dt) {
      for (var i = cores.length - 1; i >= 0; i--) {
        cores[i].t += dt;
      }
      if (coreSpawnT > 0) { coreSpawnT -= dt; }
      if (cores.length < 1 && coreSpawnT <= 0) { spawnCore(); }
      var p = cycles[0];
      if (p && p.alive) {
        for (var k = cores.length - 1; k >= 0; k--) {
          var core = cores[k];
          if (dist(p.x, p.y, core.x, core.y) < 15) {
            cores.splice(k, 1);
            score += feverT > 0 ? 240 : 120;
            addText('+' + (feverT > 0 ? 240 : 120), core.x, core.y - 8, C.gold, 0.95, 14);
            addRing(core.x, core.y, 4, 34, C.gold, 0.55, 3);
            burst(core.x, core.y, 20, C.gold, 190);
            SFX.core();
            startFever(FEVER_TIME);
            coreSpawnT = 3.2;
          }
        }
      }
    }

    /* ---------------- 3-12. 충돌 · 격파 ---------------- */
    function explodeAt(x, y, col) {
      burst(x, y, 30, col, 280);
      burst(x, y, 12, '#ffffff', 190);
      addRing(x, y, 5, 62, col, 0.5, 3.4);
      addRing(x, y, 5, 40, '#ffffff', 0.34, 2);
      shake(9, 0.34);
      flash('255,255,255', 0.10, 0.18);
    }

    function crashCycle(c, reason, killer) {
      if (!c || !c.alive) { return; }
      crashLog.push({ reason: reason, idx: c.i, cx: toCX(c.x), cy: toCY(c.y), t: Number(tGlobal.toFixed(2)) });
      if (crashLog.length > 12) { crashLog.shift(); }
      c.alive = false;
      c.dieX = c.x;
      c.dieY = c.y;
      c.path.push({ x: c.x, y: c.y });
      explodeAt(c.x, c.y, c.color);
      SFX.crash();
      if (c.ai) {
        killCount++;
        roundKills++;
        var bonus = (killer === 0 ? KILL_BONUS : KILL_BONUS_AI) * (feverT > 0 ? 2 : 1);
        score += bonus;
        addText('+' + fmt(bonus) + (killer === 0 ? ' AI DOWN' : ' RIVAL DOWN'), c.x, c.y - 14, c.color, 1.2, 14);
        addBanner(c.name + ' 격파!', '+' + fmt(bonus) + '점', c.color, 1.5);
        SFX.kill();
        var alive = 0;
        for (var i = 1; i < cycles.length; i++) { if (cycles[i].alive) { alive++; } }
        if (alive === 0 && phase === 'play') { roundClear(); }
      } else {
        addText('CRASH!', c.x, c.y - 16, C.red, 1.2, 15);
        playerCrash();
      }
    }

    function playerCrash() {
      if (phase !== 'play') { return; }
      hearts = Math.max(0, hearts - 1);
      feverT = 0;
      shake(13, 0.5);
      flash('255,84,104', 0.20, 0.38);
      if (hearts <= 0) {
        endRun();
        return;
      }
      phase = 'respawn';
      respawnT = 1.5;
      addBanner('충돌!', '하트 ' + hearts + '개 남음 · 라운드 재시작', C.red, 1.6);
      SFX.sudden();
    }

    function roundClear() {
      phase = 'clear';
      clearT = 2.6;
      clearBonus = 480 + round * 130 + hearts * 90;
      score += clearBonus;
      addBanner('ROUND ' + round + ' CLEAR', '+' + fmt(clearBonus) + '점 · 다음 라운드 준비', C.green, 2.4);
      flash('90,255,200', 0.18, 0.42);
      SFX.clear();
      for (var i = 0; i < 3; i++) {
        addRing(cellX(GW / 2), cellY(GH / 2), 10, 200 + i * 40, C.green, 0.9 + i * 0.2, 2.2);
      }
      for (var k = 0; k < 34; k++) {
        addPart(cellX(GW / 2) + rand(-120, 120), cellY(GH / 2) + rand(-120, 120), rand(-40, 40), rand(-160, -40), C.green, rand(0.6, 1.3), rand(1.5, 3), 60, 'spark');
      }
    }

    function endRun() {
      if (phase === 'over') { return; }
      phase = 'over';
      over = true;
      addBanner('GAME OVER', '최종 ' + fmt(score) + '점', C.pink, 2.2);
      flash('255,86,209', 0.19, 0.42);
      SFX.over();
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.round.textContent = String(round);
      overRefs.kills.textContent = String(killCount);
      overNote.textContent = '라운드 ' + round + ' · AI ' + killCount + '대 격파 · 최고 ' + fmt(Math.max(bestScore, score)) + '점';
      overVeil.hidden = false;
      reportScore(true);
      try { if (typeof A.addPlay === 'function') { A.addPlay(); } } catch (e) { }
    }

    /* ---------------- 3-13. 이동 · AI ---------------- */
    function clearance(cx, cy, dir, max) {
      var n = 0;
      for (var k = 1; k <= max; k++) {
        var nx = cx + DX[dir] * k;
        var ny = cy + DY[dir] * k;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) { return n; }
        if (occ[ny * GW + nx] !== 0) { return n; }
        n++;
      }
      return n;
    }

    function headCell(c) { return { cx: toCX(c.x), cy: toCY(c.y) }; }

    function aiThink(c) {
      var h = headCell(c);
      var straight = clearance(h.cx, h.cy, c.dir, 30);
      if (straight > 4) {
        c.thinkT = rand(0.05, 0.11);
        /* 가끔만 차단 시도 — 매번 꺾으면 제자리에서 맴돈다 */
        if (Math.random() > 0.3 + c.aggro * 0.55) { return; }
      }
      var left = (c.dir + 3) % 4;
      var right = (c.dir + 1) % 4;
      var opts = [];
      var cand = [c.dir, left, right];
      var player = cycles[0];
      for (var i = 0; i < cand.length; i++) {
        var d = cand[i];
        var cl = clearance(h.cx, h.cy, d, 24);
        if (d === c.dir && cl < 2) { cl = 0; }
        if (d !== c.dir && cl < 2) { continue; }
        var sc = cl;
        if (d === c.dir) { sc += 1.4; }
        /* 상대 진로 차단 — 플레이어가 앞쪽 사선에 있으면 그쪽으로 꺾는다 */
        if (d !== c.dir && player && player.alive) {
          var ph = headCell(player);
          var sameRow = Math.abs(ph.cy - h.cy) <= 1;
          var sameCol = Math.abs(ph.cx - h.cx) <= 1;
          var towardX = (DX[d] > 0 && ph.cx > h.cx) || (DX[d] < 0 && ph.cx < h.cx);
          var towardY = (DY[d] > 0 && ph.cy > h.cy) || (DY[d] < 0 && ph.cy < h.cy);
          if ((sameRow && towardX) || (sameCol && towardY)) {
            var pd = Math.abs(ph.cx - h.cx) + Math.abs(ph.cy - h.cy);
            if (pd < 15) { sc += (7 + c.aggro * 10) * (1 - pd / 18); }
          }
          if (Math.abs(ph.cx - h.cx) + Math.abs(ph.cy - h.cy) < 7 && cl > 3) { sc += 2.5 * c.aggro; }
        }
        /* 다른 사이클 머리가 코앞에서 다가오면 회피 */
        for (var j = 0; j < cycles.length; j++) {
          var o = cycles[j];
          if (o === c || !o.alive) { continue; }
          var oh = headCell(o);
          for (var k2 = 1; k2 <= 3; k2++) {
            if (oh.cx === h.cx + DX[d] * k2 && oh.cy === h.cy + DY[d] * k2) { sc -= 7; break; }
          }
        }
        sc += rand(-0.9, 0.9);
        opts.push({ d: d, sc: sc, cl: cl });
      }
      if (!opts.length) { c.turnCd = 0; return; }
      opts.sort(function (a, b) { return b.sc - a.sc; });
      var pick = opts[0];
      if (pick.d !== c.dir && c.turnCd <= 0) {
        c.path.push({ x: c.x, y: c.y });
        c.dir = pick.d;
        c.turnCd = 0.24;
        SFX.turn();
      }
      c.thinkT = rand(0.05, 0.11);
    }

    function stepCycle(c, dt) {
      if (!c.alive) { return; }
      var moving = c.baseSpeed * (c.ai ? 1 : 1);
      if (!c.ai) {
        if (c.boost > 0.05) {
          moving *= 1.92;
        } else if (feverT > 0) {
          moving *= 1.06;
        }
      }
      c.speed = moving;
      var remain = moving * dt;
      var guard = 0;
      while (remain > 0.0001 && c.alive && guard++ < 26) {
        var step = Math.min(remain, 3.2);
        var nx = c.x + DX[c.dir] * step;
        var ny = c.y + DY[c.dir] * step;
        var cx = toCX(nx), cy = toCY(ny);
        if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) {
          c.x = nx; c.y = ny;
          crashCycle(c, 'wall', -1);
          break;
        }
        var v = occ[cy * GW + cx];
        if (cx === toCX(c.x) && cy === toCY(c.y)) {
          /* 아직 같은 칸 안 — 자기 궤적과 충돌 판정하지 않는다 */
          c.x = nx;
          c.y = ny;
          remain -= step;
          continue;
        }
        if (v === 5) {
          c.x = nx; c.y = ny;
          crashCycle(c, 'block', -1);
          break;
        }
        if (v !== 0) {
          /* 내 궤적은 항상 치명적 · 적 궤적은 피버 중에만 통과 */
          var immune = (!c.ai && feverT > 0 && v !== c.idx);
          if (!immune) {
            c.x = nx; c.y = ny;
            crashCycle(c, v === c.idx ? 'self' : 'trail', v - 1);
            break;
          }
        }
        if (v === 0) { mark(cx, cy, c.idx); }
        c.x = nx;
        c.y = ny;
        remain -= step;
      }
      /* 부스트 연료 */
      if (!c.ai) {
        if (c.boost > 0.05) {
          c.boostMeter = Math.max(0, c.boostMeter - dt * 0.42);
          if (c.boostMeter <= 0) { c.boost = 0; SFX.boostEnd(); }
          if (Math.random() < dt * 34) {
            addPart(c.x - DX[c.dir] * 7 + rand(-3, 3), c.y - DY[c.dir] * 7 + rand(-3, 3),
              -DX[c.dir] * rand(40, 120) + rand(-25, 25), -DY[c.dir] * rand(40, 120) + rand(-25, 25),
              Math.random() < 0.5 ? C.gold : C.cyan, rand(0.2, 0.5), rand(1.2, 2.6), -20, 'spark');
          }
        } else {
          c.boostMeter = Math.min(1, c.boostMeter + dt * 0.26);
        }
        if (feverT > 0 && Math.random() < dt * 26) {
          addPart(c.x + rand(-5, 5), c.y + rand(-5, 5), rand(-30, 30), rand(-30, 30), C.gold, rand(0.25, 0.6), rand(1.2, 2.4), 0, 'spark');
        }
      }
      if (c.turnCd > 0) { c.turnCd -= dt; }
    }

    function setDir(dir) {
      var p = cycles[0];
      if (!p || !p.alive || phase !== 'play') { return; }
      if (dir === p.dir) { return; }
      if (p.turnCd > 0) { return; }
      if ((dir + 2) % 4 === p.dir) {
        addText('역주행 방지', p.x, p.y - 18, C.red, 0.55, 10);
        SFX.ui();
        return;
      }
      if (Math.abs(dir - p.dir) === 2) { return; }
      p.path.push({ x: p.x, y: p.y });
      p.dir = dir;
      p.turnCd = 0.08;
      SFX.turn();
      padPressed[DIR_NAME[dir]] = 0.14;
      for (var i = 0; i < 5; i++) {
        addPart(p.x, p.y, rand(-40, 40), rand(-40, 40), p.color, rand(0.18, 0.4), rand(1, 2.2), 0, 'dot');
      }
    }

    /* ---------------- 3-14. 서든 데스 ---------------- */
    function shrinkArena() {
      if (shrinkRing >= Math.floor(Math.min(GW, GH) / 2) - 3) { return; }
      var r = shrinkRing;
      var added = 0;
      function kill(cx, cy) {
        if (cx < 0 || cy < 0 || cx >= GW || cy >= GH) { return; }
        if (occ[cy * GW + cx] === 0) {
          mark(cx, cy, 5);
          blocks.push({ cx: cx, cy: cy });
          added++;
        }
      }
      for (var x = r; x < GW - r; x++) { kill(x, r); kill(x, GH - 1 - r); }
      for (var y = r + 1; y < GH - 1 - r; y++) { kill(r, y); kill(GW - 1 - r, y); }
      shrinkRing++;
      sudden = true;
      blockDirty = true;
      SFX.sudden();
      shake(5, 0.3);
      addBanner('SUDDEN DEATH', '아레나가 조여옵니다', C.red, 1.4);
      /* 조여든 칸에 있던 사이클은 파괴 */
      for (var i = 0; i < cycles.length; i++) {
        var c = cycles[i];
        if (!c.alive) { continue; }
        var h = headCell(c);
        if (occAt(h.cx, h.cy) === 5) { crashCycle(c, 'shrink', -1); }
      }
      for (var k = cores.length - 1; k >= 0; k--) {
        if (occAt(toCX(cores[k].x), toCY(cores[k].y)) === 5) { cores.splice(k, 1); }
      }
      if (added > 0) { flash('255,84,104', 0.10, 0.22); }
    }

    /* ---------------- 3-15. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      updateFx(dt);

      if (phase === 'play') {
        roundT += dt;
        if (feverT > 0) {
          feverT = Math.max(0, feverT - dt);
        }
        score += dt * (feverT > 0 ? 19 : 9);

        if (roundT > SUDDEN_AT) {
          shrinkT -= dt;
          if (shrinkT <= 0) { shrinkT = SHRINK_EVERY; shrinkArena(); }
        }

        updateCores(dt);

        for (var i = 1; i < cycles.length; i++) {
          if (cycles[i].alive) {
            cycles[i].thinkT -= dt;
            if (cycles[i].thinkT <= 0) { aiThink(cycles[i]); }
          }
        }
        var p = cycles[0];
        if (p && p.alive) {
          p.boost = boostHeld && boostMeterReady(p) ? 1 : Math.max(0, p.boost - dt * 4);
          if (boostHeld && p.boost > 0 && p.boostMeter > 0 && engineT <= 0) {
            SFX.boost();
            engineT = 0.55;
          }
        }
        for (var k = 0; k < cycles.length; k++) {
          stepCycle(cycles[k], dt);
          if (phase !== 'play') { break; }
        }

        engineT -= dt;
        if (engineT <= 0 && p && p.alive) {
          SFX.engine(p.boost > 0.1 ? 1 : 0.35);
          engineT = p.boost > 0.1 ? 0.28 : 0.42;
        }
        reportScore(false);
      } else if (phase === 'respawn') {
        respawnT -= dt;
        if (respawnT <= 0) { resetArena(); }
      } else if (phase === 'clear') {
        clearT -= dt;
        if (clearT <= 0) { round++; resetArena(); }
      }

      for (var d in padPressed) {
        if (padPressed[d] > 0) { padPressed[d] = Math.max(0, padPressed[d] - dt); }
      }
      for (var s = 0; s < stars.length; s++) {
        stars[s].p += dt * stars[s].s;
      }
    }

    function boostMeterReady(p) { return p.boostMeter > 0.10; }

    /* ---------------- 3-16. 그리기 ---------------- */
    function drawArenaFloor() {
      var g = ctx;
      if (arenaCacheDirty || !arenaCache) { buildArenaCache(); }
      g.drawImage(arenaCache, ARENA_X, ARENA_Y, ARENA_W, ARENA_H);

      /* 테두리 — 서든 데스에 붉게 변하므로 매 프레임 */
      var edge = sudden ? 'rgba(255,84,104,' : 'rgba(62,231,255,';
      g.strokeStyle = edge + '0.66)';
      g.lineWidth = 2.4;
      g.strokeRect(ARENA_X - 1, ARENA_Y - 1, ARENA_W + 2, ARENA_H + 2);
      g.strokeStyle = edge + '0.2)';
      g.lineWidth = 7;
      g.strokeRect(ARENA_X - 4, ARENA_Y - 4, ARENA_W + 8, ARENA_H + 8);

      /* 코너 브래킷 */
      g.strokeStyle = edge + '0.9)';
      g.lineWidth = 3;
      var bl = 22;
      var corners = [
        [ARENA_X - 3, ARENA_Y - 3, 1, 1],
        [ARENA_R + 3, ARENA_Y - 3, -1, 1],
        [ARENA_X - 3, ARENA_B + 3, 1, -1],
        [ARENA_R + 3, ARENA_B + 3, -1, -1]
      ];
      for (var ci = 0; ci < corners.length; ci++) {
        var cn = corners[ci];
        g.beginPath();
        g.moveTo(cn[0] + cn[2] * bl, cn[1]);
        g.lineTo(cn[0], cn[1]);
        g.lineTo(cn[0], cn[1] + cn[3] * bl);
        g.stroke();
      }
    }

    /* 아레나 바닥·그리드를 정적 캐시로 — 4분할에서도 프레임 비용을 낮춘다 */
    function buildArenaCache() {
      var S = 2;
      var w = ARENA_W, h = ARENA_H;
      if (!arenaCache) { arenaCache = document.createElement('canvas'); }
      arenaCache.width = Math.round(w * S);
      arenaCache.height = Math.round(h * S);
      var g = arenaCache.getContext('2d');
      g.setTransform(S, 0, 0, S, -ARENA_X * S, -ARENA_Y * S);
      g.clearRect(ARENA_X, ARENA_Y, w, h);

      g.fillStyle = 'rgba(6,12,30,0.94)';
      g.fillRect(ARENA_X, ARENA_Y, w, h);
      var grd = g.createRadialGradient(ARENA_X + w * 0.5, ARENA_Y + h * 0.45, 20,
        ARENA_X + w * 0.5, ARENA_Y + h * 0.45, w * 0.72);
      grd.addColorStop(0, 'rgba(30,70,130,0.28)');
      grd.addColorStop(0.55, 'rgba(14,26,60,0.16)');
      grd.addColorStop(1, 'rgba(4,8,22,0)');
      g.fillStyle = grd;
      g.fillRect(ARENA_X, ARENA_Y, w, h);

      g.strokeStyle = 'rgba(62,231,255,0.09)';
      g.lineWidth = 1;
      g.beginPath();
      for (var x = 1; x < GW; x++) {
        if (x % 4 === 0) { continue; }
        g.moveTo(ARENA_X + x * CELL, ARENA_Y);
        g.lineTo(ARENA_X + x * CELL, ARENA_B);
      }
      for (var y = 1; y < GH; y++) {
        if (y % 4 === 0) { continue; }
        g.moveTo(ARENA_X, ARENA_Y + y * CELL);
        g.lineTo(ARENA_R, ARENA_Y + y * CELL);
      }
      g.stroke();
      g.strokeStyle = 'rgba(120,200,255,0.14)';
      g.beginPath();
      for (var x2 = 4; x2 < GW; x2 += 4) {
        g.moveTo(ARENA_X + x2 * CELL, ARENA_Y);
        g.lineTo(ARENA_X + x2 * CELL, ARENA_B);
      }
      for (var y2 = 4; y2 < GH; y2 += 4) {
        g.moveTo(ARENA_X, ARENA_Y + y2 * CELL);
        g.lineTo(ARENA_R, ARENA_Y + y2 * CELL);
      }
      g.stroke();
      arenaCacheDirty = false;
    }

    function buildBlockCache() {
      if (!blockCache) { blockCache = document.createElement('canvas'); }
      var S = 2;
      blockCache.width = Math.round(ARENA_W * S);
      blockCache.height = Math.round(ARENA_H * S);
      var g = blockCache.getContext('2d');
      g.setTransform(S, 0, 0, S, -ARENA_X * S, -ARENA_Y * S);
      g.clearRect(ARENA_X, ARENA_Y, ARENA_W, ARENA_H);
      for (var i = 0; i < blocks.length; i++) {
        var b = blocks[i];
        var x = ARENA_X + b.cx * CELL, y = ARENA_Y + b.cy * CELL;
        g.fillStyle = 'rgba(18,26,52,0.95)';
        g.fillRect(x + 0.6, y + 0.6, CELL - 1.2, CELL - 1.2);
        g.strokeStyle = 'rgba(201,167,255,0.5)';
        g.lineWidth = 1;
        g.strokeRect(x + 1.1, y + 1.1, CELL - 2.2, CELL - 2.2);
        g.fillStyle = 'rgba(201,167,255,0.22)';
        g.fillRect(x + 3, y + 3, CELL - 6, 2);
      }
      blockDirty = false;
    }

    function drawBlocks() {
      if (blockDirty || !blockCache) { buildBlockCache(); }
      ctx.drawImage(blockCache, ARENA_X, ARENA_Y, ARENA_W, ARENA_H);
    }

    function drawTrail(c) {
      var g = ctx;
      var aliveK = c.alive ? 1 : 0.42;
      var dim = c.alive ? 1 : (0.7 + 0.3 * Math.sin(tGlobal * 12 + c.i));
      var p = c.path;
      if (p.length < 1) { return; }
      var hx = c.alive ? c.x : c.dieX;
      var hy = c.alive ? c.y : c.dieY;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      g.lineJoin = 'round';
      var passes = [
        { w: 9, a: 0.09 * aliveK * dim, col: c.color },
        { w: 4.2, a: 0.42 * aliveK * dim, col: c.color },
        { w: 1.6, a: 0.95 * aliveK * dim, col: c.color }
      ];
      if (c.alive) { passes.push({ w: 0.8, a: 0.5 * aliveK * dim, col: '#ffffff' }); }
      for (var pass = 0; pass < passes.length; pass++) {
        var ps = passes[pass];
        g.strokeStyle = ps.col === '#ffffff' ? 'rgba(255,255,255,' + ps.a.toFixed(3) + ')' : hexA(ps.col, ps.a.toFixed(3));
        g.lineWidth = ps.w;
        g.beginPath();
        g.moveTo(p[0].x, p[0].y);
        for (var i = 1; i < p.length; i++) { g.lineTo(p[i].x, p[i].y); }
        g.lineTo(hx, hy);
        g.stroke();
      }
      g.restore();
    }

    function drawHead(c) {
      if (!c.alive) { return; }
      var g = ctx;
      var ang = [0, Math.PI / 2, Math.PI, -Math.PI / 2][c.dir] + Math.PI / 2;
      g.save();
      g.translate(c.x, c.y);
      g.rotate(ang);
      /* 부스트 불꽃 */
      if (!c.ai && c.boost > 0.1) {
        g.globalCompositeOperation = 'lighter';
        var fl = 12 + Math.random() * 10;
        var grd = g.createLinearGradient(0, 4, 0, 4 + fl);
        grd.addColorStop(0, 'rgba(255,209,102,0.9)');
        grd.addColorStop(1, 'rgba(255,86,209,0)');
        g.fillStyle = grd;
        g.beginPath();
        g.moveTo(-4, 4);
        g.lineTo(0, 4 + fl);
        g.lineTo(4, 4);
        g.closePath();
        g.fill();
        g.globalCompositeOperation = 'source-over';
      }
      /* 몸체 */
      g.shadowColor = c.color;
      g.shadowBlur = 12;
      g.fillStyle = c.color;
      g.beginPath();
      g.moveTo(0, -8.5);
      g.lineTo(5.4, 5);
      g.lineTo(0, 2.4);
      g.lineTo(-5.4, 5);
      g.closePath();
      g.fill();
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.beginPath();
      g.moveTo(0, -5.5);
      g.lineTo(2.1, 1.8);
      g.lineTo(-2.1, 1.8);
      g.closePath();
      g.fill();
      g.restore();

      /* 피버 오라 */
      if (!c.ai && feverT > 0) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        var ar = 12 + Math.sin(tGlobal * 14) * 3;
        g.strokeStyle = hexA(C.gold, 0.5);
        g.lineWidth = 1.6;
        g.beginPath(); g.arc(c.x, c.y, ar, 0, TAU); g.stroke();
        g.restore();
      }
    }

    function drawCores() {
      var g = ctx;
      for (var i = 0; i < cores.length; i++) {
        var core = cores[i];
        var pulse = 1 + Math.sin(core.t * 4 + core.pulse) * 0.18;
        g.save();
        g.globalCompositeOperation = 'lighter';
        var grd = g.createRadialGradient(core.x, core.y, 1, core.x, core.y, 22 * pulse);
        grd.addColorStop(0, 'rgba(255,243,196,0.9)');
        grd.addColorStop(0.45, 'rgba(255,209,102,0.42)');
        grd.addColorStop(1, 'rgba(255,209,102,0)');
        g.fillStyle = grd;
        g.beginPath(); g.arc(core.x, core.y, 22 * pulse, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(255,209,102,0.85)';
        g.lineWidth = 1.6;
        g.beginPath(); g.arc(core.x, core.y, 9 * pulse, 0, TAU); g.stroke();
        g.save();
        g.translate(core.x, core.y);
        g.rotate(core.t * 2.2);
        g.fillStyle = '#fff8d8';
        g.beginPath();
        g.moveTo(0, -5.2);
        g.lineTo(5.2, 0);
        g.lineTo(0, 5.2);
        g.lineTo(-5.2, 0);
        g.closePath();
        g.fill();
        g.restore();
        g.strokeStyle = 'rgba(255,209,102,' + (0.30 + 0.25 * Math.sin(core.t * 3)).toFixed(2) + ')';
        g.lineWidth = 1;
        g.beginPath(); g.arc(core.x, core.y, 16 + Math.sin(core.t * 2.4) * 3, 0, TAU); g.stroke();
        g.restore();
      }
    }

    function drawParts() {
      var g = ctx;
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var k = 1 - p.life / p.ttl;
        g.globalAlpha = Math.max(0, k);
        g.fillStyle = p.col;
        if (p.shape === 'spark') {
          g.strokeStyle = p.col;
          g.lineWidth = Math.max(0.7, p.size * 0.8);
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          g.stroke();
        } else {
          g.beginPath();
          g.arc(p.x, p.y, Math.max(0.5, p.size * (0.4 + k * 0.8)), 0, TAU);
          g.fill();
        }
      }
      g.globalAlpha = 1;
      for (var j = 0; j < rings.length; j++) {
        var r = rings[j];
        var kk = 1 - r.life / r.ttl;
        g.globalAlpha = Math.max(0, kk * 0.95);
        g.strokeStyle = r.col;
        g.lineWidth = Math.max(0.6, r.w * kk);
        g.beginPath();
        g.arc(r.x, r.y, lerp(r.r0, r.r1, 1 - kk), 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.restore();
    }

    function drawTexts() {
      var g = ctx;
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (var i = 0; i < texts.length; i++) {
        var t = texts[i];
        var k = 1 - t.life / t.ttl;
        g.globalAlpha = Math.max(0, Math.min(1, k * 1.6));
        g.font = '800 ' + t.size + 'px ' + FONT;
        g.fillStyle = t.col;
        g.shadowColor = t.col;
        g.shadowBlur = 8;
        g.fillText(t.txt, t.x, clamp(t.y, ARENA_Y + 14, ARENA_B - 14));
      }
      g.shadowBlur = 0;
      g.globalAlpha = 1;
      g.restore();
    }

    function drawHearts(x, y) {
      var g = ctx;
      g.save();
      g.font = '700 17px ' + FONT;
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      for (var i = 0; i < 3; i++) {
        var on = i < hearts;
        g.fillStyle = on ? 'rgba(255,86,130,0.95)' : 'rgba(255,86,130,0.16)';
        if (on) { g.shadowColor = 'rgba(255,86,130,0.9)'; g.shadowBlur = 8; }
        g.fillText('\u2665', x + i * 19, y);
        g.shadowBlur = 0;
      }
      g.restore();
    }

    function drawHUD() {
      var g = ctx;
      /* 상단 바 */
      var bar = g.createLinearGradient(0, 0, 0, HUD_H);
      bar.addColorStop(0, 'rgba(8,14,34,0.96)');
      bar.addColorStop(1, 'rgba(6,9,24,0.72)');
      g.fillStyle = bar;
      g.fillRect(0, 0, VW, HUD_H);
      g.strokeStyle = 'rgba(62,231,255,0.30)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, HUD_H - 0.5); g.lineTo(VW, HUD_H - 0.5); g.stroke();

      /* 라인1 */
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '700 10px ' + FONT;
      g.fillStyle = 'rgba(143,215,255,0.9)';
      g.fillText('NEON LIGHT CYCLE', 16, 20);
      g.fillStyle = 'rgba(62,231,255,0.5)';
      g.fillText('\u00B7', 118, 20);
      g.fillStyle = 'rgba(150,170,205,0.75)';
      g.fillText('ARENA BATTLE', 126, 20);

      g.textAlign = 'right';
      g.font = '800 11px ' + FONT;
      g.fillStyle = feverT > 0 ? C.gold : 'rgba(180,220,255,0.9)';
      g.fillText('ROUND ' + round, VW - 16, 20);

      /* 라인2 — 점수 + 하트 */
      g.textAlign = 'left';
      g.font = '800 30px ' + FONT;
      g.fillStyle = '#eef7ff';
      g.shadowColor = 'rgba(62,231,255,0.45)';
      g.shadowBlur = feverT > 0 ? 16 : 8;
      g.fillText(fmt(score), 16, 52);
      g.shadowBlur = 0;
      g.font = '700 9px ' + FONT;
      g.fillStyle = 'rgba(120,190,220,0.75)';
      var scoreW = g.measureText(fmt(score)).width;
      g.textAlign = 'left';
      g.fillStyle = 'rgba(120,190,220,0.7)';
      g.font = '700 9px ' + FONT;
      g.fillText('SCORE', 16, 72);

      drawHearts(VW - 92, 50);

      /* AI 남은 수 */
      var aliveAI = 0;
      for (var i = 1; i < cycles.length; i++) { if (cycles[i].alive) { aliveAI++; } }
      g.textAlign = 'right';
      g.font = '700 9px ' + FONT;
      g.fillStyle = 'rgba(150,170,205,0.8)';
      g.fillText('RIVALS', VW - 16, 70);
      for (var a = 0; a < 3; a++) {
        var on2 = a < aliveAI;
        g.fillStyle = on2 ? CYCLE_COLORS[a + 1] : 'rgba(90,105,140,0.35)';
        g.beginPath();
        g.arc(VW - 20 - a * 11, 84, 3, 0, TAU);
        g.fill();
      }

      /* 라인3 — 피버 바 / 부스트 바 */
      var bx = 16, by = 96, bw = 208, bh = 8;
      g.fillStyle = 'rgba(30,44,80,0.9)';
      rr(g, bx, by, bw, bh, 4); g.fill();
      if (feverT > 0) {
        var fk = feverT / FEVER_TIME;
        var fg = g.createLinearGradient(bx, 0, bx + bw, 0);
        fg.addColorStop(0, '#ffd166');
        fg.addColorStop(1, '#ff56d1');
        g.fillStyle = fg;
        rr(g, bx, by, bw * Math.max(0.02, fk), bh, 4); g.fill();
        g.font = '800 9px ' + FONT;
        g.textAlign = 'left';
        g.fillStyle = C.gold;
        g.fillText('HYPER PHASE ' + feverT.toFixed(1) + 's', bx + 2, by - 9);
      } else {
        g.font = '800 9px ' + FONT;
        g.textAlign = 'left';
        g.fillStyle = 'rgba(130,160,200,0.8)';
        g.fillText('BOOST', bx + 2, by - 9);
        var pk = cycles[0] ? cycles[0].boostMeter : 0;
        var pg2 = g.createLinearGradient(bx, 0, bx + bw, 0);
        pg2.addColorStop(0, '#3ee7ff');
        pg2.addColorStop(1, '#5affc8');
        g.fillStyle = pg2;
        rr(g, bx, by, bw * Math.max(0.01, pk), bh, 4); g.fill();
      }

      /* 서든 데스 / 라운드 남은 시간 */
      g.textAlign = 'right';
      g.font = '700 9.5px ' + FONT;
      if (roundT > SUDDEN_AT) {
        g.fillStyle = 'rgba(255,84,104,' + (0.6 + 0.4 * Math.sin(tGlobal * 6)).toFixed(2) + ')';
        g.fillText('\u26A0 SUDDEN DEATH', VW - 16, 100);
      } else {
        g.fillStyle = 'rgba(130,160,200,0.7)';
        g.fillText('SUDDEN ' + Math.max(0, Math.ceil(SUDDEN_AT - roundT)) + 's', VW - 16, 100);
      }
    }

    function drawPads() {
      var g = ctx;
      var dirs = ['up', 'left', 'right', 'down'];
      var glyph = { up: '\u25B2', left: '\u25C0', right: '\u25B6', down: '\u25BC' };
      for (var i = 0; i < dirs.length; i++) {
        var d = dirs[i];
        var r = padRects[d];
        if (!r) { continue; }
        var press = padPressed[d] > 0;
        g.save();
        var fill = g.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
        if (press) {
          fill.addColorStop(0, 'rgba(62,231,255,0.42)');
          fill.addColorStop(1, 'rgba(30,90,150,0.5)');
        } else {
          fill.addColorStop(0, 'rgba(24,40,78,0.85)');
          fill.addColorStop(1, 'rgba(12,20,44,0.9)');
        }
        g.fillStyle = fill;
        rr(g, r.x, r.y, r.w, r.h, 13);
        g.fill();
        g.strokeStyle = press ? 'rgba(160,250,255,0.95)' : 'rgba(62,231,255,0.42)';
        g.lineWidth = press ? 2.2 : 1.4;
        rr(g, r.x + 0.6, r.y + 0.6, r.w - 1.2, r.h - 1.2, 13);
        g.stroke();
        g.fillStyle = press ? '#eaffff' : 'rgba(180,235,255,0.9)';
        g.font = '700 19px ' + FONT;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(glyph[d], r.x + r.w / 2, r.y + r.h / 2 + 0.5);
        g.restore();
      }

      /* 중앙 허브 */
      g.save();
      g.globalAlpha = 0.5;
      g.fillStyle = 'rgba(62,231,255,0.5)';
      g.beginPath();
      g.arc(148, 738, 4.5, 0, TAU);
      g.fill();
      g.restore();

      /* BOOST 버튼 */
      var br = padRects.boost;
      if (br) {
        var pk = cycles[0] ? cycles[0].boostMeter : 0;
        var on = boostHeld && pk > 0.02;
        g.save();
        var bg2 = g.createLinearGradient(br.x, br.y, br.x + br.w, br.y + br.h);
        if (on) {
          bg2.addColorStop(0, 'rgba(255,209,102,0.6)');
          bg2.addColorStop(1, 'rgba(255,86,209,0.55)');
        } else {
          bg2.addColorStop(0, 'rgba(30,40,80,0.9)');
          bg2.addColorStop(1, 'rgba(16,22,50,0.92)');
        }
        g.fillStyle = bg2;
        rr(g, br.x, br.y, br.w, br.h, 22);
        g.fill();
        g.strokeStyle = on ? 'rgba(255,230,150,0.95)' : 'rgba(255,209,102,0.45)';
        g.lineWidth = on ? 2.4 : 1.5;
        rr(g, br.x + 0.8, br.y + 0.8, br.w - 1.6, br.h - 1.6, 22);
        g.stroke();

        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '800 22px ' + FONT;
        g.fillStyle = on ? '#fff6d0' : 'rgba(255,226,150,0.92)';
        g.fillText('\u26A1 BOOST', br.x + br.w / 2, br.y + 44);
        g.font = '700 9px ' + FONT;
        g.fillStyle = 'rgba(220,205,170,0.8)';
        g.fillText('HOLD TO ACCELERATE', br.x + br.w / 2, br.y + 66);

        /* 게이지 */
        var gw = br.w - 34, gx = br.x + 17, gy = br.y + 88;
        g.fillStyle = 'rgba(10,16,34,0.85)';
        rr(g, gx, gy, gw, 9, 4.5); g.fill();
        var gg = g.createLinearGradient(gx, 0, gx + gw, 0);
        gg.addColorStop(0, '#ffd166');
        gg.addColorStop(1, '#ff56d1');
        g.fillStyle = gg;
        rr(g, gx, gy, Math.max(1, gw * pk), 9, 4.5); g.fill();
        g.restore();
      }

      /* 힌트 */
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 9px ' + FONT;
      g.fillStyle = 'rgba(120,150,190,0.55)';
      g.fillText('스와이프 · 방향키로도 조종', 148, 834);
      g.restore();
    }

    function drawBanners() {
      var g = ctx;
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var k = b.life / b.ttl;
        var a = k < 0.12 ? k / 0.12 : (k > 0.78 ? (1 - k) / 0.22 : 1);
        var sc = 1 + 0.06 * Math.sin(k * Math.PI * 2.4);
        g.save();
        g.globalAlpha = Math.max(0, Math.min(1, a));
        g.translate(VW / 2, ARENA_Y + ARENA_H * 0.42);
        g.scale(sc, sc);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '800 30px ' + FONT;
        g.fillStyle = b.col;
        g.shadowColor = b.col;
        g.shadowBlur = 22;
        g.fillText(b.kick, 0, 0);
        g.shadowBlur = 6;
        if (b.sub) {
          g.font = '700 12.5px ' + FONT;
          g.fillStyle = 'rgba(230,246,255,0.94)';
          g.fillText(b.sub, 0, 28);
        }
        g.restore();
      }
    }

    function drawFeverVignette() {
      if (feverT <= 0) { return; }
      var g = ctx;
      var a = Math.min(1, feverT / 1.2) * 0.5;
      g.save();
      g.beginPath();
      g.rect(ARENA_X - 8, ARENA_Y - 8, ARENA_W + 16, ARENA_H + 16);
      g.clip();
      var grd = g.createRadialGradient(VW / 2, ARENA_Y + ARENA_H / 2, ARENA_H * 0.28, VW / 2, ARENA_Y + ARENA_H / 2, ARENA_H * 0.86);
      grd.addColorStop(0, 'rgba(255,209,102,0)');
      grd.addColorStop(1, 'rgba(255,150,60,' + (0.24 * a).toFixed(3) + ')');
      g.fillStyle = grd;
      g.fillRect(ARENA_X - 8, ARENA_Y - 8, ARENA_W + 16, ARENA_H + 16);
      g.restore();
      g.save();
      g.globalAlpha = 0.16 + 0.1 * Math.sin(tGlobal * 8);
      g.strokeStyle = '#ffd166';
      g.lineWidth = 3;
      g.strokeRect(ARENA_X - 2, ARENA_Y - 2, ARENA_W + 4, ARENA_H + 4);
      g.restore();
    }

    function draw() {
      var g = ctx;
      if (backdrop) {
        g.drawImage(backdrop, 0, 0);
      } else {
        g.fillStyle = C.bg0;
        g.fillRect(0, 0, VW, VH);
      }

      /* 별 */
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var tw = 0.35 + 0.65 * Math.abs(Math.sin(s.p));
        g.fillStyle = s.col + (0.22 * tw).toFixed(3) + ')';
        g.fillRect(s.x, s.y, s.r, s.r);
      }

      g.save();
      var ox = 0, oy = 0;
      if (shakeT > 0) {
        var k = shakeT / Math.max(0.001, shakeDur);
        var m = shakeMag * k * k;
        ox = rand(-m, m); oy = rand(-m, m);
      }
      g.translate(ox, oy);

      drawArenaFloor();
      drawBlocks();
      for (var t = 0; t < cycles.length; t++) { drawTrail(cycles[t]); }
      drawCores();
      for (var h = 0; h < cycles.length; h++) { drawHead(cycles[h]); }
      drawParts();
      drawTexts();
      g.restore();

      drawHUD();
      drawPads();
      drawBanners();
      drawFeverVignette();

      if (sudden && phase === 'play') {
        g.save();
        g.globalAlpha = 0.10 + 0.06 * Math.sin(tGlobal * 5);
        g.fillStyle = '#ff5468';
        g.fillRect(0, ARENA_B + 2, VW, 4);
        g.restore();
      }

      if (flashT > 0) {
        var fa = (flashT / flashDur) * flashA;
        g.fillStyle = 'rgba(' + flashCol + ',' + fa.toFixed(3) + ')';
        g.fillRect(0, 0, VW, VH);
      }

      if (phase === 'ready') {
        /* 대기 화면 살짝 어둡게 */
        g.fillStyle = 'rgba(4,6,15,0.35)';
        g.fillRect(0, 0, VW, VH);
      }
    }

    /* ---------------- 3-17. 루프 ---------------- */
    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var rdt = Math.min(0.05, (ts - lastTs) / 1000);
      if (rdt < 0) { rdt = 0; }
      lastTs = ts;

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

    /* ---------------- 3-18. 입력 ---------------- */
    function releaseBoostPointer(id) {
      if (boostPointers[id]) {
        delete boostPointers[id];
        var any = false;
        for (var k in boostPointers) { any = true; break; }
        if (!any) { boostHeld = false; }
      }
    }

    function onPointerDown(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      try { e.preventDefault(); } catch (err) { }
      if (phase !== 'play' && phase !== 'respawn' && phase !== 'clear') { return; }
      SFX.unlock();

      if (inRect(p, padRects.boost)) {
        boostPointers[e.pointerId] = 1;
        if (cycles[0] && cycles[0].boostMeter > 0.10) { boostHeld = true; }
        return;
      }
      var PAD_DIRS = [{ k: 'up', d: 0 }, { k: 'left', d: 3 }, { k: 'right', d: 1 }, { k: 'down', d: 2 }];
      for (var i = 0; i < PAD_DIRS.length; i++) {
        if (inRect(p, padRects[PAD_DIRS[i].k])) {
          setDir(PAD_DIRS[i].d);
          return;
        }
      }
      swipe = { x: p.x, y: p.y, t: Date.now() };
    }

    function onPointerMove(e) {
      if (destroyed || paused || !swipe) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      var dx = p.x - swipe.x, dy = p.y - swipe.y;
      if (Math.abs(dx) > 22 || Math.abs(dy) > 22) {
        if (Math.abs(dx) > Math.abs(dy)) { setDir(dx > 0 ? 1 : 3); }
        else { setDir(dy > 0 ? 2 : 0); }
        swipe = null;
      }
      try { e.preventDefault(); } catch (err) { }
    }

    function onPointerUp(e) {
      if (destroyed) { return; }
      swipe = null;
      releaseBoostPointer(e.pointerId);
      try { e.preventDefault(); } catch (err) { }
    }

    function onKeyDown(e) {
      if (destroyed || paused) { return; }
      var k = e.key;
      var handled = true;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') { setDir(0); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { setDir(1); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { setDir(2); }
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { setDir(3); }
      else if (k === ' ' || k === 'Shift' || k === 'Enter') {
        if (phase === 'play') { boostHeld = true; }
      }
      else { handled = false; }
      if (handled) { e.preventDefault(); }
    }

    function onKeyUp(e) {
      if (destroyed) { return; }
      var k = e.key;
      if (k === ' ' || k === 'Shift' || k === 'Enter') { boostHeld = false; }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase !== 'over') { setPaused(true); }
    }

    /* ---------------- 3-19. 점수 보고 ---------------- */
    function reportScore(force) {
      if (typeof A.setBest !== 'function') { return; }
      if (!force && Math.round(score) === lastReported) { return; }
      if (!force && tGlobal - reportT < 0.4) { pendingScore = score; return; }
      lastReported = Math.round(score);
      reportT = tGlobal;
      pendingScore = -1;
      try {
        var isBest = A.setBest(Math.round(score));
        if (isBest) { bestScore = Math.max(bestScore, score); }
      } catch (e) { }
    }

    /* ---------------- 3-20. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) { boostHeld = false; boostPointers = {}; lastTs = 0; }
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
      arenaCache = null; blockCache = null;
      cycles = []; cores = []; parts = []; rings = []; texts = []; banners = [];
      stars = []; sparks = []; blocks = []; occ = new Uint8Array(0);
    }

    /* ---------------- 3-21. 이벤트 · 부팅 ---------------- */
    function restartAll() {
      startVeil.hidden = true;
      over = false;
      overVeil.hidden = true;
      score = 0;
      hearts = 3;
      round = 1;
      killCount = 0;
      feverT = 0;
      started = true;
      phase = 'play';
      banners.length = 0;
      texts.length = 0;
      parts.length = 0;
      rings.length = 0;
      boostHeld = false;
      boostPointers = {};
      resetArena();
      addBanner('ROUND 1', '라이벌 3대를 격파하세요', C.cyan, 1.9);
    }

    startBtn.addEventListener('click', function () {
      SFX.unlock(); SFX.ui();
      restartAll();
    });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () {
      SFX.ui();
      setPaused(false);
      restartAll();
    });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); restartAll(); });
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

    backdrop = buildBackdrop();
    initStars();
    if (typeof A.best === 'number') { bestScore = A.best; }
    /* 시작 전 미리보기용 보드 */
    round = 1;
    spawnAll();
    phase = 'ready';
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-22. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        var aliveAI = 0, aliveAll = 0;
        for (var i = 0; i < cycles.length; i++) {
          if (cycles[i].alive) { aliveAll++; if (cycles[i].ai) { aliveAI++; } }
        }
        return {
          phase: phase, round: round, score: Math.round(score), hearts: hearts,
          fever: Number(feverT.toFixed(2)), kills: killCount, aiAlive: aliveAI, alive: aliveAll,
          boost: cycles[0] ? Number(cycles[0].boostMeter.toFixed(2)) : 0,
          boosting: !!(cycles[0] && cycles[0].boost > 0.1),
          dir: cycles[0] ? cycles[0].dir : -1,
          cores: cores.length, blocks: blocks.length,
          roundT: Number(roundT.toFixed(1)), sudden: sudden,
          over: over, paused: paused, fps: Math.round(fpsAvg),
          crashLog: crashLog.slice(-4),
          trailCells: (function () {
            var n = 0;
            for (var k = 0; k < occ.length; k++) { if (occ[k] > 0 && occ[k] < 5) { n++; } }
            return n;
          })()
        };
      },
      __qaHeads: function () {
        return cycles.map(function (c) {
          return { i: c.i, ai: c.ai, alive: c.alive, dir: c.dir, x: Math.round(c.x), y: Math.round(c.y), cx: toCX(c.x), cy: toCY(c.y) };
        });
      },
      __qaPads: function () { return padRects; },
      __qaTurn: function (d) {
        if (cycles[0]) { cycles[0].turnCd = 0; }
        setDir(typeof d === 'number' ? d : 0);
        return cycles[0] ? cycles[0].dir : -1;
      },
      __qaTrail: function (cx, cy, owner) {
        mark(cx, cy, owner == null ? 2 : owner);
        blockDirty = true;
        return occAt(cx, cy);
      },
      __qaBoost: function (v) { boostHeld = !!v; if (v && cycles[0]) { cycles[0].boost = 1; } return boostHeld; },
      __qaCore: function (cx, cy) {
        var x = cellX(cx == null ? 20 : cx), y = cellY(cy == null ? 20 : cy);
        cores.push({ x: x, y: y, t: 0, pulse: 0 });
        return { x: x, y: y, cores: cores.length };
      },
      __qaFever: function (sec) { startFever(sec || FEVER_TIME); return feverT; },
      __qaCrash: function () { crashCycle(cycles[0], 'qa', -1); return this.__qa(); },
      __qaKillAI: function (i) {
        var idx = i == null ? 1 : i;
        if (cycles[idx] && cycles[idx].alive) { crashCycle(cycles[idx], 'qa', 0); }
        return this.__qa();
      },
      __qaClearRound: function () {
        for (var i = 1; i < cycles.length; i++) { if (cycles[i].alive) { crashCycle(cycles[i], 'qa', 0); } }
        return this.__qa();
      },
      __qaNextRound: function () { round++; resetArena(); return this.__qa(); },
      __qaSetRound: function (n) { round = Math.max(1, n || 1); resetArena(); return round; },
      __qaSudden: function () { roundT = SUDDEN_AT + 0.5; shrinkArena(); return this.__qa(); },
      __qaShrink: function () { shrinkArena(); return { ring: shrinkRing, blocks: blocks.length }; },
      __qaOver: function () { hearts = 0; if (phase !== 'over') { endRun(); } return this.__qa(); },
      __qaClear: function (d) {
        var p = cycles[0];
        if (!p) { return 0; }
        var h = headCell(p);
        return clearance(h.cx, h.cy, (d == null ? p.dir : d), 40);
      },
      __qaGrid: function () {
        var rows = [];
        for (var y = 0; y < GH; y += 4) {
          var line = '';
          for (var x = 0; x < GW; x += 2) { line += String(occ[y * GW + x]); }
          rows.push(line);
        }
        return rows;
      },
      __qaScore: function () { return Math.round(score); }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-tron',
    title: '네온 라이트 사이클: 트론 배틀',
    name: '네온 라이트 사이클: 트론 배틀',
    icon: '\u26A1',
    genre: 'action',
    desc: '눈부신 네온 레이저 궤적을 남기며 질주하는 라이트 사이클 아레나 배틀! 3대의 스마트 AI 라이벌(전방 위험 회피 + 상대 진로 차단)이 나를 가로막습니다. 스와이프 · 하단 4방향 D-패드 · 방향키(180도 역주행 자폭 방지 가드)와 ⚡ BOOST 일시 가속으로 아레나를 장악하고, 라이벌을 내 궤적·벽·장애물에 부딪히게 만들어 격파하세요. ⚡ 에너지 코어를 먹으면 HYPER PHASE FEVER 6초 — 점수 2배 + 적 궤적 통과 무적! 생존 시간 + AI 격파 보너스 + 라운드 클리어 보너스, 라운드마다 AI가 빨라지고 장애물 블록이 늘어나는 무한 라운드(15+). 40초 뒤엔 아레나가 조여오는 SUDDEN DEATH. 하트 3개.',
    accents: ['#3ee7ff', '#ff56d1'],
    keywords: '트론 라이트사이클 네온 아레나 배틀 레이저 궤적 스네이크 서바이벌 부스트 피버 4인 동시대전 릴레이 tron light cycle arena battle neon',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
