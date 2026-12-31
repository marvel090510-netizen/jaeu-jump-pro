/* SANDLINE — core game loop, player, hitscan, AI, waves, aim range, FX, HUD */
(function () {
  'use strict';
  const SL = window.SL;
  const $ = (id) => document.getElementById(id);
  const V3 = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const TAU = Math.PI * 2;
  const smoothAds = (t) => t * t * (3 - 2 * t);
  const skinNow = () => (SL.Skins && SL.Skins.getCurrent) ? SL.Skins.getCurrent() : null;
  const skinSparkPalette = (skin) => (skin && skin.sparkColors && skin.sparkColors.length) ? skin.sparkColors : null;

  // ---------- runtime ----------
  let renderer, scene, camera, map, vmList, maps = {}, mapId = 'sand';
  let state = 'title', mode = 'wave';
  let mobile = false, isLocked = false, lockAt = 0;
  let gameT = 0, lastT = 0, hudT = 0, navTimer = 0, titleAng = 0.6, freezeT = 0;
  let chGap = 8, chKick = 0;   // day4: smoothed dynamic crosshair gap (px) + per-shot kick
  let sens = 1, muted = false, best = null;
  let lastShellSnd = -1000;

  const D = {};
  const player = {
    x: 0, y: 0, z: 16.8, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: true, crouch: false,
    hp: 100, maxHp: 100, armor: 50, maxArmor: 50, r: 0.38, stepH: 0.56, bobT: 0, bobAmt: 0,
    smoothY: 0, kickP: 0, kickPV: 0, kickY: 0, kickYV: 0, roll: 0, hurtT: 0, dead: false
  };
  const input = { up: false, down: false, left: false, right: false, jump: false, slow: false, crouchKey: false, fire: false, joyX: 0, joyY: 0, lookDX: 0, lookDY: 0 };
  const wp = {
    idx: 0, ammo: [25, 30, 6, 5, 15], cooldown: 0, reloading: false, reloadT: 0, reloadSndIn: false, reloadSndOut: false, reloadSndRack: false,
    swapT: 0, swapDur: 0.36, pending: -1, adsT: 0, adsHeld: false, adsToggle: false, adsPrev: false,
    bloom: 0, kick: 0, kickV: 0, kickRot: 0, kickRotV: 0, pumpT: 0, boltT: 0
  };
  const shake = { power: 0, x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 };
  const enemies = [];
  const wave = { n: 0, queue: [], spawnT: 0, interT: 1.6, state: 'inter', shots: 0, hits: 0, kills: 0, heads: 0 };
  const aim = { kills: 0, goal: 30, time: 0, started: false, shots: 0, hits: 0, heads: 0, target: null, respawnT: 0.4, done: false, lastSpot: null };
  let score = 0, kills = 0, killStamps = [];
  // day7: persistent records, directional damage arcs, dynamic resolution, wave breather stats
  const record = { wave: 0, score: 0, hs: 0 };
  const dynRes = { enabled: false, base: 1, scale: 1, min: 0.72, acc: 0, frames: 0, cool: 0, fps: 60, changes: 0 };
  const dmgArcs = [];
  let waveCardOn = false;
  const RELOAD_C = 2 * Math.PI * 31;                       // reload arc circumference (r=31 in the 76px viewBox)
  const KICK_CLASS = { rifle: 1.0, shotgun: 1.18, sniper: 1.14, pistol: 0.9 };   // day7: recoil kick per weapon class
  const FLASH_CLASS = { rifle: 0.055, shotgun: 0.11, sniper: 0.12, pistol: 0.05 }; // muzzle flash pulse length
  const FLASH_LIGHT = { rifle: 1.0, shotgun: 1.35, sniper: 1.4, pistol: 0.85 };    // muzzle light pulse strength

  // ================= NAV GRID =================
  const nav = { nx: 48, nz: 40, x0: -24, z0: -20, cell: 1, h: [], block: [], dist: [] };

  function buildNav() {
    const { nx, nz, x0, z0, cell } = nav;
    // Ingye-dong has an elevated pedestrian bridge/stairs over the avenue: the 2D flow field is kept at street
    // level (elevated walkable decks & stair treads are ignored for nav; player & bots climb them physically).
    const flat = map.id === 'ingye';
    nav.h = new Float32Array(nx * nz).fill(-99);
    nav.block = new Uint8Array(nx * nz);
    nav.dist = new Int16Array(nx * nz).fill(-1);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const cx = x0 + (i + 0.5) * cell, cz = z0 + (j + 0.5) * cell;
      let g = -99;
      for (const c of map.colliders) {
        if (!c.walkable) continue;
        if (flat && c.maxY > 1.25) continue;
        if (cx < c.minX || cx > c.maxX || cz < c.minZ || cz > c.maxZ) continue;
        if (c.maxY <= 3.2 && c.maxY > g) g = c.maxY;
      }
      if (g < -50) continue;
      // clearance
      let bl = 0;
      const m = 0.32;
      for (const c of map.colliders) {
        if (flat && c.walkable) continue;
        if (c.maxY <= g + 0.36 || c.minY >= g + 1.6) continue;
        if (cx + m > c.minX && cx - m < c.maxX && cz + m > c.minZ && cz - m < c.maxZ) { bl = 1; break; }
      }
      const k = j * nx + i;
      nav.h[k] = g; nav.block[k] = bl;
    }
  }
  function navIdx(x, z) {
    const i = Math.floor((x - nav.x0) / nav.cell), j = Math.floor((z - nav.z0) / nav.cell);
    if (i < 0 || j < 0 || i >= nav.nx || j >= nav.nz) return -1;
    return j * nav.nx + i;
  }
  function navOk(a, b) {
    if (b < 0 || nav.h[b] < -50 || nav.block[b] || nav.dist[b] < 0) return false;
    return Math.abs(nav.h[b] - nav.h[a]) <= 0.46;
  }
  function computeFlow(px, pz) {
    const { nx, nz } = nav;
    nav.dist.fill(-1);
    let start = navIdx(px, pz);
    if (start < 0) return;
    if (nav.h[start] < -50) { // nearest valid cell
      let bestK = -1, bd = 9;
      const i0 = Math.floor((px - nav.x0)), j0 = Math.floor((pz - nav.z0));
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
        const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
        const k = j * nx + i; if (nav.h[k] < -50 || nav.block[k]) continue;
        const d = Math.hypot(nav.x0 + (i + 0.5) - px, nav.z0 + (j + 0.5) - pz);
        if (d < bd) { bd = d; bestK = k; }
      }
      if (bestK < 0) return; start = bestK;
    }
    const q = [start]; nav.dist[start] = 0;
    let qi = 0;
    const nb4 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    while (qi < q.length) {
      const k = q[qi++]; const i = k % nx, j = (k / nx) | 0; const d = nav.dist[k];
      for (let n = 0; n < 8; n++) {
        const di = nb4[n][0], dj = nb4[n][1];
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const k2 = jj * nx + ii;
        if (nav.dist[k2] >= 0) continue;
        if (nav.h[k2] < -50 || nav.block[k2] || Math.abs(nav.h[k2] - nav.h[k]) > 0.46) continue;
        if (di && dj) { const a = j * nx + ii, b = jj * nx + i; if (nav.block[a] || nav.block[b] || Math.abs(nav.h[a] - nav.h[k]) > 0.46 || Math.abs(nav.h[b] - nav.h[k]) > 0.46) continue; }
        nav.dist[k2] = d + 1; q.push(k2);
      }
    }
  }
  function flowTarget(e) {
    const { nx, nz } = nav;
    const k = navIdx(e.x, e.z); if (k < 0) return null;
    let best = -1, bestD = nav.dist[k] < 0 ? 9999 : nav.dist[k];
    const i0 = k % nx, j0 = (k / nx) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      const k2 = j * nx + i;
      if (!navOk(k, k2)) continue;
      if (di && dj) { const a = j0 * nx + i, b = j * nx + i0; if (nav.block[a] || nav.block[b] || nav.h[a] < -50 || nav.h[b] < -50 || Math.abs(nav.h[a] - nav.h[k]) > 0.46 || Math.abs(nav.h[b] - nav.h[k]) > 0.46) continue; }
      if (nav.dist[k2] < bestD) { bestD = nav.dist[k2]; best = k2; }
    }
    if (best < 0) return null;
    return { x: nav.x0 + ((best % nx) + 0.5) * nav.cell, z: nav.z0 + (((best / nx) | 0) + 0.5) * nav.cell };
  }

  // ================= COLLISION =================
  function collidesCircle(x, y, z, r, h, stepH) {
    const cs = map.colliders;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (c.maxY <= y + stepH + 0.001) continue;
      if (c.minY >= y + h) continue;
      const cx = clamp(x, c.minX, c.maxX), cz = clamp(z, c.minZ, c.maxZ);
      const dx = x - cx, dz = z - cz;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }
  function groundAt(x, z, yFrom, stepH) {
    let g = -99;
    const cs = map.colliders;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (!c.walkable) continue;
      if (x < c.minX - 0.02 || x > c.maxX + 0.02 || z < c.minZ - 0.02 || z > c.maxZ + 0.02) continue;
      if (c.maxY <= yFrom + stepH + 0.001 && c.maxY > g) g = c.maxY;
    }
    return g;
  }
  function rayBox(o, d, c, maxT) {
    let tmin = 0, tmax = maxT, axis = -1;
    // X
    if (Math.abs(d.x) < 1e-8) { if (o.x < c.minX || o.x > c.maxX) return null; }
    else {
      const inv = 1 / d.x; let t1 = (c.minX - o.x) * inv, t2 = (c.maxX - o.x) * inv;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      if (t1 > tmin) { tmin = t1; axis = 0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    // Y
    if (Math.abs(d.y) < 1e-8) { if (o.y < c.minY || o.y > c.maxY) return null; }
    else {
      const inv = 1 / d.y; let t1 = (c.minY - o.y) * inv, t2 = (c.maxY - o.y) * inv;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      if (t1 > tmin) { tmin = t1; axis = 1; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    // Z
    if (Math.abs(d.z) < 1e-8) { if (o.z < c.minZ || o.z > c.maxZ) return null; }
    else {
      const inv = 1 / d.z; let t1 = (c.minZ - o.z) * inv, t2 = (c.maxZ - o.z) * inv;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
      if (t1 > tmin) { tmin = t1; axis = 2; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    if (tmin <= 0.001 || tmin >= maxT || axis < 0) return null;
    let nx = 0, ny = 0, nz = 0;
    if (axis === 0) nx = d.x > 0 ? -1 : 1;
    else if (axis === 1) ny = d.y > 0 ? -1 : 1;
    else nz = d.z > 0 ? -1 : 1;
    return { t: tmin, nx, ny, nz };
  }
  function rayWorld(o, d, maxT) {
    let best = maxT, hit = false, nx = 0, ny = 0, nz = 0;
    const cs = map.colliders;
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      // quick reject by distance to box center
      const cx = (c.minX + c.maxX) * 0.5, cz = (c.minZ + c.maxZ) * 0.5;
      const rad = Math.hypot(c.maxX - c.minX, c.maxZ - c.minZ) * 0.5 + 0.5;
      const tcx = (cx - o.x) * d.x + (cz - o.z) * d.z;
      if (tcx < -rad || tcx > best + rad) continue;
      const dx = o.x + d.x * clamp(tcx, 0, best) - cx, dz = o.z + d.z * clamp(tcx, 0, best) - cz;
      if (dx * dx + dz * dz > rad * rad + 8) continue;
      const r = rayBox(o, d, c, best);
      if (r) { best = r.t; hit = true; nx = r.nx; ny = r.ny; nz = r.nz; }
    }
    return hit ? { hit: true, t: best, nx, ny, nz } : { hit: false, t: maxT };
  }
  function raySphere(o, d, c, r) {
    const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
    const b = ox * d.x + oy * d.y + oz * d.z;
    const cc = ox * ox + oy * oy + oz * oz - r * r;
    const disc = b * b - cc;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t > 0 ? t : null;
  }
  function slab(o, d, x0, y0, z0, x1, y1, z1) {
    let tmin = 0, tmax = 9999;
    if (Math.abs(d.x) < 1e-8) { if (o.x < x0 || o.x > x1) return null; }
    else { let t1 = (x0 - o.x) / d.x, t2 = (x1 - o.x) / d.x; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return null; }
    if (Math.abs(d.y) < 1e-8) { if (o.y < y0 || o.y > y1) return null; }
    else { let t1 = (y0 - o.y) / d.y, t2 = (y1 - o.y) / d.y; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return null; }
    if (Math.abs(d.z) < 1e-8) { if (o.z < z0 || o.z > z1) return null; }
    else { let t1 = (z0 - o.z) / d.z, t2 = (z1 - o.z) / d.z; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; if (tmin > tmax) return null; }
    return tmin > 0.001 ? tmin : null;
  }
  const _lo = new V3(), _ld = new V3(), _head = new V3();
  function rayEnemy(e, o, d) {
    const c = Math.cos(e.rotY), s = Math.sin(e.rotY);
    const wx = o.x - e.x, wy = o.y - e.y, wz = o.z - e.z;
    _lo.set(wx * c - wz * s, wy, wx * s + wz * c);
    _ld.set(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
    const H = e.model.hit, B = e.model.bulk;
    _head.set(0, H.headY, 0);
    const tHead = raySphere(_lo, _ld, _head, H.headR * 1.06);
    const bt = slab(_lo, _ld, -H.bodyHalf.x, 0, -H.bodyHalf.z, H.bodyHalf.x, H.bodyY + H.bodyHalf.y, H.bodyHalf.z);
    if (tHead !== null && (bt === null || tHead <= bt + 0.08)) return { t: tHead, part: 'head' };
    if (bt !== null) return { t: bt, part: 'body' };
    return null;
  }
  function hasLOS(e) {
    const B = e.model.bulk;
    const o = new V3(e.x, e.y + 1.5 * B, e.z);
    const t = new V3(player.x, player.y + (player.crouch ? 0.8 : 1.3), player.z);
    const d = t.sub(o); const dist = d.length(); d.divideScalar(dist);
    const wh = rayWorld(o, d, dist);
    return !(wh.hit && wh.t < dist - 0.45);
  }

  // ================= FX =================
  const fx = { spark: null, dust: null, tracers: [], decals: [], decalI: 0, casings: [], debris: [], flashes: [], rings: [], chunk: [], chunkI: 0 };
  let flashTex, dotTex;

  function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; }

  function initFx() {
    dotTex = canvasTex(64, 64, (x, w) => {
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, w);
    });
    flashTex = canvasTex(128, 128, (x, w) => {
      x.translate(64, 64);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 60);
      g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.25, 'rgba(255,200,90,0.95)'); g.addColorStop(1, 'rgba(255,120,20,0)');
      x.fillStyle = g;
      for (let i = 0; i < 7; i++) {
        x.rotate(TAU / 7 + 0.3);
        x.beginPath(); x.moveTo(0, -7); x.lineTo(62, 0); x.lineTo(0, 7); x.closePath(); x.fill();
      }
      x.beginPath(); x.arc(0, 0, 22, 0, TAU); x.fill();
    });

    fx.spark = makePoints(420, 0.085, THREE.AdditiveBlending);
    fx.dust = makePoints(160, 0.14, THREE.NormalBlending);

    // tracers pool
    const tg = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; m.frustumCulled = false; scene.add(m);
      fx.tracers.push({ mesh: m, t: 0, life: 0.05 });
    }
    // decals pool
    const dg = new THREE.PlaneGeometry(0.26, 0.26);
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(dg, new THREE.MeshBasicMaterial({ map: SL.Tex.hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      m.visible = false; scene.add(m); fx.decals.push(m);
    }
    // casings pool
    const cg = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0xd9a63a, metalness: 0.75, roughness: 0.35 }));
      m.visible = false; scene.add(m);
      fx.casings.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, life: 0 });
    }
    // debris chunks pool (death fragments)
    const dcol = [0x2d3138, 0xff6a5e, 0xffa030, 0x3d4856, 0xb46bff];
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: dcol[i % dcol.length], roughness: 0.55, metalness: 0.4 }));
      m.visible = false; scene.add(m);
      fx.chunk.push({ mesh: m, active: false, vx: 0, vy: 0, vz: 0, ax: 0, ay: 0, az: 0, life: 0, size: 0.1 });
    }
    // muzzle flashes pool
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const pm = new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const p1 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pm);
      const p2 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pm); p2.rotation.y = Math.PI / 2;
      const p3 = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pm); p3.rotation.x = Math.PI / 2;
      g.add(p1); g.add(p2); g.add(p3);
      const light = new THREE.PointLight(0xffb45c, 0, 9, 2);
      g.add(light);
      // keep the flash group & its point light permanently in the scene (intensity 0 when idle) so the
      // renderer never has to recompile every material when a shot adds/removes a light.
      p1.visible = p2.visible = p3.visible = false;
      scene.add(g);
      fx.flashes.push({ group: g, light, mat: pm, planes: [p1, p2, p3], t: 0, life: 0.055 });
    }
    // spawn rings
    const rg = new THREE.TorusGeometry(0.85, 0.07, 8, 30);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x4ff2e6, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m);
      fx.rings.push({ mesh: m, t: 0, life: 0.6 });
    }
  }

  function makePoints(max, size, blending) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setDrawRange(0, 0);
    const mat = new THREE.PointsMaterial({ size, map: dotTex || null, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, blending, sizeAttenuation: true });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    return { pts, geo, pos, col, data: new Array(max).fill(null), max, rr: 0 };
  }
  function emitP(sys, x, y, z, vx, vy, vz, life, r, g, b, grav, drag, size) {
    let slot = -1;
    for (let n = 0; n < 10; n++) { sys.rr = (sys.rr + 1) % sys.max; if (sys.data[sys.rr] === null) { slot = sys.rr; break; } }
    if (slot < 0) { slot = sys.rr; }
    sys.data[slot] = { x, y, z, vx, vy, vz, life, max: life, r, g, b, grav: grav || 0, drag: drag || 0 };
  }
  function updatePoints(sys, dt) {
    let n = 0;
    for (let i = 0; i < sys.max; i++) {
      const p = sys.data[i]; if (!p) continue;
      p.life -= dt; if (p.life <= 0) { sys.data[i] = null; continue; }
      p.vy -= p.grav * dt; const dr = 1 - p.drag * dt;
      p.vx *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const f = Math.max(0, p.life / p.max);
      sys.pos[n * 3] = p.x; sys.pos[n * 3 + 1] = p.y; sys.pos[n * 3 + 2] = p.z;
      sys.col[n * 3] = p.r * f; sys.col[n * 3 + 1] = p.g * f; sys.col[n * 3 + 2] = p.b * f;
      n++;
    }
    sys.geo.setDrawRange(0, n);
    sys.geo.attributes.position.needsUpdate = true;
    sys.geo.attributes.color.needsUpdate = true;
  }
  function hexRGB(h) { return [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255]; }
  function burst(pos, n, o) {
    o = o || {};
    const cols = o.colors || [0xffffff]; const sp = o.speed || 3;
    for (let i = 0; i < n; i++) {
      let dx = rand(-1, 1), dy = rand(-1, 1), dz = rand(-1, 1);
      if (o.dir) { const sd = o.spread || 0.7; dx = o.dir.x + dx * sd; dy = o.dir.y + dy * sd; dz = o.dir.z + dz * sd; }
      const l = Math.hypot(dx, dy, dz) || 1; const v = sp * rand(0.3, 1);
      const c = hexRGB(cols[(Math.random() * cols.length) | 0]);
      emitP(o.dust ? fx.dust : fx.spark, pos.x, pos.y, pos.z, dx / l * v, dy / l * v + (o.up || 0) * rand(0.3, 1), dz / l * v, (o.life || 0.3) * rand(0.6, 1.1), c[0], c[1], c[2], o.grav === undefined ? 6 : o.grav, 1.2);
    }
  }
  function spawnTracer(from, to, color, life, thick, opacity) {
    let tr = null;
    for (const t of fx.tracers) if (t.t <= 0) { tr = t; break; }
    if (!tr) tr = fx.tracers[0];
    const len = from.distanceTo(to); if (len < 0.08) return;
    tr.mesh.material.color.setHex(color);
    tr.mesh.position.copy(from); tr.mesh.lookAt(to);
    tr.mesh.scale.set(thick, thick, len);
    tr.mesh.visible = true; tr.t = life || 0.05; tr.life = tr.t; tr.op = opacity || 0.85;
    tr.mesh.material.opacity = tr.op;
  }
  function spawnDecal(p, n) {
    const m = fx.decals[fx.decalI]; fx.decalI = (fx.decalI + 1) % fx.decals.length;
    m.position.set(p.x + n.x * 0.012, p.y + n.y * 0.012, p.z + n.z * 0.012);
    m.lookAt(p.x + n.x, p.y + n.y, p.z + n.z);
    m.rotateZ(Math.random() * TAU);
    m.visible = true;
  }
  function muzzleFlash(pos, scale, color, quat, life, lightBoost) {
    let f = fx.flashes.find(x => x.t <= 0) || fx.flashes[0];
    f.group.position.copy(pos);
    f.group.quaternion.copy(quat || camera.quaternion);
    f.group.rotateZ(Math.random() * TAU);
    f.group.scale.setScalar((0.3 + Math.random() * 0.12) * scale);
    f.planes.forEach(pl => { pl.visible = true; });
    f.life = life || 0.06;
    f.lightMax = 5.5 * scale * (lightBoost || 1);
    f.light.color.setHex(color); f.light.intensity = f.lightMax;
    f.mat.color.setHex(color);
    f.t = f.life; f.mat.opacity = 1;
  }
  function ejectCasing(pos, colorHex, sizeArr) {
    let c = null;
    for (const x of fx.casings) if (!x.active) { c = x; break; }
    if (!c) c = fx.casings[0];
    const right = new V3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new V3(0, 1, 0).applyQuaternion(camera.quaternion);
    c.active = true; c.life = 2.6;
    c.mesh.material.color.setHex(colorHex);
    c.mesh.scale.set(sizeArr[0], sizeArr[1], sizeArr[2]);
    c.mesh.position.copy(pos);
    c.vx = right.x * rand(1.2, 2.2) + up.x * rand(0.6, 1.4) + rand(-0.3, 0.3);
    c.vy = right.y * 1.6 + rand(1.2, 2.2);
    c.vz = right.z * rand(1.2, 2.2) + rand(-0.3, 0.3);
    c.rx = rand(-12, 12); c.ry = rand(-12, 12); c.rz = rand(-12, 12);
    c.mesh.visible = true;
  }
  function spawnRing(x, y, z) {
    let r = fx.rings.find(q => q.t <= 0) || fx.rings[0];
    r.mesh.position.set(x, y + 0.06, z); r.t = r.life; r.mesh.visible = true; r.mesh.scale.setScalar(0.4);
  }
  function chunkBurst(pos, n, colorHex) {
    for (let i = 0; i < n; i++) {
      const c = fx.chunk[fx.chunkI]; fx.chunkI = (fx.chunkI + 1) % fx.chunk.length;
      c.active = true; c.life = rand(1.2, 1.9);
      c.size = rand(0.06, 0.15);
      if (colorHex) c.mesh.material.color.setHex(colorHex);
      c.mesh.scale.setScalar(c.size);
      c.mesh.position.set(pos.x, pos.y, pos.z);
      c.vx = rand(-3, 3); c.vy = rand(1.5, 5); c.vz = rand(-3, 3);
      c.ax = rand(-9, 9); c.ay = rand(-9, 9); c.az = rand(-9, 9);
      c.mesh.visible = true;
    }
  }
  function detachPart(e, part, power) {
    if (!part || !part.parent) return;
    scene.attach(part);
    const dx = e.x - player.x, dz = e.z - player.z; const l = Math.hypot(dx, dz) || 1;
    fx.debris.push({
      obj: part, vx: dx / l * power * rand(0.6, 1.2) + rand(-1.2, 1.2), vy: rand(2.4, 4.4) * power * 0.6, vz: dz / l * power * rand(0.6, 1.2) + rand(-1.2, 1.2),
      ax: rand(-8, 8), ay: rand(-8, 8), az: rand(-8, 8), life: 1.9, max: 1.9, baseScale: 1
    });
  }
  function updateFx(dt) {
    updatePoints(fx.spark, dt); updatePoints(fx.dust, dt);
    for (const t of fx.tracers) {
      if (t.t > 0) { t.t -= dt; if (t.t <= 0) { t.mesh.visible = false; } else { t.mesh.material.opacity = t.op * (t.t / t.life); } }
    }
    for (const f of fx.flashes) {
      if (f.t > 0) { f.t -= dt; if (f.t <= 0) { f.planes.forEach(pl => { pl.visible = false; }); f.light.intensity = 0; } else { const k = f.t / f.life; f.light.intensity = (f.lightMax || 5.5) * k * k; f.mat.opacity = k; } }
    }
    for (const r of fx.rings) {
      if (r.t > 0) { r.t -= dt; const k = r.t / r.life; if (r.t <= 0) r.mesh.visible = false; else { r.mesh.scale.setScalar(0.4 + (1 - k) * 1.6); r.mesh.material.opacity = k * 0.9; } }
    }
    for (const c of fx.casings) {
      if (!c.active) continue;
      c.life -= dt; if (c.life <= 0) { c.active = false; c.mesh.visible = false; continue; }
      c.vy -= 11 * dt;
      const p = c.mesh.position; p.x += c.vx * dt; p.y += c.vy * dt; p.z += c.vz * dt;
      if (p.y < player.y + 0.02 && c.vy < 0) { p.y = player.y + 0.02; c.vy *= -0.3; c.vx *= 0.5; c.vz *= 0.5; c.rx *= 0.4; c.rz *= 0.4; }
      c.mesh.rotation.x += c.rx * dt; c.mesh.rotation.y += c.ry * dt; c.mesh.rotation.z += c.rz * dt;
    }
    for (const c of fx.chunk) {
      if (!c.active) continue;
      c.life -= dt; if (c.life <= 0) { c.active = false; c.mesh.visible = false; continue; }
      c.vy -= 15 * dt;
      const p = c.mesh.position; p.x += c.vx * dt; p.y += c.vy * dt; p.z += c.vz * dt;
      if (p.y < 0.05 && c.vy < 0) { p.y = 0.05; c.vy *= -0.35; c.vx *= 0.6; c.vz *= 0.6; c.ax *= 0.5; c.az *= 0.5; }
      c.mesh.rotation.x += c.ax * dt; c.mesh.rotation.y += c.ay * dt; c.mesh.rotation.z += c.az * dt;
    }
    for (let i = fx.debris.length - 1; i >= 0; i--) {
      const d = fx.debris[i]; d.life -= dt;
      if (d.life <= 0) { scene.remove(d.obj); fx.debris.splice(i, 1); continue; }
      d.vy -= 14 * dt;
      const p = d.obj.position; p.x += d.vx * dt; p.y += d.vy * dt; p.z += d.vz * dt;
      if (p.y < 0.15 && d.vy < 0) { p.y = 0.15; d.vy *= -0.3; d.vx *= 0.5; d.vz *= 0.5; d.ax *= 0.4; d.ay *= 0.4; d.az *= 0.4; }
      d.obj.rotation.x += d.ax * dt; d.obj.rotation.y += d.ay * dt; d.obj.rotation.z += d.az * dt;
      if (d.life < 0.35) d.obj.scale.multiplyScalar(Math.max(0.001, 1 - dt * 6));
    }
  }

  // ================= ENEMIES =================
  const ECOL = {
    rifle: { muzzle: 0xff4a3a, spark: [0xff6a4a, 0xffb060, 0xffffff], armor: false },
    rusher: { muzzle: 0xffa030, spark: [0xffa030, 0xffd080, 0xffffff], armor: false },
    heavy: { muzzle: 0xc080ff, spark: [0xb46bff, 0xe0b0ff, 0xffffff], armor: true },
    boss: { muzzle: 0xffa030, spark: [0xffb03a, 0xffe0a0, 0xffffff], armor: true }
  };
  function spawnEnemy(type, x, y, z, opts) {
    opts = opts || {};
    const model = SL.EnemyModel.create(type);
    model.root.position.set(x, y, z);
    scene.add(model.root);
    const sp = model.spec, B = model.bulk;
    const hpBase = sp.hp * (opts.hpMul || 1);
    const hasArmor = type === 'heavy' || type === 'boss';
    let hp = hasArmor ? hpBase * 0.44 : hpBase, armor = hasArmor ? hpBase * 0.56 : 0;
    if (opts.target) { hp = 24; armor = 0; }
    if (model.bar) {
      model.root.remove(model.bar); scene.add(model.bar);
      model.bar.visible = true; model.setBar(1);
      model.bar.position.set(x, y + 2.32 * B + 0.12, z);
    }
    const e = {
      type, model, spec: sp, bulk: B, x, y, z, rotY: Math.atan2(player.x - x, player.z - z),
      hp, maxHp: hasArmor ? hpBase * 0.44 : hpBase, armor, maxArmor: hasArmor ? hpBase * 0.56 : 0,
      radius: 0.36 * B, alive: true, flash: 0, kbx: 0, kbz: 0, atkT: rand(0.7, 1.5), burst: 0, burstT: 0, speedMul: 1,
      tele: 0, teleMax: 0, telePulse: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1, strafeT: rand(0.8, 2.2), losT: 0, los: false,
      walkSpeed: 0, ai: !opts.target, target: !!opts.target, aimSpot: null, t: Math.random() * 6, deadT: 0,
      score: type === 'boss' ? 1000 : type === 'heavy' ? 250 : type === 'rusher' ? 120 : 100, dieFlash: 0
    };
    enemies.push(e);
    return e;
  }
  function clearEnemies() {
    for (const e of enemies) {
      if (e.model.bar) scene.remove(e.model.bar);
      scene.remove(e.model.root);
    }
    enemies.length = 0;
    while (fx.debris.length) { scene.remove(fx.debris.pop().obj); }
  }
  function moveEnemy(e, dx, dz, dt) {
    const r = e.radius * 0.72, h = 1.7 * e.model.bulk;
    if (!collidesCircle(e.x + dx, e.y, e.z, r, h, 0.56)) e.x += dx;
    if (!collidesCircle(e.x, e.y, e.z + dz, r, h, 0.56)) e.z += dz;
    const bb = map.bounds; e.x = clamp(e.x, bb.minX + 0.2, bb.maxX - 0.2); e.z = clamp(e.z, bb.minZ + 0.2, bb.maxZ - 0.2);
    const gy = groundAt(e.x, e.z, e.y + 0.35, 0.6);
    if (gy > -50) e.y = lerp(e.y, gy, Math.min(1, dt * 14));
  }

  function updateEnemies(dt) {
    navTimer -= dt;
    if (navTimer <= 0) { computeFlow(player.x, player.z); navTimer = 0.3; }
    const px = player.x, pz = player.z, py = player.y + (player.crouch ? 0.85 : 1.35);
    const speedMul = 1 + Math.min(0.35, (mode === 'wave' ? wave.n : 1) * 0.022);
    const dmgMul = 1 + Math.min(0.5, (mode === 'wave' ? wave.n : 1) * 0.04);

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i]; const m = e.model; const B = e.bulk;
      if (!e.alive) {
        e.deadT += dt;
        m.body.rotation.x = lerp(m.body.rotation.x, -1.48, Math.min(1, dt * 9));
        if (e.deadT > 0.9) m.root.position.y = e.y - Math.min(0.7, (e.deadT - 0.9) * 0.7);
        if (e.deadT > 1.5) { scene.remove(m.root); enemies.splice(i, 1); }
        continue;
      }
      if (e.flash > 0) e.flash -= dt * 7;

      const dx = px - e.x, dz = pz - e.z, dist = Math.hypot(dx, dz) || 0.001;
      const nx = dx / dist, nz = dz / dist;

      if (e.target) {
        // aim range target: static or sliding on axis, always faces player
        const sp = e.aimSpot;
        if (sp && sp.move) {
          e.t += dt;
          const w = sp.move / Math.max(0.8, sp.range);
          const off = Math.sin(e.t * w + e.phase0) * sp.range;
          if (sp.axis === 'x') { e.x = sp.x + off; e.z = sp.z; } else { e.x = sp.x; e.z = sp.z + off; }
        }
        const tr = Math.atan2(px - e.x, pz - e.z);
        e.rotY = angleLerp(e.rotY, tr, Math.min(1, dt * 10));
        m.root.position.set(e.x, e.y, e.z); m.root.rotation.y = e.rotY;
        if (e.flash > 0.01) { m.setFlash(Math.min(1.2, e.flash)); e.glowOn = true; }
        else if (e.glowOn) { m.setFlash(0); e.glowOn = false; }
        m.animate(dt, 0, true);
        continue;
      }

      if (Math.abs(e.kbx) > 0.02 || Math.abs(e.kbz) > 0.02) {
        moveEnemy(e, e.kbx * dt, e.kbz * dt, dt);
        e.kbx *= Math.pow(0.0005, dt); e.kbz *= Math.pow(0.0005, dt);
      }
      e.losT -= dt; if (e.losT <= 0) { e.losT = rand(0.14, 0.24); e.los = hasLOS(e); }
      e.atkT -= dt; e.strafeT -= dt; e.telePulse -= dt;
      if (e.strafeT <= 0) { e.strafeDir *= -1; e.strafeT = rand(0.7, 1.9); }
      // 사격 전 조준 텔레그래프(0.25~0.4초): 총구가 붉게 (헤비/보스는 보라) 빛나며 자세를 고정 → 피할 틈을 준다
      if (e.tele > 0) {
        e.tele -= dt;
        if (e.telePulse <= 0) {
          e.telePulse = 0.075;
          const tc = (e.type === 'heavy' || e.type === 'boss') ? 0xc080ff : 0xff5a3a;
          const mp = new V3(); m.root.updateMatrixWorld(true); m.muzzle.getWorldPosition(mp);
          burst(mp, 3, { colors: [tc, 0xfff0d0], speed: 1.5, life: 0.16, grav: 0 });
        }
        if (e.tele <= 0) {
          e.burst = e.type === 'rifle' ? ((wave.n >= 4 && Math.random() < 0.45) ? 3 : 2) : 3;
          e.burstT = 0.02;
          e.atkT = e.type === 'rifle' ? rand(1.35, 2.2) : rand(1.9, 2.7);
        }
      }
      // day7: 사격 직전 텔레그래프 플래시 — 몸체가 경고색으로 점멸하며 남은 시간만큼 강해진다
      if (e.tele > 0) {
        const tk = 1 - e.tele / Math.max(0.05, e.teleMax);
        const blink = 0.5 + 0.5 * Math.sin((e.teleMax - e.tele) * 42);
        e.teleGlow = 0.2 + 0.5 * tk * (0.55 + 0.45 * blink);
      } else e.teleGlow = 0;
      {
        const hitGlow = e.flash > 0 ? e.flash : 0;
        const gf = Math.max(hitGlow, e.teleGlow);
        if (gf > 0.01) { m.setFlash(Math.min(1.2, gf), e.teleGlow > hitGlow ? [1, 0.34, 0.2] : null); e.glowOn = true; }
        else if (e.glowOn) { m.setFlash(0); e.glowOn = false; }
      }
      if (e.burst > 0) { e.burstT -= dt; if (e.burstT <= 0) { enemyShoot(e, dmgMul); e.burst--; e.burstT = 0.115; } }

      let mvx = 0, mvz = 0, aimFace = false;
      const sp = e.spec.speed * speedMul * (e.speedMul === undefined ? 1 : e.speedMul);
      if (e.type === 'rifle') {
        if (e.los && dist < 30) {
          aimFace = true;
          if (e.tele > 0) {
            // 조준 중: 좌우 스트레이프를 멈추고 거의 제자리에서 조준
            mvx += -nz * e.strafeDir * sp * 0.10; mvz += nx * e.strafeDir * sp * 0.10;
          } else {
            if (dist < 6.5) { mvx -= nx * sp; mvz -= nz * sp; }
            else if (dist > 19) { mvx += nx * sp * 0.75; mvz += nz * sp * 0.75; }
            // 거리별 스트레이프: 근거리일수록 넓고 빠르게, 원거리일수록 잔발
            const strafeK = dist < 8 ? 1.02 : dist < 15 ? 0.80 : 0.58;
            mvx += -nz * e.strafeDir * sp * strafeK; mvz += nx * e.strafeDir * sp * strafeK;
          }
          if (e.atkT <= 0 && e.burst <= 0 && e.tele <= 0) { e.tele = rand(0.25, 0.4); e.teleMax = e.tele; }
        } else {
          const ft = flowTarget(e);
          if (ft) { const vx = ft.x - e.x, vz = ft.z - e.z, l = Math.hypot(vx, vz) || 1; mvx = vx / l * sp; mvz = vz / l * sp; }
          else { mvx = nx * sp; mvz = nz * sp; }
        }
      } else if (e.type === 'rusher') {
        if (dist < 2.25) {
          aimFace = true;
          if (e.atkT <= 0) { e.atkT = 0.9; enemyMelee(e, dmgMul); }
        } else if (e.los && dist < 9.5) {
          mvx = nx * sp; mvz = nz * sp;
          const wv = Math.sin(gameT * 5 + e.x) * 0.55; mvx += -nz * wv * sp * 0.45; mvz += nx * wv * sp * 0.45;
        } else {
          const ft = flowTarget(e);
          if (ft) { const vx = ft.x - e.x, vz = ft.z - e.z, l = Math.hypot(vx, vz) || 1; mvx = vx / l * sp; mvz = vz / l * sp; }
          else { mvx = nx * sp; mvz = nz * sp; }
        }
      } else { // heavy / boss
        if (e.los && dist < 24) {
          aimFace = true;
          if (e.tele <= 0) {
            if (dist > 15) { mvx += nx * sp * 0.8; mvz += nz * sp * 0.8; }
            else if (dist < 7) { mvx -= nx * sp * 0.55; mvz -= nz * sp * 0.55; }
            mvx += -nz * e.strafeDir * sp * 0.34; mvz += nx * e.strafeDir * sp * 0.34;
          }
          if (e.atkT <= 0 && e.burst <= 0 && e.tele <= 0) { e.tele = rand(0.3, 0.4); e.teleMax = e.tele; }
        } else {
          const ft = flowTarget(e);
          if (ft) { const vx = ft.x - e.x, vz = ft.z - e.z, l = Math.hypot(vx, vz) || 1; mvx = vx / l * sp; mvz = vz / l * sp; }
          else { mvx = nx * sp; mvz = nz * sp; }
        }
      }
      // separation
      for (let j = 0; j < enemies.length; j++) {
        const o = enemies[j]; if (o === e || !o.alive) continue;
        const ox = e.x - o.x, oz = e.z - o.z; const od = Math.hypot(ox, oz);
        const min = (e.radius + o.radius) * 0.95;
        if (od < min && od > 0.001) { const push = (min - od) * 3; mvx += ox / od * push; mvz += oz / od * push; }
      }
      const ml = Math.hypot(mvx, mvz);
      if (ml > sp) { mvx = mvx / ml * sp; mvz = mvz / ml * sp; }

      if (ml > 0.05) {
        const want = aimFace ? Math.atan2(dx, dz) : Math.atan2(mvx, mvz);
        e.rotY = angleLerp(e.rotY, want, Math.min(1, dt * 7));
      } else if (aimFace) {
        e.rotY = angleLerp(e.rotY, Math.atan2(dx, dz), Math.min(1, dt * 9));
      }
      moveEnemy(e, mvx * dt, mvz * dt, dt);
      e.walkSpeed = lerp(e.walkSpeed, Math.hypot(mvx, mvz), Math.min(1, dt * 10));
      m.root.position.set(e.x, e.y, e.z);
      m.root.rotation.y = e.rotY;
      m.animate(dt, e.walkSpeed, aimFace && e.los);
      if (m.bar) {
        m.bar.position.set(e.x, e.y + 1.72 * B + 0.42, e.z);
        m.bar.quaternion.copy(camera.quaternion);
      }
    }
  }
  function angleLerp(a, b, t) {
    let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a + d * t;
  }
  function enemyShoot(e, dmgMul) {
    const B = e.model.bulk;
    // 실제 3D 총구(muzzle 노드) 월드 좌표에서 트레이서·머즐 플래시가 나가고, 모델 리코일(kickShot)이 함께 튄다
    const from = new V3();
    try {
      if (e.model.muzzle && e.model.muzzle.getWorldPosition) { e.model.root.updateMatrixWorld(true); e.model.muzzle.getWorldPosition(from); }
      else throw 0;
    } catch (err) {
      from.set(e.x + Math.sin(e.rotY) * 0.42 * B, e.y + 1.36 * B, e.z + Math.cos(e.rotY) * 0.42 * B);
    }
    const to = new V3(player.x, player.y + (player.crouch ? 0.78 : 1.18), player.z);
    const dir = to.clone().sub(from); const dist = dir.length(); dir.divideScalar(dist);
    const spread = (e.type === 'heavy' || e.type === 'boss') ? 0.05 : 0.065;
    dir.x += rand(-1, 1) * spread; dir.y += rand(-1, 1) * spread * 0.65; dir.z += rand(-1, 1) * spread; dir.normalize();
    const wh = rayWorld(from, dir, 70);
    // closest approach to player capsule center
    const oc = to.clone().sub(from);
    const tca = oc.dot(dir);
    const closest = from.clone().addScaledVector(dir, tca);
    let hit = tca > 0.6 && closest.distanceTo(to) < 0.52;
    if (hit && wh.hit && wh.t < tca - 0.3) hit = false;
    const endT = hit ? tca : (wh.hit ? wh.t : 45);
    const end = from.clone().addScaledVector(dir, endT);
    const col = ECOL[e.type] ? ECOL[e.type].muzzle : 0xff4a3a;
    spawnTracer(from, end, col, 0.085, e.type === 'heavy' || e.type === 'boss' ? 0.05 : 0.032, 0.95);
    burst(from, 2, { colors: [col, 0xffeecc], speed: 2.2, life: 0.16, grav: 2 });
    try { muzzleFlash(from, (e.type === 'heavy' || e.type === 'boss') ? 0.95 : 0.6, col); } catch (err) { }
    try { if (e.model.kickShot) e.model.kickShot(e.type === 'heavy' || e.type === 'boss' ? 1.2 : 1); } catch (err) { }
    const att = 1 / (1 + dist * dist * 0.012);
    SL.Audio.play('enemyShoot', att);
    if (hit) damagePlayer((e.type === 'heavy' || e.type === 'boss' ? 13 : 8) * dmgMul, from);
  }
  function enemyMelee(e, dmgMul) {
    const from = new V3(e.x, e.y + 1.2 * e.bulk, e.z);
    const to = new V3(player.x, player.y + 1.1, player.z);
    spawnTracer(from, to, 0xffa030, 0.07, 0.05, 0.9);
    burst(from.clone().lerp(to, 0.7), 4, { colors: [0xffa030, 0xffe0a0], speed: 3, life: 0.2 });
    SL.Audio.play('enemyShoot', 0.9);
    if (from.distanceTo(to) < 3.3) damagePlayer(12 * dmgMul, from);
  }
  function damagePlayer(d, from) {
    if (state !== 'playing' || player.dead) return;
    if (player.armor > 0) { const ad = Math.min(player.armor, d * 0.62); player.armor -= ad; player.hp -= (d - ad); }
    else player.hp -= d;
    player.hurtT = 0.55;
    addShake(0.32);
    if (from && typeof from.x === 'number') spawnDamageArc(from);   // day7: directional damage indicator
    SL.Audio.play('hurt');
    if (player.hp <= 0) { player.hp = 0; die(); }
  }
  // day7: directional damage arc around the crosshair (0.65s fade) — stores the source world position
  // and recomputes the screen angle each frame so it stays accurate while the player turns.
  function spawnDamageArc(from) {
    if (!dmgArcs.length) return;
    let seg = null, oldest = null;
    for (const a of dmgArcs) { if (a.t <= 0) { seg = a; break; } if (!oldest || a.t < oldest.t) oldest = a; }
    if (!seg) seg = oldest;
    seg.sx = from.x; seg.sz = from.z; seg.t = seg.life;
    seg.el.style.opacity = '1';
  }
  function updateDamageArcs(dt) {
    for (const a of dmgArcs) {
      if (a.t <= 0) continue;
      a.t -= dt;
      if (a.t <= 0) { a.el.style.opacity = '0'; continue; }
      const dx = a.sx - player.x, dz = a.sz - player.z;
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      const fwd = -dx * sy - dz * cy, right = dx * cy - dz * sy;
      const deg = Math.atan2(right, fwd) * 180 / Math.PI;
      const k = a.t / a.life;
      a.el.style.opacity = Math.pow(k, 1.15).toFixed(2);
      a.el.style.transform = 'rotate(' + deg.toFixed(1) + 'deg) scale(' + (0.94 + 0.10 * (1 - k)).toFixed(3) + ')';
    }
  }
  function die() {
    player.dead = true; state = 'dead';
    input.fire = false;
    updateRecordScore();
    if (D.waveCard) D.waveCard.classList.remove('show'); waveCardOn = false;
    if (D.comboBox) D.comboBox.classList.remove('show');
    if (D.reloadArc) D.reloadArc.classList.remove('show');
    document.body.classList.remove('lowhp');
    if (document.exitPointerLock) document.exitPointerLock();
    SL.Audio.play('buzzer');
    showResult('임무 실패', `
      <div class="rrow"><span>도달 웨이브</span><b>${wave.n}</b></div>
      <div class="rrow"><span>처치</span><b>${kills}</b></div>
      <div class="rrow"><span>점수</span><b>${score.toLocaleString()}</b></div>`, '다시 도전');
  }

  // ================= SHOOTING =================
  const _up = new V3(), _rt = new V3(), _d = new V3();
  function perturb(dir, spread, out) {
    out.copy(dir);
    if (spread <= 0.00001) return out;
    const ref = Math.abs(dir.y) > 0.95 ? _up.set(1, 0, 0) : _up.set(0, 1, 0);
    _rt.crossVectors(dir, ref).normalize();
    const up2x = _rt.y * dir.z - _rt.z * dir.y, up2y = _rt.z * dir.x - _rt.x * dir.z, up2z = _rt.x * dir.y - _rt.y * dir.x;
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * Math.tan(spread);
    const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
    out.x += _rt.x * ca + up2x * sa; out.y += _rt.y * ca + up2y * sa; out.z += _rt.z * ca + up2z * sa;
    return out.normalize();
  }
  function traceShot(origin, dir, res) {
    const wh = rayWorld(origin, dir, 160);
    let bestT = wh.hit ? wh.t : 160;
    res.kind = wh.hit ? 'world' : 'none'; res.t = bestT; res.enemy = null; res.part = null;
    res.normal = wh.hit ? { x: wh.nx, y: wh.ny, z: wh.nz } : null;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]; if (!e.alive) continue;
      // quick reject
      const ex = e.x - origin.x, ez = e.z - origin.z;
      const proj = ex * dir.x + ez * dir.z;
      if (proj < -1 || proj > bestT + 1) continue;
      const hit = rayEnemy(e, origin, dir);
      if (hit && hit.t < bestT) { bestT = hit.t; res.kind = 'enemy'; res.t = hit.t; res.enemy = e; res.part = hit.part; }
    }
    res.point = res.point || new V3();
    res.point.copy(origin).addScaledVector(dir, res.kind === 'none' ? 60 : res.t);
    return res;
  }
  const _res = {};

  function tryFire() {
    if (state !== 'playing') return;
    const def = vmList[wp.idx].def;
    if (wp.swapT > 0 || wp.reloading || wp.cooldown > 0) return;
    if (wp.ammo[wp.idx] <= 0) { if (!wp.autoReloaded) { SL.Audio.play('empty'); wp.autoReloaded = true; } startReload(); return; }
    wp.cooldown = def.interval;
    wp.ammo[wp.idx]--;
    const vmi = vmList[wp.idx];
    const ads = smoothAds(wp.adsT);
    const spread = lerp(def.spread + wp.bloom, def.adsSpread, ads);
    const origin = camera.position.clone();
    const fwd = new V3(0, 0, -1).applyQuaternion(camera.quaternion);
    const camR = new V3(1, 0, 0).applyQuaternion(camera.quaternion);
    const camU = new V3(0, 1, 0).applyQuaternion(camera.quaternion);
    const scopedHide = def.scoped && wp.adsT > 0.55;
    let start;
    if (scopedHide) start = origin.clone().addScaledVector(fwd, 1.2).addScaledVector(camR, 0.1).addScaledVector(camU, -0.08);
    else { start = new V3(); vmi.model.muzzle.getWorldPosition(start); }

    // flash & light (skin-linked colors)
    const skin = skinNow();
    const flashCol = (skin && skin.muzzleColor !== undefined) ? skin.muzzleColor : (def.suppressed ? 0x9ff2ea : 0xffb45c);
    const tracerCol = (skin && skin.tracerColor !== undefined) ? skin.tracerColor : def.tracerColor;
    const skinSparks = skinSparkPalette(skin);
    const shape = def.shape || 'rifle';
    const flashLife = FLASH_CLASS[shape] || 0.06, flashBoost = FLASH_LIGHT[shape] || 1;
    const flashScale = def.flash * (shape === 'shotgun' || shape === 'sniper' ? 1.22 : 1);
    muzzleFlash(start, flashScale, flashCol, null, flashLife, flashBoost);
    if (!def.suppressed) { const lp = new V3(); vmi.model.muzzle.getWorldPosition(lp); muzzleFlash(lp, flashScale, flashCol, null, flashLife, flashBoost); }

    // casing (+ 6차-A recorded CC0 casing tinkle, tiny cooldown so rapid fire never stacks it)
    const ep = new V3(); vmi.model.eject.getWorldPosition(ep);
    ejectCasing(ep, def.id === 'longsight' ? 0xcfb066 : 0xd9b662, def.casing);
    if (performance.now() - lastShellSnd > 55) { lastShellSnd = performance.now(); if (SL.Audio && SL.Audio.play) SL.Audio.play('shell'); }

    // shots
    let hitAny = false, headAny = false, killedAny = false;
    const isAim = mode === 'aim';
    if (isAim) { aim.shots++; if (!aim.started) aim.started = true; }
    for (let p = 0; p < def.pellets; p++) {
      const dir = perturb(fwd, spread * (def.pellets > 1 ? rand(0.7, 1.15) : 1), _d);
      traceShot(origin, dir, _res);
      // tracer
      spawnTracer(start, _res.point, tracerCol, def.suppressed ? 0.035 : 0.05, def.shape === 'sniper' ? 0.05 : def.suppressed ? 0.02 : 0.032, def.suppressed ? 0.65 : 0.9);
      if (_res.kind === 'enemy') {
        const e = _res.enemy;
        const isHead = _res.part === 'head';
        let dmg = isHead ? def.head : def.body;
        if (def.falloff) { const f = 1 - clamp((_res.t - def.falloff[0]) / (def.falloff[1] - def.falloff[0]), 0, 1) * (1 - def.falloff[2]); dmg *= f; }
        let toArmor = 0, toHp = 0;
        if (!isHead && e.armor > 0) { toArmor = Math.min(e.armor, dmg); toHp = Math.max(0, dmg - toArmor); }
        else toHp = dmg;
        e.armor -= toArmor; e.hp -= toHp;
        e.flash = 1;
        const kb = (isHead ? 0.35 : 0.9) * (e.type === 'boss' ? 0.15 : e.type === 'heavy' ? 0.4 : 1) * (def.id === 'breacher' ? 9 : def.id === 'longsight' ? 10 : 2.6);
        e.kbx += dir.x * kb; e.kbz += dir.z * kb;
        if (e.model.bar) e.model.setBar(Math.max(0.001, (e.hp + e.armor) / (e.maxHp + e.maxArmor)));
        hitAny = true; if (isHead) headAny = true;
        const ecol = skinSparks || (ECOL[e.type] ? ECOL[e.type].spark : [0xffffff]);
        if (e.hp <= 0) { killEnemy(e, isHead, def, _res); killedAny = true; }
        else {
          hitMarker(isHead, false);
          SL.Audio.play(toArmor > 0 ? 'armorHit' : isHead ? 'headshot' : 'hit');
          if (toArmor > 0 && e.armor <= 0.001 && e.maxArmor > 0) SL.Audio.play('shieldBreak', 0.85);
          if (Math.random() < (isHead ? 0.5 : 0.22)) SL.Audio.play('enemyHurt', 0.55);
          burst(_res.point, isHead ? 9 : 5, { colors: isHead ? [ecol[0], ecol[1] || ecol[0]] : ecol, speed: isHead ? 5 : 3.4, life: 0.3, dir: _res.normal ? _res.normal : dir });
          if (isHead) burst(_res.point, 4, { colors: [ecol[0]], speed: 7.5, life: 0.22 });
          if (toArmor > 0) burst(_res.point, 3, { colors: [0xc090ff, 0xffffff], speed: 4, life: 0.2 });
        }
      } else if (_res.kind === 'world') {
        spawnDecal(_res.point, _res.normal);
        burst(_res.point, def.id === 'breacher' ? 5 : 3, { colors: skinSparks ? [skinSparks[0], 0xffe2b0] : [0xffe2b0, 0xd9c29a], speed: 2.6, life: 0.24, dir: _res.normal, spread: 0.8 });
        burst(_res.point.clone().addScaledVector(_res.normal, 0.05), 2, { colors: [0xcdb68f], speed: 1.2, life: 0.5, dust: true, up: 0.6, grav: 1.2 });
      }
    }
    if (isAim) { if (hitAny) aim.hits++; }
    else { wave.shots++; if (hitAny) wave.hits++; }   // day7: per-wave accuracy stats for the breather card

    // bloom / recoil / shake
    wp.bloom = Math.min(def.bloomMax, wp.bloom + def.bloom);
    chKick = Math.min(16, chKick + (def.pellets > 1 ? 7.5 : 3.6));   // crosshair snaps open on every shot, then converges
    const rk = lerp(1, 0.72, ads);
    const kc = KICK_CLASS[shape] || 1;                               // day7: recoil kick tuned per weapon class
    player.kickPV += def.recoil.pitch * 42 * rk * kc;
    player.pitch += def.recoil.pitch * 0.22 * rk * kc;
    player.kickYV += rand(-1, 1) * def.recoil.yaw * 42 * rk * kc;
    wp.kickV += def.recoil.kick * 34 * rk * kc;
    wp.kickRotV += def.recoil.rot * 30 * rk * kc;
    addShake(def.shake * (def.scoped && ads > 0.5 ? 0.8 : 1));
    SL.Audio.play(def.sound);

    // weapon specific after-fire
    if (def.pumpTime) { wp.pumpT = def.pumpTime; setTimeout(() => { if (state === 'playing') SL.Audio.play('pump'); }, 140); }
    if (def.boltTime) { wp.boltT = def.boltTime; }
    if (def.id === 'longsight' && ads > 0.5) { /* brief bolt cycle */ }

    if (wp.ammo[wp.idx] <= 0) { wp.autoReloadAt = 0.28; }
    updateHUD(0);
  }
  function killEnemy(e, isHead, def, res) {
    e.alive = false; e.deadT = 0;
    if (e.model.bar) { scene.remove(e.model.bar); e.model.bar = null; }
    const p = new V3(e.x, e.y + 1.2 * e.bulk, e.z);
    // bulk debris chunks
    const col = e.type === 'heavy' ? 0xb46bff : e.type === 'boss' ? 0xffb03a : e.type === 'rusher' ? 0xffa030 : 0xff6a5e;
    const skinSparks = skinSparkPalette(skinNow());
    const ecol = skinSparks || (ECOL[e.type] ? ECOL[e.type].spark : [0xffffff]);
    chunkBurst(p, e.type === 'boss' ? 16 : e.type === 'heavy' ? 12 : 7, null);
    burst(p, e.type === 'heavy' || e.type === 'boss' ? 26 : 16, { colors: isHead ? [ecol[0], ecol[1] || ecol[0], 0xff8a4a] : ecol, speed: 5.6, life: 0.5, up: 2.4 });
    burst(new V3(e.x, e.y + 1.55 * e.bulk, e.z), isHead ? 12 : 5, { colors: [ecol[0], ecol[1] || ecol[0]], speed: 7, life: 0.42, up: 1.8 });
    // break apart: detach head & arms
    detachPart(e, e.model.head, 1.5);
    detachPart(e, e.model.armL, 1.3);
    detachPart(e, e.model.armR, 1.3);
    SL.Audio.play('enemyDeath');
    if (isHead) { SL.Audio.play('headshot'); addHeadshots(1); }   // day4: headshot kill layers the metallic TING over the kill chime
    kills++;
    if (mode === 'wave') {
      killStamps.push(gameT); while (killStamps.length && gameT - killStamps[0] > 3.2) killStamps.shift();
      const mk = killStamps.length;
      const combo = 1 + Math.min(4, mk - 1) * 0.5;                     // day7: x1 → x1.5 → x2 → x2.5 → x3
      const gained = Math.round(e.score * (isHead ? 1.5 : 1) * combo);
      score += gained; updateRecordScore();
      wave.kills++; if (isHead) wave.heads++;
      if (mk >= 2) { showMultikill(mk); SL.Audio.play('streak', mk); }
      SL.Audio.play('kill');
      addKillFeed((def ? def.name : 'SANDLINE') + ' ▸ ' + e.spec.eyeName + (isHead ? ' · 헤드샷' : '') + (mk >= 2 ? ' · x' + combo.toFixed(1) : ''));
    } else if (mode === 'aim') {
      aim.kills++; if (isHead) aim.heads++;
      SL.Audio.play('kill');
      if (aim.target === e) aim.target = null;
      aim.respawnT = Math.max(0.22, 0.42 - aim.kills * 0.006);
      if (aim.kills >= aim.goal) finishAim();
    }
    hitMarker(isHead, true);
    showKillConfirm(e, isHead, def);
  }

  // ================= WAVES / AIM =================
  function composeWave(n) {
    const q = []; const total = 5 + n * 2;
    const boss = n % 5 === 0;
    const heavies = n >= 3 ? Math.min(4, 1 + Math.floor((n - 3) / 2)) : 0;
    for (let i = 0; i < heavies; i++) q.push('heavy');
    if (boss) q.push('boss');
    const rest = Math.max(1, total - heavies - (boss ? 3 : 0));
    for (let i = 0; i < rest; i++) {
      if (n === 1) q.push('rifle');
      else if (n === 2) q.push(Math.random() < 0.35 ? 'rusher' : 'rifle');
      else q.push(Math.random() < Math.min(0.5, 0.32 + n * 0.015) ? 'rusher' : 'rifle');
    }
    // interleave heavies/boss so they don't all spawn at once
    const mild = q.filter(t => t === 'rifle' || t === 'rusher');
    const hard = q.filter(t => t === 'heavy' || t === 'boss');
    const out = [];
    for (let i = 0; i < hard.length; i++) {
      const pos = Math.min(mild.length, Math.floor((i + 0.6) * mild.length / (hard.length + 0.4)));
      mild.splice(pos, 0, hard[i]);
    }
    return mild;
  }
  function startWave(n) {
    wave.n = n; wave.queue = composeWave(n); wave.spawnT = 0.6; wave.state = 'fight';
    wave.shots = 0; wave.hits = 0; wave.kills = 0; wave.heads = 0;
    updateRecordWave(n);
    waveCardOn = false; if (D.waveCard) D.waveCard.classList.remove('show');
    SL.Audio.play('waveStart');
    const boss = n % 5 === 0;
    showBanner('WAVE ' + n, boss ? 'BOSS · 샌드 타이탄 출현' : (n === 1 ? '라이플 봇 ' + wave.queue.length + '기' : '적 ' + wave.queue.length + '기 · 점점 강해집니다'));
  }
  function spawnAtPoint(type) {
    const cands = [];
    for (const sp of map.spawns) {
      const k = navIdx(sp.x, sp.z);
      if (k < 0 || nav.dist[k] < 0) continue;
      const d = Math.hypot(sp.x - player.x, sp.z - player.z);
      if (d < 9) continue;
      let close = false;
      for (const e of enemies) if (e.alive && Math.hypot(e.x - sp.x, e.z - sp.z) < 1.6) { close = true; break; }
      if (close) continue;
      const o = new V3(sp.x, sp.y + 1.4, sp.z), t = new V3(player.x, player.y + 1.4, player.z);
      const dd = t.sub(o); const dist = dd.length(); dd.divideScalar(dist);
      const visible = (rayWorld(o, dd, dist).hit === false) || rayWorld(o, dd, dist).t > dist - 0.6;
      const gy = groundAt(sp.x, sp.z, sp.y + 0.3, 0.6);
      if (gy < -50) continue;
      const c = { x: sp.x, y: gy, z: sp.z, score: d + (visible ? -18 : 0) + rand(0, 6) };
      for (let q = 0; q < 2; q++) cands.push(c);
    }
    let pick = cands.length ? cands[(Math.random() * cands.length) | 0] : { x: 0, y: 0, z: -18.4 };
    const hpMul = 1 + Math.min(1.0, (wave.n - 1) * 0.07);
    spawnEnemy(type, pick.x, pick.y, pick.z, { hpMul: type === 'boss' ? hpMul * 1.15 : hpMul });
    spawnRing(pick.x, pick.y, pick.z);
    burst(new V3(pick.x, pick.y + 1.1, pick.z), 12, { colors: [0x4ff2e6, 0xbffff8, 0xffffff], speed: 3.5, life: 0.55, up: 1.6 });
    SL.Audio.play('spawn');
  }
  function updateWave(dt) {
    if (wave.state === 'inter') {
      wave.interT -= dt;
      if (wave.interT <= 0) startWave(wave.n + 1);
      return;
    }
    let alive = 0; for (const e of enemies) if (e.alive) alive++;
    wave.spawnT -= dt;
    const cap = Math.min(11, 5 + wave.n);
    if (wave.queue.length && wave.spawnT <= 0 && alive < cap) {
      const type = wave.queue.shift();
      spawnAtPoint(type);
      wave.spawnT = Math.max(0.32, 0.92 - wave.n * 0.035) * (type === 'boss' ? 2.2 : 1);
    }
    if (wave.queue.length === 0 && alive === 0) {
      const bonus = 250 * wave.n; score += bonus; updateRecordScore();
      const heal = waveClearHeal();
      wave.state = 'inter'; wave.interT = 3.6;
      SL.Audio.play('waveClear'); SL.Audio.play('regen');
      showWaveCard(bonus, heal);
    }
  }
  function spotVisible(sp) {
    const o = new V3(player.x, player.y + (player.crouch ? 1.02 : 1.65), player.z);
    const t = new V3(sp.x, sp.y + 1.70, sp.z);
    const d = t.sub(o); const dist = d.length(); if (dist < 3) return false;
    d.divideScalar(dist);
    const wh = rayWorld(o, d, dist);
    return !(wh.hit && wh.t < dist - 0.7);
  }
  function spawnTarget() {
    let sp = null;
    const vis = map.aimSpots.filter(c => c !== aim.lastSpot && spotVisible(c));
    const pool = vis.length ? vis : map.aimSpots.filter(c => spotVisible(c));
    if (pool.length) sp = pool[(Math.random() * pool.length) | 0];
    if (!sp) {
      for (let t = 0; t < 12; t++) { const c = map.aimSpots[(Math.random() * map.aimSpots.length) | 0]; if (c !== aim.lastSpot) { sp = c; break; } }
    }
    if (!sp) sp = map.aimSpots[0];
    aim.lastSpot = sp;
    const e = spawnEnemy('rifle', sp.x, sp.y, sp.z, { target: true });
    e.aimSpot = sp; e.phase0 = Math.random() * 6; e.hp = 24; e.maxHp = 24; e.armor = 0;
    e.rotY = Math.atan2(player.x - e.x, player.z - e.z);
    aim.target = e;
    spawnRing(sp.x, sp.y, sp.z);
    burst(new V3(sp.x, sp.y + 1.2, sp.z), 10, { colors: [0x4ff2e6, 0xffffff], speed: 3, life: 0.45, up: 1.4 });
    SL.Audio.play('spawn');
  }
  function updateAim(dt) {
    if (aim.respawnT > 0) { aim.respawnT -= dt; if (aim.respawnT <= 0 && aim.kills < aim.goal && !aim.done) spawnTarget(); }
    if (aim.started && !aim.done) aim.time += dt;
    if (!aim.target && aim.respawnT <= 0 && aim.kills < aim.goal && !aim.done && enemies.every(e => !e.alive || !e.target)) { aim.respawnT = 0.25; }
  }
  function finishAim() {
    aim.done = true;
    const t = aim.time; const hs = Math.round(aim.heads / Math.max(1, aim.kills) * 100); const acc = Math.round(aim.hits / Math.max(1, aim.shots) * 100);
    let isRecord = false;
    if (!best || t < best.time) { best = { time: +t.toFixed(2), hs, acc }; isRecord = true; try { localStorage.setItem('sandline.aimBest', JSON.stringify(best)); } catch (err) { } }
    state = 'aimdone';
    input.fire = false;
    if (document.exitPointerLock) document.exitPointerLock();
    SL.Audio.play('waveClear');
    showResult(isRecord ? '신기록!' : '사격장 클리어', `
      <div class="rrow"><span>기록 시간</span><b>${t.toFixed(2)}초</b></div>
      <div class="rrow"><span>헤드샷 비율</span><b>${hs}%</b></div>
      <div class="rrow"><span>명중률</span><b>${acc}%</b></div>
      <div class="rrow small"><span>최고 기록</span><b>${best.time.toFixed(2)}초 · HS ${best.hs}% · 명중 ${best.acc}%</b></div>`, '한 번 더');
  }

  // ================= PLAYER =================
  function updatePlayer(dt) {
    let f = (input.up ? 1 : 0) - (input.down ? 1 : 0) - input.joyY;
    let r = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.joyX;
    const l = Math.hypot(f, r); if (l > 1) { f /= l; r /= l; }
    const def = vmList[wp.idx].def;
    player.crouch = input.crouchKey;
    let speed = 5.3 * def.moveScale;
    if (input.slow) speed *= 0.6;
    if (player.crouch) speed *= 0.46;
    if (wp.adsT > 0.5) speed *= 0.62;
    if (wp.reloading) speed *= 0.93;
    const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
    const wx = (-sy * f + cy * r) * speed, wz = (-cy * f - sy * r) * speed;
    const acc = player.onGround ? 14 : 3.2;
    const k = Math.min(1, dt * acc);
    player.vx = lerp(player.vx, wx, k); player.vz = lerp(player.vz, wz, k);

    if (input.jump && player.onGround) { player.vy = 5.5; player.onGround = false; SL.Audio.play('step'); }
    const h = player.crouch ? 1.2 : 1.8;
    const stepH = player.stepH;
    const nx = player.x + player.vx * dt, nz = player.z + player.vz * dt;
    if (!collidesCircle(nx, player.y, player.z, player.r, h, stepH)) player.x = nx; else player.vx *= 0.2;
    if (!collidesCircle(player.x, player.y, nz, player.r, h, stepH)) player.z = nz; else player.vz *= 0.2;
    const bb = map.bounds; player.x = clamp(player.x, bb.minX, bb.maxX); player.z = clamp(player.z, bb.minZ, bb.maxZ);

    let gy = groundAt(player.x, player.z, player.y, stepH);
    if (player.onGround) {
      if (gy > -50 && gy < player.y - 0.42) { player.onGround = false; player.vy = 0; }
      else if (gy > -50) { player.y = gy; player.vy = 0; }
    }
    if (!player.onGround) {
      player.vy -= 17 * dt; player.y += player.vy * dt;
      const gy2 = groundAt(player.x, player.z, Math.max(player.y, gy + 0.01), stepH);
      if (gy2 > -50 && player.y <= gy2 && player.vy <= 0) { player.y = gy2; player.vy = 0; player.onGround = true; }
    }
    const spd = Math.hypot(player.vx, player.vz);
    if (player.onGround && spd > 0.5) {
      const prev = player.bobT; player.bobT += dt * (3.4 + spd * 1.5);
      player.bobAmt = lerp(player.bobAmt, Math.min(1, spd / 5), dt * 8);
      if (Math.floor(prev / Math.PI) !== Math.floor(player.bobT / Math.PI)) SL.Audio.play('step');
    } else player.bobAmt = lerp(player.bobAmt, 0, dt * 8);
    player.roll = lerp(player.roll, -r * 0.022, Math.min(1, dt * 8));
    player.smoothY = lerp(player.smoothY, player.y, Math.min(1, dt * 16));

    const eyeH = player.crouch ? 1.02 : 1.65;
    const bob = player.onGround ? Math.sin(player.bobT * 2) * 0.032 * player.bobAmt : 0;
    camera.position.set(player.x + shake.x, player.smoothY + eyeH + bob + shake.y, player.z + shake.z);
    camera.rotation.set(player.pitch + player.kickP + shake.pitch, player.yaw + player.kickY + shake.yaw, player.roll + shake.roll);
  }
  function addShake(p) { shake.power = Math.min(1.4, Math.max(shake.power, p)); }
  function updateShake(dt) {
    shake.power *= Math.exp(-dt * 7.5);
    if (shake.power < 0.002) shake.power = 0;
    const p = shake.power;
    shake.x = rand(-1, 1) * p * 0.045; shake.y = rand(-1, 1) * p * 0.045; shake.z = rand(-1, 1) * p * 0.045;
    shake.pitch = rand(-1, 1) * p * 0.022; shake.yaw = rand(-1, 1) * p * 0.022; shake.roll = rand(-1, 1) * p * 0.028;
  }

  // ================= WEAPON =================
  function startReload() {
    if (state !== 'playing') return;
    const def = vmList[wp.idx].def;
    if (wp.reloading || wp.swapT > 0) return;
    if (wp.ammo[wp.idx] >= def.mag) return;
    wp.reloading = true; wp.reloadT = 0; wp.reloadSndIn = false; wp.reloadSndOut = false; wp.reloadSndRack = false; wp.autoReloaded = false;
    wp.adsHeld = false; wp.adsToggle = false;
    if (D.btnAds) D.btnAds.classList.remove('active');
    SL.Audio.play('reloadOut');
  }
  function switchTo(i) {
    if (state !== 'playing') return;
    i = ((i % 5) + 5) % 5;
    if (wp.pending === i) return;
    if (i === wp.idx && wp.swapT <= 0) return;
    const total = Math.max(0.3, vmList[i].def.swap);
    wp.pending = i; wp.swapDur = total; wp.swapT = total;
    wp.reloading = false; wp.reloadT = 0; wp.bloom = 0; wp.adsHeld = false; wp.adsToggle = false;
    if (D.btnAds) D.btnAds.classList.remove('active');
    SL.Audio.play('swap');
    updateWeaponSlots();
  }
  function updateWeapon(dt) {
    if (wp.swapT <= 0) {
      const cur = vmList[wp.idx];
      wp.cooldown = Math.max(0, wp.cooldown - dt);
      if (input.fire) tryFire();
      if (wp.autoReloadAt > 0) { wp.autoReloadAt -= dt; if (wp.autoReloadAt <= 0) { wp.autoReloadAt = 0; startReload(); } }
      if (wp.reloading) {
        wp.reloadT += dt;
        const rDur = cur.def.reload;
        // 4단계 장전 사운드: 탄창 빼기(magOut) → 새 탄창 끼움(magIn) → 노리쇠/펌프 젖힘(boltRack)
        if (!wp.reloadSndOut && wp.reloadT >= rDur * 0.14) { wp.reloadSndOut = true; SL.Audio.play('magOut'); }
        if (!wp.reloadSndIn && wp.reloadT >= rDur * 0.58) { wp.reloadSndIn = true; SL.Audio.play('magIn'); }
        if (!wp.reloadSndRack && wp.reloadT >= rDur * 0.78) { wp.reloadSndRack = true; SL.Audio.play('boltRack'); }
        if (wp.reloadT >= cur.def.reload) { wp.reloading = false; wp.reloadT = 0; wp.ammo[wp.idx] = cur.def.mag; updateWeaponSlots(); }
      }
      if (wp.swapT <= 0 && wp.pending < 0) { /* armed */ }
    } else {
      wp.swapT -= dt;
      if (wp.pending >= 0 && wp.swapT <= wp.swapDur * 0.56) { wp.idx = wp.pending; wp.pending = -1; wp.reloading = false; wp.reloadT = 0; wp.adsT = 0; wp.bloom = 0; wp.pumpT = 0; wp.boltT = 0; wp.cooldown = 0; updateWeaponSlots(); }
      if (wp.swapT < 0) wp.swapT = 0;
    }
    const vm = vmList[wp.idx], def = vm.def;
    const wantAds = (wp.adsHeld || wp.adsToggle) && !wp.reloading && wp.swapT <= 0 && !player.dead;
    if (wantAds !== !!wp.adsPrev) { wp.adsPrev = wantAds; SL.Audio.play(wantAds ? 'adsIn' : 'adsOut'); }
    wp.adsT = lerp(wp.adsT, wantAds ? 1 : 0, Math.min(1, dt * 11));
    if (wp.adsT < 0.012) wp.adsT = 0; if (wp.adsT > 0.988) wp.adsT = 1;
    wp.bloom = Math.max(0, wp.bloom - dt * (0.04 + wp.bloom * 2.6));
    if (wp.pumpT > 0) wp.pumpT = Math.max(0, wp.pumpT - dt);
    if (wp.boltT > 0) wp.boltT = Math.max(0, wp.boltT - dt);
    // reattach hands/pump: left hand part of pump group already
    // springs
    player.kickPV += (-player.kickP * 150 - player.kickPV * 18) * dt; player.kickP += player.kickPV * dt;
    player.kickYV += (-player.kickY * 150 - player.kickYV * 18) * dt; player.kickY += player.kickYV * dt;
    wp.kickV += (-wp.kick * 190 - wp.kickV * 21) * dt; wp.kick += wp.kickV * dt;
    wp.kickRotV += (-wp.kickRot * 190 - wp.kickRotV * 21) * dt; wp.kickRot += wp.kickRotV * dt;

    // ----- viewmodel pose -----
    const a = smoothAds(wp.adsT);
    const scopedHide = def.scoped && wp.adsT > 0.56;
    for (let i = 0; i < vmList.length; i++) vmList[i].holder.visible = (i === wp.idx) && !scopedHide;
    if (!scopedHide) {
      const h = vm.holder, mv = vm.model;
      let px = lerp(def.hip.x, vm.ads.x, a), py = lerp(def.hip.y, vm.ads.y, a), pz = lerp(def.hip.z, vm.ads.z, a);
      let rx = lerp(def.hip.rx || 0, 0, a), ry = lerp(def.hip.ry || 0, 0, a), rz = 0;
      const spd = Math.min(1, Math.hypot(player.vx, player.vz) / 5);
      const bk = (player.onGround ? spd : 0) * (1 - a * 0.82);
      px += Math.sin(player.bobT) * 0.013 * bk;
      py += Math.abs(Math.cos(player.bobT)) * 0.013 * bk - 0.006 * bk;
      const swx = clamp(-input.lookDX * 0.001, -0.035, 0.035) * (1 - a * 0.75);
      const swy = clamp(input.lookDY * 0.001, -0.035, 0.035) * (1 - a * 0.75);
      px += swx; py += swy; ry += swx * 0.9; rx += -swy * 0.6;
      // jump/fall lag
      if (!player.onGround) py -= clamp(player.vy * 0.006, -0.03, 0.03);
      // kick
      pz += wp.kick * 0.11; py += wp.kick * 0.016; rx += wp.kickRot; rz += wp.kick * 0.22;
      // reload
      if (wp.reloading) {
        const r = clamp(wp.reloadT / def.reload, 0, 1);
        const env = Math.sin(Math.PI * Math.min(1, r * 1.04));
        py -= env * 0.17; rx += env * 0.6; rz += env * 0.42; px -= env * 0.05;
        if (mv.mag) {
          const mt = mv.magTravel || 0.36, mr = mv.magRot === undefined ? 0.5 : mv.magRot;
          if (r > 0.1 && r < 0.66) {
            const u = (r - 0.1) / 0.56; const drop = Math.sin(Math.PI * u);
            mv.mag.position.y = mv.magBaseY - drop * mt; mv.mag.visible = drop < 0.93; mv.mag.rotation.x = -drop * mr;
          } else { mv.mag.position.y = mv.magBaseY; mv.mag.visible = true; mv.mag.rotation.x = 0; }
        }
      } else if (mv.mag) { mv.mag.position.y = mv.magBaseY; mv.mag.visible = true; mv.mag.rotation.x = 0; }
      // swap
      if (wp.swapT > 0) {
        const u = clamp(wp.swapT / wp.swapDur, 0, 1); const env = Math.sin(Math.PI * u);
        py -= env * 0.4; rx += env * 0.45; rz += env * 0.15;
      }
      // pump / bolt
      if (mv.pump && def.pumpTime) { const p = clamp(wp.pumpT / def.pumpTime, 0, 1); const env = Math.sin(Math.PI * (1 - p)); mv.pump.position.z = (mv.pumpBaseZ || 0) + env * (mv.pumpTravel || 0.09); }
      if (mv.bolt && def.boltTime) { const p = clamp(wp.boltT / def.boltTime, 0, 1); const env = Math.sin(Math.PI * (1 - p)); mv.bolt.position.z = (mv.boltBaseZ || 0) + env * (mv.boltTravel || 0.075); mv.bolt.rotation.z = (mv.boltBaseRZ || 0) + env * 0.9; }
      h.position.set(px, py, pz); h.rotation.set(rx, ry, rz);
    }
    // fov & scope
    const targetFov = lerp(75, def.adsFov, a);
    if (Math.abs(camera.fov - targetFov) > 0.01) { camera.fov = targetFov; camera.updateProjectionMatrix(); }
    const scoped = def.scoped && wp.adsT > 0.5;
    if (scoped) { D.scope.style.display = 'block'; D.scope.style.opacity = clamp((wp.adsT - 0.5) / 0.4, 0, 1).toFixed(2); }
    else if (D.scope.style.display !== 'none') { D.scope.style.display = 'none'; }
    document.body.classList.toggle('scoped', scoped);
  }

  // ================= HUD =================
  let lastHud = {};
  function setText(el, v) { if (el && lastHud[el.id] !== v) { lastHud[el.id] = v; el.textContent = v; } }
  function hitMarker(head, kill) {
    const h = D.hitmarker; h.classList.remove('show', 'head', 'kill');
    void h.offsetWidth;
    h.classList.add('show'); if (head) h.classList.add('head'); if (kill) h.classList.add('kill');
  }
  // ================= DAY 7 — RECORDS / WAVE CARD / COMBO =================
  function loadRecords() {
    try {
      record.wave = parseInt(localStorage.getItem('sl_best_wave') || '0', 10) || 0;
      record.score = parseInt(localStorage.getItem('sl_best_score') || '0', 10) || 0;
      record.hs = parseInt(localStorage.getItem('sl_total_hs') || '0', 10) || 0;
    } catch (e) { }
    dmgArcs.length = 0;
    if (D.dmgArc) for (const el of D.dmgArc.children) dmgArcs.push({ el: el, t: 0, life: 0.65, sx: 0, sz: 0 });
  }
  function addHeadshots(n) { if (!(n > 0)) return; record.hs += n; try { localStorage.setItem('sl_total_hs', String(record.hs)); } catch (e) { } }
  function updateRecordScore() { if (score > record.score) { record.score = score; try { localStorage.setItem('sl_best_score', String(record.score)); } catch (e) { } } }
  function updateRecordWave(n) { if (n > record.wave) { record.wave = n; try { localStorage.setItem('sl_best_wave', String(record.wave)); } catch (e) { } } }
  function pulseCls(el, cls, ms) {
    if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    clearTimeout(el['__to_' + cls]); el['__to_' + cls] = setTimeout(() => el.classList.remove(cls), ms);
  }
  function waveClearHeal() {
    const h0 = player.hp, a0 = player.armor;
    player.hp = Math.min(player.maxHp, player.hp + 25); player.armor = Math.min(player.maxArmor, player.armor + 25);
    const hpGain = Math.max(0, Math.round(player.hp - h0)), arGain = Math.max(0, Math.round(player.armor - a0));
    if (hpGain + arGain > 0) {
      if (D.healPop) { D.healPop.textContent = '✚ +' + hpGain + '  ◆ +' + arGain; pulseCls(D.healPop, 'go', 1600); }
      pulseCls(D.hpbox, 'recover', 1000);
    }
    return { hpGain: hpGain, arGain: arGain };
  }
  function showWaveCard(bonus, heal) {
    if (!D.waveCard) return;
    const acc = wave.shots > 0 ? Math.round(wave.hits / wave.shots * 100) : 0;
    setText(D.wcTitle, 'WAVE ' + wave.n + ' 클리어');
    setText(D.wcKills, String(wave.kills));
    setText(D.wcHs, String(wave.heads));
    setText(D.wcAcc, acc + '%');
    setText(D.wcBonus, '+' + bonus.toLocaleString());
    setText(D.wcHeal, '✚ +' + heal.hpGain + ' · ◆ +' + heal.arGain);
    if (D.wcBar) D.wcBar.style.transform = 'scaleX(1)';
    if (D.multikill) D.multikill.classList.remove('show');   // breather card takes over the banner slot (no overlap)
    if (D.banner) D.banner.classList.remove('show');
    D.waveCard.classList.add('show');
    waveCardOn = true;
  }
  const MULTI = { 2: '더블 킬', 3: '트리플 킬', 4: '쿼드 킬', 5: '램페이지', 6: '언스토퍼블' };
  let multiTO = 0;
  function showMultikill(n) {
    const t = MULTI[Math.min(6, n)] || '언스토퍼블';
    const el = D.multikill; el.textContent = t; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  let bannerTO = 0;
  function showBanner(title, sub) {
    D.bannerTitle.textContent = title; D.bannerSub.textContent = sub || '';
    D.banner.classList.remove('show'); void D.banner.offsetWidth; D.banner.classList.add('show');
    clearTimeout(bannerTO); bannerTO = setTimeout(() => D.banner.classList.remove('show'), 2100);
  }
  // day4: kill confirmation — compact 처치배지 (처치 + 타깃명 + HEADSHOT) + short red kill flash
  let killConfirmTO = 0;
  function showKillConfirm(e, isHead, def) {
    if (D.killConfirm) {
      const nm = (e && e.spec && e.spec.eyeName) || '';
      if (D.killConfirmName) D.killConfirmName.textContent = nm;
      if (D.killConfirmMeta) D.killConfirmMeta.textContent = isHead ? 'HEADSHOT' : (e && (e.type === 'heavy' || e.type === 'boss') ? e.type.toUpperCase() : '');
      D.killConfirm.classList.toggle('hs', !!isHead);
      D.killConfirm.classList.remove('show'); void D.killConfirm.offsetWidth; D.killConfirm.classList.add('show');
      clearTimeout(killConfirmTO); killConfirmTO = setTimeout(() => D.killConfirm.classList.remove('show'), 900);
    }
    if (D.killFlash) {
      const big = !!isHead || !!(e && (e.type === 'heavy' || e.type === 'boss'));
      D.killFlash.classList.remove('go', 'big'); void D.killFlash.offsetWidth;
      D.killFlash.classList.add('go'); if (big) D.killFlash.classList.add('big');
    }
  }
  function addKillFeed(text) {
    const div = document.createElement('div'); div.className = 'kf'; div.textContent = text;
    D.killfeed.appendChild(div);
    while (D.killfeed.children.length > 4) D.killfeed.removeChild(D.killfeed.firstChild);
    setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 3400);
  }
  function updateWeaponSlots() {
    const slots = D.wSlots.children, ms = D.mWeapons.children;
    for (let i = 0; i < 5; i++) {
      if (slots[i]) {
        slots[i].classList.toggle('active', i === wp.idx || i === wp.pending);
        const num = slots[i].querySelector('.sn'); if (num) setText(num, String(wp.ammo[i]));
      }
      if (ms[i]) ms[i].classList.toggle('active', i === wp.idx || i === wp.pending);
    }
    lastHud = {};
  }
  function updateHUD(dt) {
    if (state !== 'playing') return;
    const def = vmList[wp.idx].def;
    const sp = lerp(def.spread + wp.bloom, def.adsSpread, smoothAds(wp.adsT));
    const spd = Math.min(1, Math.hypot(player.vx, player.vz) / 5);
    if (chKick > 0.01) chKick *= Math.exp(-dt * 15); else chKick = 0;
    const gapTarget = 4 + sp * 560 + spd * 9 + (player.onGround ? 0 : 6) + chKick;
    chGap = lerp(chGap, gapTarget, Math.min(1, dt * 16));
    if (Math.abs(chGap - gapTarget) < 0.08) chGap = gapTarget;
    const gap = Math.round(chGap * 10) / 10;
    const gapStr = gap + 'px';
    if (D.crosshair.style.getPropertyValue('--gap') !== gapStr) D.crosshair.style.setProperty('--gap', gapStr);
    D.crosshair.classList.toggle('hide', (def.scoped && wp.adsT > 0.5) || (wp.adsT > 0.75 && !def.scoped));
    if (player.hurtT > 0) player.hurtT = Math.max(0, player.hurtT - dt);
    let vig = player.hurtT > 0 ? clamp(player.hurtT * 1.8, 0, 0.95) : 0;
    const lowHp = player.hp <= 30 && !player.dead;
    if (lowHp) { const hb = 0.5 + 0.5 * Math.sin(gameT * 8.2); vig = Math.max(vig, 0.30 + 0.34 * hb * hb); }   // day7: heartbeat low-HP pulse
    D.vignette.style.opacity = vig.toFixed(2);
    if (document.body.classList.contains('lowhp') !== lowHp) document.body.classList.toggle('lowhp', lowHp);
    updateDamageArcs(dt);
    // day7: reload progress arc beside the crosshair
    if (D.reloadArc) {
      if (wp.reloading) {
        const rp = clamp(wp.reloadT / def.reload, 0, 1);
        if (D.reloadArcFill) D.reloadArcFill.style.strokeDashoffset = (RELOAD_C * (1 - rp)).toFixed(1);
        D.reloadArc.classList.add('show');
      } else if (D.reloadArc.classList.contains('show')) D.reloadArc.classList.remove('show');
    }
    // day7: wave breather countdown bar
    if (waveCardOn && D.wcBar && wave.state === 'inter') D.wcBar.style.transform = 'scaleX(' + clamp(wave.interT / 3.6, 0, 1).toFixed(3) + ')';
    // day7: killstreak combo chip (bar drains over the 3.2s combo window)
    while (killStamps.length && gameT - killStamps[0] > 3.2) killStamps.shift();
    if (D.comboBox) {
      const showCombo = mode === 'wave' && killStamps.length >= 2;
      if (showCombo) {
        const mk = killStamps.length, combo = 1 + Math.min(4, mk - 1) * 0.5;
        D.comboBox.classList.add('show');
        setText(D.comboMult, 'x' + combo.toFixed(1));
        setText(D.comboCnt, MULTI[Math.min(6, mk)] || '언스토퍼블');
        if (D.comboTime) D.comboTime.style.transform = 'scaleX(' + clamp(1 - (gameT - killStamps[mk - 1]) / 3.2, 0, 1).toFixed(3) + ')';
      } else if (D.comboBox.classList.contains('show')) D.comboBox.classList.remove('show');
    }
    hudT -= dt; if (hudT > 0) return; hudT = 0.07;
    setText(D.hpNum, String(Math.ceil(player.hp)));
    setText(D.arNum, String(Math.ceil(player.armor)));
    D.hpFill.style.width = clamp(player.hp / player.maxHp * 100, 0, 100) + '%';
    D.arFill.style.width = clamp(player.armor / player.maxArmor * 100, 0, 100) + '%';
    setText(D.ammoNum, String(wp.ammo[wp.idx]));
    setText(D.ammoMax, '/ ' + def.mag);
    setText(D.wName, def.name);
    setText(D.wKo, def.ko + (def.suppressed ? ' · 소음' : ''));
    if (wp.reloading) { D.reloadBar.classList.add('show'); D.reloadFill.style.width = clamp(wp.reloadT / def.reload * 100, 0, 100) + '%'; }
    else if (D.reloadBar.classList.contains('show')) D.reloadBar.classList.remove('show');
    const ammoNow = wp.ammo[wp.idx];
    const lowCut = Math.max(1, Math.floor(def.mag * 0.25));
    const critCut = Math.max(1, Math.floor(def.mag * 0.1));
    const isLow = ammoNow <= lowCut;
    D.ammoBox.classList.toggle('low', isLow);
    D.ammoBox.classList.toggle('critical', ammoNow <= critCut);
    D.ammoBox.classList.toggle('reloading', !!wp.reloading);
    if (D.btnReload) D.btnReload.classList.toggle('need-reload', isLow && !wp.reloading);
    if (D.reloadHint) D.reloadHint.setAttribute('aria-hidden', isLow ? 'false' : 'true');
    if (mode === 'wave') {
      setText(D.hudWave, 'WAVE ' + Math.max(1, wave.n));
      let alive = 0; for (const e of enemies) if (e.alive) alive++;
      setText(D.hudEnemy, '남은 적 ' + (alive + wave.queue.length));
      setText(D.hudScore, String(score));
      D.hudScoreBox.style.display = ''; D.hudAimBox.style.display = 'none';
    } else {
      setText(D.hudAimKills, aim.kills + ' / ' + aim.goal);
      setText(D.hudAimTime, aim.time.toFixed(1) + 's');
      setText(D.hudAimHs, (aim.kills ? Math.round(aim.heads / aim.kills * 100) : 0) + '%');
      D.hudScoreBox.style.display = 'none'; D.hudAimBox.style.display = '';
      setText(D.hudWave, 'AIM RANGE');
      setText(D.hudEnemy, '30킬 타임어택');
    }
    // slot ammo numbers
    const slots = D.wSlots.children;
    for (let i = 0; i < 5; i++) if (slots[i]) { const n = slots[i].querySelector('.sn'); if (n && lastHud['sn' + i] !== String(wp.ammo[i])) { lastHud['sn' + i] = String(wp.ammo[i]); n.textContent = wp.ammo[i]; } }
  }

  // ================= RESULT / PAUSE / TITLE =================
  function showResult(title, html, btnText) {
    D.resTitle.textContent = title; D.resBody.innerHTML = html; D.btnAgain.textContent = btnText;
    D.result.classList.add('show'); D.hud.classList.remove('show');
  }
  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused'; input.fire = false;
    D.pause.classList.add('show');
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
  }
  function resumeGame() {
    if (state !== 'paused') return;
    D.pause.classList.remove('show'); state = 'playing'; lastT = performance.now();
    SL.Audio.play('uiBack');
    if (!mobile) requestLock();
  }
  function goTitle() {
    state = 'title'; mode = 'wave';
    try { SL.Audio.play('uiBack'); } catch (e) { }
    clearEnemies();
    if (D.waveCard) D.waveCard.classList.remove('show'); waveCardOn = false;
    if (D.comboBox) D.comboBox.classList.remove('show');
    if (D.reloadArc) D.reloadArc.classList.remove('show');
    if (D.healPop) D.healPop.classList.remove('go');
    document.body.classList.remove('lowhp');
    for (const a of dmgArcs) { a.t = 0; a.el.style.opacity = '0'; }
    if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
    D.pause.classList.remove('show'); D.result.classList.remove('show'); D.hud.classList.remove('show');
    D.title.classList.add('show');
    for (const vm of vmList) vm.holder.visible = false;
    D.scope.style.display = 'none';
    camera.fov = 68; camera.updateProjectionMatrix();
    updateBestTitle();
  }
  function updateBestTitle() {
    if (!D.bestTitle) return;
    const parts = [];
    if (record.wave > 0 || record.score > 0 || record.hs > 0) {
      parts.push('최고 웨이브 ' + record.wave + ' · 최고 점수 ' + record.score.toLocaleString() + ' · 누적 헤드샷 ' + record.hs);
    }
    if (best) parts.push('사격장 ' + best.time.toFixed(2) + '초 · 헤드샷 ' + best.hs + '% · 명중 ' + best.acc + '%');
    D.bestTitle.textContent = parts.join('  |  ');
  }
  function startPlay() {
    clearEnemies();
    player.x = map.playerSpawn.x; player.y = map.playerSpawn.y; player.z = map.playerSpawn.z;
    player.vx = player.vy = player.vz = 0; player.yaw = map.playerSpawn.yaw || 0; player.pitch = 0; player.onGround = true; player.crouch = false;
    player.hp = player.maxHp; player.armor = player.maxArmor; player.dead = false;
    player.kickP = player.kickPV = player.kickY = player.kickYV = 0; player.roll = 0; player.hurtT = 0; player.smoothY = player.y; player.bobT = 0; player.bobAmt = 0;
    wp.idx = 0; wp.pending = -1; wp.ammo = SL.Weapons.defs.map(d => d.mag);
    wp.cooldown = 0; wp.reloading = false; wp.reloadT = 0; wp.swapT = 0; wp.adsT = 0; wp.adsHeld = false; wp.adsToggle = false; wp.adsPrev = false;
    wp.reloadSndIn = false; wp.reloadSndOut = false; wp.reloadSndRack = false;
    wp.bloom = 0; wp.kick = wp.kickV = wp.kickRot = wp.kickRotV = 0; wp.pumpT = 0; wp.boltT = 0; wp.autoReloadAt = 0; wp.autoReloaded = false;
    input.fire = false; input.joyX = 0; input.joyY = 0; input.lookDX = 0; input.lookDY = 0; input.jump = false; input.slow = false; input.crouchKey = false;
    shake.power = 0; score = 0; kills = 0; killStamps = []; chGap = 4; chKick = 0;
    if (D.ammoBox) D.ammoBox.classList.remove('low', 'critical', 'reloading');
    if (D.btnReload) D.btnReload.classList.remove('need-reload');
    if (D.killConfirm) D.killConfirm.classList.remove('show');
    if (D.killFlash) D.killFlash.classList.remove('go', 'big');
    if (D.waveCard) D.waveCard.classList.remove('show'); waveCardOn = false;
    if (D.comboBox) D.comboBox.classList.remove('show');
    if (D.reloadArc) D.reloadArc.classList.remove('show');
    if (D.healPop) D.healPop.classList.remove('go');
    if (D.hpbox) D.hpbox.classList.remove('recover');
    document.body.classList.remove('lowhp');
    for (const a of dmgArcs) { a.t = 0; a.el.style.opacity = '0'; }
    wave.shots = 0; wave.hits = 0; wave.kills = 0; wave.heads = 0;
    D.title.classList.remove('show'); D.pause.classList.remove('show'); D.result.classList.remove('show');
    D.hud.classList.add('show'); D.killfeed.innerHTML = '';
    D.adsBtn && D.adsBtn.classList.remove('active');
    camera.fov = 75; camera.updateProjectionMatrix();
    state = 'playing'; hudT = 0; lastHud = {};
    updateWeaponSlots();
    if (input.joyReset) input.joyReset();
  }
  function requestLock() {
    if (mobile) return;
    const el = renderer.domElement;
    if (el.requestPointerLock) { try { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
  }

  // ================= SKINS UI =================
  const skinPickers = [];
  function syncSkinUI() {
    const id = (SL.Skins && SL.Skins.getCurrentId) ? SL.Skins.getCurrentId() : 'obsidian';
    const meta = (SL.Skins && SL.Skins.get) ? SL.Skins.get(id) : null;
    for (const p of skinPickers) {
      for (const b of p.btns) b.classList.toggle('active', b.getAttribute('data-skin') === id);
      if (p.nameEl && meta) p.nameEl.textContent = meta.name;
    }
  }
  function initSkinUI() {
    if (!SL.Skins || !Array.isArray(SL.Skins.list)) return;
    const roots = document.querySelectorAll('.skin-pick');
    Array.prototype.forEach.call(roots, function (root) {
      const row = root.querySelector('.skin-row');
      if (!row) return;
      const nameEl = root.querySelector('.sk-now');
      const btns = [];
      row.innerHTML = '';
      SL.Skins.list.forEach(function (sk) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'skin-sw'; b.setAttribute('data-skin', sk.id);
        b.title = sk.name; b.setAttribute('aria-label', sk.name + ' 스킨');
        b.style.background = sk.swatchCss;
        const dot = document.createElement('i'); b.appendChild(dot);
        b.addEventListener('click', function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          if (SL.Audio) { try { SL.Audio.init(); SL.Audio.resume(); SL.Audio.play('ui'); } catch (e) { } }
          if (SL.Skins.setCurrentId(sk.id)) syncSkinUI();
        });
        row.appendChild(b); btns.push(b);
      });
      skinPickers.push({ root: root, row: row, nameEl: nameEl, btns: btns });
    });
    syncSkinUI();
  }
  function applySkinsToViewmodels() {
    if (!SL.Skins || !SL.Skins.applyToWeapon) return 0;
    let n = 0;
    for (const vm of vmList) {
      if (vm && vm.model && vm.model.group) {
        try { if (SL.Skins.applyToWeapon(vm.model.group)) n++; } catch (e) { }
      }
    }
    syncSkinUI();
    return n;
  }

  // ================= INPUT =================
  function applyLook(dx, dy, k) {
    player.yaw -= dx * k; player.pitch -= dy * k;
    player.pitch = clamp(player.pitch, -1.46, 1.46);
    input.lookDX += dx; input.lookDY += dy;
  }
  function toggleMute() {
    muted = !muted; SL.Audio.setMuted(muted);
    // 현재 세션에서만 적용 — 앱을 새로 열면 항상 소리 켜짐으로 시작한다(무음 영구 저장 제거)
    try { localStorage.removeItem('sandline.muted'); } catch (e) { }
    updateSoundIcons();
    if (SL.UITactical && SL.UITactical.audio) { try { SL.UITactical.audio.refresh(); } catch (e) { } }
  }
  function updateSoundIcons() {
    const ic = muted ? '🔇' : '🔊';
    const snd = muted ? 'off' : 'on';
    if (D.btnMute) { D.btnMute.textContent = ic; D.btnMute.setAttribute('data-sound', snd); D.btnMute.setAttribute('aria-label', muted ? '사운드 꺼짐' : '사운드 켜짐'); D.btnMute.title = muted ? '🔇 사운드 꺼짐 (탭해서 켜기)' : '🔊 사운드 켜짐'; }
    if (D.btnSoundTitle) { D.btnSoundTitle.textContent = ic; D.btnSoundTitle.setAttribute('data-sound', snd); D.btnSoundTitle.setAttribute('aria-label', muted ? '사운드 꺼짐' : '사운드 켜짐'); D.btnSoundTitle.title = muted ? '🔇 사운드 꺼짐 (탭해서 켜기)' : '🔊 사운드 켜짐'; }
    if (D.btnSoundPause) { D.btnSoundPause.textContent = muted ? '🔇 사운드 켜기' : '🔊 사운드 끄기'; D.btnSoundPause.classList.toggle('muted', muted); }
    document.body.classList.toggle('sl-muted', muted);
  }
  function setSens(v) {
    sens = clamp(v, 0.2, 2.5);
    try { localStorage.setItem('sandline.sens', String(sens)); } catch (e) { }
    if (D.sensRange) D.sensRange.value = sens;
    if (D.pSensRange) D.pSensRange.value = sens;
    if (D.sensVal) D.sensVal.textContent = sens.toFixed(1) + 'x';
    if (D.pSensVal) D.pSensVal.textContent = sens.toFixed(1) + 'x';
  }
  function bindUI() {
    initSkinUI();
    // title
    D.btnWave.addEventListener('click', () => { SL.Audio.init(); SL.Audio.resume(); SL.Audio.play('uiBig'); mode = 'wave'; startPlay(); wave.n = 0; wave.queue = []; wave.state = 'inter'; wave.interT = 1.4; requestLock(); });
    D.btnAim.addEventListener('click', () => {
      SL.Audio.init(); SL.Audio.resume(); SL.Audio.play('uiBig'); mode = 'aim';
      aim.kills = 0; aim.time = 0; aim.started = false; aim.shots = 0; aim.hits = 0; aim.heads = 0; aim.done = false; aim.target = null; aim.respawnT = 0.5; aim.lastSpot = null;
      startPlay(); showBanner('AIM RANGE', '30킬 타임어택 · 첫 사격에 타이머 시작');
      if (mobile && D.mWeapons) D.mWeapons.classList.add('show'); requestLock();
    });
    if (D.mapToggle) {
      Array.prototype.forEach.call(D.mapToggle.children, btn => {
        btn.addEventListener('click', () => {
          if (state !== 'title') return;
          const id = btn.getAttribute('data-map');
          if (id === mapId) return;
          SL.Audio.init(); SL.Audio.resume(); SL.Audio.play('ui');
          applyMap(id);
          updateBestTitle();
        });
      });
    }
    D.btnSoundTitle.addEventListener('click', () => { SL.Audio.init(); toggleMute(); });
    D.btnMute.addEventListener('click', () => { SL.Audio.init(); toggleMute(); });
    D.btnSens.addEventListener('click', () => { D.sensPanel.classList.toggle('show'); });
    D.sensRange.addEventListener('input', () => setSens(parseFloat(D.sensRange.value)));
    D.pSensRange.addEventListener('input', () => setSens(parseFloat(D.pSensRange.value)));
    D.btnSoundPause.addEventListener('click', () => { SL.Audio.init(); toggleMute(); });
    D.btnFull.addEventListener('click', () => {
      try { if (!document.fullscreenElement) { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => { }); } else document.exitFullscreen && document.exitFullscreen(); } catch (e) { }
    });
    D.btnPause.addEventListener('click', () => pauseGame());
    D.btnResume.addEventListener('click', () => resumeGame());
    D.btnRestart.addEventListener('click', () => { D.pause.classList.remove('show'); startPlay(); if (mode === 'wave') { wave.n = 0; wave.queue = []; wave.state = 'inter'; wave.interT = 1.2; } else { aim.kills = 0; aim.time = 0; aim.started = false; aim.shots = 0; aim.hits = 0; aim.heads = 0; aim.done = false; aim.target = null; aim.respawnT = 0.5; } requestLock(); });
    D.btnQuit.addEventListener('click', () => goTitle());
    D.btnAgain.addEventListener('click', () => { D.result.classList.remove('show'); if (mode === 'wave') { startPlay(); wave.n = 0; wave.queue = []; wave.state = 'inter'; wave.interT = 1.2; } else { aim.kills = 0; aim.time = 0; aim.started = false; aim.shots = 0; aim.hits = 0; aim.heads = 0; aim.done = false; aim.target = null; aim.respawnT = 0.5; startPlay(); showBanner('AIM RANGE', '30킬 타임어택'); } requestLock(); });
    D.btnResTitle.addEventListener('click', () => { D.result.classList.remove('show'); goTitle(); });

    // slots click (desktop too)
    Array.prototype.forEach.call(D.wSlots.children, (el, i) => {
      el.addEventListener('click', (ev) => { ev.stopPropagation(); if (state === 'playing') switchTo(i); });
    });
    Array.prototype.forEach.call(D.mWeapons.children, (el, i) => {
      el.addEventListener('touchstart', (ev) => { ev.preventDefault(); ev.stopPropagation(); if (state === 'playing') switchTo(i); }, { passive: false });
      el.addEventListener('touchmove', (ev) => ev.stopPropagation(), { passive: true });
      el.addEventListener('click', (ev) => { ev.stopPropagation(); if (state === 'playing') switchTo(i); });
    });

    // ---- keyboard ----
    document.addEventListener('keydown', (e) => {
      if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': input.up = true; break;
        case 'KeyS': case 'ArrowDown': input.down = true; break;
        case 'KeyA': case 'ArrowLeft': input.left = true; break;
        case 'KeyD': case 'ArrowRight': input.right = true; break;
        case 'Space': input.jump = true; e.preventDefault(); break;
        case 'ShiftLeft': case 'ShiftRight': input.slow = true; break;
        case 'KeyC': case 'ControlLeft': input.crouchKey = true; break;
        case 'KeyR': startReload(); break;
        case 'Digit1': case 'Numpad1': switchTo(0); break;
        case 'Digit2': case 'Numpad2': switchTo(1); break;
        case 'Digit3': case 'Numpad3': switchTo(2); break;
        case 'Digit4': case 'Numpad4': switchTo(3); break;
        case 'Digit5': case 'Numpad5': switchTo(4); break;
        case 'KeyM': toggleMute(); break;
        case 'Escape': if (state === 'playing') pauseGame(); break;
      }
    });
    document.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': input.up = false; break;
        case 'KeyS': case 'ArrowDown': input.down = false; break;
        case 'KeyA': case 'ArrowLeft': input.left = false; break;
        case 'KeyD': case 'ArrowRight': input.right = false; break;
        case 'Space': input.jump = false; break;
        case 'ShiftLeft': case 'ShiftRight': input.slow = false; break;
        case 'KeyC': case 'ControlLeft': input.crouchKey = false; break;
      }
    });
    // ---- mouse ----
    const cvs = renderer.domElement;
    cvs.addEventListener('mousedown', (e) => {
      if (state !== 'playing' || mobile) return;
      if (!isLocked) { requestLock(); return; }
      if (e.button === 0) input.fire = true;
      if (e.button === 2) wp.adsHeld = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) input.fire = false;
      if (e.button === 2) wp.adsHeld = false;
    });
    document.addEventListener('mousemove', (e) => {
      if (state !== 'playing' || mobile) return;
      if (!isLocked) return;
      if (performance.now() - lockAt < 160) return;            // ignore spurious jump right after pointer lock
      let mx = e.movementX || 0, my = e.movementY || 0;
      if (Math.abs(mx) > 260 || Math.abs(my) > 260) return;
      applyLook(mx, my, 0.0022 * sens);
    });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      isLocked = (document.pointerLockElement === cvs);
      if (isLocked) lockAt = performance.now();
      if (!isLocked && state === 'playing' && !mobile) pauseGame();
    });
    window.addEventListener('wheel', (e) => {
      if (state !== 'playing') return;
      switchTo(wp.idx + (e.deltaY > 0 ? 1 : -1));
    }, { passive: true });

    // ---- touch controls ----
    bindTouch(cvs);
    window.addEventListener('blur', () => { input.up = input.down = input.left = input.right = input.slow = input.crouchKey = input.jump = input.fire = false; wp.adsHeld = false; });
  }
  function bindTouch(cvs) {
    // virtual joystick
    const jz = D.joyZone; let joyId = null, jox = 0, joy0 = 0;
    const R = 46;
    jz.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (state !== 'playing') return;
      const t = e.changedTouches[0]; joyId = t.identifier; jox = t.clientX; joy0 = t.clientY;
      D.joyBase.style.left = jox + 'px'; D.joyBase.style.top = joy0 + 'px';
      D.joyBase.classList.add('show'); D.joyKnob.style.transform = 'translate(-50%,-50%)';
      input.joyX = 0; input.joyY = 0;
    }, { passive: false });
    jz.addEventListener('touchmove', (e) => {
      e.preventDefault(); e.stopPropagation();
      for (const t of e.changedTouches) {
        if (t.identifier !== joyId) continue;
        let dx = t.clientX - jox, dy = t.clientY - joy0; const l = Math.hypot(dx, dy);
        if (l > R) { dx = dx / l * R; dy = dy / l * R; }
        D.joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        input.joyX = dx / R; input.joyY = dy / R;
      }
    }, { passive: false });
    const endJoy = (e) => {
      for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; input.joyX = 0; input.joyY = 0; D.joyBase.classList.remove('show'); D.joyKnob.style.transform = 'translate(-50%,-50%)'; }
    };
    jz.addEventListener('touchend', endJoy); jz.addEventListener('touchcancel', endJoy);
    input.joyReset = () => { joyId = null; input.joyX = 0; input.joyY = 0; D.joyBase.classList.remove('show'); };

    // look drag on canvas
    let lookId = null, lx = 0, ly = 0;
    cvs.addEventListener('touchstart', (e) => {
      if (state !== 'playing') return;
      for (const t of e.changedTouches) {
        if (lookId === null && t.clientX > window.innerWidth * 0.34) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
      }
      e.preventDefault();
    }, { passive: false });
    cvs.addEventListener('touchmove', (e) => {
      if (state !== 'playing') return;
      for (const t of e.changedTouches) {
        if (t.identifier !== lookId) continue;
        const dx = t.clientX - lx, dy = t.clientY - ly; lx = t.clientX; ly = t.clientY;
        applyLook(dx, dy, 0.0042 * sens);
      }
      e.preventDefault();
    }, { passive: false });
    const endLook = (e) => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; };
    cvs.addEventListener('touchend', endLook); cvs.addEventListener('touchcancel', endLook);

    // buttons
    const hold = (el, down, up) => {
      el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); if (state === 'playing') down(); }, { passive: false });
      if (up) { el.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); up(); }, { passive: false }); el.addEventListener('touchcancel', (e) => { up(); }, { passive: true }); }
    };
    hold(D.btnFire, () => { input.fire = true; }, () => { input.fire = false; });
    hold(D.btnJump, () => { input.jump = true; }, () => { input.jump = false; });
    hold(D.btnAds, () => { wp.adsToggle = !wp.adsToggle; D.btnAds.classList.toggle('active', wp.adsToggle); });
    hold(D.btnReload, () => { startReload(); });
  }
  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  // ================= LOOP =================
  function updateTitleCam(dt) {
    titleAng += dt * 0.06;
    const tc = (map && map.titleCam) || { r: 13.4, h: 3.6, bob: 0.45, zoff: -3.2, tx: 0, ty: 2.3, tz: -3.5 };
    if (tc.mode === 'avenue') {
      // Ingye-dong: slow panoramic drift down the city-hall avenue (stays over the mid road)
      const x = Math.sin(titleAng * 0.55) * 4.1;
      const z = 13.4 + Math.sin(titleAng * 0.4) * 2.0;
      camera.position.set(x, 3.35 + Math.sin(gameT * 0.23) * (tc.bob || 0.3), z);
      camera.lookAt(tc.tx || 0, tc.ty || 2.25, tc.tz || -2.5);
    } else {
      const r = tc.r || 13.4;
      camera.position.set(Math.sin(titleAng) * r, (tc.h || 3.6) + Math.sin(gameT * 0.23) * (tc.bob || 0.45), Math.cos(titleAng) * r + (tc.zoff || -3.2));
      camera.lookAt(tc.tx || 0, tc.ty || 2.3, tc.tz || -3.5);
    }
    if (Math.abs(camera.fov - 68) > 0.01) { camera.fov = 68; camera.updateProjectionMatrix(); }
  }
  // day7: gentle dynamic resolution on touch devices — drops toward 0.72x when FPS < 40, recovers toward 1.0x above 52 FPS
  function applyDynResStep(fps) {
    let ns = dynRes.scale;
    if (fps < 40) ns = Math.max(dynRes.min, dynRes.scale - 0.08);
    else if (fps > 52 && dynRes.scale < 1) ns = Math.min(1, dynRes.scale + 0.04);
    ns = Math.round(ns * 100) / 100;
    if (Math.abs(ns - dynRes.scale) > 0.001) {
      dynRes.scale = ns; dynRes.changes++;
      renderer.setPixelRatio(dynRes.base * dynRes.scale);
      onResize();
    }
    return dynRes.scale;
  }
  function updateDynRes(raw) {
    if (!dynRes.enabled || state !== 'playing') return;
    if (raw > 0.4) return;                         // tab switch / long hitches are ignored
    dynRes.acc += raw; dynRes.frames++;
    if (dynRes.acc < 0.9) return;
    const fps = dynRes.frames / dynRes.acc;
    dynRes.fps = Math.round(fps * 10) / 10; dynRes.acc = 0; dynRes.frames = 0;
    if (dynRes.cool > 0) { dynRes.cool--; return; }
    const before = dynRes.scale;
    applyDynResStep(fps);
    if (dynRes.scale !== before) dynRes.cool = 2;
  }
  function loop(now) {
    requestAnimationFrame(loop);
    const raw = Math.max(0.001, (now - lastT) / 1000 || 0.016); lastT = now;
    let dt = Math.min(0.05, raw);
    if (freezeT > 0) { freezeT -= raw; dt = 0.0001; }
    gameT += dt;
    updateDynRes(raw);
    // clouds drift
    if (map && map.clouds) for (let i = 0; i < map.clouds.length; i++) { map.clouds[i].position.x += dt * (0.5 + i * 0.08); if (map.clouds[i].position.x > 130) map.clouds[i].position.x = -130; }

    if (state === 'title') {
      updateTitleCam(dt);
      for (const vm of vmList) vm.holder.visible = false;
    } else if (state === 'playing') {
      updatePlayer(dt);
      updateWeapon(dt);
      updateEnemies(dt);
      if (mode === 'wave') updateWave(dt); else updateAim(dt);
      updateHUD(dt);
      input.lookDX = 0; input.lookDY = 0;
    } else if (state === 'paused' || state === 'dead' || state === 'aimdone') {
      // frozen world; subtle camera
    }
    updateShake(dt);
    updateFx(dt);
    if (SL.Skins && SL.Skins.update) SL.Skins.update(dt);
    renderer.render(scene, camera);
  }

  // ================= INIT =================
  function cacheDom() {
    ['gl', 'title', 'btnWave', 'btnAim', 'btnSoundTitle', 'btnSens', 'sensPanel', 'sensRange', 'sensVal', 'bestTitle',
      'hud', 'crosshair', 'hitmarker', 'vignette', 'hudWave', 'hudEnemy', 'hudScore', 'hudScoreBox', 'hudAimBox', 'hudAimKills', 'hudAimTime', 'hudAimHs',
      'killFlash', 'killConfirm', 'killConfirmName', 'killConfirmMeta', 'reloadHint', 'hpbox', 'dmgArc', 'reloadArc', 'reloadArcFill', 'comboBox', 'comboMult', 'comboCnt', 'comboTime', 'waveCard', 'wcTitle', 'wcKills', 'wcHs', 'wcAcc', 'wcBonus', 'wcHeal', 'wcBar', 'healPop',
      'hpFill', 'arFill', 'hpNum', 'arNum', 'ammoNum', 'ammoMax', 'wName', 'wKo', 'wSlots', 'ammoBox', 'killfeed', 'multikill', 'banner', 'bannerTitle', 'bannerSub',
      'reloadBar', 'reloadFill', 'scope', 'btnFull', 'btnMute', 'btnPause', 'mobile', 'joyZone', 'joyBase', 'joyKnob', 'btnFire', 'btnAds', 'btnJump', 'btnReload', 'mWeapons',
      'pause', 'btnResume', 'btnRestart', 'btnQuit', 'pSensRange', 'pSensVal', 'btnSoundPause', 'result', 'resTitle', 'resBody', 'btnAgain', 'btnResTitle', 'mapToggle', 'loadNote'].forEach(id => { D[id] = $(id); });
  }
  function makeEnvCube() {
    const mk = (draw) => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; draw(c.getContext('2d')); return c; };
    const side = () => mk((x) => {
      const g = x.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, '#5ea9ec'); g.addColorStop(0.42, '#cfe6f8'); g.addColorStop(0.52, '#efe2c8'); g.addColorStop(1, '#b8966a');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    });
    const top = mk((x) => { x.fillStyle = '#e8f3ff'; x.fillRect(0, 0, 64, 64); });
    const bot = mk((x) => { x.fillStyle = '#b0906a'; x.fillRect(0, 0, 64, 64); });
    const cube = new THREE.CubeTexture([side(), side(), top, bot, side(), side()]);
    cube.needsUpdate = true; cube.encoding = THREE.sRGBEncoding;
    return cube;
  }
  function applyMap(id) {
    if (!maps[id]) return false;
    mapId = id;
    for (const k in maps) maps[k].root.visible = (k === id);
    map = maps[id];
    if (scene) scene.fog = map.fog || null;
    buildNav();
    navTimer = 0;
    try { localStorage.setItem('sandline.map', id); } catch (e) { }
    if (D.mapToggle) Array.prototype.forEach.call(D.mapToggle.children, b => b.classList.toggle('active', b.getAttribute('data-map') === id));
    return true;
  }
  function initRenderer() {
    const canvas = $('gl');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
    const basePR = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    renderer.setPixelRatio(basePR);
    dynRes.base = basePR; dynRes.scale = 1; dynRes.enabled = !!mobile;   // day7: dynamic resolution (touch devices only)
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.07;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = mobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    scene = new THREE.Scene();
    SL.envCube = makeEnvCube();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 320);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    // first-person viewmodel lighting rig (near-camera): cool sky fill, warm key, crisp titanium rim
    const gunFill = new THREE.PointLight(0xcfe2ff, 0.26, 2.4, 2.0);
    gunFill.position.set(0.34, 0.42, 0.26); camera.add(gunFill);
    const gunKey = new THREE.PointLight(0xffe2bd, 0.34, 2.4, 2.0);
    gunKey.position.set(-0.36, 0.08, 0.16); camera.add(gunKey);
    const gunRim = new THREE.PointLight(0xa8dcff, 0.52, 2.1, 2.0);
    gunRim.position.set(-0.28, 0.36, -0.48); camera.add(gunRim);
    const gunUnder = new THREE.PointLight(0x8fb6de, 0.12, 2.0, 2.0);
    gunUnder.position.set(0.12, -0.4, -0.12); camera.add(gunUnder);
  }
  function init() {
    const UIX = (window.SL && SL.UITactical) || null;
    const LD = UIX && UIX.Loader ? UIX.Loader : null;
    if (LD) { try { LD.show({ auto: false }); LD.setStage(0); LD.progress(6, '3D 엔진 초기화'); } catch (e) { } }
    try { const s = parseFloat(localStorage.getItem('sandline.sens')); if (s > 0.1) sens = s; } catch (e) { }
    // 사운드: 앱을 새로 열 때는 기본 소리 켜짐 — 예전 'sandline.muted' 저장값이 무음을 영구 고정시키던 버그 제거
    muted = false;
    try { localStorage.removeItem('sandline.muted'); } catch (e) { }
    try { const b = localStorage.getItem('sandline.aimBest'); if (b) best = JSON.parse(b); } catch (e) { best = null; }
    // 터치 기기 판정은 SL.UITactical.isTouchDevice()로 통일(Android/iOS 터치 → 고정 조이스틱 + 전술 아이콘 버튼)
    const touchDev = (UIX && typeof UIX.isTouchDevice === 'function') ? !!UIX.isTouchDevice() : (('ontouchstart' in window) || ((navigator.maxTouchPoints || 0) > 0) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
    const forceTouch = !!(UIX && UIX.forceTouch);
    mobile = touchDev || forceTouch;
    document.body.classList.toggle('mobile', mobile);
    cacheDom();
    loadRecords();
    SL.Tex.init();
    initRenderer();
    if (LD) { try { LD.progress(20, '3D 엔진 초기화'); LD.setStage(1); } catch (e) { } }
    maps.sand = SL.Map.build(scene);
    if (SL.MapIngye) maps.ingye = SL.MapIngye.build(scene);
    let savedMap = 'sand';
    try { const sm = localStorage.getItem('sandline.map'); if (sm && maps[sm]) savedMap = sm; } catch (e) { }
    map = maps.sand; mapId = 'sand';
    vmList = SL.Weapons.createAll(camera);
    initFx();
    applyMap(savedMap);
    bindUI();
    setSens(sens); updateSoundIcons(); updateBestTitle();
    D.title.classList.add('show');
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
    onResize();
    lastT = performance.now();

    // debug / verification hooks
    SL.game = {
      get state() { return state; }, get mode() { return mode; }, get mobile() { return mobile; },
      player, wp, input, wave, aim, enemies, record, dynRes, get map() { return map; }, get maps() { return maps; }, camera, renderer, scene, fx, defs: SL.Weapons.defs,
      get score() { return score; }, get kills() { return kills; }, get sens() { return sens; }, get muted() { return muted; }, get touch() { return mobile; },
      api: {
        look(dx, dy) { applyLook(dx, dy, 0.0022 * sens); },
        lookTo(yaw, pitch) {
          player.yaw = yaw; player.pitch = clamp(pitch, -1.46, 1.46);
          player.kickP = player.kickPV = player.kickY = player.kickYV = 0; shake.power = 0;
          camera.rotation.set(player.pitch, player.yaw, 0);
          camera.position.set(player.x, player.smoothY + (player.crouch ? 1.02 : 1.65), player.z);
          camera.updateMatrixWorld(true);
        },
        fire(on) { input.fire = !!on; },
        shot() { if (state === 'playing') { wp.cooldown = 0; tryFire(); } },
        probe() { const origin = camera.position.clone(); const fwd = new V3(0, 0, -1).applyQuaternion(camera.quaternion); const r2 = {}; traceShot(origin, fwd, r2); return { kind: r2.kind, t: +r2.t.toFixed(2), part: r2.part, etype: r2.enemy ? r2.enemy.type : null, ehp: r2.enemy ? +r2.enemy.hp.toFixed(1) : null, point: r2.point.toArray().map(v => +v.toFixed(2)) }; },
        killAlive() { let n = 0; for (const e of enemies) if (e.alive) { e.hp = 0; killEnemy(e, false, null); n++; } return n; },
        ads(on) { wp.adsHeld = !!on; wp.adsToggle = !!on; },
        weapon(i) { switchTo(i); },
        reload() { startReload(); },
        pause() { pauseGame(); }, resume() { resumeGame(); }, title() { goTitle(); },
        freeze(s) { freezeT = (s === undefined ? 2 : s); },
        hudNow() { hudT = 0; updateHUD(0.001); },   // forced: skips the 70ms HUD throttle even when the last refresh was recent
        startWave() { D.btnWave.click(); }, startAim() { D.btnAim.click(); },
        teleport(x, z, yaw, y) {
          player.x = x; player.z = z; player.vx = player.vz = 0;
          if (yaw !== undefined) { player.yaw = yaw; player.pitch = 0; }
          if (y !== undefined) player.y = y;
          else { const gy = groundAt(x, z, player.y + 0.5, 0.6); if (gy > -50) player.y = gy; }
          player.smoothY = player.y;
          camera.position.set(player.x, player.smoothY + (player.crouch ? 1.02 : 1.65), player.z);
          camera.updateMatrixWorld(true);
        },
        setMap(id) { return state === 'title' ? applyMap(id) : false; },
        getMap() { return mapId; },
        mapStats() {
          computeFlow(player.x, player.z);
          let reach = 0; for (let i = 0; i < nav.dist.length; i++) if (nav.dist[i] >= 0) reach++;
          const spawns = map.spawns.map(sp => { const k = navIdx(sp.x, sp.z); return { x: sp.x, z: sp.z, h: k >= 0 ? nav.h[k] : null, dist: k >= 0 ? nav.dist[k] : null, block: k >= 0 ? nav.block[k] : null }; });
          const aimVis = map.aimSpots.filter(sp => spotVisible(sp)).length;
          return { id: mapId, colliders: map.colliders.length, reachable: reach, total: nav.nx * nav.nz, spawns, aimSpots: map.aimSpots.length, aimVisible: aimVis };
        },
        overlapCheck() {
          const ids = ['topbar', 'topRight', 'hpbox', 'ammoBox', 'wSlots', 'mWeapons', 'killfeed', 'sl-radar-wrap', 'reloadArc', 'comboBox', 'waveCard'];
          const rects = [];
          for (const id of ids) {
            const el = document.getElementById(id); if (!el) continue;
            if ((id === 'mWeapons' || id === 'wSlots') && !(document.body.classList.contains('mobile') ? id === 'mWeapons' : id === 'wSlots')) continue;
            if (id === 'killfeed' && el.children.length === 0) continue;
            const forced = (id === 'reloadArc' || id === 'comboBox' || id === 'waveCard');
            if (forced && !el.classList.contains('show')) continue;
            const cs = getComputedStyle(el); if (cs.display === 'none' || (!forced && cs.visibility === 'hidden')) continue;
            const r = el.getBoundingClientRect(); if (r.width <= 0 || r.height <= 0) continue;
            rects.push({ id, l: r.left, t: r.top, r: r.right, b: r.bottom });
          }
          const pairs = [];
          for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i], b = rects[j];
            const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
            if (w > 0.5 && h > 0.5) pairs.push({ a: a.id, b: b.id, w: +w.toFixed(1), h: +h.toFixed(1), area: +(w * h).toFixed(1) });
          }
          return { rects: rects.map(r => ({ id: r.id, l: Math.round(r.l), t: Math.round(r.t), r: Math.round(r.r), b: Math.round(r.b) })), pairs };
        },
        navProbe(x, z) {
          const i = Math.max(0, Math.min(nav.nx - 1, Math.floor(x - nav.x0))), j = Math.max(0, Math.min(nav.nz - 1, Math.floor(z - nav.z0)));
          const k = j * nav.nx + i;
          const out = { k, i, j, h: nav.h[k], block: nav.block[k], dist: nav.dist[k], neighbors: [], blockers: [] };
          for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const ii = i + d[0], jj = j + d[1]; const k2 = jj * nav.nx + ii;
            out.neighbors.push({ i: ii, j: jj, h: nav.h[k2], block: nav.block[k2], dist: nav.dist[k2] });
          }
          const cx = nav.x0 + (i + 0.5) * nav.cell, cz = nav.z0 + (j + 0.5) * nav.cell; const g = nav.h[k];
          for (const c of map.colliders) {
            if (c.maxY <= g + 0.36 || c.minY >= g + 1.6) continue;
            if (cx + 0.32 > c.minX && cx - 0.32 < c.maxX && cz + 0.32 > c.minZ && cz - 0.32 < c.maxZ) out.blockers.push(c);
          }
          return out;
        },
        readyState() { return SL.Weapons.loadState; },
        weaponInfo() { return SL.Weapons.info; },
        skinState() { return SL.Skins && SL.Skins._state ? SL.Skins._state() : null; },
        skinApplied() { return vmList.map(vm => ({ id: vm.def.id, loaded: !!vm.loaded, skin: (vm.model && vm.model.group && vm.model.group.userData) ? (vm.model.group.userData.__slSkinId || null) : null, tris: (SL.Weapons.info[vm.def.id] || {}).tris || 0 })); },
        setSkin(id) { return SL.Skins && SL.Skins.setCurrentId ? SL.Skins.setCurrentId(id) : false; },
        spawn(type, x, y, z) { return spawnEnemy(type, x, y, z); },
        hurt(d) { damagePlayer(d); },
        hurtFrom(d, x, z) { damagePlayer(d, new V3(x, 0, z)); },     // day7 test hook: damage from a world position (directional arc)
        dynStep(fps) { return applyDynResStep(fps); },                // day7 test hook: feed an FPS sample through the dynamic-resolution step
        records() { return { wave: record.wave, score: record.score, hs: record.hs }; },
        dmgArcState() { return dmgArcs.map(a => ({ t: +(a.t > 0 ? a.t : 0).toFixed(2), opacity: a.el.style.opacity, transform: a.el.style.transform })); },
        reloadArcState() { return { shown: !!(D.reloadArc && D.reloadArc.classList.contains('show')), offset: D.reloadArcFill ? D.reloadArcFill.style.strokeDashoffset : '' }; },
        comboState() { return { stamps: killStamps.length, shown: !!(D.comboBox && D.comboBox.classList.contains('show')), mult: D.comboMult ? D.comboMult.textContent : '', label: D.comboCnt ? D.comboCnt.textContent : '', banner: D.multikill ? D.multikill.textContent : '' }; },
        waveCardState() { return { on: waveCardOn, shown: !!(D.waveCard && D.waveCard.classList.contains('show')), kills: wave.kills, heads: wave.heads, shots: wave.shots, hits: wave.hits, acc: D.wcAcc ? D.wcAcc.textContent : '', bonus: D.wcBonus ? D.wcBonus.textContent : '', heal: D.wcHeal ? D.wcHeal.textContent : '' }; },
        selfTest: function () {
          const out = {};
          // collision step & ground
          out.groundStart = groundAt(player.x, player.z, player.y, 0.56);
          out.stairGround = groundAt(-13, -4.75, 0, 0.56);
          out.rampGround = groundAt(13, -2.5, 0, 0.56);
          out.terraceGround = groundAt(-15, -10, 1.5, 0.56);
          out.wallBlock = collidesCircle(-24.2, 0, 5, 0.38, 1.8, 0.56);
          out.openLane = collidesCircle(0, 0, 10, 0.38, 1.8, 0.56);
          // ray vs wall
          const wh = rayWorld(new V3(0, 1.6, 10), new V3(0, 0, -1), 100);
          out.rayNorthDist = +wh.t.toFixed(2);
          // headshot vs body via rayEnemy
          const e = spawnEnemy('rifle', 0, 0, 4, { hpMul: 1 });
          e.rotY = Math.PI; // facing +Z? not relevant for hitbox
          const head = rayEnemy(e, new V3(0, e.model.hit.headY, 10), new V3(0, 0, -1));
          const body = rayEnemy(e, new V3(0, 1.1, 10), new V3(0, 0, -1));
          out.headHit = head ? head.part : null; out.bodyHit = body ? body.part : null;
          scene.remove(e.model.root); enemies.splice(enemies.indexOf(e), 1);
          return out;
        }
      }
    };
    // 6차-C 전술 레이어: 수류탄 폭발 킬도 게임 점수·킬수·킬피드·웨이브 정리를 그대로 사용
    // (scripts are deferred → tactics.js runs right after game.js; bind again on DOMContentLoaded when not loaded yet)
    const bindTactics = () => { if (window.SL && SL.Tactics && SL.Tactics.bind) { try { SL.Tactics.bind({ killEnemy: killEnemy, addShake: addShake }); } catch (e) { } return true; } return false; };
    if (!bindTactics()) document.addEventListener('DOMContentLoaded', bindTactics, { once: true });
    if (SL.Weapons.ready && SL.Weapons.ready.then) SL.Weapons.ready.then(() => {
      if (D.loadNote) D.loadNote.style.display = 'none';
      applySkinsToViewmodels();
      // 정밀 로더 훅: 3D 엔진 초기화 → 무기 5종 로드 → 수원 인계동 맵 구성(CC0 소품 포함) → 준비 완료
      if (LD) {
        try {
          LD.progress(64, '무기 5종 로드'); LD.setStage(2);
          const mp = (maps.ingye && maps.ingye.propsReady) ? maps.ingye.propsReady : Promise.resolve();
          Promise.race([mp, new Promise((r) => setTimeout(r, 2600))]).then(() => {
            try { LD.progress(92, '수원 인계동 맵 구성'); LD.setStage(3); LD.progress(97, '준비 완료'); LD.finish(520); } catch (e) { }
          });
        } catch (e) { }
      }
    });
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
