/* Drift Rally 3D — world.js : track sampling, themes, procedural 3D worlds */
(function () {
  'use strict';
  var DR = window.DR = window.DR || {};

  /* ---------------- utils ---------------- */
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  function hash2(x, y) { var s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  function fbm(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.13 + 7.1, y * 2.13 + 3.7) * 0.28 + vnoise(x * 4.31 + 11.3, y * 4.31 + 5.9) * 0.17; }
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function angDiff(a, b) { var d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  DR.util = { clamp: clamp, lerp: lerp, smooth: smooth, rand: rand, hash2: hash2, vnoise: vnoise, fbm: fbm, rng: rng, angDiff: angDiff };

  /* ---------------- track definitions (closed Catmull-Rom control points [x,y,z]) ---------------- */
  DR.TRACKS = [
    {
      id: 'coast', name: 'GOLDEN COAST', ko: '석양 해안', laps: 3, halfW: 6.4,
      pts: [
        [0, 3, 160], [-85, 2, 150], [-155, 1, 92], [-175, 2, 10], [-140, 7, -72], [-70, 12, -128],
        [15, 15, -142], [88, 11, -120], [128, 5, -58], [116, 2, 22], [152, 1, 95], [112, 2, 155], [52, 3, 172]
      ],
      curbK: 0.0075, railK: 0.0068, seed: 1337
    },
    {
      id: 'city', name: 'NEON BAY', ko: '야간 고가', laps: 3, halfW: 6.0,
      pts: [
        [0, 11, 128], [-100, 12, 122], [-146, 13, 42], [-132, 14, -42], [-62, 15, -96], [-48, 14, -152],
        [44, 12, -166], [116, 11, -122], [142, 11, -42], [120, 12, 34], [64, 13, 74], [72, 12, 126]
      ],
      curbK: 0.012, railK: 0.009, seed: 90210
    },
    {
      id: 'canyon', name: 'AUTUMN CANYON', ko: '단풍 협곡', laps: 3, halfW: 6.2,
      pts: [
        [0, 10, 152], [-92, 8, 120], [-152, 12, 42], [-88, 16, -28], [-118, 22, -122], [-28, 24, -162],
        [62, 18, -132], [42, 13, -50], [112, 10, 8], [170, 9, 82], [110, 10, 150]
      ],
      curbK: 0.0095, railK: 0.008, seed: 4242
    }
  ];

  /* ---------------- environment per track ---------------- */
  DR.THEMES = {
    coast: {
      env: {
        skyTop: 0x21479a, skyHorizon: 0xffb672, skyBottom: 0xdd8a5c, sunColor: 0xffe2a2,
        sunDir: [-0.46, 0.19, -0.87], fogColor: 0xeda66f, fogNear: 90, fogFar: 500,
        hemiSky: 0xa4c2ff, hemiGround: 0x6b5a48, hemiInt: 0.68,
        sunInt: 2.55, sunLight: 0xffd6a4, exposure: 1.02, shadowFar: 420, fillInt: 0.5, fillColor: 0xbfd0ff
      },
      asphalt: '#34373c', shoulder: 0xb9a37c, terrainSeg: 78, margin: 150
    },
    city: {
      env: {
        skyTop: 0x050811, skyHorizon: 0x1b2747, skyBottom: 0x0a0e1a, sunColor: 0x8ea6e0,
        sunDir: [-0.32, 0.58, -0.52], fogColor: 0x0c1322, fogNear: 60, fogFar: 390,
        hemiSky: 0x4a5f95, hemiGround: 0x0b0d14, hemiInt: 0.95,
        sunInt: 1.35, sunLight: 0xaebfff, exposure: 1.12, shadowFar: 360, fillInt: 0.34, fillColor: 0xb8c8f0
      },
      asphalt: '#262a33', shoulder: 0x3c4250, terrainSeg: 0, margin: 0
    },
    canyon: {
      env: {
        skyTop: 0x2f66bd, skyHorizon: 0xcfe1ee, skyBottom: 0xa9c3da, sunColor: 0xfff4d8,
        sunDir: [0.42, 0.62, 0.36], fogColor: 0xc4d6e4, fogNear: 120, fogFar: 640,
        hemiSky: 0xa9c8ff, hemiGround: 0x5c4228, hemiInt: 0.46,
        sunInt: 2.45, sunLight: 0xfff0d2, exposure: 0.9, shadowFar: 460, fillInt: 0.24, fillColor: 0xd8e4f5
      },
      asphalt: '#30333a', shoulder: 0x7d6c4c, terrainSeg: 80, margin: 150
    }
  };

  /* ---------------- geometry merge / transform helpers ---------------- */
  DR.mergeGeometries = function (geoms) {
    var total = 0, list = [], i, g, ng, n = geoms.length;
    for (i = 0; i < n; i++) {
      g = geoms[i]; ng = g.index ? g.toNonIndexed() : g; list.push(ng);
      total += ng.attributes.position.count;
    }
    var pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), o = 0;
    for (i = 0; i < n; i++) {
      ng = list[i]; var cnt = ng.attributes.position.count;
      pos.set(ng.attributes.position.array, o * 3);
      if (ng.attributes.normal) nor.set(ng.attributes.normal.array, o * 3);
      if (ng.attributes.uv) uv.set(ng.attributes.uv.array, o * 2);
      o += cnt;
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return out;
  };

  var _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
  DR.tf = function (g, x, y, z, rx, ry, rz, sx, sy, sz) {
    _e.set(rx || 0, ry || 0, rz || 0);
    _q.setFromEuler(_e);
    _v.set(x || 0, y || 0, z || 0);
    _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz);
    _m.compose(_v, _q, _s);
    g.applyMatrix4(_m);
    return g;
  };
  DR.box = function (w, h, d, x, y, z, rx, ry, rz) {
    var g = new THREE.BoxGeometry(w, h, d);
    return DR.tf(g, x, y, z, rx, ry, rz);
  };
  DR.cyl = function (rt, rb, h, seg, x, y, z, rx, ry, rz, open) {
    var g = new THREE.CylinderGeometry(rt, rb, h, seg || 8, 1, !!open);
    return DR.tf(g, x, y, z, rx, ry, rz);
  };

  /* ---------------- canvas textures (procedural, zero external images) ---------------- */
  function canvasTex(w, h, draw, srgb) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    if (srgb !== false) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  DR.canvasTex = canvasTex;

  function roadTexture(baseHex) {
    var base = new THREE.Color(baseHex);
    var r0 = Math.round(base.r * 255), g0 = Math.round(base.g * 255), b0 = Math.round(base.b * 255);
    var W = 256, H = 256;
    return canvasTex(W, H, function (g) {
      var img = g.createImageData(W, H), d = img.data;
      for (var y = 0; y < H; y++) {
        for (var x = 0; x < W; x++) {
          var i = (y * W + x) * 4;
          var grain = (hash2(x * 1.37 + 11, y * 1.91 + 5) - 0.5) * 26 + (vnoise(x * 0.09, y * 0.09) - 0.5) * 18;
          // wheel-track wear bands (4 darker lanes)
          var u = x / W;
          var band = 0;
          var centers = [0.19, 0.31, 0.69, 0.81];
          for (var k = 0; k < 4; k++) { var dd = (u - centers[k]) / 0.055; band += Math.exp(-dd * dd); }
          var wear = -band * 9 + (vnoise(x * 0.04 + 30, y * 0.012 + 7) - 0.5) * 8;
          d[i] = clamp(r0 + grain + wear, 0, 255);
          d[i + 1] = clamp(g0 + grain + wear, 0, 255);
          d[i + 2] = clamp(b0 + grain * 1.05 + wear, 0, 255);
          d[i + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      // edge lines
      g.fillStyle = 'rgba(232,228,218,0.86)';
      g.fillRect(Math.round(W * 0.045), 0, 5, H);
      g.fillRect(Math.round(W * 0.955) - 5, 0, 5, H);
      // center dashed line
      g.fillStyle = 'rgba(233,209,132,0.82)';
      g.fillRect(W / 2 - 3, 0, 6, Math.round(H * 0.40));
      // light scuffing over the paint so it doesn't look vector-clean
      g.globalAlpha = 0.22; g.fillStyle = '#202226';
      for (var n = 0; n < 260; n++) {
        var px = Math.random() * W, py = Math.random() * H;
        g.fillRect(px, py, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
      g.globalAlpha = 1;
    });
  }

  function checkerTexture(cols, rows) {
    return canvasTex(256, 256, function (g, w, h) {
      var cw = w / cols, ch = h / rows;
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        g.fillStyle = ((x + y) % 2 === 0) ? '#efede7' : '#131417';
        g.fillRect(x * cw, y * ch, cw + 0.5, ch + 0.5);
      }
    });
  }

  function bannerTexture(trackName, koName) {
    return canvasTex(1024, 128, function (g, w, h) {
      g.fillStyle = '#101216'; g.fillRect(0, 0, w, h);
      // checker ends
      var cs = 16;
      for (var y = 0; y < h / cs; y++) for (var x = 0; x < 8; x++) {
        g.fillStyle = ((x + y) % 2 === 0) ? '#eceae4' : '#131417';
        g.fillRect(x * cs, y * cs, cs + 0.5, cs + 0.5);
        g.fillRect(w - (x + 1) * cs, y * cs, cs + 0.5, cs + 0.5);
      }
      g.fillStyle = '#f3f1ec';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'italic 800 62px DRDisplay, "Arial Narrow", sans-serif';
      g.fillText('DRIFT RALLY', w / 2 - 80, h / 2 + 2);
      g.fillStyle = '#ffd257';
      g.font = '600 34px DRDisplay, "Arial Narrow", sans-serif';
      g.textAlign = 'left';
      g.fillText('3D', w / 2 + 178, h / 2 + 8);
      g.fillStyle = 'rgba(243,241,236,.6)';
      g.font = '600 26px DRDisplay, "Arial Narrow", sans-serif';
      g.textAlign = 'right';
      g.fillText(trackName, w - 150, h / 2 + 4);
    });
  }

  function chevronTexture(dir) {
    return canvasTex(256, 128, function (g, w, h) {
      g.fillStyle = '#f1efe9'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#15171b'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
      g.strokeStyle = '#cf3a2c'; g.lineWidth = 22; g.lineJoin = 'miter'; g.lineCap = 'butt';
      for (var k = 0; k < 3; k++) {
        var cx = 52 + k * 66;
        g.beginPath();
        if (dir > 0) { g.moveTo(cx - 16, 24); g.lineTo(cx + 18, 64); g.lineTo(cx - 16, 104); }
        else { g.moveTo(cx + 16, 24); g.lineTo(cx - 18, 64); g.lineTo(cx + 16, 104); }
        g.stroke();
      }
    });
  }

  function windowTexture(palette, seed) {
    var rnd = rng(seed);
    return canvasTex(128, 256, function (g, w, h) {
      g.fillStyle = '#0a0e16'; g.fillRect(0, 0, w, h);
      var cols = 8, rows = 20, cw = w / cols, ch = h / rows;
      for (var y = 1; y < rows - 1; y++) for (var x = 0; x < cols; x++) {
        var r = rnd();
        if (r < 0.42) {
          g.fillStyle = palette[Math.floor(rnd() * palette.length)];
          g.globalAlpha = 0.55 + rnd() * 0.45;
        } else { g.fillStyle = '#10151f'; g.globalAlpha = 1; }
        g.fillRect(x * cw + 2, y * ch + 2, cw - 4, ch - 5);
      }
      g.globalAlpha = 1;
    });
  }

  function cityGroundTexture() {
    return canvasTex(512, 512, function (g, w, h) {
      g.fillStyle = '#0a0d14'; g.fillRect(0, 0, w, h);
      // block grid
      g.fillStyle = '#111622';
      for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
        g.fillRect(x * 64 + 10, y * 64 + 10, 44, 44);
      }
      // street lane dots
      g.fillStyle = 'rgba(190,170,110,.20)';
      for (var i = 0; i < 8; i++) for (var j = 0; j < 64; j += 16) {
        g.fillRect(j + 2, i * 64 + 3, 7, 1.5);
        g.fillRect(i * 64 + 3, j + 2, 1.5, 7);
      }
    });
  }

  function lightPoolTexture() {
    return canvasTex(128, 128, function (g, w, h) {
      var gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,214,150,0.9)');
      gr.addColorStop(0.35, 'rgba(255,196,120,0.36)');
      gr.addColorStop(1, 'rgba(255,180,100,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }

  /* ---------------- track sampling ---------------- */
  DR.sampleTrack = function (def) {
    var curve = new THREE.CatmullRomCurve3(def.pts.map(function (p) { return new THREE.Vector3(p[0], p[1], p[2]); }), true, 'centripetal');
    var N = 420;
    var raw = curve.getSpacedPoints(N);
    var P = [], i;
    for (i = 0; i < N; i++) P.push(raw[i].clone());
    var L = 0;
    for (i = 0; i < N; i++) L += P[i].distanceTo(P[(i + 1) % N]);
    var ds = L / N;
    var T = [], R = [], YAW = [], K = [];
    for (i = 0; i < N; i++) {
      var a = P[(i - 1 + N) % N], b = P[(i + 1) % N];
      var t = new THREE.Vector3().subVectors(b, a).normalize();
      T.push(t);
      YAW.push(Math.atan2(t.x, t.z));
    }
    for (i = 0; i < N; i++) {
      var y = YAW[i];
      R.push(new THREE.Vector3(-Math.cos(y), 0, Math.sin(y))); // right of travel
    }
    for (i = 0; i < N; i++) {
      var d = angDiff(YAW[(i + 1) % N], YAW[(i - 1 + N) % N]);
      K.push(-d / (2 * ds)); // positive = right-hand bend
    }
    // smooth curvature
    var K2 = [];
    for (i = 0; i < N; i++) K2.push((K[(i - 2 + N) % N] + K[(i - 1 + N) % N] * 2 + K[i] * 3 + K[(i + 1) % N] * 2 + K[(i + 2) % N]) / 9);
    K = K2;

    // rotate arrays so sample 0 is the straightest section (start/finish straight)
    var best = 0, bestScore = 1e9;
    for (i = 0; i < N; i++) {
      var sc = 0;
      for (var j = -14; j <= 14; j++) sc += Math.abs(K[(i + j + N) % N]);
      if (sc < bestScore) { bestScore = sc; best = i; }
    }
    if (best > 0) {
      var rot = function (arr) { return arr.slice(best).concat(arr.slice(0, best)); };
      P = rot(P); T = rot(T); R = rot(R); YAW = rot(YAW); K = rot(K);
    }

    var bbox = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9, minY: 1e9, maxY: -1e9 };
    for (i = 0; i < N; i++) {
      bbox.minX = Math.min(bbox.minX, P[i].x); bbox.maxX = Math.max(bbox.maxX, P[i].x);
      bbox.minZ = Math.min(bbox.minZ, P[i].z); bbox.maxZ = Math.max(bbox.maxZ, P[i].z);
      bbox.minY = Math.min(bbox.minY, P[i].y); bbox.maxY = Math.max(bbox.maxY, P[i].y);
    }

    var S = { N: N, P: P, T: T, R: R, YAW: YAW, K: K, L: L, ds: ds, bbox: bbox, halfW: def.halfW };

    // locate (x,z) -> nearest sample info (with sub-sample interpolation)
    S.locate = function (x, z) {
      var bi = 0, bd = 1e18;
      for (var q = 0; q < N; q++) {
        var dx0 = P[q].x - x, dz0 = P[q].z - z, dd = dx0 * dx0 + dz0 * dz0;
        if (dd < bd) { bd = dd; bi = q; }
      }
      var p = P[bi], yaw = YAW[bi];
      var fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
      var dx = x - p.x, dz = z - p.z;
      var along = dx * fx + dz * fz;
      var lat = dx * rx + dz * rz;
      var t = T[bi];
      var hl = Math.sqrt(t.x * t.x + t.z * t.z) || 1;
      var y = p.y + along * (t.y / hl);
      // boundary limit: flush with the guardrail in bends (and on the city highway),
      // grass verge on the coast/canyon straights, road-edge pillars at the start gate
      var inCorner = Math.abs(K[bi]) > def.railK;
      var fullRail = def.id === 'city';
      var startZone = bi < 2 || bi > N - 3;
      var grass = !fullRail && !inCorner && !startZone;
      return { i: bi, lat: lat, along: along, y: y, yaw: yaw, d: Math.sqrt(bd), limit: def.halfW + (grass ? 1.6 : 0.18), corner: inCorner };
    };

    // continuous sample by normalized distance u in [0,1) — writes into out object
    S.pointAt = function (u, out) {
      u = u - Math.floor(u);
      var fi = u * N, i0 = Math.floor(fi) % N, i1 = (i0 + 1) % N, f = fi - Math.floor(fi);
      var a = P[i0], b = P[i1];
      out.x = a.x + (b.x - a.x) * f;
      out.y = a.y + (b.y - a.y) * f;
      out.z = a.z + (b.z - a.z) * f;
      out.yaw = YAW[i0] + angDiff(YAW[i1], YAW[i0]) * f;
      out.k = K[i0] + (K[i1] - K[i0]) * f;
      out.i = i0;
      return out;
    };
    S.curvAhead = function (u, span) {
      var n = Math.max(1, Math.round(span * N)), m = 0, i0 = Math.floor(((u % 1 + 1) % 1) * N);
      for (var q = 2; q <= n; q += 2) { var k = Math.abs(K[(i0 + q) % N]); if (k > m) m = k; }
      return m;
    };
    return S;
  };

  /* ---------------- mesh builders ---------------- */
  function weighted(curveList, output, curves) {
    // shoulder / curb color weighted blend helper
    return output;
  }

  function buildRibbonGeo(S, latA, latB, yA, yB, vScale, stripCount) {
    var N = S.N, pos = [], uv = [], idx = [], i, s;
    var latList = [latA, latB], yList = [yA, yB];
    for (i = 0; i <= N; i++) {
      var k = i % N, p = S.P[k], r = S.R[k];
      for (s = 0; s < 2; s++) {
        pos.push(p.x + r.x * latList[s], p.y + yList[s], p.z + r.z * latList[s]);
        uv.push(s, (i * S.ds) / vScale);
      }
    }
    for (i = 0; i < N; i++) {
      var a = i * 2, b = i * 2 + 1, c = (i + 1) * 2, d = (i + 1) * 2 + 1;
      idx.push(a, b, c, b, d, c);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function mergeStripPair(S, l0, l1, y0, y1) {
    var A = buildRibbonGeo(S, l0, l1, y0, y1, 8), B = buildRibbonGeo(S, -l0, -l1, y0, y1, 8);
    // B faces down because lateral direction flipped; fix winding by swapping triangles
    var bIdx = B.index.array;
    for (var i = 0; i < bIdx.length; i += 3) { var t = bIdx[i + 1]; bIdx[i + 1] = bIdx[i + 2]; bIdx[i + 2] = t; }
    B.computeVertexNormals();
    var g = DR.mergeGeometries([A, B]);
    return g;
  }

  function buildRoadMesh(S, halfW, tex, vScale) {
    var g = buildRibbonGeo(S, -halfW, halfW, 0, 0, vScale);
    var mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, metalness: 0.04, color: 0xffffff });
    var m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
  }

  function instancedFromList(geo, mat, mats, colors) {
    var im = new THREE.InstancedMesh(geo, mat, mats.length);
    for (var i = 0; i < mats.length; i++) {
      im.setMatrixAt(i, mats[i]);
      if (colors) im.setColorAt(i, colors[i]);
    }
    im.instanceMatrix.needsUpdate = true;
    if (colors && im.instanceColor) im.instanceColor.needsUpdate = true;
    return im;
  }

  function matFromBt(yaw, x, y, z, sx, sy, sz, tilt) {
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt || 0, yaw, 0));
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz));
  }

  /* ---------------- start gate, curbs, rails ---------------- */
  function buildRoadside(S, def, theme, group) {
    var N = S.N, ds = S.ds, halfW = def.halfW, i, k;
    // ---- curbs (instanced, red/white segments on corners) ----
    var cMat = [], cCol = [];
    var red = new THREE.Color(0xc93a2c), wht = new THREE.Color(0xe8e4da);
    for (i = 0; i < N; i++) {
      if (Math.abs(S.K[i]) > def.curbK) {
        var p = S.P[i], yaw = S.YAW[i];
        for (var s = -1; s <= 1; s += 2) {
          var lat = s * (halfW + 0.22);
          var cx = p.x + S.R[i].x * lat, cz = p.z + S.R[i].z * lat;
          cMat.push(matFromBt(yaw, cx, p.y - 0.03, cz, 1, 1, 1));
          cCol.push((i % 2 === 0) ? red : wht);
        }
      }
    }
    if (cMat.length) {
      var curbGeo = new THREE.BoxGeometry(0.86, 0.42, ds * 1.06);
      var curbMesh = instancedFromList(curbGeo, new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.02 }), cMat, cCol);
      curbMesh.receiveShadow = true;
      group.add(curbMesh);
    }
    // ---- guardrails: both sides through bends; the city highway is walled end to end ----
    var rMat = [], pMat = [];
    var fullRail = def.id === 'city';
    for (i = 0; i < N; i++) {
      k = S.K[i];
      if (fullRail || Math.abs(k) > def.railK) {
        var pp = S.P[i], yy = S.YAW[i];
        for (var rs = -1; rs <= 1; rs += 2) {
          var lat2 = rs * (halfW + 1.15);
          var rx = pp.x + S.R[i].x * lat2, rz = pp.z + S.R[i].z * lat2;
          rMat.push(matFromBt(yy, rx, pp.y + 0.60, rz, 1, 1, 1));
          if (i % 3 === 0) pMat.push(matFromBt(yy, rx, pp.y + 0.12, rz, 1, 1, 1));
        }
      }
    }
    if (rMat.length) {
      var railGeo = new THREE.BoxGeometry(0.09, 0.30, ds * 1.08);
      var railMat = new THREE.MeshStandardMaterial({ color: 0xc3c8cf, roughness: 0.42, metalness: 0.35 });
      var railMesh = instancedFromList(railGeo, railMat, rMat);
      railMesh.castShadow = false;
      group.add(railMesh);
      var postGeo = new THREE.BoxGeometry(0.11, 0.92, 0.11);
      var postMat = new THREE.MeshStandardMaterial({ color: 0x8d939c, roughness: 0.5, metalness: 0.3 });
      group.add(instancedFromList(postGeo, postMat, pMat));
    }
    // ---- white delineator posts marking the verge edge on straights ----
    var dMat = [];
    for (i = 0; i < N; i += 6) {
      if (fullRail || Math.abs(S.K[i]) > def.railK) continue;
      if (i < 3 || i > N - 4) continue;
      var dp = S.P[i];
      var dOff = -1.45 * (2.72 / 3.4);
      for (var ss = -1; ss <= 1; ss += 2) {
        var dl = ss * (halfW + 2.72);
        dMat.push(matFromBt(S.YAW[i], dp.x + S.R[i].x * dl, dp.y + dOff + 0.30, dp.z + S.R[i].z * dl, 1, 1, 1));
      }
    }
    if (dMat.length) {
      var dGeo = new THREE.BoxGeometry(0.12, 0.72, 0.12);
      group.add(instancedFromList(dGeo, new THREE.MeshStandardMaterial({ color: 0xe6e3db, roughness: 0.6 }), dMat));
    }
    // ---- chevron boards at the sharpest bends ----
    var chevL = chevronTexture(-1), chevR = chevronTexture(1);
    var matL = new THREE.MeshBasicMaterial({ map: chevL, side: THREE.DoubleSide });
    var matR = new THREE.MeshBasicMaterial({ map: chevR, side: THREE.DoubleSide });
    var signGeo = new THREE.PlaneGeometry(1.7, 0.85);
    var postM = new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.6 });
    var placed = [];
    for (i = 0; i < N; i++) {
      var kv = Math.abs(S.K[i]);
      if (kv > def.railK * 1.25) {
        var isPeak = true;
        for (var j = -16; j <= 16; j++) { if (j !== 0 && Math.abs(S.K[(i + j + N) % N]) > kv) { isPeak = false; break; } }
        if (!isPeak) continue;
        var near = false;
        for (var q = 0; q < placed.length; q++) if (Math.min(Math.abs(placed[q] - i), N - Math.abs(placed[q] - i)) < 22) { near = true; break; }
        if (near) continue;
        placed.push(i);
        var kp = S.K[i], sd = kp > 0 ? 1 : -1, sp = S.P[i];
        // approach side (a few samples before the apex), outside of the bend
        var ia = (i - 5 + N) % N, sp2 = S.P[ia];
        var lat3 = sd * (halfW + 2.2);
        var bx = sp2.x + S.R[ia].x * lat3, bz = sp2.z + S.R[ia].z * lat3;
        var board = new THREE.Mesh(signGeo, sd > 0 ? matR : matL);
        board.position.set(bx, sp2.y + 1.35, bz);
        board.lookAt(bx - Math.sin(S.YAW[ia]), sp2.y + 1.35, bz - Math.cos(S.YAW[ia]));
        group.add(board);
        var pst = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.08), postM);
        pst.position.set(bx, sp2.y + 0.55, bz);
        group.add(pst);
      }
    }
  }

  function buildStartGate(S, def, theme, group) {
    var halfW = def.halfW, p = S.P[0], yaw = S.YAW[0], r = S.R[0];
    var fx = Math.sin(yaw), fz = Math.cos(yaw);
    var gate = new THREE.Group();
    var pillarMat = new THREE.MeshStandardMaterial({ color: 0xdedbd3, roughness: 0.55, metalness: 0.15 });
    var darkMat = new THREE.MeshStandardMaterial({ color: 0x17191d, roughness: 0.6, metalness: 0.2 });
    var span = halfW + 1.35;
    for (var s = -1; s <= 1; s += 2) {
      var px = p.x + r.x * span * s, pz = p.z + r.z * span * s;
      var pil = new THREE.Mesh(new THREE.BoxGeometry(0.46, 6.2, 0.46), pillarMat);
      pil.position.set(px, p.y + 3.0, pz); pil.rotation.y = yaw; pil.castShadow = true;
      gate.add(pil);
      var base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.9), darkMat);
      base.position.set(px, p.y + 0.15, pz); base.rotation.y = yaw;
      gate.add(base);
    }
    var beam = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.7, 1.02, 0.5), darkMat);
    beam.position.set(p.x, p.y + 5.75, p.z); beam.rotation.y = yaw; beam.castShadow = true;
    gate.add(beam);
    var bTex = bannerTexture(def.name, def.ko);
    var bannerMat = new THREE.MeshBasicMaterial({ map: bTex });
    var bannerGeo = new THREE.PlaneGeometry(span * 2 - 0.4, 0.94);
    for (var side = 0; side < 2; side++) {
      var bn = new THREE.Mesh(bannerGeo, bannerMat);
      var off = side === 0 ? 0.27 : -0.27;
      bn.position.set(p.x + fx * off, p.y + 5.75, p.z + fz * off);
      bn.rotation.y = side === 0 ? yaw : yaw + Math.PI;
      gate.add(bn);
    }
    // checkered start line on the road
    var chTex = checkerTexture(16, 2);
    var lineMat = new THREE.MeshBasicMaterial({ map: chTex, transparent: false });
    var line = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, 1.9), lineMat);
    line.rotation.x = -Math.PI / 2; line.rotation.z = yaw + Math.PI / 2;
    // orient plane so its local X runs across the road; use quaternion instead for robustness
    line.rotation.set(-Math.PI / 2, 0, 0);
    line.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), yaw);
    line.position.set(p.x, p.y + 0.025, p.z);
    gate.add(line);
    group.add(gate);
  }

  function buildGrandstand(S, def, theme, group, side) {
    var p = S.P[(S.N - 12) % S.N], yaw = S.YAW[(S.N - 12) % S.N], r = S.R[(S.N - 12) % S.N];
    var lat = side * (def.halfW + 7.5);
    var cx = p.x + r.x * lat, cz = p.z + r.z * lat;
    var g = new THREE.Group();
    g.position.set(cx, p.y - 0.9, cz);
    g.rotation.y = yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2); // face the road
    var frameMat = new THREE.MeshStandardMaterial({ color: 0x2c3037, roughness: 0.7, metalness: 0.2 });
    var seatCols = [0xb8b2a4, 0x9a3b31, 0x33506e, 0xc79a3a, 0x4c6b4a];
    var seatMats = seatCols.map(function (c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 }); });
    // tiers (length along X 13, steps receding along Z)
    for (var t = 0; t < 4; t++) {
      var tier = new THREE.Mesh(new THREE.BoxGeometry(13, 0.42, 1.15), frameMat);
      tier.position.set(0, 0.2 + t * 0.48, -t * 1.1);
      tier.receiveShadow = true;
      g.add(tier);
      for (var q = 0; q < 11; q++) {
        if (Math.random() < 0.35) continue;
        var person = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.3), seatMats[Math.floor(Math.random() * seatMats.length)]);
        person.position.set(-5.6 + q * 1.12 + rand(-0.15, 0.15), 0.7 + t * 0.48, -t * 1.1 + rand(-0.1, 0.1));
        g.add(person);
      }
    }
    // roof
    var roof = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.16, 5.0), frameMat);
    roof.position.set(0, 5.0, -1.6); roof.rotation.x = -0.07; roof.castShadow = true;
    g.add(roof);
    for (var pp = 0; pp < 4; pp++) {
      var pl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.6, 0.16), frameMat);
      pl.position.set(-6.3 + pp * 4.2, 2.6, -3.6);
      g.add(pl);
    }
    group.add(g);
  }

  /* ---------------- trees / rocks / clouds (instanced) ---------------- */
  function pineGeo() {
    // trunk + 3 foliage tiers merged separately by material
    var trunk = [DR.cyl(0.16, 0.26, 1.7, 6, 0, 0.85, 0)];
    var fol = [
      DR.tf(new THREE.ConeGeometry(1.75, 2.2, 7), 0, 2.3, 0),
      DR.tf(new THREE.ConeGeometry(1.38, 2.0, 7), 0, 3.65, 0),
      DR.tf(new THREE.ConeGeometry(0.98, 1.7, 7), 0, 4.9, 0)
    ];
    return { trunk: DR.mergeGeometries(trunk), fol: DR.mergeGeometries(fol) };
  }
  function cypressGeo() {
    return {
      trunk: DR.mergeGeometries([DR.cyl(0.12, 0.2, 1.2, 6, 0, 0.6, 0)]),
      fol: DR.mergeGeometries([DR.tf(new THREE.SphereGeometry(0.95, 7, 6), 0, 4.4, 0, 0, 0, 0, 0.75, 4.2, 0.75)])
    };
  }
  function palmGeo() {
    var trunk = [], fol = [];
    for (var i = 0; i < 5; i++) trunk.push(DR.cyl(0.14, 0.19, 0.95, 6, 0.05 * i * i, 0.45 + i * 0.9, 0, 0, 0, 0.05 * i));
    var topX = 0.05 * 16, topY = 0.45 + 4 * 0.9 + 0.4;
    for (var k = 0; k < 7; k++) {
      var a = k / 7 * Math.PI * 2;
      var leaf = new THREE.BoxGeometry(0.34, 0.06, 2.5);
      DR.tf(leaf, topX + Math.sin(a) * 1.15, topY - 0.18, Math.cos(a) * 1.15, 0.42, a, 0);
      fol.push(leaf);
    }
    return { trunk: DR.mergeGeometries(trunk), fol: DR.mergeGeometries(fol) };
  }
  function autumnGeo() {
    var trunk = DR.mergeGeometries([DR.cyl(0.14, 0.24, 1.9, 6, 0, 0.95, 0)]);
    var fol = DR.mergeGeometries([
      DR.tf(new THREE.IcosahedronGeometry(1.55, 0), 0, 2.9, 0, 0, 0, 0, 1, 0.9, 1),
      DR.tf(new THREE.IcosahedronGeometry(1.1, 0), 0.85, 2.35, 0.35, 0.3, 0.2, 0, 1, 0.9, 1),
      DR.tf(new THREE.IcosahedronGeometry(0.95, 0), -0.75, 2.5, -0.4, 0.2, 0.6, 0.2, 1, 0.85, 1)
    ]);
    return { trunk: trunk, fol: fol };
  }
  function rockGeo() {
    var g = new THREE.DodecahedronGeometry(1.0, 0);
    // jitter vertices for a rougher rock
    var p = g.attributes.position;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var s = 0.82 + hash2(x * 3.1 + y * 5.3, z * 7.7) * 0.4;
      p.setXYZ(i, x * s, y * s * 0.8, z * s);
    }
    g.computeVertexNormals();
    return g;
  }
  function cloudGeo() {
    return DR.mergeGeometries([
      DR.tf(new THREE.IcosahedronGeometry(1, 1), 0, 0, 0, 0, 0, 0, 16, 4.2, 9),
      DR.tf(new THREE.IcosahedronGeometry(1, 1), 9, 1.0, 1, 0, 0.4, 0, 10, 4.6, 8),
      DR.tf(new THREE.IcosahedronGeometry(1, 1), -10, -0.4, -1, 0, -0.3, 0, 11, 3.4, 7.5)
    ]);
  }
  function coneTreeGeo(h, r) { return new THREE.ConeGeometry(r, h, 9); }

  function placeVegetation(S, def, theme, group, spec) {
    var rnd = rng(def.seed + 77);
    var byType = spec.types; // {pine:{count,weightFn}, ...}
    var bbox = S.bbox, cx = (bbox.minX + bbox.maxX) / 2, cz = (bbox.minZ + bbox.maxZ) / 2;
    var R = spec.radius || 290;
    var halfW = def.halfW;
    var list = []; // {type, x, y, z, s, rotY, color}
    var tries = 0, target = spec.total, maxTries = target * 22;
    while (list.length < target && tries < maxTries) {
      tries++;
      var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R;
      var x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      var n = nearestTrack(S, x, z);
      if (n.d < halfW + 9.5) continue;
      if (n.d > (spec.maxTrackDist || 120)) continue;
      var y = theme.terrainH(x, z, S, def);
      if (spec.minY != null && y < spec.minY) continue;
      if (spec.maxY != null && y > spec.maxY) continue;
      // slope check
      var y2 = theme.terrainH(x + 3, z, S, def), y3 = theme.terrainH(x, z + 3, S, def);
      var slope = Math.hypot(y2 - y, y3 - y) / 3;
      if (slope > (spec.maxSlope || 0.75)) continue;
      var t = spec.pick(rnd, y, n.d);
      if (!t) continue;
      list.push({ type: t, x: x, y: y, z: z, s: (0.75 + rnd() * 0.75) * (spec.scaleMul || 1), rotY: rnd() * Math.PI * 2, color: spec.color ? spec.color(rnd, t) : null });
    }
    // group by type
    var types = {};
    for (var i = 0; i < list.length; i++) { (types[list[i].type] = types[list[i].type] || []).push(list[i]); }
    Object.keys(types).forEach(function (tp) {
      var arr = types[tp], geos = spec.geos[tp], matT = spec.trunkMat, matF = spec.folMat[tp];
      var trunks = [], fols = [], cols = [];
      for (var q = 0; q < arr.length; q++) {
        var e = arr[q];
        var m = new THREE.Matrix4().compose(new THREE.Vector3(e.x, e.y, e.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.rotY, 0)), new THREE.Vector3(e.s, e.s * (0.9 + hash2(e.x, e.z) * 0.3), e.s));
        trunks.push(m); fols.push(m);
        if (spec.color) cols.push(e.color || new THREE.Color(1, 1, 1));
      }
      if (trunks.length) {
        var tm = instancedFromList(geos.trunk, matT, trunks); tm.castShadow = false; group.add(tm);
        var fm = instancedFromList(geos.fol, matF, fols, spec.color ? cols : null);
        fm.castShadow = !!spec.folCastShadow; group.add(fm);
      }
    });
    return list.length;
  }

  function nearestTrack(S, x, z) {
    var bi = 0, bd = 1e18, P = S.P;
    for (var i = 0; i < S.N; i++) { var dx = P[i].x - x, dz = P[i].z - z; var d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
    return { d: Math.sqrt(bd), i: bi };
  }

  function addRocks(S, def, theme, group, count, minD, maxD, mat) {
    var rnd = rng(def.seed + 999);
    var bbox = S.bbox, cx = (bbox.minX + bbox.maxX) / 2, cz = (bbox.minZ + bbox.maxZ) / 2;
    var mats = [], cols = [], R = 250, halfW = def.halfW, tries = 0;
    while (mats.length < count && tries < count * 20) {
      tries++;
      var a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * R;
      var x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      var n = nearestTrack(S, x, z);
      if (n.d < halfW + minD || n.d > maxD) continue;
      var y = theme.terrainH(x, z, S, def);
      var sc = 0.5 + rnd() * rnd() * 2.6;
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + sc * 0.15, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(), rnd() * 6, rnd())), new THREE.Vector3(sc, sc * (0.6 + rnd() * 0.5), sc)));
      var shade = 0.82 + rnd() * 0.3;
      cols.push(new THREE.Color(shade, shade, shade));
    }
    var im = instancedFromList(rockGeo(), mat, mats, cols);
    im.castShadow = false; im.receiveShadow = true;
    group.add(im);
  }

  function addClouds(sceneGroup, bbox, color, seed) {
    var rnd = rng(seed || 5), mats = [];
    var cx = (bbox.minX + bbox.maxX) / 2, cz = (bbox.minZ + bbox.maxZ) / 2;
    for (var i = 0; i < 10; i++) {
      var a = rnd() * Math.PI * 2, rr = 330 + rnd() * 240;
      var sc = 0.9 + rnd() * 1.4;
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3(cx + Math.cos(a) * rr, 135 + rnd() * 80, cz + Math.sin(a) * rr), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, 0)), new THREE.Vector3(sc, sc, sc)));
    }
    var mat = new THREE.MeshBasicMaterial({ color: color, fog: false, transparent: true, opacity: 0.55 });
    var im = instancedFromList(cloudGeo(), mat, mats);
    sceneGroup.add(im);
  }

  /* ---------------- sky dome ---------------- */
  function buildSky(env) {
    var mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(env.skyTop) },
        horizonColor: { value: new THREE.Color(env.skyHorizon) },
        bottomColor: { value: new THREE.Color(env.skyBottom) },
        sunColor: { value: new THREE.Color(env.sunColor) },
        sunDir: { value: new THREE.Vector3().fromArray(env.sunDir).normalize() }
      },
      vertexShader: [
        'varying vec3 vDir;',
        'void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 bottomColor; uniform vec3 sunColor; uniform vec3 sunDir;',
        'varying vec3 vDir;',
        'void main(){',
        '  vec3 d = normalize(vDir);',
        '  float h = d.y;',
        '  vec3 col = mix(horizonColor, topColor, pow(clamp(h,0.0,1.0), 0.52));',
        '  col = mix(col, bottomColor, smoothstep(0.0,-0.22,h));',
        '  float sd = max(dot(d, normalize(sunDir)), 0.0);',
        '  col += sunColor * (pow(sd, 900.0)*3.0 + pow(sd, 26.0)*0.42 + pow(sd, 5.0)*0.14);',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 20), mat);
    mesh.frustumCulled = false; mesh.renderOrder = -10;
    return mesh;
  }

  function buildStars() {
    var g = new THREE.BufferGeometry(), n = 420, pos = new Float32Array(n * 3), rnd = rng(88);
    for (var i = 0; i < n; i++) {
      var a = rnd() * Math.PI * 2, e = Math.asin(0.08 + rnd() * 0.92), r = 980;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r; pos[i * 3 + 1] = Math.sin(e) * r; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var m = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false });
    var pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = -9;
    return pts;
  }

  /* ---------------- sea shader ---------------- */
  function buildSea(env, seaY) {
    var mat = new THREE.ShaderMaterial({
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(0x1b5670) },
        uShallow: { value: new THREE.Color(0x3c8fa0) },
        uSparkle: { value: new THREE.Color(0xffdca8) },
        uFog: { value: new THREE.Color(env.fogColor) },
        uFogNear: { value: env.fogNear }, uFogFar: { value: env.fogFar },
        uSunDir: { value: new THREE.Vector3().fromArray(env.sunDir).normalize() }
      },
      vertexShader: [
        'varying vec3 vW;',
        'void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSparkle; uniform vec3 uFog; uniform float uFogNear; uniform float uFogFar; uniform vec3 uSunDir;',
        'varying vec3 vW;',
        'void main(){',
        '  float w1 = sin(vW.x*0.13 + uTime*0.55) * 0.5 + sin(vW.z*0.11 - uTime*0.42) * 0.5;',
        '  float w2 = sin((vW.x + vW.z)*0.42 + uTime*1.15) * 0.5 + sin((vW.x - vW.z)*0.9 - uTime*1.6) * 0.3;',
        '  float sp = pow(max(0.0, w1*0.42 + w2*0.36 + 0.16), 7.0);',
        '  vec3 vd = normalize(vW - cameraPosition);',
        '  float sunStripe = pow(max(0.0, dot(normalize(vec2(vd.x, vd.z)), normalize(vec2(uSunDir.x, uSunDir.z)))), 6.0);',
        '  vec3 col = mix(uDeep, uShallow, clamp(0.42 + w1*0.22, 0.0, 1.0));',
        '  col += uSparkle * sp * 0.75;',
        '  col += uSparkle * sunStripe * (0.16 + sp*0.9);',
        '  float d = distance(vW, cameraPosition);',
        '  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, d));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600, 1, 1), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = seaY;
    mesh.frustumCulled = false;
    return mesh;
  }

  /* ---------------- terrain builders ---------------- */
  function makeTerrain(theme, S, def, seg, margin) {
    var bbox = S.bbox;
    var minX = bbox.minX - margin, maxX = bbox.maxX + margin, minZ = bbox.minZ - margin, maxZ = bbox.maxZ + margin;
    var geo = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, count = pos.count;
    var colors = new Float32Array(count * 3), col = new THREE.Color();
    var cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    for (var i = 0; i < count; i++) {
      var x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
      var h = theme.terrainH(x, z, S, def);
      pos.setXYZ(i, x, h, z);
      theme.terrainColor(col, x, z, h, S, def);
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
    }
    geo.deleteAttribute('uv');
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    var mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0.0, flatShading: true });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  /* coast theme */
  var coastTheme = {
    natural: function (x, z) {
      var n = fbm(x * 0.006 + 13.7, z * 0.006 + 4.2);
      var n2 = fbm(x * 0.021 - 3.1, z * 0.021 + 8.6);
      var h = n * 30 - 8 + n2 * 3.5;
      var rr = Math.hypot((x + 12) / 310, (z + 2) / 300);
      h -= smooth((rr - 0.66) / 0.30) * 22;
      return h;
    },
    terrainH: function (x, z, S, def) {
      var nat = this.natural(x, z);
      var n = nearestTrack(S, x, z), ry = S.P[n.i].y;
      var inner = def.halfW + 4.5;
      if (n.d <= inner) return ry - 1.38;
      var t = smooth((n.d - inner) / 30);
      var cap = ry + 5 + (n.d - inner) * 0.42;
      return lerp(ry - 1.38, Math.min(nat, cap), t);
    },
    terrainColor: function (out, x, z, h, S, def) {
      var n = fbm(x * 0.03 + 2.2, z * 0.03 + 9.1);
      var grass = new THREE.Color().setHSL(0.235 + n * 0.05, 0.42 + n * 0.12, 0.25 + n * 0.09);
      var dry = new THREE.Color().setHSL(0.135, 0.44, 0.36 + n * 0.06);
      var sand = new THREE.Color(0.80, 0.70, 0.51);
      var rock = new THREE.Color().setHSL(0.07, 0.16, 0.30 + n * 0.08);
      var c = grass.lerp(dry, smooth((h - 12) / 18));
      if (h < 2.2) c.lerp(sand, smooth((2.2 - h) / 2.6));
      if (h > 20) c.lerp(rock, smooth((h - 20) / 8) * 0.6);
      out.copy(c);
    }
  };

  /* canyon theme */
  var canyonTheme = {
    natural: function (x, z) { return fbm(x * 0.006 + 40.3, z * 0.006 + 9.7) * 9 - 3; },
    terrainH: function (x, z, S, def) {
      var nat = this.natural(x, z);
      var n = nearestTrack(S, x, z), ry = S.P[n.i].y;
      var inner = def.halfW + 4.5;
      if (n.d <= inner) return ry - 1.38;
      var d = n.d;
      var wallAmt = smooth((d - (def.halfW + 11)) / 50);
      var wallNoise = fbm(x * 0.016 + 5.3, z * 0.016 - 7.9);
      var strata = Math.sin((d + wallNoise * 14) * 0.42) * 2.2;
      var wall = wallAmt * (20 + wallNoise * 34 + strata + fbm(x * 0.05 + 1.3, z * 0.05 + 2.7) * 7);
      var target = nat + wall;
      var cap = ry + 3.5 + (d - inner) * 0.62;
      target = Math.min(target, cap);
      var t = smooth((d - inner) / 24);
      return lerp(ry - 1.38, target, t);
    },
    terrainColor: function (out, x, z, h, S, def) {
      var n = fbm(x * 0.035 + 7.7, z * 0.035 + 1.2);
      var n2 = fbm(x * 0.011 - 2.4, z * 0.011 + 6.6);
      var floor = new THREE.Color().setHSL(0.105 + n * 0.03, 0.55, 0.15 + n * 0.05);
      var grass = new THREE.Color().setHSL(0.155 + n2 * 0.05, 0.5, 0.17 + n2 * 0.06);
      var rock = new THREE.Color().setHSL(0.055 + n * 0.02, 0.42, 0.20 + n2 * 0.09);
      var rockDark = new THREE.Color().setHSL(0.045, 0.38, 0.12 + n * 0.04);
      var snow = new THREE.Color(0.94, 0.96, 0.99);
      var c = floor.clone().lerp(grass, smooth((n2 - 0.42) / 0.3));
      var rockAmt = smooth((h - 12) / 14) * 0.88 + smooth((n - 0.58) / 0.25) * smooth((h - 7) / 8) * 0.45;
      c.lerp(rock, clamp(rockAmt, 0, 1));
      c.lerp(rockDark, clamp(smooth((n - 0.5) / 0.25) * smooth((h - 12) / 18) * 0.6, 0, 1));
      c.lerp(snow, smooth((h - 43) / 9));
      out.copy(c);
    }
  };

  /* ================= MAIN TRACK BUILDER ================= */
  DR.buildTrack = function (def) {
    var t0 = performance.now();
    var S = DR.sampleTrack(def);
    var themeCfg = DR.THEMES[def.id];
    var env = themeCfg.env;
    var halfW = def.halfW;
    var group = new THREE.Group();
    var updaters = [];
    var disposables = [];

    // sky
    var sky = buildSky(env);
    group.add(sky);
    if (def.id === 'city') group.add(buildStars());

    // road
    var roadTex = roadTexture(themeCfg.asphalt);
    roadTex.wrapS = THREE.ClampToEdgeWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.anisotropy = DR.maxAniso || 4;
    roadTex.repeat.set(1, 1);
    var road = buildRoadMesh(S, halfW, roadTex, 9);
    group.add(road);

    // verge / shoulder ribbons
    var shoulderGeo = mergeStripPair(S, halfW, halfW + 3.4, 0, -1.45);
    var shoulderMat = new THREE.MeshStandardMaterial({ color: themeCfg.shoulder, roughness: 0.95, metalness: 0 });
    var shoulder = new THREE.Mesh(shoulderGeo, shoulderMat);
    shoulder.receiveShadow = true;
    group.add(shoulder);

    // roadside (curbs, rails, delineators, chevrons) + start gate
    buildRoadside(S, def, themeCfg, group);
    buildStartGate(S, def, themeCfg, group);

    // theme specifics
    if (def.id === 'coast') {
      var seaY = -3.2;
      var sea = buildSea(env, seaY);
      group.add(sea);
      updaters.push(function (t) { sea.material.uniforms.uTime.value = t; });
      var terr = makeTerrain(coastTheme, S, def, 82, 175);
      group.add(terr);

      buildGrandstand(S, def, themeCfg, group, -1);

      // vegetation: pines, cypresses, palms
      var pg = pineGeo(), cg = cypressGeo(), plg = palmGeo();
      var folMatPine = new THREE.MeshStandardMaterial({ color: 0x2d4a34, roughness: 0.9, flatShading: true });
      var folMatCyp = new THREE.MeshStandardMaterial({ color: 0x263f2c, roughness: 0.9, flatShading: true });
      var folMatPalm = new THREE.MeshStandardMaterial({ color: 0x4c6b39, roughness: 0.85, flatShading: true });
      var trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4433, roughness: 0.95 });
      placeVegetation(S, def, coastTheme, group, {
        total: 150, radius: 270, maxTrackDist: 120, minY: 0.4, maxSlope: 0.62,
        geos: { pine: pg, cyp: cg, palm: plg },
        trunkMat: trunkMat,
        folMat: { pine: folMatPine, cyp: folMatCyp, palm: folMatPalm },
        folCastShadow: false,
        pick: function (rnd, y, d) {
          if (y < 5 && rnd() < 0.5) return 'palm';
          if (rnd() < 0.35) return 'cyp';
          return 'pine';
        }
      });
      addRocks(S, def, coastTheme, group, 46, 8, 70, new THREE.MeshStandardMaterial({ color: 0x8d8375, roughness: 0.95, flatShading: true }));
      addClouds(group, S.bbox, 0xffd9c4, 21);

      // small coastal houses
      var houseBodies = [], houseRoofs = [], rnd = rng(def.seed + 5), hTries = 0;
      while (houseBodies.length < 16 && hTries < 500) {
        hTries++;
        var ha = rnd() * Math.PI * 2, hr = 80 + rnd() * 150;
        var hx = Math.cos(ha) * hr - 10, hz = Math.sin(ha) * hr;
        var nn = nearestTrack(S, hx, hz);
        if (nn.d < halfW + 14 || nn.d > 80) continue;
        var hy = coastTheme.terrainH(hx, hz, S, def);
        if (hy < 2.5 || hy > 16) continue;
        var hw = 4.5 + rnd() * 3.5, hh = 2.6 + rnd() * 1.4;
        houseBodies.push(new THREE.Matrix4().compose(new THREE.Vector3(hx, hy + hh / 2, hz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, 0)), new THREE.Vector3(hw, hh, hw * (0.8 + rnd() * 0.4))));
        houseRoofs.push(new THREE.Matrix4().compose(new THREE.Vector3(hx, hy + hh + 0.7, hz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, Math.PI / 4)), new THREE.Vector3(hw * 0.82, 1.35, hw * 0.82)));
      }
      if (houseBodies.length) {
        group.add(instancedFromList(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xe4ddd0, roughness: 0.85 }), houseBodies));
        group.add(instancedFromList(new THREE.ConeGeometry(0.9, 1.1, 4), new THREE.MeshStandardMaterial({ color: 0xb4563a, roughness: 0.85, flatShading: true }), houseRoofs));
      }
    } else if (def.id === 'city') {
      // ground
      var gTex = cityGroundTexture();
      gTex.wrapS = gTex.wrapT = THREE.RepeatWrapping; gTex.repeat.set(9, 9); gTex.anisotropy = DR.maxAniso || 4;
      var ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ map: gTex, roughness: 0.9, metalness: 0.05 }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = 0.0; ground.position.set(-10, 0, -15);
      group.add(ground);

      // deck underside + side skirts
      var deckGeo = mergeStripPair(S, halfW + 0.9, halfW + 0.55, -0.62, 0);
      var deckMat = new THREE.MeshStandardMaterial({ color: 0x3a404c, roughness: 0.8, metalness: 0.1 });
      var deck = new THREE.Mesh(deckGeo, deckMat); group.add(deck);
      var underMat = new THREE.MeshStandardMaterial({ color: 0x1c2029, roughness: 0.85 });
      // pillars + underside
      var pillarMats = [], underGeoPos = [], underIdx = [], und = [];
      for (var i = 0; i < S.N; i += 7) {
        var p = S.P[i], yTop = p.y - 0.7;
        pillarMats.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, yTop / 2, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, S.YAW[i], 0)), new THREE.Vector3(1.5, yTop, 1.5)));
      }
      group.add(instancedFromList(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x2c313c, roughness: 0.85 }), pillarMats));
      // underside ribbon (faces down)
      var ug = buildRibbonGeo(S, halfW + 0.55, -halfW - 0.55, -0.62, -0.62, 10);
      var undIdx = ug.index.array;
      for (var iu = 0; iu < undIdx.length; iu += 3) { var tmp = undIdx[iu + 1]; undIdx[iu + 1] = undIdx[iu + 2]; undIdx[iu + 2] = tmp; }
      ug.computeVertexNormals();
      var under = new THREE.Mesh(ug, underMat); group.add(under);

      // street lamps + light pools (instanced)
      var poleM = [], armM = [], headM = [], poolM = [];
      var lampTex = lightPoolTexture();
      var toggle = false;
      for (var li = 0; li < S.N; li += 5) {
        toggle = !toggle;
        var side = toggle ? 1 : -1;
        var lp = S.P[li], lyaw = S.YAW[li], lr = S.R[li];
        var llat = side * (halfW + 1.45);
        var lx = lp.x + lr.x * llat, lz = lp.z + lr.z * llat;
        poleM.push(matFromBt(lyaw, lx, lp.y + 2.2, lz, 1, 1, 1));
        // arm reaching over the road
        var armLat = side * (halfW + 0.1);
        armM.push(matFromBt(lyaw, lp.x + lr.x * armLat, lp.y + 4.35, lp.z + lr.z * armLat, 1, 1, 1));
        var headLat = side * (halfW - 0.7);
        headM.push(matFromBt(lyaw, lp.x + lr.x * headLat, lp.y + 4.22, lp.z + lr.z * headLat, 1, 1, 1));
        if (li % 10 === 0) {
          var pool = new THREE.Matrix4().compose(new THREE.Vector3(lp.x + lr.x * headLat * 0.4, lp.y + 0.06, lp.z + lr.z * headLat * 0.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1));
          poolM.push(pool);
        }
      }
      group.add(instancedFromList(new THREE.CylinderGeometry(0.075, 0.1, 4.5, 6), new THREE.MeshStandardMaterial({ color: 0x3a404b, roughness: 0.6, metalness: 0.4 }), poleM));
      group.add(instancedFromList(new THREE.BoxGeometry(1.7, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: 0x3a404b, roughness: 0.6, metalness: 0.4 }), armM));
      group.add(instancedFromList(new THREE.BoxGeometry(0.85, 0.1, 0.28), new THREE.MeshBasicMaterial({ color: 0xffe0ad }), headM));
      var poolMat = new THREE.MeshBasicMaterial({ map: lampTex, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      var pools = instancedFromList(new THREE.PlaneGeometry(11.5, 11.5), poolMat, poolM);
      pools.renderOrder = 1;
      group.add(pools);

      // buildings (2 window material variants)
      var winTexA = windowTexture(['#ffd89a', '#ffedc8', '#ffc36e', '#9fd8ff'], 11);
      var winTexB = windowTexture(['#9fd8ff', '#c8f0ff', '#ffe1a8', '#ff9ad0'], 22);
      var bMatsA = [], bMatsB = [], bColsA = [], bColsB = [];
      var rnd = rng(def.seed + 3);
      var gridStep = 27, bx, bz;
      for (bx = -260; bx <= 260; bx += gridStep) {
        for (bz = -260; bz <= 280; bz += gridStep) {
          var ox = bx + rnd() * 8, oz = bz + rnd() * 8;
          var nn = nearestTrack(S, ox, oz);
          if (nn.d < halfW + 13 || nn.d > 220) continue;
          if (rnd() < 0.12) continue;
          var hgt = 10 + rnd() * rnd() * 62 * (nn.d < 90 ? 1.15 : 0.8);
          var bw = 9 + rnd() * 8, bd = 9 + rnd() * 8;
          var mtx = new THREE.Matrix4().compose(new THREE.Vector3(ox, hgt / 2, oz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (rnd() < 0.5 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.2, 0)), new THREE.Vector3(bw, hgt, bd));
          var shade = 0.7 + rnd() * 0.5;
          if (rnd() < 0.5) { bMatsA.push(mtx); bColsA.push(new THREE.Color(shade, shade, shade * 1.05)); }
          else { bMatsB.push(mtx); bColsB.push(new THREE.Color(shade * 0.95, shade, shade * 1.08)); }
        }
      }
      function bMat(tex) {
        return new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.72, roughness: 0.82, metalness: 0.05, color: 0x8f98ad });
      }
      var bGeo = new THREE.BoxGeometry(1, 1, 1);
      if (bMatsA.length) group.add(instancedFromList(bGeo, bMat(winTexA), bMatsA, bColsA));
      if (bMatsB.length) group.add(instancedFromList(bGeo, bMat(winTexB), bMatsB, bColsB));

      // neon strips on some buildings near the track
      var stripMats = [], stripCols = [];
      var neonCols = [new THREE.Color(0xff4d86), new THREE.Color(0x38d6ff), new THREE.Color(0xffb347), new THREE.Color(0xb37bff)];
      var snd = rng(def.seed + 404);
      for (var si = 0; si < 26; si++) {
        var ang = snd() * Math.PI * 2, rr = 40 + snd() * 150;
        var sx = Math.cos(ang) * rr - 10, sz = Math.sin(ang) * rr;
        var sn = nearestTrack(S, sx, sz);
        if (sn.d < halfW + 16) continue;
        var sh = 14 + snd() * 40;
        stripMats.push(new THREE.Matrix4().compose(new THREE.Vector3(sx, sh, sz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(-sx + 0, -sz + 0), 0)), new THREE.Vector3(0.5 + snd() * 0.4, 4 + snd() * 10, 0.5)));
        stripCols.push(neonCols[Math.floor(snd() * neonCols.length)]);
      }
      if (stripMats.length) {
        var sm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), stripMats.length);
        for (var sq = 0; sq < stripMats.length; sq++) { sm.setMatrixAt(sq, stripMats[sq]); sm.setColorAt(sq, stripCols[sq]); }
        sm.instanceMatrix.needsUpdate = true; sm.instanceColor.needsUpdate = true;
        group.add(sm);
      }
    } else if (def.id === 'canyon') {
      var terr2 = makeTerrain(canyonTheme, S, def, 84, 165);
      group.add(terr2);

      // distant snow peaks
      var peakMats = [], snowMats = [], rndp = rng(def.seed + 61);
      var cx0 = (S.bbox.minX + S.bbox.maxX) / 2, cz0 = (S.bbox.minZ + S.bbox.maxZ) / 2;
      for (var pi = 0; pi < 11; pi++) {
        var pa = pi / 11 * Math.PI * 2 + rndp() * 0.3, pr = 380 + rndp() * 140;
        var px = cx0 + Math.cos(pa) * pr, pz = cz0 + Math.sin(pa) * pr;
        var ph = 120 + rndp() * 110, pw = 70 + rndp() * 60;
        peakMats.push(new THREE.Matrix4().compose(new THREE.Vector3(px, ph / 2 - 6, pz), new THREE.Quaternion(), new THREE.Vector3(pw, ph, pw)));
        snowMats.push(new THREE.Matrix4().compose(new THREE.Vector3(px, ph * 0.74 - 6, pz), new THREE.Quaternion(), new THREE.Vector3(pw * 0.52, ph * 0.5, pw * 0.52)));
      }
      group.add(instancedFromList(new THREE.ConeGeometry(0.62, 1, 7), new THREE.MeshStandardMaterial({ color: 0x6f8198, roughness: 0.95, flatShading: true }), peakMats));
      group.add(instancedFromList(new THREE.ConeGeometry(0.62, 1, 7), new THREE.MeshStandardMaterial({ color: 0xeef2f6, roughness: 0.9, flatShading: true }), snowMats));

      // autumn forest
      var ag = autumnGeo(), pg2 = pineGeo();
      var folMatAutumn = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, flatShading: true });
      var folMatPine2 = new THREE.MeshStandardMaterial({ color: 0x2f4a33, roughness: 0.9, flatShading: true });
      var trunkMat2 = new THREE.MeshStandardMaterial({ color: 0x59422f, roughness: 0.95 });
      var autumnCols = [0xd9742b, 0xc2422a, 0xe3a72f, 0xf0c84b, 0xb3482c, 0xcf8b2c];
      placeVegetation(S, def, canyonTheme, group, {
        total: 420, radius: 230, maxTrackDist: 72, maxY: 50, maxSlope: 1.8, scaleMul: 1.25,
        geos: { autumn: ag, pine: pg2 },
        trunkMat: trunkMat2,
        folMat: { autumn: folMatAutumn, pine: folMatPine2 },
        folCastShadow: false,
        pick: function (rnd, y, d) { return rnd() < 0.36 ? 'pine' : 'autumn'; },
        color: function (rnd, tp) { return tp === 'autumn' ? new THREE.Color(autumnCols[Math.floor(rnd() * autumnCols.length)]).multiplyScalar(0.82 + rnd() * 0.3) : null; }
      });
      addRocks(S, def, canyonTheme, group, 70, 6, 55, new THREE.MeshStandardMaterial({ color: 0x7d6a58, roughness: 0.96, flatShading: true }));
      addClouds(group, S.bbox, 0xffffff, 33);
    }

    // dispose helper
    function dispose() {
      group.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          var ms = Array.isArray(o.material) ? o.material : [o.material];
          ms.forEach(function (m) { for (var k in m) { var v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose(); });
        }
      });
    }

    return {
      def: def, S: S, halfW: halfW, group: group, env: env, theme: themeCfg,
      buildMs: performance.now() - t0,
      update: function (time, camera) {
        sky.position.copy(camera.position);
        for (var i = 0; i < updaters.length; i++) updaters[i](time, camera);
      },
      locate: S.locate, pointAt: S.pointAt, curvAhead: S.curvAhead,
      dispose: dispose
    };
  };

})();
