/* ============================================================
   ⚡ 네온 리액션 아레나: 반사신경 배틀 — GameLand 모듈 (v2.3)
   • 5라운드 반사신경 배틀 — 시안 플래시 · 고/노고 트랩 · 3×3 타겟 러시 · 수축 링 퍼펙트 · 하이퍼 연타
   • 🎯 솔로 아레나 / ⚔ VS 네온 AI 라이벌(라운드별 ms 대결)
   • 60fps 캔버스: 펄스 파동 · 충격파 · 파티클 대폭발 · 화면 흔들림
   • WebAudio 합성음(대기 심박음 · GO 차임 · 부정출발 버저 · 히트/퍼펙트 차임)
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var STORE_KEY = 'jaeu.gameland.reaction.v1';
  var FONT = 'Pretendard,system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif';

  var C = {
    cyan: '#3ee7ff', pink: '#ff56d1', gold: '#ffd166', emerald: '#3dffb0',
    red: '#ff3355', violet: '#9b6bff', ink: '#eaf6ff', dim: '#8fa6c8', mute: '#6d7f9c'
  };

  var CH = [
    { id: 'flash', ico: '⚡', name: '시안 플래시', tag: 'CYAN FLASH', desc: '붉은 대기가 시안으로 번쩍이는 순간 0.001초 단위로 터치!', color: C.cyan, max: 1350 },
    { id: 'gongo', ico: '🚦', name: '고/노고 트랩', tag: 'GO / NO-GO', desc: '핑크·노랑 페이크는 참고, 에메랄드 GO! 에만 반응!', color: C.emerald, max: 1300 },
    { id: 'rush', ico: '🎯', name: '3×3 타겟 러시', tag: 'TARGET RUSH', desc: '무작위로 켜지는 네온 노드를 8연속 빠르게 타격!', color: C.violet, max: 1360 },
    { id: 'ring', ico: '◎', name: '수축 링 퍼펙트', tag: 'PERFECT CATCH', desc: '줄어드는 링이 타겟 원과 겹치는 순간 정확히 탭!', color: C.gold, max: 1140 },
    { id: 'hyper', ico: '🔥', name: '피니시 하이퍼 연타', tag: 'HYPER COMBO', desc: '3초간 콤보 연타로 최종 보너스 점수 폭발!', color: C.pink, max: 1500 }
  ];

  var GR = { cx: 240, cy: 396, cell: 118, gap: 14 };
  var PAD_R = 138;
  var RING_TARGET = 74;

  /* ---------------- 등급 / 점수 ---------------- */
  function gradeOf(ratio) {
    if (ratio >= 0.9) return 'S+';
    if (ratio >= 0.78) return 'S';
    if (ratio >= 0.62) return 'A';
    if (ratio >= 0.45) return 'B';
    return 'C';
  }
  function rankOf(g) { return ({ 'S+': 5, 'S': 4, 'A': 3, 'B': 2, 'C': 1 })[g] || 0; }
  function gradeColor(g) {
    return ({ 'S+': C.gold, 'S': C.cyan, 'A': C.emerald, 'B': C.violet, 'C': C.dim, '-': '#5b6b88' })[g] || C.dim;
  }
  function overallGrade(total) {
    if (total >= 7600) return 'S+';
    if (total >= 6000) return 'S';
    if (total >= 4400) return 'A';
    if (total >= 3000) return 'B';
    return 'C';
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function avgOf(a) {
    if (!a || !a.length) return 0;
    var s = 0;
    for (var i = 0; i < a.length; i++) s += a[i];
    return s / a.length;
  }
  function ptsFlash(ms) { return clamp(Math.round(1350 - (ms - 140) * 3.2), 90, 1350); }
  function ptsGongo(ms, acc) { return clamp(Math.round(620 * clamp(acc, 0, 1) + (700 - (ms - 150) * 2.3)), 80, 1300); }
  function ptsRushHit(ms) { return clamp(Math.round(170 - (ms - 120) * 0.42), 20, 170); }
  function ptsRing(offMs) { return clamp(Math.round(380 - Math.abs(offMs) * 1.9), 60, 380); }
  function ptsHyper(taps, mult) { return clamp(Math.round(taps * 22 * mult), 0, 1500); }

  function nodeCenter(i) {
    var step = GR.cell + GR.gap;
    var total = GR.cell * 3 + GR.gap * 2;
    var x0 = VW / 2 - total / 2 + GR.cell / 2;
    var y0 = GR.cy - total / 2 + GR.cell / 2;
    return { x: x0 + (i % 3) * step, y: y0 + (((i / 3) | 0)) * step };
  }
  function nodeAt(x, y) {
    var step = GR.cell + GR.gap;
    var total = GR.cell * 3 + GR.gap * 2;
    var left = VW / 2 - total / 2, top = GR.cy - total / 2;
    if (x < left - GR.gap * 0.5 || y < top - GR.gap * 0.5) return -1;
    var c = Math.floor((x - left + GR.gap * 0.5) / step);
    var r = Math.floor((y - top + GR.gap * 0.5) / step);
    if (c < 0 || c > 2 || r < 0 || r > 2) return -1;
    return r * 3 + c;
  }

  /* ---------------- 합성음 (포털 음소거 연동) ---------------- */
  function createSynth() {
    var ctx = null, master = null, on = true;
    function silent() {
      try { if (window.GameLand && GameLand.state && GameLand.state.sound === false) return true; } catch (e) { }
      return !on;
    }
    function ac() {
      if (silent()) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.34;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') { try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
      return ctx;
    }
    function tone(o) {
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq || 440, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + (o.dur || 0.12));
      var peak = (o.gain == null ? 0.16 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.12));
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + (o.dur || 0.12) + 0.03);
    }
    function noise(o) {
      var c = ac(); if (!c) return;
      var len = Math.floor(c.sampleRate * (o.dur || 0.16));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1200, c.currentTime);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.to), c.currentTime + (o.dur || 0.16));
      f.Q.value = o.q == null ? 0.9 : o.q;
      var g = c.createGain();
      g.gain.setValueAtTime(o.gain == null ? 0.14 : o.gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + (o.dur || 0.16));
      src.connect(f); f.connect(g); g.connect(master);
      src.start(); src.stop(c.currentTime + (o.dur || 0.16) + 0.02);
    }
    return {
      ready: function () {
        tone({ freq: 300, to: 620, dur: 0.16, type: 'triangle', gain: 0.1 });
        tone({ freq: 900, dur: 0.1, type: 'sine', gain: 0.06, delay: 0.12 });
      },
      round: function (n) {
        [0, 5, 9].forEach(function (st, i) {
          tone({ freq: 392 * Math.pow(2, st / 12), dur: 0.16, type: 'triangle', gain: 0.1, delay: i * 0.06 });
        });
        tone({ freq: 784, dur: 0.22, type: 'sine', gain: 0.07, delay: 0.2 });
      },
      heart: function () {
        tone({ freq: 86, to: 62, dur: 0.13, type: 'sine', gain: 0.15 });
        tone({ freq: 168, to: 118, dur: 0.06, type: 'triangle', gain: 0.05 });
      },
      go: function () {
        tone({ freq: 880, to: 1760, dur: 0.1, type: 'triangle', gain: 0.19 });
        tone({ freq: 1318, to: 2637, dur: 0.09, type: 'sine', gain: 0.12, delay: 0.04 });
        noise({ freq: 2200, to: 5200, dur: 0.1, gain: 0.06, q: 1.6 });
      },
      fake: function () {
        tone({ freq: 220, to: 168, dur: 0.12, type: 'square', gain: 0.07 });
        tone({ freq: 165, to: 128, dur: 0.14, type: 'triangle', gain: 0.06, delay: 0.05 });
      },
      light: function () {
        tone({ freq: 1180, to: 1620, dur: 0.045, type: 'square', gain: 0.055 });
      },
      hit: function (ms) {
        var fast = ms != null && ms <= 220;
        tone({ freq: fast ? 1560 : 1080, to: fast ? 2280 : 1420, dur: 0.07, type: 'triangle', gain: 0.15 });
        tone({ freq: fast ? 3120 : 2140, dur: 0.035, type: 'sine', gain: 0.05, delay: 0.015 });
        noise({ freq: 2600, to: 900, dur: 0.07, gain: 0.05, q: 1.4 });
      },
      perfect: function () {
        [1046, 1318, 1568, 2093].forEach(function (f, i) {
          tone({ freq: f, dur: 0.13, type: 'triangle', gain: 0.13, delay: i * 0.045 });
        });
      },
      buzz: function () {
        tone({ freq: 190, to: 96, dur: 0.22, type: 'sawtooth', gain: 0.11 });
        tone({ freq: 96, to: 62, dur: 0.26, type: 'square', gain: 0.06, delay: 0.03 });
        noise({ freq: 520, to: 160, dur: 0.16, gain: 0.07, filter: 'lowpass', q: 1.1 });
      },
      miss: function () {
        tone({ freq: 148, to: 84, dur: 0.2, type: 'sine', gain: 0.12 });
        noise({ freq: 380, to: 110, dur: 0.16, gain: 0.07, filter: 'lowpass' });
      },
      boom: function (big) {
        noise({ freq: big ? 760 : 1300, to: 90, dur: big ? 0.44 : 0.22, gain: big ? 0.2 : 0.11, filter: 'lowpass' });
        tone({ freq: big ? 104 : 190, to: 42, dur: big ? 0.4 : 0.2, type: 'sine', gain: big ? 0.17 : 0.09 });
      },
      roundEnd: function (rank) {
        if (rank >= 4) {
          [784, 1046, 1318].forEach(function (f, i) { tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.13, delay: i * 0.06 }); });
        } else if (rank >= 3) {
          [659, 880].forEach(function (f, i) { tone({ freq: f, dur: 0.14, type: 'triangle', gain: 0.1, delay: i * 0.06 }); });
        } else {
          tone({ freq: 392, to: 320, dur: 0.22, type: 'sine', gain: 0.1 });
        }
      },
      win: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.34, type: 'triangle', gain: 0.14, delay: i * 0.07 });
        });
      },
      lose: function () {
        [440, 349, 294, 220].forEach(function (f, i) {
          tone({ freq: f, dur: 0.3, type: 'sine', gain: 0.13, delay: i * 0.09 });
        });
      }
    };
  }

  /* ---------------- 허브 카드 live preview ---------------- */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a1430');
    g.addColorStop(1, '#03060f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(62,231,255,.07)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < w; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (var gy = 0; gy < h; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }

    var rg = ctx.createRadialGradient(w / 2, h * 0.5, 4, w / 2, h * 0.5, Math.max(w, h) * 0.7);
    rg.addColorStop(0, 'rgba(62,231,255,.17)');
    rg.addColorStop(0.6, 'rgba(155,107,255,.06)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    var cell = Math.min(w * 0.195, h * 0.135);
    var gap = cell * 0.17;
    var total = cell * 3 + gap * 2;
    var x0 = w / 2 - total / 2, y0 = h * 0.5 - total / 2;
    var lit = Math.floor(t / 560) % 9;
    for (var i = 0; i < 9; i++) {
      var cxi = x0 + (i % 3) * (cell + gap) + cell / 2;
      var cyi = y0 + (((i / 3) | 0)) * (cell + gap) + cell / 2;
      var on = i === lit;
      ctx.beginPath();
      ctx.arc(cxi, cyi, cell * 0.4, 0, Math.PI * 2);
      if (on) {
        var pk = 0.6 + 0.4 * Math.sin(t / 110);
        ctx.fillStyle = 'rgba(62,231,255,' + (0.2 + 0.22 * pk) + ')';
        ctx.fill();
        ctx.strokeStyle = 'rgba(170,250,255,.95)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cxi, cyi, cell * (0.55 + 0.25 * pk), 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(62,231,255,' + (0.32 * (1 - pk * 0.4)) + ')';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(62,231,255,.045)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(62,231,255,.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    var p = (t % 1500) / 1500;
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.5, 10 + p * Math.min(w, h) * 0.55, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(62,231,255,' + (0.45 * (1 - p)) + ')';
    ctx.lineWidth = 2;
    ctx.stroke();

    var ms = 178 + Math.round(Math.sin(t / 640) * 34);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 ' + Math.max(10, h * 0.115) + 'px ' + FONT;
    ctx.shadowColor = 'rgba(62,231,255,.9)';
    ctx.shadowBlur = 15;
    ctx.fillStyle = '#dbfbff';
    ctx.fillText('⚡ ' + ms + 'ms', w / 2, h * 0.135);
    ctx.shadowBlur = 0;
    ctx.font = '800 ' + Math.max(7, h * 0.058) + 'px ' + FONT;
    ctx.fillStyle = 'rgba(180,235,255,.72)';
    ctx.fillText('REACTION ARENA', w / 2, h * 0.87);
  }

  /* ---------------- 게임 ---------------- */
  function create(root, api) {
    api = api || {};
    var SND = createSynth();
    function portal(name, arg) {
      try {
        var s = api.sfx;
        if (s && typeof s[name] === 'function') s[name](arg);
      } catch (e) { }
    }

    /* ---------- 저장 ---------- */
    var store = { best: 0, bestMs: 0, games: 0, wins: 0, losses: 0, sPlus: 0 };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Number(so.best) || 0;
          store.bestMs = Number(so.bestMs) || 0;
          store.games = Number(so.games) || 0;
          store.wins = Number(so.wins) || 0;
          store.losses = Number(so.losses) || 0;
          store.sPlus = Number(so.sPlus) || 0;
        }
      }
    } catch (e) { }
    function saveStore() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { }
    }

    /* ---------- CSS ---------- */
    var CSS = [
      '#raWrap{position:relative;width:100%;max-width:680px;margin:0 auto;height:100%;max-height:920px;align-self:center;display:flex;overflow:hidden;background:#03060f;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';color:#e8f6ff}',
      '#raWrap *{box-sizing:border-box}',
      '#raWrap canvas{display:block;position:absolute;inset:0;width:100%;height:100%}',
      '#raWrap .ra-start{position:absolute;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;padding:12px;background:radial-gradient(600px 420px at 50% 38%,rgba(10,18,36,.78),rgba(3,5,12,.93));backdrop-filter:blur(5px);animation:raFade .22s ease both}',
      '#raWrap .ra-start[hidden]{display:none}',
      '@keyframes raFade{from{opacity:0}to{opacity:1}}',
      '#raWrap .ra-start-card{width:min(400px,100%);max-height:100%;overflow-y:auto;border-radius:20px;padding:14px 13px;text-align:center;background:linear-gradient(180deg,rgba(24,34,62,.97),rgba(8,12,24,.99));border:1px solid rgba(120,180,255,.24);box-shadow:0 30px 70px -30px #000,inset 0 1px 0 rgba(255,255,255,.08)}',
      '#raWrap .ra-start-emoji{font-size:32px;line-height:1;display:block;filter:drop-shadow(0 0 18px rgba(62,231,255,.6))}',
      '#raWrap .ra-start-card h3{margin:5px 0 2px;font:800 19px/1.2 ' + FONT + ';letter-spacing:-.03em}',
      '#raWrap .ra-start-sub{margin:0 0 10px;font:700 10.5px/1.5 ' + FONT + ';color:#8fa6c8}',
      '#raWrap .ra-mode{display:block;width:100%;min-height:50px;margin:0 0 7px;padding:9px 11px;border-radius:14px;border:1.5px solid rgba(62,231,255,.44);background:linear-gradient(180deg,#152a48,#0a1628);color:#eaf9ff;font-family:' + FONT + ';cursor:pointer;text-align:left;transition:transform .07s ease,box-shadow .15s ease}',
      '#raWrap .ra-mode:active{transform:scale(.975)}',
      '#raWrap .ra-mode b{display:block;font:800 14px/1.25 ' + FONT + '}',
      '#raWrap .ra-mode small{display:block;margin-top:2px;font:700 10px/1.35 ' + FONT + ';color:#8fa6c8}',
      '#raWrap .ra-mode.is-vs{border-color:rgba(255,86,209,.58);background:linear-gradient(180deg,#3a1230,#180811);box-shadow:0 0 18px rgba(255,86,209,.18)}',
      '#raWrap .ra-mode.is-vs small{color:#ffa8d6}',
      '#raWrap .ra-mode.is-party{border-color:rgba(61,255,176,.55);background:linear-gradient(180deg,#0f3529,#071710);box-shadow:0 0 18px rgba(61,255,176,.16)}',
      '#raWrap .ra-mode.is-party small{color:#8affc9}',
      '#raWrap .ra-start-best{margin:8px 0 2px;font:800 10.5px/1.4 ' + FONT + ';color:#ffd166}',
      '#raWrap .ra-start-keys{margin:0;font:700 9.5px/1.5 ' + FONT + ';color:#6d7f9c}',
      '#raWrap .ra-result{padding:12px}',
      '#raWrap .ra-result .gm-overlay-card{width:min(430px,96%);max-height:100%;overflow-y:auto;padding:16px 14px}',
      '#raWrap .ra-table{display:flex;flex-direction:column;gap:3px;margin:0 0 10px}',
      '#raWrap .ra-row{display:grid;grid-template-columns:14px 1fr 50px 32px 52px;align-items:center;gap:4px;padding:3px 7px;border-radius:8px;background:rgba(255,255,255,.04);border:1px solid rgba(120,180,255,.09);font:700 10px/1.3 ' + FONT + ';color:#b9cbe6;text-align:left}',
      '#raWrap .ra-row .ra-rm{color:#9df0ff;text-align:right;font-variant-numeric:tabular-nums}',
      '#raWrap .ra-row .ra-rs{color:#ffd166;text-align:right;font-variant-numeric:tabular-nums}',
      '#raWrap .ra-row .ra-rg{display:inline-flex;align-items:center;justify-content:center;height:16px;border-radius:6px;background:rgba(62,231,255,.12);color:#9df0ff;font:800 9px/1 ' + FONT + '}',
      '#raWrap .ra-row .ra-rg.is-s{background:rgba(255,209,102,.16);color:#ffd166}',
      '#raWrap .ra-row .ra-rg.is-a{background:rgba(61,255,176,.14);color:#3dffb0}',
      '#raWrap .ra-row .ra-rg.is-b{background:rgba(155,107,255,.16);color:#c9a7ff}',
      '#raWrap .ra-row .ra-rg.is-c{background:rgba(140,160,190,.14);color:#a9b9d0}',
      '#raWrap .ra-note{margin:0 0 11px;font:800 10.5px/1.5 ' + FONT + ';color:#ffd166}',
      '#raWrap .ra-vs-line{margin:-4px 0 9px;font:800 10.5px/1.4 ' + FONT + ';color:#ffa8d6}'
    ].join('\n');

    /* ---------- DOM ---------- */
    var wrap = document.createElement('div');
    wrap.id = 'raWrap';
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    wrap.appendChild(styleEl);

    var canvas = document.createElement('canvas');
    wrap.appendChild(canvas);
    var ctx = canvas.getContext('2d');

    var startEl = document.createElement('div');
    startEl.className = 'ra-start';
    startEl.innerHTML =
      '<div class="ra-start-card">' +
      '<span class="ra-start-emoji">⚡</span>' +
      '<h3>네온 리액션 아레나</h3>' +
      '<p class="ra-start-sub">5라운드 반사신경 배틀 — 시안 플래시 · GO 트랩 · 타겟 러시 · 링 퍼펙트 · 하이퍼 연타</p>' +
      '<button type="button" class="ra-mode is-solo" id="raSolo"><b>🎯 5라운드 반응 아레나</b><small>솔로 · 종합 점수와 평균 반응속도 도전</small></button>' +
      '<button type="button" class="ra-mode is-vs" id="raVs"><b>⚔ VS 네온 AI 라이벌</b><small>라운드마다 ms 대결 · 5판 승부</small></button>' +
      '<button type="button" class="ra-mode is-party" id="raParty" hidden><b>👥 2~4인 동시 순발력 배틀</b><small>한 화면 분할 · 신호가 켜지면 가장 먼저!</small></button>' +
      '<p class="ra-start-best" id="raStartBest">최고 기록 <b>0점</b> · 최고 반응 <b>—</b></p>' +
      '<p class="ra-start-keys" id="raStartStat">통산 0판</p>' +
      '<p class="ra-start-keys">화면 아무 곳이나 탭 · SPACE / ENTER · 타겟은 1~9</p>' +
      '</div>';
    wrap.appendChild(startEl);

    startEl.hidden = false;

    function refreshStartText() {
      var b = startEl.querySelector('#raStartBest');
      var s = startEl.querySelector('#raStartStat');
      if (b) {
        b.innerHTML = '최고 기록 <b>' + U.num(store.best) + '점</b> · 최고 반응 <b>' + (store.bestMs ? store.bestMs + 'ms' : '—') + '</b>';
      }
      if (s) {
        s.textContent = '통산 ' + U.num(store.games) + '판 · VS ' + U.num(store.wins) + '승 ' + U.num(store.losses) + '패' + (store.sPlus ? ' · S+ ' + store.sPlus + '회' : '');
      }
    }
    refreshStartText();

    root.appendChild(wrap);

    /* ---------- 레이아웃 ---------- */
    var cssW = 0, cssH = 0, dprNow = 1, scale = 1, ox = 0, oy = 0;
    function layout() {
      var bw = wrap.clientWidth, bh = wrap.clientHeight;
      if (bw < 8 || bh < 8) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      cssW = bw; cssH = bh; dprNow = dpr;
      canvas.width = Math.round(bw * dpr);
      canvas.height = Math.round(bh * dpr);
      canvas.style.width = bw + 'px';
      canvas.style.height = bh + 'px';
      scale = Math.min(bw / VW, bh / VH);
      ox = (bw - VW * scale) / 2;
      oy = (bh - VH * scale) / 2;
    }
    layout();
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(wrap);
    }
    window.addEventListener('resize', layout);

    function toVirt(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      return {
        x: (clientX - r.left - ox) / (scale || 1),
        y: (clientY - r.top - oy) / (scale || 1)
      };
    }
    function v2c(x, y) {
      var r = canvas.getBoundingClientRect();
      return { x: r.left + ox + x * scale, y: r.top + oy + y * scale };
    }

    /* ---------- 상태 ---------- */
    var G = {
      mode: 'solo', phase: 'idle', round: 0, score: 0, combo: 1, bestCombo: 1,
      grade: '-', ms: 0, acc: 0, results: [], falseStarts: 0, penalty: 0,
      over: false, coins: 0, newBest: false, newBestMs: false,
      aiTotal: 0, aiWins: 0, fast: false, hyperCombo: 0, lastRes: null
    };
    var R = null;
    var nowT = 0, phaseT = 0, raf = 0, lastT = 0, destroyed = false, pauseT = 0;
    var Q = [];
    function at(ms, fn) {
      Q.push({ at: nowT + ms, fn: fn });
      Q.sort(function (a, b) { return a.at - b.at; });
    }
    function dly(ms) { return G.fast ? Math.max(110, ms * 0.22) : ms; }

    /* ---------- 파티클 · 링 · 플로팅 텍스트 ---------- */
    var PT = [], RG = [], FL = [];
    var shake = { t: 0, dur: 0.2, mag: 0 };
    function addShake(mag, dur) {
      if (mag > shake.mag * (shake.t / Math.max(0.0001, shake.dur))) { shake.mag = mag; shake.dur = dur || 0.22; shake.t = shake.dur; }
    }
    function shakeOff() {
      if (shake.t <= 0) return { x: 0, y: 0 };
      var k = shake.t / shake.dur, m = shake.mag * k * k;
      return { x: (Math.random() * 2 - 1) * m, y: (Math.random() * 2 - 1) * m };
    }
    function burst(x, y, n, color, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, s = U.rand((spd || 300) * 0.25, spd || 300);
        PT.push({
          x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
          life: 0, ttl: U.rand(0.32, 0.85), r: U.rand(1.4, 4.2),
          color: Array.isArray(color) ? U.pick(color) : color
        });
      }
      if (PT.length > 460) PT.splice(0, PT.length - 460);
    }
    function shock(x, y, r0, r1, color, ttl, w) {
      RG.push({ x: x, y: y, r0: r0, r1: r1, life: 0, ttl: ttl || 0.5, color: color, w: w || 3 });
      if (RG.length > 24) RG.shift();
    }
    function float(txt, x, y, color, size) {
      FL.push({ txt: txt, x: x, y: y, color: color || C.ink, size: size || 20, life: 0, ttl: 0.9 });
      if (FL.length > 18) FL.shift();
    }
    function updateFx(dt) {
      for (var i = PT.length - 1; i >= 0; i--) {
        var p = PT[i];
        p.life += dt;
        if (p.life >= p.ttl) { PT.splice(i, 1); continue; }
        p.vx *= Math.pow(0.9, dt * 60);
        p.vy = p.vy * Math.pow(0.9, dt * 60) + 140 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (var j = RG.length - 1; j >= 0; j--) {
        RG[j].life += dt;
        if (RG[j].life >= RG[j].ttl) RG.splice(j, 1);
      }
      for (var k = FL.length - 1; k >= 0; k--) {
        FL[k].life += dt;
        FL[k].y -= 44 * dt;
        if (FL[k].life >= FL[k].ttl) FL.splice(k, 1);
      }
      if (shake.t > 0) shake.t = Math.max(0, shake.t - dt);
    }

    /* ---------- 그리기 유틸 ---------- */
    function rr(x, y, w, h, r) {
      var q = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + q, y);
      ctx.arcTo(x + w, y, x + w, y + h, q);
      ctx.arcTo(x + w, y + h, x, y + h, q);
      ctx.arcTo(x, y + h, x, y, q);
      ctx.arcTo(x, y, x + w, y, q);
      ctx.closePath();
    }
    function neonText(txt, x, y, size, color, align, blur, weight) {
      ctx.font = (weight || 800) + ' ' + size + 'px ' + FONT;
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = color;
      ctx.shadowBlur = blur == null ? size * 0.45 : blur;
      ctx.fillStyle = color;
      ctx.fillText(txt, x, y);
      ctx.shadowBlur = 0;
    }
    function plainText(txt, x, y, size, color, align, weight) {
      ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(txt, x, y);
    }

    /* ---------- 배경 ---------- */
    function drawBg(t) {
      var g = ctx.createRadialGradient(VW * 0.5, VH * 0.44, 26, VW * 0.5, VH * 0.44, VH * 0.66);
      g.addColorStop(0, '#0c1a34');
      g.addColorStop(0.5, '#070d1e');
      g.addColorStop(1, '#03050d');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);

      ctx.save();
      ctx.strokeStyle = 'rgba(62,231,255,.05)';
      ctx.lineWidth = 1;
      var drift = (t / 90) % 30;
      for (var x = -30 + drift; x < VW + 30; x += 30) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VH); ctx.stroke();
      }
      for (var y = -30 + drift; y < VH + 30; y += 30) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VW, y); ctx.stroke();
      }
      ctx.restore();

      var vg = ctx.createRadialGradient(VW * 0.5, VH * 0.44, VH * 0.28, VW * 0.5, VH * 0.44, VH * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, VW, VH);
    }

    /* ---------- HUD ---------- */
    function drawHud(t) {
      rr(10, 10, VW - 20, 64, 16);
      ctx.fillStyle = 'rgba(8,14,28,.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(62,231,255,.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      plainText('ROUND ' + clamp(G.round || 1, 1, 5) + '/5', 22, 31, 11, '#8fa6c8', 'left', 800);

      var gx = 116, gw = 36;
      rr(gx, 21, gw, 20, 7);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fill();
      ctx.strokeStyle = gradeColor(G.grade);
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.globalAlpha = 1;
      neonText(G.grade, gx + gw / 2, 31, 12, gradeColor(G.grade), 'center', 8);

      neonText(U.num(G.score), VW - 22, 31, 21, '#dff8ff', 'right', 12);

      var msTxt = (G.ms && G.ms < 900) ? G.ms + 'ms' : '—';
      plainText('MS ' + msTxt + '  ·  ACC ' + Math.round((G.acc || 0) * 100) + '%', 22, 58, 11, '#9db4d4', 'left', 700);
      var mult = Math.round(G.combo * 10) / 10;
      neonText('COMBO ×' + mult.toFixed(1), VW - 22, 58, 12, G.combo > 1.01 ? C.gold : C.mute, 'right', G.combo > 1.01 ? 10 : 0);
    }

    function footerHint() {
      if (!R) return '모드를 골라 아레나에 입장하세요';
      if (G.phase === 'intro') return R.ch.desc;
      if (G.phase === 'wait') return R.id === 'gongo' ? '가짜 색은 참아! 에메랄드 GO! 만 터치' : '붉은 대기 — 시안이 번쩍이면 터치!';
      if (G.phase === 'signal') {
        if (R.id === 'flash') return '지금! 화면을 터치';
        if (R.id === 'gongo') return R.ev && R.ev.go ? 'GO! 지금 터치!' : '참아! 가짜 신호야';
        if (R.id === 'rush') return '켜진 노드를 빠르게 타격 (' + R.hits + '/8)';
        if (R.id === 'ring') return '링이 타겟과 겹치는 순간 탭!';
        if (R.id === 'hyper') return '미친 듯이 연타! 콤보 배수를 쌓아라';
      }
      if (G.phase === 'judge') return '좋아! 다음 신호 준비';
      if (G.phase === 'roundEnd') return '다음 라운드 준비 중…';
      if (G.phase === 'over') return '아레나 종료';
      return 'TAP / SPACE 로 시작';
    }

    function drawFooter(t) {
      rr(22, 726, 96, 24, 12);
      ctx.fillStyle = G.mode === 'vs' ? 'rgba(255,86,209,.14)' : 'rgba(62,231,255,.12)';
      ctx.fill();
      ctx.strokeStyle = G.mode === 'vs' ? 'rgba(255,86,209,.45)' : 'rgba(62,231,255,.34)';
      ctx.lineWidth = 1;
      ctx.stroke();
      plainText(G.mode === 'vs' ? '⚔ VS AI' : '🎯 SOLO', 70, 738, 10, G.mode === 'vs' ? '#ffb3dd' : '#9df0ff', 'center', 800);

      if (G.mode === 'vs') {
        rr(VW - 22 - 132, 726, 132, 24, 12);
        ctx.fillStyle = 'rgba(255,255,255,.04)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,134,209,.26)';
        ctx.stroke();
        plainText('라이벌 ' + U.num(G.aiTotal) + ' · ' + G.aiWins + '승', VW - 22 - 66, 738, 10, '#ffb3dd', 'center', 800);
      } else {
        plainText('최고 ' + U.num(store.best) + '점', VW - 22, 738, 10, 'rgba(255,209,102,.85)', 'right', 800);
      }

      plainText(footerHint(), VW / 2, 774, 11.5, 'rgba(168,190,222,.85)', 'center', 700);
      plainText('TAP · SPACE / ENTER' + (R && R.id === 'rush' ? ' · 1~9' : ''), VW / 2, 800, 9.5, 'rgba(110,130,160,.8)', 'center', 800);
    }

    /* ---------- 대기 / 신호 연출 ---------- */
    function drawWait(t) {
      var k = 0.5 + 0.5 * Math.sin(t / 235);
      var rg = ctx.createRadialGradient(GR.cx, GR.cy, 110, GR.cx, GR.cy, 430);
      rg.addColorStop(0, 'rgba(255,51,85,0)');
      rg.addColorStop(1, 'rgba(255,51,85,' + (0.06 + 0.09 * k) + ')');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, VW, VH);

      var beat = 1 + k * 0.1;
      ctx.beginPath();
      ctx.arc(GR.cx, GR.cy - 6, 62 * beat, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,110,136,' + (0.3 + 0.4 * k) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(GR.cx, GR.cy - 6, 84 * beat, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,80,110,' + (0.12 + 0.16 * k) + ')';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      neonText(R.id === 'gongo' ? 'READY' : 'WAIT', GR.cx, GR.cy - 14, 38, 'rgba(255,196,206,.94)', 'center', 20);
      plainText(R.id === 'gongo' ? '가짜는 참아!  GO! 만 터치' : '시안이 번쩍이면 터치!', GR.cx, GR.cy + 38, 14, 'rgba(206,222,244,.85)', 'center', 700);

      if (R.id === 'gongo') {
        var chips = [{ t: 'GO!', c: C.emerald }, { t: 'NO', c: C.pink }, { t: 'STOP', c: C.gold }];
        for (var i = 0; i < chips.length; i++) {
          var cw = 62, cx2 = GR.cx - 98 + i * 98;
          rr(cx2 - cw / 2, GR.cy + 74, cw, 24, 12);
          ctx.fillStyle = 'rgba(255,255,255,.04)';
          ctx.fill();
          ctx.strokeStyle = chips[i].c;
          ctx.globalAlpha = 0.4;
          ctx.stroke();
          ctx.globalAlpha = 1;
          plainText(chips[i].t, cx2, GR.cy + 86, 11, chips[i].c, 'center', 800);
        }
      }
      if (R.id === 'flash') {
        plainText('부정출발하면 +250ms 페널티!', GR.cx, GR.cy + 84, 11, 'rgba(255,140,160,.75)', 'center', 700);
      }
    }

    function drawGrid(t, lit) {
      for (var i = 0; i < 9; i++) {
        var c = nodeCenter(i);
        var on = i === lit;
        var s = GR.cell;
        if (on) {
          var k = 0.55 + 0.45 * Math.sin(t / 90);
          rr(c.x - s / 2, c.y - s / 2, s, s, 18);
          ctx.fillStyle = 'rgba(155,107,255,' + (0.16 + 0.2 * k) + ')';
          ctx.fill();
          ctx.strokeStyle = 'rgba(214,190,255,.95)';
          ctx.lineWidth = 3;
          ctx.shadowColor = C.violet;
          ctx.shadowBlur = 22;
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.beginPath();
          ctx.arc(c.x, c.y, GR.cell * (0.36 + 0.16 * k), 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(200,175,255,' + (0.5 - 0.25 * k) + ')';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          rr(c.x - s / 2, c.y - s / 2, s, s, 18);
          ctx.fillStyle = 'rgba(62,231,255,.035)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(62,231,255,.16)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        plainText(String(i + 1), c.x, c.y, on ? 26 : 18, on ? 'rgba(240,232,255,.95)' : 'rgba(120,150,190,.4)', 'center', 800);
      }
      // 진행 도트
      var done = R ? R.hits : 0;
      for (var d = 0; d < 8; d++) {
        var dx = GR.cx - 77 + d * 22;
        ctx.beginPath();
        ctx.arc(dx, GR.cy + 206, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = d < done ? C.violet : 'rgba(120,150,190,.24)';
        ctx.fill();
      }
    }

    function drawRingArena(t) {
      var cx = GR.cx, cy = 388;
      // 타겟 원
      ctx.beginPath();
      ctx.arc(cx, cy, RING_TARGET, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,209,102,.08)';
      ctx.fill();
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = 'rgba(255,209,102,.75)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.setLineDash([]);
      // 타겟 존(±25ms)
      ctx.beginPath();
      ctx.arc(cx, cy, RING_TARGET + 10, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,209,102,.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      var r = R ? R.ringR : 320;
      var off = Math.abs(RING_TARGET - r);
      var col = off <= 26 ? C.emerald : (off <= 70 ? C.gold : (off <= 140 ? C.cyan : C.pink));
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(6, r), 0, Math.PI * 2);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(2, 3 + (off <= 30 ? 2 : 0));
      ctx.shadowColor = col;
      ctx.shadowBlur = off <= 30 ? 26 : 12;
      ctx.stroke();
      ctx.shadowBlur = 0;

      neonText(String(R ? R.sub : 1) + ' / 3', cx, cy + 178, 13, 'rgba(200,215,240,.75)', 'center', 0);
      plainText('PERFECT ±25ms', cx, cy - 168, 11, 'rgba(255,209,102,.8)', 'center', 800);
    }

    function drawHyperArena(t) {
      var cx = GR.cx, cy = 380;
      var k = 0.5 + 0.5 * Math.sin(t / 70);
      var left = R ? clamp(1 - (nowT - R.t0) / 3000, 0, 1) : 1;
      // 시간 게이지
      rr(VW / 2 - 150, 108, 300, 10, 5);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      ctx.fill();
      rr(VW / 2 - 150, 108, 300 * left, 10, 5);
      ctx.fillStyle = left < 0.34 ? C.red : C.pink;
      ctx.fill();

      for (var i = 3; i >= 1; i--) {
        ctx.beginPath();
        ctx.arc(cx, cy, PAD_R * (1 - i * 0.14) + k * 8, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,86,209,' + (0.1 * i * (0.5 + 0.5 * k)) + ')';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, PAD_R * 0.85, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,86,209,' + (0.08 + 0.08 * k) + ')';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,150,230,' + (0.6 + 0.35 * k) + ')';
      ctx.lineWidth = 3;
      ctx.stroke();

      neonText('TAP!', cx, cy - 6, 46, '#ffd9f4', 'center', 26);
      neonText('×' + (R ? R.mult.toFixed(1) : '1.0'), cx, cy + 58, 30, C.gold, 'center', 18);
      plainText((R ? R.taps : 0) + ' TAP · COMBO ' + (R ? R.hyperCombo : 0), cx, cy + 196, 12, 'rgba(210,226,248,.8)', 'center', 800);
    }

    function drawActive(t) {
      var faded = G.phase === 'judge';
      if (faded) {
        ctx.save();
        ctx.globalAlpha = 0.5;
      }
      if (R.id === 'flash') {
        var el = (t - R.t0) / 1000;
        var a = fadeIn(el) * (0.13 + 0.05 * Math.sin(el * 14));
        ctx.fillStyle = 'rgba(62,231,255,' + clamp(a, 0, 0.4) + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.beginPath();
        ctx.arc(GR.cx, GR.cy, 118 + el * 330, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(120,240,255,' + clamp(0.5 - el * 0.9, 0, 0.5) + ')';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (R.id === 'gongo') {
        var ev = R.ev || { go: false, label: 'NO', color: C.pink };
        var el2 = (t - R.t0) / 1000;
        ctx.fillStyle = hexA(ev.color, ev.go ? 0.13 : 0.1);
        ctx.fillRect(0, 0, VW, VH);
        if (ev.go) {
          ctx.beginPath();
          ctx.arc(GR.cx, GR.cy, 112 + el2 * 300, 0, Math.PI * 2);
          ctx.strokeStyle = hexA(ev.color, clamp(0.5 - el2 * 1.0, 0, 0.5));
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        // 이벤트 진행 도트
        for (var d = 0; d < 6; d++) {
          var dx = GR.cx - 65 + d * 26;
          ctx.beginPath();
          ctx.arc(dx, 660, 5, 0, Math.PI * 2);
          ctx.fillStyle = d < (R ? R.idx - 1 : 0) ? 'rgba(61,255,176,.85)' : 'rgba(120,150,190,.22)';
          ctx.fill();
        }
      } else if (R.id === 'rush') {
        drawGrid(t, R.node);
      } else if (R.id === 'ring') {
        drawRingArena(t);
      } else if (R.id === 'hyper') {
        drawHyperArena(t);
      }
      if (faded) ctx.restore();

      if (G.phase === 'judge' && R.judge) {
        var j = R.judge;
        var kk = clamp(1 - phaseT / (R.judgeMs || 620), 0, 1);
        var centered = (R.id === 'flash' || R.id === 'gongo');
        ctx.save();
        ctx.globalAlpha = 0.55 + 0.45 * kk;
        if (centered) {
          neonText(j.sub, GR.cx, GR.cy - 74, 34, j.color, 'center', 22);
          neonText(j.txt, GR.cx, GR.cy - 30, 40, j.color, 'center', 26);
        } else {
          rr(GR.cx - 118, 626, 236, 38, 19);
          ctx.fillStyle = 'rgba(6,10,22,.72)';
          ctx.fill();
          ctx.strokeStyle = hexA(j.color, 0.55);
          ctx.lineWidth = 1.5;
          ctx.stroke();
          neonText(j.sub + '   ' + j.txt, GR.cx, 646, 20, j.color, 'center', 14);
        }
        ctx.restore();
      }
    }

    function fadeIn(el) { return clamp(el * 6, 0, 1); }
    function hexA(hex, a) {
      var h = hex.replace('#', '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    /* ---------- 라운드 인트로 / 결과 카드 ---------- */
    function drawIntro(t) {
      var ch = R.ch;
      var k = clamp(phaseT / 260, 0, 1);
      var sc = 0.92 + 0.08 * k;
      ctx.save();
      ctx.translate(GR.cx, 372);
      ctx.scale(sc, sc);
      ctx.translate(-GR.cx, -372);
      plainText('ROUND ' + G.round, GR.cx, 250, 13, 'rgba(255,209,102,.9)', 'center', 800);
      neonText(ch.ico + ' ' + ch.name, GR.cx, 310, 30, ch.color, 'center', 24);
      plainText(ch.tag, GR.cx, 352, 11, 'rgba(160,185,220,.8)', 'center', 800);
      wrapText(ch.desc, GR.cx, 400, 13, 'rgba(210,226,248,.9)', 372, 22);
      ctx.restore();

      // 5라운드 진행
      for (var i = 0; i < 5; i++) {
        var x = GR.cx - 96 + i * 48;
        rr(x, 470, 40, 7, 3.5);
        ctx.fillStyle = i + 1 <= G.round ? CH[i].color : 'rgba(120,150,190,.2)';
        ctx.fill();
      }
    }

    function drawRoundEndCard(t) {
      var res = G.lastRes;
      if (!res) return;
      var ch = res.ch || CH[G.round - 1];
      var rg = ctx.createRadialGradient(GR.cx, 400, 60, GR.cx, 400, 460);
      rg.addColorStop(0, 'rgba(4,8,18,.55)');
      rg.addColorStop(1, 'rgba(2,4,10,.86)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, VW, VH);

      var k = clamp(phaseT / 200, 0, 1);
      var cy = 400;
      ctx.save();
      ctx.translate(0, (1 - k) * 14);
      ctx.globalAlpha = k;

      rr(38, 214, VW - 76, 386, 22);
      ctx.fillStyle = '#0c1424';
      ctx.fill();
      ctx.strokeStyle = hexA(gradeColor(res.grade), 0.55);
      ctx.lineWidth = 1.5;
      ctx.stroke();

      plainText('ROUND ' + G.round + ' CLEAR', GR.cx, 244, 11, 'rgba(255,209,102,.9)', 'center', 800);
      neonText(ch.ico + ' ' + ch.name, GR.cx, 276, 20, ch.color, 'center', 14);

      neonText(res.ms < 900 ? String(res.ms) : '—', GR.cx - 34, 344, 54, '#eafcff', 'center', 22);
      plainText('ms', GR.cx + 46, 356, 16, 'rgba(160,185,220,.85)', 'center', 800);

      // 등급 배지
      ctx.beginPath();
      ctx.arc(GR.cx, 424, 34, 0, Math.PI * 2);
      ctx.fillStyle = hexA(gradeColor(res.grade), 0.14);
      ctx.fill();
      ctx.strokeStyle = gradeColor(res.grade);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      neonText(res.grade, GR.cx, 425, 26, gradeColor(res.grade), 'center', 16);

      plainText('정확도 ' + Math.round(res.acc * 100) + '%', GR.cx, 474, 11.5, 'rgba(200,218,240,.85)', 'center', 700);
      plainText('ROUND +' + U.num(res.gain) + '  ·  COMBO ×' + res.mult.toFixed(1), GR.cx, 500, 13, C.gold, 'center', 800);

      if (G.mode === 'vs' && res.aiMs != null) {
        var win = res.gain >= (res.aiGain || 0);
        neonText('VS AI ' + res.aiMs + 'ms  ·  ' + (win ? 'WIN' : 'LOSE'), GR.cx, 536, 13, win ? C.emerald : C.red, 'center', 10);
      }
      if (res.note) plainText(res.note, GR.cx, 566, 10.5, 'rgba(255,150,170,.9)', 'center', 700);

      ctx.restore();
    }

    function wrapText(txt, x, y, size, color, maxW, lh) {
      ctx.font = '700 ' + size + 'px ' + FONT;
      var words = txt.split(' ');
      var line = '', lines = [];
      for (var i = 0; i < words.length; i++) {
        var test = line ? line + ' ' + words[i] : words[i];
        if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = words[i]; }
        else line = test;
      }
      if (line) lines.push(line);
      for (var j = 0; j < lines.length; j++) {
        plainText(lines[j], x, y + j * lh, size, color, 'center', 700);
      }
    }

    function drawIdle(t, dim) {
      var k = 0.5 + 0.5 * Math.sin(t / 620);
      ctx.beginPath();
      ctx.arc(GR.cx, 392, 88 + k * 12, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(62,231,255,' + (0.16 + 0.14 * k) + ')';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(GR.cx, 392, 130 + k * 20, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(155,107,255,' + (0.1 + 0.1 * k) + ')';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      neonText('⚡', GR.cx, 386, 64, 'rgba(190,245,255,.9)', 'center', 34);
      plainText('REACTION ARENA', GR.cx, 476, 13, 'rgba(160,190,225,.75)', 'center', 800);
      if (dim) {
        ctx.fillStyle = 'rgba(2,4,10,.55)';
        ctx.fillRect(0, 0, VW, VH);
      }
    }

    /* ---------- 파티클 렌더 ---------- */
    function drawParticles() {
      if (!PT.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < PT.length; i++) {
        var p = PT[i];
        var k = 1 - p.life / p.ttl;
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.r * (0.3 + k * 0.9)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    function drawRings() {
      if (!RG.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < RG.length; i++) {
        var r = RG[i];
        var k = 1 - r.life / r.ttl;
        var rad = r.r0 + (r.r1 - r.r0) * (1 - k);
        ctx.globalAlpha = Math.max(0, k * 0.9);
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.6, r.w * k);
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    function drawFloats() {
      for (var i = 0; i < FL.length; i++) {
        var f = FL[i];
        var k = 1 - f.life / f.ttl;
        ctx.save();
        ctx.globalAlpha = Math.max(0, k);
        neonText(f.txt, f.x, f.y, f.size, f.color, 'center', 14);
        ctx.restore();
      }
    }

    /* ---------- 렌더 ---------- */
    function render(t) {
      if (!cssW) layout();
      ctx.setTransform(dprNow, 0, 0, dprNow, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      var bg = ctx.createLinearGradient(0, 0, 0, cssH);
      bg.addColorStop(0, '#081226');
      bg.addColorStop(1, '#02040a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cssW, cssH);

      // 레터박스 가장자리 프레임(데스크톱 좌우 / 폰 상하)
      var aw = VW * scale, ah = VH * scale;
      if (cssW - aw > 12) {
        var gl = ctx.createLinearGradient(0, 0, ox, 0);
        gl.addColorStop(0, 'rgba(62,231,255,0)');
        gl.addColorStop(1, 'rgba(62,231,255,.055)');
        ctx.fillStyle = gl;
        ctx.fillRect(0, 0, ox, cssH);
        var gr2 = ctx.createLinearGradient(cssW, 0, ox + aw, 0);
        gr2.addColorStop(0, 'rgba(155,107,255,0)');
        gr2.addColorStop(1, 'rgba(155,107,255,.05)');
        ctx.fillStyle = gr2;
        ctx.fillRect(ox + aw, 0, cssW - ox - aw, cssH);
      }
      if (cssH - ah > 12) {
        var gt = ctx.createLinearGradient(0, 0, 0, oy);
        gt.addColorStop(0, 'rgba(62,231,255,0)');
        gt.addColorStop(1, 'rgba(62,231,255,.04)');
        ctx.fillStyle = gt;
        ctx.fillRect(0, 0, cssW, oy);
        var gb = ctx.createLinearGradient(0, cssH, 0, oy + ah);
        gb.addColorStop(0, 'rgba(155,107,255,0)');
        gb.addColorStop(1, 'rgba(155,107,255,.04)');
        ctx.fillStyle = gb;
        ctx.fillRect(0, oy + ah, cssW, cssH - oy - ah);
      }
      if (cssW - aw > 12 || cssH - ah > 12) {
        ctx.strokeStyle = 'rgba(62,231,255,.12)';
        ctx.lineWidth = 1;
        ctx.strokeRect(ox + 0.5, oy + 0.5, aw - 1, ah - 1);
      }

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      ctx.beginPath();
      ctx.rect(0, 0, VW, VH);
      ctx.clip();
      var so = shakeOff();
      ctx.translate(so.x, so.y);

      drawBg(t);
      if (G.mode === 'party' && G.phase !== 'idle') {
        drawParty(t);
        drawParticles();
        drawRings();
        drawFloats();
        ctx.restore();
        return;
      }
      if (!R) drawIdle(t, G.phase === 'over');
      else if (G.phase === 'intro') drawIntro(t);
      else if (G.phase === 'wait') drawWait(t);
      else if (G.phase === 'signal' || G.phase === 'judge') drawActive(t);
      else if (G.phase === 'roundEnd') drawActiveDim(t);
      else drawIdle(t, true);

      drawParticles();
      drawRings();
      drawFloats();
      drawSignalLabel(t);

      if (G.phase === 'roundEnd') drawRoundEndCard(t);

      if (G.phase !== 'over') drawHud(t);
      drawFooter(t);
      ctx.restore();
    }
    function drawSignalLabel(t) {
      if (!R || G.phase !== 'signal') return;
      var halo = ctx.createRadialGradient(GR.cx, GR.cy - 6, 18, GR.cx, GR.cy - 6, 196);
      halo.addColorStop(0, 'rgba(4,9,20,.8)');
      halo.addColorStop(1, 'rgba(4,9,20,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(GR.cx - 210, GR.cy - 220, 420, 420);

      if (R.id === 'flash') {
        var el = (t - R.t0) / 1000;
        neonText('GO!', GR.cx, GR.cy - 18 - Math.min(8, el * 46), 96, '#d8fcff', 'center', 42);
        plainText('지금!', GR.cx, GR.cy + 62, 16, 'rgba(198,246,255,.95)', 'center', 800);
      } else if (R.id === 'gongo') {
        var ev = R.ev;
        if (!ev) return;
        if (!ev.go) {
          ctx.beginPath();
          ctx.arc(GR.cx, GR.cy - 18, 92, 0, Math.PI * 2);
          ctx.strokeStyle = hexA(ev.color, 0.5);
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(GR.cx - 52, GR.cy - 70);
          ctx.lineTo(GR.cx + 52, GR.cy + 34);
          ctx.strokeStyle = hexA(ev.color, 0.62);
          ctx.lineWidth = 6;
          ctx.stroke();
        }
        neonText(ev.label, GR.cx, GR.cy - 22, ev.go ? 92 : 78, ev.color, 'center', ev.go ? 44 : 22);
        plainText(ev.go ? '지금 터치!' : '참아!', GR.cx, GR.cy + 64, 17, hexA(ev.color, 0.95), 'center', 800);
      }
    }

    function drawActiveDim(t) {
      if (!R) return;
      ctx.save();
      ctx.globalAlpha = 0.22;
      if (R.id === 'rush') drawGrid(t, -1);
      else if (R.id === 'ring') drawRingArena(t);
      else if (R.id === 'hyper') drawHyperArena(t);
      ctx.restore();
    }

    /* ---------- 라운드 로직 ---------- */
    function buildGongo() {
      var seq = [];
      var i, order = [0, 1, 2, 3, 4, 5];
      for (i = order.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = order[i]; order[i] = order[j]; order[j] = tmp;
      }
      var goCount = 0;
      for (i = 0; i < 6; i++) {
        var isGo;
        if (goCount >= 3) isGo = false;
        else if (i === 5 && goCount < 3) isGo = true;
        else isGo = (i % 2 === 0) ? true : false;
        if (isGo) goCount++;
        var fakeCol = Math.random() < 0.5 ? C.pink : C.gold;
        seq.push(isGo
          ? { go: true, kind: 'go', color: C.emerald, label: 'GO!' }
          : { go: false, kind: fakeCol === C.pink ? 'pink' : 'gold', color: fakeCol, label: fakeCol === C.pink ? 'NO' : 'STOP' });
      }
      // 섞기 (첫 이벤트가 가짜일 확률 50%)
      for (i = seq.length - 1; i > 0; i--) {
        var jj = Math.floor(Math.random() * (i + 1));
        var tt = seq[i]; seq[i] = seq[jj]; seq[jj] = tt;
      }
      return seq;
    }

    function aiFor(n) {
      var b = [242, 272, 226, 84, 112][n - 1];
      var w = [16, 22, 14, 24, 12][n - 1];
      var ms = Math.max(110, Math.round(b + U.rand(-w, w)));
      var base;
      if (n === 1) base = ptsFlash(ms);
      else if (n === 2) base = ptsGongo(ms, 0.9);
      else if (n === 3) base = Math.round(ptsRushHit(ms) * 8 * 0.93);
      else if (n === 4) base = Math.round(ptsRing(ms) * 3 * 0.88);
      else { var taps = Math.max(8, Math.round(3000 / ms)); base = ptsHyper(taps, 2.2); }
      base = Math.round(base * U.rand(0.94, 1.05));
      return { ms: ms, base: base, grade: gradeOf(base / CH[n - 1].max), gain: 0 };
    }

    function nextRound() {
      G.round++;
      removeResult();
      if (G.round > CH.length) { finishGame(); return; }
      var ch = CH[G.round - 1];
      R = {
        id: ch.id, ch: ch, sub: 0,
        max: ch.id === 'rush' ? 8 : (ch.id === 'hyper' ? 1 : (ch.id === 'gongo' ? 6 : 3)),
        attempts: [], msList: [], hits: 0, errors: 0, correct: 0, penalty: 0,
        base: 0, node: -1, lastNode: -4, idx: 0, seq: [],
        t0: 0, sigAt: 0, nextBeat: 0, ringR: 320, speed: 270,
        judge: null, judgeMs: 620, offsets: [], pts: 0, taps: 0, mult: 1,
        hyperCombo: 0, lastTapT: 0, ev: null,
        ai: aiFor(G.round)
      };
      if (R.id === 'gongo') R.seq = buildGongo();
      G.phase = 'intro';
      phaseT = 0;
      G.ms = 0; G.acc = 0; G.grade = '-';
      SND.round(G.round);
      if (G.round === 5) { burst(GR.cx, 300, 24, [C.pink, C.gold], 320); }
    }

    function beginChallenge() {
      startAttempt();
    }

    function startAttempt() {
      if (!R) return;
      R.sub++;
      R.judge = null;
      phaseT = 0;
      if (R.id === 'flash') {
        G.phase = 'wait';
        R.sigAt = nowT + dly(U.rand(950, 2400));
        R.nextBeat = nowT + 120;
      } else if (R.id === 'gongo') {
        if (R.idx >= R.seq.length) { endRound(); return; }
        R.ev = R.seq[R.idx];
        R.idx++;
        G.phase = 'wait';
        R.sigAt = nowT + dly(U.rand(720, 1650));
        R.nextBeat = nowT + 140;
      } else if (R.id === 'rush') {
        var n = U.randi(0, 8);
        var guard = 0;
        while ((n === R.node || n === R.lastNode) && guard++ < 24) n = U.randi(0, 8);
        R.lastNode = R.node;
        R.node = n;
        R.t0 = nowT;
        G.phase = 'signal';
        SND.light();
      } else if (R.id === 'ring') {
        R.speed = [258, 292, 330][R.sub - 1] || 330;
        R.ringR = 322;
        R.t0 = nowT;
        G.phase = 'signal';
        SND.light();
      } else if (R.id === 'hyper') {
        R.taps = 0; R.pts = 0; R.mult = 1; R.hyperCombo = 0; R.lastTapT = 0;
        R.t0 = nowT;
        G.phase = 'signal';
        SND.go();
        shock(GR.cx, 380, 40, 340, C.pink, 0.5);
      }
    }

    function fireSignal() {
      if (!R) return;
      G.phase = 'signal';
      phaseT = 0;
      R.t0 = nowT;
      if (R.id === 'flash') {
        SND.go();
        shock(GR.cx, GR.cy, 34, 380, C.cyan, 0.55);
        burst(GR.cx, GR.cy, 14, [C.cyan, '#d8fcff'], 300);
        addShake(4, 0.16);
      } else if (R.id === 'gongo') {
        if (R.ev && R.ev.go) {
          SND.go();
          shock(GR.cx, GR.cy, 30, 320, C.emerald, 0.5);
        } else {
          SND.fake();
        }
      }
    }

    function onWaitTap() {
      if (!R) return;
      if (R.id === 'flash') {
        G.falseStarts++;
        R.penalty += 250;
        SND.buzz();
        addShake(9, 0.3);
        float('부정출발 +250ms', GR.cx, GR.cy - 152, C.red, 18);
        shock(GR.cx, GR.cy, 20, 220, C.red, 0.4);
        R.sigAt = nowT + dly(U.rand(850, 2100));
        R.nextBeat = nowT + 160;
        phaseT = 0;
      } else if (R.id === 'gongo') {
        R.errors++;
        SND.fake();
        float('아직이야!', GR.cx, GR.cy - 60, C.gold, 16);
        addShake(4, 0.2);
        updateLive();
      }
    }

    function tapAt(x, y) {
      if (!R || destroyed) return;
      nowT = Math.max(nowT, U.now());
      if (G.phase === 'wait') { onWaitTap(); return; }
      if (G.phase !== 'signal') return;
      if (R.id === 'flash') return hitFlash();
      if (R.id === 'gongo') return hitGongo();
      if (R.id === 'rush') return hitRush(x, y);
      if (R.id === 'ring') return hitRing();
      if (R.id === 'hyper') return hitHyper();
    }

    function primaryTap() {
      if (!startEl.hidden) { startGame('solo'); return; }
      if (R && R.id === 'rush' && G.phase === 'signal') {
        var c = nodeCenter(R.node);
        tapAt(c.x, c.y);
        return;
      }
      tapAt(GR.cx, GR.cy);
    }

    function judgePhase(ms, judge) {
      R.judge = judge;
      G.phase = 'judge';
      phaseT = 0;
      R.judgeMs = ms;
      updateLive();
    }

    function hitFlash() {
      var ms = Math.round(nowT - R.t0);
      R.attempts.push(ms);
      var g = gradeOf(ptsFlash(ms) / R.ch.max);
      var col = ms <= 220 ? C.cyan : (ms <= 300 ? C.emerald : (ms <= 400 ? C.gold : C.pink));
      SND.hit(ms);
      if (g === 'S+' || g === 'S') { SND.perfect(); SND.boom(false); }
      burst(GR.cx, GR.cy, ms <= 220 ? 34 : 20, [col, '#ffffff'], ms <= 220 ? 430 : 300);
      shock(GR.cx, GR.cy, 26, ms <= 220 ? 300 : 200, col, 0.45);
      addShake(ms <= 220 ? 8 : 4.5, 0.2);
      float(ms + 'ms', GR.cx, GR.cy - 120, col, 24);
      judgePhase(620, { txt: ms + 'ms', sub: g, color: col });
    }

    function hitGongo() {
      var ev = R.ev;
      if (!ev) return;
      if (!ev.go) {
        R.errors++;
        SND.buzz();
        addShake(8, 0.28);
        burst(GR.cx, GR.cy, 16, C.red, 280);
        float('페이크!', GR.cx, GR.cy - 90, C.red, 20);
        judgePhase(360, { txt: 'NO!', sub: '페이크에 반응', color: C.red });
        return;
      }
      var ms = Math.round(nowT - R.t0);
      R.msList.push(ms);
      R.hits++;
      var g = gradeOf(ptsGongo(ms, 1) / R.ch.max);
      SND.hit(ms);
      if (ms <= 240) SND.perfect();
      burst(GR.cx, GR.cy, 26, [C.emerald, '#e8fff6'], 360);
      shock(GR.cx, GR.cy, 24, 280, C.emerald, 0.45);
      float('GO! ' + ms + 'ms', GR.cx, GR.cy - 96, C.emerald, 20);
      judgePhase(400, { txt: ms + 'ms', sub: g, color: C.emerald });
    }

    function hitRush(x, y) {
      var idx = nodeAt(x, y);
      if (idx !== R.node) {
        R.errors++;
        SND.buzz();
        addShake(5, 0.2);
        float('MISS', x, y - 40, C.red, 18);
        judgePhase(240, { txt: 'X', sub: '다른 노드', color: C.red });
        R.node = -1;
        return;
      }
      var ms = Math.round(nowT - R.t0);
      R.msList.push(ms);
      R.hits++;
      R.pts += ptsRushHit(ms);
      var c = nodeCenter(idx);
      var g = gradeOf(ptsRushHit(ms) / 170);
      SND.hit(ms);
      burst(c.x, c.y, 14, [C.violet, '#e8ddff', C.cyan], 260);
      shock(c.x, c.y, 12, 76, C.violet, 0.32, 2);
      float(ms + 'ms', c.x, c.y - 52, C.violet, 16);
      judgePhase(130, { txt: '+' + ptsRushHit(ms), sub: 'HIT ' + R.hits + '/8', color: C.violet });
      R.node = -1;
    }

    function hitRing() {
      var off = Math.round((RING_TARGET - R.ringR) / R.speed * 1000);
      var a = Math.abs(off);
      var tag, col;
      if (a <= 25) { tag = 'PERFECT'; col = C.gold; SND.perfect(); }
      else if (a <= 65) { tag = 'GREAT'; col = C.emerald; SND.hit(200); }
      else if (a <= 130) { tag = 'GOOD'; col = C.cyan; SND.hit(300); }
      else { tag = 'MISS'; col = C.red; SND.miss(); }
      var pts = ptsRing(off);
      R.offsets.push(off);
      R.pts += pts;
      if (tag === 'PERFECT') {
        burst(GR.cx, 388, 32, [C.gold, '#fff6d8'], 400);
        shock(GR.cx, 388, 70, 210, C.gold, 0.5);
        addShake(7, 0.24);
      } else if (tag === 'MISS') {
        addShake(5, 0.22);
      } else {
        burst(GR.cx, 388, 16, [col], 260);
      }
      float((off > 0 ? '+' : '') + off + 'ms', GR.cx, 300, col, 18);
      judgePhase(760, { txt: (off > 0 ? '+' : '') + off + 'ms', sub: tag, color: col });    }

    function hitHyper() {
      R.taps++;
      var dtp = R.lastTapT ? (nowT - R.lastTapT) : 999;
      if (dtp > 720) R.hyperCombo = 0;
      R.hyperCombo++;
      R.mult = Math.min(5, 1 + Math.floor(R.hyperCombo / 5) * 0.5);
      R.pts += Math.round(22 * R.mult);
      R.lastTapT = nowT;
      SND.hit(dtp < 140 ? 180 : 260);
      if (R.hyperCombo % 5 === 0) {
        SND.perfect();
        shock(GR.cx, 380, 60, 250 + R.mult * 30, C.gold, 0.4);
        burst(GR.cx, 380, 12, [C.gold, C.pink], 320);
      } else {
        burst(GR.cx, 380, 4, [C.pink, C.gold], 200);
      }
      updateLive();
    }

    /* ---------- 결과 계산 ---------- */
    function computeResult() {
      var ch = R.ch, ms = 0, acc = 0, base = 0, note = '';
      if (R.id === 'flash') {
        var avg = R.attempts.length ? avgOf(R.attempts) : 1200;
        ms = Math.round(avg + R.penalty);
        base = ptsFlash(ms);
        acc = clamp(1 - Math.max(0, ms - 170) / 520, 0.12, 1);
        if (R.penalty) note = '부정출발 ' + G.falseStarts + '회 · +' + R.penalty + 'ms';
      } else if (R.id === 'gongo') {
        ms = R.msList.length ? Math.round(avgOf(R.msList)) : 999;
        acc = clamp((R.hits + R.correct) / Math.max(1, R.idx), 0, 1);
        base = ptsGongo(ms, acc);
        if (R.errors) note = '실수 ' + R.errors + '회';
      } else if (R.id === 'rush') {
        ms = R.msList.length ? Math.round(avgOf(R.msList)) : 999;
        acc = clamp(R.hits / Math.max(1, R.hits + R.errors), 0, 1);
        base = R.pts;
        if (R.errors) note = '빗나감 ' + R.errors + '회';
      } else if (R.id === 'ring') {
        ms = R.offsets.length ? Math.round(avgOf(R.offsets.map(function (v) { return Math.abs(v); }))) : 999;
        acc = clamp(R.offsets.filter(function (v) { return Math.abs(v) <= 130; }).length / Math.max(1, R.offsets.length), 0, 1);
        base = R.pts;
      } else if (R.id === 'hyper') {
        ms = R.taps > 1 ? Math.round(3000 / R.taps) : 999;
        acc = clamp(R.taps / 28, 0, 1);
        base = ptsHyper(R.taps, 1.8);
      }
      var ratio = base / (ch.max * progOf(R));
      return {
        id: R.id, ch: ch, name: ch.name, ico: ch.ico, ms: ms, acc: acc,
        base: base, grade: gradeOf(ratio), ratio: ratio, note: note,
        taps: R.taps, errors: R.errors, hits: R.hits
      };
    }

    function progOf(r) {
      if (!r) return 1;
      if (r.id === 'flash') return clamp((r.attempts ? r.attempts.length : 0) / 3, 0.14, 1);
      if (r.id === 'gongo') return clamp(r.idx / 6, 0.14, 1);
      if (r.id === 'rush') return clamp(r.sub / 8, 0.14, 1);
      if (r.id === 'ring') return clamp((r.offsets ? r.offsets.length : 0) / 3, 0.14, 1);
      if (r.id === 'hyper') return clamp((nowT - r.t0) / 3000, 0.14, 1);
      return 1;
    }

    function updateLive() {
      if (!R) return;
      var r = computeResult();
      G.ms = r.ms; G.acc = r.acc; G.grade = r.grade;
    }

    function endRound() {
      if (!R) return;
      var res = computeResult();
      var mult = G.combo;
      res.mult = mult;
      res.gain = Math.max(10, Math.round(res.base * mult));
      G.score += res.gain;
      G.results.push(res);
      G.lastRes = res;
      if (rankOf(res.grade) >= 3) G.combo = Math.min(2, Math.round((G.combo + 0.2) * 10) / 10);
      else G.combo = 1;
      G.bestCombo = Math.max(G.bestCombo, G.combo);
      if (G.mode === 'vs') {
        R.ai.gain = Math.round(R.ai.base * (1 + 0.15 * (G.round - 1)));
        G.aiTotal += R.ai.gain;
        res.aiMs = R.ai.ms;
        res.aiGain = R.ai.gain;
        if (res.gain >= R.ai.gain) G.aiWins++;
      }
      G.phase = 'roundEnd';
      phaseT = 0;
      G.ms = res.ms; G.acc = res.acc; G.grade = res.grade;
      SND.roundEnd(rankOf(res.grade));
      if (rankOf(res.grade) >= 4) {
        burst(GR.cx, 380, 46, [C.cyan, C.gold, C.emerald, C.pink], 460);
        shock(GR.cx, 380, 30, 320, C.gold, 0.6, 4);
        addShake(8, 0.3);
      }
      R.node = -1;
    }

    function advance() {
      if (!R) return;
      if (R.id === 'flash') {
        if (R.sub < R.max) startAttempt(); else endRound();
      } else if (R.id === 'gongo') {
        if (R.idx >= R.seq.length) endRound(); else startAttempt();
      } else if (R.id === 'rush') {
        if (R.sub >= R.max) endRound(); else startAttempt();
      } else if (R.id === 'ring') {
        if (R.sub < R.max) startAttempt(); else endRound();
      } else {
        endRound();
      }
    }

    /* ---------- 업데이트 ---------- */
    function updateSignal(t) {
      if (!R) return;
      if (R.id === 'flash') {
        if (t - R.t0 > 1250) {
          R.attempts.push(1250);
          SND.miss();
          addShake(4, 0.2);
          float('놓쳤어요', GR.cx, GR.cy - 100, C.red, 18);
          judgePhase(560, { txt: 'MISS', sub: '놓쳤어요', color: C.red });
        }
      } else if (R.id === 'gongo') {
        if (!R.ev) return;
        if (R.ev.go) {
          if (t - R.t0 > 1050) {
            R.errors++;
            SND.miss();
            float('놓쳤어요', GR.cx, GR.cy - 100, C.red, 18);
            judgePhase(380, { txt: 'MISS', sub: 'GO를 놓침', color: C.red });
          }
        } else if (t - R.t0 > 470) {
          R.correct++;
          float('통과!', GR.cx, GR.cy - 92, C.emerald, 16);
          judgePhase(220, { txt: 'PASS', sub: '잘 참았어', color: C.emerald });
        }
      } else if (R.id === 'rush') {
        if (t - R.t0 > 1100) {
          R.errors++;
          SND.miss();
          float('놓쳤어요', GR.cx, 300, C.red, 16);
          judgePhase(220, { txt: 'MISS', sub: '너무 느려', color: C.red });
          R.node = -1;
        }
      } else if (R.id === 'ring') {
        var el = (t - R.t0) / 1000;
        R.ringR = 322 - R.speed * Math.max(0, el - 0.32);
        if (R.ringR < RING_TARGET - 150) {
          R.offsets.push(999);
          SND.miss();
          addShake(4, 0.2);
          float('놓쳤어요', GR.cx, 300, C.red, 18);
          judgePhase(600, { txt: 'MISS', sub: '링을 놓침', color: C.red });
        }
      } else if (R.id === 'hyper') {
        if (t - R.t0 > 3000) {
          R.pts = Math.min(1500, R.pts);
          SND.boom(true);
          addShake(12, 0.45);
          burst(GR.cx, 380, 60, [C.pink, C.gold, '#fff'], 520);
          shock(GR.cx, 380, 40, 420, C.pink, 0.7, 5);
          judgePhase(420, { txt: 'FINISH!', sub: R.taps + ' TAP', color: C.gold });
        }
      }
    }

    function update(dt, t) {
      nowT = t;
      if (pauseT) return;
      while (Q.length && t >= Q[0].at) {
        var q = Q.shift();
        try { q.fn(); } catch (e) { }
      }
      if (destroyed) return;
      phaseT += dt * 1000;

      if (G.mode === 'party' && G.phase !== 'idle') {
        updateParty(dt, t);
        updateFx(dt);
        return;
      }

      if (R && G.phase === 'wait' && t >= R.nextBeat) {
        R.nextBeat = t + (R.id === 'flash' ? 300 : 340);
        SND.heart();
        ctx.save();
        shock(GR.cx, GR.cy, 92, 150, 'rgba(255,90,120,.9)', 0.5, 1.6);
        ctx.restore();
      }

      if (R) {
        if (G.phase === 'intro') {
          if (phaseT > dly(1150)) beginChallenge();
        } else if (G.phase === 'wait') {
          if (t >= R.sigAt) fireSignal();
        } else if (G.phase === 'signal') {
          updateSignal(t);
        } else if (G.phase === 'judge') {
          if (phaseT > (R.judgeMs || 620)) advance();
        } else if (G.phase === 'roundEnd') {
          if (phaseT > dly(1750)) nextRound();
        }
      }
      updateFx(dt);
    }

    /* ---------- 결과 카드 ---------- */
    function removeResult() {
      var o = wrap.querySelector('.gm-overlay');
      if (o && o.parentNode) o.parentNode.removeChild(o);
    }

    function rowCls(g) {
      if (g === 'S+' || g === 'S') return 'is-s';
      if (g === 'A') return 'is-a';
      if (g === 'B') return 'is-b';
      return 'is-c';
    }

    function finishGame() {
      G.over = true;
      G.phase = 'over';
      R = null;
      Q.length = 0;
      var total = G.score;
      var msPool = G.results.filter(function (r) { return r.id !== 'hyper' && r.ms > 0 && r.ms < 900; }).map(function (r) { return r.ms; });
      var avgMs = msPool.length ? Math.round(avgOf(msPool)) : 0;
      var grade = overallGrade(total);
      var vsWin = G.mode === 'vs' && total > G.aiTotal;
      var vsLose = G.mode === 'vs' && total < G.aiTotal;
      var coins = clamp(Math.round(total / 220) + (vsWin ? 4 : 0), 1, 40);

      G.coins = coins;
      G.newBest = !!api.setBest(total);
      if (avgMs && (!store.bestMs || avgMs < store.bestMs)) { store.bestMs = avgMs; G.newBestMs = true; }
      if (total > store.best) store.best = total;
      store.games++;
      if (grade === 'S+') store.sPlus++;
      if (G.mode === 'vs') { if (vsWin) store.wins++; else if (vsLose) store.losses++; }
      saveStore();
      api.addCoins(coins, '네온 리액션 아레나 점수');
      refreshStartText();
      SND.win();

      showResult({ total: total, avgMs: avgMs, grade: grade, vsWin: vsWin, vsLose: vsLose, coins: coins });
    }

    function showResult(o) {
      removeResult();
      var rows = G.results.map(function (r, i) {
        return '<div class="ra-row">' +
          '<span class="ra-rn">' + (i + 1) + '</span>' +
          '<span class="ra-rt">' + r.ico + ' ' + r.name + '</span>' +
          '<span class="ra-rm">' + (r.ms < 900 ? r.ms + 'ms' : '—') + '</span>' +
          '<span class="ra-rg ' + rowCls(r.grade) + '">' + r.grade + '</span>' +
          '<span class="ra-rs">+' + U.num(r.gain) + '</span>' +
          '</div>';
      }).join('');

      var title = '⚡ 아레나 클리어!';
      if (G.mode === 'vs') title = o.vsWin ? '⚔ 라이벌 격파!' : (o.vsLose ? '⚔ 아쉬운 패배' : '⚔ 무승부');
      var sub = '5라운드 완주 · 평균 반응 <b>' + (o.avgMs ? o.avgMs + 'ms' : '—') + '</b> · 최대 콤보 <b>×' + G.bestCombo.toFixed(1) + '</b>';
      if (G.mode === 'vs') sub += '<br>AI 라이벌 <b>' + U.num(G.aiTotal) + '</b> · 라운드 <b>' + G.aiWins + '승</b>';
      var note = '🪙 +' + o.coins + ' 코인';
      if (G.newBest) note += ' · 🏆 최고 기록 갱신!';
      if (G.newBestMs && o.avgMs) note += ' · ⚡ 최고 반응 ' + o.avgMs + 'ms!';

      var el = document.createElement('div');
      el.className = 'gm-overlay ra-result';
      el.innerHTML =
        '<div class="gm-overlay-card">' +
        '<span class="gm-result-emoji">' + (G.mode === 'vs' && o.vsWin ? '🏆' : '⚡') + '</span>' +
        '<h3 class="gm-result-title">' + title + '</h3>' +
        '<p class="gm-result-sub">' + sub + '</p>' +
        '<div class="gm-result-grid">' +
        '<div class="gm-result-cell"><small>종합 점수</small><b>' + U.num(o.total) + '</b></div>' +
        '<div class="gm-result-cell"><small>평균 반응</small><b>' + (o.avgMs ? o.avgMs + 'ms' : '—') + '</b></div>' +
        '<div class="gm-result-cell"><small>종합 등급</small><b style="color:' + gradeColor(o.grade) + '">' + o.grade + '</b></div>' +
        '</div>' +
        '<div class="ra-table">' + rows + '</div>' +
        '<p class="ra-note">' + note + '</p>' +
        '<div class="gm-result-btns">' +
        '<button type="button" class="gm-btn gm-btn-primary" id="raAgain">🔄 다시 하기</button>' +
        '<button type="button" class="gm-btn" id="raModes">모드 선택</button>' +
        '<button type="button" class="gm-btn gm-btn-ghost" id="raHome">포털로</button>' +
        '</div>' +
        '</div>';
      wrap.appendChild(el);
      var again = el.querySelector('#raAgain');
      var modes = el.querySelector('#raModes');
      var home = el.querySelector('#raHome');
      if (again) again.addEventListener('click', function () { startGame(G.mode); });
      if (modes) modes.addEventListener('click', function () { toModes(); });
      if (home) home.addEventListener('click', function () { try { api.back(); } catch (e) { } });
    }

    function toModes() {
      removeResult();
      R = null;
      Q.length = 0;
      G.phase = 'idle';
      G.round = 0;
      G.score = 0;
      G.combo = 1;
      G.grade = '-';
      G.ms = 0;
      G.acc = 0;
      G.over = false;
      startEl.hidden = false;
      refreshStartText();
      layout();
    }

    function startGame(mode) {
      if (destroyed) return;
      if (mode === 'party') { startParty(); return; }
      G.mode = mode === 'vs' ? 'vs' : 'solo';
      G.round = 0; G.score = 0; G.combo = 1; G.bestCombo = 1;
      G.grade = '-'; G.ms = 0; G.acc = 0; G.results = [];
      G.falseStarts = 0; G.penalty = 0; G.over = false; G.coins = 0;
      G.newBest = false; G.newBestMs = false;
      G.aiTotal = 0; G.aiWins = 0; G.hyperCombo = 0; G.lastRes = null;
      PT.length = 0; RG.length = 0; FL.length = 0; Q.length = 0;
      R = null;
      startEl.hidden = true;
      removeResult();
      api.addPlay();
      SND.ready();
      layout();
      nextRound();
    }

    /* ============================================================
       v4.9 · 👥 2~4인 동시 순발력 배틀 (party)
       ------------------------------------------------------------
       · 화면을 2/3/4 가로 구역으로 나누고 각자 색 패드 배정
       · 중앙 신호가 에메랄드 GO! 로 켜지는 순간 가장 먼저 누른 사람 +1
       · 가짜 신호(핑크)에 누르면 -1 + 그 라운드 봉인
       · 5라운드 후 최다 득점 우승, 동점이면 서든데스 라운드
       ============================================================ */
    var PJ_COL = ['#3ee7ff', '#ff56d1', '#3dffb0', '#ffd166'];
    var PJ_NAME = ['P1', 'P2', 'P3', 'P4'];
    var PJ = {
      n: 2, pts: [], locked: [], ms: [], round: 0, total: 5, extra: 0,
      phase: 'idle', t0: 0, sigAt: 0, goAt: 0, fakeT: 0, fakeAt: 0, fakeOn: false,
      winner: -1, done: false
    };

    function pjBand(i) {
      var h = VH / PJ.n;
      return { y: VH - (i + 1) * h, h: h };
    }
    function pjPlayerAt(y) {
      for (var i = 0; i < PJ.n; i++) {
        var b = pjBand(i);
        if (y >= b.y && y < b.y + b.h) return i;
      }
      return -1;
    }
    function pjLeader() {
      var best = -1, tie = false, idx = -1;
      for (var i = 0; i < PJ.n; i++) {
        if (PJ.pts[i] > best) { best = PJ.pts[i]; idx = i; tie = false; }
        else if (PJ.pts[i] === best) tie = true;
      }
      return { idx: idx, tie: tie, best: best };
    }

    function startParty() {
      var n = Math.round(Number(api.multiPlayers) || 2);
      n = clamp(n, 2, 4);
      PJ.n = n;
      PJ.pts = []; PJ.locked = []; PJ.ms = [];
      for (var i = 0; i < n; i++) { PJ.pts.push(0); PJ.locked.push(false); PJ.ms.push(0); }
      PJ.round = 0; PJ.total = 5; PJ.extra = 0;
      PJ.done = false; PJ.winner = -1;
      PJ.fakeOn = false; PJ.fakeT = 0;
      G.mode = 'party'; G.phase = 'party'; G.over = false;
      G.score = 0; G.results = [];
      R = null; Q.length = 0;
      PT.length = 0; RG.length = 0; FL.length = 0;
      startEl.hidden = true;
      removeResult();
      try { api.addPlay(); } catch (e) { }
      try { SND.ready(); } catch (e) { }
      layout();
      pjNextRound(1);
    }

    function pjNextRound(num) {
      PJ.round = num;
      PJ.phase = 'intro';
      PJ.t0 = nowT;
      PJ.winner = -1;
      PJ.fakeOn = false;
      PJ.fakeT = 0;
      PJ.goAt = 0;
      for (var i = 0; i < PJ.n; i++) PJ.locked[i] = false;
      var lead = dly(880) + 160 + Math.random() * dly(1700);
      PJ.sigAt = nowT + lead;
      if (Math.random() < 0.36) PJ.fakeT = nowT + dly(380) + Math.random() * Math.max(220, lead * 0.6);
      try { SND.round(num); } catch (e) { }
    }

    function pjTap(i) {
      if (PJ.done || i < 0 || i >= PJ.n) return;
      if (PJ.locked[i]) return;
      if (PJ.phase === 'wait') {
        PJ.locked[i] = true;
        PJ.pts[i] = Math.max(0, PJ.pts[i] - 1);
        var b = pjBand(i);
        try { SND.buzz(); } catch (e) { }
        addShake(8, 0.3);
        float('-1 부정출발', VW / 2, b.y + b.h / 2 - 26, C.red, 19);
        burst(VW / 2, b.y + b.h / 2, 16, C.red, 320);
        var all = true;
        for (var k = 0; k < PJ.n; k++) if (!PJ.locked[k]) all = false;
        if (all) pjEndRound(-1, 0);
      } else if (PJ.phase === 'go') {
        pjEndRound(i, Math.max(1, Math.round(U.now() - PJ.goAt)));
      }
    }

    function pjEndRound(winner, ms) {
      if (PJ.phase === 'judge' || PJ.done) return;
      PJ.phase = 'judge';
      PJ.t0 = nowT;
      PJ.winner = winner;
      if (winner >= 0) {
        PJ.pts[winner] += 1;
        PJ.ms[winner] = ms;
        var b = pjBand(winner);
        burst(VW / 2, b.y + b.h / 2, 40, [PJ_COL[winner], '#ffffff'], 380);
        shock(VW / 2, b.y + b.h / 2, 26, 240, PJ_COL[winner], 0.6, 4);
        addShake(7, 0.3);
        try { SND.perfect(); } catch (e) { }
        float(PJ_NAME[winner] + ' +1', VW / 2, b.y + b.h / 2 - 34, PJ_COL[winner], 26);
        float(ms + 'ms', VW / 2, b.y + b.h / 2 + 6, '#ffffff', 16);
      } else {
        try { SND.miss(); } catch (e) { }
        float('무승부 라운드', VW / 2, VH / 2 - 118, C.dim, 18);
      }
    }

    function pjAdvance() {
      var maxR = PJ.total + PJ.extra;
      if (PJ.round >= maxR) {
        var top = pjLeader();
        if (top.tie && PJ.extra < 3) { PJ.extra += 1; pjNextRound(PJ.round + 1); return; }
        pjFinish();
        return;
      }
      pjNextRound(PJ.round + 1);
    }

    function pjFinish() {
      PJ.done = true;
      PJ.phase = 'done';
      G.over = true;
      G.phase = 'over';
      try { SND.win(); } catch (e) { }
      for (var i = 0; i < PJ.n; i++) {
        var b = pjBand(i);
        burst(VW / 2, b.y + b.h / 2, 18, PJ_COL[i], 300);
      }
      GFX_FINISH();
    }
    function GFX_FINISH() {
      if (typeof api.onMultiFinish === 'function') {
        try { api.onMultiFinish(PJ.pts.slice()); } catch (e) { }
      }
    }

    function updateParty(dt, t) {
      if (PJ.done) return;
      if (PJ.phase === 'intro') {
        if (t - PJ.t0 > dly(880)) PJ.phase = 'wait';
      } else if (PJ.phase === 'wait') {
        if (PJ.fakeT && t > PJ.fakeT) {
          PJ.fakeT = 0; PJ.fakeOn = true; PJ.fakeAt = t;
          try { SND.fake(); } catch (e) { }
        }
        if (PJ.fakeOn && t - PJ.fakeAt > 250) PJ.fakeOn = false;
        if (t >= PJ.sigAt) {
          PJ.phase = 'go';
          PJ.goAt = t;
          try { SND.go(); } catch (e) { }
          addShake(6, 0.24);
          shock(VW / 2, VH / 2, 34, 300, C.emerald, 0.5, 4);
        }
      } else if (PJ.phase === 'go') {
        if (t - PJ.goAt > 1500) pjEndRound(-1, 0);
      } else if (PJ.phase === 'judge') {
        if (t - PJ.t0 > 1150) pjAdvance();
      }
    }

    function drawParty(t) {
      var i, b, col;
      /* 라운드 표시 */
      var maxR = PJ.total + PJ.extra;
      plainText('👥 ' + PJ.n + '인 동시 배틀 · ROUND ' + Math.min(PJ.round, maxR) + ' / ' + maxR, VW / 2, 24, 11, C.dim, 'center', 800);
      /* 셀 */
      for (i = 0; i < PJ.n; i++) {
        b = pjBand(i);
        col = PJ_COL[i];
        var g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
        g.addColorStop(0, hexA(col, 0.035));
        g.addColorStop(1, hexA(col, 0.12));
        ctx.fillStyle = g;
        ctx.fillRect(0, b.y, VW, b.h);
        var hot = (PJ.phase === 'go' && !PJ.locked[i]);
        ctx.strokeStyle = hexA(col, PJ.locked[i] ? 0.1 : (hot ? 0.9 : 0.3));
        ctx.lineWidth = hot ? 3 : 1.5;
        ctx.beginPath(); ctx.moveTo(0, b.y + 0.5); ctx.lineTo(VW, b.y + 0.5); ctx.stroke();
        var nameY = b.y + b.h / 2 + 2;
        neonText(PJ_NAME[i], 24, nameY, 21, PJ.locked[i] ? C.dim : col, 'left', 12, 900);
        neonText(String(PJ.pts[i]), VW - 24, nameY + 3, 38, PJ.locked[i] ? C.dim : '#f4fbff', 'right', 14, 900);
        if (PJ.locked[i]) plainText('봉인', VW - 24, b.y + b.h - 18, 11, C.red, 'right', 800);
        else if (PJ.phase === 'go') plainText('지금!', 24, b.y + b.h - 18, 12, hexA(col, .9), 'left', 800);
        if (PJ.ms[i] > 0 && PJ.winner === i && PJ.phase === 'judge') {
          plainText(PJ.ms[i] + 'ms', VW - 24, b.y + b.h - 18, 12, '#ffffff', 'right', 800);
        }
        /* 점수 핍 */
        for (var p = 0; p < maxR; p++) {
          var px = 24 + p * 13, py = b.y + b.h - 34;
          ctx.beginPath();
          ctx.arc(px, py, 4, 0, Math.PI * 2);
          ctx.fillStyle = p < PJ.pts[i] ? col : 'rgba(255,255,255,.13)';
          ctx.fill();
        }
      }
      /* 중앙 신호 */
      var cx = VW / 2, cy = VH / 2;
      var pulse = 0.5 + 0.5 * Math.sin(t / 150);
      if (PJ.phase === 'wait') {
        var danger = PJ.fakeOn;
        ctx.fillStyle = danger ? hexA(C.pink, 0.2 + pulse * 0.22) : 'rgba(255,70,90,' + (0.06 + pulse * 0.07) + ')';
        ctx.beginPath(); ctx.arc(cx, cy, 66 + pulse * 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = danger ? hexA(C.pink, .95) : 'rgba(255,90,120,.45)';
        ctx.lineWidth = 2; ctx.stroke();
        neonText(danger ? 'FAKE' : 'READY', cx, cy + 9, 23, danger ? C.pink : 'rgba(255,150,160,.85)', 'center', 14, 900);
      } else if (PJ.phase === 'go') {
        var k = Math.min(1, (t - PJ.goAt) / 240);
        ctx.fillStyle = hexA(C.emerald, 0.24 + 0.2 * (1 - k));
        ctx.beginPath(); ctx.arc(cx, cy, 66 + k * 30, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = C.emerald; ctx.lineWidth = 3; ctx.stroke();
        neonText('GO!', cx, cy + 12, 34, '#eafff6', 'center', 22, 900);
      } else if (PJ.phase === 'intro') {
        neonText('ROUND ' + PJ.round, cx, cy + 10, 30, C.cyan, 'center', 16, 900);
        plainText('신호를 기다려…', cx, cy + 44, 12, C.dim, 'center', 800);
      } else if (PJ.phase === 'judge') {
        if (PJ.winner >= 0) neonText(PJ_NAME[PJ.winner] + ' 승리!', cx, cy + 12, 30, PJ_COL[PJ.winner], 'center', 18, 900);
        else neonText('무승부', cx, cy + 12, 26, C.dim, 'center', 12, 900);
      } else if (PJ.phase === 'done') {
        var top = pjLeader();
        neonText('🏆 ' + (top.idx >= 0 ? PJ_NAME[top.idx] : '—') + ' 우승!', cx, cy + 10, 30, PJ_COL[Math.max(0, top.idx)], 'center', 18, 900);
      }
      /* 하단 힌트 */
      if (PJ.phase === 'intro' || PJ.phase === 'wait') {
        plainText('각자 자기 구역을 터치 · 키보드 1 · 2 · 3 · 4', VW / 2, VH - 12, 11, 'rgba(180,200,230,.62)', 'center', 800);
      }
    }

    /* ---------- 입력 ---------- */
    function onDown(e) {
      if (destroyed) return;
      if (!startEl.hidden) return;
      if (e.cancelable) e.preventDefault();
      var v = toVirt(e.clientX, e.clientY);
      if (G.mode === 'party') { pjTap(pjPlayerAt(v.y)); return; }
      tapAt(v.x, v.y);
    }
    canvas.addEventListener('pointerdown', onDown);

    function onKey(e) {
      var tg = e.target;
      if (tg && /^(INPUT|TEXTAREA|SELECT)$/i.test(tg.tagName || '')) return;
      if (tg && tg.isContentEditable) return;
      if (G.mode === 'party' && G.phase !== 'idle' && startEl.hidden) {
        if (/^[1-4]$/.test(e.key)) { e.preventDefault(); pjTap(parseInt(e.key, 10) - 1); return; }
        if (e.code === 'Space' || e.key === ' ' || e.code === 'Enter' || e.key === 'Enter') { e.preventDefault(); pjTap(0); return; }
        return;
      }
      if (e.code === 'Space' || e.key === ' ' || e.code === 'Enter' || e.key === 'Enter') {
        if (startEl.hidden === false) {
          if (wrap.querySelector('.gm-overlay')) return;
          e.preventDefault();
          startGame('solo');
          return;
        }
        e.preventDefault();
        primaryTap();
      } else if (/^[1-9]$/.test(e.key)) {
        if (startEl.hidden === false) return;
        e.preventDefault();
        if (R && R.id === 'rush' && G.phase === 'signal') {
          var c = nodeCenter(parseInt(e.key, 10) - 1);
          tapAt(c.x, c.y);
        } else primaryTap();
      }
    }
    window.addEventListener('keydown', onKey);

    /* ---------- 시작 ---------- */
    var soloBtn = startEl.querySelector('#raSolo');
    var vsBtn = startEl.querySelector('#raVs');
    var partyBtn = startEl.querySelector('#raParty');
    if (soloBtn) soloBtn.addEventListener('click', function () { startGame('solo'); });
    if (vsBtn) vsBtn.addEventListener('click', function () { startGame('vs'); });
    if (partyBtn) partyBtn.addEventListener('click', function () { startGame('party'); });

    /* v4.9 · 포털에서 2~4인으로 들어오면 바로 동시 배틀 */
    if (api.multiPlayers >= 2) {
      if (partyBtn) partyBtn.hidden = false;
      startParty();
    }

    raf = requestAnimationFrame(loop);
    function loop(ts) {
      if (destroyed) return;
      raf = requestAnimationFrame(loop);
      var t = ts || U.now();
      var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016;
      lastT = t;
      update(dt, t);
      render(t);
    }

    /* ---------- 반환 ---------- */
    return {
      destroy: function () {
        destroyed = true;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        Q.length = 0;
        if (ro) { try { ro.disconnect(); } catch (e) { } }
        window.removeEventListener('resize', layout);
        window.removeEventListener('keydown', onKey);
        canvas.removeEventListener('pointerdown', onDown);
        PT.length = 0; RG.length = 0; FL.length = 0;
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function (on) {
        if (on) {
          lastT = 0;
          if (!pauseT) pauseT = U.now();
        } else {
          if (pauseT) {
            var d = U.now() - pauseT;
            pauseT = 0;
            if (G.mode === 'party') {
              PJ.sigAt += d; PJ.t0 += d; PJ.goAt += d;
              if (PJ.fakeT) PJ.fakeT += d;
              if (PJ.fakeAt) PJ.fakeAt += d;
            }
            for (var qi = 0; qi < Q.length; qi++) Q[qi].at += d;
          }
          lastT = 0;
        }
      },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return {
            mode: G.mode, phase: G.phase, round: G.round, score: G.score,
            combo: G.combo, bestCombo: G.bestCombo, grade: G.grade, ms: G.ms, acc: G.acc,
            falseStarts: G.falseStarts, over: G.over, coins: G.coins,
            newBest: G.newBest, aiTotal: G.aiTotal, aiWins: G.aiWins, fast: G.fast,
            roundId: R ? R.id : null,
            sub: R ? R.sub : 0,
            node: R ? R.node : -1,
            hits: R ? R.hits : 0,
            errors: R ? R.errors : 0,
            ringR: R ? Math.round(R.ringR) : 0,
            speed: R ? R.speed : 0,
            taps: R ? R.taps : 0,
            mult: R ? R.mult : 1,
            gongo: (R && R.ev) ? { go: !!R.ev.go, label: R.ev.label } : null,
            attempts: R ? R.attempts.slice() : [],
            msList: R ? R.msList.slice() : [],
            offsets: R ? R.offsets.slice() : [],
            ai: R ? R.ai : null,
            lastRes: G.lastRes ? { name: G.lastRes.name, ms: G.lastRes.ms, grade: G.lastRes.grade, gain: G.lastRes.gain, base: G.lastRes.base, aiMs: G.lastRes.aiMs || 0 } : null,
            results: G.results.map(function (r) { return { name: r.name, ms: r.ms, grade: r.grade, gain: r.gain, base: r.base }; }),
            overlay: !!wrap.querySelector('.gm-overlay'),
            startOpen: !startEl.hidden,
            geom: { w: Math.round(cssW), h: Math.round(cssH), scale: Math.round(scale * 1000) / 1000, ox: Math.round(ox), oy: Math.round(oy) }
          };
        },
        start: function (mode) { startGame(mode || 'solo'); },
        startParty: function () { startParty(); },
        party: function () {
          return {
            n: PJ.n, pts: PJ.pts.slice(), locked: PJ.locked.slice(), ms: PJ.ms.slice(),
            round: PJ.round, total: PJ.total + PJ.extra, phase: PJ.phase,
            winner: PJ.winner, done: PJ.done
          };
        },
        partyTap: function (i) { pjTap(i == null ? 0 : i); },
        partyBand: function (i) { return pjBand(i); },
        partyGo: function () { if (PJ.phase === 'wait') { PJ.sigAt = nowT; } },
        setFast: function (v) { G.fast = !!v; },
        fire: function () { if (R && G.phase === 'wait') fireSignal(); },
        holdWait: function (ms) { if (R && G.phase === 'wait') { R.sigAt = nowT + (ms || 2000); R.nextBeat = nowT + (ms || 2000) + 400; } },
        skipWait: function () { if (R && G.phase === 'wait') { R.sigAt = nowT; fireSignal(); } },
        falseStart: function () { if (R && G.phase === 'wait') onWaitTap(); },
        tapCenter: function () { primaryTap(); },
        tapNode: function (i) { var c = nodeCenter(i); tapAt(c.x, c.y); },
        nodeCenter: function (i) { return nodeCenter(i); },
        ringTap: function (offMs) {
          if (R && R.id === 'ring') {
            R.ringR = RING_TARGET + (offMs || 0) * R.speed / 1000;
            primaryTap();
          }
        },
        hyperTap: function (n) {
          n = n || 1;
          for (var i = 0; i < n; i++) { if (G.phase === 'signal' && R && R.id === 'hyper') primaryTap(); }
        },
        setRoundData: function (ms) {
          if (!R) return;
          ms = ms || 210;
          if (R.id === 'flash') { R.attempts = [ms - 12, ms, ms + 14]; R.sub = 3; }
          else if (R.id === 'gongo') { R.hits = 3; R.correct = 3; R.msList = [ms, ms + 9, ms - 7]; R.idx = 6; }
          else if (R.id === 'rush') {
            R.hits = 8; R.sub = 8; R.msList = []; R.pts = 0;
            for (var i = 0; i < 8; i++) { R.msList.push(ms); R.pts += ptsRushHit(ms); }
          } else if (R.id === 'ring') { R.offsets = [12, -19, 24]; R.sub = 3; R.pts = ptsRing(12) + ptsRing(19) + ptsRing(24); }
          else if (R.id === 'hyper') { R.taps = 22; R.pts = ptsHyper(22, 1.8); }
          endRound();
        },
        next: function () { if (G.phase === 'roundEnd') nextRound(); },
        quickFinish: function () {
          if (G.phase === 'idle') startGame(G.mode);
          var guard = 0;
          while (!G.over && guard++ < 30) {
            if (G.phase === 'roundEnd') { nextRound(); continue; }
            if (G.phase === 'over') break;
            if (R) { this.setRoundData(205); continue; }
            break;
          }
        },
        forceOver: function () {
          if (G.phase === 'idle') startGame(G.mode);
          while (!G.over) {
            if (G.phase === 'roundEnd') { nextRound(); continue; }
            if (G.phase === 'over') break;
            if (R) { this.setRoundData(320); continue; }
            break;
          }
        },
        toModes: function () { toModes(); },
        v2c: function (x, y) { return v2c(x, y); },
        canvasBox: function () { var r = canvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; },
        hitTestNode: function (x, y) { return nodeAt(x, y); },
        mode: function () { return G.mode; }
      }
    };
  }

  GL.register({
    id: 'reaction',
    title: '네온 리액션 아레나: 반사신경 배틀',
    icon: '⚡',
    genre: 'action',
    badge: '액션·반사신경',
    accent: '#3ee7ff',
    desc: '시안 플래시 · GO 트랩 · 3×3 타겟 러시 · 링 퍼펙트 · 하이퍼 연타 5라운드. AI 라이벌과 ms 대결.',
    keywords: '리액션 반응속도 반사신경 순발력 스피드 테스트 reaction reflex speed 탭 연타 ai 대결 아레나 네온 미니게임',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
