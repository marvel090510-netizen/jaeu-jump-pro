/* ============================================================
   🌟 재우의 게임랜드 v5.9 — 동시 대전 임베드 코어
   ------------------------------------------------------------
   embed.html 전용 초경량 GameLand 셰임.
   게임 모듈이 쓰는 U · FX(Particles/Shaker) · SFX 만 그대로 제공하고,
   포털 저장소·업적·미션은 건드리지 않는다(iframe 안에서 완전 격리).
   ============================================================ */
(function () {
  'use strict';

  var U = {
    clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    rand: function (a, b) { return a + Math.random() * (b - a); },
    randi: function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick: function (arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    num: function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); },
    now: function () { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  };

  /* ---------------- 파티클 ---------------- */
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

  /* ---------------- WebAudio 신스 ---------------- */
  var SFX = (function () {
    var ctx = null, master = null, noiseBuf = null, muted = false;

    function ac() {
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = muted ? 0 : 0.34;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') { try { var pr = ctx.resume(); if (pr && pr.catch) pr.catch(function () { }); } catch (e) { } }
      return ctx;
    }
    function env(node, t0, dur, peak) {
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      node.connect(g); g.connect(master);
      return g;
    }
    function tone(freq, dur, type, peak, slideTo, delay) {
      if (muted) return;
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      o.type = type || 'square';
      o.frequency.setValueAtTime(Math.max(30, freq), t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      env(o, t0, dur, peak == null ? 0.13 : peak);
      o.start(t0); o.stop(t0 + dur + 0.02);
    }
    function noise(dur, peak, freq) {
      if (muted) return;
      var c = ac(); if (!c) return;
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      var src = c.createBufferSource(); src.buffer = noiseBuf;
      var f = c.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(freq || 1800, c.currentTime);
      f.frequency.exponentialRampToValueAtTime(180, c.currentTime + dur);
      src.connect(f);
      env(f, c.currentTime, dur, peak == null ? 0.16 : peak);
      src.start(c.currentTime); src.stop(c.currentTime + dur + 0.02);
    }

    var S = {
      unlock: function () { ac(); },
      setMute: function (v) { muted = !!v; if (master) { try { master.gain.value = muted ? 0 : 0.34; } catch (e) { } } },
      isMuted: function () { return muted; }
    };
    /* 게임이 부르는 45개 사운드 이름 — 이름별 음색을 표로 정의 */
    var V = {
      tap: function () { tone(880, 0.05, 'square', 0.1); },
      click: function () { tone(520, 0.045, 'square', 0.09); },
      tick: function () { tone(1250, 0.03, 'square', 0.07); },
      count: function () { tone(660, 0.09, 'triangle', 0.1); },
      coin: function () { tone(988, 0.07, 'triangle', 0.12); tone(1319, 0.09, 'triangle', 0.1, null, 0.06); },
      score: function () { tone(740, 0.07, 'triangle', 0.1); },
      power: function () { tone(220, 0.2, 'sawtooth', 0.1, 660); },
      combo: function () { tone(620, 0.09, 'square', 0.1); tone(830, 0.09, 'square', 0.09, null, 0.05); },
      fever: function () { tone(523, 0.1, 'sawtooth', 0.1); tone(659, 0.1, 'sawtooth', 0.1, null, 0.08); tone(880, 0.16, 'sawtooth', 0.1, null, 0.16); },
      win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.16, 'triangle', 0.13, null, i * 0.09); }); },
      finale: function () { [392, 523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.2, 'triangle', 0.13, null, i * 0.1); }); },
      lose: function () { [440, 349, 262].forEach(function (f, i) { tone(f, 0.18, 'sawtooth', 0.1, null, i * 0.11); }); },
      over: function () { [392, 311, 233].forEach(function (f, i) { tone(f, 0.2, 'sawtooth', 0.11, null, i * 0.12); }); },
      boom: function () { noise(0.28, 0.18, 2400); },
      smash: function () { noise(0.16, 0.16, 3200); tone(150, 0.13, 'sawtooth', 0.1, 60); },
      hit: function () { tone(320, 0.06, 'square', 0.11, 180); },
      kill: function () { tone(200, 0.12, 'sawtooth', 0.1, 80); noise(0.12, 0.1, 1500); },
      shot: function () { tone(700, 0.07, 'square', 0.1, 300); },
      fire: function () { tone(520, 0.09, 'sawtooth', 0.1, 180); },
      laser: function () { tone(1400, 0.12, 'sawtooth', 0.08, 300); },
      zap: function () { tone(1800, 0.06, 'square', 0.08, 500); },
      bounce: function () { tone(420, 0.06, 'triangle', 0.1, 620); },
      drop: function () { tone(400, 0.08, 'triangle', 0.09, 200); },
      place: function () { tone(300, 0.06, 'square', 0.08); },
      brick: function () { noise(0.1, 0.1, 2200); },
      build: function () { tone(480, 0.09, 'triangle', 0.09); },
      merge: function () { tone(560, 0.09, 'triangle', 0.1); tone(760, 0.11, 'triangle', 0.09, null, 0.06); },
      stone: function () { noise(0.06, 0.1, 900); tone(220, 0.05, 'square', 0.07); },
      invalid: function () { tone(180, 0.12, 'sawtooth', 0.1, 120); },
      danger: function () { tone(330, 0.1, 'square', 0.1); tone(330, 0.1, 'square', 0.1, null, 0.14); },
      alarm: function () { tone(880, 0.09, 'square', 0.09); tone(660, 0.09, 'square', 0.09, null, 0.11); },
      waveHorn: function () { tone(260, 0.3, 'sawtooth', 0.1, 320); },
      shake: function () { noise(0.08, 0.09, 1200); },
      graze: function () { tone(1500, 0.045, 'triangle', 0.07); },
      splash: function () { noise(0.2, 0.12, 1400); },
      reel: function () { tone(900, 0.05, 'square', 0.07); tone(1100, 0.05, 'square', 0.07, null, 0.05); },
      railFire: function () { tone(300, 0.14, 'sawtooth', 0.1, 700); },
      hold: function () { tone(500, 0.05, 'triangle', 0.06); },
      frostPing: function () { tone(1600, 0.1, 'triangle', 0.08, 2200); },
      fishFlee: function () { tone(400, 0.12, 'triangle', 0.08, 250); },
      fishCatch: function () { tone(700, 0.08, 'triangle', 0.1); tone(980, 0.12, 'triangle', 0.09, null, 0.07); },
      dash: function () { noise(0.12, 0.08, 2600); },
      cast: function () { tone(600, 0.12, 'triangle', 0.09, 900); },
      bite: function () { tone(240, 0.07, 'square', 0.1, 160); }
    };
    Object.keys(V).forEach(function (k) { S[k] = V[k]; });
    /* 표에 없는 이름이 와도 조용히 동작하도록 안전망 */
    if (typeof Proxy === 'function') {
      S = new Proxy(S, {
        get: function (t, k) {
          if (k in t) return t[k];
          if (typeof k === 'string') return function () { tone(700, 0.05, 'square', 0.07); };
          return undefined;
        }
      });
    }
    return S;
  })();

  window.GLE = { U: U, FX: { Particles: Particles, Shaker: Shaker }, SFX: SFX };
})();
