/* Drift Rally 3D — car.js : procedural multi-part 3D rally cars (no external models) */
(function () {
  'use strict';
  var DR = window.DR = window.DR || {};
  var tf = DR.tf, box = DR.box, cyl = DR.cyl, merge = DR.mergeGeometries;

  DR.CARS = [
    { id: 'rally', name: 'RALLY', style: 'rally', body: 0xf1efe9, accent: 0xd43a2c, rim: 0xd7dbe0, stripe: true },
    { id: 'muscle', name: 'MUSCLE', style: 'muscle', body: 0x1a1b20, accent: 0xff7a1a, rim: 0x3a3d44, stripe: true },
    { id: 'coupe', name: 'COUPE', style: 'coupe', body: 0xb9c0c8, accent: 0x2b6fd6, rim: 0xcfd4da, stripe: false }
  ];

  DR.RIVALS = [
    { id: 'r1', name: 'RIVAL A', style: 'rally', body: 0xe2b02a, accent: 0x1a1c21, rim: 0xcfd3d9, stripe: false },
    { id: 'r2', name: 'RIVAL B', style: 'coupe', body: 0x1f8f8a, accent: 0xf1efe9, rim: 0xcfd3d9, stripe: true },
    { id: 'r3', name: 'RIVAL C', style: 'muscle', body: 0x6f3aa0, accent: 0xf1efe9, rim: 0x3a3d44, stripe: false }
  ];

  var STYLES = {
    rally: {
      style: 'rally',
      bodyDepth: 1.58, bodyBevel: 0.07, cabinDepth: 1.40, cabinBevel: 0.05, mirrorZ: 0.70,
      wheelR: 0.37, wheelW: 0.30, wheelX: 0.86, frontZ: 1.32, rearZ: -1.38,
      noseZ: 2.12, tailZ: -2.13, headY: 0.80, tailY: 0.86, exhaustY: 0.36,
      roofline: 1.545, roofZ: -0.49, roofLen: 1.36, roofW: 1.34,
      bodyShape: function (s) {
        s.moveTo(-2.02, 0.40); s.lineTo(-2.11, 0.52);
        s.quadraticCurveTo(-2.15, 0.93, -1.99, 0.99);
        s.lineTo(1.62, 0.96);
        s.quadraticCurveTo(2.02, 0.93, 2.12, 0.78);
        s.lineTo(2.13, 0.52);
        s.quadraticCurveTo(2.06, 0.34, 1.84, 0.30);
        s.lineTo(-1.82, 0.30);
        s.quadraticCurveTo(-1.95, 0.31, -2.02, 0.40);
      },
      cabinShape: function (s) {
        s.moveTo(-1.80, 0.97); s.lineTo(-1.52, 1.43);
        s.quadraticCurveTo(-1.38, 1.52, -1.16, 1.52);
        s.lineTo(0.18, 1.52);
        s.quadraticCurveTo(0.40, 1.52, 0.56, 1.41);
        s.lineTo(1.10, 0.97); s.lineTo(-1.80, 0.97);
      },
      pillars: [
        [0.64, 1.0, 1.09, 1.46, 0.50], [0.65, 0.99, -1.73, 1.46, -1.28]
      ],
      bPillars: [-0.12],
      wing: 'big', scoop: 'roof', splitter: [1.72, 0.08, 0.30, 0.31, 2.03], diffuser: [1.64, 0.10, 0.26, 0.34, -2.03]
    },
    muscle: {
      style: 'muscle',
      bodyDepth: 1.66, bodyBevel: 0.07, cabinDepth: 1.42, cabinBevel: 0.05, mirrorZ: 0.58,
      wheelR: 0.38, wheelW: 0.32, wheelX: 0.90, frontZ: 1.40, rearZ: -1.42,
      noseZ: 2.27, tailZ: -2.30, headY: 0.78, tailY: 0.86, exhaustY: 0.34,
      roofline: 1.455, roofZ: -0.40, roofLen: 0.98, roofW: 1.40,
      bodyShape: function (s) {
        s.moveTo(-2.18, 0.40); s.lineTo(-2.26, 0.55);
        s.quadraticCurveTo(-2.30, 0.90, -2.12, 0.96);
        s.lineTo(1.40, 0.93);
        s.quadraticCurveTo(2.10, 0.92, 2.26, 0.76);
        s.lineTo(2.27, 0.50);
        s.quadraticCurveTo(2.20, 0.32, 1.96, 0.28);
        s.lineTo(-1.96, 0.28);
        s.quadraticCurveTo(-2.10, 0.29, -2.18, 0.40);
      },
      cabinShape: function (s) {
        s.moveTo(-1.96, 0.94); s.lineTo(-1.28, 1.36);
        s.quadraticCurveTo(-1.05, 1.43, -0.82, 1.43);
        s.lineTo(0.02, 1.43);
        s.quadraticCurveTo(0.22, 1.43, 0.36, 1.32);
        s.lineTo(0.86, 0.94); s.lineTo(-1.96, 0.94);
      },
      pillars: [
        [0.67, 0.96, 0.82, 1.38, 0.28], [0.67, 1.35, -1.30, 0.70, 0.96, -1.90]
      ],
      bPillars: [-0.36],
      wing: 'duck', scoop: 'hood', splitter: [1.80, 0.08, 0.32, 0.30, 2.16], diffuser: [1.72, 0.10, 0.26, 0.33, -2.18]
    },
    coupe: {
      style: 'coupe',
      bodyDepth: 1.60, bodyBevel: 0.07, cabinDepth: 1.36, cabinBevel: 0.05, mirrorZ: 0.80,
      wheelR: 0.36, wheelW: 0.30, wheelX: 0.87, frontZ: 1.30, rearZ: -1.32,
      noseZ: 2.20, tailZ: -2.24, headY: 0.74, tailY: 0.82, exhaustY: 0.34,
      roofline: 1.365, roofZ: -0.14, roofLen: 0.96, roofW: 1.30,
      bodyShape: function (s) {
        s.moveTo(-2.08, 0.38); s.lineTo(-2.20, 0.54);
        s.quadraticCurveTo(-2.24, 0.88, -2.04, 0.93);
        s.lineTo(1.55, 0.90);
        s.quadraticCurveTo(2.08, 0.88, 2.20, 0.70);
        s.lineTo(2.20, 0.46);
        s.quadraticCurveTo(2.12, 0.30, 1.88, 0.27);
        s.lineTo(-1.88, 0.27);
        s.quadraticCurveTo(-2.02, 0.28, -2.08, 0.38);
      },
      cabinShape: function (s) {
        s.moveTo(-1.70, 0.91); s.lineTo(-0.95, 1.27);
        s.quadraticCurveTo(-0.72, 1.34, -0.45, 1.34);
        s.lineTo(0.22, 1.34);
        s.quadraticCurveTo(0.44, 1.34, 0.60, 1.22);
        s.lineTo(1.16, 0.91); s.lineTo(-1.70, 0.91);
      },
      pillars: [
        [0.63, 0.93, 1.10, 1.31, 0.50], [0.63, 1.30, -0.86, 0.68, 0.92, -1.62]
      ],
      bPillars: [0.02],
      wing: 'mid', scoop: null, splitter: [1.74, 0.07, 0.30, 0.29, 2.10], diffuser: [1.66, 0.10, 0.26, 0.32, -2.12]
    }
  };

  function extrudeProfile(shapeFn, depth, bevel) {
    var s = new THREE.Shape();
    shapeFn(s);
    var g = new THREE.ExtrudeGeometry(s, { depth: depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10, steps: 1 });
    g.translate(0, 0, -depth / 2);
    g.rotateY(-Math.PI / 2); // shape-x -> +Z (forward), extrude-z -> X (width)
    return g;
  }

  function pillarBar(list, x, y1, z1, y2, z2, w, w2) {
    var dy = y2 - y1, dz = z2 - z1, len = Math.hypot(dy, dz);
    var g = new THREE.BoxGeometry(w2 || w, len, w);
    DR.tf(g, x, (y1 + y2) / 2, (z1 + z2) / 2, Math.atan2(dz, dy), 0, 0);
    list.push(g);
  }

  function makeWheel(R, W, matTire, matRim, matDark) {
    var steer = new THREE.Group();
    var spin = new THREE.Group();
    steer.add(spin);
    // tire: torus stretched across the axle so the alloy wheel shows through
    var tube = R * 0.25;
    var tg = new THREE.TorusGeometry(R - tube, tube, 8, 20);
    tg.rotateY(Math.PI / 2);
    tg.scale(W / (2 * tube), 1, 1);
    var tire = new THREE.Mesh(tg, matTire);
    tire.castShadow = true;
    spin.add(tire);
    var rimR = R - tube * 0.98;
    // alloy lip (open cylinder) + dark backing disc + hub + 6 spokes
    var barrel = new THREE.CylinderGeometry(rimR, rimR, W * 0.80, 18, 1, true);
    barrel.rotateZ(Math.PI / 2);
    var lipOut = new THREE.CylinderGeometry(rimR * 0.995, rimR * 0.995, 0.025, 18, 1, true);
    var disc = new THREE.CylinderGeometry(rimR * 0.985, rimR * 0.985, W * 0.84, 16, 1);
    disc.rotateZ(Math.PI / 2);
    var dark = new THREE.Mesh(disc, matDark);
    spin.add(dark);
    var rimParts = [barrel];
    var lip1 = new THREE.CylinderGeometry(rimR * 0.5, rimR * 0.5, W * 0.02, 16, 1); lip1.rotateZ(Math.PI / 2); lip1.translate(W * 0.415, 0, 0);
    var lip2 = lip1.clone(); lip2.translate(-W * 0.83, 0, 0);
    var hub = new THREE.CylinderGeometry(R * 0.17, R * 0.17, W * 0.88, 10, 1);
    hub.rotateZ(Math.PI / 2);
    rimParts.push(lip1, lip2, hub);
    for (var k = 0; k < 3; k++) {
      var sp = new THREE.BoxGeometry(W * 0.87, rimR * 1.74, R * 0.17);
      sp.rotateX(k * Math.PI / 3);
      rimParts.push(sp);
    }
    var rim = new THREE.Mesh(merge(rimParts), matRim);
    rim.castShadow = false;
    spin.add(rim);
    return { steer: steer, spin: spin };
  }

  DR.buildCar = function (spec) {
    var st = STYLES[spec.style];
    var root = new THREE.Group();
    var body = new THREE.Group();
    root.add(body);

    var matBody = new THREE.MeshStandardMaterial({ color: spec.body, roughness: 0.32, metalness: 0.30 });
    var matAccent = new THREE.MeshStandardMaterial({ color: spec.accent, roughness: 0.36, metalness: 0.24 });
    var matDark = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.62, metalness: 0.28 });
    var matGlass = new THREE.MeshStandardMaterial({ color: 0x1c2c3b, roughness: 0.06, metalness: 0.45, emissive: 0x172836, emissiveIntensity: 0.85 });
    var matLightF = new THREE.MeshBasicMaterial({ color: 0xfff2d0 });
    var matLightR = new THREE.MeshStandardMaterial({ color: 0x3a0606, emissive: 0xff2a1c, emissiveIntensity: 0.85, roughness: 0.4 });
    var matChrome = new THREE.MeshStandardMaterial({ color: 0x9aa1ab, roughness: 0.28, metalness: 0.62 });
    var matTire = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.95, metalness: 0.0 });
    var matRim = new THREE.MeshStandardMaterial({ color: spec.rim || 0xc9ced6, roughness: 0.30, metalness: 0.55 });

    var G = { body: [], accent: [], dark: [], glass: [], lightF: [], lightR: [], chrome: [] };

    // ---- main shell & greenhouse ----
    G.body.push(extrudeProfile(st.bodyShape, st.bodyDepth, st.bodyBevel));
    G.glass.push(extrudeProfile(st.cabinShape, st.cabinDepth, st.cabinBevel));
    // roof skin
    G.body.push(box(st.roofW, 0.06, st.roofLen, 0, st.roofline, st.roofZ));
    // pillars (body-coloured window frames)
    var i, pl;
    for (i = 0; i < st.pillars.length; i++) {
      pl = st.pillars[i];
      for (var sgn = -1; sgn <= 1; sgn += 2) {
        if (pl.length >= 6) pillarBar(G.body, sgn * pl[0], pl[1], pl[2], pl[4], pl[5], 0.135, 0.085);
        else pillarBar(G.body, sgn * pl[0], pl[1], pl[2], pl[3], pl[4], 0.135, 0.085);
      }
    }
    for (i = 0; i < st.bPillars.length; i++) {
      for (var sb = -1; sb <= 1; sb += 2) {
        G.body.push(box(0.085, 0.60, 0.17, sb * (st.cabinDepth * 0.5 + st.cabinBevel + 0.006), st.roofline - 0.30, st.bPillars[i]));
      }
    }
    // beltline trim strips framing the glass on both sides
    var cabLen = 2.45;
    for (var bl = -1; bl <= 1; bl += 2) {
      G.body.push(box(0.075, 0.085, cabLen, bl * (st.cabinDepth * 0.5 + st.cabinBevel + 0.012), 0.995, st.roofZ + 0.06));
    }
    // door handles & side mirrors
    for (var sm = -1; sm <= 1; sm += 2) {
      G.body.push(box(0.20, 0.085, 0.10, sm * (st.bodyDepth * 0.5 + st.bodyBevel + 0.10), st.headY + 0.26, st.mirrorZ));
      G.dark.push(box(0.03, 0.035, 0.16, sm * (st.bodyDepth * 0.5 + st.bodyBevel + 0.012), st.headY + 0.06, 0.28));
      G.dark.push(box(0.03, 0.035, 0.16, sm * (st.bodyDepth * 0.5 + st.bodyBevel + 0.012), st.headY + 0.06, -0.62));
    }
    // mirrors (fix position per style via slight offsets)
    // front splitter / rear diffuser
    G.dark.push(box(st.splitter[0], st.splitter[1], st.splitter[2], 0, st.splitter[3], st.splitter[4]));
    G.dark.push(box(st.diffuser[0], st.diffuser[1], st.diffuser[2], 0, st.diffuser[3], st.diffuser[4]));
    // grill + lower intake
    G.dark.push(box(st.style === 'muscle' ? 1.12 : 0.86, 0.15, 0.07, 0, st.headY - 0.02, st.noseZ + 0.015));
    G.dark.push(box(st.style === 'muscle' ? 1.34 : 1.12, 0.11, 0.07, 0, 0.47, st.noseZ + 0.0));
    // headlights
    for (var hl = -1; hl <= 1; hl += 2) {
      G.dark.push(box(0.51, 0.175, 0.08, hl * 0.56, st.headY + 0.03, st.noseZ + 0.0));
      G.lightF.push(box(0.45, 0.125, 0.07, hl * 0.56, st.headY + 0.03, st.noseZ + 0.04));
      // tail lights
      G.dark.push(box(0.52, 0.17, 0.05, hl * 0.56, st.tailY, st.tailZ + 0.02));
      G.lightR.push(box(0.46, 0.12, 0.05, hl * 0.56, st.tailY, st.tailZ - 0.005));
    }
    // exhausts
    var flamePos = [];
    for (var ex = -1; ex <= 1; ex += 2) {
      var exg = new THREE.CylinderGeometry(0.055, 0.06, 0.24, 8, 1);
      exg.rotateX(Math.PI / 2);
      G.chrome.push(tf(exg, ex * 0.43, st.exhaustY, st.tailZ - 0.06));
      flamePos.push([ex * 0.43, st.exhaustY, st.tailZ - 0.18]);
    }
    // wheel arch flares (dark)
    var archR = st.wheelR + 0.075;
    for (var ax = -1; ax <= 1; ax += 2) {
      for (var az = 0; az < 2; az++) {
        var wz = az === 0 ? st.frontZ : st.rearZ;
        var arc = new THREE.TorusGeometry(archR, 0.062, 5, 12, Math.PI);
        arc.rotateY(Math.PI / 2);
        G.dark.push(tf(arc, ax * (st.bodyDepth * 0.5 + st.bodyBevel), st.wheelR + 0.02, wz));
      }
    }
    // wing / spoiler
    if (st.wing === 'big') {
      G.body.push(box(1.72, 0.055, 0.44, 0, 1.32, -2.05, -0.10, 0, 0));
      G.accent.push(box(1.78, 0.035, 0.48, 0, 1.30, -2.06, -0.10, 0, 0)); // underside plate in livery accent
      for (var ws = -1; ws <= 1; ws += 2) {
        G.dark.push(box(0.06, 0.34, 0.16, ws * 0.52, 1.13, -2.0, 0.12, 0, 0));
        G.accent.push(box(0.045, 0.26, 0.54, ws * 0.88, 1.33, -2.05, -0.10, 0, 0)); // end plates
      }
    } else if (st.wing === 'duck') {
      G.body.push(box(1.58, 0.06, 0.46, 0, 1.03, -2.15, 0.30, 0, 0));
      G.dark.push(box(1.50, 0.025, 0.10, 0, 1.115, -2.09, 0.30, 0, 0));
    } else {
      G.body.push(box(1.58, 0.05, 0.36, 0, 1.10, -2.06, -0.08, 0, 0));
      for (var ws2 = -1; ws2 <= 1; ws2 += 2) G.dark.push(box(0.055, 0.26, 0.14, ws2 * 0.48, 0.99, -2.02, 0.1, 0, 0));
    }
    // roof scoop / hood scoop
    if (st.scoop === 'roof') {
      G.body.push(box(0.44, 0.12, 0.48, 0, st.roofline + 0.075, 0.02));
      G.dark.push(box(0.33, 0.075, 0.05, 0, st.roofline + 0.07, 0.265));
    } else if (st.scoop === 'hood') {
      G.dark.push(box(0.50, 0.10, 0.74, 0, 0.985, 1.30));
      G.accent.push(box(0.30, 0.07, 0.04, 0, 0.985, 1.675));
    }
    // stripes
    if (spec.stripe) {
      var stripeX = 0.20, sw = 0.15;
      for (var s2 = -1; s2 <= 1; s2 += 2) {
        if (st.style === 'rally') {
          G.accent.push(box(sw, 0.012, 0.92, s2 * stripeX, 0.972, 1.46));
          G.accent.push(box(sw, 0.012, st.roofLen - 0.12, s2 * stripeX, st.roofline + 0.034, st.roofZ));
        } else if (st.style === 'muscle') {
          G.accent.push(box(sw + 0.03, 0.012, 1.24, s2 * stripeX, 0.945, 1.38));
          G.accent.push(box(sw + 0.03, 0.012, st.roofLen - 0.1, s2 * stripeX, st.roofline + 0.034, st.roofZ));
          G.accent.push(box(sw + 0.03, 0.012, 0.34, s2 * stripeX, 0.985, -2.12, 0.28, 0, 0));
        } else {
          G.accent.push(box(sw, 0.012, 1.0, s2 * stripeX, 0.915, 1.5));
          G.accent.push(box(sw, 0.012, st.roofLen - 0.1, s2 * stripeX, st.roofline + 0.034, st.roofZ));
        }
      }
    }
    // livery side stripes
    var sideHalf = st.bodyDepth * 0.5 + st.bodyBevel + 0.006;
    for (var ss = -1; ss <= 1; ss += 2) {
      if (st.style === 'rally') G.accent.push(box(0.028, 0.16, 2.9, ss * sideHalf, 0.63, -0.05));
      else if (st.style === 'muscle') G.accent.push(box(0.028, 0.055, 3.4, ss * sideHalf, 0.70, -0.05));
    }
    // accent side sill blades (coupe)
    if (st.style === 'coupe') {
      for (var sl = -1; sl <= 1; sl += 2) G.accent.push(box(0.035, 0.10, 2.3, sl * sideHalf, 0.35, -0.05));
    }

    // build merged meshes
    function addMerged(list, mat, cast) {
      if (!list.length) return null;
      var m = new THREE.Mesh(merge(list), mat);
      m.castShadow = cast !== false;
      body.add(m);
      return m;
    }
    addMerged(G.body, matBody, true);
    addMerged(G.accent, matAccent, true);
    addMerged(G.dark, matDark, true);
    addMerged(G.glass, matGlass, true);
    addMerged(G.lightF, matLightF, false);
    addMerged(G.lightR, matLightR, false);
    addMerged(G.chrome, matChrome, false);

    // ---- wheels (attached to root, so body can pitch/roll over them) ----
    var wheels = [];
    var positions = [
      [-st.wheelX, st.frontZ, true], [st.wheelX, st.frontZ, true],
      [-st.wheelX, st.rearZ, false], [st.wheelX, st.rearZ, false]
    ];
    for (var w = 0; w < 4; w++) {
      var wh = makeWheel(st.wheelR, st.wheelW, matTire, matRim, matDark);
      wh.steer.position.set(positions[w][0], st.wheelR, positions[w][1]);
      wh.steer.userData.front = positions[w][2];
      root.add(wh.steer);
      wheels.push(wh);
    }

    // ---- boost flames (additive cones at exhausts, hidden by default) ----
    var flames = [];
    var flameMatOuter = new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
    var flameMatInner = new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    for (var f = 0; f < flamePos.length; f++) {
      var g = new THREE.Group();
      var h1 = 1.65, h2 = 0.95;
      var c1 = new THREE.ConeGeometry(0.19, h1, 8, 1, true); c1.rotateX(-Math.PI / 2); c1.translate(0, 0, -h1 / 2);
      var c2 = new THREE.ConeGeometry(0.105, h2, 7, 1, true); c2.rotateX(-Math.PI / 2); c2.translate(0, 0, -h2 / 2);
      var m1 = new THREE.Mesh(c1, flameMatOuter); var m2 = new THREE.Mesh(c2, flameMatInner);
      g.add(m1); g.add(m2);
      g.position.set(flamePos[f][0], flamePos[f][1], flamePos[f][2]);
      g.visible = false;
      body.add(g);
      flames.push(g);
    }

    // small glow sprite for boost light on the car? (kept lightweight: emissive tail light only)

    var dims = { R: st.wheelR, frontZ: st.frontZ, rearZ: st.rearZ, wheelX: st.wheelX, halfW: st.bodyDepth * 0.5 + st.bodyBevel };

    return {
      root: root, body: body, wheels: wheels, flames: flames,
      tailMat: matLightR, headMat: matLightF, dims: dims, style: st,
      setBrake: function (v) { matLightR.emissiveIntensity = v; },
      setFlames: function (on, power, t) {
        for (var i = 0; i < flames.length; i++) {
          var fl = flames[i];
          fl.visible = on;
          if (on) {
            var flick = 0.75 + Math.sin(t * 47 + i * 2.1) * 0.18 + Math.random() * 0.22;
            fl.scale.set(1 + (power - 1) * 0.12, 1 + (power - 1) * 0.12, (0.8 + power * 0.28) * flick);
          }
        }
      }
    };
  };

})();
