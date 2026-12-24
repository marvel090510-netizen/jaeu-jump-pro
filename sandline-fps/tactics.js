/* SANDLINE v6 — tactics.js  (6차-C · tactical layer: grenade · dash · radar · killfeed/hitstop · touch aim)
 * ----------------------------------------------------------------------------------------------------
 * Independent module:  window.SL.Tactics
 * Integration (2~6 lines in index.html / game.js — no game.js rewrite needed):
 *     <link rel="stylesheet" href="tactics.css">
 *     <script src="tactics.js"></script>     (anywhere; auto-attaches as soon as SL.game exists)
 *   optional, richer:  after `SL.game = { ... }` in game.js add
 *     SL.Tactics.attach(SL.game);                             // or rely on auto-attach
 *     SL.Tactics.bind({ killEnemy, addShake });               // optional: credits score/FX to game.js internals
 *
 * What it adds
 *   · FRAG  (G key / mobile button) : ballistic throw, wall+floor bounces, 1.35 s accelerating fuse beep,
 *     line-of-sight aware blast (damage + knockback + self damage), light/fireball/shock ring/sparks/smoke,
 *     cooldown + stock HUD. Uses SL.Audio.explosion()/grenadeThrow()/grenadeBounce()/dash() when present
 *     (6차-A audio.js) and falls back to the existing WebAudio synth helpers otherwise.
 *   · DASH  (Q / double-tap Shift / mobile button) : 0.16 s burst in the input direction, FOV kick, cooldown ring.
 *   · RADAR : canvas tactical minimap (map wall outlines pre-rendered per map, player arrow + FOV cone,
 *     enemy dots by type, live grenades, blast pings, sweep).
 *   · KILLFEED / HIT FEEL : enriches the HUD killfeed with distance (aim mode gets its own entries),
 *     kill hitstop, headshot impact ring + flash + camera punch.
 *   · TOUCH AIM : sensitivity slider (0.4x~2.0x, shared with the game setting, localStorage) + touch drag
 *     smoothing/acceleration helper + joystick expo/deadzone micro-tuning.
 */
