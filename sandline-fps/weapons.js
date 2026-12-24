/* SANDLINE v4 — weapons.js
 * -------------------------------------------------------------------------
 * 1) CC0 v3 GLB guns (guns-data-v3.js)  — materials rebalanced (MAT_TUNE + post-skin tune)
 * 2) Procedurally sculpted first-person arms: tapered tactical sleeve (smooth tube),
 *    jointed hard-knuckle glove (palm, knuckle armour, wrapped fingers, thumb, cuff strap)
 *    fitted to each gun's real grip / foregrip / pump coordinates.
 * 3) Pixel-exact ADS: sight anchors measured from the GLB geometry.  Each gun gets an
 *    ADS calibration tilt around its own sight anchor (rig "body" pivots on the anchor),
 *    so once ADS settles the rear/front sight (or holo dot) sits on the screen centre pixel.
 * 4) Full viewmodel animation rig (driven from WebGLRenderer.render, after game.js poses the holder):
 *    fire (muzzle kick z + pitch + alternating roll twist + per-gun impulse)
 *    4-stage reload (bring-in tilt -> mag out + off-hand follows -> new mag insertion punch ->
 *                    charge handle/slide rack or pump rack + settle)
 *    ADS spring settle + anchor-pivoted breathing (sight stays centred)
 *    figure-8 walk bob, strafe tilt, jump lag, landing drop spring, swap raise-and-roll, pump, bolt
 *    (game.js API surface: defs / loadState / info / ready / createAll() entry shape unchanged)
 */
