/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON NONOGRAM — PIXEL ART  (id: neon-nonogram)
 * ----------------------------------------------------------------------------
 *  v5.6 신작 1호 (91번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 상단·좌측 숫자 힌트(연속 칸 수)를 보고 격자를 채워 숨은 네온 픽셀 아트를 완성.
 *    · [■ 채우기 | ✕ 체크] 모드 토글 + 드래그 연속 칠하기/지우기.
 *    · 💡 힌트 ×3 (정답 칸 1개 공개) · 🔗 자동 X (행/열 완성 시 빈 칸 자동 X) 옵션.
 *    · 완성된 행/열의 숫자 힌트는 자동으로 흐려지고, 모순이 생기면 붉게 경고.
 *    · 오답 칸을 칠하면 하트 -1 (하트 3개) + 실수 펄스.
 *    · 8칸 연속 무실수 채우기 → 🔥 PIXEL FEVER 10초 (점수 2배 · 네온 오라).
 *    · 23개 픽셀 아트 스테이지 (5×5 튜토리얼 → 8×8 → 10×10).
 *      전 스테이지 **유일해 검증 완료**(파이썬 DFS: 해 1개).
 *    · 클리어 시 채운 칸이 실제 컬러 도트 아트로 빛나며 완성되는 연출.
 *
 *  연출
 *    · 네온 그리드 성운 배경 · 셀 채움 그라데이션 · 완성 라인 글로우 · X 마킹
 *    · 파티클 · 링 · 점수 팝업 · 배너 · 화면 흔들림 · 플래시 · 스테이지 리빌 웨이브
 *    · WebAudio 셀 탭음 · X 마킹음 · 라인 완성 차임 · 오답 버즈 · 스테이지 팡파르
 *
 *  포털 계약
 *    destroy() · pause()/resume()(포인터·키 입력 가드) · resize() · api.setBest 실시간
 *    종료 시 결과 오버레이(.gm-overlay / .gm-result-card, '다시 도전')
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
  var TAU = Math.PI * 2;
  var MAX_DPR = 2;

  var HUD_H = 92;
  var GRID_TOP = 98;
  var GRID_BOT = 640;
  var CTRL_TOP = 648;
  var FOOT_TOP = 776;

  var FEVER_TIME = 10;
  var FEVER_TRIGGER = 8;
  var MAX_HEARTS = 3;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";
  var EMOJI_FONT = "'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";

  var C = {
    bg0: '#05060f', bg1: '#0a0d22',
    cyan: '#34e6ff', cyanSoft: '#c8faff',
    pink: '#ff4fd8', gold: '#ffd45c', green: '#6dffab',
    violet: '#c9a7ff', red: '#ff5468', steel: '#7c8bb0',
    ink: '#eef6ff', dim: '#5a688c',
    accent: '#34e6ff'
  };

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function rr(g, x, y, w, h, r) {
    var rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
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
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function heartPath(g, cx, cy, s) {
    g.beginPath();
    g.moveTo(cx, cy + s * 0.78);
    g.bezierCurveTo(cx - s * 1.18, cy - s * 0.12, cx - s * 0.56, cy - s * 1.06, cx, cy - s * 0.32);
    g.bezierCurveTo(cx + s * 0.56, cy - s * 1.06, cx + s * 1.18, cy - s * 0.12, cx, cy + s * 0.78);
    g.closePath();
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 셀 탭 · X 마킹 · 라인 차임 · 오답 버즈 · 스테이지 팡파르
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null, master = null, noiseBuf = null, muted = false;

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
        master.gain.value = 0.40;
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
      var peak = o.gain == null ? 0.12 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack == null ? 0.006 : o.attack));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0);
      osc.stop(t0 + o.dur + 0.02);
    }
    function noise(dur, gain, hp, q, delay) {
      var c = ac();
      if (!c) { return; }
      if (!noiseBuf) {
        noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < d.length; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = hp || 1400;
      f.Q.value = q || 1.0;
      var g = c.createGain();
      g.gain.setValueAtTime(gain || 0.08, t0);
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
      tap: function (k) {
        var f = 480 * Math.pow(1.0595, (k || 0) * 2);
        tone({ freq: f, to: f * 1.26, dur: 0.055, type: 'triangle', gain: 0.075 });
      },
      erase: function () {
        tone({ freq: 300, to: 210, dur: 0.06, type: 'sine', gain: 0.06 });
      },
      mark: function () {
        noise(0.045, 0.055, 3200, 1.4);
        tone({ freq: 880, to: 660, dur: 0.045, type: 'square', gain: 0.03 });
      },
      unmark: function () {
        tone({ freq: 520, to: 380, dur: 0.05, type: 'square', gain: 0.028 });
      },
      wrong: function () {
        tone({ freq: 180, to: 92, dur: 0.22, type: 'sawtooth', gain: 0.10 });
        tone({ freq: 128, to: 74, dur: 0.24, type: 'square', gain: 0.05, delay: 0.02 });
        noise(0.16, 0.09, 520, 0.7);
      },
      line: function (n) {
        var base = [659, 784, 988, 1175][Math.min(3, n || 0)];
        tone({ freq: base, dur: 0.13, type: 'triangle', gain: 0.09 });
        tone({ freq: base * 1.5, dur: 0.16, type: 'sine', gain: 0.06, delay: 0.05 });
      },
      hint: function () {
        [1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.12, type: 'sine', gain: 0.06, delay: i * 0.045 });
        });
      },
      fever: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'square', gain: 0.05, delay: i * 0.055 });
          tone({ freq: f * 2, dur: 0.16, type: 'sine', gain: 0.045, delay: i * 0.055 + 0.012 });
        });
        noise(0.5, 0.055, 2200, 0.9);
      },
      clear: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.30, type: 'triangle', gain: 0.10, delay: i * 0.09 });
        });
        tone({ freq: 2093, dur: 0.5, type: 'sine', gain: 0.05, delay: 0.5 });
        noise(0.6, 0.05, 2800, 1.0);
      },
      over: function () {
        [440, 370, 311, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.34, type: 'sawtooth', gain: 0.07, delay: i * 0.11 });
        });
        noise(0.5, 0.07, 340, 0.6);
      },
      ui: function () {
        tone({ freq: 720, to: 960, dur: 0.06, type: 'triangle', gain: 0.07 });
      },
      heartLost: function () {
        tone({ freq: 330, to: 140, dur: 0.30, type: 'square', gain: 0.08 });
      }
    };
  }

  /* ==========================================================================
   * 2. 스테이지 — 23개 픽셀 아트 (전부 유일해 검증 · gen_nonogram.py)
   *    5×5 튜토리얼 2 · 8×8 16 · 10×10 5
   * ========================================================================== */
  var STAGES = [
    { name: '하트', w: 5, h: 5, pal: ['#ff4fd8', '#ffd45c'],
      art: ['.1.1.', '11111', '11111', '.111.', '..1..'] },
    { name: '플러스', w: 5, h: 5, pal: ['#34e6ff'],
      art: ['..2..', '..2..', '22222', '..2..', '..2..'] },
    { name: '로켓', w: 8, h: 8, pal: ['#34e6ff', '#ffd45c'],
      art: ['...11...', '...11...', '..1111..', '..1111..', '.111111.', '11.11.11', '11.11.11', '...22...'] },
    { name: '왕관', w: 8, h: 8, pal: ['#ffd45c', '#ff4fd8', '#6dffab'],
      art: ['........', '.1....1.', '.1.2..1.', '.11.2.11', '.1112111', '11111111', '11111111', '.333333.'] },
    { name: '고양이', w: 8, h: 8, pal: ['#ff4fd8', '#34e6ff'],
      art: ['1......1', '11....11', '11111111', '1.2112.1', '11111111', '11.22.11', '11111111', '.111111.'] },
    { name: '유령', w: 8, h: 8, pal: ['#c9a7ff', '#0b1024'],
      art: ['..1111..', '.111111.', '11111111', '12211221', '11111111', '11111111', '11111111', '1.1.1.1.'] },
    { name: '다이아몬드', w: 8, h: 8, pal: ['#34e6ff', '#c8faff'],
      art: ['...11...', '..1111..', '.111111.', '11111111', '.111111.', '..1111..', '...11...', '........'] },
    { name: '번개', w: 8, h: 8, pal: ['#ffd45c', '#ffb800'],
      art: ['....1111', '...1111.', '..1111..', '.1111111', '...1111.', '..111...', '.111....', '111.....'] },
    { name: '검', w: 8, h: 8, pal: ['#c8faff', '#ffd45c'],
      art: ['...11...', '...11...', '...11...', '.111111.', '...11...', '...22...', '...22...', '..2222..'] },
    { name: '음표', w: 7, h: 8, pal: ['#6dffab', '#34e6ff'],
      art: ['....111', '....1.1', '....1.1', '....1..', '....1..', '..111..', '.11111.', '.1111..'] },
    { name: '해골', w: 8, h: 8, pal: ['#e8f4ff', '#0b1024'],
      art: ['..1111..', '.111111.', '11111111', '12211221', '11111111', '11122111', '.121121.', '.1.11.1.'] },
    { name: '버섯', w: 8, h: 8, pal: ['#ff4fd8', '#ffe9d6'],
      art: ['..1111..', '.111111.', '11211211', '11111111', '.222222.', '..2222..', '..2222..', '..2222..'] },
    { name: '열쇠', w: 8, h: 8, pal: ['#ffd45c', '#c8faff'],
      art: ['..111...', '.11.11..', '.11.11..', '..1111..', '...11...', '...11...', '...111..', '...11...'] },
    { name: '물고기', w: 8, h: 8, pal: ['#34e6ff', '#c9a7ff'],
      art: ['.....1..', '..111111', '.1121111', '11211111', '.1121111', '..111111', '.....1..', '........'] },
    { name: '꽃', w: 8, h: 8, pal: ['#ff4fd8', '#6dffab'],
      art: ['..1..1..', '.111111.', '11122111', '.111111.', '..1..1..', '...22...', '..1221..', '...22...'] },
    { name: '우산', w: 8, h: 8, pal: ['#c9a7ff', '#ff4fd8'],
      art: ['...11...', '..1111..', '.111111.', '11111111', '...22...', '...22...', '...22...', '..222...'] },
    { name: '모래시계', w: 8, h: 8, pal: ['#34e6ff', '#ffd45c'],
      art: ['11111111', '.111111.', '..1111..', '...11...', '...11...', '..1111..', '.111111.', '11111111'] },
    { name: '별', w: 8, h: 8, pal: ['#ffd45c', '#ff4fd8'],
      art: ['...11...', '...11...', '11111111', '.111111.', '.111111.', '..1111..', '.11..11.', '11....11'] },
    { name: '에일리언', w: 10, h: 10, pal: ['#6dffab', '#34e6ff'],
      art: ['..........', '..1....1..', '...1..1...', '..111111..', '.11111111.', '11.1111.11', '1111111111', '1.1....1.1', '..1....1..', '..........'] },
    { name: '로봇', w: 10, h: 10, pal: ['#34e6ff', '#ffd45c'],
      art: ['...2222...', '...1111...', '..111111..', '..112211..', '..111111..', '.11111111.', '1111111111', '.11111111.', '..1....1..', '..1....1..'] },
    { name: '대형 하트', w: 10, h: 10, pal: ['#ff4fd8', '#ffd45c'],
      art: ['..........', '.11....11.', '1111..1111', '1111111111', '1111111111', '.11111111.', '..111111..', '...1111...', '....11....', '..........'] },
    { name: '물약', w: 10, h: 10, pal: ['#c9a7ff', '#6dffab'],
      art: ['....22....', '....11....', '...1111...', '..111111..', '.11111111.', '1111111111', '1111331111', '1113333111', '.11111111.', '..111111..'] },
    { name: '대형 왕관', w: 10, h: 10, pal: ['#ffd45c', '#ff4fd8', '#6dffab'],
      art: ['.1......1.', '.1..2...1.', '.1..2..11.', '.11.2.111.', '1111211111', '1111111111', '1113333111', '1111111111', '.11111111.', '..........'] }
  ];

  function lineRuns(vals) {
    var out = [], cur = 0;
    for (var i = 0; i < vals.length; i++) {
      if (vals[i]) { cur++; }
      else if (cur) { out.push(cur); cur = 0; }
    }
    if (cur) { out.push(cur); }
    return out;
  }

  function computeHints(art, w, h) {
    var rows = [], cols = [], r, c;
    for (r = 0; r < h; r++) {
      var line = [];
      for (c = 0; c < w; c++) { line.push(art[r].charAt(c) !== '.' ? 1 : 0); }
      rows.push(lineRuns(line));
    }
    for (c = 0; c < w; c++) {
      var col = [];
      for (r = 0; r < h; r++) { col.push(art[r].charAt(c) !== '.' ? 1 : 0); }
      cols.push(lineRuns(col));
    }
    return { rows: rows, cols: cols };
  }

  /* 한 줄이 아직 힌트를 만족할 수 있는 배치인지 (X 표시 = 빈 칸 확정) */
  function lineFeasible(cells, hint) {
    var n = cells.length, hn = hint.length;
    var memo = {};
    function go(i, k) {
      var key = i * 16 + k;
      if (memo[key] !== undefined) { return memo[key]; }
      var res = false;
      if (k === hn) {
        for (var j = i; j < n; j++) {
          if (cells[j] === 1) { memo[key] = false; return false; }
        }
        memo[key] = true; return true;
      }
      if (i >= n) { memo[key] = false; return false; }
      if (cells[i] !== 1) { if (go(i + 1, k)) { res = true; } }
      if (!res && i + hint[k] <= n) {
        var ok = true, j2;
        for (j2 = i; j2 < i + hint[k]; j2++) { if (cells[j2] === -1) { ok = false; break; } }
        if (ok && (i + hint[k] === n || cells[i + hint[k]] !== 1)) {
          var next = i + hint[k];
          if (next < n) { next++; }
          if (go(next, k + 1)) { res = true; }
        }
      }
      memo[key] = res;
      return res;
    }
    return go(0, 0);
  }

  /* ==========================================================================
   * 3. 허브 카드 프리뷰 — 미니 노노그램 + 스캔 라인
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) / 1000;
    var cols = 6, rows = 6, cell = Math.min(Math.floor((w - 34) / cols), Math.floor((h - 34) / rows));
    cell = Math.max(6, cell);
    var gw = cell * cols, gh = cell * rows;
    var ox = (w - gw) / 2 + 6, oy = (h - gh) / 2 + 6;

    var art = [
      '.11.11',
      '111111',
      '111111',
      '.1111.',
      '..11..',
      '..11..'
    ];
    var pal = [C.pink, C.gold];

    c2.save();
    var bg = c2.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0a0718');
    bg.addColorStop(1, '#0d1226');
    c2.fillStyle = bg;
    c2.fillRect(0, 0, w, h);

    var sweep = (t * 0.55) % 1;

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var x = ox + c * cell, y = oy + r * cell;
        var on = art[r].charAt(c) !== '.';
        var wave = 0.5 + 0.5 * Math.sin(t * 2.4 - (r + c) * 0.42);
        if (on) {
          var col = pal[(r + c) % 2];
          c2.fillStyle = hexA(col, 0.55 + wave * 0.45);
          rr(c2, x + 1, y + 1, cell - 2, cell - 2, Math.max(1.5, cell * 0.18));
          c2.fill();
        } else {
          c2.fillStyle = 'rgba(52,230,255,0.055)';
          rr(c2, x + 1, y + 1, cell - 2, cell - 2, Math.max(1.5, cell * 0.18));
          c2.fill();
        }
        if (Math.abs(sweep * cols - c) < 0.6) {
          c2.fillStyle = 'rgba(200,250,255,0.18)';
          c2.fillRect(x, y, cell, cell);
        }
      }
    }
    /* 힌트 숫자 자리 */
    c2.fillStyle = 'rgba(124,139,176,0.85)';
    c2.font = '600 ' + Math.max(6, Math.round(cell * 0.5)) + 'px ' + FONT;
    c2.textAlign = 'right';
    c2.textBaseline = 'middle';
    for (var r2 = 0; r2 < rows; r2++) {
      var rn = lineRuns(art[r2].split('').map(function (ch) { return ch !== '.' ? 1 : 0; }));
      c2.fillText(rn.join(' '), ox - 3, oy + r2 * cell + cell / 2);
    }
    c2.restore();
  }

  /* ==========================================================================
   * 4. create() — 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 4-1. 스타일 ---------------- */
    var CSS = [
      '.nnm-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060f;font-family:', FONT, ';}',
      '.nnm-host [hidden]{display:none !important;}',
      '.nnm-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nnm-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:14px;box-sizing:border-box;overflow:auto;',
      'background:radial-gradient(120% 90% at 50% 0%,rgba(52,230,255,0.16),rgba(5,6,15,0.94) 55%,rgba(5,6,15,0.985));}',
      '.nnm-card{width:min(432px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 16px;',
      'border-radius:22px;text-align:center;color:#eef6ff;',
      'background:linear-gradient(165deg,rgba(14,22,48,0.97),rgba(7,9,22,0.99));',
      'border:1.5px solid rgba(52,230,255,0.38);box-shadow:0 0 38px rgba(52,230,255,0.12),0 0 74px rgba(255,79,216,0.10);}',
      '.nnm-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(52,230,255,0.85));}',
      '.nnm-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#34e6ff,#6dffab,#ffd45c);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nnm-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#9fd8ea;opacity:0.9;}',
      '.nnm-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#cfdcee;}',
      '.nnm-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#aebddb;}',
      '.nnm-rules li{display:flex;gap:7px;margin-bottom:2px;}',
      '.nnm-rules b{color:#ffd45c;font-weight:700;flex:0 0 46px;}',
      '.nnm-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#03151b;cursor:pointer;',
      'background:linear-gradient(90deg,#34e6ff,#6dffab 60%,#ffd45c);box-shadow:0 6px 24px rgba(52,230,255,0.24);}',
      '.nnm-btn:active{transform:scale(0.965);}',
      '.nnm-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(52,230,255,0.36);',
      'background:rgba(52,230,255,0.08);color:#cdf6ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nnm-btn2:active{transform:scale(0.97);}',
      '.nnm-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#7f8fb3;}',
      '.nnm-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nnm-stat{padding:9px 6px;border-radius:12px;background:rgba(52,230,255,0.07);border:1px solid rgba(52,230,255,0.2);}',
      '.nnm-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#8fc7db;}',
      '.nnm-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef6ff;font-variant-numeric:tabular-nums;}',
      '.nnm-art{margin:12px auto 0;display:block;border-radius:14px;background:rgba(8,14,32,0.85);',
      'border:1px solid rgba(52,230,255,0.22);}',
      '.nnm-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#cdf6ff;}',
      '.nnm-over-title.hot{background:linear-gradient(90deg,#34e6ff,#6dffab,#ffd45c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;}',
      '.nnm-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#e8fdff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(52,230,255,0.42);}',
      '.nnm-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nnm-veil{padding:6px;}',
      '.nnm-card{padding:10px 14px 9px;border-radius:16px;}',
      '.nnm-ico{font-size:26px;}',
      '.nnm-title{font-size:18px;}',
      '.nnm-sub{font-size:8px;letter-spacing:1.5px;}',
      '.nnm-desc{display:none;}',
      '.nnm-rules{margin-top:6px;font-size:11px;line-height:1.42;}',
      '.nnm-rules li{margin-bottom:0;}',
      '.nnm-rules b{flex:0 0 40px;}',
      '.nnm-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nnm-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nnm-note{display:none;}',
      '.nnm-stats{gap:5px;margin-top:8px;}',
      '.nnm-stat{padding:5px 4px;}',
      '.nnm-stat span{font-size:8.5px;}',
      '.nnm-stat strong{font-size:15px;}',
      '.nnm-art{display:none;}',
      '.nnm-over-title{font-size:18px;}',
      '.nnm-scoreline{margin-top:4px;font-size:19px;}',
      '.nnm-pause-ico{font-size:26px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nnm-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nnm-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nnm-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 4-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nnm-veil');
    var startCard = el('div', 'nnm-card');
    startCard.appendChild(el('div', 'nnm-ico', '\uD83E\uDDE9'));
    startCard.appendChild(el('div', 'nnm-title', '네온 네모로직'));
    startCard.appendChild(el('div', 'nnm-sub', 'PIXEL ART · NONOGRAM'));
    startCard.appendChild(el('div', 'nnm-desc',
      '위·왼쪽 숫자는 그 줄에 연속으로 칠할 칸 수입니다. 숫자를 단서로 칸을 채워 ' +
      '숨겨진 네온 픽셀 아트를 완성하세요. 완성되면 그림이 컬러로 빛납니다.'));
    var rules = el('ul', 'nnm-rules');
    [
      ['채우기', '숫자만큼 연속으로 칠하기'],
      ['체크', '확실히 빈 칸은 ✕ 로 표시'],
      ['드래그', '한 번에 여러 칸 연속 칠하기'],
      ['자동 X', '완성된 줄의 빈 칸 자동 표시'],
      ['피버', '8칸 무실수 → 10초 점수 2배']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nnm-btn', '\u25B6 스테이지 1 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nnm-note', '23개 픽셀 아트 · 하트 3개 · 💡 힌트 3회'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 4-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nnm-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nnm-card');
    pauseCard.appendChild(el('div', 'nnm-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nnm-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nnm-desc', '그림은 도망가지 않아요. 준비되면 이어서 채웁니다.'));
    var resumeBtn = el('button', 'nnm-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nnm-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nnm-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 4-4. 스테이지 클리어 ---------------- */
    var clearVeil = el('div', 'nnm-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'nnm-card');
    clearCard.appendChild(el('div', 'nnm-ico', '\uD83C\uDFA8'));
    var clearTitle = el('div', 'nnm-over-title hot', 'PIXEL COMPLETE');
    clearCard.appendChild(clearTitle);
    var clearSub = el('div', 'nnm-sub', 'NEON NONOGRAM · PIXEL ART');
    clearCard.appendChild(clearSub);
    var clearArt = document.createElement('canvas');
    clearArt.className = 'nnm-art';
    clearCard.appendChild(clearArt);
    var clearLine = el('div', 'nnm-scoreline', '+0');
    clearCard.appendChild(clearLine);
    var clearStats = el('div', 'nnm-stats');
    var clearRefs = {};
    [['SCORE', 'score'], ['TIME BONUS', 'bonus'], ['TIME', 'time'], ['HEARTS', 'hearts']].forEach(function (d) {
      var st = el('div', 'nnm-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      clearStats.appendChild(st);
      clearRefs[d[1]] = v;
    });
    clearCard.appendChild(clearStats);
    var clearNextBtn = el('button', 'nnm-btn', '\u25B6 다음 픽셀 아트');
    clearNextBtn.type = 'button';
    clearCard.appendChild(clearNextBtn);
    var clearEndBtn = el('button', 'nnm-btn2', '\uD83C\uDFC1 여기서 마치기');
    clearEndBtn.type = 'button';
    clearCard.appendChild(clearEndBtn);
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 4-5. 결과 화면 ---------------- */
    var overVeil = el('div', 'nnm-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nnm-card gm-result-card');
    overCard.appendChild(el('div', 'nnm-ico', '\uD83E\uDDE9'));
    var overTitle = el('div', 'nnm-over-title', 'PIXEL RUN');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nnm-sub', 'NEON NONOGRAM · PIXEL ART'));
    var overScoreLine = el('div', 'nnm-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nnm-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['ART', 'art']].forEach(function (d) {
      var st = el('div', 'nnm-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nnm-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nnm-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nnm-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 4-6. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';            /* ready | play | clear | over */
    var stageIdx = 0;
    var stage = STAGES[0];
    var rows = 5, cols = 5;

    var sol = [];
    var colorIdx = [];
    var state = [];
    var rowHint = [], colHint = [];
    var rowSt = [], colSt = [];
    var rowAwarded = [], colAwarded = [];

    var score = 0;
    var bestScore = 0;
    var hearts = MAX_HEARTS;
    var hintLeft = 3;
    var autoX = true;
    var mode = 0;                   /* 0 = fill, 1 = mark */
    var clean = 0;
    var maxClean = 0;
    var feverT = 0;
    var feverFlash = 0;
    var stageTime = 0;
    var stageBonus = 0;
    var linesDone = 0;
    var runLines = 0;
    var totalFill = 0;
    var filledNow = 0;

    var cur = { r: 0, c: 0 };       /* 키보드 커서 */
    var cursorOn = false;

    var fxParts = [];
    var fxRings = [];
    var fxTexts = [];
    var banners = [];
    var reveal = { on: false, t: 0, order: [] };

    var shakeT = 0, shakeDur = 0.3, shakeMag = 0;
    var flashT = 0, flashDur = 0.3, flashA = 0, flashCol = '52,230,255';

    var L = { x: 0, y: 0, cell: 40, ox: 0, oy: 0, laneL: 30, laneT: 30 };
    var CTL = {};

    var lastTs = 0;
    var tGlobal = 0;
    var fpsAvg = 60, fpsFrames = 0, fpsAcc = 0;
    var lastReported = -1, reportT = 0, pendingScore = -1;
    var backdrop = null;

    var pointerDown = null;
    var stroke = null;

    /* ---------------- 4-7. 레이아웃 ---------------- */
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
      computeLayout();
    }

    function computeLayout() {
      var maxRH = 1, maxCH = 1, i;
      for (i = 0; i < rows; i++) { maxRH = Math.max(maxRH, (rowHint[i] || []).length); }
      for (i = 0; i < cols; i++) { maxCH = Math.max(maxCH, (colHint[i] || []).length); }

      var laneL = maxRH * 11 + 8;
      var laneT = maxCH * 11 + 8;
      var availW = VW - 16 - laneL - 10;
      var availH = GRID_BOT - GRID_TOP - laneT;
      var cap = cols <= 5 ? 62 : (cols <= 8 ? 50 : 40);
      var cell = Math.min(cap, Math.floor(availW / cols), Math.floor(availH / rows));
      cell = Math.max(16, cell);

      var gw = laneL + cell * cols;
      var gh = laneT + cell * rows;
      L.cell = cell;
      L.laneL = laneL;
      L.laneT = laneT;
      L.x = Math.round((VW - gw) / 2);
      L.y = GRID_TOP + Math.round((GRID_BOT - GRID_TOP - gh) / 2);
      L.ox = L.x + laneL;
      L.oy = L.y + laneT;

      /* 하단 컨트롤 */
      CTL.fill = { x: 16, y: CTRL_TOP + 2, w: 214, h: 54 };
      CTL.mark = { x: 250, y: CTRL_TOP + 2, w: 214, h: 54 };
      CTL.hint = { x: 16, y: CTRL_TOP + 64, w: 146, h: 50 };
      CTL.autoX = { x: 174, y: CTRL_TOP + 64, w: 290, h: 50 };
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

    function cellAt(p) {
      if (p.x < L.ox || p.y < L.oy) { return null; }
      var c = Math.floor((p.x - L.ox) / L.cell);
      var r = Math.floor((p.y - L.oy) / L.cell);
      if (c < 0 || c >= cols || r < 0 || r >= rows) { return null; }
      return { r: r, c: c };
    }

    /* ---------------- 4-8. 스테이지 · 판 ---------------- */
    function buildStage(idx) {
      stageIdx = clamp(idx, 0, STAGES.length - 1);
      stage = STAGES[stageIdx];
      rows = stage.h;
      cols = stage.w;
      sol = [];
      colorIdx = [];
      state = [];
      var r, c;
      for (r = 0; r < rows; r++) {
        for (c = 0; c < cols; c++) {
          var ch = stage.art[r].charAt(c);
          sol.push(ch !== '.' ? 1 : 0);
          colorIdx.push(ch === '.' ? -1 : (Math.max(1, Math.min(3, Number(ch))) - 1));
          state.push(0);
        }
      }
      var hints = computeHints(stage.art, cols, rows);
      rowHint = hints.rows;
      colHint = hints.cols;
      rowSt = new Array(rows); colSt = new Array(cols);
      rowAwarded = new Array(rows); colAwarded = new Array(cols);
      for (r = 0; r < rows; r++) { rowSt[r] = 0; rowAwarded[r] = false; }
      for (c = 0; c < cols; c++) { colSt[c] = 0; colAwarded[c] = false; }
      totalFill = 0;
      for (r = 0; r < sol.length; r++) { if (sol[r]) { totalFill++; } }
      filledNow = 0;
      linesDone = 0;
      stageTime = 0;
      stageBonus = 0;
      cur = { r: 0, c: 0 };
      reveal = { on: false, t: 0, order: [] };
      updateStatuses(false);
      computeLayout();
    }

    function cellColor(r, c) {
      var ci = colorIdx[r * cols + c];
      if (ci < 0) { return C.cyan; }
      return stage.pal[Math.min(stage.pal.length - 1, ci)] || C.cyan;
    }

    function lineCells(kind, i) {
      var out = [], k;
      if (kind === 'row') {
        for (k = 0; k < cols; k++) {
          var st = state[i * cols + k];
          out.push(st === 1 ? 1 : (st === 2 ? -1 : 0));
        }
      } else {
        for (k = 0; k < rows; k++) {
          var st2 = state[k * cols + i];
          out.push(st2 === 1 ? 1 : (st2 === 2 ? -1 : 0));
        }
      }
      return out;
    }

    function updateStatuses(award) {
      var r, c, newly = [];
      for (r = 0; r < rows; r++) {
        var vals = lineCells('row', r);
        var rn = lineRuns(vals.map(function (v) { return v === 1 ? 1 : 0; }));
        var hint = rowHint[r];
        var eq = rn.length === hint.length;
        for (var k = 0; eq && k < rn.length; k++) { if (rn[k] !== hint[k]) { eq = false; } }
        var prev = rowSt[r];
        rowSt[r] = eq ? 1 : (lineFeasible(vals, hint) ? 0 : 2);
        if (award && eq && !prev) { newly.push({ kind: 'row', i: r }); }
      }
      for (c = 0; c < cols; c++) {
        var vals2 = lineCells('col', c);
        var rn2 = lineRuns(vals2.map(function (v) { return v === 1 ? 1 : 0; }));
        var hint2 = colHint[c];
        var eq2 = rn2.length === hint2.length;
        for (var k2 = 0; eq2 && k2 < rn2.length; k2++) { if (rn2[k2] !== hint2[k2]) { eq2 = false; } }
        var prev2 = colSt[c];
        colSt[c] = eq2 ? 1 : (lineFeasible(vals2, hint2) ? 0 : 2);
        if (award && eq2 && !prev2) { newly.push({ kind: 'col', i: c }); }
      }
      if (award && newly.length) { onLinesDone(newly); }
    }

    function onLinesDone(list) {
      var gained = 0;
      for (var n = 0; n < list.length; n++) {
        var it = list[n];
        if (it.kind === 'row') {
          if (rowAwarded[it.i]) { continue; }
          rowAwarded[it.i] = true;
          gained += 250;
          linesDone++;
          glowLine('row', it.i);
          if (autoX) { autoMarkLine('row', it.i); }
        } else {
          if (colAwarded[it.i]) { continue; }
          colAwarded[it.i] = true;
          gained += 250;
          linesDone++;
          glowLine('col', it.i);
          if (autoX) { autoMarkLine('col', it.i); }
        }
      }
      if (gained > 0) {
        score += Math.round(gained * (feverT > 0 ? 2 : 1));
        SFX.line(list.length);
        reportScore(false);
      }
      updateStatuses(false);
      checkStageClear();
    }

    function autoMarkLine(kind, i) {
      var k;
      if (kind === 'row') {
        for (k = 0; k < cols; k++) {
          if (state[i * cols + k] === 0) { state[i * cols + k] = 2; }
        }
      } else {
        for (k = 0; k < rows; k++) {
          if (state[k * cols + i] === 0) { state[k * cols + i] = 2; }
        }
      }
    }

    function glowLine(kind, i) {
      var x0, y0, x1, y1;
      if (kind === 'row') {
        x0 = L.ox; y0 = L.oy + i * L.cell + L.cell / 2;
        x1 = L.ox + cols * L.cell; y1 = y0;
      } else {
        x0 = L.ox + i * L.cell + L.cell / 2; y0 = L.oy;
        x1 = x0; y1 = L.oy + rows * L.cell;
      }
      fxRings.push({ kind: 'line', x0: x0, y0: y0, x1: x1, y1: y1, t: 0, dur: 0.55, col: C.green });
      for (var n = 0; n < 8; n++) {
        fxParts.push({
          x: lerp(x0, x1, Math.random()),
          y: lerp(y0, y1, Math.random()),
          vx: rand(-40, 40), vy: rand(-60, -10),
          life: 0.4 + Math.random() * 0.4, t: 0, col: C.green, size: rand(1.2, 2.4), grav: 120
        });
      }
    }

    /* ---------------- 4-9. 채우기 · 지우기 · 마킹 ---------------- */
    function flushScore() {
      if (typeof A.setBest !== 'function') { return; }
      if (pendingScore < 0 || pendingScore === lastReported || reportT > 0) { return; }
      var v = pendingScore;
      lastReported = v;
      reportT = 0.4;
      try { A.setBest(v); } catch (e) { }
    }
    function reportScore(force) {
      var v = Math.round(score);
      if (v > pendingScore) { pendingScore = v; }
      if (force) { pendingScore = v; lastReported = -1; reportT = 0; flushScore(); return; }
      flushScore();
    }

    function shake(dur, mag) { shakeDur = dur; shakeT = dur; shakeMag = mag; }
    function flash(col, a, dur) { flashCol = col; flashA = a; flashDur = dur; flashT = dur; }
    function addText(x, y, txt, col, size, life) {
      fxTexts.push({ x: x, y: y, txt: txt, col: col || C.gold, size: size || 18, t: 0, dur: life || 0.9, vy: -46 });
      if (fxTexts.length > 22) { fxTexts.shift(); }
    }
    function addBanner(txt, sub, col, life) {
      banners.push({ txt: txt, sub: sub || '', col: col || C.cyan, t: 0, dur: life || 1.6 });
      if (banners.length > 3) { banners.shift(); }
    }
    function burst(x, y, col, n, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        var v = spd * (0.35 + Math.random() * 0.9);
        fxParts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
          life: 0.35 + Math.random() * 0.5, t: 0, col: col, size: rand(1.4, 2.8), grav: 300
        });
      }
      if (fxParts.length > 300) { fxParts.splice(0, fxParts.length - 300); }
    }

    function startFever() {
      feverT = FEVER_TIME;
      feverFlash = 1;
      clean = 0;
      addBanner('\uD83D\uDD25 PIXEL FEVER', '10초 · 점수 2배 · 네온 오라', C.gold, 2.0);
      SFX.fever();
      flash('255,212,92', 0.18, 0.5);
      shake(0.28, 5);
      fxRings.push({ kind: 'ring', x: L.ox + cols * L.cell / 2, y: L.oy + rows * L.cell / 2, r0: 8, r1: 300, t: 0, dur: 0.75, col: C.gold });
    }

    function mistake(r, c) {
      hearts = Math.max(0, hearts - 1);
      shake(0.16, 5);
      flash('255,84,104', 0.16, 0.35);
      SFX.wrong();
      SFX.heartLost();
      var cx = L.ox + c * L.cell + L.cell / 2;
      var cy = L.oy + r * L.cell + L.cell / 2;
      burst(cx, cy, C.red, 14, 150);
      addText(cx, cy - 8, '\u2716 MISS', C.red, 15, 0.8);
      fxTexts.push({ x: cx, y: cy, txt: '', col: C.red, size: 1, t: 0, dur: 0.001, vy: 0 });
      state[r * cols + c] = 4;   /* 4 = 오답 펄스 */
      state[r * cols + c] = 0;
      clean = 0;
      if (hearts <= 0) { endRun('NO HEARTS'); }
    }

    function applyStroke(r, c, act, penalized) {
      var i = r * cols + c;
      if (state[i] === 4) { return penalized; }
      if (act === 'fill') {
        if (state[i] === 1) { return penalized; }
        if (sol[i] === 0) {
          if (!penalized) { mistake(r, c); return true; }
          return penalized;
        }
        state[i] = 1;
        filledNow++;
        clean++;
        if (clean > maxClean) { maxClean = clean; }
        score += 60 * (feverT > 0 ? 2 : 1);
        reportScore(false);
        SFX.tap(c % 8);
        var cx = L.ox + c * L.cell + L.cell / 2;
        var cy = L.oy + r * L.cell + L.cell / 2;
        burst(cx, cy, cellColor(r, c), 5, 80);
        if (clean >= FEVER_TRIGGER && feverT <= 0) { startFever(); }
        else if (clean > 0 && clean % 4 === 0) {
          addText(cx, cy - 10, '\u00D7' + clean, C.gold, 12, 0.7);
        }
      } else if (act === 'erase') {
        if (state[i] !== 1) { return penalized; }
        state[i] = 0;
        filledNow = Math.max(0, filledNow - 1);
        SFX.erase();
      } else if (act === 'mark') {
        if (state[i] === 2) { return penalized; }
        if (state[i] === 1) { return penalized; }
        state[i] = 2;
        SFX.mark();
      } else if (act === 'unmark') {
        if (state[i] !== 2) { return penalized; }
        state[i] = 0;
        SFX.unmark();
      }
      if (act === 'fill' || act === 'erase' || act === 'mark' || act === 'unmark') {
        updateStatuses(true);
      }
      return penalized;
    }

    function startStroke(r, c) {
      var i = r * cols + c;
      var act;
      if (mode === 0) { act = state[i] === 1 ? 'erase' : 'fill'; }
      else { act = state[i] === 2 ? 'unmark' : 'mark'; }
      stroke = { act: act, penalized: false, last: -1 };
      stroke.penalized = applyStroke(r, c, act, false);
      stroke.last = i;
    }

    function dragStroke(r, c) {
      if (!stroke) { return; }
      var i = r * cols + c;
      if (i === stroke.last) { return; }
      stroke.last = i;
      stroke.penalized = applyStroke(r, c, stroke.act, stroke.penalized);
    }

    function useHint() {
      if (phase !== 'play' || paused) { return; }
      if (hintLeft <= 0) {
        addBanner('HINT 0', '힌트를 모두 사용했습니다', C.steel, 1.2);
        SFX.ui();
        return;
      }
      var pool = [], i;
      for (i = 0; i < sol.length; i++) {
        if (sol[i] === 1 && state[i] !== 1) { pool.push(i); }
      }
      if (!pool.length) { return; }
      var pick = pool[Math.floor(Math.random() * pool.length)];
      var r = Math.floor(pick / cols), c = pick % cols;
      hintLeft--;
      state[pick] = 1;
      filledNow++;
      SFX.hint();
      var cx = L.ox + c * L.cell + L.cell / 2;
      var cy = L.oy + r * L.cell + L.cell / 2;
      fxRings.push({ kind: 'ring', x: cx, y: cy, r0: 4, r1: L.cell * 1.6, t: 0, dur: 0.6, col: C.gold });
      burst(cx, cy, C.gold, 16, 130);
      addText(cx, cy - 12, 'HINT', C.gold, 12, 0.9);
      updateStatuses(true);
    }

    function checkStageClear() {
      if (phase !== 'play' || over) { return; }
      var i;
      for (i = 0; i < sol.length; i++) {
        if (sol[i] === 1 && state[i] !== 1) { return; }
      }
      finishStage();
    }

    function finishStage() {
      phase = 'clear';
      runLines += linesDone;
      stroke = null;
      stageBonus = Math.max(0, Math.round(760 - stageTime * 5));
      var heartBonus = hearts * 150;
      score += stageBonus + heartBonus;
      reportScore(true);
      SFX.clear();
      flash('200,255,240', 0.24, 0.6);
      shake(0.3, 6);
      /* 리빌 웨이브 */
      var order = [];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          if (sol[r * cols + c] === 1) {
            var d = Math.abs(c - (cols - 1) / 2) + Math.abs(r - (rows - 1) / 2);
            order.push({ r: r, c: c, d: d, dl: d * 0.045 + Math.random() * 0.12 });
          }
        }
      }
      reveal = { on: true, t: 0, order: order };
      for (var n = 0; n < 60; n++) {
        fxParts.push({
          x: L.ox + Math.random() * cols * L.cell,
          y: L.oy + Math.random() * rows * L.cell,
          vx: rand(-30, 30), vy: rand(-90, -20),
          life: 0.7 + Math.random() * 0.7, t: 0, col: stage.pal[n % stage.pal.length],
          size: rand(1.4, 3.2), grav: 40
        });
      }
      setTimeout(function () {
        if (destroyed || phase !== 'clear') { return; }
        showClearCard();
      }, 1250);
    }

    function drawArtTo(cv, st) {
      var w = st.w, h = st.h;
      var cell = Math.max(4, Math.min(22, Math.floor(170 / Math.max(w, h))));
      cv.width = w * cell + 8;
      cv.height = h * cell + 8;
      var g = cv.getContext('2d');
      g.clearRect(0, 0, cv.width, cv.height);
      for (var r = 0; r < h; r++) {
        for (var c = 0; c < w; c++) {
          var ch = st.art[r].charAt(c);
          if (ch === '.') { continue; }
          var ci = Math.max(0, Math.min(st.pal.length - 1, Number(ch) - 1));
          g.fillStyle = st.pal[ci];
          g.fillRect(4 + c * cell, 4 + r * cell, cell - 1, cell - 1);
        }
      }
    }

    function showClearCard() {
      drawArtTo(clearArt, stage);
      clearTitle.textContent = 'PIXEL COMPLETE';
      clearSub.textContent = stage.name + ' · ' + cols + '\u00D7' + rows + ' NEON DOT ART';
      clearLine.textContent = '+' + fmt(stageBonus + hearts * 150);
      clearRefs.score.textContent = fmt(score);
      clearRefs.bonus.textContent = fmt(stageBonus);
      clearRefs.time.textContent = Math.round(stageTime) + 's';
      clearRefs.hearts.textContent = hearts + '/' + MAX_HEARTS;
      clearNextBtn.textContent = (stageIdx >= STAGES.length - 1)
        ? '\u25B6 마지막 정산' : '\u25B6 다음 픽셀 아트';
      clearVeil.hidden = false;
    }

    function nextStage() {
      clearVeil.hidden = true;
      if (stageIdx >= STAGES.length - 1) { endRun('ALL CLEAR'); return; }
      buildStage(stageIdx + 1);
      phase = 'play';
      addBanner('STAGE ' + (stageIdx + 1), stage.name + ' \u00B7 ' + cols + '\u00D7' + rows, C.cyan, 1.7);
      lastTs = 0;
    }

    function endRun(reason) {
      if (over) { return; }
      over = true;
      phase = 'over';
      stroke = null;
      pauseVeil.hidden = true;
      clearVeil.hidden = true;
      reportScore(true);
      SFX.over();
      shake(0.4, 8);
      flash('255,84,104', 0.18, 0.5);
      var isBest = false;
      if (typeof A.setBest === 'function') {
        try { isBest = !!A.setBest(Math.round(score)); } catch (e) { }
      }
      if (typeof A.addCoins === 'function') {
        var coins = Math.min(40, 8 + Math.round(score / 1600) + stageIdx * 2);
        try { A.addCoins(coins, '네온 네모로직'); } catch (e) { }
      }
      var t = 'PIXEL RUN';
      if (reason === 'ALL CLEAR') { t = 'NEON ART MASTER'; }
      else if (score >= 26000) { t = 'PIXEL ARTIST'; }
      else if (score >= 12000) { t = 'DOT DESIGNER'; }
      overTitle.textContent = t;
      overTitle.className = 'nnm-over-title' + (score >= 12000 ? ' hot' : '');
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.stage.textContent = (stageIdx + 1) + '/' + STAGES.length;
      overRefs.art.textContent = stage.name;
      overNote.textContent = (reason === 'ALL CLEAR' ? '23개 픽셀 아트 전부 완성!' :
        (reason === 'NO HEARTS' ? '하트를 모두 잃었습니다' : '여기서 마치기')) +
        ' · 완성한 줄 ' + runLines + ' · 최고 연속 ' + maxClean + (isBest ? ' · NEW BEST!' : '');
      overVeil.hidden = false;
    }

    function setPaused(v) {
      var nextV = !!v;
      if (paused === nextV) { return; }
      if (nextV && phase !== 'play') { return; }
      paused = nextV;
      pauseVeil.hidden = !nextV;
      stroke = null;
      if (!nextV) { lastTs = 0; }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', nextV ? 'true' : 'false'); }
      } catch (e) { }
    }

    function resetRun() {
      score = 0;
      bestScore = typeof A.best === 'number' ? A.best : 0;
      hearts = MAX_HEARTS;
      hintLeft = 3;
      clean = 0;
      maxClean = 0;
      runLines = 0;
      feverT = 0;
      over = false;
      paused = false;
      phase = 'ready';
      started = false;
      lastReported = -1;
      reportT = 0;
      pendingScore = -1;
      fxParts.length = 0; fxRings.length = 0; fxTexts.length = 0; banners.length = 0;
      shakeT = 0; flashT = 0;
      overVeil.hidden = true;
      pauseVeil.hidden = true;
      clearVeil.hidden = true;
      buildStage(0);
    }

    function startRun() {
      resetRun();
      started = true;
      startVeil.hidden = true;
      phase = 'play';
      SFX.unlock();
      addBanner('STAGE 1', stage.name + ' \u00B7 ' + cols + '\u00D7' + rows + ' 튜토리얼', C.cyan, 1.8);
      lastTs = 0;
    }

    /* ---------------- 4-10. 배경 ---------------- */
    function buildBackdrop() {
      var cvs = document.createElement('canvas');
      cvs.width = VW;
      cvs.height = VH;
      var g = cvs.getContext('2d');
      var bg = g.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#07091a');
      bg.addColorStop(0.4, '#0a0f26');
      bg.addColorStop(1, '#05060f');
      g.fillStyle = bg;
      g.fillRect(0, 0, VW, VH);

      g.save();
      g.globalCompositeOperation = 'lighter';
      var blobs = [
        [70, 140, 220, 'rgba(52,230,255,0.10)'],
        [420, 320, 240, 'rgba(255,79,216,0.075)'],
        [250, 660, 260, 'rgba(109,255,171,0.06)'],
        [40, 780, 190, 'rgba(201,167,255,0.05)']
      ];
      for (var b = 0; b < blobs.length; b++) {
        var bl = blobs[b];
        var rg = g.createRadialGradient(bl[0], bl[1], 4, bl[0], bl[1], bl[2]);
        rg.addColorStop(0, bl[3]);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg;
        g.fillRect(bl[0] - bl[2], bl[1] - bl[2], bl[2] * 2, bl[2] * 2);
      }
      g.restore();

      /* 원근 그리드 */
      g.strokeStyle = 'rgba(52,230,255,0.035)';
      g.lineWidth = 1;
      for (var x = 0; x <= VW; x += 40) {
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, VH); g.stroke();
      }
      for (var y = 0; y <= VH; y += 40) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(VW, y); g.stroke();
      }
      /* 별 */
      for (var i = 0; i < 90; i++) {
        var sx = (i * 151.7) % VW;
        var sy = (i * 83.3) % VH;
        g.fillStyle = 'rgba(200,250,255,' + (0.05 + ((i * 17) % 20) / 130).toFixed(2) + ')';
        g.fillRect(sx, sy, 1.4, 1.4);
      }
      return cvs;
    }

    /* ---------------- 4-11. 그리기 ---------------- */
    function drawHeartShape(x, y, s, col, on) {
      ctx.save();
      if (on) {
        ctx.shadowColor = col;
        ctx.shadowBlur = 10;
        ctx.fillStyle = col;
      } else {
        ctx.fillStyle = 'rgba(90,104,140,0.30)';
      }
      heartPath(ctx, x, y, s);
      ctx.fill();
      ctx.restore();
    }

    function drawHUD() {
      /* 스테이지 pill */
      ctx.save();
      ctx.fillStyle = 'rgba(52,230,255,0.10)';
      rr(ctx, 14, 12, 128, 30, 15);
      ctx.fill();
      ctx.strokeStyle = 'rgba(52,230,255,0.32)';
      ctx.lineWidth = 1;
      rr(ctx, 14.5, 12.5, 127, 29, 14.5);
      ctx.stroke();
      ctx.fillStyle = C.cyanSoft;
      ctx.font = '800 12px ' + FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('STAGE ' + (stageIdx + 1) + '/' + STAGES.length, 26, 28);
      ctx.restore();

      /* 점수 */
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(124,139,176,0.95)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('SCORE', VW / 2, 20);
      ctx.fillStyle = feverT > 0 ? C.gold : C.ink;
      ctx.font = '800 26px ' + FONT;
      ctx.fillText(fmt(score), VW / 2, 42);
      if (feverT > 0) {
        ctx.fillStyle = hexA(C.gold, 0.9);
        ctx.font = '800 9px ' + FONT;
        ctx.fillText('\u00D72 FEVER', VW / 2, 58);
      }
      ctx.restore();

      /* 하트 */
      for (var h = 0; h < MAX_HEARTS; h++) {
        drawHeartShape(VW - 24 - h * 24, 28, 9, C.red, h < hearts);
      }

      /* 패턴 이름 · 타이머 */
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(200,250,255,0.72)';
      ctx.font = '700 11.5px ' + FONT;
      ctx.fillText(stage.name, 16, 55);
      ctx.fillStyle = 'rgba(124,139,176,0.9)';
      ctx.font = '600 10px ' + FONT;
      ctx.fillText(cols + '\u00D7' + rows + ' \u00B7 완성 ' + linesDone + '/' + (rows + cols), 16, 72);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(124,139,176,0.9)';
      ctx.font = '700 11px ' + FONT;
      var mm = Math.floor(stageTime / 60), ss = Math.floor(stageTime % 60);
      ctx.fillText((mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss, VW - 16, 55);
      ctx.fillStyle = hintLeft > 0 ? C.gold : C.dim;
      ctx.fillText('\uD83D\uDCA1 ' + hintLeft, VW - 16, 72);
      ctx.restore();

      /* 진행 바 */
      var pw = VW - 32;
      var ratio = totalFill ? filledNow / totalFill : 0;
      ctx.save();
      ctx.fillStyle = 'rgba(52,230,255,0.10)';
      rr(ctx, 16, 82, pw, 6, 3);
      ctx.fill();
      if (ratio > 0) {
        var grad = ctx.createLinearGradient(16, 0, 16 + pw, 0);
        grad.addColorStop(0, C.cyan);
        grad.addColorStop(0.6, C.green);
        grad.addColorStop(1, C.gold);
        ctx.fillStyle = grad;
        rr(ctx, 16, 82, Math.max(6, pw * ratio), 6, 3);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawHints() {
      var cell = L.cell;
      var r, c, k;
      /* 완성된 줄 바탕을 먼저 깔고 숫자를 그 위에 올린다 */
      ctx.save();
      for (r = 0; r < rows; r++) {
        if (rowSt[r] !== 1) { continue; }
        ctx.fillStyle = hexA(C.green, 0.20);
        rr(ctx, L.ox - L.laneL + 2, L.oy + r * cell + 1, L.laneL - 4, cell - 2, 5);
        ctx.fill();
      }
      for (c = 0; c < cols; c++) {
        if (colSt[c] !== 1) { continue; }
        ctx.fillStyle = hexA(C.green, 0.20);
        rr(ctx, L.ox + c * cell + 1, L.oy - L.laneT + 2, cell - 2, L.laneT - 4, 5);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      var rowSpace = Math.min(11, cell * 0.28 + 4);
      var fs = Math.max(8, Math.min(14, cell * 0.36));
      for (r = 0; r < rows; r++) {
        var hint = rowHint[r];
        var st = rowSt[r];
        ctx.fillStyle = st === 1 ? 'rgba(150,255,205,0.72)' : (st === 2 ? 'rgba(255,84,104,0.95)' : 'rgba(214,248,255,0.95)');
        ctx.font = '800 ' + fs + 'px ' + FONT;
        var cy = L.oy + r * cell + cell / 2;
        var n = hint.length;
        for (k = 0; k < n; k++) {
          var x = L.ox - 4 - (n - 1 - k) * rowSpace;
          ctx.fillText(String(hint[k]), x, cy);
        }
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      var colSpace = Math.min(11, cell * 0.28 + 4);
      for (c = 0; c < cols; c++) {
        var ch = colHint[c];
        var stc = colSt[c];
        ctx.fillStyle = stc === 1 ? 'rgba(150,255,205,0.72)' : (stc === 2 ? 'rgba(255,84,104,0.95)' : 'rgba(214,248,255,0.95)');
        ctx.font = '800 ' + fs + 'px ' + FONT;
        var cx = L.ox + c * cell + cell / 2;
        var cn = ch.length;
        for (k = 0; k < cn; k++) {
          var y = L.oy - 4 - (cn - 1 - k) * colSpace;
          ctx.fillText(String(ch[k]), cx, y);
        }
      }
      ctx.restore();
    }

    function drawGrid() {
      var cell = L.cell;
      var gw = cell * cols, gh = cell * rows;

      /* 판 배경 */
      ctx.save();
      ctx.fillStyle = 'rgba(8,14,32,0.72)';
      rr(ctx, L.ox - 3, L.oy - 3, gw + 6, gh + 6, 10);
      ctx.fill();
      ctx.strokeStyle = feverT > 0 ? hexA(C.gold, 0.55) : 'rgba(52,230,255,0.22)';
      ctx.lineWidth = 1.4;
      rr(ctx, L.ox - 3, L.oy - 3, gw + 6, gh + 6, 10);
      ctx.stroke();
      ctx.restore();

      /* 피버 오라 */
      if (feverT > 0) {
        var pulse = 0.5 + 0.5 * Math.sin(tGlobal * 6);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var cx = L.ox + gw / 2, cy = L.oy + gh / 2;
        var rad = Math.max(gw, gh) * (0.62 + pulse * 0.06);
        var rg = ctx.createRadialGradient(cx, cy, rad * 0.45, cx, cy, rad);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(0.72, hexA(C.gold, 0.05 + pulse * 0.05));
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        ctx.restore();
      }

      var revealOpen = reveal.on ? Math.min(1, reveal.t / 1.35) : 0;

      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var x = L.ox + c * cell;
          var y = L.oy + r * cell;
          var st = state[r * cols + c];
          var i = r * cols + c;

          /* 빈 칸 */
          ctx.fillStyle = 'rgba(14,22,44,0.92)';
          rr(ctx, x + 1, y + 1, cell - 2, cell - 2, Math.max(2, cell * 0.16));
          ctx.fill();

          if (st === 1) {
            var col = cellColor(r, c);
            var gg = ctx.createLinearGradient(x, y, x, y + cell);
            gg.addColorStop(0, hexA(col, 0.98));
            gg.addColorStop(1, hexA(col, 0.58));
            ctx.fillStyle = gg;
            rr(ctx, x + 1, y + 1, cell - 2, cell - 2, Math.max(2, cell * 0.16));
            ctx.fill();
            /* 하이라이트 */
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            rr(ctx, x + 3, y + 3, cell - 6, Math.max(2, (cell - 6) * 0.26), 2);
            ctx.fill();

            if (reveal.on) {
              var it = null;
              for (var oi = 0; oi < reveal.order.length; oi++) {
                if (reveal.order[oi].r === r && reveal.order[oi].c === c) { it = reveal.order[oi]; break; }
              }
              var dt = it ? clamp((reveal.t - it.dl) / 0.5, 0, 1) : 0;
              if (dt > 0) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = (1 - dt) * 0.85;
                ctx.fillStyle = '#ffffff';
                rr(ctx, x - dt * 6, y - dt * 6, cell + dt * 12, cell + dt * 12, 6);
                ctx.fill();
                ctx.restore();
              }
            }
          } else if (st === 2) {
            ctx.save();
            ctx.strokeStyle = reveal.on ? 'rgba(124,139,176,0.22)' : 'rgba(124,139,176,0.85)';
            ctx.lineWidth = Math.max(1.2, cell * 0.07);
            var pad = cell * 0.28;
            ctx.beginPath();
            ctx.moveTo(x + pad, y + pad);
            ctx.lineTo(x + cell - pad, y + cell - pad);
            ctx.moveTo(x + cell - pad, y + pad);
            ctx.lineTo(x + pad, y + cell - pad);
            ctx.stroke();
            ctx.restore();
          }

          if (cursorOn && cur.r === r && cur.c === c) {
            ctx.save();
            ctx.strokeStyle = C.gold;
            ctx.lineWidth = 2;
            rr(ctx, x + 1.5, y + 1.5, cell - 3, cell - 3, Math.max(2, cell * 0.16));
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      /* 5칸 구분선 */
      ctx.save();
      ctx.strokeStyle = 'rgba(52,230,255,0.30)';
      ctx.lineWidth = 1.6;
      for (var c2 = 0; c2 <= cols; c2++) {
        if (c2 % 5 !== 0 && c2 !== cols) { continue; }
        ctx.beginPath();
        ctx.moveTo(L.ox + c2 * cell, L.oy);
        ctx.lineTo(L.ox + c2 * cell, L.oy + gh);
        ctx.stroke();
      }
      for (var r2 = 0; r2 <= rows; r2++) {
        if (r2 % 5 !== 0 && r2 !== rows) { continue; }
        ctx.beginPath();
        ctx.moveTo(L.ox, L.oy + r2 * cell);
        ctx.lineTo(L.ox + gw, L.oy + r2 * cell);
        ctx.stroke();
      }
      ctx.restore();

      if (revealOpen > 0 && phase === 'clear') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = (1 - revealOpen) * 0.5;
        ctx.fillStyle = '#ffffff';
        rr(ctx, L.ox - 6, L.oy - 6, gw + 12, gh + 12, 12);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawControl(r, kind) {
      var on = false;
      var label = '', sub = '', col = C.cyan;
      if (kind === 'fill') { on = mode === 0; label = '\u25A0 채우기'; sub = '탭 · 드래그'; col = C.cyan; }
      else if (kind === 'mark') { on = mode === 1; label = '\u2715 체크'; sub = '빈 칸 표시'; col = C.pink; }
      else if (kind === 'hint') { label = '\uD83D\uDCA1 힌트 \u00D7' + hintLeft; sub = '정답 1칸'; col = C.gold; on = hintLeft > 0; }
      else if (kind === 'autoX') { label = '\uD83D\uDD17 자동 X'; sub = autoX ? '켜짐 · 완성 줄 빈 칸' : '꺼짐'; col = C.green; on = autoX; }

      ctx.save();
      if (kind === 'fill' || kind === 'mark') {
        ctx.fillStyle = on ? hexA(col, 0.20) : 'rgba(12,18,38,0.85)';
        rr(ctx, r.x, r.y, r.w, r.h, 14);
        ctx.fill();
        ctx.strokeStyle = on ? hexA(col, 0.85) : 'rgba(90,104,140,0.35)';
        ctx.lineWidth = on ? 2 : 1.2;
        rr(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 14);
        ctx.stroke();
        ctx.fillStyle = on ? col : 'rgba(200,220,255,0.6)';
        ctx.font = '800 17px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 - 7);
        ctx.fillStyle = on ? hexA(col, 0.75) : 'rgba(124,139,176,0.7)';
        ctx.font = '600 9.5px ' + FONT;
        ctx.fillText(sub, r.x + r.w / 2, r.y + r.h / 2 + 12);
        if (on) {
          ctx.fillStyle = hexA(col, 0.9);
          ctx.beginPath();
          ctx.arc(r.x + r.w - 16, r.y + 16, 4, 0, TAU);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = on ? hexA(col, 0.13) : 'rgba(12,18,38,0.85)';
        rr(ctx, r.x, r.y, r.w, r.h, 13);
        ctx.fill();
        ctx.strokeStyle = on ? hexA(col, 0.6) : 'rgba(90,104,140,0.32)';
        ctx.lineWidth = 1.4;
        rr(ctx, r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 13);
        ctx.stroke();
        ctx.fillStyle = on ? col : 'rgba(160,180,215,0.62)';
        ctx.font = '800 13.5px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 - (kind === 'autoX' ? 7 : 0));
        if (kind === 'autoX') {
          ctx.fillStyle = on ? hexA(col, 0.7) : 'rgba(124,139,176,0.65)';
          ctx.font = '600 9px ' + FONT;
          ctx.fillText(sub, r.x + r.w / 2, r.y + r.h / 2 + 9);
        }
      }
      ctx.restore();
    }

    function drawFooter() {
      var y = FOOT_TOP;
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = feverT > 0 ? C.gold : 'rgba(124,139,176,0.9)';
      ctx.font = '800 11px ' + FONT;
      ctx.fillText(feverT > 0 ? '\uD83D\uDD25 PIXEL FEVER' : '연속 무실수 ' + clean + '/' + FEVER_TRIGGER, 16, y + 8);
      ctx.textAlign = 'right';
      ctx.fillStyle = feverT > 0 ? C.gold : 'rgba(90,104,140,0.9)';
      ctx.font = '700 11px ' + FONT;
      ctx.fillText(feverT > 0 ? feverT.toFixed(1) + 's' : '\u00D72 READY', VW - 16, y + 8);

      /* 피버 게이지 */
      var w = VW - 32;
      var ratio = feverT > 0 ? feverT / FEVER_TIME : clean / FEVER_TRIGGER;
      ctx.fillStyle = 'rgba(255,212,92,0.12)';
      rr(ctx, 16, y + 20, w, 9, 4.5);
      ctx.fill();
      if (ratio > 0) {
        var g = ctx.createLinearGradient(16, 0, 16 + w, 0);
        g.addColorStop(0, C.cyan);
        g.addColorStop(0.6, C.gold);
        g.addColorStop(1, C.pink);
        ctx.fillStyle = g;
        rr(ctx, 16, y + 20, Math.max(5, w * clamp(ratio, 0, 1)), 9, 4.5);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(124,139,176,0.75)';
      ctx.font = '600 9.5px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('드래그로 연속 칠하기 · Space 채우기 · X 체크 · H 힌트 · M 모드', VW / 2, y + 46);
      ctx.restore();
    }

    function drawFX() {
      var i, it;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < fxParts.length; i++) {
        it = fxParts[i];
        var k = 1 - it.t / it.life;
        ctx.globalAlpha = clamp(k, 0, 1) * 0.9;
        ctx.fillStyle = it.col;
        var s = it.size * (0.6 + k * 0.7);
        ctx.fillRect(it.x - s / 2, it.y - s / 2, s, s);
      }
      ctx.restore();

      ctx.save();
      for (i = 0; i < fxRings.length; i++) {
        it = fxRings[i];
        var kk = it.t / it.dur;
        ctx.globalAlpha = clamp(1 - kk, 0, 1) * 0.8;
        ctx.strokeStyle = it.col;
        if (it.kind === 'line') {
          ctx.lineWidth = 3 * (1 - kk) + 0.6;
          ctx.beginPath();
          ctx.moveTo(it.x0, it.y0);
          ctx.lineTo(it.x1, it.y1);
          ctx.stroke();
        } else {
          ctx.lineWidth = 2.4 * (1 - kk) + 0.5;
          ctx.beginPath();
          ctx.arc(it.x, it.y, lerp(it.r0, it.r1, easeOutCubic(kk)), 0, TAU);
          ctx.stroke();
        }
      }
      ctx.restore();

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (i = 0; i < fxTexts.length; i++) {
        it = fxTexts[i];
        var k3 = it.t / it.dur;
        if (!it.txt) { continue; }
        ctx.globalAlpha = clamp(1 - k3, 0, 1);
        ctx.fillStyle = it.col;
        ctx.font = '800 ' + it.size + 'px ' + FONT;
        ctx.fillText(it.txt, it.x, it.y);
      }
      ctx.restore();

      /* 배너 */
      if (banners.length) {
        var b = banners[banners.length - 1];
        var t = b.t / b.dur;
        var a = t < 0.15 ? t / 0.15 : (t > 0.75 ? (1 - t) / 0.25 : 1);
        var pop = easeOutBack(clamp(t * 6, 0, 1));
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.translate(VW / 2, 118);
        ctx.scale(0.86 + pop * 0.14, 0.86 + pop * 0.14);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(5,8,20,0.78)';
        rr(ctx, -160, -30, 320, 58, 16);
        ctx.fill();
        ctx.strokeStyle = hexA(b.col, 0.55);
        ctx.lineWidth = 1.4;
        rr(ctx, -160, -30, 320, 58, 16);
        ctx.stroke();
        ctx.fillStyle = b.col;
        ctx.font = '800 19px ' + FONT;
        ctx.fillText(b.txt, 0, -6);
        if (b.sub) {
          ctx.fillStyle = 'rgba(220,240,255,0.78)';
          ctx.font = '600 11px ' + FONT;
          ctx.fillText(b.sub, 0, 14);
        }
        ctx.restore();
      }

      if (flashT > 0) {
        ctx.save();
        ctx.globalAlpha = (flashT / flashDur) * flashA;
        ctx.fillStyle = 'rgba(' + flashCol + ',1)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
    }

    function draw() {
      var sx = 0, sy = 0;
      if (shakeT > 0) {
        var k = shakeT / shakeDur;
        sx = (Math.random() * 2 - 1) * shakeMag * k;
        sy = (Math.random() * 2 - 1) * shakeMag * k;
      }
      ctx.save();
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.translate(sx, sy);

      if (backdrop) { ctx.drawImage(backdrop, 0, 0, VW, VH); }
      else { ctx.fillStyle = C.bg0; ctx.fillRect(0, 0, VW, VH); }

      drawHUD();
      drawHints();
      drawGrid();
      drawFX();
      drawControl(CTL.fill, 'fill');
      drawControl(CTL.mark, 'mark');
      drawControl(CTL.hint, 'hint');
      drawControl(CTL.autoX, 'autoX');
      drawFooter();

      ctx.restore();
    }

    /* ---------------- 4-12. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      if (reportT > 0) { reportT -= dt; } else { flushScore(); }
      if (shakeT > 0) { shakeT -= dt; }
      if (flashT > 0) { flashT -= dt; }
      if (feverFlash > 0) { feverFlash -= dt * 2; }

      if (phase === 'play') {
        stageTime += dt;
        if (hintLeft > 0) { /* noop */ }
        if (feverT > 0) {
          feverT -= dt;
          if (feverT <= 0) {
            feverT = 0;
            addBanner('FEVER END', '연속 무실수를 다시 쌓으세요', C.steel, 1.2);
          }
        }
      }
      if (reveal.on) { reveal.t += dt; }

      for (var i = fxParts.length - 1; i >= 0; i--) {
        var p = fxParts[i];
        p.t += dt;
        if (p.t >= p.life) { fxParts.splice(i, 1); continue; }
        p.vy += (p.grav || 260) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (var r = fxRings.length - 1; r >= 0; r--) {
        fxRings[r].t += dt;
        if (fxRings[r].t >= fxRings[r].dur) { fxRings.splice(r, 1); }
      }
      for (var t = fxTexts.length - 1; t >= 0; t--) {
        var tx = fxTexts[t];
        tx.t += dt;
        tx.y += tx.vy * dt;
        tx.vy *= 0.93;
        if (tx.t >= tx.dur) { fxTexts.splice(t, 1); }
      }
      for (var b = banners.length - 1; b >= 0; b--) {
        banners[b].t += dt;
        if (banners[b].t >= banners[b].dur) { banners.splice(b, 1); }
      }
    }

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

      update(rdt);
      draw();
    }

    /* ---------------- 4-13. 입력 ---------------- */
    function onPointerDown(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      e.preventDefault();
      cursorOn = false;

      if (phase !== 'play' || over) { return; }

      if (inRect(p, CTL.fill)) { mode = 0; SFX.ui(); return; }
      if (inRect(p, CTL.mark)) { mode = 1; SFX.ui(); return; }
      if (inRect(p, CTL.hint)) { useHint(); return; }
      if (inRect(p, CTL.autoX)) {
        autoX = !autoX;
        SFX.ui();
        addBanner(autoX ? '자동 X 켜짐' : '자동 X 꺼짐', autoX ? '완성된 줄의 빈 칸을 자동 표시' : '빈 칸 표시를 직접 합니다', autoX ? C.green : C.steel, 1.1);
        if (autoX) {
          for (var r = 0; r < rows; r++) { if (rowSt[r] === 1) { autoMarkLine('row', r); } }
          for (var c = 0; c < cols; c++) { if (colSt[c] === 1) { autoMarkLine('col', c); } }
          updateStatuses(false);
          checkStageClear();
        }
        return;
      }

      var cc = cellAt(p);
      if (cc) {
        SFX.unlock();
        pointerDown = { x: p.x, y: p.y, r: cc.r, c: cc.c, moved: false };
        startStroke(cc.r, cc.c);
      }
    }

    function onPointerMove(e) {
      if (destroyed || paused || !pointerDown) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      if (Math.abs(p.x - pointerDown.x) > 6 || Math.abs(p.y - pointerDown.y) > 6) { pointerDown.moved = true; }
      var cc = cellAt(p);
      if (cc) { dragStroke(cc.r, cc.c); }
      e.preventDefault();
    }

    function onPointerUp(e) {
      if (destroyed) { return; }
      pointerDown = null;
      stroke = null;
      try { e.preventDefault(); } catch (err) { }
    }

    function onKeyDown(e) {
      if (destroyed || paused || phase !== 'play' || over) { return; }
      var k = e.key;
      var handled = true;
      if (k === 'ArrowLeft') { cur.c = clamp(cur.c - 1, 0, cols - 1); cursorOn = true; }
      else if (k === 'ArrowRight') { cur.c = clamp(cur.c + 1, 0, cols - 1); cursorOn = true; }
      else if (k === 'ArrowUp') { cur.r = clamp(cur.r - 1, 0, rows - 1); cursorOn = true; }
      else if (k === 'ArrowDown') { cur.r = clamp(cur.r + 1, 0, rows - 1); cursorOn = true; }
      else if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
        var st = state[cur.r * cols + cur.c];
        var act = (mode === 0) ? (st === 1 ? 'erase' : 'fill') : (st === 2 ? 'unmark' : 'mark');
        applyStroke(cur.r, cur.c, act, false);
        cursorOn = true;
      }
      else if (k === 'x' || k === 'X') {
        var st2 = state[cur.r * cols + cur.c];
        applyStroke(cur.r, cur.c, st2 === 2 ? 'unmark' : 'mark', false);
        cursorOn = true;
      }
      else if (k === 'm' || k === 'M') { mode = mode === 0 ? 1 : 0; SFX.ui(); }
      else if (k === 'h' || k === 'H') { useHint(); }
      else if (k === 'a' || k === 'A') {
        autoX = !autoX; SFX.ui();
      }
      else { handled = false; }
      if (handled) { e.preventDefault(); }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase === 'play') { setPaused(true); }
    }

    /* ---------------- 4-14. 생명주기 ---------------- */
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
      state = []; sol = []; colorIdx = [];
      fxParts.length = 0; fxRings.length = 0; fxTexts.length = 0; banners.length = 0;
    }

    /* ---------------- 4-15. 이벤트 · 부팅 ---------------- */
    startBtn.addEventListener('click', function () { SFX.unlock(); SFX.ui(); startRun(); });
    resumeBtn.addEventListener('click', function () { SFX.ui(); setPaused(false); });
    pauseRestartBtn.addEventListener('click', function () { SFX.ui(); startRun(); });
    pauseQuitBtn.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    overRetry.addEventListener('click', function () { SFX.ui(); startRun(); });
    overQuit.addEventListener('click', function () { SFX.ui(); if (typeof A.back === 'function') { A.back(); } });
    clearNextBtn.addEventListener('click', function () { SFX.ui(); nextStage(); });
    clearEndBtn.addEventListener('click', function () {
      SFX.ui();
      clearVeil.hidden = true;
      endRun(stageIdx >= STAGES.length - 1 ? 'ALL CLEAR' : 'END');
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
    resetRun();
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 4-16. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        return {
          phase: phase, stage: stageIdx + 1, stageName: stage.name,
          rows: rows, cols: cols, score: score, best: Math.max(bestScore, score),
          hearts: hearts, hints: hintLeft, clean: clean, maxClean: maxClean,
          fever: Math.round(feverT * 10) / 10,
          filled: filledNow, total: totalFill, lines: linesDone,
          time: Math.round(stageTime * 10) / 10, mode: mode, autoX: autoX,
          paused: paused, over: over, fps: Math.round(fpsAvg)
        };
      },
      __qaGrid: function () {
        return { x: L.ox, y: L.oy, cell: L.cell, cols: cols, rows: rows, laneL: L.laneL, laneT: L.laneT };
      },
      __qaCell: function (r, c) {
        return { x: L.ox + c * L.cell + L.cell / 2, y: L.oy + r * L.cell + L.cell / 2 };
      },
      __qaSolution: function () {
        var out = [];
        for (var r = 0; r < rows; r++) {
          var line = '';
          for (var c = 0; c < cols; c++) { line += sol[r * cols + c] ? '#' : '.'; }
          out.push(line);
        }
        return out;
      },
      __qaControls: function () { return CTL; },
      __qaSetMode: function (m) { mode = m ? 1 : 0; return mode; },
      __qaSetAutoX: function (v) { autoX = !!v; return autoX; },
      __qaTap: function (r, c) {
        startStroke(r, c);
        stroke = null;
        return { state: state[r * cols + c], score: score, hearts: hearts };
      },
      __qaFill: function (n) {
        var done = 0;
        for (var i = 0; i < sol.length && done < (n || 99); i++) {
          if (sol[i] === 1 && state[i] !== 1) {
            var r = Math.floor(i / cols), c = i % cols;
            applyStroke(r, c, 'fill', true);
            done++;
          }
        }
        return { done: done, score: score, filled: filledNow };
      },
      __qaSolve: function () {
        for (var i = 0; i < sol.length; i++) {
          if (sol[i] === 1) { state[i] = 1; }
          else if (state[i] === 1) { state[i] = 0; }
        }
        filledNow = totalFill;
        updateStatuses(true);
        checkStageClear();
        return { phase: phase, score: score };
      },
      __qaLines: function () {
        return { rows: rowSt.slice(), cols: colSt.slice(), done: linesDone };
      },
      __qaMistake: function () {
        for (var i = 0; i < sol.length; i++) {
          if (sol[i] === 0) {
            var r = Math.floor(i / cols), c = i % cols;
            applyStroke(r, c, 'fill', false);
            return { hearts: hearts, score: score };
          }
        }
        return { hearts: hearts, score: score };
      },
      __qaFever: function () { startFever(); return feverT; },
      __qaHint: function () { useHint(); return hintLeft; },
      __qaOver: function (why) { endRun(why || 'END'); return over; },
      __qaClear: function () { finishStage(); return phase; },
      __qaNext: function () { nextStage(); return stageIdx + 1; }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 5. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-nonogram',
    title: '네온 네모로직: 픽셀 아트',
    name: '네온 네모로직: 픽셀 아트',
    icon: '\uD83E\uDDE9',
    genre: 'puzzle',
    desc: '숫자 힌트만 보고 칸을 채워 숨은 네온 픽셀 아트를 완성하는 노노그램(네모로직). 드래그로 연속 칠하기/지우기, [\u25A0 채우기 | \u2715 체크] 모드 토글, \uD83D\uDCA1 힌트 \u00D73, \uD83D\uDD17 완성된 줄의 빈 칸 자동 X. 완성된 줄의 힌트는 자동으로 흐려지고, 오답 칸을 칠하면 하트 -1. 8칸 연속 무실수면 \uD83D\uDD25 PIXEL FEVER 10초(점수 2배 \u00B7 네온 오라). 5\u00D75 튜토리얼부터 10\u00D710까지 23개 픽셀 아트 스테이지(전부 유일해 검증) \u2014 클리어하면 컬러 도트 아트가 빛납니다.',
    accents: ['#34e6ff', '#6dffab'],
    keywords: '네모로직 노노그램 픽셀아트 도트 그림퍼즐 퍼즐 두뇌 논리 숫자 힌트 네온 nonogram picross pixel art logic puzzle',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: true
  });
})();
