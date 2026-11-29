/* ============================================================
   ♟️ 네온 오델로 Pro: AI 전략 보드 — GameLand 모듈 (v2.1)
   8×8 · 3D 스케일X 플립 애니메이션 · 연쇄 네온 파티클
   AI 3단계(휴리스틱 · 알파-베타 3수 · 프로 코너가중+가동성 미니맥스)
   2인 로컬 · 선공/후공 선택 · 무르기 · 힌트 · 자동 패스
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var N = 8;
  var EMPTY = 0, CYAN = 1, PINK = 2;   // CYAN = 시안(흑/선공), PINK = 핑크(백/후공)
  var DX = [1, 1, 1, 0, 0, -1, -1, -1];
  var DY = [-1, 0, 1, -1, 1, -1, 0, 1];
  var ALPHA = 'ABCDEFGH';

  /* 위치 가중치 — 코너 100 · X스퀘어 -25 · C스퀘어 -12 · 에지 +8~10 */
  var POS = [
    100, -12, 10, 8, 8, 10, -12, 100,
    -12, -25, -2, -2, -2, -2, -25, -12,
    10, -2, 4, 1, 1, 4, -2, 10,
    8, -2, 1, 0, 0, 1, -2, 8,
    8, -2, 1, 0, 0, 1, -2, 8,
    10, -2, 4, 1, 1, 4, -2, 10,
    -12, -25, -2, -2, -2, -2, -25, -12,
    100, -12, 10, 8, 8, 10, -12, 100
  ];

  function other(c) { return c === CYAN ? PINK : CYAN; }
  function inB(x, y) { return x >= 0 && x < N && y >= 0 && y < N; }
  function cellCh(x, y) { return ALPHA.charAt(x) + (y + 1); }

  /* ---------- 규칙 엔진 ---------- */
  function flipsFor(bd, x, y, c) {
    if (!inB(x, y) || bd[y * N + x] !== EMPTY) return null;
    var opp = other(c), out = null;
    for (var d = 0; d < 8; d++) {
      var dx = DX[d], dy = DY[d], cx = x + dx, cy = y + dy, line = null;
      while (inB(cx, cy) && bd[cy * N + cx] === opp) {
        if (!line) line = [];
        line.push(cy * N + cx);
        cx += dx; cy += dy;
      }
      if (line && inB(cx, cy) && bd[cy * N + cx] === c) {
        out = out ? out.concat(line) : line;
      }
    }
    return out;
  }

  function anyFlip(bd, x, y, c) {
    if (bd[y * N + x] !== EMPTY) return false;
    var opp = other(c);
    for (var d = 0; d < 8; d++) {
      var dx = DX[d], dy = DY[d], cx = x + dx, cy = y + dy, n = 0;
      while (inB(cx, cy) && bd[cy * N + cx] === opp) { n++; cx += dx; cy += dy; }
      if (n && inB(cx, cy) && bd[cy * N + cx] === c) return true;
    }
    return false;
  }

  function legalMoves(bd, c) {
    var out = [];
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        var i = y * N + x;
        if (bd[i] !== EMPTY) continue;
        var list = flipsFor(bd, x, y, c);
        if (list) out.push({ i: i, x: x, y: y, n: list.length, list: list });
      }
    }
    return out;
  }

  function hasMove(bd, c) {
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      if (bd[y * N + x] === EMPTY && anyFlip(bd, x, y, c)) return true;
    }
    return false;
  }

  function countMoves(bd, c, cap) {
    var n = 0;
    cap = cap || 12;
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      if (bd[y * N + x] === EMPTY && anyFlip(bd, x, y, c)) {
        n++;
        if (n >= cap) return n;
      }
    }
    return n;
  }

  function counts(bd) {
    var b = 0, w = 0, e = 0;
    for (var i = 0; i < 64; i++) {
      var v = bd[i];
      if (v === EMPTY) e++;
      else if (v === CYAN) b++;
      else w++;
    }
    return { cyan: b, pink: w, empty: e };
  }

  function applyRaw(bd, x, y, c, list) {
    bd[y * N + x] = c;
    for (var k = 0; k < list.length; k++) bd[list[k]] = c;
  }

  function initBoard() {
    var bd = new Int8Array(64);
    bd[3 * 8 + 3] = PINK; bd[4 * 8 + 4] = PINK;
    bd[3 * 8 + 4] = CYAN; bd[4 * 8 + 3] = CYAN;
    return bd;
  }

  /* ---------- AI ---------- */
  var NODES = 0, DEADLINE = 0, ABORT = false;

  function evalBoard(bd, c) {
    var opp = other(c), pos = 0, stones = 0, empty = 0;
    for (var i = 0; i < 64; i++) {
      var v = bd[i];
      if (v === EMPTY) { empty++; continue; }
      if (v === c) { stones++; pos += POS[i]; }
      else { stones--; pos -= POS[i]; }
    }
    var mob = countMoves(bd, c, 10) - countMoves(bd, opp, 10);
    var mobW = empty > 40 ? 14 : (empty > 18 ? 9 : 2);
    var discW = empty > 40 ? 0.2 : (empty > 18 ? 0.7 : 2.4);
    return pos + mob * mobW + stones * discW;
  }

  function terminalScore(bd, c) {
    var k = counts(bd);
    var diff = (c === CYAN ? k.cyan - k.pink : k.pink - k.cyan);
    return diff * 10000 + (diff > 0 ? 1200 : 0);
  }

  function orderMoves(ms) {
    for (var k = 0; k < ms.length; k++) {
      var m = ms[k];
      m.ord = POS[m.i] * 3 + m.n * 5 + (m.n > 3 ? 4 : 0);
    }
    ms.sort(function (a, b) { return b.ord - a.ord; });
    return ms;
  }

  function negamax(bd, c, depth, alpha, beta, passed) {
    NODES++;
    if ((NODES & 127) === 0 && U.now() > DEADLINE) { ABORT = true; return 0; }
    if (depth <= 0) return evalBoard(bd, c);
    var moves = legalMoves(bd, c);
    if (!moves.length) {
      if (passed) return terminalScore(bd, c);
      return -negamax(bd, other(c), depth, -beta, -alpha, true);
    }
    orderMoves(moves);
    var best = -1e9;
    for (var k = 0; k < moves.length; k++) {
      var m = moves[k], nb = bd.slice();
      applyRaw(nb, m.x, m.y, c, m.list);
      var v = -negamax(nb, other(c), depth - 1, -beta, -alpha, false);
      if (ABORT) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  function searchRoot(bd, c, maxDepth, budget) {
    var t0 = U.now();
    DEADLINE = t0 + (budget || 90);
    ABORT = false; NODES = 0;
    var root = legalMoves(bd, c);
    if (!root.length) return { move: null, score: 0, depth: 0, nodes: 0, ms: 0 };
    orderMoves(root);
    var best = root[0], bestScore = 0, done = 0;
    for (var d = 1; d <= maxDepth; d++) {
      var lb = null, ls = -1e9, alpha = -1e9, scores = [];
      for (var k = 0; k < root.length; k++) {
        var m = root[k], nb = bd.slice();
        applyRaw(nb, m.x, m.y, c, m.list);
        var v = -negamax(nb, other(c), d - 1, -1e9, -alpha, false);
        if (ABORT) break;
        scores.push({ m: m, v: v });
        if (v > ls) { ls = v; lb = m; }
        if (v > alpha) alpha = v;
      }
      if (ABORT || !lb) break;
      best = lb; bestScore = ls; done = d;
      // 다음 깊이를 위해 루트 수 순서를 점수순으로 갱신(가지치기 효율)
      if (scores.length === root.length) {
        scores.sort(function (a, b) { return b.v - a.v; });
        root = scores.map(function (s) { return s.m; });
      }
      if (U.now() - t0 > (budget || 90) * 0.55) break;
    }
    return {
      move: { x: best.x, y: best.y, n: best.n, i: best.i },
      score: bestScore, depth: done, nodes: NODES, ms: Math.round(U.now() - t0)
    };
  }

  function easyPick(bd, c) {
    var ms = legalMoves(bd, c);
    if (!ms.length) return null;
    var total = 0, w = [];
    for (var k = 0; k < ms.length; k++) {
      var s = 1;
      var p = POS[ms[k].i];
      if (p >= 100) s = 7;
      else if (p === -25) s = 0.25;
      else if (p === -12) s = 0.6;
      else if (p >= 8) s = 2.2;
      w.push(s); total += s;
    }
    var r = Math.random() * total;
    for (var j = 0; j < ms.length; j++) {
      r -= w[j];
      if (r <= 0) return { x: ms[j].x, y: ms[j].y, n: ms[j].n, i: ms[j].i };
    }
    return { x: ms[0].x, y: ms[0].y, n: ms[0].n, i: ms[0].i };
  }

  function aiPick(bd, c, level) {
    var ms = legalMoves(bd, c);
    if (!ms.length) return null;
    if (level === 'easy') return easyPick(bd, c);
    var empty = counts(bd).empty;
    var depth, budget;
    if (level === 'pro') {
      depth = empty > 44 ? 4 : (empty > 20 ? 5 : Math.min(empty + 1, 13));
      budget = 118;
    } else {
      depth = empty > 44 ? 2 : 3;
      budget = 78;
    }
    var res = searchRoot(bd, c, depth, budget);
    if (!res.move) return easyPick(bd, c);
    // '보통'은 가끔 최선을 놓쳐 사람이 이길 여지를 남긴다
    if (level === 'normal' && Math.random() < 0.14) {
      var sorted = orderMoves(ms.slice());
      var alt = sorted[1 + Math.floor(Math.random() * Math.min(2, sorted.length - 1))];
      if (alt) return { x: alt.x, y: alt.y, n: alt.n, i: alt.i };
    }
    return res.move;
  }

  /* ---------- 사운드 (WebAudio 합성 · 포털 음소거 연동) ---------- */
  var SND = (function () {
    var ctx = null, master = null, last = {};
    function on() { return !!(GL.state && GL.state.sound); }
    function tick() { return U.now(); }
    function gate(k, ms) {
      var n = tick();
      if (last[k] && n - last[k] < ms) return false;
      last[k] = n; return true;
    }
    function ac() {
      if (!on()) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.32;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') { try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
      return ctx;
    }
    function tone(o) {
      if (!on()) return;
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq || 440, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + (o.dur || 0.1));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.1 : o.gain, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.1));
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + (o.dur || 0.1) + 0.02);
    }
    function noise(o) {
      if (!on()) return;
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var len = Math.floor(c.sampleRate * Math.max(0.06, o.dur || 0.12));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1200, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.to), t0 + (o.dur || 0.12));
      f.Q.value = o.q == null ? 0.9 : o.q;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.1 : o.gain, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.12));
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + (o.dur || 0.12) + 0.02);
    }
    return {
      unlock: function () { ac(); },
      place: function () {
        if (!gate('place', 45)) return;
        noise({ freq: 1500, to: 420, dur: 0.09, gain: 0.07, q: 1.4 });
        tone({ freq: 240, to: 120, dur: 0.11, type: 'triangle', gain: 0.09 });
      },
      cascade: function (n) {
        if (!n) return;
        var k = Math.min(n, 12);
        for (var i = 0; i < k; i++) {
          tone({ freq: 760 + i * 78, to: 980 + i * 68, dur: 0.055, type: 'triangle', gain: 0.05, delay: 0.028 + i * 0.034 });
        }
        if (n >= 5) tone({ freq: 1560, to: 2080, dur: 0.16, type: 'sine', gain: 0.05, delay: 0.06 + k * 0.03 });
      },
      pass: function () {
        tone({ freq: 420, to: 300, dur: 0.16, type: 'triangle', gain: 0.08 });
        tone({ freq: 320, to: 210, dur: 0.2, type: 'triangle', gain: 0.075, delay: 0.13 });
      },
      bad: function () {
        if (!gate('bad', 90)) return;
        tone({ freq: 170, to: 110, dur: 0.1, type: 'sawtooth', gain: 0.055 });
      },
      select: function () { if (!gate('sel', 40)) return; tone({ freq: 980, to: 1240, dur: 0.05, type: 'triangle', gain: 0.045 }); },
      hint: function () {
        tone({ freq: 880, dur: 0.08, type: 'sine', gain: 0.06 });
        tone({ freq: 1320, dur: 0.12, type: 'sine', gain: 0.05, delay: 0.07 });
      }
    };
  })();

  /* ---------- 캔버스 헬퍼 ---------- */
  function rr(x, a, b, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    x.beginPath();
    x.moveTo(a + r, b);
    x.arcTo(a + w, b, a + w, b + h, r);
    x.arcTo(a + w, b + h, a, b + h, r);
    x.arcTo(a, b + h, a, b, r);
    x.arcTo(a, b, a + w, b, r);
    x.closePath();
  }

  /* ============================================================
     create()
     ============================================================ */
  function create(root, api) {
    var LS = 'jaeu.gameland.othello.v1';

    var st = {
      bd: initBoard(),
      turn: CYAN,
      over: false,
      winner: 0,
      moves: [],
      history: [],
      passes: 0,
      lastMove: null,
      thinking: false,
      anims: {},
      hint: null,
      hover: { x: -1, y: -1 },
      cursor: { x: 3, y: 2, on: false },
      showHints: true,
      mode: 'ai',
      level: 'normal',
      myColor: CYAN,
      auto: false,
      awarded: false,
      score: 0,
      stats: { wins: 0, losses: 0, draws: 0, best: 0 },
      avail: []
    };

    try {
      var raw = JSON.parse(localStorage.getItem(LS) || '{}');
      if (raw && typeof raw === 'object') {
        st.stats.wins = Math.max(0, raw.wins | 0);
        st.stats.losses = Math.max(0, raw.losses | 0);
        st.stats.draws = Math.max(0, raw.draws | 0);
        st.stats.best = Math.max(0, raw.best | 0);
      }
    } catch (e) { }
    function saveStats() {
      try { localStorage.setItem(LS, JSON.stringify(st.stats)); } catch (e) { }
    }

    /* ---- DOM ---- */
    root.innerHTML =
      '<div class="ot-wrap">' +
        '<div class="ot-hud gm-panel">' +
          '<div class="ot-team is-cyan"><i class="ot-chip"></i><b id="otCyanN">2</b><small>시안</small></div>' +
          '<div class="ot-gauge"><i class="ot-gauge-cyan" id="otGaugeC"></i><i class="ot-gauge-pink" id="otGaugeP"></i>' +
            '<span class="ot-gauge-mid"></span></div>' +
          '<div class="ot-team is-pink"><small>핑크</small><b id="otPinkN">2</b><i class="ot-chip"></i></div>' +
        '</div>' +
        '<div class="ot-turnline">' +
          '<span class="ot-turn" id="otTurn"><i class="ot-turn-dot"></i><b id="otTurnTxt">내 차례</b><em id="otTurnSub">시안</em></span>' +
          '<span class="ot-pills">' +
            '<span class="gm-pill" id="otLevelPill">AI · 보통</span>' +
            '<span class="gm-pill" id="otRecPill">0승 0패</span>' +
          '</span>' +
        '</div>' +
        '<div class="ot-main">' +
          '<div class="ot-board-box">' +
            '<canvas class="ot-canvas" aria-label="네온 오델로 8×8 보드"></canvas>' +
            '<div class="ot-banner" id="otBanner" hidden><b id="otBannerT">패스!</b><span id="otBannerS"></span></div>' +
          '</div>' +
          '<aside class="ot-panel">' +
            '<div class="gm-panel ot-set">' +
              '<div class="ot-set-row"><span>대전</span><div class="gm-seg" data-seg="mode">' +
                '<button class="gm-btn is-on" data-val="ai" type="button">🤖 AI</button>' +
                '<button class="gm-btn" data-val="duo" type="button">👥 2인</button>' +
              '</div></div>' +
              '<div class="ot-set-row" id="otLevelRow"><span>난이도</span><div class="gm-seg" data-seg="level">' +
                '<button class="gm-btn" data-val="easy" type="button">쉬움</button>' +
                '<button class="gm-btn is-on" data-val="normal" type="button">보통</button>' +
                '<button class="gm-btn" data-val="pro" type="button">프로</button>' +
              '</div></div>' +
              '<div class="ot-set-row"><span>내 돌</span><div class="gm-seg" data-seg="color">' +
                '<button class="gm-btn is-on" data-val="cyan" type="button">선공 시안</button>' +
                '<button class="gm-btn" data-val="pink" type="button">후공 핑크</button>' +
              '</div></div>' +
              '<div class="ot-set-row"><span>힌트</span><div class="gm-seg" data-seg="hints">' +
                '<button class="gm-btn is-on" data-val="on" type="button">개수 표시</button>' +
                '<button class="gm-btn" data-val="off" type="button">숨김</button>' +
              '</div></div>' +
            '</div>' +
            '<div class="gm-row ot-actions">' +
              '<button class="gm-btn" id="otUndo" type="button">↩ 무르기</button>' +
              '<button class="gm-btn" id="otHint" type="button">💡 힌트</button>' +
              '<button class="gm-btn gm-btn-primary" id="otNew" type="button">🔄 새 판</button>' +
            '</div>' +
            '<p class="ot-status" id="otStatus">시안(선공)부터 시작해요. 유효 칸을 누르면 돌이 뒤집혀요.</p>' +
          '</aside>' +
        '</div>' +
      '</div>';

    var wrap = root.querySelector('.ot-wrap');
    var mainEl = root.querySelector('.ot-main');
    var panelEl = root.querySelector('.ot-panel');
    var box = root.querySelector('.ot-board-box');
    var cv = root.querySelector('.ot-canvas');
    var ctx = cv.getContext('2d');
    var elCyanN = root.querySelector('#otCyanN');
    var elPinkN = root.querySelector('#otPinkN');
    var elGaugeC = root.querySelector('#otGaugeC');
    var elGaugeP = root.querySelector('#otGaugeP');
    var elTurn = root.querySelector('#otTurn');
    var elTurnTxt = root.querySelector('#otTurnTxt');
    var elTurnSub = root.querySelector('#otTurnSub');
    var elLevelPill = root.querySelector('#otLevelPill');
    var elRecPill = root.querySelector('#otRecPill');
    var elStatus = root.querySelector('#otStatus');
    var elBanner = root.querySelector('#otBanner');
    var elBannerT = root.querySelector('#otBannerT');
    var elBannerS = root.querySelector('#otBannerS');
    var elUndo = root.querySelector('#otUndo');
    var elLevelRow = root.querySelector('#otLevelRow');
    var segs = root.querySelectorAll('.ot-set .gm-seg');

    var S = 0, dpr = 1, pad = 0, cell = 0;
    var bgCache = null;
    var particles = new GL.fx.Particles(320);
    var shaker = new GL.fx.Shaker();
    var aiTimer = null, bannerTimer = null, overTimer = null;
    var alive = true;

    /* ---- 레이아웃 ---- */
    function layout() {
      var rect = box.getBoundingClientRect();
      var size;
      if (window.innerWidth > 860 && mainEl) {
        var mw = (mainEl.clientWidth || window.innerWidth) - (panelEl ? panelEl.offsetWidth : 278) - 14;
        var mh = mainEl.clientHeight || window.innerHeight * 0.7;
        size = Math.floor(Math.min(mw, mh));
      } else {
        size = Math.floor(Math.min(rect.width || (wrap.clientWidth - 14), window.innerHeight * 0.62));
      }
      if (!size || size < 80) size = Math.max(220, Math.floor(Math.min(window.innerWidth - 22, window.innerHeight * 0.52)));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      S = size;
      cv.style.width = size + 'px';
      cv.style.height = size + 'px';
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
      pad = Math.round(size * 0.052);
      cell = (size - pad * 2) / N;
      buildBg();
    }

    function cxy(x, y) {
      return { x: pad + (x + 0.5) * cell, y: pad + (y + 0.5) * cell };
    }

    /* ---- 보드 배경 캐시 ---- */
    function buildBg() {
      if (!S) return;
      var c = document.createElement('canvas');
      c.width = Math.round(S * dpr);
      c.height = Math.round(S * dpr);
      var x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      var W = S;

      var g = x.createLinearGradient(0, 0, W, W);
      g.addColorStop(0, '#0a1226');
      g.addColorStop(0.48, '#070c18');
      g.addColorStop(1, '#0a0820');
      x.fillStyle = g;
      x.fillRect(0, 0, W, W);

      var rg = x.createRadialGradient(W * 0.5, W * 0.34, W * 0.04, W * 0.5, W * 0.5, W * 0.86);
      rg.addColorStop(0, 'rgba(62,231,255,.20)');
      rg.addColorStop(0.5, 'rgba(155,107,255,.12)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg;
      x.fillRect(0, 0, W, W);
      var rg2 = x.createRadialGradient(W * 0.78, W * 0.86, W * 0.02, W * 0.78, W * 0.86, W * 0.6);
      rg2.addColorStop(0, 'rgba(255,86,209,.16)');
      rg2.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg2;
      x.fillRect(0, 0, W, W);

      // 스캔라인
      x.fillStyle = 'rgba(130,220,255,.016)';
      var step = Math.max(3, Math.round(W / 130));
      for (var sy = 0; sy < W; sy += step) x.fillRect(0, sy, W, 1);

      // 보드 판
      x.save();
      rr(x, pad - cell * 0.16, pad - cell * 0.16, cell * N + cell * 0.32, cell * N + cell * 0.32, cell * 0.2);
      x.fillStyle = 'rgba(6,14,28,.55)';
      x.fill();
      x.strokeStyle = 'rgba(120,220,255,.24)';
      x.lineWidth = Math.max(1, W * 0.0022);
      x.shadowColor = 'rgba(62,231,255,.55)';
      x.shadowBlur = W * 0.022;
      x.stroke();
      x.restore();

      // 칸
      for (var cy = 0; cy < N; cy++) {
        for (var cx = 0; cx < N; cx++) {
          var px = pad + cx * cell, py = pad + cy * cell;
          rr(x, px + cell * 0.045, py + cell * 0.045, cell * 0.91, cell * 0.91, cell * 0.16);
          x.fillStyle = 'rgba(255,255,255,.022)';
          x.fill();
          x.strokeStyle = 'rgba(120,200,255,.055)';
          x.lineWidth = 1;
          x.stroke();
        }
      }

      // 격자 네온
      x.save();
      x.shadowColor = 'rgba(62,231,255,.55)';
      x.shadowBlur = Math.max(3, W * 0.008);
      x.strokeStyle = 'rgba(140,232,255,.30)';
      x.lineWidth = Math.max(1, W * 0.0016);
      x.beginPath();
      for (var i = 0; i <= N; i++) {
        var p = pad + i * cell;
        x.moveTo(pad, p); x.lineTo(pad + cell * N, p);
        x.moveTo(p, pad); x.lineTo(p, pad + cell * N);
      }
      x.stroke();
      x.restore();

      // 중앙 마커
      x.fillStyle = 'rgba(170,240,255,.5)';
      [[2, 2], [6, 2], [2, 6], [6, 6]].forEach(function (m) {
        x.beginPath();
        x.arc(pad + m[0] * cell, pad + m[1] * cell, Math.max(1.6, W * 0.006), 0, Math.PI * 2);
        x.fill();
      });

      // 좌표
      x.font = Math.max(7, Math.round(W * 0.019)) + 'px system-ui, -apple-system, sans-serif';
      x.fillStyle = 'rgba(120,196,240,.42)';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      for (var k = 0; k < N; k++) {
        x.fillText(ALPHA.charAt(k), pad + (k + 0.5) * cell, pad * 0.46);
        x.fillText(String(k + 1), pad * 0.44, pad + (k + 0.5) * cell);
      }

      // 코너 브래킷
      x.strokeStyle = 'rgba(62,231,255,.42)';
      x.lineWidth = Math.max(1.5, W * 0.0035);
      var L = cell * 0.42, o = pad - cell * 0.05;
      [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]].forEach(function (b) {
        var ax = b[0] ? pad + cell * N : pad, ay = b[1] ? pad + cell * N : pad;
        x.beginPath();
        x.moveTo(ax + b[2] * o * 0 + b[2] * L, ay);
        x.lineTo(ax, ay);
        x.lineTo(ax, ay + b[3] * L);
        x.stroke();
      });

      // 비네트
      var vg = x.createRadialGradient(W / 2, W / 2, W * 0.3, W / 2, W / 2, W * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.42)');
      x.fillStyle = vg;
      x.fillRect(0, 0, W, W);

      bgCache = c;
    }

    /* ---- 그리기 ---- */
    function drawDisc(x, cx, cy, color, sx, sy, alpha, glow) {
      var r = cell * 0.42;
      x.save();
      x.globalAlpha = alpha;
      // 그림자
      x.fillStyle = 'rgba(0,0,0,.40)';
      x.beginPath();
      x.ellipse(cx + r * 0.05, cy + r * 0.18, Math.max(0.6, r * 0.96 * sx), r * 0.86 * sy, 0, 0, Math.PI * 2);
      x.fill();

      x.translate(cx, cy);
      x.scale(Math.max(0.02, sx), sy);
      var cg = x.createRadialGradient(-r * 0.34, -r * 0.42, r * 0.06, 0, 0, r * 1.04);
      if (color === CYAN) {
        cg.addColorStop(0, '#f0ffff');
        cg.addColorStop(0.26, '#a6f4ff');
        cg.addColorStop(0.66, '#25c2f0');
        cg.addColorStop(1, '#08496b');
      } else {
        cg.addColorStop(0, '#fff4fd');
        cg.addColorStop(0.26, '#ffc0f2');
        cg.addColorStop(0.66, '#ff57d2');
        cg.addColorStop(1, '#66105a');
      }
      x.shadowColor = color === CYAN ? 'rgba(62,231,255,.9)' : 'rgba(255,86,209,.9)';
      x.shadowBlur = cell * 0.4 * glow;
      x.fillStyle = cg;
      x.beginPath();
      x.arc(0, 0, r, 0, Math.PI * 2);
      x.fill();
      x.shadowBlur = 0;

      x.strokeStyle = color === CYAN ? 'rgba(190,250,255,.55)' : 'rgba(255,206,246,.55)';
      x.lineWidth = Math.max(1, r * 0.07);
      x.beginPath();
      x.arc(0, 0, r * 0.94, 0, Math.PI * 2);
      x.stroke();

      x.strokeStyle = 'rgba(255,255,255,.14)';
      x.lineWidth = Math.max(1, r * 0.055);
      x.beginPath();
      x.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      x.stroke();

      // 하이라이트
      x.fillStyle = 'rgba(255,255,255,.30)';
      x.beginPath();
      x.ellipse(-r * 0.3, -r * 0.38, r * 0.3, r * 0.16, -0.6, 0, Math.PI * 2);
      x.fill();
      x.restore();
    }

    function easeOutBack(p) {
      var c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
    }

    function drawBoard(ts) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, S, S);
      if (!S) return;
      var off = shaker.offset();
      ctx.save();
      ctx.translate(off.x, off.y);
      if (bgCache) ctx.drawImage(bgCache, 0, 0, S, S);

      var humanTurn = !st.over && !st.thinking && (st.mode === 'duo' || st.turn === st.myColor);
      var accent = st.turn === CYAN ? '#5ce9ff' : '#ff6ad9';
      var pulse = 0.5 + 0.5 * Math.sin(ts / 380);

      // 마지막 수 표시
      if (st.lastMove) {
        var lm = cxy(st.lastMove.x, st.lastMove.y);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.lineWidth = Math.max(1.2, cell * 0.035);
        ctx.beginPath();
        ctx.arc(lm.x, lm.y, cell * 0.505, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 유효 칸
      if (humanTurn && st.avail.length) {
        for (var k = 0; k < st.avail.length; k++) {
          var m = st.avail[k];
          var c0 = cxy(m.x, m.y);
          var hov = st.hover.x === m.x && st.hover.y === m.y;
          var isHint = st.hint && st.hint.x === m.x && st.hint.y === m.y;
          var r0 = cell * (hov ? 0.365 : 0.32);
          ctx.save();
          ctx.strokeStyle = isHint ? '#ffe27a' : accent;
          ctx.globalAlpha = hov ? 0.96 : (0.34 + pulse * 0.34);
          ctx.lineWidth = Math.max(1.2, cell * (hov ? 0.055 : 0.035));
          ctx.shadowColor = isHint ? 'rgba(255,226,122,.9)' : (st.turn === CYAN ? 'rgba(62,231,255,.85)' : 'rgba(255,86,209,.85)');
          ctx.shadowBlur = cell * 0.26;
          ctx.beginPath();
          ctx.arc(c0.x, c0.y, r0, 0, Math.PI * 2);
          ctx.stroke();
          if (hov) {
            ctx.globalAlpha = 0.14;
            ctx.fillStyle = isHint ? '#ffe27a' : accent;
            ctx.fill();
          }
          ctx.globalAlpha = hov ? 0.95 : 0.55;
          ctx.shadowBlur = 0;
          ctx.fillStyle = isHint ? '#ffe27a' : accent;
          ctx.beginPath();
          ctx.arc(c0.x, c0.y, cell * 0.055, 0, Math.PI * 2);
          ctx.fill();

          if (st.showHints || hov) {
            ctx.globalAlpha = hov ? 1 : 0.7;
            ctx.font = '700 ' + Math.round(cell * 0.24) + 'px system-ui, sans-serif';
            ctx.fillStyle = isHint ? '#ffe9a3' : (st.turn === CYAN ? '#bdf5ff' : '#ffcdf3');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(m.n), c0.x, c0.y + cell * 0.31);
          }
          ctx.restore();
        }
      }

      // 힌트 링
      if (st.hint && humanTurn) {
        var hc = cxy(st.hint.x, st.hint.y);
        var spin = (ts / 700) % 1;
        ctx.save();
        ctx.translate(hc.x, hc.y);
        ctx.rotate(spin * Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,226,122,.85)';
        ctx.lineWidth = Math.max(1.4, cell * 0.04);
        ctx.setLineDash([cell * 0.16, cell * 0.12]);
        ctx.beginPath();
        ctx.arc(0, 0, cell * 0.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 돌
      for (var i = 0; i < 64; i++) {
        var v = st.bd[i];
        var anim = st.anims[i];
        var x0 = i % N, y0 = (i - x0) / N;
        var cp = cxy(x0, y0);
        if (anim) {
          var p = (ts - anim.t0) / anim.dur;
          if (anim.kind === 'place') {
            if (p < 0) continue;
            if (p >= 1) { delete st.anims[i]; }
            var pp = Math.max(0, Math.min(1, p));
            var sc = easeOutBack(pp);
            drawDisc(ctx, cp.x, cp.y, v, sc, sc, Math.min(1, pp * 1.6 + 0.15), 1);
            // 충격 링
            if (pp < 0.75) {
              ctx.save();
              ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - pp / 0.75)).toFixed(3) + ')';
              ctx.lineWidth = Math.max(1, cell * 0.05);
              ctx.beginPath();
              ctx.arc(cp.x, cp.y, cell * (0.42 + pp * 0.34), 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
          } else {
            // flip: 3D 스케일X
            if (p < 0) {
              drawDisc(ctx, cp.x, cp.y, anim.from, 1, 1, 1, 0.85);
            } else if (p >= 1) {
              delete st.anims[i];
              drawDisc(ctx, cp.x, cp.y, anim.to, 1, 1, 1, 1);
            } else {
              var q = p;
              var sx = Math.abs(Math.cos(Math.PI * q));
              var sy2 = 0.9 + 0.1 * sx;
              var lift = -Math.sin(Math.PI * q) * cell * 0.20;
              var col = q < 0.5 ? anim.from : anim.to;
              drawDisc(ctx, cp.x, cp.y + lift, col, Math.max(0.03, sx), sy2, 1, 1 + 0.6 * Math.sin(Math.PI * q));
              if (!anim.hit && q >= 0.5) {
                anim.hit = true;
                particles.burst(cp.x, cp.y, 9, {
                  colors: anim.to === CYAN ? ['#bff8ff', '#5ce9ff', '#2bb6ef'] : ['#ffd9f8', '#ff6ad9', '#d63fb0'],
                  speedMin: 20, speedMax: 120, ttl: 0.45, size: Math.max(1.6, cell * 0.055), grav: 30, drag: 0.88
                });
              }
            }
          }
        } else if (v !== EMPTY) {
          drawDisc(ctx, cp.x, cp.y, v, 1, 1, 1, 1);
        }
      }

      // 키보드 커서
      if (st.cursor.on && humanTurn) {
        var ck = cxy(st.cursor.x, st.cursor.y);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,.85)';
        ctx.lineWidth = Math.max(1.2, cell * 0.035);
        ctx.setLineDash([cell * 0.18, cell * 0.1]);
        ctx.strokeRect(ck.x - cell * 0.46, ck.y - cell * 0.46, cell * 0.92, cell * 0.92);
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 파티클
      particles.draw(ctx);

      ctx.restore();
    }

    /* ---- HUD ---- */
    function recText() {
      var s = st.stats;
      return s.wins + '승 ' + s.losses + '패' + (s.draws ? ' ' + s.draws + '무' : '');
    }

    function updateHud() {
      var k = counts(st.bd);
      elCyanN.textContent = k.cyan;
      elPinkN.textContent = k.pink;
      var tot = Math.max(1, k.cyan + k.pink);
      elGaugeC.style.width = (k.cyan / tot * 100) + '%';
      elGaugeP.style.width = (k.pink / tot * 100) + '%';

      var isCyan = st.turn === CYAN;
      elTurn.classList.toggle('is-cyan', isCyan);
      elTurn.classList.toggle('is-pink', !isCyan);
      var mine = st.mode === 'ai' && st.turn === st.myColor;
      var who = isCyan ? '시안' : '핑크';
      var lbl;
      if (st.over) lbl = st.winner ? '대국 종료' : '무승부';
      else if (st.thinking) lbl = 'AI 생각 중';
      else if (st.mode === 'duo') lbl = who + ' 차례';
      else lbl = mine ? '내 차례' : 'AI 차례';
      elTurnTxt.textContent = lbl;
      elTurnSub.textContent = st.mode === 'ai' ? (mine ? who + ' · 나' : who + ' · AI') : who;

      elLevelPill.textContent = st.mode === 'duo' ? '2인 로컬' : 'AI · ' + (st.level === 'easy' ? '쉬움' : (st.level === 'pro' ? '프로' : '보통'));
      elRecPill.textContent = recText();
      elUndo.disabled = st.over || !st.history.length;
      elLevelRow.classList.toggle('is-off', st.mode === 'duo');

      st.avail = (!st.over && !st.thinking && (st.mode === 'duo' || st.turn === st.myColor)) ? legalMoves(st.bd, st.turn) : [];
    }

    function setStatus(msg) {
      elStatus.textContent = msg;
      elStatus.classList.remove('is-pop');
      void elStatus.offsetWidth;
      elStatus.classList.add('is-pop');
    }

    function showBanner(title, sub, ms) {
      elBannerT.textContent = title;
      elBannerS.textContent = sub || '';
      elBanner.hidden = false;
      elBanner.classList.remove('is-on');
      void elBanner.offsetWidth;
      elBanner.classList.add('is-on');
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(function () {
        elBanner.classList.remove('is-on');
        bannerTimer = setTimeout(function () { elBanner.hidden = true; bannerTimer = null; }, 260);
      }, ms || 1700);
    }

    /* ---- 게임 흐름 ---- */
    function snapshot() {
      st.history.push({
        bd: st.bd.slice(),
        turn: st.turn,
        moves: st.moves.length,
        lastMove: st.lastMove,
        passes: st.passes
      });
      if (st.history.length > 120) st.history.shift();
    }

    function newGame() {
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      if (overTimer) { clearTimeout(overTimer); overTimer = null; }
      removeOverlay();
      st.bd = initBoard();
      st.turn = CYAN;
      st.over = false;
      st.winner = 0;
      st.moves = [];
      st.history = [];
      st.passes = 0;
      st.lastMove = null;
      st.thinking = false;
      st.anims = {};
      st.hint = null;
      st.hover = { x: -1, y: -1 };
      st.awarded = false;
      st.score = 0;
      particles.clear();
      updateHud();
      api.addPlay();
      setStatus(st.mode === 'ai'
        ? (st.myColor === CYAN ? '시안(선공)부터 시작해요. 유효 칸을 누르면 돌이 뒤집혀요.' : '핑크(후공)를 골랐어요. AI 시안이 먼저 둡니다.')
        : '2인 로컬 대전 — 시안부터 번갈아 두세요.');
      if (st.mode === 'ai' && st.turn !== st.myColor) scheduleAi();
    }

    function aiColor() { return other(st.myColor); }

    function scheduleAi() {
      if (st.auto || st.over) return;
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      st.thinking = true;
      updateHud();
      var delay = st.level === 'pro' ? 300 : 360;
      aiTimer = setTimeout(function () {
        aiTimer = null;
        if (!alive || st.over) return;
        var mv = aiPick(st.bd, st.turn, st.level);
        st.thinking = false;
        if (!mv) { updateHud(); endGame(); return; }
        applyMove(mv.x, mv.y, st.turn);
      }, delay + Math.random() * 120);
    }

    function applyMove(x, y, c) {
      if (st.over) return false;
      var list = flipsFor(st.bd, x, y, c);
      if (!list) return false;

      snapshot();
      st.hint = null;
      st.hover = { x: -1, y: -1 };

      // 애니메이션
      var now = U.now();
      var i = y * N + x;
      st.anims[i] = { kind: 'place', t0: now, dur: 230 };
      // 뒤집히는 돌: 놓은 칸에서 가까운 순서대로
      var sorted = list.slice().sort(function (a, b) {
        var ax = a % N, ay = (a - ax) / N, bx = b % N, by = (b - bx) / N;
        var da = Math.max(Math.abs(ax - x), Math.abs(ay - y));
        var db = Math.max(Math.abs(bx - x), Math.abs(by - y));
        return da - db;
      });
      for (var k = 0; k < sorted.length; k++) {
        var idx = sorted[k];
        var delay = Math.min(k, 7) * 36 + 90;
        st.anims[idx] = { kind: 'flip', t0: now + delay, dur: 290, from: c === CYAN ? PINK : CYAN, to: c, hit: false };
      }

      st.bd[i] = c;
      for (var j = 0; j < list.length; j++) st.bd[list[j]] = c;
      st.moves.push({ x: x, y: y, c: c, flips: list.length, at: now });
      st.lastMove = { x: x, y: y, c: c };

      var cp = cxy(x, y);
      SND.place();
      SND.cascade(list.length);
      if (POS[i] >= 100) api.sfx.power();
      else if (list.length >= 4) api.sfx.combo();
      shaker.add(Math.min(6, 2 + list.length * 0.35), 0.16);
      particles.burst(cp.x, cp.y, 12 + Math.min(16, list.length * 2), {
        colors: c === CYAN ? ['#d8fbff', '#5ce9ff', '#2bb6ef'] : ['#ffe6fa', '#ff6ad9', '#d63fb0'],
        speedMin: 30, speedMax: 170, ttl: 0.55, size: Math.max(2, cell * 0.07), grav: 90, drag: 0.9
      });
      particles.ring(cp.x, cp.y, cell * 0.2, cell * 0.72, c === CYAN ? 'rgba(98,235,255,.7)' : 'rgba(255,120,220,.7)', 0.42, Math.max(1.5, cell * 0.05));

      advance(c);
      return true;
    }

    function advance(mover) {
      var k = counts(st.bd);
      if (k.empty === 0) { updateHud(); endGame(); return; }
      var nxt = other(mover);
      if (hasMove(st.bd, nxt)) {
        st.turn = nxt;
      } else if (hasMove(st.bd, mover)) {
        st.passes++;
        st.turn = mover;
        showBanner('패스!', (nxt === CYAN ? '시안은' : '핑크는') + ' 둘 곳이 없어 한 번 건너뜁니다', 1800);
        SND.pass();
      } else {
        updateHud();
        endGame();
        return;
      }
      updateHud();
      if (!st.over && st.mode === 'ai' && st.turn === aiColor()) scheduleAi();
      else if (!st.over && st.mode === 'ai' && st.turn === st.myColor) {
        var mine = st.avail.length;
        setStatus(mine ? '내 차례 — 유효 칸 ' + mine + '곳. 게이지 바에서 돌 수를 확인하세요.' : '내 차례');
      }
    }

    function endGame() {
      if (st.over) return;
      st.over = true;
      st.thinking = false;
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      var k = counts(st.bd);
      st.winner = k.cyan === k.pink ? 0 : (k.cyan > k.pink ? CYAN : PINK);

      var my, opp;
      if (st.mode === 'ai') { my = st.myColor === CYAN ? k.cyan : k.pink; opp = st.myColor === CYAN ? k.pink : k.cyan; }
      else { my = Math.max(k.cyan, k.pink); opp = Math.min(k.cyan, k.pink); }

      var won = st.mode === 'ai' ? (st.winner === st.myColor) : true;
      var diff = my - opp;
      var dBonus = st.level === 'easy' ? 0 : (st.level === 'normal' ? 60 : 150);
      var score;
      if (st.mode === 'duo') score = my * 20 + Math.abs(diff) * 10 + 40;
      else if (st.winner === 0) score = my * 20 + 30;
      else if (won) score = my * 20 + diff * 10 + dBonus;
      else score = my * 8;
      st.score = score;

      updateHud();

      if (!st.awarded) {
        st.awarded = true;
        if (st.mode === 'ai') {
          if (st.winner === 0) { st.stats.draws++; api.addCoins(8, '네온 오델로 Pro 무승부'); }
          else if (won) {
            st.stats.wins++;
            var coins = Math.min(40, 14 + Math.round(Math.max(0, diff) / 2) + (st.level === 'easy' ? 0 : (st.level === 'normal' ? 8 : 16)));
            api.addCoins(coins, '네온 오델로 Pro 승리');
          } else {
            st.stats.losses++;
            api.addCoins(Math.min(9, 3 + Math.round(my / 5)), '네온 오델로 Pro 참가');
          }
          if (st.mode === 'ai' && st.winner === st.myColor) {
            var better = api.setBest(score);
            if (better) { st.stats.best = Math.max(st.stats.best, score); }
          }
        } else {
          api.addCoins(14, '네온 오델로 Pro 2인 대전');
          if (my > 0) { api.setBest(score); }
        }
        saveStats();
      }

      var winSide = st.winner === CYAN ? '시안' : '핑크';
      if (st.mode === 'ai') {
        if (st.winner === 0) { api.sfx.lose(); setStatus('무승부 — ' + k.cyan + ' : ' + k.pink); }
        else if (st.winner === st.myColor) { api.sfx.win(); setStatus('승리! ' + k.cyan + ' : ' + k.pink + ' · ' + score + '점'); }
        else { api.sfx.lose(); setStatus('패배 — ' + k.cyan + ' : ' + k.pink); }
      } else {
        api.sfx.win();
        setStatus((st.winner ? winSide + ' 승리!' : '무승부') + ' · ' + k.cyan + ' : ' + k.pink);
      }

      if (st.winner) {
        for (var i = 0; i < 64; i++) {
          if (st.bd[i] !== st.winner) continue;
          var x0 = i % N, y0 = (i - x0) / N;
          var cp = cxy(x0, y0);
          particles.burst(cp.x, cp.y, 4, {
            colors: st.winner === CYAN ? ['#bff8ff', '#5ce9ff'] : ['#ffd9f8', '#ff6ad9'],
            speedMin: 20, speedMax: 90, ttl: 0.7, size: Math.max(1.5, cell * 0.045), grav: 20, drag: 0.9
          });
        }
        shaker.add(7, 0.34);
      }

      overTimer = setTimeout(showResult, 980);
    }

    /* ---- 결과 카드 ---- */
    function removeOverlay() {
      var o = root.querySelector('.gm-overlay');
      if (o && o.parentNode) o.parentNode.removeChild(o);
    }

    function showResult() {
      if (!st.over) return;
      removeOverlay();
      var k = counts(st.bd);
      var my = st.mode === 'ai' ? (st.myColor === CYAN ? k.cyan : k.pink) : Math.max(k.cyan, k.pink);
      var opp = st.mode === 'ai' ? (st.myColor === CYAN ? k.pink : k.cyan) : Math.min(k.cyan, k.pink);
      var won = st.mode === 'ai' ? st.winner === st.myColor : true;
      var title, emoji, sub;
      if (st.mode === 'ai') {
        if (st.winner === 0) { title = '무승부'; emoji = '🤝'; sub = '시안 ' + k.cyan + ' : ' + k.pink + ' — 완벽한 균형!'; }
        else if (won) { title = '승리!'; emoji = '🏆'; sub = '시안 ' + k.cyan + ' : ' + k.pink + ' · ' + (my - opp) + '개 차이로 이겼어요'; }
        else { title = '패배'; emoji = '💠'; sub = '시안 ' + k.cyan + ' : ' + k.pink + ' — 코너를 노려 다시 도전!'; }
      } else {
        title = st.winner ? (st.winner === CYAN ? '시안 승리!' : '핑크 승리!') : '무승부';
        emoji = st.winner ? '🏆' : '🤝';
        sub = '시안 ' + k.cyan + ' : ' + k.pink + ' · 2인 로컬 대전';
      }
      var coins = '';
      if (st.mode === 'ai' && st.winner === st.myColor) {
        coins = '<p class="ot-result-note">🪙 ' + Math.min(40, 14 + Math.round(Math.max(0, my - opp) / 2) + (st.level === 'easy' ? 0 : (st.level === 'normal' ? 8 : 16))) + ' 코인 · 최고 기록 갱신은 자동 저장</p>';
      }
      var o = document.createElement('div');
      o.className = 'gm-overlay ot-result';
      o.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + emoji + '</span>' +
          '<h3 class="gm-result-title">' + title + '</h3>' +
          '<p class="gm-result-sub">' + sub + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>내 돌</small><b>' + my + '</b></div>' +
            '<div class="gm-result-cell"><small>상대 돌</small><b>' + opp + '</b></div>' +
            '<div class="gm-result-cell"><small>점수</small><b>' + st.score + '</b></div>' +
          '</div>' +
          coins +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="otAgain" type="button">🔄 다시 하기</button>' +
            '<button class="gm-btn" id="otHome" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      root.appendChild(o);
      var ag = o.querySelector('#otAgain'), hm = o.querySelector('#otHome');
      if (ag) ag.addEventListener('click', function () { api.sfx.tap(); newGame(); });
      if (hm) hm.addEventListener('click', function () { api.sfx.tap(); api.back(); });
    }

    /* ---- 무르기 · 힌트 ---- */
    function undo() {
      if (st.over) { setStatus('판이 끝났어요. 새 판으로 다시 도전!'); SND.bad(); return; }
      if (st.thinking) { if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; } st.thinking = false; }
      if (!st.history.length) { setStatus('무를 수가 없어요 — 아직 둔 수가 없습니다.'); SND.bad(); return; }
      var target = -1;
      for (var i = st.history.length - 1; i >= 0; i--) {
        if (st.mode === 'duo' || st.history[i].turn === st.myColor) { target = i; break; }
      }
      if (target < 0) { SND.bad(); return; }
      var s = st.history[target];
      st.bd = s.bd.slice();
      st.turn = s.turn;
      st.moves.length = s.moves;
      st.history.length = target;
      st.lastMove = s.lastMove;
      st.passes = s.passes;
      st.anims = {};
      st.hint = null;
      st.over = false;
      st.winner = 0;
      st.awarded = false;
      particles.clear();
      removeOverlay();
      updateHud();
      SND.select();
      shaker.add(2, 0.12);
      setStatus('무르기 완료 — ' + (st.turn === CYAN ? '시안' : '핑크') + ' 차례로 돌아왔습니다.');
      if (st.mode === 'ai' && st.turn === aiColor()) scheduleAi();
    }

    function hint() {
      if (st.over) return;
      if (st.mode === 'ai' && st.turn !== st.myColor) { setStatus('AI 차례예요. 잠시만 기다려 주세요.'); return; }
      var mv = aiPick(st.bd, st.turn, 'normal');
      if (!mv) { setStatus('둘 곳이 없어요 — 자동으로 패스됩니다.'); return; }
      st.hint = { x: mv.x, y: mv.y, n: mv.n };
      SND.hint();
      setStatus('💡 힌트: ' + cellCh(mv.x, mv.y) + ' — ' + mv.n + '개 뒤집힙니다.');
    }

    /* ---- 입력 ---- */
    function cellAt(clientX, clientY) {
      var r = cv.getBoundingClientRect();
      if (!r.width || !S) return null;
      var px = (clientX - r.left) / r.width * S;
      var py = (clientY - r.top) / r.height * S;
      var x = Math.floor((px - pad) / cell);
      var y = Math.floor((py - pad) / cell);
      if (!inB(x, y)) return null;
      return { x: x, y: y };
    }

    function humanCanAct() {
      return !st.over && !st.thinking && (st.mode === 'duo' || st.turn === st.myColor);
    }

    function onPointerMove(e) {
      var c = cellAt(e.clientX, e.clientY);
      if (c) { st.hover = c; }
      else if (st.hover.x >= 0) st.hover = { x: -1, y: -1 };
    }

    function onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var c = cellAt(e.clientX, e.clientY);
      if (!c) return;
      st.hover = c;
      st.cursor = { x: c.x, y: c.y, on: false };
      if (!humanCanAct()) {
        if (!st.over) SND.bad();
        return;
      }
      var list = flipsFor(st.bd, c.x, c.y, st.turn);
      if (!list) {
        SND.bad();
        setStatus('거기엔 둘 수 없어요 — 유효 칸(네온 링)을 눌러 주세요.');
        var cp = cxy(c.x, c.y);
        particles.burst(cp.x, cp.y, 6, {
          colors: ['#ff7f96', '#ff9f5a'], speedMin: 20, speedMax: 80, ttl: 0.35, size: 2, grav: 60
        });
        return;
      }
      SND.select();
      applyMove(c.x, c.y, st.turn);
    }

    function onKey(e) {
      var t = e.target;
      if (t && t.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (t && t.isContentEditable) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault();
        var cur = st.cursor;
        st.cursor = {
          x: U.clamp(cur.x + (k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0), 0, 7),
          y: U.clamp(cur.y + (k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0), 0, 7),
          on: true
        };
        st.hover = { x: st.cursor.x, y: st.cursor.y };
        SND.select();
        return;
      }
      if (!humanCanAct()) {
        if (k === 'n' || k === 'N') { newGame(); }
        return;
      }
      if (k === 'Enter' || k === ' ') {
        e.preventDefault();
        var c = st.hover.x >= 0 ? st.hover : st.cursor;
        if (flipsFor(st.bd, c.x, c.y, st.turn)) applyMove(c.x, c.y, st.turn);
        else SND.bad();
      } else if (k === 'u' || k === 'U') { undo(); }
      else if (k === 'h' || k === 'H' || k === '?') { hint(); }
      else if (k === 'n' || k === 'N') { newGame(); }
      else if (k === 'Escape') { st.cursor.on = false; }
    }

    /* ---- 세그먼트 ---- */
    function selectSeg(seg, val) {
      var bs = seg.querySelectorAll('.gm-btn');
      for (var i = 0; i < bs.length; i++) {
        bs[i].classList.toggle('is-on', bs[i].dataset.val === val);
      }
    }

    function onSegClick(e) {
      var b = e.target.closest ? e.target.closest('.gm-btn') : null;
      if (!b || !b.dataset.val) return;
      var seg = b.parentNode;
      var key = seg.dataset.seg;
      var val = b.dataset.val;
      selectSeg(seg, val);
      SND.select();
      if (key === 'mode') {
        st.mode = val;
        if (val === 'duo') st.myColor = CYAN;
        selectSeg(root.querySelector('[data-seg="color"]'), st.myColor === CYAN ? 'cyan' : 'pink');
        newGame();
      } else if (key === 'level') {
        st.level = val;
        newGame();
      } else if (key === 'color') {
        st.myColor = val === 'pink' ? PINK : CYAN;
        if (st.mode === 'duo') { st.myColor = CYAN; selectSeg(seg, 'cyan'); }
        newGame();
      } else if (key === 'hints') {
        st.showHints = val === 'on';
        setStatus(st.showHints ? '유효 칸에 뒤집힐 돌 개수를 표시합니다.' : '유효 칸 개수 표시를 숨겼습니다.');
      }
    }

    var segClickBound = function (e) { onSegClick(e); };
    for (var si = 0; si < segs.length; si++) segs[si].addEventListener('click', segClickBound);
    root.querySelector('#otUndo').addEventListener('click', function () { api.sfx.tap(); undo(); });
    root.querySelector('#otHint').addEventListener('click', function () { api.sfx.tap(); hint(); });
    root.querySelector('#otNew').addEventListener('click', function () { api.sfx.tap(); newGame(); });

    cv.addEventListener('pointermove', onPointerMove);
    cv.addEventListener('pointerdown', onPointerDown);
    cv.addEventListener('pointerleave', function () { st.hover = { x: -1, y: -1 }; });
    window.addEventListener('keydown', onKey);

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(box);
    }
    window.addEventListener('resize', layout);

    /* ---- 루프 ---- */
    var raf = 0, lastT = 0;
    function loop(ts) {
      if (!alive) return;
      var dt = lastT ? Math.min(0.05, (ts - lastT) / 1000) : 0.016;
      if (lastT && ts - lastT < 5) { raf = requestAnimationFrame(loop); return; }
      lastT = ts;
      shaker.update(dt);
      particles.update(dt);
      drawBoard(ts);
      raf = requestAnimationFrame(loop);
    }

    layout();
    newGame();
    raf = requestAnimationFrame(loop);

    /* ---- 반환 ---- */
    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (aiTimer) clearTimeout(aiTimer);
        if (bannerTimer) clearTimeout(bannerTimer);
        if (overTimer) clearTimeout(overTimer);
        if (ro) ro.disconnect();
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', layout);
        cv.removeEventListener('pointermove', onPointerMove);
        cv.removeEventListener('pointerdown', onPointerDown);
        particles.clear();
        root.textContent = '';
      },
      pause: function () { },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          var k = counts(st.bd);
          return {
            mode: st.mode, level: st.level, myColor: st.myColor,
            turn: st.turn, over: st.over, winner: st.winner, thinking: st.thinking,
            cyan: k.cyan, pink: k.pink, empty: k.empty,
            moves: st.moves.length, passes: st.passes, score: st.score,
            avail: st.avail.map(function (m) { return { x: m.x, y: m.y, n: m.n }; }),
            hint: st.hint ? { x: st.hint.x, y: st.hint.y, n: st.hint.n } : null,
            showHints: st.showHints, anims: Object.keys(st.anims).length,
            stats: { wins: st.stats.wins, losses: st.stats.losses, draws: st.stats.draws },
            overlay: !!root.querySelector('.gm-overlay'),
            banner: elBanner.hidden ? '' : elBannerT.textContent + ' ' + elBannerS.textContent,
            size: S, cell: Math.round(cell), dpr: dpr
          };
        },
        board: function () { return Array.prototype.slice.call(st.bd); },
        counts: function () { return counts(st.bd); },
        validMoves: function () { return legalMoves(st.bd, st.turn).map(function (m) { return { x: m.x, y: m.y, n: m.n }; }); },
        flips: function (x, y, c) { var l = flipsFor(st.bd, x, y, c || st.turn); return l ? l.length : null; },
        place: function (x, y) { return applyMove(x, y, st.turn); },
        cellCenter: function (x, y) {
          var r = cv.getBoundingClientRect();
          return { x: r.left + cxy(x, y).x / S * r.width, y: r.top + cxy(x, y).y / S * r.height };
        },
        geom: function () { return { S: S, pad: pad, cell: cell, dpr: dpr }; },
        aiNow: function () {
          if (st.over || st.thinking) return null;
          if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
          st.thinking = false;
          var mv = aiPick(st.bd, st.turn, st.level);
          if (!mv) return null;
          applyMove(mv.x, mv.y, st.turn);
          return mv;
        },
        aiPick: function (level, c) { return aiPick(st.bd, c || st.turn, level || st.level); },
        autoPlay: function (level, maxPlies) {
          st.auto = true;
          var guard = 0, lim = maxPlies || 90;
          while (!st.over && guard++ < lim) {
            var mv = aiPick(st.bd, st.turn, level || 'normal');
            if (!mv) break;
            applyMove(mv.x, mv.y, st.turn);
          }
          st.auto = false;
          if (!st.over) endGame();
          return this.state();
        },
        undo: undo,
        hint: function () { hint(); return st.hint; },
        newGame: newGame,
        set: function (k, v) {
          if (k === 'mode') { st.mode = v; selectSeg(root.querySelector('[data-seg="mode"]'), v); }
          else if (k === 'level') { st.level = v; selectSeg(root.querySelector('[data-seg="level"]'), v); }
          else if (k === 'color') { st.myColor = v === 'pink' || v === PINK ? PINK : CYAN; selectSeg(root.querySelector('[data-seg="color"]'), st.myColor === PINK ? 'pink' : 'cyan'); }
          else if (k === 'hints') { st.showHints = !!v; }
          updateHud();
          return this.state();
        },
        restartWith: function (opts) {
          if (opts) {
            if (opts.mode) { st.mode = opts.mode; selectSeg(root.querySelector('[data-seg="mode"]'), opts.mode); }
            if (opts.level) { st.level = opts.level; selectSeg(root.querySelector('[data-seg="level"]'), opts.level); }
            if (opts.color) { st.myColor = opts.color === 'pink' ? PINK : CYAN; selectSeg(root.querySelector('[data-seg="color"]'), st.myColor === PINK ? 'pink' : 'cyan'); }
          }
          newGame();
          return this.state();
        },
        setBoard: function (arr, turn) {
          if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
          if (overTimer) { clearTimeout(overTimer); overTimer = null; }
          removeOverlay();
          var bd = new Int8Array(64);
          for (var i = 0; i < 64; i++) bd[i] = arr[i] | 0;
          st.bd = bd; st.turn = turn || CYAN; st.over = false; st.winner = 0;
          st.moves = []; st.history = []; st.anims = {}; st.hint = null;
          st.thinking = false; st.awarded = false; st.passes = 0;
          particles.clear();
          updateHud();
          return this.state();
        },
        passProbe: function (games) {
          var n = games || 40;
          for (var g = 0; g < n; g++) {
            var bd = initBoard(), turn = CYAN, guard = 0;
            while (guard++ < 90) {
              if (counts(bd).empty === 0) break;
              if (!hasMove(bd, turn)) { if (!hasMove(bd, other(turn))) break; turn = other(turn); continue; }
              var mv = aiPick(bd, turn, 'easy');
              if (!mv) break;
              var list = flipsFor(bd, mv.x, mv.y, turn);
              if (!list) break;
              var nb = bd.slice();
              applyRaw(nb, mv.x, mv.y, turn, list);
              var opp = other(turn);
              if (counts(nb).empty > 0 && !hasMove(nb, opp) && hasMove(nb, turn)) {
                return { board: Array.prototype.slice.call(bd), turn: turn, x: mv.x, y: mv.y, flips: list.length, plies: guard };
              }
              bd = nb; turn = opp;
            }
          }
          return null;
        },
        sim: function (levelA, levelB, games) {
          var res = { games: 0, aWin: 0, bWin: 0, draw: 0, sample: [] };
          var n = games || 6;
          for (var g = 0; g < n; g++) {
            var bd = initBoard(), turn = CYAN, guard = 0, played = 0;
            while (guard++ < 90) {
              var k = counts(bd);
              if (k.empty === 0) break;
              if (!hasMove(bd, turn)) {
                if (!hasMove(bd, other(turn))) break;
                turn = other(turn);
                continue;
              }
              var lv = turn === CYAN ? levelA : levelB;
              var mv = aiPick(bd, turn, lv);
              if (!mv) break;
              var list = flipsFor(bd, mv.x, mv.y, turn);
              if (!list) break;
              applyRaw(bd, mv.x, mv.y, turn, list);
              played++;
              turn = other(turn);
            }
            var kk = counts(bd);
            res.games++;
            if (kk.cyan === kk.pink) res.draw++;
            else if (kk.cyan > kk.pink) res.aWin++;
            else res.bWin++;
            if (res.sample.length < 6) res.sample.push({ cyan: kk.cyan, pink: kk.pink, plies: played });
          }
          return res;
        }
      }
    };
  }

  /* ============================================================
     카드 프리뷰 — 실시간 캔버스
     ============================================================ */
  function preview(ctx, w, h, t, def) {
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0b1230');
    g.addColorStop(0.55, '#070c1a');
    g.addColorStop(1, '#0d0a22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var size = Math.max(w, h) * 1.04;
    var ox = (w - size) / 2, oy = (h - size) / 2 - h * 0.02;
    var pad = size * 0.055;
    var cell = (size - pad * 2) / 8;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.translate(ox, oy);

    var rg = ctx.createRadialGradient(size * 0.5, size * 0.4, size * 0.05, size * 0.5, size * 0.5, size * 0.8);
    rg.addColorStop(0, 'rgba(62,231,255,.20)');
    rg.addColorStop(0.55, 'rgba(155,107,255,.13)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);

    // 판 + 격자
    ctx.save();
    ctx.shadowColor = 'rgba(62,231,255,.6)';
    ctx.shadowBlur = size * 0.014;
    ctx.strokeStyle = 'rgba(140,232,255,.34)';
    ctx.lineWidth = Math.max(1, size * 0.0022);
    ctx.beginPath();
    for (var i = 0; i <= 8; i++) {
      var p = pad + i * cell;
      ctx.moveTo(pad, p); ctx.lineTo(pad + cell * 8, p);
      ctx.moveTo(p, pad); ctx.lineTo(p, pad + cell * 8);
    }
    ctx.stroke();
    ctx.restore();

    // 칸 하이라이트
    for (var yy = 0; yy < 8; yy++) for (var xx = 0; xx < 8; xx++) {
      ctx.fillStyle = 'rgba(255,255,255,.018)';
      ctx.fillRect(pad + xx * cell + cell * 0.06, pad + yy * cell + cell * 0.06, cell * 0.88, cell * 0.88);
    }

    // 스캔
    var scan = (t / 2800) % 1;
    var sg = ctx.createLinearGradient(0, size * scan - 30, 0, size * scan + 30);
    sg.addColorStop(0, 'rgba(62,231,255,0)');
    sg.addColorStop(0.5, 'rgba(62,231,255,.13)');
    sg.addColorStop(1, 'rgba(62,231,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, size, size);

    // 돌 배치
    var CY = '#5ce9ff', PK = '#ff6ad9';
    var stones = [
      [3, 3, PK], [4, 4, PK], [3, 4, CY], [4, 3, CY],
      [2, 3, CY], [5, 4, PK], [3, 2, PK], [4, 5, CY],
      [2, 4, CY], [5, 3, PK], [1, 4, PK], [6, 3, CY],
      [0, 0, CY], [7, 7, PK], [2, 2, PK], [5, 5, CY]
    ];
    function disc(px, py, color, sx, alpha) {
      var r = cell * 0.42;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(px, py);
      ctx.scale(Math.max(0.03, sx), 1);
      var cg = ctx.createRadialGradient(-r * 0.32, -r * 0.4, r * 0.05, 0, 0, r * 1.05);
      if (color === CY) {
        cg.addColorStop(0, '#f0ffff'); cg.addColorStop(0.28, '#a6f4ff'); cg.addColorStop(0.7, '#25c2f0'); cg.addColorStop(1, '#08496b');
      } else {
        cg.addColorStop(0, '#fff4fd'); cg.addColorStop(0.28, '#ffc0f2'); cg.addColorStop(0.7, '#ff57d2'); cg.addColorStop(1, '#66105a');
      }
      ctx.shadowColor = color === CY ? 'rgba(62,231,255,.9)' : 'rgba(255,86,209,.9)';
      ctx.shadowBlur = cell * 0.45;
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = color === CY ? 'rgba(190,250,255,.5)' : 'rgba(255,206,246,.5)';
      ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.93, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (var s = 0; s < stones.length; s++) {
      var stn = stones[s];
      var px = pad + (stn[0] + 0.5) * cell;
      var py = pad + (stn[1] + 0.5) * cell;
      var phase = ((t / 2200) + s * 0.11) % 1;
      var flipping = s % 5 === 0 && phase < 0.32;
      if (flipping) {
        var q = phase / 0.32;
        var sx = Math.abs(Math.cos(Math.PI * q));
        var col = q < 0.5 ? (stn[2] === CY ? PK : CY) : stn[2];
        disc(px, py, col, sx, 1);
      } else {
        disc(px, py, stn[2], 1, 1);
      }
    }

    // 유효 칸 링
    var pulse = 0.45 + 0.55 * Math.abs(Math.sin(t / 620));
    var rings = [[2, 2], [5, 5], [1, 6], [6, 1]];
    for (var r2 = 0; r2 < rings.length; r2++) {
      var rp = pad + (rings[r2][0] + 0.5) * cell;
      var rq = pad + (rings[r2][1] + 0.5) * cell;
      ctx.save();
      ctx.globalAlpha = pulse * 0.7;
      ctx.strokeStyle = '#5ce9ff';
      ctx.shadowColor = 'rgba(62,231,255,.9)';
      ctx.shadowBlur = cell * 0.3;
      ctx.lineWidth = Math.max(1, cell * 0.06);
      ctx.beginPath();
      ctx.arc(rp, rq, cell * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 승리 라인
    var lp = (t / 3000) % 1;
    if (lp > 0.55) {
      var kk = Math.min(1, (lp - 0.55) / 0.22);
      ctx.save();
      ctx.strokeStyle = '#ffe27a';
      ctx.lineWidth = Math.max(2, cell * 0.14);
      ctx.shadowColor = 'rgba(255,226,122,.9)';
      ctx.shadowBlur = cell * 0.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pad + 0.5 * cell, pad + 3.5 * cell);
      ctx.lineTo(pad + (0.5 + 3 * kk) * cell, pad + 3.5 * cell);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'othello',
    title: '네온 오델로 Pro',
    icon: '♟️',
    genre: 'board',
    badge: '전략·보드',
    accent: '#c9a7ff',
    desc: 'AI 3단계 알파-베타 · 3D 네온 플립 · 2인 로컬. 코너를 잡아라, 8×8 뒤집기 전략.',
    keywords: '오델로 리버시 othello reversi 보드 전략 AI 대전 뒤집기 8x8 코너 무르기 힌트',
    isNew: true,
    best: function (v) { return v + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
