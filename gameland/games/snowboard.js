(function () {
  'use strict';

  const WIDTH = 480;
  const HEIGHT = 854;
  const HORIZON = 260;
  const RIDER_Y = 715;
  const COLORS = {
    cyan: '#00f0ff',
    pink: '#ff007f',
    yellow: '#ffe600',
    dark: '#070a1c',
    snow: '#e4fbff',
    ice: '#63deff',
    red: '#ff315f',
    blue: '#00caff'
  };
  const COURSES = [
    { name: '아이스 밸리', duration: 54, speed: 76, gate: 4.2, hazard: 4.9, ramp: 12, coins: 3.0, health: 4, sky: '#142963' },
    { name: '오로라 릿지', duration: 60, speed: 91, gate: 3.5, hazard: 3.8, ramp: 10, coins: 2.7, health: 3, sky: '#351352' },
    { name: '네온 크레바스', duration: 66, speed: 106, gate: 3.0, hazard: 3.0, ramp: 8, coins: 2.4, health: 3, sky: '#30134a' }
  ];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const choose = list => list[Math.floor(Math.random() * list.length)];
  const ease = t => t * t * (3 - 2 * t);
  const safeCall = (target, method, ...args) => {
    try {
      if (target && typeof target[method] === 'function') {
        return target[method](...args);
      }
    } catch (error) {
      // Host audio and score services are optional and must not break the game.
    }
    return undefined;
  };

  function gradient(ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [position, color] of stops) {
      g.addColorStop(position, color);
    }
    return g;
  }

  function polygon(ctx, points, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    points.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    });
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function glowLine(ctx, points, color, width, blur) {
    ctx.save();
    ctx.shadowBlur = blur;
    ctx.shadowColor = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    points.forEach((p, i) => {
      if (i) ctx.lineTo(p[0], p[1]);
      else ctx.moveTo(p[0], p[1]);
    });
    ctx.stroke();
    ctx.restore();
  }

  function rounded(ctx, x, y, w, h, radius, fill, stroke) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function text(ctx, value, x, y, size, color, align = 'center') {
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(String(value), x, y);
    ctx.restore();
  }

  function star(ctx, x, y, outer, inner, color, angle = 0) {
    const points = [];
    for (let i = 0; i < 10; i++) {
      const a = angle - Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 === 0 ? outer : inner;
      points.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    polygon(ctx, points, color);
  }

  function rider(ctx, x, y, scale, lean, air, rotation, grab, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y - air);
    ctx.rotate(lean * 0.22 + rotation);
    ctx.scale(scale, scale);
    ctx.save();
    ctx.shadowColor = COLORS.cyan;
    ctx.shadowBlur = 18;
    rounded(ctx, -37, 18, 74, 12, 6, '#122c42', COLORS.cyan);
    ctx.restore();
    glowLine(ctx, [[-19, 19], [-13, 1], [-4, -13]], COLORS.pink, 8, 9);
    glowLine(ctx, [[18, 19], [10, 2], [4, -13]], COLORS.pink, 8, 9);
    polygon(ctx, [[-14, -17], [-10, -42], [8, -44], [16, -17]], '#24224b', COLORS.cyan, 2);
    glowLine(ctx, [[-9, -35], [-24, -21], [-30, grab ? 11 : -16]], COLORS.cyan, 6, 9);
    glowLine(ctx, [[9, -35], [23, -25], [grab ? 22 : 33, grab ? 11 : -29]], COLORS.pink, 6, 9);
    ctx.fillStyle = '#e0f9ff';
    ctx.beginPath();
    ctx.arc(0, -53, 12, 0, Math.PI * 2);
    ctx.fill();
    rounded(ctx, -12, -58, 24, 9, 4, '#141b39', COLORS.yellow);
    ctx.restore();
  }

  function mountainLayer(ctx, y, amplitude, period, shift, fill, edge, peaks) {
    const points = [[-40, HEIGHT]];
    for (let x = -40; x <= WIDTH + 80; x += 40) {
      const n = (x + shift) / period;
      const wave = Math.sin(n) * 0.5 + Math.sin(n * 2.3 + 1.2) * 0.24 + Math.cos(n * 0.51) * 0.26;
      points.push([x, y - wave * amplitude]);
    }
    points.push([WIDTH + 80, HEIGHT]);
    polygon(ctx, points, fill);
    glowLine(ctx, points.slice(1, -1), edge, 1.2, 5);
    if (peaks) {
      for (let i = 2; i < points.length - 2; i += 3) {
        const p = points[i];
        glowLine(ctx, [[p[0] - 14, p[1] + 12], p, [p[0] + 17, p[1] + 17]], '#bffaff', 1, 3);
      }
    }
  }

  function landscape(ctx, time, steering, sky, phase) {
    ctx.fillStyle = gradient(ctx, 0, 0, 0, HEIGHT, [[0, '#050923'], [0.42, sky], [1, '#102b46']]);
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const moonX = 380 - steering * 10;
    ctx.save();
    ctx.shadowBlur = 30;
    ctx.shadowColor = COLORS.pink;
    ctx.fillStyle = '#ff96c9';
    ctx.beginPath();
    ctx.arc(moonX, 100, 35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    for (let i = 0; i < 36; i++) {
      const x = (i * 97 + 23) % WIDTH;
      const y = (i * 53 + 19) % 205;
      const a = 0.25 + 0.35 * Math.abs(Math.sin(time * 1.4 + i));
      ctx.fillStyle = `rgba(210,250,255,${a})`;
      ctx.fillRect(x, y, i % 7 === 0 ? 3 : 1.5, i % 7 === 0 ? 3 : 1.5);
    }
    mountainLayer(ctx, 246, 66, 98, steering * 10 + phase * 3, '#162349', '#353f8d', false);
    mountainLayer(ctx, 305, 80, 66, steering * 20 + phase * 7, '#182b56', '#125e8a', true);
    mountainLayer(ctx, 346, 49, 47, steering * 36 + phase * 12, '#103650', '#168ab3', false);
    ctx.fillStyle = gradient(ctx, 0, HORIZON, 0, HEIGHT, [[0, '#31638a'], [0.4, '#16486a'], [1, '#061c37']]);
    polygon(ctx, [[190, HORIZON], [290, HORIZON], [620, HEIGHT], [-140, HEIGHT]], ctx.fillStyle);
    for (let i = 0; i < 9; i++) {
      const d = ((i / 9 + time * 0.12) % 1);
      const y = HORIZON + d * d * (HEIGHT - HORIZON);
      const half = 42 + d * 330;
      ctx.strokeStyle = `rgba(40,230,255,${0.06 + d * 0.1})`;
      ctx.lineWidth = 1 + d * 2;
      ctx.beginPath();
      ctx.moveTo(WIDTH / 2 - half, y);
      ctx.lineTo(WIDTH / 2 + half, y);
      ctx.stroke();
    }
    glowLine(ctx, [[190, HORIZON], [-110, HEIGHT]], '#00a1c8', 2, 6);
    glowLine(ctx, [[290, HORIZON], [590, HEIGHT]], '#e90083', 2, 6);
  }

  function preview(ctx, w, h, t) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    const s = Math.min(w / WIDTH, h / HEIGHT);
    ctx.translate((w - WIDTH * s) / 2, (h - HEIGHT * s) / 2);
    ctx.scale(s, s);
    landscape(ctx, t || 0, Math.sin((t || 0) * 0.6) * 2, '#273575', 0);
    flag(ctx, 130, 500, 1.1, COLORS.blue, true);
    flag(ctx, 350, 500, 1.1, COLORS.red, false);
    rider(ctx, 240, 690, 1.55, Math.sin((t || 0) * 2), 12, 0, false);
    text(ctx, 'NEON SLALOM', 240, 150, 31, '#ffffff');
    ctx.restore();
  }

  function flag(ctx, x, y, scale, color, left) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    glowLine(ctx, [[0, 0], [0, -90]], '#e6fcff', 3, 8);
    polygon(ctx, [[0, -88], [left ? 38 : -38, -78], [0, -62]], color);
    ctx.fillStyle = color;
    ctx.shadowBlur = 12;
    ctx.shadowColor = color;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function project(entity) {
    const d = clamp(1 - entity.z / 100, 0, 1);
    const p = 0.15 + d * 0.85;
    return {
      x: WIDTH / 2 + entity.x * (0.42 + d * 1.35),
      y: HORIZON + d * d * (RIDER_Y - HORIZON),
      scale: p,
      depth: d
    };
  }

  function create(root, api) {
    if (!root || typeof root.appendChild !== 'function') {
      throw new TypeError('snowboard: root is required');
    }
    api = api || {};
    // v3.8 — 포털 ⏸ 버튼 지원: 포털이 api.paused 를 토글하면 frame() 이 스스로 멈춥니다
    if (typeof api.setPauseHandler === 'function') {
      api.setPauseHandler(function () { lastTime = null; });
    }
    const sfx = api.sfx || {};
    const host = document.createElement('div');
    const style = document.createElement('style');
    const canvas = document.createElement('canvas');
    const start = document.createElement('div');
    const result = document.createElement('div');
    const hudHint = document.createElement('div');
    const touch = document.createElement('div');
    const jumpButton = document.createElement('button');
    const boostButton = document.createElement('button');
    host.className = 'snowboard-game';
    style.textContent = `
      .snowboard-game {position:relative;width:100%;height:100%;min-height:300px;overflow:hidden;background:#030713;color:white;font-family:system-ui,sans-serif;touch-action:none;user-select:none;container-type:size;}
      .snowboard-game [hidden] {display:none !important;}
      .snowboard-game canvas {position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(100%, 56.20656cqh);height:auto;aspect-ratio:480 / 854;object-fit:contain;touch-action:none;}
      .snowboard-game .sb-overlay {position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,5,20,.76);padding:14px;box-sizing:border-box;}
      .snowboard-game .sb-panel {width:min(390px,92%);max-height:94%;overflow:auto;box-sizing:border-box;padding:22px;border:1px solid #00f0ff;border-radius:22px;background:linear-gradient(145deg,#101d40,#190b35);box-shadow:0 0 26px #00f0ff55;text-align:center;}
      .snowboard-game h2 {margin:4px 0 12px;font-size:clamp(20px,5vw,28px);color:#fff;text-shadow:0 0 14px #00f0ff;}
      .snowboard-game p {font-size:14px;line-height:1.5;margin:8px 0;color:#d8f7ff;}
      .snowboard-game button {border:1px solid #00f0ff;border-radius:12px;background:#132e4b;color:white;font-weight:800;padding:10px 12px;cursor:pointer;touch-action:manipulation;}
      .snowboard-game button:focus-visible {outline:3px solid #ffe600;outline-offset:2px;}
      .snowboard-game button.selected {background:#ac0059;border-color:#ff74b6;box-shadow:0 0 14px #ff007f;}
      .snowboard-game .sb-courses {display:flex;gap:6px;justify-content:center;margin:14px 0;}
      .snowboard-game .sb-courses button {flex:1;font-size:12px;padding:9px 3px;}
      .snowboard-game .sb-primary {background:#d8006c;border-color:#ff88c2;min-width:170px;margin-top:8px;}
      .snowboard-game .sb-touch {position:absolute;left:50%;bottom:12px;transform:translateX(-50%);width:min(92%,420px);display:flex;justify-content:space-between;pointer-events:none;}
      .snowboard-game .sb-touch button {width:82px;height:62px;pointer-events:auto;opacity:.85;background:#081b35cc;}
      .snowboard-game .sb-hint {position:absolute;left:50%;bottom:84px;transform:translateX(-50%);font-size:11px;color:#d4faff;white-space:nowrap;text-shadow:0 1px 4px #000;pointer-events:none;}
    `;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.setAttribute('aria-label', '네온 스노우보드 슬라럼 게임 화면');
    const ctx = canvas.getContext('2d');
    start.className = 'sb-overlay';
    start.innerHTML = `<div class="sb-panel"><h2>🏂 네온 스노우보드 슬라럼</h2><p>깃발 사이를 질주하고 점프대에서 트릭을 완성하세요!</p><div class="sb-courses"><button type="button" data-course="0" class="selected">쉬움<br>아이스 밸리</button><button type="button" data-course="1">보통<br>오로라 릿지</button><button type="button" data-course="2">어려움<br>네온 크레바스</button></div><p>← → 이동 · Space 점프/공중 그랩<br>Shift 부스트 · 터치는 좌우 드래그</p><button type="button" class="sb-primary sb-start">출발!</button></div>`;
    result.className = 'sb-overlay';
    result.hidden = true;
    hudHint.className = 'sb-hint';
    hudHint.textContent = '좌우 드래그 · 점프 / 부스트';
    touch.className = 'sb-touch';
    touch.hidden = true;
    jumpButton.type = 'button';
    jumpButton.textContent = '점프 / 그랩';
    jumpButton.setAttribute('aria-label', '점프 또는 공중 그랩');
    boostButton.type = 'button';
    boostButton.textContent = '부스트';
    boostButton.setAttribute('aria-label', '부스트');
    touch.append(jumpButton, boostButton);
    host.append(style, canvas, start, result, hudHint, touch);
    root.appendChild(host);

    let disposed = false;
    let raf = 0;
    let lastTime = null;
    let selectedCourse = 0;
    let phase = 'start';
    let played = false;
    let sessionCoins = 0;
    let audio = null;
    let toneEnds = [];
    const keys = { left: false, right: false, boost: false, grab: false };
    const pointer = { active: false, id: null, x: WIDTH / 2, originX: 0 };
    const listeners = [];
    let game = null;

    function listen(target, type, handler, options) {
      target.addEventListener(type, handler, options);
      listeners.push([target, type, handler, options]);
    }

    function sound(method) {
      safeCall(sfx, method);
    }

    function rock() {
      sound('fever');
      try {
        if (api.soundOn === false) return;
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return;
        if (!audio) audio = new AudioCtor();
        if (audio.state === 'suspended') audio.resume().catch(() => {});
        const now = audio.currentTime;
        [110, 164.81, 220].forEach((frequency, i) => {
          const osc = audio.createOscillator();
          const gain = audio.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(frequency, now);
          gain.gain.setValueAtTime(0.018, now);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24 + i * 0.04);
          osc.connect(gain);
          gain.connect(audio.destination);
          osc.start(now);
          osc.stop(now + 0.27 + i * 0.04);
          toneEnds.push(osc);
          osc.onended = () => {
            toneEnds = toneEnds.filter(item => item !== osc);
            osc.disconnect();
            gain.disconnect();
          };
        });
      } catch (error) {
        // Audio may be unavailable or blocked; visual play remains usable.
      }
    }

    function firstPlay() {
      if (!played) {
        played = true;
        safeCall(api, 'addPlay');
      }
    }

    function active() {
      return !disposed && !api.paused && phase === 'playing';
    }

    function makeSnow() {
      return Array.from({ length: 85 }, () => ({
        x: rand(0, WIDTH),
        y: rand(0, HEIGHT),
        radius: rand(0.8, 3),
        speed: rand(25, 100),
        drift: rand(-30, 30),
        alpha: rand(0.25, 0.85)
      }));
    }

    function newGame() {
      const course = COURSES[selectedCourse];
      return {
        course,
        courseIndex: selectedCourse,
        time: 0,
        remaining: course.duration,
        score: 0,
        flags: 0,
        combo: 0,
        maxCombo: 0,
        earned: 0,
        hp: course.health,
        boost: 65,
        speed: course.speed,
        x: 0,
        vx: 0,
        lean: 0,
        air: 0,
        vy: 0,
        rotation: 0,
        spinTotal: 0,
        grabTime: 0,
        jumpFromRamp: false,
        invincible: 0,
        ice: 0,
        shake: 0,
        flash: 0,
        fever: false,
        feverClock: 0,
        feverSoundClock: 0,
        popup: '',
        popupTime: 0,
        gateNext: 2.0,
        hazardNext: 5.2,
        rampNext: 8,
        itemNext: 3.3,
        lastGate: 0,
        trailClock: 0,
        entities: [],
        particles: [],
        trails: [],
        snow: makeSnow()
      };
    }

    function startGame() {
      if (disposed || api.paused) return;
      firstPlay();
      sound('tap');
      game = newGame();
      phase = 'playing';
      start.hidden = true;
      result.hidden = true;
      touch.hidden = false;
      hudHint.hidden = false;
      lastTime = null;
    }

    function awardCoins(n) {
      const award = Math.max(0, Math.min(Math.floor(n), 40 - sessionCoins));
      if (award <= 0) return 0;
      sessionCoins += award;
      game.earned += award;
      safeCall(api, 'addCoins', award);
      return award;
    }

    function points(base) {
      const multiplier = game.fever ? 3 : 1 + Math.min(4, Math.floor(game.combo / 3)) * 0.25;
      const amount = Math.round(base * multiplier);
      game.score += amount;
      return amount;
    }

    function popup(message, color = COLORS.yellow) {
      game.popup = message;
      game.popupColor = color;
      game.popupTime = 1.5;
    }

    function burst(x, y, color, count = 18, force = 1) {
      for (let i = 0; i < count; i++) {
        const angle = rand(0, Math.PI * 2);
        const speed = rand(30, 170) * force;
        game.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          life: rand(0.4, 1.1),
          max: 1.1,
          size: rand(2, 6),
          color: Math.random() < 0.3 ? '#ffffff' : color
        });
      }
      if (game.particles.length > 250) game.particles.splice(0, game.particles.length - 250);
    }

    function enterFever() {
      if (game.combo >= 10 && !game.fever) {
        game.fever = true;
        game.feverClock = 0;
        game.feverSoundClock = 0;
        game.flash = 0.35;
        game.shake = 7;
        popup('🔥 FEVER TIME ×3', COLORS.pink);
        rock();
        burst(WIDTH / 2, 300, COLORS.pink, 36, 1.4);
      }
    }

    function breakCombo() {
      game.combo = 0;
      game.fever = false;
    }

    function hit(kind) {
      if (game.invincible > 0) return;
      game.hp -= 1;
      game.invincible = 1.35;
      game.shake = 14;
      game.flash = 0.35;
      game.vx *= -0.4;
      game.speed *= 0.7;
      breakCombo();
      sound('hit');
      popup(kind === 'crevasse' ? '크레바스 충돌!' : '충돌!', COLORS.red);
      burst(WIDTH / 2 + game.x, RIDER_Y, COLORS.red, 24);
      if (game.hp <= 0) finish(false);
    }

    function endJump() {
      const turns = Math.floor(Math.abs(game.spinTotal) / (Math.PI * 2));
      const grab = game.grabTime >= 0.35;
      const clean = Math.abs(Math.atan2(Math.sin(game.rotation), Math.cos(game.rotation))) < 1.15;
      if (!clean && Math.abs(game.spinTotal) > 1.5) {
        hit('landing');
        popup('착지 실패!', COLORS.red);
      } else if (turns || grab || game.jumpFromRamp) {
        const base = 120 + turns * 200 + (grab ? 130 : 0) + (game.jumpFromRamp ? 80 : 0);
        const earned = points(base);
        popup(`${turns ? `${turns * 360}° ` : ''}${grab ? 'GRAB ' : ''}트릭 +${earned}`, COLORS.yellow);
        game.boost = clamp(game.boost + 12, 0, 100);
        burst(WIDTH / 2 + game.x, RIDER_Y, COLORS.yellow, 15);
        sound('clear');
      }
      game.air = 0;
      game.vy = 0;
      game.rotation = 0;
      game.spinTotal = 0;
      game.grabTime = 0;
      game.jumpFromRamp = false;
    }

    function jump(ramp = false) {
      if (!active()) return;
      firstPlay();
      if (game.air <= 0) {
        game.air = 0.1;
        game.vy = ramp ? 560 : 380;
        game.jumpFromRamp = ramp;
        sound('tap');
        burst(WIDTH / 2 + game.x, RIDER_Y, COLORS.snow, 12, 0.6);
      } else if (!ramp) {
        keys.grab = true;
      }
    }

    function addEntity(type, x, extra = {}) {
      game.entities.push(Object.assign({ type, x, z: 100, resolved: false }, extra));
    }

    function spawn(dt) {
      const course = game.course;
      game.gateNext -= dt;
      game.hazardNext -= dt;
      game.rampNext -= dt;
      game.itemNext -= dt;
      if (game.gateNext <= 0) {
        game.lastGate = clamp(-game.lastGate * 0.55 + rand(-115, 115), -115, 115);
        addEntity('gate', game.lastGate, { color: game.flags % 2 ? COLORS.red : COLORS.blue, width: 132 });
        game.gateNext = course.gate * rand(0.91, 1.09);
      }
      if (game.hazardNext <= 0) {
        addEntity(choose(['rock', 'ice', 'crevasse']), rand(-165, 165));
        game.hazardNext = course.hazard * rand(0.85, 1.15);
      }
      if (game.rampNext <= 0) {
        addEntity('ramp', rand(-125, 125));
        game.rampNext = course.ramp * rand(0.9, 1.15);
      }
      if (game.itemNext <= 0) {
        addEntity(Math.random() < 0.23 ? 'star' : 'coin', rand(-130, 130));
        game.itemNext = course.coins * rand(0.85, 1.15);
      }
    }

    function resolveEntity(entity) {
      const px = entity.x * 1.77;
      const distance = Math.abs(px - game.x);
      const flying = game.air > 35;
      if (entity.type === 'gate') {
        if (distance < entity.width * 0.885) {
          game.flags += 1;
          game.combo += 1;
          game.maxCombo = Math.max(game.maxCombo, game.combo);
          enterFever();
          const earned = points(100);
          game.boost = clamp(game.boost + 5, 0, 100);
          popup(`GATE ${game.combo} COMBO +${earned}`, entity.color);
          burst(WIDTH / 2 + game.x, RIDER_Y - 65, entity.color, 26);
          sound('coin');
        } else {
          breakCombo();
          popup('게이트 놓침!', COLORS.red);
          sound('hit');
        }
      } else if (entity.type === 'coin' && distance < 43 && game.air < 100) {
        const amount = awardCoins(1);
        const score = points(40);
        popup(amount ? `코인 +${amount} · +${score}` : `코인 한도 · +${score}`, COLORS.yellow);
        burst(WIDTH / 2 + game.x, RIDER_Y - 55, COLORS.yellow, 15);
        sound('coin');
      } else if (entity.type === 'star' && distance < 48 && game.air < 100) {
        const amount = awardCoins(3);
        const score = points(150);
        game.boost = clamp(game.boost + 25, 0, 100);
        popup(`STAR +${score} · 코인 +${amount}`, COLORS.yellow);
        burst(WIDTH / 2 + game.x, RIDER_Y - 60, COLORS.yellow, 28);
        sound('coin');
      } else if (entity.type === 'ramp' && distance < 58 && !flying) {
        jump(true);
        popup('JUMP! 공중에서 방향키 회전', COLORS.cyan);
      } else if (entity.type === 'ice' && distance < 52 && !flying) {
        game.ice = 2.4;
        game.vx += rand(-95, 95);
        popup('빙판! 미끄러져요', COLORS.ice);
        sound('tap');
      } else if (entity.type === 'rock' && distance < 50 && !flying) {
        hit('rock');
      } else if (entity.type === 'crevasse' && distance < 65 && !flying) {
        hit('crevasse');
      }
    }

    function finish(cleared) {
      if (phase !== 'playing') return;
      if (cleared) {
        const bonus = points(500 + game.hp * 100);
        popup(`코스 클리어 +${bonus}`, COLORS.yellow);
        sound('clear');
      } else {
        sound('over');
      }
      phase = 'result';
      touch.hidden = true;
      hudHint.hidden = true;
      keys.left = keys.right = keys.boost = keys.grab = false;
      pointer.active = false;
      safeCall(api, 'setBest', Math.floor(game.score));
      result.innerHTML = `<div class="sb-panel"><h2>${cleared ? '🏁 코스 클리어!' : '❄️ 라이딩 종료'}</h2><p>${game.course.name}</p><p>점수 <strong>${Math.floor(game.score).toLocaleString()}</strong><br>통과 깃발 <strong>${game.flags}</strong><br>최대 콤보 <strong>${game.maxCombo}</strong><br>획득 코인 <strong>${game.earned}</strong></p><p>이번 세션 코인 ${sessionCoins} / 40</p><button type="button" class="sb-primary sb-retry">다시 도전</button><button type="button" class="sb-menu">코스 선택</button></div>`;
      result.hidden = false;
    }

    function updateSnow(dt) {
      for (const flake of game.snow) {
        flake.y += (flake.speed + game.speed * 0.3) * dt;
        flake.x += (flake.drift - game.vx * 0.15) * dt;
        if (flake.y > HEIGHT + 5) {
          flake.y = -5;
          flake.x = rand(0, WIDTH);
        }
        if (flake.x < -5) flake.x = WIDTH + 5;
        if (flake.x > WIDTH + 5) flake.x = -5;
      }
    }

    function updateParticles(dt) {
      for (const particle of game.particles) {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += 180 * dt;
        particle.vx *= Math.exp(-1.5 * dt);
        particle.life -= dt;
      }
      game.particles = game.particles.filter(particle => particle.life > 0);
      for (const trail of game.trails) trail.life -= dt;
      game.trails = game.trails.filter(trail => trail.life > 0);
    }

    function updatePlayer(dt) {
      let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (pointer.active) steer = clamp((pointer.x - (WIDTH / 2 + game.x)) / 70, -1, 1);
      const traction = game.ice > 0 ? 2.1 : 7.5;
      const targetVelocity = steer * (game.ice > 0 ? 260 : 210);
      game.vx += (targetVelocity - game.vx) * Math.min(1, traction * dt);
      game.x = clamp(game.x + game.vx * dt, -204, 204);
      if (Math.abs(game.x) >= 204) game.vx *= 0.5;
      game.lean += (steer - game.lean) * Math.min(1, dt * 7);
      const boosting = keys.boost && game.boost > 0;
      if (boosting) game.boost = Math.max(0, game.boost - 22 * dt);
      else game.boost = Math.min(100, game.boost + 3 * dt);
      const desired = game.course.speed * (boosting ? 1.42 : 1);
      game.speed += (desired - game.speed) * Math.min(1, dt * 2);
      if (game.air > 0) {
        game.air += game.vy * dt;
        game.vy -= 760 * dt;
        const spin = steer * 5.2 * dt;
        game.rotation += spin;
        game.spinTotal += spin;
        if (keys.grab) game.grabTime += dt;
        if (game.air <= 0) endJump();
      }
      game.ice = Math.max(0, game.ice - dt);
      game.invincible = Math.max(0, game.invincible - dt);
      game.trailClock -= dt;
      if (game.trailClock <= 0 && game.air < 18) {
        game.trails.push({ x: WIDTH / 2 + game.x, y: RIDER_Y + 15, life: 0.8, lean: game.lean });
        game.trailClock = 0.06;
      }
    }

    function update(dt) {
      if (!active()) return;
      game.time += dt;
      game.remaining = Math.max(0, game.remaining - dt);
      game.popupTime = Math.max(0, game.popupTime - dt);
      game.flash = Math.max(0, game.flash - dt);
      game.shake = Math.max(0, game.shake - dt * 22);
      if (game.fever) {
        game.feverClock += dt;
        game.feverSoundClock += dt;
        if (game.feverSoundClock >= 4) {
          game.feverSoundClock = 0;
          rock();
        }
      }
      updatePlayer(dt);
      if (phase !== 'playing') return;
      spawn(dt);
      for (const entity of game.entities) {
        entity.z -= game.speed * dt / 4;
        if (entity.z <= 0 && !entity.resolved) {
          entity.resolved = true;
          resolveEntity(entity);
          if (phase !== 'playing') break;
        }
      }
      game.entities = game.entities.filter(entity => !entity.resolved && entity.z > -5);
      updateSnow(dt);
      updateParticles(dt);
      if (game.remaining <= 0 && phase === 'playing') finish(true);
    }

    function drawGate(entity, p) {
      const half = entity.width * (0.42 + p.depth * 1.35);
      ctx.save();
      ctx.globalAlpha = 0.45;
      glowLine(ctx, [[p.x - half, p.y], [p.x + half, p.y]], entity.color, 3 * p.scale, 12 * p.scale);
      ctx.restore();
      flag(ctx, p.x - half, p.y, p.scale, entity.color, true);
      flag(ctx, p.x + half, p.y, p.scale, entity.color, false);
    }

    function drawRock(p) {
      const s = p.scale;
      ctx.save();
      ctx.shadowBlur = 12 * s;
      ctx.shadowColor = COLORS.pink;
      polygon(ctx, [[p.x - 35*s,p.y], [p.x - 25*s,p.y - 35*s], [p.x - 2*s,p.y - 50*s], [p.x + 28*s,p.y - 34*s], [p.x + 39*s,p.y]], '#262448', COLORS.pink, 2*s);
      glowLine(ctx, [[p.x - 18*s,p.y - 25*s], [p.x - 3*s,p.y - 37*s], [p.x + 14*s,p.y - 27*s]], '#b8f5ff', 2*s, 4*s);
      ctx.restore();
    }

    function drawIce(p) {
      const s = p.scale;
      ctx.save();
      ctx.shadowColor = COLORS.cyan;
      ctx.shadowBlur = 13*s;
      polygon(ctx, [[p.x-47*s,p.y], [p.x-30*s,p.y-19*s], [p.x+32*s,p.y-19*s], [p.x+48*s,p.y]], '#3ec7e755', COLORS.cyan, 2*s);
      glowLine(ctx, [[p.x-21*s,p.y-7*s], [p.x+1*s,p.y-15*s], [p.x+24*s,p.y-8*s]], '#ffffff', 1*s, 4*s);
      ctx.restore();
    }

    function drawCrevasse(p) {
      const s = p.scale;
      ctx.save();
      ctx.shadowColor = COLORS.pink;
      ctx.shadowBlur = 15*s;
      polygon(ctx, [[p.x-53*s,p.y], [p.x-35*s,p.y-15*s], [p.x-12*s,p.y-10*s], [p.x+8*s,p.y-22*s], [p.x+32*s,p.y-15*s], [p.x+52*s,p.y]], '#070218', COLORS.pink, 2*s);
      glowLine(ctx, [[p.x-30*s,p.y-5*s], [p.x-10*s,p.y-9*s], [p.x+3*s,p.y-4*s]], '#a244fc', 2*s, 5*s);
      ctx.restore();
    }

    function drawRamp(p) {
      const s = p.scale;
      polygon(ctx, [[p.x-45*s,p.y], [p.x-35*s,p.y-32*s], [p.x+35*s,p.y-32*s], [p.x+45*s,p.y]], '#263861', COLORS.yellow, 2*s);
      for (let i = -1; i <= 1; i++) {
        glowLine(ctx, [[p.x+i*20*s-7*s,p.y-7*s], [p.x+i*20*s,p.y-22*s], [p.x+i*20*s+7*s,p.y-7*s]], COLORS.yellow, 2*s, 4*s);
      }
    }

    function drawItem(entity, p) {
      const s = p.scale;
      const bob = Math.sin(game.time * 5 + entity.x) * 4*s;
      ctx.save();
      ctx.translate(p.x, p.y - 30*s + bob);
      ctx.shadowColor = COLORS.yellow;
      ctx.shadowBlur = 16*s;
      if (entity.type === 'star') {
        star(ctx, 0, 0, 18*s, 8*s, COLORS.yellow, game.time * 2);
      } else {
        ctx.fillStyle = COLORS.yellow;
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(3, Math.abs(Math.cos(game.time * 4)) * 12*s), 16*s, 0, 0, Math.PI*2);
        ctx.fill();
        ctx.strokeStyle = '#fff9b0';
        ctx.lineWidth = 2*s;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawEntities() {
      const sorted = game.entities.slice().sort((a, b) => b.z - a.z);
      for (const entity of sorted) {
        const p = project(entity);
        if (entity.type === 'gate') drawGate(entity, p);
        else if (entity.type === 'rock') drawRock(p);
        else if (entity.type === 'ice') drawIce(p);
        else if (entity.type === 'crevasse') drawCrevasse(p);
        else if (entity.type === 'ramp') drawRamp(p);
        else drawItem(entity, p);
      }
    }

    function drawTrails() {
      for (let i = 1; i < game.trails.length; i++) {
        const a = game.trails[i - 1];
        const b = game.trails[i];
        ctx.save();
        ctx.globalAlpha = clamp(b.life / 0.8, 0, 1) * 0.7;
        glowLine(ctx, [[a.x - 12, a.y], [b.x - 12, b.y]], COLORS.cyan, 3, 9);
        glowLine(ctx, [[a.x + 12, a.y], [b.x + 12, b.y]], COLORS.pink, 3, 9);
        ctx.restore();
      }
    }

    function drawSnow() {
      for (const flake of game.snow) {
        ctx.fillStyle = `rgba(225,250,255,${flake.alpha})`;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawParticles() {
      for (const particle of game.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(particle.life / particle.max, 0, 1);
        ctx.shadowBlur = 9;
        ctx.shadowColor = particle.color;
        ctx.fillStyle = particle.color;
        ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
        ctx.restore();
      }
    }

    function bar(x, y, w, h, value, color, label) {
      rounded(ctx, x, y, w, h, 5, '#051329cc', '#98ddff');
      if (value > 0) rounded(ctx, x + 2, y + 2, Math.max(1, (w - 4) * clamp(value, 0, 1)), h - 4, 3, color);
      text(ctx, label, x + w / 2, y + h / 2, 10, '#ffffff');
    }

    function drawHud() {
      rounded(ctx, 12, 12, 175, 76, 12, '#07132bdb', '#00b8db');
      text(ctx, 'SCORE', 24, 27, 10, '#8adfff', 'left');
      text(ctx, Math.floor(game.score).toLocaleString(), 24, 48, 23, '#ffffff', 'left');
      text(ctx, `🚩 ${game.flags}   ♥ ${game.hp}`, 24, 72, 12, '#ffdee9', 'left');
      rounded(ctx, 292, 12, 176, 76, 12, '#07132bdb', '#ff4fa8');
      text(ctx, game.course.name, 456, 27, 11, '#ffd0eb', 'right');
      text(ctx, `${Math.ceil(game.remaining)}s`, 456, 49, 23, '#ffffff', 'right');
      text(ctx, `COMBO ${game.combo}`, 456, 72, 13, game.fever ? COLORS.yellow : COLORS.cyan, 'right');
      bar(18, 99, 150, 16, game.boost / 100, COLORS.cyan, 'BOOST');
      if (game.air > 0) {
        bar(18, 122, 150, 16, Math.min(game.grabTime / 1.2, 1), COLORS.pink, 'GRAB');
        bar(18, 145, 150, 16, Math.min(Math.abs(game.spinTotal) / (Math.PI * 2), 1), COLORS.yellow, 'SPIN');
      }
      if (game.popupTime > 0) {
        ctx.save();
        ctx.shadowBlur = 13;
        ctx.shadowColor = game.popupColor;
        text(ctx, game.popup, WIDTH / 2, 190, 19, game.popupColor);
        ctx.restore();
      }
      if (game.fever) {
        ctx.save();
        ctx.shadowBlur = 20 + 8 * Math.sin(game.feverClock * 7);
        ctx.shadowColor = COLORS.pink;
        ctx.strokeStyle = game.feverClock % 0.4 < 0.2 ? COLORS.pink : COLORS.yellow;
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, WIDTH - 8, HEIGHT - 8);
        text(ctx, '🔥 FEVER TIME ×3', WIDTH / 2, 160, 21, COLORS.yellow);
        ctx.restore();
      }
    }

    function draw() {
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      if (!game) {
        landscape(ctx, 0, 0, COURSES[selectedCourse].sky, selectedCourse);
        rider(ctx, WIDTH / 2, RIDER_Y, 1.3, 0, 0, 0, false);
        return;
      }
      ctx.save();
      if (game.shake > 0) ctx.translate(rand(-game.shake, game.shake), rand(-game.shake, game.shake));
      landscape(ctx, game.time, game.x / 20, game.course.sky, game.courseIndex);
      drawEntities();
      drawTrails();
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#00132c';
      ctx.beginPath();
      ctx.ellipse(WIDTH / 2 + game.x, RIDER_Y + 19, 32, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (game.invincible <= 0 || Math.floor(game.invincible * 12) % 2 === 0) {
        for (let i = 2; i > 0; i--) {
          rider(ctx, WIDTH / 2 + game.x - game.vx * i * 0.025, RIDER_Y, 1.05, game.lean, game.air, game.rotation, keys.grab, 0.08);
        }
        rider(ctx, WIDTH / 2 + game.x, RIDER_Y, 1.05, game.lean, game.air, game.rotation, keys.grab);
      }
      drawParticles();
      drawSnow();
      ctx.restore();
      drawHud();
      if (game.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${game.flash * 0.5})`;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }
      if (api.paused && phase === 'playing') {
        ctx.fillStyle = '#020617aa';
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        text(ctx, '일시정지', WIDTH / 2, HEIGHT / 2, 32, '#ffffff');
      }
    }

    function frame(now) {
      if (disposed) return;
      const dt = lastTime === null ? 0 : clamp((now - lastTime) / 1000, 0, 0.05);
      lastTime = now;
      if (api.paused) {
        keys.left = keys.right = keys.boost = keys.grab = false;
        pointer.active = false;
      } else if (phase === 'playing') {
        update(dt);
      }
      draw();
      raf = window.requestAnimationFrame(frame);
    }

    function editable(target) {
      if (!target || target.nodeType !== 1) return false;
      return /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable || !!target.closest('[contenteditable="true"]');
    }

    function keyDown(event) {
      if (editable(event.target) || editable(document.activeElement) || !active()) return;
      const k = event.code;
      if (!['ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight'].includes(k)) return;
      event.preventDefault();
      firstPlay();
      if (k === 'ArrowLeft') keys.left = true;
      if (k === 'ArrowRight') keys.right = true;
      if (k === 'ShiftLeft' || k === 'ShiftRight') keys.boost = true;
      if (k === 'Space') {
        if (!event.repeat) jump();
        if (game.air > 0) keys.grab = true;
      }
    }

    function keyUp(event) {
      if (event.code === 'ArrowLeft') keys.left = false;
      if (event.code === 'ArrowRight') keys.right = false;
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') keys.boost = false;
      if (event.code === 'Space') keys.grab = false;
    }

    function canvasX(event) {
      const rect = canvas.getBoundingClientRect();
      return clamp((event.clientX - rect.left) * WIDTH / Math.max(1, rect.width), 0, WIDTH);
    }

    function pointerDown(event) {
      if (!active()) return;
      event.preventDefault();
      firstPlay();
      pointer.active = true;
      pointer.id = event.pointerId;
      pointer.x = canvasX(event);
      pointer.originX = pointer.x;
      if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
    }

    function pointerMove(event) {
      if (!active() || !pointer.active || event.pointerId !== pointer.id) return;
      event.preventDefault();
      pointer.x = canvasX(event);
    }

    function pointerEnd(event) {
      if (event.pointerId !== pointer.id) return;
      pointer.active = false;
      pointer.id = null;
    }

    function buttonDown(event, action) {
      if (!active()) return;
      event.preventDefault();
      event.stopPropagation();
      firstPlay();
      if (action === 'jump') {
        jump();
        keys.grab = true;
      } else {
        keys.boost = true;
        sound('tap');
      }
      if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
    }

    function buttonUp(event, action) {
      event.preventDefault();
      event.stopPropagation();
      if (action === 'jump') keys.grab = false;
      else keys.boost = false;
    }

    function startClick(event) {
      if (disposed || api.paused) return;
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.course !== undefined) {
        firstPlay();
        selectedCourse = clamp(Number(button.dataset.course) || 0, 0, 2);
        start.querySelectorAll('[data-course]').forEach(node => node.classList.toggle('selected', Number(node.dataset.course) === selectedCourse));
        sound('tap');
      } else if (button.classList.contains('sb-start')) {
        startGame();
      }
    }

    function resultClick(event) {
      if (disposed || api.paused) return;
      const button = event.target.closest('button');
      if (!button) return;
      if (button.classList.contains('sb-retry')) startGame();
      if (button.classList.contains('sb-menu')) {
        phase = 'start';
        game = null;
        start.hidden = false;
        result.hidden = true;
        touch.hidden = true;
        hudHint.hidden = false;
        sound('tap');
      }
    }

    function resetInput() {
      keys.left = keys.right = keys.boost = keys.grab = false;
      pointer.active = false;
      pointer.id = null;
    }

    listen(window, 'keydown', keyDown);
    listen(window, 'keyup', keyUp);
    listen(window, 'blur', resetInput);
    listen(document, 'visibilitychange', resetInput);
    listen(canvas, 'pointerdown', pointerDown);
    listen(canvas, 'pointermove', pointerMove);
    listen(canvas, 'pointerup', pointerEnd);
    listen(canvas, 'pointercancel', pointerEnd);
    listen(jumpButton, 'pointerdown', event => buttonDown(event, 'jump'));
    listen(jumpButton, 'pointerup', event => buttonUp(event, 'jump'));
    listen(jumpButton, 'pointercancel', event => buttonUp(event, 'jump'));
    listen(boostButton, 'pointerdown', event => buttonDown(event, 'boost'));
    listen(boostButton, 'pointerup', event => buttonUp(event, 'boost'));
    listen(boostButton, 'pointercancel', event => buttonUp(event, 'boost'));
    listen(start, 'click', startClick);
    listen(result, 'click', resultClick);
    raf = window.requestAnimationFrame(frame);

    return {
      destroy() {
        if (disposed) return;
        disposed = true;
        window.cancelAnimationFrame(raf);
        resetInput();
        for (const [target, type, handler, options] of listeners) {
          target.removeEventListener(type, handler, options);
        }
        listeners.length = 0;
        for (const osc of toneEnds) {
          try { osc.onended = null; osc.stop(); osc.disconnect(); } catch (error) {}
        }
        toneEnds = [];
        if (audio) {
          try { audio.close().catch(() => {}); } catch (error) {}
          audio = null;
        }
        host.remove();
        game = null;
      }
    };
  }

  if (!window.GameLand || typeof window.GameLand.register !== 'function') {
    throw new Error('snowboard: GameLand.register is required');
  }
  window.GameLand.register({
    id: 'snowboard',
    title: '네온 스노우보드 슬라럼',
    icon: '🏂',
    genre: '스포츠',
    badge: '스노우보드',
    isNew: true,
    accent: '#00f0ff',
    desc: '설산을 질주하며 깃발 게이트를 통과하고 트릭 점프를 성공시키는 네온 스노우보드 슬라럼. 쉬움·보통·어려움 3코스.',
    keywords: '네온 스노우보드 슬라럼 설산 스키 스노보드 점프 트릭 게이트 스포츠 snowboard slalom',
    best: function (v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview,
    create
  });
})();
