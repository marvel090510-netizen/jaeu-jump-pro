/*
 * 🌟 재우의 게임랜드 — 혜성 택배단
 * Single-file GameLand module. Canvas is contained entirely in root.
 * Virtual resolution: 480 x 854. No external assets, libraries, or audio files.
 */
(function () {
  'use strict';

  const VW = 480;
  const VH = 854;
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rand = (lo, hi) => lo + Math.random() * (hi - lo);
  const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
  const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
  const rounded = (ctx, x, y, w, h, r) => {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };

  GameLand.register({
    id: 'comet-courier',
    title: '혜성 택배단',
    icon: '☄️',
    genre: 'action',
    accent: '#7cf7ff',
    badge: '우주 배송·회피',
    isNew: true,
    desc: '우주 택배를 받아 배달하고 별가루 폭풍을 돌파하세요! 연속 배송 콤보·피버·4종 파워업·스테이지 무한.',
    bestBetter: function (v, cur) { return v > cur; },
    keywords: '우주 혜성 택배 배송 회피 파워업 아케이드',
    best: function (v) { return v + '점'; },
    preview: function (ctx, w, h, t) {
      const cx = w * 0.5;
      const cy = h * 0.53;
      const pulse = 0.72 + Math.sin(t * 0.004) * 0.09;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.00035);
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = '#78f4ff';
      ctx.lineWidth = Math.max(1, w * 0.012);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.35, h * 0.19, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#7cf7ff';
      ctx.shadowColor = '#49dfff';
      ctx.shadowBlur = w * 0.09;
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.19 * pulse);
      ctx.lineTo(w * 0.11, h * 0.08);
      ctx.lineTo(0, h * 0.03);
      ctx.lineTo(-w * 0.11, h * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.save();
      for (let i = 0; i < 7; i += 1) {
        const x = ((i * 31 + t * 0.025) % (w + 20)) - 10;
        const y = (i * 47) % h;
        ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 0.003 + i);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.restore();
    },
    create: function (root, api) {
      const host = root;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { alpha: false });
      const panel = document.createElement('div');
      const style = document.createElement('style');
      const wrapper = document.createElement('div');
      let destroyed = false;
      let raf = 0;
      let lastTime = 0;
      let frameAccumulator = 0;
      let dpr = 1;
      let scale = 1;
      let offsetX = 0;
      let offsetY = 0;
      let state = 'title';
      let pausedFrom = 'playing';
      let elapsed = 0;
      let score = 0;
      let bestScore = Number(api.getBest && api.getBest()) || 0;
      let deliveries = 0;
      let misses = 0;
      let lives = 3;
      let stage = 1;
      let stageDeliveries = 0;
      let combo = 0;
      let multiplier = 1;
      let fever = 0;
      let feverActive = 0;
      let spawnClock = 0;
      let hazardClock = 0;
      let powerClock = 0;
      let shake = 0;
      let flash = 0;
      let scorePopClock = 0;
      let message = '';
      let messageTimer = 0;
      let runToken = 0;
      let pointerDown = false;
      let pointerId = null;
      let dragTarget = null;
      let lastPointer = { x: 0, y: 0 };
      let keys = Object.create(null);
      let objects = [];
      let particles = [];
      let floaters = [];
      let stars = [];
      let rings = [];
      let trails = [];
      let clouds = [];
      let powerups = [];
      let schedule = [];
      let audioContext = null;
      let audioMuted = false;
      let soundQueue = [];
      let uiButtons = [];
      let lastTouchAt = 0;
      let resizeObserver = null;
      let rootKeyListener = null;
      let rootBlurListener = null;
      let menuFocusIndex = 0;
      let gameClock = 0;
      let invulnerable = 0;
      let shield = 0;
      let magnet = 0;
      let slowmo = 0;
      let cargoBonus = 0;
      let stageBanner = 0;
      let introTimer = 0;
      let scoreAtStart = 0;
      let totalCoinAward = 0;
      let hasEnded = false;
      let hasStarted = false;
      let hudCache = {};
      let accessibilityText = '';
      let perfFrames = 0;
      let perfSecond = 0;
      let displayedFps = 60;

      style.textContent = `
        .cc-wrap{position:relative;width:100%;height:100%;min-height:320px;overflow:hidden;
          display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;
          -webkit-user-select:none;background:#070916;border-radius:18px;contain:layout paint style}
        .cc-canvas{display:block;width:100%;height:100%;object-fit:contain;touch-action:none;outline:none}
        .cc-overlay{position:absolute;inset:0;pointer-events:none;color:#f6fbff;
          font-family:system-ui,-apple-system,'Segoe UI',sans-serif}
        .cc-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
      `;
      wrapper.className = 'cc-wrap';
      panel.className = 'cc-overlay';
      canvas.className = 'cc-canvas';
      canvas.setAttribute('aria-label', '혜성 택배단 게임 화면. 방향키 또는 드래그로 조종하세요.');
      canvas.setAttribute('role', 'application');
      canvas.tabIndex = 0;
      const live = document.createElement('div');
      live.className = 'cc-live';
      live.setAttribute('aria-live', 'polite');
      wrapper.appendChild(canvas);
      wrapper.appendChild(panel);
      wrapper.appendChild(live);
      host.appendChild(style);
      host.appendChild(wrapper);

      const player = {
        x: VW / 2,
        y: VH - 150,
        vx: 0,
        vy: 0,
        radius: 19,
        tilt: 0,
        flame: 0,
        cargo: 0,
        color: '#76f5ff',
        targetX: VW / 2,
        targetY: VH - 150
      };

      function safeSfx(name, options) {
        try {
          if (api.sfx && typeof api.sfx === 'function') api.sfx(name, options || {});
        } catch (err) {
          // Portal sound implementations may expose different optional arguments.
        }
      }

      function playTone(freq, duration, type, volume, slide) {
        if (audioMuted) return;
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          if (!audioContext) audioContext = new Ctx();
          if (audioContext.state === 'suspended') audioContext.resume();
          const osc = audioContext.createOscillator();
          const gain = audioContext.createGain();
          const now = audioContext.currentTime;
          osc.type = type || 'sine';
          osc.frequency.setValueAtTime(freq, now);
          if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(25, freq * slide), now + duration);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(volume || 0.035, now + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
          osc.connect(gain);
          gain.connect(audioContext.destination);
          osc.start(now);
          osc.stop(now + duration + 0.02);
        } catch (err) {
          // Audio is an enhancement; game input and rendering continue without it.
        }
      }

      function sound(name) {
        if (name === 'start') {
          safeSfx('start'); playTone(420, 0.12, 'triangle', 0.045, 1.8);
          playTone(630, 0.15, 'sine', 0.025, 1.25);
        } else if (name === 'hit') {
          safeSfx('hit'); playTone(170, 0.16, 'sawtooth', 0.05, 0.58);
        } else if (name === 'combo') {
          safeSfx('combo'); playTone(570 + multiplier * 90, 0.11, 'triangle', 0.04, 1.4);
        } else if (name === 'fever') {
          safeSfx('fever'); playTone(330, 0.24, 'sawtooth', 0.04, 2.1);
          playTone(660, 0.27, 'triangle', 0.035, 1.6);
        } else if (name === 'clear') {
          safeSfx('clear'); playTone(523, 0.13, 'triangle', 0.045, 1.15);
          playTone(784, 0.22, 'sine', 0.04, 1.2);
        } else if (name === 'end') {
          safeSfx('end'); playTone(340, 0.22, 'triangle', 0.04, 0.72);
          playTone(230, 0.34, 'sine', 0.035, 0.68);
        } else if (name === 'pickup') {
          safeSfx('pickup'); playTone(720, 0.09, 'sine', 0.035, 1.35);
        } else if (name === 'stage') {
          safeSfx('stage'); playTone(490, 0.12, 'triangle', 0.035, 1.22);
        }
      }

      function addFx(kind, x, y, amount, color) {
        try {
          if (api.fx) api.fx(kind, { x: x, y: y, count: amount || 1, color: color || '#7cf7ff' });
        } catch (err) {
          try { if (api.fx) api.fx(kind); } catch (ignored) {}
        }
      }

      function announce(text) {
        accessibilityText = text;
        live.textContent = text;
      }

      function resize() {
        if (destroyed) return;
        const rect = wrapper.getBoundingClientRect();
        const cssW = Math.max(1, rect.width);
        const cssH = Math.max(1, rect.height);
        dpr = Math.min(2.5, window.devicePixelRatio || 1);
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        const sx = canvas.width / VW;
        const sy = canvas.height / VH;
        scale = Math.min(sx, sy);
        offsetX = (canvas.width - VW * scale) / 2;
        offsetY = (canvas.height - VH * scale) / 2;
        if (ctx) ctx.imageSmoothingEnabled = true;
      }

      function fitCanvas() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = '#070916';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
      }

      function toVirtual(clientX, clientY) {
        const rect = canvas.getBoundingClientRect();
        const px = (clientX - rect.left) * dpr;
        const py = (clientY - rect.top) * dpr;
        return { x: (px - offsetX) / scale, y: (py - offsetY) / scale };
      }

      function initStars() {
        stars = [];
        for (let i = 0; i < 104; i += 1) {
          stars.push({ x: rand(0, VW), y: rand(0, VH), z: rand(0.4, 2.4), size: rand(0.6, 2.2), phase: rand(0, TAU) });
        }
        clouds = [];
        for (let j = 0; j < 8; j += 1) {
          clouds.push({ x: rand(-30, VW + 30), y: rand(0, VH), r: rand(20, 75), a: rand(0.025, 0.07), hue: pick([190, 218, 265]) });
        }
      }

      function resetRun() {
        runToken += 1;
        elapsed = 0;
        gameClock = 0;
        score = 0;
        deliveries = 0;
        misses = 0;
        lives = 3;
        stage = 1;
        stageDeliveries = 0;
        combo = 0;
        multiplier = 1;
        fever = 0;
        feverActive = 0;
        spawnClock = 0.45;
        hazardClock = 2.4;
        powerClock = 8;
        shake = 0;
        flash = 0;
        scorePopClock = 0;
        message = '첫 배달을 시작하세요!';
        messageTimer = 1.8;
        objects = [];
        particles = [];
        floaters = [];
        rings = [];
        trails = [];
        powerups = [];
        schedule = [];
        player.x = VW / 2;
        player.y = VH - 145;
        player.vx = 0;
        player.vy = 0;
        player.targetX = player.x;
        player.targetY = player.y;
        player.tilt = 0;
        player.flame = 0;
        player.cargo = 0;
        invulnerable = 0;
        shield = 0;
        magnet = 0;
        slowmo = 0;
        cargoBonus = 0;
        stageBanner = 2.2;
        introTimer = 0;
        scoreAtStart = 0;
        totalCoinAward = 0;
        hasEnded = false;
        hasStarted = true;
        state = 'playing';
        keys = Object.create(null);
        pointerDown = false;
        sound('start');
        try { if (api.addPlay) api.addPlay(); } catch (err) {}
        addBurst(player.x, player.y, '#70f5ff', 24, 180);
        addFx('burst', player.x, player.y, 20, '#70f5ff');
        announce('게임 시작. 방향키 또는 드래그로 우주선을 조종하세요.');
        updateButtons();
      }

      function resetToTitle() {
        state = 'title';
        hasEnded = false;
        pointerDown = false;
        keys = Object.create(null);
        updateButtons();
        announce('혜성 택배단. 시작 버튼을 눌러 출발하세요.');
      }

      function addBurst(x, y, color, count, speed) {
        const total = count || 12;
        for (let i = 0; i < total; i += 1) {
          const a = Math.random() * TAU;
          const v = rand(speed * 0.28, speed || 130);
          particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.28, 0.8), max: 0.8, size: rand(1.5, 4.5), color, drag: rand(0.88, 0.97), glow: rand(4, 16), shape: Math.random() > 0.75 ? 'diamond' : 'dot' });
        }
      }

      function addSpark(x, y, color, count) {
        for (let i = 0; i < (count || 4); i += 1) {
          particles.push({ x: x + rand(-5, 5), y: y + rand(-5, 5), vx: rand(-85, 85), vy: rand(-110, 60), life: rand(0.18, 0.45), max: 0.45, size: rand(1, 2.6), color: color || '#ffffff', drag: 0.92, glow: 8, shape: 'dot' });
        }
      }

      function addFloat(text, x, y, color, size) {
        floaters.push({ text, x, y, vy: -46, life: 1.05, max: 1.05, color: color || '#ffffff', size: size || 22, scale: 0.75 });
      }

      function addRing(x, y, color, maxRadius) {
        rings.push({ x, y, r: 4, max: maxRadius || 60, life: 0.5, maxLife: 0.5, color: color || '#7cf7ff', width: 3 });
      }

      function makeParcel(lane) {
        const laneX = lane === undefined ? rand(50, VW - 50) : lane;
        const goldChance = Math.min(0.14, 0.035 + stage * 0.006);
        const gold = Math.random() < goldChance;
        const parcel = {
          kind: 'parcel', x: clamp(laneX, 34, VW - 34), y: -42,
          vx: rand(-14, 14), vy: rand(140, 195) + stage * 13,
          radius: gold ? 18 : 15, gold, spin: rand(-2.5, 2.5), rot: rand(0, TAU),
          color: gold ? '#ffd96a' : pick(['#7cf7ff', '#b19aff', '#ff91cf']),
          worth: gold ? 180 : 100, wobble: rand(0, TAU), age: 0
        };
        objects.push(parcel);
        return parcel;
      }

      function makeHazard() {
        const type = Math.random() < 0.72 ? 'rock' : 'comet';
        const h = {
          kind: 'hazard', type, x: rand(35, VW - 35), y: -55,
          vx: rand(-42, 42), vy: rand(155, 210) + stage * 17,
          radius: type === 'rock' ? rand(16, 27) : rand(19, 25),
          rot: rand(0, TAU), spin: rand(-2.8, 2.8), age: 0,
          color: type === 'rock' ? '#827d98' : '#ff835f', wobble: rand(0, TAU)
        };
        objects.push(h);
        return h;
      }

      function makePowerup() {
        const types = ['shield', 'magnet', 'slowmo', 'cargo'];
        const type = pick(types);
        const colors = { shield: '#5cf1ff', magnet: '#fa73d7', slowmo: '#bba3ff', cargo: '#ffd66a' };
        powerups.push({ kind: 'power', type, x: rand(45, VW - 45), y: -36, vx: rand(-12, 12), vy: 145 + stage * 8, radius: 18, rot: 0, age: 0, color: colors[type] });
      }

      function addStageSchedule() {
        schedule = [];
        const count = Math.min(5 + stage, 11);
        const base = 1.35 - Math.min(0.48, stage * 0.045);
        for (let i = 0; i < count; i += 1) {
          schedule.push({ at: i * base + rand(0, 0.25), lane: rand(42, VW - 42), gold: Math.random() < 0.13 });
        }
      }

      function addScore(amount, x, y, reason) {
        const value = Math.max(0, Math.round(amount * multiplier * (feverActive > 0 ? 2 : 1)));
        score += value;
        if (x !== undefined) addFloat('+' + value + (reason ? ' ' + reason : ''), x, y, feverActive > 0 ? '#ffe783' : '#efffff', value >= 200 ? 25 : 21);
        scorePopClock = 0.24;
        return value;
      }

      function updateCombo(success) {
        if (success) {
          combo += 1;
          const old = multiplier;
          multiplier = clamp(1 + Math.floor(Math.max(0, combo - 1) / 3), 1, 5);
          fever = Math.min(100, fever + 13 + Math.min(combo, 8));
          if (multiplier > old) {
            message = '콤보 배수 ×' + multiplier + '!';
            messageTimer = 1.05;
            sound('combo');
            shake = Math.max(shake, 4 + multiplier);
            addFx('combo', player.x, player.y, 12, '#ffe783');
          }
          if (fever >= 100 && feverActive <= 0) startFever();
        } else {
          combo = 0;
          multiplier = 1;
          fever = Math.max(0, fever - 20);
        }
      }

      function startFever() {
        fever = 0;
        feverActive = 7.5;
        message = '별빛 피버 타임! 점수 2배';
        messageTimer = 2.3;
        flash = 0.5;
        shake = Math.max(shake, 7);
        sound('fever');
        addBurst(player.x, player.y, '#ffe783', 42, 240);
        addRing(player.x, player.y, '#ffe783', 165);
        addFx('fever', player.x, player.y, 35, '#ffe783');
        announce('피버 타임! 점수가 두 배입니다.');
      }

      function activatePower(type, x, y) {
        const info = {
          shield: ['실드', '#5cf1ff'],
          magnet: ['자석', '#fa73d7'],
          slowmo: ['시간 감속', '#bba3ff'],
          cargo: ['특급 배송', '#ffd66a']
        }[type];
        if (type === 'shield') shield = Math.max(shield, 8);
        if (type === 'magnet') magnet = Math.max(magnet, 9);
        if (type === 'slowmo') slowmo = Math.max(slowmo, 6);
        if (type === 'cargo') cargoBonus = Math.max(cargoBonus, 10);
        sound('pickup');
        addBurst(x, y, info[1], 22, 160);
        addRing(x, y, info[1], 85);
        addFloat(info[0] + '!', x, y - 12, info[1], 24);
        addScore(25, x, y + 22, '파워업');
        addFx('powerup', x, y, 18, info[1]);
        announce(info[0] + ' 파워업 획득');
      }

      function collectParcel(item) {
        const base = item.worth + (cargoBonus > 0 ? 100 : 0);
        const gained = addScore(base, item.x, item.y - 12, '배달');
        deliveries += 1;
        stageDeliveries += 1;
        player.cargo = Math.min(5, player.cargo + 1);
        updateCombo(true);
        addBurst(item.x, item.y, item.color, item.gold ? 24 : 16, 155);
        addRing(item.x, item.y, item.color, item.gold ? 75 : 55);
        sound('hit');
        addFx('delivery', item.x, item.y, 15, item.color);
        if (item.gold) {
          addFloat('완벽 배송!', item.x, item.y - 38, '#ffe783', 20);
          fever = Math.min(100, fever + 18);
        }
        shake = Math.max(shake, item.gold ? 4 : 2.2);
        flash = Math.max(flash, item.gold ? 0.18 : 0.08);
        if (gained > 0 && deliveries % 4 === 0) player.cargo = 0;
        checkStageClear();
      }

      function takeDamage(x, y) {
        if (invulnerable > 0) return;
        if (shield > 0) {
          shield = 0;
          invulnerable = 1.1;
          sound('hit');
          addBurst(x, y, '#5cf1ff', 28, 190);
          addRing(x, y, '#5cf1ff', 105);
          addFloat('실드 방어!', x, y - 20, '#5cf1ff', 23);
          shake = Math.max(shake, 5);
          addFx('shield', x, y, 24, '#5cf1ff');
          return;
        }
        lives -= 1;
        misses += 1;
        invulnerable = 1.55;
        updateCombo(false);
        sound('hit');
        addBurst(x, y, '#ff7089', 34, 220);
        addRing(x, y, '#ff7089', 105);
        addFloat('충돌! -1 생명', x, y - 20, '#ff9ba9', 24);
        shake = Math.max(shake, 10);
        flash = 0.46;
        addFx('hit', x, y, 28, '#ff7089');
        player.x = clamp(player.x + (player.x < VW / 2 ? 24 : -24), 27, VW - 27);
        announce('충돌했습니다. 남은 생명 ' + lives + '개');
        if (lives <= 0) endRun();
      }

      function checkStageClear() {
        if (stageDeliveries >= 8 + (stage - 1) * 2) {
          stage += 1;
          stageDeliveries = 0;
          lives = Math.min(5, lives + 1);
          score += 250 * multiplier;
          stageBanner = 2.6;
          message = '스테이지 ' + stage + ' 출발! +250 보너스';
          messageTimer = 2.2;
          sound('clear');
          addBurst(VW / 2, VH * 0.42, '#ffe783', 54, 245);
          addRing(VW / 2, VH * 0.42, '#ffe783', 210);
          addFloat('+250 스테이지 보너스', VW / 2, VH * 0.39, '#ffe783', 26);
          addFx('clear', VW / 2, VH * 0.42, 40, '#ffe783');
          addStageSchedule();
          announce('스테이지 ' + stage + ' 클리어. 생명 하나를 보충했습니다.');
        }
      }

      function endRun() {
        if (hasEnded) return;
        hasEnded = true;
        state = 'over';
        sound('end');
        updateButtons();
        const coins = Math.min(40, Math.max(1, Math.floor(score / 120)));
        totalCoinAward = coins;
        try { if (api.addCoins) api.addCoins(coins, '혜성 택배단 ' + score + '점'); } catch (err) {}
        if (score > bestScore) {
          bestScore = score;
          try { if (api.setBest) api.setBest(score); } catch (err) {}
        }
        addBurst(player.x, player.y, '#ff8aa5', 45, 235);
        addRing(player.x, player.y, '#ff8aa5', 150);
        addFx('gameover', player.x, player.y, 38, '#ff8aa5');
        announce('게임 종료. 점수 ' + score + '점, 코인 ' + coins + '개 획득. 다시하기를 선택하세요.');
      }

      function missParcel(item) {
        if (item.kind !== 'parcel') return;
        misses += 1;
        updateCombo(false);
        addFloat('놓침', item.x, VH - 70, '#97a2bc', 17);
        if (misses % 3 === 0) fever = Math.max(0, fever - 10);
      }

      function movePlayer(dt) {
        let dx = 0;
        let dy = 0;
        if (keys.ArrowLeft || keys.KeyA) dx -= 1;
        if (keys.ArrowRight || keys.KeyD) dx += 1;
        if (keys.ArrowUp || keys.KeyW) dy -= 1;
        if (keys.ArrowDown || keys.KeyS) dy += 1;
        if (dx || dy) {
          const mag = Math.hypot(dx, dy) || 1;
          player.targetX = player.x + (dx / mag) * 320;
          player.targetY = player.y + (dy / mag) * 320;
        }
        const speed = pointerDown ? 12 : 8.5;
        player.targetX = clamp(player.targetX, 29, VW - 29);
        player.targetY = clamp(player.targetY, 300, VH - 92);
        const ease = 1 - Math.exp(-speed * dt);
        player.vx = (player.targetX - player.x) * speed;
        player.vy = (player.targetY - player.y) * speed;
        player.x += (player.targetX - player.x) * ease;
        player.y += (player.targetY - player.y) * ease;
        player.tilt += (clamp(player.vx / 520, -0.45, 0.45) - player.tilt) * Math.min(1, dt * 8);
        player.flame += dt * 19;
      }

      function updateObjects(dt, worldScale) {
        const flow = worldScale === undefined ? 1 : worldScale;
        for (let i = objects.length - 1; i >= 0; i -= 1) {
          const o = objects[i];
          o.age += dt;
          o.y += o.vy * dt * flow;
          o.x += (o.vx + Math.sin(o.age * 2.1 + o.wobble) * 9) * dt * flow;
          o.rot += (o.spin || 0) * dt;
          if (o.x < 22 || o.x > VW - 22) o.vx *= -1;
          const magnetRange = magnet > 0 && o.kind === 'parcel' ? 170 : 0;
          if (magnetRange > 0 && dist2(o.x, o.y, player.x, player.y) < magnetRange * magnetRange) {
            const dx = player.x - o.x;
            const dy = player.y - o.y;
            const d = Math.hypot(dx, dy) || 1;
            o.x += (dx / d) * 250 * dt;
            o.y += (dy / d) * 250 * dt;
            addSpark(o.x, o.y, '#fa73d7', 1);
          }
          const hitRadius = player.radius + o.radius;
          if (dist2(player.x, player.y, o.x, o.y) < hitRadius * hitRadius) {
            objects.splice(i, 1);
            if (o.kind === 'parcel') collectParcel(o);
            else if (o.kind === 'hazard') takeDamage(o.x, o.y);
            continue;
          }
          if (o.y > VH + 65) {
            objects.splice(i, 1);
            if (o.kind === 'parcel') missParcel(o);
          }
        }
        for (let j = powerups.length - 1; j >= 0; j -= 1) {
          const p = powerups[j];
          p.age += dt;
          p.y += p.vy * dt * flow;
          p.x += p.vx * dt + Math.sin(p.age * 3) * 12 * dt;
          p.rot += dt * 1.8;
          if (dist2(player.x, player.y, p.x, p.y) < (player.radius + p.radius) ** 2) {
            powerups.splice(j, 1);
            activatePower(p.type, p.x, p.y);
          } else if (p.y > VH + 45) {
            powerups.splice(j, 1);
          }
        }
      }

      function updateParticles(dt) {
        for (let i = particles.length - 1; i >= 0; i -= 1) {
          const p = particles[i];
          p.life -= dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= Math.pow(p.drag, dt * 60);
          p.vy *= Math.pow(p.drag, dt * 60);
          p.vy += 28 * dt;
          if (p.life <= 0) particles.splice(i, 1);
        }
        for (let i = floaters.length - 1; i >= 0; i -= 1) {
          const f = floaters[i];
          f.life -= dt;
          f.y += f.vy * dt;
          f.scale += (1 - f.scale) * Math.min(1, dt * 9);
          if (f.life <= 0) floaters.splice(i, 1);
        }
        for (let i = rings.length - 1; i >= 0; i -= 1) {
          const r = rings[i];
          r.life -= dt;
          r.r += (r.max - r.r) * Math.min(1, dt * 8);
          if (r.life <= 0) rings.splice(i, 1);
        }
      }

      function updateEnvironment(dt) {
        for (const s of stars) {
          s.y += (24 + s.z * 37) * dt * (feverActive > 0 ? 2.3 : 1);
          if (s.y > VH + 4) { s.y = -4; s.x = rand(0, VW); }
          s.phase += dt * (1 + s.z);
        }
        for (const c of clouds) {
          c.y += 8 * dt;
          c.x += Math.sin(gameClock * 0.25 + c.hue) * 3 * dt;
          if (c.y > VH + c.r) c.y = -c.r;
        }
        for (const t of trails) {
          t.life -= dt;
          t.x += t.vx * dt;
          t.y += t.vy * dt;
        }
        trails = trails.filter((t) => t.life > 0);
        shake = Math.max(0, shake - dt * 22);
        flash = Math.max(0, flash - dt * 1.65);
        scorePopClock = Math.max(0, scorePopClock - dt);
        messageTimer = Math.max(0, messageTimer - dt);
        stageBanner = Math.max(0, stageBanner - dt);
        invulnerable = Math.max(0, invulnerable - dt);
        shield = Math.max(0, shield - dt);
        magnet = Math.max(0, magnet - dt);
        slowmo = Math.max(0, slowmo - dt);
        cargoBonus = Math.max(0, cargoBonus - dt);
        feverActive = Math.max(0, feverActive - dt);
      }

      function spawnLogic(dt) {
        spawnClock -= dt;
        hazardClock -= dt;
        powerClock -= dt;
        if (spawnClock <= 0) {
          const gap = Math.max(0.42, 1.35 - stage * 0.075);
          spawnClock = gap * rand(0.72, 1.28);
          makeParcel();
          if (Math.random() < Math.min(0.34, stage * 0.035)) makeParcel(rand(45, VW - 45));
        }
        if (hazardClock <= 0) {
          hazardClock = Math.max(0.75, 2.7 - stage * 0.16) * rand(0.82, 1.22);
          makeHazard();
        }
        if (powerClock <= 0) {
          powerClock = rand(12, 18);
          makePowerup();
        }
      }

      function update(dt) {
        if (state !== 'playing') return;
        const step = Math.min(0.033, dt);
        elapsed += step;
        gameClock += step;
        const flow = slowmo > 0 ? 0.48 : 1;
        updateEnvironment(step);
        movePlayer(step);
        spawnLogic(step);
        updateObjects(step, flow);
        updateParticles(step);
        if (feverActive > 0) {
          if (Math.random() < 0.72) addSpark(rand(0, VW), VH + 3, '#ffe783', 1);
        }
        if (Math.random() < 0.65) {
          trails.push({ x: player.x + rand(-5, 5), y: player.y + 22, vx: rand(-15, 15), vy: rand(50, 100), life: rand(0.13, 0.28), max: 0.28, color: feverActive > 0 ? '#ffe783' : '#65dcff', size: rand(2, 5) });
        }
        perfFrames += 1;
        perfSecond += step;
        if (perfSecond >= 1) {
          displayedFps = perfFrames;
          perfFrames = 0;
          perfSecond = 0;
        }
        if (state === 'playing' && elapsed > 110) endRun();
      }

      function drawBackground() {
        const grad = ctx.createLinearGradient(0, 0, VW, VH);
        grad.addColorStop(0, '#0d1530');
        grad.addColorStop(0.48, '#101027');
        grad.addColorStop(1, '#160d2a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, VW, VH);
        for (const c of clouds) {
          ctx.save();
          ctx.globalAlpha = c.a;
          ctx.fillStyle = 'hsl(' + c.hue + ',75%,65%)';
          ctx.shadowColor = ctx.fillStyle;
          ctx.shadowBlur = c.r * 0.75;
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.r, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        ctx.save();
        for (const s of stars) {
          const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(s.phase));
          ctx.globalAlpha = twinkle;
          ctx.fillStyle = feverActive > 0 ? '#fff2a8' : '#e6f2ff';
          ctx.fillRect(s.x, s.y, s.size, s.size * (1 + s.z * 0.4));
        }
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = 'rgba(117,154,220,.08)';
        ctx.lineWidth = 1;
        for (let y = 115; y < VH; y += 108) {
          ctx.beginPath();
          ctx.moveTo(20, y);
          ctx.lineTo(VW - 20, y);
          ctx.stroke();
        }
        ctx.restore();
        if (feverActive > 0) {
          const pulse = 0.16 + 0.08 * Math.sin(gameClock * 11);
          ctx.strokeStyle = 'rgba(255,224,126,' + pulse + ')';
          ctx.lineWidth = 8;
          ctx.strokeRect(5, 5, VW - 10, VH - 10);
        }
      }

      function drawParcel(o) {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.rotate(o.rot);
        ctx.shadowColor = o.color;
        ctx.shadowBlur = o.gold ? 22 : 12;
        const size = o.gold ? 22 : 19;
        ctx.fillStyle = o.color;
        rounded(ctx, -size / 2, -size / 2, size, size, 5);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(15,20,45,.72)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-size / 2 + 3, 0);
        ctx.lineTo(size / 2 - 3, 0);
        ctx.moveTo(0, -size / 2 + 3);
        ctx.lineTo(0, size / 2 - 3);
        ctx.stroke();
        if (o.gold) {
          ctx.fillStyle = '#fff8cf';
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      function drawHazard(o) {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.rotate(o.rot);
        ctx.shadowColor = o.color;
        ctx.shadowBlur = o.type === 'comet' ? 16 : 7;
        if (o.type === 'comet') {
          const tail = ctx.createLinearGradient(0, -o.radius * 2.1, 0, 0);
          tail.addColorStop(0, 'rgba(255,110,75,0)');
          tail.addColorStop(1, 'rgba(255,135,86,.72)');
          ctx.fillStyle = tail;
          ctx.beginPath();
          ctx.moveTo(-8, 1);
          ctx.lineTo(0, -o.radius * 2.4);
          ctx.lineTo(8, 1);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = o.color;
        ctx.beginPath();
        const points = 9;
        for (let i = 0; i < points; i += 1) {
          const a = (i / points) * TAU;
          const r = o.radius * (0.78 + 0.22 * Math.sin(i * 13.7 + o.age));
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,.18)';
        ctx.beginPath();
        ctx.arc(-o.radius * 0.27, -o.radius * 0.22, o.radius * 0.19, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      function drawPowerup(p) {
        const icons = { shield: '◇', magnet: '✦', slowmo: '◷', cargo: '★' };
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 19;
        ctx.fillStyle = 'rgba(13,20,44,.9)';
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = p.color;
        ctx.font = 'bold 19px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(icons[p.type], 0, 1);
        ctx.restore();
      }

      function drawPlayer() {
        const blink = invulnerable > 0 && Math.floor(gameClock * 18) % 2 === 0;
        if (blink) return;
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.rotate(player.tilt);
        const flameLen = 15 + Math.sin(player.flame) * 6;
        const flameGrad = ctx.createLinearGradient(0, 12, 0, 12 + flameLen);
        flameGrad.addColorStop(0, feverActive > 0 ? '#fff6a8' : '#a4f8ff');
        flameGrad.addColorStop(1, 'rgba(82,120,255,0)');
        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(-7, 11);
        ctx.lineTo(0, 12 + flameLen);
        ctx.lineTo(7, 11);
        ctx.closePath();
        ctx.fill();
        ctx.shadowColor = feverActive > 0 ? '#ffe783' : '#4eeaff';
        ctx.shadowBlur = shield > 0 ? 27 : 17;
        ctx.fillStyle = '#d7fbff';
        ctx.beginPath();
        ctx.moveTo(0, -25);
        ctx.quadraticCurveTo(7, -11, 18, 11);
        ctx.lineTo(6, 7);
        ctx.lineTo(0, 14);
        ctx.lineTo(-6, 7);
        ctx.lineTo(-18, 11);
        ctx.quadraticCurveTo(-7, -11, 0, -25);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#52a9ff';
        ctx.beginPath();
        ctx.ellipse(0, -4, 5.5, 8, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(-1.5, -6, 1.6, 0, TAU);
        ctx.fill();
        if (shield > 0) {
          ctx.strokeStyle = 'rgba(92,241,255,' + (0.55 + 0.25 * Math.sin(gameClock * 10)) + ')';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(0, 0, 31, 39, 0, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
      }

      function drawParticles() {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const p of particles) {
          const alpha = clamp(p.life / p.max, 0, 1);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = p.glow;
          if (p.shape === 'diamond') {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(gameClock * 5);
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
            ctx.restore();
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.45 + alpha * 0.55), 0, TAU);
            ctx.fill();
          }
        }
        for (const t of trails) {
          ctx.globalAlpha = clamp(t.life / t.max, 0, 1) * 0.7;
          ctx.fillStyle = t.color;
          ctx.shadowColor = t.color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(t.x, t.y, t.size, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        ctx.save();
        for (const r of rings) {
          ctx.globalAlpha = clamp(r.life / r.maxLife, 0, 1);
          ctx.strokeStyle = r.color;
          ctx.lineWidth = r.width * clamp(r.life / r.maxLife, 0.25, 1);
          ctx.shadowColor = r.color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.r, 0, TAU);
          ctx.stroke();
        }
        ctx.restore();
      }

      function drawFloaters() {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const f of floaters) {
          const alpha = clamp(f.life / f.max, 0, 1);
          ctx.globalAlpha = alpha;
          ctx.translate(f.x, f.y);
          ctx.scale(f.scale, f.scale);
          ctx.font = '900 ' + f.size + 'px system-ui,-apple-system,sans-serif';
          ctx.lineWidth = 4;
          ctx.strokeStyle = 'rgba(8,11,28,.72)';
          ctx.strokeText(f.text, 0, 0);
          ctx.fillStyle = f.color;
          ctx.shadowColor = f.color;
          ctx.shadowBlur = 12;
          ctx.fillText(f.text, 0, 0);
          ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
          ctx.translate(0, 0);
        }
        ctx.restore();
      }

      function drawPill(x, y, w, label, value, color) {
        ctx.save();
        ctx.fillStyle = 'rgba(12,18,39,.76)';
        ctx.strokeStyle = 'rgba(148,177,239,.2)';
        ctx.lineWidth = 1;
        rounded(ctx, x, y, w, 48, 15);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(208,222,255,.66)';
        ctx.font = '700 10px system-ui';
        ctx.textAlign = 'left';
        ctx.fillText(label.toUpperCase(), x + 12, y + 16);
        ctx.fillStyle = color || '#f5fbff';
        ctx.font = '900 19px system-ui';
        ctx.fillText(String(value), x + 12, y + 38);
        ctx.restore();
      }

      function drawHud() {
        ctx.save();
        ctx.fillStyle = 'rgba(8,12,29,.76)';
        rounded(ctx, 14, 14, VW - 28, 91, 20);
        ctx.fill();
        ctx.strokeStyle = 'rgba(146,182,242,.18)';
        ctx.lineWidth = 1;
        rounded(ctx, 14, 14, VW - 28, 91, 20);
        ctx.stroke();
        ctx.fillStyle = '#eff9ff';
        ctx.font = '900 17px system-ui';
        ctx.textAlign = 'left';
        ctx.fillText('☄️ 혜성 택배단', 29, 41);
        ctx.font = '700 12px system-ui';
        ctx.fillStyle = '#a9bddf';
        ctx.fillText('STAGE ' + String(stage).padStart(2, '0') + '  ·  배송 ' + stageDeliveries + '/' + (8 + (stage - 1) * 2), 29, 65);
        ctx.fillStyle = '#ffe783';
        ctx.font = '900 27px system-ui';
        ctx.textAlign = 'right';
        ctx.fillText(score.toLocaleString(), VW - 29, 46);
        ctx.fillStyle = '#91a5ca';
        ctx.font = '700 11px system-ui';
        ctx.fillText('BEST ' + Math.max(bestScore, score).toLocaleString(), VW - 29, 67);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ff8fa8';
        ctx.font = '18px system-ui';
        ctx.fillText('♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, 5 - lives)), 29, 91);
        ctx.fillStyle = multiplier > 1 ? '#ffe783' : '#d7e9ff';
        ctx.font = '900 13px system-ui';
        ctx.textAlign = 'right';
        ctx.fillText('COMBO ' + combo + '   ×' + multiplier, VW - 29, 91);
        const barX = 164;
        const barY = 78;
        const barW = 138;
        ctx.fillStyle = 'rgba(255,255,255,.1)';
        rounded(ctx, barX, barY, barW, 7, 4);
        ctx.fill();
        const fill = feverActive > 0 ? (feverActive / 7.5) : (fever / 100);
        ctx.fillStyle = feverActive > 0 ? '#ffe783' : '#71eaff';
        rounded(ctx, barX, barY, Math.max(4, barW * fill), 7, 4);
        ctx.fill();
        ctx.fillStyle = feverActive > 0 ? '#ffe783' : '#a9bddf';
        ctx.font = '700 9px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(feverActive > 0 ? 'FEVER ' + feverActive.toFixed(1) + 's' : 'FEVER', barX + barW / 2, 97);
        drawActivePowers();
        ctx.restore();
      }

      function drawActivePowers() {
        const active = [];
        if (shield > 0) active.push(['실드', shield, '#5cf1ff']);
        if (magnet > 0) active.push(['자석', magnet, '#fa73d7']);
        if (slowmo > 0) active.push(['감속', slowmo, '#bba3ff']);
        if (cargoBonus > 0) active.push(['특급', cargoBonus, '#ffd66a']);
        let x = 20;
        const y = 119;
        for (const item of active) {
          ctx.fillStyle = 'rgba(10,15,35,.78)';
          ctx.strokeStyle = item[2];
          ctx.lineWidth = 1.3;
          rounded(ctx, x, y, 77, 27, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = item[2];
          ctx.font = '800 11px system-ui';
          ctx.textAlign = 'center';
          ctx.fillText(item[0] + ' ' + item[1].toFixed(0) + 's', x + 38.5, y + 18);
          x += 84;
        }
      }

      function drawBottomHint() {
        if (state !== 'playing') return;
        ctx.save();
        ctx.globalAlpha = 0.64;
        ctx.fillStyle = 'rgba(7,10,24,.64)';
        rounded(ctx, 67, VH - 53, VW - 134, 31, 15);
        ctx.fill();
        ctx.fillStyle = '#d3e6ff';
        ctx.font = '600 12px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('드래그 또는 방향키 · 택배를 받고 운석은 피하세요', VW / 2, VH - 33);
        ctx.restore();
      }

      function drawMessage() {
        if (messageTimer <= 0 || !message) return;
        ctx.save();
        const alpha = Math.min(1, messageTimer * 2);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(9,14,31,.86)';
        rounded(ctx, 37, 153, VW - 74, 42, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(124,247,255,.5)';
        ctx.lineWidth = 1;
        rounded(ctx, 37, 153, VW - 74, 42, 16);
        ctx.stroke();
        ctx.fillStyle = '#f4fbff';
        ctx.font = '800 15px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(message, VW / 2, 174);
        ctx.restore();
      }

      function drawStageBanner() {
        if (stageBanner <= 0 || state !== 'playing') return;
        const alpha = Math.min(1, stageBanner * 1.7);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(8,12,30,.88)';
        rounded(ctx, 57, 355, VW - 114, 110, 26);
        ctx.fill();
        ctx.strokeStyle = '#ffe783';
        ctx.lineWidth = 2;
        rounded(ctx, 57, 355, VW - 114, 110, 26);
        ctx.stroke();
        ctx.fillStyle = '#ffe783';
        ctx.font = '900 13px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('DELIVERY ROUTE', VW / 2, 388);
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 32px system-ui';
        ctx.fillText('STAGE ' + stage, VW / 2, 429);
        ctx.fillStyle = '#bdc8df';
        ctx.font = '600 12px system-ui';
        ctx.fillText('별빛 배송이 시작됩니다', VW / 2, 450);
        ctx.restore();
      }

      function addButton(id, label, x, y, w, h, accent) {
        uiButtons.push({ id, label, x, y, w, h, accent: accent || '#7cf7ff' });
      }

      function rebuildButtons() {
        uiButtons = [];
        if (state === 'title') {
          addButton('start', '출발하기', 92, 505, 296, 66, '#7cf7ff');
          addButton('help', '조작 방법', 119, 587, 242, 47, '#b19aff');
        } else if (state === 'over') {
          addButton('restart', '다시하기', 80, 594, 320, 66, '#7cf7ff');
          addButton('back', '게임랜드로', 120, 674, 240, 48, '#b19aff');
        } else if (state === 'paused') {
          addButton('resume', '계속하기', 92, 505, 296, 62, '#7cf7ff');
          addButton('quit', '그만하기', 120, 582, 240, 48, '#ff9ba9');
        } else if (state === 'help') {
          addButton('helpback', '돌아가기', 114, 690, 252, 54, '#7cf7ff');
        }
      }

      function updateButtons() {
        rebuildButtons();
        panel.innerHTML = '';
        for (const b of uiButtons) {
          const el = document.createElement('button');
          el.type = 'button';
          el.textContent = b.label;
          el.dataset.gameAction = b.id;
          el.setAttribute('aria-label', b.label);
          el.style.cssText = 'position:absolute;pointer-events:auto;left:' + (b.x / VW * 100) + '%;top:' + (b.y / VH * 100) + '%;width:' + (b.w / VW * 100) + '%;height:' + (b.h / VH * 100) + '%;border:1px solid ' + b.accent + ';border-radius:18px;background:linear-gradient(135deg,rgba(24,38,70,.96),rgba(28,25,61,.96));color:#f5fbff;font:800 16px system-ui;letter-spacing:.02em;box-shadow:0 0 22px ' + b.accent + '44;cursor:pointer;touch-action:manipulation;';
          el.addEventListener('click', onButtonClick);
          panel.appendChild(el);
        }
      }

      function drawButtonShapes() {
        for (const b of uiButtons) {
          ctx.save();
          ctx.fillStyle = 'rgba(20,31,60,.52)';
          ctx.strokeStyle = b.accent;
          ctx.lineWidth = 1.4;
          rounded(ctx, b.x, b.y, b.w, b.h, 17);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      function drawTitle() {
        ctx.save();
        const pulse = 1 + Math.sin(gameClock * 2.4) * 0.035;
        ctx.textAlign = 'center';
        ctx.shadowColor = '#71eaff';
        ctx.shadowBlur = 25;
        ctx.font = '900 46px system-ui';
        ctx.fillStyle = '#e8fdff';
        ctx.fillText('혜성 택배단', VW / 2, 285);
        ctx.shadowBlur = 0;
        ctx.font = '700 15px system-ui';
        ctx.fillStyle = '#a8c4e8';
        ctx.fillText('COMET COURIER · STAR DELIVERY SERVICE', VW / 2, 318);
        ctx.save();
        ctx.translate(VW / 2, 410);
        ctx.scale(pulse, pulse);
        ctx.shadowColor = '#5cecff';
        ctx.shadowBlur = 28;
        ctx.fillStyle = '#d8fbff';
        ctx.beginPath();
        ctx.moveTo(0, -62);
        ctx.lineTo(39, 33);
        ctx.lineTo(0, 16);
        ctx.lineTo(-39, 33);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#538bff';
        ctx.beginPath();
        ctx.ellipse(0, -8, 10, 15, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#c5d7f2';
        ctx.font = '600 15px system-ui';
        ctx.fillText('별빛 택배를 모으고 운석을 피하세요', VW / 2, 480);
        ctx.fillStyle = '#7f91b5';
        ctx.font = '700 12px system-ui';
        ctx.fillText('BEST  ' + bestScore.toLocaleString() + '점', VW / 2, 737);
        ctx.restore();
        drawButtonShapes();
      }

      function drawHelp() {
        ctx.save();
        ctx.fillStyle = 'rgba(8,12,29,.88)';
        rounded(ctx, 34, 225, VW - 68, 405, 24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(124,247,255,.45)';
        ctx.lineWidth = 1.4;
        rounded(ctx, 34, 225, VW - 68, 405, 24);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f3fbff';
        ctx.font = '900 25px system-ui';
        ctx.fillText('조작 안내', VW / 2, 271);
        const lines = [
          ['📦 택배 상자', '받으면 점수와 콤보가 올라가요'],
          ['☄️ 운석·혜성', '부딪히면 생명 하나를 잃어요'],
          ['✦ 콤보 배수', '연속 배송으로 ×2부터 ×5까지'],
          ['⚡ 피버 타임', '게이지가 차면 7.5초 동안 점수 2배'],
          ['◇ 실드', '다음 충돌 한 번을 막아 줘요'],
          ['✧ 자석', '주변 택배를 끌어당겨요'],
          ['◷ 감속 / ★ 특급', '시간 감속 / 배송 점수 보너스'],
          ['⌨️ / 👆', '방향키·WASD 또는 화면 드래그']
        ];
        let yy = 320;
        for (const row of lines) {
          ctx.textAlign = 'left';
          ctx.fillStyle = '#ffe783';
          ctx.font = '800 14px system-ui';
          ctx.fillText(row[0], 64, yy);
          ctx.fillStyle = '#cfdbf2';
          ctx.font = '600 12px system-ui';
          ctx.fillText(row[1], 64, yy + 21);
          yy += 43;
        }
        ctx.restore();
        drawButtonShapes();
      }

      function drawGameOver() {
        ctx.save();
        ctx.fillStyle = 'rgba(5,8,20,.78)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.fillStyle = 'rgba(14,20,43,.96)';
        rounded(ctx, 34, 205, VW - 68, 378, 27);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,139,168,.65)';
        ctx.lineWidth = 1.5;
        rounded(ctx, 34, 205, VW - 68, 378, 27);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff9eb3';
        ctx.font = '900 13px system-ui';
        ctx.fillText('DELIVERY RUN COMPLETE', VW / 2, 250);
        ctx.fillStyle = '#f7fbff';
        ctx.font = '900 34px system-ui';
        ctx.fillText('운행 종료', VW / 2, 303);
        ctx.fillStyle = '#ffe783';
        ctx.font = '900 46px system-ui';
        ctx.fillText(score.toLocaleString(), VW / 2, 378);
        ctx.fillStyle = '#9fb1d3';
        ctx.font = '700 13px system-ui';
        ctx.fillText('POINTS', VW / 2, 402);
        const cols = [
          ['배달', deliveries + '회'],
          ['최고 콤보', combo + ''],
          ['도달 스테이지', stage + ''],
          ['획득 코인', '🪙 ' + totalCoinAward]
        ];
        for (let i = 0; i < cols.length; i += 1) {
          const x = 94 + (i % 2) * 145;
          const y = 452 + Math.floor(i / 2) * 59;
          ctx.fillStyle = '#879abd';
          ctx.font = '700 11px system-ui';
          ctx.fillText(cols[i][0], x, y);
          ctx.fillStyle = '#f3f7ff';
          ctx.font = '900 18px system-ui';
          ctx.fillText(cols[i][1], x, y + 25);
        }
        if (score >= bestScore && score > scoreAtStart) {
          ctx.fillStyle = '#ffe783';
          ctx.font = '800 12px system-ui';
          ctx.fillText('NEW BEST!', VW / 2, 558);
        }
        ctx.restore();
        drawButtonShapes();
      }

      function drawPaused() {
        ctx.save();
        ctx.fillStyle = 'rgba(6,9,22,.72)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f5fbff';
        ctx.font = '900 34px system-ui';
        ctx.fillText('잠시 정지', VW / 2, 405);
        ctx.fillStyle = '#afc1e1';
        ctx.font = '600 14px system-ui';
        ctx.fillText('화면을 탭하거나 P 키를 눌러 계속하세요', VW / 2, 438);
        ctx.restore();
        drawButtonShapes();
      }

      function draw() {
        if (destroyed || !ctx) return;
        fitCanvas();
        gameClock += state === 'playing' ? 0 : 1 / 60;
        drawBackground();
        const offset = shake > 0 && state === 'playing' ? rand(-shake, shake) : 0;
        ctx.save();
        ctx.translate(offset, offset * 0.6);
        for (const o of objects) {
          if (o.kind === 'parcel') drawParcel(o); else drawHazard(o);
        }
        for (const p of powerups) drawPowerup(p);
        if (state === 'playing' || state === 'paused') drawPlayer();
        drawParticles();
        drawFloaters();
        ctx.restore();
        if (state === 'playing' || state === 'paused' || state === 'over') drawHud();
        drawMessage();
        drawStageBanner();
        drawBottomHint();
        if (state === 'title') drawTitle();
        else if (state === 'help') drawHelp();
        else if (state === 'over') drawGameOver();
        else if (state === 'paused') drawPaused();
        if (flash > 0) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.32, flash * 0.45);
          ctx.fillStyle = feverActive > 0 ? '#ffe783' : '#ff7893';
          ctx.fillRect(0, 0, VW, VH);
          ctx.restore();
        }
        if (state === 'playing') drawPauseButton();
      }

      function drawPauseButton() {
        ctx.save();
        ctx.fillStyle = 'rgba(11,17,39,.68)';
        ctx.strokeStyle = 'rgba(215,232,255,.35)';
        ctx.lineWidth = 1;
        rounded(ctx, VW - 60, 118, 42, 38, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#edf8ff';
        ctx.fillRect(VW - 47, 128, 4, 18);
        ctx.fillRect(VW - 37, 128, 4, 18);
        ctx.restore();
      }

      function actionAt(x, y) {
        if (state === 'playing' && x > VW - 72 && y > 108 && y < 170) {
          pause();
          return true;
        }
        for (const b of uiButtons) {
          if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
            performAction(b.id);
            return true;
          }
        }
        return false;
      }

      function performAction(id) {
        if (id === 'start' || id === 'restart') {
          scoreAtStart = bestScore;
          resetRun();
          canvas.focus({ preventScroll: true });
        } else if (id === 'help') {
          state = 'help';
          updateButtons();
        } else if (id === 'helpback') {
          resetToTitle();
        } else if (id === 'resume') {
          resume();
        } else if (id === 'quit') {
          state = 'over';
          endRun();
        } else if (id === 'back') {
          resetToTitle();
          try { if (api.back) api.back(); } catch (err) {}
        }
      }

      function onButtonClick(event) {
        event.preventDefault();
        event.stopPropagation();
        const id = event.currentTarget.dataset.gameAction;
        performAction(id);
      }

      function pause() {
        if (state !== 'playing') return;
        pausedFrom = state;
        state = 'paused';
        keys = Object.create(null);
        pointerDown = false;
        updateButtons();
        announce('게임을 일시 정지했습니다.');
      }

      function resume() {
        if (state !== 'paused') return;
        state = pausedFrom || 'playing';
        updateButtons();
        announce('게임을 계속합니다.');
      }

      function onPointerDown(event) {
        if (destroyed) return;
        const p = toVirtual(event.clientX, event.clientY);
        lastPointer = p;
        lastTouchAt = Date.now();
        if (actionAt(p.x, p.y)) {
          event.preventDefault();
          return;
        }
        if (state === 'title' || state === 'help' || state === 'over') return;
        if (state === 'paused') {
          resume();
          event.preventDefault();
          return;
        }
        if (state !== 'playing') return;
        pointerDown = true;
        pointerId = event.pointerId;
        dragTarget = p;
        player.targetX = clamp(p.x, 29, VW - 29);
        player.targetY = clamp(p.y, 300, VH - 92);
        try { canvas.setPointerCapture(event.pointerId); } catch (err) {}
        event.preventDefault();
      }

      function onPointerMove(event) {
        if (!pointerDown || event.pointerId !== pointerId) return;
        const p = toVirtual(event.clientX, event.clientY);
        dragTarget = p;
        player.targetX = clamp(p.x, 29, VW - 29);
        player.targetY = clamp(p.y, 300, VH - 92);
        event.preventDefault();
      }

      function onPointerUp(event) {
        if (event.pointerId !== pointerId) return;
        pointerDown = false;
        pointerId = null;
        dragTarget = null;
      }

      function isTypingTarget(target) {
        if (!target) return false;
        const tag = String(target.tagName || '').toLowerCase();
        return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
      }

      function onKeyDown(event) {
        if (destroyed || isTypingTarget(event.target)) return;
        const k = event.code || event.key;
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(k)) event.preventDefault();
        if (k === 'Escape' || k === 'KeyP') {
          if (state === 'playing') pause();
          else if (state === 'paused') resume();
          return;
        }
        if ((k === 'Enter' || k === 'Space') && (state === 'title' || state === 'over')) {
          performAction(state === 'title' ? 'start' : 'restart');
          return;
        }
        if (k === 'Enter' && state === 'help') {
          resetToTitle();
          return;
        }
        if (k === 'Tab' && uiButtons.length) {
          menuFocusIndex = (menuFocusIndex + (event.shiftKey ? -1 : 1) + uiButtons.length) % uiButtons.length;
          const btn = panel.querySelector('[data-game-action="' + uiButtons[menuFocusIndex].id + '"]');
          if (btn) btn.focus();
          return;
        }
        keys[k] = true;
      }

      function onKeyUp(event) {
        if (isTypingTarget(event.target)) return;
        keys[event.code || event.key] = false;
      }

      function onContextMenu(event) {
        if (event.target === canvas || wrapper.contains(event.target)) event.preventDefault();
      }

      function onVisibilityChange() {
        if (document.hidden && state === 'playing') pause();
      }

      function loop(now) {
        if (destroyed) return;
        raf = requestAnimationFrame(loop);
        if (!lastTime) lastTime = now;
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        frameAccumulator += dt;
        update(dt);
        draw();
      }

      function onWindowResize() {
        resize();
        if (typeof api.onResize === 'function') {
          try { api.onResize(); } catch (err) {}
        }
      }

      function onPointerCancel(event) {
        if (event.pointerId === pointerId) {
          pointerDown = false;
          pointerId = null;
          dragTarget = null;
        }
      }

      function onTouchStart(event) {
        if (Date.now() - lastTouchAt < 500) event.preventDefault();
      }

      function bindEvents() {
        canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
        canvas.addEventListener('pointermove', onPointerMove, { passive: false });
        canvas.addEventListener('pointerup', onPointerUp);
        canvas.addEventListener('pointercancel', onPointerCancel);
        canvas.addEventListener('contextmenu', onContextMenu);
        wrapper.addEventListener('touchstart', onTouchStart, { passive: false });
        rootKeyListener = onKeyDown;
        rootBlurListener = onKeyUp;
        host.addEventListener('keydown', rootKeyListener);
        host.addEventListener('keyup', rootBlurListener);
        window.addEventListener('blur', onWindowBlur);
        window.addEventListener('resize', onWindowResize);
        document.addEventListener('visibilitychange', onVisibilityChange);
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(onWindowResize);
          resizeObserver.observe(wrapper);
        }
      }

      function onWindowBlur() {
        keys = Object.create(null);
        pointerDown = false;
        if (state === 'playing') pause();
      }

      function cleanupEvents() {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerCancel);
        canvas.removeEventListener('contextmenu', onContextMenu);
        wrapper.removeEventListener('touchstart', onTouchStart);
        if (rootKeyListener) host.removeEventListener('keydown', rootKeyListener);
        if (rootBlurListener) host.removeEventListener('keyup', rootBlurListener);
        window.removeEventListener('blur', onWindowBlur);
        window.removeEventListener('resize', onWindowResize);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        if (resizeObserver) resizeObserver.disconnect();
        for (const btn of panel.querySelectorAll('button')) btn.removeEventListener('click', onButtonClick);
      }

      function drawTitleExtra() {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(141,175,225,.75)';
        ctx.font = '600 12px system-ui';
        ctx.fillText('연속 배송으로 콤보를 쌓고 피버를 발동하세요', VW / 2, 768);
        ctx.restore();
      }

      function renderFrame() {
        if (!destroyed) draw();
      }

      function updateSafeBest() {
        if (score > bestScore) {
          bestScore = score;
          try { if (api.setBest) api.setBest(score); } catch (err) {}
        }
      }

      function invokeBack() {
        try { if (api.back) api.back(); } catch (err) {}
      }

      function clearTransient() {
        objects.length = 0;
        particles.length = 0;
        floaters.length = 0;
        rings.length = 0;
        trails.length = 0;
        powerups.length = 0;
        schedule.length = 0;
        keys = Object.create(null);
        pointerDown = false;
        pointerId = null;
      }

      function drawStatusBadge() {
        if (state !== 'playing') return;
        ctx.save();
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(169,189,221,.45)';
        ctx.font = '600 9px system-ui';
        ctx.fillText(displayedFps + ' FPS', VW - 21, VH - 68);
        ctx.restore();
      }

      function start() {
        if (hasStarted && state === 'playing') return;
        scoreAtStart = bestScore;
        resetRun();
      }

      function createAmbientStars() {
        initStars();
        for (let i = 0; i < 4; i += 1) {
          trails.push({ x: rand(0, VW), y: rand(0, VH), vx: 0, vy: rand(12, 30), life: rand(0.5, 1.5), max: 1.5, color: '#a0caff', size: rand(1, 2) });
        }
      }

      function titleButtonFallback() {
        if (state !== 'title' || uiButtons.some((b) => b.id === 'start')) return;
        addButton('start', '출발하기', 92, 505, 296, 66, '#7cf7ff');
        updateButtons();
      }

      function onPointerLeave() {
        if (!pointerDown) return;
        pointerDown = false;
        pointerId = null;
      }

      function animateTitle(dt) {
        if (state !== 'title' && state !== 'help' && state !== 'over') return;
        for (const s of stars) {
          s.y += (12 + s.z * 18) * dt;
          if (s.y > VH) s.y = 0;
        }
        updateParticles(dt);
        if (Math.random() < dt * 3) {
          const x = rand(40, VW - 40);
          addSpark(x, rand(300, 490), '#7cf7ff', 1);
        }
      }

      function beforeDraw() {
        titleButtonFallback();
        drawStatusBadge();
      }

      function oldUpdateShim(dt) {
        animateTitle(dt);
        if (state === 'playing') update(dt);
      }

      // Root is the only owned DOM subtree; styles never alter document.body.
      function mount() {
        createAmbientStars();
        resize();
        updateButtons();
        bindEvents();
        announce('혜성 택배단. 시작 버튼을 눌러 출발하세요.');
        canvas.focus({ preventScroll: true });
        raf = requestAnimationFrame(loop);
      }

      mount();

      return {
        destroy: function () {
          if (destroyed) return;
          destroyed = true;
          cancelAnimationFrame(raf);
          cleanupEvents();
          clearTransient();
          if (audioContext) {
            try { audioContext.close(); } catch (err) {}
            audioContext = null;
          }
          while (host.firstChild) host.removeChild(host.firstChild);
        },
        pause: function () { pause(); },
        resize: function () { resize(); renderFrame(); },
        start: function () { start(); },
        __qa: {
          state: function () {
            return { state: state, score: score, stage: stage, lives: lives, combo: combo, deliveries: deliveries, multiplier: multiplier, fever: feverActive, ended: hasEnded, overlay: uiButtons.length > 0, best: bestScore };
          },
          start: function () { if (state !== 'playing') start(); },
          debug: function () { return { player: { x: Math.round(player.x), y: Math.round(player.y) }, objects: objects.length, powerups: powerups.length, elapsed: +elapsed.toFixed(1) }; },
          addScore: function (n) { addScore(n || 0, player.x, player.y - 40, 'QA'); },
          forceOver: function () { endRun(); },
          setLives: function (n) { lives = Math.max(0, n || 0); if (lives <= 0) endRun(); },
          layout: function () { resize(); renderFrame(); }
        },
        getState: function () {
          return { state, score, stage, lives, combo, multiplier, fever, deliveries, hasEnded, accessibilityText };
        }
      };
    }
  });
})();
