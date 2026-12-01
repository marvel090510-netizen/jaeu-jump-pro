(function () {
  'use strict';

  if (typeof window === 'undefined') return;
  window.GameLand = window.GameLand || {
    _registry: [],
    register: function (def) {
      this._registry.push(def);
    }
  };

  // ============================================================================
  // CONSTANTS & CONFIGURATION
  // ============================================================================

  const VIRTUAL_W = 480;
  const VIRTUAL_H = 854;
  const MAX_DPR = 2;
  const MAX_COINS_PER_RUN = 40;

  const GRID_COLS = 6;
  const GRID_ROWS = 8;
  const CELL_SIZE = 66;
  const GRID_GAP = 6;
  const GRID_W = GRID_COLS * CELL_SIZE + (GRID_COLS - 1) * GRID_GAP;
  const GRID_H = GRID_ROWS * CELL_SIZE + (GRID_ROWS - 1) * GRID_GAP;
  const GRID_OFFSET_X = Math.floor((VIRTUAL_W - GRID_W) / 2);
  const GRID_OFFSET_Y = 178;

  const CORE_COL = 2;
  const CORE_ROW = 4;

  const MAX_INTEGRITY = 5;
  const MAX_ENERGY = 100;
  const CONDUIT_COST = 14;
  const UPGRADE_COST = 20;
  const ENERGY_REGEN_BASE = 9.5;
  const COMBO_WINDOW = 4.2;
  const FEVER_THRESHOLD = 6;
  const FEVER_DURATION = 9.5;

  const ACCENTS = ['#00f0ff', '#ff2a85'];

  const PALETTE = {
    bgTop: '#060818',
    bgMid: '#0b102b',
    bgBot: '#120826',
    gridBg: 'rgba(10, 18, 42, 0.72)',
    gridBorder: 'rgba(0, 240, 255, 0.22)',
    cellEmpty: 'rgba(18, 28, 58, 0.65)',
    cellHover: 'rgba(0, 240, 255, 0.18)',
    conduit: '#00f0ff',
    conduitGlow: 'rgba(0, 240, 255, 0.55)',
    feverPrimary: '#ff2a85',
    feverGold: '#ffd84d',
    core: '#00f0ff',
    coreInner: '#ffffff',
    danger: '#ff3355',
    shield: '#38f8b8',
    textMain: '#f2f7ff',
    textMuted: '#8ea4c8'
  };

  const NODE_TYPES = {
    RESIDENTIAL: {
      id: 'RESIDENTIAL',
      label: '주거',
      color: '#38d9ff',
      glow: 'rgba(56, 217, 255, 0.55)',
      baseScore: 120,
      energyReward: 22,
      baseTime: 16.0,
      symbol: 'H'
    },
    INDUSTRIAL: {
      id: 'INDUSTRIAL',
      label: '산업',
      color: '#ffb830',
      glow: 'rgba(255, 184, 48, 0.55)',
      baseScore: 180,
      energyReward: 28,
      baseTime: 14.5,
      symbol: 'F'
    },
    BIOLAB: {
      id: 'BIOLAB',
      label: '바이오',
      color: '#34f5a8',
      glow: 'rgba(52, 245, 168, 0.55)',
      baseScore: 220,
      energyReward: 34,
      baseTime: 13.5,
      symbol: 'B'
    },
    QUANTUM: {
      id: 'QUANTUM',
      label: '퀀텀',
      color: '#e056ff',
      glow: 'rgba(224, 86, 255, 0.6)',
      baseScore: 300,
      energyReward: 40,
      baseTime: 12.0,
      symbol: 'Q'
    }
  };

  const ITEM_TYPES = {
    CAPACITOR: {
      id: 'CAPACITOR',
      label: '축전기',
      color: '#ffe047',
      glow: 'rgba(255, 224, 71, 0.65)',
      symbol: '⚡'
    },
    CRYO: {
      id: 'CRYO',
      label: '냉각기',
      color: '#7ef9ff',
      glow: 'rgba(126, 249, 255, 0.65)',
      symbol: '❄'
    },
    QUANTUM_BRIDGE: {
      id: 'QUANTUM_BRIDGE',
      label: '브릿지',
      color: '#ff52c2',
      glow: 'rgba(255, 82, 194, 0.65)',
      symbol: '◈'
    }
  };

  const CRISIS_TYPES = {
    EMP_STORM: {
      id: 'EMP_STORM',
      title: 'EMP 폭풍 경보',
      desc: '실드 노드를 연결해 폭풍을 차단하세요!',
      color: '#ff3355',
      duration: 14.0
    },
    OVERLOAD_BOSS: {
      id: 'OVERLOAD_BOSS',
      title: '메가 코어 과부하',
      desc: '보스 코어에 3회 전력을 공급하세요!',
      color: '#ff6b2b',
      duration: 18.0
    }
  };

  const DIRS = [
    { dc: 0, dr: -1 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: -1, dr: 0 }
  ];

  // ============================================================================
  // UTILITY FUNCTIONS
  // ============================================================================

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(randRange(min, max + 1));
  }

  function distSq(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return dx * dx + dy * dy;
  }

  function cellCenter(col, row) {
    return {
      x: GRID_OFFSET_X + col * (CELL_SIZE + GRID_GAP) + CELL_SIZE * 0.5,
      y: GRID_OFFSET_Y + row * (CELL_SIZE + GRID_GAP) + CELL_SIZE * 0.5
    };
  }

  function pointToCell(x, y) {
    const rx = x - GRID_OFFSET_X;
    const ry = y - GRID_OFFSET_Y;
    if (rx < 0 || ry < 0) return null;
    const stride = CELL_SIZE + GRID_GAP;
    const col = Math.floor(rx / stride);
    const row = Math.floor(ry / stride);
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return null;
    const localX = rx - col * stride;
    const localY = ry - row * stride;
    if (localX > CELL_SIZE || localY > CELL_SIZE) return null;
    return { col: col, row: row };
  }

  function isAdjacent(c1, r1, c2, r2) {
    return Math.abs(c1 - c2) + Math.abs(r1 - r2) === 1;
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function safeSfx(api, methodName) {
    if (!api || !api.sfx || typeof api.sfx !== 'object') return;
    const fn = api.sfx[methodName];
    if (typeof fn === 'function') {
      try {
        fn.call(api.sfx);
      } catch (_) {
        // Ignore audio context autoplay errors
      }
    }
  }

  function isEditableElement(el) {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    return false;
  }

  // ============================================================================
  // MULTI-LAYER PARALLAX BACKGROUND RENDERER
  // ============================================================================

  function createBackgroundState() {
    const stars = [];
    for (let i = 0; i < 55; i++) {
      stars.push({
        x: Math.random() * VIRTUAL_W,
        y: Math.random() * VIRTUAL_H,
        r: randRange(0.7, 2.2),
        speed: randRange(6, 22),
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() < 0.5 ? '#00f0ff' : '#ff2a85'
      });
    }

    const farBuildings = [];
    let bx = 0;
    while (bx < VIRTUAL_W + 60) {
      const bw = randRange(28, 62);
      const bh = randRange(90, 210);
      farBuildings.push({
        x: bx,
        w: bw,
        h: bh,
        accent: Math.random() < 0.45 ? '#00f0ff' : '#9c4dff'
      });
      bx += bw + randRange(4, 14);
    }

    const nearBuildings = [];
    let nx = -20;
    while (nx < VIRTUAL_W + 80) {
      const nw = randRange(36, 76);
      const nh = randRange(50, 130);
      nearBuildings.push({
        x: nx,
        w: nw,
        h: nh,
        windows: randInt(2, 5)
      });
      nx += nw + randRange(8, 22);
    }

    const dataStreams = [];
    for (let i = 0; i < 12; i++) {
      dataStreams.push({
        x: randRange(12, VIRTUAL_W - 12),
        y: randRange(0, VIRTUAL_H),
        len: randRange(45, 130),
        speed: randRange(40, 110),
        color: i % 2 === 0 ? 'rgba(0, 240, 255, 0.14)' : 'rgba(255, 42, 133, 0.12)'
      });
    }

    return {
      stars: stars,
      farBuildings: farBuildings,
      nearBuildings: nearBuildings,
      dataStreams: dataStreams,
      scrollFar: 0,
      scrollNear: 0
    };
  }

  function updateBackground(bg, dt, feverActive, speedScale) {
    const mult = (feverActive ? 2.4 : 1.0) * speedScale;
    bg.scrollFar = (bg.scrollFar + 10 * dt * mult) % (VIRTUAL_W + 60);
    bg.scrollNear = (bg.scrollNear + 24 * dt * mult) % (VIRTUAL_W + 80);

    for (let i = 0; i < bg.stars.length; i++) {
      const s = bg.stars[i];
      s.y += s.speed * dt * mult;
      if (s.y > VIRTUAL_H + 4) {
        s.y = -4;
        s.x = Math.random() * VIRTUAL_W;
      }
    }

    for (let i = 0; i < bg.dataStreams.length; i++) {
      const d = bg.dataStreams[i];
      d.y += d.speed * dt * mult;
      if (d.y - d.len > VIRTUAL_H) {
        d.y = -d.len;
        d.x = randRange(12, VIRTUAL_W - 12);
      }
    }
  }

  function renderBackground(ctx, bg, t, feverActive, feverPulse, crisisActive) {
    // Sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_H);
    if (feverActive) {
      grad.addColorStop(0, '#140626');
      grad.addColorStop(0.5, '#1b0b38');
      grad.addColorStop(1, '#26082c');
    } else if (crisisActive) {
      grad.addColorStop(0, '#190612');
      grad.addColorStop(0.5, '#1d0a22');
      grad.addColorStop(1, '#120820');
    } else {
      grad.addColorStop(0, PALETTE.bgTop);
      grad.addColorStop(0.55, PALETTE.bgMid);
      grad.addColorStop(1, PALETTE.bgBot);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    // Subtle radial aurora behind grid
    const aurora = ctx.createRadialGradient(
      VIRTUAL_W * 0.5,
      VIRTUAL_H * 0.48,
      20,
      VIRTUAL_W * 0.5,
      VIRTUAL_H * 0.48,
      320
    );
    if (feverActive) {
      aurora.addColorStop(0, 'rgba(255, 42, 133, 0.24)');
      aurora.addColorStop(0.5, 'rgba(0, 240, 255, 0.12)');
      aurora.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      aurora.addColorStop(0, 'rgba(0, 240, 255, 0.14)');
      aurora.addColorStop(0.6, 'rgba(120, 60, 255, 0.07)');
      aurora.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    ctx.fillStyle = aurora;
    ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);

    // Layer 1: Stars
    for (let i = 0; i < bg.stars.length; i++) {
      const s = bg.stars[i];
      const alpha = 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.5 + s.phase));
      ctx.fillStyle = s.hue;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Layer 2: Vertical neon data streams
    ctx.lineWidth = 1.5;
    for (let i = 0; i < bg.dataStreams.length; i++) {
      const d = bg.dataStreams[i];
      ctx.strokeStyle = feverActive ? 'rgba(255, 216, 77, 0.22)' : d.color;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - d.len);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    // Layer 3: Far skyline parallax
    const farSpan = VIRTUAL_W + 60;
    ctx.fillStyle = 'rgba(12, 18, 44, 0.72)';
    for (let i = 0; i < bg.farBuildings.length; i++) {
      const b = bg.farBuildings[i];
      const drawX = ((b.x - bg.scrollFar) % farSpan + farSpan) % farSpan - 40;
      const drawY = VIRTUAL_H - b.h;
      ctx.fillRect(drawX, drawY, b.w, b.h);
      ctx.fillStyle = b.accent;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(drawX, drawY, b.w, 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(12, 18, 44, 0.72)';
    }

    // Layer 4: Near skyline parallax
    const nearSpan = VIRTUAL_W + 80;
    for (let i = 0; i < bg.nearBuildings.length; i++) {
      const b = bg.nearBuildings[i];
      const drawX = ((b.x - bg.scrollNear) % nearSpan + nearSpan) % nearSpan - 50;
      const drawY = VIRTUAL_H - b.h;
      ctx.fillStyle = 'rgba(7, 10, 26, 0.88)';
      ctx.fillRect(drawX, drawY, b.w, b.h);
      ctx.strokeStyle = feverActive
        ? 'rgba(255, 42, 133, 0.3)'
        : 'rgba(0, 240, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(drawX + 0.5, drawY + 0.5, b.w - 1, b.h);
    }

    // Perspective floor grid at bottom
    ctx.save();
    ctx.strokeStyle = feverActive
      ? 'rgba(255, 42, 133, 0.22)'
      : 'rgba(0, 240, 255, 0.13)';
    ctx.lineWidth = 1;
    const horizonY = VIRTUAL_H - 92;
    for (let i = 0; i <= 6; i++) {
      const yy = horizonY + i * 16;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(VIRTUAL_W, yy);
      ctx.stroke();
    }
    for (let i = -4; i <= 10; i++) {
      const topX = VIRTUAL_W * 0.5 + (i - 3) * 32;
      const botX = VIRTUAL_W * 0.5 + (i - 3) * 86;
      ctx.beginPath();
      ctx.moveTo(topX, horizonY);
      ctx.lineTo(botX, VIRTUAL_H);
      ctx.stroke();
    }
    ctx.restore();

    // Fever outer border neon glow
    if (feverActive) {
      ctx.save();
      const glowAlpha = 0.45 + 0.35 * Math.sin(feverPulse * 8);
      ctx.strokeStyle = 'rgba(255, 42, 133, ' + glowAlpha.toFixed(3) + ')';
      ctx.lineWidth = 10;
      ctx.shadowColor = '#ff2a85';
      ctx.shadowBlur = 24;
      ctx.strokeRect(5, 5, VIRTUAL_W - 10, VIRTUAL_H - 10);
      ctx.strokeStyle = 'rgba(255, 216, 77, ' + (glowAlpha * 0.8).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.strokeRect(9, 9, VIRTUAL_W - 18, VIRTUAL_H - 18);
      ctx.restore();
    }
  }

  // ============================================================================
  // PREVIEW RENDERER (PORTAL HUB CARD)
  // ============================================================================

  function renderPreview(ctx, w, h, t) {
    ctx.save();
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#070b22');
    grad.addColorStop(0.55, '#10163a');
    grad.addColorStop(1, '#1b0a2e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle background grid
    const cols = 5;
    const rows = 4;
    const padX = w * 0.14;
    const padY = h * 0.18;
    const stepX = (w - padX * 2) / (cols - 1);
    const stepY = (h - padY * 2) / (rows - 1);

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.12)';
    ctx.lineWidth = 1;
    for (let c = 0; c < cols; c++) {
      const x = padX + c * stepX;
      ctx.beginPath();
      ctx.moveTo(x, padY);
      ctx.lineTo(x, h - padY);
      ctx.stroke();
    }
    for (let r = 0; r < rows; r++) {
      const y = padY + r * stepY;
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(w - padX, y);
      ctx.stroke();
    }

    // Animated power path
    const path = [
      [2, 2],
      [2, 1],
      [1, 1],
      [1, 0],
      [2, 2],
      [3, 2],
      [3, 1],
      [4, 1],
      [2, 2],
      [2, 3],
      [1, 3]
    ];

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#00f0ff';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 12;
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.028);

    const segments = [
      [[2, 2], [2, 1], [1, 1], [1, 0]],
      [[2, 2], [3, 2], [3, 1], [4, 1]],
      [[2, 2], [2, 3], [1, 3]]
    ];

    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      ctx.beginPath();
      for (let i = 0; i < seg.length; i++) {
        const px = padX + seg[i][0] * stepX;
        const py = padY + seg[i][1] * stepY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Traveling energy pulses
    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const prog = ((t * 0.85 + s * 0.33) % 1) * (seg.length - 1);
      const idx = Math.floor(prog);
      const frac = prog - idx;
      const a = seg[idx];
      const b = seg[Math.min(idx + 1, seg.length - 1)];
      const px = padX + lerp(a[0], b[0], frac) * stepX;
      const py = padY + lerp(a[1], b[1], frac) * stepY;

      ctx.fillStyle = s === 1 ? '#ff2a85' : '#ffffff';
      ctx.shadowColor = s === 1 ? '#ff2a85' : '#00f0ff';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(3, Math.min(w, h) * 0.036), 0, Math.PI * 2);
      ctx.fill();
    }

    // Center Core
    const cx = padX + 2 * stepX;
    const cy = padY + 2 * stepY;
    const pulse = 1 + 0.14 * Math.sin(t * 5);
    const coreR = Math.max(7, Math.min(w, h) * 0.085) * pulse;
    ctx.fillStyle = '#00f0ff';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Demand nodes
    const nodes = [
      { c: 1, r: 0, color: '#38d9ff' },
      { c: 4, r: 1, color: '#ff2a85' },
      { c: 1, r: 3, color: '#34f5a8' },
      { c: 3, r: 3, color: '#ffb830' }
    ];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const nx = padX + n.c * stepX;
      const ny = padY + n.r * stepY;
      const nr = Math.max(4.5, Math.min(w, h) * 0.055);
      ctx.fillStyle = n.color;
      ctx.shadowColor = n.color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(nx, ny, nr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ============================================================================
  // MAIN GAME INSTANCE FACTORY
  // ============================================================================

  function createGame(root, api) {
    const safeApi = api || {};

    // Inject scoped styles (no HTML tags)
    const styleId = 'neon-grid-style-' + Math.random().toString(36).slice(2, 9);
    const styleEl = document.createElement('style');
    styleEl.id = styleId;
    styleEl.textContent = [
      '.ng-root{position:relative;width:100%;height:100%;overflow:hidden;background:#050714;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;touch-action:none;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}',
      '.ng-stage{position:relative;display:flex;align-items:center;justify-content:center;width:100%;height:100%;}',
      '.ng-canvas{display:block;border-radius:14px;box-shadow:0 0 36px rgba(0,240,255,0.18),0 14px 40px rgba(0,0,0,0.65);cursor:pointer;touch-action:none;}',
      '.ng-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(5,8,24,0.9);z-index:10;padding:18px;box-sizing:border-box;}',
      '.ng-overlay[hidden]{display:none !important;}',
      '.ng-card{width:100%;max-width:360px;background:linear-gradient(160deg,rgba(14,22,52,0.96),rgba(20,10,42,0.96));border:1.5px solid rgba(0,240,255,0.42);border-radius:20px;padding:24px 20px;color:#f2f7ff;text-align:center;box-shadow:0 0 30px rgba(0,240,255,0.22),inset 0 0 18px rgba(255,42,133,0.1);}',
      '.ng-badge{display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(0,240,255,0.14);border:1px solid rgba(0,240,255,0.45);color:#7ef9ff;font-size:12px;font-weight:700;letter-spacing:0.06em;margin-bottom:10px;}',
      '.ng-title{margin:0 0 8px;font-size:26px;font-weight:800;letter-spacing:-0.02em;background:linear-gradient(90deg,#00f0ff,#ff2a85);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ng-sub{margin:0 0 16px;font-size:13.5px;line-height:1.5;color:#b8c8e8;}',
      '.ng-rules{text-align:left;background:rgba(6,10,28,0.62);border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:12px 14px;margin:0 0 18px;font-size:12.5px;line-height:1.55;color:#d6e4ff;}',
      '.ng-rule-row{margin:4px 0;}',
      '.ng-btn{width:100%;padding:13px 18px;border:none;border-radius:12px;background:linear-gradient(90deg,#00d4ff,#ff2a85);color:#ffffff;font-size:16px;font-weight:800;letter-spacing:0.02em;cursor:pointer;box-shadow:0 6px 20px rgba(0,212,255,0.32);transition:transform 0.12s ease,filter 0.12s ease;}',
      '.ng-btn:hover{filter:brightness(1.08);}',
      '.ng-btn:active{transform:scale(0.97);}',
      '.ng-btn-secondary{margin-top:10px;background:rgba(255,255,255,0.09);border:1px solid rgba(255,255,255,0.2);box-shadow:none;font-size:14px;padding:10px 16px;}',
      '.ng-stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 18px;}',
      '.ng-stat-box{background:rgba(6,10,28,0.68);border:1px solid rgba(0,240,255,0.22);border-radius:12px;padding:10px 8px;}',
      '.ng-stat-label{font-size:11px;color:#8ea4c8;margin-bottom:3px;}',
      '.ng-stat-val{font-size:20px;font-weight:800;color:#ffffff;}',
      '[hidden]{display:none !important;}'
    ].join('\n');
    document.head.appendChild(styleEl);

    // Build DOM using createElement only
    const container = document.createElement('div');
    container.className = 'ng-root';

    const stage = document.createElement('div');
    stage.className = 'ng-stage';
    container.appendChild(stage);

    const canvas = document.createElement('canvas');
    canvas.className = 'ng-canvas';
    stage.appendChild(canvas);
    const ctx = canvas.getContext('2d');

    // Start Card Overlay
    const startOverlay = document.createElement('div');
    startOverlay.className = 'ng-overlay';
    const startCard = document.createElement('div');
    startCard.className = 'ng-card';

    const startBadge = document.createElement('div');
    startBadge.className = 'ng-badge';
    startBadge.textContent = '수집 · 전략 퍼즐';
    startCard.appendChild(startBadge);

    const startTitle = document.createElement('h2');
    startTitle.className = 'ng-title';
    startTitle.textContent = '⚡ 네온 전력망';
    startCard.appendChild(startTitle);

    const startSub = document.createElement('p');
    startSub.className = 'ng-sub';
    startSub.textContent = '코어 발전소에서 송전선을 이어 네온 도시의 전력 수요를 해결하고, 연쇄 콤보로 오버드라이브 피버를 발동하세요!';
    startCard.appendChild(startSub);

    const rulesBox = document.createElement('div');
    rulesBox.className = 'ng-rules';
    const ruleTexts = [
      '• 터치/클릭·드래그(또는 방향키+Space)로 인접 칸에 송전선 연결',
      '• 수요 노드 연결 시 에너지 충전 + 콤보 배수 상승',
      '• 6콤보 달성 시 🔥 FEVER TIME (송전선 무료 + 3배 점수)',
      '• EMP 폭풍 & 메가 코어 위기 이벤트를 막아내세요!'
    ];
    for (let i = 0; i < ruleTexts.length; i++) {
      const row = document.createElement('div');
      row.className = 'ng-rule-row';
      row.textContent = ruleTexts[i];
      rulesBox.appendChild(row);
    }
    startCard.appendChild(rulesBox);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'ng-btn';
    startBtn.textContent = '전력망 가동 시작';
    startCard.appendChild(startBtn);

    startOverlay.appendChild(startCard);
    container.appendChild(startOverlay);

    // Pause Overlay
    const pauseOverlay = document.createElement('div');
    pauseOverlay.className = 'ng-overlay';
    pauseOverlay.hidden = true;
    const pauseCard = document.createElement('div');
    pauseCard.className = 'ng-card';

    const pauseTitle = document.createElement('h2');
    pauseTitle.className = 'ng-title';
    pauseTitle.textContent = '일시 정지';
    pauseCard.appendChild(pauseTitle);

    const pauseSub = document.createElement('p');
    pauseSub.className = 'ng-sub';
    pauseSub.textContent = '전력망 가동이 잠시 멈춰 있습니다.';
    pauseCard.appendChild(pauseSub);

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'ng-btn';
    resumeBtn.textContent = '계속하기';
    pauseCard.appendChild(resumeBtn);

    const restartFromPauseBtn = document.createElement('button');
    restartFromPauseBtn.type = 'button';
    restartFromPauseBtn.className = 'ng-btn ng-btn-secondary';
    restartFromPauseBtn.textContent = '처음부터 다시';
    pauseCard.appendChild(restartFromPauseBtn);

    pauseOverlay.appendChild(pauseCard);
    container.appendChild(pauseOverlay);

    // Game Over Overlay
    const overOverlay = document.createElement('div');
    overOverlay.className = 'ng-overlay';
    overOverlay.hidden = true;
    const overCard = document.createElement('div');
    overCard.className = 'ng-card';

    const overBadge = document.createElement('div');
    overBadge.className = 'ng-badge';
    overBadge.textContent = 'BLACKOUT';
    overCard.appendChild(overBadge);

    const overTitle = document.createElement('h2');
    overTitle.className = 'ng-title';
    overTitle.textContent = '전력망 붕괴';
    overCard.appendChild(overTitle);

    const statsGrid = document.createElement('div');
    statsGrid.className = 'ng-stats';

    function makeStatBox(label) {
      const box = document.createElement('div');
      box.className = 'ng-stat-box';
      const lbl = document.createElement('div');
      lbl.className = 'ng-stat-label';
      lbl.textContent = label;
      const val = document.createElement('div');
      val.className = 'ng-stat-val';
      val.textContent = '0';
      box.appendChild(lbl);
      box.appendChild(val);
      statsGrid.appendChild(box);
      return val;
    }

    const statScoreVal = makeStatBox('최종 점수');
    const statBestVal = makeStatBox('최고 기록');
    const statWaveVal = makeStatBox('도달 섹터');
    const statCoinsVal = makeStatBox('획득 코인');

    overCard.appendChild(statsGrid);

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'ng-btn';
    retryBtn.textContent = '다시 도전하기';
    overCard.appendChild(retryBtn);

    overOverlay.appendChild(overCard);
    container.appendChild(overOverlay);

    root.innerHTML = '';
    root.appendChild(container);

    // ============================================================================
    // GAME STATE
    // ============================================================================

    const bg = createBackgroundState();
    let destroyed = false;
    let rafId = null;
    let lastTs = 0;
    let elapsedTime = 0;

    let phase = 'start'; // 'start' | 'playing' | 'gameover'
    let paused = false;
    let hasPlayedOnce = false;
    let bestScore = 0;

    let score = 0;
    let coinsEarnedThisRun = 0;
    let sector = 1;
    let nodesCleared = 0;
    let integrity = MAX_INTEGRITY;
    let energy = MAX_ENERGY;
    let infiniteEnergyTimer = 0;
    let cryoTimer = 0;

    let combo = 0;
    let maxCombo = 0;
    let comboTimer = 0;
    let feverActive = false;
    let feverTimer = 0;
    let feverPulse = 0;

    let spawnTimer = 1.2;
    let itemSpawnTimer = 8.5;
    let crisisCooldown = 22.0;
    let activeCrisis = null;

    let shakeMag = 0;
    let shakeX = 0;
    let shakeY = 0;

    let cursor = { col: CORE_COL, row: CORE_ROW };
    let pointerDown = false;
    let lastDragCell = null;
    let hoverCell = null;

    // Grid cells: 2D array [row][col]
    let grid = [];
    // Edges between cells: map key "c1,r1-c2,r2" -> { c1, r1, c2, r2, createdAt, pulse }
    let edges = new Map();

    // Visual effects
    let particles = [];
    let shockwaves = [];
    let energyPulses = [];
    let floatingTexts = [];
    let afterimages = [];

    // HUD button hitboxes in virtual coordinates
    const HUD_PAUSE_BTN = { x: VIRTUAL_W - 54, y: 18, w: 38, h: 38 };
    const HUD_PURGE_BTN = { x: 16, y: 774, w: 214, h: 56 };
    const HUD_SURGE_BTN = { x: 250, y: 774, w: 214, h: 56 };

    // ============================================================================
    // GRID & NETWORK HELPERS
    // ============================================================================

    function edgeKey(c1, r1, c2, r2) {
      if (c1 < c2 || (c1 === c2 && r1 < r2)) {
        return c1 + ',' + r1 + '-' + c2 + ',' + r2;
      }
      return c2 + ',' + r2 + '-' + c1 + ',' + r1;
    }

    function initGrid() {
      grid = [];
      edges.clear();
      for (let r = 0; r < GRID_ROWS; r++) {
        const row = [];
        for (let c = 0; c < GRID_COLS; c++) {
          row.push({
            col: c,
            row: r,
            powered: false,
            isCore: false,
            demand: null,
            item: null,
            crisisRole: null, // 'emp_target' | 'shield_node' | 'boss_core'
            bossHits: 0,
            bossRequired: 3,
            flash: 0,
            scale: 1
          });
        }
        grid.push(row);
      }

      const core = grid[CORE_ROW][CORE_COL];
      core.isCore = true;
      core.powered = true;
      cursor.col = CORE_COL;
      cursor.row = CORE_ROW;
    }

    function getPoweredNeighbors(col, row) {
      const result = [];
      for (let i = 0; i < DIRS.length; i++) {
        const nc = col + DIRS[i].dc;
        const nr = row + DIRS[i].dr;
        if (nc >= 0 && nc < GRID_COLS && nr >= 0 && nr < GRID_ROWS) {
          if (grid[nr][nc].powered) {
            result.push(grid[nr][nc]);
          }
        }
      }
      return result;
    }

    function countPoweredCells() {
      let n = 0;
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          if (grid[r][c].powered) n++;
        }
      }
      return n;
    }

    function getEmptyUnpoweredCells() {
      const list = [];
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const cell = grid[r][c];
          if (!cell.isCore && !cell.demand && !cell.item && !cell.crisisRole) {
            list.push(cell);
          }
        }
      }
      return list;
    }

    function recomputePowerFromCore() {
      // BFS from core along existing edges
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          grid[r][c].powered = false;
        }
      }
      const q = [{ col: CORE_COL, row: CORE_ROW }];
      grid[CORE_ROW][CORE_COL].powered = true;
      let head = 0;
      while (head < q.length) {
        const cur = q[head++];
        for (let i = 0; i < DIRS.length; i++) {
          const nc = cur.col + DIRS[i].dc;
          const nr = cur.row + DIRS[i].dr;
          if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
          if (grid[nr][nc].powered) continue;
          if (edges.has(edgeKey(cur.col, cur.row, nc, nr))) {
            grid[nr][nc].powered = true;
            q.push({ col: nc, row: nr });
          }
        }
      }
    }

    // ============================================================================
    // FX SPAWNERS
    // ============================================================================

    function addShake(amount) {
      shakeMag = Math.min(14, Math.max(shakeMag, amount));
    }

    function spawnParticles(x, y, color, count, speedScale) {
      const spd = speedScale || 1;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = randRange(50, 210) * spd;
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: randRange(2, 5.2),
          color: color,
          life: randRange(0.32, 0.78),
          maxLife: 0.78
        });
      }
    }

    function spawnShockwave(x, y, color, maxR) {
      shockwaves.push({
        x: x,
        y: y,
        r: 8,
        maxR: maxR || 72,
        color: color,
        life: 0.42,
        maxLife: 0.42
      });
    }

    function spawnFloatingText(x, y, text, color, size) {
      floatingTexts.push({
        x: x,
        y: y,
        vy: -56,
        text: text,
        color: color || '#ffffff',
        size: size || 18,
        life: 0.95,
        maxLife: 0.95
      });
    }

    function spawnEnergyPulse(c1, r1, c2, r2, color) {
      const p1 = cellCenter(c1, r1);
      const p2 = cellCenter(c2, r2);
      energyPulses.push({
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        t: 0,
        speed: feverActive ? 4.4 : 2.8 + Math.min(2.0, combo * 0.2),
        color: color || (feverActive ? '#ffd84d' : '#00f0ff')
      });
    }

    // ============================================================================
    // SCORE, COINS, COMBO & FEVER
    // ============================================================================

    function awardCoins(amount) {
      if (amount <= 0) return;
      const remaining = MAX_COINS_PER_RUN - coinsEarnedThisRun;
      if (remaining <= 0) return;
      const grant = Math.min(amount, remaining);
      coinsEarnedThisRun += grant;
      if (typeof safeApi.addCoins === 'function') {
        try {
          safeApi.addCoins(grant);
        } catch (_) {}
      }
    }

    function addScore(basePoints, x, y, color) {
      const comboMult = 1 + Math.min(combo, 12) * 0.25;
      const feverMult = feverActive ? 2.5 : 1.0;
      const gained = Math.round(basePoints * comboMult * feverMult);
      score += gained;

      if (score > bestScore) {
        bestScore = score;
        if (typeof safeApi.setBest === 'function') {
          try {
            safeApi.setBest(bestScore);
          } catch (_) {}
        }
      }

      // Coin milestone every 900 points
      const targetCoins = Math.min(MAX_COINS_PER_RUN, Math.floor(score / 650));
      if (targetCoins > coinsEarnedThisRun) {
        awardCoins(targetCoins - coinsEarnedThisRun);
      }

      spawnFloatingText(
        x,
        y - 10,
        '+' + gained,
        feverActive ? '#ffd84d' : (color || '#7ef9ff'),
        feverActive ? 22 : 18
      );
    }

    function incrementCombo(x, y) {
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
      comboTimer = COMBO_WINDOW;

      if (combo >= 2) {
        safeSfx(safeApi, 'combo');
        spawnFloatingText(x, y - 34, combo + 'x COMBO!', '#ff7ad9', 15);
      } else {
        safeSfx(safeApi, 'score');
      }

      if (!feverActive && combo >= FEVER_THRESHOLD) {
        feverActive = true;
        feverTimer = FEVER_DURATION;
        feverPulse = 0;
        safeSfx(safeApi, 'fever');
        addShake(9);
        spawnShockwave(VIRTUAL_W * 0.5, VIRTUAL_H * 0.5, '#ff2a85', 260);
        spawnFloatingText(VIRTUAL_W * 0.5, 162, '🔥 FEVER TIME! 2.5x', '#ffd84d', 24);
      } else if (feverActive) {
        feverTimer = Math.min(FEVER_DURATION + 2, feverTimer + 1.1);
      }
    }

    // ============================================================================
    // SPAWNING DEMANDS, ITEMS & CRISIS EVENTS
    // ============================================================================

    function spawnDemandNode() {
      const candidates = getEmptyUnpoweredCells().filter(function (c) {
        return !c.powered;
      });
      const pool = candidates.length > 0 ? candidates : getEmptyUnpoweredCells();
      if (pool.length === 0) return;

      // Prefer cells 1~3 steps away from powered network
      const pick = pool[randInt(0, pool.length - 1)];
      const roll = Math.random();
      let type = NODE_TYPES.RESIDENTIAL;
      if (sector >= 4 && roll > 0.78) type = NODE_TYPES.QUANTUM;
      else if (sector >= 2 && roll > 0.52) type = NODE_TYPES.BIOLAB;
      else if (roll > 0.34) type = NODE_TYPES.INDUSTRIAL;

      const timeScale = Math.max(0.62, 1 - (sector - 1) * 0.055);
      const maxTime = type.baseTime * timeScale;

      pick.demand = {
        type: type,
        timeLeft: maxTime,
        maxTime: maxTime,
        spawnAnim: 1.0
      };

      const pos = cellCenter(pick.col, pick.row);
      spawnShockwave(pos.x, pos.y, type.color, 44);
    }

    function spawnSpecialItem() {
      const pool = getEmptyUnpoweredCells();
      if (pool.length === 0) return;
      const pick = pool[randInt(0, pool.length - 1)];
      const keys = Object.keys(ITEM_TYPES);
      const chosen = ITEM_TYPES[keys[randInt(0, keys.length - 1)]];
      pick.item = {
        type: chosen,
        life: 16.0,
        pulse: 0
      };
      const pos = cellCenter(pick.col, pick.row);
      spawnShockwave(pos.x, pos.y, chosen.color, 40);
    }

    function startCrisisEvent() {
      const pool = getEmptyUnpoweredCells().filter(function (c) {
        return !c.powered;
      });
      if (pool.length === 0) return;

      const isBoss = sector >= 2 && Math.random() < 0.5;
      const pick = pool[randInt(0, pool.length - 1)];
      const pos = cellCenter(pick.col, pick.row);

      if (isBoss) {
        pick.crisisRole = 'boss_core';
        pick.bossHits = 0;
        pick.bossRequired = 3;
        activeCrisis = {
          type: CRISIS_TYPES.OVERLOAD_BOSS,
          col: pick.col,
          row: pick.row,
          timeLeft: CRISIS_TYPES.OVERLOAD_BOSS.duration,
          maxTime: CRISIS_TYPES.OVERLOAD_BOSS.duration
        };
      } else {
        pick.crisisRole = 'shield_node';
        activeCrisis = {
          type: CRISIS_TYPES.EMP_STORM,
          col: pick.col,
          row: pick.row,
          timeLeft: CRISIS_TYPES.EMP_STORM.duration,
          maxTime: CRISIS_TYPES.EMP_STORM.duration
        };
      }

      safeSfx(safeApi, 'hit');
      addShake(7);
      spawnShockwave(pos.x, pos.y, activeCrisis.type.color, 90);
      spawnFloatingText(VIRTUAL_W * 0.5, 146, '⚠ ' + activeCrisis.type.title, activeCrisis.type.color, 20);
    }

    function damageIntegrity(reasonText, x, y) {
      integrity -= 1;
      combo = 0;
      comboTimer = 0;
      feverActive = false;
      feverTimer = 0;
      safeSfx(safeApi, 'hit');
      addShake(11);
      spawnParticles(x, y, PALETTE.danger, 22, 1.2);
      spawnShockwave(x, y, PALETTE.danger, 86);
      spawnFloatingText(x, y - 14, reasonText || '전력 손실 -1', PALETTE.danger, 17);

      if (integrity <= 0) {
        triggerGameOver();
      }
    }

    // ============================================================================
    // PLAYER ACTIONS (BUILD CONDUIT / PULSE / ABILITIES)
    // ============================================================================

    function markPlayed() {
      if (!hasPlayedOnce) {
        hasPlayedOnce = true;
        if (typeof safeApi.addPlay === 'function') {
          try {
            safeApi.addPlay();
          } catch (_) {}
        }
      }
    }

    function activateItem(cell) {
      if (!cell.item) return;
      const itemType = cell.item.type;
      const pos = cellCenter(cell.col, cell.row);
      cell.item = null;

      safeSfx(safeApi, 'fever');
      spawnParticles(pos.x, pos.y, itemType.color, 24, 1.3);
      spawnShockwave(pos.x, pos.y, itemType.color, 95);

      if (itemType.id === 'CAPACITOR') {
        energy = MAX_ENERGY;
        infiniteEnergyTimer = 5.5;
        spawnFloatingText(pos.x, pos.y - 16, '⚡ 무한 에너지 5.5초!', itemType.color, 18);
      } else if (itemType.id === 'CRYO') {
        cryoTimer = 6.5;
        spawnFloatingText(pos.x, pos.y - 16, '❄ 타이머 동결 6.5초!', itemType.color, 18);
      } else if (itemType.id === 'QUANTUM_BRIDGE') {
        spawnFloatingText(pos.x, pos.y - 16, '◈ 퀀텀 3x3 연결!', itemType.color, 18);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nc = cell.col + dc;
            const nr = cell.row + dr;
            if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
            const target = grid[nr][nc];
            if (!target.powered) {
              target.powered = true;
              edges.set(edgeKey(cell.col, cell.row, nc, nr), {
                c1: cell.col,
                r1: cell.row,
                c2: nc,
                r2: nr,
                createdAt: elapsedTime
              });
              spawnEnergyPulse(cell.col, cell.row, nc, nr, itemType.color);
              resolveCellContents(target);
            }
          }
        }
      }
    }

    function resolveCellContents(cell) {
      const pos = cellCenter(cell.col, cell.row);

      // 1. Demand node fulfilled
      if (cell.demand) {
        const dType = cell.demand.type;
        cell.demand = null;
        cell.flash = 1.0;
        nodesCleared += 1;
        sector = 1 + Math.floor(nodesCleared / 7);

        energy = Math.min(MAX_ENERGY, energy + dType.energyReward);
        incrementCombo(pos.x, pos.y);
        addScore(dType.baseScore, pos.x, pos.y, dType.color);
        spawnParticles(pos.x, pos.y, dType.color, 18 + Math.min(18, combo * 2), 1.1);
        spawnShockwave(pos.x, pos.y, dType.color, 68);
        addShake(4 + Math.min(4, combo * 0.4));
      }

      // 2. Special item pickup
      if (cell.item) {
        activateItem(cell);
      }

      // 3. Crisis resolution
      if (cell.crisisRole === 'shield_node' && activeCrisis) {
        cell.crisisRole = null;
        activeCrisis = null;
        crisisCooldown = Math.max(16, 26 - sector * 1.1);
        energy = Math.min(MAX_ENERGY, energy + 35);
        incrementCombo(pos.x, pos.y);
        addScore(450, pos.x, pos.y, PALETTE.shield);
        awardCoins(3);
        spawnParticles(pos.x, pos.y, PALETTE.shield, 28, 1.35);
        spawnShockwave(pos.x, pos.y, PALETTE.shield, 110);
        spawnFloatingText(pos.x, pos.y - 26, 'EMP 차단 완료!', PALETTE.shield, 19);
        addShake(7);
      } else if (cell.crisisRole === 'boss_core' && activeCrisis) {
        cell.bossHits += 1;
        cell.flash = 1.0;
        spawnParticles(pos.x, pos.y, '#ff6b2b', 18, 1.2);
        spawnShockwave(pos.x, pos.y, '#ff6b2b', 74);
        addShake(6);

        if (cell.bossHits >= cell.bossRequired) {
          cell.crisisRole = null;
          activeCrisis = null;
          crisisCooldown = Math.max(18, 28 - sector * 1.2);
          energy = MAX_ENERGY;
          integrity = Math.min(MAX_INTEGRITY, integrity + 1);
          incrementCombo(pos.x, pos.y);
          addScore(800, pos.x, pos.y, '#ffd84d');
          awardCoins(5);
          spawnParticles(pos.x, pos.y, '#ffd84d', 36, 1.5);
          spawnShockwave(pos.x, pos.y, '#ffd84d', 140);
          spawnFloatingText(pos.x, pos.y - 28, '메가 코어 안정화! +1 실드', '#ffd84d', 19);
        } else {
          safeSfx(safeApi, 'score');
          spawnFloatingText(
            pos.x,
            pos.y - 20,
            '과부하 제어 ' + cell.bossHits + '/' + cell.bossRequired,
            '#ffb830',
            16
          );
        }
      }
    }

    function interactCell(col, row, preferredFrom) {
      if (phase !== 'playing' || paused) return false;
      if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return false;

      markPlayed();
      const cell = grid[row][col];
      const pos = cellCenter(col, row);

      // If tapping an already powered boss_core, inject a pulse to advance boss hits!
      if (cell.powered && cell.crisisRole === 'boss_core' && activeCrisis) {
        const pulseCost = (feverActive || infiniteEnergyTimer > 0) ? 0 : 12;
        if (energy >= pulseCost) {
          energy -= pulseCost;
          resolveCellContents(cell);
          return true;
        } else {
          spawnFloatingText(pos.x, pos.y - 10, '에너지 부족!', PALETTE.danger, 14);
          return false;
        }
      }

      // Already powered cell: check if it has an uncollected item/demand (edge case)
      if (cell.powered) {
        if (cell.demand || cell.item) {
          resolveCellContents(cell);
          return true;
        }
        return false;
      }

      // Must be adjacent to at least one powered cell
      const neighbors = getPoweredNeighbors(col, row);
      if (neighbors.length === 0) {
        safeSfx(safeApi, 'tap');
        spawnFloatingText(pos.x, pos.y - 10, '전력망에 인접해야 함', '#8ea4c8', 13);
        return false;
      }

      const cost = (feverActive || infiniteEnergyTimer > 0) ? 0 : CONDUIT_COST;
      if (energy < cost) {
        safeSfx(safeApi, 'tap');
        spawnFloatingText(pos.x, pos.y - 10, '에너지 부족!', PALETTE.danger, 14);
        return false;
      }

      energy -= cost;
      cell.powered = true;
      cell.flash = 0.85;
      cell.scale = 1.22;

      // Connect from preferredFrom if valid, else all adjacent powered neighbors (loop bonus!)
      let connectedCount = 0;
      if (
        preferredFrom &&
        isAdjacent(col, row, preferredFrom.col, preferredFrom.row) &&
        grid[preferredFrom.row][preferredFrom.col].powered
      ) {
        edges.set(edgeKey(preferredFrom.col, preferredFrom.row, col, row), {
          c1: preferredFrom.col,
          r1: preferredFrom.row,
          c2: col,
          r2: row,
          createdAt: elapsedTime
        });
        spawnEnergyPulse(preferredFrom.col, preferredFrom.row, col, row);
        connectedCount++;
      }

      for (let i = 0; i < neighbors.length; i++) {
        const nb = neighbors[i];
        const key = edgeKey(nb.col, nb.row, col, row);
        if (!edges.has(key)) {
          edges.set(key, {
            c1: nb.col,
            r1: nb.row,
            c2: col,
            r2: row,
            createdAt: elapsedTime
          });
          spawnEnergyPulse(nb.col, nb.row, col, row);
          connectedCount++;
        }
      }

      // Closed-loop bonus if connecting to 2+ powered neighbors at once!
      if (connectedCount >= 2) {
        energy = Math.min(MAX_ENERGY, energy + 12);
        addScore(60, pos.x, pos.y - 24, '#7ef9ff');
        spawnFloatingText(pos.x, pos.y - 42, '루프 회선 +12⚡', '#7ef9ff', 13);
      }

      safeSfx(safeApi, 'tap');
      spawnParticles(pos.x, pos.y, feverActive ? '#ffd84d' : '#00f0ff', 8, 0.8);
      resolveCellContents(cell);
      return true;
    }

    function triggerPurgeReset() {
      // Reclaim unused conduits to recover energy!
      if (phase !== 'playing' || paused) return;
      markPlayed();
      let reclaimed = 0;
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const cell = grid[r][c];
          if (cell.powered && !cell.isCore && !cell.crisisRole) {
            cell.powered = false;
            reclaimed++;
          }
        }
      }
      edges.clear();
      recomputePowerFromCore();

      if (reclaimed > 0) {
        const gainedEnergy = Math.min(MAX_ENERGY - energy, reclaimed * 6 + 15);
        energy = Math.min(MAX_ENERGY, energy + gainedEnergy);
        safeSfx(safeApi, 'combo');
        const corePos = cellCenter(CORE_COL, CORE_ROW);
        spawnShockwave(corePos.x, corePos.y, '#00f0ff', 130);
        spawnFloatingText(corePos.x, corePos.y - 20, '회선 회수 +' + Math.round(gainedEnergy) + '⚡', '#00f0ff', 17);
      } else {
        safeSfx(safeApi, 'tap');
      }
    }

    function triggerOverchargeSurge() {
      // Spend 45 energy to auto-pulse all active demand nodes by +3.5s and deal 1 hit to boss
      if (phase !== 'playing' || paused) return;
      markPlayed();
      const surgeCost = feverActive ? 15 : 45;
      if (energy < surgeCost) {
        spawnFloatingText(VIRTUAL_W * 0.5, 740, '에너지 45 필요!', PALETTE.danger, 15);
        safeSfx(safeApi, 'tap');
        return;
      }
      energy -= surgeCost;
      safeSfx(safeApi, 'fever');
      addShake(6);
      const corePos = cellCenter(CORE_COL, CORE_ROW);
      spawnShockwave(corePos.x, corePos.y, '#ff2a85', 220);

      let boosted = 0;
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const cell = grid[r][c];
          if (cell.demand) {
            cell.demand.timeLeft = Math.min(cell.demand.maxTime, cell.demand.timeLeft + 4.0);
            boosted++;
          }
        }
      }
      spawnFloatingText(corePos.x, corePos.y - 24, '⚡ 서지 안정화 (+4s)', '#ff7ad9', 18);
    }

    // ============================================================================
    // GAME LIFECYCLE
    // ============================================================================

    function resetGame() {
      score = 0;
      coinsEarnedThisRun = 0;
      sector = 1;
      nodesCleared = 0;
      integrity = MAX_INTEGRITY;
      energy = MAX_ENERGY;
      infiniteEnergyTimer = 0;
      cryoTimer = 0;
      combo = 0;
      maxCombo = 0;
      comboTimer = 0;
      feverActive = false;
      feverTimer = 0;
      feverPulse = 0;
      spawnTimer = 0.6;
      itemSpawnTimer = 7.5;
      crisisCooldown = 20.0;
      activeCrisis = null;
      shakeMag = 0;
      particles = [];
      shockwaves = [];
      energyPulses = [];
      floatingTexts = [];
      afterimages = [];

      initGrid();
      // Spawn 2 starter demands
      spawnDemandNode();
      spawnDemandNode();

      phase = 'playing';
      paused = false;
      startOverlay.hidden = true;
      pauseOverlay.hidden = true;
      overOverlay.hidden = true;
    }

    function triggerGameOver() {
      phase = 'gameover';
      paused = false;
      safeSfx(safeApi, 'over');

      if (score > bestScore) {
        bestScore = score;
        if (typeof safeApi.setBest === 'function') {
          try {
            safeApi.setBest(bestScore);
          } catch (_) {}
        }
      }

      statScoreVal.textContent = score.toLocaleString();
      statBestVal.textContent = bestScore.toLocaleString();
      statWaveVal.textContent = 'SEC-' + sector;
      statCoinsVal.textContent = '+' + coinsEarnedThisRun;

      overOverlay.hidden = false;
    }

    function pauseGame() {
      if (phase !== 'playing' || paused) return;
      paused = true;
      pauseOverlay.hidden = false;
    }

    function resumeGame() {
      if (!paused) return;
      paused = false;
      pauseOverlay.hidden = true;
      lastTs = performance.now();
    }

    // ============================================================================
    // UPDATE LOOP
    // ============================================================================

    function update(dt) {
      elapsedTime += dt;
      updateBackground(bg, dt, feverActive, phase === 'playing' ? 1.0 : 0.45);

      if (phase !== 'playing') return;

      // Energy regeneration
      const regen = ENERGY_REGEN_BASE + Math.min(6, sector * 0.7) + (feverActive ? 8 : 0);
      energy = Math.min(MAX_ENERGY, energy + regen * dt);

      if (infiniteEnergyTimer > 0) infiniteEnergyTimer = Math.max(0, infiniteEnergyTimer - dt);
      if (cryoTimer > 0) cryoTimer = Math.max(0, cryoTimer - dt);

      // Combo & Fever timers
      if (combo > 0) {
        comboTimer -= dt;
        if (comboTimer <= 0) {
          combo = 0;
          comboTimer = 0;
        }
      }

      if (feverActive) {
        feverTimer -= dt;
        feverPulse += dt;
        if (feverTimer <= 0) {
          feverActive = false;
          feverTimer = 0;
        }
      }

      // Demand spawning
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        let activeDemands = 0;
        for (let r = 0; r < GRID_ROWS; r++) {
          for (let c = 0; c < GRID_COLS; c++) {
            if (grid[r][c].demand) activeDemands++;
          }
        }
        const maxDemands = Math.min(7, 3 + Math.floor(sector * 0.65));
        if (activeDemands < maxDemands) {
          spawnDemandNode();
        }
        spawnTimer = Math.max(1.35, 3.3 - sector * 0.22);
      }

      // Item spawning
      itemSpawnTimer -= dt;
      if (itemSpawnTimer <= 0) {
        spawnSpecialItem();
        itemSpawnTimer = randRange(10.5, 15.0);
      }

      // Crisis events
      if (!activeCrisis) {
        crisisCooldown -= dt;
        if (crisisCooldown <= 0) {
          startCrisisEvent();
        }
      } else if (cryoTimer <= 0) {
        activeCrisis.timeLeft -= dt;
        if (activeCrisis.timeLeft <= 0) {
          const cell = grid[activeCrisis.row][activeCrisis.col];
          const pos = cellCenter(cell.col, cell.row);
          cell.crisisRole = null;
          const failMsg = activeCrisis.type.id === 'EMP_STORM' ? 'EMP 피격! -1' : '코어 폭발! -1';
          activeCrisis = null;
          crisisCooldown = 18.0;
          damageIntegrity(failMsg, pos.x, pos.y);
        }
      }

      // Update grid cells
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const cell = grid[r][c];
          if (cell.flash > 0) cell.flash = Math.max(0, cell.flash - dt * 2.6);
          if (cell.scale > 1) cell.scale = Math.max(1, cell.scale - dt * 1.8);

          if (cell.demand) {
            if (cell.demand.spawnAnim > 0) {
              cell.demand.spawnAnim = Math.max(0, cell.demand.spawnAnim - dt * 3.5);
            }
            if (cryoTimer <= 0) {
              cell.demand.timeLeft -= dt;
              if (cell.demand.timeLeft <= 0) {
                const pos = cellCenter(c, r);
                cell.demand = null;
                damageIntegrity('정전 발생! -1', pos.x, pos.y);
                if (phase !== 'playing') return;
              }
            }
          }

          if (cell.item) {
            cell.item.pulse += dt * 4;
            cell.item.life -= dt;
            if (cell.item.life <= 0) {
              cell.item = null;
            }
          }
        }
      }

      // Update energy pulses & afterimage trails
      for (let i = energyPulses.length - 1; i >= 0; i--) {
        const p = energyPulses[i];
        p.t += dt * p.speed;
        const cx = lerp(p.x1, p.x2, clamp(p.t, 0, 1));
        const cy = lerp(p.y1, p.y2, clamp(p.t, 0, 1));
        afterimages.push({
          x: cx,
          y: cy,
          r: feverActive ? 6.5 : 4.2 + Math.min(3, combo * 0.35),
          color: p.color,
          life: feverActive ? 0.34 : 0.22,
          maxLife: feverActive ? 0.34 : 0.22
        });
        if (p.t >= 1) {
          energyPulses.splice(i, 1);
        }
      }

      // Update afterimages
      for (let i = afterimages.length - 1; i >= 0; i--) {
        const a = afterimages[i];
        a.life -= dt;
        if (a.life <= 0) afterimages.splice(i, 1);
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }

      // Update shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const s = shockwaves[i];
        s.life -= dt;
        const progress = 1 - s.life / s.maxLife;
        s.r = lerp(8, s.maxR, progress);
        if (s.life <= 0) shockwaves.splice(i, 1);
      }

      // Update floating texts
      for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.y += ft.vy * dt;
        ft.life -= dt;
        if (ft.life <= 0) floatingTexts.splice(i, 1);
      }

      // Camera shake decay
      if (shakeMag > 0.1) {
        shakeX = (Math.random() - 0.5) * 2 * shakeMag;
        shakeY = (Math.random() - 0.5) * 2 * shakeMag;
        shakeMag *= Math.pow(0.06, dt);
      } else {
        shakeMag = 0;
        shakeX = 0;
        shakeY = 0;
      }
    }

    // ============================================================================
    // RENDERING
    // ============================================================================

    function renderGrid(ctx) {
      // Board backing
      ctx.save();
      drawRoundedRect(
        ctx,
        GRID_OFFSET_X - 10,
        GRID_OFFSET_Y - 10,
        GRID_W + 20,
        GRID_H + 20,
        16
      );
      ctx.fillStyle = PALETTE.gridBg;
      ctx.fill();
      ctx.strokeStyle = feverActive
        ? 'rgba(255, 42, 133, 0.55)'
        : cryoTimer > 0
          ? 'rgba(126, 249, 255, 0.65)'
          : PALETTE.gridBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Draw empty/powered cells
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const cell = grid[r][c];
          const x = GRID_OFFSET_X + c * (CELL_SIZE + GRID_GAP);
          const y = GRID_OFFSET_Y + r * (CELL_SIZE + GRID_GAP);
          const isCursor = cursor.col === c && cursor.row === r;
          const isHover = hoverCell && hoverCell.col === c && hoverCell.row === r;

          ctx.save();
          drawRoundedRect(ctx, x, y, CELL_SIZE, CELL_SIZE, 10);
          if (cell.powered) {
            ctx.fillStyle = feverActive
              ? 'rgba(255, 42, 133, 0.22)'
              : 'rgba(0, 240, 255, 0.16)';
          } else if (isHover) {
            ctx.fillStyle = PALETTE.cellHover;
          } else {
            ctx.fillStyle = PALETTE.cellEmpty;
          }
          ctx.fill();

          if (cell.flash > 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, ' + (cell.flash * 0.45).toFixed(3) + ')';
            ctx.fill();
          }

          ctx.strokeStyle = isCursor
            ? '#ffffff'
            : cell.powered
              ? (feverActive ? 'rgba(255, 216, 77, 0.65)' : 'rgba(0, 240, 255, 0.55)')
              : 'rgba(120, 160, 220, 0.16)';
          ctx.lineWidth = isCursor ? 2.4 : 1.2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw power conduit edges
      ctx.save();
      ctx.lineCap = 'round';
      edges.forEach(function (edge) {
        const p1 = cellCenter(edge.c1, edge.r1);
        const p2 = cellCenter(edge.c2, edge.r2);

        ctx.strokeStyle = feverActive ? '#ff2a85' : PALETTE.conduit;
        ctx.shadowColor = feverActive ? '#ff2a85' : PALETTE.conduit;
        ctx.shadowBlur = feverActive ? 16 : 10;
        ctx.lineWidth = feverActive ? 7 : 5.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = feverActive ? '#ffd84d' : '#d8fcff';
        ctx.shadowBlur = 0;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      });
      ctx.restore();

      // Draw nodes, items, core, crisis
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const cell = grid[r][c];
          const pos = cellCenter(c, r);

          // Core Reactor
          if (cell.isCore) {
            const pulse = 1 + 0.08 * Math.sin(elapsedTime * 5.2);
            ctx.save();
            ctx.shadowColor = feverActive ? '#ff2a85' : '#00f0ff';
            ctx.shadowBlur = 20;
            ctx.fillStyle = feverActive ? '#ff2a85' : '#00f0ff';
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, 20 * pulse, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, 9 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            continue;
          }

          // Powered relay dot
          if (cell.powered && !cell.crisisRole) {
            ctx.save();
            ctx.fillStyle = feverActive ? '#ffd84d' : '#7ef9ff';
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Demand Node
          if (cell.demand) {
            const d = cell.demand;
            const ratio = clamp(d.timeLeft / d.maxTime, 0, 1);
            const urgent = ratio < 0.3;
            const wobble = urgent ? Math.sin(elapsedTime * 22) * 2.2 : 0;
            const radius = 21 * (1 - d.spawnAnim * 0.45);

            ctx.save();
            ctx.translate(pos.x + wobble, pos.y);

            // Outer timer arc
            ctx.strokeStyle = 'rgba(255,255,255,0.14)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(0, 0, radius + 4, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = urgent ? PALETTE.danger : d.type.color;
            ctx.shadowColor = urgent ? PALETTE.danger : d.type.color;
            ctx.shadowBlur = urgent ? 14 : 8;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(0, 0, radius + 4, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
            ctx.stroke();

            // Inner circle
            ctx.fillStyle = 'rgba(10, 16, 36, 0.92)';
            ctx.beginPath();
            ctx.arc(0, 0, radius - 1, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = d.type.color;
            ctx.font = 'bold 16px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(d.type.symbol, 0, 1);
            ctx.restore();
          }

          // Special Item
          if (cell.item) {
            const it = cell.item;
            const bob = Math.sin(it.pulse) * 3;
            ctx.save();
            ctx.translate(pos.x, pos.y + bob);
            ctx.shadowColor = it.type.color;
            ctx.shadowBlur = 16;
            ctx.fillStyle = 'rgba(14, 22, 48, 0.92)';
            ctx.strokeStyle = it.type.color;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, 18, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.fillStyle = it.type.color;
            ctx.font = 'bold 18px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(it.type.symbol, 0, 1);
            ctx.restore();
          }

          // Crisis Nodes (EMP Shield or Boss Core)
          if (cell.crisisRole && activeCrisis) {
            const ratio = clamp(activeCrisis.timeLeft / activeCrisis.maxTime, 0, 1);
            const pulse = 1 + 0.1 * Math.sin(elapsedTime * 10);
            ctx.save();
            ctx.translate(pos.x, pos.y);
            ctx.shadowColor = activeCrisis.type.color;
            ctx.shadowBlur = 18;
            ctx.fillStyle = 'rgba(40, 8, 20, 0.92)';
            ctx.strokeStyle = activeCrisis.type.color;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(0, 0, 23 * pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Countdown ring
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 28, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
            ctx.stroke();

            ctx.shadowBlur = 0;
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 14px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            if (cell.crisisRole === 'boss_core') {
              ctx.fillText((cell.bossRequired - cell.bossHits) + '⚡', 0, 1);
            } else {
              ctx.fillText('EMP', 0, 1);
            }
            ctx.restore();
          }
        }
      }
    }

    function renderFX(ctx) {
      // Afterimage trails
      for (let i = 0; i < afterimages.length; i++) {
        const a = afterimages[i];
        const alpha = clamp(a.life / a.maxLife, 0, 1) * 0.65;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * (a.life / a.maxLife), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Active energy pulses
      for (let i = 0; i < energyPulses.length; i++) {
        const p = energyPulses[i];
        const px = lerp(p.x1, p.x2, clamp(p.t, 0, 1));
        const py = lerp(p.y1, p.y2, clamp(p.t, 0, 1));
        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(px, py, feverActive ? 6.5 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Shockwaves
      for (let i = 0; i < shockwaves.length; i++) {
        const s = shockwaves[i];
        const alpha = clamp(s.life / s.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 3 * alpha + 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const alpha = clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating texts
      for (let i = 0; i < floatingTexts.length; i++) {
        const ft = floatingTexts[i];
        const alpha = clamp(ft.life / ft.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = '800 ' + ft.size + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    function renderHUD(ctx) {
      // Top HUD Panel
      ctx.save();
      drawRoundedRect(ctx, 14, 14, VIRTUAL_W - 28, 108, 16);
      ctx.fillStyle = 'rgba(8, 14, 34, 0.82)';
      ctx.fill();
      ctx.strokeStyle = feverActive
        ? 'rgba(255, 42, 133, 0.65)'
        : 'rgba(0, 240, 255, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Score & Sector
      ctx.fillStyle = PALETTE.textMuted;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SCORE  •  SEC-' + sector, 28, 36);

      ctx.fillStyle = feverActive ? '#ffd84d' : '#ffffff';
      ctx.font = '800 28px system-ui, sans-serif';
      ctx.fillText(score.toLocaleString(), 28, 66);

      // Integrity Hearts / Shields
      const heartStartX = 216;
      ctx.fillStyle = PALETTE.textMuted;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText('GRID SHIELD', heartStartX, 36);
      for (let i = 0; i < MAX_INTEGRITY; i++) {
        const hx = heartStartX + i * 24;
        const hy = 56;
        ctx.fillStyle = i < integrity ? PALETTE.shield : 'rgba(255,255,255,0.14)';
        ctx.shadowColor = i < integrity ? PALETTE.shield : 'transparent';
        ctx.shadowBlur = i < integrity ? 8 : 0;
        drawRoundedRect(ctx, hx, hy - 8, 17, 16, 4);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Pause Button
      drawRoundedRect(ctx, HUD_PAUSE_BTN.x, HUD_PAUSE_BTN.y, HUD_PAUSE_BTN.w, HUD_PAUSE_BTN.h, 10);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(HUD_PAUSE_BTN.x + 12, HUD_PAUSE_BTN.y + 11, 4.5, 16);
      ctx.fillRect(HUD_PAUSE_BTN.x + 21.5, HUD_PAUSE_BTN.y + 11, 4.5, 16);

      // Energy Bar
      const barX = 28;
      const barY = 88;
      const barW = VIRTUAL_W - 56;
      const barH = 18;
      drawRoundedRect(ctx, barX, barY, barW, barH, 9);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.fill();

      const energyFrac = clamp(energy / MAX_ENERGY, 0, 1);
      if (energyFrac > 0.01) {
        const eGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        if (feverActive || infiniteEnergyTimer > 0) {
          eGrad.addColorStop(0, '#ffd84d');
          eGrad.addColorStop(1, '#ff2a85');
        } else {
          eGrad.addColorStop(0, '#00b4ff');
          eGrad.addColorStop(1, '#00f0ff');
        }
        drawRoundedRect(ctx, barX, barY, barW * energyFrac, barH, 9);
        ctx.fillStyle = eGrad;
        ctx.fill();
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 11.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const energyLabel = (feverActive || infiniteEnergyTimer > 0)
        ? '⚡ OVERDRIVE (무한 에너지)'
        : '⚡ ENERGY  ' + Math.floor(energy) + ' / ' + MAX_ENERGY;
      ctx.fillText(energyLabel, VIRTUAL_W * 0.5, barY + barH * 0.5 + 0.5);

      // Combo / Fever / Crisis banner strip
      const stripY = 134;
      if (feverActive) {
        drawRoundedRect(ctx, 74, stripY, VIRTUAL_W - 148, 28, 14);
        ctx.fillStyle = 'rgba(255, 42, 133, 0.28)';
        ctx.fill();
        ctx.strokeStyle = '#ff2a85';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ffd84d';
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.fillText('🔥 FEVER TIME 2.5x  (' + feverTimer.toFixed(1) + 's)', VIRTUAL_W * 0.5, stripY + 14);
      } else if (activeCrisis) {
        drawRoundedRect(ctx, 48, stripY, VIRTUAL_W - 96, 28, 14);
        ctx.fillStyle = 'rgba(255, 51, 85, 0.26)';
        ctx.fill();
        ctx.strokeStyle = activeCrisis.type.color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ff99aa';
        ctx.font = '800 12.5px system-ui, sans-serif';
        ctx.fillText('⚠ ' + activeCrisis.type.title + ' (' + activeCrisis.timeLeft.toFixed(1) + 's)', VIRTUAL_W * 0.5, stripY + 14);
      } else if (combo >= 2) {
        drawRoundedRect(ctx, 130, stripY, VIRTUAL_W - 260, 26, 13);
        ctx.fillStyle = 'rgba(0, 240, 255, 0.16)';
        ctx.fill();
        ctx.fillStyle = '#7ef9ff';
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.fillText(combo + 'x COMBO  (' + comboTimer.toFixed(1) + 's)', VIRTUAL_W * 0.5, stripY + 13);
      }

      // Bottom Tactical Buttons
      drawRoundedRect(ctx, HUD_PURGE_BTN.x, HUD_PURGE_BTN.y, HUD_PURGE_BTN.w, HUD_PURGE_BTN.h, 14);
      ctx.fillStyle = 'rgba(14, 26, 58, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#7ef9ff';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillText('♻ 회선 회수 [Q]', HUD_PURGE_BTN.x + HUD_PURGE_BTN.w * 0.5, HUD_PURGE_BTN.y + 22);
      ctx.fillStyle = PALETTE.textMuted;
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText('전력망 정리 + 에너지 회복', HUD_PURGE_BTN.x + HUD_PURGE_BTN.w * 0.5, HUD_PURGE_BTN.y + 40);

      const canSurge = energy >= (feverActive ? 15 : 45);
      drawRoundedRect(ctx, HUD_SURGE_BTN.x, HUD_SURGE_BTN.y, HUD_SURGE_BTN.w, HUD_SURGE_BTN.h, 14);
      ctx.fillStyle = canSurge ? 'rgba(42, 14, 48, 0.9)' : 'rgba(18, 20, 36, 0.7)';
      ctx.fill();
      ctx.strokeStyle = canSurge ? 'rgba(255, 42, 133, 0.65)' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = canSurge ? '#ff7ad9' : '#6c7a96';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillText('⚡ 서지 안정화 [E]', HUD_SURGE_BTN.x + HUD_SURGE_BTN.w * 0.5, HUD_SURGE_BTN.y + 22);
      ctx.fillStyle = PALETTE.textMuted;
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText('모든 노드 +4초 (45⚡)', HUD_SURGE_BTN.x + HUD_SURGE_BTN.w * 0.5, HUD_SURGE_BTN.y + 40);

      ctx.restore();
    }

    function render() {
      ctx.save();
      ctx.clearRect(0, 0, VIRTUAL_W, VIRTUAL_H);
      ctx.translate(shakeX, shakeY);

      renderBackground(ctx, bg, elapsedTime, feverActive, feverPulse, !!activeCrisis);
      renderGrid(ctx);
      renderFX(ctx);
      renderHUD(ctx);

      ctx.restore();
    }

    // ============================================================================
    // CANVAS SIZING & LETTERBOXING
    // ============================================================================

    let displayScale = 1;

    function resize() {
      if (destroyed) return;
      const rect = container.getBoundingClientRect();
      const availW = Math.max(240, rect.width || VIRTUAL_W);
      const availH = Math.max(320, rect.height || VIRTUAL_H);

      const scale = Math.min(availW / VIRTUAL_W, availH / VIRTUAL_H);
      displayScale = scale;
      const cssW = Math.floor(VIRTUAL_W * scale);
      const cssH = Math.floor(VIRTUAL_H * scale);
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.round(VIRTUAL_W * dpr);
      canvas.height = Math.round(VIRTUAL_H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function clientToVirtual(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: -1, y: -1 };
      return {
        x: ((clientX - rect.left) / rect.width) * VIRTUAL_W,
        y: ((clientY - rect.top) / rect.height) * VIRTUAL_H
      };
    }

    function hitRect(pt, r) {
      return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
    }

    // ============================================================================
    // INPUT HANDLERS
    // ============================================================================

    function onPointerDown(e) {
      if (phase !== 'playing' || paused) return;
      const pt = clientToVirtual(e.clientX, e.clientY);

      if (hitRect(pt, HUD_PAUSE_BTN)) {
        safeSfx(safeApi, 'tap');
        pauseGame();
        return;
      }
      if (hitRect(pt, HUD_PURGE_BTN)) {
        triggerPurgeReset();
        return;
      }
      if (hitRect(pt, HUD_SURGE_BTN)) {
        triggerOverchargeSurge();
        return;
      }

      const cell = pointToCell(pt.x, pt.y);
      if (cell) {
        pointerDown = true;
        cursor.col = cell.col;
        cursor.row = cell.row;
        interactCell(cell.col, cell.row, null);
        lastDragCell = cell;
      }
    }

    function onPointerMove(e) {
      const pt = clientToVirtual(e.clientX, e.clientY);
      const cell = pointToCell(pt.x, pt.y);
      hoverCell = cell;

      if (!pointerDown || phase !== 'playing' || paused || !cell) return;
      if (lastDragCell && lastDragCell.col === cell.col && lastDragCell.row === cell.row) {
        return;
      }
      cursor.col = cell.col;
      cursor.row = cell.row;
      interactCell(cell.col, cell.row, lastDragCell);
      lastDragCell = cell;
    }

    function onPointerUp() {
      pointerDown = false;
      lastDragCell = null;
    }

    function onKeyDown(e) {
      if (isEditableElement(document.activeElement)) return;

      const key = e.key;
      if (key === 'Escape' || key === 'p' || key === 'P') {
        if (phase === 'playing') {
          e.preventDefault();
          if (paused) resumeGame();
          else pauseGame();
        }
        return;
      }

      if (phase === 'start' && (key === 'Enter' || key === ' ')) {
        e.preventDefault();
        safeSfx(safeApi, 'tap');
        resetGame();
        return;
      }

      if (phase === 'gameover' && (key === 'Enter' || key === ' ' || key === 'r' || key === 'R')) {
        e.preventDefault();
        safeSfx(safeApi, 'tap');
        resetGame();
        return;
      }

      if (phase !== 'playing' || paused) return;

      if (key === 'q' || key === 'Q') {
        e.preventDefault();
        triggerPurgeReset();
        return;
      }
      if (key === 'e' || key === 'E') {
        e.preventDefault();
        triggerOverchargeSurge();
        return;
      }

      let dc = 0;
      let dr = 0;
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') dc = -1;
      else if (key === 'ArrowRight' || key === 'd' || key === 'D') dc = 1;
      else if (key === 'ArrowUp' || key === 'w' || key === 'W') dr = -1;
      else if (key === 'ArrowDown' || key === 's' || key === 'S') dr = 1;

      if (dc !== 0 || dr !== 0) {
        e.preventDefault();
        const prev = { col: cursor.col, row: cursor.row };
        cursor.col = clamp(cursor.col + dc, 0, GRID_COLS - 1);
        cursor.row = clamp(cursor.row + dr, 0, GRID_ROWS - 1);
        if (e.shiftKey) {
          interactCell(cursor.col, cursor.row, prev);
        }
        return;
      }

      if (key === ' ' || key === 'Enter') {
        e.preventDefault();
        interactCell(cursor.col, cursor.row, null);
      }
    }

    function onStartClick() {
      safeSfx(safeApi, 'tap');
      resetGame();
    }

    function onResumeClick() {
      safeSfx(safeApi, 'tap');
      resumeGame();
    }

    function onRestartClick() {
      safeSfx(safeApi, 'tap');
      resetGame();
    }

    function onVisibilityChange() {
      if (document.hidden && phase === 'playing' && !paused) {
        pauseGame();
      }
    }

    // Attach listeners
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibilityChange);

    startBtn.addEventListener('click', onStartClick);
    resumeBtn.addEventListener('click', onResumeClick);
    restartFromPauseBtn.addEventListener('click', onRestartClick);
    retryBtn.addEventListener('click', onRestartClick);

    // ============================================================================
    // MAIN RAF LOOP
    // ============================================================================

    initGrid();
    resize();

    function frame(ts) {
      if (destroyed) return;
      if (!lastTs) lastTs = ts;
      const rawDt = (ts - lastTs) / 1000;
      lastTs = ts;
      const dt = clamp(rawDt, 0, 0.05);

      if (!paused) {
        update(dt);
      }
      render();
      rafId = window.requestAnimationFrame(frame);
    }

    rafId = window.requestAnimationFrame(frame);

    // ============================================================================
    // PUBLIC INSTANCE API (CLEANUP & PAUSE CONTROL)
    // ============================================================================

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }

      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibilityChange);

      startBtn.removeEventListener('click', onStartClick);
      resumeBtn.removeEventListener('click', onResumeClick);
      restartFromPauseBtn.removeEventListener('click', onRestartClick);
      retryBtn.removeEventListener('click', onRestartClick);

      if (styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
      if (container.parentNode) {
        container.parentNode.removeChild(container);
      }
    }

    return {
      pause: pauseGame,
      resume: resumeGame,
      isPaused: function () {
        return paused;
      },
      destroy: destroy
    };
  }

  // ============================================================================
  // REGISTER WITH PORTAL
  // ============================================================================

  window.GameLand.register({
    id: 'neon-grid',
    title: '네온 전력망',
    icon: '⚡',
    genre: 'puzzle',
    badge: '전력망 퍼즐',
    isNew: false,
    accent: ACCENTS[0],
    desc: '코어 발전소에서 송전선을 연결해 네온 도시의 전력 수요와 위기 이벤트를 해결하는 실시간 전략 퍼즐',
    keywords: '전력망 송전선 연결 전력 도시 발전소 퍼즐 전략 neon grid power network',
    preview: renderPreview,
    create: createGame
  });
})();
