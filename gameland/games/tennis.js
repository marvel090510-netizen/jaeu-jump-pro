/* ============================================================
   🎾 네온 테니스 그랜드슬램 — 아케이드 테니스 (GameLand 모듈 v1.0)
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지로 맞춤 → 모든 해상도 동일 손맛
   • 아래 코트(플레이어) ↔ 위 코트(AI 라이벌) 랠리 테니스
   • 조작: 드래그/터치로 이동 + 탭으로 스윙, 키보드 ←→↑↓ 이동 · Space 스윙
     · 공이 높게 뜨면 스매시, ↑ 누른 채 스윙 = 로브, ↓ 누른 채 스윙 = 드롭샷
   • 실제 테니스 스코어: 15/30/40/듀스/어드밴티지, 먼저 3게임 따면 매치 승리
   • 콤보 배수 최대 ×3.0, 3연속 랠리 승리 → FEVER TIME 10초 (점수 2배)
   • AI 난이도 상승: 게임이 진행될수록 AI 속도·정확도 상승, 공 속도 상승
   • CSS는 파일 안에서 <style>로 직접 주입 → 포털 style.css 수정 불필요
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var TAU = Math.PI * 2;
  var GRAV_Z = 980;                  // 공 높이(z) 중력 px/s^2
  var NET_Y = 427;                   // 네트 y (화면 정중앙)
  var NET_H = 34;                    // 네트 높이 (z 기준)
  var COURT = { l: 36, r: 444, top: 64, bot: 790 }; // 코트 외곽선
  var SERVE_BOX_TOP = 232, SERVE_BOX_BOT = 392;    // 상대 서브 박스 (y 범위)
  var PLAYER_Y_MIN = 560, PLAYER_Y_MAX = 812;
  var AI_Y_MIN = 42, AI_Y_MAX = 300;
  var REACH = 78;                    // 스윙 판정 반경
  var SWING_CD = 0.26;               // 스윙 쿨다운(초)
  var GAMES_TO_WIN = 3;              // 먼저 3게임 = 매치 승리
  var FEVER_COMBO = 3;               // 3연속 랠리 승리 → FEVER
  var FEVER_DUR = 10;                // FEVER 지속 시간(초)
  var PTS = ['0', '15', '30', '40'];

  var CSS =
    '[hidden]{display:none!important}' +
    '.tn-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px) 8px}' +
    '.tn-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}' +
    '.tn-frame{position:relative;display:block;margin:0 auto;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px rgba(34,230,255,.18),0 26px 64px -34px #000}' +
    '.tn-canvas{display:block;border-radius:18px;touch-action:none;background:#05070f}' +
    '.tn-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;pointer-events:none;z-index:3}' +
    '.tn-hud-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
    '.tn-hud .gm-pill{background:rgba(6,10,20,.84);border-color:rgba(34,230,255,.25);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
    '.tn-score{font-weight:900;color:#dffaff}' +
    '.tn-games{color:#ffd166;border-color:rgba(255,209,102,.42)}' +
    '.tn-combo{color:#ff9de2;border-color:rgba(255,157,226,.55)}' +
    '.tn-combo.is-hot{box-shadow:0 0 10px rgba(255,157,226,.35)}' +
    '.tn-fever{color:#fff;background:linear-gradient(90deg,#ff4fd8,#ff9d00);border-color:rgba(255,255,255,.5)}' +
    '.tn-best{color:#9df3ff}' +
    '.tn-pause{pointer-events:auto;cursor:pointer;min-width:30px;text-align:center}' +
    '.tn-banner{position:absolute;top:20%;left:0;right:0;text-align:center;font-size:24px;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(34,230,255,.9),0 2px 0 rgba(0,0,0,.4);opacity:0;pointer-events:none;z-index:4;letter-spacing:.5px}' +
    '.tn-banner.show{animation:tnBanner 1s ease-out}' +
    '@keyframes tnBanner{0%{opacity:0;transform:scale(.7)}18%{opacity:1;transform:scale(1.06)}32%{transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:scale(1)}}' +
    '.tn-banner-sub{position:absolute;top:calc(20% + 34px);left:0;right:0;text-align:center;font-size:13px;font-weight:700;color:#ffd166;text-shadow:0 0 10px rgba(255,209,102,.8);opacity:0;pointer-events:none;z-index:4}' +
    '.tn-banner-sub.show{animation:tnBanner 1s ease-out}' +
    '.tn-feverbar{position:absolute;left:10px;right:10px;bottom:10px;height:8px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;z-index:3;pointer-events:none}' +
    '.tn-feverbar i{display:block;height:100%;width:0%;background:linear-gradient(90deg,#ff4fd8,#ffd23f,#22e6ff);border-radius:999px}' +
    '.tn-hint{position:absolute;left:0;right:0;bottom:26px;text-align:center;font-size:11px;color:rgba(223,234,255,.78);pointer-events:none;z-index:3;transition:opacity .6s;text-shadow:0 1px 2px rgba(0,0,0,.6)}' +
    '.tn-hint.is-fade{opacity:0}' +
    '.tn-ready{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.72);z-index:5;padding:14px}' +
    '.tn-ready-card{width:min(92%,340px);text-align:center;background:linear-gradient(180deg,rgba(10,16,34,.96),rgba(6,8,20,.96));border:1px solid rgba(34,230,255,.35);border-radius:18px;padding:18px 16px 16px;box-shadow:0 18px 44px -18px #000}' +
    '.tn-ready-ico{font-size:34px;display:block;margin-bottom:6px}' +
    '.tn-ready-card h4{margin:0 0 8px;font-size:19px;color:#fff}' +
    '.tn-ready-card h4 em{display:block;font-size:10px;font-style:normal;letter-spacing:3px;color:#22e6ff;margin-top:3px}' +
    '.tn-ready-card p{margin:0 0 10px;font-size:12px;line-height:1.65;color:#c6d4ee}' +
    '.tn-ready-card p b{color:#fff}' +
    '.tn-ready-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}' +
    '.tn-ready-keys span{font-size:10.5px;color:#9df3ff;background:rgba(34,230,255,.1);border:1px solid rgba(34,230,255,.25);border-radius:999px;padding:3px 8px}' +
    '.tn-start{width:100%}' +
    '.tn-flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.5),rgba(255,255,255,0) 65%);opacity:0;pointer-events:none;z-index:4}' +
    '.tn-flash.is-on{animation:tnFlash .28s ease-out}' +
    '@keyframes tnFlash{0%{opacity:1}100%{opacity:0}}' +
    '.tn-tips{margin:0;font-size:10.5px;color:#8fa1c2;text-align:center}';

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    root.innerHTML =
      '<div class="tn-wrap">' +
        '<div class="tn-stage" id="tnStage">' +
          '<div class="tn-frame" id="tnFrame">' +
            '<canvas class="tn-canvas" id="tnCanvas" aria-label="네온 테니스 그랜드슬램"></canvas>' +
            '<div class="tn-hud">' +
              '<div class="tn-hud-col">' +
                '<span class="gm-pill tn-score" id="tnScore">0 - 0</span>' +
                '<span class="gm-pill tn-games" id="tnGames">게임 0 - 0</span>' +
                '<span class="gm-pill tn-combo" id="tnCombo">COMBO ×1.0</span>' +
              '</div>' +
              '<div class="tn-hud-col">' +
                '<span class="gm-pill tn-best" id="tnBest">BEST 0</span>' +
                '<button class="gm-pill tn-pause" id="tnPause" type="button" aria-label="일시정지">⏸</button>' +
              '</div>' +
            '</div>' +
            '<div class="tn-banner" id="tnBanner"></div>' +
            '<div class="tn-banner-sub" id="tnBannerSub"></div>' +
            '<div class="tn-feverbar" id="tnFeverBar" hidden><i id="tnFeverFill"></i></div>' +
            '<div class="tn-hint" id="tnHint">드래그로 이동 · 탭으로 스윙 · 공이 높으면 스매시!</div>' +
            '<div class="tn-ready" id="tnReady">' +
              '<div class="tn-ready-card">' +
                '<span class="tn-ready-ico">🎾</span>' +
                '<h4>네온 테니스 그랜드슬램<em>GRAND SLAM ARCADE</em></h4>' +
                '<p>날아오는 공을 <b>타이밍</b> 맞춰 쳐서 상대 코트에 떨어뜨리세요!<br>' +
                '공이 높게 뜨면 <b>스매시</b> · <b>↑+스윙</b>은 로브 · <b>↓+스윙</b>은 드롭샷<br>' +
                '포인트는 <b>15·30·40</b>, 먼저 <b>3게임</b> 따면 매치 승리!<br>' +
                '3연속 랠리 승리하면 <b>FEVER TIME</b> — 10초간 점수 2배!</p>' +
                '<div class="tn-ready-keys"><span>드래그 이동</span><span>탭 · Space 스윙</span><span>↑ 로브 · ↓ 드롭샷</span><span>콤보 최대 ×3.0</span></div>' +
                '<button class="gm-btn gm-btn-primary tn-start" id="tnStart" type="button">▶ 서브하고 시작하기</button>' +
              '</div>' +
            '</div>' +
            '<div class="tn-flash" id="tnFlash"></div>' +
          '</div>' +
        '</div>' +
        '<p class="tn-tips">퍼펙트 타이밍 +50 · 스매시 위너 +150 · 에이스 +200 · 게임 승리 +500 · 매치 승리 +1000</p>' +
      '</div>';

    var stageEl = root.querySelector('#tnStage');
    var frameEl = root.querySelector('#tnFrame');
    var cv = root.querySelector('#tnCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#tnScore');
    var elGames = root.querySelector('#tnGames');
    var elCombo = root.querySelector('#tnCombo');
    var elBest = root.querySelector('#tnBest');
    var elPause = root.querySelector('#tnPause');
    var elBanner = root.querySelector('#tnBanner');
    var elBannerSub = root.querySelector('#tnBannerSub');
    var elFeverBar = root.querySelector('#tnFeverBar');
    var elFeverFill = root.querySelector('#tnFeverFill');
    var elHint = root.querySelector('#tnHint');
    var elReady = root.querySelector('#tnReady');
    var elFlash = root.querySelector('#tnFlash');

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'ready',        // ready | serve | rally | point | over
      paused: false,
      t: 0,
      score: 0,              // 이번 매치 점수 (best용)
      combo: 0,              // 연속 랠리 승리 수
      mult: 1,               // 콤보 배수 (최대 3.0)
      fever: false, feverT: 0,
      ptsP: 0, ptsA: 0,      // 포인트 (0~3 = 0/15/30/40, 4 = 어드밴티지)
      gamesP: 0, gamesA: 0,
      deuce: false,
      rally: 0,              // 현재 랠리 타수
      maxRally: 0,
      serves: 0,
      aces: 0, smashes: 0,
      hintT: 0
    };
    var player = { x: VW / 2, y: 740, tx: VW / 2, ty: 740, swingT: 0, swingCd: 0, speed: 430, face: -1 };
    var ai = { x: VW / 2, y: 130, tx: VW / 2, ty: 130, swingT: 0, swingCd: 0, speed: 250, name: '⚡ 볼트', color: '#ff9d00' };
    var ball = { x: VW / 2, y: 700, z: 60, vx: 0, vy: 0, vz: 0, active: false, lastHit: null, bounces: 0, trail: [], spin: 0 };
    var floats = [];         // 떠오르는 점수 텍스트 {x,y,txt,col,t,ttl}
    var particles = null;
    var shaker = null;
    try { particles = new GL.fx.Particles(240); } catch (e) { particles = null; }
    try { shaker = new GL.fx.Shaker(); } catch (e) { shaker = null; }

    var dpr = 1, cssW = 0, cssH = 0, scale = 1;
    var alive = true, raf = 0, lastT = 0;
    var timers = [];         // later()로 건 모든 타이머 id (destroy에서 전부 정리)
    var keys = {};            // 눌린 키 집합
    var pointer = { down: false, x: VW / 2, y: 740, id: null };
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
        if (G.paused) { later(fn, 200); return; }  // 일시정지 중이면 해제될 때까지 재시도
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

    /* ---------------- 점수/콤보 ---------------- */
    function comboMult() {
      return 1 + Math.min(G.combo, 10) * 0.2;   // 최대 ×3.0 (0.2씩, |0 없음)
    }
    function addScore(base, x, y, label) {
      var pts = Math.round(base * G.mult * (G.fever ? 2 : 1));
      G.score += pts;
      floats.push({ x: x, y: y, txt: '+' + U.num(pts) + (label ? ' ' + label : ''), col: G.fever ? '#ffd23f' : '#9df3ff', t: 0, ttl: 1.1 });
      updateHud();
      return pts;
    }
    function updateHud() {
      var ptTxt;
      if (G.deuce) {
        ptTxt = (G.ptsP === 4) ? 'AD - 40' : (G.ptsA === 4) ? '40 - AD' : '듀스';
      } else {
        ptTxt = PTS[Math.min(3, G.ptsP)] + ' - ' + PTS[Math.min(3, G.ptsA)];
      }
      elScore.textContent = ptTxt;
      elGames.textContent = '게임 ' + G.gamesP + ' - ' + G.gamesA;
      G.mult = comboMult();
      elCombo.textContent = 'COMBO ×' + G.mult.toFixed(1) + (G.combo > 0 ? ' (' + G.combo + '연승)' : '');
      elCombo.classList.toggle('is-hot', G.combo >= 3);
      elBest.textContent = 'BEST ' + U.num(Math.max(api.getBest() || 0, G.score));
      if (G.fever) {
        elCombo.textContent = '🔥 FEVER ×' + (G.mult * 2).toFixed(1);
        elFeverBar.hidden = false;
        elFeverFill.style.width = Math.max(0, (G.feverT / FEVER_DUR) * 100) + '%';
      } else {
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
    function shake(amt) {
      if (!shaker) return;
      try { shaker.add(amt); } catch (e) {}
    }

    /* ---------------- FEVER TIME ---------------- */
    function startFever() {
      if (G.fever) { G.feverT = FEVER_DUR; return; }
      G.fever = true;
      G.feverT = FEVER_DUR;
      banner('🔥 FEVER TIME!', '10초간 점수 2배 · 스매시 강화');
      sfx('fever');
      burst(player.x, player.y - 20, 26, '#ff4fd8');
      updateHud();
    }
    function endFever() {
      G.fever = false;
      G.feverT = 0;
      updateHud();
    }

    /* ---------------- 서브 ---------------- */
    function resetPositions() {
      player.x = VW / 2; player.y = 740; player.tx = VW / 2; player.ty = 740;
      ai.x = VW / 2; ai.y = 130; ai.tx = VW / 2; ai.ty = 130;
      ball.trail = [];
    }
    function startServe() {
      resetPositions();
      G.phase = 'serve';
      G.rally = 0;
      ball.active = true;
      ball.lastHit = null;
      ball.bounces = 0;
      ball.x = player.x; ball.y = player.y - 46; ball.z = 64;
      ball.vx = 0; ball.vy = 0; ball.vz = 0;
      G.serves++;
      updateHud();
      elHint.textContent = '탭 또는 Space로 서브!';
      elHint.classList.remove('is-fade');
      G.hintT = 0;
    }
    function doServe() {
      if (G.phase !== 'serve' || G.paused) return;
      // 타이밍: 공이 머리 위(64) — 서브는 항상 일정한 품질로, 퍼펙트는 운이 아니라 위치로
      var targetX = U.clamp(VW / 2 + (Math.random() * 220 - 110), 70, 410);
      var targetY = SERVE_BOX_TOP + Math.random() * (SERVE_BOX_BOT - SERVE_BOX_TOP);
      var dist = Math.abs(targetX - player.x);
      var perfect = dist < 60;
      var speed = perfect ? 640 : 540;
      var flight = 0.62;
      ball.vx = (targetX - ball.x) / flight;
      ball.vy = (targetY - ball.y) / flight;
      ball.vz = perfect ? 300 : 380;
      ball.lastHit = 'player';
      ball.bounces = 0;
      G.phase = 'rally';
      G.rally = 1;
      sfx('hit');
      if (perfect) {
        banner('에이스 노리기!', '');
        // 퍼펙트 서브는 AI 리턴 확률을 낮춤 (serveAce 플래그)
        ball.serveAce = true;
      } else {
        ball.serveAce = false;
      }
      elHint.classList.add('is-fade');
    }

    /* ---------------- 공 물리 ---------------- */
    function ballInCourt(x, y, forPlayer) {
      // forPlayer=true → 플레이어 코트(y > NET_Y), false → 상대 코트
      if (x < COURT.l || x > COURT.r) return false;
      if (forPlayer) return y > NET_Y + 8 && y < COURT.bot;
      return y < NET_Y - 8 && y > COURT.top;
    }
    function stepBall(dt) {
      if (!ball.active) return;
      var prevY = ball.y, prevZ = ball.z;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;
      ball.vz -= GRAV_Z * dt;
      ball.spin += dt * 9;
      ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, t: 0 });
      if (ball.trail.length > 14) ball.trail.shift();
      var tr;
      for (tr = 0; tr < ball.trail.length; tr++) ball.trail[tr].t += dt;

      // 네트 통과 체크: 네트 평면을 지나는 순간 z가 네트 높이보다 낮으면 네트
      if ((prevY < NET_Y && ball.y >= NET_Y) || (prevY > NET_Y && ball.y <= NET_Y)) {
        var frac = (NET_Y - prevY) / (ball.y - prevY || 1);
        var zAtNet = prevZ + (ball.z - prevZ) * frac;
        if (zAtNet < NET_H) {
          netFault();
          return;
        }
      }
      // 좌우 벽(코트 밖으로 크게 벗어나면 그대로 둠 — 착지 판정에서 아웃 처리)
      // 착지: z가 0 아래로
      if (ball.z <= 0 && ball.vz < 0) {
        ball.z = 0;
        onBounce();
      }
    }
    function onBounce() {
      ball.bounces++;
      var receiverIsPlayer = (ball.lastHit === 'ai' || ball.lastHit === 'serve-ai');
      var inCourt = ballInCourt(ball.x, ball.y, receiverIsPlayer);
      if (ball.bounces === 1) {
        if (!inCourt) {
          // 아웃 — 친 쪽이 실점
          outPoint(ball.lastHit === 'player' ? 'ai' : 'player', '아웃!');
          return;
        }
        // 유효한 착지: 튀어오름 (받는 쪽이 칠 기회 1번)
        ball.vz = Math.abs(ball.vz) * 0.45 + 60;
        ball.vx *= 0.82;
        ball.vy *= 0.82;
        sfx('bounce');
        // AI 받는 차례면 지금(착지 순간) 리턴 성공 여부를 결정 — 프레임당 확률 체크 금지
        if (!receiverIsPlayer) aiDecideReturn();
        return;
      }
      // 두 번째 바운스 — 받는 쪽이 못 쳤음
      pointTo(ball.lastHit === 'player' ? 'player' : 'ai', '투 바운드!');
    }
    function netFault() {
      ball.active = false;
      var winner = ball.lastHit === 'player' ? 'ai' : 'player';
      pointTo(winner, '네트!');
      sfx('invalid');
    }
    function outPoint(winner, why) {
      ball.active = false;
      pointTo(winner, why);
    }

    /* ---------------- 플레이어 스윙 ---------------- */
    function playerSwing() {
      if (G.phase !== 'rally' || G.paused || !ball.active) return;
      if (player.swingCd > 0) return;
      player.swingCd = SWING_CD;
      player.swingT = 0.22;
      sfx('tap');
      var dx = ball.x - player.x, dy = ball.y - player.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var onMySide = ball.y > NET_Y - 6;
      if (!onMySide || dist > REACH || ball.z > 165 || ball.lastHit === 'player') {
        return; // 헛스윙 (공이 없거나 이미 내가 친 공) — 스매시 판정(108~165)보다 넓게 허용
      }
      hitBall('player', dist);
    }
    function hitBall(hitter, dist) {
      var isPlayer = (hitter === 'player');
      var me = isPlayer ? player : ai;
      var targetX, targetY, speed, arc, kind;
      var perfect = dist < 46 && ball.z > 8 && ball.z < 70;
      var up = isPlayer && (!!keys['ArrowUp'] || !!keys['KeyW']);
      var down = isPlayer && (!!keys['ArrowDown'] || !!keys['KeyS']);
      // 조준: 포인터 x(터치) 또는 방향키 — 없으면 상대 코트 빈 곳(상대 반대쪽)
      var oppX = isPlayer ? ai.x : player.x;
      if (isPlayer && pointer.down) {
        targetX = U.clamp(pointer.x, COURT.l + 24, COURT.r - 24);
      } else {
        targetX = U.clamp(oppX + (oppX < VW / 2 ? 130 : -130) + (Math.random() * 70 - 35), COURT.l + 24, COURT.r - 24);
      }
      if (isPlayer) {
        // 스매시: 공이 높게 떴을 때 (FEVER 중에는 판정 완화)
        var smashLine = G.fever ? 88 : 108;
        if (ball.z > smashLine) {
          kind = 'smash';
          targetY = isPlayer ? U.rand(90, 200) : U.rand(660, 780);
          speed = 880;
          arc = 210;
        } else if (down) {
          kind = 'drop';
          targetY = isPlayer ? NET_Y - 46 : NET_Y + 46;
          speed = 430;
          arc = 470;
        } else if (up) {
          kind = 'lob';
          targetY = isPlayer ? U.rand(80, 130) : U.rand(730, 780);
          speed = 520;
          arc = 640;
        } else {
          kind = perfect ? 'perfect' : 'normal';
          targetY = isPlayer ? U.rand(120, 360) : U.rand(500, 760);
          speed = perfect ? 780 : 620;
          arc = perfect ? 330 : 420;
        }
      } else {
        // AI 샷 선택: 상황에 따라 (결정은 타격 순간 1회만)
        var roll = Math.random();
        if (ball.z > 112 && roll < 0.5) {
          kind = 'smash'; targetY = U.rand(660, 780); speed = 820; arc = 210;
        } else if (roll < 0.16) {
          kind = 'drop'; targetY = NET_Y + 46; speed = 420; arc = 470;
        } else if (roll < 0.3) {
          kind = 'lob'; targetY = U.rand(720, 780); speed = 510; arc = 640;
        } else {
          kind = 'normal'; targetY = U.rand(500, 760); speed = 600 + G.rally * 6; arc = 410;
        }
      }
      var flight = Math.abs(targetY - ball.y) / speed;
      if (flight < 0.3) flight = 0.3;
      ball.vx = (targetX - ball.x) / flight;
      ball.vy = (targetY - ball.y) / flight;
      ball.vz = arc;
      ball.lastHit = hitter;
      ball.bounces = 0;
      ball.serveAce = false;
      G.rally++;
      if (G.rally > G.maxRally) G.maxRally = G.rally;
      me.swingT = 0.22;
      me.swingCd = SWING_CD;
      if (isPlayer) {
        if (kind === 'smash') { G.smashes++; sfx('smash'); flash(); shake(5); }
        else if (kind === 'perfect') { sfx('hit'); addScore(50, ball.x, ball.y - 30, '퍼펙트!'); }
        else sfx('hit');
        burst(ball.x, ball.y - ball.z * 0.4, kind === 'smash' ? 14 : 6, kind === 'smash' ? '#ffd23f' : '#22e6ff');
      } else {
        sfx('bounce');
      }
    }

    /* ---------------- AI ---------------- */
    function aiDifficulty() {
      // 게임이 진행될수록 강해짐 (0.9 → 1.9)
      return 0.9 + (G.gamesP + G.gamesA) * 0.22 + Math.min(0.35, G.rally * 0.008);
    }
    function aiDecideReturn() {
      // 착지 순간 1회만 결정 (프레임당 확률 체크 금지)
      var diff = aiDifficulty();
      var speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
      var p = 0.96 - speed / 5200 - (ball.serveAce ? 0.28 : 0);
      p = U.clamp(p, 0.42, 0.96);
      ai.willReturn = Math.random() < p;
      ai.retX = U.clamp(ball.x + (Math.random() * 60 - 30), COURT.l + 20, COURT.r - 20);
      ai.retY = U.clamp(ball.y + (Math.random() * 40 - 20), AI_Y_MIN, AI_Y_MAX);
      ai.speed = 240 + diff * 90;
    }
    function stepAI(dt) {
      // 목표 지점으로 이동 (리턴 실패 판정이면 일부러 느리게/엉뚱한 곳으로)
      var tx = ai.tx, ty = ai.ty;
      if (ball.active && ball.lastHit === 'player' && ball.bounces === 1) {
        if (ai.willReturn === false) {
          tx = U.clamp(ball.x + (ball.x < VW / 2 ? 150 : -150), COURT.l, COURT.r);
          ty = 120;
        } else {
          tx = ai.retX; ty = ai.retY;
        }
      } else if (ball.active && ball.lastHit === 'player') {
        // 날아오는 공 예측 지점으로 미리 이동
        tx = U.clamp(ball.x, COURT.l + 20, COURT.r - 20);
        ty = U.clamp(ball.y, AI_Y_MIN, AI_Y_MAX);
      } else {
        tx = VW / 2; ty = 130;
      }
      ai.tx = tx; ai.ty = ty;
      var dx = tx - ai.x, dy = ty - ai.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var sp = ai.speed;
      if (d > 2) {
        var step = Math.min(d, sp * dt);
        ai.x += dx / d * step;
        ai.y += dy / d * step;
      }
      // AI 스윙: 공이 AI 쪽에 있고 도달 범위 안이면 (리턴 성공 판정일 때만)
      if (G.phase === 'rally' && ball.active && ball.lastHit === 'player' && ball.bounces <= 1) {
        var adx = ball.x - ai.x, ady = ball.y - ai.y;
        var adist = Math.sqrt(adx * adx + ady * ady);
        if (ball.y < NET_Y + 6 && adist < REACH && ball.z < 165 && ai.swingCd <= 0) {
          if (ai.willReturn === false) {
            // 실패 판정 — 스윙은 하지만 빗맞음 (공은 그대로 지나감)
            ai.swingT = 0.22; ai.swingCd = SWING_CD;
            sfx('tap');
          } else {
            hitBall('ai', adist);
          }
        }
      }
    }

    /* ---------------- 포인트 / 게임 / 매치 ---------------- */
    function pointTo(winner, why) {
      if (G.phase === 'point' || G.phase === 'over') return;
      ball.active = false;
      G.phase = 'point';
      var isPlayer = (winner === 'player');
      if (isPlayer) {
        G.combo++;
        G.mult = comboMult();
        var base = 100 + G.rally * 10;
        if (why === '투 바운드!' && G.rally >= 6) base += 50;
        addScore(base, VW / 2, 300, why);
        if (G.combo === FEVER_COMBO) startFever();
        else if (G.combo > FEVER_COMBO && G.fever) G.feverT = Math.min(FEVER_DUR, G.feverT + 2);
        sfx('coin');
        burst(ball.x, ball.y, 12, '#7dff6a');
      } else {
        G.combo = 0;
        if (G.fever) endFever();
        sfx('lose');
      }
      // 테니스 포인트 스코어
      if (G.deuce) {
        if (isPlayer) {
          if (G.ptsA === 4) { G.ptsA = 3; }           // 어드밴티지 상실 → 듀스
          else if (G.ptsP === 4) { winGame('player'); return; }
          else G.ptsP = 4;
        } else {
          if (G.ptsP === 4) { G.ptsP = 3; }
          else if (G.ptsA === 4) { winGame('ai'); return; }
          else G.ptsA = 4;
        }
      } else {
        if (isPlayer) G.ptsP++; else G.ptsA++;
        if (G.ptsP >= 3 && G.ptsA >= 3) { G.deuce = true; G.ptsP = 3; G.ptsA = 3; }
        else if (G.ptsP >= 4) { winGame('player'); return; }
        else if (G.ptsA >= 4) { winGame('ai'); return; }
      }
      banner(isPlayer ? '포인트 획득!' : '실점…', why + '  ·  ' + scoreText());
      updateHud();
      later(function () { if (G.phase === 'point') startServe(); }, 1500);
    }
    function scoreText() {
      if (G.deuce) {
        if (G.ptsP === 4) return '어드밴티지 (나)';
        if (G.ptsA === 4) return '어드밴티지 (상대)';
        return '듀스';
      }
      return PTS[Math.min(3, G.ptsP)] + ' - ' + PTS[Math.min(3, G.ptsA)];
    }
    function winGame(winner) {
      var isPlayer = (winner === 'player');
      if (isPlayer) { G.gamesP++; addScore(500, VW / 2, 300, '게임 승리!'); } else G.gamesA++;
      G.ptsP = 0; G.ptsA = 0; G.deuce = false;
      banner(isPlayer ? '🎉 게임 승리!' : '게임 내줌…', '게임 ' + G.gamesP + ' - ' + G.gamesA);
      if (isPlayer) { sfx('win'); flash(); } else sfx('lose');
      updateHud();
      if (G.gamesP >= GAMES_TO_WIN || G.gamesA >= GAMES_TO_WIN) {
        later(function () { endMatch(); }, 1600);
        G.phase = 'point';
        return;
      }
      G.phase = 'point';
      later(function () { if (G.phase === 'point') startServe(); }, 1800);
    }
    function endMatch() {
      G.phase = 'over';
      ball.active = false;
      var won = G.gamesP >= GAMES_TO_WIN;
      var coins = Math.min(40, won ? 50 + G.gamesP * 20 : 10);
      if (won) {
        addScore(1000, VW / 2, 260, '매치 승리!');
        sfx('win');
      } else {
        sfx('lose');
      }
      try { api.addCoins(coins, won ? '매치 승리' : '매치 참가'); } catch (e) {}
      try { api.setBest(G.score); } catch (e) {}
      showOver(won, coins);
      updateHud();
    }
    function showOver(won, coins) {
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-card">' +
          '<div class="gm-emoji">' + (won ? '🏆' : '🎾') + '</div>' +
          '<h3>' + (won ? '그랜드슬램 우승!' : '매치 패배') + '</h3>' +
          '<p>게임 ' + G.gamesP + ' - ' + G.gamesA + ' · 최고 랠리 ' + G.maxRally + '타 · 스매시 ' + G.smashes + '회</p>' +
          '<p><b>' + U.num(G.score) + '점</b> · 최고 기록 ' + U.num(Math.max(api.getBest() || 0, G.score)) + '점 · 코인 +' + coins + '</p>' +
          '<div class="gm-btn-row">' +
            '<button class="gm-btn gm-btn-primary" id="tnAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="tnPortal" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#tnAgain').addEventListener('click', function () {
        try { api.sfx.click(); } catch (e) {}
        ov.remove();
        startMatch();
      });
      ov.querySelector('#tnPortal').addEventListener('click', function () {
        try { api.back(); } catch (e) {}
      });
    }
    function startMatch() {
      G.phase = 'serve';
      G.score = 0; G.combo = 0; G.mult = 1;
      G.fever = false; G.feverT = 0;
      G.ptsP = 0; G.ptsA = 0; G.gamesP = 0; G.gamesA = 0; G.deuce = false;
      G.rally = 0; G.maxRally = 0; G.serves = 0; G.aces = 0; G.smashes = 0;
      ai.speed = 250;
      try { api.addPlay(); } catch (e) {}
      updateHud();
      startServe();
    }

    /* ---------------- 입력 ---------------- */
    function toGame(e) {
      var r = cv.getBoundingClientRect();
      var cx = (e.clientX - r.left) / r.width * VW;
      var cy = (e.clientY - r.top) / r.height * VH;
      return { x: U.clamp(cx, 0, VW), y: U.clamp(cy, 0, VH) };
    }
    function onPointerDown(e) {
      if (!alive) return;
      e.preventDefault();
      var p = toGame(e);
      pointer.down = true; pointer.id = e.pointerId; pointer.x = p.x; pointer.y = p.y;
      player.tx = p.x; player.ty = U.clamp(p.y, PLAYER_Y_MIN, PLAYER_Y_MAX);
      if (G.phase === 'serve') { doServe(); return; }
      if (G.phase === 'rally') playerSwing();
    }
    function onPointerMove(e) {
      if (!alive || !pointer.down || e.pointerId !== pointer.id) return;
      e.preventDefault();
      var p = toGame(e);
      pointer.x = p.x; pointer.y = p.y;
      player.tx = p.x; player.ty = U.clamp(p.y, PLAYER_Y_MIN, PLAYER_Y_MAX);
    }
    function onPointerEnd(e) {
      if (e.pointerId !== pointer.id) return;
      pointer.down = false; pointer.id = null;
    }
    function typing() {
      var a = document.activeElement;
      return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
    }
    function onKeyDown(e) {
      if (!alive || typing()) return;
      var k = e.code;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'Space') e.preventDefault();
      if (e.repeat) return;
      keys[k] = true;
      if (k === 'Space' || k === 'Enter') {
        if (G.phase === 'ready') { onStartClick(); return; }
        if (G.phase === 'serve') { doServe(); return; }
        if (G.phase === 'rally') playerSwing();
      }
      if (k === 'KeyP' || k === 'Escape') togglePause();
    }
    function onKeyUp(e) {
      keys[e.code] = false;
    }
    function onStartClick() {
      if (G.phase !== 'ready') return;
      sfx('unlock');
      elReady.hidden = true;
      elHint.classList.remove('is-fade');
      startMatch();
    }
    function togglePause() {
      if (G.phase === 'ready' || G.phase === 'over') return;
      G.paused = !G.paused;
      elPause.textContent = G.paused ? '▶' : '⏸';
      if (G.paused) { banner('일시정지', ''); sfx('click'); }
      updateHud();
    }
    function onPauseClick() { togglePause(); }
    function onVis() {
      if (document.hidden && G.phase === 'rally' && !G.paused) togglePause();
    }

    /* ---------------- 이동 ---------------- */
    function stepPlayer(dt) {
      var kx = 0, ky = 0;
      if (keys['ArrowLeft'] || keys['KeyA']) kx -= 1;
      if (keys['ArrowRight'] || keys['KeyD']) kx += 1;
      if (keys['ArrowUp'] || keys['KeyW']) ky -= 1;
      if (keys['ArrowDown'] || keys['KeyS']) ky += 1;
      if (kx !== 0 || ky !== 0) {
        var len = Math.sqrt(kx * kx + ky * ky);
        player.tx = U.clamp(player.x + kx / len * player.speed * dt * 2.4, COURT.l, COURT.r);
        player.ty = U.clamp(player.y + ky / len * player.speed * dt * 2.4, PLAYER_Y_MIN, PLAYER_Y_MAX);
      }
      var dx = player.tx - player.x, dy = player.ty - player.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var sp = player.speed * (G.fever ? 1.25 : 1);
      if (d > 2) {
        var step = Math.min(d, sp * dt);
        player.x += dx / d * step;
        player.y += dy / d * step;
      }
      player.face = (ball.x < player.x) ? -1 : 1;
      if (player.swingCd > 0) player.swingCd -= dt;
      if (player.swingT > 0) player.swingT -= dt;
      if (ai.swingCd > 0) ai.swingCd -= dt;
      if (ai.swingT > 0) ai.swingT -= dt;
    }

    /* ---------------- 메인 루프 ---------------- */
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      var dt = Math.min(0.05, (ts - lastT) / 1000 || 0.016);
      lastT = ts;
      G.t += dt;
      if (!G.paused) {
        if (G.phase === 'rally' || G.phase === 'serve' || G.phase === 'point') {
          stepPlayer(dt);
          stepAI(dt);
          if (G.phase === 'rally') stepBall(dt);  // 서브 대기 중엔 공 물리 정지 (중력 누적 유령 바운드 방지)
          if (G.phase === 'serve' && ball.active) {
            // 서브 대기 중 공은 선수 머리 위에 고정
            ball.x = player.x; ball.y = player.y - 46; ball.z = 64 + Math.sin(G.t * 3) * 4;
            ball.vx = 0; ball.vy = 0; ball.vz = 0;
          }
        }
        if (G.fever) {
          G.feverT -= dt;
          if (G.feverT <= 0) endFever();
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
        if (particles) { try { particles.update(dt); } catch (e) {} }
        if (shaker) { try { shaker.update(dt); } catch (e) {} }
      }
      render();
    }

    /* ---------------- 렌더링 ---------------- */
    function drawCourt() {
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
      // 코트 바닥
      ctx.fillStyle = '#0e5c46';
      ctx.fillRect(COURT.l - 12, COURT.top - 12, COURT.r - COURT.l + 24, COURT.bot - COURT.top + 24);
      ctx.fillStyle = '#127a5e';
      ctx.fillRect(COURT.l, COURT.top, COURT.r - COURT.l, COURT.bot - COURT.top);
      // 서브 박스 라인
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(COURT.l, COURT.top, COURT.r - COURT.l, COURT.bot - COURT.top);
      ctx.beginPath();
      ctx.moveTo(VW / 2, COURT.top); ctx.lineTo(VW / 2, COURT.bot);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(COURT.l, SERVE_BOX_TOP); ctx.lineTo(COURT.r, SERVE_BOX_TOP);
      ctx.moveTo(COURT.l, SERVE_BOX_BOT); ctx.lineTo(COURT.r, SERVE_BOX_BOT);
      ctx.stroke();
      // 베이스라인 강조
      ctx.strokeStyle = 'rgba(34,230,255,.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(COURT.l, COURT.top); ctx.lineTo(COURT.r, COURT.top);
      ctx.moveTo(COURT.l, COURT.bot); ctx.lineTo(COURT.r, COURT.bot);
      ctx.stroke();
      // 네트
      ctx.fillStyle = 'rgba(10,16,34,.85)';
      ctx.fillRect(COURT.l - 6, NET_Y - 7, COURT.r - COURT.l + 12, 14);
      ctx.fillStyle = '#fff';
      ctx.fillRect(COURT.l - 6, NET_Y - 7, COURT.r - COURT.l + 12, 3);
      ctx.strokeStyle = 'rgba(34,230,255,.7)';
      ctx.lineWidth = 1;
      for (var nx = COURT.l; nx < COURT.r; nx += 12) {
        ctx.beginPath(); ctx.moveTo(nx, NET_Y - 4); ctx.lineTo(nx + 6, NET_Y + 7); ctx.stroke();
      }
      // 네트 포스트
      ctx.fillStyle = '#22e6ff';
      ctx.beginPath(); ctx.arc(COURT.l - 6, NET_Y, 5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(COURT.r + 6, NET_Y, 5, 0, TAU); ctx.fill();
    }
    function drawShadow(x, y, r, a) {
      ctx.globalAlpha = a;
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.32, 0, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    function drawPlayer(p, isPlayer) {
      var col = isPlayer ? '#22e6ff' : ai.color;
      var dark = isPlayer ? '#0a6d8f' : '#8a5a00';
      drawShadow(p.x, p.y + 16, 22, 0.35);
      // 몸
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, TAU); ctx.fill();
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(p.x, p.y, 17, 0, TAU); ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
      // 얼굴 방향 표시
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(p.x + (isPlayer ? 0 : 0), p.y - 5, 3.4, 0, TAU); ctx.fill();
      // 라켓 (스윙 시 크게 휘두름)
      var sw = p.swingT > 0 ? (0.22 - p.swingT) / 0.22 : 0;
      var ang = isPlayer ? -Math.PI / 2 + sw * 1.9 : Math.PI / 2 - sw * 1.9;
      var rx = p.x + Math.cos(ang) * 26, ry = p.y + Math.sin(ang) * 26;
      ctx.strokeStyle = '#e8f6ff';
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(rx, ry); ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(rx, ry, 11, 14, ang, 0, TAU); ctx.stroke();
      // 이름표
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fillText(isPlayer ? 'YOU' : ai.name, p.x, p.y + 34);
    }
    function render() {
      ctx.save();
      ctx.setTransform(cv.width / VW, 0, 0, cv.height / VH, 0, 0);   // v3.9 — 가상 480×854 → 실제 비트맵 비율로 스케일
      if (shaker) { try { var s = shaker.get(); ctx.translate(s.x, s.y); } catch (e) {} }
      drawCourt();
      // 공 궤적 (FEVER면 무지개)
      var ti;
      for (ti = 0; ti < ball.trail.length; ti++) {
        var tp = ball.trail[ti];
        var a = (ti / ball.trail.length) * 0.5;
        ctx.globalAlpha = a;
        ctx.fillStyle = G.fever ? 'hsl(' + ((G.t * 240 + ti * 18) % 360) + ',100%,65%)' : '#ffe94d';
        ctx.beginPath(); ctx.arc(tp.x, tp.y - tp.z * 0.4, 5, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawPlayer(ai, false);
      drawPlayer(player, true);
      // 공 (그림자 + 본체)
      if (ball.active) {
        drawShadow(ball.x, ball.y + 6, 11, 0.4);
        var by = ball.y - ball.z * 0.4;
        var br = 9 + ball.z * 0.012;
        var glow = ctx.createRadialGradient(ball.x, by, 1, ball.x, by, br + 10);
        glow.addColorStop(0, G.fever ? 'rgba(255,79,216,.9)' : 'rgba(255,233,77,.95)');
        glow.addColorStop(1, 'rgba(255,233,77,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(ball.x, by, br + 10, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffe94d';
        ctx.beginPath(); ctx.arc(ball.x, by, br, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(ball.x, by, br * 0.55, ball.spin, ball.spin + Math.PI * 1.2); ctx.stroke();
      }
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
      if (G.fever) {
        ctx.strokeStyle = 'hsla(' + ((G.t * 180) % 360) + ',100%,60%,.8)';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, VW - 8, VH - 8);
        ctx.font = '900 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd23f';
        ctx.fillText('🔥 FEVER TIME ' + Math.ceil(G.feverT) + '초', VW / 2, 40);
      }
      // 서브 대기 표시
      if (G.phase === 'serve' && !G.paused) {
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        var bob = Math.sin(G.t * 4) * 5;
        ctx.fillText('탭 또는 Space — 서브!', VW / 2, 640 + bob);
      }
      // 일시정지 표시
      if (G.paused) {
        ctx.fillStyle = 'rgba(3,5,12,.55)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.font = '900 30px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.fillText('⏸ 일시정지', VW / 2, VH / 2);
      }
      ctx.restore();
    }

    /* ---------------- 연결 / 시작 / 정리 ---------------- */
    cv.addEventListener('pointerdown', onPointerDown);
    cv.addEventListener('pointermove', onPointerMove);
    cv.addEventListener('pointerup', onPointerEnd);
    cv.addEventListener('pointercancel', onPointerEnd);
    root.querySelector('#tnStart').addEventListener('click', onStartClick);
    elPause.addEventListener('click', onPauseClick);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);
    layout();
    updateHud();
    lastT = performance.now();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        clearAllTimers();
        cv.removeEventListener('pointerdown', onPointerDown);
        cv.removeEventListener('pointermove', onPointerMove);
        cv.removeEventListener('pointerup', onPointerEnd);
        cv.removeEventListener('pointercancel', onPointerEnd);
        var st = root.querySelector('#tnStart');
        if (st) st.removeEventListener('click', onStartClick);
        elPause.removeEventListener('click', onPauseClick);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
        if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      },
      pause: function () { if (!G.paused) togglePause(); },
      resume: function () { if (G.paused && G.phase !== 'over') togglePause(); },
      resize: function () { layout(); },
      __qa: !window.__GL_QA ? undefined : {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, score: G.score,
            combo: G.combo, mult: +G.mult.toFixed(2), fever: G.fever, feverT: +G.feverT.toFixed(1),
            ptsP: G.ptsP, ptsA: G.ptsA, gamesP: G.gamesP, gamesA: G.gamesA, deuce: G.deuce,
            rally: G.rally, maxRally: G.maxRally, smashes: G.smashes, serves: G.serves,
            ball: { x: Math.round(ball.x), y: Math.round(ball.y), z: Math.round(ball.z), active: ball.active, lastHit: ball.lastHit, bounces: ball.bounces },
            player: { x: Math.round(player.x), y: Math.round(player.y) },
            ai: { x: Math.round(ai.x), y: Math.round(ai.y), willReturn: ai.willReturn },
            best: api.getBest(),
            size: { cssW: cssW, cssH: cssH, VW: VW, VH: VH, scale: +scale.toFixed(3) },
            readyVisible: !elReady.hidden,
            overlay: !!frameEl.querySelector('.gm-overlay'),
            timers: timers.length
          };
        },
        start: function () { if (G.phase === 'ready') onStartClick(); },
        act: function (o) {
          o = o || {};
          if (o.moveX != null) player.tx = U.clamp(o.moveX, COURT.l, COURT.r);
          if (o.moveY != null) player.ty = U.clamp(o.moveY, PLAYER_Y_MIN, PLAYER_Y_MAX);
          if (o.keys) { var k; for (k in o.keys) keys[k] = o.keys[k]; }
          if (o.swing) playerSwing();
          if (o.serve) doServe();
          if (o.pause != null && o.pause !== G.paused) togglePause();
        },
        setBall: function (o) {
          if (!o) return;
          if (o.x != null) ball.x = o.x;
          if (o.y != null) ball.y = o.y;
          if (o.z != null) ball.z = o.z;
          if (o.vx != null) ball.vx = o.vx;
          if (o.vy != null) ball.vy = o.vy;
          if (o.vz != null) ball.vz = o.vz;
          if (o.lastHit != null) ball.lastHit = o.lastHit;
          if (o.bounces != null) ball.bounces = o.bounces;
          if (o.active != null) ball.active = o.active;
          if (o.phase != null) G.phase = o.phase;
        },
        setScore: function (o) {
          if (!o) return;
          if (o.ptsP != null) G.ptsP = o.ptsP;
          if (o.ptsA != null) G.ptsA = o.ptsA;
          if (o.gamesP != null) G.gamesP = o.gamesP;
          if (o.gamesA != null) G.gamesA = o.gamesA;
          if (o.deuce != null) G.deuce = o.deuce;
          if (o.combo != null) G.combo = o.combo;
          updateHud();
        },
        pointTo: pointTo,
        startFever: startFever
      }
    };
  }

  /* ============================================================
     미리보기 (포털 카드용 애니메이션)
     ============================================================ */
  function preview(ctx, w, h, t) {
    /* v3.9 — 포털 카드용 네온 리컬러 (초록 코트 → 네온 다크 코트) */
    var cx = w / 2;
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#080f2a');
    bg.addColorStop(0.55, '#101a44');
    bg.addColorStop(1, '#080f2a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // 별
    for (var si = 0; si < 26; si++) {
      var sx = ((si * 97.13) % 100) / 100 * w;
      var sy = ((si * 41.7) % 100) / 100 * h;
      ctx.globalAlpha = 0.25 + 0.45 * Math.abs(Math.sin(t / 900 + si));
      ctx.fillStyle = '#bfe9ff';
      ctx.fillRect(sx, sy, 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
    // 코트 (미니 · 네온)
    var L = w * 0.07, R = w * 0.93, T = h * 0.07, B = h * 0.93;
    var cg = ctx.createLinearGradient(L, T, R, B);
    cg.addColorStop(0, 'rgba(16,120,110,.55)');
    cg.addColorStop(0.5, 'rgba(10,80,120,.55)');
    cg.addColorStop(1, 'rgba(24,60,120,.55)');
    ctx.fillStyle = cg;
    ctx.fillRect(L, T, R - L, B - T);
    ctx.save();
    ctx.shadowColor = 'rgba(34,230,255,.9)';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = 'rgba(120,245,255,.95)';
    ctx.lineWidth = 2;
    ctx.strokeRect(L, T, R - L, B - T);
    ctx.beginPath(); ctx.moveTo(L, (T + B) / 2); ctx.lineTo(R, (T + B) / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, T + (B - T) * 0.18); ctx.lineTo(cx, B - (B - T) * 0.18); ctx.stroke();
    ctx.strokeStyle = 'rgba(180,255,255,.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(L, T + (B - T) * 0.32); ctx.lineTo(R, T + (B - T) * 0.32);
    ctx.moveTo(L, B - (B - T) * 0.32); ctx.lineTo(R, B - (B - T) * 0.32);
    ctx.stroke();
    ctx.restore();
    // 네트
    ctx.fillStyle = 'rgba(6,10,24,.9)';
    ctx.fillRect(L, (T + B) / 2 - 5, R - L, 10);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.fillRect(L, (T + B) / 2 - 5, R - L, 2);
    ctx.fillStyle = '#22e6ff';
    ctx.beginPath(); ctx.arc(L, (T + B) / 2, 3.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(R, (T + B) / 2, 3.4, 0, TAU); ctx.fill();
    // 선수 2명
    var px = cx + Math.sin(t / 620) * w * 0.24;
    var ax = cx + Math.sin(t / 620 + Math.PI) * w * 0.24;
    var glowDot = function (x, y, r, col) {
      var g = ctx.createRadialGradient(x, y, 1, x, y, r * 2.4);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, TAU); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    };
    glowDot(px, h * 0.82, w * 0.036, '#22e6ff');
    glowDot(ax, h * 0.18, w * 0.036, '#ff9d00');
    // 라켓 궤적
    ctx.strokeStyle = 'rgba(180,255,255,.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px + w * 0.05, h * 0.82 - h * 0.05, w * 0.055, -0.4, 1.9); ctx.stroke();
    // 랠리 공
    var a = t / 640;
    var bx = cx + Math.sin(a) * w * 0.22;
    var by = (T + B) / 2 + Math.sin(a * 1.6) * (B - T) * 0.34;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(bx, by + 7, w * 0.026, w * 0.01, 0, 0, TAU); ctx.fill();
    glowDot(bx, by, w * 0.026, '#ffe94d');
    // 비네트
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.22, w / 2, h / 2, Math.max(w, h) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'tennis',
    title: '네온 테니스 그랜드슬램',
    icon: '🎾',
    genre: '스포츠',
    badge: '테니스 랠리',
    accent: '#22e6ff',
    isNew: false,
    desc: '아케이드 테니스. 드래그로 이동하고 타이밍 맞춰 스윙 — 스매시·로브·드롭샷으로 AI 라이벌을 꺾고, 3연속 랠리 승리하면 FEVER TIME으로 점수 2배!',
    keywords: '테니스 스포츠 랠리 스매시 그랜드슬램 네온 공 tennis sports rally smash grand slam',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
