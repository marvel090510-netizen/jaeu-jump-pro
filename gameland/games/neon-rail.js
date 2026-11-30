/* 🚂 네온 선로 스위치 — GameLand module (id: neon-rail)
 * 탑다운 네온 철도망: 분기점을 탭해 색깔 열차를 같은 색 역으로 보내는 라우팅 퍼즐 액션.
 * 가상 해상도 480×854, 단일 IIFE, window.GameLand.register 만 사용.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined') return;

  /* ───────────────────────── 상수 ───────────────────────── */
  var ID = 'neon-rail';
  var W = 480, H = 854;
  var COIN_CAP = 40;             // 한 판 최대 코인
  var FEVER_DUR = 8;             // 피버 지속(초)
  var FEVER_MUL = 2.5;           // 피버 배수
  var FEVER_EVERY = 8;           // 콤보 N마다 피버
  var START_LIVES = 3;
  var MAX_LIVES = 5;
  var STATION_Y = 784;           // 역 플랫폼 기준 y
  var TUNNEL_Y = 104;            // 상단 터널 y
  var CAR_GAP = 17;              // 객차 간격
  var SAFE_GAP = 12;             // 자동 정지(ATS) 간격
  var HIT_R = 54;                // 분기점 터치 판정 반경
  var WARN_T = 1.15;             // 터널 출발 예고 시간
  var FONT = "'Pretendard','Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif";

  // 역/열차 색 (색약 배려: 기호 병기)
  var COLORS = [
    { c: '#ff3b5c', name: '빨강', sym: '●' },
    { c: '#3b9dff', name: '파랑', sym: '▲' },
    { c: '#3bff7a', name: '초록', sym: '■' },
    { c: '#ffe14d', name: '노랑', sym: '◆' },
    { c: '#b46bff', name: '보라', sym: '✚' },
    { c: '#ff9a3b', name: '주황', sym: '♥' }
  ];
  var TYPE_INFO = {
    normal: { name: '일반', cars: 2, mul: 1, pts: 100 },
    express: { name: '급행', cars: 3, mul: 1.65, pts: 180 },
    mega: { name: '메가', cars: 6, mul: 0.8, pts: 320 },
    golden: { name: '골든', cars: 2, mul: 1.2, pts: 600 }
  };
  var ITEM_INFO = {
    slow: { icon: '⏳', color: '#5fd2ff', name: '슬로우 타임', dur: 6 },
    auto: { icon: '🤖', color: '#7dff6b', name: '오토 스위치', dur: 7 },
    shield: { icon: '🛡️', color: '#ffe14d', name: '실드', dur: 0 }
  };
  var PALETTES = [
    { name: '네온 야드', bg0: '#07021a', bg1: '#140838', a: '#00f0ff', b: '#ff2bd6', rail: '#7af9ff', grid: 'rgba(0,240,255,', tie: 'rgba(120,200,255,0.30)' },
    { name: '선셋 터미널', bg0: '#1a0410', bg1: '#3a0c24', a: '#ffb13b', b: '#ff3b7a', rail: '#ffd08a', grid: 'rgba(255,140,90,', tie: 'rgba(255,180,140,0.30)' },
    { name: '애시드 디포', bg0: '#02140f', bg1: '#06281e', a: '#7dff3b', b: '#3bc4ff', rail: '#c2ff9a', grid: 'rgba(125,255,59,', tie: 'rgba(160,255,160,0.26)' },
    { name: '퍼플 메트로', bg0: '#0b0224', bg1: '#1c063e', a: '#c86bff', b: '#ffe23b', rail: '#e3b4ff', grid: 'rgba(200,107,255,', tie: 'rgba(210,170,255,0.30)' }
  ];
  var RUSH_PAL = { name: '러시아워', bg0: '#1a0206', bg1: '#3a0612', a: '#ff3b4a', b: '#ffb13b', rail: '#ff9a9a', grid: 'rgba(255,60,80,', tie: 'rgba(255,140,140,0.32)' };

  /* ───────────────────────── 유틸 ───────────────────────── */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function damp(rate, dt) { return 1 - Math.exp(-rate * dt); }
  function fmt(n) { return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function dist(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function angDiff(a, b) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  var rgbCache = {};
  function hexRgb(hex) {
    if (rgbCache[hex]) return rgbCache[hex];
    var h = String(hex).replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    var n = parseInt(h, 16);
    if (!isFinite(n)) n = 0xffffff;
    var r = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache[hex] = r;
    return r;
  }
  function rgba(hex, a) {
    var c = hexRgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (Math.round(clamp(a, 0, 1) * 1000) / 1000) + ')';
  }
  function colorInfo(hex) {
    for (var i = 0; i < COLORS.length; i++) if (COLORS[i].c === hex) return COLORS[i];
    return COLORS[0];
  }

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* ───────────────────────── 곡선 / 선로 기하 ───────────────────────── */
  function bez(p0, p1, p2, p3, t) {
    var u = 1 - t;
    var a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
  }
  function sampleCurve(a, c1, c2, b, n) {
    var pts = [];
    for (var i = 0; i <= n; i++) pts.push(bez(a, c1, c2, b, i / n));
    return pts;
  }
  // 위→아래로 내려가는 S자 선로
  function curveDown(a, b) {
    var dy = b.y - a.y;
    var n = Math.max(10, Math.round(dist(a.x, a.y, b.x, b.y) / 10));
    return sampleCurve(a, { x: a.x, y: a.y + dy * 0.55 }, { x: b.x, y: b.y - dy * 0.55 }, b, n);
  }
  function straight(a, b) {
    var n = Math.max(3, Math.round(dist(a.x, a.y, b.x, b.y) / 12));
    var pts = [];
    for (var i = 0; i <= n; i++) pts.push({ x: lerp(a.x, b.x, i / n), y: lerp(a.y, b.y, i / n) });
    return pts;
  }
  // 측면 터널에서 수평으로 진입 후 아래로 꺾이는 선로
  function curveSide(t, m, inward) {
    var n = Math.max(12, Math.round(dist(t.x, t.y, m.x, m.y) / 10));
    return sampleCurve(t, { x: t.x + inward * 140, y: t.y }, { x: m.x, y: m.y - 70 }, m, n);
  }

  function computeGeom(e) {
    var pts = e.pts, cum = [0], len = 0, i;
    for (i = 1; i < pts.length; i++) {
      len += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
      cum.push(len);
    }
    e.cum = cum;
    e.len = Math.max(1, len);
    // 침목(ties) 미리 계산
    e.ties = [];
    for (var s = 6; s < e.len; s += 13) {
      var p = edgePoint(e, s);
      e.ties.push(p.x, p.y, p.a);
    }
    // 레일 오프셋 라인
    e.railA = []; e.railB = [];
    for (i = 0; i < pts.length; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
      var ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      var nx = -Math.sin(ang) * 3.6, ny = Math.cos(ang) * 3.6;
      e.railA.push(pts[i].x + nx, pts[i].y + ny);
      e.railB.push(pts[i].x - nx, pts[i].y - ny);
    }
  }
  function edgePoint(e, d) {
    var cum = e.cum, pts = e.pts;
    if (d <= 0) {
      return { x: pts[0].x, y: pts[0].y, a: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) };
    }
    if (d >= e.len) {
      var n = pts.length - 1;
      return { x: pts[n].x, y: pts[n].y, a: Math.atan2(pts[n].y - pts[n - 1].y, pts[n].x - pts[n - 1].x) };
    }
    var lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (cum[mid] <= d) lo = mid; else hi = mid;
    }
    var seg = cum[hi] - cum[lo] || 1;
    var t = (d - cum[lo]) / seg;
    var a = pts[lo], b = pts[hi];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  /* ───────────────────────── 스테이지 / 난이도 ───────────────────────── */
  function isRush(st) { return st > 0 && st % 5 === 0; }
  function stageParams(st, demo) {
    var s = Math.max(0, st - 1);
    var rush = !demo && isRush(st);
    var p = {
      speed: Math.min(150, 62 + s * 7),
      interval: Math.max(1.25, 4.1 - s * 0.24),
      maxActive: Math.min(8, 2 + Math.floor(st / 2)),
      quota: Math.min(30, 6 + st * 2),
      express: st >= 2 ? Math.min(0.35, 0.06 + s * 0.03) : 0,
      golden: st >= 2 ? 0.07 : 0,
      mega: 0,
      items: true,
      rush: rush
    };
    if (rush) {
      p.interval *= 0.6;
      p.maxActive += 2;
      p.quota = Math.min(36, 14 + st);
      p.mega = 0.22;
      p.speed *= 1.08;
    }
    if (demo) {
      p.speed = 84; p.interval = 2.1; p.maxActive = 4; p.quota = 999999;
      p.express = 0.18; p.golden = 0.1; p.items = false;
    }
    return p;
  }
  function paletteFor(st, demo) {
    if (!demo && isRush(st)) return RUSH_PAL;
    return PALETTES[(Math.max(1, st) - 1) % PALETTES.length];
  }

  /* ───────────────────────── 선로망 생성 ───────────────────────── */
  function genLayout(stage, demo) {
    var rush = !demo && isRush(stage);
    var n = clamp(2 + Math.ceil(stage / 2), 3, 6);
    if (rush) n = Math.max(4, n);
    if (demo) n = 4;
    var L = { nodes: [], edges: [], stations: [], junctions: [], tunnels: [], merges: [], rush: rush };
    function node(type, x, y) {
      var nd = { id: L.nodes.length, type: type, x: x, y: y, out: [], inp: [], state: 0, leverA: Math.PI / 2, flash: 0, pulse: 0, color: null, reach: null, warn: null };
      L.nodes.push(nd);
      return nd;
    }
    function link(a, b, pts, safe) {
      var e = { id: L.edges.length, from: a.id, to: b.id, pts: pts, safe: !!safe, reach: null, glow: 0 };
      computeGeom(e);
      L.edges.push(e);
      a.out.push(e.id);
      b.inp.push(e.id);
      return e;
    }

    // 역 배치
    var cols = shuffle(COLORS.slice()).slice(0, n);
    var span = n <= 3 ? 300 : (n === 4 ? 342 : 384);
    var x0 = W / 2 - span / 2;
    var i;
    for (i = 0; i < n; i++) {
      var sx = x0 + span * i / (n - 1);
      var st = node('station', sx, STATION_Y + (n >= 5 ? (i % 2 ? -8 : 6) : 0));
      st.color = cols[i].c;
      st.cname = cols[i].name;
      st.sym = cols[i].sym;
      L.stations.push(st);
    }

    // 분기 트리 구조
    function build(lo, hi) {
      if (lo === hi) return { leaf: lo, lo: lo, hi: hi };
      var r = hi - lo;
      var split;
      if (r >= 2 && Math.random() < 0.55) split = lo + Math.floor((r - 1) / 2) + randi(0, 1);
      else split = lo + randi(0, r - 1);
      split = clamp(split, lo, hi - 1);
      return { l: build(lo, split), r: build(split + 1, hi), lo: lo, hi: hi };
    }
    function depth(t) { return t.leaf != null ? 0 : 1 + Math.max(depth(t.l), depth(t.r)); }
    function meanX(t) {
      var s = 0;
      for (var k = t.lo; k <= t.hi; k++) s += L.stations[k].x;
      return s / (t.hi - t.lo + 1);
    }
    var tree = build(0, n - 1);
    var maxD = depth(tree);
    var topCount = demo ? 2 : (stage >= 3 ? 2 : 1);
    var rootY = topCount === 2 ? 252 : 210;
    var lowY = STATION_Y - 112;
    var stepY = maxD > 1 ? (lowY - rootY) / (maxD - 1) : 0;
    function place(t, k) {
      if (t.leaf != null) return L.stations[t.leaf];
      var a = place(t.l, k + 1);
      var b = place(t.r, k + 1);
      var j = node('junction', (meanX(t.l) + meanX(t.r)) / 2, rootY + k * stepY);
      j.state = Math.random() < 0.5 ? 0 : 1;
      L.junctions.push(j);
      link(j, a, curveDown(j, a), false);
      link(j, b, curveDown(j, b), false);
      return j;
    }
    var root = place(tree, 0);

    // 상단 터널 + 합류
    if (topCount === 1) {
      var t1 = node('tunnel', clamp(root.x + rand(-60, 60), 96, W - 96), TUNNEL_Y);
      t1.side = 0;
      L.tunnels.push(t1);
      link(t1, root, curveDown(t1, root), true);
    } else {
      var m = node('merge', root.x, rootY - 74);
      L.merges.push(m);
      var off = 118;
      var ta = node('tunnel', clamp(root.x - off, 56, W - 176), TUNNEL_Y);
      var tb = node('tunnel', clamp(root.x + off, 176, W - 56), TUNNEL_Y);
      ta.side = 0; tb.side = 0;
      L.tunnels.push(ta, tb);
      link(ta, m, curveDown(ta, m), true);
      link(tb, m, curveDown(tb, m), true);
      link(m, root, straight(m, root), true);
    }

    // 측면 터널 (중간 합류)
    var sideCount = demo ? 0 : (stage >= 8 ? 2 : (stage >= 4 ? 1 : 0));
    if (rush) sideCount = Math.max(1, sideCount);
    if (sideCount > 0) {
      var cands = [];
      for (i = 0; i < L.edges.length; i++) {
        var ce = L.edges[i];
        var fa = L.nodes[ce.from], tb2 = L.nodes[ce.to];
        if (fa.type === 'junction' && tb2.type === 'junction' && tb2.y - fa.y >= 80) cands.push(ce);
      }
      shuffle(cands);
      var usedSide = {};
      for (i = 0; i < cands.length && sideCount > 0; i++) {
        var e = cands[i];
        var from = L.nodes[e.from], to = L.nodes[e.to];
        var dir = to.x < W / 2 ? -1 : 1;
        if (usedSide[dir]) dir = -dir;
        if (usedSide[dir]) break;
        usedSide[dir] = true;
        var mg = node('merge', to.x, to.y - 40);
        L.merges.push(mg);
        // 기존 간선을 분기점→합류점으로 재배선
        to.inp.splice(to.inp.indexOf(e.id), 1);
        e.to = mg.id;
        e.pts = curveDown(from, mg);
        computeGeom(e);
        mg.inp.push(e.id);
        link(mg, to, straight(mg, to), true);
        var ts = node('tunnel', dir < 0 ? 16 : W - 16, Math.max(150, mg.y - 118));
        ts.side = dir;
        L.tunnels.push(ts);
        link(ts, mg, curveSide(ts, mg, -dir), true);
        sideCount--;
      }
    }

    // 도달 가능 역 계산
    function reachOf(nd) {
      if (nd.reach) return nd.reach;
      var r = {};
      if (nd.type === 'station') r[nd.color] = true;
      for (var k = 0; k < nd.out.length; k++) {
        var sub = reachOf(L.nodes[L.edges[nd.out[k]].to]);
        for (var key in sub) if (Object.prototype.hasOwnProperty.call(sub, key)) r[key] = true;
      }
      nd.reach = r;
      return r;
    }
    for (i = 0; i < L.nodes.length; i++) reachOf(L.nodes[i]);
    for (i = 0; i < L.edges.length; i++) L.edges[i].reach = L.nodes[L.edges[i].to].reach;
    for (i = 0; i < L.tunnels.length; i++) L.tunnels[i].reachList = Object.keys(L.tunnels[i].reach);

    L.junctions.sort(function (a, b) { return (a.y - b.y) || (a.x - b.x); });
    for (i = 0; i < L.junctions.length; i++) {
      var jj = L.junctions[i];
      jj.idx = i;
      var pe = edgePoint(L.edges[jj.out[jj.state]], 24);
      jj.leverA = Math.atan2(pe.y - jj.y, pe.x - jj.x);
    }
    return L;
  }

  /* ───────────────────────── 허브 프리뷰 ───────────────────────── */
  var PV_NODES = {
    T: { x: 0.5, y: 0.04 }, J1: { x: 0.5, y: 0.34 }, J2: { x: 0.7, y: 0.57 },
    S0: { x: 0.2, y: 0.86 }, S1: { x: 0.54, y: 0.86 }, S2: { x: 0.86, y: 0.86 }
  };
  var PV_EDGES = [['T', 'J1'], ['J1', 'S0'], ['J1', 'J2'], ['J2', 'S1'], ['J2', 'S2']];
  var PV_ROUTES = [['T', 'J1', 'J2', 'S1'], ['T', 'J1', 'S0'], ['T', 'J1', 'J2', 'S2']];
  var PV_COLORS = { S0: COLORS[0].c, S1: COLORS[1].c, S2: COLORS[2].c };

  function preview(ctx, w, h, t) {
    if (!ctx) return;
    var s = (typeof t === 'number' && isFinite(t)) ? t : 0;
    if (s > 500) s = s / 1000;
    w = w || 240; h = h || 160;
    ctx.save();
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#140838');
    g.addColorStop(1, '#05010f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 패럴랙스 그리드 2겹
    var gs = 20, k;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,240,255,0.07)';
    var o1 = (s * 6) % gs;
    for (k = -gs + o1; k < w + gs; k += gs) { ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k, h); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,43,214,0.08)';
    var o2 = (s * 14) % (gs * 2);
    for (k = -gs * 2 + o2; k < h + gs; k += gs * 2) { ctx.beginPath(); ctx.moveTo(0, k); ctx.lineTo(w, k); ctx.stroke(); }

    function P(name) { var p = PV_NODES[name]; return { x: p.x * w, y: p.y * h }; }
    var period = 3.2;
    var cyc = Math.floor(s / period);
    var route = PV_ROUTES[((cyc % 3) + 3) % 3];
    var f = (s - cyc * period) / period;
    var j1 = route.indexOf('J2') >= 0 ? 1 : 0;
    var j2 = route.indexOf('S2') >= 0 ? 1 : 0;
    // 선로
    var cache = {};
    for (k = 0; k < PV_EDGES.length; k++) {
      var a = P(PV_EDGES[k][0]), b = P(PV_EDGES[k][1]);
      var pts = PV_EDGES[k][0] === 'T' ? straight(a, b) : curveDown(a, b);
      cache[PV_EDGES[k][0] + PV_EDGES[k][1]] = pts;
      var on = true;
      if (PV_EDGES[k][0] === 'J1') on = (PV_EDGES[k][1] === 'J2') === (j1 === 1);
      if (PV_EDGES[k][0] === 'J2') on = (PV_EDGES[k][1] === 'S2') === (j2 === 1);
      ctx.strokeStyle = on ? 'rgba(0,240,255,0.22)' : 'rgba(120,120,160,0.10)';
      ctx.lineWidth = Math.max(4, h * 0.05);
      ctx.beginPath();
      for (var q = 0; q < pts.length; q++) { if (q === 0) ctx.moveTo(pts[q].x, pts[q].y); else ctx.lineTo(pts[q].x, pts[q].y); }
      ctx.stroke();
      ctx.strokeStyle = on ? '#7af9ff' : 'rgba(140,140,180,0.45)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    // 역
    var names = ['S0', 'S1', 'S2'];
    for (k = 0; k < 3; k++) {
      var sp = P(names[k]);
      var col = PV_COLORS[names[k]];
      ctx.fillStyle = rgba(col, 0.25);
      ctx.beginPath(); ctx.arc(sp.x, sp.y + 4, Math.max(8, h * 0.08), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col;
      rr(ctx, sp.x - w * 0.07, sp.y, w * 0.14, Math.max(5, h * 0.05), 3);
      ctx.fill();
    }
    // 분기점
    var jn = [['J1', j1, 'S0', 'J2'], ['J2', j2, 'S1', 'S2']];
    for (k = 0; k < 2; k++) {
      var jp = P(jn[k][0]);
      var target = P(jn[k][1] ? jn[k][3] : jn[k][2]);
      var la = Math.atan2(target.y - jp.y, target.x - jp.x);
      ctx.fillStyle = '#12052e';
      ctx.strokeStyle = '#ff2bd6';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(jp.x, jp.y, Math.max(5, h * 0.05), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffe14d';
      ctx.beginPath(); ctx.moveTo(jp.x, jp.y);
      ctx.lineTo(jp.x + Math.cos(la) * h * 0.07, jp.y + Math.sin(la) * h * 0.07); ctx.stroke();
    }
    // 열차 + 트레일
    var path = [];
    for (k = 0; k < route.length - 1; k++) {
      var seg = cache[route[k] + route[k + 1]];
      if (seg) path = path.concat(k === 0 ? seg : seg.slice(1));
    }
    var tcol = PV_COLORS[route[route.length - 1]];
    var idx = Math.min(path.length - 1, Math.floor(Math.min(1, f * 1.15) * (path.length - 1)));
    for (k = 1; k <= 10; k++) {
      var tp = path[Math.max(0, idx - k)];
      ctx.globalAlpha = (1 - k / 11) * 0.55;
      ctx.fillStyle = tcol;
      ctx.beginPath(); ctx.arc(tp.x, tp.y, Math.max(1.5, 4 - k * 0.3), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (f < 0.87) {
      var hp = path[idx], hp2 = path[Math.max(0, idx - 1)];
      var ang = Math.atan2(hp.y - hp2.y, hp.x - hp2.x);
      ctx.save();
      ctx.translate(hp.x, hp.y);
      ctx.rotate(ang);
      ctx.fillStyle = rgba(tcol, 0.35);
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = tcol;
      rr(ctx, -7, -4, 14, 8, 3); ctx.fill();
      ctx.fillStyle = '#fffbe0';
      ctx.fillRect(5, -2, 2, 4);
      ctx.restore();
    } else {
      // 도착 폭발
      var end = path[path.length - 1];
      var ph = (f - 0.87) / 0.13;
      ctx.strokeStyle = rgba(tcol, 1 - ph);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(end.x, end.y, 6 + ph * h * 0.2, 0, Math.PI * 2); ctx.stroke();
      for (k = 0; k < 8; k++) {
        var aa = k / 8 * Math.PI * 2;
        ctx.fillStyle = rgba(tcol, 1 - ph);
        ctx.fillRect(end.x + Math.cos(aa) * ph * h * 0.16 - 1.5, end.y + Math.sin(aa) * ph * h * 0.16 - 1.5, 3, 3);
      }
    }
    // 텍스트
    ctx.font = 'bold ' + Math.max(10, Math.round(h * 0.09)) + 'px ' + FONT;
    ctx.textAlign = 'left';
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(s * 6);
    ctx.fillStyle = '#ffe14d';
    ctx.fillText('COMBO x' + (1 + (cyc % 9 + 9) % 9), 8, Math.max(14, h * 0.12));
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ───────────────────────── 스타일 ───────────────────────── */
  var CSS = [
    '.gl-nrl{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#05010f;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';}',
    '.gl-nrl [hidden]{display:none!important;}',
    '.gl-nrl .gl-nrl-cv{display:block;touch-action:none;outline:none;}',
    '.gl-nrl .gl-nrl-card{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(88%,400px);max-height:92%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;border-radius:20px;background:rgba(8,4,26,0.93);border:2px solid rgba(0,240,255,0.55);box-shadow:0 0 24px rgba(0,240,255,0.35),inset 0 0 22px rgba(255,43,214,0.18);color:#eafcff;text-align:center;z-index:5;}',
    '.gl-nrl .gl-nrl-title{margin:0 0 4px;font-size:26px;font-weight:900;letter-spacing:-0.5px;color:#fff;text-shadow:0 0 10px #ff2bd6,0 0 22px #00f0ff;}',
    '.gl-nrl .gl-nrl-sub{margin:0 0 12px;font-size:13px;color:#9fe9ff;opacity:.9;}',
    '.gl-nrl .gl-nrl-how{list-style:none;margin:0 0 14px;padding:0;text-align:left;font-size:13.5px;line-height:1.5;}',
    '.gl-nrl .gl-nrl-how li{padding:6px 8px;margin-bottom:5px;border-radius:10px;background:rgba(0,240,255,0.07);border:1px solid rgba(0,240,255,0.16);}',
    '.gl-nrl .gl-nrl-how b{color:#ffe14d;}',
    '.gl-nrl .gl-nrl-btn{appearance:none;border:0;cursor:pointer;margin-top:4px;padding:13px 26px;border-radius:999px;font:900 18px ' + FONT + ';color:#12002e;background:linear-gradient(90deg,#00f0ff,#ff2bd6);box-shadow:0 0 16px rgba(255,43,214,0.6);}',
    '.gl-nrl .gl-nrl-btn:active{transform:scale(0.96);}',
    '.gl-nrl .gl-nrl-rows{margin:10px 0 14px;display:grid;grid-template-columns:1fr auto;gap:6px 12px;text-align:left;font-size:14.5px;}',
    '.gl-nrl .gl-nrl-rows span:nth-child(even){text-align:right;font-weight:800;color:#fff;}',
    '.gl-nrl .gl-nrl-big{font-size:40px;font-weight:900;color:#ffe14d;text-shadow:0 0 14px rgba(255,225,77,0.7);margin:4px 0;}',
    '.gl-nrl .gl-nrl-new{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:12px;background:#ff2bd6;color:#fff;}',
    '.gl-nrl .gl-nrl-rank{font-size:15px;color:#9fe9ff;margin-bottom:4px;}',
    '.gl-nrl .gl-nrl-keys{font-size:11.5px;color:#9fe9ff;opacity:.75;margin-top:10px;}'
  ].join('\n');

  var START_HTML = [
    '<div class="gl-nrl-title">🚂 네온 선로 스위치</div>',
    '<div class="gl-nrl-sub">분기점을 바꿔 열차를 같은 색 역으로 보내라!</div>',
    '<ul class="gl-nrl-how">',
    '<li>👆 <b>분기점(동그란 스위치)을 탭</b>하면 선로 방향이 바뀌어요</li>',
    '<li>🎨 열차는 <b>같은 색·같은 기호의 역</b>에 도착해야 성공! 분기점 옆 색 점 = 그 길로 갈 수 있는 역</li>',
    '<li>💥 다른 역 도착(오배송) · <b>열차가 지나는 중(빨간 링)</b>에 전환하면 탈선 = <b>❤️ -1</b></li>',
    '<li>🔗 연속 성공 = 콤보 배수↑ · 8콤보마다 <b>🔥 FEVER</b> (점수 x2.5)</li>',
    '<li>⚡ 급행 · 🌟 골든 열차(보너스) · 5스테이지마다 <b>🚨 러시아워</b></li>',
    '<li>⏳ 슬로우 · 🤖 오토 스위치 · 🛡️ 실드 — 선로 위 아이템을 <b>열차로 지나가면</b> 발동</li>',
    '</ul>',
    '<button type="button" class="gl-nrl-btn" data-act="start">🚦 운행 시작!</button>',
    '<div class="gl-nrl-keys">PC: Tab·방향키 분기점 선택 · Space 전환 · 1~9 바로 전환 · Enter 시작</div>'
  ].join('');

  var RESULT_HTML = [
    '<div class="gl-nrl-title">🚉 운행 종료</div>',
    '<div class="gl-nrl-rank" data-k="rank"></div>',
    '<div class="gl-nrl-big" data-k="score">0</div>',
    '<div class="gl-nrl-rows">',
    '<span>🏆 최고 기록</span><span data-k="best">0</span>',
    '<span>🚩 도달 스테이지</span><span data-k="stage">1</span>',
    '<span>✅ 정확히 도착</span><span data-k="ok">0</span>',
    '<span>🎯 정확도</span><span data-k="acc">0%</span>',
    '<span>🔗 최고 콤보</span><span data-k="combo">0</span>',
    '<span>🌟 골든 열차</span><span data-k="gold">0</span>',
    '<span>💥 오배송 · 탈선</span><span data-k="miss">0</span>',
    '<span>🚨 러시아워 돌파</span><span data-k="rush">0</span>',
    '<span>🪙 획득 코인</span><span data-k="coins">0</span>',
    '</div>',
    '<button type="button" class="gl-nrl-btn" data-act="retry">🔁 다시 운행</button>'
  ].join('');

  /* ───────────────────────── 게임 인스턴스 ───────────────────────── */
  function create(root, api) {
    api = api || {};
    var destroyed = false;
    var listeners = [];
    var raf = 0;
    var lastTs = 0;
    var paused = false;
    var bestScore = 0;
    try { if (typeof api.getBest === 'function') bestScore = Number(api.getBest()) || 0; } catch (e0) { bestScore = 0; }

    function on(target, type, fn, opts) {
      if (!target || !target.addEventListener) return;
      target.addEventListener(type, fn, opts || false);
      listeners.push([target, type, fn, opts || false]);
    }
    function sfx(name) {
      try { var s = api && api.sfx; if (s && typeof s[name] === 'function') s[name](); } catch (e) { /* 무시 */ }
    }
    function call(name, arg) {
      try { if (api && typeof api[name] === 'function') return api[name](arg); } catch (e) { /* 무시 */ }
      return undefined;
    }

    /* DOM 구성 */
    var doc = root && root.ownerDocument ? root.ownerDocument : document;
    var style = doc.createElement('style');
    style.setAttribute('data-gl', ID);
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);

    var wrap = doc.createElement('div');
    wrap.className = 'gl-nrl';
    var canvas = doc.createElement('canvas');
    canvas.className = 'gl-nrl-cv';
    canvas.width = W; canvas.height = H;
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('aria-label', '네온 선로 스위치 게임 화면');
    wrap.appendChild(canvas);
    var startCard = doc.createElement('div');
    startCard.className = 'gl-nrl-card';
    startCard.innerHTML = START_HTML;
    wrap.appendChild(startCard);
    var resultCard = doc.createElement('div');
    resultCard.className = 'gl-nrl-card';
    resultCard.innerHTML = RESULT_HTML;
    resultCard.hidden = true;
    wrap.appendChild(resultCard);
    root.appendChild(wrap);
    var ctx = canvas.getContext('2d');

    function q(card, k) { return card.querySelector('[data-k="' + k + '"]'); }
    function setText(card, k, v) { var el = q(card, k); if (el) el.textContent = v; }

    /* 크기 / 레터박스 */
    var viewScale = 1, lastRW = -1, lastRH = -1, lastDpr = -1;
    function checkResize() {
      var rw = wrap.clientWidth || root.clientWidth || W;
      var rh = wrap.clientHeight || root.clientHeight || 0;
      if (rh < 50) rh = rw * H / W;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      if (rw === lastRW && rh === lastRH && dpr === lastDpr) return;
      lastRW = rw; lastRH = rh; lastDpr = dpr;
      var sc = Math.min(rw / W, rh / H);
      if (!(sc > 0)) sc = 1;
      canvas.style.width = Math.round(W * sc) + 'px';
      canvas.style.height = Math.round(H * sc) + 'px';
      canvas.width = Math.max(1, Math.round(W * sc * dpr));
      canvas.height = Math.max(1, Math.round(H * sc * dpr));
      viewScale = canvas.width / W;
    }

    /* ───── 상태 ───── */
    var L, P, S, trains, items, parts, rings, pops, banners;
    var gtime = 0;
    var trainSeq = 0;
    var cam = { x: 0, y: 0 };

    // 패럴랙스 배경 요소 — 인스턴스마다 한 번 생성
    var blocks = [];
    (function buildBlocks() {
      for (var layer = 0; layer < 2; layer++) {
        var arr = [];
        for (var i = 0; i < 22; i++) {
          arr.push({
            x: rand(0, 560), y: rand(0, 940),
            w: rand(36, 90) * (layer ? 1.2 : 0.8), h: rand(36, 90) * (layer ? 1.2 : 0.8),
            win: randi(2, 4), hue: Math.random() < 0.5 ? 0 : 1, ph: rand(0, 6)
          });
        }
        blocks.push(arr);
      }
    })();
    var motes = [];
    for (var mi = 0; mi < 46; mi++) motes.push({ x: rand(0, W), y: rand(0, H), z: rand(0.3, 1), ph: rand(0, 6) });

    function N(id) { return L.nodes[id]; }
    function E(id) { return L.edges[id]; }
    function headEdge(t) { return t.edges[t.edges.length - 1]; }
    function pal() { return paletteFor(S.stage, S.demo); }

    /* ───── 리셋 ───── */
    function resetRun(demo) {
      S = {
        state: demo ? 'ready' : 'play', demo: !!demo, stage: demo ? 3 : 1,
        score: 0, lives: START_LIVES, combo: 0, maxCombo: 0, feverT: 0, fevers: 0,
        correct: 0, wrong: 0, crashes: 0, resolved: 0, queued: 0, quota: 0,
        spawnT: 1.2, pending: [], lastColor: null, goldenCaught: 0, rushCleared: 0,
        shield: false, slowT: 0, autoT: 0, itemT: 9, clearT: 0, overT: 0,
        resultShown: true, played: false, newBest: false, earned: 0,
        shake: 0, flash: 0, flashColor: '#ffffff', fade: 1, sel: 0, kbUsed: false,
        hintT: demo ? 0 : 6, toggles: 0, scoreShown: 0, lifeFlash: 0
      };
      trains = []; items = []; parts = []; rings = []; pops = []; banners = [];
      setupStage();
    }
    function setupStage() {
      L = genLayout(S.stage, S.demo);
      P = stageParams(S.stage, S.demo);
      S.quota = P.quota;
      S.queued = 0;
      S.stageResolved = 0;
      S.pending = [];
      S.spawnT = S.demo ? 0.4 : 1.4;
      S.sel = 0;
      S.fade = 1;
      items = [];
    }

    /* ───── 이펙트 ───── */
    function burst(x, y, n, color, spd, life, size) {
      for (var i = 0; i < n; i++) {
        if (parts.length > 600) parts.shift();
        var a = Math.random() * Math.PI * 2, v = spd * rand(0.25, 1);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: life * rand(0.6, 1), max: life, size: size * rand(0.6, 1.3),
          color: Array.isArray(color) ? pick(color) : color
        });
      }
    }
    function ring(x, y, color, maxR, life, width) {
      if (rings.length > 40) rings.shift();
      rings.push({ x: x, y: y, r: 4, max: maxR || 80, life: life || 0.5, t: 0, color: color, w: width || 4 });
    }
    function popup(x, y, text, color, size) {
      if (pops.length > 30) pops.shift();
      pops.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 20, life: 1.1, t: 0 });
    }
    function banner(text, sub, color, life) {
      banners.push({ text: text, sub: sub || '', color: color || '#00f0ff', life: life || 1.8, t: 0 });
      if (banners.length > 3) banners.shift();
    }
    function shake(v) { S.shake = Math.max(S.shake, v); }
    function flash(color, a) { S.flash = Math.max(S.flash, a); S.flashColor = color; }

    /* ───── 콤보 / 점수 ───── */
    function comboMult() { return 1 + Math.min(3, Math.floor(S.combo / 4) * 0.5); }
    function totalMult() { return comboMult() * (S.feverT > 0 ? FEVER_MUL : 1); }
    function startFever() {
      if (S.feverT > 0) { S.feverT += 3; return; }
      S.feverT = FEVER_DUR;
      S.fevers++;
      banner('🔥 FEVER TIME', '점수 x' + FEVER_MUL + ' · 골든 열차 출현↑', '#ff7a2b', 2.0);
      flash('#ff9a3b', 0.3);
      shake(7);
      ring(W / 2, H / 2, '#ffb13b', 420, 0.9, 8);
      burst(W / 2, H / 2, 50, ['#ff3b5c', '#ffb13b', '#ffe14d'], 520, 0.9, 4);
      sfx('fever');
    }

    function markPlay() {
      if (S.state === 'play' && !S.played) {
        S.played = true;
        call('addPlay');
      }
    }

    /* ───── 열차 위치 계산 ───── */
    function trainPoint(t, back) {
      var i = t.edges.length - 1, d = t.d - back;
      while (d < 0 && i > 0) { i--; d += E(t.edges[i]).len; }
      if (d < 0) return null;
      return edgePoint(E(t.edges[i]), d);
    }
    // 같은 선로 앞쪽 열차 찾기 (현재 간선 + 다음 간선까지)
    function leaderOf(t) {
      var he = headEdge(t), best = null, bestGap = Infinity;
      for (var i = 0; i < trains.length; i++) {
        var o = trains[i];
        if (o === t || o.dead) continue;
        var oh = headEdge(o), gap = Infinity;
        if (oh === he) {
          if (o.d > t.d) gap = o.d - t.d;
        } else if (o.edges.length >= 2 && o.edges[o.edges.length - 2] === he) {
          gap = (E(he).len - t.d) + o.d;
        }
        if (gap < bestGap) { bestGap = gap; best = o; }
      }
      return best ? { t: best, gap: bestGap } : null;
    }
    // 간선 시작부가 비어 있는가 (합류·터널 출발용)
    function edgeStartClear(eid, self) {
      for (var i = 0; i < trains.length; i++) {
        var o = trains[i];
        if (o === self || o.dead) continue;
        var oh = headEdge(o);
        if (oh === eid && o.d - o.len < SAFE_GAP + 6) return false;
        if (o.edges.length >= 2 && o.edges[o.edges.length - 2] === eid && o.d - o.len < 0) return false;
      }
      return true;
    }
    function chooseBranch(j, color) {
      var r0 = !!E(j.out[0]).reach[color], r1 = !!E(j.out[1]).reach[color];
      if (r0 && !r1) return 0;
      if (r1 && !r0) return 1;
      return j.state;
    }

    /* ───── 스위치 ───── */
    function toggleJunction(j, byUser) {
      if (!j) return;
      j.state = j.state ? 0 : 1;
      j.flash = 1;
      if (byUser) {
        var crossing = crossingTrain(j);
        if (crossing) derail(crossing, j);
        S.toggles++;
        S.sel = j.idx;
        S.hintT = 0;
        ring(j.x, j.y, pal().b, 46, 0.35, 3);
        burst(j.x, j.y, 6, [pal().a, '#ffffff'], 140, 0.3, 2);
        sfx('tap');
        markPlay();
      }
    }

    /* ───── 스폰 ───── */
    function trunkBusy() {
      for (var i = 0; i < trains.length; i++) {
        if (!trains[i].dead && E(headEdge(trains[i])).safe) return true;
      }
      return false;
    }
    function hasGolden() {
      for (var i = 0; i < trains.length; i++) if (trains[i].golden && !trains[i].dead) return true;
      for (var k = 0; k < S.pending.length; k++) if (S.pending[k].type === 'golden') return true;
      return false;
    }
    function planSpawn() {
      var free = [];
      for (var i = 0; i < L.tunnels.length; i++) {
        var tn = L.tunnels[i];
        var busy = false;
        for (var k = 0; k < S.pending.length; k++) if (S.pending[k].tunnel === tn) busy = true;
        if (!busy && edgeStartClear(tn.out[0], null)) free.push(tn);
      }
      if (!free.length) return false;
      var tun = pick(free);
      var list = tun.reachList;
      var color = pick(list);
      if (color === S.lastColor && list.length > 1 && Math.random() < 0.6) color = pick(list);
      S.lastColor = color;
      var type = 'normal';
      var gp = P.golden * (S.feverT > 0 ? 2.5 : 1);
      if (gp > 0 && !hasGolden() && Math.random() < gp) type = 'golden';
      else if (P.mega > 0 && Math.random() < P.mega) type = 'mega';
      else if (P.express > 0 && Math.random() < P.express && !trunkBusy()) type = 'express';
      S.pending.push({ tunnel: tun, color: color, type: type, t: WARN_T });
      S.queued++;
      return true;
    }
    function launch(p) {
      var info = TYPE_INFO[p.type];
      var t = {
        id: ++trainSeq, color: p.color, type: p.type, golden: p.type === 'golden',
        cars: info.cars, len: 14 + info.cars * CAR_GAP,
        speed: P.speed * info.mul * rand(0.96, 1.04),
        edges: [p.tunnel.out[0]], d: 0, stopped: false, dead: false,
        trail: [], age: 0
      };
      trains.push(t);
      var tp = edgePoint(E(p.tunnel.out[0]), 0);
      ring(tp.x, tp.y, p.color, 40, 0.4, 3);
      if (t.golden && !S.demo) {
        banner('🌟 골든 열차 출현!', colorInfo(t.color).name + '역으로 보내면 대박 보너스', '#ffd24d', 1.6);
      } else if (t.type === 'mega' && !S.demo) {
        popup(tp.x, tp.y + 30, '메가 열차!', '#ff9a9a', 18);
      }
    }
    function updateSpawner(dt) {
      var i;
      for (i = S.pending.length - 1; i >= 0; i--) {
        var p = S.pending[i];
        p.t -= dt;
        if (p.t <= 0) {
          p.t = 0;
          if (edgeStartClear(p.tunnel.out[0], null)) {
            S.pending.splice(i, 1);
            launch(p);
          }
        }
      }
      if (!S.demo && S.queued >= S.quota) return;
      S.spawnT -= dt;
      if (S.spawnT > 0) return;
      if (trains.length + S.pending.length >= P.maxActive) { S.spawnT = 0.35; return; }
      if (!planSpawn()) { S.spawnT = 0.3; return; }
      S.spawnT = P.interval * rand(0.8, 1.2);
    }

    /* ───── 아이템 ───── */
    function updateItems(dt) {
      var i, k;
      if (!S.demo && P.items && S.state === 'play' && S.clearT <= 0) {
        S.itemT -= dt;
        if (S.itemT <= 0 && items.length < 2) {
          var cands = [];
          for (i = 0; i < L.edges.length; i++) if (!L.edges[i].safe && L.edges[i].len > 70) cands.push(L.edges[i]);
          if (cands.length) {
            var e = pick(cands);
            var pool = ['slow', 'slow', 'auto', 'auto', 'shield'];
            if (S.shield) pool = ['slow', 'auto'];
            if (S.lives <= 1 && !S.shield) pool.push('shield', 'shield');
            items.push({ edge: e.id, d: e.len * rand(0.3, 0.7), type: pick(pool), life: 14, t: 0 });
          }
          S.itemT = rand(8, 13);
        }
      }
      for (i = items.length - 1; i >= 0; i--) {
        var it = items[i];
        it.t += dt;
        it.life -= dt;
        if (it.life <= 0) { items.splice(i, 1); continue; }
        for (k = 0; k < trains.length; k++) {
          var tr = trains[k];
          if (tr.dead || headEdge(tr) !== it.edge) continue;
          if (Math.abs(tr.d - it.d) < 12) {
            applyItem(it);
            items.splice(i, 1);
            break;
          }
        }
      }
    }
    function applyItem(it) {
      var info = ITEM_INFO[it.type];
      var p = edgePoint(E(it.edge), it.d);
      if (it.type === 'slow') S.slowT = info.dur;
      else if (it.type === 'auto') S.autoT = info.dur;
      else if (it.type === 'shield') S.shield = true;
      popup(p.x, p.y - 22, info.icon + ' ' + info.name, info.color, 19);
      ring(p.x, p.y, info.color, 90, 0.55, 5);
      burst(p.x, p.y, 22, [info.color, '#ffffff'], 260, 0.6, 3);
      banner(info.icon + ' ' + info.name, it.type === 'slow' ? '열차 속도 50%' : (it.type === 'auto' ? '스위치가 자동으로 맞춰져요' : '실수 1회 방어'), info.color, 1.3);
      sfx('combo');
    }

    /* ───── 열차 이동 ───── */
    function updateTrains(dt) {
      var i;
      for (i = 0; i < trains.length; i++) {
        var t = trains[i];
        if (t.dead) continue;
        t.age += dt;
        var e = E(headEdge(t));
        var sp = t.speed * dt;
        var adv = sp;
        var lead = leaderOf(t);
        if (lead) {
          // 자동 열차 정지 장치(ATS): 앞 열차와 안전 간격 유지
          var clearance = lead.gap - lead.t.len - SAFE_GAP;
          adv = Math.min(adv, Math.max(0, clearance));
        }
        t.d += adv;
        t.stopped = sp > 0 && adv < sp * 0.3;
        var guard = 0;
        while (!t.dead && t.d >= e.len && guard++ < 8) {
          var nd = N(e.to);
          if (nd.type === 'station') { arrive(t, nd); break; }
          var ne;
          if (nd.type === 'junction') {
            if (S.autoT > 0 || S.demo) {
              var want = chooseBranch(nd, t.color);
              if (want !== nd.state) { nd.state = want; nd.flash = 1; }
            }
            ne = nd.out[nd.state];
            nd.flash = Math.max(nd.flash, 0.6);
          } else if (nd.type === 'merge') {
            ne = nd.out[0];
            if (!edgeStartClear(ne, t)) { t.d = e.len; t.stopped = true; break; }
          } else {
            ne = nd.out[0];
          }
          t.d -= e.len;
          t.edges.push(ne);
          if (t.edges.length > 7) t.edges.shift();
          e = E(ne);
        }
        if (t.dead) continue;
        // 트레일 (속도·콤보 비례)
        var hp = edgePoint(e, t.d);
        t.hx = hp.x; t.hy = hp.y; t.ha = hp.a;
        t.trail.push(hp.x, hp.y);
        var maxTrail = Math.round(clamp(5 + t.speed / 14 + S.combo * 0.8 + (S.feverT > 0 ? 8 : 0), 6, 30)) * 2;
        while (t.trail.length > maxTrail) t.trail.splice(0, 2);
      }
      for (i = trains.length - 1; i >= 0; i--) if (trains[i].dead) trains.splice(i, 1);
    }

    function arrive(t, st) {
      t.dead = true;
      st.pulse = 1;
      if (S.demo) {
        ring(st.x, st.y, st.color, 60, 0.5, 4);
        burst(st.x, st.y, 14, [st.color, '#ffffff'], 220, 0.5, 3);
        return;
      }
      S.resolved++;
      S.stageResolved++;
      if (st.color === t.color) success(t, st);
      else fail(t, st);
    }
    function success(t, st) {
      S.combo++;
      S.correct++;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      var info = TYPE_INFO[t.type];
      var pts = Math.round(info.pts * (1 + (S.stage - 1) * 0.12) * totalMult());
      S.score += pts;
      popup(st.x, st.y - 46, '+' + fmt(pts), t.golden ? '#ffe14d' : st.color, t.golden ? 26 : 21);
      if (S.combo >= 2) popup(st.x, st.y - 74, S.combo + ' COMBO', '#ffffff', 15);
      ring(st.x, st.y, st.color, t.golden ? 160 : 90, 0.55, t.golden ? 7 : 5);
      burst(st.x, st.y, t.golden ? 46 : 22, [st.color, '#ffffff', pal().a], t.golden ? 420 : 280, 0.7, 3.2);
      shake(t.golden ? 6 : 2.5);
      sfx('score');
      if (S.combo >= 3) sfx('combo');
      if (t.golden) {
        S.goldenCaught++;
        flash('#ffe14d', 0.25);
        banner('🌟 골든 배송 성공!', '보너스 아이템 획득', '#ffd24d', 1.5);
        var bonus = pick(['slow', 'auto', 'shield']);
        applyItem({ edge: headEdge(t), d: E(headEdge(t)).len, type: bonus });
      }
      if (S.combo % FEVER_EVERY === 0) startFever();
    }
    function fail(t, st) {
      var info = colorInfo(t.color);
      if (t.golden) {
        popup(st.x, st.y - 46, '골든 놓침…', '#ffd24d', 18);
        burst(st.x, st.y, 14, ['#ffd24d', '#888888'], 180, 0.5, 2.5);
        return;
      }
      S.wrong++;
      S.combo = 0;
      popup(st.x, st.y - 46, '✖ 오배송 (' + info.name + ')', '#ff3b5c', 18);
      burst(st.x, st.y, 26, ['#ff3b5c', t.color, '#ffffff'], 300, 0.6, 3);
      ring(st.x, st.y, '#ff3b5c', 80, 0.5, 5);
      loseLife();
    }
    // 열차가 분기점 위를 지나는 중에 스위치를 바꾸면 탈선
    function crossingTrain(j) {
      for (var i = 0; i < trains.length; i++) {
        var t = trains[i];
        if (t.dead) continue;
        var he = headEdge(t);
        if ((he === j.out[0] || he === j.out[1]) && t.d - t.len < 0) return t;
        if (j.inp.length && he === j.inp[0] && E(he).len - t.d < 10) return t;
      }
      return null;
    }
    function derail(t, j) {
      if (t.dead) return;
      t.dead = true;
      var x = t.hx != null ? t.hx : j.x, y = t.hy != null ? t.hy : j.y;
      S.resolved++;
      S.stageResolved++;
      S.crashes++;
      S.combo = 0;
      for (var k = 0; k <= t.cars; k++) {
        var p = trainPoint(t, k * CAR_GAP);
        if (p) burst(p.x, p.y, 10, [t.color, '#ffb13b', '#ffffff'], 320, 0.8, 3.5);
      }
      popup(j.x, j.y - 34, '💥 탈선!', '#ff3b5c', 24);
      burst(x, y, 40, ['#ff3b5c', '#ffb13b', '#ffffff'], 460, 0.9, 4);
      ring(j.x, j.y, '#ffb13b', 150, 0.6, 8);
      ring(j.x, j.y, '#ff3b5c', 100, 0.45, 5);
      shake(14);
      if (t.golden) popup(j.x, j.y - 60, '골든 열차 소실…', '#ffd24d', 16);
      loseLife();
    }
    function loseLife() {
      if (S.state !== 'play') return;
      if (S.shield) {
        S.shield = false;
        popup(W / 2, 150, '🛡️ 실드 방어!', '#ffe14d', 22);
        ring(W / 2, 150, '#ffe14d', 120, 0.5, 5);
        sfx('hit');
        return;
      }
      S.lives--;
      S.lifeFlash = 1;
      shake(10);
      flash('#ff2a4a', 0.3);
      sfx('hit');
      if (S.lives <= 0) gameOver();
    }

    /* ───── 스테이지 흐름 ───── */
    function stageClear() {
      S.clearT = 2.4;
      var bonus = 400 * S.stage + S.lives * 150;
      var sub = '클리어 보너스 +' + fmt(bonus);
      if (P.rush) {
        bonus += 2500;
        S.rushCleared++;
        S.lives = Math.min(MAX_LIVES, S.lives + 1);
        sub = '러시아워 돌파! +' + fmt(bonus) + ' · ❤️+1';
      }
      S.score += bonus;
      banner('STAGE ' + S.stage + ' CLEAR', sub, pal().a, 2.2);
      flash('#ffffff', 0.22);
      shake(6);
      for (var i = 0; i < L.stations.length; i++) {
        var st = L.stations[i];
        burst(st.x, st.y, 18, [st.color, '#ffffff'], 320, 0.8, 3);
        ring(st.x, st.y, st.color, 110, 0.7, 5);
      }
      sfx('score');
      items = [];
    }
    function nextStage() {
      S.stage++;
      setupStage();
      var sub = '분기점 ' + L.junctions.length + '개 · 역 ' + L.stations.length + '개';
      if (P.rush) {
        banner('🚨 RUSH HOUR', '몰려오는 열차를 버텨라! (' + S.quota + '대)', '#ff3b4a', 2.6);
        sfx('fever');
        shake(8);
      } else {
        if (L.tunnels.length > 1 && S.stage === 3) sub = '터널이 2개로! 합류 신호를 지켜봐요';
        else if (S.stage === 4) sub = '측면 터널 등장 · 합류 신호를 지켜봐요';
        banner('STAGE ' + S.stage, sub, pal().a, 2.0);
      }
    }
    function checkStageDone() {
      if (S.state !== 'play' || S.clearT > 0) return;
      if (S.queued >= S.quota && S.pending.length === 0 && trains.length === 0) stageClear();
    }

    function gameOver() {
      if (S.state !== 'play') return;
      S.state = 'over';
      S.overT = 0;
      for (var i = 0; i < trains.length; i++) {
        var t = trains[i];
        if (t.hx != null) burst(t.hx, t.hy, 16, [t.color, '#ffffff'], 240, 0.7, 3);
        t.dead = true;
      }
      trains = [];
      S.pending = [];
      banner('GAME OVER', '운행이 중단되었습니다', '#ff3b6b', 2.5);
      shake(12);
      flash('#ff2a4a', 0.35);
      sfx('over');
      var final = Math.floor(S.score);
      var coins = Math.floor(S.correct / 3) + (S.stage - 1) * 2 + S.goldenCaught * 2 + S.rushCleared * 3;
      coins = clamp(coins, 0, COIN_CAP);
      S.earned = coins;
      if (coins > 0) call('addCoins', coins);
      S.newBest = final > bestScore;
      if (S.newBest) bestScore = final;
      call('setBest', final);
      S.resultShown = false;
    }

    function rankText(score) {
      if (score >= 80000) return '🏆 전설의 관제사';
      if (score >= 40000) return '💎 네온 메트로 마스터';
      if (score >= 18000) return '🔥 베테랑 신호수';
      if (score >= 6000) return '⚡ 성실한 역무원';
      return '🚃 견습 신호수';
    }

    function showResults() {
      if (destroyed) return;
      S.resultShown = true;
      var final = Math.floor(S.score);
      setText(resultCard, 'rank', rankText(final));
      setText(resultCard, 'score', fmt(final) + '점');
      var bestEl = q(resultCard, 'best');
      if (bestEl) {
        bestEl.textContent = fmt(bestScore) + '점';
        if (S.newBest) {
          var tag = doc.createElement('span');
          tag.className = 'gl-nrl-new';
          tag.textContent = 'NEW!';
          bestEl.appendChild(tag);
        }
      }
      var acc = S.resolved > 0 ? Math.round(S.correct / S.resolved * 100) : 0;
      setText(resultCard, 'stage', 'STAGE ' + S.stage);
      setText(resultCard, 'ok', S.correct + '대');
      setText(resultCard, 'acc', acc + '%');
      setText(resultCard, 'combo', S.maxCombo + ' 콤보');
      setText(resultCard, 'gold', S.goldenCaught + '대');
      setText(resultCard, 'miss', S.wrong + ' · ' + S.crashes);
      setText(resultCard, 'rush', S.rushCleared + '회');
      setText(resultCard, 'coins', '+' + S.earned + ' (최대 ' + COIN_CAP + ')');
      resultCard.hidden = false;
      var btn = resultCard.querySelector('[data-act="retry"]');
      if (btn && btn.focus) { try { btn.focus(); } catch (e) { /* 무시 */ } }
    }

    function startRun() {
      if (destroyed) return;
      startCard.hidden = true;
      resultCard.hidden = true;
      resetRun(false);
      banner('STAGE 1', '분기점을 탭해 열차를 같은 색 역으로!', '#00f0ff', 2.0);
      sfx('tap');
      lastTs = 0;
      try { canvas.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
    }

    /* ───── 업데이트 ───── */
    function updateFx(dt) {
      var i;
      for (i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        var dr = Math.exp(-2.6 * dt);
        p.vx *= dr; p.vy *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.t += dt;
        if (r.t >= r.life) { rings.splice(i, 1); continue; }
        r.r = lerp(4, r.max, 1 - Math.pow(1 - r.t / r.life, 3));
      }
      for (i = pops.length - 1; i >= 0; i--) {
        var pp = pops[i];
        pp.t += dt;
        if (pp.t >= pp.life) { pops.splice(i, 1); continue; }
        pp.y -= 34 * dt;
      }
      for (i = banners.length - 1; i >= 0; i--) {
        banners[i].t += dt;
        if (banners[i].t >= banners[i].life) banners.splice(i, 1);
      }
      S.shake = Math.max(0, S.shake - dt * 26);
      S.flash = Math.max(0, S.flash - dt * 1.6);
      S.fade = Math.max(0, S.fade - dt * 2.2);
      S.lifeFlash = Math.max(0, S.lifeFlash - dt * 1.5);
      S.scoreShown = lerp(S.scoreShown, S.score, damp(10, dt));
      if (Math.abs(S.scoreShown - S.score) < 1) S.scoreShown = S.score;
    }
    function updateJunctions(dt) {
      for (var i = 0; i < L.junctions.length; i++) {
        var j = L.junctions[i];
        j.flash = Math.max(0, j.flash - dt * 2.4);
        var pe = edgePoint(E(j.out[j.state]), 24);
        var ta = Math.atan2(pe.y - j.y, pe.x - j.x);
        j.leverA += angDiff(j.leverA, ta) * damp(18, dt);
      }
      for (var k = 0; k < L.stations.length; k++) L.stations[k].pulse = Math.max(0, L.stations[k].pulse - dt * 1.8);
    }

    function update(dt) {
      gtime += dt;
      updateFx(dt);
      if (S.state === 'over') {
        S.overT += dt;
        if (S.overT > 1.4 && !S.resultShown) showResults();
        updateJunctions(dt);
        return;
      }
      if (S.state === 'play' && S.clearT > 0) {
        S.clearT -= dt;
        updateJunctions(dt);
        if (S.clearT <= 0) { S.clearT = 0; nextStage(); }
        return;
      }
      if (S.hintT > 0 && S.state === 'play') S.hintT = Math.max(0, S.hintT - dt * 0.25);
      S.feverT = Math.max(0, S.feverT - dt);
      S.slowT = Math.max(0, S.slowT - dt);
      S.autoT = Math.max(0, S.autoT - dt);
      var gdt = dt * (S.slowT > 0 ? 0.5 : 1);
      updateSpawner(gdt);
      updateTrains(gdt);
      if (S.state !== 'play' && S.state !== 'ready') return;
      updateItems(gdt);
      updateJunctions(dt);
      checkStageDone();
    }

    /* ───── 렌더 ───── */
    function drawBackground(c) {
      var pl = pal();
      var g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, pl.bg1);
      g.addColorStop(1, pl.bg0);
      c.fillStyle = g;
      c.fillRect(-20, -20, W + 40, H + 40);
      // 원경: 도시 블록 (느림)
      var layer, i;
      for (layer = 0; layer < 2; layer++) {
        var spd = layer ? 11 : 5;
        var fac = layer ? 0.6 : 0.3;
        var arr = blocks[layer];
        for (i = 0; i < arr.length; i++) {
          var b = arr[i];
          var bx = ((b.x + gtime * spd * 0.6 - cam.x * fac) % 560 + 560) % 560 - 60;
          var by = ((b.y + gtime * spd - cam.y * fac) % 940 + 940) % 940 - 60;
          c.fillStyle = layer ? 'rgba(255,255,255,0.028)' : 'rgba(255,255,255,0.018)';
          c.fillRect(bx, by, b.w, b.h);
          c.fillStyle = (b.hue ? rgba(pl.a, 0.10 + layer * 0.06) : rgba(pl.b, 0.10 + layer * 0.06));
          var ws = b.w / (b.win * 2 + 1);
          for (var wi = 0; wi < b.win; wi++) {
            if (Math.sin(gtime * 0.8 + b.ph + wi) > -0.3) c.fillRect(bx + ws * (wi * 2 + 1), by + b.h * 0.3, ws, b.h * 0.14);
          }
        }
      }
      // 중경: 네온 그리드
      var gs = 40, off = (gtime * 14) % gs;
      c.lineWidth = 1;
      c.strokeStyle = pl.grid + '0.06)';
      c.beginPath();
      for (i = -gs; i < W + gs; i += gs) { c.moveTo(i - cam.x * 0.8, -20); c.lineTo(i - cam.x * 0.8, H + 20); }
      for (i = -gs + off; i < H + gs; i += gs) { c.moveTo(-20, i - cam.y * 0.8); c.lineTo(W + 20, i - cam.y * 0.8); }
      c.stroke();
      // 근경: 떠다니는 빛 입자
      for (i = 0; i < motes.length; i++) {
        var m = motes[i];
        var my = ((m.y + gtime * 22 * m.z) % (H + 20) + H + 20) % (H + 20) - 10;
        var mx = m.x + Math.sin(gtime * 0.7 + m.ph) * 8 * m.z - cam.x * m.z;
        c.globalAlpha = 0.15 + 0.3 * m.z * (0.5 + 0.5 * Math.sin(gtime * 2 + m.ph));
        c.fillStyle = m.z > 0.7 ? pl.a : pl.b;
        c.fillRect(mx, my, 1.5 + m.z * 1.5, 1.5 + m.z * 1.5);
      }
      c.globalAlpha = 1;
      if (L.rush) {
        c.fillStyle = 'rgba(255,40,60,' + (0.05 + 0.04 * Math.sin(gtime * 5)) + ')';
        c.fillRect(-20, -20, W + 40, H + 40);
      }
    }

    function edgeActive(e) {
      var f = N(e.from);
      if (f.type !== 'junction') return true;
      return f.out[f.state] === e.id;
    }
    function strokePts(c, arr) {
      c.beginPath();
      for (var i = 0; i < arr.length; i += 2) { if (i === 0) c.moveTo(arr[i], arr[i + 1]); else c.lineTo(arr[i], arr[i + 1]); }
      c.stroke();
    }
    function drawRails(c) {
      var pl = pal();
      var pass, i, e, k;
      for (pass = 0; pass < 2; pass++) {
        for (i = 0; i < L.edges.length; i++) {
          e = L.edges[i];
          var act = edgeActive(e);
          if ((pass === 0) === act) continue; // 비활성 먼저, 활성 나중
          // 글로우
          c.strokeStyle = act ? rgba(pl.rail, 0.13) : 'rgba(110,110,150,0.06)';
          c.lineWidth = act ? 16 : 12;
          c.lineCap = 'round';
          c.beginPath();
          for (k = 0; k < e.pts.length; k++) { if (k === 0) c.moveTo(e.pts[k].x, e.pts[k].y); else c.lineTo(e.pts[k].x, e.pts[k].y); }
          c.stroke();
          // 침목
          c.strokeStyle = act ? pl.tie : 'rgba(120,120,150,0.14)';
          c.lineWidth = 2;
          c.beginPath();
          for (k = 0; k < e.ties.length; k += 3) {
            var tx = e.ties[k], ty = e.ties[k + 1], ta = e.ties[k + 2];
            var nx = -Math.sin(ta) * 7, ny = Math.cos(ta) * 7;
            c.moveTo(tx + nx, ty + ny); c.lineTo(tx - nx, ty - ny);
          }
          c.stroke();
          // 레일
          c.strokeStyle = act ? pl.rail : 'rgba(140,140,180,0.32)';
          c.lineWidth = act ? 1.8 : 1.3;
          strokePts(c, e.railA);
          strokePts(c, e.railB);
        }
      }
      c.lineCap = 'butt';
      // 합류 신호등
      for (i = 0; i < L.merges.length; i++) {
        var m = L.merges[i];
        var free = edgeStartClear(m.out[0], null);
        c.fillStyle = '#0a0618';
        c.beginPath(); c.arc(m.x, m.y, 7, 0, Math.PI * 2); c.fill();
        c.fillStyle = free ? '#3bff7a' : '#ff3b4a';
        c.globalAlpha = 0.35;
        c.beginPath(); c.arc(m.x, m.y, 11, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
        c.beginPath(); c.arc(m.x, m.y, 4, 0, Math.PI * 2); c.fill();
      }
    }

    function drawStations(c) {
      var goldColor = null, i;
      for (i = 0; i < trains.length; i++) if (trains[i].golden) goldColor = trains[i].color;
      c.textAlign = 'center';
      for (i = 0; i < L.stations.length; i++) {
        var st = L.stations[i];
        var pw = L.stations.length >= 6 ? 54 : 62;
        var glow = 0.25 + 0.2 * Math.sin(gtime * 3 + i) + st.pulse * 0.6;
        c.fillStyle = rgba(st.color, clamp(glow * 0.5, 0, 0.7));
        c.beginPath(); c.arc(st.x, st.y + 10, 30 + st.pulse * 14, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#0a0618';
        rr(c, st.x - pw / 2, st.y - 4, pw, 30, 8); c.fill();
        c.strokeStyle = st.color;
        c.lineWidth = 2.5;
        rr(c, st.x - pw / 2, st.y - 4, pw, 30, 8); c.stroke();
        c.fillStyle = rgba(st.color, 0.85);
        rr(c, st.x - pw / 2 + 5, st.y + 1, pw - 10, 6, 3); c.fill();
        c.font = '900 14px ' + FONT;
        c.fillStyle = st.color;
        c.fillText(st.sym, st.x, st.y + 22);
        c.font = '800 12px ' + FONT;
        c.fillStyle = '#ffffff';
        c.fillText(st.cname, st.x, st.y + 44);
        if (goldColor === st.color) {
          var bob = Math.sin(gtime * 6) * 3;
          c.font = '20px ' + FONT;
          c.fillText('⭐', st.x, st.y - 16 + bob);
        }
      }
    }

    function drawTunnels(c) {
      var pl = pal();
      for (var i = 0; i < L.tunnels.length; i++) {
        var tn = L.tunnels[i];
        var p0 = edgePoint(E(tn.out[0]), 0);
        var warn = null;
        for (var k = 0; k < S.pending.length; k++) if (S.pending[k].tunnel === tn) warn = S.pending[k];
        c.save();
        c.translate(p0.x, p0.y);
        c.rotate(p0.a - Math.PI / 2);
        // 포털 (진행 방향이 +y)
        c.fillStyle = '#05020e';
        rr(c, -24, -30, 48, 36, 10); c.fill();
        c.strokeStyle = pl.b;
        c.lineWidth = 3;
        c.beginPath(); c.arc(0, 2, 20, Math.PI, 0); c.lineTo(20, 6); c.moveTo(-20, 6); c.lineTo(-20, 2); c.stroke();
        c.strokeStyle = rgba(pl.b, 0.3);
        c.lineWidth = 8;
        c.beginPath(); c.arc(0, 2, 22, Math.PI, 0); c.stroke();
        // 출발 예고 램프
        if (warn) {
          var blink = Math.sin(gtime * 22) > 0;
          c.fillStyle = blink ? warn.color : rgba(warn.color, 0.3);
          c.beginPath(); c.arc(0, -8, 8, 0, Math.PI * 2); c.fill();
          c.fillStyle = rgba(warn.color, 0.25);
          c.beginPath(); c.arc(0, -8, 16, 0, Math.PI * 2); c.fill();
          if (warn.type !== 'normal') {
            c.rotate(-(p0.a - Math.PI / 2));
            c.font = '900 11px ' + FONT;
            c.textAlign = 'center';
            c.fillStyle = warn.type === 'golden' ? '#ffd24d' : '#ffffff';
            c.fillText(warn.type === 'express' ? '⚡급행' : (warn.type === 'golden' ? '🌟골든' : '메가'), 0, 34);
          }
        } else {
          c.fillStyle = 'rgba(255,255,255,0.12)';
          c.beginPath(); c.arc(0, -8, 5, 0, Math.PI * 2); c.fill();
        }
        c.restore();
      }
    }

    function drawItems(c) {
      c.textAlign = 'center';
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var info = ITEM_INFO[it.type];
        var p = edgePoint(E(it.edge), it.d);
        if (it.life < 3 && Math.sin(gtime * 20) < 0) continue;
        var bob = Math.sin(gtime * 4 + i) * 3;
        var sc = Math.min(1, it.t * 4);
        c.save();
        c.translate(p.x, p.y - 4 + bob);
        c.scale(sc, sc);
        c.fillStyle = rgba(info.color, 0.25);
        c.beginPath(); c.arc(0, 0, 18, 0, Math.PI * 2); c.fill();
        c.rotate(Math.PI / 4);
        c.fillStyle = '#0a0618';
        c.strokeStyle = info.color;
        c.lineWidth = 2;
        rr(c, -10, -10, 20, 20, 4); c.fill(); c.stroke();
        c.rotate(-Math.PI / 4);
        c.font = '14px ' + FONT;
        c.fillStyle = '#ffffff';
        c.fillText(info.icon, 0, 5);
        c.restore();
      }
    }

    function drawTrails(c) {
      for (var i = 0; i < trains.length; i++) {
        var t = trains[i];
        var tr = t.trail;
        var n = tr.length / 2;
        if (n < 2) continue;
        var col = t.golden ? '#ffd24d' : t.color;
        for (var k = 1; k < n; k++) {
          var f = k / n;
          c.strokeStyle = S.feverT > 0 ? 'hsla(' + Math.round((gtime * 200 + k * 14) % 360) + ',100%,60%,' + (f * 0.5).toFixed(3) + ')' : rgba(col, f * 0.45);
          c.lineWidth = 1 + f * (t.type === 'express' ? 9 : 7);
          c.beginPath();
          c.moveTo(tr[(k - 1) * 2], tr[(k - 1) * 2 + 1]);
          c.lineTo(tr[k * 2], tr[k * 2 + 1]);
          c.stroke();
        }
      }
    }

    function drawTrain(c, t) {
      var col = t.color;
      var body = t.golden ? '#fff1b0' : (t.type === 'mega' ? rgba(col, 0.8) : col);
      for (var k = t.cars; k >= 0; k--) {
        var p = trainPoint(t, k * CAR_GAP);
        if (!p) continue;
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.a);
        if (k === 0) {
          // 기관차
          c.fillStyle = rgba(t.golden ? '#ffd24d' : col, 0.3);
          c.beginPath(); c.arc(0, 0, 17, 0, Math.PI * 2); c.fill();
          c.fillStyle = body;
          c.beginPath();
          c.moveTo(-9, -7); c.lineTo(5, -7); c.lineTo(11, 0); c.lineTo(5, 7); c.lineTo(-9, 7); c.closePath();
          c.fill();
          c.fillStyle = 'rgba(8,10,30,0.85)';
          c.fillRect(-3, -4.5, 6, 9);
          c.fillStyle = '#fffbe0';
          c.beginPath(); c.arc(9, 0, 2, 0, Math.PI * 2); c.fill();
          if (t.golden) {
            c.fillStyle = col;
            c.fillRect(-9, -2, 6, 4);
          }
          if (t.type === 'express') {
            c.fillStyle = '#ffffff';
            c.fillRect(-9, -7, 14, 2);
            c.fillRect(-9, 5, 14, 2);
          }
          if (t.stopped) {
            c.fillStyle = Math.sin(gtime * 12) > 0 ? '#ff3b4a' : '#5a0010';
            c.beginPath(); c.arc(-2, -11, 3, 0, Math.PI * 2); c.fill();
          }
        } else {
          c.fillStyle = rgba(t.golden ? '#ffd24d' : col, 0.18);
          c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.fill();
          c.fillStyle = body;
          rr(c, -7, -6, 14, 12, 3); c.fill();
          c.fillStyle = 'rgba(8,10,30,0.55)';
          c.fillRect(-4, -3, 8, 6);
          if (t.type === 'express') { c.fillStyle = '#ffffff'; c.fillRect(-7, -1, 14, 2); }
        }
        c.restore();
      }
      // 기관차 위 기호
      var hp = trainPoint(t, 0);
      if (hp) {
        c.font = '900 10px ' + FONT;
        c.textAlign = 'center';
        c.fillStyle = '#ffffff';
        c.fillText(colorInfo(col).sym, hp.x, hp.y - 12);
        if (t.golden) {
          for (var s = 0; s < 3; s++) {
            var aa = gtime * 5 + s * 2.1;
            c.fillStyle = '#ffe98a';
            c.fillRect(hp.x + Math.cos(aa) * 14 - 1, hp.y + Math.sin(aa) * 14 - 1, 2.5, 2.5);
          }
        }
      }
    }

    function drawJunctions(c) {
      var pl = pal();
      for (var i = 0; i < L.junctions.length; i++) {
        var j = L.junctions[i];
        var selected = S.kbUsed && S.sel === i && S.state === 'play';
        // 분기별 도달 역 색 점
        for (var k = 0; k < 2; k++) {
          var e = E(j.out[k]);
          var p = edgePoint(e, 36);
          var keys = Object.keys(e.reach);
          var act = j.state === k;
          var nx = -Math.sin(p.a), ny = Math.cos(p.a);
          for (var d = 0; d < keys.length; d++) {
            var o = (d - (keys.length - 1) / 2) * 7;
            c.fillStyle = act ? keys[d] : rgba(keys[d], 0.3);
            c.beginPath(); c.arc(p.x + nx * o, p.y + ny * o, act ? 3.2 : 2.4, 0, Math.PI * 2); c.fill();
          }
        }
        var r = 15 + j.flash * 4;
        c.fillStyle = rgba(pl.b, 0.18 + j.flash * 0.3);
        c.beginPath(); c.arc(j.x, j.y, r + 8, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#0b0420';
        c.beginPath(); c.arc(j.x, j.y, r, 0, Math.PI * 2); c.fill();
        var busy = S.state === 'play' && crossingTrain(j);
        c.strokeStyle = busy ? (Math.sin(gtime * 18) > 0 ? '#ff3b4a' : '#ff9a3b') : (S.autoT > 0 ? '#7dff6b' : pl.b);
        c.lineWidth = busy ? 4 : 3;
        c.stroke();
        // 레버(진행 방향 화살표)
        var la = j.leverA;
        c.strokeStyle = '#ffe14d';
        c.lineWidth = 4;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(j.x - Math.cos(la) * 6, j.y - Math.sin(la) * 6);
        c.lineTo(j.x + Math.cos(la) * 10, j.y + Math.sin(la) * 10);
        c.stroke();
        c.lineCap = 'butt';
        c.fillStyle = '#ffe14d';
        c.beginPath();
        c.moveTo(j.x + Math.cos(la) * 15, j.y + Math.sin(la) * 15);
        c.lineTo(j.x + Math.cos(la + 2.4) * 7 + Math.cos(la) * 8, j.y + Math.sin(la + 2.4) * 7 + Math.sin(la) * 8);
        c.lineTo(j.x + Math.cos(la - 2.4) * 7 + Math.cos(la) * 8, j.y + Math.sin(la - 2.4) * 7 + Math.sin(la) * 8);
        c.closePath();
        c.fill();
        if (selected) {
          c.strokeStyle = '#ffffff';
          c.lineWidth = 2;
          var segs = 8;
          for (var sg = 0; sg < segs; sg++) {
            var a0 = gtime * 2 + sg / segs * Math.PI * 2;
            c.beginPath(); c.arc(j.x, j.y, 25, a0, a0 + Math.PI / segs); c.stroke();
          }
        }
        if (S.kbUsed && i < 9 && S.state === 'play') {
          c.font = '800 10px ' + FONT;
          c.textAlign = 'center';
          c.fillStyle = 'rgba(255,255,255,0.75)';
          c.fillText(String(i + 1), j.x + 20, j.y - 16);
        }
      }
    }

    function drawFx(c) {
      var i;
      for (i = 0; i < rings.length; i++) {
        var r = rings[i];
        var f = 1 - r.t / r.life;
        c.strokeStyle = rgba(r.color, f);
        c.lineWidth = Math.max(0.5, r.w * f);
        c.beginPath(); c.arc(r.x, r.y, r.r, 0, Math.PI * 2); c.stroke();
      }
      for (i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        c.globalAlpha = a;
        c.fillStyle = p.color;
        var s = p.size * (0.4 + a * 0.6);
        c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
      c.globalAlpha = 1;
      c.textAlign = 'center';
      for (i = 0; i < pops.length; i++) {
        var pp = pops[i];
        var pf = pp.t / pp.life;
        c.globalAlpha = 1 - pf * pf;
        var sc = pf < 0.15 ? 0.6 + pf / 0.15 * 0.5 : 1.1 - Math.min(0.1, (pf - 0.15));
        c.font = '900 ' + Math.round(pp.size * sc) + 'px ' + FONT;
        c.fillStyle = 'rgba(0,0,0,0.5)';
        c.fillText(pp.text, pp.x + 1.5, pp.y + 1.5);
        c.fillStyle = pp.color;
        c.fillText(pp.text, pp.x, pp.y);
      }
      c.globalAlpha = 1;
    }

    function drawHint(c) {
      if (S.hintT <= 0 || S.state !== 'play' || !L.junctions.length) return;
      var j = L.junctions[0];
      var a = clamp(S.hintT, 0, 1);
      var bob = Math.sin(gtime * 6) * 6;
      c.globalAlpha = a;
      c.font = '30px ' + FONT;
      c.textAlign = 'center';
      c.fillText('👆', j.x + 18, j.y + 44 + bob);
      c.font = '800 14px ' + FONT;
      c.fillStyle = '#ffffff';
      c.fillText('여기를 탭해 방향 전환!', j.x, j.y + 80 + bob);
      c.strokeStyle = rgba('#ffffff', 0.6 * a);
      c.lineWidth = 2;
      c.beginPath(); c.arc(j.x, j.y, 26 + (gtime * 30) % 16, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 1;
    }

    function drawHUD(c) {
      var pl = pal();
      var g = c.createLinearGradient(0, 0, 0, 78);
      g.addColorStop(0, 'rgba(4,0,14,0.92)');
      g.addColorStop(1, 'rgba(4,0,14,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, W, 78);
      // 점수
      c.textAlign = 'left';
      c.font = '900 26px ' + FONT;
      c.fillStyle = '#ffffff';
      c.fillText(fmt(S.scoreShown), 14, 32);
      c.font = '800 12px ' + FONT;
      c.fillStyle = pl.a;
      c.fillText('BEST ' + fmt(Math.max(bestScore, S.score)), 14, 50);
      // 스테이지 + 진행 바
      c.textAlign = 'center';
      c.font = '900 15px ' + FONT;
      c.fillStyle = L.rush ? '#ff6b7a' : '#ffffff';
      c.fillText((L.rush ? '🚨 RUSH ' : 'STAGE ') + S.stage, W / 2, 24);
      var bw = 130, bx = W / 2 - bw / 2;
      c.fillStyle = 'rgba(255,255,255,0.12)';
      rr(c, bx, 32, bw, 8, 4); c.fill();
      var prog = clamp(S.stageResolved / Math.max(1, S.quota), 0, 1);
      c.fillStyle = pl.a;
      rr(c, bx, 32, Math.max(8, bw * prog), 8, 4); c.fill();
      c.font = '700 11px ' + FONT;
      c.fillStyle = 'rgba(255,255,255,0.7)';
      c.fillText(Math.min(S.stageResolved, S.quota) + ' / ' + S.quota + ' 대', W / 2, 55);
      // 목숨
      c.textAlign = 'right';
      c.font = '18px ' + FONT;
      var hearts = '';
      for (var i = 0; i < MAX_LIVES; i++) if (i < S.lives) hearts += '❤️';
      c.globalAlpha = S.lifeFlash > 0 && Math.sin(gtime * 30) > 0 ? 0.4 : 1;
      c.fillText(hearts || '💔', W - 12, 30);
      c.globalAlpha = 1;
      if (S.shield) { c.font = '16px ' + FONT; c.fillText('🛡️', W - 12, 52); }
      // 콤보 · 배수
      if (S.combo > 0 || S.feverT > 0) {
        c.textAlign = 'left';
        c.font = '900 15px ' + FONT;
        c.fillStyle = S.feverT > 0 ? '#ffb13b' : '#ffe14d';
        c.fillText(S.combo + ' COMBO  x' + totalMult().toFixed(1), 14, 70);
      }
      // 피버 게이지
      var fg = S.feverT > 0 ? S.feverT / FEVER_DUR : (S.combo % FEVER_EVERY) / FEVER_EVERY;
      c.fillStyle = 'rgba(255,255,255,0.1)';
      rr(c, W - 132, 62, 120, 6, 3); c.fill();
      c.fillStyle = S.feverT > 0 ? 'hsl(' + Math.round((gtime * 240) % 360) + ',100%,60%)' : '#ff7a2b';
      rr(c, W - 132, 62, Math.max(6, 120 * clamp(fg, 0, 1)), 6, 3); c.fill();
      c.textAlign = 'right';
      c.font = '800 10px ' + FONT;
      c.fillStyle = 'rgba(255,255,255,0.7)';
      c.fillText(S.feverT > 0 ? '🔥 FEVER' : 'FEVER', W - 12, 82);
      // 효과 아이콘
      var ex = 14, ey = 96;
      var effects = [];
      if (S.slowT > 0) effects.push(['slow', S.slowT]);
      if (S.autoT > 0) effects.push(['auto', S.autoT]);
      for (var k = 0; k < effects.length; k++) {
        var inf = ITEM_INFO[effects[k][0]];
        c.fillStyle = 'rgba(10,4,28,0.8)';
        rr(c, ex, ey - 16, 76, 24, 12); c.fill();
        c.strokeStyle = inf.color; c.lineWidth = 1.5;
        rr(c, ex, ey - 16, 76, 24, 12); c.stroke();
        c.textAlign = 'left';
        c.font = '13px ' + FONT;
        c.fillStyle = '#ffffff';
        c.fillText(inf.icon + ' ' + effects[k][1].toFixed(1) + 's', ex + 8, ey + 1);
        ex += 84;
      }
    }

    function drawFeverBorder(c) {
      if (S.feverT <= 0 && !(L && L.rush && S.state === 'play')) return;
      var a = S.feverT > 0 ? 0.55 + 0.35 * Math.sin(gtime * 8) : 0.25 + 0.2 * Math.sin(gtime * 4);
      var col = S.feverT > 0 ? 'hsla(' + Math.round((gtime * 160) % 360) + ',100%,60%,' : 'rgba(255,40,60,';
      for (var i = 0; i < 3; i++) {
        c.strokeStyle = col + (a / (i + 1)).toFixed(3) + ')';
        c.lineWidth = 6 + i * 8;
        c.strokeRect(0, 0, W, H);
      }
    }

    function drawBanners(c) {
      for (var i = 0; i < banners.length; i++) {
        var b = banners[i];
        var f = b.t / b.life;
        var inA = Math.min(1, b.t / 0.2);
        var outA = f > 0.8 ? 1 - (f - 0.8) / 0.2 : 1;
        var a = clamp(Math.min(inA, outA), 0, 1);
        var y = 330 + i * 86;
        var sc = 0.8 + 0.2 * inA;
        c.save();
        c.globalAlpha = a;
        c.translate(W / 2, y);
        c.scale(sc, sc);
        c.fillStyle = 'rgba(5,1,18,0.6)';
        rr(c, -200, -40, 400, 74, 16); c.fill();
        c.strokeStyle = b.color; c.lineWidth = 2;
        rr(c, -200, -40, 400, 74, 16); c.stroke();
        c.textAlign = 'center';
        c.font = '900 30px ' + FONT;
        c.fillStyle = b.color;
        c.fillText(b.text, 0, 0);
        c.font = '700 14px ' + FONT;
        c.fillStyle = '#ffffff';
        c.fillText(b.sub, 0, 24);
        c.restore();
      }
    }

    function render() {
      if (!ctx) return;
      var c = ctx;
      c.setTransform(viewScale, 0, 0, viewScale, 0, 0);
      cam.x = Math.sin(gtime * 0.35) * 3;
      cam.y = Math.cos(gtime * 0.27) * 2;
      c.save();
      var sx = 0, sy = 0;
      if (S.shake > 0.05 && !paused) { sx = rand(-S.shake, S.shake); sy = rand(-S.shake, S.shake); }
      c.translate(sx, sy);
      drawBackground(c);
      c.translate(-cam.x * 0.2, -cam.y * 0.2);
      drawRails(c);
      drawItems(c);
      drawStations(c);
      drawTrails(c);
      for (var i = 0; i < trains.length; i++) drawTrain(c, trains[i]);
      drawTunnels(c);
      drawJunctions(c);
      drawFx(c);
      drawHint(c);
      c.restore();
      if (S.slowT > 0) {
        c.fillStyle = 'rgba(80,180,255,' + (0.06 + 0.03 * Math.sin(gtime * 4)).toFixed(3) + ')';
        c.fillRect(0, 0, W, H);
      }
      drawFeverBorder(c);
      if (S.state !== 'ready') drawHUD(c);
      drawBanners(c);
      if (S.flash > 0) {
        c.globalAlpha = S.flash;
        c.fillStyle = S.flashColor;
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
      }
      if (S.fade > 0) {
        c.globalAlpha = S.fade;
        c.fillStyle = '#05010f';
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
      }
      if (paused) {
        c.fillStyle = 'rgba(5,1,15,0.6)';
        c.fillRect(0, 0, W, H);
        c.textAlign = 'center';
        c.font = '900 34px ' + FONT;
        c.fillStyle = '#ffffff';
        c.fillText('⏸ 일시정지', W / 2, H / 2);
      }
    }

    /* ───── 루프 ───── */
    var rafFn = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;
    var cafFn = window.cancelAnimationFrame ? window.cancelAnimationFrame.bind(window) : null;
    function frame(ts) {
      raf = 0;
      if (destroyed) return;
      schedule();
      if (typeof ts !== 'number') ts = Date.now();
      var dt = lastTs ? (ts - lastTs) / 1000 : 1 / 60;
      lastTs = ts;
      if (!(dt > 0)) dt = 1 / 60;
      if (dt > 0.05) dt = 0.05;
      checkResize();
      if (!paused) update(dt);
      render();
    }
    var fallbackTimer = 0;
    function schedule() {
      if (destroyed) return;
      if (rafFn) raf = rafFn(frame);
      else fallbackTimer = setTimeout(function () { fallbackTimer = 0; frame(Date.now()); }, 16);
    }

    /* ───── 입력 ───── */
    function typingTarget() {
      var ae = doc.activeElement;
      if (!ae) return false;
      var tag = (ae.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable === true;
    }
    function toVirtual(e) {
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
      if (!rect || !rect.width || !rect.height) return null;
      return {
        x: (e.clientX - rect.left) / rect.width * W + cam.x * 0.2,
        y: (e.clientY - rect.top) / rect.height * H + cam.y * 0.2
      };
    }
    function junctionAt(x, y) {
      var best = null, bd = HIT_R;
      for (var i = 0; i < L.junctions.length; i++) {
        var j = L.junctions[i];
        var d = dist(x, y, j.x, j.y);
        if (d < bd) { bd = d; best = j; }
      }
      return best;
    }
    function onPointerDown(e) {
      if (paused || destroyed) return;
      if (S.state !== 'play' || S.clearT > 0) return;
      if (e.button != null && e.button > 0) return;
      if (e.cancelable && e.preventDefault) e.preventDefault();
      var v = toVirtual(e);
      if (!v) return;
      var j = junctionAt(v.x, v.y);
      if (j) toggleJunction(j, true);
      else ring(v.x, v.y, '#9fe9ff', 22, 0.25, 2);
    }
    function keyName(e) { return e.code || e.key || ''; }
    function selectJunction(step) {
      var n = L.junctions.length;
      if (!n) return;
      if (!S.kbUsed) { S.kbUsed = true; S.sel = clamp(S.sel, 0, n - 1); return; }
      S.sel = ((S.sel + step) % n + n) % n;
    }
    function onKeyDown(e) {
      if (destroyed || typingTarget()) return;
      var k = keyName(e);
      var key = e.key || '';
      var isEnter = k === 'Enter' || key === 'Enter' || k === 'NumpadEnter';
      var isSpace = k === 'Space' || key === ' ' || key === 'Spacebar';
      if ((isEnter || isSpace) && !paused) {
        if (S.state === 'ready' && !startCard.hidden) { e.preventDefault(); startRun(); return; }
        if (S.state === 'over' && !resultCard.hidden) { e.preventDefault(); startRun(); return; }
      }
      if (paused || S.state !== 'play') return;
      var handled = true;
      if (k === 'Tab' || key === 'Tab') selectJunction(e.shiftKey ? -1 : 1);
      else if (k === 'ArrowRight' || k === 'ArrowDown' || key === 'ArrowRight' || key === 'ArrowDown') selectJunction(1);
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || key === 'ArrowLeft' || key === 'ArrowUp') selectJunction(-1);
      else if (isSpace || isEnter) {
        if (S.clearT <= 0 && !e.repeat) {
          S.kbUsed = true;
          toggleJunction(L.junctions[clamp(S.sel, 0, L.junctions.length - 1)], true);
        }
      } else if (/^[1-9]$/.test(key)) {
        var idx = parseInt(key, 10) - 1;
        S.kbUsed = true;
        if (idx < L.junctions.length && S.clearT <= 0) toggleJunction(L.junctions[idx], true);
      } else handled = false;
      if (handled && e.preventDefault) e.preventDefault();
    }
    function onContext(e) { if (e.preventDefault) e.preventDefault(); }
    function onCardClick(e) {
      var t = e.target;
      while (t && t !== wrap && !(t.getAttribute && t.getAttribute('data-act'))) t = t.parentNode;
      if (!t || t === wrap || !t.getAttribute) return;
      var act = t.getAttribute('data-act');
      if ((act === 'start' || act === 'retry') && !paused) startRun();
    }
    function onResize() { lastRW = -1; checkResize(); }

    on(canvas, 'pointerdown', onPointerDown);
    on(canvas, 'contextmenu', onContext);
    on(window, 'keydown', onKeyDown);
    on(window, 'resize', onResize);
    on(startCard, 'click', onCardClick);
    on(resultCard, 'click', onCardClick);

    function onPause(p) {
      paused = !!p;
      lastTs = 0;
    }
    if (typeof api.setPauseHandler === 'function') {
      try { api.setPauseHandler(onPause); } catch (e1) { /* 무시 */ }
    }

    /* 시작: 데모 운행 + 시작 카드 */
    resetRun(true);
    S.fade = 0;
    checkResize();
    render();
    schedule();

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (raf && cafFn) cafFn(raf);
      raf = 0;
      if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = 0; }
      for (var j = 0; j < listeners.length; j++) {
        var l = listeners[j];
        try { l[0].removeEventListener(l[1], l[2], l[3]); } catch (e) { /* 무시 */ }
      }
      listeners.length = 0;
      if (typeof api.setPauseHandler === 'function') {
        try { api.setPauseHandler(null); } catch (e2) { /* 무시 */ }
      }
      if (style.parentNode) style.parentNode.removeChild(style);
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      trains = []; items = []; parts = []; rings = []; pops = []; banners = [];
    }

    return { destroy: destroy };
  }

  /* ───────────────────────── 등록 ───────────────────────── */
  var def = {
    id: ID,
    title: '네온 선로 스위치',
    icon: '🚂',
    genre: 'puzzle',
    badge: '철도 퍼즐',
    isNew: false,
    accent: '#00f0ff',
    desc: '분기점을 탭해 네온 열차를 같은 색 역으로! 급행·골든 열차와 러시아워를 콤보와 FEVER로 돌파하라.',
    keywords: '네온 선로 스위치 철도 라우팅 퍼즐 기차 열차 분기점 역 퍼즐 train railway switch',
    best: function (v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  };
  if (window.GameLand && typeof window.GameLand.register === 'function') {
    window.GameLand.register(def);
  }
})();
