/* SANDLINE — articulated robot enemy models */
(function () {
  const SL = (window.SL = window.SL || {});
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  // shared chamfered plate geometry (rounded-rect extruded with a bevel) for pauldrons / visor rims / armour
  const BBOX = (function () {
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
  })();
  function bbox(parent, mat, w, h, d, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(BBOX, mat);
    m.position.set(x, y, z); m.scale.set(w, h, d);
    if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = true; m.receiveShadow = false;
    parent.add(m); return m;
  }
  const CYL_S = new THREE.CylinderGeometry(1, 1, 1, 8);

  const SPEC = {
    rifle: { bulk: 1.0, hp: 100, speed: 2.7, accent: 'coral', trim: null, visor: 0xff3b30, visorGlow: 2.6, base: 'charcoalDark', base2: 'charcoal', eyeName: '라이플 봇' },
    rusher: { bulk: 0.86, hp: 70, speed: 5.4, accent: 'orange', trim: null, visor: 0xff9a2e, visorGlow: 2.8, base: 'charcoal', base2: 'charcoalDark', eyeName: '러셔 봇' },
    heavy: { bulk: 1.3, hp: 420, speed: 2.0, accent: 'purple', trim: 'gold', visor: 0xb46bff, visorGlow: 2.8, base: 'charcoalDark', base2: 'slateDark', eyeName: '헤비 봇' },
    boss: { bulk: 1.62, hp: 900, speed: 1.75, accent: 'gold', trim: 'purple', visor: 0xff7a3a, visorGlow: 3.2, base: 'charcoalDark', base2: 'charcoal', eyeName: '샌드 타이탄' }
  };

  function matFor(key, rough, metal) {
    return new THREE.MeshStandardMaterial({ map: SL.Tex.gun[key], roughness: rough, metalness: metal, emissive: 0x000000, emissiveIntensity: 0, envMap: SL.envCube || null, envMapIntensity: 0.55 });
  }
  function box(parent, mat, w, h, d, x, y, z, rx, ry, rz) {
    const m = new THREE.Mesh(BOX, mat);
    m.position.set(x, y, z); m.scale.set(w, h, d);
    if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = true; m.receiveShadow = false;
    parent.add(m); return m;
  }

  function create(type) {
    const sp = SPEC[type];
    const B = sp.bulk;
    const mats = {
      base: matFor(sp.base, 0.55, 0.45),
      base2: matFor(sp.base2, 0.62, 0.35),
      accent: matFor(sp.accent, 0.45, 0.25),
      trim: sp.trim ? matFor(sp.trim, 0.32, 0.8) : null,
      dark: new THREE.MeshStandardMaterial({ color: 0x101216, roughness: 0.85, metalness: 0.1, emissive: 0x000000, emissiveIntensity: 0 }),
      visor: new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(sp.visor), emissiveIntensity: sp.visorGlow, roughness: 0.3, metalness: 0.2 })
    };
    const flashMats = [mats.base, mats.base2, mats.accent, mats.dark];
    if (mats.trim) flashMats.push(mats.trim);
    const baseEm = flashMats.map(m => ({ m, e: m.emissive.clone(), i: m.emissiveIntensity }));

    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);   // for death fall rotation

    // ----- legs -----
    function makeLeg(sx) {
      const g = new THREE.Group(); g.position.set(sx * 0.13 * B, 0.92 * B, 0); body.add(g);
      box(g, mats.dark, 0.17 * B, 0.46 * B, 0.2 * B, 0, -0.23 * B, 0);
      box(g, mats.accent, 0.12 * B, 0.14 * B, 0.06 * B, 0, -0.16 * B, 0.1 * B);
      box(g, mats.base2, 0.15 * B, 0.44 * B, 0.18 * B, 0, -0.66 * B, 0.01 * B);
      box(g, mats.base, 0.13 * B, 0.12 * B, 0.08 * B, 0, -0.52 * B, 0.1 * B); // knee pad
      bbox(g, mats.base2, 0.16 * B, 0.15 * B, 0.06 * B, 0, -0.52 * B, 0.125 * B); // beveled knee plate
      box(g, mats.base, 0.18 * B, 0.1 * B, 0.3 * B, 0, -0.88 * B, 0.04 * B); // boot
      return g;
    }
    const legL = makeLeg(-1), legR = makeLeg(1);

    // ----- torso -----
    const torso = new THREE.Group(); torso.position.set(0, 0.92 * B, 0); body.add(torso);
    box(torso, mats.dark, 0.38 * B, 0.16 * B, 0.24 * B, 0, 0.05 * B, 0);            // pelvis
    box(torso, mats.base, 0.48 * B, 0.44 * B, 0.3 * B, 0, 0.34 * B, 0);              // chest
    box(torso, mats.accent, 0.36 * B, 0.2 * B, 0.06 * B, 0, 0.38 * B, 0.165 * B);     // chest plate
    box(torso, mats.base2, 0.3 * B, 0.32 * B, 0.14 * B, 0, 0.34 * B, -0.19 * B);     // backpack
    box(torso, mats.base2, 0.14 * B, 0.1 * B, 0.06 * B, 0, 0.52 * B, -0.24 * B);
    // waist accent line
    box(torso, mats.accent, 0.4 * B, 0.05 * B, 0.26 * B, 0, 0.15 * B, 0);
    if (type === 'heavy' || type === 'boss') {
      // heavy armour plating
      box(torso, mats.trim, 0.52 * B, 0.08 * B, 0.34 * B, 0, 0.56 * B, 0);
      box(torso, mats.trim, 0.14 * B, 0.3 * B, 0.06 * B, 0, 0.34 * B, 0.2 * B);
      box(torso, mats.accent, 0.62 * B, 0.14 * B, 0.42 * B, 0, 0.12 * B, 0); // hip plates
      box(torso, mats.trim, 0.3 * B, 0.05 * B, 0.05 * B, 0, 0.12 * B, 0.22 * B);
    }
    // shoulders
    const shL = box(torso, mats.base, 0.2 * B, 0.2 * B, 0.24 * B, -0.32 * B, 0.5 * B, 0);
    const shR = box(torso, mats.base, 0.2 * B, 0.2 * B, 0.24 * B, 0.32 * B, 0.5 * B, 0);
    if (type === 'heavy' || type === 'boss') {
      box(torso, mats.trim, 0.14 * B, 0.3 * B, 0.34 * B, -0.42 * B, 0.56 * B, 0);
      box(torso, mats.trim, 0.14 * B, 0.3 * B, 0.34 * B, 0.42 * B, 0.56 * B, 0);
      box(torso, mats.accent, 0.1 * B, 0.1 * B, 0.05 * B, -0.42 * B, 0.56 * B, 0.18 * B);
      box(torso, mats.accent, 0.1 * B, 0.1 * B, 0.05 * B, 0.42 * B, 0.56 * B, 0.18 * B);
    }

    // ----- beveled pauldrons over the shoulders -----
    bbox(torso, mats.base2, 0.26 * B, 0.24 * B, 0.3 * B, -0.34 * B, 0.565 * B, 0, 0, 0, 0.22);
    bbox(torso, mats.base2, 0.26 * B, 0.24 * B, 0.3 * B, 0.34 * B, 0.565 * B, 0, 0, 0, -0.22);
    if (type === 'heavy' || type === 'boss') {
      bbox(torso, mats.trim, 0.3 * B, 0.28 * B, 0.36 * B, -0.44 * B, 0.585 * B, 0, 0, 0, 0.26);
      bbox(torso, mats.trim, 0.3 * B, 0.28 * B, 0.36 * B, 0.44 * B, 0.585 * B, 0, 0, 0, -0.26);
      bbox(torso, mats.accent, 0.1 * B, 0.1 * B, 0.06 * B, -0.45 * B, 0.59 * B, 0.19 * B, 0, 0, 0.26);
      bbox(torso, mats.accent, 0.1 * B, 0.1 * B, 0.06 * B, 0.45 * B, 0.59 * B, 0.19 * B, 0, 0, -0.26);
    } else {
      bbox(torso, mats.accent, 0.07 * B, 0.07 * B, 0.05 * B, -0.35 * B, 0.59 * B, 0.16 * B, 0, 0, 0.22);
      bbox(torso, mats.accent, 0.07 * B, 0.07 * B, 0.05 * B, 0.35 * B, 0.59 * B, 0.16 * B, 0, 0, -0.22);
    }
    // beveled chest plate over the boxy one
    bbox(torso, mats.accent, 0.34 * B, 0.18 * B, 0.07 * B, 0, 0.385 * B, 0.175 * B);
    bbox(torso, mats.base2, 0.2 * B, 0.08 * B, 0.05 * B, 0, 0.2 * B, 0.16 * B);

    // ----- head -----
    const head = new THREE.Group(); head.position.set(0, 0.6 * B, 0); torso.add(head);
    box(head, mats.dark, 0.12 * B, 0.1 * B, 0.12 * B, 0, 0.02 * B, 0);               // neck
    box(head, mats.base, 0.26 * B, 0.26 * B, 0.27 * B, 0, 0.16 * B, 0);              // skull
    box(head, mats.base2, 0.28 * B, 0.1 * B, 0.3 * B, 0, 0.27 * B, -0.01 * B);       // helmet crest
    box(head, mats.accent, 0.08 * B, 0.12 * B, 0.32 * B, 0, 0.34 * B, -0.01 * B);    // crest fin
    box(head, mats.visor, 0.21 * B, 0.065 * B, 0.03 * B, 0, 0.17 * B, 0.135 * B);    // glowing visor
    box(head, mats.dark, 0.24 * B, 0.08 * B, 0.05 * B, 0, 0.07 * B, 0.125 * B);      // jaw
    box(head, mats.base2, 0.06 * B, 0.16 * B, 0.08 * B, -0.15 * B, 0.16 * B, 0);     // ear pods
    box(head, mats.base2, 0.06 * B, 0.16 * B, 0.08 * B, 0.15 * B, 0.16 * B, 0);
    // beveled helmet shell, visor surround & brow plate
    bbox(head, mats.base2, 0.3 * B, 0.17 * B, 0.31 * B, 0, 0.245 * B, -0.01 * B);
    bbox(head, mats.dark, 0.245 * B, 0.1 * B, 0.06 * B, 0, 0.17 * B, 0.14 * B);       // visor frame
    bbox(head, mats.trim || mats.accent, 0.27 * B, 0.045 * B, 0.06 * B, 0, 0.235 * B, 0.15 * B); // brow plate
    if (type === 'heavy' || type === 'boss') {
      // twin antennae + cheek guards
      for (const sx of [-1, 1]) {
        const ant = new THREE.Mesh(CYL_S, mats.dark); ant.scale.set(0.012 * B, 0.2 * B, 0.012 * B); ant.position.set(sx * 0.1 * B, 0.42 * B, -0.1 * B); ant.castShadow = true; head.add(ant);
        box(head, mats.trim, 0.05 * B, 0.12 * B, 0.16 * B, sx * 0.145 * B, 0.13 * B, 0.02 * B);
      }
    } else {
      const ant = new THREE.Mesh(CYL_S, mats.dark); ant.scale.set(0.009 * B, 0.16 * B, 0.009 * B); ant.position.set(0.09 * B, 0.37 * B, -0.12 * B); ant.rotation.z = -0.2; ant.castShadow = true; head.add(ant);
    }

    // ----- arms -----
    function makeArm(sx) {
      const g = new THREE.Group(); g.position.set(sx * 0.34 * B, 0.46 * B, 0.02 * B); torso.add(g);
      box(g, mats.base2, 0.14 * B, 0.34 * B, 0.16 * B, 0, -0.15 * B, 0);
      box(g, mats.dark, 0.13 * B, 0.3 * B, 0.14 * B, 0, -0.42 * B, 0.02 * B);
      box(g, mats.accent, 0.15 * B, 0.06 * B, 0.16 * B, 0, -0.3 * B, 0.02 * B);
      box(g, mats.dark, 0.12 * B, 0.12 * B, 0.14 * B, 0, -0.6 * B, 0.03 * B);        // hand
      return g;
    }
    const armL = makeArm(-1), armR = makeArm(1);
    armL.rotation.x = -1.15; armR.rotation.x = -1.25;
    armL.rotation.z = 0.18; armR.rotation.z = -0.18;

    // ----- weapon props -----
    if (type === 'rifle' || type === 'heavy' || type === 'boss') {
      const gun = new THREE.Group(); gun.position.set(0.16 * B, 0.36 * B, 0.34 * B); torso.add(gun);
      const gs = type === 'rifle' ? 1 : 1.25;
      box(gun, mats.dark, 0.07 * gs, 0.1 * gs, 0.52 * gs, 0, 0, 0);
      box(gun, mats.accent, 0.074 * gs, 0.04 * gs, 0.16 * gs, 0, 0.02 * gs, 0.06 * gs);
      box(gun, mats.dark, 0.05 * gs, 0.14 * gs, 0.07 * gs, 0, -0.1 * gs, -0.06 * gs);
      const tip = new THREE.Object3D(); tip.position.set(0, 0, 0.3 * gs); gun.add(tip);
      root.userData.muzzle = tip;
      if (type === 'heavy' || type === 'boss') {
        box(gun, mats.trim, 0.1 * gs, 0.12 * gs, 0.14 * gs, 0, 0, 0.18 * gs);
      }
    } else if (type === 'rusher') {
      // twin glowing blades on forearms
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(0xff8a1e), emissiveIntensity: 2.4, roughness: 0.4 });
      [-1, 1].forEach(s => {
        const b = box(torso, bladeMat, 0.05 * B, 0.08 * B, 0.56 * B, s * 0.3 * B, 0.2 * B, 0.42 * B, 0.25, 0, s * 0.1);
        b.castShadow = false;
      });
      root.userData.muzzle = null;
    }

    // ----- heavy health bar -----
    let bar = null;
    if (type === 'heavy' || type === 'boss') {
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

    const M = {
      type, spec: sp, root, body, torso, head, legL, legR, armL, armR, mats, bar, bulk: B,
      hit: {
        headY: (0.92 + 0.6 + 0.16) * B + 0.02, headR: 0.22 * B,
        bodyY: 0.98 * B, bodyHalf: { x: 0.3 * B, y: 0.56 * B, z: 0.24 * B }
      },
      flash: 0, phase: Math.random() * 6.28,
      setFlash(v) {
        if (v > 0.01) {
          for (const b of baseEm) { b.m.emissive.setRGB(1, 1, 1); b.m.emissiveIntensity = v * 2.2; }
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
      animate(dt, speed, aiming) {
        this.phase += dt * (2.2 + speed * 2.4);
        const amp = Math.min(1, speed / 2.6) * 0.72;
        const s = Math.sin(this.phase);
        legL.rotation.x = s * amp; legR.rotation.x = -s * amp;
        torso.position.y = 0.92 * B + Math.abs(Math.cos(this.phase)) * 0.035 * amp;
        torso.rotation.y = s * 0.06 * amp;
        body.rotation.z = Math.sin(this.phase * 0.5) * 0.02 * amp;
        armL.rotation.x = -1.15 + Math.sin(this.phase + 1) * 0.08 * amp;
        armR.rotation.x = -1.25 - Math.sin(this.phase + 1) * 0.08 * amp;
        head.rotation.x = aiming ? -0.08 : 0;
      }
    };
    return M;
  }

  SL.EnemyModel = { create, SPEC };
})();
