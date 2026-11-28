/* ============================================================
   🔮 네온 머지 — GameLand 모듈
   2D 원형 물리(중력·충돌·마찰) · 10단계 합체 · 연쇄 콤보 · 흔들기
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var TIERS = [
    null,
    { r: 0.046, a: '#9ff8ff', b: '#1aa7cc', name: '네온 코어' },
    { r: 0.059, a: '#a8f0ff', b: '#2b7fe0', name: '아쿠아 오브' },
    { r: 0.075, a: '#bcaaff', b: '#5b41d6', name: '바이올렛 스피어' },
    { r: 0.093, a: '#d79dff', b: '#8b2fd6', name: '퍼플 프리즘' },
    { r: 0.113, a: '#ff9be4', b: '#c026a8', name: '마젠타 글로브' },
    { r: 0.136, a: '#ff9b9b', b: '#d6304f', name: '루비 크리스탈' },
    { r: 0.161, a: '#ffc978', b: '#e07b1a', name: '앰버 서클' },
    { r: 0.189, a: '#dcff8a', b: '#6aa81f', name: '라임 오브' },
    { r: 0.219, a: '#8affd0', b: '#12a06a', name: '에메랄드 코어' },
    { r: 0.252, a: '#fff7c2', b: '#e0b400', name: '초거대 프리즘' }
  ];
  var MERGE_PTS = [0, 0, 4, 10, 22, 44, 90, 180, 360, 720, 1500];

  function create(root, api) {
    root.innerHTML =
      '<div class="mg-wrap">' +
        '<div class="mg-stage" id="mgFrame">' +
          '<canvas class="mg-canvas" aria-label="네온 머지"></canvas>' +
          '<div class="mg-hud">' +
            '<div class="gm-row">' +
              '<span class="gm-pill" id="mgScore">0점</span>' +
              '<span class="gm-pill" id="mgCombo" style="display:none">콤보</span>' +
            '</div>' +
            '<span class="gm-pill" id="mgBest">🏆 0</span>' +
          '</div>' +
          '<div class="mg-combo" id="mgComboFx"></div>' +
        '</div>' +
        '<div class="mg-bar">' +
          '<p class="mg-guide">드래그 → 떼면 투하 · 탭하면 즉시 투하</p>' +
          '<button class="mg-tool" id="mgShake" type="button" title="흔들기 (한 판 1회)">💥<small>흔들기</small></button>' +
        '</div>' +
      '</div>';

    var stageEl = root.querySelector('.mg-stage');
    var wrapEl = root.querySelector('.mg-wrap');
    var cv = root.querySelector('.mg-canvas');
    var ctx = cv.getContext('2d', { alpha: false });
    var elScore = root.querySelector('#mgScore');
    var elBest = root.querySelector('#mgBest');
    var elCombo = root.querySelector('#mgCombo');
    var elComboFx = root.querySelector('#mgComboFx');
    var elShake = root.querySelector('#mgShake');

    var W = 360, H = 560, dpr = 1;
    var g = 1500;
    var balls = [];
    var particles = new GL.fx.Particles(320);
    var shaker = new GL.fx.Shaker();
    var pops = [];
    var score = 0;
    var best = api.getBest();
    var over = false;
    var shakeUsed = false;
    var aimX = W / 2;
    var dropY = 54;
    var nextTier = 1;
    var dropCooldown = 0;
    var chain = 0;
    var chainTimer = 0;
    var dangerTime = 0;
    var dangerY = 0;
    var warned = false;
    var raf = 0, alive = true, lastTs = 0, acc = 0;
    var pointerDown = false;
    var merging = 0;

    /* ---------------- 레이아웃 ---------------- */
    function layout(first) {
      var r = wrapEl.getBoundingClientRect();
      var availH = Math.max(240, r.height - 54);
      var maxW = Math.min(r.width - 4, availH * 0.63, 560);
      var nw = Math.max(240, Math.floor(maxW));
      var nh = Math.max(320, Math.floor(Math.min(availH, nw * 1.58)));
      var sx = W ? nw / W : 1, sy = H ? nh / H : 1;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = nw; H = nh;
      cv.style.width = W + 'px';
      cv.style.height = H + 'px';
      stageEl.style.width = W + 'px';
      stageEl.style.height = H + 'px';
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      g = 1500 * (W / 360);
      dropY = Math.max(42, H * 0.085);
      dangerY = dropY + Math.max(10, H * 0.035);
      if (!first) {
        var s = Math.min(sx, sy);
        balls.forEach(function (b) { b.x *= sx; b.y *= sy; b.r = TIERS[b.tier].r * W; });
        if (aimX > W) aimX = W / 2;
      }
    }

    function radiusOf(tier) { return TIERS[tier].r * W; }

    /* ---------------- 게임 흐름 ---------------- */
    function randTier() {
      var r = Math.random();
      if (r < 0.36) return 1;
      if (r < 0.66) return 2;
      if (r < 0.87) return 3;
      if (r < 0.97) return 4;
      return 5;
    }

    function start() {
      balls = [];
      particles.clear();
      pops = [];
      score = 0; chain = 0; chainTimer = 0;
      over = false; shakeUsed = false; dangerTime = 0; warned = false;
      nextTier = randTier();
      elShake.disabled = false;
      updateHud();
      api.addPlay();
    }

    function updateHud() {
      elScore.textContent = U.num(score) + '점';
      elBest.textContent = '🏆 ' + U.num(Math.max(best, score));
      if (chain >= 2) {
        elCombo.style.display = '';
        elCombo.textContent = chain + '연쇄 콤보';
      } else {
        elCombo.style.display = 'none';
      }
    }

    function addScore(n) {
      score += n;
      updateHud();
    }

    function drop(x) {
      if (over || dropCooldown > 0) return;
      var tier = nextTier;
      var r = radiusOf(tier);
      x = U.clamp(x, r + 2, W - r - 2);
      var b = {
        x: x, y: dropY, vx: 0, vy: 40, r: r, tier: tier,
        spawn: 1, rot: U.rand(-0.2, 0.2), spin: 0
      };
      balls.push(b);
      api.sfx.drop();
      particles.burst(x, dropY, 8, { colors: [TIERS[tier].a, TIERS[tier].b], speedMin: 20, speedMax: 90, ttl: 0.4, size: 2.4, grav: 300 });
      nextTier = randTier();
      dropCooldown = 0.26;
      aimX = x;
    }

    function mergeBalls(a, b) {
      var tier = a.tier;
      if (tier >= 10) return;
      var nt = tier + 1;
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      a.dead = true; b.dead = true;
      var nr = radiusOf(nt);
      var nb = {
        x: mx, y: my,
        vx: (a.vx + b.vx) * 0.5 + U.rand(-18, 18),
        vy: (a.vy + b.vy) * 0.5 - 40,
        r: nr * 0.55, tier: nt, spawn: 1, targetR: nr,
        rot: 0, spin: U.rand(-1, 1)
      };
      balls.push(nb);
      var pts = Math.round(MERGE_PTS[nt] * (1 + chain * 0.35));
      addScore(pts);
      chain += 1;
      chainTimer = 0.85;
      api.sfx.merge(nt);
      particles.burst(mx, my, 14 + nt * 2, {
        colors: [TIERS[nt].a, TIERS[nt].b, '#ffffff'],
        speedMin: 40, speedMax: 120 + nt * 26, ttl: 0.6, size: 2.6 + nt * 0.2, grav: 120
      });
      particles.ring(mx, my, nr * 0.3, nr * (1.6 + nt * 0.06), TIERS[nt].a, 0.42, 3);
      shaker.add(1.6 + nt * 0.5, 0.16);
      pops.push({ x: mx, y: my - nr * 0.5, text: '+' + pts, life: 0, ttl: 0.9, color: TIERS[nt].a });
      if (nt >= 9) {
        api.sfx.win();
	api.toast('🔮 ' + TIERS[nt].name + ' 등장!');
      }
      if (chain >= 3) showCombo(chain);
      updateHud();
    }

    function showCombo(n) {
      elComboFx.textContent = n + ' CHAIN!';
      elComboFx.classList.remove('show');
      void elComboFx.offsetWidth;
      elComboFx.classList.add('show');
      api.sfx.combo(n);
    }

    function useShake() {
      if (over || shakeUsed) return;
      shakeUsed = true;
      elShake.disabled = true;
      api.sfx.shake();
      shaker.add(10, 0.45);
      balls.forEach(function (b) {
        b.vy -= U.rand(180, 340) * (W / 360);
        b.vx += U.rand(-170, 170) * (W / 360);
      });
      for (var i = 0; i < 3; i++) {
        particles.ring(W / 2, H * 0.72, 20, W * (0.6 + i * 0.2), '#c9a7ff', 0.6, 4);
      }
      api.toast('💥 판을 흔들었어요!');
    }

    /* ---------------- 물리 ---------------- */
    function physics(dt) {
      var i, j, b;
      var gravity = g;
      for (i = 0; i < balls.length; i++) {
        b = balls[i];
        if (b.spawn > 0) {
          b.spawn -= dt * 6;
          if (b.spawn < 0) b.spawn = 0;
          if (b.targetR) {
            b.r = U.lerp(b.r, b.targetR, 0.35);
            if (Math.abs(b.r - b.targetR) < 0.6) b.r = b.targetR;
          }
        }
        b.vy += gravity * dt;
        b.vx *= (1 - 1.2 * dt);
        b.vy *= (1 - 0.15 * dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.spin * dt;

        // 벽
        if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx) * 0.42; }
        else if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx) * 0.42; }
        if (b.y + b.r > H) {
          b.y = H - b.r;
          if (b.vy > 0) b.vy = -b.vy * 0.14;
          b.vx *= (1 - 3.0 * dt);
        }
        if (b.y - b.r < 0) { b.y = b.r; if (b.vy < 0) b.vy = -b.vy * 0.35; }
      }

      // 공-공
      for (i = 0; i < balls.length; i++) {
        var a = balls[i];
        if (a.dead) continue;
        for (j = i + 1; j < balls.length; j++) {
          b = balls[j];
          if (b.dead || a.dead) continue;
          var dx = b.x - a.x, dy = b.y - a.y;
          var dist2 = dx * dx + dy * dy;
          var minD = a.r + b.r;
          if (dist2 >= minD * minD || dist2 === 0) continue;
          var dist = Math.sqrt(dist2);
          var nx = dx / dist, ny = dy / dist;
          var pen = minD - dist;

          // 합체
          if (a.tier === b.tier && a.tier < 10 && a.spawn <= 0 && b.spawn <= 0 && merging < 4) {
            mergeBalls(a, b);
            break;
          }

          var corr = pen * 0.5 * 0.9;
          a.x -= nx * corr; a.y -= ny * corr;
          b.x += nx * corr; b.y += ny * corr;

          var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
          var vn = rvx * nx + rvy * ny;
          if (vn < 0) {
            var e = 0.18;
            var jimp = -(1 + e) * vn * 0.5;
            a.vx -= jimp * nx; a.vy -= jimp * ny;
            b.vx += jimp * nx; b.vy += jimp * ny;
          }
          // 접선 마찰
          var tx = -ny, ty = nx;
          var vt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
          var fric = vt * 0.06;
          a.vx += tx * fric; a.vy += ty * fric;
          b.vx -= tx * fric; b.vy -= ty * fric;
        }
      }

      // 낙하 정착 보정
      for (i = 0; i < balls.length; i++) {
        b = balls[i];
        if (b.dead) continue;
        if (Math.abs(b.vx) < 6) b.vx *= 0.8;
        if (Math.abs(b.vy) < 6) b.vy *= 0.8;
      }

      // 제거
      if (balls.some(function (x) { return x.dead; })) {
        balls = balls.filter(function (x) { return !x.dead; });
      }

      // 위험선
      var danger = false;
      for (i = 0; i < balls.length; i++) {
        b = balls[i];
        if (b.spawn > 0) continue;
        // 위험선 위쪽에 (거의) 멈춘 구슬이 있으면 누적
        if (b.y - b.r < dangerY && Math.abs(b.vy) < 120 && Math.abs(b.vx) < 160) { danger = true; break; }
      }
      if (danger) {
        dangerTime += dt;
        if (dangerTime > 0.9 && !warned) {
          warned = true;
          api.sfx.danger();
          api.toast('⚠️ 위험선을 넘었어요!');
        }
        if (dangerTime > 2.4) gameOver('overflow');
      } else {
        dangerTime = Math.max(0, dangerTime - dt * 1.6);
        if (dangerTime < 0.4) warned = false;
      }
    }

    function gameOver(reason) {
      if (over) return;
      over = true;
      api.sfx.lose();
      shaker.add(10, 0.5);
      var reward = score >= 5000 ? 35 : (score >= 2200 ? 20 : (score >= 700 ? 10 : 0));
      if (reward) api.addCoins(reward, '머지 ' + U.num(score) + '점');
      var isBest = api.setBest(score);
      best = Math.max(best, score);
      updateHud();
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (reason === 'overflow' ? '💥' : '🔮') + '</span>' +
          '<h3 class="gm-result-title">' + (reason === 'overflow' ? '구슬이 넘쳤어요!' : '게임 오버') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 기록 경신!' : '더 큰 프리즘 코어에 도전해 봐요!') + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(score) + '</b></div>' +
            '<div class="gm-result-cell"><small>최고 구슬</small><b>' + TIERS[maxTier()].name.split(' ')[0] + '</b></div>' +
            '<div class="gm-result-cell"><small>코인</small><b>+' + reward + '</b></div>' +
          '</div>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="mgAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="mgLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      stageEl.appendChild(ov);
      ov.querySelector('#mgAgain').addEventListener('click', function () {
        ov.remove();
        start();
      });
      ov.querySelector('#mgLeave').addEventListener('click', function () { api.back(); });
    }

    function maxTier() {
      var m = 1;
      balls.forEach(function (b) { if (b.tier > m) m = b.tier; });
      return m;
    }

    /* ---------------- 그리기 ---------------- */
    function draw(ts) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var sh = shaker.offset();
      ctx.save();
      ctx.translate(sh.x, sh.y);

      // 배경
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0a1024');
      bg.addColorStop(0.5, '#070b18');
      bg.addColorStop(1, '#0b0a20');
      ctx.fillStyle = bg;
      ctx.fillRect(-30, -30, W + 60, H + 60);

      // 은은한 격자
      ctx.strokeStyle = 'rgba(155,107,255,.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = 0; gx <= W; gx += 40) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
      for (var gy = 0; gy <= H; gy += 40) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
      ctx.stroke();

      // 위험선
      var dz = U.clamp(dangerTime / 2.4, 0, 1);
      ctx.save();
      ctx.setLineDash([9, 7]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = dz > 0.05 ? 'rgba(255,95,126,' + (0.5 + 0.5 * Math.sin(ts / 140)) + ')' : 'rgba(255,95,126,.34)';
      ctx.shadowColor = 'rgba(255,95,126,.8)';
      ctx.shadowBlur = dz > 0.05 ? 18 : 8;
      ctx.beginPath();
      ctx.moveTo(0, dangerY); ctx.lineTo(W, dangerY);
      ctx.stroke();
      ctx.restore();

      // 조준 점선
      if (!over) {
        var ax = U.clamp(aimX, 4, W - 4);
        ctx.save();
        var lg = ctx.createLinearGradient(0, dropY, 0, H);
        lg.addColorStop(0, 'rgba(127,243,255,.55)');
        lg.addColorStop(1, 'rgba(127,243,255,0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 9]);
        ctx.lineDashOffset = -(ts / 40) % 16;
        ctx.beginPath(); ctx.moveTo(ax, dropY + 12); ctx.lineTo(ax, H); ctx.stroke();
        ctx.restore();

        // 대기 구슬
        var nr = radiusOf(nextTier);
        drawOrb(ax, dropY, nr, nextTier, 0.9, ts, 0);
      }

      // 구슬
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        var scale = b.spawn > 0 ? U.lerp(1, 0.5, b.spawn) : 1;
        drawOrb(b.x, b.y, b.r, b.tier, 1, ts, b.rot);
      }

      // 점수 팝업
      for (var p = pops.length - 1; p >= 0; p--) {
        var po = pops[p];
        po.life += 1 / 60;
        if (po.life > po.ttl) { pops.splice(p, 1); continue; }
        var k = po.life / po.ttl;
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = po.color;
        ctx.font = '800 ' + Math.round(W * 0.048) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(po.text, po.x, po.y - k * 34);
        ctx.restore();
      }

      particles.update(1 / 60);
      particles.draw(ctx);
      ctx.restore();

      // 프레임
      ctx.strokeStyle = 'rgba(120,180,255,.2)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, W - 2, H - 2);
    }

    function drawOrb(x, y, r, tier, alpha, ts, rot) {
      var t = TIERS[tier];
      ctx.save();
      ctx.globalAlpha = alpha;

      // 글로우
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var gg = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.7);
      gg.addColorStop(0, hexA(t.a, 0.5));
      gg.addColorStop(0.6, hexA(t.b, 0.18));
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(x, y, r * 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // 본체
      var grad = ctx.createRadialGradient(x - r * 0.34, y - r * 0.38, r * 0.1, x, y, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.22, t.a);
      grad.addColorStop(0.72, t.b);
      grad.addColorStop(1, shade(t.b, -30));
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();

      // 테두리
      ctx.strokeStyle = hexA('#ffffff', 0.55);
      ctx.lineWidth = Math.max(1, r * 0.055);
      ctx.stroke();

      // 프리즘 무늬 (3단계 이상)
      if (tier >= 3) {
        ctx.save();
        ctx.beginPath(); ctx.arc(x, y, r * 0.94, 0, Math.PI * 2); ctx.clip();
        ctx.globalAlpha = alpha * 0.35;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(0.8, r * 0.04);
        for (var k = 0; k < 3; k++) {
          var ang = rot + k * Math.PI / 3;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
          ctx.lineTo(x - Math.cos(ang) * r, y - Math.sin(ang) * r);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 하이라이트
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.3, y - r * 0.36, r * 0.24, r * 0.17, -0.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function hexA(hex, a) {
      var h = hex.replace('#', '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }
    function shade(hex, amt) {
      var h = hex.replace('#', '');
      var n = parseInt(h, 16);
      var r = U.clamp(((n >> 16) & 255) + amt, 0, 255);
      var gg = U.clamp(((n >> 8) & 255) + amt, 0, 255);
      var b = U.clamp((n & 255) + amt, 0, 255);
      return 'rgb(' + r + ',' + gg + ',' + b + ')';
    }

    /* ---------------- 루프 ---------------- */
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; draw(ts); return; }
      var dt = Math.min(0.04, (ts - lastTs) / 1000);
      lastTs = ts;
      shaker.update(dt);
      if (dropCooldown > 0) dropCooldown -= dt;
      if (chainTimer > 0) {
        chainTimer -= dt;
        if (chainTimer <= 0) { chain = 0; updateHud(); }
      }

      if (!over) {
        acc += dt;
        var fixed = 1 / 120;
        var guard = 0;
        while (acc >= fixed && guard < 10) {
          physics(fixed);
          acc -= fixed;
          guard++;
        }
      }

      draw(ts);
    }

    /* ---------------- 입력 ---------------- */
    function ptrX(e) {
      var r = cv.getBoundingClientRect();
      return (e.clientX - r.left) * (W / r.width);
    }

    cv.addEventListener('pointerdown', function (e) {
      if (over) return;
      pointerDown = true;
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      aimX = U.clamp(ptrX(e), 0, W);
      api.sfx.tap();
    });
    cv.addEventListener('pointermove', function (e) {
      if (over) return;
      if (pointerDown) aimX = U.clamp(ptrX(e), 0, W);
      else if (e.pointerType === 'mouse') aimX = U.clamp(ptrX(e), 0, W);
    });
    cv.addEventListener('pointerup', function (e) {
      if (over) return;
      pointerDown = false;
      aimX = U.clamp(ptrX(e), 0, W);
      drop(aimX);
    });
    cv.addEventListener('pointercancel', function () { pointerDown = false; });

    function onKey(e) {
      if (e.target && /input|textarea/i.test(e.target.tagName)) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { aimX = U.clamp(aimX - W * 0.045, 0, W); e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { aimX = U.clamp(aimX + W * 0.045, 0, W); e.preventDefault(); }
      else if (k === ' ' || k === 'ArrowDown' || k === 'Enter') { e.preventDefault(); drop(aimX); }
    }
    window.addEventListener('keydown', onKey);

    elShake.addEventListener('click', useShake);

    layout(true);
    start();
    raf = requestAnimationFrame(loop);

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(false); });
      ro.observe(wrapEl);
    }

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        window.removeEventListener('keydown', onKey);
        root.textContent = '';
      },
      pause: function () { pointerDown = false; },
      resize: function () { layout(false); },
      __qa: {
        state: function () {
          return {
            balls: balls.length, score: score, chain: chain, over: over,
            shakeUsed: shakeUsed, dangerTime: dangerTime, nextTier: nextTier,
            tiers: balls.map(function (b) { return b.tier; }),
            maxTier: maxTier(), W: W, H: H
          };
        },
        drop: function (x) { dropCooldown = 0; drop(x == null ? W / 2 : x); },
        spawn: function (x, y, tier) {
          balls.push({ x: x, y: y, vx: 0, vy: 0, r: radiusOf(tier), tier: tier, spawn: 0, rot: 0, spin: 0 });
        },
        shake: useShake,
        start: start,
        forceOver: gameOver,
        pos: function () { return balls.map(function (b) { return { x: Math.round(b.x), y: Math.round(b.y), r: Math.round(b.r), t: b.tier }; }); },
        dangerY: function () { return dangerY; }
      }
    };
  }

  /* ---------- 카드 프리뷰 ---------- */
  function preview(ctx, w, h, t, def) {
    var g2 = ctx.createLinearGradient(0, 0, 0, h);
    g2.addColorStop(0, '#0a1024');
    g2.addColorStop(1, '#070a16');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    var cx = w / 2;
    var cyc = (t / 2400) % 1;
    var palette = ['#9ff8ff', '#bcaaff', '#ff9be4', '#ffc978', '#8affd0'];

    // 떨어지는 구슬 → 합체
    var smallR = Math.min(w, h) * 0.10;
    for (var i = 0; i < 5; i++) {
      var phase = (cyc + i * 0.2) % 1;
      var y = h * 0.16 + phase * h * 0.5;
      var x = cx + Math.sin((t / 900) + i * 1.7) * w * 0.16;
      var r = smallR * (1 - phase * 0.25);
      drawPreviewOrb(ctx, x, y, r, palette[i % palette.length]);
    }

    // 바닥 큰 구슬
    var k = (Math.sin(t / 700) + 1) / 2;
    drawPreviewOrb(ctx, cx - w * 0.14, h * 0.82, smallR * 1.55, '#d79dff');
    drawPreviewOrb(ctx, cx + w * 0.16, h * 0.85, smallR * 1.2, '#ff9be4');
    if (k > 0.6) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var gg = ctx.createRadialGradient(cx, h * 0.8, 2, cx, h * 0.8, w * 0.24);
      gg.addColorStop(0, 'rgba(255,220,255,' + (k - 0.6) * 1.4 + ')');
      gg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(cx, h * 0.8, w * 0.24, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  function drawPreviewOrb(ctx, x, y, r, color) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var gg = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.6);
    gg.addColorStop(0, color + 'aa');
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    var grad = ctx.createRadialGradient(x - r * 0.34, y - r * 0.38, r * 0.1, x, y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.3, color);
    grad.addColorStop(1, 'rgba(20,10,40,.95)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  GL.register({
    id: 'merge',
    title: '네온 머지',
    icon: '🔮',
    genre: 'puzzle',
    accent: '#c9a7ff',
    isNew: true,
    desc: '구슬을 떨어뜨려 같은 단계끼리 합체! 10단계 프리즘 코어와 연쇄 콤보.',
    keywords: '머지 수박 합체 물리 퍼즐 구슬 프리즘 merge',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
