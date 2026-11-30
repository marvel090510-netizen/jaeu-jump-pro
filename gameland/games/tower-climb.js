/* 🏔️ 네온 타워 클라임 — 원작: 말동무의 친구 (GameLand.register 규격)
   자동 점프로 끝없이 올라가는 네온 타워. 손가락(또는 ← →)으로 좌우 이동. */
(function () {
  'use strict';
  var W = 480, H = 854;
  var STORE = 'jaeu.gameland.towerclimb.v1';

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  GameLand.register({
    id: 'tower-climb',
    title: '네온 타워 클라임',
    icon: '🏔️',
    genre: 'action',
    accent: '#7cf3ff',
    isNew: true,
    desc: '자동 점프로 끝없이 오르는 네온 타워 · 무너지는 발판 · 스프링 · 드론 밟기',
    keywords: '타워 클라임 점프 오르기 두들점프 무한 발판 스프링 드론 네온 말동무의 친구',
    best: function (v) { return v + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: function (ctx, w, h, t) {
      var g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0a0f2e'); g.addColorStop(1, '#1b2a5c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      var i, ph = (t / 900) % 1;
      for (i = 0; i < 5; i++) {
        var py = ((i * h / 4) + ph * h / 4) % h;
        var px = (i * 53 + 20) % (w - 40);
        ctx.fillStyle = '#7cf3ff'; ctx.shadowColor = '#7cf3ff'; ctx.shadowBlur = 8;
        ctx.fillRect(px, py, 36, 6);
      }
      ctx.shadowBlur = 0;
      var by = h * 0.55 - Math.abs(Math.sin(t / 400)) * h * 0.25;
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
        scale = Math.min(cw / W, ch / H);
        if (!(scale > 0)) scale = 1;
        cv.style.width = Math.floor(W * scale) + 'px';
        cv.style.height = Math.floor(H * scale) + 'px';
        cv.width = Math.floor(W * scale * dpr);
        cv.height = Math.floor(H * scale * dpr);
        ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      }

      var save = { plays: 0, bestH: 0, stars: 0 };
      try { var raw = localStorage.getItem(STORE); if (raw) save = Object.assign(save, JSON.parse(raw)); } catch (e) {}
      function persist() { try { localStorage.setItem(STORE, JSON.stringify(save)); } catch (e) {} }

      var mode = 'ready'; // ready | play | pause | over
      var P, plats, stars, drones, pts, camY, topY, heightMax, score, bonus, combo, starsGot, shake, tNow, overTimer, lastPlat, newBest;
      var keys = { l: false, r: false };
      var pointer = { down: false, x: W / 2 };
      var raf = 0, last = 0, destroyed = false;
      var bgStars = [];
      for (var bi = 0; bi < 50; bi++) bgStars.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random() < 0.2 ? 2 : 1, z: 0.1 + Math.random() * 0.4 });

      function diff() { return clamp(heightMax / 7000, 0, 1); }

      function reset() {
        P = { x: W / 2, y: 780, vx: 0, vy: -800, face: 1, sq: 0 };
        plats = []; stars = []; drones = []; pts = [];
        camY = 0; topY = 780; heightMax = 0; score = 0; bonus = 0; combo = 0; starsGot = 0; shake = 0; tNow = 0; lastPlat = null; newBest = false;
        plats.push({ x: W / 2 - 50, y: 780, w: 100, type: 'normal', dir: 0, ox: W / 2 - 50, broken: false, fall: 0 });
        fill();
      }

      function fill() {
        while (topY > camY - 300) {
          var d = diff();
          var gap = 66 + d * 64 + Math.random() * 40;
          topY -= gap;
          var w = 84 - d * 22;
          var x = rnd(10, W - w - 10);
          var r = Math.random();
          var type = 'normal';
          var prev = plats[plats.length - 1];
          if (r < 0.1 + 0.22 * d) type = 'move';
          else if (r < 0.2 + 0.4 * d) type = 'crumble';
          if (prev && prev.type === 'crumble' && type === 'crumble') type = 'normal';
          var p = { x: x, y: topY, w: w, type: type, dir: Math.random() < 0.5 ? -1 : 1, ox: x, broken: false, fall: 0, spring: false, spd: rnd(50, 90 + d * 70) };
          if (type === 'normal' && Math.random() < 0.09) p.spring = true;
          plats.push(p);
          if (Math.random() < 0.18) stars.push({ x: x + w / 2, y: topY - rnd(34, 70), got: false, ph: Math.random() * 6 });
          if (heightMax > 1500 && Math.random() < 0.05 + 0.08 * d) {
            drones.push({ x: rnd(60, W - 60), y: topY - rnd(50, 90), ph: Math.random() * 6, amp: rnd(60, 140), base: rnd(120, 360), dead: false });
          }
        }
      }

      function burst(x, y, col, n, sp) {
        for (var i = 0; i < n; i++) {
          var a = Math.random() * 6.283, v = rnd(30, sp || 160);
          pts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.5 + Math.random() * 0.4, t: 0, col: col });
        }
      }

      function startGame() {
        reset();
        mode = 'play';
        save.plays++; persist();
        try { api.addPlay(); } catch (e) {}
        S('power');
      }

      function gameOver() {
        if (mode === 'over') return;
        mode = 'over';
        S('boom');
        shake = 0.5;
        score = Math.floor(heightMax / 10) + bonus;
        var prevBest = 0;
        try { prevBest = api.getBest() || 0; } catch (e) {}
        newBest = score > prevBest;
        try { api.setBest(score); } catch (e) {}
        save.bestH = Math.max(save.bestH, Math.floor(heightMax / 10));
        save.stars += starsGot;
        persist();
        var coins = clamp(Math.round(score / 60), 1, 40);
        try { api.addCoins(coins, '네온 타워 클라임 점수'); } catch (e) {}
        overCoins = coins;
        overTimer = 0;
      }
      var overCoins = 0;

      function pauseGame() { if (mode === 'play') mode = 'pause'; }

      // ---------- 업데이트 ----------
      function update(dt) {
        tNow += dt;
        for (var i = pts.length - 1; i >= 0; i--) {
          var q = pts[i]; q.t += dt;
          if (q.t > q.life) { pts.splice(i, 1); continue; }
          q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 300 * dt;
        }
        if (shake > 0) shake = Math.max(0, shake - dt);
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
        P.vy += 1500 * dt;
        if (P.vy > 1100) P.vy = 1100;
        P.y += P.vy * dt;
        P.sq = Math.max(0, P.sq - dt * 4);

        // 발판 이동·착지
        for (var k = 0; k < plats.length; k++) {
          var p = plats[k];
          if (p.type === 'move') {
            p.x += p.dir * p.spd * dt;
            if (p.x < 6) { p.x = 6; p.dir = 1; }
            if (p.x + p.w > W - 6) { p.x = W - 6 - p.w; p.dir = -1; }
          }
          if (p.broken) { p.fall += dt; p.y += p.fall * 500 * dt; continue; }
          if (P.vy > 0 && oldY <= p.y + 4 && P.y >= p.y && P.x + 10 > p.x && P.x - 10 < p.x + p.w) {
            P.y = p.y;
            var perfect = Math.abs(P.x - (p.x + p.w / 2)) < 12;
            if (p.type === 'crumble') { p.broken = true; p.fall = 0; S('tick'); burst(P.x, p.y, '#ff9f5f', 10, 120); P.vy = -700; }
            else if (p.spring) { P.vy = -1250; S('power'); burst(P.x, p.y, '#ffe45e', 12, 180); shake = 0.12; }
            else { P.vy = -800; S('tick'); }
            if (p.type === 'crumble') { combo = 0; }
            else if (lastPlat !== p) {
              if (perfect) { combo++; bonus += Math.min(combo, 10) * 2; if (combo > 1) S('combo'); burst(P.x, p.y, '#7cf3ff', 8, 140); }
              else combo = 0;
            }
            lastPlat = p;
            P.sq = 1;
          }
        }
        // 별
        for (var s = 0; s < stars.length; s++) {
          var st = stars[s];
          if (!st.got && Math.abs(st.x - P.x) < 24 && Math.abs(st.y - (P.y - 14)) < 26) {
            st.got = true; starsGot++; bonus += 10; S('merge'); burst(st.x, st.y, '#ffe45e', 10, 150);
          }
        }
        // 드론
        for (var m = 0; m < drones.length; m++) {
          var dr = drones[m];
          if (dr.dead) continue;
          dr.x = dr.base + Math.sin(tNow * 1.4 + dr.ph) * dr.amp;
          if (dr.x < 30) dr.x = 30; if (dr.x > W - 30) dr.x = W - 30;
          if (Math.abs(dr.x - P.x) < 28 && Math.abs(dr.y - (P.y - 14)) < 26) {
            if (P.vy > 150 && (P.y - 14) < dr.y) {
              dr.dead = true; P.vy = -900; bonus += 25; S('dash'); burst(dr.x, dr.y, '#ff5f9f', 16, 220); shake = 0.15;
            } else { burst(P.x, P.y - 14, '#ff5f9f', 18, 220); gameOver(); return; }
          }
        }
        // 카메라·높이
        if (P.y < camY + H * 0.42) camY = P.y - H * 0.42;
        heightMax = Math.max(heightMax, 780 - P.y);
        score = Math.floor(heightMax / 10) + bonus;
        fill();
        // 정리
        for (var z = plats.length - 1; z >= 0; z--) if (plats[z].y > camY + H + 200) plats.splice(z, 1);
        for (var z2 = stars.length - 1; z2 >= 0; z2--) if (stars[z2].got || stars[z2].y > camY + H + 100) stars.splice(z2, 1);
        for (var z3 = drones.length - 1; z3 >= 0; z3--) if (drones[z3].dead || drones[z3].y > camY + H + 100) drones.splice(z3, 1);
        if (P.y > camY + H + 40) gameOver();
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
        ctx.fillStyle = 'rgba(42,63,122,.95)'; ctx.strokeStyle = '#7fa8ff'; ctx.lineWidth = 3;
        rr(x, y, w, h, 14); ctx.fill(); ctx.stroke();
        txt(label, x + w / 2, y + h / 2, 22, '#fff');
        btns.push({ x: x, y: y, w: w, h: h, id: id });
      }

      function draw() {
        btns = [];
        ctx.save();
        if (shake > 0) ctx.translate(rnd(-1, 1) * shake * 14, rnd(-1, 1) * shake * 14);
        var g = ctx.createLinearGradient(0, 0, 0, H);
        var d = diff();
        g.addColorStop(0, d > 0.5 ? '#1a0b3a' : '#0a0f2e'); g.addColorStop(1, '#1b2a5c');
        ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
        for (var i = 0; i < bgStars.length; i++) {
          var b = bgStars[i];
          var yy = ((b.y - camY * b.z) % H + H) % H;
          ctx.fillStyle = 'rgba(220,235,255,' + (0.3 + 0.5 * b.z) + ')';
          ctx.fillRect(b.x, yy, b.s, b.s);
        }
        ctx.save();
        ctx.translate(0, -camY);
        // 발판
        for (var k = 0; k < plats.length; k++) {
          var p = plats[k];
          var col = p.type === 'move' ? '#ff5f9f' : (p.type === 'crumble' ? '#ff9f5f' : '#7cf3ff');
          ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.fillStyle = col;
          if (p.type === 'crumble' && !p.broken) {
            rr(p.x, p.y, p.w / 2 - 2, 10, 4); ctx.fill(); rr(p.x + p.w / 2 + 2, p.y, p.w / 2 - 2, 10, 4); ctx.fill();
          } else { rr(p.x, p.y, p.w, 10, 5); ctx.fill(); }
          ctx.shadowBlur = 0;
          if (p.spring) {
            ctx.fillStyle = '#ffe45e'; ctx.fillRect(p.x + p.w / 2 - 12, p.y - 12, 24, 6);
            ctx.fillStyle = '#fff'; ctx.fillRect(p.x + p.w / 2 - 8, p.y - 6, 16, 6);
          }
        }
        // 별
        for (var s = 0; s < stars.length; s++) {
          var st = stars[s]; if (st.got) continue;
          var by = st.y + Math.sin(tNow * 3 + st.ph) * 4;
          ctx.fillStyle = '#ffe45e'; ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 12;
          ctx.save(); ctx.translate(st.x, by); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore();
          ctx.shadowBlur = 0;
        }
        // 드론
        for (var m = 0; m < drones.length; m++) {
          var dr = drones[m]; if (dr.dead) continue;
          ctx.fillStyle = '#ff5f9f'; ctx.shadowColor = '#ff5f9f'; ctx.shadowBlur = 12;
          rr(dr.x - 22, dr.y - 10, 44, 20, 8); ctx.fill(); ctx.shadowBlur = 0;
          ctx.fillStyle = '#05081a'; ctx.fillRect(dr.x - 10, dr.y - 4, 6, 6); ctx.fillRect(dr.x + 4, dr.y - 4, 6, 6);
          ctx.fillStyle = '#fff'; ctx.fillRect(dr.x - 26, dr.y - 14, 10, 3); ctx.fillRect(dr.x + 16, dr.y - 14, 10, 3);
        }
        // 파티클
        for (var q = 0; q < pts.length; q++) {
          var pt = pts[q]; ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
          ctx.fillStyle = pt.col; ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
        }
        ctx.globalAlpha = 1;
        // 플레이어
        if (P) {
          var sq = P.sq, sx = 1 + sq * 0.25, sy = 1 - sq * 0.2;
          ctx.save(); ctx.translate(P.x, P.y); ctx.scale(sx, sy);
          ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 12; ctx.fillStyle = '#ffe45e';
          rr(-14, -28, 28, 28, 7); ctx.fill(); ctx.shadowBlur = 0;
          ctx.fillStyle = '#05081a';
          ctx.fillRect(-8 + (P.face > 0 ? 3 : -1), -20, 4, 7); ctx.fillRect(2 + (P.face > 0 ? 3 : -1), -20, 4, 7);
          ctx.restore();
        }
        ctx.restore();

        // HUD
        if (mode === 'play' || mode === 'pause') {
          txt(score + '점', 18, 34, 28, '#eaf2ff', 'left');
          if (combo > 1) txt('PERFECT x' + combo, 18, 66, 18, '#7cf3ff', 'left');
          var bestV = 0; try { bestV = api.getBest() || 0; } catch (e) {}
          txt('최고 ' + bestV, W - 78, 34, 16, '#9fb4e8', 'right');
          ctx.fillStyle = 'rgba(42,63,122,.9)'; ctx.strokeStyle = '#7fa8ff'; ctx.lineWidth = 2;
          rr(W - 62, 12, 46, 40, 10); ctx.fill(); ctx.stroke();
          txt(mode === 'pause' ? '▶' : '⏸', W - 39, 33, 20, '#fff');
          btns.push({ x: W - 62, y: 12, w: 46, h: 40, id: 'pause' });
        }
        // 오버레이
        if (mode === 'ready') {
          ctx.fillStyle = 'rgba(4,8,20,.6)'; ctx.fillRect(0, 0, W, H);
          txt('🏔️', W / 2, 220, 64, '#fff');
          txt('네온 타워 클라임', W / 2, 300, 38, '#7cf3ff');
          txt('손가락으로 좌우 이동 · 자동 점프', W / 2, 360, 18, '#ffe9a8');
          txt('분홍 드론은 위에서 밟아 보세요', W / 2, 390, 18, '#ffe9a8');
          txt('발판 가운데 착지하면 PERFECT 콤보', W / 2, 420, 18, '#ffe9a8');
          var bv = 0; try { bv = api.getBest() || 0; } catch (e) {}
          if (bv > 0) txt('최고 ' + bv + '점', W / 2, 466, 20, '#cfd8ff');
          btn('시작', W / 2 - 100, 520, 200, 64, 'start');
        } else if (mode === 'pause') {
          ctx.fillStyle = 'rgba(4,8,20,.6)'; ctx.fillRect(0, 0, W, H);
          txt('일시정지', W / 2, 330, 36, '#fff');
          btn('계속하기', W / 2 - 100, 400, 200, 60, 'resume');
          btn('허브로', W / 2 - 100, 480, 200, 60, 'back');
        } else if (mode === 'over') {
          ctx.fillStyle = 'rgba(4,8,20,.7)'; ctx.fillRect(0, 0, W, H);
          txt('GAME OVER', W / 2, 250, 40, '#ff5f9f');
          txt(score + '점', W / 2, 320, 52, '#fff');
          if (newBest) txt('신기록!', W / 2, 372, 24, '#ffe45e');
          txt('높이 ' + Math.floor(heightMax / 10) + 'm · 별 ' + starsGot + '개 · 코인 +' + overCoins, W / 2, 416, 18, '#cfd8ff');
          if (overTimer > 0.4) {
            btn('다시하기', W / 2 - 100, 470, 200, 62, 'start');
            btn('허브로', W / 2 - 100, 548, 200, 56, 'back');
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
          state: function () { return { mode: mode, score: score, height: heightMax, combo: combo, plats: plats.length, y: P && P.y }; },
          start: startGame,
          tick: function (dt) { update(dt); },
          forceOver: function () { gameOver(); }
        }
      };
      return inst;
    }
  });
})();
