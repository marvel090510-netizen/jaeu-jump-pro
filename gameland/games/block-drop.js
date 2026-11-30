
/* 🧱 네온 블록 드롭 — 원작: 말동무의 친구 (GameLand.register 규격)
   7종 블록 · 고스트 · 홀드 · 줄 삭제 연출 · 콤보/T-스핀/B2B · 레벨별 속도. 엔진(makeCore)은 화면과 분리되어 있습니다. */
(function () {
  'use strict';
  var W = 480, H = 854;
  var STORE = 'jaeu.gameland.blockdrop.v1';
  var BX = 20, BY = 122, CS = 30; // 보드 원점·셀 크기 (10×20 → 300×600)
  var COLORS = { I: '#3ee7ff', O: '#ffe45e', T: '#c58fff', S: '#5fff9f', Z: '#ff5f7f', J: '#5f8fff', L: '#ffa24f' };

  function makeCore(seed) {
  var COLS = 10, ROWS = 20;
  var BASE = {
    I: [[0, 1], [1, 1], [2, 1], [3, 1]], O: [[0, 0], [1, 0], [0, 1], [1, 1]],
    J: [[0, 0], [0, 1], [1, 1], [2, 1]], L: [[2, 0], [0, 1], [1, 1], [2, 1]],
    S: [[1, 0], [2, 0], [0, 1], [1, 1]], Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
    T: [[1, 0], [0, 1], [1, 1], [2, 1]]
  };
  var SIZE = { I: 4, O: 2, J: 3, L: 3, S: 3, Z: 3, T: 3 };
  var s0 = seed || 1;
  function rng() {
    s0 = (s0 + 0x6D2B79F5) | 0;
    var t = Math.imul(s0 ^ (s0 >>> 15), 1 | s0);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  var bag = [];
  function nextType() {
    if (!bag.length) {
      bag = ['I', 'O', 'J', 'L', 'S', 'Z', 'T'];
      for (var i = 6; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp; }
    }
    return bag.pop();
  }
  var S = { board: [], cur: null, next: [], hold: null, canHold: true, score: 0, lines: 0, level: 1, over: false,
    combo: -1, b2b: false, fall: 0, lock: 0, lockResets: 0, lastRot: false, events: [], pieces: 0, tspins: 0, tetrises: 0, maxCombo: 0 };
  function emptyRow() { var r = []; for (var c = 0; c < COLS; c++) r.push(0); return r; }
  function init() {
    S.board = []; for (var r = 0; r < ROWS; r++) S.board.push(emptyRow());
    S.next = [nextType(), nextType(), nextType()];
    spawnType(S.next.shift()); S.next.push(nextType());
  }
  function cellsOf(t, rot) {
    var sz = SIZE[t], c = BASE[t].map(function (a) { return [a[0], a[1]]; });
    for (var i = 0; i < (rot % 4); i++) c = c.map(function (a) { return [sz - 1 - a[1], a[0]]; });
    return c;
  }
  function fits(t, rot, x, y) {
    var cs = cellsOf(t, rot);
    for (var i = 0; i < cs.length; i++) {
      var cx = x + cs[i][0], cy = y + cs[i][1];
      if (cx < 0 || cx >= COLS || cy >= ROWS) return false;
      if (cy >= 0 && S.board[cy][cx]) return false;
    }
    return true;
  }
  function spawnType(t) {
    var p = { t: t, rot: 0, x: t === 'O' ? 4 : 3, y: t === 'I' ? -1 : 0 };
    S.cur = p; S.fall = 0; S.lock = 0; S.lockResets = 0; S.lastRot = false;
    if (!fits(t, 0, p.x, p.y)) { S.over = true; S.events.push({ type: 'over' }); }
  }
  function grounded() { return !fits(S.cur.t, S.cur.rot, S.cur.x, S.cur.y + 1); }
  function touchReset() { if (grounded() && S.lockResets < 15) { S.lock = 0; S.lockResets++; } }
  function interval() { return Math.max(0.05, 0.8 * Math.pow(0.82, S.level - 1)); }
  function move(dx) {
    if (S.over) return false;
    var p = S.cur;
    if (fits(p.t, p.rot, p.x + dx, p.y)) { p.x += dx; S.lastRot = false; touchReset(); return true; }
    return false;
  }
  function rotate(dir) {
    if (S.over) return false;
    var p = S.cur; if (p.t === 'O') return false;
    var nr = (p.rot + dir + 4) % 4;
    var kicks = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [-1, -1], [1, -1]];
    for (var i = 0; i < kicks.length; i++) {
      if (fits(p.t, nr, p.x + kicks[i][0], p.y + kicks[i][1])) {
        p.rot = nr; p.x += kicks[i][0]; p.y += kicks[i][1]; S.lastRot = true; touchReset();
        return true;
      }
    }
    return false;
  }
  function softStep() {
    if (S.over) return false;
    var p = S.cur;
    if (fits(p.t, p.rot, p.x, p.y + 1)) { p.y++; S.score += 1; S.fall = 0; S.lastRot = false; return true; }
    return false;
  }
  function ghostY() {
    var p = S.cur, y = p.y;
    while (fits(p.t, p.rot, p.x, y + 1)) y++;
    return y;
  }
  function hardDrop() {
    if (S.over) return 0;
    var p = S.cur, gy = ghostY(), n = gy - p.y;
    if (n > 0) S.lastRot = false;
    var fromY = p.y;
    p.y = gy; S.score += 2 * n;
    // v3.6: 하드드롭 레이저 잔상을 위해 출발·도착 높이와 블록 모양을 함께 넘긴다
    S.events.push({ type: 'drop', n: n, from: fromY, to: gy, t: p.t, x: p.x, rot: p.rot, cells: cellsOf(p.t, p.rot) });
    lockPiece();
    return n;
  }
  function occupied(c, r) { return c < 0 || c >= COLS || r >= ROWS || (r >= 0 && !!S.board[r][c]); }
  function lockPiece() {
    var p = S.cur, tspin = false;
    if (p.t === 'T' && S.lastRot) {
      var cn = (occupied(p.x, p.y) ? 1 : 0) + (occupied(p.x + 2, p.y) ? 1 : 0) + (occupied(p.x, p.y + 2) ? 1 : 0) + (occupied(p.x + 2, p.y + 2) ? 1 : 0);
      tspin = cn >= 3;
    }
    var cs = cellsOf(p.t, p.rot), top = false;
    for (var i = 0; i < cs.length; i++) {
      var cx = p.x + cs[i][0], cy = p.y + cs[i][1];
      if (cy < 0) top = true; else S.board[cy][cx] = p.t;
    }
    S.pieces++;
    if (top) { S.over = true; S.events.push({ type: 'over' }); return; }
    var rows = [];
    for (var r = 0; r < ROWS; r++) { var full = true; for (var c = 0; c < COLS; c++) if (!S.board[r][c]) { full = false; break; } if (full) rows.push(r); }
    var n = rows.length;
    if (n) {
      // v3.6: 지워지기 전 줄의 색을 기록 → 블록 파편 파티클·충격파 색으로 사용
    var rowColors = [];
      for (var rc = 0; rc < rows.length; rc++) rowColors.push(S.board[rows[rc]].slice());
      var nb = []; for (var r2 = 0; r2 < ROWS; r2++) if (rows.indexOf(r2) < 0) nb.push(S.board[r2]);
      while (nb.length < ROWS) nb.unshift(emptyRow());
      S.board = nb;
    }
    var base = tspin ? [400, 800, 1200, 1600][n] : [0, 100, 300, 500, 800][n];
    var hard = n >= 4 || (tspin && n > 0), b2bHit = false, comboBonus = 0;
    if (n > 0) {
      if (S.b2b && hard) { base = Math.floor(base * 1.5); b2bHit = true; }
      S.b2b = hard;
      S.combo++;
      if (S.combo > 0) comboBonus = 50 * S.combo;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    } else { S.combo = -1; }
    var gain = (base + comboBonus) * S.level;
    S.score += gain;
    S.lines += n;
    S.level = 1 + Math.floor(S.lines / 10);
    if (tspin) S.tspins++;
    if (n >= 4) S.tetrises++;
    var allClear = n > 0 && S.board.every(function (row) { return row.every(function (v) { return !v; }); });
    if (allClear) S.score += 1500 * S.level;
    if (n > 0 || tspin) S.events.push({ type: 'clear', rows: rows, n: n, tspin: tspin, b2b: b2bHit, combo: S.combo, gain: gain, allClear: allClear, rowColors: rowColors });
    S.canHold = true;
    spawnType(S.next.shift()); S.next.push(nextType());
  }
  function holdPiece() {
    if (S.over || !S.canHold) return false;
    var t = S.cur.t;
    if (S.hold) { var h = S.hold; S.hold = t; spawnType(h); }
    else { S.hold = t; spawnType(S.next.shift()); S.next.push(nextType()); }
    S.canHold = false;
    return true;
  }
  function tick(dt) {
    if (S.over) return;
    if (grounded()) {
      S.lock += dt;
      if (S.lock >= 0.5) lockPiece();
    } else {
      S.lock = 0; S.fall += dt;
      var iv = interval();
      while (S.fall >= iv && !grounded()) { S.fall -= iv; S.cur.y++; S.lastRot = false; }
    }
  }
  init();
  return { S: S, COLS: COLS, ROWS: ROWS, cellsOf: cellsOf, fits: fits, move: move, rotate: rotate, softStep: softStep, hardDrop: hardDrop,
    holdPiece: holdPiece, tick: tick, ghostY: ghostY, interval: interval };
}

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  GameLand.register({
    id: 'block-drop',
    title: '네온 블록 드롭',
    icon: '🧱',
    genre: 'puzzle',
    accent: '#c58fff',
    desc: '7종 블록 · 고스트 · 홀드 · 콤보/T-스핀 · 레벨업 속도 · 스와이프 조작',
    keywords: '블록 드롭 테트리스 낙하 퍼즐 줄 삭제 콤보 티스핀 홀드 네온 말동무의 친구',
    best: function (v) { return v + '점'; },
    preview: function (ctx, w, h, t) {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0f2e'); g.addColorStop(1, '#241048');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      var cs = Math.max(6, Math.floor(w / 14)), cols = ['#3ee7ff', '#ffe45e', '#c58fff', '#5fff9f', '#ff5f7f', '#5f8fff', '#ffa24f'];
      var baseY = h - cs * 2;
      var i;
      for (i = 0; i < 7; i++) { ctx.fillStyle = cols[i % 7]; ctx.fillRect(w * 0.2 + i * cs, baseY, cs - 1, cs - 1); }
      for (i = 0; i < 5; i++) { ctx.fillStyle = cols[(i + 3) % 7]; ctx.fillRect(w * 0.2 + (i + 1) * cs, baseY - cs, cs - 1, cs - 1); }
      var fy = ((t / 14) % (h + cs * 4)) - cs * 2;
      ctx.fillStyle = '#c58fff';
      var fx = w * 0.5;
      ctx.fillRect(fx, fy, cs - 1, cs - 1); ctx.fillRect(fx - cs, fy + cs, cs - 1, cs - 1); ctx.fillRect(fx, fy + cs, cs - 1, cs - 1); ctx.fillRect(fx + cs, fy + cs, cs - 1, cs - 1);
    },
    create: function (root, api) {
      var wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;width:100%;height:100%;min-height:320px;display:flex;align-items:center;justify-content:center;background:#05081a;touch-action:none;overflow:hidden;';
      var cv = document.createElement('canvas');
      cv.style.cssText = 'display:block;touch-action:none;';
      wrap.appendChild(cv); root.appendChild(wrap);
      var ctx = cv.getContext('2d');
      var dpr = Math.min(2, window.devicePixelRatio || 1);

      function S(n) {
        try {
          if (!api || !api.sfx) return;
          if (typeof api.sfx === 'function') api.sfx(n);
          else if (typeof api.sfx[n] === 'function') api.sfx[n]();
        } catch (e) {}
      }
      function resize() {
        var cw = root.clientWidth || wrap.clientWidth || W;
        var ch = root.clientHeight || wrap.clientHeight || H;
        var sc = Math.min(cw / W, ch / H);
        if (!(sc > 0)) sc = 1;
        cv.style.width = Math.floor(W * sc) + 'px';
        cv.style.height = Math.floor(H * sc) + 'px';
        cv.width = Math.floor(W * sc * dpr);
        cv.height = Math.floor(H * sc * dpr);
        ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      }

      var save = { plays: 0, bestLines: 0, tspins: 0, tetrises: 0 };
      try { var raw = localStorage.getItem(STORE); if (raw) save = Object.assign(save, JSON.parse(raw)); } catch (e) {}
      function persist() { try { localStorage.setItem(STORE, JSON.stringify(save)); } catch (e) {} }

      var core = null, mode = 'ready', shake = 0, flashes = [], pops = [], pts = [], overT = 0, newBest = false, overCoins = 0, lastLevel = 1;
      // v3.6 연출 버퍼: 하드드롭 레이저 · 줄 삭제 충격파 · 플로팅 배너
      var lasers = [], waves = [], banners = [], linePulse = 0, holdPulse = 0;
      var held = {}; // id → {t, rep}
      var drag = null;
      var raf = 0, last = 0, destroyed = false, tAll = 0;
      var btns = [];

      function newGame() {
        core = makeCore((Date.now() & 0x7fffffff) || 1);
        flashes = []; pops = []; pts = []; held = {}; drag = null; shake = 0; newBest = false; lastLevel = 1;
        lasers = []; waves = []; banners = []; linePulse = 0; holdPulse = 0;
        mode = 'play';
        save.plays++; persist();
        try { api.addPlay(); } catch (e) {}
        S('power');
      }
      function pop(text, col, size) { pops.push({ text: text, col: col || '#fff', size: size || 28, t: 0 }); if (pops.length > 4) pops.shift(); }
      // v3.6: 큰 플로팅 배너 (TETRIS · BACK-TO-BACK · COMBO)
      function bigBanner(text, col, sub, size) {
        // 한 번에 하나만 — 겹침 없이 교체 (콤보는 pop으로 따로 띄운다)
        banners.length = 0;
        banners.push({ text: text, col: col || '#fff', sub: sub || '', t: 0, life: 1.3, size: size || 40 });
      }
      function burstRow(r, col) {
        for (var i = 0; i < 14; i++) pts.push({ x: BX + rnd(0, 300), y: BY + r * CS + 15, vx: rnd(-160, 160), vy: rnd(-200, 60), t: 0, life: 0.6, col: col });
      }
      // v3.6: 블록 파편 — 셀 색을 그대로 쓰는 회전 사각 파티클
      function burstCells(r, colors) {
        for (var c = 0; c < 10; c++) {
          var col = (colors && colors[c]) ? COLORS[colors[c]] : '#ffffff';
          for (var k = 0; k < 2; k++) {
            pts.push({
              x: BX + c * CS + rnd(4, CS - 4), y: BY + r * CS + CS / 2 + rnd(-8, 8),
              vx: rnd(40, 260) * (k ? 1 : -1), vy: rnd(-260, -40), t: 0,
              life: 0.5 + Math.random() * 0.4, col: col, sq: true, sz: rnd(3, 7), rot: rnd(0, 6), spin: rnd(-12, 12)
            });
          }
        }
      }

      function act(id) {
        if (mode !== 'play' || !core) return;
        var ok;
        if (id === 'left') { ok = core.move(-1); if (ok) S('tick'); }
        else if (id === 'right') { ok = core.move(1); if (ok) S('tick'); }
        else if (id === 'down') { core.softStep(); }
        else if (id === 'rotate') { ok = core.rotate(1); if (ok) S('tick'); }
        else if (id === 'rotateCcw') { ok = core.rotate(-1); if (ok) S('tick'); }
        else if (id === 'drop') { core.hardDrop(); }
        else if (id === 'hold') { ok = core.holdPiece(); if (ok) S('dash'); }
      }
      function press(id) {
        act(id);
        if (id === 'left' || id === 'right' || id === 'down') held[id] = { t: 0, rep: 0 };
      }
      function release(id) { delete held[id]; }

      function handleEvents() {
        var ev = core.S.events; core.S.events = [];
        for (var i = 0; i < ev.length; i++) {
          var e = ev[i];
          if (e.type === 'drop') {
            if (e.n > 0) {
              shake = Math.max(shake, 0.05 + Math.min(0.1, e.n * 0.004));
              // v3.6: 하드드롭 레이저 잔상
              lasers.push({ x: e.x, from: e.from, to: e.to, cells: e.cells, col: COLORS[e.t] || '#fff', t: 0, life: 0.34 });
              if (lasers.length > 4) lasers.shift();
            }
            S('tick');
          } else if (e.type === 'clear') {
            flashes.push({ rows: e.rows, t: 0 });
            linePulse = 0.45;
            var cols0 = e.rowColors || null;
            for (var k = 0; k < e.rows.length; k++) {
              burstRow(e.rows[k], '#ffffff');
              burstCells(e.rows[k], cols0 ? cols0[k] : null);
              // v3.6: 가로 네온 충격파
              waves.push({ y: BY + e.rows[k] * CS + CS / 2, t: 0, life: 0.46 });
            }
            var label = '';
            if (e.tspin) label = 'T-SPIN ' + (['', 'SINGLE', 'DOUBLE', 'TRIPLE'][e.n] || '');
            else label = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'][e.n];
            var subExtra = (e.allClear ? 'ALL CLEAR +1500 · ' : '') + '+' + e.gain;
            if (e.n >= 4) {
              bigBanner('TETRIS!', '#ffe45e', (e.b2b ? 'B2B ×1.5 · ' : '') + subExtra, 46);
            } else if (e.tspin) {
              bigBanner(label.trim(), '#c58fff', subExtra, 36);
            } else if (e.b2b) {
              bigBanner('BACK-TO-BACK ×1.5', '#ff9fd0', subExtra, 30);
            } else if (e.allClear) {
              bigBanner('ALL CLEAR +1500', '#ffe45e', '+' + e.gain, 32);
            } else if (label) {
              pop(label.trim(), '#7cf3ff', e.n >= 3 ? 34 : 30);
            }
            if (e.combo > 0) pop(e.combo + ' COMBO', '#9fffb0', 22);
            if (e.n >= 3 || e.tspin) shakerGo(0.34); else shake = Math.max(shake, 0.13);
            S(e.n >= 4 || e.tspin ? 'boom' : (e.combo > 0 ? 'combo' : 'merge'));
          } else if (e.type === 'over') { gameOver(); }
        }
        if (core.S.level > lastLevel) { lastLevel = core.S.level; bigBanner('LEVEL ' + lastLevel, '#c58fff', '속도 상승', 32); S('power'); }
      }
      function shakerGo(v) { shake = Math.max(shake, v); }

      function gameOver() {
        if (mode === 'over') return;
        mode = 'over'; overT = 0; held = {}; shake = 0.4;
        S('boom');
        var sc = core.S.score, prev = 0;
        try { prev = api.getBest() || 0; } catch (e) {}
        newBest = sc > prev;
        try { api.setBest(sc); } catch (e) {}
        save.bestLines = Math.max(save.bestLines, core.S.lines);
        save.tspins += core.S.tspins; save.tetrises += core.S.tetrises;
        persist();
        overCoins = clamp(Math.round(sc / 350), 1, 40);
        try { api.addCoins(overCoins, '네온 블록 드롭 점수'); } catch (e) {}
      }

      function update(dt) {
        tAll += dt;
        var i;
        for (i = pts.length - 1; i >= 0; i--) {
          var q = pts[i]; q.t += dt;
          if (q.t > q.life) { pts.splice(i, 1); continue; }
          q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 500 * dt;
          if (q.sq) q.rot += q.spin * dt;
        }
        for (i = flashes.length - 1; i >= 0; i--) { flashes[i].t += dt; if (flashes[i].t > 0.35) flashes.splice(i, 1); }
        for (i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t > 1.3) pops.splice(i, 1); }
        for (i = lasers.length - 1; i >= 0; i--) { lasers[i].t += dt; if (lasers[i].t > lasers[i].life) lasers.splice(i, 1); }
        for (i = waves.length - 1; i >= 0; i--) { waves[i].t += dt; if (waves[i].t > waves[i].life) waves.splice(i, 1); }
        for (i = banners.length - 1; i >= 0; i--) { banners[i].t += dt; if (banners[i].t > banners[i].life) banners.splice(i, 1); }
        if (linePulse > 0) linePulse = Math.max(0, linePulse - dt);
        if (holdPulse > 0) holdPulse = Math.max(0, holdPulse - dt * 2.2);
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (mode === 'over') { overT += dt; return; }
        if (mode !== 'play' || !core) return;
        for (var id in held) {
          var h = held[id]; h.t += dt;
          var delay = id === 'down' ? 0.05 : 0.17, every = id === 'down' ? 0.035 : 0.055;
          if (h.t > delay) { h.rep += dt; while (h.rep >= every) { h.rep -= every; act(id); } }
        }
        core.tick(dt);
        handleEvents();
      }

      // ---------- 그리기 ----------
      function rr(x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
      }
      function txt(t, x, y, size, col, align) {
        ctx.font = 'bold ' + size + 'px sans-serif'; ctx.fillStyle = col; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(t, x, y);
      }
      function block(x, y, s, col, alpha) {
        ctx.globalAlpha = alpha == null ? 1 : alpha;
        ctx.fillStyle = col; ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x + 1, y + 1, s - 2, 4);
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 1, y + s - 5, s - 2, 4);
        ctx.globalAlpha = 1;
      }
      function miniPiece(t, cx, cy, s) {
        if (!t) return;
        var cs = core ? core.cellsOf(t, 0) : makeCore(1).cellsOf(t, 0);
        var minx = 9, maxx = -9, miny = 9, maxy = -9, i;
        for (i = 0; i < cs.length; i++) { minx = Math.min(minx, cs[i][0]); maxx = Math.max(maxx, cs[i][0]); miny = Math.min(miny, cs[i][1]); maxy = Math.max(maxy, cs[i][1]); }
        var ox = cx - ((maxx - minx + 1) * s) / 2, oy = cy - ((maxy - miny + 1) * s) / 2;
        for (i = 0; i < cs.length; i++) block(ox + (cs[i][0] - minx) * s, oy + (cs[i][1] - miny) * s, s, COLORS[t]);
      }
      function btn(label, x, y, w, h, id, sub) {
        ctx.fillStyle = 'rgba(42,63,122,.95)'; ctx.strokeStyle = held[id] ? '#ffffff' : '#7fa8ff'; ctx.lineWidth = 3;
        rr(x, y, w, h, 12); ctx.fill(); ctx.stroke();
        var fs = sub ? 24 : 28;
        ctx.font = 'bold ' + fs + 'px sans-serif';
        while (fs > 14 && ctx.measureText(label).width > w - 8) { fs -= 2; ctx.font = 'bold ' + fs + 'px sans-serif'; }
        txt(label, x + w / 2, y + h / 2 - (sub ? 6 : 0), fs, '#fff');
        if (sub) txt(sub, x + w / 2, y + h / 2 + 18, 12, '#9fb4e8');
        btns.push({ x: x, y: y, w: w, h: h, id: id });
      }

      function draw() {
        btns = [];
        ctx.save();
        if (shake > 0) ctx.translate(rnd(-1, 1) * shake * 12, rnd(-1, 1) * shake * 12);
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0a0f2e'); g.addColorStop(1, '#241048');
        ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);

        // 보드
        ctx.fillStyle = 'rgba(8,12,34,.95)'; ctx.strokeStyle = '#7fa8ff'; ctx.lineWidth = 3;
        rr(BX - 4, BY - 4, 308, 608, 8); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(127,168,255,.12)'; ctx.lineWidth = 1;
        var i, j;
        for (i = 1; i < 10; i++) { ctx.beginPath(); ctx.moveTo(BX + i * CS, BY); ctx.lineTo(BX + i * CS, BY + 600); ctx.stroke(); }
        for (j = 1; j < 20; j++) { ctx.beginPath(); ctx.moveTo(BX, BY + j * CS); ctx.lineTo(BX + 300, BY + j * CS); ctx.stroke(); }

        if (core) {
          var st = core.S;
          for (j = 0; j < 20; j++) for (i = 0; i < 10; i++) { var v = st.board[j][i]; if (v) block(BX + i * CS, BY + j * CS, CS, COLORS[v]); }
          if (!st.over && mode !== 'over') {
            var p = st.cur, cs = core.cellsOf(p.t, p.rot), gy = core.ghostY(), k;
            // v3.6: 부드러운 고스트 블록 맥동 (테두리 + 은은한 채움 + 착지선)
            var pulse = 0.42 + 0.26 * (0.5 + 0.5 * Math.sin(tAll * 4.2));
            for (k = 0; k < cs.length; k++) {
              var gx = BX + (p.x + cs[k][0]) * CS, gyy = BY + (gy + cs[k][1]) * CS;
              if (gy + cs[k][1] >= 0) {
                ctx.globalAlpha = pulse * 0.3;
                ctx.fillStyle = COLORS[p.t];
                ctx.fillRect(gx + 3, gyy + 3, CS - 6, CS - 6);
                ctx.globalAlpha = pulse;
                ctx.strokeStyle = COLORS[p.t]; ctx.lineWidth = 2;
                ctx.strokeRect(gx + 2.5, gyy + 2.5, CS - 5, CS - 5);
              }
            }
            ctx.globalAlpha = pulse * 0.5;
            ctx.strokeStyle = COLORS[p.t]; ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(BX, BY + (gy + 1) * CS + 0.5); ctx.lineTo(BX + 300, BY + (gy + 1) * CS + 0.5);
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.shadowColor = COLORS[p.t]; ctx.shadowBlur = 12;
            for (k = 0; k < cs.length; k++) { if (p.y + cs[k][1] >= 0) block(BX + (p.x + cs[k][0]) * CS, BY + (p.y + cs[k][1]) * CS, CS, COLORS[p.t]); }
            ctx.shadowBlur = 0;
          }
        }
        // v3.6: 하드드롭 레이저 잔상
        for (i = 0; i < lasers.length; i++) {
          var lz = lasers[i];
          var lk = 1 - lz.t / lz.life;
          ctx.strokeStyle = lz.col;
          ctx.globalAlpha = 0.55 * lk;
          ctx.lineWidth = 3 + 4 * lk;
          for (j = 0; j < lz.cells.length; j++) {
            var cx2 = BX + (lz.x + lz.cells[j][0]) * CS + CS / 2;
            var yA = BY + (lz.from + lz.cells[j][1]) * CS + CS / 2;
            var yB = BY + (lz.to + lz.cells[j][1]) * CS + CS / 2;
            ctx.beginPath(); ctx.moveTo(cx2, yA); ctx.lineTo(cx2, yB); ctx.stroke();
          }
          ctx.globalAlpha = 0.9 * lk;
          ctx.fillStyle = '#ffffff';
          for (j = 0; j < lz.cells.length; j++) {
            var cx3 = BX + (lz.x + lz.cells[j][0]) * CS + CS / 2;
            var yC = BY + (lz.to + lz.cells[j][1]) * CS;
            ctx.fillRect(cx3 - CS / 2 + 2, yC + 1, CS - 4, 3);
          }
          ctx.globalAlpha = 1;
        }
        // v3.6: 줄 삭제 가로 네온 충격파
        for (i = 0; i < waves.length; i++) {
          var wv = waves[i], wk = wv.t / wv.life;
          var spread = 10 + wk * 168;
          var cxw = BX + 150;
          ctx.globalAlpha = Math.max(0, 1 - wk) * 0.95;
          var wg = ctx.createLinearGradient(cxw - spread, 0, cxw + spread, 0);
          wg.addColorStop(0, 'rgba(255,255,255,0)');
          wg.addColorStop(0.5, 'rgba(180,240,255,.95)');
          wg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = wg;
          ctx.fillRect(cxw - spread, wv.y - 2 - 3 * (1 - wk), spread * 2, 4 + 6 * (1 - wk));
          ctx.fillStyle = 'rgba(197,143,255,' + (0.55 * (1 - wk)).toFixed(2) + ')';
          ctx.fillRect(Math.max(BX, cxw - spread), wv.y - 1, Math.min(300, spread * 2), 2);
          // 양끝 스파크
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(cxw - spread - 2, wv.y - 6, 4, 12);
          ctx.fillRect(cxw + spread - 2, wv.y - 6, 4, 12);
          ctx.globalAlpha = 1;
        }
        // 줄 삭제 플래시
        for (i = 0; i < flashes.length; i++) {
          var f = flashes[i], a = 1 - f.t / 0.35;
          for (j = 0; j < f.rows.length; j++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * a).toFixed(2) + ')'; ctx.fillRect(BX, BY + f.rows[j] * CS, 300, CS); }
        }
        for (i = 0; i < pts.length; i++) {
          var q = pts[i];
          ctx.globalAlpha = Math.max(0, 1 - q.t / q.life);
          ctx.fillStyle = q.col;
          if (q.sq) {
            ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot || 0);
            ctx.fillRect(-q.sz / 2, -q.sz / 2, q.sz, q.sz);
            ctx.fillStyle = 'rgba(255,255,255,.5)';
            ctx.fillRect(-q.sz / 2, -q.sz / 2, q.sz, 1.5);
            ctx.restore();
          } else {
            ctx.fillRect(q.x - 2, q.y - 2, 4, 4);
          }
        }
        ctx.globalAlpha = 1;

        // 오른쪽 패널 (v3.6: NEXT/HOLD 글로우)
        var panelPulse = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(tAll * 2.6));
        txt('NEXT', 405, 138, 16, '#9fb4e8');
        ctx.save();
        ctx.shadowColor = '#7cf3ff'; ctx.shadowBlur = 10 + 8 * panelPulse;
        ctx.fillStyle = 'rgba(8,12,34,.9)'; ctx.strokeStyle = 'rgba(124,243,255,' + (0.5 + panelPulse * 0.4).toFixed(2) + ')'; ctx.lineWidth = 2;
        rr(340, 150, 130, 200, 10); ctx.fill(); ctx.stroke();
        ctx.restore();
        if (core) {
          // 첫 번째 넥스트 강조
          ctx.save();
          ctx.globalAlpha = 0.25 + panelPulse * 0.25;
          ctx.fillStyle = COLORS[core.S.next[0]] || '#fff';
          rr(346, 156, 118, 52, 8); ctx.fill();
          ctx.globalAlpha = 0.55 + panelPulse * 0.3;
          ctx.strokeStyle = COLORS[core.S.next[0]] || '#fff'; ctx.lineWidth = 1.5;
          rr(346, 156, 118, 52, 8); ctx.stroke();
          ctx.restore();
          for (i = 0; i < 3; i++) {
            ctx.save();
            if (i === 0) { ctx.shadowColor = COLORS[core.S.next[0]]; ctx.shadowBlur = 12; }
            miniPiece(core.S.next[i], 405, 186 + i * 62, 18);
            ctx.restore();
          }
        }
        txt('HOLD', 405, 384, 16, '#9fb4e8');
        ctx.save();
        var holdGlow = (core && core.S.canHold) ? (10 + 14 * panelPulse) : 4;
        ctx.shadowColor = '#c58fff'; ctx.shadowBlur = holdGlow;
        ctx.fillStyle = 'rgba(8,12,34,.9)';
        ctx.strokeStyle = (core && core.S.canHold) ? 'rgba(197,143,255,.85)' : '#3a4f9a';
        ctx.lineWidth = 2;
        rr(340, 396, 130, 90, 10); ctx.fill(); ctx.stroke();
        ctx.restore();
        if (core && core.S.hold) { ctx.globalAlpha = core.S.canHold ? 1 : 0.35; miniPiece(core.S.hold, 405, 441, 18); ctx.globalAlpha = 1; }
        if (core) {
          txt('LINES', 405, 520, 14, '#9fb4e8'); txt(String(core.S.lines), 405, 546, 28, '#fff');
          txt('LEVEL', 405, 590, 14, '#9fb4e8'); txt(String(core.S.level), 405, 616, 28, '#c58fff');
          if (core.S.combo > 0) txt(core.S.combo + ' COMBO', 405, 660, 16, '#9fffb0');
          if (core.S.b2b) txt('B2B', 405, 686, 16, '#ff9fd0');
        }

        // 상단 HUD
        var bestV = 0; try { bestV = api.getBest() || 0; } catch (e) {}
        txt('SCORE', 24, 28, 14, '#9fb4e8', 'left');
        txt(String(core ? core.S.score : 0), 24, 62, 34, '#eaf2ff', 'left');
        txt('BEST ' + bestV, 24, 98, 14, '#9fb4e8', 'left');
        ctx.fillStyle = 'rgba(42,63,122,.9)'; ctx.strokeStyle = '#7fa8ff'; ctx.lineWidth = 2;
        rr(W - 62, 20, 46, 40, 10); ctx.fill(); ctx.stroke();
        txt(mode === 'pause' ? '▶' : '⏸', W - 39, 41, 20, '#fff');
        btns.push({ x: W - 62, y: 20, w: 46, h: 40, id: 'pause' });

        // 팝업
        for (i = 0; i < pops.length; i++) {
          var pp = pops[i], al = pp.t < 0.9 ? 1 : Math.max(0, 1 - (pp.t - 0.9) / 0.4);
          ctx.globalAlpha = al;
          ctx.shadowColor = pp.col; ctx.shadowBlur = 14;
          txt(pp.text, BX + 150, BY + 250 - pp.t * 40 - i * 34, pp.size, pp.col);
          ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        }
        // v3.6: 플로팅 배너 (TETRIS · B2B · COMBO) — 팝인 + 글로우
        for (i = 0; i < banners.length; i++) {
          var bn = banners[i], bk = bn.t / bn.life;
          var bs = bk < 0.13 ? 0.55 + (bk / 0.13) * 0.62 : (bk < 0.26 ? 1.17 - ((bk - 0.13) / 0.13) * 0.17 : 1);
          var ba = bk < 0.72 ? 1 : Math.max(0, 1 - (bk - 0.72) / 0.28);
          ctx.save();
          ctx.globalAlpha = ba;
          ctx.translate(BX + 150, BY + 246 - bk * 46 - i * 46);
          ctx.scale(bs, bs);
          ctx.shadowColor = bn.col; ctx.shadowBlur = 22;
          ctx.font = '900 ' + bn.size + 'px sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(4,6,20,.85)';
          ctx.strokeText(bn.text, 0, 0);
          ctx.fillStyle = bn.col;
          ctx.fillText(bn.text, 0, 0);
          if (bn.sub) {
            ctx.font = '800 15px sans-serif';
            ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(4,6,20,.85)';
            ctx.strokeText(bn.sub, 0, bn.size * 0.72);
            ctx.fillStyle = 'rgba(235,245,255,.95)';
            ctx.fillText(bn.sub, 0, bn.size * 0.72);
          }
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        // 줄 삭제 시 보드 네온 테두리 펄스
        if (linePulse > 0) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.85, linePulse * 1.6);
          ctx.shadowColor = '#7cf3ff'; ctx.shadowBlur = 22;
          ctx.strokeStyle = '#bff6ff'; ctx.lineWidth = 3;
          rr(BX - 4, BY - 4, 308, 608, 8); ctx.stroke();
          ctx.restore();
        }

        // 하단 버튼
        if (mode === 'play' || mode === 'pause') {
          var bw = 68, gap = 8, x0 = 16, by = 744, bh = 90;
          btn('◀', x0, by, bw, bh, 'left');
          btn('▶', x0 + (bw + gap), by, bw, bh, 'right');
          btn('⟳', x0 + (bw + gap) * 2, by, bw, bh, 'rotate', '회전');
          btn('▼', x0 + (bw + gap) * 3, by, bw, bh, 'down');
          btn('⤓', x0 + (bw + gap) * 4, by, bw, bh, 'drop', '드롭');
          btn('HOLD', x0 + (bw + gap) * 5, by, bw, bh, 'hold');
        }

        // 오버레이
        if (mode === 'ready') {
          ctx.fillStyle = 'rgba(4,8,20,.72)'; ctx.fillRect(0, 0, W, H);
          txt('🧱', W / 2, 200, 64, '#fff');
          txt('네온 블록 드롭', W / 2, 280, 38, '#c58fff');
          txt('보드를 탭하면 회전 · 좌우로 끌면 이동', W / 2, 346, 17, '#ffe9a8');
          txt('아래로 빠르게 쓸면 하드 드롭', W / 2, 374, 17, '#ffe9a8');
          txt('아래 버튼·키보드(← → ↑ ↓ Space, C 홀드)도 돼요', W / 2, 402, 15, '#cfd8ff');
          txt('줄을 연속으로 지우면 콤보 · T 블록 회전 삽입은 T-SPIN', W / 2, 438, 15, '#cfd8ff');
          if (bestV > 0) txt('최고 ' + bestV + '점', W / 2, 482, 20, '#cfd8ff');
          btn('시작', W / 2 - 100, 530, 200, 64, 'start');
        } else if (mode === 'pause') {
          ctx.fillStyle = 'rgba(4,8,20,.72)'; ctx.fillRect(0, 0, W, H);
          txt('일시정지', W / 2, 300, 36, '#fff');
          btn('계속하기', W / 2 - 100, 370, 200, 60, 'resume');
          btn('허브로', W / 2 - 100, 450, 200, 60, 'back');
        } else if (mode === 'over') {
          ctx.fillStyle = 'rgba(4,8,20,.78)'; ctx.fillRect(0, 0, W, H);
          txt('GAME OVER', W / 2, 220, 40, '#ff5f9f');
          txt(core.S.score + '점', W / 2, 290, 52, '#fff');
          if (newBest) txt('신기록!', W / 2, 342, 24, '#ffe45e');
          txt('줄 ' + core.S.lines + ' · 레벨 ' + core.S.level + ' · 최대 콤보 ' + Math.max(0, core.S.maxCombo) + ' · 코인 +' + overCoins, W / 2, 386, 16, '#cfd8ff');
          txt('T-스핀 ' + core.S.tspins + ' · 테트리스 ' + core.S.tetrises, W / 2, 414, 16, '#cfd8ff');
          if (overT > 0.5) { btn('다시하기', W / 2 - 100, 470, 200, 62, 'start'); btn('허브로', W / 2 - 100, 548, 200, 56, 'back'); }
        }
        ctx.restore();
      }

      // ---------- 입력 ----------
      function toGame(e) {
        var r = cv.getBoundingClientRect();
        return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
      }
      function hit(pt) {
        for (var i = btns.length - 1; i >= 0; i--) {
          var b = btns[i];
          if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) return b.id;
        }
        return null;
      }
      var activeBtn = {}; // pointerId → id
      function onDown(e) {
        var pt = toGame(e), id = hit(pt);
        if (id === 'start') { newGame(); return; }
        if (id === 'resume') { mode = 'play'; return; }
        if (id === 'back') { try { api.back(); } catch (er) {} return; }
        if (id === 'pause') { if (mode === 'play') mode = 'pause'; else if (mode === 'pause') mode = 'play'; return; }
        if (mode === 'ready') { newGame(); return; }
        if (mode !== 'play') return;
        try { cv.setPointerCapture(e.pointerId); } catch (er) {}
        if (id) { activeBtn[e.pointerId] = id; press(id); return; }
        if (pt.x >= BX - 10 && pt.x <= BX + 310 && pt.y >= BY - 10 && pt.y <= BY + 610) {
          drag = { id: e.pointerId, sx: pt.x, sy: pt.y, lx: pt.x, t0: performance.now(), moved: false };
        }
      }
      function onMove(e) {
        if (!drag || drag.id !== e.pointerId || mode !== 'play') return;
        var pt = toGame(e);
        var steps = Math.floor((pt.x - drag.lx) / (CS * 0.9));
        if (steps !== 0) {
          var dir = steps > 0 ? 1 : -1, n = Math.abs(steps);
          for (var i = 0; i < n; i++) act(dir > 0 ? 'right' : 'left');
          drag.lx += steps * CS * 0.9; drag.moved = true;
        }
      }
      function onUp(e) {
        if (activeBtn[e.pointerId]) { release(activeBtn[e.pointerId]); delete activeBtn[e.pointerId]; return; }
        if (drag && drag.id === e.pointerId) {
          var pt = toGame(e), dt = performance.now() - drag.t0, dy = pt.y - drag.sy, dx = pt.x - drag.sx;
          if (mode === 'play') {
            if (dy > 110 && Math.abs(dy) > Math.abs(dx) * 1.4 && dt < 450) act('drop');
            else if (!drag.moved && Math.abs(dx) < 12 && Math.abs(dy) < 12 && dt < 300) act('rotate');
          }
          drag = null;
        }
      }
      function typing(e) { var t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); }
      var keyMap = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowDown: 'down', s: 'down', S: 'down' };
      function onKeyDown(e) {
        if (typing(e)) return;
        var k = e.key;
        if (keyMap[k]) { e.preventDefault(); if (!e.repeat && mode === 'play') press(keyMap[k]); return; }
        if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'x' || k === 'X') { e.preventDefault(); if (!e.repeat) act('rotate'); }
        else if (k === 'z' || k === 'Z') { if (!e.repeat) act('rotateCcw'); }
        else if (k === ' ') { e.preventDefault(); if (mode === 'ready' || (mode === 'over' && overT > 0.5)) newGame(); else if (mode === 'pause') mode = 'play'; else if (!e.repeat) act('drop'); }
        else if (k === 'c' || k === 'C') { if (!e.repeat) act('hold'); }
        else if (k === 'Enter') { if (mode === 'ready' || (mode === 'over' && overT > 0.5)) newGame(); }
        else if (k === 'p' || k === 'P' || k === 'Escape') { if (mode === 'play') mode = 'pause'; else if (mode === 'pause') mode = 'play'; }
      }
      function onKeyUp(e) { if (keyMap[e.key]) release(keyMap[e.key]); }
      function onVis() { if (document.hidden && mode === 'play') mode = 'pause'; }

      cv.addEventListener('pointerdown', onDown);
      cv.addEventListener('pointermove', onMove);
      cv.addEventListener('pointerup', onUp);
      cv.addEventListener('pointercancel', onUp);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVis);

      function loop(t) {
        if (destroyed) return;
        var dt = Math.min(0.05, (t - last) / 1000 || 0);
        last = t;
        update(dt);
        draw();
        raf = requestAnimationFrame(loop);
      }
      resize();
      raf = requestAnimationFrame(function (t) { last = t; loop(t); });

      return {
        destroy: function () {
          destroyed = true;
          cancelAnimationFrame(raf);
          cv.removeEventListener('pointerdown', onDown);
          cv.removeEventListener('pointermove', onMove);
          cv.removeEventListener('pointerup', onUp);
          cv.removeEventListener('pointercancel', onUp);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('resize', resize);
          document.removeEventListener('visibilitychange', onVis);
          held = {}; activeBtn = {};
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
        pause: function () { if (mode === 'play') mode = 'pause'; },
        resize: resize,
        __qa: {
          state: function () { return { mode: mode, score: core && core.S.score, lines: core && core.S.lines, level: core && core.S.level, over: core && core.S.over, combo: core && core.S.combo, lasers: lasers.length, waves: waves.length, banners: banners.length, linePulse: linePulse }; },
          start: newGame,
          act: act,
          tick: function (dt) { update(dt); },
          core: function () { return core; },
          forceOver: function () { if (core) { core.S.over = true; core.S.events.push({ type: 'over' }); handleEvents(); } }
        }
      };
    }
  });
})();
