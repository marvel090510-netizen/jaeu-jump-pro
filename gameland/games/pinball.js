/* ============================================================
   🎱 네온 핀볼: 핀볼 아케이드 — GameLand 모듈 (v1.0)
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지로 맞춤 → 모든 해상도 동일 손맛
   • 왼쪽 화면 터치 = 왼쪽 플리퍼, 오른쪽 화면 터치 = 오른쪽 플리퍼
     (키보드: Z/← 왼쪽, M/→ 오른쪽, Space 발사·양쪽 플리퍼)
   • 네온 범퍼 3개 + 슬링샷 2개 + 롤오버 3개(전부 점등 = 멀티볼)
   • 볼 3개, 콤보 배수 최대 ×3.0, 폰용 ⏸ 일시정지 버튼 포함
   • CSS는 파일 안에서 <style>로 직접 주입 → 포털 style.css 수정 불필요
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var TAU = Math.PI * 2;
  var GRAV = 1500;                 // 중력 px/s^2
  var BALL_R = 9;
  var FLIP_LEN = 64;
  var FLIP_REST = 0.5;             // 플리퍼 쉬는 각도 (아래쪽, rad)
  var FLIP_UP = -0.55;             // 플리퍼 친 각도 (위쪽, rad)
  var FLIP_SPEED = 14;             // 플리퍼 회전 속도 rad/s
  var MAX_BALLS = 3;
  var MAX_COMBO_BONUS = 20;
  var WALL_L = 16, WALL_R = VW - 16, WALL_T = 16;
  var FLIP_Y = 782;
  var FLIP_LX = 148, FLIP_RX = VW - 148;

  var BUMPERS = [
    { x: 132, y: 246, r: 27, col: '#ff4fd8', glow: '#f0c' },
    { x: 348, y: 246, r: 27, col: '#22e6ff', glow: '#0af' },
    { x: 240, y: 152, r: 29, col: '#ffd23f', glow: '#fa0' }
  ];
  var SLINGS = [
    { x: 74, y: 648, r: 24, col: '#7dff6a' },
    { x: VW - 74, y: 648, r: 24, col: '#7dff6a' }
  ];
  var ROLLS = [
    { x: 118, y: 96, r: 13 }, { x: 240, y: 82, r: 13 }, { x: 362, y: 96, r: 13 }
  ];
  // 벽 선분들: [x1,y1,x2,y2] — 공이 튕기는 직선 벽
  var WALLS = [
    [WALL_L, WALL_T, WALL_L, 690],            // 왼쪽 외벽
    [WALL_R, WALL_T, WALL_R, 690],            // 오른쪽 외벽
    [WALL_L, WALL_T, WALL_R, WALL_T],         // 천장
    [WALL_L, 690, FLIP_LX - 6, FLIP_Y + 4],   // 왼쪽 하단 경사
    [WALL_R, 690, FLIP_RX + 6, FLIP_Y + 4]    // 오른쪽 하단 경사
  ];

  var CSS =
    '.pb-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px) 8px}' +
    '.pb-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}' +
    '.pb-frame{position:relative;display:block;margin:0 auto;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px rgba(34,230,255,.18),0 26px 64px -34px #000}' +
    '.pb-canvas{display:block;border-radius:18px;touch-action:none;background:#05070f}' +
    '.pb-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;pointer-events:none;z-index:3}' +
    '.pb-hud-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
    '.pb-hud .gm-pill{background:rgba(6,10,20,.62);backdrop-filter:blur(6px);border-color:rgba(34,230,255,.25);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
    '.pb-score{font-weight:900;color:#dffaff}' +
    '.pb-combo{color:#ffd166;border-color:rgba(255,209,102,.42)}' +
    '.pb-combo.is-hot{color:#ff9de2;border-color:rgba(255,157,226,.55);box-shadow:0 0 10px rgba(255,157,226,.35)}' +
    '.pb-balls{color:#9df3ff}' +
    '.pb-pause{pointer-events:auto;cursor:pointer;min-width:30px;text-align:center}' +
    '.pb-banner{position:absolute;top:22%;left:0;right:0;text-align:center;font-size:22px;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(34,230,255,.9),0 2px 0 rgba(0,0,0,.4);opacity:0;pointer-events:none;z-index:4;letter-spacing:.5px}' +
    '.pb-banner.show{animation:pbBanner .9s ease-out}' +
    '@keyframes pbBanner{0%{opacity:0;transform:scale(.7)}18%{opacity:1;transform:scale(1.06)}32%{transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:scale(1)}}' +
    '.pb-hint{position:absolute;left:0;right:0;bottom:12px;text-align:center;font-size:11px;color:rgba(223,234,255,.75);pointer-events:none;z-index:3;transition:opacity .6s}' +
    '.pb-hint.is-fade{opacity:0}' +
    '.pb-ready{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.55);backdrop-filter:blur(2px);z-index:5;padding:14px}' + '.pb-ready[hidden]{display:none}' +
    '.pb-ready-card{width:min(92%,340px);text-align:center;background:linear-gradient(180deg,rgba(10,16,34,.96),rgba(6,8,20,.96));border:1px solid rgba(34,230,255,.35);border-radius:18px;padding:18px 16px 16px;box-shadow:0 18px 44px -18px #000}' +
    '.pb-ready-ico{font-size:34px;display:block;margin-bottom:6px}' +
    '.pb-ready-card h4{margin:0 0 8px;font-size:19px;color:#fff}' +
    '.pb-ready-card h4 em{display:block;font-size:10px;font-style:normal;letter-spacing:3px;color:#22e6ff;margin-top:3px}' +
    '.pb-ready-card p{margin:0 0 10px;font-size:12px;line-height:1.65;color:#c6d4ee}' +
    '.pb-ready-card p b{color:#fff}' +
    '.pb-ready-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}' +
    '.pb-ready-keys span{font-size:10.5px;color:#9df3ff;background:rgba(34,230,255,.1);border:1px solid rgba(34,230,255,.25);border-radius:999px;padding:3px 8px}' +
    '.pb-start{width:100%}' +
    '.pb-flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.55),rgba(255,255,255,0) 65%);opacity:0;pointer-events:none;z-index:4}' +
    '.pb-flash.is-on{animation:pbFlash .28s ease-out}' +
    '@keyframes pbFlash{0%{opacity:1}100%{opacity:0}}' +
    '.pb-tips{margin:0;font-size:10.5px;color:#8fa1c2;text-align:center}';

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    root.innerHTML =
      '<div class="pb-wrap">' +
        '<div class="pb-stage" id="pbStage">' +
          '<div class="pb-frame" id="pbFrame">' +
            '<canvas class="pb-canvas" id="pbCanvas" aria-label="네온 핀볼"></canvas>' +
            '<div class="pb-hud">' +
              '<div class="pb-hud-col">' +
                '<span class="gm-pill pb-score" id="pbScore">0점</span>' +
                '<span class="gm-pill pb-combo" id="pbCombo">COMBO ×1.0</span>' +
              '</div>' +
              '<div class="pb-hud-col">' +
                '<span class="gm-pill pb-balls" id="pbBalls">●●●</span>' +
                '<button class="gm-pill pb-pause" id="pbPause" type="button" aria-label="일시정지">⏸</button>' +
              '</div>' +
            '</div>' +
            '<div class="pb-banner" id="pbBanner"></div>' +
            '<div class="pb-hint" id="pbHint">👈 왼쪽 터치 = 왼쪽 플리퍼 · 오른쪽 터치 = 오른쪽 플리퍼</div>' +
            '<div class="pb-ready" id="pbReady">' +
              '<div class="pb-ready-card">' +
                '<span class="pb-ready-ico">🎱</span>' +
                '<h4>네온 핀볼<em>PINBALL ARCADE</em></h4>' +
                '<p>화면 <b>왼쪽</b>을 누르면 왼쪽 플리퍼, <b>오른쪽</b>을 누르면 오른쪽 플리퍼!<br>' +
                '네온 <b>범퍼</b>에 맞힐수록 콤보가 올라가요.<br>' +
                '위쪽 <b>롤오버 3개</b>를 전부 켜면 <b>멀티볼</b>!<br>' +
                '플리퍼 사이로 빠지면 볼 1개 소진. 볼 3개로 최고 점수에 도전!</p>' +
                '<div class="pb-ready-keys"><span>왼쪽 터치 · Z</span><span>오른쪽 터치 · M</span><span>Space 발사</span><span>범퍼 연속 = 콤보</span></div>' +
                '<button class="gm-btn gm-btn-primary pb-start" id="pbStart" type="button">▶ 발사하기</button>' +
              '</div>' +
            '</div>' +
            '<div class="pb-flash" id="pbFlash"></div>' +
          '</div>' +
        '</div>' +
        '<p class="pb-tips">범퍼 100점 · 슬링샷 50점 · 롤오버 150점 · 콤보 최대 ×3.0 · 멀티볼 보너스</p>' +
      '</div>';

    var stageEl = root.querySelector('#pbStage');
    var frameEl = root.querySelector('#pbFrame');
    var cv = root.querySelector('#pbCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#pbScore');
    var elCombo = root.querySelector('#pbCombo');
    var elBalls = root.querySelector('#pbBalls');
    var elPause = root.querySelector('#pbPause');
    var elBanner = root.querySelector('#pbBanner');
    var elHint = root.querySelector('#pbHint');
    var elReady = root.querySelector('#pbReady');
    var elFlash = root.querySelector('#pbFlash');

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'ready',        // ready | run | over
      paused: false,
      t: 0,
      score: 0, combo: 0, maxCombo: 0, mult: 1,
      ballsLeft: 3,          // 남은 볼 (현재 플레이 중인 볼 제외)
      ballsInPlay: 0,
      comboT: 0,             // 콤보 유지 타이머
      hintT: 0,
      multi: false
    };
    var balls = [];          // {x,y,vx,vy,trail:[]}
    var floats = [];
    var particles = new GL.fx.Particles(280);
    var shaker = new GL.fx.Shaker();
    var bumperFlash = [0, 0, 0];   // 범퍼 점등 타이머
    var slingFlash = [0, 0];
    var rollLit = [false, false, false];
    var rollFlash = [0, 0, 0];
    // v3.6: 테이블 전체 네온 라이트 쇼 · 범퍼 미션 멀티볼
    var tablePulse = 0, tablePulseX = VW / 2, tablePulseY = 300, tablePulseCol = '#22e6ff';
    var bumperHits = 0, bumperMission = 10, multiCount = 0;

    // 플리퍼: 각도 a, 목표 각도, 눌림 여부
    var flipL = { x: FLIP_LX, y: FLIP_Y, a: FLIP_REST, dir: 1, held: false };
    var flipR = { x: FLIP_RX, y: FLIP_Y, a: Math.PI - FLIP_REST, dir: -1, held: false };

    var bgStars = [];
    for (var i = 0; i < 56; i++) {
      bgStars.push({
        x: Math.random() * VW, y: Math.random() * VH,
        sz: 0.7 + Math.random() * 1.6, a: 0.12 + Math.random() * 0.45,
        tw: Math.random() * TAU, sp: 0.6 + Math.random() * 1.6
      });
    }

    var dpr = 1, cssW = 0, cssH = 0, scale = 1;
    var bgGrad = null;
    var glowCache = {};

    // 글로우 스프라이트 캐시 (매 프레임 그라디언트 생성 방지 — FPS용)
    function glowSprite(col) {
      if (glowCache[col]) return glowCache[col];
      var s = 96, c = document.createElement('canvas');
      c.width = c.height = s;
      var g = c.getContext('2d');
      var rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      rg.addColorStop(0, col);
      rg.addColorStop(0.34, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, s, s);
      glowCache[col] = c;
      return c;
    }
    function softGlow(x, y, r, col, a) {
      var img = glowSprite(col);
      ctx.globalAlpha = a;
      ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }

    function flipTip(f) {
      return { x: f.x + Math.cos(f.a) * FLIP_LEN, y: f.y + Math.sin(f.a) * FLIP_LEN };
    }

    /* ---------------- 레이아웃 ---------------- */
    function layout() {
      var aw = Math.max(120, stageEl.clientWidth - 4);
      var ah = Math.max(160, stageEl.clientHeight - 2);
      var sc = Math.min(aw / VW, ah / VH);
      cssW = Math.max(1, Math.floor(VW * sc));
      cssH = Math.max(1, Math.floor(VH * sc));
      scale = cssW / VW;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.style.width = cssW + 'px';
      cv.style.height = cssH + 'px';
      frameEl.style.width = cssW + 'px';
      frameEl.style.height = cssH + 'px';
      cv.width = Math.max(1, Math.round(cssW * dpr));
      cv.height = Math.max(1, Math.round(cssH * dpr));
      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#0a0e24');
      bgGrad.addColorStop(0.55, '#05070f');
      bgGrad.addColorStop(1, '#12051f');
    }

    /* ---------------- HUD ---------------- */
    function updateHud() {
      elScore.textContent = U.num(G.score) + '점';
      elCombo.textContent = 'COMBO ×' + G.mult.toFixed(1);
      elCombo.classList.toggle('is-hot', G.combo >= 5);
      var n = G.ballsLeft + G.ballsInPlay;
      elBalls.textContent = n > 0 ? '●'.repeat(Math.min(3, n)) + (n > 3 ? '+' + (n - 3) : '') : '○';
      elPause.textContent = G.paused ? '▶' : '⏸';
    }

    function banner(txt) {
      elBanner.textContent = txt;
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
    }

    function float(x, y, txt, col, size, ttl) {
      floats.push({ x: x, y: y, txt: txt, col: col || '#fff', size: size || 12, ttl: ttl || 0.8, t: 0 });
      if (floats.length > 26) floats.shift();
    }

    function flash() {
      elFlash.classList.remove('is-on');
      void elFlash.offsetWidth;
      elFlash.classList.add('is-on');
    }

    function coinReward(s) {
      if (s >= 20000) return 40;
      if (s >= 12000) return 32;
      if (s >= 6000) return 22;
      if (s >= 3000) return 14;
      if (s >= 1200) return 8;
      if (s >= 400) return 4;
      if (s >= 100) return 2;
      return 0;
    }

    function addScore(base, x, y, label) {
      bumpCombo();
      var gain = Math.round(base * G.mult);
      G.score += gain;
      if (x != null) float(x, y - 18, '+' + gain + (label ? ' ' + label : ''), '#ffffff', 12, 0.8);
      updateHud();
      return gain;
    }

    function bumpCombo() {
      G.combo += 1;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      G.mult = 1 + Math.min(G.combo, MAX_COMBO_BONUS) * 0.1;
      G.comboT = 2.0; // 2초 안에 또 맞혀야 콤보 유지
      if (G.combo > 0 && G.combo % 5 === 0) api.sfx.combo(Math.min(8, G.combo));
    }

    // v3.6: 배수 구간 색 — ×1대 시안 → ×2대 마젠타 → ×3 금빛
    function multColor(m) {
      if (m >= 2.9) return '#ffd23f';
      if (m >= 2.0) return '#ff4fd8';
      if (m >= 1.5) return '#a97bff';
      return '#22e6ff';
    }

    /* ---------------- 볼 ---------------- */
    function spawnBall(vx) {
      // 발사 레인: 오른쪽 벽을 따라 떨어져 오른쪽 플리퍼로 — 발사 직후
      // 가운데 롤오버를 스쳐서 점수가 저절로 오르는 것을 방지
      var b = {
        x: VW - 28, y: 56,
        vx: vx == null ? 0 : vx,
        vy: 40,
        trail: []
      };
      balls.push(b);
      G.ballsInPlay = balls.length;
      updateHud();
      return b;
    }

    function launchBall() {
      // v3.5: 일시정지 중에는 볼을 발사하지 않고 200ms 뒤 재시도
      if (G.paused) {
        launchTimer = setTimeout(function () { launchTimer = 0; launchBall(); }, 200);
        return;
      }
      if (G.phase !== 'run') return;
      if (balls.length > 0) return; // 이미 플레이 중이면 발사 안 함
      if (G.ballsLeft <= 0) return;
      G.ballsLeft -= 1;
      spawnBall();
      api.sfx.fire();
      banner('BALL ' + (3 - G.ballsLeft));
    }

    function loseBall(idx) {
      balls.splice(idx, 1);
      G.ballsInPlay = balls.length;
      G.combo = 0; G.mult = 1; G.comboT = 0;
      updateHud();
      if (balls.length > 0) return; // 멀티볼 중 다른 볼이 남아 있음
      if (G.ballsLeft > 0) {
        banner('다음 볼 준비!');
        api.sfx.drop();
        launchTimer = setTimeout(function () { launchTimer = 0; if (G.phase === 'run') launchBall(); }, 650);
      } else {
        gameOver();
      }
    }

    function gameOver() {
      if (G.phase !== 'run') return;
      G.phase = 'over';
      var reward = coinReward(G.score);
      var isBest = api.setBest(G.score);
      if (reward) api.addCoins(reward, '네온 핀볼 점수');
      shaker.add(14, 0.5);
      flash();
      api.sfx.lose();
      updateHud();

      var ov = document.createElement('div');
      overEl = ov;
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '🎱') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '게임 오버!') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : '볼 3개를 다 썼어요. 롤오버를 켜면 멀티볼이 열려요') + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(G.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>최대 콤보</small><b>' + U.num(G.maxCombo) + '</b></div>' +
            '<div class="gm-result-cell"><small>멀티볼</small><b>' + (G.multi ? '성공!' : '-') + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            '최고 기록 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="pbAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="pbLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      function onAgain() {
        if (overEl) { overEl.remove(); overEl = null; }
        startGame();
      }
      function onLeave() { api.back(); }
      ov.querySelector('#pbAgain').addEventListener('click', onAgain);
      ov.querySelector('#pbLeave').addEventListener('click', onLeave);
    }

    /* ---------------- 충돌 ---------------- */
    // 원-선분 충돌: 공을 선분 밖으로 밀고, 법선 방향 속도를 반사
    function collideSegment(b, x1, y1, x2, y2, rest) {
      var dx = x2 - x1, dy = y2 - y1;
      var len2 = dx * dx + dy * dy;
      if (len2 < 0.0001) return false;
      var t = ((b.x - x1) * dx + (b.y - y1) * dy) / len2;
      t = U.clamp(t, 0, 1);
      var px = x1 + dx * t, py = y1 + dy * t;
      var nx = b.x - px, ny = b.y - py;
      var d = Math.sqrt(nx * nx + ny * ny);
      var minD = BALL_R;
      if (d >= minD || d === 0) return false;
      nx /= d; ny /= d;
      b.x = px + nx * minD;
      b.y = py + ny * minD;
      var vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        var r = rest == null ? 0.45 : rest;
        b.vx -= (1 + r) * vn * nx;
        b.vy -= (1 + r) * vn * ny;
      }
      return true;
    }

    // 원-원 충돌 (범퍼/슬링샷): 맞으면 튕기고 점수
    function collideCircle(b, cx, cy, r, kick, scoreBase, label, onHit) {
      var dx = b.x - cx, dy = b.y - cy;
      var d = Math.sqrt(dx * dx + dy * dy);
      var minD = BALL_R + r;
      if (d >= minD || d === 0) return false;
      dx /= d; dy /= d;
      b.x = cx + dx * minD;
      b.y = cy + dy * minD;
      var vn = b.vx * dx + b.vy * dy;
      var speed = Math.max(kick, -vn * 1.15 + 120);
      b.vx = dx * speed + b.vx * 0.12;
      b.vy = dy * speed + b.vy * 0.12;
      if (scoreBase) addScore(scoreBase, b.x, b.y, label);
      if (onHit) onHit();
      return true;
    }

    function flipperHit(b, f) {
      var tip = flipTip(f);
      var hit = collideSegment(b, f.x, f.y, tip.x, tip.y, 0.25);
      if (!hit) return;
      // 플리퍼가 움직이는 중이면 접촉점에 회전 속도 전달
      if (f.held) {
        var rx = b.x - f.x, ry = b.y - f.y;
        var rr = Math.sqrt(rx * rx + ry * ry) || 1;
        var w = FLIP_SPEED * 0.9;
        // 왼쪽: 반시계 위쪽, 오른쪽: 시계 위쪽
        var tx = -ry / rr * w * rr * f.dir * -1;
        var ty = rx / rr * w * rr * f.dir * -1;
        // 위쪽 성분만 강하게: 팁 쪽일수록 세게
        var k = U.clamp(rr / FLIP_LEN, 0.25, 1);
        b.vx += tx * k * 0.55;
        b.vy += ty * k * 0.55 - 260 * k;
        if (b.vy > -240) b.vy = -240 - 120 * k;
        api.sfx.bounce();
        particles.ring(b.x, b.y, 4, 30, '#22e6ff', 0.25, 2);
      }
    }

    /* ---------------- 업데이트 ---------------- */
    function update(dt) {
      // 플리퍼 각도 이동
      moveFlipper(flipL, dt);
      moveFlipper(flipR, dt);

      // 콤보 타이머
      if (G.comboT > 0) {
        G.comboT -= dt;
        if (G.comboT <= 0 && G.combo > 0) {
          G.combo = 0; G.mult = 1;
          updateHud();
        }
      }
      for (var fi = 0; fi < 3; fi++) {
        if (bumperFlash[fi] > 0) bumperFlash[fi] -= dt;
        if (rollFlash[fi] > 0) rollFlash[fi] -= dt;
      }
      for (var si = 0; si < 2; si++) if (slingFlash[si] > 0) slingFlash[si] -= dt;
      if (tablePulse > 0) tablePulse = Math.max(0, tablePulse - dt * 2.6);

      // 볼 물리 (프레임 드랍 시에도 관통하지 않도록 동적 서브스텝 — 목표 6ms)
      var sub = U.clamp(Math.ceil(dt / 0.006), 3, 16);
      var sdt = dt / sub;
      for (var s = 0; s < sub; s++) stepBalls(sdt);

      // 힌트 페이드
      if (G.hintT > 0) {
        G.hintT -= dt;
        if (G.hintT <= 0) elHint.classList.add('is-fade');
      }

      particles.update(dt);
      shaker.update(dt);
      for (var f = floats.length - 1; f >= 0; f--) {
        floats[f].t += dt;
        if (floats[f].t >= floats[f].ttl) floats.splice(f, 1);
      }
    }

    function moveFlipper(f, dt) {
      var target = f.held ? FLIP_UP : FLIP_REST;
      if (f.dir < 0) target = Math.PI - target; // 오른쪽 플리퍼는 미러
      var diff = target - f.a;
      var maxStep = FLIP_SPEED * dt;
      if (Math.abs(diff) <= maxStep) f.a = target;
      else f.a += (diff > 0 ? maxStep : -maxStep) * 1;
    }

    function stepBalls(dt) {
      for (var i = balls.length - 1; i >= 0; i--) {
        var b = balls[i];
        b.vy += GRAV * dt;
        // 속도 상한 (터널링 방지)
        var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (sp > 1150) { b.vx *= 1150 / sp; b.vy *= 1150 / sp; }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 10) b.trail.shift();

        // 벽
        for (var w = 0; w < WALLS.length; w++) {
          collideSegment(b, WALLS[w][0], WALLS[w][1], WALLS[w][2], WALLS[w][3], 0.5);
        }
        // 천장 모서리 둥글게: 모서리 원 2개
        collideCircle(b, WALL_L + 26, WALL_T + 26, 22, 0, 0, null, null);
        collideCircle(b, WALL_R - 26, WALL_T + 26, 22, 0, 0, null, null);

        // 범퍼
        for (var bi = 0; bi < BUMPERS.length; bi++) {
          var bp = BUMPERS[bi];
          if (collideCircle(b, bp.x, bp.y, bp.r, 420, 100, null, (function (idx) {
            return function () { onBumperHit(idx); };
          })(bi))) { /* 점수는 collideCircle 안에서 */ }
        }
        // 슬링샷
        for (var si2 = 0; si2 < SLINGS.length; si2++) {
          var sl = SLINGS[si2];
          if (collideCircle(b, sl.x, sl.y, sl.r, 380, 50, null, (function (idx) {
            return function () {
              slingFlash[idx] = 0.15;
              tablePulse = Math.min(1, tablePulse + 0.34);
              tablePulseX = sl.x; tablePulseY = sl.y; tablePulseCol = sl.col;
              shaker.add(1.8, 0.1);
              particles.ring(sl.x, sl.y, 4, 34, sl.col, 0.26, 2);
              api.sfx.stone();
            };
          })(si2))) { /* */ }
        }
        // 롤오버: 공이 위쪽 레인을 지나면 점등
        for (var ri = 0; ri < ROLLS.length; ri++) {
          var ro = ROLLS[ri];
          var rdx = b.x - ro.x, rdy = b.y - ro.y;
          if (rdx * rdx + rdy * rdy < (BALL_R + ro.r + 4) * (BALL_R + ro.r + 4) && !rollLit[ri]) {
            rollLit[ri] = true;
            rollFlash[ri] = 0.3;
            addScore(150, ro.x, ro.y, 'ROLLOVER');
            api.sfx.coin();
            checkMultiball();
          }
        }

        // 플리퍼
        flipperHit(b, flipL);
        flipperHit(b, flipR);

        // 배수: 플리퍼 사이로 빠지면 볼 소진
        if (b.y - BALL_R > VH + 20 || (b.y > FLIP_Y + 46 && b.x > FLIP_LX + FLIP_LEN - 14 && b.x < FLIP_RX - FLIP_LEN + 14)) {
          loseBall(i);
        }
      }
    }

    function checkMultiball() {
      if (rollLit[0] && rollLit[1] && rollLit[2]) {
        rollLit = [false, false, false];
        fireMulti('rollover', '✨ 롤오버 멀티볼! ✨');
      }
    }

    // v3.6: 범퍼 히트 미션으로도 2구 멀티볼 발동
    function bumpMissionMulti() {
      if (balls.length >= MAX_BALLS) { addScore(500, VW / 2, 260, 'MISSION BONUS'); return; }
      fireMulti('bumper', '🎯 범퍼 미션 멀티볼!');
    }

    function fireMulti(src, label) {
      G.multi = true;
      multiCount++;
      banner(label);
      api.sfx.power();
      api.sfx.fever();
      tablePulse = 1; tablePulseX = VW / 2; tablePulseY = 300; tablePulseCol = '#ffd23f';
      shaker.add(5, 0.24);
      flash();
      particles.burst(VW / 2, 150, 30, { colors: ['#ffd23f', '#22e6ff', '#ff4fd8'], speedMin: 100, speedMax: 340, ttl: 0.8, size: 3, grav: 0, shape: 'spark' });
      if (balls.length < MAX_BALLS) {
        var nb = spawnBall(U.rand(-180, 180));
        nb.y = 140 + Math.random() * 40;
        float(VW / 2, 220, '볼 추가!', '#ffd23f', 15, 1.0);
      } else {
        addScore(500, VW / 2, 220, 'MULTIBALL BONUS');
      }
    }

    /* ---------------- 그리기 ---------------- */
    function drawScene() {
      var base = dpr * scale;
      ctx.setTransform(base, 0, 0, base, 0, 0);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, VW, VH);

      // 배경 별
      for (var i = 0; i < bgStars.length; i++) {
        var bs = bgStars[i];
        var tw = 0.55 + 0.45 * Math.sin(G.t * bs.sp + bs.tw);
        ctx.globalAlpha = bs.a * tw;
        ctx.fillStyle = '#dfeaff';
        ctx.fillRect(bs.x, bs.y, bs.sz, bs.sz);
      }
      ctx.globalAlpha = 1;

      var sh = shaker.offset();
      ctx.setTransform(base, 0, 0, base, sh.x * base, sh.y * base);

      drawTable();
      drawBumpers();
      drawSlings();
      drawRollovers();
      drawLightShow();
      drawFlippers();
      drawBalls();
      particles.draw(ctx);
      drawFloats();
      drawMultMeter();

      ctx.setTransform(base, 0, 0, base, 0, 0);
    }

    function drawTable() {
      // 테이블 외곽 네온 라인 (shadowBlur 대신 두 겹 선으로 글로우 표현)
      ctx.save();
      ctx.strokeStyle = 'rgba(34,230,255,.14)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(WALL_L, WALL_T);
      ctx.lineTo(WALL_R, WALL_T);
      ctx.lineTo(WALL_R, 690);
      ctx.lineTo(FLIP_RX + 6, FLIP_Y + 4);
      ctx.moveTo(WALL_L, 690);
      ctx.lineTo(FLIP_LX - 6, FLIP_Y + 4);
      ctx.moveTo(WALL_L, WALL_T);
      ctx.lineTo(WALL_L, 690);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(34,230,255,.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // 하단 드레인 경고
      ctx.save();
      ctx.fillStyle = 'rgba(255,51,85,.16)';
      ctx.fillRect(FLIP_LX + FLIP_LEN - 14, FLIP_Y + 8, FLIP_RX - FLIP_LEN + 14 - (FLIP_LX + FLIP_LEN - 14), 44);
      ctx.fillStyle = 'rgba(255,95,138,.75)';
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▼ DRAIN ▼', VW / 2, FLIP_Y + 34);
      ctx.restore();

      // 가운데 장식 링
      ctx.save();
      ctx.strokeStyle = 'rgba(255,79,216,.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.arc(VW / 2, 420, 74, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,79,216,.5)';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NEON', VW / 2, 416);
      ctx.fillText('PINBALL', VW / 2, 434);
      ctx.restore();
    }

    // v3.6: 범퍼·슬링샷 타격 시 테이블 전체 네온 펄스
    function drawLightShow() {
      if (tablePulse <= 0.01) return;
      ctx.save();
      var a = tablePulse;
      var rg = ctx.createRadialGradient(tablePulseX, tablePulseY, 8, tablePulseX, tablePulseY, 430);
      rg.addColorStop(0, hexA(tablePulseCol, 0.42 * a));
      rg.addColorStop(0.45, hexA(tablePulseCol, 0.14 * a));
      rg.addColorStop(1, hexA(tablePulseCol, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(WALL_L, WALL_T, WALL_R - WALL_L, 790 - WALL_T);
      // 테이블 외곽 라인이 같이 빛난다
      ctx.globalAlpha = 0.75 * a;
      ctx.strokeStyle = tablePulseCol;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(WALL_L, WALL_T); ctx.lineTo(WALL_R, WALL_T);
      ctx.lineTo(WALL_R, 690); ctx.lineTo(FLIP_RX + 6, FLIP_Y + 4);
      ctx.moveTo(WALL_L, 690);
      ctx.lineTo(FLIP_LX - 6, FLIP_Y + 4);
      ctx.moveTo(WALL_L, WALL_T); ctx.lineTo(WALL_L, 690);
      ctx.stroke();
      ctx.restore();
    }

    // v3.6: 범퍼 타격 공통 처리 — 라이트 쇼 · 셰이크 · 미션 카운트
    function onBumperHit(idx) {
      var bp = BUMPERS[idx];
      bumperFlash[idx] = 0.18;
      tablePulse = Math.min(1, tablePulse + 0.6);
      tablePulseX = bp.x; tablePulseY = bp.y; tablePulseCol = bp.col;
      shaker.add(3.2, 0.14);
      particles.burst(bp.x, bp.y, 10, { colors: [bp.col, '#ffffff'], speedMin: 70, speedMax: 250, ttl: 0.4, size: 2.4, grav: 0, shape: 'spark' });
      particles.ring(bp.x, bp.y, 6, 46, bp.col, 0.34, 2);
      api.sfx.bounce();
      bumperHits++;
      if (bumperHits % bumperMission === 0) bumpMissionMulti();
    }

    function hexA(hex, a) {
      var h = hex.replace('#', '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
    }

    // v3.6: 콤보 멀티플라이어 램프 (10칸) — 채울수록 색이 시안→마젠타→금빛
    function drawMultMeter() {
      var segs = 10, sx = 158, sy = 700, sw = 164, gap = 3;
      var segW = (sw - gap * (segs - 1)) / segs;
      var lit = Math.min(segs, G.combo);
      var col = multColor(G.mult);
      ctx.save();
      ctx.fillStyle = 'rgba(4,8,20,.55)';
      ctx.fillRect(sx - 6, sy - 7, sw + 12, 20);
      for (var i = 0; i < segs; i++) {
        var on = i < lit;
        ctx.globalAlpha = on ? 0.95 : 0.22;
        ctx.fillStyle = on ? col : 'rgba(180,210,255,.6)';
        if (on) { ctx.shadowColor = col; ctx.shadowBlur = 8; }
        ctx.fillRect(sx + i * (segW + gap), sy, segW, 6);
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = col;
      ctx.shadowColor = col; ctx.shadowBlur = 8;
      ctx.fillText('×' + G.mult.toFixed(1), VW / 2, sy + 20);
      ctx.shadowBlur = 0;
      // 범퍼 미션 진행
      if (G.phase === 'run') {
        var prog = bumperHits % bumperMission;
        ctx.font = '800 9px sans-serif';
        ctx.fillStyle = 'rgba(223,234,255,.55)'; ctx.textAlign = 'right';
        ctx.fillText('MULTI ' + prog + '/' + bumperMission, sx + sw, sy - 12);
      }
      ctx.restore();
    }

    function drawBumpers() {
      for (var i = 0; i < BUMPERS.length; i++) {
        var bp = BUMPERS[i];
        var hot = bumperFlash[i] > 0;
        softGlow(bp.x, bp.y, bp.r * 2.2, bp.col, hot ? 0.85 : 0.4);
        ctx.save();
        ctx.fillStyle = hot ? '#ffffff' : '#2a1630';
        ctx.strokeStyle = bp.col;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = bp.col;
        ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r * 0.42, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.beginPath(); ctx.arc(bp.x - bp.r * 0.3, bp.y - bp.r * 0.32, bp.r * 0.16, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    function drawSlings() {
      for (var i = 0; i < SLINGS.length; i++) {
        var sl = SLINGS[i];
        var hot = slingFlash[i] > 0;
        if (hot) softGlow(sl.x, sl.y, sl.r * 1.8, sl.col, 0.6);
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(i === 0 ? 0.5 : -0.5);
        ctx.fillStyle = hot ? '#d8ffd0' : '#14260f';
        ctx.strokeStyle = sl.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-22, -14); ctx.lineTo(22, -14); ctx.lineTo(14, 16); ctx.lineTo(-14, 16);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }

    function drawRollovers() {
      for (var i = 0; i < ROLLS.length; i++) {
        var ro = ROLLS[i];
        var lit = rollLit[i] || rollFlash[i] > 0;
        ctx.save();
        if (lit) { softGlow(ro.x, ro.y, ro.r * 2.2, '#ffd23f', 0.7); }
        ctx.fillStyle = lit ? '#ffd23f' : 'rgba(255,210,63,.14)';
        ctx.strokeStyle = lit ? '#ffe9b0' : 'rgba(255,210,63,.5)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ro.x, ro.y, ro.r, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      // 롤오버 연결선
      ctx.save();
      ctx.strokeStyle = 'rgba(255,210,63,.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ROLLS[0].x, ROLLS[0].y); ctx.lineTo(ROLLS[1].x, ROLLS[1].y); ctx.lineTo(ROLLS[2].x, ROLLS[2].y);
      ctx.stroke();
      ctx.restore();
    }

    function drawFlipper(f) {
      var tip = flipTip(f);
      softGlow((f.x + tip.x) / 2, (f.y + tip.y) / 2, 34, '#22e6ff', f.held ? 0.5 : 0.28);
      ctx.save();
      ctx.strokeStyle = '#22e6ff';
      ctx.lineCap = 'round';
      ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
      // 피벗
      ctx.fillStyle = '#0b2a44';
      ctx.strokeStyle = '#22e6ff';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(f.x, f.y, 7, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    function drawFlippers() {
      drawFlipper(flipL);
      drawFlipper(flipR);
    }

    function drawBalls() {
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        var spd = U.clamp(sp / 950, 0, 1);
        // v3.6: 속도 비례 네온 잔상 트레일 (빠를수록 길고 진하게)
        var tn = b.trail.length;
        if (tn > 1) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.strokeStyle = 'rgba(157,243,255,' + (0.10 + spd * 0.32).toFixed(2) + ')';
          ctx.lineWidth = BALL_R * (0.9 + spd * 1.1);
          ctx.beginPath();
          ctx.moveTo(b.trail[0].x, b.trail[0].y);
          for (var ls = 1; ls < tn; ls++) ctx.lineTo(b.trail[ls].x, b.trail[ls].y);
          ctx.stroke();
          ctx.restore();
        }
        for (var t = 0; t < tn; t++) {
          var p = b.trail[t];
          var f = t / tn;
          ctx.globalAlpha = f * (0.14 + 0.42 * spd);
          ctx.fillStyle = f > 0.7 ? '#ffffff' : '#9df3ff';
          ctx.beginPath(); ctx.arc(p.x, p.y, BALL_R * (0.3 + 0.62 * f), 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        softGlow(b.x, b.y, BALL_R * (2.2 + spd * 1.2), '#9df3ff', 0.5);
        var g = ctx.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, BALL_R);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.5, '#bfefff');
        g.addColorStop(1, '#1f7fb0');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(b.x, b.y, BALL_R, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.7)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    function drawFloats() {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < floats.length; i++) {
        var f = floats[i];
        var k = f.t / f.ttl;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.font = '900 ' + f.size + 'px sans-serif';
        ctx.fillStyle = f.col;
        ctx.fillText(f.txt, f.x, f.y - k * 26);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    /* ---------------- 루프 ---------------- */
    var raf = 0, alive = true, lastTs = 0, launchTimer = 0, overEl = null;

    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) dt = 0.06;
      if (dt < 0) dt = 0;

      if (G.phase === 'run' && !G.paused) {
        G.t += dt;
        update(dt);
      } else {
        G.t += dt * 0.5;
        particles.update(dt);
        shaker.update(dt);
        for (var i = floats.length - 1; i >= 0; i--) {
          floats[i].t += dt;
          if (floats[i].t >= floats[i].ttl) floats.splice(i, 1);
        }
      }
      drawScene();
    }

    /* ---------------- 흐름 ---------------- */
    function resetGame() {
      if (launchTimer) { clearTimeout(launchTimer); launchTimer = 0; }
      balls.length = 0; floats.length = 0;
      particles.clear();
      shaker.t = 0; shaker.mag = 0;
      bumperFlash = [0, 0, 0]; slingFlash = [0, 0]; rollLit = [false, false, false]; rollFlash = [0, 0, 0];
      tablePulse = 0; bumperHits = 0; multiCount = 0;
      G.score = 0; G.combo = 0; G.maxCombo = 0; G.mult = 1;
      G.ballsLeft = 3; G.ballsInPlay = 0; G.comboT = 0; G.t = 0; G.paused = false; G.multi = false;
      G.hintT = 6;
      flipL.a = FLIP_REST; flipR.a = Math.PI - FLIP_REST;
      flipL.held = false; flipR.held = false;
      elHint.classList.remove('is-fade');
      updateHud();
    }

    function startGame() {
      resetGame();
      G.phase = 'run';
      elReady.hidden = true;
      api.addPlay();
      api.sfx.unlock();
      api.sfx.power();
      launchBall();
    }

    /* ---------------- 입력 ---------------- */
    function pressFlipper(side, down) {
      if (side === 'L') {
        if (flipL.held !== down) { flipL.held = down; if (down) api.sfx.tap(); }
      } else {
        if (flipR.held !== down) { flipR.held = down; if (down) api.sfx.tap(); }
      }
    }

    function canvasSide(e) {
      var r = cv.getBoundingClientRect();
      var x = (e.clientX - r.left) / (r.width || 1);
      return x < 0.5 ? 'L' : 'R';
    }

    var activePointers = {}; // pointerId -> side

    function onPointerDown(e) {
      e.preventDefault();
      api.sfx.unlock();
      if (G.phase !== 'run') return;
      var side = canvasSide(e);
      activePointers[e.pointerId] = side;
      pressFlipper(side, true);
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 구형 브라우저 */ }
    }
    cv.addEventListener('pointerdown', onPointerDown);
    function pointerEnd(e) {
      var side = activePointers[e.pointerId];
      if (side) {
        delete activePointers[e.pointerId];
        // 같은 쪽을 누른 다른 손가락이 남아 있으면 플리퍼 유지
        var still = false;
        for (var k in activePointers) if (activePointers[k] === side) still = true;
        if (!still) pressFlipper(side, false);
      }
    }
    cv.addEventListener('pointerup', pointerEnd);
    cv.addEventListener('pointercancel', pointerEnd);

    function isTyping() {
      var a = document.activeElement;
      return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
    }
    function onKeyDown(e) {
      if (isTyping()) return;
      if (e.repeat) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyZ') {
        e.preventDefault();
        if (G.phase === 'ready') { startGame(); return; }
        pressFlipper('L', true);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyM') {
        e.preventDefault();
        if (G.phase === 'ready') { startGame(); return; }
        pressFlipper('R', true);
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (G.phase === 'ready') { startGame(); return; }
        pressFlipper('L', true);
        pressFlipper('R', true);
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        togglePause();
      }
    }
    function onKeyUp(e) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyZ') pressFlipper('L', false);
      else if (e.code === 'ArrowRight' || e.code === 'KeyM') pressFlipper('R', false);
      else if (e.code === 'Space' || e.code === 'Enter') {
        pressFlipper('L', false);
        pressFlipper('R', false);
      }
    }

    function onVis() {
      if (document.hidden) { G.paused = true; updateHud(); }
      else if (G.phase === 'run') { G.paused = false; updateHud(); }
    }

    function togglePause() {
      if (G.phase !== 'run') return;
      G.paused = !G.paused;
      api.sfx.click();
      updateHud();
    }

    function onStartClick() { startGame(); }
    function onPauseClick(e) {
      e.stopPropagation();
      togglePause();
    }
    root.querySelector('#pbStart').addEventListener('click', onStartClick);
    elPause.addEventListener('click', onPauseClick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);

    layout();
    resetGame();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (launchTimer) { clearTimeout(launchTimer); launchTimer = 0; }
        if (overEl) { overEl.remove(); overEl = null; }
        cv.removeEventListener('pointerdown', onPointerDown);
        cv.removeEventListener('pointerup', pointerEnd);
        cv.removeEventListener('pointercancel', pointerEnd);
        root.querySelector('#pbStart').removeEventListener('click', onStartClick);
        elPause.removeEventListener('click', onPauseClick);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
        if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      },
      pause: function () { G.paused = true; updateHud(); },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, score: G.score,
            combo: G.combo, maxCombo: G.maxCombo, mult: G.mult,
            tablePulse: +tablePulse.toFixed(2), bumperHits: bumperHits, multiCount: multiCount,
            ballsLeft: G.ballsLeft, ballsInPlay: G.ballsInPlay,
            balls: balls.map(function (b) { return { x: Math.round(b.x), y: Math.round(b.y), vx: Math.round(b.vx), vy: Math.round(b.vy) }; }),
            flipL: +flipL.a.toFixed(3), flipR: +flipR.a.toFixed(3),
            rollLit: rollLit.slice(), multi: G.multi,
            coins: GL.state.coins, best: api.getBest(),
            size: { cssW: cssW, cssH: cssH, VW: VW, VH: VH, scale: scale },
            readyVisible: !elReady.hidden,
            readyShown: getComputedStyle(elReady).display !== 'none',
            overlay: !!frameEl.querySelector('.gm-overlay')
          };
        },
        start: startGame,
        step: function (dt) { update(dt || 0.016); },
        pressL: function (d) { pressFlipper('L', d !== false); },
        pressR: function (d) { pressFlipper('R', d !== false); },
        launch: launchBall,
        spawnBall: function (x, y, vx, vy) {
          var b = { x: x, y: y, vx: vx || 0, vy: vy || 0, trail: [] };
          balls.push(b); G.ballsInPlay = balls.length; updateHud(); return b;
        },
        hitBumper: function (i) {
          var bp = BUMPERS[i || 0];
          onBumperHit(i || 0);
          addScore(100, bp.x, bp.y, null);
        },
        lightRolls: function () { rollLit = [true, true, true]; checkMultiball(); },
        forceOver: function () { G.ballsLeft = 0; balls.length = 0; G.ballsInPlay = 0; gameOver(); },
        isOver: function () { return G.phase === 'over'; }
      }
    };
  }

  /* ============================================================
     카드 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0e24');
    g.addColorStop(0.6, '#05070f');
    g.addColorStop(1, '#12051f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var cx = w / 2;
    var top = h * 0.16, bot = h * 0.86;
    var lw = w * 0.36, rw = w * 0.64;

    // 배경 별
    ctx.fillStyle = '#dfeaff';
    for (var i = 0; i < 18; i++) {
      var bx = ((i * 47.3) % 100) / 100 * w;
      var by = ((i * 83.7) % 100) / 100 * h;
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 700 + i));
      ctx.fillRect(bx, by, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;

    // 테이블 외곽
    ctx.strokeStyle = 'rgba(34,230,255,.6)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(lw, top); ctx.lineTo(rw, top); ctx.lineTo(rw, bot - 14);
    ctx.lineTo(w * 0.56, bot); ctx.moveTo(lw, bot - 14); ctx.lineTo(w * 0.44, bot);
    ctx.moveTo(lw, top); ctx.lineTo(lw, bot - 14);
    ctx.stroke();

    // 범퍼 3개 (깜빡임)
    var bumps = [
      { x: w * 0.36, y: h * 0.34, c: '#ff4fd8' },
      { x: w * 0.64, y: h * 0.34, c: '#22e6ff' },
      { x: w * 0.5, y: h * 0.24, c: '#ffd23f' }
    ];
    for (var b = 0; b < bumps.length; b++) {
      var bp = bumps[b];
      var pulse = 0.6 + 0.4 * Math.sin(t / 300 + b * 2.1);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = bp.c;
      ctx.beginPath(); ctx.arc(bp.x, bp.y, w * 0.055, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.beginPath(); ctx.arc(bp.x, bp.y, w * 0.022, 0, TAU); ctx.fill();
    }

    // 플리퍼 2개 (살짝 움직임)
    var fl = Math.sin(t / 260) * 0.12;
    ctx.strokeStyle = '#22e6ff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.44, bot);
    ctx.lineTo(w * 0.44 + Math.cos(-0.5 + fl) * w * 0.13, bot + Math.sin(-0.5 + fl) * w * 0.13);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.56, bot);
    ctx.lineTo(w * 0.56 + Math.cos(Math.PI + 0.5 - fl) * w * 0.13, bot + Math.sin(Math.PI + 0.5 - fl) * w * 0.13);
    ctx.stroke();

    // 공: 범퍼 사이를 타원 궤도로
    var a = t / 900;
    var px = cx + Math.cos(a) * w * 0.16;
    var py = h * 0.42 + Math.sin(a * 1.7) * h * 0.12;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px, py, w * 0.028, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9df3ff';
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); ctx.arc(px, py, w * 0.05, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;

    // 비네트
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'pinball',
    title: '네온 핀볼',
    icon: '🎱',
    genre: 'action',
    badge: '아케이드',
    accent: '#22e6ff',
    desc: '핀볼 아케이드. 좌우 터치로 플리퍼를 쳐서 네온 범퍼를 맞히고, 롤오버 3개를 켜면 멀티볼 — 콤보 배수 최대 ×3.0.',
    keywords: '핀볼 플리퍼 범퍼 아케이드 네온 공 멀티볼 pinball flipper bumper arcade neon',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
