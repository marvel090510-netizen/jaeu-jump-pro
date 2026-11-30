/* 🏔️ 네온 타워 클라임 v3.6 — 원작: 말동무의 친구 (GameLand.register 규격)
   자동 점프로 끝없이 올라가는 네온 타워.
   v3.6 대개편: 고도별 3테마(성층권→우주→네온 오로라) 다층 패럴랙스 · 캐릭터 잔상 트레일 ·
   착지 먼지/충격파 · PERFECT 콤보 ×N 테두리 글로우 · 신규 아이템(🚀🧲🛡️) ·
   드론 예고 레이저·패턴 다양화 · 레이어드 신스 효과음. */
(function () {
  'use strict';
  var W = 480, H = 854;
  var STORE = 'jaeu.gameland.towerclimb.v1';

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* 고도 구간: 0 성층권 · 1 우주 · 2 네온 오로라 */
  var ZONE_A = 2200, ZONE_B = 5400, ZONE_FADE = 620;
  function zoneMix(h) {
    // 반환: {a:0..1 성층권, b:0..1 우주, c:0..1 오로라}
    var t1 = clamp((h - (ZONE_A - ZONE_FADE)) / (ZONE_FADE * 2), 0, 1);
    var t2 = clamp((h - (ZONE_B - ZONE_FADE)) / (ZONE_FADE * 2), 0, 1);
    return { a: 1 - t1, b: t1 * (1 - t2), c: t1 * t2 };
  }

  /* 테마 배경 그라디언트 (캔버스 크기 변할 때 다시 생성) */
  function makeGrads(ctx) {
    var g1 = ctx.createLinearGradient(0, 0, 0, H);
    g1.addColorStop(0, '#0a1230'); g1.addColorStop(0.52, '#12224f'); g1.addColorStop(1, '#284a86');
    var g2 = ctx.createLinearGradient(0, 0, 0, H);
    g2.addColorStop(0, '#05060f'); g2.addColorStop(0.5, '#120a2c'); g2.addColorStop(1, '#251048');
    var g3 = ctx.createLinearGradient(0, 0, 0, H);
    g3.addColorStop(0, '#04121b'); g3.addColorStop(0.46, '#0a2a3a'); g3.addColorStop(1, '#2a0b34');
    return { strato: g1, space: g2, aurora: g3 };
  }

  GameLand.register({
    id: 'tower-climb',
    title: '네온 타워 클라임',
    icon: '🏔️',
    genre: 'action',
    accent: '#7cf3ff',
    desc: '자동 점프로 끝없이 오르는 네온 타워 · 고도별 3테마 · 제트팩·자석·방어막 · PERFECT 콤보 · 드론 레이저',
    keywords: '타워 클라임 점프 오르기 두들점프 무한 발판 스프링 드론 네온 제트팩 자석 방어막 오로라 우주 말동무의 친구',
    best: function (v) { return v + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: function (ctx, w, h, t) {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a1230'); g.addColorStop(0.6, '#1a1550'); g.addColorStop(1, '#2a0b34');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 오로라 리본
      for (var r = 0; r < 2; r++) {
        ctx.beginPath();
        for (var x = 0; x <= w; x += 12) {
          var y = h * (0.2 + r * 0.18) + Math.sin((x / w) * 5 + t / 700 + r * 2) * h * 0.06;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = r ? 'rgba(124,255,214,.5)' : 'rgba(140,150,255,.5)';
        ctx.lineWidth = 6; ctx.stroke();
      }
      var i, ph = (t / 900) % 1;
      for (i = 0; i < 5; i++) {
        var py = ((i * h / 4) + ph * h / 4) % h;
        var px = (i * 53 + 20) % (w - 40);
        ctx.fillStyle = '#7cf3ff'; ctx.shadowColor = '#7cf3ff'; ctx.shadowBlur = 8;
        ctx.fillRect(px, py, 36, 6);
      }
      ctx.shadowBlur = 0;
      var by = h * 0.55 - Math.abs(Math.sin(t / 400)) * h * 0.25;
      // 잔상
      for (i = 3; i >= 1; i--) {
        ctx.globalAlpha = 0.12 * (4 - i);
        ctx.fillStyle = '#7cf3ff';
        ctx.fillRect(w / 2 - 9, by + i * 7, 18, 18);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffe45e'; ctx.fillRect(w / 2 - 9, by - 18, 18, 18);
      ctx.fillStyle = '#05081a'; ctx.fillRect(w / 2 - 5, by - 13, 3, 4); ctx.fillRect(w / 2 + 2, by - 13, 3, 4);
    },
    create: function (root, api) {
      var wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;width:100%;height:100%;min-height:320px;display:flex;align-items:center;justify-content:center;background:#05081a;touch-action:none;overflow:hidden;';
      var cv = document.createElement('canvas');
      cv.style.cssText = 'display:block;touch-action:none;image-rendering:auto;';
      wrap.appendChild(cv);
      root.appendChild(wrap);
      var ctx = cv.getContext('2d');
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var scale = 1;
      var grads = makeGrads(ctx);

      function S(n) {
        try {
          if (!api || !api.sfx) return;
          if (typeof api.sfx === 'function') api.sfx(n);
          else if (typeof api.sfx[n] === 'function') api.sfx[n]();
        } catch (e) {}
      }
      function Sd(fn, arg) { try { if (api && api.sfx && typeof api.sfx[fn] === 'function') api.sfx[fn](arg); } catch (e) {} }

      function resize() {
        var cw = root.clientWidth || wrap.clientWidth || W;
        var ch = root.clientHeight || wrap.clientHeight || H;
        scale = Math.min(cw / W, ch / H);
        if (!(scale > 0)) scale = 1;
        cv.style.width = Math.floor(W * scale) + 'px';
        cv.style.height = Math.floor(H * scale) + 'px';
        cv.width = Math.floor(W * scale * dpr);
        cv.height = Math.floor(H * scale * dpr);
        ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
        grads = makeGrads(ctx);
      }

      var save = { plays: 0, bestH: 0, stars: 0, items: 0 };
      try { var raw = localStorage.getItem(STORE); if (raw) save = Object.assign(save, JSON.parse(raw)); } catch (e) {}
      function persist() { try { localStorage.setItem(STORE, JSON.stringify(save)); } catch (e) {} }

      var mode = 'ready'; // ready | play | pause | over
      var P, plats, stars, coins, powers, drones, beams, pts, rings, trail;
      var camY, topY, heightMax, score, bonus, combo, maxCombo, starsGot, coinGot, itemsGot;
      var shake, tNow, overTimer, overCoins, lastPlat, newBest, flashT, shieldT, magnetT, jetT, invT;
      var keys = { l: false, r: false };
      var pointer = { down: false, x: W / 2 };
      var raf = 0, last = 0, destroyed = false;

      // 배경 레이어
      var farStars = [], midStars = [], clouds = [], planets = [], spires = [], auroraPh = 0, nebSprite = null;
      for (var i = 0; i < 70; i++) farStars.push({ x: Math.random() * W, y: Math.random() * (H + 300), s: Math.random() < 0.22 ? 2 : 1, z: 0.08 + Math.random() * 0.1, tw: Math.random() * 6.28 });
      for (i = 0; i < 40; i++) midStars.push({ x: Math.random() * W, y: Math.random() * (H + 300), s: 1 + Math.random() * 1.6, z: 0.22 + Math.random() * 0.16, tw: Math.random() * 6.28, col: Math.random() < 0.3 ? '#a9d4ff' : '#ffffff' });
      for (i = 0; i < 14; i++) clouds.push({ x: rnd(-60, W + 60), y: i * 220 + rnd(-60, 60), w: rnd(90, 210), h: rnd(20, 40), a: rnd(0.08, 0.2), sp: rnd(4, 16) });
      for (i = 0; i < 7; i++) planets.push({ x: rnd(40, W - 40), y: -80 - i * 240 + rnd(-60, 60), r: rnd(20, 46), col: ['#5f8fff', '#c58fff', '#ff8f6b', '#5fff9f', '#3ee7ff', '#ffd166', '#ff9fd0'][i], ring: Math.random() < 0.5 });
      for (i = 0; i < 10; i++) spires.push({ x: rnd(0, W), y: i * 320 + rnd(-80, 80), w: rnd(10, 26), h: rnd(90, 220), hue: Math.random() });

      function diff() { return clamp(heightMax / 7000, 0, 1); }

      function reset() {
        P = { x: W / 2, y: 780, vx: 0, vy: -800, face: 1, sq: 0 };
        plats = []; stars = []; coins = []; powers = []; drones = []; beams = []; pts = []; rings = []; trail = [];
        camY = 0; topY = 780; heightMax = 0; score = 0; bonus = 0; combo = 0; maxCombo = 0;
        starsGot = 0; coinGot = 0; itemsGot = 0; shake = 0; tNow = 0; lastPlat = null; newBest = false;
        flashT = 0; shieldT = 0; magnetT = 0; jetT = 0; invT = 0;
        plats.push({ x: W / 2 - 50, y: 780, w: 100, type: 'normal', dir: 0, ox: W / 2 - 50, broken: false, fall: 0, spring: false, spd: 60, hitT: 0, glow: 0 });
        fill();
      }

      function fill() {
        while (topY > camY - 340) {
          var d = diff();
          var gap = 62 + d * 62 + Math.random() * 34;
          topY -= gap;
          var w = 86 - d * 20;
          var x = rnd(10, W - w - 10);
          var r = Math.random();
          var type = 'normal';
          var prev = plats[plats.length - 1];
          if (r < 0.09 + 0.2 * d) type = 'move';
          else if (r < 0.19 + 0.38 * d) type = 'crumble';
          if (prev && prev.type === 'crumble' && type === 'crumble') type = 'normal';
          var p = {
            x: x, y: topY, w: w, type: type, dir: Math.random() < 0.5 ? -1 : 1,
            ox: x, broken: false, fall: 0, spring: false, spd: rnd(46, 78 + d * 64), hitT: 0, glow: 0
          };
          if (type === 'normal' && Math.random() < 0.09) p.spring = true;
          plats.push(p);
          var roll = Math.random();
          if (roll < 0.2) stars.push({ x: x + w / 2, y: topY - rnd(34, 70), got: false, ph: Math.random() * 6 });
          else if (roll < 0.28) coins.push({ x: x + w / 2, y: topY - rnd(30, 64), got: false, ph: Math.random() * 6, vx: 0, vy: 0 });
          // 파워업: 높은 곳일수록 조금 더 자주
          if (Math.random() < 0.055 + 0.03 * d) {
            var kinds = ['jet', 'magnet', 'shield'];
            var k = kinds[Math.floor(Math.random() * 3)];
            powers.push({ x: x + w / 2, y: topY - rnd(44, 76), kind: k, got: false, ph: Math.random() * 6 });
          }
          if (heightMax > 900 && Math.random() < 0.045 + 0.075 * d) {
            var kind = Math.random() < 0.42 ? 'laser' : (Math.random() < 0.5 ? 'dive' : 'patrol');
            drones.push({
              kind: kind, x: rnd(50, W - 50), y: topY - rnd(56, 104),
              base: rnd(120, W - 120), amp: rnd(54, 130), ph: Math.random() * 6.28,
              vy: 0, dead: false, warn: 0, fireT: rnd(0.8, 2.2), charge: 0, hit: 0, dir: 1
            });
          }
        }
      }

      function spawnTrail() {
        trail.push({ x: P.x, y: P.y, life: 0.34, t: 0, face: P.face, sq: P.sq });
        if (trail.length > 26) trail.shift();
      }
      function burst(x, y, col, n, sp, opt) {
        opt = opt || {};
        for (var i = 0; i < n; i++) {
          var a = opt.up ? rnd(-Math.PI * 0.92, -Math.PI * 0.08) : Math.random() * 6.283;
          var v = rnd(30, sp || 160);
          pts.push({
            x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (opt.up ? 20 : 30),
            life: 0.42 + Math.random() * 0.45, t: 0, col: col,
            sz: opt.sz || 4, grav: opt.grav == null ? 300 : opt.grav, spark: !!opt.spark
          });
        }
      }
      function ring(x, y, col, r0, r1) {
        rings.push({ x: x, y: y, col: col, r0: r0, r1: r1, t: 0, life: 0.42 });
      }

      function startGame() {
        reset();
        mode = 'play';
        save.plays++; persist();
        try { api.addPlay(); } catch (e) {}
        api.sfx.unlock ? api.sfx.unlock() : null;
        S('power');
      }

      function gameOver() {
        if (mode === 'over') return;
        mode = 'over';
        Sd('boom', true);
        shake = 0.55;
        score = Math.floor(heightMax / 10) + bonus;
        var prevBest = 0;
        try { prevBest = api.getBest() || 0; } catch (e) {}
        newBest = score > prevBest;
        try { api.setBest(score); } catch (e) {}
        save.bestH = Math.max(save.bestH, Math.floor(heightMax / 10));
        save.stars += starsGot;
        save.items += itemsGot;
        persist();
        var cc = clamp(Math.round(score / 55), 1, 40);
        try { api.addCoins(cc, '네온 타워 클라임 점수'); } catch (e) {}
        overCoins = cc;
        overTimer = 0;
      }

      function pauseGame() { if (mode === 'play') mode = 'pause'; }

      function hurt(x, y) {
        if (invT > 0) return false;
        if (shieldT > 0) {
          shieldT = 0;
          invT = 1.1;
          burst(x, y, '#7cf3ff', 20, 240, { spark: true, grav: 60 });
          ring(x, y, '#7cf3ff', 8, 70);
          shake = 0.22;
          Sd('power');
          flashT = 0.2;
          return false;
        }
        burst(x, y, '#ff5f9f', 20, 240, { spark: true });
        gameOver();
        return true;
      }

      // ---------- 업데이트 ----------
      function update(dt) {
        tNow += dt;
        var i, q;
        for (i = pts.length - 1; i >= 0; i--) {
          q = pts[i]; q.t += dt;
          if (q.t > q.life) { pts.splice(i, 1); continue; }
          q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.grav * dt;
          q.vx *= Math.pow(0.98, dt * 60);
        }
        for (i = rings.length - 1; i >= 0; i--) {
          rings[i].t += dt;
          if (rings[i].t > rings[i].life) rings.splice(i, 1);
        }
        for (i = trail.length - 1; i >= 0; i--) {
          trail[i].t += dt;
          if (trail[i].t > trail[i].life) trail.splice(i, 1);
        }
        if (shake > 0) shake = Math.max(0, shake - dt);
        if (flashT > 0) flashT = Math.max(0, flashT - dt);
        if (invT > 0) invT = Math.max(0, invT - dt);
        if (magnetT > 0) magnetT = Math.max(0, magnetT - dt);
        if (jetT > 0) jetT = Math.max(0, jetT - dt);
        if (shieldT > 0) shieldT = Math.max(0, shieldT - dt);
        if (mode === 'over') { overTimer += dt; return; }
        if (mode !== 'play') return;

        // 입력 → 수평 속도
        var tvx = 0;
        if (pointer.down) tvx = clamp((pointer.x - P.x) * 9, -480, 480);
        else if (keys.l && !keys.r) tvx = -380;
        else if (keys.r && !keys.l) tvx = 380;
        P.vx += (tvx - P.vx) * Math.min(1, dt * 14);
        if (Math.abs(P.vx) > 20) P.face = P.vx > 0 ? 1 : -1;
        var oldY = P.y;
        P.x += P.vx * dt;
        if (P.x < -14) P.x = W + 14;
        if (P.x > W + 14) P.x = -14;
        P.vy += (jetT > 0 ? 900 : 1500) * dt;
        if (P.vy > 1100) P.vy = 1100;
        P.y += P.vy * dt;
        P.sq = Math.max(0, P.sq - dt * 4);

        // 제트팩 화염
        if (jetT > 0 && Math.random() < 0.85) {
          pts.push({ x: P.x + rnd(-8, 8), y: P.y + 2, vx: rnd(-40, 40), vy: rnd(160, 340), life: 0.3, t: 0, col: Math.random() < 0.5 ? '#ffd166' : '#ff7a3d', sz: 5, grav: -60, spark: false });
        }

        // 잔상 (속도가 빠를 때만)
        if (Math.abs(P.vx) > 60 || Math.abs(P.vy) > 260) spawnTrail();

        // 발판 이동·착지
        for (var k = 0; k < plats.length; k++) {
          var p = plats[k];
          if (p.hitT > 0) p.hitT = Math.max(0, p.hitT - dt);
          if (p.type === 'move') {
            p.x += p.dir * p.spd * dt;
            if (p.x < 6) { p.x = 6; p.dir = 1; }
            if (p.x + p.w > W - 6) { p.x = W - 6 - p.w; p.dir = -1; }
          }
          if (p.broken) { p.fall += dt; p.y += p.fall * 520 * dt; continue; }
          if (P.vy > 0 && oldY <= p.y + 4 && P.y >= p.y && P.x + 10 > p.x && P.x - 10 < p.x + p.w) {
            P.y = p.y;
            var cx = p.x + p.w / 2;
            var perfect = Math.abs(P.x - cx) < 13;
            p.hitT = 0.28;
            P.sq = 1;
            shake = Math.max(shake, 0.05);
            ring(P.x, p.y, perfect ? '#ffe45e' : 'rgba(124,243,255,.75)', 6, perfect ? 46 : 30);
            burst(P.x, p.y, perfect ? '#ffe45e' : '#cfe9ff', perfect ? 11 : 6, perfect ? 190 : 110, { up: false, grav: 420, sz: 3 });
            if (p.type === 'crumble') {
              p.broken = true; p.fall = 0;
              Sd('stone');
              burst(P.x, p.y, '#ff9f5f', 12, 150);
              P.vy = -700;
              combo = 0;
            } else if (p.spring) {
              P.vy = -1250;
              S('power');
              burst(P.x, p.y, '#ffe45e', 14, 210, { up: true, grav: 300 });
              ring(P.x, p.y, '#ffe45e', 8, 56);
              shake = 0.16;
            } else {
              P.vy = -800;
              if (lastPlat !== p) {
                if (perfect) {
                  combo++;
                  if (combo > maxCombo) maxCombo = combo;
                  bonus += Math.min(combo, 12) * 2;
                  if (combo > 1) {
                    Sd('combo', combo);
                    if (combo % 5 === 0) Sd('power');
                    flashT = 0.24;
                  }
                } else combo = 0;
              }
              S('tick');
            }
            lastPlat = p;
          }
        }
        // 별·코인·파워업
        for (var s = 0; s < stars.length; s++) {
          var st = stars[s];
          if (st.got) continue;
          if (magnetT > 0) magnetPull(st, dt);
          if (Math.abs(st.x - P.x) < 26 && Math.abs(st.y - (P.y - 14)) < 28) {
            st.got = true; starsGot++; bonus += 10;
            Sd('coin');
            burst(st.x, st.y, '#ffe45e', 10, 160, { spark: true, grav: 120 });
          }
        }
        for (var c = 0; c < coins.length; c++) {
          var cn = coins[c];
          if (cn.got) continue;
          if (magnetT > 0) magnetPull(cn, dt);
          if (Math.abs(cn.x - P.x) < 26 && Math.abs(cn.y - (P.y - 14)) < 28) {
            cn.got = true; coinGot++; bonus += 15;
            Sd('coin');
            burst(cn.x, cn.y, '#ffd166', 8, 150, { spark: true, grav: 120 });
          }
        }
        for (var w2 = 0; w2 < powers.length; w2++) {
          var pw = powers[w2];
          if (pw.got) continue;
          if (magnetT > 0 && pw.kind === 'magnet') { /* 자석은 자기 자신은 안 끌림 */ }
          if (Math.abs(pw.x - P.x) < 30 && Math.abs(pw.y - (P.y - 14)) < 32) {
            pw.got = true; itemsGot++;
            if (pw.kind === 'jet') {
              P.vy = -1420; jetT = 1.15;
              burst(pw.x, pw.y, '#ff9f5f', 18, 240, { up: true, grav: 60 });
              Sd('dash'); Sd('power');
              flashT = 0.22;
            } else if (pw.kind === 'magnet') {
              magnetT = 6.5;
              burst(pw.x, pw.y, '#5fff9f', 16, 200, { spark: true, grav: 60 });
              Sd('merge', 6);
            } else {
              shieldT = 1e9; // 방어막: 한 번 맞을 때까지 유지
              burst(pw.x, pw.y, '#7cf3ff', 18, 210, { spark: true, grav: 60 });
              ring(P.x, P.y - 14, '#7cf3ff', 10, 54);
              Sd('place');
            }
          }
        }
        // 드론
        for (var m = 0; m < drones.length; m++) {
          var dr = drones[m];
          if (dr.dead) continue;
          if (dr.hit > 0) dr.hit = Math.max(0, dr.hit - dt);
          if (dr.kind === 'patrol') {
            dr.x = dr.base + Math.sin(tNow * 1.4 + dr.ph) * dr.amp;
          } else if (dr.kind === 'dive') {
            dr.y += (dr.vy || 0) * dt;
            dr.vy = clamp((dr.vy || 0) + 120 * dt, 0, 210);
            dr.x += Math.sin(tNow * 2 + dr.ph) * 34 * dt;
          } else {
            // laser: 좌우로 천천히 이동하며 아래로 조준 레이저를 예고 → 발사
            dr.x = dr.base + Math.sin(tNow * 0.85 + dr.ph) * dr.amp;
            dr.fireT -= dt;
            if (dr.fireT <= 0.95) dr.warn = Math.min(1, dr.warn + dt * 3.4);
            if (dr.fireT <= 0) {
              dr.fireT = rnd(1.7, 2.8);
              dr.warn = 0;
              beams.push({ x: dr.x, y: dr.y + 12, t: 0, life: 0.42, w: 12, hit: false });
              Sd('laser'); Sd('zap');
              shake = Math.max(shake, 0.12);
            }
          }
          if (dr.x < 26) dr.x = 26; if (dr.x > W - 26) dr.x = W - 26;
          if (Math.abs(dr.x - P.x) < 28 && Math.abs(dr.y - (P.y - 14)) < 26) {
            if (P.vy > 150 && (P.y - 14) < dr.y) {
              dr.dead = true; P.vy = -960; bonus += 30;
              Sd('dash'); Sd('kill');
              burst(dr.x, dr.y, '#ff5f9f', 20, 260, { spark: true, grav: 220 });
              ring(dr.x, dr.y, '#ff5f9f', 8, 62);
              shake = 0.2;
            } else {
              if (!hurt(P.x, P.y - 14)) { /* 방어막 소모 */ }
              if (mode === 'over') return;
            }
          }
        }
        // 레이저 빔
        for (var bl = 0; bl < beams.length; bl++) {
          var bm = beams[bl];
          bm.t += dt;
          if (!bm.hit && bm.t > 0.05 && bm.t < 0.3) {
            if (Math.abs(bm.x - P.x) < bm.w / 2 + 12 && P.y > bm.y) {
              bm.hit = true;
              if (!hurt(P.x, P.y - 14)) {
                if (mode === 'over') return;
              }
            }
          }
          if (bm.t > bm.life) beams.splice(bl, 1);
        }
        // 카메라·높이
        if (P.y < camY + H * 0.42) camY = P.y - H * 0.42;
        heightMax = Math.max(heightMax, 780 - P.y);
        score = Math.floor(heightMax / 10) + bonus;
        fill();
        // 정리
        for (var z = plats.length - 1; z >= 0; z--) if (plats[z].y > camY + H + 220) plats.splice(z, 1);
        for (var z2 = stars.length - 1; z2 >= 0; z2--) if (stars[z2].got || stars[z2].y > camY + H + 120) stars.splice(z2, 1);
        for (var z2c = coins.length - 1; z2c >= 0; z2c--) if (coins[z2c].got || coins[z2c].y > camY + H + 120) coins.splice(z2c, 1);
        for (var z2p = powers.length - 1; z2p >= 0; z2p--) if (powers[z2p].got || powers[z2p].y > camY + H + 120) powers.splice(z2p, 1);
        for (var z3 = drones.length - 1; z3 >= 0; z3--) if (drones[z3].dead || drones[z3].y > camY + H + 140) drones.splice(z3, 1);
        if (P.y > camY + H + 40) {
          Sd('lose');
          gameOver();
        }
      }

      function magnetPull(o, dt) {
        var dx = P.x - o.x, dy = (P.y - 14) - o.y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > 190 || d < 1) return;
        var f = (1 - d / 190) * 900;
        o.x += (dx / d) * f * dt;
        o.y += (dy / d) * f * dt;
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
      var btns = [];
      function btn(label, x, y, w, h, id) {
        var g2 = ctx.createLinearGradient(x, y, x, y + h);
        g2.addColorStop(0, 'rgba(58,84,150,.96)'); g2.addColorStop(1, 'rgba(30,46,96,.96)');
        ctx.fillStyle = g2; ctx.strokeStyle = '#7fa8ff'; ctx.lineWidth = 3;
        rr(x, y, w, h, 14); ctx.fill(); ctx.stroke();
        txt(label, x + w / 2, y + h / 2, 22, '#fff');
        btns.push({ x: x, y: y, w: w, h: h, id: id });
      }

      function drawBackground() {
        var hgt = 780 - camY;
        var zm = zoneMix(hgt);
        // 기본 그라디언트 블렌딩
        ctx.globalAlpha = 1; ctx.fillStyle = grads.strato;
        ctx.fillRect(-20, -20, W + 40, H + 40);
        if (zm.b > 0.01) { ctx.globalAlpha = zm.b; ctx.fillStyle = grads.space; ctx.fillRect(-20, -20, W + 40, H + 40); }
        if (zm.c > 0.01) { ctx.globalAlpha = zm.c; ctx.fillStyle = grads.aurora; ctx.fillRect(-20, -20, W + 40, H + 40); }
        ctx.globalAlpha = 1;

        // 성층권: 부드러운 구름 띠
        if (zm.a > 0.02) {
          ctx.globalAlpha = zm.a;
          for (var i = 0; i < clouds.length; i++) {
            var cl = clouds[i];
            var cy = ((cl.y - camY * 0.3) % (H + 400) + H + 400) % (H + 400) - 200;
            var cx2 = ((cl.x + tNow * cl.sp) % (W + 240)) - 120;
            ctx.fillStyle = 'rgba(196,222,255,' + cl.a + ')';
            ctx.beginPath();
            ctx.ellipse(cx2, cy, cl.w * 0.5, cl.h * 0.5, 0, 0, 6.283);
            ctx.ellipse(cx2 + cl.w * 0.22, cy - cl.h * 0.28, cl.w * 0.32, cl.h * 0.44, 0, 0, 6.283);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        // 먼 별 (패럴랙스 0.08)
        for (i = 0; i < farStars.length; i++) {
          var fs = farStars[i];
          var fy = ((fs.y - camY * fs.z) % (H + 300) + H + 300) % (H + 300) - 150;
          ctx.globalAlpha = (0.35 + 0.45 * Math.abs(Math.sin(tNow * 1.6 + fs.tw))) * (0.5 + zm.b * 0.5);
          ctx.fillStyle = '#dceaff';
          ctx.fillRect(fs.x, fy, fs.s, fs.s);
        }
        ctx.globalAlpha = 1;
        // 가까운 별 (패럴랙스 0.24) + 색
        for (i = 0; i < midStars.length; i++) {
          var ms = midStars[i];
          var my = ((ms.y - camY * ms.z) % (H + 300) + H + 300) % (H + 300) - 150;
          var tw2 = 0.45 + 0.55 * Math.abs(Math.sin(tNow * 2.2 + ms.tw));
          ctx.globalAlpha = tw2 * (0.45 + zm.b * 0.55);
          ctx.fillStyle = ms.col;
          ctx.fillRect(ms.x, my, ms.s, ms.s);
          if (ms.s > 2) {
            ctx.globalAlpha = tw2 * 0.18 * (0.4 + zm.b);
            ctx.fillRect(ms.x - 3, my + 1, 8, 1);
            ctx.fillRect(ms.x + 1, my - 3, 1, 8);
          }
        }
        ctx.globalAlpha = 1;
        // 우주: 성운 덩어리 (캐시한 방사형 스프라이트 → 부드러운 가장자리)
        if (zm.b > 0.02) {
          if (!nebSprite) {
            nebSprite = document.createElement('canvas');
            nebSprite.width = nebSprite.height = 128;
            var ng = nebSprite.getContext('2d');
            var nrg = ng.createRadialGradient(64, 64, 2, 64, 64, 64);
            nrg.addColorStop(0, 'rgba(255,255,255,.85)');
            nrg.addColorStop(.45, 'rgba(255,255,255,.35)');
            nrg.addColorStop(1, 'rgba(255,255,255,0)');
            ng.fillStyle = nrg;
            ng.fillRect(0, 0, 128, 128);
          }
          for (i = 0; i < 4; i++) {
            var nbY = ((i * 610 - camY * 0.18) % (H + 700) + H + 700) % (H + 700) - 350;
            var nbX = W * (0.18 + 0.22 * i) + Math.sin(tNow * 0.15 + i) * 30;
            ctx.save();
            ctx.globalAlpha = zm.b * (i % 2 ? 0.3 : 0.22);
            ctx.globalCompositeOperation = 'lighter';
            ctx.translate(nbX, nbY);
            ctx.rotate(0.4 * i);
            ctx.scale((150 + i * 26) / 64, (70 + i * 12) / 64);
            ctx.drawImage(nebSprite, -64, -64);
            ctx.restore();
          }
        }
        // 우주: 행성
        if (zm.b > 0.02) {
          for (i = 0; i < planets.length; i++) {
            var pl = planets[i];
            var py = pl.y - camY * 0.32;
            if (py < -140 || py > H + 140) continue;
            ctx.globalAlpha = zm.b * 0.85;
            ctx.fillStyle = pl.col;
            ctx.beginPath(); ctx.arc(pl.x, py, pl.r, 0, 6.283); ctx.fill();
            ctx.globalAlpha = zm.b * 0.28;
            ctx.fillStyle = '#000';
            ctx.beginPath(); ctx.arc(pl.x + pl.r * 0.35, py + pl.r * 0.2, pl.r * 0.86, 0, 6.283); ctx.fill();
            if (pl.ring) {
              ctx.globalAlpha = zm.b * 0.5;
              ctx.strokeStyle = pl.col; ctx.lineWidth = 3;
              ctx.beginPath(); ctx.ellipse(pl.x, py, pl.r * 1.7, pl.r * 0.42, -0.4, 0, 6.283); ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;
        }
        // 네온 오로라 리본
        if (zm.c > 0.02) {
          auroraPh += 0.008;
          var cols = ['rgba(124,255,214,', 'rgba(150,140,255,', 'rgba(255,150,230,'];
          for (var r2 = 0; r2 < 3; r2++) {
            ctx.globalAlpha = zm.c * (0.16 + r2 * 0.05);
            ctx.strokeStyle = cols[r2] + '0.9)';
            ctx.lineWidth = 26 - r2 * 6;
            ctx.beginPath();
            for (var x3 = -10; x3 <= W + 10; x3 += 14) {
              var yy = H * (0.18 + r2 * 0.14) + Math.sin((x3 / W) * 4.2 + auroraPh * (1.2 + r2 * 0.3) + r2) * 46
                + Math.sin((x3 / W) * 9 + auroraPh * 2.4) * 14;
              if (x3 === -10) ctx.moveTo(x3, yy); else ctx.lineTo(x3, yy);
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        // 근경: 네온 첨탑 (패럴랙스 0.55)
        for (i = 0; i < spires.length; i++) {
          var sp = spires[i];
          var sy = ((sp.y - camY * 0.55) % (H + 500) + H + 500) % (H + 500) - 250;
          if (sy < -260 || sy > H + 260) continue;
          ctx.globalAlpha = 0.1 + 0.12 * (1 - Math.abs(sp.hue - 0.5));
          ctx.fillStyle = 'rgba(96,180,255,.9)';
          ctx.fillRect(sp.x, sy, sp.w, sp.h);
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = '#7cf3ff';
          ctx.fillRect(sp.x, sy, 2, sp.h);
        }
        ctx.globalAlpha = 1;
      }

      function drawPlat(p) {
        var col = p.type === 'move' ? '#ff5f9f' : (p.type === 'crumble' ? '#ff9f5f' : '#7cf3ff');
        var hot = p.hitT > 0 ? p.hitT / 0.28 : 0;
        if (p.broken) {
          ctx.globalAlpha = 0.6;
        }
        // 바디
        var g2 = ctx.createLinearGradient(p.x, p.y, p.x, p.y + 12);
        g2.addColorStop(0, p.type === 'normal' ? 'rgba(124,243,255,.75)' : (p.type === 'move' ? 'rgba(255,95,159,.7)' : 'rgba(255,159,95,.7)'));
        g2.addColorStop(1, 'rgba(10,20,42,.85)');
        ctx.fillStyle = g2;
        ctx.shadowColor = col;
        ctx.shadowBlur = 8 + hot * 16;
        if (p.type === 'crumble' && !p.broken) {
          rr(p.x, p.y, p.w / 2 - 2, 11, 4); ctx.fill();
          rr(p.x + p.w / 2 + 2, p.y, p.w / 2 - 2, 11, 4); ctx.fill();
          ctx.shadowBlur = 0;
          // 금 간 표시
          ctx.strokeStyle = 'rgba(255,240,220,.5)'; ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p.x + 8, p.y + 2); ctx.lineTo(p.x + 12, p.y + 9);
          ctx.moveTo(p.x + p.w - 11, p.y + 2); ctx.lineTo(p.x + p.w - 16, p.y + 9);
          ctx.stroke();
        } else {
          rr(p.x, p.y, p.w, 11, 5); ctx.fill();
          ctx.shadowBlur = 0;
          // 상단 하이라이트
          ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + hot * 0.5) + ')';
          ctx.fillRect(p.x + 5, p.y + 1.5, p.w - 10, 2);
        }
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        if (p.spring) {
          ctx.fillStyle = '#ffe45e'; ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 10;
          ctx.fillRect(p.x + p.w / 2 - 13, p.y - 12, 26, 5);
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#fff6c8';
          ctx.fillRect(p.x + p.w / 2 - 9, p.y - 7, 18, 5);
          ctx.fillStyle = '#ffe45e';
          ctx.fillRect(p.x + p.w / 2 - 4, p.y - 3, 8, 3);
        }
        if (p.type === 'move') {
          // 좌우 화살표
          ctx.fillStyle = 'rgba(255,255,255,.7)';
          var ax = p.x + p.w / 2;
          ctx.beginPath(); ctx.moveTo(ax - 5, p.y + 5.5); ctx.lineTo(ax + 2, p.y + 5.5); ctx.lineTo(ax - 2, p.y + 9); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(ax + 5, p.y + 5.5); ctx.lineTo(ax - 2, p.y + 5.5); ctx.lineTo(ax + 2, p.y + 9); ctx.closePath(); ctx.fill();
        }
      }

      function drawDrone(dr) {
        var col = dr.kind === 'laser' ? '#ffb25f' : '#ff5f9f';
        var hot = dr.hit > 0;
        ctx.save();
        ctx.translate(dr.x, dr.y);
        // 예고 레이저
        if (dr.kind === 'laser' && dr.warn > 0) {
          var a = 0.12 + dr.warn * 0.5;
          ctx.strokeStyle = 'rgba(255,80,80,' + a.toFixed(2) + ')';
          ctx.lineWidth = 1 + dr.warn * 2;
          ctx.setLineDash([7, 7]);
          ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, H + 220); ctx.stroke();
          ctx.setLineDash([]);
          if (dr.warn > 0.9) {
            ctx.strokeStyle = 'rgba(255,60,60,.8)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(0, 0, 26 + Math.sin(tNow * 22) * 3, 0, 6.283); ctx.stroke();
          }
        }
        ctx.shadowColor = col; ctx.shadowBlur = hot ? 20 : 12;
        var g2 = ctx.createLinearGradient(0, -10, 0, 10);
        g2.addColorStop(0, hot ? '#ffffff' : col);
        g2.addColorStop(1, 'rgba(20,8,28,.95)');
        ctx.fillStyle = g2;
        rr(-22, -10, 44, 20, 8); ctx.fill();
        ctx.shadowBlur = 0;
        // 눈
        ctx.fillStyle = '#05081a';
        ctx.fillRect(-10, -4, 6, 6); ctx.fillRect(4, -4, 6, 6);
        ctx.fillStyle = dr.warn > 0.5 ? '#ff4040' : '#7cf3ff';
        ctx.fillRect(-9, -3, 3, 3); ctx.fillRect(5, -3, 3, 3);
        // 프로펠러
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        var spin = Math.sin(tNow * 30 + dr.ph) * 8;
        ctx.fillRect(-28 + spin, -14, 12, 3);
        ctx.fillRect(16 - spin, -14, 12, 3);
        // 종류 표시
        ctx.fillStyle = col;
        if (dr.kind === 'dive') { ctx.beginPath(); ctx.moveTo(-4, 12); ctx.lineTo(4, 12); ctx.lineTo(0, 18); ctx.closePath(); ctx.fill(); }
        else if (dr.kind === 'laser') { ctx.fillRect(-1, 12, 2, 6); }
        ctx.restore();
      }

      function drawPlayer() {
        if (!P) return;
        // 잔상
        for (var i = 0; i < trail.length; i++) {
          var tr = trail[i];
          var k = 1 - tr.t / tr.life;
          ctx.globalAlpha = k * 0.28;
          ctx.fillStyle = '#7cf3ff';
          var sx2 = 1 + tr.sq * 0.2, sy2 = 1 - tr.sq * 0.16;
          ctx.save(); ctx.translate(tr.x, tr.y); ctx.scale(sx2, sy2);
          rr(-12, -26, 24, 24, 6); ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
        var sq = P.sq, sx = 1 + sq * 0.25, sy = 1 - sq * 0.2;
        ctx.save();
        ctx.translate(P.x, P.y);
        if (invT > 0 && Math.floor(tNow * 18) % 2 === 0) ctx.globalAlpha = 0.4;
        ctx.scale(sx, sy);
        // 방어막
        if (shieldT > 0) {
          ctx.globalAlpha = 0.28 + Math.sin(tNow * 5) * 0.06;
          ctx.strokeStyle = '#7cf3ff'; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(0, -14, 26 + Math.sin(tNow * 4) * 2, 0, 6.283); ctx.stroke();
          ctx.fillStyle = 'rgba(124,243,255,.12)';
          ctx.beginPath(); ctx.arc(0, -14, 26, 0, 6.283); ctx.fill();
          ctx.globalAlpha = invT > 0 && Math.floor(tNow * 18) % 2 === 0 ? 0.4 : 1;
        }
        ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 12;
        var pg = ctx.createLinearGradient(0, -30, 0, 0);
        pg.addColorStop(0, '#fff8d0'); pg.addColorStop(1, '#ffc94a');
        ctx.fillStyle = pg;
        rr(-14, -28, 28, 28, 7); ctx.fill(); ctx.shadowBlur = 0;
        // 얼굴
        ctx.fillStyle = '#05081a';
        var ex = P.face > 0 ? 4 : -1;
        ctx.fillRect(-8 + ex, -21, 4, 7); ctx.fillRect(2 + ex, -21, 4, 7);
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.fillRect(-7 + ex, -20, 2, 2); ctx.fillRect(3 + ex, -20, 2, 2);
        ctx.fillStyle = 'rgba(5,8,26,.8)';
        ctx.fillRect(-3 + ex, -12, 7, 2);
        // 제트팩
        if (jetT > 0) {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = '#ff9f5f';
          rr(-20, -22, 6, 16, 3); ctx.fill(); rr(14, -22, 6, 16, 3); ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
        ctx.globalAlpha = 1;
      }

      function drawHud() {
        // 점수
        txt(score + '점', 18, 34, 28, '#eaf2ff', 'left');
        var by = 58;
        if (combo > 1) {
          ctx.shadowColor = '#7cf3ff'; ctx.shadowBlur = 10;
          txt('PERFECT ×' + combo, 18, by + 8, 19, '#7cf3ff', 'left');
          ctx.shadowBlur = 0;
          by += 24;
        }
        if (magnetT > 0) {
          txt('🧲 ' + magnetT.toFixed(1) + 's', 18, by + 8, 15, '#5fff9f', 'left');
        }
        var bestV = 0; try { bestV = api.getBest() || 0; } catch (e) {}
        txt('최고 ' + bestV, W - 78, 34, 16, '#9fb4e8', 'right');
        // 고도
        txt(Math.floor(heightMax / 10) + 'm', W - 78, 56, 15, '#7cf3ff', 'right');
        // 우측 상단 아이템 상태
        var ix = W - 24;
        if (shieldT > 0) { txt('🛡️', ix, 92, 18, '#fff', 'right'); ix -= 26; }
        if (magnetT > 0) { txt('🧲', ix, 92, 18, '#fff', 'right'); ix -= 26; }
        if (jetT > 0) { txt('🚀', ix, 92, 18, '#fff', 'right'); }
        // 일시정지 버튼
        ctx.fillStyle = 'rgba(42,63,122,.9)'; ctx.strokeStyle = '#7fa8ff'; ctx.lineWidth = 2;
        rr(W - 62, 12, 46, 40, 10); ctx.fill(); ctx.stroke();
        txt(mode === 'pause' ? '▶' : '⏸', W - 39, 33, 20, '#fff');
        btns.push({ x: W - 62, y: 12, w: 46, h: 40, id: 'pause' });
      }

      function drawComboBorder() {
        if (combo < 2 && flashT <= 0) return;
        var inten = Math.min(1, combo / 12);
        var fl = flashT > 0 ? flashT / 0.24 : 0;
        var a = Math.max(inten * 0.5 + fl * 0.4, fl * 0.5);
        if (a <= 0.02) return;
        ctx.save();
        // 4방향 네온 글로우
        var cols = ['#7cf3ff', '#5fff9f', '#ffe45e', '#ff5f9f'];
        var c1 = cols[Math.min(3, Math.floor((combo - 1) / 3))] || '#7cf3ff';
        ctx.globalAlpha = Math.min(0.9, a);
        ctx.shadowColor = c1; ctx.shadowBlur = 26;
        ctx.strokeStyle = c1; ctx.lineWidth = 3 + inten * 5;
        var pad = 4 + inten * 4;
        rr(pad, pad, W - pad * 2, H - pad * 2, 18); ctx.stroke();
        ctx.globalAlpha = Math.min(0.35, a * 0.4);
        ctx.lineWidth = 14;
        rr(pad + 6, pad + 6, W - pad * 2 - 12, H - pad * 2 - 12, 16); ctx.stroke();
        ctx.restore();
      }

      function draw() {
        btns = [];
        ctx.save();
        if (shake > 0) ctx.translate(rnd(-1, 1) * shake * 16, rnd(-1, 1) * shake * 16);
        drawBackground();

        ctx.save();
        ctx.translate(0, -camY);
        // 발판
        for (var k = 0; k < plats.length; k++) drawPlat(plats[k]);
        // 별
        for (var s = 0; s < stars.length; s++) {
          var st = stars[s]; if (st.got) continue;
          var by = st.y + Math.sin(tNow * 3 + st.ph) * 4;
          ctx.save(); ctx.translate(st.x, by); ctx.rotate(Math.PI / 4 + tNow * 0.8);
          ctx.fillStyle = '#ffe45e'; ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 14;
          ctx.fillRect(-7, -7, 14, 14);
          ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(-3, -3, 6, 6);
          ctx.restore(); ctx.shadowBlur = 0;
        }
        // 코인
        for (var c = 0; c < coins.length; c++) {
          var cn = coins[c]; if (cn.got) continue;
          var cy = cn.y + Math.sin(tNow * 3.4 + cn.ph) * 4;
          var wob = Math.cos(tNow * 3 + cn.ph);
          ctx.save(); ctx.translate(cn.x, cy); ctx.scale(Math.max(0.35, Math.abs(wob)), 1);
          ctx.fillStyle = '#ffd166'; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.arc(0, 0, 9, 0, 6.283); ctx.fill();
          ctx.fillStyle = '#8a5a00'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('₩', 0, 0.5);
          ctx.restore(); ctx.shadowBlur = 0;
        }
        // 파워업
        for (var w2 = 0; w2 < powers.length; w2++) {
          var pw = powers[w2]; if (pw.got) continue;
          var py2 = pw.y + Math.sin(tNow * 2.4 + pw.ph) * 5;
          var col = pw.kind === 'jet' ? '#ff9f5f' : (pw.kind === 'magnet' ? '#5fff9f' : '#7cf3ff');
          ctx.save(); ctx.translate(pw.x, py2);
          ctx.shadowColor = col; ctx.shadowBlur = 16;
          ctx.strokeStyle = col; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, 16 + Math.sin(tNow * 4 + pw.ph) * 1.6, 0, 6.283); ctx.stroke();
          ctx.globalAlpha = 0.16; ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.283); ctx.fill();
          ctx.globalAlpha = 1;
          ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(pw.kind === 'jet' ? '🚀' : (pw.kind === 'magnet' ? '🧲' : '🛡️'), 0, 1);
          ctx.restore(); ctx.shadowBlur = 0;
        }
        // 드론·빔
        for (var m = 0; m < drones.length; m++) if (!drones[m].dead) drawDrone(drones[m]);
        for (var bl = 0; bl < beams.length; bl++) {
          var bm = beams[bl];
          var life = bm.t / bm.life;
          if (life < 0.12) {
            ctx.strokeStyle = 'rgba(255,70,70,' + (0.9 - life * 6).toFixed(2) + ')';
            ctx.lineWidth = bm.w * 0.5 + 2;
            ctx.beginPath(); ctx.moveTo(bm.x, bm.y); ctx.lineTo(bm.x, bm.y + H + 220); ctx.stroke();
          } else {
            var al = Math.max(0, 1 - life) * 1.2;
            var grad = ctx.createLinearGradient(bm.x - 14, 0, bm.x + 14, 0);
            grad.addColorStop(0, 'rgba(255,40,60,0)');
            grad.addColorStop(0.5, 'rgba(255,90,120,' + Math.min(1, al) + ')');
            grad.addColorStop(1, 'rgba(255,40,60,0)');
            ctx.fillStyle = grad;
            ctx.fillRect(bm.x - 14, bm.y, 28, H + 220);
            ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.8, al) + ')';
            ctx.fillRect(bm.x - 2, bm.y, 4, H + 220);
          }
        }
        // 파티클
        for (var q = 0; q < pts.length; q++) {
          var pt = pts[q];
          var k2 = Math.max(0, 1 - pt.t / pt.life);
          ctx.globalAlpha = k2;
          ctx.fillStyle = pt.col;
          if (pt.spark) {
            ctx.fillRect(pt.x - pt.sz * 0.5, pt.y - pt.sz * 0.5, pt.sz * k2 + 1, pt.sz * k2 + 1);
          } else {
            ctx.fillRect(pt.x - pt.sz / 2, pt.y - pt.sz / 2, pt.sz * k2 + 0.6, pt.sz * k2 + 0.6);
          }
        }
        ctx.globalAlpha = 1;
        // 충격파 링
        for (var r3 = 0; r3 < rings.length; r3++) {
          var rg = rings[r3];
          var rk = rg.t / rg.life;
          ctx.globalAlpha = Math.max(0, 1 - rk) * 0.85;
          ctx.strokeStyle = rg.col; ctx.lineWidth = 2.4 * (1 - rk) + 0.6;
          ctx.beginPath(); ctx.arc(rg.x, rg.y, lerp(rg.r0, rg.r1, rk), 0, 6.283); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        drawPlayer();
        ctx.restore();

        // 테두리 글로우(콤보)
        drawComboBorder();

        // HUD
        if (mode === 'play' || mode === 'pause') drawHud();

        // 오버레이
        if (mode === 'ready') {
          ctx.fillStyle = 'rgba(4,8,20,.62)'; ctx.fillRect(0, 0, W, H);
          txt('🏔️', W / 2, 200, 64, '#fff');
          txt('네온 타워 클라임', W / 2, 278, 38, '#7cf3ff');
          txt('v3.6 QUALITY UP', W / 2, 312, 12, '#ffe45e');
          txt('손가락으로 좌우 이동 · 자동 점프', W / 2, 352, 18, '#ffe9a8');
          txt('발판 가운데 착지 = PERFECT 콤보 ×N', W / 2, 380, 18, '#ffe9a8');
          txt('🚀 제트팩 · 🧲 자석 · 🛡️ 방어막을 먹어 보세요', W / 2, 408, 16, '#cfd8ff');
          txt('분홍 드론은 위에서 밟기 · 주황 드론 레이저는 피하기', W / 2, 434, 15, '#cfd8ff');
          var bv = 0; try { bv = api.getBest() || 0; } catch (e) {}
          if (bv > 0) txt('최고 ' + bv + '점', W / 2, 476, 20, '#cfd8ff');
          btn('시작', W / 2 - 100, 520, 200, 64, 'start');
        } else if (mode === 'pause') {
          ctx.fillStyle = 'rgba(4,8,20,.66)'; ctx.fillRect(0, 0, W, H);
          txt('일시정지', W / 2, 330, 36, '#fff');
          btn('계속하기', W / 2 - 100, 400, 200, 60, 'resume');
          btn('허브로', W / 2 - 100, 480, 200, 60, 'back');
        } else if (mode === 'over') {
          ctx.fillStyle = 'rgba(4,8,20,.74)'; ctx.fillRect(0, 0, W, H);
          txt('GAME OVER', W / 2, 230, 40, '#ff5f9f');
          txt(score + '점', W / 2, 300, 52, '#fff');
          if (newBest) txt('★ 신기록! ★', W / 2, 350, 24, '#ffe45e');
          txt('높이 ' + Math.floor(heightMax / 10) + 'm · 별 ' + starsGot + ' · 코인 ' + coinGot + ' · 최대 콤보 ×' + maxCombo, W / 2, 396, 16, '#cfd8ff');
          txt('아이템 ' + itemsGot + '개 · 코인 +' + overCoins, W / 2, 422, 16, '#cfd8ff');
          if (overTimer > 0.4) {
            btn('다시하기', W / 2 - 100, 478, 200, 62, 'start');
            btn('허브로', W / 2 - 100, 556, 200, 56, 'back');
          }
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
      function onDown(e) {
        var pt = toGame(e);
        var id = hit(pt);
        if (id === 'start') { startGame(); return; }
        if (id === 'resume') { mode = 'play'; return; }
        if (id === 'back') { try { api.back(); } catch (er) {} return; }
        if (id === 'pause') { if (mode === 'play') pauseGame(); else if (mode === 'pause') mode = 'play'; return; }
        if (mode === 'ready') { startGame(); return; }
        if (mode === 'play') {
          pointer.down = true; pointer.x = pt.x;
          try { cv.setPointerCapture(e.pointerId); } catch (er) {}
        }
      }
      function onMove(e) { if (pointer.down) pointer.x = toGame(e).x; }
      function onUp() { pointer.down = false; }
      function typing(e) { var t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable); }
      function onKeyDown(e) {
        if (typing(e)) return;
        var k = e.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.l = true; e.preventDefault(); }
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.r = true; e.preventDefault(); }
        else if (k === ' ' || k === 'Enter') {
          e.preventDefault();
          if (mode === 'ready' || (mode === 'over' && overTimer > 0.4)) startGame();
          else if (mode === 'pause') mode = 'play';
        } else if (k === 'p' || k === 'P' || k === 'Escape') {
          if (mode === 'play') pauseGame(); else if (mode === 'pause') mode = 'play';
        }
      }
      function onKeyUp(e) {
        var k = e.key;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.l = false;
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.r = false;
      }
      function onVis() { if (document.hidden) pauseGame(); }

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
        var dt = Math.min(0.033, (t - last) / 1000 || 0);
        last = t;
        update(dt);
        draw();
        raf = requestAnimationFrame(loop);
      }

      reset();
      resize();
      raf = requestAnimationFrame(function (t) { last = t; loop(t); });

      var inst = {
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
        pause: pauseGame,
        resize: resize,
        __qa: {
          state: function () {
            return {
              mode: mode, score: score, height: heightMax, combo: combo, maxCombo: maxCombo,
              plats: plats.length, stars: stars.length, coins: coins.length, powers: powers.length,
              drones: drones.length, beams: beams.length, y: P && P.y, vy: P && P.vy,
              shield: shieldT > 0, magnet: +magnetT.toFixed(2), jet: +jetT.toFixed(2),
              starsGot: starsGot, coinGot: coinGot, itemsGot: itemsGot, overCoins: overCoins,
              zone: zoneMix(780 - camY), trail: trail.length, particles: pts.length
            };
          },
          start: startGame,
          tick: function (dt) { update(dt); },
          step: function (n, dt) { for (var i = 0; i < (n || 1); i++) update(dt || 0.016); },
          forceOver: function () { gameOver(); },
          give: function (kind) {
            if (kind === 'shield') shieldT = 1e9;
            else if (kind === 'magnet') magnetT = 6.5;
            else if (kind === 'jet') { jetT = 1.15; P.vy = -1420; }
          },
          spawnLaser: function (x) {
            drones.push({ kind: 'laser', x: x == null ? P.x : x, y: camY + 120, base: x == null ? P.x : x, amp: 0, ph: 0, vy: 0, dead: false, warn: 1, fireT: 0, charge: 0, hit: 0, dir: 1 });
          },
          player: function () { return { x: P.x, y: P.y }; },
          setPlayer: function (x, y) { if (x != null) P.x = x; if (y != null) P.y = y; },
          setCam: function (y) {
            camY = y; topY = y - 200; plats.length = 0; stars.length = 0; coins.length = 0; powers.length = 0; drones.length = 0;
            for (var py = y + 150; py < y + H; py += 118) {
              var w2 = rnd(70, 100);
              plats.push({ x: rnd(10, W - w2 - 10), y: py, w: w2, type: 'normal', dir: 1, ox: 0, broken: false, fall: 0, spring: Math.random() < 0.12, spd: 60, hitT: 0, glow: 0 });
            }
            fill();
          },
          addCombo: function (n) { combo = n; if (n > maxCombo) maxCombo = n; },
          items: function () { return { powers: powers.map(function (p) { return { kind: p.kind, x: p.x, y: p.y }; }) }; }
        }
      };
      return inst;
    }
  });
})();
