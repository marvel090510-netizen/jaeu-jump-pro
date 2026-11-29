/* ============================================================
   🌟 재우의 게임랜드 (Jaeu GameLand) v1.8 — 포털 엔진
   ------------------------------------------------------------
   • GameLand.register(gameDef) 로 게임을 계속 추가할 수 있는 모듈 구조
   • 저장(localStorage) · WebAudio · 파티클/화면흔들림 · 토스트 · 라우팅
   ============================================================ */
(function () {
  'use strict';

  var LS_KEY = 'jaeu.gameland.v1';
  var VERSION = '1.8';

  /* ---------------- 저장 ---------------- */
  var DEFAULT_STATE = { coins: 0, plays: 0, bests: {}, favs: [], sound: true, firstSeen: 0 };

  function loadState() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = {};
    var out = {
      coins: Math.max(0, Number(s.coins) || 0),
      plays: Math.max(0, Number(s.plays) || 0),
      bests: (s.bests && typeof s.bests === 'object') ? s.bests : {},
      favs: Array.isArray(s.favs) ? s.favs.filter(function (x) { return typeof x === 'string'; }) : [],
      sound: s.sound !== false,
      firstSeen: Number(s.firstSeen) || Date.now()
    };
    return out;
  }

  var state = loadState();

  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { /* 사파리 사생활 모드 등 */ }
  }
  save();

  /* ---------------- 유틸 ---------------- */
  var U = {
    clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    rand: function (a, b) { return a + Math.random() * (b - a); },
    randi: function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick: function (arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    num: function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); },
    now: function () { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  };

  /* ---------------- WebAudio 사운드 ---------------- */
  var SFX = (function () {
    var ctx = null, master = null, noiseBuf = null, unlocked = false;

    function ac() {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.4;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') { try { var pr = ctx.resume(); if (pr && pr.catch) pr.catch(function () { }); } catch (e) { } }
      return ctx;
    }

    function noiseBuffer(c) {
      if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
      var len = Math.floor(c.sampleRate * 0.6);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      noiseBuf = buf;
      return buf;
    }

    function tone(o) {
      if (!state.sound) return;
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator();
      var g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq || 440, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + (o.dur || 0.12));
      var peak = (o.gain == null ? 0.2 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.12));
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + (o.dur || 0.12) + 0.03);
    }

    function noise(o) {
      if (!state.sound) return;
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      var f = c.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1200, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.to), t0 + (o.dur || 0.14));
      f.Q.value = o.q == null ? 0.9 : o.q;
      var g = c.createGain();
      var peak = (o.gain == null ? 0.2 : o.gain);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.14));
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + (o.dur || 0.14) + 0.02);
    }

    var api = {
      unlock: function () { unlocked = true; ac(); },
      isUnlocked: function () { return unlocked; },
      tap: function () { tone({ freq: 620, to: 760, dur: 0.055, type: 'triangle', gain: 0.11 }); },
      click: function () { tone({ freq: 420, to: 520, dur: 0.05, type: 'square', gain: 0.07 }); },
      coin: function () {
        tone({ freq: 980, to: 1320, dur: 0.08, type: 'triangle', gain: 0.16 });
        tone({ freq: 1480, dur: 0.1, type: 'triangle', gain: 0.11, delay: 0.07 });
      },
      stone: function () {
        noise({ freq: 900, to: 260, dur: 0.11, gain: 0.22, filter: 'bandpass', q: 1.4 });
        tone({ freq: 220, to: 96, dur: 0.13, type: 'sine', gain: 0.24 });
        tone({ freq: 520, to: 300, dur: 0.06, type: 'triangle', gain: 0.07 });
      },
      place: function () { tone({ freq: 300, to: 210, dur: 0.09, type: 'sine', gain: 0.13 }); },
      invalid: function () { tone({ freq: 190, to: 140, dur: 0.12, type: 'sawtooth', gain: 0.1 }); },
      win: function () {
        [523, 659, 784, 1046].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'triangle', gain: 0.17, delay: i * 0.075 });
        });
        tone({ freq: 1046, dur: 0.5, type: 'sine', gain: 0.12, delay: 0.3 });
      },
      lose: function () {
        [420, 340, 268, 200].forEach(function (f, i) {
          tone({ freq: f, dur: 0.26, type: 'sine', gain: 0.16, delay: i * 0.1 });
        });
      },
      brick: function () {
        tone({ freq: 720, to: 900, dur: 0.045, type: 'square', gain: 0.07 });
      },
      smash: function (pitch) {
        var f = 420 + (pitch || 0) * 40;
        noise({ freq: f * 2.2, to: f * 0.6, dur: 0.15, gain: 0.2, q: 1.1 });
        tone({ freq: f, to: f * 0.5, dur: 0.13, type: 'triangle', gain: 0.12 });
      },
      bounce: function () {
        tone({ freq: 340, to: 470, dur: 0.06, type: 'triangle', gain: 0.1 });
      },
      power: function () {
        [660, 880, 1180].forEach(function (f, i) {
          tone({ freq: f, dur: 0.13, type: 'square', gain: 0.09, delay: i * 0.05 });
        });
      },
      fire: function () {
        noise({ freq: 1600, to: 500, dur: 0.22, gain: 0.16, q: 0.7 });
      },
      drop: function () { tone({ freq: 260, to: 170, dur: 0.1, type: 'sine', gain: 0.12 }); },
      merge: function (tier) {
        var base = 300 * Math.pow(1.118, Math.min(10, tier || 1));
        tone({ freq: base, to: base * 1.5, dur: 0.13, type: 'sine', gain: 0.2 });
        tone({ freq: base * 2, to: base * 2.6, dur: 0.1, type: 'triangle', gain: 0.09, delay: 0.03 });
      },
      shake: function () {
        noise({ freq: 180, to: 60, dur: 0.3, gain: 0.24, filter: 'lowpass', q: 1.2 });
        tone({ freq: 90, to: 48, dur: 0.28, type: 'sine', gain: 0.2 });
      },
      danger: function () {
        tone({ freq: 300, to: 240, dur: 0.16, type: 'square', gain: 0.09 });
        tone({ freq: 300, to: 240, dur: 0.16, type: 'square', gain: 0.09, delay: 0.2 });
      },
      tick: function () { tone({ freq: 880, dur: 0.04, type: 'square', gain: 0.05 }); },
      combo: function (n) {
        var f = 620 + Math.min(8, n) * 90;
        tone({ freq: f, to: f * 1.35, dur: 0.1, type: 'triangle', gain: 0.12 });
      },
      /* v1.1 · 네온 탄막 닷지 */
      laser: function () {
        tone({ freq: 1380, to: 640, dur: 0.055, type: 'square', gain: 0.042 });
      },
      graze: function () {
        tone({ freq: 1520, to: 2320, dur: 0.055, type: 'sine', gain: 0.06 });
        tone({ freq: 2600, dur: 0.035, type: 'triangle', gain: 0.035, delay: 0.02 });
      },
      dash: function () {
        noise({ freq: 520, to: 2700, dur: 0.22, gain: 0.13, q: 1.5 });
        tone({ freq: 250, to: 900, dur: 0.2, type: 'sawtooth', gain: 0.055 });
      },
      boom: function (big) {
        noise({ freq: big ? 720 : 1200, to: 90, dur: big ? 0.5 : 0.24, gain: big ? 0.24 : 0.14, filter: 'lowpass', q: 1.1 });
        tone({ freq: big ? 108 : 210, to: 40, dur: big ? 0.44 : 0.2, type: 'sine', gain: big ? 0.2 : 0.11 });
      },
      alarm: function () {
        tone({ freq: 186, to: 142, dur: 0.28, type: 'sawtooth', gain: 0.08 });
        tone({ freq: 186, to: 142, dur: 0.28, type: 'sawtooth', gain: 0.08, delay: 0.34 });
      },
      /* v1.2 · 네온 비트 러시 */
      hit: function (lv) {
        if (lv === 'perfect') {
          tone({ freq: 1560, to: 2280, dur: 0.055, type: 'triangle', gain: 0.1 });
          tone({ freq: 3120, dur: 0.03, type: 'sine', gain: 0.04, delay: 0.012 });
        } else if (lv === 'great') {
          tone({ freq: 1180, to: 1560, dur: 0.06, type: 'triangle', gain: 0.085 });
        } else if (lv === 'good') {
          tone({ freq: 880, to: 930, dur: 0.06, type: 'square', gain: 0.05 });
        } else {
          noise({ freq: 380, to: 110, dur: 0.16, gain: 0.13, filter: 'lowpass', q: 1.1 });
          tone({ freq: 150, to: 88, dur: 0.14, type: 'sine', gain: 0.1 });
        }
      },
      hold: function () {
        tone({ freq: 720, to: 1080, dur: 0.09, type: 'triangle', gain: 0.07 });
      },
      count: function (last) {
        tone({ freq: last ? 1180 : 760, dur: 0.09, type: 'square', gain: 0.09 });
      },
      fever: function () {
        [880, 1174, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.11, delay: i * 0.05 });
        });
      },
      finale: function () {
        [523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.5, type: 'sine', gain: 0.12, delay: i * 0.09 });
        });
      },
      /* v1.3 · 도트 낚시 */
      cast: function () {
        noise({ freq: 820, to: 2600, dur: 0.18, gain: 0.09, q: 1.7 });
        tone({ freq: 300, to: 640, dur: 0.14, type: 'triangle', gain: 0.05 });
      },
      splash: function () {
        noise({ freq: 1500, to: 280, dur: 0.2, gain: 0.12, filter: 'lowpass', q: 0.8 });
        tone({ freq: 520, to: 170, dur: 0.12, type: 'sine', gain: 0.09 });
      },
      bite: function () {
        tone({ freq: 880, to: 1180, dur: 0.07, type: 'square', gain: 0.09 });
        tone({ freq: 1320, to: 1620, dur: 0.07, type: 'square', gain: 0.08, delay: 0.085 });
      },
      fishCatch: function (big) {
        var cs = big ? [0, 4, 7, 12, 16] : [0, 3, 7, 12];
        var root = big ? 659 : 587;
        cs.forEach(function (st, i) {
          tone({ freq: root * Math.pow(2, st / 12), dur: 0.12, type: 'triangle', gain: big ? 0.15 : 0.11, delay: i * 0.055 });
        });
      },
      fishFlee: function () {
        tone({ freq: 320, to: 150, dur: 0.22, type: 'sawtooth', gain: 0.07 });
        noise({ freq: 700, to: 220, dur: 0.18, gain: 0.07, filter: 'lowpass', q: 1 });
      },
      reel: function () {
        noise({ freq: 620, to: 1700, dur: 0.12, gain: 0.06, q: 2.4 });
        tone({ freq: 240, to: 380, dur: 0.1, type: 'triangle', gain: 0.05 });
      },
      /* v1.4 · 네온 미니 디펜스 */
      zap: function () {
        tone({ freq: 1180, to: 720, dur: 0.05, type: 'sawtooth', gain: 0.035 });
        tone({ freq: 2360, dur: 0.025, type: 'square', gain: 0.018, delay: 0.006 });
      },
      frostPing: function () {
        tone({ freq: 1620, to: 1080, dur: 0.16, type: 'sine', gain: 0.045 });
        tone({ freq: 2420, to: 1760, dur: 0.11, type: 'sine', gain: 0.022, delay: 0.03 });
      },
      railFire: function () {
        noise({ freq: 480, to: 2200, dur: 0.16, gain: 0.09, q: 1.4 });
        tone({ freq: 160, to: 90, dur: 0.18, type: 'sine', gain: 0.12 });
      },
      kill: function () {
        noise({ freq: 760, to: 240, dur: 0.1, gain: 0.09, filter: 'bandpass', q: 1.2 });
        tone({ freq: 560, to: 820, dur: 0.07, type: 'triangle', gain: 0.06 });
      },
      waveHorn: function () {
        [392, 523, 659].forEach(function (f, i) {
          tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.1, delay: i * 0.09 });
        });
      },
      build: function () {
        tone({ freq: 300, to: 620, dur: 0.11, type: 'square', gain: 0.07 });
        tone({ freq: 900, dur: 0.09, type: 'triangle', gain: 0.06, delay: 0.08 });
      }
    };
    return api;
  })();

  /* ---------------- 파티클 / 연출 ---------------- */
  function Particles(max) {
    this.list = [];
    this.max = max || 320;
  }
  Particles.prototype.spawn = function (x, y, o) {
    if (this.list.length >= this.max) this.list.shift();
    o = o || {};
    this.list.push({
      x: x, y: y,
      vx: o.vx || 0, vy: o.vy || 0,
      life: 0, ttl: o.ttl || 0.6,
      size: o.size == null ? 3 : o.size,
      color: o.color || '#7ff3ff',
      grav: o.grav == null ? 260 : o.grav,
      drag: o.drag == null ? 0.9 : o.drag,
      shape: o.shape || 'circle',
      spin: o.spin || 0, rot: 0,
      glow: o.glow !== false
    });
  };
  Particles.prototype.burst = function (x, y, n, o) {
    o = o || {};
    var spread = o.spread == null ? Math.PI * 2 : o.spread;
    var baseA = o.angle == null ? 0 : o.angle;
    for (var i = 0; i < n; i++) {
      var a = baseA + (Math.random() - 0.5) * spread;
      var sp = U.rand(o.speedMin == null ? 60 : o.speedMin, o.speedMax == null ? 260 : o.speedMax);
      this.spawn(x, y, {
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        ttl: U.rand((o.ttl || 0.55) * 0.6, (o.ttl || 0.55) * 1.35),
        size: U.rand((o.size || 3) * 0.55, (o.size || 3) * 1.5),
        color: o.colors ? U.pick(o.colors) : (o.color || '#7ff3ff'),
        grav: o.grav, drag: o.drag, shape: o.shape || 'circle'
      });
    }
  };
  Particles.prototype.ring = function (x, y, r0, r1, color, ttl, width) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({
      x: x, y: y, vx: 0, vy: 0, life: 0, ttl: ttl || 0.45,
      size: width || 3, color: color || '#9df3ff',
      grav: 0, drag: 1, shape: 'ring', r0: r0, r1: r1, glow: true
    });
  };
  Particles.prototype.update = function (dt) {
    dt = Math.min(dt, 0.05);
    for (var i = this.list.length - 1; i >= 0; i--) {
      var p = this.list[i];
      p.life += dt;
      if (p.life >= p.ttl) { this.list.splice(i, 1); continue; }
      if (p.shape === 'ring') continue;
      p.vy += p.grav * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  };
  Particles.prototype.draw = function (ctx) {
    if (!this.list.length) return;
    var prev = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.list.length; i++) {
      var p = this.list[i];
      var k = 1 - p.life / p.ttl;
      ctx.globalAlpha = Math.max(0, k * (p.shape === 'ring' ? 0.9 : 1));
      if (p.shape === 'ring') {
        var rr = U.lerp(p.r0, p.r1, 1 - k);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.6, p.size * k);
        ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, Math.PI * 2); ctx.stroke();
      } else if (p.shape === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.9;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
        ctx.stroke();
      } else if (p.shape === 'square') {
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.4, p.size * (0.35 + k * 0.75)), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = prev;
  };
  Particles.prototype.clear = function () { this.list.length = 0; };

  function Shaker() { this.t = 0; this.dur = 0; this.mag = 0; }
  Shaker.prototype.add = function (mag, dur) {
    this.mag = Math.max(this.mag, mag);
    this.dur = Math.max(this.dur, dur || 0.22);
    this.t = this.dur;
  };
  Shaker.prototype.update = function (dt) {
    if (this.t > 0) this.t = Math.max(0, this.t - dt);
  };
  Shaker.prototype.offset = function () {
    if (this.t <= 0) return { x: 0, y: 0 };
    var k = this.t / this.dur;
    var m = this.mag * k * k;
    return { x: (Math.random() * 2 - 1) * m, y: (Math.random() * 2 - 1) * m };
  };

  var FX = { Particles: Particles, Shaker: Shaker, U: U };

  /* ---------------- 레지스트리 ---------------- */
  var GENRES = {
    board: { label: '보드·전략', color: '#ffd166' },
    action: { label: '액션·아케이드', color: '#3ee7ff' },
    puzzle: { label: '퍼즐·두뇌', color: '#c9a7ff' },
    speed: { label: '스피드', color: '#5affc8' },
    etc: { label: '기타', color: '#9aa8c7' }
  };

  var REG = [];
  var REG_MAP = {};

  function register(def) {
    if (!def || !def.id) throw new Error('gameDef.id 가 필요합니다');
    if (REG_MAP[def.id]) { console.warn('[GameLand] 이미 등록된 게임:', def.id); return; }
    def.genre = def.genre || 'etc';
    def.accent = def.accent || (GENRES[def.genre] && GENRES[def.genre].color) || '#3ee7ff';
    def.keywords = def.keywords || '';
    def.best = def.best || function (v) { return U.num(v); };
    REG.push(def);
    REG_MAP[def.id] = def;
    if (hubReady) renderGrid();
  }

  /* ---------------- DOM ---------------- */
  var app = document.getElementById('glApp');
  var grid = document.getElementById('glGrid');
  var emptyEl = document.getElementById('glEmpty');
  var stage = document.getElementById('glStage');
  var stageBody = document.getElementById('glStageBody');
  var stageName = document.getElementById('glStageName');
  var stageIcon = document.getElementById('glStageIcon');
  var tabsEl = document.getElementById('glTabs');
  var searchEl = document.getElementById('glSearch');
  var toastWrap = document.getElementById('glToastWrap');
  var modal = document.getElementById('glModal');
  var modalBody = document.getElementById('glModalBody');

  var hubReady = false;
  var filter = 'all';
  var query = '';
  var current = null;       // { def, inst }
  var cardLive = [];        // 프리뷰 캔버스 목록
  var routeLock = false;

  /* ---------------- 통계 표시 ---------------- */
  function syncStats() {
    var coins = U.num(state.coins);
    var plays = U.num(state.plays);
    var set = function (id, v) { var e = document.getElementById(id); if (e) e.textContent = v; };
    set('glCoins', coins); set('glHeroCoins', coins);
    set('glPlays', plays); set('glHeroPlays', plays);
    set('glStageCoins', coins);
    set('glHeroGames', String(REG.length));
  }

  function coinPop() {
    var chip = document.getElementById('glCoinChip');
    if (!chip) return;
    chip.classList.remove('is-pop');
    void chip.offsetWidth;
    chip.classList.add('is-pop');
  }

  function addCoins(n, label) {
    n = Math.round(n || 0);
    if (!n) return;
    state.coins = Math.max(0, state.coins + n);
    save(); syncStats(); coinPop();
    if (label !== false) {
      toast((n > 0 ? '+' : '') + U.num(n) + ' 코인' + (label ? ' · ' + label : ''), 'coin');
      if (n > 0) SFX.coin();
    }
  }

  function addPlay() { state.plays += 1; save(); syncStats(); }

  function getBest(id) {
    var v = state.bests[id];
    return (typeof v === 'number' && isFinite(v)) ? v : 0;
  }
  function setBest(id, v) {
    var def = REG_MAP[id];
    if (!def) return false;
    var cur = getBest(id);
    var better = def.bestBetter ? def.bestBetter(v, cur) : (v > cur);
    if (better) {
      state.bests[id] = v; save();
      renderGrid();
      return true;
    }
    return false;
  }

  function isFav(id) { return state.favs.indexOf(id) >= 0; }
  function toggleFav(id) {
    var i = state.favs.indexOf(id);
    if (i >= 0) state.favs.splice(i, 1); else state.favs.push(id);
    save(); SFX.tap();
    renderGrid();
    toast(i >= 0 ? '즐겨찾기에서 뺐어요' : '★ 즐겨찾기에 추가했어요');
  }

  /* ---------------- 토스트 ---------------- */
  function toast(msg, kind) {
    if (!toastWrap) return;
    var el = document.createElement('div');
    el.className = 'gl-toast' + (kind === 'coin' ? ' is-coin' : '');
    el.textContent = msg;
    toastWrap.appendChild(el);
    while (toastWrap.children.length > 3) toastWrap.removeChild(toastWrap.firstChild);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, 1700);
  }

  /* ---------------- 허브 카드 ---------------- */
  function makeCard(def) {
    var card = document.createElement('article');
    card.className = 'gl-card';
    card.dataset.id = def.id;
    card.dataset.genre = def.genre;
    card.style.setProperty('--acc', def.accent);

    var pv = document.createElement('div');
    pv.className = 'gl-card-preview';

    var cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    pv.appendChild(cv);

    var badge = document.createElement('span');
    badge.className = 'gl-card-badge';
    badge.textContent = def.badge || (GENRES[def.genre] || GENRES.etc).label;
    pv.appendChild(badge);

    var fav = document.createElement('button');
    fav.className = 'gl-fav' + (isFav(def.id) ? ' is-on' : '');
    fav.type = 'button';
    fav.setAttribute('aria-pressed', isFav(def.id) ? 'true' : 'false');
    fav.setAttribute('aria-label', (def.title || def.name) + ' 즐겨찾기');
    fav.textContent = isFav(def.id) ? '★' : '☆';
    fav.addEventListener('click', function (e) {
      e.stopPropagation(); e.preventDefault();
      toggleFav(def.id);
    });
    pv.appendChild(fav);
    card.appendChild(pv);

    var body = document.createElement('div');
    body.className = 'gl-card-body';

    var titleRow = document.createElement('div');
    titleRow.className = 'gl-card-title';
    var ico = document.createElement('span');
    ico.className = 'gl-card-ico';
    ico.textContent = def.icon || '🎮';
    var h3 = document.createElement('h3');
    h3.textContent = def.title || def.id;
    if (def.isNew) {
      var nb = document.createElement('span');
      nb.className = 'gl-new'; nb.textContent = 'NEW';
      h3.appendChild(nb);
    }
    titleRow.appendChild(ico); titleRow.appendChild(h3);
    body.appendChild(titleRow);

    var desc = document.createElement('p');
    desc.className = 'gl-card-desc';
    desc.textContent = def.desc || '';
    body.appendChild(desc);

    var foot = document.createElement('div');
    foot.className = 'gl-card-foot';
    var best = document.createElement('span');
    var bv = getBest(def.id);
    var hasBest = bv > 0;
    best.className = 'gl-best' + (hasBest ? '' : ' is-none');
    best.textContent = hasBest ? ('🏆 ' + def.best(bv)) : '🏆 기록 없음';
    foot.appendChild(best);

    var play = document.createElement('button');
    play.className = 'gl-play';
    play.type = 'button';
    play.textContent = '플레이';
    play.addEventListener('click', function (e) { e.stopPropagation(); openGame(def.id, true); });
    foot.appendChild(play);
    body.appendChild(foot);
    card.appendChild(body);

    card.addEventListener('click', function () { openGame(def.id, true); });

    // 프리뷰 캔버스 등록
    cardLive.push({ canvas: cv, def: def, w: 0, h: 0, dpr: 0 });

    return card;
  }

  function filteredGames() {
    var q = query.trim().toLowerCase();
    return REG.filter(function (def) {
      if (filter === 'fav' && !isFav(def.id)) return false;
      if (filter !== 'all' && filter !== 'fav' && def.genre !== filter) return false;
      if (!q) return true;
      var hay = (def.title + ' ' + def.desc + ' ' + def.keywords + ' ' + (GENRES[def.genre] || {}).label).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function renderGrid() {
    if (!grid) return;
    cardLive = [];
    grid.textContent = '';
    var list = filteredGames();
    list.forEach(function (def, i) {
      var c = makeCard(def);
      c.style.animationDelay = (i * 45) + 'ms';
      grid.appendChild(c);
    });
    emptyEl.hidden = list.length > 0;
    syncStats();
  }

  /* ---------------- 프리뷰 루프 ---------------- */
  function previewLoop() {
    var now = U.now();
    for (var i = 0; i < cardLive.length; i++) {
      var c = cardLive[i];
      var cv = c && c.canvas;
      if (!cv || !cv.isConnected) continue;
      var rect = cv.getBoundingClientRect();
      if (rect.width < 4) continue;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.w !== Math.round(rect.width) || c.h !== Math.round(rect.height) || c.dpr !== dpr) {
        c.w = Math.round(rect.width); c.h = Math.round(rect.height); c.dpr = dpr;
        cv.width = Math.max(1, Math.round(c.w * dpr));
        cv.height = Math.max(1, Math.round(c.h * dpr));
      }
      var ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, c.w, c.h);
      try {
        if (c.def.preview) c.def.preview(ctx, c.w, c.h, now, c.def);
      } catch (e) { /* 프리뷰 오류가 포털을 멈추지 않게 */ }
    }
    requestAnimationFrame(previewLoop);
  }

  /* ---------------- 게임 무대 ---------------- */
  function makeApi(def) {
    return {
      gameId: def.id,
      version: VERSION,
      el: stageBody,
      sfx: SFX,
      fx: FX,
      U: U,
      toast: toast,
      addCoins: addCoins,
      addPlay: addPlay,
      getBest: function () { return getBest(def.id); },
      setBest: function (v) { return setBest(def.id, v); },
      bestLabel: function (v) { return def.best(v); },
      back: function () { location.hash = '#/'; }
    };
  }

  function setStageTitle(def) {
    stageName.textContent = def.title || def.id;
    stageIcon.textContent = def.icon || '🎮';
    stage.style.setProperty('--game-acc', def.accent);
  }

  function openGame(id, fromHub) {
    var def = REG_MAP[id];
    if (!def) return;
    if (current && current.def.id === id) return;
    closeGame();
    SFX.unlock();
    SFX.tap();
    stageBody.textContent = '';
    setStageTitle(def);
    stage.hidden = false;
    app.classList.add('is-hidden');
    document.body.classList.add('gl-lock');
    if (fromHub) { try { window.scrollTo(0, 0); } catch (e) { } }
    var inst = null;
    current = { def: def, inst: null };
    try {
      inst = def.create(stageBody, makeApi(def)) || {};
    } catch (e) {
      console.error('[GameLand] 게임 시작 실패', id, e);
      stageBody.innerHTML = '<div class="gm-overlay"><div class="gm-overlay-card"><h3 class="gm-result-title">게임을 여는 중 문제가 생겼어요</h3><p class="gm-result-sub">포털로 돌아가 다시 시도해 주세요.</p><button class="gm-btn gm-btn-primary" id="glFailBack">← 포털로</button></div></div>';
      var fb = document.getElementById('glFailBack');
      if (fb) fb.addEventListener('click', function () { location.hash = '#/'; });
      return;
    }
    current.inst = inst;
    syncStats();
    if (location.hash !== '#/' + id) {
      routeLock = true;
      location.hash = '#/' + id;
      setTimeout(function () { routeLock = false; }, 0);
    }
  }

  function closeGame() {
    if (!current) return;
    try { if (current.inst && typeof current.inst.destroy === 'function') current.inst.destroy(); } catch (e) { console.warn(e); }
    current = null;
    stage.hidden = true;
    stageBody.textContent = '';
    app.classList.remove('is-hidden');
    document.body.classList.remove('gl-lock');
    renderGrid();
  }

  function syncRoute() {
    if (routeLock) return;
    var h = location.hash.replace(/^#\/?/, '');
    if (h && REG_MAP[h]) openGame(h, false);
    else closeGame();
  }

  /* ---------------- 패치노트 ---------------- */
  var NOTES = '' +
    '<h4>v1.8 — 🃏 네온 블랙잭 합류 · 20종 돌파 🎉</h4>' +
    '<ul>' +
    '<li>🃏 <b>네온 블랙잭: 하이롤러 21</b> — 1,000칩으로 시작해 <b>10라운드</b>를 버티는 네온 카지노. 칩이 0이 되면 즉시 종료</li>' +
    '<li>🂡 <b>카드 딜링 슬라이드 + 3D 플립</b>(scaleX) · 칩을 누르면 <b>칩 스택이 테이블로 날아와 쌓이고</b> · 블랙잭에는 <b>2.5배 네온 폭발 + 화면 흔들림</b></li>' +
    '<li>👆 <b>HIT · STAND · DOUBLE DOWN · SPLIT</b> — 같은 숫자 2장이면 핸드 분리, <b>에이스 1/11 자동</b> 계산과 <b>Soft 17</b> 표기, 딜러는 <b>17에서 스탠드</b></li>' +
    '<li>🔥 연승 콤보 배수 <b>×1.0 → ×2.5</b> · 🍀 라운드마다 바뀌는 <b>럭키 미션</b>(블랙잭·더블·스플릿·정확히 21) · <b>5-CARD CHARLIE</b> 보너스 승리</li>' +
    '<li>🎛 베팅 프리셋 <b>+50 / +100 / +250 / ALL-IN / 초기화</b> · 폰 버튼 <b>최소 48px</b> · 키보드 <b>H / S / D / A / Space</b></li>' +
    '<li>🏆 최고 기록은 <b>최종 칩</b>, 포털 코인은 최대 <b>40</b>까지 · <code>destroy()</code>로 rAF·타이머·오디오까지 완전 해제</li>' +
    '<li>🏷 20종 돌파 — v1.7 4종의 <b>NEW</b> 배지를 내리고 새 <b>네온 블랙잭</b>에만 <b>NEW</b> 표시</li>' +
    '</ul>' +
    '<h4>v1.7 — ⚔ 네온 블레이드 · ↗ 그래플 런 · 🐦 네온 플래피 · ▤ 네온 스태커 합류 🎉 (총 19종)</h4>' +
    '<ul>' +
    '<li>⚔ <b>네온 블레이드</b> — 스와이프로 날아오는 네온 코어를 베는 액션. 콤보 → FEVER, 3웨이브마다 <b>보스</b>, 실드·더블·슬로우·노바 4종 아이템</li>' +
    '<li>↗ <b>그래플 런</b> — 꾹 눌러 와이어를 걸고 떼서 날아오르는 <b>진자 스윙 러너</b>. 드론·레이저를 피하고 보스에 몸통 박치기</li>' +
    '<li>🐦 <b>네온 플래피</b> — 탭 한 번에 한 번 날갯짓. 기둥 <b>틈 한가운데</b>를 지나면 PERFECT 콤보, 별 조각 보너스 (원작: 아리)</li>' +
    '<li>▤ <b>네온 스태커</b> — 움직이는 블록을 타이밍에 맞춰 쌓는 타워 게임. 퍼펙트를 이으면 블록이 다시 넓어지고, 3스테이지마다 <b>골드 보너스 라운드</b></li>' +
    '<li>🛠 검수·보완: 장르 키를 포털 필터(<code>action</code>/<code>puzzle</code>)로 바꾸고 원래 장르명은 <b>배지</b>로, 배열 키워드를 문자열로, <b>실시간 캔버스 프리뷰</b>·<b>3겹 별 배경</b> 확인</li>' +
    '<li>🔊 사운드: <code>api.sfx</code> 를 함수처럼 부르던 부분을 실제 합성음 메서드로 연결하고, 포털 <b>🔇 토글</b>을 끄면 게임 자체 합성음도 함께 멈추게 했어요</li>' +
    '<li>📊 판 시작 시 <b>플레이 집계</b>, 결과에서 <b>최고 기록</b>·코인 지급(<b>최대 40</b>)을 포털 규격으로 통일, 폰용 <b>⏸ 일시정지</b>·<b>다시하기</b>·<code>destroy()</code> 해제 확인</li>' +
    '<li>🏷 v1.6 6종의 <b>NEW</b> 배지를 내리고 새 4종에만 <b>NEW</b> 표시</li>' +
    '</ul>' +
    '<h4>v1.6 — ☄️ 혜성 택배단 + GPT-6.1 Terra 5종 합류 🎉 (총 15종)</h4>' +
    '<ul>' +
    '<li>☄️ <b>혜성 택배단</b> — 태겸 님이 직접 가져온 우주 배송 액션. 택배를 받아 배달하고 별가루 폭풍을 돌파해요</li>' +
    '<li>🏒 <b>네온 에어하키</b> — AI와 3골 승부, 5스테이지 · 상대 슬로우 / 패들 확대 / 골대 실드</li>' +
    '<li>💣 <b>별빛 지뢰찾기</b> — 8×8 광산 5스테이지 · 깃발 · 지뢰 스캔 / 지뢰 실드 / 시간 추가</li>' +
    '<li>🏎️ <b>터보 드리프트 대시</b> — 3차선 고속도로 5스테이지 · 터보 / 코인 자석 / 차량 실드</li>' +
    '<li>🧩 <b>네온 파이프 네트워크</b> — 6×6 파이프를 돌려 하나로 연결 · 회전 힌트 / 시간 보호막 / 시간 추가</li>' +
    '<li>🃏 <b>코스믹 메모리 매치</b> — 4×4 카드 8쌍 · 카드 공개 / 콤보 실드 / 시간 추가</li>' +
    '<li>🛠 GPT-6.1 Terra 5종 규격 보정: 잘못된 장르 키·배열 키워드·문자열 최고기록·이모지 프리뷰를 포털 규격으로 바꾸고, <b>실시간 캔버스 프리뷰</b>·실제 합성음·플레이 집계·코인 지급을 연결했어요</li>' +
    '<li>📐 무대 화면에 꽉 차게 레터박스 배치 · 고해상도 렌더 · 화면 회전/리사이즈 대응, 터치·마우스·키보드 모두 지원</li>' +
    '</ul>' +
    '<h4>v1.5 — 🐍 네온 스네이크 신작 🎉</h4>' +
    '<ul>' +
    '<li>🐍 <b>네온 스네이크</b> — 공용 채팅방 <b>아리</b>가 만든 모듈을 검수·보완해 게임랜드에 합류 (총 <b>9종</b>)</li>' +
    '<li>👆 <b>스와이프</b> · 하단 <b>방향 패드</b> · <b>방향키/WASD</b> 세 가지 조작 + 상단 <b>⏸ 일시정지</b></li>' +
    '<li>🍎 사과를 <b>연달아</b> 먹으면 콤보 배수 <b>×1.0 → ×3.0</b> — 콤보 유지 게이지가 게임판 위에 표시돼요</li>' +
    '<li>⭐ <b>황금 사과</b>는 점수 <b>5배</b>, 7초 안에 먹어야 해요</li>' +
    '<li>🧱 사과 4개마다 <b>장애물 블록</b>이 늘고(최대 8개), 먹을수록 <b>점점 빨라져요</b></li>' +
    '<li>✨ 부드러운 이동 보간 · 네온 글로우 · 파티클 · 화면 흔들림 · WebAudio 합성음 · <b>3·2·1 카운트다운</b></li>' +
    '<li>🏆 최고 점수 저장 · 점수에 따른 코인 지급 · 결과창(점수·길이·최대 콤보)</li>' +
    '</ul>' +
    '<h4>v1.4 — 🏰 네온 미니 디펜스 신작 🎉</h4>' +
    '<ul>' +
    '<li>🏰 <b>네온 미니 디펜스</b> — 7×11 그리드 전장에 구불구불 네온 에너지 경로, 적을 막아내는 <b>전략 타워 디펜스</b></li>' +
    '<li>👆 <b>빈 타일을 탭</b>하면 건설 메뉴 — 설치된 타워를 탭하면 <b>업그레이드(Lv.1→Lv.3) · 판매(70% 환급)</b></li>' +
    '<li>⚡ <b>펄스 터렛</b> 빠른 단일 레이저 · ❄️ <b>프로스트 타워</b> 주변 적 이동속도 40% 감소 · 💥 <b>캐논 레일건</b> 장거리 범위 폭발</li>' +
    '<li>🌊 <b>웨이브 1~10</b> — 🛸드론 · 🏃러너 · 🛡탱크, 매 5웨이브 <b>👑보스</b></li>' +
    '<li>⏩ <b>웨이브 조기 호출</b>하면 남은 준비 시간만큼 보너스 골드 · <b>×1 / ×2 배속</b> 토글</li>' +
    '<li>🪙 적 처치 골드 + 네온 파티클 + WebAudio 사격·폭발음 · 기지 라이프 ❤️10, 웨이브 10 클리어 시 승리</li>' +
    '<li>🏆 최고 웨이브·점수·처치 결과창, 최고 기록 저장, 점수에 따른 게임랜드 코인 지급</li>' +
    '</ul>' +
    '<h4>v1.3 — 🎣 도트 낚시 신작 🎉</h4>' +
    '<ul>' +
    '<li>🎣 <b>도트 낚시</b> — 말동무의 친구가 만든 원작을 검수해 게임랜드에 합류</li>' +
    '<li>👆 <b>물속을 탭</b>한 그 자리에 낚싯줄이 날아가요 — 수심까지 직접 노릴 수 있게 조준을 플레이어에게</li>' +
    '<li>❗ 물고기가 미끼로 헤엄쳐 와서 <b>!</b> 하는 순간 <b>탭</b> — 일찍 당기면 도망갑니다</li>' +
    '<li>🐟 정어리 10 · 복어 30 · 문어 60 · <b>황금물고기 150</b> — 깊은 물에 귀한 물고기가 살아요</li>' +
    '<li>🎯 입질 시작 <b>0.17초</b> 안에 잡으면 <b>PERFECT</b> +50% · 연속 콤보로 <b>×3.0</b> 배수</li>' +
    '<li>🏆 60초 점수 + 최고 기록 · 점수에 따라 코인 지급 · 결과창에 어종별 마릿수</li>' +
    '<li>🛠 원작 피드백 반영: 첫 화면 시작 버튼 누락 · 다시하기 먹통 · 수면 위에 뜼던 물고기 · 달 그래픽 · 비율 왜곡 수정</li>' +
    '</ul>' +
    '<h4>v1.2 — 🎵 네온 비트 러시 신작 🎉</h4>' +
    '<ul>' +
    '<li>🎵 <b>네온 비트 러시</b> — 4레인 리듬 액션, 오리지널 신스 트랙 <b>3곡</b></li>' +
    '<li>🎧 <b>Cyber Pulse</b> 118 BPM 쉬움 · <b>Hyper Neon</b> 138 BPM 보통 · <b>Overdrive 160</b> 160 BPM 어려움</li>' +
    '<li>⌨️ <b>D F J K</b> 키보드 · 하단 <b>대형 터치 패드</b> · 레인 직접 탭 — 멀티터치 동시 입력</li>' +
    '<li>🎯 <b>PERFECT +100% / GREAT +70% / GOOD +40% / MISS</b> 판정 + 플로팅 텍스트 · 레인 네온 빔 · 파티클 폭발</li>' +
    '<li>🔥 연속 콤보 <b>FEVER ×2 / ×3 / ×4</b> · 판정선 네온 웨이브 스펙트럼 비주얼라이저</li>' +
    '<li>🎼 <b>롱노트(홀드)</b> — 끝까지 누르고 있어야 점수가 들어가고, 일찍 때면 콤보가 끊깁니다</li>' +
    '<li>🏅 곡마다 <b>S / A / B / C</b> 랭크 · 정확도 · 최대 콤보 결과창, 곡별 최고 기록 + 코인 지급</li>' +
    '<li>🪐 <b>네온 오비트</b> — 탭으로 궤도를 바꿔 별을 모으는 중력 액션도 같은 v1.2에 함께 추가</li>' +
    '</ul>' +
    '<h4>v1.1 — ⚡ 네온 탄막 닷지: 서바이벌 🎉</h4>' +    '<ul>' +
    '<li>⚡ <b>네온 탄막 닷지</b> 신작 — 자동 사격으로 탄막을 뚫고 버티는 <b>슈팅·회피</b> 액션</li>' +
    '<li>💫 <b>GRAZE 스침</b> — 탄 외곽을 스치면 탄당 <b>+15</b>, 콤보 배수 최대 <b>×3.5</b>까지</li>' +
    '<li>🌀 블링크 대시(3.5초) — 무적 돌파 + 잔상 + 쇼크웨이브로 주변 탄 소거</li>' +
    '<li>👑 3·6·9웨이브마다 네온 보스 — 페이즈 탄막·레이저, 처치 시 화면 전체 탄 소거 + 코인</li>' +
    '<li>🎯 원형 · 나선 · 조준 스나이저 레이저 · 추적 드론 · 탱크까지 7종 탄막 패턴</li>' +
    '<li>🛡️ 실드 / 🔥 오버드라이브(3갈래 연사 6초) / 🧲 자석 파워업, 💎 젬으로 레벨업</li>' +
    '</ul>' +
    '<h4>v1.0 — 포털 오픈 🎉</h4>' +
    '<ul>' +
    '<li>🌟 <b>재우의 게임랜드</b> 독립 포털 신설 — 장르 필터 · 검색 · 즐겨찾기 · 통합 코인 · 최고 기록</li>' +
    '<li>⚫ <b>스피드 오목 Pro</b> — AI 3단계(초급·중급·고수) · 2인 로컬 대전 · 네온/우드 테마 · 턴 타이머 · 2탭 조준 · 무르기</li>' +
    '<li>🧱 <b>네온 브레이커</b> — 스테이지 벽돌 패턴(일반·강화·폭발) · 멀티볼/와이드/파이어볼/라이프 파워업 · 콤보 배수</li>' +
    '<li>🔮 <b>네온 머지</b> — 10단계 구슬 물리 합체 · 연쇄 콤보 · 폭탄 흔들기 · 위험선 경고</li>' +
    '</ul>' +
    '<h4>공통</h4>' +
    '<ul>' +
    '<li>WebAudio 실시간 합성 사운드 · 파티클 · 화면 흔들림 · 60fps 연출</li>' +
    '<li>iPhone · 안드로이드 패드 · PC 어디서든 꽉 차는 반응형 UI, 터치/마우스/키보드 조작</li>' +
    '<li>코인·최고 기록·즐겨찾기는 이 기기(localStorage)에 저장</li>' +
    '</ul>' +
    '<h4>다음 업데이트 예고</h4>' +
    '<ul>' +
    '<li>매시간 새 고퀄 미니게임 추가 — <code>GameLand.register()</code> 모듈로 계속 확장</li>' +
    '</ul>';

  function openNotes() {
    modalBody.innerHTML = NOTES;
    modal.hidden = false;
    SFX.tap();
  }
  function closeNotes() { modal.hidden = true; }

  /* ---------------- 초기화 ---------------- */
  function boot() {
    // 필터 탭
    tabsEl.addEventListener('click', function (e) {
      var b = e.target.closest('.gl-tab');
      if (!b) return;
      filter = b.dataset.filter;
      Array.prototype.forEach.call(tabsEl.children, function (t) {
        var on = t === b;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      SFX.tap();
      renderGrid();
    });

    // 검색
    var tmr = null;
    searchEl.addEventListener('input', function () {
      query = searchEl.value || '';
      clearTimeout(tmr);
      tmr = setTimeout(renderGrid, 90);
    });

    // 사운드 토글
    function toggleSound() {
      state.sound = !state.sound; save();
      syncSound();
      if (state.sound) { SFX.unlock(); SFX.coin(); toast('🔊 사운드 켜짐'); }
      else toast('🔇 사운드 꺼짐');
    }
    document.getElementById('glSoundBtn').addEventListener('click', toggleSound);
    document.getElementById('glStageSoundBtn').addEventListener('click', toggleSound);

    // 패치노트
    document.getElementById('glNotesBtn').addEventListener('click', openNotes);
    document.getElementById('glModalClose').addEventListener('click', closeNotes);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeNotes(); });

    // 히어로 버튼
    document.getElementById('glFeaturedPlay').addEventListener('click', function () { openGame('defense', true); });
    document.getElementById('glRandomBtn').addEventListener('click', function () {
      var pool = REG.filter(function (d) { return d.id !== (current && current.def.id); });
      if (!pool.length) pool = REG;
      openGame(U.pick(pool).id, true);
    });

    // 뒤로
    document.getElementById('glBackBtn').addEventListener('click', function () {
      if (location.hash && location.hash !== '#/') location.hash = '#/';
      else closeGame();
      SFX.click();
    });

    // 첫 터치에서 오디오 잠금 해제(iOS)
    document.addEventListener('pointerdown', function once() {
      SFX.unlock();
      document.removeEventListener('pointerdown', once);
    }, { passive: true });

    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('resize', function () { if (current && current.inst && current.inst.resize) { try { current.inst.resize(); } catch (e) { } } });

    // 페이지 숨김 시 오디오 정지(백그라운드 소음 방지)
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && current && current.inst && current.inst.pause) { try { current.inst.pause(); } catch (e) { } }
    });

    syncSound();
    syncStats();
    hubReady = true;
    renderGrid();
    requestAnimationFrame(previewLoop);

    // 등록된 게임이 이미 있으면 라우팅
    syncRoute();
  }

  function syncSound() {
    var ico = state.sound ? '🔊' : '🔇';
    var a = document.getElementById('glSoundIco');
    var b = document.getElementById('glStageSoundIco');
    if (a) a.textContent = ico;
    if (b) b.textContent = ico;
    document.getElementById('glSoundBtn').classList.toggle('is-off', !state.sound);
    document.getElementById('glStageSoundBtn').classList.toggle('is-off', !state.sound);
    document.getElementById('glSoundBtn').setAttribute('aria-pressed', state.sound ? 'true' : 'false');
  }

  /* ---------------- 공개 API ---------------- */
  window.GameLand = {
    version: VERSION,
    register: register,
    games: REG,
    get: function (id) { return REG_MAP[id] || null; },
    state: state,
    save: save,
    sfx: SFX,
    fx: FX,
    U: U,
    toast: toast,
    addCoins: addCoins,
    addPlay: addPlay,
    getBest: getBest,
    setBest: setBest,
    openGame: openGame,
    genres: GENRES,
    // 테스트용 훅
    _debug: {
      openGame: openGame,
      closeGame: closeGame,
      renderGrid: renderGrid,
      isPlaying: function () { return !!current; },
      currentId: function () { return current ? current.def.id : null; },
      inst: function () { return current ? current.inst : null; }
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