(function () {
  'use strict';
  const SL = (window.SL = window.SL || {});
  if (SL.Tactics && SL.Tactics.__slTac) return;
  const T = window.THREE;
  const TAU = Math.PI * 2;
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const lerp = function (a, b, t) { return a + (b - a) * t; };
  const rand = function (a, b) { return a + Math.random() * (b - a); };
  const $ = function (id) { return document.getElementById(id); };
  const nowMs = function () { return performance.now(); };

  const LS = {
    sens: 'sandline.tactics.sens',
    smooth: 'sandline.tactics.smooth',
    joy: 'sandline.tactics.joy'
  };

  const CFG = {
    sensMin: 0.4, sensMax: 2.0, sensStep: 0.1,
    smoothDefault: 0.55,          // 0..1 (0 = native game.js touch look, 1 = heavy smoothing)
    accelDefault: 0.30,           // fast-flick gain bonus (0..1)
    grenade: {
      max: 2, fuse: 1.35, radius: 5.2, dmgCenter: 190, dmgEdge: 28, falloffPow: 0.85,
      throwSpeed: 13.6, upBoost: 3.35, gravity: 13.5, restitution: 0.36, friction: 0.62,
      cooldown: 0.75, radius3d: 0.075, selfRadius: 3.4, selfDmg: 22, wallDmgFactor: 0.18
    },
    dash: { cooldown: 2.0, duration: 0.16, speed: 24.5, fovKick: 7.5, shiftDouble: 0.30, endDamp: 0.5 },
    hitstop: { kill: 0.018, headKill: 0.042, headHit: 0.010 },
    radar: { size: 156, sizeMobile: 104 },
    joy: { expo: 1.22, deadzone: 0.045 }
  };

  const S = {
    attached: false, game: null, canvas: null,
    // timers
    last: 0, frame: 0, sweep: 0,
    // grenade
    grenades: [], grenadeStock: CFG.grenade.max, grenadeCd: 0,
    // dash
    dashCd: 0, dashT: 0, dashDir: { x: 0, z: -1 }, dashFov: 0, lastShift: -9999,
    // hit feedback
    shake: 0, punch: { pitch: 0, roll: 0, vp: 0, vr: 0 },
    // kill tracking
    aliveSet: new Set(), kills: 0, grenadeKills: 0,
    // settings
    sens: 1.0, smooth: CFG.smoothDefault, accel: CFG.accelDefault, joy: { expo: CFG.joy.expo, deadzone: CFG.joy.deadzone },
    // touch aim
    ta: { id: null, lx: 0, ly: 0, px: 0, py: 0, speed: 0, lastT: 0 },
    // radar
    mapKey: '', radarStatic: null, radarDpr: 1, radarSize: 0,
    pings: [],
    prevState: '', prevWave: -1,
    hooks: {},
    dom: {}, ui: {},
    // audio/shake own fallback
    lastErr: ''
  };

  // =====================================================================================================
  // helpers
  // =====================================================================================================
  function safeGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function safeSet(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { } }

  function audio() {
    const A = SL.Audio;
    if (!A || A.muted) return null;
    if (!A.ok || !A.ctx) return null;
    if (A.ctx.state !== 'running') return null;
    return A;
  }
  function sfxMethod(name, arg) {
    const A = SL.Audio; if (!A || A.muted) return false;
    if (typeof A[name] === 'function') {
      try { A[name](arg); return true; } catch (e) { }
    }
    return false;
  }
  function synthNoise(o) { const A = audio(); if (!A || !A._noise) return false; try { A._noise(o); return true; } catch (e) { return false; } }
  function synthTone(o) { const A = audio(); if (!A || !A._tone) return false; try { A._tone(o); return true; } catch (e) { return false; } }

  function sfxThrow() { if (!sfxMethod('grenadeThrow')) { synthNoise({ type: 'bandpass', freq: 900, freqEnd: 1500, Q: 1.2, gain: 0.22, dur: 0.09, drive: 1.2 }); synthTone({ type: 'square', freq: 420, freqEnd: 700, gain: 0.07, dur: 0.05, lp: 1500 }); } }
  function sfxBounce(force) {
    if (!sfxMethod('grenadeBounce', force)) {
      const g = clamp(0.18 + force * 0.22, 0.12, 0.5);
      synthTone({ type: 'triangle', freq: 520 + rand(-60, 60), freqEnd: 240, gain: g * 0.5, dur: 0.07, lp: 1200 });
      synthNoise({ type: 'bandpass', freq: 1500, Q: 2.0, gain: g * 0.45, dur: 0.035 });
    }
  }
  function sfxBeep(fuse) {
    // accelerating fuse beep (rising pitch as the fuse burns down)
    const k = clamp(1 - fuse / CFG.grenade.fuse, 0, 1);
    synthTone({ type: 'square', freq: 1900 + k * 700, gain: 0.06 + k * 0.05, dur: 0.032, lp: 6500, pan: 0 });
  }
  function sfxExplosion() {
    if (sfxMethod('explosion')) return;
    synthNoise({ type: 'highpass', freq: 2800, gain: 0.55, dur: 0.055, attack: 0.001, drive: 2.2 });
    synthNoise({ type: 'lowpass', freq: 2200, freqEnd: 110, gain: 1.25, dur: 0.52, attack: 0.002, drive: 2.2, send: 0.9 });
    synthNoise({ type: 'bandpass', freq: 950, freqEnd: 180, Q: 0.5, gain: 0.75, dur: 0.3, attack: 0.0015, send: 0.6 });
    synthTone({ type: 'sine', freq: 138, freqEnd: 27, gain: 1.35, dur: 0.44, attack: 0.003 });
    synthTone({ type: 'triangle', freq: 70, freqEnd: 30, gain: 0.5, dur: 0.3 });
  }
  function sfxDash() {
    if (sfxMethod('dash')) return;
    synthNoise({ type: 'bandpass', freq: 480, freqEnd: 2100, Q: 0.9, gain: 0.26, dur: 0.16, attack: 0.01, drive: 1.2 });
    synthTone({ type: 'sine', freq: 150, freqEnd: 420, gain: 0.1, dur: 0.12, lp: 900 });
  }

  // =====================================================================================================
  // DOM
  // =====================================================================================================
  const SVG_DASH = '<svg class="tt-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 5l7 7-7 7"/><path d="M13 5l7 7-7 7"/></svg>';
  const SVG_FRAG = '<svg class="tt-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="14.5" r="6.2"/><path d="M9.6 8.4V6.2h3.4v2.2"/><path d="M13 6.2c2.3-.9 4.3-.2 5.4 1.5"/><path d="M8 12.2c1 2.6 5.4 2.9 6.6.2" opacity=".55"/></svg>';

  function buttonHTML(ico, label, id) {
    return ico + '<span class="tt-lbl">' + label + '</span>' +
      '<svg class="tt-ring" viewBox="0 0 64 64" aria-hidden="true"><circle class="bg" cx="32" cy="32" r="29.5"/><circle class="fill" cx="32" cy="32" r="29.5"/></svg>' +
      '<b class="sl-tcnt" id="' + id + '"></b>';
  }

  function buildDOM() {
    if (S.dom.root) return;
    const host = $('hud') || document.body;
    const root = document.createElement('div');
    root.id = 'sl-tac';
    root.innerHTML =
      '<div id="sl-radar-wrap"><canvas id="sl-radar" width="156" height="156"></canvas><span id="sl-radar-lbl"></span></div>' +
      '<div id="sl-abilities">' +
        '<div class="sl-ab" id="sl-ab-g"><i class="sl-ab-ico">✹</i><span class="sl-ab-txt"><kbd>G</kbd><b id="sl-ab-gcnt">2</b></span><i class="sl-ab-bar" id="sl-ab-gbar"></i></div>' +
        '<div class="sl-ab" id="sl-ab-q"><i class="sl-ab-ico">»</i><span class="sl-ab-txt"><kbd>Q</kbd><em>DASH</em></span><i class="sl-ab-bar sl-q" id="sl-ab-qbar"></i></div>' +
      '</div>' +
      '<div id="sl-hs-ring"></div>' +
      '<div id="sl-hit-flash"></div>' +
      '<div id="sl-tac-toast"></div>';
    host.appendChild(root);
    S.dom.root = root;
    S.dom.radarWrap = $('sl-radar-wrap');
    S.dom.radar = $('sl-radar');
    S.dom.radarLbl = $('sl-radar-lbl');
    S.dom.radarCtx = S.dom.radar.getContext('2d');
    S.dom.abG = $('sl-ab-g'); S.dom.abQ = $('sl-ab-q');
    S.dom.abGCnt = $('sl-ab-gcnt'); S.dom.abGBar = $('sl-ab-gbar'); S.dom.abQBar = $('sl-ab-qbar');
    S.dom.hsRing = $('sl-hs-ring'); S.dom.hitFlash = $('sl-hit-flash'); S.dom.toast = $('sl-tac-toast');

    // mobile buttons → appended into the existing right-side .mbtns cluster (ui-tactical.css styles .mbtn.tt-btn)
    const cluster = document.querySelector('.mbtns');
    let host2 = cluster;
    if (!host2) { host2 = document.createElement('div'); host2.className = 'sl-mbtns'; root.appendChild(host2); }
    const bDash = document.createElement('button');
    bDash.id = 'slBtnDash'; bDash.className = 'mbtn small tt-btn sl-tbtn'; bDash.type = 'button'; bDash.setAttribute('aria-label', '전술 대시');
    bDash.innerHTML = buttonHTML(SVG_DASH, 'DASH', 'slDashLbl');
    const bFrag = document.createElement('button');
    bFrag.id = 'slBtnGrenade'; bFrag.className = 'mbtn small tt-btn sl-tbtn'; bFrag.type = 'button'; bFrag.setAttribute('aria-label', '수류탄');
    bFrag.innerHTML = buttonHTML(SVG_FRAG, 'FRAG', 'slFragLbl');
    host2.appendChild(bFrag); host2.appendChild(bDash);
    S.dom.btnDash = bDash; S.dom.btnFrag = bFrag;
    S.dom.dashFill = bDash.querySelector('.tt-ring .fill'); S.dom.fragFill = bFrag.querySelector('.tt-ring .fill');
    S.dom.dashLbl = $('slDashLbl'); S.dom.fragLbl = $('slFragLbl');

    const press = function (el, fn) {
      const fire = function (e) { e.preventDefault(); e.stopPropagation(); fn(); };
      el.addEventListener('pointerdown', fire, { passive: false });
      el.addEventListener('touchstart', function (e) { e.preventDefault(); e.stopPropagation(); }, { passive: false });
      el.addEventListener('click', function (e) { e.stopPropagation(); });
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    };
    press(bDash, function () { doDash(); });
    press(bFrag, function () { throwGrenade(); });
  }

  // =====================================================================================================
  // settings UI (sensitivity slider 0.4x~2.0x + touch smoothing) — injected into title sens panel & pause panel
  // =====================================================================================================
  function buildSensBlock() {
    const d = document.createElement('div');
    d.className = 'sl-tac-sens';
    d.innerHTML =
      '<div class="sl-ts-row"><label>전술 감도 <b>1.0x</b></label><input type="range" min="' + CFG.sensMin + '" max="' + CFG.sensMax + '" step="' + CFG.sensStep + '" value="1"></div>' +
      '<div class="sl-ts-row"><label>터치 에임 스무딩 <b>55%</b></label><input type="range" min="0" max="100" step="5" value="' + Math.round(S.smooth * 100) + '"></div>' +
      '<div class="sl-ts-note">감도는 게임 설정과 공유 · 스무딩·가속은 터치 드래그에 적용</div>';
    const r1 = d.querySelectorAll('input')[0], r2 = d.querySelectorAll('input')[1];
    const v1 = d.querySelectorAll('b')[0], v2 = d.querySelectorAll('b')[1];
    r1.addEventListener('input', function () { applySens(parseFloat(r1.value)); });
    r2.addEventListener('input', function () {
      S.smooth = clamp(parseFloat(r2.value) / 100, 0, 1);
      safeSet(LS.smooth, Math.round(S.smooth * 100));
      if (S.smooth <= 0.001) { S.ta.px = 0; S.ta.py = 0; S.ta.id = null; }
      syncSensUI();
    });
    d.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    d.addEventListener('touchstart', function (e) { e.stopPropagation(); }, { passive: true });
    return d;
  }

  function initSensUI() {
    if (S.ui.sensInited) return;
    const blocks = [];
    const sp = $('sensPanel');
    if (sp && !sp.querySelector('.sl-tac-sens')) { const b = buildSensBlock(); sp.appendChild(b); blocks.push(b); }
    const pp = document.querySelector('#pause .panel');
    if (pp && !pp.querySelector('.sl-tac-sens')) {
      const b = buildSensBlock();
      const snd = pp.querySelector('#btnSoundPause');
      if (snd && snd.parentNode === pp) pp.insertBefore(b, snd); else pp.appendChild(b);
      blocks.push(b);
    }
    S.ui.sensBlocks = blocks;
    S.ui.sensInited = true;
    // keep in sync when the game's own sliders move
    ['sensRange', 'pSensRange'].forEach(function (id) {
      const el = $(id);
      if (el) el.addEventListener('input', function () { S.sens = clamp(parseFloat(el.value) || 1, CFG.sensMin, CFG.sensMax); syncSensUI(); });
    });
    // initial value from the game setting (shared)
    let cur = 1;
    const pr = $('pSensRange') || $('sensRange');
    if (pr) cur = parseFloat(pr.value) || 1;
    S.sens = clamp(cur, CFG.sensMin, CFG.sensMax);
    syncSensUI();
  }

  function syncSensUI() {
    const blocks = S.ui.sensBlocks || [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const ins = b.querySelectorAll('input'), bs = b.querySelectorAll('b');
      if (ins[0]) ins[0].value = String(S.sens);
      if (bs[0]) bs[0].textContent = S.sens.toFixed(2) + 'x';
      if (ins[1]) ins[1].value = String(Math.round(S.smooth * 100));
      if (bs[1]) bs[1].textContent = Math.round(S.smooth * 100) + '%';
    }
  }

  function applySens(v) {
    v = clamp(Math.round(v / CFG.sensStep) * CFG.sensStep, CFG.sensMin, CFG.sensMax);
    S.sens = v;
    safeSet(LS.sens, v.toFixed(2));
    // share with the game's own sens (setSens clamps, saves 'sandline.sens', updates both game sliders/labels)
    const r = $('pSensRange') || $('sensRange');
    if (r) { r.value = String(v); try { r.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { } }
    const r2 = r === $('pSensRange') ? $('sensRange') : $('pSensRange');
    if (r2) r2.value = String(v);
    syncSensUI();
    return S.sens;
  }

  function loadSettings() {
    const sm = safeGet(LS.smooth); if (sm !== null && isFinite(parseFloat(sm))) S.smooth = clamp(parseFloat(sm) / 100, 0, 1);
    const sj = safeGet(LS.joy);
    if (sj) { try { const j = JSON.parse(sj); if (j && isFinite(j.expo)) S.joy.expo = clamp(j.expo, 0.8, 2.2); if (j && isFinite(j.deadzone)) S.joy.deadzone = clamp(j.deadzone, 0, 0.3); } catch (e) { } }
    const ss = safeGet(LS.sens);
    if (ss !== null && isFinite(parseFloat(ss))) { S.sens = clamp(parseFloat(ss), CFG.sensMin, CFG.sensMax); }
  }

  // =====================================================================================================
  // RADAR (canvas minimap)
  // =====================================================================================================
  function radarDims() {
    const mobile = document.body.classList.contains('mobile') || document.body.classList.contains('sl-force-touch');
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 2 : 2);
    return { css: mobile ? CFG.radar.sizeMobile : CFG.radar.size, dpr: dpr };
  }

  function ensureRadarSize() {
    const dm = radarDims();
    const cvs = S.dom.radar; if (!cvs) return;
    const px = Math.round(dm.css * dm.dpr);
    if (S.radarSize !== px || S.radarDpr !== dm.dpr) {
      cvs.width = px; cvs.height = px;
      cvs.style.width = dm.css + 'px'; cvs.style.height = dm.css + 'px';
      S.radarDpr = dm.dpr; S.radarSize = px; S.mapKey = ''; // force static redraw
    }
  }

  function wallBoxes(map) {
    const out = [];
    const cols = (map && map.colliders) || [];
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      const h = c.maxY - c.minY;
      if (h < 0.75) continue;                 // floors / curbs / steps
      if (c.maxY <= 0.95) continue;           // ground-level pads
      if (c.maxY - Math.max(0, c.minY) > 30) continue;
      out.push(c);
    }
    return out;
  }

  function buildRadarStatic(map) {
    const size = S.radarSize || 156, dpr = S.radarDpr || 1;
    const cv = document.createElement('canvas'); cv.width = size; cv.height = size;
    const g = cv.getContext('2d');
    const R = size / 2;
    const bb = (map && map.bounds) || { minX: -23.5, maxX: 23.5, minZ: -19.5, maxZ: 19.5 };
    const cx = (bb.minX + bb.maxX) / 2, cz = (bb.minZ + bb.maxZ) / 2;
    const halfX = (bb.maxX - bb.minX) / 2, halfZ = (bb.maxZ - bb.minZ) / 2;
    const halfDiag = Math.hypot(halfX, halfZ) || 1;
    const sc = ((R - 5 * dpr) * 0.96) / halfDiag;
    // background
    const grad = g.createRadialGradient(R, R * 0.86, R * 0.1, R, R, R);
    grad.addColorStop(0, 'rgba(14,32,42,0.88)'); grad.addColorStop(0.72, 'rgba(6,16,24,0.9)'); grad.addColorStop(1, 'rgba(3,8,13,0.94)');
    g.beginPath(); g.arc(R, R, R - 0.5 * dpr, 0, TAU); g.fillStyle = grad; g.fill();
    g.save();
    g.beginPath(); g.arc(R, R, R - 3 * dpr, 0, TAU); g.clip();
    // range rings + axes
    g.lineWidth = Math.max(1, dpr * 0.8);
    g.strokeStyle = 'rgba(79,230,218,0.14)';
    for (let k = 1; k <= 3; k++) { g.beginPath(); g.arc(R, R, (R - 4 * dpr) * k / 3, 0, TAU); g.stroke(); }
    g.beginPath(); g.moveTo(R, 3 * dpr); g.lineTo(R, size - 3 * dpr); g.moveTo(3 * dpr, R); g.lineTo(size - 3 * dpr, R); g.strokeStyle = 'rgba(79,230,218,0.09)'; g.stroke();
    // map walls
    const boxes = wallBoxes(map);
    const ccx = cx, ccz = cz;
    for (let i = 0; i < boxes.length; i++) {
      const c = boxes[i];
      const x0 = R + (c.minX - ccx) * sc, x1 = R + (c.maxX - ccx) * sc;
      const y0 = R + (c.minZ - ccz) * sc, y1 = R + (c.maxZ - ccz) * sc;
      const w = x1 - x0, h = y1 - y0;
      if (w < 0.8 * dpr && h < 0.8 * dpr) continue;
      g.fillStyle = 'rgba(120,196,216,0.20)';
      g.fillRect(x0, y0, w, h);
      g.strokeStyle = 'rgba(156,236,246,0.58)';
      g.lineWidth = Math.max(1, dpr * 0.85);
      g.strokeRect(x0, y0, w, h);
    }
    g.restore();
    // rim + ticks + N
    g.beginPath(); g.arc(R, R, R - 2.2 * dpr, 0, TAU); g.strokeStyle = 'rgba(79,230,218,0.62)'; g.lineWidth = 1.6 * dpr; g.stroke();
    g.beginPath(); g.arc(R, R, R - 0.7 * dpr, 0, TAU); g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 0.8 * dpr; g.stroke();
    for (let i = 0; i < 24; i++) {
      const a = i * TAU / 24, r1 = R - 4.5 * dpr, r2 = R - (i % 6 === 0 ? 9 : 6.4) * dpr;
      g.beginPath(); g.moveTo(R + Math.cos(a) * r1, R + Math.sin(a) * r1); g.lineTo(R + Math.cos(a) * r2, R + Math.sin(a) * r2);
      g.strokeStyle = i % 6 === 0 ? 'rgba(200,250,255,0.55)' : 'rgba(150,230,240,0.25)'; g.lineWidth = (i % 6 === 0 ? 1.4 : 1) * dpr; g.stroke();
    }
    g.fillStyle = 'rgba(200,250,255,0.9)';
    g.font = '700 ' + (9.5 * dpr) + 'px "Barlow Condensed","Pretendard",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', R, 10.5 * dpr);
    S.radarStatic = cv;
    S.radarGeo = { cx: ccx, cz: ccz, sc: sc, R: R, dpr: dpr, size: size };
  }

  const TCOL = { rifle: '#ff6a5e', rusher: '#ffa03a', heavy: '#c48bff', boss: '#ffd34a' };

  function drawRadar(dt) {
    const geo0 = S.game; if (!geo0 || !geo0.map) return;
    ensureRadarSize();
    const map = geo0.map;
    // (re)build static when the map changes or canvas resized
    const key = (map.id || 'map') + '|' + (map.colliders ? map.colliders.length : 0) + '|' + S.radarSize;
    if (S.mapKey !== key || !S.radarStatic) {
      S.mapKey = key;
      buildRadarStatic(map);
      if (S.dom.radarLbl) S.dom.radarLbl.textContent = (map.id === 'ingye') ? '인계동' : (map.id === 'sand' ? '사암' : (map.name || ''));
    }
    const st = S.radarStatic, geo = S.radarGeo;
    const ctx = S.dom.radarCtx, size = geo.size, R = geo.R, dpr = geo.dpr, sc = geo.sc;
    const W = geo0.wp || null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(st, 0, 0);

    const pl = geo0.player;
    const gx = function (wx) { return R + (wx - geo.cx) * sc; };
    const gy = function (wz) { return R + (wz - geo.cz) * sc; };

    // sweep line (god-ray style wedge) — desktop only to save mobile battery
    const mobile = document.body.classList.contains('mobile') || document.body.classList.contains('sl-force-touch');
    ctx.save();
    ctx.beginPath(); ctx.arc(R, R, R - 3.5 * dpr, 0, TAU); ctx.clip();
    if (!mobile) {
      const a = S.sweep;
      const g2 = ctx.createConicGradient ? null : null;
      ctx.beginPath(); ctx.moveTo(R, R);
      ctx.arc(R, R, R, a - 0.55, a); ctx.closePath();
      const gr = ctx.createRadialGradient(R, R, 2 * dpr, R, R, R);
      gr.addColorStop(0, 'rgba(79,230,218,0.16)'); gr.addColorStop(1, 'rgba(79,230,218,0.0)');
      ctx.fillStyle = gr; ctx.fill();
      ctx.beginPath(); ctx.moveTo(R, R); ctx.lineTo(R + Math.cos(a) * R, R + Math.sin(a) * R);
      ctx.strokeStyle = 'rgba(140,246,255,0.35)'; ctx.lineWidth = 1 * dpr; ctx.stroke();
    }

    // enemy dots
    const en = geo0.enemies || [];
    for (let i = 0; i < en.length; i++) {
      const e = en[i]; if (!e.alive) continue;
      let px = gx(e.x), py = gy(e.z);
      const dx = px - R, dy = py - R, dd = Math.hypot(dx, dy);
      const lim = R - 9 * dpr;
      let edge = false;
      if (dd > lim) { px = R + dx / dd * lim; py = R + dy / dd * lim; edge = true; }
      const col = TCOL[e.type] || '#ff6a5e';
      const rr = (e.type === 'boss' ? 3.3 : e.type === 'heavy' ? 2.6 : 2.0) * dpr;
      ctx.globalAlpha = edge ? 0.5 : 1;
      ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 5 * dpr;
      ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      if (e.type === 'boss' || e.type === 'heavy') { ctx.strokeStyle = col; ctx.lineWidth = 1 * dpr; ctx.beginPath(); ctx.arc(px, py, rr + 2.2 * dpr, 0, TAU); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }

    // live grenades (gold, blinking with the fuse)
    for (let i = 0; i < S.grenades.length; i++) {
      const g = S.grenades[i];
      const px = gx(g.pos.x), py = gy(g.pos.z);
      const blink = g.fuse < 0.55 ? (Math.sin(g.fuse * 42) > 0 ? 1 : 0.35) : 1;
      ctx.globalAlpha = blink;
      ctx.fillStyle = '#ffd34a'; ctx.shadowColor = '#ffd34a'; ctx.shadowBlur = 6 * dpr;
      ctx.beginPath(); ctx.arc(px, py, 2.5 * dpr, 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
      const pr = 4 + (1 - clamp(g.fuse / CFG.grenade.fuse, 0, 1)) * 7;
      ctx.strokeStyle = 'rgba(255,211,74,0.55)'; ctx.lineWidth = 1 * dpr;
      ctx.beginPath(); ctx.arc(px, py, pr * dpr, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // blast pings
    for (let i = 0; i < S.pings.length; i++) {
      const p = S.pings[i]; const u = clamp(p.t / p.max, 0, 1);
      ctx.strokeStyle = 'rgba(255,150,70,' + ((1 - u) * 0.85).toFixed(3) + ')';
      ctx.lineWidth = 1.8 * dpr;
      ctx.beginPath(); ctx.arc(gx(p.x), gy(p.z), (0.5 + u * p.r) * sc, 0, TAU); ctx.stroke();
    }
    ctx.restore();

    // player arrow + FOV cone
    const px = clamp(gx(pl.x), 8 * dpr, size - 8 * dpr), py = clamp(gy(pl.z), 8 * dpr, size - 8 * dpr);
    const ang = Math.atan2(-Math.cos(pl.yaw), -Math.sin(pl.yaw));
    ctx.save();
    ctx.translate(px, py); ctx.rotate(ang + Math.PI / 2);
    const cone = (pl.crouch ? 0.5 : 0.62);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 30 * dpr, -Math.PI / 2 - cone, -Math.PI / 2 + cone); ctx.closePath();
    ctx.fillStyle = 'rgba(110,240,230,0.16)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -7.2 * dpr); ctx.lineTo(4.8 * dpr, 5.4 * dpr); ctx.lineTo(0, 2.6 * dpr); ctx.lineTo(-4.8 * dpr, 5.4 * dpr); ctx.closePath();
    ctx.fillStyle = '#9ff7f0'; ctx.fill();
    ctx.strokeStyle = 'rgba(4,22,30,0.9)'; ctx.lineWidth = 1.1 * dpr; ctx.stroke();
    ctx.restore();
  }

  // =====================================================================================================
  // 3D FX (explosion particles / flash / ring / smoke / light)
  // =====================================================================================================
  const FX = { root: null, spark: null, smoke: null, flashTex: null, smokeTex: null, items: [], pools: {} };

  function radialTex(inner, mid, outer) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, inner); g.addColorStop(0.45, mid); g.addColorStop(1, outer);
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(c); return t;
  }

  function fxInit() {
    const g = S.game; if (!g || !g.scene || !T || FX.root) return;
    FX.root = new T.Group(); FX.root.name = 'slTacFxRoot';
    g.scene.add(FX.root);
    // --- spark point system (shared ring buffer)
    const cap = 220;
    const pos = new Float32Array(cap * 3), col = new Float32Array(cap * 3);
    for (let i = 0; i < cap; i++) { pos[i * 3 + 1] = -999; }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    const mat = new T.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, toneMapped: false });
    const pts = new T.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 6;
    FX.root.add(pts);
    FX.spark = { pts: pts, geo: geo, mat: mat, cap: cap, pos: pos, col: col, head: 0, parts: [] };
    // --- smoke points (dark, normal blending, bigger)
    const scap = 70;
    const spos = new Float32Array(scap * 3), scol = new Float32Array(scap * 3);
    for (let i = 0; i < scap; i++) { spos[i * 3 + 1] = -999; }
    const sgeo = new T.BufferGeometry();
    sgeo.setAttribute('position', new T.BufferAttribute(spos, 3));
    sgeo.setAttribute('color', new T.BufferAttribute(scol, 3));
    const smat = new T.PointsMaterial({ size: 0.9, vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, sizeAttenuation: true, toneMapped: false });
    const spts = new T.Points(sgeo, smat); spts.frustumCulled = false; spts.renderOrder = 5;
    FX.root.add(spts);
    FX.smoke = { pts: spts, geo: sgeo, mat: smat, cap: scap, pos: spos, col: scol, head: 0, parts: [] };
    FX.flashTex = radialTex('rgba(255,240,210,1)', 'rgba(255,150,60,0.75)', 'rgba(255,90,20,0)');
    FX.smokeTex = radialTex('rgba(90,86,80,0.55)', 'rgba(60,58,54,0.35)', 'rgba(40,38,36,0)');
  }

  function fxClear() {
    for (let i = 0; i < FX.items.length; i++) {
      const it = FX.items[i];
      if (it.dead) continue;
      it.dead = true;
      if (it.obj && it.obj.parent) it.obj.parent.remove(it.obj);
      if (it.light && it.light.parent) it.light.parent.remove(it.light);
      if (it.dispose && it.obj && it.obj.geometry) { try { it.obj.geometry.dispose(); } catch (e) { } }
      if (it.disposeMat && it.obj && it.obj.material) { try { it.obj.material.dispose(); } catch (e) { } }
    }
    FX.items.length = 0;
    if (FX.spark) { FX.spark.parts.length = 0; for (let i = 0; i < FX.spark.cap; i++) FX.spark.pos[i * 3 + 1] = -999; FX.spark.geo.attributes.position.needsUpdate = true; }
    if (FX.smoke) { FX.smoke.parts.length = 0; for (let i = 0; i < FX.smoke.cap; i++) FX.smoke.pos[i * 3 + 1] = -999; FX.smoke.geo.attributes.position.needsUpdate = true; }
  }

  function fxSpawnSparks(center, n, o) {
    if (!FX.spark) return;
    const P = FX.spark;
    for (let i = 0; i < n; i++) {
      const idx = P.head; P.head = (P.head + 1) % P.cap;
      const u = Math.random() * TAU, v = rand(o.upMin !== undefined ? o.upMin : -0.25, 1);
      const sp = rand(o.speedMin || 3, o.speedMax || 13);
      const hl = Math.sqrt(Math.max(0, 1 - v * v));
      P.parts[idx] = {
        i: idx, x: center.x + rand(-0.1, 0.1), y: center.y + rand(-0.05, 0.15), z: center.z + rand(-0.1, 0.1),
        vx: Math.cos(u) * hl * sp, vy: v * sp, vz: Math.sin(u) * hl * sp,
        life: 0, max: rand(o.lifeMin || 0.3, o.lifeMax || 0.75), grav: o.grav !== undefined ? o.grav : 9.5,
        drag: o.drag !== undefined ? o.drag : 1.6, r: o.r, g: o.g, b: o.b, fade: o.fade !== undefined ? o.fade : 1
      };
    }
  }
  function fxSpawnSmoke(center, n) {
    if (!FX.smoke) return;
    const P = FX.smoke;
    for (let i = 0; i < n; i++) {
      const idx = P.head; P.head = (P.head + 1) % P.cap;
      P.parts[idx] = {
        i: idx, x: center.x + rand(-0.4, 0.4), y: center.y + rand(0, 0.5), z: center.z + rand(-0.4, 0.4),
        vx: rand(-1.2, 1.2), vy: rand(0.5, 2.2), vz: rand(-1.2, 1.2),
        life: 0, max: rand(0.8, 1.4), grav: -0.4, drag: 2.4, r: 0.34, g: 0.32, b: 0.30
      };
    }
  }

  function updatePoints(P, dt, additive) {
    if (!P || P.parts.length === 0) return;
    const alive = [];
    for (let k = 0; k < P.parts.length; k++) {
      const p = P.parts[k]; if (!p) continue;
      p.life += dt;
      if (p.life >= p.max) { P.pos[p.i * 3 + 1] = -999; P.col[p.i * 3] = P.col[p.i * 3 + 1] = P.col[p.i * 3 + 2] = 0; continue; }
      p.vy -= p.grav * dt;
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vz *= dr; p.vy *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.02) { p.y = 0.02; p.vy = Math.abs(p.vy) * 0.3; }
      const t = p.life / p.max, f = additive ? (1 - t) * (0.25 + 0.75 * Math.min(1, t * 8)) : (1 - t);
      P.pos[p.i * 3] = p.x; P.pos[p.i * 3 + 1] = p.y; P.pos[p.i * 3 + 2] = p.z;
      P.col[p.i * 3] = p.r * f; P.col[p.i * 3 + 1] = p.g * f; P.col[p.i * 3 + 2] = p.b * f;
      alive.push(p);
    }
    P.parts = alive;
    P.geo.attributes.position.needsUpdate = true;
    P.geo.attributes.color.needsUpdate = true;
  }

  function spawnExplosionFx(pos) {
    fxInit(); const g = S.game; if (!FX.root) return;
    // flash sprite
    const fmat = new T.SpriteMaterial({ map: FX.flashTex, color: 0xffffff, transparent: true, opacity: 1, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
    const flash = new T.Sprite(fmat); flash.position.copy(pos); flash.scale.setScalar(1.2); flash.renderOrder = 8;
    FX.root.add(flash);
    FX.items.push({ kind: 'flash', obj: flash, mat: fmat, t: 0, max: 0.24, disposeMat: true });
    // fireball core (additive sphere)
    const fbGeo = new T.SphereGeometry(1, 16, 12);
    const fbMat = new T.MeshBasicMaterial({ color: 0xffa64a, transparent: true, opacity: 0.92, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false });
    const fb = new T.Mesh(fbGeo, fbMat); fb.position.copy(pos); fb.scale.setScalar(0.35); fb.renderOrder = 7;
    FX.root.add(fb);
    FX.items.push({ kind: 'fireball', obj: fb, mat: fbMat, t: 0, max: 0.3, dispose: true, disposeMat: true });
    // expanding shock ring (on the ground plane through the blast)
    const rgGeo = new T.RingGeometry(0.82, 1.0, 44);
    const rgMat = new T.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false });
    const rg = new T.Mesh(rgGeo, rgMat); rg.position.set(pos.x, Math.max(0.04, pos.y - 0.1), pos.z); rg.rotation.x = -Math.PI / 2; rg.scale.setScalar(0.5); rg.renderOrder = 7;
    FX.root.add(rg);
    FX.items.push({ kind: 'ring', obj: rg, mat: rgMat, t: 0, max: 0.42, dispose: true, disposeMat: true, r0: 0.5, r1: CFG.grenade.radius * 0.92 });
    // light
    const light = new T.PointLight(0xffa050, 11, 20, 2); light.position.set(pos.x, pos.y + 0.35, pos.z);
    FX.root.add(light);
    FX.items.push({ kind: 'light', obj: light, light: light, t: 0, max: 0.42, i0: 11 });
    // sparks & smoke
    fxSpawnSparks(pos, 52, { speedMin: 4, speedMax: 15, lifeMin: 0.28, lifeMax: 0.8, r: 1.0, g: 0.62, b: 0.26, grav: 10 });
    fxSpawnSparks(pos, 14, { speedMin: 1.5, speedMax: 6, lifeMin: 0.5, lifeMax: 1.1, r: 1.0, g: 0.82, b: 0.5, grav: 3.2, drag: 1.0 });
    fxSpawnSmoke(pos, 14);
  }

  function updateFx(dt) {
    if (FX.spark) updatePoints(FX.spark, dt, true);
    if (FX.smoke) updatePoints(FX.smoke, dt, false);
    for (let i = FX.items.length - 1; i >= 0; i--) {
      const it = FX.items[i]; it.t += dt;
      const u = clamp(it.t / it.max, 0, 1);
      if (it.kind === 'flash') {
        it.obj.scale.setScalar(1.2 + u * 5.2);
        it.mat.opacity = Math.pow(1 - u, 1.6);
      } else if (it.kind === 'fireball') {
        it.obj.scale.setScalar(0.35 + u * 2.3);
        it.mat.opacity = 0.92 * Math.pow(1 - u, 1.5);
      } else if (it.kind === 'ring') {
        it.obj.scale.setScalar(lerp(it.r0, it.r1, Math.pow(u, 0.62)));
        it.mat.opacity = 0.85 * Math.pow(1 - u, 1.3);
      } else if (it.kind === 'light') {
        it.light.intensity = it.i0 * Math.pow(1 - u, 2.2);
      }
      if (u >= 1) {
        if (it.obj && it.obj.parent) it.obj.parent.remove(it.obj);
        if (it.dispose && it.obj && it.obj.geometry) { try { it.obj.geometry.dispose(); } catch (e) { } }
        if (it.disposeMat && it.mat) { try { it.mat.dispose(); } catch (e) { } }
        FX.items.splice(i, 1);
      }
    }
  }

  // =====================================================================================================
  // GRENADE
  // =====================================================================================================
  const GCOL = { rifle: [1.0, 0.45, 0.35], rusher: [1.0, 0.62, 0.22], heavy: [0.85, 0.55, 1.0], boss: [1.0, 0.78, 0.3] };

  function makeGrenadeMesh() {
    const grp = new T.Group();
    const body = new T.Mesh(new T.SphereGeometry(CFG.grenade.radius3d, 12, 9),
      new T.MeshStandardMaterial({ color: 0x2c3b30, roughness: 0.58, metalness: 0.42, emissive: 0x000000, emissiveIntensity: 1.6 }));
    body.scale.set(0.92, 1.12, 0.92);
    grp.add(body);
    const cap = new T.Mesh(new T.CylinderGeometry(0.021, 0.026, 0.036, 8),
      new T.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.3, metalness: 0.9 }));
    cap.position.y = CFG.grenade.radius3d * 1.12 + 0.012;
    grp.add(cap);
    const lever = new T.Mesh(new T.BoxGeometry(0.014, 0.075, 0.008), new T.MeshStandardMaterial({ color: 0x7d868f, roughness: 0.35, metalness: 0.85 }));
    lever.position.set(0.024, CFG.grenade.radius3d * 0.72, 0.004); lever.rotation.z = 0.32;
    grp.add(lever);
    grp.userData.body = body;
    return grp;
  }

  // sphere vs map colliders: returns {nx,ny,nz,pen} of deepest hit or null
  function sphereHit(x, y, z, r, cols) {
    let best = null;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (x + r < c.minX || x - r > c.maxX || y + r < c.minY || y - r > c.maxY || z + r < c.minZ || z - r > c.maxZ) continue;
      const qx = clamp(x, c.minX, c.maxX), qy = clamp(y, c.minY, c.maxY), qz = clamp(z, c.minZ, c.maxZ);
      let dx = x - qx, dy = y - qy, dz = z - qz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r * r) continue;
      let nx, ny, nz, pen;
      if (d2 > 1e-10) {
        const d = Math.sqrt(d2); nx = dx / d; ny = dy / d; nz = dz / d; pen = r - d;
      } else {
        // centre inside the box: push out along the smallest penetration axis
        const px0 = x - c.minX + r, px1 = c.maxX - x + r, py0 = y - c.minY + r, py1 = c.maxY - y + r, pz0 = z - c.minZ + r, pz1 = c.maxZ - z + r;
        const m = Math.min(px0, px1, py0, py1, pz0, pz1);
        nx = ny = nz = 0; pen = m;
        if (m === px0) nx = -1; else if (m === px1) nx = 1; else if (m === py0) ny = -1; else if (m === py1) ny = 1; else if (m === pz0) nz = -1; else nz = 1;
      }
      if (!best || pen > best.pen) best = { nx: nx, ny: ny, nz: nz, pen: pen };
    }
    return best;
  }

  // cheap line-of-sight test between blast center and a point (true = blocked by a solid collider)
  function blastBlocked(a, bx, by, bz, cols) {
    const dx = bx - a.x, dy = by - a.y, dz = bz - a.z;
    const len = Math.hypot(dx, dy, dz); if (len < 0.3) return false;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.maxY <= 0.6) continue;                  // floors / pads
      if (c.maxY > 20) continue;
      // slab test
      let t0 = 0, t1 = len - 0.15;
      let ok = true;
      for (let ax = 0; ax < 3 && ok; ax++) {
        const o = ax === 0 ? a.x : ax === 1 ? a.y : a.z;
        const d = ax === 0 ? ux : ax === 1 ? uy : uz;
        const mn = ax === 0 ? c.minX : ax === 1 ? c.minY : c.minZ;
        const mx = ax === 0 ? c.maxX : ax === 1 ? c.maxY : c.maxZ;
        if (Math.abs(d) < 1e-8) { if (o < mn || o > mx) ok = false; continue; }
        let ta = (mn - o) / d, tb = (mx - o) / d; if (ta > tb) { const tmp = ta; ta = tb; tb = tmp; }
        if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) ok = false;
      }
      if (ok && t0 < t1) return true;
    }
    return false;
  }

  function throwGrenade() {
    const g = S.game;
    if (!S.attached || !g || g.state !== 'playing') return false;
    const pl = g.player; if (!pl || pl.dead) return false;
    if (S.grenadeStock <= 0 || S.grenadeCd > 0) return false;
    fxInit();
    const cam = g.camera;
    const fwd = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const pos = new T.Vector3(pl.x, pl.smoothY + (pl.crouch ? 1.02 : 1.65), pl.z);
    pos.addScaledVector(fwd, 0.46).addScaledVector(right, 0.17); pos.y -= 0.05;
    const vel = fwd.clone().multiplyScalar(CFG.grenade.throwSpeed);
    vel.y += CFG.grenade.upBoost;
    vel.x += (pl.vx || 0) * 0.45; vel.z += (pl.vz || 0) * 0.45;
    // nudge out of a wall if the throw starts inside geometry
    const cols = g.map.colliders;
    for (let k = 0; k < 3; k++) {
      const h = sphereHit(pos.x, pos.y, pos.z, CFG.grenade.radius3d + 0.01, cols);
      if (!h) break;
      pos.x += h.nx * h.pen; pos.y += h.ny * h.pen; pos.z += h.nz * h.pen;
    }
    const mesh = makeGrenadeMesh(); mesh.position.copy(pos); mesh.rotation.set(rand(0, 3), rand(0, 3), 0);
    g.scene.add(mesh);
    S.grenadeStock--; S.grenadeCd = CFG.grenade.cooldown;
    S.grenades.push({
      mesh: mesh, mat: mesh.userData.body.material, pos: pos, vel: vel,
      fuse: CFG.grenade.fuse, beepT: 0.02, blinkT: 0, resting: false, bounces: 0,
      spin: new T.Vector3(rand(-9, 9), rand(-6, 6), rand(-9, 9)), bounceCd: 0
    });
    sfxThrow();
    pulseButton(S.dom.btnFrag); if (S.dom.abG) pulseChip(S.dom.abG);
    updateAbilityUI(true);
    emit('throw', { pos: pos.clone(), vel: vel.clone() });
    return true;
  }

  function killGrenadeMesh(gr) {
    if (gr.mesh && gr.mesh.parent) gr.mesh.parent.remove(gr.mesh);
    if (gr.mesh && gr.mesh.children) { for (let i = 0; i < gr.mesh.children.length; i++) { try { gr.mesh.children[i].geometry.dispose(); gr.mesh.children[i].material.dispose(); } catch (e) { } } }
  }

  function clearGrenades() {
    for (let i = 0; i < S.grenades.length; i++) killGrenadeMesh(S.grenades[i]);
    S.grenades.length = 0;
    fxClear();
  }

  function updateGrenades(dt) {
    const g = S.game; if (!g || !g.map) return;
    const cols = g.map.colliders || [];
    const bb = g.map.bounds;
    for (let i = S.grenades.length - 1; i >= 0; i--) {
      const gr = S.grenades[i];
      gr.bounceCd = Math.max(0, gr.bounceCd - dt);
      // ---- fuse & beep
      gr.fuse -= dt;
      gr.beepT -= dt;
      if (gr.beepT <= 0) {
        const f = gr.fuse;
        const gap = f > 0.6 ? 0.34 : f > 0.28 ? 0.17 : 0.075;
        gr.beepT = gap;
        sfxBeep(Math.max(0.02, f));
        gr.blinkT = 0.055; if (gr.mat && gr.mat.emissive) gr.mat.emissive.setHex(0xff3a1c);
      }
      if (gr.blinkT > 0) { gr.blinkT -= dt; if (gr.blinkT <= 0 && gr.mat && gr.mat.emissive) gr.mat.emissive.setHex(0x000000); }
      if (gr.fuse <= 0) {
        const at = gr.pos.clone();
        killGrenadeMesh(gr);
        S.grenades.splice(i, 1);
        explodeAt(at);
        continue;
      }
      // ---- physics
      if (!gr.resting) {
        gr.vel.y -= CFG.grenade.gravity * dt;
        const sp = gr.vel.length();
        if (sp > 34) gr.vel.multiplyScalar(34 / sp);
        let nx = gr.pos.x + gr.vel.x * dt, ny = gr.pos.y + gr.vel.y * dt, nz = gr.pos.z + gr.vel.z * dt;
        // clamp inside the arena
        if (bb) {
          if (nx < bb.minX + 0.1) { nx = bb.minX + 0.1; gr.vel.x = Math.abs(gr.vel.x) * CFG.grenade.restitution; }
          if (nx > bb.maxX - 0.1) { nx = bb.maxX - 0.1; gr.vel.x = -Math.abs(gr.vel.x) * CFG.grenade.restitution; }
          if (nz < bb.minZ + 0.1) { nz = bb.minZ + 0.1; gr.vel.z = Math.abs(gr.vel.z) * CFG.grenade.restitution; }
          if (nz > bb.maxZ - 0.1) { nz = bb.maxZ - 0.1; gr.vel.z = -Math.abs(gr.vel.z) * CFG.grenade.restitution; }
        }
        gr.pos.set(nx, ny, nz);
        const r = CFG.grenade.radius3d;
        for (let it = 0; it < 3; it++) {
          const h = sphereHit(gr.pos.x, gr.pos.y, gr.pos.z, r, cols);
          if (!h) break;
          gr.pos.x += h.nx * (h.pen + 1e-4); gr.pos.y += h.ny * (h.pen + 1e-4); gr.pos.z += h.nz * (h.pen + 1e-4);
          const vx = gr.vel.x, vy = gr.vel.y, vz = gr.vel.z;
          const vn = vx * h.nx + vy * h.ny + vz * h.nz;
          if (vn < -0.35) {
            // reflect the normal component with restitution, damp the tangent (surface friction)
            const rest = CFG.grenade.restitution, fr = 1 - CFG.grenade.friction;
            const tx = vx - h.nx * vn, ty = vy - h.ny * vn, tz = vz - h.nz * vn;
            const vnOut = -rest * vn;
            gr.vel.x = tx * fr + h.nx * vnOut; gr.vel.y = ty * fr + h.ny * vnOut; gr.vel.z = tz * fr + h.nz * vnOut;
            const impact = -vn;
            if (impact > 0.6 && gr.bounceCd <= 0) { gr.bounceCd = 0.07; gr.bounces++; sfxBounce(clamp(impact / 9, 0.1, 1)); }
          }
          if (h.ny > 0.7) {
            const hs = Math.hypot(gr.vel.x, gr.vel.z);
            if (hs < 0.35 && Math.abs(gr.vel.y) < 0.5) { gr.resting = true; gr.vel.set(0, 0, 0); }
          }
        }
      }
      // ---- mesh pose
      if (!gr.resting) {
        const s = gr.spin;
        gr.mesh.rotation.x += s.x * dt; gr.mesh.rotation.y += s.y * dt; gr.mesh.rotation.z += s.z * dt;
      }
      gr.mesh.position.copy(gr.pos);
    }
  }

  function addShake(p) {
    const g = S.game;
    if (S.hooks.addShake) { try { S.hooks.addShake(p); return; } catch (e) { } }
    S.shake = Math.min(1.5, Math.max(S.shake, p));
  }

  function damageEnemyByBlast(e, dmg, center, t) {
    const g = S.game;
    let toArmor = 0, toHp = 0;
    if (e.armor > 0) { toArmor = Math.min(e.armor, dmg); toHp = Math.max(0, dmg - toArmor); } else toHp = dmg;
    e.armor -= toArmor; e.hp -= toHp; e.flash = 1;
    const dx = e.x - center.x, dz = e.z - center.z; const dl = Math.hypot(dx, dz) || 1;
    const kb = (e.type === 'boss' ? 0.5 : e.type === 'heavy' ? 2.4 : 5.6) * (0.45 + t * 0.9);
    e.kbx += dx / dl * kb; e.kbz += dz / dl * kb;
    if (e.model && e.model.bar && e.model.setBar) { try { e.model.setBar(Math.max(0.001, (e.hp + e.armor) / (e.maxHp + e.maxArmor))); } catch (err) { } }
    const ec = GCOL[e.type] || [1, 0.5, 0.3];
    fxSpawnSparks(new T.Vector3(e.x, e.y + 1.0 * (e.bulk || 1), e.z), e.hp <= 0 ? 18 : 8, { speedMin: 2, speedMax: 7, lifeMin: 0.2, lifeMax: 0.5, r: ec[0], g: ec[1], b: ec[2], grav: 8 });
    if (e.hp <= 0) {
      // ---- kill (use game.js killEnemy when bound → real score / wave / cleanup; otherwise a safe fallback)
      e.hp = 0;
      let hooked = false;
      if (S.hooks.killEnemy) {
        e.__slGrenadeKill = true;
        try { S.hooks.killEnemy(e, false, null, null); hooked = true; } catch (err) { S.lastErr = 'killEnemy hook: ' + err.message; }
      }
      if (!hooked) {
        const wasAim = e.target;
        e.alive = false; e.deadT = 0;
        if (e.model && e.model.bar) { try { if (e.model.bar.parent) e.model.bar.parent.remove(e.model.bar); } catch (err) { } e.model.bar = null; }
        if (wasAim && g.aim) { g.aim.target = null; g.aim.respawnT = 0.45; }
        const A = SL.Audio; if (A && !A.muted) { try { A.play('enemyDeath'); A.play('kill'); } catch (err) { } }
      }
      S.aliveSet.delete(e);
      S.grenadeKills++; S.kills++;
      pushFeed({ weapon: 'FRAG', name: (e.spec && e.spec.eyeName) || TYPE_KO[e.type] || e.type, head: false, dist: Math.hypot(e.x - center.x, e.z - center.z), grenade: true });
      emit('kill', { enemy: e, cause: 'grenade' });
    }
  }

  function explodeAt(pos) {
    const g = S.game; if (!g) return;
    fxInit();
    const G = CFG.grenade, R = G.radius;
    const cols = (g.map && g.map.colliders) || [];
    // ---- fx / sound / shake / radar ping
    spawnExplosionFx(pos);
    sfxExplosion();
    S.pings.push({ x: pos.x, z: pos.z, r: R, t: 0, max: 0.55 });
    const pl = g.player;
    const pd = Math.hypot(pl.x - pos.x, (pl.smoothY + 1.0) - pos.y, pl.z - pos.z);
    addShake(clamp(1.25 - pd / 16, 0.08, 1.2));
    // ---- enemies in radius (with simple wall occlusion)
    const en = g.enemies || [];
    let hitCount = 0;
    for (let i = 0; i < en.length; i++) {
      const e = en[i]; if (!e.alive) continue;
      const cy = e.y + 1.0 * (e.bulk || 1);
      const d = Math.hypot(e.x - pos.x, cy - pos.y, e.z - pos.z);
      if (d > R + 0.5) continue;
      const t = clamp(1 - (d - 0.4) / R, 0, 1);
      if (t <= 0) continue;
      let dmg = lerp(G.dmgEdge, G.dmgCenter, Math.pow(t, G.falloffPow));
      if (blastBlocked(pos, e.x, cy, e.z, cols)) dmg *= G.wallDmgFactor;
      damageEnemyByBlast(e, dmg, pos, t);
      hitCount++;
    }
    // ---- player self damage
    if (pd < G.selfRadius) {
      let sd = lerp(G.selfDmg, 4, clamp(pd / G.selfRadius, 0, 1));
      if (blastBlocked(pos, pl.x, pl.smoothY + 1.0, pl.z, cols)) sd *= 0.2;
      if (g.api && g.api.hurt && !pl.dead) { try { g.api.hurt(Math.max(1, Math.round(sd))); } catch (e) { } }
    }
    emit('explode', { pos: pos.clone(), radius: R, hits: hitCount });
  }

  // =====================================================================================================
  // DASH
  // =====================================================================================================
  function doDash() {
    const g = S.game;
    if (!S.attached || !g || g.state !== 'playing') return false;
    const pl = g.player; if (!pl || pl.dead) return false;
    if (S.dashCd > 0 || S.dashT > 0) return false;
    const inp = g.input || {};
    let f = (inp.up ? 1 : 0) - (inp.down ? 1 : 0) - (inp.joyY || 0);
    let r = (inp.right ? 1 : 0) - (inp.left ? 1 : 0) + (inp.joyX || 0);
    const l = Math.hypot(f, r);
    if (l < 0.18) { f = 1; r = 0; } else { f /= l; r /= l; }
    const sy = Math.sin(pl.yaw), cy = Math.cos(pl.yaw);
    const wx = -sy * f + cy * r, wz = -cy * f - sy * r;
    const wl = Math.hypot(wx, wz) || 1;
    S.dashDir.x = wx / wl; S.dashDir.z = wz / wl;
    S.dashT = CFG.dash.duration; S.dashCd = CFG.dash.cooldown;
    S.dashFov = CFG.dash.fovKick;
    sfxDash();
    pulseButton(S.dom.btnDash); if (S.dom.abQ) pulseChip(S.dom.abQ);
    emit('dash', { dir: { x: S.dashDir.x, z: S.dashDir.z } });
    return true;
  }

  function updateDash(dt) {
    const g = S.game;
    if (S.dashCd > 0) S.dashCd = Math.max(0, S.dashCd - dt);
    if (S.dashFov > 0.02) { S.dashFov *= Math.exp(-dt * 8.5); if (S.dashFov < 0.02) S.dashFov = 0; }
    if (S.dashT > 0) {
      const pl = g.player;
      if (pl && g.state === 'playing') {
        const u = 1 - S.dashT / CFG.dash.duration;
        const sp = CFG.dash.speed * lerp(1.12, 0.78, clamp(u, 0, 1));
        pl.vx = S.dashDir.x * sp; pl.vz = S.dashDir.z * sp;
      }
      S.dashT -= dt;
      if (S.dashT <= 0) {
        S.dashT = 0;
        if (pl) { pl.vx *= CFG.dash.endDamp; pl.vz *= CFG.dash.endDamp; }
      }
    }
  }

  // =====================================================================================================
  // HIT FEEL (hitstop / headshot ring / camera punch) + killfeed
  // =====================================================================================================
  function onHitmarker(head, kill) {
    const g = S.game; if (!g || g.state !== 'playing') return;
    if (kill) {
      const hs = CFG.hitstop;
      const d = head ? hs.headKill : hs.kill;
      if (g.api && g.api.freeze) { try { g.api.freeze(d); S.lastFreeze = d; } catch (e) { } }
      if (head) { headshotFlash(true); addPunch(0.008, rand(-1, 1) * 0.022); }
      else addPunch(0.003, rand(-1, 1) * 0.008);
    } else if (head) {
      const hs = CFG.hitstop;
      if (g.api && g.api.freeze) { try { g.api.freeze(hs.headHit); S.lastFreeze = hs.headHit; } catch (e) { } }
      headshotFlash(false);
      addPunch(0.005, rand(-1, 1) * 0.013);
      emit('headshot', { kill: false });
    }
    if (head) emit('headshot', { kill: !!kill });
  }

  // (pitch/roll = approx peak radians of the short spring punch; omega of the spring ≈ 13.8)
  function addPunch(pitch, roll) {
    S.punch.vp += pitch * 13.8; S.punch.vr += roll * 13.8;
  }

  function headshotFlash(big) {
    const el = S.dom.hsRing; if (!el) return;
    el.classList.remove('go', 'big');
    void el.offsetWidth;
    el.classList.add('go'); if (big) el.classList.add('big');
    const fl = S.dom.hitFlash; if (fl) { fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); }
  }

  const TYPE_KO = { rifle: '라이플 봇', rusher: '러셔 봇', heavy: '헤비 봇', boss: '샌드 타이탄' };

  function pushFeed(k) {
    const feed = $('killfeed'); if (!feed) return;
    const g = S.game || {};
    let own = null;
    // wave mode: game.js already pushed "<WEAPON> ▸ <enemy>" → enrich the newest raw game entry with distance / HS
    let enrich = null;
    if (g.mode === 'wave') {
      for (let i = feed.children.length - 1; i >= 0; i--) {
        const c = feed.children[i];
        if (c.classList.contains('sl-kf')) continue;
        if (c.dataset.slDist === '1') continue;
        enrich = c; break;
      }
    }
    if (enrich) {
      enrich.dataset.slDist = '1';
      if (k.grenade) { const b = document.createElement('em'); b.className = 'sl-kf-badge sl-gr'; b.textContent = 'FRAG'; enrich.insertBefore(b, enrich.firstChild); }
      if (k.head) enrich.classList.add('sl-kf-hs');
      const sp = document.createElement('i'); sp.className = 'sl-kf-d'; sp.textContent = Math.round(k.dist) + 'm';
      enrich.appendChild(sp);
      own = enrich;
    } else {
      own = document.createElement('div'); own.className = 'kf sl-kf' + (k.head ? ' sl-kf-hs' : '') + (k.grenade ? ' sl-kf-frag' : '');
      own.innerHTML = '<b>' + k.weapon + '</b><span class="sl-kf-x">▸</span><span class="sl-kf-n">' + k.name + '</span>' +
        (k.head ? '<em class="sl-kf-badge">HS</em>' : '') + (k.grenade ? '<em class="sl-kf-badge sl-gr">FRAG</em>' : '') +
        '<i class="sl-kf-d">' + Math.round(k.dist) + 'm</i>';
      feed.appendChild(own);
      while (feed.children.length > 4) feed.removeChild(feed.firstChild);
      setTimeout(function () { if (own.parentNode) own.parentNode.removeChild(own); }, 3400);
    }
    if (own) { own.classList.remove('sl-kf-pop'); void own.offsetWidth; own.classList.add('sl-kf-pop'); }
  }

  function scanKills() {
    const g = S.game; const en = g.enemies || [];
    for (let i = 0; i < en.length; i++) {
      const e = en[i];
      if (e.alive) { if (!S.aliveSet.has(e)) S.aliveSet.add(e); }
      else if (S.aliveSet.has(e)) {
        S.aliveSet.delete(e);
        // grenade kills are reported inside damageEnemyByBlast (when game killEnemy is bound) — avoid double entry
        if (e.__slGrenadeKill) { pushFeed({ weapon: 'FRAG', name: (e.spec && e.spec.eyeName) || e.type, head: false, dist: Math.hypot(e.x - g.player.x, e.z - g.player.z), grenade: true }); emit('kill', { enemy: e, cause: 'grenade' }); continue; }
        const hm = $('hitmarker');
        const head = !!(hm && hm.classList.contains('head'));
        const def = g.defs && g.defs[g.wp.idx];
        S.kills++;
        pushFeed({ weapon: def ? def.name : 'SANDLINE', name: (e.spec && e.spec.eyeName) || TYPE_KO[e.type] || e.type, head: head, dist: Math.hypot(e.x - g.player.x, e.z - g.player.z) });
        if (head) S.headshots = (S.headshots || 0) + 1;
        emit('kill', { enemy: e, cause: 'shot', head: head });
      }
    }
  }

  // =====================================================================================================
  // TOUCH AIM smoothing/accel (captures right-side canvas drags before game.js)
  // =====================================================================================================
  const LOOK_K = 0.0042 / 0.0022;   // game touch look uses 0.0042*sens, api.look() uses 0.0022*sens

  function onTouchStart(e) {
    const g = S.game;
    if (!S.attached || !g || g.state !== 'playing') return;
    if (S.smooth <= 0.001) return;                 // smoothing off → native game.js path
    const cvs = g.renderer && g.renderer.domElement; if (!cvs || e.target !== cvs) return;
    const W = window.innerWidth;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (S.ta.id === null && t.clientX > W * 0.34) {
        S.ta.id = t.identifier; S.ta.lx = t.clientX; S.ta.ly = t.clientY; S.ta.lastT = nowMs(); S.ta.speed = 0;
        e.stopPropagation(); e.preventDefault();
      }
    }
  }
  function onTouchMove(e) {
    if (S.ta.id === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== S.ta.id) continue;
      const dx = t.clientX - S.ta.lx, dy = t.clientY - S.ta.ly;
      S.ta.lx = t.clientX; S.ta.ly = t.clientY;
      S.ta.px += dx; S.ta.py += dy;
      const n = nowMs(), dtm = Math.max(1, n - S.ta.lastT); S.ta.lastT = n;
      const v = Math.hypot(dx, dy) / dtm;            // px per ms (flick speed)
      S.ta.speed = S.ta.speed * 0.72 + v * 0.28;
      e.stopPropagation(); e.preventDefault();
    }
  }
  function onTouchEnd(e) {
    if (S.ta.id === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === S.ta.id) { S.ta.id = null; e.stopPropagation(); }
    }
  }

  function tickTouchAim(dt) {
    const g = S.game;
    if (!g || !g.api || !g.api.look) return;
    if (S.ta.id === null && Math.abs(S.ta.px) < 0.01 && Math.abs(S.ta.py) < 0.01) return;
    const sm = S.smooth;
    const rate = 14 + (1 - sm) * 95;                 // 1/s — higher = snappier; smooth 0.55 → ~57
    const f = 1 - Math.exp(-dt * rate);
    // flick acceleration: fast drags get up to +accel gain, slow precision drags stay 1.0x
    const gain = 1 + S.accel * clamp((S.ta.speed - 0.35) / 2.2, 0, 1);
    let ax = S.ta.px * f * gain, ay = S.ta.py * f * gain;
    if (ax !== 0 || ay !== 0) {
      g.api.look(ax * LOOK_K, ay * LOOK_K);
      S.ta.px -= S.ta.px * f; S.ta.py -= S.ta.py * f;
    }
    if (Math.abs(S.ta.px) < 0.04) S.ta.px = 0;
    if (Math.abs(S.ta.py) < 0.04) S.ta.py = 0;
    // decay flick speed while the finger rests
    S.ta.speed *= Math.exp(-dt * 9);
  }

  // =====================================================================================================
  // joystick micro-tuning (expo + deadzone) on top of ui-tactical.js Joystick
  // =====================================================================================================
  function hookJoystick() {
    const U = SL.UITactical; if (!U || !U.Joystick) return false;
    const J = U.Joystick; if (J.__slTacJoy) return true;
    J.__slTacJoy = true;
    J.onChange = function (x, y) {
      const g = S.game; if (!g || !g.input) return;
      const dz = S.joy.deadzone, ex = S.joy.expo;
      const cv = function (v) {
        const a = Math.abs(v); if (a <= dz) return 0;
        const u = (a - dz) / (1 - dz);
        return (v < 0 ? -1 : 1) * Math.pow(u, ex);
      };
      g.input.joyX = cv(x); g.input.joyY = cv(y);
    };
    return true;
  }

  // =====================================================================================================
  // ability UI
  // =====================================================================================================
  const RING_C = 185.4;
  function pulseButton(btn) { if (!btn) return; btn.classList.remove('sl-pulse'); void btn.offsetWidth; btn.classList.add('sl-pulse'); }
  function pulseChip(chip) { if (!chip) return; chip.classList.remove('sl-pulse'); void chip.offsetWidth; chip.classList.add('sl-pulse'); }

  function setRing(fillEl, p) {
    if (!fillEl) return;
    fillEl.style.strokeDashoffset = String((RING_C * (1 - clamp(p, 0, 1))).toFixed(1));
  }

  function updateAbilityUI(force) {
    const G = CFG.grenade, u = S.ui;
    const pg = S.grenadeCd > 0 ? 1 - S.grenadeCd / G.cooldown : (S.grenadeStock > 0 ? 1 : 0);
    const pq = S.dashCd > 0 ? 1 - S.dashCd / CFG.dash.cooldown : 1;
    const key = Math.round(pg * 100) + '|' + Math.round(pq * 100) + '|' + S.grenadeStock;
    if (!force && u.lastKey === key) return;
    u.lastKey = key;
    if (S.dom.abGCnt) S.dom.abGCnt.textContent = String(S.grenadeStock);
    if (S.dom.abGBar) S.dom.abGBar.style.transform = 'scaleX(' + pg.toFixed(3) + ')';
    if (S.dom.abQBar) S.dom.abQBar.style.transform = 'scaleX(' + pq.toFixed(3) + ')';
    if (S.dom.abG) { S.dom.abG.classList.toggle('empty', S.grenadeStock <= 0 && S.grenadeCd <= 0); S.dom.abG.classList.toggle('ready', pg >= 0.999); }
    if (S.dom.abQ) S.dom.abQ.classList.toggle('ready', pq >= 0.999);
    setRing(S.dom.fragFill, pg); setRing(S.dom.dashFill, pq);
    if (S.dom.fragLbl) S.dom.fragLbl.textContent = '×' + S.grenadeStock;
    if (S.dom.btnFrag) { S.dom.btnFrag.classList.toggle('empty', S.grenadeStock <= 0 && S.grenadeCd <= 0); S.dom.btnFrag.classList.toggle('ready', pg >= 0.999); }
    if (S.dom.btnDash) S.dom.btnDash.classList.toggle('ready', pq >= 0.999);
  }

  // =====================================================================================================
  // events (tiny emitter for integration: on('explode'|'kill'|'throw'|'dash'|'headshot', fn))
  // =====================================================================================================
  const listeners = {};
  function on(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); return TAC; }
  function off(ev, fn) { const a = listeners[ev]; if (!a) return; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }
  function emit(ev, data) { const a = listeners[ev]; if (!a) return; for (let i = 0; i < a.length; i++) { try { a[i](data); } catch (e) { S.lastErr = 'listener ' + ev + ': ' + e.message; } } }

  // =====================================================================================================
  // render hook + main tick
  // =====================================================================================================
  function hookRender() {
    const g = S.game; if (!g || !g.renderer) return false;
    const r = g.renderer;
    if (r.__slTacHooked) return true;
    const orig = r.render;
    r.render = function (scene, camera) {
      try { tick(); } catch (e) { if (!S.errOnce) { S.errOnce = true; S.lastErr = 'tick: ' + (e && e.message); try { console.warn('SL.Tactics:', e); } catch (e2) { } } }
      const fov = camera.fov, px = camera.position.x, py = camera.position.y, pz = camera.position.z;
      const rx = camera.rotation.x, ry = camera.rotation.y, rz = camera.rotation.z;
      let touched = false;
      if (S.dashFov > 0.02) { camera.fov = fov + S.dashFov; camera.updateProjectionMatrix(); touched = true; }
      if (S.punch.pitch !== 0 || S.punch.roll !== 0) {
        camera.rotation.x = rx + S.punch.pitch; camera.rotation.z = rz + S.punch.roll; touched = true;
      }
      if (S.shake > 0.003) {
        const p = S.shake;
        camera.position.x = px + rand(-1, 1) * p * 0.045; camera.position.y = py + rand(-1, 1) * p * 0.045; camera.position.z = pz + rand(-1, 1) * p * 0.045;
        camera.rotation.x = rx + S.punch.pitch + rand(-1, 1) * p * 0.02; camera.rotation.y = ry + rand(-1, 1) * p * 0.02; camera.rotation.z = rz + S.punch.roll + rand(-1, 1) * p * 0.026;
        touched = true;
      }
      const out = orig.call(this, scene, camera);
      if (touched) {
        camera.fov = fov; camera.position.set(px, py, pz); camera.rotation.set(rx, ry, rz);
      }
      return out;
    };
    r.__slTacHooked = true;
    return true;
  }

  function tick() {
    const g = S.game; if (!g) return;
    const t = nowMs();
    let dt = S.last ? (t - S.last) / 1000 : 0.016;
    S.last = t;
    dt = clamp(dt, 0.0005, 0.05);
    S.frame++;
    const st = g.state;
    const playing = st === 'playing';

    // ---- state transitions
    if (st !== S.prevState) {
      if (st === 'playing' && S.prevState !== 'paused') { S.grenadeStock = CFG.grenade.max; S.grenadeCd = 0; S.dashCd = 0; S.dashT = 0; S.ta.id = null; S.ta.px = S.ta.py = 0; }
      if (st !== 'paused' && st !== 'playing') clearGrenades();
      S.prevState = st;
    }
    if (playing) {
      const wn = g.wave ? g.wave.n : 0;
      if (S.prevWave >= 0 && wn !== S.prevWave) S.grenadeStock = CFG.grenade.max;   // resupply on new wave
      S.prevWave = wn;
    }

    // ---- camera punch spring (always decays)
    if (playing) {
      S.punch.vp += (-S.punch.pitch * 190 - S.punch.vp * 22) * dt; S.punch.pitch += S.punch.vp * dt;
      S.punch.vr += (-S.punch.roll * 190 - S.punch.vr * 22) * dt; S.punch.roll += S.punch.vr * dt;
      if (Math.abs(S.punch.pitch) < 0.0002 && Math.abs(S.punch.vp) < 0.002) { S.punch.pitch = 0; S.punch.vp = 0; }
      if (Math.abs(S.punch.roll) < 0.0002 && Math.abs(S.punch.vr) < 0.002) { S.punch.roll = 0; S.punch.vr = 0; }
      if (S.shake > 0) { S.shake *= Math.exp(-dt * 7.5); if (S.shake < 0.003) S.shake = 0; }
      S.sweep = (S.sweep + dt * 1.55) % TAU;
      // pings
      for (let i = S.pings.length - 1; i >= 0; i--) { S.pings[i].t += dt; if (S.pings[i].t >= S.pings[i].max) S.pings.splice(i, 1); }
      // gameplay
      if (S.grenadeCd > 0) S.grenadeCd = Math.max(0, S.grenadeCd - dt);
      tickTouchAim(dt);
      updateDash(dt);
      updateGrenades(dt);
      updateFx(dt);
      scanKills();
      if (!S.joyHooked && (S.frame % 30) === 0) S.joyHooked = hookJoystick();
      // radar (mobile: every other frame)
      const mobile = document.body.classList.contains('mobile') || document.body.classList.contains('sl-force-touch');
      if (!mobile || (S.frame & 1) === 0) drawRadar(dt);
      updateAbilityUI(false);
    } else if (st === 'paused') {
      // frozen world — keep HUD as-is
    } else {
      updateAbilityUI(false);
    }
  }

  // =====================================================================================================
  // input binding
  // =====================================================================================================
  function bindInput() {
    if (S.inputBound) return; S.inputBound = true;
    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      const g = S.game; if (!g || g.state !== 'playing') return;
      if (e.code === 'KeyG') { if (throwGrenade()) { e.preventDefault(); } }
      else if (e.code === 'KeyQ') { if (doDash()) { e.preventDefault(); } }
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        const n = nowMs();
        if (n - S.lastShift < CFG.dash.shiftDouble * 1000) { S.lastShift = -9999; doDash(); }
        else S.lastShift = n;
      }
    }, true);
    window.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
    window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    window.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
    window.addEventListener('touchcancel', onTouchEnd, { capture: true, passive: false });
    window.addEventListener('resize', function () { S.mapKey = ''; });
    // hitmarker animation restart = a hit happened (game.js hitMarker() removes + re-adds .show → CSS anim 'hm' restarts)
    const hm = $('hitmarker');
    if (hm) {
      hm.addEventListener('animationstart', function (e) {
        if (e.animationName && e.animationName.indexOf('hm') === 0) onHitmarker(hm.classList.contains('head'), hm.classList.contains('kill'));
      });
    }
  }

  // =====================================================================================================
  // attach / detach / public API
  // =====================================================================================================
  function attach(game) {
    const g = game || SL.game;
    if (!g || !g.renderer || !T) return false;
    if (S.attached && S.game === g) return true;
    S.game = g;
    S.canvas = g.renderer.domElement;
    loadSettings();
    buildDOM();
    initSensUI();
    fxInit();
    bindInput();
    hookRender();
    hookJoystick();
    S.aliveSet.clear();
    S.prevState = g.state; S.prevWave = (g.wave && g.wave.n) || 0;
    updateAbilityUI(true);
    S.attached = true;
    try { SL.Tactics.attach = attach; } catch (e) { }
    return true;
  }

  let autoTimer = 0;
  function autoAttach() {
    if (!window.THREE) return;
    const tryNow = function () {
      if (window.SL && SL.game && SL.game.renderer && SL.game.camera && SL.game.scene) {
        if (attach(SL.game)) { clearInterval(autoTimer); autoTimer = 0; }
        return true;
      }
      return false;
    };
    if (tryNow()) return;
    autoTimer = setInterval(function () { tryNow(); }, 120);
    setTimeout(function () { if (autoTimer) { clearInterval(autoTimer); autoTimer = 0; } }, 90000);
  }

  const TAC = {
    __slTac: true,
    version: '6.0.0',
    config: CFG,
    attach: attach,
    /** Optional deep hooks from game.js internals for full-fidelity grenade kills / shake. */
    bind: function (hooks) { if (hooks && typeof hooks === 'object') { for (const k in hooks) if (typeof hooks[k] === 'function') S.hooks[k] = hooks[k]; } return TAC; },
    on: on, off: off,
    // actions
    throwGrenade: throwGrenade,
    dash: doDash,
    explodeAt: function (x, y, z) { explodeAt(new T.Vector3(x, y, z)); },
    // state getters
    isAttached: function () { return S.attached; },
    grenadeStock: function () { return S.grenadeStock; },
    setGrenades: function (n) { S.grenadeStock = clamp(n | 0, 0, 9); updateAbilityUI(true); return S.grenadeStock; },
    dashCooldown: function () { return S.dashCd; },
    // settings
    getSens: function () { return S.sens; },
    setSens: applySens,
    getSmoothing: function () { return S.smooth; },
    setSmoothing: function (v) { S.smooth = clamp(+v || 0, 0, 1); safeSet(LS.smooth, Math.round(S.smooth * 100)); syncSensUI(); return S.smooth; },
    getAccel: function () { return S.accel; },
    setAccel: function (v) { S.accel = clamp(+v || 0, 0, 1); return S.accel; },
    getJoystickTune: function () { return { expo: S.joy.expo, deadzone: S.joy.deadzone }; },
    setJoystickTune: function (o) { if (!o) return S.joy; if (isFinite(o.expo)) S.joy.expo = clamp(+o.expo, 0.8, 2.2); if (isFinite(o.deadzone)) S.joy.deadzone = clamp(+o.deadzone, 0, 0.3); safeSet(LS.joy, JSON.stringify(S.joy)); return S.joy; },
    TouchAim: { LOOK_K: LOOK_K, smoothing: function () { return S.smooth; }, setSmoothing: function (v) { return TAC.setSmoothing(v); }, setAccel: function (v) { return TAC.setAccel(v); }, state: function () { return { id: S.ta.id, px: +S.ta.px.toFixed(1), py: +S.ta.py.toFixed(1), speed: +S.ta.speed.toFixed(2) }; } },
    Radar: { redraw: function () { S.mapKey = ''; }, walls: function () { return S.game && S.game.map ? wallBoxes(S.game.map).length : 0; }, canvas: function () { return S.dom.radar || null; } },
    debugState: function () {
      return {
        attached: S.attached, state: S.prevState, err: S.lastErr,
        grenades: S.grenades.map(function (g) { return { x: +g.pos.x.toFixed(2), y: +g.pos.y.toFixed(2), z: +g.pos.z.toFixed(2), fuse: +g.fuse.toFixed(2), resting: g.resting, bounces: g.bounces }; }),
        stock: S.grenadeStock, grenadeCd: +S.grenadeCd.toFixed(2), dashCd: +S.dashCd.toFixed(2), dashT: +S.dashT.toFixed(2), dashFov: +S.dashFov.toFixed(2),
        kills: S.kills, grenadeKills: S.grenadeKills, pings: S.pings.length, fxItems: FX.items.length,
        punch: { p: +S.punch.pitch.toFixed(4), r: +S.punch.roll.toFixed(4) }, shake: +S.shake.toFixed(3), lastFreeze: S.lastFreeze || 0,
        sens: S.sens, smooth: S.smooth, accel: S.accel, joy: S.joy, hooks: Object.keys(S.hooks),
        radar: S.radarStatic ? { size: S.radarSize, sc: +(S.radarGeo ? S.radarGeo.sc.toFixed(2) : 0), walls: wallBoxes(S.game && S.game.map).length } : null,
        ui: { abG: S.ui.lastKey || '', btnFrag: !!(S.dom.btnFrag && S.dom.btnFrag.isConnected), btnDash: !!(S.dom.btnDash && S.dom.btnDash.isConnected) }
      };
    }
  };
  SL.Tactics = TAC;

  // auto attach as soon as SL.game exists (index.html only needs <script src="tactics.js">)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { loadSettings(); autoAttach(); });
  else { loadSettings(); autoAttach(); }
})();
