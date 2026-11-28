// games/neon-stacker.js
// 재우의 게임랜드 - 네온 스태커 (타이밍 타워 쌓기)
(function () {
  'use strict';

  // ------------------------------------------------------------
  // 상수 & 유틸
  // ------------------------------------------------------------
  const W = 480;
  const H = 854;
  const TAU = Math.PI * 2;
  const GROUND = H - 110;
  const BH = 34;
  const BASE_W = 250;
  const MIN_W = 6;
  const PERFECT_TOL = 5;
  const FEVER_TOL = 36;
  const GOOD_RATIO = 0.9;
  const FEVER_TIME = 8;
  const FLOORS_PER_STAGE = 8;
  const CAM_ANCHOR = H * 0.42;
  const HOVER_GAP = BH * 1.7;
  const DROP_TIME = 0.14;

  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function floorY(i) {
    return GROUND - (i + 1) * BH;
  }

  function hueFor(n) {
    return (190 + n * 11) % 360;
  }

  const GIMMICKS = {
    normal: { name: '', color: '#22e6ff' },
    fast: { name: '고속', color: '#ff9f2e' },
    wobble: { name: '가변 속도', color: '#b46bff' },
    blink: { name: '점멸', color: '#7dff6a' },
    wind: { name: '돌풍', color: '#59d8ff' }
  };

  const ITEMS = {
    shield: { color: '#59a8ff', label: 'S', name: '실드' },
    double: { color: '#ffaa22', label: 'x2', name: 'x2 스코어' },
    slow: { color: '#a6ff5c', label: 'T', name: '슬로우' },
    widen: { color: '#ffe066', label: 'W', name: '와이드' }
  };

  // ------------------------------------------------------------
  // WebAudio 합성기
  // ------------------------------------------------------------
  function createSynth() {
    let ctx = null;
    let master = null;

    function ensure() {
      /* 포털에서 사운드를 끄면(🔇) 게임 자체 합성음도 멈춘다 */
      if (window.GameLand && window.GameLand.state && window.GameLand.state.sound === false) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.5;
          master.connect(ctx.destination);
        } catch (e) {
          ctx = null;
          return null;
        }
      }
      if (ctx.state === 'suspended') { const pr = ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); }
      return ctx;
    }

    function tone(freq, dur, type, vol, slideTo, delay) {
      const c = ensure();
      if (!c) return;
      const t0 = c.currentTime + (delay || 0);
      const o = c.createOscillator();
      const gn = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gn.gain.setValueAtTime(0.0001, t0);
      gn.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.01);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(gn);
      gn.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    }

    function noise(dur, vol, freq, delay) {
      const c = ensure();
      if (!c) return;
      const t0 = c.currentTime + (delay || 0);
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buf;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = freq || 1200;
      const gn = c.createGain();
      gn.gain.value = vol || 0.3;
      src.connect(f);
      f.connect(gn);
      gn.connect(master);
      src.start(t0);
    }

    const SCALE = [0, 2, 4, 7, 9];
    function note(i) {
      const o = Math.floor(i / 5);
      return 261.63 * Math.pow(2, (SCALE[i % 5] + 12 * o) / 12);
    }

    return {
      ensure,
      place(combo) {
        const f = note(Math.min(combo, 14));
        tone(f, 0.14, 'triangle', 0.13);
        tone(f * 2, 0.08, 'sine', 0.05, null, 0.02);
        noise(0.05, 0.12, 900);
      },
      perfect(streak) {
        const f = note(Math.min(streak + 5, 19));
        tone(f, 0.22, 'square', 0.07);
        tone(f * 1.5, 0.26, 'sine', 0.07, null, 0.06);
        tone(f * 2, 0.3, 'sine', 0.04, null, 0.12);
      },
      chop() {
        noise(0.14, 0.22, 2200);
        tone(240, 0.12, 'square', 0.07, 110);
      },
      grow() {
        tone(523, 0.12, 'triangle', 0.08, 1046);
        tone(784, 0.12, 'triangle', 0.06, 1568, 0.06);
      },
      miss() {
        tone(320, 0.45, 'sawtooth', 0.14, 60);
        noise(0.45, 0.3, 700);
      },
      shield() {
        tone(880, 0.1, 'square', 0.08, 440);
        tone(660, 0.2, 'triangle', 0.1, 990, 0.08);
      },
      item(kind) {
        const seq = kind === 'widen' ? [392, 523, 659, 784] : [660, 880, 1320];
        seq.forEach((f, i) => tone(f, 0.12, 'square', 0.07, f * 1.01, i * 0.06));
      },
      fever() {
        [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.16, 'sawtooth', 0.07, f, i * 0.05));
        noise(0.4, 0.2, 3000, 0.1);
      },
      stage() {
        tone(440, 0.12, 'triangle', 0.1, 880);
        tone(660, 0.18, 'triangle', 0.1, 1320, 0.1);
      },
      bonus() {
        [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.12, 'square', 0.06, f, i * 0.07));
      },
      coin() {
        tone(1318, 0.07, 'square', 0.06);
        tone(1760, 0.12, 'square', 0.05, null, 0.06);
      },
      over() {
        [523, 392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, f * 0.98, i * 0.18));
      },
      click() {
        tone(800, 0.05, 'square', 0.06, 1000);
      },
      close() {
        try { if (ctx) ctx.close(); } catch (e) {}
        ctx = null;
      }
    };
  }

  // ------------------------------------------------------------
  // 배경: 3겹 시차 별 + 별가루 + 스카이라인 2겹 + 행성
  // ------------------------------------------------------------
  function createBackground() {
    const layers = [
      { n: 70, f: 0.05, size: [0.6, 1.2], alpha: 0.4, stars: [] },
      { n: 45, f: 0.15, size: [1.0, 1.8], alpha: 0.65, stars: [] },
      { n: 24, f: 0.32, size: [1.6, 2.8], alpha: 0.95, stars: [] }
    ];
    layers.forEach((L) => {
      for (let i = 0; i < L.n; i++) {
        L.stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          s: rand(L.size[0], L.size[1]),
          tw: Math.random() * TAU,
          hue: pick([190, 300, 50, 160, 260])
        });
      }
    });

    function makeSkyline(minH, maxH) {
      const arr = [];
      let bx = -10;
      while (bx < W + 10) {
        const bw = rand(28, 70);
        arr.push({
          x: bx,
          w: bw,
          h: rand(minH, maxH),
          hue: pick([190, 300, 260, 200]),
          seed: Math.random() * 1000
        });
        bx += bw + rand(2, 8);
      }
      return arr;
    }
    const farCity = makeSkyline(80, 240);
    const nearCity = makeSkyline(40, 150);

    const dust = [];
    for (let i = 0; i < 34; i++) {
      dust.push({ x: Math.random() * W, y: Math.random() * H, vx: rand(-8, 8), vy: rand(-14, -4), a: Math.random() * TAU });
    }

    function update(dt, boost) {
      layers.forEach((L) => {
        L.stars.forEach((s) => {
          s.tw += dt * 3;
        });
      });
      dust.forEach((d) => {
        d.x += d.vx * dt * boost;
        d.y += d.vy * dt * boost;
        d.a += dt;
        if (d.y < -10) {
          d.y = H + 10;
          d.x = Math.random() * W;
        }
        if (d.x < -10) d.x = W + 10;
        if (d.x > W + 10) d.x = -10;
      });
    }

    function drawCity(g, arr, baseY, alpha, lit, t) {
      if (baseY - 260 > H) return;
      g.save();
      g.globalAlpha = alpha;
      for (const b of arr) {
        const top = baseY - b.h;
        g.fillStyle = '#07051a';
        g.fillRect(b.x, top, b.w, b.h + 400);
        g.strokeStyle = `hsla(${b.hue},100%,60%,0.55)`;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(b.x, baseY);
        g.lineTo(b.x, top);
        g.lineTo(b.x + b.w, top);
        g.lineTo(b.x + b.w, baseY);
        g.stroke();
        if (lit) {
          for (let wy = top + 10; wy < baseY - 6; wy += 14) {
            for (let wx = b.x + 6; wx < b.x + b.w - 6; wx += 10) {
              const on = Math.sin(b.seed + wx * 0.7 + wy * 1.3 + Math.floor(t * 0.5)) > 0.35;
              if (!on) continue;
              g.fillStyle = `hsla(${b.hue},100%,70%,0.5)`;
              g.fillRect(wx, wy, 4, 5);
            }
          }
        }
      }
      g.restore();
    }

    function draw(g, t, camY, theme) {
      const alt = clamp(camY / 3500, 0, 1);
      const grd = g.createLinearGradient(0, 0, 0, H);
      if (theme === 'fever') {
        const h = (t * 60) % 360;
        grd.addColorStop(0, `hsl(${h},70%,10%)`);
        grd.addColorStop(1, `hsl(${(h + 80) % 360},70%,7%)`);
      } else if (theme === 'bonus') {
        grd.addColorStop(0, '#1d1402');
        grd.addColorStop(1, '#0b0602');
      } else {
        grd.addColorStop(0, `hsl(${250 - alt * 30},60%,${10 - alt * 6}%)`);
        grd.addColorStop(1, `hsl(${280 - alt * 40},55%,${14 - alt * 10}%)`);
      }
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);

      // 별 (시차)
      layers.forEach((L) => {
        L.stars.forEach((s) => {
          const y = (((s.y + camY * L.f) % H) + H) % H;
          const a = L.alpha * (0.6 + 0.4 * Math.sin(s.tw)) * (0.5 + alt * 0.5);
          g.fillStyle = `hsla(${s.hue},100%,80%,${a})`;
          g.fillRect(s.x, y, s.s, s.s);
        });
      });

      // 행성 (고도가 오르면 내려온다)
      const py = -260 + camY * 0.25;
      if (py > -200 && py < H + 200) {
        g.save();
        const px = W * 0.72;
        const pg = g.createRadialGradient(px - 20, py - 20, 6, px, py, 70);
        pg.addColorStop(0, '#ffb3f0');
        pg.addColorStop(0.5, '#a03bd0');
        pg.addColorStop(1, '#1a0630');
        g.shadowColor = '#ff4fd8';
        g.shadowBlur = 40;
        g.fillStyle = pg;
        g.beginPath();
        g.arc(px, py, 64, 0, TAU);
        g.fill();
        g.shadowBlur = 0;
        g.strokeStyle = 'rgba(255,200,250,0.6)';
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(px, py, 110, 22, -0.3, 0, TAU);
        g.stroke();
        g.restore();
      }

      // 스카이라인 2겹 (시차)
      drawCity(g, farCity, GROUND + camY * 0.45 + 20, 0.6, false, t);
      drawCity(g, nearCity, GROUND + camY * 0.75 + 10, 0.9, true, t);

      // 지면 + 원근 그리드
      const gy = GROUND + camY;
      if (gy < H + 10) {
        g.save();
        g.fillStyle = '#05030c';
        g.fillRect(0, gy, W, H - gy + 10);
        g.strokeStyle = theme === 'bonus' ? '#ffc93c' : '#3b5bff';
        g.globalAlpha = 0.25;
        g.lineWidth = 1;
        for (let i = -8; i <= 8; i++) {
          g.beginPath();
          g.moveTo(W / 2 + i * 26, gy);
          g.lineTo(W / 2 + i * 120, gy + 200);
          g.stroke();
        }
        const off = (t * 30) % 20;
        for (let j = 0; j < 8; j++) {
          const yy = gy + Math.pow((j * 20 + off) / 160, 2) * 200;
          g.beginPath();
          g.moveTo(0, yy);
          g.lineTo(W, yy);
          g.stroke();
        }
        g.globalAlpha = 1;
        g.strokeStyle = theme === 'bonus' ? '#ffe066' : '#22e6ff';
        g.shadowColor = g.strokeStyle;
        g.shadowBlur = 14;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, gy);
        g.lineTo(W, gy);
        g.stroke();
        g.restore();
      }

      // 별가루
      g.save();
      g.globalCompositeOperation = 'lighter';
      dust.forEach((d) => {
        const a = 0.2 + 0.2 * Math.sin(d.a * 3);
        g.fillStyle = theme === 'bonus' ? `rgba(255,220,120,${a})` : `rgba(160,200,255,${a})`;
        g.beginPath();
        g.arc(d.x, d.y, 1.4, 0, TAU);
        g.fill();
      });
      g.restore();
    }

    return { update, draw };
  }

  // ------------------------------------------------------------
  // 블록 그리기 (게임 + 미리보기 공용)
  // ------------------------------------------------------------
  function drawBlock(g, x, y, w, h, hue, alpha, flash, gold, rainbowT) {
    if (w <= 0) return;
    g.save();
    g.globalAlpha = alpha;
    let top;
    let mid;
    let bot;
    if (gold) {
      top = '#fff3b0';
      mid = '#ffc93c';
      bot = '#8a5600';
    } else if (rainbowT !== undefined && rainbowT !== null) {
      const hh = (rainbowT * 240 + x) % 360;
      top = `hsl(${hh},100%,78%)`;
      mid = `hsl(${hh},100%,55%)`;
      bot = `hsl(${(hh + 40) % 360},90%,28%)`;
    } else {
      top = `hsl(${hue},100%,74%)`;
      mid = `hsl(${hue},95%,52%)`;
      bot = `hsl(${hue},90%,26%)`;
    }
    const grd = g.createLinearGradient(0, y, 0, y + h);
    grd.addColorStop(0, top);
    grd.addColorStop(0.45, mid);
    grd.addColorStop(1, bot);
    g.shadowColor = mid;
    g.shadowBlur = 16;
    g.fillStyle = grd;
    g.fillRect(x, y, w, h);
    g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fillRect(x, y, w, 3);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x, y + h - 3, w, 3);
    g.strokeStyle = top;
    g.lineWidth = 1.5;
    if (w > 2) g.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    g.fillStyle = 'rgba(255,255,255,0.09)';
    for (let sx = x + 8; sx < x + w - 4; sx += 14) g.fillRect(sx, y + 6, 2, h - 12);
    if (flash > 0) {
      g.globalAlpha = alpha * clamp(flash, 0, 1);
      g.fillStyle = '#ffffff';
      g.fillRect(x, y, w, h);
    }
    g.restore();
  }

  // ------------------------------------------------------------
  // 게임 등록
  // ------------------------------------------------------------
  GameLand.register({
    id: 'neon-stacker',
    title: '네온 스태커',
    icon: '▤',
    genre: 'puzzle',
    accent: '#ffe066',
    badge: '퍼즐·타이밍',
    isNew: true,
    desc: '움직이는 네온 블록을 타이밍에 맞춰 쌓아 올려라! 퍼펙트를 이어가면 블록이 다시 넓어지고, 3스테이지마다 골드 보너스 라운드가 열린다.',
    keywords: '스태커 타워 쌓기 타이밍 퍼펙트 콤보 네온 stack tower 아케이드 오퍼스',
    best: (v) => v + '점',
    bestBetter: (v, cur) => v > cur,

    preview: (ctx, w, h, t) => {
      ctx.save();
      const grd = ctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#0d0828');
      grd.addColorStop(1, '#1a0a30');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) {
        const sx = (i * 73.3) % w;
        const sy = (i * 41.7 + t * 10 * ((i % 3) + 1)) % h;
        ctx.fillStyle = `rgba(180,220,255,${0.3 + (i % 3) * 0.2})`;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
      const bh = h * 0.07;
      const baseW = w * 0.5;
      const widths = [1, 1, 0.9, 0.9, 0.82, 0.82, 0.76];
      const offs = [0, 0, 0.05, 0.05, 0.02, 0.02, 0.04];
      const groundY = h * 0.9;
      ctx.strokeStyle = '#22e6ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.lineTo(w, groundY);
      ctx.stroke();
      for (let i = 0; i < widths.length; i++) {
        const ww = baseW * widths[i];
        const x = w / 2 - ww / 2 + offs[i] * w;
        drawBlock(ctx, x, groundY - (i + 1) * bh, ww, bh, hueFor(i), 1, 0, false);
      }
      const mw = baseW * 0.76;
      const mx = w / 2 - mw / 2 + Math.sin(t * 2.2) * w * 0.3;
      const my = groundY - (widths.length + 2) * bh;
      for (let k = 3; k >= 1; k--) {
        drawBlock(ctx, mx - Math.cos(t * 2.2) * k * 6, my, mw, bh, hueFor(widths.length), 0.15, 0, false);
      }
      drawBlock(ctx, mx, my, mw, bh, hueFor(widths.length), 1, 0, false);
      ctx.fillStyle = '#ffe066';
      ctx.shadowColor = '#ffe066';
      ctx.shadowBlur = 12;
      ctx.font = `900 ${Math.floor(h * 0.09)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('NEON STACKER', w / 2, h * 0.14);
      ctx.restore();
    },

    create: (root, api) => {
      api = api || {};
      /* 포털 🔊/🔇 토글을 따르도록 app.js SFX 객체 메서드로 연결(문자열 호출 아님) */
      const SFX_MAP = { start: 'count', win: 'win', gameover: 'lose', fever: 'fever', powerup: 'power', click: 'click' };
      const sfxPortal = (name) => {
        if (mode === 'title') return;
        const fn = SFX_MAP[name];
        if (!fn) return;
        try {
          const S = api.sfx;
          if (!S || typeof S !== 'object') return;
          if (fn === 'count') S.count(true);
          else if (typeof S[fn] === 'function') S[fn]();
        } catch (e) {}
      };
      const synth = createSynth();

      // ---------------- DOM ----------------
      const wrap = document.createElement('div');
      wrap.style.cssText = [
        'position:relative', 'width:100%', 'height:100%', 'display:flex',
        'align-items:center', 'justify-content:center', 'background:#05030c',
        'overflow:hidden', 'touch-action:none', 'user-select:none',
        '-webkit-user-select:none', '-webkit-tap-highlight-color:transparent'
      ].join(';');
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'display:block;touch-action:none;cursor:pointer;';
      wrap.appendChild(canvas);

      const overlay = document.createElement('div');
      overlay.style.cssText = [
        'position:absolute', 'inset:0', 'display:none', 'align-items:center',
        'justify-content:center', 'background:rgba(3,2,10,0.72)',
        'backdrop-filter:blur(4px)', 'z-index:5', 'font-family:sans-serif'
      ].join(';');
      wrap.appendChild(overlay);
      root.appendChild(wrap);

      const g = canvas.getContext('2d');
      let scale = 1;
      let dpr = 1;

      function resize() {
        const rw = root.clientWidth || window.innerWidth;
        const rh = root.clientHeight || window.innerHeight;
        scale = Math.min(rw / W, rh / H);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.style.width = Math.floor(W * scale) + 'px';
        canvas.style.height = Math.floor(H * scale) + 'px';
        canvas.width = Math.round(W * scale * dpr);
        canvas.height = Math.round(H * scale * dpr);
      }
      resize();

      // ---------------- 상태 ----------------
      const bg = createBackground();
      let S = null;
      let mode = 'title';
      let rafId = 0;
      let lastTime = 0;
      let globalT = 0;
      let destroyed = false;
      let retryBtn = null;
      let overTimer = 0;

      const PAUSE_BTN = { x: W - 58, y: 14, w: 44, h: 44 };

      function reset() {
        S = {
          tower: [],
          cur: null,
          dropping: null,
          score: 0,
          floor: 0,
          stage: 1,
          stageCount: 0,
          bonus: false,
          bonusGot: 0,
          combo: 0,
          maxCombo: 0,
          perfectStreak: 0,
          perfects: 0,
          fever: 0,
          feverT: 0,
          shield: 0,
          doubleT: 0,
          slowT: 0,
          wind: 0,
          chops: [],
          particles: [],
          rings: [],
          floaters: [],
          camY: 0,
          shake: 0,
          flash: 0,
          flashColor: '#fff',
          announce: null,
          time: 0,
          spawnDelay: 0,
          dead: false,
          deathT: 0
        };
        S.tower.push({
          x: (W - BASE_W) / 2,
          w: BASE_W,
          hue: hueFor(0),
          flash: 0,
          gold: false,
          base: true
        });
        S.announce = { text: 'STAGE 1', sub: '탭해서 블록을 떨어뜨려라', t: 2.0, color: '#22e6ff' };
        spawnCur();
      }

      function top() {
        return S.tower[S.tower.length - 1];
      }

      // ---------------- 스폰 ----------------
      function chooseGimmick() {
        if (S.bonus) return 'normal';
        const s = S.stage;
        const pool = ['normal', 'normal'];
        if (s >= 2) pool.push('fast');
        if (s >= 4) pool.push('wobble');
        if (s >= 5) pool.push('wind');
        if (s >= 7) pool.push('blink');
        if (s >= 8) pool.push('fast', 'wobble', 'wind', 'blink');
        return pick(pool);
      }

      function spawnCur() {
        const n = S.tower.length;
        const prev = top();
        const w = prev.w;
        const fromLeft = n % 2 === 0;
        const gimmick = chooseGimmick();
        let speed = Math.min(560, 210 + S.floor * 4.5 + S.stage * 6);
        if (S.bonus) speed = Math.min(600, speed * 1.15);
        if (gimmick === 'fast') speed *= 1.4;
        let item = null;
        if (!S.bonus && n >= 3 && Math.random() < 0.13) item = pick(Object.keys(ITEMS));
        S.wind = gimmick === 'wind' ? pick([-1, 1]) * randi(10, 26) : 0;
        S.cur = {
          x: fromLeft ? -w * 0.3 : W - w * 0.7,
          w,
          dir: fromLeft ? 1 : -1,
          speed,
          t: 0,
          gimmick,
          item,
          hist: [],
          hue: hueFor(n)
        };
        if (gimmick !== 'normal') {
          const info = GIMMICKS[gimmick];
          floater(W / 2, floorY(n) - HOVER_GAP - 30, info.name + '!', info.color, 20);
        }
      }

      // ---------------- 이펙트 ----------------
      function burst(x, y, color, n, speed, size) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * TAU;
          const s = rand(speed * 0.3, speed);
          S.particles.push({
            x, y,
            vx: Math.cos(a) * s,
            vy: Math.sin(a) * s,
            life: rand(0.4, 0.9),
            max: 0.9,
            size: rand(size * 0.5, size),
            color
          });
        }
        if (S.particles.length > 600) S.particles.splice(0, S.particles.length - 600);
      }

      function edgeSparks(x, y, w, color) {
        for (let i = 0; i < 24; i++) {
          const side = i % 2 === 0 ? x : x + w;
          S.particles.push({
            x: side,
            y: y + rand(0, BH),
            vx: (i % 2 === 0 ? -1 : 1) * rand(60, 260),
            vy: rand(-220, -40),
            life: rand(0.4, 0.8),
            max: 0.8,
            size: rand(1.5, 3.5),
            color
          });
        }
      }

      function ring(x, y, color, maxR, width) {
        S.rings.push({ x, y, r: 6, maxR: maxR || 90, life: 0.5, max: 0.5, color, width: width || 4 });
      }

      function floater(x, y, text, color, size) {
        S.floaters.push({ x, y, text, color: color || '#fff', life: 1.1, size: size || 26, vy: -70 });
      }

      function shake(a) {
        S.shake = Math.max(S.shake, a);
      }

      function flash(color, a) {
        S.flashColor = color;
        S.flash = Math.max(S.flash, a);
      }

      function addChop(x, y, w, hue, gold, dir) {
        if (w <= 0) return;
        S.chops.push({
          x, y, w,
          vx: dir * rand(40, 120),
          vy: -rand(40, 120),
          rot: 0,
          rotV: dir * rand(1.5, 4),
          hue,
          gold,
          life: 2.2
        });
      }

      // ---------------- 점수 & 콤보 ----------------
      function multiplier() {
        return Math.min(5, 1 + S.combo * 0.25);
      }

      function addScore(base, x, y, color, tag) {
        const mult = multiplier();
        let pts = base * mult;
        if (S.doubleT > 0) pts *= 2;
        if (S.feverT > 0) pts *= 2;
        if (S.bonus) pts *= 2;
        pts = Math.round(pts);
        S.score += pts;
        floater(x, y, (tag ? tag + ' ' : '') + '+' + pts + (mult >= 3 ? '!' : ''), color, mult >= 4 ? 30 : 24);
        return pts;
      }

      function gainFever(v) {
        if (S.feverT > 0) return;
        S.fever = Math.min(100, S.fever + v);
        if (S.fever >= 100) startFever();
      }

      function startFever() {
        S.fever = 100;
        S.feverT = FEVER_TIME;
        S.announce = { text: 'FEVER!!', sub: '점수 2배 + 퍼펙트 판정 확대', t: 1.6, color: '#ff66ff' };
        flash('#ff66ff', 0.45);
        shake(10);
        ring(W / 2, CAM_ANCHOR, '#ff66ff', 420, 8);
        synth.fever();
        sfxPortal('fever');
      }

      // ---------------- 배치 판정 ----------------
      function dropBlock() {
        if (!S.cur || S.dropping || S.dead) return;
        const c = S.cur;
        S.dropping = {
          startX: c.x,
          x: c.x + S.wind,
          w: c.w,
          t: 0,
          c
        };
        S.cur = null;
      }

      function resolveDrop() {
        const d = S.dropping;
        S.dropping = null;
        const prev = top();
        const n = S.tower.length;
        const yWorld = floorY(n);
        const c = d.c;
        const gold = S.bonus;
        const tol = S.feverT > 0 ? FEVER_TOL : PERFECT_TOL;
        const diff = d.x - prev.x;
        const L = Math.max(d.x, prev.x);
        const R = Math.min(d.x + d.w, prev.x + prev.w);
        const ov = R - L;

        let placed = null;

        if (Math.abs(diff) <= tol && ov > 0) {
          // PERFECT
          placed = { x: prev.x, w: prev.w, hue: c.hue, flash: 1, gold, base: false };
          S.perfectStreak++;
          S.perfects++;
          S.combo++;
          const cx = placed.x + placed.w / 2;
          addScore(30 + n * 3, cx, yWorld - 20, '#ffe066', 'PERFECT');
          ring(cx, yWorld + BH / 2, '#ffffff', placed.w * 0.75, 5);
          ring(cx, yWorld + BH / 2, '#ffe066', placed.w * 0.55, 3);
          edgeSparks(placed.x, yWorld, placed.w, '#ffe066');
          shake(3 + Math.min(6, S.perfectStreak));
          synth.perfect(S.perfectStreak);
          sfxPortal('combo');
          gainFever(16);
          if (S.perfectStreak >= 3 && placed.w < BASE_W) {
            const grow = Math.min(14, BASE_W - placed.w);
            placed.x = clamp(placed.x - grow / 2, 0, W - placed.w - grow);
            placed.w += grow;
            floater(cx, yWorld - 52, 'GROW +' + Math.round(grow), '#7dff6a', 18);
            synth.grow();
          }
        } else if (ov >= MIN_W) {
          // 일부 겹침 -> 자르기
          S.perfectStreak = 0;
          const ratio = ov / d.w;
          placed = { x: L, w: ov, hue: c.hue, flash: 0.5, gold, base: false };
          if (d.x < prev.x) {
            addChop(d.x, yWorld, prev.x - d.x, c.hue, gold, -1);
          } else {
            addChop(prev.x + prev.w, yWorld, d.x + d.w - (prev.x + prev.w), c.hue, gold, 1);
          }
          synth.chop();
          const cx = placed.x + placed.w / 2;
          if (ratio >= GOOD_RATIO) {
            S.combo++;
            addScore(Math.round((20 + n * 2) * 1.5), cx, yWorld - 20, '#22e6ff', 'GOOD');
            gainFever(8);
            synth.place(S.combo);
          } else {
            S.combo = 0;
            addScore(10 + n, cx, yWorld - 20, '#c9d4ff');
            gainFever(3);
            synth.place(0);
          }
          burst(d.x < prev.x ? L : R, yWorld + BH / 2, `hsl(${c.hue},100%,70%)`, 14, 220, 3);
          ring(cx, yWorld + BH / 2, `hsl(${c.hue},100%,65%)`, placed.w * 0.6, 3);
          shake(2);
          sfxPortal('pop');
        } else {
          // 완전 실패
          S.perfectStreak = 0;
          S.combo = 0;
          addChop(d.x, yWorld, d.w, c.hue, gold, diff < 0 ? -1 : 1);
          if (S.bonus) {
            floater(W / 2, yWorld - 20, 'MISS', '#ff5577', 24);
            synth.chop();
            S.stageCount++;
            afterPlace();
            return;
          }
          if (S.shield > 0) {
            S.shield--;
            placed = { x: prev.x, w: prev.w, hue: c.hue, flash: 1, gold, base: false };
            ring(prev.x + prev.w / 2, yWorld + BH / 2, '#59a8ff', 200, 6);
            floater(W / 2, yWorld - 30, '실드 발동!', '#59a8ff', 26);
            synth.shield();
            sfxPortal('hit');
            flash('#59a8ff', 0.3);
          } else {
            S.dead = true;
            S.deathT = 1.3;
            synth.miss();
            sfxPortal('hit');
            shake(18);
            flash('#ff2244', 0.5);
            floater(W / 2, yWorld - 30, 'MISS!', '#ff3355', 34);
            burst(d.x + d.w / 2, yWorld + BH / 2, '#ff3355', 40, 380, 5);
            return;
          }
        }

        S.maxCombo = Math.max(S.maxCombo, S.combo);
        if (S.combo > 0 && S.combo % 10 === 0) {
          floater(W / 2, yWorld - 80, S.combo + ' COMBO!', '#ffe066', 36);
          ring(W / 2, yWorld, '#ffe066', 260, 6);
          shake(8);
        }

        S.tower.push(placed);
        S.floor = S.tower.length - 1;

        if (gold) {
          S.bonusGot++;
          synth.coin();
          burst(placed.x + placed.w / 2, yWorld, '#ffe066', 20, 300, 3);
        }

        if (c.item) activateItem(c.item, placed.x + placed.w / 2, yWorld);

        S.stageCount++;
        afterPlace();
      }

      function afterPlace() {
        if (S.stageCount >= FLOORS_PER_STAGE) {
          advanceStage();
        } else {
          spawnCur();
        }
      }

      function advanceStage() {
        const yWorld = floorY(S.tower.length) - 40;
        if (S.bonus) {
          const reward = S.bonusGot * 300;
          S.score += reward;
          floater(W / 2, yWorld, 'BONUS +' + reward, '#ffe066', 30);
          const t = top();
          if (t.w < BASE_W) {
            const add = BASE_W - t.w;
            t.x = clamp(t.x - add / 2, 0, W - BASE_W);
            t.w = BASE_W;
            t.flash = 1;
            floater(W / 2, yWorld + 40, '블록 폭 최대 회복', '#7dff6a', 20);
          }
          S.bonusGot = 0;
        } else {
          const clearBonus = 100 * S.stage;
          S.score += clearBonus;
          floater(W / 2, yWorld, 'STAGE CLEAR +' + clearBonus, '#7dff6a', 26);
        }
        S.stage++;
        S.stageCount = 0;
        S.bonus = S.stage % 3 === 0;
        if (S.bonus) {
          S.announce = { text: 'BONUS ROUND', sub: '골드 블록 8개! 실패해도 OK', t: 2.2, color: '#ffe066' };
          synth.bonus();
          sfxPortal('win');
          flash('#ffe066', 0.35);
        } else {
          S.announce = { text: 'STAGE ' + S.stage, sub: stageHint(S.stage), t: 2.0, color: '#22e6ff' };
          synth.stage();
          sfxPortal('start');
        }
        ring(W / 2, CAM_ANCHOR, S.bonus ? '#ffe066' : '#22e6ff', 360, 6);
        S.spawnDelay = 0.9;
      }

      function stageHint(s) {
        if (s === 2) return '고속 블록 등장';
        if (s === 4) return '가변 속도 블록 등장';
        if (s === 5) return '돌풍: 바람 방향을 보정하라';
        if (s === 7) return '점멸 블록 등장';
        if (s >= 8) return '모든 기믹이 섞인다';
        return '';
      }

      function activateItem(kind, x, y) {
        const info = ITEMS[kind];
        synth.item(kind);
        sfxPortal('powerup');
        ring(x, y, info.color, 220, 6);
        floater(x, y - 46, info.name, info.color, 22);
        if (kind === 'shield') {
          S.shield = Math.min(2, S.shield + 1);
        } else if (kind === 'double') {
          S.doubleT = 12;
        } else if (kind === 'slow') {
          S.slowT = 8;
        } else if (kind === 'widen') {
          const t = top();
          const nw = Math.min(BASE_W, t.w + 70);
          const add = nw - t.w;
          t.x = clamp(t.x - add / 2, 0, W - nw);
          t.w = nw;
          t.flash = 1;
          edgeSparks(t.x, floorY(S.tower.length - 1), t.w, '#ffe066');
        }
      }

      // ---------------- 메인 업데이트 ----------------
      function update(rawDt) {
        globalT += rawDt;
        bg.update(rawDt, S && S.feverT > 0 ? 3 : 1);
        if (mode !== 'play') {
          if (mode === 'over' && S) updateEffects(rawDt);
          return;
        }

        S.time += rawDt;
        const slow = S.slowT > 0 ? 0.5 : 1;

        S.doubleT = Math.max(0, S.doubleT - rawDt);
        S.slowT = Math.max(0, S.slowT - rawDt);
        if (S.announce) {
          S.announce.t -= rawDt;
          if (S.announce.t <= 0) S.announce = null;
        }
        if (S.feverT > 0) {
          S.feverT -= rawDt;
          S.fever = (S.feverT / FEVER_TIME) * 100;
          if (S.feverT <= 0) {
            S.feverT = 0;
            S.fever = 0;
            floater(W / 2, CAM_ANCHOR - 60, 'FEVER END', '#ff99ff', 22);
          }
        }

        if (S.spawnDelay > 0) {
          S.spawnDelay -= rawDt;
          if (S.spawnDelay <= 0 && !S.cur && !S.dead) spawnCur();
        }

        // 움직이는 블록
        const c = S.cur;
        if (c && S.spawnDelay <= 0) {
          let v = c.speed * slow;
          if (c.gimmick === 'wobble') v *= 0.4 + 1.05 * Math.abs(Math.sin(c.t * 2.6));
          c.t += rawDt;
          c.x += c.dir * v * rawDt;
          const Lb = -c.w * 0.35;
          const Rb = W - c.w * 0.65;
          if (c.x < Lb) {
            c.x = Lb;
            c.dir = 1;
          }
          if (c.x > Rb) {
            c.x = Rb;
            c.dir = -1;
          }
          c.hist.push(c.x);
          if (c.hist.length > 6) c.hist.shift();
        }

        // 낙하 중 블록
        if (S.dropping) {
          S.dropping.t += rawDt;
          if (S.dropping.t >= DROP_TIME) resolveDrop();
        }

        // 블록 플래시 감쇠
        for (let i = Math.max(0, S.tower.length - 12); i < S.tower.length; i++) {
          const b = S.tower[i];
          if (b.flash > 0) b.flash = Math.max(0, b.flash - rawDt * 2.5);
        }

        // 카메라
        const hoverWorld = floorY(S.tower.length) - HOVER_GAP;
        const camTarget = Math.max(0, CAM_ANCHOR - hoverWorld);
        S.camY = lerp(S.camY, camTarget, Math.min(1, rawDt * 5));

        // 사망 연출
        if (S.dead) {
          S.deathT -= rawDt;
          if (S.deathT <= 0) gameOver();
        }

        updateEffects(rawDt);
      }

      function updateEffects(dt) {
        S.shake = Math.max(0, S.shake - dt * 40);
        S.flash = Math.max(0, S.flash - dt * 1.8);

        for (const p of S.chops) {
          p.vy += 1100 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.rotV * dt;
          p.life -= dt;
        }
        S.chops = S.chops.filter((p) => p.life > 0 && p.y + S.camY < H + 200);

        for (const p of S.particles) {
          p.vx *= 0.96;
          p.vy = p.vy * 0.96 + 300 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
        }
        S.particles = S.particles.filter((p) => p.life > 0);

        for (const r of S.rings) {
          r.life -= dt;
          r.r = lerp(r.maxR, 6, Math.max(0, r.life / r.max));
        }
        S.rings = S.rings.filter((r) => r.life > 0);

        for (const f of S.floaters) {
          f.y += f.vy * dt;
          f.vy *= 0.97;
          f.life -= dt;
        }
        S.floaters = S.floaters.filter((f) => f.life > 0);
      }

      // ---------------- 렌더 ----------------
      function theme() {
        if (!S || mode === 'title') return 'normal';
        if (S.feverT > 0) return 'fever';
        if (S.bonus) return 'bonus';
        return 'normal';
      }

      function render() {
        g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
        g.clearRect(0, 0, W, H);

        if (mode === 'title') {
          bg.draw(g, globalT, 0, 'normal');
          drawTitle();
          return;
        }

        g.save();
        if (S.shake > 0) {
          g.translate(rand(-S.shake, S.shake) * 0.5, rand(-S.shake, S.shake) * 0.5);
        }
        bg.draw(g, globalT, S.camY, theme());

        g.save();
        g.translate(0, S.camY);
        drawTower();
        drawGuides();
        drawDropping();
        drawCurrent();
        drawChops();
        drawParticles();
        drawRings();
        drawFloaters();
        g.restore();
        g.restore();

        drawHUD();
        drawAnnounce();

        if (S.slowT > 0) {
          g.fillStyle = `rgba(120,255,120,${0.05 + 0.03 * Math.sin(globalT * 6)})`;
          g.fillRect(0, 0, W, H);
        }
        if (S.feverT > 0) {
          g.save();
          g.strokeStyle = `hsla(${(globalT * 200) % 360},100%,60%,0.6)`;
          g.lineWidth = 6;
          g.strokeRect(3, 3, W - 6, H - 6);
          g.restore();
        }
        if (S.flash > 0) {
          g.globalAlpha = Math.min(0.7, S.flash);
          g.fillStyle = S.flashColor;
          g.fillRect(0, 0, W, H);
          g.globalAlpha = 1;
        }
        if (S.dead) {
          const a = clamp((1.3 - S.deathT) * 0.35, 0, 0.4);
          const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.7);
          vg.addColorStop(0, 'rgba(255,0,40,0)');
          vg.addColorStop(1, `rgba(255,0,40,${a})`);
          g.fillStyle = vg;
          g.fillRect(0, 0, W, H);
        }
        if (mode === 'pause') drawPause();
      }

      function drawTitle() {
        const t = globalT;
        const groundY = GROUND;
        const widths = [250, 250, 236, 236, 220, 214, 214, 200];
        const offs = [0, 0, 7, 7, -4, 3, 3, -6];
        for (let i = 0; i < widths.length; i++) {
          const sway = Math.sin(t * 1.2 + i * 0.3) * i * 0.6;
          const x = W / 2 - widths[i] / 2 + offs[i] + sway;
          drawBlock(g, x, groundY - (i + 1) * BH, widths[i], BH, hueFor(i), 1, 0, false);
        }
        const mw = 200;
        const mx = W / 2 - mw / 2 + Math.sin(t * 2) * 140;
        const my = groundY - (widths.length + 2) * BH;
        for (let k = 4; k >= 1; k--) {
          drawBlock(g, mx - Math.cos(t * 2) * k * 10, my, mw, BH, hueFor(8), 0.12, 0, false);
        }
        drawBlock(g, mx, my, mw, BH, hueFor(8), 1, 0, false);

        g.save();
        g.textAlign = 'center';
        g.shadowColor = '#ffe066';
        g.shadowBlur = 30;
        g.fillStyle = '#fff8dc';
        g.font = '900 58px sans-serif';
        g.fillText('NEON', W / 2, 150);
        g.shadowColor = '#22e6ff';
        g.fillStyle = '#d6f8ff';
        g.fillText('STACKER', W / 2, 214);
        g.shadowBlur = 0;
        g.fillStyle = '#9fb4ff';
        g.font = '600 17px sans-serif';
        g.fillText('타이밍 맞춰 탭! 정확할수록 높이 쌓인다', W / 2, 256);
        g.font = '14px sans-serif';
        g.fillStyle = '#7f8bb8';
        g.fillText('키보드: Space / Enter / ↓ 떨어뜨리기, P 일시정지', W / 2, 292);
        const a = 0.55 + 0.45 * Math.sin(t * 4);
        g.globalAlpha = a;
        g.fillStyle = '#ffffff';
        g.font = '800 24px sans-serif';
        g.fillText('탭 / 클릭 / Enter 로 시작', W / 2, H - 50);
        g.restore();
      }

      function drawTower() {
        const fev = S.feverT > 0;
        for (let i = 0; i < S.tower.length; i++) {
          const b = S.tower[i];
          const y = floorY(i);
          const sy = y + S.camY;
          if (sy > H + BH || sy < -BH) continue;
          drawBlock(g, b.x, y, b.w, BH, b.hue, 1, b.flash, b.gold, fev && i === S.tower.length - 1 ? globalT : null);
        }
      }

      function drawGuides() {
        if (!S.cur && !S.dropping) return;
        const t = top();
        const n = S.tower.length;
        const yTop = floorY(n) - HOVER_GAP;
        const yBot = floorY(n - 1);
        g.save();
        g.setLineDash([4, 6]);
        g.strokeStyle = S.feverT > 0 ? 'rgba(255,120,255,0.5)' : 'rgba(140,220,255,0.28)';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(t.x, yTop);
        g.lineTo(t.x, yBot);
        g.moveTo(t.x + t.w, yTop);
        g.lineTo(t.x + t.w, yBot);
        g.stroke();
        g.setLineDash([]);
        g.restore();

        if (S.cur && S.cur.gimmick === 'wind' && S.wind !== 0) {
          const dir = Math.sign(S.wind);
          const cy = yTop - 26;
          g.save();
          g.strokeStyle = '#59d8ff';
          g.fillStyle = '#59d8ff';
          g.shadowColor = '#59d8ff';
          g.shadowBlur = 10;
          g.lineWidth = 2;
          for (let k = 0; k < 3; k++) {
            const ph = ((globalT * 1.5 + k / 3) % 1);
            const ax = dir > 0 ? lerp(40, W - 40, ph) : lerp(W - 40, 40, ph);
            const ay = cy - 30 + k * 12;
            g.globalAlpha = Math.sin(ph * Math.PI);
            g.beginPath();
            g.moveTo(ax - dir * 26, ay);
            g.lineTo(ax, ay);
            g.lineTo(ax - dir * 8, ay - 5);
            g.moveTo(ax, ay);
            g.lineTo(ax - dir * 8, ay + 5);
            g.stroke();
          }
          g.globalAlpha = 1;
          g.font = '800 15px sans-serif';
          g.textAlign = 'center';
          g.fillText('돌풍 ' + (dir > 0 ? '→ ' : '← ') + Math.abs(S.wind), W / 2, cy - 44);
          g.restore();
        }
      }

      function curAlpha(c) {
        if (c.gimmick !== 'blink') return 1;
        return clamp(0.5 + Math.sin(c.t * 4.2) * 1.6, 0.04, 1);
      }

      function drawCurrent() {
        const c = S.cur;
        if (!c || S.spawnDelay > 0) return;
        const y = floorY(S.tower.length) - HOVER_GAP;
        const alpha = curAlpha(c);
        const fev = S.feverT > 0 ? globalT : null;
        for (let i = 0; i < c.hist.length - 1; i++) {
          const k = (i + 1) / c.hist.length;
          drawBlock(g, c.hist[i], y, c.w, BH, c.hue, alpha * k * 0.18, 0, S.bonus, fev);
        }
        if (c.gimmick === 'blink') {
          g.save();
          g.strokeStyle = 'rgba(125,255,106,0.25)';
          g.setLineDash([3, 5]);
          g.strokeRect(c.x, y, c.w, BH);
          g.restore();
        }
        drawBlock(g, c.x, y, c.w, BH, c.hue, alpha, 0, S.bonus, fev);

        if (c.gimmick !== 'normal') {
          const info = GIMMICKS[c.gimmick];
          g.save();
          g.globalAlpha = Math.max(0.5, alpha);
          g.fillStyle = info.color;
          g.font = '800 11px sans-serif';
          g.textAlign = 'center';
          g.fillText(info.name, c.x + c.w / 2, y + BH + 14);
          g.restore();
        }

        if (c.item) {
          const info = ITEMS[c.item];
          const ix = c.x + c.w / 2;
          const iy = y - 22 + Math.sin(globalT * 5) * 3;
          g.save();
          g.shadowColor = info.color;
          g.shadowBlur = 16;
          g.fillStyle = info.color;
          g.beginPath();
          g.arc(ix, iy, 13, 0, TAU);
          g.fill();
          g.shadowBlur = 0;
          g.strokeStyle = '#ffffff';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(ix, iy, 16 + Math.sin(globalT * 6) * 2, 0, TAU);
          g.stroke();
          g.fillStyle = '#05030c';
          g.font = '900 12px sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(info.label, ix, iy + 1);
          g.restore();
        }
      }

      function drawDropping() {
        const d = S.dropping;
        if (!d) return;
        const n = S.tower.length;
        const k = clamp(d.t / DROP_TIME, 0, 1);
        const e = k * k;
        const y = lerp(floorY(n) - HOVER_GAP, floorY(n), e);
        const x = lerp(d.startX, d.x, k);
        drawBlock(g, x, y - 10, d.w, BH, d.c.hue, 0.25, 0, S.bonus);
        drawBlock(g, x, y, d.w, BH, d.c.hue, 1, 0, S.bonus, S.feverT > 0 ? globalT : null);
      }

      function drawChops() {
        for (const p of S.chops) {
          g.save();
          g.globalAlpha = clamp(p.life, 0, 1);
          g.translate(p.x + p.w / 2, p.y + BH / 2);
          g.rotate(p.rot);
          drawBlock(g, -p.w / 2, -BH / 2, p.w, BH, p.hue, 1, 0, p.gold);
          g.restore();
        }
      }

      function drawParticles() {
        g.save();
        g.globalCompositeOperation = 'lighter';
        for (const p of S.particles) {
          g.globalAlpha = clamp(p.life / p.max, 0, 1);
          g.fillStyle = p.color;
          g.beginPath();
          g.arc(p.x, p.y, p.size, 0, TAU);
          g.fill();
        }
        g.restore();
      }

      function drawRings() {
        g.save();
        for (const r of S.rings) {
          g.globalAlpha = clamp(r.life / r.max, 0, 1);
          g.strokeStyle = r.color;
          g.lineWidth = r.width * (r.life / r.max) + 0.5;
          g.shadowColor = r.color;
          g.shadowBlur = 12;
          g.beginPath();
          g.arc(r.x, r.y, r.r, 0, TAU);
          g.stroke();
        }
        g.restore();
      }

      function drawFloaters() {
        g.save();
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (const f of S.floaters) {
          const a = clamp(f.life, 0, 1);
          const pop = 1 + Math.max(0, f.life - 0.9) * 2.5;
          g.globalAlpha = a;
          g.font = `900 ${Math.floor(f.size * pop)}px sans-serif`;
          g.lineWidth = 4;
          g.strokeStyle = 'rgba(0,0,0,0.6)';
          g.strokeText(f.text, f.x, f.y);
          g.fillStyle = f.color;
          g.shadowColor = f.color;
          g.shadowBlur = 10;
          g.fillText(f.text, f.x, f.y);
          g.shadowBlur = 0;
        }
        g.restore();
      }

      function drawHUD() {
        g.save();
        g.textAlign = 'left';
        g.fillStyle = '#ffffff';
        g.shadowColor = '#ffe066';
        g.shadowBlur = 10;
        g.font = '900 30px sans-serif';
        g.fillText(S.score.toLocaleString(), 18, 46);
        g.shadowBlur = 0;
        g.font = '700 13px sans-serif';
        g.fillStyle = S.bonus ? '#ffe066' : '#8fd8ff';
        const stLabel = S.bonus ? 'BONUS ' : 'STAGE ';
        g.fillText(stLabel + S.stage + '  ·  ' + S.floor + 'F', 20, 68);

        // 스테이지 진행 점
        for (let i = 0; i < FLOORS_PER_STAGE; i++) {
          g.fillStyle = i < S.stageCount ? (S.bonus ? '#ffe066' : '#22e6ff') : 'rgba(255,255,255,0.15)';
          g.fillRect(20 + i * 14, 76, 10, 4);
        }

        // 실드
        for (let i = 0; i < S.shield; i++) {
          g.strokeStyle = '#59a8ff';
          g.shadowColor = '#59a8ff';
          g.shadowBlur = 8;
          g.lineWidth = 2.5;
          g.beginPath();
          g.arc(150 + i * 22, 74, 7, 0, TAU);
          g.stroke();
        }
        g.shadowBlur = 0;

        // 일시정지 버튼
        const pb = PAUSE_BTN;
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.strokeStyle = 'rgba(255,224,102,0.6)';
        g.lineWidth = 2;
        roundRect(pb.x, pb.y, pb.w, pb.h, 10);
        g.fill();
        g.stroke();
        g.fillStyle = '#fff6d6';
        g.fillRect(pb.x + 14, pb.y + 12, 6, 20);
        g.fillRect(pb.x + 25, pb.y + 12, 6, 20);

        // 콤보 & 배수
        const mult = multiplier();
        g.textAlign = 'right';
        if (S.combo > 0) {
          g.font = '900 22px sans-serif';
          g.fillStyle = mult >= 4 ? '#ffe066' : '#ffffff';
          g.shadowColor = '#ffe066';
          g.shadowBlur = mult >= 3 ? 14 : 0;
          g.fillText(S.combo + ' COMBO', W - 70, 36);
          g.shadowBlur = 0;
        }
        g.font = '800 15px sans-serif';
        g.fillStyle = '#ffb3f0';
        g.fillText('x' + mult.toFixed(2).replace(/0$/, ''), W - 70, 56);
        if (S.perfectStreak >= 2) {
          g.font = '800 12px sans-serif';
          g.fillStyle = '#7dff6a';
          g.fillText('PERFECT x' + S.perfectStreak, W - 70, 74);
        }

        // FEVER 게이지
        const gx = 20;
        const gy = H - 26;
        const gw = W - 40;
        g.fillStyle = 'rgba(255,255,255,0.08)';
        roundRect(gx, gy, gw, 10, 5);
        g.fill();
        const fg = g.createLinearGradient(gx, 0, gx + gw, 0);
        if (S.feverT > 0) {
          const h = (globalT * 200) % 360;
          fg.addColorStop(0, `hsl(${h},100%,60%)`);
          fg.addColorStop(1, `hsl(${(h + 120) % 360},100%,60%)`);
        } else {
          fg.addColorStop(0, '#ff4fd8');
          fg.addColorStop(1, '#ffe066');
        }
        g.fillStyle = fg;
        g.shadowColor = '#ff4fd8';
        g.shadowBlur = S.fever > 90 ? 16 : 6;
        const fw = gw * clamp(S.fever / 100, 0, 1);
        if (fw > 1) {
          roundRect(gx, gy, fw, 10, 5);
          g.fill();
        }
        g.shadowBlur = 0;
        g.font = '800 11px sans-serif';
        g.textAlign = 'left';
        g.fillStyle = '#ffd6f6';
        g.fillText(S.feverT > 0 ? 'FEVER  ' + S.feverT.toFixed(1) + 's' : 'FEVER', gx, gy - 6);

        // 버프
        let bx = W - 20;
        g.textAlign = 'right';
        g.font = '800 12px sans-serif';
        if (S.doubleT > 0) {
          g.fillStyle = '#ffaa22';
          g.fillText('x2 ' + S.doubleT.toFixed(1), bx, gy - 6);
          bx -= 70;
        }
        if (S.slowT > 0) {
          g.fillStyle = '#a6ff5c';
          g.fillText('SLOW ' + S.slowT.toFixed(1), bx, gy - 6);
        }
        g.restore();
      }

      function drawAnnounce() {
        const a = S.announce;
        if (!a) return;
        const k = clamp(a.t, 0, 1);
        const sc = 1 + Math.max(0, a.t - 1.6) * 1.5;
        g.save();
        g.globalAlpha = k;
        g.translate(W / 2, H * 0.2);
        g.scale(sc, sc);
        g.textAlign = 'center';
        g.font = '900 46px sans-serif';
        g.shadowColor = a.color;
        g.shadowBlur = 24;
        g.fillStyle = '#ffffff';
        g.fillText(a.text, 0, 0);
        g.shadowBlur = 0;
        if (a.sub) {
          g.font = '600 16px sans-serif';
          g.fillStyle = a.color;
          g.fillText(a.sub, 0, 32);
        }
        g.restore();
      }

      function drawPause() {
        g.save();
        g.fillStyle = 'rgba(3,2,10,0.7)';
        g.fillRect(0, 0, W, H);
        g.textAlign = 'center';
        g.fillStyle = '#ffffff';
        g.shadowColor = '#ffe066';
        g.shadowBlur = 20;
        g.font = '900 48px sans-serif';
        g.fillText('PAUSED', W / 2, H / 2 - 20);
        g.shadowBlur = 0;
        g.font = '600 18px sans-serif';
        g.fillStyle = '#9fb4ff';
        g.fillText('탭하거나 P 키로 계속', W / 2, H / 2 + 24);
        g.restore();
      }

      function roundRect(x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        g.beginPath();
        g.moveTo(x + r, y);
        g.lineTo(x + w - r, y);
        g.quadraticCurveTo(x + w, y, x + w, y + r);
        g.lineTo(x + w, y + h - r);
        g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        g.lineTo(x + r, y + h);
        g.quadraticCurveTo(x, y + h, x, y + h - r);
        g.lineTo(x, y + r);
        g.quadraticCurveTo(x, y, x + r, y);
        g.closePath();
      }

      // ---------------- 게임 흐름 ----------------
      function startGame() {
        synth.ensure();
        synth.click();
        try { if (typeof api.addPlay === 'function') api.addPlay(); } catch (e) {}
        clearTimeout(overTimer);
        if (retryBtn) retryBtn.removeEventListener('click', onRetry);
        retryBtn = null;
        overlay.style.display = 'none';
        overlay.innerHTML = '';
        reset();
        mode = 'play';
        sfxPortal('start');
      }

      function togglePause() {
        if (mode === 'play') {
          mode = 'pause';
          sfxPortal('click');
        } else if (mode === 'pause') {
          mode = 'play';
          lastTime = performance.now();
          sfxPortal('click');
        }
      }

      function gameOver() {
        if (mode === 'over') return;
        mode = 'over';
        synth.over();
        sfxPortal('gameover');
        const score = S.score;
        const coins = Math.min(40, Math.max(1, Math.floor(score / 100)));
        let isBest = false;
        try {
          if (typeof api.getBest === 'function') {
            const prev = api.getBest() || 0;
            isBest = score > prev;
          }
        } catch (e) {}
        try { if (typeof api.setBest === 'function') api.setBest(score); } catch (e) {}
        try { if (typeof api.addCoins === 'function') api.addCoins(coins, '네온 스태커 ' + score + '점'); } catch (e) {}
        overTimer = setTimeout(() => {
          if (!destroyed && mode === 'over') showResult(score, coins, isBest);
        }, 600);
      }

      function showResult(score, coins, isBest) {
        overlay.innerHTML = '';
        overlay.style.display = 'flex';
        const card = document.createElement('div');
        card.style.cssText = [
          'width:min(86%,360px)', 'padding:28px 22px', 'border-radius:20px',
          'background:linear-gradient(160deg,#1a1430,#0a0718)',
          'border:2px solid rgba(255,224,102,0.5)',
          'box-shadow:0 0 40px rgba(255,224,102,0.22),inset 0 0 30px rgba(34,230,255,0.08)',
          'color:#fff', 'text-align:center'
        ].join(';');
        const rows = [
          ['최고 층수', S.floor + 'F'],
          ['도달 스테이지', S.stage],
          ['퍼펙트', S.perfects],
          ['최대 콤보', S.maxCombo],
          ['획득 코인', '+' + coins]
        ];
        card.innerHTML =
          '<div style="font:900 28px sans-serif;letter-spacing:2px;color:#ffe066;text-shadow:0 0 14px #ffe066">TOWER FALL</div>' +
          (isBest ? '<div style="margin-top:6px;font:800 14px sans-serif;color:#7dff6a">NEW BEST!</div>' : '') +
          '<div style="margin:16px 0 4px;font:600 13px sans-serif;color:#9fb4ff">SCORE</div>' +
          '<div style="font:900 44px sans-serif;color:#fff;text-shadow:0 0 18px #22e6ff">' + score.toLocaleString() + '</div>' +
          '<div style="margin:18px 0;display:grid;grid-template-columns:1fr auto;gap:8px 12px;font:600 15px sans-serif;text-align:left">' +
          rows.map((r) => '<div style="color:#9fb4ff">' + r[0] + '</div><div style="color:#fff;text-align:right">' + r[1] + '</div>').join('') +
          '</div>';
        const btn = document.createElement('button');
        btn.textContent = '다시하기';
        btn.style.cssText = [
          'width:100%', 'padding:14px', 'border:none', 'border-radius:12px',
          'font:900 18px sans-serif', 'color:#05030c', 'cursor:pointer',
          'background:linear-gradient(90deg,#ffe066,#22e6ff)',
          'box-shadow:0 0 20px rgba(255,224,102,0.5)'
        ].join(';');
        btn.addEventListener('click', onRetry);
        card.appendChild(btn);
        overlay.appendChild(card);
        retryBtn = btn;
      }

      function onRetry(e) {
        if (e) e.stopPropagation();
        startGame();
      }

      // ---------------- 입력 ----------------
      function inPauseBtn(e) {
        const rect = canvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * W;
        const y = ((e.clientY - rect.top) / rect.height) * H;
        const pb = PAUSE_BTN;
        return x >= pb.x - 8 && x <= pb.x + pb.w + 8 && y >= pb.y - 8 && y <= pb.y + pb.h + 8;
      }

      function onPointerDown(e) {
        e.preventDefault();
        synth.ensure();
        if (mode === 'title') {
          startGame();
          return;
        }
        if (mode === 'over') return;
        if (inPauseBtn(e) || mode === 'pause') {
          togglePause();
          return;
        }
        if (mode === 'play') dropBlock();
      }

      function isTypingTarget() {
        const a = document.activeElement;
        if (!a) return false;
        const tag = a.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable;
      }

      let keyHeld = false;
      function onKeyDown(e) {
        if (isTypingTarget()) return;
        const code = e.code;
        if (code === 'KeyP' || code === 'Escape') {
          e.preventDefault();
          togglePause();
          return;
        }
        if (code === 'Space' || code === 'Enter' || code === 'ArrowDown' || code === 'KeyS') {
          e.preventDefault();
          if (keyHeld) return;
          keyHeld = true;
          synth.ensure();
          if (mode === 'title') startGame();
          else if (mode === 'over' && overlay.style.display === 'flex') startGame();
          else if (mode === 'pause') togglePause();
          else if (mode === 'play') dropBlock();
        }
      }

      function onKeyUp(e) {
        const code = e.code;
        if (code === 'Space' || code === 'Enter' || code === 'ArrowDown' || code === 'KeyS') keyHeld = false;
      }

      function onBlur() {
        keyHeld = false;
        if (mode === 'play') togglePause();
      }

      function onVisibility() {
        if (document.hidden && mode === 'play') togglePause();
      }

      function onContextMenu(e) {
        e.preventDefault();
      }

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('contextmenu', onContextMenu);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVisibility);
      let ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(resize);
        ro.observe(root);
      }

      // ---------------- 루프 ----------------
      function frame(now) {
        if (destroyed) return;
        const dt = Math.min(0.033, Math.max(0, (now - (lastTime || now)) / 1000));
        lastTime = now;
        if (mode !== 'pause') update(dt);
        render();
        rafId = requestAnimationFrame(frame);
      }
      reset();
      mode = 'title';
      rafId = requestAnimationFrame(frame);

      // ---------------- 정리 ----------------
      return {
        destroy() {
          destroyed = true;
          cancelAnimationFrame(rafId);
          clearTimeout(overTimer);
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('contextmenu', onContextMenu);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('keyup', onKeyUp);
          window.removeEventListener('blur', onBlur);
          window.removeEventListener('resize', resize);
          document.removeEventListener('visibilitychange', onVisibility);
          if (ro) ro.disconnect();
          if (retryBtn) retryBtn.removeEventListener('click', onRetry);
          synth.close();
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
        pause() {
          if (mode === 'play') togglePause();
        },
        resume() {
          if (mode === 'pause') togglePause();
        },
        __qa: {
          state: function () {
            return {
              mode: mode, score: S ? S.score : 0, floor: S ? S.floor : 0, stage: S ? S.stage : 0,
              perfects: S ? S.perfects : 0, combo: S ? S.maxCombo : 0, overlay: overlay.style.display === 'flex', paused: mode === 'pause',
              curX: (S && S.cur) ? S.cur.x : null, curW: (S && S.cur) ? S.cur.w : null,
              topX: (S && S.tower.length) ? S.tower[S.tower.length - 1].x : null,
              topW: (S && S.tower.length) ? S.tower[S.tower.length - 1].w : null,
              wind: S ? S.wind : 0, dropping: !!(S && S.dropping)
            };
          },
          start: function () { startGame(); },
          forceOver: function () { if (mode === 'play') gameOver(); },
          drop: function () { if (mode === 'play') dropBlock(); },
          addScore: function (v) { if (S) S.score = v; }
        }
      };
    }
  });
})();
