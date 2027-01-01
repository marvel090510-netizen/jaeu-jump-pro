/* 파크 브롤 3D ⚡ — audio.js
 * WebAudio 아케이드 SFX + 경쾌한 BGM 합성. 외부 오디오 파일 0개.
 * 기본 소리 켜짐. 음소거는 버튼으로만 토글되며 localStorage에 영구 저장하지 않는다.
 */
(function () {
  'use strict';

  var A = {
    ctx: null, master: null, sfxGain: null, musicGain: null, noiseBuf: null,
    muted: false, unlocked: false, bgmOn: false, _bgmTimer: null, _step: 0, _nextT: 0
  };

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function ensure() {
    if (A.ctx) return A.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      A.ctx = new AC();
      A.master = A.ctx.createGain();
      A.master.gain.value = A.muted ? 0 : 0.85;
      A.master.connect(A.ctx.destination);
      A.sfxGain = A.ctx.createGain(); A.sfxGain.gain.value = 0.9; A.sfxGain.connect(A.master);
      A.musicGain = A.ctx.createGain(); A.musicGain.gain.value = 0.34; A.musicGain.connect(A.master);
      // 1초 화이트 노이즈 버퍼
      var len = A.ctx.sampleRate * 1.0;
      A.noiseBuf = A.ctx.createBuffer(1, len, A.ctx.sampleRate);
      var d = A.noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { A.ctx = null; }
    return A.ctx;
  }

  function unlock() {
    var c = ensure();
    if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) {} }
    A.unlocked = true;
    if (A.bgmOn) scheduleBgm();
  }

  function setMuted(m) {
    A.muted = !!m;
    if (A.master) {
      var t = A.ctx.currentTime;
      A.master.gain.cancelScheduledValues(t);
      A.master.gain.setTargetAtTime(A.muted ? 0 : 0.85, t, 0.02);
    }
  }
  function toggleMute() { setMuted(!A.muted); return A.muted; }

  // ---------- 기본 합성기 ----------
  function tone(o) {
    var c = A.ctx; if (!c) return;
    var t0 = c.currentTime + (o.delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + o.d);
    var v = o.v === undefined ? 0.3 : o.v;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.012, o.d * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.d);
    osc.connect(g); g.connect(o.dest || A.sfxGain);
    osc.start(t0); osc.stop(t0 + o.d + 0.03);
  }
  function noise(o) {
    var c = A.ctx; if (!c || !A.noiseBuf) return;
    var t0 = c.currentTime + (o.delay || 0);
    var src = c.createBufferSource(); src.buffer = A.noiseBuf;
    var f = c.createBiquadFilter(); f.type = o.ft || 'lowpass';
    f.frequency.setValueAtTime(o.f || 1200, t0);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.f2), t0 + o.d);
    f.Q.value = o.q || 0.8;
    var g = c.createGain();
    var v = o.v === undefined ? 0.25 : o.v;
    g.gain.setValueAtTime(v, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.d);
    src.connect(f); f.connect(g); g.connect(o.dest || A.sfxGain);
    src.start(t0); src.stop(t0 + o.d + 0.03);
  }

  // ---------- SFX ----------
  var SFX = {
    shoot_brick: function () {
      noise({ ft: 'bandpass', f: 900, f2: 220, d: 0.2, v: 0.3, q: 1.1 });
      tone({ type: 'sine', f: 120, f2: 46, d: 0.2, v: 0.4 });
      tone({ type: 'triangle', f: 620, f2: 380, d: 0.14, v: 0.16, delay: 0.05 });
    },
    shoot_nox: function () {
      tone({ type: 'triangle', f: 1250, f2: 1900, d: 0.07, v: 0.2 });
      noise({ ft: 'highpass', f: 2400, d: 0.09, v: 0.16 });
      tone({ type: 'triangle', f: 1250, f2: 1900, d: 0.07, v: 0.18, delay: 0.09 });
      noise({ ft: 'highpass', f: 2600, d: 0.08, v: 0.13, delay: 0.09 });
    },
    shoot_morta: function () {
      tone({ type: 'sine', f: 150, f2: 42, d: 0.24, v: 0.5 });
      noise({ ft: 'lowpass', f: 700, f2: 180, d: 0.16, v: 0.28 });
    },
    shoot_veil: function () {
      tone({ type: 'sawtooth', f: 1700, f2: 260, d: 0.16, v: 0.2 });
      tone({ type: 'square', f: 2600, f2: 900, d: 0.05, v: 0.08 });
      noise({ ft: 'highpass', f: 3000, d: 0.1, v: 0.12 });
    },
    shoot_jet: function () {
      tone({ type: 'sine', f: 980, f2: 1500, d: 0.07, v: 0.2 });
      noise({ ft: 'highpass', f: 2600, d: 0.05, v: 0.1 });
      tone({ type: 'triangle', f: 620, f2: 900, d: 0.05, v: 0.1, delay: 0.02 });
    },
    shoot_miso: function () {
      tone({ type: 'triangle', f: 430, f2: 700, d: 0.14, v: 0.24 });
      noise({ ft: 'bandpass', f: 760, f2: 320, d: 0.16, v: 0.2, q: 1.2 });
      tone({ type: 'sine', f: 900, f2: 1200, d: 0.08, v: 0.1, delay: 0.05 });
    },
    shoot_volt: function () {
      tone({ type: 'sawtooth', f: 1500, f2: 340, d: 0.12, v: 0.2 });
      tone({ type: 'square', f: 700, f2: 2100, d: 0.06, v: 0.08, delay: 0.02 });
      noise({ ft: 'highpass', f: 2800, d: 0.1, v: 0.14 });
    },
    shoot_imp: function () {
      noise({ ft: 'bandpass', f: 950, f2: 300, d: 0.17, v: 0.28, q: 1.0 });
      tone({ type: 'sine', f: 230, f2: 80, d: 0.14, v: 0.26 });
    },
    heal: function () {
      tone({ type: 'sine', f: midi(76), d: 0.12, v: 0.16 });
      tone({ type: 'triangle', f: midi(81), d: 0.2, v: 0.18, delay: 0.06 });
    },
    overdrive: function () {
      tone({ type: 'sawtooth', f: 200, f2: 1400, d: 0.32, v: 0.2 });
      [72, 76, 79, 84].forEach(function (n, i) { tone({ type: 'square', f: midi(n), d: 0.1, v: 0.1, delay: 0.08 + i * 0.06 }); });
      noise({ ft: 'highpass', f: 1600, f2: 4600, d: 0.3, v: 0.16 });
    },
    vortex: function () {
      tone({ type: 'sawtooth', f: 120, f2: 44, d: 0.5, v: 0.24 });
      noise({ ft: 'bandpass', f: 300, f2: 1900, d: 0.46, v: 0.2, q: 2.2 });
      tone({ type: 'sine', f: 640, f2: 120, d: 0.4, v: 0.12, delay: 0.05 });
    },
    doll_boom: function () {
      noise({ ft: 'bandpass', f: 1500, f2: 240, d: 0.3, v: 0.36, q: 1.0 });
      tone({ type: 'sine', f: 150, f2: 40, d: 0.3, v: 0.42 });
    },
    slash: function () {
      noise({ ft: 'bandpass', f: 380, f2: 1900, d: 0.15, v: 0.22, q: 1.5 });
    },
    hit: function () {
      tone({ type: 'square', f: 360, f2: 130, d: 0.08, v: 0.16 });
      noise({ ft: 'bandpass', f: 1600, f2: 500, d: 0.07, v: 0.16 });
      tone({ type: 'triangle', f: 220, f2: 90, d: 0.05, v: 0.12 });
    },
    hit_heavy: function () {
      tone({ type: 'sine', f: 130, f2: 36, d: 0.3, v: 0.55 });
      tone({ type: 'sawtooth', f: 760, f2: 140, d: 0.16, v: 0.16 });
      noise({ ft: 'lowpass', f: 1800, f2: 250, d: 0.24, v: 0.32 });
    },
    // 히트 컨펌: 플레이어 공격 적중 시 "틱" 하고 선명하게 올라가는 짧은 핑
    hitmark: function () {
      tone({ type: 'triangle', f: 1480, f2: 1880, d: 0.055, v: 0.24 });
      tone({ type: 'sine', f: 2360, d: 0.05, v: 0.1, delay: 0.012 });
      noise({ ft: 'highpass', f: 4200, d: 0.035, v: 0.09 });
    },
    hitmark_big: function () {
      tone({ type: 'triangle', f: 1160, f2: 1980, d: 0.08, v: 0.28 });
      tone({ type: 'square', f: 2480, d: 0.07, v: 0.1, delay: 0.02 });
      noise({ ft: 'highpass', f: 3600, d: 0.05, v: 0.12 });
    },
    // 처치 컨펌: 두 음 올라가는 반짝 핑
    kill_confirm: function () {
      tone({ type: 'triangle', f: midi(88), d: 0.09, v: 0.3 });
      tone({ type: 'triangle', f: midi(93), d: 0.16, v: 0.3, delay: 0.07 });
      tone({ type: 'sine', f: midi(100), d: 0.2, v: 0.18, delay: 0.13 });
      noise({ ft: 'highpass', f: 3600, d: 0.08, v: 0.12 });
    },
    // 멀티킬 / MVP 페이스 콜아웃: 빠른 아르페지오 팡파레
    multi_kill: function () {
      [84, 88, 91, 96].forEach(function (n, i) { tone({ type: 'triangle', f: midi(n), d: 0.14, v: 0.26, delay: i * 0.055 }); });
      tone({ type: 'sine', f: midi(103), d: 0.24, v: 0.16, delay: 0.22 });
    },
    explode: function () {
      noise({ ft: 'lowpass', f: 1300, f2: 110, d: 0.5, v: 0.5 });
      tone({ type: 'sine', f: 100, f2: 30, d: 0.42, v: 0.55 });
      noise({ ft: 'bandpass', f: 500, f2: 1600, d: 0.1, v: 0.2 });
    },
    gem: function (n) {
      var k = Math.pow(2, Math.min(12, n || 0) / 12);
      tone({ type: 'sine', f: 880 * k, d: 0.08, v: 0.24 });
      tone({ type: 'sine', f: 1320 * k, d: 0.14, v: 0.22, delay: 0.06 });
    },
    gem_spawn: function () {
      tone({ type: 'sine', f: 520, f2: 980, d: 0.09, v: 0.1 });
    },
    crate: function () {
      noise({ ft: 'bandpass', f: 950, f2: 320, d: 0.14, v: 0.3, q: 1.4 });
      tone({ type: 'square', f: 190, f2: 90, d: 0.09, v: 0.16 });
    },
    ult_ready: function () {
      tone({ type: 'triangle', f: midi(76), d: 0.12, v: 0.26 });
      tone({ type: 'triangle', f: midi(79), d: 0.12, v: 0.26, delay: 0.09 });
      tone({ type: 'triangle', f: midi(84), d: 0.22, v: 0.3, delay: 0.18 });
    },
    ult_cast: function () {
      tone({ type: 'sawtooth', f: 180, f2: 1300, d: 0.3, v: 0.22 });
      tone({ type: 'sine', f: 90, f2: 40, d: 0.35, v: 0.45, delay: 0.12 });
      noise({ ft: 'highpass', f: 1200, f2: 3600, d: 0.3, v: 0.18 });
    },
    dash: function () {
      noise({ ft: 'bandpass', f: 400, f2: 1800, d: 0.18, v: 0.26, q: 1.6 });
    },
    stealth: function () {
      tone({ type: 'sine', f: 900, f2: 320, d: 0.26, v: 0.18 });
      noise({ ft: 'highpass', f: 2000, f2: 700, d: 0.2, v: 0.12 });
    },
    death: function () {
      tone({ type: 'sawtooth', f: 560, f2: 70, d: 0.36, v: 0.22 });
      tone({ type: 'sine', f: 180, f2: 50, d: 0.3, v: 0.3 });
    },
    respawn: function () {
      [72, 76, 79].forEach(function (n, i) { tone({ type: 'triangle', f: midi(n), d: 0.14, v: 0.2, delay: i * 0.07 }); });
    },
    tick: function () {
      tone({ type: 'square', f: 1050, d: 0.06, v: 0.18 });
      tone({ type: 'sine', f: 1560, d: 0.08, v: 0.12 });
    },
    stun: function () {
      tone({ type: 'sine', f: 520, f2: 240, d: 0.35, v: 0.2 });
      tone({ type: 'triangle', f: 780, f2: 380, d: 0.35, v: 0.12, delay: 0.05 });
    },
    ui: function () {
      tone({ type: 'triangle', f: 760, f2: 1020, d: 0.08, v: 0.2 });
    },
    win: function () {
      var seq = [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [88, 0.52], [84, 0.72], [88, 0.86]];
      seq.forEach(function (s) { tone({ type: 'triangle', f: midi(s[0]), d: 0.28, v: 0.3, delay: s[1] }); });
      tone({ type: 'square', f: midi(60), d: 0.5, v: 0.1, delay: 0.36 });
    },
    lose: function () {
      var seq = [[67, 0], [64, 0.16], [60, 0.32], [55, 0.5]];
      seq.forEach(function (s) { tone({ type: 'sawtooth', f: midi(s[0]), d: 0.3, v: 0.16, delay: s[1] }); });
    }
  };

  function sfx(name, arg) {
    if (!A.ctx || A.muted) return;
    var f = SFX[name];
    if (f) { try { f(arg); } catch (e) {} }
  }

  // ---------- 경쾌한 BGM 루프 ----------
  var BPM = 124, STEP = 60 / BPM / 4;
  var BASS = [48, 48, 55, 48, 45, 45, 52, 45, 41, 41, 48, 41, 43, 43, 50, 43, 48, 48, 55, 48, 45, 45, 52, 45, 41, 41, 48, 41, 43, 50, 55, 52];
  var LEAD = [76, 0, 79, 0, 84, 0, 79, 0, 81, 0, 84, 0, 79, 0, 76, 0, 72, 0, 76, 0, 81, 0, 76, 0, 77, 0, 81, 0, 84, 0, 79, 0,
              76, 0, 79, 0, 84, 0, 88, 0, 84, 0, 79, 0, 76, 0, 72, 0, 74, 0, 77, 0, 81, 0, 86, 0, 79, 0, 83, 0, 86, 0, 79, 0];

  function bgmStep(i, t) {
    var c = A.ctx;
    // 킥 (4분)
    if (i % 4 === 0) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g); g.connect(A.musicGain); o.start(t); o.stop(t + 0.17);
    }
    // 하이햇 (8분)
    if (i % 2 === 1) {
      var src = c.createBufferSource(); src.buffer = A.noiseBuf;
      var f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
      var g2 = c.createGain(); g2.gain.setValueAtTime(0.1, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      src.connect(f); f.connect(g2); g2.connect(A.musicGain); src.start(t); src.stop(t + 0.06);
    }
    // 베이스 (8분)
    if (i % 2 === 0) {
      var bn = BASS[(i / 2) % 32];
      var bo = c.createOscillator(), bg = c.createGain();
      bo.type = 'square'; bo.frequency.setValueAtTime(midi(bn), t);
      bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.16, t + 0.01);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 1.7);
      bo.connect(bg); bg.connect(A.musicGain); bo.start(t); bo.stop(t + STEP * 1.8);
    }
    // 리드 멜로디 (픽업 점음표)
    var ln = LEAD[i % 64];
    if (ln) {
      var lo = c.createOscillator(), lg = c.createGain();
      lo.type = 'triangle'; lo.frequency.setValueAtTime(midi(ln), t);
      lg.gain.setValueAtTime(0.0001, t); lg.gain.exponentialRampToValueAtTime(0.13, t + 0.012);
      lg.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 0.95);
      lo.connect(lg); lg.connect(A.musicGain); lo.start(t); lo.stop(t + STEP * 1.05);
      // 옥타브 반짝임
      if (i % 8 === 0) {
        var ho = c.createOscillator(), hg = c.createGain();
        ho.type = 'sine'; ho.frequency.setValueAtTime(midi(ln + 12), t);
        hg.gain.setValueAtTime(0.06, t); hg.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 1.4);
        ho.connect(hg); hg.connect(A.musicGain); ho.start(t); ho.stop(t + STEP * 1.5);
      }
    }
  }

  function scheduleBgm() {
    if (!A.ctx || !A.bgmOn) return;
    if (A._bgmTimer) return;
    A._nextT = A.ctx.currentTime + 0.08;
    A._bgmTimer = setInterval(function () {
      if (!A.ctx) return;
      if (A.ctx.state !== 'running') return;
      while (A._nextT < A.ctx.currentTime + 0.18) {
        try { bgmStep(A._step, A._nextT); } catch (e) {}
        A._step++; A._nextT += STEP;
      }
    }, 45);
  }
  function startBgm() { A.bgmOn = true; scheduleBgm(); }
  function stopBgm() { A.bgmOn = false; }

  window.PBAudio = {
    unlock: unlock, sfx: sfx, startBgm: startBgm, stopBgm: stopBgm,
    toggleMute: toggleMute, setMuted: setMuted,
    isMuted: function () { return A.muted; }
  };
})();
