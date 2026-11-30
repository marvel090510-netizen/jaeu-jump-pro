/*
 * 🔦 네온 레이저 반사 퍼즐 (neon-laser) — 재우의 게임랜드 모듈
 * - 격자 위 레이저 발사기의 빛을 거울·프리즘·스플리터·포털로 꺾어 모든 크리스탈을 밝히는 타임어택 퍼즐
 * - 레벨은 "정답 경로를 먼저 그린 뒤 섞는" 방식으로 절차 생성되며 생성 직후 해답 시뮬레이션으로 풀이 가능성을 검증
 * - 5스테이지마다 움직이는 보스 코어, 빠른 연속 클리어 콤보 → 🔥 FEVER (x2~x3)
 */
(function () {
  'use strict';

  var GAME_ID = 'neon-laser';
  var VW = 480, VH = 854;
  var SCOPE = 'glnl-' + Math.random().toString(36).slice(2, 8);
  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  var BEAM = { w: '#eafcff', r: '#ff4d7a', g: '#41ffa8', b: '#45b8ff', y: '#ffe04a' };
  var GLOW = { w: '#6ef6ff', r: '#ff2a60', g: '#20ff8a', b: '#2a86ff', y: '#ffc400' };
  var FILTER_COLS = ['r', 'g', 'b', 'y'];
  var PORTAL_COLORS = ['#c86bff', '#ff8a3d', '#3dfff0'];
  var ITEM_DEFS = {
    hint: { icon: '💡', name: '힌트', color: '#ffe066' },
    time: { icon: '⏱️', name: '시간+', color: '#7dffb0' },
    freeze: { icon: '❄️', name: '프리즈', color: '#8fd8ff' }
  };
  var ITEM_KEYS = ['hint', 'time', 'freeze'];
  var CHARGE_UP = 3.2, CHARGE_DOWN = 1.0;
  var BOSS_DPS = 48;
  var COIN_CAP = 40;
  var START_TIME = 75, MAX_TIME = 99;
  var FONT = '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,-apple-system,sans-serif';
  var BOARD_TOP = 150, BOARD_H = 570, BOARD_W = 448;
  var BTN_Y = 752, BTN_H = 74;
  var BTN_RECTS = [
    { key: 'hint', x: 12, y: BTN_Y, w: 108, h: BTN_H },
    { key: 'time', x: 128, y: BTN_Y, w: 108, h: BTN_H },
    { key: 'freeze', x: 244, y: BTN_Y, w: 108, h: BTN_H },
    { key: 'reset', x: 360, y: BTN_Y, w: 108, h: BTN_H }
  ];

  /* ------------------------------------------------------------------ */
  /* 유틸                                                                */
  /* ------------------------------------------------------------------ */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOutBack(t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function ri(rng, a, b) { return a + Math.floor(rng() * (b - a + 1)); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
  function shuffle(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function hexA(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + clamp(a, 0, 1).toFixed(3) + ')';
  }
  function rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function polygon(ctx, cx, cy, r, n, rot) {
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var a = rot + i * Math.PI * 2 / n;
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
  }

  /* ------------------------------------------------------------------ */
  /* 난이도 곡선                                                         */
  /* ------------------------------------------------------------------ */
  function difficulty(lv) {
    var boss = lv % 5 === 0;
    return {
      boss: boss,
      cols: Math.min(8, 5 + Math.floor((lv - 1) / 3)),
      rows: Math.min(10, 6 + Math.floor((lv - 1) / 2)),
      turns: Math.min(8, 2 + Math.floor(lv / 2)),
      minTurns: Math.min(5, 1 + Math.floor(lv / 3)),
      crystals: boss ? 0 : Math.min(4, 1 + Math.floor((lv - 1) / 3)),
      movable: lv >= 3 ? Math.min(3, 1 + Math.floor((lv - 3) / 4)) : 0,
      prisms: lv >= 5,
      filters: lv >= 4,
      splitters: lv >= 6,
      portals: lv >= 9,
      blockers: lv >= 7 ? Math.min(3, 1 + Math.floor((lv - 7) / 4)) : 0,
      decoys: lv >= 2 ? Math.min(5, Math.floor(lv / 2)) : 0,
      walls: Math.min(6, Math.floor(lv / 2)),
      orbChance: lv >= 2 ? 0.55 : 0,
      emitters: lv >= 12 ? 2 : 1
    };
  }

  var pieceSeq = 0;
  function newPiece(type, x, y, o) {
    var p = {
      id: ++pieceSeq, type: type, x: x, y: y, state: 0, solState: 0, solX: x, solY: y,
      movable: false, rotatable: false, decoy: false, color: 'w', dir: 0, pairRef: null, pc: null,
      turns: 0, vis: 0, charge: 0, lit: false, pulse: 0, kind: null, bump: 0
    };
    if (o) for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) p[k] = o[k];
    return p;
  }

  /* ------------------------------------------------------------------ */
  /* 레이저 추적 (게임/생성기/검증 공용)                                  */
  /* ------------------------------------------------------------------ */
  function traceLevel(level, opts) {
    opts = opts || {};
    var cols = level.cols, rows = level.rows, useSol = !!opts.solution, block = opts.block || null;
    var grid = {}, i, p;
    for (i = 0; i < level.pieces.length; i++) {
      p = level.pieces[i];
      grid[(useSol ? p.solY : p.y) * cols + (useSol ? p.solX : p.x)] = p;
    }
    var res = { segs: [], lit: {}, orbs: {}, visited: {}, cellColors: {}, order: [], ends: [] };
    var queue = [], seen = {};
    for (i = 0; i < level.pieces.length; i++) {
      p = level.pieces[i];
      if (p.type === 'emitter') {
        var exx = useSol ? p.solX : p.x, eyy = useSol ? p.solY : p.y;
        queue.push({ x: exx, y: eyy, d: p.dir, c: p.color, sx: exx + 0.5, sy: eyy + 0.5 });
      }
    }
    var steps = 0, LIMIT = 5000;
    function seg(sx, sy, ex, ey, c) { res.segs.push({ x1: sx, y1: sy, x2: ex, y2: ey, c: c }); }
    function end(x, y, c, kind) { res.ends.push({ x: x, y: y, c: c, kind: kind }); }
    while (queue.length && steps < LIMIT) {
      var b = queue.shift();
      var x = b.x, y = b.y, d = b.d, c = b.c, sx = b.sx, sy = b.sy;
      for (;;) {
        if (++steps > LIMIT) { seg(sx, sy, x + 0.5, y + 0.5, c); break; }
        var nx = x + DX[d], ny = y + DY[d];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) {
          seg(sx, sy, x + 0.5 + DX[d] * 0.5, y + 0.5 + DY[d] * 0.5, c);
          end(x + 0.5 + DX[d] * 0.5, y + 0.5 + DY[d] * 0.5, c, 'edge');
          break;
        }
        var idx = ny * cols + nx, key = idx + ':' + d + ':' + c;
        if (seen[key]) { seg(sx, sy, nx + 0.5, ny + 0.5, c); break; }
        seen[key] = 1;
        if (block && block[idx]) {
          var bx = nx + 0.5 - DX[d] * 0.4, by = ny + 0.5 - DY[d] * 0.4;
          seg(sx, sy, bx, by, c); end(bx, by, c, 'block');
          break;
        }
        x = nx; y = ny;
        res.visited[idx] = 1;
        (res.cellColors[idx] || (res.cellColors[idx] = {}))[c] = 1;
        res.order.push(idx);
        p = grid[idx];
        if (!p) continue;
        var st = useSol ? p.solState : p.state, t = p.type;
        if (t === 'crystal') { if (p.color === 'w' || p.color === c) res.lit[p.id] = 1; continue; }
        if (t === 'orb') { res.orbs[p.id] = 1; continue; }
        if (t === 'wall' || t === 'emitter') {
          var wx = x + 0.5 - DX[d] * 0.5, wy = y + 0.5 - DY[d] * 0.5;
          seg(sx, sy, wx, wy, c); end(wx, wy, c, 'wall');
          break;
        }
        if (t === 'filter') {
          if (c === 'w' || c === p.color) {
            if (c !== p.color) { seg(sx, sy, x + 0.5, y + 0.5, c); sx = x + 0.5; sy = y + 0.5; c = p.color; }
            continue;
          }
          var fx = x + 0.5 - DX[d] * 0.3, fy = y + 0.5 - DY[d] * 0.3;
          seg(sx, sy, fx, fy, c); end(fx, fy, c, 'filter');
          break;
        }
        if (t === 'mirror' || t === 'splitter') {
          if (st === 1 || st === 3) {
            var nd = st === 1 ? (d ^ 1) : (3 - d);
            seg(sx, sy, x + 0.5, y + 0.5, c);
            if (t === 'splitter') queue.push({ x: x, y: y, d: d, c: c, sx: x + 0.5, sy: y + 0.5 });
            sx = x + 0.5; sy = y + 0.5; d = nd;
            continue;
          }
          var horiz = (d === 1 || d === 3);
          if ((st === 0 && horiz) || (st === 2 && !horiz)) continue;
          seg(sx, sy, x + 0.5, y + 0.5, c); end(x + 0.5, y + 0.5, c, 'mirror');
          break;
        }
        if (t === 'prism') {
          seg(sx, sy, x + 0.5, y + 0.5, c);
          sx = x + 0.5; sy = y + 0.5; d = st;
          continue;
        }
        if (t === 'portal') {
          var q = p.pairRef;
          if (!q) { seg(sx, sy, x + 0.5, y + 0.5, c); break; }
          seg(sx, sy, x + 0.5, y + 0.5, c);
          x = useSol ? q.solX : q.x; y = useSol ? q.solY : q.y;
          sx = x + 0.5; sy = y + 0.5;
          var qi = y * cols + x;
          res.visited[qi] = 1;
          (res.cellColors[qi] || (res.cellColors[qi] = {}))[c] = 1;
          continue;
        }
      }
    }
    return res;
  }

  /* 움직이는 장애물·보스 코어 진행 */
  function stepMovers(L, dt) {
    var list = L.blockers.slice();
    if (L.core) list.push(L.core);
    for (var i = 0; i < list.length; i++) {
      var m = list[i], n = m.cells.length - 1;
      if (n <= 0) continue;
      m.pos += m.dirSign * m.speed * dt;
      if (m.pos >= n) { m.pos = n; m.dirSign = -1; }
      if (m.pos <= 0) { m.pos = 0; m.dirSign = 1; }
    }
  }
  function blockMap(L) {
    var map = null;
    for (var i = 0; i < L.blockers.length; i++) {
      var b = L.blockers[i];
      map = map || {};
      map[b.cells[Math.round(b.pos)]] = 1;
    }
    return map;
  }
  function coreCell(L) { return L.core ? L.core.cells[Math.round(L.core.pos)] : -1; }
  function crystalsOf(L) { return L.pieces.filter(function (p) { return p.type === 'crystal'; }); }

  /* 해답 배치로 실제 시간 흐름(장애물 이동·충전·보스 HP)을 시뮬레이션 */
  function simulateSolution(L) {
    var movers = L.blockers.slice(); if (L.core) movers.push(L.core);
    var saved = movers.map(function (m) { return [m.pos, m.dirSign]; });
    var crys = crystalsOf(L), charge = {}, hp = L.core ? L.core.maxHp : 0, ok = false;
    var dt = 1 / 20, T = L.boss ? 110 : 30;
    for (var t = 0; t < T; t += dt) {
      stepMovers(L, dt);
      var tr = traceLevel(L, { solution: true, block: blockMap(L) });
      if (L.boss) {
        if (tr.visited[coreCell(L)]) hp -= BOSS_DPS * dt;
        if (hp <= 0) { ok = true; break; }
      } else {
        var all = true;
        for (var i = 0; i < crys.length; i++) {
          var id = crys[i].id, ch = charge[id] || 0;
          ch = tr.lit[id] ? Math.min(1, ch + CHARGE_UP * dt) : Math.max(0, ch - CHARGE_DOWN * dt);
          charge[id] = ch;
          if (ch < 1) all = false;
        }
        if (all && crys.length) { ok = true; break; }
      }
    }
    movers.forEach(function (m, i) { m.pos = saved[i][0]; m.dirSign = saved[i][1]; });
    return ok;
  }

  function verifyLevel(L) {
    var tr = traceLevel(L, { solution: true });
    if (L.boss) {
      if (!L.core) return false;
      if (!L.core.cells.some(function (i) { return tr.visited[i]; })) return false;
    } else {
      var crys = crystalsOf(L);
      if (!crys.length) return false;
      for (var i = 0; i < crys.length; i++) if (!tr.lit[crys[i].id]) return false;
    }
    return simulateSolution(L);
  }

  function isSolvedStatic(L) {
    var tr = traceLevel(L, {});
    if (L.boss) return L.core ? L.core.cells.some(function (i) { return tr.visited[i]; }) : false;
    var crys = crystalsOf(L);
    for (var i = 0; i < crys.length; i++) if (!tr.lit[crys[i].id]) return false;
    return crys.length > 0;
  }

  function visTarget(p) {
    if (p.type === 'prism') return (p.turns - 1) * Math.PI / 2;
    return -p.turns * Math.PI / 4;
  }

  /* ------------------------------------------------------------------ */
  /* 레벨 생성: 정답 경로를 그린 후 섞기                                  */
  /* ------------------------------------------------------------------ */
  function tryBuild(lv, cfg, rng) {
    var cols = cfg.cols, rows = cfg.rows, N = cols * rows, i, k;
    var L = { lv: lv, cols: cols, rows: rows, boss: cfg.boss, pieces: [], blockers: [], core: null, tracks: {}, lane: {}, solOrder: [] };
    var occ = []; for (i = 0; i < N; i++) occ.push(null);
    var mark = new Uint8Array(N);
    function inB(x, y) { return x >= 0 && y >= 0 && x < cols && y < rows; }
    function free(x, y) { return inB(x, y) && !occ[y * cols + x]; }
    function put(p) { occ[p.y * cols + p.x] = p; L.pieces.push(p); return p; }

    var queue = [];
    for (var e = 0; e < cfg.emitters; e++) {
      var placed = false;
      for (var tt = 0; tt < 24 && !placed; tt++) {
        var side = ri(rng, 0, 3), ex, ey, dir;
        if (side === 0) { ex = ri(rng, 0, cols - 1); ey = 0; dir = 2; }
        else if (side === 1) { ex = cols - 1; ey = ri(rng, 0, rows - 1); dir = 3; }
        else if (side === 2) { ex = ri(rng, 0, cols - 1); ey = rows - 1; dir = 0; }
        else { ex = 0; ey = ri(rng, 0, rows - 1); dir = 1; }
        if (occ[ey * cols + ex] || mark[ey * cols + ex]) continue;
        if (!free(ex + DX[dir], ey + DY[dir]) || mark[(ey + DY[dir]) * cols + ex + DX[dir]]) continue;
        var col = (e === 1 || (cfg.filters && rng() < 0.2)) ? pick(rng, FILTER_COLS) : 'w';
        put(newPiece('emitter', ex, ey, { dir: dir, color: col }));
        mark[ey * cols + ex] = 1;
        queue.push({ x: ex, y: ey, d: dir, c: col, turns: e === 0 ? cfg.turns : Math.max(2, cfg.turns - 3), first: true });
        placed = true;
      }
      if (!placed) return null;
    }

    var turnsMade = 0, counts = { split: 0, portal: 0, filter: 0 }, portalIdx = 0;
    while (queue.length) {
      var b = queue.shift();
      var x = b.x, y = b.y, d = b.d, c = b.c, turns = b.turns, first = b.first, guard = 0;
      while (guard++ < 30) {
        var span = (d === 0 || d === 2) ? rows : cols;
        var want = ri(rng, 1, Math.max(1, Math.ceil(span * 0.55))), s = 0;
        while (s < want) {
          var nx = x + DX[d], ny = y + DY[d];
          if (!free(nx, ny)) break;
          x = nx; y = ny; s++;
          var id = y * cols + x;
          mark[id]++;
          if (cfg.filters && c === 'w' && mark[id] === 1 && s < want && counts.filter < 2 && rng() < 0.2) {
            var fc = pick(rng, FILTER_COLS);
            put(newPiece('filter', x, y, { color: fc }));
            counts.filter++; c = fc;
          }
        }
        if (first && s === 0) return null;
        first = false;
        if (turns <= 0 || s === 0) break;
        var cid = y * cols + x;
        if (occ[cid] || mark[cid] !== 1) continue;
        var dirs = shuffle(rng, [(d + 1) % 4, (d + 3) % 4]), nd = -1;
        for (k = 0; k < dirs.length; k++) if (free(x + DX[dirs[k]], y + DY[dirs[k]])) { nd = dirs[k]; break; }
        if (nd < 0) { if (free(x + DX[d], y + DY[d])) continue; break; }
        var roll = rng();
        if (cfg.portals && counts.portal < 1 && roll < 0.24) {
          var cands = [];
          for (var yy = 0; yy < rows; yy++) for (var xx = 0; xx < cols; xx++) {
            var ii = yy * cols + xx;
            if (occ[ii] || mark[ii] || ii === cid) continue;
            if (!free(xx + DX[d], yy + DY[d])) continue;
            if (Math.abs(xx - x) + Math.abs(yy - y) < 3) continue;
            cands.push(ii);
          }
          if (cands.length) {
            var bi = pick(rng, cands), pbx = bi % cols, pby = (bi / cols) | 0;
            var pcol = PORTAL_COLORS[portalIdx++ % PORTAL_COLORS.length];
            var pa = put(newPiece('portal', x, y, { pc: pcol }));
            var pb = put(newPiece('portal', pbx, pby, { pc: pcol }));
            pa.pairRef = pb; pb.pairRef = pa;
            mark[bi]++; x = pbx; y = pby;
            counts.portal++; turns--; turnsMade++;
            continue;
          }
        }
        if (cfg.splitters && counts.split < 2 && turns >= 2 && roll >= 0.24 && roll < 0.46 && free(x + DX[d], y + DY[d])) {
          var sp = put(newPiece('splitter', x, y, { rotatable: true }));
          sp.solState = (nd === (d ^ 1)) ? 1 : 3;
          L.solOrder.push(sp);
          queue.push({ x: x, y: y, d: d, c: c, turns: Math.floor(turns / 2), first: false });
          counts.split++; d = nd; turns--; turnsMade++;
          continue;
        }
        if (cfg.prisms && roll >= 0.46 && roll < 0.68) {
          var pr = put(newPiece('prism', x, y, { rotatable: true }));
          pr.solState = nd; L.solOrder.push(pr);
          d = nd; turns--; turnsMade++;
          continue;
        }
        var m = put(newPiece('mirror', x, y, { rotatable: true }));
        m.solState = (nd === (d ^ 1)) ? 1 : 3;
        L.solOrder.push(m);
        d = nd; turns--; turnsMade++;
      }
    }
    if (turnsMade < cfg.minTurns) return null;

    // 실제 추적으로 정답 경로 확보
    var tr = traceLevel(L, { solution: true });
    var solSet = {}, uniq = [];
    for (i = 0; i < tr.order.length; i++) if (!solSet[tr.order[i]]) { solSet[tr.order[i]] = 1; uniq.push(tr.order[i]); }
    if (uniq.length < 4) return null;

    // 크리스탈
    if (cfg.crystals > 0) {
      var start = Math.floor(uniq.length * 0.3);
      var cand = uniq.filter(function (idx, n) { return !occ[idx] && n >= start; });
      if (cand.length < cfg.crystals) return null;
      var tail = cand.slice(Math.floor(cand.length * 0.6));
      var chosen = [pick(rng, tail.length ? tail : cand)];
      var rest = shuffle(rng, cand.filter(function (v) { return v !== chosen[0]; }));
      while (chosen.length < cfg.crystals && rest.length) chosen.push(rest.pop());
      chosen.forEach(function (idx) {
        var keys = Object.keys(tr.cellColors[idx] || { w: 1 });
        var colored = keys.filter(function (kk) { return kk !== 'w'; });
        var cc = colored.length ? pick(rng, colored) : 'w';
        put(newPiece('crystal', idx % cols, (idx / cols) | 0, { color: cc }));
      });
    }

    // 보스 레인 (정답 경로와 교차)
    if (cfg.boss) {
      var laneCells = null;
      var lc = shuffle(rng, uniq.filter(function (idx) { return !occ[idx]; }));
      for (k = 0; k < lc.length && !laneCells; k++) {
        var li = lc[k], lx = li % cols, ly = (li / cols) | 0, first2 = rng() < 0.5 ? 1 : 0;
        for (var ax = 0; ax < 2 && !laneCells; ax++) {
          var horiz = ax === 0 ? first2 : 1 - first2;
          var ddx = horiz ? 1 : 0, ddy = horiz ? 0 : 1, cells = [li];
          var fx2 = lx, fy2 = ly, n2 = 0;
          while (n2 < 3) { fx2 += ddx; fy2 += ddy; if (!free(fx2, fy2)) break; cells.push(fy2 * cols + fx2); n2++; }
          var bx2 = lx, by2 = ly; n2 = 0;
          while (n2 < 3) { bx2 -= ddx; by2 -= ddy; if (!free(bx2, by2)) break; cells.unshift(by2 * cols + bx2); n2++; }
          if (cells.length >= 3) laneCells = cells;
        }
      }
      if (!laneCells) return null;
      var hp = 100 + Math.min(lv, 40) * 5;
      L.core = { cells: laneCells, pos: rng() < 0.5 ? 0 : laneCells.length - 1, dirSign: 1, speed: 0.9 + Math.min(lv, 40) * 0.02, hp: hp, maxHp: hp, hitT: 0 };
      laneCells.forEach(function (v) { L.lane[v] = 1; });
    }

    // 움직이는 장애물 (정답 경로를 최대 1칸 가로지름)
    for (var bk = 0; bk < cfg.blockers; bk++) {
      for (var tries = 0; tries < 50; tries++) {
        var si = ri(rng, 0, N - 1);
        if (occ[si] || solSet[si] || L.tracks[si] || L.lane[si]) continue;
        var hz = rng() < 0.5, tdx = hz ? 1 : 0, tdy = hz ? 0 : 1;
        var tcells = [si], tcx = si % cols, tcy = (si / cols) | 0, len = ri(rng, 2, 4), crossed = 0;
        var allowCross = rng() < 0.4;
        while (tcells.length < len) {
          tcx += tdx; tcy += tdy;
          if (!inB(tcx, tcy)) break;
          var ci = tcy * cols + tcx;
          if (occ[ci] || L.tracks[ci] || L.lane[ci]) break;
          if (solSet[ci]) { if (!allowCross || crossed) break; crossed++; }
          tcells.push(ci);
        }
        if (solSet[tcells[tcells.length - 1]]) { /* 끝칸이 경로면 머무르는 시간이 길어 피함 */ tcells.pop(); }
        if (tcells.length < 2) continue;
        tcells.forEach(function (v) { L.tracks[v] = 1; });
        L.blockers.push({ cells: tcells, pos: 0, dirSign: 1, speed: 0.9 + rng() * 0.7 });
        break;
      }
    }

    function randEmpty(allowSol) {
      for (var t2 = 0; t2 < 80; t2++) {
        var r2 = ri(rng, 0, N - 1);
        if (occ[r2] || L.tracks[r2] || L.lane[r2] || mark[r2] && !allowSol) continue;
        if (!allowSol && solSet[r2]) continue;
        return r2;
      }
      return -1;
    }
    for (k = 0; k < cfg.walls; k++) {
      var wi = randEmpty(false);
      if (wi >= 0) put(newPiece('wall', wi % cols, (wi / cols) | 0));
    }
    for (k = 0; k < cfg.decoys; k++) {
      var di = randEmpty(false);
      if (di < 0) continue;
      var dtp = cfg.prisms && rng() < 0.3 ? 'prism' : 'mirror';
      var dp = put(newPiece(dtp, di % cols, (di / cols) | 0, { rotatable: true, decoy: true }));
      dp.state = dp.solState = ri(rng, 0, 3);
    }
    if (rng() < cfg.orbChance) {
      var oc = uniq.filter(function (idx) { return !occ[idx] && !L.lane[idx]; });
      if (oc.length > 2) {
        var oi = pick(rng, oc.slice(1));
        put(newPiece('orb', oi % cols, (oi / cols) | 0, { kind: pick(rng, ITEM_KEYS) }));
      }
    }

    // 이동형 조각 재배치
    var movCands = shuffle(rng, L.solOrder.filter(function (p) { return p.type === 'mirror' || p.type === 'prism'; }));
    for (k = 0; k < cfg.movable && k < movCands.length; k++) {
      var mp = movCands[k], mi = randEmpty(true);
      if (mi < 0) continue;
      occ[mp.y * cols + mp.x] = null;
      mp.x = mi % cols; mp.y = (mi / cols) | 0;
      occ[mi] = mp; mp.movable = true;
    }

    // 회전 섞기
    var rot = L.pieces.filter(function (p) { return p.rotatable && !p.decoy; });
    var scrambled = false;
    for (var sc = 0; sc < 14 && !scrambled; sc++) {
      rot.forEach(function (p) {
        if (rng() < 0.85) { var sv; do { sv = ri(rng, 0, 3); } while (sv === p.solState); p.state = sv; }
        else p.state = p.solState;
      });
      if (!isSolvedStatic(L)) scrambled = true;
    }
    if (!scrambled && !L.boss) return null;
    L.pieces.forEach(function (p) { p.turns = p.state; p.vis = visTarget(p); });

    if (!verifyLevel(L)) return null;
    L.initial = L.pieces.map(function (p) { return { p: p, x: p.x, y: p.y, state: p.state, turns: p.turns }; });
    return L;
  }

  function fallbackLevel(lv) {
    var L = { lv: lv, cols: 5, rows: 6, boss: false, pieces: [], blockers: [], core: null, tracks: {}, lane: {}, solOrder: [] };
    L.pieces.push(newPiece('emitter', 0, 2, { dir: 1, color: 'w' }));
    var m = newPiece('mirror', 3, 2, { rotatable: true, solState: 3, state: 0 });
    L.pieces.push(m); L.solOrder.push(m);
    L.pieces.push(newPiece('crystal', 3, 5, { color: 'w' }));
    L.pieces.forEach(function (p) { p.turns = p.state; p.vis = visTarget(p); });
    L.initial = L.pieces.map(function (p) { return { p: p, x: p.x, y: p.y, state: p.state, turns: p.turns }; });
    return L;
  }

  function generateLevel(lv, seed) {
    var cfg = difficulty(lv);
    for (var attempt = 0; attempt < 400; attempt++) {
      var rng = makeRng((seed + attempt * 7919 + lv * 104729) >>> 0);
      var L = tryBuild(lv, cfg, rng);
      if (L) { L.seed = seed; L.attempts = attempt + 1; return L; }
    }
    if (cfg.boss) {
      // 보스 생성이 계속 실패하면 일반 레벨로 대체
      var cfg2 = difficulty(lv); cfg2.boss = false; cfg2.crystals = 2;
      for (var a2 = 0; a2 < 200; a2++) {
        var L2 = tryBuild(lv, cfg2, makeRng((seed + a2 * 31337) >>> 0));
        if (L2) return L2;
      }
    }
    return fallbackLevel(lv);
  }

  /* ------------------------------------------------------------------ */
  /* 허브 카드 프리뷰                                                     */
  /* ------------------------------------------------------------------ */
  var previewLevel = null;
  function getPreviewLevel() {
    if (previewLevel) return previewLevel;
    var L = { lv: 0, cols: 6, rows: 5, boss: false, pieces: [], blockers: [], core: null, tracks: {}, lane: {}, solOrder: [] };
    L.pieces.push(newPiece('emitter', 0, 2, { dir: 1, color: 'w' }));
    L.pieces.push(newPiece('mirror', 3, 2, { rotatable: true }));
    L.pieces.push(newPiece('mirror', 3, 0, { rotatable: true, state: 3 }));
    L.pieces.push(newPiece('mirror', 3, 4, { rotatable: true, state: 1 }));
    L.pieces.push(newPiece('filter', 4, 0, { color: 'r' }));
    L.pieces.push(newPiece('crystal', 5, 0, { color: 'r' }));
    L.pieces.push(newPiece('crystal', 5, 4, { color: 'w' }));
    previewLevel = L;
    return L;
  }

  function preview(ctx, w, h, t) {
    if (!ctx || !(w > 0) || !(h > 0)) return;
    var s = typeof t === 'number' && isFinite(t) ? (t > 5000 ? t / 1000 : t) : 0;
    ctx.save();
    try {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#12002e'); g.addColorStop(1, '#020013');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 패럴랙스 별 & 그리드
      for (var i = 0; i < 26; i++) {
        var sx = ((i * 97.3 + s * (8 + (i % 3) * 10)) % (w + 20)) - 10;
        var sy = (i * 53.7) % h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(200,107,255,.7)' : 'rgba(126,249,255,.55)';
        ctx.fillRect(sx, sy, 1.6, 1.6);
      }
      ctx.strokeStyle = 'rgba(255,61,200,.22)'; ctx.lineWidth = 1;
      for (var gl = 0; gl < 6; gl++) {
        var pp = ((gl + s * 0.7) % 6) / 6, gy = h * 0.72 + pp * pp * h * 0.3;
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }
      var L = getPreviewLevel();
      var phase = Math.floor(s / 1.6) % 2;
      L.pieces[1].state = phase ? 1 : 3;
      var cs = Math.min(w * 0.86 / L.cols, h * 0.8 / L.rows);
      var ox = (w - cs * L.cols) / 2, oy = (h - cs * L.rows) / 2;
      ctx.strokeStyle = 'rgba(126,249,255,.12)';
      for (var gx = 0; gx <= L.cols; gx++) { ctx.beginPath(); ctx.moveTo(ox + gx * cs, oy); ctx.lineTo(ox + gx * cs, oy + L.rows * cs); ctx.stroke(); }
      for (var gy2 = 0; gy2 <= L.rows; gy2++) { ctx.beginPath(); ctx.moveTo(ox, oy + gy2 * cs); ctx.lineTo(ox + L.cols * cs, oy + gy2 * cs); ctx.stroke(); }
      var tr = traceLevel(L, {});
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      var passes = [[cs * 0.34, 0.16], [cs * 0.16, 0.35], [cs * 0.06, 1]];
      for (var pi = 0; pi < passes.length; pi++) {
        ctx.lineWidth = passes[pi][0];
        for (var k = 0; k < tr.segs.length; k++) {
          var sg = tr.segs[k];
          ctx.globalAlpha = passes[pi][1];
          ctx.strokeStyle = pi === 2 ? BEAM[sg.c] : GLOW[sg.c];
          ctx.beginPath(); ctx.moveTo(ox + sg.x1 * cs, oy + sg.y1 * cs); ctx.lineTo(ox + sg.x2 * cs, oy + sg.y2 * cs); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      for (var q = 0; q < L.pieces.length; q++) {
        var p = L.pieces[q], cx = ox + (p.x + 0.5) * cs, cy = oy + (p.y + 0.5) * cs;
        if (p.type === 'emitter') {
          ctx.fillStyle = '#1b0d3a'; ctx.strokeStyle = '#7ef9ff'; ctx.lineWidth = 2;
          polygon(ctx, cx, cy, cs * 0.36, 6, s); ctx.fill(); ctx.stroke();
        } else if (p.type === 'mirror') {
          var a = -p.state * Math.PI / 4;
          ctx.strokeStyle = '#ff6ef2'; ctx.lineWidth = cs * 0.1; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(cx - Math.cos(a) * cs * 0.38, cy - Math.sin(a) * cs * 0.38); ctx.lineTo(cx + Math.cos(a) * cs * 0.38, cy + Math.sin(a) * cs * 0.38); ctx.stroke();
        } else if (p.type === 'filter') {
          ctx.fillStyle = hexA(BEAM.r, 0.3); ctx.fillRect(cx - cs * 0.3, cy - cs * 0.3, cs * 0.6, cs * 0.6);
        } else if (p.type === 'crystal') {
          var on = !!tr.lit[p.id], pul = 1 + Math.sin(s * 6) * 0.08 * (on ? 1 : 0);
          ctx.fillStyle = on ? BEAM[p.color] : hexA(GLOW[p.color], 0.35);
          ctx.beginPath(); ctx.moveTo(cx, cy - cs * 0.34 * pul); ctx.lineTo(cx + cs * 0.24 * pul, cy); ctx.lineTo(cx, cy + cs * 0.34 * pul); ctx.lineTo(cx - cs * 0.24 * pul, cy); ctx.closePath(); ctx.fill();
          if (on) {
            ctx.strokeStyle = hexA(GLOW[p.color], 0.6 - ((s * 1.5) % 1) * 0.6); ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx, cy, cs * (0.3 + ((s * 1.5) % 1) * 0.4), 0, Math.PI * 2); ctx.stroke();
          }
        }
      }
      ctx.fillStyle = '#eafcff';
      ctx.font = '700 ' + Math.max(10, Math.round(h * 0.075)) + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillText('🔦 NEON LASER', w / 2, h - h * 0.05);
    } catch (err) { /* 프리뷰는 실패해도 허브를 깨지 않음 */ }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* 스타일                                                              */
  /* ------------------------------------------------------------------ */
  function buildCss() {
    var S = '.' + SCOPE;
    return [
      S + '{position:relative;width:100%;height:100%;overflow:hidden;background:#04000d;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';color:#eafcff}',
      S + ' [hidden]{display:none!important}',
      S + ' canvas.nl-cv{position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none;outline:none}',
      S + ' .nl-layer{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,0,14,.55);z-index:3}',
      S + ' .nl-card{width:min(88%,390px);max-height:90%;overflow:auto;box-sizing:border-box;padding:22px 20px 20px;border-radius:20px;background:linear-gradient(160deg,rgba(24,8,58,.94),rgba(6,2,22,.94));border:1px solid rgba(126,249,255,.55);box-shadow:0 0 28px rgba(126,249,255,.35),0 0 60px rgba(200,107,255,.25),inset 0 0 30px rgba(200,107,255,.16);text-align:center;animation:' + SCOPE + '-pop .35s cubic-bezier(.2,1.4,.4,1)}',
      S + ' .nl-icon{font-size:44px;line-height:1;filter:drop-shadow(0 0 10px #7ef9ff)}',
      S + ' .nl-card h2{margin:8px 0 4px;font-size:22px;letter-spacing:.5px;color:#fff;text-shadow:0 0 10px #ff4df0,0 0 22px #7ef9ff}',
      S + ' .nl-sub{margin:0 0 12px;font-size:14px;color:#bfefff}',
      S + ' .nl-tut{list-style:none;margin:0 0 16px;padding:0;text-align:left;font-size:13px;line-height:1.55}',
      S + ' .nl-tut li{padding:5px 8px;margin:4px 0;border-radius:10px;background:rgba(126,249,255,.07);border:1px solid rgba(126,249,255,.14)}',
      S + ' .nl-tut b{color:#7ef9ff}',
      S + ' .nl-btn{appearance:none;border:0;cursor:pointer;font:700 17px ' + FONT + ';color:#14001f;padding:13px 30px;border-radius:999px;background:linear-gradient(90deg,#7ef9ff,#ff6ef2);box-shadow:0 0 18px rgba(255,110,242,.6);transition:transform .12s}',
      S + ' .nl-btn:active{transform:scale(.95)}',
      S + ' .nl-score{font-size:44px;font-weight:800;margin:6px 0 10px;color:#fff;text-shadow:0 0 14px #ff4df0,0 0 30px #7ef9ff}',
      S + ' .nl-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:0 0 16px}',
      S + ' .nl-stat{padding:9px 6px;border-radius:12px;background:rgba(126,249,255,.08);border:1px solid rgba(126,249,255,.18);font-size:12px;color:#bfefff}',
      S + ' .nl-stat b{display:block;font-size:19px;color:#fff;margin-top:2px}',
      S + ' .nl-new{color:#ffe04a;font-weight:800;margin:-4px 0 10px;text-shadow:0 0 10px #ffc400}',
      '@keyframes ' + SCOPE + '-pop{from{transform:scale(.8);opacity:0}to{transform:scale(1);opacity:1}}'
    ].join('\n');
  }

  /* ------------------------------------------------------------------ */
  /* 게임 인스턴스                                                        */
  /* ------------------------------------------------------------------ */
  function create(root, api) {
    api = api || {};
    var destroyed = false, listeners = [], timers = [], rafId = 0, ro = null;
    var doc = (root && root.ownerDocument) || document;
    var win = doc.defaultView || window;

    function on(target, type, fn, opts) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, opts);
      listeners.push([target, type, fn, opts]);
    }
    function later(fn, ms) {
      var id = setTimeout(function () {
        timers = timers.filter(function (x) { return x !== id; });
        if (!destroyed) fn();
      }, ms);
      timers.push(id);
      return id;
    }
    function callApi(name) {
      var args = Array.prototype.slice.call(arguments, 1);
      try { if (api && typeof api[name] === 'function') return api[name].apply(api, args); } catch (e) { /* 포털 오류 무시 */ }
      return undefined;
    }
    var sfxCd = {};
    function sfx(name, gap) {
      var now = S ? S.t : 0;
      if (gap && sfxCd[name] != null && now - sfxCd[name] < gap) return;
      sfxCd[name] = now;
      try { if (api && api.sfx && typeof api.sfx[name] === 'function') api.sfx[name](); } catch (e) { /* 무시 */ }
    }

    // ---- DOM 구성 ----
    var styleEl = doc.createElement('style');
    styleEl.setAttribute('data-gl', GAME_ID);
    styleEl.textContent = buildCss();
    (doc.head || doc.documentElement).appendChild(styleEl);

    var wrap = doc.createElement('div');
    wrap.className = SCOPE;
    var canvas = doc.createElement('canvas');
    canvas.className = 'nl-cv';
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('aria-label', '네온 레이저 반사 퍼즐 게임 화면');
    wrap.appendChild(canvas);

    var startLayer = doc.createElement('div');
    startLayer.className = 'nl-layer';
    startLayer.innerHTML =
      '<div class="nl-card">' +
      '<div class="nl-icon">🔦</div>' +
      '<h2>네온 레이저 반사 퍼즐</h2>' +
      '<p class="nl-sub">빛을 꺾어 모든 크리스탈을 밝혀라!</p>' +
      '<ul class="nl-tut">' +
      '<li><b>탭</b> 거울·프리즘을 회전 (거울은 45°씩)</li>' +
      '<li><b>드래그</b> 점선 테두리 조각(이동형)을 다른 칸으로 옮기기</li>' +
      '<li>💎 크리스탈에 <b>같은 색</b> 빛을 잠깐 비춰 충전하면 클리어</li>' +
      '<li>🎨 필터는 흰빛을 물들이고, 🌀 포털은 빛을 순간이동, ◇ 스플리터는 빛을 둘로 나눔</li>' +
      '<li>⚡ 빠르게 연속 클리어하면 콤보 → 🔥 <b>FEVER</b> 점수 x2~x3</li>' +
      '<li>👾 5스테이지마다 움직이는 <b>보스 코어</b>를 레이저로 파괴!</li>' +
      '<li>💡 힌트 · ⏱️ 시간+ · ❄️ 프리즈 — 빛으로 아이템 구슬을 맞히면 획득</li>' +
      '<li>⌨️ 방향키 이동 · Space/Enter 회전 · X 집기/놓기 · R 리셋 · 1/2/3 아이템</li>' +
      '</ul>' +
      '<button type="button" class="nl-btn" data-act="start">게임 시작</button>' +
      '</div>';
    wrap.appendChild(startLayer);

    var resultLayer = doc.createElement('div');
    resultLayer.className = 'nl-layer';
    resultLayer.hidden = true;
    resultLayer.innerHTML =
      '<div class="nl-card">' +
      '<div class="nl-icon">⏱️</div>' +
      '<h2>타임 오버!</h2>' +
      '<div class="nl-score" data-r="score">0</div>' +
      '<div class="nl-new" data-r="new" hidden>🏆 최고 기록 갱신!</div>' +
      '<div class="nl-stats">' +
      '<div class="nl-stat">도달 레벨<b data-r="lv">1</b></div>' +
      '<div class="nl-stat">클리어<b data-r="cleared">0</b></div>' +
      '<div class="nl-stat">최대 콤보<b data-r="combo">0</b></div>' +
      '<div class="nl-stat">보스 격파<b data-r="boss">0</b></div>' +
      '<div class="nl-stat">FEVER 횟수<b data-r="fever">0</b></div>' +
      '<div class="nl-stat">획득 코인<b data-r="coins">0</b></div>' +
      '</div>' +
      '<button type="button" class="nl-btn" data-act="restart">다시 도전</button>' +
      '</div>';
    wrap.appendChild(resultLayer);
    if (root && typeof root.appendChild === 'function') root.appendChild(wrap);

    var startBtn = startLayer.querySelector('[data-act="start"]');
    var restartBtn = resultLayer.querySelector('[data-act="restart"]');
    function rField(name) { return resultLayer.querySelector('[data-r="' + name + '"]'); }

    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }

    // ---- 상태 ----
    var dpr = 1, scale = 1, offX = 0, offY = 0, cssW = VW, cssH = VH;
    var S = null, level = null, curTrace = null, LY = { cs: 60, ox: 0, oy: BOARD_TOP };
    var parts = [], rings = [], floaters = [], trails = [];
    var bgStars = [], bgShapes = [];
    var bestKnown = 0;
    var seedBase = (Math.random() * 1e9) >>> 0;
    (function initBg() {
      var r = makeRng(seedBase ^ 0x5bd1e995);
      for (var i = 0; i < 90; i++) bgStars.push({ x: r() * 1, y: r() * 1, z: 0.2 + r() * 0.8, s: 0.6 + r() * 1.8, hue: r() < 0.3 ? 1 : 0 });
      for (var j = 0; j < 9; j++) bgShapes.push({ x: r(), y: r(), r: 14 + r() * 34, n: 3 + Math.floor(r() * 4), sp: 0.3 + r() * 0.7, rot: r() * 6.28, c: r() < 0.5 ? '#ff4df0' : '#7ef9ff' });
    })();

    function freshState() {
      return {
        mode: 'ready', paused: false, t: 0, bgT: 0, score: 0, lv: 1, time: START_TIME,
        combo: 0, maxCombo: 0, fever: 0, feverCount: 0, cleared: 0, bossKills: 0, levelT: 0,
        items: { hint: 1, time: 1, freeze: 1 }, freeze: 0, transT: 0, coinsGiven: 0, played: false,
        cursor: { x: 0, y: 0 }, grab: null, drag: null, kbd: false, shake: 0, flash: 0, flashColor: '#ffffff',
        banner: null, bossPulseT: 7, bossWarn: null, lastSig: '', lastSegs: null, hintFx: null, btnFx: {}, lowTick: -1
      };
    }
    S = freshState();

    function feverMul() { return S.fever > 0 ? (S.combo >= 6 ? 3 : 2) : 1; }

    // ---- 레이아웃 ----
    function resize() {
      if (destroyed) return;
      var r = null;
      try { r = wrap.getBoundingClientRect(); } catch (e) { r = null; }
      var cw = (r && r.width) || wrap.clientWidth || (root && root.clientWidth) || VW;
      var ch = (r && r.height) || wrap.clientHeight || (root && root.clientHeight) || VH;
      cw = Math.max(1, cw); ch = Math.max(1, ch);
      dpr = Math.min(2, win.devicePixelRatio || 1);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      cssW = cw; cssH = ch;
      scale = Math.min(cw / VW, ch / VH);
      offX = (cw - VW * scale) / 2;
      offY = (ch - VH * scale) / 2;
    }
    function layoutBoard() {
      if (!level) return;
      var cs = Math.floor(Math.min(BOARD_W / level.cols, BOARD_H / level.rows));
      LY.cs = cs;
      LY.ox = Math.round((VW - cs * level.cols) / 2);
      LY.oy = Math.round(BOARD_TOP + (BOARD_H - cs * level.rows) / 2);
    }
    function cellCenter(x, y) { return { x: LY.ox + (x + 0.5) * LY.cs, y: LY.oy + (y + 0.5) * LY.cs }; }
    function pieceAt(x, y) {
      if (!level) return null;
      for (var i = 0; i < level.pieces.length; i++) { var p = level.pieces[i]; if (p.x === x && p.y === y) return p; }
      return null;
    }
    function inBoard(x, y) { return level && x >= 0 && y >= 0 && x < level.cols && y < level.rows; }

    // ---- 이펙트 ----
    function burst(x, y, color, n, power) {
      n = n || 16; power = power || 1;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = (60 + Math.random() * 220) * power;
        parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.4 + Math.random() * 0.5, max: 0.9, color: color, size: 1.5 + Math.random() * 3 });
      }
      if (parts.length > 600) parts.splice(0, parts.length - 600);
    }
    function ring(x, y, color, maxR, life, w) { rings.push({ x: x, y: y, r: 4, maxR: maxR || 80, life: life || 0.6, max: life || 0.6, color: color, w: w || 4 }); }
    function floater(x, y, text, color, size) { floaters.push({ x: x, y: y, text: text, color: color || '#fff', life: 1.1, max: 1.1, size: size || 22 }); }
    function banner(text, sub, color) { S.banner = { text: text, sub: sub || '', t: 0, max: 1.6, color: color || '#7ef9ff' }; }
    function addShake(v) { S.shake = Math.min(14, Math.max(S.shake, v)); }

    function markPlay() {
      if (!S.played) { S.played = true; callApi('addPlay'); }
    }

    // ---- 레벨 진행 ----
    function loadLevel(lv) {
      level = generateLevel(lv, seedBase + lv * 1013);
      layoutBoard();
      S.levelT = 0; S.grab = null; S.drag = null; S.bossWarn = null;
      S.bossPulseT = Math.max(5.5, 8 - lv * 0.05);
      S.lastSig = ''; S.lastSegs = null; trails.length = 0;
      var em = level.pieces.filter(function (p) { return p.type === 'emitter'; })[0];
      S.cursor.x = em ? clamp(em.x + DX[em.dir], 0, level.cols - 1) : 0;
      S.cursor.y = em ? clamp(em.y + DY[em.dir], 0, level.rows - 1) : 0;
      if (level.boss) { banner('⚠ BOSS STAGE', '움직이는 코어에 레이저를 맞혀라!', '#ff4d7a'); sfx('fever'); }
      else banner('LEVEL ' + lv, describeLevel(lv), '#7ef9ff');
      curTrace = traceLevel(level, { block: blockMap(level) });
    }
    function describeLevel(lv) {
      if (lv === 4) return 'NEW · 🎨 컬러 필터';
      if (lv === 3) return 'NEW · 이동형 조각 (드래그)';
      if (lv === 6) return 'NEW · ◇ 스플리터';
      if (lv === 7) return 'NEW · 움직이는 장애물';
      if (lv === 9) return 'NEW · 🌀 포털';
      if (lv === 12) return 'NEW · 듀얼 발사기';
      if (lv === 2) return '빛으로 아이템 구슬을 맞혀보자';
      return lv === 1 ? '거울을 탭해 빛을 크리스탈로!' : '시간 안에 계속 클리어!';
    }
    function resetLevel() {
      if (!level || !level.initial) return;
      level.initial.forEach(function (s) { s.p.x = s.x; s.p.y = s.y; s.p.state = s.state; s.p.turns = s.turns; });
      level.pieces.forEach(function (p) { if (p.type === 'crystal') p.charge = 0; });
      S.grab = null; S.drag = null;
      var c = cellCenter(level.cols / 2 - 0.5, level.rows / 2 - 0.5);
      ring(c.x, c.y, '#7ef9ff', 260, 0.5, 3);
      floater(c.x, LY.oy - 10, '↺ 리셋', '#7ef9ff', 20);
      sfx('tap');
    }

    function startGame() {
      var keepBest = bestKnown;
      S = freshState();
      bestKnown = keepBest;
      S.mode = 'play';
      parts.length = 0; rings.length = 0; floaters.length = 0; trails.length = 0;
      startLayer.hidden = true; resultLayer.hidden = true;
      seedBase = (Math.random() * 1e9) >>> 0;
      loadLevel(1);
      sfx('tap');
      try { canvas.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    }

    function levelClear() {
      if (S.mode !== 'play') return;
      var lt = S.levelT, cells = level.cols * level.rows;
      var window_ = 11 + cells * 0.07 + (level.boss ? 20 : 0);
      S.combo = lt <= window_ ? S.combo + 1 : 1;
      S.maxCombo = Math.max(S.maxCombo, S.combo);
      var fever0 = S.fever > 0;
      if (S.combo >= 3 && !fever0) {
        S.fever = 12; S.feverCount++;
        banner('🔥 FEVER TIME', '점수 x' + (S.combo >= 6 ? 3 : 2), '#ffb03d');
        sfx('fever');
      } else if (fever0 && S.combo % 3 === 0) {
        S.fever = Math.min(20, S.fever + 4);
      }
      var base = 100 + 25 * S.lv;
      if (level.boss) base *= 3;
      var speed = Math.round(Math.max(0, 20 - lt) * 15);
      var comboMul = 1 + Math.min(S.combo - 1, 10) * 0.1;
      var gain = Math.round((base + speed) * comboMul * feverMul());
      S.score += gain;
      S.cleared++;
      var tb = level.boss ? 15 : Math.max(5, 8.5 - S.lv * 0.15);
      S.time = Math.min(MAX_TIME, S.time + tb);
      if (level.boss) {
        S.bossKills++;
        var reward = ITEM_KEYS[S.bossKills % 3];
        S.items[reward]++;
        floater(VW / 2, BOARD_TOP + 70, ITEM_DEFS[reward].icon + ' ' + ITEM_DEFS[reward].name + ' +1', ITEM_DEFS[reward].color, 22);
        var cc = cellCenter(level.core.cells[Math.round(level.core.pos)] % level.cols, (level.core.cells[Math.round(level.core.pos)] / level.cols) | 0);
        burst(cc.x, cc.y, '#ff4d7a', 70, 1.6); burst(cc.x, cc.y, '#ffe04a', 40, 1.2);
        ring(cc.x, cc.y, '#ff4d7a', 320, 0.9, 7); ring(cc.x, cc.y, '#ffe04a', 220, 0.7, 4);
        addShake(14);
      }
      level.pieces.forEach(function (p) {
        if (p.type !== 'crystal') return;
        var c = cellCenter(p.x, p.y);
        burst(c.x, c.y, GLOW[p.color], 30, 1.2);
        ring(c.x, c.y, GLOW[p.color], 140, 0.7, 5);
      });
      var mid = cellCenter(level.cols / 2 - 0.5, level.rows / 2 - 0.5);
      ring(mid.x, mid.y, S.fever > 0 ? '#ffb03d' : '#7ef9ff', 420, 0.8, 3);
      floater(VW / 2, BOARD_TOP + 20, '+' + gain + (feverMul() > 1 ? '  (x' + feverMul() + ')' : ''), S.fever > 0 ? '#ffcf6b' : '#ffffff', 30);
      floater(VW / 2, BOARD_TOP + 52, '⏱️ +' + tb.toFixed(1) + '초', '#7dffb0', 18);
      if (S.combo >= 2) { floater(VW / 2, BOARD_TOP + 106, S.combo + ' COMBO!', '#ff6ef2', 24); sfx('combo'); }
      sfx('score');
      addShake(level.boss ? 14 : 7);
      S.flash = 0.35; S.flashColor = S.fever > 0 ? '#ffb03d' : '#7ef9ff';
      S.grab = null; S.drag = null;
      S.mode = 'clear'; S.transT = level.boss ? 1.5 : 1.05;
    }

    function gameOver() {
      if (S.mode === 'over') return;
      S.mode = 'over'; S.grab = null; S.drag = null;
      var earned = Math.min(COIN_CAP - S.coinsGiven, Math.floor(S.score / 300) + S.cleared + S.bossKills * 2);
      earned = Math.max(0, earned | 0);
      if (earned > 0) { callApi('addCoins', earned); S.coinsGiven += earned; }
      var isNew = S.score > bestKnown;
      if (isNew) bestKnown = S.score;
      callApi('setBest', S.score);
      sfx('over');
      addShake(10);
      S.flash = 0.4; S.flashColor = '#ff4d7a';
      banner('TIME OVER', '', '#ff4d7a');
      var set = function (k, v) { var el = rField(k); if (el) el.textContent = String(v); };
      set('score', S.score.toLocaleString ? S.score.toLocaleString('ko-KR') : S.score);
      set('lv', S.lv); set('cleared', S.cleared); set('combo', S.maxCombo);
      set('boss', S.bossKills); set('fever', S.feverCount); set('coins', '🪙 ' + S.coinsGiven);
      var nw = rField('new'); if (nw) nw.hidden = !(isNew && S.score > 0);
      later(function () { resultLayer.hidden = false; }, 950);
    }

    // ---- 조작 ----
    function rotatePiece(p, silent) {
      if (!p || !p.rotatable) return false;
      p.turns++;
      p.state = ((p.turns % 4) + 4) % 4;
      p.bump = 1;
      if (!silent) {
        markPlay();
        var c = cellCenter(p.x, p.y);
        burst(c.x, c.y, '#ff6ef2', 6, 0.4);
        sfx('tap');
      }
      return true;
    }
    function canDropAt(p, x, y) {
      if (!inBoard(x, y)) return false;
      if (level.tracks[y * level.cols + x]) return false;
      var t = pieceAt(x, y);
      return !t || t === p || t.movable;
    }
    function movePiece(p, x, y) {
      if (!p || !p.movable || !canDropAt(p, x, y)) {
        if (p) { p.bump = 0.6; sfx('hit', 0.2); }
        return false;
      }
      var t = pieceAt(x, y);
      if (t === p) return true;
      if (t && t.movable) { t.x = p.x; t.y = p.y; t.bump = 0.8; }
      p.x = x; p.y = y; p.bump = 1;
      markPlay();
      var c = cellCenter(x, y);
      ring(c.x, c.y, '#c86bff', LY.cs * 0.9, 0.35, 3);
      burst(c.x, c.y, '#c86bff', 8, 0.5);
      sfx('tap');
      return true;
    }
    function useItem(key) {
      if (S.mode !== 'play' || S.paused) return;
      if (key === 'reset') { resetLevel(); S.btnFx.reset = 0.3; return; }
      if (!S.items[key]) { S.btnFx[key] = -0.3; sfx('hit', 0.2); return; }
      if (key === 'hint') {
        var target = null;
        for (var i = 0; i < level.solOrder.length; i++) {
          var p = level.solOrder[i];
          if (p.state !== p.solState || p.x !== p.solX || p.y !== p.solY) { target = p; break; }
        }
        if (!target) { floater(VW / 2, BOARD_TOP + 30, '이미 정답 배치! 잠시 기다려봐', '#ffe066', 18); return; }
        if (target.x !== target.solX || target.y !== target.solY) {
          var occ = pieceAt(target.solX, target.solY);
          if (occ && occ !== target) {
            if (!occ.movable) { floater(VW / 2, BOARD_TOP + 30, '힌트를 쓸 수 없어요', '#ffe066', 18); return; }
            occ.x = target.x; occ.y = target.y; occ.bump = 1;
          }
          target.x = target.solX; target.y = target.solY;
        }
        var delta = ((target.solState - target.state) % 4 + 4) % 4;
        target.turns += delta; target.state = target.solState; target.bump = 1;
        var c = cellCenter(target.x, target.y);
        S.hintFx = { p: target, t: 1.4 };
        ring(c.x, c.y, '#ffe066', LY.cs * 1.6, 0.8, 4);
        burst(c.x, c.y, '#ffe066', 18, 0.7);
      } else if (key === 'time') {
        S.time = Math.min(MAX_TIME, S.time + 10);
        floater(VW / 2, 110, '⏱️ +10초', '#7dffb0', 24);
        ring(410, 60, '#7dffb0', 120, 0.6, 4);
      } else if (key === 'freeze') {
        S.freeze = 8;
        floater(VW / 2, 110, '❄️ 시간 정지 8초', '#8fd8ff', 24);
        S.flash = 0.3; S.flashColor = '#8fd8ff';
      }
      S.items[key]--;
      S.btnFx[key] = 0.3;
      markPlay();
      sfx('score');
    }

    function toVirtual(e) {
      var r = { left: 0, top: 0 };
      try { r = canvas.getBoundingClientRect(); } catch (err) { /* 무시 */ }
      return { x: ((e.clientX || 0) - r.left - offX) / scale, y: ((e.clientY || 0) - r.top - offY) / scale };
    }
    function boardCell(v) {
      return { x: Math.floor((v.x - LY.ox) / LY.cs), y: Math.floor((v.y - LY.oy) / LY.cs) };
    }
    function onDown(e) {
      if (destroyed || S.paused || S.mode !== 'play') return;
      if (e && e.cancelable) e.preventDefault();
      S.kbd = false;
      var v = toVirtual(e);
      for (var i = 0; i < BTN_RECTS.length; i++) {
        var b = BTN_RECTS[i];
        if (v.x >= b.x && v.x <= b.x + b.w && v.y >= b.y && v.y <= b.y + b.h) { useItem(b.key); return; }
      }
      var c = boardCell(v);
      if (!inBoard(c.x, c.y)) return;
      S.cursor.x = c.x; S.cursor.y = c.y;
      var p = pieceAt(c.x, c.y);
      if (!p) return;
      if (p.movable) {
        S.drag = { p: p, sx: v.x, sy: v.y, px: v.x, py: v.y, moved: false, pid: e.pointerId };
        try { if (e.pointerId != null && canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      } else if (p.rotatable) {
        rotatePiece(p);
      } else {
        p.bump = 0.5;
      }
    }
    function onMove(e) {
      if (!S.drag || S.paused) return;
      if (e && e.cancelable) e.preventDefault();
      var v = toVirtual(e);
      S.drag.px = v.x; S.drag.py = v.y;
      if (!S.drag.moved && Math.hypot(v.x - S.drag.sx, v.y - S.drag.sy) > Math.max(10, LY.cs * 0.22)) S.drag.moved = true;
      if (S.drag.moved) { var c = boardCell(v); if (inBoard(c.x, c.y)) { S.cursor.x = c.x; S.cursor.y = c.y; } }
    }
    function onUp(e) {
      var d = S.drag;
      if (!d) return;
      S.drag = null;
      if (S.paused || S.mode !== 'play') return;
      if (d.moved) {
        var c = boardCell(toVirtual(e));
        movePiece(d.p, c.x, c.y);
      } else {
        rotatePiece(d.p);
      }
    }
    function onKey(e) {
      if (destroyed) return;
      var ae = doc.activeElement;
      if (ae && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '') || ae.isContentEditable)) return;
      if (S.paused) return;
      var k = e.key, handled = true;
      if (S.mode === 'ready') {
        if (k === 'Enter' || k === ' ' || k === 'Spacebar') startGame(); else handled = false;
      } else if (S.mode === 'over') {
        if ((k === 'Enter' || k === ' ') && !resultLayer.hidden) startGame(); else handled = false;
      } else if (S.mode === 'play') {
        S.kbd = true;
        var dx = 0, dy = 0;
        if (k === 'ArrowUp') dy = -1; else if (k === 'ArrowDown') dy = 1;
        else if (k === 'ArrowLeft') dx = -1; else if (k === 'ArrowRight') dx = 1;
        if (dx || dy) {
          var nx = clamp(S.cursor.x + dx, 0, level.cols - 1), ny = clamp(S.cursor.y + dy, 0, level.rows - 1);
          if (S.grab) { if (movePiece(S.grab, nx, ny)) { S.cursor.x = nx; S.cursor.y = ny; } }
          else { S.cursor.x = nx; S.cursor.y = ny; }
        } else if (k === ' ' || k === 'Enter' || k === 'Spacebar') {
          if (S.grab) { S.grab = null; sfx('tap'); }
          else { var p = pieceAt(S.cursor.x, S.cursor.y); if (p && p.rotatable) rotatePiece(p); else if (p) p.bump = 0.5; }
        } else if (k === 'x' || k === 'X' || k === 'Shift') {
          if (S.grab) { S.grab = null; sfx('tap'); }
          else { var g = pieceAt(S.cursor.x, S.cursor.y); if (g && g.movable) { S.grab = g; g.bump = 1; sfx('tap'); } }
        } else if (k === 'r' || k === 'R') resetLevel();
        else if (k === '1') useItem('hint');
        else if (k === '2') useItem('time');
        else if (k === '3') useItem('freeze');
        else handled = false;
      } else handled = false;
      if (handled && e.cancelable) e.preventDefault();
    }

    // ---- 업데이트 ----
    function bossPattern(dt) {
      if (S.bossWarn) {
        S.bossWarn.t -= dt;
        if (S.bossWarn.t <= 0) {
          var p = S.bossWarn.p;
          S.bossWarn = null;
          if (level.pieces.indexOf(p) >= 0) {
            rotatePiece(p, true);
            var c = cellCenter(p.x, p.y);
            burst(c.x, c.y, '#ff4d7a', 16, 0.8); ring(c.x, c.y, '#ff4d7a', LY.cs, 0.4, 3);
            floater(c.x, c.y - LY.cs * 0.6, '교란!', '#ff4d7a', 16);
            addShake(4); sfx('hit');
          }
        }
        return;
      }
      S.bossPulseT -= dt;
      if (S.bossPulseT > 0) return;
      S.bossPulseT = Math.max(5.5, 8.5 - S.lv * 0.05);
      var cands = level.pieces.filter(function (p) { return p.rotatable && !p.movable && p !== S.grab; });
      var good = cands.filter(function (p) { return !p.decoy && p.state === p.solState; });
      var list = good.length && Math.random() < 0.6 ? good : cands;
      if (list.length) S.bossWarn = { p: list[Math.floor(Math.random() * list.length)], t: 1.3, max: 1.3 };
    }
    function computeTrace() {
      curTrace = traceLevel(level, { block: blockMap(level) });
      var sig = curTrace.segs.map(function (s) { return s.x1.toFixed(2) + s.y1.toFixed(2) + s.x2.toFixed(2) + s.y2.toFixed(2) + s.c; }).join('|');
      if (sig !== S.lastSig) {
        if (S.lastSegs && S.lastSegs.length) {
          var life = 0.28 + Math.min(S.combo, 10) * 0.06 + (S.fever > 0 ? 0.3 : 0);
          trails.push({ segs: S.lastSegs, life: life, max: life });
          if (trails.length > 10) trails.shift();
        }
        S.lastSig = sig; S.lastSegs = curTrace.segs;
      }
    }
    function updatePlay(dt) {
      var frozen = S.freeze > 0;
      if (frozen) S.freeze = Math.max(0, S.freeze - dt);
      else S.time -= dt;
      S.levelT += dt;
      if (S.fever > 0) {
        S.fever -= dt;
        if (S.fever <= 0) { S.fever = 0; floater(VW / 2, 120, 'FEVER 종료', '#ffb03d', 18); }
      }
      if (!frozen) stepMovers(level, dt);
      if (level.boss && !frozen) bossPattern(dt);
      computeTrace();
      var all = true, any = false, i, p;
      for (i = 0; i < level.pieces.length; i++) {
        p = level.pieces[i];
        if (p.type !== 'crystal') continue;
        any = true;
        var was = p.charge;
        p.lit = !!curTrace.lit[p.id];
        if (p.lit) {
          p.charge = Math.min(1, p.charge + CHARGE_UP * dt);
          if (was < 1 && p.charge >= 1) {
            var cc = cellCenter(p.x, p.y);
            burst(cc.x, cc.y, GLOW[p.color], 14, 0.7); ring(cc.x, cc.y, GLOW[p.color], LY.cs * 1.2, 0.45, 3);
            sfx('hit', 0.08);
          }
        } else p.charge = Math.max(0, p.charge - CHARGE_DOWN * dt);
        if (p.charge < 1) all = false;
      }
      for (i = level.pieces.length - 1; i >= 0; i--) {
        p = level.pieces[i];
        if (p.type === 'orb' && curTrace.orbs[p.id]) {
          level.pieces.splice(i, 1);
          S.items[p.kind]++;
          var oc = cellCenter(p.x, p.y), def = ITEM_DEFS[p.kind];
          burst(oc.x, oc.y, def.color, 24, 0.9); ring(oc.x, oc.y, def.color, 90, 0.5, 4);
          floater(oc.x, oc.y - 20, def.icon + ' ' + def.name + ' 획득!', def.color, 18);
          sfx('score');
        }
      }
      if (level.boss && level.core) {
        var core = level.core;
        core.hitT = Math.max(0, core.hitT - dt);
        if (curTrace.visited[coreCell(level)]) {
          core.hp -= BOSS_DPS * dt * (S.fever > 0 ? 1.5 : 1);
          core.hitT = 0.12;
          var ci = coreCell(level), cpos = cellCenter(ci % level.cols, (ci / level.cols) | 0);
          if (Math.random() < 0.5) burst(cpos.x, cpos.y, '#ffe04a', 2, 0.6);
          addShake(2.5);
          sfx('hit', 0.18);
        }
        if (core.hp <= 0) { core.hp = 0; levelClear(); return; }
      }
      if (!level.boss && any && all) { levelClear(); return; }
      if (S.time <= 5 && S.time > 0) {
        var tick = Math.ceil(S.time);
        if (tick !== S.lowTick) { S.lowTick = tick; sfx('tap'); }
      }
      if (S.time <= 0) { S.time = 0; gameOver(); }
    }
    function updateFx(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.life -= dt;
        if (r.life <= 0) { rings.splice(i, 1); continue; }
        r.r = lerp(4, r.maxR, easeOutCubic(1 - r.life / r.max));
      }
      for (i = floaters.length - 1; i >= 0; i--) {
        var f = floaters[i];
        f.life -= dt; f.y -= 32 * dt;
        if (f.life <= 0) floaters.splice(i, 1);
      }
      for (i = trails.length - 1; i >= 0; i--) {
        trails[i].life -= dt;
        if (trails[i].life <= 0) trails.splice(i, 1);
      }
      S.shake = Math.max(0, S.shake - dt * 30);
      S.flash = Math.max(0, S.flash - dt);
      if (S.banner) { S.banner.t += dt; if (S.banner.t >= S.banner.max) S.banner = null; }
      if (S.hintFx) { S.hintFx.t -= dt; if (S.hintFx.t <= 0) S.hintFx = null; }
      for (var k in S.btnFx) if (S.btnFx[k] > 0) S.btnFx[k] = Math.max(0, S.btnFx[k] - dt); else if (S.btnFx[k] < 0) S.btnFx[k] = Math.min(0, S.btnFx[k] + dt);
      if (level) {
        for (i = 0; i < level.pieces.length; i++) {
          var q = level.pieces[i];
          q.vis = lerp(q.vis, visTarget(q), Math.min(1, dt * 16));
          q.bump = Math.max(0, q.bump - dt * 4);
          q.pulse += dt;
        }
      }
    }
    function update(dt) {
      if (S.paused) return;
      S.t += dt;
      S.bgT += dt * (1 + Math.min(S.combo, 10) * 0.08 + (S.fever > 0 ? 1.4 : 0));
      if (S.mode === 'play') updatePlay(dt);
      else if (S.mode === 'clear') {
        S.transT -= dt;
        if (S.transT <= 0) { S.lv++; S.mode = 'play'; loadLevel(S.lv); }
      }
      updateFx(dt);
    }

    // ---- 렌더 ----
    function drawBackground(vx, vy, vw, vh) {
      var t = S.bgT;
      var g = ctx.createLinearGradient(0, vy, 0, vy + vh);
      g.addColorStop(0, S.fever > 0 ? '#2a0624' : '#0d0226');
      g.addColorStop(0.55, '#090018');
      g.addColorStop(1, '#02000a');
      ctx.fillStyle = g;
      ctx.fillRect(vx, vy, vw, vh);
      var px = (S.cursor.x - 3) * 2;
      // 1층: 별
      for (var i = 0; i < bgStars.length; i++) {
        var s = bgStars[i];
        var sy = vy + ((s.y * vh + t * 14 * s.z) % vh);
        var sx = vx + s.x * vw - px * s.z;
        var tw = 0.5 + 0.5 * Math.sin(S.t * 2 + i);
        ctx.fillStyle = s.hue ? 'rgba(255,110,242,' + (0.3 + tw * 0.5) + ')' : 'rgba(150,240,255,' + (0.25 + tw * 0.5) + ')';
        ctx.fillRect(sx, sy, s.s * s.z + 0.4, s.s * s.z + 0.4);
      }
      // 2층: 원근 네온 그리드
      var hy = 600, vpX = VW / 2 - px * 2;
      ctx.save();
      ctx.lineWidth = 1;
      for (var l = 0; l < 12; l++) {
        var pp = ((l + t * 0.55) % 12) / 12, y = hy + pp * pp * (vy + vh - hy + 40);
        ctx.strokeStyle = 'rgba(255,61,200,' + (0.05 + pp * 0.3) + ')';
        ctx.beginPath(); ctx.moveTo(vx, y); ctx.lineTo(vx + vw, y); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(126,249,255,.14)';
      for (var v = -10; v <= 10; v++) {
        ctx.beginPath(); ctx.moveTo(vpX + v * 8, hy); ctx.lineTo(vpX + v * 90, vy + vh + 40); ctx.stroke();
      }
      // 3층: 떠다니는 네온 도형
      for (var j = 0; j < bgShapes.length; j++) {
        var b = bgShapes[j];
        var bx = vx + b.x * vw - px * 3;
        var by = vy + ((b.y * vh - t * 30 * b.sp) % vh + vh) % vh;
        ctx.strokeStyle = hexA(b.c, 0.16);
        ctx.lineWidth = 2;
        polygon(ctx, bx, by, b.r, b.n, b.rot + S.t * b.sp * 0.6);
        ctx.stroke();
      }
      ctx.restore();
    }

    function beamPath(s) {
      ctx.beginPath();
      ctx.moveTo(LY.ox + s.x1 * LY.cs, LY.oy + s.y1 * LY.cs);
      ctx.lineTo(LY.ox + s.x2 * LY.cs, LY.oy + s.y2 * LY.cs);
    }
    function drawSegs(segs, alpha, widthMul) {
      if (!segs || !segs.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      var cs = LY.cs, fever = S.fever > 0;
      var passes = [[cs * 0.42, 0.10], [cs * 0.22, 0.24], [cs * 0.1, 0.55], [cs * 0.04, 1]];
      for (var p = 0; p < passes.length; p++) {
        ctx.lineWidth = passes[p][0] * widthMul;
        ctx.globalAlpha = passes[p][1] * alpha;
        for (var i = 0; i < segs.length; i++) {
          var s = segs[i];
          if (p === 3) ctx.strokeStyle = '#ffffff';
          else if (fever && p === 0) ctx.strokeStyle = 'hsl(' + ((S.t * 220 + i * 40) % 360) + ',100%,60%)';
          else ctx.strokeStyle = p === 2 ? BEAM[s.c] : GLOW[s.c];
          beamPath(s); ctx.stroke();
        }
      }
      ctx.restore();
    }
    function drawPhotons(segs) {
      if (!segs) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var per = 1 + Math.min(4, Math.floor(S.combo / 2)) + (S.fever > 0 ? 2 : 0);
      for (var i = 0; i < segs.length; i++) {
        var s = segs[i], len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
        if (len < 0.05) continue;
        for (var k = 0; k < per; k++) {
          var f = ((S.t * 2.4 / Math.max(0.5, len)) + k / per + i * 0.137) % 1;
          var x = LY.ox + lerp(s.x1, s.x2, f) * LY.cs, y = LY.oy + lerp(s.y1, s.y2, f) * LY.cs;
          ctx.fillStyle = BEAM[s.c];
          ctx.globalAlpha = 0.8;
          ctx.beginPath(); ctx.arc(x, y, LY.cs * 0.05 + 1, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawPiece(p, cx, cy, ghost) {
      var cs = LY.cs, t = S.t, sc = 1 + p.bump * 0.12;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      if (ghost) ctx.globalAlpha = 0.85;
      var r = cs * 0.42;
      if (p.movable) {
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -t * 20;
        ctx.strokeStyle = 'rgba(200,107,255,.85)'; ctx.lineWidth = 2;
        rrect(ctx, -r, -r, r * 2, r * 2, cs * 0.14); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = 'rgba(200,107,255,.9)';
        for (var g = 0; g < 3; g++) ctx.fillRect(-cs * 0.1 + g * cs * 0.08, r - cs * 0.1, 2.5, 2.5);
      }
      if (p.type === 'emitter') {
        ctx.fillStyle = '#1b0d3a';
        ctx.strokeStyle = BEAM[p.color]; ctx.lineWidth = 3;
        ctx.shadowColor = GLOW[p.color]; ctx.shadowBlur = 14;
        polygon(ctx, 0, 0, r, 6, t * 0.8); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.rotate((p.dir - 1) * Math.PI / 2);
        ctx.fillStyle = BEAM[p.color];
        ctx.beginPath(); ctx.moveTo(r * 0.75, 0); ctx.lineTo(-r * 0.2, -r * 0.42); ctx.lineTo(-r * 0.2, r * 0.42); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, r * 0.16 * (1 + Math.sin(t * 8) * 0.25), 0, 6.283); ctx.fill();
      } else if (p.type === 'mirror' || p.type === 'splitter') {
        ctx.fillStyle = 'rgba(126,249,255,.05)';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, 6.283); ctx.fill();
        ctx.rotate(p.vis);
        var col = p.type === 'splitter' ? '#7ef9ff' : (p.decoy ? '#b48cff' : '#ff6ef2');
        ctx.shadowColor = col; ctx.shadowBlur = 12;
        ctx.strokeStyle = col; ctx.lineCap = 'round';
        ctx.lineWidth = p.type === 'splitter' ? cs * 0.07 : cs * 0.11;
        if (p.type === 'splitter') ctx.setLineDash([cs * 0.1, cs * 0.06]);
        ctx.beginPath(); ctx.moveTo(-r * 0.92, 0); ctx.lineTo(r * 0.92, 0); ctx.stroke();
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-r * 0.8, -cs * 0.02); ctx.lineTo(r * 0.8, -cs * 0.02); ctx.stroke();
        if (p.type === 'splitter') {
          ctx.strokeStyle = '#7ef9ff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(0, -r * 0.3); ctx.lineTo(r * 0.3, 0); ctx.lineTo(0, r * 0.3); ctx.lineTo(-r * 0.3, 0); ctx.closePath(); ctx.stroke();
        }
      } else if (p.type === 'prism') {
        ctx.rotate(p.vis);
        ctx.fillStyle = 'rgba(255,224,74,.12)';
        ctx.strokeStyle = '#ffe04a'; ctx.lineWidth = 2.5;
        ctx.shadowColor = '#ffe04a'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(r * 0.85, 0); ctx.lineTo(-r * 0.6, -r * 0.75); ctx.lineTo(-r * 0.6, r * 0.75); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff6c2';
        ctx.beginPath(); ctx.arc(r * 0.55, 0, cs * 0.05, 0, 6.283); ctx.fill();
      } else if (p.type === 'filter') {
        ctx.fillStyle = hexA(BEAM[p.color], 0.22);
        ctx.strokeStyle = BEAM[p.color]; ctx.lineWidth = 2;
        ctx.shadowColor = GLOW[p.color]; ctx.shadowBlur = 10;
        rrect(ctx, -r * 0.8, -r * 0.8, r * 1.6, r * 1.6, cs * 0.12); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = hexA(BEAM[p.color], 0.6); ctx.lineWidth = 1;
        for (var fl = -2; fl <= 2; fl++) { ctx.beginPath(); ctx.moveTo(fl * r * 0.3, -r * 0.7); ctx.lineTo(fl * r * 0.3, r * 0.7); ctx.stroke(); }
      } else if (p.type === 'wall') {
        ctx.fillStyle = '#160b2c';
        ctx.strokeStyle = 'rgba(255,77,122,.55)'; ctx.lineWidth = 2;
        rrect(ctx, -r, -r, r * 2, r * 2, cs * 0.1); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,77,122,.25)';
        for (var wl = -2; wl <= 2; wl++) { ctx.beginPath(); ctx.moveTo(-r, wl * r * 0.45 - r * 0.3); ctx.lineTo(r, wl * r * 0.45 + r * 0.3); ctx.stroke(); }
      } else if (p.type === 'portal') {
        ctx.rotate(t * 2.5);
        ctx.strokeStyle = p.pc; ctx.lineWidth = 3;
        ctx.shadowColor = p.pc; ctx.shadowBlur = 14;
        for (var pr = 0; pr < 3; pr++) {
          ctx.beginPath(); ctx.arc(0, 0, r * (0.35 + pr * 0.22), pr * 1.4, pr * 1.4 + 4.2); ctx.stroke();
        }
        ctx.shadowBlur = 0;
        ctx.fillStyle = hexA(p.pc, 0.35); ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, 6.283); ctx.fill();
      } else if (p.type === 'crystal') {
        var lit = p.lit, ch = p.charge, pul = 1 + (lit ? Math.sin(t * 10) * 0.06 : 0);
        var colr = BEAM[p.color];
        if (ch > 0) {
          ctx.strokeStyle = hexA(GLOW[p.color], 0.9); ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(0, 0, r * 0.95, -Math.PI / 2, -Math.PI / 2 + ch * Math.PI * 2); ctx.stroke();
        }
        ctx.shadowColor = GLOW[p.color]; ctx.shadowBlur = lit ? 22 : 6;
        ctx.fillStyle = lit ? colr : hexA(GLOW[p.color], 0.25);
        ctx.strokeStyle = colr; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.8 * pul); ctx.lineTo(r * 0.55 * pul, -r * 0.1); ctx.lineTo(0, r * 0.8 * pul); ctx.lineTo(-r * 0.55 * pul, -r * 0.1);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-r * 0.55 * pul, -r * 0.1); ctx.lineTo(r * 0.55 * pul, -r * 0.1); ctx.moveTo(0, -r * 0.8 * pul); ctx.lineTo(0, r * 0.8 * pul); ctx.stroke();
        if (p.color !== 'w') {
          ctx.fillStyle = colr; ctx.beginPath(); ctx.arc(r * 0.7, -r * 0.7, cs * 0.07, 0, 6.283); ctx.fill();
        }
      } else if (p.type === 'orb') {
        var d = ITEM_DEFS[p.kind] || ITEM_DEFS.hint, bob = Math.sin(t * 3 + p.id) * cs * 0.05;
        ctx.translate(0, bob);
        ctx.fillStyle = hexA(d.color, 0.2); ctx.strokeStyle = d.color; ctx.lineWidth = 2;
        ctx.shadowColor = d.color; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, 6.283); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.font = Math.round(cs * 0.36) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff'; ctx.fillText(d.icon, 0, cs * 0.02);
      }
      ctx.restore();
    }

    function drawBoard() {
      var cs = LY.cs, cols = level.cols, rows = level.rows, bw = cs * cols, bh = cs * rows, i;
      ctx.save();
      ctx.fillStyle = 'rgba(6,2,20,.78)';
      ctx.strokeStyle = level.boss ? 'rgba(255,77,122,.7)' : 'rgba(126,249,255,.55)';
      ctx.lineWidth = 2;
      ctx.shadowColor = level.boss ? '#ff4d7a' : '#7ef9ff'; ctx.shadowBlur = 16;
      rrect(ctx, LY.ox - 8, LY.oy - 8, bw + 16, bh + 16, 14); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(126,249,255,.08)'; ctx.lineWidth = 1;
      for (i = 1; i < cols; i++) { ctx.beginPath(); ctx.moveTo(LY.ox + i * cs, LY.oy); ctx.lineTo(LY.ox + i * cs, LY.oy + bh); ctx.stroke(); }
      for (i = 1; i < rows; i++) { ctx.beginPath(); ctx.moveTo(LY.ox, LY.oy + i * cs); ctx.lineTo(LY.ox + bw, LY.oy + i * cs); ctx.stroke(); }
      for (var key in level.tracks) {
        var ti = +key, tx = ti % cols, ty = (ti / cols) | 0;
        ctx.fillStyle = 'rgba(255,77,122,.07)';
        ctx.fillRect(LY.ox + tx * cs + 3, LY.oy + ty * cs + 3, cs - 6, cs - 6);
      }
      for (var lk in level.lane) {
        var li = +lk, lx = li % cols, ly = (li / cols) | 0;
        ctx.fillStyle = 'rgba(255,176,61,' + (0.06 + 0.04 * Math.sin(S.t * 4 + li)) + ')';
        ctx.fillRect(LY.ox + lx * cs + 2, LY.oy + ly * cs + 2, cs - 4, cs - 4);
      }
      ctx.restore();

      for (i = 0; i < trails.length; i++) drawSegs(trails[i].segs, (trails[i].life / trails[i].max) * 0.45, 1 + (1 - trails[i].life / trails[i].max) * 0.6);
      if (curTrace) { drawSegs(curTrace.segs, 1, 1); drawPhotons(curTrace.segs); }

      for (i = 0; i < level.pieces.length; i++) {
        var p = level.pieces[i];
        if (S.drag && S.drag.moved && S.drag.p === p) continue;
        var c = cellCenter(p.x, p.y);
        drawPiece(p, c.x, c.y, false);
      }
      if (curTrace) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (i = 0; i < curTrace.ends.length; i++) {
          var e = curTrace.ends[i], ex = LY.ox + e.x * cs, ey = LY.oy + e.y * cs;
          ctx.fillStyle = hexA(GLOW[e.c], 0.5 + Math.random() * 0.3);
          ctx.beginPath(); ctx.arc(ex, ey, cs * 0.09 + Math.random() * 2, 0, 6.283); ctx.fill();
        }
        ctx.restore();
      }
      for (i = 0; i < level.blockers.length; i++) drawBlocker(level.blockers[i]);
      if (level.core) drawCore(level.core);
      if (S.bossWarn) {
        var wp = S.bossWarn.p, wc = cellCenter(wp.x, wp.y), k = S.bossWarn.t / S.bossWarn.max;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,77,122,' + (0.5 + 0.5 * Math.sin(S.t * 20)) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(wc.x, wc.y, cs * (0.5 + k * 0.4), 0, 6.283); ctx.stroke();
        if (level.core) {
          var ci = coreCell(level), cc = cellCenter(ci % cols, (ci / cols) | 0);
          ctx.setLineDash([6, 6]); ctx.lineDashOffset = S.t * 40;
          ctx.beginPath(); ctx.moveTo(cc.x, cc.y); ctx.lineTo(wc.x, wc.y); ctx.stroke();
        }
        ctx.restore();
      }
      if (S.hintFx && level.pieces.indexOf(S.hintFx.p) >= 0) {
        var hc = cellCenter(S.hintFx.p.x, S.hintFx.p.y);
        ctx.save(); ctx.strokeStyle = 'rgba(255,224,102,' + Math.min(1, S.hintFx.t) + ')'; ctx.lineWidth = 3;
        rrect(ctx, hc.x - cs * 0.5, hc.y - cs * 0.5, cs, cs, 10); ctx.stroke(); ctx.restore();
      }
      if (S.mode === 'play' && (S.kbd || S.grab)) {
        var cx = LY.ox + S.cursor.x * cs, cy = LY.oy + S.cursor.y * cs, m = cs * 0.25;
        ctx.save();
        ctx.strokeStyle = S.grab ? '#c86bff' : '#ffffff'; ctx.lineWidth = 3;
        ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10;
        var o = 2 + Math.sin(S.t * 8) * 2;
        ctx.beginPath();
        ctx.moveTo(cx - o, cy - o + m); ctx.lineTo(cx - o, cy - o); ctx.lineTo(cx - o + m, cy - o);
        ctx.moveTo(cx + cs + o - m, cy - o); ctx.lineTo(cx + cs + o, cy - o); ctx.lineTo(cx + cs + o, cy - o + m);
        ctx.moveTo(cx + cs + o, cy + cs + o - m); ctx.lineTo(cx + cs + o, cy + cs + o); ctx.lineTo(cx + cs + o - m, cy + cs + o);
        ctx.moveTo(cx - o + m, cy + cs + o); ctx.lineTo(cx - o, cy + cs + o); ctx.lineTo(cx - o, cy + cs + o - m);
        ctx.stroke();
        ctx.restore();
      }
      if (S.drag && S.drag.moved) {
        var dc = boardCell({ x: S.drag.px, y: S.drag.py });
        if (inBoard(dc.x, dc.y)) {
          var ok = canDropAt(S.drag.p, dc.x, dc.y);
          ctx.save();
          ctx.fillStyle = ok ? 'rgba(200,107,255,.18)' : 'rgba(255,77,122,.2)';
          ctx.fillRect(LY.ox + dc.x * cs + 2, LY.oy + dc.y * cs + 2, cs - 4, cs - 4);
          ctx.restore();
        }
        drawPiece(S.drag.p, S.drag.px, S.drag.py - cs * 0.15, true);
      }
    }

    function drawBlocker(b) {
      var cols = level.cols, n = b.cells.length - 1, f = clamp(b.pos, 0, n), i0 = Math.floor(f), i1 = Math.min(n, i0 + 1), fr = f - i0;
      var a = b.cells[i0], c = b.cells[i1];
      var x = lerp(a % cols, c % cols, fr), y = lerp((a / cols) | 0, (c / cols) | 0, fr);
      var p = cellCenter(x, y), r = LY.cs * 0.36;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(S.t * 3 * b.dirSign);
      ctx.fillStyle = '#2a0614';
      ctx.strokeStyle = '#ff4d7a'; ctx.lineWidth = 2.5;
      ctx.shadowColor = '#ff2a60'; ctx.shadowBlur = 14;
      ctx.beginPath();
      for (var k = 0; k < 16; k++) {
        var rr = k % 2 ? r * 0.62 : r, an = k * Math.PI / 8;
        if (k === 0) ctx.moveTo(Math.cos(an) * rr, Math.sin(an) * rr); else ctx.lineTo(Math.cos(an) * rr, Math.sin(an) * rr);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff4d7a'; ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, 6.283); ctx.fill();
      ctx.restore();
    }

    function drawCore(core) {
      var cols = level.cols, n = core.cells.length - 1, f = clamp(core.pos, 0, n), i0 = Math.floor(f), i1 = Math.min(n, i0 + 1), fr = f - i0;
      var a = core.cells[i0], c = core.cells[i1];
      var x = lerp(a % cols, c % cols, fr), y = lerp((a / cols) | 0, (c / cols) | 0, fr);
      var p = cellCenter(x, y), r = LY.cs * 0.44, hit = core.hitT > 0, k = core.hp / core.maxHp;
      ctx.save();
      ctx.translate(p.x + (hit ? (Math.random() - 0.5) * 4 : 0), p.y + (hit ? (Math.random() - 0.5) * 4 : 0));
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.6);
      g.addColorStop(0, hit ? 'rgba(255,255,255,.9)' : 'rgba(255,120,160,.8)');
      g.addColorStop(0.5, 'rgba(255,42,96,.35)');
      g.addColorStop(1, 'rgba(255,42,96,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, 6.283); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.rotate(S.t * 1.5);
      ctx.strokeStyle = '#ffb03d'; ctx.lineWidth = 3;
      polygon(ctx, 0, 0, r * 0.8, 8, 0); ctx.stroke();
      ctx.rotate(-S.t * 3);
      ctx.strokeStyle = '#ff4d7a';
      polygon(ctx, 0, 0, r * 0.55, 4, 0); ctx.stroke();
      ctx.rotate(S.t * 1.5);
      ctx.fillStyle = hit ? '#ffffff' : '#ff2a60';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.28 * (1 + Math.sin(S.t * 9) * 0.1), 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.05, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = k > 0.3 ? '#ffe04a' : '#ff4d7a';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.05, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    function drawHud() {
      ctx.save();
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(8,2,26,.7)';
      ctx.strokeStyle = 'rgba(126,249,255,.35)'; ctx.lineWidth = 1.5;
      rrect(ctx, 12, 12, VW - 24, 120, 16); ctx.fill(); ctx.stroke();
      ctx.font = '700 12px ' + FONT; ctx.fillStyle = '#9fe9ff'; ctx.textAlign = 'left';
      ctx.fillText('SCORE', 28, 36);
      ctx.font = '800 28px ' + FONT; ctx.fillStyle = '#fff';
      ctx.shadowColor = '#ff4df0'; ctx.shadowBlur = 10;
      ctx.fillText(String(S.score), 28, 66);
      ctx.shadowBlur = 0;
      ctx.textAlign = 'center';
      ctx.font = '700 12px ' + FONT; ctx.fillStyle = level && level.boss ? '#ff8aa8' : '#9fe9ff';
      ctx.fillText(level && level.boss ? 'BOSS' : 'LEVEL', VW / 2, 36);
      ctx.font = '800 28px ' + FONT; ctx.fillStyle = level && level.boss ? '#ff4d7a' : '#fff';
      ctx.fillText(String(S.lv), VW / 2, 66);
      ctx.textAlign = 'right';
      ctx.font = '700 12px ' + FONT; ctx.fillStyle = S.freeze > 0 ? '#8fd8ff' : '#9fe9ff';
      ctx.fillText(S.freeze > 0 ? '❄️ FREEZE ' + S.freeze.toFixed(1) : 'TIME', VW - 28, 36);
      var low = S.time < 10;
      ctx.font = '800 28px ' + FONT;
      ctx.fillStyle = low ? (Math.sin(S.t * 12) > 0 ? '#ff4d7a' : '#ffffff') : '#7dffb0';
      ctx.fillText(S.time.toFixed(1), VW - 28, 66);
      var bw = VW - 56, frac = clamp(S.time / 60, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,.08)'; rrect(ctx, 28, 78, bw, 8, 4); ctx.fill();
      var tg = ctx.createLinearGradient(28, 0, 28 + bw, 0);
      tg.addColorStop(0, low ? '#ff4d7a' : '#7dffb0'); tg.addColorStop(1, low ? '#ffb03d' : '#7ef9ff');
      ctx.fillStyle = S.freeze > 0 ? '#8fd8ff' : tg;
      if (frac > 0) { rrect(ctx, 28, 78, Math.max(8, bw * frac), 8, 4); ctx.fill(); }
      ctx.textAlign = 'left';
      ctx.font = '700 15px ' + FONT;
      if (S.combo > 1) {
        ctx.fillStyle = '#ff6ef2';
        ctx.fillText('⚡ ' + S.combo + ' COMBO  x' + (1 + Math.min(S.combo - 1, 10) * 0.1).toFixed(1), 28, 112);
      } else {
        ctx.fillStyle = 'rgba(191,239,255,.7)';
        ctx.fillText('탭: 회전 · 드래그: 이동형 조각', 28, 112);
      }
      if (S.fever > 0) {
        ctx.textAlign = 'right';
        ctx.fillStyle = 'hsl(' + ((S.t * 200) % 360) + ',100%,65%)';
        ctx.font = '800 16px ' + FONT;
        ctx.fillText('🔥 FEVER x' + feverMul() + '  ' + S.fever.toFixed(1) + 's', VW - 28, 112);
      } else if (level && level.boss && level.core) {
        ctx.textAlign = 'right'; ctx.fillStyle = '#ff8aa8'; ctx.font = '700 14px ' + FONT;
        ctx.fillText('CORE HP ' + Math.ceil(level.core.hp), VW - 28, 112);
      }
      ctx.restore();
      // 하단 아이템 바
      for (var i = 0; i < BTN_RECTS.length; i++) {
        var b = BTN_RECTS[i], key = b.key, def = ITEM_DEFS[key], fx = S.btnFx[key] || 0;
        var count = key === 'reset' ? -1 : S.items[key];
        var active = key === 'reset' || count > 0;
        var col = def ? def.color : '#7ef9ff';
        ctx.save();
        var sh = fx < 0 ? Math.sin(fx * 60) * 4 : 0, sc = 1 + Math.max(0, fx) * 0.25;
        ctx.translate(b.x + b.w / 2 + sh, b.y + b.h / 2);
        ctx.scale(sc, sc);
        ctx.fillStyle = active ? 'rgba(14,4,36,.85)' : 'rgba(14,4,36,.5)';
        ctx.strokeStyle = active ? hexA(col, 0.8) : 'rgba(255,255,255,.15)'; ctx.lineWidth = 2;
        if (active) { ctx.shadowColor = col; ctx.shadowBlur = key === 'freeze' && S.freeze > 0 ? 22 : 8; }
        rrect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 16); ctx.fill(); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.globalAlpha = active ? 1 : 0.4;
        ctx.font = '24px ' + FONT; ctx.fillStyle = '#fff';
        ctx.fillText(def ? def.icon : '↺', 0, -10);
        ctx.font = '700 12px ' + FONT; ctx.fillStyle = active ? col : '#aaa';
        ctx.fillText(def ? def.name + ' ×' + count : '리셋 (R)', 0, 20);
        ctx.font = '600 10px ' + FONT; ctx.fillStyle = 'rgba(255,255,255,.4)';
        ctx.textAlign = 'right';
        if (def) ctx.fillText(String(i + 1), b.w / 2 - 8, -b.h / 2 + 11);
        ctx.restore();
      }
    }

    function drawFx() {
      var i;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < parts.length; i++) {
        var p = parts[i], a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, 6.283); ctx.fill();
      }
      for (i = 0; i < rings.length; i++) {
        var r = rings[i], ra = clamp(r.life / r.max, 0, 1);
        ctx.globalAlpha = ra; ctx.strokeStyle = r.color; ctx.lineWidth = r.w * ra + 0.5;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.283); ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (i = 0; i < floaters.length; i++) {
        var f = floaters[i], fa = clamp(f.life / f.max * 1.6, 0, 1);
        ctx.globalAlpha = fa;
        ctx.font = '800 ' + f.size + 'px ' + FONT;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
      }
      ctx.restore();
      if (S.banner) {
        var bn = S.banner, k = bn.t / bn.max, inn = easeOutBack(clamp(bn.t / 0.35, 0, 1)), out = clamp((1 - k) / 0.25, 0, 1);
        ctx.save();
        ctx.globalAlpha = out;
        ctx.translate(VW / 2, BOARD_TOP + BOARD_H / 2 - 20);
        ctx.scale(inn, inn);
        ctx.fillStyle = 'rgba(6,2,20,.72)';
        rrect(ctx, -190, -48, 380, 96, 18); ctx.fill();
        ctx.strokeStyle = bn.color; ctx.lineWidth = 2; ctx.stroke();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '900 34px ' + FONT; ctx.fillStyle = '#fff';
        ctx.shadowColor = bn.color; ctx.shadowBlur = 18;
        ctx.fillText(bn.text, 0, bn.sub ? -12 : 0);
        ctx.shadowBlur = 0;
        if (bn.sub) { ctx.font = '700 15px ' + FONT; ctx.fillStyle = bn.color; ctx.fillText(bn.sub, 0, 24); }
        ctx.restore();
      }
    }

    function render() {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#02000a';
      ctx.fillRect(0, 0, cssW, cssH);
      var sx = S.shake > 0 ? (Math.random() - 0.5) * S.shake : 0, sy = S.shake > 0 ? (Math.random() - 0.5) * S.shake : 0;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (offX + sx * scale), dpr * (offY + sy * scale));
      drawBackground(-offX / scale - 10, -offY / scale - 10, cssW / scale + 20, cssH / scale + 20);
      if (level && S.mode !== 'ready') {
        drawBoard();
        drawHud();
      } else {
        ctx.save();
        ctx.textAlign = 'center'; ctx.font = '900 40px ' + FONT; ctx.fillStyle = '#fff';
        ctx.shadowColor = '#ff4df0'; ctx.shadowBlur = 24;
        ctx.fillText('NEON LASER', VW / 2, 120 + Math.sin(S.t * 2) * 4);
        ctx.restore();
      }
      drawFx();
      if (S.freeze > 0 && S.mode === 'play') {
        ctx.save(); ctx.fillStyle = 'rgba(120,200,255,' + (0.06 + Math.sin(S.t * 4) * 0.02) + ')';
        ctx.fillRect(-offX / scale, -offY / scale, cssW / scale, cssH / scale); ctx.restore();
      }
      if (S.flash > 0) {
        ctx.save(); ctx.globalAlpha = clamp(S.flash, 0, 0.4); ctx.fillStyle = S.flashColor;
        ctx.fillRect(-offX / scale, -offY / scale, cssW / scale, cssH / scale); ctx.restore();
      }
      // FEVER 네온 테두리 (화면 전체)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (S.fever > 0) {
        var hue = (S.t * 160) % 360, wv = 6 + Math.sin(S.t * 10) * 3;
        ctx.save();
        ctx.strokeStyle = 'hsl(' + hue + ',100%,60%)';
        ctx.shadowColor = 'hsl(' + ((hue + 60) % 360) + ',100%,60%)'; ctx.shadowBlur = 30;
        ctx.lineWidth = wv;
        ctx.strokeRect(wv / 2, wv / 2, cssW - wv, cssH - wv);
        ctx.globalAlpha = 0.5; ctx.lineWidth = wv * 2.5; ctx.strokeStyle = 'hsla(' + ((hue + 120) % 360) + ',100%,60%,.35)';
        ctx.strokeRect(0, 0, cssW, cssH);
        ctx.restore();
      }
      if (S.paused) {
        ctx.save();
        ctx.fillStyle = 'rgba(3,0,14,.6)'; ctx.fillRect(0, 0, cssW, cssH);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '800 ' + Math.round(30 * Math.max(0.6, scale)) + 'px ' + FONT;
        ctx.shadowColor = '#7ef9ff'; ctx.shadowBlur = 16;
        ctx.fillText('⏸ 일시정지', cssW / 2, cssH / 2);
        ctx.restore();
      }
    }

    // ---- 루프 ----
    var lastTs = 0;
    function frame(ts) {
      if (destroyed) return;
      rafId = win.requestAnimationFrame(frame);
      if (typeof ts !== 'number') ts = Date.now();
      if (!lastTs) lastTs = ts;
      var dt = clamp((ts - lastTs) / 1000, 0, 0.05);
      lastTs = ts;
      update(dt);
      render();
    }

    // ---- 이벤트 등록 ----
    if (win.PointerEvent) {
      on(canvas, 'pointerdown', onDown);
      on(win, 'pointermove', onMove);
      on(win, 'pointerup', onUp);
      on(win, 'pointercancel', function () { S.drag = null; });
    } else {
      on(canvas, 'mousedown', onDown);
      on(win, 'mousemove', onMove);
      on(win, 'mouseup', onUp);
      var touchWrap = function (fn) {
        return function (e) {
          var t = (e.changedTouches && e.changedTouches[0]) || null;
          if (!t) return;
          if (e.cancelable) e.preventDefault();
          fn({ clientX: t.clientX, clientY: t.clientY, cancelable: false, pointerId: null });
        };
      };
      on(canvas, 'touchstart', touchWrap(onDown), { passive: false });
      on(win, 'touchmove', touchWrap(onMove), { passive: false });
      on(win, 'touchend', touchWrap(onUp), { passive: false });
    }
    on(canvas, 'contextmenu', function (e) { if (e.cancelable) e.preventDefault(); });
    on(win, 'keydown', onKey);
    on(win, 'resize', resize);
    on(startBtn, 'click', function () { if (!S.paused) startGame(); });
    on(restartBtn, 'click', function () { if (!S.paused) startGame(); });
    if (typeof win.ResizeObserver === 'function') {
      try { ro = new win.ResizeObserver(function () { resize(); }); ro.observe(wrap); } catch (e) { ro = null; }
    }

    if (api && typeof api.setPauseHandler === 'function') {
      try {
        api.setPauseHandler(function (paused) {
          if (destroyed) return;
          S.paused = !!paused;
          if (S.paused) { S.drag = null; }
          lastTs = 0;
        });
      } catch (e) { /* 무시 */ }
    }

    resize();
    rafId = win.requestAnimationFrame(frame);

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId) { try { win.cancelAnimationFrame(rafId); } catch (e) { /* 무시 */ } rafId = 0; }
      timers.forEach(function (id) { clearTimeout(id); });
      timers = [];
      listeners.forEach(function (l) { try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) { /* 무시 */ } });
      listeners = [];
      if (ro) { try { ro.disconnect(); } catch (e) { /* 무시 */ } ro = null; }
      try { if (api && typeof api.setPauseHandler === 'function') api.setPauseHandler(function () {}); } catch (e) { /* 무시 */ }
      if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      if (wrap && wrap.parentNode) wrap.parentNode.removeChild(wrap);
      parts.length = 0; rings.length = 0; floaters.length = 0; trails.length = 0;
      level = null; curTrace = null;
    }

    return {
      destroy: destroy,
    };
  }

  /* ------------------------------------------------------------------ */
  /* 포털 등록                                                           */
  /* ------------------------------------------------------------------ */
  var def = {
    id: GAME_ID,
    title: '네온 레이저 반사 퍼즐',
    icon: '🔦',
    genre: 'puzzle',
    badge: '레이저 퍼즐',
    isNew: false,
    accent: '#7ef9ff',
    desc: '거울을 돌리고 프리즘을 옮겨 레이저로 모든 크리스탈을 밝혀라! 콤보로 FEVER, 5스테이지마다 보스 코어 등장.',
    keywords: '네온 레이저 반사 퍼즐 거울 프리즘 크리스탈 빛 퍼즐 타임어택 레이저 puzzle mirror prism',
    best: function (v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  };
  try {
    if (typeof window !== 'undefined' && window.GameLand && typeof window.GameLand.register === 'function') {
      window.GameLand.register(def);
    }
  } catch (e) { /* 등록 실패 시 포털을 깨지 않음 */ }
})();
