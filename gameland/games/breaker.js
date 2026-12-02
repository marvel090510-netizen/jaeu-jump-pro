/* ============================================================
   🧱 네온 브레이커 — GameLand 모듈
   60fps 물리 벽돌깨기 · 스테이지 패턴 · 파워업 · 콤보 · 파티클
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var POWERS = {
    multi: { ico: '⚡', color: '#3ee7ff', label: '멀티볼' },
    wide: { ico: '↔️', color: '#5affc8', label: '와이드 패들' },
    fire: { ico: '🔥', color: '#ff9f5a', label: '파이어볼' },
    life: { ico: '❤️', color: '#ff5f7e', label: '라이프 +1' }
  };

  function create(root, api) {
    root.innerHTML =
      '<div class="bk-wrap">' +
        '<div class="bk-stage">' +
          '<div class="bk-frame" id="bkFrame">' +
          '<canvas class="bk-canvas" aria-label="네온 브레이커"></canvas>' +
          '<div class="bk-hud">' +
            '<div class="bk-hud-left">' +
              '<span class="gm-pill" id="bkStagePill">STAGE 1</span>' +
              '<span class="gm-pill" id="bkScorePill">0점</span>' +
            '</div>' +
            '<div class="bk-hud-right">' +
              '<span class="gm-pill" id="bkLivesPill">❤️❤️❤️</span>' +
              '<span class="gm-pill" id="bkComboPill" style="display:none">×1.0</span>' +
            '</div>' +
          '</div>' +
          '<div class="bk-combo" id="bkComboFx"></div>' +
          '<div class="bk-ready" id="bkReady">' +
            '<div class="bk-ready-card">' +
              '<h4>🧱 네온 브레이커</h4>' +
              '<p>드래그로 패들을 움직여 공을 튕겨 벽돌을 부수세요. <b>⚡멀티볼 · ↔️와이드 · 🔥파이어볼 · ❤️라이프</b> 캡슐을 잡으면 파워업! 벽돌을 연속으로 부수면 콤보 배수가 올라가요.</p>' +
              '<button class="gm-btn gm-btn-primary" id="bkStart" type="button">▶ 시작하기</button>' +
              '<p style="margin-top:10px;opacity:.7">터치 드래그 · 마우스 · ←/→ 키 · 하단 버튼</p>' +
            '</div>' +
          '</div>' +
          '</div>' +
        '</div>' +
        '<div class="bk-bottom">' +
          '<div class="bk-pads">' +
            '<button class="bk-pad" id="bkPadL" type="button" aria-label="왼쪽">◀</button>' +
            '<button class="bk-pad" id="bkPadR" type="button" aria-label="오른쪽">▶</button>' +
          '</div>' +
          '<p class="bk-tips">벽돌을 다 부수면 다음 스테이지<br>공을 놓치면 ❤️ 하나가 사라져요</p>' +
        '</div>' +
      '</div>';

    var stageEl = root.querySelector('.bk-stage');
    var frameEl = root.querySelector('#bkFrame');
    var cv = root.querySelector('.bk-canvas');
    var ctx = cv.getContext('2d', { alpha: false });
    var elStage = root.querySelector('#bkStagePill');
    var elScore = root.querySelector('#bkScorePill');
    var elLives = root.querySelector('#bkLivesPill');
    var elComboPill = root.querySelector('#bkComboPill');
    var elComboFx = root.querySelector('#bkComboFx');
    var readyEl = root.querySelector('#bkReady');

    var W = 420, H = 560, dpr = 1;
    var state = 'ready';         // ready | play | clear | over
    var stage = 1;
    var score = 0;
    var lives = 3;
    var combo = 0;
    var bricks = [];
    var balls = [];
    var powerups = [];
    var particles = new GL.fx.Particles(360);
    var shaker = new GL.fx.Shaker();
    var paddle = { x: W / 2, y: H - 26, w: 88, h: 12, targetX: W / 2, vx: 0 };
    var keys = { left: false, right: false };
    var wideUntil = 0, fireUntil = 0;
    var clearTimer = 0;
    var raf = 0, alive = true, lastTs = 0;
    var acc = 0;
    var STAGE_SPEED = 300;

    /* ---------------- 레이아웃 ---------------- */
    function layout(first) {
      var r = stageEl.getBoundingClientRect();
      var maxW = Math.min(r.width - 4, r.height * 0.69, 720);
      var nw = Math.max(240, Math.floor(maxW));
      var nh = Math.max(300, Math.floor(Math.min(r.height - 2, nw * 1.45)));
      var sx = W ? nw / W : 1, sy = H ? nh / H : 1;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = nw; H = nh;
      cv.style.width = W + 'px';
      cv.style.height = H + 'px';
      frameEl.style.width = W + 'px';
      frameEl.style.height = H + 'px';
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      if (!first && bricks.length) {
        hitsRescale(sx, sy);
      } else {
        paddle.w = Math.max(70, W * 0.19);
        paddle.h = Math.max(9, H * 0.021);
        paddle.y = H - Math.max(20, H * 0.048);
        paddle.x = W / 2; paddle.targetX = W / 2;
      }
    }

    function hitsRescale(sx, sy) {
      var s = Math.min(sx, sy);
      bricks.forEach(function (b) { b.x *= sx; b.y *= sy; b.w *= sx; b.h *= sy; });
      balls.forEach(function (b) { b.x *= sx; b.y *= sy; b.r *= s; });
      powerups.forEach(function (p) { p.x *= sx; p.y *= sy; });
      paddle.w *= sx; paddle.h *= sy; paddle.y = H - Math.max(20, H * 0.048);
      paddle.x *= sx; paddle.targetX = paddle.x;
    }

    /* ---------------- 스테이지 빌드 ---------------- */
    function buildStage(n) {
      bricks = [];
      var cols = W < 360 ? 8 : (W < 480 ? 9 : 10);
      var rows = Math.min(9, 5 + Math.floor((n - 1) / 2));
      var padX = Math.max(8, W * 0.045);
      var top = Math.max(52, H * 0.10);
      var bw = (W - padX * 2) / cols;
      var bh = Math.min(bw * 0.52, H * 0.045);
      var gap = Math.max(2, bw * 0.06);
      var pattern = (n - 1) % 5;
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var hp = 1, kind = 'normal';
          if (pattern === 0) {
            hp = (r === 0 && c % 3 === 0) ? 2 : 1;
          } else if (pattern === 1) {
            var d = Math.abs(c - (cols - 1) / 2) + Math.abs(r - (rows - 1) / 2);
            if (d > cols * 0.62) continue;
            hp = d < 1.4 ? 3 : (d < 3 ? 2 : 1);
          } else if (pattern === 2) {
            if ((r + c) % 4 === 0) { kind = 'bomb'; hp = 1; }
            else hp = c % 5 === 0 ? 2 : 1;
          } else if (pattern === 3) {
            if (c % 2 === 1 && r % 2 === 1) continue;
            hp = r === rows - 1 ? 3 : (r % 2 === 0 ? 2 : 1);
          } else {
            hp = Math.min(3, 1 + ((r * cols + c) % 4 === 0 ? 2 : ((r + c) % 3 === 0 ? 1 : 0)));
            if ((r * 7 + c * 3) % 13 === 0) kind = 'bomb';
          }
          if (n === 1) { hp = r === 0 ? 2 : 1; kind = 'normal'; }
          bricks.push({
            x: padX + c * bw + gap / 2,
            y: top + r * (bh + gap * 0.8),
            w: bw - gap, h: bh - gap * 0.4,
            hp: hp, maxHp: hp, kind: kind, alive: true,
            hitAt: -1, hue: (r * cols + c) % 6
          });
        }
      }
      STAGE_SPEED = 290 + (n - 1) * 26;
      elStage.textContent = 'STAGE ' + n;
    }

    /* ---------------- 공/패들 ---------------- */
    function newBall(extra) {
      var sp = STAGE_SPEED * (W / 420) * (1 + (stage - 1) * 0.055); /* v5.0 — 스테이지마다 공이 빨라진다 */
      var ang = -Math.PI / 2 + U.rand(-0.42, 0.42);
      var b = {
        x: paddle.x, y: paddle.y - paddle.h / 2 - 10,
        r: Math.max(5, W * 0.014),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        trail: [], fire: false
      };
      if (extra) { b.vx += U.rand(-40, 40); }
      return b;
    }

    function resetBall() {
      balls = [newBall()];
      powerups = [];
      combo = 0;
      wideUntil = 0;
      paddle.w = Math.max(70, W * 0.19);
      paddle.x = W / 2; paddle.targetX = W / 2;
      updateHud();
    }

    function startGame() {
      stage = 1; score = 0; lives = 3;
      buildStage(stage);
      resetBall();
      state = 'play';
      readyEl.style.display = 'none';
      elStage.textContent = 'STAGE 1';
      updateHud();
      api.addPlay();
      api.sfx.power();
    }

    function nextStage() {
      stage += 1;
      buildStage(stage);
      resetBall();
      state = 'play';
      api.sfx.win();
    }

    /* ---------------- 스코어/HUD ---------------- */
    function multiplier() { return Math.min(6, 1 + Math.floor(combo / 3) * 0.5); }

    function addScore(n) {
      score += Math.round(n);
      updateHud();
    }

    function updateHud() {
      elScore.textContent = U.num(score) + '점';
      var hearts = '';
      for (var i = 0; i < Math.max(3, lives); i++) hearts += i < lives ? '❤️' : '🖤';
      elLives.textContent = hearts;
      var m = multiplier();
      if (combo >= 3) {
        elComboPill.style.display = '';
        elComboPill.textContent = '×' + m.toFixed(1) + ' 콤보';
      } else {
        elComboPill.style.display = 'none';
      }
    }

    function showComboFx(n) {
      elComboFx.textContent = n + ' COMBO!';
      elComboFx.classList.remove('show');
      void elComboFx.offsetWidth;
      elComboFx.classList.add('show');
      api.sfx.combo(n);
    }

    /* ---------------- 벽돌 피격 ---------------- */
    function hitBrick(b, dmg, fromBall) {
      if (!b.alive) return;
      var now = U.now();
      if (now - b.hitAt < 45) return;
      b.hitAt = now;
      b.hp -= dmg;
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (b.hp > 0) {
        api.sfx.brick();
        particles.burst(cx, cy, 6, { colors: ['#ffffff', colorFor(b)[0]], speedMin: 30, speedMax: 120, ttl: 0.32, size: 2.2, grav: 120 });
        return;
      }
      destroyBrick(b, fromBall);
    }

    function colorFor(b) {
      if (b.kind === 'bomb') return ['#ffb066', '#ff6a2b'];
      if (b.maxHp >= 3) return ['#ff7ad9', '#c026d3'];
      if (b.maxHp === 2) return ['#b794ff', '#7c3aed'];
      return ['#6ff2ff', '#0891b2'];
    }

    function destroyBrick(b, fromBall, chain) {
      if (!b.alive) return;
      b.alive = false;
      combo += 1;
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      var col = colorFor(b);
      particles.burst(cx, cy, 14, { colors: [col[0], col[1], '#ffffff'], speedMin: 40, speedMax: 260, ttl: 0.6, size: 3, grav: 420, shape: 'square', drag: 0.94 });
      particles.ring(cx, cy, Math.min(b.w, b.h) * 0.3, Math.min(b.w, b.h) * 1.3, col[0], 0.34, 3);
      addScore((10 + stage * 2) * multiplier());
      api.sfx.smash(Math.min(6, combo));
      shaker.add(2 + Math.min(3, combo * 0.25), 0.12);

      if (combo >= 3) showComboFx(combo);

      if (b.kind === 'bomb') {
        boom(cx, cy);
      }
      if (!chain && Math.random() < 0.16) dropPower(cx, cy);
      checkStageClear();
    }

    function boom(cx, cy) {
      api.sfx.shake();
      shaker.add(9, 0.34);
      particles.ring(cx, cy, 6, Math.max(W, H) * 0.17, '#ffb066', 0.5, 5);
      particles.burst(cx, cy, 34, { colors: ['#ffd166', '#ff8a3d', '#fff1c9'], speedMin: 90, speedMax: 430, ttl: 0.8, size: 3.6, grav: 320 });
      var rad = Math.max(W, H) * 0.16;
      bricks.forEach(function (b) {
        if (!b.alive) return;
        var bx = b.x + b.w / 2, by = b.y + b.h / 2;
        if (Math.hypot(bx - cx, by - cy) < rad) {
          hitBrick(b, 2, true);
        }
      });
    }

    function dropPower(x, y) {
      var keysArr = ['multi', 'wide', 'fire', 'life'];
      var type = keysArr[Math.floor(Math.random() * keysArr.length)];
      if (type === 'life' && lives >= 4) type = 'multi';
      powerups.push({ x: x, y: y, vy: 110, type: type, t: 0 });
    }

    function applyPower(type) {
      var p = POWERS[type];
      api.sfx.power();
      api.toast(p.ico + ' ' + p.label + '!');
      particles.burst(paddle.x, paddle.y, 20, { colors: [p.color, '#ffffff'], speedMin: 40, speedMax: 220, ttl: 0.6, size: 3, grav: 40 });
      shaker.add(3, 0.16);
      if (type === 'multi') {
        var src = balls[0];
        if (src && balls.length < 7) {
          var base = Math.atan2(src.vy, src.vx);
          var sp = Math.hypot(src.vx, src.vy);
          for (var k = -1; k <= 1; k += 2) {
            var a = base + k * 0.42;
            balls.push({ x: src.x, y: src.y, r: src.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, trail: [], fire: src.fire });
          }
        }
      } else if (type === 'wide') {
        wideUntil = U.now() + 12000;
        paddle.w = Math.min(W * 0.42, Math.max(70, W * 0.19) * 1.65);
      } else if (type === 'fire') {
        fireUntil = U.now() + 9000;
        balls.forEach(function (b) { b.fire = true; });
      } else if (type === 'life') {
        lives = Math.min(5, lives + 1);
      }
      updateHud();
    }

    function checkStageClear() {
      if (bricks.some(function (b) { return b.alive; })) return;
      state = 'clear';
      clearTimer = 1.5;
      var bonus = 200 + stage * 60;
      addScore(bonus);
      api.sfx.win();
      particles.burst(W / 2, H * 0.4, 60, { colors: ['#3ee7ff', '#ff56d1', '#ffd166', '#5affc8'], speedMin: 100, speedMax: 480, ttl: 1.2, size: 4, grav: 220 });
      api.toast('STAGE ' + stage + ' CLEAR! +' + bonus);
    }

    /* ---------------- 물리 ---------------- */
    function collideBallBrick(b) {
      for (var i = 0; i < bricks.length; i++) {
        var br = bricks[i];
        if (!br.alive) continue;
        // 빠른 컬링
        if (b.x + b.r < br.x || b.x - b.r > br.x + br.w || b.y + b.r < br.y || b.y - b.r > br.y + br.h) continue;
        var cx = Math.max(br.x, Math.min(b.x, br.x + br.w));
        var cy = Math.max(br.y, Math.min(b.y, br.y + br.h));
        var dx = b.x - cx, dy = b.y - cy;
        var d2 = dx * dx + dy * dy;
        if (d2 > b.r * b.r) continue;

        var fire = b.fire && U.now() < fireUntil;
        hitBrick(br, fire ? 2 : 1, true);
        if (fire) continue;

        // 반사축 결정
        if (Math.abs(dx) > Math.abs(dy)) {
          b.vx = Math.abs(b.vx) * (dx > 0 ? 1 : -1);
          b.x = dx > 0 ? br.x + br.w + b.r + 0.4 : br.x - b.r - 0.4;
        } else {
          b.vy = Math.abs(b.vy) * (dy > 0 ? 1 : -1);
          b.y = dy > 0 ? br.y + br.h + b.r + 0.4 : br.y - b.r - 0.4;
        }
        return true;
      }
      return false;
    }

    function stepBalls(dt) {
      var wide = U.now() < wideUntil;
      if (!wide && paddle.w > Math.max(70, W * 0.19) + 1) paddle.w = Math.max(70, W * 0.19);

      for (var i = balls.length - 1; i >= 0; i--) {
        var b = balls[i];
        var speed = Math.hypot(b.vx, b.vy);
        var maxSp = STAGE_SPEED * 2.1 * (W / 420);
        if (speed > maxSp) { var k = maxSp / speed; b.vx *= k; b.vy *= k; }
        if (speed < STAGE_SPEED * 0.72 * (W / 420)) {
          var k2 = (STAGE_SPEED * 0.72 * (W / 420)) / speed;
          b.vx *= k2; b.vy *= k2;
        }

        // 서브스텝으로 터널링 방지
        var steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / (b.r * 0.7)));
        var sdt = dt / steps;
        for (var s = 0; s < steps; s++) {
          b.x += b.vx * sdt;
          b.y += b.vy * sdt;

          if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); api.sfx.bounce(); }
          else if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); api.sfx.bounce(); }
          if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); api.sfx.bounce(); }

          // 패들
          var py = paddle.y;
          if (b.vy > 0 && b.y + b.r >= py - paddle.h / 2 && b.y - b.r <= py + paddle.h / 2) {
            if (b.x >= paddle.x - paddle.w / 2 - b.r && b.x <= paddle.x + paddle.w / 2 + b.r) {
              var rel = (b.x - paddle.x) / (paddle.w / 2);
              rel = U.clamp(rel, -1, 1);
              var ang = -Math.PI / 2 + rel * 1.02;
              var sp = Math.hypot(b.vx, b.vy) * 1.012;
              sp = Math.min(sp, STAGE_SPEED * 2.15 * (W / 420));
              b.vx = Math.cos(ang) * sp;
              b.vy = Math.sin(ang) * sp;
              b.y = py - paddle.h / 2 - b.r - 0.6;
              combo = 0;
              updateHud();
              api.sfx.bounce();
              particles.burst(b.x, py - paddle.h / 2, 8, { colors: ['#5affc8', '#3ee7ff', '#ffffff'], speedMin: 30, speedMax: 150, ttl: 0.35, size: 2.4, grav: 200, angle: -Math.PI / 2, spread: 2.2 });
              shaker.add(1.6, 0.1);
              if (b.fire) { /* 유지 */ }
            }
          }

          collideBallBrick(b);
        }

        // 트레일
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 7) b.trail.shift();

        // 낙사
        if (b.y - b.r > H) {
          balls.splice(i, 1);
          particles.burst(b.x, H - 4, 14, { colors: ['#ff5f7e', '#ff9f5a'], speedMin: 40, speedMax: 190, ttl: 0.6, size: 3, grav: -60 });
        }
      }

      if (!balls.length && state === 'play') loseLife();
    }

    function loseLife() {
      lives -= 1;
      api.sfx.lose();
      shaker.add(9, 0.4);
      updateHud();
      if (lives <= 0) { gameOver(); return; }
      api.toast('❤️ 라이프 -1 · 남은 ' + lives);
      resetBall();
    }

    function gameOver() {
      state = 'over';
      var reward = score >= 6000 ? 35 : (score >= 2500 ? 20 : (score >= 800 ? 10 : 0));
      if (reward) api.addCoins(reward, '브레이커 ' + U.num(score) + '점');
      var isBest = api.setBest(score);
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (reward ? '🏆' : '🧱') + '</span>' +
          '<h3 class="gm-result-title">게임 오버</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 기록 경신!' : '다시 도전해 볼까요?') + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(score) + '</b></div>' +
            '<div class="gm-result-cell"><small>스테이지</small><b>' + stage + '</b></div>' +
            '<div class="gm-result-cell"><small>코인</small><b>+' + reward + '</b></div>' +
          '</div>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="bkAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="bkLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#bkAgain').addEventListener('click', function () {
        ov.remove();
        startGame();
      });
      ov.querySelector('#bkLeave').addEventListener('click', function () { api.back(); });
    }

    function stepPowerups(dt) {
      for (var i = powerups.length - 1; i >= 0; i--) {
        var p = powerups[i];
        p.t += dt;
        p.y += p.vy * dt;
        if (p.y > paddle.y - paddle.h / 2 - 10 && p.y < paddle.y + paddle.h &&
            p.x > paddle.x - paddle.w / 2 - 14 && p.x < paddle.x + paddle.w / 2 + 14) {
          applyPower(p.type);
          powerups.splice(i, 1);
          continue;
        }
        if (p.y > H + 20) powerups.splice(i, 1);
      }
    }

    function stepPaddle(dt) {
      var speed = W * 1.35;
      var dir = 0;
      if (keys.left) dir -= 1;
      if (keys.right) dir += 1;
      if (dir) paddle.targetX = paddle.x + dir * speed * dt;
      paddle.targetX = U.clamp(paddle.targetX, paddle.w / 2, W - paddle.w / 2);
      var k = 1 - Math.pow(0.0016, dt);
      paddle.x = U.lerp(paddle.x, paddle.targetX, k);
      paddle.x = U.clamp(paddle.x, paddle.w / 2, W - paddle.w / 2);
    }

    /* ---------------- 그리기 ---------------- */
    function draw(ts) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var sh = shaker.offset();
      ctx.save();
      ctx.translate(sh.x, sh.y);

      // 배경
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#080f22');
      g.addColorStop(0.55, '#060a16');
      g.addColorStop(1, '#0a1226');
      ctx.fillStyle = g;
      ctx.fillRect(-20, -20, W + 40, H + 40);

      // 배경 그리드
      ctx.strokeStyle = 'rgba(62,231,255,.055)';
      ctx.lineWidth = 1;
      var gs = 34;
      ctx.beginPath();
      for (var gx = 0; gx < W; gx += gs) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
      for (var gy = 0; gy < H; gy += gs) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
      ctx.stroke();

      // 위험선
      ctx.strokeStyle = 'rgba(255,95,126,.2)';
      ctx.setLineDash([7, 7]);
      ctx.beginPath(); ctx.moveTo(0, H - 6); ctx.lineTo(W, H - 6); ctx.stroke();
      ctx.setLineDash([]);

      drawBricks(ts);
      drawPowerups(ts);
      drawPaddle(ts);
      drawBalls(ts);

      particles.update(1 / 60);
      particles.draw(ctx);
      ctx.restore();

      // 프레임
      ctx.strokeStyle = 'rgba(120,180,255,.18)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, W - 2, H - 2);
    }

    function drawBricks(ts) {
      for (var i = 0; i < bricks.length; i++) {
        var b = bricks[i];
        if (!b.alive) continue;
        var col = colorFor(b);
        var r = Math.min(5, b.h * 0.35);
        var gg = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
        gg.addColorStop(0, col[0]);
        gg.addColorStop(1, col[1]);
        ctx.save();
        ctx.shadowColor = col[0];
        ctx.shadowBlur = 12;
        ctx.fillStyle = gg;
        roundRect(b.x, b.y, b.w, b.h, r);
        ctx.fill();
        ctx.restore();

        // 상단 하이라이트
        ctx.fillStyle = 'rgba(255,255,255,.34)';
        roundRect(b.x + 1.5, b.y + 1.2, b.w - 3, Math.max(1.5, b.h * 0.22), r * 0.7);
        ctx.fill();

        // 강화 표시
        if (b.maxHp > 1) {
          ctx.fillStyle = 'rgba(8,10,20,.55)';
          for (var hpi = 0; hpi < b.maxHp; hpi++) {
            ctx.beginPath();
            ctx.arc(b.x + b.w / 2 + (hpi - (b.maxHp - 1) / 2) * (b.h * 0.3), b.y + b.h * 0.62, Math.max(1.2, b.h * 0.07), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (b.kind === 'bomb') {
          ctx.font = Math.round(b.h * 0.62) + 'px system-ui';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('💥', b.x + b.w / 2, b.y + b.h / 2 + 1);
        }
        // 피격 플래시
        var dtHit = U.now() - b.hitAt;
        if (dtHit < 120 && b.hitAt > 0) {
          ctx.fillStyle = 'rgba(255,255,255,' + (1 - dtHit / 120) * 0.65 + ')';
          roundRect(b.x, b.y, b.w, b.h, r);
          ctx.fill();
        }
      }
    }

    function roundRect(x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function drawPaddle(ts) {
      var x = paddle.x - paddle.w / 2, y = paddle.y - paddle.h / 2;
      var wide = U.now() < wideUntil;
      var g = ctx.createLinearGradient(x, y, x + paddle.w, y + paddle.h);
      g.addColorStop(0, wide ? '#7dffd4' : '#8ff0ff');
      g.addColorStop(0.5, wide ? '#35e0a8' : '#3ee7ff');
      g.addColorStop(1, wide ? '#14b98a' : '#1a9fd1');
      ctx.save();
      ctx.shadowColor = wide ? '#5affc8' : '#3ee7ff';
      ctx.shadowBlur = 20;
      ctx.fillStyle = g;
      roundRect(x, y, paddle.w, paddle.h, paddle.h * 0.5);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      roundRect(x + 3, y + 1.4, paddle.w - 6, paddle.h * 0.3, paddle.h * 0.2);
      ctx.fill();
    }

    function drawBalls(ts) {
      var fireOn = U.now() < fireUntil;
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        // 트레일
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (var t = 0; t < b.trail.length; t++) {
          var p = b.trail[t];
          var a = (t / b.trail.length) * 0.35;
          ctx.fillStyle = b.fire && fireOn ? 'rgba(255,159,90,' + a + ')' : 'rgba(127,243,255,' + a + ')';
          ctx.beginPath();
          ctx.arc(p.x, p.y, b.r * (0.35 + t / b.trail.length * 0.7), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        var col = (b.fire && fireOn) ? ['#fff1c9', '#ff9f5a', '#ff6a2b'] : ['#ffffff', '#9df3ff', '#3ee7ff'];
        var g = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.15, b.x, b.y, b.r);
        g.addColorStop(0, col[0]);
        g.addColorStop(0.55, col[1]);
        g.addColorStop(1, col[2]);
        ctx.save();
        ctx.shadowColor = col[1];
        ctx.shadowBlur = 22;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    function drawPowerups(ts) {
      for (var i = 0; i < powerups.length; i++) {
        var p = powerups[i];
        var info = POWERS[p.type];
        var r = Math.max(12, W * 0.032);
        var bob = Math.sin(p.t * 8) * 2;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var g = ctx.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, r * 1.7);
        g.addColorStop(0, info.color + '99');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y + bob, r * 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.fillStyle = 'rgba(8,14,28,.9)';
        ctx.strokeStyle = info.color;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y + bob, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.font = Math.round(r * 1.15) + 'px system-ui';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(info.ico, p.x, p.y + bob + 1);
        ctx.restore();
      }
    }

    /* ---------------- 루프 ---------------- */
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; draw(ts); return; }
      var dt = Math.min(0.045, (ts - lastTs) / 1000);
      lastTs = ts;

      // 파워업/화면 흔들림 갱신
      shaker.update(dt);

      if (state === 'play') {
        stepPaddle(dt);
        // 고정 스텝
        acc += dt;
        var fixed = 1 / 120;
        var guard = 0;
        while (acc >= fixed && guard < 8) {
          stepBalls(fixed);
          acc -= fixed;
          guard++;
        }
        stepPowerups(dt);
      } else if (state === 'clear') {
        stepPaddle(dt);
        stepPowerups(dt);
        clearTimer -= dt;
        if (clearTimer <= 0) nextStage();
      } else if (state === 'ready') {
        // 대기 중 살짝 흔들리는 패들
        paddle.x = W / 2 + Math.sin(ts / 900) * W * 0.06;
        paddle.targetX = paddle.x;
      }

      draw(ts);
      particles.update(dt);
    }

    /* ---------------- 입력 ---------------- */
    function pointerX(e) {
      var r = cv.getBoundingClientRect();
      return (e.clientX - r.left) * (W / r.width);
    }

    var dragging = false;
    cv.addEventListener('pointerdown', function (e) {
      dragging = true;
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      paddle.targetX = pointerX(e);
      if (state === 'ready') {
        // 준비 화면에서도 시작 버튼만 반응
      }
    });
    cv.addEventListener('pointermove', function (e) {
      if (state !== 'play' && state !== 'clear' && state !== 'ready') return;
      if (e.pointerType === 'mouse' && !dragging) { paddle.targetX = pointerX(e); return; }
      if (dragging) paddle.targetX = pointerX(e);
    });
    cv.addEventListener('pointerup', function () { dragging = false; });
    cv.addEventListener('pointercancel', function () { dragging = false; });

    function bindHold(el, key) {
      var down = function (e) { e.preventDefault(); keys[key] = true; el.classList.add('is-on'); };
      var up = function () { keys[key] = false; el.classList.remove('is-on'); };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('pointercancel', up);
    }
    bindHold(root.querySelector('#bkPadL'), 'left');
    bindHold(root.querySelector('#bkPadR'), 'right');

    function onKey(e) {
      if (e.target && /input|textarea/i.test(e.target.tagName)) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; e.preventDefault(); }
      else if (k === ' ' || k === 'Enter') {
        if (state === 'ready') { e.preventDefault(); startGame(); }
      }
    }
    function onKeyUp(e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
      if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);

    root.querySelector('#bkStart').addEventListener('click', function () {
      api.sfx.unlock();
      startGame();
    });

    /* ---------------- 시작 ---------------- */
    layout(true);
    buildStage(1);
    paddle.x = W / 2; paddle.targetX = W / 2;
    updateHud();
    raf = requestAnimationFrame(loop);

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(false); });
      ro.observe(stageEl);
    }

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('keyup', onKeyUp);
        root.textContent = '';
      },
      pause: function () { keys.left = keys.right = false; },
      resize: function () { layout(false); },
      __qa: {
        state: function () {
          return {
            state: state, stage: stage, score: score, lives: lives, combo: combo,
            bricksLeft: bricks.filter(function (b) { return b.alive; }).length,
            balls: balls.length, powerups: powerups.length,
            paddleW: paddle.w, paddleX: paddle.x, W: W, H: H,
            ball: balls[0] ? { x: balls[0].x, y: balls[0].y, vx: balls[0].vx, vy: balls[0].vy } : null
          };
        },
        start: startGame,
        setPaddle: function (x) { paddle.targetX = U.clamp(x, paddle.w / 2, W - paddle.w / 2); },
        givePower: applyPower,
        dropPowerAt: function (x, y, type) { powerups.push({ x: x, y: y, vy: 60, type: type, t: 0 }); },
        clearBricks: function () { bricks.forEach(function (b) { b.alive = false; }); state = 'play'; checkStageClear(); },
        forceOver: function () { lives = 0; gameOver(); }
      }
    };
  }

  /* ---------- 카드 프리뷰 ---------- */
  function preview(ctx, w, h, t, def) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#08122a');
    g.addColorStop(1, '#05080f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var cols = 7, rows = 4;
    var pad = w * 0.07;
    var bw = (w - pad * 2) / cols;
    var bh = bw * 0.44;
    var top = h * 0.16;
    var palette = [['#6ff2ff', '#0891b2'], ['#b794ff', '#7c3aed'], ['#ff7ad9', '#c026d3'], ['#ffd166', '#f59e0b']];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var i = r * cols + c;
        var alive = ((i + Math.floor(t / 620)) % 11) !== 0;
        if (!alive) continue;
        var col = palette[(r + c) % palette.length];
        var x = pad + c * bw + 2, y = top + r * (bh + 4);
        var gg = ctx.createLinearGradient(x, y, x, y + bh - 3);
        gg.addColorStop(0, col[0]); gg.addColorStop(1, col[1]);
        ctx.fillStyle = gg;
        roundRectP(ctx, x, y, bw - 4, bh - 3, 3);
        ctx.fill();
      }
    }
    // 공
    var bx = w * (0.5 + Math.sin(t / 700) * 0.32);
    var by = h * (0.62 + Math.cos(t / 520) * 0.16);
    ctx.save();
    ctx.shadowColor = '#9df3ff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#eafcff';
    ctx.beginPath(); ctx.arc(bx, by, Math.max(3, w * 0.014), 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 패들
    var px = w * (0.5 + Math.sin(t / 900) * 0.22);
    var pw = w * 0.2;
    ctx.save();
    ctx.shadowColor = '#3ee7ff';
    ctx.shadowBlur = 14;
    var pg = ctx.createLinearGradient(px - pw / 2, 0, px + pw / 2, 0);
    pg.addColorStop(0, '#8ff0ff'); pg.addColorStop(1, '#1a9fd1');
    ctx.fillStyle = pg;
    roundRectP(ctx, px - pw / 2, h - h * 0.13, pw, Math.max(5, h * 0.03), 4);
    ctx.fill();
    ctx.restore();

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  function roundRectP(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  GL.register({
    id: 'breaker',
    title: '네온 브레이커',
    icon: '🧱',
    genre: 'action',
    accent: '#3ee7ff',
    desc: '60fps 정밀 물리 벽돌깨기. 강화·폭발 벽돌과 파워업 4종, 콤보 배수 연출.',
    keywords: '브레이커 벽돌깨기 breakout 벽돌 액션 아케이드 공 튕기기',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
