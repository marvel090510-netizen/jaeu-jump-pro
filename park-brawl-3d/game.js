/* 파크 브롤 3D ⚡ — game.js
 * 경량 스타일리시 3D 아레나 (Three.js r149 / 로컬 번들, 외부 요청 0)
 * 3v3 젬 그랩 · 플레이어블 8종(brick/nox/morta/veil/jet/miso/volt/imp) · PC + 모바일 가로 쌍스틱
 */
(function () {
  'use strict';
  var T = window.THREE;
  var META = window.HeroModelFactory.META;
  var ORDER = window.HeroModelFactory.ORDER;
  var AU = window.PBAudio;

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function angDiff(a, b) { var d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
  function fmtTime(s) { s = Math.max(0, Math.floor(s)); var m = Math.floor(s / 60); var ss = s % 60; return m + ':' + (ss < 10 ? '0' : '') + ss; }
  function dist2(ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }

  // ---------- DOM ----------
  var canvas = $('gl');
  var titleEl = $('title'), hudEl = $('hud'), resultEl = $('result');
  var hpLayer = $('hpLayer'), dmgLayer = $('dmgPop'), crownEl = $('crownEl');
  var threatPtr = $('threatPtr'), tpArrow = threatPtr.querySelector('.tpArrow'), tpName = threatPtr.querySelector('.tpName'), tpGems = threatPtr.querySelector('.tpGems');
  var multiKillEl = $('multiKill'), mkTxt = $('mkTxt'), mkSub = $('mkSub');
  var rMvp = $('rMvp'), rRec = $('rRec');
  var lowHpVig = $('lowHpVig'), hitEdge = $('hitEdge');
  var dirArcEls = document.querySelectorAll('.dirArc');
  var hfName = $('hfName'), hfRole = $('hfRole'), hfHp = $('hfHp'), hfPow = $('hfPow'), hfSpd = $('hfSpd'), hfRng = $('hfRng');
  var numBlue = $('numBlue'), numRed = $('numRed'), barBlue = $('barBlue'), barRed = $('barRed');
  var clockEl = $('clock'), clockTxt = $('clockTxt'), clockSub = $('clockSub');
  var pcAvatar = $('pcAvatar'), pcName = $('pcName'), pcRole = $('pcRole'), pcHpFill = $('pcHpFill'), pcHpTxt = $('pcHpTxt');
  var ammoEls = $('ammoBar').children, ultBtn = $('ultBtn');
  var bannerEl = $('banner'), killToast = $('killToast'), respawnTip = $('respawnTip');
  var soundBtn = $('soundBtn'), exitBtn = $('exitBtn');
  var rTitle = $('rTitle'), rSub = $('rSub'), stKills = $('stKills'), stDmg = $('stDmg'), stGems = $('stGems'), stTime = $('stTime');

  // ---------- 영웅별 통산 기록 (localStorage, 경기 종료 때만 저장) ----------
  var REC_W = 'pb3d_wins_', REC_K = 'pb3d_best_kills_';
  function readRec(id) {
    var w = 0, k = 0;
    try { w = parseInt(localStorage.getItem(REC_W + id), 10); k = parseInt(localStorage.getItem(REC_K + id), 10); } catch (e) {}
    if (!(w > 0)) w = 0;
    if (!(k > 0)) k = 0;
    return { wins: w, best: k };
  }
  function recBadgesHTML(id) {
    var r = readRec(id), h = '';
    if (r.wins > 0) h += '<i class="rw" title="승리 ' + r.wins + '">🏆' + r.wins + '</i>';
    if (r.best > 0) h += '<i class="rk" title="최고 처치 ' + r.best + '">💥' + r.best + '</i>';
    return h;
  }
  function commitRecords() {
    var rid = G.selectedHero, rec = readRec(rid), win = G.winner === 'blue';
    var newBest = G.stats.kills > rec.best;
    if (win) { rec.wins += 1; try { localStorage.setItem(REC_W + rid, String(rec.wins)); } catch (e) {} }
    if (newBest) { rec.best = G.stats.kills; try { localStorage.setItem(REC_K + rid, String(rec.best)); } catch (e) {} }
    G.lastRec = { hero: rid, win: win, newBest: newBest, wins: rec.wins, best: rec.best };
    return G.lastRec;
  }

  // ---------- 게임 상태 ----------
  var G = {
    state: 'title', time: 0, animT: 0, matchT: 0, frozen: false, frozenT: 0,
    selectedHero: 'brick', isTouch: false,
    fighters: [], player: null, gemPool: [], crates: [], walls: [], bushes: [], showcase: [],
    parts: [], rings: [], beams: [], bombs: [], shurikens: [], dmgPool: [],
    shots: [], flashes: [], slashes: [], waves: [], vortexes: [], dolls: [], zones: [],
    shotMats: null,
    cd: { blue: null, red: null }, lastTick: -1,
    shake: 0, hitstop: 0, zoomPunch: 0, paused: false, winner: null, endT: 0, resultShown: false,
    pending: [], gemTimer: 0, stats: { kills: 0, dmg: 0, gems: 0 },
    fps: 0, _fpsAcc: 0, _fpsN: 0, _fpsT: 0, _fpsT0: 0, uid: 1, mineFx: null,
    dirHits: [], lowHpK: 0, _lowHpOn: false, hitEdgeK: 0, fireKick: 0, resScale: 1, _perfT: 0,
    streakN: 0, streakT: 99, lastCallout: '', lastRec: null, hitConfirms: 0, killConfirms: 0, shocks: 0
  };
  // 오프스크린 위협 포인터 상태 (매 프레임 DOM 쓰기 최소화용 캐시)
  var TP = { on: false, key: '', x: -999, y: -999, ang: -999, idx: -1, kind: '', gems: 0, dist: 0, name: '', hw: 44, hh: 34 };

  // ---------- 히어로 능력치 ----------
  var HERO = {
    brick: { id: 'brick', maxHp: 1250, speed: 3.15, radius: 0.5, atkDur: 0.42, fireCd: 0.46, ammoMax: 3, reload: 1.45,
      range: 3.5, cone: 0.92, dmg: 150, knock: 5.5, botRange: 2.3, ultRange: 7.5 },
    nox: { id: 'nox', maxHp: 760, speed: 4.2, radius: 0.42, atkDur: 0.32, fireCd: 0.42, ammoMax: 3, reload: 1.2,
      range: 5.8, dmg: 46, botRange: 3.3, ultRange: 8.5 },
    morta: { id: 'morta', maxHp: 920, speed: 3.5, radius: 0.46, atkDur: 0.42, fireCd: 0.56, ammoMax: 3, reload: 1.5,
      range: 6.8, minRange: 1.8, blast: 1.75, dmg: 175, minDmg: 95, botRange: 5.0, ultRange: 7.5 },
    veil: { id: 'veil', maxHp: 680, speed: 3.6, radius: 0.42, atkDur: 0.3, fireCd: 0.85, ammoMax: 3, reload: 1.85,
      range: 11.5, dmgMin: 60, dmgMax: 165, botRange: 7.2, ultRange: 13.5 },
    jet: { id: 'jet', maxHp: 820, speed: 3.95, radius: 0.42, atkDur: 0.2, fireCd: 0.21, ammoMax: 4, reload: 1.25,
      range: 9.2, dmg: 38, botRange: 5.6, ultRange: 10.5 },
    miso: { id: 'miso', maxHp: 1050, speed: 3.55, radius: 0.46, atkDur: 0.36, fireCd: 0.6, ammoMax: 3, reload: 1.4,
      range: 5.8, dmg: 62, heal: 58, botRange: 4.3, ultRange: 6.2 },
    volt: { id: 'volt', maxHp: 900, speed: 3.75, radius: 0.44, atkDur: 0.3, fireCd: 0.58, ammoMax: 3, reload: 1.4,
      range: 8.4, dmg: 92, bounce: 1, botRange: 5.4, ultRange: 6.8 },
    imp: { id: 'imp', maxHp: 780, speed: 4.0, radius: 0.4, atkDur: 0.28, fireCd: 0.64, ammoMax: 3, reload: 1.3,
      range: 4.8, dmg: 34, botRange: 2.9, ultRange: 7.6 }
  };

  // ---------- 입력 ----------
  var input = {
    keys: {}, keys2: {}, mx: 0, my: 0, down: false,
    joyMove: { x: 0, y: 0 }, joyAim: { x: 0, y: 0, len: 0, active: false, moved: 0 },
    aimAng: Math.PI / 2, aimMode: 'mouse', groundX: 0, groundZ: 0, autoTarget: null
  };
  var mouseSeen = false;

  // ---------- Three 기본 ----------
  var renderer, scene, camera;
  var W = 1, H = 1, camScale = 1, BASE_Y = 12.2, BASE_Z = 9.3;
  var CAM = { fx: 0, fz: 0, vx: 0, vz: 0, shakeX: 0, shakeZ: 0, kx: 0, kz: 0 };
  var UBOX, glowTex, shadowTex;
  var raycaster = new T.Raycaster(), ndc = new T.Vector2(), groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0), gp = new T.Vector3();
  var _pv = new T.Vector3(), _pOut = { x: 0, y: 0, vis: false };
  var _rigSt = { t: 0, speed: 0, atk: -1, ult: -1, stunned: false, overdrive: false };
  var aimHelpers = null;

  // ---------- 캔버스 텍스처 (전부 코드 생성, 이미지 파일 0장) ----------
  function makeGlowTex() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var t = new T.CanvasTexture(c); return t;
  }
  function makeShadowTex() {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
    gr.addColorStop(0, 'rgba(0,0,0,0.62)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  }
  function makeGroundTex() {
    var c = document.createElement('canvas'); c.width = 1024; c.height = 640;
    var g = c.getContext('2d');
    function X(x) { return (x + 15) * 1024 / 30; }
    function Y(z) { return (z + 9.375) * 640 / 18.75; }
    g.fillStyle = '#e7b279'; g.fillRect(0, 0, 1024, 640);
    var cols = ['#f1c78f', '#dba065', '#f7d29f', '#d39457', '#ecbc82', '#e2aa6e'];
    for (var i = 0; i < 950; i++) {
      g.fillStyle = cols[(Math.random() * cols.length) | 0];
      g.globalAlpha = 0.08 + Math.random() * 0.16;
      var rx = Math.random() * 1024, ry = Math.random() * 640, rr = 2 + Math.random() * 15;
      g.beginPath(); g.ellipse(rx, ry, rr, rr * (0.45 + Math.random() * 0.6), Math.random() * 3.14, 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
    // 플레이 영역 바닥
    var ax = X(-12.6), ay = Y(-7.35), aw = X(12.6) - ax, ah = Y(7.35) - ay;
    g.fillStyle = '#f3ca92'; roundRect(g, ax, ay, aw, ah, 72); g.fill();
    g.strokeStyle = 'rgba(186,118,58,.55)'; g.lineWidth = 11; roundRect(g, ax + 9, ay + 9, aw - 18, ah - 18, 64); g.stroke();
    g.strokeStyle = 'rgba(255,240,205,.5)'; g.lineWidth = 4; roundRect(g, ax + 21, ay + 21, aw - 42, ah - 42, 54); g.stroke();
    // 중앙 광장
    g.fillStyle = 'rgba(255,238,200,.55)'; g.beginPath(); g.ellipse(X(0), Y(0), 152, 152, 0, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(188,124,62,.55)'; g.lineWidth = 8; g.beginPath(); g.ellipse(X(0), Y(0), 152, 152, 0, 0, 6.283); g.stroke();
    g.strokeStyle = 'rgba(188,124,62,.3)'; g.lineWidth = 5; g.beginPath(); g.ellipse(X(0), Y(0), 250, 250, 0, 0, 6.283); g.stroke();
    // 광장 판석 8장
    for (var k = 0; k < 8; k++) {
      var a = k * Math.PI / 4 + Math.PI / 8;
      g.save(); g.translate(X(Math.cos(a) * 2.75), Y(Math.sin(a) * 2.75)); g.rotate(a);
      g.fillStyle = 'rgba(211,157,100,.55)'; roundRect(g, -22, -15, 44, 30, 8); g.fill();
      g.fillStyle = 'rgba(240,200,148,.55)'; roundRect(g, -17, -10, 34, 20, 5); g.fill();
      g.restore();
    }
    // 균열 · 조약돌
    g.strokeStyle = 'rgba(172,106,52,.4)'; g.lineWidth = 3;
    for (var j = 0; j < 30; j++) {
      var px = rand(ax + 46, ax + aw - 46), py = rand(ay + 46, ay + ah - 46);
      if (Math.hypot(px - X(0), py - Y(0)) < 168) continue;
      g.beginPath(); g.moveTo(px, py);
      for (var q = 0; q < 3; q++) { px += rand(-26, 26); py += rand(-18, 18); g.lineTo(px, py); }
      g.stroke();
    }
    g.fillStyle = 'rgba(160,98,48,.3)';
    for (var p2 = 0; p2 < 90; p2++) { g.beginPath(); g.arc(rand(ax + 30, ax + aw - 30), rand(ay + 30, ay + ah - 30), rand(1.5, 4), 0, 6.283); g.fill(); }
    // 스폰 패드
    [['#3f9dff', -10.4], ['#ff5a52', 10.4]].forEach(function (sp) {
      g.strokeStyle = sp[0]; g.globalAlpha = 0.6; g.lineWidth = 11; g.setLineDash([28, 18]);
      g.beginPath(); g.ellipse(X(sp[1]), Y(0), 78, 94, 0, 0, 6.283); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    });
    var tex = new T.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // ---------- 재질 헬퍼 (환경 공용) ----------
  var matCache = {};
  function LMat(hex, o) {
    o = o || {};
    var key = hex + '|' + (o.emissive || 0) + '|' + (o.ei || 0) + '|' + (o.opacity || 1);
    if (!o.unique && matCache[key]) return matCache[key];
    var p = { color: hex };
    if (o.emissive !== undefined) { p.emissive = o.emissive; p.emissiveIntensity = o.ei === undefined ? 1 : o.ei; }
    if (o.opacity !== undefined) { p.transparent = true; p.opacity = o.opacity; }
    var m = new T.MeshLambertMaterial(p);
    if (!o.unique) matCache[key] = m;
    return m;
  }
  // ---------- 정적 지오메트리 병합(드로우콜 절감): 버텍스 컬러 하나로 합친다 ----------
  var VCMAT = null;
  function P(geo, x, y, z, rx, ry, rz, color, bucket) {
    var m = new T.Matrix4();
    var q = new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0));
    m.compose(new T.Vector3(x, y, z), q, new T.Vector3(1, 1, 1));
    geo.applyMatrix4(m);
    bucket.push({ geo: geo, color: color });
    return bucket;
  }
  function B(w, h, d, x, y, z, ry, color, bucket) { return P(new T.BoxGeometry(w, h, d), x, y, z, 0, ry || 0, 0, color, bucket); }
  function mergeParts(parts) {
    var pos = [], nor = [], col = [], idx = [], offset = 0;
    var c = new T.Color();
    for (var p = 0; p < parts.length; p++) {
      var g = parts[p].geo, pa = g.attributes.position.array, na = g.attributes.normal.array;
      c.setHex(parts[p].color);
      for (var i = 0; i < pa.length; i += 3) { pos.push(pa[i], pa[i + 1], pa[i + 2]); nor.push(na[i], na[i + 1], na[i + 2]); col.push(c.r, c.g, c.b); }
      var n = pa.length / 3;
      if (g.index) { var ia = g.index.array; for (var k = 0; k < ia.length; k++) idx.push(ia[k] + offset); }
      else for (var k2 = 0; k2 < n; k2++) idx.push(k2 + offset);
      offset += n;
      g.dispose();
    }
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    out.setIndex(idx);
    return out;
  }

  // ============================================================
  //  월드 구축
  // ============================================================
  var WALL_DEFS = [
    [-3.9, -3.5, 3.0, 0.75], [3.9, -3.5, 3.0, 0.75],
    [-3.9, 3.5, 3.0, 0.75], [3.9, 3.5, 3.0, 0.75],
    [-6.4, -2.1, 0.75, 2.0], [6.4, -2.1, 0.75, 2.0],
    [-6.4, 2.1, 0.75, 2.0], [6.4, 2.1, 0.75, 2.0]
  ];
  var BUSH_DEFS = [
    [0, -5.25, 3.2, 1.5], [0, 5.25, 3.2, 1.5],
    [-9.3, -4.7, 3.6, 2.0], [9.3, -4.7, 3.6, 2.0],
    [-9.3, 4.7, 3.6, 2.0], [9.3, 4.7, 3.6, 2.0],
    [-7.9, 0, 1.5, 3.2], [7.9, 0, 1.5, 3.2]
  ];
  var CRATE_DEFS = [
    [-5.9, -3.5], [-5.9, 3.5], [5.9, -3.5], [5.9, 3.5],
    [-11.2, -2.9], [-11.2, 2.9], [11.2, -2.9], [11.2, 2.9]
  ];

  function buildWorld() {
    var sandCols = [0xd08652, 0xc87b48, 0xdb9460, 0xbf7342, 0xe3a06c, 0xcf8350];
    var topCols = [0xe8aa74, 0xdfa06a, 0xf0b680];
    function pickC() { return sandCols[(Math.random() * sandCols.length) | 0]; }
    var S = [];

    // --- 지면 ---
    var ground = new T.Mesh(new T.PlaneGeometry(30, 18.75), new T.MeshLambertMaterial({ map: makeGroundTex() }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    var outer = new T.Mesh(new T.PlaneGeometry(110, 90), new T.MeshLambertMaterial({ color: 0xd7995d }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.06; scene.add(outer);

    // --- 플레이 영역 둘레 돌 테두리 ---
    for (var x = -13.1; x <= 13.11; x += 1.78) {
      var h = 0.78 + ((Math.abs(x) * 7) % 3) * 0.08;
      B(1.7, h, 0.92, x, h / 2, -7.73, 0, pickC(), S);
      B(1.7, h, 0.92, x, h / 2, 7.73, 0, pickC(), S);
    }
    for (var z = -6.86; z <= 6.87; z += 1.72) {
      var h2 = 0.78 + ((Math.abs(z) * 5) % 3) * 0.08;
      B(0.92, h2, 1.64, -13.15, h2 / 2, z, 0, pickC(), S);
      B(0.92, h2, 1.64, 13.15, h2 / 2, z, 0, pickC(), S);
    }

    // --- 바깥 사암 절벽 ---
    for (var sx = -17; sx <= 17; sx += 2.95) {
      var c1 = rand(1.7, 2.7), w1 = rand(2.7, 3.5);
      B(w1, c1, 2.3, sx + rand(-0.3, 0.3), c1 / 2, -9.7 - rand(0, 0.8), rand(-0.16, 0.16), pickC(), S);
      var c2 = rand(1.1, 1.9);
      B(w1 * 0.82, c2, 1.9, sx + rand(-0.5, 0.5), c2 / 2 + 0.5, -11.6 - rand(0, 0.8), rand(-0.2, 0.2), pickC(), S);
      var c3 = rand(1.7, 2.7);
      B(w1, c3, 2.3, sx + rand(-0.3, 0.3), c3 / 2, 9.7 + rand(0, 0.8), rand(-0.16, 0.16), pickC(), S);
      var c4 = rand(1.1, 1.9);
      B(w1 * 0.82, c4, 1.9, sx + rand(-0.5, 0.5), c4 / 2 + 0.5, 11.6 + rand(0, 0.8), rand(-0.2, 0.2), pickC(), S);
    }
    for (var sz = -8.5; sz <= 8.51; sz += 2.95) {
      var c5 = rand(1.7, 2.7);
      B(2.3, c5, rand(2.7, 3.5), -15.5 - rand(0, 0.8), c5 / 2, sz + rand(-0.3, 0.3), rand(-0.16, 0.16), pickC(), S);
      var c6 = rand(1.7, 2.7);
      B(2.3, c6, rand(2.7, 3.5), 15.5 + rand(0, 0.8), c6 / 2, sz + rand(-0.3, 0.3), rand(-0.16, 0.16), pickC(), S);
    }
    // --- 바위 ---
    var rockCols = [0xc97a48, 0xb96c3f];
    [[-13.6, -8.3, 1.3], [13.8, -8.4, 1.1], [-13.9, 8.4, 1.2], [13.7, 8.3, 1.4], [-13.75, 0.6, 0.7], [13.8, -1.4, 0.8]].forEach(function (rk, i) {
      P(new T.DodecahedronGeometry(rk[2], 0), rk[0], rk[2] * 0.55, rk[1], i, i * 1.7, i * 0.6, rockCols[i % 2], S);
    });
    // --- 선인장 ---
    function cactus(cx, cz, s) {
      var gcol = 0x4fae5b, dcol = 0x3c8f4a;
      P(new T.CylinderGeometry(0.22 * s, 0.27 * s, 1.1 * s, 8), cx, 0.55 * s, cz, 0, 0, 0, gcol, S);
      P(new T.SphereGeometry(0.22 * s, 8, 6), cx, 1.1 * s, cz, 0, 0, 0, gcol, S);
      P(new T.CylinderGeometry(0.12 * s, 0.12 * s, 0.46 * s, 7), cx - 0.3 * s, 0.62 * s, cz, 0, 0, 0.95, dcol, S);
      P(new T.CylinderGeometry(0.11 * s, 0.11 * s, 0.4 * s, 7), cx + 0.28 * s, 0.78 * s, cz, 0, 0, -0.95, dcol, S);
      P(new T.SphereGeometry(0.08 * s, 6, 5), cx, 1.34 * s, cz, 0, 0, 0, 0xff6a8a, S);
    }
    cactus(-14.1, -5.4, 1.0); cactus(14.0, 5.6, 1.05); cactus(14.1, -5.2, 0.85); cactus(-14.2, 5.3, 0.9); cactus(-8.3, -9.0, 0.9); cactus(7.6, 9.1, 0.95);
    // --- 풀숲 ---
    for (var gi = 0; gi < 18; gi++) {
      var side = gi % 3;
      var gx = rand(-12, 12), gz = side === 0 ? -8.4 + rand(-0.3, 0.3) : side === 1 ? 8.4 + rand(-0.3, 0.3) : (gi % 2 ? 1 : -1) * (13.7 + rand(0, 0.4));
      if (side === 2) gz = rand(-7, 7);
      P(new T.ConeGeometry(0.16, 0.42, 5), gx, 0.21, gz, 0, gi, 0, gi % 2 ? 0x62b74e : 0x4a9a3e, S);
      P(new T.ConeGeometry(0.12, 0.32, 5), gx + 0.16, 0.16, gz + 0.08, 0, gi, 0, 0x4a9a3e, S);
    }

    // --- 엄폐 벽돌벽 ---
    G.walls = [];
    WALL_DEFS.forEach(function (wd) {
      var cx = wd[0], cz = wd[1], w = wd[2], d = wd[3];
      G.walls.push({ cx: cx, cz: cz, hx: w / 2, hz: d / 2 });
      var horiz = w >= d, len = horiz ? w : d;
      var n = Math.max(1, Math.round(len / 1.0)), seg = len / n;
      for (var row = 0; row < 2; row++) {
        for (var i = 0; i < n; i++) {
          var off = -len / 2 + seg * (i + 0.5);
          var bx = horiz ? cx + off : cx, bz = horiz ? cz : cz + off;
          var bw = horiz ? seg - 0.04 : w * (row ? 0.94 : 1);
          var bd = horiz ? d * (row ? 0.94 : 1) : seg - 0.04;
          var bh = 0.56;
          var col = row === 1 ? topCols[(i + (horiz ? 0 : 1)) % 3] : sandCols[(i * 2 + row) % 4];
          B(bw, bh, bd, bx, row * bh + bh / 2, bz, 0, col, S);
        }
      }
      B(w + 0.14, 0.1, d + 0.14, cx, 0.05, cz, 0, 0x9a5c34, S);
    });

    // 정적 지오메트리 전부 합치기 → 드로우콜 1
    var envMesh = new T.Mesh(mergeParts(S), VCMAT);
    scene.add(envMesh);

    // --- 나무 상자 (파괴 가능) — 상자별 병합 메시 1개 ---
    G.crates = [];
    CRATE_DEFS.forEach(function (cd) {
      var parts = [];
      B(0.94, 0.94, 0.94, 0, 0.49, 0, 0, 0xcf9355, parts);
      P(new T.BoxGeometry(0.92, 0.055, 0.17), 0, 0.985, 0, 0, Math.PI / 4, 0, 0xe4ad70, parts);
      P(new T.BoxGeometry(0.92, 0.055, 0.17), 0, 0.985, 0, 0, -Math.PI / 4, 0, 0xe4ad70, parts);
      B(1.01, 0.055, 1.01, 0, 0.95, 0, 0, 0x8a5a2e, parts);
      B(1.01, 0.1, 1.01, 0, 0.06, 0, 0, 0x8a5a2e, parts);
      var g = new T.Group(); g.position.set(cd[0], 0, cd[1]); scene.add(g);
      g.add(new T.Mesh(mergeParts(parts), VCMAT));
      G.crates.push({ cx: cd[0], cz: cd[1], hx: 0.5, hz: 0.5, hp: 75, maxHp: 75, alive: true, mesh: g, wob: 0 });
    });

    // --- 수풀 — 패치별 병합 메시 1개 (반투명·흔들림용 개별 재질) ---
    G.bushes = [];
    var bushCols = [0x4fc24f, 0x43b043, 0x5fd35a, 0x45a947];
    BUSH_DEFS.forEach(function (bd, bi) {
      var x = bd[0], z = bd[1], w = bd[2], d = bd[3];
      var nx = Math.max(1, Math.round(w / 0.95)), nz = Math.max(1, Math.round(d / 0.95));
      var mat = new T.MeshLambertMaterial({ color: bushCols[bi % bushCols.length], transparent: true, opacity: 1 });
      var parts = [];
      for (var ix = 0; ix < nx; ix++) for (var iz = 0; iz < nz; iz++) {
        var bx = -w / 2 + (ix + 0.5) * w / nx + rand(-0.12, 0.12);
        var bz = -d / 2 + (iz + 0.5) * d / nz + rand(-0.12, 0.12);
        var s = rand(0.86, 1.1);
        var geo = new T.IcosahedronGeometry(0.58, 1);
        var m4 = new T.Matrix4().compose(
          new T.Vector3(bx, 0.36 + rand(0, 0.1), bz),
          new T.Quaternion().setFromEuler(new T.Euler(0, Math.random() * 3, 0)),
          new T.Vector3((w / nx) * 1.14 * s, 0.86 * s, (d / nz) * 1.14 * s));
        geo.applyMatrix4(m4);
        parts.push({ geo: geo, color: 0xffffff });
      }
      var group = new T.Group(); group.position.set(x, 0, z); scene.add(group);
      group.add(new T.Mesh(mergeParts(parts), mat));
      G.bushes.push({ x: x, z: z, hx: w / 2, hz: d / 2, group: group, mat: mat, op: 1, wob: 0 });
    });

    buildMine();
  }

  function buildMine() {
    var g = new T.Group(); scene.add(g);
    var poolM = new T.MeshLambertMaterial({ color: 0x1fa3e6, emissive: 0x1fb8ff, emissiveIntensity: 0.6 });
    var coreM = new T.MeshLambertMaterial({ color: 0x55dcff, emissive: 0x2fd0ff, emissiveIntensity: 0.85 });
    var ringM = new T.MeshBasicMaterial({ color: 0x7ef0ff, transparent: true, opacity: 0.85, depthWrite: false });
    // 8각 석조 테 (병합 1메시)
    var stoneParts = [];
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 + Math.PI / 8;
      var px = Math.cos(a) * 1.3, pz = Math.sin(a) * 1.3, ry = a + Math.PI / 2;
      P(new T.BoxGeometry(0.98, 0.62, 0.52), px, 0.31, pz, 0, ry, 0, i % 2 ? 0x9092ac : 0x73758f, stoneParts);
      P(new T.BoxGeometry(1.02, 0.14, 0.58), px, 0.69, pz, 0, ry, 0, 0xb4b6cc, stoneParts);
    }
    g.add(new T.Mesh(mergeParts(stoneParts), VCMAT));
    // 빛나는 젬 웅덩이
    var pool = new T.Mesh(new T.CylinderGeometry(0.95, 0.95, 0.5, 20), poolM); pool.position.y = 0.25; g.add(pool);
    var core = new T.Mesh(new T.CylinderGeometry(0.56, 0.66, 0.58, 18), coreM); core.position.y = 0.29; g.add(core);
    var ring1 = new T.Mesh(new T.TorusGeometry(0.78, 0.05, 8, 28), ringM); ring1.rotation.x = Math.PI / 2; ring1.position.y = 0.56; g.add(ring1);
    var ring2 = new T.Mesh(new T.TorusGeometry(0.5, 0.035, 8, 22), ringM); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.68; g.add(ring2);
    // 수정 가시 (병합 1메시)
    var spk = [];
    for (var s = 0; s < 5; s++) {
      var sa = s * Math.PI * 2 / 5 + 0.4;
      P(new T.ConeGeometry(0.14, 0.46, 5), Math.cos(sa) * 1.02, 0.56, Math.sin(sa) * 1.02, -Math.sin(sa) * 0.35, 0, Math.cos(sa) * 0.35, 0xffffff, spk);
    }
    g.add(new T.Mesh(mergeParts(spk), coreM));
    // 발광 헤일로
    var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0x35c2ff, transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending }));
    halo.scale.set(4.6, 4.6, 1); halo.position.y = 0.8; g.add(halo);
    // 떠도는 장식 젬 3개
    var orbs = [];
    var orbGeo = new T.OctahedronGeometry(0.13, 0);
    for (var o = 0; o < 3; o++) { var om = new T.Mesh(orbGeo, coreM); g.add(om); orbs.push(om); }
    G.mineFx = { g: g, poolM: poolM, coreM: coreM, halo: halo, ring1: ring1, ring2: ring2, orbs: orbs };
  }

  var partGeoBox, partGeoOcta;

  function buildPools() {
    // 파티클
    partGeoBox = new T.BoxGeometry(1, 1, 1);
    partGeoOcta = new T.OctahedronGeometry(0.5, 0);
    for (var i = 0; i < 150; i++) {
      var pm = new T.Mesh(i % 2 ? partGeoBox : partGeoOcta, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      pm.visible = false; scene.add(pm);
      G.parts.push({ m: pm, on: false, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.14, g: 13, rx: 0, rz: 0 });
    }
    // 충격파 링
    var ringGeo = new T.RingGeometry(0.74, 1.0, 44);
    for (var r = 0; r < 28; r++) {
      var rm = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      rm.rotation.x = -Math.PI / 2; rm.visible = false; scene.add(rm);
      G.rings.push({ m: rm, on: false, t: 0, dur: 0.4, r0: 0.5, r1: 2, op: 0.8, delay: 0 });
    }
    // 빔
    var beamGeo = new T.BoxGeometry(1, 1, 1);
    for (var b = 0; b < 14; b++) {
      var bm = new T.Mesh(beamGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      bm.visible = false; scene.add(bm);
      G.beams.push({ m: bm, on: false, t: 0, dur: 0.2, op: 1, w: 0.12 });
    }
    // 폭탄 + 착지 위험 링
    var bombDark = LMat(0x2c2a36), bombBand = LMat(0xffa62e, { emissive: 0xd86a00, ei: 0.45 }), bombFuse = LMat(0xfff2a0, { emissive: 0xffd84a, ei: 1 });
    var sphGeo = new T.SphereGeometry(0.27, 12, 10), bandGeo = new T.TorusGeometry(0.275, 0.065, 8, 18);
    var dRingGeo = new T.RingGeometry(0.87, 1.0, 44);
    for (var bi = 0; bi < 26; bi++) {
      var bg = new T.Group();
      bg.add(new T.Mesh(sphGeo, bombDark));
      var band = new T.Mesh(bandGeo, bombBand); band.rotation.x = Math.PI / 2; bg.add(band);
      var cap = new T.Mesh(new T.CylinderGeometry(0.09, 0.1, 0.1, 8), bombBand); cap.position.y = 0.3; bg.add(cap);
      var fuse = new T.Mesh(new T.SphereGeometry(0.07, 8, 6), bombFuse); fuse.position.y = 0.41; bg.add(fuse);
      bg.visible = false; scene.add(bg);
      var ring = new T.Mesh(dRingGeo, new T.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.8, depthWrite: false, side: T.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.085; ring.visible = false; scene.add(ring);
      G.bombs.push({ m: bg, ring: ring, on: false, ringOn: false });
    }
    // 부메랑 수리검
    var shuS = new T.MeshLambertMaterial({ color: 0xd9e0ee, emissive: 0x55dcff, emissiveIntensity: 0.35 });
    var shuC = new T.MeshLambertMaterial({ color: 0x9ff4ff, emissive: 0x45e2ff, emissiveIntensity: 0.8 });
    var bladeGeo = new T.BoxGeometry(0.13, 0.42, 0.05), tipGeo = new T.ConeGeometry(0.085, 0.2, 4), hubGeo = new T.CylinderGeometry(0.1, 0.1, 0.08, 10);
    for (var si = 0; si < 8; si++) {
      var sg = new T.Group();
      for (var q = 0; q < 4; q++) {
        var arm = new T.Group(); arm.rotation.z = q * Math.PI / 2;
        var bl = new T.Mesh(bladeGeo, q % 2 ? shuC : shuS); bl.position.y = 0.22; arm.add(bl);
        var tp = new T.Mesh(tipGeo, shuC); tp.position.y = 0.5; tp.rotation.y = Math.PI / 4; arm.add(tp);
        sg.add(arm);
      }
      var hub = new T.Mesh(hubGeo, shuC); hub.rotation.x = Math.PI / 2; sg.add(hub);
      sg.rotation.x = Math.PI / 2; sg.visible = false; scene.add(sg);
      G.shurikens.push({ m: sg, on: false });
    }
    // 탄환 풀 (제트 물방울 / 볼트 전기구슬 / 임프 불씨)
    var shotSphere = new T.SphereGeometry(0.17, 8, 6);
    G.shotMats = {
      water: new T.MeshLambertMaterial({ color: 0x8feaff, emissive: 0x2fd0ff, emissiveIntensity: 0.95 }),
      orb: new T.MeshLambertMaterial({ color: 0xffe45a, emissive: 0xffb400, emissiveIntensity: 1.0 }),
      ember: new T.MeshLambertMaterial({ color: 0xffa040, emissive: 0xff5a14, emissiveIntensity: 1.0 })
    };
    for (var sj = 0; sj < 48; sj++) {
      var sg2 = new T.Group();
      var sMesh = new T.Mesh(shotSphere, G.shotMats.water);
      var sSp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0x7fe4ff, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending }));
      sSp.scale.set(1.5, 1.5, 1);
      sg2.add(sMesh); sg2.add(sSp); sg2.visible = false; scene.add(sg2);
      G.shots.push({ m: sg2, mesh: sMesh, sp: sSp, on: false, kind: 'water', x: 0, z: 0, dx: 0, dz: 1, ang: 0, spd: 12, range: 6, traveled: 0, dmg: 0, bounces: 0, hitR: 0.26, hitSet: {}, owner: null, team: 'blue', t: 0, y: 1.02 });
    }
    // 머즐/임팩트 섬광 스프라이트 풀
    for (var fl = 0; fl < 24; fl++) {
      var fsm = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
      fsm.visible = false; scene.add(fsm);
      G.flashes.push({ m: fsm, on: false, t: 0, dur: 0.08, s0: 1, op: 1 });
    }
    // 베기 아크 풀 (브릭 렌치 스윙)
    var slashGeo = new T.TorusGeometry(1.0, 0.075, 5, 22, Math.PI * 0.95);
    for (var sl = 0; sl < 5; sl++) {
      var slm = new T.Mesh(slashGeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      slm.visible = false; scene.add(slm);
      G.slashes.push({ m: slm, on: false, t: 0, dur: 0.2, ang: 0, x: 0, z: 0, r: 2.2, op: 0.9 });
    }
    // 국물 파동 풀 (미소)
    var waveArcGeo = new T.TorusGeometry(0.8, 0.14, 6, 16, Math.PI * 0.9);
    var waveArcGeo2 = new T.TorusGeometry(0.8, 0.06, 5, 16, Math.PI * 0.9);
    for (var wv = 0; wv < 8; wv++) {
      var wg = new T.Group();
      var wa = new T.Mesh(waveArcGeo, new T.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.92, depthWrite: false, blending: T.AdditiveBlending }));
      wa.rotation.x = Math.PI / 2;
      var wa2 = new T.Mesh(waveArcGeo2, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending }));
      wa2.rotation.x = Math.PI / 2; wa2.position.y = 0.06;
      var wsp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffe27a, transparent: true, opacity: 0.7, depthWrite: false, blending: T.AdditiveBlending }));
      wsp.scale.set(2.2, 2.2, 1); wsp.position.set(0, 0.15, 0.5);
      wg.add(wa); wg.add(wa2); wg.add(wsp);
      wg.visible = false; scene.add(wg);
      G.waves.push({ m: wg, on: false, x: 0, z: 0, dx: 0, dz: 1, ang: 0, spd: 13.0, range: 5.8, traveled: 0, t: 0, hitSet: {}, healSet: {}, owner: null, team: 'blue', dmg: 0, heal: 0 });
    }
    // 자석 블랙홀 풀 (볼트 궁극기)
    var vortexDiscGeo = new T.CircleGeometry(3.4, 36);
    var vortexRingGeo = new T.RingGeometry(2.9, 3.4, 40);
    var vortexRingGeo2 = new T.RingGeometry(1.2, 1.5, 32);
    for (var vx = 0; vx < 4; vx++) {
      var vg = new T.Group();
      var vdisc = new T.Mesh(vortexDiscGeo, new T.MeshBasicMaterial({ color: 0x3a1d8a, transparent: true, opacity: 0.5, depthWrite: false, side: T.DoubleSide }));
      vdisc.rotation.x = -Math.PI / 2; vdisc.position.y = 0.07;
      var vring = new T.Mesh(vortexRingGeo, new T.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.9, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      vring.rotation.x = -Math.PI / 2; vring.position.y = 0.1;
      var vring2 = new T.Mesh(vortexRingGeo2, new T.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      vring2.rotation.x = -Math.PI / 2; vring2.position.y = 0.12;
      var vcore = new T.Mesh(new T.SphereGeometry(0.42, 12, 10), new T.MeshBasicMaterial({ color: 0x5a2fd0 }));
      vcore.position.y = 0.7;
      var vhalo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0x9f6bff, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending }));
      vhalo.scale.set(3.2, 3.2, 1); vhalo.position.y = 0.8;
      vg.add(vdisc); vg.add(vring); vg.add(vring2); vg.add(vcore); vg.add(vhalo);
      vg.visible = false; scene.add(vg);
      G.vortexes.push({ m: vg, disc: vdisc, ring: vring, ring2: vring2, core: vcore, halo: vhalo, on: false, t: 0, dur: 1.9, x: 0, z: 0, R: 3.5, team: 'blue', owner: null, burst: false });
    }
    // 불꽃 인형 풀 (임프 궁극기)
    for (var dl = 0; dl < 6; dl++) {
      var dg = new T.Group();
      var dbody = new T.Mesh(new T.SphereGeometry(0.24, 10, 8), new T.MeshLambertMaterial({ color: 0xff8a2a, emissive: 0xff5a10, emissiveIntensity: 1.0 }));
      dbody.position.y = 0.95;
      var dflame = new T.Mesh(new T.ConeGeometry(0.2, 0.5, 7), new T.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.95 }));
      dflame.position.y = 1.38;
      var deyeL = new T.Mesh(new T.SphereGeometry(0.05, 6, 5), new T.MeshBasicMaterial({ color: 0x2a1210 })); deyeL.position.set(-0.09, 0.98, 0.2);
      var deyeR = new T.Mesh(new T.SphereGeometry(0.05, 6, 5), new T.MeshBasicMaterial({ color: 0x2a1210 })); deyeR.position.set(0.09, 0.98, 0.2);
      var dhalo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff9a2e, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending }));
      dhalo.scale.set(2.2, 2.2, 1); dhalo.position.y = 1.0;
      dg.add(dbody); dg.add(dflame); dg.add(deyeL); dg.add(deyeR); dg.add(dhalo);
      dg.visible = false; scene.add(dg);
      G.dolls.push({ m: dg, body: dbody, flame: dflame, halo: dhalo, on: false, x: 0, z: 0, t: 0, life: 6.0, team: 'blue', owner: null });
    }
    // 따끈한 국물 힐 장판 풀 (미소 궁극기)
    for (var zn = 0; zn < 3; zn++) {
      var zg = new T.Group();
      var zdisc = new T.Mesh(new T.CircleGeometry(2.5, 36), new T.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.36, depthWrite: false, side: T.DoubleSide }));
      zdisc.rotation.x = -Math.PI / 2; zdisc.position.y = 0.06;
      var zring = new T.Mesh(new T.RingGeometry(2.24, 2.5, 40), new T.MeshBasicMaterial({ color: 0x9df56a, transparent: true, opacity: 0.9, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      zring.rotation.x = -Math.PI / 2; zring.position.y = 0.09;
      var zring2 = new T.Mesh(new T.RingGeometry(0.8, 0.95, 28), new T.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.7, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      zring2.rotation.x = -Math.PI / 2; zring2.position.y = 0.1;
      var zhalo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffe27a, transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending }));
      zhalo.scale.set(6.5, 6.5, 1); zhalo.position.y = 0.7;
      zg.add(zdisc); zg.add(zring); zg.add(zring2); zg.add(zhalo);
      zg.visible = false; scene.add(zg);
      G.zones.push({ m: zg, disc: zdisc, ring: zring, ring2: zring2, halo: zhalo, on: false, t: 0, dur: 4.2, x: 0, z: 0, R: 2.4, team: 'blue', owner: null, tick: 0 });
    }
    // 젬
    var gemGeo = new T.OctahedronGeometry(0.36, 0);
    var gemMat = new T.MeshLambertMaterial({ color: 0x2bb4ff, emissive: 0x55e2ff, emissiveIntensity: 1.0 });
    var gemGlowMat = new T.SpriteMaterial({ map: glowTex, color: 0x6fe4ff, transparent: true, opacity: 0.85, depthWrite: false, blending: T.AdditiveBlending });
    var blobGeo = new T.PlaneGeometry(0.95, 0.95);
    for (var gi = 0; gi < 24; gi++) {
      var gm = new T.Mesh(gemGeo, gemMat);
      var sp = new T.Sprite(gemGlowMat); sp.scale.set(1.9, 1.9, 1); gm.add(sp);
      var blob = new T.Mesh(blobGeo, new T.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.36, depthWrite: false }));
      blob.rotation.x = -Math.PI / 2;
      gm.visible = false; blob.visible = false; scene.add(gm); scene.add(blob);
      G.gemPool.push({ mesh: gm, blob: blob, on: false });
    }
    // 데미지 숫자 DOM 풀 (#dmgPop · 상한 30개 고정 풀 → 프레임 중 생성/GC 0)
    for (var di = 0; di < 30; di++) {
      var el = document.createElement('div'); el.className = 'dmg'; dmgLayer.appendChild(el);
      G.dmgPool.push({ el: el, on: false, kind: '', val: 0 });
    }
    // 조준 헬퍼
    var arrow = new T.Mesh(new T.ConeGeometry(0.24, 0.52, 3), new T.MeshBasicMaterial({ color: 0xfff36b, transparent: true, opacity: 0.88, depthWrite: false }));
    arrow.rotation.order = 'YXZ'; arrow.rotation.x = Math.PI / 2; arrow.visible = false; scene.add(arrow);
    var mortarRing = new T.Mesh(new T.RingGeometry(0.9, 1.0, 44), new T.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.7, depthWrite: false, side: T.DoubleSide }));
    mortarRing.rotation.x = -Math.PI / 2; mortarRing.visible = false; scene.add(mortarRing);
    var mortarDot = new T.Mesh(new T.CircleGeometry(0.17, 16), new T.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.88, depthWrite: false }));
    mortarDot.rotation.x = -Math.PI / 2; mortarDot.visible = false; scene.add(mortarDot);
    aimHelpers = { arrow: arrow, mortarRing: mortarRing, mortarDot: mortarDot };
  }

  // ---------- 파티클 ----------
  function emit(x, y, z, o) {
    var p = null;
    for (var i = 0; i < G.parts.length; i++) { if (!G.parts[i].on) { p = G.parts[i]; break; } }
    if (!p) return;
    p.on = true; p.life = 0; p.max = o.life || 0.5;
    var a = Math.random() * Math.PI * 2, sp = (o.spd === undefined ? 3 : o.spd) * (0.4 + Math.random() * 0.8);
    p.vx = Math.cos(a) * sp + (o.vx || 0); p.vz = Math.sin(a) * sp + (o.vz || 0);
    p.vy = (o.up === undefined ? 3.5 : o.up) * (0.5 + Math.random() * 0.9);
    p.g = o.g === undefined ? 13 : o.g;
    p.size = (o.size || 0.15) * (0.65 + Math.random() * 0.7);
    p.rx = rand(-9, 9); p.rz = rand(-9, 9);
    p.m.material.color.setHex(o.color === undefined ? 0xffffff : o.color);
    p.m.material.opacity = 1;
    p.m.position.set(x + rand(-0.1, 0.1), y, z + rand(-0.1, 0.1));
    p.m.scale.setScalar(p.size); p.m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    p.m.visible = true;
  }
  function burst(x, y, z, o) {
    var n = o.n || 8;
    for (var i = 0; i < n; i++) {
      var col = o.colors ? o.colors[(Math.random() * o.colors.length) | 0] : o.color;
      emit(x, y, z, { color: col, spd: o.spd, up: o.up, g: o.g, size: o.size, life: o.life });
    }
  }
  function updateParts(dt) {
    for (var i = 0; i < G.parts.length; i++) {
      var p = G.parts[i]; if (!p.on) continue;
      p.life += dt; if (p.life >= p.max) { p.on = false; p.m.visible = false; continue; }
      p.vy -= p.g * dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      if (p.m.position.y < 0.07 && p.vy < 0) { p.m.position.y = 0.07; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
      p.m.rotation.x += p.rx * dt; p.m.rotation.z += p.rz * dt;
      var k = p.life / p.max;
      p.m.scale.setScalar(p.size * (1 - k * 0.55));
      if (k > 0.6) p.m.material.opacity = 1 - (k - 0.6) / 0.4;
    }
  }

  // ---------- 링 ----------
  function spawnRing(x, z, o) {
    for (var i = 0; i < G.rings.length; i++) {
      var r = G.rings[i]; if (r.on) continue;
      r.on = true; r.t = 0; r.dur = o.dur || 0.4; r.r0 = o.r0 || 0.4; r.r1 = o.r1 || 2; r.op = o.op === undefined ? 0.8 : o.op; r.delay = o.delay || 0;
      r.m.material.color.setHex(o.color === undefined ? 0xffffff : o.color);
      r.m.position.set(x, o.y === undefined ? 0.075 : o.y, z);
      r.m.scale.setScalar(r.r0); r.m.material.opacity = 0; r.m.visible = false;
      return r;
    }
  }
  function updateRings(dt) {
    for (var i = 0; i < G.rings.length; i++) {
      var r = G.rings[i]; if (!r.on) continue;
      if (r.delay > 0) { r.delay -= dt; continue; }
      r.m.visible = true; r.t += dt;
      var k = Math.min(1, r.t / r.dur), e = 1 - (1 - k) * (1 - k);
      r.m.scale.setScalar(lerp(r.r0, r.r1, e));
      r.m.material.opacity = r.op * (1 - k * k);
      if (k >= 1) { r.on = false; r.m.visible = false; }
    }
  }

  // ---------- 빔 ----------
  var _bt = new T.Vector3();
  function spawnBeam(x1, y1, z1, x2, y2, z2, o) {
    for (var i = 0; i < G.beams.length; i++) {
      var b = G.beams[i]; if (b.on) continue;
      b.on = true; b.t = 0; b.dur = o.dur || 0.2; b.op = o.op === undefined ? 1 : o.op; b.w = o.w || 0.12;
      var dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      b.m.material.color.setHex(o.color === undefined ? 0xffffff : o.color);
      b.m.material.opacity = b.op;
      b.m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
      b.m.lookAt(_bt.set(x2, y2, z2));
      b.m.scale.set(b.w, b.w, len + 0.01);
      b.m.visible = true;
      return b;
    }
  }
  function updateBeams(dt) {
    for (var i = 0; i < G.beams.length; i++) {
      var b = G.beams[i]; if (!b.on) continue;
      b.t += dt; var k = b.t / b.dur;
      if (k >= 1) { b.on = false; b.m.visible = false; continue; }
      b.m.material.opacity = b.op * (1 - k);
      b.m.scale.x = b.w * (1 - k * 0.65); b.m.scale.y = b.w * (1 - k * 0.65);
    }
  }

  // ---------- 머즐·임팩트 섬광 ----------
  function spawnFlash(x, y, z, color, size, dur, op) {
    for (var i = 0; i < G.flashes.length; i++) {
      var f = G.flashes[i]; if (f.on) continue;
      f.on = true; f.t = 0; f.dur = dur || 0.08; f.s0 = size || 0.8; f.op = op === undefined ? 1 : op;
      f.m.material.color.setHex(color === undefined ? 0xffffff : color);
      f.m.material.opacity = f.op;
      f.m.position.set(x, y, z); f.m.scale.setScalar(f.s0); f.m.visible = true;
      return f;
    }
  }
  function updateFlashes(dt) {
    for (var i = 0; i < G.flashes.length; i++) {
      var f = G.flashes[i]; if (!f.on) continue;
      f.t += dt; var k = f.t / f.dur;
      if (k >= 1) { f.on = false; f.m.visible = false; continue; }
      f.m.scale.setScalar(f.s0 * (0.65 + k * 1.25));
      f.m.material.opacity = f.op * (1 - k) * (1 - k);
    }
  }

  // ---------- 베기 아크 ----------
  function spawnSlash(x, z, ang, r, color, op) {
    for (var i = 0; i < G.slashes.length; i++) {
      var s = G.slashes[i]; if (s.on) continue;
      s.on = true; s.t = 0; s.dur = 0.2; s.ang = ang; s.r = r; s.op = op === undefined ? 0.9 : op;
      s.m.material.color.setHex(color === undefined ? 0x9fe4ff : color);
      s.m.position.set(x, 0.35, z); s.m.rotation.set(0, 0, 0); s.m.rotation.order = 'YXZ';
      s.m.visible = true; return s;
    }
  }
  function updateSlashes(dt) {
    for (var i = 0; i < G.slashes.length; i++) {
      var s = G.slashes[i]; if (!s.on) continue;
      s.t += dt; var k = s.t / s.dur;
      if (k >= 1) { s.on = false; s.m.visible = false; continue; }
      var e = 1 - (1 - k) * (1 - k);
      var sc = s.r * (0.45 + 0.62 * e);
      s.m.scale.set(sc, sc, 1);
      s.m.rotation.x = Math.PI / 2; s.m.rotation.y = s.ang + (e - 0.5) * 0.9;
      s.m.material.opacity = s.op * (1 - k);
    }
  }
  function hitSpark(x, y, z, kind) {
    var col = kind === 'orb' ? 0xffe14a : (kind === 'ember' ? 0xff9a2e : 0x8feaff);
    spawnFlash(x, y, z, kind === 'ember' ? 0xffb040 : (kind === 'orb' ? 0xfff07a : 0x9feaff), 0.95, 0.1, 0.95);
    burst(x, y, z, { n: 5, colors: [col, 0xffffff], spd: 3.4, up: 2.0, g: 8, size: 0.1, life: 0.28 });
  }

  // ---------- 탄환 (제트 물방울 / 볼트 전기구슬 / 임프 불씨) ----------
  function spawnShot(f, ang, o) {
    for (var i = 0; i < G.shots.length; i++) {
      var s = G.shots[i]; if (s.on) continue;
      var dx = Math.sin(ang), dz = Math.cos(ang);
      s.on = true; s.kind = o.kind; s.owner = f; s.team = f.team; s.ang = ang; s.dx = dx; s.dz = dz;
      s.x = f.x + dx * 0.62; s.z = f.z + dz * 0.62; s.y = 1.02; s.spd = o.spd; s.range = o.range; s.dmg = o.dmg;
      s.traveled = 0; s.bounces = o.bounces || 0; s.hitR = o.hitR || 0.26; s.hitSet = {}; s.t = 0; s.crateHit = false;
      var size = o.size || 0.17;
      s.mesh.material = G.shotMats[o.kind] || G.shotMats.water;
      s.mesh.scale.set(size / 0.17, size / 0.17, (size / 0.17) * (o.kind === 'water' ? 2.2 : 1.25));
      s.sp.material.color.setHex(o.kind === 'water' ? 0x7fe4ff : (o.kind === 'orb' ? 0xffe14a : 0xff9a2e));
      s.sp.scale.setScalar(o.kind === 'orb' ? 2.5 : 1.6);
      s.m.rotation.y = ang;
      s.m.position.set(s.x, s.y, s.z); s.m.visible = true;
      return s;
    }
  }
  function killShot(s) { s.on = false; s.m.visible = false; }
  function updateShots(dt) {
    for (var i = 0; i < G.shots.length; i++) {
      var s = G.shots[i]; if (!s.on) continue;
      s.t += dt;
      var step = s.spd * dt;
      var nx = s.x + s.dx * step, nz = s.z + s.dz * step;
      var dead = false, bounced = false;
      if (nx < -12.15 || nx > 12.15) { nx = clamp(nx, -12.15, 12.15); if (s.bounces > 0) { s.bounces--; s.dx *= -1; bounced = true; } else dead = true; }
      if (nz < -6.9 || nz > 6.9) { nz = clamp(nz, -6.9, 6.9); if (s.bounces > 0) { s.bounces--; s.dz *= -1; bounced = true; } else dead = true; }
      if (!dead) {
        for (var w = 0; w < G.walls.length; w++) {
          var wl = G.walls[w];
          if (Math.abs(nx - wl.cx) < wl.hx + 0.12 && Math.abs(nz - wl.cz) < wl.hz + 0.12) {
            if (s.bounces > 0) {
              s.bounces--; bounced = true;
              var penX = wl.hx + 0.12 - Math.abs(nx - wl.cx), penZ = wl.hz + 0.12 - Math.abs(nz - wl.cz);
              if (penX < penZ) { s.dx *= -1; nx = wl.cx + (nx < wl.cx ? -1 : 1) * (wl.hx + 0.12); }
              else { s.dz *= -1; nz = wl.cz + (nz < wl.cz ? -1 : 1) * (wl.hz + 0.12); }
            } else dead = true;
            break;
          }
        }
      }
      if (!dead) {
        for (var c = 0; c < G.crates.length; c++) {
          var cr = G.crates[c]; if (!cr.alive) continue;
          if (Math.abs(nx - cr.cx) < cr.hx + 0.12 && Math.abs(nz - cr.cz) < cr.hz + 0.12) {
            hurtCrate(cr, s.dmg * 0.75, s.owner);
            if (s.bounces > 0) {
              s.bounces--; bounced = true;
              var cpenX = cr.hx + 0.12 - Math.abs(nx - cr.cx), cpenZ = cr.hz + 0.12 - Math.abs(nz - cr.cz);
              if (cpenX < cpenZ) { s.dx *= -1; nx = cr.cx + (nx < cr.cx ? -1 : 1) * (cr.hx + 0.12); }
              else { s.dz *= -1; nz = cr.cz + (nz < cr.cz ? -1 : 1) * (cr.hz + 0.12); }
            } else dead = true;
            break;
          }
        }
      }
      if (!dead && nx * nx + nz * nz < 1.62 * 1.62) { if (s.bounces > 0) { s.bounces--; bounced = true; var md = Math.sqrt(nx * nx + nz * nz) || 1; nx = nx / md * 1.62; nz = nz / md * 1.62; } else dead = true; }
      s.x = nx; s.z = nz; s.traveled += step;
      if (bounced) {
        s.ang = Math.atan2(s.dx, s.dz); s.m.rotation.y = s.ang;
        spawnFlash(s.x, s.y, s.z, s.kind === 'orb' ? 0xffe14a : 0xffffff, 1.1, 0.09, 0.9);
        burst(s.x, s.y, s.z, { n: 4, colors: [s.kind === 'orb' ? 0xffe14a : 0xffffff, 0xffffff], spd: 2.6, up: 1.6, g: 8, size: 0.09, life: 0.24 });
      }
      if (dead) { hitSpark(s.x, s.y, s.z, s.kind); killShot(s); continue; }
      if (s.traveled >= s.range) { killShot(s); continue; }
      for (var j = 0; j < G.fighters.length; j++) {
        var e = G.fighters[j]; if (!e.alive || e.team === s.team) continue;
        if (s.hitSet[e.uid]) continue;
        var ddx = e.x - s.x, ddz = e.z - s.z, rr = e.def.radius + s.hitR;
        if (ddx * ddx + ddz * ddz < rr * rr) {
          s.hitSet[e.uid] = 1;
          hitSpark(s.x, s.y, s.z, s.kind);
          if (s.kind === 'orb') {
            damage(e, s.dmg, s.owner, { ang: s.ang, knock: 2.6, weight: 0.045 });
            var chained = null, cd2 = 2.5;
            for (var q = 0; q < G.fighters.length; q++) {
              var e2 = G.fighters[q]; if (!e2.alive || e2.team === s.team || e2 === e) continue;
              var dd2 = dist2(e2.x, e2.z, e.x, e.z); if (dd2 < cd2) { cd2 = dd2; chained = e2; }
            }
            if (chained) {
              spawnBeam(e.x, 1.06, e.z, chained.x, 1.06, chained.z, { w: 0.09, color: 0xffe14a, dur: 0.16, op: 0.95 });
              damage(chained, 30, s.owner, { ang: Math.atan2(chained.x - e.x, chained.z - e.z), knock: 1.2, weight: 0.02 });
            }
          } else if (s.kind === 'ember') {
            damage(e, s.dmg, s.owner, { ang: s.ang, knock: 1.4, weight: 0.018 });
          } else {
            damage(e, s.dmg, s.owner, { ang: s.ang, knock: 1.8, weight: 0.02 });
          }
          killShot(s);
          break;
        }
      }
      if (!s.on) continue;
      s.m.position.set(s.x, s.y + Math.sin(s.t * 22 + i) * 0.02, s.z);
      if (s.kind === 'orb' && Math.random() < dt * 26) emit(s.x, s.y, s.z, { color: 0xffe14a, spd: 0.4, up: 0.4, g: 0, size: 0.09, life: 0.2 });
      else if (s.kind === 'ember' && Math.random() < dt * 26) emit(s.x, s.y, s.z, { color: 0xff8a2e, spd: 0.4, up: 0.4, g: 0, size: 0.09, life: 0.2 });
      else if (s.kind === 'water' && Math.random() < dt * 14) emit(s.x, s.y, s.z, { color: 0x9fe8ff, spd: 0.3, up: 0.3, g: 0, size: 0.07, life: 0.18 });
    }
  }

  // ---------- 회복 ----------
  function healFighter(f, amount, source) {
    if (!f.alive) return 0;
    amount = Math.max(1, Math.round(amount));
    var before = f.hp; f.hp = Math.min(f.maxHp, f.hp + amount);
    var actual = Math.round(f.hp - before);
    if (actual <= 0) return 0;
    spawnDmgText(f.x, (f.rig.topY || 2.2) - 0.05, f.z, actual, 'heal');
    spawnRing(f.x, f.z, { r0: 0.3, r1: 1.25, dur: 0.32, color: 0x8dffb0, op: 0.85 });
    spawnFlash(f.x, 1.1, f.z, 0x8dffb0, 1.3, 0.16, 0.85);
    burst(f.x, 1.0, f.z, { n: 4, colors: [0x8dffb0, 0xfff6b0], spd: 1.4, up: 2.4, g: 3, size: 0.1, life: 0.5 });
    if (source && source.isHuman) AU.sfx('heal');
    return actual;
  }

  // ---------- 국물 파동 (미소 기본) ----------
  function spawnWave(f, ang) {
    var def = f.def;
    for (var i = 0; i < G.waves.length; i++) {
      var w = G.waves[i]; if (w.on) continue;
      var dx = Math.sin(ang), dz = Math.cos(ang);
      w.on = true; w.owner = f; w.team = f.team; w.ang = ang; w.dx = dx; w.dz = dz;
      w.x = f.x + dx * 0.5; w.z = f.z + dz * 0.5; w.spd = 13.0; w.range = def.range; w.traveled = 0; w.t = 0;
      w.hitSet = {}; w.healSet = {}; w.dmg = def.dmg; w.heal = def.heal;
      w.m.position.set(w.x, 0.62, w.z); w.m.rotation.y = ang; w.m.scale.set(1, 1, 1); w.m.visible = true;
      return w;
    }
  }
  function updateWaves(dt) {
    for (var i = 0; i < G.waves.length; i++) {
      var w = G.waves[i]; if (!w.on) continue;
      w.t += dt;
      var step = w.spd * dt;
      w.x += w.dx * step; w.z += w.dz * step; w.traveled += step;
      var k = w.traveled / w.range;
      var sc = 1 + k * 0.35;
      w.m.scale.set(sc, 1, sc);
      w.m.position.set(w.x, 0.62, w.z);
      w.m.rotation.y = w.ang + Math.sin(w.t * 18) * 0.04;
      for (var j = 0; j < G.fighters.length; j++) {
        var e = G.fighters[j]; if (!e.alive) continue;
        var d = dist2(e.x, e.z, w.x, w.z), rr = 1.25 + e.def.radius;
        if (d > rr) continue;
        if (e.team === w.team) {
          if (!w.healSet[e.uid]) { w.healSet[e.uid] = 1; healFighter(e, w.heal, w.owner); }
        } else if (!w.hitSet[e.uid]) {
          w.hitSet[e.uid] = 1;
          damage(e, w.dmg, w.owner, { ang: w.ang, knock: 2.6, weight: 0.035 });
        }
      }
      for (var c = 0; c < G.crates.length; c++) {
        var cr = G.crates[c]; if (!cr.alive) continue;
        if (dist2(cr.cx, cr.cz, w.x, w.z) < 1.3 && !w.hitSet['c' + c]) { w.hitSet['c' + c] = 1; hurtCrate(cr, 70, w.owner); }
      }
      if (Math.random() < dt * 30) emit(w.x + rand(-0.5, 0.5), 0.7, w.z + rand(-0.5, 0.5), { color: Math.random() < 0.5 ? 0xffe27a : 0xfff3c0, spd: 0.6, up: 1.6, g: 3, size: 0.11, life: 0.35 });
      if (w.traveled >= w.range) { w.on = false; w.m.visible = false; }
    }
  }

  // ---------- 자석 블랙홀 (볼트 궁극기) ----------
  function spawnVortex(owner, x, z, team) {
    for (var i = 0; i < G.vortexes.length; i++) {
      var v = G.vortexes[i]; if (v.on) continue;
      v.on = true; v.t = 0; v.dur = 1.9; v.x = clamp(x, -11.5, 11.5); v.z = clamp(z, -6.4, 6.4); v.R = 3.5; v.team = team; v.owner = owner; v.burst = false;
      v.m.position.set(v.x, 0, v.z); v.m.visible = true; v.m.scale.setScalar(0.2);
      return v;
    }
  }
  function updateVortexes(dt) {
    for (var i = 0; i < G.vortexes.length; i++) {
      var v = G.vortexes[i]; if (!v.on) continue;
      v.t += dt;
      var gk = Math.min(1, v.t / 0.22);
      v.m.scale.setScalar(0.2 + 0.8 * gk);
      v.ring.rotation.z = v.t * 5; v.ring2.rotation.z = -v.t * 8;
      v.core.position.y = 0.7 + Math.sin(v.t * 12) * 0.08;
      v.halo.scale.setScalar(3.0 + Math.sin(v.t * 10) * 0.4);
      v.disc.material.opacity = 0.35 + 0.15 * Math.sin(v.t * 9);
      if (v.t < 1.25) {
        for (var j = 0; j < G.fighters.length; j++) {
          var e = G.fighters[j]; if (!e.alive || e.team === v.team || e.dash) continue;
          var dx = v.x - e.x, dz = v.z - e.z, d = Math.sqrt(dx * dx + dz * dz);
          if (d > v.R || d < 0.3) continue;
          var pull = Math.min((2.6 + (v.R - d) * 1.5) * dt, d - 0.3);
          e.x += dx / d * pull; e.z += dz / d * pull;
          resolveCollisions(e);
          if (Math.random() < dt * 16) emit(e.x + rand(-0.3, 0.3), 0.3 + Math.random() * 0.9, e.z + rand(-0.3, 0.3), { color: 0x9f6bff, spd: 0, up: 0.2, g: 0, size: 0.1, life: 0.25, vx: dx / d * 2.4, vz: dz / d * 2.4 });
        }
        if (Math.random() < dt * 26) { var a = Math.random() * 6.283, rr = rand(1.2, 3.2); emit(v.x + Math.cos(a) * rr, 0.2, v.z + Math.sin(a) * rr, { color: 0x7fe8ff, spd: 0, up: 0.3, g: 0, size: 0.11, life: 0.35, vx: -Math.cos(a) * 3.4, vz: -Math.sin(a) * 3.4 }); }
      } else if (!v.burst) {
        v.burst = true;
        spawnRing(v.x, v.z, { r0: 0.5, r1: 3.1, dur: 0.36, color: 0x9fd8ff, op: 0.95 });
        spawnRing(v.x, v.z, { r0: 0.3, r1: 2.2, dur: 0.28, color: 0xffffff, op: 0.9 });
        spawnFlash(v.x, 0.9, v.z, 0xc9a8ff, 4.6, 0.2, 0.9);
        burst(v.x, 0.6, v.z, { n: 16, colors: [0x9f6bff, 0x7fe8ff, 0xffffff, 0xffe14a], spd: 5.2, up: 3.0, g: 8, size: 0.17, life: 0.5 });
        AU.sfx('explode');
        for (var q = 0; q < G.fighters.length; q++) {
          var e2 = G.fighters[q]; if (!e2.alive || e2.team === v.team) continue;
          var d2 = dist2(e2.x, e2.z, v.x, v.z);
          if (d2 < 2.8 + e2.def.radius * 0.5) damage(e2, 70, v.owner, { ang: Math.atan2(e2.x - v.x, e2.z - v.z), knock: 0.8, stun: 1.05, big: true, weight: 0.05 });
        }
        if (nearPlayer(v) && v.owner && v.owner.isHuman) addShake(0.35);
      }
      if (v.t >= v.dur) { v.on = false; v.m.visible = false; }
    }
  }

  // ---------- 불꽃 인형 (임프 궁극기) ----------
  function spawnDoll(owner, team, x, z) {
    for (var i = 0; i < G.dolls.length; i++) {
      var dl = G.dolls[i]; if (dl.on) continue;
      dl.on = true; dl.x = clamp(x, -12, 12); dl.z = clamp(z, -6.75, 6.75); dl.t = 0; dl.life = 6.0; dl.team = team; dl.owner = owner;
      dl.halo.material.color.setHex(team === 'blue' ? 0xff9a2e : 0xff6a4a);
      dl.body.material.color.setHex(team === 'blue' ? 0xff8a2a : 0xff6a4a);
      dl.m.position.set(dl.x, 0, dl.z); dl.m.visible = true;
      return dl;
    }
  }
  function updateDolls(dt) {
    for (var i = 0; i < G.dolls.length; i++) {
      var dl = G.dolls[i]; if (!dl.on) continue;
      dl.t += dt;
      var best = null, bd = 99;
      for (var j = 0; j < G.fighters.length; j++) {
        var e = G.fighters[j]; if (!e.alive || e.team === dl.team) continue;
        var d = dist2(e.x, e.z, dl.x, dl.z); if (d < bd) { bd = d; best = e; }
      }
      if (best) {
        var dx = best.x - dl.x, dz = best.z - dl.z, dlen = Math.sqrt(dx * dx + dz * dz) || 1;
        var step = 6.1 * dt;
        var nx = dl.x + dx / dlen * step, nz = dl.z + dz / dlen * step;
        if (!hitObstaclePoint(nx, nz, 0.28)) { dl.x = nx; dl.z = nz; }
        else { dl.x += (-dz / dlen) * step * 0.85; dl.z += (dx / dlen) * step * 0.85; }
      }
      dl.x = clamp(dl.x, -12, 12); dl.z = clamp(dl.z, -6.75, 6.75);
      dl.m.position.set(dl.x, Math.sin(dl.t * 12 + i) * 0.06, dl.z);
      dl.flame.scale.set(1, 1 + Math.sin(dl.t * 20 + i) * 0.2, 1);
      if (Math.random() < dt * 30) emit(dl.x, 1.05, dl.z, { color: 0xff9a2e, spd: 0.5, up: 1.2, g: 2, size: 0.1, life: 0.3 });
      var boom = dl.t >= dl.life;
      if (!boom && best) { if (bd < best.def.radius + 0.62) boom = true; }
      if (boom) {
        dl.on = false; dl.m.visible = false;
        var R = 1.9, team = dl.team, owner = dl.owner, ox = dl.x, oz = dl.z;
        AU.sfx('doll_boom');
        addShake(proximityShake(ox, oz, 0.42, 6));
        spawnRing(ox, oz, { r0: 0.4, r1: R * 1.05, dur: 0.32, color: 0xffb03a, op: 0.95 });
        spawnRing(ox, oz, { r0: 0.2, r1: R * 0.7, dur: 0.24, color: 0xfff3c0, op: 0.9 });
        spawnFlash(ox, 0.9, oz, 0xffb040, 3.2, 0.16, 0.95);
        burst(ox, 0.5, oz, { n: 12, colors: [0xffd24a, 0xff7a2a, 0xfff3c0], spd: 5.2, up: 3.8, g: 13, size: 0.16, life: 0.5 });
        for (var q = 0; q < G.fighters.length; q++) {
          var e2 = G.fighters[q]; if (!e2.alive || e2.team === team) continue;
          if (dist2(e2.x, e2.z, ox, oz) < R + e2.def.radius * 0.5) damage(e2, 120, owner, { ang: Math.atan2(e2.x - ox, e2.z - oz), knock: 4.2, big: true, weight: 0.045 });
        }
        for (var c = 0; c < G.crates.length; c++) { var cr = G.crates[c]; if (cr.alive && dist2(cr.cx, cr.cz, ox, oz) < R + 0.4) hurtCrate(cr, 130, owner); }
      }
    }
  }

  // ---------- 따끈한 국물 힐 장판 (미소 궁극기) ----------
  function spawnZone(owner, team, x, z) {
    for (var i = 0; i < G.zones.length; i++) {
      var zn = G.zones[i]; if (zn.on) continue;
      zn.on = true; zn.t = 0; zn.dur = 4.2; zn.x = clamp(x, -11.6, 11.6); zn.z = clamp(z, -6.4, 6.4); zn.R = 2.4; zn.team = team; zn.owner = owner; zn.tick = 0;
      zn.m.position.set(zn.x, 0, zn.z); zn.m.visible = true; zn.m.scale.setScalar(0.3);
      return zn;
    }
  }
  function updateZones(dt) {
    for (var i = 0; i < G.zones.length; i++) {
      var zn = G.zones[i]; if (!zn.on) continue;
      zn.t += dt;
      var gk = Math.min(1, zn.t / 0.25);
      zn.m.scale.setScalar(0.3 + 0.7 * gk + Math.sin(zn.t * 5) * 0.015);
      zn.ring.rotation.z = zn.t * 1.6; zn.ring2.rotation.z = -zn.t * 2.4;
      zn.disc.material.opacity = 0.28 + 0.1 * Math.sin(zn.t * 6);
      zn.halo.material.opacity = 0.4 + 0.15 * Math.sin(zn.t * 4);
      zn.tick -= dt;
      var doTick = zn.tick <= 0;
      if (doTick) zn.tick = 0.55;
      for (var j = 0; j < G.fighters.length; j++) {
        var e = G.fighters[j]; if (!e.alive) continue;
        if (e.team !== zn.team) continue;
        if (dist2(e.x, e.z, zn.x, zn.z) < zn.R + e.def.radius * 0.3) {
          e.inZoneT = 0.25;
          if (doTick) healFighter(e, 26, zn.owner);
        }
      }
      if (Math.random() < dt * 26) { var a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * zn.R; emit(zn.x + Math.cos(a) * rr, 0.15, zn.z + Math.sin(a) * rr, { color: Math.random() < 0.5 ? 0xffe27a : 0x8dffb0, spd: 0.2, up: 1.6, g: -1, size: 0.1, life: 0.55 }); }
      if (zn.t >= zn.dur) { zn.on = false; zn.m.visible = false; }
    }
  }

  // ============================================================
  //  파이터
  // ============================================================
  function mergeSimpleGeos(geos) {
    var pos = [], nor = [], idx = [], offset = 0;
    for (var p = 0; p < geos.length; p++) {
      var g = geos[p], pa = g.attributes.position.array, na = g.attributes.normal.array;
      for (var i = 0; i < pa.length; i++) { pos.push(pa[i]); nor.push(na[i]); }
      var n = pa.length / 3;
      if (g.index) { var ia = g.index.array; for (var k = 0; k < ia.length; k++) idx.push(ia[k] + offset); }
      else for (var k2 = 0; k2 < n; k2++) idx.push(k2 + offset);
      offset += n; g.dispose();
    }
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setIndex(idx);
    return out;
  }
  function makeRingMarker(color, kind) {
    var g = new T.Group();
    var me = kind === 'me';
    var ringR = me ? 0.7 : 0.62, tube = me ? 0.06 : 0.055;
    var ring = new T.Mesh(new T.TorusGeometry(ringR, tube, 8, 32), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.96, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.07; g.add(ring);
    var ring2 = new T.Mesh(new T.TorusGeometry(me ? 0.55 : 0.5, me ? 0.028 : 0.02, 6, 26), new T.MeshBasicMaterial({ color: me ? 0xffffff : color, transparent: true, opacity: me ? 0.95 : 0.55, depthWrite: false }));
    ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.075; g.add(ring2);
    var disc = new T.Mesh(new T.CircleGeometry(ringR - 0.02, 28), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: me ? 0.2 : 0.15, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05; g.add(disc);
    // 적 마커 눈금 4개 → 지오메트리 병합으로 1 드로우콜
    if (kind === 'enemy') {
      var tickGeos = [];
      for (var i = 0; i < 4; i++) {
        var a = i * Math.PI / 2 + Math.PI / 4;
        var tg = new T.BoxGeometry(0.2, 0.03, 0.075);
        var tm = new T.Matrix4().compose(
          new T.Vector3(Math.cos(a) * (ringR + 0.13), 0.07, Math.sin(a) * (ringR + 0.13)),
          new T.Quaternion().setFromEuler(new T.Euler(0, -a, 0)),
          new T.Vector3(1, 1, 1));
        tg.applyMatrix4(tm); tickGeos.push(tg);
      }
      g.add(new T.Mesh(mergeSimpleGeos(tickGeos), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.95, depthWrite: false })));
    }
    return g;
  }
  function makeShadow(scale) {
    var s = new T.Mesh(new T.PlaneGeometry(1.75 * scale, 1.75 * scale), new T.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.44, depthWrite: false }));
    s.rotation.x = -Math.PI / 2; s.position.y = 0.036; return s;
  }

  function makeFighter(heroId, team, slot, isHuman) {
    var def = HERO[heroId];
    var f = {
      uid: G.uid++, heroId: heroId, def: def, team: team, slot: slot, isHuman: !!isHuman,
      maxHp: def.maxHp, hp: def.maxHp, x: 0, z: 0, kx: 0, kz: 0, pcMoveX: 0, pcMoveZ: 0,
      ang: team === 'blue' ? Math.PI / 2 : -Math.PI / 2, aimAng: 0,
      alive: true, respawnT: 0, invulnT: 0, gems: 0, ult: 0, ammo: def.ammoMax, reloadT: 0, fireCd: 0, kills: 0, dmgDealt: 0,
      atkT: -1, atkDur: def.atkDur, ultAnimT: -1, ultAnimDur: 0.9, stunT: 0, stealthT: 0, stealthBonus: 0,
      overdriveT: 0, inZoneT: 0, hopY: 0, hopV: 0, popT: 0, dashFxT: 0,
      flashT: 0, lastAttackT: -99, lastHurtT: -99, dash: null, railCharge: null, phase: Math.random() * 6,
      bot: { thinkT: Math.random() * 0.15, tx: 0, tz: 0, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rand(0.6, 2), target: null, mode: 'mine', aimErr: 0, stuckT: 0, lx: 0, lz: 0, orbAng: undefined },
      _lastHp: -1, _lastGems: -1, _lastVis: null, _lastAmmo: -1, _lastReloadStep: -1
    };
    f.aimAng = f.ang;
    f.root = new T.Group(); scene.add(f.root);
    f.shadow = makeShadow(1); f.root.add(f.shadow);
    f.marker = makeRingMarker(isHuman ? 0x2ff5ff : (team === 'blue' ? 0x3fa0ff : 0xff4238), isHuman ? 'me' : (team === 'blue' ? 'ally' : 'enemy')); f.root.add(f.marker);
    // 궁극기 완충 시그널: 발밑 금빛 링 + 회전 아크 (플레이어 전용)
    if (isHuman) {
      var ug = new T.Group();
      var uMat1 = new T.MeshBasicMaterial({ color: 0xff8a00, transparent: true, opacity: 0.95, depthWrite: false });
      var uMat2 = new T.MeshBasicMaterial({ color: 0xfffbe0, transparent: true, opacity: 0.95, depthWrite: false });
      var uMat3 = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
      var ur1 = new T.Mesh(new T.TorusGeometry(0.92, 0.055, 6, 30), uMat1); ur1.rotation.x = Math.PI / 2; ur1.position.y = 0.085;
      var ur0 = new T.Mesh(new T.TorusGeometry(0.92, 0.022, 5, 30), uMat3); ur0.rotation.x = Math.PI / 2; ur0.position.y = 0.088;
      var uMat4 = new T.MeshBasicMaterial({ map: glowTex, color: 0xffc93a, transparent: true, opacity: 0.4, depthWrite: false, blending: T.AdditiveBlending });
      var uGlow = new T.Mesh(new T.PlaneGeometry(3.1, 3.1), uMat4); uGlow.rotation.x = -Math.PI / 2; uGlow.position.y = 0.062;
      var uspin = new T.Group(); uspin.position.y = 0.09;
      var uArcGeo = new T.TorusGeometry(1.14, 0.042, 5, 16, Math.PI * 0.5);
      for (var ua = 0; ua < 2; ua++) {
        var uwrap = new T.Group(); uwrap.rotation.y = ua * Math.PI;
        var uarc = new T.Mesh(uArcGeo, uMat2); uarc.rotation.x = Math.PI / 2; uwrap.add(uarc); uspin.add(uwrap);
      }
      ug.add(uGlow); ug.add(ur1); ug.add(ur0); ug.add(uspin); ug.visible = false; f.root.add(ug);
      f.ultRing = { g: ug, r1: ur1, r0: ur0, spin: uspin, glow: uGlow, m1: uMat1, m2: uMat2, m3: uMat3, m4: uMat4 };
    }
    f.rig = window.HeroModelFactory.build(heroId);
    f.root.add(f.rig.group);
    // 월드 체력바 (+ 고스트 바, 플레이어 탄약 핍)
    f.hpEl = document.createElement('div');
    f.hpEl.className = 'hpbar ' + (team === 'blue' ? 'ally' : 'enemy') + (isHuman ? ' me' : '');
    f.hpEl.innerHTML = '<span class="hbName"><b>' + META[heroId].name + '</b><span class="g"></span></span>' +
      '<div class="hbTrack"><i class="hbGhost"></i><i class="hbFill"></i></div>' +
      (isHuman ? '<div class="hbPips"></div>' : '');
    hpLayer.appendChild(f.hpEl);
    f.hbName = f.hpEl.querySelector('.hbName b'); f.hbGems = f.hpEl.querySelector('.g'); f.hbFill = f.hpEl.querySelector('.hbFill');
    f.hbGhost = f.hpEl.querySelector('.hbGhost');
    if (isHuman) {
      f.hbPipsWrap = f.hpEl.querySelector('.hbPips');
      for (var pi = 0; pi < def.ammoMax; pi++) f.hbPipsWrap.appendChild(document.createElement('i'));
      f.hbPips = f.hbPipsWrap.children;
    }
    f.hpEl.style.display = 'none';
    return f;
  }

  function spawnPosFor(f) {
    f.x = f.team === 'blue' ? -10.4 : 10.4;
    f.z = f.slot === 0 ? 0 : (f.slot === 1 ? -1.8 : 1.8);
  }

  // ---------- 유틸리티: 충돌 ----------
  function pushCircleAABB(f, cx, cz, hx, hz, r) {
    var dx = f.x - cx, dz = f.z - cz;
    var qx = clamp(dx, -hx, hx), qz = clamp(dz, -hz, hz);
    var ex = dx - qx, ez = dz - qz;
    var d2 = ex * ex + ez * ez;
    if (d2 < r * r) {
      var d = Math.sqrt(d2);
      if (d > 1e-4) { var push = r - d; f.x += ex / d * push; f.z += ez / d * push; }
      else {
        var px = hx - Math.abs(dx), pz = hz - Math.abs(dz);
        if (px < pz) f.x = cx + (dx < 0 ? -1 : 1) * (hx + r); else f.z = cz + (dz < 0 ? -1 : 1) * (hz + r);
      }
    }
  }
  function resolveCollisions(f) {
    var r = f.def.radius;
    f.x = clamp(f.x, -12.05, 12.05); f.z = clamp(f.z, -6.8, 6.8);
    for (var i = 0; i < G.walls.length; i++) { var w = G.walls[i]; pushCircleAABB(f, w.cx, w.cz, w.hx, w.hz, r); }
    for (var c = 0; c < G.crates.length; c++) { var cr = G.crates[c]; if (!cr.alive) continue; pushCircleAABB(f, cr.cx, cr.cz, cr.hx, cr.hz, r); }
    var md = Math.sqrt(f.x * f.x + f.z * f.z), mr = 1.52 + r;
    if (md < mr) { if (md > 1e-4) { f.x = f.x / md * mr; f.z = f.z / md * mr; } else f.x = mr; }
    f.x = clamp(f.x, -12.05, 12.05); f.z = clamp(f.z, -6.8, 6.8);
  }
  function separateFighters() {
    for (var i = 0; i < G.fighters.length; i++) {
      var a = G.fighters[i]; if (!a.alive || a.dash) continue;
      for (var j = i + 1; j < G.fighters.length; j++) {
        var b = G.fighters[j]; if (!b.alive || b.dash) continue;
        var dx = b.x - a.x, dz = b.z - a.z, minD = a.def.radius + b.def.radius + 0.05, d2 = dx * dx + dz * dz;
        if (d2 < minD * minD && d2 > 1e-6) { var d = Math.sqrt(d2), push = (minD - d) * 0.5; a.x -= dx / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.z += dz / d * push; }
      }
    }
  }
  function rayAABB(ox, oz, dx, dz, cx, cz, hx, hz) {
    var tmin = -Infinity, tmax = Infinity;
    if (Math.abs(dx) < 1e-6) { if (ox < cx - hx || ox > cx + hx) return -1; }
    else { var t1 = (cx - hx - ox) / dx, t2 = (cx + hx - ox) / dx; if (t1 > t2) { var tt = t1; t1 = t2; t2 = tt; } if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2; }
    if (Math.abs(dz) < 1e-6) { if (oz < cz - hz || oz > cz + hz) return -1; }
    else { var t3 = (cz - hz - oz) / dz, t4 = (cz + hz - oz) / dz; if (t3 > t4) { var t5 = t3; t3 = t4; t4 = t5; } if (t3 > tmin) tmin = t3; if (t4 < tmax) tmax = t4; }
    if (tmax < tmin || tmax < 0) return -1;
    return tmin >= 0 ? tmin : 0;
  }
  function segBlocked(x1, z1, x2, z2) {
    var dx = x2 - x1, dz = z2 - z1, len = Math.sqrt(dx * dx + dz * dz); if (len < 1e-4) return false;
    dx /= len; dz /= len;
    for (var i = 0; i < G.walls.length; i++) { var w = G.walls[i]; var t = rayAABB(x1, z1, dx, dz, w.cx, w.cz, w.hx, w.hz); if (t >= 0 && t < len - 0.1) return true; }
    return false;
  }
  function hitObstaclePoint(x, z, r) {
    if (x < -12.2 || x > 12.2 || z < -7.0 || z > 7.0) return true;
    for (var i = 0; i < G.walls.length; i++) { var w = G.walls[i]; if (Math.abs(x - w.cx) < w.hx + r && Math.abs(z - w.cz) < w.hz + r) return true; }
    for (var c = 0; c < G.crates.length; c++) { var cr = G.crates[c]; if (cr.alive && Math.abs(x - cr.cx) < cr.hx + r && Math.abs(z - cr.cz) < cr.hz + r) return true; }
    if (x * x + z * z < (1.45 + r) * (1.45 + r)) return true;
    return false;
  }
  function bushAt(x, z) {
    for (var i = 0; i < G.bushes.length; i++) { var b = G.bushes[i]; if (Math.abs(x - b.x) < b.hx && Math.abs(z - b.z) < b.hz) return b; }
    return null;
  }
  function isHiddenF(f) {
    if (f.stealthT > 0) return true;
    if (bushAt(f.x, f.z) && (G.time - f.lastAttackT > 0.9) && (G.time - f.lastHurtT > 0.45)) return true;
    return false;
  }
  function visibleTo(viewer, target) {
    if (dist2(viewer.x, viewer.z, target.x, target.z) < 1.9) return true;
    return !isHiddenF(target);
  }
  function nearestEnemy(f, visibleOnly) {
    var best = null, bd = 1e9;
    for (var i = 0; i < G.fighters.length; i++) {
      var e = G.fighters[i]; if (!e.alive || e.team === f.team) continue;
      if (visibleOnly && !visibleTo(f, e)) continue;
      var d = dist2(f.x, f.z, e.x, e.z); if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  function pending(t, fn) { G.pending.push({ t: t, fn: fn }); }

  // ---------- 연출 헬퍼 ----------
  function addShake(v) { G.shake = Math.min(1.3, G.shake + v); }
  function nearPlayer(f) { return !G.player || dist2(f.x, f.z, G.player.x, G.player.z) < 8; }
  function proximityShake(x, z, amount, radius) {
    var p = G.player; if (!p) return 0;
    var d = dist2(x, z, p.x, p.z); if (d > radius) return 0;
    return amount * (1 - d / radius);
  }
  var toastTimer = null;
  function showToast(txt) {
    killToast.textContent = txt; killToast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { killToast.classList.remove('show'); }, 1500);
  }
  var bannerTimer = null;
  function showBanner(txt, dur) {
    bannerEl.textContent = txt; bannerEl.classList.add('show');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { bannerEl.classList.remove('show'); }, (dur || 1) * 1000);
  }
  function bannerReset() { bannerEl.classList.remove('show'); if (bannerTimer) clearTimeout(bannerTimer); }

  // ---------- 멀티킬 / MVP 페이스 콜아웃 ----------
  var mkTimer = null;
  function showCallout(txt, sub, cls) {
    mkTxt.textContent = txt; mkSub.textContent = sub || '';
    multiKillEl.className = cls === 'mvp' ? 'mvp' : '';
    void multiKillEl.offsetWidth; // 애니메이션 재시작
    multiKillEl.classList.add('show');
    G.lastCallout = txt;
    if (mkTimer) clearTimeout(mkTimer);
    mkTimer = setTimeout(function () { multiKillEl.classList.remove('show'); }, 1520);
  }
  function calloutReset() {
    if (mkTimer) clearTimeout(mkTimer);
    multiKillEl.classList.remove('show'); multiKillEl.className = '';
    mkTxt.textContent = ''; mkSub.textContent = '';
  }

  // ---------- 임팩트/머즐 방사형 쇼크웨이브 (링 + 스파크 버스트) ----------
  function spawnShock(x, z, big, color) {
    var col = color === undefined ? (big ? 0xffe14a : 0xfff3b0) : color;
    spawnRing(x, z, { r0: 0.16, r1: big ? 2.5 : 1.65, dur: big ? 0.3 : 0.2, color: col, op: 0.95, y: 1.02 });
    var n = big ? 10 : 6;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + rand(-0.16, 0.16), sp = (big ? 6.4 : 4.4) * rand(0.82, 1.15);
      emit(x, 1.05, z, { color: col, spd: 0, up: 0.5, g: 1.5, size: big ? 0.14 : 0.1, life: big ? 0.26 : 0.2, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp });
    }
    G.shocks++;
  }
  function spawnMuzzleShock(x, z, color) {
    spawnRing(x, z, { r0: 0.1, r1: 0.66, dur: 0.13, color: color === undefined ? 0xfff0b0 : color, op: 0.7, y: 1.02 });
    G.shocks++;
  }

  // ---------- 오프스크린 젬 캐리어 / 위협 포인터 ----------
  function threatPadRect() {
    var portrait = W / Math.max(1, H) < 0.9;
    if (G.isTouch) {
      if (portrait) return { l: 30, r: 30, t: 128, b: 196 };
      return { l: 30, r: 30, t: 62, b: 140 };
    }
    return { l: 40, r: 40, t: 90, b: 70 };
  }
  function hideThreatPtr() {
    if (TP.on) { threatPtr.style.display = 'none'; TP.on = false; }
    TP.idx = -1; TP.key = '';
  }
  function updateThreatPtr() {
    if (G.state !== 'playing' || G.frozen || !G.player) { hideThreatPtr(); return; }
    var p = G.player;
    // 1순위: 젬을 가장 많이 든 적(캐리어) / 없으면 가장 가까운 적
    var carrier = null, cd = 1e9, near = null, nd = 1e9, ni = -1;
    for (var i = 0; i < G.fighters.length; i++) {
      var e = G.fighters[i]; if (e.team === p.team || !e.alive) continue;
      var d = dist2(e.x, e.z, p.x, p.z);
      if (e.gems > 0) { if (!carrier || e.gems > carrier.gems || (e.gems === carrier.gems && d < cd)) { carrier = e; cd = d; } }
      if (d < nd) { nd = d; near = e; ni = i; }
    }
    var tgt = carrier || near;
    if (!tgt) { hideThreatPtr(); return; }
    var kind = carrier ? 'gem' : 'threat';
    var ti = carrier ? G.fighters.indexOf(tgt) : ni;
    projectXYZ(tgt.x, 1.05, tgt.z, _pOut);
    // 화면 안(가장자리 14px 포함)이면 포인터 숨김
    if (_pOut.vis && _pOut.x >= 14 && _pOut.x <= W - 14 && _pOut.y >= 14 && _pOut.y <= H - 14) { hideThreatPtr(); return; }
    var cx = W * 0.5, cy = H * 0.5, vx, vy;
    if (_pOut.vis) { vx = _pOut.x - cx; vy = _pOut.y - cy; }
    else { vx = tgt.x - p.x; vy = tgt.z - p.z; } // 카메라 뒤쪽이면 월드 방향으로 대체
    var vl = Math.sqrt(vx * vx + vy * vy) || 1; vx /= vl; vy /= vl;
    var pad = threatPadRect();
    var minX = pad.l, maxX = Math.max(minX + 20, W - pad.r), minY = pad.t, maxY = Math.max(minY + 20, H - pad.b);
    var ccx = (minX + maxX) * 0.5, ccy = (minY + maxY) * 0.5, hx = (maxX - minX) * 0.5, hy = (maxY - minY) * 0.5;
    var tx = Math.abs(vx) > 1e-4 ? hx / Math.abs(vx) : 1e9;
    var ty = Math.abs(vy) > 1e-4 ? hy / Math.abs(vy) : 1e9;
    var tt = Math.min(tx, ty);
    var px = clamp(ccx + vx * tt, 22, W - 22), py = clamp(ccy + vy * tt, 22, H - 22);
    var ang = Math.atan2(vx, -vy) * 180 / Math.PI;
    var dist = Math.round(carrier ? cd : nd);
    var key = kind + '|' + tgt.uid + '|' + tgt.gems + '|' + dist;
    if (!TP.on) { threatPtr.style.display = 'flex'; TP.on = true; }
    if (key !== TP.key) {
      TP.key = key; TP.kind = kind; TP.gems = tgt.gems; TP.name = META[tgt.heroId].name; TP.idx = ti; TP.dist = dist;
      threatPtr.classList.toggle('gem', kind === 'gem');
      tpName.textContent = TP.name;
      tpGems.textContent = (kind === 'gem' ? '◆' + tgt.gems + ' ' : '') + dist + 'm';
      // 라벨까지 포함한 실크기를 내용이 바뀔 때만 측정해 화면 밖으로 잘리지 않게 클램프
      TP.hw = threatPtr.offsetWidth * 0.5 + 3; TP.hh = threatPtr.offsetHeight * 0.5 + 3;
    }
    px = clamp(px, TP.hw, W - TP.hw); py = clamp(py, TP.hh, H - TP.hh);
    if (Math.abs(px - TP.x) > 0.2 || Math.abs(py - TP.y) > 0.2) { TP.x = px; TP.y = py; threatPtr.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px) translate(-50%,-50%)'; }
    if (Math.abs(ang - TP.ang) > 0.6) { TP.ang = ang; tpArrow.style.transform = 'rotate(' + ang.toFixed(1) + 'deg)'; }
  }

  // ---------- 데미지 숫자 ----------
  // ---------- 피격 방향 아크 · 저체력 비네트 (전투 가독성) ----------
  function spawnDirArc(dx, dz, amount) {
    var dl = Math.sqrt(dx * dx + dz * dz);
    if (dl < 1e-4 || !G.dirHits.length) return;
    // 월드 +x = 화면 오른쪽, 월드 +z = 화면 아래쪽 → "위쪽(0도)" 기준 시계방향 각도
    var ang = Math.atan2(dx, -dz) * 180 / Math.PI;
    var slot = null;
    for (var i = 0; i < G.dirHits.length; i++) {
      var s = G.dirHits[i];
      if (!s.on) { slot = s; break; }
      if (!slot || s.t / s.dur > slot.t / slot.dur) slot = s;
    }
    slot.on = true; slot.t = 0; slot.dur = 0.6 + Math.min(0.22, amount / 700); slot.ang = ang;
    slot.el.style.display = 'block';
    slot.el.style.transform = 'translate(-50%,-50%) rotate(' + ang.toFixed(1) + 'deg)';
    slot.el.style.opacity = '0.96';
    G.hitEdgeK = Math.min(1, G.hitEdgeK + 0.55);
  }
  function updateHitFx(dt) {
    // 방향 아크 페이드아웃
    for (var i = 0; i < G.dirHits.length; i++) {
      var s = G.dirHits[i]; if (!s.on) continue;
      s.t += dt;
      var k = s.t / s.dur;
      if (k >= 1) { s.on = false; s.el.style.display = 'none'; s.el.style.opacity = '0'; continue; }
      var f = 1 - k;
      s.el.style.opacity = Math.min(1, 0.12 + f * 1.5).toFixed(2);
    }
    if (G.fireKick > 0.001) G.fireKick *= Math.exp(-dt * 8); else G.fireKick = 0;
    // 화면 가장자리 피격 틴트
    if (G.hitEdgeK > 0.004) {
      G.hitEdgeK *= Math.exp(-dt * 9);
      if (G.hitEdgeK <= 0.004) { G.hitEdgeK = 0; hitEdge.style.opacity = '0'; }
      else hitEdge.style.opacity = (G.hitEdgeK * 0.55).toFixed(3);
    }
    // 저체력(<30%) 부드러운 비네트 펄스
    var p = G.player, lowTarget = 0;
    if (p && p.alive && G.state === 'playing') {
      var ratio = p.hp / p.maxHp;
      if (ratio < 0.3) lowTarget = clamp(0.55 + (0.3 - ratio) / 0.3 * 0.45, 0.55, 1);
    }
    G.lowHpK += (lowTarget - G.lowHpK) * (1 - Math.exp(-dt * 7));
    if (G.lowHpK > 0.003 || lowTarget > 0) {
      var lop = G.lowHpK * (0.58 + 0.26 * Math.sin(G.time * 5.6));
      lowHpVig.style.opacity = lop.toFixed(3);
      G._lowHpOn = true;
    } else if (G._lowHpOn) {
      G.lowHpK = 0; lowHpVig.style.opacity = '0'; G._lowHpOn = false;
    }
  }

  function spawnDmgText(x, y, z, amount, kind, txt) {
    var slot = null, oldest = null, oldestK = -1;
    for (var i = 0; i < G.dmgPool.length; i++) {
      var d0 = G.dmgPool[i];
      if (!d0.on) { slot = d0; break; }
      var dk = d0.t / d0.max;
      if (dk > oldestK) { oldestK = dk; oldest = d0; }
    }
    if (!slot) slot = oldest || G.dmgPool[0]; // 상한 도달 시 가장 오래된 팝업 재사용 (새 DOM 생성 0)
    slot.on = true; slot.t = 0; slot.max = kind === 'big' ? 0.92 : (kind === 'gem' ? 0.62 : 0.74); slot.x = x + rand(-0.22, 0.22); slot.z = z + rand(-0.12, 0.12); slot.y = y;
    slot.drift = rand(-0.4, 0.4); slot.kind = kind; slot.amount = amount; slot.rot = kind === 'big' ? rand(-9, 9) : rand(-4, 4);
    slot.el.className = 'dmg ' + kind;
    slot.el.textContent = txt !== undefined ? txt : ((kind === 'taken' ? '-' : (kind === 'heal' || kind === 'gem' ? '+' : '')) + amount);
    slot.el.style.display = 'block';
  }
  function updateDmgTexts(dt) {
    for (var i = 0; i < G.dmgPool.length; i++) {
      var d = G.dmgPool[i]; if (!d.on) continue;
      d.t += dt; if (d.t >= d.max) { d.on = false; d.el.style.display = 'none'; continue; }
      var k = d.t / d.max;
      var rise = 1.15 * (1 - (1 - k) * (1 - k)) + (k < 0.18 ? (0.18 - k) * 2.2 : 0);
      projectXYZ(d.x + d.drift * k, d.y + rise, d.z, _pOut);
      if (!_pOut.vis) { d.el.style.display = 'none'; continue; }
      d.el.style.display = 'block';
      var pop = 1 + 0.85 * Math.max(0, 1 - d.t / 0.13);
      var op = k > 0.62 ? 1 - (k - 0.62) / 0.38 : 1;
      d.el.style.transform = 'translate(' + _pOut.x.toFixed(1) + 'px,' + (_pOut.y - k * 30).toFixed(1) + 'px) translate(-50%,-50%) rotate(' + (d.rot * k).toFixed(1) + 'deg) scale(' + pop.toFixed(2) + ')';
      d.el.style.opacity = op.toFixed(2);
    }
  }

  // ============================================================
  //  스킬 / 전투
  // ============================================================
  function addUlt(f, amt) {
    if (!f || f.ult >= 100) return;
    var before = f.ult;
    f.ult = Math.min(100, f.ult + amt);
    if (before < 100 && f.ult >= 100 && f.isHuman) {
      AU.sfx('ult_ready'); showToast('궁극기 준비 완료! ⚡');
      spawnRing(f.x, f.z, { r0: 0.4, r1: 2.0, dur: 0.5, color: 0xffe14a, op: 0.95 });
      spawnRing(f.x, f.z, { r0: 0.2, r1: 1.3, dur: 0.36, color: 0xfff8c8, op: 0.9 });
      spawnFlash(f.x, 0.9, f.z, 0xffe98a, 2.4, 0.22, 0.6);
    }
  }

  function damage(target, amount, source, o) {
    o = o || {};
    if (!target.alive || G.state === 'over') return;
    if (target.invulnT > 0) return;
    amount = Math.max(1, Math.round(amount));
    target.hp -= amount;
    target.flashT = 0.12;
    target.popT = 0.16;
    target.lastHurtT = G.time;
    if (target.stealthT > 0 && source) target.stealthT = Math.min(target.stealthT, 0.25);
    if (o.stun) { target.stunT = Math.max(target.stunT, o.stun); AU.sfx('stun'); }
    if (o.knock && o.ang !== undefined) {
      target.kx += Math.sin(o.ang) * o.knock; target.kz += Math.cos(o.ang) * o.knock;
      if (o.knock > 3.4 || o.big) target.hopV = Math.max(target.hopV, o.big ? 2.5 : 1.5);
    }
    var col = target.team === 'blue' ? 0x8fd4ff : 0xff8a7a;
    burst(target.x, 1.05, target.z, { n: o.big ? 9 : 6, colors: [col, 0xffffff, 0xfff0a0], spd: o.big ? 5.0 : 3.6, up: 2.6, g: 11, size: o.big ? 0.19 : 0.14, life: 0.38 });
    spawnRing(target.x, target.z, { r0: 0.3, r1: o.big ? 1.7 : 1.15, dur: o.big ? 0.3 : 0.2, color: 0xffffff, op: 0.45, y: 1.0 });
    spawnFlash(target.x, 1.05, target.z, o.big ? 0xffe27a : 0xffffff, o.big ? 0.9 : 0.75, o.big ? 0.1 : 0.075, 0.3);
    var kind = 'ally';
    if (source && source.isHuman) kind = (o.big || amount >= 140) ? 'big' : 'player';
    if (target.isHuman) kind = amount >= 100 ? 'big' : 'taken';
    spawnDmgText(target.x, ((target.rig && target.rig.topY) || 2.22) + 0.08, target.z, amount, kind);
    // 피격 방향 아크 (맞은 쪽이 플레이어일 때)
    if (target.isHuman) {
      var hdx = 0, hdz = 0;
      if (source) { hdx = source.x - target.x; hdz = source.z - target.z; }
      else if (o.ang !== undefined) { hdx = -Math.sin(o.ang); hdz = -Math.cos(o.ang); }
      if (hdx !== 0 || hdz !== 0) spawnDirArc(hdx, hdz, amount);
    }
    // 타격감: 무게 가중 히트스톱 + 근접 넉백 셰이크 + 카메라 줌 펀치
    var weight = o.weight !== undefined ? o.weight : ((source && source.heroId === 'brick') ? 0.075 : (o.big ? 0.085 : 0.03));
    var rel = (source && source.isHuman) || target.isHuman || nearPlayer(target);
    if (rel) {
      var prox = target.isHuman ? 1 : proximityShake(target.x, target.z, 1, 9);
      if (prox > 0) {
        G.hitstop = Math.min(0.16, Math.max(G.hitstop, weight * (0.55 + 0.45 * prox)));
        G.zoomPunch = Math.min(1, G.zoomPunch + (o.big ? 0.65 : 0.26) * prox);
        if (o.ang !== undefined) { CAM.kx += -Math.sin(o.ang) * (o.big ? 0.45 : 0.14) * prox; CAM.kz += -Math.cos(o.ang) * (o.big ? 0.45 : 0.14) * prox; }
        if (!o.big && prox > 0.3) addShake(0.04 + weight * 1.6 * prox);
      }
    }
    if (target.isHuman) { AU.sfx('hit'); addShake(Math.min(0.36, 0.07 + amount * 0.0007)); }
    if (source) { source.dmgDealt = (source.dmgDealt || 0) + amount; addUlt(source, amount * (source.isHuman ? 0.05 : 0.036)); }
    addUlt(target, amount * 0.014);
    if (source && source.isHuman) G.stats.dmg += amount;
    // 히트 컨펌: 플레이어 공격이 적중하면 청량한 핑 + 방사형 임팩트 쇼크웨이브
    if (source && source.isHuman && target.team !== source.team) {
      G.hitConfirms++;
      AU.sfx(o.big ? 'hitmark_big' : 'hitmark');
      spawnShock(target.x, target.z, !!o.big);
    }
    if (target.hp <= 0) killFighter(target, source);
  }

  function showToastFor(f, txt) { if (f && f.isHuman) showToast(txt); }

  function killFighter(t, source) {
    t.alive = false; t.hp = 0; t.respawnT = 3.0; t.dash = null; t.atkT = -1; t.ultAnimT = -1; t.stunT = 0; t.stealthT = 0; t.stealthBonus = 0; t.railCharge = null; t.overdriveT = 0; t.inZoneT = 0; t.hopY = 0; t.hopV = 0;
    t.root.visible = false; t.hpEl.style.display = 'none';
    var n = t.gems; t.gems = 0;
    for (var i = 0; i < n; i++) {
      var a = (i / Math.max(1, n)) * Math.PI * 2 + rand(-0.3, 0.3), dd = rand(0.7, 1.5);
      spawnGem(clamp(t.x + Math.sin(a) * dd, -12.0, 12.0), clamp(t.z + Math.cos(a) * dd, -6.75, 6.75), { fx: t.x, fz: t.z, dur: 0.55 });
    }
    burst(t.x, 1.0, t.z, { n: 18, colors: t.team === 'blue' ? [0x8fd4ff, 0xffffff, 0x2f8cff] : [0xff9b8a, 0xffffff, 0xff4b48], spd: 4.6, up: 4.2, g: 11, size: 0.19, life: 0.6 });
    spawnRing(t.x, t.z, { r0: 0.4, r1: 2.0, dur: 0.4, color: t.team === 'blue' ? 0x6fc4ff : 0xff7a6a, op: 0.85 });
    AU.sfx('death');
    addShake(t.isHuman ? 0.35 : 0.1);
    if (source) {
      if (source !== t) source.kills = (source.kills || 0) + 1;
      addUlt(source, 12);
      if (source.isHuman) {
        G.stats.kills++;
        G.killConfirms++;
        AU.sfx('kill_confirm'); // 선명한 처치 컨펌 핑
        spawnShock(t.x, t.z, true, 0xffe14a);
        // 연속 처치(5초 윈도우) → 더블/트리플/쿼드/펜타 킬, 아니면 선두일 때 MVP 페이스
        G.streakN = G.streakT <= 5.0 ? G.streakN + 1 : 1;
        G.streakT = 0;
        var mk = '', mks = '', mkc = '';
        if (G.streakN >= 5) mk = '펜타 킬!';
        else if (G.streakN === 4) mk = '쿼드 킬!';
        else if (G.streakN === 3) mk = '트리플 킬!';
        else if (G.streakN === 2) mk = '더블 킬!';
        if (mk) {
          mks = G.stats.kills + '킬 · ' + G.streakN + '연속 처치';
          AU.sfx('multi_kill');
        } else {
          var top = true;
          for (var ki = 0; ki < G.fighters.length; ki++) {
            var kf = G.fighters[ki];
            if (kf !== source && (kf.kills || 0) >= G.stats.kills) { top = false; break; }
          }
          if (G.stats.kills >= 3 && top) { mk = 'MVP 페이스!'; mks = '처치 1위 · ' + G.stats.kills + '킬'; mkc = 'mvp'; AU.sfx('multi_kill'); }
        }
        if (mk) showCallout(mk, mks, mkc);
        showToast('💥 ' + META[t.heroId].name + ' 처치!');
      }
    }
    if (t.isHuman) showToast('☠ ' + (source ? META[source.heroId].name + '에게 당했다…' : '쓰러졌다…'));
  }

  function respawnFighter(f) {
    f.alive = true; f.hp = f.maxHp; f.ammo = f.def.ammoMax; f.reloadT = 0; f.fireCd = 0.45; f.stunT = 0; f.stealthT = 0; f.stealthBonus = 0;
    f.overdriveT = 0; f.inZoneT = 0; f.hopY = 0; f.hopV = 0; f.popT = 0;
    f.dash = null; f.atkT = -1; f.ultAnimT = -1; f.kx = 0; f.kz = 0; f.flashT = 0; f.invulnT = 1.4;
    spawnPosFor(f);
    f.ang = f.aimAng = f.team === 'blue' ? Math.PI / 2 : -Math.PI / 2;
    f.root.visible = true; f.rig.setOpacity(1); f.rig.setFlash(0);
    spawnRing(f.x, f.z, { r0: 0.3, r1: 1.8, dur: 0.45, color: f.team === 'blue' ? 0x6fc4ff : 0xff7a6a, op: 0.9 });
    burst(f.x, 0.3, f.z, { n: 6, colors: [0xffffff, 0x8fd4ff], spd: 1.8, up: 2.4, g: 5, size: 0.12, life: 0.4 });
    AU.sfx('respawn');
  }

  // ---------- 무기 ----------
  function fireWeapon(f, ang, tx, tz) {
    if (f.fireCd > 0 || f.ammo <= 0 || f.stunT > 0 || f.dash || f.atkT >= 0 || G.frozen || G.state !== 'playing' || !f.alive) return false;
    var def = f.def;
    var od = f.overdriveT > 0;
    f.fireCd = def.fireCd * (f.isHuman ? 1 : 1.15) * (od ? 0.42 : 1);
    if (!(f.heroId === 'jet' && od)) f.ammo--;
    f.atkT = 0; f.atkDur = def.atkDur * (od ? 0.55 : 1); f.lastAttackT = G.time;
    f.aimAng = ang; f.ang = ang;
    var dx = Math.sin(ang), dz = Math.cos(ang);
    var mx = f.x + dx * 0.95, mz = f.z + dz * 0.95;
    if (f.heroId === 'brick') {
      AU.sfx('shoot_brick');
      pending(G.time + 0.13, function () { if (f.alive && G.state !== 'title') brickSwing(f, ang); });
      spawnFlash(mx, 1.05, mz, 0xfff2b0, 1.15, 0.08, 0.75);
      burst(mx, 1.05, mz, { n: 4, color: 0xfff2b0, spd: 2.4, up: 1.4, g: 6, size: 0.12, life: 0.3 });
    } else if (f.heroId === 'nox') {
      AU.sfx('shoot_nox');
      spawnShuriken(f, ang);
      spawnFlash(mx, 1.05, mz, 0x9feaff, 0.95, 0.07, 0.85);
      pending(G.time + 0.11, function () { if (f.alive && G.state === 'playing' && !f.dash && f.stunT <= 0) { spawnShuriken(f, ang); f.lastAttackT = G.time; } });
    } else if (f.heroId === 'morta') {
      AU.sfx('shoot_morta');
      spawnFlash(f.x + dx * 0.8, 1.15, f.z + dz * 0.8, 0xffb040, 2.0, 0.14, 0.95);
      addShake(f.isHuman ? 0.09 : proximityShake(f.x, f.z, 0.14, 7));
      lobBomb(f, f.x, f.z, tx, tz, { blast: def.blast, dmg: def.dmg, minDmg: def.minDmg, flight: 0.55 + 0.035 * clamp(dist2(f.x, f.z, tx, tz), 0, 8), maxR: def.range, minR: def.minRange });
    } else if (f.heroId === 'veil') {
      AU.sfx('shoot_veil');
      veilSnipe(f, ang);
    } else if (f.heroId === 'jet') {
      AU.sfx('shoot_jet');
      spawnShot(f, ang, { kind: 'water', spd: od ? 20.5 : 18.5, range: def.range, dmg: def.dmg, size: od ? 0.19 : 0.17 });
      spawnFlash(mx, 1.02, mz, od ? 0xffe14a : 0x8feaff, od ? 1.5 : 1.0, 0.07, 0.9);
    } else if (f.heroId === 'miso') {
      AU.sfx('shoot_miso');
      spawnWave(f, ang);
      spawnFlash(mx, 0.85, mz, 0xffe27a, 1.5, 0.12, 0.85);
    } else if (f.heroId === 'volt') {
      AU.sfx('shoot_volt');
      spawnShot(f, ang, { kind: 'orb', spd: 13.0, range: def.range, dmg: def.dmg, size: 0.24, bounces: def.bounce, hitR: 0.32 });
      spawnFlash(mx, 1.05, mz, 0xffe14a, 1.6, 0.1, 0.95);
    } else if (f.heroId === 'imp') {
      AU.sfx('shoot_imp');
      for (var kk = -1; kk <= 1; kk++) spawnShot(f, ang + kk * 0.22, { kind: 'ember', spd: 13.5, range: def.range * (kk === 0 ? 1 : 0.9), dmg: def.dmg, size: 0.15, hitR: 0.24 });
      spawnFlash(mx, 0.95, mz, 0xff9a2e, 1.8, 0.1, 0.95);
    }
    // 발사 반동: 미세 카메라 킥 + 줌 펀치 (영웅별 무게감) + 머즐 쇼크웨이브
    if (f.isHuman) {
      var rk = f.heroId === 'brick' ? 0.17 : f.heroId === 'morta' ? 0.15 : f.heroId === 'veil' ? 0.21 : f.heroId === 'nox' ? 0.05 : f.heroId === 'miso' ? 0.08 : f.heroId === 'volt' ? 0.10 : f.heroId === 'imp' ? 0.07 : 0.035;
      CAM.kx -= dx * rk; CAM.kz -= dz * rk;
      G.zoomPunch = Math.min(1, G.zoomPunch + rk * 0.85);
      addShake(rk * 0.32);
      G.fireKick = Math.min(1, G.fireKick + rk * 2.2);
      spawnMuzzleShock(mx, mz, f.heroId === 'imp' ? 0xffb060 : (f.heroId === 'miso' ? 0xffe27a : (f.heroId === 'volt' ? 0xffe14a : 0xfff0b0)));
    }
    return true;
  }

  function brickSwing(f, ang) {
    var def = f.def, dx = Math.sin(ang), dz = Math.cos(ang), hitAny = false;
    spawnSlash(f.x + dx * 0.25, f.z + dz * 0.25, ang, def.range + 0.1, 0x38b8ff, 0.72);
    AU.sfx('slash');
    spawnFlash(f.x + dx * 1.55, 1.05, f.z + dz * 1.55, 0x9fe4ff, 1.0, 0.09, 0.35);
    for (var i = 0; i < G.fighters.length; i++) {
      var e = G.fighters[i]; if (!e.alive || e.team === f.team) continue;
      var ex = e.x - f.x, ez = e.z - f.z, d = Math.sqrt(ex * ex + ez * ez);
      if (d > def.range + e.def.radius) continue;
      if (d > 1.35) {
        if ((ex * dx + ez * dz) / d < Math.cos(def.cone)) continue;
        if (segBlocked(f.x, f.z, e.x, e.z)) continue;
      }
      damage(e, def.dmg, f, { ang: Math.atan2(ex, ez), knock: def.knock, weight: 0.085 });
      hitAny = true;
    }
    for (var c = 0; c < G.crates.length; c++) {
      var cr = G.crates[c]; if (!cr.alive) continue;
      var cx = cr.cx - f.x, cz = cr.cz - f.z, cd = Math.sqrt(cx * cx + cz * cz);
      if (cd < def.range + 0.4 && (cd < 1.5 || (cx * dx + cz * dz) / cd > Math.cos(def.cone + 0.25))) hurtCrate(cr, 150, f);
    }
    spawnRing(f.x + dx * 1.3, f.z + dz * 1.3, { r0: 0.5, r1: def.range + 0.45, dur: 0.26, color: 0x9fd8ff, op: 0.8 });
    burst(f.x + dx * 2.0, 0.35, f.z + dz * 2.0, { n: 9, colors: [0xe8c08a, 0xd9a667, 0xfff0c0], spd: 3.4, up: 2.0, g: 9, size: 0.13, life: 0.4 });
    if (hitAny) { addShake(f.isHuman ? 0.24 : proximityShake(f.x, f.z, 0.3, 8)); AU.sfx('hit_heavy'); } else addShake(proximityShake(f.x, f.z, 0.07, 7));
  }

  function veilSnipe(f, ang) {
    var def = f.def, ox = f.x, oz = f.z, dx = Math.sin(ang), dz = Math.cos(ang);
    var bestT = def.range, hit = null, hitCrate = null;
    for (var i = 0; i < G.walls.length; i++) { var w = G.walls[i]; var t = rayAABB(ox, oz, dx, dz, w.cx, w.cz, w.hx, w.hz); if (t >= 0 && t < bestT) bestT = t; }
    for (var j = 0; j < G.fighters.length; j++) {
      var e = G.fighters[j]; if (!e.alive || e.team === f.team) continue;
      var ex = e.x - ox, ez = e.z - oz; var te = ex * dx + ez * dz;
      if (te < 0.2 || te > bestT) continue;
      var perp = Math.abs(ex * dz - ez * dx);
      if (perp < e.def.radius + 0.3) { bestT = te; hit = e; hitCrate = null; }
    }
    for (var c = 0; c < G.crates.length; c++) { var cr = G.crates[c]; if (!cr.alive) continue; var tc = rayAABB(ox, oz, dx, dz, cr.cx, cr.cz, cr.hx, cr.hz); if (tc >= 0 && tc < bestT) { bestT = tc; hit = null; hitCrate = cr; } }
    var endX = ox + dx * bestT, endZ = oz + dz * bestT, my = 1.06;
    var mx0 = ox + dx * 0.55, mz0 = oz + dz * 0.55;
    spawnFlash(mx0, my, mz0, 0xd9c8ff, 2.0, 0.12, 0.95);
    spawnBeam(mx0, my, mz0, endX, my, endZ, { w: 0.13, color: 0xd9c8ff, dur: 0.22, op: 0.95 });
    spawnBeam(mx0, my, mz0, endX, my, endZ, { w: 0.05, color: 0xffffff, dur: 0.15, op: 1 });
    spawnFlash(endX, my, endZ, 0xe6dcff, 1.6, 0.12, 0.9);
    burst(endX, my, endZ, { n: 8, colors: [0xd9c8ff, 0xffffff, 0x9fe8ff], spd: 3.2, up: 1.5, g: 5, size: 0.13, life: 0.32 });
    addShake(f.isHuman ? 0.12 : proximityShake(f.x, f.z, 0.2, 9));
    if (hit) {
      var dmg = lerp(def.dmgMin, def.dmgMax, clamp(bestT / def.range, 0, 1));
      damage(hit, dmg, f, { ang: ang, knock: 2.8, weight: dmg > 125 ? 0.075 : 0.04, big: dmg > 140 });
      if (nearPlayer(f) || hit.isHuman) addShake(proximityShake(hit.x, hit.z, 0.2, 9));
    } else if (hitCrate) hurtCrate(hitCrate, 160, f);
  }

  function spawnShuriken(f, ang) {
    for (var i = 0; i < G.shurikens.length; i++) {
      var s = G.shurikens[i]; if (s.on) continue;
      var dx = Math.sin(ang), dz = Math.cos(ang);
      s.on = true; s.owner = f; s.team = f.team; s.ang = ang; s.dx = dx; s.dz = dz; s.x = f.x + dx * 0.5; s.z = f.z + dz * 0.5;
      s.state = 'out'; s.traveled = 0; s.range = f.def.range; s.spd = 13.5; s.dmg = f.def.dmg; s.hits = {}; s.spin = Math.random() * 6;
      if (f.stealthBonus > 0) { s.dmg += f.stealthBonus; f.stealthBonus = 0; f.stealthT = Math.min(f.stealthT, 0.4); }
      s.m.position.set(s.x, 1.06, s.z); s.m.visible = true;
      return s;
    }
  }
  function updateShurikens(dt) {
    for (var i = 0; i < G.shurikens.length; i++) {
      var s = G.shurikens[i]; if (!s.on) continue;
      var step = s.spd * dt;
      if (s.state === 'out') {
        s.x += s.dx * step; s.z += s.dz * step; s.traveled += step;
        if (hitObstaclePoint(s.x, s.z, 0.14) || s.traveled >= s.range) s.state = 'back';
      } else {
        var o = s.owner;
        if (!o || !o.alive) { s.on = false; s.m.visible = false; continue; }
        var vx2 = o.x - s.x, vz2 = o.z - s.z, hl = Math.sqrt(vx2 * vx2 + vz2 * vz2);
        if (hl < 0.75) { s.on = false; s.m.visible = false; continue; }
        s.x += vx2 / hl * step; s.z += vz2 / hl * step;
      }
      for (var j = 0; j < G.fighters.length; j++) {
        var e = G.fighters[j]; if (!e.alive || e.team === s.team) continue;
        var ddx = e.x - s.x, ddz = e.z - s.z, rr = e.def.radius + 0.36;
        if (ddx * ddx + ddz * ddz < rr * rr) {
          var last = s.hits[e.uid];
          if (last === undefined || G.time - last > 0.3) {
            s.hits[e.uid] = G.time;
            hitSpark(s.x, 1.06, s.z, 'water');
            damage(e, s.dmg, s.owner, { ang: s.state === 'out' ? s.ang : Math.atan2(ddx, ddz), knock: 2.2, weight: 0.024 });
          }
        }
      }
      if (s.state === 'back') s.rotationY = 0;
      s.spin += dt * 32; s.m.rotation.z = s.spin;
      s.m.position.set(s.x, 1.06 + Math.sin(G.time * 16 + i) * 0.03, s.z);
      if (Math.random() < dt * 20) emit(s.x, 1.05, s.z, { color: 0x7fe8ff, spd: 0.4, up: 0.4, g: 0, size: 0.08, life: 0.2 });
    }
  }

  function lobBomb(owner, ox, oz, tx, tz, o) {
    if (o.maxR) {
      var dx = tx - ox, dz = tz - oz, dl = Math.sqrt(dx * dx + dz * dz);
      var dd = clamp(dl || o.minR || 1.5, o.minR || 0, o.maxR);
      if (dl > 1e-4) { tx = ox + dx / dl * dd; tz = oz + dz / dl * dd; } else { tx = ox; tz = oz + (o.minR || 1.5); }
    }
    tx = clamp(tx, -12.1, 12.1); tz = clamp(tz, -6.85, 6.85);
    for (var i = 0; i < G.bombs.length; i++) {
      var b = G.bombs[i]; if (b.on) continue;
      b.on = true; b.owner = owner; b.team = owner.team; b.dmg = o.dmg; b.minDmg = o.minDmg === undefined ? o.dmg : o.minDmg; b.blast = o.blast;
      b.big = !!o.big; b.splits = o.splits || 0; b.splitR = o.splitR || 1.2; b.splitDmg = o.splitDmg || 90; b.isSplit = !!o.isSplit;
      b.sx = ox; b.sz = oz; b.tx = tx; b.tz = tz; b.t = 0; b.dur = o.flight || 0.7; b.arc = o.big ? 3.3 : (o.isSplit ? 1.8 : 2.5);
      b.m.scale.setScalar(o.big ? 1.6 : (o.isSplit ? 0.82 : 1));
      b.m.position.set(ox, 1.0, oz); b.m.visible = true;
      b.ring.position.set(tx, 0.085, tz); b.ring.scale.set(b.blast, b.blast, 1);
      b.ring.material.color.setHex(o.big ? 0xff3c2e : (o.isSplit ? 0xffa62e : 0xff5a3c));
      b.ring.material.opacity = 0.8; b.ring.visible = true; b.ringOn = true;
      return b;
    }
  }
  function updateBombs(dt) {
    for (var i = 0; i < G.bombs.length; i++) {
      var b = G.bombs[i]; if (!b.on) continue;
      b.t += dt; var k = Math.min(1, b.t / b.dur);
      var x = lerp(b.sx, b.tx, k), z = lerp(b.sz, b.tz, k);
      var y = lerp(1.1, 0.35, k) + Math.sin(k * Math.PI) * b.arc;
      b.m.position.set(x, y, z);
      b.m.rotation.x += dt * 7; b.m.rotation.z += dt * 4;
      if (b.ringOn) {
        b.ring.material.opacity = 0.55 + 0.35 * Math.sin(G.time * 20 + i);
        var sc = b.blast * (1 + 0.045 * Math.sin(G.time * 17));
        b.ring.scale.set(sc, sc, 1);
      }
      if (k >= 1) { b.on = false; b.m.visible = false; b.ring.visible = false; b.ringOn = false; explode(b); }
    }
  }
  function explode(b) {
    var ox = b.tx, oz = b.tz, owner = b.owner, R = b.blast, big = b.big, team = b.team;
    addShake(proximityShake(ox, oz, big ? 0.9 : 0.5, big ? 8.5 : 5.5));
    AU.sfx('explode');
    spawnFlash(ox, 0.85, oz, big ? 0xffd24a : 0xffa040, big ? 4.6 : 3.0, big ? 0.2 : 0.15, 0.95);
    spawnRing(ox, oz, { r0: R * 0.35, r1: R * 1.1, dur: 0.4, color: big ? 0xffb03a : 0xffa04a, op: 0.95 });
    spawnRing(ox, oz, { r0: R * 0.18, r1: R * 0.82, dur: 0.28, color: 0xfff2c0, op: 0.9 });
    burst(ox, 0.5, oz, { n: big ? 24 : 12, colors: big ? [0xffd24a, 0xff7a2a, 0xfff3c0, 0x5a5148] : [0xffb03a, 0xff6a2a, 0xfff3c0, 0x6a5a48], spd: big ? 7 : 5, up: 4.6, g: 14, size: big ? 0.22 : 0.16, life: 0.55 });
    for (var j = 0; j < G.fighters.length; j++) {
      var e = G.fighters[j]; if (!e.alive || e.team === team) continue;
      var d = dist2(e.x, e.z, ox, oz); if (d > R + e.def.radius * 0.6) continue;
      var fall = clamp(1 - d / R, 0, 1);
      var dmg = b.isSplit ? b.dmg : Math.round(b.minDmg + (b.dmg - b.minDmg) * (0.35 + 0.65 * fall));
      damage(e, dmg, owner, { ang: Math.atan2(e.x - ox, e.z - oz), knock: big ? 8 : (b.isSplit ? 3.5 : 4.8), big: big || b.isSplit, weight: big ? 0.1 : 0.06 });
    }
    for (var c = 0; c < G.crates.length; c++) { var cr = G.crates[c]; if (!cr.alive) continue; if (dist2(cr.cx, cr.cz, ox, oz) < R + 0.55) hurtCrate(cr, big ? 400 : (b.isSplit ? 85 : 135), owner); }
    if (b.splits > 0) {
      var n = b.splits, sR = b.splitR, sD = b.splitDmg, sOwner = owner, sTeam = team;
      for (var s = 0; s < n; s++) {
        (function (idx) {
          var a = idx * Math.PI * 2 / n + rand(-0.12, 0.12), sd = 2.3 + rand(0.1, 0.75);
          pending(G.time + 0.03 + idx * 0.03, function () {
            if (G.state !== 'playing') return;
            var fx = clamp(ox + Math.sin(a) * sd, -12.0, 12.0), fz = clamp(oz + Math.cos(a) * sd, -6.75, 6.75);
            var o2 = sOwner || { isHuman: false, ult: 0, team: sTeam };
            lobBomb(o2, ox, oz, fx, fz, { blast: sR, dmg: sD, minDmg: sD, flight: 0.58, isSplit: true, splitDmg: 0, splits: 0 });
          });
        })(s);
      }
    }
  }

  function hurtCrate(cr, dmg, source) {
    if (!cr.alive) return;
    cr.hp -= dmg; cr.wob = 0.18;
    burst(cr.cx, 0.8, cr.cz, { n: 4, colors: [0xc98a4e, 0x8a5a2e, 0xe4ad70], spd: 2.6, up: 2.2, g: 12, size: 0.14, life: 0.4 });
    if (source && source.isHuman) addUlt(source, 5);
    AU.sfx('crate');
    if (cr.hp <= 0) {
      cr.alive = false; cr.mesh.visible = false;
      burst(cr.cx, 0.65, cr.cz, { n: 16, colors: [0xcf9355, 0xe4ad70, 0x8a5a2e, 0xa9743c], spd: 4.8, up: 4.2, g: 15, size: 0.22, life: 0.7 });
      spawnRing(cr.cx, cr.cz, { r0: 0.4, r1: 1.5, dur: 0.28, color: 0xffd08a, op: 0.6 });
      addShake(proximityShake(cr.cx, cr.cz, 0.28, 5));
    }
  }

  // ---------- 궁극기 ----------
  function tryUlt(f, ang, tx, tz) {
    if (f.ult < 100 || !f.alive || f.stunT > 0 || f.dash || G.frozen || G.state !== 'playing') return false;
    f.ult = 0; f.lastAttackT = G.time; f.atkT = 0; f.atkDur = 0.55; f.ultAnimT = 0; f.ultAnimDur = 0.95; f.fireCd = Math.max(f.fireCd, 0.35);
    f.aimAng = ang; f.ang = ang;
    AU.sfx('ult_cast');
    if (f.isHuman) {
      CAM.kx -= Math.sin(ang) * 0.3; CAM.kz -= Math.cos(ang) * 0.3;
      G.zoomPunch = Math.min(1, G.zoomPunch + 0.5);
      addShake(0.3);
    } else addShake(nearPlayer(f) ? 0.2 : 0.05);
    spawnRing(f.x, f.z, { r0: 0.4, r1: 2.3, dur: 0.36, color: 0xffe14a, op: 0.85 });
    burst(f.x, 1.0, f.z, { n: 8, colors: [0xffe14a, 0xffffff], spd: 2.4, up: 2.6, g: 5, size: 0.14, life: 0.4 });
    if (f.heroId === 'brick') {
      startDash(f, ang, 6.2, 0.3, function () { brickSlam(f); });
    } else if (f.heroId === 'nox') {
      AU.sfx('dash');
      startDash(f, ang, 6.8, 0.17, function () {
        f.stealthT = 3.2; f.stealthBonus = 95; AU.sfx('stealth');
        spawnRing(f.x, f.z, { r0: 0.3, r1: 1.7, dur: 0.3, color: 0x45e2ff, op: 0.85 });
      });
    } else if (f.heroId === 'morta') {
      lobBomb(f, f.x, f.z, tx, tz, { blast: 2.5, dmg: 270, minDmg: 165, flight: 0.85, big: true, splits: 8, splitR: 1.3, splitDmg: 115, maxR: 7.5, minR: 1.6 });
    } else if (f.heroId === 'veil') {
      f.railCharge = { t: 0.26, ang: ang };
    } else if (f.heroId === 'jet') {
      f.overdriveT = 5.0; f.ammo = f.def.ammoMax; f.reloadT = 0;
      AU.sfx('overdrive');
      spawnRing(f.x, f.z, { r0: 0.4, r1: 2.4, dur: 0.4, color: 0x7fe4ff, op: 0.95 });
      spawnRing(f.x, f.z, { r0: 0.2, r1: 1.6, dur: 0.3, color: 0xffe14a, op: 0.9 });
      spawnFlash(f.x, 1.1, f.z, 0x8feaff, 3.4, 0.2, 0.9);
      burst(f.x, 1.0, f.z, { n: 12, colors: [0x7fe4ff, 0xffe14a, 0xffffff], spd: 3.6, up: 3.0, g: 4, size: 0.15, life: 0.5 });
      showToastFor(f, '💧 오버드라이브!');
    } else if (f.heroId === 'miso') {
      AU.sfx('heal');
      var zd = clamp(dist2(f.x, f.z, tx, tz), 0, f.def.ultRange);
      spawnZone(f, f.team, f.x + Math.sin(ang) * zd, f.z + Math.cos(ang) * zd);
      spawnRing(f.x, f.z, { r0: 0.3, r1: 1.8, dur: 0.3, color: 0x9df56a, op: 0.9 });
      showToastFor(f, '🍲 따끈한 국물!');
    } else if (f.heroId === 'volt') {
      AU.sfx('vortex');
      var vd = clamp(dist2(f.x, f.z, tx, tz), 0, f.def.ultRange);
      spawnVortex(f, f.x + Math.sin(ang) * vd, f.z + Math.cos(ang) * vd, f.team);
      spawnRing(f.x, f.z, { r0: 0.3, r1: 1.8, dur: 0.3, color: 0xc9a8ff, op: 0.9 });
      showToastFor(f, '🧲 자석 블랙홀!');
    } else if (f.heroId === 'imp') {
      AU.sfx('shoot_imp');
      var px = Math.cos(ang) * 0.55, pz = -Math.sin(ang) * 0.55;
      spawnDoll(f, f.team, f.x + px, f.z + pz);
      spawnDoll(f, f.team, f.x - px, f.z - pz);
      spawnRing(f.x, f.z, { r0: 0.3, r1: 1.8, dur: 0.3, color: 0xffb03a, op: 0.9 });
      burst(f.x, 1.0, f.z, { n: 8, colors: [0xffd24a, 0xff7a2a], spd: 2.6, up: 2.4, g: 5, size: 0.14, life: 0.4 });
      showToastFor(f, '🔥 불꽃 인형 소환!');
    }
    return true;
  }
  function startDash(f, ang, dist, dur, onEnd) {
    f.dash = { t: 0, dur: dur, dx: Math.sin(ang), dz: Math.cos(ang), dist: dist, onEnd: onEnd, ang: ang };
    f.atkT = -1; f.dashFxT = 0;
  }
  function updateDash(f, dt) {
    var d = f.dash, step = d.dist * (dt / d.dur);
    f.x += d.dx * step; f.z += d.dz * step;
    resolveCollisions(f);
    f.aimAng = d.ang; f.ang = d.ang; f.lastAttackT = G.time;
    d.t += dt;
    var col = f.team === 'blue' ? 0x8fd4ff : 0xff8a7a;
    emit(f.x, 0.7 + Math.random() * 0.6, f.z, { color: col, spd: 0.3, up: 0.6, g: 0, size: 0.17, life: 0.32 });
    emit(f.x - d.dx * 0.5, 0.35 + Math.random() * 0.9, f.z - d.dz * 0.5, { color: 0xffffff, spd: 0.2, up: 0.4, g: 0, size: 0.13, life: 0.26 });
    // 대시 스미어: 발밑 센 팀컬러 섬광 + 잔상 링
    f.dashFxT -= dt;
    if (f.dashFxT <= 0) {
      f.dashFxT = 0.045;
      spawnFlash(f.x, 0.75, f.z, col, 2.2, 0.16, 0.7);
      spawnRing(f.x, f.z, { r0: 0.5, r1: 1.15, dur: 0.22, color: col, op: 0.55, y: 0.08 });
    }
    if (d.t >= d.dur) { f.dash = null; if (d.onEnd) d.onEnd(f); }
  }
  function brickSlam(f) {
    var R = 3.3;
    AU.sfx('hit_heavy');
    addShake(proximityShake(f.x, f.z, 0.85, 10));
    spawnRing(f.x, f.z, { r0: 0.6, r1: R + 0.25, dur: 0.45, color: 0xffc04a, op: 1 });
    spawnRing(f.x, f.z, { r0: 0.3, r1: R * 0.8, dur: 0.32, color: 0xffffff, op: 0.9 });
    spawnRing(f.x, f.z, { r0: R * 0.9, r1: R * 0.98, dur: 0.7, delay: 0.12, color: 0xff8a2a, op: 0.5 });
    burst(f.x, 0.4, f.z, { n: 22, colors: [0xe8c08a, 0xd9a667, 0xffd24a, 0xfff0c0], spd: 6.5, up: 4.5, g: 15, size: 0.2, life: 0.6 });
    for (var i = 0; i < G.fighters.length; i++) {
      var e = G.fighters[i]; if (!e.alive || e.team === f.team) continue;
      var d = dist2(e.x, e.z, f.x, f.z); if (d > R + e.def.radius) continue;
      damage(e, 230, f, { ang: Math.atan2(e.x - f.x, e.z - f.z), knock: 8, stun: 1.6, big: true });
    }
    for (var c = 0; c < G.crates.length; c++) { var cr = G.crates[c]; if (cr.alive && dist2(cr.cx, cr.cz, f.x, f.z) < R + 0.5) hurtCrate(cr, 400, f); }
  }
  function fireRail(f, ang) {
    var ox = f.x, oz = f.z, dx = Math.sin(ang), dz = Math.cos(ang), len = 16;
    for (var i = 0; i < G.fighters.length; i++) {
      var e = G.fighters[i]; if (!e.alive || e.team === f.team) continue;
      var ex = e.x - ox, ez = e.z - oz, t = ex * dx + ez * dz;
      if (t < 0.2 || t > len) continue;
      var perp = Math.abs(ex * dz - ez * dx);
      if (perp < 0.72 + e.def.radius * 0.5) damage(e, 330, f, { ang: ang, knock: 7.5, big: true });
    }
    for (var c = 0; c < G.crates.length; c++) { var cr = G.crates[c]; if (!cr.alive) continue; var tc = rayAABB(ox, oz, dx, dz, cr.cx, cr.cz, cr.hx, cr.hz); if (tc >= 0 && tc < len) hurtCrate(cr, 500, f); }
    var y = 1.06, sx = ox + dx * 0.7, sz = oz + dz * 0.7, ex2 = ox + dx * len, ez2 = oz + dz * len;
    spawnBeam(sx, y, sz, ex2, y, ez2, { w: 0.72, color: 0x9b6bff, dur: 0.5, op: 0.95 });
    spawnBeam(sx, y, sz, ex2, y, ez2, { w: 0.3, color: 0xffffff, dur: 0.42, op: 1 });
    for (var k = 0; k < 14; k++) { var tt = rand(1, 13); emit(ox + dx * tt, 1.05, oz + dz * tt, { color: k % 2 ? 0xd9c8ff : 0xffffff, spd: 1.6, up: 1.6, g: 2, size: 0.16, life: 0.4 }); }
    addShake(proximityShake(ox, oz, 0.5, 14));
    AU.sfx('hit_heavy');
  }

  // ============================================================
  //  젬
  // ============================================================
  function spawnGem(x, z, o) {
    o = o || {};
    for (var i = 0; i < G.gemPool.length; i++) {
      var g = G.gemPool[i]; if (g.on) continue;
      g.on = true; g.x = x; g.z = z; g.fx = o.fx === undefined ? x : o.fx; g.fz = o.fz === undefined ? z : o.fz; g.lift = 0;
      g.t = 0; g.dur = o.dur || 0; g.state = o.dur ? 'pop' : 'idle'; g.phase = Math.random() * 6.28;
      g.mesh.visible = true; g.mesh.position.set(g.fx, 1.0, g.fz);
      g.blob.visible = true; g.blob.position.set(g.fx, 0.045, g.fz);
      return g;
    }
  }
  function spawnMineGem() {
    var a = Math.random() * Math.PI * 2, r = rand(1.9, 2.9);
    var x = clamp(Math.cos(a) * r, -11.5, 11.5), z = clamp(Math.sin(a) * r * 0.8, -6.2, 6.2);
    var g = spawnGem(x, z, { fx: Math.cos(a) * 0.9, fz: Math.sin(a) * 0.9, dur: 0.6 });
    if (g) AU.sfx('gem_spawn');
  }
  function countFieldGems() { var n = 0; for (var i = 0; i < G.gemPool.length; i++) if (G.gemPool[i].on) n++; return n; }
  function updateGems(dt) {
    for (var i = 0; i < G.gemPool.length; i++) {
      var g = G.gemPool[i]; if (!g.on) continue;
      if (g.state === 'pop') {
        g.t += dt; var k = Math.min(1, g.t / g.dur);
        g.mesh.position.x = lerp(g.fx, g.x, k); g.mesh.position.z = lerp(g.fz, g.z, k);
        g.mesh.position.y = lerp(1.0, 0.4, k) + Math.sin(k * Math.PI) * 1.55;
        g.mesh.rotation.y += dt * 8;
        g.blob.position.set(g.mesh.position.x, 0.045, g.mesh.position.z);
        if (k >= 1) { g.state = 'idle'; burst(g.x, 0.4, g.z, { n: 4, colors: [0x7fe8ff, 0xffffff], spd: 1.4, up: 1.6, g: 4, size: 0.1, life: 0.35 }); }
      } else {
        // 자석 끌림
        if (G.state === 'playing' && !G.frozen) {
          var near = null, nd = 1.3;
          for (var j = 0; j < G.fighters.length; j++) {
            var f = G.fighters[j]; if (!f.alive || f.stunT > 0) continue;
            var d = dist2(f.x, f.z, g.x, g.z); if (d < nd) { nd = d; near = f; }
          }
          if (near) {
            var dx = near.x - g.x, dz = near.z - g.z, dl = Math.sqrt(dx * dx + dz * dz) || 1;
            var pull = Math.min(dl, (10.5 * (1.3 - nd / 1.3) + 1.6) * dt);
            g.x += dx / dl * pull; g.z += dz / dl * pull;
            g.lift = 0.45 + (1 - nd / 1.3) * 0.38;
            if (Math.random() < dt * 16) emit(g.x, g.lift, g.z, { color: 0x9feaff, spd: 0.4, up: 0.8, g: 0, size: 0.08, life: 0.2 });
          } else g.lift = 0;
        }
        g.mesh.position.set(g.x, (g.lift || 0.45) + Math.sin(G.time * 3 + g.phase) * 0.08, g.z);
        g.mesh.rotation.y += dt * 2.4;
        g.blob.position.set(g.x, 0.045, g.z);
        if (G.state === 'playing' && !G.frozen) {
          for (var q = 0; q < G.fighters.length; q++) {
            var p = G.fighters[q]; if (!p.alive || p.stunT > 0) continue;
            if (dist2(p.x, p.z, g.x, g.z) < 0.82 + p.def.radius * 0.4) { pickupGem(p, g); break; }
          }
        }
      }
    }
  }
  function pickupGem(f, g) {
    g.on = false; g.mesh.visible = false; g.blob.visible = false; g.lift = 0;
    f.gems++; addUlt(f, 7);
    if (f.isHuman) { G.stats.gems++; AU.sfx('gem', f.gems); }
    burst(g.x, 0.62, g.z, { n: 9, colors: [0x7fe8ff, 0xffffff, 0x3fb8ff], spd: 2.8, up: 3.2, g: 6, size: 0.13, life: 0.42 });
    spawnRing(f.x, f.z, { r0: 0.3, r1: 1.35, dur: 0.28, color: f.team === 'blue' ? 0x6fc4ff : 0xff7a6a, op: 0.85 });
    spawnFlash(g.x, 0.65, g.z, 0x8feaff, 1.3, 0.14, 0.55);
    if (f.isHuman) {
      G.zoomPunch = Math.min(1, G.zoomPunch + 0.12);
      if (f.hbGems) { f.hbGems.classList.remove('pop'); void f.hbGems.offsetWidth; f.hbGems.classList.add('pop'); }
      spawnDmgText(f.x, ((f.rig && f.rig.topY) || 2.22) + 0.3, f.z, 0, 'gem', '+1◆');
    }
  }
  function teamGems(team) { var s = 0; for (var i = 0; i < G.fighters.length; i++) { var f = G.fighters[i]; if (f.team === team) s += f.gems; } return s; }

  // ============================================================
  //  AI
  // ============================================================
  var _steerOut = { x: 0, z: 0 };
  function steerAroundWalls(x, z, vx, vz) {
    var l = Math.sqrt(vx * vx + vz * vz); if (l < 0.05) { _steerOut.x = vx; _steerOut.z = vz; return _steerOut; }
    var nx = vx / l, nz = vz / l, ax = x + nx * 1.05, az = z + nz * 1.05;
    for (var i = 0; i < G.walls.length; i++) {
      var w = G.walls[i], pad = 0.62;
      if (ax > w.cx - w.hx - pad && ax < w.cx + w.hx + pad && az > w.cz - w.hz - pad && az < w.cz + w.hz + pad) {
        var ddx = ax - w.cx, ddz = az - w.cz;
        var ex = (w.hx + pad) - Math.abs(ddx), ez = (w.hz + pad) - Math.abs(ddz);
        if (ex < ez) vx += (ddx < 0 ? -1 : 1) * 0.25; else vz += (ddz < 0 ? -1 : 1) * 0.25;
        vx += -nz * 1.0; vz += nx * 1.0;
      }
    }
    var mx = x + nx * 1.1, mz = z + nz * 1.1, md = Math.sqrt(mx * mx + mz * mz);
    if (md < 2.4) { var ang = Math.atan2(mz, mx); vx += -Math.sin(ang) * 0.9; vz += Math.cos(ang) * 0.9; }
    for (var c = 0; c < G.crates.length; c++) {
      var cr = G.crates[c]; if (!cr.alive) continue;
      if (ax > cr.cx - 1.15 && ax < cr.cx + 1.15 && az > cr.cz - 1.15 && az < cr.cz + 1.15) { vx += -(az - cr.cz) * 1.4; vz += (ax - cr.cx) * 1.4; }
    }
    _steerOut.x = vx; _steerOut.z = vz; return _steerOut;
  }

  function botThink(f, dt) {
    var b = f.bot;
    if (b._idle) { f.pcMoveX = 0; f.pcMoveZ = 0; return; }
    b.thinkT -= dt;
    if (b.thinkT <= 0) {
      b.thinkT = 0.13 + Math.random() * 0.09;
      var best = null, bd = 1e9;
      for (var i = 0; i < G.fighters.length; i++) {
        var e = G.fighters[i]; if (!e.alive || e.team === f.team) continue;
        var d = dist2(f.x, f.z, e.x, e.z); if (d > 13.5) continue;
        if (!visibleTo(f, e)) continue;
        if (d < bd) { bd = d; best = e; }
      }
      b.target = best;
      var tg = teamGems(f.team), low = f.hp < f.maxHp * 0.3, home = f.team === 'blue' ? -1 : 1;
      var sz = f.slot === 1 ? -1.8 : (f.slot === 2 ? 1.8 : 0);
      if (best && low && bd < 6.5) { b.tx = home * 9.6; b.tz = sz; b.mode = 'retreat'; }
      else if (tg >= 10 && f.gems > 0) { b.tx = home * 6.4; b.tz = sz * 0.8; b.mode = 'hold'; }
      else {
        var g = null, gd = 1e9;
        for (var k = 0; k < G.gemPool.length; k++) {
          var gg = G.gemPool[k]; if (!gg.on || gg.state !== 'idle') continue;
          var dd = dist2(f.x, f.z, gg.x, gg.z); if (dd < gd) { gd = dd; g = gg; }
        }
        if (g && gd < 12.5) { b.tx = g.x; b.tz = g.z; b.mode = 'gem'; }
        else if (tg >= 10) { b.tx = home * 5.6; b.tz = sz * 0.8; b.mode = 'hold'; }
        else {
          if (b.orbAng === undefined) b.orbAng = Math.atan2(f.z * 0.7, f.x);
          b.orbAng += 0.5 * (f.team === 'blue' ? 1 : -1);
          b.tx = Math.cos(b.orbAng) * 3.1; b.tz = Math.sin(b.orbAng) * 2.1; b.mode = 'mine';
        }
      }
      b.aimErr = (Math.random() - 0.5) * 0.26;
    }
    b.strafeT -= dt; if (b.strafeT <= 0) { b.strafeT = 1.0 + Math.random() * 2.0; if (Math.random() < 0.5) b.strafe = -b.strafe; }

    var vx = 0, vz = 0;
    var mx = b.tx - f.x, mz = b.tz - f.z, ml = Math.sqrt(mx * mx + mz * mz);
    var tgt = (b.target && b.target.alive && visibleTo(f, b.target)) ? b.target : null;
    if (tgt) {
      var dx = tgt.x - f.x, dz = tgt.z - f.z, d = Math.sqrt(dx * dx + dz * dz) || 1;
      var ax = dx / d, az = dz / d, pref = f.def.botRange;
      var mvx = 0, mvz = 0;
      if (d < pref * 0.72) { mvx -= ax; mvz -= az; }
      else if (d > pref * 1.28) { mvx += ax; mvz += az; }
      var px = -az * b.strafe, pz = ax * b.strafe;
      mvx += px * 0.85; mvz += pz * 0.85;
      if (b.mode === 'retreat') { vx = mx / (ml || 1); vz = mz / (ml || 1); if (ml < 0.5) { vx = px; vz = pz; } }
      else if (ml > 0.45 && b.mode !== 'mine') { vx = mx / ml * 0.85 + mvx * 0.55; vz = mz / ml * 0.85 + mvz * 0.55; }
      else { vx = mvx * 0.85; vz = mvz * 0.85; }
      var aim = Math.atan2(dx, dz) + b.aimErr;
      f.aimAng = aim;
      var rangeMax = f.def.range + (f.heroId === 'brick' ? 0.3 : 0);
      if (d <= rangeMax && f.fireCd <= 0 && f.ammo > 0 && f.atkT < 0 && f.stunT <= 0 && !f.dash) {
        var aligned = f.heroId === 'morta' || Math.abs(angDiff(aim, f.ang)) < 0.42;
        if (aligned) {
          if (f.heroId === 'morta') {
            var sp = d * 0.1;
            fireWeapon(f, aim, tgt.x + (Math.random() - 0.5) * sp, tgt.z + (Math.random() - 0.5) * sp);
          } else fireWeapon(f, aim, tgt.x, tgt.z);
        }
      }
      if (f.ult >= 100 && f.atkT < 0 && f.stunT <= 0 && !f.dash && f.fireCd <= 0.15 && G.state === 'playing') {
        if (d < f.def.ultRange) {
          if (f.heroId === 'morta') tryUlt(f, aim, tgt.x, tgt.z);
          else if (f.heroId === 'brick') { if (d < 6.5) tryUlt(f, aim); }
          else if (f.heroId === 'nox') { if (d < 7.5) tryUlt(f, aim); }
          else if (f.heroId === 'veil') { if (Math.abs(angDiff(aim, f.ang)) < 0.35) tryUlt(f, aim); }
          else if (f.heroId === 'jet') { if (d < 8.5) tryUlt(f, aim); }
          else if (f.heroId === 'miso') { if (d < 5.5) tryUlt(f, aim, tgt.x, tgt.z); }
          else if (f.heroId === 'volt') { if (d < 6.6) tryUlt(f, aim, tgt.x, tgt.z); }
          else if (f.heroId === 'imp') { if (d < 7.4) tryUlt(f, aim, tgt.x, tgt.z); }
        }
      }
    } else {
      if (ml > 0.3) { vx = mx / ml; vz = mz / ml; if (ml > 0.65) f.aimAng = Math.atan2(mx, mz); }
      else f.aimAng = Math.atan2(-f.x, -f.z);
    }
    // 미소: 다친 아군(또는 자신)이 있으면 국물 파동/힐 장판
    if (f.heroId === 'miso' && f.stunT <= 0 && !f.dash && f.atkT < 0 && G.state === 'playing') {
      var hurt = null, hr = 0.62;
      for (var hi = 0; hi < G.fighters.length; hi++) {
        var al = G.fighters[hi]; if (!al.alive || al.team !== f.team) continue;
        var ratio = al.hp / al.maxHp; if (ratio < hr) { hr = ratio; hurt = al; }
      }
      if (hurt) {
        var ha = Math.atan2(hurt.x - f.x, hurt.z - f.z);
        f.aimAng = ha;
        if (f.fireCd <= 0 && f.ammo > 0 && Math.abs(angDiff(ha, f.ang)) < 0.55 && dist2(f.x, f.z, hurt.x, hurt.z) < f.def.range * 0.85) fireWeapon(f, ha, hurt.x, hurt.z);
        if (f.ult >= 100 && f.fireCd <= 0.2 && f.atkT < 0) tryUlt(f, ha, hurt.x, hurt.z);
      }
    }
    var res = steerAroundWalls(f.x, f.z, vx, vz);
    vx = res.x; vz = res.z;
    var vl = Math.sqrt(vx * vx + vz * vz); if (vl > 1) { vx /= vl; vz /= vl; }
    f.pcMoveX = vx; f.pcMoveZ = vz;
    if (vl > 0.25) {
      var moved = Math.abs(f.x - b.lx) + Math.abs(f.z - b.lz);
      b.lx = f.x; b.lz = f.z;
      if (moved < 0.006 && !f.dash) {
        b.stuckT += dt;
        if (b.stuckT > 0.5) { b.stuckT = 0; b.strafe = -b.strafe; b.tx += rand(-2.6, 2.6); b.tz += rand(-1.6, 1.6); b.thinkT = 0.7; b.lx = f.x + rand(-1, 1); b.lz = f.z + rand(-1, 1); }
      } else b.stuckT = Math.max(0, b.stuckT - dt * 2);
    }
  }

  // ============================================================
  //  사람 입력 처리
  // ============================================================
  function aimDistFor(f, frac) {
    if (f.heroId === 'morta') return lerp(f.def.minRange, f.def.range, frac);
    return f.def.range * frac;
  }
  function mouseGround(out) {
    ndc.set((input.mx / W) * 2 - 1, -(input.my / H) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    return !!raycaster.ray.intersectPlane(groundPlane, out);
  }
  function humanControl(dt) {
    var f = G.player; if (!f) return;
    var mx = ((input.keys['KeyD'] || input.keys['ArrowRight']) ? 1 : 0) - ((input.keys['KeyA'] || input.keys['ArrowLeft']) ? 1 : 0) + input.joyMove.x;
    var mz = ((input.keys['KeyS'] || input.keys['ArrowDown']) ? 1 : 0) - ((input.keys['KeyW'] || input.keys['ArrowUp']) ? 1 : 0) + input.joyMove.y;
    f.pcMoveX = clamp(mx, -1, 1); f.pcMoveZ = clamp(mz, -1, 1);
    if (!f.alive) { hideAimHelpers(); return; }
    if (input.joyAim.active && (Math.abs(input.joyAim.x) + Math.abs(input.joyAim.y) > 0.14)) {
      input.aimAng = Math.atan2(input.joyAim.x, input.joyAim.y);
      input.aimMode = 'stick';
      var frac = clamp(input.joyAim.len || 0.7, 0.32, 1);
      input.groundX = f.x + Math.sin(input.aimAng) * aimDistFor(f, frac);
      input.groundZ = f.z + Math.cos(input.aimAng) * aimDistFor(f, frac);
    } else if (!G.isTouch) {
      if (mouseGround(gp)) {
        var dx = gp.x - f.x, dz = gp.z - f.z, dl = Math.sqrt(dx * dx + dz * dz);
        if (dl > 0.35) { input.aimAng = Math.atan2(dx, dz); input.aimMode = 'mouse'; }
        input.groundX = gp.x; input.groundZ = gp.z;
      }
    } else {
      var e = nearestEnemy(f, true);
      input.autoTarget = e;
      if (e) {
        input.aimAng = Math.atan2(e.x - f.x, e.z - f.z);
        input.groundX = e.x; input.groundZ = e.z;
      } else {
        input.groundX = f.x + Math.sin(input.aimAng) * f.def.range * 0.7;
        input.groundZ = f.z + Math.cos(input.aimAng) * f.def.range * 0.7;
      }
      input.aimMode = 'auto';
    }
    updateAimHelpers(f);
  }
  function hideAimHelpers() {
    if (!aimHelpers) return;
    aimHelpers.arrow.visible = false; aimHelpers.mortarRing.visible = false; aimHelpers.mortarDot.visible = false;
  }
  function updateAimHelpers(f) {
    var ah = aimHelpers;
    if (G.state !== 'playing' || !f.alive || G.frozen) { hideAimHelpers(); return; }
    ah.arrow.visible = true;
    ah.arrow.position.set(f.x + Math.sin(input.aimAng) * 1.3, 0.1, f.z + Math.cos(input.aimAng) * 1.3);
    ah.arrow.rotation.set(Math.PI / 2, input.aimAng, 0);
    if (f.heroId === 'morta') {
      var tx = input.groundX, tz = input.groundZ;
      var dx = tx - f.x, dz = tz - f.z, dl = Math.sqrt(dx * dx + dz * dz) || 1;
      var dcl = clamp(dl, f.def.minRange, f.def.range);
      var tx2 = f.x + dx / dl * dcl, tz2 = f.z + dz / dl * dcl;
      input.groundX = tx2; input.groundZ = tz2;
      ah.mortarRing.position.set(tx2, 0.09, tz2); ah.mortarRing.scale.set(f.def.blast, f.def.blast, 1);
      ah.mortarRing.material.opacity = 0.55 + 0.25 * Math.sin(G.time * 9);
      ah.mortarRing.visible = true;
      ah.mortarDot.position.set(tx2, 0.095, tz2); ah.mortarDot.visible = true;
    } else { ah.mortarRing.visible = false; ah.mortarDot.visible = false; }
  }
  function humanActions(dt) {
    var f = G.player; if (!f || !f.alive || f.stunT > 0 || f.dash || G.frozen || G.state !== 'playing') return;
    if (!G.isTouch && input.down && f.fireCd <= 0 && f.ammo > 0 && f.atkT < 0) doHumanFire();
  }
  function doHumanFire() {
    var f = G.player; if (!f || !f.alive) return;
    var ang = input.aimAng, tx = input.groundX, tz = input.groundZ;
    if (input.aimMode === 'auto' && input.autoTarget && input.autoTarget.alive) {
      ang = Math.atan2(input.autoTarget.x - f.x, input.autoTarget.z - f.z);
      tx = input.autoTarget.x; tz = input.autoTarget.z;
    }
    if (f.heroId === 'morta') {
      var dx = tx - f.x, dz = tz - f.z, dl = Math.sqrt(dx * dx + dz * dz) || 1;
      var dd = clamp(dl, f.def.minRange, f.def.range);
      tx = f.x + dx / dl * dd; tz = f.z + dz / dl * dd;
    }
    return fireWeapon(f, ang, tx, tz);
  }
  function humanFireDir(nx, ny, frac) {
    var f = G.player; if (!f || !f.alive) return;
    var l = Math.sqrt(nx * nx + ny * ny) || 1; nx /= l; ny /= l;
    var ang = Math.atan2(nx, ny);
    var tx = f.x + nx * aimDistFor(f, clamp(frac, 0.32, 1)), tz = f.z + ny * aimDistFor(f, clamp(frac, 0.32, 1));
    input.aimAng = ang; input.groundX = tx; input.groundZ = tz;
    return fireWeapon(f, ang, tx, tz);
  }
  function humanUlt() {
    var f = G.player; if (!f || !f.alive || f.stunT > 0 || f.dash || f.railCharge || G.frozen || G.state !== 'playing') return;
    if (f.ult < 100) return;
    var ang = input.aimAng, tx = input.groundX, tz = input.groundZ;
    if (input.aimMode === 'auto' && input.autoTarget && input.autoTarget.alive) {
      ang = Math.atan2(input.autoTarget.x - f.x, input.autoTarget.z - f.z);
      tx = input.autoTarget.x; tz = input.autoTarget.z;
    }
    if (f.heroId === 'morta') {
      var dx = tx - f.x, dz = tz - f.z, dl = Math.sqrt(dx * dx + dz * dz) || 1;
      var dd = clamp(dl, 1.6, 7.5);
      tx = f.x + dx / dl * dd; tz = f.z + dz / dl * dd;
    }
    tryUlt(f, ang, tx, tz);
  }

  // ============================================================
  //  파이터 업데이트
  // ============================================================
  function updateFighter(f, dt) {
    if (!f.alive) {
      f.respawnT -= dt;
      if (f.respawnT <= 0 && G.state === 'playing') respawnFighter(f);
      return;
    }
    f.invulnT = Math.max(0, f.invulnT - dt);
    f.fireCd = Math.max(0, f.fireCd - dt);
    f.flashT = Math.max(0, f.flashT - dt);
    if (f.popT > 0) f.popT = Math.max(0, f.popT - dt);
    if (f.stunT > 0) f.stunT = Math.max(0, f.stunT - dt);
    if (f.overdriveT > 0) {
      f.overdriveT = Math.max(0, f.overdriveT - dt);
      f.ammo = f.def.ammoMax; f.reloadT = 0;
      if (Math.random() < dt * 40) emit(f.x + rand(-0.3, 0.3), 0.4 + rand(0, 1.2), f.z + rand(-0.3, 0.3), { color: Math.random() < 0.5 ? 0x7fe4ff : 0xffe14a, spd: 0.3, up: 1.2, g: 0, size: 0.11, life: 0.28 });
    }
    if (f.inZoneT > 0) f.inZoneT = Math.max(0, f.inZoneT - dt);
    if (f.hopV !== 0 || f.hopY > 0) {
      f.hopV -= 15 * dt; f.hopY += f.hopV * dt;
      if (f.hopY <= 0) { f.hopY = 0; f.hopV = 0; }
    }
    if (f.stealthT > 0) { f.stealthT -= dt; if (f.stealthT <= 0) { f.stealthT = 0; f.stealthBonus = 0; } }
    if (f.atkT >= 0) { f.atkT += dt / Math.max(0.05, f.atkDur); if (f.atkT >= 1) f.atkT = -1; }
    if (f.ultAnimT >= 0) { f.ultAnimT += dt / Math.max(0.05, f.ultAnimDur); if (f.ultAnimT >= 1) f.ultAnimT = -1; }
    if (f.railCharge) { f.railCharge.t -= dt; if (f.railCharge.t <= 0) { var rc = f.railCharge; f.railCharge = null; fireRail(f, rc.ang); } }
    if (f.ammo < f.def.ammoMax) {
      f.reloadT += dt;
      if (f.reloadT >= f.def.reload) { f.reloadT -= f.def.reload; f.ammo++; }
    } else f.reloadT = 0;

    var moving = 0;
    if (G.state === 'playing' && !G.frozen) {
      if (f.dash) { updateDash(f, dt); moving = 1; }
      else if (f.stunT <= 0) {
        if (!f.isHuman) botThink(f, dt);
        var mx = f.pcMoveX || 0, mz = f.pcMoveZ || 0, ml = Math.sqrt(mx * mx + mz * mz);
        if (ml > 1) { mx /= ml; mz /= ml; ml = 1; }
        var spd = f.def.speed * (f.stealthT > 0 ? 1.65 : 1) * (f.overdriveT > 0 ? 1.42 : 1) * (f.inZoneT > 0 ? 1.16 : 1);
        if (f.isHuman) f.aimAng = input.aimAng;
        f.x += (mx * spd + f.kx) * dt; f.z += (mz * spd + f.kz) * dt;
        moving = ml;
        f.kx *= Math.exp(-dt * 8.5); f.kz *= Math.exp(-dt * 8.5);
        var da = angDiff(f.aimAng, f.ang), maxTurn = dt * (f.atkT >= 0 ? 30 : 15);
        f.ang += clamp(da, -maxTurn, maxTurn);
        resolveCollisions(f);
        if (f.isHuman) humanActions(dt);
      } else {
        f.x += f.kx * dt; f.z += f.kz * dt; f.kx *= Math.exp(-dt * 8); f.kz *= Math.exp(-dt * 8);
        resolveCollisions(f);
        if (Math.random() < dt * 7) emit(f.x + rand(-0.3, 0.3), 1.95, f.z + rand(-0.3, 0.3), { color: 0xffe14a, spd: 0.6, up: 1.6, g: 2, size: 0.12, life: 0.5 });
      }
    } else {
      // 준비/결과: 넉백만 정리
      f.kx *= Math.exp(-dt * 8); f.kz *= Math.exp(-dt * 8);
    }

    // 모델 갱신
    f.root.position.set(f.x, f.hopY, f.z);
    f.root.rotation.y = f.ang;
    if (f.shadow) { f.shadow.position.y = 0.036 - f.hopY; var shk = 1 - Math.min(0.35, f.hopY * 0.45); f.shadow.scale.set(shk, shk, 1); }
    var hidden = isHiddenF(f);
    if (G.state === 'playing' || G.state === 'over') {
      var viewer = G.player;
      var dToP = viewer ? dist2(f.x, f.z, viewer.x, viewer.z) : 99;
      if (f.team !== 'blue' && hidden && dToP > 2.3 && viewer && viewer.alive) f.root.visible = false;
      else f.root.visible = true;
    }
    var op = 1;
    if (f.stealthT > 0) op = 0.34;
    if (bushAt(f.x, f.z)) op = Math.min(op, f.isHuman ? 0.5 : 0.66);
    f.rig.setOpacity(op);
    f.rig.setFlash(Math.min(1, f.flashT / 0.11));
    var popS = f.popT > 0 ? 1 + 0.15 * Math.sin((f.popT / 0.16) * Math.PI) : 1;
    f.rig.group.scale.setScalar(popS);
    f.marker.visible = !(f.invulnT > 0 && Math.floor(G.time * 14) % 2 === 0);
    f.marker.rotation.y += dt * (f.isHuman ? 1.6 : 0.8);
    if (f.isHuman) f.marker.scale.setScalar(1 + Math.sin(G.time * 6) * 0.035);
    if (f.ultRing) {
      var ur = f.ultRing, uReady = f.alive && f.ult >= 100 && G.state === 'playing';
      if (uReady) {
        if (!ur.g.visible) ur.g.visible = true;
        var up = 0.5 + 0.5 * Math.sin(G.time * 7.5);
        ur.spin.rotation.y = G.time * 2.4;
        var usc = 0.98 + 0.1 * up;
        ur.r1.scale.set(usc, usc, 1); ur.r0.scale.set(usc, usc, 1);
        ur.m1.opacity = 0.8 + 0.18 * up;
        ur.m2.opacity = 0.6 + 0.38 * up;
        ur.m3.opacity = 0.55 + 0.4 * up;
        // 금빛 발밑 글로우 펄스(완충 순간 더 밝고 넓게)
        ur.m4.opacity = 0.24 + 0.34 * up;
        var gsc = 0.9 + 0.18 * up;
        ur.glow.scale.set(gsc, gsc, 1);
      } else if (ur.g.visible) ur.g.visible = false;
    }
    var speedWorld = f.dash ? 6.5 : moving * f.def.speed * (f.stealthT > 0 ? 1.65 : 1) * (f.overdriveT > 0 ? 1.42 : 1) * (f.inZoneT > 0 ? 1.16 : 1);
    _rigSt.t = G.animT + f.phase; _rigSt.speed = speedWorld; _rigSt.atk = f.atkT; _rigSt.ult = f.ultAnimT; _rigSt.stunned = f.stunT > 0; _rigSt.overdrive = f.overdriveT > 0;
    f.rig.update(dt, _rigSt);
    if (moving > 0.5 && Math.random() < dt * 6) emit(f.x - Math.sin(f.ang) * 0.25, 0.1, f.z - Math.cos(f.ang) * 0.25, { color: 0xecd0a0, spd: 0.5, up: 0.9, g: 3, size: 0.1, life: 0.32 });
  }

  // ============================================================
  //  HUD / 오버레이
  // ============================================================
  function projectXYZ(x, y, z, out) {
    _pv.set(x, y, z).project(camera);
    out.x = (_pv.x * 0.5 + 0.5) * W; out.y = (-_pv.y * 0.5 + 0.5) * H; out.vis = _pv.z < 1 && _pv.z > -1;
  }
  function updateHpBars() {
    if (G.state === 'title') return;
    for (var i = 0; i < G.fighters.length; i++) {
      var f = G.fighters[i], el = f.hpEl;
      if (!f.alive || !f.root.visible) { if (f._lastVis !== false) { el.style.display = 'none'; f._lastVis = false; } continue; }
      var topY = (f.rig && f.rig.topY) || 2.22;
      projectXYZ(f.x, topY + f.hopY, f.z, _pOut);
      if (!_pOut.vis) { if (f._lastVis !== false) { el.style.display = 'none'; f._lastVis = false; } continue; }
      if (f._lastVis !== true) { el.style.display = 'flex'; f._lastVis = true; }
      el.style.transform = 'translate(' + _pOut.x.toFixed(1) + 'px,' + _pOut.y.toFixed(1) + 'px) translate(-50%,-100%)';
      var hpI = Math.max(0, Math.round(f.hp));
      if (hpI !== f._lastHp) {
        var pct = clamp(f.hp / f.maxHp * 100, 0, 100).toFixed(1) + '%';
        f.hbFill.style.width = pct; if (f.hbGhost) f.hbGhost.style.width = pct; f._lastHp = hpI;
        el.classList.toggle('low', f.hp / f.maxHp < 0.3);
      }
      if (f.gems !== f._lastGems) { f.hbGems.textContent = f.gems > 0 ? '◆' + f.gems : ''; f._lastGems = f.gems; }
      if (f.isHuman && f.hbPips) {
        var step = Math.round(clamp(f.reloadT / f.def.reload, 0, 1) * 10);
        if (f._lastAmmo !== f.ammo || f._lastReloadStep !== step) {
          f._lastAmmo = f.ammo; f._lastReloadStep = step;
          for (var pi = 0; pi < f.hbPips.length; pi++) {
            var pip = f.hbPips[pi];
            if (pi < f.ammo) { pip.className = 'on'; pip.style.removeProperty('--r'); }
            else if (pi === f.ammo) { pip.className = 'ch'; pip.style.setProperty('--r', (step * 10) + '%'); }
            else { pip.className = ''; pip.style.removeProperty('--r'); }
          }
        }
      }
    }
  }
  var _lastCdState = '';
  function updateHud(dt) {
    var bg = teamGems('blue'), rg = teamGems('red');
    if (numBlue.textContent !== String(bg)) numBlue.textContent = bg;
    if (numRed.textContent !== String(rg)) numRed.textContent = rg;
    var bw = Math.min(10, bg) * 10 + '%', rw = Math.min(10, rg) * 10 + '%';
    if (barBlue.style.width !== bw) barBlue.style.width = bw;
    if (barRed.style.width !== rw) barRed.style.width = rw;

    var cdB = G.cd.blue, cdR = G.cd.red, activeCd = null, cdTeam = null;
    if (cdB !== null && (cdR === null || cdB <= cdR)) { activeCd = cdB; cdTeam = 'blue'; }
    else if (cdR !== null) { activeCd = cdR; cdTeam = 'red'; }
    if (G.state === 'playing' && activeCd !== null && activeCd > 0) {
      var sec = Math.ceil(activeCd);
      if (clockTxt.textContent !== String(sec)) clockTxt.textContent = sec;
      var cdLabel = cdTeam === 'blue' ? '블루 카운트' : '레드 카운트';
      if (clockSub.textContent !== cdLabel) clockSub.textContent = cdLabel;
      if (!clockEl.classList.contains('cd')) clockEl.classList.add('cd');
      if (sec !== G.lastTick) { if (sec <= 5 && sec > 0) AU.sfx('tick'); G.lastTick = sec; }
    } else {
      var ts = fmtTime(G.matchT);
      if (clockTxt.textContent !== ts) clockTxt.textContent = ts;
      if (clockSub.textContent !== '젬 10개') clockSub.textContent = '젬 10개';
      if (clockEl.classList.contains('cd')) clockEl.classList.remove('cd');
    }

    // 플레이어 카드
    var p = G.player;
    if (!p) return;
    var hp = Math.max(0, Math.round(p.hp));
    if (p.alive) {
      pcHpFill.style.width = clamp(p.hp / p.maxHp * 100, 0, 100).toFixed(1) + '%';
      var txt = String(hp);
      if (pcHpTxt.textContent !== txt) pcHpTxt.textContent = txt;
    } else {
      pcHpFill.style.width = '0%';
      var t2 = '리스폰 ' + Math.max(0, p.respawnT).toFixed(1) + '초';
      if (pcHpTxt.textContent !== t2) pcHpTxt.textContent = t2;
    }
    if (!p.alive) {
      respawnTip.style.display = 'block';
      var rt = '리스폰까지 ' + Math.max(0, p.respawnT).toFixed(1) + '초';
      if (respawnTip.textContent !== rt) respawnTip.textContent = rt;
    } else if (respawnTip.style.display !== 'none') respawnTip.style.display = 'none';

    // 탄약 칸 (영웅별 3~4칸)
    for (var i = 0; i < ammoEls.length; i++) {
      var fv = i < p.ammo ? 1 : (i === p.ammo ? clamp(p.reloadT / p.def.reload, 0, 1) : 0);
      ammoEls[i].style.setProperty('--f', fv.toFixed(2));
    }
    // 궁극기
    var uv = Math.round(p.ult);
    if (ultBtn._lastU !== uv) { ultBtn.style.setProperty('--p', String(uv)); ultBtn._lastU = uv; }
    var ready = p.ult >= 100;
    if (ultBtn._ready !== ready) { ultBtn.classList.toggle('ready', ready); ultBtn._ready = ready; }

    // 왕관 (카운트다운 리더)
    var crownF = null;
    if (activeCd !== null && cdTeam) {
      var best = -1;
      for (var k = 0; k < G.fighters.length; k++) { var cf = G.fighters[k]; if (!cf.alive || cf.team !== cdTeam) continue; if (cf.gems > best) { best = cf.gems; crownF = cf; } }
    }
    if (crownF) {
      projectXYZ(crownF.x, ((crownF.rig && crownF.rig.topY) || 2.22) + 0.32 + crownF.hopY, crownF.z, _pOut);
      if (_pOut.vis) { crownEl.style.display = 'block'; crownEl.style.transform = 'translate(' + _pOut.x.toFixed(1) + 'px,' + _pOut.y.toFixed(1) + 'px) translate(-50%,-100%)'; }
      else crownEl.style.display = 'none';
    } else if (crownEl.style.display !== 'none') crownEl.style.display = 'none';
  }

  // ============================================================
  //  경기 흐름
  // ============================================================
  function updateCountdown(dt) {
    var teams = ['blue', 'red'];
    for (var i = 0; i < teams.length; i++) {
      var team = teams[i];
      if (G.state !== 'playing') return;
      var cnt = teamGems(team);
      if (cnt >= 10) {
        if (G.cd[team] === null) {
          G.cd[team] = 15.0; G.lastTick = -1;
          showBanner(team === 'blue' ? '블루팀 카운트다운!' : '레드팀 카운트다운!', 1.1);
          AU.sfx('ult_ready');
        }
        G.cd[team] -= dt;
        if (G.cd[team] <= 0) { G.cd[team] = 0; endMatch(team); return; }
      } else G.cd[team] = null;
    }
  }
  function endMatch(winner) {
    if (G.state === 'over') return;
    G.state = 'over'; G.winner = winner; G.endT = 1.0; G.resultShown = false;
    commitRecords(); // 통산 기록은 경기 종료 시점에만 저장 (로드 시 저장·쓰기 금지)
    showBanner(winner === 'blue' ? '승리! 🏆' : '패배…', 1.1);
    AU.sfx(winner === 'blue' ? 'win' : 'lose');
    addShake(0.3);
    input.down = false;
    hideThreatPtr();
  }
  function showResult() {
    G.resultShown = true;
    var win = G.winner === 'blue';
    rTitle.textContent = win ? '승리! 🏆' : '패배…';
    rTitle.className = 'rTitle' + (win ? '' : ' lose');
    var bg = teamGems('blue'), rg = teamGems('red');
    rSub.textContent = win ? ('블루팀 젬 그랩 성공! ' + bg + ' : ' + rg) : ('레드팀이 먼저 젬 10개를 지켰다… ' + bg + ' : ' + rg);
    stKills.textContent = G.stats.kills;
    stDmg.textContent = G.stats.dmg.toLocaleString('ko-KR');
    stGems.textContent = G.stats.gems;
    stTime.textContent = fmtTime(G.matchT);
    // 매치 MVP (처치·피해·젬·승리 보너스 점수)
    var mvp = null, mvpScore = -1e9;
    for (var i = 0; i < G.fighters.length; i++) {
      var f = G.fighters[i];
      var sc = (f.kills || 0) * 100 + (f.dmgDealt || 0) * 0.05 + f.gems * 20 + (f.team === G.winner ? 60 : 0);
      if (sc > mvpScore) { mvpScore = sc; mvp = f; }
    }
    if (mvp) {
      var mm = META[mvp.heroId];
      rMvp.innerHTML = '<b>🏆 MVP</b><span>' + mm.emoji + ' ' + mm.name + '</span>' + (mvp.isHuman ? '<em>나</em>' : '');
      rMvp.className = 'rMvp' + (mvp.isHuman ? ' me' : '');
      G.mvpIdx = G.fighters.indexOf(mvp);
    }
    // 영웅별 통산 기록 (endMatch에서 저장한 결과 표시)
    var lr = G.lastRec;
    if (lr) {
      rRec.innerHTML = META[lr.hero].name + ' 통산 ' + lr.wins + '승 · 최다 ' + lr.best + '킬' + (lr.newBest ? '<em>신기록!</em>' : '');
    } else rRec.textContent = '';
    resultEl.classList.add('show');
  }

  function disposeTree(obj) {
    obj.traverse(function (o) {
      if (o.geometry) { try { o.geometry.dispose(); } catch (e) {} }
      if (o.material) {
        if (Array.isArray(o.material)) { for (var i = 0; i < o.material.length; i++) { try { o.material[i].dispose(); } catch (e2) {} } }
        else { try { o.material.dispose(); } catch (e3) {} }
      }
    });
  }
  function clearMatch() {
    if (G.fighters.length) {
      for (var i = 0; i < G.fighters.length; i++) {
        var f = G.fighters[i]; scene.remove(f.root); disposeTree(f.root);
        if (f.hpEl && f.hpEl.parentNode) f.hpEl.parentNode.removeChild(f.hpEl);
      }
    }
    G.fighters = []; G.player = null; G.pending = [];
    G.cd = { blue: null, red: null }; G.shake = 0; G.frozen = false;
    for (var g = 0; g < G.gemPool.length; g++) { var gm = G.gemPool[g]; gm.on = false; gm.mesh.visible = false; gm.blob.visible = false; }
    for (var b = 0; b < G.bombs.length; b++) { var bm = G.bombs[b]; bm.on = false; bm.m.visible = false; bm.ring.visible = false; bm.ringOn = false; }
    for (var s = 0; s < G.shurikens.length; s++) { G.shurikens[s].on = false; G.shurikens[s].m.visible = false; }
    for (var r = 0; r < G.rings.length; r++) { G.rings[r].on = false; G.rings[r].m.visible = false; }
    for (var e = 0; e < G.beams.length; e++) { G.beams[e].on = false; G.beams[e].m.visible = false; }
    for (var p = 0; p < G.parts.length; p++) { G.parts[p].on = false; G.parts[p].m.visible = false; }
    for (var d = 0; d < G.dmgPool.length; d++) { G.dmgPool[d].on = false; G.dmgPool[d].el.style.display = 'none'; }
    for (var sh = 0; sh < G.shots.length; sh++) { G.shots[sh].on = false; G.shots[sh].m.visible = false; }
    for (var ff = 0; ff < G.flashes.length; ff++) { G.flashes[ff].on = false; G.flashes[ff].m.visible = false; }
    for (var sl2 = 0; sl2 < G.slashes.length; sl2++) { G.slashes[sl2].on = false; G.slashes[sl2].m.visible = false; }
    for (var ww = 0; ww < G.waves.length; ww++) { G.waves[ww].on = false; G.waves[ww].m.visible = false; }
    for (var vv = 0; vv < G.vortexes.length; vv++) { G.vortexes[vv].on = false; G.vortexes[vv].m.visible = false; }
    for (var dd = 0; dd < G.dolls.length; dd++) { G.dolls[dd].on = false; G.dolls[dd].m.visible = false; }
    for (var zz = 0; zz < G.zones.length; zz++) { G.zones[zz].on = false; G.zones[zz].m.visible = false; }
    for (var c = 0; c < G.crates.length; c++) { var cr = G.crates[c]; cr.alive = true; cr.hp = cr.maxHp; cr.mesh.visible = true; cr.mesh.scale.set(1, 1, 1); cr.wob = 0; }
    for (var dha = 0; dha < G.dirHits.length; dha++) { G.dirHits[dha].on = false; G.dirHits[dha].el.style.display = 'none'; G.dirHits[dha].el.style.opacity = '0'; }
    G.lowHpK = 0; G._lowHpOn = false; G.hitEdgeK = 0; G.fireKick = 0;
    if (lowHpVig) lowHpVig.style.opacity = '0';
    if (hitEdge) hitEdge.style.opacity = '0';
    G.hitstop = 0; G.zoomPunch = 0; G.camDyn = 1; CAM.kx = 0; CAM.kz = 0; CAM.vx = 0; CAM.vz = 0;
    hideAimHelpers();
    crownEl.style.display = 'none';
    respawnTip.style.display = 'none';
    killToast.classList.remove('show');
    hideThreatPtr(); TP.x = -999; TP.y = -999; TP.ang = -999; TP.idx = -1; TP.kind = ''; TP.gems = 0; TP.name = ''; TP.dist = 0;
    if (threatPtr) { threatPtr.classList.remove('gem'); threatPtr.style.transform = 'translate(-999px,-999px)'; }
    calloutReset();
  }

  function startMatch(heroId) {
    if (heroId) G.selectedHero = heroId;
    clearShowcase(); clearMatch(); bannerReset();
    AU.unlock(); AU.startBgm();
    titleEl.classList.remove('show'); resultEl.classList.remove('show');
    hudEl.classList.add('show'); document.body.classList.add('playing');
    G.state = 'playing'; G.frozen = true; G.frozenT = 1.7; G.matchT = 0; G.cd = { blue: null, red: null }; G.lastTick = -1;
    G.shake = 0; G.winner = null; G.resultShown = false; G.stats = { kills: 0, dmg: 0, gems: 0 }; G.gemTimer = 0.6; G.pending = [];
    G.streakN = 0; G.streakT = 99; G.lastCallout = ''; G.lastRec = null; G.hitConfirms = 0; G.killConfirms = 0; G.shocks = 0; G.mvpIdx = -1;
    G.hitstop = 0; G.zoomPunch = 0; G.camDyn = 1; CAM.kx = 0; CAM.kz = 0; CAM.vx = 0; CAM.vz = 0;
    CAM.fx = -10.4; CAM.fz = 0;
    var n = ORDER.length;
    var i = ORDER.indexOf(G.selectedHero); if (i < 0) i = 0;
    var blueHeroes = [G.selectedHero, ORDER[(i + 1) % n], ORDER[(i + 3) % n]];
    var redHeroes = [ORDER[(i + 2) % n], ORDER[(i + 4) % n], ORDER[(i + 5) % n]];
    for (var s = 0; s < 3; s++) G.fighters.push(makeFighter(blueHeroes[s], 'blue', s, s === 0));
    for (var r = 0; r < 3; r++) G.fighters.push(makeFighter(redHeroes[r], 'red', r, false));
    G.player = G.fighters[0];
    for (var k = 0; k < G.fighters.length; k++) {
      var f = G.fighters[k]; spawnPosFor(f); f.ang = f.aimAng = f.team === 'blue' ? Math.PI / 2 : -Math.PI / 2;
      f.root.position.set(f.x, 0, f.z); f.root.rotation.y = f.ang; f.bot.lx = f.x; f.bot.lz = f.z;
    }
    var pm = META[G.selectedHero];
    pcAvatar.textContent = pm.emoji; pcAvatar.style.setProperty('--c1', pm.color);
    pcName.textContent = pm.name; pcRole.textContent = pm.role;
    // 탄약 바를 영웅의 탄창 수에 맞춰 재구성 (제트 4칸)
    var ab = $('ammoBar'); ab.innerHTML = '';
    for (var ai = 0; ai < HERO[G.selectedHero].ammoMax; ai++) ab.appendChild(document.createElement('i'));
    ammoEls = ab.children;
    input.aimAng = Math.PI / 2; input.down = false; input.joyMove.x = input.joyMove.y = 0; input.joyAim.active = false; input.autoTarget = null;
    G.camInit = false;
    showBanner('READY', 0.8);
    // 첫 젬 2개는 준비 시간 끝날 때쯤
    pending(G.time + 1.5, spawnMineGem);
    pending(G.time + 2.1, spawnMineGem);
    resize();
  }

  function updateMatch(dt) {
    if (G.frozen) {
      var prev = G.frozenT; G.frozenT -= dt;
      if (G.frozenT <= 0) { G.frozen = false; showBanner('시작!', 0.65); }
      else if (prev > 0.8 && G.frozenT <= 0.8) showBanner('시작!', 0.6);
    } else if (G.state === 'playing') G.matchT += dt;

    for (var i = G.pending.length - 1; i >= 0; i--) {
      var p = G.pending[i];
      if (G.time >= p.t) { G.pending.splice(i, 1); try { p.fn(); } catch (err) { console.error(err); } }
    }
    if (G.player) humanControl(dt);
    for (var k = 0; k < G.fighters.length; k++) updateFighter(G.fighters[k], dt);
    separateFighters();
    updateGems(dt);
    if (G.state === 'playing' && !G.frozen) {
      G.gemTimer -= dt;
      if (G.gemTimer <= 0 && countFieldGems() < 16) { G.gemTimer = 1.05; spawnMineGem(); }
    }
    updateShurikens(dt); updateBombs(dt); updateShots(dt); updateWaves(dt); updateVortexes(dt); updateDolls(dt); updateZones(dt);
    if (G.state === 'playing' && !G.frozen) updateCountdown(dt);
    if (G.state === 'over') { G.endT -= dt; if (G.endT <= 0 && !G.resultShown) showResult(); }
    updateHud(dt);
    updateHitFx(dt);
    if (G.streakT < 90) G.streakT += dt;
    updateThreatPtr();
    G.shake *= Math.exp(-dt * 8);
  }

  function updateAmbient(dt) {
    // 수풀: 안에 누가 있으면 반투명 + 흔들림
    for (var i = 0; i < G.bushes.length; i++) {
      var b = G.bushes[i], inside = false;
      if (G.state !== 'title') {
        for (var k = 0; k < G.fighters.length; k++) {
          var f = G.fighters[k]; if (!f.alive) continue;
          if (Math.abs(f.x - b.x) < b.hx && Math.abs(f.z - b.z) < b.hz) { inside = true; break; }
        }
      }
      var targetOp = inside ? 0.45 : 1;
      b.op += (targetOp - b.op) * Math.min(1, dt * 10);
      if (Math.abs(b.mat.opacity - b.op) > 0.01) b.mat.opacity = b.op;
      var targetWob = inside ? 1 : 0;
      b.wob += (targetWob - b.wob) * Math.min(1, dt * 8);
      if (b.wob > 0.01) {
        var s = 1 + Math.sin(G.time * 22 + i) * 0.045 * b.wob;
        b.group.scale.set(s, 1 + Math.sin(G.time * 26 + i * 2) * 0.05 * b.wob, s);
      } else if (b.group.scale.x !== 1) b.group.scale.set(1, 1, 1);
    }
    // 상자 흔들림
    for (var c = 0; c < G.crates.length; c++) {
      var cr = G.crates[c]; if (!cr.alive) continue;
      if (cr.wob > 0) {
        cr.wob = Math.max(0, cr.wob - dt);
        var k2 = cr.wob / 0.18;
        cr.mesh.rotation.z = Math.sin(G.time * 60) * 0.06 * k2;
        cr.mesh.scale.set(1 + 0.05 * k2, 1 - 0.05 * k2, 1 + 0.05 * k2);
        if (cr.wob === 0) { cr.mesh.rotation.z = 0; cr.mesh.scale.set(1, 1, 1); }
      }
    }
    // 젬 광산 발광
    var mf = G.mineFx;
    if (mf) {
      var pulse = 0.5 + 0.5 * Math.sin(G.time * 2.6);
      mf.poolM.emissiveIntensity = 0.45 + pulse * 0.35;
      mf.coreM.emissiveIntensity = 0.65 + pulse * 0.4;
      mf.halo.material.opacity = 0.4 + pulse * 0.26;
      mf.halo.scale.setScalar(4.4 + pulse * 0.8);
      mf.ring1.rotation.z = G.time * 0.9; mf.ring2.rotation.z = -G.time * 1.3;
      mf.ring1.position.y = 0.56 + Math.sin(G.time * 2.2) * 0.05; mf.ring2.position.y = 0.7 + Math.sin(G.time * 2.2 + 1) * 0.05;
      for (var o = 0; o < mf.orbs.length; o++) {
        var oa = G.time * 1.4 + o * 2.094;
        mf.orbs[o].position.set(Math.cos(oa) * 1.0, 1.05 + Math.sin(G.time * 2 + o * 1.7) * 0.16, Math.sin(oa) * 1.0);
        mf.orbs[o].rotation.y = G.time * 3 + o;
      }
    }
  }

  // ============================================================
  //  카메라
  // ============================================================
  function computeCamScale() {
    var a = W / Math.max(1, H);
    camScale = clamp(1.9 / a, 0.92, 2.4);
  }
  function updateCamera(dt) {
    if (G.state === 'title') {
      var a = Math.sin(G.time * 0.24) * 0.44;
      var tAsp = W / Math.max(1, H);
      var fit = tAsp < 1.5 ? clamp(1.5 / tAsp, 1, 2.3) : 1;
      if (H < 520) {
        camera.position.set(Math.sin(a) * 10.6 * fit, (4.9 + Math.sin(G.time * 0.17) * 0.22) * fit, 0.0 + Math.cos(a) * 10.8 * fit);
        camera.lookAt(0, 0.2, -1.6);
      } else {
        camera.position.set(Math.sin(a) * 11.6 * fit, (5.8 + Math.sin(G.time * 0.17) * 0.3) * fit, 1.6 + Math.cos(a) * 12.0 * fit);
        camera.lookAt(0, 0.85, 1.4);
      }
      camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      return;
    }
    var p = G.player;
    var tx = CAM.fx, tz = CAM.fz;
    if (p) {
      var lx = 0, lz = 0;
      if (p.alive) {
        var lead = 0.45 + (p.heroId === 'veil' ? 0.32 : (p.heroId === 'jet' || p.heroId === 'volt' ? 0.16 : 0));
        lx = Math.sin(p.aimAng) * lead; lz = Math.cos(p.aimAng) * lead;
      }
      tx = p.x + lx; tz = p.z + lz;
    }
    if (!G.camInit) { CAM.fx = tx; CAM.fz = tz; CAM.vx = 0; CAM.vz = 0; G.camInit = true; }
    // 크리티컬 감쇠 스무스 댐프(프레임레이트 독립·속도 연속) — 더 부드러운 카메라 추적
    var smoothT = 0.15;
    var omega = 2 / smoothT, ox = omega * dt, ex = 1 / (1 + ox + 0.48 * ox * ox + 0.235 * ox * ox * ox);
    var chx = CAM.fx - tx, tmpx = (CAM.vx + omega * chx) * dt;
    CAM.vx = (CAM.vx - omega * tmpx) * ex;
    CAM.fx = tx + (chx + tmpx) * ex;
    var chz = CAM.fz - tz, tmpz = (CAM.vz + omega * chz) * dt;
    CAM.vz = (CAM.vz - omega * tmpz) * ex;
    CAM.fz = tz + (chz + tmpz) * ex;
    // 카메라 줌 폴리시: 돌진/궁극기 순간 살짝 멀리, 타격 순간 살짝 당김
    var zoomTarget = 1;
    if (p) { if (p.dash || p.railCharge) zoomTarget = 1.05; if (p.ultAnimT >= 0) zoomTarget = 1.06; }
    G.camDyn += (zoomTarget - G.camDyn) * (1 - Math.exp(-dt * 5));
    G.zoomPunch *= Math.exp(-dt * 11);
    var zs = camScale * G.camDyn * (1 - G.zoomPunch * 0.035);
    CAM.kx *= Math.exp(-dt * 10); CAM.kz *= Math.exp(-dt * 10);
    if (G.shake > 0.003) { CAM.shakeX = (Math.random() - 0.5) * 2 * G.shake * 0.55; CAM.shakeZ = (Math.random() - 0.5) * 2 * G.shake * 0.55; }
    else { CAM.shakeX = 0; CAM.shakeZ = 0; }
    camera.position.set(CAM.fx + CAM.shakeX + CAM.kx, BASE_Y * zs, CAM.fz + BASE_Z * zs + CAM.shakeZ + CAM.kz);
    camera.lookAt(CAM.fx + CAM.shakeX * 0.6 + CAM.kx * 0.4, 0.25, CAM.fz + CAM.shakeZ * 0.6 - 0.55 + CAM.kz * 0.4);
    if (G.shake > 0.003) camera.rotateZ((Math.random() - 0.5) * 0.03 * G.shake);
    camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  }

  // ============================================================
  //  타이틀 쇼케이스
  // ============================================================
  // 로비 쇼케이스용 경량 마커: 링 1개 + 궤도 다이아 1개 (2 드로우콜)
  function makeShowcaseMarker(color) {
    var g = new T.Group();
    var ring = new T.Mesh(new T.TorusGeometry(0.66, 0.05, 6, 28), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.07; g.add(ring);
    var orb = new T.Mesh(new T.OctahedronGeometry(0.075, 0), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
    orb.position.set(0.66, 0.12, 0); g.add(orb);
    return g;
  }
  function buildShowcase() {
    G.showcase = [];
    var n = ORDER.length, asp = W / Math.max(1, H), spacing = asp < 1.1 ? 0.95 : 1.5;
    G._scBucket = asp < 1.1 ? 'p' : 'l';
    for (var i = 0; i < n; i++) {
      var id = ORDER[i];
      var rig = window.HeroModelFactory.build(id);
      var root = new T.Group();
      var x = (i - (n - 1) / 2) * spacing;
      root.position.set(x, 0, -2.5);
      root.add(makeShadow(1));
      var mk = makeShowcaseMarker(parseInt(META[id].accent.slice(1), 16)); root.add(mk);
      root.add(rig.group); scene.add(root);
      G.showcase.push({ id: id, root: root, rig: rig, sc: 0.82, marker: mk, bx: x, kickT: 0 });
    }
  }
  function clearShowcase() { for (var i = 0; i < G.showcase.length; i++) { scene.remove(G.showcase[i].root); disposeTree(G.showcase[i].root); } G.showcase = []; }
  function updateTitle(dt) {
    for (var i = 0; i < G.showcase.length; i++) {
      var s = G.showcase[i], on = s.id === G.selectedHero;
      // 선택 전환 시 회전 킥(휙 돌아 들어옴) + 스케일 팝
      if (on && s.kickT < 0.6) s.kickT = Math.min(0.6, s.kickT + dt);
      if (!on) s.kickT = 0;
      var kk = on ? s.kickT / 0.6 : 1;
      var pop = 1 - Math.pow(1 - kk, 3);
      var target = (on ? 1.1 : 0.82) + (on ? (1 - pop) * -0.16 + Math.sin(pop * Math.PI) * 0.05 : 0);
      s.sc += (target - s.sc) * Math.min(1, dt * 14);
      s.root.scale.setScalar(s.sc);
      s.root.position.y = on ? 0.05 + Math.abs(Math.sin(G.time * 2.4 + i)) * 0.09 : 0;
      s.root.position.z = -2.5 + (on ? 0.65 - (1 - pop) * 0.4 : 0);
      var sway = on ? Math.sin(G.time * 1.3) * 0.5 : (s.bx * 0.035);
      s.root.rotation.y = sway - (on ? (1 - pop) * 1.5 : 0);
      s.marker.rotation.y = G.time * (on ? 2.0 : 0.5) * (i % 2 ? 1 : -1);
      s.marker.scale.setScalar(on ? 1.08 : 0.92);
      s.rig.setFlash(0); s.rig.setOpacity(1);
      _rigSt.t = G.time + i * 0.9; _rigSt.speed = 0; _rigSt.atk = -1; _rigSt.ult = -1; _rigSt.stunned = false; _rigSt.overdrive = false;
      s.rig.update(dt, _rigSt);
    }
  }
  function buildHeroCards() {
    var wrap = $('heroCards'); wrap.innerHTML = '';
    for (var i = 0; i < ORDER.length; i++) {
      (function (id) {
        var m = META[id];
        var el = document.createElement('div');
        el.className = 'hcard' + (id === G.selectedHero ? ' on' : ''); el.setAttribute('data-id', id);
        el.style.setProperty('--c', m.color); el.style.setProperty('--a', m.accent);
        el.innerHTML = '<div class="hcAv">' + m.emoji + '</div>' +
          '<div class="hcHead"><b>' + m.name + '</b><span>' + m.role + '</span></div>' +
          '<div class="hcTag">' + m.tag + '</div>' +
          '<div class="hcSkill"><i>공격</i><span>' + m.atk + '</span></div>' +
          '<div class="hcSkill u"><i>궁극</i><span>' + m.ult + '</span></div>' +
          '<div class="hcRec">' + recBadgesHTML(id) + '</div>';
        el.addEventListener('pointerdown', function (e) { e.preventDefault(); AU.unlock(); selectHero(id); AU.sfx('ui'); });
        wrap.appendChild(el);
      })(ORDER[i]);
    }
  }
  function heroStatBars(id) {
    var d = HERO[id];
    var avg = d.dmg !== undefined ? d.dmg : (d.dmgMin + d.dmgMax) / 2;
    var volley = id === 'nox' ? avg * 2 : (id === 'imp' ? avg * 3 : avg);
    var dps = volley / d.fireCd;
    return {
      hp: clamp(d.maxHp / 1250, 0.12, 1),
      pow: clamp(dps / 330, 0.12, 1),
      spd: clamp((d.speed - 2.6) / 1.7, 0.12, 1),
      rng: clamp(d.range / 11.5, 0.12, 1)
    };
  }
  function updateHeroFocus(id) {
    if (!hfName || !HERO[id]) return;
    var m = META[id], sb = heroStatBars(id);
    hfName.textContent = m.name; hfRole.textContent = m.role;
    hfHp.style.width = Math.round(sb.hp * 100) + '%';
    hfPow.style.width = Math.round(sb.pow * 100) + '%';
    hfSpd.style.width = Math.round(sb.spd * 100) + '%';
    hfRng.style.width = Math.round(sb.rng * 100) + '%';
    var wrap = $('heroFocus');
    if (wrap) wrap.setAttribute('aria-label', m.name + ' ' + m.role + ' 스탯');
  }
  function selectHero(id) {
    var changed = G.selectedHero !== id;
    G.selectedHero = id;
    var cards = document.querySelectorAll('.hcard');
    for (var i = 0; i < cards.length; i++) cards[i].classList.toggle('on', cards[i].getAttribute('data-id') === id);
    if (changed) { for (var j = 0; j < G.showcase.length; j++) { if (G.showcase[j].id === id) G.showcase[j].kickT = 0; } }
    updateHeroFocus(id);
  }
  function showTitle() {
    clearMatch(); clearShowcase();
    document.body.classList.remove('playing');
    hudEl.classList.remove('show'); resultEl.classList.remove('show'); titleEl.classList.add('show');
    G.state = 'title'; G.winner = null;
    buildShowcase(); buildHeroCards();
    updateHeroFocus(G.selectedHero);
    AU.startBgm();
  }

  // ============================================================
  //  입력 바인딩
  // ============================================================
  function bindJoy(el, which) {
    var knob = el.querySelector('.knob');
    var id = null, cx = 0, cy = 0, R = 44;
    function move(e) {
      if (e.pointerId !== id) return;
      var dx = e.clientX - cx, dy = e.clientY - cy, len = Math.sqrt(dx * dx + dy * dy);
      var k = len > R ? R / len : 1, kx = dx * k, ky = dy * k;
      knob.style.transform = 'translate(calc(-50% + ' + kx.toFixed(1) + 'px), calc(-50% + ' + ky.toFixed(1) + 'px))';
      var nx = kx / R, ny = ky / R;
      if (which === 'L') { input.joyMove.x = nx; input.joyMove.y = ny; }
      else {
        input.joyAim.x = nx; input.joyAim.y = ny; input.joyAim.len = Math.min(1, len / R);
        input.joyAim.active = true; if (len > input.joyAim.moved) input.joyAim.moved = len;
      }
    }
    el.addEventListener('pointerdown', function (e) {
      if (id !== null) return;
      id = e.pointerId; try { el.setPointerCapture(id); } catch (err) {}
      var r = el.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
      if (which === 'R') { input.joyAim.moved = 0; input.joyAim.len = 0; input.joyAim.x = 0; input.joyAim.y = 0; input.joyAim.active = true; }
      move(e); e.preventDefault(); AU.unlock();
    });
    el.addEventListener('pointermove', move);
    function up(e) {
      if (e.pointerId !== id) return;
      id = null; knob.style.transform = 'translate(-50%,-50%)';
      if (which === 'L') { input.joyMove.x = 0; input.joyMove.y = 0; }
      else {
        var moved = input.joyAim.moved, ax = input.joyAim.x, ay = input.joyAim.y, al = Math.sqrt(ax * ax + ay * ay), fr = input.joyAim.len || 0.7;
        input.joyAim.active = false; input.joyAim.moved = 0; input.joyAim.len = 0;
        if (G.state === 'playing' && G.player && G.player.alive && !G.frozen) {
          if (moved > 12 && al > 0.28) humanFireDir(ax, ay, fr); else humanAutoFire();
        }
      }
    }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }
  function humanAutoFire() {
    var f = G.player; if (!f || !f.alive) return;
    var e = nearestEnemy(f, true);
    var ang = input.aimAng, tx = input.groundX, tz = input.groundZ;
    if (e) { ang = Math.atan2(e.x - f.x, e.z - f.z); tx = e.x; tz = e.z; }
    else { tx = f.x + Math.sin(ang) * f.def.range * 0.7; tz = f.z + Math.cos(ang) * f.def.range * 0.7; }
    input.aimAng = ang; input.groundX = tx; input.groundZ = tz;
    if (f.heroId === 'morta') {
      var dx = tx - f.x, dz = tz - f.z, dl = Math.sqrt(dx * dx + dz * dz) || 1;
      var dd = clamp(dl, f.def.minRange, f.def.range);
      tx = f.x + dx / dl * dd; tz = f.z + dz / dl * dd;
    }
    fireWeapon(f, ang, tx, tz);
  }

  function bindInput() {
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') e.preventDefault();
      if (e.repeat) return;
      input.keys[e.code] = true;
      AU.unlock();
      if (G.state === 'playing' && (e.code === 'KeyQ' || e.code === 'Space' || e.code === 'KeyE')) humanUlt();
    });
    window.addEventListener('keyup', function (e) { input.keys[e.code] = false; });
    window.addEventListener('blur', function () { input.keys = {}; input.down = false; });
    window.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { input.mx = e.clientX; input.my = e.clientY; mouseSeen = true; } });
    window.addEventListener('pointerup', function (e) { if (e.pointerType === 'mouse') input.down = false; });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    canvas.addEventListener('pointerdown', function (e) {
      AU.unlock();
      if (e.pointerType === 'mouse' && !G.isTouch) {
        input.mx = e.clientX; input.my = e.clientY;
        if (e.button === 0) {
          input.down = true;
          if (G.state === 'playing' && G.player && G.player.alive && !G.frozen) doHumanFire();
        } else if (e.button === 2) humanUlt();
      }
    });
    ultBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); AU.unlock(); if (G.state === 'playing') humanUlt(); });
    soundBtn.addEventListener('pointerdown', function (e) {
      e.preventDefault(); AU.unlock();
      var m = AU.toggleMute(); soundBtn.textContent = m ? '🔇' : '🔊';
    });
    exitBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); AU.sfx('ui'); showTitle(); });
    $('startBtn').addEventListener('pointerdown', function (e) { e.preventDefault(); AU.unlock(); AU.sfx('ui'); startMatch(G.selectedHero); });
    $('againBtn').addEventListener('pointerdown', function (e) { e.preventDefault(); AU.unlock(); AU.sfx('ui'); startMatch(G.selectedHero); });
    $('changeBtn').addEventListener('pointerdown', function (e) { e.preventDefault(); AU.unlock(); AU.sfx('ui'); showTitle(); });
    bindJoy($('joyL'), 'L'); bindJoy($('joyR'), 'R');
    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); G.ctxLost = true; }, false);
    canvas.addEventListener('webglcontextrestored', function () { G.ctxLost = false; }, false);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
  }

  // ============================================================
  //  초기화 & 메인 루프
  // ============================================================
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    var dprCap = G.isTouch ? 1.75 : 2;
    var pr = Math.min(window.devicePixelRatio || 1, dprCap) * (G.isTouch ? G.resScale : 1);
    renderer.setPixelRatio(Math.max(0.8, pr));
    renderer.setSize(W, H);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    computeCamScale();
    var bucket = (W / Math.max(1, H)) < 1.1 ? 'p' : 'l';
    if (G.state === 'title' && G.showcase.length && G._scBucket && G._scBucket !== bucket) { clearShowcase(); buildShowcase(); }
  }

  var lastNow = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = (now - lastNow) / 1000; lastNow = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    G.time += dt; G.animT += dt;
    if (G.paused) { renderer.render(scene, camera); return; }
    // fps (실측)
    G._fpsN++; if (!G._fpsT0) G._fpsT0 = now;
    if (now - G._fpsT0 >= 500) {
      G.fps = Math.round(G._fpsN * 1000 / (now - G._fpsT0)); G._fpsN = 0; G._fpsT0 = now;
      // 모바일 동적 해상도: 1.5초 이상 42fps 미만이면 픽셀비를 낮추고, 56fps 이상이면 되돌린다
      if (G.isTouch && G.state === 'playing' && (window.devicePixelRatio || 1) > 1.25 && G.fps > 0) {
        G._perfT += 0.5;
        if (G._perfT >= 1.5) {
          if (G.fps < 42 && G.resScale > 0.72) { G.resScale = Math.max(0.72, G.resScale - 0.14); resize(); G._perfT = 0; }
          else if (G.fps > 56 && G.resScale < 1) { G.resScale = Math.min(1, G.resScale + 0.1); resize(); G._perfT = 0; }
          else G._perfT = 1.0;
        }
      }
    }

    // 마이크로 히트스톱: 타격 순간 짧게 시뮬레이션을 늦춘다
    var simDt = dt;
    if (G.hitstop > 0) { G.hitstop = Math.max(0, G.hitstop - dt); simDt = dt * 0.06; }

    if (G.state === 'title') updateTitle(dt);
    else updateMatch(simDt);

    updateAmbient(dt);
    updateParts(simDt); updateRings(simDt); updateBeams(simDt); updateSlashes(simDt); updateFlashes(simDt);
    updateCamera(dt);
    if (G.state !== 'title') { updateHpBars(); updateDmgTexts(dt); }
    renderer.render(scene, camera);
  }

  function init() {
    G.isTouch = (('ontouchstart' in window) && navigator.maxTouchPoints > 0) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (/[?&]touch=1/.test(location.search)) G.isTouch = true;
    if (/[?&]touch=0/.test(location.search)) G.isTouch = false;
    document.body.classList.toggle('mobile', G.isTouch);
    $('tHow').textContent = G.isTouch ? '왼쪽 스틱 이동 · 오른쪽 스틱 조준 후 놓으면 발사 · 노란 ⚡ 궁극기' : 'WASD 이동 · 마우스 조준 · 클릭 공격 · 우클릭 / Q / Space 궁극기';

    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.outputEncoding = T.LinearEncoding;
    renderer.shadowMap.enabled = false; // 실제 그림자맵 미사용(블롭 섀도 텍스처만 사용) → 모바일 그림자 비용 0
    renderer.setClearColor(0xf5d2a2, 1);
    W = window.innerWidth; H = window.innerHeight;
    scene = new T.Scene();
    scene.background = new T.Color(0xf5d2a2);
    scene.fog = new T.Fog(0xf5d2a2, 30, 62);
    camera = new T.PerspectiveCamera(38, W / H, 0.5, 140);
    resize();

    var hemi = new T.HemisphereLight(0xfff6e0, 0xc9854e, 0.6); scene.add(hemi);
    var sun = new T.DirectionalLight(0xfff2d2, 0.66); sun.position.set(-7, 16, 9); scene.add(sun);
    var rim = new T.DirectionalLight(0xa8d4ff, 0.2); rim.position.set(6, 7, -9); scene.add(rim);
    var fill = new T.DirectionalLight(0xffe8c8, 0.16); fill.position.set(2, 8, 12); scene.add(fill);

    UBOX = new T.BoxGeometry(1, 1, 1);
    VCMAT = new T.MeshLambertMaterial({ vertexColors: true });
    glowTex = makeGlowTex(); shadowTex = makeShadowTex();
    G.dirHits = [];
    for (var da = 0; da < dirArcEls.length; da++) G.dirHits.push({ el: dirArcEls[da], on: false, t: 0, dur: 0.7, ang: 0 });
    buildWorld();
    buildPools();
    bindInput();
    showTitle();
    requestAnimationFrame(function (t) { lastNow = t; requestAnimationFrame(frame); });
  }

  // 테스트·디버그용 핸들
  window.PB3D = {
    G: G, input: input, HERO: HERO, ORDER: ORDER, META: META,
    start: startMatch, title: showTitle, fire: doHumanFire, ult: humanUlt, select: selectHero,
    info: function () {
      var r = renderer.info.render;
      return { state: G.state, drawCalls: r.calls, triangles: r.triangles, points: r.points, lines: r.lines,
        geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, fps: G.fps,
        blueGems: teamGems('blue'), redGems: teamGems('red'), cd: G.cd, matchT: G.matchT, hitstop: G.hitstop, zoomPunch: G.zoomPunch, camDyn: G.camDyn,
        lowHp: +G.lowHpK.toFixed(3), edge: +G.hitEdgeK.toFixed(3), dirArcs: G.dirHits.filter(function (d) { return d.on; }).length,
        ultRing: !!(G.player && G.player.ultRing && G.player.ultRing.g.visible),
        ultRingGlow: !!(G.player && G.player.ultRing && G.player.ultRing.m4 && G.player.ultRing.m4.opacity > 0.05 && G.player.ultRing.g.visible),
        dmgPool: G.dmgPool.length, dmgTexts: G.dmgPool.filter(function (s) { return s.on; }).length,
        threatOn: TP.on, threatKind: TP.kind, threatIdx: TP.idx,
        callout: mkTxt.textContent, calloutOn: multiKillEl.classList.contains('show'), calloutSub: mkSub.textContent,
        streakN: G.streakN, hitConfirms: G.hitConfirms, killConfirms: G.killConfirms, shocks: G.shocks,
        lastRec: G.lastRec, mvpIdx: G.mvpIdx === undefined ? -1 : G.mvpIdx,
        cam: { fx: +CAM.fx.toFixed(3), fz: +CAM.fz.toFixed(3), vx: +CAM.vx.toFixed(3), vz: +CAM.vz.toFixed(3) },
        resScale: G.resScale, fireKick: +(G.fireKick || 0).toFixed(3), fireKickX: +CAM.kx.toFixed(3), fireKickZ: +CAM.kz.toFixed(3),
        shots: G.shots.filter(function (s) { return s.on; }).length,
        waves: G.waves.filter(function (s) { return s.on; }).length,
        vortexes: G.vortexes.filter(function (s) { return s.on; }).length,
        dolls: G.dolls.filter(function (s) { return s.on; }).length,
        zones: G.zones.filter(function (s) { return s.on; }).length,
        flashes: G.flashes.filter(function (s) { return s.on; }).length,
        fighters: G.fighters.map(function (f) { return { hero: f.heroId, team: f.team, human: f.isHuman, alive: f.alive, hp: Math.round(f.hp), maxHp: f.maxHp, x: +f.x.toFixed(2), z: +f.z.toFixed(2), gems: f.gems, ult: Math.round(f.ult), ammo: f.ammo, overdrive: +f.overdriveT.toFixed(2), kills: f.kills || 0, dmgDealt: Math.round(f.dmgDealt || 0) }; }), gemsOnField: countFieldGems() };
    },
    tp: function (x, z) { if (G.player) { G.player.x = x; G.player.z = z; } },
    setUlt: function (v) { if (G.player) G.player.ult = v; },
    giveGems: function (team, n) {
      var left = n;
      for (var i = 0; i < G.fighters.length && left > 0; i++) { var f = G.fighters[i]; if (f.team === team && f.alive) { f.gems += left; left = 0; } }
    },
    giveGemsTo: function (idx, n) { var f = G.fighters[idx]; if (f) f.gems += n; },
    records: function () {
      var o = {};
      for (var i = 0; i < ORDER.length; i++) { var id = ORDER[i]; var r = readRec(id); if (r.wins || r.best) o[id] = r; }
      return o;
    },
    threat: function () { return { on: TP.on, kind: TP.kind, name: TP.name, gems: TP.gems, dist: TP.dist, idx: TP.idx, x: +TP.x.toFixed(1), y: +TP.y.toFixed(1), ang: +TP.ang.toFixed(1) }; },
    callout: function () { return { text: mkTxt.textContent, sub: mkSub.textContent, on: multiKillEl.classList.contains('show'), cls: multiKillEl.className, last: G.lastCallout }; },
    spawnGemAt: function (x, z) { return !!spawnGem(x, z); },
    setCd: function (team, v) { G.cd[team] = v; },
    dmg: function (targetIdx, amount, sourceIdx) { var t = G.fighters[targetIdx]; if (t) damage(t, amount, G.fighters[sourceIdx] || null, {}); },
    hurtCrate: function (idx, amount) { if (G.crates[idx]) hurtCrate(G.crates[idx], amount, G.player); },
    fireAt: function (ang, tx, tz) { input.aimAng = ang; input.groundX = tx; input.groundZ = tz; input.aimMode = 'stick'; return fireWeapon(G.player, ang, tx, tz); },
    ultAt: function (ang, tx, tz) { input.aimAng = ang; input.groundX = tx; input.groundZ = tz; input.aimMode = 'stick'; return tryUlt(G.player, ang, tx, tz); },
    skipReady: function () { G.frozenT = 0.02; },
    pause: function (v) { G.paused = !!v; },
    stepCam: function (dt) { updateCamera(dt); return { fx: +CAM.fx.toFixed(4), fz: +CAM.fz.toFixed(4), vx: +CAM.vx.toFixed(4), vz: +CAM.vz.toFixed(4) }; },
    settle: function () {
      var p = G.player;
      if (p) { CAM.fx = p.x + Math.sin(p.aimAng) * 0.45; CAM.fz = p.z + Math.cos(p.aimAng) * 0.45; CAM.vx = 0; CAM.vz = 0; }
      updateRings(0.02); updateFlashes(0.02); updateSlashes(0.02); updateParts(0.02); updateBeams(0.02);
      updateCamera(0.001); updateHpBars(); updateDmgTexts(0); updateHpBars();
    },
    warp: function (sec) { var n = Math.max(1, Math.round(sec * 60)); for (var i = 0; i < n; i++) { G.time += 1 / 60; updateMatch(1 / 60); } },
    botsIdle: function (v) { for (var i = 0; i < G.fighters.length; i++) { if (G.fighters[i].bot) { G.fighters[i].bot._idle = !!v; } } }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
