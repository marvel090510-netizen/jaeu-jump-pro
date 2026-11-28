// games/grapple-run.js
// 재우의 게임랜드 - 그래플 런 (와이어 진자 러너)
(function () {
  'use strict';

  // ------------------------------------------------------------
  // 상수 & 유틸
  // ------------------------------------------------------------
  const W = 480;
  const H = 854;
  const TAU = Math.PI * 2;
  const GRAV = 1500;
  const MAX_SPEED = 1150;
  const ROPE_RANGE = 420;
  const MIN_ROPE = 70;
  const VOID_Y = H - 46;
  const CEIL_Y = 96;
  const PLAYER_R = 13;
  const MAX_LIVES = 3;
  const FEVER_TIME = 8;
  const COMBO_WINDOW = 2.2;
  const CHAIN_WINDOW = 1.5;
  const STAGE_LEN = 3000;
  const SMASH_SPEED = 650;
  const BOSS_HIT_SPEED = 420;
  const CAM_LEAD = 160;

  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const ITEMS = {
    shield: { color: '#59a8ff', label: 'S', name: '실드' },
    double: { color: '#ffaa22', label: 'x2', name: 'x2 스코어' },
    magnet: { color: '#ff66ff', label: 'M', name: '마그넷' },
    rocket: { color: '#ff5a3c', label: 'R', name: '로켓 대시' }
  };

  const ANCHOR_COLORS = {
    normal: '#22e6ff',
    moving: '#b46bff',
    crumble: '#ff9f2e'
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

    function noise(dur, vol, freq, delay, type) {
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
      f.type = type || 'lowpass';
      f.frequency.value = freq || 1200;
      const gn = c.createGain();
      gn.gain.value = vol || 0.3;
      src.connect(f);
      f.connect(gn);
      gn.connect(master);
      src.start(t0);
    }

    return {
      ensure,
      shoot() {
        tone(1400, 0.08, 'square', 0.05, 600);
        noise(0.06, 0.08, 5000, 0, 'highpass');
      },
      attach() {
        tone(320, 0.07, 'triangle', 0.12, 520);
        noise(0.04, 0.1, 2500);
      },
      release(speed) {
        const f = 300 + Math.min(speed, 1100) * 0.6;
        noise(0.18, 0.1 + Math.min(speed, 1100) / 6000, f, 0, 'bandpass');
      },
      orb(combo) {
        const f = 660 * Math.pow(2, Math.min(combo, 24) / 24);
        tone(f, 0.08, 'sine', 0.09, f * 1.5);
        tone(f * 2, 0.06, 'triangle', 0.04, null, 0.03);
      },
      chain(n) {
        const f = 440 + Math.min(n, 20) * 30;
        tone(f, 0.1, 'square', 0.06, f * 1.25);
        tone(f * 1.5, 0.12, 'square', 0.05, f * 2, 0.06);
      },
      smash() {
        noise(0.3, 0.4, 1600);
        tone(180, 0.25, 'sawtooth', 0.14, 60);
        tone(900, 0.1, 'square', 0.06, 1800, 0.02);
      },
      crumble() {
        noise(0.25, 0.25, 900);
        tone(200, 0.2, 'triangle', 0.08, 80);
      },
      laserWarn() {
        tone(1200, 0.05, 'square', 0.03);
      },
      hurt() {
        noise(0.3, 0.4, 800);
        tone(220, 0.3, 'square', 0.15, 60);
      },
      fall() {
        tone(600, 0.6, 'sawtooth', 0.12, 50);
        noise(0.5, 0.25, 400, 0.2);
      },
      item(kind) {
        const seq = kind === 'rocket' ? [262, 392, 523, 784, 1046] : [660, 880, 1320];
        seq.forEach((f, i) => tone(f, 0.12, 'square', 0.07, f * 1.01, i * 0.05));
        if (kind === 'rocket') noise(0.6, 0.25, 1400, 0.1);
      },
      shield() {
        tone(880, 0.1, 'square', 0.08, 440);
        tone(660, 0.2, 'triangle', 0.1, 990, 0.08);
      },
      fever() {
        [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.16, 'sawtooth', 0.07, f, i * 0.05));
        noise(0.4, 0.2, 3000, 0.1);
      },
      stage() {
        tone(440, 0.12, 'triangle', 0.1, 880);
        tone(660, 0.18, 'triangle', 0.1, 1320, 0.1);
      },
      bossAppear() {
        [110, 98, 82].forEach((f, i) => tone(f, 0.5, 'sawtooth', 0.16, f * 0.9, i * 0.3));
        noise(1.0, 0.2, 300, 0.1);
      },
      bossShot() {
        tone(900, 0.1, 'sine', 0.05, 300);
      },
      bossHit() {
        tone(160, 0.1, 'square', 0.14, 80);
        noise(0.15, 0.25, 2500);
      },
      bossDown() {
        noise(1.2, 0.7, 900);
        [200, 150, 100, 70].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.18, f * 0.5, i * 0.12));
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'square', 0.08, f, 0.5 + i * 0.08));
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
  // 배경: 3겹 시차 별 + 별가루 + 네온 산맥 2겹 + VOID
  // ------------------------------------------------------------
  function createBackground() {
    const layers = [
      { n: 70, f: 0.04, size: [0.6, 1.2], alpha: 0.4, stars: [] },
      { n: 45, f: 0.12, size: [1.0, 1.8], alpha: 0.65, stars: [] },
      { n: 24, f: 0.28, size: [1.6, 2.8], alpha: 0.95, stars: [] }
    ];
    layers.forEach((L) => {
      for (let i = 0; i < L.n; i++) {
        L.stars.push({
          x: Math.random() * W,
          y: Math.random() * (H - 120),
          s: rand(L.size[0], L.size[1]),
          tw: Math.random() * TAU,
          hue: pick([190, 300, 50, 160, 260])
        });
      }
    });

    function makeRidge(n, minH, maxH) {
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push(rand(minH, maxH));
      return pts;
    }
    const farRidge = makeRidge(16, 120, 260);
    const nearRidge = makeRidge(12, 60, 170);

    const dust = [];
    for (let i = 0; i < 36; i++) {
      dust.push({ x: Math.random() * W, y: Math.random() * H, vx: rand(-20, -6), vy: rand(-10, 10), a: Math.random() * TAU });
    }

    function update(dt, boost) {
      layers.forEach((L) => L.stars.forEach((s) => (s.tw += dt * 3)));
      dust.forEach((d) => {
        d.x += d.vx * dt * boost;
        d.y += d.vy * dt;
        d.a += dt;
        if (d.x < -10) {
          d.x = W + 10;
          d.y = Math.random() * H;
        }
        if (d.y < -10) d.y = H + 10;
        if (d.y > H + 10) d.y = -10;
      });
    }

    function drawRidge(g, pts, camX, f, baseY, color, fill, segW) {
      const total = pts.length - 1;
      const span = total * segW;
      const off = ((camX * f) % span + span) % span;
      g.save();
      g.beginPath();
      g.moveTo(-10, H);
      for (let rep = 0; rep < 3; rep++) {
        for (let i = 0; i <= total; i++) {
          const x = rep * span + i * segW - off;
          if (x < -segW * 2 || x > W + segW * 2) continue;
          g.lineTo(x, baseY - pts[i]);
        }
      }
      g.lineTo(W + 10, H);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.shadowColor = color;
      g.shadowBlur = 10;
      g.stroke();
      g.restore();
    }

    function draw(g, t, camX, theme) {
      const grd = g.createLinearGradient(0, 0, 0, H);
      if (theme === 'fever') {
        const h = (t * 60) % 360;
        grd.addColorStop(0, `hsl(${h},70%,10%)`);
        grd.addColorStop(1, `hsl(${(h + 80) % 360},70%,7%)`);
      } else if (theme === 'boss') {
        grd.addColorStop(0, '#1a0210');
        grd.addColorStop(1, '#07010a');
      } else {
        grd.addColorStop(0, '#070522');
        grd.addColorStop(0.6, '#140a35');
        grd.addColorStop(1, '#22072a');
      }
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);

      layers.forEach((L) => {
        L.stars.forEach((s) => {
          const x = (((s.x - camX * L.f) % W) + W) % W;
          const a = L.alpha * (0.6 + 0.4 * Math.sin(s.tw));
          g.fillStyle = `hsla(${s.hue},100%,80%,${a})`;
          g.fillRect(x, s.y, s.s, s.s);
        });
      });

      // 거대 달
      g.save();
      const mx = W * 0.75 - ((camX * 0.02) % (W * 1.6));
      const mxx = mx < -120 ? mx + W * 1.6 : mx;
      const mg = g.createRadialGradient(mxx - 20, 200, 10, mxx, 220, 80);
      mg.addColorStop(0, theme === 'boss' ? '#ffb0b0' : '#ffe0ff');
      mg.addColorStop(0.5, theme === 'boss' ? '#c0203a' : '#8a3bd0');
      mg.addColorStop(1, 'rgba(20,6,48,0)');
      g.fillStyle = mg;
      g.beginPath();
      g.arc(mxx, 220, 80, 0, TAU);
      g.fill();
      g.restore();

      const c1 = theme === 'boss' ? '#ff3355' : '#b46bff';
      const c2 = theme === 'boss' ? '#ff7799' : '#22e6ff';
      drawRidge(g, farRidge, camX, 0.15, H - 90, c1, 'rgba(14,6,36,0.95)', 70);
      drawRidge(g, nearRidge, camX, 0.4, H - 60, c2, 'rgba(8,4,22,0.98)', 90);

      // VOID (바닥 낙사 구간)
      const vg = g.createLinearGradient(0, VOID_Y - 30, 0, H);
      vg.addColorStop(0, 'rgba(255,40,90,0)');
      vg.addColorStop(0.4, 'rgba(255,40,90,0.35)');
      vg.addColorStop(1, 'rgba(120,0,40,0.9)');
      g.fillStyle = vg;
      g.fillRect(0, VOID_Y - 30, W, H - VOID_Y + 30);
      g.save();
      g.strokeStyle = '#ff3366';
      g.shadowColor = '#ff3366';
      g.shadowBlur = 16;
      g.lineWidth = 2;
      g.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = VOID_Y + Math.sin(x * 0.05 + t * 4 + camX * 0.02) * 4;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      g.restore();

      g.save();
      g.globalCompositeOperation = 'lighter';
      dust.forEach((d) => {
        const a = 0.2 + 0.2 * Math.sin(d.a * 3);
        g.fillStyle = `rgba(160,200,255,${a})`;
        g.beginPath();
        g.arc(d.x, d.y, 1.4, 0, TAU);
        g.fill();
      });
      g.restore();
    }

    return { update, draw };
  }

  // ------------------------------------------------------------
  // 공용 그리기
  // ------------------------------------------------------------
  function drawAnchorShape(g, x, y, color, t, broken, warn) {
    g.save();
    g.translate(x, y);
    g.shadowColor = color;
    g.shadowBlur = 18;
    g.strokeStyle = color;
    g.lineWidth = 3;
    g.rotate(t * 1.5);
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const px = Math.cos(a) * 15;
      const py = Math.sin(a) * 15;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();
    g.rotate(-t * 3);
    g.globalAlpha = 0.6;
    g.beginPath();
    g.arc(0, 0, 21, 0, Math.PI * 1.2);
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = warn ? (Math.sin(t * 30) > 0 ? '#ffffff' : color) : '#ffffff';
    g.beginPath();
    g.arc(0, 0, 5, 0, TAU);
    g.fill();
    if (broken) {
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-10, -6);
      g.lineTo(2, 2);
      g.lineTo(-3, 10);
      g.stroke();
    }
    g.restore();
  }

  function drawRunner(g, x, y, ang, color, t, scale) {
    const s = scale || 1;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.scale(s, s);
    g.shadowColor = color;
    g.shadowBlur = 20;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(16, 0);
    g.lineTo(-10, -11);
    g.lineTo(-5, 0);
    g.lineTo(-10, 11);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(4, 0, 4, 0, TAU);
    g.fill();
    g.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 20)})`;
    g.beginPath();
    g.arc(-8, 0, 3, 0, TAU);
    g.fill();
    g.restore();
  }

  // ------------------------------------------------------------
  // 게임 등록
  // ------------------------------------------------------------
  GameLand.register({
    id: 'grapple-run',
    title: '그래플 런',
    icon: '↗',
    genre: 'action',
    accent: '#b46bff',
    badge: '액션·스윙',
    isNew: true,
    desc: '꾹 눌러 와이어를 걸고, 떼서 날아올라라! 진자 운동으로 가속하며 드론과 레이저를 피하고, 3스테이지마다 나타나는 보스를 몸통 박치기로 쓰러뜨리자.',
    keywords: '그래플 와이어 러너 진자 스윙 네온 보스 러시 grapple swing runner 액션 아케이드 오퍼스',
    best: (v) => v + '점',
    bestBetter: (v, cur) => v > cur,

    preview: (ctx, w, h, t) => {
      ctx.save();
      const grd = ctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#070522');
      grd.addColorStop(1, '#22072a');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) {
        const sx = ((i * 73.3 - t * 15 * ((i % 3) + 1)) % w + w) % w;
        const sy = (i * 41.7) % h;
        ctx.fillStyle = `rgba(180,220,255,${0.3 + (i % 3) * 0.2})`;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
      const s = Math.min(w, h) / 200;
      const ax = w * 0.5;
      const ay = h * 0.22;
      const L = h * 0.45;
      const ang = Math.sin(t * 2.2) * 0.9;
      const px = ax + Math.sin(ang) * L;
      const py = ay + Math.cos(ang) * L;
      for (let k = 1; k <= 8; k++) {
        const a2 = Math.sin((t - k * 0.03) * 2.2) * 0.9;
        ctx.fillStyle = `rgba(180,107,255,${0.35 - k * 0.04})`;
        ctx.beginPath();
        ctx.arc(ax + Math.sin(a2) * L, ay + Math.cos(a2) * L, 7 * s - k * 0.5 * s, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(220,240,255,0.9)';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(px, py);
      ctx.stroke();
      drawAnchorShape(ctx, ax, ay, '#22e6ff', t, false, false);
      drawAnchorShape(ctx, w * 0.15, h * 0.3, '#b46bff', t, false, false);
      drawAnchorShape(ctx, w * 0.85, h * 0.28, '#ff9f2e', t, false, false);
      drawRunner(ctx, px, py, Math.cos(t * 2.2) > 0 ? 0 : Math.PI, '#b46bff', t, s * 0.9);
      ctx.fillStyle = '#b46bff';
      ctx.shadowColor = '#b46bff';
      ctx.shadowBlur = 12;
      ctx.font = `900 ${Math.floor(18 * s)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('GRAPPLE RUN', w / 2, h * 0.93);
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
      let holding = false;
      let pointerId = null;
      let keyHolding = false;

      const PAUSE_BTN = { x: W - 58, y: 14, w: 44, h: 44 };

      function reset() {
        S = {
          p: {
            x: 120, y: 300, vx: 260, vy: -60,
            trail: [], hooked: null, ropeLen: 0, ropeAnim: 0,
            ang: 0
          },
          camX: 0,
          startX: 120,
          anchors: [],
          hazards: [],
          orbs: [],
          items: [],
          shots: [],
          debris: [],
          particles: [],
          rings: [],
          floaters: [],
          boss: null,
          bossStage: false,
          genX: 40,
          lastAX: 40,
          lastAY: 220,
          dist: 0,
          distScored: 0,
          stage: 1,
          stageEnd: STAGE_LEN,
          score: 0,
          lives: MAX_LIVES,
          combo: 0,
          maxCombo: 0,
          comboT: 0,
          chains: 0,
          smashes: 0,
          orbsGot: 0,
          releaseT: 99,
          fever: 0,
          feverT: 0,
          shield: 0,
          doubleT: 0,
          magnetT: 0,
          rocketT: 0,
          invT: 0,
          shake: 0,
          flash: 0,
          flashColor: '#fff',
          announce: { text: 'STAGE 1', sub: '꾹 눌러 와이어, 떼서 점프!', t: 2.2, color: '#b46bff' },
          aim: null,
          time: 0,
          dead: false,
          deathT: 0,
          bossKills: 0,
          maxSpeed: 0
        };
        // 시작 앵커 (바로 매달린 상태)
        S.anchors.push(makeAnchor(170, 170, 'normal'));
        S.lastAX = 170;
        S.lastAY = 170;
        S.genX = 170;
        genUntil(W * 2);
        hook(S.anchors[0], true);
      }

      // ---------------- 생성 ----------------
      function makeAnchor(x, y, type) {
        return {
          x, y, baseY: y, type,
          ph: Math.random() * TAU,
          amp: rand(50, 90),
          crumbleT: -1,
          broken: false,
          spin: Math.random() * TAU
        };
      }

      function genStep() {
        const st = S.stage;
        const x = S.genX + rand(165, 235);
        const y = rand(150, 360);
        let type = 'normal';
        const r = Math.random();
        if (st >= 2 && r < 0.18) type = 'crumble';
        else if (st >= 3 && r < 0.38) type = 'moving';
        S.anchors.push(makeAnchor(x, y, type));

        // 오브 아치
        const amp = rand(130, 190);
        const n = randi(3, 5);
        const gold = Math.random() < 0.08;
        for (let k = 1; k <= n; k++) {
          const t = k / (n + 1);
          const ox = lerp(S.lastAX, x, t);
          const oy = Math.min(VOID_Y - 80, lerp(S.lastAY, y, t) + Math.sin(t * Math.PI) * amp + 60);
          S.orbs.push({ x: ox, y: oy, r: gold ? 12 : 9, gold, ph: Math.random() * TAU, dead: false });
        }

        // 위험 요소
        const mid = (S.lastAX + x) / 2;
        if (!S.bossStage && x > 900) {
          const chance = Math.min(0.75, 0.28 + st * 0.06);
          if (Math.random() < chance) {
            const pool = ['drone', 'mine'];
            if (st >= 2) pool.push('laser');
            if (st >= 4) pool.push('drone', 'laser');
            const kind = pick(pool);
            if (kind === 'drone') {
              S.hazards.push({
                type: 'drone', x: mid + rand(-30, 30), y: 0, baseY: rand(320, 560),
                ph: Math.random() * TAU, amp: rand(40, 90), r: 17, dead: false, hist: []
              });
            } else if (kind === 'mine') {
              S.hazards.push({
                type: 'mine', x: mid + rand(-20, 20), y: rand(430, 640), r: 15, dead: false, spin: 0
              });
            } else {
              const gapH = Math.max(150, 220 - st * 6);
              S.hazards.push({
                type: 'laser', x: mid, gapY: rand(300, 560), gapH,
                period: rand(2.2, 3.0), ph: Math.random() * 3, dead: false, warned: false
              });
            }
          }
        }

        // 아이템
        if (Math.random() < 0.07) {
          S.items.push({
            x: mid, y: clamp(y + rand(150, 220), 200, VOID_Y - 120),
            kind: pick(Object.keys(ITEMS)), ph: Math.random() * TAU, dead: false
          });
        }

        S.lastAX = x;
        S.lastAY = y;
        S.genX = x;
      }

      function genUntil(x) {
        let guard = 0;
        while (S.genX < x && guard++ < 50) genStep();
      }

      // ---------------- 와이어 ----------------
      function findAnchor() {
        const p = S.p;
        let best = null;
        let bestScore = 1e9;
        for (const a of S.anchors) {
          if (a.broken) continue;
          const dx = a.x - p.x;
          const dy = a.y - p.y;
          if (dx < -40 || dx > ROPE_RANGE) continue;
          if (dy > 10) continue;
          const d = Math.hypot(dx, dy);
          if (d > ROPE_RANGE || d < 40) continue;
          const sc = d - dx * 0.7;
          if (sc < bestScore) {
            bestScore = sc;
            best = a;
          }
        }
        return best;
      }

      function hook(a, silent) {
        const p = S.p;
        p.hooked = a;
        p.ropeLen = Math.max(MIN_ROPE, Math.hypot(a.x - p.x, a.y - p.y));
        p.ropeAnim = silent ? 1 : 0;
        if (a.type === 'crumble' && a.crumbleT < 0) a.crumbleT = 1.0;
        if (silent) return;
        synth.shoot();
        synth.attach();
        ring(a.x, a.y, ANCHOR_COLORS[a.type], 40, 3);
        if (S.releaseT < CHAIN_WINDOW) {
          S.chains++;
          registerCombo(8);
          addScore(40, p.x, p.y - 30, '#b46bff', 'CHAIN');
          synth.chain(S.combo);
        }
      }

      function unhook() {
        const p = S.p;
        if (!p.hooked) return;
        p.hooked = null;
        S.releaseT = 0;
        const sp = Math.hypot(p.vx, p.vy);
        synth.release(sp);
        if (sp > 700) {
          burst(p.x, p.y, '#e0c8ff', 10, 200, 2.5);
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
        if (S.particles.length > 700) S.particles.splice(0, S.particles.length - 700);
      }

      function ring(x, y, color, maxR, width) {
        S.rings.push({ x, y, r: 6, maxR: maxR || 90, life: 0.5, max: 0.5, color, width: width || 4 });
      }

      function floater(x, y, text, color, size) {
        S.floaters.push({ x, y, text, color: color || '#fff', life: 1.1, size: size || 24, vy: -70 });
      }

      function shake(a) {
        S.shake = Math.max(S.shake, a);
      }

      function flash(color, a) {
        S.flashColor = color;
        S.flash = Math.max(S.flash, a);
      }

      // ---------------- 점수 & 콤보 ----------------
      function multiplier() {
        return Math.min(5, 1 + Math.floor(S.combo / 4) * 0.5);
      }

      function addScore(base, x, y, color, tag) {
        const mult = multiplier();
        let pts = base * mult;
        if (S.doubleT > 0) pts *= 2;
        if (S.feverT > 0) pts *= 2;
        pts = Math.round(pts);
        S.score += pts;
        floater(x, y, (tag ? tag + ' ' : '') + '+' + pts + (mult >= 3 ? '!' : ''), color, mult >= 4 ? 28 : 22);
        return pts;
      }

      function registerCombo(feverGain) {
        S.combo++;
        S.maxCombo = Math.max(S.maxCombo, S.combo);
        S.comboT = COMBO_WINDOW;
        if (S.feverT <= 0) {
          S.fever = Math.min(100, S.fever + feverGain);
          if (S.fever >= 100) startFever();
        }
        if (S.combo % 15 === 0) {
          floater(S.p.x, S.p.y - 80, S.combo + ' COMBO!', '#ffe066', 34);
          ring(S.p.x, S.p.y, '#ffe066', 200, 5);
          shake(7);
          sfxPortal('combo');
        }
      }

      function startFever() {
        S.fever = 100;
        S.feverT = FEVER_TIME;
        S.announce = { text: 'FEVER!!', sub: '점수 2배, 장애물 파괴, 자동 마그넷', t: 1.6, color: '#ff66ff' };
        flash('#ff66ff', 0.45);
        shake(10);
        ring(S.p.x, S.p.y, '#ff66ff', 420, 8);
        synth.fever();
        sfxPortal('fever');
      }

      function invincible() {
        return S.invT > 0 || S.rocketT > 0;
      }

      // ---------------- 피해 ----------------
      function damage(x, y) {
        if (S.dead || S.invT > 0 || S.rocketT > 0) return false;
        if (S.shield > 0) {
          S.shield--;
          S.invT = 1.0;
          ring(S.p.x, S.p.y, '#59a8ff', 140, 6);
          floater(S.p.x, S.p.y - 30, '실드 방어!', '#59a8ff', 22);
          synth.shield();
          sfxPortal('hit');
          return false;
        }
        S.lives--;
        S.invT = 1.6;
        S.combo = 0;
        S.comboT = 0;
        shake(16);
        flash('#ff2244', 0.4);
        burst(x, y, '#ff3355', 30, 320, 4);
        ring(x, y, '#ff3355', 120, 5);
        synth.hurt();
        sfxPortal('hit');
        if (S.lives <= 0) killPlayer();
        return true;
      }

      function killPlayer() {
        S.dead = true;
        S.deathT = 1.4;
        S.p.hooked = null;
        burst(S.p.x, S.p.y, '#b46bff', 60, 500, 5);
        ring(S.p.x, S.p.y, '#ffffff', 260, 8);
      }

      function fallIntoVoid() {
        const p = S.p;
        synth.fall();
        burst(p.x, VOID_Y, '#ff3366', 40, 380, 5);
        ring(p.x, VOID_Y, '#ff3366', 160, 6);
        if (S.shield > 0) {
          S.shield--;
          floater(p.x, VOID_Y - 60, '실드 구조!', '#59a8ff', 22);
          synth.shield();
        } else {
          S.lives--;
          S.combo = 0;
          S.comboT = 0;
          shake(18);
          flash('#ff2244', 0.45);
          sfxPortal('hit');
          if (S.lives <= 0) {
            killPlayer();
            return;
          }
        }
        respawn();
      }

      function respawn() {
        const p = S.p;
        p.x = S.camX + CAM_LEAD;
        p.y = 240;
        p.vx = 320;
        p.vy = -80;
        p.trail.length = 0;
        S.invT = 2.0;
        S.hazards.forEach((h) => {
          if (Math.abs(h.x - p.x) < 260) h.dead = true;
        });
        let a = findAnchor();
        if (!a) {
          a = makeAnchor(p.x + 140, 160, 'normal');
          S.anchors.push(a);
        }
        hook(a, true);
        ring(p.x, p.y, '#b46bff', 120, 5);
        floater(p.x, p.y - 40, 'RESPAWN', '#b46bff', 22);
      }

      // ---------------- 아이템 ----------------
      function activateItem(kind, x, y) {
        const info = ITEMS[kind];
        synth.item(kind);
        sfxPortal('powerup');
        ring(x, y, info.color, 200, 6);
        floater(x, y - 40, info.name, info.color, 22);
        if (kind === 'shield') S.shield = Math.min(2, S.shield + 1);
        else if (kind === 'double') S.doubleT = 12;
        else if (kind === 'magnet') S.magnetT = 10;
        else if (kind === 'rocket') {
          S.rocketT = 3;
          S.p.hooked = null;
          flash('#ff5a3c', 0.3);
          shake(8);
        }
        S.score += 50;
      }

      // ---------------- 보스 ----------------
      function spawnBoss() {
        const lvl = Math.floor(S.stage / 3);
        S.boss = {
          sx: W + 120,
          targetSx: W - 110,
          y: 320,
          r: 54,
          hp: 6 + lvl * 3,
          maxHp: 6 + lvl * 3,
          t: 0,
          shotT: 2.2,
          hitCd: 0,
          hitFlash: 0,
          level: lvl,
          phase: 0,
          dying: 0,
          spin: 0
        };
        S.hazards.forEach((h) => (h.dead = true));
        S.announce = { text: 'BOSS  WARDEN', sub: '빠른 속도로 몸통에 돌진하라!', t: 2.4, color: '#ff3355' };
        synth.bossAppear();
        sfxPortal('start');
        flash('#ff3355', 0.3);
      }

      function bossWorldX() {
        return S.camX + S.boss.sx;
      }

      function updateBoss(dt) {
        const b = S.boss;
        if (!b) return;
        b.t += dt;
        b.spin += dt * (1.5 + (1 - b.hp / b.maxHp) * 2);
        b.hitCd = Math.max(0, b.hitCd - dt);
        b.hitFlash = Math.max(0, b.hitFlash - dt);
        const bx = bossWorldX();

        if (b.dying > 0) {
          b.dying -= dt;
          if (Math.random() < 0.5) {
            burst(bx + rand(-50, 50), b.y + rand(-50, 50), pick(['#ff3355', '#ffe066']), 6, 300, 5);
          }
          if (b.dying <= 0) {
            S.boss = null;
            S.bossStage = false;
            S.stage++;
            S.stageEnd = S.dist + STAGE_LEN;
            S.announce = { text: 'STAGE ' + S.stage, sub: '보스 격파! 다시 달려라', t: 2.0, color: '#7dff6a' };
            synth.stage();
          }
          return;
        }

        b.sx = lerp(b.sx, b.targetSx + Math.sin(b.t * 0.9) * 20, Math.min(1, dt * 1.5));
        b.y = 300 + Math.sin(b.t * 1.1) * 150;
        const ratio = b.hp / b.maxHp;
        b.phase = ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;

        b.shotT -= dt;
        if (b.shotT <= 0 && b.sx < W) {
          b.shotT = [1.7, 1.3, 1.0][b.phase] - Math.min(0.4, b.level * 0.06);
          synth.bossShot();
          const p = S.p;
          const base = Math.atan2(p.y - b.y, p.x - bx);
          if (b.phase === 0) {
            addShot(bx, b.y, base, 300);
          } else if (b.phase === 1) {
            for (let i = -1; i <= 1; i++) addShot(bx, b.y, base + i * 0.28, 280);
          } else {
            const n = 10;
            for (let i = 0; i < n; i++) addShot(bx, b.y, b.t + (i / n) * TAU, 220);
          }
        }

        // 충돌
        const p = S.p;
        const d = Math.hypot(p.x - bx, p.y - b.y);
        if (d < b.r + PLAYER_R) {
          const sp = Math.hypot(p.vx, p.vy);
          if ((sp > BOSS_HIT_SPEED || S.rocketT > 0 || S.feverT > 0) && b.hitCd <= 0) {
            hitBoss(S.feverT > 0 || S.rocketT > 0 ? 2 : 1, p.x, p.y);
            b.hitCd = 0.5;
          } else if (b.hitCd <= 0) {
            damage(p.x, p.y);
          }
          const nx = (p.x - bx) / (d || 1);
          const ny = (p.y - b.y) / (d || 1);
          p.x = bx + nx * (b.r + PLAYER_R + 2);
          p.y = b.y + ny * (b.r + PLAYER_R + 2);
          p.vx = -Math.abs(p.vx) * 0.45 - 220;
          p.vy = -320;
          p.hooked = null;
          S.rocketT = 0;
        }
      }

      function addShot(x, y, ang, sp) {
        S.shots.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 10, dead: false, hist: [], spin: 0 });
      }

      function hitBoss(dmg, x, y) {
        const b = S.boss;
        b.hp -= dmg;
        b.hitFlash = 0.15;
        synth.bossHit();
        shake(12);
        burst(x, y, '#ff7799', 30, 400, 5);
        ring(bossWorldX(), b.y, '#ff3355', b.r + 60, 6);
        addScore(300, x, y - 30, '#ff7799', 'HIT');
        registerCombo(10);
        if (b.hp <= 0) {
          b.dying = 1.6;
          S.shots.forEach((s) => (s.dead = true));
          synth.bossDown();
          sfxPortal('win');
          shake(28);
          flash('#ffffff', 0.8);
          const bonus = 3000 * b.level;
          S.score += bonus;
          S.bossKills++;
          const bx = bossWorldX();
          floater(bx - 80, b.y - 80, 'BOSS DOWN +' + bonus, '#ffe066', 30);
          for (let i = 0; i < 5; i++) {
            ring(bx, b.y, pick(['#ff3355', '#ffe066', '#22e6ff', '#ff66ff']), 200 + i * 80, 8 - i);
          }
          burst(bx, b.y, '#ff3355', 120, 700, 7);
          burst(bx, b.y, '#ffe066', 80, 500, 5);
          S.lives = Math.min(MAX_LIVES, S.lives + 1);
          floater(S.p.x, S.p.y - 60, '라이프 +1', '#7dff6a', 24);
        }
      }

      // ---------------- 스테이지 ----------------
      function checkStage() {
        if (S.bossStage) return;
        if (S.dist >= S.stageEnd) {
          const bonus = 200 * S.stage;
          S.score += bonus;
          floater(S.p.x, S.p.y - 70, 'STAGE CLEAR +' + bonus, '#7dff6a', 24);
          S.stage++;
          if (S.stage % 3 === 0) {
            S.bossStage = true;
            spawnBoss();
          } else {
            S.stageEnd = S.dist + STAGE_LEN;
            S.announce = { text: 'STAGE ' + S.stage, sub: stageHint(S.stage), t: 2.0, color: '#b46bff' };
            synth.stage();
            sfxPortal('start');
          }
        }
      }

      function stageHint(s) {
        if (s === 2) return '붕괴 앵커와 레이저 게이트 등장';
        if (s === 4) return '이동 앵커 증가, 위험 요소 강화';
        if (s >= 5) return '속도를 유지하라';
        return '';
      }

      // ---------------- 메인 업데이트 ----------------
      function update(rawDt) {
        globalT += rawDt;
        bg.update(rawDt, S && S.feverT > 0 ? 3 : 1);
        if (mode !== 'play') {
          if (mode === 'over' && S) updateEffects(rawDt);
          return;
        }
        const dt = rawDt;
        S.time += dt;
        const p = S.p;

        // 타이머
        S.doubleT = Math.max(0, S.doubleT - dt);
        S.magnetT = Math.max(0, S.magnetT - dt);
        S.invT = Math.max(0, S.invT - dt);
        S.releaseT += dt;
        if (S.announce) {
          S.announce.t -= dt;
          if (S.announce.t <= 0) S.announce = null;
        }
        if (S.comboT > 0) {
          S.comboT -= dt;
          if (S.comboT <= 0) S.combo = 0;
        }
        if (S.feverT > 0) {
          S.feverT -= dt;
          S.fever = (S.feverT / FEVER_TIME) * 100;
          if (S.feverT <= 0) {
            S.feverT = 0;
            S.fever = 0;
            floater(p.x, p.y - 50, 'FEVER END', '#ff99ff', 20);
          }
        }

        if (S.dead) {
          S.deathT -= dt;
          updateEffects(dt);
          if (S.deathT <= 0) gameOver();
          return;
        }

        // 입력 -> 와이어
        const wantHook = holding || keyHolding;
        S.aim = p.hooked ? null : findAnchor();
        if (wantHook && !p.hooked && S.rocketT <= 0 && S.aim) hook(S.aim, false);
        if (!wantHook && p.hooked) unhook();

        // 앵커 업데이트
        for (const a of S.anchors) {
          a.spin += dt;
          if (a.type === 'moving' && !a.broken) a.y = a.baseY + Math.sin(S.time * 1.6 + a.ph) * a.amp;
          if (a.crumbleT > 0 && !a.broken) {
            a.crumbleT -= dt;
            if (a.crumbleT <= 0) {
              a.broken = true;
              synth.crumble();
              burst(a.x, a.y, '#ff9f2e', 20, 260, 4);
              S.debris.push({ x: a.x, y: a.y, vy: 0, rot: 0, life: 1.5 });
              if (p.hooked === a) unhook();
            }
          }
        }

        // 물리 (서브스텝)
        const steps = 3;
        const h = dt / steps;
        for (let i = 0; i < steps; i++) physicsStep(h);
        p.ropeAnim = Math.min(1, p.ropeAnim + dt * 9);
        const sp = Math.hypot(p.vx, p.vy);
        S.maxSpeed = Math.max(S.maxSpeed, sp);
        p.ang = Math.atan2(p.vy, p.vx);
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 22) p.trail.shift();

        if (S.rocketT > 0) {
          S.rocketT -= dt;
          burst(p.x - 14, p.y, pick(['#ff5a3c', '#ffe066']), 2, 160, 3);
        }

        if (p.y > VOID_Y) {
          fallIntoVoid();
          if (S.dead) return;
        }

        // 위험 요소
        updateHazards(dt);

        // 오브
        const magnet = S.magnetT > 0 || S.feverT > 0;
        for (const o of S.orbs) {
          if (o.dead) continue;
          o.ph += dt * 4;
          const dx = p.x - o.x;
          const dy = p.y - o.y;
          const d = Math.hypot(dx, dy);
          if (magnet && d < 190) {
            o.x += (dx / d) * 520 * dt;
            o.y += (dy / d) * 520 * dt;
          }
          if (d < o.r + PLAYER_R + 6) {
            o.dead = true;
            S.orbsGot++;
            registerCombo(o.gold ? 8 : 3);
            addScore(o.gold ? 250 : 30, o.x, o.y - 14, o.gold ? '#ffe066' : '#22e6ff');
            burst(o.x, o.y, o.gold ? '#ffe066' : '#22e6ff', o.gold ? 18 : 8, 200, 3);
            if (o.gold) ring(o.x, o.y, '#ffe066', 70, 3);
            synth.orb(S.combo);
          }
        }

        // 아이템
        for (const it of S.items) {
          if (it.dead) continue;
          it.ph += dt * 3;
          if (Math.hypot(p.x - it.x, p.y - it.y) < 30) {
            it.dead = true;
            activateItem(it.kind, it.x, it.y);
          }
        }

        // 보스 & 탄
        if (S.boss) updateBoss(dt);
        for (const s of S.shots) {
          if (s.dead) continue;
          s.hist.push(s.x, s.y);
          if (s.hist.length > 12) s.hist.splice(0, 2);
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.spin += dt * 8;
          const sx = s.x - S.camX;
          if (sx < -60 || sx > W + 120 || s.y < -60 || s.y > H + 60) s.dead = true;
          if (Math.hypot(p.x - s.x, p.y - s.y) < s.r + PLAYER_R - 2) {
            s.dead = true;
            if (S.feverT > 0 || S.rocketT > 0) {
              burst(s.x, s.y, '#ff66ff', 10, 200, 3);
              addScore(20, s.x, s.y, '#ff66ff');
            } else {
              damage(s.x, s.y);
            }
          }
        }
        S.shots = S.shots.filter((s) => !s.dead);

        // 카메라
        const camTarget = p.x - CAM_LEAD;
        S.camX = lerp(S.camX, camTarget, Math.min(1, dt * 6));

        // 생성 & 정리
        genUntil(S.camX + W * 2);
        const cut = S.camX - 260;
        S.anchors = S.anchors.filter((a) => a.x > cut && !(a.broken && a.x < S.camX));
        S.orbs = S.orbs.filter((o) => !o.dead && o.x > cut);
        S.items = S.items.filter((i) => !i.dead && i.x > cut);
        S.hazards = S.hazards.filter((hz) => !hz.dead && hz.x > cut);

        // 거리 점수
        S.dist = Math.max(S.dist, p.x - S.startX);
        while (S.dist - S.distScored >= 100) {
          S.distScored += 100;
          S.score += S.feverT > 0 ? 20 : 10;
        }
        checkStage();

        updateEffects(dt);
      }

      function physicsStep(h) {
        const p = S.p;
        if (S.rocketT > 0) {
          p.vx = lerp(p.vx, 820, Math.min(1, h * 8));
          p.vy = lerp(p.vy, (300 - p.y) * 2, Math.min(1, h * 5));
        } else {
          p.vy += GRAV * h;
        }
        if (p.hooked) {
          p.ropeLen = Math.max(MIN_ROPE, p.ropeLen - 70 * h);
        }
        p.x += p.vx * h;
        p.y += p.vy * h;
        if (p.hooked) {
          const a = p.hooked;
          const dx = p.x - a.x;
          const dy = p.y - a.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d > p.ropeLen) {
            const nx = dx / d;
            const ny = dy / d;
            p.x = a.x + nx * p.ropeLen;
            p.y = a.y + ny * p.ropeLen;
            const vr = p.vx * nx + p.vy * ny;
            if (vr > 0) {
              p.vx -= vr * nx;
              p.vy -= vr * ny;
            }
            // 아래쪽 구간에서 살짝 펌핑 (진행 방향 가속)
            if (ny > 0.3) {
              const tx = -ny;
              const ty = nx;
              const dir = p.vx * tx + p.vy * ty >= 0 ? 1 : -1;
              p.vx += tx * dir * 120 * h;
              p.vy += ty * dir * 120 * h;
            }
          }
        }
        p.vx *= 1 - 0.05 * h;
        p.vy *= 1 - 0.05 * h;
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > MAX_SPEED) {
          p.vx = (p.vx / sp) * MAX_SPEED;
          p.vy = (p.vy / sp) * MAX_SPEED;
        }
        if (p.y < CEIL_Y) {
          p.y = CEIL_Y;
          if (p.vy < 0) p.vy = -p.vy * 0.3;
        }
        if (p.x < S.camX + 10) {
          p.x = S.camX + 10;
          if (p.vx < 0) p.vx = -p.vx * 0.5;
        }
      }

      function updateHazards(dt) {
        const p = S.p;
        const sp = Math.hypot(p.vx, p.vy);
        for (const hz of S.hazards) {
          if (hz.dead) continue;
          if (hz.type === 'drone') {
            hz.ph += dt * 2.2;
            hz.y = hz.baseY + Math.sin(hz.ph) * hz.amp;
            hz.x += Math.cos(hz.ph * 0.7) * 30 * dt;
            hz.hist.push(hz.x, hz.y);
            if (hz.hist.length > 12) hz.hist.splice(0, 2);
            if (Math.hypot(p.x - hz.x, p.y - hz.y) < hz.r + PLAYER_R) {
              if (S.feverT > 0 || S.rocketT > 0 || sp > SMASH_SPEED) {
                hz.dead = true;
                S.smashes++;
                registerCombo(10);
                addScore(200, hz.x, hz.y - 20, '#ffe066', 'SMASH');
                burst(hz.x, hz.y, '#ff4fd8', 30, 380, 4);
                ring(hz.x, hz.y, '#ffe066', 110, 5);
                shake(8);
                synth.smash();
                sfxPortal('explode');
              } else if (!invincible()) {
                hz.dead = true;
                burst(hz.x, hz.y, '#ff4fd8', 20, 300, 4);
                damage(hz.x, hz.y);
              }
            }
          } else if (hz.type === 'mine') {
            hz.spin += dt * 2;
            if (Math.hypot(p.x - hz.x, p.y - hz.y) < hz.r + PLAYER_R - 2) {
              hz.dead = true;
              burst(hz.x, hz.y, '#ff3355', 30, 360, 4);
              ring(hz.x, hz.y, '#ff3355', 120, 5);
              synth.smash();
              if (S.feverT > 0 || S.rocketT > 0) {
                addScore(100, hz.x, hz.y - 20, '#ff66ff', 'BREAK');
                registerCombo(5);
              } else {
                damage(hz.x, hz.y);
              }
            }
          } else if (hz.type === 'laser') {
            const cyc = (S.time + hz.ph) % hz.period;
            const onDur = hz.period * 0.5;
            hz.active = cyc < onDur;
            hz.warn = !hz.active && cyc > hz.period - 0.5;
            const sx = hz.x - S.camX;
            if (hz.warn && !hz.warned && sx > 0 && sx < W) {
              hz.warned = true;
              synth.laserWarn();
            }
            if (hz.active) hz.warned = false;
            if (hz.active && Math.abs(p.x - hz.x) < 9 + PLAYER_R * 0.5) {
              const top = hz.gapY - hz.gapH / 2;
              const bot = hz.gapY + hz.gapH / 2;
              if (p.y < top || p.y > bot) {
                if (S.feverT > 0 || S.rocketT > 0) {
                  hz.dead = true;
                  burst(hz.x, p.y, '#ff66ff', 20, 300, 3);
                  addScore(120, hz.x, p.y - 20, '#ff66ff', 'BREAK');
                } else if (!invincible()) {
                  damage(p.x, p.y);
                }
              }
            }
          }
        }
      }

      function updateEffects(dt) {
        S.shake = Math.max(0, S.shake - dt * 40);
        S.flash = Math.max(0, S.flash - dt * 1.8);
        for (const p of S.particles) {
          p.vx *= 0.96;
          p.vy = p.vy * 0.96 + 260 * dt;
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
        for (const d of S.debris) {
          d.vy += 900 * dt;
          d.y += d.vy * dt;
          d.rot += dt * 5;
          d.life -= dt;
        }
        S.debris = S.debris.filter((d) => d.life > 0);
      }

      // ---------------- 렌더 ----------------
      function theme() {
        if (!S || mode === 'title') return 'normal';
        if (S.feverT > 0) return 'fever';
        if (S.boss) return 'boss';
        return 'normal';
      }

      function render() {
        g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
        g.clearRect(0, 0, W, H);

        if (mode === 'title') {
          bg.draw(g, globalT, globalT * 120, 'normal');
          drawTitle();
          return;
        }

        g.save();
        if (S.shake > 0) g.translate(rand(-S.shake, S.shake) * 0.5, rand(-S.shake, S.shake) * 0.5);
        bg.draw(g, globalT, S.camX, theme());

        g.save();
        g.translate(-S.camX, 0);
        drawHazards();
        drawOrbs();
        drawItems();
        drawAnchors();
        drawDebris();
        drawRope();
        drawShots();
        drawPlayer();
        drawParticles();
        drawRings();
        drawFloaters();
        g.restore();
        drawBoss();
        g.restore();

        drawHUD();
        drawAnnounce();

        if (S.feverT > 0) {
          g.save();
          g.strokeStyle = `hsla(${(globalT * 200) % 360},100%,60%,0.6)`;
          g.lineWidth = 6;
          g.strokeRect(3, 3, W - 6, H - 6);
          g.restore();
        }
        if (S.rocketT > 0) {
          g.save();
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < 10; i++) {
            const y = (i * 97 + globalT * 900) % H;
            g.strokeStyle = 'rgba(255,120,80,0.25)';
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(W, y);
            g.lineTo(W - 140, y);
            g.stroke();
          }
          g.restore();
        }
        if (S.flash > 0) {
          g.globalAlpha = Math.min(0.7, S.flash);
          g.fillStyle = S.flashColor;
          g.fillRect(0, 0, W, H);
          g.globalAlpha = 1;
        }
        if (S.invT > 0 && S.lives < MAX_LIVES && !S.dead) {
          const a = Math.min(0.3, S.invT * 0.2);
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
        const ax = W / 2;
        const ay = 360;
        const L = 220;
        const ang = Math.sin(t * 2) * 1.0;
        const px = ax + Math.sin(ang) * L;
        const py = ay + Math.cos(ang) * L;
        for (let k = 1; k <= 12; k++) {
          const a2 = Math.sin((t - k * 0.025) * 2) * 1.0;
          g.fillStyle = `rgba(180,107,255,${0.4 - k * 0.03})`;
          g.beginPath();
          g.arc(ax + Math.sin(a2) * L, ay + Math.cos(a2) * L, 12 - k * 0.7, 0, TAU);
          g.fill();
        }
        g.strokeStyle = 'rgba(220,240,255,0.9)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(px, py);
        g.stroke();
        drawAnchorShape(g, ax, ay, '#22e6ff', t, false, false);
        drawAnchorShape(g, 90, 420, '#b46bff', t, false, false);
        drawAnchorShape(g, 390, 400, '#ff9f2e', t, false, false);
        drawRunner(g, px, py, Math.cos(t * 2) > 0 ? 0.2 : Math.PI - 0.2, '#b46bff', t, 1.3);

        g.save();
        g.textAlign = 'center';
        g.shadowColor = '#b46bff';
        g.shadowBlur = 30;
        g.fillStyle = '#f0e6ff';
        g.font = '900 58px sans-serif';
        g.fillText('GRAPPLE', W / 2, 160);
        g.shadowColor = '#22e6ff';
        g.fillStyle = '#d6f8ff';
        g.fillText('RUN', W / 2, 222);
        g.shadowBlur = 0;
        g.fillStyle = '#9fb4ff';
        g.font = '600 17px sans-serif';
        g.fillText('꾹 누르면 와이어, 떼면 날아오른다', W / 2, 262);
        g.font = '14px sans-serif';
        g.fillStyle = '#7f8bb8';
        g.fillText('일반 · 이동 · 붕괴 앵커 / 드론 · 마인 · 레이저', W / 2, 680);
        g.fillText('키보드: Space/↑/W/Z 홀드, P 일시정지', W / 2, 706);
        const a = 0.55 + 0.45 * Math.sin(t * 4);
        g.globalAlpha = a;
        g.fillStyle = '#ffffff';
        g.font = '800 24px sans-serif';
        g.fillText('탭 / 클릭 / Enter 로 시작', W / 2, 770);
        g.restore();
      }

      function onScreen(x, m) {
        const sx = x - S.camX;
        return sx > -(m || 60) && sx < W + (m || 60);
      }

      function drawAnchors() {
        for (const a of S.anchors) {
          if (a.broken || !onScreen(a.x)) continue;
          const color = ANCHOR_COLORS[a.type];
          if (a.type === 'moving') {
            g.save();
            g.strokeStyle = 'rgba(180,107,255,0.2)';
            g.setLineDash([3, 6]);
            g.beginPath();
            g.moveTo(a.x, a.baseY - a.amp);
            g.lineTo(a.x, a.baseY + a.amp);
            g.stroke();
            g.restore();
          }
          drawAnchorShape(g, a.x, a.y, color, a.spin, a.crumbleT > 0, a.crumbleT > 0 && a.crumbleT < 0.5);
          if (a.type === 'crumble' && a.crumbleT > 0) {
            g.save();
            g.strokeStyle = '#ff9f2e';
            g.lineWidth = 3;
            g.beginPath();
            g.arc(a.x, a.y, 27, -Math.PI / 2, -Math.PI / 2 + TAU * a.crumbleT);
            g.stroke();
            g.restore();
          }
        }
        // 조준 레티클
        if (S.aim && !S.p.hooked && !S.dead) {
          const a = S.aim;
          const r = 30 + Math.sin(globalT * 8) * 3;
          g.save();
          g.strokeStyle = '#ffffff';
          g.shadowColor = '#ffffff';
          g.shadowBlur = 10;
          g.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            const st = globalT * 2 + (i / 4) * TAU;
            g.beginPath();
            g.arc(a.x, a.y, r, st, st + 0.8);
            g.stroke();
          }
          g.globalAlpha = 0.18;
          g.setLineDash([4, 8]);
          g.beginPath();
          g.moveTo(S.p.x, S.p.y);
          g.lineTo(a.x, a.y);
          g.stroke();
          g.restore();
        }
      }

      function drawDebris() {
        for (const d of S.debris) {
          g.save();
          g.globalAlpha = clamp(d.life, 0, 1);
          g.translate(d.x, d.y);
          g.rotate(d.rot);
          g.strokeStyle = '#ff9f2e';
          g.lineWidth = 3;
          g.strokeRect(-8, -8, 16, 16);
          g.restore();
        }
      }

      function drawRope() {
        const p = S.p;
        if (!p.hooked) return;
        const a = p.hooked;
        const k = p.ropeAnim;
        const ex = lerp(p.x, a.x, k);
        const ey = lerp(p.y, a.y, k);
        g.save();
        g.lineCap = 'round';
        const col = S.feverT > 0 ? `hsl(${(globalT * 300) % 360},100%,70%)` : '#e0f4ff';
        g.strokeStyle = col;
        g.shadowColor = col;
        g.shadowBlur = 12;
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(p.x, p.y);
        const d = Math.hypot(p.x - a.x, p.y - a.y);
        const slack = Math.max(0, p.ropeLen - d);
        const mx = (p.x + ex) / 2;
        const my = (p.y + ey) / 2 + slack * 0.6;
        g.quadraticCurveTo(mx, my, ex, ey);
        g.stroke();
        g.restore();
      }

      function drawPlayer() {
        const p = S.p;
        if (S.dead) return;
        // 잔상
        g.save();
        g.globalCompositeOperation = 'lighter';
        const col = S.rocketT > 0 ? '255,90,60' : S.feverT > 0 ? '255,102,255' : '180,107,255';
        for (let i = 1; i < p.trail.length; i++) {
          const a = p.trail[i - 1];
          const b = p.trail[i];
          const k = i / p.trail.length;
          g.strokeStyle = `rgba(${col},${k * 0.55})`;
          g.lineWidth = k * 16;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
        }
        g.restore();
        if (S.invT > 0 && Math.sin(globalT * 40) > 0) return;
        const color = S.rocketT > 0 ? '#ff5a3c' : S.feverT > 0 ? `hsl(${(globalT * 300) % 360},100%,65%)` : '#b46bff';
        drawRunner(g, p.x, p.y, p.ang, color, globalT, 1.1);
        if (S.shield > 0) {
          g.save();
          g.strokeStyle = '#59a8ff';
          g.shadowColor = '#59a8ff';
          g.shadowBlur = 12;
          g.lineWidth = 2;
          g.globalAlpha = 0.7 + 0.3 * Math.sin(globalT * 6);
          g.beginPath();
          g.arc(p.x, p.y, 24, 0, TAU);
          g.stroke();
          g.restore();
        }
        if (S.magnetT > 0 || S.feverT > 0) {
          g.save();
          g.strokeStyle = 'rgba(255,102,255,0.25)';
          g.setLineDash([4, 8]);
          g.beginPath();
          g.arc(p.x, p.y, 60 + (globalT * 60) % 60, 0, TAU);
          g.stroke();
          g.restore();
        }
      }

      function drawHazards() {
        for (const hz of S.hazards) {
          if (!onScreen(hz.x, 80)) continue;
          if (hz.type === 'drone') {
            g.save();
            g.globalCompositeOperation = 'lighter';
            for (let i = 0; i < hz.hist.length; i += 2) {
              g.globalAlpha = (i / hz.hist.length) * 0.3;
              g.fillStyle = '#ff4fd8';
              g.beginPath();
              g.arc(hz.hist[i], hz.hist[i + 1], hz.r * 0.6, 0, TAU);
              g.fill();
            }
            g.restore();
            g.save();
            g.translate(hz.x, hz.y);
            g.shadowColor = '#ff4fd8';
            g.shadowBlur = 18;
            g.fillStyle = '#2a0630';
            g.strokeStyle = '#ff4fd8';
            g.lineWidth = 3;
            g.beginPath();
            g.ellipse(0, 0, hz.r + 4, hz.r - 4, 0, 0, TAU);
            g.fill();
            g.stroke();
            g.fillStyle = '#ff4fd8';
            const rot = globalT * 30;
            g.fillRect(-hz.r - 10, -hz.r + 2 + Math.sin(rot) * 2, 14, 3);
            g.fillRect(hz.r - 4, -hz.r + 2 - Math.sin(rot) * 2, 14, 3);
            g.fillStyle = '#ffe066';
            g.beginPath();
            g.arc(Math.cos(globalT * 3) * 4, 0, 5, 0, TAU);
            g.fill();
            g.restore();
          } else if (hz.type === 'mine') {
            g.save();
            g.translate(hz.x, hz.y);
            g.rotate(hz.spin);
            g.shadowColor = '#ff3355';
            g.shadowBlur = 16;
            g.strokeStyle = '#ff7799';
            g.lineWidth = 3;
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * TAU;
              g.beginPath();
              g.moveTo(Math.cos(a) * hz.r * 0.7, Math.sin(a) * hz.r * 0.7);
              g.lineTo(Math.cos(a) * (hz.r + 8), Math.sin(a) * (hz.r + 8));
              g.stroke();
            }
            g.fillStyle = '#ff3355';
            g.beginPath();
            g.arc(0, 0, hz.r * 0.75, 0, TAU);
            g.fill();
            g.fillStyle = Math.sin(globalT * 10) > 0 ? '#ffffff' : '#200';
            g.beginPath();
            g.arc(0, 0, 4, 0, TAU);
            g.fill();
            g.restore();
          } else if (hz.type === 'laser') {
            const top = hz.gapY - hz.gapH / 2;
            const bot = hz.gapY + hz.gapH / 2;
            g.save();
            // 발생기
            g.fillStyle = '#1a0a20';
            g.strokeStyle = '#ff3355';
            g.lineWidth = 2;
            g.fillRect(hz.x - 10, top - 14, 20, 14);
            g.strokeRect(hz.x - 10, top - 14, 20, 14);
            g.fillRect(hz.x - 10, bot, 20, 14);
            g.strokeRect(hz.x - 10, bot, 20, 14);
            if (hz.active) {
              g.globalCompositeOperation = 'lighter';
              g.shadowColor = '#ff3355';
              g.shadowBlur = 20;
              const w = 6 + Math.sin(globalT * 40) * 1.5;
              g.fillStyle = 'rgba(255,51,85,0.85)';
              g.fillRect(hz.x - w / 2, CEIL_Y - 40, w, top - 14 - CEIL_Y + 40);
              g.fillRect(hz.x - w / 2, bot + 14, w, VOID_Y - bot - 14);
              g.fillStyle = 'rgba(255,255,255,0.9)';
              g.fillRect(hz.x - 1, CEIL_Y - 40, 2, top - 14 - CEIL_Y + 40);
              g.fillRect(hz.x - 1, bot + 14, 2, VOID_Y - bot - 14);
            } else if (hz.warn) {
              g.globalAlpha = 0.5 + 0.5 * Math.sin(globalT * 40);
              g.strokeStyle = '#ff3355';
              g.setLineDash([6, 6]);
              g.beginPath();
              g.moveTo(hz.x, CEIL_Y - 40);
              g.lineTo(hz.x, top - 14);
              g.moveTo(hz.x, bot + 14);
              g.lineTo(hz.x, VOID_Y);
              g.stroke();
            }
            g.restore();
            // 통과 구간 표시
            g.save();
            g.strokeStyle = 'rgba(125,255,106,0.35)';
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(hz.x - 16, top + 4);
            g.lineTo(hz.x + 16, top + 4);
            g.moveTo(hz.x - 16, bot - 4);
            g.lineTo(hz.x + 16, bot - 4);
            g.stroke();
            g.restore();
          }
        }
      }

      function drawOrbs() {
        g.save();
        for (const o of S.orbs) {
          if (o.dead || !onScreen(o.x)) continue;
          const pulse = 1 + Math.sin(o.ph) * 0.15;
          const col = o.gold ? '#ffe066' : '#22e6ff';
          g.shadowColor = col;
          g.shadowBlur = 14;
          g.fillStyle = col;
          g.beginPath();
          g.arc(o.x, o.y, o.r * pulse, 0, TAU);
          g.fill();
          g.shadowBlur = 0;
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(o.x - 2, o.y - 2, o.r * 0.35, 0, TAU);
          g.fill();
        }
        g.restore();
      }

      function drawItems() {
        for (const it of S.items) {
          if (it.dead || !onScreen(it.x)) continue;
          const info = ITEMS[it.kind];
          const y = it.y + Math.sin(it.ph) * 6;
          g.save();
          g.translate(it.x, y);
          g.shadowColor = info.color;
          g.shadowBlur = 20;
          g.fillStyle = info.color;
          g.rotate(globalT);
          g.fillRect(-15, -15, 30, 30);
          g.rotate(-globalT);
          g.shadowBlur = 0;
          g.strokeStyle = '#ffffff';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(0, 0, 24 + Math.sin(globalT * 6) * 2, 0, TAU);
          g.stroke();
          g.fillStyle = '#05030c';
          g.font = '900 14px sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(info.label, 0, 1);
          g.restore();
        }
      }

      function drawShots() {
        g.save();
        for (const s of S.shots) {
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < s.hist.length; i += 2) {
            g.globalAlpha = (i / s.hist.length) * 0.4;
            g.fillStyle = '#ff3355';
            g.beginPath();
            g.arc(s.hist[i], s.hist[i + 1], s.r * 0.7, 0, TAU);
            g.fill();
          }
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1;
          g.save();
          g.translate(s.x, s.y);
          g.rotate(s.spin);
          g.shadowColor = '#ff3355';
          g.shadowBlur = 14;
          g.fillStyle = '#ff5577';
          g.beginPath();
          g.moveTo(0, -s.r);
          g.lineTo(s.r, 0);
          g.lineTo(0, s.r);
          g.lineTo(-s.r, 0);
          g.closePath();
          g.fill();
          g.fillStyle = '#fff';
          g.beginPath();
          g.arc(0, 0, 3, 0, TAU);
          g.fill();
          g.restore();
        }
        g.restore();
      }

      function drawBoss() {
        const b = S.boss;
        if (!b) return;
        g.save();
        g.translate(b.sx, b.y);
        const ds = b.dying > 0 ? 1 + (1.6 - b.dying) * 0.25 : 1;
        g.scale(ds, ds);
        if (b.dying > 0) g.globalAlpha = clamp(b.dying / 1.6, 0, 1);
        const ringCol = b.phase === 2 ? '#ff3355' : b.phase === 1 ? '#ff8844' : '#ff4fd8';
        g.strokeStyle = ringCol;
        g.shadowColor = ringCol;
        g.shadowBlur = 20;
        g.lineWidth = 4;
        for (let k = 0; k < 3; k++) {
          const st = b.spin * (k % 2 ? -1 : 1) + k;
          g.beginPath();
          g.arc(0, 0, b.r + 12 + k * 10, st, st + Math.PI * 1.2);
          g.stroke();
        }
        const grd = g.createRadialGradient(0, 0, 6, 0, 0, b.r);
        grd.addColorStop(0, b.hitFlash > 0 ? '#ffffff' : '#ffd0e0');
        grd.addColorStop(0.45, b.hitFlash > 0 ? '#ffffff' : '#c0203a');
        grd.addColorStop(1, '#2a0010');
        g.fillStyle = grd;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + b.spin * 0.2;
          if (i === 0) g.moveTo(Math.cos(a) * b.r, Math.sin(a) * b.r);
          else g.lineTo(Math.cos(a) * b.r, Math.sin(a) * b.r);
        }
        g.closePath();
        g.fill();
        g.shadowBlur = 0;
        g.fillStyle = '#05030c';
        g.beginPath();
        g.ellipse(-6, 0, b.r * 0.45, b.r * 0.25, 0, 0, TAU);
        g.fill();
        const p = S.p;
        const ea = Math.atan2(p.y - b.y, p.x - S.camX - b.sx);
        g.fillStyle = '#ffe066';
        g.shadowColor = '#ffe066';
        g.shadowBlur = 16;
        g.beginPath();
        g.arc(-6 + Math.cos(ea) * 10, Math.sin(ea) * 5, b.r * 0.14, 0, TAU);
        g.fill();
        g.restore();

        if (b.dying <= 0) {
          const bw = 300;
          const bx = (W - bw) / 2;
          const by = 112;
          g.save();
          g.fillStyle = 'rgba(255,255,255,0.08)';
          g.fillRect(bx, by, bw, 10);
          const hg = g.createLinearGradient(bx, 0, bx + bw, 0);
          hg.addColorStop(0, '#ff3355');
          hg.addColorStop(1, '#ffaa22');
          g.fillStyle = hg;
          g.shadowColor = '#ff3355';
          g.shadowBlur = 10;
          g.fillRect(bx, by, bw * clamp(b.hp / b.maxHp, 0, 1), 10);
          g.shadowBlur = 0;
          g.fillStyle = '#ffd0d8';
          g.font = '700 12px sans-serif';
          g.textAlign = 'center';
          g.fillText('WARDEN  LV.' + b.level + '   (속도 ' + BOSS_HIT_SPEED + '+ 로 돌진)', W / 2, by - 6);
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
        g.shadowColor = '#b46bff';
        g.shadowBlur = 10;
        g.font = '900 30px sans-serif';
        g.fillText(S.score.toLocaleString(), 18, 46);
        g.shadowBlur = 0;
        g.font = '700 13px sans-serif';
        g.fillStyle = S.bossStage ? '#ff7799' : '#d0b8ff';
        g.fillText((S.bossStage ? 'BOSS ' : 'STAGE ') + S.stage + '  ·  ' + Math.floor(S.dist / 10) + 'm', 20, 68);

        // 스테이지 진행 바
        if (!S.bossStage) {
          const prog = clamp(1 - (S.stageEnd - S.dist) / STAGE_LEN, 0, 1);
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.fillRect(20, 76, 120, 4);
          g.fillStyle = '#b46bff';
          g.fillRect(20, 76, 120 * prog, 4);
        }

        // 라이프
        for (let i = 0; i < MAX_LIVES; i++) {
          const x = 164 + i * 22;
          const alive = i < S.lives;
          g.fillStyle = alive ? '#ff4f7a' : 'rgba(255,255,255,0.15)';
          g.shadowColor = '#ff4f7a';
          g.shadowBlur = alive ? 10 : 0;
          g.beginPath();
          g.moveTo(x, 86);
          g.lineTo(x + 7, 79);
          g.lineTo(x, 72);
          g.lineTo(x - 7, 79);
          g.closePath();
          g.fill();
        }
        g.shadowBlur = 0;
        for (let i = 0; i < S.shield; i++) {
          g.strokeStyle = '#59a8ff';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(240 + i * 20, 79, 7, 0, TAU);
          g.stroke();
        }

        // 일시정지 버튼
        const pb = PAUSE_BTN;
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.strokeStyle = 'rgba(180,107,255,0.7)';
        g.lineWidth = 2;
        roundRect(pb.x, pb.y, pb.w, pb.h, 10);
        g.fill();
        g.stroke();
        g.fillStyle = '#efe6ff';
        g.fillRect(pb.x + 14, pb.y + 12, 6, 20);
        g.fillRect(pb.x + 25, pb.y + 12, 6, 20);

        // 콤보 & 배수
        const mult = multiplier();
        g.textAlign = 'right';
        if (S.combo > 1) {
          g.font = '900 22px sans-serif';
          g.fillStyle = mult >= 4 ? '#ffe066' : '#ffffff';
          g.shadowColor = '#ffe066';
          g.shadowBlur = mult >= 3 ? 14 : 0;
          g.fillText(S.combo + ' COMBO', W - 70, 36);
          g.shadowBlur = 0;
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.fillRect(W - 170, 62, 100, 3);
          g.fillStyle = '#ffe066';
          g.fillRect(W - 170, 62, 100 * clamp(S.comboT / COMBO_WINDOW, 0, 1), 3);
        }
        g.font = '800 15px sans-serif';
        g.fillStyle = '#ffb3f0';
        g.fillText('x' + mult.toFixed(1), W - 70, 56);

        // 속도계
        const sp = Math.hypot(S.p.vx, S.p.vy);
        g.font = '700 11px sans-serif';
        g.fillStyle = sp > SMASH_SPEED ? '#ffe066' : sp > BOSS_HIT_SPEED ? '#7dff6a' : '#8fa0d0';
        g.fillText('SPEED ' + Math.round(sp), W - 70, 76);

        // FEVER 게이지
        const gx = 20;
        const gy = H - 22;
        const gw = W - 40;
        g.fillStyle = 'rgba(255,255,255,0.1)';
        roundRect(gx, gy, gw, 10, 5);
        g.fill();
        const fg = g.createLinearGradient(gx, 0, gx + gw, 0);
        if (S.feverT > 0) {
          const hh = (globalT * 200) % 360;
          fg.addColorStop(0, `hsl(${hh},100%,60%)`);
          fg.addColorStop(1, `hsl(${(hh + 120) % 360},100%,60%)`);
        } else {
          fg.addColorStop(0, '#ff4fd8');
          fg.addColorStop(1, '#b46bff');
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

        let bx = W - 20;
        g.textAlign = 'right';
        const buffs = [];
        if (S.doubleT > 0) buffs.push(['x2 ' + S.doubleT.toFixed(1), '#ffaa22']);
        if (S.magnetT > 0) buffs.push(['MAG ' + S.magnetT.toFixed(1), '#ff66ff']);
        if (S.rocketT > 0) buffs.push(['ROCKET ' + S.rocketT.toFixed(1), '#ff5a3c']);
        for (const bf of buffs) {
          g.fillStyle = bf[1];
          g.fillText(bf[0], bx, gy - 6);
          bx -= 80;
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
        g.translate(W / 2, H * 0.22);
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
        g.shadowColor = '#b46bff';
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
        holding = false;
        keyHolding = false;
        pointerId = null;
        reset();
        // 시작 직후 와이어를 잡고 있도록 첫 0.6초는 자동 유지
        S.invT = 1.0;
        mode = 'play';
        sfxPortal('start');
      }

      function togglePause() {
        if (mode === 'play') {
          mode = 'pause';
          holding = false;
          keyHolding = false;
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
        try { if (typeof api.addCoins === 'function') api.addCoins(coins, '그래플 런 ' + score + '점'); } catch (e) {}
        overTimer = setTimeout(() => {
          if (!destroyed && mode === 'over') showResult(score, coins, isBest);
        }, 500);
      }

      function showResult(score, coins, isBest) {
        overlay.innerHTML = '';
        overlay.style.display = 'flex';
        const card = document.createElement('div');
        card.style.cssText = [
          'width:min(86%,360px)', 'padding:28px 22px', 'border-radius:20px',
          'background:linear-gradient(160deg,#1a1036,#0a0718)',
          'border:2px solid rgba(180,107,255,0.55)',
          'box-shadow:0 0 40px rgba(180,107,255,0.25),inset 0 0 30px rgba(34,230,255,0.08)',
          'color:#fff', 'text-align:center'
        ].join(';');
        const rows = [
          ['이동 거리', Math.floor(S.dist / 10) + 'm'],
          ['도달 스테이지', S.stage],
          ['최대 콤보', S.maxCombo],
          ['CHAIN / SMASH', S.chains + ' / ' + S.smashes],
          ['최고 속도', Math.round(S.maxSpeed)],
          ['보스 격파', S.bossKills],
          ['획득 코인', '+' + coins]
        ];
        card.innerHTML =
          '<div style="font:900 28px sans-serif;letter-spacing:2px;color:#b46bff;text-shadow:0 0 14px #b46bff">GAME OVER</div>' +
          (isBest ? '<div style="margin-top:6px;font:800 14px sans-serif;color:#ffe066">NEW BEST!</div>' : '') +
          '<div style="margin:16px 0 4px;font:600 13px sans-serif;color:#9fb4ff">SCORE</div>' +
          '<div style="font:900 44px sans-serif;color:#fff;text-shadow:0 0 18px #ff4fd8">' + score.toLocaleString() + '</div>' +
          '<div style="margin:18px 0;display:grid;grid-template-columns:1fr auto;gap:8px 12px;font:600 15px sans-serif;text-align:left">' +
          rows.map((r) => '<div style="color:#9fb4ff">' + r[0] + '</div><div style="color:#fff;text-align:right">' + r[1] + '</div>').join('') +
          '</div>';
        const btn = document.createElement('button');
        btn.textContent = '다시하기';
        btn.style.cssText = [
          'width:100%', 'padding:14px', 'border:none', 'border-radius:12px',
          'font:900 18px sans-serif', 'color:#05030c', 'cursor:pointer',
          'background:linear-gradient(90deg,#b46bff,#22e6ff)',
          'box-shadow:0 0 20px rgba(180,107,255,0.5)'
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
        holding = true;
        pointerId = e.pointerId;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }

      function onPointerUp(e) {
        if (pointerId !== null && e.pointerId !== pointerId) return;
        holding = false;
        pointerId = null;
        try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      }

      function isTypingTarget() {
        const a = document.activeElement;
        if (!a) return false;
        const tag = a.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable;
      }

      const HOOK_KEYS = { Space: 1, ArrowUp: 1, KeyW: 1, KeyZ: 1 };

      function onKeyDown(e) {
        if (isTypingTarget()) return;
        const code = e.code;
        if (code === 'KeyP' || code === 'Escape') {
          e.preventDefault();
          togglePause();
          return;
        }
        if (code === 'Enter') {
          e.preventDefault();
          synth.ensure();
          if (mode === 'title') startGame();
          else if (mode === 'over' && overlay.style.display === 'flex') startGame();
          else if (mode === 'pause') togglePause();
          return;
        }
        if (HOOK_KEYS[code]) {
          e.preventDefault();
          synth.ensure();
          if (mode === 'title') {
            startGame();
            return;
          }
          if (mode === 'over' && overlay.style.display === 'flex' && !e.repeat) {
            startGame();
            return;
          }
          if (mode === 'pause' && !e.repeat) {
            togglePause();
            return;
          }
          keyHolding = true;
        }
      }

      function onKeyUp(e) {
        if (HOOK_KEYS[e.code]) keyHolding = false;
      }

      function onBlur() {
        holding = false;
        keyHolding = false;
        if (mode === 'play') togglePause();
      }

      function onVisibility() {
        if (document.hidden && mode === 'play') togglePause();
      }

      function onContextMenu(e) {
        e.preventDefault();
      }

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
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
          canvas.removeEventListener('pointerup', onPointerUp);
          canvas.removeEventListener('pointercancel', onPointerUp);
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
            return { mode: mode, score: S ? S.score : 0, dist: S ? Math.floor(S.dist / 10) : 0, stage: S ? S.stage : 0, combo: S ? S.maxCombo : 0, chains: S ? S.chains : 0, overlay: overlay.style.display === 'flex', paused: mode === 'pause' };
          },
          start: function () { startGame(); },
          forceOver: function () { if (mode === 'play') gameOver(); },
          addScore: function (v) { if (S) S.score = v; }
        }
      };
    }
  });
})();
