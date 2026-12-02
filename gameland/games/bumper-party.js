/* 🚙 네온 범퍼카 아레나: 2인 파티 (GameLand.register 규격)
   · 원형 네온 아레나 + 서서히 줄어드는 서든데스 링
   · 1P vs AI 서바이벌(웨이브·하트) / 같은 기기 2인 대전(상단 P2 · 하단 P1 듀얼 스틱)
   · 충돌 넉백 · 스파크 · 카메라 셰이크 · 부스터(스틱 끝까지) · 🧲자석/💥슈퍼범퍼/🛡️실드 아이템 */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') return;

  var W = 480, H = 854;
  var CX = 240, CY = 415;
  var R0 = 182, RMIN = 92;
  var STORE = 'jaeu.gameland.bumper.v1';
  var FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif';
  var SHRINK_SOLO = 78, SHRINK_DUEL = 52;

  var PAD = [
    { a: 0.6, r: 0.55 }, { a: 2.5, r: 0.6 }, { a: 4.4, r: 0.5 }
  ];

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rgba(hex, a) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function withA(c, a) {
    if (!c) return 'rgba(255,255,255,' + a + ')';
    if (c.charAt(0) === '#') return rgba(c, a);
    return c.replace('hsl(', 'hsla(').replace(')', ',' + a + ')');
  }
  function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#080a1e'); g.addColorStop(1, '#0d0620');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.34;
    ctx.save();
    ctx.strokeStyle = 'rgba(62,231,255,.5)';
    ctx.lineWidth = Math.max(1.5, w * 0.008);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = 'rgba(62,231,255,.16)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.66, 0, 6.283); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.33, 0, 6.283); ctx.stroke();
    ctx.restore();
    var cols = ['#3ee7ff', '#ff56d1', '#5affc8'];
    for (var i = 0; i < 3; i++) {
      var a = t * 1.4 + i * 2.1;
      var cr = R * (i === 0 ? 0.1 : 0.62);
      var x = cx + Math.cos(a) * cr, y = cy + Math.sin(a) * cr * 0.9;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a * 1.4);
      ctx.fillStyle = cols[i];
      ctx.shadowColor = cols[i]; ctx.shadowBlur = w * 0.05;
      ctx.fillRect(-w * 0.05, -w * 0.03, w * 0.1, w * 0.06);
      ctx.restore();
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.arc(x - Math.cos(a) * 10, y - Math.sin(a) * 10, 2, 0, 6.283); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function mount(root, api) {
    var wrap = document.createElement('div');
    wrap.style.cssText = 'position:relative;width:100%;height:100%;min-height:320px;display:flex;align-items:center;justify-content:center;background:#04060f;touch-action:none;overflow:hidden;';
    var cv = document.createElement('canvas');
    cv.style.cssText = 'display:block;touch-action:none;';
    wrap.appendChild(cv);
    root.appendChild(wrap);
    var ctx = cv.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);

    function S(name, arg) {
      try {
        if (!api || !api.sfx) return;
        var f = api.sfx[name];
        if (typeof f === 'function') f(arg);
      } catch (e) { }
    }

    var SV = { best: 0, bestWave: 0, kos: 0, duels: 0, duelWins: 0, runs: 0 };
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') for (var k in SV) if (typeof o[k] === 'number' && isFinite(o[k])) SV[k] = o[k];
      }
    } catch (e) { }
    function persist() { try { localStorage.setItem(STORE, JSON.stringify(SV)); } catch (e) { } }

    var G = {
      phase: 'ready', mode: 'solo',
      cars: [], items: [], parts: [], rings: [], floats: [], pads: [],
      ring: R0, ringT: 0, shrink: SHRINK_SOLO,
      wave: 1, score: 0, hits: 0, kos: 0, t: 0,
      over: false, win: false, coins: 0, newBest: false, overT: 0,
      shake: 0, flash: 0, slow: 0,
      itemT: 5, combo: 0, comboT: 0,
      p1hits: 0, p2hits: 0, target: 7, winner: '',
      pn: 2, ph: [0, 0, 0, 0], targetP: 5, winnerP: -1
    };
    var T = 0, raf = 0, last = 0, destroyed = false;
    var btns = [];
    var stars = [];
    for (var si = 0; si < 46; si++) stars.push({ x: Math.random() * W, y: Math.random() * H, r: rnd(0.5, 1.5), ph: rnd(0, 6.28) });

    /* ---------- 입력 상태 ---------- */
    var sticks = {
      p1: { active: false, id: null, bx: 112, by: 742, dx: 0, dy: 0, mag: 0, boost: false },
      p2: { active: false, id: null, bx: 108, by: 192, dx: 0, dy: 0, mag: 0, boost: false },
      p3: { active: false, id: null, bx: 86, by: 742, dx: 0, dy: 0, mag: 0, boost: false },
      p4: { active: false, id: null, bx: 394, by: 742, dx: 0, dy: 0, mag: 0, boost: false }
    };
    var PJ_COL = ['#3ee7ff', '#ff56d1', '#5affc8', '#ffd166'];
    var PJ_TAG = ['1P', '2P', '3P', '4P'];
    /* 2~4인 스틱 자리 (하단 2 · 상단 2) */
    var PJ_BASE = {
      2: [[112, 742], [108, 192]],
      3: [[86, 742], [394, 742], [240, 150]],
      4: [[86, 742], [394, 742], [86, 150], [394, 150]]
    };
    /* 스폰 각도(도) — 각자 스틱 자리 쪽에서 시작 */
    var PJ_SPAWN = {
      2: [90, 270],
      3: [135, 45, 270],
      4: [135, 45, 225, 315]
    };

    function mkCar(o) {
      return {
        id: o.id, team: o.team, ai: !!o.ai, x: o.x, y: o.y, vx: 0, vy: 0, ang: o.ang || 0,
        r: 22, hp: o.hp || 2, maxHp: o.hp || 2, col: o.col, name: o.name,
        boostT: 0, boostCd: 0, hitCd: 0, dead: 0, outT: 0,
        magnet: 0, superT: 0, shield: 0, padCd: 0, spin: 0, inv: 0,
        score: 0, aiT: 0, aiAim: 0, wob: rnd(0, 6.28), flash: 0
      };
    }

    function resetRun(mode) {
      G.mode = mode;
      G.cars.length = 0;
      G.items.length = 0; G.parts.length = 0; G.rings.length = 0; G.floats.length = 0;
      G.ring = R0; G.ringT = 0;
      G.shrink = mode === 'duel' ? SHRINK_DUEL : (mode === 'party' ? 900 : SHRINK_SOLO);
      G.wave = 1; G.score = 0; G.hits = 0; G.kos = 0; G.t = 0;
      G.over = false; G.win = false; G.coins = 0; G.newBest = false; G.overT = 0;
      G.shake = 0; G.flash = 0; G.slow = 0; G.itemT = 4.5;
      G.combo = 0; G.comboT = 0; G.p1hits = 0; G.p2hits = 0; G.winner = '';
      G.ph = [0, 0, 0, 0]; G.winnerP = -1;
      sticks.p1.active = false; sticks.p1.id = null; sticks.p1.dx = 0; sticks.p1.dy = 0; sticks.p1.mag = 0;
      sticks.p2.active = false; sticks.p2.id = null; sticks.p2.dx = 0; sticks.p2.dy = 0; sticks.p2.mag = 0;
      sticks.p3.active = false; sticks.p3.id = null; sticks.p3.dx = 0; sticks.p3.dy = 0; sticks.p3.mag = 0;
      sticks.p4.active = false; sticks.p4.id = null; sticks.p4.dx = 0; sticks.p4.dy = 0; sticks.p4.mag = 0;
      G.pads = PAD.map(function (p) { return { a: p.a, r: p.r, cd: 0, pulse: 0 }; });
      if (mode === 'party') {
        var n = clamp(Math.round(G.pn || 2), 2, 4);
        G.pn = n;
        G.targetP = n === 2 ? 5 : 5;
        var bases = PJ_BASE[n] || PJ_BASE[4];
        var spawns = PJ_SPAWN[n] || PJ_SPAWN[4];
        for (var pi = 0; pi < n; pi++) {
          var sang = spawns[pi] * Math.PI / 180;
          var pc = mkCar({
            id: 'p' + (pi + 1), team: 'p' + (pi + 1),
            x: CX + Math.cos(sang) * 118,
            y: CY + Math.sin(sang) * 118,
            col: PJ_COL[pi], name: PJ_TAG[pi], hp: 99,
            ang: sang
          });
          pc.inv = 1.0;
          G.cars.push(pc);
          sticks['p' + (pi + 1)].bx = bases[pi][0];
          sticks['p' + (pi + 1)].by = bases[pi][1];
        }
        return;
      }
      if (mode === 'duel') {
        var d1 = mkCar({ id: 'p1', team: 'p1', x: CX - 62, y: CY + 70, col: '#3ee7ff', name: '1P', hp: 99, ang: -Math.PI / 2 });
        var d2 = mkCar({ id: 'p2', team: 'p2', x: CX + 62, y: CY - 70, col: '#ff56d1', name: '2P', hp: 99, ang: Math.PI / 2 });
        d1.inv = 1.0; d2.inv = 1.0;
        G.cars.push(d1); G.cars.push(d2);
      } else {
        var pl = mkCar({ id: 'p1', team: 'p1', x: CX, y: CY + 90, col: '#3ee7ff', name: '1P', hp: 5, ang: -Math.PI / 2 });
        pl.inv = 1.5;
        G.cars.push(pl);
        spawnWave();
      }
    }

    function spawnWave() {
      var n = Math.min(6, 1 + G.wave);
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.55;
        G.cars.push(mkCar({
          id: 'ai' + G.wave + '_' + i, team: 'ai', ai: true,
          x: CX + Math.cos(a) * 138, y: CY + Math.sin(a) * 138,
          col: i % 2 ? '#ff5f7e' : '#ffd166', name: 'CPU', hp: 2, ang: Math.PI / 2
        }));
      }
    }

    function start(mode) {
      resetRun(mode === 'party' ? 'party' : (mode === 'duel' ? 'duel' : 'solo'));
      G.phase = 'play';
      try { api.addPlay(); } catch (e) { }
      S('power');
      if (G.mode === 'party') {
        bannerMsg('👥 ' + G.pn + '인 동시 배틀 시작!', '먼저 ' + G.targetP + '힛을 넣으면 승리', PJ_COL[0]);
      } else if (G.mode === 'duel') {
        bannerMsg('2인 대전 시작!', '먼저 ' + G.target + '번 때리면 승리', '#3ee7ff');
      } else {
        bannerMsg('웨이브 1 시작!', 'AI 범퍼카를 밀어내라', '#3ee7ff');
      }
    }

    /* ---------- 이펙트 ---------- */
    function spark(x, y, n, col, spd) {
      for (var i = 0; i < n; i++) {
        if (G.parts.length > 260) G.parts.shift();
        var a = Math.random() * 6.283, s = rnd(40, spd || 260);
        G.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rnd(1, 3.4), col: col || '#9ff6ff', t: 0, life: rnd(0.25, 0.65), kind: 'spark' });
      }
    }
    function smoke(x, y, n, col) {
      for (var i = 0; i < n; i++) {
        if (G.parts.length > 260) G.parts.shift();
        G.parts.push({ x: x + rnd(-6, 6), y: y + rnd(-6, 6), vx: rnd(-30, 30), vy: rnd(-30, 30), r: rnd(3, 8), col: col || 'rgba(160,200,255,.5)', t: 0, life: rnd(0.4, 0.9), kind: 'smoke' });
      }
    }
    function ring(x, y, r0, r1, col, life) {
      if (G.rings.length > 20) G.rings.shift();
      G.rings.push({ x: x, y: y, r0: r0, r1: r1, col: col || '#7df0ff', t: 0, life: life || 0.45 });
    }
    function floatTxt(x, y, s, col, size) {
      if (G.floats.length > 12) G.floats.shift();
      G.floats.push({ x: x, y: y, s: s, col: col || '#fff', size: size || 18, t: 0, life: 0.85 });
    }
    function bannerMsg(m, sub, col) {
      G.msg = m; G.msgSub = sub || ''; G.msgCol = col || '#fff'; G.msgT = 1.5;
    }
    function banner() { }

    /* ---------- 차량 ---------- */
    function carThrust(c, ax, ay, dt) {
      if (c.dead > 0) return;
      var m = Math.hypot(ax, ay);
      if (m > 1) { ax /= m; ay /= m; m = 1; }
      var acc = 760 * (c.boostT > 0 ? 1.5 : 1);
      c.vx += ax * acc * dt;
      c.vy += ay * acc * dt;
      var maxV = 330 * (c.boostT > 0 ? 1.75 : 1);
      var sp = Math.hypot(c.vx, c.vy);
      if (sp > maxV) { c.vx = c.vx / sp * maxV; c.vy = c.vy / sp * maxV; }
      if (m > 0.08) c.ang = Math.atan2(c.vy, c.vx);
    }

    function doBoost(c) {
      if (c.dead > 0 || c.boostCd > 0) return false;
      var a = c.ang;
      var sp = Math.hypot(c.vx, c.vy);
      var dir = sp > 40 ? Math.atan2(c.vy, c.vx) : a;
      c.vx += Math.cos(dir) * 300;
      c.vy += Math.sin(dir) * 300;
      c.boostT = 0.42; c.boostCd = 2.1;
      spark(c.x - Math.cos(dir) * 20, c.y - Math.sin(dir) * 20, 10, c.col, 260);
      ring(c.x, c.y, 8, 44, c.col, 0.35);
      S('dash');
      if (c.team === 'p1' || c.team === 'p2') G.shake = Math.max(G.shake, 3);
      return true;
    }

    function addHit(att, def, power) {
      if (def.dead > 0) return;
      if (def.inv > 0) {
        spark(def.x, def.y, 6, '#9ff6ff', 160);
        return;
      }
      if (def.shield > 0) {
        def.shield = 0;
        floatTxt(def.x, def.y - 30, '🛡️ SHIELD', '#9ff6ff', 16);
        spark(def.x, def.y, 12, '#9ff6ff', 240);
        S('bounce');
        return;
      }
      var dmg = 1;
      def.hp -= dmg;
      def.flash = 0.35;
      def.hitCd = 0.4;
      var kb = 240 + power * 0.5;
      if (att.superT > 0) kb *= 2.1;
      var dx = def.x - att.x, dy = def.y - att.y;
      var d = Math.hypot(dx, dy) || 1;
      def.vx += dx / d * kb;
      def.vy += dy / d * kb;
      att.vx -= dx / d * kb * 0.22;
      att.vy -= dy / d * kb * 0.22;
      G.shake = Math.max(G.shake, 8);
      spark((att.x + def.x) / 2, (att.y + def.y) / 2, 16, '#ffe45e', 300);
      ring((att.x + def.x) / 2, (att.y + def.y) / 2, 6, 56, '#ffe45e', 0.4);
      floatTxt(def.x, def.y - 26, att.superT > 0 ? 'SUPER HIT!' : 'HIT!', att.superT > 0 ? '#ff56d1' : '#ffe45e', att.superT > 0 ? 20 : 16);
      S('smash', 1);
      if (att.team === 'p1' || att.team === 'p2' || att.team === 'p3' || att.team === 'p4') {
        G.hits++;
        if (att.team === 'p1') G.p1hits++;
        else if (att.team === 'p2') G.p2hits++;
        var pidx = Number(att.team.charAt(1)) - 1;
        if (G.mode === 'party' && pidx >= 0 && pidx < 4) {
          G.ph[pidx]++;
          att.score = G.ph[pidx];
          if (G.targetP - G.ph[pidx] <= 2) floatTxt(att.x, att.y - 44, 'MATCH POINT!', PJ_COL[pidx], 14);
        }
      } else { }
      if (G.mode === 'solo') {
        G.combo = att.team === 'p1' ? G.combo + 1 : 0;
        G.comboT = 1.6;
        if (att.team === 'p1' && G.combo > 1) floatTxt(att.x, att.y - 44, G.combo + ' COMBO', '#9fffb0', 13);
      }
      if (G.mode === 'duel') checkDuelEnd();
      if (G.mode === 'party') checkPartyEnd();
      if (def.hp <= 0) koCar(def, att);
    }

    function koCar(def, att) {
      def.dead = 1.3;
      def.hp = 0;
      spark(def.x, def.y, 34, def.col, 420);
      spark(def.x, def.y, 16, '#ffffff', 260);
      ring(def.x, def.y, 10, 120, def.col, 0.6);
      G.shake = Math.max(G.shake, 14);
      G.flash = 0.5;
      S('boom', true);
      if (G.mode === 'solo') {
        if (def.team === 'ai') {
          G.kos++;
          G.score += 150;
          floatTxt(def.x, def.y - 20, 'KO! +150', '#ffe45e', 20);
          var alive = G.cars.filter(function (c) { return c.team === 'ai' && c.dead <= 0; });
          if (!alive.length) {
            G.wave++;
            G.score += 300;
            bannerMsg('WAVE ' + (G.wave - 1) + ' CLEAR!', '웨이브 ' + G.wave + ' 시작 · +300 · 하트 +1', '#5affc8');
            var pp1 = G.cars.filter(function (c) { return c.team === 'p1'; })[0];
            if (pp1 && pp1.hp < 5) { pp1.hp++; floatTxt(pp1.x, pp1.y - 30, '+1 ♥', '#ff7f9f', 16); }
            S('win');
            setTimeout(function () { if (!destroyed && G.phase === 'play') spawnWave(); }, 900);
          }
        } else if (def.team === 'p1') {
          endRun();
        }
      } else {
        if (att.team === 'p1' || att.team === 'p2') {
          if (att.team === 'p1') G.p1hits += 0;
          checkDuelEnd();
        }
      }
    }

    function checkDuelEnd() {
      if (G.mode !== 'duel' || G.phase !== 'play') return;
      if (G.p1hits >= G.target || G.p2hits >= G.target) {
        G.winner = G.p1hits >= G.target ? 'p1' : 'p2';
        endRun();
      }
    }

    /* v4.9 · 2~4인 동시 배틀 — 먼저 targetP 힛을 넣는 사람이 우승 */
    function checkPartyEnd() {
      if (G.mode !== 'party' || G.phase !== 'play') return;
      for (var i = 0; i < G.pn; i++) {
        if (G.ph[i] >= G.targetP) {
          G.winnerP = i;
          endRun();
          return;
        }
      }
    }

    function endRun() {
      if (G.phase === 'over') return;
      G.phase = 'over';
      G.overT = 0;
      G.over = true;
      var score = 0;
      if (G.mode === 'party') {
        var bestP = 0;
        for (var k = 0; k < G.pn; k++) bestP = Math.max(bestP, G.ph[k]);
        G.win = (G.winnerP === 0);
        score = bestP * 120 + Math.floor(G.t * 3) + (G.winnerP === 0 ? 300 : 60);
        G.score = score;
        var coinsP = clamp(Math.round(score / 150) + 2, 1, 40);
        G.coins = coinsP;
        try { G.newBest = !!api.setBest(score); } catch (e) { }
        if (coinsP > 0) { try { api.addCoins(coinsP, '로컬 멀티 · 범퍼카 ' + G.pn + '인'); } catch (e) { } }
        SV.runs++;
        SV.best = Math.max(SV.best, score);
        persist();
        S(G.winnerP === 0 ? 'finale' : 'lose');
        if (typeof api.onMultiFinish === 'function') {
          var arr = [];
          for (var q = 0; q < G.pn; q++) arr.push(G.ph[q] * 100 + (q === G.winnerP ? 50 : 0));
          try { api.onMultiFinish(arr); } catch (e) { }
        }
        return;
      }
      if (G.mode === 'solo') {
        score = G.hits * 20 + G.kos * 150 + (G.wave - 1) * 300 + Math.floor(G.t * 8);
        G.win = false;
      } else {
        G.win = G.winner === 'p1';
        score = Math.max(G.p1hits, G.p2hits) * 80 + (G.win ? 500 : 120) + Math.floor(G.t * 4);
      }
      G.score = score;
      var coins = clamp(Math.round(score / 120) + (G.win ? 4 : 0), 1, 40);
      G.coins = coins;
      try { G.newBest = !!api.setBest(score); } catch (e) { }
      if (coins > 0) { try { api.addCoins(coins, '네온 범퍼카 아레나 점수'); } catch (e) { } }
      SV.runs++;
      SV.best = Math.max(SV.best, score);
      SV.bestWave = Math.max(SV.bestWave, G.wave);
      SV.kos += G.kos;
      if (G.mode === 'duel') { SV.duels++; if (G.win) SV.duelWins++; }
      persist();
      S(G.win ? 'finale' : 'lose');
    }

    /* ---------- 충돌/업데이트 ---------- */
    function collide(a, b) {
      var dx = b.x - a.x, dy = b.y - a.y;
      var d = Math.hypot(dx, dy) || 0.001;
      var min = a.r + b.r;
      if (d >= min) return;
      var nx = dx / d, ny = dy / d;
      var overlap = (min - d) * 0.55;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      var aApp = a.vx * nx + a.vy * ny;
      var bApp = -(b.vx * nx + b.vy * ny);
      var rel = aApp + bApp;
      if (rel < 0) return;
      var avg = (a.vx + b.vx) / 2, avgY = (a.vy + b.vy) / 2;
      a.vx = a.vx * 0.55 + avg * 0.45;
      a.vy = a.vy * 0.55 + avgY * 0.45;
      b.vx = b.vx * 0.55 + avg * 0.45;
      b.vy = b.vy * 0.55 + avgY * 0.45;
      if (rel < 70) return;
      if (a.hitCd > 0 || b.hitCd > 0) return;
      if (a.dead > 0 || b.dead > 0) return;
      // 더 세게 들이받은 쪽이 공격자
      var atk = null, def = null;
      if (aApp > bApp + 25) { atk = a; def = b; }
      else if (bApp > aApp + 25) { atk = b; def = a; }
      else {
        // 정면 충돌: 둘 다 튕김
        a.hitCd = b.hitCd = 0.3;
        G.shake = Math.max(G.shake, 6);
        spark((a.x + b.x) / 2, (a.y + b.y) / 2, 10, '#ffe45e', 240);
        S('stone');
        return;
      }
      addHit(atk, def, rel);
    }

    function targetsFor(c) {
      var out = [];
      for (var i = 0; i < G.cars.length; i++) {
        var o = G.cars[i];
        if (o === c || o.dead > 0) continue;
        if (c.team === 'ai' && o.team === 'ai') continue;
        out.push(o);
      }
      return out;
    }

    function aiUpdate(c, dt) {
      if (c.dead > 0) return;
      var list = targetsFor(c);
      if (!list.length) return;
      var tgt = list[0], best = 1e9;
      for (var i = 0; i < list.length; i++) {
        var dd = Math.hypot(list[i].x - c.x, list[i].y - c.y);
        if (dd < best) { best = dd; tgt = list[i]; }
      }
      var dx = tgt.x - c.x, dy = tgt.y - c.y;
      var d = Math.hypot(dx, dy) || 1;
      var want = Math.atan2(dy, dx) + Math.sin(T * 1.6 + c.wob) * 0.25;
      // 링 밖으로 나가면 안쪽으로
      var dc = Math.hypot(c.x - CX, c.y - CY);
      if (dc > G.ring * 0.86) {
        want = Math.atan2(CY - c.y, CX - c.x) + Math.sin(T * 3 + c.wob) * 0.4;
      }
      var ax = Math.cos(want), ay = Math.sin(want);
      var sp = Math.hypot(c.vx, c.vy);
      // 너무 가까우면 부스트로 들이박기
      if (d < 130 && c.boostCd <= 0 && sp > 90 && Math.random() < 0.06) doBoost(c);
      carThrust(c, ax, ay, dt);
      // 살짝 회피 기동
      if (d < 70) { carThrust(c, -Math.sin(want) * 0.4, Math.cos(want) * 0.4, dt); }
    }

    function update(dt) {
      T += dt;
      if (G.phase === 'play') {
        G.t += dt;
        // 링 축소
        G.ringT += dt;
        G.ring = R0 - (R0 - RMIN) * clamp(G.ringT / G.shrink, 0, 1);
        // 플레이어 입력
        var p1 = G.cars.filter(function (c) { return c.team === 'p1'; })[0];
        var p2 = G.cars.filter(function (c) { return c.team === 'p2'; })[0];
        if (p1 && p1.dead <= 0) {
          if (sticks.p1.mag > 0.12) carThrust(p1, sticks.p1.dx, sticks.p1.dy, dt);
          if (sticks.p1.boost) { doBoost(p1); sticks.p1.boost = false; }
        }
        if (p2 && p2.dead <= 0 && sticks.p2.mag > 0.12) {
          carThrust(p2, sticks.p2.dx, sticks.p2.dy, dt);
          if (sticks.p2.boost) { doBoost(p2); sticks.p2.boost = false; }
        }
        if (G.mode === 'party') {
          for (var pk = 2; pk < G.pn; pk++) {
            var pkCar = G.cars.filter((function (idx) { return function (c) { return c.team === 'p' + (idx + 1); }; })(pk))[0];
            var pkSt = sticks['p' + (pk + 1)];
            if (pkCar && pkCar.dead <= 0 && pkSt && pkSt.mag > 0.12) {
              carThrust(pkCar, pkSt.dx, pkSt.dy, dt);
              if (pkSt.boost) { doBoost(pkCar); pkSt.boost = false; }
            }
          }
        }
        // 차량 업데이트
        for (var i = 0; i < G.cars.length; i++) {
          var c = G.cars[i];
          if (c.dead > 0) { c.dead -= dt; continue; }
          if (c.hp <= 0) { koCar(c, p1 || { team: 'p1', x: CX, y: CY, superT: 0 }); continue; }
          if (c.ai) aiUpdate(c, dt);
          // 마찰
          var f = Math.pow(c.boostT > 0 ? 0.985 : 0.955, dt * 60);
          c.vx *= f; c.vy *= f;
          c.x += c.vx * dt; c.y += c.vy * dt;
          if (c.boostT > 0) c.boostT = Math.max(0, c.boostT - dt);
          if (c.boostCd > 0) c.boostCd = Math.max(0, c.boostCd - dt);
          if (c.hitCd > 0) c.hitCd = Math.max(0, c.hitCd - dt);
          if (c.magnet > 0) c.magnet = Math.max(0, c.magnet - dt);
          if (c.superT > 0) c.superT = Math.max(0, c.superT - dt);
          if (c.padCd > 0) c.padCd = Math.max(0, c.padCd - dt);
          if (c.flash > 0) c.flash = Math.max(0, c.flash - dt);
          if (c.inv > 0) c.inv = Math.max(0, c.inv - dt);
          c.spin += (c.boostT > 0 ? 12 : 4) * dt;
          // 자석: 상대 끌어당김
          if (c.magnet > 0) {
            var others = targetsFor(c);
            for (var j = 0; j < others.length; j++) {
              var o = others[j];
              var mx = c.x - o.x, my = c.y - o.y;
              var md = Math.hypot(mx, my) || 1;
              if (md < 230) { o.vx += mx / md * 190 * dt * 6; o.vy += my / md * 190 * dt * 6; }
            }
          }
          // 링 밖
          var dc = Math.hypot(c.x - CX, c.y - CY);
          if (dc > G.ring + c.r * 0.4) {
            c.outT += dt;
            var pull = 260;
            c.vx += (CX - c.x) / (dc || 1) * pull * dt;
            c.vy += (CY - c.y) / (dc || 1) * pull * dt;
            if (c.outT > 1.4 && c.inv <= 0) {
              c.outT = 0;
              // 링 안쪽으로 복귀 (화면 밖으로 사라지지 않게)
              var na = Math.atan2(c.y - CY, c.x - CX);
              var back = G.ring * 0.86;
              c.x = CX + Math.cos(na) * back;
              c.y = CY + Math.sin(na) * back;
              c.vx = -Math.cos(na) * 130;
              c.vy = -Math.sin(na) * 130;
              ring(c.x, c.y, 6, 44, '#ff7f9f', 0.4);
              if (G.mode === 'solo' && c.team === 'p1') {
                c.hp--; c.flash = 0.4;
                floatTxt(c.x, c.y - 24, '-1 ❤ OUT', '#ff7f9f', 16);
                spark(c.x, c.y, 14, '#ff7f9f', 260);
                G.shake = 10;
                S('danger');
                if (c.hp <= 0) { koCar(c, { x: CX, y: CY, team: 'ai', superT: 0 }); }
              } else if (G.mode === 'party') {
                floatTxt(c.x, c.y - 24, 'RING OUT!', '#ff7f9f', 16);
                S('danger');
                var ppi = Number(c.team.charAt(1)) - 1;
                var pa = -Math.PI / 2 + ppi * (Math.PI * 2 / Math.max(2, G.pn));
                c.x = CX + Math.cos(pa) * 92;
                c.y = CY + Math.sin(pa) * 92;
                c.vx = 0; c.vy = 0; c.inv = 0.8;
              } else if (G.mode === 'duel') {
                var opp = c.team === 'p1' ? 'p2' : 'p1';
                if (opp === 'p1') G.p1hits++; else G.p2hits++;
                floatTxt(c.x, c.y - 24, 'RING OUT!', '#ff7f9f', 18);
                S('danger');
                c.x = CX + (c.team === 'p1' ? -60 : 60);
                c.y = c.team === 'p1' ? CY + 60 : CY - 60;
                c.vx = c.vy = 0;
                checkDuelEnd();
              } else if (c.team === 'ai') {
                c.hp--; c.flash = 0.4;
                if (c.hp <= 0) koCar(c, p1 || { x: CX, y: CY, team: 'p1', superT: 0 });
              }
            }
          } else c.outT = 0;
          // 부스터 패드
          for (var k = 0; k < G.pads.length; k++) {
            var pad = G.pads[k];
            var px = CX + Math.cos(pad.a) * G.ring * pad.r;
            var py = CY + Math.sin(pad.a) * G.ring * pad.r;
            if (Math.hypot(c.x - px, c.y - py) < 26 && c.padCd <= 0) {
              c.padCd = 1.4;
              c.vx += Math.cos(pad.a) * 240;
              c.vy += Math.sin(pad.a) * 240;
              pad.pulse = 0.5;
              spark(px, py, 8, '#5affc8', 200);
              if (c.team === 'p1' || c.team === 'p2') S('dash');
            }
          }
        }
        // 차량끼리 충돌
        for (i = 0; i < G.cars.length; i++) {
          for (var j2 = i + 1; j2 < G.cars.length; j2++) {
            if (G.cars[i].dead > 0 || G.cars[j2].dead > 0) continue;
            collide(G.cars[i], G.cars[j2]);
          }
        }
        // 시체 정리
        for (i = G.cars.length - 1; i >= 0; i--) {
          if (G.cars[i].dead < 0) G.cars.splice(i, 1);
        }
        // 아이템
        G.itemT -= dt;
        if (G.itemT <= 0 && G.items.length < 2) {
          G.itemT = rnd(7, 11);
          spawnItem();
        }
        for (i = G.items.length - 1; i >= 0; i--) {
          var it = G.items[i];
          it.t += dt;
          it.rot += dt * 2;
          var taken = false;
          for (var c2 = 0; c2 < G.cars.length; c2++) {
            var cc = G.cars[c2];
            if (cc.dead > 0) continue;
            if (Math.hypot(cc.x - it.x, cc.y - it.y) < cc.r + 16) {
              applyItem(cc, it);
              taken = true;
              break;
            }
          }
          if (taken || it.t > 12) G.items.splice(i, 1);
        }
        if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
        if (G.msgT > 0) G.msgT = Math.max(0, G.msgT - dt);
        if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 34);
        if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 3.4);
      }
      if (G.phase === 'over') G.overT += dt;
      // 파티클
      for (var p = G.parts.length - 1; p >= 0; p--) {
        var q = G.parts[p];
        q.t += dt;
        if (q.t >= q.life) { G.parts.splice(p, 1); continue; }
        q.x += q.vx * dt; q.y += q.vy * dt;
        q.vx *= Math.pow(0.93, dt * 60); q.vy *= Math.pow(0.93, dt * 60);
      }
      for (p = G.rings.length - 1; p >= 0; p--) { var r = G.rings[p]; r.t += dt; if (r.t >= r.life) G.rings.splice(p, 1); }
      for (p = G.floats.length - 1; p >= 0; p--) {
        var fl = G.floats[p]; fl.t += dt;
        if (fl.t >= fl.life) G.floats.splice(p, 1); else fl.y -= 34 * dt;
      }
      for (p = 0; p < G.pads.length; p++) if (G.pads[p].pulse > 0) G.pads[p].pulse = Math.max(0, G.pads[p].pulse - dt);
    }

    function spawnItem() {
      var kinds = ['magnet', 'super', 'shield'];
      var k = kinds[Math.floor(Math.random() * kinds.length)];
      var a = Math.random() * 6.283, rr2 = rnd(0.25, 0.72) * G.ring;
      G.items.push({
        x: CX + Math.cos(a) * rr2, y: CY + Math.sin(a) * rr2,
        kind: k, t: 0, rot: 0
      });
      ring(CX + Math.cos(a) * rr2, CY + Math.sin(a) * rr2, 4, 30, '#ffe45e', 0.4);
    }

    function applyItem(c, it) {
      if (it.kind === 'magnet') { c.magnet = 4.5; floatTxt(c.x, c.y - 28, '🧲 자석!', '#9ff6ff', 16); }
      else if (it.kind === 'super') { c.superT = 6.5; floatTxt(c.x, c.y - 28, '💥 슈퍼 범퍼!', '#ff56d1', 16); }
      else { c.shield = 1; floatTxt(c.x, c.y - 28, '🛡️ 실드!', '#5affc8', 16); }
      spark(it.x, it.y, 12, '#ffe45e', 220);
      S('coin');
      if (c.team === 'p1' || c.team === 'ai') G.flash = Math.max(G.flash, 0.12);
    }

    /* ---------------- 그리기 ---------------- */
    function rr(x, y, w, h, r) {
      r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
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
    function txt(s, x, y, size, color, align, weight) {
      ctx.font = (weight || 800) + ' ' + size + 'px ' + FONT;
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(s, x, y);
    }

    function drawBG() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#060a1c');
      g.addColorStop(0.5, '#090d20');
      g.addColorStop(1, '#050410');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var b1 = ctx.createRadialGradient(CX, CY, 40, CX, CY, 420);
      b1.addColorStop(0, 'rgba(62,231,255,.10)');
      b1.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = b1; ctx.fillRect(0, 0, W, H);
      var b2 = ctx.createRadialGradient(120, 700, 20, 120, 700, 280);
      b2.addColorStop(0, 'rgba(255,86,209,.12)');
      b2.addColorStop(1, 'rgba(255,86,209,0)');
      ctx.fillStyle = b2; ctx.fillRect(0, 0, W, H);
      ctx.restore();
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        ctx.globalAlpha = 0.16 + 0.4 * (0.5 + 0.5 * Math.sin(T * 1.6 + s.ph));
        ctx.fillStyle = '#dff3ff';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 관중 점
      ctx.save();
      ctx.globalAlpha = 0.14;
      for (i = 0; i < 44; i++) {
        var ax = (i * 61.3) % W, ay = 108 + ((i * 29) % 88);
        ctx.fillStyle = i % 3 === 0 ? '#ff56d1' : (i % 3 === 1 ? '#3ee7ff' : '#5affc8');
        ctx.fillRect(ax, ay, 2, 2);
      }
      ctx.restore();
    }

    function drawArena() {
      // 위험 지대
      ctx.save();
      ctx.beginPath(); ctx.arc(CX, CY, R0 + 34, 0, 6.283);
      var dg = ctx.createRadialGradient(CX, CY, R0 * 0.7, CX, CY, R0 + 44);
      dg.addColorStop(0, 'rgba(255,60,110,0)');
      dg.addColorStop(1, 'rgba(255,60,110,.24)');
      ctx.fillStyle = dg;
      ctx.fill();
      ctx.restore();

      // 바닥
      ctx.beginPath(); ctx.arc(CX, CY, R0, 0, 6.283);
      var fg = ctx.createRadialGradient(CX, CY - 50, 24, CX, CY, R0 + 10);
      fg.addColorStop(0, 'rgba(22,44,86,.96)');
      fg.addColorStop(0.65, 'rgba(12,24,50,.97)');
      fg.addColorStop(1, 'rgba(6,10,24,.99)');
      ctx.fillStyle = fg;
      ctx.fill();

      ctx.save();
      ctx.beginPath(); ctx.arc(CX, CY, R0 - 2, 0, 6.283); ctx.clip();
      ctx.strokeStyle = 'rgba(120,200,255,.10)';
      ctx.lineWidth = 1;
      for (var i = 1; i <= 5; i++) {
        ctx.beginPath(); ctx.arc(CX, CY, R0 * i / 5, 0, 6.283); ctx.stroke();
      }
      for (i = 0; i < 18; i++) {
        var a = i / 18 * 6.283 + T * 0.05;
        ctx.beginPath();
        ctx.moveTo(CX + Math.cos(a) * 26, CY + Math.sin(a) * 26);
        ctx.lineTo(CX + Math.cos(a) * (R0 - 4), CY + Math.sin(a) * (R0 - 4));
        ctx.stroke();
      }
      // 중앙 엠블럼
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = 'rgba(62,231,255,.35)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(CX, CY, 30 + Math.sin(T * 2) * 3, 0, 6.283); ctx.stroke();
      ctx.beginPath(); ctx.arc(CX, CY, 16, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();

      // 줄어드는 경계 링
      var danger = 1 - (G.ring - RMIN) / (R0 - RMIN);
      var rcol = danger > 0.75 ? '#ff5f7e' : (danger > 0.4 ? '#ffd166' : '#3ee7ff');
      ctx.save();
      ctx.beginPath(); ctx.arc(CX, CY, G.ring, 0, 6.283);
      ctx.strokeStyle = rcol;
      ctx.lineWidth = 4;
      ctx.shadowColor = rcol;
      ctx.shadowBlur = 18 + Math.sin(T * 6) * 6;
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.beginPath(); ctx.arc(CX, CY, G.ring + 6, 0, 6.283);
      ctx.strokeStyle = 'rgba(255,255,255,.18)';
      ctx.lineWidth = 1;
      ctx.setLineDash([8, 14]);
      ctx.lineDashOffset = -T * 40;
      ctx.stroke();
      ctx.restore();

      // 부스터 패드
      for (var k = 0; k < G.pads.length; k++) {
        var pad = G.pads[k];
        var px = CX + Math.cos(pad.a) * G.ring * pad.r;
        var py = CY + Math.sin(pad.a) * G.ring * pad.r;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(pad.a);
        var pu = 1 + pad.pulse * 0.5;
        ctx.globalAlpha = 0.55 + pad.pulse;
        ctx.fillStyle = 'rgba(90,255,200,.18)';
        rr(-24 * pu, -16 * pu, 48 * pu, 32 * pu, 8);
        ctx.fill();
        ctx.strokeStyle = '#5affc8';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#5affc8';
        for (var t2 = 0; t2 < 2; t2++) {
          ctx.beginPath();
          ctx.moveTo(2 + t2 * 9, -8);
          ctx.lineTo(12 + t2 * 9, 0);
          ctx.lineTo(2 + t2 * 9, 8);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawItems() {
      for (var i = 0; i < G.items.length; i++) {
        var it = G.items[i];
        var ico = it.kind === 'magnet' ? '🧲' : (it.kind === 'super' ? '💥' : '🛡️');
        var col = it.kind === 'magnet' ? '#9ff6ff' : (it.kind === 'super' ? '#ff56d1' : '#5affc8');
        var bob = Math.sin(T * 3 + i) * 3;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var g = ctx.createRadialGradient(it.x, it.y + bob, 3, it.x, it.y + bob, 34);
        g.addColorStop(0, withA(col, 0.5));
        g.addColorStop(1, withA(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(it.x, it.y + bob, 34, 0, 6.283); ctx.fill();
        ctx.restore();
        ctx.beginPath(); ctx.arc(it.x, it.y + bob, 15, 0, 6.283);
        ctx.fillStyle = 'rgba(8,14,28,.85)';
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        txt(ico, it.x, it.y + bob + 1, 15, '#fff');
      }
    }

    function drawCar(c) {
      if (c.dead > 0) {
        var k = 1 - Math.max(0, c.dead - 0.55) / 0.75;
        ctx.globalAlpha = Math.max(0, Math.min(1, k));
        ctx.beginPath(); ctx.arc(c.x, c.y, 30 * (1 - k * 0.4), 0, 6.283);
        ctx.fillStyle = withA(c.col, 0.25 * k);
        ctx.fill();
        ctx.globalAlpha = 1;
        return;
      }
      ctx.save();
      // 그림자
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse ? ctx.ellipse(c.x + 3, c.y + 6, 24, 16, 0, 0, 6.283) : ctx.arc(c.x + 3, c.y + 6, 20, 0, 6.283);
      ctx.fill();
      ctx.globalAlpha = 1;

      // 오라
      if (c.shield > 0 || c.magnet > 0 || c.superT > 0 || c.inv > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var acol = c.superT > 0 ? '#ff56d1' : (c.magnet > 0 ? '#9ff6ff' : (c.inv > 0 && c.shield <= 0 ? '#ffffff' : '#5affc8'));
        ctx.strokeStyle = withA(acol, 0.55 + Math.sin(T * 8) * 0.2);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(c.x, c.y, 32 + Math.sin(T * 5) * 2, 0, 6.283); ctx.stroke();
        ctx.restore();
      }

      ctx.translate(c.x, c.y);
      ctx.rotate(c.ang);
      // 부스터 화염
      if (c.boostT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var fl = 16 + Math.random() * 16;
        var fg2 = ctx.createLinearGradient(-20, 0, -20 - fl, 0);
        fg2.addColorStop(0, withA('#ffffff', 0.9));
        fg2.addColorStop(0.4, withA(c.col, 0.8));
        fg2.addColorStop(1, withA(c.col, 0));
        ctx.fillStyle = fg2;
        ctx.beginPath();
        ctx.moveTo(-18, -7); ctx.lineTo(-18 - fl, 0); ctx.lineTo(-18, 7);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      // 바퀴
      ctx.fillStyle = '#0c1120';
      var wheels = [[-12, -13], [12, -13], [-12, 13], [12, 13]];
      for (var w = 0; w < 4; w++) {
        ctx.save();
        ctx.translate(wheels[w][0], wheels[w][1]);
        ctx.fillRect(-7, -3.5, 14, 7);
        ctx.restore();
      }
      // 차체
      rr(-19, -12, 38, 24, 8);
      var bg = ctx.createLinearGradient(0, -12, 0, 12);
      bg.addColorStop(0, withA(c.col, 0.95));
      bg.addColorStop(0.55, withA(c.col, 0.55));
      bg.addColorStop(1, withA(c.col, 0.85));
      ctx.fillStyle = bg;
      ctx.shadowColor = c.col;
      ctx.shadowBlur = c.flash > 0 ? 24 : 12;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = c.flash > 0 ? '#ffffff' : withA('#ffffff', 0.75);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // 앞유리
      ctx.fillStyle = 'rgba(6,12,24,.75)';
      rr(2, -7, 11, 14, 4);
      ctx.fill();
      // 헤드라이트
      ctx.fillStyle = '#fff9d0';
      ctx.fillRect(17, -8, 3, 5);
      ctx.fillRect(17, 3, 3, 5);
      // 스포일러
      ctx.fillStyle = withA(c.col, 0.9);
      ctx.fillRect(-21, -10, 3, 20);
      ctx.restore();

      // 이름표
      var lp = c.y - 32;
      ctx.globalAlpha = 0.95;
      txt(c.name, c.x, lp, 9.5, c.col);
      ctx.globalAlpha = 1;
      // 하트
      if (G.mode === 'solo') {
        var n = Math.max(0, c.hp);
        for (var hi = 0; hi < c.maxHp; hi++) {
          var hx = c.x - (c.maxHp - 1) * 5 + hi * 10;
          txt(hi < n ? '♥' : '·', hx, lp + 11, 8, hi < n ? '#ff7f9f' : 'rgba(160,180,210,.4)');
        }
      }
    }

    function drawParts() {
      var i, p, k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < G.parts.length; i++) {
        p = G.parts[i];
        k = 1 - p.t / p.life;
        ctx.globalAlpha = Math.max(0, k) * (p.kind === 'smoke' ? 0.5 : 1);
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === 'smoke' ? p.r * (1.6 - k) : p.r * (0.4 + k), 0, 6.283); ctx.fill();
      }
      for (i = 0; i < G.rings.length; i++) {
        p = G.rings[i];
        k = p.t / p.life;
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.9;
        ctx.strokeStyle = p.col;
        ctx.lineWidth = 3 * (1 - k) + 0.6;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * k, 0, 6.283); ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      for (i = 0; i < G.floats.length; i++) {
        p = G.floats[i];
        k = p.t / p.life;
        ctx.save();
        ctx.globalAlpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
        ctx.font = '900 ' + p.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(3,6,16,.85)';
        ctx.strokeText(p.s, p.x, p.y);
        ctx.fillStyle = p.col;
        ctx.fillText(p.s, p.x, p.y);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawStick(which) {
      var st = sticks[which];
      if (!st) return;
      var pi = Number(which.charAt(1)) - 1;
      if (G.mode === 'party') { if (pi >= G.pn) return; }
      else if (which === 'p2') { if (G.mode !== 'duel') return; }
      else if (which !== 'p1') return;
      var isP2 = which === 'p2';
      var baseX = st.bx, baseY = st.by;
      var col = (G.mode === 'party') ? PJ_COL[pi] : (isP2 ? '#ff56d1' : '#3ee7ff');
      ctx.save();
      ctx.globalAlpha = st.active ? 0.9 : 0.45;
      ctx.beginPath(); ctx.arc(baseX, baseY, 56, 0, 6.283);
      ctx.strokeStyle = withA(col, 0.45);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath(); ctx.arc(baseX, baseY, 30, 0, 6.283);
      ctx.strokeStyle = withA(col, 0.18);
      ctx.lineWidth = 1;
      ctx.stroke();
      // 부스트 존
      ctx.beginPath(); ctx.arc(baseX, baseY, 49, 0, 6.283);
      ctx.strokeStyle = st.mag > 0.85 ? 'rgba(255,228,94,.9)' : 'rgba(255,228,94,.16)';
      ctx.lineWidth = st.mag > 0.85 ? 3 : 1.2;
      ctx.stroke();
      var kx = baseX + st.dx * 40, ky = baseY + st.dy * 40;
      ctx.beginPath(); ctx.arc(kx, ky, 21, 0, 6.283);
      var kg = ctx.createRadialGradient(kx - 5, ky - 5, 2, kx, ky, 22);
      kg.addColorStop(0, withA('#ffffff', 0.9));
      kg.addColorStop(1, withA(col, 0.5));
      ctx.fillStyle = kg;
      ctx.fill();
      ctx.strokeStyle = withA('#ffffff', 0.7);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      txt(G.mode === 'party' ? PJ_TAG[pi] : (isP2 ? '2P' : '1P'), baseX + 74, baseY - 6, 11, col);
      if (st.mag > 0.85) txt('BOOST!', baseX + 74, baseY + 12, 9.5, '#ffe45e');
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawHUD() {
      // 상단 바
      rr(12, 10, 456, 86, 16);
      var g = ctx.createLinearGradient(0, 10, 0, 96);
      g.addColorStop(0, 'rgba(17,27,52,.92)');
      g.addColorStop(1, 'rgba(9,14,30,.9)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      var p1 = G.cars.filter(function (c) { return c.team === 'p1'; })[0];
      if (G.mode === 'party') {
        var cells = (W - 56) / G.pn;
        for (var qi = 0; qi < G.pn; qi++) {
          var qx = 28 + qi * cells;
          txt(PJ_TAG[qi], qx + 2, 28, 10.5, PJ_COL[qi], 'left');
          txt(String(G.ph[qi]), qx + 2, 58, 22, '#f4fbff', 'left', 900);
          for (var hq = 0; hq < G.targetP; hq++) {
            ctx.beginPath();
            ctx.arc(qx + 46 + hq * 9, 50, 3, 0, 6.283);
            ctx.fillStyle = hq < G.ph[qi] ? PJ_COL[qi] : 'rgba(150,170,200,.3)';
            ctx.fill();
          }
        }
      } else if (G.mode === 'solo') {
        txt('♥ 생존', 28, 32, 10.5, '#8fa4cd', 'left');
        var hp = p1 ? Math.max(0, p1.hp) : 0;
        for (var i = 0; i < 5; i++) txt(i < hp ? '♥' : '♡', 28 + i * 17, 56, 16, i < hp ? '#ff7f9f' : 'rgba(150,170,200,.35)');
        txt('WAVE ' + G.wave, 240, 30, 11, '#5affc8');
        txt(String(G.score), 240, 60, 24, '#f4fbff', 'center', 900);
        txt('KO ' + G.kos + ' · HIT ' + G.hits, W - 28, 32, 10.5, '#8fa4cd', 'right');
        txt('×' + (G.combo > 1 ? G.combo : 1) + ' 콤보', W - 28, 58, 13, G.combo > 1 ? '#ffe45e' : '#6f83aa', 'right');
      } else {
        txt('1P', 28, 30, 11, '#3ee7ff', 'left');
        txt(String(G.p1hits), 28, 60, 26, '#f4fbff', 'left', 900);
        txt('2P', W - 28, 30, 11, '#ff56d1', 'right');
        txt(String(G.p2hits), W - 28, 60, 26, '#f4fbff', 'right', 900);
        txt('먼저 ' + G.target + '힛', 240, 30, 10.5, '#8fa4cd');
        txt(G.p1hits + ' : ' + G.p2hits, 240, 60, 18, '#ffe45e', 'center', 900);
      }
      // 일시정지 (우하단 플로팅) — 2~4인 동시 베틀에서는 포털 ⏸ 사용
      if (G.mode !== 'party') {
        rr(W - 68, H - 78, 46, 46, 15);
        ctx.fillStyle = 'rgba(16,26,50,.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,170,255,.28)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        txt('II', W - 45, H - 55, 14, '#dff3ff');
        btns.push({ x: W - 68, y: H - 78, w: 46, h: 46, id: 'pause' });
      }

      // 링 게이지
      var bw = W - 60, bx = 30, by = 100;
      rr(bx, by, bw, 8, 4);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      ctx.fill();
      var pr = (G.ring - RMIN) / (R0 - RMIN);
      var rg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      rg.addColorStop(0, '#ff5f7e'); rg.addColorStop(0.5, '#ffd166'); rg.addColorStop(1, '#3ee7ff');
      rr(bx, by, Math.max(4, bw * pr), 8, 4);
      ctx.fillStyle = rg;
      ctx.fill();
      txt('서든데스 링', W - 30, by + 20, 9, '#6f83aa', 'right');
      if (G.mode === 'party') txt('👥 ' + G.pn + '인 · 먼저 ' + G.targetP + '힛!', 30, by + 20, 9, PJ_COL[2], 'left');
      else txt('링 축소', 30, by + 20, 9, '#6f83aa', 'left');
    }

    function bigBtn(x, y, w, h, title, sub, id, accent) {
      rr(x, y, w, h, 16);
      var g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, withA(accent, 0.30));
      g.addColorStop(1, withA(accent, 0.10));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = withA(accent, 0.55);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      txt(title, x + w / 2, sub ? y + h / 2 - 9 : y + h / 2, 18, '#f4fbff');
      if (sub) txt(sub, x + w / 2, y + h / 2 + 15, 11.5, '#9fb4e8');
      btns.push({ x: x, y: y, w: w, h: h, id: id });
    }

    function drawReady() {
      ctx.fillStyle = 'rgba(4,7,16,.84)';
      ctx.fillRect(0, 0, W, H);
      txt('🚙', W / 2, 112, 40, '#fff');
      ctx.save();
      ctx.shadowColor = 'rgba(62,231,255,.65)';
      ctx.shadowBlur = 20;
      txt('네온 범퍼카 아레나', W / 2, 162, 27, '#f4fbff', 'center', 900);
      ctx.restore();
      txt('NEON BUMPER ARENA  ·  2P PARTY', W / 2, 192, 10, 'rgba(62,231,255,.9)');
      txt('줄어드는 링 안에서 상대를 밀어내라!', W / 2, 226, 11.5, '#a9bde2');

      bigBtn(46, 262, 388, 92, '🛡️ 1P vs AI 서바이벌', '웨이브마다 늘어나는 AI 범퍼카 · 하트 5개', 'start:solo', '#3ee7ff');
      bigBtn(46, 366, 388, 92, '⚔️ 2인 대전 (한 기기)', '상단 P2 · 하단 P1 듀얼 스틱 · 먼저 ' + G.target + '힛', 'start:duel', '#ff56d1');

      rr(46, 476, 388, 74, 14);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      var best = Math.max(SV.best, (api.getBest && api.getBest()) || 0);
      txt('🏆 최고 점수', 66, 496, 10, '#8fa4cd', 'left');
      txt(fmt(best), 66, 524, 18, '#f4fbff', 'left', 900);
      txt('최고 웨이브 ' + SV.bestWave + ' · KO ' + SV.kos, 414, 496, 10, '#8fa4cd', 'right');
      txt('2인 대전 ' + SV.duelWins + '승 / ' + SV.duels + '판', 414, 524, 12, '#a9bde2', 'right');

      txt('스틱을 끝까지 밀면 BOOST! · 충돌로 상대를 밀어내세요', W / 2, 576, 11, '#8496bc');
      txt('🧲 자석 · 💥 슈퍼 범퍼 · 🛡️ 실드를 먹으면 유리', W / 2, 598, 11, '#8496bc');
      txt('링 밖에 1.4초 있으면 하트 -1 (혹은 상대 득점)', W / 2, 620, 10.5, '#6f83aa');
      txt('PC: WASD 1P 이동 · 방향키 2P · Shift 부스트 · P 일시정지', W / 2, 656, 10, '#4f5f80');
      txt('통산 ' + SV.runs + '판 · v3.7', W / 2, 692, 9.5, '#3f4d6c');
    }

    function drawPause() {
      ctx.fillStyle = 'rgba(4,7,16,.8)';
      ctx.fillRect(0, 0, W, H);
      txt('II', W / 2, 214, 30, '#fff');
      txt('일시정지', W / 2, 272, 30, '#f4fbff', 'center', 900);
      txt(G.mode === 'duel' ? (G.p1hits + ' : ' + G.p2hits + ' · 먼저 ' + G.target + '힛') : ('WAVE ' + G.wave + ' · 점수 ' + G.score), W / 2, 310, 12, '#a9bde2');
      bigBtn(60, 356, 360, 62, '계속하기', '', 'resume', '#3ee7ff');
      bigBtn(60, 432, 360, 56, '다시 시작', '', 'restart', '#5affc8');
      bigBtn(60, 502, 360, 56, '허브로', '', 'back', '#ff7f9f');
      txt('부스터는 스틱을 끝까지 밀면 발동 · 쿨다운 2.1초', W / 2, 600, 10.5, '#8496bc');
    }

    function statCell(x, y, label, val) {
      rr(x, y, 182, 56, 12);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.13)';
      ctx.lineWidth = 1;
      ctx.stroke();
      txt(label, x + 14, y + 18, 10, '#8fa4cd', 'left');
      txt(val, x + 14, y + 39, 15, '#f2fbff', 'left');
    }

    function drawOver() {
      ctx.fillStyle = 'rgba(4,7,16,.86)';
      ctx.fillRect(0, 0, W, H);
      var duel = G.mode === 'duel';
      var party = G.mode === 'party';
      var accent = party ? PJ_COL[Math.max(0, G.winnerP)] : (duel ? (G.win ? '#3ee7ff' : '#ff56d1') : '#ff7f9f');
      txt(party ? '👥 ' + G.pn + '인 동시 배틀 종료' : (duel ? (G.win ? '⚔️ 1P WIN' : '⚔️ 2P WIN') : '💥 서바이벌 종료'), W / 2, 104, 12, withA(accent, 0.9));
      txt(party ? (G.winnerP >= 0 ? PJ_TAG[G.winnerP] + ' 우승!' : '배틀 종료') : (duel ? (G.win ? '1P 승리!' : '2P 승리!') : 'GAME OVER'), W / 2, 148, 32, '#f4fbff', 'center', 900);
      if (party) {
        var pstr = [];
        for (var pz = 0; pz < G.pn; pz++) pstr.push(PJ_TAG[pz] + ' ' + G.ph[pz]);
        txt(pstr.join('  ·  '), W / 2, 196, 22, accent, 'center', 900);
      } else if (duel) txt(G.p1hits + ' : ' + G.p2hits, W / 2, 196, 36, accent, 'center', 900);
      else txt('WAVE ' + G.wave + ' · KO ' + G.kos, W / 2, 196, 20, accent, 'center', 900);

      rr(52, 226, 376, 70, 14);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fill();
      ctx.strokeStyle = withA(accent, 0.2);
      ctx.lineWidth = 1;
      ctx.stroke();
      txt('🏆 점수', 74, 248, 10, '#8fa4cd', 'left');
      txt(fmt(G.score), 74, 274, 18, '#f4fbff', 'left', 900);
      txt('🪙 코인', 406, 248, 10, '#8fa4cd', 'right');
      txt('+' + G.coins, 406, 274, 18, '#ffe45e', 'right', 900);
      if (G.newBest) txt('🎉 신기록!', W / 2, 318, 14, '#ffe45e');

      if (duel) {
        statCell(52, 338, '1P 히트', G.p1hits + '회');
        statCell(246, 338, '2P 히트', G.p2hits + '회');
        statCell(52, 402, '경기 시간', Math.floor(G.t) + '초');
        statCell(246, 402, '총 충돌', G.hits + '회');
      } else {
        statCell(52, 338, '도달 웨이브', 'WAVE ' + G.wave);
        statCell(246, 338, 'KO 수', G.kos + '회');
        statCell(52, 402, '총 히트', G.hits + '회');
        statCell(246, 402, '생존 시간', Math.floor(G.t) + '초');
      }

      if (G.overT > 0.4) {
        bigBtn(60, 484, 360, 62, '다시하기', '', 'restart', '#3ee7ff');
        bigBtn(60, 558, 360, 54, '허브로', '', 'back', '#ff7f9f');
      }
      txt('최고 점수 ' + fmt(Math.max(SV.best, G.score)) + ' · 최고 웨이브 ' + Math.max(SV.bestWave, G.wave), W / 2, 640, 10, '#5f6f96');
    }

    function drawMsg() {
      if (!G.msgT || G.msgT <= 0) return;
      var k = 1 - G.msgT / 1.5;
      var sc = k < 0.14 ? 0.7 + (k / 0.14) * 0.4 : 1;
      var al = G.msgT < 0.35 ? G.msgT / 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = al;
      rr(28, 272 - k * 12, W - 56, G.msgSub ? 52 : 34, 14);
      ctx.fillStyle = 'rgba(6,11,24,.72)';
      ctx.fill();
      ctx.strokeStyle = withA(G.msgCol, 0.35);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.globalAlpha = al;
      ctx.translate(W / 2, 292 - k * 12);
      ctx.scale(sc, sc);
      ctx.shadowColor = G.msgCol;
      ctx.shadowBlur = 16;
      ctx.font = '900 23px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(3,6,16,.85)';
      ctx.strokeText(G.msg, 0, 0);
      ctx.fillStyle = G.msgCol;
      ctx.fillText(G.msg, 0, 0);
      if (G.msgSub) {
        ctx.font = '800 11.5px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeText(G.msgSub, 0, 21);
        ctx.fillStyle = 'rgba(235,245,255,.95)';
        ctx.fillText(G.msgSub, 0, 21);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    }

    function draw() {
      btns.length = 0;
      drawBG();
      var sx = 0, sy = 0;
      if (G.shake > 0) { sx = rnd(-1, 1) * G.shake; sy = rnd(-1, 1) * G.shake; }
      ctx.save();
      ctx.translate(sx, sy);
      drawArena();
      drawItems();
      var order = G.cars.slice().sort(function (a, b) { return a.y - b.y; });
      for (var i = 0; i < order.length; i++) drawCar(order[i]);
      drawParts();
      ctx.restore();
      if (G.flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,' + G.flash * 0.4 + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (G.phase !== 'ready' && G.phase !== 'over') {
        drawHUD();
        if (G.mode === 'party') {
          for (var dsi = G.pn - 1; dsi >= 0; dsi--) drawStick('p' + (dsi + 1));
        } else {
          drawStick('p2');
          drawStick('p1');
        }
        drawMsg();
      }
      if (G.phase === 'ready') drawReady();
      else if (G.phase === 'pause') drawPause();
      else if (G.phase === 'over') drawOver();
    }

    /* ---------------- 입력 ---------------- */
    function toGame(e) {
      var r = cv.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / Math.max(1, r.width) * W,
        y: (e.clientY - r.top) / Math.max(1, r.height) * H
      };
    }
    function hitBtn(pt) {
      for (var i = btns.length - 1; i >= 0; i--) {
        var b = btns[i];
        if (pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) return b.id;
      }
      return null;
    }
    function doAction(id) {
      if (!id) return;
      if (id === 'pause') {
        if (G.phase === 'play') { G.phase = 'pause'; S('tick'); }
        else if (G.phase === 'pause') { G.phase = 'play'; S('tick'); }
        return;
      }
      if (id === 'resume') { G.phase = 'play'; S('tick'); return; }
      if (id === 'restart') { start(G.mode); return; }
      if (id === 'back') { try { api.back(); } catch (e) { } return; }
      if (id.indexOf('start:') === 0) { start(id.slice(6)); return; }
    }

    function stickDown(which, pt, id) {
      var st = sticks[which];
      var bx = clamp(pt.x, 74, W - 74);
      var by;
      if (G.mode === 'party') by = clamp(pt.y, 90, H - 30);
      else if (which === 'p1') by = clamp(pt.y, 620, H - 40);
      else by = clamp(pt.y, 150, 250);
      if (!st.active) {
        st.bx = bx; st.by = by;
      }
      st.active = true;
      st.id = id;
      var dx = pt.x - st.bx, dy = pt.y - st.by;
      var m = Math.hypot(dx, dy);
      if (m > 56) { dx = dx / m * 56; dy = dy / m * 56; m = 56; }
      st.dx = dx / 56; st.dy = dy / 56; st.mag = m / 56;
      if (st.mag > 0.9) st.boost = true;
    }
    function stickMove(which, pt) {
      var st = sticks[which];
      if (!st.active) return;
      var dx = pt.x - st.bx, dy = pt.y - st.by;
      var m = Math.hypot(dx, dy);
      if (m > 56) { dx = dx / m * 56; dy = dy / m * 56; m = 56; }
      st.dx = dx / 56; st.dy = dy / 56; st.mag = m / 56;
      if (st.mag > 0.9) st.boost = true;
    }
    function stickUp(which) {
      var st = sticks[which];
      st.active = false; st.id = null;
      st.dx = 0; st.dy = 0; st.mag = 0;
    }

    function pickStick(pt) {
      if (G.mode !== 'party') return (G.mode === 'duel' && pt.y < H * 0.42) ? 'p2' : 'p1';
      var best = 'p1', bd = 1e9;
      for (var i = 0; i < G.pn; i++) {
        var st = sticks['p' + (i + 1)];
        var d = Math.hypot(pt.x - st.bx, pt.y - st.by);
        if (d < bd) { bd = d; best = 'p' + (i + 1); }
      }
      return best;
    }

    function onDown(e) {
      if (e.cancelable) e.preventDefault();
      var pt = toGame(e);
      var id = hitBtn(pt);
      if (id) { doAction(id); return; }
      if (G.phase !== 'play') return;
      if (e.pointerId !== undefined) { try { cv.setPointerCapture(e.pointerId); } catch (er) { } }
      var which = pickStick(pt);
      sticks[which].id = e.pointerId;
      stickDown(which, pt, e.pointerId);
    }
    function onMove(e) {
      if (e.cancelable) e.preventDefault();
      var pt = toGame(e);
      for (var i = 1; i <= 4; i++) {
        var w = 'p' + i;
        if (sticks[w].active && sticks[w].id === e.pointerId) { stickMove(w, pt); return; }
      }
    }
    function onUp(e) {
      for (var i = 1; i <= 4; i++) {
        var w = 'p' + i;
        if (sticks[w].active && sticks[w].id === e.pointerId) stickUp(w);
      }
    }
    function typing(e) {
      var t = e.target;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    }
    var keys = {};
    function onKey(e) {
      if (typing(e)) return;
      var k = e.key;
      if (e.type === 'keydown') {
        if (k === 'p' || k === 'P' || k === 'Escape') {
          if (G.phase === 'play') G.phase = 'pause';
          else if (G.phase === 'pause') G.phase = 'play';
          return;
        }
        if (k === 'r' || k === 'R') { if (G.phase !== 'ready') start(G.mode); return; }
        if (k === ' ') {
          e.preventDefault();
          if (G.phase === 'ready') start('solo');
          else if (G.phase === 'over' && G.overT > 0.4) start(G.mode);
          else if (G.phase === 'pause') G.phase = 'play';
          return;
        }
        if (k === 'Shift') { sticks.p1.boost = true; }
        keys[k] = true;
      } else {
        keys[k] = false;
      }
    }
    function keyThrust() {
      if (G.phase !== 'play') return;
      var p1 = G.cars.filter(function (c) { return c.team === 'p1'; })[0];
      var p2 = G.cars.filter(function (c) { return c.team === 'p2'; })[0];
      var ax = 0, ay = 0;
      if (keys['a'] || keys['A']) ax -= 1;
      if (keys['d'] || keys['D']) ax += 1;
      if (keys['w'] || keys['W']) ay -= 1;
      if (keys['s'] || keys['S']) ay += 1;
      if (p1 && p1.dead <= 0 && (ax || ay)) carThrust(p1, ax, ay, 0.016);
      var bx = 0, by = 0;
      if (keys['ArrowLeft']) bx -= 1;
      if (keys['ArrowRight']) bx += 1;
      if (keys['ArrowUp']) by -= 1;
      if (keys['ArrowDown']) by += 1;
      if (p2 && p2.dead <= 0 && (bx || by)) carThrust(p2, bx, by, 0.016);
      if (G.mode === 'party' && G.pn >= 3) {
        var cx3 = 0, cy3 = 0;
        if (keys['j'] || keys['J']) cx3 -= 1;
        if (keys['l'] || keys['L']) cx3 += 1;
        if (keys['i'] || keys['I']) cy3 -= 1;
        if (keys['k'] || keys['K']) cy3 += 1;
        var p3 = G.cars.filter(function (c) { return c.team === 'p3'; })[0];
        if (p3 && p3.dead <= 0 && (cx3 || cy3)) carThrust(p3, cx3, cy3, 0.016);
        if (G.pn >= 4) {
          var cx4 = 0, cy4 = 0;
          if (keys['f'] || keys['F']) cx4 -= 1;
          if (keys['h'] || keys['H']) cx4 += 1;
          if (keys['t'] || keys['T']) cy4 -= 1;
          if (keys['g'] || keys['G']) cy4 += 1;
          var p4 = G.cars.filter(function (c) { return c.team === 'p4'; })[0];
          if (p4 && p4.dead <= 0 && (cx4 || cy4)) carThrust(p4, cx4, cy4, 0.016);
        }
      }
    }
    function onVis() { if (document.hidden && G.phase === 'play') G.phase = 'pause'; }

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
    function loop(t) {
      if (destroyed) return;
      var dt = Math.min(0.05, (t - last) / 1000 || 0);
      last = t;
      keyThrust();
      update(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);

    resetRun('solo');
    G.msg = ''; G.msgT = 0;
    resize();
    raf = requestAnimationFrame(function (t) { last = t; loop(t); });
    /* v4.9 · 포털에서 2~4인으로 들어오면 바로 동시 배틀 */
    if (api.multiPlayers >= 2) {
      G.pn = clamp(Math.round(api.multiPlayers), 2, 4);
      start('party');
    }

    return {
      destroy: function () {
        destroyed = true;
        cancelAnimationFrame(raf);
        cv.removeEventListener('pointerdown', onDown);
        cv.removeEventListener('pointermove', onMove);
        cv.removeEventListener('pointerup', onUp);
        cv.removeEventListener('pointercancel', onUp);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('keyup', onKey);
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', onVis);
        G.parts.length = 0; G.rings.length = 0; G.floats.length = 0; G.items.length = 0;
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function () { if (G.phase === 'play') G.phase = 'pause'; },
      resume: function () { if (G.phase === 'pause') G.phase = 'play'; },
      resize: resize,
      __qa: {
        state: function () {
          var p1 = G.cars.filter(function (c) { return c.team === 'p1'; })[0];
          return {
            phase: G.phase, mode: G.mode, wave: G.wave, score: G.score,
            hits: G.hits, kos: G.kos, p1hits: G.p1hits, p2hits: G.p2hits, target: G.target,
            ring: +G.ring.toFixed(1), ringT: +G.ringT.toFixed(1),
            t: +G.t.toFixed(1), cars: G.cars.map(function (c) {
              return { id: c.id, team: c.team, ai: c.ai, x: +c.x.toFixed(1), y: +c.y.toFixed(1), hp: c.hp, dead: c.dead > 0, shield: c.shield, magnet: +c.magnet.toFixed(1), superT: +c.superT.toFixed(1), boostT: +c.boostT.toFixed(2) };
            }),
            items: G.items.length, coins: G.coins, newBest: G.newBest, overT: +G.overT.toFixed(2),
            p1hp: p1 ? p1.hp : 0, best: (api.getBest && api.getBest()) || 0,
            pn: G.pn, ph: G.ph.slice(), targetP: G.targetP, winnerP: G.winnerP,
            saved: { best: SV.best, bestWave: SV.bestWave, kos: SV.kos, duels: SV.duels, duelWins: SV.duelWins }
          };
        },
        start: function (mode) { start(mode || 'solo'); return true; },
        tick: function (sec) {
          var steps = Math.max(1, Math.ceil((sec || 0.016) / 0.016));
          for (var i = 0; i < steps; i++) update((sec || 0.016) / steps);
        },
        stick: function (which, dx, dy) {
          var st = sticks[which];
          st.active = true; st.dx = clamp(dx, -1, 1); st.dy = clamp(dy, -1, 1);
          st.mag = Math.min(1, Math.hypot(st.dx, st.dy));
          if (st.mag > 0.9) st.boost = true;
          return true;
        },
        release: function (which) { stickUp(which); return true; },
        boost: function (which) {
          var c = G.cars.filter(function (x) { return x.team === which; })[0];
          return c ? doBoost(c) : false;
        },
        setCar: function (team, x, y) {
          var c = G.cars.filter(function (k) { return k.team === team; })[0];
          if (!c) return false;
          c.x = x; c.y = y; c.vx = 0; c.vy = 0;
          return true;
        },
        setRing: function (r) { G.ring = r; return true; },
        spawnItem: function (k) {
          if (k) {
            var a = rand2();
            G.items.push({ x: CX + Math.cos(a) * G.ring * 0.4, y: CY + Math.sin(a) * G.ring * 0.4, kind: k, t: 0, rot: 0 });
          } else spawnItem();
          return G.items.length;
        },
        give: function (team, k) {
          var c = G.cars.filter(function (x) { return x.team === team; })[0];
          if (!c) return false;
          if (k === 'magnet') c.magnet = 5;
          else if (k === 'super') c.superT = 6;
          else if (k === 'shield') c.shield = 1;
          return true;
        },
        hit: function (atkTeam) {
          var a = G.cars.filter(function (x) { return x.team === atkTeam; })[0];
          var d = G.cars.filter(function (x) { return x.team !== atkTeam && (atkTeam === 'ai' ? x.team === 'p1' : x.team !== 'p1' || atkTeam === 'p1') && x.dead <= 0; })[0];
          if (!a || !d) return false;
          addHit(a, d, 240);
          return true;
        },
        nudge: function (team, vx, vy) {
          var c = G.cars.filter(function (x) { return x.team === team; })[0];
          if (!c) return false;
          c.vx = vx; c.vy = vy;
          return true;
        },
        addWave: function () { G.wave++; spawnWave(); return G.wave; },
        pause: function () { if (G.phase === 'play') G.phase = 'pause'; return G.phase; },
        resume: function () { if (G.phase === 'pause') G.phase = 'play'; return G.phase; },
        forceEnd: function () {
          if (G.mode === 'duel' && !G.winner) G.winner = G.p1hits >= G.p2hits ? 'p1' : 'p2';
          endRun(); return G.phase;
        },
        killAllAi: function () {
          for (var i = 0; i < G.cars.length; i++) if (G.cars[i].team === 'ai') G.cars[i].hp = 0;
          return true;
        },
        buttons: function () { return btns.map(function (b) { return { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h }; }); }
      }
    };
  }
  function rand2() { return Math.random() * 6.283; }

  GL.register({
    id: 'bumper-party',
    title: '네온 범퍼카 아레나',
    icon: '🚙',
    emoji: '🚙',
    genre: '2인 파티',
    badge: '2인 파티',
    isNew: false,
    accent: '#ff56d1',
    desc: '1P vs AI 서바이벌 · 같은 기기 2인 대전(상단 P2/하단 P1 스틱) · 줄어드는 서든데스 링 · 부스터 · 자석/슈퍼범퍼/실드',
    keywords: '범퍼카 파티 2인 대전 서바이벌 아레나 부스터 넉백 자석 슈퍼범퍼 실드 링 네온 bumper party',
    best: function (v) { return fmt(v) + '점'; },
    preview: function (ctx, w, h, t) { preview(ctx, w, h, t); },
    create: function (root, api) { return mount(root, api); }
  });
})();
