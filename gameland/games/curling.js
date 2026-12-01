/* 🥌 네온 컬링 v2 (FEVER 보강본) — 원작: 말동무의 친구 (GameLand.register 규격)
   혼자서 AI(쉬움·보통·어려움) / 둘이서 한 화면 번갈아 대결 · 4엔드(동점 시 연장, 최대 8엔드) · 스위핑 · 컬 · 하우스 점수.
   🎯버튼 터치 · 💥상대 스톤 아웃 2연속 → 🔥 FEVER 2샷(스위핑 무한·불꽃 스톤), 하우스 안 충돌 슬로모션, 엔드 순위 표시·점수 카운트업, 전광판.
   엔진(makeCore)은 화면과 분리되어 있고, 같은 시드는 같은 AI 판단을 냅니다. 검증 훅: __qa */
(function curlingModule(GameLand, document, window, localStorage, requestAnimationFrame, cancelAnimationFrame) {
  'use strict';
  var W = 480, H = 854;
  var STORE = 'jaeu.gameland.curling.v1';
  var MINT = '#5fffd1', MAG = '#ff5fc8', GOLD = '#ffe45e', BLUE = '#5f8fff', FIRE = '#ff9a3d';
  var FONT = 'system-ui, -apple-system, "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
  var LEVELS = ['쉬움', '보통', '어려움'], LV_MULT = [0.8, 1, 1.3];

    function makeCore(seed, mode, lvl) {
    'use strict';
    var W = 480, H = 854;
    var HX = 240, HY = 252;
    var R_OUT = 76, R_MID = 46, R_BTN = 16;
    var STONE_R = 13;
    var HACK = { x: 240, y: 764 };
    var HOG_Y = 590;
    var BACK_Y = 164;
    var DECEL = 250;
    var SWEEP_MULT = 0.8;
    var DMAX = 760, DMIN = 60;
    var STONES_PER_END = 4;
    var ENDS = 4, MAX_ENDS = 8;
    var AI_NOISE = [2.4, 1, 0.35][lvl == null ? 1 : lvl];
    if (AI_NOISE == null) AI_NOISE = 1;
  
    var s0 = (seed >>> 0) || 1;
    function rng() {
      s0 = (s0 + 0x6D2B79F5) | 0;
      var t = Math.imul(s0 ^ (s0 >>> 15), 1 | s0);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function powerToSpeed(p) { var d = DMIN + DMAX * Math.max(0, Math.min(1, p)); return Math.sqrt(2 * DECEL * d); }
    function speedToPower(v) { return Math.max(0, Math.min(1, ((v * v) / (2 * DECEL) - DMIN) / DMAX)); }
  
    var S = {
      mode: mode || '1p', stones: [], turn: 0, end: 1, firstThrower: 0,
      left: [STONES_PER_END, STONES_PER_END], endScores: [], score: [0, 0],
      phase: 'aim', shotStone: null, sweep: { active: false, energy: 100 },
      target: null, events: [], winner: -1, moveT: 0, shots: 0,
      streak: [0, 0], fever: [0, 0], feverShot: false, feverCount: [0, 0], goodShots: [0, 0],
      preOpp: [], scoring: [], nid: 1, lastKind: ''
    };
    function ev(o) { S.events.push(o); }
    function reset() {
      S.stones = []; S.end = 1; S.firstThrower = 0; S.left = [STONES_PER_END, STONES_PER_END];
      S.endScores = []; S.score = [0, 0]; S.phase = 'aim'; S.turn = 0; S.shotStone = null;
      S.sweep = { active: false, energy: 100 }; S.winner = -1; S.moveT = 0; S.shots = 0; S.target = null;
      S.streak = [0, 0]; S.fever = [0, 0]; S.feverShot = false; S.feverCount = [0, 0]; S.goodShots = [0, 0];
      S.preOpp = []; S.scoring = []; S.nid = 1; S.lastKind = '';
    }
    reset();
    function houseDist(st) { var dx = st.x - HX, dy = st.y - HY; return Math.sqrt(dx * dx + dy * dy); }
    function inHouse(st) { return st.alive && houseDist(st) <= R_OUT + STONE_R; }
  
    function shoot(angle, power, curl) {
      if (S.phase !== 'aim') return false;
      var p = Math.max(0, Math.min(1, power));
      var v = powerToSpeed(p), i;
      var st = { id: S.nid++, x: HACK.x, y: HACK.y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
        team: S.turn, alive: true, moving: true, spin: (curl || 0) * 14 };
      S.preOpp = [];
      for (i = 0; i < S.stones.length; i++) if (S.stones[i].team !== S.turn && inHouse(S.stones[i])) S.preOpp.push(S.stones[i]);
      S.feverShot = S.fever[S.turn] > 0;
      if (S.feverShot) { S.fever[S.turn]--; ev({ type: 'feverShot', team: S.turn, left: S.fever[S.turn] }); }
      S.stones.push(st); S.shotStone = st; S.left[S.turn] -= 1;
      S.phase = 'slide'; S.moveT = 0; S.shots++;
      S.sweep = { active: false, energy: 100 };
      ev({ type: 'thrown', team: S.turn, power: p, fever: S.feverShot });
      return true;
    }
  
    // 던진 직후 판정: 버튼 터치 또는 상대 스톤을 하우스 밖으로 쳐냄 → 굿샷, 2연속이면 FEVER 2샷
    function judgeShot() {
      var st = S.shotStone, team = S.turn, kind = '', i, lost = 0;
      if (st && st.alive && houseDist(st) <= R_BTN + STONE_R) kind = 'button';
      for (i = 0; i < S.preOpp.length; i++) if (!inHouse(S.preOpp[i])) lost++;
      if (lost > 0) kind = kind === 'button' ? 'button' : 'takeout';
      S.lastKind = kind;
      if (kind) {
        S.streak[team]++; S.goodShots[team]++;
        ev({ type: 'shotResult', team: team, kind: kind, streak: S.streak[team], lost: lost });
        if (S.streak[team] >= 2) {
          S.streak[team] = 0; S.fever[team] = 2; S.feverCount[team]++;
          ev({ type: 'fever', team: team });
        }
      } else if (S.streak[team] > 0) {
        S.streak[team] = 0;
        ev({ type: 'shotResult', team: team, kind: '', streak: 0, lost: 0 });
      }
    }
  
    function nextTurn() {
      if (S.left[0] > 0 || S.left[1] > 0) {
        if (S.left[0] !== S.left[1]) S.turn = S.left[0] > S.left[1] ? 0 : 1;
        else S.turn = S.firstThrower;
        if (S.left[S.turn] <= 0) S.turn = 1 - S.turn;
        S.phase = 'aim';
        return;
      }
      scoreEnd();
    }
  
    function scoreEnd() {
      var ih = [[], []], i, st, d;
      for (i = 0; i < S.stones.length; i++) {
        st = S.stones[i]; if (!inHouse(st)) continue;
        d = houseDist(st);
        ih[st.team].push({ st: st, d: d });
      }
      ih[0].sort(function (a, b) { return a.d - b.d; });
      ih[1].sort(function (a, b) { return a.d - b.d; });
      var pts = [0, 0], a0 = ih[0][0], b0 = ih[1][0];
      S.scoring = [];
      if (a0 || b0) {
        var win = (!b0 || (a0 && a0.d < b0.d)) ? 0 : 1, other = 1 - win;
        var lim = ih[other][0] ? ih[other][0].d : 1e9, n = 0, list = ih[win];
        for (i = 0; i < list.length; i++) if (list[i].d < lim) { n++; S.scoring.push(list[i].st); }
        pts[win] = n; S.score[win] += n;
      }
      S.endScores.push({ end: S.end, m: pts[0], p: pts[1] });
      ev({ type: 'end', end: S.end, m: pts[0], p: pts[1], score: S.score.slice() });
      S.phase = 'endScore';
    }
  
    function nextEnd() {
      if (S.phase !== 'endScore') return;
      if ((S.end >= ENDS && S.score[0] !== S.score[1]) || S.end >= MAX_ENDS) { finish(); return; }
      S.end++;
      S.firstThrower = 1 - S.firstThrower; S.turn = S.firstThrower;
      S.left = [STONES_PER_END, STONES_PER_END]; S.stones = []; S.shotStone = null; S.scoring = []; S.phase = 'aim';
      ev({ type: 'newend', end: S.end });
    }
    function finish() {
      S.phase = 'over';
      S.winner = S.score[0] === S.score[1] ? -1 : (S.score[0] > S.score[1] ? 0 : 1);
      ev({ type: 'over', score: S.score.slice(), winner: S.winner });
    }
    function removeStone(st, why) { st.alive = false; st.moving = false; st.vx = 0; st.vy = 0; ev({ type: 'out', why: why, team: st.team, x: st.x, y: st.y }); }
  
    function stepMoving(st, dt) {
      var sp = Math.sqrt(st.vx * st.vx + st.vy * st.vy);
      if (sp <= 0) return;
      var sw = S.sweep.active && S.sweep.energy > 0 && st === S.shotStone;
      var nsp = Math.max(0, sp - DECEL * (sw ? SWEEP_MULT : 1) * dt), k = nsp / sp;
      st.vx *= k; st.vy *= k;
      if (st.spin && nsp > 1) {
        var px = -st.vy / nsp, py = st.vx / nsp, curlA = st.spin * 0.0035 * (sw ? 0.35 : 1);
        st.vx += px * curlA * nsp * dt; st.vy += py * curlA * nsp * dt;
      }
      st.x += st.vx * dt; st.y += st.vy * dt;
      if (st.x < STONE_R + 4) { st.x = STONE_R + 4; st.vx = Math.abs(st.vx) * 0.72; ev({ type: 'board' }); }
      if (st.x > W - STONE_R - 4) { st.x = W - STONE_R - 4; st.vx = -Math.abs(st.vx) * 0.72; ev({ type: 'board' }); }
      if (st.y < BACK_Y - STONE_R) removeStone(st, 'back');
      else if (st.y > H - STONE_R) { st.y = H - STONE_R; st.vy = -Math.abs(st.vy) * 0.5; }
    }
  
    function collide(a, b) {
      var dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, min = STONE_R * 2;
      if (d2 >= min * min || d2 === 0) return false;
      var d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = min - d;
      a.x -= nx * ov / 2; a.y -= ny * ov / 2; b.x += nx * ov / 2; b.y += ny * ov / 2;
      var va = a.vx * nx + a.vy * ny, vb = b.vx * nx + b.vy * ny;
      if (va - vb > 0) {
        var e = 0.9, ja = (1 + e) / 2 * (va - vb);
        a.vx -= ja * nx; a.vy -= ja * ny; b.vx += ja * nx; b.vy += ja * ny;
        a.moving = true; b.moving = true;
        ev({ type: 'hit', speed: va - vb, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, inHouse: houseDist({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) < R_OUT + 20 });
        return true;
      }
      return false;
    }
  
    function aiDecide() {
      var own = [], opp = [], i, st, d;
      for (i = 0; i < S.stones.length; i++) {
        st = S.stones[i]; if (!inHouse(st)) continue;
        d = houseDist(st);
        (st.team === 1 ? own : opp).push({ st: st, d: d });
      }
      own.sort(function (a, b) { return a.d - b.d; });
      opp.sort(function (a, b) { return a.d - b.d; });
      var tx, ty, extra = 1;
      if (opp.length && (!own.length || opp[0].d < own[0].d - 4)) { tx = opp[0].st.x; ty = opp[0].st.y; extra = 1.22; }
      else if (!opp.length && !own.length && S.left[1] > 2) { tx = HX + (rng() - 0.5) * 60; ty = HOG_Y - 90 - rng() * 60; }
      else { tx = HX + (rng() - 0.5) * 24; ty = HY + (rng() - 0.5) * 16; }
      var dx = tx - HACK.x, dy = ty - HACK.y, dist = Math.sqrt(dx * dx + dy * dy);
      var angle = Math.atan2(dy, dx) + (rng() - 0.5) * 0.045 * AI_NOISE;
      var v = Math.sqrt(2 * DECEL * dist) * extra * (1 + (rng() - 0.5) * 0.06 * AI_NOISE);
      var power = speedToPower(v);
      S.target = { x: tx, y: ty };
      return { angle: angle, power: power, tx: tx, ty: ty };
    }
    function aiSweepThink() {
      var st = S.shotStone;
      if (!st || !st.moving || !st.alive || !S.target) { S.sweep.active = false; return; }
      var sp = Math.sqrt(st.vx * st.vx + st.vy * st.vy);
      var stopY = st.y - (sp * sp) / (2 * DECEL);
      S.sweep.active = (stopY > S.target.y + 22) && S.sweep.energy > 6;
    }
  
    function tick(dt) {
      dt = Math.min(dt, 0.08);
      var sub = 3, sdt = dt / sub, s, i, j, a, b;
      for (s = 0; s < sub; s++) {
        if (S.phase !== 'slide') return;
        S.moveT += sdt;
        if (S.mode === '1p' && S.turn === 1) aiSweepThink();
        if (S.sweep.active && S.sweep.energy > 0 && !S.feverShot) S.sweep.energy = Math.max(0, S.sweep.energy - 30 * sdt);
        if (S.feverShot) S.sweep.energy = 100;
        for (i = 0; i < S.stones.length; i++) { a = S.stones[i]; if (a.alive && a.moving) stepMoving(a, sdt); }
        for (i = 0; i < S.stones.length; i++) {
          a = S.stones[i]; if (!a.alive) continue;
          for (j = i + 1; j < S.stones.length; j++) { b = S.stones[j]; if (b.alive) collide(a, b); }
        }
        var anyMoving = false;
        for (i = 0; i < S.stones.length; i++) {
          a = S.stones[i]; if (!a.alive || !a.moving) continue;
          if (Math.sqrt(a.vx * a.vx + a.vy * a.vy) < 6) {
            a.moving = false; a.vx = 0; a.vy = 0;
            if (a.y > HOG_Y) removeStone(a, 'hog');
          } else anyMoving = true;
        }
        if (!anyMoving) {
          ev({ type: 'stop' });
          S.sweep.active = false; S.target = null;
          judgeShot();
          S.feverShot = false;
          nextTurn(); return;
        }
      }
    }
    function advance() { if (S.phase === 'endScore') nextEnd(); }
    return { S: S, shoot: shoot, tick: tick, advance: advance, reset: reset, scoreEnd: scoreEnd, aiDecide: aiDecide, speedToPower: speedToPower, powerToSpeed: powerToSpeed,
      houseDist: houseDist,
      consts: { W: W, H: H, HX: HX, HY: HY, R_OUT: R_OUT, R_MID: R_MID, R_BTN: R_BTN, STONE_R: STONE_R, HACK: HACK, HOG_Y: HOG_Y, BACK_Y: BACK_Y, DECEL: DECEL } };
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function ease(k) { k = clamp(k, 0, 1); return 1 - (1 - k) * (1 - k) * (1 - k); }

  GameLand.register({
    id: 'curling',
    title: '네온 컬링 마스터',
    icon: '🥌',
    genre: '스포츠',
    accent: '#5fffd1',
    badge: '스포츠·2인 대전',
    isNew: false,
    desc: '스톤을 당겼다 놓아 던지고, 스위핑으로 거리를 맞추는 4엔드 컬링. 버튼 터치·테이크아웃 2연속이면 🔥 FEVER! 혼자서는 AI(3단계)와, 둘이서는 한 화면에서 번갈아 대결해요.',
    keywords: '컬링 스톤 스위핑 하우스 피버 스포츠 2인 대전 한화면 번갈아 네온 말동무의 친구',
    best: function (v) { return v + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: function (ctx, w, h, t) {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0b1a3c'); g.addColorStop(1, '#13264d');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      var cx = w * 0.5, cy = h * 0.34, r = Math.min(w, h) * 0.3;
      ctx.lineWidth = Math.max(2, r * 0.18);
      ctx.strokeStyle = 'rgba(95,143,255,.75)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.6, 0, 6.283); ctx.stroke();
      ctx.fillStyle = '#ff5fc8'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.22, 0, 6.283); ctx.fill();
      var k = ((t / 1400) % 1), sy = h * 1.05 - k * (h * 0.75), sr = Math.max(5, r * 0.26), sx = cx + Math.sin(k * 3) * 6;
      ctx.fillStyle = 'rgba(255,154,61,.55)';
      for (var i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(sx, sy + i * sr * 0.9, sr * (1 - i * 0.18), 0, 6.283); ctx.fill(); }
      ctx.fillStyle = '#e8eefc'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#5fffd1'; ctx.beginPath(); ctx.arc(sx, sy, sr * 0.5, 0, 6.283); ctx.fill();
    },
    create: function (root, api) {
      var wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;width:100%;height:100%;min-height:320px;display:flex;align-items:center;justify-content:center;background:#050a1c;touch-action:none;overflow:hidden;';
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

      var save = { plays: 0, wins: 0, losses: 0, draws: 0, bestMargin: 0, vs2p: 0, level: 1, fevers: 0, takeouts: 0, buttons: 0 };
      try { var raw = localStorage.getItem(STORE); if (raw) save = Object.assign(save, JSON.parse(raw)); } catch (e) {}
      save.level = clamp(save.level | 0, 0, 2);
      function persist() { try { localStorage.setItem(STORE, JSON.stringify(save)); } catch (e) {} }

      var ui = 'menu', mode = '1p', core = null, K = makeCore(1, '1p', 1).consts, level = save.level;
      var curl = 0, sweepHeld = false, drag = null, aiPlan = null, aiT = 0;
      var shake = 0, pts = [], banner = null, marq = null, overInfo = null, tAll = 0, raf = 0, last = 0, destroyed = false;
      var slowT = 0, slowX = 240, slowY = 252, endT = 0, prevPhase = '', endPrev = [0, 0], feverFlash = 0;
      var btns = [], scratches = [], i0;
      for (i0 = 0; i0 < 26; i0++) scratches.push({ x: rnd(10, W - 10), y: rnd(120, H - 80), l: rnd(30, 120), a: rnd(-0.5, 0.5) });

      function typing() {
        var a = document.activeElement;
        return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
      }
      function isHumanTurn() {
        if (!core || ui !== 'play') return false;
        if (core.S.phase !== 'aim') return false;
        return mode === '2p' || core.S.turn === 0;
      }
      function teamName(t) {
        if (mode === '2p') return t === 0 ? '1P 민트' : '2P 마젠타';
        return t === 0 ? '나 · 민트' : 'AI · 마젠타';
      }
      function say(text, col, life) { banner = { text: text, col: col || '#fff', t: 0, life: life || 1.6 }; }
      function board(text, col) { marq = { text: text, col: col || '#fff', t: 0 }; }
      function burst(x, y, n, col, sp, grav) {
        if (!isFinite(x) || !isFinite(y)) return;
        for (var i = 0; i < n; i++) {
          var a = rnd(0, 6.283), v = rnd(30, sp || 200);
          pts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: rnd(0.3, 0.7), col: col, g: grav || 0 });
        }
        if (pts.length > 220) pts.splice(0, pts.length - 220);
      }

      function newGame(m) {
        mode = m === '2p' ? '2p' : '1p';
        core = makeCore((Date.now() & 0x7fffffff) || 1, mode, level);
        K = core.consts;
        curl = 0; sweepHeld = false; drag = null; aiPlan = null; aiT = 0; pts = []; shake = 0; overInfo = null; banner = null; marq = null;
        slowT = 0; endT = 0; prevPhase = ''; feverFlash = 0;
        ui = 'play';
        save.plays++; persist();
        try { api.addPlay(); } catch (e) {}
        S('power');
        say('1엔드 시작! ' + teamName(0) + ' 먼저', MINT, 1.8);
      }

      function finishGame() {
        var s = core.S, win = s.winner;
        var info = { winner: win, score: s.score.slice(), coins: 0, best: false, sc: 0, fevers: s.feverCount.slice() };
        if (mode === '1p') {
          var diff = s.score[0] - s.score[1];
          var base = s.score[0] * 100 + (win === 0 ? 500 : 0) + Math.max(0, diff) * 50 + s.feverCount[0] * 60 + s.goodShots[0] * 15;
          info.sc = Math.round(Math.max(0, base) * LV_MULT[level]);
          var prev = 0; try { prev = api.getBest ? (api.getBest() || 0) : 0; } catch (e) {}
          info.best = info.sc > prev;
          try { api.setBest(info.sc); } catch (e) {}
          info.coins = clamp(Math.round(info.sc / 60) + (win === 0 ? 8 : 2), 1, 40);
          if (win === 0) save.wins++; else if (win === 1) save.losses++; else save.draws++;
          if (diff > save.bestMargin) save.bestMargin = diff;
        } else {
          info.coins = 6; save.vs2p++;
        }
        save.fevers += s.feverCount[0] + (mode === '2p' ? s.feverCount[1] : 0);
        try { api.addCoins(info.coins, '네온 컬링 점수'); } catch (e) {}
        persist();
        overInfo = info;
        ui = 'over';
        S(win === 1 && mode === '1p' ? 'lose' : 'win');
      }

      function handleEvents() {
        if (!core) return;
        var evs = core.S.events; core.S.events = [];
        for (var i = 0; i < evs.length; i++) {
          var e = evs[i], col;
          if (e.type === 'thrown') { S(e.fever ? 'fever' : 'dash'); }
          else if (e.type === 'feverShot') { board('🔥 FEVER 샷! 스위핑 무한 · 남은 ' + e.left + '샷', FIRE); }
          else if (e.type === 'hit') {
            S(e.speed > 160 ? 'hit' : 'stone'); shake = Math.max(shake, Math.min(8, e.speed / 55));
            burst(e.x, e.y, 12, '#ffffff', 190);
            if (e.inHouse && e.speed > 170) { slowT = 0.6; slowX = e.x; slowY = e.y; S('boom'); }
          }
          else if (e.type === 'board') { S('bounce'); }
          else if (e.type === 'out') {
            S('drop'); burst(e.x, e.y, 14, e.team === 0 ? MINT : MAG, 220);
            say(e.why === 'hog' ? '호그 라인을 못 넘었어요!' : '스톤 아웃!', '#ff9f6b', 1.3);
          }
          else if (e.type === 'stop') { S('tap'); }
          else if (e.type === 'shotResult') {
            col = e.team ? MAG : MINT;
            if (e.kind === 'button') { save.buttons++; board('🎯 BUTTON! 버튼 터치' + (e.streak === 1 ? ' · 한 번 더 성공하면 FEVER!' : ''), col); S('coin'); }
            else if (e.kind === 'takeout') { save.takeouts++; board('💥 TAKEOUT! 상대 스톤 아웃' + (e.streak === 1 ? ' · 한 번 더 성공하면 FEVER!' : ''), col); S('combo'); }
            else board('연속이 끊겼어요 — 다시 도전!', 'rgba(255,255,255,.8)');
            if (e.kind) { burst(K.HX, K.HY, 12, col, 160); }
          }
          else if (e.type === 'fever') {
            col = e.team ? MAG : MINT;
            S('fever'); feverFlash = 1.2; shake = Math.max(shake, 6);
            say('🔥 FEVER! ' + teamName(e.team) + ' 다음 2샷', FIRE, 2.4);
            board('🔥 FEVER ×2샷 — 스위핑 무한 · 불꽃 스톤!', FIRE);
            burst(W / 2, 400, 40, FIRE, 320, 260);
          }
          else if (e.type === 'end') {
            var gain = e.m || e.p, who = e.m ? 0 : 1;
            if (gain) { S('combo'); say(teamName(who) + ' +' + gain + '점!', who ? MAG : MINT, 2.2); burst(K.HX, K.HY, 30, who ? MAG : MINT, 260); }
            else { S('tap'); say('이번 엔드는 무득점', '#fff', 2); }
          }
          else if (e.type === 'newend') { S('power'); say(e.end + '엔드 시작!', GOLD, 1.6); board(e.end + '엔드 · ' + teamName(core.S.turn) + ' 먼저 던져요', GOLD); }
          else if (e.type === 'over') { finishGame(); }
        }
      }

      function toV(e) {
        var r = cv.getBoundingClientRect();
        return { x: (e.clientX - r.left) / (r.width || W) * W, y: (e.clientY - r.top) / (r.height || H) * H };
      }
      function hit(b, p) { return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }

      function press(id) {
        S('click');
        if (id === 'p1') newGame('1p');
        else if (id === 'p2') newGame('2p');
        else if (id === 'lv0' || id === 'lv1' || id === 'lv2') { level = +id.charAt(2); save.level = level; persist(); }
        else if (id === 'hub') { try { api.back(); } catch (e) {} }
        else if (id === 'pause') { if (ui === 'play') ui = 'pause'; }
        else if (id === 'resume') { if (ui === 'pause') ui = 'play'; }
        else if (id === 'restart') newGame(mode);
        else if (id === 'menu') { ui = 'menu'; core = null; pts = []; }
        else if (id === 'again') newGame(mode);
        else if (id === 'curl') { curl = curl === 0 ? 1 : (curl === 1 ? -1 : 0); }
        else if (id === 'next') { if (core && ui === 'play' && endT > 2.0) { core.advance(); handleEvents(); } }
      }

      function onDown(e) {
        if (destroyed) return;
        var p = toV(e), i;
        for (i = btns.length - 1; i >= 0; i--) {
          if (hit(btns[i], p)) {
            if (btns[i].off) return;
            if (btns[i].id === 'sweep') { sweepHeld = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {} return; }
            press(btns[i].id); return;
          }
        }
        if (ui === 'play' && isHumanTurn()) {
          var dx = p.x - K.HACK.x, dy = p.y - K.HACK.y;
          if (Math.sqrt(dx * dx + dy * dy) < 170 && p.y > 520) {
            drag = { x: p.x, y: p.y };
            try { cv.setPointerCapture(e.pointerId); } catch (x) {}
            S('tick');
          }
        }
      }
      function onMove(e) { if (drag) { var p = toV(e); drag.x = p.x; drag.y = p.y; } }
      // 스톤을 아래로 당기면 반대(위) 방향으로 던진다
      function aimOf(d) {
        var vx = K.HACK.x - d.x, vy = K.HACK.y - d.y;
        if (vy >= -4) return null;
        var len = Math.sqrt(vx * vx + vy * vy);
        var ang = clamp(Math.atan2(vy, vx), -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
        return { ang: ang, len: len, pw: clamp((len - 24) / 210, 0, 1) };
      }
      function onUp() {
        sweepHeld = false;
        if (drag) {
          var a = aimOf(drag); drag = null;
          if (a && a.pw > 0.06 && isHumanTurn()) { core.shoot(a.ang, a.pw, curl); handleEvents(); }
          else S('invalid');
        }
      }
      function onKeyDown(e) {
        if (typing()) return;
        if (e.code === 'Space') { sweepHeld = true; e.preventDefault(); }
        else if (e.code === 'KeyC') { if (ui === 'play') press('curl'); }
        else if (e.code === 'KeyP' || e.code === 'Escape') { if (ui === 'play') ui = 'pause'; else if (ui === 'pause') ui = 'play'; }
        else if (e.code === 'Enter' && core && core.S.phase === 'endScore' && ui === 'play') press('next');
      }
      function onKeyUp(e) { if (e.code === 'Space') sweepHeld = false; }
      function onVis() { if (document.hidden && ui === 'play') ui = 'pause'; }

      cv.addEventListener('pointerdown', onDown);
      cv.addEventListener('pointermove', onMove);
      cv.addEventListener('pointerup', onUp);
      cv.addEventListener('pointercancel', onUp);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVis);

      function update(dt) {
        tAll += dt;
        if (shake > 0) shake = Math.max(0, shake - dt * 18);
        if (feverFlash > 0) feverFlash = Math.max(0, feverFlash - dt);
        if (slowT > 0) slowT = Math.max(0, slowT - dt);
        if (banner) { banner.t += dt; if (banner.t > banner.life) banner = null; }
        if (marq) { marq.t += dt; if (marq.t > 6) marq = null; }
        var i, p;
        for (i = pts.length - 1; i >= 0; i--) {
          p = pts[i]; p.t += dt; if (p.t > p.life) { pts.splice(i, 1); continue; }
          if (p.g) p.vy += p.g * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; if (!p.g) p.vy *= 0.94;
        }
        if (ui === 'over' && overInfo && overInfo.winner !== -1 && !(mode === '1p' && overInfo.winner === 1) && Math.random() < 0.7) {
          pts.push({ x: rnd(0, W), y: -10, vx: rnd(-30, 30), vy: rnd(40, 120), t: 0, life: 2.4, col: [MINT, MAG, GOLD, '#fff'][(Math.random() * 4) | 0], g: 60 });
        }
        if (ui !== 'play' || !core) return;
        var s = core.S;
        if (s.phase === 'endScore' && prevPhase !== 'endScore') {
          endT = 0;
          var le = s.endScores[s.endScores.length - 1] || { m: 0, p: 0 };
          endPrev = [s.score[0] - le.m, s.score[1] - le.p];
        }
        if (s.phase === 'endScore') endT += dt;
        prevPhase = s.phase;
        if (s.phase === 'aim' && mode === '1p' && s.turn === 1) {
          if (!aiPlan) { aiPlan = core.aiDecide(); aiT = 0; }
          aiT += dt;
          if (aiT > 1.3) { var pl = aiPlan; aiPlan = null; core.shoot(pl.angle, pl.power, 0); }
        } else aiPlan = null;
        if (s.phase === 'slide') {
          var human = mode === '2p' || s.turn === 0;
          if (human) s.sweep.active = sweepHeld && s.sweep.energy > 0;
          var q;
          for (i = 0; i < s.stones.length; i++) {
            q = s.stones[i];
            if (!q.tr) q.tr = [];
            if (q.alive && q.moving) { q.tr.push({ x: q.x, y: q.y }); if (q.tr.length > 14) q.tr.shift(); }
            else if (q.tr.length) q.tr.shift();
          }
          core.tick(dt * (slowT > 0 ? 0.3 : 1));
          var sh = s.shotStone;
          if (sh && sh.alive && sh.moving) {
            if (s.sweep.active) burst(sh.x + rnd(-8, 8), sh.y - 16, 1, '#bfefff', 120);
            if (s.feverShot) burst(sh.x + rnd(-6, 6), sh.y + 12, 2, [FIRE, '#ff6b3d', GOLD][(Math.random() * 3) | 0], 90);
            else if (Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy) > 260 && Math.random() < 0.5) burst(sh.x + rnd(-6, 6), sh.y + 14, 1, 'rgba(210,235,255,.9)', 50);
          }
        }
        handleEvents();
      }

      function txt(s, x, y, size, col, align, weight) {
        ctx.font = (weight || 'bold') + ' ' + size + 'px ' + FONT;
        ctx.fillStyle = col || '#fff'; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(s, x, y);
      }
      function fit(s, maxW, size, weight) {
        var sz = size;
        ctx.font = (weight || 'bold') + ' ' + sz + 'px ' + FONT;
        while (sz > 9 && ctx.measureText(s).width > maxW) { sz -= 1; ctx.font = (weight || 'bold') + ' ' + sz + 'px ' + FONT; }
        return sz;
      }
      function rrect(x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
      }
      function button(id, x, y, w, h, label, col, off, sel) {
        btns.push({ id: id, x: x, y: y, w: w, h: h, off: !!off });
        ctx.save();
        ctx.globalAlpha = off ? 0.4 : 1;
        rrect(x, y, w, h, 14);
        ctx.fillStyle = sel ? 'rgba(70,60,10,.9)' : 'rgba(10,20,50,.85)'; ctx.fill();
        ctx.lineWidth = sel ? 3.5 : 2.5; ctx.strokeStyle = col || MINT; ctx.shadowColor = col || MINT; ctx.shadowBlur = off ? 0 : 10; ctx.stroke();
        ctx.shadowBlur = 0;
        var sz = fit(label, w - 18, h < 48 ? 17 : 20);
        txt(label, x + w / 2, y + h / 2 + 1, sz, '#fff');
        ctx.restore();
      }
      function ring(r, fill, stroke, lw) {
        ctx.beginPath(); ctx.arc(K.HX, K.HY, r, 0, 6.283);
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.lineWidth = lw || 3; ctx.strokeStyle = stroke; ctx.stroke(); }
      }
      function feverActive() { return !!(core && core.S.feverShot && core.S.phase === 'slide'); }
      function drawRink() {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0a1838'); g.addColorStop(0.5, '#10264f'); g.addColorStop(1, '#0b1a3a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(190,225,255,.08)'; ctx.lineWidth = 1;
        for (var i = 0; i < scratches.length; i++) {
          var sc = scratches[i]; ctx.beginPath(); ctx.moveTo(sc.x, sc.y); ctx.lineTo(sc.x + Math.cos(sc.a) * sc.l, sc.y + Math.sin(sc.a) * sc.l); ctx.stroke();
        }
        var fv = feverActive(), edge = fv ? FIRE : BLUE;
        ctx.lineWidth = fv ? 6 : 4; ctx.strokeStyle = fv ? 'rgba(255,154,61,.8)' : 'rgba(95,143,255,.55)'; ctx.shadowColor = edge; ctx.shadowBlur = fv ? 18 : 10;
        ctx.beginPath(); ctx.moveTo(3, 150); ctx.lineTo(3, H - 70); ctx.moveTo(W - 3, 150); ctx.lineTo(W - 3, H - 70); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.setLineDash([8, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.18)';
        ctx.beginPath(); ctx.moveTo(K.HX, 150); ctx.lineTo(K.HX, H - 70); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(8, K.HOG_Y); ctx.lineTo(W - 8, K.HOG_Y); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,95,95,.55)';
        ctx.beginPath(); ctx.moveTo(8, K.BACK_Y); ctx.lineTo(W - 8, K.BACK_Y); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(8, K.HY); ctx.lineTo(W - 8, K.HY); ctx.stroke();
        txt('HOG LINE', 52, K.HOG_Y - 10, 11, 'rgba(255,255,255,.4)');
        ring(K.R_OUT + 2, 'rgba(60,110,255,.30)', 'rgba(95,143,255,.9)', 3);
        ring(K.R_MID, 'rgba(235,245,255,.22)', 'rgba(255,255,255,.75)', 3);
        ring(K.R_BTN, 'rgba(255,95,200,.55)', 'rgba(255,170,230,.95)', 3);
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(K.HX, K.HY, 2.5, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(190,225,255,.25)';
        ctx.beginPath(); ctx.ellipse(K.HACK.x, K.HACK.y + 18, 30, 7, 0, 0, 6.283); ctx.fill();
        if (fv) { ctx.fillStyle = 'rgba(255,140,40,' + (0.05 + 0.04 * Math.sin(tAll * 14)) + ')'; ctx.fillRect(0, 150, W, H - 150); }
      }
      function drawStone(st, fever) {
        var R = K.STONE_R, x = st.x, y = st.y, c = st.team ? MAG : MINT, i, tp;
        if (st.tr) for (i = 0; i < st.tr.length; i++) {
          tp = st.tr[i]; ctx.globalAlpha = 0.05 + 0.2 * (i / st.tr.length);
          ctx.fillStyle = fever ? FIRE : c; ctx.beginPath(); ctx.arc(tp.x, tp.y, R * (0.5 + 0.5 * i / st.tr.length), 0, 6.283); ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 5, R + 1, R - 1, 0, 0, 6.283); ctx.fill();
        ctx.save();
        ctx.shadowColor = fever ? FIRE : c; ctx.shadowBlur = fever ? 24 : 14;
        var g = ctx.createRadialGradient(x - 4, y - 4, 2, x, y, R);
        g.addColorStop(0, '#f4f8ff'); g.addColorStop(1, '#8a97b8');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.283); ctx.fill();
        ctx.restore();
        ctx.lineWidth = 3; ctx.strokeStyle = fever ? FIRE : c; ctx.beginPath(); ctx.arc(x, y, R - 2, 0, 6.283); ctx.stroke();
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, 6, 0, 6.283); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.beginPath(); ctx.arc(x - 1.6, y - 1.6, 2.2, 0, 6.283); ctx.fill();
      }
      function drawRanks() {
        var s = core.S, i, st;
        for (i = 0; i < s.scoring.length; i++) {
          st = s.scoring[i];
          var k = 0.5 + 0.5 * Math.sin(tAll * 6 + i);
          ctx.save(); ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,228,94,.55)';
          ctx.beginPath(); ctx.moveTo(K.HX, K.HY); ctx.lineTo(st.x, st.y); ctx.stroke(); ctx.setLineDash([]);
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,228,94,' + (0.5 + 0.5 * k) + ')'; ctx.shadowColor = GOLD; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.arc(st.x, st.y, K.STONE_R + 5 + k * 2, 0, 6.283); ctx.stroke(); ctx.restore();
          txt(String(i + 1), st.x, st.y - K.STONE_R - 14, 15, GOLD);
        }
      }
      function drawHud() {
        var s = core.S;
        ctx.fillStyle = 'rgba(5,10,28,.78)'; ctx.fillRect(0, 0, W, 112);
        function box(x, team) {
          var col = team ? MAG : MINT, act = s.phase === 'aim' && s.turn === team, fv = s.fever[team] > 0;
          rrect(x, 10, 138, 84, 14);
          ctx.fillStyle = act ? 'rgba(20,40,80,.95)' : 'rgba(12,22,50,.85)'; ctx.fill();
          ctx.lineWidth = act ? 3.5 : 2; ctx.strokeStyle = fv ? FIRE : col; ctx.shadowColor = fv ? FIRE : col; ctx.shadowBlur = (act || fv) ? 14 : 0; ctx.stroke(); ctx.shadowBlur = 0;
          var nm = teamName(team); txt(nm, x + 69, 26, fit(nm, 124, 14), col);
          txt(String(s.score[team]), x + 58, 54, 34, '#fff');
          if (fv) txt('🔥' + s.fever[team], x + 112, 54, 18, FIRE);
          else if (s.streak[team] > 0) txt('⚡1/2', x + 112, 54, 13, col);
          for (var k = 0; k < 4; k++) {
            ctx.fillStyle = k < s.left[team] ? col : 'rgba(255,255,255,.15)';
            ctx.beginPath(); ctx.arc(x + 31 + k * 25, 80, 6.5, 0, 6.283); ctx.fill();
          }
        }
        box(10, 0); box(332, 1);
        txt('END ' + s.end + (s.end > 4 ? ' (연장)' : ' / 4'), W / 2, 28, 16, GOLD);
        button('pause', W / 2 - 34, 46, 68, 40, '⏸', '#9fb4ff');
      }
      function drawMarquee() {
        var s = core.S, text, col;
        if (marq && marq.t < 5.5) { text = marq.text; col = marq.col; }
        else if (s.phase === 'aim') { text = (s.fever[s.turn] > 0 ? '🔥 FEVER 차례 · ' : '') + teamName(s.turn) + ' 차례'; col = s.fever[s.turn] > 0 ? FIRE : (s.turn ? MAG : MINT); }
        else if (s.phase === 'slide') { text = (mode === '2p' || s.turn === 0) ? '🧹 SWEEP을 눌러서 거리를 맞춰요' : 'AI가 던지는 중…'; col = '#bcd0ff'; }
        else { text = '엔드 결과'; col = GOLD; }
        var pulse = (col === FIRE) ? 0.75 + 0.25 * Math.sin(tAll * 10) : 1;
        rrect(14, 118, W - 28, 30, 10); ctx.fillStyle = 'rgba(6,12,32,.88)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.globalAlpha = pulse; ctx.shadowColor = col; ctx.shadowBlur = 8; ctx.stroke(); ctx.shadowBlur = 0;
        txt(text, W / 2, 134, fit(text, W - 56, 15), col); ctx.globalAlpha = 1;
      }
      function drawControls() {
        var s = core.S;
        var curlLabel = curl === 0 ? '➡ 직진' : (curl === 1 ? '↻ 오른쪽 컬' : '↺ 왼쪽 컬');
        button('curl', 12, 792, 150, 52, curlLabel, '#9fb4ff', ui !== 'play');
        var human = mode === '2p' || s.turn === 0;
        var canSweep = s.phase === 'slide' && human;
        var lab = canSweep ? (s.feverShot ? '🔥 무한 스위핑' : '🧹 문질러요!') : '🧹 SWEEP';
        btns.push({ id: 'sweep', x: 318, y: 792, w: 150, h: 52, off: !canSweep });
        ctx.save(); ctx.globalAlpha = canSweep ? 1 : 0.45;
        rrect(318, 792, 150, 52, 14); ctx.fillStyle = (canSweep && sweepHeld) ? 'rgba(60,160,200,.85)' : 'rgba(10,20,50,.85)'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = s.feverShot ? FIRE : '#7fe8ff'; ctx.stroke();
        txt(lab, 393, 811, fit(lab, 132, 19), '#fff');
        ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(330, 828, 126, 8);
        ctx.fillStyle = s.feverShot ? FIRE : (s.sweep.energy > 25 ? '#7fe8ff' : '#ff9f6b'); ctx.fillRect(330, 828, 126 * (s.sweep.energy / 100), 8);
        ctx.restore();
      }
      function drawAim() {
        var s = core.S;
        if (s.phase !== 'aim') return;
        var a = null, pw = 0;
        if (drag) { a = aimOf(drag); if (a) pw = a.pw; }
        else if (aiPlan && mode === '1p' && s.turn === 1) { a = { ang: aiPlan.angle }; pw = aiPlan.power; }
        if (a) {
          var dist = 60 + 760 * pw, ex = K.HACK.x + Math.cos(a.ang) * dist, ey = K.HACK.y + Math.sin(a.ang) * dist;
          var col = s.fever[s.turn] > 0 ? FIRE : (s.turn ? MAG : MINT);
          ctx.save(); ctx.setLineDash([6, 9]); ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(K.HACK.x, K.HACK.y); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
          ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.arc(ex, ey, K.STONE_R, 0, 6.283); ctx.stroke();
          ctx.restore();
          if (drag) {
            ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(K.HACK.x, K.HACK.y); ctx.lineTo(drag.x, drag.y); ctx.stroke();
            txt('세기 ' + Math.round(pw * 100) + '%', K.HACK.x, K.HACK.y - 40, 16, col);
          }
        }
        if (isHumanTurn() && !drag) {
          ctx.globalAlpha = 0.55 + 0.45 * Math.sin(tAll * 4);
          txt('⬇ 스톤을 아래로 당겼다 놓아요', W / 2, 690, 17, '#fff'); ctx.globalAlpha = 1;
        }
      }
      function drawBanner() {
        if (!banner) return;
        var k = banner.t / banner.life, a = k < 0.12 ? k / 0.12 : (k > 0.8 ? (1 - k) / 0.2 : 1);
        ctx.save(); ctx.globalAlpha = clamp(a, 0, 1);
        var sz = fit(banner.text, W - 70, 26);
        ctx.font = 'bold ' + sz + 'px ' + FONT;
        var tw = ctx.measureText(banner.text).width + 40;
        rrect(W / 2 - tw / 2, 396, tw, 52, 16); ctx.fillStyle = 'rgba(8,16,40,.88)'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = banner.col; ctx.shadowColor = banner.col; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
        txt(banner.text, W / 2, 423, sz, '#fff');
        ctx.restore();
      }
      function drawFeverFlash() {
        if (feverFlash <= 0) return;
        ctx.save(); ctx.globalAlpha = Math.min(0.35, feverFlash * 0.3); ctx.fillStyle = FIRE; ctx.fillRect(0, 0, W, H); ctx.restore();
        ctx.save(); ctx.globalAlpha = Math.min(1, feverFlash);
        txt('🔥 FEVER 🔥', W / 2, 330 - (1.2 - feverFlash) * 30, 54, GOLD);
        ctx.restore();
      }
      function drawEndCard() {
        var s = core.S, k = ease((endT - 1.5) / 0.5);
        if (k <= 0) return;
        var y0 = 400 + (1 - k) * 140;
        ctx.save(); ctx.globalAlpha = k;
        rrect(40, y0, 400, 340, 20); ctx.fillStyle = 'rgba(10,20,50,.96)'; ctx.fill();
        ctx.lineWidth = 3; ctx.strokeStyle = GOLD; ctx.stroke();
        txt(s.end + '엔드 결과', W / 2, y0 + 34, 24, GOLD);
        var lastE = s.endScores[s.endScores.length - 1] || { m: 0, p: 0 };
        var res = lastE.m ? teamName(0) + ' +' + lastE.m : (lastE.p ? teamName(1) + ' +' + lastE.p : '무득점');
        txt(res, W / 2, y0 + 76, fit(res, 360, 28), lastE.m ? MINT : (lastE.p ? MAG : '#fff'));
        var ck = ease((endT - 2.0) / 0.6);
        var d0 = Math.round(endPrev[0] + (s.score[0] - endPrev[0]) * ck), d1 = Math.round(endPrev[1] + (s.score[1] - endPrev[1]) * ck);
        txt(teamName(0), 130, y0 + 118, fit(teamName(0), 130, 15), MINT); txt(teamName(1), 350, y0 + 118, fit(teamName(1), 130, 15), MAG);
        txt(String(d0), 130, y0 + 166, 46, '#fff'); txt(String(d1), 350, y0 + 166, 46, '#fff');
        txt(':', W / 2, y0 + 164, 40, '#9fb4ff');
        var rowTxt = '';
        for (var i = 0; i < s.endScores.length; i++) rowTxt += (i ? '   ' : '') + s.endScores[i].m + '-' + s.endScores[i].p;
        txt(rowTxt, W / 2, y0 + 218, fit(rowTxt, 360, 15), 'rgba(255,255,255,.65)', 'center', 'normal');
        var more = !((s.end >= 4 && s.score[0] !== s.score[1]) || s.end >= 8);
        button('next', 90, y0 + 262, 300, 54, more ? '다음 엔드 ▶' : '결과 보기 ▶', GOLD, endT < 2.0);
        ctx.restore();
      }
      function drawMenu() {
        ctx.fillStyle = 'rgba(3,6,18,.5)'; ctx.fillRect(0, 0, W, H);
        txt('🥌', W / 2, 150, 70);
        txt('네온 컬링', W / 2, 226, 42, '#fff');
        var sub = '스톤을 당겼다 놓고, 문질러서 하우스 한가운데로!';
        txt(sub, W / 2, 270, fit(sub, 420, 16), '#bcd0ff', 'center', 'normal');
        button('p1', 60, 316, 360, 66, '🤖 혼자서 · AI와 대결', MINT);
        button('p2', 60, 398, 360, 66, '👥 둘이서 · 한 화면 대결', MAG);
        txt('AI 난이도 (점수 ×' + LV_MULT[level] + ')', W / 2, 496, 14, '#bcd0ff', 'center', 'normal');
        for (var l = 0; l < 3; l++) button('lv' + l, 60 + l * 124, 512, 112, 42, LEVELS[l], l === level ? GOLD : '#6f86c8', false, l === level);
        var rules = ['① 스톤을 아래로 당겼다 놓으면 던져져요 (세기 = 당긴 길이)', '② 굴러가는 동안 SWEEP을 누르면 더 멀리, 덜 휘어요', '③ 하우스 중심에 가장 가까운 팀이 점수! 4엔드 합산', '④ 🎯버튼 터치 · 💥상대 스톤 아웃 2연속이면 🔥FEVER 2샷!'];
        for (var i = 0; i < rules.length; i++) txt(rules[i], W / 2, 590 + i * 26, fit(rules[i], 440, 14), 'rgba(255,255,255,.78)', 'center', 'normal');
        txt('통산 ' + save.wins + '승 ' + save.losses + '패 ' + save.draws + '무 · 🔥 피버 ' + save.fevers + '회 · 2인 ' + save.vs2p + '판', W / 2, 706, 14, GOLD);
        button('hub', 150, 740, 180, 50, '허브로', '#9fb4ff');
      }
      function drawPause() {
        ctx.fillStyle = 'rgba(3,6,18,.72)'; ctx.fillRect(0, 0, W, H);
        txt('⏸ 일시정지', W / 2, 250, 34, '#fff');
        button('resume', 90, 320, 300, 62, '▶ 계속하기', MINT);
        button('restart', 90, 400, 300, 62, '🔄 처음부터', GOLD);
        button('menu', 90, 480, 300, 62, '🏠 메뉴로', '#9fb4ff');
        button('hub', 90, 560, 300, 62, '허브로', '#9fb4ff');
      }
      function drawOver() {
        var s = core.S, o = overInfo;
        ctx.fillStyle = 'rgba(3,6,18,.78)'; ctx.fillRect(0, 0, W, H);
        var title = o.winner === -1 ? '🤝 무승부!' : (mode === '1p' ? (o.winner === 0 ? '🏆 승리!' : '😵 패배…') : (o.winner === 0 ? '🏆 1P 민트 승리!' : '🏆 2P 마젠타 승리!'));
        var col = o.winner === 1 ? MAG : (o.winner === 0 ? MINT : GOLD);
        txt(title, W / 2, 190, fit(title, 420, 40), col);
        txt(o.score[0] + '  :  ' + o.score[1], W / 2, 268, 60, '#fff');
        txt(teamName(0), 130, 318, fit(teamName(0), 150, 16), MINT); txt(teamName(1), 350, 318, fit(teamName(1), 150, 16), MAG);
        var rowTxt = '엔드별 ';
        for (var i = 0; i < s.endScores.length; i++) rowTxt += (i ? '   ' : '') + s.endScores[i].m + '-' + s.endScores[i].p;
        txt(rowTxt, W / 2, 358, fit(rowTxt, 420, 16), 'rgba(255,255,255,.7)', 'center', 'normal');
        var fl = '🔥 피버 ' + o.fevers[0] + (mode === '2p' ? ' : ' + o.fevers[1] : '') + '회 · 굿샷 ' + s.goodShots[0] + (mode === '2p' ? ' : ' + s.goodShots[1] : '') + '개';
        txt(fl, W / 2, 392, fit(fl, 420, 16), FIRE);
        if (mode === '1p') { var sl = '점수 ' + o.sc + ' (' + LEVELS[level] + ')' + (o.best ? ' · 🎉 최고 기록!' : ''); txt(sl, W / 2, 432, fit(sl, 420, 22), o.best ? GOLD : '#fff'); }
        txt('🪙 코인 +' + o.coins, W / 2, 470, 22, GOLD);
        button('again', 90, 520, 300, 60, '🔁 한 판 더', MINT);
        button('menu', 90, 596, 300, 56, '🏠 메뉴로', '#9fb4ff');
        button('hub', 90, 664, 300, 56, '허브로', '#9fb4ff');
      }
      function draw() {
        btns = [];
        ctx.save();
        if (shake > 0) ctx.translate(rnd(-shake, shake), rnd(-shake, shake));
        if (slowT > 0) { var z = 1 + 0.08 * clamp(slowT / 0.6, 0, 1); ctx.translate(slowX, slowY); ctx.scale(z, z); ctx.translate(-slowX, -slowY); }
        drawRink();
        var i, st;
        if (core) {
          for (i = 0; i < core.S.stones.length; i++) {
            st = core.S.stones[i];
            if (st.alive) drawStone(st, core.S.feverShot && st === core.S.shotStone && core.S.phase === 'slide');
          }
          if (core.S.phase === 'aim' && ui !== 'over') drawStone({ x: K.HACK.x, y: K.HACK.y, team: core.S.turn }, core.S.fever[core.S.turn] > 0);
          if (core.S.phase === 'endScore') drawRanks();
        }
        for (i = 0; i < pts.length; i++) {
          var p = pts[i]; ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.fillStyle = p.col; ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
        }
        ctx.globalAlpha = 1;
        ctx.restore();
        if (core && (ui === 'play' || ui === 'pause')) {
          drawAim(); drawHud(); drawMarquee(); drawControls(); drawBanner(); drawFeverFlash();
          if (core.S.phase === 'endScore' && ui === 'play') drawEndCard();
        }
        if (ui === 'menu') drawMenu();
        if (ui === 'pause') { btns = []; drawPause(); }
        if (ui === 'over' && core) {
          btns = []; drawOver();
          for (i = 0; i < pts.length; i++) { var q = pts[i]; if (q.g) { ctx.globalAlpha = Math.max(0, 1 - q.t / q.life); ctx.fillStyle = q.col; ctx.fillRect(q.x - 3, q.y - 3, 6, 6); } }
          ctx.globalAlpha = 1;
        }
      }

      function loop(t) {
        if (destroyed) return;
        raf = requestAnimationFrame(loop);
        var dt = Math.min(0.05, (t - last) / 1000 || 0);
        last = t;
        update(dt);
        draw();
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
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
        pause: function () { if (ui === 'play') ui = 'pause'; },
        resume: function () { if (ui === 'pause') ui = 'play'; },
        resize: resize,
        __qa: !window.__GL_QA ? undefined : {
          state: function () { return { ui: ui, mode: mode, level: level, phase: core && core.S.phase, turn: core && core.S.turn, end: core && core.S.end, score: core && core.S.score.slice(), left: core && core.S.left.slice(), stones: core && core.S.stones.filter(function (s) { return s.alive; }).length, fever: core && core.S.fever.slice(), feverCount: core && core.S.feverCount.slice(), streak: core && core.S.streak.slice(), slowT: slowT, endT: endT, over: ui === 'over', coins: overInfo && overInfo.coins }; },
          start: newGame,
          shoot: function (a, p, c) { var r = core && core.shoot(a, p, c || 0); handleEvents(); return r; },
          tick: function (dt) { update(dt); },
          advance: function () { if (core && core.S.phase === 'endScore') { endT = 3; press('next'); } },
          core: function () { return core; }
        }
      };
    }
  });
})(GameLand, document, window, localStorage, window.requestAnimationFrame.bind(window), window.cancelAnimationFrame.bind(window));
