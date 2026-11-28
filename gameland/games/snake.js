/* ============================================================
   🐍 네온 스네이크 — GameLand 모듈
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지(레터박스)
   • 부드러운 이동 보간 · 콤보 배수(최대 ×3.0) · 황금 사과 · 장애물 블록
   • 파티클 · 화면 흔들림 · api.sfx 합성음 · 코인 · 최고 기록
   • 조작: 스와이프 / 하단 방향 패드 / 방향키·WASD / ⏸ 버튼·Space 일시정지
   • destroy() 에서 rAF·모든 리스너 해제, 가로 스크롤 0
   • 원작: 아리 — 게임랜드 v1.5 합류 시 말동무가 검수·보완
     (첫 사과 콤보 기준 ×1.0 · 시작 3·2·1 카운트다운 · ⏸ 버튼 · 패드 크기 · 결과 표기)
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;
  var TAU = Math.PI * 2;

  /* ---------------- 무대 기하 ---------------- */
  var VW = 480, VH = 854;
  var COLS = 16, ROWS = 22, CELL = 30;
  var BX = 0, BY = 64;                         // 보드 좌상단
  var BW = COLS * CELL, BH = ROWS * CELL;      // 480 × 660
  var PAD_Y = BY + BH + 12;                    // 방향 패드 영역 시작(736)
  var DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

  var STEP_START = 0.15, STEP_MIN = 0.068, STEP_DEC = 0.0032;
  var GRACE = 1.35;          // 시작 카운트다운(3·2·1)
  var COMBO_WINDOW = 2.6;    // 이 시간 안에 다음 사과를 먹으면 콤보 유지
  var GOLD_EVERY = 5;        // N번째 사과마다 황금 사과 등장
  var GOLD_LIFE = 7;         // 황금 사과 유지 시간(초)
  var OBST_EVERY = 4;        // N번째 사과마다 장애물 1개 추가
  var OBST_MAX = 8;

  function multOf(combo) { return 1 + Math.min(Math.max(0, combo - 1), 8) * 0.25; }   // 콤보 1 = ×1.0 … 9+ = ×3.0

  function coinReward(s) {
    if (s >= 2000) return 24;
    if (s >= 1300) return 16;
    if (s >= 800) return 10;
    if (s >= 450) return 6;
    if (s >= 220) return 3;
    if (s >= 80) return 1;
    return 0;
  }

  function cellX(c) { return BX + c * CELL; }
  function cellY(r) { return BY + r * CELL; }

  /* ---------------- 카드 프리뷰 ---------------- */
  function preview(ctx, w, h, t) {
    ctx.fillStyle = '#050b18';
    ctx.fillRect(0, 0, w, h);
    var cs = Math.max(8, Math.floor(Math.min(w, h) / 9));
    ctx.strokeStyle = 'rgba(80,255,170,.07)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < w; gx += cs) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (var gy = 0; gy < h; gy += cs) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
    var cx = w / 2, cy = h / 2, rx = w * 0.3, ry = h * 0.26;
    var n = 14;
    for (var i = n - 1; i >= 0; i--) {
      var a = t * 1.3 - i * 0.2;
      var x = cx + Math.cos(a) * rx, y = cy + Math.sin(a * 1.4) * ry;
      var k = 1 - i / n;
      ctx.fillStyle = i === 0 ? '#caffe6' : 'rgba(74,255,160,' + (0.25 + k * 0.7).toFixed(2) + ')';
      ctx.shadowColor = '#4affa0';
      ctx.shadowBlur = i === 0 ? 14 : 6;
      var s = cs * (0.5 + k * 0.38);
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    ctx.shadowBlur = 0;
    var px = cx + Math.cos(t * 0.9 + 2) * rx * 0.95, py = cy + Math.sin(t * 0.9 + 2) * ry * 0.9;
    ctx.fillStyle = '#ff4d7e';
    ctx.shadowColor = '#ff4d7e';
    ctx.shadowBlur = 12 + Math.sin(t * 5) * 4;
    ctx.beginPath(); ctx.arc(px, py, cs * 0.34, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
  }

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<style>' +
      '.sn-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px)}' +
      '.sn-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden}' +
      '.sn-frame{position:relative;display:block;margin:0 auto;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px rgba(74,255,160,.22),0 26px 64px -34px #000}' +
      '.sn-canvas{display:block;border-radius:18px;touch-action:none;background:#050b18}' +
      '.sn-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;pointer-events:none;z-index:3}' +
      '.sn-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
      '.sn-col.r{justify-content:flex-end}' +
      '.sn-hud .gm-pill{background:rgba(5,14,24,.7);border-color:rgba(74,255,160,.3);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
      '.sn-score{font-weight:900;color:#dfffee}' +
      '.sn-combo{color:#ffd166;border-color:rgba(255,209,102,.42) !important}' +
      '.sn-combo.hot{color:#8affc8;box-shadow:0 0 10px rgba(74,255,160,.45)}' +
      '.sn-pause{pointer-events:auto;cursor:pointer;width:26px;justify-content:center;padding:3px 0;line-height:1;font-size:11px}' +
      '.sn-pause:active{transform:scale(.92)}' +
      '.sn-ready{position:absolute;inset:0;z-index:6;display:grid;place-items:center;padding:14px;background:radial-gradient(620px 480px at 50% 44%,rgba(4,16,16,.55),rgba(2,6,10,.9))}' +
      '.sn-ready[hidden]{display:none}' +
      '.sn-card{width:min(360px,100%);text-align:center;padding:16px 16px 14px;border-radius:20px;background:linear-gradient(180deg,rgba(14,40,36,.96),rgba(5,14,16,.98));border:1px solid rgba(74,255,160,.3);box-shadow:0 30px 70px -34px #000,inset 0 1px 0 rgba(255,255,255,.08)}' +
      '.sn-ico{display:block;font-size:32px;line-height:1;filter:drop-shadow(0 0 16px rgba(74,255,160,.9))}' +
      '.sn-card h4{margin:7px 0 8px;font-size:18px;letter-spacing:-.03em}' +
      '.sn-card h4 em{font-style:normal;font-size:8.5px;letter-spacing:.16em;color:#8affc8;vertical-align:2px;margin-left:5px;opacity:.85}' +
      '.sn-card p{margin:0 0 10px;font-size:11.5px;line-height:1.7;color:#a9c9c0}' +
      '.sn-card p b{color:#c9fff0}' +
      '.sn-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:11px}' +
      '.sn-keys span{font-size:9.5px;padding:3px 7px;border-radius:7px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#cfe7ff}' +
      '.sn-start{padding:10px 24px;font-size:13px;width:100%}' +
      '.sn-tips{margin:0;font-size:10px;color:#7f9c96;text-align:center;line-height:1.4}' +
      '</style>' +
      '<div class="sn-wrap">' +
        '<div class="sn-stage" id="snStage">' +
          '<div class="sn-frame" id="snFrame">' +
            '<canvas class="sn-canvas" id="snCanvas" aria-label="네온 스네이크">스와이프나 방향키로 뱀을 움직여 사과를 먹으세요.</canvas>' +
            '<div class="sn-hud">' +
              '<div class="sn-col">' +
                '<span class="gm-pill sn-score" id="snScore">0점</span>' +
                '<span class="gm-pill sn-combo" id="snCombo">×1.0</span>' +
              '</div>' +
              '<div class="sn-col r">' +
                '<span class="gm-pill" id="snBest">🏆 0</span>' +
                '<span class="gm-pill" id="snLen">길이 3</span>' +
                '<button class="gm-pill sn-pause" id="snPause" type="button" aria-label="일시정지">⏸</button>' +
              '</div>' +
            '</div>' +
            '<div class="sn-ready" id="snReady">' +
              '<div class="sn-card">' +
                '<span class="sn-ico">🐍</span>' +
                '<h4>네온 스네이크<em>NEON SNAKE</em></h4>' +
                '<p><b>스와이프</b>나 <b>아래 방향 패드</b>로 뱀을 돌려요.<br>' +
                '사과를 <b>연달아</b> 먹으면 콤보 배수가 올라가요.<br>' +
                '⭐ 황금 사과는 점수 5배! 대신 금방 사라져요.<br>' +
                '벽·장애물·내 몸에 닿으면 끝!</p>' +
                '<div class="sn-keys"><span>👆 스와이프</span><span>← ↑ ↓ → · WASD</span><span>Space 일시정지</span></div>' +
                '<button class="gm-btn gm-btn-primary sn-start" id="snStart" type="button">▶ 시작</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="sn-tips">사과 10 · 황금 사과 50 · 콤보 최대 ×3.0 · 먹을수록 빨라져요</p>' +
      '</div>';

    var stageEl = root.querySelector('#snStage');
    var frameEl = root.querySelector('#snFrame');
    var cv = root.querySelector('#snCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#snScore');
    var elCombo = root.querySelector('#snCombo');
    var elBest = root.querySelector('#snBest');
    var elLen = root.querySelector('#snLen');
    var elReady = root.querySelector('#snReady');
    var elPause = root.querySelector('#snPause');

    var particles = new GL.fx.Particles(260);
    var shaker = new GL.fx.Shaker();

    /* ---------------- 상태 ---------------- */
    var S = {
      phase: 'ready',     // ready | run | over
      paused: false,
      snake: [], prev: [],
      dir: DIRS.right, queue: [],
      acc: 0, stepDur: STEP_START,
      food: null, gold: null, goldT: 0,
      obst: [],
      score: 0, eaten: 0, combo: 0, maxCombo: 0, comboT: 0, gold_eaten: 0,
      t: 0, floats: [], deathT: 0, dead: null, flash: 0, grace: 0, graceN: 0
    };
    var pulse = 0;

    /* ---------------- 레이아웃 ---------------- */
    var dpr = 1, cssW = 0, cssH = 0, scale = 1, base = 1;
    var bgGrad = null, vignette = null;
    function layout() {
      var aw = Math.max(140, stageEl.clientWidth - 4);
      var ah = Math.max(180, stageEl.clientHeight - 26);   // 하단 안내문 자리 확보
      var sc = Math.min(aw / VW, ah / VH);
      cssW = Math.max(1, Math.floor(VW * sc));
      cssH = Math.max(1, Math.floor(VH * sc));
      scale = cssW / VW;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      base = dpr * scale;
      cv.style.width = cssW + 'px';
      cv.style.height = cssH + 'px';
      frameEl.style.width = cssW + 'px';
      frameEl.style.height = cssH + 'px';
      cv.width = Math.max(1, Math.round(cssW * dpr));
      cv.height = Math.max(1, Math.round(cssH * dpr));
      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#07101e');
      bgGrad.addColorStop(0.5, '#050b16');
      bgGrad.addColorStop(1, '#040810');
      vignette = ctx.createRadialGradient(VW / 2, VH * 0.45, VH * 0.25, VW / 2, VH * 0.45, VH * 0.8);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,.5)');
    }

    /* ---------------- 유틸 ---------------- */
    function mult() { return multOf(S.combo); }   // 최대 ×3.0
    function occupied(c, r, margin) {
      var i;
      for (i = 0; i < S.snake.length; i++) if (S.snake[i].x === c && S.snake[i].y === r) return true;
      for (i = 0; i < S.obst.length; i++) if (S.obst[i].x === c && S.obst[i].y === r) return true;
      if (S.food && S.food.x === c && S.food.y === r) return true;
      if (S.gold && S.gold.x === c && S.gold.y === r) return true;
      if (margin) {
        var h = S.snake[0];
        if (Math.abs(h.x - c) + Math.abs(h.y - r) <= margin) return true;
      }
      return false;
    }
    function freeCell(margin) {
      for (var tries = 0; tries < 200; tries++) {
        var c = U.randi(0, COLS - 1), r = U.randi(0, ROWS - 1);
        if (!occupied(c, r, margin)) return { x: c, y: r };
      }
      for (var rr = 0; rr < ROWS; rr++) for (var cc = 0; cc < COLS; cc++) if (!occupied(cc, rr, 0)) return { x: cc, y: rr };
      return null;
    }

    function updateHud() {
      elScore.textContent = U.num(S.score) + '점';
      var m = mult();
      elCombo.textContent = '×' + m.toFixed(1);
      elCombo.classList.toggle('hot', S.combo >= 3);
      elLen.textContent = '길이 ' + S.snake.length;
      elBest.textContent = '🏆 ' + U.num(Math.max(api.getBest() || 0, S.score));
    }

    function syncPauseBtn() {
      var on = S.paused && S.phase === 'run';
      elPause.textContent = on ? '▶' : '⏸';
      elPause.setAttribute('aria-label', on ? '계속하기' : '일시정지');
      elPause.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    function togglePause() {
      if (S.phase === 'ready') { startGame(); return; }
      if (S.phase !== 'run') return;
      S.paused = !S.paused;
      syncPauseBtn();
      api.sfx.tick();
    }

    /* ---------------- 흐름 ---------------- */
    function resetGame() {
      S.snake = [{ x: 7, y: 11 }, { x: 6, y: 11 }, { x: 5, y: 11 }];
      S.prev = S.snake.map(function (p) { return { x: p.x, y: p.y }; });
      S.dir = DIRS.right; S.queue.length = 0;
      S.acc = 0; S.stepDur = STEP_START;
      S.food = null; S.gold = null; S.goldT = 0; S.obst = [];
      S.score = 0; S.eaten = 0; S.combo = 0; S.maxCombo = 0; S.comboT = 0; S.gold_eaten = 0;
      S.t = 0; S.floats.length = 0; S.dead = null; S.flash = 0; S.paused = false;
      S.grace = 0; S.graceN = 0;
      particles.clear(); shaker.t = 0; shaker.mag = 0;
      S.food = freeCell(3);
      updateHud();
      syncPauseBtn();
    }

    function startGame() {
      resetGame();
      S.phase = 'run';
      S.grace = GRACE; S.graceN = 3;
      elReady.hidden = true;
      var ov = frameEl.querySelector('.gm-overlay');
      if (ov) ov.remove();
      api.addPlay();
      api.sfx.unlock();
      api.sfx.power();
      api.sfx.count(false);
      syncPauseBtn();
    }

    function endGame(hit) {
      if (S.phase !== 'run') return;
      S.phase = 'over';
      S.dead = hit;
      syncPauseBtn();
      var hx = cellX(S.snake[0].x) + CELL / 2, hy = cellY(S.snake[0].y) + CELL / 2;
      particles.burst(hx, hy, 34, { colors: ['#ff4d7e', '#ffd166', '#caffe6', '#4affa0'], speedMin: 90, speedMax: 380, ttl: 0.8, size: 4, grav: 160, shape: 'square' });
      particles.ring(hx, hy, 6, 120, '#ff4d7e', 0.5, 5);
      shaker.add(14, 0.4);
      S.flash = 1;
      api.sfx.boom(true);
      var reward = coinReward(S.score);
      var isBest = S.score > 0 ? api.setBest(S.score) : false;
      if (reward) api.addCoins(reward, '네온 스네이크 ' + U.num(S.score) + '점');
      updateHud();
      setTimeout(function () { if (alive && S.phase === 'over') showResult(isBest, reward); }, 650);
    }

    function showResult(isBest, reward) {
      if (frameEl.querySelector('.gm-overlay')) return;
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      var cleared = S.dead === 'clear';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (cleared ? '🌟' : (isBest ? '👑' : '🐍')) + '</span>' +
          '<h3 class="gm-result-title">' + (cleared ? '보드 클리어!' : (isBest ? '최고 기록!' : '게임 오버')) + '</h3>' +
          '<p class="gm-result-sub">' + (cleared ? '보드를 가득 채웠어요. 완벽해요!' : (isBest ? '🎉 최고 점수를 새로 썼어요!' : (S.dead === 'wall' ? '벽에 부딪혔어요. 가장자리를 조심!' : S.dead === 'block' ? '장애물에 부딪혔어요. 길을 미리 보세요!' : '내 몸에 걸렸어요. 여유 공간을 남겨 두세요!'))) + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(S.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>길이</small><b>' + S.snake.length + '</b></div>' +
            '<div class="gm-result-cell"><small>최대 콤보</small><b>×' + multOf(S.maxCombo).toFixed(1) + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            '최고 기록 ' + U.num(api.getBest() || 0) + '점' + (reward ? ' · 코인 +' + reward : '') +
            (S.gold_eaten ? ' · 황금 사과 ' + S.gold_eaten : '') +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="snAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="snLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#snAgain').addEventListener('click', function () { ov.remove(); startGame(); });
      ov.querySelector('#snLeave').addEventListener('click', function () { api.back(); });
    }

    function floatText(x, y, text, color) {
      S.floats.push({ x: x, y: y, text: text, color: color || '#fff', t: 0, ttl: 0.8 });
    }

    /* ---------------- 한 칸 이동 ---------------- */
    function step() {
      // 입력 큐에서 방향 확정
      if (S.queue.length) S.dir = S.queue.shift();
      S.prev = S.snake.map(function (p) { return { x: p.x, y: p.y }; });
      var h = S.snake[0];
      var nx = h.x + S.dir.x, ny = h.y + S.dir.y;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) { endGame('wall'); return; }
      var i;
      for (i = 0; i < S.obst.length; i++) if (S.obst[i].x === nx && S.obst[i].y === ny) { endGame('block'); return; }
      // 꼬리는 이번 칸에서 빠지므로 (사과 안 먹을 때) 꼬리 칸은 안전
      var eatNormal = S.food && S.food.x === nx && S.food.y === ny;
      var eatGold = S.gold && S.gold.x === nx && S.gold.y === ny;
      var bodyLen = S.snake.length - ((eatNormal || eatGold) ? 0 : 1);
      for (i = 0; i < bodyLen; i++) if (S.snake[i].x === nx && S.snake[i].y === ny) { endGame('self'); return; }

      S.snake.unshift({ x: nx, y: ny });
      var px = cellX(nx) + CELL / 2, py = cellY(ny) + CELL / 2;
      if (eatNormal || eatGold) {
        var gain;
        if (S.comboT > 0) S.combo++; else S.combo = 1;
        S.comboT = COMBO_WINDOW;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
        var m = mult();
        if (eatGold) {
          gain = Math.round(50 * m);
          S.gold = null; S.gold_eaten++;
          particles.burst(px, py, 26, { colors: ['#ffe45e', '#fff7b0', '#ffb000'], speedMin: 80, speedMax: 320, ttl: 0.7, size: 4, shape: 'spark' });
          particles.ring(px, py, 6, 90, '#ffe45e', 0.5, 4);
          shaker.add(5, 0.2);
          api.sfx.merge(6);
        } else {
          gain = Math.round(10 * m);
          S.food = null;
          S.eaten++;
          particles.burst(px, py, 14, { colors: ['#ff4d7e', '#ff9bb8', '#4affa0'], speedMin: 60, speedMax: 220, ttl: 0.5, size: 3, shape: 'spark' });
          particles.ring(px, py, 4, 48, '#ff4d7e', 0.35, 3);
          if (S.combo > 1) api.sfx.combo(S.combo); else api.sfx.tap();
          shaker.add(2.4, 0.12);
          S.stepDur = Math.max(STEP_MIN, S.stepDur - STEP_DEC);
          if (S.eaten % OBST_EVERY === 0 && S.obst.length < OBST_MAX) {
            var oc = freeCell(4);
            if (oc) { S.obst.push(oc); var ox = cellX(oc.x) + CELL / 2, oy = cellY(oc.y) + CELL / 2; particles.ring(ox, oy, 4, 40, '#9a6bff', 0.45, 3); }
          }
          if (S.eaten % GOLD_EVERY === 0 && !S.gold) {
            S.gold = freeCell(2); S.goldT = GOLD_LIFE;
          }
        }
        S.score += gain;
        floatText(px, py - 10, '+' + gain + (m > 1 ? ' ×' + m.toFixed(1) : ''), eatGold ? '#ffe45e' : (m > 1 ? '#8affc8' : '#fff'));
        if (!S.food) S.food = freeCell(2);
        if (!S.food) { // 보드를 가득 채움 → 클리어 보너스
          S.score += 500; endGame('clear'); return;
        }
        updateHud();
      } else {
        S.snake.pop();
      }
    }

    /* ---------------- 업데이트 ---------------- */
    function update(dt) {
      S.t += dt;
      pulse += dt;
      if (S.grace > 0) {                       // 시작 카운트다운: 이 동안은 뱀이 움직이지 않는다
        S.grace -= dt;
        var left = Math.ceil(S.grace / (GRACE / 3));
        if (left !== S.graceN && left > 0) { S.graceN = left; api.sfx.count(false); }
        if (S.grace <= 0) { S.grace = 0; S.graceN = 0; api.sfx.count(true); }
        return;
      }
      if (S.comboT > 0) {
        S.comboT -= dt;
        if (S.comboT <= 0) { S.comboT = 0; S.combo = 0; updateHud(); }
      }
      if (S.gold) {
        S.goldT -= dt;
        if (S.goldT <= 0) {
          var gx = cellX(S.gold.x) + CELL / 2, gy = cellY(S.gold.y) + CELL / 2;
          particles.burst(gx, gy, 8, { color: '#ffe45e', speedMin: 20, speedMax: 90, ttl: 0.4, size: 3 });
          S.gold = null;
        }
      }
      S.acc += dt;
      var guard = 0;
      while (S.acc >= S.stepDur && S.phase === 'run' && guard++ < 3) {
        S.acc -= S.stepDur;
        step();
      }
      if (S.phase !== 'run') S.acc = 0;
    }

    /* ---------------- 입력 ---------------- */
    function turn(d) {
      if (S.phase !== 'run' || S.paused) return;
      var last = S.queue.length ? S.queue[S.queue.length - 1] : S.dir;
      if (d === last) return;
      if (d.x === -last.x && d.y === -last.y) return;   // 정반대 금지
      if (S.queue.length >= 2) return;
      S.queue.push(d);
      api.sfx.tick();
    }

    function toVirtual(e) {
      var r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * VW / r.width, y: (e.clientY - r.top) * VH / r.height };
    }

    // 하단 방향 패드 히트 영역(가상 좌표)
    var PAD = {
      cx: VW / 2, cy: PAD_Y + (VH - PAD_Y) / 2, r: 44, gap: 84
    };
    function padHit(v) {
      if (v.y < PAD_Y) return null;
      var dx = v.x - PAD.cx, dy = v.y - PAD.cy;
      if (Math.abs(dx) < 14 && Math.abs(dy) < 14) return null;
      if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? DIRS.right : DIRS.left;
      return dy > 0 ? DIRS.down : DIRS.up;
    }

    var swipe = null;
    function onPointerDown(e) {
      e.preventDefault();
      api.sfx.unlock();
      var v = toVirtual(e);
      if (S.phase === 'over' && !frameEl.querySelector('.gm-overlay')) return;
      var pd = padHit(v);
      if (pd) { turn(pd); return; }
      swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function onPointerMove(e) {
      if (!swipe || swipe.id !== e.pointerId || swipe.done) return;
      var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      var th = 16;
      if (Math.abs(dx) < th && Math.abs(dy) < th) return;
      swipe.done = true;
      turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? DIRS.right : DIRS.left) : (dy > 0 ? DIRS.down : DIRS.up));
    }
    function onPointerUp(e) {
      if (swipe && swipe.id === e.pointerId) swipe = null;
    }
    function onKeyDown(e) {
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var k = e.key;
      var d = null;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') d = DIRS.up;
      else if (k === 'ArrowDown' || k === 's' || k === 'S') d = DIRS.down;
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') d = DIRS.left;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') d = DIRS.right;
      if (d) { turn(d); e.preventDefault(); return; }
      if (k === ' ' || k === 'Spacebar') {
        e.preventDefault();
        if (S.phase === 'run') S.paused = !S.paused;
        else if (S.phase === 'ready') startGame();
      }
    }
    function onVis() { if (document.hidden && S.phase === 'run') { S.paused = true; syncPauseBtn(); } }

    cv.addEventListener('pointerdown', onPointerDown, { passive: false });
    cv.addEventListener('pointermove', onPointerMove);
    cv.addEventListener('pointerup', onPointerUp);
    cv.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);
    root.querySelector('#snStart').addEventListener('click', function () { startGame(); });
    function onPauseClick(e) {
      e.preventDefault(); e.stopPropagation();
      togglePause();
      try { elPause.blur(); } catch (err) { }      // Space 이중 토글 방지
    }
    elPause.addEventListener('click', onPauseClick);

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

    function drawBoard() {
      // 보드 바탕
      ctx.fillStyle = '#060d1a';
      rr(ctx, BX + 1, BY + 1, BW - 2, BH - 2, 10);
      ctx.fill();
      // 체커 + 격자
      ctx.fillStyle = 'rgba(74,255,160,.028)';
      for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) if ((r + c) & 1) ctx.fillRect(cellX(c), cellY(r), CELL, CELL);
      ctx.strokeStyle = 'rgba(74,255,160,.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = 0; gx <= COLS; gx++) { ctx.moveTo(cellX(gx) + 0.5, BY); ctx.lineTo(cellX(gx) + 0.5, BY + BH); }
      for (var gy = 0; gy <= ROWS; gy++) { ctx.moveTo(BX, cellY(gy) + 0.5); ctx.lineTo(BX + BW, cellY(gy) + 0.5); }
      ctx.stroke();
      // 테두리 네온
      ctx.save();
      ctx.strokeStyle = S.phase === 'over' ? '#ff4d7e' : '#4affa0';
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.5;
      rr(ctx, BX + 1.5, BY + 1.5, BW - 3, BH - 3, 10);
      ctx.stroke();
      ctx.restore();
    }

    function drawObst() {
      for (var i = 0; i < S.obst.length; i++) {
        var o = S.obst[i];
        var x = cellX(o.x), y = cellY(o.y);
        ctx.save();
        ctx.shadowColor = '#9a6bff'; ctx.shadowBlur = 12;
        ctx.fillStyle = '#2a1a55';
        rr(ctx, x + 3, y + 3, CELL - 6, CELL - 6, 6); ctx.fill();
        ctx.strokeStyle = '#b79bff'; ctx.lineWidth = 2;
        rr(ctx, x + 3, y + 3, CELL - 6, CELL - 6, 6); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = 'rgba(183,155,255,.7)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x + 9, y + 9); ctx.lineTo(x + CELL - 9, y + CELL - 9);
        ctx.moveTo(x + CELL - 9, y + 9); ctx.lineTo(x + 9, y + CELL - 9); ctx.stroke();
      }
    }

    function drawFood() {
      var k = 1 + Math.sin(pulse * 6) * 0.08;
      if (S.food) {
        var fx = cellX(S.food.x) + CELL / 2, fy = cellY(S.food.y) + CELL / 2;
        ctx.save();
        ctx.shadowColor = '#ff4d7e'; ctx.shadowBlur = 18;
        var g = ctx.createRadialGradient(fx - 3, fy - 4, 1, fx, fy, 11 * k);
        g.addColorStop(0, '#ffc2d3'); g.addColorStop(1, '#ff2f69');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(fx, fy, 10.5 * k, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#4affa0';
        ctx.fillRect(fx - 1, fy - 15, 2.5, 6);
      }
      if (S.gold) {
        var gx = cellX(S.gold.x) + CELL / 2, gy = cellY(S.gold.y) + CELL / 2;
        var life = S.goldT / GOLD_LIFE;
        var blink = life < 0.3 && Math.floor(pulse * 10) % 2 === 0;
        if (!blink) {
          ctx.save();
          ctx.shadowColor = '#ffe45e'; ctx.shadowBlur = 24;
          ctx.translate(gx, gy); ctx.rotate(Math.sin(pulse * 3) * 0.25);
          ctx.fillStyle = '#ffe45e';
          ctx.beginPath();
          for (var i = 0; i < 10; i++) {
            var rad = i % 2 ? 6 : 14 * (1 + Math.sin(pulse * 7) * 0.07);
            var a = -Math.PI / 2 + i * Math.PI / 5;
            ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        // 남은 시간 링
        ctx.strokeStyle = 'rgba(255,228,94,.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(gx, gy, 18, -Math.PI / 2, -Math.PI / 2 + TAU * life); ctx.stroke();
      }
    }

    function drawSnake() {
      var n = S.snake.length;
      var t = S.phase === 'run' ? U.clamp(S.acc / S.stepDur, 0, 1) : 1;
      var pts = [];
      for (var i = 0; i < n; i++) {
        var cur = S.snake[i];
        var pv = S.prev[i] || S.prev[S.prev.length - 1] || cur;
        pts.push({
          x: cellX(U.lerp(pv.x, cur.x, t)) + CELL / 2,
          y: cellY(U.lerp(pv.y, cur.y, t)) + CELL / 2
        });
      }
      var dead = S.phase === 'over';
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // 몸통: 꼬리 → 머리 순으로 굵기·밝기 변화
      for (var j = n - 1; j >= 1; j--) {
        var k = 1 - j / n;
        var w = CELL * (0.46 + k * 0.3);
        ctx.strokeStyle = dead ? 'rgba(255,90,130,' + (0.3 + k * 0.5).toFixed(2) + ')' : 'rgba(' + Math.round(40 + k * 40) + ',' + Math.round(200 + k * 55) + ',' + Math.round(140 + k * 40) + ',' + (0.4 + k * 0.6).toFixed(2) + ')';
        ctx.shadowColor = dead ? '#ff4d7e' : '#4affa0';
        ctx.shadowBlur = 8 + k * 6;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(pts[j].x, pts[j].y);
        ctx.lineTo(pts[j - 1].x, pts[j - 1].y);
        ctx.stroke();
      }
      ctx.restore();
      // 머리
      var hd = pts[0];
      var dx = S.dir.x, dy = S.dir.y;
      ctx.save();
      ctx.shadowColor = dead ? '#ff4d7e' : '#8affc8'; ctx.shadowBlur = 20;
      ctx.fillStyle = dead ? '#ff9bb8' : '#caffe6';
      ctx.beginPath(); ctx.arc(hd.x, hd.y, CELL * 0.46, 0, TAU); ctx.fill();
      ctx.restore();
      // 눈
      var px = -dy, py = dx;
      ctx.fillStyle = '#06201a';
      for (var s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.arc(hd.x + dx * 5 + px * 6 * s, hd.y + dy * 5 + py * 6 * s, 3, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#fff';
      for (var s2 = -1; s2 <= 1; s2 += 2) {
        ctx.beginPath();
        ctx.arc(hd.x + dx * 6 + px * 6 * s2, hd.y + dy * 6 + py * 6 * s2 - 1, 1.1, 0, TAU);
        ctx.fill();
      }
    }

    function drawPad() {
      var cx = PAD.cx, cy = PAD.cy;
      var defs = [
        { d: DIRS.up, x: 0, y: -36, a: 0 },
        { d: DIRS.down, x: 0, y: 36, a: 2 },
        { d: DIRS.left, x: -PAD.gap, y: 0, a: 3 },
        { d: DIRS.right, x: PAD.gap, y: 0, a: 1 }
      ];
      var cur = S.queue.length ? S.queue[S.queue.length - 1] : S.dir;
      for (var i = 0; i < defs.length; i++) {
        var p = defs[i];
        var on = p.d === cur && S.phase === 'run';
        var x = cx + p.x, y = cy + p.y;
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = on ? 'rgba(74,255,160,.22)' : 'rgba(255,255,255,.05)';
        ctx.strokeStyle = on ? 'rgba(138,255,200,.8)' : 'rgba(255,255,255,.14)';
        ctx.lineWidth = 1.5;
        rr(ctx, -38, -17, 76, 34, 11); ctx.fill(); ctx.stroke();
        ctx.rotate(p.a * Math.PI / 2);
        ctx.fillStyle = on ? '#caffe6' : 'rgba(255,255,255,.45)';
        ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(10, 6); ctx.lineTo(-10, 6); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    function drawFloats() {
      ctx.textAlign = 'center';
      ctx.font = '900 18px system-ui, sans-serif';
      for (var i = 0; i < S.floats.length; i++) {
        var f = S.floats[i];
        var k = f.t / f.ttl;
        ctx.globalAlpha = 1 - k * k;
        ctx.fillStyle = f.color;
        ctx.shadowColor = f.color; ctx.shadowBlur = 8;
        ctx.fillText(f.text, f.x, f.y - k * 34);
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    function drawScene() {
      ctx.setTransform(base, 0, 0, base, 0, 0);
      ctx.fillStyle = bgGrad || '#050b16';
      ctx.fillRect(0, 0, VW, VH);
      var off = shaker.offset();
      ctx.save();
      ctx.translate(off.x, off.y);
      drawBoard();
      drawObst();
      drawFood();
      if (S.snake.length) drawSnake();
      particles.draw(ctx);
      drawFloats();
      ctx.restore();
      drawPad();
      // 일시정지 표시
      if (S.paused && S.phase === 'run') {
        ctx.fillStyle = 'rgba(2,6,12,.66)';
        ctx.fillRect(0, 0, VW, VH);
        var py0 = BY + BH * 0.3;
        ctx.save();
        ctx.shadowColor = '#4affa0'; ctx.shadowBlur = 24;
        ctx.fillStyle = '#e8fff6';
        ctx.textAlign = 'center';
        ctx.font = '900 34px system-ui, sans-serif';
        ctx.fillText('일시정지', VW / 2, py0);
        ctx.restore();
        ctx.font = '600 14px system-ui, sans-serif';
        ctx.fillStyle = '#a9c9c0';
        ctx.fillText('화면을 탭하거나 ⏸ · Space', VW / 2, py0 + 28);
      }
      if (S.phase === 'run' && S.grace > 0) {
        var gn = Math.max(1, Math.ceil(S.grace / (GRACE / 3)));
        var gk = (S.grace % (GRACE / 3)) / (GRACE / 3);
        ctx.save();
        ctx.fillStyle = 'rgba(2,6,12,.44)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.textAlign = 'center';
        ctx.globalAlpha = 0.35 + gk * 0.65;
        ctx.fillStyle = '#8affc8';
        ctx.shadowColor = '#4affa0'; ctx.shadowBlur = 28;
        ctx.font = '900 ' + Math.round(64 + (1 - gk) * 26) + 'px system-ui, sans-serif';
        ctx.fillText(String(gn), VW / 2, BY + BH * 0.3);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#cfe7ff';
        ctx.font = '800 16px system-ui, sans-serif';
        ctx.fillText('준비!', VW / 2, BY + BH * 0.3 + 44);
        ctx.restore();
      }
      if (S.flash > 0) {
        ctx.fillStyle = 'rgba(255,90,130,' + (S.flash * 0.35).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (vignette) { ctx.fillStyle = vignette; ctx.fillRect(0, 0, VW, VH); }
      // 콤보 유지 게이지
      if (S.phase === 'run' && S.combo > 0 && S.comboT > 0) {
        var w = (BW - 40) * (S.comboT / COMBO_WINDOW);
        ctx.fillStyle = 'rgba(255,209,102,.85)';
        ctx.fillRect(20, BY - 8, w, 3);
      }
    }

    /* ---------------- 루프 ---------------- */
    var raf = 0, alive = true, lastTs = 0;
    // 일시정지 해제: 캔버스 탭
    cv.addEventListener('click', function () { if (S.paused && S.phase === 'run') { S.paused = false; syncPauseBtn(); } });

    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) dt = 0.06;
      if (dt < 0) dt = 0;
      if (S.phase === 'run' && !S.paused) update(dt);
      for (var i = S.floats.length - 1; i >= 0; i--) {
        S.floats[i].t += dt;
        if (S.floats[i].t >= S.floats[i].ttl) S.floats.splice(i, 1);
      }
      if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 3);
      pulse += S.phase === 'run' ? 0 : dt;
      particles.update(dt);
      shaker.update(dt);
      drawScene();
    }

    layout();
    resetGame();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        cv.removeEventListener('pointerdown', onPointerDown);
        cv.removeEventListener('pointermove', onPointerMove);
        cv.removeEventListener('pointerup', onPointerUp);
        cv.removeEventListener('pointercancel', onPointerUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
        elPause.removeEventListener('click', onPauseClick);
      },
      pause: function () { if (S.phase === 'run') { S.paused = true; syncPauseBtn(); } },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return { phase: S.phase, paused: S.paused, score: S.score, len: S.snake.length, combo: S.combo, dir: S.dir, food: S.food, gold: S.gold, obst: S.obst.length, stepDur: S.stepDur, dead: S.dead, overlay: !!frameEl.querySelector('.gm-overlay') };
        },
        start: function () { startGame(); },
        step: function () { step(); },
        turn: function (n) { turn(DIRS[n]); },
        setFood: function (c, r) { S.food = { x: c, y: r }; },
        setGold: function (c, r) { S.gold = { x: c, y: r }; S.goldT = GOLD_LIFE; },
        setObstacle: function (c, r) { S.obst.push({ x: c, y: r }); },
        skipGrace: function () { S.grace = 0; S.graceN = 0; },
        combo: function (n) { S.combo = n; S.comboT = COMBO_WINDOW; },
        head: function () { return S.snake[0]; },
        forceOver: function () { endGame('wall'); }
      }
    };
  }

  GL.register({
    id: 'snake',
    title: '네온 스네이크',
    icon: '🐍',
    genre: 'action',
    accent: '#4affa0',
    isNew: true,
    badge: '아케이드·클래식',
    desc: '스와이프로 뱀을 돌려 사과를 먹어요. 연달아 먹으면 콤보 배수 ×3.0, 청록으로 반짝이는 황금 사과(7초 한정)는 점수 5배, 사과 4개마다 장애물이 늘어나는 클래식 스네이크의 네온 리메이크 — 원작: 아리.',
    keywords: '뱀 스네이크 snake 사과 콤보 스와이프 클래식 아케이드 네온 아리',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
