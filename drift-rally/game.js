/* Drift Rally 3D — game.js : renderer, arcade drift physics, AI rivals, camera, FX, WebAudio, UI */
(function () {
  'use strict';
  var DR = window.DR;
  var U = DR.util;
  var clamp = U.clamp, lerp = U.lerp, smooth = U.smooth, rand = U.rand, angDiff = U.angDiff;
  function damp(a, b, l, dt) { return a + (b - a) * (1 - Math.exp(-l * dt)); }
  var TAU = Math.PI * 2;
  var $ = function (id) { return document.getElementById(id); };

  /* ================= renderer / scene ================= */
  var canvas = $('gl');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance', stencil: false, alpha: false });
  } catch (err) {
    $('title').innerHTML = '<div style="padding:32px;font:16px/1.6 sans-serif;color:#f3f1ec">이 기기에서는 WebGL 3D를 켤 수 없어요.</div>';
    return;
  }
  var IS_MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
  var DPR_CAP = IS_MOBILE ? 1.6 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  DR.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.3, 2000);

  var hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.8);
  scene.add(hemi);
  var sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.castShadow = true;
  var shadowRes = IS_MOBILE ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowRes, shadowRes);
  sun.shadow.camera.left = -46; sun.shadow.camera.right = 46;
  sun.shadow.camera.top = 46; sun.shadow.camera.bottom = -46;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 300;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06;
  scene.add(sun); scene.add(sun.target);
  var fill = new THREE.DirectionalLight(0xbfd4ff, 0.4);
  scene.add(fill); scene.add(fill.target);
  var sunDir = new THREE.Vector3(0, 1, 0);

  function applyEnv(env) {
    scene.fog = new THREE.Fog(env.fogColor, env.fogNear, env.fogFar);
    hemi.color.setHex(env.hemiSky); hemi.groundColor.setHex(env.hemiGround); hemi.intensity = env.hemiInt;
    sun.color.setHex(env.sunLight); sun.intensity = env.sunInt;
    fill.color.setHex(env.fillColor || 0xbfd4ff); fill.intensity = env.fillInt != null ? env.fillInt : 0.4;
    sunDir.fromArray(env.sunDir).normalize();
    renderer.toneMappingExposure = env.exposure;
    renderer.setClearColor(env.fogColor, 1);
  }

  /* ================= particle systems (GPU points, CPU pooled) ================= */
  function radialTex(size, stops) {
    return DR.canvasTex(size, size, function (g, w, h) {
      var gr = g.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
      for (var i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, false);
  }
  var smokeTex = radialTex(64, [[0, 'rgba(255,255,255,0.95)'], [0.45, 'rgba(255,255,255,0.42)'], [1, 'rgba(255,255,255,0)']]);
  var sparkTex = radialTex(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.85)'], [0.6, 'rgba(255,255,255,0.2)'], [1, 'rgba(255,255,255,0)']]);

  function makePointSystem(max, tex, additive) {
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(max * 3), col = new Float32Array(max * 3), size = new Float32Array(max), alpha = new Float32Array(max);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    var mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uH: { value: 600 } },
      vertexShader: [
        'attribute float aSize; attribute float aAlpha; attribute vec3 aColor;',
        'uniform float uH; varying float vA; varying vec3 vC;',
        'void main(){ vA = aAlpha; vC = aColor;',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_PointSize = aSize * (uH / max(0.4, -mv.z));',
        '  gl_Position = projectionMatrix * mv; }'
      ].join('\n'),
      fragmentShader: [
        'uniform sampler2D map; varying float vA; varying vec3 vC;',
        'void main(){ vec4 t = texture2D(map, gl_PointCoord); float a = t.a * vA;',
        '  if(a < 0.004) discard; gl_FragColor = vec4(vC, a); }'
      ].join('\n'),
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    var points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = additive ? 4 : 3;
    scene.add(points);
    var list = [], i;
    for (i = 0; i < max; i++) list.push({ alive: false });
    var cursor = 0;
    return {
      geo: geo, mat: mat, points: points, max: max,
      spawn: function (o) {
        var p = null, k;
        for (k = 0; k < max; k++) { cursor = (cursor + 1) % max; if (!list[cursor].alive) { p = list[cursor]; break; } }
        if (!p) p = list[cursor];
        p.alive = true; p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx; p.vy = o.vy; p.vz = o.vz;
        p.life = 0; p.max = o.life; p.s0 = o.size0; p.s1 = o.size1 == null ? o.size0 : o.size1;
        p.a0 = o.a0 == null ? 1 : o.a0; p.r = o.color[0]; p.g = o.color[1]; p.b = o.color[2];
        p.grav = o.grav || 0; p.drag = o.drag || 0;
      },
      update: function (dt) {
        for (var i = 0; i < max; i++) {
          var p = list[i];
          if (!p.alive) { alpha[i] = 0; size[i] = 0; continue; }
          p.life += dt;
          if (p.life >= p.max) { p.alive = false; alpha[i] = 0; size[i] = 0; continue; }
          if (p.drag) { var d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz *= d; }
          p.vy -= p.grav * dt;
          p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
          var t = p.life / p.max;
          pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
          col[i * 3] = p.r; col[i * 3 + 1] = p.g; col[i * 3 + 2] = p.b;
          size[i] = p.s0 + (p.s1 - p.s0) * t;
          alpha[i] = p.a0 * (1 - t * t * 0.6) * (t < 0.12 ? t / 0.12 : 1);
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aColor.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
        geo.attributes.aAlpha.needsUpdate = true;
      },
      clear: function () {
        for (var i = 0; i < max; i++) { list[i].alive = false; alpha[i] = 0; size[i] = 0; }
        geo.attributes.aAlpha.needsUpdate = true; geo.attributes.aSize.needsUpdate = true;
      }
    };
  }
  var smokeSys = makePointSystem(210, smokeTex, false);
  var sparkSys = makePointSystem(200, sparkTex, true);

  /* ================= skid marks (permanent ribbon decals) ================= */
  function makeSkids(maxSeg) {
    var vCount = maxSeg * 6;
    var pos = new Float32Array(vCount * 3), col = new Float32Array(vCount * 4);
    var geo = new THREE.BufferGeometry();
    var posAttr = new THREE.BufferAttribute(pos, 3), colAttr = new THREE.BufferAttribute(col, 4);
    posAttr.setUsage(THREE.DynamicDrawUsage); colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('color', colAttr);
    geo.setDrawRange(0, 0);
    var mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 2;
    scene.add(mesh);
    var head = 0, count = 0, dirty = false, rMin = 1e9, rMax = -1, wrapped = false;
    function add(ax, ay, az, bx, by, bz, half, c, alpha) {
      var dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      var nx = -dz * half, nz = dx * half;
      var slot = head; head = (head + 1) % maxSeg;
      if (count === maxSeg) wrapped = true; else count++;
      var o = slot * 18; // 6 verts * 3
      // A1, A2, B1, A2, B2, B1
      pos[o] = ax + nx; pos[o + 1] = ay; pos[o + 2] = az + nz;
      pos[o + 3] = ax - nx; pos[o + 4] = ay; pos[o + 5] = az - nz;
      pos[o + 6] = bx + nx; pos[o + 7] = by; pos[o + 8] = bz + nz;
      pos[o + 9] = ax - nx; pos[o + 10] = ay; pos[o + 11] = az - nz;
      pos[o + 12] = bx - nx; pos[o + 13] = by; pos[o + 14] = bz - nz;
      pos[o + 15] = bx + nx; pos[o + 16] = by; pos[o + 17] = bz + nz;
      var co = slot * 24, ci;
      for (ci = 0; ci < 6; ci++) {
        var q = co + ci * 4;
        col[q] = c[0]; col[q + 1] = c[1]; col[q + 2] = c[2]; col[q + 3] = alpha;
      }
      dirty = true;
      if (slot < rMin) rMin = slot; if (slot > rMax) rMax = slot;
      geo.setDrawRange(0, count * 6);
    }
    function flush() {
      if (!dirty) return;
      dirty = false;
      posAttr.needsUpdate = true; colAttr.needsUpdate = true;
      rMin = 1e9; rMax = -1; wrapped = false;
    }
    function reset() {
      head = 0; count = 0; dirty = false; rMin = 1e9; rMax = -1;
      geo.setDrawRange(0, 0);
    }
    return { add: add, flush: flush, reset: reset, mesh: mesh, count: function () { return count; } };
  }
  var skids = makeSkids(1500);

  /* ================= speed-line overlay (persistent outward streaks + edge glow) ================= */
  var fxCanvas = $('fx'), fxCtx = fxCanvas.getContext('2d');
  var fxActive = false, fxStreaks = [], fxWinds = [], fxLastKind = '';
  function fxRespawn(s, init) {
    s.a = Math.random() * TAU;
    s.r = init ? Math.random() : 0.48 + Math.random() * 0.10;
    s.v = 0.014 + Math.random() * 0.030;
    s.w = 0.8 + Math.random() * 1.9;
    s.len = 0.5 + Math.random() * 0.9;
    s.al = 0.35 + Math.random() * 0.65;
    return s;
  }
  function fxWindRespawn(s, init) {
    s.side = Math.random() < 0.5 ? -1 : 1;
    s.y = 0.12 + Math.random() * 0.76;
    s.p = init ? Math.random() * 0.55 : 0;
    s.v = 0.85 + Math.random() * 1.5;
    s.ln = 0.45 + Math.random() * 0.9;
    s.al = 0.4 + Math.random() * 0.6;
    return s;
  }
  function drawWinds(amt) {
    var w = fxCanvas.width, h = fxCanvas.height;
    var cx = w / 2, cy = h / 2;
    var target = Math.round(8 + amt * 22);
    while (fxWinds.length < target) fxWinds.push(fxWindRespawn({}, true));
    if (fxWinds.length > target) fxWinds.length = target;
    fxCtx.lineCap = 'round';
    for (var i = 0; i < fxWinds.length; i++) {
      var s = fxWinds[i];
      s.p += s.v * (0.006 + amt * 0.014);
      if (s.p > 1.02) fxWindRespawn(s, false);
      var ex = s.side < 0 ? -w * 0.04 : w * 1.04;
      var y0 = s.y * h;
      var dx = cx - ex, dy = (cy - y0) * 0.42;
      var len = Math.hypot(dx, dy) || 1; var ux = dx / len, uy = dy / len;
      var start = (0.02 + s.p * 0.52) * len;
      var l = (0.05 + s.ln * 0.11) * (0.5 + amt * 0.8) * len;
      var fade = Math.sin(clamp(s.p, 0, 1) * Math.PI);
      fxCtx.strokeStyle = 'rgba(150,232,255,' + (0.08 + 0.46 * s.al * amt * fade).toFixed(3) + ')';
      fxCtx.lineWidth = 1.1 + 1.7 * s.ln * amt;
      fxCtx.beginPath();
      fxCtx.moveTo(ex + ux * start, y0 + uy * start);
      fxCtx.lineTo(ex + ux * (start + l), y0 + uy * (start + l));
      fxCtx.stroke();
    }
  }
  function drawFx(kick, tint, windAmt) {
    var w = fxCanvas.width, h = fxCanvas.height;
    if (!w || !h) return;
    var total = clamp(kick || 0, 0, 1.35);
    var wind = clamp(windAmt || 0, 0, 1);
    if (total <= 0.03 && wind <= 0.02) {
      if (fxActive) { fxCtx.clearRect(0, 0, w, h); fxActive = false; fxStreaks.length = 0; fxWinds.length = 0; }
      return;
    }
    fxActive = true;
    fxCtx.clearRect(0, 0, w, h);
    var cx = w / 2, cy = h / 2, R = Math.hypot(w, h) * 0.5;
    var col = tint || [255, 255, 255];
    if (total > 0.03) {
      var target = Math.round(16 + total * 72);
      while (fxStreaks.length < target) fxStreaks.push(fxRespawn({}, true));
      if (fxStreaks.length > target) fxStreaks.length = target;
      fxCtx.lineCap = 'round';
      for (var i = 0; i < fxStreaks.length; i++) {
        var s = fxStreaks[i];
        s.r += s.v * (0.35 + total * 1.2);
        if (s.r > 1.02) fxRespawn(s, true);
        var r0 = R * (0.46 + s.r * 0.58), r1 = r0 + R * (0.05 + 0.15 * s.len) * (0.3 + total * 0.95);
        fxCtx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.07 + 0.34 * s.al * total).toFixed(3) + ')';
        fxCtx.lineWidth = s.w * (0.7 + total * 0.6);
        var ca = Math.cos(s.a), sa = Math.sin(s.a);
        fxCtx.beginPath();
        fxCtx.moveTo(cx + ca * r0, cy + sa * r0);
        fxCtx.lineTo(cx + ca * r1, cy + sa * r1);
        fxCtx.stroke();
      }
      var g = fxCtx.createRadialGradient(cx, cy, R * 0.42, cx, cy, R);
      g.addColorStop(0, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0)');
      g.addColorStop(0.72, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.05 * total).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.22 * total).toFixed(3) + ')');
      fxCtx.fillStyle = g; fxCtx.fillRect(0, 0, w, h);
    } else { fxStreaks.length = 0; }
    if (wind > 0.02) drawWinds(wind); else fxWinds.length = 0;
  }
  function paintFx() {
    var speedNorm = clamp(Math.abs(P.vf) / MAX_SPEED, 0, 1.25);
    var kick = P.boost > 0 ? clamp(P.boost / 0.25, 0, 1) * (0.66 + (P.boostPower || 1) * 0.17) : 0;
    var windAmt = (P.slipstream > 0 && P.boost <= 0) ? clamp(P.slipstream / 0.45, 0, 1) * 0.72 : 0;
    if (kick <= 0.03) {
      var hi = clamp((speedNorm - 0.80) / 0.2, 0, 1) * 0.30;
      var dr = P.drifting ? clamp((Math.abs(P.slip) - 0.16) * 1.4, 0, 0.5) * 0.36 : 0;
      kick = Math.max(hi, dr);
    }
    var tint = [255, 255, 255];
    if (P.boost > 0) tint = P.boostPower === 3 ? [255, 214, 120] : (P.boostPower === 2 ? [255, 168, 96] : [150, 208, 255]);
    else if (P.slipstream > 0) { tint = [120, 228, 255]; kick = Math.max(kick, 0.16 + windAmt * 0.22); }
    else if (P.drifting) tint = [255, 228, 196];
    drawFx(kick, tint, windAmt);
  }

  /* ================= WebAudio synth sound (engine / skid / turbo / curb / beeps) ================= */
  var Sound = (function () {
    var ctx = null, master = null, engine = null, skidN = null, windN = null, curbN = null, noiseBuf = null, muted = false;
    var played = { blip: 0, noise: 0, whoosh: 0, beep: 0, turbo: 0, drift: 0, split: 0, bank: 0, lost: 0, slip: 0, warn: 0 };
    function ensure() {
      if (ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try { ctx = new AC(); } catch (e) { ctx = null; return false; }
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55; master.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 1.4);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // engine: saw + square + sub triangle through lowpass, plus exhaust growl noise
      var g = ctx.createGain(); g.gain.value = 0;
      var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.Q.value = 0.8;
      var o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 52;
      var o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 26;
      var o3 = ctx.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 26;
      var g1 = ctx.createGain(); g1.gain.value = 0.55; var g2 = ctx.createGain(); g2.gain.value = 0.26; var g3 = ctx.createGain(); g3.gain.value = 0.50;
      o1.connect(g1); o2.connect(g2); o3.connect(g3); g1.connect(lp); g2.connect(lp); g3.connect(lp); lp.connect(g); g.connect(master);
      o1.start(); o2.start(); o3.start();
      var eg1 = ctx.createBufferSource(); eg1.buffer = noiseBuf; eg1.loop = true;
      var egf = ctx.createBiquadFilter(); egf.type = 'bandpass'; egf.frequency.value = 130; egf.Q.value = 1.1;
      var egg = ctx.createGain(); egg.gain.value = 0;
      eg1.connect(egf); egf.connect(egg); egg.connect(master); eg1.start();
      engine = { g: g, lp: lp, o1: o1, o2: o2, o3: o3, growl: egg, gf: egf };
      // skid: wide bandpass hiss + narrow squeal on top
      var s1 = ctx.createBufferSource(); s1.buffer = noiseBuf; s1.loop = true;
      var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.85;
      var sg = ctx.createGain(); sg.gain.value = 0;
      s1.connect(bp); bp.connect(sg); sg.connect(master); s1.start();
      var bp2 = ctx.createBiquadFilter(); bp2.type = 'bandpass'; bp2.frequency.value = 2500; bp2.Q.value = 7;
      var sg2 = ctx.createGain(); sg2.gain.value = 0;
      bp.connect(bp2); bp2.connect(sg2); sg2.connect(master);
      skidN = { g: sg, bp: bp, g2: sg2, bp2: bp2 };
      // wind noise
      var s2 = ctx.createBufferSource(); s2.buffer = noiseBuf; s2.loop = true;
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 800;
      var wg = ctx.createGain(); wg.gain.value = 0;
      s2.connect(hp); hp.connect(wg); wg.connect(master); s2.start();
      windN = { g: wg, hp: hp };
      // curb rumble: lowpassed noise
      var s3 = ctx.createBufferSource(); s3.buffer = noiseBuf; s3.loop = true;
      var clp = ctx.createBiquadFilter(); clp.type = 'lowpass'; clp.frequency.value = 170; clp.Q.value = 0.6;
      var cg = ctx.createGain(); cg.gain.value = 0;
      s3.connect(clp); clp.connect(cg); cg.connect(master); s3.start();
      curbN = { g: cg, lp: clp };
      return true;
    }
    function unlock() {
      if (!ensure()) return;
      if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().catch(function () { });
    }
    function setMuted(m) {
      muted = !!m;
      if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.025);
    }
    function blip(freq, dur, type, vol, slideTo, delay) {
      if (muted) return;
      if (!ensure()) return;
      played.blip++;
      var t = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator(); o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.04);
    }
    function noise(dur, vol, f0, f1, type, delay) {
      if (muted) return;
      if (!ensure()) return;
      played.noise++;
      var t = ctx.currentTime + (delay || 0);
      var src = ctx.createBufferSource(); src.buffer = noiseBuf;
      var f = ctx.createBiquadFilter(); f.type = type || 'lowpass';
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t); src.stop(t + dur + 0.05);
    }
    function whoosh(dur, vol, f0, fPeak, f1, q, delay) {
      if (muted) return;
      if (!ensure()) return;
      played.whoosh++;
      var t = ctx.currentTime + (delay || 0);
      var src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 0.9;
      f.frequency.setValueAtTime(Math.max(40, f0), t);
      f.frequency.exponentialRampToValueAtTime(Math.max(60, fPeak), t + dur * 0.32);
      f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t); src.stop(t + dur + 0.05);
    }
    return {
      unlock: unlock,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      state: function () { return { ctx: !!ctx, state: ctx ? ctx.state : 'none', muted: muted, master: master ? master.gain.value : 0, played: played }; },
      update: function (p) {
        if (!ctx || ctx.state !== 'running') return;
        var t = ctx.currentTime;
        var speedNorm = Math.min(1.25, Math.abs(p.vf) / 52);
        // 5-gear illusion: rpm sweeps up through each gear as speed climbs
        var gp = Math.min(0.999, speedNorm / 1.12) * 5, frac = gp - Math.floor(gp);
        var rpm = 0.20 + frac * 0.80 + (p.throttle ? 0.05 : 0);
        var boost = p.boost ? 1 : 0, bp = p.boostPower || 1;
        var f = 50 + rpm * 122 + boost * (22 + bp * 5);
        engine.o1.frequency.setTargetAtTime(f, t, 0.035);
        engine.o2.frequency.setTargetAtTime(f * 0.5, t, 0.035);
        engine.o3.frequency.setTargetAtTime(f * 0.5, t, 0.035);
        engine.lp.frequency.setTargetAtTime(320 + rpm * 1500 + (p.throttle ? 420 : 0) + boost * 520, t, 0.05);
        var eg = p.active ? (0.040 + (p.throttle ? 0.045 : 0) + rpm * 0.030 + boost * (0.022 + bp * 0.006)) : 0;
        engine.g.gain.setTargetAtTime(eg, t, 0.06);
        engine.growl.gain.setTargetAtTime(p.active ? (0.018 + (p.throttle ? 0.050 : 0) + speedNorm * 0.030) : 0, t, 0.07);
        engine.gf.frequency.setTargetAtTime(110 + rpm * 90, t, 0.08);
        var skid = clamp(p.skid || 0, 0, 1.4);
        skidN.g.gain.setTargetAtTime(p.active ? Math.min(0.20, skid * 0.24) : 0, t, 0.045);
        skidN.bp.frequency.setTargetAtTime(950 + speedNorm * 1000, t, 0.1);
        skidN.g2.gain.setTargetAtTime(p.active ? Math.max(0, Math.min(0.09, (skid - 0.35) * 0.12)) : 0, t, 0.05);
        skidN.bp2.frequency.setTargetAtTime(2100 + speedNorm * 1100, t, 0.1);
        windN.g.gain.setTargetAtTime(p.active ? Math.min(0.16, speedNorm * speedNorm * 0.05 + boost * (0.06 + bp * 0.012) + (p.slip ? 0.055 : 0)) : 0, t, 0.1);
        var curb = clamp(p.curb || 0, 0, 1);
        curbN.g.gain.setTargetAtTime(p.active ? Math.min(0.26, curb * (0.10 + speedNorm * 0.20)) : 0, t, 0.03);
        curbN.lp.frequency.setTargetAtTime(130 + speedNorm * 90, t, 0.05);
      },
      beep: function (go) {
        played.beep++;
        if (go) { blip(1175, 0.5, 'square', 0.11); blip(1760, 0.45, 'triangle', 0.06, null, 0.02); }
        else blip(587, 0.16, 'square', 0.09);
      },
      turbo: function (tier) {
        played.turbo++;
        whoosh(0.5, 0.32 + tier * 0.04, 420, 3400 + tier * 500, 260, 1.1);
        blip(190 + tier * 32, 0.3, 'sawtooth', 0.11, 55);
        blip(70, 0.34, 'sine', 0.24, 38);
        if (tier >= 2) whoosh(0.34, 0.15, 2400, 4200, 900, 2.2, 0.04);
        if (tier >= 3) blip(1320, 0.22, 'triangle', 0.06, 1980, 0.03);
      },
      driftStart: function () { played.drift++; noise(0.14, 0.09, 2400, 1100, 'bandpass'); },
      bank: function (mult) {
        played.bank++;
        var notes = mult >= 2.5 ? [784, 988, 1175, 1568] : mult >= 2 ? [740, 932, 1109, 1480] : mult >= 1.5 ? [698, 880, 1047, 1397] : [659, 831, 988, 1319];
        var vol = 0.06 + Math.min(0.05, (mult - 1) * 0.035);
        for (var i = 0; i < notes.length; i++) blip(notes[i], 0.17, 'triangle', vol, null, i * 0.055);
        if (mult >= 2) blip(notes[3] * 2, 0.14, 'sine', 0.035, null, 0.22);
      },
      chainLost: function () {
        played.lost++;
        blip(380, 0.18, 'sawtooth', 0.07, 190);
        blip(190, 0.24, 'triangle', 0.06, 110, 0.09);
      },
      slipstream: function () {
        played.slip++;
        whoosh(0.75, 0.26, 260, 2400, 700, 1.5);
        blip(880, 0.2, 'triangle', 0.04, 1320);
        blip(1320, 0.16, 'sine', 0.045, 1760, 0.04);
      },
      warn: function () {
        played.warn++;
        blip(880, 0.07, 'triangle', 0.05);
        blip(1100, 0.07, 'triangle', 0.045, null, 0.07);
      },
      split: function (isBest, fast) {
        played.split++;
        if (isBest) { blip(880, 0.1, 'triangle', 0.08); blip(1320, 0.16, 'triangle', 0.08, null, 0.09); blip(1760, 0.2, 'triangle', 0.06, null, 0.18); }
        else if (fast) blip(990, 0.1, 'triangle', 0.07);
        else blip(440, 0.14, 'triangle', 0.07);
      },
      collide: function () { noise(0.16, 0.32, 520, 110, 'lowpass'); blip(92, 0.16, 'sine', 0.22, 42); },
      tierUp: function (n) { blip(520 + n * 190, 0.09, 'triangle', 0.07); },
      lap: function () { blip(880, 0.1, 'triangle', 0.08); blip(1320, 0.16, 'triangle', 0.07, null, 0.09); },
      wrongWay: function () { blip(330, 0.12, 'square', 0.06); blip(330, 0.12, 'square', 0.06, null, 0.18); },
      finish: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { blip(f, 0.22, 'triangle', 0.09, null, i * 0.11); }); noise(0.6, 0.08, 4000, 1200, 'highpass', 0.05); },
      click: function () { blip(720, 0.05, 'triangle', 0.06); }
    };
  })();
  /* ================= prefs & saves ================= */
  var prefs = { track: 0, car: 0, muted: false };
  try {
    var pt = parseInt(localStorage.getItem('dr.track'), 10); if (pt >= 0 && pt < DR.TRACKS.length) prefs.track = pt;
    var pc = parseInt(localStorage.getItem('dr.car'), 10); if (pc >= 0 && pc < DR.CARS.length) prefs.car = pc;
    prefs.muted = localStorage.getItem('dr.muted') === '1';
  } catch (e) { }
  /* ---- Day 8: per-circuit medal targets (total race time, seconds) ---- */
  var MEDALS = {
    coast: { gold: 66.0, silver: 71.0, bronze: 78.0 },
    city: { gold: 78.5, silver: 84.0, bronze: 92.0 },
    canyon: { gold: 88.0, silver: 94.0, bronze: 103.0 }
  };
  var SHARP_K = 0.026;
  function bestRaceOf(trackId) {
    try {
      var v = localStorage.getItem('dr.bestRace.' + trackId);
      if (v != null) { var n = parseFloat(v); if (isFinite(n)) return n; }
      var lv = localStorage.getItem('dr.best.' + trackId);
      if (lv == null) return null; var ln = parseFloat(lv); return isFinite(ln) ? ln : null;
    } catch (e) { return null; }
  }
  function medalOf(trackId) {
    try { var v = localStorage.getItem('dr.medal.' + trackId); return (v === 'gold' || v === 'silver' || v === 'bronze') ? v : null; } catch (e) { return null; }
  }
  function medalRank(m) { return m === 'gold' ? 3 : m === 'silver' ? 2 : m === 'bronze' ? 1 : 0; }
  function medalForTime(trackId, t) {
    var m = MEDALS[trackId];
    if (!m || t == null || !isFinite(t)) return null;
    return t <= m.gold + 1e-9 ? 'gold' : t <= m.silver + 1e-9 ? 'silver' : t <= m.bronze + 1e-9 ? 'bronze' : null;
  }
  function bestOf(trackId) { return bestRaceOf(trackId); }
  function bestLapOf(trackId) {
    try { var v = localStorage.getItem('dr.bestLap.' + trackId); if (v == null) return null; var n = parseFloat(v); return isFinite(n) ? n : null; } catch (e) { return null; }
  }
  function saveBestLap(trackId, t) {
    try { localStorage.setItem('dr.bestLap.' + trackId, String(Math.round(t * 100) / 100)); } catch (e) { }
  }

  /* ================= UI refs ================= */
  var el = {
    title: $('title'), hud: $('hud'), touch: $('touch'), pause: $('pause'), result: $('result'),
    playBtn: $('playBtn'), muteBtn: $('muteBtn'), pauseMuteBtn: $('pauseMuteBtn'), bestLine: $('bestLine'), hintText: $('hintText'),
    lap: $('lap'), time: $('time'), bestHud: $('bestHud'), pos: $('pos'), speed: $('speed'), bestLap: $('bestLap'),
    dmFill: $('dmFill'), dmLabel: $('dmLabel'), countdown: $('countdown'), toast: $('toast'),
    wrongWay: $('wrongWay'), split: $('split'), splitLap: $('splitLap'), splitTime: $('splitTime'), splitDelta: $('splitDelta'),
    resPos: $('resPos'), resTime: $('resTime'), resNote: $('resNote'), resBestLap: $('resBestLap'), resBestTag: $('resBestTag'), resLaps: $('resLaps'), resTopSpeed: $('resTopSpeed'),
    retryBtn: $('retryBtn'), circuitBtn: $('circuitBtn'), menuBtn: $('menuBtn'), resumeBtn: $('resumeBtn'), restartBtn: $('restartBtn'), quitBtn: $('quitBtn'),
    btnLeft: $('btnLeft'), btnRight: $('btnRight'), btnBrake: $('btnBrake'), btnDrift: $('btnDrift'), btnBoost: $('btnBoost'),
    mini: $('mini'), score: $('score'), driftPop: $('driftPop'), cornerWarn: $('cornerWarn'), slipPill: $('slipPill'),
    resMedalChip: $('resMedalChip'), resGold: $('resGold'), resRaceBest: $('resRaceBest'), resScore: $('resScore')
  };
  var showTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0 || (window.matchMedia && matchMedia('(pointer: coarse)').matches);

  /* ================= game state ================= */
  var state = 'loading'; // title | countdown | race | finish | paused
  var pausedFrom = 'race';
  var track = null, trackIdx = -1;
  var playerCar = null, playerCarIdx = -1;
  var rivals = [];
  var LAPS = 3;
  var MAX_SPEED = 52, ENGINE_ACC = 30;
  var TIER_T = [0.85, 1.75, 2.75];
  var countdownT = 0, cdShown = 4, finishT = 0, dmFlash = 0, dmTier = 1;
  var autoDrive = false, sfxOn = false;
  var lapLog = [], sessionBestLap = null, bestLapBefore = null, splitTimer = 0, wwTimer = 0; var splitVisible = false;

  var P = {
    x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, vf: 0, vl: 0, yawRate: 0, steer: 0, steerVis: 0, slip: 0,
    drifting: false, driftDir: 0, charge: 0, tier: 0, boost: 0, boostMax: 1, boostPower: 0,
    lap: -1, idx: 0, lastIdx: 0, lat: 0, onRoad: true, kmh: 0,
    pitch: 0, roll: 0, wheelSpin: 0, rearSpin: 0, braking: false, wallCd: 0, bumpCd: 0, crashShake: 0,
    driftLock: 0, align: 0, driftSlip: 0,
    curb: 0, onCurb: false, wrongT: 0, wrong: false, topKmh: 0,
    raceTime: 0, lapStart: 0, finished: false, finishPos: 1, finalTime: 0, newBest: false, newBestLap: false, _pv: 0,
    slipstream: 0, backfireT: 0, runMedal: null, bestMedal: null
  };
  /* Day 8 — drift chain score, slipstream draft, corner radar */
  var score = 0, chainPts = 0, chainMult = 1;
  var popMode = '', popHold = 0, popKey = '';
  var slipCharge = 0, slipTime = 0, slipCool = 0;
  var cornerT = 0, cornerDir = 0, cornerShownDir = 0;
  var input = { left: false, right: false, brake: false, drift: false, up: false };
  var demo = { dist: 0, speed: 22, lat: 0, drift: 0, roll: 0, wheelSpin: 0, spin: 0, x: 0, y: 0, z: 0, yaw: 0, prevInit: false };
  var skidStates = [{ ok: false, x: 0, z: 0, y: 0 }, { ok: false, x: 0, z: 0, y: 0 }, { ok: false, x: 0, z: 0, y: 0 }, { ok: false, x: 0, z: 0, y: 0 }];
  var smokeAcc = 0, sparkAcc = 0, dustAcc = 0, curbAcc = 0, demoSmokeAcc = 0, rivalSmokeCd = 0;
  var smokeCol = { coast: [0.95, 0.89, 0.83], city: [0.78, 0.84, 0.94], canyon: [0.96, 0.95, 0.93] };
  var dustCol = { coast: [0.84, 0.74, 0.56], city: [0.5, 0.54, 0.64], canyon: [0.74, 0.64, 0.48] };
  var tierCols = [[0.35, 0.74, 1.0], [1.0, 0.6, 0.24], [0.84, 0.6, 1.0]];
  var tierGold = [1.0, 0.83, 0.36];

  var _pt = { x: 0, y: 0, z: 0, yaw: 0, k: 0, i: 0 };
  var _grid = { x: 0, y: 0, z: 0, yaw: 0, i: 0 };
  var _v = new THREE.Vector3();

  /* ================= world / car loading ================= */
  function disposeObj(obj) {
    obj.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (m) { m.dispose(); });
      }
    });
  }
  function loadWorld(idx) {
    if (track && trackIdx === idx) return;
    if (track) { scene.remove(track.group); track.dispose(); track = null; }
    trackIdx = idx;
    track = DR.buildTrack(DR.TRACKS[idx]);
    scene.add(track.group);
    applyEnv(track.env);
    LAPS = track.def.laps;
    buildMinimap();
  }
  function loadPlayerCar(idx) {
    if (playerCar) { scene.remove(playerCar.root); disposeObj(playerCar.root); playerCar = null; }
    playerCarIdx = idx;
    playerCar = DR.buildCar(DR.CARS[idx]);
    scene.add(playerCar.root);
  }
  function buildRivals() {
    for (var i = 0; i < 3; i++) {
      var car = DR.buildCar(DR.RIVALS[i]);
      car.root.visible = false;
      scene.add(car.root);
      rivals.push({
        i: i, car: car, dist: 0, speed: 0, prog: -1, laneBase: 0, lat: 0, phase: i * 2.3, bumpLat: 0,
        x: 0, y: 0, z: 0, yaw: 0, drift: 0, roll: 0, wheelSpin: 0, finished: false,
        baseSpeed: [45.0, 43.6, 42.4][i]
      });
    }
  }

  function updatePicks() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-track]'), function (b) { b.classList.toggle('on', +b.getAttribute('data-track') === prefs.track); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-car]'), function (b) { b.classList.toggle('on', +b.getAttribute('data-car') === prefs.car); });
    el.muteBtn.textContent = prefs.muted ? 'SOUND OFF' : 'SOUND ON';
    if (el.pauseMuteBtn) el.pauseMuteBtn.textContent = prefs.muted ? 'SOUND OFF' : 'SOUND ON';
    updateTrackCards();
  }
  function updateTrackCards() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-track]'), function (b) {
      var i = +b.getAttribute('data-track');
      var def = DR.TRACKS[i]; if (!def) return;
      var m = medalOf(def.id);
      var chip = b.querySelector('.medal-chip');
      if (chip) { chip.className = 'medal-chip ' + (m || 'none'); chip.textContent = m ? m.toUpperCase() : 'NO MEDAL'; }
      var tg = MEDALS[def.id], gb = b.querySelector('.gold-chip b');
      if (gb && tg) gb.textContent = fmtTime(tg.gold);
    });
  }
  function updateBestLabel() {
    var b = track ? bestOf(track.def.id) : null;
    el.bestLine.innerHTML = 'BEST<b>' + (b != null ? fmtTime(b) : '—:——.——') + '</b>';
  }

  function switchTrack(idx) {
    if (idx === trackIdx && track) return;
    loadWorld(idx);
    if (state === 'title') {
      skids.reset(); smokeSys.clear(); sparkSys.clear(); skidStates.forEach(function (s) { s.ok = false; });
      initDemo();
      updateBestLabel();
    }
  }
  function switchCar(idx) {
    if (idx === playerCarIdx) return;
    loadPlayerCar(idx);
    if (state === 'title') initDemo();
  }

  /* ================= demo (title live 3D background) ================= */
  function initDemo() {
    if (!track || !playerCar) return;
    var S = track.S;
    demo.dist = S.L * 0.06;
    demo.speed = 24; demo.lat = 0; demo.drift = 0; demo.roll = 0; demo.wheelSpin = 0; demo.spin = 0;
    demo.prevYaw = null; demo.contYaw = 0;
    skidStates[2].ok = false; skidStates[3].ok = false;
    updateDemo(0, 0);
    // snap camera to orbit (behind the car)
    var baseAng = Math.PI;
    var cd = 9.6, ch = 2.7;
    camera.position.set(demo.x + Math.sin(baseAng) * cd, demo.y + ch, demo.z + Math.cos(baseAng) * cd);
    camera.lookAt(demo.x, demo.y + 0.9, demo.z);
    camState.fov = camera.aspect < 0.85 ? 54 : 46;
    camera.fov = camState.fov; camera.updateProjectionMatrix();
    camState.init = false;
  }

  function updateDemo(dt, time) {
    if (!track || !playerCar) return;
    var S = track.S, L = S.L;
    var u0 = ((demo.dist / L) % 1 + 1) % 1;
    var kA = S.curvAhead(u0, 0.055);
    var cornerV = Math.sqrt(40 / Math.max(0.004, kA));
    var target = Math.min(31, cornerV * 1.04);
    if (dt > 0) demo.speed = damp(demo.speed, target, target < demo.speed ? 2.2 : 1.3, dt);
    demo.dist += demo.speed * dt;
    var u = ((demo.dist / L) % 1 + 1) % 1;
    var pt = S.pointAt(u, _pt);
    var apex = clamp(pt.k * 78, -1, 1) * 2.2;
    var latT = clamp(apex + Math.sin(demo.dist * 0.03) * 0.9, -(track.halfW - 1.9), track.halfW - 1.9);
    if (dt > 0) demo.lat = damp(demo.lat, latT, 3, dt); else demo.lat = latT;
    var rx = -Math.cos(pt.yaw), rz = Math.sin(pt.yaw);
    demo.x = pt.x + rx * demo.lat; demo.z = pt.z + rz * demo.lat; demo.y = pt.y;
    var driftT = -clamp(pt.k * 36, -0.62, 0.62);
    if (dt > 0) demo.drift = damp(demo.drift, driftT, 4.5, dt); else demo.drift = driftT;
    demo.yaw = pt.yaw + demo.drift;
    // continuous (unwrapped) heading for smooth title orbit
    if (demo.prevYaw == null) { demo.prevYaw = pt.yaw; demo.contYaw = pt.yaw; }
    demo.contYaw += angDiff(pt.yaw, demo.prevYaw);
    demo.prevYaw = pt.yaw;

    var car = playerCar;
    car.root.position.set(demo.x, demo.y, demo.z);
    car.root.rotation.y = demo.yaw;
    demo.roll = damp(demo.roll, clamp(demo.drift * 0.16, -0.12, 0.12), 5, dt || 1);
    car.body.rotation.z = demo.roll; car.body.rotation.x = -0.012;
    car.body.position.y = 0;
    demo.wheelSpin += demo.speed * dt / car.dims.R;
    if (Math.abs(demo.drift) > 0.2) demo.spin += dt * 42;
    var steerVis = -Math.sign(demo.drift) * Math.min(0.42, Math.abs(demo.drift) * 0.85);
    for (var i = 0; i < 4; i++) {
      var wh = car.wheels[i];
      if (wh.steer.userData.front) wh.steer.rotation.y = steerVis;
      wh.spin.rotation.x = demo.wheelSpin + (i >= 2 ? demo.spin : 0);
    }
    car.setBrake(Math.abs(demo.drift) > 0.18 ? 2.0 : 0.9);
    car.setFlames(false, 1, time || 0);
    if (dt > 0) updateDemoFx(dt);
  }

  function updateDemoFx(dt) {
    var car = playerCar;
    var drifting = Math.abs(demo.drift) > 0.16 && demo.speed > 15;
    var co = Math.cos(demo.yaw), si = Math.sin(demo.yaw);
    var rz = car.dims.rearZ, wl = car.dims.wheelX;
    var rwl = { x: demo.x - wl * co + rz * si, z: demo.z + wl * si + rz * co };
    var rwr = { x: demo.x + wl * co + rz * si, z: demo.z - wl * si + rz * co };
    skidTrack(2, rwl.x, rwl.z, demo.y + 0.045, drifting, 0.17, 0.55);
    skidTrack(3, rwr.x, rwr.z, demo.y + 0.045, drifting, 0.17, 0.55);
    if (drifting) {
      demoSmokeAcc += dt * 34;
      var col = smokeCol[track.def.id] || smokeCol.coast;
      while (demoSmokeAcc >= 1) {
        demoSmokeAcc -= 1;
        var w = Math.random() < 0.5 ? rwl : rwr;
        smokeSys.spawn({
          x: w.x + rand(-0.2, 0.2), y: demo.y + 0.24, z: w.z + rand(-0.2, 0.2),
          vx: demo.speed * Math.sin(demo.yaw) * 0.06 + rand(-0.8, 0.8), vy: rand(0.8, 1.8), vz: demo.speed * Math.cos(demo.yaw) * 0.06 + rand(-0.8, 0.8),
          life: rand(0.6, 1.15), size0: rand(0.5, 0.85), size1: rand(2.0, 3.2), a0: 0.30, color: col, drag: 0.8
        });
        if (Math.random() < 0.55) {
          var tc = Math.random() < 0.5 ? tierCols[1] : tierGold;
          sparkSys.spawn({
            x: w.x, y: demo.y + 0.12, z: w.z,
            vx: -Math.sin(demo.yaw) * rand(2, 5) + rand(-2, 2), vy: rand(0.8, 2.8), vz: -Math.cos(demo.yaw) * rand(2, 5) + rand(-2, 2),
            life: rand(0.22, 0.45), size0: rand(0.10, 0.16), size1: 0.02, a0: 1, color: tc, grav: 11, drag: 1.2
          });
        }
      }
    } else demoSmokeAcc = 0;
  }

  /* ================= race setup ================= */
  function placeFromDist(dist, lat, out) {
    var S = track.S, L = S.L;
    var u = ((dist / L) % 1 + 1) % 1;
    var pt = S.pointAt(u, _pt);
    var rx = -Math.cos(pt.yaw), rz = Math.sin(pt.yaw);
    out.x = pt.x + rx * lat; out.y = pt.y; out.z = pt.z + rz * lat; out.yaw = pt.yaw; out.i = pt.i;
    return out;
  }

  function initRivals() {
    var gridDist = [-5.0, -9.8, -14.6];
    var lanes = [1.9, -1.9, 1.9];
    var g = { x: 0, y: 0, z: 0, yaw: 0, i: 0 };
    for (var i = 0; i < 3; i++) {
      var r = rivals[i];
      r.dist = gridDist[i]; r.speed = 0; r.laneBase = lanes[i]; r.lat = lanes[i]; r.phase = i * 2.3; r.bumpLat = 0;
      r.finished = false; r.prog = r.dist / track.S.L; r.drift = 0; r.roll = 0; r.wheelSpin = 0;
      placeFromDist(r.dist, r.lat, g);
      r.x = g.x; r.y = g.y; r.z = g.z; r.yaw = g.yaw;
      r.car.root.visible = true;
      r.car.root.position.set(r.x, r.y, r.z); r.car.root.rotation.y = r.yaw;
      r.car.body.rotation.set(0, 0, 0);
      r.car.setBrake(1.3); r.car.setFlames(false, 1, 0);
    }
  }

  function startRace() {
    if (!track || !playerCar) return;
    Sound.unlock();
    el.title.classList.add('hidden'); el.result.classList.add('hidden'); el.pause.classList.add('hidden');
    el.hud.classList.remove('hidden');
    el.touch.classList.toggle('hidden', !showTouch);
    skids.reset(); smokeSys.clear(); sparkSys.clear();
    skidStates.forEach(function (s) { s.ok = false; });
    smokeAcc = sparkAcc = dustAcc = curbAcc = demoSmokeAcc = 0;

    buildRivalGridStart();
    // player on the grid (back row)
    placeFromDist(-19.4, -1.9, _grid);
    P.x = _grid.x; P.y = _grid.y; P.z = _grid.z; P.yaw = _grid.yaw;
    P.vx = P.vz = P.vf = P.vl = 0; P.yawRate = 0; P.steer = 0; P.steerVis = 0; P.slip = 0;
    P.drifting = false; P.driftDir = 0; P.charge = 0; P.tier = 0; P.boost = 0; P.boostPower = 0; P.boostMax = 1;
    P.driftLock = 0; P.align = 0; P.driftSlip = 0;
    P.lap = -1; P.idx = _grid.i; P.lastIdx = _grid.i; P.lat = -1.9; P.onRoad = true;
    P.pitch = 0; P.roll = 0; P.wallCd = 0; P.bumpCd = 0; P.crashShake = 0;
    P.curb = 0; P.onCurb = false; P.wrongT = 0; P.wrong = false; P.topKmh = 0;
    P.raceTime = 0; P.lapStart = 0; P.finished = false; P.newBest = false; P.newBestLap = false; P.finalTime = 0; P._pv = 0;
    P.wheelSpin = 0; P.rearSpin = 0;
    lapLog = []; sessionBestLap = null; bestLapBefore = bestLapOf(track.def.id); splitVisible = false;
    clearTimeout(splitTimer); clearTimeout(wwTimer);
    el.split.classList.remove('show'); el.wrongWay.classList.remove('show');
    score = 0; chainPts = 0; chainMult = 1; slipCharge = 0; slipTime = 0; slipCool = 0; cornerT = 0; cornerDir = 0; cornerShownDir = 0;
    P.slipstream = 0; P.backfireT = 0; P.runMedal = null; P.bestMedal = null;
    hideDriftPop(); el.slipPill.classList.remove('show'); el.cornerWarn.classList.remove('show');
    lastHud.slip = false; lastHud.corner = false; lastHud.score = -1; lastHud.dpKey = '';
    camState.fovKick = 0; camState.shake = 0;
    playerCar.root.visible = true;
    playerCar.root.position.set(P.x, P.y, P.z); playerCar.root.rotation.y = P.yaw;
    playerCar.body.rotation.set(0, 0, 0); playerCar.body.position.y = 0;
    playerCar.setBrake(1.4); playerCar.setFlames(false, 1, 0);

    resetInputs();
    countdownT = 3.0; cdShown = 4; dmFlash = 0;
    state = 'countdown';
    snapCamera();
    lastHud.speed = -1; lastHud.lap = ''; lastHud.time = ''; lastHud.pos = ''; lastHud.best = ''; lastHud.dmColor = ''; lastHud.dmLabel = ''; lastHud.bestLap = ''; lastHud.wrong = null;
    el.countdown.classList.remove('show');
    el.toast.classList.remove('show');
    updateHud(0);
    Sound.click();
  }
  function buildRivalGridStart() { initRivals(); }

  function resetInputs() {
    input.left = input.right = input.brake = input.drift = input.up = false;
    [el.btnLeft, el.btnRight, el.btnBrake, el.btnDrift, el.btnBoost].forEach(function (b) { if (b) b.classList.remove('on'); });
  }

  function resetPlayer() {
    if (state !== 'race' || P.finished) return;
    var S = track.S, loc = S.locate(P.x, P.z), i = loc.i, p = S.P[i], yaw = S.YAW[i];
    P.x = p.x; P.y = p.y; P.z = p.z; P.yaw = yaw;
    P.vx = P.vz = P.vf = P.vl = 0; P.yawRate = 0; P.drifting = false; P.charge = 0; P.tier = 0; P.boost = 0; P.steer = 0;
    P.driftLock = 0; P.align = 0; P.driftSlip = 0;
    P.idx = i; P.lastIdx = i; P.lat = 0; P.crashShake = 0; P.slip = 0;
    chainPts = 0; chainMult = 1; slipCharge = 0; slipTime = 0; P.slipstream = 0; P.backfireT = 0; hideDriftPop();
    skidStates[0].ok = false; skidStates[1].ok = false;
    snapCamera();
    showToast('RESET', 1.0);
  }

  /* ================= player physics ================= */
  function tierOf(c) { return c >= TIER_T[2] ? 3 : c >= TIER_T[1] ? 2 : c >= TIER_T[0] ? 1 : 0; }

  function onTierUp(n) {
    Sound.tierUp(n);
    var col = n === 3 ? tierGold : tierCols[n - 1];
    spawnBurst(P.x, P.y + 0.2, P.z, 14 + n * 4, col, 5, 2.2);
  }

  function endDrift(noBoost) {
    var tier = P.tier;
    P.drifting = false; P.driftDir = 0;
    // counter-steer assist: after a drift the nose eases back along the travel direction
    P.align = 0.42;
    // a rail hit cancels the slide: brief lock so a held button doesn't instantly re-enter the opposite drift
    if (noBoost) P.driftLock = Math.max(P.driftLock, 0.32);
    if (!noBoost && tier >= 1 && state === 'race') {
      var dur = 0.44 + tier * 0.30;
      P.boost = Math.max(P.boost, dur); P.boostMax = dur; P.boostPower = tier;
      var fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
      var add = 5.0 + tier * 3.5;
      P.vx += fx * add; P.vz += fz * add;
      P.crashShake = Math.max(P.crashShake, 0.14 + tier * 0.06);
      camState.fovKick = Math.max(camState.fovKick, 5.5 + tier * 2.6);
      dmFlash = 0.55; dmTier = tier;
      spawnBoostBurst(tier);
      spawnBackfire(false);
      Sound.turbo(tier);
      showToast(tier === 3 ? 'ULTRA TURBO!' : tier === 2 ? 'SUPER TURBO!' : 'MINI TURBO!', 0.8);
    }
    if (state === 'race') settleChain(!noBoost);
    else { chainPts = 0; chainMult = 1; }
    P.charge = 0; P.tier = 0;
  }

  /* ---- Day 8: drift chain score ---- */
  function fmtInt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function setDriftPop(html, cls, hold) {
    popKey = cls + '|' + html;
    el.driftPop.className = 'drift-pop show ' + cls;
    el.driftPop.innerHTML = html;
    if (hold != null) { popMode = 'hold'; popHold = hold; } else popMode = 'live';
  }
  function hideDriftPop() {
    popKey = ''; popMode = ''; popHold = 0;
    el.driftPop.className = 'drift-pop';
  }
  function settleChain(clean) {
    if (chainPts > 0.5) {
      if (clean) {
        var gained = Math.round(chainPts * chainMult);
        score += gained;
        setDriftPop('<span class="dp-tag">BANK</span><span class="dp-pts">+' + fmtInt(gained) + '</span>', 'bank', 1.05);
        Sound.bank(chainMult);
      } else {
        setDriftPop('<span class="dp-tag">CHAIN LOST</span>', 'lost', 0.95);
        Sound.chainLost();
      }
    }
    chainPts = 0; chainMult = 1;
  }

  function fireBoost() {
    if (state !== 'race' || !P.drifting || P.tier < 1) return;
    endDrift();
    P.driftLock = 0.45;
  }

  function updatePlayer(dt, frozen, throttleOn) {
    var S = track.S, halfW = track.halfW;
    var allowDrive = state === 'race';
    var steerIn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    var driftIn = input.drift && allowDrive;
    if (autoDrive && state === 'race') { var a = autoInputs(); steerIn = a.steer; driftIn = a.drift; }
    P.steer = damp(P.steer, steerIn, 11, dt);
    var steer = P.steer;
    if (Math.abs(steer) < 0.05) steer = 0;

    if (P.wallCd > 0) P.wallCd -= dt;
    if (P.bumpCd > 0) P.bumpCd -= dt;

    var fwdSign = P.vf >= -0.5 ? 1 : -1;
    var speedNorm = clamp(Math.abs(P.vf) / MAX_SPEED, 0, 1.25);

    // start drifting
    if (P.driftLock > 0) P.driftLock -= dt;
    if (P.align > 0) P.align -= dt;
    if (driftIn && !P.drifting && !frozen && P.vf > 12 && steerIn !== 0 && P.driftLock <= 0) {
      P.drifting = true; P.driftDir = steerIn > 0 ? 1 : -1; P.charge = 0; P.tier = 0; P.align = 0;
      P.driftSlip = Math.min(0.16, Math.abs(P.slip));
      if (sfxOn) Sound.driftStart();
    }

    var throttle = (!frozen && throttleOn) ? 1 : 0;
    P.braking = !frozen && input.brake;
    var fx, fz, rx, rz, vf, vl;

    if (P.drifting) {
      // ---- arcade drift: the travel direction is what steers, the body holds an authored slip angle ----
      var sIn = steer * P.driftDir;
      var sMul = sIn >= 0 ? 1 + 0.80 * sIn : 1 + 0.72 * sIn;
      var sn = Math.min(1, speedNorm);
      // path yaw rate: neutral = steady sweep, steer in = tight, counter-steer = opens out to nearly straight
      var pathRate = -P.driftDir * (0.50 + 0.26 * sn) * sMul * (P.onRoad ? 1 : 0.72);
      // body slip angle: bigger when steering into the slide, almost zero when counter-steering
      var sT = (0.26 + 0.20 * clamp(sIn, -1, 1)) * (P.onRoad ? 1 : 0.8);
      P.driftSlip = damp(P.driftSlip, sT, 7, dt);

      var velYaw = Math.atan2(P.vx, P.vz);
      vf = Math.hypot(P.vx, P.vz); vl = 0;
      // engine / brake / boost / drag on travel speed
      if (throttle && !P.braking) vf += ENGINE_ACC * (P.onRoad ? 0.84 : 0.52) * dt;
      if (P.braking) vf -= 46 * dt;
      if (P.boost > 0 && !frozen) {
        vf += 20 * dt * 0.4;
        P.boost -= dt;
        if (P.boost < 0) P.boost = 0;
      }
      if (P.slipstream > 0 && !frozen) vf += 6 * dt;
      var drag = 0.14;
      if (!P.onRoad) drag += 0.42;
      if (!throttle && P.boost <= 0) drag += 0.22;
      vf -= vf * drag * dt;
      var cap = MAX_SPEED * (P.boost > 0 ? 1.24 : (P.slipstream > 0 ? 1.12 : 1)) * (P.onRoad ? 1 : 0.62);
      if (vf > cap) vf = damp(vf, cap, 3.5, dt);
      vf = clamp(vf, 0, cap * 1.06);
      if (!frozen) velYaw += pathRate * dt;
      // body heading = travel direction rotated by the slip angle (tail out)
      var newYaw = velYaw - P.driftDir * P.driftSlip;
      P.yawRate = frozen ? 0 : angDiff(newYaw, P.yaw) / Math.max(dt, 0.0001);
      P.yaw = newYaw;
      P.vx = Math.sin(velYaw) * vf; P.vz = Math.cos(velYaw) * vf;
      P.vf = vf; P.vl = 0; P.slip = -P.driftDir * P.driftSlip;
    } else {
      // ---- normal grip driving ----
      var turn = 2.45 * (1 - 0.56 * Math.min(1, speedNorm));
      var targetYaw = -steer * turn * fwdSign * (P.onRoad ? 1 : 0.8) * clamp(Math.abs(P.vf) / 3.5, 0, 1);
      P.yawRate = damp(P.yawRate, targetYaw, 11, dt);
      if (!frozen) {
        P.yaw += P.yawRate * dt;
        // counter-steer assist: after a drift, ease the nose back along the travel direction
        if (P.align > 0 && Math.abs(P.vf) > 4) {
          var vy = Math.atan2(P.vx, P.vz);
          P.yaw += angDiff(vy, P.yaw) * (1 - Math.exp(-8 * dt));
        }
      }

      fx = Math.sin(P.yaw); fz = Math.cos(P.yaw); rx = -Math.cos(P.yaw); rz = Math.sin(P.yaw);
      vf = P.vx * fx + P.vz * fz; vl = P.vx * rx + P.vz * rz;

      var offMul = P.onRoad ? 1 : 0.62;
      if (throttle && !P.braking) vf += ENGINE_ACC * offMul * dt;
      if (P.braking) {
        if (vf > 0.6) vf -= 46 * dt;
        else vf = Math.max(-14, vf - 16 * dt);
      }
      if (P.boost > 0 && !frozen) {
        vf += 20 * dt;
        P.boost -= dt;
        if (P.boost < 0) P.boost = 0;
      }
      if (P.slipstream > 0 && !frozen) vf += 14 * dt;
      var dragN = 0.13;
      if (!P.onRoad) dragN += 0.42;
      if (!throttle && P.boost <= 0) dragN += 0.22;
      vf -= vf * dragN * dt;
      var capN = MAX_SPEED * (P.boost > 0 ? 1.24 : (P.slipstream > 0 ? 1.13 : 1)) * (P.onRoad ? 1 : 0.62);
      if (vf > capN) vf = damp(vf, capN, 3.5, dt);
      vf = clamp(vf, -14, capN * 1.06);

      var grip = P.onRoad ? 9.5 : 5.0;
      if (P.braking) grip *= 0.72;
      // while the nose straightens after a drift, hold the travel line instead of snapping sideways
      if (P.align > 0) grip = Math.min(grip, 1.2);
      var sp0 = Math.hypot(vf, vl);
      vl *= Math.exp(-grip * dt);
      if (P.align > 0 && vf > 2) {
        var sp2 = Math.hypot(vf, vl);
        vf += (sp0 - sp2) * 0.85;
      }

      P.slip = Math.atan2(vl, Math.max(5, Math.abs(vf)));
      P.vf = vf; P.vl = vl;
      P.vx = fx * vf + rx * vl; P.vz = fz * vf + rz * vl;
    }

    // drift charge / end
    if (P.drifting) {
      if (frozen || !driftIn || P.vf < 9.5) {
        endDrift();
        // recompute velocity vectors after possible impulse
        fx = Math.sin(P.yaw); fz = Math.cos(P.yaw); rx = -Math.cos(P.yaw); rz = Math.sin(P.yaw);
        vf = P.vx * fx + P.vz * fz; vl = P.vx * rx + P.vz * rz;
        P.vf = vf; P.vl = vl; P.slip = Math.atan2(vl, Math.max(5, Math.abs(vf)));
      } else if (P.vf > 10 && Math.abs(P.slip) > 0.13 && P.onRoad) {
        var rate = (0.60 + Math.min(Math.abs(P.slip), 0.7) * 1.9) * clamp(P.vf / 34, 0.45, 1.25);
        P.charge = Math.min(3.15, P.charge + rate * dt);
        var nt = tierOf(P.charge);
        if (nt > P.tier) { P.tier = nt; onTierUp(nt); }
        if (state === 'race') {
          var mRate = (26 + Math.min(Math.abs(P.slip), 0.7) * 170) * clamp(P.vf / 32, 0.5, 1.35) * (1 + P.tier * 0.28);
          chainPts = Math.min(99999, chainPts + mRate * dt);
          chainMult = [1, 1.5, 2, 2.5][P.tier];
        }
      }
    }

    // integrate position
    if (!frozen) {
      var nx = P.x + P.vx * dt, nz = P.z + P.vz * dt;
      var loc = S.locate(nx, nz);
      if (Math.abs(loc.lat) > loc.limit) {
        var sgn = loc.lat > 0 ? 1 : -1;
        var over = Math.min(Math.abs(loc.lat) - loc.limit, 0.6);
        var rvx = -Math.cos(loc.yaw), rvz = Math.sin(loc.yaw);
        nx -= sgn * rvx * over; nz -= sgn * rvz * over;
        var vOut = (P.vx * rvx + P.vz * rvz) * sgn;
        if (vOut > 0) {
          // bounce: cancel the outward component and give back a light rebound
          P.vx -= rvx * sgn * vOut * 1.30; P.vz -= rvz * sgn * vOut * 1.30;
          // scraping along the rail only bleeds speed gradually (per second, not per frame)
          var scrape = Math.exp(-(0.32 + clamp(vOut * 0.07, 0, 1.5)) * dt);
          P.vx *= scrape; P.vz *= scrape;
          if (vOut > 3.0 && P.wallCd <= 0) {
            P.wallCd = 0.28;
            P.crashShake = Math.max(P.crashShake, Math.min(0.45, 0.12 + vOut * 0.018));
            // one-off thump for a real hit (a glancing brush loses almost nothing)
            var thump = clamp(1 - vOut * 0.011, 0.80, 0.97);
            P.vx *= thump; P.vz *= thump;
            if (P.drifting && vOut > 5.5) endDrift(true);
            spawnBurst(nx - sgn * rvx * 0.25, loc.y + 0.55, nz - sgn * rvz * 0.25, 10, [1.0, 0.74, 0.34], 5, 1.4);
            Sound.collide();
          }
        }
        P.yaw += angDiff(loc.yaw, P.yaw) * Math.min(1, 3.2 * dt) * (P.drifting ? 0.5 : 1);
      }
      P.x = nx; P.z = nz;

      // ground & surface
      var l2 = S.locate(P.x, P.z);
      P.idx = l2.i; P.lat = l2.lat;
      var wasRoad = P.onRoad;
      P.onRoad = Math.abs(l2.lat) <= halfW + 0.3;
      if (wasRoad !== P.onRoad) { P.crashShake = Math.max(P.crashShake, 0.05); }
      // curb contact (red/white corner curbs + verge lip): subtle rumble + scrub
      var curbK = track.def.curbK || 0.009;
      var aLat = Math.abs(l2.lat);
      var cornerCurb = Math.abs(S.K[l2.i]) > curbK && aLat > halfW - 0.36 && aLat <= halfW + 0.5;
      var vergeLip = !P.onRoad && aLat < halfW + 0.78;
      var onCurb = (cornerCurb || vergeLip) && Math.abs(P.vf) > 4;
      P.onCurb = onCurb;
      P.curb = damp(P.curb, onCurb ? clamp((aLat - (halfW - 0.36)) / 0.36, 0.4, 1) : 0, 20, dt);
      if (onCurb) { var scrubC = Math.exp(-0.16 * dt); P.vx *= scrubC; P.vz *= scrubC; }
      var gy = l2.y;
      if (!P.onRoad) gy -= 0.85 * smooth((Math.abs(l2.lat) - halfW) / 2.2);
      P.y = damp(P.y, gy, 16, dt);

      // lap line
      if (state === 'race') {
        var prev = P.lastIdx;
        if (prev > S.N * 0.72 && P.idx < S.N * 0.28) onLapCross();
        else if (prev < S.N * 0.28 && P.idx > S.N * 0.72) P.lap--;
      }
      P.lastIdx = P.idx;
    }
    P.kmh = Math.abs(P.vf) * 3.6;
    if (P.kmh > P.topKmh) P.topKmh = P.kmh;
    // wrong-way detection: travelling against the track direction
    if (state === 'race') {
      var spdW = Math.hypot(P.vx, P.vz);
      if (spdW > 5) {
        var vYaw = Math.atan2(P.vx, P.vz);
        var dW = Math.abs(angDiff(vYaw, S.YAW[P.idx]));
        if (dW > 1.8) P.wrongT = Math.min(2, P.wrongT + dt); else P.wrongT = Math.max(0, P.wrongT - dt * 3);
      } else P.wrongT = Math.max(0, P.wrongT - dt * 3);
    } else P.wrongT = Math.max(0, P.wrongT - dt * 3);
    P.wrong = P.wrongT > 0.42;
  }

  function progOfPlayer() { return P.lap + P.idx / track.S.N; }

  function showSplit(lapNo, lt, delta, isBest) {
    el.splitLap.textContent = 'LAP ' + lapNo + ' / ' + LAPS;
    el.splitTime.textContent = fmtTime(lt);
    if (isBest) { el.splitDelta.textContent = 'BEST LAP'; el.splitDelta.className = 'sp-delta best'; }
    else if (delta == null) { el.splitDelta.textContent = ''; el.splitDelta.className = 'sp-delta'; }
    else { el.splitDelta.textContent = (delta <= 0 ? '−' : '+') + Math.abs(delta).toFixed(2); el.splitDelta.className = 'sp-delta ' + (delta <= 0 ? 'fast' : 'slow'); }
    el.split.classList.remove('show'); void el.split.offsetWidth; el.split.classList.add('show');
    splitVisible = true;
    clearTimeout(splitTimer);
    splitTimer = setTimeout(function () { el.split.classList.remove('show'); splitVisible = false; }, 2300);
  }

  function onLapCross() {
    P.lap++;
    if (P.lap === 0) { P.lapStart = P.raceTime; return; }
    var lt = P.raceTime - P.lapStart; P.lapStart = P.raceTime;
    var tb = bestLapOf(track.def.id);
    var base = tb;
    if (sessionBestLap != null && (base == null || sessionBestLap < base)) base = sessionBestLap;
    var delta = base != null ? lt - base : null;
    var isBest = base == null || lt < base - 0.004;
    if (sessionBestLap == null || lt < sessionBestLap) sessionBestLap = lt;
    if (tb == null || lt < tb) saveBestLap(track.def.id, lt);
    lapLog.push({ t: lt, delta: delta, best: isBest });
    if (P.lap >= LAPS) { finishRace(); return; }
    if (P.lap >= 1) {
      showSplit(P.lap + 1, lt, delta, isBest);
      Sound.split(isBest, delta != null && delta <= 0);
    }
  }

  function finishRace() {
    if (state === 'finish') return;
    state = 'finish'; finishT = 0; P.finished = true;
    var tid = track.def.id;
    if (chainPts > 0.5) { score += Math.round(chainPts * chainMult); chainPts = 0; chainMult = 1; }
    var t = P.raceTime; P.finalTime = t;
    var myProg = progOfPlayer(), ahead = 0;
    for (var i = 0; i < 3; i++) { var r = rivals[i]; if (r.finished || r.prog > myProg) ahead++; }
    P.finishPos = ahead + 1;
    var prev = bestRaceOf(tid);
    P.newBest = (prev == null || t < prev);
    /* Day 8: best race & medal are persisted here only — never on load */
    var runMedal = medalForTime(tid, t);
    var prevMedal = medalOf(tid);
    var bestMedal = medalRank(runMedal) > medalRank(prevMedal) ? runMedal : prevMedal;
    P.runMedal = runMedal; P.bestMedal = bestMedal;
    if (P.newBest) {
      var tStr = String(Math.round(t * 100) / 100);
      try { localStorage.setItem('dr.best.' + tid, tStr); localStorage.setItem('dr.bestRace.' + tid, tStr); } catch (e) { }
    }
    if (bestMedal && bestMedal !== prevMedal) { try { localStorage.setItem('dr.medal.' + tid, bestMedal); } catch (e) { } }
    P.newBestLap = sessionBestLap != null && (bestLapBefore == null || sessionBestLap < bestLapBefore - 0.004);
    clearTimeout(wwTimer); el.wrongWay.classList.remove('show');
    clearTimeout(splitTimer); el.split.classList.remove('show'); splitVisible = false;
    el.slipPill.classList.remove('show'); el.cornerWarn.classList.remove('show');
    lastHud.slip = false; lastHud.corner = false; cornerT = 0; slipTime = 0; slipCharge = 0; P.slipstream = 0;
    popMode = ''; popHold = 0; hideDriftPop();
    Sound.finish();
    el.touch.classList.add('hidden');
    resetInputs();
  }

  /* ================= rivals AI ================= */
  function updateRivals(dt) {
    var S = track.S, L = S.L, halfW = track.halfW;
    rivalSmokeCd -= dt;
    for (var i = 0; i < 3; i++) {
      var r = rivals[i];
      if (state === 'countdown' || state === 'paused') {
        r.speed = 0;
        r.car.root.position.set(r.x, r.y, r.z); r.car.root.rotation.y = r.yaw;
        continue;
      }
      var u0 = ((r.dist / L) % 1 + 1) % 1;
      var kA = S.curvAhead(u0, 0.034);
      var cornerV = Math.sqrt(37 / Math.max(0.0035, kA));
      var target = Math.min(r.baseSpeed, cornerV);
      if (state === 'race') {
        var diff = progOfPlayer() - r.prog;
        if (diff > 0.045) target *= 1.11; else if (diff < -0.045) target *= 0.93;
        if (diff > 0.12) target *= 1.05; else if (diff < -0.12) target *= 0.90;
      }
      var acc = target > r.speed ? 9.5 : 17;
      r.speed += clamp(target - r.speed, -acc * dt, acc * dt);
      r.dist += r.speed * dt;
      r.prog = r.dist / L;
      if (!r.finished && r.prog >= LAPS) r.finished = true;
      var u = ((r.prog % 1) + 1) % 1;
      var pt = S.pointAt(u, _pt);
      var k = pt.k;
      var apex = clamp(k * 72, -1, 1) * 2.1;
      var weave = Math.sin(r.dist * 0.028 + r.phase) * 0.95;
      var latT = r.laneBase * 0.72 + weave + apex + r.bumpLat;
      latT = clamp(latT, -(halfW - 1.75), halfW - 1.75);
      r.lat = damp(r.lat, latT, 3.4, dt);
      r.bumpLat = damp(r.bumpLat, 0, 2.4, dt);
      var rx = -Math.cos(pt.yaw), rz = Math.sin(pt.yaw);
      r.x = pt.x + rx * r.lat; r.z = pt.z + rz * r.lat; r.y = pt.y;
      var driftT = -clamp(k * 25, -0.5, 0.5) * clamp(r.speed / 30, 0, 1);
      r.drift = damp(r.drift, driftT, 5, dt);
      r.yaw = pt.yaw + r.drift;

      var car = r.car;
      car.root.position.set(r.x, r.y, r.z); car.root.rotation.y = r.yaw;
      r.roll = damp(r.roll, clamp(r.drift * 0.15, -0.1, 0.1), 5, dt);
      car.body.rotation.z = r.roll;
      car.body.rotation.x = clamp((target - r.speed) * -0.008, -0.04, 0.05);
      r.wheelSpin += r.speed * dt / car.dims.R;
      for (var w = 0; w < 4; w++) {
        var wh = car.wheels[w];
        if (wh.steer.userData.front) wh.steer.rotation.y = -clamp(k * 36, -0.42, 0.42);
        wh.spin.rotation.x = r.wheelSpin;
      }
      var cornering = Math.abs(k) > 0.013 && r.speed > 20;
      car.setBrake(cornering ? 2.2 : 0.85);
      if (cornering && rivalSmokeCd <= 0 && state === 'race') {
        rivalSmokeCd = 0.07;
        var sc = smokeCol[track.def.id] || smokeCol.coast;
        smokeSys.spawn({
          x: r.x - Math.sin(r.yaw) * 1.4 + rand(-0.3, 0.3), y: r.y + 0.25, z: r.z - Math.cos(r.yaw) * 1.4 + rand(-0.3, 0.3),
          vx: r.speed * Math.sin(r.yaw) * 0.06 + rand(-0.6, 0.6), vy: rand(0.6, 1.4), vz: r.speed * Math.cos(r.yaw) * 0.06 + rand(-0.6, 0.6),
          life: rand(0.45, 0.8), size0: 0.4, size1: rand(1.4, 2.2), a0: 0.20, color: sc, drag: 0.8
        });
      }
    }
  }

  function collideCars(dt) {
    if (state !== 'race') return;
    for (var i = 0; i < 3; i++) {
      var r = rivals[i];
      var dx = P.x - r.x, dz = P.z - r.z, d2 = dx * dx + dz * dz, minD = 2.35;
      if (d2 < minD * minD && d2 > 0.0001) {
        var d = Math.sqrt(d2), nx = dx / d, nz = dz / d, push = minD - d;
        P.x += nx * push * 0.65; P.z += nz * push * 0.65;
        var rvx = r.speed * Math.sin(r.yaw), rvz = r.speed * Math.cos(r.yaw);
        var vrel = (P.vx - rvx) * nx + (P.vz - rvz) * nz;
        if (vrel < 0) {
          P.vx -= nx * vrel * 1.15; P.vz -= nz * vrel * 1.15;
          if (P.bumpCd <= 0) {
            P.bumpCd = 0.32;
            P.crashShake = Math.max(P.crashShake, 0.16);
            spawnBurst((P.x + r.x) / 2, P.y + 0.7, (P.z + r.z) / 2, 8, [1.0, 0.8, 0.45], 5, 1.6);
            Sound.collide();
          }
        }
        var rx = -Math.cos(r.yaw), rz = Math.sin(r.yaw);
        r.bumpLat = clamp(r.bumpLat - (nx * rx + nz * rz) * push * 1.1, -2.6, 2.6);
        r.speed *= 0.995;
      }
    }
    // light rival-vs-rival repulsion
    for (var a = 0; a < 3; a++) for (var b = a + 1; b < 3; b++) {
      var A = rivals[a], B = rivals[b];
      var ex = A.x - B.x, ez = A.z - B.z, e2 = ex * ex + ez * ez;
      if (e2 < 4.6 && e2 > 0.001) {
        var e = Math.sqrt(e2), pen = 2.15 - e;
        var ax = -Math.cos(A.yaw), az = Math.sin(A.yaw);
        var dot = (ex * ax + ez * az) / e;
        A.bumpLat = clamp(A.bumpLat + dot * pen * 0.5, -2.6, 2.6);
        B.bumpLat = clamp(B.bumpLat - dot * pen * 0.5, -2.6, 2.6);
      }
    }
  }

  function spawnBackfire(cyan) {
    var car = playerCar;
    if (!car || !track) return;
    var co = Math.cos(P.yaw), si = Math.sin(P.yaw), st = car.style;
    var exz = st.tailZ - 0.12, ey = st.exhaustY;
    var ex = [[-0.43, exz], [0.43, exz]];
    var cy = [0.52, 0.9, 1.0], am = [1.0, 0.76, 0.32];
    for (var e = 0; e < 2; e++) {
      var wx = P.x + ex[e][0] * co + ex[e][1] * si, wz = P.z - ex[e][0] * si + ex[e][1] * co, wy = P.y + ey;
      for (var i = 0; i < 14; i++) {
        var useCyan = cyan ? (i % 3 !== 0) : (i % 3 === 0);
        var cc = useCyan ? cy : am;
        var back = rand(5, 15), spread = rand(-2.2, 2.2);
        sparkSys.spawn({
          x: wx + rand(-0.08, 0.08), y: wy + rand(-0.05, 0.08), z: wz + rand(-0.08, 0.08),
          vx: -si * back + P.vx * 0.55 - co * spread,
          vy: rand(0.1, 1.6),
          vz: -co * back + P.vz * 0.55 + si * spread,
          life: rand(0.14, 0.34), size0: rand(0.20, 0.34), size1: 0.03, a0: 1, color: cc, grav: 2, drag: 2.0
        });
      }
      sparkSys.spawn({
        x: wx, y: wy, z: wz, vx: P.vx * 0.6, vy: 0.3, vz: P.vz * 0.6,
        life: 0.14, size0: 0.85, size1: 0.22, a0: 1, color: cyan ? cy : am, grav: 0, drag: 0.5
      });
    }
    P.backfireT = Math.max(P.backfireT || 0, 0.2);
  }

  /* ---- Day 8: rival slipstream drafting ---- */
  function triggerSlipstream() {
    camState.fovKick = Math.max(camState.fovKick, 3.6);
    P.crashShake = Math.max(P.crashShake, 0.03);
    spawnBackfire(true);
    Sound.slipstream();
  }
  function updateSlipstream(dt) {
    if (state !== 'race' || P.finished) { slipCharge = 0; slipTime = 0; P.slipstream = 0; return; }
    var fx = Math.sin(P.yaw), fz = Math.cos(P.yaw), rx = -Math.cos(P.yaw), rz = Math.sin(P.yaw);
    var inPocket = false, vf = Math.max(0, P.vf);
    if (vf > 20 && P.onRoad) {
      for (var i = 0; i < 3; i++) {
        var r = rivals[i];
        var dx = r.x - P.x, dz = r.z - P.z;
        var along = dx * fx + dz * fz;
        var lat = dx * rx + dz * rz;
        if (along > 2.0 && along < 12.5 && Math.abs(lat) < 2.6) { inPocket = true; break; }
      }
    }
    if (inPocket) slipCharge = Math.min(0.6, slipCharge + dt);
    else slipCharge = Math.max(0, slipCharge - dt * 1.4);
    if (slipCool > 0) slipCool -= dt;
    if (slipTime > 0) {
      slipTime -= dt;
      if (inPocket) slipTime = Math.max(slipTime, 0.55);
      if (slipTime <= 0) { slipTime = 0; slipCool = 0.5; slipCharge = Math.min(slipCharge, 0.28); }
    } else if (slipCharge >= 0.6 && slipCool <= 0) {
      slipTime = 0.95;
      triggerSlipstream();
    }
    P.slipstream = slipTime;
  }

  /* ---- Day 8: sharp-corner chevron warning ---- */
  function updateCornerWarn(dt) {
    var hitDir = 0;
    if (state === 'race' && track && P.vf > 22) {
      var S = track.S, N = S.N;
      var span = Math.max(0.018, (P.vf * 0.95) / S.L);
      var n = Math.max(4, Math.round(span * N));
      var mk = 0, m = 0;
      for (var q = 2; q <= n; q += 2) {
        var kk = S.K[(P.idx + q) % N];
        if (Math.abs(kk) > m) { m = Math.abs(kk); mk = kk; }
      }
      if (m > SHARP_K) {
        var cornerV = Math.sqrt(34 / Math.max(0.004, m));
        if (P.vf > cornerV) hitDir = mk > 0 ? 1 : -1;
      }
    }
    if (hitDir !== 0) { cornerT = 0.25; cornerDir = hitDir; }
    else if (cornerT > 0) { cornerT = Math.max(0, cornerT - dt); }
    var on = cornerT > 0;
    if (on && cornerDir !== cornerShownDir) {
      cornerShownDir = cornerDir;
      el.cornerWarn.innerHTML = cornerDir > 0 ? '<span>급커브</span><span class="cw-arrow">▶</span>' : '<span class="cw-arrow">◀</span><span>급커브</span>';
    }
    if (on !== lastHud.corner) {
      lastHud.corner = on;
      el.cornerWarn.classList.toggle('show', on);
      if (on) Sound.warn();
    }
  }

  /* ================= debug autopilot (for verification / captures only) ================= */
  function autoInputs() {
    var S = track.S, N = S.N;
    var v = Math.max(0, P.vf);
    var look = Math.max(6, Math.round(v * 0.33));
    var iAhead = (P.idx + look) % N;
    var ptYaw = S.YAW[iAhead];
    var kA = S.K[(P.idx + 6) % N];
    var targetLat = clamp(kA * 55, -1, 1) * 1.1;
    var rx = -Math.cos(ptYaw), rz = Math.sin(ptYaw);
    var tx = S.P[iAhead].x + rx * targetLat, tz = S.P[iAhead].z + rz * targetLat;
    var desiredYaw = Math.atan2(tx - P.x, tz - P.z);
    var diff = angDiff(desiredYaw, P.yaw);
    // steer +1 = right = yaw decreasing
    var steer = clamp(-diff * 2.3 + P.yawRate * 0.15, -1, 1);
    // corner speed control: brake if too fast for the tightest bend ahead
    var kMax = 0.003;
    for (var j = 2; j < 30; j += 2) { var kk = Math.abs(S.K[(P.idx + j) % N]); if (kk > kMax) kMax = kk; }
    var vCorner = Math.sqrt(31 / Math.max(0.004, kMax));
    input.brake = P.vf > vCorner * 1.08 && P.vf > 14;
    return { steer: steer, drift: false };
  }

  /* ================= FX emission ================= */
  function spawnBurst(x, y, z, count, col, speed, up) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * TAU, sp = speed * (0.35 + Math.random() * 0.9);
      sparkSys.spawn({
        x: x, y: y + rand(0, 0.3), z: z,
        vx: Math.cos(a) * sp + P.vx * 0.3, vy: rand(0.4, 1.2) * (up || 1.4) * Math.sqrt(sp), vz: Math.sin(a) * sp + P.vz * 0.3,
        life: rand(0.22, 0.55), size0: rand(0.10, 0.20), size1: 0.02, a0: 1, color: col, grav: 9, drag: 1.3
      });
    }
  }
  function spawnBoostBurst(tier) {
    var co = Math.cos(P.yaw), si = Math.sin(P.yaw);
    var ex = [[-0.43, -2.28], [0.43, -2.28]];
    var col = tier === 3 ? tierGold : tierCols[tier - 1];
    for (var k = 0; k < 2; k++) {
      var wx = P.x + ex[k][0] * co + ex[k][1] * si, wz = P.z - ex[k][0] * si + ex[k][1] * co, wy = P.y + 0.36;
      var n = 14 + tier * 8;
      for (var i = 0; i < n; i++) {
        var cc = (i % 3 === 0) ? [1, 0.95, 0.8] : (tier === 3 && i % 2 ? tierGold : col);
        sparkSys.spawn({
          x: wx, y: wy, z: wz,
          vx: -Math.sin(P.yaw) * rand(4, 10) + P.vx * 0.5 + rand(-2.0, 2.0), vy: rand(0.2, 2.4),
          vz: -Math.cos(P.yaw) * rand(4, 10) + P.vz * 0.5 + rand(-2.0, 2.0),
          life: rand(0.25, 0.6), size0: rand(0.13, 0.24), size1: 0.02, a0: 1, color: cc, grav: 5, drag: 1.5
        });
      }
      var sc = smokeCol[track.def.id] || smokeCol.coast;
      for (var s = 0; s < 3; s++) {
        smokeSys.spawn({
          x: wx + rand(-0.2, 0.2), y: wy + 0.1, z: wz + rand(-0.2, 0.2),
          vx: -Math.sin(P.yaw) * rand(1, 3), vy: rand(0.4, 1.2), vz: -Math.cos(P.yaw) * rand(1, 3),
          life: rand(0.4, 0.7), size0: 0.5, size1: 2.0, a0: 0.26, color: sc, drag: 1
        });
      }
    }
  }

  function skidTrack(idx, wx, wz, y, active, half, alpha) {
    var st = skidStates[idx];
    if (!active) { st.ok = false; return; }
    if (!st.ok) { st.x = wx; st.z = wz; st.y = y; st.ok = true; return; }
    var dx = wx - st.x, dz = wz - st.z, d = Math.hypot(dx, dz);
    if (d < 0.14) return;
    if (d > 4.5) { st.x = wx; st.z = wz; st.y = y; return; }
    var col = track.def.id === 'city' ? [0.045, 0.05, 0.065] : [0.065, 0.065, 0.07];
    skids.add(st.x, st.y, st.z, wx, y, wz, half, col, alpha);
    st.x = wx; st.z = wz; st.y = y;
  }

  function updateRaceFx(dt) {
    var car = playerCar;
    if (!car || !track) return;
    var co = Math.cos(P.yaw), si = Math.sin(P.yaw);
    var wl = car.dims.wheelX, rz = car.dims.rearZ;
    var rwl = { x: P.x - wl * co + rz * si, z: P.z + wl * si + rz * co };
    var rwr = { x: P.x + wl * co + rz * si, z: P.z - wl * si + rz * co };
    var drifting = P.drifting && P.vf > 10 && Math.abs(P.slip) > 0.12 && P.onRoad;
    var brakingSkid = P.braking && Math.abs(P.vf) > 26 && P.onRoad;
    // everything scales with the drift angle (slip)
    var ang = clamp((Math.abs(P.slip) - 0.10) / 0.42, 0, 1);
    var skidHalf = 0.16 + ang * 0.20, skidAlpha = 0.55 + ang * 0.42;
    skidTrack(0, rwl.x, rwl.z, P.y + 0.045, drifting || brakingSkid, drifting ? skidHalf : 0.24, drifting ? skidAlpha : 0.86);
    skidTrack(1, rwr.x, rwr.z, P.y + 0.045, drifting || brakingSkid, drifting ? skidHalf : 0.24, drifting ? skidAlpha : 0.86);
    var id = track.def.id;
    if (drifting) {
      var rate = 24 + ang * 74 + P.tier * 8;
      smokeAcc += dt * rate;
      var col = smokeCol[id] || smokeCol.coast;
      if (P.tier >= 1) {
        // escalating smoke tint: blue -> orange -> purple/gold as the charge climbs
        var st0 = P.tier === 3 ? tierGold : tierCols[P.tier - 1];
        var sk = P.tier === 1 ? 0.22 : (P.tier === 2 ? 0.34 : 0.42);
        col = [col[0] * (1 - sk) + st0[0] * sk, col[1] * (1 - sk) + st0[1] * sk, col[2] * (1 - sk) + st0[2] * sk];
      }
      while (smokeAcc >= 1) {
        smokeAcc -= 1;
        var w = Math.random() < 0.5 ? rwl : rwr;
        smokeSys.spawn({
          x: w.x + rand(-0.3, 0.3), y: P.y + 0.24, z: w.z + rand(-0.3, 0.3),
          vx: P.vx * 0.80 + rand(-1.6, 1.6), vy: rand(0.8, 2.2), vz: P.vz * 0.80 + rand(-1.6, 1.6),
          life: rand(0.4, 0.9), size0: rand(0.85, 1.45) + ang * 0.35, size1: rand(3.0, 5.0) + ang * 1.3, a0: 0.48 + ang * 0.18, color: col, drag: 1.25
        });
      }
      if (P.tier >= 1) {
        sparkAcc += dt * (26 + ang * 56 + P.tier * 18);
        while (sparkAcc >= 1) {
          sparkAcc -= 1;
          var w2 = Math.random() < 0.5 ? rwl : rwr;
          var tc = P.tier === 3 ? (Math.random() < 0.35 ? tierGold : tierCols[2]) : tierCols[P.tier - 1];
          sparkSys.spawn({
            x: w2.x + rand(-0.15, 0.15), y: P.y + 0.12, z: w2.z + rand(-0.15, 0.15),
            vx: -P.vx * 0.22 + rand(-2.8, 2.8), vy: rand(0.9, 3.6), vz: -P.vz * 0.22 + rand(-2.8, 2.8),
            life: rand(0.22, 0.5), size0: rand(0.12, 0.2) + ang * 0.05, size1: 0.02, a0: 1, color: tc, grav: 11, drag: 1.2
          });
        }
      } else {
        sparkAcc += dt * (8 + ang * 30);
        while (sparkAcc >= 1) {
          sparkAcc -= 1;
          var w0 = Math.random() < 0.5 ? rwl : rwr;
          sparkSys.spawn({
            x: w0.x + rand(-0.15, 0.15), y: P.y + 0.12, z: w0.z + rand(-0.15, 0.15),
            vx: -P.vx * 0.12 + rand(-2.0, 2.0), vy: rand(0.7, 2.4), vz: -P.vz * 0.12 + rand(-2.0, 2.0),
            life: rand(0.2, 0.4), size0: rand(0.07, 0.12), size1: 0.02, a0: 0.9, color: [1.0, 0.86, 0.62], grav: 11, drag: 1.2
          });
        }
      }
    } else { smokeAcc = 0; sparkAcc = 0; }
    if (!P.onRoad && Math.abs(P.vf) > 7) {
      dustAcc += dt * 26;
      var dc = dustCol[id] || dustCol.coast;
      while (dustAcc >= 1) {
        dustAcc -= 1;
        var w3 = Math.random() < 0.5 ? rwl : rwr;
        smokeSys.spawn({
          x: w3.x + rand(-0.3, 0.3), y: P.y + 0.18, z: w3.z + rand(-0.3, 0.3),
          vx: P.vx * 0.1 + rand(-1.2, 1.2), vy: rand(0.5, 1.4), vz: P.vz * 0.1 + rand(-1.2, 1.2),
          life: rand(0.5, 0.9), size0: rand(0.5, 0.8), size1: rand(1.6, 2.6), a0: 0.30, color: dc, drag: 1.0
        });
      }
    } else dustAcc = 0;
    // curb contact sparks (small, amber, depending on drift/slip)
    if (P.curb > 0.25 && Math.abs(P.vf) > 10) {
      curbAcc += dt * (18 + Math.abs(P.slip) * 60);
      while (curbAcc >= 1) {
        curbAcc -= 1;
        var side = P.lat >= 0 ? -1 : 1;
        var rxE = -Math.cos(track.S.YAW[P.idx]), rzE = Math.sin(track.S.YAW[P.idx]);
        var ex = P.x + rxE * (track.halfW + 0.05) * (P.lat >= 0 ? 1 : -1), ez = P.z + rzE * (track.halfW + 0.05) * (P.lat >= 0 ? 1 : -1);
        sparkSys.spawn({
          x: ex + rand(-0.2, 0.2), y: P.y + 0.08, z: ez + rand(-0.2, 0.2),
          vx: -P.vx * 0.25 + rand(-2.2, 2.2), vy: rand(0.5, 2.2), vz: -P.vz * 0.25 + rand(-2.2, 2.2),
          life: rand(0.18, 0.38), size0: rand(0.06, 0.11), size1: 0.02, a0: 0.85, color: [1.0, 0.78, 0.4], grav: 12, drag: 1.3
        });
      }
    } else curbAcc = 0;
  }

  function updatePlayerVisual(dt, time, frozen) {
    var car = playerCar;
    if (!car) return;
    car.root.position.set(P.x, P.y, P.z);
    car.root.rotation.y = P.yaw;
    var accel = (P.vf - P._pv) / Math.max(dt, 0.001); P._pv = P.vf;
    var speedNorm = clamp(Math.abs(P.vf) / MAX_SPEED, 0, 1.3);
    var pitchT = frozen ? 0 : clamp(-accel * 0.0032, -0.05, 0.08);
    var rollT = clamp(P.yawRate * P.vf * 0.0017, -0.13, 0.13);
    P.pitch = damp(P.pitch, pitchT, 6, dt);
    P.roll = damp(P.roll, rollT, 6, dt);
    var curbJ = P.curb > 0.04 ? (Math.sin(time * 86) * 0.014 + Math.sin(time * 53) * 0.008) * P.curb : 0;
    car.body.rotation.x = P.pitch; car.body.rotation.z = P.roll + (P.curb > 0.04 ? Math.sin(time * 71) * 0.013 * P.curb : 0);
    car.body.position.y = Math.sin(time * 23) * 0.006 * speedNorm + (P.drifting ? Math.sin(time * 31) * 0.01 : 0) + curbJ;
    P.wheelSpin += P.vf * dt / car.dims.R;
    P.rearSpin += (P.vf + (P.drifting ? 14 * Math.sign(P.vf || 1) : 0)) * dt / car.dims.R;
    var steerAng = P.drifting ? -(P.steer * 0.40 + P.driftDir * 0.24) : -P.steer * 0.46;
    P.steerVis = damp(P.steerVis, steerAng, 12, dt);
    for (var i = 0; i < 4; i++) {
      var wh = car.wheels[i];
      if (wh.steer.userData.front) wh.steer.rotation.y = P.steerVis;
      wh.spin.rotation.x = (i >= 2) ? P.rearSpin : P.wheelSpin;
    }
    var brakeLvl = frozen ? 1.4 : (P.braking ? 3.2 : (P.drifting ? 2.1 : 0.85));
    car._brakeLvl = damp(car._brakeLvl == null ? 0.85 : car._brakeLvl, brakeLvl, 14, dt);
    car.setBrake(car._brakeLvl);
    var boosting = P.boost > 0;
    if (P.backfireT > 0) P.backfireT = Math.max(0, P.backfireT - dt);
    var backfireOn = P.backfireT > 0;
    var flamePow = (boosting ? (P.boostPower || 1) : 1) + (backfireOn ? 1.8 * Math.min(1, P.backfireT / 0.12) : 0);
    car.setFlames(boosting || backfireOn, flamePow, time);
  }

  /* ================= cameras ================= */
  var camState = { yaw: 0, swing: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 60, shake: 0, fovKick: 0, init: false };
  function baseFov() { return camera.aspect < 0.85 ? 70 : 62; }
  function snapCamera() {
    camState.yaw = P.yaw; camState.swing = 0; camState.shake = 0; camState.fovKick = 0; camState.init = true;
    var dist = 7.4 + (camera.aspect < 0.85 ? 2.2 : 0), h = 2.7 + (camera.aspect < 0.85 ? 1.2 : 0);
    camState.pos.set(P.x - Math.sin(P.yaw) * dist, P.y + h, P.z - Math.cos(P.yaw) * dist);
    camState.look.set(P.x + Math.sin(P.yaw) * 3.2, P.y + 1.08, P.z + Math.cos(P.yaw) * 3.2);
    camState.fov = baseFov();
    camera.position.copy(camState.pos);
    camera.lookAt(camState.look);
    camera.fov = camState.fov; camera.updateProjectionMatrix();
  }
  function updateChaseCam(dt) {
    var speedNorm = clamp(P.vf / MAX_SPEED, 0, 1.25);
    var portrait = camera.aspect < 0.85 ? 1 : 0;
    var boosting = P.boost > 0;
    var slip = P.slip;
    var driftAmt = P.drifting ? clamp((Math.abs(slip) - 0.08) * 2.2, 0, 1) : 0;
    // drifting: pull the camera in, drop it lower and swing wide to show the car's flank
    var dist = 6.9 + speedNorm * 0.8 + portrait * 2.6 + (boosting ? 0.5 : 0) - driftAmt * 1.7;
    var height = 2.5 + portrait * 1.4 + speedNorm * 0.2 - driftAmt * 0.4;
    var swingT = clamp(slip * 3.0, -2.4, 2.4);
    camState.swing = damp(camState.swing, swingT, 5.0, dt);
    var vMag = Math.hypot(P.vx, P.vz);
    var velYaw = (vMag > 6 && P.vf > 2) ? Math.atan2(P.vx, P.vz) : P.yaw;
    var targetYaw = P.yaw + angDiff(velYaw, P.yaw) * (0.34 + driftAmt * 0.26);
    camState.yaw += angDiff(targetYaw, camState.yaw) * (1 - Math.exp(-4.6 * dt));
    var fx = Math.sin(camState.yaw), fz = Math.cos(camState.yaw);
    var rx = -Math.cos(camState.yaw), rz = Math.sin(camState.yaw);
    _v.set(P.x - fx * dist + rx * camState.swing, P.y + height, P.z - fz * dist + rz * camState.swing);
    camState.pos.lerp(_v, 1 - Math.exp(-8.5 * dt));
    if (camState.pos.y < P.y + 1.15) camState.pos.y = P.y + 1.15;
    var lookAhead = 2.7 + speedNorm * 2.3;
    _v.set(P.x + Math.sin(P.yaw) * lookAhead + rx * camState.swing * 0.12, P.y + 1.02, P.z + Math.cos(P.yaw) * lookAhead + rz * camState.swing * 0.12);
    camState.look.lerp(_v, 1 - Math.exp(-11 * dt));

    if (P.crashShake > 0) { camState.shake = Math.max(camState.shake, P.crashShake); P.crashShake = 0; }
    camState.shake = Math.max(0, camState.shake - dt * 1.9);
    if (boosting) camState.shake = Math.max(camState.shake, 0.038);
    if (P.curb > 0.05) camState.shake = Math.max(camState.shake, (0.012 + P.curb * 0.030) * clamp(Math.abs(P.vf) / 30, 0.4, 1));
    var curbBuzz = P.curb > 0.05 ? (Math.random() - 0.5) * 0.030 * P.curb : 0;
    var sh = camState.shake;
    var sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh * 0.7 + curbBuzz, sz = (Math.random() - 0.5) * sh;
    camera.position.set(camState.pos.x + sx, camState.pos.y + sy, camState.pos.z + sz);
    camera.lookAt(camState.look.x + sx * 0.6, camState.look.y + sy * 0.6 + curbBuzz * 0.5, camState.look.z + sz);

    // FOV: speed widens gently, turbo kicks it out hard then it settles
    camState.fovKick = Math.max(0, camState.fovKick - dt * 17);
    var fovT = baseFov() + speedNorm * 4.5 + (boosting ? 10 + P.boostPower * 2.6 : 0) + camState.fovKick;
    fovT = Math.min(baseFov() + 32, fovT);
    var lamF = fovT > camState.fov ? (boosting ? 13 : 7.5) : 4.2;
    camState.fov = damp(camState.fov, fovT, lamF, dt);
    if (Math.abs(camera.fov - camState.fov) > 0.02) { camera.fov = camState.fov; camera.updateProjectionMatrix(); }
  }

  function updateTitleCamera(dt, time) {
    if (window.__dr && window.__dr.noTitleCam) return;
    var portrait = camera.aspect < 0.85;
    var amp = portrait ? 0.16 : 0.66;
    var ang = demo.contYaw + Math.PI + Math.sin(time * 0.075) * amp + Math.sin(time * 0.021) * amp * 0.33;
    var cd = 9.4 + (portrait ? 4.6 : 0) + Math.sin(time * 0.09) * 1.1 * (portrait ? 0.4 : 1);
    var ch = 2.5 + (portrait ? 1.7 : 0) + Math.sin(time * 0.07) * 0.55;
    var tx = demo.x + Math.sin(ang) * cd, ty = demo.y + ch, tz = demo.z + Math.cos(ang) * cd;
    camera.position.set(tx, ty, tz);
    camState.init = true;
    camera.lookAt(demo.x + Math.sin(demo.yaw) * 0.9, demo.y + 0.85, demo.z + Math.cos(demo.yaw) * 0.9);
    var fovT = camera.aspect < 0.85 ? 54 : 46;
    camState.fov = damp(camState.fov, fovT, 4, dt || 1);
    if (Math.abs(camera.fov - camState.fov) > 0.02) { camera.fov = camState.fov; camera.updateProjectionMatrix(); }
  }

  /* ================= minimap ================= */
  var miniCtx = el.mini ? el.mini.getContext('2d') : null;
  var miniBase = document.createElement('canvas');
  if (el.mini) { miniBase.width = el.mini.width; miniBase.height = el.mini.height; }
  var miniMap = null;
  var RIVAL_DOT = ['#ffcf3d', '#2fd0c4', '#b381ea'];
  function buildMinimap() {
    if (!el.mini || !miniCtx || !track) return;
    var S = track.S, b = S.bbox, W = el.mini.width, H = el.mini.height;
    var k = W / 200;
    var pad = 22 * k;
    var sc = Math.min((W - pad * 2) / Math.max(1, b.maxX - b.minX), (H - pad * 2) / Math.max(1, b.maxZ - b.minZ));
    var ox = W / 2 - ((b.minX + b.maxX) / 2) * sc, oy = H / 2 - ((b.minZ + b.maxZ) / 2) * sc;
    miniMap = { ox: ox, oy: oy, sc: sc, k: k };
    var g = miniBase.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.lineJoin = 'round'; g.lineCap = 'round';
    // radar halo disc + ring
    var halo = g.createRadialGradient(W / 2, H / 2, W * 0.06, W / 2, H / 2, W * 0.5);
    halo.addColorStop(0, 'rgba(14,20,28,0.46)'); halo.addColorStop(0.78, 'rgba(10,14,20,0.30)'); halo.addColorStop(1, 'rgba(8,10,14,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(W / 2, H / 2, W * 0.5, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(243,241,236,0.16)'; g.lineWidth = 1.6 * k; g.beginPath(); g.arc(W / 2, H / 2, W * 0.465, 0, TAU); g.stroke();
    // circuit loop: dark casing + crisp light road
    for (var pass = 0; pass < 2; pass++) {
      g.beginPath();
      for (var i = 0; i <= S.N; i++) {
        var p = S.P[i % S.N], x = ox + p.x * sc, y = oy + p.z * sc;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      if (pass === 0) { g.strokeStyle = 'rgba(6,7,10,0.7)'; g.lineWidth = 16 * k; }
      else { g.strokeStyle = 'rgba(243,241,236,0.96)'; g.lineWidth = 6.4 * k; }
      g.stroke();
    }
    // sharp-corner amber arcs
    g.strokeStyle = '#ffb347'; g.lineWidth = 6.8 * k; g.lineCap = 'round';
    var inRun = false;
    for (var j = 0; j <= S.N; j++) {
      var sharp = Math.abs(S.K[j % S.N]) > 0.024;
      var pp = S.P[j % S.N], px = ox + pp.x * sc, py = oy + pp.z * sc;
      if (sharp) {
        if (!inRun) { g.beginPath(); g.moveTo(px, py); inRun = true; }
        else g.lineTo(px, py);
      } else if (inRun) { g.stroke(); inRun = false; }
    }
    if (inRun) g.stroke();
    // start / finish tick
    var p0 = S.P[0], r0 = S.R[0];
    var sx = ox + p0.x * sc, sy = oy + p0.z * sc, tl = 9.5 * k;
    g.strokeStyle = '#ffd257'; g.lineWidth = 4.6 * k; g.lineCap = 'butt'; g.beginPath();
    g.moveTo(sx - r0.x * tl, sy - r0.z * tl); g.lineTo(sx + r0.x * tl, sy + r0.z * tl); g.stroke();
  }
  function drawMinimap() {
    if (!miniMap || !miniCtx || !track) return;
    var W = el.mini.width, H = el.mini.height, k = miniMap.k;
    miniCtx.clearRect(0, 0, W, H);
    miniCtx.drawImage(miniBase, 0, 0);
    var m = miniMap;
    // coloured rival dots (match the rival car paint)
    for (var i = 0; i < rivals.length; i++) {
      var r = rivals[i];
      if (!r.car.root.visible) continue;
      var rx = m.ox + r.x * m.sc, ry = m.oy + r.z * m.sc;
      miniCtx.beginPath(); miniCtx.arc(rx, ry, 6.8 * k, 0, TAU); miniCtx.fillStyle = 'rgba(8,9,12,0.92)'; miniCtx.fill();
      miniCtx.save();
      miniCtx.shadowColor = RIVAL_DOT[i]; miniCtx.shadowBlur = 9 * k;
      miniCtx.beginPath(); miniCtx.arc(rx, ry, 4.9 * k, 0, TAU); miniCtx.fillStyle = RIVAL_DOT[i]; miniCtx.fill();
      miniCtx.restore();
      miniCtx.beginPath(); miniCtx.arc(rx - 1.2 * k, ry - 1.4 * k, 1.4 * k, 0, TAU); miniCtx.fillStyle = 'rgba(255,255,255,0.75)'; miniCtx.fill();
    }
    // player arrow
    var px = m.ox + P.x * m.sc, py = m.oy + P.z * m.sc;
    miniCtx.save();
    miniCtx.translate(px, py);
    miniCtx.rotate(Math.atan2(Math.cos(P.yaw), Math.sin(P.yaw)));
    miniCtx.shadowColor = P.slipstream > 0 ? '#6fd8ff' : '#ffd257'; miniCtx.shadowBlur = (P.slipstream > 0 ? 16 : 8) * k;
    miniCtx.beginPath();
    miniCtx.moveTo(12.5 * k, 0); miniCtx.lineTo(-8 * k, 8.6 * k); miniCtx.lineTo(-4 * k, 0); miniCtx.lineTo(-8 * k, -8.6 * k);
    miniCtx.closePath();
    miniCtx.fillStyle = P.slipstream > 0 ? '#9be8ff' : '#ffd257'; miniCtx.fill();
    miniCtx.shadowBlur = 0;
    miniCtx.lineWidth = 2.6 * k; miniCtx.strokeStyle = 'rgba(8,9,12,0.9)'; miniCtx.lineJoin = 'round'; miniCtx.stroke();
    miniCtx.restore();
  }

  /* ================= HUD & modals ================= */
  var lastHud = { speed: -1, lap: '', time: '', pos: '', best: '', dmColor: '', dmLabel: '', dmScale: '', boostReady: false, slip: false, corner: false, score: -1, dpKey: '' };
  function fmtTime(t) {
    if (t == null || !isFinite(t)) return '—:——.——';
    if (t < 0) t = 0;
    var m = Math.floor(t / 60), s = Math.floor(t % 60), c = Math.floor((t - m * 60 - s) * 100);
    return m + ':' + (s < 10 ? '0' : '') + s + '.' + (c < 10 ? '0' : '') + c;
  }
  function showCount(txt) {
    el.countdown.textContent = txt;
    el.countdown.classList.remove('show');
    void el.countdown.offsetWidth;
    el.countdown.classList.add('show');
  }
  var toastTimer = 0;
  function showToast(txt, dur) {
    el.toast.textContent = txt; el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('show'); }, (dur || 1.6) * 1000);
  }
  function updateHud(dt) {
    var kmh = Math.round(Math.abs(P.vf) * 3.6);
    if (kmh !== lastHud.speed) { el.speed.textContent = kmh; lastHud.speed = kmh; }
    var lapNum = Math.min(LAPS, Math.max(1, P.lap + 1));
    var lapStr = lapNum + '<span>/' + LAPS + '</span>';
    if (lapStr !== lastHud.lap) { el.lap.innerHTML = lapStr; lastHud.lap = lapStr; }
    var tStr = fmtTime(P.raceTime);
    if (tStr !== lastHud.time) { el.time.textContent = tStr; lastHud.time = tStr; }
    var ahead = 0, myProg = progOfPlayer();
    for (var i = 0; i < 3; i++) { var r = rivals[i]; if (r.finished || r.prog > myProg) ahead++; }
    var pn = ahead + 1, pSuf = pn === 1 ? 'ST' : pn === 2 ? 'ND' : pn === 3 ? 'RD' : 'TH';
    var posStr = pn + '<sup>' + pSuf + '</sup><span>/4</span>';
    if (posStr !== lastHud.pos) { el.pos.innerHTML = posStr; lastHud.pos = posStr; }
    var bIdx = bestOf(track.def.id);
    var bTxt = bIdx != null ? fmtTime(bIdx) : '—:——.——';
    if (bTxt !== lastHud.best) { el.bestHud.textContent = bTxt; lastHud.best = bTxt; }
    var lapBest = sessionBestLap, tbLap = bestLapOf(track.def.id);
    if (tbLap != null && (lapBest == null || tbLap < lapBest)) lapBest = tbLap;
    var blTxt = lapBest != null ? fmtTime(lapBest) : '—:——.——';
    if (blTxt !== lastHud.bestLap) { el.bestLap.textContent = blTxt; lastHud.bestLap = blTxt; }
    // wrong-way badge (auto-releases when the car faces the right way again)
    if (P.wrong !== lastHud.wrong) {
      lastHud.wrong = P.wrong;
      clearTimeout(wwTimer);
      if (P.wrong) {
        el.wrongWay.classList.add('show');
        Sound.wrongWay();
      } else {
        wwTimer = setTimeout(function () { if (!P.wrong) el.wrongWay.classList.remove('show'); }, 260);
      }
    }

    var fill = 0, color = 'rgba(243,241,236,0.92)', label = 'DRIFT CHARGE';
    if (P.drifting) {
      fill = P.charge / 3.1;
      color = P.tier === 1 ? '#58bcff' : P.tier === 2 ? '#ff9a3c' : P.tier === 3 ? '#d59bff' : 'rgba(243,241,236,0.92)';
      label = P.tier > 0 ? ('CHARGE ' + P.tier + ' / 3') : 'DRIFT';
    } else if (P.boost > 0) {
      fill = clamp(P.boost / Math.max(0.01, P.boostMax), 0, 1);
      color = P.boostPower === 3 ? '#ffd257' : (P.boostPower === 2 ? '#ff9a3c' : '#58bcff');
      label = P.boostPower === 3 ? 'ULTRA TURBO' : (P.boostPower === 2 ? 'SUPER TURBO' : 'MINI TURBO');
    } else if (dmFlash > 0) {
      fill = dmFlash / 0.55; color = dmTier === 3 ? '#ffd257' : (dmTier === 2 ? '#ff9a3c' : '#58bcff');
      label = dmTier === 3 ? 'ULTRA TURBO' : (dmTier === 2 ? 'SUPER TURBO' : 'MINI TURBO');
      dmFlash = Math.max(0, dmFlash - dt);
    }
    var sc = clamp(fill, 0, 1).toFixed(3);
    if (sc !== lastHud.dmScale) { el.dmFill.style.transform = 'scaleX(' + sc + ')'; lastHud.dmScale = sc; }
    if (color !== lastHud.dmColor) { el.dmFill.style.background = color; lastHud.dmColor = color; }
    if (label !== lastHud.dmLabel) { el.dmLabel.textContent = label; lastHud.dmLabel = label; }
    var ready = P.drifting && P.tier >= 1;
    if (ready !== lastHud.boostReady) {
      lastHud.boostReady = ready;
      if (el.btnBoost) el.btnBoost.classList.toggle('ready', ready);
    }
    // Day 8: total race score
    var scNow = Math.round(score);
    if (scNow !== lastHud.score) { el.score.textContent = fmtInt(scNow); lastHud.score = scNow; }
    // Day 8: live drift chain pop / bank hold fade
    if (state === 'race' && P.drifting && chainPts > 0.5) {
      var cls = 'live t' + P.tier;
      var popHtml = '<span class="dp-pts">+' + fmtInt(chainPts) + '</span><span class="dp-mult">×' + chainMult.toFixed(1) + '</span>';
      if (popKey !== cls + '|' + popHtml) setDriftPop(popHtml, cls, null);
    } else if (popMode === 'hold') {
      popHold -= dt;
      if (popHold <= 0) hideDriftPop();
    } else if (popMode === 'live') {
      hideDriftPop();
    }
    // Day 8: slipstream pill + corner chevron warning
    var slipOn = state === 'race' && P.slipstream > 0;
    if (slipOn !== lastHud.slip) { lastHud.slip = slipOn; el.slipPill.classList.toggle('show', slipOn); }
    updateCornerWarn(dt);
    drawMinimap();
  }
  function showResult() {
    var pos = P.finishPos || 1;
    var suf = pos === 1 ? 'ST' : pos === 2 ? 'ND' : pos === 3 ? 'RD' : 'TH';
    el.resPos.innerHTML = pos + '<small>' + suf + '</small>';
    el.resTime.textContent = fmtTime(P.finalTime);
    var tid = track.def.id;
    var b = bestRaceOf(tid);
    if (P.newBest) { el.resNote.textContent = 'NEW BEST · ' + fmtTime(b); el.resNote.classList.add('gold'); }
    else { el.resNote.textContent = 'BEST  ' + fmtTime(b); el.resNote.classList.remove('gold'); }
    // Day 8: medal badge + gold target + race best / score
    var chip = el.resMedalChip;
    if (P.runMedal) { chip.className = 'medal-chip ' + P.runMedal; chip.textContent = P.runMedal.toUpperCase() + ' MEDAL'; }
    else if (P.bestMedal) { chip.className = 'medal-chip ' + P.bestMedal; chip.textContent = 'BEST ' + P.bestMedal.toUpperCase(); }
    else { chip.className = 'medal-chip none'; chip.textContent = 'NO MEDAL'; }
    var mt = MEDALS[tid];
    el.resGold.textContent = mt ? ('GOLD TARGET ' + fmtTime(mt.gold)) : '';
    el.resRaceBest.textContent = b != null ? fmtTime(b) : '—:——.——';
    el.resScore.textContent = fmtInt(score);
    el.resBestLap.textContent = sessionBestLap != null ? fmtTime(sessionBestLap) : '—:——.——';
    el.resBestTag.textContent = P.newBestLap ? 'NEW BEST LAP' : '';
    var html = '';
    for (var i = 0; i < lapLog.length; i++) {
      var l = lapLog[i];
      html += '<span class="res-lap' + (l.best ? ' gold' : '') + '"><i>L' + (i + 1) + '</i>' + fmtTime(l.t);
      if (l.delta != null && !l.best) html += '<em class="' + (l.delta <= 0 ? 'fast' : 'slow') + '">' + (l.delta <= 0 ? '−' : '+') + Math.abs(l.delta).toFixed(2) + '</em>';
      else if (l.best && i > 0) html += '<em class="fast">BEST</em>';
      html += '</span>';
    }
    el.resLaps.innerHTML = html;
    el.resTopSpeed.textContent = Math.round(P.topKmh) + ' KM/H';
    el.result.classList.remove('hidden');
  }
  function nextCircuitRace() {
    var i = (prefs.track + 1) % DR.TRACKS.length;
    prefs.track = i;
    try { localStorage.setItem('dr.track', String(i)); } catch (e) { }
    updatePicks(); switchTrack(i); updateBestLabel();
    startRace();
  }
  function pauseGame() {
    if (state !== 'race' && state !== 'countdown') return;
    pausedFrom = state; state = 'paused';
    el.pause.classList.remove('hidden');
    el.touch.classList.add('hidden');
    resetInputs();
  }
  function resumeGame() {
    if (state !== 'paused') return;
    state = pausedFrom;
    el.pause.classList.add('hidden');
    el.touch.classList.toggle('hidden', !showTouch || state === 'finish');
    resetInputs();
    lastT = performance.now();
  }
  function toTitle() {
    state = 'title';
    el.pause.classList.add('hidden'); el.result.classList.add('hidden');
    el.hud.classList.add('hidden'); el.touch.classList.add('hidden');
    el.title.classList.remove('hidden');
    rivals.forEach(function (r) { r.car.root.visible = false; });
    skids.reset(); smokeSys.clear(); sparkSys.clear();
    skidStates.forEach(function (s) { s.ok = false; });
    clearTimeout(wwTimer); clearTimeout(splitTimer);
    el.wrongWay.classList.remove('show'); el.split.classList.remove('show'); splitVisible = false;
    resetInputs();
    initDemo();
    updateBestLabel();
    updateTrackCards();
    drawFx(0);
  }

  /* ================= main loop ================= */
  var lastT = performance.now(), elapsed = 0, fpsNow = 0, fpsFrames = 0, fpsTime = 0, fastMode = false;

  function simulate(dt, time, render) {
    if (!track) return;
    sfxOn = !!render;
    if (state === 'title') {
      if (!(window.__dr && window.__dr.pauseDemo)) updateDemo(dt, time);
      updateTitleCamera(dt, time);
      drawFx(0);
    } else if (state === 'countdown') {
      countdownT -= dt;
      var n = Math.ceil(countdownT);
      if (n !== cdShown && n >= 1 && n <= 3) { cdShown = n; showCount(String(n)); if (render) Sound.beep(false); }
      if (countdownT <= 0) {
        state = 'race'; showCount('GO!'); if (render) Sound.beep(true);
        P.raceTime = 0; P.lapStart = 0; P.lastIdx = P.idx;
      }
      updatePlayer(dt, true, false);
      updateRivals(dt);
      if (render) { updatePlayerVisual(dt, time, true); updateChaseCam(dt); updateHud(dt); drawFx(0); }
    } else if (state === 'race') {
      P.raceTime += dt;
      updatePlayer(dt, false, true);
      updateRivals(dt);
      if (state === 'race') { collideCars(dt); updateSlipstream(dt); }
      updatePlayerVisual(dt, time, false);
      if (state === 'race') updateRaceFx(dt);
      if (render) {
        updateChaseCam(dt);
        updateHud(dt);
        paintFx();
      }
    } else if (state === 'finish') {
      finishT += dt;
      updatePlayer(dt, false, false);
      updateRivals(dt);
      updatePlayerVisual(dt, time, false);
      updateRaceFx(dt);
      if (render) {
        updateChaseCam(dt);
        updateHud(dt);
        paintFx();
      }
      if (finishT > 0.7 && el.result.classList.contains('hidden')) showResult();
    } else if (state === 'paused') {
      if (render) updateHud(dt);
    }

    if (state !== 'paused') {
      smokeSys.update(dt);
      sparkSys.update(dt);
      skids.flush();
    }

    // lights follow focus
    if (state === 'title') {
      sun.target.position.set(demo.x, demo.y, demo.z);
      sun.position.set(demo.x + sunDir.x * 120, demo.y + sunDir.y * 120 + 8, demo.z + sunDir.z * 120);
      fill.target.position.set(demo.x, demo.y, demo.z);
    } else {
      sun.target.position.set(P.x, P.y, P.z);
      sun.position.set(P.x + sunDir.x * 120, P.y + sunDir.y * 120 + 8, P.z + sunDir.z * 120);
      fill.target.position.set(P.x, P.y, P.z);
    }
    sun.target.updateMatrixWorld();
    fill.position.copy(camera.position);
    fill.target.updateMatrixWorld();

    if (render) {
      Sound.update({
        active: state === 'race' || state === 'countdown' || state === 'finish',
        vf: P.vf, throttle: state === 'race' && !P.braking, boost: P.boost > 0, boostPower: P.boostPower || 1,
        curb: P.curb || 0, slip: P.slipstream > 0,
        skid: (P.drifting ? Math.min(1.1, Math.abs(P.slip) * 2.1 + 0.25) : 0) + (P.onRoad ? 0 : 0.5) * (Math.abs(P.vf) > 8 ? 1 : 0) + (P.braking && Math.abs(P.vf) > 24 ? 0.6 : 0)
      });
    }
    if (track) track.update(time, camera);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    var rawDt = (now - lastT) / 1000; lastT = now;
    if (rawDt < 0) rawDt = 0;
    fpsFrames++; fpsTime += rawDt;
    if (fpsTime >= 0.5) { fpsNow = fpsFrames / fpsTime; fpsFrames = 0; fpsTime = 0; }
    var dt = clamp(rawDt, 0.0001, 0.05);
    elapsed += dt;
    if (!(window.__dr && window.__dr.freeze)) simulate(dt, elapsed, true);
    var uH = renderer.domElement.height * 0.5 / Math.tan(camera.fov * Math.PI / 360);
    smokeSys.mat.uniforms.uH.value = uH; sparkSys.mat.uniforms.uH.value = uH;
    renderer.render(scene, camera);
  }

  /* ================= input wiring ================= */
  function bindHold(btn, onDown, onUp) {
    var active = false;
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); active = true; btn.classList.add('on');
      try { btn.setPointerCapture(e.pointerId); } catch (err) { }
      onDown();
    });
    var up = function () { if (!active) return; active = false; btn.classList.remove('on'); onUp(); };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
  }
  bindHold(el.btnLeft, function () { input.left = true; }, function () { input.left = false; });
  bindHold(el.btnRight, function () { input.right = true; }, function () { input.right = false; });
  bindHold(el.btnBrake, function () { input.brake = true; }, function () { input.brake = false; });
  bindHold(el.btnDrift, function () { input.drift = true; }, function () { input.drift = false; });
  if (el.btnBoost) bindHold(el.btnBoost, function () { fireBoost(); }, function () { });

  window.addEventListener('keydown', function (e) {
    var c = e.code;
    if (c === 'ArrowLeft' || c === 'ArrowRight' || c === 'ArrowUp' || c === 'ArrowDown' || c === 'Space') e.preventDefault();
    if (e.repeat) return;
    switch (c) {
      case 'ArrowLeft': case 'KeyA': input.left = true; break;
      case 'ArrowRight': case 'KeyD': input.right = true; break;
      case 'ArrowUp': case 'KeyW': input.up = true; break;
      case 'ArrowDown': case 'KeyS': input.brake = true; break;
      case 'ShiftLeft': case 'ShiftRight':
        if (state === 'race') fireBoost();
        break;
      case 'Space':
        input.drift = true;
        if (state === 'title') startRace();
        break;
      case 'KeyR':
        if (state === 'race') resetPlayer();
        else if (state === 'finish' || state === 'race' && P.finished) startRace();
        break;
      case 'Escape': case 'KeyP':
        if (state === 'race' || state === 'countdown') pauseGame();
        else if (state === 'paused') resumeGame();
        break;
      case 'Enter':
        if (state === 'title') startRace();
        else if (state === 'paused') resumeGame();
        else if (state === 'finish' && !el.result.classList.contains('hidden')) startRace();
        break;
      case 'KeyM':
        toggleMute();
        break;
    }
  });
  window.addEventListener('keyup', function (e) {
    switch (e.code) {
      case 'ArrowLeft': case 'KeyA': input.left = false; break;
      case 'ArrowRight': case 'KeyD': input.right = false; break;
      case 'ArrowUp': case 'KeyW': input.up = false; break;
      case 'ArrowDown': case 'KeyS': input.brake = false; break;
      case 'Space': input.drift = false; break;
    }
  });
  window.addEventListener('blur', function () { resetInputs(); });

  el.playBtn.addEventListener('click', function () { startRace(); });
  function toggleMute() {
    prefs.muted = !prefs.muted;
    try { localStorage.setItem('dr.muted', prefs.muted ? '1' : '0'); } catch (e) { }
    Sound.unlock(); Sound.setMuted(prefs.muted);
    updatePicks(); Sound.click();
  }
  el.muteBtn.addEventListener('click', toggleMute);
  if (el.pauseMuteBtn) el.pauseMuteBtn.addEventListener('click', toggleMute);
  Array.prototype.forEach.call(document.querySelectorAll('[data-track]'), function (btn) {
    btn.addEventListener('click', function () {
      var i = +btn.getAttribute('data-track');
      if (i === prefs.track) return;
      prefs.track = i;
      try { localStorage.setItem('dr.track', String(i)); } catch (e) { }
      updatePicks(); Sound.click();
      switchTrack(i);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('[data-car]'), function (btn) {
    btn.addEventListener('click', function () {
      var i = +btn.getAttribute('data-car');
      if (i === prefs.car) return;
      prefs.car = i;
      try { localStorage.setItem('dr.car', String(i)); } catch (e) { }
      updatePicks(); Sound.click();
      switchCar(i);
    });
  });
  el.resumeBtn.addEventListener('click', function () { resumeGame(); });
  el.restartBtn.addEventListener('click', function () { el.pause.classList.add('hidden'); startRace(); });
  el.quitBtn.addEventListener('click', function () { toTitle(); });
  el.retryBtn.addEventListener('click', function () { Sound.click(); startRace(); });
  el.circuitBtn.addEventListener('click', function () { Sound.click(); nextCircuitRace(); });
  el.menuBtn.addEventListener('click', function () { toTitle(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && state === 'race') pauseGame(); });
  window.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ================= resize ================= */
  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fxCanvas.width = w; fxCanvas.height = h;
    fxStreaks.length = 0; fxWinds.length = 0; fxActive = false;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });

  /* ================= debug hooks ================= */
  window.__dr = {
    get state() { return state; },
    P: P, rivals: rivals, input: input, prefs: prefs,
    camera: camera, scene: scene, noTitleCam: false, pauseDemo: false, freeze: false, demo: demo,
    startRace: startRace, toTitle: toTitle, pauseGame: pauseGame, resumeGame: resumeGame, resetPlayer: resetPlayer,
    setTrack: function (i) { prefs.track = i; updatePicks(); switchTrack(i); },
    setCar: function (i) { prefs.car = i; updatePicks(); switchCar(i); },
    fireBoost: fireBoost,
    trackS: function () { return track ? track.S : null; },
    trackDef: function () { return track ? track.def : null; },
    setAuto: function (v) { autoDrive = !!v; if (!v) input.brake = false; },
    forceTier: function (n) { if (P.drifting && n >= 1 && n <= 3) { P.tier = n; P.charge = TIER_T[n - 1] + 0.1; } },
    step: function (dt) { dt = dt || 1 / 60; elapsed += dt; simulate(dt, elapsed, true); return { state: state, fov: camera.fov, fovKick: camState.fovKick, shake: camState.shake }; },
    fast: function (sec) {
      var steps = Math.round(sec * 60), dt = 1 / 60, i = 0;
      for (i = 0; i < steps; i++) {
        elapsed += dt; simulate(dt, elapsed, false);
        if (state === 'finish' && finishT > 1.0) break;
      }
      if (state !== 'title') {
        for (var k = 0; k < 40; k++) updateChaseCam(1 / 30);
        updateHud(0.016);
        paintFx();
      }
      lastT = performance.now();
      return { steps: i, state: state };
    },
    info: function () {
      return {
        calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
        buildMs: track ? track.buildMs : 0, fps: fpsNow, showTouch: showTouch, isMobile: IS_MOBILE
      };
    },
    telemetry: function () {
      var ahead = 0;
      if (track) { var mp = progOfPlayer(); for (var i = 0; i < 3; i++) { if (rivals[i].finished || rivals[i].prog > mp) ahead++; } }
      return {
        state: state, vf: P.vf, kmh: P.vf * 3.6, slip: P.slip, drifting: P.drifting, charge: P.charge, tier: P.tier,
        boost: P.boost, boostPower: P.boostPower, lap: P.lap, pos: ahead + 1, lat: P.lat, onRoad: P.onRoad,
        skidCount: skids.count(), skidDrawRange: skids.mesh.geometry.drawRange.count,
        fov: camera.fov, camSwing: camState.swing, camYaw: camState.yaw, px: P.x, py: P.y, pz: P.z, yaw: P.yaw,
        raceTime: P.raceTime, finished: P.finished, fps: fpsNow, calls: renderer.info.render.calls, tris: renderer.info.render.triangles,
        buildMs: track ? track.buildMs : 0, smokeAlive: smokeSys.geo.attributes.aAlpha.array.filter(function (a) { return a > 0; }).length,
        kAhead: track ? track.S.K[(P.idx + 10) % track.S.N] : 0, idx: P.idx,
        rivalMinD: Math.min(Math.hypot(P.x - rivals[0].x, P.z - rivals[0].z), Math.hypot(P.x - rivals[1].x, P.z - rivals[1].z), Math.hypot(P.x - rivals[2].x, P.z - rivals[2].z)),
        wrong: P.wrong, wrongT: P.wrongT, wrongShown: el.wrongWay.classList.contains('show'),
        curb: P.curb, onCurb: P.onCurb, camShake: camState.shake, fovKick: camState.fovKick,
        fxActive: fxActive, fxStreaks: fxStreaks.length, splitShown: el.split.classList.contains('show'), splitText: el.split.innerText.replace(/\n/g, ' '),
        posText: el.pos.innerText.replace(/\n/g, ''), bestLapText: el.bestLap.innerText, lapBest: sessionBestLap, trackBestLap: track ? bestLapOf(track.def.id) : null,
        lapLog: lapLog.map(function (l) { return { t: l.t, delta: l.delta, best: l.best }; }), topKmh: P.topKmh, muted: prefs.muted,
        score: score, scoreText: el.score.textContent, chain: chainPts, chainMult: chainMult,
        driftPopShown: el.driftPop.classList.contains('show'), driftPopText: el.driftPop.innerText.replace(/\n/g, ' '), driftPopClass: el.driftPop.className,
        slipstream: P.slipstream, slipCharge: slipCharge, slipShown: el.slipPill.classList.contains('show'), slipPillText: el.slipPill.innerText,
        windLines: fxWinds.length, backfireT: P.backfireT, backfireFlames: playerCar ? playerCar.flames.filter(function (f) { return f.visible; }).length : 0,
        cornerShown: el.cornerWarn.classList.contains('show'), cornerText: el.cornerWarn.innerText.replace(/\n/g, ' '), cornerDir: cornerDir,
        runMedal: P.runMedal, bestMedal: P.bestMedal, bestRace: track ? bestRaceOf(track.def.id) : null, medal: track ? medalOf(track.def.id) : null,
        trackId: track ? track.def.id : null, finishPos: P.finishPos, finalTime: P.finalTime
      };
    },
    sound: function () { return Sound.state(); },
    nextCircuitRace: nextCircuitRace, hud: el, MEDALS: MEDALS, slipstate: function () { return { charge: slipCharge, time: slipTime, cool: slipCool }; }
  };

  /* ================= init ================= */
  function init() {
    updatePicks();
    if (el.hintText && showTouch) el.hintText.innerHTML = '<b>자동 가속</b> · 좌우 버튼 조향<br><b>DRIFT</b> 드리프트 → <b>BOOST</b> 미니터보';
    loadWorld(prefs.track);
    loadPlayerCar(prefs.car);
    buildRivals();
    resize();
    Sound.setMuted(prefs.muted);
    updateBestLabel();
    state = 'title';
    el.title.classList.remove('hidden'); el.hud.classList.add('hidden'); el.touch.classList.add('hidden');
    initDemo();
    lastT = performance.now();
    requestAnimationFrame(frame);
  }
  if (document.fonts && document.fonts.load) {
    Promise.race([
      Promise.all([document.fonts.load('800 40px DRDisplay'), document.fonts.load('italic 800 40px DRDisplay')]).catch(function () { }),
      new Promise(function (res) { setTimeout(res, 350); })
    ]).then(init);
  } else init();

})();
