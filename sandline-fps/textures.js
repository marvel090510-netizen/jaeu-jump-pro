/* SANDLINE v2 — procedural canvas textures (zero external assets) */
(function () {
  const SL = (window.SL = window.SL || {});

  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
  function rng(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  function tex(c, srgb = true) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  // soft, low-contrast speckle (large mottling blobs — no VCAA "sponge dots")
  function softBlobs(ctx, S, r, n, colors, minR, maxR) {
    for (let i = 0; i < n; i++) {
      const x = r() * S, y = r() * S, rad = minR + r() * (maxR - minR);
      const col = colors[(r() * colors.length) | 0];
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        if (x + ox + rad < 0 || x + ox - rad > S || y + oy + rad < 0 || y + oy - rad > S) continue;
        ctx.save(); ctx.translate(ox, oy); ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.3); ctx.fill(); ctx.restore();
      }
    }
  }

  // ---------- smooth sandstone ashlar blocks (Valorant-clean) ----------
  function makeSand(seed) {
    const S = 512;
    const c = cv(S), ctx = c.getContext('2d');
    const bc = cv(S), b = bc.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#c7b389'; ctx.fillRect(0, 0, S, S);      // soft mortar
    b.fillStyle = '#5a5a5a'; b.fillRect(0, 0, S, S);
    const rows = 8, rh = S / rows;
    for (let row = 0; row < rows; row++) {
      let x = -((row % 2) * 62) - 18;
      while (x < S) {
        const bw = 86 + r() * 66;
        const hue = 37 + r() * 6, sat = 38 + r() * 10, lig = 73 + r() * 6;
        const pad = 2.5;
        const x0 = x + pad, y0 = row * rh + pad, w = bw - pad * 2, h = rh - pad * 2;
        ctx.fillStyle = `hsl(${hue},${sat}%,${lig}%)`;
        roundRect(ctx, x0, y0, w, h, 5); ctx.fill();
        // soft top light & bottom shade (bevelled stone block)
        const lg = ctx.createLinearGradient(0, y0, 0, y0 + h);
        lg.addColorStop(0, 'rgba(255,250,236,0.42)');
        lg.addColorStop(0.10, 'rgba(255,250,236,0.10)');
        lg.addColorStop(0.82, 'rgba(150,120,78,0.05)');
        lg.addColorStop(1, 'rgba(120,92,54,0.26)');
        ctx.fillStyle = lg; roundRect(ctx, x0, y0, w, h, 5); ctx.fill();
        ctx.fillStyle = 'rgba(255,248,230,0.22)'; ctx.fillRect(x0 + 4, y0 + 1, w - 8, 3);
        // faint inner mottles (large, soft)
        for (let k = 0; k < 3; k++) {
          const mx = x0 + r() * w, my = y0 + r() * h, mw = 16 + r() * 46, mh = 8 + r() * 18;
          ctx.fillStyle = r() > 0.5 ? 'rgba(255,246,224,0.12)' : 'rgba(150,113,64,0.08)';
          ctx.beginPath(); ctx.ellipse(mx + mw / 2, my + mh / 2, mw / 2, mh / 2, 0, 0, 6.3); ctx.fill();
        }
        if (r() < 0.14) { // single subtle hairline crack
          ctx.strokeStyle = 'rgba(120,92,56,0.34)'; ctx.lineWidth = 1; ctx.beginPath();
          let px = x0 + r() * w, py = y0 + r() * h * 0.3; ctx.moveTo(px, py);
          for (let k = 0; k < 3; k++) { px += (r() - 0.5) * 18; py += 8 + r() * 12; ctx.lineTo(px, py); }
          ctx.stroke();
        }
        // bump
        const g = 190 + Math.floor(r() * 40);
        b.fillStyle = `rgb(${g},${g},${g})`; roundRect(b, x0, y0, w, h, 5); b.fill();
        b.fillStyle = 'rgba(255,255,255,0.4)'; b.fillRect(x0 + 3, y0, w - 6, 2);
        b.fillStyle = 'rgba(0,0,0,0.32)'; b.fillRect(x0 + 3, y0 + h - 3, w - 6, 3);
        x += bw;
      }
    }
    softBlobs(ctx, S, r, 10, ['rgba(255,246,224,0.10)', 'rgba(150,115,70,0.06)'], 40, 110);
    softBlobs(b, S, r, 8, ['rgba(255,255,255,0.10)', 'rgba(0,0,0,0.10)'], 30, 90);
    return { map: tex(c), bump: tex(bc, false) };
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  // ---------- clean flat Valorant teal paint band ----------
  function makeTeal(seed) {
    const S = 256;
    const c = cv(S), ctx = c.getContext('2d');
    const bc = cv(S), b = bc.getContext('2d');
    const r = rng(seed);
    // flat base + gentle vertical light falloff
    const base = ctx.createLinearGradient(0, 0, 0, S);
    base.addColorStop(0, '#48bcb1'); base.addColorStop(0.5, '#3aaea3'); base.addColorStop(1, '#2f9e94');
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    b.fillStyle = '#808080'; b.fillRect(0, 0, S, S);
    // very soft brush mottling (large, low contrast, no dots)
    softBlobs(ctx, S, r, 12, ['rgba(120,225,214,0.16)', 'rgba(22,120,114,0.12)', 'rgba(90,205,196,0.10)'], 36, 92);
    // subtle paint roller bands
    for (let i = 0; i < 5; i++) {
      const y = r() * S, h = 6 + r() * 16;
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(10,80,75,0.05)';
      ctx.fillRect(0, y, S, h);
    }
    // quiet edge weathering: lighter top lip, darker foot, a few soft drip stains
    const gTop = ctx.createLinearGradient(0, 0, 0, 16);
    gTop.addColorStop(0, 'rgba(196,250,242,0.38)'); gTop.addColorStop(1, 'rgba(196,250,242,0)');
    ctx.fillStyle = gTop; ctx.fillRect(0, 0, S, 16);
    const gBot = ctx.createLinearGradient(0, S - 34, 0, S);
    gBot.addColorStop(0, 'rgba(16,78,74,0)'); gBot.addColorStop(1, 'rgba(16,78,74,0.24)');
    ctx.fillStyle = gBot; ctx.fillRect(0, S - 34, S, 34);
    for (let i = 0; i < 5; i++) {
      const x = r() * S, y = 12 + r() * 40, h = 30 + r() * 70, w = 3 + r() * 5;
      const gr = ctx.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, 'rgba(16,84,80,0.16)'); gr.addColorStop(1, 'rgba(16,84,80,0)');
      ctx.fillStyle = gr; ctx.fillRect(x, y, w, h);
    }
    // tiny edge chips only near the bottom edge (sparse, not scattered)
    for (let i = 0; i < 3; i++) {
      const x = r() * S, y = S - 6 - r() * 14, rad = 3 + r() * 5;
      ctx.fillStyle = 'rgba(210,190,150,0.55)';
      ctx.beginPath(); ctx.ellipse(x, y, rad * 1.5, rad * 0.7, r(), 0, 6.3); ctx.fill();
    }
    // gentle large-scale bump
    softBlobs(b, S, r, 8, ['rgba(255,255,255,0.12)', 'rgba(0,0,0,0.12)'], 30, 80);
    return { map: tex(c), bump: tex(bc, false) };
  }

  // ---------- smooth sandstone paving slabs ----------
  function makeFloor(seed) {
    const S = 512;
    const c = cv(S), ctx = c.getContext('2d');
    const bc = cv(S), b = bc.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#b9a67e'; ctx.fillRect(0, 0, S, S);
    b.fillStyle = '#474747'; b.fillRect(0, 0, S, S);
    const n = 4, t = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const hue = 37 + r() * 6, sat = 36 + r() * 10, lig = 75 + r() * 5;
      const x = i * t + 2.5, y = j * t + 2.5, w = t - 5, h = t - 5;
      ctx.fillStyle = `hsl(${hue},${sat}%,${lig}%)`; roundRect(ctx, x, y, w, h, 4); ctx.fill();
      const lg = ctx.createLinearGradient(0, y, 0, y + h);
      lg.addColorStop(0, 'rgba(255,252,240,0.34)'); lg.addColorStop(0.12, 'rgba(255,252,240,0.05)');
      lg.addColorStop(0.86, 'rgba(140,110,68,0.04)'); lg.addColorStop(1, 'rgba(120,92,54,0.2)');
      ctx.fillStyle = lg; roundRect(ctx, x, y, w, h, 4); ctx.fill();
      for (let k = 0; k < 3; k++) {
        const mx = x + r() * w, my = y + r() * h, mw = 22 + r() * 56, mh = 10 + r() * 26;
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,248,230,0.12)' : 'rgba(150,115,70,0.07)';
        ctx.beginPath(); ctx.ellipse(mx + mw / 2, my + mh / 2, mw / 2, mh / 2, 0, 0, 6.3); ctx.fill();
      }
      if (r() < 0.2) {
        ctx.strokeStyle = 'rgba(120,94,58,0.3)'; ctx.lineWidth = 1; ctx.beginPath();
        let px = x + r() * w, py = y; ctx.moveTo(px, py);
        for (let k = 0; k < 3; k++) { px += (r() - 0.5) * 20; py += h / 3; ctx.lineTo(px, py); }
        ctx.stroke();
      }
      const g = 200 + Math.floor(r() * 36);
      b.fillStyle = `rgb(${g},${g},${g})`; roundRect(b, x, y, w, h, 4); b.fill();
    }
    return { map: tex(c), bump: tex(bc, false) };
  }

  // ---------- wooden crate face (keep) ----------
  function makeCrate(pal, seed) {
    const S = 512;
    const c = cv(S), ctx = c.getContext('2d');
    const bc = cv(S), b = bc.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = pal.gap; ctx.fillRect(0, 0, S, S);
    b.fillStyle = '#2e2e2e'; b.fillRect(0, 0, S, S);
    const planks = 5, pw = S / planks;
    for (let i = 0; i < planks; i++) {
      const x = i * pw + 4, w = pw - 8;
      const lig = pal.l + (r() - 0.5) * 10;
      ctx.fillStyle = `hsl(${pal.h},${pal.s}%,${lig}%)`; ctx.fillRect(x, 0, w, S);
      for (let k = 0; k < 22; k++) {
        ctx.strokeStyle = r() > 0.5 ? 'rgba(80,48,16,0.14)' : 'rgba(255,230,180,0.14)';
        ctx.lineWidth = 1 + r() * 1.5; ctx.beginPath();
        const gx = x + r() * w; ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + (r() - 0.5) * 14, S * 0.33, gx + (r() - 0.5) * 14, S * 0.66, gx + (r() - 0.5) * 10, S);
        ctx.stroke();
      }
      b.fillStyle = `rgb(${190 + Math.floor(r() * 30)},${190},${190})`; b.fillRect(x, 0, w, S);
    }
    ctx.fillStyle = pal.frame; b.fillStyle = '#d0d0d0';
    const fw = 40;
    ctx.fillRect(0, 0, S, fw); ctx.fillRect(0, S - fw, S, fw); ctx.fillRect(0, 0, fw, S); ctx.fillRect(S - fw, 0, fw, S);
    b.fillRect(0, 0, S, fw); b.fillRect(0, S - fw, S, fw); b.fillRect(0, 0, fw, S); b.fillRect(S - fw, 0, fw, S);
    ctx.save(); ctx.strokeStyle = pal.frame; ctx.lineWidth = fw; ctx.beginPath();
    ctx.moveTo(fw, fw); ctx.lineTo(S - fw, S - fw); ctx.stroke(); ctx.restore();
    b.strokeStyle = '#e0e0e0'; b.lineWidth = fw; b.beginPath(); b.moveTo(fw, fw); b.lineTo(S - fw, S - fw); b.stroke();
    ctx.strokeStyle = 'rgba(40,22,6,0.4)'; ctx.lineWidth = 3; ctx.strokeRect(fw, fw, S - fw * 2, S - fw * 2);
    ctx.fillStyle = '#4b3a2a';
    [[26, 26], [S - 26, 26], [26, S - 26], [S - 26, S - 26]].forEach(p => { ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 6.3); ctx.fill(); });
    return { map: tex(c), bump: tex(bc, false) };
  }

  // ---------- smooth plaster ----------
  function makePlaster(seed) {
    const S = 256;
    const c = cv(S), ctx = c.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#f0e3c6'; ctx.fillRect(0, 0, S, S);
    softBlobs(ctx, S, r, 14, ['rgba(255,250,236,0.35)', 'rgba(190,160,112,0.10)'], 40, 100);
    for (let i = 0; i < 5; i++) {
      const x = r() * S, y = r() * S * 0.5, h = 40 + r() * 100;
      const gr = ctx.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, 'rgba(130,104,66,0.10)'); gr.addColorStop(1, 'rgba(130,104,66,0)');
      ctx.fillStyle = gr; ctx.fillRect(x, y, 3 + r() * 4, h);
    }
    return { map: tex(c) };
  }

  // ---------- brushed / matte gun surface (kept for hands + enemy materials) ----------
  function makeGun(hex, seed, matte) {
    const S = 128;
    const c = cv(S), ctx = c.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = hex; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < (matte ? 60 : 160); i++) {
      const y = r() * S, x = r() * S, w = 10 + r() * 70;
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,' + (matte ? 0.05 : 0.09) + ')' : 'rgba(0,0,0,' + (matte ? 0.06 : 0.12) + ')';
      ctx.fillRect(x, y, w, 1);
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(r() * S, r() * S, 4 + r() * 14, 1.2);
    }
    return tex(c);
  }

  // ---------- sky dome ----------
  function makeSky(golden) {
    const W = 1024, H = 512;
    const c = cv(W, H), ctx = c.getContext('2d');
    const r = rng(golden ? 91 : 77);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (golden) {
      g.addColorStop(0.0, '#1b63c4');
      g.addColorStop(0.26, '#3a86dd');
      g.addColorStop(0.44, '#77b6ee');
      g.addColorStop(0.57, '#bfdcf0');
      g.addColorStop(0.64, '#f6d9ae');
      g.addColorStop(0.70, '#ffc98f');
      g.addColorStop(0.78, '#f3b07c');
      g.addColorStop(1.0, '#d9a27a');
    } else {
      g.addColorStop(0.0, '#155cc0');
      g.addColorStop(0.3, '#2f84dd');
      g.addColorStop(0.48, '#6fb4ef');
      g.addColorStop(0.6, '#a9d4f4');
      g.addColorStop(0.68, '#cfe4f2');
      g.addColorStop(0.74, '#e3d8bd');
      g.addColorStop(1.0, '#d6bf97');
    }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    function cloud(cx, cy, sc) {
      for (let i = 0; i < 16; i++) {
        const px = cx + (r() - 0.5) * 130 * sc, py = cy + (r() - 0.5) * 26 * sc, rad = (18 + r() * 26) * sc;
        const rg = ctx.createRadialGradient(px, py, 0, px, py, rad);
        rg.addColorStop(0, 'rgba(255,255,255,0.92)'); rg.addColorStop(0.6, 'rgba(255,255,255,0.42)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(px, py, rad, 0, 6.3); ctx.fill();
      }
      ctx.fillStyle = golden ? 'rgba(255,206,158,0.34)' : 'rgba(186,214,240,0.28)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 16 * sc, 78 * sc, 12 * sc, 0, 0, 6.3); ctx.fill();
    }
    for (let i = 0; i < 11; i++) cloud(r() * W, 95 + r() * 105, 0.4 + r() * 0.75);
    const t = tex(c);
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }

  // ---------- cloud sprite card ----------
  function makeCloudCard() {
    const W = 256, H = 128;
    const c = cv(W, H), ctx = c.getContext('2d');
    const r = rng(31);
    for (let i = 0; i < 22; i++) {
      const px = 50 + r() * (W - 100), py = 58 + (r() - 0.5) * 26, rad = 18 + r() * 30;
      const rg = ctx.createRadialGradient(px, py, 0, px, py, rad);
      rg.addColorStop(0, 'rgba(255,255,255,0.95)'); rg.addColorStop(0.55, 'rgba(255,255,255,0.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(px, py, rad, 0, 6.3); ctx.fill();
    }
    return tex(c);
  }

  // ---------- bullet-hole decal ----------
  function makeHole() {
    const S = 64, c = cv(S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(20,14,10,0.95)'); g.addColorStop(0.32, 'rgba(30,22,16,0.85)'); g.addColorStop(0.55, 'rgba(60,45,30,0.4)'); g.addColorStop(1, 'rgba(60,45,30,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    return tex(c);
  }

  // ================= INGYE-DONG TEXTURES =================
  // ---------- asphalt (clean, fine grain — no circular stains) ----------
  function makeAsphalt(seed) {
    const S = 512;
    const c = cv(S), ctx = c.getContext('2d');
    const bc = cv(S), b = bc.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#3e434b'; ctx.fillRect(0, 0, S, S);
    // wide linear tonal bands (no radial blobs)
    for (let i = 0; i < 7; i++) {
      const y = r() * S, h = 24 + r() * 80;
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      const dark = r() > 0.5;
      g.addColorStop(0, dark ? 'rgba(18,21,26,0)' : 'rgba(140,150,164,0)');
      g.addColorStop(0.5, dark ? 'rgba(18,21,26,0.10)' : 'rgba(140,150,164,0.08)');
      g.addColorStop(1, dark ? 'rgba(18,21,26,0)' : 'rgba(140,150,164,0)');
      ctx.fillStyle = g; ctx.fillRect(0, y, S, h);
    }
    // faint tire-wear lanes running along the road
    for (const lx of [110, 190, 330, 410]) {
      const g = ctx.createLinearGradient(lx - 34, 0, lx + 34, 0);
      g.addColorStop(0, 'rgba(16,18,22,0)'); g.addColorStop(0.5, 'rgba(16,18,22,0.11)'); g.addColorStop(1, 'rgba(16,18,22,0)');
      ctx.fillStyle = g; ctx.fillRect(lx - 34, 0, 68, S);
    }
    // fine aggregate grain (1px specks, very low alpha)
    for (let i = 0; i < 15000; i++) {
      const v = r() > 0.52 ? 255 : 0;
      ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',' + (0.025 + r() * 0.055).toFixed(3) + ')';
      ctx.fillRect(r() * S, r() * S, 1 + (r() > 0.86 ? 1 : 0), 1);
    }
    // sparse slightly larger chips
    for (let i = 0; i < 900; i++) {
      const v = r() > 0.5 ? 190 : 34;
      ctx.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.07)';
      ctx.fillRect(r() * S, r() * S, 1.6, 1.4);
    }
    // subtle tar seams & hairline cracks
    ctx.strokeStyle = 'rgba(16,18,22,0.22)'; ctx.lineWidth = 2;
    for (const sy of [128, 384]) { ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(S, sy + 2); ctx.stroke(); }
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = 'rgba(14,16,20,0.28)'; ctx.beginPath();
      let px = r() * S, py = r() * S; ctx.moveTo(px, py);
      for (let k = 0; k < 5; k++) { px += (r() - 0.5) * 34; py += 14 + r() * 22; ctx.lineTo(px, py); }
      ctx.stroke();
    }
    // slight edge darkening for tiling depth
    const edge = ctx.createLinearGradient(0, 0, 0, S);
    edge.addColorStop(0, 'rgba(12,14,18,0.12)'); edge.addColorStop(0.08, 'rgba(12,14,18,0)');
    edge.addColorStop(0.92, 'rgba(12,14,18,0)'); edge.addColorStop(1, 'rgba(12,14,18,0.12)');
    ctx.fillStyle = edge; ctx.fillRect(0, 0, S, S);
    // bump: fine grain only
    b.fillStyle = '#808080'; b.fillRect(0, 0, S, S);
    for (let i = 0; i < 9000; i++) {
      const v = r() > 0.5 ? 255 : 0;
      b.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.07)';
      b.fillRect(r() * S, r() * S, 1.4, 1.4);
    }
    return { map: tex(c), bump: tex(bc, false) };
  }

  // ---------- reddish-brown brick paving (Nahye-seok street) ----------
  function makeBrick(seed) {
    const S = 512;
    const c = cv(S), ctx = c.getContext('2d');
    const bc = cv(S), b = bc.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#8b6650'; ctx.fillRect(0, 0, S, S);
    b.fillStyle = '#3f3f3f'; b.fillRect(0, 0, S, S);
    const rows = 16, rh = S / rows, bw = 128;
    for (let row = 0; row < rows; row++) {
      const off = (row % 2) * (bw / 2);
      for (let x = -off; x < S; x += bw) {
        const hue = 13 + r() * 7, sat = 44 + r() * 12, lig = 47 + r() * 8;
        const pad = 2.2;
        const x0 = x + pad, y0 = row * rh + pad, w = bw - pad * 2, h = rh - pad * 2;
        ctx.fillStyle = `hsl(${hue},${sat}%,${lig}%)`;
        ctx.fillRect(x0, y0, w, h);
        ctx.fillStyle = 'rgba(255,226,200,0.24)'; ctx.fillRect(x0, y0, w, 2);
        ctx.fillStyle = 'rgba(70,32,18,0.26)'; ctx.fillRect(x0, y0 + h - 2.5, w, 2.5);
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,214,180,0.08)' : 'rgba(80,38,20,0.08)';
        ctx.fillRect(x0 + r() * w * 0.6, y0 + 1, w * 0.4, h - 2);
        const g = 195 + Math.floor(r() * 30);
        b.fillStyle = `rgb(${g},${g},${g})`; b.fillRect(x0, y0, w, h);
      }
    }
    softBlobs(ctx, S, r, 8, ['rgba(255,224,196,0.08)', 'rgba(70,30,16,0.08)'], 50, 120);
    return { map: tex(c), bump: tex(bc, false) };
  }

  // ---------- light concrete sidewalk pavers ----------
  function makeSidewalk(seed) {
    const S = 256;
    const c = cv(S), ctx = c.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#b9b1a2'; ctx.fillRect(0, 0, S, S);
    const n = 4, t = S / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const lig = 76 + r() * 5;
      ctx.fillStyle = `hsl(38,${12 + r() * 6}%,${lig}%)`;
      ctx.fillRect(i * t + 1.5, j * t + 1.5, t - 3, t - 3);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(i * t + 1.5, j * t + 1.5, t - 3, 2);
    }
    softBlobs(ctx, S, r, 6, ['rgba(255,250,238,0.14)', 'rgba(110,100,82,0.08)'], 30, 70);
    return { map: tex(c) };
  }

  // ---------- warm concrete wall panel (base surfaces for buildings) ----------
  function makeWall(hex, seed, panel) {
    const S = 256;
    const c = cv(S), ctx = c.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = hex; ctx.fillRect(0, 0, S, S);
    softBlobs(ctx, S, r, 10, ['rgba(255,255,255,0.12)', 'rgba(0,0,0,0.06)'], 30, 80);
    if (panel) {
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, i * S / 4); ctx.lineTo(S, i * S / 4); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(0, 0, S, 3);
    }
    const gr = ctx.createLinearGradient(0, S - 40, 0, S);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = gr; ctx.fillRect(0, S - 40, S, 40);
    return { map: tex(c) };
  }

  // ---------- window facade tile (one floor row per tile) ----------
  function makeFacade(style, seed) {
    const S = 256;
    const c = cv(S), ctx = c.getContext('2d');
    const r = rng(seed);
    const P = {
      office: { wall: '#c9ced2', slab: '#aab3ba', frame: '#5d6b78', glassA: '#3d5f85', glassB: '#8bb6da', lit: null },
      cream: { wall: '#ead8b8', slab: '#cdb58d', frame: '#6b5a45', glassA: '#3b4c60', glassB: '#7f9fbb', lit: null },
      brick: { wall: '#9d5a45', slab: '#7d4334', frame: '#4a3a30', glassA: '#33465b', glassB: '#7696b2', lit: null },
      dark: { wall: '#4b4f58', slab: '#363a42', frame: '#22262c', glassA: '#26364a', glassB: '#4f6d8a', lit: 'rgba(255,208,130,0.85)' },
      dusk: { wall: '#6e6560', slab: '#544c48', frame: '#2e2a28', glassA: '#2c3a4c', glassB: '#5d7791', lit: 'rgba(255,214,140,0.8)' }
    }[style];
    ctx.fillStyle = P.wall; ctx.fillRect(0, 0, S, S);
    softBlobs(ctx, S, r, 6, ['rgba(255,255,255,0.10)', 'rgba(0,0,0,0.06)'], 30, 80);
    // floor slab band
    ctx.fillStyle = P.slab; ctx.fillRect(0, S - 26, S, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, S - 26, S, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, S - 4, S, 4);
    // two window bays per tile
    for (let b = 0; b < 2; b++) {
      const wx = 14 + b * 128, wy = 22, ww = 102, wh = 176;
      ctx.fillStyle = P.frame; ctx.fillRect(wx - 5, wy - 6, ww + 10, wh + 12);
      const g = ctx.createLinearGradient(wx, wy, wx + ww * 0.7, wy + wh);
      g.addColorStop(0, P.glassB); g.addColorStop(0.45, P.glassA); g.addColorStop(1, P.glassA);
      ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
      if (P.lit && r() < 0.5) {
        ctx.fillStyle = P.lit; ctx.fillRect(wx + 6, wy + 70, ww - 12, wh - 76);
      }
      // sky reflection streak
      ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.beginPath(); ctx.moveTo(wx + 10, wy + wh); ctx.lineTo(wx + 52, wy); ctx.lineTo(wx + 74, wy); ctx.lineTo(wx + 32, wy + wh); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.moveTo(wx + 56, wy + wh); ctx.lineTo(wx + 98, wy); ctx.lineTo(wx + 108, wy); ctx.lineTo(wx + 66, wy + wh); ctx.fill();
      ctx.restore();
      // mullion
      ctx.fillStyle = P.frame; ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh); ctx.fillRect(wx, wy + wh * 0.56, ww, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fillRect(wx - 5, wy + wh + 5, ww + 10, 3);
    }
    // wall seam
    ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(S / 2 - 1, 0, 2, S - 26);
    return tex(c);
  }

  // ---------- bright convenience store show window ----------
  function makeShopWindow(seed) {
    const W = 512, H = 256;
    const c = cv(W, H), ctx = c.getContext('2d');
    const r = rng(seed);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fff6de'); bg.addColorStop(0.6, '#ffe9bd'); bg.addColorStop(1, '#e8c892');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    // ceiling lights
    for (let i = 0; i < 4; i++) { ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(30 + i * 124, 12, 74, 8); }
    // shelves with colorful products
    for (let row = 0; row < 4; row++) {
      const y = 60 + row * 46;
      ctx.fillStyle = '#c7a76e'; ctx.fillRect(14, y + 30, W - 28, 6);
      for (let x = 18; x < W - 24;) {
        const w = 8 + r() * 16, h = 14 + r() * 16;
        const hues = [0, 24, 48, 140, 196, 268, 330];
        ctx.fillStyle = `hsl(${hues[(r() * hues.length) | 0]},${60 + r() * 25}%,${48 + r() * 18}%)`;
        ctx.fillRect(x, y + 30 - h, w, h);
        x += w + 3 + r() * 5;
      }
    }
    // fridge doors on right
    ctx.fillStyle = '#d5ecf5'; ctx.fillRect(W - 150, 46, 136, 196);
    for (let i = 0; i < 2; i++) {
      ctx.strokeStyle = '#8fa9b6'; ctx.lineWidth = 4; ctx.strokeRect(W - 146 + i * 68, 50, 64, 188);
      for (let k = 0; k < 5; k++) { ctx.fillStyle = `hsl(${190 + r() * 60},70%,60%)`; ctx.fillRect(W - 140 + i * 68, 62 + k * 34, 52, 16); }
    }
    // glass sheen + frames
    ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(40, H); ctx.lineTo(150, 0); ctx.lineTo(205, 0); ctx.lineTo(95, H); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#3e444d'; ctx.lineWidth = 12; ctx.strokeRect(0, 0, W, H);
    ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(W * 0.42, 0); ctx.lineTo(W * 0.42, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W - 150, 0); ctx.lineTo(W - 150, H); ctx.stroke();
    ctx.fillStyle = '#2f7a54'; ctx.fillRect(0, 0, W, 18); // green sign band
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('CU 24 CONVENIENCE', 14, 14);
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  }

  // ---------- vivid vertical neon sign (bright panel + dark border + bold Korean) ----------
  function makeSign(text, hue, seed) {
    const W = 128, H = 384;
    const c = cv(W, H), ctx = c.getContext('2d');
    const r = rng(seed);
    // bright neon panel background
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `hsl(${hue},100%,78%)`); g.addColorStop(0.5, `hsl(${hue},95%,66%)`); g.addColorStop(1, `hsl(${hue},92%,54%)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // soft inner glow blobs (linear, no circles): center highlight band
    const band = ctx.createLinearGradient(0, 0, W, 0);
    band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,0.30)'); band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band; ctx.fillRect(0, 0, W, H);
    // dark rim frame
    ctx.strokeStyle = `hsl(${hue},75%,13%)`; ctx.lineWidth = 12; ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2; ctx.strokeRect(14, 14, W - 28, H - 28);
    // vertical bold characters
    const chars = text.split('');
    const fs = Math.min(88, (H - 62) / chars.length - 8);
    ctx.font = `900 ${fs}px "Black Han Sans","Noto Sans CJK KR",sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const dark = hue > 40 && hue < 70 ? '#1a1206' : '#140c10';
    chars.forEach((ch, i) => {
      const cy = (H / (chars.length + 0.16)) * (i + 0.58);
      ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 3;
      ctx.fillStyle = dark;
      ctx.fillText(ch, W / 2, cy);
      ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.strokeText(ch, W / 2, cy);
    });
    // bottom light bar
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(24, H - 22, W - 48, 6);
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  }

  // ---------- horizontal neon storefront board ----------
  function makeBoard(text, bgHex, fgHex, sub) {
    const W = 512, H = 128;
    const c = cv(W, H), ctx = c.getContext('2d');
    // bright background with vertical sheen
    ctx.fillStyle = bgHex; ctx.fillRect(0, 0, W, H);
    const sheen = ctx.createLinearGradient(0, 0, 0, H);
    sheen.addColorStop(0, 'rgba(255,255,255,0.34)'); sheen.addColorStop(0.35, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(0.7, 'rgba(0,0,0,0.05)'); sheen.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = sheen; ctx.fillRect(0, 0, W, H);
    // dark thick border
    ctx.strokeStyle = 'rgba(18,14,10,0.88)'; ctx.lineWidth = 12; ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(13, 13, W - 26, H - 26);
    // bold Korean text fitted to width
    ctx.fillStyle = fgHex; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fsz = sub ? 62 : 72;
    ctx.font = `900 ${fsz}px "Black Han Sans","Noto Sans CJK KR",sans-serif`;
    let tw = ctx.measureText(text).width;
    if (tw > W - 52) { fsz = Math.floor(fsz * (W - 52) / tw); ctx.font = `900 ${fsz}px "Black Han Sans","Noto Sans CJK KR",sans-serif`; }
    const ty = sub ? H * 0.42 : H * 0.52;
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 3;
    ctx.fillText(text, W / 2, ty);
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (sub) {
      ctx.font = '700 19px "Pretendard",sans-serif'; ctx.globalAlpha = 0.9; ctx.fillStyle = fgHex;
      ctx.fillText(sub, W / 2, H * 0.83); ctx.globalAlpha = 1;
    }
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  }

  // ---------- Korean blue/green overhead road sign : <- 수원시청역 | 나혜석거리 -> / 인계로 (Ingye-ro) ----------
  function makeRoadSign() {
    const W = 768, H = 384;
    const c = cv(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#e9edf2'; ctx.fillRect(0, 0, W, H);
    // top green panel
    const gTop = ctx.createLinearGradient(0, 0, 0, H * 0.56);
    gTop.addColorStop(0, '#1e7a4e'); gTop.addColorStop(1, '#14603c');
    ctx.fillStyle = gTop; ctx.fillRect(10, 10, W - 20, H * 0.56 - 10);
    // bottom blue panel
    const gBot = ctx.createLinearGradient(0, H * 0.56, 0, H - 10);
    gBot.addColorStop(0, '#1e58b0'); gBot.addColorStop(1, '#16418a');
    ctx.fillStyle = gBot; ctx.fillRect(10, H * 0.56 + 4, W - 20, H * 0.44 - 14);
    // white border + divider
    ctx.strokeStyle = '#f4f7fa'; ctx.lineWidth = 8; ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = '#f4f7fa'; ctx.fillRect(W / 2 - 4, 14, 8, H * 0.56 - 24);
    ctx.font = '900 66px "Black Han Sans","Noto Sans CJK KR",sans-serif';
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle';
    // arrows
    ctx.textAlign = 'left';
    ctx.font = '900 62px "Noto Sans CJK KR",sans-serif';
    ctx.fillText('←', 24, H * 0.29);
    ctx.textAlign = 'right';
    ctx.fillText('→', W - 24, H * 0.29);
    ctx.font = '900 62px "Black Han Sans","Noto Sans CJK KR",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('수원시청역', W * 0.27, H * 0.30);
    ctx.fillText('나혜석거리', W * 0.735, H * 0.30);
    // bottom
    ctx.font = '900 96px "Black Han Sans","Noto Sans CJK KR",sans-serif';
    ctx.fillText('인계로', W * 0.36, H * 0.75);
    ctx.font = '800 54px "Barlow Condensed","Pretendard",sans-serif';
    ctx.fillText('(Ingye-ro)', W * 0.75, H * 0.77);
    // subtle wear
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 160; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : '#000000'; ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    ctx.globalAlpha = 1;
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  }

  // ---------- Nahye-seok street stone arch glowing name band ----------
  function makeArchSign() {
    const W = 1024, H = 192;
    const c = cv(W, H), ctx = c.getContext('2d');
    // dark carved stone band
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#3b3631'); g.addColorStop(0.5, '#2a2622'); g.addColorStop(1, '#1c1916');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    softBlobs(ctx, W, rng(7), 14, ['rgba(255,255,255,0.05)', 'rgba(0,0,0,0.12)'], 40, 120);
    // stone edge trims
    ctx.strokeStyle = '#5a5148'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.strokeStyle = '#15120f'; ctx.lineWidth = 4; ctx.strokeRect(20, 20, W - 40, H - 40);
    // glowing letters
    ctx.font = '900 118px "Black Han Sans","Noto Sans CJK KR",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ffe7b0'; ctx.shadowBlur = 30;
    ctx.fillStyle = '#ffeec4';
    ctx.fillText('나혜석거리', W / 2, H * 0.52);
    ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#fffaf0';
    ctx.fillText('나혜석거리', W / 2, H * 0.52);
    ctx.shadowBlur = 0;
    // teal accent line
    ctx.fillStyle = '#4fe6da'; ctx.fillRect(W * 0.28, H - 34, W * 0.44, 6);
    ctx.font = '700 24px "Pretendard",sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText('NAHYE-SEOK STREET', W / 2, H - 58);
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  }

  // ---------- striped shop awning ----------
  function makeAwning(a, b) {
    const S = 128;
    const c = cv(S), ctx = c.getContext('2d');
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? a : b; ctx.fillRect(i * S / 8, 0, S / 8 + 1, S); }
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    return tex(c);
  }

  // ---------- bollard stripe ----------
  function makeBollard() {
    const c = cv(32, 128), ctx = c.getContext('2d');
    ctx.fillStyle = '#3a3e45'; ctx.fillRect(0, 0, 32, 128);
    ctx.fillStyle = '#e8b93f'; ctx.fillRect(0, 18, 32, 16); ctx.fillRect(0, 52, 32, 16); ctx.fillRect(0, 86, 32, 16);
    return tex(c);
  }

  // ---------- truck cargo box side (white with seam + logo) ----------
  function makeTruckSide() {
    const W = 512, H = 256;
    const c = cv(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#f2f4f6'; ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(0.55, 'rgba(210,220,228,0.16)'); g.addColorStop(1, 'rgba(120,132,144,0.30)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(120,130,140,0.35)'; ctx.lineWidth = 3;
    for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(i * W / 6, 0); ctx.lineTo(i * W / 6, H); ctx.stroke(); }
    ctx.fillStyle = '#2f6fb0'; ctx.fillRect(28, 96, 118, 34);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('SAN-DELIV', 36, 120);
    ctx.fillStyle = '#e07b39'; ctx.fillRect(28, 136, 74, 10);
    ctx.strokeStyle = 'rgba(60,70,80,0.55)'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, W - 6, H - 6);
    const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
  }

  // ---------- poster / notice wall ----------
  function makePosterBoard(seed) {
    const W = 256, H = 256;
    const c = cv(W, H), ctx = c.getContext('2d');
    const r = rng(seed);
    ctx.fillStyle = '#d9d3c4'; ctx.fillRect(0, 0, W, H);
    const cols = ['#e4624f', '#3f8fd0', '#e8b93f', '#4fae7f', '#c56bd6', '#f0f0f0'];
    for (let i = 0; i < 9; i++) {
      const x = 14 + r() * (W - 100), y = 14 + r() * (H - 100), w = 46 + r() * 50, h = 56 + r() * 44;
      ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate((r() - 0.5) * 0.2);
      ctx.fillStyle = cols[(r() * cols.length) | 0]; ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-w / 2 + 6, -h / 2 + 8, w - 12, 8);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-w / 2 + 6, -h / 2 + 22, w - 22, 4); ctx.fillRect(-w / 2 + 6, -h / 2 + 30, w - 16, 4);
      ctx.restore();
    }
    return tex(c);
  }

  SL.Tex = {
    init() {
      this.sand = makeSand(11);
      this.sandB = makeSand(97);
      this.teal = makeTeal(23);
      this.floor = makeFloor(5);
      this.crate = makeCrate({ h: 33, s: 52, l: 58, gap: '#6b4a24', frame: '#d9a65c' }, 41);
      this.crateDark = makeCrate({ h: 38, s: 22, l: 46, gap: '#2c2b26', frame: '#9c9480' }, 67);
      this.plaster = makePlaster(15);
      this.sky = makeSky(false);
      this.cloud = makeCloudCard();
      this.hole = makeHole();
      this.gun = {
        coral: makeGun('#e8604f', 1, true), coralLight: makeGun('#ff7a68', 2, true),
        charcoal: makeGun('#2d3138', 3, false), charcoalDark: makeGun('#1b1d22', 4, true),
        slate: makeGun('#3d4856', 5, false), slateDark: makeGun('#262f3b', 6, true),
        teal: makeGun('#18bcb4', 7, true), tealDark: makeGun('#12827e', 8, true),
        cream: makeGun('#ece2cc', 9, true), sand: makeGun('#cbb58e', 10, true),
        gold: makeGun('#d5a63c', 11, false), purple: makeGun('#7544d8', 12, true),
        orange: makeGun('#ff8b2d', 13, true),
        poly: makeGun('#212328', 14, true), polyL: makeGun('#2a2d33', 15, true),
        gunmetal: makeGun('#3c4149', 16, false), gunmetalD: makeGun('#2c3037', 17, false),
        steel: makeGun('#8b949e', 24, false), fabric: makeGun('#191b1f', 19, true),
        copper: makeGun('#b06a3e', 20, false), obs: makeGun('#343840', 21, true),
        satin: makeGun('#454b54', 22, false), ti: makeGun('#c0cad4', 23, false)
      };
      // ---- Ingye-dong set ----
      this.skyGolden = makeSky(true);
      this.asphalt = makeAsphalt(201);
      this.brick = makeBrick(202);
      this.sidewalk = makeSidewalk(203);
      this.wallCream = makeWall('#e7d9bd', 204, false);
      this.wallWarm = makeWall('#d8c4a5', 205, true);
      this.wallGray = makeWall('#b9bcc0', 206, true);
      this.wallDark = makeWall('#6b6e76', 207, true);
      this.wallBrick = makeWall('#9d5a45', 208, false);
      this.facadeOffice = makeFacade('office', 211);
      this.facadeCream = makeFacade('cream', 212);
      this.facadeBrick = makeFacade('brick', 213);
      this.facadeDark = makeFacade('dark', 214);
      this.facadeDusk = makeFacade('dusk', 215);
      this.shopWindow = makeShopWindow(221);
      this.truckSide = makeTruckSide();
      this.poster = makePosterBoard(231);
      this.bollard = makeBollard();
      this.awnRed = makeAwning('#c94a3c', '#f2e8d8');
      this.awnGreen = makeAwning('#2f7a54', '#f0ead8');
      this.awnNavy = makeAwning('#34507a', '#f0ead8');
      this.awnOrange = makeAwning('#d9822b', '#f5ead6');
      this.roadSign = makeRoadSign();
      this.archSign = makeArchSign();
      this.signs = {
        cafe: makeSign('카페', 325, 301),
        cafe2: makeSign('커피', 25, 302),
        mart: makeSign('편의점', 182, 303),
        karaoke: makeSign('노래방', 290, 304),
        chicken: makeSign('치킨', 28, 305),
        pharmacy: makeSign('약국', 145, 306),
        pc: makeSign('PC방', 214, 307),
        beer: makeSign('맥주', 26, 308),
        bunsik: makeSign('분식', 352, 309),
        meat: makeSign('고기', 6, 310),
        // 인계동 core line-up
        box: makeSign('인계동박스', 48, 311),
        pocha: makeSign('수원포차', 36, 312),
        gogi: makeSign('고기집', 4, 313),
        galbi: makeSign('수원갈비', 0, 314),
        gamja: makeSign('감자탕', 44, 315),
        ingye: makeSign('인계동', 196, 316),
        suwon: makeSign('수원', 270, 317)
      };
      this.boards = {
        cafe: makeBoard('나혜석 카페', '#f2b23a', '#3a1b0c', 'NAHYE CAFE'),
        mart: makeBoard('편의점', '#13a8a0', '#ffffff', '24H CONVENIENCE'),
        karaoke: makeBoard('노래방', '#b232d0', '#ffffff', 'KARAOKE'),
        chicken: makeBoard('치킨', '#f08a1e', '#2a1206', 'FRIED CHICKEN'),
        bakery: makeBoard('골목 베이커리', '#e9c27a', '#4a2a10', 'BAKERY'),
        pc: makeBoard('PC방', '#2465c8', '#ffffff', 'PC ZONE'),
        pharmacy: makeBoard('약국', '#25a45c', '#ffffff', 'PHARMACY'),
        beer: makeBoard('인계동 맥주', '#f2861f', '#ffffff', 'INGYE BEER'),
        meat: makeBoard('인계동 고기집', '#f5ecda', '#c2261c', 'KOREAN BBQ'),
        box: makeBoard('인계동 박스', '#f7c93d', '#231808', 'INGYE BOX'),
        pocha: makeBoard('수원포차', '#f59c1f', '#2c1206', 'SUWON POCHA'),
        galbi: makeBoard('수원갈비', '#cf2f24', '#fff2dd', 'SUWON GALBI'),
        gamja: makeBoard('24시 감자탕', '#f4bb33', '#251505', '24H GAMJATANG'),
        gogi: makeBoard('인계동 고기집', '#f5ecda', '#c2261c', 'KOREAN BBQ')
      };
      return this;
    }
  };
})();
