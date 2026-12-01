/* ============================================================
   🛸 네온 탄막 보스 러시: 탄막 슈팅 보스 러시 — GameLand 모듈 (v1.0)
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지로 맞춤 → 모든 해상도 동일 손맛
   • 플레이어 우주선을 움직여 보스 3연전의 탄막을 피하고 반격
     - 조작: 터치 드래그(이동) · 방향키/WASD(이동) · Shift(집중: 느리게 이동)
       Space/X = 폭탄(탄막 소거 + 보스 대미지)
   • 보스 3종 × 3페이즈: 부채꼴·나선·조준탄·링·레이저(예고선) 패턴
     탄막 사이 틈은 반드시 통과 가능하게 설계 (탄속·간격·예고 시간 고정)
   • 그레이즈(탄막 스치기) 콤보 → 배수 최대 ×3.0
   • FEVER TIME: 보스 체력 25% 이하 또는 그레이즈 콤보 40 도달 시 8초간
     대미지 ×2 + 점수 ×2 + 탄막 속도 ×0.9
   • 목숨 3개 · 폭탄 2개 시작 · 파워업(P/S/B) 드롭 · 보스 처치 보너스
   • CSS는 파일 안에서 <style>로 직접 주입 → 포털 style.css 수정 불필요
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var TAU = Math.PI * 2;
  var MAX_EBULLETS = 420;      // 탄막 상한 (넘으면 가장 오래된 탄부터 제거)
  var MAX_PBULLETS = 120;
  var PLAYER_R = 5;            // 피격 판정 반경 (탄막 슈팅은 작게 잡는 게 관례)
  var GRAZE_R = 24;            // 그레이즈 판정 반경
  var PLAYER_SPEED = 330;
  var FOCUS_SPEED = 165;
  var FIRE_INTERVAL = 0.10;    // 자동 발사 간격 (초)
  var SHOT_DMG = 2;            // 플레이어 탄 1발 대미지 (피버 시 ×2 → 4)
  var BOMB_DAMAGE = 180;
  var FEVER_TIME = 8;          // 피버 지속 시간 (초)
  var GRAZE_FEVER_AT = 40;     // 그레이즈 콤보 이 이상이면 피버 발동

  /* ---------------- 보스 정의 ----------------
     phases: 체력 비율 구간 [1.00~0.66, 0.66~0.33, 0.33~0]마다 패턴이 바뀜.
     pattern은 (boss, dt, emit) 형태로 매 프레임 호출되는 에미터 함수.
     모든 패턴은 "고정 간격 타이머 + 고정 각도"로만 탄을 쏨 (프레임당 확률 금지). */
  var BOSSES = [
    {
      name: '네온 와이번', sub: 'BOSS 1 · STAGE 1', icon: '🐉',
      hp: 700, col: '#ff5d8f', glow: '#ff2e7e', dark: '#3d0a1e',
      bodyR: 42, score: 5000,
      desc: '부채꼴 탄막의 입문 보스. 탄 사이 틈을 보고 천천히 빠져나가요.'
    },
    {
      name: '스파이럴 퀸', sub: 'BOSS 2 · STAGE 2', icon: '🌀',
      hp: 1000, col: '#b06bff', glow: '#8b2ff0', dark: '#1c0a3d',
      bodyR: 46, score: 8000,
      desc: '나선 탄막의 여왕. 나선 사이 틈을 따라 빙글빙글 돌며 피하세요.'
    },
    {
      name: '코어 타이탄', sub: 'BOSS 3 · FINAL', icon: '👁️',
      hp: 1400, col: '#ff8c1a', glow: '#ff5e00', dark: '#3d1c05',
      bodyR: 50, score: 12000,
      desc: '최종 보스. 조준탄·링·예고 레이저가 섞여 나와요. 침착하게!'
    }
  ];

  var POWER_TYPES = ['P', 'S', 'B'];   // P: 파워업, S: 실드, B: 폭탄

  var CSS =
    '.bb-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px) 8px}' +
    '.bb-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}' +
    '.bb-frame{position:relative;display:block;margin:0 auto;border-radius:18px;overflow:hidden;box-shadow:0 0 0 1px rgba(255,93,143,.20),0 26px 64px -34px #000}' +
    '.bb-canvas{display:block;border-radius:18px;touch-action:none;background:#04060f}' +
    '.bb-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;flex-direction:column;gap:5px;pointer-events:none;z-index:3}' +
    '.bb-hud-row{display:flex;justify-content:space-between;gap:6px;align-items:center}' +
    '.bb-hud-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
    '.bb-hud .gm-pill{background:rgba(6,10,20,.84);border-color:rgba(255,93,143,.25);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
    '.bb-score{font-weight:900;color:#ffe9f2}' +
    '.bb-best{color:#9df3ff}' +
    '.bb-fever{color:#2b1600;background:linear-gradient(90deg,#ffd23f,#ff9d00)!important;border-color:#ffd23f!important;font-weight:900;animation:bbFeverBlink .5s steps(2) infinite}' +
    '@keyframes bbFeverBlink{50%{filter:brightness(1.35)}}' +
    '.bb-pause{pointer-events:auto;cursor:pointer;min-width:30px;text-align:center}' +
    '.bb-bosswrap{display:flex;flex-direction:column;gap:3px}' +
    '.bb-bossname{display:flex;justify-content:space-between;font-size:10px;font-weight:900;color:#ffd7e6;text-shadow:0 1px 2px #000;letter-spacing:.5px}' +
    '.bb-bossname span:last-child{color:#ffb3cd}' +
    '.bb-hpbar{height:9px;border-radius:999px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.28);overflow:hidden}' +
    '.bb-hpfill{height:100%;border-radius:999px;background:linear-gradient(90deg,#ff5d8f,#ff2e7e);transition:width .12s linear}' +
    '.bb-hpfill.low{background:linear-gradient(90deg,#ffd23f,#ff5e00)}' +
    '.bb-lives{color:#ff8fb0}' +
    '.bb-bombs{color:#7dd7ff}' +
    '.bb-power{color:#c9a6ff}' +
    '.bb-banner{position:absolute;top:20%;left:0;right:0;text-align:center;font-size:24px;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(255,93,143,.9),0 2px 0 rgba(0,0,0,.4);opacity:0;pointer-events:none;z-index:4;letter-spacing:1px}' +
    '.bb-banner.show{animation:bbBanner 1.1s ease-out}' +
    '@keyframes bbBanner{0%{opacity:0;transform:scale(.7)}18%{opacity:1;transform:scale(1.06)}32%{transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:scale(1)}}' +
    '.bb-banner.sub{font-size:13px;top:27%;color:#ffe9f2;text-shadow:0 0 10px rgba(255,93,143,.8),0 1px 0 rgba(0,0,0,.5)}' +
    '.bb-hint{position:absolute;left:0;right:0;bottom:12px;text-align:center;font-size:11px;color:rgba(223,234,255,.78);pointer-events:none;z-index:3;transition:opacity .6s}' +
    '.bb-hint.is-fade{opacity:0}' +
    '.bb-bombbtn{position:absolute;right:10px;bottom:52px;width:58px;height:58px;border-radius:50%;border:2px solid rgba(125,215,255,.55);background:rgba(10,24,48,.72);color:#bfeaff;font-size:11px;font-weight:900;z-index:4;cursor:pointer;pointer-events:auto;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1.25}' +
    '.bb-bombbtn:active{transform:scale(.92);background:rgba(125,215,255,.4)}' +
    '.bb-bombbtn.is-empty{opacity:.35}' +
    '.bb-ready{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.76);z-index:5;padding:14px}' +
    '.bb-ready[hidden]{display:none}' +
    '.bb-ready-card{width:min(92%,350px);max-height:100%;overflow-y:auto;text-align:center;background:linear-gradient(180deg,rgba(16,10,34,.97),rgba(6,8,20,.97));border:1px solid rgba(255,93,143,.4);border-radius:18px;padding:18px 16px 16px;box-shadow:0 18px 44px -18px #000}' +
    '.bb-ready-ico{font-size:34px;display:block;margin-bottom:6px}' +
    '.bb-ready-card h4{margin:0 0 4px;font-size:19px;color:#fff}' +
    '.bb-ready-card h4 em{display:block;font-size:10px;font-style:normal;letter-spacing:3px;color:#ff5d8f;margin-top:3px}' +
    '.bb-ready-card p{margin:0 0 10px;font-size:12px;line-height:1.65;color:#c6d4ee}' +
    '.bb-ready-card p b{color:#fff}' +
    '.bb-ready-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}' +
    '.bb-ready-keys span{font-size:10.5px;color:#ffb3cd;background:rgba(255,93,143,.1);border:1px solid rgba(255,93,143,.28);border-radius:999px;padding:3px 8px}' +
    '.bb-start{width:100%}' +
    '.bb-flash{position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(255,255,255,.55),rgba(255,255,255,0) 65%);opacity:0;pointer-events:none;z-index:4}' +
    '.bb-flash.is-on{animation:bbFlash .28s ease-out}' +
    '@keyframes bbFlash{0%{opacity:1}100%{opacity:0}}' +
    '.bb-feverfx{position:absolute;inset:0;pointer-events:none;z-index:4;opacity:0;background:radial-gradient(circle at 50% 50%,rgba(255,210,63,.14),rgba(255,210,63,0) 70%)}' +
    '.bb-feverfx.is-on{opacity:1}' +
    '.bb-result{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.82);z-index:6;padding:14px}' +
    '.bb-result-card{width:min(92%,340px);text-align:center;background:linear-gradient(180deg,rgba(16,10,34,.97),rgba(6,8,20,.97));border:1px solid rgba(255,93,143,.4);border-radius:18px;padding:20px 16px 16px;box-shadow:0 18px 44px -18px #000}' +
    '.bb-result-card h3{margin:0 0 4px;font-size:22px;color:#fff}' +
    '.bb-result-card .bb-res-sub{margin:0 0 12px;font-size:12px;color:#c6d4ee;line-height:1.6}' +
    '.bb-res-rows{margin:0 0 14px;display:flex;flex-direction:column;gap:5px}' +
    '.bb-res-row{display:flex;justify-content:space-between;font-size:13px;color:#dfeaff;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);border-radius:10px;padding:7px 10px}' +
    '.bb-res-row b{color:#ffd23f}' +
    '.bb-res-row.is-best b{color:#22e6ff}' +
    '.bb-res-btns{display:flex;gap:8px}' +
    '.bb-res-btns .gm-btn{flex:1}' +
    '.bb-tips{margin:0;font-size:10.5px;color:#8fa1c2;text-align:center}';

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    root.innerHTML =
      '<div class="bb-wrap">' +
        '<div class="bb-stage" id="bbStage">' +
          '<div class="bb-frame" id="bbFrame">' +
            '<canvas class="bb-canvas" id="bbCanvas" aria-label="네온 탄막 보스 러시"></canvas>' +
            '<div class="bb-hud">' +
              '<div class="bb-hud-row">' +
                '<div class="bb-hud-col">' +
                  '<span class="gm-pill bb-score" id="bbScore">0점</span>' +
                  '<span class="gm-pill bb-best" id="bbBest">최고 0점</span>' +
                  '<span class="gm-pill bb-fever" id="bbFever" hidden>🔥 FEVER ×2</span>' +
                '</div>' +
                '<div class="bb-hud-col">' +
                  '<span class="gm-pill bb-lives" id="bbLives">♥♥♥</span>' +
                  '<button class="gm-pill bb-pause" id="bbPause" type="button" aria-label="일시정지">⏸</button>' +
                '</div>' +
              '</div>' +
              '<div class="bb-bosswrap" id="bbBossWrap">' +
                '<div class="bb-bossname"><span id="bbBossName">BOSS 1 · 네온 와이번</span><span id="bbBossPhase">PHASE 1</span></div>' +
                '<div class="bb-hpbar"><div class="bb-hpfill" id="bbHpFill" style="width:100%"></div></div>' +
              '</div>' +
              '<div class="bb-hud-row">' +
                '<div class="bb-hud-col">' +
                  '<span class="gm-pill bb-bombs" id="bbBombs">💣×2</span>' +
                  '<span class="gm-pill bb-power" id="bbPower">POWER 1</span>' +
                  '<span class="gm-pill" id="bbGraze" style="color:#ffd166">GRAZE ×1.0</span>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="bb-banner" id="bbBanner"></div>' +
            '<div class="bb-banner sub" id="bbBannerSub"></div>' +
            '<div class="bb-hint" id="bbHint">드래그로 이동 · Shift 집중 · Space/X 폭탄</div>' +
            '<button class="bb-bombbtn" id="bbBombBtn" type="button">💣<br>폭탄</button>' +
            '<div class="bb-feverfx" id="bbFeverFx"></div>' +
            '<div class="bb-flash" id="bbFlash"></div>' +
            '<div class="bb-ready" id="bbReady">' +
              '<div class="bb-ready-card">' +
                '<span class="bb-ready-ico">🛸</span>' +
                '<h4>네온 탄막 보스 러시<em>BULLET BOSS RUSH</em></h4>' +
                '<p>보스 <b>3연전</b>! 탄막 사이 틈을 빠져나가며 반격하세요.<br>' +
                '탄을 <b>스치면</b> 그레이즈 콤보가 올라 배수가 최대 <b>×3.0</b>.<br>' +
                '보스 체력 <b>25%</b> 이하 또는 그레이즈 <b>40콤보</b>면 <b>FEVER TIME</b>!<br>' +
                '맞으면 목숨 1개 감소. <b>폭탄</b>은 탄막을 싹 지워요.</p>' +
                '<div class="bb-ready-keys"><span>드래그 · 방향키 이동</span><span>Shift 집중</span><span>Space/X 폭탄</span><span>자동 발사</span></div>' +
                '<button class="gm-btn gm-btn-primary bb-start" id="bbStart" type="button">▶ 출격하기</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="bb-tips">탄 피격 판정은 작아요(중심 코어만) · 그레이즈 +5 · 페이즈 클리어 +1,000 · 보스 처치 +5,000~</p>' +
      '</div>';

    var stageEl = root.querySelector('#bbStage');
    var frameEl = root.querySelector('#bbFrame');
    var cv = root.querySelector('#bbCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#bbScore');
    var elBest = root.querySelector('#bbBest');
    var elFever = root.querySelector('#bbFever');
    var elLives = root.querySelector('#bbLives');
    var elBombs = root.querySelector('#bbBombs');
    var elPower = root.querySelector('#bbPower');
    var elGraze = root.querySelector('#bbGraze');
    var elPause = root.querySelector('#bbPause');
    var elBossWrap = root.querySelector('#bbBossWrap');
    var elBossName = root.querySelector('#bbBossName');
    var elBossPhase = root.querySelector('#bbBossPhase');
    var elHpFill = root.querySelector('#bbHpFill');
    var elBanner = root.querySelector('#bbBanner');
    var elBannerSub = root.querySelector('#bbBannerSub');
    var elHint = root.querySelector('#bbHint');
    var elReady = root.querySelector('#bbReady');
    var elBombBtn = root.querySelector('#bbBombBtn');
    var elFeverFx = root.querySelector('#bbFeverFx');
    var elFlash = root.querySelector('#bbFlash');

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'ready',        // ready | run | over
      paused: false,
      t: 0,                  // 전체 경과 시간
      runT: 0,               // 플레이 시간
      score: 0,
      best: 0,
      grazeCombo: 0, grazeT: 0, mult: 1,
      lives: 3, bombs: 2, power: 1, shield: false,
      fever: false, feverT: 0, feverCd: 0, feverByHp: false,
      bossIdx: 0,            // 현재 보스 0..2
      bossPhase: 1,          // 현재 페이즈 1..3
      bossHp: 0, bossMaxHp: 1,
      bossState: 'idle',     // idle | enter | fight | transit | dying
      bossStateT: 0,
      interT: 0,             // 보스 사이 휴식 타이머
      dropT: 0,              // 파워업 자동 드롭 타이머
      shakeT: 0, shakeMag: 0,
      hintT: 0,
      kills: 0
    };
    var player = {
      x: VW / 2, y: VH - 130, vx: 0, vy: 0,
      invuln: 0, fireT: 0, dead: false, tilt: 0
    };
    var boss = {
      x: VW / 2, y: -80, tx: VW / 2, ty: 130,
      angle: 0, r: 42, flash: 0, fireT: 0, spiralA: 0, ringRot: 0,
      laserT: 0, laserState: 0, laserAng: 0, laserX: 0, laserY: 0
    };
    var pBullets = [];       // {x,y,vx,vy,dmg,r}
    var eBullets = [];       // {x,y,vx,vy,r,col,grazed,kind}
    var beams = [];          // 레이저 {x1,y1,x2,y2,warn,active,t,ttl,ang}
    var powerups = [];       // {x,y,vy,type,t}
    var particles = [];      // {x,y,vx,vy,life,ttl,size,col}
    var floats = [];         // {x,y,txt,col,size,ttl,t}
    var stars = [];
    var i, s;
    for (i = 0; i < 70; i++) {
      stars.push({
        x: Math.random() * VW, y: Math.random() * VH,
        sz: 0.7 + Math.random() * 1.7, a: 0.12 + Math.random() * 0.5,
        tw: Math.random() * TAU, sp: 8 + Math.random() * 26
      });
    }

    var keys = {};
    var drag = null;         // {id, lastX, lastY}
    var alive = true;
    var raf = 0;
    var lastNow = 0;
    var timers = [];         // destroy()에서 전부 정리할 setTimeout 목록
    var dpr = 1, cssW = 0, cssH = 0, scale = 1;
    var bgGrad = null;
    var feverGrad = null;
    var glowCache = {};
    var bulletCache = {};

    /* ---------------- 유틸 ---------------- */
    function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
    function rand(a, b) { return a + Math.random() * (b - a); }
    function dist2(ax, ay, bx, by) {
      var dx = ax - bx, dy = ay - by;
      return dx * dx + dy * dy;
    }
    function later(fn, ms) {
      var id = setTimeout(function () {
        var k = timers.indexOf(id);
        if (k >= 0) timers.splice(k, 1);
        if (!alive) return;
        fn();
      }, ms);
      timers.push(id);
      return id;
    }
    function laterRetry(fn, ms) {
      // 일시정지 중이면 해제될 때까지 200ms 간격으로 재시도 (타이머가 멈추지 않게)
      later(function () {
        if (!alive) return;
        if (G.paused) { laterRetry(fn, 200); return; }
        fn();
      }, ms);
    }
    function glowSprite(col) {
      if (glowCache[col]) return glowCache[col];
      var sz = 96, c = document.createElement('canvas');
      c.width = c.height = sz;
      var g = c.getContext('2d');
      var rg = g.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2);
      rg.addColorStop(0, col);
      rg.addColorStop(0.34, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, sz, sz);
      glowCache[col] = c;
      return c;
    }
    function softGlow(x, y, r, col, a) {
      var img = glowSprite(col);
      ctx.globalAlpha = a;
      ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }
    // 탄 스프라이트 캐시: 글로우 + 흰 코어를 한 장에 미리 그려두면
    // 탄마다 1번의 drawImage만으로 끝나 FPS가 크게 올라감
    function bulletSprite(col) {
      if (bulletCache[col]) return bulletCache[col];
      var sz = 40, c = document.createElement('canvas');
      c.width = c.height = sz;
      var g = c.getContext('2d');
      var rg = g.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2);
      rg.addColorStop(0, '#ffffff');
      rg.addColorStop(0.28, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, sz, sz);
      bulletCache[col] = c;
      return c;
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
      bgGrad.addColorStop(0, '#0a0a24');
      bgGrad.addColorStop(0.55, '#04060f');
      bgGrad.addColorStop(1, '#16051f');
      feverGrad = ctx.createRadialGradient(VW / 2, VH / 2, 120, VW / 2, VH / 2, 480);
      feverGrad.addColorStop(0, 'rgba(255,210,63,0)');
      feverGrad.addColorStop(1, 'rgba(255,210,63,0.16)');
    }

    /* ---------------- HUD ---------------- */
    function updateHud() {
      elScore.textContent = U.num(G.score) + '점';
      elBest.textContent = '최고 ' + U.num(Math.max(G.best, G.score)) + '점';
      elLives.textContent = G.lives > 0 ? '♥'.repeat(G.lives) : '♡';
      elBombs.textContent = '💣×' + G.bombs;
      elPower.textContent = 'POWER ' + G.power + (G.shield ? ' · 🛡' : '');
      elGraze.textContent = 'GRAZE ×' + G.mult.toFixed(1) + (G.grazeCombo > 0 ? ' (' + G.grazeCombo + ')' : '');
      elFever.hidden = !G.fever;
      elFeverFx.classList.toggle('is-on', G.fever);
      elBombBtn.classList.toggle('is-empty', G.bombs <= 0);
      elPause.textContent = G.paused ? '▶' : '⏸';
      var frac = G.bossMaxHp > 0 ? clamp(G.bossHp / G.bossMaxHp, 0, 1) : 0;
      elHpFill.style.width = (frac * 100).toFixed(1) + '%';
      elHpFill.classList.toggle('low', frac <= 0.25);
      elBossWrap.style.visibility = (G.phase === 'run' && G.bossState !== 'idle') ? 'visible' : 'hidden';
    }
    function setBossHud() {
      var def = BOSSES[G.bossIdx];
      elBossName.textContent = def.sub + ' · ' + def.name;
      elBossPhase.textContent = 'PHASE ' + G.bossPhase;
      elHpFill.style.background = 'linear-gradient(90deg,' + def.col + ',' + def.glow + ')';
      updateHud();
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
    function float(x, y, txt, col, size, ttl) {
      floats.push({ x: x, y: y, txt: txt, col: col || '#fff', size: size || 12, ttl: ttl || 0.8, t: 0 });
      if (floats.length > 26) floats.shift();
    }
    function flash() {
      elFlash.classList.remove('is-on');
      void elFlash.offsetWidth;
      elFlash.classList.add('is-on');
    }
    function shake(mag, dur) {
      G.shakeMag = Math.max(G.shakeMag, mag);
      G.shakeT = Math.max(G.shakeT, dur);
    }
    function burst(x, y, col, n, spd, life) {
      var k;
      for (k = 0; k < n; k++) {
        var a = Math.random() * TAU, v = rand(spd * 0.3, spd);
        particles.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: 0, ttl: rand(life * 0.5, life), size: rand(1.5, 4.5), col: col
        });
      }
      if (particles.length > 320) particles.splice(0, particles.length - 320);
    }

    function coinReward(s) {
      if (s >= 60000) return 40;
      if (s >= 40000) return 32;
      if (s >= 25000) return 26;
      if (s >= 15000) return 20;
      if (s >= 8000) return 14;
      if (s >= 4000) return 9;
      if (s >= 1500) return 5;
      if (s >= 400) return 2;
      return 0;
    }
    function addScore(base, x, y, label) {
      var gain = Math.round(base * G.mult * (G.fever ? 2 : 1));
      G.score += gain;
      if (x != null) float(x, y - 16, '+' + gain + (label ? ' ' + label : ''), '#ffffff', 12, 0.8);
      updateHud();
      return gain;
    }
    function bumpGraze() {
      G.grazeCombo += 1;
      G.grazeT = 2.5;
      G.mult = 1 + Math.min(G.grazeCombo, 60) * 0.033;
      if (G.grazeCombo > 0 && G.grazeCombo % 10 === 0) api.sfx.combo(Math.min(8, G.grazeCombo));
      if (!G.fever && G.grazeCombo >= GRAZE_FEVER_AT && G.feverCd <= 0) startFever('GRAZE 40콤보!');
      updateHud();
    }
    function startFever(why) {
      if (G.fever) return;
      G.fever = true;
      G.feverT = FEVER_TIME;
      G.feverCd = 20;
      banner('🔥 FEVER TIME!', why || '');
      api.sfx.power();
      flash();
      updateHud();
    }
    function endFever() {
      G.fever = false;
      G.feverT = 0;
      updateHud();
    }

    /* ---------------- 입력 ---------------- */
    function typing() {
      var a = document.activeElement;
      return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
    }
    function onKeyDown(e) {
      if (typing()) return;
      var k = e.key;
      if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight' || k === ' ') e.preventDefault();
      keys[k] = true;
      if (k === ' ' || k === 'x' || k === 'X') { useBomb(); e.preventDefault(); }
      if (k === 'p' || k === 'P' || k === 'Escape') togglePause();
      if (k === 'Enter' && G.phase === 'ready') startGame();
    }
    function onKeyUp(e) { keys[e.key] = false; }
    function canvasPos(e) {
      var r = cv.getBoundingClientRect();
      var cx = (e.clientX - r.left) / (r.width || 1) * VW;
      var cy = (e.clientY - r.top) / (r.height || 1) * VH;
      return { x: cx, y: cy };
    }
    function onPointerDown(e) {
      if (G.phase !== 'run' || G.paused) return;
      e.preventDefault();
      var p = canvasPos(e);
      drag = { id: e.pointerId, lastX: p.x, lastY: p.y, moved: false };
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    }
    function onPointerMove(e) {
      if (!drag || drag.id !== e.pointerId) return;
      e.preventDefault();
      var p = canvasPos(e);
      // 상대 이동: 손가락이 화면을 가리지 않게 드래그한 만큼만 기체를 이동
      player.x = clamp(player.x + (p.x - drag.lastX), 16, VW - 16);
      player.y = clamp(player.y + (p.y - drag.lastY), 60, VH - 24);
      drag.lastX = p.x; drag.lastY = p.y; drag.moved = true;
    }
    function onPointerUp(e) {
      if (drag && drag.id === e.pointerId) drag = null;
    }
    function togglePause() {
      if (G.phase !== 'run') return;
      G.paused = !G.paused;
      api.sfx.click();
      updateHud();
    }
    function onVis() {
      if (document.hidden && G.phase === 'run' && !G.paused) {
        G.paused = true;
        updateHud();
      }
    }

    /* ---------------- 플레이어 ---------------- */
    function firePlayer() {
      var dmg = G.fever ? SHOT_DMG * 2 : SHOT_DMG;
      var sx = player.x, sy = player.y - 18;
      var sp = 660;
      // 조준 보조: 보스가 좌우로 흔들려도 직선탄이 빗나가지 않게,
      // 발사 시점 보스 위치 쪽으로 살짝 휘어지게 쏨 (모바일 탄막 슈팅 관례).
      // 탄속보다 느리게 휘므로 회피는 그대로 가능하고, 명중률이 크게 오름.
      var aimVx = clamp((boss.x - sx) * 1.1, -120, 120);
      function shot(x, vx) {
        if (pBullets.length >= MAX_PBULLETS) return;
        pBullets.push({ x: x, y: sy, vx: vx, vy: -sp, dmg: dmg, r: 4 });
      }
      if (G.power === 1) { shot(sx, aimVx); }
      else if (G.power === 2) { shot(sx - 8, aimVx * 0.7); shot(sx + 8, aimVx * 0.7); }
      else if (G.power === 3) { shot(sx, aimVx); shot(sx - 10, -40 + aimVx * 0.6); shot(sx + 10, 40 + aimVx * 0.6); }
      else { shot(sx, aimVx); shot(sx - 10, -40 + aimVx * 0.6); shot(sx + 10, 40 + aimVx * 0.6); shot(sx - 18, -90 + aimVx * 0.5); shot(sx + 18, 90 + aimVx * 0.5); }
      if (Math.random() < 0.5) api.sfx.laser();
    }
    function useBomb() {
      if (G.phase !== 'run' || G.paused || player.dead) return;
      if (G.bombs <= 0) { api.sfx.invalid(); return; }
      G.bombs -= 1;
      var cleared = eBullets.length;
      eBullets.length = 0;
      beams.length = 0;
      if (cleared > 0) addScore(cleared * 10, player.x, player.y - 30, '탄 소거');
      if (G.bossState === 'fight') damageBoss(BOMB_DAMAGE, true);
      player.invuln = Math.max(player.invuln, 1.5);
      burst(player.x, player.y, '#7dd7ff', 26, 260, 0.7);
      shake(7, 0.35);
      flash();
      api.sfx.boom(true);
      updateHud();
    }
    function hitPlayer() {
      if (player.invuln > 0 || player.dead || G.phase !== 'run') return;
      if (G.shield) {
        G.shield = false;
        player.invuln = 2;
        eBullets.length = 0;
        banner('🛡 실드 파괴!', '실드가 탄을 막았어요');
        api.sfx.stone();
        burst(player.x, player.y, '#7dd7ff', 20, 220, 0.6);
        updateHud();
        return;
      }
      G.lives -= 1;
      G.grazeCombo = 0; G.grazeT = 0; G.mult = 1;
      if (G.power > 1) G.power -= 1;
      player.invuln = 2.5;
      eBullets.length = 0;
      beams.length = 0;
      burst(player.x, player.y, '#ff5d8f', 30, 300, 0.9);
      shake(9, 0.5);
      flash();
      api.sfx.boom(true);
      if (G.fever) endFever();
      updateHud();
      if (G.lives <= 0) {
        player.dead = true;
        burst(player.x, player.y, '#ffffff', 40, 340, 1.1);
        laterRetry(function () { gameOver(false); }, 900);
      }
    }

    /* ---------------- 탄막 발사기 ----------------
       모든 패턴은 고정 간격 타이머로만 호출됨. 탄속은 플레이어 속도(330)보다
       느리게 잡아 틈을 통과할 시간을 보장함. */
    function eShot(x, y, vx, vy, r, col, kind) {
      if (eBullets.length >= MAX_EBULLETS) eBullets.shift();
      eBullets.push({ x: x, y: y, vx: vx, vy: vy, r: r || 6, col: col || '#ff6b9d', grazed: false, kind: kind || 'orb' });
    }
    function fan(cx, cy, baseAng, n, spread, speed, col, r) {
      // 부채꼴: n발을 spread 라디안 안에 균등 배치. 가운데 한 발을 비워
      // "통과 가능한 틈"을 항상 만듦 (n이 홀수일 때 중앙 생략).
      var k, a;
      for (k = 0; k < n; k++) {
        if (n % 2 === 1 && k === (n - 1) / 2) continue;
        a = baseAng - spread / 2 + spread * (n === 1 ? 0.5 : k / (n - 1));
        eShot(cx, cy, Math.cos(a) * speed, Math.sin(a) * speed, r, col);
      }
    }
    function aimed(cx, cy, n, spread, speed, col, r) {
      var base = Math.atan2(player.y - cy, player.x - cx);
      fan(cx, cy, base, n, spread, speed, col, r);
    }
    function ring(cx, cy, n, speed, rot, col, r) {
      var k;
      for (k = 0; k < n; k++) {
        var a = rot + (TAU * k) / n;
        eShot(cx, cy, Math.cos(a) * speed, Math.sin(a) * speed, r, col);
      }
    }
    function spiralArm(cx, cy, armAngle, speed, col, r) {
      eShot(cx, cy, Math.cos(armAngle) * speed, Math.sin(armAngle) * speed, r, col);
    }

    /* ---------------- 보스 ---------------- */
    function bossDef() { return BOSSES[G.bossIdx]; }
    function spawnBoss(idx) {
      var def = BOSSES[idx];
      G.bossIdx = idx;
      G.bossPhase = 1;
      G.bossMaxHp = def.hp;
      G.bossHp = def.hp;
      G.bossState = 'enter';
      G.bossStateT = 0;
      G.fever = false; G.feverT = 0; G.feverCd = 0; G.feverByHp = false;
      boss.x = VW / 2; boss.y = -80;
      boss.tx = VW / 2; boss.ty = 132;
      boss.r = def.bodyR;
      boss.fireT = 0; boss.spiralA = 0; boss.ringRot = 0;
      boss.laserT = 0; boss.laserState = 0;
      eBullets.length = 0;
      beams.length = 0;
      setBossHud();
      banner(def.icon + ' ' + def.name, def.sub + ' — ' + def.desc);
      api.sfx.alarm();
    }
    function phaseOf(hpFrac) {
      if (hpFrac > 0.66) return 1;
      if (hpFrac > 0.33) return 2;
      return 3;
    }
    function damageBoss(dmg, silent) {
      if (G.bossState !== 'fight' && G.bossState !== 'transit') return;
      G.bossHp -= dmg;
      boss.flash = 0.08;
      var frac = clamp(G.bossHp / G.bossMaxHp, 0, 1);
      var ph = phaseOf(frac);
      if (G.bossHp <= 0) {
        killBoss();
        return;
      }
      if (ph !== G.bossPhase) {
        G.bossPhase = ph;
        enterTransit();
        return;
      }
      // FEVER: 보스 체력 25% 이하에서 한 번 발동
      if (!G.fever && !G.feverByHp && frac <= 0.25) {
        G.feverByHp = true;
        startFever('보스 체력 25%!');
      }
      if (!silent) updateHud();
      else updateHud();
    }
    function enterTransit() {
      G.bossState = 'transit';
      G.bossStateT = 0;
      eBullets.length = 0;
      beams.length = 0;
      banner('⚠ PHASE ' + G.bossPhase, bossDef().name + ' 패턴이 바뀝니다!');
      api.sfx.alarm();
      burst(boss.x, boss.y, bossDef().col, 24, 240, 0.7);
      dropPowerup(boss.x, boss.y + 30);
      setBossHud();
    }
    function killBoss() {
      var def = bossDef();
      G.bossState = 'dying';
      G.bossStateT = 0;
      G.kills += 1;
      eBullets.length = 0;
      beams.length = 0;
      var bonus = def.score + G.lives * 500 + G.bombs * 200;
      addScore(bonus, boss.x, boss.y + 40, '보스 처치!');
      burst(boss.x, boss.y, def.col, 46, 380, 1.2);
      burst(boss.x, boss.y, '#ffffff', 24, 300, 1.0);
      shake(10, 0.6);
      flash();
      api.sfx.boom(true);
      api.addCoins(Math.min(10, 4 + G.kills * 2), '보스 처치');
      dropPowerup(boss.x - 40, boss.y + 20);
      dropPowerup(boss.x + 40, boss.y + 20);
      setBossHud();
    }
    function dropPowerup(x, y) {
      var type = POWER_TYPES[Math.floor(Math.random() * POWER_TYPES.length)];
      powerups.push({ x: clamp(x, 24, VW - 24), y: y, vy: 95, type: type, t: 0 });
    }
    function bossTick(dt) {
      var def = bossDef();
      boss.angle += dt * 1.4;
      // 보스 이동: 좌우 사인파 + 살짝 상하. 플레이어 위치를 어느 정도 따라감.
      var sway = Math.sin(G.t * 0.55 + G.bossIdx * 2.1) * 110;
      boss.tx = clamp(VW / 2 + sway, 70, VW - 70);
      boss.ty = 132 + Math.sin(G.t * 0.8) * 22;
      if (G.bossState === 'enter') {
        boss.y += (boss.ty - boss.y) * Math.min(1, dt * 2.2);
        boss.x += (boss.tx - boss.x) * Math.min(1, dt * 1.5);
        if (Math.abs(boss.y - boss.ty) < 6) {
          G.bossState = 'fight';
          G.bossStateT = 0;
          banner('FIGHT!', def.name + ' — PHASE 1');
        }
        return;
      }
      if (G.bossState === 'transit') {
        boss.x += (boss.tx - boss.x) * Math.min(1, dt * 2);
        boss.y += (boss.ty - boss.y) * Math.min(1, dt * 2);
        G.bossStateT += dt;
        if (G.bossStateT >= 1.1) {
          G.bossState = 'fight';
          G.bossStateT = 0;
        }
        return;
      }
      if (G.bossState === 'dying') {
        G.bossStateT += dt;
        if (Math.random() < 0.35) burst(boss.x + rand(-40, 40), boss.y + rand(-36, 36), def.col, 4, 200, 0.5);
        if (G.bossStateT >= 1.4) {
          if (G.bossIdx < 2) {
            G.interT = 1.6;
            G.bossState = 'idle';
            banner('보스 처치!', '다음 보스가 옵니다…');
            api.sfx.win();
          } else {
            gameOver(true);
          }
        }
        return;
      }
      // fight 상태: 이동 + 패턴
      boss.x += (boss.tx - boss.x) * Math.min(1, dt * 1.6);
      boss.y += (boss.ty - boss.y) * Math.min(1, dt * 1.6);
      bossPattern(dt, def);
    }

    function spd(v) { return v * (G.fever ? 0.9 : 1); }
    function bossPattern(dt, def) {
      var bx = boss.x, by = boss.y + boss.r * 0.5;
      var ph = G.bossPhase;
      boss.fireT += dt;
      boss.laserT += dt;

      if (G.bossIdx === 0) {
        /* 와이번: 부채꼴 + 조준탄 */
        if (ph === 1) {
          if (boss.fireT >= 1.1) {
            boss.fireT = 0;
            fan(bx, by, Math.PI / 2, 5, 0.9, spd(150), def.col, 6);
            api.sfx.fire();
          }
        } else if (ph === 2) {
          if (boss.fireT >= 0.85) {
            boss.fireT = 0;
            if (Math.floor(G.t * 2) % 2 === 0) aimed(bx, by, 3, 0.35, spd(210), '#ffd23f', 6);
            else fan(bx, by, Math.PI / 2, 7, 1.2, spd(165), def.col, 6);
            api.sfx.fire();
          }
        } else {
          if (boss.fireT >= 0.7) {
            boss.fireT = 0;
            fan(bx, by, Math.PI / 2, 7, 1.15, spd(190), def.col, 6);
            api.sfx.fire();
          }
          if (boss.laserT >= 2.2) {
            boss.laserT = 0;
            aimed(bx, by, 5, 0.5, spd(230), '#ffd23f', 6);
          }
        }
      } else if (G.bossIdx === 1) {
        /* 스파이럴 퀸: 나선 + 링 */
        if (ph === 1) {
          if (boss.fireT >= 0.16) {
            boss.fireT = 0;
            boss.spiralA += 0.42;
            spiralArm(bx, by, boss.spiralA, spd(130), def.col, 6);
            spiralArm(bx, by, boss.spiralA + Math.PI, spd(130), '#e0aaff', 6);
          }
        } else if (ph === 2) {
          if (boss.fireT >= 0.13) {
            boss.fireT = 0;
            boss.spiralA += 0.36;
            var k;
            for (k = 0; k < 3; k++) spiralArm(bx, by, boss.spiralA + (TAU * k) / 3, spd(140), k === 0 ? def.col : '#e0aaff', 6);
          }
          if (boss.laserT >= 3.0) {
            boss.laserT = 0;
            boss.ringRot += 0.35;
            ring(bx, by, 14, spd(150), boss.ringRot, '#ffffff', 6);
            api.sfx.fire();
          }
        } else {
          if (boss.fireT >= 0.11) {
            boss.fireT = 0;
            boss.spiralA += 0.5;
            spiralArm(bx, by, boss.spiralA, spd(155), def.col, 6);
            spiralArm(bx, by, boss.spiralA + Math.PI, spd(155), '#e0aaff', 6);
          }
          if (boss.laserT >= 2.4) {
            boss.laserT = 0;
            aimed(bx, by, 3, 0.3, spd(220), '#ffd23f', 6);
          }
        }
      } else {
        /* 코어 타이탄: 조준탄 + 링 + 예고 레이저 */
        if (ph === 1) {
          if (boss.fireT >= 0.9) {
            boss.fireT = 0;
            aimed(bx, by, 5, 0.55, spd(220), def.col, 6);
            api.sfx.fire();
          }
          if (boss.laserT >= 3.2) {
            boss.laserT = 0;
            boss.ringRot += 0.3;
            ring(bx, by, 16, spd(150), boss.ringRot, '#ffffff', 6);
          }
        } else if (ph === 2) {
          laserCycle(dt, 4.5);
          if (boss.fireT >= 1.2) {
            boss.fireT = 0;
            fan(bx, by, Math.PI / 2, 5, 1.0, spd(170), def.col, 6);
            api.sfx.fire();
          }
        } else {
          laserCycle(dt, 5.0);
          if (boss.fireT >= 0.75) {
            boss.fireT = 0;
            aimed(bx, by, 3, 0.35, spd(240), '#ffd23f', 6);
            api.sfx.fire();
          }
          if (boss.laserT >= 2.8) {
            boss.laserT = 0;
            boss.ringRot += 0.42;
            ring(bx, by, 10, spd(160), boss.ringRot, '#ffffff', 6);
          }
        }
      }
    }
    function laserCycle(dt, cycle) {
      // 레이저 상태머신: 0 대기 → 1 예고(0.8초, 조준 고정) → 2 발사(0.45초) → 0
      if (boss.laserState === 0) {
        if (boss.laserT >= cycle) {
          boss.laserState = 1;
          boss.laserT = 0;
          boss.laserAng = Math.atan2(player.y - boss.y, player.x - boss.x);
          api.sfx.danger();
        }
      } else if (boss.laserState === 1) {
        if (boss.laserT >= 0.8) {
          boss.laserState = 2;
          boss.laserT = 0;
          var len = 1000;
          var x2 = boss.x + Math.cos(boss.laserAng) * len;
          var y2 = boss.y + Math.sin(boss.laserAng) * len;
          beams.push({
            x1: boss.x, y1: boss.y, x2: x2, y2: y2,
            ang: boss.laserAng, t: 0, ttl: 0.45, col: '#ff3b30'
          });
          api.sfx.fire();
          shake(4, 0.2);
        }
      } else if (boss.laserState === 2) {
        if (boss.laserT >= 0.45) {
          boss.laserState = 0;
          boss.laserT = 0;
        }
      }
    }

    /* ---------------- 업데이트 ---------------- */
    function update(dt) {
      G.t += dt;
      if (G.phase !== 'run') return;
      if (G.paused) return;
      G.runT += dt;
      if (G.feverCd > 0) G.feverCd -= dt;
      if (G.fever) {
        G.feverT -= dt;
        if (G.feverT <= 0) endFever();
      }
      if (G.grazeT > 0) {
        G.grazeT -= dt;
        if (G.grazeT <= 0) { G.grazeCombo = 0; G.mult = 1; updateHud(); }
      }
      if (player.invuln > 0) player.invuln -= dt;
      if (G.shakeT > 0) G.shakeT -= dt;

      // 보스 사이 휴식
      if (G.bossState === 'idle' && G.interT > 0) {
        G.interT -= dt;
        if (G.interT <= 0) spawnBoss(G.bossIdx + 1);
      }

      // 파워업 자동 드롭: 20초마다 하나 (타이머 기반, 확률 아님)
      if (G.bossState === 'fight') {
        G.dropT += dt;
        if (G.dropT >= 20) {
          G.dropT = 0;
          dropPowerup(rand(60, VW - 60), 60);
        }
      }

      updatePlayer(dt);
      bossTick(dt);
      updatePBullets(dt);
      updateEBullets(dt);
      updateBeams(dt);
      updatePowerups(dt);
      updateParticles(dt);
      updateFloats(dt);
      updateStars(dt);
      if (G.hintT < 6) {
        G.hintT += dt;
        if (G.hintT >= 6) elHint.classList.add('is-fade');
      }
    }
    function updatePlayer(dt) {
      if (player.dead) return;
      var sp = (keys['Shift'] || keys['ShiftLeft'] || keys['ShiftRight']) ? FOCUS_SPEED : PLAYER_SPEED;
      var mx = 0, my = 0;
      if (keys['ArrowLeft'] || keys['a'] || keys['A']) mx -= 1;
      if (keys['ArrowRight'] || keys['d'] || keys['D']) mx += 1;
      if (keys['ArrowUp'] || keys['w'] || keys['W']) my -= 1;
      if (keys['ArrowDown'] || keys['s'] || keys['S']) my += 1;
      if (mx !== 0 && my !== 0) { mx *= 0.7071; my *= 0.7071; }
      player.x = clamp(player.x + mx * sp * dt, 16, VW - 16);
      player.y = clamp(player.y + my * sp * dt, 60, VH - 24);
      player.tilt = clamp(mx * 0.35, -0.35, 0.35);
      // 자동 발사
      player.fireT -= dt;
      if (player.fireT <= 0 && G.bossState === 'fight') {
        player.fireT = FIRE_INTERVAL;
        firePlayer();
      }
    }
    function updatePBullets(dt) {
      var k, b;
      for (k = pBullets.length - 1; k >= 0; k--) {
        b = pBullets[k];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.y < -20 || b.x < -20 || b.x > VW + 20) { pBullets.splice(k, 1); continue; }
        // 보스 피격
        if (G.bossState === 'fight' || G.bossState === 'transit') {
          var rr = boss.r + b.r;
          if (dist2(b.x, b.y, boss.x, boss.y) < rr * rr) {
            pBullets.splice(k, 1);
            addScore(10, null, null); // 보스 명중 점수 (조용히, 플로팅 텍스트 없음)
            damageBoss(b.dmg);
            burst(b.x, b.y, '#ffffff', 2, 120, 0.25);
            continue;
          }
        }
      }
    }
    function updateEBullets(dt) {
      var k, b;
      for (k = eBullets.length - 1; k >= 0; k--) {
        b = eBullets[k];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        // 화면 밖으로 나가면 제거 (여유 30px)
        if (b.x < -30 || b.x > VW + 30 || b.y < -30 || b.y > VH + 30) { eBullets.splice(k, 1); continue; }
        if (player.dead) continue;
        var d2 = dist2(b.x, b.y, player.x, player.y);
        var hitR = b.r + PLAYER_R;
        if (d2 < hitR * hitR) {
          if (player.invuln <= 0) {
            eBullets.splice(k, 1);
            hitPlayer();
            // hitPlayer()가 탄막을 전부 비우므로 루프를 즉시 종료해야 함
            // (계속 돌면 비어버린 배열에 접근해 예외 발생)
            return;
          }
        } else if (!b.grazed && d2 < GRAZE_R * GRAZE_R) {
          b.grazed = true;
          addScore(5, b.x, b.y - 10, 'GRAZE');
          bumpGraze();
          if (Math.random() < 0.4) api.sfx.graze();
        }
      }
    }
    function updateBeams(dt) {
      var k, bm;
      for (k = beams.length - 1; k >= 0; k--) {
        bm = beams[k];
        bm.t += dt;
        if (bm.t >= bm.ttl) { beams.splice(k, 1); continue; }
        // 레이저 충돌: 플레이어 중심과 선분 사이 거리
        if (!player.dead && player.invuln <= 0) {
          var d = distPointSeg(player.x, player.y, bm.x1, bm.y1, bm.x2, bm.y2);
          if (d < 13 + PLAYER_R) {
            hitPlayer();
            // hitPlayer()가 레이저를 전부 비우므로 루프 즉시 종료
            return;
          }
        }
      }
    }
    function distPointSeg(px, py, x1, y1, x2, y2) {
      var dx = x2 - x1, dy = y2 - y1;
      var len2 = dx * dx + dy * dy;
      var t = len2 === 0 ? 0 : clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
      var cx = x1 + t * dx, cy = y1 + t * dy;
      return Math.sqrt(dist2(px, py, cx, cy));
    }
    function updatePowerups(dt) {
      var k, p;
      for (k = powerups.length - 1; k >= 0; k--) {
        p = powerups[k];
        p.t += dt;
        p.y += p.vy * dt;
        p.x += Math.sin(p.t * 3) * 20 * dt;
        if (p.y > VH + 20) { powerups.splice(k, 1); continue; }
        if (!player.dead && dist2(p.x, p.y, player.x, player.y) < 26 * 26) {
          powerups.splice(k, 1);
          collectPowerup(p.type);
        }
      }
    }
    function collectPowerup(type) {
      if (type === 'P') {
        if (G.power < 4) { G.power += 1; float(player.x, player.y - 24, 'POWER UP!', '#c9a6ff', 13, 0.9); }
        else addScore(500, player.x, player.y - 24, 'MAX POWER');
        api.sfx.power();
      } else if (type === 'S') {
        if (!G.shield) { G.shield = true; float(player.x, player.y - 24, '실드 획득!', '#7dd7ff', 13, 0.9); }
        else addScore(500, player.x, player.y - 24, '실드 보너스');
        api.sfx.coin();
      } else if (type === 'B') {
        if (G.bombs < 3) { G.bombs += 1; float(player.x, player.y - 24, '폭탄 +1!', '#7dd7ff', 13, 0.9); }
        else addScore(500, player.x, player.y - 24, '폭탄 보너스');
        api.sfx.coin();
      }
      updateHud();
    }
    function updateParticles(dt) {
      var k, p;
      for (k = particles.length - 1; k >= 0; k--) {
        p = particles[k];
        p.life += dt;
        if (p.life >= p.ttl) { particles.splice(k, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= (1 - dt * 1.5);
        p.vy *= (1 - dt * 1.5);
      }
    }
    function updateFloats(dt) {
      var k, f;
      for (k = floats.length - 1; k >= 0; k--) {
        f = floats[k];
        f.t += dt;
        if (f.t >= f.ttl) { floats.splice(k, 1); continue; }
        f.y -= 34 * dt;
      }
    }
    function updateStars(dt) {
      var k, st;
      for (k = 0; k < stars.length; k++) {
        st = stars[k];
        st.y += st.sp * dt;
        if (st.y > VH + 2) { st.y = -2; st.x = Math.random() * VW; }
      }
    }

    /* ---------------- 렌더 ---------------- */
    function render() {
      ctx.setTransform(cv.width / VW, 0, 0, cv.height / VH, 0, 0);   // v3.9 — 가상 480×854 → 실제 비트맵 비율로 스케일
      var shx = 0, shy = 0;
      if (G.shakeT > 0) {
        shx = rand(-G.shakeMag, G.shakeMag) * (G.shakeT / 0.5);
        shy = rand(-G.shakeMag, G.shakeMag) * (G.shakeT / 0.5);
      }
      ctx.save();
      ctx.translate(shx, shy);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(-12, -12, VW + 24, VH + 24);

      // 배경 별
      var k, st;
      for (k = 0; k < stars.length; k++) {
        st = stars[k];
        ctx.globalAlpha = st.a * (0.6 + 0.4 * Math.sin(G.t * 2 + st.tw));
        ctx.fillStyle = '#dfeaff';
        ctx.fillRect(st.x, st.y, st.sz, st.sz);
      }
      ctx.globalAlpha = 1;

      // 레이저 예고선 (발사 전)
      if (G.bossState === 'fight' && boss.laserState === 1) {
        var blink = 0.35 + 0.3 * Math.sin(G.t * 30);
        ctx.strokeStyle = 'rgba(255,59,48,' + blink.toFixed(2) + ')';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(boss.x, boss.y);
        ctx.lineTo(boss.x + Math.cos(boss.laserAng) * 1000, boss.y + Math.sin(boss.laserAng) * 1000);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      drawBoss();
      drawPowerups();
      drawPBullets();
      drawEBullets();
      drawBeams();
      drawPlayer();
      drawParticles();
      drawFloats();
      ctx.restore();

      // 피버 골드 비네트 (그라디언트는 layout에서 캐시한 것 재사용)
      if (G.fever) {
        ctx.fillStyle = feverGrad;
        ctx.fillRect(0, 0, VW, VH);
      }
    }
    function drawBoss() {
      if (G.bossState === 'idle') return;
      var def = bossDef();
      var x = boss.x, y = boss.y;
      // 글로우
      softGlow(x, y, boss.r * 2.4, def.glow, 0.4);
      // 몸통: 다각형 코어 + 링
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(boss.angle * 0.7) * 0.08);
      ctx.fillStyle = def.dark;
      ctx.strokeStyle = def.col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      var sides = 8, k;
      for (k = 0; k <= sides; k++) {
        var a = (TAU * k) / sides + boss.angle * 0.25;
        var rr = boss.r * (k % 2 === 0 ? 1 : 0.82);
        var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 코어 (깜빡임)
      var pulse = 0.7 + 0.3 * Math.sin(G.t * 6);
      softGlow(0, 0, boss.r * 0.55 * pulse, '#ffffff', 0.8);
      ctx.fillStyle = boss.flash > 0 ? '#ffffff' : def.col;
      ctx.beginPath();
      ctx.arc(0, 0, boss.r * 0.28, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, 0, boss.r * 0.12, 0, TAU);
      ctx.fill();
      // 눈 (타이탄은 하나, 나머지는 둘)
      ctx.fillStyle = '#fff';
      if (G.bossIdx === 2) {
        ctx.beginPath(); ctx.arc(0, -boss.r * 0.45, 5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ff3b30';
        ctx.beginPath(); ctx.arc(0, -boss.r * 0.45, 2.5, 0, TAU); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(-boss.r * 0.32, -boss.r * 0.3, 4.5, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(boss.r * 0.32, -boss.r * 0.3, 4.5, 0, TAU); ctx.fill();
        ctx.fillStyle = '#1a0512';
        ctx.beginPath(); ctx.arc(-boss.r * 0.32, -boss.r * 0.3, 2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(boss.r * 0.32, -boss.r * 0.3, 2, 0, TAU); ctx.fill();
      }
      ctx.restore();
      if (boss.flash > 0) boss.flash -= 0.016;
    }
    function drawPlayer() {
      if (player.dead) return;
      var blink = player.invuln > 0 && Math.floor(G.t * 12) % 2 === 0;
      if (blink) ctx.globalAlpha = 0.35;
      var x = player.x, y = player.y;
      // 엔진 불꽃
      var fl = 10 + Math.random() * 8;
      ctx.fillStyle = '#ff9d00';
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 12);
      ctx.lineTo(x, y + 12 + fl);
      ctx.lineTo(x + 5, y + 12);
      ctx.closePath();
      ctx.fill();
      // 기체
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(player.tilt);
      softGlow(0, 0, 34, '#22e6ff', 0.5);
      ctx.fillStyle = '#0b2a4a';
      ctx.strokeStyle = '#22e6ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(11, 10);
      ctx.lineTo(4, 6);
      ctx.lineTo(0, 10);
      ctx.lineTo(-4, 6);
      ctx.lineTo(-11, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22e6ff';
      ctx.beginPath();
      ctx.arc(0, -4, 3.4, 0, TAU);
      ctx.fill();
      ctx.restore();
      // 피격 코어 (작은 점 — 이게 진짜 판정)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, PLAYER_R, 0, TAU);
      ctx.stroke();
      // 집중 모드면 그레이즈 범위 표시
      if (keys['Shift']) {
        ctx.strokeStyle = 'rgba(255,209,102,.35)';
        ctx.beginPath();
        ctx.arc(x, y, GRAZE_R, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function drawPBullets() {
      var k, b;
      var img = bulletSprite('#22e6ff');
      for (k = 0; k < pBullets.length; k++) {
        b = pBullets[k];
        ctx.drawImage(img, b.x - 9, b.y - 9, 18, 18);
      }
    }
    function drawEBullets() {
      var k, b, img, d;
      for (k = 0; k < eBullets.length; k++) {
        b = eBullets[k];
        img = bulletSprite(b.col);
        d = b.r * 4.2;
        ctx.drawImage(img, b.x - d / 2, b.y - d / 2, d, d);
      }
    }
    function drawBeams() {
      var k, bm;
      for (k = 0; k < beams.length; k++) {
        bm = beams[k];
        var a = 0.35 + 0.65 * (1 - bm.t / bm.ttl);
        ctx.strokeStyle = 'rgba(255,59,48,' + a.toFixed(2) + ')';
        ctx.lineWidth = 13;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bm.x1, bm.y1);
        ctx.lineTo(bm.x2, bm.y2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,' + (a * 0.9).toFixed(2) + ')';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bm.x1, bm.y1);
        ctx.lineTo(bm.x2, bm.y2);
        ctx.stroke();
      }
    }
    function drawPowerups() {
      var k, p;
      for (k = 0; k < powerups.length; k++) {
        p = powerups[k];
        var col = p.type === 'P' ? '#c9a6ff' : (p.type === 'S' ? '#7dd7ff' : '#ffd23f');
        softGlow(p.x, p.y, 22, col, 0.6);
        ctx.fillStyle = 'rgba(6,10,20,.85)';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 13, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.font = '900 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.type, p.x, p.y + 0.5);
      }
    }
    function drawParticles() {
      var k, p;
      for (k = 0; k < particles.length; k++) {
        p = particles[k];
        ctx.globalAlpha = Math.max(0, 1 - p.life / p.ttl);
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    function drawFloats() {
      var k, f;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (k = 0; k < floats.length; k++) {
        f = floats[k];
        ctx.globalAlpha = Math.max(0, 1 - f.t / f.ttl);
        ctx.fillStyle = f.col;
        ctx.font = '900 ' + f.size + 'px sans-serif';
        ctx.fillText(f.txt, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------- 게임 흐름 ---------------- */
    function resetGame() {
      G.phase = 'run';
      G.paused = false;
      G.t = 0; G.runT = 0;
      G.score = 0;
      G.grazeCombo = 0; G.grazeT = 0; G.mult = 1;
      G.lives = 3; G.bombs = 2; G.power = 1; G.shield = false;
      G.fever = false; G.feverT = 0; G.feverCd = 0; G.feverByHp = false;
      G.bossIdx = 0; G.bossPhase = 1;
      G.interT = 0; G.dropT = 0;
      G.shakeT = 0; G.shakeMag = 0;
      G.hintT = 0; G.kills = 0;
      player.x = VW / 2; player.y = VH - 130;
      player.invuln = 0; player.fireT = 0; player.dead = false; player.tilt = 0;
      pBullets.length = 0;
      eBullets.length = 0;
      beams.length = 0;
      powerups.length = 0;
      particles.length = 0;
      floats.length = 0;
      boss.laserState = 0; boss.laserT = 0;
      elHint.classList.remove('is-fade');
      var res = root.querySelector('.bb-result');
      if (res) res.parentNode.removeChild(res);
      elReady.hidden = true;
      spawnBoss(0);
      updateHud();
    }
    function startGame() {
      api.sfx.unlock();
      api.sfx.tap();
      api.addPlay();
      resetGame();
    }
    function gameOver(won) {
      if (G.phase === 'over') return;
      G.phase = 'over';
      G.fever = false;
      var isNewBest = api.setBest(G.score);
      var coins = coinReward(G.score);
      if (coins > 0) api.addCoins(coins, won ? '보스 러시 클리어' : '보스 러시');
      if (won) api.sfx.win(); else api.sfx.lose();
      updateHud();
      var title = won ? '🏆 ALL CLEAR!' : '💥 GAME OVER';
      var sub = won
        ? '보스 3연전 클리어! 탄막의 제왕이 되었어요.'
        : '보스 ' + (G.bossIdx + 1) + '에서 격추됐어요. 다시 도전해 보세요!';
      var card = document.createElement('div');
      card.className = 'bb-result';
      card.innerHTML =
        '<div class="bb-result-card">' +
          '<h3>' + title + '</h3>' +
          '<p class="bb-res-sub">' + sub + '</p>' +
          '<div class="bb-res-rows">' +
            '<div class="bb-res-row"><span>점수</span><b>' + U.num(G.score) + '점</b></div>' +
            '<div class="bb-res-row is-best"><span>최고 기록</span><b>' + U.num(Math.max(G.best, G.score)) + '점' + (isNewBest ? ' · NEW!' : '') + '</b></div>' +
            '<div class="bb-res-row"><span>보스 처치</span><b>' + G.kills + ' / 3</b></div>' +
            '<div class="bb-res-row"><span>최대 그레이즈 콤보</span><b>' + G.grazeCombo + '</b></div>' +
            '<div class="bb-res-row"><span>플레이 시간</span><b>' + Math.floor(G.runT) + '초</b></div>' +
            '<div class="bb-res-row"><span>코인</span><b>+' + coins + '</b></div>' +
          '</div>' +
          '<div class="bb-res-btns">' +
            '<button class="gm-btn gm-btn-primary" id="bbAgain" type="button">↻ 다시 도전</button>' +
            '<button class="gm-btn" id="bbPortal" type="button">← 포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(card);
      card.querySelector('#bbAgain').addEventListener('click', function () { startGame(); });
      card.querySelector('#bbPortal').addEventListener('click', function () {
        try { api.back(); } catch (e) { /* 포털 이동 실패 시 무시 */ }
      });
    }

    /* ---------------- 메인 루프 ---------------- */
    function loop(now) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      var dt = 0;
      if (lastNow) dt = Math.min(0.033, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      update(dt);
      render();
    }

    /* ---------------- 이벤트 연결 ---------------- */
    root.querySelector('#bbStart').addEventListener('click', function () { startGame(); });
    elPause.addEventListener('click', function (e) { e.stopPropagation(); togglePause(); });
    elBombBtn.addEventListener('click', function (e) { e.stopPropagation(); useBomb(); });
    cv.addEventListener('pointerdown', onPointerDown);
    cv.addEventListener('pointermove', onPointerMove);
    cv.addEventListener('pointerup', onPointerUp);
    cv.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);

    G.best = api.getBest() || 0;
    layout();
    updateHud();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        var k;
        for (k = 0; k < timers.length; k++) clearTimeout(timers[k]);
        timers.length = 0;
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
        cv.removeEventListener('pointerdown', onPointerDown);
        cv.removeEventListener('pointermove', onPointerMove);
        cv.removeEventListener('pointerup', onPointerUp);
        cv.removeEventListener('pointercancel', onPointerUp);
        if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      },
      pause: function () { if (G.phase === 'run') { G.paused = true; updateHud(); } },
      resume: function () { if (G.phase === 'run') { G.paused = false; lastTs = 0; updateHud(); } },
      resize: function () { layout(); },
      __qa: !window.__GL_QA ? undefined : {
        state: function () {
          return {
            phase: G.phase, paused: G.paused,
            score: G.score, best: api.getBest(),
            lives: G.lives, bombs: G.bombs, power: G.power, shield: G.shield,
            grazeCombo: G.grazeCombo, mult: +G.mult.toFixed(2),
            fever: G.fever, feverT: +G.feverT.toFixed(2),
            bossIdx: G.bossIdx, bossPhase: G.bossPhase,
            bossHp: Math.round(G.bossHp), bossMaxHp: G.bossMaxHp,
            bossState: G.bossState, bossX: Math.round(boss.x), bossY: Math.round(boss.y),
            player: { x: Math.round(player.x), y: Math.round(player.y), invuln: +player.invuln.toFixed(2), dead: player.dead },
            eBullets: eBullets.length, pBullets: pBullets.length,
            beams: beams.length, powerups: powerups.length,
            coins: GL.state.coins,
            size: { cssW: cssW, cssH: cssH, VW: VW, VH: VH, scale: scale },
            readyVisible: !elReady.hidden,
            overlay: !!frameEl.querySelector('.bb-result')
          };
        },
        start: startGame,
        moveTo: function (x, y) { player.x = clamp(x, 16, VW - 16); player.y = clamp(y, 60, VH - 24); },
        setKeys: function (o) { keys = o || {}; },
        damageBoss: function (n) { damageBoss((n || 100) * (G.fever ? 2 : 1)); }, // 플레이어 샷과 동일하게 피버 배수 적용
        killBoss: function () { if (G.bossState === 'fight') { G.bossHp = 1; damageBoss(1); } },
        forcePhase: function (n) { if (G.bossState === 'fight') { G.bossHp = G.bossMaxHp * (n === 2 ? 0.6 : 0.3); damageBoss(1); } },
        setFever: function () { startFever('QA'); },
        giveBomb: function () { G.bombs = Math.min(3, G.bombs + 1); updateHud(); },
        useBomb: useBomb,
        hitPlayer: hitPlayer,
        setLives: function (n) { G.lives = n; updateHud(); },
        spawnBullet: function (x, y, vx, vy) { eShot(x, y, vx, vy, 6, '#ff6b9d'); },
        spawnPowerup: function (type) { powerups.push({ x: player.x, y: player.y - 40, vy: 0, type: type || 'P', t: 0 }); },
        eBullets: function () { return eBullets.length; },
        forceOver: function () { G.lives = 1; player.invuln = 0; hitPlayer(); },
        isOver: function () { return G.phase === 'over'; }
      }
    };
  }

  /* ============================================================
     카드 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#12051f');
    g.addColorStop(0.55, '#04060f');
    g.addColorStop(1, '#0a0a24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var cx = w / 2;
    // 배경 별
    ctx.fillStyle = '#dfeaff';
    var i;
    for (i = 0; i < 20; i++) {
      var bx = ((i * 47.3) % 100) / 100 * w;
      var by = ((i * 83.7) % 100) / 100 * h;
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 700 + i));
      ctx.fillRect(bx, by, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;

    // 보스 (위쪽, 맥동)
    var bossY = h * 0.24;
    var pulse = 1 + 0.06 * Math.sin(t / 300);
    ctx.save();
    ctx.translate(cx, bossY);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#3d0a1e';
    ctx.strokeStyle = '#ff5d8f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    var sides = 8, k;
    for (k = 0; k <= sides; k++) {
      var a = (TAU * k) / sides + t / 2400;
      var rr = w * 0.11 * (k % 2 === 0 ? 1 : 0.82);
      var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff5d8f';
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.03, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 나선 탄막
    var armA = t / 500;
    for (k = 0; k < 16; k++) {
      var aa = armA + (TAU * k) / 16;
      var rad = (k / 16) * h * 0.42 + 8;
      var bx2 = cx + Math.cos(aa) * rad * 0.55;
      var by2 = bossY + 10 + Math.sin(aa) * rad * 0.55 + rad * 0.45;
      if (by2 > h * 0.88) continue;
      ctx.fillStyle = k % 2 === 0 ? '#ff5d8f' : '#e0aaff';
      ctx.beginPath();
      ctx.arc(bx2, by2, w * 0.014, 0, TAU);
      ctx.fill();
    }

    // 플레이어 기체 (좌우로 회피)
    var px2 = cx + Math.sin(t / 420) * w * 0.2;
    var py2 = h * 0.82;
    ctx.fillStyle = '#0b2a4a';
    ctx.strokeStyle = '#22e6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px2, py2 - 12);
    ctx.lineTo(px2 + 9, py2 + 8);
    ctx.lineTo(px2, py2 + 4);
    ctx.lineTo(px2 - 9, py2 + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22e6ff';
    ctx.beginPath();
    ctx.arc(px2, py2 - 2, 2.6, 0, TAU);
    ctx.fill();

    // 플레이어 샷 (위로)
    ctx.strokeStyle = 'rgba(157,243,255,.85)';
    ctx.lineWidth = 2;
    for (i = 0; i < 3; i++) {
      var sy = py2 - 22 - ((t / 14 + i * 26) % 90);
      ctx.beginPath();
      ctx.moveTo(px2, sy);
      ctx.lineTo(px2, sy - 10);
      ctx.stroke();
    }

    // 비네트
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'bullet-boss',
    title: '네온 탄막 보스 러시',
    icon: '🛸',
    genre: 'action',
    accent: '#ff5d8f',
    badge: '탄막 슈팅',
    isNew: false,
    desc: '탄막 슈팅 보스 러시. 보스 3연전의 부채꼴·나선·레이저 탄막을 피하고 반격 — 그레이즈 콤보로 배수 ×3.0, FEVER TIME엔 대미지·점수 ×2.',
    keywords: '탄막 보스 슈팅 우주선 그레이즈 피버 보스러시 bullet boss rush shooter graze fever',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
