/* 네온 화물 분류소 — GameLand.register() 단일 게임 모듈
 * 480×854 논리 좌표 · 포인터/키보드 조작 · FEVER TIME · 검수 보스 · 전량 자원 정리
 * 모아 제작 · 공개 채팅방 검수용
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') return;

  var W = 480;
  var H = 854;
  var STORAGE = 'jaeu.gameland.neon-cargo-sort.v1';
  var COLORS = {
    bg0: '#070b1d',
    bg1: '#111638',
    cyan: '#48f5ff',
    pink: '#ff58ca',
    lime: '#72ffae',
    gold: '#ffe77a',
    orange: '#ff9d65',
    violet: '#a88bff',
    white: '#f5fbff',
    muted: '#8795bb',
    red: '#ff637c',
    ink: '#10142b'
  };
  var LANES = [
    { id: 'A', label: '전자', icon: '◆', color: COLORS.cyan, x: 88 },
    { id: 'B', label: '생화', icon: '✿', color: COLORS.pink, x: 240 },
    { id: 'C', label: '냉동', icon: '❄', color: COLORS.violet, x: 392 }
  ];
  var PARCEL_TYPES = [
    { code: 'chip', lane: 0, name: '마이크로 칩', icon: '◆', color: '#48f5ff', weight: 1 },
    { code: 'flower', lane: 1, name: '새벽 장미', icon: '✿', color: '#ff58ca', weight: 1 },
    { code: 'ice', lane: 2, name: '극지 샘플', icon: '❄', color: '#a88bff', weight: 1 },
    { code: 'battery', lane: 0, name: '태양 전지', icon: '▦', color: '#72ffae', weight: 2 },
    { code: 'seed', lane: 1, name: '달빛 씨앗', icon: '❋', color: '#ffe77a', weight: 2 },
    { code: 'crystal', lane: 2, name: '빙정 코어', icon: '◇', color: '#69caff', weight: 2 }
  ];
  var WAVE_NAMES = [
    '새벽 입고', '프리즘 특송', '쌍성 물류', '빙하 급송', '달빛 화물',
    '태양 폭풍', '오로라 교대', '심야 컨테이너', '코멧 특급', '은하 대분류'
  ];
  var MISSION_TEXTS = [
    '연속 분류로 콤보를 이어 가세요.',
    '전자 화물은 시안 레인으로 보내세요.',
    '생화 화물은 분홍 레인으로 보내세요.',
    '냉동 화물은 보라 레인으로 보내세요.',
    '오분류를 줄여 별 3개에 도전하세요.',
    'FEVER TIME 동안 점수 배수가 올라갑니다.',
    '검수 드론의 실수 없이 웨이브를 마치세요.',
    '특수 화물은 반짝이는 표식을 확인하세요.',
    '속도가 빨라져도 차분하게 레인을 고르세요.',
    '최고 기록을 갱신하고 코인을 챙기세요.'
  ];
  var SFX_NAMES = ['tap', 'hit', 'combo', 'merge', 'boom', 'tick', 'finale', 'invalid'];

  function clamp(value, low, high) {
    return Math.max(low, Math.min(high, value));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function rgba(hex, alpha) {
    var raw = hex.replace('#', '');
    var r = parseInt(raw.slice(0, 2), 16);
    var g = parseInt(raw.slice(2, 4), 16);
    var b = parseInt(raw.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function safeNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function drawGlow(ctx, color, blur) {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
  }

  function clearGlow(ctx) {
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
  }

  function preview(ctx, w, h, t) {
    var gradient = ctx.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#080d27');
    gradient.addColorStop(1, '#1b1239');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = Math.max(1, w * 0.004);
    for (var gx = -w; gx < w * 2; gx += w * 0.12) {
      ctx.beginPath();
      ctx.moveTo(gx + (t * 12) % (w * 0.12), 0);
      ctx.lineTo(gx - h * 0.32 + (t * 12) % (w * 0.12), h);
      ctx.stroke();
    }
    ctx.restore();
    var beltY = h * 0.57;
    roundRect(ctx, w * 0.1, beltY, w * 0.8, h * 0.23, w * 0.04);
    ctx.fillStyle = '#111a3d';
    ctx.fill();
    ctx.strokeStyle = rgba(COLORS.cyan, 0.8);
    ctx.lineWidth = Math.max(2, w * 0.009);
    ctx.stroke();
    for (var i = 0; i < 3; i++) {
      var px = w * (0.25 + i * 0.25);
      var py = beltY + h * 0.08 + Math.sin(t * 2 + i * 2) * h * 0.012;
      ctx.save();
      drawGlow(ctx, LANES[i].color, w * 0.05);
      roundRect(ctx, px - w * 0.07, py, w * 0.14, h * 0.09, w * 0.018);
      ctx.fillStyle = '#11162d';
      ctx.fill();
      ctx.strokeStyle = LANES[i].color;
      ctx.stroke();
      ctx.fillStyle = LANES[i].color;
      ctx.font = '900 ' + Math.max(12, w * 0.07) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(LANES[i].icon, px, py + h * 0.045);
      ctx.restore();
    }
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 ' + Math.max(14, w * 0.09) + 'px sans-serif';
    ctx.fillStyle = COLORS.white;
    ctx.fillText('NEON CARGO', w / 2, h * 0.22);
    ctx.font = '700 ' + Math.max(9, w * 0.04) + 'px sans-serif';
    ctx.fillStyle = COLORS.cyan;
    ctx.fillText('SORTING SHIFT', w / 2, h * 0.29);
    ctx.restore();
  }

  function makeParcel(id, wave, elapsed) {
    var type = pick(PARCEL_TYPES);
    var rare = Math.random() < Math.min(0.22, 0.04 + wave * 0.012);
    return {
      id: id,
      lane: type.lane,
      type: type,
      x: 240,
      y: -72,
      size: 54,
      speed: 180 + wave * 17 + elapsed * 1.6,
      rare: rare,
      fragile: Math.random() < 0.12,
      born: elapsed,
      trail: [],
      wobble: rand(0, Math.PI * 2),
      checked: false
    };
  }

  function mount(root, api) {
    var wrap = document.createElement('div');
    wrap.className = 'ncs-root';
    wrap.style.cssText = 'position:relative;width:100%;height:100%;min-height:320px;overflow:hidden;background:#070b1d;touch-action:none;';
    var canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label', '네온 화물 분류소 게임 화면');
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
    wrap.appendChild(canvas);
    root.appendChild(wrap);
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var cssW = 1;
    var cssH = 1;
    var scale = 1;
    var offsetX = 0;
    var offsetY = 0;
    var alive = true;
    var paused = false;
    var started = false;
    var ended = false;
    var raf = 0;
    var lastFrame = 0;
    var elapsed = 0;
    var spawnClock = 0;
    var nextParcelId = 1;
    var tickClock = 0;
    var feverLeft = 0;
    var feverPulse = 0;
    var feverCount = 0;
    var score = 0;
    var best = 0;
    var coinsEarned = 0;
    var lives = 3;
    var combo = 0;
    var maxCombo = 0;
    var wave = 1;
    var correct = 0;
    var wrong = 0;
    var emptyTaps = 0;
    var missed = 0;
    var streakMeter = 0;
    var boss = null;
    var bossClock = 0;
    var bossHits = 0;
    var particles = [];
    var floatingTexts = [];
    var stars = [];
    var laneFlash = [0, 0, 0];
    var screenShake = 0;
    var screenFlash = 0;
    var beltOffset = 0;
    var parcels = [];
    var buttons = [];
    var pointer = null;
    var pauseButton = { x: 426, y: 42, r: 23 };
    var startButton = { x: 240, y: 588, w: 230, h: 62 };
    var pauseResumeButton = { x: 240, y: 474, w: 220, h: 58 };
    var pauseExitButton = { x: 240, y: 554, w: 220, h: 54 };
    var resultAgainButton = { x: 240, y: 636, w: 220, h: 58 };
    var resultHomeButton = { x: 240, y: 710, w: 220, h: 50 };
    var sounds = api && api.sfx ? api.sfx : {};
    var timers = new Set();
    var style = document.createElement('style');
    style.textContent = '.ncs-root{font-family:system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;user-select:none;-webkit-user-select:none}.ncs-root canvas{outline:none}';
    document.head.appendChild(style);

    function callSfx(name) {
      try {
        var fn = sounds[name];
        if (typeof fn === 'function') fn();
      } catch (error) {
        void error;
      }
    }

    function loadBest() {
      try {
        var raw = localStorage.getItem(STORAGE);
        var parsed = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === 'object') best = safeNumber(parsed.best, 0);
      } catch (error) {
        best = 0;
      }
    }

    function saveBest() {
      try {
        localStorage.setItem(STORAGE, JSON.stringify({ best: best }));
      } catch (error) {
        void error;
      }
    }

    function resize() {
      if (!alive) return;
      var rect = wrap.getBoundingClientRect();
      cssW = Math.max(1, rect.width);
      cssH = Math.max(1, rect.height);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      scale = Math.min(canvas.width / W, canvas.height / H);
      offsetX = (canvas.width - W * scale) / 2;
      offsetY = (canvas.height - H * scale) / 2;
      ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    }

    function logicalPoint(event) {
      var rect = canvas.getBoundingClientRect();
      var px = (event.clientX - rect.left) * dpr;
      var py = (event.clientY - rect.top) * dpr;
      return { x: (px - offsetX) / scale, y: (py - offsetY) / scale };
    }

    function addParticle(x, y, color, amount, force) {
      for (var i = 0; i < amount; i++) {
        var angle = Math.random() * Math.PI * 2;
        var speed = rand(35, force || 250);
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: rand(0.28, 0.82),
          maxLife: 0,
          size: rand(2, 6),
          color: color,
          gravity: rand(-25, 130),
          glow: Math.random() < 0.55
        });
        particles[particles.length - 1].maxLife = particles[particles.length - 1].life;
      }
    }

    function addText(text, x, y, color, size) {
      floatingTexts.push({ text: text, x: x, y: y, color: color, size: size || 22, life: 0.82, maxLife: 0.82 });
    }

    function addStar(x, y, color, radius) {
      particles.push({
        x: x,
        y: y,
        vx: rand(-30, 30),
        vy: rand(-90, 10),
        life: 0.72,
        maxLife: 0.72,
        size: radius || 5,
        color: color,
        gravity: 70,
        glow: true,
        star: true
      });
    }

    function spawn() {
      if (!started || ended || paused) return;
      parcels.push(makeParcel(nextParcelId++, wave, elapsed));
      if (Math.random() < 0.07 + Math.min(0.18, wave * 0.012)) {
        var parcel = parcels[parcels.length - 1];
        parcel.rare = true;
      }
    }

    function currentMultiplier() {
      var base = 1 + Math.min(2, Math.floor(combo / 5) * 0.25);
      return feverLeft > 0 ? Math.max(3, base) : base;
    }

    function enterFever() {
      feverLeft = 7.5;
      feverCount += 1;
      feverPulse = 0;
      screenFlash = 0.36;
      screenShake = Math.max(screenShake, 9);
      addText('🔥 FEVER TIME!', 240, 300, COLORS.gold, 34);
      addParticle(240, 390, COLORS.gold, 44, 340);
      callSfx('finale');
    }

    function setButtonList() {
      buttons = [];
      for (var i = 0; i < LANES.length; i++) {
        buttons.push({ type: 'lane', lane: i, x: LANES[i].x, y: 732, w: 124, h: 102 });
      }
      buttons.push({ type: 'pause', x: pauseButton.x, y: pauseButton.y, w: 48, h: 48 });
    }

    function markFirstPlay() {
      if (started && !markFirstPlay.done) {
        markFirstPlay.done = true;
        try { api.addPlay(); } catch (error) { void error; }
      }
    }

    function startGame() {
      if (ended) resetGame();
      if (started) return;
      started = true;
      paused = false;
      elapsed = 0;
      spawnClock = 0.5;
      lastFrame = performance.now();
      markFirstPlay();
      callSfx('tap');
    }

    function resetGame() {
      elapsed = 0;
      spawnClock = 0.6;
      nextParcelId = 1;
      tickClock = 0;
      feverLeft = 0;
      feverPulse = 0;
      feverCount = 0;
      score = 0;
      coinsEarned = 0;
      lives = 3;
      combo = 0;
      maxCombo = 0;
      wave = 1;
      correct = 0;
      wrong = 0;
      emptyTaps = 0;
      missed = 0;
      streakMeter = 0;
      boss = null;
      bossClock = 0;
      bossHits = 0;
      particles = [];
      floatingTexts = [];
      laneFlash = [0, 0, 0];
      screenShake = 0;
      screenFlash = 0;
      beltOffset = 0;
      parcels = [];
      ended = false;
      started = false;
      paused = false;
      markFirstPlay.done = false;
    }

    function togglePause() {
      if (!started || ended) return;
      paused = !paused;
      lastFrame = performance.now();
      callSfx('tap');
    }

    function endGame() {
      if (ended) return;
      ended = true;
      paused = false;
      var newRecord = score > best;
      if (newRecord) {
        best = score;
        saveBest();
        try { api.setBest(score); } catch (error) { void error; }
      }
      coinsEarned = clamp(Math.floor(score / 95) + Math.floor(correct / 10) + (lives > 0 ? 2 : 0), 1, 40);
      try { api.addCoins(coinsEarned, '네온 화물 분류소'); } catch (error2) { void error2; }
      addParticle(240, 370, COLORS.cyan, 52, 390);
      callSfx('finale');
    }

    function getParcelAtLane(laneIndex) {
      var candidate = null;
      var bestY = -Infinity;
      for (var i = 0; i < parcels.length; i++) {
        var p = parcels[i];
        if (p.checked || p.y < 540 || p.y > 730) continue;
        if (p.y > bestY) {
          candidate = p;
          bestY = p.y;
        }
      }
      return candidate;
    }

    function sortLane(laneIndex) {
      if (!started) {
        startGame();
        return;
      }
      if (paused || ended) return;
      markFirstPlay();
      var parcel = getParcelAtLane(laneIndex);
      laneFlash[laneIndex] = 0.24;
      callSfx('tap');
      if (!parcel) {
        /* v4.2 밸런스 — 빈 레인 탭은 하트 대신 콤보만 초기화하고 짧게 경고만 준다.
           (하트 감소는 잘못된 색 화물 오분류 / 화물 놓침에만) */
        emptyTaps += 1;
        combo = 0;
        streakMeter = Math.max(0, streakMeter - 1);
        laneFlash[laneIndex] = 0.34;
        screenShake = Math.max(screenShake, 2);
        addText('빈 레인', LANES[laneIndex].x, 652, COLORS.cyan, 19);
        addParticle(LANES[laneIndex].x, 686, COLORS.cyan, 5, 110);
        callSfx('tick');
        return;
      }
      parcel.checked = true;
      if (parcel.lane === laneIndex) {
        onCorrect(parcel, laneIndex);
      } else {
        onWrong(parcel, laneIndex);
      }
    }

    function onCorrect(parcel, laneIndex) {
      correct += 1;
      combo += 1;
      maxCombo = Math.max(maxCombo, combo);
      streakMeter += parcel.rare ? 2 : 1;
      var basePoints = parcel.rare ? 145 : 90;
      var points = Math.round(basePoints * currentMultiplier());
      score += points;
      var lane = LANES[laneIndex];
      addText('+' + points, lane.x, 640, lane.color, 23);
      addParticle(parcel.x, parcel.y, lane.color, parcel.rare ? 22 : 13, 230);
      for (var s = 0; s < (parcel.rare ? 5 : 2); s++) addStar(parcel.x + rand(-18, 18), parcel.y + rand(-12, 12), lane.color, rand(3, 7));
      screenShake = Math.max(screenShake, parcel.rare ? 4 : 2);
      callSfx(combo > 1 ? 'combo' : 'hit');
      if (combo > 0 && combo % 8 === 0) enterFever();
      else if (combo > 0 && combo % 4 === 0) addText(combo + ' COMBO!', 240, 356, COLORS.cyan, 26);
      if (parcel.rare) {
        score += Math.round(40 * currentMultiplier());
        addText('특송 보너스!', 240, 390, COLORS.gold, 19);
        callSfx('merge');
      }
      if (boss) {
        bossHits += 1;
        boss.hp -= parcel.rare ? 2 : 1;
        addParticle(240, 238, COLORS.pink, 10, 210);
        if (boss.hp <= 0) defeatBoss();
      }
      if (correct > 0 && correct % 12 === 0 && !boss) startBoss();
    }

    function onWrong(parcel, laneIndex) {
      wrong += 1;
      combo = 0;
      streakMeter = Math.max(0, streakMeter - 2);
      lives = Math.max(0, lives - 1);
      var lane = LANES[laneIndex];
      addText('오분류!', lane.x, 638, COLORS.red, 24);
      addParticle(parcel.x, parcel.y, COLORS.red, 20, 260);
      addParticle(lane.x, 696, lane.color, 8, 170);
      screenShake = Math.max(screenShake, 9);
      screenFlash = 0.22;
      callSfx('boom');
      if (lives <= 0) endGame();
    }

    function startBoss() {
      boss = { hp: 6 + Math.floor(wave / 2), maxHp: 6 + Math.floor(wave / 2), t: 0, phase: 0, label: '검수 드론' };
      bossClock = 0;
      addText('검수 드론 접근!', 240, 238, COLORS.pink, 25);
      addParticle(240, 232, COLORS.pink, 26, 260);
      callSfx('boom');
    }

    function defeatBoss() {
      if (!boss) return;
      score += 500 + wave * 60;
      lives = Math.min(3, lives + 1);
      addText('검수 통과 + 회복!', 240, 258, COLORS.gold, 23);
      addParticle(240, 230, COLORS.gold, 48, 360);
      screenFlash = 0.42;
      screenShake = 14;
      callSfx('finale');
      boss = null;
      bossHits = 0;
    }

    function missParcel(parcel) {
      if (parcel.checked) return;
      parcel.checked = true;
      missed += 1;
      lives = Math.max(0, lives - 1);
      combo = 0;
      addText('화물 놓침', 240, 600, COLORS.orange, 22);
      addParticle(parcel.x, 690, COLORS.orange, 14, 180);
      screenShake = Math.max(screenShake, 6);
      callSfx('invalid');
      if (lives <= 0) endGame();
    }

    function update(dt) {
      if (!alive || paused) return;
      if (screenShake > 0) screenShake = Math.max(0, screenShake - dt * 22);
      if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt);
      for (var lf = 0; lf < laneFlash.length; lf++) laneFlash[lf] = Math.max(0, laneFlash[lf] - dt);
      for (var pi = particles.length - 1; pi >= 0; pi--) {
        var particle = particles[pi];
        particle.life -= dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += (particle.gravity || 0) * dt;
        particle.vx *= Math.pow(0.985, dt * 60);
        if (particle.life <= 0) particles.splice(pi, 1);
      }
      for (var fi = floatingTexts.length - 1; fi >= 0; fi--) {
        var label = floatingTexts[fi];
        label.life -= dt;
        label.y -= 28 * dt;
        if (label.life <= 0) floatingTexts.splice(fi, 1);
      }
      if (!started || ended) return;
      elapsed += dt;
      beltOffset = (beltOffset + dt * (90 + wave * 8)) % 48;
      if (feverLeft > 0) {
        feverLeft = Math.max(0, feverLeft - dt);
        feverPulse += dt * 8;
      }
      if (boss) {
        boss.t += dt;
        bossClock += dt;
        boss.phase = Math.floor(boss.t / 2.1) % 3;
      }
      var targetWave = 1 + Math.floor(correct / 8);
      wave = Math.max(wave, targetWave);
      spawnClock -= dt;
      var interval = Math.max(0.48, 1.28 - wave * 0.055 - elapsed * 0.0014);
      if (spawnClock <= 0) {
        spawn();
        spawnClock += interval;
      }
      for (var i = parcels.length - 1; i >= 0; i--) {
        var parcel = parcels[i];
        parcel.wobble += dt * 3;
        parcel.y += parcel.speed * dt;
        parcel.x = 240 + Math.sin(parcel.wobble) * 7;
        parcel.trail.push({ x: parcel.x, y: parcel.y, life: 0.18 });
        if (parcel.trail.length > 5) parcel.trail.shift();
        if (parcel.y > 806 && !parcel.checked) missParcel(parcel);
        if (parcel.checked || parcel.y > 900) parcels.splice(i, 1);
      }
      if (lives <= 0) endGame();
      tickClock += dt;
      if (tickClock >= 1) {
        tickClock -= 1;
        callSfx('tick');
      }
    }

    function drawBackground(time) {
      // v3.8 — 대각선 해치가 레터박스 바깥(캔버스 여백)까지 번지지 않도록 480×854 필드로 클립
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
      var gradient = ctx.createLinearGradient(0, 0, W, H);
      gradient.addColorStop(0, COLORS.bg0);
      gradient.addColorStop(0.55, COLORS.bg1);
      gradient.addColorStop(1, '#100923');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = COLORS.cyan;
      ctx.lineWidth = 1;
      var drift = (time * 12) % 64;
      for (var gx = -H; gx < W + H; gx += 64) {
        ctx.beginPath();
        ctx.moveTo(gx + drift, 0);
        ctx.lineTo(gx - H * 0.4 + drift, H);
        ctx.stroke();
      }
      for (var gy = 20; gy < H; gy += 64) {
        ctx.beginPath();
        ctx.moveTo(0, gy + (time * 8) % 64);
        ctx.lineTo(W, gy + (time * 8) % 64);
        ctx.stroke();
      }
      ctx.restore();
      for (var s = 0; s < 22; s++) {
        var sx = (s * 107 + time * (8 + s % 4)) % W;
        var sy = (s * 173 + time * (13 + s % 5)) % H;
        ctx.globalAlpha = 0.18 + 0.18 * Math.sin(time * 2 + s);
        ctx.fillStyle = s % 2 ? COLORS.cyan : COLORS.pink;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function drawHeader(time) {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.white;
      ctx.font = '900 21px system-ui,sans-serif';
      ctx.fillText('NEON CARGO', 24, 38);
      ctx.fillStyle = COLORS.cyan;
      ctx.font = '800 10px system-ui,sans-serif';
      ctx.fillText('SORTING SHIFT  /  ' + WAVE_NAMES[(wave - 1) % WAVE_NAMES.length].toUpperCase(), 25, 61);
      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.gold;
      ctx.font = '900 23px system-ui,sans-serif';
      ctx.fillText(String(score).padStart(5, '0'), 406, 39);
      ctx.fillStyle = COLORS.muted;
      ctx.font = '700 10px system-ui,sans-serif';
      ctx.fillText('SCORE', 406, 59);
      ctx.restore();
      drawPauseButton(time);
      drawLives();
      drawCombo();
    }

    function drawPauseButton(time) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(pauseButton.x, pauseButton.y, pauseButton.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(21,31,68,.92)';
      ctx.fill();
      ctx.strokeStyle = rgba(COLORS.cyan, 0.65 + 0.15 * Math.sin(time * 3));
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = COLORS.white;
      if (paused) {
        ctx.beginPath();
        ctx.moveTo(420, 30);
        ctx.lineTo(420, 54);
        ctx.lineTo(439, 42);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(419, 31, 5, 22);
        ctx.fillRect(428, 31, 5, 22);
      }
      ctx.restore();
    }

    function drawLives() {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '800 13px system-ui,sans-serif';
      ctx.fillStyle = COLORS.muted;
      ctx.fillText('SHIFT CREW', 24, 98);
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(130 + i * 24, 98, 7, 0, Math.PI * 2);
        ctx.fillStyle = i < lives ? COLORS.lime : 'rgba(255,255,255,.12)';
        if (i < lives) drawGlow(ctx, COLORS.lime, 7);
        ctx.fill();
        clearGlow(ctx);
      }
      ctx.restore();
    }

    function drawCombo() {
      ctx.save();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = combo >= 5 ? COLORS.gold : COLORS.white;
      ctx.font = '900 16px system-ui,sans-serif';
      ctx.fillText('COMBO  ' + combo + '×', 406, 94);
      ctx.fillStyle = COLORS.muted;
      ctx.font = '700 10px system-ui,sans-serif';
      ctx.fillText('x' + currentMultiplier().toFixed(2) + ' MULTIPLIER', 406, 111);
      ctx.restore();
    }

    function drawBoss(time) {
      if (!boss) return;
      var bob = Math.sin(time * 5) * 5;
      ctx.save();
      ctx.translate(240, 232 + bob);
      drawGlow(ctx, COLORS.pink, 20 + Math.sin(time * 8) * 6);
      ctx.fillStyle = '#271039';
      ctx.strokeStyle = COLORS.pink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-60, -28);
      ctx.lineTo(-32, -51);
      ctx.lineTo(0, -38);
      ctx.lineTo(32, -51);
      ctx.lineTo(60, -28);
      ctx.lineTo(48, 22);
      ctx.lineTo(0, 48);
      ctx.lineTo(-48, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      clearGlow(ctx);
      ctx.fillStyle = COLORS.white;
      ctx.beginPath(); ctx.arc(-20, -7, 7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(20, -7, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COLORS.red;
      ctx.beginPath(); ctx.arc(-20, -7, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(20, -7, 3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      roundRect(ctx, 150, 284, 180, 12, 6);
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.fill();
      roundRect(ctx, 150, 284, 180 * boss.hp / boss.maxHp, 12, 6);
      ctx.fillStyle = COLORS.pink;
      ctx.fill();
      ctx.save();
      ctx.fillStyle = COLORS.white;
      ctx.textAlign = 'center';
      ctx.font = '800 10px system-ui,sans-serif';
      ctx.fillText('INSPECTION DRONE  ' + boss.hp + '/' + boss.maxHp, 240, 309);
      ctx.restore();
    }

    function drawConveyor(time) {
      var beltTop = 350;
      var beltBottom = 702;
      ctx.save();
      roundRect(ctx, 48, beltTop, 384, beltBottom - beltTop, 24);
      ctx.fillStyle = 'rgba(8,15,39,.92)';
      ctx.fill();
      ctx.strokeStyle = rgba(COLORS.cyan, 0.45);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(64, beltTop + 18);
      ctx.lineTo(416, beltTop + 18);
      ctx.moveTo(64, beltBottom - 18);
      ctx.lineTo(416, beltBottom - 18);
      ctx.strokeStyle = 'rgba(255,255,255,.09)';
      ctx.stroke();
      for (var y = beltTop + 28; y < beltBottom - 16; y += 48) {
        var yy = y + beltOffset;
        if (yy > beltBottom - 18) yy -= (beltBottom - beltTop - 36);
        ctx.fillStyle = 'rgba(72,245,255,.18)';
        for (var lane = 0; lane < 3; lane++) {
          var x = LANES[lane].x;
          ctx.beginPath();
          ctx.arc(x, yy, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (var i = 0; i < 4; i++) {
        var stripeY = beltTop + 40 + i * 78 + beltOffset * 0.45;
        if (stripeY > beltBottom - 22) stripeY -= 312;
        ctx.fillStyle = 'rgba(168,139,255,.055)';
        ctx.fillRect(66, stripeY, 348, 2);
      }
      ctx.restore();
      drawLaneGates(time);
      drawBoss(time);
      for (var p = 0; p < parcels.length; p++) drawParcel(parcels[p], time);
    }

    function drawLaneGates(time) {
      for (var i = 0; i < LANES.length; i++) {
        var lane = LANES[i];
        var glow = laneFlash[i] > 0 ? 20 : 8;
        ctx.save();
        roundRect(ctx, lane.x - 51, 666, 102, 51, 12);
        ctx.fillStyle = rgba(lane.color, 0.12 + laneFlash[i] * 0.22);
        ctx.fill();
        ctx.strokeStyle = rgba(lane.color, 0.4 + laneFlash[i]);
        ctx.lineWidth = 2;
        drawGlow(ctx, lane.color, glow);
        ctx.stroke();
        clearGlow(ctx);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = lane.color;
        ctx.font = '900 18px system-ui,sans-serif';
        ctx.fillText(lane.icon + '  ' + lane.label, lane.x, 691);
        ctx.restore();
      }
    }

    function drawParcel(parcel, time) {
      var lane = LANES[parcel.lane];
      var color = parcel.type.color;
      var scalePulse = parcel.rare ? 1 + Math.sin(time * 10 + parcel.id) * 0.045 : 1;
      for (var tr = 0; tr < parcel.trail.length; tr++) {
        var point = parcel.trail[tr];
        ctx.globalAlpha = (tr + 1) / parcel.trail.length * 0.11;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 13 + tr * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(parcel.x, parcel.y);
      ctx.scale(scalePulse, scalePulse);
      if (parcel.rare) {
        drawGlow(ctx, COLORS.gold, 25 + Math.sin(time * 11) * 9);
        ctx.strokeStyle = COLORS.gold;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 35 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        drawGlow(ctx, color, 13);
      }
      roundRect(ctx, -27, -27, 54, 54, parcel.fragile ? 18 : 10);
      ctx.fillStyle = '#111936';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = parcel.rare ? 3 : 2;
      ctx.stroke();
      clearGlow(ctx);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 26px system-ui,sans-serif';
      ctx.fillText(parcel.type.icon, 0, -2);
      ctx.fillStyle = COLORS.white;
      ctx.font = '800 8px system-ui,sans-serif';
      ctx.fillText(parcel.type.code.toUpperCase(), 0, 17);
      if (parcel.rare) {
        ctx.fillStyle = COLORS.gold;
        ctx.font = '900 8px system-ui,sans-serif';
        ctx.fillText('EXPRESS', 0, -36);
      }
      ctx.restore();
    }

    function drawFever(time) {
      if (feverLeft <= 0) return;
      var alpha = 0.38 + 0.18 * Math.sin(feverPulse);
      ctx.save();
      ctx.strokeStyle = rgba(COLORS.gold, alpha);
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '1000 20px system-ui,sans-serif';
      ctx.fillStyle = COLORS.gold;
      drawGlow(ctx, COLORS.gold, 17);
      ctx.fillText('🔥 FEVER TIME  ×3  ' + feverLeft.toFixed(1), 240, 333 + Math.sin(time * 8) * 3);
      clearGlow(ctx);
      ctx.restore();
    }

    function drawHud() {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.muted;
      ctx.font = '700 10px system-ui,sans-serif';
      ctx.fillText('TAP A LANE TO SORT THE FRONT PARCEL', 240, 759);
      ctx.fillStyle = COLORS.white;
      ctx.font = '800 12px system-ui,sans-serif';
      ctx.fillText('◆ 전자    ✿ 생화    ❄ 냉동', 240, 787);
      ctx.restore();
    }

    function drawParticles() {
      for (var i = 0; i < particles.length; i++) {
        var particle = particles[i];
        var alpha = clamp(particle.life / particle.maxLife, 0, 1);
        ctx.globalAlpha = alpha;
        if (particle.glow) drawGlow(ctx, particle.color, particle.size * 3);
        ctx.fillStyle = particle.color;
        if (particle.star) {
          drawStarShape(ctx, particle.x, particle.y, particle.size, particle.size * 0.48, 4);
        } else {
          ctx.beginPath();
          ctx.arc(particle.x, particle.y, particle.size * (0.45 + alpha * 0.55), 0, Math.PI * 2);
          ctx.fill();
        }
        clearGlow(ctx);
      }
      ctx.globalAlpha = 1;
      for (var j = 0; j < floatingTexts.length; j++) {
        var text = floatingTexts[j];
        ctx.globalAlpha = clamp(text.life / text.maxLife, 0, 1);
        ctx.fillStyle = text.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '1000 ' + text.size + 'px system-ui,sans-serif';
        drawGlow(ctx, text.color, 12);
        ctx.fillText(text.text, text.x, text.y);
        clearGlow(ctx);
      }
      ctx.globalAlpha = 1;
    }

    function drawStarShape(context, x, y, outer, inner, points) {
      context.beginPath();
      for (var i = 0; i < points * 2; i++) {
        var angle = -Math.PI / 2 + i * Math.PI / points;
        var radius = i % 2 === 0 ? outer : inner;
        var px = x + Math.cos(angle) * radius;
        var py = y + Math.sin(angle) * radius;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
    }

    function drawButton(x, y, w, h, label, sub, color, time) {
      ctx.save();
      roundRect(ctx, x - w / 2, y - h / 2, w, h, 17);
      ctx.fillStyle = 'rgba(20,29,67,.96)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      drawGlow(ctx, color, 15 + Math.sin(time * 4) * 3);
      ctx.stroke();
      clearGlow(ctx);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.white;
      ctx.font = '900 21px system-ui,sans-serif';
      ctx.fillText(label, x, y - 5);
      if (sub) {
        ctx.fillStyle = color;
        ctx.font = '700 11px system-ui,sans-serif';
        ctx.fillText(sub, x, y + 17);
      }
      ctx.restore();
    }

    function drawTitleScreen(time) {
      ctx.save();
      var glow = 18 + Math.sin(time * 3) * 5;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawGlow(ctx, COLORS.cyan, glow);
      ctx.fillStyle = COLORS.white;
      ctx.font = '1000 36px system-ui,sans-serif';
      ctx.fillText('NEON CARGO', 240, 222);
      clearGlow(ctx);
      ctx.fillStyle = COLORS.cyan;
      ctx.font = '900 14px system-ui,sans-serif';
      ctx.fillText('SORTING SHIFT', 240, 258);
      ctx.fillStyle = COLORS.muted;
      ctx.font = '700 12px system-ui,sans-serif';
      ctx.fillText('컨베이어를 타고 오는 화물을 알맞은 레인으로!', 240, 300);
      ctx.fillText('화면 아래 레인을 누르거나 1 · 2 · 3 키를 누르세요.', 240, 324);
      ctx.restore();
      drawStartPreview(time);
      drawButton(startButton.x, startButton.y, startButton.w, startButton.h, '교대 시작', 'START SHIFT', COLORS.cyan, time);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.fillStyle = COLORS.gold;
      ctx.font = '800 13px system-ui,sans-serif';
      ctx.fillText('최고 기록  ' + best.toLocaleString(), 240, 650);
      ctx.fillStyle = COLORS.muted;
      ctx.font = '700 10px system-ui,sans-serif';
      ctx.fillText('8연속 분류 달성 시 FEVER TIME!', 240, 677);
      ctx.restore();
    }

    function drawStartPreview(time) {
      var y = 445;
      for (var i = 0; i < 3; i++) {
        var lane = LANES[i];
        ctx.save();
        roundRect(ctx, lane.x - 50, y - 42, 100, 84, 16);
        ctx.fillStyle = 'rgba(12,20,48,.86)';
        ctx.fill();
        ctx.strokeStyle = rgba(lane.color, 0.75);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = lane.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 30px system-ui,sans-serif';
        ctx.fillText(lane.icon, lane.x, y - 3 + Math.sin(time * 2 + i) * 5);
        ctx.font = '800 11px system-ui,sans-serif';
        ctx.fillText(lane.label, lane.x, y + 24);
        ctx.restore();
      }
    }

    function drawPauseOverlay(time) {
      ctx.save();
      ctx.fillStyle = 'rgba(4,7,20,.76)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.white;
      ctx.font = '1000 31px system-ui,sans-serif';
      ctx.fillText('교대 일시정지', 240, 330);
      ctx.fillStyle = COLORS.cyan;
      ctx.font = '800 12px system-ui,sans-serif';
      ctx.fillText('잠깐 숨을 고르고 다시 분류하세요.', 240, 365);
      ctx.restore();
      drawButton(pauseResumeButton.x, pauseResumeButton.y, pauseResumeButton.w, pauseResumeButton.h, '계속하기', 'RESUME', COLORS.lime, time);
      drawButton(pauseExitButton.x, pauseExitButton.y, pauseExitButton.w, pauseExitButton.h, '교대 종료', 'END SHIFT', COLORS.pink, time);
    }

    function drawResultScreen(time) {
      ctx.save();
      ctx.fillStyle = 'rgba(4,7,20,.82)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = COLORS.gold;
      drawGlow(ctx, COLORS.gold, 20);
      ctx.font = '1000 32px system-ui,sans-serif';
      ctx.fillText('교대 정산 완료', 240, 196);
      clearGlow(ctx);
      ctx.fillStyle = COLORS.white;
      ctx.font = '1000 42px system-ui,sans-serif';
      ctx.fillText(score.toLocaleString(), 240, 270);
      ctx.fillStyle = COLORS.cyan;
      ctx.font = '800 13px system-ui,sans-serif';
      ctx.fillText('점수  ·  최고 ' + best.toLocaleString(), 240, 300);
      var accuracy = correct + wrong + missed > 0 ? Math.round(correct / (correct + wrong + missed) * 100) : 0;
      ctx.fillStyle = COLORS.white;
      ctx.font = '800 14px system-ui,sans-serif';
      ctx.fillText('정확 분류   ' + correct, 240, 366);
      ctx.fillText('최대 콤보   ' + maxCombo + '×', 240, 397);
      ctx.fillText('정확도   ' + accuracy + '%', 240, 428);
      ctx.fillStyle = COLORS.gold;
      ctx.font = '1000 23px system-ui,sans-serif';
      ctx.fillText('🪙 +' + coinsEarned + ' 코인', 240, 478);
      ctx.fillStyle = COLORS.muted;
      ctx.font = '700 11px system-ui,sans-serif';
      ctx.fillText('FEVER TIME ' + feverCount + '회  ·  웨이브 ' + wave, 240, 512);
      ctx.restore();
      drawButton(resultAgainButton.x, resultAgainButton.y, resultAgainButton.w, resultAgainButton.h, '다시 분류', 'PLAY AGAIN', COLORS.cyan, time);
      drawButton(resultHomeButton.x, resultHomeButton.y, resultHomeButton.w, resultHomeButton.h, '정산 확인', 'BACK TO HUB', COLORS.pink, time);
    }

    function render(time) {
      if (!alive) return;
      ctx.save();
      if (screenShake > 0) ctx.translate(rand(-screenShake, screenShake), rand(-screenShake, screenShake));
      drawBackground(time);
      if (started || ended) {
        drawHeader(time);
        drawConveyor(time);
        drawHud();
        drawFever(time);
        drawParticles();
      } else {
        drawTitleScreen(time);
        drawParticles();
      }
      if (paused) drawPauseOverlay(time);
      if (ended) drawResultScreen(time);
      if (screenFlash > 0) {
        ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.22, screenFlash * 0.28) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    }

    function frame(now) {
      if (!alive) return;
      var dt = lastFrame ? Math.min(0.04, (now - lastFrame) / 1000) : 0;
      lastFrame = now;
      update(dt);
      render(now / 1000);
      raf = requestAnimationFrame(frame);
    }

    function hitRect(point, box) {
      return point.x >= box.x - box.w / 2 && point.x <= box.x + box.w / 2 && point.y >= box.y - box.h / 2 && point.y <= box.y + box.h / 2;
    }

    function handlePointerDown(event) {
      if (!alive) return;
      event.preventDefault();
      var point = logicalPoint(event);
      pointer = { id: event.pointerId, x: point.x, y: point.y, time: performance.now() };
      try { canvas.setPointerCapture(event.pointerId); } catch (error) { void error; }
      if (Math.hypot(point.x - pauseButton.x, point.y - pauseButton.y) < 30) {
        togglePause();
        return;
      }
      if (!started && hitRect(point, startButton)) {
        startGame();
        return;
      }
      if (paused) {
        if (hitRect(point, pauseResumeButton)) togglePause();
        else if (hitRect(point, pauseExitButton)) endGame();
        return;
      }
      if (ended) {
        if (hitRect(point, resultAgainButton)) {
          resetGame();
          startGame();
        } else if (hitRect(point, resultHomeButton)) {
          resetGame();
        }
        return;
      }
      for (var i = 0; i < LANES.length; i++) {
        if (hitRect(point, { x: LANES[i].x, y: 732, w: 136, h: 118 })) {
          sortLane(i);
          return;
        }
      }
      if (!started && point.y > 520 && point.y < 700) startGame();
    }

    function handlePointerMove(event) {
      if (!pointer || pointer.id !== event.pointerId) return;
      var point = logicalPoint(event);
      pointer.x = point.x;
      pointer.y = point.y;
    }

    function handlePointerUp(event) {
      if (pointer && pointer.id === event.pointerId) pointer = null;
    }

    function handlePointerCancel(event) {
      if (!pointer || pointer.id === event.pointerId) pointer = null;
    }

    function isTypingTarget(target) {
      if (!target) return false;
      var tag = String(target.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!target.isContentEditable;
    }

    function handleKeyDown(event) {
      if (!alive || isTypingTarget(event.target)) return;
      var key = String(event.key || '').toLowerCase();
      if (key === 'escape' || key === 'p') {
        event.preventDefault();
        togglePause();
        return;
      }
      if (key === 'enter' || key === ' ') {
        if (!started && !ended) {
          event.preventDefault();
          startGame();
        } else if (ended) {
          event.preventDefault();
          resetGame();
          startGame();
        }
        return;
      }
      if (key === '1' || key === 'a' || key === 'arrowleft') {
        event.preventDefault();
        sortLane(0);
      } else if (key === '2' || key === 's' || key === 'arrowdown') {
        event.preventDefault();
        sortLane(1);
      } else if (key === '3' || key === 'd' || key === 'arrowright') {
        event.preventDefault();
        sortLane(2);
      }
    }

    function handleVisibility() {
      if (document.hidden && started && !ended) {
        paused = true;
      }
      lastFrame = performance.now();
    }

    function addListener(target, name, fn, options) {
      target.addEventListener(name, fn, options);
      listeners.push([target, name, fn, options]);
    }

    var listeners = [];
    addListener(canvas, 'pointerdown', handlePointerDown, { passive: false });
    addListener(canvas, 'pointermove', handlePointerMove, { passive: true });
    addListener(canvas, 'pointerup', handlePointerUp, { passive: true });
    addListener(canvas, 'pointercancel', handlePointerCancel, { passive: true });
    addListener(window, 'keydown', handleKeyDown, false);
    addListener(window, 'resize', resize, false);
    addListener(document, 'visibilitychange', handleVisibility, false);
    setButtonList();
    loadBest();
    resize();
    raf = requestAnimationFrame(frame);

    function destroy() {
      if (!alive) return;
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      timers.forEach(function (timer) { clearTimeout(timer); clearInterval(timer); });
      timers.clear();
      for (var i = listeners.length - 1; i >= 0; i--) {
        var row = listeners[i];
        row[0].removeEventListener(row[1], row[2], row[3]);
      }
      listeners.length = 0;
      particles.length = 0;
      floatingTexts.length = 0;
      parcels.length = 0;
      if (style.parentNode) style.parentNode.removeChild(style);
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }

    return {
      destroy: destroy,
      pause: function () { if (started && !ended) paused = true; },
      resume: function () { if (started && !ended) { paused = false; lastFrame = performance.now(); } },
      __qa: !window.__GL_QA ? undefined : {
        start: startGame,
        sort: sortLane,
        pause: togglePause,
        snapshot: function () {
          return {
            score: score,
            best: best,
            coins: coinsEarned,
            lives: lives,
            combo: combo,
            maxCombo: maxCombo,
            wave: wave,
            correct: correct,
            wrong: wrong,
            emptyTaps: emptyTaps,
            missed: missed,
            fever: feverLeft,
            feverCount: feverCount,
            boss: boss ? boss.hp : 0,
            parcels: parcels.length,
            paused: paused,
            started: started,
            ended: ended,
            listeners: listeners.length,
            raf: raf
          };
        },
        spawn: function (laneIndex, rare) {
          var parcel = makeParcel(nextParcelId++, wave, elapsed);
          parcel.lane = clamp(laneIndex | 0, 0, 2);
          parcel.type = PARCEL_TYPES.filter(function (type) { return type.lane === parcel.lane; })[0];
          parcel.y = 626;
          parcel.rare = !!rare;
          parcels.push(parcel);
          return parcel.id;
        },
        forceMiss: function () {
          var parcel = makeParcel(nextParcelId++, wave, elapsed);
          parcel.y = 807;
          parcels.push(parcel);
          return true;
        },
        destroy: destroy
      }
    };
  }

  GL.register({
    id: 'neon-cargo-sort',
    title: '네온 화물 분류소',
    icon: '📦',
    emoji: '📦',
    genre: 'speed',
    badge: '물류 분류',
    isNew: false,
    accent: '#48f5ff',
    desc: '컨베이어 화물을 전자·생화·냉동 레인에 분류하세요. 8연속 분류로 FEVER TIME, 검수 드론 보스와 교대별 난이도 상승!',
    keywords: '네온 화물 분류소 컨베이어 물류 분류 속도 퍼즐 네온 cargo sorting conveyor parcel logistics',
    best: function (value) { return Math.floor(safeNumber(value, 0)).toLocaleString() + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: mount
  });
})();
