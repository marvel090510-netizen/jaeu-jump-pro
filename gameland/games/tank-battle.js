/* ============================================================
   🛡️ 네온 탱크 대전 — 2인 같은 화면 탱크 배틀 (GameLand 모듈 v1.0)
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 매 프레임 ctx.setTransform으로
     가상→비트맵 스케일 적용 (v3.9 검수 교훈 1)
   • 2인 로컬 대전: P1(WASD + Space) ↔ P2(방향키 + Enter),
     터치는 양쪽 가상 조이스틱 + 발사 버튼
   • 먼저 5라운드 승리 = 매치 승리. 라운드당 HP 3, 벽돌 파괴,
     철벽·테두리에서 포탄 1회 튕김(리코셰)
   • 파워업 4종: 🛡 실드 · ⚡ 속사 · 💨 스피드 · 💥 대구경탄
   • FEVER TIME: 매치 포인트(4라운드) 또는 3연속 명중 시 10초간
     데미지 2배 + 포탄 속도↑ + 발사 쿨다운↓
   • 코인 상한: 매치당 최대 40 (v3.9 검수 교훈 4)
   • 시작 카드는 hidden 속성 + [hidden]{display:none!important}
     (v3.9 검수 교훈 2), pause()/resume() 둘 다 구현 (교훈 3)
   • CSS는 파일 안에서 <style>로 직접 주입 → 포털 style.css 수정 불필요
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var TAU = Math.PI * 2;
  var ARENA = { l: 20, r: 460, top: 76, bot: 700 };
  var CTRL_TOP = 712;                // 컨트롤 존 시작 y
  var STICK1 = { x: 66, y: 792, r: 46 };
  var FIRE1 = { x: 152, y: 792, r: 30 };
  var STICK2 = { x: 414, y: 792, r: 46 };
  var FIRE2 = { x: 328, y: 792, r: 30 };
  var CX = 240, CY = 388;            // 아레나 중심 (대칭 기준)
  var TANK_R = 17;
  var TANK_SPEED = 150;
  var BULLET_SPEED = 380;
  var BULLET_R = 5;
  var FIRE_CD = 0.45;
  var HP_MAX = 3;
  var ROUNDS_TO_WIN = 5;
  var ROUND_TIME = 60;
  var FEVER_DUR = 10;
  var FEVER_STREAK = 3;
  var POWERUP_EVERY = 9;             // 파워업 생성 간격(초)
  var POWERUP_DUR = 8;               // 파워업 지속 시간(초)
  var POWERUP_MAX = 2;               // 필드 최대 파워업 수
  var INVULN_T = 1.2;                // 피격 후 무적 시간(초)
  var COIN_CAP = 40;                 // 매치 코인 상한

  var CSS =
    '[hidden]{display:none!important}' +
    '.tb-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px) 8px}' +
    '.tb-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}' +
    '.tb-frame{position:relative;display:block;margin:0 auto;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px rgba(34,230,255,.18),0 26px 64px -34px #000}' +
    '.tb-canvas{display:block;border-radius:18px;touch-action:none;background:#05070f}' +
    '.tb-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;pointer-events:none;z-index:3}' +
    '.tb-hud-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
    '.tb-hud .gm-pill{background:rgba(6,10,20,.88);border-color:rgba(34,230,255,.25);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
    '.tb-p1{color:#7df3ff;border-color:rgba(34,230,255,.5)}' +
    '.tb-p2{color:#ffb3ec;border-color:rgba(255,79,216,.5)}' +
    '.tb-hp{color:#ff8f8f}' +
    '.tb-score{font-weight:900;color:#dffaff}' +
    '.tb-timer{color:#ffd166;border-color:rgba(255,209,102,.42)}' +
    '.tb-timer.is-low{color:#ff6b6b;border-color:rgba(255,107,107,.6);animation:tbBlink .5s steps(2) infinite}' +
    '@keyframes tbBlink{50%{opacity:.45}}' +
    '.tb-fever{color:#fff;background:linear-gradient(90deg,#ff4fd8,#ff9d00);border-color:rgba(255,255,255,.5)}' +
    '.tb-best{color:#9df3ff}' +
    '.tb-pause{pointer-events:auto;cursor:pointer;min-width:30px;text-align:center}' +
    '.tb-banner{position:absolute;top:20%;left:0;right:0;text-align:center;font-size:26px;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(34,230,255,.9),0 2px 0 rgba(0,0,0,.4);opacity:0;pointer-events:none;z-index:4;letter-spacing:.5px}' +
    '.tb-banner.show{animation:tbBanner 1s ease-out}' +
    '@keyframes tbBanner{0%{opacity:0;transform:scale(.7)}18%{opacity:1;transform:scale(1.06)}32%{transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:scale(1)}}' +
    '.tb-banner-sub{position:absolute;top:calc(20% + 36px);left:0;right:0;text-align:center;font-size:13px;font-weight:700;color:#ffd166;text-shadow:0 0 10px rgba(255,209,102,.8);opacity:0;pointer-events:none;z-index:4}' +
    '.tb-banner-sub.show{animation:tbBanner 1s ease-out}' +
    '.tb-feverbar{position:absolute;left:10px;right:10px;bottom:10px;height:8px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;z-index:3;pointer-events:none}' +
    '.tb-feverbar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,#ff4fd8,#ffd23f,#22e6ff);border-radius:999px}' +
    '.tb-hint{position:absolute;left:0;right:0;bottom:26px;text-align:center;font-size:11px;color:rgba(223,234,255,.78);pointer-events:none;z-index:3;transition:opacity .6s;text-shadow:0 1px 2px rgba(0,0,0,.6)}' +
    '.tb-hint.is-fade{opacity:0}' +
    '.tb-ready{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.78);z-index:5;padding:14px}' +
    '.tb-ready-card{width:min(92%,340px);text-align:center;background:linear-gradient(180deg,rgba(10,16,34,.96),rgba(6,8,20,.96));border:1px solid rgba(34,230,255,.35);border-radius:18px;padding:18px 16px 16px;box-shadow:0 18px 44px -18px #000}' +
    '.tb-ready-ico{font-size:34px;display:block;margin-bottom:6px}' +
    '.tb-ready-card h4{margin:0 0 8px;font-size:19px;color:#fff}' +
    '.tb-ready-card h4 em{display:block;font-size:10px;font-style:normal;letter-spacing:3px;color:#22e6ff;margin-top:3px}' +
    '.tb-ready-card p{margin:0 0 10px;font-size:12px;line-height:1.65;color:#c6d4ee}' +
    '.tb-ready-card p b{color:#fff}' +
    '.tb-ready-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}' +
    '.tb-ready-keys span{font-size:10.5px;color:#9df3ff;background:rgba(34,230,255,.1);border:1px solid rgba(34,230,255,.25);border-radius:999px;padding:3px 8px}' +
    '.tb-start{width:100%}' +
    '.tb-flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.5),rgba(255,255,255,0) 65%);opacity:0;pointer-events:none;z-index:4}' +
    '.tb-flash.is-on{animation:tbFlash .28s ease-out}' +
    '@keyframes tbFlash{0%{opacity:1}100%{opacity:0}}' +
    '.tb-tips{margin:0;font-size:10.5px;color:#8fa1c2;text-align:center}';

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    root.innerHTML =
      '<div class="tb-wrap">' +
        '<div class="tb-stage" id="tbStage">' +
          '<div class="tb-frame" id="tbFrame">' +
            '<canvas class="tb-canvas" id="tbCanvas" aria-label="네온 탱크 대전"></canvas>' +
            '<div class="tb-hud">' +
              '<div class="tb-hud-col">' +
                '<span class="gm-pill tb-p1" id="tbRoundsP">🔵 0승</span>' +
                '<span class="gm-pill tb-hp" id="tbHpP">❤❤❤</span>' +
                '<span class="gm-pill tb-score" id="tbScore">0점</span>' +
              '</div>' +
              '<div class="tb-hud-col">' +
                '<span class="gm-pill tb-timer" id="tbTimer">60</span>' +
                '<span class="gm-pill tb-fever" id="tbFever" hidden>🔥 FEVER</span>' +
              '</div>' +
              '<div class="tb-hud-col">' +
                '<span class="gm-pill tb-p2" id="tbRoundsA">🔴 0승</span>' +
                '<span class="gm-pill tb-hp" id="tbHpA">❤❤❤</span>' +
                '<span class="gm-pill tb-best" id="tbBest">BEST 0</span>' +
                '<button class="gm-pill tb-pause" id="tbPause" type="button" aria-label="일시정지">⏸</button>' +
              '</div>' +
            '</div>' +
            '<div class="tb-banner" id="tbBanner"></div>' +
            '<div class="tb-banner-sub" id="tbBannerSub"></div>' +
            '<div class="tb-feverbar" id="tbFeverBar" hidden><i id="tbFeverFill"></i></div>' +
            '<div class="tb-hint" id="tbHint">P1: WASD 이동 · Space 발사 · P2: 방향키 이동 · Enter 발사</div>' +
            '<div class="tb-ready" id="tbReady">' +
              '<div class="tb-ready-card">' +
                '<span class="tb-ready-ico">🛡️</span>' +
                '<h4>네온 탱크 대전<em>TANK BATTLE · 2P PARTY</em></h4>' +
                '<p>같은 화면에서 <b>2인 대전!</b> 벽돌을 부수고 철벽에 포탄을 튕겨<br>' +
                '상대 탱크를 맞혀라. 라운드당 <b>HP 3</b>, 먼저 <b>5라운드</b> 따면 승리!<br>' +
                '🛡 실드 · ⚡ 속사 · 💨 스피드 · 💥 대구경탄 파워업 등장<br>' +
                '매치 포인트나 3연속 명중이면 <b>FEVER TIME</b> — 데미지 2배!</p>' +
                '<div class="tb-ready-keys"><span>P1 · WASD + Space</span><span>P2 · 방향키 + Enter</span><span>터치 · 조이스틱 + 발사</span></div>' +
                '<button class="gm-btn gm-btn-primary tb-start" id="tbStart" type="button">▶ 대전 시작하기</button>' +
              '</div>' +
            '</div>' +
            '<div class="tb-flash" id="tbFlash"></div>' +
          '</div>' +
        '</div>' +
        '<p class="tb-tips">명중 +50 · 라운드 승리 +500 · 매치 승리 +1000 · 코인은 매치당 최대 40</p>' +
      '</div>';

    var stageEl = root.querySelector('#tbStage');
    var frameEl = root.querySelector('#tbFrame');
    var cv = root.querySelector('#tbCanvas');
    var ctx = cv.getContext('2d');
    var elRoundsP = root.querySelector('#tbRoundsP');
    var elHpP = root.querySelector('#tbHpP');
    var elScore = root.querySelector('#tbScore');
    var elTimer = root.querySelector('#tbTimer');
    var elFever = root.querySelector('#tbFever');
    var elRoundsA = root.querySelector('#tbRoundsA');
    var elHpA = root.querySelector('#tbHpA');
    var elBest = root.querySelector('#tbBest');
    var elPause = root.querySelector('#tbPause');
    var elBanner = root.querySelector('#tbBanner');
    var elBannerSub = root.querySelector('#tbBannerSub');
    var elFeverBar = root.querySelector('#tbFeverBar');
    var elFeverFill = root.querySelector('#tbFeverFill');
    var elHint = root.querySelector('#tbHint');
    var elReady = root.querySelector('#tbReady');
    var elFlash = root.querySelector('#tbFlash');

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'ready',        // ready | intro | play | roundEnd | over
      paused: false,
      t: 0,
      round: 1,
      roundsP: 0, roundsA: 0,
      score: 0,              // P1 기준 매치 점수 (best용)
      hitsP: 0, hitsA: 0,
      streakP: 0, streakA: 0,
      feverP: false, feverPt: 0,
      feverA: false, feverAt: 0,
      roundT: ROUND_TIME,
      introT: 0,
      roundEndT: 0,
      pendingMatchEnd: false,
      nextRound: 1,
      powerT: POWERUP_EVERY,
      coinsGiven: 0,
      hintT: 0
    };
    function newTank(x, y, ang, col, dark, name) {
      return {
        x: x, y: y, tx: null, ty: null, ang: ang, speed: TANK_SPEED,
        hp: HP_MAX, cd: 0, fireHeld: false,
        shield: false, rapidT: 0, speedT: 0, bigT: 0,
        invulnT: 0, dead: false,
        col: col, dark: dark, name: name,
        flashT: 0
      };
    }
    var tankP = newTank(70, 640, -Math.PI / 2, '#22e6ff', '#0a6d8f', '🔵 P1');
    var tankA = newTank(410, 136, Math.PI / 2, '#ff4fd8', '#8a2a72', '🔴 P2');
    var bullets = [];        // {x,y,vx,vy,owner,bounces,big,trail[]}
    var walls = [];          // {x,y,w,h,type:'steel'|'brick'}
    var powerups = [];       // {x,y,type,t}
    var floats = [];         // 떠오르는 점수 텍스트
    var particles = null;
    var shaker = null;
    try { particles = new GL.fx.Particles(240); } catch (e) { particles = null; }
    try { shaker = new GL.fx.Shaker(); } catch (e) { shaker = null; }

    var dpr = 1, cssW = 0, cssH = 0, scale = 1;
    var alive = true, raf = 0, lastT = 0;
    var timers = [];         // later()로 건 모든 타이머 id (destroy에서 전부 정리)
    var keys = {};           // 눌린 키 집합
    var sticks = {           // 가상 조이스틱 상태 (터치)
      p1: { id: null, dx: 0, dy: 0, active: false },
      p2: { id: null, dx: 0, dy: 0, active: false }
    };
    var fireBtns = { p1: { id: null }, p2: { id: null } };
    var bgStars = [];
    var i;
    for (i = 0; i < 48; i++) {
      bgStars.push({
        x: Math.random() * VW, y: Math.random() * VH,
        sz: 0.7 + Math.random() * 1.5, a: 0.10 + Math.random() * 0.4,
        tw: Math.random() * TAU, sp: 0.5 + Math.random() * 1.4
      });
    }

    /* ---------------- 타이머 (일시정지 안전) ---------------- */
    function later(fn, ms) {
      var id = window.setTimeout(function () {
        timers = timers.filter(function (t) { return t !== id; });
        if (!alive) return;
        if (G.paused || (api && api.paused)) { later(fn, 200); return; }
        fn();
      }, ms);
      timers.push(id);
      return id;
    }
    function clearAllTimers() {
      var t;
      for (t = 0; t < timers.length; t++) { try { window.clearTimeout(timers[t]); } catch (e) {} }
      timers = [];
    }
    function isPaused() {
      return G.paused || (api && api.paused);
    }

    /* ---------------- 레이아웃 ---------------- */
    function layout() {
      if (!alive) return;
      var w = stageEl.clientWidth, h = stageEl.clientHeight;
      if (!w || !h) return;
      scale = Math.min(w / VW, h / VH);
      cssW = Math.floor(VW * scale);
      cssH = Math.floor(VH * scale);
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      cv.style.width = cssW + 'px';
      cv.style.height = cssH + 'px';
      cv.width = Math.round(cssW * dpr);
      cv.height = Math.round(cssH * dpr);
      frameEl.style.width = cssW + 'px';
      frameEl.style.height = cssH + 'px';
    }

    /* ---------------- 효과음 ---------------- */
    function sfx(name) {
      try { if (api.sfx && api.sfx[name]) api.sfx[name](); } catch (e) {}
    }

    /* ---------------- 벽 배치 (180° 회전 대칭) ---------------- */
    function addSym(x, y, w, h, type) {
      walls.push({ x: x, y: y, w: w, h: h, type: type });
      walls.push({ x: VW - x - w, y: (CY * 2) - y - h, w: w, h: h, type: type });
    }
    function buildWalls() {
      walls = [];
      // 테두리 철벽
      walls.push({ x: ARENA.l - 12, y: ARENA.top - 12, w: ARENA.r - ARENA.l + 24, h: 12, type: 'steel' });
      walls.push({ x: ARENA.l - 12, y: ARENA.bot, w: ARENA.r - ARENA.l + 24, h: 12, type: 'steel' });
      walls.push({ x: ARENA.l - 12, y: ARENA.top - 12, w: 12, h: ARENA.bot - ARENA.top + 24, type: 'steel' });
      walls.push({ x: ARENA.r, y: ARENA.top - 12, w: 12, h: ARENA.bot - ARENA.top + 24, type: 'steel' });
      // 내부 구조물 (8개 기본 → 180° 대칭으로 16개)
      addSym(150, 140, 80, 20, 'steel');
      addSym(60, 240, 40, 100, 'brick');
      addSym(120, 300, 80, 20, 'brick');
      addSym(220, 180, 40, 40, 'steel');
      addSym(330, 280, 60, 20, 'brick');
      addSym(60, 480, 100, 20, 'brick');
      addSym(390, 180, 40, 60, 'steel');
      addSym(180, 420, 40, 60, 'brick');
    }

    /* ---------------- 점수 / HUD ---------------- */
    function hearts(hp) {
      var s = '';
      var k;
      for (k = 0; k < HP_MAX; k++) s += (k < hp) ? '❤' : '🤍';
      return s;
    }
    function updateHud() {
      elRoundsP.textContent = '🔵 ' + G.roundsP + '승';
      elRoundsA.textContent = '🔴 ' + G.roundsA + '승';
      elHpP.textContent = hearts(tankP.hp);
      elHpA.textContent = hearts(tankA.hp);
      elScore.textContent = U.num(G.score) + '점';
      elBest.textContent = 'BEST ' + U.num(Math.max(api.getBest() || 0, G.score));
      var rt = Math.max(0, Math.ceil(G.roundT));
      elTimer.textContent = (G.phase === 'play' || G.phase === 'intro') ? String(rt) : '–';
      elTimer.classList.toggle('is-low', G.phase === 'play' && G.roundT <= 10);
      var fP = G.feverP, fA = G.feverA;
      if (fP || fA) {
        elFever.hidden = false;
        elFever.textContent = fP && fA ? '🔥 FEVER 양쪽!' : (fP ? '🔥 FEVER P1!' : '🔥 FEVER P2!');
        elFeverBar.hidden = false;
        var ft = fP ? G.feverPt : G.feverAt;
        elFeverFill.style.width = Math.max(0, (ft / FEVER_DUR) * 100) + '%';
      } else {
        elFever.hidden = true;
        elFeverBar.hidden = true;
      }
    }
    function banner(txt, sub) {
      elBanner.textContent = txt;
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
      if (sub) {
        elBannerSub.textContent = sub;
        elBannerSub.classList.remove('show');
        void elBannerSub.offsetWidth;
        elBannerSub.classList.add('show');
      } else {
        elBannerSub.textContent = '';
      }
    }
    function flash() {
      elFlash.classList.remove('is-on');
      void elFlash.offsetWidth;
      elFlash.classList.add('is-on');
    }
    function burst(x, y, n, col) {
      if (!particles) return;
      try { particles.burst(x, y, n, { color: col, speed: 260, ttl: 0.7 }); } catch (e) {}
    }
    function ring(x, y, col) {
      if (!particles) return;
      try { particles.ring(x, y, 6, 46, col, 0.5, 3); } catch (e) {}
    }
    function shake(amt) {
      if (!shaker) return;
      try { shaker.add(amt); } catch (e) {}
    }
    function addScore(base, x, y, label) {
      var pts = Math.round(base);
      G.score += pts;
      floats.push({ x: x, y: y, txt: '+' + U.num(pts) + (label ? ' ' + label : ''), col: '#9df3ff', t: 0, ttl: 1.1 });
      updateHud();
      return pts;
    }

    /* ---------------- FEVER TIME ---------------- */
    function startFever(who) {
      if (who === 'p1') {
        if (G.feverP) { G.feverPt = FEVER_DUR; return; }
        G.feverP = true; G.feverPt = FEVER_DUR;
        banner('🔥 FEVER TIME!', '🔵 P1 — 10초간 데미지 2배 · 포탄 가속!');
      } else {
        if (G.feverA) { G.feverAt = FEVER_DUR; return; }
        G.feverA = true; G.feverAt = FEVER_DUR;
        banner('🔥 FEVER TIME!', '🔴 P2 — 10초간 데미지 2배 · 포탄 가속!');
      }
      sfx('fever');
      burst(who === 'p1' ? tankP.x : tankA.x, who === 'p1' ? tankP.y : tankA.y, 26, '#ff4fd8');
      updateHud();
    }
    function endFever(who) {
      if (who === 'p1') { G.feverP = false; G.feverPt = 0; }
      else { G.feverA = false; G.feverAt = 0; }
      updateHud();
    }

    /* ---------------- 라운드 / 매치 흐름 ---------------- */
    function resetTanks() {
      tankP.x = 70; tankP.y = 640; tankP.tx = null; tankP.ty = null;
      tankP.ang = -Math.PI / 2; tankP.hp = HP_MAX; tankP.cd = 0;
      tankP.shield = false; tankP.rapidT = 0; tankP.speedT = 0; tankP.bigT = 0;
      tankP.invulnT = 0; tankP.dead = false; tankP.flashT = 0;
      tankA.x = 410; tankA.y = 136; tankA.tx = null; tankA.ty = null;
      tankA.ang = Math.PI / 2; tankA.hp = HP_MAX; tankA.cd = 0;
      tankA.shield = false; tankA.rapidT = 0; tankA.speedT = 0; tankA.bigT = 0;
      tankA.invulnT = 0; tankA.dead = false; tankA.flashT = 0;
      sticks.p1.active = false; sticks.p1.dx = 0; sticks.p1.dy = 0; sticks.p1.id = null;
      sticks.p2.active = false; sticks.p2.dx = 0; sticks.p2.dy = 0; sticks.p2.id = null;
      tankP.fireHeld = false; tankA.fireHeld = false;
    }
    function startMatch() {
      G.round = 1;
      G.roundsP = 0; G.roundsA = 0;
      G.score = 0; G.hitsP = 0; G.hitsA = 0;
      G.streakP = 0; G.streakA = 0;
      G.feverP = false; G.feverPt = 0;
      G.feverA = false; G.feverAt = 0;
      G.coinsGiven = 0;
      G.pendingMatchEnd = false;
      try { api.addPlay(); } catch (e) {}
      startRound(1);
    }
    function startRound(n) {
      G.round = n;
      G.nextRound = n;
      buildWalls();
      resetTanks();
      bullets = [];
      powerups = [];
      floats = [];
      G.roundT = ROUND_TIME;
      G.powerT = POWERUP_EVERY;
      G.phase = 'intro';
      G.introT = 1.6;
      // 매치 포인트면 해당 플레이어 FEVER로 라운드 시작
      var mp = '';
      if (G.roundsP === ROUNDS_TO_WIN - 1 && G.roundsA < ROUNDS_TO_WIN - 1) {
        G.feverP = true; G.feverPt = FEVER_DUR; mp = ' · 🔵 P1 매치 포인트!';
      } else if (G.roundsA === ROUNDS_TO_WIN - 1 && G.roundsP < ROUNDS_TO_WIN - 1) {
        G.feverA = true; G.feverAt = FEVER_DUR; mp = ' · 🔴 P2 매치 포인트!';
      } else if (G.roundsP === ROUNDS_TO_WIN - 1 && G.roundsA === ROUNDS_TO_WIN - 1) {
        G.feverP = true; G.feverPt = FEVER_DUR;
        G.feverA = true; G.feverAt = FEVER_DUR; mp = ' · 양쪽 매치 포인트!';
      }
      banner('ROUND ' + n, '먼저 ' + ROUNDS_TO_WIN + '라운드 승리!' + mp);
      sfx('count');
      updateHud();
      elHint.classList.remove('is-fade');
      G.hintT = 0;
    }
    function endRound(winner) {
      // winner: 'p1' | 'p2' | null(무승부)
      if (G.phase !== 'play') return;
      G.phase = 'roundEnd';
      G.roundEndT = 1.8;
      bullets = [];
      G.streakP = 0; G.streakA = 0;
      if (winner === 'p1') {
        G.roundsP++;
        addScore(500, VW / 2, 300, '라운드 승리!');
        banner('🔵 P1 라운드 승리!', '라운드 ' + G.roundsP + ' - ' + G.roundsA);
        sfx('win'); flash();
        ring(tankP.x, tankP.y, '#22e6ff');
      } else if (winner === 'p2') {
        G.roundsA++;
        banner('🔴 P2 라운드 승리!', '라운드 ' + G.roundsP + ' - ' + G.roundsA);
        sfx('win'); flash();
        ring(tankA.x, tankA.y, '#ff4fd8');
      } else {
        banner('무승부!', '같은 라운드를 다시 해요');
        sfx('invalid');
      }
      G.pendingMatchEnd = (G.roundsP >= ROUNDS_TO_WIN || G.roundsA >= ROUNDS_TO_WIN);
      if (!G.pendingMatchEnd) G.nextRound = winner ? G.round + 1 : G.round;
      updateHud();
    }
    function endMatch() {
      G.phase = 'over';
      var winner = (G.roundsP >= ROUNDS_TO_WIN) ? 'p1' : 'p2';
      var p1Won = (winner === 'p1');
      if (p1Won) addScore(1000, VW / 2, 260, '매치 승리!');
      // 코인: 10 + 6×P1 라운드 승리, 상한 40 (v3.9 검수 교훈 4)
      var coins = Math.min(COIN_CAP, 10 + 6 * G.roundsP);
      G.coinsGiven = coins;
      if (p1Won) sfx('finale'); else sfx('lose');
      try { api.addCoins(coins, p1Won ? '매치 승리' : '매치 참가'); } catch (e) {}
      try { api.setBest(G.score); } catch (e) {}
      showOver(winner, coins);
      updateHud();
    }
    function showOver(winner, coins) {
      var p1Won = (winner === 'p1');
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (p1Won ? '🔵' : '🔴') + '</span>' +
          '<h3 class="gm-result-title">' + (p1Won ? '🔵 P1 승리!' : '🔴 P2 승리!') + '</h3>' +
          '<p class="gm-result-sub">라운드 ' + G.roundsP + ' - ' + G.roundsA + ' · 명중 P1 ' + G.hitsP + '회 · P2 ' + G.hitsA + '회</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(G.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>최고 기록</small><b>' + U.num(Math.max(api.getBest() || 0, G.score)) + '</b></div>' +
            '<div class="gm-result-cell"><small>코인</small><b>+' + coins + '</b></div>' +
          '</div>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="tbAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="tbPortal" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#tbAgain').addEventListener('click', function () {
        try { api.sfx.click(); } catch (e) {}
        ov.remove();
        startMatch();
      });
      ov.querySelector('#tbPortal').addEventListener('click', function () {
        try { api.back(); } catch (e) {}
      });
    }

    /* ---------------- 충돌 헬퍼 ---------------- */
    function circleHitsRect(cx, cy, r, rc) {
      var nx = U.clamp(cx, rc.x, rc.x + rc.w);
      var ny = U.clamp(cy, rc.y, rc.y + rc.h);
      var dx = cx - nx, dy = cy - ny;
      return (dx * dx + dy * dy) < r * r;
    }
    function resolveTankWalls(t) {
      var w, rc, nx, ny, dx, dy, d2;
      for (w = 0; w < walls.length; w++) {
        rc = walls[w];
        if (!circleHitsRect(t.x, t.y, TANK_R, rc)) continue;
        // 가장 가까운 점에서 밀어내기 (최소 침투 축으로)
        nx = U.clamp(t.x, rc.x, rc.x + rc.w);
        ny = U.clamp(t.y, rc.y, rc.y + rc.h);
        dx = t.x - nx; dy = t.y - ny;
        d2 = dx * dx + dy * dy;
        if (d2 > 0.0001) {
          var d = Math.sqrt(d2);
          var push = (TANK_R - d);
          t.x += dx / d * push;
          t.y += dy / d * push;
        } else {
          // 중심이 벽 안에 들어감: 가장 얇은 쪽으로 밀어내기
          var left = t.x - rc.x, right = rc.x + rc.w - t.x;
          var top = t.y - rc.y, bottom = rc.y + rc.h - t.y;
          var m = Math.min(left, right, top, bottom);
          if (m === left) t.x = rc.x - TANK_R;
          else if (m === right) t.x = rc.x + rc.w + TANK_R;
          else if (m === top) t.y = rc.y - TANK_R;
          else t.y = rc.y + rc.h + TANK_R;
        }
      }
      // 아레나 경계 클램프 (테두리 벽과 겹치지 않게)
      t.x = U.clamp(t.x, ARENA.l + TANK_R, ARENA.r - TANK_R);
      t.y = U.clamp(t.y, ARENA.top + TANK_R, ARENA.bot - TANK_R);
    }
    function resolveTankTank() {
      var dx = tankA.x - tankP.x, dy = tankA.y - tankP.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var min = TANK_R * 2;
      if (d > 0.001 && d < min) {
        var push = (min - d) / 2;
        var ux = dx / d, uy = dy / d;
        tankP.x -= ux * push; tankP.y -= uy * push;
        tankA.x += ux * push; tankA.y += uy * push;
        resolveTankWalls(tankP);
        resolveTankWalls(tankA);
      }
    }

    /* ---------------- 포탄 ---------------- */
    function fireBullet(t, who) {
      var fever = (who === 'p1') ? G.feverP : G.feverA;
      var cd = FIRE_CD * ((t.rapidT > 0) ? 0.45 : 1) * (fever ? 0.5 : 1);
      if (t.cd > 0) return false;
      t.cd = cd;
      var spd = BULLET_SPEED * (fever ? 1.4 : 1);
      var bx = t.x + Math.cos(t.ang) * (TANK_R + 8);
      var by = t.y + Math.sin(t.ang) * (TANK_R + 8);
      bullets.push({
        x: bx, y: by,
        vx: Math.cos(t.ang) * spd, vy: Math.sin(t.ang) * spd,
        owner: who, bounces: 0,
        big: (t.bigT > 0), fever: fever,
        trail: []
      });
      sfx('fire');
      burst(bx, by, 4, who === 'p1' ? '#22e6ff' : '#ff4fd8');
      return true;
    }
    function damageFor(b) {
      var dmg = b.big ? 2 : 1;
      if (b.fever) dmg *= 2;
      return dmg;
    }
    function stepBullets(dt) {
      var i, b, hits = [];
      for (i = bullets.length - 1; i >= 0; i--) {
        b = bullets[i];
        var dist = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * dt;
        var steps = Math.max(1, Math.ceil(dist / 6));
        var dead = false, s, w, rc;
        for (s = 0; s < steps && !dead; s++) {
          // 서브스텝 델타는 매번 현재 속도에서 다시 계산 (튕긴 뒤에도
          // 예전 속도 델타를 쓰면 벽으로 되돌아가 즉시 소멸하는 버그)
          var sdx = b.vx * dt / steps, sdy = b.vy * dt / steps;
          // X 이동 → 벽 충돌 (축당 벽 1개만 처리)
          b.x += sdx;
          for (w = 0; w < walls.length; w++) {
            rc = walls[w];
            if (!circleHitsRect(b.x, b.y, BULLET_R, rc)) continue;
            if (rc.type === 'brick') {
              walls.splice(w, 1);
              burst(b.x, b.y, 10, '#ff7a3c');
              sfx('brick');
              shake(2);
              if (!b.big) dead = true;   // 대구경탄은 벽돌을 뚫고 계속
            } else {
              // 철벽/테두리: 1회만 튕김, 두 번째는 소멸
              if (b.bounces >= 1) { dead = true; }
              else {
                b.bounces++;
                // 벽 밖으로 밀어내기 (포탄이 벽 안에 스폰됐어도 튕겨 나감)
                if (b.vx < 0) b.x = rc.x + rc.w + BULLET_R;
                else b.x = rc.x - BULLET_R;
                b.vx = -b.vx;
                sfx('bounce');
                burst(b.x, b.y, 3, '#9df3ff');
              }
            }
            break;
          }
          if (dead) break;
          // Y 이동 → 벽 충돌
          b.y += sdy;
          for (w = 0; w < walls.length; w++) {
            rc = walls[w];
            if (!circleHitsRect(b.x, b.y, BULLET_R, rc)) continue;
            if (rc.type === 'brick') {
              walls.splice(w, 1);
              burst(b.x, b.y, 10, '#ff7a3c');
              sfx('brick');
              shake(2);
              if (!b.big) dead = true;
            } else {
              if (b.bounces >= 1) { dead = true; }
              else {
                b.bounces++;
                if (b.vy < 0) b.y = rc.y + rc.h + BULLET_R;
                else b.y = rc.y - BULLET_R;
                b.vy = -b.vy;
                sfx('bounce');
                burst(b.x, b.y, 3, '#9df3ff');
              }
            }
            break;
          }
          if (dead) break;
        }
        if (dead) { bullets.splice(i, 1); continue; }
        b.trail.push({ x: b.x, y: b.y, t: 0 });
        if (b.trail.length > 8) b.trail.shift();
        // 탱크 명중 판정 (아군 포탄은 무시)
        var tgt = (b.owner === 'p1') ? tankA : tankP;
        if (!tgt.dead && tgt.invulnT <= 0) {
          var dx = b.x - tgt.x, dy = b.y - tgt.y;
          if (dx * dx + dy * dy < (TANK_R + BULLET_R) * (TANK_R + BULLET_R)) {
            hits.push({ bullet: b, target: tgt, idx: i });
          }
        }
      }
      // 명중을 한 프레임에 모아서 적용 (동시 사망 = 무승부 판정용)
      var h, dmg, deadP = false, deadA = false;
      for (h = 0; h < hits.length; h++) {
        var hit = hits[h];
        var bi = bullets.indexOf(hit.bullet);
        if (bi < 0) continue;
        bullets.splice(bi, 1);
        var tgt2 = hit.target;
        if (tgt2.shield) {
          tgt2.shield = false;
          ring(tgt2.x, tgt2.y, '#7dff6a');
          sfx('invalid');
          floats.push({ x: tgt2.x, y: tgt2.y - 30, txt: '실드 방어!', col: '#7dff6a', t: 0, ttl: 0.9 });
          continue;
        }
        dmg = damageFor(hit.bullet);
        tgt2.hp -= dmg;
        tgt2.invulnT = INVULN_T;
        tgt2.flashT = 0.35;
        burst(tgt2.x, tgt2.y, 16, '#ff6b6b');
        shake(5);
        sfx('boom');
        flash();
        var shooter = (hit.bullet.owner === 'p1') ? tankP : tankA;
        var victim = tgt2;
        // 넉백
        var kdx = victim.x - shooter.x, kdy = victim.y - shooter.y;
        var kd = Math.sqrt(kdx * kdx + kdy * kdy) || 1;
        victim.x += kdx / kd * 10;
        victim.y += kdy / kd * 10;
        resolveTankWalls(victim);
        if (hit.bullet.owner === 'p1') {
          G.hitsP++;
          G.streakP++; G.streakA = 0;
          addScore(50, victim.x, victim.y - 34, '명중!');
          if (G.streakP >= FEVER_STREAK && !G.feverP) { G.streakP = 0; startFever('p1'); }
        } else {
          G.hitsA++;
          G.streakA++; G.streakP = 0;
          floats.push({ x: victim.x, y: victim.y - 34, txt: '피격!', col: '#ff8f8f', t: 0, ttl: 0.9 });
          if (G.streakA >= FEVER_STREAK && !G.feverA) { G.streakA = 0; startFever('p2'); }
        }
        if (tgt2 === tankP && tankP.hp <= 0) deadP = true;
        if (tgt2 === tankA && tankA.hp <= 0) deadA = true;
      }
      if (deadP && deadA) {
        // 동시 사망 → 무승부
        endRound(null);
      } else if (deadP) {
        endRound('p2');
      } else if (deadA) {
        endRound('p1');
      }
    }

    /* ---------------- 파워업 ---------------- */
    var POWERUP_TYPES = ['shield', 'rapid', 'speed', 'big'];
    var POWERUP_META = {
      shield: { ico: '🛡', col: '#7dff6a', name: '실드' },
      rapid: { ico: '⚡', col: '#ffd23f', name: '속사' },
      speed: { ico: '💨', col: '#22e6ff', name: '스피드' },
      big: { ico: '💥', col: '#ff9d00', name: '대구경탄' }
    };
    function freeSpot(x, y) {
      var w;
      for (w = 0; w < walls.length; w++) {
        var rc = walls[w];
        if (x > rc.x - 30 && x < rc.x + rc.w + 30 && y > rc.y - 30 && y < rc.y + rc.h + 30) return false;
      }
      var dp = Math.sqrt((x - tankP.x) * (x - tankP.x) + (y - tankP.y) * (y - tankP.y));
      var da = Math.sqrt((x - tankA.x) * (x - tankA.x) + (y - tankA.y) * (y - tankA.y));
      if (dp < 60 || da < 60) return false;
      return true;
    }
    function spawnPowerup(forceType, fx, fy) {
      if (powerups.length >= POWERUP_MAX && !forceType) return null;
      var type = forceType || U.pick(POWERUP_TYPES);
      var x, y, tries = 0;
      if (fx != null && fy != null) {
        x = fx; y = fy;
      } else {
        do {
          x = U.rand(ARENA.l + 50, ARENA.r - 50);
          y = U.rand(ARENA.top + 50, ARENA.bot - 50);
          tries++;
        } while (!freeSpot(x, y) && tries < 12);
        if (tries >= 12 && !freeSpot(x, y)) return null;
      }
      var pu = { x: x, y: y, type: type, t: 0 };
      powerups.push(pu);
      return pu;
    }
    function applyPowerup(t, type) {
      var meta = POWERUP_META[type];
      if (type === 'shield') t.shield = true;
      else if (type === 'rapid') t.rapidT = POWERUP_DUR;
      else if (type === 'speed') t.speedT = POWERUP_DUR;
      else if (type === 'big') t.bigT = POWERUP_DUR;
      ring(t.x, t.y, meta.col);
      floats.push({ x: t.x, y: t.y - 30, txt: meta.ico + ' ' + meta.name + '!', col: meta.col, t: 0, ttl: 1.1 });
      sfx('power');
    }
    function stepPowerups(dt) {
      var p;
      for (p = powerups.length - 1; p >= 0; p--) {
        var pu = powerups[p];
        pu.t += dt;
        var dP = Math.sqrt((pu.x - tankP.x) * (pu.x - tankP.x) + (pu.y - tankP.y) * (pu.y - tankP.y));
        var dA = Math.sqrt((pu.x - tankA.x) * (pu.x - tankA.x) + (pu.y - tankA.y) * (pu.y - tankA.y));
        if (dP < TANK_R + 12) { applyPowerup(tankP, pu.type); powerups.splice(p, 1); continue; }
        if (dA < TANK_R + 12) { applyPowerup(tankA, pu.type); powerups.splice(p, 1); continue; }
        if (pu.t > 14) powerups.splice(p, 1);   // 14초 지나면 소멸
      }
    }

    /* ---------------- 입력 ---------------- */
    function toGame(e) {
      var r = cv.getBoundingClientRect();
      var cx = (e.clientX - r.left) / r.width * VW;
      var cy = (e.clientY - r.top) / r.height * VH;
      return { x: U.clamp(cx, 0, VW), y: U.clamp(cy, 0, VH) };
    }
    function inCircle(p, c) {
      var dx = p.x - c.x, dy = p.y - c.y;
      return dx * dx + dy * dy <= c.r * c.r;
    }
    function onPointerDown(e) {
      if (!alive) return;
      e.preventDefault();
      var p = toGame(e);
      if (G.phase === 'ready' || G.phase === 'over') return;
      if (p.y >= CTRL_TOP) {
        // 컨트롤 존: 발사 버튼 / 조이스틱
        if (inCircle(p, FIRE1)) {
          fireBtns.p1.id = e.pointerId;
          tankP.fireHeld = true;
          return;
        }
        if (inCircle(p, FIRE2)) {
          fireBtns.p2.id = e.pointerId;
          tankA.fireHeld = true;
          return;
        }
        if (inCircle(p, { x: STICK1.x, y: STICK1.y, r: STICK1.r + 14 })) {
          sticks.p1.id = e.pointerId;
          sticks.p1.active = true;
          updateStick(sticks.p1, STICK1, p);
          return;
        }
        if (inCircle(p, { x: STICK2.x, y: STICK2.y, r: STICK2.r + 14 })) {
          sticks.p2.id = e.pointerId;
          sticks.p2.active = true;
          updateStick(sticks.p2, STICK2, p);
          return;
        }
        return;
      }
      // 아레나 탭: 가까운 쪽 탱크가 그 지점으로 이동
      if (p.x < VW / 2) { tankP.tx = p.x; tankP.ty = p.y; }
      else { tankA.tx = p.x; tankA.ty = p.y; }
    }
    function updateStick(st, base, p) {
      var dx = p.x - base.x, dy = p.y - base.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var max = base.r;
      if (d > max) { dx = dx / d * max; dy = dy / d * max; d = max; }
      st.dx = dx / max;
      st.dy = dy / max;
    }
    function onPointerMove(e) {
      if (!alive) return;
      var p = toGame(e);
      if (sticks.p1.id === e.pointerId) { updateStick(sticks.p1, STICK1, p); e.preventDefault(); }
      else if (sticks.p2.id === e.pointerId) { updateStick(sticks.p2, STICK2, p); e.preventDefault(); }
    }
    function onPointerEnd(e) {
      if (sticks.p1.id === e.pointerId) {
        sticks.p1.id = null; sticks.p1.active = false; sticks.p1.dx = 0; sticks.p1.dy = 0;
      }
      if (sticks.p2.id === e.pointerId) {
        sticks.p2.id = null; sticks.p2.active = false; sticks.p2.dx = 0; sticks.p2.dy = 0;
      }
      if (fireBtns.p1.id === e.pointerId) { fireBtns.p1.id = null; tankP.fireHeld = false; }
      if (fireBtns.p2.id === e.pointerId) { fireBtns.p2.id = null; tankA.fireHeld = false; }
    }
    function onKeyDown(e) {
      if (!alive) return;
      var ae = document.activeElement;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT' || ae.isContentEditable)) return;
      var k = e.code;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'Space' || k === 'Enter') e.preventDefault();
      if (e.repeat) return;
      keys[k] = true;
      if (PT.on) {
        if (k === 'KeyP' || k === 'Escape') togglePause();
        return;
      }
      if (k === 'Space' || k === 'Enter') {
        if (G.phase === 'ready') { onStartClick(); return; }
      }
      if (k === 'KeyP' || k === 'Escape') togglePause();
    }
    function onKeyUp(e) {
      keys[e.code] = false;
    }
    function onStartClick() {
      if (G.phase !== 'ready') return;
      sfx('unlock');
      elReady.hidden = true;   // [hidden]{display:none!important} 덕분에 확실히 사라짐
      elHint.classList.remove('is-fade');
      startMatch();
    }
    function togglePause() {
      if (G.phase === 'ready' || G.phase === 'over') return;
      G.paused = !G.paused;
      elPause.textContent = G.paused ? '▶' : '⏸';
      if (G.paused) { sfx('click'); }
      updateHud();
    }
    function onPauseClick() { togglePause(); }
    function onVis() {
      if (document.hidden && G.phase === 'play' && !G.paused) togglePause();
    }

    /* ---------------- 탱크 이동 ---------------- */
    function tankSpeed(t, who) {
      var fever = (who === 'p1') ? G.feverP : G.feverA;
      var sp = TANK_SPEED;
      if (t.speedT > 0) sp *= 1.4;
      if (fever) sp *= 1.15;
      return sp;
    }
    function stepTank(t, who, dt) {
      if (t.dead) return;
      var kx = 0, ky = 0;
      if (who === 'p1') {
        if (keys['KeyA']) kx -= 1;
        if (keys['KeyD']) kx += 1;
        if (keys['KeyW']) ky -= 1;
        if (keys['KeyS']) ky += 1;
      } else {
        if (keys['ArrowLeft']) kx -= 1;
        if (keys['ArrowRight']) kx += 1;
        if (keys['ArrowUp']) ky -= 1;
        if (keys['ArrowDown']) ky += 1;
      }
      var st = (who === 'p1') ? sticks.p1 : sticks.p2;
      var vx = 0, vy = 0;
      if (kx !== 0 || ky !== 0) {
        var len = Math.sqrt(kx * kx + ky * ky);
        vx = kx / len; vy = ky / len;
        t.tx = null; t.ty = null;
      } else if (st.active && (Math.abs(st.dx) > 0.18 || Math.abs(st.dy) > 0.18)) {
        vx = st.dx; vy = st.dy;
        t.tx = null; t.ty = null;
      } else if (t.tx != null && t.ty != null) {
        var tdx = t.tx - t.x, tdy = t.ty - t.y;
        var td = Math.sqrt(tdx * tdx + tdy * tdy);
        if (td < 6) { t.tx = null; t.ty = null; }
        else { vx = tdx / td; vy = tdy / td; }
      }
      if (vx !== 0 || vy !== 0) {
        t.ang = Math.atan2(vy, vx);
        var sp = tankSpeed(t, who);
        // 축 분리 이동 + 벽 충돌 (대각선 끼임 방지)
        t.x += vx * sp * dt;
        resolveTankWalls(t);
        t.y += vy * sp * dt;
        resolveTankWalls(t);
      }
      // 발사 (키 홀드 / 발사 버튼 홀드)
      var held = (who === 'p1')
        ? (keys['Space'] || t.fireHeld)
        : (keys['Enter'] || keys['NumpadEnter'] || t.fireHeld);
      if (held && G.phase === 'play') fireBullet(t, who);
      if (t.cd > 0) t.cd -= dt;
      if (t.invulnT > 0) t.invulnT -= dt;
      if (t.flashT > 0) t.flashT -= dt;
      if (t.rapidT > 0) t.rapidT -= dt;
      if (t.speedT > 0) t.speedT -= dt;
      if (t.bigT > 0) t.bigT -= dt;
    }

    /* ============================================================
       v4.9 · 🛡️ 2~4인 한 화면 탱크 동시 배틀 (party)
       ------------------------------------------------------------
       · 4코너 스폰 · 플레이어마다 하단/상단 스틱 + 발사 구역
       · 벽돌 파괴 · 철벽 1회 리코셰 · 파워업(실드/속사/스피드/대구경)
       · 라운드마다 최후 생존자 승리 · 먼저 3라운드 선취 = 매치 승리
       · 기존 2인 대전(duel)은 그대로 보존
       ============================================================ */
    var PT_COL = ['#22e6ff', '#ff4fd8', '#5affc8', '#ffd166'];
    var PT_DARK = ['#0a6d8f', '#8a2a72', '#1f8a63', '#8a6a12'];
    var PT_TAG = ['P1', 'P2', 'P3', 'P4'];
    var PARENA = { l: 20, r: 460, top: 208, bot: 646 };
    var PT_STICK = [{ x: 68, y: 786 }, { x: 412, y: 786 }, { x: 68, y: 148 }, { x: 412, y: 148 }];
    var PT_FIRE = [{ x: 158, y: 786 }, { x: 322, y: 786 }, { x: 158, y: 148 }, { x: 322, y: 148 }];
    var PT_SPAWN = [
      { x: 74, y: 580, a: -Math.PI / 4 }, { x: 406, y: 580, a: -Math.PI * 3 / 4 },
      { x: 74, y: 274, a: Math.PI / 4 }, { x: 406, y: 274, a: Math.PI * 3 / 4 }
    ];
    var PT_ROUNDS = 3;
    var PT = {
      on: false, n: 2, tanks: [], phase: 'intro', round: 1, wins: [], hits: [],
      introT: 2, roundEndT: 0, roundT: 75, powerT: 8, lastWinner: -1, over: false
    };
    var pSticks = [
      { active: false, id: null, bx: 0, by: 0, dx: 0, dy: 0, fire: false },
      { active: false, id: null, bx: 0, by: 0, dx: 0, dy: 0, fire: false },
      { active: false, id: null, bx: 0, by: 0, dx: 0, dy: 0, fire: false },
      { active: false, id: null, bx: 0, by: 0, dx: 0, dy: 0, fire: false }
    ];
    var pFireIds = [null, null, null, null];

    function pStart(n) {
      n = Math.max(2, Math.min(4, Math.round(n) || 2));
      PT.on = true;
      PT.n = n;
      PT.wins = []; PT.hits = [];
      for (var i = 0; i < n; i++) { PT.wins.push(0); PT.hits.push(0); }
      PT.over = false;
      G.phase = 'play';
      PT.started = true;
      elReady.hidden = true;
      var hud = root.querySelector('.tb-hud');
      if (hud) hud.style.display = 'none';
      if (elHint) elHint.style.display = 'none';
      var tips = root.querySelector('.tb-tips');
      if (tips) tips.style.display = 'none';
      try { api.addPlay(); } catch (e) { }
      startPartyRound(1);
    }

    function pNewTank(i) {
      var s = PT_SPAWN[i];
      return {
        i: i, x: s.x, y: s.y, ang: s.a, hp: HP_MAX, cd: 0,
        shield: false, rapidT: 0, speedT: 0, bigT: 0, invulnT: 1.4,
        dead: false, flashT: 0, col: PT_COL[i], dark: PT_DARK[i], name: PT_TAG[i]
      };
    }

    function buildPartyWalls() {
      walls = [];
      walls.push({ x: PARENA.l - 12, y: PARENA.top - 12, w: PARENA.r - PARENA.l + 24, h: 12, type: 'steel' });
      walls.push({ x: PARENA.l - 12, y: PARENA.bot, w: PARENA.r - PARENA.l + 24, h: 12, type: 'steel' });
      walls.push({ x: PARENA.l - 12, y: PARENA.top - 12, w: 12, h: PARENA.bot - PARENA.top + 24, type: 'steel' });
      walls.push({ x: PARENA.r, y: PARENA.top - 12, w: 12, h: PARENA.bot - PARENA.top + 24, type: 'steel' });
      var SUMY = PARENA.top + PARENA.bot;
      function quad(x, y, w, h, type) {
        var ys = [y, SUMY - y - h];
        for (var a = 0; a < 2; a++) {
          walls.push({ x: x, y: ys[a], w: w, h: h, type: type });
          walls.push({ x: VW - x - w, y: ys[a], w: w, h: h, type: type });
        }
      }
      quad(96, 250, 64, 18, 'brick');
      quad(160, 300, 18, 58, 'steel');
      quad(96, 348, 42, 42, 'brick');
      quad(212, 250, 56, 18, 'brick');
      quad(212, 330, 56, 18, 'steel');
      quad(300, 330, 18, 56, 'brick');
    }

    function startPartyRound(round) {
      PT.round = round;
      PT.phase = 'intro';
      PT.introT = 1.8;
      PT.roundT = 75;
      PT.powerT = 8;
      PT.lastWinner = -1;
      PT.tanks = [];
      for (var i = 0; i < PT.n; i++) PT.tanks.push(pNewTank(i));
      bullets = [];
      powerups = [];
      floats = [];
      buildPartyWalls();
      for (var s = 0; s < 4; s++) {
        pSticks[s].active = false; pSticks[s].dx = 0; pSticks[s].dy = 0; pSticks[s].id = null; pSticks[s].fire = false;
        pFireIds[s] = null;
      }
      banner('ROUND ' + round, '최후 생존자 승리 · 먼저 ' + PT_ROUNDS + '라운드!');
      sfx('count');
    }

    function pCircleHitsWalls(x, y, r) {
      for (var w = 0; w < walls.length; w++) {
        if (circleHitsRect(x, y, r, walls[w])) return true;
      }
      return false;
    }

    function pKeyVec(i) {
      var x = 0, y = 0;
      if (i === 0) {
        if (keys['KeyA']) x -= 1;
        if (keys['KeyD']) x += 1;
        if (keys['KeyW']) y -= 1;
        if (keys['KeyS']) y += 1;
      } else if (i === 1) {
        if (keys['ArrowLeft']) x -= 1;
        if (keys['ArrowRight']) x += 1;
        if (keys['ArrowUp']) y -= 1;
        if (keys['ArrowDown']) y += 1;
      } else if (i === 2) {
        if (keys['KeyJ']) x -= 1;
        if (keys['KeyL']) x += 1;
        if (keys['KeyI']) y -= 1;
        if (keys['KeyK']) y += 1;
      } else {
        if (keys['KeyT']) y -= 1;
        if (keys['KeyG']) y += 1;
        if (keys['KeyF']) x -= 1;
        if (keys['KeyH']) x += 1;
      }
      return { x: x, y: y };
    }
    function pKeyFire(i) {
      if (i === 0) return !!keys['Space'];
      if (i === 1) return !!keys['Enter'];
      if (i === 2) return !!keys['KeyU'];
      return !!keys['KeyY'];
    }

    function pFire(t) {
      if (t.dead || t.cd > 0) return;
      t.cd = FIRE_CD * (t.rapidT > 0 ? 0.45 : 1);
      var bx = t.x + Math.cos(t.ang) * (TANK_R + 8);
      var by = t.y + Math.sin(t.ang) * (TANK_R + 8);
      bullets.push({
        x: bx, y: by, vx: Math.cos(t.ang) * BULLET_SPEED, vy: Math.sin(t.ang) * BULLET_SPEED,
        owner: 'p' + (t.i + 1), ownerIdx: t.i, bounces: 0, big: t.bigT > 0, trail: []
      });
      sfx('fire');
      burst(bx, by, 4, PT_COL[t.i]);
    }

    function pStepTank(t, dt) {
      if (t.dead) return;
      if (t.invulnT > 0) t.invulnT -= dt;
      if (t.flashT > 0) t.flashT -= dt;
      if (t.rapidT > 0) t.rapidT -= dt;
      if (t.speedT > 0) t.speedT -= dt;
      if (t.bigT > 0) t.bigT -= dt;
      var st = pSticks[t.i];
      var dx = 0, dy = 0;
      if (st && st.active && Math.hypot(st.dx, st.dy) > 0.2) { dx = st.dx; dy = st.dy; }
      var kv = pKeyVec(t.i);
      if (kv.x || kv.y) { dx = kv.x; dy = kv.y; }
      var m = Math.hypot(dx, dy);
      if (m > 0.05) {
        var spd = TANK_SPEED * (t.speedT > 0 ? 1.35 : 1);
        var nx = t.x + dx / m * spd * dt;
        var ny = t.y + dy / m * spd * dt;
        if (!pCircleHitsWalls(nx, t.y, TANK_R)) t.x = nx;
        if (!pCircleHitsWalls(t.x, ny, TANK_R)) t.y = ny;
        t.ang = Math.atan2(dy, dx);
        if (Math.random() < 0.25) {
          burst(t.x - Math.cos(t.ang) * 12, t.y - Math.sin(t.ang) * 12, 1, 'rgba(160,200,255,.7)');
        }
      }
      if ((st && st.fire) || pKeyFire(t.i)) pFire(t);
      if (t.cd > 0) t.cd -= dt;
    }

    function pResolveTankTank() {
      for (var a = 0; a < PT.tanks.length; a++) {
        for (var b = a + 1; b < PT.tanks.length; b++) {
          var A = PT.tanks[a], B = PT.tanks[b];
          if (A.dead || B.dead) continue;
          var dx = B.x - A.x, dy = B.y - A.y;
          var d = Math.hypot(dx, dy) || 0.01;
          var min = TANK_R * 2;
          if (d >= min) continue;
          var push = (min - d) * 0.5;
          var ux = dx / d, uy = dy / d;
          if (!pCircleHitsWalls(A.x - ux * push, A.y - uy * push, TANK_R)) { A.x -= ux * push; A.y -= uy * push; }
          if (!pCircleHitsWalls(B.x + ux * push, B.y + uy * push, TANK_R)) { B.x += ux * push; B.y += uy * push; }
        }
      }
    }

    function pbStep(dt) {
      var i, b, w, rc, s;
      var hits = [];
      for (i = bullets.length - 1; i >= 0; i--) {
        b = bullets[i];
        var dist = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * dt;
        var steps = Math.max(1, Math.ceil(dist / 7));
        var dead = false;
        for (s = 0; s < steps && !dead; s++) {
          b.x += b.vx * dt / steps;
          for (w = 0; w < walls.length; w++) {
            rc = walls[w];
            if (!circleHitsRect(b.x, b.y, BULLET_R, rc)) continue;
            if (rc.type === 'brick') {
              walls.splice(w, 1);
              burst(b.x, b.y, 10, '#ff7a3c');
              sfx('brick');
              if (!b.big) dead = true;
            } else if (b.bounces >= 1) { dead = true; }
            else {
              b.bounces++;
              b.x = b.vx < 0 ? rc.x + rc.w + BULLET_R : rc.x - BULLET_R;
              b.vx = -b.vx;
              sfx('bounce');
            }
            break;
          }
          if (dead) break;
          b.y += b.vy * dt / steps;
          for (w = 0; w < walls.length; w++) {
            rc = walls[w];
            if (!circleHitsRect(b.x, b.y, BULLET_R, rc)) continue;
            if (rc.type === 'brick') {
              walls.splice(w, 1);
              burst(b.x, b.y, 10, '#ff7a3c');
              sfx('brick');
              if (!b.big) dead = true;
            } else if (b.bounces >= 1) { dead = true; }
            else {
              b.bounces++;
              b.y = b.vy < 0 ? rc.y + rc.h + BULLET_R : rc.y - BULLET_R;
              b.vy = -b.vy;
              sfx('bounce');
            }
            break;
          }
          if (dead) break;
        }
        if (dead) { bullets.splice(i, 1); continue; }
        b.trail.push({ x: b.x, y: b.y, t: 0 });
        if (b.trail.length > 8) b.trail.shift();
        for (var k = 0; k < PT.tanks.length; k++) {
          var t = PT.tanks[k];
          if (t.dead || t.invulnT > 0 || k === b.ownerIdx) continue;
          var ddx = b.x - t.x, ddy = b.y - t.y;
          if (ddx * ddx + ddy * ddy < (TANK_R + BULLET_R) * (TANK_R + BULLET_R)) { hits.push({ b: b, t: t }); break; }
        }
      }
      for (var h = 0; h < hits.length; h++) {
        var hit = hits[h];
        var bi = bullets.indexOf(hit.b);
        if (bi < 0) continue;
        bullets.splice(bi, 1);
        var tg = hit.t;
        if (tg.shield) {
          tg.shield = false;
          ring(tg.x, tg.y, '#7dff6a');
          sfx('invalid');
          floats.push({ x: tg.x, y: tg.y - 30, txt: '실드 방어!', col: '#7dff6a', t: 0, ttl: 0.9 });
          continue;
        }
        tg.hp -= (hit.b.big ? 2 : 1);
        tg.invulnT = INVULN_T;
        tg.flashT = 0.35;
        burst(tg.x, tg.y, 16, '#ff6b6b');
        ring(tg.x, tg.y, PT_COL[tg.i]);
        shake(4);
        PT.hits[hit.b.ownerIdx] = (PT.hits[hit.b.ownerIdx] || 0) + 1;
        floats.push({ x: tg.x, y: tg.y - 24, txt: 'HIT!', col: '#ffd23f', t: 0, ttl: 0.7 });
        sfx('kill');
        if (tg.hp <= 0) {
          tg.hp = 0;
          tg.dead = true;
          burst(tg.x, tg.y, 30, PT_COL[tg.i]);
          ring(tg.x, tg.y, '#ffffff');
          shake(9);
          sfx('boom', true);
          floats.push({ x: tg.x, y: tg.y - 40, txt: PT_TAG[tg.i] + ' OUT', col: PT_COL[tg.i], t: 0, ttl: 1.2 });
        }
      }
    }

    function pSpawnPower() {
      var x, y, guard = 0;
      do {
        x = PARENA.l + 46 + Math.random() * (PARENA.r - PARENA.l - 92);
        y = PARENA.top + 46 + Math.random() * (PARENA.bot - PARENA.top - 92);
        guard++;
      } while (pCircleHitsWalls(x, y, 20) && guard < 40);
      var types = ['shield', 'rapid', 'speed', 'big'];
      powerups.push({ x: x, y: y, type: U.pick(types), t: 0 });
    }
    function pStepPowers(dt) {
      for (var i = powerups.length - 1; i >= 0; i--) {
        var pu = powerups[i];
        pu.t += dt;
        var taken = false;
        for (var k = 0; k < PT.tanks.length; k++) {
          var t = PT.tanks[k];
          if (t.dead) continue;
          if (Math.hypot(t.x - pu.x, t.y - pu.y) < TANK_R + 16) {
            if (pu.type === 'shield') t.shield = true;
            else if (pu.type === 'rapid') t.rapidT = POWERUP_DUR;
            else if (pu.type === 'speed') t.speedT = POWERUP_DUR;
            else t.bigT = POWERUP_DUR;
            floats.push({ x: pu.x, y: pu.y - 20, txt: POWERUP_META[pu.type].ico + ' ' + PT_TAG[t.i], col: POWERUP_META[pu.type].col, t: 0, ttl: 0.9 });
            sfx('power');
            ring(pu.x, pu.y, POWERUP_META[pu.type].col);
            taken = true;
            break;
          }
        }
        if (taken || pu.t > 16) powerups.splice(i, 1);
      }
    }

    function pEndRound(winner) {
      if (PT.phase !== 'play') return;
      PT.phase = 'roundEnd';
      PT.roundEndT = 2.0;
      PT.lastWinner = winner;
      bullets = [];
      if (winner >= 0) {
        PT.wins[winner]++;
        banner(PT_TAG[winner] + ' 라운드 승리!', PT.wins.map(function (w, i) { return PT_TAG[i] + ' ' + w; }).join(' · '));
        sfx('win');
        flash();
        ring(PT.tanks[winner].x, PT.tanks[winner].y, PT_COL[winner]);
        burst(PT.tanks[winner].x, PT.tanks[winner].y, 26, PT_COL[winner]);
      } else {
        banner('무승부 라운드!', '같은 라운드를 다시 해요');
        sfx('invalid');
      }
    }

    function pAfterRound() {
      var win = -1;
      for (var i = 0; i < PT.n; i++) if (PT.wins[i] >= PT_ROUNDS) win = i;
      if (win >= 0) { pFinish(win); return; }
      startPartyRound(PT.round + 1);
    }

    function pFinish(winner) {
      PT.phase = 'over';
      PT.over = true;
      var scores = [];
      for (var i = 0; i < PT.n; i++) scores.push(PT.wins[i] * 1000 + (PT.hits[i] || 0) * 10);
      var best = 0;
      for (var k = 0; k < scores.length; k++) best = Math.max(best, scores[k]);
      try { api.setBest(best); } catch (e) { }
      var coins = Math.min(COIN_CAP, 8 + PT.wins[Math.max(0, winner)] * 6);
      try { api.addCoins(coins, '로컬 멀티 · 탱크 ' + PT.n + '인'); } catch (e) { }
      sfx('finale');
      flash();
      if (typeof api.onMultiFinish === 'function') {
        try { api.onMultiFinish(scores); } catch (e) { }
      }
    }

    function pStep(dt) {
      if (G.paused) return;
      if (PT.phase === 'intro') {
        PT.introT -= dt;
        if (PT.introT <= 0) { PT.phase = 'play'; banner('GO!', ''); sfx('count'); }
        return;
      }
      if (PT.phase === 'roundEnd') {
        PT.roundEndT -= dt;
        if (PT.roundEndT <= 0) pAfterRound();
        return;
      }
      if (PT.phase !== 'play') return;
      PT.roundT -= dt;
      for (var i = 0; i < PT.tanks.length; i++) pStepTank(PT.tanks[i], dt);
      pResolveTankTank();
      pbStep(dt);
      PT.powerT -= dt;
      if (PT.powerT <= 0 && powerups.length < 2) { PT.powerT = 9; pSpawnPower(); }
      pStepPowers(dt);
      var alive = 0, aliveIdx = -1;
      for (var k = 0; k < PT.tanks.length; k++) if (!PT.tanks[k].dead) { alive++; aliveIdx = k; }
      if (alive <= 1) pEndRound(aliveIdx);
      else if (PT.roundT <= 0) {
        var bx = -1, bh = -1;
        for (var q = 0; q < PT.tanks.length; q++) {
          if (PT.tanks[q].dead) continue;
          if (PT.tanks[q].hp > bh) { bh = PT.tanks[q].hp; bx = q; }
        }
        pEndRound(bx);
      }
    }

    /* ---------- party 렌더 ----------**/
    function drawPartyArena() {
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#0a1030');
      g.addColorStop(0.5, '#0d1a3a');
      g.addColorStop(1, '#0a1030');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);
      var s;
      for (s = 0; s < bgStars.length; s++) {
        var st = bgStars[s];
        ctx.globalAlpha = st.a * (0.6 + 0.4 * Math.sin(G.t * st.sp + st.tw));
        ctx.fillStyle = '#bfe9ff';
        ctx.fillRect(st.x, st.y, st.sz, st.sz);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#0e1a2e';
      ctx.fillRect(PARENA.l - 12, PARENA.top - 12, PARENA.r - PARENA.l + 24, PARENA.bot - PARENA.top + 24);
      ctx.fillStyle = '#101f38';
      ctx.fillRect(PARENA.l, PARENA.top, PARENA.r - PARENA.l, PARENA.bot - PARENA.top);
      ctx.strokeStyle = 'rgba(255,255,255,.045)';
      ctx.lineWidth = 1;
      var gx, gy;
      for (gx = PARENA.l + 40; gx < PARENA.r; gx += 40) { ctx.beginPath(); ctx.moveTo(gx, PARENA.top); ctx.lineTo(gx, PARENA.bot); ctx.stroke(); }
      for (gy = PARENA.top + 40; gy < PARENA.bot; gy += 40) { ctx.beginPath(); ctx.moveTo(PARENA.l, gy); ctx.lineTo(PARENA.r, gy); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(34,230,255,.25)';
      ctx.lineWidth = 2;
      var mx = (PARENA.l + PARENA.r) / 2, my = (PARENA.top + PARENA.bot) / 2;
      ctx.beginPath(); ctx.arc(mx, my, 26, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx - 7, my); ctx.lineTo(mx + 7, my); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx, my - 7); ctx.lineTo(mx, my + 7); ctx.stroke();
      /* 스폰 존 */
      for (var i = 0; i < PT.n; i++) {
        ctx.strokeStyle = PT_COL[i] + '66';
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(PT_SPAWN[i].x - 22, PT_SPAWN[i].y - 22, 44, 44);
      }
      ctx.setLineDash([]);
    }

    function drawPartyHud() {
      var i, w = (VW - 24) / PT.n;
      ctx.fillStyle = 'rgba(6,10,20,.72)';
      ctx.beginPath();
      ctx.moveTo(12, 8); ctx.lineTo(VW - 12, 8); ctx.lineTo(VW - 12, 62); ctx.lineTo(12, 62); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,170,255,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      for (i = 0; i < PT.n; i++) {
        var t = PT.tanks[i];
        var x0 = 16 + i * w;
        ctx.textAlign = 'left';
        ctx.font = '900 12px sans-serif';
        ctx.fillStyle = PT_COL[i];
        ctx.fillText(PT_TAG[i] + '  ' + PT.wins[i] + '승', x0, 25);
        ctx.font = '12px sans-serif';
        var hs = '';
        for (var h = 0; h < HP_MAX; h++) hs += (h < t.hp ? '❤' : '🤍');
        ctx.fillStyle = '#ffb3c6';
        ctx.fillText(t.dead ? '💀' : hs, x0, 46);
        if (t.shield) { ctx.fillStyle = '#7dff6a'; ctx.font = '10px sans-serif'; ctx.fillText('🛡', x0 + 52, 46); }
      }
      ctx.textAlign = 'center';
      ctx.font = '900 13px sans-serif';
      ctx.fillStyle = '#ffd166';
      ctx.fillText('R' + Math.min(PT.round, PT_ROUNDS + 2) + ' / ' + PT_ROUNDS + '선취 · ' + Math.max(0, Math.ceil(PT.roundT)) + 's', VW / 2, 78);
    }

    function drawPartyControls() {
      for (var i = 0; i < PT.n; i++) {
        var st = pSticks[i], base = PT_STICK[i], fb = PT_FIRE[i];
        ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(base.x, base.y, 48, 0, TAU);
        ctx.strokeStyle = PT_COL[i] + '77';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath(); ctx.arc(base.x, base.y, 26, 0, TAU);
        ctx.strokeStyle = PT_COL[i] + '33';
        ctx.lineWidth = 1;
        ctx.stroke();
        var kx = base.x + st.dx * 34, ky = base.y + st.dy * 34;
        ctx.beginPath(); ctx.arc(kx, ky, 17, 0, TAU);
        ctx.fillStyle = PT_COL[i] + (st.active ? 'cc' : '66');
        ctx.fill();
        ctx.beginPath(); ctx.arc(fb.x, fb.y, 26, 0, TAU);
        ctx.fillStyle = st.fire ? PT_COL[i] : 'rgba(16,26,50,.72)';
        ctx.fill();
        ctx.strokeStyle = PT_COL[i] + 'aa';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = '900 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = st.fire ? '#05131c' : PT_COL[i];
        ctx.fillText('FIRE', fb.x, fb.y + 4);
        ctx.font = '900 10px sans-serif';
        ctx.fillStyle = PT_COL[i];
        ctx.fillText(PT_TAG[i], base.x, base.y - 54);
      }
      ctx.globalAlpha = 1;
    }

    function renderParty() {
      ctx.setTransform(cv.width / VW, 0, 0, cv.height / VH, 0, 0);
      if (shaker) { try { var s = shaker.get(); ctx.translate(s.x, s.y); } catch (e) { } }
      drawPartyArena();
      drawWalls();
      drawPowerups();
      for (var i = 0; i < PT.tanks.length; i++) drawTank(PT.tanks[i], null);
      drawBullets();
      if (particles) { try { particles.draw(ctx); } catch (e) { } }
      ctx.textAlign = 'center';
      for (var f = 0; f < floats.length; f++) {
        var fl = floats[f];
        ctx.globalAlpha = Math.max(0, 1 - fl.t / fl.ttl);
        ctx.font = 'bold 17px sans-serif';
        ctx.fillStyle = fl.col;
        ctx.fillText(fl.txt, fl.x, fl.y);
      }
      ctx.globalAlpha = 1;
      drawPartyHud();
      drawPartyControls();
      if (PT.phase === 'intro') {
        ctx.font = '900 40px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.shadowColor = 'rgba(34,230,255,.9)';
        ctx.shadowBlur = 18;
        ctx.fillText(PT.introT > 0.9 ? PT.n + 'P ROUND ' + PT.round : 'GO!', VW / 2, (PARENA.top + PARENA.bot) / 2);
        ctx.shadowBlur = 0;
      }
      if (G.paused) {
        ctx.fillStyle = 'rgba(3,5,12,.55)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.font = '900 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText('⏸ 일시정지', VW / 2, VH / 2);
      }
    }

    /* ---------- party 입력 ---------- */
    function pPointerDown(e) {
      var pt = toGame(e);
      for (var i = 0; i < PT.n; i++) {
        var fb = PT_FIRE[i];
        if (Math.hypot(pt.x - fb.x, pt.y - fb.y) < 30) {
          pFireIds[i] = e.pointerId;
          pSticks[i].fire = true;
          e.preventDefault();
          return;
        }
      }
      for (var k = 0; k < PT.n; k++) {
        var b = PT_STICK[k];
        if (Math.hypot(pt.x - b.x, pt.y - b.y) < 52) {
          var st = pSticks[k];
          st.active = true; st.id = e.pointerId; st.bx = b.x; st.by = b.y;
          st.dx = (pt.x - b.x) / 46; st.dy = (pt.y - b.y) / 46;
          e.preventDefault();
          return;
        }
      }
    }
    function pPointerMove(e) {
      for (var i = 0; i < 4; i++) {
        var st = pSticks[i];
        if (st.active && st.id === e.pointerId) {
          var pt = toGame(e);
          var dx = (pt.x - st.bx) / 46, dy = (pt.y - st.by) / 46;
          var m = Math.hypot(dx, dy);
          if (m > 1) { dx /= m; dy /= m; }
          st.dx = dx; st.dy = dy;
          e.preventDefault();
          return;
        }
      }
    }
    function pPointerEnd(e) {
      for (var i = 0; i < 4; i++) {
        var st = pSticks[i];
        if (st.active && st.id === e.pointerId) { st.active = false; st.id = null; st.dx = 0; st.dy = 0; }
        if (pFireIds[i] === e.pointerId) { pFireIds[i] = null; st.fire = false; }
      }
    }

    /* ---------------- 메인 루프 ---------------- */
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      var dt = Math.min(0.05, (ts - lastT) / 1000 || 0.016);
      lastT = ts;
      G.t += dt;
      if (PT.on) {
        if (!isPaused()) {
          pStep(dt);
          var pf;
          for (pf = floats.length - 1; pf >= 0; pf--) {
            floats[pf].t += dt;
            floats[pf].y -= 34 * dt;
            if (floats[pf].t > floats[pf].ttl) floats.splice(pf, 1);
          }
          var pb;
          for (pb = 0; pb < bullets.length; pb++) {
            for (var ptr = 0; ptr < bullets[pb].trail.length; ptr++) bullets[pb].trail[ptr].t += dt;
          }
          if (particles) { try { particles.update(dt); } catch (e) { } }
          if (shaker) { try { shaker.update(dt); } catch (e) { } }
        }
        renderParty();
        return;
      }
      if (!isPaused()) {
        if (G.phase === 'intro') {
          G.introT -= dt;
          if (G.introT <= 0) {
            G.phase = 'play';
            banner('GO!', '');
            sfx('count');
          }
        } else if (G.phase === 'roundEnd') {
          G.roundEndT -= dt;
          if (G.roundEndT <= 0) {
            if (G.pendingMatchEnd) endMatch();
            else startRound(G.nextRound);
          }
        } else if (G.phase === 'play') {
          stepTank(tankP, 'p1', dt);
          stepTank(tankA, 'p2', dt);
          resolveTankTank();
          stepBullets(dt);
          stepPowerups(dt);
          // 라운드 타이머 (phase가 play에서 바뀌었을 수 있으니 체크)
          if (G.phase === 'play') {
            G.roundT -= dt;
            if (G.roundT <= 0) {
              G.roundT = 0;
              if (tankP.hp > tankA.hp) endRound('p1');
              else if (tankA.hp > tankP.hp) endRound('p2');
              else endRound(null);
            }
          }
          // 파워업 생성 타이머 (결정은 타이머 만료 순간 1회만)
          if (G.phase === 'play') {
            G.powerT -= dt;
            if (G.powerT <= 0) {
              G.powerT = POWERUP_EVERY;
              spawnPowerup();
            }
          }
          // FEVER 타이머
          if (G.feverP) {
            G.feverPt -= dt;
            if (G.feverPt <= 0) endFever('p1');
          }
          if (G.feverA) {
            G.feverAt -= dt;
            if (G.feverAt <= 0) endFever('p2');
          }
          updateHud();
        }
        if (G.hintT < 6) {
          G.hintT += dt;
          if (G.hintT >= 6) elHint.classList.add('is-fade');
        }
        var f;
        for (f = floats.length - 1; f >= 0; f--) {
          floats[f].t += dt;
          floats[f].y -= 34 * dt;
          if (floats[f].t > floats[f].ttl) floats.splice(f, 1);
        }
        var b, tr;
        for (b = 0; b < bullets.length; b++) {
          for (tr = 0; tr < bullets[b].trail.length; tr++) bullets[b].trail[tr].t += dt;
        }
        if (particles) { try { particles.update(dt); } catch (e) {} }
        if (shaker) { try { shaker.update(dt); } catch (e) {} }
      }
      render();
    }

    /* ---------------- 렌더링 ---------------- */
    function drawArena() {
      // 배경
      var g = ctx.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#0a1030');
      g.addColorStop(0.5, '#0d1a3a');
      g.addColorStop(1, '#0a1030');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, VH);
      // 배경 별
      var s;
      for (s = 0; s < bgStars.length; s++) {
        var st = bgStars[s];
        ctx.globalAlpha = st.a * (0.6 + 0.4 * Math.sin(G.t * st.sp + st.tw));
        ctx.fillStyle = '#bfe9ff';
        ctx.fillRect(st.x, st.y, st.sz, st.sz);
      }
      ctx.globalAlpha = 1;
      // 아레나 바닥
      ctx.fillStyle = '#0e1a2e';
      ctx.fillRect(ARENA.l - 12, ARENA.top - 12, ARENA.r - ARENA.l + 24, ARENA.bot - ARENA.top + 24);
      ctx.fillStyle = '#101f38';
      ctx.fillRect(ARENA.l, ARENA.top, ARENA.r - ARENA.l, ARENA.bot - ARENA.top);
      // 격자
      ctx.strokeStyle = 'rgba(255,255,255,.045)';
      ctx.lineWidth = 1;
      var gx, gy;
      for (gx = ARENA.l + 40; gx < ARENA.r; gx += 40) {
        ctx.beginPath(); ctx.moveTo(gx, ARENA.top); ctx.lineTo(gx, ARENA.bot); ctx.stroke();
      }
      for (gy = ARENA.top + 40; gy < ARENA.bot; gy += 40) {
        ctx.beginPath(); ctx.moveTo(ARENA.l, gy); ctx.lineTo(ARENA.r, gy); ctx.stroke();
      }
      // 중앙 마크
      ctx.strokeStyle = 'rgba(34,230,255,.25)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(CX, CY, 30, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(CX - 8, CY); ctx.lineTo(CX + 8, CY); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(CX, CY - 8); ctx.lineTo(CX, CY + 8); ctx.stroke();
      // 스폰 존 표시
      ctx.strokeStyle = 'rgba(34,230,255,.35)';
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(48, 612, 44, 44);
      ctx.strokeStyle = 'rgba(255,79,216,.35)';
      ctx.strokeRect(388, 112, 44, 44);
      ctx.setLineDash([]);
    }
    function drawWalls() {
      var w, rc;
      for (w = 0; w < walls.length; w++) {
        rc = walls[w];
        if (rc.type === 'steel') {
          ctx.fillStyle = '#33507a';
          ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
          ctx.fillStyle = '#4a6da3';
          ctx.fillRect(rc.x, rc.y, rc.w, Math.min(3, rc.h));
          ctx.strokeStyle = 'rgba(34,230,255,.55)';
          ctx.lineWidth = 1;
          ctx.strokeRect(rc.x + 0.5, rc.y + 0.5, rc.w - 1, rc.h - 1);
          // 리벳
          ctx.fillStyle = 'rgba(255,255,255,.5)';
          var rx, ry;
          for (rx = rc.x + 7; rx < rc.x + rc.w - 3; rx += 16) {
            for (ry = rc.y + 6; ry < rc.y + rc.h - 3; ry += 14) {
              ctx.beginPath(); ctx.arc(rx, ry, 1.6, 0, TAU); ctx.fill();
            }
          }
        } else {
          ctx.fillStyle = '#b3541e';
          ctx.fillRect(rc.x, rc.y, rc.w, rc.h);
          ctx.fillStyle = '#d2691e';
          ctx.fillRect(rc.x, rc.y, rc.w, 4);
          ctx.strokeStyle = 'rgba(0,0,0,.4)';
          ctx.lineWidth = 1;
          var bx, by;
          for (by = rc.y + 10; by < rc.y + rc.h; by += 10) {
            ctx.beginPath(); ctx.moveTo(rc.x, by); ctx.lineTo(rc.x + rc.w, by); ctx.stroke();
          }
          for (bx = rc.x + 10; bx < rc.x + rc.w; bx += 20) {
            ctx.beginPath(); ctx.moveTo(bx, rc.y); ctx.lineTo(bx, rc.y + 10); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(bx + 10, rc.y + 10); ctx.lineTo(bx + 10, rc.y + 20); ctx.stroke();
          }
          ctx.strokeStyle = 'rgba(255,122,60,.7)';
          ctx.strokeRect(rc.x + 0.5, rc.y + 0.5, rc.w - 1, rc.h - 1);
        }
      }
    }
    function drawPowerups() {
      var p, pu, meta, bob;
      for (p = 0; p < powerups.length; p++) {
        pu = powerups[p];
        meta = POWERUP_META[pu.type];
        bob = Math.sin(G.t * 4 + p * 1.7) * 3;
        // 글로우 링
        var glow = ctx.createRadialGradient(pu.x, pu.y + bob, 2, pu.x, pu.y + bob, 26);
        glow.addColorStop(0, meta.col);
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(pu.x, pu.y + bob, 26, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(6,10,20,.85)';
        ctx.beginPath(); ctx.arc(pu.x, pu.y + bob, 15, 0, TAU); ctx.fill();
        ctx.strokeStyle = meta.col;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pu.x, pu.y + bob, 15, 0, TAU); ctx.stroke();
        ctx.font = '15px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta.ico, pu.x, pu.y + bob + 1);
        ctx.textBaseline = 'alphabetic';
      }
    }
    function drawTank(t, who) {
      var fever = (who === 'p1') ? G.feverP : G.feverA;
      // 무적 깜빡임
      if (t.invulnT > 0 && Math.floor(G.t * 12) % 2 === 0) return;
      ctx.save();
      ctx.translate(t.x, t.y);
      // 그림자
      ctx.fillStyle = 'rgba(0,0,0,.4)';
      ctx.beginPath(); ctx.ellipse(2, 4, TANK_R + 2, (TANK_R + 2) * 0.8, 0, 0, TAU); ctx.fill();
      if (fever) {
        ctx.strokeStyle = 'hsla(' + ((G.t * 180) % 360) + ',100%,60%,.9)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, TANK_R + 6, 0, TAU); ctx.stroke();
      }
      if (t.shield) {
        ctx.strokeStyle = 'rgba(125,255,106,.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(0, 0, TANK_R + 4 + Math.sin(G.t * 5) * 1.5, 0, TAU); ctx.stroke();
      }
      ctx.rotate(t.ang);
      // 궤도 (양쪽)
      ctx.fillStyle = '#1a2233';
      ctx.fillRect(-TANK_R + 2, -TANK_R - 1, TANK_R * 2 - 4, 7);
      ctx.fillRect(-TANK_R + 2, TANK_R - 6, TANK_R * 2 - 4, 7);
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      var tr;
      for (tr = -TANK_R + 4; tr < TANK_R - 2; tr += 7) {
        ctx.fillRect(tr, -TANK_R - 1, 3, 7);
        ctx.fillRect(tr, TANK_R - 6, 3, 7);
      }
      // 차체
      ctx.fillStyle = t.col;
      ctx.beginPath();
      ctx.arc(0, 0, TANK_R - 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = t.dark;
      ctx.globalAlpha = 0.35;
      ctx.beginPath(); ctx.arc(0, 0, TANK_R - 4, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, TANK_R - 4, 0, TAU); ctx.stroke();
      // 포신
      ctx.fillStyle = '#e8f6ff';
      ctx.fillRect(TANK_R - 8, -3.5, 18, 7);
      ctx.fillStyle = t.col;
      ctx.fillRect(TANK_R + 6, -5, 5, 10);
      // 포탑
      ctx.fillStyle = t.dark;
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(2, -2, 2.4, 0, TAU); ctx.fill();
      ctx.restore();
      // 피격 플래시
      if (t.flashT > 0) {
        ctx.globalAlpha = Math.min(0.7, t.flashT * 2);
        ctx.fillStyle = '#ff3b30';
        ctx.beginPath(); ctx.arc(t.x, t.y, TANK_R + 2, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // 이름 + HP 핍
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.fillText(t.name, t.x, t.y - TANK_R - 14);
      var hp;
      for (hp = 0; hp < HP_MAX; hp++) {
        ctx.fillStyle = (hp < t.hp) ? '#ff6b6b' : 'rgba(255,255,255,.22)';
        ctx.beginPath(); ctx.arc(t.x - 12 + hp * 12, t.y - TANK_R - 6, 3.4, 0, TAU); ctx.fill();
      }
      // 파워업 남은 시간 표시
      var eff = [];
      if (t.rapidT > 0) eff.push('⚡' + Math.ceil(t.rapidT));
      if (t.speedT > 0) eff.push('💨' + Math.ceil(t.speedT));
      if (t.bigT > 0) eff.push('💥' + Math.ceil(t.bigT));
      if (eff.length) {
        ctx.font = 'bold 10px sans-serif';
        ctx.fillStyle = '#ffd166';
        ctx.fillText(eff.join(' '), t.x, t.y + TANK_R + 14);
      }
    }
    function drawBullets() {
      var i, b, tr, tp;
      for (i = 0; i < bullets.length; i++) {
        b = bullets[i];
        for (tr = 0; tr < b.trail.length; tr++) {
          tp = b.trail[tr];
          ctx.globalAlpha = (tr / b.trail.length) * 0.35;
          ctx.fillStyle = b.owner === 'p1' ? '#22e6ff' : '#ff4fd8';
          ctx.beginPath(); ctx.arc(tp.x, tp.y, BULLET_R * 0.8, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
        var r = b.big ? BULLET_R + 3 : BULLET_R;
        var glow = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, r + 9);
        var col = b.owner === 'p1' ? '34,230,255' : '255,79,216';
        glow.addColorStop(0, 'rgba(' + col + ',.95)');
        glow.addColorStop(1, 'rgba(' + col + ',0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(b.x, b.y, r + 9, 0, TAU); ctx.fill();
        ctx.fillStyle = b.big ? '#ffd23f' : '#fff';
        ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = b.owner === 'p1' ? '#22e6ff' : '#ff4fd8';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, TAU); ctx.stroke();
      }
    }
    function drawControls() {
      // 컨트롤 존 구분선
      ctx.strokeStyle = 'rgba(34,230,255,.25)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, CTRL_TOP); ctx.lineTo(VW, CTRL_TOP); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.28)';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('P1 컨트롤', STICK1.x, CTRL_TOP + 12);
      ctx.fillText('P2 컨트롤', STICK2.x, CTRL_TOP + 12);
      drawStick(STICK1, sticks.p1, '#22e6ff', 'P1');
      drawStick(STICK2, sticks.p2, '#ff4fd8', 'P2');
      drawFireBtn(FIRE1, fireBtns.p1.id != null, '#ff9d00', '발사');
      drawFireBtn(FIRE2, fireBtns.p2.id != null, '#ff9d00', '발사');
    }
    function drawStick(base, st, col, label) {
      ctx.fillStyle = 'rgba(255,255,255,.06)';
      ctx.beginPath(); ctx.arc(base.x, base.y, base.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(base.x, base.y, base.r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
      var kx = base.x + st.dx * (base.r - 14);
      var ky = base.y + st.dy * (base.r - 14);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(kx, ky, 15, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(kx, ky, 15, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, base.x, base.y + base.r + 12);
    }
    function drawFireBtn(btn, pressed, col, label) {
      ctx.fillStyle = pressed ? col : 'rgba(255,157,0,.25)';
      ctx.beginPath(); ctx.arc(btn.x, btn.y, btn.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(btn.x, btn.y, btn.r, 0, TAU); ctx.stroke();
      ctx.fillStyle = pressed ? '#1a0316' : '#ffd166';
      ctx.font = '900 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, btn.x, btn.y + 4);
    }
    function render() {
      // v3.9 검수 교훈 1: 매 프레임 가상 480×854 → 실제 비트맵 스케일 적용
      ctx.setTransform(cv.width / VW, 0, 0, cv.height / VH, 0, 0);
      if (shaker) { try { var s = shaker.get(); ctx.translate(s.x, s.y); } catch (e) {} }
      drawArena();
      drawWalls();
      drawPowerups();
      drawTank(tankP, 'p1');
      drawTank(tankA, 'p2');
      drawBullets();
      if (particles) { try { particles.draw(ctx); } catch (e) {} }
      // 떠오르는 점수
      ctx.textAlign = 'center';
      var f;
      for (f = 0; f < floats.length; f++) {
        var fl = floats[f];
        ctx.globalAlpha = Math.max(0, 1 - fl.t / fl.ttl);
        ctx.font = 'bold 17px sans-serif';
        ctx.fillStyle = fl.col;
        ctx.fillText(fl.txt, fl.x, fl.y);
      }
      ctx.globalAlpha = 1;
      // FEVER 테두리
      if (G.feverP || G.feverA) {
        ctx.strokeStyle = 'hsla(' + ((G.t * 180) % 360) + ',100%,60%,.8)';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, VW - 8, VH - 8);
        ctx.font = '900 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd23f';
        var ftxt = '🔥 FEVER TIME ';
        if (G.feverP) ftxt += 'P1 ' + Math.ceil(G.feverPt) + '초 ';
        if (G.feverA) ftxt += 'P2 ' + Math.ceil(G.feverAt) + '초';
        ctx.fillText(ftxt, VW / 2, 40);
      }
      // 라운드 인트로 카운트다운
      if (G.phase === 'intro' && !G.paused) {
        ctx.font = '900 44px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.shadowColor = 'rgba(34,230,255,.9)';
        ctx.shadowBlur = 18;
        ctx.fillText(G.introT > 0.8 ? 'ROUND ' + G.round : 'GO!', VW / 2, VH / 2 - 60);
        ctx.shadowBlur = 0;
      }
      // 일시정지 표시
      if (isPaused()) {
        ctx.fillStyle = 'rgba(3,5,12,.55)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.font = '900 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText('⏸ 일시정지', VW / 2, VH / 2);
      }
      drawControls();
    }

    /* ---------------- 연결 / 시작 / 정리 ---------------- */
    function pWrapDown(e) { if (PT.on) { pPointerDown(e); return; } onPointerDown(e); }
    function pWrapMove(e) { if (PT.on) { pPointerMove(e); return; } onPointerMove(e); }
    function pWrapUp(e) { if (PT.on) { pPointerEnd(e); return; } onPointerEnd(e); }
    cv.addEventListener('pointerdown', pWrapDown);
    window.addEventListener('pointermove', pWrapMove);
    window.addEventListener('pointerup', pWrapUp);
    window.addEventListener('pointercancel', pWrapUp);
    root.querySelector('#tbStart').addEventListener('click', onStartClick);
    elPause.addEventListener('click', onPauseClick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);
    buildWalls();
    layout();
    updateHud();
    lastT = performance.now();
    raf = requestAnimationFrame(loop);

    if (api && typeof api.setPauseHandler === 'function') {
      api.setPauseHandler(function (v) {
        if (v && !G.paused && G.phase !== 'ready' && G.phase !== 'over') togglePause();
        else if (!v && G.paused) togglePause();
      });
    }

    /* v4.9 · 포털에서 2~4인으로 들어오면 바로 한 화면 동시 배틀 */
    if (api && api.multiPlayers >= 2) {
      pStart(api.multiPlayers);
    }

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        clearAllTimers();
        cv.removeEventListener('pointerdown', pWrapDown);
        window.removeEventListener('pointermove', pWrapMove);
        window.removeEventListener('pointerup', pWrapUp);
        window.removeEventListener('pointercancel', pWrapUp);
        var st = root.querySelector('#tbStart');
        if (st) st.removeEventListener('click', onStartClick);
        elPause.removeEventListener('click', onPauseClick);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
        if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      },
      pause: function () { if (!G.paused && G.phase !== 'ready' && G.phase !== 'over') togglePause(); },
      resume: function () { if (G.paused && G.phase !== 'over') togglePause(); },
      restart: function () {
        var ov = frameEl.querySelector('.gm-overlay');
        if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
        G.paused = false;
        if (elPause) elPause.textContent = '⏸';
        startMatch();
      },
      resize: function () { layout(); },
      __qa: !window.__GL_QA ? undefined : {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, round: G.round,
            roundsP: G.roundsP, roundsA: G.roundsA,
            score: G.score, hitsP: G.hitsP, hitsA: G.hitsA,
            streakP: G.streakP, streakA: G.streakA,
            feverP: G.feverP, feverPt: +G.feverPt.toFixed(1),
            feverA: G.feverA, feverAt: +G.feverAt.toFixed(1),
            roundT: +G.roundT.toFixed(1),
            hpP: tankP.hp, hpA: tankA.hp,
            bullets: bullets.length,
            walls: walls.length,
            bricks: walls.filter(function (w) { return w.type === 'brick'; }).length,
            powerups: powerups.length,
            tankP: { x: Math.round(tankP.x), y: Math.round(tankP.y), ang: +tankP.ang.toFixed(2), shield: tankP.shield, rapidT: +tankP.rapidT.toFixed(1), speedT: +tankP.speedT.toFixed(1), bigT: +tankP.bigT.toFixed(1), invulnT: +tankP.invulnT.toFixed(2) },
            tankA: { x: Math.round(tankA.x), y: Math.round(tankA.y), ang: +tankA.ang.toFixed(2), shield: tankA.shield, rapidT: +tankA.rapidT.toFixed(1), speedT: +tankA.speedT.toFixed(1), bigT: +tankA.bigT.toFixed(1), invulnT: +tankA.invulnT.toFixed(2) },
            coinsGiven: G.coinsGiven,
            best: api.getBest(),
            size: { cssW: cssW, cssH: cssH, VW: VW, VH: VH, scale: +scale.toFixed(3) },
            readyVisible: !elReady.hidden,
            overlay: !!frameEl.querySelector('.gm-overlay'),
            timers: timers.length,
            stickP: { active: sticks.p1.active, dx: +sticks.p1.dx.toFixed(2), dy: +sticks.p1.dy.toFixed(2) },
            stickA: { active: sticks.p2.active, dx: +sticks.p2.dx.toFixed(2), dy: +sticks.p2.dy.toFixed(2) }
          };
        },
        start: function () { if (G.phase === 'ready') onStartClick(); },
        act: function (o) {
          o = o || {};
          if (o.keys) { var k; for (k in o.keys) keys[k] = o.keys[k]; }
          if (o.moveP) { tankP.tx = o.moveP.x; tankP.ty = o.moveP.y; }
          if (o.moveA) { tankA.tx = o.moveA.x; tankA.ty = o.moveA.y; }
          if (o.fireP) fireBullet(tankP, 'p1');
          if (o.fireA) fireBullet(tankA, 'p2');
          if (o.holdFireP != null) tankP.fireHeld = !!o.holdFireP;
          if (o.holdFireA != null) tankA.fireHeld = !!o.holdFireA;
          if (o.pause != null && o.pause !== G.paused) togglePause();
        },
        setTank: function (who, o) {
          var t = (who === 'p1') ? tankP : tankA;
          if (!o) return;
          if (o.x != null) t.x = o.x;
          if (o.y != null) t.y = o.y;
          if (o.ang != null) t.ang = o.ang;
          if (o.hp != null) t.hp = o.hp;
          if (o.shield != null) t.shield = o.shield;
          if (o.invulnT != null) t.invulnT = o.invulnT;
          if (o.tx != null) t.tx = o.tx;
          if (o.ty != null) t.ty = o.ty;
        },
        setBullet: function (o) {
          if (!o) return;
          bullets.push({
            x: o.x || 240, y: o.y || 388,
            vx: o.vx || 0, vy: o.vy || 0,
            owner: o.owner || 'p1', bounces: o.bounces || 0,
            big: !!o.big, fever: !!o.fever, trail: []
          });
        },
        clearBullets: function () { bullets = []; },
        setScore: function (o) {
          if (!o) return;
          if (o.roundsP != null) G.roundsP = o.roundsP;
          if (o.roundsA != null) G.roundsA = o.roundsA;
          if (o.round != null) G.round = o.round;
          if (o.streakP != null) G.streakP = o.streakP;
          if (o.streakA != null) G.streakA = o.streakA;
          if (o.score != null) G.score = o.score;
          if (o.roundT != null) G.roundT = o.roundT;
          if (o.phase != null) G.phase = o.phase;
          updateHud();
        },
        endRound: endRound,
        startFever: startFever,
        spawnPowerup: spawnPowerup,
        party: function () {
          return {
            on: PT.on, n: PT.n, phase: PT.phase, round: PT.round, over: PT.over,
            wins: PT.wins.slice(), hits: PT.hits.slice(), lastWinner: PT.lastWinner,
            roundT: +PT.roundT.toFixed(1),
            tanks: PT.tanks.map(function (t) {
              return { i: t.i, x: Math.round(t.x), y: Math.round(t.y), hp: t.hp, dead: t.dead, shield: t.shield };
            })
          };
        },
        pStart: function (n) { pStart(n || 4); return PT.n; },
        pTick: function (sec) {
          var steps = Math.max(1, Math.ceil((sec || 0.016) / 0.016));
          for (var i = 0; i < steps; i++) pStep((sec || 0.016) / steps);
        },
        pPlace: function (i, x, y) {
          var t = PT.tanks[i];
          if (!t) return false;
          t.x = x; t.y = y;
          return true;
        },
        pShoot: function (i) { var t = PT.tanks[i]; if (!t) return false; pFire(t); return true; },
        pAim: function (i, ang) { var t = PT.tanks[i]; if (!t) return false; t.ang = ang; return true; },
        pKey: function (code, down) { keys[code] = !!down; return true; },
        pNextRound: function () { if (PT.phase === 'roundEnd') { PT.roundEndT = 0; pAfterRound(); } return PT.phase; },
        walls: function () { return walls.map(function (w) { return { x: w.x, y: w.y, w: w.w, h: w.h, type: w.type }; }); },
        bullets: function () { return bullets.map(function (b) { return { x: Math.round(b.x), y: Math.round(b.y), vx: Math.round(b.vx), vy: Math.round(b.vy), owner: b.owner, bounces: b.bounces, big: b.big }; }); }
      }
    };
  }

  /* ============================================================
     미리보기 (포털 카드용 애니메이션 — (ctx, w, h, t) 순서)
     ============================================================ */
  function preview(ctx, w, h, t) {
    ctx.fillStyle = '#0a1030';
    ctx.fillRect(0, 0, w, h);
    // 미니 아레나
    ctx.fillStyle = '#101f38';
    ctx.fillRect(w * 0.06, h * 0.05, w * 0.88, h * 0.78);
    ctx.strokeStyle = 'rgba(34,230,255,.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w * 0.06, h * 0.05, w * 0.88, h * 0.78);
    // 미니 벽돌
    ctx.fillStyle = '#b3541e';
    ctx.fillRect(w * 0.42, h * 0.3, w * 0.16, h * 0.03);
    ctx.fillRect(w * 0.2, h * 0.55, w * 0.1, h * 0.12);
    ctx.fillRect(w * 0.7, h * 0.55, w * 0.1, h * 0.12);
    ctx.fillStyle = '#33507a';
    ctx.fillRect(w * 0.3, h * 0.18, w * 0.14, h * 0.025);
    ctx.fillRect(w * 0.56, h * 0.62, w * 0.14, h * 0.025);
    // 탱크 2대 (좌우로 움직임)
    var px = w * 0.5 + Math.sin(t / 600) * w * 0.28;
    var ax = w * 0.5 + Math.sin(t / 600 + Math.PI) * w * 0.28;
    var py = h * 0.72 + Math.cos(t / 800) * h * 0.05;
    var ay = h * 0.16 + Math.cos(t / 800 + Math.PI) * h * 0.05;
    ctx.fillStyle = '#22e6ff';
    ctx.beginPath(); ctx.arc(px, py, w * 0.05, 0, TAU); ctx.fill();
    ctx.fillStyle = '#0a6d8f';
    ctx.beginPath(); ctx.arc(px, py, w * 0.028, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff4fd8';
    ctx.beginPath(); ctx.arc(ax, ay, w * 0.05, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a2a72';
    ctx.beginPath(); ctx.arc(ax, ay, w * 0.028, 0, TAU); ctx.fill();
    // 포탄: 두 탱크 사이를 왕복 (튕김 표현)
    var a = t / 500;
    var bx = w * 0.5 + Math.sin(a) * w * 0.3;
    var by = h * 0.44 + Math.sin(a * 2) * h * 0.22;
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.arc(bx, by, w * 0.045, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(bx, by, w * 0.028, 0, TAU); ctx.fill();
    // 하단 라벨
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.font = 'bold ' + Math.round(h * 0.045) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('2P TANK BATTLE', w / 2, h * 0.92);
    // 비네트
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'tank-battle',
    name: '2인 탱크 대전',
    title: '2인 탱크 대전',
    icon: '🛡️',
    genre: '2인 파티',
    badge: '2인 파티 · 대전',
    accent: '#22e6ff',
    desc: '2인 같은 화면 탱크 대전! P1은 WASD+Space, P2는 방향키+Enter — 벽돌을 부수고 포탄을 튕겨 상대 탱크를 맞혀라. 먼저 5라운드 승리, 파워업 4종, 매치 포인트면 FEVER TIME!',
    keywords: '탱크 대전 2인 파티 배틀 포탄 리코셰 tank battle 2player party versus',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
