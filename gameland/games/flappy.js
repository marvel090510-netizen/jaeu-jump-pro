/* ============================================================
   🐦 네온 플래피 — GameLand 모듈
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지(레터박스)
   • 탭/클릭/Space/↑ 로 날갯짓 · 기둥 통과 +1 · 정중앙 통과 PERFECT +3 · 연속 PERFECT 콤보
   • 점점 빨라지고 틈이 좁아짐 · 별 조각(코인) 수집 · 3겹 시차 배경
   • 파티클 · 화면 흔들림 · api.sfx 합성음 · 코인 · 최고 기록 · ⏸ 버튼 · 프리뷰
   • destroy() 에서 rAF·모든 리스너 해제, 가로 스크롤 0
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;
  var TAU = Math.PI * 2;

  /* ---------------- 무대 기하 ---------------- */
  var VW = 480, VH = 854;
  var GROUND_Y = 768;
  var BIRD_X = 140, BIRD_R = 15;
  var GRAV = 1550, FLAP_V = -500, MAX_FALL = 760;
  var PIPE_W = 72;
  var SPACING = 262;
  var SPEED0 = 186, SPEED_MAX = 270;
  var GAP0 = 216, GAP_MIN = 168;
  var TOP_MARGIN = 96, BOTTOM_MARGIN = 84;

  function coinReward(s) {
    if (s >= 80) return 24;
    if (s >= 55) return 16;
    if (s >= 35) return 10;
    if (s >= 22) return 6;
    if (s >= 12) return 3;
    if (s >= 5) return 1;
    return 0;
  }

  /* ---------------- 카드 프리뷰 ---------------- */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a1030'); g.addColorStop(1, '#2a1250');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var pw = w * 0.16, gap = h * 0.34;
    var off = (t * 38) % (w * 0.6);
    for (var i = 0; i < 3; i++) {
      var x = w - i * w * 0.6 + off - pw;
      var cy = h * (0.42 + 0.14 * Math.sin(i * 2.1 + 1));
      ctx.fillStyle = 'rgba(80,255,200,.18)';
      ctx.strokeStyle = '#4fffd0'; ctx.lineWidth = 1.5;
      ctx.shadowColor = '#4fffd0'; ctx.shadowBlur = 8;
      ctx.fillRect(x, 0, pw, cy - gap / 2); ctx.strokeRect(x, 0, pw, cy - gap / 2);
      ctx.fillRect(x, cy + gap / 2, pw, h); ctx.strokeRect(x, cy + gap / 2, pw, h);
    }
    ctx.shadowBlur = 0;
    var by = h * 0.45 + Math.sin(t * 3.2) * h * 0.14;
    ctx.fillStyle = '#ffe45e'; ctx.shadowColor = '#ffb000'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(w * 0.26, by, Math.max(5, h * 0.06), 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
  }

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<style>' +
      '.fl-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px)}' +
      '.fl-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden}' +
      '.fl-frame{position:relative;display:block;margin:0 auto;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px rgba(120,160,255,.24),0 26px 64px -34px #000}' +
      '.fl-canvas{display:block;border-radius:18px;touch-action:none;background:#0a1030}' +
      '.fl-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;pointer-events:none;z-index:3}' +
      '.fl-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
      '.fl-col.r{justify-content:flex-end}' +
      '.fl-hud .gm-pill{background:rgba(8,10,30,.7);border-color:rgba(120,160,255,.32);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
      '.fl-combo{color:#ffd166;border-color:rgba(255,209,102,.42) !important}' +
      '.fl-pause{pointer-events:auto;cursor:pointer;color:#e6eeff;font-size:12px;padding:3px 9px}' +
      '.fl-ready{position:absolute;inset:0;z-index:6;display:grid;place-items:center;padding:14px;background:radial-gradient(620px 480px at 50% 44%,rgba(8,10,34,.5),rgba(2,4,14,.9))}' +
      '.fl-ready[hidden]{display:none}' +
      '.fl-card{width:min(360px,100%);text-align:center;padding:16px 16px 14px;border-radius:20px;background:linear-gradient(180deg,rgba(24,28,68,.96),rgba(6,8,24,.98));border:1px solid rgba(120,160,255,.32);box-shadow:0 30px 70px -34px #000,inset 0 1px 0 rgba(255,255,255,.08)}' +
      '.fl-ico{display:block;font-size:32px;line-height:1;filter:drop-shadow(0 0 16px rgba(255,214,90,.9))}' +
      '.fl-card h4{margin:7px 0 8px;font-size:18px;letter-spacing:-.03em}' +
      '.fl-card h4 em{font-style:normal;font-size:8.5px;letter-spacing:.16em;color:#ffe08a;vertical-align:2px;margin-left:5px;opacity:.85}' +
      '.fl-card p{margin:0 0 10px;font-size:11.5px;line-height:1.7;color:#a9b4d8}' +
      '.fl-card p b{color:#fff0c2}' +
      '.fl-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:11px}' +
      '.fl-keys span{font-size:9.5px;padding:3px 7px;border-radius:7px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#cfe0ff}' +
      '.fl-start{padding:10px 24px;font-size:13px;width:100%}' +
      '.fl-tips{margin:0;font-size:10px;color:#7f88b0;text-align:center;line-height:1.4}' +
      '</style>' +
      '<div class="fl-wrap">' +
        '<div class="fl-stage" id="flStage">' +
          '<div class="fl-frame" id="flFrame">' +
            '<canvas class="fl-canvas" id="flCanvas" aria-label="네온 플래피">탭해서 날아올라 기둥 사이를 통과하세요.</canvas>' +
            '<div class="fl-hud">' +
              '<div class="fl-col">' +
                '<span class="gm-pill" id="flScore">0점</span>' +
                '<span class="gm-pill fl-combo" id="flCombo" style="display:none">PERFECT ×1</span>' +
              '</div>' +
              '<div class="fl-col r">' +
                '<span class="gm-pill" id="flBest">🏆 0</span>' +
                '<button class="gm-pill fl-pause" id="flPause" type="button" aria-label="일시정지">⏸</button>' +
              '</div>' +
            '</div>' +
            '<div class="fl-ready" id="flReady">' +
              '<div class="fl-card">' +
                '<span class="fl-ico">🐦</span>' +
                '<h4>네온 플래피<em>NEON FLAPPY</em></h4>' +
                '<p><b>화면을 탭</b>할 때마다 한 번 날갯짓해요.<br>' +
                '기둥 사이 <b>틈의 한가운데</b>를 지나면 PERFECT 보너스!<br>' +
                '⭐ 별 조각을 먹으면 보너스 점수.<br>' +
                '갈수록 빨라지고 틈이 좁아져요.</p>' +
                '<div class="fl-keys"><span>👆 탭 = 날기</span><span>Space · ↑</span><span>P 일시정지</span></div>' +
                '<button class="gm-btn gm-btn-primary fl-start" id="flStart" type="button">▶ 시작</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="fl-tips">통과 +1 · PERFECT +3 · 별 조각 +2 · 연속 PERFECT는 보너스가 커져요</p>' +
      '</div>';

    var stageEl = root.querySelector('#flStage');
    var frameEl = root.querySelector('#flFrame');
    var cv = root.querySelector('#flCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#flScore');
    var elCombo = root.querySelector('#flCombo');
    var elBest = root.querySelector('#flBest');
    var elReady = root.querySelector('#flReady');
    var elPause = root.querySelector('#flPause');

    var particles = new GL.fx.Particles(260);
    var shaker = new GL.fx.Shaker();

    /* ---------------- 상태 ---------------- */
    var S = {
      phase: 'ready',   // ready | run | over
      paused: false,
      y: 400, vy: 0, rot: 0, wing: 0,
      pipes: [], stars: [], dist: 0, speed: SPEED0,
      score: 0, passed: 0, combo: 0, maxCombo: 0, perfects: 0, starsGot: 0,
      lastCenterY: 400, flash: 0, floats: [], t: 0, started: false, deadBy: ''
    };

    /* ---------------- 배경 ---------------- */
    var bgStars = [];
    for (var i = 0; i < 60; i++) {
      bgStars.push({ x: Math.random() * VW, y: Math.random() * (GROUND_Y - 120), s: Math.random() < 0.2 ? 2 : 1, a: 0.2 + Math.random() * 0.6, tw: Math.random() * TAU, sp: 0.6 + Math.random() * 1.8 });
    }
    var city = [];   // 두 겹의 먼 도시 실루엣
    for (var layer = 0; layer < 2; layer++) {
      var arr = [], x = 0;
      while (x < VW * 2) {
        var w = 28 + Math.random() * 46;
        arr.push({ x: x, w: w, h: 40 + Math.random() * (layer ? 90 : 150), win: Math.random() });
        x += w + 4 + Math.random() * 10;
      }
      city.push(arr);
    }

    /* ---------------- 레이아웃 ---------------- */
    var dpr = 1, cssW = 0, cssH = 0, scale = 1, base = 1;
    var skyGrad = null, vignette = null;
    function layout() {
      var aw = Math.max(140, stageEl.clientWidth - 4);
      var ah = Math.max(180, stageEl.clientHeight - 2);
      var sc = Math.min(aw / VW, ah / VH);
      cssW = Math.max(1, Math.floor(VW * sc));
      cssH = Math.max(1, Math.floor(VH * sc));
      scale = cssW / VW;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      base = dpr * scale;
      cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
      frameEl.style.width = cssW + 'px'; frameEl.style.height = cssH + 'px';
      cv.width = Math.max(1, Math.round(cssW * dpr));
      cv.height = Math.max(1, Math.round(cssH * dpr));
      skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      skyGrad.addColorStop(0, '#070a24');
      skyGrad.addColorStop(0.55, '#1b1250');
      skyGrad.addColorStop(1, '#4a1b6a');
      vignette = ctx.createRadialGradient(VW / 2, VH * 0.45, VH * 0.25, VW / 2, VH * 0.45, VH * 0.8);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,.5)');
    }

    /* ---------------- 유틸 ---------------- */
    function gapSize() { return Math.max(GAP_MIN, GAP0 - S.passed * 1.6); }
    function updateHud() {
      elScore.textContent = U.num(S.score) + '점';
      elBest.textContent = '🏆 ' + U.num(Math.max(api.getBest() || 0, S.score));
      if (S.combo >= 2) {
        elCombo.style.display = '';
        elCombo.textContent = 'PERFECT ×' + S.combo;
      } else elCombo.style.display = 'none';
    }
    function floatText(x, y, text, color) { S.floats.push({ x: x, y: y, text: text, color: color || '#fff', t: 0, ttl: 0.8 }); }

    function spawnPipe(x) {
      var gap = gapSize();
      var lo = TOP_MARGIN + gap / 2, hi = GROUND_Y - BOTTOM_MARGIN - gap / 2;
      var c = U.clamp(S.lastCenterY + U.rand(-190, 190), lo, hi);
      S.lastCenterY = c;
      var p = { x: x, c: c, gap: gap, passed: false };
      S.pipes.push(p);
      // 별 조각: 가끔 틈과 틈 사이 중간에
      if (Math.random() < 0.45) {
        S.stars.push({ x: x + SPACING / 2 + PIPE_W / 2, y: U.clamp(c + U.rand(-120, 120), 150, GROUND_Y - 120), got: false, ph: Math.random() * TAU });
      }
    }

    /* ---------------- 흐름 ---------------- */
    function resetGame() {
      S.y = 400; S.vy = 0; S.rot = 0; S.wing = 0;
      S.pipes.length = 0; S.stars.length = 0; S.dist = 0; S.speed = SPEED0;
      S.score = 0; S.passed = 0; S.combo = 0; S.maxCombo = 0; S.perfects = 0; S.starsGot = 0;
      S.lastCenterY = 400; S.flash = 0; S.floats.length = 0; S.t = 0; S.started = false; S.deadBy = '';
      S.paused = false;
      particles.clear(); shaker.t = 0; shaker.mag = 0;
      spawnPipe(VW + 140);
      while (S.pipes[S.pipes.length - 1].x < VW + 140 + SPACING * 2) spawnPipe(S.pipes[S.pipes.length - 1].x + SPACING);
      updateHud();
    }

    function startGame() {
      resetGame();
      S.phase = 'run';
      elReady.hidden = true;
      var ov = frameEl.querySelector('.gm-overlay');
      if (ov) ov.remove();
      api.addPlay();
      api.sfx.unlock();
      api.sfx.power();
      flap();
    }

    function flap() {
      if (S.phase !== 'run' || S.paused) return;
      S.started = true;
      S.vy = FLAP_V;
      S.wing = 1;
      api.sfx.bounce();
      particles.burst(BIRD_X - 8, S.y + 8, 5, { colors: ['#ffe45e', '#fff7b0', '#ff9bd5'], angle: Math.PI * 0.75, spread: 1.2, speedMin: 40, speedMax: 150, ttl: 0.35, size: 2.6, grav: 120 });
    }

    function die(why) {
      if (S.phase !== 'run') return;
      S.phase = 'over';
      S.deadBy = why;
      particles.burst(BIRD_X, S.y, 34, { colors: ['#ffe45e', '#ff4d7e', '#fff', '#ffb000'], speedMin: 90, speedMax: 380, ttl: 0.8, size: 4, grav: 200, shape: 'square' });
      particles.ring(BIRD_X, S.y, 6, 120, '#ff4d7e', 0.5, 5);
      shaker.add(14, 0.4);
      S.flash = 1;
      api.sfx.boom(true);
      var reward = coinReward(S.score);
      var isBest = S.score > 0 ? api.setBest(S.score) : false;
      if (reward) api.addCoins(reward, '네온 플래피 ' + U.num(S.score) + '점');
      updateHud();
      if (overTimer) clearTimeout(overTimer);
      overTimer = setTimeout(function () { overTimer = 0; if (alive && S.phase === 'over') showResult(isBest, reward); }, 650);
    }

    function showResult(isBest, reward) {
      if (frameEl.querySelector('.gm-overlay')) return;
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '🐦') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '추락!') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : (S.deadBy === 'ground' ? '땅에 닿았어요. 너무 오래 떨어지지 마세요!' : '기둥에 부딪혔어요. 틈의 한가운데를 노려 보세요!')) + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(S.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>통과</small><b>' + S.passed + '개</b></div>' +
            '<div class="gm-result-cell"><small>최대 PERFECT</small><b>×' + S.maxCombo + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            '최고 기록 ' + U.num(api.getBest() || 0) + '점' + (reward ? ' · 코인 +' + reward : '') +
            (S.starsGot ? ' · 별 조각 ' + S.starsGot : '') +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="flAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="flLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#flAgain').addEventListener('click', function () { ov.remove(); startGame(); });
      ov.querySelector('#flLeave').addEventListener('click', function () { api.back(); });
    }

    /* ---------------- 업데이트 ---------------- */
    function update(dt) {
      S.t += dt;
      S.wing = Math.max(0, S.wing - dt * 5);
      if (S.started) {
        S.vy = Math.min(MAX_FALL, S.vy + GRAV * dt);
        S.y += S.vy * dt;
        S.speed = Math.min(SPEED_MAX, SPEED0 + S.passed * 2.2);
        var mv = S.speed * dt;
        S.dist += mv;
        for (var i = 0; i < S.pipes.length; i++) S.pipes[i].x -= mv;
        for (var j = 0; j < S.stars.length; j++) S.stars[j].x -= mv;
      } else {
        // 시작 직후 대기 호버링
        S.y += Math.sin(S.t * 5) * 0.6;
      }
      S.rot = U.clamp(S.vy / 700, -0.5, 1.1);
      if (S.y < BIRD_R) { S.y = BIRD_R; if (S.vy < 0) S.vy = 0; }
      // 트레일
      if (S.started && Math.random() < 0.6) particles.spawn(BIRD_X - 12, S.y + U.rand(-4, 4), { vx: -50, vy: U.rand(-10, 10), ttl: 0.3, size: 3, color: 'rgba(255,214,90,.8)', grav: 0, drag: 0.94 });

      // 기둥 정리/보충
      while (S.pipes.length && S.pipes[0].x + PIPE_W < -20) S.pipes.shift();
      while (S.stars.length && S.stars[0].x < -30) S.stars.shift();
      while (S.pipes[S.pipes.length - 1].x < VW + SPACING) spawnPipe(S.pipes[S.pipes.length - 1].x + SPACING);

      // 충돌 / 통과
      if (S.y + BIRD_R >= GROUND_Y) { S.y = GROUND_Y - BIRD_R; die('ground'); return; }
      for (var k = 0; k < S.pipes.length; k++) {
        var p = S.pipes[k];
        var top = p.c - p.gap / 2, bot = p.c + p.gap / 2;
        var hit = BIRD_R - 2;   // 약간 관대한 판정
        if (BIRD_X + hit > p.x && BIRD_X - hit < p.x + PIPE_W) {
          if (S.y - hit < top || S.y + hit > bot) { die('pipe'); return; }
        }
        if (!p.passed && p.x + PIPE_W < BIRD_X - BIRD_R) {
          p.passed = true;
          S.passed++;
          var off = Math.abs(S.y - p.c);
          var perfect = off <= p.gap * 0.14;
          var gain;
          if (perfect) {
            S.combo++; S.perfects++;
            if (S.combo > S.maxCombo) S.maxCombo = S.combo;
            gain = 1 + 2 + Math.min(S.combo - 1, 4);
            api.sfx.combo(S.combo);
            particles.ring(BIRD_X, S.y, 6, 70, '#ffe45e', 0.45, 4);
            particles.burst(BIRD_X, S.y, 12, { colors: ['#ffe45e', '#fff7b0'], speedMin: 60, speedMax: 240, ttl: 0.5, size: 3, shape: 'spark' });
            floatText(BIRD_X + 30, S.y - 28, 'PERFECT +' + gain, '#ffe45e');
          } else {
            S.combo = 0;
            gain = 1;
            api.sfx.tap();
            floatText(BIRD_X + 30, S.y - 28, '+1', '#cfe0ff');
          }
          S.score += gain;
          updateHud();
        }
      }
      // 별 조각
      for (var m = 0; m < S.stars.length; m++) {
        var st = S.stars[m];
        if (st.got) continue;
        var dx = st.x - BIRD_X, dy = st.y - S.y;
        if (dx * dx + dy * dy < (BIRD_R + 14) * (BIRD_R + 14)) {
          st.got = true; S.starsGot++; S.score += 2;
          particles.burst(st.x, st.y, 16, { colors: ['#ffe45e', '#fff', '#8affc8'], speedMin: 60, speedMax: 260, ttl: 0.55, size: 3, shape: 'spark' });
          particles.ring(st.x, st.y, 4, 54, '#ffe45e', 0.4, 3);
          api.sfx.merge(5);
          floatText(st.x, st.y - 20, '+2 ⭐', '#ffe45e');
          updateHud();
        }
      }
    }

    /* ---------------- 입력 ---------------- */
    function onPointerDown(e) {
      e.preventDefault();
      api.sfx.unlock();
      if (S.phase === 'ready') { startGame(); return; }
      if (S.phase === 'run') {
        if (S.paused) { S.paused = false; return; }
        flap();
      }
    }
    function onKeyDown(e) {
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var k = e.key;
      if (k === ' ' || k === 'Spacebar' || k === 'ArrowUp' || k === 'w' || k === 'W') {
        e.preventDefault();
        if (S.phase === 'run') { if (S.paused) S.paused = false; else flap(); }
        else if (S.phase === 'ready') startGame();
      } else if (k === 'p' || k === 'P') {
        if (S.phase === 'run') S.paused = !S.paused;
      }
    }
    function onVis() { if (document.hidden && S.phase === 'run') S.paused = true; }
    function onPauseBtn(e) {
      e.stopPropagation();
      if (S.phase === 'run') S.paused = !S.paused;
    }
    cv.addEventListener('pointerdown', onPointerDown, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);
    elPause.addEventListener('click', onPauseBtn);
    var elStart = root.querySelector('#flStart');
    function onStartBtn() { startGame(); }
    elStart.addEventListener('click', onStartBtn);

    /* ---------------- 그리기 ---------------- */
    function rr(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }

    function drawBackground() {
      ctx.fillStyle = skyGrad || '#1b1250';
      ctx.fillRect(0, 0, VW, VH);
      for (var i = 0; i < bgStars.length; i++) {
        var s = bgStars[i];
        ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(S.t * s.sp + s.tw));
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }
      ctx.globalAlpha = 1;
      // 달
      ctx.save();
      ctx.shadowColor = '#ffd9f5'; ctx.shadowBlur = 30;
      ctx.fillStyle = '#ffe9fb';
      ctx.beginPath(); ctx.arc(360, 150, 34, 0, TAU); ctx.clip();
      ctx.beginPath(); ctx.rect(300, 100, 120, 100); ctx.moveTo(405, 142); ctx.arc(376, 142, 29, 0, TAU);
      ctx.fill('evenodd');
      ctx.restore();
      // 도시 실루엣 2겹 (시차)
      for (var layer = 0; layer < 2; layer++) {
        var arr = city[layer];
        var spd = layer ? 0.18 : 0.08;
        var shift = (S.dist * spd) % (VW * 2);
        ctx.fillStyle = layer ? '#150c3a' : '#241255';
        for (var j = 0; j < arr.length; j++) {
          var b = arr[j];
          var bx = ((b.x - shift) % (VW * 2) + VW * 2) % (VW * 2) - 60;
          ctx.fillRect(bx, GROUND_Y - b.h, b.w, b.h);
          if (layer) {
            ctx.fillStyle = 'rgba(255,214,120,' + (0.25 + b.win * 0.4).toFixed(2) + ')';
            for (var wy = GROUND_Y - b.h + 8; wy < GROUND_Y - 8; wy += 14) {
              if (((wy * 7 + b.x) | 0) % 3 === 0) ctx.fillRect(bx + 5, wy, 4, 5);
            }
            ctx.fillStyle = '#150c3a';
          }
        }
      }
    }

    function drawPipes() {
      for (var i = 0; i < S.pipes.length; i++) {
        var p = S.pipes[i];
        var top = p.c - p.gap / 2, bot = p.c + p.gap / 2;
        ctx.save();
        ctx.shadowColor = '#4fffd0'; ctx.shadowBlur = 14;
        ctx.fillStyle = 'rgba(30,120,110,.55)';
        ctx.strokeStyle = '#4fffd0'; ctx.lineWidth = 2.5;
        ctx.fillRect(p.x, -10, PIPE_W, top + 10); ctx.strokeRect(p.x, -10, PIPE_W, top + 10);
        ctx.fillRect(p.x, bot, PIPE_W, GROUND_Y - bot); ctx.strokeRect(p.x, bot, PIPE_W, GROUND_Y - bot);
        // 캡
        ctx.fillStyle = 'rgba(60,200,170,.8)';
        rr(ctx, p.x - 6, top - 22, PIPE_W + 12, 22, 6); ctx.fill(); ctx.stroke();
        rr(ctx, p.x - 6, bot, PIPE_W + 12, 22, 6); ctx.fill(); ctx.stroke();
        ctx.restore();
        // 하이라이트 줄
        ctx.fillStyle = 'rgba(200,255,240,.18)';
        ctx.fillRect(p.x + 10, 0, 5, top - 22);
        ctx.fillRect(p.x + 10, bot + 22, 5, GROUND_Y - bot - 22);
        // 틈 중앙 가이드 (살짝)
        if (!p.passed && p.x < VW) {
          ctx.strokeStyle = 'rgba(255,228,94,.22)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 6]);
          ctx.beginPath(); ctx.moveTo(p.x - 6, p.c); ctx.lineTo(p.x + PIPE_W + 6, p.c); ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    function drawStars() {
      for (var i = 0; i < S.stars.length; i++) {
        var s = S.stars[i];
        if (s.got) continue;
        ctx.save();
        ctx.translate(s.x, s.y + Math.sin(S.t * 3 + s.ph) * 4);
        ctx.rotate(S.t * 1.5 + s.ph);
        ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 16;
        ctx.fillStyle = '#ffe45e';
        ctx.beginPath();
        for (var k = 0; k < 10; k++) {
          var rad = k % 2 ? 5 : 12;
          var a = -Math.PI / 2 + k * Math.PI / 5;
          ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    function drawGround() {
      var g = ctx.createLinearGradient(0, GROUND_Y, 0, VH);
      g.addColorStop(0, '#2a1458'); g.addColorStop(1, '#0c0626');
      ctx.fillStyle = g;
      ctx.fillRect(0, GROUND_Y, VW, VH - GROUND_Y);
      ctx.save();
      ctx.strokeStyle = '#ff62d6'; ctx.shadowColor = '#ff62d6'; ctx.shadowBlur = 12; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, GROUND_Y + 1); ctx.lineTo(VW, GROUND_Y + 1); ctx.stroke();
      ctx.restore();
      // 원근 격자
      ctx.strokeStyle = 'rgba(255,98,214,.28)'; ctx.lineWidth = 1;
      var sh = (S.dist * 0.9) % 48;
      ctx.beginPath();
      for (var x = -48; x < VW + 96; x += 48) {
        var gx = x - sh;
        ctx.moveTo(gx, GROUND_Y + 2);
        ctx.lineTo(VW / 2 + (gx - VW / 2) * 3.2, VH);
      }
      for (var y = 1; y < 6; y++) {
        var yy = GROUND_Y + 2 + (y * y) * 3.2;
        ctx.moveTo(0, yy); ctx.lineTo(VW, yy);
      }
      ctx.stroke();
    }

    function drawBird() {
      if (S.phase === 'over' && S.deadBy === 'ground' && false) return;
      ctx.save();
      ctx.translate(BIRD_X, S.y);
      ctx.rotate(S.rot);
      var dead = S.phase === 'over';
      ctx.shadowColor = dead ? '#ff4d7e' : '#ffb000'; ctx.shadowBlur = 22;
      // 날개(뒤)
      var wy = -S.wing * 9 + 2;
      ctx.fillStyle = dead ? '#ff9bb8' : '#ffb347';
      ctx.beginPath(); ctx.ellipse(-6, wy + 6, 11, 6 + S.wing * 4, -0.4 - S.wing * 0.5, 0, TAU); ctx.fill();
      // 몸통
      var g = ctx.createRadialGradient(-4, -5, 2, 0, 0, BIRD_R + 4);
      g.addColorStop(0, '#fff7b0'); g.addColorStop(1, dead ? '#ff6a8d' : '#ffc61a');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, BIRD_R + 2, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      // 부리
      ctx.fillStyle = '#ff6a3d';
      ctx.beginPath(); ctx.moveTo(BIRD_R, -2); ctx.lineTo(BIRD_R + 12, 2); ctx.lineTo(BIRD_R, 6); ctx.closePath(); ctx.fill();
      // 눈
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(7, -5, 5.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1a0b2e';
      ctx.beginPath(); ctx.arc(dead ? 7 : 9, -5, dead ? 2.4 : 2.8, 0, TAU); ctx.fill();
      ctx.restore();
    }

    function drawFloats() {
      ctx.textAlign = 'center';
      ctx.font = '900 18px system-ui, sans-serif';
      for (var i = 0; i < S.floats.length; i++) {
        var f = S.floats[i];
        var k = f.t / f.ttl;
        ctx.globalAlpha = 1 - k * k;
        ctx.fillStyle = f.color; ctx.shadowColor = f.color; ctx.shadowBlur = 8;
        ctx.fillText(f.text, f.x, f.y - k * 34);
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }

    function drawScene() {
      ctx.setTransform(base, 0, 0, base, 0, 0);
      var off = shaker.offset();
      ctx.save();
      ctx.translate(off.x, off.y);
      drawBackground();
      drawPipes();
      drawStars();
      drawGround();
      particles.draw(ctx);
      drawBird();
      drawFloats();
      ctx.restore();
      // 큰 점수
      if (S.phase !== 'ready') {
        ctx.textAlign = 'center';
        ctx.font = '900 64px system-ui, sans-serif';
        ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,6,40,.8)';
        ctx.strokeText(String(S.score), VW / 2, 130);
        ctx.fillStyle = '#fff';
        ctx.fillText(String(S.score), VW / 2, 130);
      }
      if (S.phase === 'run' && !S.started && !S.paused) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.font = '700 18px system-ui, sans-serif';
        ctx.fillText('탭해서 날아오르기', VW / 2, 520);
      }
      if (S.paused && S.phase === 'run') {
        ctx.fillStyle = 'rgba(2,4,16,.68)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = '#eef2ff'; ctx.textAlign = 'center';
        ctx.font = '900 34px system-ui, sans-serif';
        ctx.fillText('일시정지', VW / 2, VH / 2 - 8);
        ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = '#a9b4d8';
        ctx.fillText('화면을 탭하거나 P', VW / 2, VH / 2 + 22);
      }
      if (S.flash > 0) {
        ctx.fillStyle = 'rgba(255,90,130,' + (S.flash * 0.35).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (vignette) { ctx.fillStyle = vignette; ctx.fillRect(0, 0, VW, VH); }
    }

    /* ---------------- 루프 ---------------- */
    var raf = 0, alive = true, lastTs = 0, overTimer = 0;
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.05) dt = 0.05;
      if (dt < 0) dt = 0;
      if (S.phase === 'run' && !S.paused) update(dt);
      else if (S.phase !== 'run') { S.t += dt; }
      for (var i = S.floats.length - 1; i >= 0; i--) {
        S.floats[i].t += dt;
        if (S.floats[i].t >= S.floats[i].ttl) S.floats.splice(i, 1);
      }
      if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 3);
      particles.update(dt);
      shaker.update(dt);
      var pl = (S.paused && S.phase === 'run') ? '▶' : '⏸';
      if (elPause.textContent !== pl) elPause.textContent = pl;
      drawScene();
    }

    layout();
    resetGame();
    elBest.textContent = '🏆 ' + U.num(api.getBest() || 0);
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        cv.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
        elPause.removeEventListener('click', onPauseBtn);
        elStart.removeEventListener('click', onStartBtn);
        if (overTimer) { clearTimeout(overTimer); overTimer = 0; }
      },
      pause: function () { if (S.phase === 'run') S.paused = true; },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return { phase: S.phase, paused: S.paused, score: S.score, passed: S.passed, combo: S.combo, maxCombo: S.maxCombo, y: S.y, vy: S.vy, started: S.started, pipes: S.pipes.length, stars: S.stars.length, gap: gapSize(), deadBy: S.deadBy, overlay: !!frameEl.querySelector('.gm-overlay') };
        },
        start: function () { startGame(); },
        flap: function () { flap(); },
        tick: function (dt) { update(dt || 0.016); },
        setY: function (y) { S.y = y; S.vy = 0; },
        firstPipe: function () { return S.pipes[0]; },
        forceOver: function () { die('pipe'); }
      }
    };
  }

  GL.register({
    id: 'flappy',
    title: '네온 플래피',
    icon: '🐦',
    genre: 'action',
    accent: '#ffd23f',
    isNew: true,
    desc: '탭할 때마다 한 번 날갯짓! 기둥 틈의 한가운데를 지나면 PERFECT 콤보, 별 조각은 보너스. 갈수록 빨라지는 네온 플래피.',
    keywords: '플래피 새 flappy bird 탭 기둥 날기 콤보 퍼펙트 아케이드 네온',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
