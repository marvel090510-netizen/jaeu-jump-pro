/* ============================================================
   🎵 네온 비트 러시 (Neon Beat Rush) — GameLand 모듈 (v1.2)
   ------------------------------------------------------------
   • 4레인 리듬 액션: D/F/J/K · 레인 직접 탭 · 하단 대형 패드
   • WebAudio 실시간 신스 BGM 3곡 (오리지널) + 오디오/프레임 하이브리드 클럭
   • 단일 노트 + 롱노트(홀드) · PERFECT/GREAT/GOOD/MISS · 콤보 FEVER ×2~×4
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지 → 모든 해상도 동일 판정감
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  /* ---------------- 좌표계 / 판정 상수 ---------------- */
  var VW = 480, VH = 854;
  var LANES = 4, LANE_W = VW / LANES;
  var LANE_CX = [LANE_W * 0.5, LANE_W * 1.5, LANE_W * 2.5, LANE_W * 3.5];
  var TOP_Y = -70, HIT_Y = 660, PAD_TOP = 676;
  var LEAD = 1.45;                          // 노트 생성 → 판정선 (초)
  var PPS = (HIT_Y - TOP_Y) / LEAD;         // px/sec (가상 좌표)
  var TAU = Math.PI * 2;

  var WIN_PERFECT = 0.055;
  var WIN_GREAT = 0.11;
  var WIN_GOOD = 0.16;
  var WIN_MISS = 0.175;                     // 이 시간을 넘기면 자동 MISS
  var HOLD_BREAK = 0.13;                    // 꼬리 0.13초 이전에 떼면 실패
  var COUNTDOWN = 2.7;

  var LANE_COL = ['#3ee7ff', '#ff56d1', '#ffd166', '#5affc8'];
  var LANE_COL2 = ['#a8f7ff', '#ffb3ec', '#ffe6a8', '#b8ffe6'];
  var LANE_DARK = ['#0b3b4a', '#4a0d38', '#4a3a0b', '#0b4a38'];
  var LANE_KEY = ['D', 'F', 'J', 'K'];
  var LANE_ALT = ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'];

  var STORE_KEY = 'jaeu.gameland.rhythm.v1';

  /* ---------------- 곡 정의 (오리지널 신스 트랙) ---------------- */
  var SONGS = [
    {
      id: 'cyber', no: '01', title: 'Cyber Pulse', sub: '몽환 네온 신스', bpm: 118, bars: 28,
      diff: '쉬움', diffKey: 'easy', accent: '#3ee7ff',
      root: 45, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],
      seed: 118311, arpEvery: 2, arpGain: 0.05,
      pool: [12, 15, 19, 24, 27, 31],
      motif: [0, null, 2, null, 1, null, 3, null, 2, null, 4, null, 3, null, 1, null],
      kickBars: [0, 8, 14], hats: 2
    },
    {
      id: 'hyper', no: '02', title: 'Hyper Neon', sub: '질주하는 네온 드라이브', bpm: 138, bars: 32,
      diff: '보통', diffKey: 'normal', accent: '#ff56d1',
      root: 42, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],
      seed: 138742, arpEvery: 2, arpGain: 0.055,
      pool: [12, 15, 19, 24, 27, 31],
      motif: [0, null, 1, 2, null, 3, null, 2, 1, null, 3, null, 4, 3, null, 1],
      kickBars: [0, 8, 14], hats: 2
    },
    {
      id: 'over', no: '03', title: 'Overdrive 160', sub: '풀스로틀 하드코어', bpm: 160, bars: 34,
      diff: '어려움', diffKey: 'hard', accent: '#ffd166',
      root: 40, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],
      seed: 160977, arpEvery: 1, arpGain: 0.045,
      pool: [12, 15, 19, 24, 27, 31],
      motif: [0, 1, 2, 3, 1, 2, 3, 4, 2, 1, 3, 2, 4, 3, 1, 0],
      kickBars: [0, 8, 14], hats: 2
    }
  ];
  var SONG_MAP = {};
  SONGS.forEach(function (s) {
    SONG_MAP[s.id] = s;
    s.beat = 60 / s.bpm;
    s.step = s.beat / 4;
    s.steps = s.bars * 16;
    s.dur = s.bars * 4 * s.beat;
  });

  /* 난이도별 채보 밀도 */
  var DIFF = {
    easy: { p8: 0.62, off: 0.40, holdP: 0.07, doubleP: 0.00, burstP: 0.00, holdBeats: 2 },
    normal: { p8: 0.70, off: 0.85, holdP: 0.09, doubleP: 0.05, burstP: 0.16, holdBeats: 2 },
    hard: { p8: 0.56, off: 0.92, holdP: 0.07, doubleP: 0.09, burstP: 0.34, holdBeats: 2 }
  };

  /* ---------------- 유틸 ---------------- */
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function fmtNum(n) { return U.num(Math.round(n || 0)); }

  /* ---------------- 저장 (곡별 최고 기록) ---------------- */
  function loadStore() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { s = null; }
    var out = { bests: {}, plays: {} };
    if (s && typeof s === 'object') {
      if (s.bests && typeof s.bests === 'object') {
        Object.keys(SONG_MAP).forEach(function (k) {
          var b = s.bests[k];
          if (b && typeof b === 'object' && isFinite(b.score)) out.bests[k] = b;
        });
      }
      if (s.plays && typeof s.plays === 'object') {
        Object.keys(SONG_MAP).forEach(function (k) {
          if (isFinite(s.plays[k])) out.plays[k] = Number(s.plays[k]) || 0;
        });
      }
    }
    return out;
  }
  function saveStore(s) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) { }
  }
  function bestTotal() {
    var st = loadStore(), max = 0;
    Object.keys(st.bests).forEach(function (k) { max = Math.max(max, st.bests[k].score || 0); });
    return max;
  }

  /* ---------------- 채보 생성 (곡·난이도 고정 시드) ---------------- */
  function chartOf(song) {
    if (song.chart) return song.chart;
    var cfg = DIFF[song.diffKey];
    var rnd = mulberry32(song.seed ^ (song.diffKey.length * 7919));
    var beat = song.beat, e8 = beat / 2;
    var notes = [];
    var holdEnd = [0, 0, 0, 0];
    var lane = 1;
    var intro = 2, outro = 1;

    function nextLane() {
      var d = rnd();
      var off = d < 0.30 ? 1 : d < 0.60 ? -1 : d < 0.78 ? 2 : d < 0.90 ? -2 : 0;
      var l = lane + off;
      if (l < 0 || l > 3) l = lane - off;
      if (l < 0 || l > 3) l = (lane + 2) % 4;
      if (l === lane && rnd() < 0.35) l = (lane + (rnd() < 0.5 ? 1 : 3)) % 4;
      lane = l;
      return l;
    }
    function push(t, l, hold) {
      notes.push({ t: t, lane: l, hold: hold || 0, judged: false, active: false, quality: null });
      if (hold) holdEnd[l] = t + hold + 0.04;
    }

    for (var bar = intro; bar < song.bars - outro; bar++) {
      var p = (bar - intro) / Math.max(1, song.bars - intro - outro);
      var mul = p < 0.34 ? 0.86 : p < 0.72 ? 1.0 : 1.14;
      for (var s = 0; s < 8; s++) {
        var t = bar * 4 * beat + s * e8;
        var pr = cfg.p8 * mul * (s % 2 === 1 ? cfg.off : 1);
        if (rnd() > pr) continue;
        var l = nextLane();
        if (t < holdEnd[l]) continue;
        var isHold = s % 2 === 0 && rnd() < cfg.holdP;
        if (isHold) {
          push(t, l, cfg.holdBeats * beat);
        } else {
          push(t, l, 0);
          if (rnd() < cfg.doubleP) {
            var l2 = (l + 2) % 4;
            if (t >= holdEnd[l2]) push(t, l2, 0);
          }
        }
      }
      if (cfg.burstP && bar >= intro + 5 && rnd() < cfg.burstP) {
        var bt = bar * 4 * beat + beat * 2;
        var bl = nextLane();
        for (var q = 0; q < 4; q++) {
          var tt = bt + q * (beat / 4);
          if (tt < holdEnd[bl]) continue;
          push(tt, bl, 0);
        }
      }
    }
    notes.sort(function (a, b) { return a.t - b.t || a.lane - b.lane; });
    notes.forEach(function (n, i) { n.idx = i; });
    song.chart = notes;
    return notes;
  }

  /* ============================================================
     BGM 신스 엔진 (WebAudio 실시간 생성)
     ============================================================ */
  var Music = (function () {
    var ctx = null, master = null, analyser = null, leadBus = null, delayN = null;
    var freqData = null, noiseBuf = null, padBus = null;
    var offset = null, stepIdx = 0, song = null, running = false;

    function ac() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.0001;
        analyser = ctx.createAnalyser();
        analyser.fftSize = 128; analyser.smoothingTimeConstant = 0.74;
        freqData = new Uint8Array(analyser.frequencyBinCount);
        master.connect(analyser);
        analyser.connect(ctx.destination);
        leadBus = ctx.createGain(); leadBus.gain.value = 0.85;
        padBus = ctx.createGain(); padBus.gain.value = 0.9;
        delayN = ctx.createDelay(1.0);
        delayN.delayTime.value = 0.265;
        var fb = ctx.createGain(); fb.gain.value = 0.24;
        var wet = ctx.createGain(); wet.gain.value = 0.3;
        leadBus.connect(master);
        leadBus.connect(delayN);
        delayN.connect(fb); fb.connect(delayN);
        delayN.connect(wet); wet.connect(master);
        padBus.connect(master);
        var len = Math.floor(ctx.sampleRate * 0.5);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; return null; }
      return ctx;
    }

    function on() { return !!(GL.state && GL.state.sound); }

    function tone(when, freq, dur, type, gain, o) {
      if (!ctx) return;
      o = o || {};
      var osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(22, o.to), when + dur);
      if (o.detune) osc.detune.value = o.detune;
      var atk = o.atk == null ? 0.006 : o.atk;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), when + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      var node = g;
      if (o.lp) {
        var f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(o.lp, when);
        if (o.lpTo) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.lpTo), when + dur);
        f.Q.value = o.q == null ? 0.8 : o.q;
        g.connect(f); node = f;
      }
      osc.connect(g);
      node.connect(o.bus || master);
      osc.start(when); osc.stop(when + dur + 0.03);
    }

    function noise(when, dur, gain, type, freq, q, bus) {
      if (!ctx) return;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      var f = ctx.createBiquadFilter();
      f.type = type || 'highpass';
      f.frequency.setValueAtTime(freq, when);
      f.Q.value = q == null ? 0.9 : q;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), when + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      src.connect(f); f.connect(g); g.connect(bus || master);
      src.start(when); src.stop(when + dur + 0.02);
    }

    function kick(when, v) {
      tone(when, 150, 0.2, 'sine', 0.52 * v, { to: 46, atk: 0.003 });
      noise(when, 0.02, 0.05 * v, 'lowpass', 900, 0.7);
    }
    function snare(when, v) {
      noise(when, 0.13, 0.2 * v, 'highpass', 1500, 0.8);
      tone(when, 196, 0.09, 'triangle', 0.1 * v, { to: 150 });
    }
    function hat(when, v) {
      noise(when, 0.035, 0.075 * v, 'highpass', 7600, 0.9);
    }
    function pad(when, chord, dur, root) {
      for (var i = 0; i < chord.length; i++) {
        for (var k = -1; k <= 1; k += 2) {
          var osc = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
          osc.type = 'sawtooth';
          osc.frequency.value = midi(root + chord[i] + 12);
          osc.detune.value = k * 7;
          f.type = 'lowpass'; f.frequency.value = 1450; f.Q.value = 0.6;
          g.gain.setValueAtTime(0.0001, when);
          g.gain.linearRampToValueAtTime(0.03, when + 0.44);
          g.gain.linearRampToValueAtTime(0.0001, when + dur);
          osc.connect(g); g.connect(f); f.connect(padBus);
          osc.start(when); osc.stop(when + dur + 0.06);
        }
      }
    }

    var BASS = [0, -1, 0, -1, 7, -1, 0, -1, 12, -1, 7, -1, 0, -1, 12, -1];

    function scheduleStep(k, when) {
      var spb = 60 / song.bpm, sd = spb / 4;
      var bar = Math.floor(k / 16), s16 = k % 16;
      var chord = song.chords[Math.floor(bar / 2) % song.chords.length];
      var est = (s16 === 0 || s16 === 8) ? 1 : (s16 === 4 || s16 === 12 ? 0.7 : 0);

      /* 드럼 */
      if (s16 === 0 || s16 === 8) kick(when, s16 === 0 ? 1 : 0.82);
      else if (s16 === 11 && bar % 2 === 0) kick(when, 0.5);
      else if (s16 === 14 && bar % 4 === 2) kick(when, 0.42);
      if (s16 === 4 || s16 === 12) snare(when, s16 === 12 ? 1 : 0.86);
      if (s16 % (song.hats === 1 ? 1 : 2) === 0) hat(when, s16 % 4 === 0 ? 0.85 : 0.45);
      else if (s16 === 15) hat(when, 0.6);

      /* 베이스 */
      var bo = BASS[s16];
      if (bo >= 0) {
        tone(when, midi(song.root - 12 + chord[0] + bo), sd * 1.75, 'sawtooth', 0.17,
          { lp: 420, lpTo: 170, q: 5.5, atk: 0.004 });
      }

      /* 패드 (2마디 지속 코드) */
      if (s16 === 0 && bar % 2 === 0) pad(when, chord, spb * 8, song.root);

      /* 리드 아르페지오 */
      if (s16 % song.arpEvery === 0) {
        var mi = Math.floor(s16 / song.arpEvery) % song.motif.length;
        var deg = song.motif[mi];
        if (deg != null) {
          var oct = (bar % 4 === 3 && s16 >= 12) ? 24 : 12;
          var f = midi(song.root + song.pool[deg % song.pool.length] + oct);
          tone(when, f, sd * 2.1, 'square', song.arpGain, { lp: 3200, lpTo: 1200, bus: leadBus });
          tone(when, f * 2, sd * 1.2, 'triangle', song.arpGain * 0.45, { bus: leadBus });
        }
      }

      /* 마디 첫 박 강조 */
      if (est && s16 === 0 && bar % 8 === 0) {
        tone(when, midi(song.root + 24), sd * 6, 'sine', 0.05, { atk: 0.12, bus: leadBus });
      }
    }

    function start(s, atSongT) {
      song = s;
      stepIdx = Math.max(0, Math.floor((atSongT || 0) / s.step));
      offset = null;
      running = true;
      if (!on()) return;
      var c = ac();
      if (!c) return;
      try { if (c.state === 'suspended') c.resume(); } catch (e) { }
    }

    function tick(songT) {
      if (!running || !song) return;
      if (!on()) { offset = null; return; }
      var c = ac();
      if (!c || c.state !== 'running') return;
      if (offset == null) {
        offset = c.currentTime - songT + 0.03;
        stepIdx = Math.max(stepIdx, Math.floor((songT + 0.02) / song.step));
        try {
          master.gain.cancelScheduledValues(c.currentTime);
          master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), c.currentTime);
          master.gain.linearRampToValueAtTime(0.5, c.currentTime + 0.35);
        } catch (e) { }
      }
      var horizon = songT + 0.75;
      var guard = 0;
      while (stepIdx < song.steps && stepIdx * song.step <= horizon && guard++ < 64) {
        var when = offset + stepIdx * song.step;
        if (when > c.currentTime - 0.03) scheduleStep(stepIdx, when);
        stepIdx++;
      }
    }

    function stop(fade) {
      running = false;
      offset = null;
      if (ctx && master && fade !== false) {
        try {
          var t = ctx.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
          master.gain.linearRampToValueAtTime(0.0001, t + 0.22);
        } catch (e) { }
      }
    }

    function spectrum() {
      if (!analyser || !ctx || ctx.state !== 'running') return null;
      try { analyser.getByteFrequencyData(freqData); return freqData; } catch (e) { return null; }
    }

    return {
      start: start, tick: tick, stop: stop, spectrum: spectrum,
      suspend: function () { if (ctx) { try { ctx.suspend(); } catch (e) { } } },
      resume: function () { if (ctx) { try { ctx.resume(); } catch (e) { } } },
      ready: function () { return !!ctx; }
    };
  })();

  /* ---------------- 판정 헬퍼 ---------------- */
  function qualityOf(ad) {
    if (ad <= WIN_PERFECT) return 'perfect';
    if (ad <= WIN_GREAT) return 'great';
    if (ad <= WIN_GOOD) return 'good';
    return null;
  }
  var QW = { perfect: 1, great: 0.7, good: 0.4 };
  var QCOL = { perfect: '#8ffcff', great: '#5affc8', good: '#ffd166', miss: '#ff6b8b' };
  var QPCT = { perfect: '+100%', great: '+70%', good: '+40%', miss: 'BREAK' };
  var QLABEL = { perfect: 'PERFECT', great: 'GREAT', good: 'GOOD', miss: 'MISS' };

  function rankOf(acc, miss, total) {
    if (acc >= 95 && miss <= Math.max(1, total * 0.02)) return 'S';
    if (acc >= 88) return 'A';
    if (acc >= 78) return 'B';
    return 'C';
  }
  var RANK_COL = { S: '#ffd166', A: '#3ee7ff', B: '#c9a7ff', C: '#9aa8c7' };
  var RANK_EMOJI = { S: '👑', A: '🏆', B: '🎵', C: '🎧' };

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<div class="rh-wrap">' +
        '<div class="rh-stage" id="rhStage">' +
          '<aside class="rh-side" aria-hidden="true">' +
            '<div class="rh-card">' +
              '<small>NOW PLAYING</small>' +
              '<b id="rhNowTitle">네온 비트 러시</b>' +
              '<p id="rhNowSub">곡을 고르면 바로 시작해요</p>' +
              '<div class="rh-eq"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
            '</div>' +
            '<div class="rh-card">' +
              '<small>최고 기록</small>' +
              '<b id="rhSideBest">—</b>' +
              '<p>곡별 랭크·정확도가 저장됩니다</p>' +
            '</div>' +
          '</aside>' +
          '<div class="rh-board" id="rhBoard">' +
          '<div class="rh-frame" id="rhFrame">' +
            '<canvas class="rh-canvas" id="rhCanvas" aria-label="네온 비트 러시"></canvas>' +
            '<div class="rh-hud" id="rhHud">' +
              '<span class="gm-pill rh-score" id="rhScore">0</span>' +
              '<span class="gm-pill rh-combo" id="rhCombo">0 COMBO</span>' +
              '<span class="gm-pill rh-fever" id="rhFever">×1</span>' +
              '<span class="gm-pill rh-acc" id="rhAcc">100%</span>' +
            '</div>' +
            '<div class="rh-banner" id="rhBanner"></div>' +
            '<div class="rh-count" id="rhCount" hidden></div>' +
            '<div class="rh-sel" id="rhSel"></div>' +
            '<div class="rh-res" id="rhRes" hidden></div>' +
          '</div>' +
          '</div>' +
          '<aside class="rh-side rh-side-r" aria-hidden="true">' +
            '<div class="rh-card">' +
              '<small>조작</small>' +
              '<div class="rh-keys2"><kbd>D</kbd><kbd>F</kbd><kbd>J</kbd><kbd>K</kbd></div>' +
              '<p>하단 대형 패드를 탭해도 됩니다.<br>롱노트는 끝까지 누르고 있기!</p>' +
            '</div>' +
            '<div class="rh-card">' +
              '<small>판정</small>' +
              '<p><b class="rh-jp">PERFECT</b> ±55ms · <b class="rh-jg">GREAT</b> ±110ms<br><b class="rh-jd">GOOD</b> ±160ms · MISS 콤보 초기화</p>' +
            '</div>' +
          '</aside>' +
        '</div>' +
        '<p class="rh-tips" id="rhTips">D F J K · 하단 패드 탭 · 롱노트는 끝까지 누르기</p>' +
      '</div>';

    var wrapEl = root.querySelector('.rh-wrap');
    var stageEl = root.querySelector('#rhStage');
    var boardEl = root.querySelector('#rhBoard');
    var elNowTitle = root.querySelector('#rhNowTitle');
    var elNowSub = root.querySelector('#rhNowSub');
    var elSideBest = root.querySelector('#rhSideBest');
    var frameEl = root.querySelector('#rhFrame');
    var cv = root.querySelector('#rhCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#rhScore');
    var elCombo = root.querySelector('#rhCombo');
    var elFever = root.querySelector('#rhFever');
    var elAcc = root.querySelector('#rhAcc');
    var elHud = root.querySelector('#rhHud');
    var elBanner = root.querySelector('#rhBanner');
    var elCount = root.querySelector('#rhCount');
    var elSel = root.querySelector('#rhSel');
    var elRes = root.querySelector('#rhRes');
    var elTips = root.querySelector('#rhTips');

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'select',     // select | count | play | result
      song: null,
      notes: [],
      clockBase: 0,
      countEnd: 0,
      score: 0,
      combo: 0,
      maxCombo: 0,
      fever: 1,
      accSum: 0,
      accCount: 0,
      counts: { perfect: 0, great: 0, good: 0, miss: 0 },
      paused: false,
      auto: false,
      finished: false
    };
    var activeHold = [null, null, null, null];
    var laneDown = [false, false, false, false];
    var laneHitAt = [-9, -9, -9, -9];
    var laneFlash = [0, 0, 0, 0];
    var judgeTexts = [];
    var beatPulse = 0;
    var lastBeatIdx = -1;
    var viz = [];
    for (var vi = 0; vi < 32; vi++) viz.push(0);

    var particles = new api.fx.Particles(260);
    var shaker = new api.fx.Shaker();

    var dpr = 1, scale = 1, cssW = 1, cssH = 1;
    var bgGrad = null, dimGrad = null, padGrad = null;
    var starList = [];
    for (var si = 0; si < 54; si++) {
      starList.push({ x: Math.random() * VW, y: Math.random() * VH, r: 0.4 + Math.random() * 1.5, a: 0.15 + Math.random() * 0.5, s: 3 + Math.random() * 14 });
    }
    var glowCache = {};
    var raf = 0, alive = true, lastMs = 0;
    var store = loadStore();

    function nowSec() { return ((window.performance && performance.now) ? performance.now() : Date.now()) / 1000; }
    function songT() { return nowSec() - G.clockBase; }
    function songInfo() { return G.song || SONGS[0]; }

    /* ---------------- 레이아웃 ---------------- */
    function layout() {
      var aw = Math.max(120, boardEl.clientWidth - 4);
      var ah = Math.max(180, boardEl.clientHeight - 2);
      var sc = Math.min(aw / VW, ah / VH);
      cssW = Math.max(1, Math.floor(VW * sc));
      cssH = Math.max(1, Math.floor(VH * sc));
      scale = cssW / VW;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.style.width = cssW + 'px';
      cv.style.height = cssH + 'px';
      frameEl.style.width = cssW + 'px';
      frameEl.style.height = cssH + 'px';
      frameEl.style.fontSize = (13.2 * scale).toFixed(2) + 'px';
      cv.width = Math.max(1, Math.round(cssW * dpr));
      cv.height = Math.max(1, Math.round(cssH * dpr));

      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#070b1c');
      bgGrad.addColorStop(0.48, '#050810');
      bgGrad.addColorStop(1, '#0a0716');

      dimGrad = ctx.createLinearGradient(0, HIT_Y - 120, 0, HIT_Y + 10);
      dimGrad.addColorStop(0, 'rgba(62,231,255,0)');
      dimGrad.addColorStop(1, 'rgba(62,231,255,.10)');

      padGrad = ctx.createLinearGradient(0, PAD_TOP, 0, VH);
      padGrad.addColorStop(0, 'rgba(9,14,28,.92)');
      padGrad.addColorStop(1, 'rgba(4,7,14,.98)');
    }

    function glowSprite(col) {
      if (glowCache[col]) return glowCache[col];
      var s = 96, c = document.createElement('canvas');
      c.width = c.height = s;
      var g = c.getContext('2d');
      var rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      rg.addColorStop(0, col);
      rg.addColorStop(0.32, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, s, s);
      glowCache[col] = c;
      return c;
    }

    /* ---------------- 화면 전환 ---------------- */
    function showSelect() {
      G.phase = 'select';
      G.song = null;
      G.notes = [];
      G.finished = false;
      Music.stop();
      elRes.hidden = true;
      elCount.hidden = true;
      elSel.hidden = false;
      elSel.style.display = '';
      elHud.style.display = 'none';
      renderSongs();
      syncHud(true);
      if (elNowTitle) elNowTitle.textContent = '네온 비트 러시';
      if (elNowSub) elNowSub.textContent = '곡을 고르면 바로 시작해요';
      if (elSideBest) {
        var tb = bestTotal();
        elSideBest.textContent = tb > 0 ? fmtNum(tb) + '점' : '기록 없음';
      }
      elTips.textContent = 'D F J K · 하단 패드 탭 · 롱노트는 끝까지 누르기';
    }

    function renderSongs() {
      var html = '<div class="rh-sel-head">' +
        '<span class="rh-sel-kicker">🎵 NEON BEAT RUSH · v1.2</span>' +
        '<h4>네온 비트 러시</h4>' +
        '<p>4레인 리듬 액션 — 노래를 고르면 바로 시작!</p>' +
        '</div><div class="rh-songs">';
      for (var i = 0; i < SONGS.length; i++) {
        var s = SONGS[i];
        var b = store.bests[s.id];
        var bestTxt = b ? (b.rank + ' · ' + fmtNum(b.score)) : '기록 없음';
        html += '<button class="rh-song" data-song="' + s.id + '" type="button" style="--acc:' + s.accent + '">' +
          '<span class="rh-song-no">' + s.no + '</span>' +
          '<span class="rh-song-main"><b>' + s.title + '</b><small>' + s.bpm + ' BPM · ' + s.sub + '</small></span>' +
          '<span class="rh-song-diff is-' + s.diffKey + '">' + s.diff + '</span>' +
          '<span class="rh-song-best' + (b ? ' is-on' : '') + '">' + (b ? '<i>' + b.rank + '</i>' + fmtNum(b.score) : '기록 없음') + '</span>' +
          '</button>';
      }
      html += '</div>' +
        '<div class="rh-sel-foot">' +
        '<div class="rh-keys"><span style="--acc:' + LANE_COL[0] + '">D</span><span style="--acc:' + LANE_COL[1] + '">F</span>' +
        '<span style="--acc:' + LANE_COL[2] + '">J</span><span style="--acc:' + LANE_COL[3] + '">K</span></div>' +
        '<p>레인을 직접 탭해도 되고, 롱노트는 <b>끝까지 누르고 있어야</b> 점수가 들어가요.</p>' +
        '</div>';
      elSel.innerHTML = html;
      var btns = elSel.querySelectorAll('.rh-song');
      for (var k = 0; k < btns.length; k++) {
        btns[k].addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          startSong(this.getAttribute('data-song'));
        });
      }
    }

    function startSong(id) {
      var s = SONG_MAP[id];
      if (!s) return;
      api.sfx.unlock();
      api.addPlay();
      G.song = s;
      G.notes = chartOf(s).map(function (n) {
        return { t: n.t, lane: n.lane, hold: n.hold, idx: n.idx, judged: false, active: false, quality: null };
      });
      G.score = 0; G.combo = 0; G.maxCombo = 0; G.fever = 1;
      G.accSum = 0; G.accCount = 0;
      G.counts = { perfect: 0, great: 0, good: 0, miss: 0 };
      G.finished = false;
      G.paused = false;
      G.auto = false;
      activeHold = [null, null, null, null];
      laneDown = [false, false, false, false];
      laneFlash = [0, 0, 0, 0];
      judgeTexts.length = 0;
      particles.clear();
      lastBeatIdx = -1;
      elSel.hidden = true;
      elSel.style.display = 'none';
      elHud.style.display = '';
      elRes.hidden = true;
      elCount.hidden = false;
      G.phase = 'count';
      G.countEnd = nowSec() + COUNTDOWN;
      G.clockBase = G.countEnd;
      Music.start(s, 0);
      sfxCount(3);
      syncHud(true);
      elTips.textContent = s.title + ' · ' + s.bpm + ' BPM · ' + s.diff;
      if (elNowTitle) elNowTitle.textContent = s.title;
      if (elNowSub) elNowSub.textContent = s.bpm + ' BPM · ' + s.diff + ' · ' + s.sub;
      if (elSideBest) {
        var bb = store.bests[s.id];
        elSideBest.textContent = bb ? (bb.rank + ' · ' + fmtNum(bb.score)) : '기록 없음';
      }
    }

    function sfxCount(n) {
      try { api.sfx.count(n <= 1); } catch (e) { }
    }

    function beginPlay() {
      G.phase = 'play';
      elCount.hidden = true;
      banner('GO!', '#8ffcff');
      api.sfx.fever();
    }

    function banner(text, col) {
      elBanner.textContent = text;
      elBanner.style.color = col || '#eafcff';
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
    }

    /* ---------------- HUD ---------------- */
    function accNow() {
      if (!G.accCount) return 100;
      return (G.accSum / G.accCount) * 100;
    }
    function syncHud(force) {
      elScore.textContent = fmtNum(G.score) + '점';
      elCombo.textContent = G.combo > 0 ? (G.combo + ' COMBO') : '0 COMBO';
      elCombo.classList.toggle('is-on', G.combo >= 10);
      var fv = G.fever;
      elFever.textContent = '×' + fv;
      elFever.className = 'gm-pill rh-fever' + (fv > 1 ? ' is-hot' : '') + (fv >= 3 ? ' is-x' + fv : '');
      elAcc.textContent = (G.phase === 'select' ? 100 : accNow()).toFixed(1) + '%';
    }

    function updateFever() {
      var f = G.combo >= 60 ? 4 : G.combo >= 35 ? 3 : G.combo >= 15 ? 2 : 1;
      if (f !== G.fever) {
        G.fever = f;
        if (f > 1) {
          banner('FEVER ×' + f, f >= 4 ? '#ff9be4' : f >= 3 ? '#ffd166' : '#8ffcff');
          api.sfx.fever();
          shaker.add(4, 0.2);
        }
      }
    }

    /* ---------------- 판정 ---------------- */
    function popText(lane, q) {
      judgeTexts.push({ lane: lane, q: q, t: 0, ttl: 0.72 });
      if (judgeTexts.length > 12) judgeTexts.shift();
    }

    function flashLane(lane, big) {
      laneFlash[lane] = Math.max(laneFlash[lane], big ? 1 : 0.7);
    }

    function burstAt(lane, q) {
      var x = LANE_CX[lane], y = HIT_Y;
      var col = QCOL[q] || LANE_COL[lane];
      if (q === 'perfect') {
        particles.burst(x, y, 16, { colors: [col, '#ffffff', LANE_COL[lane]], speedMin: 90, speedMax: 320, ttl: 0.62, size: 3.2, grav: 220 });
        particles.ring(x, y, 8, 74, col, 0.42, 4);
        shaker.add(2.4, 0.14);
      } else if (q === 'great') {
        particles.burst(x, y, 9, { colors: [col, LANE_COL[lane]], speedMin: 70, speedMax: 220, ttl: 0.5, size: 2.6, grav: 220 });
      } else if (q === 'good') {
        particles.burst(x, y, 5, { colors: [col], speedMin: 50, speedMax: 150, ttl: 0.42, size: 2.2, grav: 200 });
      } else {
        particles.burst(x, y - 8, 6, { colors: ['#ff6b8b', '#7a2233'], speedMin: 30, speedMax: 110, ttl: 0.46, size: 2.2, grav: 260 });
      }
    }

    function judgeNote(n, q, dt) {
      var t = songT();
      var w = QW[q];
      G.combo += 1;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      G.counts[q] += 1;
      updateFever();
      if (n.hold > 0) {
        n.active = true; n.quality = q; n.headAt = t;
        activeHold[n.lane] = n;
        G.score += Math.round(100 * w * G.fever);
        popText(n.lane, q);
        flashLane(n.lane, true);
        burstAt(n.lane, q);
        api.sfx.hit(q);
        try { api.sfx.hold(); } catch (e) { }
        return;
      }
      n.judged = true;
      G.score += Math.round(100 * w * G.fever);
      G.accSum += w; G.accCount += 1;
      popText(n.lane, q);
      flashLane(n.lane, true);
      burstAt(n.lane, q);
      api.sfx.hit(q);
    }

    function finishHold(n, ok) {
      n.active = false;
      activeHold[n.lane] = null;
      n.judged = true;
      var q = n.quality || 'good';
      var w = QW[q];
      if (ok) {
        G.score += Math.round(80 * w * G.fever) + 40;
        G.accSum += w; G.accCount += 1;
        popText(n.lane, q);
        flashLane(n.lane, true);
        burstAt(n.lane, q);
        api.sfx.hit(q);
      } else {
        G.combo = 0; G.fever = 1;
        G.counts.miss += 1;
        G.accCount += 1;
        popText(n.lane, 'miss');
        flashLane(n.lane, false);
        burstAt(n.lane, 'miss');
        api.sfx.hit('miss');
        shaker.add(5, 0.18);
      }
    }

    function missNote(n) {
      n.judged = true;
      G.counts.miss += 1;
      G.accCount += 1;
      G.combo = 0; G.fever = 1;
      popText(n.lane, 'miss');
      burstAt(n.lane, 'miss');
      api.sfx.hit('miss');
    }

    function findJudgeable(lane) {
      var st = songT(), best = null, bd = 1e9;
      for (var i = 0; i < G.notes.length; i++) {
        var n = G.notes[i];
        if (n.t > st + WIN_GOOD) break;
        if (n.lane !== lane || n.judged || n.active) continue;
        var dt = st - n.t;
        if (dt > WIN_GOOD) continue;
        var a = Math.abs(dt);
        if (a < bd) { bd = a; best = n; }
      }
      return best ? { note: best, dt: st - best.t } : null;
    }

    /* ---------------- 입력 ---------------- */
    function press(lane) {
      if (G.phase !== 'play') return;
      laneDown[lane] = true;
      laneHitAt[lane] = nowSec();
      flashLane(lane, false);
      var hit = findJudgeable(lane);
      if (!hit) {
        if (GL.state.sound) { try { api.sfx.tap(); } catch (e) { } }
        return;
      }
      var q = qualityOf(Math.abs(hit.dt));
      if (!q) return;
      judgeNote(hit.note, q, hit.dt);
    }

    function release(lane) {
      laneDown[lane] = false;
      var h = activeHold[lane];
      if (!h) return;
      var endT = h.t + h.hold;
      if (songT() < endT - HOLD_BREAK) finishHold(h, false);
    }

    function laneFromX(x) {
      var l = Math.floor(x / LANE_W);
      return l < 0 ? 0 : l > 3 ? 3 : l;
    }

    function toVirtual(clientX, clientY) {
      var r = cv.getBoundingClientRect();
      return {
        x: (clientX - r.left) / Math.max(1, r.width) * VW,
        y: (clientY - r.top) / Math.max(1, r.height) * VH
      };
    }

    var pointerLane = {};

    function onPointerDown(e) {
      if (G.phase !== 'play' && G.phase !== 'count') return;
      e.preventDefault();
      api.sfx.unlock();
      var v = toVirtual(e.clientX, e.clientY);
      var lane = laneFromX(v.x);
      pointerLane[e.pointerId] = lane;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { }
      if (G.phase === 'play') press(lane);
    }
    function onPointerUp(e) {
      var lane = pointerLane[e.pointerId];
      if (lane == null) return;
      delete pointerLane[e.pointerId];
      if (G.phase === 'play') release(lane);
    }
    function onPointerCancel(e) { onPointerUp(e); }

    function onKeyDown(e) {
      var tg = e.target;
      if (tg && /^(input|textarea|select)$/i.test(tg.tagName)) return;
      if (tg && tg.isContentEditable) return;
      var k = e.key;
      var code = e.code || '';
      var lane = -1;
      if (code === 'KeyD' || k === 'd' || k === 'D') lane = 0;
      else if (code === 'KeyF' || k === 'f' || k === 'F') lane = 1;
      else if (code === 'KeyJ' || k === 'j' || k === 'J') lane = 2;
      else if (code === 'KeyK' || k === 'k' || k === 'K') lane = 3;
      else {
        var ai = LANE_ALT.indexOf(k);
        if (ai >= 0) lane = ai;
      }
      if (lane >= 0) {
        if (G.phase === 'play') {
          e.preventDefault();
          if (!laneDown[lane]) press(lane);
        }
        return;
      }
      if (k === ' ' || k === 'Enter') {
        if (G.phase === 'select') { e.preventDefault(); startSong('cyber'); }
        else if (G.phase === 'result') { e.preventDefault(); startSong(G.song ? G.song.id : 'cyber'); }
      }
      if (k === 'Escape' && G.phase !== 'select') { showSelect(); }
    }
    function onKeyUp(e) {
      var code = e.code || '';
      var lane = -1;
      if (code === 'KeyD' || e.key === 'd' || e.key === 'D') lane = 0;
      else if (code === 'KeyF' || e.key === 'f' || e.key === 'F') lane = 1;
      else if (code === 'KeyJ' || e.key === 'j' || e.key === 'J') lane = 2;
      else if (code === 'KeyK' || e.key === 'k' || e.key === 'K') lane = 3;
      else {
        var ai = LANE_ALT.indexOf(e.key);
        if (ai >= 0) lane = ai;
      }
      if (lane >= 0 && G.phase === 'play') release(lane);
    }

    /* ---------------- 결과 ---------------- */
    function finishSong() {
      if (G.finished) return;
      G.finished = true;
      G.phase = 'result';
      var total = G.notes.length;
      var acc = total ? (G.accSum / total) * 100 : 0;
      var rank = rankOf(acc, G.counts.miss, total);
      var coins = ({ S: 38, A: 28, B: 18, C: 10 })[rank] +
        ({ easy: 0, normal: 5, hard: 10 })[G.song.diffKey];

      var rec = {
        score: G.score, acc: Math.round(acc * 10) / 10, combo: G.maxCombo,
        rank: rank, at: Date.now()
      };
      var old = store.bests[G.song.id];
      var isBest = !old || rec.score > old.score;
      if (isBest) store.bests[G.song.id] = rec;
      store.plays[G.song.id] = (store.plays[G.song.id] || 0) + 1;
      saveStore(store);
      api.setBest(G.score);

      Music.stop();
      api.addCoins(coins, '네온 비트 러시 ' + fmtNum(G.score) + '점');
      api.sfx.finale();
      shaker.add(10, 0.5);
      particles.burst(VW / 2, HIT_Y - 40, 40, {
        colors: ['#3ee7ff', '#ff56d1', '#ffd166', '#ffffff', '#5affc8'],
        speedMin: 90, speedMax: 420, ttl: 1.1, size: 3.6, grav: 120
      });

      var missTotal = G.counts.miss;
      elRes.innerHTML =
        '<div class="rh-res-card">' +
          '<span class="rh-rank" style="--rc:' + RANK_COL[rank] + '">' + rank + '</span>' +
          '<h4>' + RANK_EMOJI[rank] + ' ' + (isBest ? '최고 기록 갱신!' : 'RESULT') + '</h4>' +
          '<p class="rh-res-sub">' + G.song.title + ' · ' + G.song.diff + ' · ' + G.song.bpm + ' BPM</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>정확도</small><b>' + acc.toFixed(1) + '%</b></div>' +
            '<div class="gm-result-cell"><small>최대 콤보</small><b>' + G.maxCombo + '</b></div>' +
            '<div class="gm-result-cell"><small>점수</small><b>' + fmtNum(G.score) + '</b></div>' +
          '</div>' +
          '<div class="rh-judges">' +
            '<span class="is-perfect">PERFECT <b>' + G.counts.perfect + '</b></span>' +
            '<span class="is-great">GREAT <b>' + G.counts.great + '</b></span>' +
            '<span class="is-good">GOOD <b>' + G.counts.good + '</b></span>' +
            '<span class="is-miss">MISS <b>' + missTotal + '</b></span>' +
          '</div>' +
          '<p class="rh-coin">🪙 +' + coins + ' 코인' + (old ? ' · 이전 최고 ' + fmtNum(old.score) : '') + '</p>' +
          '<div class="rh-res-btns">' +
            '<button class="gm-btn gm-btn-primary" id="rhAgain" type="button">↻ 다시 도전</button>' +
            '<button class="gm-btn" id="rhPick" type="button">🎵 곡 선택</button>' +
            '<button class="gm-btn gm-btn-ghost" id="rhOut" type="button">← 포털</button>' +
          '</div>' +
        '</div>';
      elRes.hidden = false;
      syncHud(true);
      var again = elRes.querySelector('#rhAgain');
      var pick = elRes.querySelector('#rhPick');
      var out = elRes.querySelector('#rhOut');
      if (again) again.addEventListener('click', function () { startSong(G.song.id); });
      if (pick) pick.addEventListener('click', function () { showSelect(); });
      if (out) out.addEventListener('click', function () { api.back(); });
    }

    /* ---------------- 업데이트 ---------------- */
    function update(dt) {
      var st = songT();

      if (G.phase === 'count') {
        var remain = G.countEnd - nowSec();
        var n = Math.ceil(remain);
        if (remain <= 0) {
          beginPlay();
        } else {
          var txt = String(Math.min(3, n));
          if (elCount.textContent !== txt) {
            elCount.textContent = txt;
            elCount.classList.remove('pop');
            void elCount.offsetWidth;
            elCount.classList.add('pop');
            sfxCount(n);
          }
        }
      }

      if (G.phase === 'play' || G.phase === 'count') {
        /* 비트 펄스 */
        var bi = Math.floor(st / songInfo().beat);
        if (bi !== lastBeatIdx) {
          lastBeatIdx = bi;
          if (bi >= 0) beatPulse = 1;
        }
        beatPulse = Math.max(0, beatPulse - dt * 3.4);

        /* 자동 판정(자동 완주/QA) */
        if (G.auto && G.phase === 'play') autoPlay(st);

        /* 롱노트 꼬리 완료 */
        for (var l = 0; l < 4; l++) {
          var h = activeHold[l];
          if (!h) continue;
          if (st >= h.t + h.hold) finishHold(h, true);
        }

        /* 자동 MISS */
        if (G.phase === 'play') {
          for (var i = 0; i < G.notes.length; i++) {
            var n = G.notes[i];
            if (n.judged || n.active) continue;
            if (st - n.t > WIN_MISS) missNote(n);
            else if (n.t > st + WIN_MISS) break;
          }
        }

        /* 곡 끝 */
        if (G.phase === 'play' && st > G.song.dur + 1.1) finishSong();
      }

      for (var f = 0; f < 4; f++) laneFlash[f] = Math.max(0, laneFlash[f] - dt * 3.1);

      for (var jt = judgeTexts.length - 1; jt >= 0; jt--) {
        judgeTexts[jt].t += dt;
        if (judgeTexts[jt].t > judgeTexts[jt].ttl) judgeTexts.splice(jt, 1);
      }

      particles.update(dt);
      shaker.update(dt);
      Music.tick(st);
      syncHud();
    }

    function autoPlay(st) {
      for (var i = 0; i < G.notes.length; i++) {
        var n = G.notes[i];
        if (n.t > st + 0.02) break;
        if (n.autoHit || n.judged || n.active) continue;
        n.autoHit = true;
        press(n.lane);
        (function (lane, hold) {
          var tickRelease = function () {
            if (!hold) { release(lane); return; }
            var h = activeHold[lane];
            if (!h) return;
            if (songT() >= h.t + h.hold - HOLD_BREAK) release(lane);
            else setTimeout(tickRelease, 60);
          };
          setTimeout(tickRelease, 70);
        })(n.lane, n.hold);
      }
    }

    /* ---------------- 그리기 ---------------- */
    function rrect(c, x, y, w, h, r) {
      var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
      c.beginPath();
      c.moveTo(x + rr, y);
      c.lineTo(x + w - rr, y);
      c.quadraticCurveTo(x + w, y, x + w, y + rr);
      c.lineTo(x + w, y + h - rr);
      c.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      c.lineTo(x + rr, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - rr);
      c.lineTo(x, y + rr);
      c.quadraticCurveTo(x, y, x + rr, y);
      c.closePath();
    }

    function drawBackground(st) {
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, VW, VH);

      /* 별/먼지 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < starList.length; i++) {
        var s = starList[i];
        var y = (s.y + st * s.s) % VH;
        if (y < 0) y += VH;
        ctx.globalAlpha = s.a * (0.5 + 0.5 * Math.sin(st * 2 + i));
        ctx.fillStyle = i % 3 === 0 ? '#9b6bff' : '#7fe9ff';
        ctx.beginPath();
        ctx.arc(s.x, y, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      /* 원근 그리드 */
      ctx.save();
      ctx.globalAlpha = 0.22 + beatPulse * 0.16;
      ctx.strokeStyle = '#2c5f8f';
      ctx.lineWidth = 1;
      for (var gx = 0; gx <= LANES; gx++) {
        ctx.beginPath();
        ctx.moveTo(gx * LANE_W, 0);
        ctx.lineTo(gx * LANE_W, HIT_Y);
        ctx.stroke();
      }
      var flow = (st * 0.55) % 1;
      for (var gy = 0; gy < 9; gy++) {
        var yy = ((gy + flow) / 9) * HIT_Y;
        var a = 0.06 + (yy / HIT_Y) * 0.14;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(VW, yy);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawLanes() {
      for (var l = 0; l < 4; l++) {
        var x = l * LANE_W;
        var grd = ctx.createLinearGradient(0, 0, 0, HIT_Y);
        var base = l % 2 === 0 ? 'rgba(62,231,255,' : 'rgba(120,80,255,';
        grd.addColorStop(0, base + '0.015)');
        grd.addColorStop(1, base + '0.085)');
        ctx.fillStyle = grd;
        ctx.fillRect(x, 0, LANE_W, HIT_Y);

        /* 레인 경계 */
        ctx.strokeStyle = 'rgba(140,180,255,.10)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, PAD_TOP);
        ctx.stroke();

        /* 히트 빔 */
        var fl = laneFlash[l];
        if (fl > 0.02) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var beam = ctx.createLinearGradient(0, 0, 0, HIT_Y + 40);
          beam.addColorStop(0, 'rgba(0,0,0,0)');
          beam.addColorStop(0.55, hexA(LANE_COL[l], 0.05 * fl));
          beam.addColorStop(1, hexA(LANE_COL[l], 0.42 * fl));
          ctx.fillStyle = beam;
          ctx.fillRect(x + 2, 0, LANE_W - 4, HIT_Y + 40);
          ctx.restore();
        }
        /* 누르고 있는 레인 */
        if (laneDown[l]) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = hexA(LANE_COL[l], 0.09);
          ctx.fillRect(x + 2, 0, LANE_W - 4, HIT_Y);
          ctx.restore();
        }
      }
    }

    function hexA(hex, a) {
      var h = hex.replace('#', '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
      return 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
    }

    function drawSpectrum(st) {
      var data = Music.spectrum();
      var bars = 32, bw = VW / bars;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < bars; i++) {
        var v;
        var half = bars / 2;
        var j = i < half ? i : bars - 1 - i;
        if (data) {
          var idx = Math.floor(Math.pow(j / half, 0.75) * 40) + 2;
          v = Math.min(1, (data[idx] || 0) / 200);
        } else {
          v = 0.18 + 0.82 * Math.max(0, Math.sin(st * 5.1 + j * 0.7)) * (0.4 + 0.6 * beatPulse);
        }
        viz[i] = viz[i] * 0.72 + v * 0.28;
        var hh = 4 + viz[i] * 54;
        var x = i * bw + 1.5;
        var colr = j < 8 ? '#3ee7ff' : j < 12 ? '#5affc8' : j < 16 ? '#ffd166' : '#ff56d1';
        var g = ctx.createLinearGradient(0, HIT_Y - hh, 0, HIT_Y + 4);
        g.addColorStop(0, hexA(colr, 0.05));
        g.addColorStop(1, hexA(colr, 0.55));
        ctx.fillStyle = g;
        ctx.fillRect(x, HIT_Y - hh, bw - 3, hh);
      }
      ctx.restore();
    }

    /* 선택 화면 배경 데모 (노래 고르기 전 흐르는 노트) */
    var demoSeed = [];
    (function () {
      var r = mulberry32(20261129);
      for (var i = 0; i < 26; i++) {
        demoSeed.push({ k: r(), lane: Math.floor(r() * 4), hold: 0 });
      }
    })();

    function drawDemo(st) {
      for (var i = 0; i < demoSeed.length; i++) {
        var d = demoSeed[i];
        var ph = (st * 0.28 + d.k) % 1;
        var y = ph * (HIT_Y + 140) - 90;
        if (y < -40) continue;
        var x = d.lane * LANE_W, cx = LANE_CX[d.lane];
        var w = LANE_W * 0.5, h = 17;
        if (d.hold) {
          var tl = d.hold * PPS;
          ctx.save();
          ctx.globalAlpha = 0.24;
          ctx.fillStyle = LANE_COL[d.lane];
          rrect(ctx, cx - w * 0.2, y - tl, w * 0.4, tl, w * 0.2);
          ctx.fill();
          ctx.restore();
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.22;
        ctx.drawImage(glowSprite(LANE_COL[d.lane]), cx - 42, y - 34, 84, 68);
        ctx.restore();
        var bg = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
        bg.addColorStop(0, LANE_COL2[d.lane]);
        bg.addColorStop(0.5, LANE_COL[d.lane]);
        bg.addColorStop(1, LANE_DARK[d.lane]);
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = bg;
        rrect(ctx, cx - w / 2, y - h / 2, w, h, 6);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      /* 판정선 미세 스파크 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var s = 0; s < 16; s++) {
        var t2 = (st * 0.6 + s * 0.137) % 1;
        var px = ((s * 97) % VW);
        ctx.globalAlpha = (1 - t2) * 0.35;
        ctx.fillStyle = LANE_COL[s % 4];
        ctx.fillRect(px, HIT_Y - 4 - t2 * 26, 2, 8);
      }
      ctx.restore();
    }

    function noteY(t, st) { return HIT_Y - (t - st) * PPS; }

    function drawNotes(st) {
      var song = songInfo();
      for (var i = 0; i < G.notes.length; i++) {
        var n = G.notes[i];
        if (n.judged && !n.active) continue;
        var y = noteY(n.t, st);
        if (y > VH + 40) continue;
        var tailY = n.hold ? noteY(n.t + n.hold, st) : y;
        if (n.hold && tailY > VH + 40) { /* 꼬리가 화면 아래로 */ }

        /* 롱노트 꼬리 */
        if (n.hold) {
          var top = tailY, bot = y;
          if (bot > top) {
            var cw = LANE_W * 0.34;
            var cx = LANE_CX[n.lane] - cw / 2;
            var gg = ctx.createLinearGradient(0, top, 0, bot);
            gg.addColorStop(0, hexA(LANE_COL[n.lane], 0.42));
            gg.addColorStop(1, hexA(LANE_COL[n.lane], 0.16));
            ctx.fillStyle = gg;
            rrect(ctx, cx, top, cw, Math.max(6, bot - top), cw / 2);
            ctx.fill();
            ctx.strokeStyle = hexA(LANE_COL[n.lane], 0.75);
            ctx.lineWidth = 2;
            ctx.stroke();
            /* 꼬리 끝 마커 */
            ctx.fillStyle = hexA(LANE_COL2[n.lane], 0.9);
            rrect(ctx, cx - 3, top - 5, cw + 6, 6, 3);
            ctx.fill();
          }
        }

        if (y < TOP_Y - 30) continue;

        var w = LANE_W * 0.78, h = 26;
        var x = LANE_CX[n.lane] - w / 2;
        var alpha = 1;
        if (n.active) alpha = 0.35;

        /* 글로우 */
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55 * alpha;
        var gs = glowSprite(LANE_COL[n.lane]);
        ctx.drawImage(gs, LANE_CX[n.lane] - 52, y - 42, 104, 84);
        ctx.restore();

        /* 몸통 */
        ctx.globalAlpha = alpha;
        var bodyG = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
        bodyG.addColorStop(0, LANE_COL2[n.lane]);
        bodyG.addColorStop(0.45, LANE_COL[n.lane]);
        bodyG.addColorStop(1, LANE_DARK[n.lane]);
        ctx.fillStyle = bodyG;
        rrect(ctx, x, y - h / 2, w, h, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        rrect(ctx, x + 6, y - h / 2 + 4, w - 12, 4, 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    function drawHitLine(st) {
      var pulse = 0.55 + beatPulse * 0.45;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createLinearGradient(0, HIT_Y - 3, 0, HIT_Y + 3);
      g.addColorStop(0, 'rgba(62,231,255,.15)');
      g.addColorStop(0.5, 'rgba(200,250,255,' + (0.75 * pulse).toFixed(2) + ')');
      g.addColorStop(1, 'rgba(62,231,255,.15)');
      ctx.fillStyle = g;
      ctx.fillRect(0, HIT_Y - 3, VW, 6);

      var halo = ctx.createLinearGradient(0, HIT_Y - 26, 0, HIT_Y + 26);
      halo.addColorStop(0, 'rgba(62,231,255,0)');
      halo.addColorStop(0.5, 'rgba(120,240,255,' + (0.16 * pulse).toFixed(2) + ')');
      halo.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, HIT_Y - 26, VW, 52);
      ctx.restore();

      for (var l = 0; l < 4; l++) {
        var cx = LANE_CX[l];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.5 + laneFlash[l] * 0.5;
        var cg = ctx.createRadialGradient(cx, HIT_Y, 0, cx, HIT_Y, 34);
        cg.addColorStop(0, hexA(LANE_COL[l], 0.55));
        cg.addColorStop(1, hexA(LANE_COL[l], 0));
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(cx, HIT_Y, 34, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawPads(st) {
      /* 패드 배경 */
      ctx.fillStyle = padGrad;
      ctx.fillRect(0, PAD_TOP, VW, VH - PAD_TOP);
      ctx.strokeStyle = 'rgba(140,180,255,.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, PAD_TOP + 0.5);
      ctx.lineTo(VW, PAD_TOP + 0.5);
      ctx.stroke();

      for (var l = 0; l < 4; l++) {
        var x = l * LANE_W + 5, w = LANE_W - 10;
        var y = PAD_TOP + 8, h = VH - PAD_TOP - 16;
        var down = laneDown[l];
        var fl = laneFlash[l];
        var g = ctx.createLinearGradient(0, y, 0, y + h);
        if (down) {
          g.addColorStop(0, hexA(LANE_COL[l], 0.55));
          g.addColorStop(1, hexA(LANE_COL[l], 0.18));
        } else {
          g.addColorStop(0, hexA(LANE_COL[l], 0.16 + fl * 0.3));
          g.addColorStop(1, 'rgba(10,16,30,.72)');
        }
        ctx.fillStyle = g;
        rrect(ctx, x, y, w, h, 14);
        ctx.fill();
        ctx.strokeStyle = hexA(LANE_COL[l], down ? 0.95 : 0.42 + fl * 0.4);
        ctx.lineWidth = down ? 2.4 : 1.5;
        ctx.stroke();

        /* 키 라벨 */
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = down ? '#ffffff' : hexA(LANE_COL2[l], 0.92);
        ctx.font = '800 26px "Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif';
        ctx.fillText(LANE_KEY[l], x + w / 2, y + h * 0.42);
        ctx.fillStyle = hexA(LANE_COL[l], down ? 0.9 : 0.5);
        ctx.font = '700 9px "Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif';
        ctx.fillText('TAP', x + w / 2, y + h * 0.72);
        ctx.restore();

        /* 눌림 리플 */
        if (down) {
          var since = nowSec() - laneHitAt[l];
          if (since < 0.35) {
            var k = since / 0.35;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = (1 - k) * 0.55;
            ctx.fillStyle = hexA(LANE_COL[l], 0.5);
            rrect(ctx, x, y, w, h, 14);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }

    function drawCombo(st) {
      if (G.combo < 3 || G.phase === 'select' || G.phase === 'result') return;
      var cx = VW / 2, cy = 300;
      var pop = 1 + Math.min(0.35, laneFlash.reduce(function (a, b) { return Math.max(a, b); }, 0) * 0.25);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 150);
      g.addColorStop(0, hexA(G.fever >= 3 ? '#ffd166' : '#3ee7ff', 0.13));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 150, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var col = G.fever >= 4 ? '#ff9be4' : G.fever >= 3 ? '#ffd166' : G.fever >= 2 ? '#8ffcff' : '#dffaff';
      ctx.shadowColor = col;
      ctx.shadowBlur = 22;
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.95;
      ctx.font = '900 ' + Math.round(52 * pop) + 'px "Pretendard",system-ui,sans-serif';
      ctx.fillText(String(G.combo), cx, cy);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#cfe7ff';
      ctx.font = '800 11px "Pretendard",system-ui,sans-serif';
      ctx.fillText('C O M B O', cx, cy + 38);
      if (G.fever > 1) {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = col;
        ctx.font = '900 13px "Pretendard",system-ui,sans-serif';
        ctx.fillText('FEVER ×' + G.fever, cx, cy - 42);
      }
      ctx.restore();
    }

    function drawJudgeTexts() {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < judgeTexts.length; i++) {
        var j = judgeTexts[i];
        var k = j.t / j.ttl;
        var y = HIT_Y - 46 - k * 34;
        var a = k < 0.15 ? k / 0.15 : (1 - Math.max(0, k - 0.55) / 0.45);
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = QCOL[j.q];
        ctx.shadowColor = QCOL[j.q];
        ctx.shadowBlur = 12;
        ctx.font = '900 ' + (j.q === 'miss' ? 15 : 17) + 'px "Pretendard",system-ui,sans-serif';
        ctx.fillText(QLABEL[j.q], LANE_CX[j.lane], y);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = Math.max(0, a) * 0.75;
        ctx.font = '800 9px "Pretendard",system-ui,sans-serif';
        ctx.fillText(QPCT[j.q], LANE_CX[j.lane], y + 15);
      }
      ctx.restore();
    }

    function drawProgress(st) {
      var d = G.song ? G.song.dur : 1;
      var p = Math.max(0, Math.min(1, st / d));
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      ctx.fillRect(0, 0, VW, 3);
      var g = ctx.createLinearGradient(0, 0, VW, 0);
      g.addColorStop(0, '#3ee7ff');
      g.addColorStop(1, '#ff56d1');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW * p, 3);
    }

    function render(dt) {
      var st = songT();
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      ctx.clearRect(0, 0, VW, VH);
      var sh = shaker.offset();
      ctx.save();
      ctx.translate(sh.x, sh.y);
      drawBackground(st);
      drawLanes();
      if (G.phase === 'play' || G.phase === 'count' || G.phase === 'result') {
        drawSpectrum(st);
        drawNotes(st);
        drawHitLine(st);
        drawPads(st);
        drawCombo(st);
        drawJudgeTexts();
        drawProgress(st);
      } else {
        drawDemo(st);
        drawHitLine(st);
        drawPads(st);
      }
      particles.draw(ctx);
      ctx.restore();
    }

    /* ---------------- 루프 ---------------- */
    function loop(ms) {
      if (!alive) return;
      var dt = lastMs ? Math.min(0.05, (ms - lastMs) / 1000) : 0.016;
      lastMs = ms;
      if (!G.paused) {
        try { update(dt); } catch (e) { console.warn('[rhythm]', e); }
        try { render(dt); } catch (e2) { console.warn('[rhythm] draw', e2); }
      }
      raf = requestAnimationFrame(loop);
    }

    /* ---------------- 일시정지 ---------------- */
    var pauseAt = 0, pauseRemain = 0;
    function onVis() {
      if (document.hidden) {
        if (!G.paused) {
          G.paused = true;
          pauseAt = songT();
          if (G.phase === 'count') pauseRemain = G.countEnd - nowSec();
          Music.suspend();
        }
      } else if (G.paused) {
        G.paused = false;
        G.clockBase = nowSec() - pauseAt;
        if (G.phase === 'count') G.countEnd = nowSec() + Math.max(0.3, pauseRemain);
        lastMs = 0;
        Music.resume();
      }
    }

    /* ---------------- QA 훅 ---------------- */
    function qaState() {
      var st = songT();
      var next = null;
      for (var i = 0; i < G.notes.length; i++) {
        if (!G.notes[i].judged && !G.notes[i].active) { next = G.notes[i]; break; }
      }
      return {
        phase: G.phase,
        song: G.song ? G.song.id : null,
        songT: Math.round(st * 1000) / 1000,
        score: G.score, combo: G.combo, maxCombo: G.maxCombo, fever: G.fever,
        acc: Math.round(accNow() * 10) / 10,
        judged: { perfect: G.counts.perfect, great: G.counts.great, good: G.counts.good, miss: G.counts.miss },
        notesTotal: G.notes.length,
        noteY: next ? Math.round(noteY(next.t, st)) : null,
        next: next ? { t: Math.round(next.t * 1000) / 1000, lane: next.lane, hold: next.hold, dt: Math.round((st - next.t) * 1000) / 1000 } : null,
        activeHolds: activeHold.filter(Boolean).length,
        coins: GL.state.coins,
        best: GL.getBest('rhythm'),
        songBest: G.song ? (store.bests[G.song.id] || null) : null,
        diff: G.song ? G.song.diffKey : null,
        dur: G.song ? Math.round(G.song.dur * 100) / 100 : 0,
        auto: G.auto,
        audio: (GL.state && GL.state.sound) ? 'on' : 'muted',
        size: { cssW: cssW, cssH: cssH, scale: Math.round(scale * 1000) / 1000 },
        selVisible: !elSel.hidden,
        resVisible: !elRes.hidden,
        countVisible: !elCount.hidden,
        lanes: 4
      };
    }

    function seek(t, fill) {
      if (!G.song) return false;
      if (fill) {
        for (var i = 0; i < G.notes.length; i++) {
          var n = G.notes[i];
          if (n.t < t && !n.judged && !n.active) {
            n.judged = true;
            G.counts.perfect += 1;
            G.accSum += 1; G.accCount += 1;
            G.score += Math.round(100 * G.fever);
            if (G.combo < 200) G.combo += 1;
            if (G.combo > G.maxCombo) G.maxCombo = G.combo;
          }
        }
      }
      G.clockBase = nowSec() - t;
      lastBeatIdx = -1;
      return true;
    }

    /* ---------------- 시작 ---------------- */
    layout();
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(boardEl);
    }

    cv.addEventListener('pointerdown', onPointerDown);
    cv.addEventListener('pointerup', onPointerUp);
    cv.addEventListener('pointercancel', onPointerCancel);
    cv.addEventListener('pointerleave', function (e) {
      var lane = pointerLane[e.pointerId];
      if (lane != null && e.pointerType === 'mouse') onPointerUp(e);
    });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);

    showSelect();
    update(0.016);
    render(0.016);
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        Music.stop(false);
        cv.removeEventListener('pointerdown', onPointerDown);
        cv.removeEventListener('pointerup', onPointerUp);
        cv.removeEventListener('pointercancel', onPointerCancel);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
        root.textContent = '';
      },
      pause: function () { onVis(); },
      resize: function () { layout(); },
      __qa: {
        state: qaState,
        start: startSong,
        select: showSelect,
        press: press,
        release: release,
        auto: function (onOff) { G.auto = !!onOff; return G.auto; },
        seek: seek,
        finish: finishSong,
        rank: function (acc, miss, total) { return rankOf(acc, miss || 0, total || 1); },
        chart: function (id) {
          var s = SONG_MAP[id] || SONGS[0];
          var c = chartOf(s);
          var holds = c.filter(function (n) { return n.hold > 0; }).length;
          return { notes: c.length, holds: holds, dur: Math.round(s.dur * 100) / 100, first: c[0] ? Math.round(c[0].t * 100) / 100 : null, last: c[c.length - 1] ? Math.round(c[c.length - 1].t * 100) / 100 : null };
        }
      }
    };
  }

  /* ============================================================
     카드 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a1230');
    g.addColorStop(0.6, '#05080f');
    g.addColorStop(1, '#0a0518');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var lanes = 4, lw = w / lanes;
    var hitY = h * 0.74;
    var cols = ['#3ee7ff', '#ff56d1', '#ffd166', '#5affc8'];
    var beat = 0.28, tt = t / 1000;

    /* 배경 그리드 */
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = '#2c5f8f';
    ctx.lineWidth = 1;
    for (var i = 0; i <= lanes; i++) {
      ctx.beginPath(); ctx.moveTo(i * lw, 0); ctx.lineTo(i * lw, hitY); ctx.stroke();
    }
    ctx.restore();

    for (var l = 0; l < lanes; l++) {
      var grd = ctx.createLinearGradient(0, 0, 0, hitY);
      grd.addColorStop(0, 'rgba(62,231,255,0)');
      grd.addColorStop(1, l % 2 ? 'rgba(255,86,209,.14)' : 'rgba(62,231,255,.14)');
      ctx.fillStyle = grd;
      ctx.fillRect(l * lw, 0, lw, hitY);
    }

    /* 떨어지는 노트 */
    var nw = lw * 0.5, nh = Math.max(4, h * 0.034);
    for (var k = 0; k < 11; k++) {
      var ph = ((tt * 0.85 + k * 0.163) % 1);
      var y = ph * hitY;
      var ln = (k * 3 + Math.floor(tt / beat)) % lanes;
      var nx = ln * lw + (lw - nw) / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.17 * (1 - ph * 0.5);
      ctx.fillStyle = cols[ln];
      ctx.beginPath();
      ctx.ellipse(ln * lw + lw / 2, y, nw * 0.6, nh * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 0.92 - ph * 0.25;
      ctx.fillStyle = cols[ln];
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(nx, y - nh / 2, nw, nh, nh / 2); }
      else { ctx.rect(nx, y - nh / 2, nw, nh); }
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    /* 판정선 + 스펙트럼 */
    var pulse = 0.5 + 0.5 * Math.sin(tt * 9);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var s = 0; s < 22; s++) {
      var v = (0.3 + 0.7 * Math.abs(Math.sin(tt * 4 + s * 0.8))) * pulse;
      var bh = 2 + v * h * 0.09;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = s < 8 ? '#3ee7ff' : s < 15 ? '#ffd166' : '#ff56d1';
      ctx.fillRect((s / 22) * w + 1, hitY - bh, w / 22 - 2, bh);
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var lg = ctx.createLinearGradient(0, hitY - 2, 0, hitY + 2);
    lg.addColorStop(0, 'rgba(160,250,255,.2)');
    lg.addColorStop(0.5, 'rgba(220,255,255,' + (0.6 + pulse * 0.4) + ')');
    lg.addColorStop(1, 'rgba(160,250,255,.2)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, hitY - 2, w, 4);
    ctx.restore();

    /* 패드 */
    for (var p = 0; p < lanes; p++) {
      var on = (Math.floor(tt * 6) % 4) === p;
      ctx.fillStyle = on ? cols[p] : 'rgba(10,16,30,.6)';
      ctx.globalAlpha = on ? 0.5 : 0.9;
      var padY = hitY + 6, padH = Math.max(6, h - hitY - 10);
      var px = p * lw + 2, pw = lw - 4;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(px, padY, pw, padH, 3); ctx.fill(); }
      else ctx.fillRect(px, padY, pw, padH);
      ctx.globalAlpha = 1;
    }

    /* 네온 타이틀 */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#9b6bff';
    var rg = ctx.createRadialGradient(w * 0.5, h * 0.2, 2, w * 0.5, h * 0.2, w * 0.7);
    rg.addColorStop(0, 'rgba(155,107,255,.5)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.52)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  /* ============================================================
     등록
     ============================================================ */
  GL.register({
    id: 'rhythm',
    title: '네온 비트 러시',
    icon: '🎵',
    genre: 'action',
    accent: '#9b6bff',
    isNew: true,
    desc: '리듬·콤보. 4레인 노트를 D/F/J/K로 받아치는 리듬 액션 — 신스 3곡 · 롱노트 · FEVER ×4.',
    keywords: '리듬 리듬게임 음악 노트 콤보 비트 네온 rhythm beat music neon 4레인 롱노트 홀드 판정 퍼펙트',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    bestInit: function () { return bestTotal(); },
    preview: preview,
    drawPreview: preview,
    create: create
  });

  /* 저장된 곡별 최고 기록을 포털 카드에 반영 */
  try {
    var _bt = bestTotal();
    if (_bt > 0) GL.setBest(_bt);
  } catch (e) { }
})();
