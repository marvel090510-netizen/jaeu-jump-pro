/* SANDLINE v2 — Blender-authored first-person weapons (.glb via local GLTFLoader) + gloved hands */
(function () {
  const SL = (window.SL = window.SL || {});
  const BOX = new THREE.BoxGeometry(1, 1, 1);

  function part(parent, mat, w, h, d, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(BOX, mat);
    m.position.set(x, y, z); m.scale.set(w, h, d);
    m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m); return m;
  }

  function gloveMats() {
    const T = SL.Tex.gun;
    const std = (tex, o) => new THREE.MeshStandardMaterial(Object.assign({ map: tex, roughness: 0.6, metalness: 0.2, envMap: SL.envCube, envMapIntensity: 0.9 }, o || {}));
    return {
      glove: new THREE.MeshStandardMaterial({ color: 0x1b1d21, roughness: 0.88, metalness: 0.03, envMap: SL.envCube, envMapIntensity: 0.5 }),
      glovePad: std(T.satin, { roughness: 0.5, metalness: 0.45, envMapIntensity: 0.7 }),
      gloveTrim: std(T.obs, { roughness: 0.55, metalness: 0.55, envMapIntensity: 0.8 }),
      sleeve: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9, metalness: 0.03 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xc79c78, roughness: 0.75, metalness: 0.0 })
    };
  }

  // gloved hand + sleeve reaching in from the lower corner (procedural, separate from the .glb gun)
  function addHand(parent, M, s, gx, gy, gz, opts) {
    opts = opts || {};
    const g = new THREE.Group();
    g.position.set(gx, gy, gz);
    g.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
    if (opts.scale) g.scale.setScalar(opts.scale);
    part(g, M.glove, 0.072, 0.082, 0.07, 0, 0, 0);                       // glove back
    part(g, M.glovePad, 0.058, 0.022, 0.05, 0, 0.039, -0.012);           // knuckle plate
    for (let i = 0; i < 4; i++) part(g, M.glove, 0.016, 0.026, 0.062, -0.024 + i * 0.016, 0.018, -0.052, 0.25);
    part(g, M.glove, 0.022, 0.03, 0.05, -0.04 * s, -0.005, -0.02, 0, 0, 0.4 * s);
    part(g, M.gloveTrim, 0.078, 0.028, 0.076, 0, -0.046, 0.014, 0.2);    // wrist strap
    part(g, M.glove, 0.07, 0.07, 0.2, 0.015 * s, -0.1, 0.13, 0.55, -0.18 * s);
    part(g, M.sleeve, 0.058, 0.058, 0.2, 0.045 * s, -0.175, 0.25, 0.6, -0.22 * s);
    parent.add(g); return g;
  }

  // ================= WEAPON DEFINITIONS =================
  // sight = iron/optic point on the model (three.js local coords); hip = viewmodel pose
  const DEFS = [
    {
      id: 'vandal', file: 'vandal.glb', slot: 1, name: 'VANDAL-X', ko: '옵시디언 카빈', auto: true, shape: 'rifle',
      mag: 25, body: 35, head: 150, pellets: 1, interval: 0.1, reload: 2.1, swap: 0.36,
      spread: 0.016, adsSpread: 0.004, bloom: 0.0028, bloomMax: 0.02,
      recoil: { pitch: 0.014, yaw: 0.007, kick: 0.05, rot: 0.05, shake: 0.12 },
      adsFov: 52, sound: 'carbine', flash: 1, tracerColor: 0xffc46b,
      sight: { x: 0, y: 0.126, z: -0.02 }, hip: { x: 0.255, y: -0.25, z: -0.55, ry: 0.085, rx: 0.0 }, adsDrop: 0.0,
      moveScale: 1.0, shake: 0.1, barrelLen: 1, casing: [0.05, 0.022, 0.022], hemi: 'none',
      magTravel: 0.34, magRot: 0.45,
      hands: { right: { s: 1, x: 0.012, y: -0.104, z: 0.125, rx: 0.32, rz: -0.1 }, left: { s: -1, x: -0.02, y: -0.056, z: -0.29, rx: 0.22, rz: 0.28 } }
    },
    {
      id: 'phantom', file: 'phantom.glb', slot: 2, name: 'PHANTOM-S', ko: '모놀리스 소음 카빈', auto: true, shape: 'rifle',
      mag: 30, body: 30, head: 140, pellets: 1, interval: 0.078, reload: 2.4, swap: 0.4,
      spread: 0.012, adsSpread: 0.0035, bloom: 0.0016, bloomMax: 0.011,
      recoil: { pitch: 0.008, yaw: 0.0045, kick: 0.03, rot: 0.028, shake: 0.06 },
      adsFov: 52, sound: 'phantom', flash: 0.3, tracerColor: 0x6ff5ec, suppressed: true,
      sight: { x: 0, y: 0.108, z: 0.1 }, hip: { x: 0.255, y: -0.25, z: -0.54, ry: 0.085, rx: 0.0 }, adsDrop: 0.02,
      moveScale: 1.0, shake: 0.05, barrelLen: 1, casing: [0.05, 0.02, 0.02], hemi: 'none',
      magTravel: 0.34, magRot: 0.4,
      hands: { right: { s: 1, x: 0.012, y: -0.1, z: 0.115, rx: 0.32, rz: -0.1 }, left: { s: -1, x: -0.018, y: -0.058, z: -0.235, rx: 0.22, rz: 0.28 } }
    },
    {
      id: 'breacher', file: 'breacher.glb', slot: 3, name: 'BREACHER', ko: '트윈 스틸 샷건', auto: false, shape: 'shotgun',
      mag: 6, body: 14, head: 20, pellets: 8, interval: 0.82, reload: 2.3, swap: 0.44,
      spread: 0.058, adsSpread: 0.042, bloom: 0, bloomMax: 0,
      recoil: { pitch: 0.045, yaw: 0.014, kick: 0.12, rot: 0.14, shake: 0.55 },
      adsFov: 58, sound: 'shotgun', flash: 1.6, tracerColor: 0xffa45c,
      sight: { x: 0, y: 0.133, z: 0.05 }, hip: { x: 0.26, y: -0.255, z: -0.52, ry: 0.08, rx: 0.0 }, adsDrop: 0.0,
      moveScale: 0.97, shake: 0.5, barrelLen: 0.85, casing: [0.06, 0.032, 0.032], hemi: 'none',
      falloff: [7, 24, 0.22], pumpTime: 0.42,
      hands: { right: { s: 1, x: 0.014, y: -0.11, z: 0.145, rx: 0.34, rz: -0.1 }, leftPump: { s: -1, x: -0.02, y: -0.092, z: 0.02, rx: 0.22, rz: 0.26 } },
      pumpTravel: 0.085
    },
    {
      id: 'longsight', file: 'longsight.glb', slot: 4, name: 'LONGSIGHT', ko: '에어로 섀시 스나이퍼', auto: false, shape: 'sniper',
      mag: 5, body: 300, head: 300, pellets: 1, interval: 1.15, reload: 2.6, swap: 0.52,
      spread: 0.06, adsSpread: 0.0006, bloom: 0, bloomMax: 0,
      recoil: { pitch: 0.06, yaw: 0.012, kick: 0.14, rot: 0.16, shake: 0.6 },
      adsFov: 19, sound: 'sniper', flash: 1.8, tracerColor: 0x9ffcf5,
      sight: { x: 0, y: 0.12, z: 0.0 }, hip: { x: 0.26, y: -0.26, z: -0.64, ry: 0.08, rx: 0.0 }, adsDrop: 0.0,
      moveScale: 0.94, shake: 0.55, barrelLen: 1.2, casing: [0.07, 0.026, 0.026], hemi: 'none',
      scoped: true, boltTime: 0.5,
      magTravel: 0.32, magRot: 0.42,
      hands: { right: { s: 1, x: 0.012, y: -0.104, z: 0.118, rx: 0.3, rz: -0.1 }, left: { s: -1, x: -0.016, y: -0.08, z: -0.235, rx: 0.22, rz: 0.3 } }
    },
    {
      id: 'sidearm', file: 'sidearm.glb', slot: 5, name: 'SIDEARM', ko: '모놀리스 권총', auto: false, shape: 'pistol',
      mag: 15, body: 28, head: 100, pellets: 1, interval: 0.13, reload: 1.25, swap: 0.2,
      spread: 0.015, adsSpread: 0.0045, bloom: 0.004, bloomMax: 0.024,
      recoil: { pitch: 0.02, yaw: 0.007, kick: 0.06, rot: 0.14, shake: 0.18 },
      adsFov: 58, sound: 'pistol', flash: 0.85, tracerColor: 0xffd9a0,
      sight: { x: 0, y: 0.098, z: 0.068 }, hip: { x: 0.22, y: -0.195, z: -0.41, ry: 0.08, rx: 0.02 }, adsDrop: 0.0,
      moveScale: 1.08, shake: 0.16, barrelLen: 0.6, casing: [0.022, 0.016, 0.016], hemi: 'none',
      magTravel: 0.3, magRot: 0.14,
      hands: { right: { s: 1, x: 0.012, y: -0.064, z: 0.105, rx: 0.3, rz: -0.15, scale: 0.9 } }
    }
  ];

  const MAT_TUNE = {
    OBS: { env: 0.72, dark: 0.6, metal: 0.28, rough: 0.62 },
    SATIN: { env: 0.9, dark: 0.7, metal: 0.5, rough: 0.44 },
    OBSD: { env: 0.35, dark: 0.7 },
    TI: { env: 1.75, metal: 0.9, rough: 0.22 },
    STEEL: { env: 1.6, metal: 0.9, rough: 0.27 },
    GRIP: { env: 0.3, dark: 0.85 },
    BORE: { env: 0.08 }, GLASS: { env: 1.5, glass: true }, LENS: { env: 1.2, basic: true }, REDDOT: { env: 0.1, basic: true }
  };

  function tuneModel(gltfScene, def, gm) {
    const info = { mats: [], nodes: [] };
    gltfScene.traverse(o => {
      if (o.isMesh) {
        o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(m => {
          if (!m || m.userData.__tuned) return;
          m.userData.__tuned = true;
          const t = MAT_TUNE[m.name] || {};
          m.envMap = SL.envCube || null;
          m.envMapIntensity = t.env !== undefined ? t.env : 1.0;
          if (t.dark) { m.color.multiplyScalar(t.dark); }
          if (t.metal !== undefined) { m.metalness = t.metal; }
          if (t.rough !== undefined) { m.roughness = t.rough; }
          if (t.glass) { m.transparent = true; m.opacity = 0.34; m.depthWrite = false; m.side = THREE.DoubleSide; m.roughness = 0.06; }
          if (t.basic) { m.toneMapped = false; }
          if (m.name === 'GRIP' && m.normalMap) { m.normalScale.set(0.8, 0.8); }
          m.needsUpdate = true;
        });
      }
      if (o.name && ['mag', 'pump', 'bolt', 'muzzle', 'eject'].indexOf(o.name) >= 0) info.nodes.push(o.name);
    });
    return info;
  }

  function buildPlaceholder(def) {
    const g = new THREE.Group(); g.visible = true;
    const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, -0.5); g.add(muzzle);
    const eject = new THREE.Object3D(); eject.position.set(0.04, 0.03, 0); g.add(eject);
    return { group: g, muzzle, eject, pump: null, mag: null, bolt: null, magBaseY: 0, magTravel: def.magTravel || 0.32, magRot: def.magRot || 0.4, pumpBaseZ: 0, pumpTravel: def.pumpTravel || 0.085, ready: false };
  }

  function attachHands(model, def, gm) {
    const root = model.group;
    const h = def.hands || {};
    if (h.right) { const r = h.right; addHand(root, gm, r.s, r.x, r.y, r.z, { rx: r.rx, ry: r.ry, rz: r.rz, scale: r.scale }); }
    if (h.left) { const l = h.left; addHand(root, gm, l.s, l.x, l.y, l.z, { rx: l.rx, ry: l.ry, rz: l.rz, scale: l.scale }); }
    if (h.leftPump && model.pump) {
      const l = h.leftPump;
      addHand(model.pump, gm, l.s, l.x, l.y, l.z, { rx: l.rx, ry: l.ry, rz: l.rz, scale: l.scale });
    }
  }

  const loadState = {};
  const info = {};
  let loadPromise = null;

  SL.Weapons = {
    defs: DEFS,
    loadState, info,
    createAll(camera) {
      const gm = gloveMats();
      const out = [];
      DEFS.forEach(def => {
        const placeholder = buildPlaceholder(def);
        const holder = new THREE.Group();
        holder.add(placeholder.group);
        holder.visible = false;
        camera.add(holder);
        const ads = { x: -def.sight.x, y: -def.sight.y - (def.adsDrop || 0), z: -0.36 - def.sight.z };
        const entry = { def, holder, model: placeholder, ads, mats: gm, loaded: false };
        out.push(entry);
        loadState[def.id] = 'loading';
      });
      if (!loadPromise) {
        loadPromise = Promise.all(DEFS.map(def => new Promise((resolve) => {
          const entry = out.find(e => e.def.id === def.id);
          try {
            const loader = new THREE.GLTFLoader();
            const onLoaded = (gltf) => {
              const root = gltf.scene;
              const inf = tuneModel(root, def, gm);
              const muzzle = root.getObjectByName('muzzle') || new THREE.Object3D();
              if (!muzzle.parent) { muzzle.position.set(0, 0.02, -0.5); root.add(muzzle); }
              const eject = root.getObjectByName('eject') || new THREE.Object3D();
              if (!eject.parent) { eject.position.set(0.04, 0.03, 0); root.add(eject); }
              const mag = root.getObjectByName('mag') || null;
              const pump = root.getObjectByName('pump') || null;
              let tris = 0;
              root.traverse(o => { if (o.isMesh && o.geometry && o.geometry.index) tris += o.geometry.index.count / 3; else if (o.isMesh && o.geometry) tris += o.geometry.attributes.position.count / 3; });
              const model = {
                group: root, muzzle, eject, pump, mag, bolt: root.getObjectByName('bolt') || null,
                magBaseY: mag ? mag.position.y : 0,
                magTravel: def.magTravel || 0.32, magRot: def.magRot || 0.4,
                pumpBaseZ: pump ? pump.position.z : 0, pumpTravel: def.pumpTravel || 0.085,
                boltBaseZ: 0, boltTravel: 0.075, boltBaseRZ: 0, ready: true
              };
              attachHands(model, def, gm);
              entry.holder.remove(entry.model.group);
              entry.holder.add(root);
              entry.model = model;
              entry.loaded = true;
              loadState[def.id] = 'ok';
              info[def.id] = { tris: Math.round(tris), nodes: inf.nodes, mag: !!mag, pump: !!pump, muzzle: !!root.getObjectByName('muzzle') };
              resolve(true);
            };
            const onErr = (err) => {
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
        })));
      }
      SL.Weapons.ready = loadPromise;
      return out;
    }
  };
})();
