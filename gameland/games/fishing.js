/* ============================================================
   🎣 도트 낚시 — GameLand 모듈 (v1.3)
   ------------------------------------------------------------
   • 원작: 말동무의 친구가 만든 「도트 낚시」 (index.html 한 파일)
     - 도트 감성 · 낚싯줄 던지기 · 입질 탭 · 4종 어종 · 60초 점수 → 그대로 살림
   • 원작 검수에서 고친 것
     - 시작 버튼이 display:none 이라 첫 화면에서 안 보이던 문제
     - 끝난 뒤 '다시하기'가 아무 반응 없던 문제(재시작 분기 누락)
     - 조준이 자동 왕복이라 노릴 수 없던 것 → 물속 탭 지점으로 직접 던지기
     - 입질이 매 프레임 0.8 확률로 즉시 터지던 것 → 물고기가 다가와 무는 방식
     - 물고기가 수면 위(부두 높이)에 스폰되던 것 → 수심 구역으로 제한
     - 달이 잘린 사각형으로 그려지던 문제 → 크레센트 스프라이트
     - 콤보 배수와 표시 점수가 어긋나던 문제 → 실제 획득 점수 표시
     - 480×854 캔버스를 늘려 쓰던 비율 왜곡 → 비율 유지 레터박스
     - 전역 touch-action:none, RESULT 중 스폰, 매 프레임 DOM 쓰기 → 정리
   • 게임랜드 규격: 가상 좌표 480×854 · 60fps · WebAudio · 코인 · 최고 기록 · 프리뷰
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;
  var TAU = Math.PI * 2;

  /* ---------------- 무대 기하 ---------------- */
  var VW = 480, VH = 854;
  var WATER_Y = 430;        // 수면
  var DECK_Y = 338;         // 부두 상판
  var DECK_H = 16;
  var HOOK_MIN = 468;       // 낚싯바늘 최소 수심
  var HOOK_MAX = 792;       // 최대 수심
  var ANGLER_MIN = 34, ANGLER_MAX = VW - 34;
  var ROUND_SEC = 60;       // 한 판 60초

  /* ---------------- 어종 ---------------- */
  // r = 출현 비중, zone = 수심 구역, win = 입질 반응 시간(초)
  var SPC = [
    { id: 'sardine', name: '정어리', col: '#9fd8ff', fin: '#5fa8e0', eye: '#0b1a33', pts: 10, spd: 62, r: 0.54, zone: [476, 576], win: 0.62, size: 1.0 },
    { id: 'puffer', name: '복어', col: '#ffd76e', fin: '#e08b3a', eye: '#2a1602', pts: 30, spd: 42, r: 0.28, zone: [548, 668], win: 0.60, size: 1.25 },
    { id: 'octopus', name: '문어', col: '#c58fff', fin: '#8a4fd8', eye: '#1a0b2e', pts: 60, spd: 50, r: 0.13, zone: [650, 782], win: 0.56, size: 1.45 },
    { id: 'gold', name: '황금물고기', col: '#ffe45e', fin: '#ffb000', eye: '#3a2400', pts: 150, spd: 92, r: 0.05, zone: [486, 790], win: 0.46, size: 1.12, rare: true }
  ];

  function pickSpecies() {
    var r = Math.random(), acc = 0;
    for (var i = 0; i < SPC.length; i++) { acc += SPC[i].r; if (r <= acc) return i; }
    return 0;
  }

  function coinReward(s) {
    if (s >= 4000) return 28;
    if (s >= 2800) return 22;
    if (s >= 1900) return 17;
    if (s >= 1300) return 13;
    if (s >= 800) return 9;
    if (s >= 450) return 6;
    if (s >= 200) return 3;
    if (s >= 60) return 1;
    return 0;
  }

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<div class="fp-wrap">' +
        '<div class="fp-stage" id="fpStage">' +
          '<div class="fp-frame" id="fpFrame">' +
            '<canvas class="fp-canvas" id="fpCanvas" aria-label="도트 낚시">물속을 탭해서 낚싯줄을 던지고, 물고기가 물면 탭하세요.</canvas>' +
            '<div class="fp-hud">' +
              '<div class="fp-hud-col">' +
                '<span class="gm-pill fp-score" id="fpScore">0점</span>' +
                '<span class="gm-pill fp-combo" id="fpCombo">×1.0</span>' +
              '</div>' +
              '<div class="fp-hud-col fp-hud-right">' +
                '<span class="gm-pill fp-best" id="fpBest">🏆 0</span>' +
                '<span class="gm-pill fp-time" id="fpTime">60.0</span>' +
              '</div>' +
            '</div>' +
            '<div class="fp-hint" id="fpHint">물속을 탭하면 그 자리에 던져요 👆</div>' +
            '<div class="fp-ready" id="fpReady">' +
              '<div class="fp-ready-card">' +
                '<span class="fp-ready-ico">🎣</span>' +
                '<h4>도트 낚시<em>PIXEL FISHING</em></h4>' +
                '<p><b>물속을 탭</b>하면 그 자리에 낚싯줄을 던져요.<br>' +
                '물고기가 다가와 <b>!</b> 하고 물면 <b>화면을 탭</b>!<br>' +
                '연속으로 잡으면 <b>콤보 배수</b>가 올라가요.<br>' +
                '너무 일찍 당기면 물고기가 도망가요.</p>' +
                '<div class="fp-ready-keys"><span>👆 탭 = 던지기 / 잡기</span><span>Space · Enter</span><span>← → ↑ ↓ 조준</span></div>' +
                '<button class="gm-btn gm-btn-primary fp-start" id="fpStart" type="button">▶ 낚시 시작</button>' +
                '<p class="fp-credit">원작 · 말동무의 친구의 「도트 낚시」</p>' +
              '</div>' +
            '</div>' +
            '<div class="fp-flash" id="fpFlash"></div>' +
          '</div>' +
        '</div>' +
        '<p class="fp-tips">정어리 10 · 복어 30 · 문어 60 · 황금물고기 150 — 깊은 물에 귀한 물고기가 살아요</p>' +
      '</div>';

    var stageEl = root.querySelector('#fpStage');
    var frameEl = root.querySelector('#fpFrame');
    var cv = root.querySelector('#fpCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#fpScore');
    var elCombo = root.querySelector('#fpCombo');
    var elBest = root.querySelector('#fpBest');
    var elTime = root.querySelector('#fpTime');
    var elHint = root.querySelector('#fpHint');
    var elReady = root.querySelector('#fpReady');
    var elFlash = root.querySelector('#fpFlash');

    /* ---------------- 상태 ---------------- */
    var ST = { AIM: 0, CAST: 1, SINK: 2, WAIT: 3, BITE: 4, REEL: 5 };

    var S = {
      phase: 'ready',        // ready | run | over
      paused: false,
      st: ST.AIM,
      t: 0,                  // 경과(초)
      timeLeft: ROUND_SEC,
      score: 0, combo: 0, maxCombo: 0, caught: 0, perfect: 0,
      angX: VW / 2, aimX: VW / 2, aimY: 620,
      rodX: VW / 2 + 26, rodY: DECK_Y - 34,
      fish: [], drops: [], rings: [], floats: [],
      // 캐스팅
      castT: 0, castDur: 0.4, fromX: 0, fromY: 0,
      floatX: VW / 2, floatY: DECK_Y - 34, hookX: VW / 2, hookY: HOOK_MIN,
      sinkT: 0, sinkDur: 0.22, sinkFrom: 0, sinkTo: HOOK_MIN,
      // 입질
      waitT: 0, waitNeed: 1.4, target: null, lureT: 0,
      biteT: 0, biteWin: 0.6, biteFish: null,
      reelT: 0,
      spawnT: 0.3, goldenT: 6, hintT: 6, everCast: false,
      lastSec: -1, shakeT: 0, shakeMag: 0
    };
    var speciesCaught = {};   // 결과 화면용 어종별 마릿수

    var particles = new GL.fx.Particles(240);
    var shaker = new GL.fx.Shaker();

    /* ---------------- 배경 요소 ---------------- */
    var stars = [];
    for (var i = 0; i < 54; i++) {
      stars.push({
        x: Math.random() * VW,
        y: 8 + Math.random() * (WATER_Y - 90),
        s: Math.random() < 0.18 ? 2 : 1,
        a: 0.25 + Math.random() * 0.55,
        tw: Math.random() * TAU,
        sp: 0.5 + Math.random() * 1.7
      });
    }
    var hills = [];
    for (var hI = 0; hI < 5; hI++) {
      hills.push({ x: hI * 130 - 40, w: 130 + Math.random() * 60, h: 30 + Math.random() * 34 });
    }
    var waveSeeds = [];
    for (var wI = 0; wI < 70; wI++) {
      waveSeeds.push({ x: Math.random() * VW, y: WATER_Y + 8 + Math.random() * (VH - WATER_Y - 10), w: 10 + Math.random() * 22, a: 0.05 + Math.random() * 0.14, sp: 0.4 + Math.random() * 1.2 });
    }

    var dpr = 1, cssW = 0, cssH = 0, scale = 1;
    var base = 1;
    var skyGrad = null, waterGrad = null, vignette = null, lanternGlow = null;
    var moonCv = null;

    /* ---------------- 레이아웃 ---------------- */
    function layout() {
      var aw = Math.max(140, stageEl.clientWidth - 4);
      var ah = Math.max(180, stageEl.clientHeight - 2);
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

      skyGrad = ctx.createLinearGradient(0, 0, 0, WATER_Y);
      skyGrad.addColorStop(0, '#070c1e');
      skyGrad.addColorStop(0.55, '#0f1a3a');
      skyGrad.addColorStop(1, '#1d2c53');
      waterGrad = ctx.createLinearGradient(0, WATER_Y, 0, VH);
      waterGrad.addColorStop(0, '#1a4c78');
      waterGrad.addColorStop(0.35, '#103a63');
      waterGrad.addColorStop(1, '#061428');
      vignette = ctx.createRadialGradient(VW / 2, VH * 0.46, VH * 0.22, VW / 2, VH * 0.46, VH * 0.78);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,.55)');
      lanternGlow = ctx.createRadialGradient(0, 0, 2, 0, 0, 90);
      lanternGlow.addColorStop(0, 'rgba(255,214,126,.55)');
      lanternGlow.addColorStop(0.4, 'rgba(255,176,60,.16)');
      lanternGlow.addColorStop(1, 'rgba(255,176,60,0)');
    }

    function buildMoon() {
      var s = 72, c = document.createElement('canvas');
      c.width = c.height = s;
      var g = c.getContext('2d');
      g.fillStyle = '#f8f2dc';
      g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, TAU); g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.beginPath(); g.arc(s / 2 + 12, s / 2 - 7, s / 2 - 2, 0, TAU); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = 'rgba(255,240,200,.35)';
      g.fillRect(s / 2 - 16, s / 2 + 6, 8, 3);
      g.fillRect(s / 2 - 20, s / 2 - 4, 5, 3);
      moonCv = c;
    }

    /* ---------------- HUD ---------------- */
    function mult() { return 1 + Math.min(4, Math.floor(S.combo / 2)) * 0.5; }

    function updateHud() {
      elScore.textContent = U.num(S.score) + '점';
      elCombo.textContent = '×' + mult().toFixed(1);
      elCombo.classList.toggle('is-hot', S.combo >= 6);
      elBest.textContent = '🏆 ' + U.num(Math.max(api.getBest(), S.score));
      elTime.textContent = S.timeLeft.toFixed(1);
      elTime.classList.toggle('is-low', S.phase === 'run' && S.timeLeft <= 10);
    }

    function floatText(x, y, txt, col, size) {
      S.floats.push({ x: x, y: y, txt: txt, col: col || '#fff', size: size || 13, t: 0, ttl: 0.95 });
      if (S.floats.length > 18) S.floats.shift();
    }

    function flash() {
      elFlash.classList.remove('is-on');
      void elFlash.offsetWidth;
      elFlash.classList.add('is-on');
    }

    function splashParticles(x, y, n, col) {
      for (var i = 0; i < n; i++) {
        S.drops.push({
          x: x + U.rand(-6, 6), y: y,
          vx: U.rand(-90, 90), vy: U.rand(-230, -70),
          life: 0, ttl: U.rand(0.35, 0.8),
          size: Math.random() < 0.35 ? 2 : 1,
          col: col || (Math.random() < 0.5 ? '#bfe9ff' : '#ffffff')
        });
      }
      if (S.drops.length > 220) S.drops.splice(0, S.drops.length - 220);
    }

    function ripple(x, y, r1, col, ttl, wide) {
      S.rings.push({ x: x, y: y, r: 4, r1: r1 || 40, a: 1, ttl: ttl || 0.7, col: col || 'rgba(190,235,255,', wide: !!wide });
      if (S.rings.length > 26) S.rings.shift();
    }

    /* ---------------- 물고기 ---------------- */
    function spawnFish(sp, x, y) {
      if (S.fish.length >= 7) return null;
      var idx = (sp == null) ? pickSpecies() : sp;
      var T = SPC[idx];
      var dir = Math.random() < 0.5 ? 1 : -1;
      if (x == null) x = dir > 0 ? -40 : VW + 40;
      var f = {
        sp: idx,
        x: x,
        y: y == null ? pickDepth(T.zone) : y,
        dir: dir,
        spd: T.spd * U.rand(0.8, 1.2),
        ph: Math.random() * TAU,
        wobSpd: 2 + Math.random() * 2.2,
        size: T.size,
        attracted: false,
        flee: 0,
        ttl: idx === SPC.length - 1 ? 9 : 0,
        t: 0,
        dead: false
      };
      S.fish.push(f);
      return f;
    }

    function removeFish(f) {
      var i = S.fish.indexOf(f);
      if (i >= 0) S.fish.splice(i, 1);
    }

    // 같은 수심에 겹쳐 보이지 않도록 기존 물고기와 가장 떨어진 높이를 고른다
    function pickDepth(zone) {
      var bestY = U.rand(zone[0], zone[1]), bestGap = -1;
      for (var k = 0; k < 6; k++) {
        var y = U.rand(zone[0], zone[1]), gap = 1e9;
        for (var i = 0; i < S.fish.length; i++) gap = Math.min(gap, Math.abs(S.fish[i].y - y));
        if (gap > bestGap) { bestGap = gap; bestY = y; }
      }
      return bestY;
    }

    /* ---------------- 흐름 ---------------- */
    function resetGame() {
      S.st = ST.AIM;
      S.t = 0; S.timeLeft = ROUND_SEC;
      S.score = 0; S.combo = 0; S.maxCombo = 0; S.caught = 0; S.perfect = 0;
      S.fish.length = 0; S.drops.length = 0; S.rings.length = 0; S.floats.length = 0;
      particles.clear(); shaker.t = 0; shaker.mag = 0;
      S.aimX = VW / 2; S.aimY = 620; S.angX = VW / 2;
      S.floatX = S.aimX; S.floatY = DECK_Y - 34;
      S.hookX = S.aimX; S.hookY = HOOK_MIN;
      S.target = null; S.biteFish = null; S.waitT = 0;
      S.spawnT = 0.2; S.goldenT = 7; S.hintT = 6; S.everCast = false;
      S.lastSec = -1; S.paused = false;
      speciesCaught = {};
      elHint.style.opacity = '';
      elHint.classList.remove('is-fade');
      elHint.textContent = '물속을 탭하면 그 자리에 던져요 👆';
      updateHud();
    }

    function startGame() {
      resetGame();
      S.phase = 'run';
      frameEl.classList.add('is-playing');
      elReady.hidden = true;
      elHint.classList.remove('is-fade');
      api.addPlay();
      api.sfx.unlock();
      api.sfx.power();
      // 첫 물고기 몇 마리는 미리 풀어 둠
      for (var i = 0; i < 4; i++) spawnFish(null, U.rand(40, VW - 40), null);
      updateHud();
    }

    function endGame() {
      if (S.phase !== 'run') return;
      S.phase = 'over';
      S.target = null; S.biteFish = null;
      var reward = coinReward(S.score);
      var isBest = api.setBest(S.score);
      if (reward) api.addCoins(reward, '도트 낚시 ' + U.num(S.score) + '점');
      api.sfx.finale();
      updateHud();
      showResult(isBest, reward);
    }

    function showResult(isBest, reward) {
      var tops = [];
      for (var k in speciesCaught) if (speciesCaught.hasOwnProperty(k)) tops.push(SPC[k].name + ' ' + speciesCaught[k]);
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '🎣') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '낚시 끝!') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : (S.caught ? '오늘도 잘 잡았어요. 깊은 물의 황금물고기를 노려 보세요!' : '물고기가 물었을 때 탭하면 잡을 수 있어요')) + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(S.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>잡은 물고기</small><b>' + U.num(S.caught) + '마리</b></div>' +
            '<div class="gm-result-cell"><small>최대 콤보</small><b>×' + U.num(S.maxCombo) + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            (tops.length ? tops.join(' · ') + '<br>' : '') +
            '최고 기록 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') +
            (S.perfect ? ' · PERFECT ' + S.perfect : '') +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="fpAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="fpLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#fpAgain').addEventListener('click', function () {
        ov.remove();
        startGame();
      });
      ov.querySelector('#fpLeave').addEventListener('click', function () {
        api.back();
      });
    }

    /* ---------------- 던지기 / 입질 ---------------- */
    function rodTip() {
      return { x: S.angX + 26, y: DECK_Y - 30 };
    }

    function castTo(vx, vy) {
      if (S.phase !== 'run' || S.st !== ST.AIM) return false;
      S.aimX = U.clamp(vx, ANGLER_MIN, ANGLER_MAX);
      S.aimY = U.clamp(vy, HOOK_MIN, HOOK_MAX);
      var tip = rodTip();
      S.fromX = tip.x; S.fromY = tip.y;
      S.floatX = tip.x; S.floatY = tip.y;
      S.hookX = tip.x; S.hookY = tip.y;
      var dx = S.aimX - tip.x, dy = WATER_Y - tip.y;
      S.castDur = U.clamp(0.26 + Math.sqrt(dx * dx + dy * dy) / 1400, 0.26, 0.5);
      S.castT = 0;
      S.st = ST.CAST;
      S.everCast = true;
      S.target = null;
      elHint.classList.add('is-fade');
      api.sfx.cast();
      return true;
    }

    function landCast() {
      S.floatX = S.aimX; S.floatY = WATER_Y + 3;
      S.hookX = S.aimX; S.hookY = WATER_Y + 10;
      S.sinkFrom = S.hookY; S.sinkTo = S.aimY;
      S.sinkT = 0;
      S.sinkDur = 0.12 + (S.sinkTo - WATER_Y) / 1500;
      S.st = ST.SINK;
      api.sfx.splash();
      splashParticles(S.aimX, WATER_Y + 2, 8);
      ripple(S.aimX, WATER_Y + 2, 46, 'rgba(190,235,255,', 0.85, true);
      // 물고기들이 놀라 살짝 흩어짐
      for (var i = 0; i < S.fish.length; i++) {
        var f = S.fish[i];
        if (Math.abs(f.x - S.aimX) < 70 && Math.abs(f.y - WATER_Y) < 160) f.flee = Math.max(f.flee, 0.4);
      }
    }

    function beginWait() {
      S.st = ST.WAIT;
      S.waitT = 0;
      // 던진 지점 근처에서 가장 가까운 물고기가 미끼로 헤엄쳐 온다
      var best = null, bestD = 1e9;
      for (var i = 0; i < S.fish.length; i++) {
        var f = S.fish[i];
        if (f.flee > 0) continue;
        var d = Math.hypot(f.x - S.hookX, f.y - S.hookY);
        if (d < bestD) { bestD = d; best = f; }
      }
      if (best && bestD < 340) {
        S.target = best;
        // 도착 예상 시간 + 여유. 물고기가 늦으면 강제로 입질(그때는 미끼 옆으로 붙여 준다)
        var eta = bestD / (SPC[best.sp].spd * 1.75) + 0.12;
        S.waitNeed = Math.min(2.6, eta + 0.55 + (SPC[best.sp].rare ? 0.25 : 0));
      } else {
        S.target = null;
        S.waitNeed = U.rand(1.5, 2.4);
      }
      S.lureT = 0;
    }

    function beginBite() {
      var f = S.target;
      if (!f || f.dead) {
        // 늦게라도 한 마리 붙인다
        f = spawnFish(pickSpecies(), S.hookX + U.rand(-24, 24), S.hookY + U.rand(6, 26));
      }
      if (!f) { reelIn(); return; }
      S.biteFish = f;
      S.target = f;
      f.attracted = true;
      var T = SPC[f.sp];
      var shrink = Math.min(0.2, S.t / 260);
      S.biteWin = Math.max(0.34, T.win - shrink);
      S.biteT = 0;
      S.st = ST.BITE;
      api.sfx.bite();
      ripple(S.hookX, S.hookY, 26, 'rgba(255,228,120,', 0.5);
    }

    function catchFish(tapping) {
      var f = S.biteFish;
      if (!f) return;
      var T = SPC[f.sp];
      var perfect = S.biteT <= 0.17;
      // 맨손으로 잡은 만큼 배수 제한: 황금은 1.5배까지만
      var gain = Math.round(T.pts * mult() * (perfect ? 1.5 : 1));
      S.score += gain;
      S.combo++;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      S.caught++;
      if (perfect) S.perfect++;
      speciesCaught[f.sp] = (speciesCaught[f.sp] || 0) + 1;
      S.biteFish = null; S.target = null;
      removeFish(f);
      floatText(f.x, f.y - 18, (perfect ? 'PERFECT ' : '') + '+' + U.num(gain), perfect ? '#ffe45e' : '#d8f4ff', perfect ? 15 : 13);
      floatText(f.x, f.y - 2, T.name, T.col, 11);
      splashParticles(f.x, f.y, perfect ? 16 : 10, T.col);
      ripple(f.x, f.y, 34, 'rgba(255,228,120,', 0.55);
      particles.burst(f.x, f.y, perfect ? 18 : 10, {
        colors: [T.col, '#ffffff', T.fin], speedMin: 40, speedMax: 170,
        ttl: 0.6, size: 2.6, grav: 60, shape: 'square'
      });
      api.sfx.fishCatch(perfect || T.rare);
      if (perfect) { api.sfx.coin(); flash(); }
      shaker.add(perfect ? 5 : 3, 0.18);
      S.st = ST.REEL;
      S.reelT = 0;
      updateHud();
    }

    function missFish(reason) {
      S.combo = 0;
      S.biteFish = null;
      var f = S.target;
      if (f && !f.dead) { f.attracted = false; f.flee = 1.4; f.dir = (f.x < S.hookX) ? -1 : 1; }
      S.target = null;
      floatText(S.hookX, S.hookY - 26, reason || '놓쳤어요!', '#ff9aa8', 13);
      api.sfx.fishFlee();
      S.st = ST.REEL;
      S.reelT = 0;
      updateHud();
    }

    function reelIn() {
      S.st = ST.REEL;
      S.reelT = 0;
      S.target = null;
      S.biteFish = null;
      api.sfx.reel();
    }

    function onTap(vx, vy) {
      if (S.phase !== 'run') return;
      if (S.st === ST.AIM) { castTo(vx, vy); return; }
      if (S.st === ST.BITE) { catchFish(true); return; }
      if (S.st === ST.WAIT) {
        // 너무 일찍 당김 — 물고기가 도망
        missFish('성급했어요!');
        return;
      }
      // CAST · SINK · REEL 중의 입력은 무시(연타로 벌 받지 않게)
    }

    /* ---------------- 업데이트 ---------------- */
    function update(dt) {
      if (S.phase !== 'run') {
        particles.update(dt); shaker.update(dt);
        for (var q = S.floats.length - 1; q >= 0; q--) {
          S.floats[q].t += dt;
          if (S.floats[q].t >= S.floats[q].ttl) S.floats.splice(q, 1);
        }
        return;
      }
      S.t += dt;
      S.timeLeft = Math.max(0, ROUND_SEC - S.t);
      var sec = Math.ceil(S.timeLeft * 10);
      if (sec !== S.lastSec) { S.lastSec = sec; updateHud(); }
      if (S.timeLeft <= 0) { endGame(); return; }

      if (S.hintT > 0) {
        S.hintT -= dt;
        if (S.hintT <= 0) elHint.style.opacity = 0;
      }

      // 낚시꾼은 조준점 쪽으로 천천히 이동
      var targetAng = U.clamp(S.aimX, ANGLER_MIN, ANGLER_MAX);
      S.angX += (targetAng - S.angX) * Math.min(1, dt * 9);
      if (Math.abs(targetAng - S.angX) < 0.4) S.angX = targetAng;
      var tip = rodTip();
      S.rodX = tip.x; S.rodY = tip.y;

      // 물고기 생성
      S.spawnT -= dt;
      if (S.spawnT <= 0) {
        var want = 5 - S.fish.length;
        if (want > 0) spawnFish(null);
        S.spawnT = U.rand(0.55, 1.5);
      }
      S.goldenT -= dt;
      if (S.goldenT <= 0) {
        S.goldenT = U.rand(13, 20);
        var hasGold = S.fish.some(function (f) { return f.sp === SPC.length - 1; });
        if (!hasGold && S.t > 6) spawnFish(SPC.length - 1);
      }

      // 물고기 이동
      var diff = 1 + Math.min(0.45, S.t / 150);
      for (var i = S.fish.length - 1; i >= 0; i--) {
        var f = S.fish[i];
        f.t += dt;
        f.ph += f.wobSpd * dt;
        if (f.flee > 0) f.flee -= dt;
        if (f.attracted && S.st === ST.WAIT && S.target === f) {
          var dx = S.hookX - f.x, dy = S.hookY - f.y;
          var d = Math.hypot(dx, dy) || 1;
          var sp = f.spd * 2.0;
          f.x += (dx / d) * sp * dt;
          f.y += (dy / d) * sp * 0.75 * dt;
          if (Math.abs(dx) > 2) f.dir = dx > 0 ? 1 : -1;
          if (d < 15) beginBite();
        } else if (f.attracted && S.st === ST.BITE && S.biteFish === f) {
          f.x += (S.hookX - f.x) * Math.min(1, dt * 8);
          f.y += (S.hookY - f.y) * Math.min(1, dt * 8);
        } else {
          var spd = f.spd * diff * (f.flee > 0 ? 2.1 : 1);
          f.x += f.dir * spd * dt;
          f.y += Math.sin(f.ph * 0.7) * 8 * dt;
          f.y = U.clamp(f.y, 456, HOOK_MAX + 10);
          if (f.x < -70 || f.x > VW + 70) f.dead = true;
          if (f.ttl) { if (f.t > f.ttl) f.dead = true; }
        }
        if (f.dead) {
          if (S.target === f) S.target = null;
          if (S.biteFish === f) S.biteFish = null;
          S.fish.splice(i, 1);
        }
      }

      // 상태별 진행
      if (S.st === ST.CAST) {
        S.castT += dt;
        var k = Math.min(1, S.castT / S.castDur);
        var ex = k * k * (3 - 2 * k);
        S.floatX = S.fromX + (S.aimX - S.fromX) * ex;
        var arc = Math.sin(Math.PI * k) * (52 + Math.abs(S.aimX - S.fromX) * 0.22);
        S.floatY = S.fromY + (WATER_Y + 3 - S.fromY) * ex - arc;
        S.hookX = S.floatX;
        S.hookY = S.floatY + 12;
        if (k >= 1) landCast();
      } else if (S.st === ST.SINK) {
        S.sinkT += dt;
        var sk = Math.min(1, S.sinkT / S.sinkDur);
        S.hookY = S.sinkFrom + (S.sinkTo - S.sinkFrom) * sk;
        S.hookX = S.aimX;
        S.floatY = WATER_Y + 3 + Math.sin(performance.now() / 220) * 1.5;
        if (sk >= 1) beginWait();
      } else if (S.st === ST.WAIT) {
        S.waitT += dt;
        S.floatY = WATER_Y + 3 + Math.sin(performance.now() / 260) * 1.6;
        // 미끼 근처 물고기를 유인
        if (!S.target) {
          var near = null, nd = 1e9;
          for (var j = 0; j < S.fish.length; j++) {
            var g2 = S.fish[j];
            if (g2.flee > 0) continue;
            var dd = Math.hypot(g2.x - S.hookX, g2.y - S.hookY);
            if (dd < nd) { nd = dd; near = g2; }
          }
          if (near && nd < 330) S.target = near;
        }
        if (S.target) S.target.attracted = true;
        if (S.waitT >= S.waitNeed) {
          // 늦어지면 미끼 바로 옆으로 붙여 놓고 입질 (허공에서 무는 것처럼 보이지 않게)
          var tf = S.target;
          if (tf && !tf.dead && Math.hypot(tf.x - S.hookX, tf.y - S.hookY) > 26) {
            tf.x = S.hookX + (tf.dir > 0 ? -14 : 14);
            tf.y = S.hookY + 2;
          }
          beginBite();
        }
        // 가끔 물고기가 지나가며 물기 직전 물결
        if (S.target && Math.hypot(S.target.x - S.hookX, S.target.y - S.hookY) < 60 && Math.random() < dt * 3) {
          ripple(S.hookX + U.rand(-8, 8), WATER_Y + 3, 20, 'rgba(190,235,255,', 0.6, true);
        }
      } else if (S.st === ST.BITE) {
        S.biteT += dt;
        S.floatY = WATER_Y + 3 + Math.sin(S.biteT * 42) * 4.5;
        S.hookY = S.sinkTo + Math.sin(S.biteT * 30) * 2;
        if (S.biteT >= S.biteWin) missFish('놓쳤어요!');
      } else if (S.st === ST.REEL) {
        S.reelT += dt;
        var rk = Math.min(1, S.reelT / 0.34);
        S.floatX = S.aimX + (S.rodX - S.aimX) * rk;
        S.floatY = (WATER_Y + 3) + (S.rodY - WATER_Y - 3) * rk;
        S.hookX = S.floatX;
        S.hookY = S.floatY + 12;
        if (rk >= 1) {
          S.st = ST.AIM;
          S.waitT = 0;
        }
      }

      // 물방울 · 물결 · 텍스트
      for (var p = S.drops.length - 1; p >= 0; p--) {
        var d2 = S.drops[p];
        d2.life += dt;
        d2.vy += 620 * dt;
        d2.x += d2.vx * dt;
        d2.y += d2.vy * dt;
        if (d2.life >= d2.ttl || d2.y > VH) S.drops.splice(p, 1);
      }
      for (var r = S.rings.length - 1; r >= 0; r--) {
        var rg = S.rings[r];
        rg.a -= dt / rg.ttl;
        rg.r += (rg.r1 - rg.r) * Math.min(1, dt * 3.4);
        if (rg.a <= 0) S.rings.splice(r, 1);
      }
      for (var ft = S.floats.length - 1; ft >= 0; ft--) {
        S.floats[ft].t += dt;
        if (S.floats[ft].t >= S.floats[ft].ttl) S.floats.splice(ft, 1);
      }
      particles.update(dt);
      shaker.update(dt);
    }

    /* ---------------- 그리기 ---------------- */
    function px(v) { return Math.round(v); }

    function drawSky() {
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, VW, WATER_Y + 1);
      // 별
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var tw = 0.55 + 0.45 * Math.sin(S.t * s.sp + s.tw);
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = '#e8f1ff';
        ctx.fillRect(px(s.x), px(s.y), s.s, s.s);
      }
      ctx.globalAlpha = 1;
      // 달
      if (moonCv) {
        ctx.globalAlpha = 0.95;
        ctx.drawImage(moonCv, VW - 104, 40, 52, 52);
        ctx.globalAlpha = 1;
        var mg = ctx.createRadialGradient(VW - 78, 66, 8, VW - 78, 66, 70);
        mg.addColorStop(0, 'rgba(255,248,220,.16)');
        mg.addColorStop(1, 'rgba(255,248,220,0)');
        ctx.fillStyle = mg;
        ctx.fillRect(VW - 150, -6, 150, 150);
      }
      // 먼 산
      ctx.fillStyle = '#0a1430';
      for (var hi = 0; hi < hills.length; hi++) {
        var hd = hills[hi];
        ctx.beginPath();
        ctx.moveTo(hd.x, WATER_Y);
        ctx.lineTo(hd.x + hd.w * 0.5, WATER_Y - hd.h);
        ctx.lineTo(hd.x + hd.w, WATER_Y);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawWater() {
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, WATER_Y, VW, VH - WATER_Y);
      // 수평선 빛
      ctx.fillStyle = 'rgba(150,220,255,.30)';
      ctx.fillRect(0, WATER_Y, VW, 2);
      // 달빛 반사
      var mx = VW - 78;
      for (var i = 0; i < 16; i++) {
        var y = WATER_Y + 6 + i * 10;
        var w = 26 - i * 1.1 + Math.sin(S.t * 2.2 + i * 0.7) * 6;
        ctx.globalAlpha = 0.16 * (1 - i / 18);
        ctx.fillStyle = '#cfe8ff';
        ctx.fillRect(px(mx - w / 2), px(y), px(w), 2);
      }
      ctx.globalAlpha = 1;
      // 물결
      for (var w = 0; w < waveSeeds.length; w++) {
        var wv = waveSeeds[w];
        var yy = wv.y + Math.sin(S.t * wv.sp + wv.x * 0.05) * 2;
        ctx.globalAlpha = wv.a;
        ctx.fillStyle = '#9fd8ff';
        ctx.fillRect(px(wv.x + Math.sin(S.t * 0.6 + w) * 6), px(yy), px(wv.w), 1);
      }
      ctx.globalAlpha = 1;
    }

    function drawPier() {
      // 부두 상판
      ctx.fillStyle = '#5c4326';
      ctx.fillRect(0, DECK_Y, VW, DECK_H);
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(0, DECK_Y, VW, 5);
      ctx.fillStyle = '#3b2a18';
      for (var x = 0; x < VW; x += 48) ctx.fillRect(x, DECK_Y, 3, DECK_H);
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.fillRect(0, DECK_Y + DECK_H - 3, VW, 3);
      // 기둥
      for (var p = 10; p < VW; p += 62) {
        ctx.fillStyle = '#4a3520';
        ctx.fillRect(p, DECK_Y + DECK_H, 8, WATER_Y - DECK_Y - DECK_H);
        ctx.fillStyle = '#3a2817';
        ctx.fillRect(p, DECK_Y + DECK_H, 2, WATER_Y - DECK_Y - DECK_H);
        ctx.fillStyle = 'rgba(20,30,50,.5)';
        ctx.fillRect(p - 1, WATER_Y - 4, 10, 6);
      }
      // 난간
      ctx.fillStyle = '#6b4d2b';
      ctx.fillRect(0, DECK_Y - 3, VW, 3);
      // 등불
      var lx = 392, ly = DECK_Y - 64;
      ctx.fillStyle = '#3a2817';
      ctx.fillRect(lx, ly + 8, 3, 56);
      ctx.save();
      ctx.translate(lx + 1, ly + 8);
      ctx.fillStyle = lanternGlow;
      ctx.fillRect(-90, -90, 180, 180);
      ctx.restore();
      ctx.fillStyle = '#ffd67e';
      ctx.fillRect(lx - 5, ly, 13, 11);
      ctx.fillStyle = '#8a5a1e';
      ctx.fillRect(lx - 6, ly - 2, 15, 3);
      ctx.fillStyle = 'rgba(255,240,190,.9)';
      ctx.fillRect(lx - 1, ly + 2, 3, 5);
      // 양동이
      ctx.fillStyle = '#2f4a63';
      ctx.fillRect(58, DECK_Y - 16, 20, 16);
      ctx.fillStyle = '#3f6082';
      ctx.fillRect(58, DECK_Y - 16, 20, 4);
      ctx.fillStyle = '#1d2c40';
      ctx.fillRect(58, DECK_Y - 12, 20, 2);
    }

    function drawAngler() {
      var x = px(S.angX), y = px(DECK_Y + 4);
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.fillRect(x - 14, y - 2, 30, 4);
      // 다리
      ctx.fillStyle = '#22304d';
      ctx.fillRect(x - 10, y - 10, 8, 10);
      ctx.fillRect(x + 3, y - 10, 8, 10);
      // 몸
      ctx.fillStyle = '#314069';
      ctx.fillRect(x - 12, y - 30, 25, 21);
      ctx.fillStyle = '#3d5081';
      ctx.fillRect(x - 12, y - 30, 25, 5);
      // 팔(낚싯대 쪽)
      ctx.fillStyle = '#314069';
      ctx.fillRect(x + 9, y - 24, 10, 5);
      // 머리
      ctx.fillStyle = '#f4c990';
      ctx.fillRect(x - 8, y - 42, 17, 13);
      // 모자
      ctx.fillStyle = '#e8b06a';
      ctx.fillRect(x - 10, y - 50, 21, 9);
      ctx.fillStyle = '#d84f4f';
      ctx.fillRect(x - 11, y - 51, 23, 4);
      // 눈
      ctx.fillStyle = '#1a2233';
      ctx.fillRect(x - 3, y - 37, 2, 2);
      ctx.fillRect(x + 4, y - 37, 2, 2);
      // 낚싯대
      ctx.strokeStyle = '#c9a06a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 14, y - 22);
      ctx.lineTo(x + 26, y - 34);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.15)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 15, y - 24);
      ctx.lineTo(x + 26, y - 35);
      ctx.stroke();
    }

    function drawFish(f) {
      var T = SPC[f.sp];
      var s = f.size;
      var x = px(f.x);
      var y = px(f.y + Math.sin(f.ph) * 3);
      ctx.save();
      ctx.translate(x, y);
      if (f.dir < 0) ctx.scale(-1, 1);
      var bob = Math.sin(f.ph * 1.6) * 1;

      // 몸통
      ctx.fillStyle = T.col;
      ctx.fillRect(px(-16 * s), px(-6 * s), px(26 * s), px(12 * s));
      // 꼬리
      ctx.beginPath();
      ctx.moveTo(px(10 * s), 0);
      ctx.lineTo(px(20 * s), px(-8 * s + bob));
      ctx.lineTo(px(20 * s), px(8 * s + bob));
      ctx.closePath();
      ctx.fill();
      // 등지느러미
      ctx.fillStyle = T.fin;
      ctx.fillRect(px(-3 * s), px(-10 * s), px(9 * s), px(4 * s));
      // 배지느러미
      ctx.fillRect(px(-2 * s), px(5 * s), px(6 * s), px(3 * s));
      // 눈
      ctx.fillStyle = '#f4f7ff';
      ctx.fillRect(px(3 * s), px(-4 * s), px(4 * s), px(4 * s));
      ctx.fillStyle = T.eye;
      ctx.fillRect(px(5 * s), px(-3 * s), px(2 * s), px(2 * s));

      if (T.id === 'puffer') {
        ctx.fillStyle = T.fin;
        for (var i = -3; i < 4; i++) ctx.fillRect(px(i * 5 * s), px(-12 * s), px(2 * s), px(3 * s));
        for (var j = -3; j < 4; j++) ctx.fillRect(px(j * 5 * s), px(8 * s), px(2 * s), px(3 * s));
      } else if (T.id === 'octopus') {
        ctx.fillStyle = T.fin;
        for (var t = 0; t < 5; t++) {
          var tw2 = Math.sin(f.ph * 2 + t) * 2;
          ctx.fillRect(px((-14 + t * 5) * s), px(5 * s + tw2), px(3 * s), px(7 * s));
        }
      } else if (T.id === 'gold') {
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        var tw3 = (Math.sin(f.ph * 3) + 1) / 2;
        ctx.fillRect(px(-13 * s), px(-5 * s), px(4 * s), 2);
        ctx.globalAlpha = 0.5 + tw3 * 0.5;
        ctx.fillRect(px(12 * s), px(-9 * s - tw3 * 4), 3, 3);
        ctx.fillRect(px(-18 * s), px(2 * s), 2, 2);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    function drawLineAndFloat() {
      var showLine = (S.st === ST.CAST || S.st === ST.SINK || S.st === ST.WAIT || S.st === ST.BITE || S.st === ST.REEL);
      if (showLine) {
        var tip = { x: S.rodX, y: S.rodY };
        var fx = px(S.floatX), fy = px(S.floatY);
        ctx.strokeStyle = 'rgba(226,238,255,.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px(tip.x), px(tip.y));
        // 살짝 처지는 줄
        var sag = Math.min(26, Math.abs(fx - tip.x) * 0.12);
        ctx.quadraticCurveTo(px((tip.x + fx) / 2), px((tip.y + fy) / 2 + sag), fx, fy);
        ctx.stroke();
        // 수면 아래 낚싯줄
        if (S.st === ST.SINK || S.st === ST.WAIT || S.st === ST.BITE) {
          ctx.strokeStyle = 'rgba(200,228,255,.4)';
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.lineTo(px(S.hookX), px(S.hookY));
          ctx.stroke();
          // 바늘
          var hx = px(S.hookX), hy = px(S.hookY);
          ctx.fillStyle = '#e8f2ff';
          ctx.fillRect(hx - 1, hy - 2, 2, 7);
          ctx.fillRect(hx - 4, hy + 4, 4, 2);
          // 미끼
          ctx.fillStyle = SPC[S.target ? S.target.sp : 0].col;
          ctx.globalAlpha = 0.9;
          ctx.fillRect(hx - 3, hy + 1, 3, 3);
          ctx.globalAlpha = 1;
        }
        // 찌
        var bobY = fy;
        ctx.fillStyle = '#ff5f5f';
        ctx.fillRect(fx - 5, px(bobY) - 7, 10, 8);
        ctx.fillStyle = '#f7f7ff';
        ctx.fillRect(fx - 5, px(bobY) + 1, 10, 3);
        ctx.fillStyle = 'rgba(255,120,120,.35)';
        ctx.fillRect(fx - 7, px(bobY) - 9, 14, 2);
      }
    }

    function drawAim() {
      if (S.st !== ST.AIM) return;
      var tip = rodTip();
      var ax = px(S.aimX), ay = px(S.aimY);
      // 예상 낙하 지점 표시
      ctx.strokeStyle = 'rgba(180,225,255,.35)';
      ctx.setLineDash([5, 7]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px(tip.x), px(tip.y));
      ctx.quadraticCurveTo(px((tip.x + ax) / 2), px((tip.y + WATER_Y) / 2 - 60), ax, WATER_Y + 3);
      ctx.stroke();
      ctx.setLineDash([]);
      // 수면 링
      ctx.strokeStyle = 'rgba(160,230,255,.55)';
      ctx.beginPath();
      ctx.ellipse(ax, WATER_Y + 3, 16, 5, 0, 0, TAU);
      ctx.stroke();
      // 조준 크로스 (물고기 위에서도 보이게 어두운 테두리)
      var pulse = 0.6 + 0.4 * Math.sin(S.t * 6);
      ctx.strokeStyle = 'rgba(4,14,24,.65)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ax - 11, ay); ctx.lineTo(ax - 3, ay);
      ctx.moveTo(ax + 3, ay); ctx.lineTo(ax + 11, ay);
      ctx.moveTo(ax, ay - 11); ctx.lineTo(ax, ay - 3);
      ctx.moveTo(ax, ay + 3); ctx.lineTo(ax, ay + 11);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,235,255,' + (0.55 + pulse * 0.45).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ax - 10, ay); ctx.lineTo(ax - 3, ay);
      ctx.moveTo(ax + 3, ay); ctx.lineTo(ax + 10, ay);
      ctx.moveTo(ax, ay - 10); ctx.lineTo(ax, ay - 3);
      ctx.moveTo(ax, ay + 3); ctx.lineTo(ax, ay + 10);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,235,255,.35)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(ax, ay, 7, 0, TAU); ctx.stroke();
      // 깊이 눈금
      ctx.fillStyle = 'rgba(180,225,255,.22)';
      for (var d = 480; d < VH - 20; d += 40) {
        ctx.fillRect(ax + 16, d, 8, 1);
      }
    }

    function drawBite() {
      if (S.st !== ST.BITE) return;
      var fx = px(S.floatX), fy = px(S.floatY);
      var k = S.biteT / S.biteWin;
      // 미끼 쪽에도 표시 (깊게 던졌을 때 시선이 따라가게)
      var hx = px(S.hookX), hy = px(S.hookY);
      if (hy - fy > 40) {
        ctx.strokeStyle = (k < 0.55 ? 'rgba(255,228,94,' : 'rgba(255,122,136,') + Math.max(0, 0.85 - k * 0.6).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(hx, hy, 22 + Math.sin(S.biteT * 26) * 3, 0, TAU); ctx.stroke();
      }
      // 남은 시간 링
      ctx.strokeStyle = k < 0.55 ? '#ffe45e' : '#ff7a88';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(fx, fy - 2, 17, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k));
      ctx.stroke();
      // !
      var blink = (S.biteT * 12 | 0) % 2;
      ctx.font = '900 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = blink ? '#ffe45e' : '#ffffff';
      ctx.strokeStyle = 'rgba(6,12,26,.85)';
      ctx.lineWidth = 4;
      ctx.strokeText('!', fx, fy - 30);
      ctx.fillText('!', fx, fy - 30);
      ctx.textAlign = 'left';
      ctx.lineWidth = 1;
    }

    function drawRings() {
      for (var i = 0; i < S.rings.length; i++) {
        var r = S.rings[i];
        ctx.strokeStyle = r.col + Math.max(0, r.a).toFixed(2) + ')';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (r.wide) ctx.ellipse(r.x, r.y, r.r, r.r * 0.34, 0, 0, TAU);
        else ctx.arc(r.x, r.y, r.r, 0, TAU);
        ctx.stroke();
      }
      for (var d = 0; d < S.drops.length; d++) {
        var p = S.drops[d];
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.ttl);
        ctx.fillStyle = p.col;
        ctx.fillRect(px(p.x), px(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;
    }

    function drawFloats() {
      ctx.textAlign = 'center';
      for (var i = 0; i < S.floats.length; i++) {
        var f = S.floats[i];
        var k = f.t / f.ttl;
        ctx.globalAlpha = Math.max(0, 1 - k * k);
        ctx.font = '900 ' + f.size + 'px sans-serif';
        ctx.strokeStyle = 'rgba(4,10,22,.8)';
        ctx.lineWidth = 3;
        ctx.strokeText(f.txt, px(f.x), px(f.y - k * 30));
        ctx.fillStyle = f.col;
        ctx.fillText(f.txt, px(f.x), px(f.y - k * 30));
      }
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
      ctx.textAlign = 'left';
    }

    function drawScene() {
      var b = base;
      var sh = shaker.offset();
      ctx.setTransform(b, 0, 0, b, sh.x * b, sh.y * b);
      ctx.clearRect(-10, -10, VW + 20, VH + 20);

      drawSky();
      drawWater();
      // 물고기(수면 아래)
      for (var i = 0; i < S.fish.length; i++) drawFish(S.fish[i]);
      drawPier();
      drawLineAndFloat();
      drawAngler();
      drawAim();
      drawBite();
      drawRings();
      particles.draw(ctx);
      drawFloats();

      // 비네트
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, VW, VH);

      // 남은 시간 10초 이하 경고
      if (S.phase === 'run' && S.timeLeft <= 10) {
        var a = 0.06 + 0.05 * Math.sin(S.t * 9);
        ctx.fillStyle = 'rgba(255,80,110,' + a.toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    /* ---------------- 입력 ---------------- */
    function toVirtual(e) {
      var rect = cv.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) / rect.width * VW,
        y: (e.clientY - rect.top) / rect.height * VH
      };
    }

    function onPointerDown(e) {
      if (S.phase !== 'run') return;
      e.preventDefault();
      api.sfx.unlock();
      var p = toVirtual(e);
      onTap(p.x, p.y);
    }

    function onPointerMove(e) {
      if (S.phase !== 'run' || S.st !== ST.AIM) return;
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var p = toVirtual(e);
      S.aimX = U.clamp(p.x, ANGLER_MIN, ANGLER_MAX);
      S.aimY = U.clamp(p.y, HOOK_MIN, HOOK_MAX);
    }

    function onKeyDown(e) {
      if (document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;
      if (S.phase === 'ready') {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          startGame();
        }
        return;
      }
      if (S.phase !== 'run') return;
      var step = e.shiftKey ? 44 : 20;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        S.aimX = U.clamp(S.aimX - step, ANGLER_MIN, ANGLER_MAX);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        S.aimX = U.clamp(S.aimX + step, ANGLER_MIN, ANGLER_MAX);
      } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        S.aimY = U.clamp(S.aimY - step * 1.4, HOOK_MIN, HOOK_MAX);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        S.aimY = U.clamp(S.aimY + step * 1.4, HOOK_MIN, HOOK_MAX);
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        onTap(S.aimX, S.aimY);
      }
    }

    function onVis() {
      if (document.hidden) { S.paused = true; }
      else if (S.phase === 'run') { S.paused = false; }
    }

    cv.addEventListener('pointerdown', onPointerDown, { passive: false });
    cv.addEventListener('pointermove', onPointerMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);
    root.querySelector('#fpStart').addEventListener('click', function () { startGame(); });

    /* ---------------- 루프 ---------------- */
    var raf = 0, alive = true, lastTs = 0;

    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) dt = 0.06;
      if (dt < 0) dt = 0;
      if (S.phase === 'run' && !S.paused) {
        update(dt);
      } else {
        // 대기 화면에서도 물고기와 파동은 천천히 움직여 살아 있게
        for (var i = S.floats.length - 1; i >= 0; i--) {
          S.floats[i].t += dt;
          if (S.floats[i].t >= S.floats[i].ttl) S.floats.splice(i, 1);
        }
        particles.update(dt);
        shaker.update(dt);
      }
      drawScene();
    }

    layout();
    buildMoon();
    resetGame();
    updateHud();
    elBest.textContent = '🏆 ' + U.num(api.getBest());
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        cv.removeEventListener('pointerdown', onPointerDown);
        cv.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
      },
      pause: function () { S.paused = true; },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return {
            phase: S.phase, paused: S.paused, st: S.st,
            score: S.score, combo: S.combo, mult: mult(), maxCombo: S.maxCombo,
            caught: S.caught, perfect: S.perfect,
            timeLeft: +S.timeLeft.toFixed(2),
            aim: { x: Math.round(S.aimX), y: Math.round(S.aimY) },
            hook: { x: Math.round(S.hookX), y: Math.round(S.hookY) },
            fish: S.fish.map(function (f) { return { sp: f.sp, x: Math.round(f.x), y: Math.round(f.y), attracted: f.attracted }; }),
            awaiting: S.st === ST.WAIT, biting: S.st === ST.BITE,
            biteLeft: S.st === ST.BITE ? +(S.biteWin - S.biteT).toFixed(2) : 0,
            coins: GL.state.coins, best: api.getBest(),
            size: { cssW: cssW, cssH: cssH, scale: +scale.toFixed(3) },
            readyVisible: !elReady.hidden,
            overlay: !!frameEl.querySelector('.gm-overlay')
          };
        },
        start: startGame,
        castAt: castTo,
        tap: function () { onTap(S.aimX, S.aimY); },
        biteNow: function () { if (S.st === ST.WAIT) beginBite(); },
        forceOver: function () { endGame(); },
        setTime: function (t) { S.t = t; S.timeLeft = Math.max(0, ROUND_SEC - t); },
        addFish: function (sp, x, y) { return !!spawnFish(sp, x, y); },
        button: function () { return elReady.hidden; }
      }
    };
  }

  /* ============================================================
     카드 프리뷰 — 밤바다 부두, 찌가 까딱이는 장면
     ============================================================ */
  function preview(c, w, h, t) {
    var HY = h * 0.46;
    // 하늘
    var sky = c.createLinearGradient(0, 0, 0, HY);
    sky.addColorStop(0, '#070c1e');
    sky.addColorStop(1, '#1d2c53');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, HY);
    // 별
    for (var i = 0; i < 26; i++) {
      var sx = ((i * 61.7) % 100) / 100 * w;
      var sy = ((i * 37.3) % 100) / 100 * HY * 0.9;
      c.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t / 620 + i));
      c.fillStyle = '#e8f1ff';
      c.fillRect(sx, sy, 1.5, 1.5);
    }
    c.globalAlpha = 1;
    // 달
    var mr = Math.min(w, h) * 0.075;
    c.fillStyle = '#f8f2dc';
    c.beginPath(); c.arc(w - mr * 2.2, mr * 1.9, mr, 0, TAU); c.fill();
    c.fillStyle = '#0a1024';
    c.globalAlpha = 0.9;
    c.beginPath(); c.arc(w - mr * 1.75, mr * 1.55, mr, 0, TAU); c.fill();
    c.globalAlpha = 1;
    // 물
    var wt = c.createLinearGradient(0, HY, 0, h);
    wt.addColorStop(0, '#1a4c78');
    wt.addColorStop(1, '#061428');
    c.fillStyle = wt;
    c.fillRect(0, HY, w, h - HY);
    c.fillStyle = 'rgba(150,220,255,.3)';
    c.fillRect(0, HY, w, 1.5);
    // 물결
    c.fillStyle = 'rgba(160,215,255,.22)';
    for (var k = 0; k < 5; k++) {
      var wy = HY + 8 + k * (h - HY) * 0.19;
      var off = Math.sin(t / 480 + k) * 5;
      for (var x2 = 0; x2 < w; x2 += 22) c.fillRect(x2 + off, wy, 11, 1);
    }
    // 물고기 두 마리
    var fx = ((t / 26) % (w + 60)) - 30;
    var fy = HY + (h - HY) * 0.68;
    c.save();
    c.translate(fx, fy);
    c.fillStyle = '#9fd8ff';
    c.fillRect(-9, -4, 15, 8);
    c.beginPath(); c.moveTo(6, 0); c.lineTo(12, -5); c.lineTo(12, 5); c.closePath(); c.fill();
    c.fillStyle = '#5fa8e0';
    c.fillRect(-2, -6, 5, 2);
    c.fillStyle = '#0b1a33';
    c.fillRect(2, -2, 2, 2);
    c.restore();
    var gx = w - (((t / 34) % (w + 80)) - 40);
    c.save();
    c.translate(gx, HY + (h - HY) * 0.36);
    c.scale(-1, 1);
    c.fillStyle = '#ffd76e';
    c.fillRect(-11, -5, 18, 10);
    c.beginPath(); c.moveTo(7, 0); c.lineTo(14, -6); c.lineTo(14, 6); c.closePath(); c.fill();
    c.fillStyle = '#e08b3a';
    for (var s2 = -3; s2 < 4; s2++) c.fillRect(s2 * 4, -8, 2, 3);
    c.restore();
    // 부두
    c.fillStyle = '#5c4326';
    c.fillRect(0, HY - 14, w, 9);
    c.fillStyle = '#7a5a34';
    c.fillRect(0, HY - 14, w, 3);
    c.fillStyle = '#4a3520';
    for (var p2 = 8; p2 < w; p2 += 26) c.fillRect(p2, HY - 5, 3, 12);
    // 낚시꾼
    var ax = w * 0.3, ay = HY - 12;
    c.fillStyle = '#314069';
    c.fillRect(ax - 6, ay - 14, 12, 11);
    c.fillStyle = '#f4c990';
    c.fillRect(ax - 4, ay - 22, 9, 8);
    c.fillStyle = '#e8b06a';
    c.fillRect(ax - 5, ay - 26, 11, 5);
    c.fillStyle = '#d84f4f';
    c.fillRect(ax - 6, ay - 27, 13, 2);
    c.fillStyle = '#1a2233';
    c.fillRect(ax - 1, ay - 19, 1.5, 1.5);
    // 낚싯줄 + 찌
    var bx = ax + 16 + Math.sin(t / 900) * 6;
    var by = HY + (h - HY) * 0.22 + Math.sin(t / 200) * 2;
    c.strokeStyle = 'rgba(226,238,255,.6)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(ax + 8, ay - 16);
    c.quadraticCurveTo((ax + 8 + bx) / 2, ay - 20, bx, by);
    c.stroke();
    c.strokeStyle = 'rgba(200,228,255,.28)';
    c.beginPath(); c.moveTo(bx, by); c.lineTo(bx, by + 12); c.stroke();
    c.fillStyle = '#ff5f5f';
    c.fillRect(bx - 3, by - 5, 6, 5);
    c.fillStyle = '#f7f7ff';
    c.fillRect(bx - 3, by, 6, 2);
    // 찌 물결
    c.strokeStyle = 'rgba(180,230,255,.35)';
    c.beginPath(); c.ellipse(bx, by + 2, 9 + Math.sin(t / 300) * 2, 2.5, 0, 0, TAU); c.stroke();
    // 비네트
    var vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    c.fillStyle = vg;
    c.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'fishing',
    title: '도트 낚시',
    icon: '🎣',
    genre: 'action',
    accent: '#58e6c8',
    isNew: true,
    desc: '도트 낚시. 물속을 탭해 원하는 자리에 던지고, 물고기가 물면 탭! 60초 동안 콤보로 점수를 쌓는 타이밍 아케이드 — 원작: 말동무의 친구.',
    keywords: '낚시 도트 픽셀 물고기 찌 입질 탭 타이밍 60초 콤보 바다 밤 fishing pixel fish',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
