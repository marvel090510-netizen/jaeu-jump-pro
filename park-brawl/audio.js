/* 파크 브롤 ⚡ — audio.js
 * WebAudio 합성 BGM + 캐릭터별 차별화 SFX. 외부 오디오 파일 0개.
 * 기본 muted = false. Day 8부터 음소거 설정은 game.js가 개별 키 pb_muted에 저장한다.
 */
(function () {
  'use strict';

  var A = {
    ctx: null, master: null, musicBus: null, sfxBus: null,
    muted: false, unlocked: false, musicWanted: false, musicPlaying: false,
    _sched: null, _step: 0, _nextT: 0
  };

  var BPM = 126;
  var STEP = 60 / BPM / 4; // 16분음표

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  // 4마디 코드 진행: C / Am / F / G
  var CHORD_ROOT = [48, 45, 41, 43];
  var MELODY = [
    72, 76, 79, 76, 72, 76, 79, 84,
    81, 76, 72, 76, 69, 72, 76, 72,
    69, 72, 77, 72, 69, 72, 77, 81,
    79, 74, 71, 74, 79, 83, 86, 83
  ];
  var MEL2 = [
    76, 0, 79, 0, 84, 0, 79, 76,
    81, 0, 84, 0, 76, 0, 72, 0,
    77, 0, 81, 0, 84, 0, 77, 72,
    83, 0, 79, 0, 86, 0, 83, 0
  ];

  function ensureCtx() {
    if (A.ctx) return A.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      A.ctx = new AC();
      A.master = A.ctx.createGain(); A.master.gain.value = A.muted ? 0 : 0.6;
      A.master.connect(A.ctx.destination);
      A.musicBus = A.ctx.createGain(); A.musicBus.gain.value = 0.34; A.musicBus.connect(A.master);
      A.sfxBus = A.ctx.createGain(); A.sfxBus.gain.value = 0.85; A.sfxBus.connect(A.master);
    } catch (e) { A.ctx = null; }
    return A.ctx;
  }

  A.unlock = function () {
    var c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch (e) { } }
    if (!A.unlocked) {
      A.unlocked = true;
      if (A.musicWanted) A.startMusic();
    }
  };

  A.setMuted = function (m) {
    A.muted = !!m;
    if (A.master && A.ctx) {
      try { A.master.gain.setTargetAtTime(A.muted ? 0 : 0.6, A.ctx.currentTime, 0.02); } catch (e) { }
    }
  };
  A.toggleMute = function () { A.setMuted(!A.muted); return A.muted; };

  // ---------- 기본 신스 ----------
  function tone(type, f0, f1, dur, vol, t0, bus, bendType) {
    if (!A.ctx || A.muted) return;
    t0 = t0 || A.ctx.currentTime;
    var o = A.ctx.createOscillator(), g = A.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 && f1 !== f0) {
      if (bendType === 'lin') o.frequency.linearRampToValueAtTime(Math.max(20, f1), t0 + dur);
      else o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(bus || A.sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function noiseBurst(dur, vol, ftype, f0, f1, q, t0, bus) {
    if (!A.ctx || A.muted) return;
    t0 = t0 || A.ctx.currentTime;
    var n = Math.max(1, Math.floor(A.ctx.sampleRate * dur));
    var buf = A.ctx.createBuffer(1, n, A.ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = A.ctx.createBufferSource(); src.buffer = buf;
    var flt = A.ctx.createBiquadFilter(); flt.type = ftype || 'lowpass'; flt.Q.value = q || 0.8;
    flt.frequency.setValueAtTime(Math.max(30, f0), t0);
    if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
    var g = A.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g); g.connect(bus || A.sfxBus);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  // ---------- BGM (신나는 공원 아레나 루프) ----------
  function scheduleStep(step, t) {
    var bar = Math.floor(step / 16) % 4;
    var s = step % 16;
    var root = CHORD_ROOT[bar];
    // 드럼
    if (s === 0 || s === 8 || s === 11) {
      tone('sine', 150, 44, 0.12, 0.5, t, A.musicBus);
    }
    if (s === 4 || s === 12) { // 스네어
      noiseBurst(0.09, 0.2, 'highpass', 1400, 0, 1, t, A.musicBus);
      tone('triangle', 190, 120, 0.06, 0.14, t, A.musicBus);
    }
    if (s % 2 === 0) noiseBurst(0.025, 0.07, 'highpass', 7500, 0, 1, t, A.musicBus);
    else if (s % 4 === 3) noiseBurst(0.02, 0.045, 'highpass', 9000, 0, 1, t, A.musicBus);
    // 베이스 (8분음표 바운스)
    if (s % 2 === 0) {
      var bi = s / 2;
      var bn = root + ([0, 0, 7, 0, 12, 0, 7, 5][bi]);
      tone('triangle', midi(bn), midi(bn), 0.16, 0.26, t, A.musicBus);
      tone('sawtooth', midi(bn), midi(bn), 0.12, 0.05, t, A.musicBus);
    }
    // 멜로디 (8분 + 16분 장식)
    if (s % 2 === 0) {
      var mi = Math.floor(step / 2) % 32;
      var m = MELODY[mi];
      if (m) {
        tone('square', midi(m), midi(m), 0.13, 0.075, t, A.musicBus);
        tone('triangle', midi(m + 12), midi(m + 12), 0.09, 0.05, t, A.musicBus);
      }
    } else if (s % 4 === 3) {
      var m2 = MEL2[Math.floor(step / 2) % 32];
      if (m2) tone('square', midi(m2), midi(m2), 0.06, 0.045, t, A.musicBus);
    }
  }

  function scheduler() {
    if (!A.ctx || !A.musicPlaying) return;
    var ahead = A.ctx.currentTime + 0.18;
    var guard = 0;
    while (A._nextT < ahead && guard < 8) {
      scheduleStep(A._step, A._nextT);
      A._step++;
      A._nextT += STEP;
      guard++;
    }
  }

  A.startMusic = function () {
    A.musicWanted = true;
    var c = ensureCtx();
    if (!c || !A.unlocked) return;
    if (A.musicPlaying) return;
    A.musicPlaying = true;
    A._nextT = c.currentTime + 0.08;
    if (!A._sched) A._sched = setInterval(scheduler, 55);
  };

  A.stopMusic = function () {
    A.musicWanted = false;
    A.musicPlaying = false;
    if (A._sched) { clearInterval(A._sched); A._sched = null; }
  };

  A.pauseMusic = function (p) {
    if (!A.musicBus || !A.ctx) return;
    try { A.musicBus.gain.setTargetAtTime(p ? 0.08 : 0.34, A.ctx.currentTime, 0.05); } catch (e) { }
  };

  // ---------- SFX ----------
  A.click = function () { tone('sine', 760, 980, 0.06, 0.16); };
  A.back = function () { tone('sine', 520, 360, 0.07, 0.14); };

  A.shot = function (id) {
    var t = A.ctx ? A.ctx.currentTime : 0;
    switch (id) {
      case 'brick':
        tone('square', 260, 110, 0.16, 0.22, t); noiseBurst(0.1, 0.26, 'bandpass', 1100, 500, 1.2, t); break;
      case 'nox':
        noiseBurst(0.12, 0.22, 'bandpass', 2600, 700, 2, t); tone('sine', 900, 1500, 0.06, 0.08, t); break;
      case 'morta':
        tone('sine', 150, 48, 0.2, 0.36, t); noiseBurst(0.12, 0.2, 'lowpass', 600, 150, 1, t); break;
      case 'jet':
        tone('sine', 640, 980, 0.07, 0.16, t); tone('sine', 860, 1250, 0.05, 0.09, t + 0.05); break;
      case 'veil':
        tone('square', 1500, 240, 0.11, 0.2, t); noiseBurst(0.09, 0.22, 'highpass', 2200, 800, 1, t); break;
      case 'miso':
        tone('sine', 420, 250, 0.14, 0.2, t); noiseBurst(0.1, 0.1, 'bandpass', 700, 1300, 1.5, t); break;
      case 'volt':
        tone('sawtooth', 320, 180, 0.12, 0.18, t); noiseBurst(0.08, 0.16, 'highpass', 3000, 1500, 2, t); break;
      case 'tusk':
        tone('square', 140, 70, 0.16, 0.26, t); noiseBurst(0.1, 0.24, 'bandpass', 520, 260, 1.4, t); break;
      case 'imp':
        noiseBurst(0.1, 0.2, 'bandpass', 1100, 2600, 1.5, t); tone('sine', 520, 940, 0.08, 0.12, t); break;
      default: // bass
        tone('sine', 190, 56, 0.18, 0.34, t); tone('triangle', 380, 140, 0.1, 0.1, t); break;
    }
  };

  A.hit = function (crit) {
    var t = A.ctx ? A.ctx.currentTime : 0;
    noiseBurst(0.05, 0.24, 'lowpass', 1400, 400, 1, t);
    tone('sine', crit ? 460 : 220, crit ? 200 : 100, 0.07, crit ? 0.24 : 0.18, t);
    if (crit) tone('square', 1100, 1700, 0.09, 0.12, t);
  };
  A.hurt = function () { tone('sawtooth', 240, 120, 0.1, 0.18); };
  A.explode = function (big) {
    var t = A.ctx ? A.ctx.currentTime : 0;
    noiseBurst(big ? 0.5 : 0.3, big ? 0.55 : 0.4, 'lowpass', big ? 1700 : 1300, 90, 1, t);
    tone('sine', big ? 120 : 150, 36, big ? 0.45 : 0.28, big ? 0.55 : 0.4, t);
  };
  A.crate = function () {
    var t = A.ctx ? A.ctx.currentTime : 0;
    noiseBurst(0.16, 0.32, 'bandpass', 520, 240, 1.3, t); noiseBurst(0.08, 0.2, 'highpass', 1900, 0, 1, t + 0.01);
    tone('square', 130, 70, 0.1, 0.16, t);
  };
  A.gem = function (n) {
    var scale = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
    var m = scale[Math.min(scale.length - 1, Math.max(0, n))];
    var t = A.ctx ? A.ctx.currentTime : 0;
    tone('triangle', midi(m), midi(m), 0.14, 0.2, t);
    tone('sine', midi(m + 12), midi(m + 12), 0.12, 0.1, t);
  };
  A.cube = function () {
    var t = A.ctx ? A.ctx.currentTime : 0;
    tone('triangle', 660, 660, 0.09, 0.2, t); tone('triangle', 880, 880, 0.12, 0.2, t + 0.07);
    tone('square', 1320, 1320, 0.08, 0.07, t + 0.07);
  };
  A.heal = function () {
    var t = A.ctx ? A.ctx.currentTime : 0;
    tone('sine', 620, 880, 0.14, 0.14, t); tone('sine', 880, 1180, 0.12, 0.1, t + 0.07);
  };
  A.ultReady = function () {
    var t = A.ctx ? A.ctx.currentTime : 0;
    [72, 76, 79, 84, 88].forEach(function (m, i) { tone('square', midi(m), midi(m), 0.1, 0.12, t + i * 0.055); tone('triangle', midi(m + 12), midi(m + 12), 0.12, 0.08, t + i * 0.055); });
  };
  A.ultCast = function (id) {
    var t = A.ctx ? A.ctx.currentTime : 0;
    noiseBurst(0.32, 0.36, 'bandpass', 400, 3200, 1.2, t);
    tone('sawtooth', 110, 420, 0.3, 0.16, t);
    tone('sine', 90, 40, 0.4, 0.34, t + 0.24);
  };
  A.railFire = function () {
    var t = A.ctx ? A.ctx.currentTime : 0;
    tone('sawtooth', 2200, 140, 0.34, 0.3, t); noiseBurst(0.3, 0.34, 'highpass', 3200, 600, 1, t);
    tone('sine', 100, 40, 0.35, 0.36, t);
  };
  A.dash = function () { noiseBurst(0.18, 0.26, 'bandpass', 600, 2200, 1.2); };
  A.stun = function () { tone('triangle', 300, 140, 0.2, 0.2); tone('triangle', 240, 100, 0.22, 0.16, (A.ctx ? A.ctx.currentTime : 0) + 0.1); };
  A.countTick = function (last) {
    var t = A.ctx ? A.ctx.currentTime : 0;
    tone('square', last ? 1320 : 880, last ? 1320 : 880, last ? 0.3 : 0.09, last ? 0.24 : 0.18, t);
    if (last) tone('triangle', 660, 660, 0.3, 0.16, t);
  };
  A.win = function () {
    var t = A.ctx ? A.ctx.currentTime : 0;
    var seq = [[72, 0], [76, 0.13], [79, 0.26], [84, 0.39], [88, 0.6], [91, 0.73], [96, 0.86]];
    seq.forEach(function (p) { tone('square', midi(p[0]), midi(p[0]), 0.24, 0.16, t + p[1]); tone('triangle', midi(p[0] + 12), midi(p[0] + 12), 0.24, 0.12, t + p[1]); });
    [72, 76, 79, 84].forEach(function (m) { tone('square', midi(m), midi(m), 0.7, 0.09, t + 1.02); });
  };
  A.lose = function () {
    var t = A.ctx ? A.ctx.currentTime : 0;
    [[69, 0], [65, 0.18], [62, 0.36], [57, 0.58]].forEach(function (p) { tone('triangle', midi(p[0]), midi(p[0]) * 0.97, 0.3, 0.2, t + p[1]); tone('sawtooth', midi(p[0] - 12), midi(p[0] - 12), 0.28, 0.08, t + p[1]); });
  };
  A.respawn = function () { tone('sine', 280, 760, 0.2, 0.16); };
  A.spawnGem = function () { var t = A.ctx ? A.ctx.currentTime : 0; tone('sine', 1320, 1760, 0.08, 0.08, t); tone('triangle', 1980, 1980, 0.06, 0.05, t + 0.05); };
  A.gas = function () { tone('sawtooth', 70, 55, 0.4, 0.12); };
  A.charge = function (p) { tone('sine', 500 + p * 500, 520 + p * 560, 0.04, 0.05); };

  // ---------- Day 8: 킬스트릭 · 팀 전멸 · 카운트다운 하트비트 ----------
  // n연속 처치(2 더블 → 3 트리플 → 4+ 핫)마다 음이 하나씩 늘고 높아지는 상승 아르페지오
  A.killstreak = function (n) {
    var t = A.ctx ? A.ctx.currentTime : 0;
    var steps = Math.max(2, Math.min(6, n || 2));
    var roots = { 2: 72, 3: 74, 4: 76, 5: 79, 6: 84 };
    var base = roots[steps] || 76;
    var scale = [0, 4, 7, 12, 16, 19];
    for (var i = 0; i < steps; i++) {
      var m = base + scale[i];
      tone('square', midi(m), midi(m), 0.11, 0.13 + steps * 0.012, t + i * 0.055);
      tone('triangle', midi(m + 12), midi(m + 12), 0.13, 0.085, t + i * 0.055);
    }
    noiseBurst(0.12, 0.1 + steps * 0.02, 'highpass', 2400 + steps * 300, 1200, 1.1, t + steps * 0.05);
    if (steps >= 3) tone('sine', 132 - steps * 6, 46, 0.26, 0.22 + steps * 0.02, t);
  };
  // 팀 전멸! 전용 대형 팡파르 + 저음 임팩트
  A.teamwipe = function () {
    var t = A.ctx ? A.ctx.currentTime : 0;
    var seq = [60, 64, 67, 72, 76, 79, 84, 88];
    seq.forEach(function (m, i) {
      tone('square', midi(m), midi(m), 0.15, 0.13, t + i * 0.05);
      tone('triangle', midi(m + 12), midi(m + 12), 0.18, 0.09, t + i * 0.05);
    });
    tone('sine', 112, 42, 0.5, 0.4, t + 0.12);
    noiseBurst(0.34, 0.26, 'bandpass', 500, 3400, 1.3, t + 0.36);
    [72, 76, 79, 84, 88].forEach(function (m) { tone('square', midi(m), midi(m), 0.55, 0.075, t + 0.46); });
  };
  // 카운트다운 긴박감 하트비트 (urgency 0→1: 점점 높고 크게)
  A.heartbeat = function (urgency) {
    var t = A.ctx ? A.ctx.currentTime : 0;
    var u = Math.max(0, Math.min(1, urgency || 0));
    var f = 76 + u * 24, v = 0.13 + u * 0.15;
    tone('sine', f, f * 0.58, 0.1, v, t);
    tone('sine', f * 0.84, f * 0.5, 0.12, v * 0.82, t + 0.125);
  };

  window.PB = window.PB || {};
  window.PB.Audio = A;
})();
