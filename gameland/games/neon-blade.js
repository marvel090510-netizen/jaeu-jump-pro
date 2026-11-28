// games/neon-blade.js
// 재우의 게임랜드 - 네온 블레이드 (스와이프 슬래시 액션)
(function () {
  'use strict';

  // ------------------------------------------------------------
  // 상수 & 유틸
  // ------------------------------------------------------------
  const W = 480;
  const H = 854;
  const TAU = Math.PI * 2;
  const GRAVITY = 900;
  const TOUCH_OFFSET = 48;
  const SLICE_SPEED = 260;
  const MAX_LIVES = 3;
  const FEVER_TIME = 8;
  const COMBO_WINDOW = 1.1;

  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function segCircleDist(x1, y1, x2, y2, cx, cy) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = 0;
    if (len2 > 0.0001) {
      t = ((cx - x1) * dx + (cy - y1) * dy) / len2;
      t = clamp(t, 0, 1);
    }
    const px = x1 + dx * t;
    const py = y1 + dy * t;
    return Math.hypot(cx - px, cy - py);
  }

  const TYPES = {
    orb: { color: '#22e6ff', glow: '#0af', r: 30, score: 100, hp: 1 },
    split: { color: '#ff4fd8', glow: '#f0c', r: 34, score: 150, hp: 1 },
    armor: { color: '#ffd23f', glow: '#fa0', r: 36, score: 250, hp: 2 },
    gold: { color: '#7dff6a', glow: '#3f6', r: 22, score: 500, hp: 1 },
    bomb: { color: '#ff3355', glow: '#f03', r: 30, score: 0, hp: 1 },
    item: { color: '#ffffff', glow: '#fff', r: 26, score: 50, hp: 1 }
  };

  const ITEMS = {
    shield: { color: '#59a8ff', label: 'S', name: '실드' },
    double: { color: '#ffaa22', label: 'x2', name: '더블 스코어' },
    slow: { color: '#a6ff5c', label: 'T', name: '슬로우 타임' },
    nova: { color: '#ff66ff', label: 'N', name: '노바 블래스트' }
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
      const len = Math.floor(c.sampleRate * dur);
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

    return {
      ensure,
      slice(combo) {
        const base = 520 + Math.min(combo, 30) * 28;
        tone(base, 0.09, 'sawtooth', 0.09, base * 2.2);
        noise(0.06, 0.12, 4000);
      },
      armorHit() {
        tone(220, 0.12, 'square', 0.12, 140);
        tone(880, 0.06, 'triangle', 0.08, 660);
      },
      bomb() {
        noise(0.6, 0.6, 600);
        tone(120, 0.5, 'sawtooth', 0.25, 30);
      },
      miss() {
        tone(300, 0.25, 'triangle', 0.15, 90);
      },
      item(kind) {
        const seq = kind === 'nova' ? [523, 659, 784, 1046] : [660, 880, 1320];
        seq.forEach((f, i) => tone(f, 0.12, 'square', 0.08, f * 1.01, i * 0.06));
        if (kind === 'nova') noise(0.5, 0.35, 2000, 0.1);
      },
      fever() {
        [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.16, 'sawtooth', 0.07, f, i * 0.05));
      },
      bossHit() {
        tone(160, 0.08, 'square', 0.12, 90);
        noise(0.08, 0.15, 2500);
      },
      bossShot() {
        tone(900, 0.1, 'sine', 0.05, 300);
      },
      bossDown() {
        noise(1.2, 0.7, 900);
        [200, 150, 100, 70].forEach((f, i) => tone(f, 0.4, 'sawtooth', 0.18, f * 0.5, i * 0.12));
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'square', 0.08, f, 0.5 + i * 0.08));
      },
      wave() {
        tone(440, 0.12, 'triangle', 0.1, 880);
        tone(660, 0.18, 'triangle', 0.1, 1320, 0.1);
      },
      hurt() {
        noise(0.3, 0.4, 800);
        tone(200, 0.3, 'square', 0.15, 60);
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
  // 배경 (3겹 시차 별 + 별가루)
  // ------------------------------------------------------------
  function createBackground() {
    const layers = [
      { n: 60, speed: 12, size: [0.6, 1.2], alpha: 0.35, stars: [] },
      { n: 40, speed: 30, size: [1.0, 1.8], alpha: 0.6, stars: [] },
      { n: 22, speed: 70, size: [1.6, 2.6], alpha: 0.9, stars: [] }
    ];
    layers.forEach((L) => {
      for (let i = 0; i < L.n; i++) {
        L.stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          s: rand(L.size[0], L.size[1]),
          tw: Math.random() * TAU,
          hue: pick([190, 300, 50, 160])
        });
      }
    });
    const dust = [];
    for (let i = 0; i < 30; i++) {
      dust.push({ x: Math.random() * W, y: Math.random() * H, vx: rand(-8, 8), vy: rand(-14, -4), a: Math.random() });
    }

    function update(dt, boost) {
      layers.forEach((L) => {
        L.stars.forEach((s) => {
          s.y += L.speed * dt * boost;
          s.tw += dt * 3;
          if (s.y > H + 4) {
            s.y = -4;
            s.x = Math.random() * W;
          }
        });
      });
      dust.forEach((d) => {
        d.x += d.vx * dt;
        d.y += d.vy * dt * boost;
        d.a += dt * 0.5;
        if (d.y < -10) {
          d.y = H + 10;
          d.x = Math.random() * W;
        }
        if (d.x < -10) d.x = W + 10;
        if (d.x > W + 10) d.x = -10;
      });
    }

    function draw(g, t, fever, bossMode) {
      const grd = g.createLinearGradient(0, 0, 0, H);
      if (fever) {
        const h = (t * 60) % 360;
        grd.addColorStop(0, `hsl(${h},70%,10%)`);
        grd.addColorStop(1, `hsl(${(h + 80) % 360},70%,6%)`);
      } else if (bossMode) {
        grd.addColorStop(0, '#1a0210');
        grd.addColorStop(1, '#07010a');
      } else {
        grd.addColorStop(0, '#0a0620');
        grd.addColorStop(1, '#030209');
      }
      g.fillStyle = grd;
      g.fillRect(0, 0, W, H);

      // 원근 그리드
      g.save();
      g.globalAlpha = 0.14;
      g.strokeStyle = fever ? '#ff6bff' : bossMode ? '#ff3355' : '#3b5bff';
      g.lineWidth = 1;
      const horizon = H * 0.62;
      for (let i = -8; i <= 8; i++) {
        g.beginPath();
        g.moveTo(W / 2 + i * 20, horizon);
        g.lineTo(W / 2 + i * 120, H);
        g.stroke();
      }
      const off = (t * 40) % 40;
      for (let j = 0; j < 12; j++) {
        const yy = horizon + Math.pow((j * 40 + off) / 480, 2) * (H - horizon);
        g.beginPath();
        g.moveTo(0, yy);
        g.lineTo(W, yy);
        g.stroke();
      }
      g.restore();

      layers.forEach((L) => {
        L.stars.forEach((s) => {
          const a = L.alpha * (0.6 + 0.4 * Math.sin(s.tw));
          g.fillStyle = `hsla(${s.hue},100%,80%,${a})`;
          g.fillRect(s.x, s.y, s.s, s.s);
        });
      });

      g.save();
      g.globalCompositeOperation = 'lighter';
      dust.forEach((d) => {
        const a = 0.25 + 0.25 * Math.sin(d.a * 3);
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
  // 코어 그리기 (게임 + 미리보기 공용)
  // ------------------------------------------------------------
  function drawCore(g, x, y, r, color, glow, spin, type, hp, label) {
    g.save();
    g.translate(x, y);
    g.shadowColor = glow;
    g.shadowBlur = 22;
    const grd = g.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    grd.addColorStop(0, '#ffffff');
    grd.addColorStop(0.35, color);
    grd.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    g.shadowBlur = 0;

    g.rotate(spin);
    g.strokeStyle = color;
    g.lineWidth = 2.5;
    if (type === 'armor') {
      g.lineWidth = hp > 1 ? 5 : 2;
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const px = Math.cos(a) * (r + 6);
        const py = Math.sin(a) * (r + 6);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
    } else if (type === 'bomb') {
      g.strokeStyle = '#ffdddd';
      g.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        g.beginPath();
        g.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
        g.lineTo(Math.cos(a) * (r + 9), Math.sin(a) * (r + 9));
        g.stroke();
      }
      g.rotate(-spin);
      g.fillStyle = '#200';
      g.font = `bold ${Math.floor(r * 0.9)}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('!', 0, 2);
    } else if (type === 'split') {
      g.setLineDash([6, 6]);
      g.beginPath();
      g.arc(0, 0, r + 5, 0, TAU);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(-r * 0.6, 0);
      g.lineTo(r * 0.6, 0);
      g.stroke();
    } else if (type === 'gold') {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        const rr = i % 2 === 0 ? r + 10 : r + 2;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
    } else if (type === 'item') {
      g.lineWidth = 3;
      g.strokeRect(-r, -r, r * 2, r * 2);
      g.rotate(-spin);
      g.fillStyle = '#05030c';
      g.font = `900 ${Math.floor(r * 0.8)}px sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(label || '?', 0, 1);
    } else {
      g.beginPath();
      g.arc(0, 0, r + 5, spin, spin + Math.PI * 1.2);
      g.stroke();
    }
    g.restore();
  }

  // ------------------------------------------------------------
  // 게임 등록
  // ------------------------------------------------------------
  GameLand.register({
    id: 'neon-blade',
    title: '네온 블레이드',
    icon: '⚔',
    genre: 'action',
    accent: '#22e6ff',
    badge: '액션·슬래시',
    isNew: true,
    desc: '날아오르는 네온 코어를 스와이프로 베어라! 폭탄은 피하고, 콤보를 이어 FEVER를 터뜨리고, 3웨이브마다 나타나는 보스를 쓰러뜨리자.',
    keywords: '슬래시 스와이프 베기 네온 콤보 보스 피버 웨이브 blade slice 액션 아케이드 오퍼스',
    best: (v) => v + '점',
    bestBetter: (v, cur) => v > cur,

    preview: (ctx, w, h, t) => {
      ctx.save();
      const grd = ctx.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#0a0620');
      grd.addColorStop(1, '#030209');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) {
        const sx = (i * 73.3) % w;
        const sy = (i * 41.7 + t * 20 * ((i % 3) + 1)) % h;
        ctx.fillStyle = `rgba(180,220,255,${0.3 + (i % 3) * 0.2})`;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
      const s = Math.min(w, h) / 200;
      const cores = [
        { type: 'orb', ph: 0 },
        { type: 'split', ph: 1.7 },
        { type: 'armor', ph: 3.1 },
        { type: 'bomb', ph: 4.4 }
      ];
      cores.forEach((c, i) => {
        const T = TYPES[c.type];
        const x = w * (0.2 + i * 0.2);
        const y = h * 0.55 - Math.abs(Math.sin(t * 1.4 + c.ph)) * h * 0.3;
        drawCore(ctx, x, y, T.r * 0.45 * s, T.color, T.glow, t * 2, c.type, 2);
      });
      const p = (t * 0.8) % 1;
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let k = 0; k < 12; k++) {
        const q = p - k * 0.02;
        if (q < 0) continue;
        const x = lerp(w * 0.05, w * 0.95, q);
        const y = h * 0.7 - Math.sin(q * Math.PI) * h * 0.45;
        ctx.strokeStyle = `rgba(120,240,255,${1 - k / 12})`;
        ctx.lineWidth = (12 - k) * 0.6 * s;
        ctx.beginPath();
        ctx.arc(x, y, 0.5, 0, TAU);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#22e6ff';
      ctx.shadowColor = '#22e6ff';
      ctx.shadowBlur = 12;
      ctx.font = `900 ${Math.floor(18 * s)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('NEON BLADE', w / 2, h * 0.9);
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
      canvas.style.cssText = 'display:block;touch-action:none;cursor:crosshair;';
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

      const blade = {
        down: false,
        x: W / 2,
        y: H / 2,
        lastX: W / 2,
        lastY: H / 2,
        lastMove: 0,
        trail: [],
        segs: [],
        pointerId: null
      };
      const kb = { x: W / 2, y: H * 0.5, up: false, down: false, left: false, right: false, fast: false };

      const PAUSE_BTN = { x: W - 58, y: 14, w: 44, h: 44 };

      function reset() {
        S = {
          score: 0,
          lives: MAX_LIVES,
          wave: 1,
          waveCount: 0,
          waveTarget: 0,
          spawnTimer: 1.2,
          waveBanner: 2.0,
          waveClearDelay: 0,
          targets: [],
          pieces: [],
          particles: [],
          rings: [],
          floaters: [],
          shards: [],
          boss: null,
          combo: 0,
          maxCombo: 0,
          comboTimer: 0,
          fever: 0,
          feverT: 0,
          shield: 0,
          doubleT: 0,
          slowT: 0,
          shake: 0,
          flash: 0,
          flashColor: '#fff',
          hurtT: 0,
          sliced: 0,
          bossKills: 0,
          time: 0,
          announce: null
        };
        setupWave();
        blade.trail.length = 0;
        blade.segs.length = 0;
      }

      function isBossWave(w) {
        return w % 3 === 0;
      }

      function setupWave() {
        S.waveCount = 0;
        S.waveTarget = 10 + S.wave * 3;
        S.spawnTimer = 1.4;
        S.waveBanner = 2.2;
        S.shards.length = 0;
        if (isBossWave(S.wave)) {
          const lvl = S.wave / 3;
          S.boss = {
            x: W / 2,
            y: -120,
            targetY: 210,
            r: 66,
            hp: 24 + lvl * 10,
            maxHp: 24 + lvl * 10,
            t: 0,
            hitCd: 0,
            shotT: 2.0,
            minionT: 3.0,
            hitFlash: 0,
            spin: 0,
            level: lvl,
            phase: 0,
            dying: 0
          };
          S.announce = { text: `BOSS  LV.${lvl}`, sub: '탄환에 칼날이 닿지 않게 주의!', t: 2.4, color: '#ff3355' };
        } else {
          S.boss = null;
          S.announce = { text: `WAVE ${S.wave}`, sub: waveHint(S.wave), t: 2.0, color: '#22e6ff' };
        }
        synth.wave();
        sfxPortal('start');
      }

      function waveHint(w) {
        if (w === 1) return '스와이프로 코어를 베어라';
        if (w === 2) return '분열 코어 등장';
        if (w === 4) return '장갑 코어: 두 번 베야 한다';
        if (w >= 5) return '출현 패턴이 복잡해진다';
        return '';
      }

      // ---------------- 스폰 ----------------
      function makeTarget(type, x, y, vx, vy, extra) {
        const T = TYPES[type];
        const t = {
          type,
          x, y, vx, vy,
          r: T.r,
          hp: T.hp,
          color: T.color,
          glow: T.glow,
          spin: Math.random() * TAU,
          spinV: rand(-3, 3),
          hitCd: 0,
          hist: [],
          dead: false,
          small: false,
          item: null,
          entered: false
        };
        if (extra) Object.assign(t, extra);
        if (type === 'item') {
          t.color = ITEMS[t.item].color;
          t.glow = ITEMS[t.item].color;
        }
        S.targets.push(t);
        return t;
      }

      function chooseType() {
        const w = S.wave;
        const fever = S.feverT > 0;
        const r = Math.random();
        if (!fever && r < Math.min(0.24, 0.06 + w * 0.02)) return 'bomb';
        const r2 = Math.random();
        if (r2 < 0.07) return 'item';
        if (r2 < 0.11) return 'gold';
        if (w >= 4 && r2 < 0.26) return 'armor';
        if (w >= 2 && r2 < 0.42) return 'split';
        return 'orb';
      }

      function launch(type, x) {
        const vy = -rand(880, 1130);
        const towardCenter = (W / 2 - x) * rand(0.25, 0.6);
        const extra = {};
        if (type === 'item') extra.item = pick(Object.keys(ITEMS));
        const t = makeTarget(type, x, H + 40, towardCenter, vy, extra);
        if (type === 'gold') {
          t.vy *= 1.08;
          t.vx *= 1.6;
        }
        return t;
      }

      function spawnPattern() {
        const w = S.wave;
        const patterns = ['single', 'single'];
        if (w >= 2) patterns.push('volley');
        if (w >= 3) patterns.push('arc');
        if (w >= 5) patterns.push('cross');
        const p = pick(patterns);
        let count = 0;
        if (p === 'single') {
          launch(chooseType(), rand(70, W - 70));
          count = 1;
        } else if (p === 'volley') {
          const n = randi(3, 4 + Math.min(2, Math.floor(w / 4)));
          for (let i = 0; i < n; i++) {
            launch(chooseType(), lerp(70, W - 70, (i + 0.5) / n) + rand(-15, 15));
          }
          count = n;
        } else if (p === 'arc') {
          const n = 5;
          const leftToRight = Math.random() < 0.5;
          for (let i = 0; i < n; i++) {
            pendingSpawns.push({
              delay: i * 0.14,
              type: chooseType(),
              x: leftToRight ? 60 + i * 90 : W - 60 - i * 90
            });
          }
          count = n;
        } else if (p === 'cross') {
          const a = launch(chooseType(), 40);
          a.vx = 260;
          const b = launch(chooseType(), W - 40);
          b.vx = -260;
          const c = launch(chooseType(), W / 2);
          c.vx = 0;
          c.vy *= 1.05;
          count = 3;
        }
        return count;
      }

      const pendingSpawns = [];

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

      function ring(x, y, color, maxR, width) {
        S.rings.push({ x, y, r: 6, maxR: maxR || 90, life: 0.5, max: 0.5, color, width: width || 4 });
      }

      function floater(x, y, text, color, size) {
        S.floaters.push({ x, y, text, color: color || '#fff', life: 1.0, size: size || 26, vy: -70 });
      }

      function shake(a) {
        S.shake = Math.max(S.shake, a);
      }

      function flash(color, a) {
        S.flashColor = color;
        S.flash = Math.max(S.flash, a);
      }

      function spawnPieces(t, angle) {
        for (let side = 0; side < 2; side++) {
          const dir = side === 0 ? 1 : -1;
          const nx = Math.cos(angle + Math.PI / 2) * dir;
          const ny = Math.sin(angle + Math.PI / 2) * dir;
          S.pieces.push({
            x: t.x, y: t.y,
            vx: t.vx * 0.4 + nx * 160,
            vy: t.vy * 0.2 + ny * 160 - 80,
            r: t.r,
            color: t.color,
            glow: t.glow,
            angle,
            rot: 0,
            rotV: dir * rand(3, 6),
            side,
            life: 1.2
          });
        }
      }

      // ---------------- 점수 & 콤보 ----------------
      function multiplier() {
        return Math.min(5, 1 + Math.floor(S.combo / 3) * 0.5);
      }

      function addScore(base, x, y, color) {
        const mult = multiplier();
        let pts = base * mult;
        if (S.doubleT > 0) pts *= 2;
        if (S.feverT > 0) pts *= 2;
        pts = Math.round(pts);
        S.score += pts;
        floater(x, y, '+' + pts + (mult >= 3 ? '!' : ''), color, mult >= 4 ? 32 : 26);
        return pts;
      }

      function registerHit() {
        S.combo++;
        S.maxCombo = Math.max(S.maxCombo, S.combo);
        S.comboTimer = COMBO_WINDOW;
        S.sliced++;
        if (S.feverT <= 0) {
          S.fever += 4 + Math.min(6, S.combo * 0.3);
          if (S.fever >= 100) startFever();
        }
        if (S.combo > 0 && S.combo % 10 === 0) {
          floater(W / 2, H * 0.42, S.combo + ' COMBO!', '#ffe066', 40);
          shake(8);
          ring(W / 2, H * 0.42, '#ffe066', 160, 5);
          sfxPortal('combo');
        }
      }

      function startFever() {
        S.fever = 100;
        S.feverT = FEVER_TIME;
        S.announce = { text: 'FEVER!!', sub: '점수 2배, 폭탄 없음', t: 1.6, color: '#ff66ff' };
        flash('#ff66ff', 0.5);
        shake(12);
        ring(W / 2, H / 2, '#ff66ff', 420, 8);
        synth.fever();
        sfxPortal('fever');
        S.targets.forEach((t) => {
          if (t.type === 'bomb' && !t.dead) {
            t.dead = true;
            burst(t.x, t.y, '#ff66ff', 14, 220, 4);
          }
        });
      }

      // ---------------- 피해 ----------------
      function damage(x, y, reason) {
        if (S.hurtT > 0) return;
        if (S.shield > 0) {
          S.shield--;
          ring(x, y, '#59a8ff', 140, 6);
          floater(x, y, '실드 방어!', '#59a8ff', 24);
          synth.armorHit();
          S.hurtT = 0.6;
          return;
        }
        S.lives--;
        S.hurtT = 1.0;
        S.combo = 0;
        S.comboTimer = 0;
        shake(reason === 'bomb' ? 22 : 12);
        flash('#ff2244', reason === 'bomb' ? 0.6 : 0.35);
        synth.hurt();
        sfxPortal('hit');
        if (S.lives <= 0) {
          gameOver();
        }
      }

      // ---------------- 슬라이스 처리 ----------------
      function sliceTarget(t, angle) {
        if (t.type === 'bomb') {
          t.dead = true;
          burst(t.x, t.y, '#ff3355', 50, 520, 6);
          burst(t.x, t.y, '#ffbb55', 30, 360, 5);
          ring(t.x, t.y, '#ff3355', 220, 8);
          ring(t.x, t.y, '#ffbb55', 140, 4);
          synth.bomb();
          sfxPortal('explode');
          floater(t.x, t.y, 'BOOM', '#ff3355', 34);
          damage(t.x, t.y, 'bomb');
          return;
        }
        if (t.type === 'armor' && t.hp > 1) {
          if (t.hitCd > 0) return;
          t.hp--;
          t.hitCd = 0.25;
          t.vy -= 120;
          burst(t.x, t.y, '#ffd23f', 16, 280, 4);
          ring(t.x, t.y, '#ffd23f', 70, 3);
          synth.armorHit();
          floater(t.x, t.y - 30, 'CRACK', '#ffd23f', 20);
          registerHit();
          return;
        }
        t.dead = true;
        registerHit();
        spawnPieces(t, angle);
        burst(t.x, t.y, t.color, 22, 360, 4);
        ring(t.x, t.y, t.color, 80, 3);
        synth.slice(S.combo);
        sfxPortal('pop');

        if (t.type === 'item') {
          activateItem(t.item, t.x, t.y);
          addScore(TYPES.item.score, t.x, t.y, t.color);
          return;
        }
        let base = TYPES[t.type].score;
        if (t.small) base = 60;
        addScore(base, t.x, t.y, t.color);
        if (t.type === 'gold') {
          shake(6);
          ring(t.x, t.y, '#7dff6a', 160, 6);
          burst(t.x, t.y, '#eaffd0', 30, 420, 3);
        }
        if (t.type === 'split' && !t.small) {
          for (let k = -1; k <= 1; k += 2) {
            makeTarget('orb', t.x, t.y, k * 200, -380, {
              r: 18,
              small: true,
              color: '#ff8ae6',
              glow: '#f0c',
              entered: true
            });
          }
        }
      }

      function activateItem(kind, x, y) {
        const info = ITEMS[kind];
        synth.item(kind);
        sfxPortal('powerup');
        ring(x, y, info.color, 200, 6);
        floater(x, y - 40, info.name, info.color, 24);
        if (kind === 'shield') {
          S.shield = Math.min(2, S.shield + 1);
        } else if (kind === 'double') {
          S.doubleT = 10;
        } else if (kind === 'slow') {
          S.slowT = 6;
        } else if (kind === 'nova') {
          flash('#ff66ff', 0.6);
          shake(16);
          ring(x, y, '#ff66ff', 520, 10);
          ring(x, y, '#ffffff', 380, 4);
          S.targets.forEach((t) => {
            if (t.dead) return;
            if (t.type === 'bomb') {
              t.dead = true;
              burst(t.x, t.y, '#ff66ff', 16, 260, 4);
            } else if (t.type !== 'item') {
              t.hp = 1;
              sliceTarget(t, Math.random() * TAU);
            }
          });
          S.shards.forEach((s) => {
            s.dead = true;
            burst(s.x, s.y, '#ff66ff', 6, 160, 3);
          });
          if (S.boss && S.boss.dying <= 0) hitBoss(6, x, y);
        }
      }

      function hitBoss(dmg, x, y) {
        const b = S.boss;
        if (!b || b.dying > 0) return;
        b.hp -= dmg;
        b.hitFlash = 0.12;
        burst(x, y, '#ff7799', 14, 300, 4);
        ring(b.x, b.y, '#ff3355', b.r + 30, 3);
        shake(4);
        synth.bossHit();
        addScore(80, x, y - 20, '#ff7799');
        registerHit();
        if (b.hp <= 0) {
          b.dying = 1.6;
          S.shards.forEach((s) => (s.dead = true));
          synth.bossDown();
          sfxPortal('win');
          shake(28);
          flash('#ffffff', 0.8);
          const bonus = 3000 * b.level;
          S.score += bonus;
          S.bossKills++;
          floater(b.x, b.y - 90, 'BOSS DOWN +' + bonus, '#ffe066', 34);
          for (let i = 0; i < 5; i++) {
            ring(b.x, b.y, pick(['#ff3355', '#ffe066', '#22e6ff', '#ff66ff']), 200 + i * 80, 8 - i);
          }
          burst(b.x, b.y, '#ff3355', 120, 700, 7);
          burst(b.x, b.y, '#ffe066', 80, 500, 5);
          S.lives = Math.min(MAX_LIVES, S.lives + 1);
          floater(W / 2, H * 0.55, '라이프 +1', '#7dff6a', 26);
        }
      }

      function processSegments() {
        if (!blade.segs.length) return;
        const segs = blade.segs.splice(0, blade.segs.length);
        for (const sg of segs) {
          if (sg.speed < SLICE_SPEED) continue;
          const angle = Math.atan2(sg.y2 - sg.y1, sg.x2 - sg.x1);
          for (const t of S.targets) {
            if (t.dead) continue;
            const d = segCircleDist(sg.x1, sg.y1, sg.x2, sg.y2, t.x, t.y);
            if (d < t.r + 6) sliceTarget(t, angle);
          }
          const b = S.boss;
          if (b && b.dying <= 0 && b.y > 0 && b.hitCd <= 0) {
            const d = segCircleDist(sg.x1, sg.y1, sg.x2, sg.y2, b.x, b.y);
            if (d < b.r) {
              b.hitCd = 0.16;
              hitBoss(1, (sg.x1 + sg.x2) / 2, (sg.y1 + sg.y2) / 2);
            }
          }
          for (const s of S.shards) {
            if (s.dead) continue;
            const d = segCircleDist(sg.x1, sg.y1, sg.x2, sg.y2, s.x, s.y);
            if (d < s.r) {
              s.dead = true;
              burst(s.x, s.y, '#ff3355', 18, 300, 4);
              ring(s.x, s.y, '#ff3355', 70, 3);
              damage(s.x, s.y, 'shard');
            }
          }
        }
      }

      // ---------------- 보스 업데이트 ----------------
      function updateBoss(dt) {
        const b = S.boss;
        if (!b) return;
        b.t += dt;
        b.spin += dt * (1 + (1 - b.hp / b.maxHp) * 2);
        b.hitCd = Math.max(0, b.hitCd - dt);
        b.hitFlash = Math.max(0, b.hitFlash - dt);

        if (b.dying > 0) {
          b.dying -= dt;
          if (Math.random() < 0.5) {
            burst(b.x + rand(-60, 60), b.y + rand(-60, 60), pick(['#ff3355', '#ffe066']), 6, 300, 5);
          }
          if (b.dying <= 0) {
            S.boss = null;
            S.waveClearDelay = 1.0;
          }
          return;
        }

        b.y = lerp(b.y, b.targetY + Math.sin(b.t * 1.3) * 30, Math.min(1, dt * 2));
        b.x = W / 2 + Math.sin(b.t * 0.8) * (W / 2 - b.r - 20);

        const ratio = b.hp / b.maxHp;
        b.phase = ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;

        b.shotT -= dt;
        if (b.shotT <= 0) {
          b.shotT = [1.8, 1.3, 0.9][b.phase] - b.level * 0.08;
          synth.bossShot();
          if (b.phase === 0) {
            for (let i = -1; i <= 1; i++) addShard(b.x, b.y + b.r * 0.6, i * 80, 220);
          } else if (b.phase === 1) {
            const n = 6;
            const off = b.t;
            for (let i = 0; i < n; i++) {
              const a = off + (i / n) * TAU;
              addShard(b.x, b.y, Math.cos(a) * 160, Math.abs(Math.sin(a)) * 160 + 100);
            }
          } else {
            const n = 9;
            for (let i = 0; i < n; i++) {
              const a = Math.PI * 0.15 + (i / (n - 1)) * Math.PI * 0.7;
              addShard(b.x, b.y, Math.cos(a) * 220, Math.sin(a) * 220);
            }
          }
        }

        b.minionT -= dt;
        if (b.minionT <= 0) {
          b.minionT = rand(1.6, 2.6);
          const type = Math.random() < 0.15 ? 'item' : pick(['orb', 'orb', 'split', 'gold']);
          launch(type, rand(70, W - 70));
        }
      }

      function addShard(x, y, vx, vy) {
        S.shards.push({ x, y, vx, vy, r: 12, dead: false, spin: 0, hist: [] });
      }

      // ---------------- 메인 업데이트 ----------------
      function update(rawDt) {
        globalT += rawDt;
        bg.update(rawDt, S && S.feverT > 0 ? 3 : 1);
        if (mode !== 'play') return;

        S.time += rawDt;
        const slow = S.slowT > 0 ? 0.45 : 1;
        const dt = rawDt * slow;

        // 키보드 칼날
        updateKeyboardBlade(rawDt);

        // 타이머
        S.hurtT = Math.max(0, S.hurtT - rawDt);
        S.doubleT = Math.max(0, S.doubleT - rawDt);
        S.slowT = Math.max(0, S.slowT - rawDt);
        S.shake = Math.max(0, S.shake - rawDt * 40);
        S.flash = Math.max(0, S.flash - rawDt * 1.8);
        if (S.announce) {
          S.announce.t -= rawDt;
          if (S.announce.t <= 0) S.announce = null;
        }
        if (S.comboTimer > 0) {
          S.comboTimer -= rawDt;
          if (S.comboTimer <= 0) S.combo = 0;
        }
        if (S.feverT > 0) {
          S.feverT -= rawDt;
          S.fever = (S.feverT / FEVER_TIME) * 100;
          if (S.feverT <= 0) {
            S.feverT = 0;
            S.fever = 0;
            floater(W / 2, H * 0.4, 'FEVER END', '#ff99ff', 24);
          }
        }

        // 스폰
        if (S.waveBanner > 0) S.waveBanner -= rawDt;
        if (!S.boss && S.waveBanner <= 0 && S.waveCount < S.waveTarget) {
          S.spawnTimer -= dt;
          if (S.spawnTimer <= 0) {
            S.waveCount += spawnPattern();
            let interval = Math.max(0.5, 1.25 - S.wave * 0.06);
            if (S.feverT > 0) interval *= 0.55;
            S.spawnTimer = interval * rand(0.85, 1.2);
          }
        }
        for (let i = pendingSpawns.length - 1; i >= 0; i--) {
          const p = pendingSpawns[i];
          p.delay -= dt;
          if (p.delay <= 0) {
            launch(p.type, p.x);
            pendingSpawns.splice(i, 1);
          }
        }

        // 보스
        if (S.boss && S.waveBanner <= 0.6) updateBoss(dt);

        // 칼날 판정
        processSegments();

        // 타깃 이동
        for (const t of S.targets) {
          if (t.dead) continue;
          t.hist.push(t.x, t.y);
          if (t.hist.length > 12) t.hist.splice(0, 2);
          t.vy += GRAVITY * dt;
          t.x += t.vx * dt;
          t.y += t.vy * dt;
          t.spin += t.spinV * dt;
          t.hitCd = Math.max(0, t.hitCd - dt);
          if (t.x < t.r) { t.x = t.r; t.vx = Math.abs(t.vx); }
          if (t.x > W - t.r) { t.x = W - t.r; t.vx = -Math.abs(t.vx); }
          if (t.y < H) t.entered = true;
          if (t.entered && t.y > H + t.r + 20 && t.vy > 0) {
            t.dead = true;
            if (t.type !== 'bomb' && t.type !== 'gold' && t.type !== 'item' && !t.small) {
              synth.miss();
              floater(clamp(t.x, 40, W - 40), H - 60, 'MISS', '#ff5577', 24);
              damage(clamp(t.x, 40, W - 40), H - 40, 'miss');
              if (mode !== 'play') return;
            }
          }
        }
        S.targets = S.targets.filter((t) => !t.dead);

        // 보스 탄
        for (const s of S.shards) {
          if (s.dead) continue;
          s.hist.push(s.x, s.y);
          if (s.hist.length > 10) s.hist.splice(0, 2);
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.spin += dt * 8;
          if (s.y > H + 30 || s.x < -30 || s.x > W + 30) s.dead = true;
        }
        S.shards = S.shards.filter((s) => !s.dead);

        // 조각
        for (const p of S.pieces) {
          p.vy += GRAVITY * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.rotV * dt;
          p.life -= rawDt;
        }
        S.pieces = S.pieces.filter((p) => p.life > 0 && p.y < H + 80);

        // 파티클
        for (const p of S.particles) {
          p.vx *= 0.96;
          p.vy = p.vy * 0.96 + 260 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= rawDt;
        }
        S.particles = S.particles.filter((p) => p.life > 0);

        for (const r of S.rings) {
          r.life -= rawDt;
          r.r = lerp(r.maxR, 6, Math.max(0, r.life / r.max));
        }
        S.rings = S.rings.filter((r) => r.life > 0);

        for (const f of S.floaters) {
          f.y += f.vy * rawDt;
          f.vy *= 0.97;
          f.life -= rawDt;
        }
        S.floaters = S.floaters.filter((f) => f.life > 0);

        // 칼날 잔상 정리
        const now = performance.now();
        while (blade.trail.length && now - blade.trail[0].t > 140) blade.trail.shift();

        // 웨이브 클리어
        if (!S.boss && S.waveBanner <= 0 && S.waveCount >= S.waveTarget && S.targets.length === 0 && pendingSpawns.length === 0) {
          if (S.waveClearDelay <= 0) S.waveClearDelay = 0.9;
        }
        if (S.waveClearDelay > 0) {
          S.waveClearDelay -= rawDt;
          if (S.waveClearDelay <= 0) {
            const bonus = 200 * S.wave;
            S.score += bonus;
            floater(W / 2, H * 0.5, 'WAVE CLEAR +' + bonus, '#7dff6a', 30);
            S.wave++;
            setupWave();
          }
        }
      }

      function updateKeyboardBlade(dt) {
        let dx = 0;
        let dy = 0;
        if (kb.left) dx -= 1;
        if (kb.right) dx += 1;
        if (kb.up) dy -= 1;
        if (kb.down) dy += 1;
        if (!dx && !dy) return;
        const len = Math.hypot(dx, dy);
        const sp = kb.fast ? 1300 : 820;
        const nx = clamp(kb.x + (dx / len) * sp * dt, 10, W - 10);
        const ny = clamp(kb.y + (dy / len) * sp * dt, 70, H - 10);
        blade.segs.push({ x1: kb.x, y1: kb.y, x2: nx, y2: ny, speed: sp });
        kb.x = nx;
        kb.y = ny;
        blade.x = nx;
        blade.y = ny;
        blade.trail.push({ x: nx, y: ny, t: performance.now() });
      }

      // ---------------- 렌더 ----------------
      function render() {
        g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
        g.clearRect(0, 0, W, H);

        const fever = S && S.feverT > 0;
        const bossMode = S && !!S.boss;
        g.save();
        if (S && S.shake > 0 && mode === 'play') {
          g.translate(rand(-S.shake, S.shake) * 0.5, rand(-S.shake, S.shake) * 0.5);
        }
        bg.draw(g, globalT, fever, bossMode);

        if (mode === 'title') {
          g.restore();
          drawTitle();
          return;
        }

        drawBoss();
        drawShards();
        drawTargets();
        drawPieces();
        drawParticles();
        drawRings();
        drawBlade();
        drawFloaters();
        g.restore();

        drawHUD();
        drawAnnounce();

        if (S.slowT > 0) {
          g.fillStyle = `rgba(120,255,120,${0.06 + 0.03 * Math.sin(globalT * 6)})`;
          g.fillRect(0, 0, W, H);
        }
        if (S.flash > 0) {
          g.globalAlpha = Math.min(0.7, S.flash);
          g.fillStyle = S.flashColor;
          g.fillRect(0, 0, W, H);
          g.globalAlpha = 1;
        }
        if (S.hurtT > 0) {
          const a = S.hurtT * 0.4;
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
        const demo = [
          { type: 'orb', x: 110, ph: 0 },
          { type: 'split', x: 200, ph: 1.2 },
          { type: 'armor', x: 290, ph: 2.4 },
          { type: 'bomb', x: 380, ph: 3.6 }
        ];
        demo.forEach((d) => {
          const T = TYPES[d.type];
          const y = 560 - Math.abs(Math.sin(t * 1.3 + d.ph)) * 140;
          drawCore(g, d.x, y, T.r * 0.9, T.color, T.glow, t * 2, d.type, 2);
        });
        g.save();
        g.textAlign = 'center';
        g.shadowColor = '#22e6ff';
        g.shadowBlur = 30;
        g.fillStyle = '#e8fbff';
        g.font = '900 60px sans-serif';
        g.fillText('NEON', W / 2, 200);
        g.shadowColor = '#ff4fd8';
        g.fillStyle = '#ffd6f6';
        g.fillText('BLADE', W / 2, 266);
        g.shadowBlur = 0;
        g.fillStyle = '#9fb4ff';
        g.font = '600 17px sans-serif';
        g.fillText('스와이프로 코어를 베고, 폭탄은 피하라', W / 2, 310);
        g.font = '14px sans-serif';
        g.fillStyle = '#7f8bb8';
        g.fillText('일반 · 분열 · 장갑(2회) · 폭탄', W / 2, 620);
        g.fillText('키보드: 방향키/WASD 이동, Shift 가속, P 일시정지', W / 2, 700);
        const a = 0.55 + 0.45 * Math.sin(t * 4);
        g.globalAlpha = a;
        g.fillStyle = '#ffffff';
        g.font = '800 24px sans-serif';
        g.fillText('탭 / 클릭 / Enter 로 시작', W / 2, 760);
        g.restore();
      }

      function drawTargets() {
        for (const t of S.targets) {
          // 잔상
          g.save();
          g.globalCompositeOperation = 'lighter';
          for (let i = 0; i < t.hist.length; i += 2) {
            const k = i / t.hist.length;
            g.globalAlpha = k * 0.25;
            g.fillStyle = t.color;
            g.beginPath();
            g.arc(t.hist[i], t.hist[i + 1], t.r * (0.4 + k * 0.5), 0, TAU);
            g.fill();
          }
          g.restore();
          const label = t.type === 'item' ? ITEMS[t.item].label : null;
          drawCore(g, t.x, t.y, t.r, t.color, t.glow, t.spin, t.type, t.hp, label);
          if (t.type === 'bomb' && Math.sin(globalT * 20) > 0) {
            g.fillStyle = '#fff';
            g.beginPath();
            g.arc(t.x + t.r * 0.5, t.y - t.r * 0.9, 4, 0, TAU);
            g.fill();
          }
        }
      }

      function drawPieces() {
        for (const p of S.pieces) {
          g.save();
          g.globalAlpha = clamp(p.life, 0, 1);
          g.translate(p.x, p.y);
          g.rotate(p.angle + p.rot);
          g.shadowColor = p.glow;
          g.shadowBlur = 14;
          g.fillStyle = p.color;
          g.beginPath();
          if (p.side === 0) g.arc(0, 0, p.r, 0, Math.PI);
          else g.arc(0, 0, p.r, Math.PI, TAU);
          g.closePath();
          g.fill();
          g.shadowBlur = 0;
          g.fillStyle = 'rgba(255,255,255,0.85)';
          g.fillRect(-p.r, -1.5, p.r * 2, 3);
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
          const pop = 1 + Math.max(0, f.life - 0.8) * 2;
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

      function drawBlade() {
        const tr = blade.trail;
        if (tr.length < 2) return;
        const now = performance.now();
        const fever = S.feverT > 0;
        g.save();
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        g.lineJoin = 'round';
        for (let i = 1; i < tr.length; i++) {
          const a = tr[i - 1];
          const b = tr[i];
          const age = 1 - (now - b.t) / 140;
          if (age <= 0) continue;
          const k = i / tr.length;
          g.strokeStyle = fever ? `hsla(${(globalT * 300 + i * 20) % 360},100%,65%,${age})` : `rgba(80,230,255,${age * 0.8})`;
          g.lineWidth = 14 * k * age + 1;
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
          g.strokeStyle = `rgba(255,255,255,${age})`;
          g.lineWidth = 4 * k * age + 0.5;
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
        }
        const last = tr[tr.length - 1];
        g.fillStyle = '#ffffff';
        g.shadowColor = '#22e6ff';
        g.shadowBlur = 18;
        g.beginPath();
        g.arc(last.x, last.y, 5, 0, TAU);
        g.fill();
        g.restore();
      }

      function drawShards() {
        g.save();
        for (const s of S.shards) {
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
          g.shadowBlur = 16;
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
        g.translate(b.x, b.y);
        const dyingScale = b.dying > 0 ? 1 + (1.6 - b.dying) * 0.2 : 1;
        g.scale(dyingScale, dyingScale);
        if (b.dying > 0) g.globalAlpha = clamp(b.dying / 1.6, 0, 1);

        // 외곽 회전 링
        g.strokeStyle = b.phase === 2 ? '#ff3355' : b.phase === 1 ? '#ff8844' : '#ff4fd8';
        g.lineWidth = 4;
        g.shadowColor = g.strokeStyle;
        g.shadowBlur = 20;
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          const st = b.spin * (k % 2 ? -1 : 1) + k;
          g.arc(0, 0, b.r + 14 + k * 10, st, st + Math.PI * 1.3);
          g.stroke();
        }
        // 몸체
        const grd = g.createRadialGradient(0, 0, 8, 0, 0, b.r);
        grd.addColorStop(0, b.hitFlash > 0 ? '#ffffff' : '#ffd0e0');
        grd.addColorStop(0.4, b.hitFlash > 0 ? '#ffffff' : '#ff3355');
        grd.addColorStop(1, '#2a0010');
        g.fillStyle = grd;
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + b.spin * 0.3;
          const rr = b.r * (i % 2 ? 0.86 : 1);
          if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath();
        g.fill();
        // 눈
        g.shadowBlur = 0;
        g.fillStyle = '#05030c';
        g.beginPath();
        g.ellipse(0, 0, b.r * 0.42, b.r * 0.24, 0, 0, TAU);
        g.fill();
        const ex = Math.cos(globalT * 2) * b.r * 0.18;
        g.fillStyle = '#ffe066';
        g.shadowColor = '#ffe066';
        g.shadowBlur = 16;
        g.beginPath();
        g.arc(ex, 0, b.r * 0.13, 0, TAU);
        g.fill();
        g.restore();

        // 보스 HP 바
        if (b.dying <= 0) {
          const bw = 300;
          const bx = (W - bw) / 2;
          const by = 108;
          g.save();
          g.fillStyle = 'rgba(255,255,255,0.08)';
          g.fillRect(bx, by, bw, 10);
          const ratio = clamp(b.hp / b.maxHp, 0, 1);
          const hg = g.createLinearGradient(bx, 0, bx + bw, 0);
          hg.addColorStop(0, '#ff3355');
          hg.addColorStop(1, '#ffaa22');
          g.fillStyle = hg;
          g.shadowColor = '#ff3355';
          g.shadowBlur = 10;
          g.fillRect(bx, by, bw * ratio, 10);
          g.shadowBlur = 0;
          g.fillStyle = '#ffd0d8';
          g.font = '700 12px sans-serif';
          g.textAlign = 'center';
          g.fillText('CORE TYRANT  LV.' + b.level, W / 2, by - 6);
          g.restore();
        }
      }

      function drawHUD() {
        g.save();
        // 점수
        g.textAlign = 'left';
        g.fillStyle = '#ffffff';
        g.shadowColor = '#22e6ff';
        g.shadowBlur = 10;
        g.font = '900 30px sans-serif';
        g.fillText(S.score.toLocaleString(), 18, 46);
        g.shadowBlur = 0;
        g.font = '700 13px sans-serif';
        g.fillStyle = isBossWave(S.wave) ? '#ff7799' : '#8fd8ff';
        g.fillText((isBossWave(S.wave) ? 'BOSS ' : 'WAVE ') + S.wave, 20, 68);

        // 라이프
        for (let i = 0; i < MAX_LIVES; i++) {
          const x = 120 + i * 24;
          const alive = i < S.lives;
          g.fillStyle = alive ? '#ff4f7a' : 'rgba(255,255,255,0.15)';
          g.shadowColor = '#ff4f7a';
          g.shadowBlur = alive ? 10 : 0;
          g.beginPath();
          g.moveTo(x, 66);
          g.lineTo(x + 8, 58);
          g.lineTo(x, 50);
          g.lineTo(x - 8, 58);
          g.closePath();
          g.fill();
        }
        g.shadowBlur = 0;
        // 실드
        for (let i = 0; i < S.shield; i++) {
          g.strokeStyle = '#59a8ff';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(200 + i * 20, 58, 7, 0, TAU);
          g.stroke();
        }

        // 일시정지 버튼
        const pb = PAUSE_BTN;
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.strokeStyle = 'rgba(140,220,255,0.6)';
        g.lineWidth = 2;
        roundRect(pb.x, pb.y, pb.w, pb.h, 10);
        g.fill();
        g.stroke();
        g.fillStyle = '#dff6ff';
        g.fillRect(pb.x + 14, pb.y + 12, 6, 20);
        g.fillRect(pb.x + 25, pb.y + 12, 6, 20);

        // 콤보 & 배수
        const mult = multiplier();
        if (S.combo > 1) {
          g.textAlign = 'right';
          g.font = '900 22px sans-serif';
          g.fillStyle = mult >= 4 ? '#ffe066' : '#ffffff';
          g.shadowColor = '#ffe066';
          g.shadowBlur = mult >= 3 ? 14 : 0;
          g.fillText(S.combo + ' COMBO', W - 70, 36);
          g.shadowBlur = 0;
          g.font = '800 15px sans-serif';
          g.fillStyle = '#ffb3f0';
          g.fillText('x' + mult.toFixed(1), W - 70, 56);
          // 콤보 타이머 바
          g.fillStyle = 'rgba(255,255,255,0.12)';
          g.fillRect(W - 170, 62, 100, 3);
          g.fillStyle = '#ffe066';
          g.fillRect(W - 170, 62, 100 * clamp(S.comboTimer / COMBO_WINDOW, 0, 1), 3);
        }

        // 피버 게이지 (하단)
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
          fg.addColorStop(1, '#22e6ff');
        }
        g.fillStyle = fg;
        g.shadowColor = '#ff4fd8';
        g.shadowBlur = S.fever > 90 ? 16 : 6;
        roundRect(gx, gy, gw * clamp(S.fever / 100, 0, 1), 10, 5);
        g.fill();
        g.shadowBlur = 0;
        g.font = '800 11px sans-serif';
        g.textAlign = 'left';
        g.fillStyle = '#ffd6f6';
        g.fillText(S.feverT > 0 ? 'FEVER  ' + S.feverT.toFixed(1) + 's' : 'FEVER', gx, gy - 6);

        // 버프 아이콘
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
        g.translate(W / 2, H * 0.36);
        g.scale(sc, sc);
        g.textAlign = 'center';
        g.font = '900 52px sans-serif';
        g.shadowColor = a.color;
        g.shadowBlur = 24;
        g.fillStyle = '#ffffff';
        g.fillText(a.text, 0, 0);
        g.shadowBlur = 0;
        if (a.sub) {
          g.font = '600 16px sans-serif';
          g.fillStyle = a.color;
          g.fillText(a.sub, 0, 34);
        }
        g.restore();
      }

      function drawPause() {
        g.save();
        g.fillStyle = 'rgba(3,2,10,0.7)';
        g.fillRect(0, 0, W, H);
        g.textAlign = 'center';
        g.fillStyle = '#ffffff';
        g.shadowColor = '#22e6ff';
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
        overlay.style.display = 'none';
        overlay.innerHTML = '';
        pendingSpawns.length = 0;
        kb.x = W / 2;
        kb.y = H * 0.5;
        mode = 'play';   // reset()→setupWave() 의 시작 효과음이 타이틀 가드에 막히지 않게 먼저 전환
        reset();
      }

      function togglePause() {
        if (mode === 'play') {
          mode = 'pause';
          blade.down = false;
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
        try { if (typeof api.addCoins === 'function') api.addCoins(coins, '네온 블레이드 ' + score + '점'); } catch (e) {}
        setTimeout(() => {
          if (!destroyed && mode === 'over') showResult(score, coins, isBest);
        }, 700);
      }

      function showResult(score, coins, isBest) {
        overlay.innerHTML = '';
        overlay.style.display = 'flex';
        const card = document.createElement('div');
        card.style.cssText = [
          'width:min(86%,360px)', 'padding:28px 22px', 'border-radius:20px',
          'background:linear-gradient(160deg,#141033,#0a0718)',
          'border:2px solid rgba(34,230,255,0.5)',
          'box-shadow:0 0 40px rgba(34,230,255,0.25),inset 0 0 30px rgba(255,79,216,0.08)',
          'color:#fff', 'text-align:center'
        ].join(';');
        const rows = [
          ['도달 웨이브', S.wave],
          ['최대 콤보', S.maxCombo],
          ['벤 코어', S.sliced],
          ['보스 격파', S.bossKills],
          ['획득 코인', '+' + coins]
        ];
        card.innerHTML =
          '<div style="font:900 28px sans-serif;letter-spacing:2px;color:#22e6ff;text-shadow:0 0 14px #22e6ff">GAME OVER</div>' +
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
          'background:linear-gradient(90deg,#22e6ff,#ff4fd8)',
          'box-shadow:0 0 20px rgba(34,230,255,0.5)'
        ].join(';');
        btn.addEventListener('click', onRetry);
        card.appendChild(btn);
        overlay.appendChild(card);
        retryBtn = btn;
      }

      let retryBtn = null;
      function onRetry(e) {
        if (e) e.stopPropagation();
        if (retryBtn) retryBtn.removeEventListener('click', onRetry);
        retryBtn = null;
        startGame();
      }

      // ---------------- 입력 ----------------
      function toLocal(e) {
        const rect = canvas.getBoundingClientRect();
        let x = ((e.clientX - rect.left) / rect.width) * W;
        let y = ((e.clientY - rect.top) / rect.height) * H;
        if (e.pointerType === 'touch') y -= TOUCH_OFFSET;
        return { x, y };
      }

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
        const p = toLocal(e);
        blade.down = true;
        blade.pointerId = e.pointerId;
        blade.lastX = p.x;
        blade.lastY = p.y;
        blade.lastMove = performance.now();
        blade.trail.length = 0;
        blade.trail.push({ x: p.x, y: p.y, t: blade.lastMove });
        try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      }

      function onPointerMove(e) {
        if (!blade.down || mode !== 'play') return;
        if (blade.pointerId !== null && e.pointerId !== blade.pointerId) return;
        e.preventDefault();
        const p = toLocal(e);
        const now = performance.now();
        const dtm = Math.max(1, now - blade.lastMove) / 1000;
        const dist = Math.hypot(p.x - blade.lastX, p.y - blade.lastY);
        if (dist < 1) return;
        blade.segs.push({ x1: blade.lastX, y1: blade.lastY, x2: p.x, y2: p.y, speed: dist / dtm });
        blade.trail.push({ x: p.x, y: p.y, t: now });
        if (blade.trail.length > 40) blade.trail.shift();
        blade.lastX = p.x;
        blade.lastY = p.y;
        blade.lastMove = now;
        blade.x = p.x;
        blade.y = p.y;
      }

      function onPointerUp(e) {
        if (blade.pointerId !== null && e.pointerId !== blade.pointerId) return;
        blade.down = false;
        blade.pointerId = null;
        try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
      }

      function isTypingTarget() {
        const a = document.activeElement;
        if (!a) return false;
        const tag = a.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable;
      }

      const KEYMAP = {
        ArrowUp: 'up', KeyW: 'up',
        ArrowDown: 'down', KeyS: 'down',
        ArrowLeft: 'left', KeyA: 'left',
        ArrowRight: 'right', KeyD: 'right'
      };

      function onKeyDown(e) {
        if (isTypingTarget()) return;
        const k = KEYMAP[e.code];
        if (k) {
          kb[k] = true;
          e.preventDefault();
          return;
        }
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
          kb.fast = true;
          return;
        }
        if (e.code === 'KeyP' || e.code === 'Escape') {
          e.preventDefault();
          togglePause();
          return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (mode === 'title') startGame();
          else if (mode === 'over' && overlay.style.display === 'flex') onRetry();
          else if (mode === 'pause') togglePause();
        }
      }

      function onKeyUp(e) {
        const k = KEYMAP[e.code];
        if (k) kb[k] = false;
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') kb.fast = false;
      }

      function onBlur() {
        kb.up = kb.down = kb.left = kb.right = kb.fast = false;
        blade.down = false;
        if (mode === 'play') togglePause();
      }

      function onVisibility() {
        if (document.hidden && mode === 'play') togglePause();
      }

      function onContextMenu(e) {
        e.preventDefault();
      }

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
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
        if (!S) reset();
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
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('pointermove', onPointerMove);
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
            return { mode: mode, score: S ? S.score : 0, wave: S ? S.wave : 0, combo: S ? S.maxCombo : 0, sliced: S ? S.sliced : 0, overlay: overlay.style.display === 'flex', paused: mode === 'pause' };
          },
          start: function () { startGame(); },
          forceOver: function () { if (mode === 'play') gameOver(); },
          addScore: function (v) { if (S) S.score = v; }
        }
      };
    }
  });
})();
