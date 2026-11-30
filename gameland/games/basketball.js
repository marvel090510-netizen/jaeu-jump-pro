/* 🏀 네온 스트릿 농구: 아케이드 슈터 (GameLand.register 규격)
   사이드뷰 2.5D 네온 농구 슛 챌린지 — 60fps 캔버스 + WebAudio 신스 효과음
   · 드래그 포물선 조준(점선 미리보기) 또는 원터치 타이밍 게이지 슛
   · 백보드·림 물리 충돌, 그물 흔들림, SWISH(×2) 판정
   · 연속 콤보 → 🔥 ON FIRE(×2 + 불꽃 궤적) · 웨이브(움직이는 골대/바람/황금 공)
   · 60초 타임어택 + 클러치 10초 버저비터 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') return;

  var W = 480, H = 854;
  var GAME_ID = 'basketball';
  var BEST_KEY = 'jaeu.gameland.basketball.v1';
  var TITLE = '네온 스트릿 농구';
  var SUBTITLE = 'ARCADE SHOOTER // 60 FPS';

  var ORANGE = '#ff9a3c', CYAN = '#3ee7ff', MAGENTA = '#ff56d1',
    GOLD = '#ffd166', MINT = '#5affc8', INK = '#eaf2ff', DIM = '#9fb4e8';

  var GRAV = 1500;
  var BALL_R = 13;
  var FLOOR_Y = 742;
  var HAND_X = 112, HAND_Y = 606;          // 공을 든 손 = 슛 시작점
  var RIM_Y = 470, RIM_RX = 34, RIM_RY = 9;
  var HOOP_X = 378;                        // 림 중심 x
  var BOARD_X = 422, BOARD_TOP = 330, BOARD_BOT = 576;   // 백보드 중심·높이(폭 22)
  var GAME_TIME = 60, CLUTCH_T = 10;
  var SPEED_MIN = 665, SPEED_SPAN = 300;
  var AUTO_ANG = 1.2;                      // 타이밍 슛 고정 각(약 69° — 45° 이상 진입각)
  var GAUGE_WIN = 0.055;
  var TAU = Math.PI * 2;

  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  function hash(n) {
    var x = Math.sin(n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  /* ---------------- 스타일 ---------------- */
  function installStyle() {
    var st = document.createElement('style');
    st.textContent = [
      '.bk-root{position:relative;width:100%;height:100%;min-height:320px;display:flex;',
      'align-items:center;justify-content:center;overflow:hidden;',
      'background:radial-gradient(620px 420px at 20% 26%,rgba(255,154,60,.10),transparent 62%),',
      'radial-gradient(620px 420px at 82% 74%,rgba(62,231,255,.10),transparent 62%),',
      'repeating-linear-gradient(90deg,rgba(255,255,255,.028) 0 1px,transparent 1px 58px),',
      '#05081a;',
      'touch-action:none;user-select:none;-webkit-user-select:none}',
      '.bk-root canvas{display:block;touch-action:none}',
      '.bk-root .bk-over{position:absolute;inset:0;z-index:20;display:grid;place-items:center;',
      'padding:16px;background:radial-gradient(600px 400px at 50% 40%,rgba(10,18,36,.72),rgba(4,6,14,.92));',
      'backdrop-filter:blur(6px)}',
      '.bk-root .bk-over[hidden]{display:none!important}',
      '.bk-card{width:min(400px,94%);border-radius:20px;padding:22px 18px 18px;text-align:center;',
      'background:linear-gradient(180deg,rgba(30,26,44,.96),rgba(12,12,26,.98));',
      'border:1px solid rgba(255,154,60,.32);box-shadow:0 30px 70px -30px #000,inset 0 1px 0 rgba(255,255,255,.08);',
      'color:#eaf2ff;font-family:Inter,Pretendard,system-ui,sans-serif}',
      '.bk-card .bk-emoji{font-size:40px;line-height:1;display:block;margin-bottom:6px;',
      'filter:drop-shadow(0 0 18px rgba(255,154,60,.6))}',
      '.bk-card h3{margin:0 0 6px;font-size:21px;letter-spacing:-.03em}',
      '.bk-card p{margin:0 0 12px;font-size:12px;line-height:1.6;color:#b8c6e4}',
      '.bk-card .bk-keys{font-size:11px;color:#8fa3c8;margin:0 0 14px;line-height:1.7}',
      '.bk-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:0 0 12px}',
      '.bk-cell{padding:9px 6px;border-radius:12px;background:rgba(255,255,255,.05);',
      'border:1px solid rgba(255,255,255,.08)}',
      '.bk-cell small{display:block;font-size:9.5px;color:#8fa3c8;margin-bottom:2px}',
      '.bk-cell b{font-size:16px;font-variant-numeric:tabular-nums}',
      '.bk-btns{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}',
      '.bk-btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;',
      'padding:10px 18px;border-radius:12px;font:800 13px Inter,Pretendard,system-ui,sans-serif;',
      'color:#eaf2ff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);cursor:pointer}',
      '.bk-btn:active{transform:scale(.96)}',
      '.bk-btn.primary{color:#20120a;border-color:transparent;',
      'background:linear-gradient(180deg,#ffc57a,#ff8a2b);box-shadow:0 10px 24px -12px rgba(255,138,43,.9)}'
    ].join('');
    document.head.appendChild(st);
    return st;
  }

  /* ---------------- 카드 프리뷰 ---------------- */
  function createPreview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#080a1e'); g.addColorStop(1, '#1c0d22');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var s = Math.min(w / 300, h / 180);
    var cx = w * 0.74, cy = h * 0.36, rx = 26 * s, ry = 8 * s;
    // 조명
    var gl = ctx.createRadialGradient(cx, cy, 2, cx, cy, 110 * s);
    gl.addColorStop(0, 'rgba(255,154,60,.28)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gl; ctx.fillRect(0, 0, w, h);
    // 바닥
    ctx.fillStyle = 'rgba(255,154,60,.16)'; ctx.fillRect(0, h * 0.82, w, 1.5);
    // 백보드
    ctx.strokeStyle = 'rgba(62,231,255,.75)'; ctx.lineWidth = 1.6 * s;
    ctx.strokeRect(cx + rx - 2 * s, cy - 40 * s, 10 * s, 74 * s);
    // 림
    ctx.strokeStyle = ORANGE; ctx.lineWidth = 3 * s;
    ctx.shadowColor = ORANGE; ctx.shadowBlur = 10 * s;
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU); ctx.stroke();
    // 그물
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1 * s;
    for (var i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * rx * 0.42, cy + ry * 0.7);
      ctx.lineTo(cx + i * rx * 0.2, cy + 34 * s);
      ctx.stroke();
    }
    // 궤적 점선
    var p = (t / 1600) % 1;
    for (i = 0; i < 14; i++) {
      var k = i / 13;
      var x = lerp(w * 0.16, cx - 2 * s, k);
      var y = lerp(h * 0.78, cy, k) - Math.sin(k * Math.PI) * h * 0.34;
      ctx.globalAlpha = clamp(1.2 - Math.abs(k - p * 1.2), 0.12, 1) * 0.9;
      ctx.fillStyle = i % 3 ? CYAN : MAGENTA;
      ctx.beginPath(); ctx.arc(x, y, 1.7 * s, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 공
    var bx = (t / 12) % (w * 0.9);
    var by = h * 0.7 - Math.sin((t / 900) * 2) * 6 * s;
    var bg = ctx.createRadialGradient(bx - 2 * s, by - 2 * s, 1, bx, by, 8 * s || 8);
    bg.addColorStop(0, '#ffcf8a'); bg.addColorStop(1, ORANGE);
    ctx.fillStyle = bg;
    ctx.shadowColor = ORANGE; ctx.shadowBlur = 12 * s;
    ctx.beginPath(); ctx.arc(bx, by, 7 * s, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
  }

  /* ---------------- 본체 ---------------- */
  function mount(root, api) {
    var styleEl = installStyle();
    var wrap = document.createElement('div');
    wrap.className = 'bk-root';
    var cv = document.createElement('canvas');
    wrap.appendChild(cv);
    root.appendChild(wrap);
    var ctx = cv.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var scale = 1;

    var U = GL.U;
    var num = function (n) { return U.num(Math.round(n)); };

    function sfx(name, arg) {
      try {
        if (!api || !api.sfx) return;
        var f = api.sfx[name];
        if (typeof f === 'function') f.call(api.sfx, arg);
      } catch (e) { }
    }

    var alive = true, raf = 0, lastTs = 0, destroyed = false, timers = [], listeners = [];
    var particles = new GL.fx.Particles(260);
    var shaker = new GL.fx.Shaker();

    function on(el, type, fn, opts) {
      el.addEventListener(type, fn, opts || false);
      listeners.push(function () { el.removeEventListener(type, fn, opts || false); });
    }
    function later(fn, ms) {
      var id = setTimeout(function () {
        var i = timers.indexOf(id);
        if (i >= 0) timers.splice(i, 1);
        if (!alive) return;
        if (G.paused) { later(fn, 120); return; }   // 일시정지 중에는 진행하지 않는다
        fn();
      }, ms);
      timers.push(id);
      return id;
    }
    function cancelAll() {
      timers.forEach(function (id) { clearTimeout(id); });
      timers.length = 0;
    }

    /* ---------- 상태 ---------- */
    var G = {
      phase: 'ready',       // ready | run | over
      paused: false,
      time: GAME_TIME,
      score: 0, made: 0, shots: 0, combo: 0, maxCombo: 0, swishes: 0, best: 0,
      wave: 1, feverT: 0, clutch: false, pendingEnd: false,
      hoopOff: 0, hoopPh: 0, wind: 0, windT: 0, windOverride: null,
      ball: null, aim: null, gauge: null, golden: false, aimReady: false,
      shotAnim: 0, netAnim: 0, buzzerT: -1, tickT: 0, endT: 0,
      overData: null
    };
    var banners = [], pops = [];
    var crowd = [];
    var stars = [];
    (function seedDeco() {
      for (var i = 0; i < 118; i++) {
        crowd.push({ x: hash(i * 3.7) * W, y: 60 + hash(i * 9.1) * 118, r: 1 + hash(i * 5.3) * 2.1, a: 0.1 + hash(i * 1.7) * 0.4, ph: hash(i) * TAU });
      }
      for (i = 0; i < 26; i++) {
        stars.push({ x: hash(i * 11.3) * W, y: hash(i * 4.9) * 240, r: 0.8 + hash(i * 7.1) * 1.2 });
      }
    })();

    var save = { plays: 0, best: 0, makes: 0, swishes: 0, bestCombo: 0, games: 0 };
    try {
      var raw = localStorage.getItem(BEST_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          save.plays = Number(o.plays) || 0;
          save.best = Number(o.best) || 0;
          save.makes = Number(o.makes) || 0;
          save.swishes = Number(o.swishes) || 0;
          save.bestCombo = Number(o.bestCombo) || 0;
          save.games = Number(o.games) || 0;
        }
      }
    } catch (e) { }
    function persist() { try { localStorage.setItem(BEST_KEY, JSON.stringify(save)); } catch (e) { } }
    try { G.best = api.getBest() || save.best || 0; } catch (e) { G.best = save.best || 0; }
    if (save.best > G.best) G.best = save.best;

    /* ---------- 웨이브 설정 ---------- */
    var WAVE = [
      { amp: 0, spd: 0, wind: 0 },
      { amp: 0, spd: 0, wind: 0 },
      { amp: 18, spd: 0.85, wind: 0 },
      { amp: 26, spd: 1.05, wind: 26 },
      { amp: 34, spd: 1.25, wind: 40 },
      { amp: 42, spd: 1.45, wind: 56 },
      { amp: 50, spd: 1.65, wind: 72 },
      { amp: 56, spd: 1.85, wind: 88 },
      { amp: 60, spd: 2.05, wind: 104 }
    ];
    function cfg() { return WAVE[Math.min(G.wave, WAVE.length - 1)]; }

    function hoopCx() { return HOOP_X + G.hoopOff; }

    /* ---------- 탄도 계산 ---------- */
    function launchVel(angle, power) {
      var sp = SPEED_MIN + clamp(power, 0, 1) * SPEED_SPAN;
      return { vx: Math.cos(angle) * sp, vy: -Math.sin(angle) * sp, sp: sp };
    }
    // 림 평면을 아래로 지나갈 때의 x (없으면 null)
    function crossX(angle, power, wind) {
      var v = launchVel(angle, power);
      var x = HAND_X, y = HAND_Y, vx = v.vx, vy = v.vy, dt = 1 / 240, t = 0;
      while (t < 4) {
        var py = y;
        vy += GRAV * dt; vx += wind * dt; x += vx * dt; y += vy * dt; t += dt;
        if (py < RIM_Y && y >= RIM_Y && vy > 0) return x;
        if (y > FLOOR_Y + 60 || x > W + 80 || x < -80) return null;
      }
      return null;
    }
    function solvePower(targetX, angle, wind) {
      var best = null, bestD = 1e9, i, p, c, d;
      for (i = 0; i <= 40; i++) {
        p = 0.16 + i * 0.021;
        c = crossX(angle, p, wind);
        if (c == null) continue;
        d = Math.abs(c - targetX);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best == null) return null;
      for (i = -6; i <= 6; i++) {
        p = clamp(best + i * 0.0035, 0.1, 1);
        c = crossX(angle, p, wind);
        if (c == null) continue;
        d = Math.abs(c - targetX);
        if (d < bestD) { bestD = d; best = p; }
      }
      return best;
    }

    /* ---------- 흐름 ---------- */
    function resetGame() {
      cancelAll();
      G.time = GAME_TIME; G.score = 0; G.made = 0; G.shots = 0; G.combo = 0; G.maxCombo = 0;
      G.swishes = 0; G.wave = 1; G.feverT = 0; G.clutch = false; G.pendingEnd = false;
      G.hoopOff = 0; G.hoopPh = 0; G.wind = 0; G.windT = 0; G.windOverride = null;
      G.ball = null; G.aim = null; G.gauge = null; G.shotAnim = 0; G.netAnim = 0;
      G.buzzerT = -1; G.tickT = 0; G.endT = 0; G.overData = null;
      G.golden = false;
      banners.length = 0; pops.length = 0;
      particles.clear();
      shaker.t = 0; shaker.mag = 0;
      hideOverlays();
    }

    function startGame() {
      resetGame();
      G.phase = 'run';
      save.plays++;
      persist();
      try { api.addPlay(); } catch (e) { }
      sfx('power');
      banner('TIP OFF', '60초 안에 최대한 많이 넣어라!', CYAN);
      nextBall(true);
    }

    function nextBall(force) {
      if (!alive || G.phase !== 'run') return;
      if (!force && G.ball) return;          // 아직 날아가는 공은 지우지 않는다
      var golden = false;
      if (G.wave >= 3 && ((G.shots + 1) % 5 === 0 || Math.random() < 0.1)) golden = true;
      if (force) golden = false;
      G.golden = golden;
      G.ball = null;
      G.aim = null;
      G.gauge = null;
      G.aimReady = true;
    }

    function shootFromDrag() {
      var a = G.aim;
      if (!a) return false;
      var dx = HAND_X - a.x, dy = HAND_Y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len < 22 || dy > -8) return false;
      var angle = Math.atan2(-dy, dx);
      angle = clamp(angle, 0.18, 1.48);
      var power = clamp((len - 18) / (H * 0.44), 0.12, 1);
      launch(angle, power);
      return true;
    }
    function launch(angle, power) {
      var v = launchVel(angle, power);
      G.ball = {
        x: HAND_X, y: HAND_Y, vx: v.vx, vy: v.vy, sp: v.sp,
        trail: [], rimHit: false, boardHit: false, resolved: false, age: 0,
        golden: G.golden, flame: G.feverT > 0
      };
      for (var i = 0; i < 6; i++) {
        particles.burst(HAND_X, HAND_Y, 2, { colors: [ORANGE, GOLD], speedMin: 30, speedMax: 130, ttl: 0.4, size: 2, grav: 120, shape: 'spark' });
      }
      G.shots++;
      G.aim = null;
      G.gauge = null;
      G.aimReady = false;
      G.shotAnim = 1;
      G.golden = false;
      sfx('power');
    }
    function startGauge() {
      if (!G.aimReady || G.ball || G.phase !== 'run' || G.paused) return;
      var target = solvePower(hoopCx(), AUTO_ANG, G.wind);
      G.gauge = { v: 0, dir: 1, target: target == null ? 0.62 : target, ok: target != null };
      G.aim = null;
      sfx('click');
    }
    function fireGauge() {
      var g = G.gauge;
      if (!g) return;
      var power = clamp(g.v, 0.12, 1);
      var perfect = Math.abs(power - g.target) <= GAUGE_WIN;
      G.gauge = null;
      launch(AUTO_ANG, power);
      if (perfect) { pops.push({ text: 'PERFECT TIMING', x: HAND_X + 60, y: HAND_Y - 120, t: 0, col: MINT, size: 18 }); }
    }

    function resolveShot(made, swish) {
      var b = G.ball;
      if (!b || b.resolved) return;
      b.resolved = true;
      var mult = 1, labels = [];
      if (swish) { mult *= 2; labels.push('SWISH ×2'); }
      if (b.golden) { mult *= 2; labels.push('GOLD ×2'); }
      if (G.feverT > 0) { mult *= 2; labels.push('ON FIRE ×2'); }
      if (G.clutch || G.pendingEnd) { mult *= 2; labels.push('CLUTCH ×2'); }

      if (made) {
        G.made++;
        G.combo++;
        if (G.combo > G.maxCombo) G.maxCombo = G.combo;
        if (G.combo >= 3) {
          if (G.feverT <= 0) { banner('🔥 ON FIRE', '콤보 ×' + G.combo + ' — 점수 2배!', ORANGE); sfx('fire'); }
          G.feverT = 6;
        }
        var pts = 100 * mult;
        G.score += pts;
        pops.push({ text: '+' + pts, x: hoopCx() - 46, y: RIM_Y - 26, t: 0, col: swish ? GOLD : MINT, size: swish ? 30 : 26 });
        if (labels.length) pops.push({ text: labels.join(' · '), x: hoopCx() - 46, y: RIM_Y - 58, t: 0, col: GOLD, size: 14 });
        G.netAnim = 1;
        shaker.add(swish ? 7 : 4, 0.26);
        particles.burst(hoopCx(), RIM_Y + 26, swish ? 26 : 14, {
          colors: swish ? [GOLD, '#ffffff', ORANGE] : [ORANGE, '#ffd8a8'],
          speedMin: 70, speedMax: swish ? 340 : 210, ttl: 0.6, size: 3, grav: 420, shape: 'spark'
        });
        if (swish) {
          G.swishes++;
          sfx('coin');
          particles.ring(hoopCx(), RIM_Y + 6, 8, 62, GOLD, 0.45, 3);
        } else {
          sfx('combo', G.combo);
        }
        if (G.pendingEnd) {
          banner('BUZZER BEATER!', '종료 직전 득점 +' + pts, GOLD);
          sfx('win');
        }
        var nw = 1 + Math.floor(G.made / 4);
        if (nw > G.wave && nw <= WAVE.length) {
          G.wave = nw;
          later(function () { banner('WAVE ' + G.wave, waveTip(G.wave), CYAN); sfx('power'); }, 420);
        }
      } else {
        G.combo = 0;
        pops.push({ text: 'MISS', x: hoopCx() - 46, y: RIM_Y - 30, t: 0, col: '#ff6c8a', size: 22 });
        sfx('invalid');
      }
      G.ball = null;
      if (G.pendingEnd) {
        later(endGame, made ? 1000 : 620);
      } else {
        later(function () { nextBall(false); }, made ? 520 : 620);
      }
    }

    function waveTip(w) {
      if (w === 2) return '골대가 움직이기 시작합니다';
      if (w === 3) return '바람이 붑니다 — 조준선을 읽어라';
      if (w === 4) return '황금 공(×2)이 등장합니다';
      return '속도가 올라갑니다!';
    }

    function endGame() {
      if (G.phase !== 'run') return;
      G.phase = 'over';
      G.gauge = null;
      G.aim = null;
      G.ball = null;
      cancelAll();
      var sc = Math.round(G.score);
      var isBest = sc > (api.getBest ? (api.getBest() || 0) : 0);
      try { api.setBest(sc); } catch (e) { }
      if (sc > G.best) G.best = sc;
      if (sc > save.best) save.best = sc;
      save.makes += G.made; save.swishes += G.swishes;
      if (G.maxCombo > save.bestCombo) save.bestCombo = G.maxCombo;
      save.games++;
      persist();
      var coins = clamp(Math.round(sc / 90) + Math.floor(G.made / 3), 1, 40);
      try { api.addCoins(coins, '네온 스트릿 농구 점수'); } catch (e) { }
      G.overData = { score: sc, made: G.made, shots: G.shots, maxCombo: G.maxCombo, swishes: G.swishes, coins: coins, best: isBest };
      sfx(sc >= 2000 ? 'win' : 'lose');
      shaker.add(9, 0.4);
      renderResult(G.overData);
    }

    /* ---------- 입력 ---------- */
    function toGame(e) {
      var r = cv.getBoundingClientRect();
      var x = (e.clientX - r.left) / (r.width || 1) * W;
      var y = (e.clientY - r.top) / (r.height || 1) * H;
      return { x: x, y: y };
    }
    function hitPause(p) { return p.x >= W - 60 && p.x <= W - 14 && p.y >= 14 && p.y <= 58; }

    var dragId = null;
    function onDown(e) {
      var p = toGame(e);
      if (e.cancelable) e.preventDefault();
      if (G.phase === 'ready' || G.phase === 'over') return;
      if (hitPause(p)) { togglePause(); return; }
      if (G.paused) return;
      if (G.gauge) { fireGauge(); return; }
      if (G.ball) return;
      dragId = e.pointerId == null ? 'm' : e.pointerId;
      G.aim = { id: dragId, sx: p.x, sy: p.y, x: p.x, y: p.y, moved: 0 };
      try { cv.setPointerCapture(e.pointerId); } catch (er) { }
    }
    function onMove(e) {
      if (!G.aim || G.aim.id !== (e.pointerId == null ? 'm' : e.pointerId)) return;
      var p = toGame(e);
      G.aim.moved = Math.max(G.aim.moved, Math.abs(p.x - G.aim.sx) + Math.abs(p.y - G.aim.sy));
      G.aim.x = p.x; G.aim.y = p.y;
      if (e.cancelable) e.preventDefault();
    }
    function onUp(e) {
      if (!G.aim || G.aim.id !== (e.pointerId == null ? 'm' : e.pointerId)) return;
      var a = G.aim;
      var dx = HAND_X - a.x, dy = HAND_Y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (a.moved < 16 || len < 26 || dy > -8) {
        G.aim = null;
        startGauge();       // 짧은 탭 = 원터치 타이밍 게이지
        return;
      }
      if (!shootFromDrag()) G.aim = null;
    }
    function onCancel(e) {
      if (G.aim && G.aim.id === (e.pointerId == null ? 'm' : e.pointerId)) G.aim = null;
    }

    function typing(e) {
      var t = e.target;
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    }
    function onKey(e) {
      if (typing(e)) return;
      var k = e.key;
      if (k === ' ' || e.code === 'Space' || k === 'Enter') {
        if (e.target && e.target.tagName === 'BUTTON') return;
        e.preventDefault();
        if (G.phase === 'ready') startGame();
        else if (G.phase === 'over') return;
        else if (G.paused) togglePause();
        else if (G.gauge) fireGauge();
        else if (!G.ball) startGauge();
      } else if (k === 'p' || k === 'P' || k === 'Escape') {
        if (G.phase === 'run') togglePause();
      } else if (k === 'r' || k === 'R') {
        if (G.phase !== 'ready') startGame();
      }
    }
    function onVis() {
      if (document.hidden && G.phase === 'run' && !G.paused) togglePause();
    }

    /* ---------- 오버레이 ---------- */
    var overStart = document.createElement('div');
    overStart.className = 'bk-over';
    overStart.innerHTML =
      '<div class="bk-card">' +
      '<span class="bk-emoji">🏀</span>' +
      '<h3>네온 스트릿 농구</h3>' +
      '<p>60초 동안 최대한 많이 넣어라!<br>드래그로 궤적을 조준하거나, 짧게 탭해서 타이밍 게이지로 슛!</p>' +
      '<p class="bk-keys">👆 드래그 = 포물선 조준 · 탭 = 타이밍 게이지<br>' +
      '🎯 림에 안 닿고 들어가면 <b>SWISH ×2</b> · 3연속부터 <b>🔥 ON FIRE ×2</b><br>' +
      '⌨️ PC: Space 타이밍 · R 재시작 · P/Esc 일시정지</p>' +
      '<div class="bk-btns">' +
      '<button class="bk-btn primary" id="bkStart" type="button">게임 시작</button>' +
      '<button class="bk-btn" id="bkHub" type="button">← 허브로</button>' +
      '</div></div>';
    var overPause = document.createElement('div');
    overPause.className = 'bk-over';
    overPause.hidden = true;
    overPause.innerHTML =
      '<div class="bk-card">' +
      '<span class="bk-emoji">⏸</span>' +
      '<h3>일시정지</h3>' +
      '<p>경기 시계가 멈췄습니다.</p>' +
      '<div class="bk-btns">' +
      '<button class="bk-btn primary" id="bkResume" type="button">계속하기</button>' +
      '<button class="bk-btn" id="bkHub2" type="button">← 허브로</button>' +
      '</div></div>';
    var overResult = document.createElement('div');
    overResult.className = 'bk-over';
    overResult.hidden = true;
    wrap.appendChild(overStart);
    wrap.appendChild(overPause);
    wrap.appendChild(overResult);

    function hideOverlays() {
      overStart.hidden = true;
      overPause.hidden = true;
      overResult.hidden = true;
    }
    function togglePause() {
      if (G.phase !== 'run') return;
      G.paused = !G.paused;
      overPause.hidden = !G.paused;
      if (!G.paused) lastTs = 0;
      sfx('click');
    }
    function goHub() { try { if (api && api.back) api.back(); } catch (e) { } }
    function renderResult(d) {
      overResult.innerHTML =
        '<div class="bk-card">' +
        '<span class="bk-emoji">' + (d.best ? '👑' : '🏀') + '</span>' +
        '<h3>' + (d.best ? '최고 기록!' : '경기 종료') + '</h3>' +
        '<p>' + (d.best ? '🎉 최고 점수를 새로 썼어요!' : '60초가 끝났어요. 다시 도전해 보세요!') + '</p>' +
        '<div class="bk-grid">' +
        '<div class="bk-cell"><small>점수</small><b>' + num(d.score) + '</b></div>' +
        '<div class="bk-cell"><small>성공</small><b>' + d.made + '/' + d.shots + '</b></div>' +
        '<div class="bk-cell"><small>최대 콤보</small><b>' + d.maxCombo + '</b></div>' +
        '</div>' +
        '<p style="margin:-2px 0 12px;font-size:11px">SWISH ' + d.swishes + '개 · 최고 기록 ' + num(d.best ? d.score : G.best) + '점 · 🪙 +' + d.coins + '</p>' +
        '<div class="bk-btns">' +
        '<button class="bk-btn primary" id="bkAgain" type="button">다시 하기</button>' +
        '<button class="bk-btn" id="bkHub3" type="button">← 허브로</button>' +
        '</div></div>';
      overResult.hidden = false;
      overResult.querySelector('#bkAgain').addEventListener('click', function () { startGame(); }, { once: true });
      overResult.querySelector('#bkHub3').addEventListener('click', goHub, { once: true });
    }

    on(overStart.querySelector('#bkStart'), 'click', function () { startGame(); });
    on(overStart.querySelector('#bkHub'), 'click', goHub);
    on(overPause.querySelector('#bkResume'), 'click', function () { togglePause(); });
    on(overPause.querySelector('#bkHub2'), 'click', goHub);

    on(cv, 'pointerdown', onDown);
    on(cv, 'pointermove', onMove);
    on(cv, 'pointerup', onUp);
    on(cv, 'pointercancel', onCancel);
    on(window, 'keydown', onKey);
    on(document, 'visibilitychange', onVis);

    /* ---------- 물리 ---------- */
    function stepShot(dt) {
      var b = G.ball;
      if (!b) return;
      var steps = clamp(Math.ceil(dt / 0.005), 1, 10);
      var sdt = dt / steps;
      for (var s = 0; s < steps; s++) {
        if (!G.ball) return;
        var prevY = b.y;
        b.vy += GRAV * sdt;
        b.vx += G.wind * sdt;
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;
        b.age += sdt;

        var cx = hoopCx();
        // 림 (앞·뒤 두 점)
        rimHit(b, cx - RIM_RX, RIM_Y);
        rimHit(b, cx + RIM_RX, RIM_Y);
        // 백보드 (세로 판)
        var bx = BOARD_X + G.hoopOff;
        if (b.x + BALL_R > bx - 11 && b.x < bx + 12 && b.y > BOARD_TOP && b.y < BOARD_BOT && b.vx > 0) {
          b.x = bx - 11 - BALL_R;
          b.vx *= -0.56;
          b.vy *= 0.94;
          b.boardHit = true;
          shaker.add(2.4, 0.12);
          sfx('stone');
          particles.burst(b.x, b.y, 6, { colors: [CYAN, '#ffffff'], speedMin: 40, speedMax: 160, ttl: 0.35, size: 2, grav: 200, shape: 'spark' });
        }
        // 득점 판정: 림 평면을 아래로 통과
        if (!b.resolved && prevY < RIM_Y && b.y >= RIM_Y && b.vy > 0 &&
          b.x > cx - RIM_RX + 7 && b.x < cx + RIM_RX - 7) {
          resolveShot(true, !b.rimHit && !b.boardHit);
          return;
        }
        // 바닥
        if (b.y + BALL_R >= FLOOR_Y) {
          b.y = FLOOR_Y - BALL_R;
          b.vy *= -0.5;
          b.vx *= 0.8;
          if (Math.abs(b.vy) < 90) b.vy = 0;
          if (!b.resolved && b.age > 0.25) { resolveShot(false, false); return; }
        }
        // 천장 / 벽
        if (b.y - BALL_R < 24) { b.y = 24 + BALL_R; b.vy = Math.abs(b.vy) * 0.4; }
        if (b.x - BALL_R < 4) { b.x = 4 + BALL_R; b.vx = Math.abs(b.vx) * 0.5; }
        if (!b.resolved && (b.x > W + 40 || b.x < -40 || b.age > 5)) { resolveShot(false, false); return; }
      }
      // 궤적
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 16) b.trail.shift();
    }
    function rimHit(b, rx, ry) {
      var dx = b.x - rx, dy = b.y - ry;
      var d = Math.sqrt(dx * dx + dy * dy);
      var minD = BALL_R + 4.5;
      if (d >= minD || d === 0) return;
      dx /= d; dy /= d;
      b.x = rx + dx * minD;
      b.y = ry + dy * minD;
      var vn = b.vx * dx + b.vy * dy;
      if (vn < 0) {
        b.vx -= 1.52 * vn * dx;
        b.vy -= 1.52 * vn * dy;
        b.vx *= 0.9; b.vy *= 0.94;
      }
      if (!b.rimHit) {
        sfx('bounce');
        shaker.add(2, 0.1);
        particles.burst(rx, ry, 5, { colors: [ORANGE, GOLD], speedMin: 40, speedMax: 150, ttl: 0.32, size: 2, grav: 240, shape: 'spark' });
      }
      b.rimHit = true;
      G.netAnim = Math.max(G.netAnim, 0.55);
    }

    /* ---------- 업데이트 ---------- */
    function update(dt) {
      if (G.shotAnim > 0) G.shotAnim = Math.max(0, G.shotAnim - dt * 2.2);
      if (G.netAnim > 0) G.netAnim = Math.max(0, G.netAnim - dt * 1.9);
      for (var i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t > 1.25) pops.splice(i, 1); }
      for (i = banners.length - 1; i >= 0; i--) { banners[i].t += dt; if (banners[i].t > 1.7) banners.splice(i, 1); }
      particles.update(dt);
      shaker.update(dt);
      if (G.phase !== 'run' || G.paused) return;

      // 시계
      G.time -= dt;
      if (!G.clutch && G.time <= CLUTCH_T) {
        G.clutch = true;
        banner('CLUTCH TIME', '마지막 10초 — 점수 2배!', GOLD);
        sfx('count', true);
      }
      if (G.time <= 3.2 && G.time > 0) {
        G.tickT += dt;
        if (G.tickT >= 1) { G.tickT -= 1; sfx('tick'); }
      }
      if (G.time <= 0) {
        G.time = 0;
        if (G.buzzerT < 0) { G.buzzerT = 0; sfx('boom', true); banner('BUZZER!', '마지막 공이 날아갑니다', MAGENTA); }
        if (G.ball) { G.pendingEnd = true; }
        else if (!G.pendingEnd) { endGame(); return; }
      }
      if (G.buzzerT >= 0) G.buzzerT += dt;

      if (G.feverT > 0) {
        G.feverT = Math.max(0, G.feverT - dt);
        if (G.feverT === 0) banner('ON FIRE 종료', '콤보를 이어 가세요', DIM);
      }
      // 골대·바람
      var c = cfg();
      G.hoopPh += dt * c.spd;
      G.hoopOff = -c.amp * (0.5 - 0.5 * Math.cos(G.hoopPh));
      G.windT += dt;
      G.wind = G.windOverride != null ? G.windOverride : c.wind * Math.sin(G.windT * 0.55 + 1.2);
      // 게이지 (골대가 움직이므로 목표 창도 따라 움직인다)
      if (G.gauge) {
        G.gauge.v += G.gauge.dir * dt * 0.95;
        if (G.gauge.v >= 1) { G.gauge.v = 1; G.gauge.dir = -1; }
        if (G.gauge.v <= 0) { G.gauge.v = 0; G.gauge.dir = 1; }
        G.gauge.retry = (G.gauge.retry || 0) - dt;
        if (G.gauge.retry <= 0) {
          G.gauge.retry = 0.12;
          var tp = solvePower(hoopCx(), AUTO_ANG, G.wind);
          if (tp != null) G.gauge.target = tp;
        }
      }
      if (G.ball) stepShot(dt);
    }

    /* ---------- 그리기 ---------- */
    function txt(t, x, y, size, col, align, weight) {
      ctx.font = (weight || 800) + ' ' + size + 'px Inter, Pretendard, system-ui, sans-serif';
      ctx.fillStyle = col;
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t, x, y);
    }
    function rr(x, y, w, h, r) {
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    function drawArena(t) {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#060a1e'); g.addColorStop(0.5, '#0c1030'); g.addColorStop(1, '#180b24');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      // HUD 가독성용 상단 스크림
      var sc = ctx.createLinearGradient(0, 0, 0, 190);
      sc.addColorStop(0, 'rgba(4,7,18,.88)'); sc.addColorStop(1, 'rgba(4,7,18,0)');
      ctx.fillStyle = sc; ctx.fillRect(0, 0, W, 190);

      // 스타
      var i;
      for (i = 0; i < stars.length; i++) {
        var s = stars[i];
        ctx.fillStyle = 'rgba(180,220,255,' + (0.12 + 0.2 * (0.5 + 0.5 * Math.sin(t / 900 + i))) + ')';
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
      // 도시 스카이라인 (스트리트 코트 배경)
      var bx0 = -6;
      for (i = 0; i < 14 && bx0 < W; i++) {
        var bw = 26 + hash(i * 2.3) * 46;
        var bh = 44 + hash(i * 5.1) * 132;
        ctx.fillStyle = 'rgba(9,13,32,.92)';
        ctx.fillRect(bx0, 322 - bh, bw, bh);
        ctx.fillStyle = 'rgba(62,231,255,.06)';
        ctx.fillRect(bx0, 322 - bh, bw, 2);
        for (var wy = 322 - bh + 10; wy < 314; wy += 14) {
          for (var wx = bx0 + 6; wx < bx0 + bw - 6; wx += 12) {
            if (hash(wx * 0.7 + wy * 1.3) > 0.66) {
              ctx.fillStyle = hash(wx + wy) > 0.5 ? 'rgba(255,209,102,.32)' : 'rgba(62,231,255,.24)';
              ctx.fillRect(wx, wy, 3, 4);
            }
          }
        }
        bx0 += bw + 5;
      }
      ctx.strokeStyle = 'rgba(255,154,60,.18)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, 322); ctx.lineTo(W, 322); ctx.stroke();

      // 관중석
      for (i = 0; i < crowd.length; i++) {
        var p = crowd[i];
        var pulse = 0.55 + 0.45 * Math.sin(t / 700 + p.ph);
        ctx.fillStyle = (i % 5 === 0 ? 'rgba(255,154,60,' : i % 7 === 0 ? 'rgba(62,231,255,' : 'rgba(150,175,220,');
        ctx.globalAlpha = p.a * pulse;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 스포트라이트
      var beams = [[0.28, CYAN], [0.72, ORANGE]];
      for (i = 0; i < beams.length; i++) {
        var bx = W * beams[i][0], sw = 26 + Math.sin(t / 1300 + i * 2) * 8;
        var lg = ctx.createLinearGradient(bx, 0, bx, 320);
        lg.addColorStop(0, i ? 'rgba(255,154,60,.20)' : 'rgba(62,231,255,.16)');
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(bx - 12, 0); ctx.lineTo(bx + 12, 0);
        ctx.lineTo(bx + sw, 340); ctx.lineTo(bx - sw, 340);
        ctx.closePath(); ctx.fill();
      }

      // 코트 바닥
      var fg = ctx.createLinearGradient(0, FLOOR_Y - 10, 0, H);
      fg.addColorStop(0, '#1b1330'); fg.addColorStop(1, '#0a0716');
      ctx.fillStyle = fg;
      ctx.fillRect(0, FLOOR_Y - 6, W, H - FLOOR_Y + 6);
      ctx.strokeStyle = 'rgba(255,154,60,.75)';
      ctx.lineWidth = 2.5;
      ctx.shadowColor = ORANGE; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.moveTo(0, FLOOR_Y); ctx.lineTo(W, FLOOR_Y); ctx.stroke();
      ctx.shadowBlur = 0;
      // 원근 라인
      ctx.strokeStyle = 'rgba(255,154,60,.12)';
      ctx.lineWidth = 1;
      for (i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(W * 0.5 + i * 40, FLOOR_Y);
        ctx.lineTo(W * 0.5 + i * 132, H);
        ctx.stroke();
      }
      for (i = 1; i <= 4; i++) {
        var yr = FLOOR_Y + i * i * 6;
        ctx.beginPath(); ctx.moveTo(0, yr); ctx.lineTo(W, yr); ctx.stroke();
      }
    }

    function drawHoop(t) {
      var cx = hoopCx(), bx = BOARD_X + G.hoopOff;

      // 기둥
      ctx.strokeStyle = 'rgba(150,175,220,.5)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(bx + 10, BOARD_TOP + 18); ctx.lineTo(W + 10, BOARD_TOP + 18); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + 10, BOARD_BOT - 12); ctx.lineTo(W + 10, BOARD_BOT - 12); ctx.stroke();

      // 백보드
      ctx.fillStyle = 'rgba(14,26,52,.86)';
      ctx.strokeStyle = CYAN; ctx.lineWidth = 3;
      ctx.shadowColor = CYAN; ctx.shadowBlur = 16;
      rr(bx - 11, BOARD_TOP, 22, BOARD_BOT - BOARD_TOP, 3);
      ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      // 백보드 목표 사각형
      ctx.strokeStyle = 'rgba(255,154,60,.92)';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(bx - 8, RIM_Y - 44, 16, 88);

      // 그물
      var wob = Math.sin(G.netAnim * 26) * G.netAnim * 7;
      var drop = 44;
      ctx.strokeStyle = 'rgba(238,247,255,.62)';
      ctx.lineWidth = 1.3;
      var N = 7;
      for (var i = 0; i <= N; i++) {
        var ax = cx - RIM_RX + (RIM_RX * 2 * i / N);
        var ay = RIM_Y + Math.sin((i / N) * Math.PI) * RIM_RY * 0.5;
        var tx2 = cx + (ax - cx) * 0.42 + wob * (i % 2 ? 1 : -1) * 0.6;
        var ty2 = RIM_Y + drop + Math.sin((i / N) * Math.PI) * 4;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tx2, ty2); ctx.stroke();
      }
      for (var r = 1; r <= 3; r++) {
        var k = r / 3.4, yy = RIM_Y + drop * k, hw = RIM_RX * (1 - k * 0.58);
        ctx.beginPath();
        ctx.ellipse(cx + wob * 0.4 * k, yy, hw, RIM_RY * (1 - k * 0.35), 0, 0, Math.PI);
        ctx.stroke();
      }

      // 림
      ctx.strokeStyle = ORANGE;
      ctx.lineWidth = 5.5;
      ctx.shadowColor = ORANGE; ctx.shadowBlur = G.netAnim > 0 ? 26 : 15;
      ctx.beginPath(); ctx.ellipse(cx, RIM_Y, RIM_RX, RIM_RY, 0, 0, TAU); ctx.stroke();
      ctx.shadowBlur = 0;
      // 네온 점
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t / 220);
      ctx.beginPath(); ctx.arc(cx - RIM_RX, RIM_Y, 3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + RIM_RX, RIM_Y, 3, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawPlayer(t) {
      var arm = G.shotAnim;
      ctx.save();
      ctx.strokeStyle = 'rgba(62,231,255,.9)';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.shadowColor = CYAN; ctx.shadowBlur = 12;
      // 다리
      ctx.beginPath(); ctx.moveTo(82, 700); ctx.lineTo(66, FLOOR_Y - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(82, 700); ctx.lineTo(98, FLOOR_Y - 2); ctx.stroke();
      // 몸통
      ctx.beginPath(); ctx.moveTo(82, 700); ctx.lineTo(84, 642); ctx.stroke();
      // 머리
      ctx.fillStyle = 'rgba(62,231,255,.92)';
      ctx.beginPath(); ctx.arc(80, 618, 10, 0, TAU); ctx.fill();
      // 슛 팔
      var hx = HAND_X + arm * 8, hy = HAND_Y - 6 - arm * 18;
      ctx.beginPath(); ctx.moveTo(84, 652); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.restore();
    }

    function drawTrail() {
      var b = G.ball;
      if (!b) return;
      for (var i = 0; i < b.trail.length; i++) {
        var p = b.trail[i], k = i / b.trail.length;
        ctx.globalAlpha = k * 0.5;
        ctx.fillStyle = b.flame ? (i % 2 ? GOLD : ORANGE) : (b.golden ? GOLD : CYAN);
        ctx.beginPath(); ctx.arc(p.x, p.y, BALL_R * (0.28 + k * 0.62), 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawBallBody(x, y, r, golden) {
      var g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, 2, x, y, r + 3);
      if (golden) { g.addColorStop(0, '#fff6cf'); g.addColorStop(0.6, GOLD); g.addColorStop(1, '#c98b10'); }
      else { g.addColorStop(0, '#ffd39a'); g.addColorStop(0.62, ORANGE); g.addColorStop(1, '#c25a10'); }
      ctx.fillStyle = g;
      ctx.shadowColor = golden ? GOLD : ORANGE;
      ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(70,24,0,.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(x, y, r - 0.5, 0, TAU); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - r + 1); ctx.quadraticCurveTo(x + r * 0.7, y, x, y + r - 1); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - r + 1); ctx.quadraticCurveTo(x - r * 0.7, y, x, y + r - 1); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - r + 1, y); ctx.quadraticCurveTo(x, y - r * 0.42, x + r - 1, y); ctx.stroke();
    }

    function drawBall(t) {
      var b = G.ball;
      if (b) {
        drawBallBody(b.x, b.y, BALL_R, b.golden);
        if (b.flame) {
          for (var i = 0; i < 4; i++) {
            var a = t / 120 + i * 1.7;
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = i % 2 ? GOLD : '#ff5f1f';
            ctx.beginPath();
            ctx.arc(b.x + Math.cos(a) * 9, b.y + Math.sin(a) * 9 - 4, 3.4, 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      } else if (G.phase === 'run' && G.aimReady) {
        // 손에 든 공
        ctx.shadowColor = G.golden ? GOLD : ORANGE;
        ctx.shadowBlur = 10 + Math.sin(t / 260) * 4;
        drawBallBody(HAND_X, HAND_Y, BALL_R + 1, G.golden);
        ctx.shadowBlur = 0;
        if (G.golden) {
          ctx.strokeStyle = 'rgba(255,240,180,.9)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(HAND_X, HAND_Y, BALL_R + 7 + Math.sin(t / 200) * 2, 0, TAU); ctx.stroke();
        }
      }
    }

    function drawAim() {
      var a = G.aim;
      if (!a || G.ball) return;
      var dx = HAND_X - a.x, dy = HAND_Y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      if (len < 12) return;
      var angle = Math.atan2(-dy, dx);
      if (angle < 0.05) angle = 0.05;
      var power = clamp((len - 18) / (H * 0.44), 0.12, 1);
      var v = launchVel(angle, power);
      var x = HAND_X, y = HAND_Y, vx = v.vx, vy = v.vy, dt = 1 / 60;
      ctx.save();
      ctx.shadowColor = MINT; ctx.shadowBlur = 10;
      for (var i = 1; i <= 82; i++) {
        vy += GRAV * dt; vx += G.wind * dt;
        x += vx * dt; y += vy * dt;
        if (y > FLOOR_Y || x > W + 20) break;
        if (i % 2 === 0) {
          ctx.globalAlpha = 0.92 - i * 0.008;
          ctx.fillStyle = i < 30 ? MINT : (i < 56 ? CYAN : ORANGE);
          ctx.beginPath(); ctx.arc(x, y, 2.7 - i * 0.014, 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      // 당김선
      ctx.strokeStyle = 'rgba(255,255,255,.28)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(HAND_X, HAND_Y); ctx.lineTo(a.x, a.y); ctx.stroke();
      ctx.setLineDash([]);
      // 파워 링
      ctx.strokeStyle = power > 0.82 ? GOLD : MINT;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(a.x, a.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * power); ctx.stroke();
      txt(Math.round(power * 100) + '%', a.x, a.y - 34, 13, power > 0.82 ? GOLD : MINT);
      // 손가락에 가려도 보이게 — 공 옆에도 파워 표시
      txt(Math.round(power * 100) + '%', HAND_X - 6, HAND_Y - 34, 13, power > 0.82 ? GOLD : MINT, 'right');
    }

    function drawGauge() {
      var g = G.gauge;
      if (!g) return;
      var x = 26, y0 = 252, hh = 300, wd = 26;
      ctx.fillStyle = 'rgba(6,12,26,.84)';
      ctx.strokeStyle = 'rgba(62,231,255,.5)';
      ctx.lineWidth = 2;
      rr(x - 4, y0 - 6, wd + 8, hh + 12, 12); ctx.fill(); ctx.stroke();
      // 현재 파워 (은은한 채움)
      var fh = hh * g.v;
      ctx.globalAlpha = 0.34;
      var fg = ctx.createLinearGradient(0, y0 + hh, 0, y0);
      fg.addColorStop(0, MINT); fg.addColorStop(0.6, CYAN); fg.addColorStop(1, GOLD);
      ctx.fillStyle = fg;
      rr(x, y0 + hh - fh, wd, fh, 8); ctx.fill();
      ctx.globalAlpha = 1;
      // 목표 창
      var ty = y0 + hh - (g.target + GAUGE_WIN) * hh;
      ctx.fillStyle = 'rgba(90,255,200,.26)';
      ctx.fillRect(x - 6, ty, wd + 12, GAUGE_WIN * 2 * hh);
      ctx.strokeStyle = MINT;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x - 6, ty, wd + 12, GAUGE_WIN * 2 * hh);
      // 마커
      var my = y0 + hh - g.v * hh;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 11, my); ctx.lineTo(x + wd + 11, my); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(x - 12, my); ctx.lineTo(x - 19, my - 5); ctx.lineTo(x - 19, my + 5); ctx.closePath(); ctx.fill();
      txt('TIMING', x + wd / 2, y0 - 20, 12, MINT);
      txt(Math.round(g.v * 100) + '%', x + wd / 2, y0 + hh + 22, 12, DIM);
    }

    function drawHud(t) {
      // 점수
      txt('SCORE', 20, 26, 12, DIM, 'left');
      txt(num(G.score), 20, 56, 32, INK, 'left');
      txt('BEST ' + num(Math.max(G.best, G.score)), 20, 84, 12, DIM, 'left');

      // 타이머
      var urgent = G.clutch && G.time <= CLUTCH_T;
      var tt = Math.max(0, Math.ceil(G.time));
      var pulse = urgent ? 1 + 0.06 * Math.sin(t / 90) : 1;
      ctx.save();
      ctx.translate(W * 0.5, 46); ctx.scale(pulse, pulse);
      txt(String(tt), 0, 0, 40, urgent ? (G.time > 3 ? GOLD : '#ff5f7f') : INK);
      ctx.restore();
      txt(G.clutch ? 'CLUTCH' : 'TIME', W * 0.5, 82, 11, G.clutch ? GOLD : DIM);
      if (G.clutch) {
        ctx.strokeStyle = 'rgba(255,209,102,' + (0.25 + 0.25 * Math.sin(t / 120)) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(W * 0.5, 46, 34, 0, TAU); ctx.stroke();
      }

      // 웨이브 · 바람
      txt('WAVE ' + G.wave, W - 22, 84, 12, CYAN, 'right');
      if (cfg().wind > 0) {
        var wa = G.wind >= 0 ? 1 : -1;
        var s = 'WIND ' + (wa > 0 ? '▸▸' : '◂◂') + ' ' + Math.abs(G.wind / 60).toFixed(1);
        txt(s, W - 22, 110, 12, Math.abs(G.wind) > 60 ? GOLD : DIM, 'right');
      }

      // 일시정지 버튼
      ctx.fillStyle = 'rgba(18,26,48,.9)';
      ctx.strokeStyle = 'rgba(62,231,255,.55)'; ctx.lineWidth = 2;
      rr(W - 60, 14, 46, 44, 12); ctx.fill(); ctx.stroke();
      txt(G.paused ? '▶' : '❚❚', W - 37, 36, 17, INK);

      // 콤보 · 피버
      if (G.combo > 1 || G.feverT > 0) {
        var label = G.feverT > 0 ? ('🔥 ON FIRE  ' + G.combo + ' COMBO') : ('🔥 ' + G.combo + ' COMBO');
        ctx.font = '800 14px Inter, Pretendard, system-ui, sans-serif';
        var cw = ctx.measureText(label).width;
        ctx.fillStyle = G.feverT > 0 ? 'rgba(255,102,20,.28)' : 'rgba(255,154,60,.16)';
        ctx.strokeStyle = G.feverT > 0 ? GOLD : ORANGE;
        ctx.lineWidth = 2;
        var cwd = Math.max(120, cw + 34);
        rr(20, 104, cwd, 34, 17); ctx.fill(); ctx.stroke();
        txt(label, 20 + cwd / 2, 121, 14, G.feverT > 0 ? GOLD : ORANGE);
        if (G.feverT > 0) {
          ctx.fillStyle = GOLD;
          ctx.fillRect(20, 142, cwd * (G.feverT / 6), 3);
        }
      }
      if (G.golden) txt('★ GOLDEN BALL ×2', W * 0.5, 150, 13, GOLD);

      // 조작 힌트
      if (G.phase === 'run' && !G.ball && !G.gauge && !G.aim) {
        ctx.globalAlpha = 0.5 + 0.35 * Math.sin(t / 520);
        txt(G.aimReady ? '드래그로 조준  ·  탭으로 타이밍 슛' : '', W * 0.5, FLOOR_Y + 62, 13, DIM);
        ctx.globalAlpha = 1;
      }
    }

    function drawPops() {
      for (var i = 0; i < pops.length; i++) {
        var p = pops[i];
        var k = p.t / 1.25;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.save();
        ctx.shadowColor = p.col; ctx.shadowBlur = 14;
        txt(p.text, p.x, p.y - k * 44, p.size, p.col);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      for (i = 0; i < banners.length; i++) {
        var bn = banners[i];
        var kk = bn.t / 1.7;
        var a = kk < 0.12 ? kk / 0.12 : (kk > 0.7 ? Math.max(0, (1 - kk) / 0.3) : 1);
        ctx.globalAlpha = a;
        ctx.save();
        ctx.shadowColor = bn.col; ctx.shadowBlur = 22;
        txt(bn.text, W / 2, 240 - kk * 12, 34, bn.col);
        if (bn.sub) txt(bn.sub, W / 2, 274 - kk * 12, 14, '#dfe9ff');
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }

    function draw(t) {
      ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      var off = shaker.offset();
      ctx.save();
      ctx.translate(off.x, off.y);
      drawArena(t);
      drawPlayer(t);
      drawHoop(t);
      drawTrail();
      drawBall(t);
      drawAim();
      particles.draw(ctx);
      drawGauge();
      drawHud(t);
      drawPops();
      if (G.paused && G.phase === 'run') {
        ctx.fillStyle = 'rgba(4,8,20,.5)';
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    }

    function banner(text, sub, col) {
      banners.push({ text: text, sub: sub || '', col: col || INK, t: 0 });
      if (banners.length > 3) banners.shift();
    }

    /* ---------- 크기 · 루프 ---------- */
    function resize() {
      var cw = root.clientWidth || wrap.clientWidth || W;
      var ch = root.clientHeight || wrap.clientHeight || H;
      scale = Math.min(cw / W, ch / H);
      if (!(scale > 0)) scale = 1;
      cv.style.width = Math.floor(W * scale) + 'px';
      cv.style.height = Math.floor(H * scale) + 'px';
      cv.width = Math.max(1, Math.floor(W * scale * dpr));
      cv.height = Math.max(1, Math.floor(H * scale * dpr));
    }

    function loop(ts) {
      if (destroyed) return;
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) dt = 0.06;
      if (dt < 0) dt = 0;
      update(dt);
      draw(ts);
      raf = requestAnimationFrame(loop);
    }

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(resize);
      ro.observe(wrap);
    }
    on(window, 'resize', resize);
    resize();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        if (destroyed) return;
        destroyed = true; alive = false;
        if (raf) cancelAnimationFrame(raf);
        cancelAll();
        listeners.splice(0).forEach(function (off) { try { off(); } catch (e) { } });
        if (ro) { try { ro.disconnect(); } catch (e) { } ro = null; }
        particles.clear();
        if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function () { if (G.phase === 'run' && !G.paused) togglePause(); },
      resume: function () { if (G.phase === 'run' && G.paused) togglePause(); },
      resize: resize,
      __qa: {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, time: +G.time.toFixed(2), score: G.score,
            made: G.made, shots: G.shots, combo: G.combo, maxCombo: G.maxCombo,
            swishes: G.swishes, wave: G.wave, fever: +G.feverT.toFixed(2),
            clutch: G.clutch, golden: G.golden, gauge: G.gauge ? +G.gauge.v.toFixed(3) : null,
            gaugeTarget: G.gauge ? +G.gauge.target.toFixed(3) : null,
            aiming: !!G.aim, ball: G.ball ? { x: Math.round(G.ball.x), y: Math.round(G.ball.y), vx: Math.round(G.ball.vx), vy: Math.round(G.ball.vy), rimHit: G.ball.rimHit } : null,
            hoopCx: Math.round(hoopCx()), wind: +G.wind.toFixed(1),
            best: api.getBest() || 0, coins: GL.state.coins,
            overlay: { start: !overStart.hidden, pause: !overPause.hidden, result: !overResult.hidden }
          };
        },
        start: startGame,
        nextBall: function () { nextBall(true); },
        aimAt: function (dx, dy) { G.aim = { id: 'qa', sx: HAND_X, sy: HAND_Y, x: HAND_X + dx, y: HAND_Y + dy, moved: 999 }; },
        shootAim: function () { return shootFromDrag(); },
        shoot: function (angle, power) { launch(angle == null ? AUTO_ANG : angle, power == null ? 0.6 : power); },
        autoAngle: function () { return AUTO_ANG; },
        solve: function () { return solvePower(hoopCx(), AUTO_ANG, G.wind); },
        perfectShot: function () {
          var p = solvePower(hoopCx(), AUTO_ANG, G.wind);
          launch(AUTO_ANG, p == null ? 0.62 : p);
          return p;
        },
        openGauge: startGauge,
        fireGauge: fireGauge,
        setGauge: function (v) { if (G.gauge) { G.gauge.v = clamp(v, 0, 1); G.gauge.dir = 0; } },
        tick: function (sec) {
          var n = Math.max(1, Math.round((sec || 0.1) * 60));
          for (var i = 0; i < n; i++) update(1 / 60);
        },
        setTime: function (s) { G.time = s; },
        setHoop: function (off) { G.hoopOff = off; },
        setWind: function (w) { G.windOverride = w; G.wind = w; },
        setWave: function (n) { G.wave = clamp(n, 1, WAVE.length - 1); },
        setCombo: function (n) { G.combo = n; if (n > G.maxCombo) G.maxCombo = n; },
        fever: function (s) { G.feverT = s == null ? 6 : s; },
        forceOver: endGame,
        ballPos: function () { return { x: HAND_X, y: HAND_Y }; },
        hoopPos: function () { return { x: hoopCx(), y: RIM_Y, rx: RIM_RX }; },
        scale: function () { return scale; }
      }
    };
  }

  GL.register({
    id: GAME_ID,
    title: TITLE,
    icon: '🏀',
    emoji: '🏀',
    genre: 'action',
    badge: '스포츠·아케이드',
    isNew: false,
    accent: ORANGE,
    desc: '드래그 조준 · 원터치 타이밍 게이지 · 림 물리 · SWISH ×2 · 🔥 ON FIRE · 60초 타임어택',
    keywords: '농구 basketball 슛 자유투 스포츠 아케이드 타임어택 클러치 버저비터 스위시 콤보 피버 네온',
    best: function (v) { return GL.U.num(Math.round(v)) + '점'; },
    preview: function (ctx, w, h, t) { createPreview(ctx, w, h, t); },
    create: function (root, api) { return mount(root, api); }
  });
})();
