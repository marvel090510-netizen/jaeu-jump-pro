/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON BUBBLE SHOOTER — PRISM POP  (id: neon-bubble)
 * ----------------------------------------------------------------------------
 *  v5.4 신작 1호 (87번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 육각 격자(Hex Grid) 네온 버블 슈터. 드래그로 조준(벽 반사 점선 가이드 +
 *      고스트 착탄 미리보기) 후 놓으면 버블이 발사된다. 탭 한 번도 발사.
 *    · 같은 색 3개 이상 연결되면 팝! 연결이 끊긴 공중 버블은 중력 낙하(아발란치 2배).
 *    · 특수 버블 : 🌈 프리즘(만능 매칭) · 💣 네온 밤(주변 2칸 폭발) · ⚡ 가로/대각선 레이저
 *    · 연속 팝 콤보 배수 최대 ×2.5 · 4연속 팝 → 🔥 PRISM FEVER 10초
 *      (점수 2배 · 2차 반사 조준선 · 다음 버블 프리즘 확률 증가)
 *    · 20개 클리어 스테이지(목표 버블 클리어) + 무한 서바이벌 웨이브
 *      (천장 하강 압박 · 경고선 도달 시 게임 오버)
 *
 *  연출
 *    · 네온 성운 배경 · 육각 격자 가이드 · 버블 스프라이트 캐시 → 60fps
 *    · 팝 파티클 · 충격파 링 · 화면 흔들림 · 플래시 · 낙하 잔상 · 점수 텍스트
 *    · 조준 점선(반사 포함) + 고스트 착탄 + 매칭 예고 링
 *    · WebAudio 발사음 · 팝 연쇄음(콤보에 따라 음정 상승) · 낙하 보너스음 · 피버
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

  var R = 19;                       /* 버블 반지름 */
  var D = R * 2;
  var COL_W = 38;
  var ROW_H = 32.93;
  var EVEN_X0 = 31;                 /* 짝수 행 첫 버블 x */
  var ODD_X0 = 50;                  /* 홀수 행 첫 버블 x (반 칸 밀림) */
  var COLS_E = 12;
  var COLS_O = 11;
  var BX0 = 12;                     /* 좌벽 */
  var BX1 = 468;                    /* 우벽 */
  var GRID_TOP = 104;               /* 천장 y */
  var DEAD_Y = 712;                 /* 경고선 (이 선을 넘으면 게임 오버) */
  var LAUNCH = { x: 240, y: 784 };
  var MAX_STAGE = 20;
  var SHOT_SPEED = 1560;
  var FEVER_TIME = 10;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
  var EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";

  var PAL = [
    { key: 'cyan', base: '#34e6ff', light: '#d8feff', dark: '#0a5f7a' },
    { key: 'pink', base: '#ff4fd8', light: '#ffd6f6', dark: '#6f1055' },
    { key: 'lime', base: '#6dffab', light: '#dcffe9', dark: '#0d6b3d' },
    { key: 'gold', base: '#ffd45c', light: '#fff6cf', dark: '#7a5510' },
    { key: 'violet', base: '#a98bff', light: '#e7ddff', dark: '#3a2170' },
    { key: 'orange', base: '#ff9a4d', light: '#ffe2cc', dark: '#7a3a0c' }
  ];
  var BY_KEY = {};
  for (var pi = 0; pi < PAL.length; pi++) { BY_KEY[PAL[pi].key] = PAL[pi]; }

  var C = {
    cyan: '#34e6ff', cyan2: '#c8faff', pink: '#ff4fd8', pink2: '#ffb8f0',
    lime: '#6dffab', gold: '#ffd45c', gold2: '#fff2b0', violet: '#a98bff',
    orange: '#ff9a4d', red: '#ff5470', white: '#eef9ff', ink: '#04060f',
    steel: '#9fb4d8'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function fmt(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function mod2(n) { return ((n % 2) + 2) % 2; }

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
   * 1. WebAudio 신스 — 발사 · 팝 연쇄 · 낙하 · 폭발 · 피버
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
        master.gain.value = 0.42;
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
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, o.freq), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur); }
      var peak = o.gain == null ? 0.14 : o.gain;
      var atk = o.attack == null ? 0.006 : o.attack;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + o.dur + 0.02);
    }
    function noise(dur, gain, hp, lp, delay) {
      var c = ac();
      if (!c) { return; }
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.6), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hp || 900;
      f.Q.value = lp || 0.9;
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
      shoot: function () {
        tone({ freq: 620, to: 250, dur: 0.09, type: 'triangle', gain: 0.12 });
        noise(0.05, 0.05, 2100, 1.6);
      },
      bump: function () {
        tone({ freq: 300, to: 210, dur: 0.07, type: 'sine', gain: 0.09 });
      },
      land: function () {
        tone({ freq: 420, to: 300, dur: 0.08, type: 'triangle', gain: 0.08 });
      },
      pop: function (combo) {
        var k = Math.min(16, combo || 0);
        var f = 420 * Math.pow(1.0595, k * 1.6);
        tone({ freq: f, to: f * 1.5, dur: 0.1, type: 'sine', gain: 0.13 });
        tone({ freq: f * 2, dur: 0.06, type: 'triangle', gain: 0.05, delay: 0.012 });
        noise(0.06, 0.045, 3200, 1.2);
      },
      drop: function (n) {
        var c = Math.min(6, n || 1);
        for (var i = 0; i < c; i++) {
          tone({ freq: 520 - i * 52, to: 200 - i * 14, dur: 0.16, type: 'sine', gain: 0.06, delay: i * 0.045 });
        }
      },
      bomb: function () {
        tone({ freq: 180, to: 42, dur: 0.38, type: 'sawtooth', gain: 0.16 });
        noise(0.34, 0.16, 420, 0.7);
      },
      laser: function () {
        tone({ freq: 1600, to: 420, dur: 0.24, type: 'square', gain: 0.1 });
        tone({ freq: 900, to: 260, dur: 0.28, type: 'sawtooth', gain: 0.06, delay: 0.02 });
      },
      prism: function () {
        [660, 880, 1100, 1320].forEach(function (f, i) {
          tone({ freq: f, dur: 0.14, type: 'sine', gain: 0.075, delay: i * 0.04 });
        });
      },
      fever: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'triangle', gain: 0.1, delay: i * 0.062 });
        });
        noise(0.5, 0.06, 1800, 0.9);
      },
      clear: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.28, type: 'triangle', gain: 0.11, delay: i * 0.09 });
        });
      },
      over: function () {
        [440, 349, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.34, type: 'sawtooth', gain: 0.09, delay: i * 0.12 });
        });
        noise(0.5, 0.09, 320, 0.6);
      },
      warn: function () {
        tone({ freq: 220, to: 160, dur: 0.18, type: 'square', gain: 0.07 });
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
    g.addColorStop(0.5, '#0c1436');
    g.addColorStop(1, '#1b0c34');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    /* 성운 */
    c2.save();
    c2.globalCompositeOperation = 'lighter';
    var n1 = c2.createRadialGradient(w * 0.28, h * 0.3, 2, w * 0.28, h * 0.3, w * 0.62);
    n1.addColorStop(0, 'rgba(52,230,255,0.20)');
    n1.addColorStop(1, 'rgba(52,230,255,0)');
    c2.fillStyle = n1;
    c2.fillRect(0, 0, w, h);
    var n2 = c2.createRadialGradient(w * 0.78, h * 0.62, 2, w * 0.78, h * 0.62, w * 0.6);
    n2.addColorStop(0, 'rgba(255,79,216,0.18)');
    n2.addColorStop(1, 'rgba(255,79,216,0)');
    c2.fillStyle = n2;
    c2.fillRect(0, 0, w, h);
    c2.restore();

    /* 육각 버블 격자 */
    var rr = Math.max(4, w * 0.037);
    var cw = rr * 2;
    var rh = rr * 1.73;
    var cols = 8;
    var x0 = (w - cols * cw) / 2 + rr;
    var y0 = h * 0.3;
    var opt = [0, 1, 2, 3, 4, 5];
    for (var r = 0; r < 6; r++) {
      var n = r % 2 === 0 ? cols : cols - 1;
      var ox = r % 2 === 0 ? 0 : rr;
      for (var c = 0; c < n; c++) {
        if (r > 3 && ((r * 7 + c * 3) % 5 === 0)) { continue; }
        var col = PAL[opt[(r * 5 + c * 3) % opt.length]];
        var bx = x0 + ox + c * cw;
        var by = y0 + r * rh;
        var pulse = 1 + Math.sin(t * 2 + r * 0.5 + c * 0.4) * 0.05;
        c2.save();
        var bg = c2.createRadialGradient(bx - rr * 0.32, by - rr * 0.34, rr * 0.12, bx, by, rr);
        bg.addColorStop(0, col.light);
        bg.addColorStop(0.34, col.base);
        bg.addColorStop(1, col.dark);
        c2.fillStyle = bg;
        c2.beginPath();
        c2.arc(bx, by, rr * pulse, 0, TAU);
        c2.fill();
        c2.strokeStyle = 'rgba(255,255,255,0.45)';
        c2.lineWidth = Math.max(0.6, rr * 0.08);
        c2.stroke();
        c2.restore();
      }
    }

    /* 조준 점선 + 고스트 */
    var lx = w * 0.5, ly = h * 0.86;
    var ang = -Math.PI / 2 + Math.sin(t * 1.1) * 0.52;
    c2.save();
    c2.strokeStyle = 'rgba(200,250,255,0.75)';
    c2.lineWidth = Math.max(1, w * 0.006);
    c2.setLineDash([w * 0.018, w * 0.018]);
    c2.beginPath();
    c2.moveTo(lx, ly);
    c2.lineTo(lx + Math.cos(ang) * h * 0.5, ly + Math.sin(ang) * h * 0.5);
    c2.stroke();
    c2.setLineDash([]);
    var gx = lx + Math.cos(ang) * h * 0.5;
    var gy = ly + Math.sin(ang) * h * 0.5;
    c2.strokeStyle = 'rgba(52,230,255,0.6)';
    c2.lineWidth = Math.max(1, w * 0.007);
    c2.beginPath();
    c2.arc(gx, gy, rr * 1.05, 0, TAU);
    c2.stroke();
    c2.restore();

    /* 발사대 버블 */
    c2.save();
    var lb = c2.createRadialGradient(lx - rr * 0.3, ly - rr * 0.3, 1, lx, ly, rr * 1.2);
    lb.addColorStop(0, '#fff');
    lb.addColorStop(0.4, C.cyan);
    lb.addColorStop(1, 'rgba(10,95,122,0.9)');
    c2.fillStyle = lb;
    c2.beginPath();
    c2.arc(lx, ly, rr * 1.2, 0, TAU);
    c2.fill();
    c2.restore();

    /* 프리즘 버블 (우측) */
    c2.save();
    c2.translate(w * 0.78, h * 0.86);
    c2.rotate(t * 0.9);
    for (var s = 0; s < 6; s++) {
      c2.strokeStyle = PAL[s].base;
      c2.lineWidth = Math.max(1.2, w * 0.009);
      c2.beginPath();
      c2.arc(0, 0, rr * 1.15, s * TAU / 6, s * TAU / 6 + TAU / 9);
      c2.stroke();
    }
    c2.restore();

    c2.fillStyle = 'rgba(200,250,255,0.97)';
    c2.font = '900 ' + Math.round(h * 0.085) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('PRISM POP', w / 2, h * 0.17);
    c2.fillStyle = 'rgba(255,79,216,0.85)';
    c2.font = '700 ' + Math.round(h * 0.038) + 'px ' + FONT;
    c2.fillText('AIM · BOUNCE · FEVER', w / 2, h * 0.242);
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
      '.nbu-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nbu-host [hidden]{display:none !important;}',
      '.nbu-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nbu-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(52,230,255,0.16),',
      'rgba(4,6,15,0.94) 55%,rgba(4,6,15,0.985));overflow:auto;}',
      '.nbu-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(14,20,48,0.97),rgba(8,5,18,0.98));',
      'border:1.5px solid rgba(52,230,255,0.42);box-shadow:0 0 38px rgba(52,230,255,0.14),0 0 74px rgba(255,79,216,0.10);}',
      '.nbu-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(52,230,255,0.8));}',
      '.nbu-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#34e6ff,#ff4fd8,#ffd45c);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nbu-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#a9e9ff;opacity:0.86;}',
      '.nbu-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#d3e6f4;}',
      '.nbu-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#b6c6d8;}',
      '.nbu-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.nbu-rules b{color:#34e6ff;font-weight:700;flex:0 0 54px;}',
      '.nbu-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#08131a;cursor:pointer;',
      'background:linear-gradient(90deg,#34e6ff,#a98bff 58%,#ff4fd8);box-shadow:0 6px 24px rgba(52,230,255,0.26);}',
      '.nbu-btn:active{transform:scale(0.965);}',
      '.nbu-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(52,230,255,0.4);',
      'background:rgba(52,230,255,0.08);color:#cdf3ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nbu-btn2:active{transform:scale(0.97);}',
      '.nbu-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#8798ae;}',
      '.nbu-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nbu-stat{padding:9px 6px;border-radius:12px;background:rgba(52,230,255,0.07);border:1px solid rgba(52,230,255,0.2);}',
      '.nbu-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#9fd8e8;}',
      '.nbu-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nbu-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#c8faff;}',
      '.nbu-over-title.hot{background:linear-gradient(90deg,#ffd45c,#ff4fd8,#34e6ff);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nbu-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#c8faff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(52,230,255,0.45);}',
      '.nbu-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nbu-veil{padding:6px;}',
      '.nbu-card{padding:10px 14px 9px;border-radius:16px;}',
      '.nbu-ico{font-size:26px;}',
      '.nbu-title{font-size:18px;}',
      '.nbu-sub{font-size:8px;letter-spacing:1.5px;}',
      '.nbu-desc{display:none;}',
      '.nbu-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.nbu-rules li{margin-bottom:0;}',
      '.nbu-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nbu-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nbu-note{display:none;}',
      '.nbu-stats{gap:5px;margin-top:8px;}',
      '.nbu-stat{padding:5px 4px;}',
      '.nbu-stat span{font-size:8.5px;}',
      '.nbu-stat strong{font-size:15px;}',
      '.nbu-over-title{font-size:18px;}',
      '.nbu-scoreline{margin-top:4px;font-size:19px;}',
      '.nbu-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nbu-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nbu-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nbu-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nbu-veil');
    var startCard = el('div', 'nbu-card');
    startCard.appendChild(el('div', 'nbu-ico', '\uD83E\uDEE7'));
    startCard.appendChild(el('div', 'nbu-title', '네온 버블 슈터'));
    startCard.appendChild(el('div', 'nbu-sub', 'PRISM POP · NEON BUBBLE SHOOTER'));
    startCard.appendChild(el('div', 'nbu-desc',
      '화면을 드래그해 각도를 잡고 놓으면 버블이 튀어 나갑니다. 벽에 튕겨 각도를 살리고 ' +
      '같은 색 3개를 이어 붙이면 연쇄 팝! 매달린 버블을 끊어 떨어뜨리면 2배 보너스.'));
    var rules = el('ul', 'nbu-rules');
    var ruleData = [
      ['조준', '드래그 → 놓으면 발사'],
      ['매칭', '같은 색 3개 이상 연결'],
      ['특수', '🌈 프리즘 · 💣 밤 · ⚡ 레이저'],
      ['피버', '4연속 팝 → 10초 점수 2배'],
      ['경고', '천장이 내려와 경고선을 넘으면 끝']
    ];
    for (var ri = 0; ri < ruleData.length; ri++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[ri][0]));
      li.appendChild(el('span', '', ruleData[ri][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nbu-btn', '\u25B6 스테이지 1 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nbu-note', '20개 클리어 스테이지 · 이후 무한 서바이벌'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nbu-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nbu-card');
    pauseCard.appendChild(el('div', 'nbu-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nbu-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nbu-desc', '발사대를 세워 두고 숨을 고르세요. 준비되면 다시 조준합시다.'));
    var resumeBtn = el('button', 'nbu-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nbu-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nbu-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 스테이지 클리어 ---------------- */
    var clearVeil = el('div', 'nbu-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'nbu-card');
    clearCard.appendChild(el('div', 'nbu-ico', '\uD83C\uDF1F'));
    var clearTitle = el('div', 'nbu-over-title hot', 'STAGE CLEAR');
    clearCard.appendChild(clearTitle);
    clearCard.appendChild(el('div', 'nbu-sub', 'PRISM POP · NEXT STAGE'));
    var clearLine = el('div', 'nbu-scoreline', '+0');
    clearCard.appendChild(clearLine);
    var clearStats = el('div', 'nbu-stats');
    var clearRefs = {};
    var clearDefs = [['SCORE', 'score'], ['STAGE', 'stage'], ['POPS', 'pops'], ['BONUS', 'bonus']];
    for (var ci = 0; ci < clearDefs.length; ci++) {
      var cst = el('div', 'nbu-stat');
      cst.appendChild(el('span', '', clearDefs[ci][0]));
      var csv = el('strong', '', '0');
      cst.appendChild(csv);
      clearStats.appendChild(cst);
      clearRefs[clearDefs[ci][1]] = csv;
    }
    clearCard.appendChild(clearStats);
    var clearNextBtn = el('button', 'nbu-btn', '\u25B6 다음 스테이지');
    clearNextBtn.type = 'button';
    clearCard.appendChild(clearNextBtn);
    var clearEndBtn = el('button', 'nbu-btn2', '\uD83C\uDFC1 여기서 마치기');
    clearEndBtn.type = 'button';
    clearCard.appendChild(clearEndBtn);
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 3-5. 결과 화면 ---------------- */
    var overVeil = el('div', 'nbu-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nbu-card gm-result-card');
    overCard.appendChild(el('div', 'nbu-ico', '\uD83E\uDEE7'));
    var overTitle = el('div', 'nbu-over-title', 'BUBBLE BURST');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nbu-sub', 'NEON BUBBLE SHOOTER · PRISM POP'));
    var overScoreLine = el('div', 'nbu-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nbu-stats');
    var overRefs = {};
    var overDefs = [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['MAX COMBO', 'combo']];
    for (var oi = 0; oi < overDefs.length; oi++) {
      var ost = el('div', 'nbu-stat');
      ost.appendChild(el('span', '', overDefs[oi][0]));
      var osv = el('strong', '', '0');
      ost.appendChild(osv);
      overStats.appendChild(ost);
      overRefs[overDefs[oi][1]] = osv;
    }
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nbu-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nbu-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nbu-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-6. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';               /* ready | play | clear | over */

    var score = 0;
    var bestScore = 0;
    var stage = 1;
    var endless = false;
    var wave = 1;
    var stageGoal = 26;
    var stagePops = 0;
    var stageStartScore = 0;

    var combo = 0;
    var maxCombo = 0;
    var mult = 1;
    var popStreak = 0;

    var feverT = 0;
    var feverBannerT = 0;

    var shots = 0;
    var shotsSinceDrop = 0;
    var dropEvery = 10;

    var grid = {};                     /* grid[r] = array(cell|null), r 은 음수 가능 */
    var topR = 0;

    var shot = null;
    var cur = null;
    var next = null;
    var aimAngle = -Math.PI / 2;
    var aiming = false;
    var aimPath = null;
    var aimGhost = null;
    var aimMatch = null;
    var aimKey = '';

    var pops = [];                     /* 팝 애니메이션 */
    var falls = [];                    /* 낙하 버블 */
    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var beams = [];

    var shakeT = 0;
    var shakeDur = 0.3;
    var shakeMag = 0;
    var flashT = 0;
    var flashDur = 0.3;
    var flashA = 0;
    var flashCol = '120,240,255';

    var warnPulse = 0;
    var warned = false;

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60;
    var fpsFrames = 0;
    var fpsAcc = 0;

    var lastReported = -1;
    var reportT = 0;
    var backdrop = null;

    /* ---------------- 3-7. 캔버스 · 좌표 ---------------- */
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

    /* ---------------- 3-8. 정적 배경 캐시 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');

      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#05061a');
      bg.addColorStop(0.36, '#0a1230');
      bg.addColorStop(0.72, '#160d36');
      bg.addColorStop(1, '#05060f');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      /* 성운 덩어리 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      var blobs = [
        [120, 210, 190, 'rgba(52,230,255,0.10)'],
        [388, 336, 210, 'rgba(255,79,216,0.09)'],
        [240, 640, 250, 'rgba(169,139,255,0.07)'],
        [70, 560, 150, 'rgba(109,255,171,0.05)']
      ];
      for (var b = 0; b < blobs.length; b++) {
        var bl = blobs[b];
        var rg = g.createRadialGradient(bl[0], bl[1], 6, bl[0], bl[1], bl[2]);
        rg.addColorStop(0, bl[3]);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg;
        g.fillRect(bl[0] - bl[2], bl[1] - bl[2], bl[2] * 2, bl[2] * 2);
      }
      g.restore();

      /* 별 */
      g.save();
      for (var s = 0; s < 170; s++) {
        var sx = Math.random() * VW;
        var sy = Math.random() * VH;
        var sz = Math.random() < 0.85 ? 1 : 1.7;
        g.globalAlpha = 0.16 + Math.random() * 0.5;
        g.fillStyle = Math.random() < 0.25 ? '#ffd6f6' : '#d8feff';
        g.fillRect(sx, sy, sz, sz);
      }
      g.restore();

      /* 육각 격자 안내 (플레이 영역) */
      g.save();
      g.strokeStyle = 'rgba(52,230,255,0.055)';
      g.lineWidth = 1;
      for (var gy = GRID_TOP + 16; gy < DEAD_Y + 20; gy += ROW_H * 2) {
        g.beginPath();
        g.moveTo(BX0, gy);
        g.lineTo(BX1, gy);
        g.stroke();
      }
      for (var gx = EVEN_X0; gx <= BX1 - R; gx += COL_W * 2) {
        g.beginPath();
        g.moveTo(gx, GRID_TOP);
        g.lineTo(gx, DEAD_Y + 18);
        g.stroke();
      }
      g.restore();

      /* 좌우 레일 */
      g.save();
      var railL = g.createLinearGradient(0, 0, BX0, 0);
      railL.addColorStop(0, 'rgba(255,79,216,0.10)');
      railL.addColorStop(1, 'rgba(255,79,216,0)');
      g.fillStyle = railL;
      g.fillRect(0, GRID_TOP - 10, BX0, DEAD_Y - GRID_TOP + 40);
      var railR = g.createLinearGradient(VW, 0, BX1, 0);
      railR.addColorStop(0, 'rgba(52,230,255,0.10)');
      railR.addColorStop(1, 'rgba(52,230,255,0)');
      g.fillStyle = railR;
      g.fillRect(BX1, GRID_TOP - 10, VW - BX1, DEAD_Y - GRID_TOP + 40);
      g.strokeStyle = 'rgba(52,230,255,0.32)';
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(BX0 + 0.5, GRID_TOP - 12); g.lineTo(BX0 + 0.5, DEAD_Y + 30); g.stroke();
      g.beginPath(); g.moveTo(BX1 - 0.5, GRID_TOP - 12); g.lineTo(BX1 - 0.5, DEAD_Y + 30); g.stroke();
      g.restore();

      /* 천장 이미터 */
      g.save();
      g.shadowColor = 'rgba(52,230,255,0.6)';
      g.shadowBlur = 18;
      g.fillStyle = 'rgba(16,34,60,0.95)';
      roundRect(g, BX0 - 4, GRID_TOP - 26, BX1 - BX0 + 8, 20, 10);
      g.fill();
      g.restore();
      g.save();
      g.strokeStyle = 'rgba(52,230,255,0.55)';
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(BX0, GRID_TOP - 8); g.lineTo(BX1, GRID_TOP - 8); g.stroke();
      g.fillStyle = 'rgba(200,250,255,0.65)';
      for (var d = 0; d < 12; d++) {
        g.fillRect(BX0 + 10 + d * 39, GRID_TOP - 20, 12, 3);
      }
      g.restore();

      /* 경고선 */
      g.save();
      g.strokeStyle = 'rgba(255,84,112,0.45)';
      g.lineWidth = 1.6;
      g.setLineDash([9, 8]);
      g.beginPath();
      g.moveTo(BX0, DEAD_Y);
      g.lineTo(BX1, DEAD_Y);
      g.stroke();
      g.restore();

      /* 발사대 패드 */
      g.save();
      var padG = g.createRadialGradient(LAUNCH.x, LAUNCH.y + 14, 8, LAUNCH.x, LAUNCH.y + 14, 120);
      padG.addColorStop(0, 'rgba(52,230,255,0.16)');
      padG.addColorStop(1, 'rgba(52,230,255,0)');
      g.fillStyle = padG;
      g.fillRect(LAUNCH.x - 130, LAUNCH.y - 110, 260, 210);
      g.strokeStyle = 'rgba(52,230,255,0.30)';
      g.lineWidth = 2;
      g.beginPath(); g.arc(LAUNCH.x, LAUNCH.y + 16, 52, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
      g.beginPath(); g.arc(LAUNCH.x, LAUNCH.y + 16, 68, Math.PI * 0.18, Math.PI * 0.82); g.stroke();
      g.restore();

      /* 하단 비네트 */
      g.save();
      var vg = g.createLinearGradient(0, VH - 90, 0, VH);
      vg.addColorStop(0, 'rgba(4,6,15,0)');
      vg.addColorStop(1, 'rgba(4,6,15,0.85)');
      g.fillStyle = vg;
      g.fillRect(0, VH - 90, VW, 90);
      g.restore();

      return cvs;
    }

    /* ---------------- 3-9. 버블 스프라이트 캐시 ---------------- */
    var sprites = {};
    function spriteFor(key) {
      if (sprites[key]) { return sprites[key]; }
      var col = BY_KEY[key] || BY_KEY.cyan;
      var S = D + 18;
      var cvs = document.createElement('canvas');
      cvs.width = S;
      cvs.height = S;
      var g = cvs.getContext('2d');
      var cx = S / 2;
      var cy = S / 2;
      /* 외곽 글로우 */
      g.save();
      g.shadowColor = col.base;
      g.shadowBlur = 9;
      g.fillStyle = col.base;
      g.beginPath();
      g.arc(cx, cy, R - 0.5, 0, TAU);
      g.fill();
      g.restore();
      /* 본체 */
      var bg = g.createRadialGradient(cx - R * 0.34, cy - R * 0.38, R * 0.1, cx, cy, R);
      bg.addColorStop(0, col.light);
      bg.addColorStop(0.36, col.base);
      bg.addColorStop(0.82, col.dark);
      bg.addColorStop(1, 'rgba(6,10,20,0.92)');
      g.fillStyle = bg;
      g.beginPath();
      g.arc(cx, cy, R - 0.9, 0, TAU);
      g.fill();
      /* 림 */
      g.strokeStyle = 'rgba(255,255,255,0.42)';
      g.lineWidth = 1.3;
      g.beginPath();
      g.arc(cx, cy, R - 1.4, 0, TAU);
      g.stroke();
      /* 하이라이트 */
      g.save();
      g.globalAlpha = 0.72;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(cx - R * 0.33, cy - R * 0.42, R * 0.24, R * 0.17, -0.6, 0, TAU);
      g.fill();
      g.restore();
      g.save();
      g.globalAlpha = 0.28;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(cx - R * 0.05, cy + R * 0.58, R * 0.1, 0, TAU);
      g.fill();
      g.restore();
      sprites[key] = cvs;
      return cvs;
    }

    /* ---------------- 3-10. 격자 ---------------- */
    function rowCols(r) { return mod2(r) === 0 ? COLS_E : COLS_O; }
    function cellXAt(r, c) { return (mod2(r) === 0 ? EVEN_X0 : ODD_X0) + c * COL_W; }
    function cellYAt(r) { return GRID_TOP + R + (r - topR) * ROW_H; }

    function rowArr(r) {
      var a = grid[r];
      if (!a) { a = new Array(rowCols(r)); for (var i = 0; i < a.length; i++) { a[i] = null; } grid[r] = a; }
      return a;
    }
    function cellAt(r, c) {
      var a = grid[r];
      if (!a) { return null; }
      return a[c] || null;
    }
    function setCell(r, c, cell) {
      var a = rowArr(r);
      if (c < 0 || c >= a.length) { return null; }
      a[c] = cell;
      return cell;
    }
    function clearCell(cell) {
      var a = grid[cell.r];
      if (a && a[cell.c] === cell) { a[cell.c] = null; }
    }
    function newCell(r, c, color, type) {
      return {
        r: r, c: c, color: color, type: type || 'normal',
        scale: 0, born: tGlobal, pulse: Math.random() * TAU
      };
    }

    var NB_E = [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
    var NB_O = [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]];
    function neighborsOf(r, c, out) {
      var t = mod2(r) === 0 ? NB_E : NB_O;
      out = out || [];
      for (var i = 0; i < 6; i++) {
        var nr = r + t[i][0];
        var nc = c + t[i][1];
        if (nr < topR) { continue; }
        if (nc < 0 || nc >= rowCols(nr)) { continue; }
        out.push([nr, nc]);
      }
      return out;
    }

    function eachCell(fn) {
      for (var k in grid) {
        var a = grid[k];
        if (!a) { continue; }
        var r = parseInt(k, 10);
        for (var c = 0; c < a.length; c++) {
          if (a[c]) { fn(a[c], r, c); }
        }
      }
    }
    function cellCount() {
      var n = 0;
      eachCell(function () { n++; });
      return n;
    }

    /* ---------------- 3-11. 스테이지 구성 ---------------- */
    function stageConfig(n) {
      var rows = Math.min(9, 5 + Math.floor((n - 1) / 3));
      var colors = Math.min(6, 3 + Math.floor((n - 1) / 5));
      var goal = 24 + n * 4;
      return { rows: rows, colors: colors, goal: goal, dropEvery: Math.max(7, 11 - Math.floor(n / 4)) };
    }

    function colorPool() {
      var n = endless ? 6 : stageConfig(stage).colors;
      var out = [];
      for (var i = 0; i < n; i++) { out.push(PAL[i].key); }
      return out;
    }

    function resetGrid() {
      grid = {};
      topR = 0;
      pops.length = 0;
      falls.length = 0;
      beams.length = 0;
    }

    function fillStage() {
      resetGrid();
      var cfg = stageConfig(stage);
      var pool = colorPool();
      for (var r = 0; r < cfg.rows; r++) {
        var n = rowCols(r);
        for (var c = 0; c < n; c++) {
          if (r >= cfg.rows - 1 && Math.random() < 0.45) { continue; }
          setCell(r, c, newCell(r, c, pick(pool), 'normal'));
        }
      }
      /* 시작할 때 특수 버블 1~2개를 섞어 둔다 */
      var specials = 1 + (stage > 6 ? 1 : 0);
      for (var s = 0; s < specials; s++) {
        var rr = rndi(0, cfg.rows - 2);
        var cc = rndi(0, rowCols(rr) - 1);
        var cell = cellAt(rr, cc);
        if (cell) { cell.type = Math.random() < 0.6 ? 'bomb' : (Math.random() < 0.5 ? 'laserH' : 'laserD'); }
      }
      stagePops = 0;
      stageGoal = cfg.goal;
      dropEvery = endless ? 6 : cfg.dropEvery;
      shotsSinceDrop = 0;
      stageStartScore = score;
      warned = false;
    }

    function randomBubble(bonusPrism) {
      var pool = colorPool();
      var specialChance = (endless ? 0.075 : 0.05) + (feverT > 0 ? 0.06 : 0) + (bonusPrism ? 0.5 : 0);
      var roll = Math.random();
      if (roll < specialChance) {
        var r2 = Math.random();
        if (r2 < 0.34) { return { color: 'prism', type: 'prism' }; }
        if (r2 < 0.68) { return { color: pick(pool), type: 'bomb' }; }
        return { color: pick(pool), type: Math.random() < 0.55 ? 'laserH' : 'laserD' };
      }
      return { color: pick(pool), type: 'normal' };
    }

    function nextPair() {
      if (!cur) { cur = randomBubble(); }
      next = randomBubble(feverBannerT > 0);
    }

    /* ---------------- 3-12. 조준 트레이스 ---------------- */
    function hitsBubbleAt(x, y) {
      var rr0 = topR + Math.round((y - GRID_TOP - R) / ROW_H);
      for (var r = rr0 - 1; r <= rr0 + 1; r++) {
        var a = grid[r];
        if (!a) { continue; }
        var cy = cellYAt(r);
        if (Math.abs(cy - y) > R * 2) { continue; }
        for (var c = 0; c < a.length; c++) {
          if (!a[c]) { continue; }
          var dx = cellXAt(r, c) - x;
          var dy = cy - y;
          if (dx * dx + dy * dy < (R * 1.86) * (R * 1.86)) { return true; }
        }
      }
      return false;
    }

    function traceAim(ang, maxBounces) {
      var ox = LAUNCH.x;
      var oy = LAUNCH.y - 10;
      var vx = Math.cos(ang);
      var vy = Math.sin(ang);
      var x = ox;
      var y = oy;
      var pts = [{ x: x, y: y }];
      var b = 0;
      var step = 5;
      var hit = null;
      for (var i = 0; i < 460; i++) {
        x += vx * step;
        y += vy * step;
        if (x < BX0 + R) { x = BX0 + R; vx = -vx; b++; pts.push({ x: x, y: y }); if (b > maxBounces) { break; } }
        else if (x > BX1 - R) { x = BX1 - R; vx = -vx; b++; pts.push({ x: x, y: y }); if (b > maxBounces) { break; } }
        if (y <= GRID_TOP + R) { hit = { x: x, y: y, kind: 'ceil' }; break; }
        if (hitsBubbleAt(x, y)) { hit = { x: x, y: y, kind: 'cell' }; break; }
        if (y > VH) { break; }
      }
      pts.push({ x: x, y: y });
      return { pts: pts, hit: hit };
    }

    function snapCellFor(px, py) {
      var r0 = topR + Math.round((py - GRID_TOP - R) / ROW_H);
      var best = null;
      var bd = 1e9;
      for (var r = Math.max(topR, r0 - 1); r <= r0 + 1; r++) {
        var n = rowCols(r);
        for (var c = 0; c < n; c++) {
          if (cellAt(r, c)) { continue; }
          var dx = cellXAt(r, c) - px;
          var dy = cellYAt(r) - py;
          var d = dx * dx + dy * dy;
          if (d < bd) { bd = d; best = { r: r, c: c }; }
        }
      }
      if (!best) { return null; }
      if (best.r === topR) { return best; }
      /* 위쪽/옆에 붙을 버블이 있어야 한다 */
      if (isAttachable(best.r, best.c)) { return best; }
      /* 가까운 빈 이웃으로 재탐색 */
      var cands = neighborsOf(best.r, best.c, []);
      var b2 = null;
      var d2 = 1e9;
      for (var i = 0; i < cands.length; i++) {
        var nr = cands[i][0];
        var nc = cands[i][1];
        if (cellAt(nr, nc)) { continue; }
        if (nr !== topR && !isAttachable(nr, nc)) { continue; }
        var ddx = cellXAt(nr, nc) - px;
        var ddy = cellYAt(nr) - py;
        var dd = ddx * ddx + ddy * ddy;
        if (dd < d2) { d2 = dd; b2 = { r: nr, c: nc }; }
      }
      return b2 || best;
    }

    function isAttachable(r, c) {
      if (r === topR) { return true; }
      var nb = neighborsOf(r, c, []);
      for (var i = 0; i < nb.length; i++) {
        if (cellAt(nb[i][0], nb[i][1])) { return true; }
      }
      return false;
    }

    /* ---------------- 3-13. 클러스터 · 매칭 ---------------- */
    function sameColor(a, b) {
      if (!a || !b) { return false; }
      if (a === 'prism' || b === 'prism') { return true; }
      return a === b;
    }

    function clusterFrom(r, c, color) {
      var start = cellAt(r, c);
      if (!start) { return []; }
      var seen = {};
      var out = [];
      var q = [[r, c]];
      seen[r + ',' + c] = 1;
      while (q.length) {
        var cur2 = q.shift();
        var cell = cellAt(cur2[0], cur2[1]);
        if (!cell) { continue; }
        out.push(cell);
        var nb = neighborsOf(cur2[0], cur2[1], []);
        for (var i = 0; i < nb.length; i++) {
          var k = nb[i][0] + ',' + nb[i][1];
          if (seen[k]) { continue; }
          var o = cellAt(nb[i][0], nb[i][1]);
          if (!o) { continue; }
          if (!sameColor(o.color, color)) { continue; }
          seen[k] = 1;
          q.push([nb[i][0], nb[i][1]]);
        }
      }
      return out;
    }

    function bestColorForPrism(r, c) {
      var nb = neighborsOf(r, c, []);
      var tally = {};
      for (var i = 0; i < nb.length; i++) {
        var o = cellAt(nb[i][0], nb[i][1]);
        if (!o || o.color === 'prism') { continue; }
        tally[o.color] = (tally[o.color] || 0) + 1;
      }
      var bestC = null;
      var bestN = 0;
      for (var k in tally) {
        if (tally[k] > bestN) { bestN = tally[k]; bestC = k; }
      }
      return bestC || 'cyan';
    }

    /* ---------------- 3-14. 특수 버블 효과 ---------------- */
    function cellsAlongRay(cell, dx, dy) {
      var ox = cellXAt(cell.r, cell.c);
      var oy = cellYAt(cell.r);
      var out = [];
      eachCell(function (o) {
        if (o === cell) { return; }
        var vx = cellXAt(o.r, o.c) - ox;
        var vy = cellYAt(o.r) - oy;
        var proj = vx * dx + vy * dy;
        if (proj <= 0) { return; }
        var perp = Math.abs(vx * dy - vy * dx);
        if (perp < R * 0.95) { out.push(o); }
      });
      return out;
    }

    function expandSpecials(list) {
      var seen = {};
      var out = [];
      var q = list.slice();
      var guard = 0;
      while (q.length && guard < 900) {
        guard++;
        var cell = q.shift();
        var key = cell.r + ',' + cell.c;
        if (seen[key]) { continue; }
        seen[key] = 1;
        out.push(cell);
        if (cell.type === 'bomb') {
          var rr = cell.r;
          var cc = cell.c;
          eachCell(function (o) {
            if (o === cell) { return; }
            if (Math.abs(o.r - rr) > 2) { return; }
            var dx = cellXAt(o.r, o.c) - cellXAt(rr, cc);
            var dy = cellYAt(o.r) - cellYAt(rr);
            if (dx * dx + dy * dy <= (R * 4.6) * (R * 4.6)) { q.push(o); }
          });
        } else if (cell.type === 'laserH') {
          var row = cellsAlongRay(cell, 1, 0);
          for (var i = 0; i < row.length; i++) { q.push(row[i]); }
          beams.push({ x: 0, y: cellYAt(cell.r), w: VW, t: 0, life: 0.34, col: '52,230,255' });
          SFX.laser();
        } else if (cell.type === 'laserD') {
          var d1 = cellsAlongRay(cell, 0.5, 0.866);
          var d2 = cellsAlongRay(cell, 0.5, -0.866);
          for (var j = 0; j < d1.length; j++) { q.push(d1[j]); }
          for (var k2 = 0; k2 < d2.length; k2++) { q.push(d2[k2]); }
          beams.push({ x: cellXAt(cell.r, cell.c), y: cellYAt(cell.r), w: VW, t: 0, life: 0.34, col: '169,139,255', diag: true });
          SFX.laser();
        }
      }
      return out;
    }

    /* ---------------- 3-15. 팝 · 낙하 ---------------- */
    function popCells(list, cause) {
      var unique = [];
      var seen = {};
      for (var i = 0; i < list.length; i++) {
        var cell = list[i];
        if (!cell) { continue; }
        var k = cell.r + ',' + cell.c;
        if (seen[k] || !cellAt(cell.r, cell.c)) { continue; }
        seen[k] = 1;
        unique.push(cell);
      }
      if (!unique.length) { return 0; }

      var gain = 0;
      for (var j = 0; j < unique.length; j++) {
        var o = unique[j];
        var x = cellXAt(o.r, o.c);
        var y = cellYAt(o.r);
        var col = o.color === 'prism' ? C.gold : (BY_KEY[o.color] || BY_KEY.cyan).base;
        pops.push({ x: x, y: y, color: col, t: 0, life: 0.36, colorKey: o.color, type: o.type });
        burst(x, y, col, 7 + Math.min(8, cause === 'shot' ? 3 : 5), 200);
        clearCell(o);
        gain += 62;
        if (o.type !== 'normal') { gain += 55; }
      }

      /* 팝 충격파 링 */
      var cx = 0;
      var cy = 0;
      for (var m = 0; m < unique.length; m++) {
        cx += cellXAt(unique[m].r, unique[m].c);
        cy += cellYAt(unique[m].r);
      }
      cx /= unique.length;
      cy /= unique.length;
      rings.push({ x: cx, y: cy, r: R * 0.8, vr: 300, t: 0, life: 0.42, col: '200,250,255', lw: 2.4 });

      if (cause === 'bomb') {
        shake(0.34, 7);
        flash('255,154,77', 0.16, 0.26);
        SFX.bomb();
      } else if (cause === 'laser') {
        shake(0.2, 4.5);
      }

      stagePops += unique.length;
      return unique.length;
    }

    function dropFloating() {
      /* 천장(topR 행)에서 닿지 않는 버블은 떨어진다 */
      var seen = {};
      var q = [];
      var a = grid[topR];
      if (a) {
        for (var c = 0; c < a.length; c++) {
          if (a[c]) { seen[topR + ',' + c] = 1; q.push([topR, c]); }
        }
      }
      while (q.length) {
        var cur2 = q.shift();
        var nb = neighborsOf(cur2[0], cur2[1], []);
        for (var i = 0; i < nb.length; i++) {
          var k = nb[i][0] + ',' + nb[i][1];
          if (seen[k]) { continue; }
          if (!cellAt(nb[i][0], nb[i][1])) { continue; }
          seen[k] = 1;
          q.push([nb[i][0], nb[i][1]]);
        }
      }
      var loose = [];
      eachCell(function (cell) {
        if (!seen[cell.r + ',' + cell.c]) { loose.push(cell); }
      });
      if (!loose.length) { return 0; }
      var gain = 0;
      for (var j = 0; j < loose.length; j++) {
        var cell = loose[j];
        var x = cellXAt(cell.r, cell.c);
        var y = cellYAt(cell.r);
        var col = cell.color === 'prism' ? C.gold : (BY_KEY[cell.color] || BY_KEY.cyan).base;
        falls.push({
          x: x, y: y, vy: rnd(90, 150), vx: rnd(-46, 46),
          rot: 0, rv: rnd(-4.2, 4.2), color: cell.color, type: cell.type,
          life: 2.4, t: 0, alpha: 1
        });
        burst(x, y, col, 3, 110);
        clearCell(cell);
        gain += 44;
      }
      SFX.drop(Math.min(7, loose.length));
      addText(240, DEAD_Y - 74, 'AVALANCHE +' + loose.length, C.gold2, 17, 1.15);
      shake(0.16, 3);
      return loose.length;
    }

    /* ---------------- 3-16. 점수 · 콤보 · 피버 ---------------- */
    function applyScore(base, label) {
      var m = mult * (feverT > 0 ? 2 : 1);
      var gain = Math.round(base * m);
      score += gain;
      if (label) { addText(240 + rnd(-30, 30), LAUNCH.y - 120, '+' + fmt(gain) + (feverT > 0 ? ' ×2' : ''), C.gold2, 15, 1); }
      return gain;
    }

    function registerPop(popped) {
      if (popped > 0) {
        combo++;
        popStreak++;
        maxCombo = Math.max(maxCombo, combo);
        mult = Math.min(2.5, 1 + Math.min(combo, 15) * 0.1);
        SFX.pop(combo);
        if (combo >= 3) {
          addText(LAUNCH.x + rnd(-20, 20), LAUNCH.y - 168, 'COMBO ×' + mult.toFixed(1), C.pink2, 14, 1);
        }
        if (popStreak >= 4) { startFever(); }
      } else {
        combo = 0;
        popStreak = 0;
        mult = 1;
      }
    }

    function startFever() {
      popStreak = 0;
      if (feverT > 0) { feverT = FEVER_TIME; return; }
      feverT = FEVER_TIME;
      feverBannerT = 1.9;
      addBanner('PRISM FEVER!', '10초 점수 2배 · 2차 반사 조준 · 프리즘 확률 UP', C.gold, 1.9);
      SFX.fever();
      flash('255,212,92', 0.2, 0.5);
      shake(0.3, 5);
      /* 다음 버블을 프리즘으로 */
      if (next && Math.random() < 0.75) { next = { color: 'prism', type: 'prism' }; }
    }

    /* 목표 달성 · 게임 오버 판정 */
    function afterSettle() {
      if (phase !== 'play') { return; }
      if (!endless && stagePops >= stageGoal) { stageClear(); return; }
      if (cellCount() === 0) {
        if (endless) { wave++; addRow(false); return; }
        stageClear();
        return;
      }
      /* 경고선 체크 */
      var dead = false;
      eachCell(function (cell) {
        if (cellYAt(cell.r) + R >= DEAD_Y) { dead = true; }
      });
      if (dead) { endRun(); }
    }

    /* ---------------- 3-17. 천장 하강 ---------------- */
    function addRow(random) {
      topR--;
      var r = topR;
      var n = rowCols(r);
      var pool = colorPool();
      var a = rowArr(r);
      var gap = 0.1 + Math.min(0.2, (endless ? wave : stage) * 0.01);
      for (var c = 0; c < n; c++) {
        if (Math.random() < gap) { continue; }
        a[c] = newCell(r, c, pick(pool), 'normal');
      }
      /* 특수 버블이 가끔 섞인다 */
      if (Math.random() < 0.14) {
        var cc = rndi(0, n - 1);
        if (a[cc]) { a[cc].type = Math.random() < 0.6 ? 'bomb' : 'laserH'; }
      }
      shotsSinceDrop = 0;
      shake(0.22, 4);
      SFX.warn();
      addBanner('CEILING DOWN', '천장이 한 줄 내려왔습니다!', C.red, 1.1);
      /* 밀려 내려간 버블이 경고선을 넘으면 끝 */
      var dead = false;
      eachCell(function (cell) {
        if (cellYAt(cell.r) + R >= DEAD_Y) { dead = true; }
      });
      if (dead) { endRun(); }
    }

    /* ---------------- 3-18. 발사 ---------------- */
    function fire(ang) {
      if (phase !== 'play' || over || paused || destroyed) { return false; }
      if (shot) { return false; }
      if (!cur) { cur = randomBubble(); }
      var a = clamp(ang, -Math.PI + 0.18, -0.18);
      shot = {
        x: LAUNCH.x, y: LAUNCH.y - 12,
        vx: Math.cos(a) * SHOT_SPEED, vy: Math.sin(a) * SHOT_SPEED,
        color: cur.color, type: cur.type, trail: [], t: 0
      };
      cur = next || randomBubble();
      next = randomBubble(feverBannerT > 0);
      cur.scale = 0;
      aiming = false;
      aimPath = null;
      aimGhost = null;
      aimMatch = null;
      aimKey = '';
      shots++;
      shotsSinceDrop++;
      SFX.shoot();
      return true;
    }

    function spawnFor(cell, key) {
      /* 착탄한 버블 생성 + 매칭 */
      var color = key.color === 'prism' ? 'prism' : key.color;
      var cellObj = setCell(cell.r, cell.c, newCell(cell.r, cell.c, color, key.type));
      var x = cellXAt(cell.r, cell.c);
      var y = cellYAt(cell.r);
      rings.push({ x: x, y: y, r: R * 0.4, vr: 180, t: 0, life: 0.3, col: '200,250,255', lw: 2 });
      return cellObj;
    }

    function landShot(s) {
      var cell = snapCellFor(s.x, s.y);
      if (!cell) { shot = null; return; }
      var obj = spawnFor(cell, { color: s.color, type: s.type });
      if (!obj) { shot = null; return; }
      var cx = cellXAt(cell.r, cell.c);
      var cy = cellYAt(cell.r);

      var popped = 0;
      var list = [];

      if (obj.type === 'bomb' || obj.type === 'laserH' || obj.type === 'laserD') {
        list = expandSpecials([obj]);
        popped = popCells(list, obj.type === 'bomb' ? 'bomb' : 'laser');
        if (obj.type === 'bomb') { SFX.bomb(); }
      } else {
        var matchColor = obj.color === 'prism' ? bestColorForPrism(cell.r, cell.c) : obj.color;
        var cluster = clusterFrom(cell.r, cell.c, matchColor);
        if (cluster.length >= 3) {
          var expanded = expandSpecials(cluster);
          popped = popCells(expanded, 'shot');
          if (obj.color === 'prism') { SFX.prism(); }
        }
      }

      if (popped > 0) {
        var dropped = dropFloating();
        var base = popped * 62 + Math.max(0, popped - 3) * 20 + dropped * 88;
        applyScore(base, true);
        registerPop(popped + dropped);
        if (popped >= 6) { addBanner('MEGA POP!', popped + '개 연쇄 팝', C.cyan, 1.2); }
      } else {
        SFX.land();
        registerPop(0);
      }

      shot = null;
      if (phase === 'play' && shotsSinceDrop >= dropEvery) { addRow(true); }
      afterSettle();
      reportScore(false);
    }

    /* ---------------- 3-19. 연출 헬퍼 ---------------- */
    function burst(x, y, color, n, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        var v = rnd(spd * 0.25, spd);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: rnd(0.28, 0.62), t: 0, size: rnd(1.6, 3.6), color: color, g: 260
        });
      }
    }
    function addText(x, y, text, color, size, life) {
      texts.push({ x: x, y: y, text: text, color: color, size: size || 14, t: 0, life: life || 0.9, vy: -34 });
    }
    function addBanner(title, sub, color, life) {
      banners.push({ title: title, sub: sub || '', color: color || C.cyan, t: 0, life: life || 1.4 });
    }
    function shake(dur, mag) {
      shakeDur = dur; shakeT = dur; shakeMag = mag;
    }
    function flash(col, a, dur) {
      flashCol = col; flashA = a; flashDur = dur; flashT = dur;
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
        p.vx *= 0.985;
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
        var bn = banners[i];
        bn.t += dt;
        if (bn.t >= bn.life) { banners.splice(i, 1); }
      }
      for (i = pops.length - 1; i >= 0; i--) {
        var po = pops[i];
        po.t += dt;
        if (po.t >= po.life) { pops.splice(i, 1); }
      }
      for (i = falls.length - 1; i >= 0; i--) {
        var fa = falls[i];
        fa.t += dt;
        fa.vy += 900 * dt;
        fa.x += fa.vx * dt;
        fa.y += fa.vy * dt;
        fa.rot += fa.rv * dt;
        if (fa.y > VH + 40 || fa.t > fa.life) { falls.splice(i, 1); }
      }
      for (i = beams.length - 1; i >= 0; i--) {
        var bm = beams[i];
        bm.t += dt;
        if (bm.t >= bm.life) { beams.splice(i, 1); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      if (feverBannerT > 0) { feverBannerT = Math.max(0, feverBannerT - dt); }
    }

    /* ---------------- 3-20. 업데이트 ---------------- */
    function updateShot(dt) {
      if (!shot) { return; }
      var s = shot;
      var steps = Math.max(1, Math.ceil((Math.abs(s.vx) + Math.abs(s.vy)) * dt / 9));
      var sub = dt / steps;
      for (var i = 0; i < steps && shot; i++) {
        s.x += s.vx * sub;
        s.y += s.vy * sub;
        s.t += sub;
        if (s.x < BX0 + R) { s.x = BX0 + R; s.vx = -s.vx; SFX.bump(); rings.push({ x: BX0 + R, y: s.y, r: R * 0.4, vr: 160, t: 0, life: 0.24, col: '52,230,255', lw: 1.6 }); }
        else if (s.x > BX1 - R) { s.x = BX1 - R; s.vx = -s.vx; SFX.bump(); rings.push({ x: BX1 - R, y: s.y, r: R * 0.4, vr: 160, t: 0, life: 0.24, col: '52,230,255', lw: 1.6 }); }
        if (s.trail.length === 0 || Math.abs(s.trail[s.trail.length - 1].x - s.x) + Math.abs(s.trail[s.trail.length - 1].y - s.y) > 6) {
          s.trail.push({ x: s.x, y: s.y });
          if (s.trail.length > 16) { s.trail.shift(); }
        }
        if (s.y <= GRID_TOP + R) {
          s.y = GRID_TOP + R;
          landShot(s);
          break;
        }
        if (hitsBubbleAt(s.x, s.y)) {
          landShot(s);
          break;
        }
        if (s.y > VH) { shot = null; break; }
      }
    }

    function updateAim() {
      var bounces = feverT > 0 ? 4 : 2;
      var key = aimAngle.toFixed(3) + '|' + bounces + '|' + cellCount() + '|' + topR;
      if (key === aimKey) { return; }
      aimKey = key;
      var tr = traceAim(aimAngle, bounces);
      aimPath = tr.pts;
      if (tr.hit) {
        var cell = snapCellFor(tr.hit.x, tr.hit.y);
        aimGhost = cell ? { r: cell.r, c: cell.c, x: cellXAt(cell.r, cell.c), y: cellYAt(cell.r) } : null;
        if (cell && cur) {
          var color = cur.color === 'prism' ? bestColorForPrism(cell.r, cell.c) : cur.color;
          /* 가상 배치 후 클러스터 크기 미리보기 */
          var test = newCell(cell.r, cell.c, cur.color, cur.type);
          setCell(cell.r, cell.c, test);
          var cl = clusterFrom(cell.r, cell.c, color);
          if (cur.type !== 'normal') { cl = expandSpecials([test]); }
          clearCell(test);
          aimMatch = (cur.type !== 'normal' || cl.length >= 3) ? cl : null;
        } else {
          aimMatch = null;
        }
      } else {
        aimGhost = null;
        aimMatch = null;
      }
    }

    function update(dt) {
      updateFX(dt);
      if (phase === 'play') {
        if (feverT > 0) {
          feverT = Math.max(0, feverT - dt);
          if (feverT === 0) { addBanner('FEVER END', '콤보를 다시 쌓아 프리즘 피버를 노리세요', C.steel, 1.1); }
        }
        updateShot(dt);
        if (aiming && !shot) { updateAim(); }
        var danger = false;
        eachCell(function (cell) {
          if (cellYAt(cell.r) + R > DEAD_Y - 80) { danger = true; }
        });
        warnPulse += dt;
        if (danger && !warned) { warned = true; SFX.warn(); }
        if (!danger) { warned = false; }
        if (score !== lastReported && reportT <= 0) { reportScore(false); }
        if (reportT > 0) { reportT -= dt; }
      } else {
        warnPulse += dt;
      }
      tGlobal += 0;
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

    /* ---------------- 3-21. 그리기 ---------------- */
    function drawBubbleAt(colorKey, type, x, y, scale, alpha, rot) {
      var sc = scale == null ? 1 : scale;
      var al = alpha == null ? 1 : alpha;
      if (sc <= 0.01) { return; }
      ctx.save();
      ctx.globalAlpha = al;
      ctx.translate(x, y);
      if (rot) { ctx.rotate(rot); }
      ctx.scale(sc, sc);

      if (colorKey === 'prism') {
        /* 무지개 프리즘 */
        ctx.save();
        ctx.shadowColor = 'rgba(255,255,255,0.85)';
        ctx.shadowBlur = 12;
        var pg = ctx.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.1, 0, 0, R);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.5, 'rgba(230,240,255,0.9)');
        pg.addColorStop(1, 'rgba(120,110,180,0.9)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, R - 1, 0, TAU);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.lineWidth = 3.4;
        ctx.globalAlpha = al * 0.92;
        for (var i = 0; i < 6; i++) {
          ctx.strokeStyle = PAL[i].base;
          ctx.beginPath();
          ctx.arc(0, 0, R - 3.5, i * TAU / 6 + tGlobal * 0.9, i * TAU / 6 + tGlobal * 0.9 + TAU / 8);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        ctx.drawImage(spriteFor(colorKey), -D / 2 - 9, -D / 2 - 9);
      }

      if (type === 'bomb') {
        ctx.save();
        ctx.fillStyle = 'rgba(8,10,22,0.86)';
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.66, 0, TAU);
        ctx.fill();
        ctx.font = '700 ' + Math.round(R * 1.15) + 'px ' + EMOJI_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('\uD83D\uDCA3', 0, 1);
        ctx.restore();
      } else if (type === 'laserH') {
        ctx.save();
        ctx.strokeStyle = 'rgba(200,250,255,0.95)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-R * 0.72, 0);
        ctx.lineTo(R * 0.72, 0);
        ctx.stroke();
        ctx.font = '700 ' + Math.round(R * 1.05) + 'px ' + EMOJI_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('\u26A1', 0, -R * 0.36);
        ctx.restore();
      } else if (type === 'laserD') {
        ctx.save();
        ctx.strokeStyle = 'rgba(231,221,255,0.95)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-R * 0.62, R * 0.62);
        ctx.lineTo(R * 0.62, -R * 0.62);
        ctx.moveTo(-R * 0.62, -R * 0.62);
        ctx.lineTo(R * 0.62, R * 0.62);
        ctx.stroke();
        ctx.font = '700 ' + Math.round(R * 1.0) + 'px ' + EMOJI_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('\u26A1', 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    function drawGrid() {
      var t = tGlobal;
      eachCell(function (cell) {
        var x = cellXAt(cell.r, cell.c);
        var y = cellYAt(cell.r);
        if (y < GRID_TOP - R * 2 || y > VH + R * 2) { return; }
        var sc = cell.scale < 1 ? cell.scale : 1;
        var bob = Math.sin(t * 1.8 + cell.pulse) * 0.7;
        drawBubbleAt(cell.color, cell.type, x, y + bob, sc, 1, 0);
      });

      /* 착탄 예고 링 */
      if (aimMatch && aimMatch.length) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,212,92,0.9)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 4]);
        for (var i = 0; i < aimMatch.length; i++) {
          var m = aimMatch[i];
          ctx.beginPath();
          ctx.arc(cellXAt(m.r, m.c), cellYAt(m.r), R + 2.5, 0, TAU);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (aimGhost && !aimMatch) {
        ctx.save();
        ctx.strokeStyle = 'rgba(200,250,255,0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.arc(aimGhost.x, aimGhost.y, R - 1, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    function drawAim() {
      if (!aiming || shot || phase !== 'play') { return; }
      if (!aimPath) { return; }
      ctx.save();
      /* 반사 조준선 */
      ctx.strokeStyle = feverT > 0 ? 'rgba(255,212,92,0.85)' : 'rgba(200,250,255,0.7)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 8]);
      ctx.lineDashOffset = -(tGlobal * 60) % 15;
      ctx.beginPath();
      ctx.moveTo(aimPath[0].x, aimPath[0].y);
      for (var i = 1; i < aimPath.length; i++) {
        ctx.lineTo(aimPath[i].x, aimPath[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;

      /* 벽 반사 지점 */
      for (var r = 1; r < aimPath.length - 1; r++) {
        ctx.strokeStyle = 'rgba(52,230,255,0.7)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(aimPath[r].x, aimPath[r].y, 4.5, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawLauncher() {
      var t = tGlobal;
      var x = LAUNCH.x;
      var y = LAUNCH.y;

      /* 발사대 베이스 */
      ctx.save();
      var bg2 = ctx.createRadialGradient(x, y + 22, 4, x, y + 22, 46);
      bg2.addColorStop(0, 'rgba(52,230,255,0.28)');
      bg2.addColorStop(1, 'rgba(52,230,255,0)');
      ctx.fillStyle = bg2;
      ctx.beginPath();
      ctx.ellipse(x, y + 22, 46, 20, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 발사대 포신 */
      ctx.save();
      ctx.translate(x, y + 4);
      ctx.rotate(aimAngle + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-11, 6);
      ctx.lineTo(-8, -34);
      ctx.lineTo(8, -34);
      ctx.lineTo(11, 6);
      ctx.closePath();
      var bg3 = ctx.createLinearGradient(-11, 0, 11, 0);
      bg3.addColorStop(0, '#0d1a2e');
      bg3.addColorStop(0.42, '#2a4a72');
      bg3.addColorStop(0.6, '#1b3352');
      bg3.addColorStop(1, '#0a1424');
      ctx.fillStyle = bg3;
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,230,255,0.75)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      /* 머즐 링 */
      ctx.strokeStyle = 'rgba(200,250,255,0.9)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, -33, 8.5, 3.4, 0, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(52,230,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, -33, 6.2, 2.2, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 현재 버블 */
      if (cur) {
        var sc = cur.scale < 1 ? cur.scale : 1;
        var bob = Math.sin(t * 3.4) * 2;
        drawBubbleAt(cur.color, cur.type, x, y + bob, sc, 1, Math.sin(t * 1.4) * 0.06);
      }

      /* 다음 버블 */
      if (next) {
        ctx.save();
        ctx.globalAlpha = 0.9;
        drawBubbleAt(next.color, next.type, x + 78, y + 8, 0.62, 0.9, 0);
        ctx.restore();
        ctx.save();
        ctx.fillStyle = 'rgba(159,180,216,0.75)';
        ctx.font = '700 9px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('NEXT', x + 78, y + 40);
        ctx.restore();
      }

      /* 콤보 칩 */
      if (combo > 1) {
        ctx.save();
        ctx.textAlign = 'left';
        var cw = 96;
        var cx0 = 20;
        var cy0 = y - 22;
        ctx.fillStyle = 'rgba(255,79,216,0.16)';
        roundRect(ctx, cx0, cy0, cw, 26, 9);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,79,216,0.55)';
        ctx.lineWidth = 1.2;
        roundRect(ctx, cx0, cy0, cw, 26, 9);
        ctx.stroke();
        ctx.fillStyle = '#ffd6f6';
        ctx.font = '800 12px ' + FONT;
        ctx.fillText('COMBO ' + combo, cx0 + 10, cy0 + 17);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#fff2b0';
        ctx.fillText('×' + mult.toFixed(1), cx0 + cw - 9, cy0 + 17);
        ctx.restore();
      }
    }

    function drawHUD() {
      /* 상단 바 */
      ctx.save();
      var hg = ctx.createLinearGradient(0, 0, 0, 96);
      hg.addColorStop(0, 'rgba(6,10,24,0.92)');
      hg.addColorStop(1, 'rgba(6,10,24,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, VW, 100);
      ctx.restore();

      /* 스테이지 칩 */
      ctx.save();
      ctx.fillStyle = 'rgba(52,230,255,0.12)';
      roundRect(ctx, 14, 14, 108, 30, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,230,255,0.5)';
      ctx.lineWidth = 1.3;
      roundRect(ctx, 14, 14, 108, 30, 10);
      ctx.stroke();
      ctx.fillStyle = '#c8faff';
      ctx.font = '800 12.5px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(endless ? ('WAVE ' + wave) : ('STAGE ' + stage + '/' + MAX_STAGE), 26, 30);
      ctx.restore();

      /* 목표 진행 바 */
      ctx.save();
      var bw = 108;
      var prog = endless ? 1 : clamp(stagePops / stageGoal, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      roundRect(ctx, 14, 50, bw, 7, 3.5);
      ctx.fill();
      var pg = ctx.createLinearGradient(14, 0, 14 + bw, 0);
      pg.addColorStop(0, '#34e6ff');
      pg.addColorStop(1, endless ? '#ff4fd8' : '#6dffab');
      ctx.fillStyle = pg;
      roundRect(ctx, 14, 50, Math.max(4, bw * prog), 7, 3.5);
      ctx.fill();
      ctx.restore();

      /* 점수 */
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(200,250,255,0.72)';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillText('SCORE', VW / 2, 22);
      ctx.fillStyle = '#eef9ff';
      ctx.font = '900 30px ' + FONT;
      ctx.shadowColor = 'rgba(52,230,255,0.55)';
      ctx.shadowBlur = 12;
      ctx.fillText(fmt(score), VW / 2, 52);
      ctx.restore();

      /* 최고 기록 */
      ctx.save();
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(200,250,255,0.6)';
      ctx.font = '800 9.5px ' + FONT;
      ctx.fillText('BEST', VW - 16, 22);
      ctx.fillStyle = '#ffd45c';
      ctx.font = '900 15px ' + FONT;
      ctx.fillText(fmt(Math.max(bestScore, score)), VW - 16, 40);
      ctx.restore();

      /* 피버 게이지 */
      if (feverT > 0) {
        var fw = VW - 60;
        var fx = 30;
        var fy = 68;
        ctx.save();
        ctx.fillStyle = 'rgba(255,212,92,0.16)';
        roundRect(ctx, fx, fy, fw, 10, 5);
        ctx.fill();
        var fg = ctx.createLinearGradient(fx, 0, fx + fw, 0);
        fg.addColorStop(0, '#ffd45c');
        fg.addColorStop(0.5, '#ff9a4d');
        fg.addColorStop(1, '#ff4fd8');
        ctx.fillStyle = fg;
        roundRect(ctx, fx, fy, Math.max(6, fw * (feverT / FEVER_TIME)), 10, 5);
        ctx.fill();
        ctx.fillStyle = '#fff2b0';
        ctx.font = '900 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('🔥 PRISM FEVER ' + feverT.toFixed(1) + 's', VW / 2, fy + 26);
        ctx.restore();
      } else if (!endless) {
        ctx.save();
        var remain = Math.max(0, stageGoal - stagePops);
        ctx.fillStyle = 'rgba(200,250,255,0.55)';
        ctx.font = '700 10px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('목표까지 ' + remain + '개', VW / 2, 76);
        ctx.restore();
      }
    }

    function drawWarning() {
      var t = tGlobal;
      var closeness = 0;
      var nearest = 1e9;
      eachCell(function (cell) {
        var y = cellYAt(cell.r);
        if (y < nearest) { nearest = y; }
      });
      var bottom = -1e9;
      eachCell(function (cell) {
        var y = cellYAt(cell.r);
        if (y > bottom) { bottom = y; }
      });
      if (bottom < 0) { return; }
      closeness = clamp(1 - (DEAD_Y - bottom) / 150, 0, 1);
      var a = 0.25 + closeness * 0.55 + Math.sin(t * 6) * 0.12 * closeness;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,84,112,' + a.toFixed(3) + ')';
      ctx.lineWidth = 2 + closeness * 1.6;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -(t * 40) % 18;
      ctx.beginPath();
      ctx.moveTo(BX0, DEAD_Y);
      ctx.lineTo(BX1, DEAD_Y);
      ctx.stroke();
      ctx.setLineDash([]);
      if (closeness > 0.45) {
        ctx.fillStyle = 'rgba(255,84,112,' + (0.55 + Math.sin(t * 8) * 0.2).toFixed(3) + ')';
        ctx.font = '900 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText('⚠ WARNING', VW / 2, DEAD_Y - 10);
      }
      ctx.restore();
    }

    function drawFX() {
      var i;
      /* 빔 */
      for (i = 0; i < beams.length; i++) {
        var bm = beams[i];
        var k = 1 - bm.t / bm.life;
        ctx.save();
        ctx.globalAlpha = k * 0.9;
        ctx.strokeStyle = 'rgba(' + bm.col + ',1)';
        ctx.lineWidth = 9 * k + 1;
        ctx.shadowColor = 'rgba(' + bm.col + ',0.9)';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        if (bm.diag) {
          ctx.moveTo(bm.x - VW, bm.y + VW * 0.866);
          ctx.lineTo(bm.x + VW, bm.y - VW * 0.866);
          ctx.moveTo(bm.x - VW, bm.y - VW * 0.866);
          ctx.lineTo(bm.x + VW, bm.y + VW * 0.866);
        } else {
          ctx.moveTo(0, bm.y);
          ctx.lineTo(VW, bm.y);
        }
        ctx.stroke();
        ctx.restore();
      }
      /* 팝 애니메이션 */
      for (i = 0; i < pops.length; i++) {
        var po = pops[i];
        var k2 = po.t / po.life;
        var sc = 1 + k2 * 0.9;
        drawBubbleAt(po.colorKey, po.type, po.x, po.y, sc, 1 - k2, 0);
        ctx.save();
        ctx.globalAlpha = (1 - k2) * 0.9;
        ctx.strokeStyle = po.color;
        ctx.lineWidth = 2.4 * (1 - k2) + 0.6;
        ctx.beginPath();
        ctx.arc(po.x, po.y, R * (1 + k2 * 1.9), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      /* 낙하 */
      for (i = 0; i < falls.length; i++) {
        var fa = falls[i];
        drawBubbleAt(fa.color, fa.type, fa.x, fa.y, 1, clamp(1 - fa.t / fa.life, 0, 1), fa.rot);
      }
      /* 파티클 */
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var pk = 1 - p.t / p.life;
        ctx.save();
        ctx.globalAlpha = pk;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * pk + 0.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      /* 링 */
      for (i = 0; i < rings.length; i++) {
        var rg = rings[i];
        var rk = 1 - rg.t / rg.life;
        ctx.save();
        ctx.globalAlpha = rk * 0.85;
        ctx.strokeStyle = 'rgba(' + rg.col + ',1)';
        ctx.lineWidth = rg.lw * rk + 0.4;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      /* 텍스트 */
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
      /* 배너 */
      for (i = 0; i < banners.length; i++) {
        var bn = banners[i];
        var k3 = bn.t / bn.life;
        var a3 = k3 < 0.16 ? k3 / 0.16 : (k3 > 0.78 ? (1 - k3) / 0.22 : 1);
        ctx.save();
        ctx.globalAlpha = clamp(a3, 0, 1);
        ctx.textAlign = 'center';
        ctx.fillStyle = bn.color;
        ctx.font = '900 26px ' + FONT;
        ctx.shadowColor = bn.color;
        ctx.shadowBlur = 18;
        ctx.fillText(bn.title, VW / 2, 300 - k3 * 12);
        if (bn.sub) {
          ctx.shadowBlur = 0;
          ctx.globalAlpha = clamp(a3, 0, 1) * 0.9;
          ctx.fillStyle = 'rgba(232,245,255,0.92)';
          ctx.font = '700 12px ' + FONT;
          ctx.fillText(bn.sub, VW / 2, 326 - k3 * 12);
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

      /* 피버 오라 */
      if (feverT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fg = ctx.createRadialGradient(VW / 2, VH * 0.55, 60, VW / 2, VH * 0.55, 420);
        fg.addColorStop(0, 'rgba(255,212,92,0.10)');
        fg.addColorStop(1, 'rgba(255,212,92,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      drawWarning();
      drawGrid();
      drawFX();
      drawAim();
      drawLauncher();
      drawHUD();

      /* 피버 배너 */
      if (feverBannerT > 0) {
        var fk = feverBannerT / 1.9;
        ctx.save();
        ctx.globalAlpha = Math.min(1, fk * 2.2);
        ctx.textAlign = 'center';
        var gg = ctx.createLinearGradient(60, 0, VW - 60, 0);
        gg.addColorStop(0, '#ffd45c');
        gg.addColorStop(0.5, '#ff4fd8');
        gg.addColorStop(1, '#34e6ff');
        ctx.fillStyle = gg;
        ctx.font = '900 32px ' + FONT;
        ctx.shadowColor = 'rgba(255,212,92,0.9)';
        ctx.shadowBlur = 22;
        ctx.fillText('PRISM FEVER', VW / 2, 236);
        ctx.restore();
      }

      /* 플래시 */
      if (flashT > 0) {
        ctx.save();
        ctx.globalAlpha = (flashT / flashDur) * flashA;
        ctx.fillStyle = 'rgb(' + flashCol + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
      ctx.restore();
    }

    /* ---------------- 3-22. 루프 ---------------- */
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

      /* 착탄 애니메이션 스케일 */
      eachCell(function (cell) {
        if (cell.scale < 1) { cell.scale = Math.min(1, cell.scale + rdt * 6.5); }
      });
      if (cur && cur.scale < 1) { cur.scale = Math.min(1, cur.scale + rdt * 7.5); }

      if (paused) { draw(); return; }
      update(rdt);
      draw();
    }

    /* ---------------- 3-23. 입력 ---------------- */
    function aimAt(x, y) {
      var dx = x - LAUNCH.x;
      var dy = y - LAUNCH.y;
      if (dy > -24) { dy = -24; }
      var a = Math.atan2(dy, dx);
      aimAngle = clamp(a, -Math.PI + 0.2, -0.2);
      aimKey = '';
    }

    function onPointerDown(e) {
      if (paused || destroyed || phase !== 'play' || over) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      aiming = true;
      aimAt(p.x, p.y);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      SFX.unlock();
      e.preventDefault();
    }
    function onPointerMove(e) {
      if (!aiming || paused || destroyed || phase !== 'play') { return; }
      var p = toVirtual(e.clientX, e.clientY);
      aimAt(p.x, p.y);
      e.preventDefault();
    }
    function onPointerUp(e) {
      if (paused || destroyed) { return; }
      if (aiming && phase === 'play' && !shot) {
        var p = toVirtual(e.clientX, e.clientY);
        if (p.y < VH && p.y > 0) { aimAt(p.x, p.y); }
        fire(aimAngle);
      }
      aiming = false;
      e.preventDefault();
    }
    function onKeyDown(e) {
      if (paused || destroyed || phase !== 'play') { return; }
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { aimAngle = clamp(aimAngle - 0.045, -Math.PI + 0.2, -0.2); aiming = true; aimKey = ''; e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { aimAngle = clamp(aimAngle + 0.045, -Math.PI + 0.2, -0.2); aiming = true; aimKey = ''; e.preventDefault(); }
      else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') { fire(aimAngle); aiming = false; e.preventDefault(); }
    }
    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 3-24. 생명주기 ---------------- */
    function resetState() {
      score = 0;
      bestScore = typeof A.best === 'number' ? A.best : 0;
      stage = 1;
      endless = false;
      wave = 1;
      combo = 0;
      maxCombo = 0;
      mult = 1;
      popStreak = 0;
      feverT = 0;
      feverBannerT = 0;
      shots = 0;
      shot = null;
      aiming = false;
      aimPath = null;
      aimGhost = null;
      aimMatch = null;
      aimKey = '';
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      banners.length = 0;
      beams.length = 0;
      pops.length = 0;
      falls.length = 0;
      shakeT = 0;
      flashT = 0;
      lastReported = -1;
      reportT = 0;
      over = false;
      paused = false;
      phase = 'ready';
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      clearVeil.hidden = true;
      cur = null;
      next = randomBubble();
      fillStage();
      nextPair();
    }

    function startStage(n) {
      stage = n;
      endless = false;
      fillStage();
      cur = null;
      next = randomBubble();
      nextPair();
      phase = 'play';
      over = false;
      addBanner('STAGE ' + n, '목표 ' + stageGoal + '개 팝', C.cyan, 1.5);
      SFX.clear();
    }

    function startRun() {
      resetState();
      started = true;
      startVeil.hidden = true;
      clearVeil.hidden = true;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      phase = 'play';
      lastTs = 0;
      SFX.unlock();
      addBanner('STAGE 1', '목표 ' + stageGoal + '개 팝 · 4연속 팝이면 피버', C.cyan, 1.7);
    }

    function stageClear() {
      if (phase !== 'play') { return; }
      phase = 'clear';
      var bonus = 600 + stage * 140 + Math.round(stagePops * 6);
      score += bonus;
      reportScore(true);
      SFX.clear();
      flash('109,255,171', 0.16, 0.42);
      shake(0.24, 4);
      if (typeof A.addCoins === 'function') {
        try { A.addCoins(Math.min(40, 12 + stage * 2), '네온 버블 슈터'); } catch (e) { }
      }
      clearTitle.textContent = 'STAGE ' + stage + ' CLEAR';
      clearLine.textContent = '+' + fmt(bonus) + ' 보너스';
      clearRefs.score.textContent = fmt(score);
      clearRefs.stage.textContent = String(stage);
      clearRefs.pops.textContent = String(stagePops);
      clearRefs.bonus.textContent = fmt(bonus);
      clearNextBtn.textContent = stage >= MAX_STAGE ? '\u221E 무한 서바이벌 시작' : '\u25B6 다음 스테이지';
      clearVeil.hidden = false;
    }

    function continueStage() {
      clearVeil.hidden = true;
      if (stage >= MAX_STAGE) {
        endless = true;
        wave = 1;
        resetGrid();
        fillStage();
        phase = 'play';
        addBanner('ENDLESS SURVIVAL', '천장이 계속 내려옵니다 · 경고선에 닿으면 끝', C.pink, 1.9);
        SFX.fever();
        return;
      }
      startStage(stage + 1);
    }

    function endRun() {
      if (over) { return; }
      over = true;
      phase = 'over';
      aiming = false;
      reportScore(true);
      SFX.over();
      shake(0.4, 9);
      flash('255,84,112', 0.2, 0.5);
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 8 + Math.round(score / 260) + stage * 2 + (endless ? wave * 2 : 0));
        try { A.addCoins(coins, '네온 버블 슈터'); } catch (e) { }
      }
      overTitle.textContent = score >= 16000 ? 'PRISM MASTER' : (score >= 8000 ? 'NEON POPPER' : 'BUBBLE BURST');
      overTitle.className = 'nbu-over-title' + (score >= 8000 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.stage.textContent = endless ? ('W' + wave) : (stage + '/' + MAX_STAGE);
      overRefs.combo.textContent = '×' + Math.min(2.5, 1 + Math.min(maxCombo, 15) * 0.1).toFixed(1);
      overNote.textContent = '최대 콤보 ' + maxCombo + '연속 · 팝 ' + stagePops + '개' + (isBest ? ' · NEW BEST!' : '');
      overVeil.hidden = false;
    }

    function setPaused(v) {
      var nextV = !!v;
      if (paused === nextV) { return; }
      if (nextV && phase !== 'play') { return; }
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
      clearVeil.hidden = true;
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
      grid = {};
      sprites = {};
      pops.length = 0; falls.length = 0; parts.length = 0; rings.length = 0;
      texts.length = 0; banners.length = 0; beams.length = 0;
    }

    /* ---------------- 3-25. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); restart(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); restart(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    clearNextBtn.addEventListener('click', function () { SFX.ui(); continueStage(); });
    clearEndBtn.addEventListener('click', function () {
      SFX.ui();
      clearVeil.hidden = true;
      phase = 'play';
      endRun();
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildBackdrop();
    if (typeof A.best === 'number') { bestScore = A.best; }
    resize();
    resetState();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-26. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        var cells = [];
        eachCell(function (c) {
          cells.push({ r: c.r, c: c.c, color: c.color, type: c.type, y: Math.round(cellYAt(c.r)) });
        });
        return {
          phase: phase, stage: stage, endless: endless, wave: wave,
          score: score, best: Math.max(bestScore, score), combo: combo, mult: mult,
          goal: stageGoal, pops: stagePops, shots: shots, topR: topR,
          fever: Math.round(feverT * 10) / 10,
          cells: cells.length, cur: cur ? cur.color + ':' + cur.type : null,
          next: next ? next.color + ':' + next.type : null,
          aiming: aiming, shot: shot ? { x: Math.round(shot.x), y: Math.round(shot.y) } : null,
          ghost: aimGhost ? { r: aimGhost.r, c: aimGhost.c } : null,
          matchCount: aimMatch ? aimMatch.length : 0,
          paused: paused, fps: Math.round(fpsAvg)
        };
      },
      __qaStart: function () { startRun(); return phase; },
      __qaAim: function (a) { aiming = true; aimAngle = clamp(a, -Math.PI + 0.2, -0.2); aimKey = ''; updateAim(); return { angle: aimAngle, ghost: aimGhost, match: aimMatch ? aimMatch.length : 0 }; },
      __qaShoot: function (a) {
        if (typeof a === 'number') { aimAngle = clamp(a, -Math.PI + 0.2, -0.2); }
        aiming = false;
        return fire(aimAngle);
      },
      __qaBestShot: function () {
        /* 가장 많은 매칭을 만드는 각도를 찾아 발사 */
        var bestA = null;
        var bestN = -1;
        for (var i = 0; i < 42; i++) {
          var a = -Math.PI + 0.24 + (Math.PI - 0.48) * (i / 41);
          aiming = true;
          aimAngle = a;
          aimKey = '';
          updateAim();
          var n = aimMatch ? aimMatch.length : 0;
          if (n > bestN) { bestN = n; bestA = a; }
        }
        aiming = false;
        if (bestA == null) { return null; }
        aimAngle = bestA;
        var ok = fire(aimAngle);
        return { angle: bestA, match: bestN, fired: ok };
      },
      __qaSettle: function (step) {
        var n = step || 60;
        for (var i = 0; i < n; i++) { update(1 / 60); }
        return { score: score, cells: cellCount(), phase: phase, pops: stagePops };
      },
      __qaLand: function (r, c, color, type) {
        var cell = { r: r, c: c };
        var obj = spawnFor(cell, { color: color || 'cyan', type: type || 'normal' });
        if (!obj) { return null; }
        var matchColor = obj.color === 'prism' ? bestColorForPrism(r, c) : obj.color;
        var cl = clusterFrom(r, c, matchColor);
        var popped = 0;
        if (obj.type !== 'normal') {
          popped = popCells(expandSpecials([obj]), obj.type === 'bomb' ? 'bomb' : 'laser');
        } else if (cl.length >= 3) {
          popped = popCells(expandSpecials(cl), 'shot');
        }
        var dropped = popped ? dropFloating() : 0;
        if (popped) { applyScore(popped * 62 + dropped * 88, true); registerPop(popped + dropped); }
        return { popped: popped, dropped: dropped, cluster: cl.length };
      },
      __qaDrop: function (n) {
        for (var i = 0; i < (n || 1); i++) { addRow(true); }
        return { topR: topR, cells: cellCount() };
      },
      __qaFever: function () { startFever(); return feverT; },
      __qaClear: function () {
        stagePops = stageGoal;
        afterSettle();
        return phase;
      },
      __qaOver: function () { endRun(); return over; },
      __qaGrid: function () {
        var out = [];
        eachCell(function (c) { out.push({ r: c.r, c: c.c, color: c.color, type: c.type }); });
        return out;
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-bubble',
    title: '네온 버블 슈터: 프리즘 팝',
    name: '네온 버블 슈터: 프리즘 팝',
    icon: '\uD83E\uDEE7',
    genre: '퍼즐',
    desc: '육각 격자 네온 버블 슈터. 드래그로 조준하고 벽 반사를 읽어 같은 색 3개를 붙이면 연쇄 팝! 연결이 끊긴 버블은 중력 낙하로 2배 보너스. 🌈 프리즘·💣 네온 밤·⚡ 레이저 특수 버블, 연속 팝 배수 ×2.5, 4연속 팝이면 🔥 PRISM FEVER 10초(점수 2배·2차 반사 조준). 20개 클리어 스테이지 뒤에는 천장이 내려오는 무한 서바이벌이 기다립니다.',
    accents: ['#34e6ff', '#ff4fd8'],
    keywords: '버블 슈터 버블슈터 퍼즐 육각 헥사 매치3 프리즘 네온 팝 연쇄 콤보 피버 조준 반사 bubble shooter hex match pop prism chain',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: true
  });
})();
