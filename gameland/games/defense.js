/* ============================================================
   🏰 네온 미니 디펜스 — GameLand 모듈 (v1.4)
   ------------------------------------------------------------
   • 7×11 그리드 전장 위에 구불구불한 네온 에너지 경로
   • 빈 타일 탭 → 타워 건설 / 설치된 타워 탭 → 업그레이드(Lv.1~3)·판매(70%)
   • 타워 3종: ⚡펄스 터렛(연사) · ❄️프로스트 타워(슬로우) · 💥캐논 레일건(폭발)
   • 웨이브 1~20, 매 5웨이브 👑보스, 조기 호출 보너스, ×1/×2 배속
   • 게임랜드 규격: 가상 좌표 480×854 · 60fps · WebAudio · 코인 · 최고 기록 · 프리뷰
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;
  var TAU = Math.PI * 2;

  /* ---------------- 전장 기하 ---------------- */
  var VW = 480, VH = 854;
  var COLS = 7, ROWS = 11, CELL = 64;
  var FX0 = 16, FY0 = 72;                 // 전장 좌상단
  var FW = COLS * CELL, FH = ROWS * CELL; // 448 × 704
  var MAX_WAVE = 20;
  var START_GOLD = 180, START_LIFE = 10;
  var PREP_FIRST = 16, PREP_NEXT = 12;

  function cx(c) { return FX0 + c * CELL + CELL / 2; }
  function cy(r) { return FY0 + r * CELL + CELL / 2; }

  /* ---------------- 경로 (구불구불 3단) ---------------- */
  var PATH = [
    [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1],
    [6, 2], [6, 3], [6, 4],
    [5, 4], [4, 4], [3, 4], [2, 4], [1, 4], [0, 4],
    [0, 5], [0, 6],
    [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 6],
    [6, 7], [6, 8],
    [5, 8], [4, 8], [3, 8],
    [3, 9], [3, 10]
  ];
  var PATH_SET = {};
  PATH.forEach(function (p) { PATH_SET[p[0] + ',' + p[1]] = true; });
  var CORE = PATH[PATH.length - 1];
  var CORE_X = cx(CORE[0]), CORE_Y = cy(CORE[1]);
  var GATE_X = FX0 - 12, GATE_Y = cy(PATH[0][1]);

  function isPath(c, r) { return !!PATH_SET[c + ',' + r]; }

  var PTS = [], SEGS = [], TOTLEN = 0;
  (function buildGeom() {
    PTS.push({ x: GATE_X, y: GATE_Y });
    for (var i = 0; i < PATH.length; i++) PTS.push({ x: cx(PATH[i][0]), y: cy(PATH[i][1]) });
    for (var j = 1; j < PTS.length; j++) {
      var a = PTS[j - 1], b = PTS[j];
      var dx = b.x - a.x, dy = b.y - a.y;
      var len = Math.sqrt(dx * dx + dy * dy) || 0.001;
      SEGS.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, dx: dx / len, dy: dy / len, len: len, d0: TOTLEN });
      TOTLEN += len;
    }
  })();

  function posAt(d) {
    if (d <= 0) return { x: SEGS[0].x1, y: SEGS[0].y1, dx: SEGS[0].dx, dy: SEGS[0].dy };
    if (d >= TOTLEN) {
      var s0 = SEGS[SEGS.length - 1];
      return { x: s0.x2, y: s0.y2, dx: s0.dx, dy: s0.dy };
    }
    for (var i = 0; i < SEGS.length; i++) {
      var s = SEGS[i];
      if (d <= s.d0 + s.len) {
        var k = (d - s.d0) / s.len;
        return { x: s.x1 + s.dx * s.len * k, y: s.y1 + s.dy * s.len * k, dx: s.dx, dy: s.dy };
      }
    }
    var s1 = SEGS[SEGS.length - 1];
    return { x: s1.x2, y: s1.y2, dx: s1.dx, dy: s1.dy };
  }

  /* ---------------- 타워 정의 ---------------- */
  var TDEF = {
    pulse: {
      id: 'pulse', name: '펄스 터렛', icon: '⚡', accent: '#57e9ff', tag: '연사·단일',
      build: 60, up: [75, 110],
      dmg: [8, 12, 18], range: [118, 130, 148], rate: [0.42, 0.36, 0.29],
      note: '빠른 단일 레이저 사격'
    },
    frost: {
      id: 'frost', name: '프로스트 타워', icon: '❄️', accent: '#9fd6ff', tag: '슬로우·범위',
      build: 90, up: [100, 150],
      dmg: [4, 7, 11], range: [104, 120, 138], rate: [0.95, 0.84, 0.72], slow: 0.4,
      note: '주변 적 이동속도 40% 감소'
    },
    cannon: {
      id: 'cannon', name: '캐논 레일건', icon: '💥', accent: '#ffb257', tag: '폭발·장거리',
      build: 130, up: [140, 200],
      dmg: [24, 38, 56], splash: [14, 22, 32], splashR: [40, 46, 56], range: [168, 182, 200], rate: [1.45, 1.3, 1.15],
      note: '묵직한 범위 폭발 탄환'
    }
  };
  var TORDER = ['pulse', 'frost', 'cannon'];

  function towerDps(tw) {
    var d = TDEF[tw.type], i = tw.lv - 1;
    if (tw.type === 'cannon') return (d.dmg[i] + d.splash[i]) / d.rate[i];
    return d.dmg[i] / d.rate[i];
  }
  function towerSpent(tw) {
    var d = TDEF[tw.type], s = d.build;
    for (var i = 0; i < tw.lv - 1; i++) s += d.up[i];
    return s;
  }

  /* ---------------- 적 정의 ---------------- */
  var EDEF = {
    drone: { name: '드론', hp: 30, spd: 54, gold: 8, score: 12, leak: 1, r: 11, color: '#ff56d1', glow: '#ff9de6', grow: 0.30 },
    runner: { name: '러너', hp: 20, spd: 104, gold: 6, score: 16, leak: 1, r: 9, color: '#5affc8', glow: '#a6ffe8', grow: 0.34 },
    tank: { name: '탱크', hp: 130, spd: 34, gold: 20, score: 30, leak: 2, r: 14, color: '#ffa94d', glow: '#ffd08a', grow: 0.30 },
    boss: { name: '보스', hp: 900, spd: 26, gold: 70, score: 150, leak: 3, r: 22, color: '#ff5f7e', glow: '#ffa2b4', grow: 0.28 }
  };

  /* ---------------- 웨이브 ---------------- */
  var WAVES = [
    [['drone', 6]],
    [['drone', 9]],
    [['drone', 6], ['runner', 5]],
    [['drone', 9], ['runner', 6]],
    [['drone', 5], ['boss', 1]],
    [['runner', 10], ['tank', 3]],
    [['drone', 8], ['runner', 7], ['tank', 4]],
    [['runner', 12], ['tank', 5]],
    [['drone', 10], ['runner', 8], ['tank', 6]],
    [['drone', 8], ['runner', 9], ['tank', 5], ['boss', 2]],
    [['drone', 10], ['runner', 10], ['tank', 6]],
    [['runner', 14], ['tank', 7]],
    [['drone', 12], ['runner', 10], ['tank', 7], ['boss', 1]],
    [['drone', 12], ['runner', 12], ['tank', 8]],
    [['runner', 16], ['tank', 9], ['boss', 1]],
    [['drone', 14], ['runner', 12], ['tank', 8], ['boss', 1]],
    [['drone', 16], ['runner', 14], ['tank', 9], ['boss', 2]],
    [['runner', 18], ['tank', 10], ['boss', 2]],
    [['drone', 18], ['runner', 16], ['tank', 10], ['boss', 2]],
    [['drone', 20], ['runner', 18], ['tank', 12], ['boss', 3]]
  ];

  function waveQueue(w) {
    var src = WAVES[Math.min(WAVES.length, w) - 1] || WAVES[WAVES.length - 1];
    var groups = src.map(function (g) { return { t: g[0], n: g[1] }; });
    var q = [], guard = 0;
    while (guard++ < 200) {
      var any = false;
      for (var i = 0; i < groups.length; i++) {
        if (groups[i].n > 0) { q.push(groups[i].t); groups[i].n -= 1; any = true; }
      }
      if (!any) break;
    }
    return q;
  }

  function coinReward(s) {
    if (s >= 14000) return 40;
    if (s >= 10000) return 32;
    if (s >= 7000) return 25;
    if (s >= 4800) return 18;
    if (s >= 3000) return 13;
    if (s >= 1600) return 9;
    if (s >= 800) return 5;
    if (s >= 250) return 3;
    if (s >= 60) return 1;
    return 0;
  }

  /* ---------------- 그리기 유틸 ---------------- */
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function polyPath(c) {
    c.beginPath();
    c.moveTo(PTS[0].x, PTS[0].y);
    for (var i = 1; i < PTS.length; i++) c.lineTo(PTS[i].x, PTS[i].y);
  }

  function pathStroke(c, w, style) {
    c.lineWidth = w; c.strokeStyle = style; c.lineCap = 'round'; c.lineJoin = 'round';
    polyPath(c); c.stroke();
  }

  function drawPulseGlyph(c, s, col) {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(2 * s, -13 * s);
    c.lineTo(-8 * s, 2 * s);
    c.lineTo(-1 * s, 2 * s);
    c.lineTo(-4 * s, 13 * s);
    c.lineTo(8 * s, -2 * s);
    c.lineTo(1 * s, -2 * s);
    c.closePath();
    c.fill();
  }

  function drawFrostGlyph(c, s, col, spin) {
    c.strokeStyle = col; c.lineWidth = 2.1 * s; c.lineCap = 'round';
    c.save(); c.rotate(spin || 0);
    for (var i = 0; i < 3; i++) {
      c.save(); c.rotate(i * Math.PI / 3);
      c.beginPath(); c.moveTo(0, -11 * s); c.lineTo(0, 11 * s); c.stroke();
      c.beginPath(); c.moveTo(0, -11 * s); c.lineTo(-3.4 * s, -7 * s); c.stroke();
      c.beginPath(); c.moveTo(0, -11 * s); c.lineTo(3.4 * s, -7 * s); c.stroke();
      c.restore();
    }
    c.restore();
  }

  function drawCannonGlyph(c, s, col) {
    c.fillStyle = col;
    starPath(c, 0, 0, 11.5 * s, 5.4 * s, 6, 0.42);
    c.fill();
    c.fillStyle = 'rgba(8,14,26,.86)';
    c.beginPath(); c.arc(0, 0, 3.4 * s, 0, TAU); c.fill();
    c.strokeStyle = col; c.lineWidth = 1.3 * s;
    c.beginPath(); c.arc(0, 0, 6.6 * s, 0.4, 2.1); c.stroke();
  }

  function starPath(c, cx0, cy0, outer, inner, spikes, rot) {
    c.beginPath();
    for (var i = 0; i < spikes * 2; i++) {
      var r = i % 2 === 0 ? outer : inner;
      var a = rot + i * Math.PI / spikes;
      var x = cx0 + Math.cos(a) * r, y = cy0 + Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.closePath();
  }

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<div class="df-wrap">' +
        '<div class="df-stage" id="dfStage">' +
          '<div class="df-frame" id="dfFrame">' +
            '<canvas class="df-canvas" id="dfCanvas" aria-label="네온 미니 디펜스">빈 타일을 탭해 타워를 세우고 웨이브를 막아내세요.</canvas>' +
            '<div class="df-hud">' +
              '<div class="df-hud-col">' +
                '<span class="gm-pill df-life" id="dfLife">❤️ 10</span>' +
                '<span class="gm-pill df-wave" id="dfWave">🌊 0/10</span>' +
                '<span class="gm-pill df-gold" id="dfGold">🪙 180</span>' +
              '</div>' +
              '<div class="df-hud-col df-hud-right">' +
                '<span class="gm-pill df-score" id="dfScore">0점</span>' +
                '<span class="gm-pill df-best" id="dfBest">🏆 0</span>' +
              '</div>' +
            '</div>' +
            '<div class="df-banner" id="dfBanner"></div>' +
            '<div class="df-sheet" id="dfSheet" hidden></div>' +
            '<div class="df-bar" id="dfBar">' +
              '<button class="gm-btn df-wave-btn" id="dfWaveBtn" type="button">▶ 웨이브 1</button>' +
              '<span class="df-bar-tip" id="dfBarTip">빈 타일을 탭해 타워를 세워요</span>' +
              '<button class="gm-btn df-speed-btn" id="dfSpeedBtn" type="button" title="배속">×1</button>' +
            '</div>' +
            '<div class="df-ready" id="dfReady">' +
              '<div class="df-ready-card">' +
                '<span class="df-ready-ico">🏰</span>' +
                '<h4>네온 미니 디펜스<em>NEON MINI DEFENSE</em></h4>' +
                '<p><b>빈 타일</b>을 탭해 타워를 세우고,<br>기지로 오는 적을 막아내세요.<br>' +
                '타워를 탭하면 <b>업그레이드·판매</b>가 돼요.<br>' +
                '<b>웨이브 10</b>을 버티면 승리!</p>' +
                '<div class="df-ready-towers">' +
                  '<span><i>⚡</i>연사</span><span><i>❄️</i>슬로우</span><span><i>💥</i>폭발</span>' +
                '</div>' +
                '<div class="df-ready-keys"><span>👆 빈 타일 = 건설</span><span>1·2·3 건설</span><span>Space = 웨이브</span><span>F = 배속</span></div>' +
                '<button class="gm-btn gm-btn-primary df-start" id="dfStart" type="button">▶ 디펜스 시작</button>' +
              '</div>' +
            '</div>' +
            '<div class="df-flash" id="dfFlash"></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    var stageEl = root.querySelector('#dfStage');
    var frameEl = root.querySelector('#dfFrame');
    var cv = root.querySelector('#dfCanvas');
    var ctx = cv.getContext('2d');
    var elLife = root.querySelector('#dfLife');
    var elWave = root.querySelector('#dfWave');
    var elGold = root.querySelector('#dfGold');
    var elScore = root.querySelector('#dfScore');
    var elBest = root.querySelector('#dfBest');
    var elBanner = root.querySelector('#dfBanner');
    var elSheet = root.querySelector('#dfSheet');
    var elWaveBtn = root.querySelector('#dfWaveBtn');
    var elSpeedBtn = root.querySelector('#dfSpeedBtn');
    var elBarTip = root.querySelector('#dfBarTip');
    var elReady = root.querySelector('#dfReady');
    var elFlash = root.querySelector('#dfFlash');

    /* ---------------- 상태 ---------------- */
    var S = {
      phase: 'ready',            // ready | run | over
      paused: false,
      t: 0,
      speed: 1,
      lives: START_LIFE,
      gold: START_GOLD,
      score: 0,
      wave: 0,
      maxWave: 0,
      kills: 0,
      waveState: 'prep',         // prep | spawning | clearing
      prepT: PREP_FIRST,
      queue: [], spawnT: 0, spawnGap: 0.9,
      enemies: [], towers: [], shells: [], beams: [], booms: [], floats: [],
      sel: null,                 // {c,r}
      selTower: null,
      over: false,
      _hud: {}, bannerTm: 0, zapAt: -1, boomAt: -1, killAt: -1
    };

    var particles = new GL.fx.Particles(360);
    var shaker = new GL.fx.Shaker();

    /* ---------------- 레이아웃 ---------------- */
    var cssW = 1, cssH = 1, scale = 1, dpr = 1, base = 1;
    var bgCv = document.createElement('canvas');
    var bgCtx = bgCv.getContext('2d');

    function layout() {
      var aw = Math.max(160, stageEl.clientWidth - 4);
      var ah = Math.max(240, stageEl.clientHeight - 2);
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
      buildBg();
    }

    var rndSeed = 20261129;
    function rnd() { rndSeed = (rndSeed * 1103515245 + 12345) & 0x7fffffff; return rndSeed / 0x7fffffff; }

    function buildBg() {
      bgCv.width = cv.width; bgCv.height = cv.height;
      var c = bgCtx;
      c.setTransform(base, 0, 0, base, 0, 0);
      c.clearRect(0, 0, VW, VH);

      var g = c.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#08111f');
      g.addColorStop(0.45, '#060b16');
      g.addColorStop(1, '#04070e');
      c.fillStyle = g;
      c.fillRect(0, 0, VW, VH);

      // 별 먼지
      rndSeed = 20261129;
      for (var i = 0; i < 90; i++) {
        var sx = rnd() * VW, sy = rnd() * VH, sr = rnd() * 1.3 + 0.35;
        c.globalAlpha = 0.10 + rnd() * 0.22;
        c.fillStyle = i % 5 === 0 ? '#8ff0ff' : (i % 7 === 0 ? '#ffb0e8' : '#cfe4ff');
        c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;

      // 전장 판
      rr(c, FX0 - 6, FY0 - 6, FW + 12, FH + 12, 20);
      c.fillStyle = 'rgba(10,18,36,.92)';
      c.fill();
      c.strokeStyle = 'rgba(120,180,255,.16)';
      c.lineWidth = 1.5;
      c.stroke();

      // 건설 타일
      for (var r = 0; r < ROWS; r++) {
        for (var col = 0; col < COLS; col++) {
          if (isPath(col, r)) continue;
          var x = FX0 + col * CELL, y = FY0 + r * CELL;
          rr(c, x + 3, y + 3, CELL - 6, CELL - 6, 11);
          c.fillStyle = 'rgba(255,255,255,.028)';
          c.fill();
          c.strokeStyle = 'rgba(120,170,255,.10)';
          c.lineWidth = 1;
          c.stroke();
          // '+' 안내
          c.strokeStyle = 'rgba(150,205,255,.16)';
          c.lineWidth = 1.4;
          c.beginPath();
          c.moveTo(x + CELL / 2 - 4, y + CELL / 2);
          c.lineTo(x + CELL / 2 + 4, y + CELL / 2);
          c.moveTo(x + CELL / 2, y + CELL / 2 - 4);
          c.lineTo(x + CELL / 2, y + CELL / 2 + 4);
          c.stroke();
        }
      }

      // 경로
      c.save();
      c.shadowColor = 'rgba(87,233,255,.55)';
      c.shadowBlur = 26;
      pathStroke(c, 30, 'rgba(87,233,255,.08)');
      c.restore();
      pathStroke(c, 24, 'rgba(87,233,255,.20)');
      pathStroke(c, 17, '#07182c');
      pathStroke(c, 17 - 3, '#061422'); // 안쪽 톤
      c.globalAlpha = 0.5;
      pathStroke(c, 1.4, 'rgba(120,230,255,.22)');
      c.globalAlpha = 1;

      // 게이트
      c.save();
      c.translate(GATE_X + 2, GATE_Y);
      c.strokeStyle = '#57e9ff';
      c.lineWidth = 3;
      c.shadowColor = 'rgba(87,233,255,.9)';
      c.shadowBlur = 12;
      c.beginPath(); c.moveTo(0, -24); c.lineTo(0, 24); c.stroke();
      c.beginPath(); c.moveTo(10, -24); c.lineTo(10, 24); c.stroke();
      c.shadowBlur = 0;
      c.strokeStyle = 'rgba(160,240,255,.75)';
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(2, 0); c.lineTo(12, 0); c.stroke();
      c.beginPath(); c.moveTo(8, -4); c.lineTo(13, 0); c.lineTo(8, 4); c.stroke();
      c.restore();

      // 코어 기지
      drawCoreBase(c);

      // 비네트
      var vg = c.createRadialGradient(VW / 2, VH * 0.42, VH * 0.24, VW / 2, VH * 0.42, VH * 0.8);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.5)');
      c.fillStyle = vg;
      c.fillRect(0, 0, VW, VH);

      // 하단 바 경계
      c.fillStyle = 'rgba(6,10,20,.55)';
      c.fillRect(0, FY0 + FH + 8, VW, VH - (FY0 + FH + 8));
    }

    function drawCoreBase(c) {
      c.save();
      c.translate(CORE_X, CORE_Y);
      c.shadowColor = 'rgba(255,209,102,.7)';
      c.shadowBlur = 22;
      c.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = -Math.PI / 2 + i * TAU / 6;
        var px = Math.cos(a) * 25, py = Math.sin(a) * 25;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
      c.fillStyle = 'rgba(28,22,8,.92)';
      c.fill();
      c.strokeStyle = '#ffd166';
      c.lineWidth = 2.4;
      c.stroke();
      c.shadowBlur = 0;
      c.strokeStyle = 'rgba(255,209,102,.35)';
      c.lineWidth = 1;
      c.beginPath(); c.arc(0, 0, 31, 0, TAU); c.stroke();
      c.restore();
    }

    /* ---------------- HUD ---------------- */
    function updateHud() {
      var h = S._hud;
      if (h.life !== S.lives) { h.life = S.lives; elLife.textContent = '❤️ ' + S.lives; elLife.classList.toggle('is-low', S.lives <= 3); }
      if (h.wave !== S.wave) { h.wave = S.wave; elWave.textContent = '🌊 ' + S.wave + '/' + MAX_WAVE; }
      if (h.gold !== S.gold) { h.gold = S.gold; elGold.textContent = '🪙 ' + U.num(S.gold); }
      if (h.score !== S.score) { h.score = S.score; elScore.textContent = U.num(S.score) + '점'; }
      var sec = Math.max(0, Math.ceil(S.prepT));
      if (h.bState !== S.waveState || h.sec !== sec || h.waveB !== S.wave) {
        h.bState = S.waveState; h.sec = sec; h.waveB = S.wave;
        paintWaveBtn(sec);
      }
    }

    function paintWaveBtn(sec) {
      if (S.phase !== 'run') {
        elWaveBtn.textContent = '▶ 웨이브 1';
        elWaveBtn.disabled = true;
        elWaveBtn.classList.remove('is-hot');
        elBarTip.textContent = '빈 타일을 탭해 타워를 세워요';
        return;
      }
      if (S.waveState === 'prep') {
        elWaveBtn.disabled = false;
        elWaveBtn.classList.add('is-hot');
        elWaveBtn.textContent = '▶ 웨이브 ' + (S.wave + 1) + ' (' + sec + '초)';
        elBarTip.textContent = '미리 누르면 조기 호출 보너스 🪙';
      } else if (S.waveState === 'spawning') {
        elWaveBtn.disabled = true;
        elWaveBtn.classList.remove('is-hot');
        elWaveBtn.textContent = '🌊 웨이브 ' + S.wave + ' 진행 중';
        elBarTip.textContent = '타워를 탭하면 업그레이드·판매';
      } else {
        elWaveBtn.disabled = true;
        elWaveBtn.classList.remove('is-hot');
        elWaveBtn.textContent = '🌊 정리 중…';
        elBarTip.textContent = '타워를 탭하면 업그레이드·판매';
      }
    }

    function banner(main, sub, kind) {
      elBanner.innerHTML = '<b>' + main + '</b>' + (sub ? '<em>' + sub + '</em>' : '');
      elBanner.className = 'df-banner';
      void elBanner.offsetWidth;
      elBanner.classList.add('is-on');
      if (kind) elBanner.classList.add('is-' + kind);
      clearTimeout(S.bannerTm);
      S.bannerTm = setTimeout(function () { elBanner.className = 'df-banner'; }, 1500);
    }

    function flash(kind) {
      elFlash.className = 'df-flash';
      void elFlash.offsetWidth;
      elFlash.classList.add(kind === 'bad' ? 'is-bad' : 'is-on');
    }

    /* ---------------- 게임 흐름 ---------------- */
    function resetGame() {
      S.t = 0; S.speed = 1; S.lives = START_LIFE; S.gold = START_GOLD;
      S.score = 0; S.wave = 0; S.maxWave = 0; S.kills = 0;
      S.waveState = 'prep'; S.prepT = PREP_FIRST; S.queue = []; S.spawnT = 0; S.spawnGap = 0.9;
      S.enemies.length = 0; S.towers.length = 0;
      S.shells.length = 0; S.beams.length = 0; S.booms.length = 0; S.floats.length = 0;
      S.sel = null; S.selTower = null;
      particles.clear(); shaker.add(0, 0);
      S._hud = {};
      elSpeedBtn.textContent = '×1';
      elSpeedBtn.classList.remove('is-on');
      closeSheet();
      updateHud();
      elBest.textContent = '🏆 ' + U.num(api.getBest());
      paintWaveBtn(Math.ceil(S.prepT));
    }

    function startGame() {
      resetGame();
      S.phase = 'run';
      elReady.hidden = true;
      api.addPlay();
      banner('DEFENSE READY', '빈 타일을 탭해 타워를 세우세요', 'ready');
      elBarTip.textContent = '타일 탭 = 건설 · 타워 탭 = 업그레이드';
      updateHud();
    }

    function launchWave(bonus) {
      if (S.phase !== 'run') return;
      S.wave += 1;
      S.maxWave = Math.max(S.maxWave, S.wave);
      S.queue = waveQueue(S.wave);
      S.spawnT = 0.35;
      S.spawnGap = Math.max(0.5, 0.92 - 0.04 * (S.wave - 1));
      S.waveState = 'spawning';
      api.sfx.waveHorn();
      banner('WAVE ' + S.wave, S.wave % 5 === 0 ? '👑 보스 출현!' : (bonus ? '조기 호출 +' + bonus + '🪙' : '적이 몰려옵니다'), S.wave % 5 === 0 ? 'boss' : 'wave');
      if (bonus) addGold(bonus, null, false);
      updateHud();
    }

    function endWave() {
      var bonus = 20 + S.wave * 5;
      addGold(bonus, null, false);
      S.score += 40 + S.wave * 10;
      updateHud();
      if (S.wave >= MAX_WAVE) {
        endGame(true);
        return;
      }
      S.waveState = 'prep';
      S.prepT = PREP_NEXT;
      banner('WAVE ' + S.wave + ' CLEAR', '+' + bonus + '🪙 · 다음 웨이브 준비', 'clear');
      api.sfx.win();
    }

    function endGame(win) {
      if (S.phase === 'over') return;
      S.phase = 'over';
      S.over = true;
      S.waveState = 'done';
      var isBest = api.setBest(S.score);
      var reward = coinReward(S.score);
      if (reward) api.addCoins(reward, '네온 미니 디펜스 ' + U.num(S.score) + '점');
      elBest.textContent = '🏆 ' + U.num(api.getBest());
      closeSheet();
      if (win) api.sfx.win(); else api.sfx.lose();
      shaker.add(win ? 3 : 6, 0.4);
      showResult(win, isBest, reward);
      paintWaveBtn(0);
      updateHud();
    }

    function showResult(win, isBest, reward) {
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (win ? '🏆' : '💥') + '</span>' +
          '<h3 class="gm-result-title">' + (win ? '기지 방어 성공!' : '기지가 뚫렸어요') + '</h3>' +
          '<p class="gm-result-sub">' +
            (win ? '웨이브 10을 모두 막아냈어요. 네온 디펜스 마스터!' :
              '웨이브 ' + S.maxWave + '에서 무너졌어요. 프로스트 타워로 발을 묶고 캐논으로 뭉쳐 잡아 보세요!') +
          '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>최고 웨이브</small><b>' + S.maxWave + '</b></div>' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(S.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>처치</small><b>' + U.num(S.kills) + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            (isBest ? '👑 최고 기록 경신! ' : '') +
            '최고 기록 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') +
            ' · 남은 라이프 ' + Math.max(0, S.lives) +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="dfAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="dfLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#dfAgain').addEventListener('click', function () {
        ov.remove();
        startGame();
      });
      ov.querySelector('#dfLeave').addEventListener('click', function () {
        api.back();
      });
    }

    /* ---------------- 골드 / 점수 ---------------- */
    function addGold(n, why, doToast) {
      n = Math.round(n);
      if (!n) return;
      S.gold = Math.max(0, S.gold + n);
      updateHud();
      if (doToast !== false) api.toast((n > 0 ? '+' : '') + U.num(n) + ' 🪙' + (why ? ' · ' + why : ''), 'coin');
      if (n > 0) api.sfx.coin();
    }

    function floatText(x, y, txt, color) {
      S.floats.push({ x: x, y: y, txt: txt, color: color || '#ffe07a', t: 0, dur: 0.95 });
    }

    /* ---------------- 타워 ---------------- */
    function towerAtCell(c, r) {
      for (var i = 0; i < S.towers.length; i++) {
        if (S.towers[i].c === c && S.towers[i].r === r) return S.towers[i];
      }
      return null;
    }

    function buildTower(c, r, type) {
      if (S.phase !== 'run') return false;
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
      if (isPath(c, r) || towerAtCell(c, r)) return false;
      var d = TDEF[type];
      if (!d) return false;
      if (S.gold < d.build) { api.sfx.invalid(); api.toast('🪙 골드가 부족해요'); return false; }
      S.gold -= d.build;
      var tw = {
        type: type, c: c, r: r, x: cx(c), y: cy(r), lv: 1,
        cd: 0.15, ph: Math.random() * TAU, flash: 0, spin: Math.random() * TAU
      };
      S.towers.push(tw);
      S.sel = { c: c, r: r };
      api.sfx.build();
      particles.ring(tw.x, tw.y, 6, 40, d.accent, 0.42, 3);
      particles.burst(tw.x, tw.y, 10, { colors: [d.accent, '#ffffff'], speedMin: 40, speedMax: 130, ttl: 0.5, size: 2.4 });
      floatText(tw.x, tw.y - 22, '-' + d.build, '#ffb0c8');
      updateHud();
      return true;
    }

    function upgradeTower(tw) {
      if (!tw || tw.lv >= 3) return false;
      var d = TDEF[tw.type];
      var cost = d.up[tw.lv - 1];
      if (S.gold < cost) { api.sfx.invalid(); api.toast('🪙 골드가 부족해요'); return false; }
      S.gold -= cost;
      tw.lv += 1;
      tw.flash = 0.5;
      api.sfx.power();
      particles.ring(tw.x, tw.y, 8, 48, d.accent, 0.5, 3.4);
      particles.burst(tw.x, tw.y, 14, { colors: [d.accent, '#ffffff'], speedMin: 60, speedMax: 170, ttl: 0.6, size: 2.6 });
      floatText(tw.x, tw.y - 24, 'Lv.' + tw.lv + '!', '#9dffcf');
      updateHud();
      return true;
    }

    function sellTower(tw) {
      if (!tw) return false;
      var refund = Math.floor(towerSpent(tw) * 0.7);
      S.gold += refund;
      var idx = S.towers.indexOf(tw);
      if (idx >= 0) S.towers.splice(idx, 1);
      S.selTower = null;
      api.sfx.coin();
      particles.burst(tw.x, tw.y, 12, { colors: ['#ffd166', '#ffe9b0'], speedMin: 40, speedMax: 150, ttl: 0.55, size: 2.4 });
      floatText(tw.x, tw.y - 20, '+' + refund + '🪙', '#ffd166');
      closeSheet();
      updateHud();
      return true;
    }

    /* ---------------- 건설 / 업그레이드 시트 ---------------- */
    function closeSheet() {
      elSheet.hidden = true;
      elSheet.className = 'df-sheet';
      elSheet.innerHTML = '';
      S.selTower = null;
    }

    function openBuildSheet(c, r) {
      S.sel = { c: c, r: r };
      S.selTower = null;
      var html = '<div class="df-sheet-head"><b>🏗 타워 건설</b>' +
        '<span class="df-sheet-gold">🪙 ' + U.num(S.gold) + '</span>' +
        '<button class="df-sheet-x" data-act="close" type="button" aria-label="닫기">✕</button></div>' +
        '<div class="df-sheet-list">';
      TORDER.forEach(function (k) {
        var d = TDEF[k];
        var can = S.gold >= d.build;
        html += '<button class="df-tcard' + (can ? '' : ' is-lock') + '" data-act="build" data-type="' + k + '" type="button">' +
          '<span class="df-tc-ico" style="color:' + d.accent + '">' + d.icon + '</span>' +
          '<span class="df-tc-name">' + d.name + '</span>' +
          '<span class="df-tc-tag">' + d.tag + '</span>' +
          '<span class="df-tc-cost">🪙 ' + d.build + '</span>' +
        '</button>';
      });
      html += '</div>';
      elSheet.innerHTML = html;
      elSheet.hidden = false;
      elSheet.className = 'df-sheet is-open';
    }

    function openTowerSheet(tw) {
      S.sel = { c: tw.c, r: tw.r };
      S.selTower = tw;
      var d = TDEF[tw.type], i = tw.lv - 1;
      var upCost = tw.lv < 3 ? d.up[i] : 0;
      var refund = Math.floor(towerSpent(tw) * 0.7);
      var html = '<div class="df-sheet-head"><b>' + d.icon + ' ' + d.name + ' <em>Lv.' + tw.lv + '</em></b>' +
        '<span class="df-sheet-gold">🪙 ' + U.num(S.gold) + '</span>' +
        '<button class="df-sheet-x" data-act="close" type="button" aria-label="닫기">✕</button></div>' +
        '<div class="df-tstats">' +
          '<span>공격 <b>' + d.dmg[i] + '</b></span>' +
          '<span>사거리 <b>' + d.range[i] + '</b></span>' +
          '<span>' + (tw.type === 'frost' ? '슬로우' : '연사') + ' <b>' + (tw.type === 'frost' ? '-40%' : d.rate[i].toFixed(2) + 's') + '</b></span>' +
          '<span>DPS <b>' + Math.round(towerDps(tw)) + '</b></span>' +
        '</div>' +
        '<div class="df-sheet-list df-sheet-actions">' +
          (tw.lv < 3
            ? '<button class="gm-btn df-up-btn' + (S.gold >= upCost ? ' is-ok' : '') + '" data-act="up" type="button">⬆ 업그레이드 Lv.' + (tw.lv + 1) + ' · 🪙' + upCost + '</button>'
            : '<button class="gm-btn df-up-btn" type="button" disabled>✔ 최대 레벨</button>') +
          '<button class="gm-btn df-sell-btn" data-act="sell" type="button">💱 판매 +' + refund + '🪙</button>' +
        '</div>';
      elSheet.innerHTML = html;
      elSheet.hidden = false;
      elSheet.className = 'df-sheet is-open is-tower';
    }

    function refreshTowerSheet() {
      if (S.selTower && elSheet.classList.contains('is-tower')) {
        if (S.towers.indexOf(S.selTower) >= 0) openTowerSheet(S.selTower);
        else closeSheet();
      }
    }

    elSheet.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'close') { closeSheet(); api.sfx.click(); return; }
      if (act === 'build') {
        var type = b.getAttribute('data-type');
        if (S.sel && buildTower(S.sel.c, S.sel.r, type)) {
          var tw = towerAtCell(S.sel.c, S.sel.r);
          closeSheet();
          if (tw) openTowerSheet(tw);
        } else {
          refreshSheetGold();
        }
        return;
      }
      if (act === 'up') {
        if (upgradeTower(S.selTower)) refreshTowerSheet(); else refreshSheetGold();
        return;
      }
      if (act === 'sell') {
        sellTower(S.selTower);
        return;
      }
    });

    function refreshSheetGold() {
      var g = elSheet.querySelector('.df-sheet-gold');
      if (g) g.textContent = '🪙 ' + U.num(S.gold);
    }

    /* ---------------- 전투 ---------------- */
    function spawnEnemy(type) {
      var d = EDEF[type];
      if (!d) return null;
      var w = Math.max(1, S.wave);
      var hp = Math.round(d.hp * (1 + d.grow * (w - 1)));
      var e = {
        type: type, hp: hp, maxHp: hp,
        spd: d.spd * (1 + 0.012 * (w - 1)),
        dist: 0, slow: 0, x: GATE_X, y: GATE_Y, ang: 0,
        ph: Math.random() * TAU, hitT: 0, dead: false,
        boss: type === 'boss'
      };
      var p = posAt(0);
      e.x = p.x; e.y = p.y;
      S.enemies.push(e);
      return e;
    }

    function damageEnemy(e, dmg) {
      if (!e || e.dead) return;
      e.hp -= dmg;
      e.hitT = 0.1;
      if (e.hp <= 0) killEnemy(e);
    }

    function killEnemy(e) {
      if (e.dead) return;
      e.dead = true;
      var d = EDEF[e.type];
      S.gold += d.gold;
      S.score += d.score;
      S.kills += 1;
      var idx = S.enemies.indexOf(e);
      if (idx >= 0) S.enemies.splice(idx, 1);
      particles.burst(e.x, e.y, e.boss ? 34 : 12, {
        colors: [d.color, d.glow, '#ffffff'],
        speedMin: e.boss ? 90 : 50, speedMax: e.boss ? 320 : 190,
        ttl: e.boss ? 0.9 : 0.55, size: e.boss ? 3.6 : 2.4
      });
      particles.ring(e.x, e.y, 4, e.boss ? 74 : 30, d.glow, e.boss ? 0.6 : 0.4, e.boss ? 4 : 2.4);
      floatText(e.x, e.y - (d.r + 10), '+' + d.gold + '🪙', '#ffd166');
      if (e.boss) {
        shaker.add(7, 0.34);
        api.sfx.boom(true);
        flash('good');
        banner('👑 BOSS DOWN', '+' + d.gold + '🪙 · +' + d.score, 'boss');
      } else {
        var now = S.t;
        if (now - S.killAt > 0.07) { S.killAt = now; api.sfx.kill(); }
      }
      updateHud();
    }

    function leakEnemy(e) {
      var d = EDEF[e.type];
      var idx = S.enemies.indexOf(e);
      if (idx >= 0) S.enemies.splice(idx, 1);
      e.dead = true;
      S.lives -= d.leak;
      api.sfx.alarm();
      shaker.add(6, 0.3);
      flash('bad');
      particles.burst(CORE_X, CORE_Y, 16, { colors: ['#ff5f7e', '#ffb0be'], speedMin: 60, speedMax: 220, ttl: 0.6, size: 3 });
      floatText(CORE_X, CORE_Y - 30, '-' + d.leak + '❤️', '#ff8098');
      updateHud();
      if (S.lives <= 0) { S.lives = 0; updateHud(); endGame(false); }
    }

    function inRange(tw, e, r) {
      var dx = e.x - tw.x, dy = e.y - tw.y;
      return dx * dx + dy * dy <= r * r;
    }

    function towerStep(tw, dt) {
      var d = TDEF[tw.type], i = tw.lv - 1;
      tw.cd -= dt;
      tw.flash = Math.max(0, tw.flash - dt);
      tw.spin += dt * (tw.type === 'frost' ? 0.8 : 0.3);
      if (tw.cd > 0) return;
      var rng = d.range[i];

      if (tw.type === 'frost') {
        var hitAny = false;
        for (var k = S.enemies.length - 1; k >= 0; k--) {
          var en = S.enemies[k];
          if (en && !en.dead && inRange(tw, en, rng)) {
            en.slow = Math.max(en.slow, 1.7);
            damageEnemy(en, d.dmg[i]);
            hitAny = true;
          }
        }
        S.beams.push({ kind: 'aura', x: tw.x, y: tw.y, r: rng, t: 0, dur: 0.42, color: d.accent });
        tw.cd = d.rate[i];
        if (hitAny) api.sfx.frostPing();
        return;
      }

      // 가장 앞선 적 추적
      var target = null;
      for (var j = 0; j < S.enemies.length; j++) {
        var e2 = S.enemies[j];
        if (inRange(tw, e2, rng) && (!target || e2.dist > target.dist)) target = e2;
      }
      if (!target) { tw.cd = 0.05; return; }

      if (tw.type === 'pulse') {
        damageEnemy(target, d.dmg[i]);
        S.beams.push({ kind: 'beam', x: tw.x, y: tw.y, x2: target.x, y2: target.y, t: 0, dur: 0.13, color: d.accent });
        particles.burst(target.x, target.y, 3, { colors: [d.accent, '#ffffff'], speedMin: 20, speedMax: 80, ttl: 0.25, size: 1.8, grav: 0 });
        tw.cd = d.rate[i];
        tw.flash = 0.09;
        if (S.t - S.zapAt > 0.055) { S.zapAt = S.t; api.sfx.zap(); }
      } else {
        var travel = Math.sqrt((target.x - tw.x) * (target.x - tw.x) + (target.y - tw.y) * (target.y - tw.y)) / 430;
        var lead = posAt(Math.min(TOTLEN - 2, target.dist + target.spd * (target.slow > 0 ? 0.6 : 1) * travel * 0.9));
        S.shells.push({
          x: tw.x, y: tw.y, x0: tw.x, y0: tw.y, tx: lead.x, ty: lead.y,
          t: 0, dur: Math.max(0.12, travel), dmg: d.dmg[i], splash: d.splash[i], sr: d.splashR[i], color: d.accent
        });
        tw.cd = d.rate[i];
        tw.flash = 0.12;
        shaker.add(0.9, 0.1);
        api.sfx.railFire();
      }
    }

    function explode(x, y, dmg, splashDmg, sr, color) {
      S.booms.push({ x: x, y: y, r: 0, max: sr, t: 0, dur: 0.36, color: color });
      particles.burst(x, y, 16, { colors: [color, '#fff2d0', '#ffffff'], speedMin: 70, speedMax: 260, ttl: 0.5, size: 3 });
      shaker.add(4.2, 0.2);
      if (S.t - S.boomAt > 0.08) { S.boomAt = S.t; api.sfx.boom(false); }
      for (var i = S.enemies.length - 1; i >= 0; i--) {
        var e = S.enemies[i];
        if (!e || e.dead) continue;
        var dx = e.x - x, dy = e.y - y;
        var d2 = dx * dx + dy * dy;
        if (d2 <= sr * sr) {
          // 중심 45% 안쪽은 직격, 바깥은 스플래시
          var direct = d2 <= (sr * 0.45) * (sr * 0.45);
          damageEnemy(e, direct ? dmg : splashDmg + dmg * 0.25);
        }
      }
    }

    /* ---------------- 업데이트 ---------------- */
    function simTick(dt) {
      S.t += dt;

      if (S.phase !== 'run') return;

      // 준비 / 스폰
      if (S.waveState === 'prep') {
        S.prepT -= dt;
        if (S.prepT <= 0) launchWave(0);
      } else if (S.waveState === 'spawning') {
        S.spawnT -= dt;
        while (S.spawnT <= 0 && S.queue.length) {
          var type = S.queue.shift();
          spawnEnemy(type);
          S.spawnT += (type === 'boss' ? 1.6 : S.spawnGap);
        }
        if (!S.queue.length) S.waveState = 'clearing';
      }

      // 적 이동
      for (var i = S.enemies.length - 1; i >= 0; i--) {
        var e = S.enemies[i];
        if (e.dead) continue;
        if (e.hitT > 0) e.hitT -= dt;
        var mul = e.slow > 0 ? 0.6 : 1;
        if (e.slow > 0) e.slow -= dt;
        e.dist += e.spd * mul * dt;
        if (e.dist >= TOTLEN) { leakEnemy(e); continue; }
        var p = posAt(e.dist);
        e.x = p.x; e.y = p.y;
        e.ang = Math.atan2(p.dy, p.dx);
        e.ph += dt * 3;
      }

      // 타워
      for (var j = 0; j < S.towers.length; j++) towerStep(S.towers[j], dt);

      // 탄환
      for (var k = S.shells.length - 1; k >= 0; k--) {
        var sh = S.shells[k];
        sh.t += dt;
        if (sh.t >= sh.dur) {
          explode(sh.tx, sh.ty, sh.dmg, sh.splash, sh.sr, sh.color);
          S.shells.splice(k, 1);
        }
      }

      // 이펙트
      for (var m = S.beams.length - 1; m >= 0; m--) {
        S.beams[m].t += dt;
        if (S.beams[m].t >= S.beams[m].dur) S.beams.splice(m, 1);
      }
      for (var n = S.booms.length - 1; n >= 0; n--) {
        var bm = S.booms[n];
        bm.t += dt;
        bm.r = bm.max * Math.min(1, bm.t / bm.dur * 1.15);
        if (bm.t >= bm.dur) S.booms.splice(n, 1);
      }
      for (var f = S.floats.length - 1; f >= 0; f--) {
        var ft = S.floats[f];
        ft.t += dt;
        ft.y -= dt * 26;
        if (ft.t >= ft.dur) S.floats.splice(f, 1);
      }
      particles.update(dt);
      shaker.update(dt);

      // 웨이브 정리
      if (S.waveState === 'clearing' && S.enemies.length === 0 && S.phase === 'run') endWave();

      updateHud();
    }

    /* ---------------- 그리기 ---------------- */
    function drawPathFlow(c) {
      c.save();
      c.setLineDash([13, 24]);
      c.lineDashOffset = -((S.t * 52) % 37);
      c.shadowColor = 'rgba(140,240,255,.8)';
      c.shadowBlur = 12;
      pathStroke(c, 3.2, 'rgba(150,245,255,.5)');
      c.restore();

      c.save();
      c.setLineDash([4, 30]);
      c.lineDashOffset = -((S.t * 92) % 34);
      c.strokeStyle = 'rgba(255,180,240,.55)';
      c.lineWidth = 1.6;
      c.lineCap = 'round';
      polyPath(c);
      c.stroke();
      c.restore();
    }

    function drawCore(c) {
      var t = S.t;
      c.save();
      c.translate(CORE_X, CORE_Y);
      // 회전 링
      c.strokeStyle = 'rgba(255,209,102,.5)';
      c.lineWidth = 2;
      c.setLineDash([9, 10]);
      c.lineDashOffset = -t * 26;
      c.beginPath(); c.arc(0, 0, 33, 0, TAU); c.stroke();
      c.setLineDash([]);
      // 심장
      var beat = 0.5 + 0.5 * Math.sin(t * 3.4);
      c.globalAlpha = 0.5 + 0.5 * beat;
      c.shadowColor = 'rgba(255,209,102,.95)';
      c.shadowBlur = 16 + beat * 10;
      c.fillStyle = '#ffe6a8';
      c.beginPath();
      c.moveTo(0, 9);
      c.bezierCurveTo(-13, -2, -8, -12, 0, -5);
      c.bezierCurveTo(8, -12, 13, -2, 0, 9);
      c.closePath();
      c.fill();
      c.restore();
    }

    function drawTower(c, tw) {
      var d = TDEF[tw.type];
      var x = tw.x, y = tw.y;
      var pulse = 0.5 + 0.5 * Math.sin(S.t * 2.6 + tw.ph);
      c.save();
      c.translate(x, y);

      // 발광 바닥
      c.globalAlpha = 0.16 + 0.1 * pulse;
      c.fillStyle = d.accent;
      c.beginPath(); c.arc(0, 0, CELL * 0.44, 0, TAU); c.fill();
      c.globalAlpha = 1;

      // 헥사 베이스
      c.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = -Math.PI / 2 + i * TAU / 6 + Math.PI / 6;
        var px = Math.cos(a) * 24, py = Math.sin(a) * 24;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
      var g = c.createLinearGradient(0, -24, 0, 24);
      g.addColorStop(0, 'rgba(22,34,60,.98)');
      g.addColorStop(1, 'rgba(8,14,26,.98)');
      c.fillStyle = g;
      c.fill();
      c.strokeStyle = tw.flash > 0 ? '#ffffff' : d.accent;
      c.lineWidth = 2;
      c.shadowColor = d.accent;
      c.shadowBlur = 10 + tw.flash * 26;
      c.stroke();
      c.shadowBlur = 0;

      // 문양
      c.save();
      if (tw.type === 'pulse') {
        drawPulseGlyph(c, 1, d.accent);
      } else if (tw.type === 'frost') {
        drawFrostGlyph(c, 1, d.accent, tw.spin);
      } else {
        c.rotate(-0.5 + Math.sin(S.t * 1.4 + tw.ph) * 0.12);
        drawCannonGlyph(c, 1, d.accent);
      }
      c.restore();

      // 레벨 핍
      for (var l = 0; l < tw.lv; l++) {
        c.fillStyle = d.accent;
        c.globalAlpha = 0.9;
        c.beginPath();
        c.arc(-6 + l * 6, 29, 2.1, 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
      c.restore();
    }

    function drawEnemy(c, e) {
      var d = EDEF[e.type];
      var t = S.t;
      c.save();
      c.translate(e.x, e.y);

      // 이동 잔상
      if (e.type === 'runner' || e.boss) {
        c.globalAlpha = 0.18;
        c.fillStyle = d.glow;
        c.beginPath(); c.arc(-Math.cos(e.ang) * 12, -Math.sin(e.ang) * 12, d.r * 0.8, 0, TAU); c.fill();
        c.globalAlpha = 1;
      }

      c.rotate(e.ang + Math.PI / 2);
      var hit = e.hitT > 0;
      c.shadowColor = d.glow;
      c.shadowBlur = 12;
      c.fillStyle = hit ? '#ffffff' : d.color;
      c.strokeStyle = hit ? '#ffffff' : d.glow;
      c.lineWidth = 1.6;

      if (e.type === 'drone') {
        c.beginPath();
        c.moveTo(0, -d.r); c.lineTo(d.r * 0.86, 0); c.lineTo(0, d.r); c.lineTo(-d.r * 0.86, 0);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(10,8,22,.75)';
        c.beginPath(); c.arc(0, 0, d.r * 0.4, 0, TAU); c.fill();
        c.strokeStyle = d.glow; c.lineWidth = 1.2;
        c.beginPath(); c.arc(0, 0, d.r * 0.62, 0, TAU); c.stroke();
      } else if (e.type === 'runner') {
        c.beginPath();
        c.moveTo(0, -d.r * 1.3); c.lineTo(d.r * 0.9, d.r * 0.9); c.lineTo(0, d.r * 0.4); c.lineTo(-d.r * 0.9, d.r * 0.9);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(10,20,18,.8)';
        c.beginPath(); c.arc(0, -d.r * 0.1, d.r * 0.3, 0, TAU); c.fill();
      } else if (e.type === 'tank') {
        c.beginPath();
        for (var i = 0; i < 6; i++) {
          var a = i * TAU / 6;
          var px = Math.cos(a) * d.r, py = Math.sin(a) * d.r;
          if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath(); c.fill();
        c.strokeStyle = 'rgba(20,10,0,.8)'; c.lineWidth = 3;
        for (var k = 0; k < 2; k++) {
          c.beginPath(); c.arc(0, 0, d.r * (0.52 + k * 0.24), 0, TAU); c.stroke();
        }
      } else {
        // 보스
        var glowK = 0.6 + 0.4 * Math.sin(t * 3);
        c.globalAlpha = 0.25 * glowK;
        c.fillStyle = d.glow;
        c.beginPath(); c.arc(0, 0, d.r * 1.55, 0, TAU); c.fill();
        c.globalAlpha = 1;
        starPath(c, 0, 0, d.r * 1.15, d.r * 0.58, 8, t * 0.7);
        c.fill();
        c.strokeStyle = '#fff0f3'; c.lineWidth = 1.6; c.stroke();
        c.fillStyle = 'rgba(40,4,14,.85)';
        c.beginPath(); c.arc(0, 0, d.r * 0.4, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(255,209,102,.9)'; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, d.r * 0.62, t * 2, t * 2 + 2.1); c.stroke();
      }
      c.restore();

      // 체력 바
      var w = d.r * 2.1, hpK = Math.max(0, e.hp / e.maxHp);
      var by = e.y - d.r - (e.boss ? 14 : 9);
      c.fillStyle = 'rgba(4,8,16,.78)';
      rr(c, e.x - w / 2, by, w, e.boss ? 5 : 3.6, 2);
      c.fill();
      c.fillStyle = hpK > 0.5 ? '#5affc8' : (hpK > 0.22 ? '#ffd166' : '#ff5f7e');
      rr(c, e.x - w / 2, by, Math.max(1.5, w * hpK), e.boss ? 5 : 3.6, 2);
      c.fill();
    }

    function drawEffects(c) {
      // 빔 / 오라
      for (var i = 0; i < S.beams.length; i++) {
        var b = S.beams[i];
        var k = 1 - b.t / b.dur;
        c.save();
        c.globalCompositeOperation = 'lighter';
        if (b.kind === 'beam') {
          c.globalAlpha = k * 0.9;
          c.strokeStyle = b.color;
          c.lineWidth = 3.4 * k + 0.6;
          c.shadowColor = b.color; c.shadowBlur = 12;
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x2, b.y2); c.stroke();
          c.globalAlpha = k * 0.35;
          c.lineWidth = 8 * k;
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x2, b.y2); c.stroke();
        } else {
          c.globalAlpha = k * 0.5;
          c.strokeStyle = b.color; c.lineWidth = 2.4;
          c.beginPath(); c.arc(b.x, b.y, b.r * (1 - k * 0.25), 0, TAU); c.stroke();
          c.globalAlpha = k * 0.14;
          c.fillStyle = b.color;
          c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill();
        }
        c.restore();
      }

      // 탄환
      for (var j = 0; j < S.shells.length; j++) {
        var sh = S.shells[j];
        var p = sh.t / sh.dur;
        var x = sh.x0 + (sh.tx - sh.x0) * p;
        var y = sh.y0 + (sh.ty - sh.y0) * p - Math.sin(p * Math.PI) * 26;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = 0.5;
        c.fillStyle = sh.color;
        c.beginPath(); c.arc(x - (sh.tx - sh.x0) * 0.05, y - (sh.ty - sh.y0) * 0.05, 3.4, 0, TAU); c.fill();
        c.globalAlpha = 1;
        c.shadowColor = sh.color; c.shadowBlur = 14;
        c.beginPath(); c.arc(x, y, 5.2, 0, TAU); c.fill();
        c.restore();
      }

      // 폭발
      for (var k2 = 0; k2 < S.booms.length; k2++) {
        var bm = S.booms[k2];
        var kk = 1 - bm.t / bm.dur;
        c.save();
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = kk * 0.9;
        c.strokeStyle = bm.color;
        c.lineWidth = 3 * kk + 1;
        c.shadowColor = bm.color; c.shadowBlur = 18;
        c.beginPath(); c.arc(bm.x, bm.y, bm.r, 0, TAU); c.stroke();
        c.globalAlpha = kk * 0.3;
        var rg = c.createRadialGradient(bm.x, bm.y, 2, bm.x, bm.y, Math.max(6, bm.r));
        rg.addColorStop(0, '#fff6de');
        rg.addColorStop(0.5, bm.color);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = rg;
        c.beginPath(); c.arc(bm.x, bm.y, bm.r, 0, TAU); c.fill();
        c.restore();
      }

      particles.draw(c);

      // 선택 표시
      if (S.sel) {
        var sx = FX0 + S.sel.c * CELL, sy = FY0 + S.sel.r * CELL;
        c.save();
        c.strokeStyle = 'rgba(255,255,255,.65)';
        c.lineWidth = 2;
        c.setLineDash([6, 6]);
        c.lineDashOffset = -S.t * 24;
        rr(c, sx + 2, sy + 2, CELL - 4, CELL - 4, 11);
        c.stroke();
        c.restore();
        var twSel = towerAtCell(S.sel.c, S.sel.r);
        if (twSel) {
          var d2 = TDEF[twSel.type];
          c.save();
          c.strokeStyle = d2.accent;
          c.globalAlpha = 0.5;
          c.lineWidth = 1.6;
          c.setLineDash([5, 7]);
          c.beginPath(); c.arc(twSel.x, twSel.y, d2.range[twSel.lv - 1], 0, TAU); c.stroke();
          c.globalAlpha = 0.08;
          c.fillStyle = d2.accent;
          c.beginPath(); c.arc(twSel.x, twSel.y, d2.range[twSel.lv - 1], 0, TAU); c.fill();
          c.restore();
        }
      }

      // 플로팅 텍스트
      for (var f = 0; f < S.floats.length; f++) {
        var ft = S.floats[f];
        var a = 1 - ft.t / ft.dur;
        c.save();
        c.globalAlpha = Math.max(0, a);
        c.font = 'bold 12px Pretendard, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillStyle = ft.color;
        c.shadowColor = 'rgba(0,0,0,.8)';
        c.shadowBlur = 4;
        c.fillText(ft.txt, ft.x, ft.y);
        c.restore();
      }
    }

    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      var sh = shaker.offset();
      ctx.setTransform(base, 0, 0, base, sh.x * base, sh.y * base);
      ctx.drawImage(bgCv, 0, 0, VW, VH);

      drawPathFlow(ctx);
      drawCore(ctx);

      // 타워 / 적 (y 순 정렬로 자연스러운 겹침)
      var items = S.towers.concat(S.enemies);
      items.sort(function (a, b) { return a.y - b.y; });
      for (var i = 0; i < items.length; i++) {
        if (items[i].type && TDEF[items[i].type]) drawTower(ctx, items[i]);
        else drawEnemy(ctx, items[i]);
      }

      drawEffects(ctx);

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

    function cellAt(x, y) {
      var c = Math.floor((x - FX0) / CELL), r = Math.floor((y - FY0) / CELL);
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
      return { c: c, r: r };
    }

    function tapAt(x, y) {
      if (S.phase !== 'run') return;
      var cell = cellAt(x, y);
      if (!cell) { closeSheet(); return; }
      if (isPath(cell.c, cell.r)) {
        if (S.selTower) closeSheet();
        api.sfx.invalid();
        api.toast('에너지 경로 위에는 세울 수 없어요');
        S.sel = null;
        return;
      }
      var tw = towerAtCell(cell.c, cell.r);
      if (tw) {
        S.sel = { c: cell.c, r: cell.r };
        openTowerSheet(tw);
        api.sfx.click();
      } else {
        openBuildSheet(cell.c, cell.r);
        api.sfx.tap();
      }
    }

    function onPointerDown(e) {
      if (S.phase !== 'run') return;
      e.preventDefault();
      api.sfx.unlock();
      var p = toVirtual(e);
      tapAt(p.x, p.y);
    }

    function onPointerMove(e) {
      if (S.phase !== 'run') return;
      if (e.pointerType && e.pointerType !== 'mouse') return;
      var p = toVirtual(e);
      var cell = cellAt(p.x, p.y);
      if (cell && !isPath(cell.c, cell.r) && !towerAtCell(cell.c, cell.r)) cv.style.cursor = 'pointer';
      else if (cell && towerAtCell(cell.c, cell.r)) cv.style.cursor = 'pointer';
      else cv.style.cursor = 'default';
    }

    function onKeyDown(e) {
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      if (e.code === 'Escape') { if (!elSheet.hidden) { closeSheet(); e.preventDefault(); } return; }
      if (S.phase === 'ready') {
        if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); startGame(); }
        return;
      }
      if (S.phase === 'over') return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        waveBtnTap();
        return;
      }
      if (e.code === 'KeyF') { e.preventDefault(); toggleSpeed(); return; }
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        e.preventDefault();
        var type = TORDER[Number(e.code.slice(5)) - 1];
        if (S.sel && !towerAtCell(S.sel.c, S.sel.r) && buildTower(S.sel.c, S.sel.r, type)) {
          var tw = towerAtCell(S.sel.c, S.sel.r);
          if (tw) openTowerSheet(tw);
        } else if (!S.sel) {
          api.toast('먼저 빈 타일을 탭하세요');
        }
        return;
      }
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
        var cur = S.sel || { c: 0, r: 0 };
        var nc = cur.c, nr = cur.r;
        if (e.code === 'ArrowUp') nr -= 1;
        if (e.code === 'ArrowDown') nr += 1;
        if (e.code === 'ArrowLeft') nc -= 1;
        if (e.code === 'ArrowRight') nc += 1;
        nc = U.clamp(nc, 0, COLS - 1); nr = U.clamp(nr, 0, ROWS - 1);
        if (!isPath(nc, nr)) {
          S.sel = { c: nc, r: nr };
          var tt = towerAtCell(nc, nr);
          if (tt) openTowerSheet(tt); else if (!elSheet.hidden) openBuildSheet(nc, nr);
        }
      }
    }

    function waveBtnTap() {
      if (S.phase !== 'run') return;
      if (S.waveState !== 'prep') return;
      var bonus = Math.max(0, Math.round(S.prepT * 2));
      launchWave(bonus);
    }

    function toggleSpeed() {
      if (S.phase !== 'run') return;
      S.speed = S.speed === 1 ? 2 : 1;
      elSpeedBtn.textContent = '×' + S.speed;
      elSpeedBtn.classList.toggle('is-on', S.speed === 2);
      api.sfx.tap();
      api.toast(S.speed === 2 ? '⏩ ×2 배속' : '▶ ×1 배속');
    }

    function onVis() {
      if (document.hidden) S.paused = true;
      else if (S.phase === 'run') S.paused = false;
    }

    cv.addEventListener('pointerdown', onPointerDown, { passive: false });
    cv.addEventListener('pointermove', onPointerMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);
    elWaveBtn.addEventListener('click', function () { api.sfx.unlock(); waveBtnTap(); });
    elSpeedBtn.addEventListener('click', function () { api.sfx.unlock(); toggleSpeed(); });
    root.querySelector('#dfStart').addEventListener('click', function () { api.sfx.unlock(); startGame(); });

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
        simTick(dt * S.speed);
      } else {
        S.t += dt * 0.35;
        particles.update(dt);
        shaker.update(dt);
        for (var f = S.floats.length - 1; f >= 0; f--) {
          S.floats[f].t += dt;
          if (S.floats[f].t >= S.floats[f].dur) S.floats.splice(f, 1);
        }
      }
      draw();
    }

    layout();
    resetGame();
    elReady.hidden = false;
    raf = requestAnimationFrame(loop);

    /* ---------------- 반환 ---------------- */
    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        clearTimeout(S.bannerTm);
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
            phase: S.phase, wave: S.wave, maxWave: S.maxWave, waveState: S.waveState,
            lives: S.lives, gold: S.gold, score: S.score, kills: S.kills,
            towers: S.towers.length, enemies: S.enemies.length,
            speed: S.speed, prepT: S.prepT, sel: S.sel,
            selTower: S.selTower ? { type: S.selTower.type, lv: S.selTower.lv } : null,
            sheet: !elSheet.hidden, best: api.getBest()
          };
        },
        start: function () { startGame(); return S.phase; },
        reset: function () { resetGame(); S.phase = 'ready'; elReady.hidden = false; },
        setGold: function (n) { S.gold = Math.max(0, Math.round(n)); updateHud(); return S.gold; },
        build: function (c, r, type) {
          var ok = buildTower(c, r, type);
          if (ok) { var tw = towerAtCell(c, r); if (tw) openTowerSheet(tw); }
          return ok;
        },
        upgrade: function () { var ok = upgradeTower(S.selTower); refreshTowerSheet(); return ok; },
        sell: function () { return sellTower(S.selTower); },
        selectCell: function (c, r) {
          var tw = towerAtCell(c, r);
          S.sel = { c: c, r: r };
          if (tw) openTowerSheet(tw); else openBuildSheet(c, r);
          return !!tw;
        },
        wave: function () { waveBtnTap(); return { wave: S.wave, waveState: S.waveState }; },
        setSpeed: function (n) { S.speed = n === 2 ? 2 : 1; elSpeedBtn.textContent = '×' + S.speed; elSpeedBtn.classList.toggle('is-on', S.speed === 2); return S.speed; },
        spawn: function (type) { var e = spawnEnemy(type); return !!e; },
        tick: function (sec) {
          var left = Math.max(0, sec || 0);
          while (left > 0) { var step = Math.min(0.05, left); simTick(step); left -= step; }
          return S.t;
        },
        tickReal: function (sec) { return this.tick(sec); },
        killAll: function () {
          var list = S.enemies.slice();
          for (var i = 0; i < list.length; i++) killEnemy(list[i]);
          return list.length;
        },
        hurt: function (n) { S.lives -= (n || 1); updateHud(); if (S.lives <= 0) { S.lives = 0; updateHud(); endGame(false); } return S.lives; },
        forceOver: function (win) { endGame(!!win); return S.phase; },
        cellToClient: function (c, r) {
          var rect = cv.getBoundingClientRect();
          return {
            x: rect.left + ((FX0 + c * CELL + CELL / 2) / VW) * rect.width,
            y: rect.top + ((FY0 + r * CELL + CELL / 2) / VH) * rect.height,
            w: rect.width, h: rect.height
          };
        },
        towersInfo: function () {
          return S.towers.map(function (t) { return { type: t.type, c: t.c, r: t.r, lv: t.lv, dps: Math.round(towerDps(t)) }; });
        }
      }
    };
  }

  /* ---------------- 카드 프리뷰 ---------------- */
  function preview(c, w, h, t) {
    var g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0b1426');
    g.addColorStop(1, '#05080f');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);

    // 바닥 그리드
    var cs = Math.max(24, Math.min(h / 4.2, w / 11));
    c.strokeStyle = 'rgba(120,170,255,.10)';
    c.lineWidth = 1;
    for (var gx = (w % cs) / 2; gx < w; gx += cs) {
      c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, h); c.stroke();
    }
    for (var gy = (h % cs) / 2; gy < h; gy += cs) {
      c.beginPath(); c.moveTo(0, gy); c.lineTo(w, gy); c.stroke();
    }

    // 구불구불 경로 (카드용 파노라마)
    var P = [
      { x: -12, y: h * 0.24 }, { x: w * 0.23, y: h * 0.24 },
      { x: w * 0.23, y: h * 0.66 }, { x: w * 0.5, y: h * 0.66 },
      { x: w * 0.5, y: h * 0.3 }, { x: w * 0.77, y: h * 0.3 },
      { x: w * 0.77, y: h * 0.72 }, { x: w + 12, y: h * 0.72 }
    ];
    function stroke(list) {
      c.beginPath();
      c.moveTo(list[0].x, list[0].y);
      for (var i = 1; i < list.length; i++) c.lineTo(list[i].x, list[i].y);
      c.stroke();
    }
    c.lineCap = 'round'; c.lineJoin = 'round';
    var pw = Math.max(9, cs * 0.44);
    c.save();
    c.shadowColor = 'rgba(87,233,255,.75)';
    c.shadowBlur = 16;
    c.strokeStyle = 'rgba(87,233,255,.20)';
    c.lineWidth = pw * 1.7;
    stroke(P);
    c.restore();
    c.strokeStyle = '#07182c';
    c.lineWidth = pw;
    stroke(P);
    c.save();
    c.setLineDash([pw * 0.55, pw * 0.9]);
    c.lineDashOffset = -((t * 0.045) % (pw * 1.45));
    c.strokeStyle = 'rgba(160,245,255,.62)';
    c.lineWidth = Math.max(1.6, pw * 0.16);
    stroke(P);
    c.restore();

    // 경로 위 적 (경로를 따라 이동)
    var segs = [], total = 0;
    for (var s = 1; s < P.length; s++) {
      var dx = P[s].x - P[s - 1].x, dy = P[s].y - P[s - 1].y;
      var len = Math.sqrt(dx * dx + dy * dy);
      segs.push({ a: P[s - 1], b: P[s], len: len, d0: total, dx: dx / len, dy: dy / len });
      total += len;
    }
    function at(d) {
      d = Math.max(0, Math.min(total, d));
      for (var i = 0; i < segs.length; i++) {
        var sg = segs[i];
        if (d <= sg.d0 + sg.len || i === segs.length - 1) {
          var k = Math.max(0, Math.min(1, (d - sg.d0) / sg.len));
          return { x: sg.a.x + sg.dx * sg.len * k, y: sg.a.y + sg.dy * sg.len * k, dx: sg.dx, dy: sg.dy };
        }
      }
      return { x: P[0].x, y: P[0].y, dx: 1, dy: 0 };
    }

    var kinds = ['drone', 'runner', 'tank', 'drone'];
    for (var e = 0; e < 4; e++) {
      var dd = EDEF[kinds[e]];
      var prog = ((t * 0.00013 + e * 0.26) % 1) * total;
      var pp = at(prog);
      var rr0 = Math.max(4.5, dd.r * cs / 64);
      c.save();
      c.translate(pp.x, pp.y);
      c.rotate(Math.atan2(pp.dy, pp.dx) + Math.PI / 2);
      c.shadowColor = dd.glow;
      c.shadowBlur = 10;
      c.fillStyle = dd.color;
      if (kinds[e] === 'runner') {
        c.beginPath();
        c.moveTo(0, -rr0 * 1.3); c.lineTo(rr0 * 0.9, rr0 * 0.9); c.lineTo(0, rr0 * 0.4); c.lineTo(-rr0 * 0.9, rr0 * 0.9);
        c.closePath(); c.fill();
      } else if (kinds[e] === 'tank') {
        c.beginPath();
        for (var k2 = 0; k2 < 6; k2++) {
          var aa = k2 * TAU / 6;
          var vx = Math.cos(aa) * rr0, vy = Math.sin(aa) * rr0;
          if (k2 === 0) c.moveTo(vx, vy); else c.lineTo(vx, vy);
        }
        c.closePath(); c.fill();
      } else {
        c.beginPath();
        c.moveTo(0, -rr0); c.lineTo(rr0 * 0.86, 0); c.lineTo(0, rr0); c.lineTo(-rr0 * 0.86, 0);
        c.closePath(); c.fill();
        c.fillStyle = 'rgba(10,8,22,.8)';
        c.beginPath(); c.arc(0, 0, rr0 * 0.42, 0, TAU); c.fill();
      }
      c.restore();
    }

    // 타워 3기 (빈 칸)
    var spots = [
      [w * 0.10, h * 0.52, 'pulse'],
      [w * 0.36, h * 0.46, 'frost'],
      [w * 0.63, h * 0.50, 'cannon'],
      [w * 0.89, h * 0.46, 'pulse']
    ];
    var ts = Math.max(7, Math.min(cs * 0.34, h * 0.11));
    for (var i2 = 0; i2 < spots.length; i2++) {
      var sp = spots[i2], d = TDEF[sp[2]];
      c.save();
      c.translate(sp[0], sp[1]);
      c.globalAlpha = 0.18 + 0.06 * Math.sin(t * 0.0025 + i2);
      c.fillStyle = d.accent;
      c.beginPath(); c.arc(0, 0, ts * 1.35, 0, TAU); c.fill();
      c.globalAlpha = 1;
      c.beginPath();
      for (var hx = 0; hx < 6; hx++) {
        var ha = -Math.PI / 2 + hx * TAU / 6 + Math.PI / 6;
        var pxx = Math.cos(ha) * ts, pyy = Math.sin(ha) * ts;
        if (hx === 0) c.moveTo(pxx, pyy); else c.lineTo(pxx, pyy);
      }
      c.closePath();
      c.fillStyle = '#0d1a30';
      c.fill();
      c.strokeStyle = d.accent;
      c.lineWidth = 1.8;
      c.shadowColor = d.accent;
      c.shadowBlur = 8;
      c.stroke();
      c.shadowBlur = 0;
      var gs = ts / 24;
      if (sp[2] === 'pulse') drawPulseGlyph(c, gs, d.accent);
      else if (sp[2] === 'frost') drawFrostGlyph(c, gs, d.accent, t * 0.0009);
      else drawCannonGlyph(c, gs, d.accent);
      c.restore();
    }

    // 게이트 / 코어
    c.save();
    c.translate(4, h * 0.24);
    c.strokeStyle = '#57e9ff';
    c.lineWidth = 2;
    c.shadowColor = 'rgba(87,233,255,.9)';
    c.shadowBlur = 10;
    c.beginPath(); c.moveTo(0, -h * 0.09); c.lineTo(0, h * 0.09); c.stroke();
    c.beginPath(); c.moveTo(7, -h * 0.09); c.lineTo(7, h * 0.09); c.stroke();
    c.restore();

    c.save();
    c.translate(w - Math.max(14, cs * 0.5), h * 0.72);
    c.shadowColor = 'rgba(255,209,102,.9)';
    c.shadowBlur = 16;
    c.fillStyle = '#ffe6a8';
    var hr = Math.max(7, cs * 0.3);
    c.beginPath();
    c.moveTo(0, hr);
    c.bezierCurveTo(-hr * 1.25, -hr * 0.2, -hr * 0.8, -hr * 1.35, 0, -hr * 0.5);
    c.bezierCurveTo(hr * 0.8, -hr * 1.35, hr * 1.25, -hr * 0.2, 0, hr);
    c.closePath();
    c.fill();
    c.restore();

    // 비네트
    var vg = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = vg;
    c.fillRect(0, 0, w, h);
  }


  /* ---------------- 등록 ---------------- */
  GL.register({
    id: 'defense',
    title: '네온 미니 디펜스',
    icon: '🏰',
    genre: 'board',
    badge: '전략·디펜스',
    accent: '#ffd166',
    desc: '네온 에너지 경로를 막아라! 타일마다 타워를 세우고 업그레이드해 20웨이브를 버티는 전략 디펜스 — 펄스·프로스트·캐논 3종, 5웨이브마다 보스.',
    keywords: '디펜스 타워 방어 전략 타워디펜스 디펜스게임 보스 웨이브 네온 defense tower td strategy build',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
