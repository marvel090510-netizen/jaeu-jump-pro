/* ============================================================
   🌟 재우의 게임랜드 (Jaeu GameLand) v2.0 — 포털 엔진
   ------------------------------------------------------------
   • GameLand.register(gameDef) 로 게임을 계속 추가할 수 있는 모듈 구조
   • 저장(localStorage) · WebAudio · 파티클/화면흔들림 · 토스트 · 라우팅
   ============================================================ */
(function () {
  'use strict';

  var LS_KEY = 'jaeu.gameland.v1';
  var VERSION = '6.3';

  /* ---------------- 저장 ---------------- */
  var DEFAULT_STATE = {
    coins: 0, plays: 0, bests: {}, favs: [], sound: true, firstSeen: 0,
    earned: 0, played: [], records: 0,          // v1.9 누적 획득 · 플레이한 게임 · 기록 갱신
    themes: ['cyber'], theme: 'cyber',           // v1.9 보유/장착 테마
    achSeen: [], achClaimed: [],                 // v1.9 업적 달성 알림 · 보상 수령
    daily: { date: '', plays: {}, coins: 0, records: 0, claimed: [] },  // v1.9 일일 미션
    multiMode: 'simul'                           // v5.0 동시 대전 / 릴레이 기억
  };

  function strArr(v) {
    return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string' && x; }) : [];
  }

  function normalizeDaily(d) {
    var out = { date: '', plays: {}, coins: 0, records: 0, claimed: [] };
    if (!d || typeof d !== 'object') return out;
    out.date = typeof d.date === 'string' ? d.date : '';
    if (d.plays && typeof d.plays === 'object') {
      Object.keys(d.plays).forEach(function (k) {
        var n = Number(d.plays[k]);
        if (n > 0) out.plays[k] = n;
      });
    }
    out.coins = Math.max(0, Number(d.coins) || 0);
    out.records = Math.max(0, Number(d.records) || 0);
    out.claimed = strArr(d.claimed);
    return out;
  }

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
      firstSeen: Number(s.firstSeen) || Date.now(),
      earned: Math.max(0, Number(s.earned) || Number(s.coins) || 0),
      played: strArr(s.played),
      records: Math.max(0, Number(s.records) || 0),
      themes: strArr(s.themes),
      theme: typeof s.theme === 'string' ? s.theme : 'cyber',
      achSeen: strArr(s.achSeen),
      achClaimed: strArr(s.achClaimed),
      daily: normalizeDaily(s.daily),
      multiMode: s.multiMode === 'relay' ? 'relay' : 'simul'
    };
    if (!out.themes.length) out.themes = ['cyber'];
    if (out.themes.indexOf('cyber') < 0) out.themes.unshift('cyber');
    if (out.themes.indexOf(out.theme) < 0) out.theme = 'cyber';
    // v1.8 → v1.9 이전: 최고 기록이 있는 게임은 이미 플레이한 것으로 본다
    if (!out.played.length && out.bests) {
      Object.keys(out.bests).forEach(function (k) {
        if (out.played.indexOf(k) < 0) out.played.push(k);
      });
    }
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
      },
      /* v3.9 · 외부 제작 모듈이 쓰는 이름 호환 별칭 (score·over) */
      score: function () { api.coin(); },
      over: function () { api.lose(); }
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
    '방치/타이쿤': { label: '방치·타이쿤', color: '#3ee7ff' },
    '스포츠': { label: '스포츠', color: '#5affc8' },
    '2인 파티': { label: '2인 파티', color: '#ff56d1' },
    etc: { label: '기타', color: '#9aa8c7' }
  };

  var REG = [];
  var REG_MAP = {};

  /* ============================================================
     v5.0 · 👥 로컬 멀티 (1~4인) 정의 — 100종 전부 두 모드
     ------------------------------------------------------------
     · 1:1 맞대결이 본질인 9종만 최대 2인, 나머지 89종은 최대 4인
     · 모든 게임이 [⚡ 동시 대전] 과 [🔄 릴레이] 둘 다 지원
       - same-screen : bumper-party / tank-battle / reaction = 네이티브 한 화면 아레나
       - versus      : omok · othello · chess · badminton = 2인 네이티브 맞대결(duo)
       - split       : 나머지 전 게임 = embed.html 격리 슬롯 2~4분할 동시 플레이
       - relay       : 차례를 넘기는 릴레이(전 게임)
     ============================================================ */
  var MULTI_COLORS = ['#3ee7ff', '#ff56d1', '#5affc8', '#ffd166'];
  var MULTI_TAG = ['P1', 'P2', 'P3', 'P4'];
  var MULTI_TWO_IDS = {
    'air-hockey': 1, 'boxing': 1, 'neon-fencing': 1, 'table-tennis': 1, 'tennis': 1,
    'badminton': 1, 'omok': 1, 'othello': 1, 'chess': 1
  };
  var MULTI_SAME_IDS = { 'bumper-party': 1, 'tank-battle': 1, 'reaction': 1 };
  /* v5.0 — 게임 자체에 2인 로컬 맞대결(duo) 모드가 있는 종목 */
  var MULTI_DUO_IDS = { 'omok': 1, 'othello': 1, 'chess': 1, 'badminton': 1 };
  var MULTI_META = (function () {
    var m = {};
    Object.keys(MULTI_TWO_IDS).forEach(function (id) { m[id] = { max: 2, kind: 'versus' }; });
    Object.keys(MULTI_SAME_IDS).forEach(function (id) { m[id] = { max: 4, kind: 'same-screen' }; });
    return m;
  })();
  var MULTI_DEFAULT_META = { max: 4, kind: 'split' };

  function multiMeta(id) { return MULTI_META[id] || MULTI_DEFAULT_META; }
  function multiBadgeText(id) { return '👥 1~' + multiMeta(id).max + '인'; }
  function multiBadgeTitle(id) { return multiBadgeText(id) + ' · ⚡ 동시 대전 + 🔄 릴레이'; }
  function multiIsMultiOnly(def) {
    // v5.0 — 100종 전부 동시 대전·릴레이를 지원하므로 멀티 탭은 전체 게임
    return true;
  }

  /* v3.9 — 외부 제작 모듈 자동 정규화
     · 다른 AI가 만든 모듈은 name/accents/genre 표기가 제각각이라 그대로 두면
       카드 제목이 비거나 장르 탭에서 사라진다. 등록 시점에 한 번 맞춰 준다. */
  var GENRE_ALIAS = {
    'sports': '스포츠', 'sport': '스포츠', '스포츠': '스포츠',
    'action': 'action', 'arcade': 'action', '액션': 'action',
    'shooter': 'action', '슈팅': 'action', '액션·아케이드': 'action',
    '아케이드': 'action', '아케이드 · 원버튼': 'action', '아케이드·원버튼': 'action',
    '아케이드 · 정밀 타이밍': 'action', '아케이드·정밀 타이밍': 'action', '정밀 타이밍': 'action',
    '액션 · 잔상 회피': 'action', '액션·잔상 회피': 'action', '잔상 회피': 'action',
    'puzzle': 'puzzle', '퍼즐': 'puzzle', '수집·전략': 'puzzle', '전략': 'puzzle',
    '퍼즐 · 두뇌': 'puzzle', '노노그램 · 논리 퍼즐': 'puzzle', '노노그램': 'puzzle', '논리 퍼즐': 'puzzle',
    '기억·관찰': 'puzzle', '기억 · 관찰': 'puzzle', '기억': 'puzzle', '관찰': 'puzzle',
    'board': 'board', '보드': 'board', '보드·전략': 'board',
    'speed': 'speed', '스피드': 'speed',
    '스피드·아케이드': 'speed', '스피드 · 아케이드': 'speed', '스피드·아케이드(서빙)': 'speed',
    '물리 아케이드': 'action', '액션 아케이드': 'action', '아케이드 · 피지컬': 'action', '아케이드·피지컬': 'action',
    '별자리 퍼즐': 'puzzle', '우주 퍼즐': 'puzzle', '스피드 쿠킹': 'action', '요리': 'action',
    '액션·아케이드(벽돌)': 'action', '아케이드 · 벽돌': 'action',
    '방치/타이쿤': '방치/타이쿤', '방치': '방치/타이쿤', 'idle': '방치/타이쿤',
    '2인 파티': '2인 파티', 'party': '2인 파티', '파티': '2인 파티'
  };

  function normGenre(g) {
    var k = String(g || '').trim();
    if (!k) return 'etc';
    if (GENRES[k]) return k;
    var hit = GENRE_ALIAS[k] || GENRE_ALIAS[k.toLowerCase()];
    return hit && GENRES[hit] ? hit : 'etc';
  }

  function register(def) {
    if (!def || !def.id) throw new Error('gameDef.id 가 필요합니다');
    if (REG_MAP[def.id]) { console.warn('[GameLand] 이미 등록된 게임:', def.id); return; }
    def.title = def.title || def.name || def.id;
    def.genre = normGenre(def.genre);
    if (!def.accent && def.accents) def.accent = Array.isArray(def.accents) ? def.accents[0] : def.accents;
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
    if (n > 0) state.earned = (state.earned || 0) + n;
    save(); syncStats(); coinPop();
    if (n > 0) metaOnCoins(n);
    if (label !== false) {
      toast((n > 0 ? '+' : '') + U.num(n) + ' 코인' + (label ? ' · ' + label : ''), 'coin');
      if (n > 0) SFX.coin();
    }
  }

  function addPlay(id) {
    state.plays += 1;
    if (typeof id === 'string' && id && state.played.indexOf(id) < 0) state.played.push(id);
    save(); syncStats();
    metaOnPlay(id);
  }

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
      state.bests[id] = v;
      state.records = (state.records || 0) + 1;
      var d = ensureDaily();
      d.records = (d.records || 0) + 1;
      save();
      renderGrid();
      afterProgress();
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
    afterProgress();
  }

  /* ---------------- 토스트 ---------------- */
  var toastTop = null;
  function toast(msg, kind) {
    if (!toastWrap) return;
    var wrap = toastWrap;
    if (kind === 'ach') {
      if (!toastTop) {
        toastTop = document.createElement('div');
        toastTop.className = 'gl-toast-wrap is-top';
        toastTop.setAttribute('aria-live', 'polite');
        document.body.appendChild(toastTop);
      }
      wrap = toastTop;
    }
    var el = document.createElement('div');
    el.className = 'gl-toast' + (kind === 'coin' ? ' is-coin' : '') + (kind === 'ach' ? ' is-ach' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.removeChild(wrap.firstChild);
    setTimeout(function () {
      el.classList.add('is-out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, 1700);
  }

  /* ============================================================
     v1.9 · 메타 시스템 — 🎨 테마 상점 · 📋 일일 미션 · 🏆 업적
     ------------------------------------------------------------
     · 테마는 CSS 변수(--bg/--cyan/--card ...)를 갈아끼워 즉시 반영
     · 미션·업적 진행은 api.addPlay / addCoins / setBest 훅에서 자동 카운트
     ============================================================ */
  var THEMES = [
    {
      id: 'cyber', name: '네온 사이버', short: '사이버', ico: '🌌', price: 0,
      sw: 'linear-gradient(135deg,#060913,#0f2b46 52%,#3ee7ff 130%)',
      vars: {
        '--bg': '#060913', '--bg2': '#0a1022', '--bg3': '#05070f',
        '--ink': '#eaf1ff', '--ink-dim': '#9aa8c7', '--ink-mute': '#6b7a9b',
        '--cyan': '#3ee7ff', '--pink': '#ff56d1', '--magenta': '#ff56d1',
        '--violet': '#9b6bff', '--mint': '#5affc8', '--gold': '#ffd166', '--rose': '#ff5f7e',
        '--glow-a': 'rgba(62,231,255,.14)', '--glow-b': 'rgba(255,86,209,.13)', '--glow-c': 'rgba(155,107,255,.14)',
        '--card': 'rgba(20,28,52,.78)', '--card-2': 'rgba(10,15,28,.9)',
        '--panel': 'rgba(22,32,58,.72)', '--panel-2': 'rgba(12,18,34,.62)',
        '--cta1': '#8ff0ff', '--cta2': '#3ee7ff', '--cta3': '#19c9e6', '--deep': '#04121a',
        '--line': 'rgba(140,170,255,.16)', '--line-soft': 'rgba(140,170,255,.09)'
      }
    },
    {
      id: 'blossom', name: '네온 블라썸', short: '블라썸', ico: '🌸', price: 50,
      sw: 'linear-gradient(135deg,#160a14,#4a1738 52%,#ff9ed2 130%)',
      vars: {
        '--bg': '#130912', '--bg2': '#1f0f1b', '--bg3': '#0c0509',
        '--ink': '#fff0f8', '--ink-dim': '#d3a8c4', '--ink-mute': '#a87b97',
        '--cyan': '#ff9ed2', '--pink': '#ff5fae', '--magenta': '#ff5fae',
        '--violet': '#c48cff', '--mint': '#ffd1e8', '--gold': '#ffc46b', '--rose': '#ff5f7e',
        '--glow-a': 'rgba(255,120,200,.17)', '--glow-b': 'rgba(255,150,120,.12)', '--glow-c': 'rgba(190,120,255,.16)',
        '--card': 'rgba(56,24,44,.78)', '--card-2': 'rgba(26,11,22,.92)',
        '--panel': 'rgba(62,26,48,.74)', '--panel-2': 'rgba(30,13,25,.66)',
        '--cta1': '#ffd4ec', '--cta2': '#ff9ed2', '--cta3': '#ef6fb0', '--deep': '#2a0518',
        '--line': 'rgba(255,150,210,.18)', '--line-soft': 'rgba(255,150,210,.1)'
      }
    },
    {
      id: 'matrix', name: '매트릭스 그린', short: '매트릭스', ico: '💚', price: 80,
      sw: 'linear-gradient(135deg,#03110a,#0b3a23 52%,#5aff9b 130%)',
      vars: {
        '--bg': '#03110a', '--bg2': '#071d12', '--bg3': '#020a06',
        '--ink': '#e9fff2', '--ink-dim': '#8fc7a8', '--ink-mute': '#5e8f74',
        '--cyan': '#5aff9b', '--pink': '#b6ff5a', '--magenta': '#8dff5a',
        '--violet': '#2fe68a', '--mint': '#5affc8', '--gold': '#c8ff66', '--rose': '#ff7a5a',
        '--glow-a': 'rgba(90,255,155,.15)', '--glow-b': 'rgba(180,255,90,.1)', '--glow-c': 'rgba(40,220,140,.14)',
        '--card': 'rgba(12,42,27,.8)', '--card-2': 'rgba(5,18,12,.92)',
        '--panel': 'rgba(14,46,30,.74)', '--panel-2': 'rgba(6,20,13,.66)',
        '--cta1': '#b6ffd0', '--cta2': '#5aff9b', '--cta3': '#2bd97c', '--deep': '#04170c',
        '--line': 'rgba(120,255,180,.18)', '--line-soft': 'rgba(120,255,180,.1)'
      }
    },
    {
      id: 'royal', name: '골드 로열', short: '로열', ico: '👑', price: 120,
      sw: 'linear-gradient(135deg,#120c03,#4a3410 52%,#ffd166 130%)',
      vars: {
        '--bg': '#120c03', '--bg2': '#1e1507', '--bg3': '#0a0702',
        '--ink': '#fff8e6', '--ink-dim': '#d3b98a', '--ink-mute': '#a08a60',
        '--cyan': '#ffd166', '--pink': '#ffb347', '--magenta': '#ffb347',
        '--violet': '#ffe9a8', '--mint': '#ffe9a8', '--gold': '#ffd166', '--rose': '#ff9f5a',
        '--glow-a': 'rgba(255,209,102,.16)', '--glow-b': 'rgba(255,170,70,.12)', '--glow-c': 'rgba(255,230,160,.12)',
        '--card': 'rgba(48,36,11,.8)', '--card-2': 'rgba(25,18,4,.92)',
        '--panel': 'rgba(54,40,13,.74)', '--panel-2': 'rgba(27,19,5,.66)',
        '--cta1': '#fff0c4', '--cta2': '#ffd166', '--cta3': '#e6ae3c', '--deep': '#241503',
        '--line': 'rgba(255,215,130,.2)', '--line-soft': 'rgba(255,215,130,.11)'
      }
    },
    {
      id: 'aurora', name: '오로라 프리즘', short: '오로라', ico: '🌈', price: 200,
      sw: 'linear-gradient(135deg,#040a16,#123a52 38%,#5affc8 66%,#b06bff 100%)',
      vars: {
        '--bg': '#040a16', '--bg2': '#081426', '--bg3': '#03060f',
        '--ink': '#eef7ff', '--ink-dim': '#9fb2d4', '--ink-mute': '#6d80a5',
        '--cyan': '#7ff3ff', '--pink': '#b06bff', '--magenta': '#b06bff',
        '--violet': '#5affc8', '--mint': '#5affc8', '--gold': '#ffd166', '--rose': '#ff7ad1',
        '--glow-a': 'rgba(90,255,200,.15)', '--glow-b': 'rgba(155,107,255,.17)', '--glow-c': 'rgba(255,120,210,.14)',
        '--card': 'rgba(18,34,60,.8)', '--card-2': 'rgba(8,14,28,.92)',
        '--panel': 'rgba(20,38,66,.74)', '--panel-2': 'rgba(9,16,32,.66)',
        '--cta1': '#c4fff0', '--cta2': '#7ff3ff', '--cta3': '#4fbfe8', '--deep': '#03131c',
        '--line': 'rgba(140,220,255,.18)', '--line-soft': 'rgba(140,220,255,.1)'
      }
    }
  ];
  var THEME_MAP = {};
  THEMES.forEach(function (t) {
    t.accent = t.vars['--cyan'];
    t.accent2 = t.vars['--pink'];
    THEME_MAP[t.id] = t;
  });

  /* ---------------- 일일 미션 정의 ---------------- */
  var MISSION_GROUPS = [
    [
      { id: 'play3', ico: '🎮', kind: 'play', target: 3, reward: 25, title: '아무 게임 3판 플레이', desc: '오늘 게임을 3판 즐겨 보세요' },
      { id: 'play5', ico: '🎮', kind: 'play', target: 5, reward: 35, title: '아무 게임 5판 플레이', desc: '오늘 게임을 5판 즐겨 보세요' }
    ],
    [
      { id: 'kind2', ico: '🗂', kind: 'distinct', target: 2, reward: 30, title: '서로 다른 게임 2종', desc: '오늘 다른 게임 2종을 골라 즐겨 보세요' },
      { id: 'kind3', ico: '🗂', kind: 'distinct', target: 3, reward: 40, title: '서로 다른 게임 3종', desc: '오늘 다른 게임 3종을 골라 즐겨 보세요' }
    ],
    [
      { id: 'coin30', ico: '🪙', kind: 'coins', target: 30, reward: 35, title: '오늘 코인 30개 모으기', desc: '게임을 마치면 코인이 쌓여요' },
      { id: 'coin60', ico: '🪙', kind: 'coins', target: 60, reward: 45, title: '오늘 코인 60개 모으기', desc: '게임을 마치면 코인이 쌓여요' }
    ]
  ];

  /* ---------------- 업적 12종 ---------------- */
  var ACHS = [
    { id: 'play1', ico: '🎮', title: '첫 발걸음', desc: '게임 1판 플레이', kind: 'plays', goal: 1, reward: 10 },
    { id: 'play3', ico: '🎯', title: '몸풀기', desc: '게임 3판 플레이', kind: 'plays', goal: 3, reward: 15 },
    { id: 'play10', ico: '🔥', title: '단골 플레이어', desc: '게임 10판 플레이', kind: 'plays', goal: 10, reward: 25 },
    { id: 'play30', ico: '🏅', title: '게임랜드 시민', desc: '게임 30판 플레이', kind: 'plays', goal: 30, reward: 40 },
    { id: 'kind3', ico: '🗺', title: '취향 탐색', desc: '서로 다른 게임 3종 플레이', kind: 'distinct', goal: 3, reward: 20 },
    { id: 'kind7', ico: '🧭', title: '장르 여행자', desc: '서로 다른 게임 7종 플레이', kind: 'distinct', goal: 7, reward: 35 },
    { id: 'kind15', ico: '🌐', title: '게임랜드 마스터', desc: '서로 다른 게임 15종 플레이', kind: 'distinct', goal: 15, reward: 60 },
    { id: 'coin50', ico: '🪙', title: '주머니 씨앗', desc: '누적 코인 50개 모으기', kind: 'earned', goal: 50, reward: 15 },
    { id: 'coin200', ico: '💰', title: '코인 수집가', desc: '누적 코인 200개 모으기', kind: 'earned', goal: 200, reward: 30 },
    { id: 'coin500', ico: '🏦', title: '네온 부호', desc: '누적 코인 500개 모으기', kind: 'earned', goal: 500, reward: 60 },
    { id: 'theme1', ico: '🎨', title: '첫 장식', desc: '테마 1개 구매', kind: 'themes', goal: 1, reward: 20 },
    { id: 'fav3', ico: '★', title: '단골 손님', desc: '즐겨찾기 3개 등록', kind: 'favs', goal: 3, reward: 25 }
  ];

  /* ---------------- 날짜 · 진행도 ---------------- */
  var WD_KO = ['일', '월', '화', '수', '목', '금', '토'];
  function dayKey(dt) {
    dt = dt || new Date();
    var m = dt.getMonth() + 1, d = dt.getDate();
    return dt.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
  }
  function fmtDayKo(key) {
    var p = String(key).split('-');
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    if (isNaN(dt.getTime())) return key;
    return (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일 (' + WD_KO[dt.getDay()] + ')';
  }
  function ensureDaily() {
    var k = dayKey();
    if (!state.daily || typeof state.daily !== 'object') state.daily = normalizeDaily(null);
    if (state.daily.date !== k) {
      state.daily = normalizeDaily({ date: k });
      save();
    }
    return state.daily;
  }
  function todayPlays() {
    var d = ensureDaily(), t = 0;
    Object.keys(d.plays).forEach(function (k) { if (k !== '_') t += d.plays[k]; });
    return t;
  }
  function todayKinds() {
    var d = ensureDaily();
    return Object.keys(d.plays).filter(function (k) { return k !== '_' && d.plays[k] > 0; }).length;
  }
  function dailyMissions() {
    return missionsFor(ensureDaily().date);
  }
  function missionsFor(date) {
    var n = Math.floor(new Date(date + 'T00:00:00').getTime() / 86400000);
    if (!isFinite(n)) n = 0;
    var pick = [Math.abs(n) % 2, Math.floor(Math.abs(n) / 2) % 2, Math.floor(Math.abs(n) / 4) % 2];
    return MISSION_GROUPS.map(function (g, i) { return g[pick[i]]; });
  }
  function missionProgress(m) {
    if (m.kind === 'play') return todayPlays();
    if (m.kind === 'distinct') return todayKinds();
    if (m.kind === 'coins') return ensureDaily().coins || 0;
    return 0;
  }
  function missionClaimed(id) { return ensureDaily().claimed.indexOf(id) >= 0; }
  function missionReady(m) { return missionProgress(m) >= m.target && !missionClaimed(m.id); }

  function achVal(kind) {
    if (kind === 'plays') return state.plays;
    if (kind === 'distinct') return state.played.length;
    if (kind === 'earned') return state.earned || 0;
    if (kind === 'themes') return Math.max(0, state.themes.length - 1);
    if (kind === 'favs') return state.favs.length;
    return 0;
  }
  function achDone(a) { return achVal(a.kind) >= a.goal; }
  function achClaimed(a) { return state.achClaimed.indexOf(a.id) >= 0; }
  function achById(id) {
    for (var i = 0; i < ACHS.length; i++) if (ACHS[i].id === id) return ACHS[i];
    return null;
  }

  /* ---------------- 테마 적용 ---------------- */
  function applyTheme(id, persist) {
    var t = THEME_MAP[id] || THEMES[0];
    var root = document.documentElement;
    Object.keys(t.vars).forEach(function (k) { root.style.setProperty(k, t.vars[k]); });
    root.setAttribute('data-theme', t.id);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t.vars['--bg']);
    if (persist !== false && state.theme !== t.id) { state.theme = t.id; save(); }
    updateHeroTools();
  }
  function ownsTheme(id) { return state.themes.indexOf(id) >= 0; }

  /* ---------------- 진행 갱신 훅 ---------------- */
  function metaOnCoins(n) {
    var d = ensureDaily();
    if (n > 0) d.coins = (d.coins || 0) + n;
    save();
    afterProgress();
  }
  function metaOnPlay(id) {
    var d = ensureDaily();
    var key = (typeof id === 'string' && id) ? id : '_';
    d.plays[key] = (d.plays[key] || 0) + 1;
    save();
    afterProgress();
  }
  function checkAchievements() {
    var neu = [];
    ACHS.forEach(function (a) {
      if (achDone(a) && state.achSeen.indexOf(a.id) < 0) {
        state.achSeen.push(a.id);
        neu.push(a);
      }
    });
    if (!neu.length) return neu;
    save();
    var max = 2;
    neu.slice(0, max).forEach(function (a, i) {
      setTimeout(function () {
        SFX.power();
        toast('🏆 업적 달성 · ' + a.title, 'ach');
      }, i * 430);
    });
    if (neu.length > max) {
      setTimeout(function () {
        toast('🏆 업적 ' + neu.length + '개 달성! 업적 탭에서 보상 받기', 'ach');
      }, max * 430);
    }
    return neu;
  }
  function afterProgress() {
    checkAchievements();
    updateHeroTools();
    if (panelOpen) renderPanel();
  }

  /* ---------------- 허브 도구 · 배지 ---------------- */
  function setText(id, v) {
    var e = document.getElementById(id);
    if (e) e.textContent = v;
  }
  function setBadge(id, on) {
    var e = document.getElementById(id);
    if (e) e.hidden = !on;
  }
  function metaSummary() {
    var list = dailyMissions();
    var misDone = 0, misReady = 0;
    list.forEach(function (m) {
      if (missionProgress(m) >= m.target) misDone++;
      if (missionReady(m)) misReady++;
    });
    var achGot = 0, achReady = 0;
    ACHS.forEach(function (a) {
      if (achDone(a)) achGot++;
      if (achDone(a) && !achClaimed(a)) achReady++;
    });
    var affordable = false;
    THEMES.forEach(function (t) {
      if (!ownsTheme(t.id) && t.price > 0 && state.coins >= t.price) affordable = true;
    });
    return { misDone: misDone, misReady: misReady, misTotal: list.length, achGot: achGot, achReady: achReady, achTotal: ACHS.length, affordable: affordable };
  }
  function updateHeroTools() {
    var s = metaSummary();    setText('glMisMini', s.misDone + '/' + s.misTotal);
    setText('glAchMini', s.achGot + '/' + s.achTotal);
    var t = THEME_MAP[state.theme] || THEMES[0];
    setText('glShopMini', t.ico + ' ' + t.short);
    setBadge('glMisBadge', s.misReady > 0);
    setBadge('glTabMisBadge', s.misReady > 0);
    setBadge('glAchBadge', s.achReady > 0);
    setBadge('glTabAchBadge', s.achReady > 0);
    setBadge('glShopBadge', s.affordable);
  }

  function initMeta() {
    ensureDaily();
    if (!THEME_MAP[state.theme]) state.theme = 'cyber';
    applyTheme(state.theme, false);
    checkAchievements();
    updateHeroTools();
  }

  /* ---------------- 패널 ---------------- */
  var panelEl = document.getElementById('glPanel');
  var panelBody = document.getElementById('glPanelBody');
  var panelTitle = document.getElementById('glPanelTitle');
  var panelTabs = document.getElementById('glPanelTabs');
  var panelCoinsVal = document.getElementById('glPanelCoinsVal');
  var panelOpen = false;
  var panelTab = 'ach';
  var previewId = null;
  var PANEL_TITLES = { mission: '📋 오늘의 미션', ach: '🏆 포털 업적', shop: '🎨 네온 테마 상점' };

  function openPanel(tab) {
    if (current) return;
    panelTab = tab || 'ach';
    panelOpen = true;
    panelEl.hidden = false;
    document.body.classList.add('gl-lock');
    SFX.tap();
    renderPanel();
    var closeBtn = document.getElementById('glPanelClose');
    if (closeBtn && closeBtn.focus) { try { closeBtn.focus({ preventScroll: true }); } catch (e) { } }
  }
  function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    panelEl.hidden = true;
    document.body.classList.remove('gl-lock');
    if (previewId) { previewId = null; applyTheme(state.theme, false); }
    updateHeroTools();
    SFX.click();
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function statCell(label, value) {
    return '<div><small>' + esc(label) + '</small><b>' + esc(value) + '</b></div>';
  }
  function gaugeHTML(p, target) {
    var pct = target > 0 ? Math.min(100, Math.round(p / target * 100)) : 0;
    return '<div class="gl-gauge"><i style="width:' + pct + '%"></i></div>';
  }

  function renderPanel() {
    if (!panelOpen) return;
    panelTitle.textContent = PANEL_TITLES[panelTab] || '🏆 포털 업적';
    panelCoinsVal.textContent = U.num(state.coins);
    Array.prototype.forEach.call(panelTabs.children, function (b) {
      if (!b.dataset || !b.dataset.tab) return;
      var on = b.dataset.tab === panelTab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var top = panelBody.scrollTop;
    if (panelTab === 'mission') panelBody.innerHTML = renderMissionHTML();
    else if (panelTab === 'shop') panelBody.innerHTML = renderShopHTML();
    else panelBody.innerHTML = renderAchHTML();
    panelBody.scrollTop = top;
  }

  function renderMissionHTML() {
    var d = ensureDaily();
    var list = dailyMissions();
    var done = 0, claimed = 0;
    list.forEach(function (m) {
      if (missionProgress(m) >= m.target) done++;
      if (missionClaimed(m.id)) claimed++;
    });
    var html = '';
    html += '<div class="gl-sec-head"><b>오늘의 미션 ' + done + '/' + list.length + ' 달성</b><span>' + esc(fmtDayKo(d.date)) + ' · 매일 갱신</span></div>';
    html += '<div class="gl-stat-strip">' +
      statCell('오늘 플레이', todayPlays() + '판') +
      statCell('오늘 게임', todayKinds() + '종') +
      statCell('오늘 코인', '+' + U.num(d.coins || 0)) +
      statCell('보상 수령', claimed + '/' + list.length) +
      '</div>';
    list.forEach(function (m) {
      var p = missionProgress(m);
      var ok = p >= m.target;
      var got = missionClaimed(m.id);
      var cls = 'gl-row' + (got ? ' is-done' : (ok ? ' is-claim' : ''));
      html += '<div class="' + cls + '">';
      html += '<span class="gl-row-ico" aria-hidden="true">' + m.ico + '</span>';
      html += '<div class="gl-row-main"><div class="gl-row-top"><b>' + esc(m.title) + '</b><em>+' + m.reward + ' 🪙</em></div>';
      html += '<p>' + esc(m.desc) + '</p>' + gaugeHTML(p, m.target) + '</div>';
      if (got) html += '<button class="gl-row-btn" type="button" disabled>완료 ✓</button>';
      else if (ok) html += '<button class="gl-row-btn is-go" type="button" data-act="claim-mis" data-id="' + m.id + '">보상 받기</button>';
      else html += '<button class="gl-row-btn" type="button" disabled>' + Math.min(p, m.target) + '/' + m.target + '</button>';
      html += '</div>';
    });
    html += '<p class="gl-sec-note">📋 미션은 기기 날짜가 바뀌면 새로 열려요. 보상은 포털 코인으로 들어갑니다.</p>';
    return html;
  }

  function renderAchHTML() {
    var got = 0, claimed = 0;
    ACHS.forEach(function (a) {
      if (achDone(a)) got++;
      if (achClaimed(a)) claimed++;
    });
    var html = '';
    html += '<div class="gl-sec-head"><b>업적 ' + got + '/' + ACHS.length + ' 달성</b><span>보상 수령 ' + claimed + '개</span></div>';
    html += '<div class="gl-stat-strip">' +
      statCell('총 플레이', U.num(state.plays) + '판') +
      statCell('플레이한 게임', state.played.length + '종') +
      statCell('누적 코인', U.num(state.earned || 0)) +
      statCell('기록 갱신', U.num(state.records || 0) + '회') +
      '</div>';
    ACHS.forEach(function (a) {
      var v = achVal(a.kind);
      var ok = v >= a.goal;
      var got2 = achClaimed(a);
      var cls = 'gl-row' + (got2 ? ' is-done' : (ok ? ' is-claim' : ''));
      html += '<div class="' + cls + '">';
      html += '<span class="gl-row-ico' + (ok ? '' : ' is-lock') + '" aria-hidden="true">' + a.ico + '</span>';
      html += '<div class="gl-row-main"><div class="gl-row-top"><b>' + esc(a.title) + '</b><em>+' + a.reward + ' 🪙</em></div>';
      html += '<p>' + esc(a.desc) + '</p>' + gaugeHTML(v, a.goal) + '</div>';
      if (got2) html += '<button class="gl-row-btn" type="button" disabled>완료 ✓</button>';
      else if (ok) html += '<button class="gl-row-btn is-go" type="button" data-act="claim-ach" data-id="' + a.id + '">받기</button>';
      else html += '<button class="gl-row-btn" type="button" disabled>' + Math.min(v, a.goal) + '/' + a.goal + '</button>';
      html += '</div>';
    });
    html += '<p class="gl-sec-note">🏆 달성하면 바로 알림이 뜨고, 업적 탭에서 코인 보상을 받을 수 있어요.</p>';
    return html;
  }

  function renderShopHTML() {
    var html = '';
    html += '<div class="gl-shop-top"><span>테마를 사면 포털 전체 색이 바로 바뀌고 이 기기에 저장돼요.</span><b>🪙 ' + U.num(state.coins) + '</b></div>';
    html += '<div class="gl-shop-grid">';
    THEMES.forEach(function (t) {
      var have = ownsTheme(t.id);
      var on = state.theme === t.id;
      var prev = previewId === t.id;
      var canBuy = state.coins >= t.price;
      var cls = 'gl-theme' + (on ? ' is-on' : '') + (prev ? ' is-preview' : '');
      var tag;
      if (on) tag = '<span class="gl-theme-tag is-on">장착 중</span>';
      else if (prev) tag = '<span class="gl-theme-tag">미리보기 중</span>';
      else if (have) tag = '<span class="gl-theme-tag">보유</span>';
      else if (t.price === 0) tag = '<span class="gl-theme-tag is-free">무료</span>';
      else tag = '<span class="gl-theme-tag">미보유</span>';
      html += '<article class="' + cls + '" data-theme-card="' + t.id + '">';
      html += '<div class="gl-theme-sw" style="background:' + t.sw + '"><i style="background:' + t.accent + '"></i><u style="background:' + t.accent2 + '"></u></div>';
      html += '<div class="gl-theme-name"><span aria-hidden="true">' + t.ico + '</span><span>' + esc(t.name) + '</span></div>';
      html += '<div class="gl-theme-meta">' + (have ? '' : '<b>🪙 ' + U.num(t.price) + '</b>') + tag + '</div>';
      html += '<div class="gl-theme-btns">';
      if (!have) html += '<button type="button" data-act="preview" data-id="' + t.id + '">' + (prev ? '미리보기 해제' : '미리보기') + '</button>';
      if (have) html += '<button type="button" class="is-main" data-act="equip" data-id="' + t.id + '"' + (on ? ' disabled' : '') + '>' + (on ? '현재 테마' : '장착') + '</button>';
      else html += '<button type="button" class="is-main" data-act="buy" data-id="' + t.id + '"' + (canBuy ? '' : ' disabled') + '>' + (canBuy ? '구매' : (t.price - state.coins) + ' 부족') + '</button>';
      html += '</div></article>';
    });
    html += '</div>';
    html += '<p class="gl-sec-note">🪙 코인은 게임을 마치면 쌓여요. 미리보기는 저장되지 않고, 창을 닫으면 원래 테마로 돌아갑니다.</p>';
    return html;
  }

  /* ---------------- 구매 · 장착 · 미리보기 · 수령 ---------------- */
  function previewTheme(id) {
    var t = THEME_MAP[id];
    if (!t) return;
    if (previewId === id) { previewId = null; applyTheme(state.theme, false); }
    else {
      if (ownsTheme(id)) { previewId = null; applyTheme(id, false); }
      else { previewId = id; applyTheme(id, false); }
    }
    SFX.tap();
    renderPanel();
  }
  function buyTheme(id) {
    var t = THEME_MAP[id];
    if (!t) return;
    if (ownsTheme(id)) { equipTheme(id); return; }
    if (state.coins < t.price) {
      SFX.invalid();
      toast('🪙 코인이 ' + U.num(t.price - state.coins) + '개 부족해요');
      return;
    }
    state.coins -= t.price;
    if (state.coins < 0) state.coins = 0;
    state.themes.push(id);
    state.theme = id;
    previewId = null;
    save();
    syncStats();
    coinPop();
    applyTheme(id, false);
    SFX.win();
    toast('🎨 ' + t.name + ' 테마 구매 완료!', 'coin');
    checkAchievements();
    updateHeroTools();
    renderPanel();
  }
  function equipTheme(id) {
    var t = THEME_MAP[id];
    if (!t) return;
    if (!ownsTheme(id)) { buyTheme(id); return; }
    state.theme = id;
    previewId = null;
    save();
    applyTheme(id, false);
    SFX.power();
    toast('🎨 ' + t.name + ' 테마 장착!');
    updateHeroTools();
    renderPanel();
  }
  function claimMission(id) {
    var list = dailyMissions(), m = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) m = list[i];
    if (!m) return;
    var d = ensureDaily();
    if (d.claimed.indexOf(id) >= 0 || missionProgress(m) < m.target) return;
    d.claimed.push(id);
    save();
    addCoins(m.reward, false);
    SFX.win();
    toast('📋 미션 완료 · +' + m.reward + ' 코인', 'coin');
    updateHeroTools();
    renderPanel();
  }
  function claimAch(id) {
    var a = achById(id);
    if (!a || achClaimed(a) || !achDone(a)) return;
    state.achClaimed.push(id);
    save();
    addCoins(a.reward, false);
    SFX.coin();
    toast('🏆 ' + a.title + ' 보상 +' + a.reward + ' 코인', 'ach');
    updateHeroTools();
    renderPanel();
  }
  function onPanelBodyClick(e) {
    var b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b) return;
    var act = b.dataset.act, id = b.dataset.id;
    if (act === 'claim-mis') claimMission(id);
    else if (act === 'claim-ach') claimAch(id);
    else if (act === 'buy') buyTheme(id);
    else if (act === 'equip') equipTheme(id);
    else if (act === 'preview') previewTheme(id);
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
    var mm = multiMeta(def.id);
    var pill = document.createElement('span');
    pill.className = 'gl-multi-pill' + (mm.kind === 'same-screen' ? ' is-same' : '') + (mm.max === 2 ? ' is-two' : '');
    pill.textContent = multiBadgeText(def.id);
    pill.title = mm.kind === 'same-screen'
      ? '한 화면에서 ' + (mm.max - 1) + '명까지 동시 대전 · 릴레이도 가능'
      : (mm.max === 2 ? '1:1 맞대결 · ⚡ 동시 대전 + 🔄 릴레이' : '최대 ' + mm.max + '인 · ⚡ 동시 대전 분할 + 🔄 릴레이');
    pv.appendChild(pill);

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
    var list = REG.filter(function (def) {
      if (filter === 'fav' && !isFav(def.id)) return false;
      if (filter === 'multi' && !multiIsMultiOnly(def)) return false;
      if (filter !== 'all' && filter !== 'fav' && filter !== 'multi' && def.genre !== filter) return false;
      if (!q) return true;
      var hay = (def.title + ' ' + def.desc + ' ' + def.keywords + ' ' + (GENRES[def.genre] || {}).label).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    // v2.0 · 새 게임(NEW)을 그리드 맨 앞에 — 등록 순서는 그대로 유지
    var news = list.filter(function (d) { return d.isNew; });
    if (news.length) list = news.concat(list.filter(function (d) { return !d.isNew; }));
    return list;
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
  /* v3.8 — 게임 일시정지 규격
     · api.paused  : 포털이 관리하는 현재 일시정지 상태(읽기 전용)
     · api.setPauseHandler(fn) : 일시정지 토글을 게임이 직접 처리(있으면 포털 ⏸ 버튼이 이를 호출)
     · 핸들러가 없고 inst.pause/resume 이 있으면 포털이 그것을 호출 */
  var gamePaused = false;
  var pauseHandler = null;

  function pauseSupported() {
    if (multi && multi.kind === 'simul') return true;
    if (pauseHandler) return true;
    return !!(current && current.inst && typeof current.inst.pause === 'function');
  }

  function syncPauseBtn() {
    var btn = document.getElementById('glStagePauseBtn');
    var ico = document.getElementById('glStagePauseIco');
    if (btn) {
      btn.setAttribute('aria-pressed', gamePaused ? 'true' : 'false');
      btn.title = gamePaused ? '계속하기' : '일시정지';
      btn.classList.toggle('is-on', !!gamePaused);
    }
    if (ico) ico.textContent = gamePaused ? '▶' : '⏸';
  }

  function resetPauseState() {
    gamePaused = false;
    pauseHandler = null;
    var btn = document.getElementById('glStagePauseBtn');
    if (btn) { btn.hidden = true; btn.classList.remove('is-on'); btn.setAttribute('aria-pressed', 'false'); }
    syncPauseBtn();
  }

  function refreshPauseBtn() {
    var btn = document.getElementById('glStagePauseBtn');
    gamePaused = false;
    if (btn) btn.hidden = !pauseSupported();
    syncPauseBtn();
  }

  function setGamePaused(v) {
    if (!current) return;
    v = !!v;
    if (gamePaused === v) { syncPauseBtn(); return; }
    gamePaused = v;
    syncPauseBtn();
    if (multi && multi.kind === 'simul') {
      simFrames().forEach(function (f) {
        try { f.contentWindow.postMessage({ gl: 'sim', t: 'pause', v: v }, '*'); } catch (e) { }
      });
      return;
    }
    var h = pauseHandler;
    if (h) { try { h(v); } catch (e) { console.warn('[GameLand] pauseHandler', e); } return; }
    var inst = current.inst;
    if (!inst) return;
    try {
      if (v && typeof inst.pause === 'function') inst.pause();
      else if (!v && typeof inst.resume === 'function') inst.resume();
    } catch (e) { console.warn('[GameLand] pause', e); }
  }

  /* ============================================================
     v4.9 · 👥 로컬 멀티 엔진
     ------------------------------------------------------------
     · same-screen(3종) : 게임이 api.multiPlayers 를 받아 한 화면 동시 대전
                          → 끝나면 api.onMultiFinish(scores) 로 순위표
     · relay(나머지)   : 플레이어가 번갈아 플레이. 차례 오버레이 → 플레이
                          → 결과/🏁 으로 점수 확정 → 다음 차례 → 최종 순위표
     ============================================================ */
  var multi = null;          // { def, n, kind, turn, scores[], live, locked, turnScore }
  var multiObs = null;
  var multiScanT = null;
  var MULTI_COIN = [20, 12, 8, 5];
  var MULTI_RETRY_RE = /(다시\s*하기|다시하기|재도전|한\s*번\s*더|다시\s*도전|재시작|RETRY|Retry|retry|AGAIN|Again)/;
  var MULTI_SKIP_RE = /(다음\s*스테이지|다음\s*단계|NEXT\s*STAGE|스테이지\s*클리어|STAGE\s*CLEAR)/i;

  function multiBar() { return document.getElementById('glMultiBar'); }
  function multiOverlayEl() { return document.getElementById('glMultiOv'); }

  function syncMultiBar(def) {
    var bar = multiBar();
    if (!bar) return;
    if (!def) { bar.hidden = true; return; }
    bar.hidden = false;
    var mm = multiMeta(def.id);
    var n = multi ? multi.n : 1;
    var chips = bar.querySelectorAll('.gl-multi-chip');
    Array.prototype.forEach.call(chips, function (c) {
      var v = Number(c.dataset.n);
      c.hidden = v > mm.max;
      var on = v === n;
      c.classList.toggle('is-on', on);
      c.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var lab = document.getElementById('glMultiLab');
    if (lab) lab.textContent = multi ? '👥 로컬 멀티' : '👥 인원';
    /* v5.0 — 2인 이상이면 [⚡ 동시 대전 | 🔄 릴레이] 모드 선택 */
    var modes = document.getElementById('glMultiModes');
    if (modes) {
      modes.hidden = n < 2;
      var mode = multi ? multi.mode : state.multiMode;
      Array.prototype.forEach.call(modes.querySelectorAll('.gl-multi-mode'), function (b) {
        var on = b.dataset.mode === mode;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    var turn = document.getElementById('glMultiTurn');
    var endBtn = document.getElementById('glMultiEndBtn');
    var lg = endBtn ? endBtn.querySelector('.lg') : null;
    if (multi && multi.kind === 'relay') {
      if (turn) {
        turn.hidden = false;
        turn.textContent = MULTI_TAG[multi.turn] + ' 차례 · ' + (multi.turn + 1) + '/' + multi.n;
        turn.style.color = MULTI_COLORS[multi.turn % 4];
      }
      if (lg) lg.textContent = '🏁 차례 끝내기';
      if (endBtn) endBtn.hidden = !(multi.live && !multi.locked);
    } else {
      if (turn) {
        turn.hidden = !multi;
        if (multi) {
          if (multi.kind === 'duo') { turn.textContent = '👥 2인 맞대결'; turn.style.color = MULTI_COLORS[3]; }
          else if (multi.kind === 'same-screen') { turn.textContent = '⚡ 동시 ' + multi.n + '인 아레나'; turn.style.color = MULTI_COLORS[2]; }
          else { turn.textContent = '⚡ 동시 ' + multi.n + '분할'; turn.style.color = MULTI_COLORS[1]; }
        }
      }
      if (lg) lg.textContent = '🏁 전원 정산';
      if (endBtn) endBtn.hidden = !(multi && multi.kind === 'simul' && multi.live && !multi.locked);
    }
  }

  function clearMultiOverlay() {
    var ov = multiOverlayEl();
    if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
  }

  function showMultiOverlay(html) {
    clearMultiOverlay();
    var ov = document.createElement('div');
    ov.id = 'glMultiOv';
    ov.className = 'gl-multi-ov';
    ov.innerHTML = html;
    stageBody.appendChild(ov);
    return ov;
  }

  function stopMultiObserve() {
    if (multiObs) { try { multiObs.disconnect(); } catch (e) { } multiObs = null; }
    if (multiScanT) { clearTimeout(multiScanT); multiScanT = null; }
  }

  function relayNoteScore(v) {
    if (!multi || multi.kind !== 'relay' || !multi.live) return;
    var n = Number(v);
    if (!isFinite(n)) return;
    if (n > multi.turnScore) multi.turnScore = n;
  }

  function overlayScore() {
    var nodes = stageBody.querySelectorAll('.gm-overlay, .gm-result-card');
    var best = 0;
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      var txt = nodes[i].textContent || '';
      var m = txt.match(/([\d][\d,]{2,})\s*점/);
      if (m) best = Math.max(best, Number(m[1].replace(/,/g, '')) || 0);
    }
    return best;
  }

  function scanRelayResult() {
    if (!multi || multi.kind !== 'relay' || !multi.live || multi.locked) return;
    if (Date.now() - (multi.turnAt || 0) < 900) return;
    var nodes = stageBody.querySelectorAll('.gm-overlay, .gm-result-card');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      var txt = el.textContent || '';
      if (!MULTI_RETRY_RE.test(txt)) continue;
      if (MULTI_SKIP_RE.test(txt) && !MULTI_RETRY_RE.test(txt.replace(MULTI_SKIP_RE, ' '))) continue;
      if (multi.turnScore <= 0) { var s = overlayScore(); if (s > 0) multi.turnScore = s; }
      endRelayTurn('result');
      return;
    }
  }

  function startMultiObserve() {
    stopMultiObserve();
    if (!stageBody || !window.MutationObserver) return;
    multiObs = new MutationObserver(function () {
      if (multiScanT) clearTimeout(multiScanT);
      multiScanT = setTimeout(scanRelayResult, 220);
    });
    multiObs.observe(stageBody, { childList: true, subtree: true });
  }

  function rebuildInstance() {
    if (!current) return;
    if (current.inst && typeof current.inst.destroy === 'function') {
      try { current.inst.destroy(); } catch (e) { console.warn('[GameLand] destroy', e); }
    }
    stageBody.textContent = '';
    var def = current.def;
    var inst = null;
    try {
      inst = def.create(stageBody, makeApi(def)) || {};
    } catch (e) {
      console.error('[GameLand] 게임 시작 실패', def.id, e);
      stageBody.innerHTML = '<div class="gm-overlay"><div class="gm-overlay-card"><h3 class="gm-result-title">게임을 여는 중 문제가 생겼어요</h3><p class="gm-result-sub">포털로 돌아가 다시 시도해 주세요.</p><button class="gm-btn gm-btn-primary" id="glFailBack">← 포털로</button></div></div>';
      var fb = document.getElementById('glFailBack');
      if (fb) fb.addEventListener('click', function () { location.hash = '#/'; });
      current.inst = {};
      return;
    }
    current.inst = inst;
    refreshPauseBtn();
    syncStats();
  }

  function beginRelayTurn(i) {
    if (!multi || multi.kind !== 'relay') return;
    multi.turn = i;
    multi.turnScore = 0;
    multi.live = true;
    multi.locked = false;
    multi.turnAt = Date.now();
    clearMultiOverlay();
    rebuildInstance();
    syncMultiBar(multi.def);
    startMultiObserve();
    SFX.count(false);
  }

  function turnIntro() {
    if (!multi) return;
    var col = MULTI_COLORS[multi.turn % 4];
    var tag = MULTI_TAG[multi.turn];
    var ov = showMultiOverlay(
      '<div class="gl-multi-card" style="--mc:' + col + '">' +
        '<p class="gl-multi-k">👥 ' + multi.n + '인 로컬 대전</p>' +
        '<h3 class="gl-multi-h"><b style="color:' + col + '">' + tag + '</b> 차례!</h3>' +
        '<p class="gl-multi-sub">한 번 플레이하고 나면 점수가 자동으로 기록돼요.<br>순서대로 겨루고 마지막에 순위를 매겨요.</p>' +
        '<div class="gl-multi-btns"><button class="gl-multi-btn" type="button" data-act="begin">' + tag + ' 시작</button></div>' +
      '</div>');
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      SFX.unlock(); SFX.tap();
      beginRelayTurn(multi.turn);
    });
  }

  function endRelayTurn(reason) {
    if (!multi || multi.kind !== 'relay' || !multi.live || multi.locked) return;
    multi.locked = true;
    multi.live = false;
    stopMultiObserve();
    if (multi.turnScore <= 0) {
      var s = overlayScore();
      if (s > 0) multi.turnScore = s;
      else if (reason !== 'manual') multi.turnScore = 0;
    }
    var score = Math.max(0, Math.round(multi.turnScore || 0));
    multi.scores[multi.turn] = score;
    var who = multi.turn;
    var last = who >= multi.n - 1;
    var col = MULTI_COLORS[who % 4];
    var tag = MULTI_TAG[who];
    syncMultiBar(multi.def);
    if (last) {
      showMultiResult();
      return;
    }
    var nextTag = MULTI_TAG[who + 1];
    var ov = showMultiOverlay(
      '<div class="gl-multi-card" style="--mc:' + col + '">' +
        '<p class="gl-multi-k">' + tag + ' 기록</p>' +
        '<h3 class="gl-multi-h" style="color:' + col + '">' + U.num(score) + '점</h3>' +
        '<p class="gl-multi-sub">다음은 <b style="color:' + MULTI_COLORS[(who + 1) % 4] + '">' + nextTag + '</b> 차례!</p>'  +
        '<div class="gl-multi-btns"><button class="gl-multi-btn" type="button" data-act="next">' + nextTag + ' 시작</button></div>' +
      '</div>');
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      SFX.tap();
      beginRelayTurn(who + 1);
    });
    SFX.tick();
  }

  function endTurnManual() {
    if (!multi || multi.kind !== 'relay' || !multi.live) return;
    endRelayTurn('manual');
  }

  function startRelaySession(n) {
    if (!current) return;
    stopMultiObserve();
    clearMultiOverlay();
    multi = {
      def: current.def, n: n, kind: 'relay',
      turn: 0, scores: new Array(n).fill(0),
      live: false, locked: false, turnScore: 0, turnAt: Date.now()
    };
    rebuildInstance();
    syncMultiBar(current.def);
    turnIntro();
  }

  function startSameScreenSession(n) {
    if (!current) return;
    stopMultiObserve();
    clearMultiOverlay();
    multi = {
      def: current.def, n: n, kind: 'same-screen',
      turn: 0, scores: new Array(n).fill(0),
      live: true, locked: false, turnScore: 0, turnAt: Date.now()
    };
    rebuildInstance();
    syncMultiBar(current.def);
  }

  /* ============================================================
     v5.0 · ⚡ 동시 대전 엔진
     ------------------------------------------------------------
     · split : embed.html 격리 슬롯을 2~4분할 그리드로 띄워 전원이 동시에 플레이
     · same-screen : 범퍼카·탱크·리액션 네이티브 아레나 그대로
     · duo : 오목·오델로·체스·배드민턴의 2인 로컬 맞대결 모드
     ============================================================ */
  var simMsgBound = false;
  var simKeyFn = null;
  var SIM_SETTLE_MS = 1400;
  var SIM_KEYMAP = [
    null,
    { KeyW: 'ArrowUp', KeyA: 'ArrowLeft', KeyS: 'ArrowDown', KeyD: 'ArrowRight', KeyF: 'Space', KeyG: 'Enter', KeyQ: 'KeyZ', KeyE: 'KeyX' },
    { KeyI: 'ArrowUp', KeyJ: 'ArrowLeft', KeyK: 'ArrowDown', KeyL: 'ArrowRight', KeyU: 'Space', KeyO: 'Enter' },
    { KeyT: 'ArrowUp', KeyF: 'ArrowLeft', KeyG: 'ArrowDown', KeyH: 'ArrowRight', KeyR: 'Space', KeyY: 'Enter' }
  ];

  function simFrames() {
    return Array.prototype.slice.call(stageBody.querySelectorAll('.gl-sim-frame'));
  }
  /* v5.0 — iframe은 390×760 가상 뷰포트로 렌더해 게임 내부 레이아웃을 보존한 뒤,
     칸 크기에 맞춰 transform scale 로 축소한다(작은 폰 4분할에서도 버튼이 넘치지 않게). */
  var SIM_VW = 390, SIM_VH = 760;
  function layoutSim() {
    if (!multi || multi.kind !== 'simul') return;
    simFrames().forEach(function (f) {
      var cell = f.parentNode;
      if (!cell) return;
      var cw = cell.clientWidth, ch = cell.clientHeight;
      if (cw < 20 || ch < 20) return;
      var ar = cw / ch;
      var vw, vh;
      if (ar >= 1.15) {
        vw = Math.min(960, Math.max(560, Math.round(430 * ar)));
        vh = Math.round(vw / ar);
      } else {
        vw = SIM_VW;
        vh = Math.min(1000, Math.round(SIM_VW / ar));
      }
      var s = Math.min(cw / vw, ch / vh, 1.15);
      f.style.width = vw + 'px';
      f.style.height = vh + 'px';
      f.style.transform = 'scale(' + s + ')';
      f.style.left = Math.max(0, (cw - vw * s) / 2) + 'px';
      f.style.top = Math.max(0, (ch - vh * s) / 2) + 'px';
    });
  }
  function setSimState(i, label, tone) {
    var el = document.getElementById('glSimState' + (i + 1));
    if (!el) return;
    el.textContent = label;
    el.className = 'gl-sim-st' + (tone ? ' is-' + tone : '');
  }
  function updateSimScore(i, v) {
    if (!multi || !multi.scores) return;
    var n = Math.max(0, Math.round(Number(v) || 0));
    if (n > multi.scores[i]) multi.scores[i] = n;
    var el = document.getElementById('glSimScore' + (i + 1));
    if (el) el.textContent = U.num(multi.scores[i]);
    if (multi.n === 3) renderSimRank();
  }
  function renderSimRank() {
    var box = document.getElementById('glSimRank');
    if (!box || !multi) return;
    var rows = multi.scores.map(function (s, i) { return { i: i, s: s }; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    box.innerHTML = rows.map(function (r, k) {
      return '<div class="gl-sim-rrow" style="--pc:' + MULTI_COLORS[r.i] + '">' +
        '<span>' + (k + 1) + '</span><b>' + MULTI_TAG[r.i] + '</b>' +
        '<em' + (multi.over[r.i] ? ' class="is-out"' : '') + '>' + (multi.over[r.i] ? '끝' : '⏳') + '</em>' +
        '<strong>' + U.num(r.s) + '</strong></div>';
    }).join('');
  }
  function bindSimMessages() {
    if (simMsgBound) return;
    simMsgBound = true;
    window.addEventListener('message', onSimMessage);
  }
  function onSimMessage(e) {
    var d = e.data;
    if (!d || d.gl !== 'sim') return;
    if (!multi || multi.kind !== 'simul' || multi.locked) return;
    var frames = simFrames();
    var ok = false;
    for (var f = 0; f < frames.length; f++) {
      if (frames[f].contentWindow === e.source) { ok = true; break; }
    }
    if (!ok) return;
    var i = (Number(d.slot) || 0) - 1;
    if (i < 0 || i >= multi.n) return;
    if (d.t === 'score') { updateSimScore(i, d.score); setSimState(i, '플레이', 'live'); }
    else if (d.t === 'over' || d.t === 'exit' || d.t === 'settle') { updateSimScore(i, d.score); markSimOver(i); }
    else if (d.t === 'ready') { setSimState(i, '대기', 'ready'); }
    else if (d.t === 'fail') { setSimState(i, '오류', 'bad'); }
  }
  function markSimOver(i) {
    if (!multi || multi.kind !== 'simul') return;
    if (multi.over[i]) { checkSimDone(); return; }
    multi.over[i] = true;
    setSimState(i, '종료', 'done');
    try { SFX.tick(); } catch (e) { }
    if (multi.n === 3) renderSimRank();
    checkSimDone();
  }
  function checkSimDone() {
    if (!multi || multi.kind !== 'simul' || multi.locked) return;
    for (var i = 0; i < multi.n; i++) if (!multi.over[i]) return;
    multi.live = false;
    syncMultiBar(multi.def);
    setTimeout(function () {
      if (!multi || multi.kind !== 'simul' || multi.locked) return;
      finishSimul();
    }, 650);
  }
  function finishSimul() {
    if (!multi || multi.kind !== 'simul' || multi.locked) return;
    multi.locked = true;
    multi.live = false;
    showMultiResult();
  }
  /* 시작 카운트다운 — 전원이 같은 순간에 출발하도록 */
  function simBroadcast(t, extra) {
    simFrames().forEach(function (f) {
      try {
        var msg = { gl: 'sim', t: t };
        if (extra) for (var k in extra) msg[k] = extra[k];
        f.contentWindow.postMessage(msg, '*');
      } catch (e) { }
    });
  }
  function showSimCountdown(k) {
    if (!multi || multi.kind !== 'simul' || multi.locked) return;
    var old = document.getElementById('glSimCount');
    if (old) old.remove();
    if (k <= 0) {
      if (old) old.remove();
      var taken = document.getElementById('glSimCount');
      if (taken) taken.remove();
      simBroadcast('autostart');
      try { SFX.win(); } catch (e) { }
      return;
    }
    var d = document.createElement('div');
    d.id = 'glSimCount';
    d.className = 'gl-sim-count';
    d.innerHTML = '<b>' + (k > 3 ? 'READY' : k) + '</b><small>전원 동시 출발</small>';
    stageBody.appendChild(d);
    try { SFX.tick(); } catch (e) { }
    setTimeout(function () {
      if (!multi || multi.kind !== 'simul' || multi.locked) return;
      showSimCountdown(k - 1);
    }, 720);
  }

  function settleSimul() {    if (!multi || multi.kind !== 'simul' || multi.locked) return;
    SFX.tap();
    simFrames().forEach(function (f) {
      try { f.contentWindow.postMessage({ gl: 'sim', t: 'settle' }, '*'); } catch (e) { }
    });
    for (var i = 0; i < multi.n; i++) if (!multi.over[i]) setSimState(i, '정산 중', 'ready');
    setTimeout(function () {
      if (!multi || multi.kind !== 'simul' || multi.locked) return;
      for (var i = 0; i < multi.n; i++) if (!multi.over[i]) { multi.over[i] = true; setSimState(i, '종료', 'done'); }
      multi.live = false;
      finishSimul();
    }, SIM_SETTLE_MS);
  }

  function unbindSimKeys() {
    if (!simKeyFn) return;
    window.removeEventListener('keydown', simKeyFn, true);
    window.removeEventListener('keyup', simKeyFn, true);
    simKeyFn = null;
  }
  function bindSimKeys(n) {
    unbindSimKeys();
    function keyOf(code) {
      if (code === 'Space') return ' ';
      if (/^Arrow/.test(code)) return code;
      if (code === 'Enter') return 'Enter';
      if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
      if (/^Digit\d$/.test(code)) return code.slice(5);
      return code;
    }
    function fwd(i, code, down, shift) {
      var frames = simFrames();
      var f = frames[i];
      if (!f || !f.contentWindow) return;
      try {
        f.contentWindow.postMessage({ gl: 'sim', t: 'key', down: down, code: code, key: keyOf(code), which: code === 'Space' ? 32 : (code === 'Enter' ? 13 : 0), shift: shift }, '*');
      } catch (e) { }
    }
    simKeyFn = function (e) {
      if (!multi || multi.kind !== 'simul') return;
      var code = e.code;
      if (!code) return;
      var used = false;
      if (/^(Arrow|Space|Enter|KeyZ|KeyX|KeyC|ShiftLeft|ShiftRight)$/.test(code)) { fwd(0, code, e.type === 'keydown', e.shiftKey); used = true; }
      for (var i = 1; i < multi.n; i++) {
        var m = SIM_KEYMAP[i];
        if (!m) continue;
        if (multi.n >= 3 && i === 1 && (code === 'KeyF' || code === 'KeyG' || code === 'KeyQ' || code === 'KeyE')) continue;
        if (m[code]) { fwd(i, m[code], e.type === 'keydown', e.shiftKey); used = true; }
      }
      if (used) { try { e.preventDefault(); } catch (err) { } }
    };
    window.addEventListener('keydown', simKeyFn, true);
    window.addEventListener('keyup', simKeyFn, true);
  }

  function startSimulSession(n) {
    if (!current) return;
    stopMultiObserve();
    clearMultiOverlay();
    unbindSimKeys();
    if (current.inst && typeof current.inst.destroy === 'function') {
      try { current.inst.destroy(); } catch (e) { }
    }
    current.inst = {};
    stageBody.textContent = '';
    stageBody.classList.add('is-sim');
    multi = {
      def: current.def, n: n, kind: 'simul', mode: 'simul', turn: 0,
      scores: new Array(n).fill(0), over: new Array(n).fill(false),
      live: true, locked: false, turnScore: 0, turnAt: Date.now()
    };
    var grid = document.createElement('div');
    grid.className = 'gl-sim-grid n' + n;
    var html = '';
    for (var i = 0; i < n; i++) {
      html += '<div class="gl-sim-cell" data-slot="' + (i + 1) + '" style="--pc:' + MULTI_COLORS[i] + '">' +
        '<div class="gl-sim-head"><b class="gl-sim-tag">' + MULTI_TAG[i] + '</b>' +
        '<span class="gl-sim-sv" id="glSimScore' + (i + 1) + '">0</span>' +
        '<em class="gl-sim-st" id="glSimState' + (i + 1) + '">준비</em>' +
        '<button class="gl-sim-go" type="button" data-slot="' + (i + 1) + '" title="이 화면 시작" aria-label="' + MULTI_TAG[i] + ' 화면 시작">▶</button></div>' +
        '<iframe class="gl-sim-frame" id="glSimFrame' + (i + 1) + '" title="' + MULTI_TAG[i] + ' ' + esc(current.def.title || '') + '"' +
        ' src="embed.html?slot=' + (i + 1) + '&n=' + n + '&mute=' + (i === 0 ? '0' : '1') + '&best=' + getBest(current.def.id) + '&game=' + encodeURIComponent(current.def.id) + '&v=' + VERSION + '"' +
        ' allow="autoplay; fullscreen" loading="eager"></iframe>' +
        '</div>';
    }
    if (n === 3) {
      html += '<div class="gl-sim-cell is-hud"><div class="gl-sim-hud"><p>실시간 순위</p><div id="glSimRank"></div><small>모두 끝나면 자동 정산</small></div></div>';
    }
    grid.innerHTML = html;
    stageBody.appendChild(grid);
    grid.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.gl-sim-go') : null;
      if (!b) return;
      SFX.tap();
      var idx = (Number(b.dataset.slot) || 1) - 1;
      var fr = simFrames()[idx];
      if (fr) { try { fr.contentWindow.postMessage({ gl: 'sim', t: 'autostart' }, '*'); } catch (err) { } }
    });
    bindSimMessages();
    bindSimKeys(n);
    if (n === 3) renderSimRank();
    layoutSim();
    requestAnimationFrame(layoutSim);
    setTimeout(layoutSim, 260);
    syncMultiBar(current.def);
    refreshPauseBtn();
    showSimCountdown(3);
    try { SFX.count(false); } catch (e) { }
  }

  /* ---------------- 2인 네이티브 맞대결(duo) ---------------- */
  var duoObs = null;
  var duoScanT = null;
  var DUO_WIN_P1 = /(흑돌|백|시안|플레이어\s*1|P1)/;
  var DUO_WIN_P2 = /(백돌|흑|핑크|마젠타|플레이어\s*2|P2)/;

  function stopDuoObserve() {
    if (duoObs) { try { duoObs.disconnect(); } catch (e) { } duoObs = null; }
    if (duoScanT) { clearTimeout(duoScanT); duoScanT = null; }
  }
  function startDuoObserve() {
    stopDuoObserve();
    if (!stageBody || !window.MutationObserver) return;
    duoObs = new MutationObserver(function () {
      if (duoScanT) clearTimeout(duoScanT);
      duoScanT = setTimeout(scanDuoResult, 240);
    });
    duoObs.observe(stageBody, { childList: true, subtree: true });
  }
  function scanDuoResult() {
    if (!multi || multi.kind !== 'duo' || multi.locked) return;
    if (Date.now() - (multi.turnAt || 0) < 1200) return;
    var nodes = stageBody.querySelectorAll('.gm-overlay, .gm-result-card');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) continue;
      var txt = el.textContent || '';
      if (!MULTI_RETRY_RE.test(txt)) continue;
      var win = -1;
      if (/무승부|DRAW/i.test(txt) || /비겼/.test(txt)) win = -1;
      else if (/승리/.test(txt)) {
        var head = (el.querySelector('.gm-result-title, h3') || el).textContent || txt;
        if (DUO_WIN_P2.test(head)) win = 1;
        else if (DUO_WIN_P1.test(head)) win = 0;
      }
      multi.locked = true;
      showDuelResult(win);
      return;
    }
  }
  function showDuelResult(win) {
    if (!multi) return;
    stopDuoObserve();
    multi.live = false;
    var title = win === 0 ? ('🏆 ' + MULTI_TAG[0] + ' 승리!') : (win === 1 ? ('🏆 ' + MULTI_TAG[1] + ' 승리!') : '🤝 대결 종료');
    var rowsHtml = [0, 1].map(function (i) {
      var res = win === -1 ? '무승부' : (i === win ? '승리 🏆' : '패배');
      return '<div class="gl-multi-rank" style="--mc:' + MULTI_COLORS[i] + '">' +
        '<span class="gl-multi-medal">' + (i === win ? '🥇' : (win === -1 ? '🤝' : '🥈')) + '</span>' +
        '<span class="gl-multi-who">' + MULTI_TAG[i] + '</span>' +
        '<span class="gl-multi-score">' + res + '</span>' +
        '<span class="gl-multi-coin">+12🪙</span></div>';
    }).join('');
    var ov = showMultiOverlay(
      '<div class="gl-multi-card is-result">' +
        '<p class="gl-multi-k">👥 2인 로컬 맞대결</p>' +
        '<h3 class="gl-multi-h">' + title + '</h3>' +
        '<div class="gl-multi-ranks">' + rowsHtml + '</div>' +
        '<p class="gl-multi-sub">참여 코인 +24🪙 지급 완료</p>' +
        '<div class="gl-multi-btns">' +
          '<button class="gl-multi-btn" type="button" data-act="again">🔁 다시 대결</button>' +
          '<button class="gl-multi-btn is-ghost" type="button" data-act="portal">← 포털로</button>' +
        '</div>' +
      '</div>');
    try { addCoins(24, '2인 맞대결 참여'); } catch (e) { }
    try { SFX.win(); } catch (e) { }
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      SFX.tap();
      if (b.dataset.act === 'portal') { location.hash = '#/'; return; }
      startDuoSession();
    });
    syncMultiBar(multi.def);
  }
  function startDuoSession() {
    if (!current) return;
    stopMultiObserve();
    stopDuoObserve();
    clearMultiOverlay();
    unbindSimKeys();
    stageBody.textContent = '';
    stageBody.classList.remove('is-sim');
    multi = {
      def: current.def, n: 2, kind: 'duo', mode: 'simul', turn: 0,
      scores: [0, 0], over: [false, false], live: true, locked: false,
      turnScore: 0, turnAt: Date.now()
    };
    rebuildInstance();
    syncMultiBar(current.def);
    startDuoObserve();
    setTimeout(function () {
      if (!multi || multi.kind !== 'duo' || multi.locked) return;
      var b = stageBody.querySelector('[data-val="duo"],[data-mode="duo"]');
      if (b && !b.classList.contains('is-on')) { try { b.click(); } catch (e) { } }
    }, 110);
    try { SFX.count(false); } catch (e) { }
  }

  function rankOfScores(scores) {
    var rows = scores.map(function (s, i) { return { i: i, s: Math.round(Number(s) || 0) }; });
    rows.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
    return rows;
  }

  function showMultiResult() {
    if (!multi) return;
    stopMultiObserve();
    var rows = rankOfScores(multi.scores);
    multi.locked = true;
    multi.live = false;
    var medals = ['🥇', '🥈', '🥉', '4️⃣'];
    var total = 0;
    var rowsHtml = rows.map(function (r, k) {
      var coin = MULTI_COIN[Math.min(k, MULTI_COIN.length - 1)];
      total += coin;
      return '<div class="gl-multi-rank" style="--mc:' + MULTI_COLORS[r.i % 4] + '">' +
        '<span class="gl-multi-medal">' + medals[Math.min(k, 3)] + '</span>' +
        '<span class="gl-multi-who">' + MULTI_TAG[r.i] + '</span>' +
        '<span class="gl-multi-score">' + U.num(r.s) + '점</span>' +
        '<span class="gl-multi-coin">+' + coin + '🪙</span>' +
        '</div>';
    }).join('');
    var tie = rows.length > 1 && rows[0].s === rows[1].s;
    var title = tie ? '🤝 동점! 공동 1위' : ('🏆 ' + MULTI_TAG[rows[0].i] + ' 우승!');
    var kick = multi.kind === 'simul' ? ('⚡ 동시 대전 최종 결과 · ' + multi.n + '인')
      : (multi.kind === 'same-screen' ? ('⚡ 한 화면 동시 대전 · ' + multi.n + '인')
        : ('👥 로컬 멀티 최종 결과 · ' + multi.n + '인'));
    var ov = showMultiOverlay(
      '<div class="gl-multi-card is-result">' +
        '<p class="gl-multi-k">' + kick + '</p>' +
        '<h3 class="gl-multi-h">' + title + '</h3>' +
        '<div class="gl-multi-ranks">' + rowsHtml + '</div>' +
        '<p class="gl-multi-sub">참여 코인 +' + total + '🪙 지급 완료</p>' +
        '<div class="gl-multi-btns">' +
          '<button class="gl-multi-btn" type="button" data-act="again">🔁 다시 대결</button>' +
          '<button class="gl-multi-btn is-ghost" type="button" data-act="portal">← 포털로</button>' +
        '</div>' +
      '</div>');
    try { addCoins(total, '로컬 멀티 참여'); } catch (e) { }
    try { SFX.win(); } catch (e) { }
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      SFX.tap();
      if (b.dataset.act === 'portal') { location.hash = '#/'; return; }
      var n = multi ? multi.n : 2;
      var kind = multi ? multi.kind : 'relay';
      if (kind === 'simul') startSimulSession(n);
      else if (kind === 'duo') startDuoSession();
      else if (kind === 'same-screen') startSameScreenSession(n);
      else startRelaySession(n);
    });
    syncMultiBar(multi.def);
  }

  function finishSameScreen(scores) {
    if (!multi || multi.kind !== 'same-screen') return;
    var out = new Array(multi.n);
    for (var i = 0; i < multi.n; i++) out[i] = Math.max(0, Math.round(Number(scores && scores[i]) || 0));
    multi.scores = out;
    showMultiResult();
  }

  function applyMultiMode(n, forceMode) {
    if (!current) return;
    var def = current.def;
    var mm = multiMeta(def.id);
    n = Math.max(1, Math.min(mm.max, Number(n) || 1));
    var mode = forceMode || (multi ? multi.mode : state.multiMode) || 'simul';
    if (multi && multi.n === n && multi.mode === mode) { syncMultiBar(def); return; }
    stopMultiObserve();
    stopDuoObserve();
    clearMultiOverlay();
    unbindSimKeys();
    stageBody.classList.remove('is-sim');
    if (n === 1) {
      multi = null;
      rebuildInstance();
      syncMultiBar(def);
      return;
    }
    mode = (mode === 'relay') ? 'relay' : 'simul';
    state.multiMode = mode;
    save();
    if (mode === 'relay') { startRelaySession(n); return; }
    if (mm.kind === 'same-screen') { startSameScreenSession(n); return; }
    if (mm.kind === 'versus' && MULTI_DUO_IDS[def.id] && n === 2) { startDuoSession(); return; }
    startSimulSession(n);
  }

  function endMultiSession() {
    stopMultiObserve();
    stopDuoObserve();
    unbindSimKeys();
    clearMultiOverlay();
    if (stageBody) stageBody.classList.remove('is-sim');
    multi = null;
  }

  function makeApi(def) {
    /* v3.9 — 한 판 코인 상한 40을 포털에서도 강제 (게임이 빠뜨려도 경제가 안 틀어지게) */
    var sessionCoins = 0;
    var api = {
      gameId: def.id,
      version: VERSION,
      el: stageBody,
      sfx: SFX,
      fx: FX,
      U: U,
      toast: toast,
      addCoins: function (n, label) {
        var room = 40 - sessionCoins;
        var want = Math.round(n || 0);
        if (want > 0 && room <= 0) return;
        var give = want > 0 ? Math.min(want, room) : want;
        if (want > 0) sessionCoins += give;
        addCoins(give, label);
      },
      addPlay: function () { addPlay(def.id); },
      getBest: function () { return getBest(def.id); },
      setBest: function (v) { return setBest(def.id, v); },
      bestLabel: function (v) { return def.best(v); },
      back: function () { location.hash = '#/'; },
      exit: function () { location.hash = '#/'; },
      close: function () { location.hash = '#/'; },
      setPauseHandler: function (fn) { pauseHandler = (typeof fn === 'function') ? fn : null; }
    };
    /* v4.9 · 로컬 멀티 계약 */
    var portalSetBest = api.setBest;
    api.multiPlayers = multi ? multi.n : 1;
    api.multiKind = multi ? multi.kind : null;
    api.onMultiFinish = function (scores) { finishSameScreen(scores); };
    api.setBest = function (v) {
      if (multi && multi.kind === 'relay') relayNoteScore(v);
      if (multi && multi.kind === 'duo') return Math.max(0, Math.round(Number(v) || 0));
      return portalSetBest(v);
    };
    try {
      Object.defineProperty(api, 'paused',{ get: function () { return gamePaused; }, enumerable: true });
      Object.defineProperty(api, 'soundOn', { get: function () { return state.sound !== false; }, enumerable: true });
      Object.defineProperty(api, 'best', { get: function () { return getBest(def.id); }, enumerable: true });
    } catch (e) { /* 구형 브라우저 */ }
    return api;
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
    if (panelOpen) closePanel();
    closeGame();
    SFX.unlock();
    SFX.tap();
    stageBody.textContent = '';
    setStageTitle(def);
    stage.hidden = false;
    app.classList.add('is-hidden');
    document.body.classList.add('gl-lock');
    if (fromHub) { try { window.scrollTo(0, 0); } catch (e) { } }
    endMultiSession();
    current = { def: def, inst: null };
    syncMultiBar(def);
    rebuildInstance();
    if (location.hash !== '#/' + id) {
      routeLock = true;
      location.hash = '#/' + id;
      setTimeout(function () { routeLock = false; }, 0);
    }
  }

  function closeGame() {
    if (!current) return;
    endMultiSession();
    try { if (current.inst && typeof current.inst.destroy === 'function') current.inst.destroy(); } catch (e) { console.warn(e); }
    current = null;
    resetPauseState();
    stage.hidden = true;
    stageBody.textContent = '';
    app.classList.remove('is-hidden');
    document.body.classList.remove('gl-lock');
    syncMultiBar(null);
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
    '<h4>v6.3 — ⚓🍔 신작 2종 · 104종 → 106종! (네온 배틀쉽: 사이버 함대 격전 · 네온 버거 러시: 사이버 키친)</h4>' +
    '<ul>' +
    '<li>⚓ <b>네온 배틀쉽: 사이버 함대 격전</b> — 8x8 네온 레이더 격자에 <b>5척 함대(항공모함 4칸·전함 3칸·순양함 3칸·구축함 2칸·초계정 2칸)</b>를 배치하고 <b>스마트 헌터-타겟 AI</b>(명중 시 인접 4방향 추적 · 라인 추론 · 체커보드 탐색)와 포격전을 벌이는 전략 해전. <b>랜덤 배치 버튼으로 1초 만에 출격</b>하고, 함선 탭 회전·격자 직접 배치로 함대를 다듬을 수 있습니다. <b>명중하면 연속 사격(한 번 더)</b>, <b>3연속 명중 → ⚓ SONAR LOCK FEVER</b> = 다음 포격이 <b>3x1 광역 소나 빔 + 점수 x2</b>(10초)! <b>레이더 스캔</b>은 3x3 함정 반응을 탐지하고 스테이지마다 1회 충전(최대 3). 적 함대 5척을 모두 격침하면 <b>해역 제압 → 다음 해역</b>, 내 함대가 전멸하면 결과 카드</li>' +
    '<li>🍔 <b>네온 버거 러시: 사이버 키친</b> — 손님 주문표(<b>아래번 → 패티 → 치즈 → 양상추 → 토마토 → 소스 → 윗번</b>)를 보고 하단 <b>7종 재료 대형 버튼</b>을 순서대로 탭해 버거를 완성·서빙하는 하이퍼 키친 러시. <b>1~7 키 + Space 서빙</b>까지 지원하고, <b>실수하면 잘못된 재료가 쌓이며 하트 -1 · 콤보 리셋 → 버리기(Backspace)</b>로 비워야 합니다. 손님 <b>인내심 링</b>이 0이 되면 하트 -1, <b>제한시간 90초(서빙마다 +2.5초)</b>·하트 3개. 빠른 서빙은 <b>PERFECT</b> 판정과 팁 보너스, <b>5연속 퍼펙트 → 👨‍🍳 CHEF RUSH FEVER 6초</b> = <b>점수 x2 + 황금 버거 1탭 완성 + 네온 불꽃</b></li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 106종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v6.3 2종에만(던전 마이너 · 파이프 커넥트 해제) · 허브 <b>106종</b> 갱신 · 히어로 대표작은 ⚓ 네온 배틀쉽(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 106종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·🏁 전원 정산·최종 순위표, 릴레이 순차 진행, 106종 destroy() 누수 0건 전수 점검, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v6.2 — ⛏🔌 신작 2종 · 102종 → 104종! (네온 던전 마이너: 지하 채굴 · 네온 파이프 커넥트: 에너지 루프)</h4>' +
    '<ul>' +
    '<li>⛏ <b>네온 던전 마이너: 지하 채굴</b> — 네온 지하 광산을 파 내려가 광물(시안 쿼츠 · 에메랄드 · 루비 · 골드 · 다이아)을 캐고 <b>지상 기지로 귀환해 판매</b>하는 채굴 방치·액션. 하단 <b>D패드(꾹 누르면 연속 굴착)</b> · <b>화면 스와이프</b> · <b>WASD/화살표</b>를 모두 지원하고, 상단 <b>업그레이드 바텀시트</b>에서 <b>드릴 파워 · 연료 탱크 · 수납 가방</b> 3종을 올려 <b>지하 100m 심층</b>에 도전합니다. <b>지뢰는 폭발 · 용암은 통과 불가(하트 3개)</b>, 연속 채굴 <b>8콤보 → ⛏ HYPER DRILL FEVER 6초</b> = <b>암반 일격 파괴 + 점수 ×2 + 네온 파편 폭발</b>. 기지에 서 있으면 채굴 드론이 최고 심도에 비례해 <b>자동 수익(방치)</b>, 시장 등락 · 심도 마일스톤 보너스 · 30m 단위 심도 눈금</li>' +
    '<li>🔌 <b>네온 파이프 커넥트: 에너지 루프</b> — <b>발전기(START) → 리액터(END)</b>까지 네온 도관(직선 · ㄱ자 · T자 · 십자)을 <b>탭으로 90° 회전</b>시켜 전력을 잇는 <b>24 스테이지 퍼즐</b>. 모든 스테이지의 정답 경로를 <b>생성 단계 BFS 검증</b>(정답 회전 통전 · 조각 맞물림 · 초기 미완성)으로 확인했습니다. <b>플라즈마 게이지가 차기 전에 연결 → FLOW NOW!</b> 남은 게이지 보너스, <b>보너스 코어 노드 통전 → ⚡ OVERCLOCK FEVER 8초</b>(점수 ×2 + 전격 스파크). <b>힌트 3회 · 스테이지 리셋 · 무제한 연습 모드</b>, 제한시간 종료 시 결과 카드, 실시간 통전 도관 네온 글로우</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 104종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v6.2 2종에만(아스테로이드 · 솔리테어 해제) · 허브 <b>104종</b> 갱신 · 히어로 대표작은 ⛏ 네온 던전 마이너(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 104종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·🏁 전원 정산·최종 순위표, 릴레이 순차 진행, 104종 destroy() 누수 0건 전수 점검, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v6.1 — 🛸🃏 신작 2종 · 100종 → 102종! (네온 아스테로이드: 하이퍼 웨이브 · 네온 솔리테어: 사이버 클론다이크)</h4>' +
    '<ul>' +
    '<li>🛸 <b>네온 아스테로이드: 하이퍼 웨이브</b> — 360도 관성 회전 + 추진력 네온 우주선으로 거대 소행성을 <b>대 → 중 → 소 3단 분열</b>시키는 아케이드 슈터. <b>좌측 가상 조이스틱(방향 + 추진)</b> · <b>화면 드래그 조향</b> · <b>우측 대형 FIRE(꾹 누르면 연사)</b> · <b>⚡ HYPERSPACE 긴급 워프</b> · <b>WASD/화살표 + Space + Shift</b> 전부 지원. 사방으로 이어지는 우주에서 매 <b>3웨이브마다 난입하는 UFO 보스</b>(조준 사격 · 격추 시 하트 보너스), <b>하트 3개 + 2초 무적 리스폰</b>. <b>10연속 격파 → ⚡ NOVA OVERDRIVE 6초</b> = <b>관통 3갈래 플라즈마 빔 + 무적 실드 + 점수 ×2</b>, WebAudio 레이저·폭발·워프 사운드</li>' +
    '<li>🃏 <b>네온 솔리테어: 사이버 클론다이크</b> — <b>7열 태블로 + 4 파운데이션 + 스톡/웨이스트</b> 정통 클론다이크. 모바일에서도 한눈에 들어오는 선명한 벡터 카드·수트. 카드를 탭하면 <b>파운데이션 우선 원탭 자동 이동</b>, 스택은 <b>그대로 드래그</b>해 원하는 열에. <b>UNDO · HINT · AUTO FINISH</b> 버튼으로 쾌적한 손맛. 파운데이션에 <b>연속 4장</b>을 올리면 <b>👑 ROYAL CASCADE FEVER 8초</b>(점수 ×2 + 네온 카드 트레일), 클리어 시 <b>시간·이동 효율 보너스</b>와 결과 카드(막히면 NO MOVES LEFT)</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 102종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v6.1 2종에만(타이코·주얼 크러시 해제) · 허브 <b>102종</b> 갱신 · 히어로 대표작은 🛸 네온 아스테로이드(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 102종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·🏁 전원 정산·최종 순위표, 릴레이 순차 진행, 102종 destroy() 누수 0건 전수 점검, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v6.0 — 🥁💎 신작 2종 · 98종 → 100종 대돌파! (네온 타이코 드럼: 마츠리 비트 · 네온 주얼 크러시: 하이퍼 매치3)</h4>' +
    '<ul>' +
    '<li>🥁 <b>네온 타이코 드럼: 마츠리 비트</b> — 마츠리 밤의 네온 북을 두드리는 <b>횡스크롤 2버튼 리듬 액션</b>. 하단 <b>대형 터치 패드 좌 DON(빨강 · 중앙 타격) · 우 KAT(파랑 · 테두리 타격)</b>과 <b>D/F · J/K 키보드</b>를 동시에 지원합니다. 노트는 <b>일반 돈/카츠</b>, 양쪽 어느 버튼이든 통하는 <b>대형 황금 노트</b>, 지나가는 동안 <b>폭풍 연타 + 불꽃 파티클</b>이 터지는 <b>드럼롤 연타 노트</b> 3계열. <b>3곡 스테이지(BPM 110 → 135 → 160)</b> 자동 진행, <b>PERFECT / GOOD / MISS</b> 판정 · 콤보 배수 · 라이프/게이지 클리어·게임오버, 그리고 <b>15콤보 → 🎆 MATSURI FEVER 6초</b>(황금 레인 + 점수 ×2 + 폭죽 배경)!</li>' +
    '<li>💎 <b>네온 주얼 크러시: 하이퍼 매치3</b> — <b>8×8 네온 보드</b>에서 <b>스와이프(또는 탭-탭)</b>로 인접 보석을 교환해 3개 이상 매치·연쇄(Cascade)를 터뜨리는 정통 매치3 퍼즐. <b>4개 일자 → ⚡ 라인 블래스트</b>(그 줄 전체 폭파), <b>L/T자 5개 → 💥 네온 밤</b>(3×3 폭발), <b>5개 일자 → 🌈 프리즘 코어</b>(같은 색 보석 전체 소거) 특수 보석 생성. <b>유효 수 자동 감지 — 막히면 자동 셔플</b>, <b>스테이지 목표 점수 + 남은 이동 횟수</b> 시스템, <b>5연쇄 이상 또는 특수 보석 3연쇄 → 💎 HYPER CASCADE FEVER 8초</b>(점수 ×2 + 네온 충격파). 짧은 스와이프도 즉시 인식하는 감도 · 선택 하이라이트 · 60fps 낙하/폭파 트윈 애니메이션</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 100종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v6.0 2종에만 · <b>100종 대돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🥁 네온 타이코 드럼(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 100종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·🏁 전원 정산·최종 순위표, 릴레이 순차 진행, 100종 destroy() 누수 0건 전수 점검, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.9 — 🐍🔷 신작 2종 · 96종 → 98종! (네온 슬리더 워즈: 크라운 배틀 · 네온 헥사 퍼즐: 트리플 라인)</h4>' +
    '<ul>' +
    '<li>🐍 <b>네온 슬리더 워즈: 크라운 배틀</b> — <b>360도 자유 조향</b> 네온 뱀 서바이벌 아레나. 화면 <b>드래그 · 하단 가상 조이스틱 · ←→/A·D</b>로 부드럽게 선회하고, <b>⚡ BOOST</b>(길이 일부를 태워 고속 질주)로 <b>6대의 스마트 AI 뱀</b>(오브 사냥 · 플레이어 진로 차단 · 왕관 경쟁) 앞을 가로막아 내 몸통·벽에 부딪히게 만들면 <b>화려한 대량 네온 오브</b>로 폭발합니다. 먹이를 먹을수록 몸이 길어지고 점수가 오르며, 주기적으로 등장하는 <b>👑 왕관 오브</b>를 흡수하면 <b>KING FEVER 6초</b> — <b>자석 흡수 반경 2.5배 + 점수 2배 + 적 몸통 정면 충돌 무적</b>! <b>하트 3개</b>(벽·적 몸통 충돌 시 1개 차감 후 <b>2초 무적 리스폰</b>, 0이면 게임 오버), 실시간 <b>길이 · 격파 수 · 순위 HUD</b></li>' +
    '<li>🔷 <b>네온 헥사 퍼즐: 트리플 라인</b> — <b>37칸 육각 벌집 보드</b>(한 변 4 헥사 그리드)에 <b>3개의 네온 폴리헥스 블록</b>을 <b>드래그 앤 드롭</b>(손가락에 가려지지 않게 블록이 위쪽에 떠서 따라오는 <b>터치 오프셋 보정</b> + <b>고스트 프리뷰</b>)으로 배치하는 퍼즐. <b>가로 · 60° 대각선 · 120° 대각선</b> 세 축 중 어느 방향이든 한 줄을 꽉 채우면 <b>레이저 빔</b>이 지나가며 줄이 소거됩니다. 동시 <b>2줄 이상</b> 또는 <b>3연속 콤보</b> 소거 시 <b>💎 PRISM FEVER 10초</b>(점수 2배 + 보너스 <b>💣 폭탄</b> · <b>🌈 와일드 싱글 헥스</b> 지급). <b>20개 스테이지 진행형</b>(스테이지 목표 줄 달성 시 다음 스테이지 + 상위 스테이지는 <b>고정 크리스탈 장애물 셀</b>), 보드에 남은 3개 블록 중 어느 것도 놓을 곳이 없으면 게임 오버</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 98종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.9 2종에만 · <b>98종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🐍 네온 슬리더 워즈(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 98종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·🏁 전원 정산·최종 순위표, 릴레이 순차 진행, 98종 destroy()/pause/resume 전수 점검, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.8 — ⚡🎨 신작 2종 · 94종 → 96종! (네온 라이트 사이클: 트론 배틀 · 네온 플러드 필: 컬러 정복)</h4>' +
    '<ul>' +
    '<li>⚡ <b>네온 라이트 사이클: 트론 배틀</b> — 눈부신 네온 레이저 궤적을 남기며 질주하는 <b>라이트 사이클 아레나 배틀</b>. <b>3대의 스마트 AI 라이벌</b>이 <b>전방 위험 회피 + 상대 진로 차단</b>으로 나를 가로막고, 서로의 궤적·벽·장애물에 부딪히면 격파됩니다. <b>스와이프 + 하단 4방향 D-패드 + 방향키</b>(180도 즉각 역주행 자폭 방지 가드)에 <b>⚡ BOOST 일시 가속</b>(게이지 소모)까지. 맵의 <b>⚡ 에너지 코어</b>를 먹으면 <b>HYPER PHASE FEVER 6초</b> — <b>점수 2배 + 적 궤적 통과 무적</b>! 생존 시간 + AI 격파 보너스 + 라운드 클리어 보너스, 라운드마다 <b>AI 속도 상승 · 장애물 블록 추가</b>(무한 라운드 15+), <b>40초 뒤 아레나가 조여오는 SUDDEN DEATH</b>, 하트 3개(충돌 시 라운드 재시작 → 0이면 게임 오버)</li>' +
    '<li>🎨 <b>네온 플러드 필: 컬러 정복</b> — 좌상단 <b>(0,0)</b>에서 시작해 <b>6가지 네온 컬러 팔레트</b>를 탭하며 보드 전체를 <b>단 하나의 색</b>으로 물들이는 전략 컬러 퍼즐(Flood-It). 색을 바꿀 때마다 연결된 영역이 <b>대각선 물결 파동</b>으로 번지며 흡수한 칸만큼 점수를 획득! 한 번에 <b>12칸 이상 대량 흡수 → 🔥 PRISM SURGE FEVER</b>(점수 2배 · 보너스 턴 +1). <b>6×6 튜토리얼 → 8×8 → 10×10 → 12×12 → 14×14, 20개 스테이지</b>(상위 스테이지는 <b>고정 블랙 미러 장애물 셀</b>), 제한 턴은 보드마다 <b>그리디 솔버로 최소 해를 검증</b>해 산정(항상 풀 수 있음) · 남은 턴 보너스 · 턴 소진 시 게임 오버. 현재 색 버튼은 <b>NOW</b>로 비활성 표시, 각 색에 <b>심볼(●▲■◆★✚)</b> ON/OFF 토글로 색약 시인성 확보</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 96종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.8 2종에만 · <b>96종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 ⚡ 네온 라이트 사이클(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 96종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·최종 순위표, 96종 destroy()/pause/resume 전수 점검, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.7 — 🚀🎲 신작 2종 · 92종 → 94종! (네온 미사일 커맨드: 돔 디펜스 · 네온 야추 다이스: 5주사위 잭팟)</h4>' +
    '<ul>' +
    '<li>🚀 <b>네온 미사일 커맨드: 돔 디펜스</b> — 하단 <b>6개 네온 사이버 시티 + 3개 요격 기지</b>를 지키는 클래식 미사일 커맨드. 하늘을 탭/클릭하면 <b>가장 가까운 잔탄 기지</b>에서 요격 미사일이 발사되어 목표 좌표에 <b>확장되는 네온 플라즈마 충격파</b>를 터뜨립니다. 적 탄두 4종 — <b>일반 탄도 · 공중 분열 MIRV · 충격파를 살짝 회피하는 스마트 펄스 · 상공을 가로질러 투하하는 스텔스 폭격기</b>. <b>12연속 요격 → ⚡ AEGIS OVERDRIVE FEVER 8초</b>(충격파 1.45배 · 점수 2배 · 기지 장전 가속), 웨이브 종료 시 <b>남은 도시 ×100 + 요격탄 ×15</b> 보너스, <b>3웨이브마다 도시 1개 복구</b>, 6개 도시 전멸 시 게임 오버. 방향키+Space 조준 사격도 지원</li>' +
    '<li>🎲 <b>네온 야추 다이스: 5주사위 잭팟</b> — 5개의 네온 주사위를 <b>턴당 최대 3번</b> 굴려 <b>12칸 점수판</b>을 채우는 정통 야추. 주사위 탭으로 <b>HOLD(잠금)</b>, 아직 비어 있는 <b>모든 칸에 현재 주사위 기준 예상 점수를 실시간 미리보기</b>(0점 vs 고득점 직관 구분 · 최고점 칸 골드 하이라이트). 상단 6종(1~6 눈 합계 · <b>63점 이상 +35</b>) + 하단 6종(<b>초이스 · 포카드 · 풀하우스 · 스몰 스트레이트 15 · 라지 스트레이트 30 · 야추 50</b>). 스페셜 족보 달성 시 <b>🔥 LUCKY ROLL FEVER</b> — 다음 턴 획득 점수 <b>×1.5</b> + 네온 골드 오라. 12턴 완료 시 최종 점수와 상단 보너스를 정산합니다</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 94종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.7 2종에만 · <b>94종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🚀 네온 미사일 커맨드(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 94종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·최종 순위표, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.6 — 🧩🐸 신작 2종 · 90종 → 92종! (네온 네모로직: 픽셀 아트 · 네온 사이버 프로거: 하이퍼 횡단)</h4>' +
    '<ul>' +
    '<li>🧩 <b>네온 네모로직: 픽셀 아트</b> — 상단·좌측 숫자 힌트(연속 칸 수)를 보고 격자를 채워 숨은 네온 픽셀 아트를 완성하는 노노그램(네모로직). <b>드래그 연속 칠하기/지우기</b>, <b>[■ 채우기 | ✕ 체크] 모드 토글</b>, <b>💡 힌트 ×3</b>(정답 1칸 공개), <b>🔗 자동 X</b>(완성된 줄의 빈 칸 자동 표시) 옵션. 완성된 행/열의 숫자 힌트는 <b>자동으로 흐려지고</b>, 모순이 생긴 줄은 붉게 경고합니다. 오답 칸을 칠하면 <b>하트 -1</b>(하트 3개)과 실수 펄스, <b>8칸 연속 무실수 → 🔥 PIXEL FEVER 10초</b>(점수 2배 · 네온 오라). <b>23개 픽셀 아트 스테이지</b>(5×5 튜토리얼 → 8×8 → 10×10: 하트·로켓·왕관·고양이·유령·다이아·번개·검·음표·해골·버섯·열쇠·물고기·꽃·우산·모래시계·별·에일리언·로봇·대형 하트·물약·대형 왕관) — <b>23개 전부 유일해 검증</b>(파이썬 DFS) · 클리어 시 컬러 도트 아트가 빛나며 완성</li>' +
    '<li>🐸 <b>네온 사이버 프로거: 하이퍼 횡단</b> — 사이버 네온 고속도로(<b>호버카 · 스피드 바이크 · 트럭</b>)와 플라즈마 강(<b>움직이는 에너지 통나무 · 잠수하는 거북이 발판</b>)을 건너 상단 <b>5개 도킹 베이</b>를 모두 채우는 아케이드 횡단. <b>스와이프 + 하단 4방향 D-패드 + 방향키</b>, 부드러운 점프 보간과 착지 파동. 통나무 위에서는 <b>통나무 속도로 함께 이동</b>하고, 화면 밖 이탈·차 충돌·물 빠짐은 <b>하트 -1</b>(하트 3개). <b>💎 네온 젬 · 전진 콤보 · 베이 보너스</b>, <b>3연속 무피격 도킹 → ⚡ TURBO HOP FEVER 8초</b>(점수 2배 · 무적 실드 1회 · 네온 잔상). 5개 베이를 채우면 <b>다음 섹터</b>로 속도·패턴 상향(8섹터)</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 92종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.6 2종에만 · <b>92종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🧩 네온 네모로직(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 92종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·최종 순위표, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.5 — 🃏👻 신작 2종 · 88종 → 90종 돌파! (네온 트라이픽스: 피라미드 카드 · 네온 팩러너: 사이버 미로)</h4>' +
    '<ul>' +
    '<li>🃏 <b>네온 트라이픽스: 피라미드 카드</b> — 세 개의 네온 피라미드 <b>28장 + 스톡 24장</b>으로 즐기는 스피드 트라이픽스 솔리테어. 웨이스트 맨 위 카드와 숫자가 <b>±1(A↔K 순환)</b>인 열린 카드를 탭하면 카드가 <b>포물선</b>을 그리며 날아갑니다. 연속 제거 <b>스트릭 ×1.5~×3.0</b>, <b>5연속 → 🔥 ROYAL FEVER 10초</b>(점수 2배 · 전 카드 와일드 · 황금 네온 오라). <b>🌟 와일드 카드 · 🔄 덱 리필/힌트</b>, 피크(Peak) 클리어 <b>+1,500점 & +15초 턴 보너스</b>. <b>24개 피라미드 포메이션</b>과 180초 아케이드 타이머</li>' +
    '<li>👻 <b>네온 팩러너: 사이버 미로</b> — 네온 사이버 미로에서 도트를 먹으며 <b>4마리 네온 고스트</b>를 따돌리고 역전 격추하는 아케이드 미로 액션. 스와이프 + 하단 <b>4방향 D-패드</b> + 방향키, <b>코너 턴 버퍼링(선입력)</b>으로 모바일에서도 꺾임이 부드럽습니다. <b>⚡ 파워 펠릿 7초 취약</b> → 연속 격추 <b>200→400→800→1,600점</b> 콤보, <b>3마리 이상 격추 또는 45초 내 클리어 → 🔥 HYPER CHOMP FEVER 8초</b>(속도 부스트 · 점수 2배 · 무적 오라). 도트 전부 수집 시 클리어, <b>스테이지마다 새 미로 · 고스트 가속</b>, 좌우 <b>워프 터널</b>, <b>💠 사이버 칩 +500</b>, 하트 3개</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 90종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.5 2종에만 · <b>90종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🃏 네온 트라이픽스(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 90종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·최종 순위표, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.4 — 🫧👾 신작 2종 · 86종 → 88종! (네온 버블 슈터: 프리즘 팝 · 네온 갤럭시 인베이더: 편대 격추)</h4>' +
    '<ul>' +
    '<li>🫧 <b>네온 버블 슈터: 프리즘 팝</b> — 육각 격자(Hex Grid) 네온 버블 슈터. 드래그로 조준하면 <b>벽 반사 점선 가이드 + 고스트 착탄 미리보기 + 매칭 예고 링</b>이 함께 그려지고, 놓으면 버블이 튀어 나갑니다. 같은 색 3개 이상 연결하면 팝, 연결이 끊긴 공중 버블은 <b>중력 낙하(아발란치 2배)</b>. <b>🌈 프리즘(만능 매칭) · 💣 네온 밤(주변 2칸 폭발) · ⚡ 가로/대각선 레이저</b> 특수 버블, 연속 팝 콤보 배수 <b>최대 ×2.5</b>, <b>4연속 팝 → 🔥 PRISM FEVER 10초</b>(점수 2배 · 2차 반사 조준선 · 다음 버블 프리즘 확률 UP). <b>20개 클리어 스테이지 + 무한 서바이벌</b>(천장 하강 · 경고선 도달 시 게임 오버)</li>' +
    '<li>👾 <b>네온 갤럭시 인베이더: 편대 격추</b> — 클래식 갤러그 감성의 네온 아케이드 슈터. 하단 <b>네온 스타 파이터</b>를 드래그(좌우 키)로 조종하고 레이저는 자동 연사, <b>짧게 톡 치면 부스트 연사</b>. <b>5열×8행 편대</b>(정찰병·방패병·다이빙 공격기·지휘관)가 좌우 진격하고 주기적으로 <b>급강하 다이빙</b>, <b>매 3웨이브마다 🛸 모선(Mothership) 보스전</b>(확산 포격 · 스윕 레이저 · 소형기 소환). 파괴 가능한 <b>네온 방벽 3개</b>, 파워업 4종(트윈·스프레드·쉴드·슬로모), <b>15콤보 → ⚡ HYPER LASER 8초</b>(관통 메가 레이저 · 점수 2배 · 네온 잔상). 하트 3개 · 웨이브 클리어 보너스</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 88종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.4 2종에만 · <b>88종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🫧 네온 버블 슈터(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 88종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·최종 순위표, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.3 — 🎱🛹 신작 2종 · 84종 → 86종! (네온 포켓볼: 8볼 트릭샷 · 네온 스케이트 파크: 하프파이프 트릭)</h4>' +
    '<ul>' +
    '<li>🎱 <b>네온 포켓볼: 8볼 트릭샷</b> — 6포켓 네온 당구대에서 드래그로 조준·장력을 잡고 놓으면 큐가 찔러 나갑니다. 쿠션 반사·공끼리 탄성 충돌·포켓 흡입 판정, 고스트볼+목적구 진행선+쿠션 반사각 <b>가이드 3종</b>. <b>솔리드 100 · 스트라이프 150 · 8볼 300</b>, 연속 포팅 콤보 배수 <b>최대 ×2.5</b>, <b>3연속 포팅 → 🔥 BREAK FEVER 10초</b>(점수 2배 · 가이드 연장 · 네온 오라). 황금 링 트릭볼 +500·샷 +2, 랙 클리어 +1,000·샷 +3. 8볼을 먼저 넣으면 FOUL, 수구를 넣으면 SCRATCH로 샷 -1</li>' +
    '<li>🛹 <b>네온 스케이트 파크: 하프파이프 트릭</b> — 네온 하프파이프에서 좌우 탭·드래그로 펌핑해 고도를 올리고, 립을 넘어 뜨면 <b>킥플립 · 360 스핀 · 인디 그랩 · 립 그라인드</b> 4종 트릭을 버튼·스와이프로 이어 붙입니다. 착지 각도가 파이프 접선과 맞으면 <b>PERFECT LANDING(×1.5)</b>, 틀어지면 <b>WIPE OUT</b>(하트 -1 · 감점). <b>클린 착지 5연속 → ⚡ SICK TRICK FEVER 8초</b>(점수 2배 · 슬로모 에어 · 네온 불꽃). 80초 · 하트 3개</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 86종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.3 2종에만 · <b>86종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🎱 네온 포켓볼(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 86종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·최종 순위표, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.2 — 🏹🌌 신작 2종 · 82종 → 84종! (네온 아처: 바람의 명궁 · 네온 그래비티: 중력 반전 러너)</h4>' +
    '<ul>' +
    '<li>🏹 <b>네온 아처: 바람의 명궁</b> — 궁수에서 드래그해 각도·장력을 잡고 놓으면 포물선으로 날아가는 화살. <b>불스아이 10점 · 링 6/3점 · 황금 과녁 15점</b>, 움직이는 네온 과녁(좌우·상하·원형·대각)과 회전 방해 실드, 라운드마다 거세지는 <b>바람</b>. 불스아이/황금 명중 시 <b>화살 +1</b>, <b>3연속 불스아이 → 🔥 EAGLE EYE FEVER 10초</b>(조준 가이드 연장 + 점수 2배). 화살이 다 떨어지면 종료</li>' +
    '<li>🌌 <b>네온 그래비티: 중력 반전 러너</b> — 탭/스페이스 한 번으로 천장↔바닥 중력을 반전하는 하이퍼 스피드 러너. 레이저 장벽·회전 톱니·움직이는 게이트·<b>중력 이상 존</b>을 돌파하며 코인 콤보를 쌓고, <b>10콤보 → ⚡ WARP OVERDRIVE 4초</b>(무적 돌진 · 장애물 파괴 · 점수 2배). 하트 3개 · 피격 시 무적 1.2초, 초반 10초는 감 잡기 구간</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 84종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.2 2종에만 · <b>84종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🏹 네온 아처(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 84종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·최종 순위표, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.1 — ⚾🐾 신작 2종 · 80종 → 82종! (네온 스트라이크: 홈런 더비 · 네온 펫 아레나: 진화 배틀)</h4>' +
    '<ul>' +
    '<li>⚾ <b>네온 스트라이크: 홈런 더비</b> — 투수의 4구종(직구·커브·슬라이더·포크볼)과 구속 변화를 읽고 홈플레이트 타이밍에 스윙. <b>PERFECT 장타 · GOOD 안타 · FOUL 파울 · STRIKE</b> 판정, 콤보 배수(최대 ×2.8), <b>PERFECT 3연속 → 🔥 GRAND SLAM FEVER 10초(점수 ×2 · 느려진 공 · 판정 폭 확대)</b>. STRIKE 3개면 경기 종료</li>' +
    '<li>🐾 <b>네온 펫 아레나: 진화 배틀</b> — 🍖 먹이 · 🏋 훈련으로 펫을 키워 <b>알 → 베이비 → 네온 비스트 → 사이버 드래곤</b> 3단계 진화. 펫은 자동으로 네온 볼트를 쏘고 아레나 탭으로 추가타. 에너지 100% → <b>⚡ 네온 브레스 · 🛡️ 실드 · 💥 메테오</b> 궁극기 3종. 웨이브마다 강해지는 라이벌, <b>5웨이브마다 보스</b>, 콤보·크리티컬 파티클</li>' +
    '<li>⚡🔄 <b>신작 2종도 동시 대전 + 릴레이</b> — 82종 전부 2~4분할 동시 대전과 차례 릴레이를 그대로 지원. 자동 시작 · 실시간 점수 · 🏁 전원 정산 · 최종 순위표까지 동일하게 동작합니다</li>' +
    '<li>🪟 <b>4분할 시작 카드 다듬기</b> — 390×844 4분할에서 시작 카드가 세로로 눌리거나 버튼이 하단에 걸리지 않도록 슬롯 여백·카드 스크롤·폰트 스케일을 조정(embed.html / embed-core.js)</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v5.1 2종에만 · <b>82종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 ⚾ 네온 스트라이크(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 82종·신작 2종 1인 실플레이, 2인/4인 동시 대전 자동 시작·실시간 점수·최종 순위표, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v5.0 — ⚡ 동시 대전 × 🔄 릴레이 80종 전부! · 레벨 대확장 · 난이도 상향</h4>' +
    '<ul>' +
    '<li>⚡ <b>80종 전 게임 동시 대전</b> — 무대 바에서 <b>2인·3인·4인</b>을 고르면 바로 옆에 <b>[⚡ 동시 대전 | 🔄 릴레이]</b> 토글이 나타납니다. 이제 <b>전 게임을 두 방식 모두</b>로 즐길 수 있어요(마지막 선택은 기억됩니다)</li>' +
    '<li>🪟 <b>진짜 동시 플레이</b> — 게임마다 <b>완전히 격리된 플레이 슬롯</b>(embed.html)을 띄워 2인은 상·하(가로 화면은 좌·우) 2분할, 3·4인은 <b>2×2 그리드</b>로 동시에 달립니다. 전역 변수·키 이벤트·DOM id 충돌이 원천 차단되어 80종 어느 게임이든 안전하게 분할됩니다</li>' +
    '<li>👥 <b>3인은 실시간 순위 HUD</b> — 남는 한 칸에 P1·P2·P3 점수와 ⏳/끝 상태가 실시간으로 갱신됩니다. 각 슬롯 상단에는 <b>P1·P2·P3·P4 배지 + 실시간 점수 + 상태</b></li>' +
    '<li>🔊 <b>사운드 혼선 방지</b> — 소리는 <b>P1 슬롯만</b> 나고 P2~P4는 자동 음소거. 무대 사운드 버튼을 누르면 전 슬롯에 함께 적용됩니다</li>' +
    '<li>🏁 <b>전원 정산</b> — 무대 바의 <b>[🏁 전원 정산]</b>을 누르면 각 슬롯에 현재 점수를 요청해 바로 순위표로. 모든 슬롯이 끝나면(v4.9 자동 감지) 자동으로 순위표에 진입합니다</li>' +
    '<li>⌨️ <b>PC 키보드 분배</b> — P1 방향키·Space, P2 WASD+F/G, P3 IJKL+U/O, P4 TFGH+R/Y. 모바일에서는 각 슬롯을 손가락으로 동시에 조작</li>' +
    '<li>🤝 <b>1:1 종목은 진짜 맞대결</b> — 오목·오델로·체스·배드민턴은 동시 대전을 고르면 게임 자체 <b>2인 로컬 대전 모드</b>로 열리고, 결과 화면에서 승자를 읽어 <b>🥇 승리/패배 카드</b>로 정산합니다. 테니스·탁구·에어하키·복싱·펜싱은 2분할 대결</li>' +
    '<li>🚙🛡️⚡ <b>범퍼카·탱크·리액션</b> — 기존 네이티브 한 화면 아레나는 그대로, 릴레이도 선택 가능</li>' +
    '<li>🧊 <b>아이스 슬라이드 15 → 26 스테이지</b> — 신규 11개 전부 <b>BFS 솔버로 최단 PAR 검증</b>(PAR 9~18). 벽을 세 번 이상 꺾는 미로부터 최종 극지 코어까지</li>' +
    '<li>🔧 <b>네온 매직 파이프 15 → 24 스테이지</b> — 신규 9개 전부 <b>연결 솔버로 정답 배치·스크램블 미해결 검증</b>(PAR 6~29). 5×5부터 8×8 대형 배선판까지</li>' +
    '<li>🔮 <b>프리즘 아카이브 8 → 20 스테이지</b> — 9×9·10×10 대형 격자, 단서 10~12개, 경고 타이머 60초 구간 추가. 엔드게임 3연전</li>' +
    '<li>🧪 <b>네온 앨케미 12 → 20 스테이지</b> — 네온 스타 코어 이후 재결정·공명 과부하·코어 오버클럭 8개 실험 추가</li>' +
    '<li>🧨 <b>네온 봄버 아레나 9 → 20 스테이지</b> — 적 10기·밀도 0.78·AI 1.10까지 치솟는 후반 11개(네온 아마겟돈)</li>' +
    '<li>🌊 <b>네온 디펜스 10 → 20 웨이브</b> — 보스 3기 동시 등장하는 최종 웨이브까지, 웨이브마다 HP 성장 배율 유지</li>' +
    '<li>🏂 <b>하는 맛 난이도 상향</b> — 스노보드 게이트 폭 104px·간격 266px까지 좁아지고 좌우 흔들림 확대, 네온 저글링은 후반 <b>동시 8개·중력 1.5배·폭탄 2.6초</b>, 브레이커는 스테이지마다 공이 빨라지고(스테이지당 +5.5%), 네온 브레이커 웨이브 HP 상한 34·속도 +9</li>' +
    '<li>🛠 <b>전 80종 정책 점검</b> — 구문·1인 실행 에러 0건, destroy 정리 80/80, 최고 기록 보고 80/80. 일시정지가 빠져 있던 <b>에어하키·지뢰찾기·드리프트·파이프·메모리 5종에 일시정지/재개</b>를 추가해 이제 80종 전부 ⏸ 지원</li>' +
    '<li>🏷 <b>허브 배지·필터</b> — 모든 카드의 <b>👥 1~N인</b> 배지 툴팁에 <b>⚡ 동시 + 🔄 릴레이</b> 표기, <b>👥 로컬 멀티 탭</b>은 80종 전체를 보여줍니다</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 동시 2·3·4인 분할·실시간 점수·전원 정산·최종 순위표, 2인 맞대결, 네이티브 4인 아레나, 릴레이 3인, 26·24·20 스테이지 실플레이, 전 80종 1인 에러 0건</li>' +
    '</ul>' +
    '<h4>v4.9 — 👥 80종 전 게임 1~4인 로컬 멀티 대개편! (한 화면 동시 3종 · 차례 릴레이 77종)</h4>' +
    '<ul>' +
    '<li>👥 <b>전 게임 로컬 멀티</b> — 친구·가족과 <b>한 기기에서 최대 4인</b>. 온라인 접속 없이 바로 시작. 게임 성격에 맞춰 <b>1:1 대결 9종은 1~2인</b>, <b>나머지 71종은 1~4인</b>으로 인원을 배정했어요</li>' +
    '<li>🏷 <b>허브 카드 인원 배지</b> — 모든 카드 우하단에 <b>👥 1~4인</b> / <b>👥 1~2인</b> 배지. 한 화면 동시 대전 3종은 <b>골드 배지</b>로 구분합니다</li>' +
    '<li>🔎 <b>👥 로컬 멀티 탭</b> — 기존 `2인 파티` 탭을 확장. 3~4인이 되는 게임 + 파티 게임(71종)만 모아 봅니다</li>' +
    '<li>🎛 <b>무대 상단 인원 칩</b> — 게임을 열면 바로 1인으로 플레이(기존 그대로). 바의 <b>1인· 2인·3인·4인</b> 칩을 누르면 즉시 멀티 세션으로 전환. 게임별 최대 인원까지만 활성화(오목·체스 등은 2인까지)</li>' +
    '<li>🔁 <b>포털 릴레이 대전(77종)</b> — P1(시안)·P2(마젠타)·P3(라임)·P4(골드)가 <b>차례로 한 판씩</b>. 차례 안내 오버레이 → 플레이 → <b>“P1 기록: 000점! 다음은 P2 차례”</b> → 게임을 깔끔하게 새로 시작(destroy → create)</li>' +
    '<li>🏁 <b>차례 끝내기 버튼</b> — 무대 상단 바에 <b>현재 차례 배지(P1 차례 · 1/3)</b>와 <b>[🏁 차례 끝내기]</b>. 방치형·무한 모드처럼 끝이 없는 게임도 언제든 점수 확정하고 넘길 수 있어요</li>' +
    '<li>⚡ <b>자동 점수 감지</b> — 게임이 <code>api.setBest(score)</code>를 부르거나 결과 오버레이(다시·재도전)가 뜨면 그 판 점수를 자동 기록하고 다음 차례로 넘어갑니다</li>' +
    '<li>🏆 <b>최종 순위표</b> — 마지막 플레이어까지 끝나면 <b>1위~4위 순위·점수·참여 코인</b>(1위 +20 · 2위 +12 · 3위 +8 · 4위 +5)과 <b>[🔁 다시 대결]·[← 포털로]</b> 버튼</li>' +
    '<li>🚙 <b>네온 범퍼카 아레나 — 3·4인 동시 배틀</b> — 4코너 스폰 · 플레이어마다 자기 색 스틱(바닥을 끌어 조종, 끝까지 밀면 BOOST) · 키보드 P1 WASD / P2 방향키 / P3 IJKL / P4 TFGH. 먼저 5힛을 넣는 사람이 우승, 서든데스 링은 천천히 축소</li>' +
    '<li>🛡️ <b>네온 탱크 대전 — 3·4인 동시 배틀</b> — 4코너 스폰 · 상·하단 스틱 + FIRE 구역 · 벽돌 파괴·철벽 1회 리코셰·파워업 4종(🛡실드 ⚡속사 💨스피드 💥대구경) · 라운드마다 <b>최후 생존자 승리</b>, <b>먼저 3라운드 선취 = 매치 승리</b></li>' +
    '<li>⚡ <b>네온 리액션 아레나 — 2~4인 순발력 배틀</b> — 화면을 2/3/4 가로 구역으로 나누고 각자 색 패드. 중앙 신호가 에메랄드 <b>GO!</b>로 켜지는 순간 <b>가장 먼저 누른 사람 +1</b>, 가짜 신호(핑크)에 누르면 <b>-1 + 그 라운드 봉인</b>. 5라운드 최다 득점 우승(동점이면 서든데스)</li>' +
    '<li>🛠 1인 플레이·기존 2인 대전은 그대로 — 무대 바에 인원 칩 줄이 하나 늘었을 뿐, 게임은 예전처럼 바로 시작합니다</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 배지·로컬 멀티 탭, 80종 1인 회귀, 릴레이 3인/4인 순차 진행·최종 순위표, 네이티브 4인(범퍼카·탱크·리액션) 실플레이, 콘솔 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v4.8 — ⚔️🚂 신작 2종 · 78종 → 80종 돌파! (네온 슬래시 도장: 코어 베기 · 네온 레일웨이: 신호등 관제)</h4>' +
    '<ul>' +
    '<li>⚔️ <b>네온 슬래시 도장: 코어 베기</b> — 화면 아래에서 포물선으로 솟구치는 <b>네온 에너지 코어</b>를 드래그 <b>검기 스와이프</b>로 두 동강 내는 액션. 검기 글로우 트레일 · <b>2조각 물리 분리</b> · 스파크 파티클</li>' +
    '<li>🌀 <b>BLITZ COMBO</b> — 한 번의 스와이프로 <b>3개 이상 동시 절단</b> 시 보너스 점수 + 게이지. 코어를 놓고 떨어뜨리면 콤보 리셋 · 게이지 -12%, <b>8개 누적 → 하트 1 감소</b></li>' +
    '<li>💣 <b>가시 폭탄 오브</b> — 베면 <b>하트 1 감소</b>(총 3하트) + 화면 흔들림 + 붉은 플래시 + 폭발 파편. 황금 크리티컬 코어는 +2콤보·고득점</li>' +
    '<li>🔥 <b>SAMURAI FEVER</b> — 12콤보 또는 게이지 100% → <b>8초 황금 검기</b>(폭탄 무효·점수 ×2·화려한 베기 웨이브). 검풍/타격/블리츠/폭발 WebAudio</li>' +
    '<li>🚂 <b>네온 레일웨이: 신호등 관제</b> — 네온 철도 간선을 내려오는 <b>색깔 열차</b>를 <b>분기기 탭</b>으로 자기 색 네온 역에 배달하는 실시간 관제 퍼즐. 열차 1대를 태우면 분기기는 자동 직진 복귀</li>' +
    '<li>🎯 <b>목적지 배지 · 경로 미리보기</b> — 열차마다 목적지 번호 배지와 색 링, 점선으로 <b>다음 경로</b>를 미리 보여줘 한눈에 판단. 다른 색 역/추돌은 <b>하트 -1</b>(3하트)</li>' +
    '<li>⚡ <b>EXPRESS FEVER</b> — <b>5대 연속 안전 도착</b> → 8초 <b>점수 ×2 · 황금 레일 · 안전 버퍼</b>(추돌 무효). 웨이브마다 분기기 2→4개·열차 속도·<b>황금 급행</b> 증가</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v4.8 2종에만 · <b>80종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 ⚔️ 네온 슬래시 도장(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 + 신작 2종 실플레이·조작·⏸/재개·허브 복귀, 콘솔 에러·404·가로 넘침 0건 · 60fps</li>' +
    '</ul>' +
    '<h4>v4.7 — 🌊🧪 신작 2종 · 76종 → 78종! (네온 서퍼 레이드: 파도 웨이브 라이더 · 네온 앨케미 랩: 원소 합성)</h4>' +
    '<ul>' +
    '<li>🌊 <b>네온 서퍼 레이드: 파도 웨이브 라이더</b> — 시간에 따라 굽이치는 <b>네온 사인파 파도</b> 위를 달리는 실시간 서핑. 화면 <b>홀드 = 크라우치 + 다운힐 가속 · 점프 충전</b>, <b>놓기 = 파도 마루에서 높이 점프</b>(마루 근접도·충전에 비례)</li>' +
    '<li>🌀 <b>360° 백플립 트릭</b> — 공중에서 홀드하면 회전, 놓으면 그 자리에서 정지. 착지 순간 <b>보드 각도와 파도 기울기가 맞으면 PERFECT LANDING</b>(+부스트·속도 상승), 어긋나면 GOOD/와이프아웃</li>' +
    '<li>💍 <b>부스트 링 · 암초 · 네온 상어</b> — 링을 통과하면 속도·점수 상승, 점프로 암초와 상어를 넘습니다(하트 3). 트릭 <b>5연속 착지 → TIDAL FEVER 8초</b>(황금 파도·무적·점수 ×2)</li>' +
    '<li>🧪 <b>네온 앨케미 랩: 원소 합성</b> — <b>6×7 네온 비커 격자</b>에서 같은 등급 원소를 <b>8방향 한붓그리기로 3개 이상</b> 잇고 손을 떼면 마지막 칸에 <b>+1단계 원소</b> 탄생. <b>H₂ → He → Li → Be → B → C → N → O → F → 네온 스타 코어</b> 10단계</li>' +
    '<li>💥 <b>스플래시 · 공명</b> — <b>4개 이상 연결 → 주변 4칸 +1단계 스플래시</b>, <b>6개 이상 → 같은 등급 전체 공명 폭발</b>. 4연속 콤보 체인 → <b>FUSION FEVER 3턴</b>(2개만 이어도 합성·점수 ×2·골든 비커 = +2단계)</li>' +
    '<li>🗺 <b>12 스테이지 + 무한 연금</b> — 제한 턴 안에 목표 원소 단계를 만들면 클리어(H₂ → … → 네온 스타 코어). 턴을 다 쓰면 결과 카드, <b>무한 연금 모드</b>는 45턴 동안 최고 원소·하이스코어 도전. HINT 3회 · RESET · 스테이지 선택 · 에너지 게이지 100% = +2턴</li>' +
    '<li>🎨 <b>연출</b> — 정적 실험실 배경·오브 스프라이트 캐시로 <b>60fps</b>, 합성 링·공명 충격파·비커 거품 파티클, WebAudio 유리/합성/공명 사운드</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v4.7 2종에만 · <b>78종</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🌊 네온 서퍼 레이드(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 + 신작 2종 실플레이·조작·⏸/재개·허브 복귀, 콘솔 에러·404·가로 넘침 0건 · 60fps</li>' +
    '</ul>' +
    '<h4>v4.6 — 🧨🔧 신작 2종 · 74종 → 76종! (네온 봄버 아레나: 미로 폭파 · 네온 매직 파이프: 에너지 도관)</h4>' +
    '<ul>' +
    '<li>🧨 <b>네온 봄버 아레나: 미로 폭파</b> — 11×9 네온 미로에서 폭탄을 설치해 적 AI 봇을 폭파하는 <b>액션 아케이드</b>. D-PAD · 스와이프 · 방향키/WASD 이동, <b>BOMB 버튼/Space</b>로 폭탄 설치</li>' +
    '<li>💥 <b>십자 네온 폭발 · 연쇄 유폭</b> — 폭발이 폭탄을 맞으면 <b>즉시 유폭</b>, 블록 파괴 시 <b>FIRE+1 · BOMB+1 · SPEED</b> 파워업 드롭. 3킬 콤보 → <b>CHAIN BLAST FEVER 8초(관통 슈퍼 폭탄 + 점수 ×2)</b></li>' +
    '<li>🤖 <b>적 AI 9단계</b> — 스테이지가 오를수록 BFS 추격·폭발 지대 회피·거리 두기가 똑똑해지는 적 봇. 모든 적 처치 → <b>출구 게이트 개방</b> → 진입 시 클리어</li>' +
    '<li>🔧 <b>네온 매직 파이프: 에너지 도관</b> — 코어(⚡)에서 출구(💠)까지 회전 파이프(직선·ㄱ자·T자·십자)를 <b>탭해 90°씩</b> 돌려 전력을 잇는 퍼즐. <b>15개 스테이지 전부 파이썬 BFS로 정답 연결 + 스크램블 미해결 검증</b></li>' +
    '<li>💎 <b>보너스 노드 · 실시간 전류</b> — 💎 보너스 노드까지 모두 연결해야 클리어. 연결되면 코어→출구까지 <b>네온 전류가 파이프를 타고 흐르는 애니메이션</b> 후 클리어</li>' +
    '<li>🔥 <b>FEVER OVERCHARGE</b> — 최소 회전 <b>PAR 이내 2연속 클리어</b> 시 <b>점수 ×2 + 골든 네온 보더</b>. HINT(판당 3회) · RESET · 15스테이지 선택</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v4.6 2종에만 · <b>76종</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🧨 네온 봄버 아레나(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 허브 + 신작 2종 실플레이, 콘솔 에러·404·가로 넘침 0건 · 60fps</li>' +
    '</ul>' +
    '<h4>v4.5 — 🧊🛸 신작 2종 · 72종 → 74종! (네온 아이스 슬라이드: 코어 탈출 · 네온 유성 캐논: 웨이브 서바이벌)</h4>' +
    '<ul>' +
    '<li>🧊 <b>네온 아이스 슬라이드: 코어 탈출</b> (2,2xx줄) — 네온 코어 큐브를 밀면 벽에 부딪힐 때까지 끝까지 미끄러지는 <b>아이스 슬라이드 퍼즐</b>. <b>15개 스테이지 전부 BFS 솔버로 클리어 가능 + 최단 PAR 검증</b></li>' +
    '<li>🗝 <b>타일 메커니즘</b> — 열쇠 <b>K</b> → 잠긴 문 <b>D</b>, 지나가면 깨져 구멍이 되는 <b>금 간 얼음 C</b>, 같은 색으로 워프하는 <b>포탈 P</b>. 스테이지가 오를수록 세 가지가 겹칩니다</li>' +
    '<li>✨ <b>연출</b> — 미끄러질 때 네온 트레일 잔상, 벽 충돌 스파크 + 화면 흔들림, 얼음 깨짐 파편, 포탈 워프 링, 맑은 크리스탈 WebAudio. <b>UNDO 무제한 · RESET · 스테이지 선택/스킵</b>, PAR 이내 <b>2연속 클리어 → FEVER CLEAR(점수 ×2 + 골든 네온 보더)</b></li>' +
    '<li>🛸 <b>네온 유성 캐논: 웨이브 서바이벌</b> (1,8xx줄) — 하단 방어선 위 듀얼 캐논을 드래그로 조준하면 자동 연사. 남은 HP 숫자가 붙은 <b>다각형 네온 유성</b>이 쏟아지고, 대형은 <b>중형 2개 → 소형 2개</b>로 분열합니다</li>' +
    '<li>💚 <b>방어선</b> — 유성이 실드 라인에 닿으면 <b>하트 1 감소 + 화면 흔들림 + 붉은 플래시</b>(총 3하트)</li>' +
    '<li>💊 <b>파워업 3종</b> — <b>TRIPLE</b>(3갈래 확산 8초) · <b>OVERDRIVE</b>(연사 2배 8초) · <b>EMP</b>(전체 감속 + 일괄 데미지). 캡슐은 <b>탭하거나 탄환으로 맞춰</b> 획득</li>' +
    '<li>🔥 <b>HYPER FEVER</b> — 15콤보 연속 격파 시 <b>8초 관통 골드 빔 + 점수 ×2</b>, 3웨이브마다 <b>회전 실드 코어 보스</b>(틈으로만 피격 · 체력 바) 등장</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v4.5 2종에만 · <b>74종</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🛸 네온 유성 캐논(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 신작 2종 실플레이, 콘솔 에러·404·가로 넘침 0건 · 60fps</li>' +
    '</ul>' +
    '<h4>v4.4 — 🀄🪙 신작 2종 · 70종 → 72종! (네온 마작 사천성: 레이저 링크 · 네온 코인 푸셔: 아케이드 잭팟)</h4>' +
    '<ul>' +
    '<li>🀄 <b>네온 마작 사천성: 레이저 링크</b> (2,5xx줄) — 같은 네온 심볼 타일 2개를 <b>빈 경로(최대 2회 꺾임 = 3선분)</b>로 이어 제거하는 사천성 퍼즐. <b>보드 밖 우회로</b>까지 허용, 연결 성공 시 실제 경로를 따라 <b>시안/마젠타 레이저 빔</b>이 번쩍이며 파티클 폭발 + WebAudio 차임 음계 상승</li>' +
    '<li>🧩 <b>스테이지 확장</b> — 1 : 6×8 = 48타일 → 2 : 6×10 → 3+ : 8×10. 매칭마다 <b>보너스 시간 +2.5초</b> 회복, 스테이지 클리어 보너스 + 다음 스테이지</li>' +
    '<li>🔥 <b>연쇄 콤보 · FEVER TIME</b> — 2.5초 안 연속 매칭 콤보, <b>5콤보 → FEVER 8초(점수 ×2 + 골드 레이저)</b>. <b>HINT</b>(판당 3회 · 짝 펄스) · <b>SHUFFLE</b>(판당 2회) · 막히면 <b>자동 무료 셔플</b></li>' +
    '<li>🪙 <b>네온 코인 푸셔: 아케이드 잭팟</b> (2,5xx줄) — 원근감 있는 네온 아케이드 머신. 드로퍼에서 코인을 떨어뜨리면 <b>왕복하는 푸셔 선반</b>이 코인·골드바·럭키 다이아·미스터리 캡슐을 드롭존으로 밀어냅니다. 좌우 거터로 빠지면 소멸</li>' +
    '<li>🎰 <b>JACKPOT FEVER</b> — 수집 게이지 100%에서 <b>10초 FEVER</b>: <b>사이드 가드 벽 자동 상승</b> + 상단에서 <b>보너스 코인 15개 · 다이아 2개 샤워</b> + 점수 ×1.5</li>' +
    '<li>🕹 <b>HOLD / AUTO DROP · BUMP</b> — 탭/드래그 조준 + 누르면 연사, <b>AUTO</b> 토글(방치형), <b>BUMP</b>로 테이블 흔들기(7초 쿨). 코인 탱크는 자동 충전되어 막히지 않습니다</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 v4.4 2종에만 · <b>72종</b> 기념 허브 문구·통계 갱신 · 히어로 대표작은 🀄 네온 마작 사천성(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 신작 2종 실플레이, 콘솔 에러·404·가로 넘침 0건 · 60fps</li>' +
    '</ul>' +
    '<h4>v4.3 — 🍉🎹 신작 2종 · 68종 → 70종 돌파! (네온 코어 수박 머지 · 네온 피아노 타일: 하이퍼 터치)</h4>' +
    '<ul>' +
    '<li>🍉 <b>네온 코어 수박 머지</b> (2,1xx줄) — 네온 유리 탱크에서 같은 단계 코어를 합체시키는 <b>물리 퍼즐</b>. <b>체리 → 블루베리 → 라임 → 레몬 → 오렌지 → 사과 → 피치 → 파인애플 → 멜론 → 수박 → 스타 울트라 코어</b> 11단계 진화</li>' +
    '<li>💥 <b>스타 버스트</b> — 최고 단계끼리 만나면 대폭발로 소멸하며 <b>+1,500점</b>. 주변 코어를 밀어내 탱크를 정리하는 역전 카드</li>' +
    '<li>⚡ <b>연쇄 합체 콤보 · FEVER TIME</b> — 1.4초 안에 연속 합체하면 콤보, <b>3연쇄 → FEVER TIME 7초(점수 ×2 + 네온 파동)</b>. 위험선 2.2초 경고 · <b>SHAKE</b> 스킬(판당 1회)로 끼인 코어 흔들기</li>' +
    '<li>🎹 <b>네온 피아노 타일: 하이퍼 터치</b> (2,1xx줄) — 4레인 고속 네온 타일 리듬 아케이드. 타일을 칠 때마다 <b>WebAudio 신스 피아노</b> 음이 울리고 화음·배경 펄스가 터집니다</li>' +
    '<li>🎵 <b>곡 3종</b> — 🌙 월광 네온(입문 · 115 BPM) · ⚡ 터키 사이버 행진곡(표준 · 142 BPM) · 🔥 하이퍼 캐논 오버드라이브(마스터 · 168 BPM)</li>' +
    '<li>🔥 <b>롱노트 · 골든 타일 · FEVER OVERDRIVE</b> — 홀드하는 동안 지속 네온 빔 + 점수, 골든 타일 코인 +2. <b>15콤보 → 무지개 레인 + 점수 ×2</b>, PERFECT/GREAT/GOOD 판정 · 하트 3개 · D F J K / 1 2 3 4 / 4레인 터치</li>' +
    '<li>🏷 <b>NEW</b> 배지는 당시 v4.3 2종에만 (v4.4에서 신작 2종으로 이동) · <b>70종 돌파</b> 기념 허브 문구·통계 갱신 · 히어로 대표작도 🍉 수박 머지로 교체(핸들러까지 일치)</li>' +
    '<li>🧪 검증 — 3해상도(1280×800 · 800×1280 · 390×844)에서 신작 2종 실플레이, 콘솔 에러·404·가로 넘침 0건 · 60fps</li>' +
    '</ul>' +
    '<h4>v4.2 — 🧱🍣 신작 2종 · 66종 → 68종! (네온 스매시 브레이커 · 네온 회전초밥) + 밸런스 패치 2건</h4>' +
    '<ul>' +
    '<li>🧱 <b>네온 스매시 브레이커: 보스 브릭</b> (2,7xx줄) — 웨이브마다 등장하는 <b>보스 브릭</b>을 부수는 네온 벽돌깨기. <b>멀티볼 · 레이저 패들 · 관통 파이어볼 · 자석 캐치</b></li>' +
    '<li>🔥 <b>3연속 파괴 콤보 → FEVER TIME</b> — 파괴 점수 <b>×2</b> + 공의 <b>네온 잔상</b> 트레일. 콤보 창 2.6초로 넓혀 한 판에 여러 번 터집니다</li>' +
    '<li>👑 <b>보스 패턴 3종</b> — ↔ <b>이동</b>(좌우 왕복) · 🛡 <b>실드</b>(1.5초 닫힘/1.7초 열림, 열린 순간만 데미지) · ✶ <b>분열</b>(HP 절반에서 두 조각으로 갈라짐)</li>' +
    '<li>🍣 <b>네온 회전초밥: 마스터 셰프</b> (2,3xx줄) — 2단 네온 레일 위를 흐르는 초밥(연어·참치·계란·새우·우니)을 손님 말풍선 주문에 맞춰 <b>탭/서빙</b>하는 스피드 아케이드</li>' +
    '<li>⚡ <b>5연속 서빙 FEVER RUSH</b> — 8초간 점수 <b>×2.5</b> + 레일 <b>슬로모션</b> + <b>골든 접시</b> 등장. 골든 접시는 어떤 주문이든 완성하는 와일드카드</li>' +
    '<li>👑 <b>3웨이브마다 VIP 3단 주문</b> · 웨이브가 오르면 주문이 2~3단으로 길어지고 4명 손님까지 · 실수는 하트 대신 <b>콤보 리셋 + 짧은 피드백</b></li>' +
    '<li>🛠 <b>밸런스 패치 ①</b> — 🏂 스노우보드 슬라럼: 무조작으로 스테이지 2(87m)까지 가던 문제. 중앙 레인에도 <b>바위·나무</b>가 초반부터 배치되게 스폰 패턴 보정 (무조작 15~25초 내 충돌 실측)</li>' +
    '<li>🛠 <b>밸런스 패치 ②</b> — 📦 화물 분류소: <b>빈 레인 탭</b>이 하트를 즉시 깎던 가파른 패널티 완화 → 콤보만 초기화 + 짧은 <b>빈 레인</b> 경고(하트 감소는 오분류/미분류만)</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 2종에만 · 68종 돌파 기념 허브 문구·통계 갱신 · 히어로 대표작도 스매시 브레이커로 교체(핸들러까지 일치)</li>' +
    '<li>🔧 <b>장르 탭 정리</b> — v4.1 4종(스타라인 퀘스트·네온 문 랜더·카이트 커터·뽑기 크레인)의 표기(`별자리 퍼즐`·`물리 아케이드`·`액션 아케이드`·`아케이드 · 피지컬`)가 별칭표에 없어 <b>기타</b>로 빠져 있던 것을 각 탭(퍼즐·액션)으로 되돌렸습니다</li>' +
    '<li>🧪 검증 — 3해상도(1280×800·800×1280·390×844)에서 신작 2종 + 패치 2종 실플레이, 콘솔 에러·404·가로 넘침 0건 · 60fps</li>' +
    '</ul>' +
    '<h4>v4.1 — 🪝 신작 4종 · 62종 → 66종! (스타라인 퀘스트 · 네온 문 랜더 · 카이트 커터 · 뽑기 크레인)</h4>' +
    '<ul>' +
    '<li>🔭 <b>스타라인 퀘스트</b> — 네온 밤하늘의 별들을 한 붓으로 이어 별자리를 완성하는 우주 퍼즐. 별빛 궤적 · 콤보 · FEVER</li>' +
    '<li>🛬 <b>네온 문 랜더</b> — 연료를 아껴 달의 6개 구역에 착륙하고, 돌풍 속 정밀 착륙으로 연속 기록을 세우는 물리 아케이드</li>' +
    '<li>🪁 <b>카이트 커터</b> — 네온 하늘을 가르며 몰려오는 카이트를 리본으로 베어내는 액션 아케이드. 콤보 → FEVER, 5웨이브마다 거대 카이트 보스</li>' +
    '<li>🪝 <b>뽑기 크레인</b> — 네온 뽑기방에서 집게를 옮겨 인형을 낚아 올리는 피지컬 아케이드. 무게·그립·콤보 FEVER, 시도 12회 · 코인 최대 40</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 4종에만 · 66종 돌파 기념 허브 문구·통계 갱신</li>' +
    '<li>🧪 검증 — 헤드리스에서 4종 모두 시작·핵심 조작·일시정지·재개·종료·재오픈 실플레이, 콘솔 에러·404·가로 넘침 0건 · 뽑기 크레인 FEVER TIME 실측 확인 · 카이트 커터 모바일 FPS는 실기기 확인 필요</li>' +
    '</ul>' +
    '<h4>v4.0 — 🚀 신작 5종 · 60종 돌파 → 62종! (그림자 분신 · 프리즘 복원소 · 별자리 펄스 · 링 싱크 · 2인 탱크 대전)</h4>' +
    '<ul>' +
    '<li>👤 <b>그림자 분신</b> — 지나간 내 길이 그림자가 되어 되돌아오는 잔상 회피 액션. 빛가루 콤보 · 대시 관통 · 그림자와의 거리 싸움</li>' +
    '<li>🔷 <b>프리즘 복원소</b> — 가로·세로 단서로 숨은 빛의 격자를 복원하는 노노그램 논리 퍼즐. 8스테이지 · 연속 복원 피버 · 전력 위기 타이머</li>' +
    '<li>✨ <b>별자리 펄스</b> — 밤하늘에 번쩍이는 별자리 순서와 위치를 기억해 재현하는 기억·관찰 게임. 콤보 · 에코/프리즈 아이템 · 무한 웨이브</li>' +
    '<li>🎯 <b>링 싱크</b> — 회전침이 표적 호에 들어오는 순간을 노리는 정밀 타이밍 아케이드. PERFECT 판정 · 연속 적중 배수 · 스테이지 가속</li>' +
    '<li>🛡️ <b>2인 탱크 대전</b>(뮤즈) — 한 화면 2인 탱크 배틀. P1 WASD+Space / P2 방향키+Enter, 벽돌·리코셰·파워업 4종, 매치 포인트 FEVER TIME</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 5종에만 · 62종 돌파 기념 허브 문구·통계 갱신</li>' +
    '<li>🧪 검증 — 1280×800 · 800×1280 · 390×844에서 5종 모두 시작·핵심 조작·일시정지·재개·종료·허브 복귀 실플레이, 콘솔/페이지 에러·404·가로 넘침 0건 · 60fps</li>' +
    '</ul>' +
    '<h4>v3.9 — 🎾 대기 신작 7종 + 🏂 스노우보드 대개편 · 50종 → 57종!</h4>' +
    '<ul>' +
    '<li>🎾 <b>네온 테니스 그랜드슬램</b>(뮤즈) — 드래그로 이동·타이밍 스윙. 스매시·로브·드롭샷, 실제 15/30/40 듀스 스코어, 3게임 선취, 3연속 랠리 승리 → 🔥 FEVER</li>' +
    '<li>🧩 <b>네온 육각 머지 퍼즐</b>(뮤즈) — 같은 육각 타일 3개를 맞붙여 상위 타일로. 연쇄 체인·폭탄·무지개 타일로 보드 비우기</li>' +
    '<li>🛸 <b>네온 탄막 보스 러시</b>(뮤즈) — 보스 3연전의 부채꼴·나선·레이저 탄막을 피하고 반격. 그레이즈 콤보 ×3.0, FEVER에 대미지·점수 ×2</li>' +
    '<li>🥌 <b>네온 컬링 마스터</b>(말동무의 친구) — 4엔드 컬링 v2. AI 3단계·2인 번갈아 대전, 스위핑·컬, 🎯버튼/💥테이크아웃 2연속 → 🔥 FEVER 2샷 + 하우스 충돌 슬로모션</li>' +
    '<li>🏴‍☠️ <b>네온 해적선 대포 해전</b> — 드래그로 각도·파워, 바람·파도 보정, 화약통 크리티컬, 3연속 명중 FEVER. 웨이브·요새·크라켄 보스</li>' +
    '<li>🧲 <b>극성 코어</b> — 떨어지는 오브의 극성을 내 코어와 맞춰 흡수하는 원버튼 아케이드. 탭으로 극성 반전, 콤보 → FEVER</li>' +
    '<li>⚡ <b>네온 전력망</b> — 코어 발전소에서 송전선을 이어 도시 수요와 위기 이벤트를 해결하는 실시간 전략 퍼즐</li>' +
    '<li>🏂 <b>스노우보드 대개편</b>(키링 원작) — 3코스 → <b>무한 스테이지</b>로. 웨이브·예티 보스·눈사태·아이템·스테이지별 난이도, 콤보 배수 ×5, FEVER ×2~3</li>' +
    '<li>🏷 <b>NEW</b> 배지는 이번 7종에만 · 57종 돌파 기념 허브 문구·통계 갱신</li>' +
    '<li>🧪 검증 — 1280×800 · 800×1280 · 390×844에서 8종 모두 시작·핵심 조작·일시정지·종료·허브 복귀 실플레이, 콘솔/페이지 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v3.8 — 🎉 신작 9종 대거 합류 · 41종 → 50종 돌파! (하크 6 · 모아 · 키링 · 아리)</h4>' +
    '<ul>' +
    '<li>🚓 <b>네온 추격 드리프트</b>(하크) — 경찰을 따돌리는 탑다운 네온 추격 레이싱. 가장자리 드리프트로 콤보·FEVER 질주, 체크포인트·라이벌·니트로·실드·자석</li>' +
    '<li>🔦 <b>네온 레이저 반사 퍼즐</b>(하크) — 거울·프리즘·스플리터·포털로 레이저를 꺾어 크리스탈을 밝히는 타임어택 퍼즐. 절차 생성 레벨 + 5스테이지마다 보스 코어</li>' +
    '<li>🎨 <b>네온 땅따먹기</b>(하크) — 선을 그어 감싼 땅을 차지하는 영역 점령전. 라이벌 꼬리 끊기·보스·점령률 목표</li>' +
    '<li>🚂 <b>네온 선로 스위치</b>(하크) — 분기점을 탭해 색깔 열차를 같은 색 역으로 보내는 철도 라우팅 퍼즐. 급행·골든 열차·러시아워</li>' +
    '<li>🤹 <b>네온 서커스 저글링</b>(하크) — 공·곤봉·횃불을 탭으로 되받아 콤보를 잇는 물리 저글링. <b>1스테이지 난이도 완화</b>(중력·출현 간격·받기 판정 폭)로 첫 판이 더 쾌적해졌어요</li>' +
    '<li>🤺 <b>네온 펜싱 듀얼</b>(하크) — 거리 재기·런지·패리·리포스트·플레슈. AI 검객 4종과 5경기마다 챔피언</li>' +
    '<li>📦 <b>네온 화물 분류소</b>(모아) — 컨베이어 화물을 전자·생화·냉동 레인으로 분류하는 속도 퍼즐. 8연속 분류 → FEVER TIME, 검수 드론 보스</li>' +
    '<li>🏂 <b>네온 스노우보드 슬라럼</b>(키링) — 3코스 설산 질주. 깃발 게이트·트릭 점프·부스트·콤보</li>' +
    '<li>🔨 <b>네온 두더지 FEVER</b>(아리) — 퀄리티업! <b>8콤보 → 🔥 FEVER TIME</b>(6초 점수 2배 + 테두리 네온 글로우 + 황금 두더지 확률 UP) · 타격마다 <b>2중 충격파 링·관통 스파크·망치 궤적·타격 별·화면 펀치 줌</b></li>' +
    '<li>⏸ <b>포털 일시정지 신규</b> — 무대 상단 <b>⏸ 버튼</b>으로 어떤 게임이든 바로 멈추고 이어서 하기. 탭을 벗어나면 자동 일시정지</li>' +
    '<li>🏷 50종 돌파 기념 <b>NEW</b> 배지는 이번 9종에만 · 허브 CTA도 스노우보드로 교체 · 장르 탭에 <b>스피드</b> 추가</li>' +
    '<li>🧪 검증 — 1280×800 · 800×1280 · 390×844에서 9종 모두 시작·핵심 조작·일시정지·종료·허브 복귀 실플레이, 콘솔/페이지 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v3.7 — ⛏️ 네온 코어 채굴단 · 🏓 네온 스매시 탁구 · 🚙 네온 범퍼카 아레나 3종 동시 출시 🎉 (총 41종)</h4>' +
    '<ul>' +
    '<li>⛏️ <b>네온 코어 채굴단: 방치형 타이쿤</b> — 38종을 넘어 <b>41종</b>! 중앙 회전 네온 코어를 두드려 채굴하는 방치형 타이쿤. 코어가 <b>시안 → 에메랄드 → 마젠타 → 골드 → 프리즘</b>으로 진화</li>' +
    '<li>⚡ 탭 채굴 = 광석 파편 · 데미지 숫자 · <b>코어 젤리 찌그러짐</b> · 화면 흔들림. <b>14연타 → OVERCLOCK FEVER</b>(8초 ×3·무지개 코어·테두리 글로우)</li>' +
    '<li>🤖 4종 업그레이드 — <b>클릭 파워</b>(탭·크리티컬) · <b>오토 드론</b>(궤도 자동 채굴) · <b>플라즈마 레이저</b>(광맥 광역 폭발) · <b>코어 각성</b>(영구 ×1.5 프레스티지·외형 진화)</li>' +
    '<li>🌟 <b>황금 캡슐</b>을 탭하면 보너스 에너지+코인 · <b>90초 타임어택 / 프리 모드</b> · 판 중 <b>🏁 정산</b> 확인 · 진행은 <code>localStorage</code> 저장</li>' +
    '<li>🏓 <b>네온 스매시 탁구: 커브 스핀</b> — 원근 네온 탁구대. 손가락 <b>드래그 속도·방향</b>이 파워·커브가 되고 빠른 스와이프는 <b>스매시</b>. 가까울 때 치면 <b>PERFECT</b></li>' +
    '<li>🎯 실제 <b>3D 볼 물리</b>(중력·바운드·네트·아웃) + 착지 지점 예고 링 + 스파크 · <b>AI 3단계</b>(루키·프로·마스터) · <b>11점제 듀스</b> · <b>6랠리 🔥 RALLY FEVER</b></li>' +
    '<li>🚙 <b>네온 범퍼카 아레나: 2인 파티</b> — 원형 아레나에서 상대를 밀어내는 범퍼 액션. 외곽 <b>서든데스 링</b>이 서서히 줄어들고, 링 밖 1.4초는 하트 -1</li>' +
    '<li>🛡️ <b>1P vs AI 서바이벌</b>(웨이브·하트 5) + <b>같은 기기 2인 대전</b>(상단 P2 · 하단 P1 듀얼 스틱 · 먼저 7힛). 스틱 끝까지 = <b>BOOST</b> · 충돌 넉백·스파크·셰이크 · 🧲자석 💥슈퍼범퍼 🛡️실드</li>' +
    '<li>🧪 검증 — 1280×800 · 800×1280 · 390×844에서 3종 모두 시작·핵심 기믹·일시정지·정산·허브 복귀 실플레이, 콘솔/페이지 에러·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v3.6 — ✨ v3.3·v3.4 5종 퀄리티 대개편 (타워 클라임 · 초성 퀴즈 · 블록 드롭 · 핀볼 · 볼링) 🎉</h4>' +
    '<ul>' +
    '<li>🏔️ <b>네온 타워 클라임 대수술</b> — <b>고도별 3테마</b>(성층권 → 우주 → 네온 오로라) 다층 패럴랙스 배경 · <b>캐릭터 잔상 트레일</b> · 착지 먼지·충격파 링 · <b>PERFECT ×N 콤보</b>에 화면 테두리 네온 글로우 · <b>🚀 제트팩 · 🧲 자석 · 🛡️ 방어막</b> 신규 아이템 · 드론 <b>예고 레이저</b>와 3가지 패턴 · 레이어드 신스 사운드</li>' +
    '<li>🔤 <b>네온 초성 퀴즈</b> — 문제 은행 <b>168문제</b>로 대폭 확충(사자성어·상식·음식·동물·브랜드/IT·영화/드라마·스포츠·학교·자연·일상·악기·탈것) · <b>3연속 정답 → 🔥 FEVER TIME</b>(점수 <b>2배</b> + 네온 보더) · 타임 바 <b>60fps 부드러운 감속</b>과 3초 이하 긴박 펄스 · 카드 플립 + 파티클 + 콤보 팝업</li>' +
    '<li>🧱 <b>네온 블록 드롭</b> — <b>하드드롭 레이저 잔상</b> · 줄 삭제 시 <b>가로 네온 충격파 + 블록 파편 파티클</b> · <b>TETRIS · BACK-TO-BACK · COMBO</b> 플로팅 배너 · 부드러운 고스트 블록 맥동 · 넥스트/홀드 블록 글로우</li>' +
    '<li>🎱 <b>네온 핀볼</b> — 범퍼·슬링샷 타격 시 <b>테이블 전체 네온 라이트 쇼</b> · 콤보 멀티플라이어 <b>램프 게이지</b>(×1대 시안 → ×2대 마젠타 → ×3 금빛) · 공 <b>속도 비례 네온 잔상</b> · <b>범퍼 10회 미션 2구 멀티볼</b> · 마이크로 카메라 세이크</li>' +
    '<li>🎳 <b>네온 볼링</b> — 레인 <b>네온 오일 패턴</b> · 공 회전 <b>스핀 트레일</b>(커브 방향별 색) · 핀 강타 <b>슬로모션 + 스파크</b> · <b>STRIKE/SPARE/TURKEY 네온 전광판</b> 애니메이션</li>' +
    '<li>🧪 검증 — 데스크톱 1280×800 · 태블릿 800×1280 · 폰 390×844에서 5종 모두 시작·핵심 기능·일시정지·종료·허브 복귀 확인, 콘솔 오류·404·가로 넘침 0건</li>' +
    '</ul>' +
    '<h4>v3.5 — 🏀 네온 스트릿 농구 신작 + v3.3·v3.4 버그 7건 패치 🎉 (총 38종)</h4>' +
    '<ul>' +
    '<li>🏀 <b>네온 스트릿 농구: 아케이드 슈터</b> — 사이드뷰 2.5D 네온 농구 슛 챌린지. 37종을 넘어 <b>38종 돌파</b>! 드래그로 포물선을 조준하거나 짧게 탭해 <b>원터치 타이밍 게이지</b>로 슛</li>' +
    '<li>🎯 백보드·림 물리 충돌과 그물 흔들림 · 림에 안 닿고 들어가면 <b>SWISH ×2</b> · 3연속 적중부터 <b>🔥 ON FIRE ×2</b>(불꽃 궤적)</li>' +
    '<li>🌊 <b>웨이브 진행</b> — 골대가 좌우로 움직이고 <b>바람</b>이 불며 <b>황금 공 ×2</b>가 등장. 60초 타임어택 + 마지막 10초 <b>클러치 버저비터</b>(×2)</li>' +
    '<li>🔧 <b>v3.3·v3.4 버그 7건 일괄 패치</b> — 볼링 10프레임 핀 중복 합산(7+2=16점·7+0 스페어 처리) 수정 · 볼링 투구 후 전환 타이머 일시정지 가드 · 볼링 메뉴/결과 화면에 <b>허브로</b> 버튼 · 초성 퀴즈 일시정지 중 다음 문제 넘어감 · 블록 드롭 <b>Shift+S</b> 겹침 · 핀볼 동적 서브스텝(프레임 드랍 관통) · 핀볼 일시정지 중 볼 발사</li>' +
    '<li>🏷 38종 돌파 기념 <b>NEW</b> 배지를 네온 블록 드롭에서 네온 스트릿 농구로 이동 · 허브 CTA도 농구로 교체</li>' +
    '</ul>' +
    '<h4>v3.4 — 🧱 네온 블록 드롭 신작 🎉 (총 37종)</h4>' +
    '<ul>' +
    '<li>🧱 <b>네온 블록 드롭</b> — 7종 블록 · 고스트 · 홀드 · 콤보/T-스핀 · 레벨업 속도. 36종을 넘어 <b>37종 돌파</b>! 보드를 탭하면 회전 · 좌우로 끌면 이동 · 아래로 빠르게 쓸면 하드 드롭</li>' +
    '<li>🎯 <b>실시간 캔버스 프리뷰</b> · 포털 최고 기록 · 코인 최대 40 지급 · 사운드 포털 🔇 연동</li>' +
    '<li>👆 폰: 터치·드래그·스와이프 조작 + 화면 ⏸ 버튼 · ⌨️ PC: ←→ 이동 · ↑ 회전 · ↓ 소프트 드롭 · Space 하드 드롭 · C 홀드 · P/Esc 일시정지(입력창 포커스 시 키 미가로챔)</li>' +
    '<li>🏷 37종 돌파 기념 <b>NEW</b> 배지를 새 4종에서 네온 블록 드롭으로 이동 · 허브 CTA도 네온 블록 드롭으로 교체</li>' +
    '</ul>' +
    '<h4>v3.3 — 🎳 네온 스트라이크 볼링 · 🎱 네온 핀볼 · 🔤 네온 초성 퀴즈 · 🏔️ 네온 타워 클라임 4종 합류 🎉 (총 36종)</h4>' +
    '<ul>' +
    '<li>🎳 <b>네온 스트라이크 볼링</b> — 10프레임 정식 볼링. 32종을 넘어 <b>36종 돌파</b>! 드래그로 자리·파워·커브 스핀을 정해 스트라이크를 노려요</li>' +
    '<li>🎱 <b>네온 핀볼</b> — 좌우 터치로 플리퍼를 쳐서 네온 범퍼를 맞히는 핀볼 아케이드. 롤오버 3개를 전부 켜면 <b>멀티볼</b>, 콤보 배수 최대 <b>×3.0</b></li>' +
    '<li>🔤 <b>네온 초성 퀴즈</b> — 초성만 보고 단어를 맞히는 10문제 스피드 퀴즈. 12초 제한 · 정답 +100 + 시간 보너스 · 연속 정답 콤보 최대 <b>×3.0</b> · 힌트 3개</li>' +
    '<li>🏔️ <b>네온 타워 클라임</b> — 자동 점프로 끝없이 오르는 네온 타워. 발판 가운데 착지하면 <b>PERFECT</b> 콤보 보너스 · 무너지는 발판 · 움직이는 발판 · 스프링 · 드론 밟기</li>' +
    '<li>🎯 <b>4종 모두 실시간 캔버스 프리뷰</b> · 포털 최고 기록 · 코인 최대 40 지급 · 사운드 포털 🔇 연동</li>' +
    '<li>👆 폰: 터치·드래그 조작 + 화면 ⏸ 버튼 · ⌨️ PC: 키보드 조작, <b>P/Esc</b> 일시정지(입력창 포커스 시 키 미가로챔)</li>' +
    '<li>🏷 36종 돌파 기념 <b>NEW</b> 배지를 네온 스매시 배드민턴에서 새 4종으로 이동 · 허브 CTA도 네온 핀볼로 교체</li>' +
    '</ul>' +
    '<h4>v3.2 — 🏸 네온 스매시 배드민턴: 셔틀콕 랠리 신작 🎉 (총 32종)</h4>' +
    '<ul>' +
    '<li>🏸 <b>네온 스매시 배드민턴</b> — 사이드뷰 <b>60fps 네온 배드민턴</b>. 31종을 넘어 <b>32종 돌파</b>!</li>' +
    '<li>🤖 <b>VS AI 3단계</b> — 루키(느긋한 상대) · 프로(빈틈을 노림) · 마스터(코트를 지배). 반응 속도·이동 속도·타구 정확도·스매시 빈도가 단계별로 달라져요</li>' +
    '<li>👥 <b>2인 로컬 대전</b> — 한 화면에서 시안 vs 마젠타. <b>11점 3판 2선승제</b> 또는 <b>빠른 7점 단판</b> 선택</li>' +
    '<li>🪶 <b>셔틀콕 공기저항 물리</b> — 빠른 초속으로 출발해 <b>급격히 감속하는 포물선</b>. 무거운 드라이브와 높이 뜨는 하이클리어가 완전히 다르게 날아가요</li>' +
    '<li>☁➤🔥 <b>3종 타격</b> — 하이클리어(깊게) · 드라이브(낮고 빠르게) · 점프 스매시(공중에서 내려꽂기). 접촉 지점과 각도를 실시간 역산해 <b>목표 지점으로 정확히</b> 보냅니다</li>' +
    '<li>🔥 <b>SMASH 게이지 → 네온 라이트닝</b> — 랠리를 주고받으며 게이지가 차고, 가득 찬 뒤 공중 스매시를 맞히면 <b>슬로모 + 카메라 셰이크 + 코트 폭발</b> 라이트닝 스매시가 터져요</li>' +
    '<li>🧵 <b>네트 걸림 & 코트 IN/OUT 판정</b> — 네트에 걸리면 팅 하고 흔들리며 내 코트로 떨어지고, 라인 밖으로 나가면 <b>아웃</b>. 바닥에 <b>IN/OUT 마크</b>가 남아요</li>' +
    '<li>🎯 <b>랠리 카운터</b>(<b>12 RALLY!</b>) · 점수판 · <b>서브권 표시</b> · 세트 핍 · 포인트 배너 · 승리 콘페티</li>' +
    '<li>👆 폰: 하단 <b>◀▶ 이동 · ⤒ 점프 · 하이클리어/드라이브/스매시</b> 버튼(+코트 드래그 이동) · ⌨️ PC: <b>A/D·W</b> 이동/점프, <b>J/Space·K·L</b> 스윙, 2P는 <b>←→↑ + 1/2/3</b>, <b>P/Esc</b> 일시정지(입력창 포커스 시 키 미가로챔)</li>' +
    '<li>🔊 WebAudio 합성음: 라켓 탕! · 강스매시 쾅! · 라이트닝 벼락 · 네트 팅 · 아웃 휘슬 · 세트 팡파르 (포털 🔇 연동)</li>' +
    '<li>🏷 32종 돌파 기념 <b>NEW</b> 배지를 네온 미니 골프에서 스매시 배드민턴으로 이동 · 허브 CTA도 배드민턴으로 교체</li>' +
    '</ul>' +
    '<h4>v3.1 — ⛳ 네온 미니 골프: 9홀 네온 투어 신작 🎉 (총 31종 · 시즌 2 개막)</h4>' +
    '<ul>' +
    '<li>⛳ <b>네온 미니 골프</b> — 9개 <b>수제 네온 코스</b>를 공략하는 60fps 물리 미니 골프. 30종을 넘어 <b>31종 돌파</b>! 전체 <b>PAR 27</b></li>' +
    '<li>👆 <b>슬링샷 드래그 조준</b> — 공을 뒤로 당겼다 놓으면 <b>반대 방향</b>으로 퍼팅. 당긴 거리만큼 파워가 차고, 다시 원점으로 되돌리면 조준 취소</li>' +
    '<li>🎯 <b>반사 1회 점선 궤적 미리보기</b> — 벽에 튕기는 지점까지 점선으로 예측. 반사 지점은 황금 링, 컵에 들어갈 각이면 민트 링으로 알려 줘요</li>' +
    '<li>1️⃣ <b>직선 워밍업</b>(PAR 2) 직선 퍼팅 감각부터 · 2️⃣ <b>90° 뱅크 샷</b>(PAR 3) 벽을 타고 도는 두 번의 꺾임</li>' +
    '<li>3️⃣ <b>움직이는 범퍼</b>(PAR 3) 좌우로 흔들리는 3개 범퍼 · 4️⃣ <b>감속 네온 늪</b>(PAR 3) 보라 벙커에 빠지면 공이 붙잡혀요</li>' +
    '<li>5️⃣ <b>부스트 가속 패드</b>(PAR 2) 민트 화살표 패드에 올리면 확 가속 · 6️⃣ <b>듀얼 워프 포탈</b>(PAR 3) 소용돌이에 들어가면 위쪽으로 순간이동</li>' +
    '<li>7️⃣ <b>개폐 레이저 게이트</b>(PAR 4) 빨간 빔이 꺼지는 타이밍에 통과 · 8️⃣ <b>S자 미로 핀볼 반사</b>(PAR 3) 세 개의 선반과 핀볼 범퍼</li>' +
    '<li>9️⃣ <b>챔피언십 복합</b>(PAR 4) 레이저 · 움직이는 범퍼 · 벙커 · 좁은 게이트 총집합</li>' +
    '<li>🧲 <b>자석 캡처 & 립아웃</b> — 느리게 지나가면 컵이 빨아들이고, 너무 빠르면 <b>LIP OUT</b>으로 튕겨 나가요</li>' +
    '<li>🏅 <b>HOLE IN ONE / EAGLE / BIRDIE / PAR / BOGEY</b> 네온 배너 + 색종이 폭죽 + 깃발 들림 연출 · 코스마다 <b>💎 네온 젬 +50점</b></li>' +
    '<li>📊 <b>9홀 스코어카드</b> — 홀별 PAR·타수·오버/언더·점수와 <b>총 타수 vs PAR 27</b>, 최고 기록(localStorage) 저장 · 점수에 따라 코인 최대 40 지급</li>' +
    '<li>🔊 WebAudio 합성음: 퍼팅 톡 · 벽 팅 · 범퍼 팅 · 부스트 슝 · 워프 뾰롱 · 늪 스르륵 · 젬 딸랑 · 컵 인 팡파르 (포털 🔇 연동)</li>' +
    '<li>⌨️ PC 키보드 <b>←→ 각도 · ↑↓ 파워 · Space 샷 · R 리셋 · P/Esc 일시정지</b>(입력창 포커스 시 키 미가로챔) · 드래그 퍼팅은 마우스·터치 모두</li>' +
    '<li>🏷 31종 돌파 기념 <b>NEW</b> 배지를 네온 릴레이에서 미니 골프로 이동 · 허브 CTA도 골프로 교체</li>' +
    '</ul>' +
    '<h4>v3.0 — 👑 네온 릴레이 챌린지: 마스터 투어 신작 🎉 (총 30종 · 시즌 1 피날레)</h4>' +
    '<ul>' +
    '<li>👑 <b>네온 릴레이 챌린지: 마스터 투어</b> — 6종 <b>네온 마이크로 아레나</b> 중 3스테이지를 잇달아 돌파하는 <b>릴레이 메들리</b>. 29종을 넘어 <b>30종 돌파</b>!</li>' +
    '<li>📅 <b>오늘의 데일리 릴레이</b> — 날짜 시드로 매일 고정된 3스테이지 조합에 도전하고 <b>데일리 최고 기록</b>을 저장. 🎲 <b>프리 릴레이 투어</b>는 매번 6종 중 랜덤 3스테이지</li>' +
    '<li>⚡ <b>탄막 회피(DODGE)</b> — 360° 탄막·조준 레이저·회전 링을 드래그/방향키로 피해 목표 시간 생존. 스치면 <b>GRAZE</b> 보너스</li>' +
    '<li>🎯 <b>스나이프 탭(SNIPE)</b> — 깜빡이며 이동하는 네온 타깃을 탭/클릭으로 격파. <b>황금 타깃 2배</b>, 폭탄 타깃은 건드리면 시간 손실</li>' +
    '<li>🧱 <b>에너지 바운스(BOUNCE)</b> — 하단 패들을 드래그/←→로 움직여 네온 볼을 튕겨 상단 <b>코어 블록 10개</b> 격파</li>' +
    '<li>🎵 <b>리듬 펄스(PULSE)</b> — 3레인으로 내려오는 노트를 <b>A·S·D / ←↓→</b> 또는 레인 탭으로 PERFECT/GREAT/GOOD 판정, 콤보 목표 달성</li>' +
    '<li>🐍 <b>스파크 체인(CHAIN)</b> — 스와이프로 궤적을 조종해 빛나는 오브를 <b>번호 순서대로</b> 먹어 몸길이를 늘림. 벽·꼬리 충돌 주의</li>' +
    '<li>👑 <b>파이널 코어(BOSS)</b> — 실드를 여닫는 네온 보스 코어. <b>황금 빈틈</b>에 맞춰 좌우로 이동하며 자동 연사로 코어 격파, 탄막은 피하기</li>' +
    '<li>⏱ <b>릴레이 규칙</b> — 스테이지마다 제한 시간(16~22초)과 목표가 있고, 클리어하면 <b>+3초 타임 보너스</b>를 다음 스테이지로 이월. 피격·실수는 <b>시간 손실</b></li>' +
    '<li>🔥 <b>릴레이 콤보 배수 ×1.0~×3.0</b> — 상단 <b>3단계 진행 트랙 HUD</b>(STAGE 1 → STAGE 2 → STAGE 3 👑) · 남은 시간 바 · 총점</li>' +
    '<li>✨ <b>STAGE CLEAR! → 1.8초 배턴 터치 전환 연출</b>, 3스테이지 완주 시 <b>👑 GRAND CHAMPION 트로피 + 팡파르</b>와 색종이 폭죽</li>' +
    '<li>👆 모바일·태블릿·PC — 드래그·탭·스와이프 + 키보드 <b>←↓→/A S D · Space · P/Esc 일시정지</b>(입력창 포커스 시 키 미가로챔)</li>' +
    '<li>🎬 60fps 캔버스 6종 아레나 연출 — 탄막 트레일·레이저 경고선·타깃 링·바운스 잔상·레인 빔·스네이크 그라데이션·보스 실드 아크 + WebAudio 합성음(포털 🔇 연동)</li>' +
    '<li>📊 점수에 따라 코인 최대 40 지급(<code>round(점수/90) + 클리어×5</code>) · 🏷 30종 돌파 기념 <b>NEW</b> 배지를 네온 양궁에서 릴레이로 이동 · 허브 CTA도 릴레이로 교체</li>' +
    '</ul>' +
    '<h4>v2.8 — 🏹 네온 양궁 마스터: 윈드 스나이프 신작 🎉 (총 29종)</h4>' +
    '<ul>' +
    '<li>🏹 <b>네온 양궁 마스터</b> — 원근감 있는 <b>네온 사격장</b>에서 바람을 읽고 쏘는 양궁. 거리는 라운드마다 <b>15m → 30m → 50m → 70m</b>로 멀어집니다</li>' +
    '<li>🌬️ <b>실시간 바람 벡터</b> — 수평·수직 바람이 화살을 밀고, 상단 <b>풍속계</b>(<code>WIND ◀ 3.4 m/s</code>)와 바람 입자로 세기·방향을 읽어 반대로 겨냥</li>' +
    '<li>🎯 <b>슬링샷 조준</b> — 화면 아무 곳이나 끌어 조준 + <b>파워 게이지</b> 충전, 손을 떼면 발사. 실시간 <b>탄도 점선 가이드</b>는 초반 라운드에 길고 고난도 라운드에 짧아집니다</li>' +
    '<li>🫁 <b>호흡 흔들림</b> — 오래 당길수록 조준선이 흔들려요. <b>🎯 FOCUS</b>(F)를 누르면 <b>2초간 흔들림 정지 + 확대 줌</b>, 쿨다운 6초</li>' +
    '<li>🎯 <b>과녁 진화</b> — 기본 10점 과녁 · 상하/좌우 <b>이동 과녁</b> · <b>회전 방패</b> 과녁 · <b>황금 사과/네온 드론</b> 보너스 · 매 3라운드 <b>보스 과녁</b>(코어 3연속 명중)</li>' +
    '<li>✨ <b>X-RING BULLSEYE</b> — 정중앙 명중 시 황금 스파크 + <b>슬로우모션</b> + 콤보 <b>×1.5~×4</b> + <b>화살 1발 회수</b>. 목표 점수 달성 시 다음 라운드 + <b>화살 3발</b></li>' +
    '<li>👆 모바일·태블릿·PC — 드래그 조준·발사, 키보드 <b>Space 발사 · ←→↑↓ 각도 · F 포커스 · P/Esc 일시정지</b>(입력창 포커스 시 키 미가로챔)</li>' +
    '<li>🎬 60fps 캔버스 — 원근 네온 레인 · 풍향 입자 · 활시위 텐션 · 화살 네온 궤적 · 명중 잔진동 · 링 플래시 · 화면 흔들림</li>' +
    '<li>🔊 WebAudio 합성음: 활 당김 삐걱 · 슈웅 발사 · 과녁 퍽 · 불스아이 차임 · 방패 챙 · 바람 앰비언트 (포털 🔇 연동)</li>' +
    '<li>📊 점수·코인(최대 40) 지급 · 🏷 29종 돌파 기념 <b>NEW</b> 배지를 네온 스피드 체스에서 양궁으로 이동 · 허브 CTA도 양궁으로 교체</li>' +
    '</ul>' +
    '<h4>v2.7 — ♟️ 네온 스피드 체스: 블리츠 AI 신작 🎉 (총 28종)</h4>' +
    '<ul>' +
    '<li>♟️ <b>네온 스피드 체스</b> — 8×8 <b>네온 글래스 보드</b>에서 AI와 겨루는 <b>풀 룰 체스</b>. 백은 시안·흑은 마젠타 네온으로 그린 커스텀 기물 6종</li>' +
    '<li>📜 <b>정식 규칙 전부</b> — 캐슬링(킹/퀸사이드) · <b>앙파상</b> · 폰 프로모션(퀸/룩/비숍/나이트 선택 모달) · 체크/체크메이트/스테일메이트 · <b>3회 동형·50수·기물 부족</b> 무승부</li>' +
    '<li>🤖 <b>AI 3단계</b> — 입문 / 중급 / <b>마스터</b>(알파-베타 + 기물 가치·위치 테이블 PST + 킬러 무브·캡처 정렬 + 퀵선스). <b>2인 로컬</b> 대전도 같은 화면에서</li>' +
    '<li>⚡ <b>시간 제한</b> — 블리츠 <b>3분 +2초</b> 피셔 · 래피드 <b>5분</b> · ♾ 무제한. 남은 10초부터 초읽기 틱, 시간패 판정까지</li>' +
    '<li>💡 <b>힌트</b>(최선 수 황금 화살표) · ↩ <b>무르기</b>(AI전 2수/2인전 1수) · <b>기보</b> · 잡은 기물 아이콘 + 점수 우위(<b>+3</b>) 표시</li>' +
    '<li>👆 모바일·태블릿·PC 완벽 지원 — <b>탭-탭</b>과 <b>드래그 드롭</b> 모두. 키보드 <b>방향키+Space · H 힌트 · U 무르기 · P/Esc 일시정지</b>(입력창 포커스 시 키 미가로챔)</li>' +
    '<li>🎬 60fps 캔버스 — 합법 수 네온 점·잡기 붉은 링·마지막 수 글로우·체크 킹 붉은 경고 펄스·캡처 스파크·체크메이트 황금 플래시</li>' +
    '<li>🔊 WebAudio 합성음: 착수 · 캡처 타격 · 캐슬링 · 승격 아르페지오 · 체크 경고 · 승리 팡파르 (포털 🔇 연동)</li>' +
    '<li>📊 점수·코인(최대 40) 지급 · 🏷 28종 돌파 기념 <b>NEW</b> 배지를 야식 셰프에서 체스로 이동 · 허브 CTA도 체스로 교체</li>' +
    '</ul>' +
    '<h4>v2.6 — 🍔 네온 야식 셰프: 스피드 오더 신작 🎉 (총 27종)</h4>' +
    '<ul>' +
    '<li>🍔 <b>네온 야식 셰프</b> — 야간 <b>네온 푸드트럭 키친</b>에서 최대 <b>3명 손님</b>의 야식 주문을 재료 6종으로 쌓아 서빙하는 <b>스피드 쿠킹 액션</b>. 웨이브마다 메뉴가 늘어납니다(치즈버거·핫도그 → 타코·야식 세트 → 더블버거·치즈 라면·치킨 박스 → 트리플 딜럭스)</li>' +
    '<li>🥩 <b>패티 굽기 타이밍</b> — 패티는 1.6초 만에 타 버립니다. 노릇노릇 <b>골든 구간</b>에서 🥩를 한 번 더 누르면 <b>GOLDEN</b> 판정(콤보 + 접시 보너스), 놓치면 <b>탄 맛</b>으로 점수가 뚝</li>' +
    '<li>⚡ <b>NEON FEAST 피버</b> — <b>5연속 퍼펙트 서빙</b> 시 8초간 모든 주문 점수 <b>×2.5</b> + <b>자동 골든 굽기</b> + <b>손님 인내심 정지</b>, 화면 테두리 네온과 게이지로 남은 시간 표시</li>' +
    '<li>👑 <b>VIP 3단 풀코스</b> — 매 3웨이브마다 제한 시간과 높은 보상을 건 VIP 손님. 3코스를 모두 내면 <b>웨이브 비례 보너스</b></li>' +
    '<li>👆 모바일 하단 <b>재료 6버튼 + 🗑️ 비우기 + 🛎️ 서빙!</b>(엄지 영역 큰 버튼) · 손님 카드 <b>직접 탭 서빙</b> · 스택 <b>아래로 스와이프 비우기</b> · PC는 <b>1~6 · Space/Enter · Backspace/C · P/Esc</b> (입력창 포커스 시 키 미가로챔)</li>' +
    '<li>🎬 60fps 캔버스 — 야간 네온 스카이라인·어닝 전구·주문 레일 티켓·재료 탄젠트 낙하·그릴 스파크·김·서빙 네온 궤적·퍼펙트 플래시/화면 흔들림</li>' +
    '<li>🔊 WebAudio 합성음: 그릴 치이익 · 재료 톡톡 · 골든 차임 · <b>서빙 벨 딩동</b> · 퍼펙트 아르페지오 · 피버 팡파르 (포털 🔇 연동)</li>' +
    '<li>📊 점수·웨이브·콤보·❤ 3개 HUD, 결과 카드에 점수·서빙·퍼펙트·최고 콤보·도달 웨이브·코인(최대 40)</li>' +
    '<li>🏷 27종 돌파 기념의 <b>NEW</b> 배지를 카운터 복싱에서 내리고 새 야식 셰프에만 표시 · 허브 CTA도 셰프로 교체</li>' +
    '</ul>' +
    '<h4>v2.5 — 🥊 네온 카운터 복싱: 펀치 &amp; 위빙 신작 🎉 (총 26종)</h4>' +
    '<ul>' +
    '<li>🥊 <b>네온 카운터 복싱</b> — 1인칭 <b>네온 링 아레나</b>에서 상대 복서와 맞붙는 <b>카운터 파이팅</b>. 라운드마다 색·체력·패턴이 진화하고 <b>3라운드마다 챔피언 보스</b>(골드 챔피언 → 크림슨 타이탄 → 바이올렛 오버로드)</li>' +
    '<li>👀 <b>공격 4종 텔레그래프</b> — <b>왼손 잽</b>(◀▶ 아무 쪽 회피) · <b>오른손 훅</b>(예고 화살표 방향 회피) · <b>어퍼컷</b>(🛡 가드) · <b>가드 브레이크</b>(가드 금지, 회피 필수). 붉은/노란 경고 실루엣 + 예고음 + <b>금색 JUST 구간이 있는 타이머 링</b></li>' +
    '<li>⚡ <b>저스트 회피·가드 → 슬로우 모션 + 황금 카운터 링</b> — 0.95초 안에 펀치를 꽂으면 <b>2.5배 크리티컬</b> + 스턴 대량 누적. 스턴 게이지가 차면 <b>⚡ RUSH 피니시 타임</b>(3초 연타 콤보 폭발)</li>' +
    '<li>👆 모바일 하단 대형 패드 <b>◀ 좌회피 · 🛡 가드 · ▶ 우회피 · 🥊 펀치 · ⚡ 카운터 어퍼</b> + 화면 <b>좌우 스와이프 회피</b>·<b>탭 펀치</b> · PC는 <b>A/← · D/→ · S/↓ · J/Z/Space · K/X · P/Esc</b></li>' +
    '<li>🎬 60fps 캔버스 — 링 원근 그리드 · 스포트라이트 · 관중 보케 · 글러브 잔상 · 스파크 파티클 · <b>히트 스톱·화면 흔들림</b> · KO 슬로우 연출 · 피격 플래시</li>' +
    '<li>🔊 WebAudio 합성음: 묵직한 타격 · 훅 바람소리 · 가드 클랭 · 저스트 타임워프 · 스턴 차임 · <b>링 벨</b> · <b>KO 팡파르</b> (포털 🔇 연동)</li>' +
    '<li>📊 라운드·점수·상대 HP바·콤보·<b>STUN 게이지</b>·HP·스태미나, 결과 카드에 점수·도달 라운드·최고 기록·카운터/JUST 수·코인 최대 40</li>' +
    '<li>🏷 26종 돌파 기념의 <b>NEW</b> 배지를 궤도 슈터에서 내리고 새 카운터 복싱에만 표시 · 허브 CTA도 복싱으로 교체</li>' +
    '</ul>' +
    '<h4>v2.4 — 🚀 네온 궤도 슈터: 360° 코어 디펜스 신작 🎉 (총 25종)</h4>' +
    '<ul>' +
    '<li>🚀 <b>네온 궤도 슈터</b> — 중앙 <b>에너지 코어</b>를 지키며 <b>360° 궤도</b>를 도는 네온 전투기 슈팅 디펜스. 궤도에 붙어 돌면서 <b>자동 연사</b>, 적이 어디서 오든 그쪽으로 돌아 사격</li>' +
    '<li>👆 <b>◀ 회전 / ▶ 회전 / ⚡ EMP / 🔄 방향전환·대시</b> 하단 버튼 + 화면 <b>드래그</b> + <b>조준 방향 탭</b>(누르고 있으면 계속 회전) · PC는 <b>A/D · ←/→</b></li>' +
    '<li>🛸 <b>적 4종 + 보스</b> — 부서지는 <b>소행성</b>, 둘로 갈라지는 <b>네온 큐브</b>, 코어로 <b>돌진하는 스피더</b>(붉은 텔레그래프), 궤도 밖에서 <b>저격하는 드론</b></li>' +
    '<li>👑 <b>매 3웨이브 거대 궤도 보스</b> — HP 바 + 회전 탄막(원형 폭발 · 3점사) · HP 55% 이하 <b>OVERDRIVE</b>로 탄막 강화 + 소행성 소환</li>' +
    '<li>💠 적이 떨어뜨리는 <b>에너지 오브</b> → 레벨업마다 <b>3선 택 강화 카드</b> — 🔱트윈 샷 · 🚀호밍 미사일 · 🛰️궤도 위성 포탑 · 🔺피어싱 레이저 · ⚡연사 · 💠EMP 코일 · 🌀추진기 · 💖코어 실드 회복</li>' +
    '<li>⚡ <b>EMP 충격파</b> — 게이지가 차면 Space/버튼으로 발동, 화면 전체 탄막 소거 + 전방위 피해 + 0.9초 스턴 · 🔄 <b>대시</b>는 방향을 뒤집고 0.42초 무적으로 궤도를 순간 가속</li>' +
    '<li>🎬 60fps 캔버스 <b>별빛 궤도 패럴랙스 · 탄도 트레일 · 폭발 파티클 · 히트 스톱 · 화면 흔들림 · 코어 피격 플래시 · EMP 충격파 링</b> + 레이저 연사·폭발·레벨업 차임·보스 경고·EMP까지 WebAudio 합성(포털 🔇 연동)</li>' +
    '<li>📊 상단 <b>점수·웨이브·코어 10칸·LV/XP</b>, <b>콤보 배수 ×3.0</b>까지, 보스 HP 바 · 결과 카드에 점수·도달 웨이브·최고 기록 · 코인 최대 40 · 통산 전적 저장</li>' +
    '<li>🏷 25종 돌파 기념의 <b>NEW</b> 배지를 리액션 아레나에서 내리고 새 궤도 슈터에만 표시 · 허브 CTA도 궤도 슈터로 교체</li>' +
    '</ul>' +
    '<h4>v2.3 — ⚡ 네온 리액션 아레나: 반사신경 배틀 신작 🎉 (총 24종)</h4>' +
    '<ul>' +
    '<li>⚡ <b>네온 리액션 아레나</b> — <b>5라운드 반사신경 배틀</b>. 붉은 대기 화면이 시안으로 번쩍이는 순간 <b>0.001초 단위</b>로 터치하는 순발력 아케이드</li>' +
    '<li>🚦 <b>고/노고 트랩</b> — 핑크·노랑 <b>페이크를 참아내고</b> 진짜 <b>에메랄드 GO!</b> 신호에만 반응. 6개 신호 중 3개가 함정</li>' +
    '<li>🎯 <b>3×3 멀티 타겟 러시</b> — 무작위로 켜지는 네온 노드를 <b>8연속</b> 빠르게 타격(1~9 키도 지원) · ◎ <b>수축 링 퍼펙트</b> — 줄어드는 링이 타겟과 겹치는 순간 탭해 <b>PERFECT / GREAT / GOOD</b> 판정</li>' +
    '<li>🔥 <b>피니시 하이퍼 연타</b> — 3초간 콤보 연타로 배수 <b>×1.0 → ×5.0</b> 폭발, 마지막 보너스 점수까지</li>' +
    '<li>🎬 60fps 캔버스 <b>펄스 파동 · 충격파 · 파티클 대폭발 · 화면 흔들림</b> · 대기 심박음 · GO 차임 · 부정출발 버저 · 히트/퍼펙트 차임까지 WebAudio 합성(포털 🔇 연동)</li>' +
    '<li>📊 라운드마다 <b>ms 반응속도 · 정확도 · 실시간 등급(S+/S/A/B/C) · 콤보 배수</b>, 최종 <b>종합 점수 & 평균 반응속도</b> 결과 카드 · 최고 기록·통산 전적 저장</li>' +
    '<li>⚔ <b>VS 네온 AI 라이벌</b> — 라운드마다 ms로 맞붙어 <b>5판 승부</b> · 🎯 솔로 5라운드 아레나(종합 점수 도전)</li>' +
    '<li>⌨️ 화면 아무 곳이나 <b>TAP</b> · <b>Space / Enter</b> · 타겟은 <b>1~9</b> · 모바일 390×844에서 스크롤 없이 한 화면 · 🏷 NEW 배지는 다이스 포커에서 새 아레나로 이동</li>' +
    '</ul>' +
    '<h4>v2.2 — 🎲 네온 다이스 포커: 야추 콤보 신작 🎉 (총 23종)</h4>' +
    '<ul>' +
    '<li>🎲 <b>네온 다이스 포커: 야추 콤보</b> — 주사위 5개를 굴려 <b>12족보</b>를 채우는 주사위 전략. 첫 굴림 + <b>리롤 3회</b>, 원하는 주사위만 <b>HOLD</b></li>' +
    '<li>⚔ <b>VS 네온 딜러 6라운드</b> — 나와 딜러가 번갈아 한 손씩 굴려 각자 빈 칸에 기록하고 합계로 승부 · 🎯 <b>솔로 하이 스코어 12라운드</b>(12족보 전부 채우기)</li>' +
    '<li>🎬 <b>60fps 캔버스 물리 굴림</b> — 주사위가 회전·바운스하며 네온 트레이를 튀고, HOLD 하면 <b>금빛 자석 레일</b>로 끌려 올라가 잠금 테두리가 켜져요</li>' +
    '<li>📊 <b>족보 미리보기</b> — 지금 주사위로 각 칸에 몇 점이 들어가는지 실시간 표시 + <b>추천 최고 점수 칸</b>이 은은하게 깜박입니다</li>' +
    '<li>🔥 높은 족보엔 <b>네온 파티클 대폭발 + 화면 흔들림 + COMBO 배지 + 보너스 칩</b> — 야추 50점엔 팡파르까지</li>' +
    '<li>🎁 상단 6족보 합계 <b>63점</b>을 넘기면 <b>+35 보너스</b> · 풀하우스 25 · S.스트레이트 30 · L.스트레이트 40 · 포카드 · <b>네온 야추 50</b></li>' +
    '<li>⌨️ <b>Space</b> 굴리기 · <b>1~5</b> 주사위 홀드 · <b>Enter</b> 확정 · 모바일은 탭 한 번에 굴리고 두 번 눌러 확정</li>' +
    '<li>🏷 22종 돌파 기념의 <b>NEW</b> 배지를 오델로에서 내리고 새 다이스 포커에만 표시</li>' +
    '</ul>' +
    '<h4>v2.1 — ♟️ 네온 오델로 Pro: AI 전략 보드 신작 🎉 (총 22종)</h4>' +
    '<ul>' +
    '<li>♟️ <b>네온 오델로 Pro</b> — 8×8 네온 사이버 보드에서 돌을 뒤집는 <b>전략 보드</b>. 시안(선공) 대 핑크-퍼플(후공)</li>' +
    '<li>🎬 <b>3D 스케일X 플립</b> — 뒤집히는 돌이 축을 중심으로 회전하며 색이 바뀌고, 놓은 칸에서 가까운 순서로 <b>연쇄 플립</b> + 네온 파티클이 터져요</li>' +
    '<li>🤖 <b>AI 3단계</b> — 🟢 쉬움(코너 선호 휴리스틱) · 🔵 보통(알파-베타 3수) · 🔴 <b>프로</b>(코너 100 · X스퀘어 -25 · C스퀘어 -12 위치가중 + 가동성 미니맥스, 깊이 4~5, 종반 완전탐색, <b>120ms 시간제한</b>으로 멈춤 없음)</li>' +
    '<li>👥 <b>2인 로컬 대전</b>과 <b>선공(시안)/후공(핑크) 선택</b> — 후공을 고르면 AI가 먼저 둡니다</li>' +
    '<li>💡 <b>유효 칸 네온 링</b>과 <b>뒤집힐 돌 개수</b> 미리보기 · <b>힌트</b>(최선 수 추천) · <b>무르기</b>(AI 응수까지 되돌려 내 차례로) · <b>새 판</b></li>' +
    '<li>📊 상단 <b>돌 수 게이지 바</b> · 현재 턴 표시 · <b>자동 패스 배너</b> — 양쪽 다 둘 곳이 없거나 64칸이 차면 승패 판정</li>' +
    '<li>🏆 점수 = 내 돌 × 20 + 차이 보너스 + 난이도 보너스(보통 +60 · 프로 +150) · 승리 시 코인 최대 40 · 최고 기록과 통산 전적 저장</li>' +
    '<li>🏷 21종 돌파 기념의 <b>NEW</b> 배지를 뱀서라이크에서 내리고 새 오델로에만 표시</li>' +
    '</ul>' +
    '<h4>v2.0 — 🗡️ 네온 뱀서라이크: 웨이브 서바이벌 신작 🎉 (총 21종)</h4>' +
    '<ul>' +
    '<li>🗡️ <b>네온 뱀서라이크</b> — 화면 어디를 눌러도 그 자리에 <b>반투명 조이스틱</b>이 떠서 360도 이동, 무기는 <b>자동으로</b> 발사되는 웨이브 생존 액션</li>' +
    '<li>⚔ <b>자동 공격 무기 4종</b> — 🗡️ 플라즈마 단검(기본) · 🛰️ 회전 위성 오브 · ⚡ 체인 라이트닝 · 〰️ 네온 펄스 파동을 레벨업으로 해금·강화(각 Lv.5)</li>' +
    '<li>🧲 <b>패시브 2종</b> — 자석 범위 · 신속(이동+공격 속도), 그리고 하트 회복 카드까지</li>' +
    '<li>💎 적이 떨어뜨리는 <b>경험치 젬</b>(시안 1 · 골드 5)을 먹으면 상단 EXP 게이지가 차고, <b>레벨업 순간 3장의 스킬 카드</b>가 떠요 — 탭하거나 <b>1·2·3</b> 키</li>' +
    '<li>👑 <b>30초마다 엘리트/보스 웨이브</b> — 보스를 잡으면 <b>젬 대량 드롭 + 자석 피버</b>로 젬이 몰려옵니다</li>' +
    '<li>🌌 <b>무한 스크롤 네온 그리드</b> 아레나(플레이어 추적 카메라) · 데미지 숫자 · 치명타 · 처치 파티클 · 피격 플래시 · 60fps 캔버스</li>' +
    '<li>⏸ 폰용 <b>일시정지</b> 버튼 · 키보드 <b>WASD/방향키</b> · 게임오버에 <b>생존 시간·처치·점수</b>와 최고 기록·코인(최대 40)</li>' +
    '<li>🏷 20종 돌파 기념의 <b>NEW</b> 배지를 블랙잭에서 내리고 새 뱀서라이크에만 표시</li>' +
    '</ul>' +
    '<h4>v1.9 — 🏆 업적 12종 · 📋 일일 미션 · 🎨 네온 테마 상점 5종 🎉</h4>' +
    '<ul>' +
    '<li>🎨 <b>네온 테마 상점</b> — 🌌 네온 사이버(무료) · 🌸 네온 블라썸(50) · 💚 매트릭스 그린(80) · 👑 골드 로열(120) · 🌈 오로라 프리즘(200) 코인</li>' +
    '<li>✨ 테마를 사면 <b>포털 전체 색</b>(배경·글로우·카드·버튼)이 그 자리에서 바뀌고 <b>이 기기에 저장</b>돼요. 구매 전에 <b>미리보기</b>로 먼저 입혀 볼 수 있어요</li>' +
    '<li>📋 <b>일일 미션 3종</b> — 매일 날짜에 맞춰 새로 열리는 미션(판 수 · 서로 다른 게임 수 · 오늘 모은 코인). 달성하면 <b>[보상 받기]</b>로 코인 지급</li>' +
    '<li>🏆 <b>포털 업적 12종</b> — 첫 판부터 3·10·30판, 서로 다른 게임 3·7·15종, 누적 코인 50·200·500, 테마 구매, 즐겨찾기 3개까지</li>' +
    '<li>🎉 업적을 깨면 <b>상단 네온 알림</b>이 뜨고, 업적 탭에서 <b>진행도 게이지</b>와 <b>보상 수령</b>을 확인할 수 있어요</li>' +
    '<li>🔴 미수령 보상이 있으면 히어로의 <b>📋·🏆·🎨 버튼에 뱃지 점</b>이 깜박여요</li>' +
    '<li>🔧 기존 20종 게임은 한 줄도 건드리지 않고 <code>api.addPlay / addCoins / setBest</code> 훅으로만 카운트했어요</li>' +
    '</ul>' +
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
      if (multi && multi.kind === 'simul') {
        simFrames().forEach(function (f) {
          try { f.contentWindow.postMessage({ gl: 'sim', t: 'sound', v: state.sound ? 0 : 1 }, '*'); } catch (e) { }
        });
      }
      if (state.sound) { SFX.unlock(); SFX.coin(); toast('🔊 사운드 켜짐'); }
      else toast('🔇 사운드 꺼짐');
    }
    document.getElementById('glSoundBtn').addEventListener('click', toggleSound);
    document.getElementById('glStageSoundBtn').addEventListener('click', toggleSound);

    // 패치노트
    document.getElementById('glNotesBtn').addEventListener('click', openNotes);
    document.getElementById('glModalClose').addEventListener('click', closeNotes);
    modal.addEventListener('click', function (e) { if (e.target === modal) closeNotes(); });

    // v1.9 메타 패널 (업적 · 일일 미션 · 테마 상점)
    document.getElementById('glMissionBtn').addEventListener('click', function () { openPanel('mission'); });
    document.getElementById('glAchBtn').addEventListener('click', function () { openPanel('ach'); });
    document.getElementById('glShopBtn').addEventListener('click', function () { openPanel('shop'); });
    document.getElementById('glPanelClose').addEventListener('click', closePanel);
    panelEl.addEventListener('click', function (e) { if (e.target === panelEl) closePanel(); });
    panelTabs.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.gl-ptab') : null;
      if (!b || !b.dataset.tab) return;
      panelTab = b.dataset.tab;
      SFX.tap();
      renderPanel();
    });
    panelBody.addEventListener('click', onPanelBodyClick);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panelOpen) { closePanel(); return; }
      if (e.key === 'Escape' && !modal.hidden) { closeNotes(); return; }
    });

    // 히어로 버튼
    document.getElementById('glFeaturedPlay').addEventListener('click', function () { openGame('neon-battleship', true); });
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
    window.addEventListener('resize', function () {
      if (multi && multi.kind === 'simul') layoutSim();
      if (current && current.inst && current.inst.resize) { try { current.inst.resize(); } catch (e) { } }
    });

    // 페이지 숨김 시 자동 일시정지(백그라운드 소음·시간 흐름 방지)
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden || !current) return;
      if (pauseSupported()) setGamePaused(true);
      else if (current.inst && current.inst.pause) { try { current.inst.pause(); } catch (e) { } }
    });

    // 무대 일시정지 버튼
    var stagePauseBtn = document.getElementById('glStagePauseBtn');
    if (stagePauseBtn) stagePauseBtn.addEventListener('click', function () { setGamePaused(!gamePaused); SFX.tap(); });

    // v4.9 · 로컬 멀티 인원 선택 칩
    var mbar = multiBar();
    if (mbar) {
      mbar.addEventListener('click', function (e) {
        var chip = e.target.closest ? e.target.closest('.gl-multi-chip') : null;
        if (!chip || !current) return;
        SFX.unlock(); SFX.tap();
        applyMultiMode(Number(chip.dataset.n));
      });
      var endBtn = document.getElementById('glMultiEndBtn');
      if (endBtn) endBtn.addEventListener('click', function () {
        SFX.tap();
        if (multi && multi.kind === 'simul') settleSimul();
        else endTurnManual();
      });
      var modes = document.getElementById('glMultiModes');
      if (modes) modes.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('.gl-multi-mode') : null;
        if (!b || !current) return;
        SFX.unlock(); SFX.tap();
        var n = multi ? multi.n : (current && multiMeta(current.def.id).max >= 2 ? 2 : 1);
        if (n < 2) n = 2;
        applyMultiMode(n, b.dataset.mode === 'relay' ? 'relay' : 'simul');
      });
    }

    syncSound();
    syncStats();
    initMeta();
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
    meta: {
      themes: THEMES,
      achievements: ACHS,
      missions: dailyMissions,
      applyTheme: applyTheme,
      openPanel: openPanel,
      closePanel: closePanel
    },
    // 테스트용 훅
    _debug: {
      openGame: openGame,
      closeGame: closeGame,
      renderGrid: renderGrid,
      isPlaying: function () { return !!current; },
      currentId: function () { return current ? current.def.id : null; },
      inst: function () { return current ? current.inst : null; },
      openPanel: openPanel,
      closePanel: closePanel,
      panelOpen: function () { return panelOpen; },
      panelTab: function () { return panelTab; },
      setPanelTab: function (t) { panelTab = t; renderPanel(); },
      multi: function () {
        return multi ? {
          id: multi.def.id, n: multi.n, kind: multi.kind, mode: multi.mode, turn: multi.turn,
          live: multi.live, locked: multi.locked, scores: multi.scores.slice(),
          over: (multi.over || []).slice(), turnScore: multi.turnScore,
          frames: simFrames().length
        } : null;
      },
      setMulti: function (n, mode) { applyMultiMode(n, mode); return multi ? { n: multi.n, kind: multi.kind } : 1; },
      settle: function () { settleSimul(); },
      simScores: function () {
        if (!multi || multi.kind !== 'simul') return null;
        return { scores: multi.scores.slice(), over: multi.over.slice() };
      },
      endTurn: function () { endTurnManual(); },
      beginTurn: function (i) { beginRelayTurn(i); },
      multiMeta: function (id) { return multiMeta(id); },
      meta: {
        today: dayKey,
        missions: dailyMissions,
        missionsFor: missionsFor,
        missionProgress: missionProgress,
        missionReady: missionReady,
        achVal: achVal,
        achList: ACHS,
        claimMission: claimMission,
        claimAch: claimAch,
        buyTheme: buyTheme,
        equipTheme: equipTheme,
        previewTheme: previewTheme,
        previewing: function () { return previewId; },
        summary: metaSummary,
        resetDaily: function (date, plays, coins) {
          state.daily = normalizeDaily({ date: date || dayKey(), plays: plays || {}, coins: coins || 0, records: 0, claimed: [] });
          save(); afterProgress();
        },
        checkAchievements: checkAchievements,
        refresh: function () { updateHeroTools(); if (panelOpen) renderPanel(); }
      }
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
