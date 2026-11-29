/* ============================================================
   🗡️ 네온 뱀서라이크: 웨이브 서바이벌 — GameLand 모듈 (v2.0)
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정 → 모든 해상도에서 같은 손맛
   • 화면 어디를 눌러도 그 자리에 반투명 가상 조이스틱 · WASD/방향키
   • 자동 공격 무기 4종(단검·위성 오브·체인 라이트닝·펄스 파동) + 패시브 2종
   • 경험치 젬 → 레벨업 3종 카드 · 30초마다 엘리트/보스 웨이브
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var TAU = Math.PI * 2;
  var MAX_ENEMY = 150, MAX_GEM = 240, MAX_FLOAT = 44;
  var BOSS_EVERY = 30;

  /* ---------------- 적 정의 ---------------- */
  var KIND = {
    grunt:   { r: 13, hp: 11, sp: 62,  col: '#ff6a9b', col2: '#5c0a25', score: 10, xp: 1, shape: 'tri' },
    runner:  { r: 10, hp: 7,  sp: 118, col: '#ffb347', col2: '#663200', score: 12, xp: 1, shape: 'diamond' },
    swarm:   { r: 8,  hp: 5,  sp: 96,  col: '#9df3ff', col2: '#0b3c52', score: 6,  xp: 1, shape: 'circle' },
    brute:   { r: 20, hp: 48, sp: 46,  col: '#c084fc', col2: '#33115e', score: 26, xp: 2, shape: 'hex' },
    spitter: { r: 15, hp: 24, sp: 56,  col: '#5affc8', col2: '#0a4f3c', score: 22, xp: 2, shape: 'square', ranged: true }
  };

  var BOSS_NAMES = ['네온 코어', '프리즘 워든', '바이올렛 크라운', '제로 이클립스', '하이브 퀸'];

  /* ---------------- 무기 · 패시브 정의 ---------------- */
  var WDEF = {
    dagger: {
      ico: '🗡️', name: '플라즈마 단검', accent: '#9df3ff', max: 5,
      info: function (l) {
        if (l <= 0) return '가장 가까운 적에게 빠른 탄환을 자동 발사';
        var s = daggerAt(l + 1);
        return '탄환 ' + s.n + '발 · 피해 ' + Math.round(s.dmg) + (s.pierce ? ' · 관통 ' + s.pierce : '') + ' · 연사 ' + Math.round(1 / s.cd) + '/s';
      }
    },
    orb: {
      ico: '🛰️', name: '회전 위성 오브', accent: '#c084fc', max: 5,
      info: function (l) {
        if (l <= 0) return '몸 주위를 돌며 닿는 적을 베는 위성 오브';
        var s = orbAt(l + 1);
        return '오브 ' + s.n + '개 · 피해 ' + Math.round(s.dmg) + ' · 반경 ' + Math.round(s.rad);
      }
    },
    chain: {
      ico: '⚡', name: '체인 라이트닝', accent: '#ffd166', max: 5,
      info: function (l) {
        if (l <= 0) return '주변 적들을 번개로 연쇄 강타';
        var s = chainAt(l + 1);
        return '연쇄 ' + s.n + '명 · 피해 ' + Math.round(s.dmg) + ' · 쿨 ' + s.cd.toFixed(1) + '초';
      }
    },
    pulse: {
      ico: '〰️', name: '네온 펄스 파동', accent: '#ff56d1', max: 5,
      info: function (l) {
        if (l <= 0) return '주기적으로 원형 충격파로 밀쳐내는 광역기';
        var s = pulseAt(l + 1);
        return '반경 ' + Math.round(s.rad) + ' · 피해 ' + Math.round(s.dmg) + ' · 쿨 ' + s.cd.toFixed(1) + '초';
      }
    }
  };
  var WORDER = ['dagger', 'orb', 'chain', 'pulse'];

  var PDEF = {
    magnet: { ico: '🧲', name: '자석 범위', accent: '#ffd166', max: 3, info: function (l) { return '젬을 끌어오는 범위 +' + Math.round((l + 1) * 70) + '%'; } },
    haste:  { ico: '⚡', name: '신속', accent: '#5affc8', max: 3, info: function (l) { return '이동 속도 +' + ((l + 1) * 10) + '% · 공격 속도 +' + ((l + 1) * 10) + '%'; } }
  };

  /* ---------------- 무기 수치 ---------------- */
  function daggerAt(l) {
    l = U.clamp(l, 1, 5);
    return { cd: Math.max(0.15, 0.54 - (l - 1) * 0.06), dmg: 9 + (l - 1) * 4.6, n: 1 + Math.floor((l - 1) / 2), pierce: (l >= 3 ? 1 : 0) + (l >= 5 ? 1 : 0), spd: 680, r: 6, range: 330 + (l - 1) * 14 };
  }
  function orbAt(l) {
    l = U.clamp(l, 1, 5);
    return { n: 1 + l, dmg: 7 + (l - 1) * 4.4, rad: 58 + (l - 1) * 7, spin: 2.05 + (l - 1) * 0.2, r: 11 };
  }
  function chainAt(l) {
    l = U.clamp(l, 1, 5);
    return { cd: 2.7 - (l - 1) * 0.2, dmg: 10 + (l - 1) * 6, n: 1 + l, range: 255, jump: 170 };
  }
  function pulseAt(l) {
    l = U.clamp(l, 1, 5);
    return { cd: 3.6 - (l - 1) * 0.26, dmg: 12 + (l - 1) * 7, rad: 132 + (l - 1) * 26 };
  }

  function xpNeedFor(lv) { return 4 + Math.round(lv * 1.9); }

  /* ============================================================
     자체 신스 사운드 — 포털 사운드 토글을 그대로 따른다
     ============================================================ */
  var SND = (function () {
    var ctx = null, master = null, last = {};
    function on() { return !!(GL.state && GL.state.sound); }
    function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
    function gate(k, ms) {
      var n = now();
      if (last[k] && n - last[k] < ms) return false;
      last[k] = n; return true;
    }
    function ac() {
      if (!on()) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.34;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') { try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { } }
      return ctx;
    }
    function tone(o) {
      if (!on()) return;
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq || 440, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.to), t0 + (o.dur || 0.1));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.12 : o.gain, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.1));
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + (o.dur || 0.1) + 0.02);
    }
    function noise(o) {
      if (!on()) return;
      var c = ac(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var len = Math.floor(c.sampleRate * Math.max(0.08, o.dur || 0.14));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1200, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.to), t0 + (o.dur || 0.14));
      f.Q.value = o.q == null ? 0.9 : o.q;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.12 : o.gain, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.14));
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + (o.dur || 0.14) + 0.02);
    }
    return {
      unlock: function () { ac(); },
      shot: function () { if (!gate('shot', 90)) return; tone({ freq: 1220, to: 560, dur: 0.045, type: 'square', gain: 0.022 }); },
      hit: function () { if (!gate('hit', 55)) return; noise({ freq: 1000, to: 320, dur: 0.06, gain: 0.045, q: 1.2 }); },
      kill: function () { if (!gate('kill', 70)) return; tone({ freq: 620, to: 880, dur: 0.06, type: 'triangle', gain: 0.045 }); },
      gem: function () { if (!gate('gem', 55)) return; tone({ freq: 1380, to: 1820, dur: 0.045, type: 'triangle', gain: 0.045 }); },
      gold: function () { tone({ freq: 1560, to: 2340, dur: 0.08, type: 'triangle', gain: 0.07 }); },
      level: function () {
        [523, 659, 784, 1046].forEach(function (f, i) { tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.1, delay: i * 0.06 }); });
      },
      pick: function () { tone({ freq: 880, to: 1360, dur: 0.11, type: 'triangle', gain: 0.09 }); },
      hurt: function () {
        noise({ freq: 460, to: 90, dur: 0.26, gain: 0.16, filter: 'lowpass', q: 1.1 });
        tone({ freq: 180, to: 70, dur: 0.22, type: 'sawtooth', gain: 0.1 });
      },
      zap: function () { if (!gate('zap', 110)) return; noise({ freq: 2800, to: 700, dur: 0.12, gain: 0.06, q: 2.4 }); },
      pulse: function () {
        if (!gate('pulse', 110)) return;
        tone({ freq: 230, to: 58, dur: 0.3, type: 'sine', gain: 0.13 });
        noise({ freq: 720, to: 120, dur: 0.26, gain: 0.075 });
      },
      boss: function () {
        [196, 233, 175, 262].forEach(function (f, i) { tone({ freq: f, dur: 0.4, type: 'triangle', gain: 0.12, delay: i * 0.14 }); });
      },
      fever: function () { [880, 1174, 1568].forEach(function (f, i) { tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.1, delay: i * 0.05 }); }); },
      death: function () { [420, 330, 250, 170].forEach(function (f, i) { tone({ freq: f, dur: 0.3, type: 'sine', gain: 0.12, delay: i * 0.11 }); }); }
    };
  })();

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<div class="vp-wrap">' +
        '<div class="vp-stage" id="vpStage">' +
          '<div class="vp-frame" id="vpFrame">' +
            '<canvas class="vp-canvas" id="vpCanvas" aria-label="네온 뱀서라이크 아레나"></canvas>' +
            '<div class="vp-hud" aria-hidden="true">' +
              '<div class="vp-top">' +
                '<span class="gm-pill vp-hearts" id="vpHp">❤️❤️❤️❤️❤️</span>' +
                '<span class="gm-pill vp-time" id="vpTime">00:00</span>' +
                '<span class="gm-pill vp-kills" id="vpKills">💀 0</span>' +
              '</div>' +
              '<div class="vp-xpbar"><i id="vpXp"></i><span id="vpXpTxt">LV 1 · 0/6</span></div>' +
              '<div class="vp-bossbar" id="vpBossBar" hidden><span id="vpBossName"></span><i><b id="vpBossFill"></b></i></div>' +
              '<div class="vp-weps" id="vpWeps"></div>' +
              '<div class="vp-fever" id="vpFever" hidden>🧲 자석 피버</div>' +
              '<div class="vp-banner" id="vpBanner"></div>' +
            '</div>' +
            '<button class="vp-pause" id="vpPause" type="button" aria-label="일시정지">⏸</button>' +
            '<div class="vp-paused gm-overlay" id="vpPaused" hidden>' +
              '<div class="gm-overlay-card">' +
                '<span class="gm-result-emoji">⏸</span>' +
                '<h3 class="gm-result-title">일시정지</h3>' +
                '<p class="gm-result-sub">잠시 숨을 고르세요.<br>지금까지 <b id="vpPauseInfo">0초 · 0킬</b></p>' +
                '<div class="gm-result-btns">' +
                  '<button class="gm-btn gm-btn-primary" id="vpResume" type="button">계속하기</button>' +
                  '<button class="gm-btn" id="vpQuit" type="button">포털로</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="gm-overlay" id="vpReady">' +
              '<div class="gm-overlay-card vp-ready-card">' +
                '<span class="gm-result-emoji">🗡️</span>' +
                '<h3 class="gm-result-title">네온 뱀서라이크<em class="vp-sub-title">WAVE SURVIVAL</em></h3>' +
                '<p class="gm-result-sub">화면을 <b>터치·드래그</b>하면 그 자리에 조이스틱이 떠요.<br>' +
                '무기는 <b>알아서</b> 쏘고, 젬을 먹으면 <b>레벨업 카드</b>가 떠요.<br>' +
                '30초마다 <b>엘리트 · 보스</b> 웨이브가 몰려옵니다.</p>' +
                '<div class="vp-keys"><span>드래그 조이스틱</span><span>WASD·방향키</span><span>1·2·3 카드</span><span>⏸ 정지</span></div>' +
                '<button class="gm-btn gm-btn-primary vp-start" id="vpStart" type="button">▶ 생존 시작</button>' +
              '</div>' +
            '</div>' +
            '<div class="vp-pick" id="vpPick" hidden>' +
              '<div class="vp-pick-head"><b>LEVEL UP</b><span id="vpPickSub">LV 2 · 스킬을 고르세요</span></div>' +
              '<div class="vp-cards" id="vpCards"></div>' +
              '<p class="vp-pick-hint">카드를 탭하거나 <b>1 · 2 · 3</b> 키</p>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="vp-tips">30초마다 엘리트·보스 · 보스를 잡으면 <b>자석 피버</b>로 젬이 몰려와요</p>' +
      '</div>';

    var stageEl = root.querySelector('#vpStage');
    var frameEl = root.querySelector('#vpFrame');
    var cv = root.querySelector('#vpCanvas');
    var ctx = cv.getContext('2d');

    var elHp = root.querySelector('#vpHp');
    var elTime = root.querySelector('#vpTime');
    var elKills = root.querySelector('#vpKills');
    var elXp = root.querySelector('#vpXp');
    var elXpTxt = root.querySelector('#vpXpTxt');
    var elBossBar = root.querySelector('#vpBossBar');
    var elBossName = root.querySelector('#vpBossName');
    var elBossFill = root.querySelector('#vpBossFill');
    var elWeps = root.querySelector('#vpWeps');
    var elFever = root.querySelector('#vpFever');
    var elBanner = root.querySelector('#vpBanner');
    var elReady = root.querySelector('#vpReady');
    var elPause = root.querySelector('#vpPause');
    var elPaused = root.querySelector('#vpPaused');
    var elPauseInfo = root.querySelector('#vpPauseInfo');
    var elPick = root.querySelector('#vpPick');
    var elPickSub = root.querySelector('#vpPickSub');
    var elCards = root.querySelector('#vpCards');

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'ready', paused: false, t: 0,
      hp: 5, maxHp: 5, kills: 0, bossKills: 0,
      level: 1, xp: 0, xpNeed: xpNeedFor(1),
      pick: null, pickQueue: 0,
      nextBossT: BOSS_EVERY, bossCount: 0,
      magnetUntil: -1, invUntil: 0, hitTint: 0,
      spawnT: 0.9, hudT: 0, wepsSig: ''
    };
    var P = { x: 0, y: 0, vx: 0, vy: 0, kx: 0, ky: 0, r: 13, sp: 196, aim: -Math.PI / 2, trail: [] };
    var cam = { x: -VW / 2, y: -VH / 2 };

    var W = {
      dagger: { lv: 1, cd: 0.15 },
      orb: { lv: 0, ang: 0, pos: [] },
      chain: { lv: 0, cd: 1.2 },
      pulse: { lv: 0, cd: 1.8 }
    };
    var PS = { magnet: 0, haste: 0 };

    var enemies = [], bullets = [], gems = [], waves = [], bolts = [], floats = [], eb = [];
    var boss = null;
    var parts = new GL.fx.Particles(340);
    var shaker = new GL.fx.Shaker();

    var dpr = 1, cssW = 0, cssH = 0, scale = 1, rx = 1, ry = 1;
    var bgGrad = null, hurtGrad = null, vignette = null;
    var PERF = { avg: 16, low: false };   // 프레임 시간 이동평균 → 낮으면 발광·비네트를 줄인다
    var glowCache = {};
    var motes = [];
    for (var mi = 0; mi < 46; mi++) {
      motes.push({ x: Math.random(), y: Math.random(), z: 0.18 + Math.random() * 0.5, s: 0.7 + Math.random() * 2.1 });
    }

    /* ---------------- 글로우 스프라이트 ---------------- */
    function glowSprite(col) {
      if (glowCache[col]) return glowCache[col];
      var s = 96, c = document.createElement('canvas');
      c.width = c.height = s;
      var g = c.getContext('2d');
      var rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      rg.addColorStop(0, col);
      rg.addColorStop(0.3, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, s, s);
      glowCache[col] = c;
      return c;
    }
    function glowAt(x, y, r, col, alpha) {
      var s = glowSprite(col);
      ctx.globalAlpha = alpha;
      ctx.drawImage(s, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    }

    /* ---------------- 레이아웃 ---------------- */
    function layout() {
      var aw = Math.max(120, stageEl.clientWidth - 4);
      var ah = Math.max(180, stageEl.clientHeight - 2);
      var sc = Math.min(aw / VW, ah / VH);
      cssW = Math.max(1, Math.floor(VW * sc));
      cssH = Math.max(1, Math.floor(VH * sc));
      scale = cssW / VW;
      // 기기 픽셀 예산: 큰 화면(패드·데스크톱)에서는 dpr 을 낮춰 60fps 를 지킨다 (최대 2)
      var cap = Math.min(2, window.devicePixelRatio || 1);
      var budget = 1000000;
      var cssPx = cssW * cssH;
      if (cssPx * cap * cap > budget) cap = Math.max(1, Math.sqrt(budget / cssPx));
      dpr = Math.max(1, Math.min(2, cap));
      cv.style.width = cssW + 'px';
      cv.style.height = cssH + 'px';
      frameEl.style.width = cssW + 'px';
      frameEl.style.height = cssH + 'px';
      cv.width = Math.max(1, Math.round(cssW * dpr));
      cv.height = Math.max(1, Math.round(cssH * dpr));
      // 반올림 오차로 아래/오른쪽에 빈 줄이 남지 않도록 실제 비율을 다시 계산
      rx = cv.width / cssW;
      ry = cv.height / cssH;

      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#080a18');
      bgGrad.addColorStop(0.5, '#05060f');
      bgGrad.addColorStop(1, '#0a0616');

      hurtGrad = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.28, VW / 2, VH / 2, Math.max(VW, VH) * 0.62);
      hurtGrad.addColorStop(0, 'rgba(255,40,90,0)');
      hurtGrad.addColorStop(0.65, 'rgba(255,40,90,.16)');
      hurtGrad.addColorStop(1, 'rgba(255,16,64,.72)');

      vignette = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.34, VW / 2, VH / 2, Math.max(VW, VH) * 0.76);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,.55)');
    }

    /* ---------------- 유틸 ---------------- */
    function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
    function fmtTime(s) {
      s = Math.max(0, Math.floor(s));
      var m = Math.floor(s / 60), ss = s % 60;
      return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
    }
    function atkMul() { return 1 / (1 + 0.1 * PS.haste); }
    function pickupR() { return 92 * (1 + 0.7 * PS.magnet); }
    function scoreNow() { return G.kills * 10 + Math.floor(G.t) * 9 + (G.level - 1) * 45 + G.bossKills * 350; }
    function toV(e) {
      var r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) / Math.max(1, r.width) * VW, y: (e.clientY - r.top) / Math.max(1, r.height) * VH };
    }

    /* ---------------- 초기화 ---------------- */
    function resetGame() {
      enemies.length = 0; bullets.length = 0; gems.length = 0; waves.length = 0;
      bolts.length = 0; floats.length = 0; eb.length = 0;
      parts.clear();
      shaker.t = 0; shaker.mag = 0; shaker.dur = 0;
      boss = null;

      G.t = 0; G.hp = G.maxHp; G.kills = 0; G.bossKills = 0;
      G.level = 1; G.xp = 0; G.xpNeed = xpNeedFor(1);
      G.pick = null; G.pickQueue = 0;
      G.nextBossT = BOSS_EVERY; G.bossCount = 0;
      G.magnetUntil = -1; G.invUntil = 0; G.hitTint = 0;
      G.spawnT = 0.9; G.hudT = 0; G.wepsSig = '';
      G.paused = false;

      W.dagger = { lv: 1, cd: 0.15 };
      W.orb = { lv: 0, ang: 0, pos: [] };
      W.chain = { lv: 0, cd: 1.2 };
      W.pulse = { lv: 0, cd: 1.8 };
      PS.magnet = 0; PS.haste = 0;

      P.x = 0; P.y = 0; P.vx = 0; P.vy = 0; P.kx = 0; P.ky = 0; P.aim = -Math.PI / 2; P.trail.length = 0;
      cam.x = -VW / 2; cam.y = -VH / 2;

      joy.active = false; joy.id = null; joy.mag = 0;
      keys.left = keys.right = keys.up = keys.down = false;

      elPick.hidden = true;
      elPaused.hidden = true;
      elReady.hidden = false;
      elFever.hidden = true;
      elBossBar.hidden = true;
      root.querySelectorAll('.gm-overlay').forEach(function (o) { if (o.id === 'vpOver') o.remove(); });
      var old = frameEl.querySelector('#vpOver');
      if (old) old.remove();
      updateHud(true);
    }

    function startGame() {
      resetGame();
      G.phase = 'run';
      elReady.hidden = true;
      api.addPlay();
      try { api.sfx.unlock(); api.sfx.power(); } catch (e) { }
      SND.unlock();
      banner('SURVIVE!', '#9df3ff');
      updateHud(true);
    }

    /* ---------------- 스폰 ---------------- */
    function spawnEnemy(kind, x, y) {
      if (enemies.length >= MAX_ENEMY) return null;
      var d = KIND[kind] || KIND.grunt;
      var px = x, py = y;
      if (px == null || py == null) {
        var a = Math.random() * TAU;
        var rad = 440 + Math.random() * 110;   // 화면(480×854) 바로 밖에서 걸어 들어오게
        px = P.x + Math.cos(a) * rad;
        py = P.y + Math.sin(a) * rad;
      }
      var hpMul = 1 + G.t / 62;
      var e = {
        kind: kind in KIND ? kind : 'grunt',
        x: px, y: py, r: d.r,
        hp: d.hp * hpMul, maxHp: d.hp * hpMul,
        sp: d.sp * (1 + Math.min(0.45, G.t / 420)),
        col: d.col, col2: d.col2, shape: d.shape,
        score: d.score, xp: d.xp, ranged: !!d.ranged,
        ph: Math.random() * TAU, wob: Math.random() * 6,
        flash: 0, kx: 0, ky: 0, vx: 0, vy: 0, fireT: 1.4 + Math.random() * 1.6,
        orbT: -9, dead: false
      };
      enemies.push(e);
      return e;
    }

    function spawnBossWave() {
      var n = G.bossCount++;
      var isBoss = (n % 2 === 1);
      var a = Math.random() * TAU;
      var rad = 300;
      var base = BOSS_NAMES[n % BOSS_NAMES.length];
      var mul = 1 + n * 0.5 + G.t / 320;
      var b = {
        kind: isBoss ? 'boss' : 'elite',
        name: (isBoss ? '👑 ' : '⚠ ') + (isBoss ? base : '엘리트 ' + base),
        x: P.x + Math.cos(a) * rad,
        y: P.y + Math.sin(a) * rad,
        r: isBoss ? 40 : 28,
        hp: (isBoss ? 470 : 175) * mul,
        maxHp: (isBoss ? 470 : 175) * mul,
        sp: isBoss ? 36 : 58,
        col: isBoss ? '#ff56d1' : '#ffd166',
        col2: isBoss ? '#4a0a3c' : '#4a3000',
        shape: isBoss ? 'boss' : 'elite',
        score: isBoss ? 1200 : 380,
        xp: 3, ranged: false,
        ph: Math.random() * TAU, wob: 0,
        flash: 0, kx: 0, ky: 0, vx: 0, vy: 0, fireT: 2.4, spinA: Math.random() * TAU,
        chargeT: 0, chargeCd: 4.2, orbT: -9, dead: false, isBoss: isBoss
      };
      enemies.push(b);
      boss = b;
      banner(isBoss ? '👑 BOSS WAVE' : '⚠ ELITE WAVE', b.col);
      SND.boss();
      shaker.add(isBoss ? 12 : 8, 0.4);
      parts.ring(b.x, b.y, 10, 120, b.col, 0.7, 4);
    }

    function pickKind() {
      var t = G.t, r = Math.random();
      if (t < 20) return r < 0.86 ? 'grunt' : 'runner';
      if (t < 45) return r < 0.6 ? 'grunt' : (r < 0.85 ? 'runner' : 'swarm');
      if (t < 80) return r < 0.46 ? 'grunt' : (r < 0.7 ? 'runner' : (r < 0.88 ? 'swarm' : 'brute'));
      return r < 0.34 ? 'grunt' : (r < 0.54 ? 'runner' : (r < 0.72 ? 'swarm' : (r < 0.88 ? 'brute' : 'spitter')));
    }

    function updateSpawning(dt) {
      G.spawnT -= dt;
      if (G.spawnT > 0) return;
      G.spawnT = Math.max(0.46, 1.22 - G.t * 0.006);
      var n = 2 + Math.floor(G.t / 38);
      for (var i = 0; i < n; i++) spawnEnemy(pickKind());
    }

    /* ---------------- 데미지 · 처치 ---------------- */
    function addFloat(x, y, txt, col, big) {
      if (floats.length >= MAX_FLOAT) floats.shift();
      floats.push({ x: x, y: y, vy: -62, life: 0, ttl: big ? 0.8 : 0.52, txt: txt, col: col || '#eafcff', big: !!big });
    }

    function hitEnemy(e, dmg, kx, ky) {
      if (!e || e.dead) return;
      var crit = Math.random() < 0.12;
      var d = Math.round(dmg * (crit ? 1.9 : 1));
      e.hp -= d;
      e.flash = 0.12;
      if (kx || ky) { e.kx += kx; e.ky += ky; }
      addFloat(e.x + U.rand(-4, 4), e.y - e.r - 6, String(d), crit ? '#ffd166' : '#eafcff', crit);
      if (crit) parts.burst(e.x, e.y, 4, { colors: ['#ffd166', '#fff'], speedMin: 40, speedMax: 150, ttl: 0.34, size: 2.4, grav: 40 });
      SND.hit();
      if (e.hp <= 0) killEnemy(e);
    }

    function makeGem(x, y, v) {
      return { x: x, y: y, vx: U.rand(-60, 60), vy: U.rand(-90, -20), v: v || 1, life: 0, spin: Math.random() * TAU };
    }

    function dropGems(e) {
      var gold = e.kind === 'boss' || e.kind === 'elite';
      if (gold) {
        var n = e.kind === 'boss' ? 16 : 8;
        for (var i = 0; i < n; i++) {
          var a = (i / n) * TAU;
          var g = makeGem(e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14, e.kind === 'boss' ? 5 : 3);
          g.vx = Math.cos(a) * 130; g.vy = Math.sin(a) * 130 - 40;
          pushGem(g);
        }
      } else {
        var cnt = e.kind === 'brute' || e.kind === 'spitter' ? 2 : 1;
        for (var k = 0; k < cnt; k++) {
          pushGem(makeGem(e.x + U.rand(-8, 8), e.y + U.rand(-8, 8), Math.random() < 0.14 ? 5 : 1));
        }
      }
    }

    function pushGem(g) {
      if (gems.length >= MAX_GEM) gems.shift();
      gems.push(g);
    }

    function killEnemy(e) {
      if (e.dead) return;
      e.dead = true;
      G.kills++;
      var isBossLike = e.kind === 'boss' || e.kind === 'elite';
      if (isBossLike) G.bossKills++;
      dropGems(e);
      parts.burst(e.x, e.y, isBossLike ? 40 : 9, {
        colors: [e.col, '#ffffff', '#ffd166'], speedMin: 60, speedMax: isBossLike ? 420 : 230,
        ttl: isBossLike ? 1.1 : 0.5, size: isBossLike ? 4 : 2.6, grav: 60
      });
      parts.ring(e.x, e.y, 4, isBossLike ? 190 : 30, e.col, isBossLike ? 0.9 : 0.4, isBossLike ? 6 : 2);
      if (isBossLike) {
        boss = null;
        G.magnetUntil = G.t + 6;
        banner(e.isBoss ? 'BOSS DOWN!' : 'ELITE DOWN!', '#ffd166');
        try { api.sfx.win(); } catch (err) { }
        SND.fever();
        shaker.add(20, 0.6);
        elFever.hidden = false;
      } else {
        SND.kill();
        if (G.kills % 25 === 0) { try { api.sfx.combo(6); } catch (err) { } }
      }
      if (e === boss) boss = null;
      if (isBossLike) updateHud(true);
    }

    /* ---------------- 플레이어 ---------------- */
    function hurt(n, fromX, fromY) {
      if (G.phase !== 'run' || G.invUntil > G.t) return;
      if (fromX != null && fromY != null) {
        var kd = Math.sqrt((P.x - fromX) * (P.x - fromX) + (P.y - fromY) * (P.y - fromY)) || 1;
        P.kx += (P.x - fromX) / kd * 260;
        P.ky += (P.y - fromY) / kd * 260;
      }
      G.hp -= (n || 1);
      G.invUntil = G.t + 1.15;
      G.hitTint = 1;
      shaker.add(13, 0.36);
      parts.burst(P.x, P.y, 18, { colors: ['#ff5f8a', '#ffffff', '#ffd166'], speedMin: 80, speedMax: 300, ttl: 0.6, size: 3, grav: 30 });
      SND.hurt();
      updateHud(true);
      if (G.hp <= 0) { G.hp = 0; gameOver(); }
    }

    function collectGem(g) {
      G.xp += g.v;
      if (g.v >= 5) { SND.gold(); parts.burst(P.x, P.y, 6, { colors: ['#ffd166', '#fff'], speedMin: 30, speedMax: 120, ttl: 0.35, size: 2.4, grav: 0 }); }
      else { SND.gem(); }
      var lvUp = false;
      while (G.xp >= G.xpNeed) {
        G.xp -= G.xpNeed;
        G.level++;
        G.xpNeed = xpNeedFor(G.level);
        G.pickQueue++;
        lvUp = true;
      }
      if (lvUp) { updateHud(true); openPick(); }
      else G.hudT = Math.max(G.hudT, 0.12);
    }

    /* ---------------- 레벨업 카드 ---------------- */
    function newWeaponCard(key) {
      var d = WDEF[key], lv = W[key].lv;
      return {
        kind: 'weapon', key: key, lv: lv, isNew: lv <= 0,
        ico: d.ico, title: d.name, accent: d.accent,
        desc: d.info(lv)
      };
    }
    function newPassiveCard(key) {
      var d = PDEF[key], lv = PS[key];
      return {
        kind: 'passive', key: key, lv: lv, isNew: lv <= 0,
        ico: d.ico, title: d.name, accent: d.accent,
        desc: d.info(lv)
      };
    }
    function healCard() {
      return {
        kind: 'heal', key: 'heal', lv: 0, isNew: false,
        ico: '💖', title: '네온 회복', accent: '#ff5f8a',
        desc: '하트 1칸을 즉시 회복합니다'
      };
    }

    function buildCards() {
      var pool = [];
      WORDER.forEach(function (k) {
        var lv = W[k].lv;
        if (lv <= 0 || lv < WDEF[k].max) pool.push(newWeaponCard(k));
      });
      ['magnet', 'haste'].forEach(function (k) {
        if (PS[k] < PDEF[k].max) pool.push(newPassiveCard(k));
      });
      if (G.hp < G.maxHp) pool.push(healCard());

      // 새 무기는 한 장은 반드시 보이게 (성장 체감)
      var news = pool.filter(function (c) { return c.isNew && c.kind === 'weapon'; });
      var rest = pool.filter(function (c) { return news.indexOf(c) < 0; });
      rest = shuffle(rest);
      var out = [];
      if (news.length) out.push(U.pick(news));
      for (var i = 0; i < rest.length && out.length < 3; i++) out.push(rest[i]);
      pool = shuffle(pool);
      for (var j = 0; j < pool.length && out.length < 3; j++) {
        if (out.indexOf(pool[j]) < 0) out.push(pool[j]);
      }
      while (out.length < 3) out.push(healCard());
      return out;
    }
    function shuffle(a) {
      for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
      return a;
    }

    function openPick() {
      if (G.phase !== 'run' || G.pickQueue <= 0) return;
      G.pick = { cards: buildCards() };
      renderPick();
      elPick.hidden = false;
      SND.level();
      try { api.sfx.power(); } catch (e) { }
    }

    function renderPick() {
      elCards.textContent = '';
      G.pick.cards.forEach(function (c, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'vp-card' + (c.isNew ? ' is-new' : '');
        b.style.setProperty('--acc', c.accent);
        b.dataset.i = String(i);
        var tag = c.isNew ? 'NEW' : (c.kind === 'heal' ? '회복' : 'Lv.' + c.lv + ' → ' + (c.lv + 1));
        b.innerHTML =
          '<span class="vp-card-ico">' + c.ico + '</span>' +
          '<span class="vp-card-main"><b>' + c.title + '</b><p>' + c.desc + '</p></span>' +
          '<span class="vp-card-side"><em>' + tag + '</em><i>' + (i + 1) + '</i></span>';
        b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); chooseCard(i); });
        elCards.appendChild(b);
      });
      elPickSub.textContent = 'LV ' + G.level + ' · 스킬을 고르세요' + (G.pickQueue > 1 ? ' (+' + (G.pickQueue - 1) + ')' : '');
    }

    function chooseCard(i) {
      if (!G.pick) return;
      var c = G.pick.cards[i];
      if (!c) return;
      if (c.kind === 'heal') {
        G.hp = Math.min(G.maxHp, G.hp + 1);
      } else if (c.kind === 'weapon') {
        W[c.key].lv = Math.min(WDEF[c.key].max, W[c.key].lv + 1);
        if (c.key === 'orb') W.orb.pos = [];
      } else if (c.kind === 'passive') {
        PS[c.key] = Math.min(PDEF[c.key].max, PS[c.key] + 1);
      }
      G.pickQueue = Math.max(0, G.pickQueue - 1);
      G.pick = null;
      try { api.sfx.tap(); } catch (e) { }
      SND.pick();
      if (G.pickQueue > 0) {
        openPick();
      } else {
        elPick.hidden = true;
      }
      updateHud(true);
    }

    /* ---------------- 입력 ---------------- */
    var keys = { left: false, right: false, up: false, down: false };
    var joy = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: -1, mag: 0, radius: 58 };

    function onPD(e) {
      if (G.phase !== 'run' || G.paused || G.pick) return;
      e.preventDefault();
      SND.unlock();
      try { api.sfx.unlock(); } catch (err) { }
      var v = toV(e);
      joy.active = true; joy.id = e.pointerId;
      joy.ox = v.x; joy.oy = v.y; joy.dx = 0; joy.dy = -1; joy.mag = 0;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function onPM(e) {
      if (!joy.active || e.pointerId !== joy.id) return;
      var v = toV(e);
      var dx = v.x - joy.ox, dy = v.y - joy.oy;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > 5) { joy.dx = dx / d; joy.dy = dy / d; }
      joy.mag = Math.min(1, d / joy.radius);
    }
    function onPU(e) {
      if (e && joy.id != null && e.pointerId !== joy.id) return;
      joy.active = false; joy.id = null; joy.mag = 0;
    }

    function onKeyDown(e) {
      var tg = e.target;
      if (tg && /^(input|textarea|select)$/i.test(tg.tagName)) return;
      if (tg && tg.isContentEditable) return;
      var k = e.key;
      if (G.pick) {
        if (k === '1' || k === '2' || k === '3') { e.preventDefault(); chooseCard(parseInt(k, 10) - 1); return; }
        if (k === 'Escape') { e.preventDefault(); return; }
      }
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; if (G.phase === 'run') e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; if (G.phase === 'run') e.preventDefault(); }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { keys.up = true; if (G.phase === 'run') e.preventDefault(); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { keys.down = true; if (G.phase === 'run') e.preventDefault(); }
      else if (k === 'p' || k === 'P' || k === 'Escape') {
        if (G.phase === 'run' && !G.pick) { e.preventDefault(); togglePause(); }
      } else if ((k === ' ' || k === 'Enter') && G.phase === 'ready') {
        e.preventDefault(); startGame();
      }
    }
    function onKeyUp(e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = false;
      else if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = false;
    }

    function togglePause(force) {
      if (G.phase !== 'run' || G.pick) return;
      var want = force === true ? true : !G.paused;
      if (want === G.paused) return;
      G.paused = want;
      joy.active = false; joy.id = null; joy.mag = 0;
      keys.left = keys.right = keys.up = keys.down = false;
      elPaused.hidden = !G.paused;
      if (G.paused) {
        elPauseInfo.textContent = fmtTime(G.t) + ' · ' + U.num(G.kills) + '킬';
        try { api.sfx.click(); } catch (e) { }
      }
    }

    elPause.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); togglePause(); });
    root.querySelector('#vpResume').addEventListener('click', function () { togglePause(false); });
    root.querySelector('#vpQuit').addEventListener('click', function () { api.back(); });
    root.querySelector('#vpStart').addEventListener('click', function () { SND.unlock(); startGame(); });

    cv.addEventListener('pointerdown', onPD);
    cv.addEventListener('pointermove', onPM);
    cv.addEventListener('pointerup', onPU);
    cv.addEventListener('pointercancel', onPU);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function onVis() {
      if (document.hidden && G.phase === 'run' && !G.paused) togglePause(true);
    }
    document.addEventListener('visibilitychange', onVis);

    /* ---------------- 시뮬레이션 ---------------- */
    function updatePlayer(dt) {
      var kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      var ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      var mx = 0, my = 0;
      if (joy.active && joy.mag > 0.06) { mx += joy.dx * joy.mag; my += joy.dy * joy.mag; }
      if (kx || ky) { var kl = Math.sqrt(kx * kx + ky * ky); mx += kx / kl; my += ky / kl; }
      var ml = Math.sqrt(mx * mx + my * my);
      if (ml > 1) { mx /= ml; my /= ml; ml = 1; }

      P.sp = 196 * (1 + 0.1 * PS.haste);
      P.vx = mx * P.sp; P.vy = my * P.sp;
      P.x += (P.vx + P.kx) * dt; P.y += (P.vy + P.ky) * dt;
      if (P.kx || P.ky) {
        var kdec = Math.pow(0.02, dt);
        P.kx *= kdec; P.ky *= kdec;
        if (Math.abs(P.kx) < 3) P.kx = 0;
        if (Math.abs(P.ky) < 3) P.ky = 0;
      }

      if (ml > 0.1) P.aim = Math.atan2(my, mx);
      else {
        var ne = nearestEnemy(99999);
        if (ne) P.aim = Math.atan2(ne.y - P.y, ne.x - P.x);
      }

      if (ml > 0.1) {
        P.trail.unshift({ x: P.x, y: P.y, a: 1 });
        if (P.trail.length > 7) P.trail.pop();
      } else if (P.trail.length) {
        P.trail.pop();
      }
      for (var i = 0; i < P.trail.length; i++) P.trail[i].a *= Math.pow(0.02, dt);

      cam.x += (P.x - VW / 2 - cam.x) * Math.min(1, dt * 9);
      cam.y += (P.y - VH / 2 - cam.y) * Math.min(1, dt * 9);
    }

    function nearestEnemy(maxD) {
      var best = null, bd = maxD == null ? 1e9 : maxD;
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.dead) continue;
        var d = dist(P.x, P.y, e.x, e.y);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }

    function updateEnemies(dt) {
      for (var i = enemies.length - 1; i >= 0; i--) {
        var e = enemies[i];
        if (e.dead) { enemies.splice(i, 1); continue; }
        if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);

        if (e.kx || e.ky) {
          e.x += e.kx * dt; e.y += e.ky * dt;
          var kd = Math.pow(0.12, dt);
          e.kx *= kd; e.ky *= kd;
          if (Math.abs(e.kx) < 2) e.kx = 0;
          if (Math.abs(e.ky) < 2) e.ky = 0;
        }

        var dx = P.x - e.x, dy = P.y - e.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var sp = e.sp;
        if (e.ranged) {
          if (d < 190) sp = -e.sp * 0.92;
          else if (d < 300) sp = e.sp * 0.12;
        }
        if (e.chargeT > 0) { e.chargeT = Math.max(0, e.chargeT - dt); sp = e.sp * 2.5; }
        else if (e.kind === 'elite') {
          e.chargeCd -= dt;
          if (e.chargeCd <= 0 && d < 420) { e.chargeCd = 4.2; e.chargeT = 0.8; parts.ring(e.x, e.y, 6, e.r + 30, e.col, 0.4, 3); }
        }

        e.wob += dt;
        var wa = Math.sin(e.wob * 2.2 + e.ph) * (e.kind === 'runner' ? 0.12 : 0.26);
        var ca = Math.cos(wa), sa = Math.sin(wa);
        var nx = (dx / d) * ca - (dy / d) * sa;
        var ny = (dx / d) * sa + (dy / d) * ca;
        e.vx = nx * sp; e.vy = ny * sp;
        e.x += nx * sp * dt;
        e.y += ny * sp * dt;

        // 원거리 사격
        if (e.ranged && d < 430) {
          e.fireT -= dt;
          if (e.fireT <= 0) {
            e.fireT = 2.5 + Math.random() * 1.1;
            if (eb.length < 90) {
              var ea = Math.atan2(dy, dx);
              eb.push({ x: e.x, y: e.y, vx: Math.cos(ea) * 168, vy: Math.sin(ea) * 168, r: 7, life: 0, ttl: 6.5 });
              SND.zap();
            }
          }
        }

        // 보스 탄막
        if (e.kind === 'boss') {
          e.fireT -= dt;
          if (e.fireT <= 0 && d < 640) {
            e.fireT = Math.max(1.6, 2.9 - G.t / 220);
            var bn = 8 + Math.min(6, Math.floor(G.t / 90));
            for (var k = 0; k < bn; k++) {
              var ba = (k / bn) * TAU + e.spinA;
              if (eb.length < 120) eb.push({ x: e.x, y: e.y, vx: Math.cos(ba) * 148, vy: Math.sin(ba) * 148, r: 7, life: 0, ttl: 7 });
            }
            e.spinA += 0.42;
            SND.zap();
            parts.ring(e.x, e.y, e.r * 0.6, e.r * 2.4, '#ff56d1', 0.45, 3);
          }
        }

        // 접촉 피해
        if (d < e.r + P.r) {
          var push = (e.r + P.r - d);
          e.x -= (dx / d) * push * 0.6;
          e.y -= (dy / d) * push * 0.6;
          hurt(1, e.x, e.y);
        }
      }
    }

    function updateEBullets(dt) {
      for (var i = eb.length - 1; i >= 0; i--) {
        var b = eb[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.life += dt;
        if (b.life > b.ttl) { eb.splice(i, 1); continue; }
        if (dist(b.x, b.y, P.x, P.y) < b.r + P.r - 1) {
          eb.splice(i, 1);
          hurt(1, e.x, e.y);
        }
      }
    }

    /* ---------------- 무기 ---------------- */
    function pushBullet(x, y, ax, ay, st) {
      if (bullets.length > 120) bullets.shift();
      bullets.push({
        x: x, y: y, vx: ax * st.spd, vy: ay * st.spd,
        r: st.r, dmg: st.dmg, pierce: st.pierce, life: 0, hits: []
      });
    }

    function fireDagger() {
      var st = daggerAt(W.dagger.lv);
      if (W.dagger.lv <= 0) return;
      var alive = [];
      for (var i = 0; i < enemies.length; i++) {
        if (!enemies[i].dead) alive.push(enemies[i]);
      }
      if (!alive.length) {
        pushBullet(P.x, P.y, Math.cos(P.aim), Math.sin(P.aim), st);
        SND.shot();
        return;
      }
      alive.sort(function (a, b) { return dist(P.x, P.y, a.x, a.y) - dist(P.x, P.y, b.x, b.y); });
      var inRange = alive.filter(function (e) { return dist(P.x, P.y, e.x, e.y) <= st.range; });
      if (!inRange.length) {
        pushBullet(P.x, P.y, Math.cos(P.aim), Math.sin(P.aim), st);
        return;
      }
      var n = Math.min(st.n, inRange.length);
      for (var j = 0; j < n; j++) {
        var t = inRange[j];
        var p = leadTarget(t, st.spd);
        var a = Math.atan2(p.y - P.y, p.x - P.x) + U.rand(-0.03, 0.03);
        pushBullet(P.x + Math.cos(a) * P.r, P.y + Math.sin(a) * P.r, Math.cos(a), Math.sin(a), st);
      }
      SND.shot();
    }

    /* 적이 움직일 자리를 미리 겨냥 (자동 조준이 빗나가지 않게) */
    function leadTarget(e, spd) {
      var d = dist(P.x, P.y, e.x, e.y);
      var tt = Math.min(0.9, d / Math.max(120, spd));
      return { x: e.x + (e.vx || 0) * tt * 0.9, y: e.y + (e.vy || 0) * tt * 0.9 };
    }

    function fireChain() {
      var st = chainAt(W.chain.lv);
      var used = [], cur = { x: P.x, y: P.y }, jump = st.range, hits = 0;
      for (var i = 0; i < st.n; i++) {
        var best = null, bd = jump;
        for (var j = 0; j < enemies.length; j++) {
          var e = enemies[j];
          if (e.dead || used.indexOf(e) >= 0) continue;
          var d = dist(cur.x, cur.y, e.x, e.y);
          if (d < bd) { bd = d; best = e; }
        }
        if (!best) break;
        used.push(best);
        makeBolt(cur.x, cur.y, best.x, best.y, 0.2);
        hitEnemy(best, st.dmg, (best.x - cur.x) * 0.6, (best.y - cur.y) * 0.6);
        parts.burst(best.x, best.y, 6, { colors: ['#ffd166', '#fff6c9', '#ffffff'], speedMin: 30, speedMax: 170, ttl: 0.32, size: 2.2, grav: 20 });
        cur = { x: best.x, y: best.y };
        jump = st.jump;
        hits++;
      }
      if (hits) SND.zap();
    }

    function firePulse() {
      var st = pulseAt(W.pulse.lv);
      if (waves.length > 8) waves.shift();
      waves.push({ x: P.x, y: P.y, r: 24, maxR: st.rad, dmg: st.dmg, life: 0, ttl: 0.55, hit: [] });
      SND.pulse();
      shaker.add(6, 0.2);
    }

    function makeBolt(x1, y1, x2, y2, ttl) {
      var seg = 6, pts = [];
      for (var i = 0; i <= seg; i++) {
        var f = i / seg;
        var nx = x1 + (x2 - x1) * f, ny = y1 + (y2 - y1) * f;
        if (i > 0 && i < seg) { nx += U.rand(-10, 10); ny += U.rand(-10, 10); }
        pts.push(nx, ny);
      }
      if (bolts.length > 30) bolts.shift();
      bolts.push({ pts: pts, life: 0, ttl: ttl || 0.22 });
    }

    function updateBullets(dt) {
      for (var i = bullets.length - 1; i >= 0; i--) {
        var b = bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.life += dt;
        var gone = b.life > 1.2;
        if (!gone) {
          for (var j = 0; j < enemies.length; j++) {
            var e = enemies[j];
            if (e.dead || b.hits.indexOf(e) >= 0) continue;
            if (dist(b.x, b.y, e.x, e.y) < e.r + b.r) {
              b.hits.push(e);
              hitEnemy(e, b.dmg, b.vx * 0.18, b.vy * 0.18);
              if (b.pierce > 0) b.pierce--;
              else { gone = true; }
              break;
            }
          }
        }
        if (gone) bullets.splice(i, 1);
      }
    }

    function updateWeapons(dt) {
      // 1) 플라즈마 단검
      if (W.dagger.lv > 0) {
        W.dagger.cd -= dt;
        if (W.dagger.cd <= 0) {
          fireDagger();
          W.dagger.cd = daggerAt(W.dagger.lv).cd * atkMul();
        }
      }
      // 2) 회전 위성 오브
      if (W.orb.lv > 0) {
        var os = orbAt(W.orb.lv);
        W.orb.ang += os.spin * dt;
        W.orb.pos = [];
        for (var i = 0; i < os.n; i++) {
          var a = W.orb.ang + (i / os.n) * TAU;
          var ox = P.x + Math.cos(a) * os.rad;
          var oy = P.y + Math.sin(a) * os.rad;
          W.orb.pos.push({ x: ox, y: oy });
          for (var j = 0; j < enemies.length; j++) {
            var e = enemies[j];
            if (e.dead || e.orbT > G.t) continue;
            if (dist(ox, oy, e.x, e.y) < e.r + os.r) {
              e.orbT = G.t + 0.42;
              hitEnemy(e, os.dmg, Math.cos(a) * 90, Math.sin(a) * 90);
            }
          }
        }
      }
      // 3) 체인 라이트닝
      if (W.chain.lv > 0) {
        W.chain.cd -= dt;
        if (W.chain.cd <= 0) {
          fireChain();
          W.chain.cd = chainAt(W.chain.lv).cd * atkMul();
        }
      }
      // 4) 펄스 파동
      if (W.pulse.lv > 0) {
        W.pulse.cd -= dt;
        if (W.pulse.cd <= 0) {
          firePulse();
          W.pulse.cd = pulseAt(W.pulse.lv).cd * atkMul();
        }
      }
    }

    function updateWaves(dt) {
      for (var i = waves.length - 1; i >= 0; i--) {
        var w = waves[i];
        w.life += dt;
        var k = Math.min(1, w.life / w.ttl);
        w.r = U.lerp(24, w.maxR, k);
        if (k >= 1) { waves.splice(i, 1); continue; }
        for (var j = 0; j < enemies.length; j++) {
          var e = enemies[j];
          if (e.dead || w.hit.indexOf(e) >= 0) continue;
          var d = dist(w.x, w.y, e.x, e.y);
          if (Math.abs(d - w.r) < 20 + e.r * 0.5) {
            w.hit.push(e);
            var nx = d > 0.01 ? (e.x - w.x) / d : 1;
            var ny = d > 0.01 ? (e.y - w.y) / d : 0;
            hitEnemy(e, w.dmg, nx * 240, ny * 240);
          }
        }
      }
      // 볼트 수명
      for (var b = bolts.length - 1; b >= 0; b--) {
        bolts[b].life += dt;
        if (bolts[b].life > bolts[b].ttl) bolts.splice(b, 1);
      }
      // 데미지 숫자
      for (var f = floats.length - 1; f >= 0; f--) {
        var fl = floats[f];
        fl.life += dt;
        fl.y += fl.vy * dt;
        fl.vy *= Math.pow(0.4, dt);
        if (fl.life > fl.ttl) floats.splice(f, 1);
      }
    }

    function updateGems(dt) {
      var pr = pickupR();
      var fever = G.magnetUntil > G.t;
      if (!fever && !elFever.hidden) elFever.hidden = true;
      for (var i = gems.length - 1; i >= 0; i--) {
        var g = gems[i];
        g.life += dt;
        g.spin += dt * 2.4;
        var dx = P.x - g.x, dy = P.y - g.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var range = fever ? 1500 : pr;
        if (d < range) {
          var sp = fever ? 780 : U.lerp(160, 620, 1 - Math.min(1, d / range));
          g.x += (dx / d) * sp * dt;
          g.y += (dy / d) * sp * dt;
        } else {
          g.x += g.vx * dt; g.y += g.vy * dt;
          g.vx *= Math.pow(0.06, dt); g.vy *= Math.pow(0.06, dt);
        }
        if (d < 17) {
          collectGem(g);
          gems.splice(i, 1);
        } else if (g.life > 40) {
          gems.splice(i, 1);
        }
      }
    }

    function updateWavesTimeline() {
      if (G.t < G.nextBossT) return;
      if (boss && !boss.dead) { G.nextBossT = G.t + 5; return; }
      spawnBossWave();
      G.nextBossT = G.t + BOSS_EVERY;
      updateHud(true);
    }

    function simulate(dt) {
      G.t += dt;
      shaker.update(dt);
      updatePlayer(dt);
      updateSpawning(dt);
      updateWavesTimeline();
      updateEnemies(dt);
      updateWeapons(dt);
      updateBullets(dt);
      updateEBullets(dt);
      updateWaves(dt);
      updateGems(dt);
      parts.update(dt);
      if (G.hitTint > 0) G.hitTint = Math.max(0, G.hitTint - dt * 2.4);
      G.hudT += dt;
      if (G.hudT >= 0.12) { G.hudT = 0; updateHud(); }
    }

    /* ---------------- HUD ---------------- */
    function updateHud(force) {
      var hearts = '';
      for (var i = 0; i < G.maxHp; i++) hearts += (i < G.hp ? '❤️' : '🖤');
      if (elHp.textContent !== hearts) elHp.textContent = hearts;
      var tm = fmtTime(G.t);
      if (elTime.textContent !== tm) elTime.textContent = tm;
      var kt = '💀 ' + U.num(G.kills);
      if (elKills.textContent !== kt) elKills.textContent = kt;
      var pct = Math.max(0, Math.min(100, (G.xp / G.xpNeed) * 100));
      elXp.style.width = pct + '%';
      var xt = 'LV ' + G.level + ' · ' + G.xp + '/' + G.xpNeed;
      if (elXpTxt.textContent !== xt) elXpTxt.textContent = xt;

      if (boss && !boss.dead) {
        elBossBar.hidden = false;
        if (elBossName.textContent !== boss.name) elBossName.textContent = boss.name;
        elBossFill.style.width = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) + '%';
      } else if (!elBossBar.hidden) {
        elBossBar.hidden = true;
      }

      var sig = W.dagger.lv + '|' + W.orb.lv + '|' + W.chain.lv + '|' + W.pulse.lv + '|' + PS.magnet + '|' + PS.haste;
      if (force || sig !== G.wepsSig) {
        G.wepsSig = sig;
        elWeps.textContent = '';
        WORDER.forEach(function (k) {
          if (W[k].lv <= 0) return;
          var s = document.createElement('span');
          s.className = 'vp-wep';
          s.style.setProperty('--acc', WDEF[k].accent);
          s.textContent = WDEF[k].ico + W[k].lv;
          elWeps.appendChild(s);
        });
        if (PS.magnet > 0) addPassChip('🧲', PS.magnet, '#ffd166');
        if (PS.haste > 0) addPassChip('⚡', PS.haste, '#5affc8');
      }
      if (G.magnetUntil > G.t && elFever.hidden) elFever.hidden = false;
    }
    function addPassChip(ico, lv, col) {
      var s = document.createElement('span');
      s.className = 'vp-wep is-pass';
      s.style.setProperty('--acc', col);
      s.textContent = ico + lv;
      elWeps.appendChild(s);
    }

    function banner(txt, col) {
      elBanner.textContent = txt;
      elBanner.style.color = col || '#eafcff';
      elBanner.style.textShadow = '0 0 18px ' + (col || '#3ee7ff') + ',0 0 46px rgba(255,86,209,.5)';
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
    }

    /* ---------------- 게임오버 ---------------- */
    function coinReward(s) {
      if (s >= 20000) return 40;
      if (s >= 12000) return 34;
      if (s >= 7000) return 27;
      if (s >= 4000) return 20;
      if (s >= 2000) return 13;
      if (s >= 800) return 8;
      if (s >= 300) return 3;
      return 0;
    }

    function gameOver() {
      if (G.phase === 'over') return;
      G.phase = 'over';
      G.paused = false;
      G.pick = null;
      G.pickQueue = 0;
      elPick.hidden = true;
      elPaused.hidden = true;

      var score = scoreNow();
      var isBest = api.setBest(score);
      var reward = Math.min(40, coinReward(score));
      if (reward > 0) api.addCoins(reward, '네온 뱀서라이크 점수');

      SND.death();
      try { api.sfx.lose(); } catch (e) { }
      shaker.add(20, 0.65);
      parts.burst(P.x, P.y, 42, { colors: ['#9df3ff', '#ffffff', '#ff56d1', '#ffd166'], speedMin: 90, speedMax: 380, ttl: 1.0, size: 3.4, grav: 40 });
      parts.ring(P.x, P.y, 8, 200, '#ff56d1', 0.9, 6);
      updateHud(true);

      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.id = 'vpOver';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '🗡️') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '생존 종료') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : '카드 조합을 바꾸면 더 오래 버틸 수 있어요') + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(score) + '</b></div>' +
            '<div class="gm-result-cell"><small>생존 시간</small><b>' + fmtTime(G.t) + '</b></div>' +
            '<div class="gm-result-cell"><small>처치</small><b>' + U.num(G.kills) + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-6px 0 12px;font-size:11px">' +
            'LV ' + G.level + (G.bossKills ? ' · 보스 ' + G.bossKills + ' 처치' : '') +
            ' · 최고 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="vpAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="vpLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#vpAgain').addEventListener('click', function () { ov.remove(); startGame(); });
      ov.querySelector('#vpLeave').addEventListener('click', function () { api.back(); });
    }

    /* ---------------- 렌더 ---------------- */
    function drawGrid(t) {
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, VW, VH);

      // 성운 글로우 (플레이어 이동에 살짝 반응)
      if (!PERF.low) {
        ctx.globalCompositeOperation = 'lighter';
        glowAt(VW * 0.5 - (cam.x * 0.05 % 120), VH * 0.28, 240, 'rgba(62,231,255,.10)', 0.9);
        glowAt(VW * 0.2 + (cam.y * 0.04 % 90), VH * 0.78, 210, 'rgba(255,86,209,.09)', 0.9);
        ctx.globalCompositeOperation = 'source-over';
      }

      var step = 64;
      var ox = -(((cam.x % step) + step) % step);
      var oy = -(((cam.y % step) + step) % step);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(62,231,255,.075)';
      ctx.beginPath();
      for (var x = ox; x <= VW; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, VH); }
      for (var y = oy; y <= VH; y += step) { ctx.moveTo(0, y); ctx.lineTo(VW, y); }
      ctx.stroke();

      var step5 = step * 5;
      var ox5 = -(((cam.x % step5) + step5) % step5);
      var oy5 = -(((cam.y % step5) + step5) % step5);
      ctx.strokeStyle = 'rgba(255,86,209,.10)';
      ctx.beginPath();
      for (x = ox5; x <= VW; x += step5) { ctx.moveTo(x, 0); ctx.lineTo(x, VH); }
      for (y = oy5; y <= VH; y += step5) { ctx.moveTo(0, y); ctx.lineTo(VW, y); }
      ctx.stroke();

      // 떠다니는 먼지
      ctx.globalCompositeOperation = 'lighter';
      var moteN = PERF.low ? 20 : motes.length;
      for (var i = 0; i < moteN; i++) {
        var m = motes[i];
        var px = ((m.x * VW - cam.x * m.z) % VW + VW * 2) % VW;
        var py = ((m.y * VH - cam.y * m.z + t * 8 * m.z) % VH + VH * 2) % VH;
        ctx.globalAlpha = 0.14 + m.z * 0.32;
        ctx.fillStyle = m.z > 0.5 ? '#ff9de6' : '#9df3ff';
        ctx.beginPath(); ctx.arc(px, py, m.s, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function drawGems(t) {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < gems.length; i++) {
        var g = gems[i];
        var col = g.v >= 5 ? '#ffd166' : '#3ee7ff';
        var pulse = 0.82 + Math.sin(t * 6 + g.spin) * 0.18;
        glowAt(g.x, g.y, 22 * pulse, col, 0.5);
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.spin);
        var s = g.v >= 5 ? 7 : 5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(s * 0.66, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.66, 0);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    function shapePath(kind, r) {
      ctx.beginPath();
      if (kind === 'tri') {
        ctx.moveTo(0, -r * 1.15); ctx.lineTo(r * 0.95, r * 0.8); ctx.lineTo(-r * 0.95, r * 0.8); ctx.closePath();
      } else if (kind === 'diamond') {
        ctx.moveTo(0, -r * 1.25); ctx.lineTo(r * 0.9, 0); ctx.lineTo(0, r * 1.25); ctx.lineTo(-r * 0.9, 0); ctx.closePath();
      } else if (kind === 'hex') {
        for (var i = 0; i < 6; i++) {
          var a = (i / 6) * TAU - Math.PI / 2;
          var x = Math.cos(a) * r, y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
      } else if (kind === 'square') {
        ctx.rect(-r * 0.82, -r * 0.82, r * 1.64, r * 1.64);
      } else if (kind === 'elite') {
        for (var j = 0; j < 8; j++) {
          var a2 = (j / 8) * TAU - Math.PI / 2;
          var rr = j % 2 ? r * 0.62 : r;
          var x2 = Math.cos(a2) * rr, y2 = Math.sin(a2) * rr;
          if (j === 0) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2);
        }
        ctx.closePath();
      } else if (kind === 'boss') {
        for (var k = 0; k < 6; k++) {
          var a3 = (k / 6) * TAU;
          var x3 = Math.cos(a3) * r, y3 = Math.sin(a3) * r;
          if (k === 0) ctx.moveTo(x3, y3); else ctx.lineTo(x3, y3);
        }
        ctx.closePath();
      } else {
        ctx.arc(0, 0, r, 0, TAU);
      }
    }

    function drawEnemies(t) {
      // 무리가 아주 많아지면 발광·눈을 생략해 프레임을 지킨다 (모양·색은 그대로)
      var cheap = enemies.length > 68;
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.dead) continue;
        var big = e.kind === 'boss' || e.kind === 'elite';
        var col = e.flash > 0 ? '#ffffff' : e.col;
        var ang = Math.atan2(P.y - e.y, P.x - e.x) - Math.PI / 2;

        ctx.save();
        ctx.translate(e.x, e.y);

        if (!cheap || big) {
          ctx.globalCompositeOperation = 'lighter';
          glowAt(0, 0, e.r * (big ? 3.1 : 2.4), e.col, big ? 0.42 : 0.24);
          ctx.globalCompositeOperation = 'source-over';
        }

        if (big) {
          ctx.save();
          ctx.rotate(t * (e.kind === 'boss' ? 0.5 : 0.9));
          ctx.strokeStyle = e.col;
          ctx.globalAlpha = 0.5;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 1.34, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = 0.26;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 1.62, 0.4, 0.4 + Math.PI * 1.24);
          ctx.stroke();
          ctx.restore();
        }

        ctx.rotate(ang);
        shapePath(e.shape, e.r);
        ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.col2;
        ctx.globalAlpha = 0.86;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.lineWidth = big ? 3 : 2;
        ctx.strokeStyle = col;
        ctx.stroke();

        ctx.rotate(-ang);
        // 눈
        if (!cheap || big) {
          ctx.fillStyle = e.flash > 0 ? '#ff2d6a' : '#ffffff';
          ctx.beginPath();
          ctx.arc(-e.r * 0.26, -e.r * 0.1, Math.max(1.6, e.r * 0.14), 0, TAU);
          ctx.arc(e.r * 0.26, -e.r * 0.1, Math.max(1.6, e.r * 0.14), 0, TAU);
          ctx.fill();
        }

        // 체력 표시 (맞은 뒤 잠깐)
        if (big && e.hp < e.maxHp) {
          ctx.fillStyle = 'rgba(0,0,0,.5)';
          ctx.fillRect(-e.r, -e.r - 10, e.r * 2, 4);
          ctx.fillStyle = e.col;
          ctx.fillRect(-e.r, -e.r - 10, e.r * 2 * Math.max(0, e.hp / e.maxHp), 4);
        }
        ctx.restore();
      }
    }

    function drawBullets() {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < bullets.length; i++) {
        var b = bullets[i];
        glowAt(b.x, b.y, 20, '#9df3ff', 0.55);
        var a = Math.atan2(b.vy, b.vx);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(a);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(11, 0); ctx.lineTo(-6, 3.4); ctx.lineTo(-6, -3.4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    function drawOrbs(t) {
      if (W.orb.lv <= 0) return;
      var os = orbAt(W.orb.lv);
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < W.orb.pos.length; i++) {
        var p = W.orb.pos[i];
        glowAt(p.x, p.y, 30, '#c084fc', 0.55);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, os.r - 1, 0, TAU); ctx.stroke();
        // 궤적 점
        ctx.globalAlpha = 0.24;
        for (var k = 1; k <= 3; k++) {
          var a = W.orb.ang + (i / os.n) * TAU - k * 0.1;
          ctx.fillStyle = '#c084fc';
          ctx.beginPath(); ctx.arc(P.x + Math.cos(a) * os.rad, P.y + Math.sin(a) * os.rad, 3.4 - k * 0.7, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    function drawWaves() {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < waves.length; i++) {
        var w = waves[i];
        var k = 1 - w.life / w.ttl;
        ctx.globalAlpha = Math.max(0, k * 0.9);
        ctx.strokeStyle = '#ff56d1';
        ctx.lineWidth = 6 * k + 1.5;
        ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, TAU); ctx.stroke();
        ctx.globalAlpha = Math.max(0, k * 0.3);
        ctx.strokeStyle = '#9df3ff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(w.x, w.y, w.r * 0.86, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function drawBolts() {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < bolts.length; i++) {
        var b = bolts[i];
        var k = 1 - b.life / b.ttl;
        ctx.globalAlpha = Math.max(0, k);
        ctx.strokeStyle = '#fff6c9';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(b.pts[0], b.pts[1]);
        for (var j = 2; j < b.pts.length; j += 2) ctx.lineTo(b.pts[j], b.pts[j + 1]);
        ctx.stroke();
        ctx.strokeStyle = '#ffd166';
        ctx.globalAlpha = Math.max(0, k * 0.4);
        ctx.lineWidth = 8;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function drawEBullets() {
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < eb.length; i++) {
        var b = eb[i];
        glowAt(b.x, b.y, 24, '#ff56d1', 0.6);
        ctx.fillStyle = '#ffe3f7';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.6, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#ff56d1'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    function drawPlayer(t) {
      // 잔상
      ctx.globalCompositeOperation = 'lighter';
      for (var i = P.trail.length - 1; i >= 0; i--) {
        var g = P.trail[i];
        ctx.globalAlpha = Math.max(0, g.a) * 0.24 * (1 - i / 8);
        ctx.fillStyle = '#3ee7ff';
        ctx.beginPath(); ctx.arc(g.x, g.y, P.r * (1 - i * 0.06), 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;

      var inv = G.invUntil > G.t;
      var blink = inv && Math.floor(t * 18) % 2 === 0;

      glowAt(P.x, P.y, 74, '#3ee7ff', blink ? 0.3 : 0.55);
      ctx.globalCompositeOperation = 'source-over';

      ctx.save();
      ctx.translate(P.x, P.y);
      ctx.rotate(P.aim + Math.PI / 2);

      // 칼날형 코어
      ctx.fillStyle = blink ? '#ffffff' : '#dbffff';
      ctx.beginPath();
      ctx.moveTo(0, -P.r * 1.5);
      ctx.lineTo(P.r * 0.72, P.r * 0.5);
      ctx.lineTo(0, P.r * 0.16);
      ctx.lineTo(-P.r * 0.72, P.r * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3ee7ff';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();

      // 회전 링
      ctx.save();
      ctx.translate(P.x, P.y);
      ctx.rotate(t * 1.4);
      ctx.strokeStyle = 'rgba(157,243,255,.75)';
      ctx.lineWidth = 2;
      for (var s = 0; s < 3; s++) {
        ctx.beginPath();
        ctx.arc(0, 0, P.r + 8, s * (TAU / 3), s * (TAU / 3) + 0.7);
        ctx.stroke();
      }
      ctx.restore();

      // 흡수 범위(자석)
      if (PS.magnet > 0) {
        ctx.save();
        ctx.globalAlpha = 0.12;
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([6, 9]);
        ctx.beginPath(); ctx.arc(P.x, P.y, pickupR(), 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }

    function drawFloats() {
      ctx.textAlign = 'center';
      for (var i = 0; i < floats.length; i++) {
        var f = floats[i];
        var k = 1 - f.life / f.ttl;
        ctx.globalAlpha = Math.max(0, k);
        ctx.font = (f.big ? '900 15px' : '800 11px') + ' system-ui,-apple-system,Segoe UI,sans-serif';
        ctx.fillStyle = f.col;
        ctx.fillText(f.txt, f.x, f.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }

    function drawJoystick() {
      if (!joy.active) return;
      var R = joy.radius;
      var kx = joy.ox + joy.dx * joy.mag * R;
      var ky = joy.oy + joy.dy * joy.mag * R;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = 'rgba(157,243,255,.6)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(joy.ox, joy.oy, R, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(157,243,255,.07)';
      ctx.beginPath(); ctx.arc(joy.ox, joy.oy, R, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath(); ctx.arc(kx, ky, 15, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(62,231,255,.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(kx, ky, 15, 0, TAU); ctx.stroke();
      ctx.restore();
    }

    function render(now) {
      var t = now / 1000;
      var sk = shaker.offset();
      ctx.setTransform(rx * scale, 0, 0, ry * scale, 0, 0);
      drawGrid(t);

      ctx.save();
      ctx.translate(-cam.x + sk.x, -cam.y + sk.y);

      drawGems(t);
      drawWaves();
      drawEnemies(t);
      drawBullets();
      drawOrbs(t);
      drawBolts();
      drawEBullets();
      drawPlayer(t);
      parts.draw(ctx);
      drawFloats();

      ctx.restore();

      if (!PERF.low) {
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, VW, VH);
      }
      if (G.hitTint > 0.01) {
        ctx.globalAlpha = Math.min(1, G.hitTint) * 0.9;
        ctx.fillStyle = hurtGrad;
        ctx.fillRect(0, 0, VW, VH);
        ctx.globalAlpha = 1;
      }
      if (G.paused) {
        ctx.fillStyle = 'rgba(4,6,14,.35)';
        ctx.fillRect(0, 0, VW, VH);
      }
      drawJoystick();
    }

    /* ---------------- 루프 ---------------- */
    var raf = 0, last = 0, alive = true;
    function loop(now) {
      if (!alive) return;
      if (!last) last = now;
      var raw = Math.max(0, now - last);
      var dt = Math.min(0.05, raw / 1000);
      last = now;
      if (raw > 0 && raw < 200) {
        PERF.avg = PERF.avg * 0.92 + raw * 0.08;
        PERF.low = PERF.avg > 25;
      }
      if (G.phase === 'run' && !G.paused && !G.pick) simulate(dt);
      else if (G.phase !== 'run') shaker.update(dt);
      render(now);
      raf = requestAnimationFrame(loop);
    }

    /* ---------------- 시작 ---------------- */
    layout();
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(stageEl);
    }
    var onResize = function () { layout(); };
    window.addEventListener('resize', onResize);
    updateHud(true);
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVis);
        root.textContent = '';
      },
      pause: function () { if (G.phase === 'run') togglePause(true); },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, pickQueue: G.pickQueue,
            pick: G.pick ? { cards: G.pick.cards.map(function (c) { return c.key + (c.isNew ? '(new)' : '') + ':' + c.lv; }) } : null,
            t: Math.round(G.t * 100) / 100, score: scoreNow(), kills: G.kills, bossKills: G.bossKills,
            hp: G.hp, maxHp: G.maxHp, level: G.level, xp: G.xp, xpNeed: G.xpNeed,
            weapons: { dagger: W.dagger.lv, orb: W.orb.lv, chain: W.chain.lv, pulse: W.pulse.lv },
            passives: { magnet: PS.magnet, haste: PS.haste },
            counts: { enemies: enemies.length, bullets: bullets.length, gems: gems.length, eb: eb.length, waves: waves.length, bolts: bolts.length, floats: floats.length, orbs: W.orb.pos.length },
            boss: (boss && !boss.dead) ? { name: boss.name, kind: boss.kind, hp: Math.round(boss.hp), maxHp: Math.round(boss.maxHp) } : null,
            player: { x: Math.round(P.x), y: Math.round(P.y) },
            cam: { x: Math.round(cam.x), y: Math.round(cam.y) },
            magnetFever: G.magnetUntil > G.t,
            joy: joy.active ? { dx: Math.round(joy.dx * 100) / 100, dy: Math.round(joy.dy * 100) / 100, mag: Math.round(joy.mag * 100) / 100 } : null,
            coins: GL.state.coins, best: GL.getBest('vampire'),
            size: { cssW: cssW, cssH: cssH, VW: VW, VH: VH, scale: Math.round(scale * 1000) / 1000, dpr: dpr },
            readyVisible: !elReady.hidden,
            overlay: !!frameEl.querySelector('#vpOver'),
            pickVisible: !elPick.hidden,
            hud: {
              hearts: elHp.textContent, time: elTime.textContent, kills: elKills.textContent,
              xp: elXpTxt.textContent, weps: elWeps.textContent.replace(/\s+/g, ' ').trim(),
              bossBar: !elBossBar.hidden, fever: !elFever.hidden
            }
          };
        },
        start: startGame,
        setPlayer: function (x, y) { P.x = x; P.y = y; cam.x = x - VW / 2; cam.y = y - VH / 2; },
        spawn: function (kind, x, y) { return spawnEnemy(kind || 'grunt', x, y); },
        spawnRing: function (n, radius) {
          for (var i = 0; i < (n || 8); i++) {
            var a = (i / (n || 8)) * TAU;
            spawnEnemy(i % 3 === 0 ? 'runner' : 'grunt', P.x + Math.cos(a) * (radius || 180), P.y + Math.sin(a) * (radius || 180));
          }
        },
        addXp: function (v) { for (var i = 0; i < (v || 1); i++) collectGem({ v: 1 }); },
        levelUpNow: function () { collectGem({ v: G.xpNeed - G.xp }); },
        choose: chooseCard,
        pickCards: function () { return G.pick ? G.pick.cards.map(function (c) { return { key: c.key, kind: c.kind, lv: c.lv, isNew: !!c.isNew, title: c.title, desc: c.desc }; }) : null; },
        killAll: function () { enemies.slice().forEach(function (e) { if (!e.dead) killEnemy(e); }); },
        hurt: function (n) { G.invUntil = -1; hurt(n || 1); },
        setHp: function (n) { G.hp = Math.max(0, n); updateHud(true); },
        bossNow: function () { spawnBossWave(); },
        hurtBoss: function (d) { if (boss) { boss.hp -= (d || 100); if (boss.hp <= 0) killEnemy(boss); } },
        forceOver: function () { G.hp = 0; updateHud(true); gameOver(); },
        gemAt: function (x, y, v) { pushGem(makeGem(x == null ? P.x + 30 : x, y == null ? P.y : y, v || 1)); },
        gems: function () { return gems.map(function (g) { return { x: Math.round(g.x), y: Math.round(g.y), v: g.v }; }); },
        nearestGem: function () {
          var best = null, bd = 1e9;
          gems.forEach(function (g) { var d = dist(P.x, P.y, g.x, g.y); if (d < bd) { bd = d; best = { x: g.x, y: g.y, v: g.v, d: Math.round(d) }; } });
          return best;
        },
        enemiesNear: function (r) {
          return enemies.filter(function (e) { return !e.dead && dist(P.x, P.y, e.x, e.y) < (r || 200); })
            .map(function (e) { return { kind: e.kind, x: Math.round(e.x), y: Math.round(e.y), hp: Math.round(e.hp) }; });
        },
        togglePause: function () { togglePause(); },
        reset: resetGame
      }
    };
  }

  /* ============================================================
     카드 프리뷰 — 실시간 네온 아레나
     ============================================================ */
  function preview(ctx, w, h, t) {
    var k = Math.max(0.4, Math.min(w / 320, h / 200));
    var tsec = t / 1000;
    var px = w * 0.5, py = h * 0.62;

    ctx.save();
    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a0b1c');
    bg.addColorStop(0.62, '#05060f');
    bg.addColorStop(1, '#12061b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 스크롤 그리드
    var cell = 34 * k;
    var ox = (tsec * 9) % cell, oy = (tsec * 5) % cell;
    ctx.strokeStyle = 'rgba(62,231,255,.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gy = oy - cell; gy < h + cell; gy += cell) { ctx.moveTo(0, gy); ctx.lineTo(w, gy); }
    for (var gx = ox - cell; gx < w + cell; gx += cell) { ctx.moveTo(gx, 0); ctx.lineTo(gx, h); }
    ctx.stroke();

    // 접근하는 적 (어두운 몸통 + 네온 외곽선)
    for (var i = 0; i < 5; i++) {
      var ang = -Math.PI / 2 + (i - 2) * 0.5;
      var dd = (54 + ((tsec * 16 + i * 23) % 62)) * k;
      var ex = px + Math.cos(ang) * dd * 1.5;
      var ey = py + Math.sin(ang) * dd * 0.92;
      var er = (5.4 + (i % 2) * 1.4) * k;
      var rot = Math.atan2(py - ey, px - ex) + Math.PI / 2;
      ctx.save();
      ctx.translate(ex, ey);
      var gl = ctx.createRadialGradient(0, 0, 0, 0, 0, er * 2.6);
      gl.addColorStop(0, 'rgba(255,95,138,.34)');
      gl.addColorStop(1, 'rgba(255,95,138,0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(0, 0, er * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, -er * 1.15); ctx.lineTo(er, er * 0.8); ctx.lineTo(-er, er * 0.8);
      ctx.closePath();
      ctx.fillStyle = 'rgba(58,10,28,.92)';
      ctx.fill();
      ctx.strokeStyle = '#ff7aa8';
      ctx.lineWidth = Math.max(1.4, 2.1 * k);
      ctx.stroke();
      ctx.fillStyle = '#ffe6f2';
      ctx.beginPath();
      ctx.arc(-er * 0.26, -er * 0.06, Math.max(0.7, er * 0.16), 0, Math.PI * 2);
      ctx.arc(er * 0.26, -er * 0.06, Math.max(0.7, er * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 플라즈마 단검 탄환
    ctx.globalCompositeOperation = 'lighter';
    for (var b = 0; b < 3; b++) {
      var ph = (tsec * 1.15 + b * 0.34) % 1;
      var ba = -Math.PI / 2 + (b - 1) * 0.34;
      var bx = px + Math.cos(ba) * ph * 96 * k;
      var by = py + Math.sin(ba) * ph * 96 * k;
      var len = 11 * k;
      ctx.globalAlpha = 0.95 - ph * 0.5;
      ctx.strokeStyle = '#9df3ff';
      ctx.lineWidth = Math.max(1.6, 2.6 * k);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ba) * len, by + Math.sin(ba) * len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 위성 오브
    for (var o = 0; o < 2; o++) {
      var oa = tsec * 2.2 + o * Math.PI;
      var orbx = px + Math.cos(oa) * 26 * k, orby = py + Math.sin(oa) * 26 * k;
      var og = ctx.createRadialGradient(orbx, orby, 0, orbx, orby, 9 * k);
      og.addColorStop(0, 'rgba(192,132,252,.95)');
      og.addColorStop(1, 'rgba(192,132,252,0)');
      ctx.fillStyle = og;
      ctx.beginPath(); ctx.arc(orbx, orby, 9 * k, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(orbx, orby, Math.max(1.4, 2.4 * k), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(192,132,252,.9)';
      ctx.lineWidth = Math.max(1, 1.6 * k);
      ctx.beginPath(); ctx.arc(orbx, orby, 6.4 * k, 0, Math.PI * 2); ctx.stroke();
    }

    // 젬
    for (var gm = 0; gm < 4; gm++) {
      var ga = gm * 1.5 + 0.7;
      var gd = (30 + gm * 7) * k;
      var gemx = px + Math.cos(ga) * gd, gemy = py + Math.sin(ga) * gd * 0.7 + 20 * k;
      var tw = 0.55 + Math.sin(tsec * 5 + gm) * 0.45;
      ctx.fillStyle = gm % 3 === 2 ? 'rgba(255,209,102,' + (0.55 + tw * 0.45) + ')' : 'rgba(62,231,255,' + (0.5 + tw * 0.5) + ')';
      var gs = 3.4 * k;
      ctx.beginPath();
      ctx.moveTo(gemx, gemy - gs); ctx.lineTo(gemx + gs * 0.68, gemy); ctx.lineTo(gemx, gemy + gs); ctx.lineTo(gemx - gs * 0.68, gemy);
      ctx.closePath(); ctx.fill();
    }

    // 플레이어 — 회전하는 칼날 코어
    var pgd = ctx.createRadialGradient(px, py, 0, px, py, 26 * k);
    pgd.addColorStop(0, 'rgba(157,243,255,.9)');
    pgd.addColorStop(0.45, 'rgba(62,231,255,.34)');
    pgd.addColorStop(1, 'rgba(62,231,255,0)');
    ctx.fillStyle = pgd;
    ctx.beginPath(); ctx.arc(px, py, 26 * k, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-Math.PI / 2 + Math.sin(tsec * 1.6) * 0.24);
    ctx.beginPath();
    ctx.moveTo(0, -9.5 * k); ctx.lineTo(5.4 * k, 5.2 * k); ctx.lineTo(0, 2.6 * k); ctx.lineTo(-5.4 * k, 5.2 * k);
    ctx.closePath();
    ctx.fillStyle = '#eafcff';
    ctx.fill();
    ctx.strokeStyle = '#3ee7ff';
    ctx.lineWidth = Math.max(1.2, 1.8 * k);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(157,243,255,.8)';
    ctx.lineWidth = Math.max(1.2, 1.8 * k);
    for (var a2 = 0; a2 < 3; a2++) {
      ctx.beginPath();
      ctx.arc(px, py, 14 * k, a2 * (Math.PI * 2 / 3) + tsec * 1.3, a2 * (Math.PI * 2 / 3) + tsec * 1.3 + 0.72);
      ctx.stroke();
    }

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.26, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.6)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  GL.register({
    id: 'vampire',
    title: '네온 뱀서라이크',
    icon: '🗡️',
    genre: 'action',
    accent: '#ff56d1',
    badge: '액션·로그라이트',
    isNew: true,
    desc: '웨이브 서바이벌. 도망치면 무기가 자동으로 쏴요. 젬으로 레벨업 카드를 골라 무기를 키우고 30초 보스 웨이브를 버텨라.',
    keywords: '뱀서라이크 뱀파이어 서바이벌 vampire survivors 로그라이트 생존 웨이브 조이스틱 자동공격 레벨업 카드 무기 보스 젬',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
