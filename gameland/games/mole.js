/* ============================================================
   🔨 네온 두더지 — GameLand 모듈
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지(레터박스)
   • 3×4 구멍 · 45초 · 콤보 배수(최대 ×3.0) · 황금 두더지 · 헬멧 두더지(2번 타격) · 폭탄(피하기!)
   • 놓치거나 헛치면 콤보가 끊겨요 · 폭탄을 치면 -4초
   • 🔥 FEVER TIME — 8콤보 달성 시 6초간 점수 2배 + 테두리 네온 글로우 + 황금 두더지 확률 UP
   • 타격 네온 충격파 링 2중 · 관통 스파크 · 망치 궤적/타격 별 · 화면 펀치 줌
   • 파티클 · 화면 흔들림 · 망치 연출 · api.sfx 합성음 · 코인 · 최고 기록 · ⏸ 버튼 · 프리뷰
   • destroy() 에서 rAF·모든 리스너·타이머 해제, 가로 스크롤 0
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;
  var TAU = Math.PI * 2;

  /* ---------------- 무대 기하 ---------------- */
  var VW = 480, VH = 854;
  var COLS = 3, ROWS = 4;
  var GX0 = 100, GDX = 140, GY0 = 262, GDY = 160;
  var HOLE_RX = 50, HOLE_RY = 20;
  var ROUND_SEC = 45;
  var BOMB_PENALTY = 4;
  var FEVER_COMBO = 8;           // 이 콤보 도달 → FEVER TIME
  var FEVER_SEC = 6;             // FEVER 지속(초)
  var FEVER_MUL = 2;             // FEVER 점수 2배
  var FEVER_STEP = 8;            // FEVER 재발동에 필요한 추가 콤보

  function coinReward(s) {
    if (s >= 1800) return 24;
    if (s >= 1200) return 16;
    if (s >= 800) return 10;
    if (s >= 500) return 6;
    if (s >= 250) return 3;
    if (s >= 100) return 1;
    return 0;
  }

  function holePos(i) {
    return { x: GX0 + (i % COLS) * GDX, y: GY0 + Math.floor(i / COLS) * GDY };
  }

  var TYPES = {
    normal: { pts: 10, col: '#c98a5a', dark: '#7a4a2a' },
    gold: { pts: 40, col: '#ffe45e', dark: '#d49a00' },
    helmet: { pts: 25, col: '#c98a5a', dark: '#7a4a2a' },
    bomb: { pts: 0, col: '#2a2a3a', dark: '#111' }
  };

  /* ---------------- 카드 프리뷰 ---------------- */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0d1230'); g.addColorStop(1, '#1b0f3a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var cs = Math.min(w / 3.4, h / 3.2);
    for (var r = 0; r < 2; r++) for (var c = 0; c < 3; c++) {
      var x = w / 2 + (c - 1) * cs * 1.05, y = h * 0.38 + r * cs * 0.95;
      var k = Math.max(0, Math.sin(t * 2.2 + (r * 3 + c) * 1.7));
      ctx.save();
      ctx.beginPath(); ctx.rect(x - cs, y - cs, cs * 2, cs + cs * 0.16); ctx.clip();
      ctx.fillStyle = (r * 3 + c) % 4 === 0 ? '#ffe45e' : '#c98a5a';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = (r * 3 + c) % 4 === 0 ? 12 : 0;
      ctx.beginPath(); ctx.arc(x, y + cs * 0.55 - k * cs * 0.6, cs * 0.34, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#05040f';
      ctx.beginPath(); ctx.ellipse(x, y + cs * 0.18, cs * 0.4, cs * 0.14, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(120,255,220,.45)'; ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<style>' +
      '.mo-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px)}' +
      '.mo-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center;overflow:hidden}' +
      '.mo-frame{position:relative;display:block;margin:0 auto;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px rgba(255,170,90,.24),0 26px 64px -34px #000}' +
      '.mo-canvas{display:block;border-radius:18px;touch-action:none;background:#0d1230}' +
      '.mo-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;pointer-events:none;z-index:3}' +
      '.mo-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
      '.mo-col.r{justify-content:flex-end}' +
      '.mo-hud .gm-pill{background:rgba(12,10,30,.7);border-color:rgba(255,170,90,.32);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
      '.mo-score{font-weight:900;color:#fff1de}' +
      '.mo-combo{color:#ffd166;border-color:rgba(255,209,102,.42) !important}' +
      '.mo-combo.hot{color:#8affc8;box-shadow:0 0 10px rgba(74,255,160,.45)}' +
      '.mo-time{font-weight:900;min-width:44px;text-align:center}' +
      '.mo-time.low{color:#ff8098;border-color:rgba(255,128,152,.6) !important}' +
      '.mo-fever{color:#2a1200 !important;background:linear-gradient(90deg,#ffd166,#ff7a3d) !important;border-color:#ffe14d !important;font-weight:900;letter-spacing:.02em}' +
      '.mo-fever[hidden]{display:none}' +
      '.mo-fever.on{animation:moFeverPulse .55s ease-in-out infinite alternate}' +
      '@keyframes moFeverPulse{from{box-shadow:0 0 8px rgba(255,140,60,.5)}to{box-shadow:0 0 20px rgba(255,225,77,.95)}}' +
      '.mo-pause{pointer-events:auto;cursor:pointer;color:#fff1de;font-size:12px;padding:3px 9px}' +
      '.mo-ready{position:absolute;inset:0;z-index:6;display:grid;place-items:center;padding:14px;background:radial-gradient(620px 480px at 50% 44%,rgba(12,8,34,.5),rgba(3,2,12,.9))}' +
      '.mo-ready[hidden]{display:none}' +
      '.mo-card{width:min(360px,100%);text-align:center;padding:16px 16px 14px;border-radius:20px;background:linear-gradient(180deg,rgba(40,26,64,.96),rgba(10,6,24,.98));border:1px solid rgba(255,170,90,.32);box-shadow:0 30px 70px -34px #000,inset 0 1px 0 rgba(255,255,255,.08)}' +
      '.mo-ico{display:block;font-size:32px;line-height:1;filter:drop-shadow(0 0 16px rgba(255,170,90,.9))}' +
      '.mo-card h4{margin:7px 0 8px;font-size:18px;letter-spacing:-.03em}' +
      '.mo-card h4 em{font-style:normal;font-size:8.5px;letter-spacing:.16em;color:#ffcf8a;vertical-align:2px;margin-left:5px;opacity:.85}' +
      '.mo-card p{margin:0 0 10px;font-size:11.5px;line-height:1.7;color:#c4b4d8}' +
      '.mo-card p b{color:#ffe7c2}' +
      '.mo-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:11px}' +
      '.mo-keys span{font-size:9.5px;padding:3px 7px;border-radius:7px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#e6d8ff}' +
      '.mo-start{padding:10px 24px;font-size:13px;width:100%}' +
      '.mo-tips{margin:0;font-size:10px;color:#8f84a8;text-align:center;line-height:1.4}' +
      '</style>' +
      '<div class="mo-wrap">' +
        '<div class="mo-stage" id="moStage">' +
          '<div class="mo-frame" id="moFrame">' +
            '<canvas class="mo-canvas" id="moCanvas" aria-label="네온 두더지">올라온 두더지를 탭해서 잡으세요. 폭탄은 피하세요.</canvas>' +
            '<div class="mo-hud">' +
              '<div class="mo-col">' +
                '<span class="gm-pill mo-score" id="moScore">0점</span>' +
                '<span class="gm-pill mo-combo" id="moCombo">×1.0</span>' +
                '<span class="gm-pill mo-fever" id="moFever" hidden>🔥 ×2.0</span>' +
              '</div>' +
              '<div class="mo-col r">' +
                '<span class="gm-pill" id="moBest">🏆 0</span>' +
                '<span class="gm-pill mo-time" id="moTime">45.0</span>' +
                '<button class="gm-pill mo-pause" id="moPause" type="button" aria-label="일시정지">⏸</button>' +
              '</div>' +
            '</div>' +
            '<div class="mo-ready" id="moReady">' +
              '<div class="mo-card">' +
                '<span class="mo-ico">🔨</span>' +
                '<h4>네온 두더지<em>NEON WHACK</em></h4>' +
                '<p>구멍에서 올라온 <b>두더지를 탭</b>해서 잡아요.<br>' +
                '연속으로 잡으면 <b>콤보 배수</b>(최대 ×3.0)!<br>' +
                '⭐ 황금 두더지 40점 · 🪖 헬멧은 <b>두 번</b> 쳐야 해요.<br>' +
                '💣 폭탄을 치면 <b>-4초</b>! 놓치거나 헛치면 콤보가 끊겨요.</p>' +
                '<div class="mo-keys"><span>👆 탭 = 망치질</span><span>45초</span><span>P 일시정지</span></div>' +
                '<button class="gm-btn gm-btn-primary mo-start" id="moStart" type="button">▶ 시작</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="mo-tips">두더지 10 · 헬멧 25 · 황금 40 · 시간이 갈수록 빨라져요</p>' +
      '</div>';

    var stageEl = root.querySelector('#moStage');
    var frameEl = root.querySelector('#moFrame');
    var cv = root.querySelector('#moCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#moScore');
    var elCombo = root.querySelector('#moCombo');
    var elFever = root.querySelector('#moFever');
    var elBest = root.querySelector('#moBest');
    var elTime = root.querySelector('#moTime');
    var elReady = root.querySelector('#moReady');
    var elPause = root.querySelector('#moPause');

    var particles = new GL.fx.Particles(260);
    var shaker = new GL.fx.Shaker();

    /* ---------------- 상태 ---------------- */
    var S = {
      phase: 'ready', paused: false,
      holes: [], timeLeft: ROUND_SEC, t: 0, spawnT: 0.6,
      score: 0, combo: 0, maxCombo: 0, whacked: 0, missed: 0, golds: 0, bombs: 0,
      floats: [], hammers: [], flash: 0, flashCol: '255,90,130', lastSec: -1, tickLast: -1,
      feverT: 0, feverTotal: 0, feverNext: FEVER_COMBO, feverPop: 0, punch: 0, endTimer: 0, banner: null
    };
    for (var hi = 0; hi < COLS * ROWS; hi++) S.holes.push({ st: 'idle', t: 0, dur: 0, type: 'normal', hp: 1, rise: 0, hitT: 0 });

    var bgStars = [];
    for (var i = 0; i < 50; i++) bgStars.push({ x: Math.random() * VW, y: Math.random() * 200, s: Math.random() < 0.2 ? 2 : 1, a: 0.2 + Math.random() * 0.6, tw: Math.random() * TAU, sp: 0.6 + Math.random() * 1.8 });

    /* ---------------- 레이아웃 ---------------- */
    var dpr = 1, cssW = 0, cssH = 0, scale = 1, base = 1;
    var bgGrad = null, vignette = null;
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
      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#0a0e2c');
      bgGrad.addColorStop(0.35, '#1a1040');
      bgGrad.addColorStop(1, '#0d0a26');
      vignette = ctx.createRadialGradient(VW / 2, VH * 0.45, VH * 0.25, VW / 2, VH * 0.45, VH * 0.8);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,.5)');
    }

    /* ---------------- 유틸 ---------------- */
    function mult() { return 1 + Math.min(S.combo, 10) * 0.2; }   // 최대 ×3.0
    function feverOn() { return S.feverT > 0; }
    function showBanner(text, sub, color, ttl) {
      S.banner = { text: text, sub: sub || '', color: color || '#ffe14d', t: 0, ttl: ttl || 1.5 };
    }
    function startFever() {
      S.feverT = FEVER_SEC;
      S.feverTotal++;
      S.feverPop = 1;
      S.feverNext = S.combo + FEVER_STEP;
      S.punch = 1;
      S.flash = Math.max(S.flash, 0.75); S.flashCol = '255,180,70';
      shaker.add(9, 0.32);
      showBanner('🔥 FEVER TIME', '점수 2배 · 황금 두더지 확률 UP', '#ffe14d', 1.6);
      for (var i = 0; i < S.holes.length; i++) {
        var p = holePos(i);
        particles.ring(p.x, p.y - 20, 10, 92, 'rgba(255,209,102,.8)', 0.5, 3);
      }
      api.sfx.fever();
    }
    function endFever() {
      S.feverT = 0; S.feverPop = 0;
      showBanner('FEVER END', '', '#9fe9ff', 0.9);
      api.sfx.drop();
    }
    function impactWave(x, y, gold) {
      particles.ring(x, y, 8, gold ? 112 : 82, gold ? '#ffe45e' : '#7ef9ff', 0.45, 5);
      particles.ring(x, y, 4, gold ? 156 : 118, gold ? 'rgba(255,255,210,.9)' : 'rgba(170,255,255,.75)', 0.62, 3);
      for (var i = 0; i < 7; i++) {
        var a = (i / 7) * TAU + Math.random() * 0.35;
        var sp = (gold ? 400 : 320) * (0.65 + Math.random() * 0.45);
        particles.list.push({
          x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 9, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7,
          life: 0, ttl: 0.34, size: 2.8, color: gold ? '#ffe45e' : '#bff9ff', grav: 0, drag: 0.9,
          spin: 0, rot: 0, shape: 'spark'
        });
      }
    }
    function updateHud() {
      elScore.textContent = U.num(S.score) + '점';
      elCombo.textContent = '×' + mult().toFixed(1);
      elCombo.classList.toggle('hot', S.combo >= 5);
      elBest.textContent = '🏆 ' + U.num(Math.max(api.getBest() || 0, S.score));
      var tl = Math.max(0, S.timeLeft);
      elTime.textContent = tl.toFixed(1);
      elTime.classList.toggle('low', tl <= 8);
      if (elFever) {
        if (!feverOn()) { elFever.hidden = true; elFever.classList.remove('on'); }
        else {
          elFever.hidden = false;
          elFever.classList.add('on');
          elFever.textContent = '🔥 ×' + FEVER_MUL.toFixed(1) + ' · ' + S.feverT.toFixed(1) + 's';
        }
      }
    }
    function floatText(x, y, text, color) { S.floats.push({ x: x, y: y, text: text, color: color || '#fff', t: 0, ttl: 0.8 }); }
    function breakCombo() { if (S.combo > 0) { S.combo = 0; S.feverNext = FEVER_COMBO; updateHud(); } }

    /* ---------------- 흐름 ---------------- */
    function resetGame() {
      for (var i = 0; i < S.holes.length; i++) { var h = S.holes[i]; h.st = 'idle'; h.t = 0; h.rise = 0; h.hitT = 0; }
      S.timeLeft = ROUND_SEC; S.t = 0; S.spawnT = 0.6;
      S.score = 0; S.combo = 0; S.maxCombo = 0; S.whacked = 0; S.missed = 0; S.golds = 0; S.bombs = 0;
      S.floats.length = 0; S.hammers.length = 0; S.flash = 0; S.lastSec = -1; S.tickLast = -1; S.paused = false;
      S.feverT = 0; S.feverTotal = 0; S.feverNext = FEVER_COMBO; S.feverPop = 0; S.punch = 0; S.banner = null;
      if (S.endTimer) { clearTimeout(S.endTimer); S.endTimer = 0; }
      if (elFever) { elFever.hidden = true; elFever.classList.remove('on'); }
      particles.clear(); shaker.t = 0; shaker.mag = 0;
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
    }

    function endGame() {
      if (S.phase !== 'run') return;
      S.phase = 'over';
      S.timeLeft = 0;
      for (var i = 0; i < S.holes.length; i++) if (S.holes[i].st === 'up') S.holes[i].st = 'down';
      var reward = coinReward(S.score);
      var isBest = S.score > 0 ? api.setBest(S.score) : false;
      if (reward) api.addCoins(reward, '네온 두더지 ' + U.num(S.score) + '점');
      api.sfx.finale();
      updateHud();
      if (S.endTimer) clearTimeout(S.endTimer);
      S.endTimer = setTimeout(function () { S.endTimer = 0; if (alive && S.phase === 'over') showResult(isBest, reward); }, 500);
    }

    function showResult(isBest, reward) {
      if (frameEl.querySelector('.gm-overlay')) return;
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '🔨') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '시간 종료!') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : (S.whacked ? '콤보를 이어 갈수록 점수가 크게 올라요. 폭탄만 조심!' : '올라온 두더지를 탭해서 잡아 보세요')) + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(S.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>잡은 수</small><b>' + S.whacked + '마리</b></div>' +
            '<div class="gm-result-cell"><small>최대 콤보</small><b>' + S.maxCombo + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            '최고 기록 ' + U.num(api.getBest() || 0) + '점' + (reward ? ' · 코인 +' + reward : '') +
            (S.golds ? ' · 황금 ' + S.golds : '') + (S.bombs ? ' · 폭탄 ' + S.bombs : '') +
            (S.feverTotal ? ' · 🔥 FEVER ' + S.feverTotal + '회' : '') +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="moAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="moLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#moAgain').addEventListener('click', function () { ov.remove(); startGame(); });
      ov.querySelector('#moLeave').addEventListener('click', function () { api.back(); });
    }

    /* ---------------- 스폰 ---------------- */
    function pickType() {
      var e = S.t, r = Math.random(), f = feverOn();
      if (e > 6 && r < Math.min(0.2, 0.08 + e * 0.002)) return 'bomb';
      if (e > 2.4 && r < (f ? 0.44 : 0.22)) return 'gold';          // FEVER 중 황금 확률 UP
      if (e > 14 && r < (f ? 0.62 : 0.42)) return 'helmet';
      return 'normal';
    }
    function spawn() {
      var free = [];
      for (var i = 0; i < S.holes.length; i++) if (S.holes[i].st === 'idle') free.push(i);
      if (!free.length) return;
      var idx = U.pick(free);
      var h = S.holes[idx];
      var type = pickType();
      h.type = type;
      h.hp = type === 'helmet' ? 2 : 1;
      h.st = 'up'; h.t = 0; h.rise = 0; h.hitT = 0;
      var base = Math.max(0.5, 1.15 - S.t * 0.012);
      h.dur = type === 'gold' ? base * 0.72 : (type === 'bomb' ? base * 1.05 : base);
    }

    /* ---------------- 업데이트 ---------------- */
    function update(dt) {
      S.t += dt;
      S.timeLeft -= dt;
      if (feverOn()) {
        S.feverT = Math.max(0, S.feverT - dt);
        if (S.feverT === 0) endFever();
      }
      var sec = Math.ceil(S.timeLeft);
      if (S.timeLeft <= 5 && sec !== S.tickLast && sec > 0) { S.tickLast = sec; api.sfx.tick(); }
      if (S.timeLeft <= 0) { endGame(); return; }
      S.spawnT -= dt;
      if (S.spawnT <= 0) {
        var n = (S.t > 20 && Math.random() < 0.35) ? 2 : 1;
        for (var k = 0; k < n; k++) spawn();
        S.spawnT = Math.max(0.3, 0.85 - S.t * 0.011) * U.rand(0.75, 1.15);
      }
      for (var i = 0; i < S.holes.length; i++) {
        var h = S.holes[i];
        if (h.st === 'idle') continue;
        h.t += dt;
        if (h.st === 'up') {
          if (h.t < 0.12) h.rise = h.t / 0.12;
          else if (h.t < 0.12 + h.dur) h.rise = 1;
          else if (h.t < 0.12 + h.dur + 0.14) h.rise = 1 - (h.t - 0.12 - h.dur) / 0.14;
          else {
            // 놓침
            if (h.type !== 'bomb') { S.missed++; breakCombo(); }
            h.st = 'idle'; h.rise = 0;
          }
        } else if (h.st === 'hit') {
          h.hitT += dt;
          h.rise = Math.max(0, 1 - h.hitT / 0.22);
          if (h.hitT >= 0.22) { h.st = 'idle'; h.rise = 0; }
        } else if (h.st === 'down') {
          h.rise = Math.max(0, h.rise - dt * 6);
          if (h.rise <= 0) h.st = 'idle';
        }
      }
      updateHud();
    }

    /* ---------------- 입력 ---------------- */
    function toVirtual(e) {
      var r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * VW / r.width, y: (e.clientY - r.top) * VH / r.height };
    }
    function holeAt(v) {
      var best = -1, bd = 1e9;
      for (var i = 0; i < S.holes.length; i++) {
        var p = holePos(i);
        // 두더지 몸통(구멍 위쪽)까지 포함하는 타원 판정
        var dx = (v.x - p.x) / 64, dy = (v.y - (p.y - 26)) / 70;
        var d = dx * dx + dy * dy;
        if (d < 1 && d < bd) { bd = d; best = i; }
      }
      return best;
    }

    function whack(idx, v) {
      var h = S.holes[idx], p = holePos(idx);
      S.hammers.push({ x: v.x, y: v.y, t: 0, ttl: 0.3 });
      if (h.st !== 'up' || h.rise < 0.35) { missTap(v); return; }
      if (h.type === 'bomb') {
        S.bombs++;
        S.timeLeft = Math.max(0.5, S.timeLeft - BOMB_PENALTY);
        S.combo = 0;
        h.st = 'hit'; h.hitT = 0;
        particles.burst(p.x, p.y - 20, 30, { colors: ['#ff4d4d', '#ffb000', '#fff', '#555'], speedMin: 90, speedMax: 380, ttl: 0.7, size: 4, grav: 160, shape: 'square' });
        particles.ring(p.x, p.y - 20, 8, 110, '#ff7a3d', 0.5, 5);
        shaker.add(14, 0.4);
        S.flash = 1; S.flashCol = '255,90,60';
        floatText(p.x, p.y - 70, '💣 -' + BOMB_PENALTY + '초', '#ff7a7a');
        api.sfx.boom(true);
        updateHud();
        return;
      }
      h.hp--;
      if (h.hp > 0) {   // 헬멧 금 가기
        particles.burst(p.x, p.y - 44, 10, { colors: ['#b8c4d8', '#fff'], speedMin: 60, speedMax: 220, ttl: 0.4, size: 3, shape: 'spark' });
        shaker.add(4, 0.12);
        api.sfx.hit('good');
        floatText(p.x, p.y - 80, 'CRACK!', '#cfe0ff');
        return;
      }
      // 처치
      S.combo++;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      var m = mult();
      var fever = feverOn();
      var gain = Math.round(TYPES[h.type].pts * m * (fever ? FEVER_MUL : 1));
      S.score += gain; S.whacked++;
      if (h.type === 'gold') S.golds++;
      h.st = 'hit'; h.hitT = 0;
      var gold = h.type === 'gold';
      // ── 타격 연출: 2중 충격파 링 + 관통 스파크 + 화면 펀치
      S.punch = Math.min(1.4, S.punch + 0.8);
      impactWave(p.x, p.y - 30, gold || fever);
      particles.burst(p.x, p.y - 30, gold ? 26 : 16, { colors: gold ? ['#ffe45e', '#fff7b0', '#ffb000'] : (fever ? ['#ffd166', '#fff1c2', '#ff7a3d'] : ['#ffb36b', '#ffe0b8', '#fff']), speedMin: 90, speedMax: gold ? 340 : (fever ? 300 : 250), ttl: 0.6, size: gold ? 4 : 3, shape: 'spark' });
      if (gold || fever) particles.burst(p.x, p.y - 34, 10, { colors: ['#fff7b0', '#ffd166'], speedMin: 30, speedMax: 130, ttl: 0.8, size: 6, grav: -40, shape: 'circle' });
      shaker.add(gold ? 7 : (fever ? 5 : 3.5), 0.18);
      if (gold) api.sfx.merge(6);
      else if (fever) api.sfx.combo(S.combo);
      else if (S.combo >= 3) api.sfx.combo(S.combo);
      else api.sfx.hit(S.combo >= 2 ? 'great' : 'perfect');
      floatText(p.x, p.y - 80, '+' + gain + (fever ? ' 🔥×2' : (m > 1 ? ' ×' + m.toFixed(1) : '')), gold ? '#ffe45e' : (fever ? '#ffd166' : (m > 1 ? '#8affc8' : '#fff')));
      // ── FEVER 발동
      if (S.combo >= S.feverNext && !fever) startFever();
      updateHud();
    }

    function missTap(v) {
      S.flash = Math.max(S.flash, 0.0);
      particles.ring(v.x, v.y, 4, 34, 'rgba(255,255,255,.6)', 0.25, 2);
      if (S.combo > 0) { floatText(v.x, v.y - 20, 'MISS', '#ff9bb8'); breakCombo(); }
      api.sfx.invalid();
    }

    function onPointerDown(e) {
      e.preventDefault();
      api.sfx.unlock();
      if (S.phase === 'ready') { startGame(); return; }
      if (S.phase !== 'run') return;
      if (S.paused) { S.paused = false; return; }
      var v = toVirtual(e);
      var idx = holeAt(v);
      if (idx < 0) {
        if (v.y > 120 && v.y < 800) missTap(v);
        return;
      }
      whack(idx, v);
    }
    function onKeyDown(e) {
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      var k = e.key;
      if (k === 'p' || k === 'P' || k === 'Escape') { if (S.phase === 'run') S.paused = !S.paused; }
      else if ((k === ' ' || k === 'Enter') && S.phase === 'ready') { e.preventDefault(); startGame(); }
    }
    function onVis() { if (document.hidden && S.phase === 'run') S.paused = true; }
    function onPauseBtn(e) { e.stopPropagation(); if (S.phase === 'run') S.paused = !S.paused; }
    cv.addEventListener('pointerdown', onPointerDown, { passive: false });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);
    elPause.addEventListener('click', onPauseBtn);
    root.querySelector('#moStart').addEventListener('click', function () { startGame(); });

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
      ctx.fillStyle = bgGrad || '#1a1040';
      ctx.fillRect(0, 0, VW, VH);
      for (var i = 0; i < bgStars.length; i++) {
        var s = bgStars[i];
        ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(S.t * s.sp + s.tw));
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }
      ctx.globalAlpha = 1;
      // 잔디 판
      var g = ctx.createLinearGradient(0, 150, 0, VH);
      g.addColorStop(0, 'rgba(40,110,90,.0)');
      g.addColorStop(0.2, 'rgba(30,90,80,.55)');
      g.addColorStop(1, 'rgba(14,50,50,.9)');
      ctx.fillStyle = g;
      rr(ctx, 14, 150, VW - 28, 660, 26); ctx.fill();
      ctx.strokeStyle = 'rgba(120,255,220,.25)'; ctx.lineWidth = 2;
      rr(ctx, 14, 150, VW - 28, 660, 26); ctx.stroke();
    }

    function drawMole(h, p) {
      var rise = h.rise;
      var y0 = p.y + 6;
      var lift = rise * 66;
      ctx.save();
      // 구멍 위쪽만 보이도록 클립(구멍 앞 테두리 아래로는 숨김)
      ctx.beginPath();
      ctx.rect(p.x - 80, p.y - 150, 160, 150 + HOLE_RY * 0.5);
      ctx.clip();
      var type = h.type;
      var cx = p.x, cy = y0 - lift + 40;
      if (type === 'bomb') {
        ctx.shadowColor = '#ff4d4d'; ctx.shadowBlur = 16;
        var bg = ctx.createRadialGradient(cx - 10, cy - 14, 3, cx, cy, 40);
        bg.addColorStop(0, '#555a70'); bg.addColorStop(1, '#14141f');
        ctx.fillStyle = bg;
        ctx.beginPath(); ctx.arc(cx, cy, 36, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#c9a36b'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(cx + 12, cy - 34); ctx.quadraticCurveTo(cx + 24, cy - 52, cx + 34, cy - 46); ctx.stroke();
        var fl = (Math.floor(S.t * 20) % 2) ? '#ffb000' : '#ff4d4d';
        ctx.fillStyle = fl; ctx.shadowColor = fl; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(cx + 35, cy - 47, 6, 0, TAU); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ff6a6a';
        ctx.font = '900 22px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('☠', cx, cy + 8);
      } else {
        var gold = type === 'gold';
        var hit = h.st === 'hit';
        ctx.shadowColor = gold ? '#ffe45e' : 'rgba(0,0,0,0)'; ctx.shadowBlur = gold ? 22 : 0;
        var body = ctx.createRadialGradient(cx - 12, cy - 18, 4, cx, cy, 52);
        body.addColorStop(0, gold ? '#fff7b0' : '#e6a877');
        body.addColorStop(1, gold ? '#d49a00' : '#7a4a2a');
        ctx.fillStyle = body;
        // 몸통(아래로 길게)
        ctx.beginPath(); ctx.ellipse(cx, cy, 40, 46, 0, 0, TAU); ctx.fill();
        ctx.fillRect(cx - 40, cy, 80, 70);
        ctx.shadowBlur = 0;
        // 귀
        ctx.fillStyle = gold ? '#d49a00' : '#8a5430';
        ctx.beginPath(); ctx.arc(cx - 30, cy - 36, 9, 0, TAU); ctx.arc(cx + 30, cy - 36, 9, 0, TAU); ctx.fill();
        // 얼굴
        ctx.fillStyle = gold ? '#fff1a8' : '#f2c9a0';
        ctx.beginPath(); ctx.ellipse(cx, cy + 8, 26, 21, 0, 0, TAU); ctx.fill();
        // 눈
        if (hit) {
          ctx.strokeStyle = '#2a1408'; ctx.lineWidth = 3; ctx.lineCap = 'round';
          [-1, 1].forEach(function (sg) {
            ctx.beginPath(); ctx.moveTo(cx + sg * 15 - 5, cy - 8); ctx.lineTo(cx + sg * 15 + 5, cy + 2);
            ctx.moveTo(cx + sg * 15 + 5, cy - 8); ctx.lineTo(cx + sg * 15 - 5, cy + 2); ctx.stroke();
          });
        } else {
          ctx.fillStyle = '#2a1408';
          ctx.beginPath(); ctx.arc(cx - 15, cy - 4, 5.5, 0, TAU); ctx.arc(cx + 15, cy - 4, 5.5, 0, TAU); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(cx - 13, cy - 6, 1.8, 0, TAU); ctx.arc(cx + 17, cy - 6, 1.8, 0, TAU); ctx.fill();
        }
        // 코/이빨
        ctx.fillStyle = '#ff7a93';
        ctx.beginPath(); ctx.ellipse(cx, cy + 6, 8, 6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(cx - 5, cy + 14, 4.5, 8); ctx.fillRect(cx + 0.5, cy + 14, 4.5, 8);
        // 헬멧
        if (type === 'helmet' && h.hp > 0) {
          ctx.fillStyle = h.hp === 2 ? '#aab6cc' : '#8795ad';
          ctx.strokeStyle = '#e6eeff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy - 20, 38, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.stroke();
          if (h.hp === 1) {
            ctx.strokeStyle = '#2a3348'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(cx - 6, cy - 58); ctx.lineTo(cx + 2, cy - 44); ctx.lineTo(cx - 4, cy - 34); ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    function drawHoles() {
      for (var i = 0; i < S.holes.length; i++) {
        var p = holePos(i), h = S.holes[i];
        // 구멍 뒤(안쪽)
        ctx.save();
        ctx.shadowColor = 'rgba(120,255,220,.6)'; ctx.shadowBlur = 12;
        ctx.fillStyle = '#05040f';
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 6, HOLE_RX, HOLE_RY, 0, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(120,255,220,.55)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 6, HOLE_RX, HOLE_RY, 0, 0, TAU); ctx.stroke();
        if (h.rise > 0) drawMole(h, p);
        // 앞 테두리
        ctx.strokeStyle = 'rgba(120,255,220,.7)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 6, HOLE_RX, HOLE_RY, 0, 0.05, Math.PI - 0.05); ctx.stroke();
      }
    }

    function drawHammers() {
      for (var i = 0; i < S.hammers.length; i++) {
        var h = S.hammers[i];
        var k = Math.min(1, h.t / h.ttl);
        var swing = Math.min(1, k / 0.45);
        var a = 1 - Math.max(0, (k - 0.55) / 0.45);
        ctx.save();
        ctx.globalAlpha = Math.max(0, a) * 0.95;
        ctx.translate(h.x, h.y);
        ctx.rotate(-1.35 + swing * 2.15);
        // 잔상 궤적
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(255,220,150,.32)';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, -34, 80, -0.9, -1.35 + swing * 2.15); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        // 손잡이
        var wood = ctx.createLinearGradient(-5, 0, 6, 0);
        wood.addColorStop(0, '#8a6234'); wood.addColorStop(0.5, '#dcb57a'); wood.addColorStop(1, '#7a5228');
        ctx.fillStyle = wood;
        rr(ctx, -4.5, -74, 9, 74, 4); ctx.fill();
        // 머리
        ctx.shadowColor = 'rgba(183,166,255,.9)'; ctx.shadowBlur = 18;
        var hg = ctx.createLinearGradient(-30, -102, 30, -62);
        hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.45, '#d9dcff'); hg.addColorStop(1, '#8f86d8');
        ctx.fillStyle = hg;
        rr(ctx, -30, -102, 60, 38, 9); ctx.fill();
        ctx.shadowBlur = 0;
        // 타격 별
        if (k < 0.4) {
          var st = 1 - k / 0.4;
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(255,245,200,' + (st * 0.9).toFixed(3) + ')';
          ctx.lineWidth = 3;
          for (var s = 0; s < 6; s++) {
            var ang = s * Math.PI / 3 + k * 2;
            var r0 = 26 + (1 - st) * 20, r1 = r0 + 28 * st;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ang) * r0, -84 + Math.sin(ang) * r0 * 0.7);
            ctx.lineTo(Math.cos(ang) * r1, -84 + Math.sin(ang) * r1 * 0.7);
            ctx.stroke();
          }
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawFever() {
      if (!feverOn() && S.feverPop <= 0) return;
      var pulse = 0.55 + 0.45 * Math.sin(S.t * 12);
      var a = feverOn() ? (0.32 + 0.34 * pulse) * Math.min(1, S.feverT / 0.7 + 0.25) : S.feverPop;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var cols = ['rgba(255,209,102,', 'rgba(255,122,61,', 'rgba(255,60,150,'];
      for (var i = 0; i < 3; i++) {
        var inset = 5 + i * 7;
        ctx.strokeStyle = cols[i] + (a * (0.85 - i * 0.22)).toFixed(3) + ')';
        ctx.lineWidth = 5 - i;
        rr(ctx, inset, inset, VW - inset * 2, VH - inset * 2, 24);
        ctx.stroke();
      }
      ctx.globalAlpha = a * 0.16;
      ctx.fillStyle = '#ffd166';
      var sy = (S.t * 240) % (VH + 220) - 110;
      ctx.fillRect(0, sy, VW, 60);
      ctx.globalAlpha = a * 0.11;
      ctx.font = '900 92px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FEVER', VW / 2, VH * 0.52);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawBanner() {
      var b = S.banner;
      if (!b) return;
      var k = b.t / b.ttl;
      var pop = k < 0.18 ? (k / 0.18) : 1;
      var scale = 1 + (1 - pop) * 0.75 + Math.sin(Math.min(1, k * 3) * Math.PI) * 0.05;
      var alpha = k < 0.75 ? 1 : Math.max(0, 1 - (k - 0.75) / 0.25);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(VW / 2, VH * 0.42);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.shadowColor = b.color; ctx.shadowBlur = 26;
      ctx.fillStyle = b.color;
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.fillText(b.text, 0, 0);
      if (b.sub) {
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#fff1de';
        ctx.font = '700 16px system-ui, sans-serif';
        ctx.fillText(b.sub, 0, 30);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawFloats() {
      ctx.textAlign = 'center';
      ctx.font = '900 20px system-ui, sans-serif';
      for (var i = 0; i < S.floats.length; i++) {
        var f = S.floats[i];
        var k = f.t / f.ttl;
        ctx.globalAlpha = 1 - k * k;
        ctx.fillStyle = f.color; ctx.shadowColor = f.color; ctx.shadowBlur = 8;
        ctx.fillText(f.text, f.x, f.y - k * 36);
      }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }

    function drawScene() {
      ctx.setTransform(base, 0, 0, base, 0, 0);
      var off = shaker.offset();
      ctx.save();
      ctx.translate(off.x, off.y);
      if (S.punch > 0.01) {
        var z = 1 + S.punch * 0.018;
        ctx.translate(VW / 2, VH / 2); ctx.scale(z, z); ctx.translate(-VW / 2, -VH / 2);
      }
      drawBackground();
      drawHoles();
      drawFever();
      particles.draw(ctx);
      drawHammers();
      drawFloats();
      drawBanner();
      ctx.restore();
      // 시간 바
      if (S.phase !== 'ready') {
        var f = Math.max(0, S.timeLeft) / ROUND_SEC;
        ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(24, 124, VW - 48, 6);
        ctx.fillStyle = S.timeLeft <= 8 ? '#ff6f8f' : '#ffb36b';
        ctx.fillRect(24, 124, (VW - 48) * f, 6);
      }
      if (S.paused && S.phase === 'run') {
        ctx.fillStyle = 'rgba(3,2,14,.7)'; ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = '#fff1de'; ctx.textAlign = 'center';
        ctx.font = '900 34px system-ui, sans-serif';
        ctx.fillText('일시정지', VW / 2, VH / 2 - 8);
        ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = '#c4b4d8';
        ctx.fillText('화면을 탭하거나 P', VW / 2, VH / 2 + 22);
      }
      if (S.flash > 0) {
        ctx.fillStyle = 'rgba(' + S.flashCol + ',' + (S.flash * 0.35).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
      }
      if (vignette) { ctx.fillStyle = vignette; ctx.fillRect(0, 0, VW, VH); }
    }

    /* ---------------- 루프 ---------------- */
    var raf = 0, alive = true, lastTs = 0;
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.05) dt = 0.05;
      if (dt < 0) dt = 0;
      if (S.phase === 'run' && !S.paused) update(dt);
      else if (S.phase === 'over') {
        for (var q = 0; q < S.holes.length; q++) {
          var hh = S.holes[q];
          if (hh.st === 'hit') { hh.hitT += dt; hh.rise = Math.max(0, 1 - hh.hitT / 0.22); if (hh.hitT >= 0.22) hh.st = 'idle'; }
          else if (hh.st === 'down') { hh.rise = Math.max(0, hh.rise - dt * 6); if (hh.rise <= 0) hh.st = 'idle'; }
        }
      }
      if (S.phase !== 'run' || !S.paused) S.t += (S.phase === 'run' ? 0 : dt);
      for (var i = S.floats.length - 1; i >= 0; i--) {
        S.floats[i].t += dt;
        if (S.floats[i].t >= S.floats[i].ttl) S.floats.splice(i, 1);
      }
      for (var j = S.hammers.length - 1; j >= 0; j--) {
        S.hammers[j].t += dt;
        if (S.hammers[j].t >= S.hammers[j].ttl) S.hammers.splice(j, 1);
      }
      if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 3);
      if (S.punch > 0) S.punch = Math.max(0, S.punch - dt * 5.5);
      if (S.feverPop > 0) S.feverPop = Math.max(0, S.feverPop - dt * 1.6);
      if (S.banner) { S.banner.t += dt; if (S.banner.t >= S.banner.ttl) S.banner = null; }
      if (feverOn()) updateHud();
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
      },
      pause: function () { if (S.phase === 'run') S.paused = true; },
      resume: function () { S.paused = false; },
      resize: function () { layout(); },
      __qa: !window.__GL_QA ? undefined : {
        state: function () {
          var up = 0; for (var i = 0; i < S.holes.length; i++) if (S.holes[i].st === 'up') up++;
          return { phase: S.phase, paused: S.paused, score: S.score, combo: S.combo, timeLeft: S.timeLeft, whacked: S.whacked, bombs: S.bombs, up: up, overlay: !!frameEl.querySelector('.gm-overlay') };
        },
        start: function () { startGame(); },
        tick: function (dt) { update(dt || 0.016); },
        place: function (i, type) { var h = S.holes[i]; h.type = type; h.hp = type === 'helmet' ? 2 : 1; h.st = 'up'; h.t = 0.2; h.rise = 1; h.dur = 5; h.hitT = 0; },
        tapHole: function (i) { var p = holePos(i); whack(i, { x: p.x, y: p.y - 30 }); },
        forceEnd: function () { S.timeLeft = 0.01; update(0.02); }
      }
    };
  }

  GL.register({
    id: 'mole',
    title: '네온 두더지',
    icon: '🔨',
    genre: 'speed',
    badge: '두더지 잡기',
    accent: '#ffb36b',
    isNew: false,
    desc: '구멍에서 올라온 두더지를 탭해서 잡아요. 콤보 배수 ×3.0, 황금 두더지 40점, 헬멧은 두 번! 폭탄을 치면 -4초. 45초 스피드 아케이드.',
    keywords: '두더지 whack a mole 망치 탭 반응속도 콤보 황금 폭탄 아케이드 네온',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
