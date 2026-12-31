/* SANDLINE — enemy models v6: CC0 tactical robot GLBs (skinned + animated, guns attached to the right-hand bone)
 *   - SL.EnemyData (enemies-data.js, base64 embedded GLB, CC0 1.0 — base "humanoid-robot" by mintdotgg/free-animated-3d-characters,
 *     reworked: decimated 2.8-3.1k tris, dark armor/suit palette, emissive visor/core, type add-ons, 5 clips: Idle/Walk/Run/Aim/AimWalk)
 *   - 100% API compatible with v4: create(type) → { root, body, head, armL, armR, gun, muzzle, hit, bulk, bar, setBar, setFlash, animate, kickShot, shoot }
 *   - If enemies-data.js is missing / still parsing → procedural v4 box-robot fallback (same API). */
(function () {
  const SL = (window.SL = window.SL || {});
  const V3 = THREE.Vector3;

  // ---------------------------------------------------------------- shared geometries
  function makePlateGeo() {
    const sh = new THREE.Shape();
    const r = 0.16, h = 0.5;
    sh.moveTo(-h + r, -h); sh.lineTo(h - r, -h); sh.quadraticCurveTo(h, -h, h, -h + r);
    sh.lineTo(h, h - r); sh.quadraticCurveTo(h, h, h - r, h);
    sh.lineTo(-h + r, h); sh.quadraticCurveTo(-h, h, -h, h - r);
    sh.lineTo(-h, -h + r); sh.quadraticCurveTo(-h, -h, -h + r, -h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.84, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1, curveSegments: 2, steps: 1 });
    g.translate(0, 0, -0.42);
    g.computeVertexNormals();
    return g;
  }
  const G = {
    box: new THREE.BoxGeometry(1, 1, 1),
    plate: makePlateGeo(),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
    cyl16: new THREE.CylinderGeometry(1, 1, 1, 16),
    sph: new THREE.SphereGeometry(1, 12, 8),
    dome: new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.60),
    torus: new THREE.TorusGeometry(1, 0.16, 6, 16),
    cone: new THREE.ConeGeometry(1, 1, 10)
  };

  // ---------------------------------------------------------------- geometry merger (one draw call per material per rigid part)
  function binder(group) {
    const bins = new Map();
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new V3(), S = new V3();
    return {
      add(mat, geo, sx, sy, sz, x, y, z, rx, ry, rz) {
        const g = geo.index ? geo.toNonIndexed() : geo.clone();
        E.set(rx || 0, ry || 0, rz || 0); Q.setFromEuler(E);
        P.set(x || 0, y || 0, z || 0); S.set(sx, sy, sz);
        M.compose(P, Q, S);
        g.applyMatrix4(M);
        let list = bins.get(mat); if (!list) bins.set(mat, list = []);
        list.push(g);
        return g;
      },
      bake() {
        for (const [mat, list] of bins) {
          let total = 0; for (const g of list) total += g.attributes.position.count;
          const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
          let o = 0;
          for (const g of list) {
            const n = g.attributes.position.count;
            pos.set(g.attributes.position.array, o * 3);
            nor.set(g.attributes.normal.array, o * 3);
            if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
            o += n; g.dispose();
          }
          const bg = new THREE.BufferGeometry();
          bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          bg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          bg.computeBoundingSphere();
          const mesh = new THREE.Mesh(bg, mat);
          mesh.castShadow = true; mesh.receiveShadow = false;
          group.add(mesh);
        }
        bins.clear();
      }
    };
  }

  const SPEC = {
    rifle: { bulk: 1.0, hp: 100, speed: 2.7, accent: 'coral', trim: null, visor: 0xff3b30, visorGlow: 2.6, core: 0xff5a3a, coreGlow: 2.2, base: 'charcoalDark', base2: 'charcoal', eyeName: '라이플 봇' },
    rusher: { bulk: 0.86, hp: 70, speed: 5.4, accent: 'orange', trim: null, visor: 0xff9a2e, visorGlow: 2.8, core: 0xffa030, coreGlow: 2.4, base: 'charcoal', base2: 'charcoalDark', eyeName: '러셔 봇' },
    heavy: { bulk: 1.3, hp: 420, speed: 2.0, accent: 'purple', trim: 'gold', visor: 0xb46bff, visorGlow: 2.8, core: 0xc080ff, coreGlow: 2.6, base: 'charcoalDark', base2: 'slateDark', eyeName: '헤비 봇' },
    boss: { bulk: 1.62, hp: 900, speed: 1.75, accent: 'gold', trim: 'purple', visor: 0xff7a3a, visorGlow: 3.2, core: 0xffb03a, coreGlow: 3.0, base: 'charcoalDark', base2: 'charcoal', eyeName: '샌드 타이탄' }
  };

  function matFor(key, rough, metal) {
    return new THREE.MeshStandardMaterial({ map: SL.Tex.gun[key], roughness: rough, metalness: metal, emissive: 0x000000, emissiveIntensity: 0, envMap: SL.envCube || null, envMapIntensity: 0.55 });
  }

  // ---------------------------------------------------------------- weapon builders (gun-local: origin = trigger/grip, +z = muzzle)
  function buildGun(type, mats, gun) {
    const b = binder(gun);
    const dk = mats.dark, mt = mats.metal, ac = mats.accent, b2 = mats.base2, tr = mats.trim || mats.accent, co = mats.core;
    let muzzle = new V3(0, 0.01, 0.6), kick = 1.0;
    if (type === 'rifle') {
      // tactical carbine: receiver + rail + railed handguard + barrel + brake + stock + mag + optic
      b.add(dk, G.plate, 0.062, 0.095, 0.30, 0, 0.005, 0.02);
      b.add(mt, G.box, 0.036, 0.022, 0.34, 0, 0.062, 0.03);
      for (let i = 0; i < 7; i++) b.add(dk, G.box, 0.042, 0.012, 0.02, 0, 0.078, -0.09 + i * 0.045);
      b.add(b2, G.plate, 0.064, 0.074, 0.25, 0, 0.012, 0.285);
      for (let i = 0; i < 5; i++) b.add(dk, G.box, 0.068, 0.016, 0.022, 0, 0.017, 0.19 + i * 0.048);
      b.add(dk, G.box, 0.02, 0.02, 0.2, 0.04, 0.035, 0.285);       // side rail
      b.add(dk, G.cyl, 0.013, 0.2, 0.013, 0, 0.012, 0.50, Math.PI / 2);   // barrel
      b.add(mt, G.cyl, 0.024, 0.075, 0.024, 0, 0.012, 0.605, Math.PI / 2); // muzzle brake
      b.add(dk, G.box, 0.05, 0.05, 0.026, 0, 0.012, 0.575);             // brake collar
      b.add(dk, G.cyl, 0.013, 0.10, 0.013, 0, -0.085, 0.305, 0.18); // foregrip
      // stock (skeletal)
      b.add(dk, G.box, 0.04, 0.036, 0.22, 0, 0.045, -0.19);
      b.add(b2, G.box, 0.046, 0.024, 0.12, 0, 0.082, -0.20);             // cheek rest
      b.add(dk, G.box, 0.052, 0.13, 0.03, 0, -0.015, -0.30);             // butt pad
      b.add(dk, G.box, 0.036, 0.09, 0.03, 0, 0.0, -0.275);
      // pistol grip + magazine
      b.add(dk, G.plate, 0.042, 0.12, 0.055, 0, -0.10, -0.055, 0.28);
      b.add(dk, G.plate, 0.038, 0.175, 0.075, 0, -0.115, 0.065, -0.16);
      b.add(ac, G.box, 0.044, 0.022, 0.085, 0, -0.20, 0.078, -0.16);
      // red-dot optic with glowing lens
      b.add(mt, G.box, 0.044, 0.024, 0.08, 0, 0.085, 0.045);
      b.add(mt, G.box, 0.05, 0.05, 0.014, 0, 0.12, 0.015);
      b.add(mt, G.box, 0.05, 0.05, 0.014, 0, 0.12, 0.08);
      b.add(mt, G.box, 0.014, 0.05, 0.065, -0.022, 0.12, 0.048);
      b.add(mt, G.box, 0.014, 0.05, 0.065, 0.022, 0.12, 0.048);
      b.add(co, G.box, 0.02, 0.02, 0.006, 0, 0.12, 0.047);
      b.add(ac, G.box, 0.02, 0.03, 0.03, 0.036, 0.045, 0.03);           // charging handle
      muzzle = new V3(0, 0.012, 0.645); kick = 1.0;
    } else if (type === 'rusher') {
      // compact SMG / sawn-off shotgun: twin short barrels + shroud + folding stock + drum stick
      b.add(dk, G.plate, 0.066, 0.10, 0.24, 0, 0.0, 0.0);
      b.add(ac, G.plate, 0.058, 0.07, 0.16, 0, 0.03, 0.11);
      b.add(dk, G.cyl, 0.016, 0.17, 0.016, -0.018, 0.022, 0.27, Math.PI / 2);
      b.add(dk, G.cyl, 0.016, 0.17, 0.016, 0.018, 0.022, 0.27, Math.PI / 2);
      b.add(mt, G.box, 0.058, 0.026, 0.05, 0, 0.022, 0.335);              // muzzle clamp
      b.add(mt, G.box, 0.048, 0.02, 0.13, 0, 0.062, 0.21);               // top heat shroud
      for (let i = 0; i < 4; i++) b.add(co, G.box, 0.03, 0.008, 0.016, 0, 0.072, 0.17 + i * 0.03); // glowing vent slits
      b.add(dk, G.plate, 0.052, 0.052, 0.12, 0, -0.045, 0.23, 0.08);     // pump / foregrip
      // short magazine + grip
      b.add(dk, G.plate, 0.038, 0.15, 0.06, 0, -0.105, 0.02, -0.12);
      b.add(ac, G.box, 0.044, 0.02, 0.07, 0, -0.178, 0.03, -0.12);
      b.add(dk, G.plate, 0.042, 0.115, 0.052, 0, -0.10, -0.085, 0.3);
      // folded wire stock along the left side
      b.add(mt, G.box, 0.016, 0.016, 0.24, -0.05, 0.03, -0.15);
      b.add(mt, G.box, 0.016, 0.13, 0.05, -0.05, -0.02, -0.265);
      b.add(dk, G.box, 0.03, 0.03, 0.035, 0, 0.07, -0.05);
      b.add(co, G.box, 0.012, 0.012, 0.03, 0.02, 0.07, 0.02);            // status LED
      muzzle = new V3(0, 0.022, 0.365); kick = 1.15;
    } else if (type === 'heavy') {
      // heavy minigun / LMG: clustered barrels, drum mag, energy coils
      b.add(dk, G.plate, 0.11, 0.135, 0.36, 0, 0.0, 0.0);
      b.add(b2, G.plate, 0.085, 0.09, 0.22, 0, 0.02, 0.26);
      // 3 barrels in a triangle
      const bo = [[0, 0.032], [-0.032, -0.022], [0.032, -0.022]];
      for (const q of bo) b.add(mt, G.cyl, 0.016, 0.46, 0.016, q[0], q[1] + 0.01, 0.42, Math.PI / 2);
      b.add(mt, G.cyl, 0.06, 0.05, 0.06, 0, 0.01, 0.47, Math.PI / 2);    // front clamp
      b.add(mt, G.cyl, 0.064, 0.045, 0.064, 0, 0.01, 0.62, Math.PI / 2);     // muzzle clamp
      for (const zz of [0.33, 0.41, 0.55]) b.add(co, G.torus, 0.052, 0.052, 0.052, 0, 0.01, zz); // energy coils
      b.add(tr, G.box, 0.03, 0.035, 0.5, 0, 0.085, 0.3);                 // top rail
      b.add(dk, G.box, 0.04, 0.05, 0.14, 0, 0.105, 0.1);                 // carry handle
      b.add(dk, G.box, 0.04, 0.05, 0.05, 0, 0.09, 0.02);
      b.add(dk, G.box, 0.04, 0.05, 0.05, 0, 0.09, 0.19);
      // drum magazine (axis along x)
      b.add(b2, G.cyl16, 0.125, 0.095, 0.125, 0.015, -0.13, 0.06, 0, 0, Math.PI / 2);
      b.add(tr, G.cyl16, 0.132, 0.03, 0.132, 0.055, -0.13, 0.06, 0, 0, Math.PI / 2);
      b.add(co, G.cyl16, 0.045, 0.10, 0.045, 0.072, -0.13, 0.06, 0, 0, Math.PI / 2);
      b.add(ac, G.box, 0.03, 0.06, 0.14, 0, -0.055, -0.02, 0.2);          // feed chute
      b.add(dk, G.plate, 0.045, 0.12, 0.06, 0, -0.1, -0.12, 0.3);         // grip
      b.add(dk, G.box, 0.05, 0.09, 0.2, 0, 0.03, -0.26);                 // rear brace stock
      b.add(tr, G.box, 0.058, 0.12, 0.035, 0, 0.0, -0.35);
      muzzle = new V3(0, 0.01, 0.665); kick = 1.35;
    } else {
      // boss: heavy plasma railgun — twin rails, glowing core, coil rings, emitter prongs
      b.add(dk, G.plate, 0.13, 0.15, 0.42, 0, 0.0, 0.02);
      b.add(tr, G.plate, 0.11, 0.11, 0.2, 0, 0.03, -0.2);
      // twin rails
      for (const sy of [-1, 1]) b.add(dk, G.box, 0.032, 0.05, 0.62, 0, 0.03 + sy * 0.045, 0.36);
      b.add(co, G.cyl, 0.02, 0.56, 0.02, 0, 0.03, 0.36, Math.PI / 2);      // glowing plasma core
      for (const zz of [0.16, 0.3, 0.44, 0.58]) b.add(tr, G.torus, 0.066, 0.066, 0.066, 0, 0.03, zz);
      // front emitter prongs
      for (const sy of [-1, 1]) b.add(tr, G.plate, 0.04, 0.07, 0.13, 0, 0.03 + sy * 0.075, 0.7, 0);
      b.add(co, G.box, 0.05, 0.05, 0.03, 0, 0.03, 0.69);
      b.add(co, G.box, 0.03, 0.04, 0.2, 0, 0.085, 0.42, 0);               // top glow slit
      // power cells + vents at the rear
      b.add(b2, G.plate, 0.12, 0.14, 0.2, 0, -0.02, -0.3);
      b.add(co, G.box, 0.08, 0.02, 0.14, 0, 0.03, -0.3);
      b.add(co, G.box, 0.08, 0.02, 0.14, 0, -0.07, -0.3);
      b.add(tr, G.box, 0.02, 0.2, 0.02, -0.065, 0.0, -0.32);
      b.add(tr, G.box, 0.02, 0.2, 0.02, 0.065, 0.0, -0.32);
      // side fins & sight
      for (const sx of [-1, 1]) { b.add(ac, G.plate, 0.03, 0.08, 0.26, sx * 0.075, 0.06, 0.09, 0, 0, sx * 0.25); }
      b.add(mt, G.box, 0.05, 0.04, 0.14, 0, 0.12, 0.02);
      b.add(co, G.box, 0.03, 0.03, 0.03, 0, 0.145, 0.08);
      b.add(dk, G.plate, 0.05, 0.13, 0.065, 0, -0.11, -0.1, 0.3);
      b.add(dk, G.plate, 0.055, 0.11, 0.06, 0, -0.095, 0.14, -0.1);
      muzzle = new V3(0, 0.03, 0.78); kick = 1.6;
    }
    b.bake();
    return { muzzle, kick };
  }

  // ---------------------------------------------------------------- 2-bone IK so both hands sit on the weapon
  const DOWN = new V3(0, -1, 0);
  function solveArm(arm, elbow, target, pole, L1, L2) {
    const S = arm.position;
    const d = target.clone().sub(S); let dist = d.length();
    const maxD = L1 + L2 - 0.004;
    if (dist > maxD) { d.multiplyScalar(maxD / dist); dist = maxD; }
    if (dist < 0.04) { d.set(0, -0.04, 0.001); dist = 0.04; }
    const dn = d.clone().divideScalar(dist);
    let cosA = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist);
    cosA = Math.max(-1, Math.min(1, cosA));
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const p = pole.clone().sub(dn.clone().multiplyScalar(pole.dot(dn)));
    if (p.lengthSq() < 1e-6) p.set(0, -1, 0);
    p.normalize();
    const upDir = dn.clone().multiplyScalar(cosA).addScaledVector(p, sinA).normalize();
    const E = S.clone().addScaledVector(upDir, L1);
    const foreDir = S.clone().add(d).sub(E).normalize();
    const qS = new THREE.Quaternion().setFromUnitVectors(DOWN, upDir);
    arm.quaternion.copy(qS);
    const foreLocal = foreDir.clone().applyQuaternion(qS.clone().invert());
    elbow.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(DOWN, foreLocal));
    return E;
  }

  // ---------------------------------------------------------------- model factory (procedural fallback)
  function createFallback(type) {
    const sp = SPEC[type];
    const B = sp.bulk;
    const heavy = type === 'heavy' || type === 'boss';
    const mats = {
      base: matFor(sp.base, 0.55, 0.45),
      base2: matFor(sp.base2, 0.62, 0.35),
      accent: matFor(sp.accent, 0.45, 0.25),
      trim: sp.trim ? matFor(sp.trim, 0.32, 0.8) : null,
      metal: matFor('steel', 0.36, 0.72),
      dark: new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.85, metalness: 0.1, emissive: 0x000000, emissiveIntensity: 0 }),
      visor: new THREE.MeshStandardMaterial({ color: 0x050505, emissive: new THREE.Color(sp.visor), emissiveIntensity: sp.visorGlow, roughness: 0.3, metalness: 0.2 }),
      core: new THREE.MeshStandardMaterial({ color: 0x050505, emissive: new THREE.Color(sp.core), emissiveIntensity: sp.coreGlow, roughness: 0.35, metalness: 0.3 })
    };
    mats.dark.map = SL.Tex.gun.fabric || null;
    const flashMats = [mats.base, mats.base2, mats.accent, mats.dark];
    if (mats.trim) flashMats.push(mats.trim);
    const baseEm = flashMats.map(m => ({ m, e: m.emissive.clone(), i: m.emissiveIntensity }));
    const T = mats.trim || mats.accent;

    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);   // body is scaled by bulk; death fall rotates this
    body.scale.setScalar(B);
    const torso = new THREE.Group(); torso.position.set(0, 0.92, 0); body.add(torso);

    // ================= legs =================
    function makeLeg(sx) {
      const g = new THREE.Group(); g.position.set(sx * 0.135, 0, 0); torso.add(g);
      const b = binder(g);
      // thigh
      b.add(mats.base2, G.plate, 0.185, 0.40, 0.22, 0, -0.21, 0.0);
      b.add(mats.dark, G.box, 0.165, 0.07, 0.20, 0, -0.09, 0.0);
      b.add(mats.accent, G.box, 0.10, 0.09, 0.045, 0, -0.17, 0.105);
      if (sx > 0) { // drop-leg holster
        b.add(mats.dark, G.plate, 0.075, 0.20, 0.13, 0.125, -0.22, 0.02);
        b.add(mats.dark, G.box, 0.05, 0.03, 0.15, 0.09, -0.12, 0.0);
        b.add(mats.metal, G.box, 0.06, 0.045, 0.02, 0.13, -0.14, 0.085);
      } else { // thigh pouch
        b.add(mats.base2, G.plate, 0.07, 0.14, 0.12, -0.11, -0.22, 0.04);
      }
      b.bake();
      // knee + shin
      const knee = new THREE.Group(); knee.position.set(0, -0.44, 0); g.add(knee);
      const kb = binder(knee);
      kb.add(mats.dark, G.box, 0.17, 0.075, 0.17, 0, 0.0, 0.0);
      kb.add(mats.base2, G.plate, 0.165, 0.15, 0.10, 0, -0.015, 0.085);
      kb.add(mats.accent, G.box, 0.085, 0.05, 0.03, 0, -0.015, 0.15);
      kb.add(mats.base2, G.plate, 0.155, 0.38, 0.18, 0, -0.245, 0.0);
      kb.add(mats.dark, G.box, 0.14, 0.09, 0.155, 0, -0.37, 0.0);
      kb.add(mats.accent, G.box, 0.10, 0.06, 0.03, 0, -0.30, 0.095);
      // combat boot
      kb.add(mats.dark, G.plate, 0.165, 0.14, 0.29, 0, -0.49, 0.045);
      kb.add(mats.base2, G.plate, 0.16, 0.09, 0.12, 0, -0.47, 0.14);
      kb.add(mats.dark, G.box, 0.18, 0.05, 0.34, 0, -0.55, 0.055);
      kb.bake();
      return { g, knee };
    }
    const legLp = makeLeg(-1), legRp = makeLeg(1);
    const legL = legLp.g, legR = legRp.g, kneeL = legLp.knee, kneeR = legRp.knee;

    // ================= torso =================
    {
      const b = binder(torso);
      b.add(mats.dark, G.plate, 0.36, 0.17, 0.25, 0, 0.05, 0.0);                  // pelvis
      b.add(mats.dark, G.box, 0.40, 0.065, 0.28, 0, 0.135, 0.0);                   // duty belt
      b.add(T, G.box, 0.07, 0.065, 0.03, 0, 0.135, 0.145);                         // buckle
      for (const px of [-0.15, -0.05, 0.05, 0.15]) b.add(mats.base2, G.plate, 0.085, 0.115, 0.075, px, 0.115, 0.125); // belt pouches
      b.add(mats.base2, G.plate, 0.11, 0.13, 0.12, -0.2, 0.10, 0.02);              // side pouch L
      b.add(mats.base2, G.plate, 0.085, 0.14, 0.11, 0.2, 0.10, 0.02);              // side pouch R
      b.add(mats.base2, G.plate, 0.33, 0.21, 0.225, 0, 0.245, 0.0);                // abdomen
      b.add(mats.dark, G.box, 0.30, 0.025, 0.235, 0, 0.30, 0.0);
      b.add(mats.base, G.plate, 0.47, 0.34, 0.29, 0, 0.45, 0.0);                   // chest core
      b.add(mats.base2, G.plate, 0.50, 0.20, 0.26, 0, 0.42, 0.02);                 // plate carrier wrap
      b.add(mats.accent, G.plate, 0.33, 0.21, 0.075, 0, 0.485, 0.15);              // chest armour plate
      b.add(T, G.box, 0.095, 0.15, 0.03, 0, 0.50, 0.185);                          // plate centre block
      for (const px of [-0.11, 0.0, 0.11]) b.add(mats.base2, G.plate, 0.085, 0.13, 0.065, px, 0.33, 0.175); // magazine pouches
      for (const px of [-0.15, 0.15]) b.add(mats.dark, G.box, 0.035, 0.32, 0.30, px, 0.50, 0.0);            // shoulder straps
      b.add(mats.dark, G.box, 0.10, 0.06, 0.05, -0.15, 0.56, 0.135);               // radio
      b.add(mats.dark, G.cyl, 0.009, 0.18, 0.009, -0.17, 0.66, 0.10, 0, 0, 0.12);  // radio antenna
      b.add(mats.base2, G.plate, 0.34, 0.36, 0.16, 0, 0.44, -0.20);                // backpack
      b.add(mats.base2, G.plate, 0.28, 0.10, 0.11, 0, 0.64, -0.19);                // top roll
      b.add(mats.accent, G.box, 0.16, 0.045, 0.02, 0, 0.50, -0.285);               // pack label
      b.add(mats.core, G.box, 0.05, 0.05, 0.02, 0.11, 0.36, -0.285);               // pack status light
      b.add(mats.dark, G.box, 0.10, 0.15, 0.075, -0.19, 0.34, -0.17);              // pack side pouch
      b.add(mats.dark, G.box, 0.10, 0.15, 0.075, 0.19, 0.34, -0.17);
      b.add(mats.base2, G.plate, 0.25, 0.10, 0.25, 0, 0.655, 0.0);                 // collar / neck guard
      if (heavy) {
        b.add(T, G.plate, 0.56, 0.09, 0.34, 0, 0.645, -0.01);                      // collar armour
        b.add(T, G.box, 0.30, 0.05, 0.06, 0, 0.20, 0.16);                          // chest trim bar
        b.add(mats.accent, G.plate, 0.64, 0.13, 0.40, 0, 0.105, 0.0);              // hip plates
        b.add(T, G.box, 0.14, 0.30, 0.06, -0.26, 0.42, 0.06);                      // side armour
        b.add(T, G.box, 0.14, 0.30, 0.06, 0.26, 0.42, 0.06);
        for (let i = 0; i < 4; i++) b.add(T, G.box, 0.035, 0.045, 0.02, -0.135 + i * 0.09, 0.575, 0.165); // ammo rail
        if (type === 'boss') {
          b.add(T, G.torus, 0.055, 0.055, 0.055, 0, 0.50, 0.19);                  // chest core ring
          b.add(mats.core, G.cyl16, 0.035, 0.03, 0.035, 0, 0.50, 0.20, Math.PI / 2);
        }
      }
      b.bake();
    }

    // ================= head =================
    const head = new THREE.Group(); head.position.set(0, 0.64, 0); torso.add(head);
    {
      const b = binder(head);
      b.add(mats.dark, G.cyl, 0.065, 0.11, 0.065, 0, 0.02, 0.0);                    // neck
      // helmet shell: beveled core + low dome + crest
      b.add(mats.base, G.plate, 0.27, 0.21, 0.28, 0, 0.185, -0.005);
      b.add(mats.base2, G.dome, 0.155, 0.15, 0.168, 0, 0.175, -0.008);
      b.add(mats.base2, G.plate, 0.115, 0.075, 0.31, 0, 0.295, -0.012);             // crest ridge
      b.add(mats.accent, G.box, 0.045, 0.03, 0.22, 0, 0.34, -0.03);                 // crest stripe
      b.add(mats.base2, G.plate, 0.24, 0.13, 0.07, 0, 0.085, -0.135);               // rear neck flap
      // visor frame + glowing visor (the headshot target)
      b.add(mats.dark, G.plate, 0.245, 0.115, 0.075, 0, 0.185, 0.132);
      b.add(mats.visor, G.plate, 0.205, 0.056, 0.03, 0, 0.19, 0.168);
      b.add(mats.visor, G.box, 0.05, 0.022, 0.02, 0.098, 0.15, 0.166);              // side sensor
      b.add(mats.visor, G.box, 0.05, 0.022, 0.02, -0.098, 0.15, 0.166);
      b.add(T, G.plate, 0.255, 0.045, 0.075, 0, 0.255, 0.142);                      // brow plate
      // jaw / rebreather + filters
      b.add(mats.dark, G.plate, 0.165, 0.095, 0.10, 0, 0.085, 0.115);
      b.add(mats.base2, G.cyl, 0.033, 0.075, 0.033, -0.068, 0.08, 0.16, Math.PI / 2);
      b.add(mats.base2, G.cyl, 0.033, 0.075, 0.033, 0.068, 0.08, 0.16, Math.PI / 2);
      b.add(mats.accent, G.box, 0.07, 0.026, 0.03, 0, 0.082, 0.17);
      // ear pods + comms
      b.add(mats.base2, G.plate, 0.065, 0.145, 0.135, -0.148, 0.16, 0.0);
      b.add(mats.base2, G.plate, 0.065, 0.145, 0.135, 0.148, 0.16, 0.0);
      b.add(mats.accent, G.box, 0.02, 0.06, 0.06, -0.183, 0.165, 0.01);
      b.add(mats.dark, G.cyl, 0.009, 0.17, 0.009, 0.165, 0.34, -0.07, 0, 0, -0.12); // antenna
      b.add(mats.dark, G.cyl, 0.008, 0.16, 0.008, 0.185, 0.09, 0.08, 1.25, 0, 0);   // mic boom
      b.add(mats.dark, G.box, 0.035, 0.03, 0.035, 0.185, 0.055, 0.155);
      if (heavy) {
        for (const sx of [-1, 1]) {
          b.add(mats.dark, G.cyl, 0.011, 0.24, 0.011, sx * 0.115, 0.42, -0.09, 0, 0, sx * -0.12);
          b.add(T, G.plate, 0.06, 0.15, 0.165, sx * 0.155, 0.12, 0.025);            // cheek guards
        }
        b.add(T, G.plate, 0.20, 0.05, 0.06, 0, 0.085, 0.17);
        if (type === 'boss') {
          b.add(T, G.plate, 0.09, 0.20, 0.05, -0.12, 0.36, 0.02, 0, 0, 0.35);       // horn fins
          b.add(T, G.plate, 0.09, 0.20, 0.05, 0.12, 0.36, 0.02, 0, 0, -0.35);
          b.add(mats.core, G.box, 0.035, 0.035, 0.03, 0, 0.31, 0.14);               // forehead core
        }
      } else {
        b.add(mats.dark, G.cyl, 0.008, 0.14, 0.008, 0.10, 0.345, -0.115, 0, 0, -0.2);
      }
      b.bake();
    }

    // ================= weapon rig (arms + gun) =================
    const rig = new THREE.Group(); rig.position.set(0, 0.46, 0.05); torso.add(rig);
    const L1 = 0.30, L2 = 0.30, HAND = -0.295;
    const SH_X = 0.29;
    function makeArm(sx) {
      const arm = new THREE.Group(); arm.position.set(sx * SH_X, 0.015, 0.0); rig.add(arm);
      const ub = binder(arm);
      // pauldron (attached to the arm so it follows the shoulder)
      ub.add(mats.base2, G.plate, 0.24, 0.225, 0.30, sx * 0.05, 0.04, 0.0, 0, 0, sx * -0.22);
      ub.add(mats.base, G.plate, 0.17, 0.16, 0.24, sx * 0.045, 0.06, 0.0, 0, 0, sx * -0.22);
      ub.add(mats.accent, G.box, 0.07, 0.075, 0.05, sx * 0.085, 0.055, 0.145, 0, 0, sx * -0.22);
      if (heavy) {
        ub.add(T, G.plate, 0.28, 0.26, 0.35, sx * 0.065, 0.05, 0.0, 0, 0, sx * -0.26);
        ub.add(mats.accent, G.box, 0.10, 0.10, 0.055, sx * 0.085, 0.06, 0.185, 0, 0, sx * -0.26);
        ub.add(T, G.box, 0.06, 0.22, 0.05, sx * 0.17, 0.02, 0.0);
      }
      // upper arm
      ub.add(mats.dark, G.box, 0.115, 0.27, 0.13, 0, -0.14, 0.0);
      ub.add(mats.base2, G.plate, 0.135, 0.17, 0.155, 0, -0.14, 0.015);
      ub.add(mats.accent, G.box, 0.11, 0.03, 0.11, 0, -0.075, 0.0);
      ub.bake();
      const elbow = new THREE.Group(); elbow.position.set(0, -L1, 0); arm.add(elbow);
      const fb = binder(elbow);
      fb.add(mats.dark, G.box, 0.125, 0.10, 0.135, 0, 0.0, -0.02);                // elbow pad
      fb.add(mats.base2, G.plate, 0.10, 0.09, 0.10, 0, 0.0, -0.075);
      fb.add(mats.base2, G.plate, 0.125, 0.25, 0.145, 0, -0.135, 0.0);            // forearm guard
      fb.add(mats.dark, G.box, 0.10, 0.16, 0.11, 0, -0.14, 0.0);
      fb.add(mats.accent, G.box, 0.065, 0.055, 0.03, 0, -0.13, 0.072);
      fb.add(mats.dark, G.plate, 0.105, 0.115, 0.12, 0, -0.30, 0.005);            // gloved hand
      fb.add(mats.base2, G.box, 0.09, 0.03, 0.06, 0, -0.30, 0.06);                // knuckle plate
      fb.bake();
      return { arm, elbow };
    }
    const armLp = makeArm(-1), armRp = makeArm(1);
    const armL = armLp.arm, elbowL = armLp.elbow, armR = armRp.arm, elbowR = armRp.elbow;

    // pose both hands onto the weapon (rig-local targets)
    const HR = new V3(0.145, -0.02, 0.145);       // trigger hand at the grip (right of centre, clearly in front of the vest)
    const HL = new V3(0.075, 0.02, HR.z + 0.30);  // support hand under the handguard
    solveArm(armR, elbowR, HR, new V3(0.66, -0.80, -0.30), L1, L2);
    solveArm(armL, elbowL, HL, new V3(-0.52, -0.82, 0.22), L1, L2);

    // weapon: child of the right forearm so arm rotation carries it; oriented along rig +z at rest
    const gun = new THREE.Group(); elbowR.add(gun);
    gun.position.set(0, HAND, 0.0);
    const qElbowR = armR.quaternion.clone().multiply(elbowR.quaternion);
    gun.quaternion.copy(qElbowR.clone().invert());
    gun.scale.setScalar(type === 'rusher' ? 1.12 : 1.16);   // chunky so the weapon reads clearly against the dark armour
    const gunRes = buildGun(type, mats, gun);
    const muzzle = new THREE.Object3D(); muzzle.position.copy(gunRes.muzzle); gun.add(muzzle);
    root.userData.muzzle = muzzle; root.userData.gun = gun;

    // ================= health bar (heavy / boss) =================
    let bar = null;
    if (heavy) {
      bar = new THREE.Group();
      const w = B > 1.4 ? 1.5 : 1.15;
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.08, 0.16), new THREE.MeshBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.75, depthTest: false }));
      const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.1), new THREE.MeshBasicMaterial({ color: type === 'boss' ? 0xffb03a : 0xb46bff, depthTest: false }));
      bg.renderOrder = 10; fg.renderOrder = 11;
      fg.position.z = 0.002;
      bar.add(bg); bar.add(fg);
      bar.position.set(0, 2.32 * B, 0);
      bar.userData = { w, fg };
      root.add(bar);
    }

    // ================= animation state =================
    let phase = Math.random() * 6.28;
    let aimK = 0, walkK = 0, kick = 0, tAim = 0;
    let shootR = 0.5; // randomises the micro recoil / breathing cycle when aiming
    const M = {
      type, spec: sp, root, body, torso, rig, head, legL, legR, kneeL, kneeR, armL, armR, elbowL, elbowR,
      gun, muzzle, mats, bar, bulk: B,
      hit: {
        headY: (0.92 + 0.64 + 0.175) * B + 0.02, headR: 0.215 * B,
        bodyY: 0.98 * B, bodyHalf: { x: 0.30 * B, y: 0.56 * B, z: 0.24 * B }
      },
      flash: 0, phase,
      walk: 0, aim: 0, recoil: 0,
      setFlash(v, col) {
        if (v > 0.01) {
          const cr = col ? col[0] : 1, cg = col ? col[1] : 1, cb = col ? col[2] : 1;
          for (const b of baseEm) { b.m.emissive.setRGB(cr, cg, cb); b.m.emissiveIntensity = v * 2.2; }
        } else {
          for (const b of baseEm) { b.m.emissive.copy(b.e); b.m.emissiveIntensity = b.i; }
        }
      },
      setBar(frac) {
        if (!bar) return;
        const w = bar.userData.w, f = Math.max(0.001, Math.min(1, frac));
        bar.userData.fg.scale.x = f;
        bar.userData.fg.position.x = -(1 - f) * w / 2;
      },
      // call on every shot to add weapon kick (also exposed as `shoot`)
      kickShot(v) { kick = Math.min(1.6, Math.max(kick, v === undefined ? 1 : v) * gunRes.kick); shootR = 0; },
      shoot() { this.kickShot(1); },
      animate(dt, speed, aiming) {
        if (speed && typeof speed === 'object') { aiming = !!speed.aiming; speed = speed.speed || 0; }
        aiming = !!aiming;
        walkK += ((Math.min(1, Math.abs(speed) / 2.6)) - walkK) * Math.min(1, dt * 8);
        aimK += ((aiming ? 1 : 0) - aimK) * Math.min(1, dt * 9);
        kick *= Math.pow(0.0008, dt);
        phase += dt * (2.0 + Math.abs(speed) * 2.5);
        const amp = walkK * 0.72, s = Math.sin(phase), c = Math.cos(phase);
        M.phase = phase; M.walk = walkK; M.aim = aimK; M.recoil = kick;

        // legs: swinging thighs with bending knees + heel plant
        const stride = 0.62;
        legL.rotation.x = s * amp * stride;
        legR.rotation.x = -s * amp * stride;
        kneeL.rotation.x = Math.max(0, -s) * amp * 1.15 + 0.05;
        kneeR.rotation.x = Math.max(0, s) * amp * 1.15 + 0.05;
        // foot roll (subtle)
        legL.rotation.z = 0.02; legR.rotation.z = -0.02;

        // torso: counter-rotation, bob, lean into the aim
        torso.position.y = 0.92 + Math.abs(c) * 0.032 * amp - 0.018 * aimK;
        torso.rotation.y = s * 0.08 * amp * (1 - aimK * 0.75);
        torso.rotation.x = 0.025 + 0.05 * amp * (1 - aimK) + 0.055 * aimK;
        torso.rotation.z = -s * 0.018 * amp;
        body.rotation.z = 0; // (game.js drives body.rotation.x for death fall)

        // head: scan while walking, settle onto the target when aiming
        head.rotation.x = 0.025 * (1 - aimK) - 0.055 * aimK;
        head.rotation.y = Math.sin(phase * 0.5) * 0.06 * amp * (1 - aimK);
        head.rotation.z = -s * 0.02 * amp;

        // weapon rig: low-ready when patrolling, shouldered and level when aiming
        tAim += dt * (0.6 + aimK * 1.4);
        const breathe = Math.sin(tAim * 1.9 + shootR * 4.0) * 0.011 * aimK;
        const lowPitch = 0.30 - 0.07 * amp;
        rig.rotation.x = (lowPitch * (1 - aimK) + (0.0 + breathe) * aimK) - kick * 0.17;
        rig.rotation.y = Math.sin(phase * 0.5) * 0.035 * amp * (1 - aimK) + (1 - aimK) * 0.05;
        rig.rotation.z = -s * 0.025 * amp * (1 - aimK) + Math.sin(phase) * 0.008 * aimK;
        rig.position.y = 0.46 + Math.abs(c) * 0.012 * amp;
        rig.position.z = 0.05 - kick * 0.055;
        // head bob follow
        rig.position.x = s * 0.012 * amp;
      }
    };
    return M;
  }


  // ================================================================ v6 — CC0 tactical robot GLBs (skinned, animated)
  // Data file (enemies-data.js) is loaded synchronously via document.write while parsing (index.html untouched).
  const TYPES = ['rifle', 'rusher', 'heavy', 'boss'];
  const templates = {};
  const PALETTE = {
    rifle:  { armor: 0x161b22, suit: 0x040507, accent: 0x0fb8ae, glow: 0x1fe6da, glowI: 1.7, gunScale: 1.12, gunAccent: 'teal',   gunTrim: null,     gunCore: 0x3fe8de },
    rusher: { armor: 0x17171c, suit: 0x040406, accent: 0xc22a38, glow: 0xff2a40, glowI: 1.9, gunScale: 1.14, gunAccent: 'coral',  gunTrim: null,     gunCore: 0xff4a4a },
    heavy:  { armor: 0x1f2228, suit: 0x040507, accent: 0xb8862c, glow: 0xffa020, glowI: 1.9, gunScale: 1.14, gunAccent: 'gold',   gunTrim: 'gold',   gunCore: 0xffb83c },
    boss:   { armor: 0x12101e, suit: 0x030306, accent: 0x7a3ce8, glow: 0xa85cff, glowI: 2.1, gunScale: 1.18, gunAccent: 'purple', gunTrim: 'purple', gunCore: 0xb874ff }
  };

  function decodeB64(str) {
    const bin = atob(str); const n = bin.length; const buf = new Uint8Array(n);
    for (let i = 0; i < n; i++) buf[i] = bin.charCodeAt(i);
    return buf.buffer;
  }

  // ---- skinned scene clone (SkeletonUtils.clone equivalent)
  function parallelTraverse(a, b, cb) {
    cb(a, b);
    for (let i = 0; i < a.children.length; i++) parallelTraverse(a.children[i], b.children[i], cb);
  }
  function cloneSkinned(source) {
    const srcLookup = new Map(), cloneLookup = new Map();
    const clone = source.clone(true);
    parallelTraverse(source, clone, function (s, c) { srcLookup.set(c, s); cloneLookup.set(s, c); });
    clone.traverse(function (node) {
      if (!node.isSkinnedMesh) return;
      const sm = srcLookup.get(node); if (!sm || !sm.skeleton) return;
      const srcBones = sm.skeleton.bones;
      node.skeleton = sm.skeleton.clone();
      node.bindMatrix.copy(sm.bindMatrix);
      node.skeleton.bones = srcBones.map(function (b) { return cloneLookup.get(b) || b; });
      node.bind(node.skeleton, node.bindMatrix);
    });
    return clone;
  }

  const _mA = new THREE.Matrix4(), _mInv = new THREE.Matrix4();
  function setupTemplate(type, gltf) {
    const D = window.SL.EnemyData, meta = (D && D.meta && D.meta[type]) || {};
    const scene = gltf.scene || (gltf.scenes && gltf.scenes[0]);
    if (!scene) return;
    scene.updateMatrixWorld(true);
    // find the Aim clip → compute the gun socket relative to the RightHand bone
    const clips = gltf.animations || [];
    let gunLocal = new THREE.Matrix4().makeTranslation(meta.gunAim ? meta.gunAim[0] : -0.06, meta.gunAim ? meta.gunAim[1] : 1.30, meta.gunAim ? meta.gunAim[2] : 0.20);
    try {
      const aimClip = clips.filter(function (c) { return c.name === 'Aim'; })[0];
      const hand = scene.getObjectByName('RightHand');
      if (aimClip && hand) {
        const mx = new THREE.AnimationMixer(scene);
        const ac = mx.clipAction(aimClip); ac.play();
        mx.setTime(0); scene.updateMatrixWorld(true);
        _mInv.copy(scene.matrixWorld).invert();
        _mA.multiplyMatrices(_mInv, hand.matrixWorld); // hand in model-root space
        const g = new THREE.Matrix4().makeTranslation(meta.gunAim ? meta.gunAim[0] : -0.06, meta.gunAim ? meta.gunAim[1] : 1.30, meta.gunAim ? meta.gunAim[2] : 0.20);
        gunLocal = new THREE.Matrix4().multiplyMatrices(_mA.clone().invert(), g);
        ac.stop(); mx.stopAllAction(); mx.uncacheRoot(scene);
      }
    } catch (e) { console.warn('SANDLINE gun socket calc failed', type, e); }
    // restore rest transforms is unnecessary: every instance is driven by its own mixer from frame 0
    templates[type] = { scene: scene, clips: clips, gunLocal: gunLocal, ready: true, tris: meta.tris || 0 };
    console.log('[SANDLINE] enemy GLB ready:', type, 'clips', clips.map(function (c) { return c.name; }).join(','), 'tris', meta.tris);
  }

  function initTemplates() {
    const D = window.SL.EnemyData;
    if (!D || !D.models || typeof THREE === 'undefined' || !THREE.GLTFLoader) return;
    TYPES.forEach(function (type) {
      if (templates[type]) return;
      const b64 = D.models[type]; if (!b64) return;
      try {
        const loader = new THREE.GLTFLoader();
        loader.parse(decodeB64(b64), '', function (gltf) { setupTemplate(type, gltf); },
          function (err) { console.warn('[SANDLINE] enemy GLB parse failed:', type, err); });
      } catch (e) { console.warn('[SANDLINE] enemy GLB init failed:', type, e); }
    });
  }

  let _dataInjected = false;
  function loadDataScript() {
    if (window.SL.EnemyData && window.SL.EnemyData.models) return;
    if (_dataInjected) return; _dataInjected = true;
    try {
      if (document.readyState === 'loading') {
        document.write('<script src="enemies-data.js"><\/script>');
      } else {
        const s = document.createElement('script'); s.src = 'enemies-data.js'; s.async = true;
        s.onload = function () { initTemplates(); };
        (document.head || document.documentElement).appendChild(s);
      }
    } catch (e) { console.warn('[SANDLINE] enemy data script failed', e); }
  }

  // ---- per-instance materials
  function makeBodyMats(type) {
    const P = PALETTE[type] || PALETTE.rifle; const env = SL.envCube || null;
    const armor = new THREE.MeshStandardMaterial({ color: P.armor, roughness: 0.46, metalness: 0.40, envMap: env, envMapIntensity: 0.55, emissive: 0x000000, emissiveIntensity: 0 }); armor.name = 'Armor';
    const suit = new THREE.MeshStandardMaterial({ color: P.suit, roughness: 0.66, metalness: 0.15, envMap: env, envMapIntensity: 0.32, emissive: 0x000000, emissiveIntensity: 0 }); suit.name = 'Suit';
    const accent = new THREE.MeshStandardMaterial({ color: P.accent, roughness: 0.38, metalness: 0.32, emissive: new THREE.Color(P.accent), emissiveIntensity: 0.35, envMap: env, envMapIntensity: 0.45 }); accent.name = 'Accent';
    const glow = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.30, metalness: 0.20, emissive: new THREE.Color(P.glow), emissiveIntensity: P.glowI }); glow.name = 'Glow';
    const byName = { Armor: armor, Suit: suit, Accent: accent, Glow: glow };
    const flash = [armor, suit, accent];
    const flashBase = flash.map(function (m) { return { m: m, e: m.emissive.clone(), i: m.emissiveIntensity }; });
    return { byName: byName, flash: flash, flashBase: flashBase, armor: armor, suit: suit, accent: accent, glow: glow };
  }
  function makeGunMats(type) {
    const sp = SPEC[type], P = PALETTE[type] || PALETTE.rifle;
    const dk = new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.85, metalness: 0.10, map: (SL.Tex && SL.Tex.gun) ? SL.Tex.gun.fabric : null, emissive: 0x000000, emissiveIntensity: 0 });
    return {
      dark: dk,
      metal: matFor('steel', 0.36, 0.72),
      accent: matFor(P.gunAccent, 0.45, 0.25),
      base2: matFor(sp.base2, 0.62, 0.35),
      trim: P.gunTrim ? matFor(P.gunTrim, 0.32, 0.80) : null,
      core: new THREE.MeshStandardMaterial({ color: 0x050505, emissive: new THREE.Color(P.gunCore), emissiveIntensity: sp.coreGlow, roughness: 0.35, metalness: 0.3 })
    };
  }

  // ---- GLB enemy model factory
  const X_AXIS = new V3(1, 0, 0);
  function createGLB(type, tmpl) {
    const sp = SPEC[type], B = sp.bulk, P = PALETTE[type] || PALETTE.rifle;
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body); body.scale.setScalar(B);
    const rig = new THREE.Group(); body.add(rig);       // recoil / hit-tilt group (animation-driven)

    const scene = cloneSkinned(tmpl.scene);
    rig.add(scene);

    const M = makeBodyMats(type);
    const meshes = [];
    scene.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
        if (o.material && o.material.name && M.byName[o.material.name]) o.material = M.byName[o.material.name];
        meshes.push(o);
      }
    });
    const bones = {
      head: scene.getObjectByName('Head'), chest: scene.getObjectByName('Chest'), hips: scene.getObjectByName('Hips'),
      rightHand: scene.getObjectByName('RightHand'), leftHand: scene.getObjectByName('LeftHand'),
      rightUpperArm: scene.getObjectByName('RightUpperArm'), leftUpperArm: scene.getObjectByName('LeftUpperArm')
    };

    // ---- animation mixer
    const mixer = new THREE.AnimationMixer(scene);
    const actions = {};
    tmpl.clips.forEach(function (clip) {
      const a = mixer.clipAction(clip);
      a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; a.enabled = false;
      a.setEffectiveWeight(0); a.play();
      actions[clip.name] = a;
    });
    const weights = { Idle: 1, Walk: 0, Run: 0, Aim: 0, AimWalk: 0 };
    if (actions.Idle) { actions.Idle.enabled = true; actions.Idle.setEffectiveWeight(1); }

    // ---- weapon (real 3D gun attached to the right hand bone)
    const gun = new THREE.Group();
    if (bones.rightHand) bones.rightHand.add(gun); else rig.add(gun);
    gun.matrixAutoUpdate = false;
    const gunRes = buildGun(type, makeGunMats(type), gun);
    const muzzle = new THREE.Object3D(); muzzle.position.copy(gunRes.muzzle); gun.add(muzzle);

    const basePos = new V3(), baseQuat = new THREE.Quaternion(), _tmpS = new V3();
    tmpl.gunLocal.decompose(basePos, baseQuat, _tmpS);
    const gunScl = new V3(P.gunScale, P.gunScale, P.gunScale);
    const _recPos = new V3(), _recQuat = new THREE.Quaternion(), _ax = new V3(), _qk = new THREE.Quaternion();
    function updateGunMatrix() {
      const k = Math.min(1.6, kick);
      _qk.setFromAxisAngle(X_AXIS, -0.085 * k);
      _recQuat.copy(baseQuat).multiply(_qk);
      _ax.set(0, 0, -0.050 * k).applyQuaternion(baseQuat);
      _recPos.copy(basePos).add(_ax);
      gun.matrix.compose(_recPos, _recQuat, gunScl);
    }

    // ---- hit volumes (root-local, pre-scaled by bulk)
    const hit = {
      headY: 1.78 * B, headR: 0.175 * B,
      bodyY: 0.92 * B, bodyHalf: { x: 0.32 * B, y: 0.70 * B, z: 0.22 * B }
    };

    // ---- health bar (heavy / boss)
    let bar = null;
    const heavy = type === 'heavy' || type === 'boss';
    if (heavy) {
      bar = new THREE.Group();
      const w = B > 1.4 ? 1.5 : 1.15;
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.08, 0.16), new THREE.MeshBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.75, depthTest: false }));
      const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.1), new THREE.MeshBasicMaterial({ color: type === 'boss' ? 0xffb03a : 0xffb23c, depthTest: false }));
      bg.renderOrder = 10; fg.renderOrder = 11; fg.position.z = 0.002;
      bar.add(bg); bar.add(fg);
      bar.position.set(0, 2.32 * B, 0);
      bar.userData = { w: w, fg: fg };
      root.add(bar);
    }

    // ---- detachable debris proxies (head / arms) — revealed when game.js detaches them on kill
    function boxMesh(w, h, d, mat, x, y, z) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; return m;
    }
    const headProxy = new THREE.Group(); headProxy.position.set(0, 1.78, 0.01);
    headProxy.add(boxMesh(0.21, 0.15, 0.22, M.armor, 0, 0, 0));
    headProxy.add(boxMesh(0.16, 0.032, 0.045, M.glow, 0, 0.005, 0.115));
    headProxy.visible = false; rig.add(headProxy);
    const armLProxy = new THREE.Group(); armLProxy.position.set(0.26, 1.22, 0.10); armLProxy.rotation.set(-1.0, 0.15, 0.1);
    armLProxy.add(boxMesh(0.10, 0.32, 0.12, M.armor, 0, -0.10, 0));
    armLProxy.add(boxMesh(0.035, 0.12, 0.02, M.accent, 0, -0.12, 0.066));
    armLProxy.visible = false; rig.add(armLProxy);
    const armRProxy = new THREE.Group(); armRProxy.position.set(-0.26, 1.22, 0.12); armRProxy.rotation.set(-1.15, 0.05, 0);
    armRProxy.add(boxMesh(0.10, 0.30, 0.12, M.armor, 0, -0.10, 0));
    armRProxy.add(boxMesh(0.05, 0.07, 0.42, M.armor, 0, -0.22, 0.17));
    armRProxy.add(boxMesh(0.03, 0.03, 0.10, M.glow, 0, -0.20, 0.10));
    armRProxy.visible = false; rig.add(armRProxy);
    function armDetach(proxy, onSever) {
      let par = proxy.parent, severed = false;
      Object.defineProperty(proxy, 'parent', {
        configurable: true, enumerable: true,
        get: function () { return par; },
        set: function (v) {
          par = v;
          if (!severed && v && v !== rig) { severed = true; try { onSever(); } catch (e) { } }
        }
      });
      return proxy;
    }
    armDetach(headProxy, function () { headProxy.visible = true; if (bones.head) bones.head.scale.setScalar(0.001); });
    armDetach(armLProxy, function () { armLProxy.visible = true; if (bones.leftUpperArm) bones.leftUpperArm.scale.setScalar(0.001); });
    armDetach(armRProxy, function () { armRProxy.visible = true; if (bones.rightUpperArm) bones.rightUpperArm.scale.setScalar(0.001); });

    // ---- state
    let phase = Math.random() * 6.28, aimK = 0, walkK = 0, kick = 0, tAim = 0, shootR = 0.5, flashK = 0;

    const Mdl = {
      type: type, spec: sp, root: root, body: body, rig: rig, gun: gun, muzzle: muzzle, mats: M, bar: bar, bulk: B,
      head: headProxy, armL: armLProxy, armR: armRProxy, bones: bones, mixer: mixer, actions: actions, hit: hit,
      phase: phase, walk: 0, aim: 0, recoil: 0, glb: true,
      setFlash: function (v, col) {
        if (v > 0.01) {
          flashK = Math.max(flashK, Math.min(1.2, v));
          const cr = col ? col[0] : 1, cg = col ? col[1] : 1, cb = col ? col[2] : 1;
          for (let i = 0; i < M.flashBase.length; i++) { M.flashBase[i].m.emissive.setRGB(cr, cg, cb); M.flashBase[i].m.emissiveIntensity = v * 2.0; }
        } else {
          for (let i = 0; i < M.flashBase.length; i++) { const b = M.flashBase[i]; b.m.emissive.copy(b.e); b.m.emissiveIntensity = b.i; }
        }
      },
      setBar: function (frac) {
        if (!bar) return;
        const w = bar.userData.w, f = Math.max(0.001, Math.min(1, frac));
        bar.userData.fg.scale.x = f; bar.userData.fg.position.x = -(1 - f) * w / 2;
      },
      kickShot: function (v) { kick = Math.min(1.6, Math.max(kick, v === undefined ? 1 : v) * gunRes.kick); shootR = 0; },
      shoot: function () { this.kickShot(1); },
      animate: function (dt, speed, aiming) {
        if (speed && typeof speed === 'object') { aiming = !!speed.aiming; speed = speed.speed || 0; }
        aiming = !!aiming; const spd = Math.abs(speed || 0);
        walkK += ((Math.min(1, spd / 1.15)) - walkK) * Math.min(1, dt * 8);
        aimK += ((aiming ? 1 : 0) - aimK) * Math.min(1, dt * 10);
        kick *= Math.pow(0.0008, dt);
        flashK *= Math.pow(0.002, dt);
        phase += dt * (2.0 + spd * 2.0);
        Mdl.phase = phase; Mdl.walk = walkK; Mdl.aim = aimK; Mdl.recoil = kick;

        const running = spd > 3.2;
        const tgt = {
          Idle: (1 - aimK) * (1 - walkK),
          Walk: (1 - aimK) * walkK * (running ? 0 : 1),
          Run: (1 - aimK) * walkK * (running ? 1 : 0),
          Aim: aimK * (1 - walkK),
          AimWalk: aimK * walkK
        };
        const kk = Math.min(1, dt * 12); let sum = 0;
        for (const n in weights) { weights[n] += (tgt[n] - weights[n]) * kk; sum += weights[n]; }
        const inv = 1 / (sum || 1);
        for (const n in actions) {
          const a = actions[n], w = weights[n] * inv;
          const en = w > 0.003;
          if (a.enabled !== en) a.enabled = en;
          if (en) a.setEffectiveWeight(w);
        }
        if (actions.Walk) actions.Walk.timeScale = Math.max(0.65, Math.min(1.95, spd / 1.5));
        if (actions.AimWalk) actions.AimWalk.timeScale = Math.max(0.55, Math.min(1.75, spd / 1.3));
        if (actions.Run) actions.Run.timeScale = Math.max(0.75, Math.min(1.75, spd / 2.5));
        mixer.update(dt);

        // body micro motion: aim breathing, recoil kick, hit tilt
        tAim += dt * (0.6 + aimK * 1.4);
        const breathe = Math.sin(tAim * 1.9 + shootR * 4.0) * 0.010 * aimK;
        rig.rotation.x = breathe - kick * 0.060 - flashK * 0.11;
        rig.rotation.z = Math.sin(tAim * 1.3) * 0.005 * aimK;
        rig.position.z = -kick * 0.040 - flashK * 0.035;
        rig.position.y = Math.sin(phase * 0.5) * 0.006 * walkK;
        updateGunMatrix();
      }
    };
    updateGunMatrix();
    return Mdl;
  }

  function create(type) {
    const tmpl = templates[type];
    if (tmpl && tmpl.ready) {
      try { return createGLB(type, tmpl); }
      catch (e) { console.warn('[SANDLINE] GLB enemy create failed → fallback:', type, e); }
    }
    return createFallback(type);
  }

  SL.EnemyModel = {
    create: create, SPEC: SPEC, templates: templates,
    ready: function () { return TYPES.every(function (t) { return templates[t] && templates[t].ready; }); },
    reload: function () { initTemplates(); }
  };

  // bootstrap the embedded CC0 GLB pack (enemies-data.js)
  loadDataScript();
  if (window.SL.EnemyData && window.SL.EnemyData.models) initTemplates();
})();
