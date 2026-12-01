/* 🏴‍☠️ 네온 해적선 대포 해전 — GameLand module (id: pirate-cannon)
   드래그로 각도·파워를 조절해 바람과 파도를 읽고 적 함대와 크라켄 보스를 격파. */
(function () {
  'use strict';

  /* ------------------------------------------------------------
   * 상수 / 유틸
   * ---------------------------------------------------------- */
  const W = 480, H = 854;
  const HORIZON = 470;
  const WATER_Y = 592;
  const G = 520;
  const TAU = Math.PI * 2;
  const FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif';
  const MAX_COINS = 40;
  const BTN_Y = 772, BTN_H = 62, BTN_W = 104, BTN_GAP = 8;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOut = t => 1 - Math.pow(1 - t, 3);

  const SHELLS = [
    { id: 'normal', name: '일반포', icon: '💣', color: '#00f5d4', dmg: 1.0, speed: 1.0, grav: 1.0, windK: 1.0, reload: 0.95, r: 5, key: '1' },
    { id: 'spread', name: '3연발', icon: '🎆', color: '#ffd23f', dmg: 0.7, speed: 1.0, grav: 1.0, windK: 1.0, reload: 1.1, r: 4, key: '2' },
    { id: 'laser',  name: '관통 레이저', icon: '⚡', color: '#7df9ff', dmg: 1.1, speed: 1.3, grav: 0.22, windK: 0.25, reload: 1.3, r: 4, key: '3', pierce: true },
    { id: 'meteor', name: '유성탄', icon: '☄️', color: '#ff7a1a', dmg: 1.6, speed: 0.92, grav: 1.0, windK: 1.2, reload: 1.5, r: 7, key: '4' }
  ];
  const AMMO_CAP = { spread: 9, laser: 6, meteor: 5 };

  const STARS = Array.from({ length: 70 }, () => ({
    x: Math.random() * W, y: Math.random() * HORIZON * 0.85, r: Math.random() * 1.4 + 0.3, p: Math.random() * TAU
  }));
  const CITY = (function () {
    const a = []; let x = -10;
    while (x < W + 40) {
      const w = 14 + Math.random() * 26, h = 16 + Math.random() * 48;
      a.push({ x, w, h, seed: Math.random() });
      x += w + Math.random() * 4;
    }
    return a;
  })();
  const ISLES = [{ x: 40, w: 170, h: 30 }, { x: 250, w: 130, h: 20 }, { x: 405, w: 170, h: 44 }];

  /* ------------------------------------------------------------
   * 파도 / 수면 공통 함수
   * ---------------------------------------------------------- */
  function waveH(x, t, amp) {
    return amp * (Math.sin(x * 0.022 + t * 1.7) * 5 + Math.sin(x * 0.051 - t * 1.2) * 2.5);
  }
  function waveSlope(x, t, amp) {
    return Math.atan(amp * (Math.cos(x * 0.022 + t * 1.7) * 5 * 0.022 + Math.cos(x * 0.051 - t * 1.2) * 2.5 * 0.051));
  }

  /* ------------------------------------------------------------
   * 그리기 헬퍼
   * ---------------------------------------------------------- */
  function neonStroke(ctx, color, width, alpha) {
    const a = alpha === undefined ? 1 : alpha;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    ctx.globalAlpha = a * 0.22;
    ctx.lineWidth = width * 3.2;
    ctx.stroke();
    ctx.globalAlpha = a;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }
  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  function txt(ctx, s, x, y, size, color, align, weight, stroke) {
    ctx.font = (weight || 800) + ' ' + size + 'px ' + FONT;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    if (stroke) {
      ctx.lineWidth = Math.max(3, size * 0.2);
      ctx.strokeStyle = stroke;
      ctx.lineJoin = 'round';
      ctx.strokeText(s, x, y);
    }
    ctx.fillStyle = color || '#fff';
    ctx.fillText(s, x, y);
  }

  function drawSail(ctx, mx, sh, sw, bil, col, fill) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(mx, -20); ctx.lineTo(mx, -20 - sh - 6);
    ctx.strokeStyle = '#c9b8ff'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx + 2, -20 - sh + 2);
    ctx.quadraticCurveTo(mx + sw * 0.95 + bil, -20 - sh * 0.5, mx + sw * 0.8, -28);
    ctx.lineTo(mx + 2, -28);
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    neonStroke(ctx, col, 1.8);
    ctx.restore();
  }

  /* 해적선 (원점 = 수면 중앙, 선수는 +x 방향) */
  function drawShip(ctx, o) {
    const w = o.w, t = o.t || 0;
    const col = o.flash > 0 ? '#ffffff' : o.color;
    const sh = o.sailH || 44;
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot || 0);
    if (o.flip) ctx.scale(-1, 1);
    if (o.scale) ctx.scale(o.scale, o.scale);

    const bil = (o.wind || 0) * (o.flip ? -1 : 1) * 1.1;
    if (o.sailUp !== false) {
      drawSail(ctx, 0, sh, w * 0.42, bil, col, o.sailFill || 'rgba(0,245,212,0.16)');
      if (o.twin) drawSail(ctx, -w * 0.2, sh * 0.78, w * 0.3, bil, col, o.sailFill || 'rgba(255,42,133,0.16)');
      // 깃발
      ctx.beginPath();
      ctx.moveTo(0, -20 - sh - 6);
      ctx.lineTo(15 + Math.sin(t * 6) * 2, -20 - sh - 2 + Math.sin(t * 5) * 1.5);
      ctx.lineTo(0, -20 - sh + 1);
      ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    } else {
      // 찢어진 돛
      ctx.beginPath();
      ctx.moveTo(0, -20); ctx.lineTo(0, -20 - sh * 0.55);
      ctx.strokeStyle = '#8f7fc0'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(1, -20 - sh * 0.55);
      ctx.lineTo(10, -28 - Math.sin(t * 7) * 2);
      ctx.lineTo(4, -34);
      ctx.closePath();
      ctx.fillStyle = 'rgba(160,140,220,0.35)'; ctx.fill();
    }

    // 선체
    const hg = ctx.createLinearGradient(0, -26, 0, 10);
    hg.addColorStop(0, '#271a58'); hg.addColorStop(1, '#0a0620');
    ctx.beginPath();
    ctx.moveTo(-w / 2, -20);
    ctx.lineTo(w / 2 + 8, -26);
    ctx.quadraticCurveTo(w / 2 - 2, 4, w / 2 - 24, 9);
    ctx.lineTo(-w / 2 + 16, 9);
    ctx.quadraticCurveTo(-w / 2 - 2, 0, -w / 2, -20);
    ctx.closePath();
    ctx.fillStyle = hg; ctx.fill();
    neonStroke(ctx, col, 2.2);
    if (o.armor) {
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 6, -12); ctx.lineTo(w / 2 - 6, -15);
      ctx.moveTo(-w / 2 + 12, -4); ctx.lineTo(w / 2 - 20, -4);
      neonStroke(ctx, '#ffd23f', 1.6, 0.8);
    }
    // 현창
    const n = Math.floor(w / 24);
    for (let i = 0; i < n; i++) {
      const px = -w / 2 + 16 + i * ((w - 40) / Math.max(1, n - 1));
      ctx.beginPath(); ctx.arc(px, -9, 2.6, 0, TAU);
      ctx.fillStyle = 'rgba(255,210,63,' + (0.55 + 0.4 * Math.sin(t * 3 + i)) + ')';
      ctx.fill();
    }
    // 화약통
    if (o.keg) {
      const pulse = 0.6 + 0.4 * Math.sin(t * 6);
      const kx = -w * 0.3, ky = -29;
      ctx.beginPath(); ctx.arc(kx, ky, 8, 0, TAU);
      ctx.fillStyle = '#2b0d12'; ctx.fill();
      ctx.beginPath(); ctx.arc(kx, ky, 8, 0, TAU);
      neonStroke(ctx, '#ff5a1f', 2, 0.6 + pulse * 0.4);
      ctx.beginPath(); ctx.moveTo(kx - 6, ky - 2); ctx.lineTo(kx + 6, ky - 2);
      ctx.moveTo(kx - 6, ky + 3); ctx.lineTo(kx + 6, ky + 3);
      ctx.strokeStyle = 'rgba(255,150,60,' + pulse + ')'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    // 대포
    ctx.save();
    ctx.translate(w / 2 - 10 - (o.recoil || 0), -21);
    ctx.rotate(o.cannonAng === undefined ? -0.25 : o.cannonAng);
    ctx.beginPath(); rr(ctx, -4, -4, 28, 8, 3);
    ctx.fillStyle = '#150c36'; ctx.fill();
    neonStroke(ctx, col, 1.8);
    ctx.restore();
    ctx.beginPath(); ctx.arc(w / 2 - 10, -21, 6, 0, TAU);
    ctx.fillStyle = '#150c36'; ctx.fill();
    neonStroke(ctx, col, 1.6);
    ctx.restore();
  }

  /* ------------------------------------------------------------
   * 배경 (다층 패럴랙스 네온 야경)
   * ---------------------------------------------------------- */
  function drawBackground(ctx, t, env) {
    // 하늘
    let g = ctx.createLinearGradient(0, 0, 0, HORIZON);
    g.addColorStop(0, '#04010d');
    g.addColorStop(0.55, '#1a0638');
    g.addColorStop(1, '#6a0b5c');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, W + 60, HORIZON + 60);

    // 별
    for (const s of STARS) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + s.p));
      ctx.fillStyle = '#e8dcff';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    // 바람 구름 줄기
    for (const k of env.streaks) {
      ctx.globalAlpha = 0.07 + 0.05 * Math.abs(env.wind) / 9;
      ctx.fillStyle = '#c9a8ff';
      ctx.fillRect(k.x, k.y, k.l, 2);
    }
    ctx.globalAlpha = 1;

    // 네온 레트로 태양
    const sx = 150 + Math.sin(t * 0.05) * 6, sy = HORIZON - 72, sr = 72;
    const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
    sg.addColorStop(0, '#ffd23f'); sg.addColorStop(0.55, '#ff2a85'); sg.addColorStop(1, '#8a1fff');
    const halo = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 2.3);
    halo.addColorStop(0, 'rgba(255,42,133,0.35)'); halo.addColorStop(1, 'rgba(255,42,133,0)');
    ctx.fillStyle = halo; ctx.fillRect(sx - sr * 2.4, sy - sr * 2.4, sr * 4.8, sr * 4.8);
    ctx.save();
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.clip();
    ctx.fillStyle = sg; ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    ctx.fillStyle = '#26083f';
    for (let i = 0; i < 7; i++) {
      const yy = sy + 4 + i * 10 + ((t * 4) % 10);
      ctx.fillRect(sx - sr, yy, sr * 2, 1.5 + i * 0.8);
    }
    ctx.restore();

    // 먼 도시 실루엣 (패럴랙스 1)
    const off1 = Math.sin(t * 0.07) * 8 + env.cam * 0.2;
    ctx.save(); ctx.translate(off1, 0);
    for (const b of CITY) {
      const by = HORIZON - b.h;
      ctx.fillStyle = '#12052e';
      ctx.fillRect(b.x, by, b.w, b.h + 2);
      ctx.fillStyle = 'rgba(0,245,212,0.45)';
      ctx.fillRect(b.x, by, b.w, 1.2);
      for (let wy = by + 5; wy < HORIZON - 3; wy += 7) {
        for (let wx = b.x + 3; wx < b.x + b.w - 3; wx += 6) {
          const on = Math.sin(wx * 12.9898 + wy * 78.233 + b.seed * 43758) > 0.1;
          if (!on) continue;
          ctx.fillStyle = ((wx + wy) | 0) % 3 === 0 ? 'rgba(255,42,133,0.7)' : 'rgba(255,210,63,0.55)';
          ctx.fillRect(wx, wy, 2, 2.5);
        }
      }
    }
    ctx.restore();

    // 섬 + 등대 (패럴랙스 2)
    const off2 = Math.sin(t * 0.07 + 1) * 14 + env.cam * 0.45;
    ctx.save(); ctx.translate(off2, 0);
    for (const is of ISLES) {
      ctx.beginPath();
      ctx.moveTo(is.x - is.w / 2 - 10, HORIZON + 14);
      ctx.lineTo(is.x - is.w * 0.28, HORIZON - is.h * 0.8);
      ctx.lineTo(is.x - is.w * 0.05, HORIZON - is.h);
      ctx.lineTo(is.x + is.w * 0.25, HORIZON - is.h * 0.6);
      ctx.lineTo(is.x + is.w / 2 + 10, HORIZON + 14);
      ctx.closePath();
      ctx.fillStyle = '#0a0320'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,42,133,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    // 등대
    const lx = 405, ly = HORIZON - 44;
    const ang = t * 0.9;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) {
      const a = ang + k * Math.PI;
      const bg = ctx.createRadialGradient(lx, ly - 40, 2, lx, ly - 40, 300);
      bg.addColorStop(0, 'rgba(255,240,170,0.28)'); bg.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 40);
      ctx.lineTo(lx + Math.cos(a - 0.06) * 320, ly - 40 + Math.sin(a - 0.06) * 80);
      ctx.lineTo(lx + Math.cos(a + 0.06) * 320, ly - 40 + Math.sin(a + 0.06) * 80);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#17094a';
    ctx.beginPath();
    ctx.moveTo(lx - 6, ly + 2); ctx.lineTo(lx + 6, ly + 2); ctx.lineTo(lx + 3.5, ly - 38); ctx.lineTo(lx - 3.5, ly - 38);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff2a85';
    ctx.fillRect(lx - 5, ly - 14, 10, 4); ctx.fillRect(lx - 4, ly - 28, 8, 4);
    ctx.beginPath(); ctx.arc(lx, ly - 42, 4, 0, TAU);
    ctx.fillStyle = 'rgba(255,245,180,' + (0.7 + 0.3 * Math.sin(t * 8)) + ')'; ctx.fill();
    ctx.restore();

    // 번개 플래시
    if (env.flash > 0) {
      ctx.fillStyle = 'rgba(190,170,255,' + (env.flash * 0.35) + ')';
      ctx.fillRect(-30, -30, W + 60, HORIZON + 60);
    }
    for (const b of env.bolts) {
      ctx.save();
      ctx.globalAlpha = clamp(b.life / 0.28, 0, 1);
      ctx.beginPath();
      ctx.moveTo(b.pts[0].x, b.pts[0].y);
      for (let i = 1; i < b.pts.length; i++) ctx.lineTo(b.pts[i].x, b.pts[i].y);
      neonStroke(ctx, '#e8e0ff', 2.2);
      ctx.restore();
    }

    // 바다
    g = ctx.createLinearGradient(0, HORIZON, 0, H);
    g.addColorStop(0, '#12123f'); g.addColorStop(0.35, '#0a0d34'); g.addColorStop(1, '#03040f');
    ctx.fillStyle = g;
    ctx.fillRect(-30, HORIZON, W + 60, H - HORIZON + 30);

    // 수평선 네온 라인
    ctx.beginPath(); ctx.moveTo(-10, HORIZON + 0.5); ctx.lineTo(W + 10, HORIZON + 0.5);
    neonStroke(ctx, '#ff2a85', 1.4, 0.8);

    // 태양 반사
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const yy = HORIZON + 4 + i * 7;
      const ww = (1 - i / 18) * 90 * (0.6 + 0.4 * Math.sin(t * 2 + i));
      ctx.fillStyle = 'rgba(255,60,150,' + (0.28 - i * 0.014) + ')';
      ctx.fillRect(sx - ww / 2 + Math.sin(t * 1.5 + i * 0.7) * 6, yy, ww, 2);
    }
    ctx.restore();

    // 뒤쪽 파도 레이어
    const layers = [
      { y: HORIZON + 22, a: 0.35, sp: 0.5, col: 'rgba(0,245,212,0.20)', f: 'rgba(14,24,80,0.55)', k: 0.6 },
      { y: HORIZON + 52, a: 0.55, sp: 0.7, col: 'rgba(120,90,255,0.30)', f: 'rgba(12,18,70,0.55)', k: 0.75 },
      { y: HORIZON + 86, a: 0.8,  sp: 0.9, col: 'rgba(255,42,133,0.25)', f: 'rgba(10,14,60,0.5)', k: 0.9 }
    ];
    for (const L of layers) {
      ctx.beginPath();
      ctx.moveTo(-10, H);
      for (let x = -10; x <= W + 10; x += 10) {
        ctx.lineTo(x, L.y + waveH(x + 100 * L.k, t * L.sp, env.amp * L.a) + Math.sin(x * 0.03 + t * L.sp) * 1.5);
      }
      ctx.lineTo(W + 10, H);
      ctx.closePath();
      ctx.fillStyle = L.f; ctx.fill();
      ctx.beginPath();
      for (let x = -10; x <= W + 10; x += 10) {
        const y = L.y + waveH(x + 100 * L.k, t * L.sp, env.amp * L.a) + Math.sin(x * 0.03 + t * L.sp) * 1.5;
        if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      neonStroke(ctx, L.col, 1.4, 1);
    }
    // 수면 레이어 (함선이 타는 면)
    ctx.beginPath();
    ctx.moveTo(-10, H);
    for (let x = -10; x <= W + 10; x += 8) ctx.lineTo(x, WATER_Y + 4 + waveH(x, t, env.amp));
    ctx.lineTo(W + 10, H); ctx.closePath();
    const sg2 = ctx.createLinearGradient(0, WATER_Y, 0, H);
    sg2.addColorStop(0, 'rgba(10,30,100,0.75)'); sg2.addColorStop(1, 'rgba(3,6,24,0.95)');
    ctx.fillStyle = sg2; ctx.fill();
    ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 8) {
      const y = WATER_Y + 4 + waveH(x, t, env.amp);
      if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    neonStroke(ctx, '#00f5d4', 1.8, 0.85);
  }

  function drawFrontWaves(ctx, t, amp) {
    const defs = [
      { y: WATER_Y + 22, c: '#ff2a85', f: 'rgba(8,10,45,0.55)', dx: 40, dt: 0.3, al: 0.5 },
      { y: WATER_Y + 60, c: '#7a5cff', f: 'rgba(5,6,32,0.7)', dx: 90, dt: 0.7, al: 0.35 }
    ];
    for (const d of defs) {
      ctx.beginPath();
      ctx.moveTo(-10, H);
      for (let x = -10; x <= W + 10; x += 8) ctx.lineTo(x, d.y + waveH(x + d.dx, t + d.dt, amp * 1.15));
      ctx.lineTo(W + 10, H); ctx.closePath();
      ctx.fillStyle = d.f; ctx.fill();
      ctx.beginPath();
      for (let x = -10; x <= W + 10; x += 8) {
        const y = d.y + waveH(x + d.dx, t + d.dt, amp * 1.15);
        if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      neonStroke(ctx, d.c, 1.5, d.al + 0.2);
    }
  }

  /* ------------------------------------------------------------
   * 포털 허브용 프리뷰 (상태 없음, t만으로 재생)
   * ---------------------------------------------------------- */
  function preview(ctx, w, h, t) {
    const s = Math.min(w / 320, h / 180);
    const ox = (w - 320 * s) / 2, oy = (h - 180 * s) / 2;
    const hy = oy + 100 * s;
    ctx.save();
    let g = ctx.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, '#04010d'); g.addColorStop(0.6, '#1c0640'); g.addColorStop(1, '#6a0b5c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, hy);
    g = ctx.createLinearGradient(0, hy, 0, h);
    g.addColorStop(0, '#14144a'); g.addColorStop(1, '#03040f');
    ctx.fillStyle = g; ctx.fillRect(0, hy, w, h - hy);

    ctx.translate(ox, oy);
    ctx.scale(s, s);
    const X0 = -ox / s, X1 = 320 + ox / s;
    const cyc = 4.2, ct = t % cyc;

    // 별
    for (let i = 0; i < 26; i++) {
      const sx = X0 + ((i * 97.3) % (X1 - X0)), sy = (i * 41.7) % 90;
      ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.5 + i));
      ctx.fillStyle = '#efe6ff'; ctx.fillRect(sx, sy, 1.2, 1.2);
    }
    ctx.globalAlpha = 1;
    // 태양
    const sg = ctx.createLinearGradient(0, 40, 0, 100);
    sg.addColorStop(0, '#ffd23f'); sg.addColorStop(0.6, '#ff2a85'); sg.addColorStop(1, '#8a1fff');
    ctx.save();
    ctx.beginPath(); ctx.arc(160, 100, 40, Math.PI, 0); ctx.clip();
    ctx.fillStyle = sg; ctx.fillRect(110, 55, 100, 50);
    ctx.fillStyle = '#26083f';
    for (let i = 0; i < 4; i++) ctx.fillRect(110, 78 + i * 6 + ((t * 3) % 6), 100, 1 + i * 0.6);
    ctx.restore();
    // 도시
    for (let i = 0; i < 18; i++) {
      const bx = X0 + i * ((X1 - X0) / 17), bh = 8 + ((i * 53) % 22);
      ctx.fillStyle = '#12052e'; ctx.fillRect(bx, 100 - bh, 14, bh);
      ctx.fillStyle = 'rgba(0,245,212,0.5)'; ctx.fillRect(bx, 100 - bh, 14, 0.8);
      ctx.fillStyle = 'rgba(255,210,63,0.6)';
      ctx.fillRect(bx + 3, 100 - bh + 4, 1.5, 1.5); ctx.fillRect(bx + 8, 100 - bh + 9, 1.5, 1.5);
    }
    // 번개
    const lf = (t * 0.31) % 1;
    if (lf < 0.04) {
      ctx.fillStyle = 'rgba(200,180,255,' + (0.3 * (1 - lf / 0.04)) + ')';
      ctx.fillRect(X0, 0, X1 - X0, 100);
      ctx.beginPath(); ctx.moveTo(250, 0); ctx.lineTo(244, 22); ctx.lineTo(252, 34); ctx.lineTo(243, 58); ctx.lineTo(248, 80);
      neonStroke(ctx, '#f0eaff', 1.4);
    }
    // 수평선
    ctx.beginPath(); ctx.moveTo(X0, 100.5); ctx.lineTo(X1, 100.5);
    neonStroke(ctx, '#ff2a85', 1, 0.8);

    const wh = (x, k) => waveH(x, t + (k || 0), 0.55);
    // 뒤 파도
    ctx.beginPath();
    for (let x = X0; x <= X1; x += 6) {
      const y = 112 + wh(x * 1.3, 1);
      if (x === X0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    neonStroke(ctx, 'rgba(120,90,255,0.6)', 1, 1);

    // 선박 위치
    const px = 62, ex = 252;
    const py = 128 + wh(px, 0), ey = 128 + wh(ex, 0);
    const pr = waveSlope(px, t, 0.55), er = waveSlope(ex, t, 0.55);
    // 적 선박 알파
    let ea = 1, sink = 0;
    if (ct > 1.9 && ct < 3.5) { ea = 1 - (ct - 1.9) / 1.6; sink = (ct - 1.9) * 14; }
    else if (ct >= 3.5) { ea = (ct - 3.5) / 0.7; }
    ctx.save();
    ctx.globalAlpha = clamp(ea, 0, 1);
    drawShip(ctx, { x: ex, y: ey + sink, rot: er + sink * 0.01, w: 70, flip: true, color: '#ff2a85', sailH: 34, keg: ct < 1.7, wind: 3, t, cannonAng: -0.3 });
    ctx.restore();
    // 아군
    const aimA = -0.62 + Math.sin(t * 0.8) * 0.04;
    const recoil = ct > 0.4 && ct < 0.6 ? 4 * (1 - (ct - 0.4) / 0.2) : 0;
    drawShip(ctx, { x: px, y: py, rot: pr, w: 78, color: '#00f5d4', sailH: 36, keg: true, wind: 3, t, cannonAng: aimA, recoil, sailFill: 'rgba(0,245,212,0.16)' });

    // 조준 궤적
    const mx = px + 29, my = py - 27;
    const tx = ex - 12, ty = ey - 30;
    if (ct < 0.4) {
      ctx.fillStyle = '#00f5d4';
      for (let i = 1; i < 12; i++) {
        const u = i / 12;
        ctx.globalAlpha = 0.7 * (1 - u) * (ct / 0.4 + 0.2);
        ctx.beginPath(); ctx.arc(lerp(mx, tx, u), lerp(my, ty, u) - 62 * 4 * u * (1 - u), 1.6, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // 포탄
    if (ct >= 0.4 && ct < 1.7) {
      const u = (ct - 0.4) / 1.3;
      const bx = lerp(mx, tx, u), by = lerp(my, ty, u) - 62 * 4 * u * (1 - u);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < 9; i++) {
        const uu = Math.max(0, u - i * 0.018);
        ctx.fillStyle = 'rgba(0,245,212,' + (0.5 - i * 0.055) + ')';
        ctx.beginPath(); ctx.arc(lerp(mx, tx, uu), lerp(my, ty, uu) - 62 * 4 * uu * (1 - uu), 3 - i * 0.25, 0, TAU); ctx.fill();
      }
      const rg = ctx.createRadialGradient(bx, by, 0, bx, by, 9);
      rg.addColorStop(0, '#fff'); rg.addColorStop(0.4, '#00f5d4'); rg.addColorStop(1, 'rgba(0,245,212,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(bx, by, 9, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // 폭발
    if (ct >= 1.7 && ct < 2.6) {
      const u = (ct - 1.7) / 0.9;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - u;
      ctx.beginPath(); ctx.arc(tx, ty, 8 + 40 * easeOut(u), 0, TAU);
      neonStroke(ctx, '#ffd23f', 2.5);
      ctx.beginPath(); ctx.arc(tx, ty, 4 + 22 * easeOut(u), 0, TAU);
      neonStroke(ctx, '#ff2a85', 2);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * TAU, d = 36 * easeOut(u);
        ctx.fillStyle = i % 2 ? '#ffd23f' : '#ff7a1a';
        ctx.fillRect(tx + Math.cos(a) * d, ty + Math.sin(a) * d + u * u * 14, 2.4, 2.4);
      }
      ctx.restore();
    }
    // 앞 파도
    ctx.beginPath();
    ctx.moveTo(X0, 180 + oy / s + 5);
    for (let x = X0; x <= X1; x += 6) ctx.lineTo(x, 142 + wh(x + 40, 0.3) * 1.2);
    ctx.lineTo(X1, 180 + oy / s + 5); ctx.closePath();
    ctx.fillStyle = 'rgba(6,8,40,0.7)'; ctx.fill();
    ctx.beginPath();
    for (let x = X0; x <= X1; x += 6) {
      const y = 142 + wh(x + 40, 0.3) * 1.2;
      if (x === X0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    neonStroke(ctx, '#ff2a85', 1.2, 0.8);

    // 타이틀
    ctx.font = '800 13px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#00f5d4'; ctx.shadowBlur = 8;
    ctx.fillText('NEON CANNON', 160, 16);
    ctx.restore();
  }

  /* ------------------------------------------------------------
   * 게임 본체
   * ---------------------------------------------------------- */
  function create(root, api) {
    const offs = [];
    const on = (target, ev, fn, opt) => {
      target.addEventListener(ev, fn, opt);
      offs.push(() => target.removeEventListener(ev, fn, opt));
    };
    let destroyed = false, rafId = 0, last = 0;
    let internalPaused = false;

    /* ---- 스타일 주입 ---- */
    const style = document.createElement('style');
    style.setAttribute('data-pc', '1');
    style.textContent = [
      '.pc-wrap{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#04020c;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}',
      '.pc-wrap canvas{display:block;touch-action:none;outline:none}',
      '.pc-wrap [hidden]{display:none !important}',
      '.pc-card[hidden]{display:none !important}',
      '.pc-card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:22px;text-align:center;color:#fff;background:radial-gradient(ellipse at 50% 30%,rgba(106,11,92,.55),rgba(4,2,12,.96) 70%);font-family:' + FONT + '}',
      '.pc-card h2{font-size:30px;font-weight:900;margin:0;text-shadow:0 0 14px #00f5d4,0 0 30px #ff2a85;letter-spacing:-.5px}',
      '.pc-card p{margin:0;font-size:14px;line-height:1.55;color:#d9ccff;max-width:340px}',
      '.pc-card .pc-sub{font-size:12px;color:#9be9dd}',
      '.pc-card ul{list-style:none;margin:4px 0;padding:10px 14px;border:1px solid rgba(0,245,212,.35);border-radius:14px;background:rgba(0,0,0,.35);font-size:12.5px;color:#e6dcff;text-align:left;line-height:1.7}',
      '.pc-btn{cursor:pointer;border:0;border-radius:999px;padding:13px 34px;font-size:18px;font-weight:900;color:#06031a;background:linear-gradient(90deg,#00f5d4,#ff2a85);box-shadow:0 0 22px rgba(255,42,133,.6);font-family:inherit;margin-top:6px}',
      '.pc-btn:active{transform:scale(.96)}',
      '.pc-stats{display:grid;grid-template-columns:auto auto;gap:4px 18px;font-size:15px;text-align:left;margin:4px 0}',
      '.pc-stats b{color:#ffd23f;text-align:right}'
    ].join('\n');
    document.head.appendChild(style);

    /* ---- DOM ---- */
    const wrap = document.createElement('div');
    wrap.className = 'pc-wrap';
    const cv = document.createElement('canvas');
    cv.tabIndex = 0;
    cv.setAttribute('aria-label', '네온 해적선 대포 해전 게임 화면');
    const ctx = cv.getContext('2d');
    wrap.appendChild(cv);

    const startCard = document.createElement('div');
    startCard.className = 'pc-card';
    startCard.innerHTML =
      '<div style="font-size:54px">🏴‍☠️</div>' +
      '<h2>네온 해적선 대포 해전</h2>' +
      '<p>손가락을 <b>드래그</b>해 각도와 파워를 정하고 <b>놓으면 발사!</b><br>바람과 파도를 읽고 적 해적선·요새·보스를 격파하세요.</p>' +
      '<ul><li>🌬️ 바람 · 🌊 파도 출렁임이 조준에 영향</li>' +
      '<li>💥 화약통 명중 = 크리티컬 폭발 / ⛵ 돛 = 사격 둔화</li>' +
      '<li>🔥 3연속 명중 = FEVER (화력 2배)</li>' +
      '<li>⌨️ ↑↓ 각도 · ←→ 파워 · Space 발사 · 1~4 포탄 · P 정지</li></ul>' +
      '<button class="pc-btn" data-act="start">⚓ 출항하기</button>';
    const overCard = document.createElement('div');
    overCard.className = 'pc-card';
    overCard.hidden = true;
    overCard.innerHTML =
      '<div style="font-size:48px">💥</div><h2>함선 침몰!</h2>' +
      '<div class="pc-stats">' +
      '<span>점수</span><b data-k="score">0</b>' +
      '<span>최고 기록</span><b data-k="best">0</b>' +
      '<span>도달 웨이브</span><b data-k="wave">0</b>' +
      '<span>최대 콤보</span><b data-k="combo">0</b>' +
      '<span>격침</span><b data-k="kills">0</b>' +
      '<span>획득 코인</span><b data-k="coins">0</b></div>' +
      '<button class="pc-btn" data-act="start">🔄 다시 출항</button>';
    wrap.appendChild(startCard);
    wrap.appendChild(overCard);
    root.appendChild(wrap);

    /* ---- 상태 ---- */
    let state = 'ready'; // ready | play | over
    let T = 0;
    let played = false;
    let scale = 1, dpr = 1;
    let best = Number((typeof api.getBest === 'function' ? api.getBest() : api.best) || 0) || 0;

    let S = null;
    const P = { x: 85, y: WATER_Y, tilt: 0, recoil: 0, hitFlash: 0, spray: 0 };
    const aim = { ang: -0.78, pow: 0.62 };
    let drag = null;
    let enemies = [];
    let shells = [];
    let eshells = [];
    let parts = [];
    let rings = [];
    let pops = [];
    let sched = [];
    const env = { wind: 0, amp: 1, flash: 0, bolts: [], streaks: [], cam: 0 };
    const keys = new Set();

    for (let i = 0; i < 26; i++) env.streaks.push({ x: Math.random() * W, y: Math.random() * HORIZON, l: rand(20, 70), v: rand(0.6, 1.4) });

    function newState() {
      return {
        score: 0, wave: 0, combo: 0, maxCombo: 0, hp: 100, maxHp: 100,
        fever: 0, feverMax: 10,
        ammo: { normal: Infinity, spread: 5, laser: 3, meteor: 2 },
        sel: 0, reload: 0, kills: 0, coinsGiven: 0,
        wind: 0, windTarget: 0, windTimer: 0,
        surge: 0, amp: 1, ampBase: 1, waveState: 'idle', spawned: false,
        banner: '', bannerSub: '', bannerT: 0, bannerMax: 2,
        shake: 0, slow: 0, lightT: rand(3, 6), spawnT: 0, hintT: 6
      };
    }
    S = newState();

    /* ---- 헬퍼 ---- */
    function sfx(name) {
      try { if (api.sfx && typeof api.sfx[name] === 'function') api.sfx[name](); } catch (e) { /* 무시 */ }
    }
    function paused() {
      let p = internalPaused;
      try {
        if (api.paused === true) p = true;
        else if (typeof api.isPaused === 'function' && api.isPaused()) p = true;
      } catch (e) { /* 무시 */ }
      return p;
    }
    function typing() {
      const a = document.activeElement;
      return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    }
    function markPlay() {
      if (played) return;
      played = true;
      try { api.addPlay(); } catch (e) { /* 무시 */ }
    }
    function giveCoins(n) {
      const k = Math.min(n, MAX_COINS - S.coinsGiven);
      if (k > 0) {
        S.coinsGiven += k;
        try { api.addCoins(k); } catch (e) { /* 무시 */ }
      }
    }
    function later(sec, fn) { sched.push({ t: sec, fn }); }
    function surfaceY(x, tt) { return WATER_Y + 4 + waveH(x, tt === undefined ? T : tt, S.amp); }
    function scoreMult() { return (1 + Math.floor(S.combo / 3) * 0.25) * (S.fever > 0 ? 1.5 : 1); }
    function shake(a) { S.shake = Math.min(14, Math.max(S.shake, a)); }

    function resize() {
      const bw = wrap.clientWidth || W, bh = wrap.clientHeight || H;
      scale = Math.max(0.2, Math.min(bw / W, bh / H));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.style.width = Math.floor(W * scale) + 'px';
      cv.style.height = Math.floor(H * scale) + 'px';
      cv.width = Math.max(1, Math.floor(W * scale * dpr));
      cv.height = Math.max(1, Math.floor(H * scale * dpr));
    }
    function toWorld(e) {
      const r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
    }

    /* ---- 이펙트 ---- */
    function addPart(o) {
      if (parts.length > 480) parts.splice(0, 50);
      parts.push(o);
    }
    function sparks(x, y, n, color, sp, life, g) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU), v = rand(0.3, 1) * sp;
        addPart({ t: 's', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: g === undefined ? 300 : g, life: life * rand(0.6, 1), max: life, size: rand(1.5, 3.2), color });
      }
    }
    function spray(x, y, n, power, color) {
      for (let i = 0; i < n; i++) {
        addPart({ t: 'w', x: x + rand(-6, 6), y, vx: rand(-40, 40) + S.wind * 4, vy: -rand(0.4, 1) * power, g: 620, life: rand(0.5, 0.9), max: 0.9, size: rand(1.2, 2.8), color: color || '#aef6ff' });
      }
    }
    function smoke(x, y, n, size) {
      for (let i = 0; i < n; i++) {
        addPart({ t: 'k', x: x + rand(-6, 6), y: y + rand(-4, 4), vx: rand(-12, 12) + S.wind * 3, vy: -rand(14, 44), g: -4, life: rand(0.8, 1.6), max: 1.6, size: (size || 8) * rand(0.7, 1.2), color: '#6b5a99' });
      }
    }
    function flames(x, y, n, power) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU), v = rand(0.1, 1) * (power || 90);
        addPart({ t: 'f', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, g: -40, life: rand(0.35, 0.8), max: 0.8, size: rand(3, 7), color: Math.random() < 0.5 ? '#ff7a1a' : '#ffd23f' });
      }
    }
    function debris(x, y, n, color) {
      for (let i = 0; i < n; i++) {
        const a = rand(-Math.PI, 0), v = rand(60, 260);
        addPart({ t: 'd', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 520, life: rand(0.7, 1.4), max: 1.4, size: rand(2, 4.5), color: color || '#8f7fc0' });
      }
    }
    function ring(x, y, max, color, w, life) {
      rings.push({ x, y, max, color, w: w || 3, life: life || 0.5, t: life || 0.5 });
    }
    function pop(text, x, y, color, size) {
      pops.push({ text, x, y, vy: -34, life: 1.1, max: 1.1, color: color || '#fff', size: size || 18 });
    }
    function boom(x, y, power, color) {
      const c = color || '#ffd23f';
      ring(x, y, 46 * power, c, 4, 0.55);
      ring(x, y, 78 * power, '#ffffff', 2, 0.38);
      ring(x, y, 28 * power, '#ff2a85', 3, 0.4);
      sparks(x, y, Math.round(16 * power), c, 280 * power, 0.8);
      flames(x, y, Math.round(9 * power), 120 * power);
      smoke(x, y, Math.round(5 * power), 11 * power);
      debris(x, y, Math.round(6 * power), '#7e6cb8');
      shake(3.5 * power);
    }
    function splash(x, big) {
      const y = surfaceY(x);
      spray(x, y, big ? 22 : 12, big ? 300 : 210);
      ring(x, y, big ? 44 : 26, '#7df9ff', 2, 0.55);
    }

    /* ---- 조준 / 발사 ---- */
    function muzzle() {
      const tilt = P.tilt;
      const lx = 38 - P.recoil, ly = -21;
      const cx = P.x + Math.cos(tilt) * lx - Math.sin(tilt) * ly;
      const cy = P.y + Math.sin(tilt) * lx + Math.cos(tilt) * ly;
      const a = aim.ang + tilt;
      return { x: cx + Math.cos(a) * 24, y: cy + Math.sin(a) * 24, a };
    }
    function launchSpeed(type) { return (190 + aim.pow * 370) * type.speed; }

    function getParts(e) {
      const a = [];
      const x = e.x, y = e.y;
      if (e.type === 'ship' || e.type === 'flag') {
        const w = e.w;
        if (e.kegAlive) a.push({ k: 'keg', x: x + w * 0.3 - 10, y: y - 40, w: 20, h: 20 });
        if (e.sailHp > 0) {
          if (e.type === 'flag') a.push({ k: 'sail', x: x - w * 0.42, y: y - 20 - e.sailH, w: w * 0.66, h: e.sailH });
          else a.push({ k: 'sail', x: x - w * 0.42, y: y - 20 - e.sailH, w: w * 0.44, h: e.sailH });
        }
        a.push({ k: 'hull', x: x - w / 2 - 6, y: y - 27, w: w + 14, h: 36 });
      } else if (e.type === 'fort') {
        const w = e.w;
        if (e.kegAlive) a.push({ k: 'keg', x: x - w * 0.18 - 10, y: y - 52, w: 20, h: 26 });
        if (e.sailHp > 0) a.push({ k: 'sail', x: x + w * 0.15, y: y - 112, w: 34, h: 50 });
        a.push({ k: 'hull', x: x - w / 2, y: y - 64, w: w, h: 80 });
      } else if (e.type === 'kraken') {
        a.push({ k: 'keg', c: true, x: x - 20, y: y - 84, r: 15 });
        if (e.sailHp > 0) {
          for (let i = 0; i < 2; i++) {
            const pts = tentPts(e, i);
            for (let j = 2; j < pts.length; j++) a.push({ k: 'sail', c: true, x: pts[j].x, y: pts[j].y, r: 13 - j });
          }
        }
        a.push({ k: 'hull', c: true, x, y: y - 78, r: 58 });
      }
      return a;
    }
    function partHit(p, x, y, r) {
      if (p.c) {
        const dx = x - p.x, dy = y - p.y, rr2 = p.r + r;
        return dx * dx + dy * dy <= rr2 * rr2;
      }
      return x > p.x - r && x < p.x + p.w + r && y > p.y - r && y < p.y + p.h + r;
    }
    function tentPts(e, i) {
      const off = i === 0 ? -105 : 100, side = i === 0 ? -1 : 1;
      const reach = e.sailHp > 0 ? 1 : 0.22;
      const amp = (e.stun > 0 ? 0.3 : 1) * (e.tele > 0 ? 2 : 1);
      const pts = [];
      for (let j = 0; j <= 6; j++) {
        const u = j / 6 * reach;
        pts.push({
          x: e.x + off + side * (u * u * 34) + Math.sin(T * 1.6 + i * 2 + u * 3.2) * 20 * u * amp,
          y: e.y + 14 - u * (125 + (i === 0 ? 20 : 0))
        });
      }
      return pts;
    }

    function predictPath() {
      const type = SHELLS[S.sel];
      const m = muzzle();
      const v = launchSpeed(type);
      let x = m.x, y = m.y, vx = Math.cos(m.a) * v, vy = Math.sin(m.a) * v;
      const pts = [];
      const dt = 1 / 60;
      let end = 'none', ex = x, ey = y;
      for (let i = 0; i < 200; i++) {
        vx += S.wind * 7 * type.windK * dt;
        vy += G * type.grav * dt;
        x += vx * dt; y += vy * dt;
        if (i % 3 === 0) pts.push({ x, y });
        let hit = false;
        for (const e of enemies) {
          if (e.dead || e.enter < 0.55) continue;
          for (const p of getParts(e)) {
            if (partHit(p, x, y, type.r)) { hit = true; break; }
          }
          if (hit) break;
        }
        if (hit) { end = 'hit'; ex = x; ey = y; break; }
        if (vy > 0 && y > surfaceY(x, T + i * dt)) { end = 'water'; ex = x; ey = y; break; }
        if (x > W + 30 || y > H || (type.pierce && y < -200)) break;
      }
      return { pts, end, ex, ey };
    }

    function spawnShell(type, x, y, ang, v, vol, golden) {
      shells.push({
        type: type.id, x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
        r: type.r, dmg: type.dmg, grav: type.grav, windK: type.windK, pierce: !!type.pierce,
        color: golden ? '#ffd23f' : type.color, golden, vol, hitSet: new Set(), trail: [], age: 0, dead: false
      });
      vol.alive++;
    }

    function selectShell(i) {
      if (i < 0 || i >= SHELLS.length) return;
      const t = SHELLS[i];
      if (S.ammo[t.id] <= 0) {
        pop('탄약 부족!', P.x + 20, P.y - 90, '#ff6b6b', 16);
        return;
      }
      S.sel = i;
      sfx('tap');
    }

    function fire() {
      if (state !== 'play' || paused()) return;
      if (S.reload > 0) return;
      const type = SHELLS[S.sel];
      if (S.ammo[type.id] <= 0) { S.sel = 0; return; }
      markPlay();
      if (type.id !== 'normal') S.ammo[type.id]--;
      const m = muzzle();
      const v = launchSpeed(type);
      const vol = { alive: 0, hit: false };
      const count = type.id === 'spread' ? 3 : 1;
      const golden = S.fever > 0;
      for (let i = 0; i < count; i++) {
        const a = m.a + (i - (count - 1) / 2) * 0.1;
        spawnShell(type, m.x, m.y, a, v * (count > 1 ? (1 + (i - 1) * 0.015) : 1), vol, golden);
      }
      S.reload = type.reload * (S.fever > 0 ? 0.55 : 1);
      S.reloadMax = S.reload;
      P.recoil = 9;
      sparks(m.x, m.y, 10, golden ? '#ffd23f' : type.color, 200, 0.35, 100);
      smoke(m.x, m.y, 3, 7);
      ring(m.x, m.y, 20, '#ffffff', 2, 0.25);
      shake(2.2);
      sfx('tap');
      if (S.ammo[type.id] <= 0) S.sel = 0;
    }

    /* ---- 콤보 / 피버 ---- */
    function startFever() {
      S.fever = S.feverMax;
      sfx('fever');
      S.banner = '🔥 FEVER TIME!'; S.bannerSub = '화력 2배 · 황금 포탄'; S.bannerT = 1.8; S.bannerMax = 1.8;
      ring(P.x, P.y - 30, 160, '#ffd23f', 5, 0.8);
      ring(P.x, P.y - 30, 100, '#ff7a1a', 3, 0.6);
      shake(6);
    }
    function registerHit(s) {
      const v = s.vol;
      if (v.hit) {
        if (S.fever > 0) S.fever = Math.min(S.feverMax + 4, S.fever + 0.3);
        return;
      }
      v.hit = true;
      S.combo++;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      if (S.fever > 0) {
        S.fever = Math.min(S.feverMax + 4, S.fever + 1.2);
        sfx('combo');
      } else if (S.combo >= 3) {
        startFever();
      } else if (S.combo >= 2) {
        sfx('combo');
        pop('COMBO x' + S.combo, s.x, s.y - 28, '#ffd23f', 16);
      }
    }
    function endShell(s) {
      s.vol.alive--;
      if (s.vol.alive <= 0 && !s.vol.hit) {
        if (S.fever <= 0 && S.combo > 0) pop('MISS', s.x, Math.min(s.y, WATER_Y) - 20, '#9a8cc8', 14);
        if (S.fever <= 0) S.combo = 0;
      }
    }

    /* ---- 점수 / 데미지 ---- */
    function addScore(base, x, y, label, color) {
      const pts = Math.round(base * scoreMult());
      S.score += pts;
      pop((label ? label + ' ' : '') + '+' + pts, x, y, color || '#fff', label ? 17 : 14);
    }
    function rawDamage(e, amount) {
      if (e.dead) return;
      e.hp -= amount;
      if (e.hp <= 0) kill(e);
    }
    function kill(e) {
      e.dead = true; e.deathT = 0; e.hp = 0; e.boomT = 0;
      const val = { ship: 200, fort: 300, flag: 800, kraken: 1500 }[e.type] || 200;
      addScore(val * (1 + Math.floor(S.wave / 4) * 0.2), e.x, e.y - 90, 'DESTROYED!', '#ff2a85');
      giveCoins(e.type === 'kraken' ? 8 : e.type === 'flag' ? 5 : e.type === 'fort' ? 3 : 2);
      S.kills++;
      const big = (e.type === 'kraken' || e.type === 'flag') ? 2.2 : 1.5;
      boom(e.x, e.y - 30, big, '#ff7a1a');
      ring(e.x, e.y - 30, 120 * big, '#ff2a85', 4, 0.8);
      shake(big * 4);
      S.slow = Math.max(S.slow, 0.25);
      sfx('score');
      sfx('hit');
    }
    function aoe(x, y, r, dmg, exclude, burn) {
      for (const e of enemies) {
        if (e.dead || e === exclude) continue;
        const dx = e.x - x, dy = (e.y - 30) - y;
        const d = Math.sqrt(dx * dx + dy * dy);
        const reach = r + e.w * 0.4;
        if (d < reach) {
          const f = 1 - (d / reach) * 0.5;
          e.flash = 0.18;
          rawDamage(e, dmg * f);
          if (burn && !e.dead) e.burn = Math.max(e.burn, 3);
        }
      }
    }
    function armorFactor(e, s) {
      if (e.type !== 'flag') return 1;
      if (s.type === 'laser') return 1;
      if (s.type === 'meteor') return 0.7;
      return 0.35;
    }

    function onShellHit(s, e, p) {
      const mult = S.fever > 0 ? 2 : 1;
      const hx = s.x, hy = s.y;
      registerHit(s);
      e.flash = 0.18;
      shake(2);
      sfx('hit');
      if (p.k === 'keg') {
        if (e.type === 'kraken') {
          rawDamage(e, s.dmg * mult * 3);
          e.stun = 2.4;
          boom(hx, hy, 1.2, '#ffe14d');
          addScore(120, hx, hy - 24, '약점!', '#ffe14d');
          pop('👁 STUN', e.x, e.y - 160, '#ff2a85', 16);
        } else if (e.kegAlive) {
          e.kegAlive = false;
          boom(hx, hy, 2.0, '#ff5a1f');
          ring(hx, hy, 110, '#ffd23f', 5, 0.7);
          rawDamage(e, e.maxHp * 0.5 + s.dmg * mult * 2);
          aoe(hx, hy, 70, 1.6 * mult, e, false);
          addScore(150, hx, hy - 30, '💥 CRITICAL!', '#ffd23f');
          S.slow = Math.max(S.slow, 0.4);
          shake(9);
          sfx('score');
          const keys2 = ['spread', 'laser', 'meteor'];
          const k = keys2[Math.floor(Math.random() * 3)];
          S.ammo[k] = Math.min(AMMO_CAP[k], S.ammo[k] + 1);
          pop('+1 ' + SHELLS[keys2.indexOf(k) + 1].icon, hx, hy - 54, '#7df9ff', 15);
        }
      } else if (p.k === 'sail') {
        rawDamage(e, s.dmg * mult * 0.6);
        e.sailHp -= s.dmg * mult;
        boom(hx, hy, 0.8, '#7df9ff');
        addScore(15, hx, hy - 20, '', '#7df9ff');
        if (e.sailHp <= 0 && !e.sailDown) {
          e.sailDown = true;
          pop(e.type === 'kraken' ? '촉수 절단!' : e.type === 'fort' ? '망루 붕괴!' : '돛 파괴!', hx, hy - 40, '#7df9ff', 17);
          debris(hx, hy, 10, '#c9b8ff');
          if (e.type === 'kraken') e.stun = Math.max(e.stun, 1.5);
        }
      } else {
        const f = armorFactor(e, s);
        rawDamage(e, s.dmg * mult * f);
        if (f < 1) {
          pop('🛡 철갑!', hx, hy - 20, '#ffd23f', 14);
          sparks(hx, hy, 12, '#ffe9a0', 240, 0.4, 200);
        } else {
          boom(hx, hy, 0.9, s.color);
          addScore(10, hx, hy - 18, '', '#fff');
        }
      }
      if (s.type === 'meteor') {
        boom(hx, hy, 1.5, '#ff7a1a');
        aoe(hx, hy, 60, 0.8 * mult, e, true);
        if (!e.dead) e.burn = Math.max(e.burn, 4);
      } else if (s.type === 'laser') {
        ring(hx, hy, 30, '#7df9ff', 3, 0.3);
      }
    }

    function hurtPlayer(n, x, y) {
      S.hp -= n;
      P.hitFlash = 0.3;
      shake(8);
      boom(x, y, 1.2, '#ff2a85');
      pop('-' + Math.round(n), x, y - 30, '#ff6b6b', 20);
      sfx('hit');
      if (S.hp <= 0) { S.hp = 0; gameOver(); }
    }

    /* ---- 적 생성 / AI ---- */
    function makeEnemy(type, slotX, hpMul) {
      const e = {
        type, slotX, x: slotX + 260, y: WATER_Y, t: 0, ph: Math.random() * 6,
        enter: 0, dead: false, deathT: 0, boomT: 0, flash: 0, burn: 0,
        fireT: rand(2.2, 3.6), tele: 0, plan: null, stun: 0, kegAlive: true,
        atk: 0, rot: 0, drift: 12, sailDown: false, w: 88, sailH: 44, sailHp: 2, maxHp: 5, hp: 5
      };
      if (type === 'ship') {
        e.w = 88; e.sailH = 44; e.maxHp = 5 * hpMul; e.sailHp = 2.0;
      } else if (type === 'fort') {
        e.w = 100; e.maxHp = 9 * hpMul; e.sailHp = 2.5; e.drift = 0;
        e.slotX = Math.min(e.slotX, 428);
      } else if (type === 'flag') {
        e.w = 170; e.sailH = 62; e.maxHp = 17 * hpMul; e.sailHp = 3.5; e.drift = 8;
      } else if (type === 'kraken') {
        e.w = 160; e.maxHp = (26 + S.wave * 1.2) * hpMul; e.sailHp = 6; e.drift = 6;
      }
      e.hp = e.maxHp;
      return e;
    }
    function startWave(n) {
      S.wave = n;
      S.waveState = 'fight';
      S.windTimer = 0;
      S.ampBase = 1 + Math.min(n, 14) * 0.07;
      const hpMul = 1 + (n - 1) * 0.09;
      enemies = [];
      if (n % 3 === 0) {
        const kr = (n / 3) % 2 === 1;
        enemies.push(makeEnemy(kr ? 'kraken' : 'flag', kr ? 360 : 335, hpMul));
        S.banner = kr ? '⚠ BOSS : 네온 크라켄' : '⚠ BOSS : 철갑 기함';
        S.bannerSub = 'WAVE ' + n; S.bannerT = 2.6; S.bannerMax = 2.6;
        shake(6);
      } else {
        const count = Math.min(3, 1 + Math.floor(n / 2));
        const slots = count === 1 ? [350] : count === 2 ? [290, 405] : [225, 330, 430];
        for (let i = 0; i < count; i++) {
          const fort = n >= 2 && i === count - 1 && Math.random() < 0.55;
          enemies.push(makeEnemy(fort ? 'fort' : 'ship', slots[i], hpMul));
        }
        S.banner = 'WAVE ' + n; S.bannerSub = '적 함대 접근!'; S.bannerT = 1.8; S.bannerMax = 1.8;
      }
      S.spawned = true;
    }
    function waveClear() {
      if (state !== 'play') return;
      const bonus = 300 * S.wave;
      S.score += bonus;
      S.hp = Math.min(S.maxHp, S.hp + 22);
      S.ammo.spread = Math.min(AMMO_CAP.spread, S.ammo.spread + 2);
      S.ammo.laser = Math.min(AMMO_CAP.laser, S.ammo.laser + 1);
      S.ammo.meteor = Math.min(AMMO_CAP.meteor, S.ammo.meteor + 1);
      giveCoins(1);
      S.banner = 'WAVE ' + S.wave + ' CLEAR!';
      S.bannerSub = '보너스 +' + bonus.toLocaleString() + ' · 수리 +22 · 탄약 보급';
      S.bannerT = 2.4; S.bannerMax = 2.4;
      sfx('score');
      pushBest();
      later(2.6, () => { if (state === 'play') startWave(S.wave + 1); });
    }
    function pushBest() {
      if (S.score > best) best = S.score;
      try { api.setBest(Math.floor(S.score)); } catch (e) { /* 무시 */ }
    }

    function fireInterval(e) {
      const base = Math.max(2.0, 4.4 - S.wave * 0.12);
      const f = e.type === 'fort' ? 1.25 : e.type === 'flag' ? 1.5 : e.type === 'kraken' ? 1.35 : 1;
      return base * f * (e.sailDown && e.type !== 'kraken' ? 1.4 : 1);
    }
    function enemyMuzzle(e) {
      if (e.type === 'fort') return { x: e.x - e.w * 0.5 - 20, y: e.y - 48 };
      if (e.type === 'kraken') return { x: e.x - 40, y: e.y - 110 };
      return { x: e.x - e.w * 0.5 + 6, y: e.y - 24 };
    }
    function launchEnemyShell(sx, sy, tx, ty, ft, ink) {
      const ax = S.wind * 7 * 0.6;
      const vx = (tx - sx) / ft - 0.5 * ax * ft * 0.6;
      const vy = (ty - sy - 0.5 * G * ft * ft) / ft;
      eshells.push({ x: sx, y: sy, vx, vy, r: 6, ink: !!ink, trail: [], age: 0, dead: false });
      sparks(sx, sy, 6, ink ? '#b84dff' : '#ff2a85', 120, 0.3, 80);
      smoke(sx, sy, 2, 6);
    }
    function enemyFire(e) {
      const m = enemyMuzzle(e);
      const acc = Math.max(20, 62 - Math.min(S.wave, 10) * 3);
      const plan = e.plan || { tx: P.x, ty: P.y - 14 };
      if (e.type === 'ship' || e.type === 'fort') {
        launchEnemyShell(m.x, m.y, plan.tx, plan.ty, e.type === 'fort' ? 1.6 : rand(1.2, 1.5), false);
        sfx('tap');
      } else if (e.type === 'flag') {
        for (let i = 0; i < 3; i++) {
          later(i * 0.28, () => {
            if (state !== 'play' || e.dead) return;
            const mm = enemyMuzzle(e);
            launchEnemyShell(mm.x, mm.y, P.x + rand(-acc, acc), P.y - 14, rand(1.2, 1.6), false);
            sfx('tap');
          });
        }
      } else if (e.type === 'kraken') {
        e.atk++;
        if (e.atk % 3 === 0) {
          S.surge = 3.4;
          S.banner = '🌊 해일 발생!'; S.bannerSub = '파도가 거세집니다'; S.bannerT = 1.6; S.bannerMax = 1.6;
          shake(10);
          ring(e.x - 40, e.y, 200, '#7df9ff', 5, 0.9);
          later(0.9, () => { if (state === 'play') hurtPlayer(4 + S.wave * 0.4, P.x + 10, P.y - 10); });
        } else {
          for (let i = 0; i < 3; i++) {
            later(i * 0.3, () => {
              if (state !== 'play' || e.dead) return;
              const mm = enemyMuzzle(e);
              launchEnemyShell(mm.x, mm.y, P.x + rand(-acc, acc) - 8, P.y - 14, rand(1.5, 1.9), true);
              sfx('tap');
            });
          }
        }
      }
      e.plan = null;
    }

    /* ---- 업데이트 ---- */
    function updateEnv(dt) {
      S.windTimer -= dt;
      if (S.windTimer <= 0) {
        S.windTarget = rand(-1, 1) * Math.min(9, 2.5 + S.wave * 0.8);
        S.windTimer = rand(9, 15);
      }
      S.wind += (S.windTarget - S.wind) * Math.min(1, dt * 0.5);
      env.wind = S.wind;
      if (S.surge > 0) S.surge -= dt;
      const ampT = S.ampBase + (S.surge > 0 ? 2.2 : 0);
      S.amp += (ampT - S.amp) * Math.min(1, dt * 2);
      env.amp = S.amp;
      env.cam = Math.sin(T * 0.3) * 6 + S.wind * 0.8;

      S.lightT -= dt;
      if (S.lightT <= 0) {
        S.lightT = rand(4, 10);
        env.flash = 1;
        const pts = [];
        let x = rand(40, W - 40), y = -10;
        while (y < HORIZON) { pts.push({ x, y }); x += rand(-22, 22); y += rand(20, 40); }
        pts.push({ x, y: HORIZON });
        env.bolts.push({ pts, life: 0.28 });
      }
      env.flash = Math.max(0, env.flash - dt * 2.6);
      for (let i = env.bolts.length - 1; i >= 0; i--) {
        env.bolts[i].life -= dt;
        if (env.bolts[i].life <= 0) env.bolts.splice(i, 1);
      }
      for (const k of env.streaks) {
        k.x += (S.wind * 9 + 14) * k.v * dt;
        if (k.x > W + 20) { k.x = -k.l; k.y = Math.random() * HORIZON; }
        if (k.x < -k.l - 20) { k.x = W + 10; k.y = Math.random() * HORIZON; }
      }
      S.shake *= Math.pow(0.002, dt);
      if (S.shake < 0.05) S.shake = 0;
      if (S.bannerT > 0) S.bannerT -= dt;
      if (S.hintT > 0 && state === 'play') S.hintT -= dt;
    }
    function runSched(dt) {
      for (let i = sched.length - 1; i >= 0; i--) {
        sched[i].t -= dt;
        if (sched[i].t <= 0) {
          const fn = sched[i].fn;
          sched.splice(i, 1);
          try { fn(); } catch (e) { /* 무시 */ }
        }
      }
    }
    function updateKeys(dt) {
      if (drag) return;
      if (keys.has('ArrowUp') || keys.has('w') || keys.has('W')) aim.ang -= 0.9 * dt;
      if (keys.has('ArrowDown') || keys.has('s') || keys.has('S')) aim.ang += 0.9 * dt;
      if (keys.has('ArrowRight') || keys.has('d') || keys.has('D')) aim.pow += 0.6 * dt;
      if (keys.has('ArrowLeft') || keys.has('a') || keys.has('A')) aim.pow -= 0.6 * dt;
      aim.ang = clamp(aim.ang, -1.45, -0.04);
      aim.pow = clamp(aim.pow, 0.12, 1);
    }
    function updatePlayer(dt) {
      P.x = 85 + Math.sin(T * 0.55) * 20;
      P.y = WATER_Y + waveH(P.x, T, S.amp) - 2;
      P.tilt = waveSlope(P.x, T, S.amp) * 1.1;
      P.recoil = Math.max(0, P.recoil - dt * 40);
      P.hitFlash = Math.max(0, P.hitFlash - dt);
      if (S.reload > 0) S.reload -= dt;
      if (S.fever > 0) {
        S.fever -= dt;
        if (S.fever <= 0) {
          S.fever = 0; S.combo = 0;
          pop('FEVER 종료', P.x + 40, P.y - 90, '#ffd23f', 15);
        }
      }
      P.spray -= dt;
      if (P.spray <= 0) {
        P.spray = rand(0.12, 0.3);
        spray(P.x + 44, surfaceY(P.x + 44), 2, 110);
      }
    }
    function updateEnemies(dt) {
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.t += dt;
        e.flash = Math.max(0, e.flash - dt);
        if (e.dead) {
          e.deathT += dt;
          e.boomT -= dt;
          if (e.boomT <= 0 && e.deathT < 1.2) {
            e.boomT = 0.18;
            const bx = e.x + rand(-e.w * 0.4, e.w * 0.4), by = e.y - rand(10, e.type === 'kraken' ? 120 : 50);
            boom(bx, by, 0.9, Math.random() < 0.5 ? '#ff7a1a' : '#ff2a85');
          }
          if (e.type === 'fort') {
            e.y += dt * 22;
          } else if (e.type === 'kraken') {
            e.y += e.deathT * e.deathT * 55 * dt * 8;
          } else {
            e.y += e.deathT * 38 * dt;
            e.rot += dt * 0.35;
          }
          smoke(e.x + rand(-20, 20), e.y - 30, 1, 10);
          const lim = e.type === 'kraken' ? 3.4 : 2.4;
          if (e.deathT > lim) enemies.splice(i, 1);
          continue;
        }
        if (e.enter < 1) e.enter = Math.min(1, e.enter + dt / 1.7);
        const ease = easeOut(e.enter);
        const dr = e.sailDown ? e.drift * 0.4 : e.drift;
        e.x = e.slotX + (1 - ease) * 260 + Math.sin(e.t * 0.5 + e.ph) * dr;
        if (e.type === 'ship' || e.type === 'flag') {
          e.y = WATER_Y + waveH(e.x, T, S.amp) - 2;
          e.rot = waveSlope(e.x, T, S.amp) * 1.05;
        } else if (e.type === 'fort') {
          e.y = WATER_Y - 6;
        } else {
          e.y = WATER_Y + (1 - ease) * 190 + Math.sin(T * 1.2) * 4;
        }
        if (e.burn > 0) {
          e.burn -= dt;
          rawDamage(e, 0.5 * dt);
          if (Math.random() < dt * 22) flames(e.x + rand(-e.w * 0.3, e.w * 0.3), e.y - rand(10, 40), 1, 40);
          if (e.dead) continue;
        }
        if (e.hp / e.maxHp < 0.4 && Math.random() < dt * 5) smoke(e.x + rand(-e.w * 0.3, e.w * 0.3), e.y - 34, 1, 8);
        if (e.stun > 0) e.stun -= dt;
        if (state === 'play' && e.enter >= 1 && e.stun <= 0) {
          if (e.tele > 0) {
            e.tele -= dt;
            if (e.tele <= 0) { enemyFire(e); e.fireT = fireInterval(e); }
          } else {
            e.fireT -= dt;
            if (e.fireT <= 0) {
              e.tele = e.type === 'kraken' && (e.atk + 1) % 3 === 0 ? 1.0 : 0.75;
              const acc = Math.max(20, 62 - Math.min(S.wave, 10) * 3);
              e.plan = { tx: P.x + rand(-acc, acc), ty: P.y - 14 };
            }
          }
        }
      }
    }
    function collideShell(s) {
      for (const e of enemies) {
        if (e.dead || e.enter < 0.55 || s.hitSet.has(e)) continue;
        const list = getParts(e);
        for (const p of list) {
          if (partHit(p, s.x, s.y, s.r)) {
            onShellHit(s, e, p);
            if (!s.pierce) { s.dead = true; return; }
            s.hitSet.add(e);
            break;
          }
        }
      }
      // 적 포탄 요격
      for (const q of eshells) {
        if (q.dead) continue;
        const dx = q.x - s.x, dy = q.y - s.y;
        if (dx * dx + dy * dy < 17 * 17) {
          q.dead = true;
          boom(q.x, q.y, 0.9, '#7df9ff');
          registerHit(s);
          addScore(25, q.x, q.y - 20, 'INTERCEPT!', '#7df9ff');
          sfx('combo');
          if (!s.pierce) { s.dead = true; return; }
        }
      }
    }
    function updateShells(dt) {
      for (let i = shells.length - 1; i >= 0; i--) {
        const s = shells[i];
        const spd = Math.hypot(s.vx, s.vy);
        const n = Math.max(1, Math.ceil(spd * dt / 5));
        const h = dt / n;
        for (let k = 0; k < n && !s.dead; k++) {
          s.vx += S.wind * 7 * s.windK * h;
          s.vy += G * s.grav * h;
          s.x += s.vx * h; s.y += s.vy * h;
          collideShell(s);
          if (!s.dead && s.vy > 0 && s.y > surfaceY(s.x)) {
            s.dead = true;
            splash(s.x, s.type === 'meteor');
            if (s.type === 'meteor') {
              smoke(s.x, s.y, 6, 12);
              aoe(s.x, s.y, 40, 0.4, null, true);
            }
            sfx('hit');
          }
        }
        s.age += dt;
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > (s.pierce ? 22 : 14)) s.trail.shift();
        if (Math.random() < 0.9) {
          if (s.type === 'meteor') flames(s.x, s.y, 1, 30);
          else addPart({ t: 's', x: s.x, y: s.y, vx: rand(-20, 20), vy: rand(-20, 20), g: 0, life: 0.3, max: 0.3, size: 2, color: s.color });
        }
        if (!s.dead && (s.x > W + 60 || s.x < -60 || s.y > H + 40 || s.age > 6 || s.y < -400)) s.dead = true;
        if (s.dead) { endShell(s); shells.splice(i, 1); }
      }
    }
    function updateEShells(dt) {
      for (let i = eshells.length - 1; i >= 0; i--) {
        const q = eshells[i];
        const spd = Math.hypot(q.vx, q.vy);
        const n = Math.max(1, Math.ceil(spd * dt / 6));
        const h = dt / n;
        for (let k = 0; k < n && !q.dead; k++) {
          q.vx += S.wind * 7 * 0.6 * h;
          q.vy += G * h;
          q.x += q.vx * h; q.y += q.vy * h;
          if (state === 'play' && q.x > P.x - 52 && q.x < P.x + 52 && q.y > P.y - 38 && q.y < P.y + 12) {
            q.dead = true;
            hurtPlayer((q.ink ? 6 : 8) + S.wave * 0.6, q.x, q.y);
            break;
          }
          if (q.vy > 0 && q.y > surfaceY(q.x)) {
            q.dead = true;
            splash(q.x, false);
          }
        }
        q.age += dt;
        q.trail.push({ x: q.x, y: q.y });
        if (q.trail.length > 12) q.trail.shift();
        if (q.x < -60 || q.x > W + 80 || q.y > H + 20 || q.age > 6) q.dead = true;
        if (q.dead) eshells.splice(i, 1);
      }
    }
    function updateFx(dt) {
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vy += p.g * dt;
        if (p.t === 'k') { p.size += dt * 14; p.vx *= 0.99; }
        if (p.t === 'w' && p.vy > 0 && p.y > surfaceY(p.x) + 2) parts.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].t -= dt;
        if (rings[i].t <= 0) rings.splice(i, 1);
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        p.life -= dt; p.y += p.vy * dt; p.vy *= 0.96;
        if (p.life <= 0) pops.splice(i, 1);
      }
    }
    function waveLogic() {
      if (S.waveState === 'fight' && S.spawned && enemies.every(e => e.dead)) {
        S.waveState = 'clear';
        later(1.0, waveClear);
      }
    }

    function step(realDt) {
      T += realDt;
      let dt = realDt;
      if (S.slow > 0) { S.slow -= realDt; dt *= 0.3; }
      updateEnv(dt);
      runSched(dt);
      updatePlayer(dt);
      if (state === 'play') updateKeys(realDt);
      updateEnemies(dt);
      updateShells(dt);
      updateEShells(dt);
      updateFx(dt);
      if (state === 'play') waveLogic();
    }

    /* ---- 게임 흐름 ---- */
    function startGame() {
      S = newState();
      S.ampBase = 1.07; S.amp = 1.07;
      enemies = []; shells = []; eshells = []; parts = []; rings = []; pops = []; sched = [];
      aim.ang = -0.78; aim.pow = 0.62;
      drag = null; played = false;
      startCard.hidden = true; overCard.hidden = true;
      state = 'play';
      S.banner = 'GET READY'; S.bannerSub = '드래그로 조준 → 놓으면 발사'; S.bannerT = 1.4; S.bannerMax = 1.4;
      later(1.2, () => { if (state === 'play') startWave(1); });
      try { cv.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    }
    function gameOver() {
      if (state !== 'play') return;
      state = 'over';
      drag = null;
      sfx('over');
      const bonus = Math.min(Math.floor(S.score / 1500), 6);
      giveCoins(bonus);
      pushBest();
      boom(P.x, P.y - 20, 2.4, '#ff2a85');
      shake(12);
      const q = k => overCard.querySelector('[data-k="' + k + '"]');
      q('score').textContent = Math.floor(S.score).toLocaleString();
      q('best').textContent = Math.floor(Math.max(best, S.score)).toLocaleString();
      q('wave').textContent = S.wave;
      q('combo').textContent = S.maxCombo;
      q('kills').textContent = S.kills;
      q('coins').textContent = S.coinsGiven;
      later(1.1, () => { if (!destroyed) overCard.hidden = false; });
    }

    /* ---- 그리기 : 엔티티 ---- */
    function drawFort(e) {
      const x = e.x, y = e.y, w = e.w;
      const col = e.flash > 0 ? '#fff' : '#ff2a85';
      ctx.save();
      // 바위
      ctx.beginPath();
      ctx.moveTo(x - w / 2 - 34, y + 70);
      ctx.lineTo(x - w / 2 - 12, y + 14);
      ctx.lineTo(x - w / 2 + 6, y + 8);
      ctx.lineTo(x + w / 2 - 2, y + 8);
      ctx.lineTo(x + w / 2 + 30, y + 70);
      ctx.closePath();
      ctx.fillStyle = '#0c0626'; ctx.fill();
      neonStroke(ctx, 'rgba(0,245,212,0.55)', 1.5);
      // 성벽
      const g = ctx.createLinearGradient(0, y - 64, 0, y + 10);
      g.addColorStop(0, '#2a1a5c'); g.addColorStop(1, '#0d0726');
      ctx.fillStyle = g;
      ctx.fillRect(x - w / 2, y - 64, w, 72);
      ctx.beginPath(); ctx.rect(x - w / 2, y - 64, w, 72);
      neonStroke(ctx, col, 2);
      // 총안
      for (let i = 0; i < 6; i++) {
        const bx = x - w / 2 + 4 + i * (w - 8) / 6;
        ctx.fillStyle = '#2a1a5c'; ctx.fillRect(bx, y - 72, (w - 8) / 6 - 4, 8);
        ctx.beginPath(); ctx.rect(bx, y - 72, (w - 8) / 6 - 4, 8);
        neonStroke(ctx, col, 1.2, 0.8);
      }
      // 창문
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = 'rgba(255,210,63,' + (0.5 + 0.4 * Math.sin(T * 3 + i)) + ')';
        ctx.fillRect(x - w * 0.38 + i * 22 + (i > 0 ? 18 : 0), y - 30, 6, 9);
      }
      // 망루
      if (e.sailHp > 0) {
        ctx.fillStyle = '#231250';
        ctx.fillRect(x + w * 0.15, y - 110, 34, 48);
        ctx.beginPath(); ctx.rect(x + w * 0.15, y - 110, 34, 48);
        neonStroke(ctx, '#7df9ff', 1.8);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.15 - 4, y - 110); ctx.lineTo(x + w * 0.15 + 17, y - 128); ctx.lineTo(x + w * 0.15 + 38, y - 110);
        ctx.closePath(); ctx.fillStyle = '#12082e'; ctx.fill();
        neonStroke(ctx, col, 1.6);
        ctx.fillStyle = 'rgba(255,210,63,0.8)';
        ctx.fillRect(x + w * 0.15 + 12, y - 98, 10, 12);
        ctx.beginPath();
        ctx.moveTo(x + w * 0.15 + 17, y - 128); ctx.lineTo(x + w * 0.15 + 17, y - 142);
        ctx.lineTo(x + w * 0.15 + 29 + Math.sin(T * 6) * 2, y - 138); ctx.lineTo(x + w * 0.15 + 17, y - 134);
        ctx.fillStyle = col; ctx.fill();
      } else {
        ctx.fillStyle = '#1a0e3d';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.15, y - 64); ctx.lineTo(x + w * 0.15 + 6, y - 82); ctx.lineTo(x + w * 0.15 + 16, y - 72);
        ctx.lineTo(x + w * 0.15 + 26, y - 84); ctx.lineTo(x + w * 0.15 + 34, y - 64);
        ctx.closePath(); ctx.fill();
        neonStroke(ctx, '#7a5cff', 1.2, 0.7);
      }
      // 화약고
      if (e.kegAlive) {
        const pulse = 0.55 + 0.45 * Math.sin(T * 6);
        const kx = x - w * 0.18 - 10;
        ctx.fillStyle = '#2b0d12'; ctx.fillRect(kx, y - 52, 20, 26);
        ctx.beginPath(); ctx.rect(kx, y - 52, 20, 26);
        neonStroke(ctx, '#ff5a1f', 2, 0.5 + pulse * 0.5);
        ctx.font = '800 8px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(255,170,80,' + pulse + ')';
        ctx.fillText('TNT', kx + 10, y - 39);
      } else {
        ctx.fillStyle = '#05020c'; ctx.fillRect(x - w * 0.18 - 10, y - 52, 20, 26);
      }
      // 대포
      ctx.save();
      ctx.translate(x - w / 2 + 2, y - 44);
      ctx.rotate(Math.PI + 0.35);
      ctx.beginPath(); rr(ctx, -2, -4, 30, 8, 3);
      ctx.fillStyle = '#150c36'; ctx.fill();
      neonStroke(ctx, col, 1.8);
      ctx.restore();
      ctx.restore();
    }

    function drawKraken(e) {
      const x = e.x, y = e.y;
      const col = e.flash > 0 ? '#ffffff' : '#c46bff';
      ctx.save();
      // 촉수
      for (let i = 0; i < 2; i++) {
        const pts = tentPts(e, i);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (let j = 0; j < pts.length - 1; j++) {
          const u = j / (pts.length - 1);
          ctx.beginPath();
          ctx.moveTo(pts[j].x, pts[j].y); ctx.lineTo(pts[j + 1].x, pts[j + 1].y);
          ctx.strokeStyle = col; ctx.globalAlpha = 0.35;
          ctx.lineWidth = (24 * (1 - u) + 10); ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = '#2a0b55';
          ctx.lineWidth = (22 * (1 - u) + 7); ctx.stroke();
        }
        for (let j = 1; j < pts.length; j++) {
          ctx.beginPath(); ctx.arc(pts[j].x, pts[j].y, 3 - j * 0.25 + 1, 0, TAU);
          ctx.fillStyle = 'rgba(255,42,133,' + (0.5 + 0.4 * Math.sin(T * 4 + j)) + ')';
          ctx.fill();
        }
      }
      // 머리
      ctx.translate(x, y - 78);
      const hg = ctx.createRadialGradient(-10, -20, 8, 0, 0, 70);
      hg.addColorStop(0, '#5b1c99'); hg.addColorStop(1, '#14052e');
      ctx.beginPath();
      ctx.moveTo(-58, 34);
      ctx.bezierCurveTo(-72, -20, -48, -80, 0, -84);
      ctx.bezierCurveTo(48, -80, 72, -20, 58, 34);
      ctx.bezierCurveTo(30, 52, -30, 52, -58, 34);
      ctx.closePath();
      ctx.fillStyle = hg; ctx.fill();
      neonStroke(ctx, col, 3);
      // 발광 반점
      for (let i = 0; i < 9; i++) {
        const a = i * 1.7, rx = Math.cos(a) * (14 + (i % 3) * 14), ry = -30 + Math.sin(a * 1.3) * 30;
        ctx.beginPath(); ctx.arc(rx, ry + 10, 2.4 + (i % 2), 0, TAU);
        ctx.fillStyle = 'rgba(0,245,212,' + (0.35 + 0.4 * Math.sin(T * 3 + i)) + ')'; ctx.fill();
      }
      // 등 가시
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 16 - 6, -78 + Math.abs(i) * 6); ctx.lineTo(i * 16, -98 + Math.abs(i) * 10); ctx.lineTo(i * 16 + 6, -78 + Math.abs(i) * 6);
        ctx.fillStyle = '#2a0b55'; ctx.fill();
        neonStroke(ctx, '#ff2a85', 1.4, 0.8);
      }
      // 눈 (약점)
      ctx.beginPath(); ctx.arc(-20, -6, 20, 0, TAU);
      const eg = ctx.createRadialGradient(-20, -6, 2, -20, -6, 20);
      eg.addColorStop(0, e.stun > 0 ? '#664' : '#fff7a0'); eg.addColorStop(0.6, e.stun > 0 ? '#443' : '#ffb000'); eg.addColorStop(1, '#ff2a85');
      ctx.fillStyle = eg; ctx.fill();
      neonStroke(ctx, '#ffd23f', 2.2, 0.5 + 0.5 * Math.abs(Math.sin(T * 5)));
      if (e.stun > 0) {
        ctx.beginPath();
        ctx.moveTo(-30, -16); ctx.lineTo(-10, 4); ctx.moveTo(-10, -16); ctx.lineTo(-30, 4);
        ctx.strokeStyle = '#ff2a85'; ctx.lineWidth = 3; ctx.stroke();
      } else {
        ctx.beginPath(); ctx.ellipse(-20 + Math.sin(T) * 3, -6, 3.5, 13, 0, 0, TAU);
        ctx.fillStyle = '#12020a'; ctx.fill();
      }
      // 입
      ctx.beginPath();
      ctx.moveTo(-20, 28); ctx.quadraticCurveTo(10, 40 + Math.sin(T * 3) * 2, 36, 26);
      ctx.strokeStyle = '#ff2a85'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.restore();
    }

    function drawEnemy(e) {
      let alpha = 1;
      if (e.dead) alpha = clamp(1 - Math.max(0, e.deathT - (e.type === 'kraken' ? 2.2 : 1.4)) / 1.0, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (e.type === 'fort') drawFort(e);
      else if (e.type === 'kraken') drawKraken(e);
      else {
        const flag = e.type === 'flag';
        drawShip(ctx, {
          x: e.x, y: e.y, rot: e.rot, w: e.w, flip: true,
          color: flag ? '#ff9a1f' : '#ff2a85', sailH: e.sailH, sailUp: e.sailHp > 0,
          keg: e.kegAlive, wind: S.wind, t: T + e.ph, flash: e.flash, twin: flag, armor: flag,
          sailFill: flag ? 'rgba(255,154,31,0.16)' : 'rgba(255,42,133,0.16)',
          cannonAng: -0.3 + (e.tele > 0 ? -0.1 : 0)
        });
      }
      ctx.restore();
      if (e.dead) return;
      // 불길 표시
      if (e.burn > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,122,26,0.25)';
        ctx.beginPath(); ctx.arc(e.x, e.y - 30, 34 + Math.sin(T * 12) * 3, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // HP 바 (보스는 HUD에 표시)
      if (e.type === 'ship' || e.type === 'fort') {
        const bw = 56, bx = e.x - bw / 2, by = e.y - (e.type === 'fort' ? 150 : e.sailH + 38);
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, bx - 1, by - 1, bw + 2, 7, 3); ctx.fill();
        ctx.fillStyle = '#ff2a85'; rr(ctx, bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), 5, 2); ctx.fill();
      }
      // 사격 예고 마커
      if (e.tele > 0) {
        const blink = Math.sin(T * 30) > 0 ? 1 : 0.4;
        const m = enemyMuzzle(e);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const rg = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 22);
        rg.addColorStop(0, 'rgba(255,60,60,' + 0.8 * blink + ')'); rg.addColorStop(1, 'rgba(255,60,60,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(m.x, m.y, 22, 0, TAU); ctx.fill();
        ctx.restore();
        txt(ctx, '!', m.x, m.y - 28, 22, '#ff4d4d', 'center', 900, '#000');
        if (e.plan && e.type !== 'kraken') {
          const py = surfaceY(e.plan.tx);
          ctx.save(); ctx.globalAlpha = 0.6 * blink;
          ctx.beginPath(); ctx.ellipse(e.plan.tx, py + 2, 24, 7, 0, 0, TAU);
          neonStroke(ctx, '#ff4d4d', 1.8);
          ctx.restore();
        }
      }
    }

    function drawPlayer() {
      const flash = P.hitFlash > 0 && Math.sin(T * 50) > 0;
      drawShip(ctx, {
        x: P.x, y: P.y, rot: P.tilt, w: 96, color: flash ? '#ff4d4d' : (S.fever > 0 ? '#ffd23f' : '#00f5d4'),
        sailH: 48, keg: true, wind: S.wind, t: T, cannonAng: aim.ang, recoil: P.recoil,
        sailFill: S.fever > 0 ? 'rgba(255,210,63,0.2)' : 'rgba(0,245,212,0.16)'
      });
    }

    function drawShells() {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of shells) {
        const L = s.trail.length;
        if (L > 1) {
          for (let i = 1; i < L; i++) {
            const u = i / L;
            ctx.beginPath();
            ctx.moveTo(s.trail[i - 1].x, s.trail[i - 1].y); ctx.lineTo(s.trail[i].x, s.trail[i].y);
            ctx.strokeStyle = s.color; ctx.globalAlpha = u * (s.pierce ? 0.9 : 0.6);
            ctx.lineWidth = (s.pierce ? 3 : 2) + u * (s.type === 'meteor' ? 8 : 4);
            ctx.lineCap = 'round'; ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
        const rad = s.r + (s.golden ? 6 : 4);
        const rg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, rad * 2);
        rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.35, s.color); rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(s.x, s.y, rad * 2, 0, TAU); ctx.fill();
      }
      for (const q of eshells) {
        const L = q.trail.length;
        for (let i = 1; i < L; i++) {
          const u = i / L;
          ctx.beginPath();
          ctx.moveTo(q.trail[i - 1].x, q.trail[i - 1].y); ctx.lineTo(q.trail[i].x, q.trail[i].y);
          ctx.strokeStyle = q.ink ? '#b84dff' : '#ff2a85'; ctx.globalAlpha = u * 0.6;
          ctx.lineWidth = 1 + u * 4; ctx.stroke();
        }
        ctx.globalAlpha = 1;
        const rg = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 14);
        rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.4, q.ink ? '#b84dff' : '#ff4d6d'); rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(q.x, q.y, 14, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawParticles() {
      // 연기 (일반 합성)
      for (const p of parts) {
        if (p.t !== 'k') continue;
        const a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of parts) {
        if (p.t === 'k') continue;
        const a = clamp(p.life / p.max, 0, 1);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        if (p.t === 'f') {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 0.5, 0, TAU); ctx.fill();
        } else if (p.t === 'd') {
          ctx.fillRect(p.x, p.y, p.size, p.size);
        } else {
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, TAU); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      for (const r of rings) {
        const u = 1 - r.t / r.life;
        ctx.globalAlpha = 1 - u;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.max * easeOut(u), 0, TAU);
        ctx.strokeStyle = r.color; ctx.lineWidth = r.w * (1 - u * 0.6); ctx.stroke();
      }
      ctx.restore();
    }

    function drawPops() {
      for (const p of pops) {
        const a = clamp(p.life / p.max * 1.6, 0, 1);
        ctx.globalAlpha = a;
        const sc = p.life > p.max - 0.15 ? 1 + (p.life - (p.max - 0.15)) * 3 : 1;
        txt(ctx, p.text, p.x, p.y, p.size * sc, p.color, 'center', 900, 'rgba(0,0,20,0.85)');
      }
      ctx.globalAlpha = 1;
    }

    function drawAim() {
      if (state !== 'play') return;
      const type = SHELLS[S.sel];
      const path = predictPath();
      const active = !!drag;
      const col = S.fever > 0 ? '#ffd23f' : type.color;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < path.pts.length; i++) {
        const u = i / Math.max(1, path.pts.length);
        ctx.globalAlpha = (active ? 0.95 : 0.4) * (1 - u * 0.65);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(path.pts[i].x, path.pts[i].y, 3 - u * 1.4, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = active ? 1 : 0.5;
      if (path.end !== 'none') {
        const pulse = 1 + Math.sin(T * 9) * 0.12;
        ctx.beginPath(); ctx.arc(path.ex, path.ey, 11 * pulse, 0, TAU);
        ctx.strokeStyle = path.end === 'hit' ? '#ff4d6d' : '#7df9ff'; ctx.lineWidth = 2; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(path.ex - 15, path.ey); ctx.lineTo(path.ex + 15, path.ey);
        ctx.moveTo(path.ex, path.ey - 15); ctx.lineTo(path.ex, path.ey + 15);
        ctx.lineWidth = 1.2; ctx.stroke();
      }
      ctx.restore();

      if (drag) {
        ctx.save();
        ctx.beginPath(); ctx.moveTo(drag.sx, drag.sy); ctx.lineTo(drag.cx, drag.cy);
        ctx.setLineDash([6, 6]);
        neonStroke(ctx, '#ffffff', 1.5, 0.6);
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(drag.sx, drag.sy, 12, 0, TAU);
        neonStroke(ctx, col, 2, 0.9);
        ctx.beginPath(); ctx.arc(drag.sx, drag.sy, 34, -Math.PI / 2, -Math.PI / 2 + TAU * aim.pow);
        neonStroke(ctx, col, 3.5, 0.95);
        ctx.beginPath(); ctx.arc(drag.cx, drag.cy, 8, 0, TAU);
        ctx.fillStyle = col; ctx.globalAlpha = 0.8; ctx.fill();
        ctx.restore();
        const deg = Math.round(-aim.ang * 180 / Math.PI);
        txt(ctx, deg + '°  ' + Math.round(aim.pow * 100) + '%', drag.sx, drag.sy - 52, 15, '#fff', 'center', 800, 'rgba(0,0,20,0.8)');
      }
    }

    /* ---- 그리기 : HUD ---- */
    function drawHUD() {
      // 상단 바
      const tg = ctx.createLinearGradient(0, 0, 0, 96);
      tg.addColorStop(0, 'rgba(4,1,13,0.85)'); tg.addColorStop(1, 'rgba(4,1,13,0)');
      ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 96);

      txt(ctx, 'SCORE', 14, 14, 10, '#9be9dd', 'left', 700);
      txt(ctx, Math.floor(S.score).toLocaleString(), 14, 34, 24, '#fff', 'left', 900, 'rgba(0,0,20,0.7)');
      txt(ctx, 'WAVE ' + Math.max(1, S.wave), W / 2, 22, 18, S.wave % 3 === 0 && S.wave > 0 ? '#ff7a1a' : '#00f5d4', 'center', 900, 'rgba(0,0,20,0.7)');
      txt(ctx, 'BEST ' + Math.floor(Math.max(best, S.score)).toLocaleString(), W / 2, 42, 11, '#c9b8ff', 'center', 700);

      // 바람 인디케이터
      const wx = W - 74, wy = 24;
      txt(ctx, 'WIND', wx + 20, 12, 10, '#9be9dd', 'center', 700);
      const dir = S.wind >= 0 ? 1 : -1;
      const len = 8 + Math.abs(S.wind) / 9 * 26;
      ctx.save();
      ctx.translate(wx + 20, wy + 10);
      ctx.beginPath();
      ctx.moveTo(-dir * len, 0); ctx.lineTo(dir * len, 0);
      ctx.lineTo(dir * (len - 7), -5); ctx.moveTo(dir * len, 0); ctx.lineTo(dir * (len - 7), 5);
      neonStroke(ctx, '#7df9ff', 2.2);
      const ph = (T * 40 * dir) % 24;
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#7df9ff';
        ctx.fillRect(((i * 24 + ph + 36) % 48) - 24, 10, 8, 1.5);
      }
      ctx.restore();
      txt(ctx, Math.abs(S.wind).toFixed(1) + ' m/s', wx + 20, wy + 34, 11, '#fff', 'center', 800);

      // HP 바
      txt(ctx, '❤', 16, 62, 13, '#ff4d6d', 'center', 700);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, 28, 56, 156, 12, 6); ctx.fill();
      const hpR = clamp(S.hp / S.maxHp, 0, 1);
      const hg = ctx.createLinearGradient(28, 0, 184, 0);
      hg.addColorStop(0, '#ff2a85'); hg.addColorStop(1, hpR > 0.4 ? '#00f5d4' : '#ff7a1a');
      ctx.fillStyle = hg; rr(ctx, 29, 57, Math.max(2, 154 * hpR), 10, 5); ctx.fill();
      ctx.beginPath(); rr(ctx, 28, 56, 156, 12, 6);
      neonStroke(ctx, 'rgba(255,255,255,0.5)', 1);

      // 콤보 점 / 피버 게이지
      if (S.fever > 0) {
        const fr = clamp(S.fever / S.feverMax, 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, 196, 56, 126, 12, 6); ctx.fill();
        ctx.fillStyle = '#ffd23f'; rr(ctx, 197, 57, Math.max(2, 124 * fr), 10, 5); ctx.fill();
        txt(ctx, '🔥 FEVER x2', 259, 62, 10, '#06031a', 'center', 900);
      } else {
        txt(ctx, 'COMBO', 198, 62, 10, '#9be9dd', 'left', 700);
        for (let i = 0; i < 3; i++) {
          ctx.beginPath(); ctx.arc(252 + i * 22, 62, 7, 0, TAU);
          if (i < S.combo) { ctx.fillStyle = '#ffd23f'; ctx.fill(); }
          neonStroke(ctx, i < S.combo ? '#ffd23f' : '#7a5cff', 1.5, 0.9);
        }
      }

      // 보스 HP
      const boss = enemies.find(e => (e.type === 'kraken' || e.type === 'flag') && !e.dead);
      if (boss) {
        const bw = 300, bx = (W - bw) / 2, by = 82;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, bx - 2, by - 2, bw + 4, 14, 7); ctx.fill();
        const bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        bg.addColorStop(0, '#ff7a1a'); bg.addColorStop(1, '#ff2a85');
        ctx.fillStyle = bg; rr(ctx, bx, by, Math.max(3, bw * clamp(boss.hp / boss.maxHp, 0, 1)), 10, 5); ctx.fill();
        ctx.beginPath(); rr(ctx, bx - 2, by - 2, bw + 4, 14, 7);
        neonStroke(ctx, '#ffd23f', 1.2, 0.9);
        txt(ctx, boss.type === 'kraken' ? '🐙 NEON KRAKEN' : '⚓ IRON FLAGSHIP', W / 2, by + 24, 11, '#ffd23f', 'center', 800, 'rgba(0,0,20,0.8)');
      }

      // 하단 : 장전 게이지 + 포탄 선택
      if (state === 'play') {
        const rw = 220, rx = (W - rw) / 2, ry = 746;
        const rp = S.reload > 0 ? 1 - S.reload / (S.reloadMax || 1) : 1;
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, rx, ry, rw, 8, 4); ctx.fill();
        ctx.fillStyle = rp >= 1 ? (S.fever > 0 ? '#ffd23f' : '#00f5d4') : '#ff7a1a';
        rr(ctx, rx, ry, Math.max(2, rw * rp), 8, 4); ctx.fill();
        txt(ctx, rp >= 1 ? 'READY' : 'RELOADING...', W / 2, ry - 10, 10, rp >= 1 ? '#9be9dd' : '#ffb27a', 'center', 800);
        if (S.hintT > 0 && S.wave <= 1) {
          ctx.globalAlpha = clamp(S.hintT / 2, 0, 1) * (0.6 + 0.4 * Math.sin(T * 5));
          txt(ctx, '👆 화면을 드래그했다가 놓으면 발사!', W / 2, 700, 15, '#fff', 'center', 800, 'rgba(0,0,20,0.85)');
          ctx.globalAlpha = 1;
        }
      }
      const bx0 = (W - (4 * BTN_W + 3 * BTN_GAP)) / 2;
      for (let i = 0; i < SHELLS.length; i++) {
        const t = SHELLS[i];
        const x = bx0 + i * (BTN_W + BTN_GAP), y = BTN_Y;
        const am = S.ammo[t.id];
        const empty = am <= 0;
        const sel = S.sel === i;
        ctx.globalAlpha = empty ? 0.4 : 1;
        ctx.fillStyle = sel ? 'rgba(20,12,60,0.95)' : 'rgba(8,4,28,0.82)';
        rr(ctx, x, y, BTN_W, BTN_H, 12); ctx.fill();
        rr(ctx, x, y, BTN_W, BTN_H, 12);
        neonStroke(ctx, sel ? (S.fever > 0 ? '#ffd23f' : t.color) : 'rgba(150,130,220,0.5)', sel ? 2.4 : 1.2);
        txt(ctx, t.icon, x + 24, y + 26, 24, '#fff', 'center', 700);
        txt(ctx, am === Infinity ? '∞' : 'x' + am, x + BTN_W - 12, y + 20, 15, sel ? t.color : '#d9ccff', 'right', 900);
        txt(ctx, t.name, x + BTN_W / 2, y + 47, 11, '#fff', 'center', 800);
        txt(ctx, t.key, x + 9, y + 9, 9, '#8f7fc0', 'left', 700);
        ctx.globalAlpha = 1;
      }
    }

    function drawFeverGlow() {
      const a = 0.5 + 0.25 * Math.sin(T * 9);
      const th = 44;
      const mk = (x0, y0, x1, y1, rx, ry, rw, rh) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, 'rgba(255,190,40,' + a + ')');
        g.addColorStop(0.5, 'rgba(255,60,120,' + a * 0.35 + ')');
        g.addColorStop(1, 'rgba(255,120,0,0)');
        ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
      };
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      mk(0, 0, 0, th, 0, 0, W, th);
      mk(0, H, 0, H - th, 0, H - th, W, th);
      mk(0, 0, th, 0, 0, 0, th, H);
      mk(W, 0, W - th, 0, W - th, 0, th, H);
      ctx.restore();
      ctx.beginPath(); rr(ctx, 3, 3, W - 6, H - 6, 18);
      neonStroke(ctx, '#ffd23f', 3, 0.55 + 0.35 * Math.sin(T * 9));
    }

    function drawBanner() {
      if (S.bannerT <= 0) return;
      const u = 1 - S.bannerT / S.bannerMax;
      const a = u < 0.12 ? u / 0.12 : u > 0.8 ? (1 - u) / 0.2 : 1;
      const sc = 1 + (1 - clamp(u / 0.15, 0, 1)) * 0.5;
      ctx.save();
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.translate(W / 2, 330);
      ctx.scale(sc, sc);
      txt(ctx, S.banner, 0, 0, 36, '#ffffff', 'center', 900, '#ff2a85');
      txt(ctx, S.bannerSub, 0, 38, 15, '#9be9dd', 'center', 800, 'rgba(0,0,20,0.85)');
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      if (S.shake > 0) ctx.translate((Math.random() - 0.5) * S.shake * 2, (Math.random() - 0.5) * S.shake * 2);

      drawBackground(ctx, T, env);
      for (const e of enemies) drawEnemy(e);
      drawPlayer();
      drawShells();
      drawParticles();
      drawFrontWaves(ctx, T, S.amp);
      drawAim();
      drawPops();
      ctx.restore();

      if (S.hp < 30 && state === 'play') {
        const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
        g.addColorStop(0, 'rgba(255,0,60,0)'); g.addColorStop(1, 'rgba(255,0,60,' + (0.25 + 0.15 * Math.sin(T * 8)) + ')');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
      drawHUD();
      if (S.fever > 0) drawFeverGlow();
      drawBanner();
      if (paused() && state === 'play') {
        ctx.fillStyle = 'rgba(4,1,13,0.7)'; ctx.fillRect(0, 0, W, H);
        txt(ctx, '⏸ 일시정지', W / 2, H / 2 - 10, 34, '#fff', 'center', 900, '#00f5d4');
        txt(ctx, 'P 키 또는 포털 버튼으로 계속', W / 2, H / 2 + 28, 14, '#c9b8ff', 'center', 700);
      }
    }

    /* ---- 입력 ---- */
    function computeAim() {
      if (!drag) return;
      const dx = drag.sx - drag.cx, dy = drag.sy - drag.cy;
      const len = Math.hypot(dx, dy);
      if (len < 6) return;
      aim.ang = clamp(Math.atan2(dy, Math.max(dx, 6)), -1.45, -0.04);
      aim.pow = clamp(len / 120, 0.12, 1);
    }
    function btnAt(p) {
      const bx0 = (W - (4 * BTN_W + 3 * BTN_GAP)) / 2;
      if (p.y < BTN_Y - 8 || p.y > BTN_Y + BTN_H + 8) return -1;
      for (let i = 0; i < 4; i++) {
        const x = bx0 + i * (BTN_W + BTN_GAP);
        if (p.x >= x - 4 && p.x <= x + BTN_W + 4) return i;
      }
      return -1;
    }
    on(cv, 'pointerdown', e => {
      if (state === 'play' && internalPaused && api.paused !== true) { internalPaused = false; e.preventDefault(); return; }
      if (state !== 'play' || paused()) return;
      e.preventDefault();
      markPlay();
      const p = toWorld(e);
      const b = btnAt(p);
      if (b >= 0) { selectShell(b); return; }
      if (p.y > BTN_Y - 30) return;
      drag = { id: e.pointerId, sx: p.x, sy: p.y, cx: p.x, cy: p.y };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    });
    on(cv, 'pointermove', e => {
      if (!drag || drag.id !== e.pointerId || paused()) return;
      const p = toWorld(e);
      drag.cx = p.x; drag.cy = p.y;
      computeAim();
    });
    const endDrag = (e, doFire) => {
      if (!drag || drag.id !== e.pointerId) return;
      const len = Math.hypot(drag.sx - drag.cx, drag.sy - drag.cy);
      drag = null;
      try { cv.releasePointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      if (doFire && len >= 16 && !paused()) fire();
    };
    on(cv, 'pointerup', e => endDrag(e, true));
    on(cv, 'pointercancel', e => endDrag(e, false));
    on(cv, 'contextmenu', e => e.preventDefault());

    on(document, 'keydown', e => {
      if (typing()) return;
      const k = e.key;
      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (state === 'play') { internalPaused = !internalPaused; e.preventDefault(); }
        return;
      }
      if (state === 'ready' || state === 'over') {
        const card = state === 'ready' ? startCard : overCard;
        if ((k === 'Enter' || k === ' ') && !card.hidden) { e.preventDefault(); startGame(); }
        return;
      }
      if (paused()) return;
      if (k === ' ' || k === 'Enter') {
        e.preventDefault();
        if (!e.repeat) { markPlay(); fire(); }
        return;
      }
      if (k >= '1' && k <= '4') { markPlay(); selectShell(Number(k) - 1); return; }
      if (k.indexOf('Arrow') === 0 || 'wasdWASD'.indexOf(k) >= 0 && k.length === 1) {
        e.preventDefault();
        markPlay();
        keys.add(k);
      }
    });
    on(document, 'keyup', e => { keys.delete(e.key); });
    on(window, 'blur', () => { keys.clear(); if (state === 'play') internalPaused = true; });
    on(document, 'visibilitychange', () => { if (document.hidden && state === 'play') internalPaused = true; });
    on(window, 'resize', resize);
    on(window, 'orientationchange', resize);
    on(startCard, 'click', e => { if (e.target.closest('[data-act="start"]')) startGame(); });
    on(overCard, 'click', e => { if (e.target.closest('[data-act="start"]')) startGame(); });

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resize());
      ro.observe(wrap);
    }
    resize();

    /* ---- 메인 루프 ---- */
    function loop(ts) {
      if (destroyed) return;
      rafId = requestAnimationFrame(loop);
      let dt = (ts - last) / 1000;
      last = ts;
      if (!(dt > 0) || dt > 0.05) dt = dt > 0.05 ? 0.05 : 0.016;
      if (!paused()) step(dt);
      draw();
    }
    rafId = requestAnimationFrame(ts => { last = ts; loop(ts); });

    /* ---- 해제 ---- */
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      cancelAnimationFrame(rafId);
      offs.forEach(fn => { try { fn(); } catch (e) { /* 무시 */ } });
      offs.length = 0;
      if (ro) { try { ro.disconnect(); } catch (e) { /* 무시 */ } ro = null; }
      enemies = []; shells = []; eshells = []; parts = []; rings = []; pops = []; sched = [];
      keys.clear();
      drag = null;
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      if (style.parentNode) style.parentNode.removeChild(style);
    }

    return {
      destroy,
      pause() { internalPaused = true; },
      resume() { internalPaused = false; last = performance.now(); }
    };
  }

  /* ------------------------------------------------------------
   * 포털 등록
   * ---------------------------------------------------------- */
  const def = {
    id: 'pirate-cannon',
    title: '네온 해적선 대포 해전',
    icon: '🏴‍☠️',
    genre: 'action',
    desc: '드래그로 각도·파워를 조절해 바람과 파도를 읽고, 적 함대와 크라켄 보스를 격파하세요!',
    accent: '#00f5d4',
    badge: '대포 해전',
    isNew: false,
    preview,
    create
  };
  if (window.GameLand && typeof window.GameLand.register === 'function') {
    window.GameLand.register(def);
  } else {
    (window.GameLandQueue = window.GameLandQueue || []).push(def);
  }
})();