(function () {
  const SL = (window.SL = window.SL || {});
  const T = window.THREE;
  if (!T) return;
  const PI = Math.PI;
  const V3 = T.Vector3;
  const UP = new V3(0, 1, 0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInCubic = (t) => Math.pow(clamp(t, 0, 1), 3);
  const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const DEG = PI / 180;
  // debug switches via URL hash (visual audit bisecting only; no effect in normal play)
  const DBG = (function () {
    const h = String(window.location.hash || '').toLowerCase();
    return {
      noArms: h.indexOf('noarms') >= 0,
      noSleeve: h.indexOf('nosleeve') >= 0,
      noHolo: h.indexOf('noholo') >= 0,
      noTick: h.indexOf('notick') >= 0,
      noGun: h.indexOf('nogun') >= 0
    };
  })();

  // =====================================================================
  // 1. WEAPON DEFINITIONS
  //    sight = measured aim anchor on the GLB (metres, muzzle -Z / up +Y / right +X)
  //    sightFront = front sight tip for rear/front coincidence probe (iron sights)
  //    adsRX = calibration pitch about the anchor that makes the sight line horizontal
  //    eyeRelief = distance camera -> anchor plane at full ADS
  // =====================================================================
  const DEFS = [
    {
      id: 'vandal', file: 'vandal.glb', slot: 1, name: 'VANDAL-X', ko: '옵시디언 카빈', auto: true, shape: 'rifle',
      mag: 25, body: 35, head: 150, pellets: 1, interval: 0.1, reload: 2.1, swap: 0.36,
      spread: 0.016, adsSpread: 0.004, bloom: 0.0028, bloomMax: 0.02,
      recoil: { pitch: 0.014, yaw: 0.007, kick: 0.05, rot: 0.05, shake: 0.12 },
      adsFov: 52, sound: 'carbine', flash: 1, tracerColor: 0xffc46b,
      // holo: combiner lens centre of the GLB (GLASS window) x=-0.0001 y=0.1277 z=-0.0888
      sight: { x: -0.0001, y: 0.1277, z: -0.0888 },
      sightFront: { x: -0.0001, y: 0.1277, z: -0.0888 },
      adsRX: 0, eyeRelief: 0.36, adsDrop: 0.0,
      holo: { x: -0.0001, y: 0.1277, z: -0.0866, color: 0xff3b30, dot: 0.00125, glow: 0.017, ring: 0.0072 },
      hip: { x: 0.230, y: -0.235, z: -0.640, rx: 0.030, ry: 0.115 }, hipRz: -0.07,
      moveScale: 1.0, shake: 0.1, barrelLen: 1, casing: [0.05, 0.022, 0.022], hemi: 'none',
      fx: { z: 0.034, up: 0.007, p: 0.055, r: 0.030, y: 0.020, decay: 15 },
      rl: { travel: 0.30, magRot: 0.5, lhTravel: 0.30, lhMag: { pos: [0.004, -0.150, -0.077], rot: [-0.18, 0.10, 0.10] } },
      arms: {
        R: { pos: [0.0, -0.072, 0.132], rot: [-0.30, -0.55, 0.0], gw: 0.021, gd: 0.030, dir: [0.50, -0.68, 0.54], len: 0.31, wristR: 0.027, elbowR: 0.043 },
        L: { pos: [0.0, -0.068, -0.272], rot: [-0.10, 0.48, 0.0], gw: 0.023, gd: 0.032, dir: [-0.48, -0.70, 0.52], len: 0.31, wristR: 0.026, elbowR: 0.041 }
      }
    },
    {
      id: 'phantom', file: 'phantom.glb', slot: 2, name: 'PHANTOM-S', ko: '모놀리스 소음 카빈', auto: true, shape: 'rifle',
      mag: 30, body: 30, head: 140, pellets: 1, interval: 0.078, reload: 2.4, swap: 0.4,
      spread: 0.012, adsSpread: 0.0035, bloom: 0.0016, bloomMax: 0.011,
      recoil: { pitch: 0.008, yaw: 0.0045, kick: 0.03, rot: 0.028, shake: 0.06 },
      adsFov: 52, sound: 'phantom', flash: 0.3, tracerColor: 0x6ff5ec, suppressed: true,
      // iron sights: rear notch top centre (x=.00015 y=.1025 z=.1258), front post tip (.0001 .1213 -.4393)
      sight: { x: 0.00015, y: 0.1025, z: 0.1258 },
      sightFront: { x: 0.0001, y: 0.1213, z: -0.4393 },
      adsRX: -0.033256, eyeRelief: 0.37, adsDrop: 0.0,
      hip: { x: 0.230, y: -0.235, z: -0.610, rx: 0.030, ry: 0.115 }, hipRz: -0.07,
      moveScale: 1.0, shake: 0.05, barrelLen: 1, casing: [0.05, 0.02, 0.02], hemi: 'none',
      fx: { z: 0.022, up: 0.004, p: 0.032, r: 0.018, y: 0.012, decay: 18 },
      rl: { travel: 0.29, magRot: 0.45, lhTravel: 0.29, lhMag: { pos: [0.004, -0.155, -0.184], rot: [-0.16, 0.10, 0.10] } },
      arms: {
        R: { pos: [0.0, -0.086, 0.100], rot: [-0.30, -0.55, 0.0], gw: 0.020, gd: 0.029, dir: [0.50, -0.68, 0.54], len: 0.31, wristR: 0.027, elbowR: 0.043 },
        L: { pos: [0.0, -0.076, -0.352], rot: [-0.16, 0.48, 0.0], gw: 0.022, gd: 0.031, dir: [-0.48, -0.70, 0.52], len: 0.30, wristR: 0.026, elbowR: 0.041 }
      }
    },
    {
      id: 'breacher', file: 'breacher.glb', slot: 3, name: 'BREACHER', ko: '트윈 스틸 샷건', auto: false, shape: 'shotgun',
      mag: 6, body: 14, head: 20, pellets: 8, interval: 0.82, reload: 2.3, swap: 0.44,
      spread: 0.058, adsSpread: 0.042, bloom: 0, bloomMax: 0,
      recoil: { pitch: 0.045, yaw: 0.014, kick: 0.12, rot: 0.14, shake: 0.55 },
      adsFov: 58, sound: 'shotgun', flash: 1.6, tracerColor: 0xffa45c,
      // top rib rear (.0002 .1367 .0671) -> front blade tip (.0002 .1618 -.4776)
      sight: { x: 0.0002, y: 0.1367, z: 0.0671 },
      sightFront: { x: 0.0002, y: 0.1618, z: -0.4776 },
      adsRX: -0.046049, eyeRelief: 0.44, adsDrop: 0.0,
      hip: { x: 0.245, y: -0.240, z: -0.590, rx: 0.035, ry: 0.105 }, hipRz: -0.06,
      moveScale: 0.97, shake: 0.5, barrelLen: 0.85, casing: [0.06, 0.032, 0.032], hemi: 'none',
      falloff: [7, 24, 0.22], pumpTime: 0.42,
      fx: { z: 0.095, up: 0.014, p: 0.135, r: 0.085, y: 0.040, decay: 9 },
      pumpTravel: 0.085,
      rl: {
        travel: 0, magRot: 0, lhTravel: 0, rel0: 0.66, rel1: 0.77,
        lhMag: { pos: [-0.022, -0.045, -0.030], rot: [-0.45, 0.45, 0.30] },
        dip: [-0.035, -0.20, 0.085]
      },
      arms: {
        R: { pos: [0.0, -0.026, 0.152], rot: [-0.34, -0.50, 0.0], gw: 0.022, gd: 0.030, dir: [0.50, -0.66, 0.56], len: 0.32, wristR: 0.027, elbowR: 0.043 },
        // left hand cradles the pump node from underneath (child of pump, pump-local coordinates):
        // rx -90 lays the grip-post axis along the barrel (-Z); the extra ry -90 rolls the glove so the
        // palm sits UNDER the forend, fingers wrap the right side and the thumb stays on the left — nothing rises over the barrel.
        L: { parent: 'pump', pos: [0.0, -0.014, 0.012], rot: [-PI / 2, -PI / 2, 0.0], gw: 0.040, gd: 0.040, dir: [-0.42, -0.74, 0.52], len: 0.34, wristR: 0.027, elbowR: 0.043 }
      }
    },
    {
      id: 'longsight', file: 'longsight.glb', slot: 4, name: 'LONGSIGHT', ko: '에어로 섀시 스나이퍼', auto: false, shape: 'sniper',
      mag: 5, body: 300, head: 300, pellets: 1, interval: 1.15, reload: 2.6, swap: 0.52,
      spread: 0.06, adsSpread: 0.0006, bloom: 0, bloomMax: 0,
      recoil: { pitch: 0.06, yaw: 0.012, kick: 0.14, rot: 0.16, shake: 0.6 },
      adsFov: 19, sound: 'sniper', flash: 1.8, tracerColor: 0x9ffcf5,
      sight: { x: 0.0, y: 0.0865, z: -0.077 },
      sightFront: null,
      adsRX: 0, eyeRelief: 0.50, adsDrop: 0.0,
      hip: { x: 0.235, y: -0.245, z: -0.700, rx: 0.028, ry: 0.115 }, hipRz: -0.06,
      moveScale: 0.94, shake: 0.55, barrelLen: 1.2, casing: [0.07, 0.026, 0.026], hemi: 'none',
      scoped: true, boltTime: 0.5,
      fx: { z: 0.095, up: 0.012, p: 0.155, r: 0.060, y: 0.030, decay: 8 },
      rl: { travel: 0.28, magRot: 0.45, lhTravel: 0.28, lhMag: { pos: [0.004, -0.150, -0.022], rot: [-0.16, 0.08, 0.10] } },
      arms: {
        R: { pos: [0.0, -0.112, 0.165], rot: [-0.30, -0.55, 0.0], gw: 0.020, gd: 0.030, dir: [0.50, -0.68, 0.54], len: 0.31, wristR: 0.027, elbowR: 0.043 },
        L: { pos: [0.0, -0.048, -0.232], rot: [-0.14, 0.50, 0.0], gw: 0.022, gd: 0.038, dir: [-0.48, -0.70, 0.52], len: 0.30, wristR: 0.026, elbowR: 0.041 }
      }
    },
    {
      id: 'sidearm', file: 'sidearm.glb', slot: 5, name: 'SIDEARM', ko: '모놀리스 권총', auto: false, shape: 'pistol',
      mag: 15, body: 28, head: 100, pellets: 1, interval: 0.13, reload: 1.25, swap: 0.2,
      spread: 0.015, adsSpread: 0.0045, bloom: 0.004, bloomMax: 0.024,
      recoil: { pitch: 0.02, yaw: 0.007, kick: 0.06, rot: 0.14, shake: 0.18 },
      adsFov: 58, sound: 'pistol', flash: 0.85, tracerColor: 0xffd9a0,
      // rear sight top (0, .0943, .0235) -> front post tip (0, .1022, -.150)
      sight: { x: 0.0, y: 0.0943, z: 0.0235 },
      sightFront: { x: 0.00005, y: 0.1022, z: -0.150 },
      adsRX: -0.04549, eyeRelief: 0.36, adsDrop: 0.0,
      hip: { x: 0.195, y: -0.175, z: -0.420, rx: 0.040, ry: 0.140 }, hipRz: -0.08,
      moveScale: 1.08, shake: 0.16, barrelLen: 0.6, casing: [0.022, 0.016, 0.016], hemi: 'none',
      fx: { z: 0.038, up: 0.008, p: 0.095, r: 0.050, y: 0.022, decay: 21 },
      rl: { travel: 0.26, magRot: 0.25, lhTravel: 0.26, lhMag: { pos: [0.0, -0.132, 0.116], rot: [-0.25, 0.30, 0.05] } },
      arms: {
        R: { pos: [0.0, -0.048, 0.112], rot: [-0.22, -0.45, 0.0], gw: 0.021, gd: 0.030, dir: [0.50, -0.64, 0.58], len: 0.29, wristR: 0.026, elbowR: 0.041 },
        // left hand cups the grip lower and slightly further back so the glove clears the rear-sight window in ADS
        L: { pos: [-0.008, -0.080, 0.136], rot: [-0.26, 0.60, -0.06], gw: 0.021, gd: 0.030, dir: [-0.52, -0.66, 0.54], len: 0.29, wristR: 0.026, elbowR: 0.040 }
      }
    }
  ];

  // =====================================================================
  // 2. MATERIAL TUNING (obsidian rebalance: matte black body vs glossy titanium/steel edges)
  // =====================================================================
  const MAT_TUNE = {
    OBS:   { env: 0.75, dark: 0.72, metal: 0.36, rough: 0.62 },
    SATIN: { env: 0.85, dark: 0.82, metal: 0.48, rough: 0.46 },
    OBSD:  { env: 0.35, dark: 0.65, metal: 0.24, rough: 0.72 },
    TI:    { env: 2.40, metal: 0.94, rough: 0.20, dark: 1.35 },
    STEEL: { env: 2.30, metal: 0.95, rough: 0.22, dark: 1.30 },
    GRIP:  { env: 0.28, dark: 0.82, rough: 0.88 },
    BORE:  { env: 0.08 }, GLASS: { env: 0.55, glass: true }, LENS: { env: 1.10, basic: true }, REDDOT: { env: 0.10, basic: true }
  };

  // skins.js clones its own textured materials over the tuned originals — post-tune them
  // (obsidian: lift matte body off black, push brushed titanium / steel reflections)
  const SKIN_TUNE = {
    // obsidian: trully matte-black body (low albedo + low env + damped metalness) so the brushed
    // titanium / steel sets (high env, brighter albedo, tighter roughness) read as crisp silver
    // edges against the black receiver
    obsidian: { body: { env: 0.34, mul: [0.42, 0.44, 0.50], rough: 1.00, metal: 0.60 }, metal: { env: 2.45, mul: [1.36, 1.40, 1.50], rough: 0.72, metal: 1.00 } },
    _default: { body: { env: 0.92, mul: [0.90, 0.90, 0.92], rough: 1.00, metal: 1.00 }, metal: { env: 1.50, mul: [1.12, 1.14, 1.18], rough: 0.88, metal: 1.00 } }
  };
  function postTuneSkinned(root, skinId) {
    if (!root || !root.traverse) return;
    const sid = (typeof skinId === 'string' && skinId !== '__orig') ? skinId : (root.userData && root.userData.__slSkinId);
    if (!sid) return;
    const cfg = SKIN_TUNE[sid] || SKIN_TUNE._default;
    root.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        if (!m || !m.userData || !m.userData.__slSkin) continue;
        if (m.userData.__v4tuned === sid) continue;
        const base = String(m.name || '').split('__skin_')[0];
        let role = null;
        if (/^(TI|STEEL)/.test(base)) role = 'metal';
        else if (/^(OBS|SATIN|OBSD|GRIP)/.test(base)) role = 'body';
        else continue;
        const c = cfg[role];
        m.userData.__v4tuned = sid;
        if (SL.envCube) m.envMap = SL.envCube;
        m.envMapIntensity = c.env;
        m.color.setRGB(m.color.r * c.mul[0], m.color.g * c.mul[1], m.color.b * c.mul[2]);
        m.roughness = (m.roughness === undefined ? 1 : m.roughness) * c.rough;
        if (c.metal !== undefined) m.metalness = (m.metalness === undefined ? 1 : m.metalness) * c.metal;
        m.needsUpdate = true;
      }
    });
  }
  let skinHooked = false;
  function ensureSkinHook() {
    const S = SL.Skins;
    if (!S || skinHooked) return;
    skinHooked = true;
    if (typeof S.applyToWeapon === 'function' && !S.applyToWeapon.__v4) {
      const orig = S.applyToWeapon;
      const wrapped = function (root, skinId) {
        const r = orig.apply(this, arguments);
        try { postTuneSkinned(root, skinId === undefined ? null : skinId); } catch (e) { }
        return r;
      };
      wrapped.__v4 = true;
      S.applyToWeapon = wrapped;
    }
    // tune whatever was already skinned before the hook went in
    for (let i = 0; i < reg.length; i++) {
      const e = reg[i];
      if (e.model && e.model.group) { try { postTuneSkinned(e.model.group, null); } catch (err) { } }
    }
  }

  function tuneModel(gltfScene, def) {
    const info = { mats: [], nodes: [] };
    gltfScene.traverse(function (o) {
      if (o.isMesh) {
        o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          if (!m || m.userData.__tuned) return;
          m.userData.__tuned = true;
          const t = MAT_TUNE[m.name] || {};
          m.envMap = SL.envCube || null;
          m.envMapIntensity = t.env !== undefined ? t.env : 1.0;
          if (t.dark) m.color.multiplyScalar(t.dark);
          if (t.metal !== undefined) m.metalness = t.metal;
          if (t.rough !== undefined) m.roughness = t.rough;
          if (t.glass) {
            m.transparent = true; m.opacity = 0.16; m.depthWrite = false; m.side = T.DoubleSide; m.roughness = 0.08;
            m.color.multiplyScalar(0.55);
            if (m.emissive) { m.emissiveIntensity = Math.max(m.emissiveIntensity || 0, 0.30); }
          }
          if (t.basic) { m.toneMapped = false; }
          if (m.name === 'GRIP' && m.normalMap) m.normalScale.set(0.8, 0.8);
          m.needsUpdate = true;
        });
      }
      if (o.name && ['mag', 'pump', 'bolt', 'muzzle', 'eject'].indexOf(o.name) >= 0) info.nodes.push(o.name);
    });
    return info;
  }

  // =====================================================================
  // 3. ARM / GLOVE MATERIALS + PROCEDURAL GEOMETRY
  //    (material.name is left empty on purpose: skins.js skips unnamed materials)
  // =====================================================================
  const SPH = new T.SphereGeometry(1, 16, 12);
  let _armMats = null;
  function armMats() {
    if (_armMats) return _armMats;
    const envc = SL.envCube || null;
    const mk = function (color, rough, metal, envI) {
      return new T.MeshStandardMaterial({ color: color, roughness: rough, metalness: metal, envMap: envc, envMapIntensity: envI });
    };
    // the near-camera viewmodel lights are very strong (~15x), so fabric colours are authored
    // very deep so they read as matte charcoal tactical gear instead of pale grey plastic
    _armMats = {
      glove:    mk(0x020303, 0.84, 0.04, 0.03),   // tactical glove fabric (charcoal-black)
      gloveHi:  mk(0x030405, 0.68, 0.08, 0.05),   // finger panels / knuckle joints
      pad:      mk(0x07080b, 0.42, 0.35, 0.26),   // hard knuckle / back-of-hand armour
      trim:     mk(0x08090c, 0.50, 0.28, 0.22),   // cuff strap / wrist trim
      sleeve:   mk(0x010101, 0.97, 0.00, 0.012),  // combat-shirt sleeve fabric
      sleeveHi: mk(0x020203, 0.90, 0.02, 0.03),   // outer fold / band
      strap:    mk(0x030201, 0.94, 0.03, 0.02),   // velcro strap patch
      buckle:   mk(0x0f1218, 0.36, 0.60, 0.70)    // small metal tab
    };
    return _armMats;
  }

  function mkMesh(parent, geom, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
    const m = new T.Mesh(geom, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    if (sx !== undefined) m.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz);
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false;
    parent.add(m); return m;
  }

  const _bv = new V3();
  function bone(parent, mat, p1, p2, r) {
    _bv.subVectors(p2, p1);
    const len = _bv.length();
    if (len < 1e-5) return null;
    const g = new T.CapsuleGeometry(r, Math.max(0.0008, len - r * 0.6), 4, 10);
    const m = new T.Mesh(g, mat);
    m.position.copy(p1).add(p2).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, _bv.clone().normalize());
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = false;
    parent.add(m); return m;
  }

  // tapered smooth sleeve along a bezier from the wrist toward the elbow
  function buildSleeve(parent, M, wrist, dir, len, wristR, elbowR, side) {
    wristR *= 0.88; elbowR *= 0.88;      // slim tactical sleeve profile
    const p0 = wrist.clone().addScaledVector(dir, 0.008);
    const p2 = wrist.clone().addScaledVector(dir, len);
    const p1 = wrist.clone().addScaledVector(dir, len * 0.5).add(new V3(side * 0.018, -0.028, 0.012));
    const N = 16, R = 18;
    const pos = [], idx = [];
    const d0 = new V3(), a0 = new V3(), b0 = new V3(), pv = new V3();
    const frames = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, it = 1 - t;
      pv.set(0, 0, 0).addScaledVector(p0, it * it).addScaledVector(p1, 2 * it * t).addScaledVector(p2, t * t);
      d0.set(0, 0, 0).addScaledVector(p1.clone().sub(p0), 2 * it).addScaledVector(p2.clone().sub(p1), 2 * t).normalize();
      a0.crossVectors(d0, UP); if (a0.lengthSq() < 1e-4) a0.set(1, 0, 0); a0.normalize();
      b0.crossVectors(d0, a0).normalize();
      let r = wristR + (elbowR - wristR) * Math.pow(smooth(t), 0.85);
      r += 0.0065 * Math.sin(PI * t) * (t < 0.6 ? 1 : 0.55);        // forearm muscle swell
      r += 0.0018 * Math.sin(t * 17 + 1.4) * Math.sin(PI * t);       // cloth folds
      frames.push({ p: pv.clone(), d: d0.clone(), a: a0.clone(), b: b0.clone(), r: r });
      for (let k = 0; k < R; k++) {
        const ang = k / R * PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        pos.push(pv.x + r * (a0.x * ca + b0.x * sa), pv.y + r * (a0.y * ca + b0.y * sa), pv.z + r * (a0.z * ca + b0.z * sa));
      }
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < R; k++) {
      const k2 = (k + 1) % R;
      const A = i * R + k, B = i * R + k2, C = (i + 1) * R + k, E = (i + 1) * R + k2;
      idx.push(A, C, B, B, C, E);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo, M.sleeve);
    mesh.frustumCulled = false; parent.add(mesh);

    // ribbed glove cuff ring at the wrist
    const f0 = frames[0];
    const cuff = new T.Mesh(new T.TorusGeometry(wristR + 0.0015, 0.0085, 8, 22), M.trim);
    cuff.position.copy(f0.p); cuff.quaternion.setFromUnitVectors(new V3(0, 0, 1), f0.d);
    cuff.frustumCulled = false; parent.add(cuff);
    // second rib + outer fabric band
    const fRib = frames[1];
    const rib = new T.Mesh(new T.TorusGeometry(fRib.r + 0.0018, 0.006, 8, 22), M.sleeveHi);
    rib.position.copy(fRib.p); rib.quaternion.setFromUnitVectors(new V3(0, 0, 1), fRib.d);
    rib.frustumCulled = false; parent.add(rib);
    // ribbon band 1 (close to cuff) + band 2 (mid forearm)
    const fB = frames[6];
    const band = new T.Mesh(new T.TorusGeometry(fB.r + 0.0022, 0.0072, 8, 22), M.sleeveHi);
    band.position.copy(fB.p); band.quaternion.setFromUnitVectors(new V3(0, 0, 1), fB.d);
    band.frustumCulled = false; parent.add(band);
    const fB2 = frames[9];
    const band2 = new T.Mesh(new T.TorusGeometry(fB2.r + 0.0022, 0.0062, 8, 22), M.sleeveHi);
    band2.position.copy(fB2.p); band2.quaternion.setFromUnitVectors(new V3(0, 0, 1), fB2.d);
    band2.frustumCulled = false; parent.add(band2);
    // velcro strap patch + metal tab on the upper side of the forearm (near the cuff)
    const fP = frames[3];
    const upP = new V3(0, 0, 0).copy(UP).addScaledVector(fP.d, -UP.dot(fP.d));
    if (upP.lengthSq() < 1e-4) upP.copy(fP.b);
    upP.normalize();
    const base = new T.Matrix4().makeBasis(
      new V3().crossVectors(upP, fP.d).normalize(), upP, fP.d);
    const q = new T.Quaternion().setFromRotationMatrix(base);
    const patch = new T.Mesh(new T.BoxGeometry(0.034, 0.0075, 0.042), M.strap);
    patch.position.copy(fP.p).addScaledVector(upP, fP.r + 0.0022);
    patch.quaternion.copy(q); patch.frustumCulled = false; parent.add(patch);
    const tab = new T.Mesh(new T.BoxGeometry(0.014, 0.006, 0.010), M.buckle);
    tab.position.copy(fP.p).addScaledVector(upP, fP.r + 0.0065).addScaledVector(fP.d, 0.011);
    tab.quaternion.copy(q); tab.frustumCulled = false; parent.add(tab);
    return mesh;
  }

  // one gloved arm in canonical grip frame:
  //   grip post along +Y at origin (half-width gw in X, half-depth gd in Z),
  //   side s=+1 right hand (palm on +X), s=-1 left hand (palm on -X).
  function buildArm(cfg, s, M) {
    const out = new T.Group();
    // every part is built into normal T.Mesh objects, collected by a tiny sink and then baked
    // into ONE merged geometry per material (8 draw calls per arm instead of ~45)
    const parts = [];
    const g = { add: function (m) { parts.push(m); return m; } };
    const gw = cfg.gw, gd = cfg.gd;
    const X = (v) => v * s;

    // palm + heel of hand (soft rounded back)
    mkMesh(g, SPH, M.glove, X(gw + 0.012), 0.001, 0.002, 0, 0, 0, 0.019, 0.045, 0.039);
    mkMesh(g, SPH, M.glove, X(gw + 0.011), -0.029, 0.012, 0, 0, 0, 0.018, 0.025, 0.032);
    // back-of-hand armour plate
    mkMesh(g, new T.CapsuleGeometry(0.009, 0.048, 4, 10), M.pad, X(gw + 0.029), 0.004, 0.004, 0, 0, 0, 0.55, 1, 1.25);
    // knuckle pads (4)
    const fy = [0.036, 0.0125, -0.011, -0.034];
    for (let i = 0; i < 4; i++) {
      mkMesh(g, SPH, M.pad, X(gw + 0.0285), fy[i] + 0.006, -0.020, 0, 0, 0, 0.0080, 0.0115, 0.0145);
      mkMesh(g, SPH, M.gloveHi, X(gw + 0.025), fy[i] + 0.002, -0.028, 0, 0, 0, 0.0105, 0.0115, 0.0125);
    }
    // fingers wrapping around the grip (front side -Z)
    const A = gw + 0.0105, B = gd + 0.0105;
    const fr = [0.0100, 0.0094, 0.0087];
    const sweep = [1.95, 2.08, 2.02, 1.78];
    const phi0 = 0.52;
    for (let i = 0; i < 4; i++) {
      const pts = [];
      for (let j = 0; j < 4; j++) {
        const t = j / 3;
        const ph = phi0 + sweep[i] * t;
        const yy = fy[i] - t * t * 0.004 * (i === 3 ? 0.5 : 1);
        pts.push(new V3(X(A * Math.cos(ph)), yy, -B * Math.sin(ph)));
      }
      for (let j = 0; j < 3; j++) bone(g, M.glove, pts[j], pts[j + 1], fr[j]);
      mkMesh(g, SPH, M.gloveHi, pts[0].x, pts[0].y, pts[0].z, 0, 0, 0, fr[0] * 1.15, fr[0] * 1.15, fr[0] * 1.15);
      mkMesh(g, SPH, M.gloveHi, pts[3].x, pts[3].y, pts[3].z, 0, 0, 0, fr[2] * 1.06, fr[2] * 1.06, fr[2] * 1.06);
    }
    // thumb wrapping the back (+Z) side
    const tp = [
      new V3(X(gw + 0.013), 0.044, 0.014),
      new V3(X(gw * 0.55), 0.054, 0.039),
      new V3(X(-gw * 0.15), 0.047, 0.041),
      new V3(X(-gw - 0.008), 0.031, 0.025)
    ];
    bone(g, M.glove, tp[0], tp[1], 0.0116);
    bone(g, M.glove, tp[1], tp[2], 0.0108);
    bone(g, M.glove, tp[2], tp[3], 0.0096);
    mkMesh(g, SPH, M.gloveHi, tp[0].x, tp[0].y, tp[0].z, 0, 0, 0, 0.0145, 0.0155, 0.0145);
    mkMesh(g, SPH, M.gloveHi, tp[3].x, tp[3].y, tp[3].z, 0, 0, 0, 0.0100, 0.0100, 0.0100);

    // wrist / glove cuff base
    const wrist = new V3(X(gw + 0.010), -0.052, 0.010);
    bone(g, M.glove, new V3(X(gw + 0.011), -0.034, 0.008), wrist, 0.028);
    // tapered sleeve
    const dir = new V3(cfg.dir[0], cfg.dir[1], cfg.dir[2]).normalize();
    if (!DBG.noSleeve) buildSleeve(g, M, wrist, dir, cfg.len || 0.31, cfg.wristR || 0.030, cfg.elbowR || 0.050, s);

    // ---- bake parts per material ----
    const bags = new Map();
    for (let i = 0; i < parts.length; i++) {
      const m = parts[i]; m.updateMatrix();
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      geo.applyMatrix4(m.matrix);
      let arr = bags.get(m.material); if (!arr) bags.set(m.material, arr = []);
      arr.push(geo);
    }
    for (const [mat, list] of bags) {
      let total = 0; for (const q of list) total += q.attributes.position.count;
      const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
      let o = 0;
      for (const q of list) {
        const n = q.attributes.position.count;
        pos.set(q.attributes.position.array, o * 3);
        if (q.attributes.normal) nor.set(q.attributes.normal.array, o * 3);
        if (q.attributes.uv) uv.set(q.attributes.uv.array, o * 2);
        o += n;
      }
      const bg = new T.BufferGeometry();
      bg.setAttribute('position', new T.BufferAttribute(pos, 3));
      bg.setAttribute('normal', new T.BufferAttribute(nor, 3));
      bg.setAttribute('uv', new T.BufferAttribute(uv, 2));
      bg.computeBoundingSphere();
      const mesh = new T.Mesh(bg, mat);
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
      out.add(mesh);
    }
    return out;
  }

  // glowing holographic reticle for the VANDAL-X holo sight
  let _holoTex = null;
  function holoGlowTex() {
    if (_holoTex) return _holoTex;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,150,130,1)');
    g.addColorStop(0.16, 'rgba(255,84,64,0.95)');
    g.addColorStop(0.45, 'rgba(255,48,36,0.42)');
    g.addColorStop(1, 'rgba(255,30,22,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    _holoTex = new T.CanvasTexture(c);
    return _holoTex;
  }
  function addHolo(body, def) {
    const h = def.holo;
    const grp = new T.Group();
    grp.position.set(h.x, h.y, h.z);
    const col = h.color || 0xff3b30;
    const core = new T.Mesh(new T.CircleGeometry(h.dot || 0.0012, 18),
      new T.MeshBasicMaterial({ color: col, toneMapped: false, depthTest: false, depthWrite: false, transparent: true, opacity: 1 }));
    core.renderOrder = 25; grp.add(core);
    const glow = new T.Mesh(new T.PlaneGeometry(h.glow || 0.017, h.glow || 0.017),
      new T.MeshBasicMaterial({ map: holoGlowTex(), color: col, transparent: true, blending: T.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0.78, side: T.DoubleSide }));
    glow.position.z = 0.0002; glow.renderOrder = 24; grp.add(glow);
    if (h.ring) {
      const ring = new T.Mesh(new T.RingGeometry(h.ring - 0.00028, h.ring + 0.00028, 40),
        new T.MeshBasicMaterial({ color: col, toneMapped: false, depthTest: false, depthWrite: false, transparent: true, opacity: 0.55, side: T.DoubleSide }));
      ring.position.z = 0.0001; ring.renderOrder = 23; grp.add(ring);
      const ring2 = new T.Mesh(new T.RingGeometry(h.ring * 0.42 - 0.0002, h.ring * 0.42 + 0.0002, 32),
        new T.MeshBasicMaterial({ color: col, toneMapped: false, depthTest: false, depthWrite: false, transparent: true, opacity: 0.32, side: T.DoubleSide }));
      ring2.position.z = 0.0001; ring2.renderOrder = 23; grp.add(ring2);
    }
    body.add(grp); return grp;
  }

  // =====================================================================
  // 4. VIEWMODEL ENTRY BUILD
  // =====================================================================
  function buildPlaceholder(def) {
    const g = new T.Group(); g.visible = true;
    const muzzle = new T.Object3D(); muzzle.position.set(0, 0.02, -0.5); g.add(muzzle);
    const eject = new T.Object3D(); eject.position.set(0.04, 0.03, 0); g.add(eject);
    return { group: g, muzzle, eject, pump: null, mag: null, bolt: null, magBaseY: 0, magTravel: def.magTravel || 0.32, magRot: def.magRot || 0.4, pumpBaseZ: 0, pumpBaseY: 0, pumpTravel: def.pumpTravel || 0.085, ready: false };
  }

  const reg = [];          // loaded/created entries in DEFS order
  const loadState = {};
  const info = {};
  let loadPromise = null;
  let _gm = null;

  function resetWeaponPose(e) {
    if (!e) return;
    const mv = e.model;
    if (mv) {
      if (mv.mag) { mv.mag.position.y = mv.magBaseY; mv.mag.rotation.x = 0; mv.mag.visible = true; }
      if (mv.pump) { mv.pump.position.z = mv.pumpBaseZ; }
      if (mv.bolt) { mv.bolt.position.z = mv.boltBaseZ || 0; mv.bolt.rotation.z = mv.boltBaseRZ || 0; }
    }
    if (e.armL) {
      e.armL.grp.position.copy(e.armL.restPos);
      e.armL.grp.rotation.set(e.armL.restRot.x, e.armL.restRot.y, e.armL.restRot.z);
    }
  }

  function attachArms(entry, def, root) {
    if (DBG.noArms) return;
    const mv = entry.model;
    const M = armMats();
    const cfgR = def.arms && def.arms.R, cfgL = def.arms && def.arms.L;
    entry.armR = null; entry.armL = null;
    if (cfgR) {
      const grp = buildArm(cfgR, 1, M);
      grp.position.set(cfgR.pos[0], cfgR.pos[1], cfgR.pos[2]);
      grp.rotation.set(cfgR.rot[0], cfgR.rot[1], cfgR.rot[2]);
      entry.body.add(grp);
      entry.armR = { grp: grp };
    }
    if (cfgL) {
      const grp = buildArm(cfgL, -1, M);
      let parent = entry.body, off = new V3(0, 0, 0);
      if (cfgL.parent === 'pump' && mv.pump) {
        parent = mv.pump;
        off.set(mv.pumpBaseX || 0, mv.pumpBaseY || 0, mv.pumpBaseZ || 0);
      }
      grp.position.set(cfgL.pos[0], cfgL.pos[1], cfgL.pos[2]);
      grp.rotation.set(cfgL.rot[0], cfgL.rot[1], cfgL.rot[2]);
      parent.add(grp);
      // reload grab-pose converted into the arm's parent space (pump-local when parented to pump)
      let mpos = new V3(0, 0, 0), mrot = null;
      const rl = def.rl || {};
      if (rl.lhMag) {
        mpos.set(rl.lhMag.pos[0], rl.lhMag.pos[1], rl.lhMag.pos[2]);
        mrot = rl.lhMag.rot || [-0.15, 0.1, 0.1];
      }
      if (parent !== entry.body) {
        mpos.x -= off.x; mpos.y -= off.y; mpos.z -= off.z;
      }
      entry.armL = {
        grp: grp,
        restPos: new V3(cfgL.pos[0], cfgL.pos[1], cfgL.pos[2]),
        restRot: new T.Euler(cfgL.rot[0], cfgL.rot[1], cfgL.rot[2]),
        magPos: mpos,
        magRot: new T.Euler(mrot ? mrot[0] : -0.15, mrot ? mrot[1] : 0.1, mrot ? mrot[2] : 0.1)
      };
    }
  }

  SL.Weapons = {
    defs: DEFS,
    loadState: loadState,
    info: info,
    createAll: function (camera) {
      if (!_gm) _gm = armMats();
      const out = [];
      DEFS.forEach(function (def) {
        const placeholder = buildPlaceholder(def);
        const holder = new T.Group();
        const rig = new T.Group();        // animation rig offsets (bob / kick / reload / swap ...)
        const body = new T.Group();       // gun + arms in gun-local space; pivots on the sight anchor
        holder.add(rig); rig.add(body); body.add(placeholder.group);
        holder.visible = false;
        camera.add(holder);
        const eyeRelief = def.eyeRelief || 0.36;
        const ads = { x: -def.sight.x, y: -def.sight.y - (def.adsDrop || 0), z: -eyeRelief - def.sight.z };
        const entry = {
          def: def, holder: holder, rig: rig, body: body, model: placeholder,
          ads: ads, mats: _gm, loaded: false,
          anchor: new V3(def.sight.x, def.sight.y, def.sight.z),
          adsRX: def.adsRX || 0, eyeRelief: eyeRelief,
          armR: null, armL: null
        };
        out.push(entry);
        loadState[def.id] = 'loading';
      });
      reg.length = 0; out.forEach(function (e) { reg.push(e); });

      if (!loadPromise) {
        loadPromise = Promise.all(DEFS.map(function (def) {
          return new Promise(function (resolve) {
            const entry = out.find(function (e) { return e.def.id === def.id; });
            try {
              const loader = new T.GLTFLoader();
              const onLoaded = function (gltf) {
                const root = gltf.scene;
                const inf = tuneModel(root, def);
                const muzzle = root.getObjectByName('muzzle') || new T.Object3D();
                if (!muzzle.parent) { muzzle.position.set(0, 0.02, -0.5); root.add(muzzle); }
                const eject = root.getObjectByName('eject') || new T.Object3D();
                if (!eject.parent) { eject.position.set(0.04, 0.03, 0); root.add(eject); }
                const mag = root.getObjectByName('mag') || null;
                const pump = root.getObjectByName('pump') || null;
                const bolt = root.getObjectByName('bolt') || null;
                let tris = 0;
                root.traverse(function (o) {
                  if (o.isMesh && o.geometry && o.geometry.index) tris += o.geometry.index.count / 3;
                  else if (o.isMesh && o.geometry) tris += o.geometry.attributes.position.count / 3;
                });
                const model = {
                  group: root, muzzle: muzzle, eject: eject, pump: pump, mag: mag, bolt: bolt,
                  magBaseY: mag ? mag.position.y : 0,
                  magTravel: def.magTravel || 0.32, magRot: def.magRot || 0.4,
                  pumpBaseZ: pump ? pump.position.z : 0, pumpBaseY: pump ? pump.position.y : 0,
                  pumpTravel: def.pumpTravel || 0.085,
                  boltBaseZ: bolt ? bolt.position.z : 0, boltTravel: 0.075, boltBaseRZ: bolt ? bolt.rotation.z : 0,
                  ready: true
                };
                entry.body.remove(entry.model.group);
                entry.body.add(root);
                if (DBG.noGun) root.visible = false;
                entry.model = model;
                attachArms(entry, def, root);
                if (def.holo && !DBG.noHolo) { try { entry.holo = addHolo(entry.body, def); } catch (e) { } }
                entry.loaded = true;
                loadState[def.id] = 'ok';
                info[def.id] = { tris: Math.round(tris), nodes: inf.nodes, mag: !!mag, pump: !!pump, muzzle: !!root.getObjectByName('muzzle') };
                resolve(true);
              };
              const onErr = function (err) {
                loadState[def.id] = 'error';
                console.warn('GLB load failed: ' + def.file, err);
                resolve(false);
              };
              const b64 = SL.GunData && SL.GunData[def.id];
              if (b64) {
                const bin = atob(b64); const len = bin.length; const buf = new Uint8Array(len);
                for (let i = 0; i < len; i++) buf[i] = bin.charCodeAt(i);
                loader.parse(buf.buffer, '', onLoaded, onErr);
              } else {
                loader.load('assets/guns/' + def.file, onLoaded, undefined, onErr);
              }
            } catch (err) {
              loadState[def.id] = 'error'; resolve(false);
            }
          });
        }));
        loadPromise.then(function () {
          // skins may already have been applied to an empty viewmodel list — re-apply now
          try {
            if (SL.Skins && SL.Skins.getCurrentId && SL.Skins.applyToWeapon) {
              const sid = SL.Skins.getCurrentId();
              reg.forEach(function (e) { if (e.loaded && e.model && e.model.group) SL.Skins.applyToWeapon(e.model.group, sid); });
            }
          } catch (e) { }
          ensureSkinHook();
        });
      }
      SL.Weapons.ready = loadPromise;
      // install the render hook as soon as game.js has built SL.game.renderer
      setTimeout(installRenderHook, 0);
      setTimeout(installRenderHook, 60);
      return out;
    },
    _tick: tick,
    probeSight: probeSight
  };

  // =====================================================================
  // 5. ANIMATION RIG
  // =====================================================================
  const anim = {
    t: 0, lastNow: 0, prevIdx: -1, prevAmmo: -1,
    shotAge: 9, twist: 1,
    land: 0, landV: 0, wasGround: true, prevVy: 0,
    adsS: 0, adsSV: 0, prevYaw: 0, prevPitch: 0, lookX: 0, lookY: 0,
    hooked: false
  };

  const _eul = new T.Euler();
  const _mat = new T.Matrix4();
  function setPivot(group, A, rx, ry, rz) {
    if (rx === 0 && ry === 0 && rz === 0) {
      group.position.set(0, 0, 0); group.rotation.set(0, 0, 0); return;
    }
    _eul.set(rx, ry, rz, 'XYZ');
    _mat.makeRotationFromEuler(_eul);
    const el = _mat.elements, ax = A.x, ay = A.y, az = A.z;
    const rAx = el[0] * ax + el[4] * ay + el[8] * az;
    const rAy = el[1] * ax + el[5] * ay + el[9] * az;
    const rAz = el[2] * ax + el[6] * ay + el[10] * az;
    group.rotation.set(rx, ry, rz);
    group.position.set(ax - rAx, ay - rAy, az - rAz);
  }

  function installRenderHook() {
    if (anim.hooked) return;
    const G = SL.game;
    if (!G || !G.renderer || typeof G.renderer.render !== 'function') return;
    const r = G.renderer;
    const orig = r.render;
    r.render = function (scene, camera) {
      try { tick(); } catch (e) { if (!anim.errShown) { anim.errShown = true; console.warn('weapons v4 tick:', e); } }
      return orig.call(this, scene, camera);
    };
    anim.hooked = true;
  }

  // reload 4-stage pose builder (fills offsets + drives mag + left arm)
  function applyReload(def, cur, wp, o) {
    const mv = cur.model, rl = def.rl || {};
    const mag = mv.mag;
    if (!wp.reloading) {
      if (mag) { mag.position.y = mv.magBaseY; mag.rotation.x = 0; mag.visible = true; }
      if (cur.armL) {
        cur.armL.grp.position.copy(cur.armL.restPos);
        cur.armL.grp.rotation.copy(cur.armL.restRot);
      }
      return 0;
    }
    const r = clamp(wp.reloadT / Math.max(0.01, def.reload), 0, 1);
    const rel0 = rl.rel0 !== undefined ? rl.rel0 : 0.73;
    const rel1 = rl.rel1 !== undefined ? rl.rel1 : 0.91;

    // game.js's built-in reload envelope dips/tilts the holder very hard (rx +0.6, rz +0.42, py -0.17).
    // Cancel part of it so the 4-stage choreography (mag well, mag drop, off-hand, punch, rack) stays
    // on screen instead of the gun swinging out of frame.
    const gEnv = Math.sin(PI * Math.min(1, r * 1.04));
    o.py += gEnv * 0.098; o.rx -= gEnv * 0.340; o.rz -= gEnv * 0.230; o.px += gEnv * 0.030;

    // (1) bring-in tilt (extra, authored)
    const bring = smooth(clamp(r / 0.12, 0, 1)) * (1 - smooth(clamp((r - 0.86) / 0.13, 0, 1)));
    o.rz += bring * 0.16; o.ry += bring * 0.20; o.rx += bring * 0.05;
    o.py += bring * 0.024; o.px -= bring * 0.012;

    // (2) mag out — (3) new mag in
    const outU = clamp((r - 0.13) / 0.27, 0, 1);       // 0.13 -> 0.40
    const inU = clamp((r - 0.52) / 0.14, 0, 1);        // 0.52 -> 0.66
    const outDrop = Math.pow(outU, 1.5);
    const inRise = 1 - easeOutCubic(inU);
    let magDrop = 0, magVis = true;
    if (r < 0.13) { magDrop = 0; }
    else if (r < 0.40) { magDrop = outDrop; magVis = outDrop < 0.88; }
    else if (r < 0.52) { magDrop = 1; magVis = false; }
    else if (r < 0.66) { magDrop = inRise * 0.94; magVis = true; }
    else { magDrop = 0; magVis = true; }

    const travel = rl.travel !== undefined ? rl.travel : (def.magTravel || 0.30);
    const mrot = rl.magRot !== undefined ? rl.magRot : (def.magRot || 0.4);
    if (mag) {
      mag.position.y = mv.magBaseY - magDrop * travel;
      mag.rotation.x = -magDrop * mrot;
      mag.visible = magVis;
    } else {
      magVis = true;
    }

    // (3b) insertion punch ("탁") at 0.66 - 0.75
    const punch = Math.sin(PI * clamp((r - 0.66) / 0.09, 0, 1));
    o.py += punch * 0.014; o.rx += -punch * 0.042; o.pz += punch * 0.012; o.rz += punch * 0.016;

    // (4) charge handle / slide / pump rack at 0.74 - 0.92
    const chU = clamp((r - 0.74) / 0.18, 0, 1);
    let charge = 0;
    if (chU > 0 && chU < 1) {
      const back = easeOutCubic(clamp(chU / 0.42, 0, 1));
      const fwd = smooth(clamp((chU - 0.52) / 0.48, 0, 1));
      charge = back * (1 - fwd);
    }
    o.pz += charge * 0.030; o.rx += charge * 0.035; o.rz += charge * 0.060;
    o.px += charge * 0.008; o.py += charge * 0.005;
    // left-hand follows magazine / loads / racks
    const A = cur.armL;
    if (A) {
      const wMag = smooth(clamp((r - 0.07) / 0.09, 0, 1)) * (1 - smooth(clamp((r - rel0) / Math.max(0.02, rel1 - rel0), 0, 1)));
      const lhT = rl.lhTravel !== undefined ? rl.lhTravel : travel;
      let follow = 0;
      if (r > 0.13 && r < 0.40) follow = -outDrop * lhT * 0.62;
      else if (r >= 0.40 && r < 0.52) follow = -lhT * 0.62;
      else if (r >= 0.52 && r < 0.66) follow = -inRise * 0.94 * lhT * 0.62;
      else if (r >= 0.66) follow = 0;
      // optional dip (breacher shell dip to belt)
      let dipX = 0, dipY = 0, dipZ = 0;
      if (rl.dip) {
        const de = Math.sin(PI * clamp((r - 0.08) / 0.42, 0, 1));
        dipX = rl.dip[0] * de; dipY = rl.dip[1] * de; dipZ = rl.dip[2] * de;
      }
      const tx = A.magPos.x + dipX, ty = A.magPos.y + follow + dipY, tz = A.magPos.z + dipZ;
      A.grp.position.set(
        lerp(A.restPos.x, tx, wMag),
        lerp(A.restPos.y, ty, wMag),
        lerp(A.restPos.z, tz, wMag));
      A.grp.rotation.set(
        lerp(A.restRot.x, A.magRot.x, wMag),
        lerp(A.restRot.y, A.magRot.y, wMag),
        lerp(A.restRot.z, A.magRot.z, wMag));
      // push on seat: tiny extra lift of the hand at punch
      A.grp.position.y += punch * 0.012 * wMag;
    }
    return charge;
  }

  function tick() {
    if (DBG.noTick) return;
    const G = SL.game;
    if (!G || !G.wp || !G.camera) return;
    if (!anim.hooked) installRenderHook();
    ensureSkinHook();
    const wp = G.wp, pl = G.player;
    const cur = reg[wp.idx];
    if (!cur) return;

    const now = performance.now();
    let dt = anim.lastNow ? (now - anim.lastNow) / 1000 : 0.016;
    anim.lastNow = now;
    dt = clamp(dt, 0.0004, 0.05);
    if (G.state === 'playing') anim.t += dt;

    // --- weapon switch bookkeeping
    if (anim.prevIdx !== wp.idx) {
      if (anim.prevIdx >= 0 && reg[anim.prevIdx]) resetWeaponPose(reg[anim.prevIdx]);
      resetWeaponPose(cur);
      anim.prevIdx = wp.idx;
      anim.prevAmmo = wp.ammo[wp.idx];
      anim.shotAge = 9;
    }
    // --- shot detection (ammo decrement) -> fire pulse
    const ammo = wp.ammo[wp.idx];
    if (ammo < anim.prevAmmo) { anim.shotAge = 0; anim.twist *= -1; }
    anim.prevAmmo = ammo;
    anim.shotAge += dt;

    const aRaw = clamp(wp.adsT || 0, 0, 1);
    const a = aRaw * aRaw * (3 - 2 * aRaw);
    const def = cur.def;

    // --- locomotion inputs
    const vx = pl.vx || 0, vz = pl.vz || 0;
    const spdN = Math.min(1, Math.hypot(vx, vz) / 5.2);
    const ground = !!pl.onGround;
    const bk = (ground ? spdN : 0) * (1 - a * 0.80);
    const bobT = pl.bobT || 0;
    const yaw = pl.yaw || 0;
    const lateral = clamp((vx * Math.cos(yaw) - vz * Math.sin(yaw)) / 5.2, -1, 1);

    // look velocity (for rotational sway)
    let yawD = yaw - anim.prevYaw;
    if (yawD > PI) yawD -= 2 * PI; else if (yawD < -PI) yawD += 2 * PI;
    const pitchD = (pl.pitch || 0) - anim.prevPitch;
    anim.prevYaw = yaw; anim.prevPitch = pl.pitch || 0;
    const idt = 1 / Math.max(dt, 0.008);
    const lookTx = clamp(-yawD * idt * 0.010, -0.045, 0.045);
    const lookTy = clamp(pitchD * idt * 0.008, -0.035, 0.035);
    const lk = 1 - Math.exp(-dt * 13);
    anim.lookX += (lookTx - anim.lookX) * lk;
    anim.lookY += (lookTy - anim.lookY) * lk;

    // ADS spring (slight overshoot, settles to 0 offset)
    anim.adsSV += ((aRaw - anim.adsS) * 320 - anim.adsSV * 28) * dt;
    anim.adsS += anim.adsSV * dt;
    const adsOver = clamp(anim.adsS - aRaw, -0.5, 0.5);

    // landing spring
    if (ground && !anim.wasGround) {
      const imp = clamp(-(anim.prevVy || 0) / 7, 0.15, 1.2);
      anim.landV -= imp * 16;
    }
    anim.wasGround = ground; anim.prevVy = pl.vy || 0;
    anim.landV += (-anim.land * 260 - anim.landV * 19) * dt;
    anim.land += anim.landV * dt;

    // ---- rig offsets
    let px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0;

    // ADS spring transient (feels like the gun snaps in, then sticks)
    pz += -adsOver * 0.045;
    rx += -adsOver * 0.050;
    rz += adsOver * 0.030;

    // figure-8 walk bob (complements game.js holder bob)
    px += Math.sin(bobT) * 0.0085 * bk;
    py += -Math.abs(Math.cos(bobT)) * 0.0075 * bk + 0.003 * bk;
    rz += Math.sin(bobT) * 0.022 * bk;
    rx += Math.cos(bobT * 2) * 0.006 * bk;
    ry += Math.sin(bobT + 0.6) * 0.010 * bk;

    // strafe tilt
    rz += -lateral * 0.075 * (1 - a * 0.55);
    px += lateral * 0.016 * (1 - a * 0.65);
    ry += lateral * 0.028 * (1 - a * 0.65);

    // idle breathing (hip) + slow sway — zero at full ADS so the sight stays pixel-locked
    const idleW = Math.max(0, 1 - a * 1.04);
    py += Math.sin(anim.t * 1.15) * 0.0016 * idleW;
    px += Math.sin(anim.t * 0.63 + 1.0) * 0.0012 * idleW;
    rz += Math.sin(anim.t * 0.52 + 0.4) * 0.006 * idleW;

    // look sway (rotational)
    const lw = 1 - a * 0.82;
    ry += anim.lookX * lw; rx += anim.lookY * lw;

    // hip roll
    rz += (def.hipRz || 0) * (1 - a);

    // jump / landing drop
    if (!ground) {
      const vy = pl.vy || 0;
      py -= clamp(vy * 0.007, -0.03, 0.035);
      rx += clamp(vy * 0.012, -0.03, 0.05);
    }
    py += anim.land * 0.10;
    rx += -anim.land * 0.32;
    rz += anim.land * 0.12;

    // fire pulse
    const k = def.fx || {};
    const sa = anim.shotAge;
    if (sa < 0.7) {
      const pk = Math.exp(-sa * (k.decay || 15)) * Math.min(1, sa * 95) * lerp(1, 0.78, a);
      pz += pk * (k.z || 0.03);
      py += pk * (k.up || 0.006);
      rx += pk * (k.p || 0.05);
      rz += pk * (k.r || 0.03) * anim.twist;
      ry += pk * (k.y || 0.015) * anim.twist;
    }

    // reload (4-stage) — also drives mag + left arm
    const ro = { px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0 };
    const relCharge = applyReload(def, cur, wp, ro);
    px += ro.px; py += ro.py; pz += ro.pz; rx += ro.rx; ry += ro.ry; rz += ro.rz;

    // swap raise-and-roll
    if (wp.swapT > 0) {
      const u = clamp(wp.swapT / Math.max(0.05, wp.swapDur), 0, 1);
      const env = Math.sin(PI * u);
      ry += -env * 0.55;
      rz += env * 0.50;
      px += env * 0.035;
      pz += env * 0.020;
      py += env * 0.010;
    }

    // pump action (breacher) — override game.js pump curve with pull-hold-slam
    const mv = cur.model;
    if (mv.pump && def.pumpTime) {
      const p = clamp(wp.pumpT / def.pumpTime, 0, 1);
      const t = 1 - p;
      let env = 0;
      if (wp.pumpT > 0) {
        const pull = easeOutCubic(clamp(t / 0.40, 0, 1));
        const slam = easeInOut(clamp((t - 0.46) / 0.44, 0, 1));
        env = pull * (1 - slam);
      }
      const envAll = Math.max(env, relCharge || 0);
      mv.pump.position.z = mv.pumpBaseZ + envAll * (mv.pumpTravel || 0.085);
      // gun reacts to the rack
      rz += envAll * 0.055; py -= envAll * 0.010; rx += envAll * 0.022; px -= envAll * 0.008;
    }

    // sniper bolt cycle (longsight has no bolt node: animate the whole gun)
    if (def.boltTime) {
      let t = -1;
      if (wp.boltT > 0) t = clamp(1 - wp.boltT / def.boltTime, 0, 1);
      if (t >= 0) {
        const tilt = smooth(clamp(t / 0.14, 0, 1)) * (1 - smooth(clamp((t - 0.80) / 0.20, 0, 1)));
        rz += -0.16 * tilt; ry += -0.06 * tilt; px += 0.016 * tilt; py += 0.020 * tilt; pz += 0.012 * tilt;
        const back = easeOutCubic(clamp(t / 0.20, 0, 1));
        const fwd = easeInOut(clamp((t - 0.30) / 0.42, 0, 1));
        const pull = back * (1 - fwd);
        rz += -0.06 * pull; pz += 0.030 * pull; rx += 0.030 * pull; ry += 0.050 * pull;
      }
    }

    cur.rig.position.set(px, py, pz);
    cur.rig.rotation.set(rx, ry, rz);

    // body group: ADS calibration about the sight anchor + anchor-pivoted ADS breathing
    const cal = cur.adsRX * a;
    const A = cur.anchor;
    const brx = Math.sin(anim.t * 1.05) * 0.0012 * a + Math.sin(anim.t * 0.47 + 0.8) * 0.0005 * a;
    const bry = Math.sin(anim.t * 0.71 + 1.3) * 0.0011 * a;
    const brz = Math.sin(anim.t * 0.58 + 0.5) * 0.0009 * a;
    setPivot(cur.body, A, cal + brx, bry, brz);
  }

  // =====================================================================
  // 6. SIGHT PROBE (alignment measurement through the live camera)
  // =====================================================================
  function probeSight(id) {
    const G = SL.game;
    const e = reg.find(function (x) { return x.def.id === id; }) || reg[0];
    if (!G || !e) return null;
    // scoped weapons hide the viewmodel behind the DOM scope reticle (game.js): the gun is not shown
    if (e.def.scoped && (G.wp.adsT || 0) > 0.56) {
      return {
        id: e.def.id, scoped: true, adsT: Math.round((G.wp.adsT || 0) * 1000) / 1000,
        fov: Math.round(G.camera.fov * 100) / 100,
        note: 'scoped: viewmodel hidden behind #scope overlay reticle (crosshair + centre dot are DOM-centred)'
      };
    }
    const cam = G.camera;
    cam.updateMatrixWorld(true);
    e.holder.updateWorldMatrix(true, true);
    const W = (G.renderer && G.renderer.domElement && G.renderer.domElement.clientWidth) || window.innerWidth;
    const H = (G.renderer && G.renderer.domElement && G.renderer.domElement.clientHeight) || window.innerHeight;
    const proj = function (s) {
      if (!s) return null;
      const p = new V3(s.x, s.y, s.z).applyMatrix4(e.body.matrixWorld).project(cam);
      return [(p.x * 0.5 + 0.5) * W, (1 - (p.y * 0.5 + 0.5)) * H];
    };
    const cx = W / 2, cy = H / 2;
    const anchor = proj(e.def.sight);
    const front = e.def.sightFront ? proj(e.def.sightFront) : null;
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      id: e.def.id, viewport: [W, H], center: [cx, cy],
      anchorPx: [r2(anchor[0]), r2(anchor[1])],
      errPx: r2(Math.hypot(anchor[0] - cx, anchor[1] - cy)),
      frontPx: front ? [r2(front[0]), r2(front[1])] : null,
      frontErrPx: front ? r2(Math.hypot(front[0] - cx, front[1] - cy)) : null,
      rearFrontGapPx: front ? r2(Math.hypot(front[0] - anchor[0], front[1] - anchor[1])) : null,
      sight: e.def.sight, sightFront: e.def.sightFront || null,
      adsRXdeg: r2((e.adsRX || 0) * 180 / PI), eyeRelief: e.eyeRelief,
      adsT: Math.round((G.wp.adsT || 0) * 1000) / 1000, fov: r2(cam.fov),
      holderPos: [r2(e.holder.position.x), r2(e.holder.position.y), r2(e.holder.position.z)],
      loaded: !!e.loaded
    };
  }
})();
