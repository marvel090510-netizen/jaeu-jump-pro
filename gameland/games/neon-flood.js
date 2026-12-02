/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON FLOOD FILL — COLOR CONQUEST  (id: neon-flood)
 * ----------------------------------------------------------------------------
 *  v5.8 신작 2호 (96번째). 순수 자바스크립트 모듈 — window.GameLand.register().
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스 · 60fps
 *
 *  규칙
 *    · 좌상단 (0,0)에서 시작해 6가지 네온 컬러 팔레트 버튼을 탭하며
 *      전체 보드를 단 하나의 색으로 물들이는 전략 컬러 퍼즐(Flood-It).
 *    · 색을 바꿀 때마다 연결된 영역이 대각선 물결 파동 애니메이션으로 번지며
 *      흡수한 칸 수만큼 점수를 얻는다.
 *    · 한 번의 선택으로 12칸 이상 대량 흡수 → 🔥 PRISM SURGE FEVER
 *      (점수 2배 · 보너스 턴 +1)
 *    · 20개 스테이지 : 6x6 튜토리얼 → 8x8 → 10x10 → 12x12 → 14x14
 *      (상위 스테이지는 고정 블랙 미러 장애물 셀 포함)
 *      제한 턴 내 클리어 → 남은 턴 보너스 + 다음 스테이지 / 턴 소진 → 게임 오버
 *    · 현재 영역과 같은 색 버튼은 'NOW'로 비활성 표시(실수 탭 방지)
 *    · 각 색에 심볼(● ▲ ■ ◆ ★ ✚) — 심볼 ON/OFF 토글로 시인성 극대화
 *    · 제한 턴은 보드마다 그리디 솔버로 최소 해를 구해 검증 후 산정(항상 풀 수 있음)
 *
 *  연출
 *    · 대각선 물결 파동 · 프리즘 버스트 파티클 · 보드 골드 오라 · 화면 흔들림
 *    · WebAudio 흡수 차임(칸 수에 비례한 상승 음계) · 대량 흡수 콤보음 ·
 *      스테이지 클리어 팡파르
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

  var HUD_H = 112;
  var BOARD_Y = 124;
  var BOARD_MAX = 444;
  var STRIP_Y = 592;
  var PAL_Y = 676;
  var PAL_H = 66;
  var PAL_GAP = 8;

  var COLORS = ['#ff4d6d', '#ffb02e', '#ffe94d', '#3ef08a', '#3aa8ff', '#c16bff'];
  var COLOR_DARK = ['#8c1a31', '#8a5a08', '#8a7a08', '#0f7a42', '#0f4c8a', '#63218a'];
  var SYMBOLS = ['\u25CF', '\u25B2', '\u25A0', '\u25C6', '\u2605', '\u271A'];
  var SYMBOL_NAME = ['동그라미', '세모', '네모', '다이아', '별', '더하기'];

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    bg0: '#05060e', bg1: '#0a0d1e', bg2: '#12082a',
    cyan: '#5ee7ff', pink: '#ff5cae', gold: '#ffd166', green: '#5affb0',
    violet: '#c9a7ff', red: '#ff5468', ink: '#eef7ff', dim: '#5d6d92'
  };

  var STAGE_SIZES = [6, 6, 6, 8, 8, 8, 10, 10, 10, 10, 12, 12, 12, 12, 12, 14, 14, 14, 14, 14];
  var STAGE_TOTAL = 20;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function fmt(n) { return Math.round(n || 0).toLocaleString('en-US'); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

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
    var h = String(hex || '#5ee7ff').replace('#', '');
    if (h.length === 3) { h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2]; }
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  /* 영역 탐색 — colArr 의 (0,0) 과 4방향으로 연결된 같은 색 컴포넌트 */
  function regionOf(colArr, N, obs, base) {
    var n = N * N;
    var from = (base == null ? 0 : base);
    var out = { list: [], size: 0, col: -1, mask: null };
    if (from < 0 || from >= n || (obs && obs[from])) { return out; }
    var seen = new Uint8Array(n);
    var c = colArr[from];
    var stack = [from];
    seen[from] = 1;
    out.col = c;
    out.mask = seen;
    while (stack.length) {
      var i = stack.pop();
      out.list.push(i);
      out.size++;
      var x = i % N;
      var y = (i / N) | 0;
      if (x > 0) {
        var a = i - 1;
        if (!seen[a] && (!obs || !obs[a]) && colArr[a] === c) { seen[a] = 1; stack.push(a); }
      }
      if (x < N - 1) {
        var b = i + 1;
        if (!seen[b] && (!obs || !obs[b]) && colArr[b] === c) { seen[b] = 1; stack.push(b); }
      }
      if (y > 0) {
        var d = i - N;
        if (!seen[d] && (!obs || !obs[d]) && colArr[d] === c) { seen[d] = 1; stack.push(d); }
      }
      if (y < N - 1) {
        var e = i + N;
        if (!seen[e] && (!obs || !obs[e]) && colArr[e] === c) { seen[e] = 1; stack.push(e); }
      }
    }
    return out;
  }

  /* 그리디 솔버 — 한 수씩 가장 많이 흡수되는 색을 골라 최소 해를 근사 */
  function greedySolve(N, base, obs) {
    var n = N * N;
    var obstacle = 0;
    for (var i = 0; i < n; i++) { if (obs && obs[i]) { obstacle++; } }
    var target = n - obstacle;
    var col = base.slice();
    var reg = regionOf(col, N, obs, 0);
    var moves = 0;
    while (reg.size < target && moves < 90) {
      var bestC = -1, bestGain = -1;
      for (var c = 0; c < 6; c++) {
        if (c === reg.col) { continue; }
        var trial = col.slice();
        for (var k = 0; k < reg.list.length; k++) { trial[reg.list[k]] = c; }
        var got = regionOf(trial, N, obs, 0).size;
        if (got > bestGain) { bestGain = got; bestC = c; }
        else if (got === bestGain && Math.random() < 0.5) { bestC = c; }
      }
      if (bestC < 0 || bestGain <= reg.size) { return -1; }
      for (var m = 0; m < reg.list.length; m++) { col[reg.list[m]] = bestC; }
      reg = regionOf(col, N, obs, 0);
      moves++;
    }
    if (reg.size < target) { return -1; }
    return moves;
  }

  /* ==========================================================================
   * 1. WebAudio 신스 — 흡수 차임 · 대량 콤보 · 클리어 팡파르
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
      osc.type = o.type || 'triangle';
      osc.frequency.setValueAtTime(Math.max(24, o.freq || 440), t0);
      if (o.to) { osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + dur); }
      var g = c.createGain();
      var peak = o.gain == null ? 0.11 : o.gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }
    function noise(dur, gain, freq, delay) {
      if (!allowed()) { return; }
      var c = ac(); if (!c) { return; }
      if (!noiseBuf) {
        var len = Math.floor(c.sampleRate * 0.4);
        noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; }
      }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf;
      var f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(freq || 1400, t0);
      f.Q.value = 1.2;
      var g = c.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, gain || 0.1), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    var SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51];

    return {
      unlock: function () { ac(); },
      dispose: function () {
        try { if (ctx && ctx.state !== 'closed') { ctx.close(); } } catch (e) { }
        ctx = null; master = null; noiseBuf = null;
      },
      absorb: function (cells) {
        var n = clamp(Math.round(cells / 2), 1, 9);
        for (var i = 0; i < n; i++) {
          tone({ freq: SCALE[i] * 0.5, dur: 0.09, type: 'triangle', gain: 0.075, delay: i * 0.035 });
        }
      },
      surge: function () {
        [392, 523, 659, 784, 1046, 1318].forEach(function (f, i) {
          tone({ freq: f, dur: 0.13, type: 'sawtooth', gain: 0.075, delay: i * 0.05 });
        });
        noise(0.25, 0.09, 2400);
      },
      fever: function () {
        [659, 784, 988, 1319].forEach(function (f, i) {
          tone({ freq: f, dur: 0.12, type: 'square', gain: 0.06, delay: i * 0.05 });
        });
      },
      invalid: function () { tone({ freq: 190, to: 130, dur: 0.15, type: 'sawtooth', gain: 0.08 }); },
      stageClear: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.19, type: 'triangle', gain: 0.1, delay: i * 0.08 });
        });
        tone({ freq: 2093, dur: 0.4, type: 'triangle', gain: 0.07, delay: 0.52 });
      },
      over: function () {
        [440, 370, 311, 262, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.24, type: 'sawtooth', gain: 0.1, delay: i * 0.12 });
        });
      },
      ui: function () { tone({ freq: 820, dur: 0.05, type: 'square', gain: 0.06 }); }
    };
  }

  /* ==========================================================================
   * 2. 허브 카드 프리뷰 — 대각선 물결로 번지는 네온 그리드
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = (time || 0) / 1000;
    var bg = c2.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#05060e');
    bg.addColorStop(0.55, '#0a0d1e');
    bg.addColorStop(1, '#150a2c');
    c2.fillStyle = bg;
    c2.fillRect(0, 0, w, h);

    for (var i = 0; i < 20; i++) {
      var sx = ((i * 79 + 23) % 100) / 100 * w;
      var sy = ((i * 41 + 13) % 56) / 56 * h;
      var tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.3 + i * 0.6));
      c2.fillStyle = 'rgba(210,250,255,' + (0.2 * tw).toFixed(3) + ')';
      c2.fillRect(sx, sy, 1.4, 1.4);
    }

    var N = 7;
    var size = Math.min(w * 0.78, h * 0.7);
    var bx = (w - size) / 2;
    var by = (h - size) / 2 - h * 0.02;
    var cell = size / N;
    /* (0,0) 영역이 시간에 따라 자라는 모양 */
    var phase = (t * 0.24) % 1;
    var reach = Math.floor(phase * (N * 2 + 3));
    var map = [
      [0, 1, 2, 0, 4, 5, 3],
      [1, 0, 3, 4, 0, 2, 1],
      [2, 3, 0, 5, 1, 0, 4],
      [0, 4, 5, 0, 2, 3, 1],
      [3, 0, 1, 2, 0, 4, 5],
      [1, 2, 0, 3, 5, 0, 2],
      [4, 5, 3, 0, 1, 2, 0]
    ];
    /* BFS 순서로 물드는 칸 계산 */
    var order = [];
    var seen = {};
    var stack = [[0, 0]];
    while (stack.length) {
      var cur = stack.shift();
      var key = cur[1] * N + cur[0];
      if (seen[key]) { continue; }
      seen[key] = 1;
      order.push({ x: cur[0], y: cur[1] });
      if (cur[0] > 0) { stack.push([cur[0] - 1, cur[1]]); }
      if (cur[0] < N - 1) { stack.push([cur[0] + 1, cur[1]]); }
      if (cur[1] > 0) { stack.push([cur[0], cur[1] - 1]); }
      if (cur[1] < N - 1) { stack.push([cur[0], cur[1] + 1]); }
    }

    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var idx = order.findIndex(function (o) { return o.x === x && o.y === y; });
        var filled = idx >= 0 && idx < reach;
        var cIdx = map[y][x];
        var px = bx + x * cell, py = by + y * cell;
        var pad = Math.max(1, cell * 0.06);
        c2.fillStyle = hexA(COLORS[cIdx], filled ? 0.92 : 0.24);
        rr(c2, px + pad, py + pad, cell - pad * 2, cell - pad * 2, cell * 0.2);
        c2.fill();
        if (filled) {
          c2.strokeStyle = 'rgba(255,255,255,0.72)';
          c2.lineWidth = 1.2;
          rr(c2, px + pad, py + pad, cell - pad * 2, cell - pad * 2, cell * 0.2);
          c2.stroke();
          /* 물결 하이라이트 */
          var local = reach - idx;
          if (local < 3) {
            c2.fillStyle = 'rgba(255,255,255,' + (0.4 * (1 - local / 3)).toFixed(3) + ')';
            rr(c2, px + pad, py + pad, cell - pad * 2, cell - pad * 2, cell * 0.2);
            c2.fill();
          }
        }
        c2.fillStyle = filled ? 'rgba(10,10,24,0.75)' : hexA(COLORS[cIdx], 0.7);
        c2.font = '700 ' + Math.max(6, Math.round(cell * 0.42)) + 'px ' + FONT;
        c2.textAlign = 'center';
        c2.textBaseline = 'middle';
        c2.fillText(SYMBOLS[cIdx], px + cell / 2, py + cell / 2 + 0.5);
      }
    }
    c2.strokeStyle = 'rgba(94,231,255,0.35)';
    c2.lineWidth = 1.5;
    rr(c2, bx - 3, by - 3, size + 6, size + 6, 10);
    c2.stroke();
  }

  /* ==========================================================================
   * 3. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. 스타일 ---------------- */
    var CSS = [
      '.nfl-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#05060e;font-family:', FONT, ';}',
      '.nfl-host [hidden]{display:none !important;}',
      '.nfl-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nfl-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:13px;box-sizing:border-box;overflow:auto;background:radial-gradient(120% 90% at 50% 0%,rgba(255,92,174,0.16),rgba(5,6,14,0.94) 55%,rgba(5,6,14,0.985));}',
      '.nfl-card{width:min(430px,100%);max-height:100%;overflow:auto;box-sizing:border-box;padding:20px 18px 15px;',
      'border-radius:22px;text-align:center;color:#eef7ff;',
      'background:linear-gradient(165deg,rgba(14,18,42,0.97),rgba(7,8,20,0.99));',
      'border:1.5px solid rgba(255,92,174,0.4);box-shadow:0 0 38px rgba(255,92,174,0.15),0 0 76px rgba(94,231,255,0.12);}',
      '.nfl-ico{font-size:42px;line-height:1.05;filter:drop-shadow(0 0 16px rgba(94,231,255,0.85));}',
      '.nfl-title{margin-top:5px;font-size:23px;font-weight:800;letter-spacing:0.3px;',
      'background:linear-gradient(90deg,#5ee7ff,#c9a7ff,#ff5cae);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nfl-sub{margin-top:4px;font-size:9.5px;letter-spacing:2px;color:#9fd7ff;opacity:0.9;}',
      '.nfl-desc{margin-top:10px;font-size:12.5px;line-height:1.6;color:#cfe6f5;}',
      '.nfl-rules{margin:12px 0 0;padding:0;list-style:none;text-align:left;font-size:12px;line-height:1.6;color:#aec6db;}',
      '.nfl-rules li{display:flex;gap:7px;margin-bottom:3px;}',
      '.nfl-rules b{color:#ffd166;font-weight:700;flex:0 0 46px;}',
      '.nfl-btn{margin-top:14px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:13px 16px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#0a0616;cursor:pointer;',
      'background:linear-gradient(90deg,#5ee7ff,#c9a7ff 58%,#ff5cae);box-shadow:0 6px 24px rgba(255,92,174,0.26);}',
      '.nfl-btn:active{transform:scale(0.965);}',
      '.nfl-btn2{margin-top:8px;width:100%;padding:11px 16px;border-radius:14px;border:1px solid rgba(94,231,255,0.36);',
      'background:rgba(94,231,255,0.08);color:#cdf4ff;font-size:13.5px;font-weight:700;cursor:pointer;}',
      '.nfl-btn2:active{transform:scale(0.97);}',
      '.nfl-note{margin-top:8px;font-size:10.5px;line-height:1.55;color:#7f9fb3;}',
      '.nfl-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:12px;}',
      '.nfl-stat{padding:9px 6px;border-radius:12px;background:rgba(94,231,255,0.07);border:1px solid rgba(94,231,255,0.2);}',
      '.nfl-stat span{display:block;font-size:9.5px;letter-spacing:1.3px;color:#8fc7e0;}',
      '.nfl-stat strong{display:block;margin-top:2px;font-size:18px;font-weight:800;color:#eef7ff;font-variant-numeric:tabular-nums;}',
      '.nfl-over-title{margin-top:2px;font-size:22px;font-weight:800;letter-spacing:1.4px;color:#d8f8ff;}',
      '.nfl-over-title.hot{background:linear-gradient(90deg,#5ee7ff,#ffd166,#ff5cae);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nfl-scoreline{margin-top:8px;font-size:25px;font-weight:800;color:#eaffff;font-variant-numeric:tabular-nums;',
      'text-shadow:0 0 18px rgba(255,92,174,0.44);}',
      '.nfl-pause-ico{font-size:38px;}',
      '@media (max-height:620px){',
      '.nfl-veil{padding:6px;}',
      '.nfl-card{padding:10px 13px 8px;border-radius:16px;}',
      '.nfl-ico{font-size:25px;}',
      '.nfl-title{font-size:18px;}',
      '.nfl-sub{font-size:8px;letter-spacing:1.4px;}',
      '.nfl-desc{display:none;}',
      '.nfl-rules{margin-top:6px;font-size:10.5px;line-height:1.4;}',
      '.nfl-rules li{margin-bottom:0;}',
      '.nfl-rules b{flex:0 0 40px;}',
      '.nfl-btn{margin-top:8px;padding:9px 12px;font-size:14px;}',
      '.nfl-btn2{margin-top:6px;padding:8px 12px;font-size:12px;}',
      '.nfl-note{display:none;}',
      '.nfl-stats{gap:5px;margin-top:8px;}',
      '.nfl-stat{padding:5px 4px;}',
      '.nfl-stat span{font-size:8.5px;}',
      '.nfl-stat strong{font-size:15px;}',
      '.nfl-over-title{font-size:17px;}',
      '.nfl-scoreline{margin-top:4px;font-size:19px;}',
      '.nfl-pause-ico{font-size:25px;}',
      '}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nfl-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nfl-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nfl-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    var cache = document.createElement('canvas');
    var cctx = cache.getContext('2d');

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nfl-veil');
    var startCard = el('div', 'nfl-card');
    startCard.appendChild(el('div', 'nfl-ico', '\uD83C\uDFA8'));
    startCard.appendChild(el('div', 'nfl-title', '네온 플러드 필'));
    startCard.appendChild(el('div', 'nfl-sub', 'FLOOD-IT · COLOR CONQUEST'));
    startCard.appendChild(el('div', 'nfl-desc',
      '좌상단에서 시작해 6가지 네온 컬러로 보드 전체를 하나의 색으로 물들이세요. ' +
      '한 번 탭할 때마다 연결된 영역이 대각선 물결로 번집니다.'));
    var rules = el('ul', 'nfl-rules');
    [
      ['목표', '20스테이지 · 턴 안에 정복'],
      ['팔레트', '6색 버튼 · 현재 색은 NOW'],
      ['대량', '12칸 흡수 → PRISM SURGE'],
      ['피버', '점수 2배 + 보너스 턴 +1'],
      ['보너스', '남은 턴 × 180점']
    ].forEach(function (row) {
      var li = el('li');
      li.appendChild(el('b', '', row[0]));
      li.appendChild(el('span', '', row[1]));
      rules.appendChild(li);
    });
    startCard.appendChild(rules);
    var startBtn = el('button', 'nfl-btn', '\uD83C\uDFA8 컬러 정복 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nfl-note', '6×6 → 14×14 · 상위 스테이지는 블랙 미러 장애물'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nfl-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nfl-card');
    pauseCard.appendChild(el('div', 'nfl-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nfl-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nfl-desc', '보드가 잠시 멈췄습니다. 준비되면 다시 정복하세요.'));
    var resumeBtn = el('button', 'nfl-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nfl-btn2', '\u21BA 처음부터');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nfl-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-4. 결과 화면 ---------------- */
    var overVeil = el('div', 'nfl-veil gm-overlay');
    overVeil.hidden = true;
    var overCard = el('div', 'nfl-card gm-result-card');
    overCard.appendChild(el('div', 'nfl-ico', '\uD83C\uDFA8'));
    var overTitle = el('div', 'nfl-over-title hot', 'GAME OVER');
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nfl-sub', 'NEON FLOOD FILL · COLOR CONQUEST'));
    var overScoreLine = el('div', 'nfl-scoreline', '0점');
    overCard.appendChild(overScoreLine);
    var overStats = el('div', 'nfl-stats');
    var overRefs = {};
    [['SCORE', 'score'], ['BEST', 'best'], ['STAGE', 'stage'], ['MAX ABSORB', 'absorb']].forEach(function (d) {
      var st = el('div', 'nfl-stat');
      st.appendChild(el('span', '', d[0]));
      var v = el('strong', '', '0');
      st.appendChild(v);
      overStats.appendChild(st);
      overRefs[d[1]] = v;
    });
    overCard.appendChild(overStats);
    var overRetry = el('button', 'nfl-btn', '\u21BA 다시 도전');
    overRetry.type = 'button';
    overCard.appendChild(overRetry);
    var overQuit = el('button', 'nfl-btn2', '\u2190 포털로');
    overQuit.type = 'button';
    overCard.appendChild(overQuit);
    var overNote = el('div', 'nfl-note', '');
    overCard.appendChild(overNote);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var destroyed = false;
    var rafId = 0;
    var started = false;
    var paused = false;
    var over = false;
    var phase = 'ready';               /* ready | play | clear | over */

    var size = 6;
    var stage = 1;
    var boardW = 0, boardX = 0, boardY = BOARD_Y, cell = 0;
    var colors = new Int8Array(0);
    var obs = new Uint8Array(0);
    var region = { list: [], size: 0, col: -1 };
    var movesLeft = 12;
    var moveLimit = 12;
    var filledCount = 0;
    var obsCount = 0;

    var score = 0;
    var bestScore = 0;
    var maxAbsorb = 0;
    var feverMoves = 0;
    var feverT = 0;
    var showSymbols = true;

    var clearT = 0;
    var clearBonus = 0;
    var stageClearAnim = 0;

    var waveOn = new Uint8Array(0);
    var waveT = new Float32Array(0);

    var parts = [];
    var rings = [];
    var texts = [];
    var banners = [];
    var stars = [];

    var tGlobal = 0;
    var lastTs = 0;
    var fpsAvg = 60, fpsFrames = 0, fpsAcc = 0;
    var lastReported = -1, reportT = 0;

    var shakeT = 0, shakeDur = 0.3, shakeMag = 0;
    var flashT = 0, flashDur = 0.4, flashA = 0, flashCol = '94,231,255';
    var backdrop = null;
    var cacheDirty = true;
    var lastPal = -1;
    var touchPulse = new Float32Array(6);

    /* ---------------- 3-6. 레이아웃 ---------------- */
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
      boardW = 0;
      layoutBoard();
    }

    function layoutBoard() {
      var n = size || 6;
      cell = Math.floor(BOARD_MAX / n);
      boardW = cell * n;
      boardX = Math.floor((VW - boardW) / 2);
      boardY = BOARD_Y;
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

    function palRect(i) {
      var col = i % 3;
      var row = Math.floor(i / 3);
      var w = (VW - 32 - PAL_GAP * 2) / 3;
      return {
        x: 16 + col * (w + PAL_GAP),
        y: PAL_Y + row * (PAL_H + 8),
        w: w,
        h: PAL_H
      };
    }

    function symbolRect() {
      return { x: VW - 16 - 108, y: STRIP_Y + 2, w: 108, h: 34 };
    }

    /* ---------------- 3-7. 배경 ---------------- */
    function buildBackdrop() {
      var c = document.createElement('canvas');
      c.width = VW;
      c.height = VH;
      var g = c.getContext('2d');
      var grad = g.createLinearGradient(0, 0, 0, VH);
      grad.addColorStop(0, '#05060e');
      grad.addColorStop(0.4, '#080b1c');
      grad.addColorStop(0.8, '#0b0820');
      grad.addColorStop(1, '#140a2c');
      g.fillStyle = grad;
      g.fillRect(0, 0, VW, VH);

      var neb = g.createRadialGradient(VW * 0.18, VH * 0.14, 10, VW * 0.18, VH * 0.14, 260);
      neb.addColorStop(0, 'rgba(255,92,174,0.16)');
      neb.addColorStop(1, 'rgba(255,92,174,0)');
      g.fillStyle = neb;
      g.fillRect(0, 0, VW, VH);
      var neb2 = g.createRadialGradient(VW * 0.86, VH * 0.5, 10, VW * 0.86, VH * 0.5, 280);
      neb2.addColorStop(0, 'rgba(94,231,255,0.13)');
      neb2.addColorStop(1, 'rgba(94,231,255,0)');
      g.fillStyle = neb2;
      g.fillRect(0, 0, VW, VH);
      return c;
    }

    function initStars() {
      stars = [];
      for (var i = 0; i < 48; i++) {
        stars.push({
          x: rand(4, VW - 4), y: rand(HUD_H, VH - 8),
          r: rand(0.7, 1.8), s: rand(0.6, 2.0), p: rand(0, TAU),
          col: Math.random() < 0.35 ? 'rgba(255,92,174,' : 'rgba(200,248,255,'
        });
      }
    }

    /* ---------------- 3-8. 스테이지 생성 ---------------- */
    function stageSize(n) {
      return STAGE_SIZES[clamp(n - 1, 0, STAGE_SIZES.length - 1)];
    }

    function obstacleTarget(st) {
      if (st < 11) { return 0; }
      if (st < 14) { return 3; }
      if (st < 17) { return 5; }
      if (st < 19) { return 7; }
      return 9;
    }

    function connectedAll(colArr, N, obsFlag) {
      var n = N * N;
      var seen = new Uint8Array(n);
      var st = [0];
      seen[0] = 1;
      var cnt = 1;
      var total = 0;
      for (var i = 0; i < n; i++) { if (!obsFlag[i]) { total++; } }
      while (st.length) {
        var i2 = st.pop();
        var x = i2 % N, y = (i2 / N) | 0;
        var nb = [];
        if (x > 0) { nb.push(i2 - 1); }
        if (x < N - 1) { nb.push(i2 + 1); }
        if (y > 0) { nb.push(i2 - N); }
        if (y < N - 1) { nb.push(i2 + N); }
        for (var k = 0; k < nb.length; k++) {
          var j = nb[k];
          if (!seen[j] && !obsFlag[j]) { seen[j] = 1; cnt++; st.push(j); }
        }
      }
      return cnt === total;
    }

    function buildStage(st) {
      size = stageSize(st);
      layoutBoard();
      var n = size * size;
      var wantObs = obstacleTarget(st);
      var tries = 0;
      var bestLim = 0;
      var finalCol = null, finalObs = null;

      while (tries++ < 40) {
        var col = new Int8Array(n);
        var ob = new Uint8Array(n);
        for (var i = 0; i < n; i++) { col[i] = randi(0, 5); }
        /* (0,0) 주변 3x3 은 비워 두고 장애물 배치 */
        var placed = 0, guard = 0;
        while (placed < wantObs && guard++ < 260) {
          var cx = randi(0, size - 1);
          var cy = randi(0, size - 1);
          var idx = cy * size + cx;
          if (ob[idx]) { continue; }
          if (cx <= 1 && cy <= 1) { continue; }
          ob[idx] = 1;
          if (!connectedAll(col, size, ob)) { ob[idx] = 0; continue; }
          placed++;
        }
        if (placed < wantObs) { continue; }
        /* 4색 이상으로 구성 */
        var distinct = {};
        for (var d = 0; d < n; d++) { if (!ob[d]) { distinct[col[d]] = 1; } }
        if (Object.keys(distinct).length < 4) { continue; }

        var mv = greedySolve(size, col, ob);
        if (mv < 0) { continue; }
        var slack = st <= 3 ? 6 : (st <= 5 ? 5 : (st <= 10 ? 4 : (st <= 15 ? 3 : 2)));
        var lim = Math.max(7, mv + slack);
        if (finalCol === null || lim < bestLim) {
          finalCol = col;
          finalObs = ob;
          bestLim = lim;
        }
        if (tries >= 6) { break; }
      }

      if (!finalCol) {
        finalCol = new Int8Array(n);
        for (var f = 0; f < n; f++) { finalCol[f] = randi(0, 5); }
        finalObs = new Uint8Array(n);
        bestLim = Math.max(8, size * 2);
      }

      colors = finalCol;
      obs = finalObs;
      obsCount = 0;
      for (var o = 0; o < n; o++) { if (obs[o]) { obsCount++; } }
      moveLimit = bestLim;
      movesLeft = moveLimit;
      feverMoves = 0;
      feverT = 0;
      waveOn = new Uint8Array(n);
      waveT = new Float32Array(n);
      recomputeRegion(false);
      cacheDirty = true;
      phase = 'play';
    }

    function recomputeRegion(animate) {
      var before = { list: [], size: 0 };
      var reg = regionOf(colors, size, obs, 0);
      filledCount = reg.size;
      region = reg;
      if (animate) {
        for (var i = 0; i < reg.list.length; i++) {
          var idx = reg.list[i];
          waveOn[idx] = 1;
          waveT[idx] = 0;
        }
      }
      return before;
    }

    /* ---------------- 3-9. 플러드 이동 ---------------- */
    function flood(colorIdx) {
      if (phase !== 'play' || over) { return { ok: false, reason: 'phase' }; }
      var c = Number(colorIdx);
      if (!isFinite(c) || c < 0 || c > 5) { return { ok: false, reason: 'color' }; }
      if (c === region.col) {
        SFX.invalid();
        touchPulse[c] = 0.4;
        addText('같은 색', boardX + boardW / 2, boardY + boardW / 2, C.dim, 0.6, 12);
        return { ok: false, reason: 'same' };
      }
      var prevSize = region.size;
      var prevList = region.list;
      for (var i = 0; i < prevList.length; i++) {
        colors[prevList[i]] = c;
        waveOn[prevList[i]] = 1;
        waveT[prevList[i]] = 0;
      }
      var reg = regionOf(colors, size, obs, 0);
      var absorbed = reg.size - prevSize;
      region = reg;
      filledCount = reg.size;
      movesLeft = Math.max(0, movesLeft - 1);
      lastPal = c;
      touchPulse[c] = 0.4;

      /* 흡수한 새 칸 물결 */
      var newly = [];
      for (var k = 0; k < reg.list.length; k++) {
        var idx = reg.list[k];
        if (waveOn[idx] && waveT[idx] < 0.5) { continue; }
        waveOn[idx] = 1;
        waveT[idx] = 0;
        newly.push(idx);
      }
      for (var n2 = 0; n2 < newly.length; n2++) {
        var ii = newly[n2];
        if (n2 % 3 !== 0) { continue; }
        var cx = boardX + (ii % size) * cell + cell / 2;
        var cy = boardY + Math.floor(ii / size) * cell + cell / 2;
        addPart(cx, cy, rand(-40, 40), rand(-90, -20), COLORS[c], rand(0.4, 0.9), rand(1.4, 3), 120, 'spark');
      }

      var mult = feverMoves > 0 ? 2 : 1;
      var gain = Math.max(6, Math.round(absorbed * 9 * mult));
      score += gain;
      if (absorbed > maxAbsorb) { maxAbsorb = absorbed; }
      var midX = boardX + boardW / 2;
      addText('+' + fmt(gain) + (absorbed > 0 ? '  (' + absorbed + '칸)' : ''), midX, boardY + boardW * 0.5, absorbed >= 12 ? C.gold : '#dff6ff', 0.95, absorbed >= 12 ? 17 : 13);

      SFX.absorb(absorbed);
      if (absorbed >= 12) { prismSurge(absorbed); }
      else if (absorbed >= 6) { addRing(midX, boardY + boardW / 2, cell * 0.5, cell * 2.2, COLORS[c], 0.5, 2.4); }

      if (feverMoves > 0 && absorbed < 12) { feverMoves = Math.max(0, feverMoves - 1); }
      if (feverMoves <= 0) { feverT = 0; }

      cacheDirty = true;

      var total = size * size - obsCount;
      if (filledCount >= total) {
        stageClear();
      } else if (movesLeft <= 0) {
        endRun();
      }
      reportScore(false);
      return { ok: true, absorbed: absorbed, gain: gain, region: filledCount, movesLeft: movesLeft, phase: phase };
    }

    function prismSurge(absorbed) {
      feverMoves = 3;
      feverT = 3;
      movesLeft += 1;
      var bonus = Math.round(absorbed * 12);
      score += bonus;
      addBanner('PRISM SURGE', '+' + fmt(bonus) + '점 · 점수 2배 · 보너스 턴 +1', C.gold, 1.8);
      flash('255,209,102', 0.18, 0.34);
      shake(7, 0.3);
      SFX.surge();
      var midX = boardX + boardW / 2;
      addRing(midX, boardY + boardW / 2, 8, boardW * 0.52, C.gold, 0.7, 3.4);
      addRing(midX, boardY + boardW / 2, 8, boardW * 0.36, '#ffffff', 0.5, 2);
      for (var i = 0; i < 24; i++) {
        var a = rand(0, TAU);
        addPart(midX, boardY + boardW / 2, Math.cos(a) * rand(70, 260), Math.sin(a) * rand(70, 260), Math.random() < 0.5 ? C.gold : C.pink, rand(0.5, 1.1), rand(1.6, 3.6), 60, 'spark');
      }
    }

    function stageClear() {
      phase = 'clear';
      clearT = 2.1;
      stageClearAnim = 0;
      clearBonus = stage * 150 + movesLeft * 180;
      score += clearBonus;
      addBanner('STAGE ' + stage + ' CLEAR', '+' + fmt(clearBonus) + '점 · 남은 턴 ' + movesLeft + ' 보너스', C.green, 2.0);
      flash('90,255,170', 0.17, 0.42);
      shake(6, 0.3);
      SFX.stageClear();
      for (var i = 0; i < 3; i++) {
        addRing(boardX + boardW / 2, boardY + boardW / 2, 6, boardW * (0.4 + i * 0.16), C.green, 0.8 + i * 0.18, 2.2);
      }
      for (var k = 0; k < 26; k++) {
        addPart(boardX + rand(0, boardW), boardY + rand(0, boardW), rand(-30, 30), rand(-170, -50), COLORS[randi(0, 5)], rand(0.6, 1.3), rand(1.4, 3), 70, 'spark');
      }
      reportScore(true);
    }

    function nextStage() {
      if (stage >= STAGE_TOTAL) {
        endRun(true);
        return;
      }
      stage++;
      buildStage(stage);
      addBanner('STAGE ' + stage, size + '×' + size + ' · 목표 ' + moveLimit + '턴', C.cyan, 1.7);
    }

    function endRun(win) {
      if (phase === 'over') { return; }
      phase = 'over';
      over = true;
      overTitle.textContent = win ? 'ALL CLEAR!' : 'GAME OVER';
      overScoreLine.textContent = fmt(score) + '점';
      overRefs.score.textContent = fmt(score);
      overRefs.best.textContent = fmt(Math.max(bestScore, score));
      overRefs.stage.textContent = stage + ' / ' + STAGE_TOTAL;
      overRefs.absorb.textContent = String(maxAbsorb);
      overNote.textContent = (win ? '20스테이지 전체 정복!' : '스테이지 ' + stage + ' · 남은 턴 0') + ' · 최고 ' + fmt(Math.max(bestScore, score)) + '점';
      overVeil.hidden = false;
      addBanner(win ? 'ALL CLEAR' : 'GAME OVER', '최종 ' + fmt(score) + '점', win ? C.gold : C.pink, 2.2);
      flash(win ? '255,209,102' : '255,92,174', 0.19, 0.42);
      SFX.over();
      reportScore(true);
      try { if (typeof A.addPlay === 'function') { A.addPlay(); } } catch (e) { }
    }

    /* ---------------- 3-10. 이펙트 ---------------- */
    function addPart(x, y, vx, vy, col, ttl, sz, grav, shape) {
      if (parts.length > 380) { parts.shift(); }
      parts.push({
        x: x, y: y, vx: vx, vy: vy, life: 0, ttl: ttl || 0.6,
        col: col || C.cyan, size: sz || 2.4,
        grav: grav == null ? 30 : grav, shape: shape || 'dot'
      });
    }
    function addRing(x, y, r0, r1, col, ttl, w) {
      if (rings.length > 24) { rings.shift(); }
      rings.push({ x: x, y: y, r0: r0, r1: r1, life: 0, ttl: ttl || 0.5, col: col || C.cyan, w: w || 2.4 });
    }
    function addText(txt, x, y, col, life, sz) {
      if (texts.length > 22) { texts.shift(); }
      texts.push({ txt: txt, x: x, y: y, col: col || '#eaffff', life: 0, ttl: life || 0.9, size: sz || 13 });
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
        p.vy *= Math.pow(0.94, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (var j = rings.length - 1; j >= 0; j--) {
        rings[j].life += dt;
        if (rings[j].life >= rings[j].ttl) { rings.splice(j, 1); }
      }
      for (var k = texts.length - 1; k >= 0; k--) {
        texts[k].life += dt;
        texts[k].y -= 22 * dt;
        if (texts[k].life >= texts[k].ttl) { texts.splice(k, 1); }
      }
      for (var b = banners.length - 1; b >= 0; b--) {
        banners[b].life += dt;
        if (banners[b].life >= banners[b].ttl) { banners.splice(b, 1); }
      }
      for (var w = 0; w < waveOn.length; w++) {
        if (waveOn[w]) {
          waveT[w] += dt;
          if (waveT[w] > 0.9) { waveOn[w] = 0; }
        }
      }
      for (var t = 0; t < 6; t++) {
        if (touchPulse[t] > 0) { touchPulse[t] = Math.max(0, touchPulse[t] - dt); }
      }
      if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); }
      if (flashT > 0) { flashT = Math.max(0, flashT - dt); }
      if (stageClearAnim < 1 && phase === 'clear') { stageClearAnim = Math.min(1, stageClearAnim + dt * 1.4); }
      for (var s = 0; s < stars.length; s++) { stars[s].p += dt * stars[s].s; }
    }

    /* ---------------- 3-11. 업데이트 ---------------- */
    function update(dt) {
      tGlobal += dt;
      updateFx(dt);
      if (phase === 'play') {
        /* 피버 잔여 시간 표시용 */
        if (feverMoves > 0) { feverT = feverMoves; }
        reportScore(false);
      } else if (phase === 'clear') {
        clearT -= dt;
        if (clearT <= 0) { nextStage(); }
      }
    }

    /* ---------------- 3-12. 보드 캐시 렌더 ---------------- */
    function renderCache() {
      if (!boardW || !cell) { return; }
      var S = 2;
      cache.width = Math.max(1, Math.round(boardW * S));
      cache.height = Math.max(1, Math.round(boardW * S));
      cctx.setTransform(S, 0, 0, S, 0, 0);
      cctx.clearRect(0, 0, boardW, boardW);

      for (var i = 0; i < colors.length; i++) {
        var cx = i % size;
        var cy = Math.floor(i / size);
        var x = cx * cell, y = cy * cell;
        var pad = Math.max(1.2, cell * 0.055);
        var w = cell - pad * 2;
        var rad = Math.max(2, cell * 0.2);
        if (obs[i]) {
          cctx.fillStyle = '#080a14';
          rr(cctx, x + pad, y + pad, w, w, rad);
          cctx.fill();
          cctx.strokeStyle = 'rgba(160,190,230,0.42)';
          cctx.lineWidth = 1;
          rr(cctx, x + pad + 0.5, y + pad + 0.5, w - 1, w - 1, rad);
          cctx.stroke();
          /* 블랙 미러 사선 */
          cctx.save();
          cctx.beginPath();
          rr(cctx, x + pad, y + pad, w, w, rad);
          cctx.clip();
          var sh = cctx.createLinearGradient(x, y, x + cell, y + cell);
          sh.addColorStop(0, 'rgba(150,200,255,0.02)');
          sh.addColorStop(0.45, 'rgba(190,235,255,0.26)');
          sh.addColorStop(0.55, 'rgba(255,120,220,0.16)');
          sh.addColorStop(1, 'rgba(150,200,255,0.02)');
          cctx.fillStyle = sh;
          cctx.fillRect(x, y, cell, cell);
          cctx.restore();
          cctx.strokeStyle = 'rgba(120,150,200,0.28)';
          cctx.lineWidth = 1;
          cctx.beginPath();
          cctx.moveTo(x + pad + w * 0.25, y + pad + w * 0.78);
          cctx.lineTo(x + pad + w * 0.72, y + pad + w * 0.22);
          cctx.stroke();
          continue;
        }
        var inRegion = region.mask && region.mask[i];
        var col = COLORS[colors[i]];
        if (inRegion) {
          var grd = cctx.createLinearGradient(x, y, x + cell, y + cell);
          grd.addColorStop(0, hexA(col, 0.98));
          grd.addColorStop(0.55, hexA(col, 0.86));
          grd.addColorStop(1, hexA(COLOR_DARK[colors[i]], 0.92));
          cctx.fillStyle = grd;
          rr(cctx, x + pad, y + pad, w, w, rad);
          cctx.fill();
          cctx.strokeStyle = 'rgba(255,255,255,0.9)';
          cctx.lineWidth = Math.max(1.2, cell * 0.045);
          rr(cctx, x + pad + 0.6, y + pad + 0.6, w - 1.2, w - 1.2, rad);
          cctx.stroke();
          cctx.strokeStyle = hexA('#ffffff', 0.22);
          cctx.lineWidth = Math.max(2, cell * 0.1);
          rr(cctx, x + pad - 1.4, y + pad - 1.4, w + 2.8, w + 2.8, rad + 1);
          cctx.stroke();
        } else {
          cctx.fillStyle = hexA(col, 0.30);
          rr(cctx, x + pad, y + pad, w, w, rad);
          cctx.fill();
          cctx.strokeStyle = hexA(col, 0.72);
          cctx.lineWidth = 1;
          rr(cctx, x + pad + 0.5, y + pad + 0.5, w - 1, w - 1, rad);
          cctx.stroke();
        }
        if (showSymbols) {
          cctx.font = '700 ' + Math.max(6, Math.round(cell * 0.44)) + 'px ' + FONT;
          cctx.textAlign = 'center';
          cctx.textBaseline = 'middle';
          cctx.fillStyle = inRegion ? 'rgba(8,10,22,0.72)' : hexA(col, 0.95);
          cctx.fillText(SYMBOLS[colors[i]], x + cell / 2, y + cell / 2 + 0.5);
        }
      }
      cacheDirty = false;
    }

    /* ---------------- 3-13. 그리기 ---------------- */
    function drawBoard() {
      var g = ctx;
      /* 프레임 */
      g.save();
      g.fillStyle = 'rgba(6,10,24,0.94)';
      rr(g, boardX - 6, boardY - 6, boardW + 12, boardW + 12, 14);
      g.fill();
      g.strokeStyle = feverMoves > 0 ? 'rgba(255,209,102,0.9)' : 'rgba(94,231,255,0.45)';
      g.lineWidth = feverMoves > 0 ? 2.6 : 1.6;
      rr(g, boardX - 6, boardY - 6, boardW + 12, boardW + 12, 14);
      g.stroke();
      g.restore();

      if (cacheDirty) { renderCache(); }
      g.drawImage(cache, boardX, boardY, boardW, boardW);

      /* 대각선 물결 하이라이트 */
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < waveOn.length; i++) {
        if (!waveOn[i]) { continue; }
        var cx = i % size;
        var cy = Math.floor(i / size);
        var local = waveT[i] - (cx + cy) * 0.028;
        if (local < 0) { continue; }
        var k = local / 0.34;
        if (k > 1) { continue; }
        var a = (1 - k) * 0.55;
        var pad = Math.max(1.2, cell * 0.055) - k * cell * 0.1;
        g.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
        rr(g, boardX + cx * cell + pad, boardY + cy * cell + pad, cell - pad * 2, cell - pad * 2, Math.max(2, cell * 0.2));
        g.fill();
      }
      g.restore();

      /* 피버 오라 */
      if (feverMoves > 0) {
        g.save();
        g.globalAlpha = 0.22 + 0.12 * Math.sin(tGlobal * 8);
        g.strokeStyle = C.gold;
        g.lineWidth = 3;
        rr(g, boardX - 10, boardY - 10, boardW + 20, boardW + 20, 18);
        g.stroke();
        g.restore();
      }
    }

    function drawParticles() {
      var g = ctx;
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var k = 1 - p.life / p.ttl;
        g.globalAlpha = Math.max(0, k);
        if (p.shape === 'spark') {
          g.strokeStyle = p.col;
          g.lineWidth = Math.max(0.7, p.size * 0.85);
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          g.stroke();
        } else {
          g.fillStyle = p.col;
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

    function drawHUD() {
      var g = ctx;
      var bar = g.createLinearGradient(0, 0, 0, HUD_H);
      bar.addColorStop(0, 'rgba(10,12,30,0.96)');
      bar.addColorStop(1, 'rgba(7,8,20,0.72)');
      g.fillStyle = bar;
      g.fillRect(0, 0, VW, HUD_H);
      g.strokeStyle = 'rgba(255,92,174,0.26)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, HUD_H - 0.5); g.lineTo(VW, HUD_H - 0.5); g.stroke();

      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '700 10px ' + FONT;
      g.fillStyle = 'rgba(160,220,255,0.9)';
      g.fillText('NEON FLOOD FILL', 16, 20);
      g.fillStyle = 'rgba(255,92,174,0.55)';
      g.fillText('\u00B7', 118, 20);
      g.fillStyle = 'rgba(150,170,205,0.75)';
      g.fillText('COLOR CONQUEST', 126, 20);

      g.textAlign = 'right';
      g.font = '800 11px ' + FONT;
      g.fillStyle = 'rgba(255,190,225,0.95)';
      g.fillText('STAGE ' + stage + ' / ' + STAGE_TOTAL, VW - 16, 20);

      g.textAlign = 'left';
      g.font = '800 30px ' + FONT;
      g.fillStyle = '#eef7ff';
      g.shadowColor = 'rgba(255,92,174,0.45)';
      g.shadowBlur = feverMoves > 0 ? 16 : 8;
      g.fillText(fmt(score), 16, 48);
      g.shadowBlur = 0;
      g.font = '700 9px ' + FONT;
      g.fillStyle = 'rgba(140,190,220,0.7)';
      g.fillText('SCORE', 16, 68);

      /* 남은 턴 */
      var bx = VW - 16 - 96;
      g.fillStyle = movesLeft <= 2 ? 'rgba(255,84,104,0.22)' : 'rgba(94,231,255,0.10)';
      rr(g, bx, 38, 96, 42, 12);
      g.fill();
      g.strokeStyle = movesLeft <= 2 ? 'rgba(255,84,104,0.85)' : 'rgba(94,231,255,0.45)';
      g.lineWidth = 1.2;
      rr(g, bx + 0.6, 38.6, 94.8, 40.8, 12);
      g.stroke();
      g.textAlign = 'center';
      g.font = '700 8.5px ' + FONT;
      g.fillStyle = 'rgba(160,200,230,0.85)';
      g.fillText('TURNS LEFT', bx + 48, 50);
      g.font = '800 19px ' + FONT;
      g.fillStyle = movesLeft <= 2 ? '#ff8fa0' : '#dff6ff';
      g.fillText(String(movesLeft), bx + 48, 67);

      /* 진행 바 */
      var total = size * size - obsCount;
      var pct = total > 0 ? filledCount / total : 0;
      var px = 16, py = 82, pw = VW - 32;
      g.fillStyle = 'rgba(30,40,70,0.9)';
      rr(g, px, py, pw, 7, 3.5); g.fill();
      var pgd = g.createLinearGradient(px, 0, px + pw, 0);
      pgd.addColorStop(0, '#5ee7ff');
      pgd.addColorStop(0.55, '#c9a7ff');
      pgd.addColorStop(1, '#ff5cae');
      g.fillStyle = pgd;
      rr(g, px, py, Math.max(2, pw * pct), 7, 3.5); g.fill();
      g.textAlign = 'right';
      g.font = '700 8.5px ' + FONT;
      g.fillStyle = 'rgba(150,190,225,0.8)';
      g.fillText(Math.round(pct * 100) + '% · ' + filledCount + '/' + total, VW - 16, 99);
      g.textAlign = 'left';
      g.fillStyle = 'rgba(150,190,225,0.7)';
      g.fillText('목표 ' + moveLimit + '턴', 16, 99);
    }

    function drawStrip() {
      var g = ctx;
      /* 목표 · 최대 흡수 · 심볼 토글 */
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.font = '700 11px ' + FONT;
      g.fillStyle = 'rgba(170,210,240,0.9)';
      g.fillText('목표', 16, STRIP_Y + 19);
      g.fillStyle = C.gold;
      g.font = '800 13px ' + FONT;
      g.fillText(moveLimit + '턴', 48, STRIP_Y + 19);
      g.fillStyle = 'rgba(150,180,215,0.8)';
      g.font = '700 11px ' + FONT;
      g.fillText('최대', 100, STRIP_Y + 19);
      g.fillStyle = maxAbsorb >= 12 ? C.gold : 'rgba(210,235,255,0.9)';
      g.fillText(maxAbsorb + '칸', 130, STRIP_Y + 19);

      if (feverMoves > 0) {
        g.fillStyle = 'rgba(255,209,102,0.16)';
        rr(g, 186, STRIP_Y + 2, 104, 34, 10); g.fill();
        g.strokeStyle = 'rgba(255,209,102,0.75)';
        g.lineWidth = 1.1;
        rr(g, 186, STRIP_Y + 2, 104, 34, 10); g.stroke();
        g.fillStyle = C.gold;
        g.font = '800 11px ' + FONT;
        g.textAlign = 'center';
        g.fillText('\uD83D\uDD25 SURGE \u00D72', 238, STRIP_Y + 13);
        g.font = '700 9px ' + FONT;
        g.fillStyle = 'rgba(255,230,180,0.9)';
        g.fillText(feverMoves + '수 남음', 238, STRIP_Y + 27);
      }

      /* 심볼 토글 */
      var sr = symbolRect();
      var on = showSymbols;
      g.fillStyle = on ? 'rgba(94,231,255,0.16)' : 'rgba(60,70,100,0.22)';
      rr(g, sr.x, sr.y, sr.w, sr.h, 10); g.fill();
      g.strokeStyle = on ? 'rgba(94,231,255,0.72)' : 'rgba(140,160,200,0.4)';
      g.lineWidth = 1.1;
      rr(g, sr.x + 0.5, sr.y + 0.5, sr.w - 1, sr.h - 1, 10); g.stroke();
      g.textAlign = 'center';
      g.font = '700 11px ' + FONT;
      g.fillStyle = on ? '#d6f8ff' : 'rgba(170,190,220,0.8)';
      g.fillText('\u25CF\u25B2\u25A0 심볼 ' + (on ? 'ON' : 'OFF'), sr.x + sr.w / 2, sr.y + sr.h / 2 + 0.5);
    }

    function drawPalette() {
      var g = ctx;
      for (var i = 0; i < 6; i++) {
        var r = palRect(i);
        var isCur = (region.col === i);
        var pulse = touchPulse[i];
        g.save();
        var grd = g.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
        if (isCur) {
          grd.addColorStop(0, hexA(COLORS[i], 0.30));
          grd.addColorStop(1, hexA(COLOR_DARK[i], 0.55));
        } else {
          grd.addColorStop(0, hexA(COLORS[i], 0.92));
          grd.addColorStop(0.6, hexA(COLORS[i], 0.78));
          grd.addColorStop(1, hexA(COLOR_DARK[i], 0.9));
        }
        g.fillStyle = grd;
        rr(g, r.x, r.y, r.w, r.h, 14);
        g.fill();
        g.strokeStyle = isCur ? hexA(COLORS[i], 0.55) : 'rgba(255,255,255,0.78)';
        g.lineWidth = isCur ? 1.2 : 1.8;
        rr(g, r.x + 0.9, r.y + 0.9, r.w - 1.8, r.h - 1.8, 14);
        g.stroke();
        if (pulse > 0) {
          g.strokeStyle = 'rgba(255,255,255,' + (pulse * 1.6).toFixed(3) + ')';
          g.lineWidth = 3;
          rr(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 16);
          g.stroke();
        }
        /* 심볼 + 이름 */
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.font = '800 26px ' + FONT;
        g.fillStyle = isCur ? hexA(COLORS[i], 0.95) : 'rgba(8,10,22,0.82)';
        g.fillText(SYMBOLS[i], r.x + 16, r.y + r.h / 2 - 1);
        g.font = '700 9px ' + FONT;
        g.fillStyle = isCur ? 'rgba(240,250,255,0.85)' : 'rgba(8,10,22,0.68)';
        g.fillText(isCur ? 'NOW' : SYMBOL_NAME[i], r.x + 44, r.y + r.h / 2 + 10);
        g.font = '800 13px ' + FONT;
        g.fillStyle = isCur ? hexA(COLORS[i], 0.9) : 'rgba(8,10,22,0.6)';
        g.fillText(String(i + 1), r.x + r.w - 16, r.y + 16);
        g.restore();
      }
      /* 힌트 */
      g.save();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 9px ' + FONT;
      g.fillStyle = 'rgba(130,160,200,0.55)';
      g.fillText('같은 색은 NOW로 표시 · 숫자키 1~6', VW / 2, 836);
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
        g.translate(VW / 2, BOARD_Y + BOARD_MAX * 0.5);
        g.scale(sc, sc);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '800 27px ' + FONT;
        g.fillStyle = b.col;
        g.shadowColor = b.col;
        g.shadowBlur = 22;
        g.fillText(b.kick, 0, -6);
        g.shadowBlur = 6;
        if (b.sub) {
          g.font = '700 12px ' + FONT;
          g.fillStyle = 'rgba(232,246,255,0.94)';
          g.fillText(b.sub, 0, 22);
        }
        g.restore();
      }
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
        g.fillText(t.txt, t.x, t.y);
      }
      g.shadowBlur = 0;
      g.globalAlpha = 1;
      g.restore();
    }

    function draw() {
      var g = ctx;
      if (backdrop) { g.drawImage(backdrop, 0, 0); }
      else { g.fillStyle = C.bg0; g.fillRect(0, 0, VW, VH); }

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var tw = 0.35 + 0.65 * Math.abs(Math.sin(s.p));
        g.fillStyle = s.col + (0.2 * tw).toFixed(3) + ')';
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
      drawBoard();
      drawParticles();
      drawTexts();
      g.restore();

      drawHUD();
      drawStrip();
      drawPalette();
      drawBanners();

      if (flashT > 0) {
        var fa = (flashT / flashDur) * flashA;
        g.fillStyle = 'rgba(' + flashCol + ',' + fa.toFixed(3) + ')';
        g.fillRect(0, 0, VW, VH);
      }
    }

    /* ---------------- 3-14. 루프 ---------------- */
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

    /* ---------------- 3-15. 점수 보고 ---------------- */
    function reportScore(force) {
      if (typeof A.setBest !== 'function') { return; }
      if (!force && Math.round(score) === lastReported) { return; }
      if (!force && tGlobal - reportT < 0.4) { return; }
      lastReported = Math.round(score);
      reportT = tGlobal;
      try {
        var isBest = A.setBest(Math.round(score));
        if (isBest) { bestScore = Math.max(bestScore, score); }
      } catch (e) { }
    }

    /* ---------------- 3-16. 입력 ---------------- */
    function onPointerDown(e) {
      if (destroyed || paused) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      try { e.preventDefault(); } catch (err) { }
      SFX.unlock();
      if (phase !== 'play' || over) { return; }

      if (inRect(p, symbolRect())) {
        showSymbols = !showSymbols;
        cacheDirty = true;
        SFX.ui();
        return;
      }
      for (var i = 0; i < 6; i++) {
        if (inRect(p, palRect(i))) {
          flood(i);
          return;
        }
      }
      /* 보드 직접 탭은 무시(실수 방지) */
    }

    function onKeyDown(e) {
      if (destroyed || paused) { return; }
      if (phase !== 'play' || over) { return; }
      var k = e.key;
      var idx = -1;
      if (k >= '1' && k <= '6') { idx = Number(k) - 1; }
      else if (k === 'q' || k === 'Q') { idx = 0; }
      else if (k === 'w' || k === 'W') { idx = 1; }
      else if (k === 'e' || k === 'E') { idx = 2; }
      else if (k === 'a' || k === 'A') { idx = 3; }
      else if (k === 's' || k === 'S') { idx = 4; }
      else if (k === 'd' || k === 'D') { idx = 5; }
      if (idx >= 0) {
        e.preventDefault();
        flood(idx);
      }
    }

    function onVisibility() {
      if (document.hidden && started && !over && phase !== 'over') { setPaused(true); }
    }

    /* ---------------- 3-17. 생명주기 ---------------- */
    function setPaused(v) {
      if (!started || over) { pauseVeil.hidden = true; return; }
      paused = !!v;
      pauseVeil.hidden = !paused;
      if (paused) { lastTs = 0; }
    }

    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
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
      colors = new Int8Array(0); obs = new Uint8Array(0);
      waveOn = new Uint8Array(0); waveT = new Float32Array(0);
      parts = []; rings = []; texts = []; banners = []; stars = [];
    }

    /* ---------------- 3-18. 이벤트 · 부팅 ---------------- */
    function restartAll() {
      startVeil.hidden = true;
      over = false;
      overVeil.hidden = true;
      score = 0;
      stage = 1;
      maxAbsorb = 0;
      feverMoves = 0;
      feverT = 0;
      started = true;
      banners.length = 0;
      texts.length = 0;
      parts.length = 0;
      rings.length = 0;
      buildStage(1);
      addBanner('STAGE 1', size + '×' + size + ' · 목표 ' + moveLimit + '턴', C.cyan, 1.8);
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
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(setPaused); }

    backdrop = buildBackdrop();
    initStars();
    if (typeof A.best === 'number') { bestScore = A.best; }
    buildStage(1);
    phase = 'ready';
    resize();
    draw();
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-19. QA 훅 ---------------- */
    var inst = {
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); },
      resize: resize,
      destroy: destroy,
      __qa: function () {
        var total = size * size - obsCount;
        return {
          phase: phase, stage: stage, size: size, score: Math.round(score),
          movesLeft: movesLeft, limit: moveLimit, region: filledCount, cells: total,
          pct: total > 0 ? Math.round(filledCount / total * 100) : 0,
          regionColor: region.col, fever: feverMoves, obs: obsCount,
          over: over, paused: paused, fps: Math.round(fpsAvg),
          symbols: showSymbols, maxAbsorb: maxAbsorb
        };
      },
      __qaFlood: function (c) { return flood(c); },
      __qaPalette: function () { return [palRect(0), palRect(1), palRect(2), palRect(3), palRect(4), palRect(5)]; },
      __qaCells: function () {
        var out = [];
        for (var y = 0; y < size; y++) {
          var row = '';
          for (var x = 0; x < size; x++) {
            var i = y * size + x;
            row += obs[i] ? 'X' : String(colors[i]);
          }
          out.push(row);
        }
        return out;
      },
      __qaFever: function (n) { feverMoves = n || 3; return feverMoves; },
      __qaSurge: function () { prismSurge(16); return this.__qa(); },
      __qaSolve: function () {
        var guard = 0;
        var moves = 0;
        while (phase === 'play' && guard++ < 120) {
          var best = -1, bestGain = -1;
          for (var c = 0; c < 6; c++) {
            if (c === region.col) { continue; }
            var trial = colors.slice();
            var list = region.list;
            for (var k = 0; k < list.length; k++) { trial[list[k]] = c; }
            var got = regionOf(trial, size, obs, 0).size;
            if (got > bestGain) { bestGain = got; best = c; }
          }
          if (best < 0) { break; }
          var res = flood(best);
          if (!res || !res.ok) { break; }
          moves++;
          if (res.phase !== 'play') { break; }
        }
        return { moves: moves, state: this.__qa() };
      },
      __qaSkip: function () { if (phase === 'clear') { nextStage(); } return this.__qa(); },
      __qaNext: function () { nextStage(); return this.__qa(); },
      __qaSetStage: function (n) { stage = clamp(Number(n) || 1, 1, STAGE_TOTAL); buildStage(stage); return this.__qa(); },
      __qaSymbols: function (v) { showSymbols = !!v; cacheDirty = true; return showSymbols; },
      __qaOver: function () { movesLeft = 0; if (phase !== 'over') { endRun(false); } return this.__qa(); },
      __qaWin: function () {
        score += 9999;
        endRun(true);
        return this.__qa();
      }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 4. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'neon-flood',
    title: '네온 플러드 필: 컬러 정복',
    name: '네온 플러드 필: 컬러 정복',
    icon: '\uD83C\uDFA8',
    genre: 'puzzle',
    desc: '좌상단 (0,0)에서 시작해 6가지 네온 컬러 팔레트를 탭하며 전체 보드를 단 하나의 색으로 물들이는 전략 컬러 퍼즐(Flood-It). 색을 바꿀 때마다 연결된 영역이 대각선 물결 파동으로 번지며 흡수한 칸만큼 점수를 획득! 한 번에 12칸 이상 대량 흡수하면 🔥 PRISM SURGE FEVER — 점수 2배 + 보너스 턴 +1. 6×6 튜토리얼부터 14×14까지 20개 스테이지, 상위 스테이지에는 고정 블랙 미러 장애물 셀이 등장합니다. 제한 턴은 보드마다 그리디 솔버로 최소 해를 검증해 산정(항상 풀 수 있음), 남은 턴만큼 보너스 점수, 턴 소진 시 게임 오버. 현재 색 버튼은 NOW로 비활성 표시되고 각 색에 심볼(●▲■◆★✚)을 켜고 끌 수 있습니다.',
    accents: ['#ff5cae', '#5ee7ff'],
    keywords: '플러드필 플러드잇 flood it 컬러 정복 색칠 퍼즐 영역 흡수 네온 20스테이지 프리즘 피버 4인 동시대전 릴레이 flood fill color puzzle neon',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
