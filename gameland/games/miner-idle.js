/* ⛏️ 네온 코어 채굴단: 방치형 타이쿤 (GameLand.register 규격)
   · 중앙 회전 네온 코어(랭크 진화: 시안→에메랄드→마젠타→골드→프리즘) + 궤도 드론·레이저
   · 탭 채굴: 광석 파편 · 플로팅 데미지 · 코어 젤리 찌그러짐 · 화면 흔들림
   · 14연타 → ⚡ OVERCLOCK FEVER (8초 ×3 · 무지개 코어 · 테두리 글로우)
   · 4종 업그레이드: 클릭 파워 / 오토 드론 / 플라즈마 레이저 / 코어 각성(프레스티지 ×1.5)
   · 황금 캡슐 · 90초 타임어택 / 프리 모드 · localStorage 진행 저장 */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') return;

  var W = 480, H = 854;
  var CX = 240, CY = 300;          // 코어 중심
  var STORE = 'jaeu.gameland.mineridle.v1';
  var FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif';

  var HUD = { x: 10, y: 6, w: 460, h: 96 };
  var BAR = { x: 12, y: 106, w: 456, h: 6 };
  var AR_TOP = 116, AR_BOT = 512;
  var FV = { y: 518, h: 40 };
  var ROW1 = 562, ROW2 = 666, CARD_H = 96, CARD_W = 224, COL1 = 14, COL2 = 246;

  var RANKS = [
    { a: '#3ee7ff', b: '#0a5570', g: '#c8f8ff', name: '시안 코어' },
    { a: '#5affc8', b: '#0a6f56', g: '#d2fff0', name: '에메랄드 코어' },
    { a: '#ff56d1', b: '#7a0f5c', g: '#ffd0f2', name: '마젠타 코어' },
    { a: '#ffd166', b: '#7d5510', g: '#fff0c4', name: '골드 코어' },
    { a: '#9b6bff', b: '#3a1a7a', g: '#e6dcff', name: '프리즘 코어' }
  ];

  var UP = {
    click: {
      ico: '⚡', name: '클릭 파워', accent: '#3ee7ff',
      cost: function (lv) { return Math.ceil(12 * Math.pow(1.31, lv)); },
      yield: function (lv) { return 1 + 3 * lv + 0.9 * lv * lv; },
      crit: function (lv) { return Math.min(0.5, 0.02 + 0.021 * lv); }
    },
    drone: {
      ico: '🤖', name: '오토 드론', accent: '#5affc8',
      cost: function (lv) { return Math.ceil(20 * Math.pow(1.33, lv)); },
      dps: function (lv) { return lv * (0.55 + 0.45 * lv); }
    },
    laser: {
      ico: '🔫', name: '플라즈마 레이저', accent: '#ff56d1',
      cost: function (lv) { return Math.ceil(45 * Math.pow(1.37, lv)); },
      period: function (lv) { return Math.max(2.0, 6.4 - 0.3 * lv); },
      power: function (lv) { return 6 + 9 * lv + 2.6 * lv * lv; }
    },
    core: {
      ico: '💎', name: '코어 각성', accent: '#ffd166',
      cost: function (rank) { return Math.ceil(700 * Math.pow(6, rank)); }
    }
  };

  /* ---------------- 포맷/유틸 ---------------- */
  var U = GL.U || {};
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function fmt(n) {
    n = Math.floor(n);
    if (n < 10000) return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'], i = 0, v = n;
    while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + u[i];
  }
  function fmtFull(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function clock(s) {
    s = Math.max(0, s);
    var m = Math.floor(s / 60), ss = Math.floor(s % 60);
    return m + ':' + (ss < 10 ? '0' : '') + ss;
  }
  function rgba(hex, a) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function withA(c, a) {
    if (!c) return 'rgba(255,255,255,' + a + ')';
    if (c.charAt(0) === '#') return rgba(c, a);
    return c.replace('hsl(', 'hsla(').replace(')', ',' + a + ')');
  }

  function createPreview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#050b1c'); g.addColorStop(1, '#0b0620');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var cx = w / 2, cy = h * 0.5, R = Math.min(w, h) * 0.26;
    var main = '#3ee7ff';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var ag = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2);
    ag.addColorStop(0, rgba(main, 0.4)); ag.addColorStop(1, rgba(main, 0));
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(cx, cy, R * 2, 0, 6.283); ctx.fill();
    ctx.restore();
    // 궤도
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.4);
    ctx.strokeStyle = rgba(main, 0.3); ctx.lineWidth = Math.max(1, w * 0.005);
    ctx.beginPath(); ctx.arc(0, 0, R * 1.45, 0, 6.283); ctx.stroke();
    ctx.restore();
    // 코어
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.6);
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * 6.283 - Math.PI / 2;
      var px = Math.cos(a) * R, py = Math.sin(a) * R;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    var bg = ctx.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.08, 0, 0, R);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.45, rgba(main, 0.95)); bg.addColorStop(1, rgba('#0a5570', 1));
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = '#c8f8ff'; ctx.lineWidth = Math.max(1.4, w * 0.008); ctx.stroke();
    ctx.restore();
    // 드론 3기 + 빔
    for (var k = 0; k < 3; k++) {
      var ang = t * 0.9 + k * 2.094;
      var dx = cx + Math.cos(ang) * R * 1.45, dy = cy + Math.sin(ang) * R * 0.58;
      ctx.strokeStyle = rgba('#7df0ff', 0.55); ctx.lineWidth = Math.max(1, w * 0.004);
      ctx.beginPath(); ctx.moveTo(dx, dy); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.fillStyle = '#9ff6ff';
      ctx.beginPath(); ctx.arc(dx, dy, Math.max(1.6, w * 0.012), 0, 6.283); ctx.fill();
    }
    // 파편
    for (var s = 0; s < 5; s++) {
      var st = (t * 1.4 + s * 0.2) % 1;
      var sa = s * 1.7;
      ctx.globalAlpha = 1 - st;
      ctx.fillStyle = main;
      ctx.fillRect(cx + Math.cos(sa) * R * (0.6 + st * 1.1), cy + Math.sin(sa) * R * (0.6 + st * 1.1), 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- 마운트 ---------------- */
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

    /* ---------- 진행 저장 ---------- */
    var SV = { best: 0, bestRank: 0, runs: 0, totalMined: 0, taps: 0, capsules: 0, awakened: 0 };
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          for (var kk in SV) if (typeof o[kk] === 'number' && isFinite(o[kk])) SV[kk] = o[kk];
        }
      }
    } catch (e) { }
    function persist() { try { localStorage.setItem(STORE, JSON.stringify(SV)); } catch (e) { } }

    /* ---------- 상태 ---------- */
    var G = {
      phase: 'ready', mode: 'rush',
      energy: 0, mined: 0,
      rank: 0, clickLv: 0, droneLv: 0, laserLv: 0,
      combo: 0, comboT: 0, maxCombo: 0,
      fever: 0, feverCharge: 0, fevers: 0,
      taps: 0, crits: 0, capsules: 0,
      timeLeft: 90, total: 90, elapsed: 0,
      laserT: 0, laserFx: 0,
      capsule: null, nextCapsule: 10, capCount: 0,
      shake: 0, flash: 0,
      coins: 0, newBest: false, reason: '', overT: 0,
      orbit: 0, buyFx: { click: 0, drone: 0, laser: 0, core: 0 }
    };
    var core = { sx: 1, sy: 1, vx: 0, vy: 0, rot: 0 };
    var drones = [];
    var shards = [], rings = [], floats = [], beams = [], banners = [], motes = [];
    var T = 0, raf = 0, last = 0, destroyed = false;
    var btns = [], activeBtn = null;

    /* 별/광맥 배경 (마운트 시 1회) */
    var stars = [];
    for (var i = 0; i < 64; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, r: rnd(0.5, 1.7), sp: rnd(0.2, 1), ph: rnd(0, 6.28) });
    var crystals = [
      { x: 30, y: 470, s: 26, a: -0.3 }, { x: 62, y: 496, s: 16, a: 0.2 },
      { x: 448, y: 462, s: 24, a: 0.35 }, { x: 414, y: 494, s: 15, a: -0.2 },
      { x: 22, y: 200, s: 14, a: 0.5 }, { x: 458, y: 226, s: 13, a: -0.4 }
    ];
    for (var m = 0; m < 26; m++) motes.push({ x: Math.random() * W, y: rnd(120, 520), r: rnd(0.8, 2.2), v: rnd(4, 20), ph: rnd(0, 6.28) });

    /* ---------- 경제 ---------- */
    function rankMult() { return Math.pow(1.5, G.rank); }
    function droneDps() { return UP.drone.dps(G.droneLv) * rankMult() * (G.fever > 0 ? 3 : 1); }
    function tapBase() { return UP.click.yield(G.clickLv) * rankMult() * (G.fever > 0 ? 3 : 1); }
    function comboBonus() { return 1 + Math.min(0.6, G.combo * 0.012); }
    function tapValue() { return tapBase() * comboBonus(); }
    function laserPower() { return UP.laser.power(G.laserLv) * rankMult() * (G.fever > 0 ? 3 : 1); }
    function gain(n) { if (!(n > 0)) return 0; G.energy += n; G.mined += n; return n; }

    function lvOf(id) {
      if (id === 'click') return G.clickLv;
      if (id === 'drone') return G.droneLv;
      if (id === 'laser') return G.laserLv;
      return G.rank;
    }
    function costOf(id) { return UP[id].cost(lvOf(id)); }

    function coreMain() {
      if (G.fever > 0) return 'hsl(' + ((T * 240) % 360).toFixed(1) + ',100%,68%)';
      if (G.rank >= 4) return 'hsl(' + ((T * 90 + 200) % 360).toFixed(1) + ',100%,66%)';
      return RANKS[Math.min(G.rank, RANKS.length - 1)].a;
    }
    function coreGlow() { return G.rank >= 4 ? 'hsl(' + ((T * 90 + 200) % 360).toFixed(1) + ',100%,86%)' : RANKS[Math.min(G.rank, RANKS.length - 1)].g; }
    function coreDeep() { return G.rank >= 4 ? 'hsl(' + ((T * 90 + 200) % 360).toFixed(1) + ',92%,30%)' : RANKS[Math.min(G.rank, RANKS.length - 1)].b; }
    function coreRadius() { return 104 + Math.min(30, G.rank * 6); }
    function coreSides() { return Math.min(12, 6 + Math.min(6, G.rank * 2)); }

    /* ---------- 파티클 ---------- */
    function addShard(x, y, col) {
      if (shards.length > 240) shards.shift();
      var a = Math.random() * 6.283, sp = rnd(90, 330);
      shards.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
        r: rnd(1.4, 4.2), rot: rnd(0, 6), vr: rnd(-10, 10),
        col: col || '#9ff4ff', t: 0, life: rnd(0.34, 0.8)
      });
    }
    function addRing(x, y, r0, r1, life, col, lw) {
      if (rings.length > 22) rings.shift();
      rings.push({ x: x, y: y, r0: r0, r1: r1, t: 0, life: life || 0.45, col: col || '#7df0ff', lw: lw || 2 });
    }
    function addFloat(x, y, s, col, size) {
      if (floats.length > 16) floats.shift();
      floats.push({ x: x, y: y, s: s, col: col || '#ffffff', size: size || 18, t: 0, life: 0.9 });
    }
    function addBeam(x1, y1, x2, y2, col, w, life) {
      if (beams.length > 26) beams.shift();
      beams.push({ x1: x1, y1: y1, x2: x2, y2: y2, col: col || '#7df0ff', w: w || 2, t: 0, life: life || 0.18 });
    }
    function banner(text, sub, col) {
      banners.length = 0;
      banners.push({ text: text, sub: sub || '', col: col || '#ffffff', t: 0, life: 1.5 });
    }

    /* ---------- 판 시작/종료 ---------- */
    function resetRun(mode) {
      G.mode = mode;
      G.phase = 'ready';
      G.energy = 0; G.mined = 0;
      G.rank = 0; G.clickLv = 0; G.droneLv = 0; G.laserLv = 0;
      G.combo = 0; G.comboT = 0; G.maxCombo = 0;
      G.fever = 0; G.feverCharge = 0; G.fevers = 0;
      G.taps = 0; G.crits = 0; G.capsules = 0;
      G.total = 90; G.timeLeft = mode === 'rush' ? 90 : 0; G.elapsed = 0;
      G.laserT = 1.6; G.laserFx = 0;
      G.capsule = null; G.nextCapsule = mode === 'rush' ? 9 : 11; G.capCount = 0;
      G.shake = 0; G.flash = 0; G.coins = 0; G.newBest = false; G.reason = ''; G.overT = 0;
      G.orbit = 0;
      G.buyFx = { click: 0, drone: 0, laser: 0, core: 0 };
      core.sx = 1; core.sy = 1; core.vx = 0; core.vy = 0; core.rot = 0;
      drones = []; shards.length = 0; rings.length = 0; floats.length = 0;
      beams.length = 0; banners.length = 0;
    }

    function startRun(mode) {
      resetRun(mode === 'free' ? 'free' : 'rush');
      G.phase = 'play';
      try { api.addPlay(); } catch (e) { }
      S('power');
      banner(G.mode === 'rush' ? '90초 타임어택 시작!' : '프리 모드 시작!',
        G.mode === 'rush' ? '코어를 두드려 최대 채굴량에 도전' : '끝낼 때까지 무제한 성장', '#3ee7ff');
    }

    function endRun(reason) {
      if (G.phase === 'over') return;
      G.phase = 'over';
      G.overT = 0;
      G.reason = reason || 'manual';
      G.fever = 0;
      var score = Math.floor(G.mined);
      var coins = clamp(Math.round(score / 12000) + G.rank * 4 + G.capsules * 2, 1, 40);
      G.coins = coins;
      try { G.newBest = !!api.setBest(score); } catch (e) { G.newBest = false; }
      if (coins > 0) { try { api.addCoins(coins, '네온 코어 채굴단 채굴량'); } catch (e) { } }
      SV.best = Math.max(SV.best, score);
      SV.bestRank = Math.max(SV.bestRank, G.rank);
      SV.runs++; SV.taps += G.taps; SV.capsules += G.capsules; SV.totalMined += score;
      persist();
      S(G.newBest ? 'win' : 'finale');
      addRing(CX, CY, 30, 260, 0.8, coreGlow(), 4);
      for (var i = 0; i < 30; i++) addShard(CX + rnd(-60, 60), CY + rnd(-60, 60), G.rank >= 4 ? coreMain() : RANKS[Math.min(G.rank, 4)].a);
    }

    /* ---------- 액션 ---------- */
    function tapCore(x, y) {
      if (G.phase !== 'play') return 0;
      x = (typeof x === 'number') ? x : CX;
      y = (typeof y === 'number') ? y : CY;
      var crit = Math.random() < UP.click.crit(G.clickLv);
      var got = tapValue() * (crit ? 3 : 1);
      gain(got);
      G.taps++; if (crit) G.crits++;
      G.combo++; G.comboT = 1.75;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      if (G.fever <= 0) {
        G.feverCharge = Math.min(1, G.feverCharge + 1 / 14);
        if (G.feverCharge >= 1) startFever();
      }
      var main = coreMain();
      addShard(x, y, crit ? '#ffd166' : main);
      addShard(x, y, crit ? '#fff3b0' : '#ffffff');
      addFloat(x + rnd(-8, 8), y - 22, (crit ? 'CRIT +' : '+') + fmt(got), crit ? '#ffd166' : '#f2fbff', crit ? 29 : 21);
      addRing(x, y, 6, crit ? 74 : 46, crit ? 0.5 : 0.38, crit ? '#ffd166' : main, crit ? 3 : 2);
      addBeam(x, y, CX, CY, crit ? '#ffd166' : main, crit ? 2.6 : 1.6, 0.16);
      core.sx = crit ? 1.2 : 1.13; core.sy = crit ? 0.8 : 0.88;
      G.shake = Math.min(9, G.shake + (crit ? 4.2 : 1.8));
      if (crit) S('smash', 3); else S('stone');
      if (G.combo === 5 || G.combo === 15 || G.combo === 30 || G.combo === 60) {
        addFloat(CX, CY - 150, G.combo + ' COMBO!', '#9fffb0', 22);
        S('combo', G.combo);
      }
      return got;
    }

    function startFever() {
      G.fever = 8; G.feverCharge = 0; G.fevers++;
      G.flash = 0.75; G.shake = 10;
      banner('⚡ OVERCLOCK FEVER', '채굴량 ×3 · 8초간 무지개 코어', '#ffe45e');
      addRing(CX, CY, 20, 240, 0.7, '#ffe45e', 4);
      addRing(CX, CY, 20, 170, 0.5, '#ff56d1', 3);
      for (var i = 0; i < 26; i++) addShard(CX + rnd(-50, 50), CY + rnd(-50, 50), 'hsl(' + (T * 240 + i * 24) % 360 + ',100%,70%)');
      S('fever');
    }

    function fireLaser() {
      G.laserT = UP.laser.period(G.laserLv);
      var p = laserPower();
      gain(p);
      G.laserFx = 0.55;
      G.shake = Math.min(13, G.shake + 5.5);
      addRing(CX, CY, 24, 165, 0.55, '#ff9ff0', 3.4);
      addRing(CX, CY, 24, 108, 0.36, '#ffffff', 2);
      addFloat(CX + rnd(-24, 24), CY - 138, '+' + fmt(p), '#ff9ff0', 25);
      for (var i = 0; i < 16; i++) addShard(CX + rnd(-44, 44), CY + rnd(-44, 44), '#ff9ff0');
      S('laser'); S('boom', false);
    }

    function buy(id) {
      if (G.phase !== 'play') return false;
      if (id === 'core') return awaken();
      var cost = costOf(id);
      if (G.energy < cost) {
        S('invalid');
        var c = cardCenter(id);
        addFloat(c.x, c.y + 20, '에너지 부족', '#ff8fa8', 13);
        return false;
      }
      G.energy -= cost;
      if (id === 'click') G.clickLv++;
      else if (id === 'drone') { G.droneLv++; }
      else { G.laserLv++; if (G.laserLv === 1) G.laserT = 1.4; }
      var cc = cardCenter(id);
      G.buyFx[id] = 0.5;
      addRing(cc.x, cc.y, 8, 62, 0.45, UP[id].accent, 2.4);
      for (var i = 0; i < 8; i++) addShard(cc.x + rnd(-20, 20), cc.y + rnd(-14, 14), UP[id].accent);
      addFloat(cc.x, cc.y - 8, id === 'core' ? 'RANK UP!' : 'LV UP!', UP[id].accent, 18);
      S('coin');
      if (id === 'drone') S('power');
      return true;
    }

    function awaken() {
      if (G.phase !== 'play') return false;
      var cost = UP.core.cost(G.rank);
      if (G.energy < cost) {
        S('invalid');
        var c = cardCenter('core');
        addFloat(c.x, c.y + 20, '에너지 부족', '#ff8fa8', 13);
        return false;
      }
      G.energy -= cost;
      G.rank++;
      G.droneLv++;
      G.feverCharge = Math.min(1, G.feverCharge + 0.5);
      G.flash = 0.95; G.shake = 15;
      core.sx = 1.32; core.sy = 0.7;
      var main = coreMain();
      for (var i = 0; i < 34; i++) addShard(CX + rnd(-70, 70), CY + rnd(-70, 70), i % 3 === 0 ? '#ffffff' : main);
      addRing(CX, CY, 30, 280, 0.85, main, 5);
      addRing(CX, CY, 20, 190, 0.6, '#ffffff', 2.4);
      banner('CORE AWAKENED', 'RANK ' + G.rank + ' · 영구 ×' + rankMult().toFixed(2) + ' · 보너스 드론 +1', main);
      G.buyFx.core = 0.6;
      SV.bestRank = Math.max(SV.bestRank, G.rank);
      SV.awakened++;
      persist();
      S('finale'); S('power');
      return true;
    }

    function spawnCapsule() {
      var left = Math.random() < 0.5;
      G.capsule = {
        x: left ? -26 : W + 26, y: rnd(190, 430),
        vx: (left ? 1 : -1) * rnd(118, 152), vy: rnd(-16, 16),
        t: 0, life: 8.5, ph: rnd(0, 6.28)
      };
      G.capCount++;
      G.nextCapsule = rnd(17, 25);
      banner('🌟 황금 캡슐 등장!', '탭하면 보너스 에너지 + 코인', '#ffe45e');
      S('power');
    }

    function collectCapsule() {
      var c = G.capsule;
      if (!c || G.phase !== 'play') return 0;
      var base = Math.max(UP.click.yield(G.clickLv) * 22, droneDps() * 14, 30) * rankMult();
      if (G.fever > 0) base *= 3;
      gain(base);
      G.capsules++;
      addFloat(c.x, c.y - 20, '🌟 +' + fmt(base), '#ffe45e', 27);
      addFloat(c.x, c.y + 12, '🪙 코인 +2', '#ffd166', 14);
      addRing(c.x, c.y, 10, 100, 0.55, '#ffe45e', 3.4);
      for (var i = 0; i < 20; i++) addShard(c.x, c.y, i % 2 ? '#ffe45e' : '#fff3b0');
      G.capsule = null;
      G.shake = Math.min(11, G.shake + 6);
      banner('GOLDEN CAPSULE!', '에너지 +' + fmt(base) + ' · 코인 +2', '#ffe45e');
      S('coin'); S('win');
      return base;
    }

    function cardCenter(id) {
      if (id === 'click') return { x: COL1 + CARD_W / 2, y: ROW1 + CARD_H / 2 };
      if (id === 'drone') return { x: COL2 + CARD_W / 2, y: ROW1 + CARD_H / 2 };
      if (id === 'laser') return { x: COL1 + CARD_W / 2, y: ROW2 + CARD_H / 2 };
      return { x: COL2 + CARD_W / 2, y: ROW2 + CARD_H / 2 };
    }

    /* ---------------- 업데이트 ---------------- */
    function syncDrones() {
      var want = Math.min(16, G.droneLv);
      while (drones.length < want) drones.push({ a: Math.random() * 6.283, fire: rnd(0.3, 1.1), trail: [] });
      if (drones.length > want) drones.length = want;
    }
    function orbX(rank) { return 152 + Math.min(18, rank * 4); }
    function orbY(rank) { return 116 + Math.min(12, rank * 3); }
    function droneX(a) { return CX + Math.cos(a) * orbX(G.rank); }
    function droneY(a) { return CY + Math.sin(a) * orbY(G.rank); }

    function updateDrones(dt) {
      syncDrones();
      var speed = 0.55 + 0.05 * G.laserLv + (G.fever > 0 ? 0.45 : 0);
      G.orbit += dt * speed;
      for (var i = 0; i < drones.length; i++) {
        var d = drones[i];
        d.a = G.orbit + (i / drones.length) * 6.283;
        d.trail.push({ x: droneX(d.a), y: droneY(d.a) });
        if (d.trail.length > 5) d.trail.shift();
        d.fire -= dt;
        if (d.fire <= 0) {
          d.fire = (1.15 + Math.random() * 0.5) / (1 + G.laserLv * 0.02);
          addBeam(droneX(d.a), droneY(d.a), CX, CY, '#7df0ff', 1.8, 0.2);
          if (Math.random() < 0.22) {
            var per = UP.drone.dps(G.droneLv) * rankMult() * (G.fever > 0 ? 3 : 1) / Math.max(1, G.droneLv);
            addFloat(droneX(d.a), droneY(d.a) - 14, '+' + fmt(per * 1.4), '#9ff6ff', 12);
          }
        }
      }
    }

    function updateCapsule(dt) {
      var c = G.capsule;
      if (!c) return;
      c.t += dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt + Math.sin(c.t * 2.6 + c.ph) * 22 * dt;
      if (c.t > c.life || c.x < -70 || c.x > W + 70) G.capsule = null;
    }

    function updateFx(dt) {
      var i, p;
      for (i = shards.length - 1; i >= 0; i--) {
        p = shards[i];
        p.t += dt;
        if (p.t >= p.life) { shards.splice(i, 1); continue; }
        p.vy += 420 * dt;
        p.vx *= Math.pow(0.94, dt * 60);
        p.vy *= Math.pow(0.97, dt * 60);
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.vr * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        p = rings[i]; p.t += dt;
        if (p.t >= p.life) rings.splice(i, 1);
      }
      for (i = floats.length - 1; i >= 0; i--) {
        p = floats[i]; p.t += dt;
        if (p.t >= p.life) floats.splice(i, 1);
        else p.y -= 44 * dt;
      }
      for (i = beams.length - 1; i >= 0; i--) {
        p = beams[i]; p.t += dt;
        if (p.t >= p.life) beams.splice(i, 1);
      }
      for (i = banners.length - 1; i >= 0; i--) {
        p = banners[i]; p.t += dt;
        if (p.t >= p.life) banners.splice(i, 1);
      }
    }

    function update(dt) {
      T += dt;
      if (G.phase === 'play') {
        G.elapsed += dt;
        if (G.mode === 'rush') {
          G.timeLeft -= dt;
          if (G.timeLeft <= 0) { G.timeLeft = 0; endRun('time'); }
        }
        var d = droneDps();
        if (d > 0) gain(d * dt);
        updateDrones(dt);
        if (G.laserLv > 0) {
          G.laserT -= dt;
          if (G.laserT <= 0) fireLaser();
        }
        if (G.fever > 0) {
          G.fever = Math.max(0, G.fever - dt);
          if (G.fever === 0) {
            banner('FEVER 종료', '콤보를 다시 채워 오버클럭을 준비!', '#9fb4e8');
            addRing(CX, CY, 40, 150, 0.5, '#9fb4e8', 2);
          }
        }
        if (G.comboT > 0) {
          G.comboT -= dt;
          if (G.comboT <= 0 && G.combo > 0) G.combo = 0;
        }
        updateCapsule(dt);
        if (!G.capsule) {
          G.nextCapsule -= dt;
          if (G.nextCapsule <= 0) spawnCapsule();
        }
        if (G.laserFx > 0) G.laserFx = Math.max(0, G.laserFx - dt);
        if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 30);
        if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 3.2);
      }
      if (G.phase === 'over') G.overT += dt;
      // 코어 젤리 스프링
      core.vx += (-(core.sx - 1) * 280 - core.vx * 17) * dt;
      core.vy += (-(core.sy - 1) * 280 - core.vy * 17) * dt;
      core.sx += core.vx * dt; core.sy += core.vy * dt;
      core.rot += dt * (0.42 + Math.min(0.7, G.rank * 0.08) + (G.fever > 0 ? 1.15 : 0));
      for (var id in G.buyFx) if (G.buyFx[id] > 0) G.buyFx[id] = Math.max(0, G.buyFx[id] - dt);
      for (var k = 0; k < motes.length; k++) {
        motes[k].y -= motes[k].v * dt;
        motes[k].x += Math.sin(T * 0.7 + motes[k].ph) * 6 * dt;
        if (motes[k].y < 110) { motes[k].y = 525; motes[k].x = Math.random() * W; }
      }
      updateFx(dt);
    }

    /* ---------------- 그리기 헬퍼 ---------------- */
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
    function poly(n, R, rot) {
      ctx.beginPath();
      for (var i = 0; i < n; i++) {
        var a = rot + (i / n) * 6.283 - Math.PI / 2;
        var x = Math.cos(a) * R, y = Math.sin(a) * R;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }
    var cracks = [];
    (function () {
      for (var ci = 0; ci < 7; ci++) {
        var a0 = Math.random() * 6.283, seg = [], px = 0, py = 0;
        for (var s = 0; s < 3; s++) {
          px += Math.cos(a0 + rnd(-0.55, 0.55)) * rnd(0.14, 0.28);
          py += Math.sin(a0 + rnd(-0.55, 0.55)) * rnd(0.14, 0.28);
          seg.push([px, py]);
        }
        cracks.push(seg);
      }
    })();

    function drawBG() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#050a18');
      g.addColorStop(0.45, '#0a1024');
      g.addColorStop(1, '#04060f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var main = coreMain();
      var b1 = ctx.createRadialGradient(110 + Math.sin(T * 0.16) * 26, 250, 8, 130, 280, 250);
      b1.addColorStop(0, withA(main, G.fever > 0 ? 0.16 : 0.1));
      b1.addColorStop(1, withA(main, 0));
      ctx.fillStyle = b1; ctx.fillRect(0, 0, W, H);
      var b2 = ctx.createRadialGradient(380, 420 + Math.cos(T * 0.13) * 22, 8, 380, 420, 230);
      b2.addColorStop(0, 'rgba(255,86,209,.085)');
      b2.addColorStop(1, 'rgba(255,86,209,0)');
      ctx.fillStyle = b2; ctx.fillRect(0, 0, W, H);
      ctx.restore();

      ctx.fillStyle = '#dff3ff';
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        ctx.globalAlpha = 0.18 + 0.5 * (0.5 + 0.5 * Math.sin(T * st.sp * 2 + st.ph));
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 바닥 그리드
      ctx.save();
      ctx.strokeStyle = withA('#6f8fff', 0.07);
      ctx.lineWidth = 1;
      for (i = 0; i < 9; i++) {
        var yy = 330 + i * i * 5.2;
        if (yy > 540) break;
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
      }
      for (i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(CX + i * 22, 340);
        ctx.lineTo(CX + i * 76, 540);
        ctx.stroke();
      }
      ctx.restore();

      // 광맥 크리스털
      for (i = 0; i < crystals.length; i++) {
        var c = crystals[i];
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.a);
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.moveTo(0, -c.s * 1.6); ctx.lineTo(c.s * 0.55, 0); ctx.lineTo(0, c.s * 0.8); ctx.lineTo(-c.s * 0.55, 0);
        ctx.closePath();
        var cg = ctx.createLinearGradient(0, -c.s, 0, c.s);
        cg.addColorStop(0, withA(main, 0.8)); cg.addColorStop(1, withA(coreDeep(), 0.2));
        ctx.fillStyle = cg; ctx.fill();
        ctx.strokeStyle = withA(main, 0.5); ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // 부유 입자
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < motes.length; i++) {
        var mo = motes[i];
        ctx.globalAlpha = 0.10 + 0.30 * (0.5 + 0.5 * Math.sin(T * 1.6 + mo.ph));
        ctx.fillStyle = withA(main, 0.9);
        ctx.beginPath(); ctx.arc(mo.x, mo.y, mo.r, 0, 6.283); ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // 비네트
      var vg = ctx.createRadialGradient(CX, CY, 120, CX, CY, 470);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    function drawOrbitRings() {
      var main = coreMain();
      ctx.save();
      ctx.translate(CX, CY);
      for (var i = 0; i < 3; i++) {
        var R = 132 + i * 20 + Math.sin(T * (0.7 + i * 0.2) + i) * 3;
        ctx.save();
        ctx.rotate(T * (0.16 + i * 0.09) * (i % 2 ? -1 : 1) + i * 0.4);
        ctx.scale(1, 0.44);
        ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283);
        ctx.lineWidth = i === 0 ? 1.6 : 1;
        ctx.strokeStyle = withA(main, i === 0 ? 0.34 : 0.15);
        if (i === 1) ctx.setLineDash([7, 11]);
        ctx.stroke();
        ctx.restore();
      }
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawCore() {
      var main = coreMain(), glow = coreGlow(), deep = coreDeep();
      var R = coreRadius(), n = coreSides();
      ctx.save();
      ctx.translate(CX, CY);
      ctx.globalCompositeOperation = 'lighter';
      var ag = ctx.createRadialGradient(0, 0, R * 0.28, 0, 0, R * 2.1);
      ag.addColorStop(0, withA(main, G.fever > 0 ? 0.44 : 0.28));
      ag.addColorStop(0.45, withA(main, 0.11));
      ag.addColorStop(1, withA(main, 0));
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(0, 0, R * 2.1, 0, 6.283); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';

      ctx.save();
      ctx.scale(core.sx, core.sy);
      ctx.rotate(core.rot);

      poly(n, R, 0);
      var bg = ctx.createRadialGradient(-R * 0.3, -R * 0.36, R * 0.05, 0, 0, R * 1.08);
      bg.addColorStop(0, 'rgba(255,255,255,.94)');
      bg.addColorStop(0.38, withA(main, 0.95));
      bg.addColorStop(1, withA(deep, 1));
      ctx.fillStyle = bg;
      ctx.fill();

      // 면(facet)
      ctx.strokeStyle = 'rgba(255,255,255,.16)';
      ctx.lineWidth = 1;
      for (var i = 0; i < n; i++) {
        var a = (i / n) * 6.283 - Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * R * 0.96, Math.sin(a) * R * 0.96);
        ctx.stroke();
      }
      // 내부 크리스털 + 균열
      poly(n, R * 0.54, Math.PI / n);
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      ctx.fill();
      ctx.strokeStyle = withA(glow, 0.5);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.34)';
      ctx.lineWidth = 1.3;
      for (i = 0; i < cracks.length; i++) {
        var seg = cracks[i];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (var s = 0; s < seg.length; s++) ctx.lineTo(seg[s][0] * R, seg[s][1] * R);
        ctx.stroke();
      }
      // 테두리
      poly(n, R, 0);
      ctx.lineWidth = 3;
      ctx.strokeStyle = glow;
      ctx.shadowColor = main;
      ctx.shadowBlur = 16;
      ctx.stroke();
      ctx.shadowBlur = 0;
      // 중심 보석
      var pulse = 0.84 + 0.16 * Math.sin(T * 3.4);
      ctx.beginPath(); ctx.arc(0, 0, R * 0.17 * pulse, 0, 6.283);
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      ctx.shadowColor = main; ctx.shadowBlur = 24;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();

      // 궤도 광석 점
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < 8; i++) {
        var aa = T * (0.5 + i * 0.06) + i * 0.8;
        var rr2 = R * (1.18 + (i % 3) * 0.08);
        var ox = Math.cos(aa) * rr2, oy = Math.sin(aa) * rr2 * 0.42;
        ctx.fillStyle = withA(glow, 0.8);
        ctx.beginPath(); ctx.arc(ox, oy, 2.2, 0, 6.283); ctx.fill();
      }
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }

    function drawDrone(d, front) {
      var px = droneX(d.a), py = droneY(d.a);
      var behind = Math.sin(d.a) < 0;
      if (behind === front) return;
      var col = G.fever > 0 ? 'hsl(' + ((T * 200 + d.a * 60) % 360) + ',100%,72%)' : '#9ff6ff';
      ctx.save();
      // 트레일
      if (d.trail.length > 1) {
        for (var i = 1; i < d.trail.length; i++) {
          ctx.globalAlpha = 0.05 + (i / d.trail.length) * 0.22;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(d.trail[i - 1].x, d.trail[i - 1].y);
          ctx.lineTo(d.trail[i].x, d.trail[i].y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = behind ? 0.62 : 1;
      ctx.translate(px, py);
      ctx.rotate(d.a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -7); ctx.lineTo(6, 5); ctx.lineTo(0, 2.4); ctx.lineTo(-6, 5);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.shadowColor = col; ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 2, 0, 6.283);
      ctx.fillStyle = '#ffffff'; ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawDrones(front) {
      for (var i = 0; i < drones.length; i++) drawDrone(drones[i], front);
    }

    function drawSatellite() {
      var a = T * 0.62 - 0.7;
      var sx = CX + Math.cos(a) * (orbX(G.rank) + 30);
      var sy = CY + Math.sin(a) * (orbY(G.rank) + 24);
      var ch = 0;
      if (G.laserLv > 0 && G.phase === 'play') {
        if (G.laserT < 0.5) ch = 1 - G.laserT / 0.5;
      }
      if (ch > 0) {
        ctx.save();
        ctx.globalAlpha = 0.18 + ch * 0.55;
        ctx.setLineDash([5, 8]);
        ctx.lineDashOffset = -T * 30;
        ctx.strokeStyle = '#ff9ff0';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(CX, CY); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (G.laserFx > 0) {
        var k = G.laserFx / 0.55;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var lg = ctx.createLinearGradient(sx, sy, CX, CY);
        lg.addColorStop(0, withA('#ffffff', 0.95 * k));
        lg.addColorStop(0.45, withA('#ff9ff0', 0.9 * k));
        lg.addColorStop(1, withA('#ff56d1', 0.55 * k));
        ctx.strokeStyle = lg;
        ctx.lineWidth = 2 + 11 * k;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(CX, CY); ctx.stroke();
        ctx.strokeStyle = withA('#ffffff', 0.9 * k);
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(CX, CY); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -8); ctx.lineTo(7, 0); ctx.lineTo(0, 8); ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fillStyle = G.laserLv > 0 ? '#ff9ff0' : 'rgba(160,180,220,.55)';
      ctx.shadowColor = '#ff56d1'; ctx.shadowBlur = G.laserLv > 0 ? 14 : 0;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    function drawCapsule() {
      var c = G.capsule;
      if (!c) return;
      var pulse = 1 + Math.sin(T * 6 + c.ph) * 0.07;
      ctx.save();
      for (var i = 1; i <= 7; i++) {
        ctx.globalAlpha = 0.24 * (1 - i / 8);
        ctx.fillStyle = '#ffe45e';
        ctx.beginPath();
        ctx.arc(c.x - c.vx * 0.024 * i, c.y - c.vy * 0.024 * i, 9 - i * 0.8, 0, 6.283);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter';
      var ag = ctx.createRadialGradient(c.x, c.y, 3, c.x, c.y, 44);
      ag.addColorStop(0, 'rgba(255,228,94,.55)');
      ag.addColorStop(1, 'rgba(255,228,94,0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(c.x, c.y, 44, 0, 6.283); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(c.x, c.y);
      ctx.rotate(c.t * 2.4);
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      for (var s = 0; s < 8; s++) {
        var aa = (s / 8) * 6.283, R = s % 2 ? 8 : 15;
        var px = Math.cos(aa) * R, py = Math.sin(aa) * R;
        if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      var cg = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
      cg.addColorStop(0, '#fffbe0');
      cg.addColorStop(0.55, '#ffe45e');
      cg.addColorStop(1, '#b4860f');
      ctx.fillStyle = cg;
      ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 18;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff9d0';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      if (c.t > 0.45) {
        ctx.globalAlpha = 0.55 + Math.sin(T * 7) * 0.35;
        txt('TAP!', c.x, c.y - 30, 12, '#ffe45e');
        ctx.globalAlpha = 1;
      }
    }

    function drawFX() {
      var i, p, k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < beams.length; i++) {
        p = beams[i];
        k = 1 - p.t / p.life;
        ctx.globalAlpha = k * 0.85;
        ctx.strokeStyle = p.col;
        ctx.lineWidth = p.w * k + 0.6;
        ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
      }
      for (i = 0; i < shards.length; i++) {
        p = shards[i];
        k = 1 - p.t / p.life;
        ctx.globalAlpha = Math.max(0, k);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.col;
        ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 1.7);
        ctx.restore();
      }
      for (i = 0; i < rings.length; i++) {
        p = rings[i];
        k = p.t / p.life;
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.9;
        ctx.strokeStyle = p.col;
        ctx.lineWidth = p.lw * (1 - k) + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * k, 0, 6.283);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      for (i = 0; i < floats.length; i++) {
        p = floats[i];
        k = p.t / p.life;
        var sc = k < 0.16 ? 0.75 + (k / 0.16) * 0.42 : 1;
        ctx.save();
        ctx.globalAlpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
        ctx.translate(p.x, p.y);
        ctx.scale(sc, sc);
        ctx.font = '900 ' + p.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(3,6,16,.8)';
        ctx.strokeText(p.s, 0, 0);
        ctx.fillStyle = p.col;
        ctx.fillText(p.s, 0, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawBanners() {
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i], k = b.t / b.life;
        var sc = k < 0.14 ? 0.6 + (k / 0.14) * 0.55 : (k < 0.26 ? 1.15 - ((k - 0.14) / 0.12) * 0.15 : 1);
        var al = k < 0.74 ? 1 : Math.max(0, 1 - (k - 0.74) / 0.26);
        ctx.save();
        ctx.globalAlpha = al;
        ctx.translate(CX, 176 - k * 16);
        ctx.scale(sc, sc);
        ctx.shadowColor = b.col;
        ctx.shadowBlur = 18;
        ctx.font = '900 25px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(3,6,16,.85)';
        ctx.strokeText(b.text, 0, 0);
        ctx.fillStyle = b.col;
        ctx.fillText(b.text, 0, 0);
        if (b.sub) {
          ctx.font = '800 12px ' + FONT;
          ctx.lineWidth = 4;
          ctx.strokeText(b.sub, 0, 21);
          ctx.fillStyle = 'rgba(235,245,255,.95)';
          ctx.fillText(b.sub, 0, 21);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    }

    /* ---------------- HUD / 카드 ---------------- */
    function iconBtn(x, y, w, h, label, id, hot) {
      rr(x, y, w, h, 12);
      var g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, hot ? 'rgba(255,86,209,.28)' : 'rgba(255,255,255,.09)');
      g.addColorStop(1, hot ? 'rgba(255,86,209,.10)' : 'rgba(255,255,255,.03)');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = hot ? 'rgba(255,150,225,.6)' : 'rgba(120,170,255,.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      txt(label, x + w / 2, y + h / 2 + 1, 17, '#dff3ff');
      btns.push({ x: x, y: y, w: w, h: h, id: id });
    }

    function drawHUD() {
      rr(HUD.x, HUD.y, HUD.w, HUD.h, 16);
      var g = ctx.createLinearGradient(0, HUD.y, 0, HUD.y + HUD.h);
      g.addColorStop(0, 'rgba(17,27,52,.9)');
      g.addColorStop(1, 'rgba(9,14,30,.88)');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();

      var main = coreMain();
      txt('⚡ 채굴 에너지', 24, 27, 12, '#8fa4cd', 'left');
      ctx.save();
      ctx.shadowColor = withA(main, 0.45);
      ctx.shadowBlur = 14;
      txt(fmt(G.energy), 24, 61, 31, '#f4fbff', 'left', 900);
      ctx.restore();
      txt('초당 +' + fmt(droneDps()) + '   ·   탭 +' + fmt(tapValue()), 24, 88, 11.5, '#5affc8', 'left');

      // 타이머
      var tx = W - 144, ty = 12;
      rr(tx, ty, 128, 28, 14);
      ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.22)'; ctx.lineWidth = 1; ctx.stroke();
      var low = G.mode === 'rush' && G.timeLeft < 15;
      var tt = G.mode === 'rush' ? '⏱ ' + clock(G.timeLeft) : '∞ 프리 모드';
      txt(tt, tx + 64, ty + 14, 12.5, low ? '#ff7f9f' : '#dff3ff');

      iconBtn(W - 104, 48, 42, 42, '⏸', 'pause');
      iconBtn(W - 56, 48, 42, 42, '🏁', 'finish');
    }

    function drawTimeBar() {
      if (G.mode !== 'rush') return;
      var p = clamp(G.timeLeft / G.total, 0, 1);
      rr(BAR.x, BAR.y, BAR.w, BAR.h, 3);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      ctx.fill();
      var g = ctx.createLinearGradient(BAR.x, 0, BAR.x + BAR.w, 0);
      if (p > 0.35) { g.addColorStop(0, '#3ee7ff'); g.addColorStop(1, '#5affc8'); }
      else { g.addColorStop(0, '#ff5f7e'); g.addColorStop(1, '#ffd166'); }
      rr(BAR.x, BAR.y, Math.max(2, BAR.w * p), BAR.h, 3);
      ctx.fillStyle = g;
      if (p < 0.2) { ctx.shadowColor = '#ff5f7e'; ctx.shadowBlur = 10 + Math.sin(T * 12) * 6; }
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    function drawRankBadge() {
      if (G.phase === 'ready') return;
      var main = coreMain();
      var w = 196, x = CX - w / 2, y = 124, h = 26;
      rr(x, y, w, h, 13);
      ctx.fillStyle = 'rgba(8,14,28,.66)';
      ctx.fill();
      ctx.strokeStyle = withA(main, 0.5);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      txt('💎 RANK ' + G.rank + '   ·   ×' + rankMult().toFixed(2), CX, y + h / 2 + 1, 12, withA(main, 0.95));
    }

    function drawFever() {
      var y = FV.y;
      txt('⚡ OVERCLOCK', 20, y + 15, 11.5, G.fever > 0 ? '#ffe45e' : '#8fa4cd', 'left');
      var bx = 116, bw = 236, bh = 16, by = y + 7;
      rr(bx, by, bw, bh, 8);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      ctx.fill();
      var p = G.fever > 0 ? (G.fever / 8) : G.feverCharge;
      if (p > 0.001) {
        var g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        if (G.fever > 0) { g.addColorStop(0, '#ffe45e'); g.addColorStop(0.5, '#ff56d1'); g.addColorStop(1, '#3ee7ff'); }
        else { g.addColorStop(0, '#3ee7ff'); g.addColorStop(1, '#ff56d1'); }
        rr(bx, by, Math.max(3, bw * p), bh, 8);
        ctx.fillStyle = g;
        if (G.fever > 0) { ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 12; }
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      txt(G.fever > 0 ? ('FEVER ' + G.fever.toFixed(1) + 's  ×3') : Math.round(p * 100) + '%',
        bx + bw / 2, by + bh / 2 + 1, 10.5, G.fever > 0 ? '#2a1a00' : '#dff3ff');
      if (G.combo > 1) txt('콤보 ' + G.combo, W - 18, y + 15, 12.5, G.combo >= 25 ? '#ffd166' : '#9fe9ff', 'right');
      else txt('14연타로 피버', W - 18, y + 15, 10.5, '#5f6f96', 'right');
    }

    function pill(x, y, w, h, s, col) {
      rr(x, y, w, h, h / 2);
      ctx.fillStyle = withA(col, 0.14);
      ctx.fill();
      ctx.strokeStyle = withA(col, 0.4);
      ctx.lineWidth = 1;
      ctx.stroke();
      txt(s, x + w / 2, y + h / 2 + 1, 10.5, withA(col, 0.95));
    }

    function drawCard(x, y, id) {
      var d = UP[id];
      var lv = lvOf(id);
      var cost = costOf(id);
      var can = G.energy >= cost;
      var acc = d.accent;
      var fx = G.buyFx[id] || 0;
      rr(x, y, CARD_W, CARD_H, 14);
      var g = ctx.createLinearGradient(x, y, x, y + CARD_H);
      if (can) {
        g.addColorStop(0, withA(acc, 0.22));
        g.addColorStop(1, withA(acc, 0.06));
      } else {
        g.addColorStop(0, 'rgba(17,25,46,.8)');
        g.addColorStop(1, 'rgba(10,16,32,.8)');
      }
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = can ? 1.8 : 1.1;
      ctx.strokeStyle = can ? withA(acc, 0.6 + Math.sin(T * 3.2) * 0.12) : 'rgba(120,150,200,.16)';
      if (fx > 0) { ctx.strokeStyle = withA('#ffffff', fx * 1.4); ctx.lineWidth = 2.4; }
      if (can) { ctx.shadowColor = withA(acc, 0.4); ctx.shadowBlur = 10; }
      ctx.stroke();
      ctx.shadowBlur = 0;

      txt(d.ico, x + 26, y + 30, 20, can ? '#ffffff' : '#93a6c9');
      txt(d.name, x + 46, y + 26, 13.5, can ? '#f2fbff' : '#c3d2ee', 'left');
      pill(x + CARD_W - 58, y + 14, 46, 20, id === 'core' ? 'R' + G.rank : 'Lv ' + lv, acc);

      var e1 = '', e2 = '';
      if (id === 'click') {
        e1 = '탭 +' + fmt(UP.click.yield(G.clickLv) * rankMult()) + ' · 크리 ' + Math.round(UP.click.crit(G.clickLv) * 100) + '%';
        e2 = '다음 탭 +' + fmt(UP.click.yield(G.clickLv + 1) * rankMult()) + ' (크리 ×3)';
      } else if (id === 'drone') {
        e1 = '드론 ' + G.droneLv + '기 · 초당 +' + fmt(UP.drone.dps(G.droneLv) * rankMult());
        e2 = '다음 초당 +' + fmt(UP.drone.dps(G.droneLv + 1) * rankMult()) + ' · 공전 ↑';
      } else if (id === 'laser') {
        e1 = G.laserLv > 0 ? (UP.laser.period(G.laserLv).toFixed(1) + '초마다 ' + fmt(UP.laser.power(G.laserLv) * rankMult()) + ' 폭발')
          : '광맥 전체를 주기적으로 폭발';
        e2 = '주기 ' + UP.laser.period(G.laserLv + 1).toFixed(1) + '초 · 위력 업';
      } else {
        e1 = 'RANK ' + G.rank + ' → ' + (G.rank + 1) + '  ·  영구 ×' + (rankMult() * 1.5).toFixed(2);
        e2 = '외형 진화 · 보너스 드론 +1 · 즉시 강화';
      }
      txt(e1, x + 16, y + 50, 11, can ? '#a9bde2' : '#8fa0c2', 'left');
      txt(e2, x + 16, y + 67, 10.5, '#7286aa', 'left');
      txt((can ? '▲ ' : '· ') + fmt(cost) + ' ⚡', x + 16, y + 82, 12, can ? '#ffe45e' : '#6b7b9c', 'left');

      var pr = clamp(G.energy / cost, 0, 1);
      rr(x + 14, y + CARD_H - 7, CARD_W - 28, 3, 1.5);
      ctx.fillStyle = 'rgba(255,255,255,.09)';
      ctx.fill();
      rr(x + 14, y + CARD_H - 7, Math.max(1, (CARD_W - 28) * pr), 3, 1.5);
      ctx.fillStyle = can ? acc : withA(acc, 0.55);
      ctx.fill();

      btns.push({ x: x, y: y, w: CARD_W, h: CARD_H, id: 'buy:' + id });
    }

    function drawCards() {
      drawCard(COL1, ROW1, 'click');
      drawCard(COL2, ROW1, 'drone');
      drawCard(COL1, ROW2, 'laser');
      drawCard(COL2, ROW2, 'core');
    }

    function drawFooter() {
      var y = 772;
      txt('탭 = 채굴  ·  카드 = 업그레이드  ·  14연타 = ⚡OVERCLOCK', W / 2, y + 10, 10.5, '#8496bc');
      var line2 = '';
      if (G.capsule) line2 = '🌟 황금 캡슐을 탭해서 회수!';
      else if (G.fever > 0) line2 = 'FEVER! 채굴량 ×3 — 지금이 기회!';
      else if (G.mode === 'free') line2 = '프리 모드 · 🏁 정산하면 기록이 저장됩니다';
      else line2 = '다음 각성까지 ' + fmt(Math.max(0, UP.core.cost(G.rank) - G.energy)) + ' ⚡ · 드론 ' + G.droneLv + '기 · 레이저 ' + G.laserLv + 'lv';
      txt(line2, W / 2, y + 31, 11, G.fever > 0 ? '#ffe45e' : '#6f83aa');
      txt('PC: Space 채굴 · P 일시정지 · R 다시하기 · F 정산', W / 2, y + 52, 10, '#4f5f80');
    }

    /* ---------------- 오버레이 ---------------- */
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
      ctx.fillStyle = 'rgba(4,7,16,.82)';
      ctx.fillRect(0, 0, W, H);
      var main = '#3ee7ff';
      txt('⛏️', CX, 150, 42, '#ffffff');
      ctx.save();
      ctx.shadowColor = withA(main, 0.7);
      ctx.shadowBlur = 22;
      txt('네온 코어 채굴단', CX, 204, 29, '#f4fbff', 'center', 900);
      ctx.restore();
      txt('NEON CORE MINER  ·  방치형 타이쿤', CX, 234, 10.5, withA(main, 0.9));
      txt('코어를 두드려 에너지를 캐고, 드론·레이저로 자동 채굴', CX, 274, 11.5, '#a9bde2');

      bigBtn(52, 304, 376, 92, '▶  90초 타임어택', '1분 30초 동안 최대 채굴량에 도전', 'start:rush', '#3ee7ff');
      bigBtn(52, 408, 376, 92, '∞  프리 모드', '끝낼 때까지 무제한 · 코어 각성까지', 'start:free', '#5affc8');

      rr(52, 522, 376, 74, 14);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      var best = Math.max(SV.best, (api.getBest && api.getBest()) || 0);
      txt('🏆 최고 채굴량', 72, 542, 10.5, '#8fa4cd', 'left');
      txt(fmt(best) + ' ⚡', 72, 570, 19, '#f4fbff', 'left', 900);
      txt('💎 최고 랭크', 408, 542, 10.5, '#8fa4cd', 'right');
      txt('R' + SV.bestRank + ' · ×' + Math.pow(1.5, SV.bestRank).toFixed(2), 408, 570, 15, withA(main, 0.95), 'right');

      txt('탭 = 채굴 · 하단 카드 4종 = 업그레이드 · 💎 코어 각성 = 영구 ×1.5', CX, 622, 11, '#8496bc');
      txt('14연타 → ⚡OVERCLOCK 8초(×3) · 🌟황금 캡슐 = 보너스 에너지 + 코인', CX, 644, 11, '#8496bc');
      txt('시안 → 에메랄드 → 마젠타 → 골드 → 프리즘 코어로 진화', CX, 668, 10.5, '#6f83aa');
      txt('PC: Space 채굴 · P 일시정지 · R 다시하기 · F 정산', CX, 700, 10, '#4f5f80');
      txt('통산 ' + SV.runs + '판 · 누적 ' + fmt(SV.totalMined) + ' ⚡ · 각성 ' + (SV.awakened || 0) + '회', CX, 726, 10, '#3f4d6c');
      txt('🌟 재우의 게임랜드 · v3.7', CX, 792, 10, '#3f4d6c');
    }

    function drawPause() {
      ctx.fillStyle = 'rgba(4,7,16,.8)';
      ctx.fillRect(0, 0, W, H);
      txt('⏸', CX, 210, 38, '#ffffff');
      txt('일시정지', CX, 268, 30, '#f4fbff', 'center', 900);
      txt('RANK ' + G.rank + ' · 채굴량 ' + fmt(G.mined) + ' ⚡ · 남은 시간 ' + (G.mode === 'rush' ? clock(G.timeLeft) : '∞'), CX, 306, 12, '#a9bde2');
      bigBtn(60, 352, 360, 64, '계속하기', '', 'resume', '#3ee7ff');
      bigBtn(60, 432, 360, 56, '다시 시작', '', 'restart', '#5affc8');
      bigBtn(60, 504, 360, 56, '허브로', '', 'back', '#ff7f9f');
      txt('14연타로 OVERCLOCK을 터뜨리면 8초간 채굴량 ×3', CX, 606, 11, '#8496bc');
      txt('코어 각성은 보유 에너지를 쓰지만 영구 배수와 드론을 줍니다', CX, 628, 11, '#8496bc');
    }

    function drawConfirm() {
      ctx.fillStyle = 'rgba(4,7,16,.78)';
      ctx.fillRect(0, 0, W, H);
      rr(48, 300, 384, 250, 20);
      ctx.fillStyle = 'rgba(16,26,50,.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.24)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      txt('🏁 지금 정산할까요?', CX, 348, 19, '#f4fbff');
      txt('지금까지 ' + fmt(G.mined) + ' ⚡ · RANK ' + G.rank, CX, 384, 13, '#a9bde2');
      txt('정산하면 기록 저장 + 코인 지급 후 결과 화면으로 갑니다', CX, 410, 10.5, '#7f92b8');
      bigBtn(70, 438, 160, 56, '계속 채굴', '', 'confirmNo', '#3ee7ff');
      bigBtn(250, 438, 160, 56, '정산', '', 'confirmYes', '#ffe45e');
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
      var main = coreMain();
      txt(G.reason === 'time' ? '⏰ TIME UP' : '🏁 채굴 종료', CX, 116, 12, withA(main, 0.9));
      txt('채굴 완료', CX, 158, 28, '#f4fbff', 'center', 900);
      ctx.save();
      ctx.shadowColor = withA(main, 0.6);
      ctx.shadowBlur = 22;
      txt(fmt(G.mined), CX, 212, 44, '#ffffff', 'center', 900);
      ctx.restore();
      txt('⚡ 총 채굴량', CX, 248, 11, '#8fa4cd');
      if (G.newBest) txt('🎉 신기록!', CX, 276, 15, '#ffe45e');

      rr(52, 296, 376, 74, 14);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fill();
      ctx.strokeStyle = withA(main, 0.2);
      ctx.lineWidth = 1;
      ctx.stroke();
      txt('💎 코어 랭크', 74, 318, 10.5, '#8fa4cd', 'left');
      txt('RANK ' + G.rank + '  ×' + rankMult().toFixed(2), 74, 346, 18, withA(main, 0.95), 'left', 900);
      txt('🪙 코인', 406, 318, 10.5, '#8fa4cd', 'right');
      txt('+' + G.coins, 406, 346, 18, '#ffe45e', 'right', 900);

      statCell(52, 386, '탭 / 크리티컬', G.taps + ' / ' + G.crits);
      statCell(246, 386, '드론 · 레이저', G.droneLv + '기 · ' + G.laserLv + 'lv');
      statCell(52, 450, '최대 콤보', G.maxCombo + '연타');
      statCell(246, 450, '캡슐 · 피버', G.capsules + '개 · ' + G.fevers + '회');

      txt('채굴량 ' + fmtFull(G.mined) + ' ⚡ · ' + (G.reason === 'time' ? '90초 타임어택' : '프리 모드'), CX, 530, 11, '#8496bc');

      if (G.overT > 0.35) {
        bigBtn(60, 556, 360, 62, '다시하기', '', 'restart', '#3ee7ff');
        bigBtn(60, 630, 360, 54, '허브로', '', 'back', '#ff7f9f');
      }
      txt('최고 ' + fmt(Math.max(SV.best, G.mined)) + ' ⚡ · 최고 랭크 R' + SV.bestRank + ' — 프리즘 코어에 도전!', CX, 712, 10.5, '#5f6f96');
      txt('다음 판에도 황금 캡슐을 놓치지 마세요', CX, 734, 10, '#46546f');
    }

    function drawFeverBorder() {
      var k = G.fever / 8;
      var g = ctx.createLinearGradient(0, 0, W, H);
      for (var i = 0; i <= 6; i++) g.addColorStop(i / 6, 'hsl(' + ((T * 220 + i * 60) % 360) + ',100%,65%)');
      ctx.save();
      ctx.globalAlpha = 0.5 + 0.35 * Math.sin(T * 8) * (0.4 + k * 0.6);
      ctx.strokeStyle = g;
      ctx.lineWidth = 5;
      ctx.shadowColor = '#ff56d1';
      ctx.shadowBlur = 16;
      rr(3, 3, W - 6, H - 6, 18);
      ctx.stroke();
      ctx.restore();
    }

    /* ---------------- 프레임 ---------------- */
    function draw() {
      btns.length = 0;
      var shx = 0, shy = 0;
      if (G.shake > 0) { shx = rnd(-1, 1) * G.shake; shy = rnd(-1, 1) * G.shake; }
      drawBG();
      ctx.save();
      ctx.translate(shx, shy);
      drawOrbitRings();
      drawDrones(false);
      drawCore();
      drawDrones(true);
      drawSatellite();
      drawCapsule();
      drawFX();
      drawBanners();
      ctx.restore();
      if (G.flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,' + (G.flash * 0.45) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (G.phase !== 'ready' && G.phase !== 'over') {
        drawHUD();
        drawTimeBar();
        drawRankBadge();
        drawFever();
        drawCards();
        drawFooter();
      }
      if (G.fever > 0) drawFeverBorder();
      if (G.phase === 'ready') drawReady();
      else if (G.phase === 'pause') drawPause();
      else if (G.phase === 'confirm') drawConfirm();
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
      if (id === 'finish') { if (G.phase === 'play') { G.phase = 'confirm'; S('tick'); } return; }
      if (id === 'resume') { G.phase = 'play'; S('tick'); return; }
      if (id === 'restart') { startRun(G.mode); return; }
      if (id === 'back') { try { api.back(); } catch (e) { } return; }
      if (id === 'confirmYes') { endRun('manual'); return; }
      if (id === 'confirmNo') { G.phase = 'play'; S('tick'); return; }
      if (id.indexOf('start:') === 0) { startRun(id.slice(6)); return; }
      if (id.indexOf('buy:') === 0) { buy(id.slice(4)); return; }
    }
    function onDown(e) {
      if (e.cancelable) e.preventDefault();
      var pt = toGame(e);
      var id = hitBtn(pt);
      if (id) { activeBtn = e.pointerId; doAction(id); return; }
      if (G.phase !== 'play') return;
      if (G.capsule) {
        var dx = pt.x - G.capsule.x, dy = pt.y - G.capsule.y;
        if (dx * dx + dy * dy < 44 * 44) { collectCapsule(); return; }
      }
      if (pt.y > AR_TOP - 12 && pt.y < AR_BOT + 4) tapCore(pt.x, pt.y);
    }
    function onUp() { activeBtn = null; }
    function typing(e) {
      var t = e.target;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    }
    function onKey(e) {
      if (typing(e)) return;
      var k = e.key;
      if (k === ' ' || k === 'Enter') {
        e.preventDefault();
        if (G.phase === 'ready') startRun('rush');
        else if (G.phase === 'over' && G.overT > 0.35) startRun(G.mode);
        else if (G.phase === 'pause') G.phase = 'play';
        else if (G.phase === 'play') tapCore(CX + rnd(-24, 24), CY + rnd(-24, 24));
        return;
      }
      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (G.phase === 'play') G.phase = 'pause';
        else if (G.phase === 'pause' || G.phase === 'confirm') G.phase = 'play';
        return;
      }
      if (k === 'r' || k === 'R') { if (G.phase !== 'ready') startRun(G.mode); return; }
      if (k === 'f' || k === 'F') { if (G.phase === 'play') G.phase = 'confirm'; return; }
      if (k === '1') { if (G.phase === 'play') buy('click'); }
      else if (k === '2') { if (G.phase === 'play') buy('drone'); }
      else if (k === '3') { if (G.phase === 'play') buy('laser'); }
      else if (k === '4') { if (G.phase === 'play') awaken(); }
    }
    var hiddenPause = false;
    function onVis() {
      if (document.hidden && G.phase === 'play') { G.phase = 'pause'; hiddenPause = true; }
    }
    var raf0 = 0;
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
      update(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);

    resetRun('rush');
    resize();
    raf = requestAnimationFrame(function (t) { last = t; loop(t); });

    return {
      destroy: function () {
        destroyed = true;
        cancelAnimationFrame(raf);
        cancelAnimationFrame(raf0);
        cv.removeEventListener('pointerdown', onDown);
        cv.removeEventListener('pointerup', onUp);
        cv.removeEventListener('pointercancel', onUp);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', onVis);
        shards.length = 0; rings.length = 0; floats.length = 0; beams.length = 0;
        banners.length = 0; drones = [];
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function () { if (G.phase === 'play') G.phase = 'pause'; },
      resume: function () { if (G.phase === 'pause') G.phase = 'play'; },
      resize: resize,
      __qa: {
        state: function () {
          return {
            phase: G.phase, mode: G.mode,
            energy: Math.floor(G.energy), mined: Math.floor(G.mined),
            rank: G.rank, clickLv: G.clickLv, droneLv: G.droneLv, laserLv: G.laserLv,
            combo: G.combo, maxCombo: G.maxCombo,
            fever: G.fever > 0, feverT: +G.fever.toFixed(2), feverCharge: +G.feverCharge.toFixed(3), fevers: G.fevers,
            taps: G.taps, crits: G.crits, capsules: G.capsules,
            timeLeft: +G.timeLeft.toFixed(2), coins: G.coins, newBest: G.newBest,
            capsule: !!G.capsule, drones: drones.length, shards: shards.length, rings: rings.length,
            dps: +droneDps().toFixed(1), tap: +tapValue().toFixed(1), rankMult: rankMult(),
            costs: { click: costOf('click'), drone: costOf('drone'), laser: costOf('laser'), core: costOf('core') },
            corePos: { x: CX, y: CY, r: coreRadius(), sides: coreSides(), sx: +core.sx.toFixed(2) },
            best: (api.getBest && api.getBest()) || 0, overT: +G.overT.toFixed(2),
            saved: { best: SV.best, bestRank: SV.bestRank, runs: SV.runs, awakened: SV.awakened }
          };
        },
        start: function (mode) { startRun(mode || 'rush'); return true; },
        tap: function (x, y) { return tapCore(x, y); },
        tapN: function (n) { var s = 0; for (var i = 0; i < (n || 1); i++) s += tapCore(CX + rnd(-30, 30), CY + rnd(-30, 30)); return s; },
        buy: function (id) { return buy(id); },
        awaken: function () { return awaken(); },
        tick: function (sec) {
          var steps = Math.max(1, Math.ceil((sec || 0.016) / 0.016));
          for (var i = 0; i < steps; i++) update((sec || 0.016) / steps);
        },
        setEnergy: function (v) { G.energy = Math.max(0, v || 0); },
        setTime: function (s) { G.timeLeft = s; },
        feverNow: function () { G.feverCharge = 1; startFever(); },
        spawnCapsule: function () { spawnCapsule(); return G.capsule; },
        collectCapsule: function () { return collectCapsule(); },
        capsulePos: function () { return G.capsule ? { x: +G.capsule.x.toFixed(1), y: +G.capsule.y.toFixed(1) } : null; },
        pause: function () { if (G.phase === 'play') G.phase = 'pause'; return G.phase; },
        resume: function () { if (G.phase === 'pause') G.phase = 'play'; return G.phase; },
        openConfirm: function () { if (G.phase === 'play') G.phase = 'confirm'; return G.phase; },
        forceEnd: function () { endRun('qa'); return G.phase; },
        cards: function () {
          return [
            { id: 'click', x: COL1, y: ROW1, w: CARD_W, h: CARD_H },
            { id: 'drone', x: COL2, y: ROW1, w: CARD_W, h: CARD_H },
            { id: 'laser', x: COL1, y: ROW2, w: CARD_W, h: CARD_H },
            { id: 'core', x: COL2, y: ROW2, w: CARD_W, h: CARD_H }
          ];
        },
        buttons: function () { return btns.map(function (b) { return { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h }; }); }
      }
    };
  }

  GL.register({
    id: 'miner-idle',
    title: '네온 코어 채굴단',
    icon: '⛏️',
    emoji: '⛏️',
    genre: '방치/타이쿤',
    badge: '방치·타이쿤',
    isNew: false,
    accent: '#3ee7ff',
    desc: '코어 탭 채굴 · 자동 드론·플라즈마 레이저 · 4종 업그레이드 · 코어 각성 ×1.5 · 황금 캡슐 · 90초/프리',
    keywords: '방치 타이쿤 채굴 코어 드론 레이저 업그레이드 각성 프레스티지 광산 미니게임 아이들 idle miner',
    best: function (v) { return fmt(v) + ' ⚡'; },
    preview: function (ctx, w, h, t) { createPreview(ctx, w, h, t); },
    create: function (root, api) { return mount(root, api); }
  });
})();
