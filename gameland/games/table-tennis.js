/* 🏓 네온 스매시 탁구: 커브 스핀 (GameLand.register 규격)
   · 원근 네온 탁구대 + 3D 느낌 볼 물리(중력·바운드·네트·아웃)
   · 손가락 드래그 속도/방향 → 파워·커브 스핀·스매시. 타이밍 PERFECT 보너스
   · AI 3단계(루키·프로·마스터) · 11점제 듀스 · 랠리 콤보 피버 */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') return;

  var W = 480, H = 854;
  var STORE = 'jaeu.gameland.tabletennis.v1';
  var FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif';
  var GRAV = 3.4;
  var NET_V = 0.5, NET_H = 0.14;
  var TBL = { cx: 240, far: 212, near: 678, farHalf: 112, nearHalf: 240 };

  var DIFF = {
    rookie: { name: '루키', emoji: '🐣', react: 0.30, err: 0.30, miss: 0.16, speed: 0.86, aim: 0.62, accent: '#5affc8' },
    pro: { name: '프로', emoji: '🏅', react: 0.18, err: 0.18, miss: 0.07, speed: 1.0, aim: 0.78, accent: '#3ee7ff' },
    master: { name: '마스터', emoji: '👑', react: 0.09, err: 0.10, miss: 0.025, speed: 1.14, aim: 0.92, accent: '#ff56d1' }
  };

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

  /* ---------- 원근 투영 ---------- */
  function proj(u, v, h) {
    var t = clamp(v, 0, 1.14);
    var e = Math.pow(t, 1.55);
    var base = TBL.far + (TBL.near - TBL.far) * e;
    var half = TBL.farHalf + (TBL.nearHalf - TBL.farHalf) * e;
    var s = 0.46 + 0.54 * e;
    return { x: TBL.cx + u * half, y: base - (h || 0) * 250 * s, s: s, base: base, half: half };
  }

  /* ---------- 미리보기 ---------- */
  function createPreview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#050b1c'); g.addColorStop(1, '#12062a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var cx = w / 2, bloom = h * 0.2, bn = h * 0.82;
    var farH = w * 0.22, nearH = w * 0.46;
    // 테이블
    ctx.beginPath();
    ctx.moveTo(cx - farH, bloom); ctx.lineTo(cx + farH, bloom);
    ctx.lineTo(cx + nearH, bn); ctx.lineTo(cx - nearH, bn); ctx.closePath();
    var tg = ctx.createLinearGradient(0, bloom, 0, bn);
    tg.addColorStop(0, 'rgba(46,120,190,.35)'); tg.addColorStop(1, 'rgba(20,60,120,.5)');
    ctx.fillStyle = tg; ctx.fill();
    ctx.strokeStyle = '#3ee7ff'; ctx.lineWidth = Math.max(1.2, w * .006); ctx.stroke();
    // 네트
    ctx.strokeStyle = 'rgba(200,240,255,.7)'; ctx.lineWidth = Math.max(1.2, w * .008);
    var my = (bloom + bn) / 2;
    ctx.beginPath(); ctx.moveTo(cx - (farH + nearH) / 2, my); ctx.lineTo(cx + (farH + nearH) / 2, my); ctx.stroke();
    // 공
    var px = cx + Math.sin(t * 1.6) * w * 0.18, py = my - Math.abs(Math.cos(t * 1.6)) * h * 0.16;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    var bg = ctx.createRadialGradient(px, py, 1, px, py, w * 0.09);
    bg.addColorStop(0, 'rgba(255,255,255,.9)'); bg.addColorStop(1, 'rgba(255,86,209,0)');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(px, py, w * 0.09, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff7b0'; ctx.beginPath(); ctx.arc(px, py, Math.max(2, w * .016), 0, 6.283); ctx.fill();
    // 스파크
    for (var i = 0; i < 6; i++) {
      var a = t * 2 + i * 1.1, r = w * 0.1 + (i % 3) * w * 0.03;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#ff56d1';
      ctx.fillRect(px + Math.cos(a) * r, py + Math.sin(a) * r, 2.4, 2.4);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- 마운트 ---------- */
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

    var SV = { wins: 0, losses: 0, best: 0, bestRally: 0, matches: 0 };
    try {
      var raw = localStorage.getItem(STORE);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') for (var k in SV) if (typeof o[k] === 'number' && isFinite(o[k])) SV[k] = o[k];
      }
    } catch (e) { }
    function persist() { try { localStorage.setItem(STORE, JSON.stringify(SV)); } catch (e) { } }

    var G = {
      phase: 'ready', diff: 'pro',
      p: 0, a: 0, server: 'p', serveIdx: 0,
      rally: 0, maxRally: 0, hits: 0, smashes: 0, perfects: 0, errors: 0, fevers: 0,
      ball: null, live: false, serveT: 0, serving: false,
      aiU: 0, aiTX: 0, aiThink: 0, aiCool: 0, aiErrX: 0,
      pU: 0, pTX: 0, pReach: 0,
      fever: 0, feverOn: false,
      shake: 0, flash: 0, hitStop: 0,
      msg: '', msgSub: '', msgT: 0, msgCol: '#fff',
      over: false, win: false, coins: 0, newBest: false, overT: 0,
      points: 0, history: []
    };
    var fx = { sparks: [], rings: [], trails: [], floats: [] };
    var swipe = null, swipes = [];
    var T = 0, raf = 0, last = 0, destroyed = false;
    var btns = [];
    var stars = [];
    for (var i = 0; i < 60; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, r: rnd(0.5, 1.6), ph: rnd(0, 6.28), sp: rnd(0.4, 1.4) });

    function DI() { return DIFF[G.diff] || DIFF.pro; }

    /* ---------- 파티클 ---------- */
    function spark(x, y, n, col, spd) {
      for (var i = 0; i < n; i++) {
        if (fx.sparks.length > 200) fx.sparks.shift();
        var a = Math.random() * 6.283, s = rnd(40, spd || 260);
        fx.sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rnd(1, 3), col: col || '#9ff6ff', t: 0, life: rnd(0.25, 0.6) });
      }
    }
    function ring(x, y, r0, r1, col, life) {
      if (fx.rings.length > 18) fx.rings.shift();
      fx.rings.push({ x: x, y: y, r0: r0, r1: r1, col: col || '#7df0ff', t: 0, life: life || 0.42 });
    }
    function floatTxt(x, y, s, col, size) {
      if (fx.floats.length > 12) fx.floats.shift();
      fx.floats.push({ x: x, y: y, s: s, col: col || '#fff', size: size || 20, t: 0, life: 0.9 });
    }
    function msg(main, sub, col) { G.msg = main; G.msgSub = sub || ''; G.msgT = 1.25; G.msgCol = col || '#fff'; }

    /* ---------- 매치 ---------- */
    function resetMatch(diff) {
      G.diff = diff || G.diff;
      G.p = 0; G.a = 0; G.server = 'p'; G.serveIdx = 0;
      G.rally = 0; G.maxRally = 0; G.hits = 0; G.smashes = 0; G.perfects = 0;
      G.errors = 0; G.fevers = 0; G.fever = 0; G.feverOn = false;
      G.over = false; G.win = false; G.coins = 0; G.newBest = false; G.overT = 0;
      G.aiU = 0; G.aiTX = 0; G.aiThink = 0; G.aiCool = 0; G.aiErrX = 0;
      G.pU = 0; G.pTX = 0; G.pReach = 0;
      G.shake = 0; G.flash = 0; G.hitStop = 0;
      G.msgT = 0;
      fx.sparks.length = 0; fx.rings.length = 0; fx.floats.length = 0; fx.trails.length = 0;
      swipes.length = 0; swipe = null;
      G.ball = null; G.live = false; G.serving = false; G.serveT = 0;
    }

    function startMatch(diff) {
      resetMatch(diff);
      G.phase = 'play';
      try { api.addPlay(); } catch (e) { }
      G.points = 0;
      serve(true);
      msg('MATCH START', DI().name + ' AI · 11점제 듀스', DI().accent);
      S('power');
    }

    function serve(first) {
      G.serving = true;
      G.live = false;
      G.serveT = first ? 1.35 : 1.0;
      G.serveFrom = G.server;
      G.ball = {
        u: G.server === 'p' ? 0.15 : -0.15,
        v: G.server === 'p' ? 0.86 : 0.14,
        h: 0.26, vu: 0, vv: 0, vh: 0, spin: 0,
        bounces: 0, last: null, trail: [], live: false
      };
      G.aiCool = 0.4;
      if (G.server === 'p') { G.pU = 0.1; G.pTX = 0.1; }
      else { G.aiU = 0.1; G.aiTX = 0.1; }
    }

    function launchServe() {
      if (!G.ball) return;
      var toAI = G.serveFrom === 'p';
      var tu = rnd(-0.55, 0.55), tv = toAI ? rnd(0.2, 0.34) : rnd(0.66, 0.8);
      var Tf = 0.68;
      var b = G.ball;
      b.vu = (tu - b.u) / Tf;
      b.vv = (tv - b.v) / Tf;
      b.vh = (0 - b.h + 0.5 * GRAV * Tf * Tf) / Tf;
      b.spin = 0;
      b.bounces = 0;
      b.last = G.serveFrom;
      b.live = true;
      G.live = true;
      G.serving = false;
      G.hits++;
      S('hit', 'good');
    }

    /* ---------- 공 물리 ---------- */
    function stepBall(dt) {
      var b = G.ball;
      if (!b || !b.live) return;
      var pv = b.v, pu = b.u, ph = b.h;
      b.u += b.vu * dt;
      b.v += b.vv * dt;
      b.h += b.vh * dt;
      b.vh -= GRAV * dt;
      b.vu += b.spin * dt;
      b.spin *= Math.pow(0.35, dt);

      // 네트 통과 판정
      if ((pv - NET_V) * (b.v - NET_V) < 0) {
        var k = (NET_V - pv) / (b.v - pv);
        var hAt = ph + (b.h - ph) * k;
        var uAt = pu + (b.u - pu) * k;
        if (hAt < NET_H && Math.abs(uAt) < 1.05) { netHit(b.last); return; }
      }

      // 바운드
      if (b.h <= 0 && b.vh < 0) {
        b.h = 0;
        var onTable = Math.abs(b.u) <= 1.0 && b.v >= 0 && b.v <= 1.0;
        var pt = proj(b.u, b.v, 0);
        if (!onTable) {
          spark(pt.x, pt.base, 8, '#ff7f9f', 160);
          outBall(b);
          return;
        }
        b.bounces++;
        b.vh = -b.vh * 0.74;
        b.vv *= 0.955;
        b.vh = Math.max(b.vh, 0.35);
        spark(pt.x, pt.base, 7, b.bounces === 1 ? '#9ff6ff' : '#ffd166', 150);
        ring(pt.x, pt.base, 3, 26, b.bounces === 1 ? '#9ff6ff' : '#ffd166', 0.3);
        S('tick');
        if (b.bounces >= 2) { pointTo(b.last === 'p' ? 'p' : 'a', '두 번 바운드'); return; }
        // 유효 바운드 → 상대가 칠 수 있음
        if (b.v > NET_V) { G.pReach = 1.1; G.pHitV = b.v; }
        else { G.aiCool = Math.max(0.05, G.aiCool); }
      }

      // 코트 밖으로 이동
      if (b.v > 1.16 || b.v < -0.16 || Math.abs(b.u) > 1.5) { outBall(b); return; }
      if (b.h < -0.4) { outBall(b); return; }

      // 트레일
      var pp = proj(b.u, b.v, b.h);
      b.trail.push({ x: pp.x, y: pp.y, s: pp.s });
      if (b.trail.length > 9) b.trail.shift();
    }

    function outBall(b) {
      if (!b.live) return;
      b.live = false;
      var pp = proj(clamp(b.u, -1, 1), clamp(b.v, 0, 1), 0);
      spark(pp.x, pp.base, 6, '#ff7f9f', 140);
      if (b.bounces >= 1) {
        // 상대 코트에 유효 바운드 후 리턴 실패 → 친 쪽 득점
        pointTo(b.last === 'p' ? 'p' : 'a', '리턴 실패');
      } else {
        pointTo(b.last === 'p' ? 'a' : 'p', '아웃');
      }
    }

    function netHit(last) {
      var b = G.ball;
      if (!b.live) return;
      b.live = false;
      var pp = proj(b.u, NET_V, Math.max(0, b.h));
      spark(pp.x, pp.y, 14, '#ff9ff0', 240);
      ring(pp.x, pp.y, 4, 44, '#ff9ff0', 0.4);
      S('smash', 0);
      pointTo(last === 'p' ? 'a' : 'p', '네트');
    }

    function pointTo(who, why) {
      if (G.phase !== 'play' || G.over) return;
      G.live = false;
      G.serving = false;
      G.lastPoint = { who: who, why: why, at: +T.toFixed(2) };
      if (who === 'p') { G.p++; if (why === '아웃' || why === '네트') { } }
      else { G.a++; if (why === '아웃' || why === '네트') G.errors++; }
      G.history.push(who);
      if (G.rally > 0) {
        if (G.rally > G.maxRally) G.maxRally = G.rally;
      }
      G.points = G.p * 100 + G.maxRally * 40 + G.smashes * 60 + G.perfects * 20;
      G.rally = 0; G.feverOn = false; G.fever = 0;
      setServer();
      var main = who === 'p' ? 'POINT! ' + why : '실점 · ' + why;
      msg(who === 'p' ? '➕ ' + why : '➖ ' + why, G.p + ' : ' + G.a, who === 'p' ? '#5affc8' : '#ff7f9f');
      G.flash = who === 'p' ? 0.4 : 0.2;
      S(who === 'p' ? 'win' : 'lose');
      if (checkEnd()) return;
      serve(false);
    }

    function setServer() {
      // 2점마다 서브 교대, 듀스(10-10 이후)에는 1점마다
      var total = G.p + G.a;
      var deuce = G.p >= 10 && G.a >= 10;
      if (deuce) G.server = (total % 2 === 0) ? 'p' : 'a';
      else G.server = (Math.floor(total / 2) % 2 === 0) ? 'p' : 'a';
    }

    function checkEnd() {
      var done = false;
      if (G.p >= 11 || G.a >= 11) {
        if (Math.abs(G.p - G.a) >= 2) done = true;
      }
      if (!done) return false;
      G.over = true;
      G.win = G.p > G.a;
      G.phase = 'over';
      G.overT = 0;
      var score = G.p * 100 + G.maxRally * 40 + G.smashes * 60 + G.perfects * 20 + (G.win ? 600 : 0);
      G.points = score;
      var coins = clamp(Math.round(score / 90) + (G.win ? 4 : 0), 1, 40);
      G.coins = coins;
      try { G.newBest = !!api.setBest(score); } catch (e) { }
      if (coins > 0) { try { api.addCoins(coins, '네온 스매시 탁구 점수'); } catch (e) { } }
      SV.matches++;
      if (G.win) SV.wins++; else SV.losses++;
      SV.best = Math.max(SV.best, score); SV.bestRally = Math.max(SV.bestRally, G.maxRally);
      persist();
      S(G.win ? 'finale' : 'lose');
      return true;
    }

    /* ---------- 타격 ---------- */
    function playerHit(swipeInfo) {
      var b = G.ball;
      if (!b || !b.live || G.phase !== 'play') return false;
      if (b.last === 'p') return false;
      if (b.v < 0.62 || b.v > 1.12) return false;      // 타격 구간
      var pp = proj(b.u, b.v, b.h);
      var dist = Math.hypot(pp.x - swipeInfo.x0, pp.y - swipeInfo.y0);
      var okReach = dist < 300;                        // 어디서 스와이프해도 관대하게
      if (!okReach) return false;

      var sp = swipeInfo.speed;                        // px/s
      var kind = sp > 1250 ? 'smash' : (sp > 620 ? 'drive' : 'loop');
      var dx = swipeInfo.dx;
      var aim = clamp(dx / 120, -1.15, 1.15);
      var timing = (b.v > 0.78 && b.v < 1.02 && b.h < 0.45) ? 'perfect' : (b.v > 0.7 && b.v < 1.06 ? 'good' : 'late');
      var depth = kind === 'smash' ? 0.16 : (kind === 'drive' ? 0.22 : 0.3);
      var tv = depth + rnd(-0.03, 0.03);
      var Tf = (kind === 'smash' ? 0.44 : kind === 'drive' ? 0.68 : 0.84) / (G.feverOn ? 1.12 : 1);
      var tu = clamp(aim * 0.82 + rnd(-0.04, 0.04), -0.88, 0.88);
      if (timing === 'perfect') { tu = clamp(tu * 0.9, -0.8, 0.8); Tf *= 0.92; }

      b.vu = (tu - b.u) / Tf;
      b.vv = (tv - b.v) / Tf;
      b.vh = (0 - b.h + 0.5 * GRAV * Tf * Tf) / Tf;
      b.spin = clamp(-aim * 1.5, -1.7, 1.7) + rnd(-0.12, 0.12);
      b.bounces = 0;
      b.last = 'p';
      b.live = true;
      G.hits++;
      G.rally++;
      if (G.rally > G.maxRally) G.maxRally = G.rally;
      G.pU = clamp(b.u, -1, 1);
      if (kind === 'smash') G.smashes++;
      if (timing === 'perfect') G.perfects++;
      G.fever = clamp(G.rally / 6, 0, 1);
      if (G.rally >= 6 && !G.feverOn) {
        G.feverOn = true; G.fevers++;
        msg('🔥 RALLY FEVER', '연속 랠리 ' + G.rally + ' · 파워 UP', '#ffe45e');
        S('fever');
      }
      var col = kind === 'smash' ? '#ffd166' : (timing === 'perfect' ? '#5affc8' : '#9ff6ff');
      spark(pp.x, pp.y, kind === 'smash' ? 22 : 12, col, kind === 'smash' ? 340 : 220);
      ring(pp.x, pp.y, 4, kind === 'smash' ? 70 : 40, col, 0.4);
      floatTxt(pp.x + rnd(-10, 10), pp.y - 26,
        kind === 'smash' ? 'SMASH!' : (timing === 'perfect' ? 'PERFECT!' : (G.rally > 4 ? 'RALLY ' + G.rally : 'NICE')),
        col, kind === 'smash' ? 24 : 18);
      G.shake = kind === 'smash' ? 9 : 3.4;
      if (kind === 'smash') G.hitStop = 0.06;
      S(kind === 'smash' ? 'smash' : 'hit', kind === 'smash' ? 2 : (timing === 'perfect' ? 'perfect' : 'great'));
      return true;
    }

    function aiHit() {
      var b = G.ball;
      if (!b || !b.live) return;
      var d = DI();
      var reach = 0.46;
      if (Math.abs(b.u - G.aiU) > reach) return;
      if (Math.random() < d.miss) {
        // 헛스윙 연출
        floatTxt(proj(b.u, b.v, b.h).x, proj(b.u, b.v, b.h).y - 20, 'MISS', '#ff7f9f', 16);
        G.aiCool = 0.5;
        return;
      }
      var kind = Math.random() < 0.3 ? 'smash' : (Math.random() < 0.5 ? 'drive' : 'loop');
      var Tv = (kind === 'smash' ? 0.5 : kind === 'drive' ? 0.72 : 0.9) / d.speed;
      var aimBase = G.pU > 0 ? -0.62 : 0.62;
      var tu = clamp(aimBase + rnd(-0.28, 0.28) * (1.2 - d.aim), -0.86, 0.86);
      var tv = rnd(0.7, 0.94);
      var err = d.err * (G.feverOn ? 1.35 : 1);
      b.vu = (tu - b.u) / Tv + rnd(-err, err) * 0.5;
      b.vv = (tv - b.v) / Tv;
      b.vh = (0 - b.h + 0.5 * GRAV * Tv * Tv) / Tv;
      b.spin = rnd(-1.1, 1.1) * d.aim;
      b.bounces = 0;
      b.last = 'a';
      b.live = true;
      G.hits++;
      G.rally++;
      if (G.rally > G.maxRally) G.maxRally = G.rally;
      G.fever = clamp(G.rally / 6, 0, 1);
      var pp = proj(b.u, b.v, b.h);
      spark(pp.x, pp.y, kind === 'smash' ? 16 : 8, kind === 'smash' ? '#ff9ff0' : '#7df0ff', 220);
      ring(pp.x, pp.y, 3, kind === 'smash' ? 52 : 30, '#ff9ff0', 0.35);
      G.shake = Math.max(G.shake, kind === 'smash' ? 6 : 2);
      S(kind === 'smash' ? 'smash' : 'hit', kind === 'smash' ? 1 : 'good');
      if (G.rally >= 6 && !G.feverOn) {
        G.feverOn = true; G.fevers++;
        msg('🔥 RALLY FEVER', '상대도 달아오른다!', '#ffe45e');
        S('fever');
      }
    }

    /* ---------- 업데이트 ---------- */
    function predictLanding() {
      var b = G.ball;
      if (!b || !b.live || b.vh === null) return null;
      var disc = b.vh * b.vh + 2 * GRAV * b.h;
      if (disc < 0) return null;
      var t = (b.vh + Math.sqrt(disc)) / GRAV;
      return { u: b.u + b.vu * t, v: b.v + b.vv * t, t: t };
    }

    function update(dt) {
      T += dt;
      if (G.hitStop > 0) { G.hitStop = Math.max(0, G.hitStop - dt); dt *= 0.25; }
      if (G.phase === 'play') {
        if (G.serving) {
          G.serveT -= dt;
          if (G.serveT <= 0) launchServe();
        } else if (G.ball) {
          stepBall(dt);
          // AI 이동·타격
          var d = DI();
          if (G.ball && G.ball.live && G.ball.last === 'p') {
            var land = predictLanding();
            if (land) {
              G.aiTX = clamp(land.u, -0.95, 0.95);
            }
            G.aiThink -= dt;
            if (G.aiThink <= 0) {
              G.aiThink = d.react;
              G.aiErrX = rnd(-1, 1) * d.err;
            }
            var target = clamp(G.aiTX + G.aiErrX, -1, 1);
            G.aiU += clamp(target - G.aiU, -1, 1) * Math.min(1, dt * (4 + d.speed * 5));
            var b = G.ball;
            if (b.live && b.last === 'p' && b.bounces >= 1 && b.h < 0.72 && b.v < 0.55) {
              G.aiCool -= dt;
              if (G.aiCool <= 0 && Math.abs(b.u - G.aiU) < 0.5) { G.aiCool = 0.22; aiHit(); }
            }
          } else if (G.ball && G.ball.live && G.ball.last === 'a') {
            G.pU += clamp(G.pTX - G.pU, -1, 1) * Math.min(1, dt * 7);
          }
          // 놓친 공
          var bb = G.ball;
          if (bb && bb.live && bb.last === 'a' && bb.bounces >= 1 && bb.v > 1.05) {
            bb.live = false;
            pointTo('a', '놓침');
          }
        }
        if (G.msgT > 0) G.msgT = Math.max(0, G.msgT - dt);
        if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 34);
        if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 3.4);
      }
      if (G.phase === 'over') G.overT += dt;
      // 이펙트
      var i, p;
      for (i = fx.sparks.length - 1; i >= 0; i--) {
        p = fx.sparks[i]; p.t += dt;
        if (p.t >= p.life) { fx.sparks.splice(i, 1); continue; }
        p.vy += 240 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.pow(0.94, dt * 60); p.vy *= Math.pow(0.96, dt * 60);
      }
      for (i = fx.rings.length - 1; i >= 0; i--) { p = fx.rings[i]; p.t += dt; if (p.t >= p.life) fx.rings.splice(i, 1); }
      for (i = fx.floats.length - 1; i >= 0; i--) {
        p = fx.floats[i]; p.t += dt;
        if (p.t >= p.life) fx.floats.splice(i, 1); else p.y -= 40 * dt;
      }
      for (i = swipes.length - 1; i >= 0; i--) { swipes[i].t += dt; if (swipes[i].t > 0.42) swipes.splice(i, 1); }
      if (G.ball && G.ball.trail && !G.ball.live) G.ball.trail.length = 0;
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
    function ballColor() {
      if (G.feverOn) return 'hsl(' + ((T * 220) % 360) + ',100%,66%)';
      return '#fff7b0';
    }

    function drawBG() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#050b1c');
      g.addColorStop(0.55, '#0a0a24');
      g.addColorStop(1, '#080512');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var b1 = ctx.createRadialGradient(CXW(), 300, 20, CXW(), 300, 330);
      b1.addColorStop(0, G.feverOn ? 'rgba(255,86,209,.16)' : 'rgba(62,231,255,.12)');
      b1.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = b1; ctx.fillRect(0, 0, W, H);
      var b2 = ctx.createRadialGradient(90, 620, 10, 90, 620, 260);
      b2.addColorStop(0, 'rgba(155,107,255,.12)');
      b2.addColorStop(1, 'rgba(155,107,255,0)');
      ctx.fillStyle = b2; ctx.fillRect(0, 0, W, H);
      ctx.restore();

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        ctx.globalAlpha = 0.2 + 0.45 * (0.5 + 0.5 * Math.sin(T * s.sp * 2 + s.ph));
        ctx.fillStyle = '#dff3ff';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 관중석 느낌의 점들
      ctx.save();
      ctx.globalAlpha = 0.18;
      for (i = 0; i < 40; i++) {
        var ax = (i * 53.7) % W, ay = 150 + ((i * 37) % 60);
        ctx.fillStyle = i % 3 === 0 ? '#ff56d1' : (i % 3 === 1 ? '#3ee7ff' : '#5affc8');
        ctx.fillRect(ax, ay, 2, 2);
      }
      ctx.restore();
    }
    function CXW() { return TBL.cx; }

    function drawTable() {
      var c1 = proj(-1, 0, 0), c2 = proj(1, 0, 0), c3 = proj(1, 1, 0), c4 = proj(-1, 1, 0);
      // 바깥 글로우
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(c3.x, c3.y); ctx.lineTo(c4.x, c4.y);
      ctx.closePath();
      ctx.shadowColor = G.feverOn ? '#ff56d1' : '#3ee7ff';
      ctx.shadowBlur = 24;
      var tg = ctx.createLinearGradient(0, c1.y, 0, c3.y);
      tg.addColorStop(0, 'rgba(12,44,84,.72)');
      tg.addColorStop(0.5, 'rgba(10,36,72,.8)');
      tg.addColorStop(1, 'rgba(8,26,58,.88)');
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.shadowBlur = 0;

      // 표면 그리드 (가로)
      ctx.strokeStyle = 'rgba(120,220,255,.14)';
      ctx.lineWidth = 1;
      for (var i = 1; i < 10; i++) {
        var v = i / 10;
        var l = proj(-1, v, 0), r2 = proj(1, v, 0);
        ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(r2.x, r2.y); ctx.stroke();
      }
      for (i = 1; i < 6; i++) {
        var u = -1 + i * (2 / 6);
        var aa = proj(u, 0, 0), bb = proj(u, 1, 0);
        ctx.beginPath(); ctx.moveTo(aa.x, aa.y); ctx.lineTo(bb.x, bb.y); ctx.stroke();
      }
      // 센터 라인
      var m0 = proj(0, 0, 0), m1 = proj(0, 1, 0);
      ctx.strokeStyle = 'rgba(200,250,255,.34)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(m0.x, m0.y); ctx.lineTo(m1.x, m1.y); ctx.stroke();
      // 테두리
      ctx.strokeStyle = G.feverOn ? 'hsl(' + ((T * 220) % 360) + ',100%,70%)' : '#3ee7ff';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();

      // 네트
      var nl = proj(-1.04, NET_V, 0), nr = proj(1.04, NET_V, 0);
      var nlt = proj(-1.04, NET_V, NET_H * 1.85), nrt = proj(1.04, NET_V, NET_H * 1.85);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(nl.x, nl.y); ctx.lineTo(nr.x, nr.y);
      ctx.lineTo(nrt.x, nrt.y); ctx.lineTo(nlt.x, nlt.y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(160,220,255,.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(210,245,255,.65)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // 메시
      ctx.clip();
      ctx.strokeStyle = 'rgba(190,235,255,.28)';
      ctx.lineWidth = 0.8;
      for (var k = 0; k <= 22; k++) {
        var xx = nlt.x + (nrt.x - nlt.x) * (k / 22);
        ctx.beginPath();
        ctx.moveTo(nl.x + (nr.x - nl.x) * (k / 22), nl.y);
        ctx.lineTo(xx, nlt.y);
        ctx.stroke();
      }
      for (k = 0; k <= 4; k++) {
        var ya = nl.y + (nlt.y - nl.y) * (k / 4);
        ctx.beginPath(); ctx.moveTo(nl.x, ya); ctx.lineTo(nr.x, ya); ctx.stroke();
      }
      ctx.restore();
      // 상단 테이프
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(nlt.x, nlt.y); ctx.lineTo(nrt.x, nrt.y); ctx.stroke();
      // 포스트
      ctx.fillStyle = '#dff6ff';
      ctx.fillRect(nl.x - 2, nlt.y, 4, nl.y - nlt.y);
      ctx.fillRect(nr.x - 2, nrt.y, 4, nr.y - nrt.y);
    }

    function drawShadow(b) {
      var sh = proj(b.u, b.v, 0);
      var k = clamp(1 - b.h * 1.2, 0.18, 1);
      var rw = (16 + 14 * sh.s) * (0.6 + 0.4 * k);
      ctx.save();
      ctx.globalAlpha = 0.34 * k;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse ? ctx.ellipse(sh.x, sh.base, rw, rw * 0.34, 0, 0, 6.283) : ctx.arc(sh.x, sh.base, rw, 0, 6.283);
      ctx.fill();
      ctx.restore();
    }

    function drawBall() {
      var b = G.ball;
      if (!b) return;
      if (b.live && b.bounces === 0) {
        var land = predictLanding();
        if (land && land.v >= 0 && land.v <= 1 && Math.abs(land.u) < 1.1) {
          var lp = proj(land.u, land.v, 0);
          var pul = 0.7 + 0.3 * Math.sin(T * 8);
          ctx.save();
          ctx.strokeStyle = b.last === 'p' ? 'rgba(255,159,240,' + (0.5 * pul) + ')' : 'rgba(159,246,255,' + (0.55 * pul) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse ? ctx.ellipse(lp.x, lp.base, 20 * lp.s + 8, 7 * lp.s + 3, 0, 0, 6.283) : ctx.arc(lp.x, lp.base, 14 * lp.s, 0, 6.283);
          ctx.stroke();
          ctx.restore();
        }
      }
      drawShadow(b);
      var pp = proj(b.u, b.v, b.h);
      var col = ballColor();
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < b.trail.length; i++) {
        var tr = b.trail[i];
        ctx.globalAlpha = 0.05 + (i / b.trail.length) * 0.24;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(tr.x, tr.y, (2 + 4 * tr.s) * (0.5 + i / b.trail.length * 0.7), 0, 6.283);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      var R = 5 + 7 * pp.s;
      var g = ctx.createRadialGradient(pp.x, pp.y, 1, pp.x, pp.y, R * 4.2);
      g.addColorStop(0, withA(col, 0.95));
      g.addColorStop(0.35, withA(col, 0.35));
      g.addColorStop(1, withA(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(pp.x, pp.y, R * 4.2, 0, 6.283); ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.arc(pp.x, pp.y, R, 0, 6.283);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = withA(col, 0.9);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    function drawPaddles() {
      drawPaddle(G.pU, 1.03, '#3ee7ff', 'YOU', true);
      drawPaddle(G.aiU, -0.03, DIFF[G.diff].accent, 'AI', false);
    }
    function drawPaddle(u, v, col, label, isPlayer) {
      var pp = proj(u, v, 0.2);
      var rw = 26 * pp.s + 12, rh = 30 * pp.s + 12;
      ctx.save();
      ctx.translate(pp.x, pp.y);
      ctx.rotate(isPlayer ? 0 : Math.PI);
      // 자루
      ctx.strokeStyle = 'rgba(220,240,255,.55)';
      ctx.lineWidth = Math.max(2, 5 * pp.s);
      ctx.beginPath(); ctx.moveTo(0, rh * 0.4); ctx.lineTo(0, rh * 1.15); ctx.stroke();
      // 라켓
      ctx.beginPath();
      ctx.ellipse ? ctx.ellipse(0, 0, rw * 0.6, rh * 0.62, 0, 0, 6.283) : ctx.arc(0, 0, rw * 0.6, 0, 6.283);
      var g = ctx.createRadialGradient(-rw * 0.2, -rh * 0.2, 2, 0, 0, rw);
      g.addColorStop(0, withA(col, 0.55));
      g.addColorStop(1, withA(col, 0.12));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.restore();
      // 라벨
      ctx.globalAlpha = 0.55;
      txt(label, pp.x, pp.y + (isPlayer ? 34 : -34), 9, col);
      ctx.globalAlpha = 1;
    }

    function drawSwipe() {
      var i, k;
      if (swipe && swipe.path && swipe.path.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (i = 1; i < swipe.path.length; i++) {
          var a = swipe.path[i - 1], b = swipe.path[i];
          ctx.globalAlpha = 0.18 + 0.6 * (i / swipe.path.length);
          ctx.strokeStyle = '#8ff4ff';
          ctx.lineWidth = 2 + 10 * (i / swipe.path.length);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      for (i = 0; i < swipes.length; i++) {
        var s = swipes[i];
        k = 1 - s.t / 0.42;
        ctx.save();
        ctx.globalAlpha = k * 0.7;
        ctx.strokeStyle = s.col;
        ctx.lineWidth = 2 + 6 * k;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x0, s.y0);
        ctx.lineTo(s.x1, s.y1);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawFX() {
      var i, p, k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < fx.sparks.length; i++) {
        p = fx.sparks[i];
        k = 1 - p.t / p.life;
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.4 + k), 0, 6.283); ctx.fill();
      }
      for (i = 0; i < fx.rings.length; i++) {
        p = fx.rings[i];
        k = p.t / p.life;
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.85;
        ctx.strokeStyle = p.col;
        ctx.lineWidth = 2.4 * (1 - k) + 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * k, 0, 6.283); ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      for (i = 0; i < fx.floats.length; i++) {
        p = fx.floats[i];
        k = p.t / p.life;
        ctx.save();
        ctx.globalAlpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
        ctx.font = '900 ' + p.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(3,6,16,.8)';
        ctx.strokeText(p.s, p.x, p.y);
        ctx.fillStyle = p.col;
        ctx.fillText(p.s, p.x, p.y);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawHUD() {
      // 스코어보드
      rr(14, 10, 452, 84, 18);
      var g = ctx.createLinearGradient(0, 10, 0, 94);
      g.addColorStop(0, 'rgba(16,26,50,.9)');
      g.addColorStop(1, 'rgba(9,14,30,.9)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      txt('YOU', 40, 30, 10, '#8fa4cd', 'left');
      txt(String(G.p), 40, 64, 32, G.p >= G.a ? '#f4fbff' : '#c3d2ee', 'left', 900);
      var acc = DIFF[G.diff].accent;
      txt(DIFF[G.diff].emoji + ' ' + DIFF[G.diff].name, W - 100, 30, 10.5, acc, 'right');
      txt(String(G.a), W - 100, 64, 32, G.a > G.p ? '#f4fbff' : '#c3d2ee', 'right', 900);

      var deuce = G.p >= 10 && G.a >= 10;
      txt(deuce ? 'DEUCE' : 'VS', 240, 28, deuce ? 11 : 10, deuce ? '#ffe45e' : '#6f83aa');
      if (G.rally > 0) txt('RALLY ' + G.rally, 240, 62, 15, G.feverOn ? '#ffe45e' : '#9fe9ff');
      else txt('서브 ' + (G.server === 'p' ? 'YOU' : 'AI'), 240, 62, 11, '#7f92b8');

      // 서브 표시
      ctx.beginPath();
      ctx.arc(G.server === 'p' ? 122 : 358, 63, 3.4, 0, 6.283);
      ctx.fillStyle = G.server === 'p' ? '#3ee7ff' : acc;
      ctx.fill();

      // 일시정지
      rr(W - 56, 16, 38, 38, 12);
      ctx.fillStyle = 'rgba(255,255,255,.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.24)';
      ctx.lineWidth = 1;
      ctx.stroke();
      txt('II', W - 37, 35, 13, '#dff3ff');
      btns.push({ x: W - 56, y: 16, w: 38, h: 38, id: 'pause' });

      // 랠리 피버 게이지
      var by = 104, bw = W - 32, bh = 10;
      rr(16, by, bw, bh, 5);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      ctx.fill();
      var fv = G.feverOn ? 1 : clamp(G.rally / 6, 0, 1);
      if (fv > 0) {
        var fg = ctx.createLinearGradient(16, 0, 16 + bw, 0);
        fg.addColorStop(0, '#3ee7ff');
        fg.addColorStop(0.6, '#ff56d1');
        fg.addColorStop(1, '#ffe45e');
        rr(16, by, Math.max(6, bw * fv), bh, 5);
        ctx.fillStyle = fg;
        if (G.feverOn) { ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 12; }
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      txt(G.feverOn ? '🔥 RALLY FEVER ×1.12' : '연속 랠리 ' + G.rally + ' / 6 → FEVER',
        W / 2, by + 26, 10, G.feverOn ? '#ffe45e' : '#6f83aa');
    }

    function drawField() {
      // 하단 스와이프 존
      ctx.save();
      var g = ctx.createLinearGradient(0, 660, 0, H);
      g.addColorStop(0, 'rgba(62,231,255,0)');
      g.addColorStop(1, 'rgba(62,231,255,.07)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 660, W, H - 660);
      ctx.strokeStyle = 'rgba(62,231,255,.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 10]);
      rr(28, 686, W - 56, 118, 18);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      var hint = '↑ 위로 스와이프 = 스매시   ·   ← → 방향 = 커브 코스';
      txt(hint, W / 2, 720, 11, '#7f92b8');
      txt('빠를수록 강한 스매시 · 공이 가까울 때 치면 PERFECT', W / 2, 744, 10, '#5f6f96');
      txt('탭만 해도 안전한 리턴 · 6랠리부터 🔥 FEVER', W / 2, 766, 10, '#4f5f80');
      // 진행 표시
      var need = 6 - G.rally;
      if (G.rally > 0 && !G.feverOn) txt('FEVER까지 ' + need + '랠리', W / 2, 800, 10, '#6f83aa');
      txt('🌟 재우의 게임랜드 v3.7', W / 2, 828, 9, '#3f4d6c');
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
      txt('🏓', W / 2, 118, 40, '#fff');
      ctx.save();
      ctx.shadowColor = 'rgba(62,231,255,.65)';
      ctx.shadowBlur = 20;
      txt('네온 스매시 탁구', W / 2, 168, 28, '#f4fbff', 'center', 900);
      ctx.restore();
      txt('NEON SMASH PING PONG  ·  CURVE SPIN', W / 2, 198, 10, 'rgba(62,231,255,.9)');
      txt('스와이프로 커브를 걸고 11점을 먼저 따내라!', W / 2, 232, 11.5, '#a9bde2');

      txt('AI 난이도', W / 2, 274, 11, '#8fa4cd');
      var order = ['rookie', 'pro', 'master'];
      for (var i = 0; i < 3; i++) {
        var d = DIFF[order[i]];
        var x = 36 + i * 140, y = 292, w = 128, h = 92;
        rr(x, y, w, h, 14);
        var g = ctx.createLinearGradient(x, y, x, y + h);
        g.addColorStop(0, withA(d.accent, 0.24));
        g.addColorStop(1, withA(d.accent, 0.06));
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = withA(d.accent, 0.55);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        txt(d.emoji, x + w / 2, y + 28, 22, '#fff');
        txt(d.name, x + w / 2, y + 54, 15, '#f4fbff');
        txt(i === 0 ? '느긋한 상대' : i === 1 ? '빈틈을 노림' : '코트 지배', x + w / 2, y + 74, 9.5, '#9fb4e8');
        btns.push({ x: x, y: y, w: w, h: h, id: 'start:' + order[i] });
      }

      rr(36, 402, 408, 76, 14);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      var best = Math.max(SV.best, (api.getBest && api.getBest()) || 0);
      txt('🏆 최고 점수', 56, 420, 10, '#8fa4cd', 'left');
      txt(fmt(best), 56, 448, 18, '#f4fbff', 'left', 900);
      txt('전적 ' + SV.wins + '승 ' + SV.losses + '패 · 최장 랠리 ' + SV.bestRally, 424, 420, 10, '#8fa4cd', 'right');
      txt('11점제 · 2점 차 듀스', 424, 448, 12, '#a9bde2', 'right');

      txt('↑ 스와이프 = 리턴 · 빠르게 = 스매시 · 좌우 = 커브', W / 2, 506, 11, '#8496bc');
      txt('공이 가까울 때 치면 PERFECT(파워 ↑) · 6랠리 연속 = 🔥 FEVER', W / 2, 528, 11, '#8496bc');
      txt('네트·아웃 주의! 상대가 못 받으면 득점', W / 2, 550, 10.5, '#6f83aa');
      txt('PC: Space 서브·리턴 · ←→ 커브 · P 일시정지 · R 다시하기', W / 2, 590, 10, '#4f5f80');
      txt('통산 ' + SV.matches + '경기 · v3.7', W / 2, 626, 9.5, '#3f4d6c');
    }

    function drawPause() {
      ctx.fillStyle = 'rgba(4,7,16,.8)';
      ctx.fillRect(0, 0, W, H);
      txt('II', W / 2, 220, 30, '#fff');
      txt('일시정지', W / 2, 280, 30, '#f4fbff', 'center', 900);
      txt(G.p + ' : ' + G.a + '  ·  ' + DIFF[G.diff].name + ' AI  ·  최장 랠리 ' + G.maxRally, W / 2, 318, 12, '#a9bde2');
      bigBtn(60, 366, 360, 62, '계속하기', '', 'resume', '#3ee7ff');
      bigBtn(60, 442, 360, 56, '다시 시작', '', 'restart', '#5affc8');
      bigBtn(60, 512, 360, 56, '허브로', '', 'back', '#ff7f9f');
      txt('스와이프 방향으로 코스를 만들고, 빠른 스와이프는 강한 스매시', W / 2, 610, 10.5, '#8496bc');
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
      var accent = G.win ? '#5affc8' : '#ff7f9f';
      txt(G.win ? '🏆 WINNER' : '💥 DEFEAT', W / 2, 108, 12, withA(accent, 0.9));
      txt(G.win ? '승리!' : '패배', W / 2, 152, 34, '#f4fbff', 'center', 900);
      txt(G.p + ' : ' + G.a, W / 2, 204, 42, accent, 'center', 900);
      txt(DIFF[G.diff].name + ' AI · 11점제', W / 2, 240, 11, '#8fa4cd');

      rr(52, 264, 376, 70, 14);
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.fill();
      ctx.strokeStyle = withA(accent, 0.2);
      ctx.lineWidth = 1;
      ctx.stroke();
      txt('🏆 점수', 74, 286, 10, '#8fa4cd', 'left');
      txt(fmt(G.points), 74, 312, 18, '#f4fbff', 'left', 900);
      txt('🪙 코인', 406, 286, 10, '#8fa4cd', 'right');
      txt('+' + G.coins, 406, 312, 18, '#ffe45e', 'right', 900);
      if (G.newBest) txt('🎉 신기록!', W / 2, 356, 14, '#ffe45e');

      statCell(52, 376, '최장 랠리', G.maxRally + '회');
      statCell(246, 376, '스매시', G.smashes + '회');
      statCell(52, 440, 'PERFECT 타이밍', G.perfects + '회');
      statCell(246, 440, 'FEVER 발동', G.fevers + '회');

      txt('득점 ' + G.p + ' · 실점 ' + G.a + ' · 총 타구 ' + G.hits, W / 2, 522, 10.5, '#8496bc');
      if (G.overT > 0.4) {
        bigBtn(60, 548, 360, 62, '다시하기', '', 'restart', '#3ee7ff');
        bigBtn(60, 622, 360, 54, '허브로', '', 'back', '#ff7f9f');
      }
      txt('최고 점수 ' + fmt(Math.max(SV.best, G.points)) + ' · 통산 ' + SV.wins + '승 ' + SV.losses + '패', W / 2, 706, 10, '#5f6f96');
    }

    function drawMsg() {
      if (G.msgT <= 0) return;
      var k = 1 - G.msgT / 1.25;
      var sc = k < 0.14 ? 0.7 + (k / 0.14) * 0.4 : 1;
      var al = G.msgT < 0.35 ? G.msgT / 0.35 : 1;
      ctx.save();
      ctx.globalAlpha = al;
      ctx.translate(W / 2, 200 - k * 14);
      ctx.scale(sc, sc);
      ctx.shadowColor = G.msgCol;
      ctx.shadowBlur = 16;
      ctx.font = '900 24px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(3,6,16,.85)';
      ctx.strokeText(G.msg, 0, 0);
      ctx.fillStyle = G.msgCol;
      ctx.fillText(G.msg, 0, 0);
      if (G.msgSub) {
        ctx.font = '800 12px ' + FONT;
        ctx.lineWidth = 4;
        ctx.strokeText(G.msgSub, 0, 22);
        ctx.fillStyle = 'rgba(235,245,255,.95)';
        ctx.fillText(G.msgSub, 0, 22);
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
      drawTable();
      drawPaddles();
      drawBall();
      drawFX();
      drawSwipe();
      ctx.restore();
      if (G.flash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,' + G.flash * 0.35 + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (G.phase !== 'ready' && G.phase !== 'over') {
        drawHUD();
        drawField();
        drawMsg();
      }
      if (G.phase === 'ready') drawReady();
      else if (G.phase === 'pause') drawPause();
      else if (G.phase === 'over') drawOver();
      if (G.feverOn && G.phase === 'play') {
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.3 * Math.sin(T * 7);
        var fg = ctx.createLinearGradient(0, 0, W, H);
        for (var i = 0; i <= 6; i++) fg.addColorStop(i / 6, 'hsl(' + ((T * 200 + i * 60) % 360) + ',100%,65%)');
        ctx.strokeStyle = fg;
        ctx.lineWidth = 4;
        rr(3, 3, W - 6, H - 6, 16);
        ctx.stroke();
        ctx.restore();
      }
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
      if (id === 'restart') { startMatch(G.diff); return; }
      if (id === 'back') { try { api.back(); } catch (e) { } return; }
      if (id.indexOf('start:') === 0) { startMatch(id.slice(6)); return; }
    }

    function onDown(e) {
      if (e.cancelable) e.preventDefault();
      var pt = toGame(e);
      var id = hitBtn(pt);
      if (id) { doAction(id); return; }
      if (G.phase !== 'play') return;
      G.pTX = clamp((pt.x - TBL.cx) / TBL.nearHalf, -1, 1);
      swipe = {
        x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y,
        t0: performance.now(), pid: e.pointerId, path: [pt],
        samples: [{ x: pt.x, y: pt.y, t: performance.now() }]
      };
      if (e.pointerId !== undefined) { try { cv.setPointerCapture(e.pointerId); } catch (er) { } }
    }
    function onMove(e) {
      if (!swipe || swipe.pid !== e.pointerId) return;
      if (e.cancelable) e.preventDefault();
      var pt = toGame(e);
      G.pTX = clamp((pt.x - TBL.cx) / TBL.nearHalf, -1, 1);
      swipe.x1 = pt.x; swipe.y1 = pt.y;
      swipe.samples.push({ x: pt.x, y: pt.y, t: performance.now() });
      if (swipe.samples.length > 6) swipe.samples.shift();
      swipe.path.push(pt);
      if (swipe.path.length > 16) swipe.path.shift();
    }
    function onUp(e) {
      if (!swipe || swipe.pid !== e.pointerId) return;
      var s = swipe;
      swipe = null;
      if (G.phase !== 'play') return;
      var dx = s.x1 - s.x0, dy = s.y1 - s.y0;
      var dtms = Math.max(30, performance.now() - s.t0);
      var speed = 0;
      if (s.samples.length >= 2) {
        var a = s.samples[0], b = s.samples[s.samples.length - 1];
        var tt = Math.max(0.05, (b.t - a.t) / 1000);
        speed = Math.hypot(b.x - a.x, b.y - a.y) / tt;
      }
      var isTap = Math.abs(dx) < 20 && Math.abs(dy) < 20 && dtms < 460;
      if (dy < -12 || isTap) {
        var info = { x0: s.x0, y0: s.y0, dx: isTap ? 0 : dx, dy: dy, speed: isTap ? 520 : speed };
        var ok = playerHit(info);
        G.lastSwipe = { dx: Math.round(dx), dy: Math.round(dy), speed: Math.round(speed), tap: isTap, ok: ok, bv: G.ball ? +G.ball.v.toFixed(2) : -1, bh: G.ball ? +G.ball.h.toFixed(2) : -1, last: G.ball ? G.ball.last : null, live: G.ball ? !!G.ball.live : false };
        swipes.push({ x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, t: 0, col: ok ? '#8ff4ff' : 'rgba(140,170,220,.55)' });
      }
    }
    function typing(e) {
      var t = e.target;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    }
    var keyAim = 0;
    function keyboardHit(aim) {
      if (G.phase !== 'play') return;
      var b = G.ball;
      if (!b) return;
      var pp = proj(b.u, b.v, b.h);
      playerHit({ x0: pp.x, y0: pp.y, dx: aim * 120, dy: -120, speed: 900 });
    }
    function onKey(e) {
      if (typing(e)) return;
      var k = e.key;
      if (k === ' ') {
        e.preventDefault();
        if (G.phase === 'ready') startMatch('pro');
        else if (G.phase === 'over' && G.overT > 0.4) startMatch(G.diff);
        else if (G.phase === 'pause') G.phase = 'play';
        else if (G.phase === 'play') { if (G.serving) { G.serveT = Math.min(G.serveT, 0.01); } else keyboardHit(keyAim); }
        return;
      }
      if (k === 'ArrowLeft') { keyAim = -1; return; }
      if (k === 'ArrowRight') { keyAim = 1; return; }
      if (k === 'ArrowUp') { keyAim = 0; return; }
      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (G.phase === 'play') G.phase = 'pause';
        else if (G.phase === 'pause') G.phase = 'play';
        return;
      }
      if (k === 'r' || k === 'R') { if (G.phase !== 'ready') startMatch(G.diff); }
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
      update(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVis);

    resetMatch('pro');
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
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', resize);
        document.removeEventListener('visibilitychange', onVis);
        fx.sparks.length = 0; fx.rings.length = 0; fx.floats.length = 0; fx.trails.length = 0;
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function () { if (G.phase === 'play') G.phase = 'pause'; },
      resume: function () { if (G.phase === 'pause') G.phase = 'play'; },
      resize: resize,
      __qa: {
        state: function () {
          return {
            phase: G.phase, diff: G.diff, p: G.p, a: G.a, server: G.server,
            rally: G.rally, maxRally: G.maxRally, hits: G.hits, smashes: G.smashes, perfects: G.perfects,
            fever: G.feverOn, feverGauge: +G.fever.toFixed(2),
            serving: G.serving, live: !!(G.ball && G.ball.live),
            ball: G.ball ? { u: +G.ball.u.toFixed(3), v: +G.ball.v.toFixed(3), h: +G.ball.h.toFixed(3), last: G.ball.last, bounces: G.ball.bounces } : null,
            aiU: +G.aiU.toFixed(2), pU: +G.pU.toFixed(2),
            points: G.points, coins: G.coins, newBest: G.newBest, overT: +G.overT.toFixed(2),
            lastPoint: G.lastPoint || null, msg: G.msg, swipe: G.lastSwipe || null,
            best: (api.getBest && api.getBest()) || 0, saved: { wins: SV.wins, losses: SV.losses, best: SV.best, bestRally: SV.bestRally }
          };
        },
        start: function (diff) { startMatch(diff || 'pro'); return true; },
        serveNow: function () { G.serveT = 0.001; return true; },
        hit: function (aim, speed) {
          var b = G.ball;
          if (!b) return false;
          var pp = proj(b.u, b.v, b.h);
          return playerHit({ x0: pp.x, y0: pp.y, dx: (aim || 0) * 120, dy: -120, speed: speed || 900 });
        },
        tapHit: function () {
          var b = G.ball; if (!b) return false;
          var pp = proj(b.u, b.v, b.h);
          return playerHit({ x0: pp.x, y0: pp.y, dx: 0, dy: 0, speed: 520 });
        },
        aiHitNow: function () { aiHit(); return true; },
        setBall: function (u, v, h, vu, vv, vh, last) {
          if (!G.ball) G.ball = { u: 0, v: 0.8, h: 0.2, vu: 0, vv: 0, vh: 0, spin: 0, bounces: 0, last: null, trail: [], live: true };
          G.ball.u = u; G.ball.v = v; G.ball.h = h;
          G.ball.vu = vu || 0; G.ball.vv = vv || 0; G.ball.vh = vh || 0;
          G.ball.last = last || 'a';
          G.ball.bounces = 0;
          G.ball.live = true;
          G.ball.trail = [];
          G.live = true; G.serving = false;
          return true;
        },
        setScore: function (p, a) { G.p = p; G.a = a; return true; },
        setRally: function (n) { G.rally = n; if (n > G.maxRally) G.maxRally = n; if (n >= 6) G.feverOn = true; G.fever = clamp(n / 6, 0, 1); return true; },
        tick: function (sec) {
          var steps = Math.max(1, Math.ceil((sec || 0.016) / 0.016));
          for (var i = 0; i < steps; i++) update((sec || 0.016) / steps);
        },
        project: function (u, v, h) { var p = proj(u, v, h); return { x: +p.x.toFixed(1), y: +p.y.toFixed(1), s: +p.s.toFixed(2) }; },
        pause: function () { if (G.phase === 'play') G.phase = 'pause'; return G.phase; },
        resume: function () { if (G.phase === 'pause') G.phase = 'play'; return G.phase; },
        forceEnd: function () {
          G.over = true; G.win = G.p >= G.a; G.phase = 'over'; G.overT = 0;
          var score = G.p * 100 + G.maxRally * 40 + G.smashes * 60 + G.perfects * 20 + (G.win ? 600 : 0);
          G.points = score;
          G.coins = clamp(Math.round(score / 90) + (G.win ? 4 : 0), 1, 40);
          try { G.newBest = !!api.setBest(score); } catch (e) { }
          try { api.addCoins(G.coins, '네온 스매시 탁구 점수'); } catch (e) { }
          return G.phase;
        },
        buttons: function () { return btns.map(function (b) { return { id: b.id, x: b.x, y: b.y, w: b.w, h: b.h }; }); }
      }
    };
  }

  GL.register({
    id: 'table-tennis',
    title: '네온 스매시 탁구',
    icon: '🏓',
    emoji: '🏓',
    genre: '스포츠',
    badge: '스포츠',
    isNew: false,
    accent: '#3ee7ff',
    desc: '원근 네온 탁구대 · 스와이프 커브 스핀·스매시 · 바운드/네트 물리 · AI 3단계 · 11점제 듀스 · 랠리 피버',
    keywords: '탁구 핑퐁 스포츠 스매시 커브 스핀 AI 11점 듀스 랠리 피버 네온 table tennis pingpong',
    best: function (v) { return fmt(v) + '점'; },
    preview: function (ctx, w, h, t) { createPreview(ctx, w, h, t); },
    create: function (root, api) { return mount(root, api); }
  });
})();
