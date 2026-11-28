/* ============================================================
   ⚫ 스피드 오목 Pro — GameLand 모듈
   15×15 · AI 3단계 · 2인 로컬 · 네온/우드 테마 · 턴 타이머
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var N = 15;
  var EMPTY = 0, BLACK = 1, WHITE = 2;
  var DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

  /* ---------- 승리 판정 ---------- */
  function findWin(bd, x, y, c) {
    for (var d = 0; d < 4; d++) {
      var dx = DIRS[d][0], dy = DIRS[d][1];
      var cells = [[x, y]];
      var i, nx, ny;
      for (i = 1; i < 9; i++) {
        nx = x + dx * i; ny = y + dy * i;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N || bd[ny * N + nx] !== c) break;
        cells.push([nx, ny]);
      }
      for (i = 1; i < 9; i++) {
        nx = x - dx * i; ny = y - dy * i;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N || bd[ny * N + nx] !== c) break;
        cells.unshift([nx, ny]);
      }
      if (cells.length >= 5) {
        var a = cells[0], b = cells[cells.length - 1];
        // 정확히 5목 라인에 가깝게 잘라서 표시
        if (cells.length > 5) {
          var s = Math.max(0, cells.findIndex(function (p) { return p[0] === x && p[1] === y; }) - 2);
          a = cells[Math.min(s, cells.length - 5)];
          b = cells[Math.min(s, cells.length - 5) + 4];
        }
        return { a: a, b: b, count: cells.length };
      }
    }
    return null;
  }

  /* ---------- AI 평가 ---------- */
  var WINDOW_SCORE = [0, 1, 12, 130, 1400, 120000];

  function scoreWindow(bd, x, y, dx, dy, c) {
    // (x,y)에서 시작하는 5칸 창: 내 돌 = +, 상대/벽 =
    var own = 0, blocked = false, freeEnds = 0;
    for (var i = 0; i < 5; i++) {
      var nx = x + dx * i, ny = y + dy * i;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) { blocked = true; break; }
      var v = bd[ny * N + nx];
      if (v === c) own++;
      else if (v !== EMPTY) { blocked = true; break; }
    }
    if (blocked || own === 0) return 0;
    // 창 양 끝 여유
    var bx = x - dx, by = y - dy;
    if (bx >= 0 && by >= 0 && bx < N && by < N && bd[by * N + bx] === EMPTY) freeEnds++;
    var ex = x + dx * 5, ey = y + dy * 5;
    if (ex >= 0 && ey >= 0 && ex < N && ey < N && bd[ey * N + ex] === EMPTY) freeEnds++;
    var mult = freeEnds === 2 ? 1.7 : (freeEnds === 1 ? 1.12 : 0.82);
    return WINDOW_SCORE[own] * mult;
  }

  function evalPoint(bd, x, y, c) {
    var attack = 0;
    for (var d = 0; d < 4; d++) {
      var dx = DIRS[d][0], dy = DIRS[d][1];
      for (var k = 0; k < 5; k++) {
        var sx = x - dx * k, sy = y - dy * k;
        attack += scoreWindow(bd, sx, sy, dx, dy, c);
      }
    }
    return attack;
  }

  function candidates(bd) {
    var list = [], any = false;
    var near = new Uint8Array(N * N);
    for (var y = 0; y < N; y++) {
      for (var x = 0; x < N; x++) {
        if (bd[y * N + x] !== EMPTY) {
          any = true;
          for (var dy = -2; dy <= 2; dy++) {
            for (var dx = -2; dx <= 2; dx++) {
              var nx = x + dx, ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < N && ny < N && bd[ny * N + nx] === EMPTY) near[ny * N + nx] = 1;
            }
          }
        }
      }
    }
    if (!any) return [{ i: 7 * N + 7, x: 7, y: 7 }];
    for (var i = 0; i < N * N; i++) if (near[i]) list.push({ i: i, x: i % N, y: (i / N) | 0 });
    return list;
  }

  function chooseAiMove(bd, aiColor, level) {
    var human = aiColor === BLACK ? WHITE : BLACK;
    var cands = candidates(bd);
    if (!cands.length) return null;

    var scored = [];
    var i, p;
    for (i = 0; i < cands.length; i++) {
      p = cands[i];
      var atk = evalPoint(bd, p.x, p.y, aiColor);
      var def = evalPoint(bd, p.x, p.y, human);
      var center = 18 - (Math.abs(p.x - 7) + Math.abs(p.y - 7));
      scored.push({ p: p, atk: atk, def: def, quick: atk * 1.12 + def * 1.0 + center * 2 });
    }
    scored.sort(function (a, b) { return b.quick - a.quick; });

    // 즉시 승리 / 즉시 방어(초급은 확률적으로 놓침)
    var winMove = null, blockMove = null;
    for (i = 0; i < scored.length; i++) {
      if (scored[i].atk >= WINDOW_SCORE[5]) { winMove = scored[i]; break; }
    }
    if (winMove) return winMove.p;
    for (i = 0; i < scored.length; i++) {
      if (scored[i].def >= WINDOW_SCORE[5]) { blockMove = scored[i]; break; }
    }

    if (level === 'easy') {
      if (blockMove && Math.random() > 0.45) return blockMove.p;
      // 상위 후보 중 무작위(가끔 엉뚱하게)
      var topEasy = scored.slice(0, Math.max(3, Math.min(9, Math.floor(scored.length * 0.55))));
      if (Math.random() < 0.16) return scored[Math.min(scored.length - 1, U.randi(0, Math.min(16, scored.length - 1)))].p;
      return topEasy[U.randi(0, topEasy.length - 1)].p;
    }

    if (blockMove && level !== 'hard') return blockMove.p;

    if (level === 'mid') {
      var pick = scored[0];
      // 약간의 변주: 상위 3개 중 가장 좋은 것
      return pick.p;
    }

    // hard: 2수 앞 내다보기
    var pool = scored.slice(0, Math.min(14, scored.length));
    if (blockMove && blockMove.quick > scored[0].quick * 0.9) {
      // 상대 위협이 크면 후보에 반드시 포함
      if (pool.indexOf(blockMove) < 0) pool.push(blockMove);
    }
    var best = null, bestVal = -1e18;
    for (i = 0; i < pool.length; i++) {
      var cand = pool[i];
      var idx = cand.p.i;
      bd[idx] = aiColor;
      // 상대 최선 응수 가치
      var reply = 0;
      var rc = candidates(bd);
      for (var j = 0; j < rc.length; j++) {
        var v = evalPoint(bd, rc[j].x, rc[j].y, human) * 1.0 + evalPoint(bd, rc[j].x, rc[j].y, aiColor) * 0.35;
        if (v > reply) reply = v;
      }
      bd[idx] = EMPTY;
      var val = cand.atk * 1.25 + cand.def * 1.02 - reply * (reply > WINDOW_SCORE[4] ? 0.55 : 0.16) + (18 - (Math.abs(cand.p.x - 7) + Math.abs(cand.p.y - 7))) * 3;
      if (val > bestVal) { bestVal = val; best = cand.p; }
    }
    return best ? best.p : scored[0].p;
  }

  /* ---------- 게임 ---------- */
  function create(root, api) {
    var settings = {
      mode: 'ai',          // ai | duo
      level: 'mid',        // easy | mid | hard
      theme: 'neon',       // neon | wood
      tap: 'double',       // double | single
      timer: 12            // 12 | 0(무제한)
    };

    var bd = new Uint8Array(N * N);
    var history = [];
    var turn = BLACK;
    var over = false;
    var winner = 0;
    var winLine = null, winAt = 0;
    var streak = 0, wins = 0, losses = 0;
    var thinking = false;
    var aiTimer = null;
    var hover = { x: -1, y: -1 };
    var preview = { x: -1, y: -1 };
    var cursor = { x: 7, y: 7, on: false };
    var lastMove = null;
    var turnDeadline = 0;
    var lastTickSec = 99;
    var particles = new GL.fx.Particles(260);
    var shaker = new GL.fx.Shaker();

    /* ---- DOM ---- */
    root.innerHTML =
      '<div class="omok-wrap">' +
        '<div class="omok-board-box"><canvas class="omok-canvas" aria-label="오목판"></canvas></div>' +
        '<aside class="omok-side">' +
          '<div class="gm-panel omok-turn">' +
            '<div class="omok-turn-who"><span class="omok-stone-dot stone-b" id="omTurnDot"></span><span id="omTurnTxt">내 차례</span></div>' +
            '<div class="omok-timer" id="omTimer">12.0초</div>' +
          '</div>' +
          '<div class="omok-timerbar" id="omTimerBar"><i></i></div>' +
          '<p class="omok-status" id="omStatus">흑돌부터 시작해요. 원하는 자리를 누르세요.</p>' +
          '<div class="gm-panel omok-set">' +
            '<div class="omok-set-row"><span class="omok-set-k">대전</span>' +
            '<div class="gm-seg" data-seg="mode">' +
              '<button class="gm-btn is-on" data-val="ai" type="button">🤖 AI</button>' +
              '<button class="gm-btn" data-val="duo" type="button">👥 2인</button>' +
            '</div></div>' +
            '<div class="omok-set-row"><span class="omok-set-k">AI 난이도</span>' +
            '<div class="gm-seg" data-seg="level" id="omLevelSeg">' +
              '<button class="gm-btn" data-val="easy" type="button">초급</button>' +
              '<button class="gm-btn is-on" data-val="mid" type="button">중급</button>' +
              '<button class="gm-btn" data-val="hard" type="button">고수</button>' +
            '</div></div>' +
            '<div class="omok-set-row"><span class="omok-set-k">테마</span>' +
            '<div class="gm-seg" data-seg="theme">' +
              '<button class="gm-btn is-on" data-val="neon" type="button">🌌 네온</button>' +
              '<button class="gm-btn" data-val="wood" type="button">🪵 우드</button>' +
            '</div></div>' +
            '<div class="omok-set-row"><span class="omok-set-k">착수</span>' +
            '<div class="gm-seg" data-seg="tap">' +
              '<button class="gm-btn is-on" data-val="double" type="button">2탭 조준</button>' +
              '<button class="gm-btn" data-val="single" type="button">1탭 즉시</button>' +
            '</div></div>' +
            '<div class="omok-set-row"><span class="omok-set-k">타이머</span>' +
            '<div class="gm-seg" data-seg="timer">' +
              '<button class="gm-btn is-on" data-val="12" type="button">12초</button>' +
              '<button class="gm-btn" data-val="0" type="button">무제한</button>' +
            '</div></div>' +
            '<div class="gm-row" style="margin-top:4px">' +
              '<button class="gm-btn" id="omUndo" type="button">↩ 무르기</button>' +
              '<button class="gm-btn gm-btn-primary" id="omNew" type="button">새 대전</button>' +
            '</div>' +
          '</div>' +
          '<div class="omok-score">' +
            '<div>내 승<b id="omWins">0</b></div>' +
            '<div>AI 승<b id="omLosses">0</b></div>' +
          '</div>' +
          '<p class="omok-hint">💡 2탭 조준: 첫 탭 = 미리보기, 같은 자리 한 번 더 = 착수. 키보드 ←↑↓→ + Enter도 됩니다.</p>' +
        '</aside>' +
      '</div>';

    var box = root.querySelector('.omok-board-box');
    var cv = root.querySelector('.omok-canvas');
    var ctx = cv.getContext('2d', { alpha: false });
    var elTurnDot = root.querySelector('#omTurnDot');
    var elTurnTxt = root.querySelector('#omTurnTxt');
    var elTimer = root.querySelector('#omTimer');
    var elTimerBar = root.querySelector('#omTimerBar');
    var elStatus = root.querySelector('#omStatus');
    var elWins = root.querySelector('#omWins');
    var elLosses = root.querySelector('#omLosses');
    var elUndo = root.querySelector('#omUndo');
    var elLevelSeg = root.querySelector('#omLevelSeg');

    var S = 0, dpr = 1, margin = 0, gap = 0;
    var boardCache = null;

    function layout() {
      var rect = box.getBoundingClientRect();
      var size = Math.floor(Math.min(rect.width, rect.height));
      if (!size || size < 80) size = Math.max(200, Math.floor(Math.min(window.innerWidth - 24, window.innerHeight * 0.62)));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      S = size;
      cv.style.width = size + 'px';
      cv.style.height = size + 'px';
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
      margin = Math.round(size * 0.062);
      gap = (size - margin * 2) / (N - 1);
      buildBoardCache();
    }

    /* 판 바탕(배경·격자·화점·좌표)은 한 번만 그려 캐시 → 매 프레임 비용 절감 */
    function buildBoardCache() {
      if (!S) return;
      var c = document.createElement('canvas');
      c.width = Math.round(S * dpr);
      c.height = Math.round(S * dpr);
      var x = c.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      var W = S;
      if (settings.theme === 'wood') drawWoodBg(x, W);
      else drawNeonBg(x, W);

      // 격자
      var neon = settings.theme !== 'wood';
      x.save();
      if (neon) { x.shadowColor = 'rgba(62,231,255,.55)'; x.shadowBlur = Math.max(2, W * 0.006); }
      x.lineWidth = Math.max(1.15, W / 520);
      x.strokeStyle = neon ? 'rgba(140,232,255,.5)' : 'rgba(60,38,18,.62)';
      x.beginPath();
      for (var k = 0; k < N; k++) {
        var p = margin + k * gap;
        x.moveTo(margin, p); x.lineTo(W - margin, p);
        x.moveTo(p, margin); x.lineTo(p, W - margin);
      }
      x.stroke();
      x.restore();

      // 화점
      x.fillStyle = neon ? 'rgba(160,240,255,.8)' : 'rgba(48,30,12,.8)';
      [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]].forEach(function (st) {
        x.beginPath();
        x.arc(toPx(st[0]), toPx(st[1]), Math.max(1.9, W * 0.0058), 0, Math.PI * 2);
        x.fill();
      });

      // 좌표
      x.font = Math.max(7, Math.round(W * 0.021)) + 'px system-ui, sans-serif';
      x.fillStyle = neon ? 'rgba(130,200,240,.45)' : 'rgba(70,46,20,.62)';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      var alpha = 'ABCDEFGHIJKLMNO';
      for (var c2 = 0; c2 < N; c2++) {
        x.fillText(alpha[c2], toPx(c2), margin * 0.45);
        x.fillText(String(c2 + 1), margin * 0.42, toPx(c2));
      }

      // 테두리
      x.strokeStyle = neon ? 'rgba(120,220,255,.26)' : 'rgba(90,55,20,.4)';
      x.lineWidth = 1;
      x.strokeRect(0.5, 0.5, W - 1, W - 1);
      boardCache = c;
    }

    function drawNeonBg(x, W) {
      var g = x.createLinearGradient(0, 0, W, W);
      g.addColorStop(0, '#0b1a2e');
      g.addColorStop(0.5, '#070e1c');
      g.addColorStop(1, '#0c1028');
      x.fillStyle = g;
      x.fillRect(0, 0, W, W);
      var rg = x.createRadialGradient(W * 0.5, W * 0.42, W * 0.05, W * 0.5, W * 0.5, W * 0.8);
      rg.addColorStop(0, 'rgba(62,231,255,.20)');
      rg.addColorStop(0.5, 'rgba(155,107,255,.11)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg;
      x.fillRect(0, 0, W, W);
      // 별 먼지
      for (var i = 0; i < 46; i++) {
        var sx = (i * 97.13) % W, sy = (i * 57.71) % W;
        x.fillStyle = 'rgba(190,240,255,' + (0.05 + (i % 5) * 0.03) + ')';
        x.beginPath(); x.arc(sx, sy, (i % 3) * 0.5 + 0.6, 0, Math.PI * 2); x.fill();
      }
    }

    function drawWoodBg(x, W) {
      var g = x.createLinearGradient(0, 0, W, W);
      g.addColorStop(0, '#e3bd85');
      g.addColorStop(0.45, '#d3a468');
      g.addColorStop(0.75, '#c9975a');
      g.addColorStop(1, '#b8843f');
      x.fillStyle = g;
      x.fillRect(0, 0, W, W);
      x.save();
      x.globalAlpha = 0.1;
      x.strokeStyle = '#6b4318';
      x.lineWidth = Math.max(0.8, W / 900);
      for (var i = 0; i < 26; i++) {
        var yy = (i / 26) * W + Math.sin(i * 2.7) * 5;
        x.beginPath();
        x.moveTo(0, yy);
        for (var xx = 0; xx <= W; xx += W / 6) {
          x.quadraticCurveTo(xx + W / 12, yy + Math.sin(i + xx * 0.02) * 4, xx + W / 6, yy);
        }
        x.stroke();
      }
      x.restore();
      var vg = x.createRadialGradient(W * 0.5, W * 0.45, W * 0.1, W * 0.5, W * 0.5, W * 0.8);
      vg.addColorStop(0, 'rgba(255,240,210,.18)');
      vg.addColorStop(1, 'rgba(90,55,20,.22)');
      x.fillStyle = vg;
      x.fillRect(0, 0, W, W);
    }

    function toPx(x) { return margin + x * gap; }

    /* ---- 게임 흐름 ---- */
    function newGame() {
      bd = new Uint8Array(N * N);
      history = [];
      turn = BLACK;
      over = false;
      winner = 0;
      winLine = null;
      thinking = false;
      preview = { x: -1, y: -1 };
      lastMove = null;
      particles.clear();
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      removeOverlay();
      api.addPlay();
      beginTurn();
      refreshSide();
      elStatus.textContent = settings.mode === 'ai'
        ? '흑돌(나)부터 시작해요. ' + (settings.tap === 'double' ? '첫 탭은 조준, 한 번 더 누르면 착수!' : '누르면 바로 착수!')
        : '흑돌부터 시작합니다. 번갈아 두세요!';
    }

    function beginTurn() {
      turnDeadline = settings.timer > 0 ? U.now() + settings.timer * 1000 : 0;
      lastTickSec = 99;
    }

    function isMyTurn() {
      return !over && (settings.mode === 'duo' || turn === BLACK);
    }

    function place(x, y) {
      if (over) return;
      var i = y * N + x;
      if (bd[i] !== EMPTY) { api.sfx.invalid(); return; }
      var c = turn;
      bd[i] = c;
      history.push({ i: i, c: c, x: x, y: y });
      lastMove = { x: x, y: y, c: c };
      preview = { x: -1, y: -1 };
      api.sfx.stone();
      particles.burst(toPx(x), toPx(y), 10, {
        colors: c === BLACK ? ['#9fb6ff', '#6f8cff', '#dbe6ff'] : ['#ffffff', '#cfe6ff', '#9fd8ff'],
        speedMin: 20, speedMax: 110, ttl: 0.5, size: 2.4, grav: 60, drag: 0.86
      });
      shaker.add(2.2, 0.12);

      var w = findWin(bd, x, y, c);
      if (w) { endGame(c, w); return; }

      if (history.length >= N * N) { endGame(0, null); return; }

      turn = c === BLACK ? WHITE : BLACK;
      beginTurn();
      refreshSide();

      if (settings.mode === 'ai' && turn === WHITE) scheduleAi();
    }

    function scheduleAi() {
      thinking = true;
      refreshSide();
      var level = settings.level;
      var delay = level === 'hard' ? 420 : (level === 'mid' ? 320 : 240);
      aiTimer = setTimeout(function () {
        aiTimer = null;
        if (over) return;
        var mv = chooseAiMove(bd, WHITE, level);
        thinking = false;
        if (!mv) { endGame(0, null); return; }
        place(mv.x, mv.y);
      }, delay + Math.random() * 160);
    }

    function endGame(c, line) {
      over = true;
      winner = c;
      winLine = line;
      winAt = U.now();
      if (settings.mode === 'ai') {
        if (c === BLACK) {
          wins++; streak++;
          var reward = 30 + Math.min(20, streak * 5);
          api.addCoins(reward, streak > 1 ? streak + '연승' : '승리');
          api.setBest(streak);
          api.sfx.win();
          burstWin();
        } else {
          losses++; streak = 0;
          api.addCoins(10, '참가');
          api.sfx.lose();
        }
      } else {
        api.sfx.win();
        burstWin();
        api.addCoins(15, '2인 대전');
      }
      refreshSide();
      setTimeout(showResult, 1150);
    }

    function burstWin() {
      if (!winLine) return;
      var ax = toPx(winLine.a[0]), ay = toPx(winLine.a[1]);
      var bx = toPx(winLine.b[0]), by = toPx(winLine.b[1]);
      var colors = winner === WHITE ? ['#ffffff', '#bfe6ff', '#7ff3ff'] : ['#8fa8ff', '#c9a7ff', '#7ff3ff'];
      for (var k = 0; k <= 14; k++) {
        var t = k / 14;
        particles.burst(U.lerp(ax, bx, t), U.lerp(ay, by, t), 7, {
          colors: colors, speedMin: 30, speedMax: 170, ttl: 0.9, size: 3, grav: 40, drag: 0.9
        });
      }
      shaker.add(7, 0.35);
    }

    /* ---- 결과 카드 ---- */
    function showResult() {
      if (!over || root.querySelector('.gm-overlay')) return;
      var isWin = winner === BLACK || winner === 0;
      var title, emoji, sub;
      if (winner === 0) { emoji = '🤝'; title = '무승부'; sub = '판이 가득 찼어요. 다음엔 이겨 봐요!'; }
      else if (settings.mode === 'duo') {
        emoji = '🏆'; title = (winner === BLACK ? '흑돌' : '백돌') + ' 승리!';
        sub = '5목 완성! 한 판 더 어때요?';
      } else if (winner === BLACK) {
        emoji = '🏆'; title = '승리!'; sub = streak > 1 ? '지금 ' + streak + '연승 중 🔥' : 'AI를 이겼어요!';
      } else {
        emoji = '💀'; title = '패배…'; sub = '다음엔 이길 수 있어요. 다시 도전!';
      }
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + emoji + '</span>' +
          '<h3 class="gm-result-title">' + title + '</h3>' +
          '<p class="gm-result-sub">' + sub + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>수</small><b>' + Math.ceil(history.length / 2) + '</b></div>' +
            '<div class="gm-result-cell"><small>연승</small><b>' + streak + '</b></div>' +
            '<div class="gm-result-cell"><small>' + (settings.mode === 'duo' ? '모드' : '최고 연승') + '</small><b>' +
              (settings.mode === 'duo' ? '2인' : api.bestLabel(Math.max(api.getBest(), streak))) + '</b></div>' +
          '</div>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="omAgain" type="button">한 판 더</button>' +
            '<button class="gm-btn" id="omLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      box.appendChild(ov);
      ov.querySelector('#omAgain').addEventListener('click', function () {
        var m = settings.mode, lv = settings.level;
        over = false;
        if (settings.mode === 'ai' && winner === WHITE) { /* 연승 리셋은 이미 처리 */ }
        newGame();
        select('mode', m); select('level', lv);
      });
      ov.querySelector('#omLeave').addEventListener('click', function () { api.back(); });
    }
    function removeOverlay() {
      var ov = box.querySelector('.gm-overlay');
      if (ov) ov.remove();
    }

    /* ---- 사이드 패널 ---- */
    function refreshSide() {
      var isBlack = turn === BLACK;
      elTurnDot.className = 'omok-stone-dot ' + (isBlack ? 'stone-b' : 'stone-w');
      if (over) {
        elTurnTxt.textContent = winner ? (winner === BLACK ? '흑돌 승리' : '백돌 승리') : '무승부';
      } else if (settings.mode === 'ai') {
        elTurnTxt.textContent = isBlack ? '내 차례 (흑)' : (thinking ? 'AI 생각 중…' : 'AI 차례 (백)');
      } else {
        elTurnTxt.textContent = (isBlack ? '흑돌 차례' : '백돌 차례');
      }
      elWins.textContent = String(wins);
      elLosses.textContent = String(losses);
      elUndo.disabled = thinking || over || history.length === 0;
      elLevelSeg.style.opacity = settings.mode === 'ai' ? '1' : '.4';
      elLevelSeg.style.pointerEvents = settings.mode === 'ai' ? 'auto' : 'none';
    }

    function select(seg, val) {
      var boxEl = root.querySelector('[data-seg="' + seg + '"]');
      if (!boxEl) return;
      Array.prototype.forEach.call(boxEl.children, function (b) {
        b.classList.toggle('is-on', b.dataset.val === String(val));
      });
    }

    /* ---- 입력 ---- */
    function pointFromEvent(e) {
      var r = cv.getBoundingClientRect();
      var px = (e.clientX - r.left) * (S / r.width);
      var py = (e.clientY - r.top) * (S / r.height);
      var x = Math.round((px - margin) / gap);
      var y = Math.round((py - margin) / gap);
      if (x < 0 || y < 0 || x >= N || y >= N) return null;
      // 교차점에서 너무 멀면 무시
      var dx = px - toPx(x), dy = py - toPx(y);
      if (Math.hypot(dx, dy) > gap * 0.85) return null;
      return { x: x, y: y };
    }

    function handleTap(p) {
      if (!p || over) return;
      if (!isMyTurn()) { if (thinking) return; return; }
      var i = p.y * N + p.x;
      if (bd[i] !== EMPTY) { api.sfx.invalid(); flashBad(p); return; }
      if (settings.tap === 'double' && !(preview.x === p.x && preview.y === p.y)) {
        preview = { x: p.x, y: p.y };
        api.sfx.place();
        particles.ring(toPx(p.x), toPx(p.y), gap * 0.2, gap * 1.15, '#7ff3ff', 0.45, 2);
        elStatus.textContent = '조준 완료 — 같은 자리를 한 번 더 누르면 착수!';
        return;
      }
      place(p.x, p.y);
    }

    function flashBad(p) {
      particles.burst(toPx(p.x), toPx(p.y), 6, { colors: ['#ff5f7e'], speedMin: 30, speedMax: 90, ttl: 0.35, size: 2 });
      shaker.add(2, 0.1);
      elStatus.textContent = '이미 돌이 있는 자리예요.';
    }

    cv.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      handleTap(pointFromEvent(e));
    });
    cv.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var p = pointFromEvent(e);
      hover = p || { x: -1, y: -1 };
    });
    cv.addEventListener('pointerleave', function () { hover = { x: -1, y: -1 }; });

    function onKey(e) {
      if (e.target && /input|textarea/i.test(e.target.tagName)) return;
      var k = e.key;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].indexOf(k) < 0) return;
      e.preventDefault();
      cursor.on = true;
      if (k === 'ArrowUp') cursor.y = Math.max(0, cursor.y - 1);
      else if (k === 'ArrowDown') cursor.y = Math.min(N - 1, cursor.y + 1);
      else if (k === 'ArrowLeft') cursor.x = Math.max(0, cursor.x - 1);
      else if (k === 'ArrowRight') cursor.x = Math.min(N - 1, cursor.x + 1);
      else handleTap({ x: cursor.x, y: cursor.y });
      api.sfx.tick();
    }
    window.addEventListener('keydown', onKey);

    // 세그먼트 버튼
    root.querySelectorAll('.gm-seg').forEach(function (segEl) {
      segEl.addEventListener('click', function (e) {
        var b = e.target.closest('.gm-btn');
        if (!b) return;
        var key = segEl.dataset.seg;
        var val = b.dataset.val;
        if (key === 'timer') val = parseInt(val, 10);
        settings[key] = val;
        select(key, val);
        api.sfx.tap();
        if (key === 'theme') buildBoardCache();
        if (key === 'mode' || key === 'level' || key === 'theme') { refreshSide(); }
        if (key === 'mode' || key === 'level') newGame();
        if (key === 'timer') beginTurn();
      });
    });

    elUndo.addEventListener('click', undo);
    root.querySelector('#omNew').addEventListener('click', function () { api.sfx.tap(); newGame(); });

    function undo() {
      if (over || thinking || !history.length) return;
      if (settings.mode === 'ai') {
        // AI의 마지막 수 + 내 마지막 수를 되돌린다
        var removed = 0;
        while (history.length && removed < 2) {
          var m = history.pop();
          bd[m.i] = EMPTY;
          removed++;
          if (m.c === BLACK) break;
        }
        turn = BLACK;
      } else {
        var m2 = history.pop();
        if (m2) { bd[m2.i] = EMPTY; turn = m2.c; }
      }
      if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
      over = false; winner = 0; winLine = null;
      lastMove = history.length ? { x: history[history.length - 1].x, y: history[history.length - 1].y, c: history[history.length - 1].c } : null;
      beginTurn();
      refreshSide();
      api.sfx.place();
      elStatus.textContent = '한 수 되돌렸어요. 다시 두세요!';
      removeOverlay();
    }

    /* ---- 그리기 ---- */
    function drawBoard(ts) {
      var W = S;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var shake = shaker.offset();
      ctx.clearRect(0, 0, W, W);
      ctx.save();
      ctx.translate(shake.x, shake.y);

      if (boardCache) ctx.drawImage(boardCache, 0, 0, W, W);

      // 은은한 유동 광원
      var lt = ts / 1000;
      var lx = W * (0.5 + 0.26 * Math.sin(lt * 0.31));
      var ly = W * (0.44 + 0.18 * Math.cos(lt * 0.23));
      var lg2 = ctx.createRadialGradient(lx, ly, 0, lx, ly, W * 0.62);
      lg2.addColorStop(0, settings.theme === 'wood' ? 'rgba(255,240,200,.10)' : 'rgba(80,225,255,.10)');
      lg2.addColorStop(0.55, settings.theme === 'wood' ? 'rgba(255,220,170,.03)' : 'rgba(155,107,255,.05)');
      lg2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg2;
      ctx.fillRect(0, 0, W, W);

      // 호버 / 미리보기
      if (!over && isMyTurn()) {
        if (hover.x >= 0 && bd[hover.y * N + hover.x] === EMPTY) {
          ctx.fillStyle = 'rgba(127,243,255,.10)';
          ctx.beginPath(); ctx.arc(toPx(hover.x), toPx(hover.y), gap * 0.52, 0, Math.PI * 2); ctx.fill();
        }
        if (preview.x >= 0) {
          var px = toPx(preview.x), py = toPx(preview.y);
          var pulse = 0.55 + 0.45 * Math.sin(ts / 220);
          ctx.save();
          ctx.globalAlpha = 0.32 + 0.28 * pulse;
          drawStone(px, py, turn, 0.92);
          ctx.restore();
          ctx.save();
          ctx.strokeStyle = 'rgba(127,243,255,' + (0.5 + 0.4 * pulse) + ')';
          ctx.lineWidth = 2;
          var r = gap * (0.78 + 0.1 * pulse);
          ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.stroke();
          // 조준 십자
          ctx.globalAlpha = 0.55;
          ctx.beginPath();
          ctx.moveTo(px - gap * 1.15, py); ctx.lineTo(px - gap * 0.85, py);
          ctx.moveTo(px + gap * 0.85, py); ctx.lineTo(px + gap * 1.15, py);
          ctx.moveTo(px, py - gap * 1.15); ctx.lineTo(px, py - gap * 0.85);
          ctx.moveTo(px, py + gap * 0.85); ctx.lineTo(px, py + gap * 1.15);
          ctx.stroke();
          ctx.restore();
        }
        if (cursor.on) {
          ctx.strokeStyle = 'rgba(255,209,102,.85)';
          ctx.lineWidth = 1.6;
          ctx.strokeRect(toPx(cursor.x) - gap * 0.46, toPx(cursor.y) - gap * 0.46, gap * 0.92, gap * 0.92);
        }
      }

      // 돌
      for (var i = 0; i < N * N; i++) {
        var v = bd[i];
        if (!v) continue;
        var x = i % N, y = (i / N) | 0;
        var isLast = lastMove && lastMove.x === x && lastMove.y === y;
        drawStone(toPx(x), toPx(y), v, 1, isLast, ts);
      }

      // 승리 라인
      if (winLine) {
        var age = (U.now() - winAt) / 1000;
        var ax2 = toPx(winLine.a[0]), ay2 = toPx(winLine.a[1]);
        var bx2 = toPx(winLine.b[0]), by2 = toPx(winLine.b[1]);
        var glow = 0.55 + 0.45 * Math.sin(ts / 180);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.strokeStyle = winner === WHITE ? 'rgba(180,245,255,' + (0.55 + glow * 0.35) + ')' : 'rgba(255,209,102,' + (0.55 + glow * 0.35) + ')';
        ctx.shadowColor = winner === WHITE ? '#7ff3ff' : '#ffd166';
        ctx.shadowBlur = 22;
        ctx.lineWidth = Math.max(3, gap * 0.16);
        var grow = Math.min(1, age / 0.34);
        ctx.beginPath();
        ctx.moveTo(ax2, ay2);
        ctx.lineTo(U.lerp(ax2, bx2, grow), U.lerp(ay2, by2, grow));
        ctx.stroke();
        ctx.restore();
      }

      particles.update(1 / 60);
      particles.draw(ctx);
      ctx.restore();
    }

    function drawStone(px, py, c, scale, isLast, ts) {
      var r = gap * 0.44 * (scale == null ? 1 : scale);
      ctx.save();
      if (c === BLACK) {
        var g = ctx.createRadialGradient(px - r * 0.32, py - r * 0.36, r * 0.12, px, py, r);
        g.addColorStop(0, '#8fa3c8');
        g.addColorStop(0.32, '#39445c');
        g.addColorStop(0.72, '#141a27');
        g.addColorStop(1, '#05070d');
        ctx.fillStyle = g;
        ctx.shadowColor = 'rgba(110,160,255,.55)';
        ctx.shadowBlur = gap * 0.24;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(150,200,255,.28)';
        ctx.lineWidth = Math.max(0.7, r * 0.06);
        ctx.stroke();
      } else {
        var g2 = ctx.createRadialGradient(px - r * 0.34, py - r * 0.38, r * 0.1, px, py, r);
        g2.addColorStop(0, '#ffffff');
        g2.addColorStop(0.48, '#eaf3ff');
        g2.addColorStop(0.86, '#bcd2ec');
        g2.addColorStop(1, '#8ba2c0');
        ctx.fillStyle = g2;
        ctx.shadowColor = 'rgba(200,240,255,.7)';
        ctx.shadowBlur = gap * 0.26;
        ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.65)';
        ctx.lineWidth = Math.max(0.7, r * 0.06);
        ctx.stroke();
      }
      if (isLast) {
        var pulse = 0.5 + 0.5 * Math.sin((ts || 0) / 200);
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,86,209,' + (0.55 + pulse * 0.45) + ')';
        ctx.lineWidth = Math.max(1.3, r * 0.2);
        ctx.beginPath(); ctx.arc(px, py, r * (1.18 + pulse * 0.1), 0, Math.PI * 2); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
    }

    function drawNeonBoard(W, ts) {
      // (미사용 — buildBoardCache 로 대체)
    }

    function drawWood(W) {
      // (미사용 — buildBoardCache 로 대체)
    }

    function updateTimer(ts) {
      if (!settings.timer || over) {
        elTimer.textContent = '∞';
        elTimer.classList.remove('is-low');
        elTimerBar.classList.remove('is-low');
        elTimerBar.firstElementChild.style.width = '100%';
        return;
      }
      var left = (turnDeadline - U.now()) / 1000;
      if (left < 0) left = 0;
      elTimer.textContent = left.toFixed(1) + '초';
      var pct = Math.max(0, Math.min(1, left / settings.timer));
      elTimerBar.firstElementChild.style.width = (pct * 100) + '%';
      var low = left <= 3.2;
      elTimer.classList.toggle('is-low', low);
      elTimerBar.classList.toggle('is-low', low);
      var sec = Math.ceil(left);
      if (low && sec !== lastTickSec && left > 0) {
        lastTickSec = sec;
        api.sfx.tick();
      }
      if (left <= 0) timeoutTurn();
    }

    function timeoutTurn() {
      if (over) return;
      if (!isMyTurn()) return; // AI는 자기 턴에 바로 두므로 해당 없음
      api.sfx.danger();
      shaker.add(5, 0.28);
      elStatus.textContent = '⏱ 시간 초과! 턴이 넘어갑니다.';
      preview = { x: -1, y: -1 };
      turn = turn === BLACK ? WHITE : BLACK;
      beginTurn();
      refreshSide();
      if (settings.mode === 'ai' && turn === WHITE) scheduleAi();
    }

    /* ---- 루프 ---- */
    var raf = 0, alive = true;
    var lastT = 0;
    function loop(ts) {
      if (!alive) return;
      if (lastT && ts - lastT < 6) { raf = requestAnimationFrame(loop); return; }
      lastT = ts;
      shaker.update(1 / 60);
      drawBoard(ts);
      updateTimer(ts);
      raf = requestAnimationFrame(loop);
    }

    function resize() { layout(); }
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(box);
    }

    layout();
    newGame();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (aiTimer) clearTimeout(aiTimer);
        if (ro) ro.disconnect();
        window.removeEventListener('keydown', onKey);
        root.textContent = '';
      },
      pause: function () { },
      resize: resize,
      __qa: {
        state: function () {
          return {
            turn: turn, over: over, winner: winner, thinking: thinking,
            moves: history.length, streak: streak, wins: wins, losses: losses,
            preview: { x: preview.x, y: preview.y }, timer: settings.timer,
            mode: settings.mode, level: settings.level, theme: settings.theme,
            tapMode: settings.tap, winLine: winLine ? { a: winLine.a, b: winLine.b } : null
          };
        },
        board: function () { return Array.prototype.slice.call(bd); },
        cell: function (x, y) {
          var r = cv.getBoundingClientRect();
          return { x: r.left + toPx(x) / S * r.width, y: r.top + toPx(y) / S * r.height };
        },
        geom: function () { return { S: S, gap: gap, margin: margin }; },
        place: place,
        newGame: newGame,
        undo: undo,
        set: function (k, v) {
          settings[k] = v;
          select(k, v === 0 ? '0' : v);
          if (k === 'mode' || k === 'level') newGame();
          refreshSide();
        }
      }
    };
  }

  /* ---------- 카드 프리뷰 ---------- */
  function preview(ctx, w, h, t, def) {
    var acc = def.accent || '#ffd166';
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0b1730');
    g.addColorStop(0.55, '#070d1c');
    g.addColorStop(1, '#0a0f24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 카드보다 큰 정사각 판을 가운데 놓아 꽉 차게(클립)
    var size = Math.max(w, h) * 1.02;
    var ox = (w - size) / 2;
    var oy = (h - size) / 2 - h * 0.03;
    var m = size * 0.055;
    var gap = (size - m * 2) / 14;
    var W = size;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.translate(ox, oy);

    // 판 바탕
    var bg = ctx.createRadialGradient(W * 0.5, W * 0.45, W * 0.06, W * 0.5, W * 0.5, W * 0.72);
    bg.addColorStop(0, 'rgba(62,231,255,.20)');
    bg.addColorStop(0.6, 'rgba(90,60,180,.14)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, W);

    // 글로우 격자
    ctx.save();
    ctx.shadowColor = 'rgba(62,231,255,.65)';
    ctx.shadowBlur = 6;
    ctx.strokeStyle = 'rgba(145,235,255,.52)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (var i = 0; i <= 14; i++) {
      var p = m + i * (W - m * 2) / 14;
      ctx.moveTo(m, p); ctx.lineTo(W - m, p);
      ctx.moveTo(p, m); ctx.lineTo(p, W - m);
    }
    ctx.stroke();
    ctx.restore();

    // 빛 스캔
    var scan = (t / 2600) % 1;
    var sg = ctx.createLinearGradient(0, W * scan - 26, 0, W * scan + 26);
    sg.addColorStop(0, 'rgba(62,231,255,0)');
    sg.addColorStop(0.5, 'rgba(62,231,255,.12)');
    sg.addColorStop(1, 'rgba(62,231,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, W, W);

    // 화점
    ctx.fillStyle = 'rgba(150,240,255,.6)';
    [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]].forEach(function (st) {
      ctx.beginPath();
      ctx.arc(m + st[0] * gap, m + st[1] * gap, Math.max(1.6, W * 0.006), 0, Math.PI * 2);
      ctx.fill();
    });

    // 돌
    var stones = [[6, 7, 1], [8, 6, 2], [7, 8, 1], [9, 7, 2], [7, 6, 1], [8, 8, 2], [5, 8, 1], [6, 5, 2], [9, 9, 1], [8, 7, 1]];
    for (var s = 0; s < stones.length; s++) {
      var reveal = ((t - s * 240) / 2600 + 10) % 1;
      if (reveal < 0.03) continue;
      var st2 = stones[s];
      var px = m + st2[0] * gap;
      var py = m + st2[1] * gap;
      var r = gap * 0.5;
      var isB = st2[2] === 1;
      var rg = ctx.createRadialGradient(px - r * 0.34, py - r * 0.36, r * 0.1, px, py, r);
      if (isB) {
        rg.addColorStop(0, '#93a8cc'); rg.addColorStop(0.4, '#39445c'); rg.addColorStop(1, '#080c14');
      } else {
        rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.55, '#e6f2ff'); rg.addColorStop(1, '#93a6c4');
      }
      ctx.save();
      ctx.shadowColor = isB ? 'rgba(120,170,255,.85)' : 'rgba(210,245,255,.95)';
      ctx.shadowBlur = gap * 0.5;
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 승리 라인
    var lp = (t / 3000) % 1;
    if (lp > 0.5) {
      var k = Math.min(1, (lp - 0.5) / 0.2);
      ctx.save();
      ctx.strokeStyle = acc;
      ctx.lineWidth = Math.max(2.4, gap * 0.22);
      ctx.shadowColor = acc;
      ctx.shadowBlur = 18;
      ctx.lineCap = 'round';
      var x1 = m + 5 * gap, y1 = m + 9 * gap;
      var x2 = m + 9 * gap, y2 = m + 5 * gap;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(U.lerp(x1, x2, k), U.lerp(y1, y2, k));
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'omok',
    title: '스피드 오목 Pro',
    icon: '⚫',
    genre: 'board',
    accent: '#ffd166',
    isNew: true,
    desc: 'AI 3단계 · 2인 대전 · 네온/우드 테마. 12초 턴 타이머에 2탭 조준까지.',
    keywords: '오목 omok 바둑 보드 전략 AI 대전 5목 gomoku',
    best: function (v) { return v + '연승'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
