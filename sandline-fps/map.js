/* SANDLINE — sandstone courtyard arena (geometry, colliders, sky) */
(function () {
  const SL = (window.SL = window.SL || {});
  const TEX_UNIT = { sand: 3.2, sandB: 3.2, teal: 1.5, floor: 2.4, crate: 1, crateDark: 1, plaster: 3.2 };
  const BUMP = { sand: 0.9, sandB: 0.9, teal: 0.35, floor: 0.7, crate: 1.0, crateDark: 1.0, plaster: 0 };
  const ROUGH = { teal: 0.78, floor: 0.9, crate: 0.85, crateDark: 0.85, plaster: 0.95 };

  function build(scene) {
    const root = new THREE.Group(); root.name = 'map-sand'; scene.add(root);
    const matCache = {};
    function matFor(style, w, h) {
      const unit = TEX_UNIT[style];
      const rx = Math.max(0.25, Math.round((w / unit) * 4) / 4);
      const ry = Math.max(0.25, Math.round((h / unit) * 4) / 4);
      const key = style + '|' + rx + '|' + ry;
      if (matCache[key]) return matCache[key];
      const src = SL.Tex[style];
      const map = src.map.clone(); map.needsUpdate = true; map.repeat.set(rx, ry);
      const o = { map, roughness: ROUGH[style] !== undefined ? ROUGH[style] : 0.92, metalness: 0.0, envMapIntensity: 0.28 };
      if (src.bump && BUMP[style]) {
        const b = src.bump.clone(); b.needsUpdate = true; b.repeat.set(rx, ry);
        o.bumpMap = b; o.bumpScale = BUMP[style];
      }
      const m = new THREE.MeshStandardMaterial(o);
      matCache[key] = m; return m;
    }

    const colliders = [];

    function addBox(x1, x2, y1, y2, z1, z2, style, o) {
      o = o || {};
      const w = x2 - x1, h = y2 - y1, d = z2 - z1;
      const geo = new THREE.BoxGeometry(w, h, d);
      const sx = matFor(style, d, h), sz = matFor(style, w, h), top = matFor(o.top || style, w, d);
      const mesh = new THREE.Mesh(geo, [sx, sx, top, top, sz, sz]);
      mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
      mesh.castShadow = o.shadow !== false; mesh.receiveShadow = true;
      root.add(mesh);
      if (o.collide !== false) colliders.push({ minX: x1, maxX: x2, minY: y1, maxY: y2, minZ: z1, maxZ: z2, walkable: !!o.walkable });
      if (o.teal) {
        addBox(x1 - 0.035, x2 + 0.035, y1, y1 + 1.15, z1 - 0.035, z2 + 0.035, 'teal', { collide: false, shadow: false });
      }
      return mesh;
    }
    function solid(x1, x2, y1, y2, z1, z2, walkable) {
      colliders.push({ minX: x1, maxX: x2, minY: y1, maxY: y2, minZ: z1, maxZ: z2, walkable: !!walkable });
    }
    function crate(x, y, z, s, dark, rotY) {
      const g = new THREE.BoxGeometry(s, s, s);
      const m = matFor(dark ? 'crateDark' : 'crate', s, s);
      const mesh = new THREE.Mesh(g, [m, m, matFor('crateDark', s, s), m, m, m]);
      mesh.position.set(x, y + s / 2, z);
      if (rotY) mesh.rotation.y = rotY;
      mesh.castShadow = true; mesh.receiveShadow = true;
      root.add(mesh);
      const h = s / 2 + 0.12;
      solid(x - h, x + h, y, y + s, z - h, z + h, false);
      return mesh;
    }

    // ================= SKY & LIGHTS =================
    const skyGeo = new THREE.SphereGeometry(170, 32, 20);
    const skyMat = new THREE.MeshBasicMaterial({ map: SL.Tex.sky, side: THREE.BackSide, fog: false, depthWrite: false });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.rotation.y = 0.7; root.add(sky);

    // cloud cards
    const cloudMat = new THREE.MeshBasicMaterial({ map: SL.Tex.cloud, transparent: true, opacity: 0.92, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const clouds = [];
    const cl = [[-70, 52, -120, 60, 30], [40, 62, -130, 74, 36], [110, 46, -40, 55, 26], [-120, 50, 20, 62, 28], [20, 68, 120, 80, 34], [-40, 44, 110, 50, 24]];
    cl.forEach(c => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(c[3], c[4]), cloudMat);
      p.position.set(c[0], c[1], c[2]);
      p.lookAt(0, 8, 0);
      root.add(p); clouds.push(p);
    });

    const hemi = new THREE.HemisphereLight(0xcde8ff, 0xcaa87a, 0.72);
    root.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff0d2, 1.55);
    sun.position.set(24, 42, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 130;
    sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
    sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    root.add(sun);
    root.add(sun.target);
    const fill = new THREE.DirectionalLight(0x9fd0ff, 0.32);
    fill.position.set(-20, 18, -26); root.add(fill);
    const fog = new THREE.Fog(0xcfe6f7, 48, 150);

    // ================= FLOOR =================
    {
      const fm = matFor('floor', 50, 44); fm.map.repeat.set(50 / 2.4, 44 / 2.4); fm.bumpMap.repeat.set(50 / 2.4, 44 / 2.4);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(50, 44), fm);
      fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, 0);
      fl.receiveShadow = true; root.add(fl);
      solid(-26, 26, -1, 0, -22, 22, true); // ground collider (walkable)
    }

    // ================= OUTER WALLS =================
    const H = 8.4;
    addBox(-25.6, 25.6, 0, H, -21.2, -20.0, 'sand', { teal: true });      // north
    addBox(-25.6, 25.6, 0, H, 20.0, 21.2, 'sand', { teal: true });       // south
    addBox(-25.2, -24.0, 0, H, -20.0, 20.0, 'sand', { teal: true });      // west
    addBox(24.0, 25.2, 0, H, -20.0, 20.0, 'sand', { teal: true });       // east
    // crenellations (visual only)
    for (let x = -24; x <= 24; x += 3) {
      addBox(x - 0.75, x + 0.75, H, H + 0.9, -20.9, -20.3, 'sand', { collide: false });
      addBox(x - 0.75, x + 0.75, H, H + 0.9, 20.3, 20.9, 'sand', { collide: false });
    }
    for (let z = -18; z <= 18; z += 3) {
      addBox(-24.9, -24.3, H, H + 0.9, z - 0.75, z + 0.75, 'sand', { collide: false });
      addBox(24.3, 24.9, H, H + 0.9, z - 0.75, z + 0.75, 'sand', { collide: false });
    }
    // pilasters along outer walls for depth
    for (let z = -15; z <= 15; z += 7.5) {
      addBox(-24.55, -24.0, 0, 5.2, z - 0.5, z + 0.5, 'sandB', { collide: false });
      addBox(24.0, 24.55, 0, 5.2, z - 0.5, z + 0.5, 'sandB', { collide: false });
    }
    // red-tinted upper cornice strip on south wall (like reference roof accent)
    addBox(-25.6, 25.6, H - 1.1, H - 0.45, 19.92, 20.0, 'teal', { collide: false, shadow: false });

    // ================= TERRACES =================
    // Left terrace (stairs)
    addBox(-22, -9, 0, 2.0, -16, -6, 'sand', { walkable: true, top: 'floor', teal: true });
    // Right terrace (ramp)
    addBox(9, 22, 0, 2.0, -16, -6, 'sand', { walkable: true, top: 'floor', teal: true });

    // Left stairs: 6 steps from z=-3 (bottom) to z=-6 (top), x -15..-11
    for (let i = 0; i < 6; i++) {
      const z1 = -3 - i * 0.5, z2 = z1 - 0.5, top = (i + 1) * (2 / 6);
      addBox(-15, -11, 0, top, z2, z1, 'floor', { walkable: true, top: 'floor' });
    }
    // stair cheek walls
    addBox(-15.65, -15.0, 0, 2.15, -6, -2.9, 'sandB', { teal: true });
    addBox(-11.0, -10.35, 0, 2.15, -6, -2.9, 'sandB', { teal: true });
    // cream trim caps on cheeks
    addBox(-15.7, -14.95, 2.15, 2.32, -6.05, -2.85, 'plaster', { collide: false });
    addBox(-11.05, -10.3, 2.15, 2.32, -6.05, -2.85, 'plaster', { collide: false });

    // Right ramp: 8 steps z=1 → -6, x 11..15
    for (let i = 0; i < 8; i++) {
      const z1 = 1 - i * 0.875, z2 = z1 - 0.875, top = (i + 1) * 0.25;
      solid(11, 15, 0, top, z2, z1, true);
    }
    { // ramp visual
      const g = new THREE.BoxGeometry(4, 0.22, 7.28);
      const m = matFor('floor', 4, 7.28);
      const ramp = new THREE.Mesh(g, [m, m, matFor('floor', 4, 7.28), m, m, m]);
      ramp.position.set(13, 0.9, -2.5); ramp.rotation.x = 0.278;
      ramp.castShadow = true; ramp.receiveShadow = true; root.add(ramp);
    }
    addBox(10.35, 11.0, 0, 1.3, -6, 0.9, 'sandB', { teal: true });
    addBox(15.0, 15.65, 0, 1.3, -6, 0.9, 'sandB', { teal: true });
    addBox(10.3, 11.05, 1.3, 1.47, -6.05, 0.95, 'plaster', { collide: false });
    addBox(14.95, 15.7, 1.3, 1.47, -6.05, 0.95, 'plaster', { collide: false });

    // Terrace parapets (teal painted)
    // left terrace south edge (gap at stairs x -15..-11)
    addBox(-22, -15.65, 2.0, 3.05, -6.0, -5.55, 'sand', { teal: true });
    addBox(-10.35, -9, 2.0, 3.05, -6.0, -5.55, 'sand', { teal: true });
    // left terrace east edge (gap z -11..-9 to drop down)
    addBox(-9.45, -9.0, 2.0, 2.95, -16, -11, 'teal', {});
    addBox(-9.45, -9.0, 2.0, 2.95, -9, -6, 'teal', {});
    // right terrace south edge (gap at ramp x 11..15)
    addBox(15.65, 22, 2.0, 3.05, -6.0, -5.55, 'sand', { teal: true });
    addBox(9, 10.35, 2.0, 3.05, -6.0, -5.55, 'sand', { teal: true });
    // right terrace west edge
    addBox(9.0, 9.45, 2.0, 2.95, -16, -11, 'teal', {});
    addBox(9.0, 9.45, 2.0, 2.95, -9, -6, 'teal', {});
    // cream cap trim along parapet tops
    addBox(-22, -15.65, 3.05, 3.2, -6.05, -5.5, 'plaster', { collide: false });
    addBox(-10.35, -9, 3.05, 3.2, -6.05, -5.5, 'plaster', { collide: false });
    addBox(15.65, 22, 3.05, 3.2, -6.05, -5.5, 'plaster', { collide: false });
    addBox(9, 10.35, 3.05, 3.2, -6.05, -5.5, 'plaster', { collide: false });
    // terrace back rails against outer wall not needed

    // terrace contents
    crate(-19, 2, -13.2, 1.5, false);
    crate(-11.6, 2, -14.0, 1.4, false, 0.25);
    crate(-16.2, 2, -8.8, 1.2, true);
    crate(18.8, 2, -13.2, 1.5, true);
    crate(20.0, 2, -9.8, 1.3, false, -0.2);
    addBox(12.2, 14.2, 2.0, 3.05, -11.2, -10.4, 'sandB', { teal: true });
    addBox(-19.8, -17.8, 2.0, 3.05, -10.4, -9.6, 'sandB', { teal: true });

    // ================= NORTH GATE (arch wall) =================
    const GZ1 = -17.0, GZ2 = -16.0, GH = 6.4;
    addBox(-9, -1.5, 0, GH, GZ1, GZ2, 'sand', { teal: true });
    addBox(1.5, 9, 0, GH, GZ1, GZ2, 'sand', { teal: true });
    addBox(-1.5, 1.5, 3.4, GH, GZ1, GZ2, 'sand', {});
    // arch ring (visual)
    function archRing(cx, cy, cz, r0, r1) {
      const segs = 7;
      const m = matFor('plaster', 1, 1);
      for (let i = 0; i < segs; i++) {
        const a = (i + 0.5) / segs * Math.PI;
        const rr = (r0 + r1) / 2, len = (Math.PI * rr) / segs + 0.04;
        const g = new THREE.BoxGeometry(len, r1 - r0, 1.08);
        const mesh = new THREE.Mesh(g, m);
        mesh.position.set(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, cz);
        mesh.rotation.z = a + Math.PI / 2;
        mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh);
      }
    }
    archRing(0, 3.4, -16.5, 1.5, 1.98);
    // gate crenellations
    for (let x = -8; x <= 8; x += 2.6) addBox(x - 0.6, x + 0.6, GH, GH + 0.75, GZ1 + 0.1, GZ2 - 0.1, 'sand', { collide: false });
    // banners
    const bannerMat = new THREE.MeshStandardMaterial({ map: SL.Tex.teal.map, roughness: 0.85 });
    [-5.4, 5.4].forEach(bx => {
      const bn = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 2.4), bannerMat);
      bn.position.set(bx, 4.2, GZ2 + 0.03); root.add(bn);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.04), new THREE.MeshStandardMaterial({ color: 0xff6a5e, roughness: 0.7 }));
      stripe.position.set(bx, 4.0, GZ2 + 0.05); root.add(stripe);
    });

    // ================= SIDE ARCH WALLS =================
    function archWall(xa, xb, z1, z2, h, openW) {
      const cx = (xa + xb) / 2;
      const l = cx - openW / 2, r = cx + openW / 2;
      addBox(xa, l, 0, h, z1, z2, 'sand', { teal: true });
      addBox(r, xb, 0, h, z1, z2, 'sand', { teal: true });
      addBox(l, r, 3.25, h, z1, z2, 'sand', {});
      archRing(cx, 3.25, (z1 + z2) / 2, openW / 2, openW / 2 + 0.46);
      for (let x = Math.ceil(xa) + 0.5; x <= xb; x += 2.2) addBox(x - 0.5, x + 0.5, h, h + 0.6, z1 + 0.1, z2 - 0.1, 'sand', { collide: false });
    }
    archWall(-20.5, -14.5, 5.6, 6.6, 4.6, 2.8);
    archWall(14.5, 20.5, 5.6, 6.6, 4.6, 2.8);

    // ================= COURTYARD =================
    // central dais with steps
    addBox(-3.5, 3.5, 0, 0.9, -4.5, 2.5, 'sand', { walkable: true, top: 'floor', teal: true });
    addBox(-2, 2, 0, 0.45, 2.5, 3.15, 'floor', { walkable: true });
    addBox(-4.15, -3.5, 0, 0.45, -1.5, 0.5, 'floor', { walkable: true });
    addBox(3.5, 4.15, 0, 0.45, -1.5, 0.5, 'floor', { walkable: true });
    crate(0, 0.9, -1.4, 1.4, true);
    addBox(-3.0, -1.8, 0.9, 1.95, 0.6, 1.6, 'sandB', { teal: true });
    addBox(1.8, 3.0, 0.9, 1.95, 0.6, 1.6, 'sandB', { teal: true });

    // courtyard crate stacks
    crate(-7.2, 0, 5.2, 1.5, false, 0.12);
    crate(-7.2, 1.5, 5.2, 1.3, true, -0.1);
    crate(-8.9, 0, 6.2, 1.3, true, 0.3);
    crate(7.2, 0, 5.2, 1.5, true, -0.15);
    crate(7.2, 1.5, 5.2, 1.3, false, 0.2);
    crate(8.9, 0, 6.4, 1.2, false, -0.3);
    crate(-21.0, 0, 11.2, 1.4, false, 0.2);
    crate(21.0, 0, 11.2, 1.4, true, 0.15);
    crate(-21.2, 0, -3.6, 1.2, true, 0.4);
    crate(21.2, 0, -3.6, 1.2, false, -0.3);
    crate(-12.6, 0, 14.0, 1.4, true, 0.2);
    crate(12.6, 0, 14.0, 1.4, false, -0.2);

    // low cover walls near player spawn
    addBox(-6.2, -3.2, 0, 1.25, 12.0, 12.85, 'sandB', { teal: true });
    addBox(3.2, 6.2, 0, 1.25, 12.0, 12.85, 'sandB', { teal: true });
    addBox(-6.3, -3.1, 1.25, 1.39, 11.9, 12.95, 'plaster', { collide: false });
    addBox(3.1, 6.3, 1.25, 1.39, 11.9, 12.95, 'plaster', { collide: false });

    // mid columns
    [[-10.5, 9.2], [10.5, 9.2], [-10.5, -2.2], [10.5, -2.2]].forEach(c => {
      addBox(c[0] - 0.45, c[0] + 0.45, 0, 3.4, c[1] - 0.45, c[1] + 0.45, 'sandB', { teal: true });
      addBox(c[0] - 0.6, c[0] + 0.6, 3.4, 3.65, c[1] - 0.6, c[1] + 0.6, 'plaster', { collide: false });
    });

    // low sandbag-ish stone blocks mid-court (kept clear of the stair / ramp approaches)
    addBox(-18.6, -16.6, 0, 1.05, 0.5, 2.7, 'sandB', { teal: true });
    addBox(16.6, 18.6, 0, 1.05, 0.5, 2.7, 'sandB', { teal: true });

    // ================= SPAWNS =================
    const spawns = [
      { x: 0, y: 0, z: -18.4 }, { x: -5.5, y: 0, z: -18.4 }, { x: 5.5, y: 0, z: -18.4 },
      { x: -23.0, y: 0, z: 10.0 }, { x: 23.0, y: 0, z: 10.0 },
      { x: -23.0, y: 0, z: -18.2 }, { x: 23.0, y: 0, z: -18.2 },
      { x: -16.0, y: 2, z: -13.6 }, { x: 16.0, y: 2, z: -13.6 },
      { x: -23.0, y: 0, z: 2.0 }, { x: 23.0, y: 0, z: 2.0 }
    ];

    // aim-range target spots (x, y = feet ground height, move = m/s along axis, range = half amplitude)
    const aimSpots = [
      { x: 0, y: 0, z: 8.4, move: 0 },
      { x: -2.6, y: 0, z: 4.6, move: 0 },
      { x: 4.6, y: 0, z: 1.2, move: 0 },
      { x: -5.6, y: 0, z: 0.4, move: 0 },
      { x: 0, y: 0.9, z: 1.0, move: 0 },
      { x: -8.5, y: 0, z: -3.2, move: 0 },
      { x: 8.5, y: 0, z: -3.2, move: 0 },
      { x: -6.6, y: 0, z: -11.0, move: 0 },
      { x: 6.6, y: 0, z: -11.0, move: 0 },
      { x: -17.0, y: 2, z: -8.2, move: 0 },
      { x: 17.0, y: 2, z: -8.2, move: 0 },
      { x: 0, y: 0, z: 4.2, move: 4.2, axis: 'x', range: 3.0 },
      { x: -3.4, y: 0, z: 7.2, move: 2.6, axis: 'x', range: 2.1 },
      { x: 3.4, y: 0, z: 7.2, move: 2.6, axis: 'x', range: 2.1 },
      { x: 4.5, y: 0, z: -2.6, move: 3.2, axis: 'z', range: 2.6 }
    ];

    return {
      id: 'sand', name: '사암 중정',
      root, fog, colliders, spawns, aimSpots,
      playerSpawn: { x: 0, y: 0, z: 16.8, yaw: 0 },
      bounds: { minX: -23.5, maxX: 23.5, minZ: -19.5, maxZ: 19.5 },
      titleCam: { r: 13.4, h: 3.6, bob: 0.45, zoff: -3.2, tx: 0, ty: 2.3, tz: -3.5 },
      sun, sky, clouds, hemi
    };
  }

  SL.Map = { build };
})();
