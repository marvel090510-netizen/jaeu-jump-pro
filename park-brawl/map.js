/* 파크 브롤 ⚡ — map.js
 * 공원 아레나 맵 데이터 · 충돌 · BFS 길찾기 · 배경(오프스크린) · 크리스탈 광산 · 부쉬/상자/보석 그리기
 */
(function () {
  'use strict';

  var TILE = 64, COLS = 24, ROWS = 14;
  var W = COLS * TILE, H = ROWS * TILE; // 1536 x 896
  var SURROUND = 300;
  var BG_SCALE = 1.15;

  var RAW = [
    '########################',
    '#B.....C........C.....B#',
    '#..##..#..BBBB..#..##..#',
    '#..##..B........B..##..#',
    '#......C...BB...C......#',
    '#.B.B..#........#..B.B.#',
    '#......#...MM...#......#',
    '#......#...MM...#......#',
    '#.B.B..#........#..B.B.#',
    '#......C...BB...C......#',
    '#..##..B........B..##..#',
    '#..##..#..BBBB..#..##..#',
    '#B.....C........C.....B#',
    '########################'
  ];

  // 0 바닥, 1 벽, 2 상자(파괴 가능), 3 부쉬, 4 광산
  var FLOOR = 0, WALL = 1, CRATE = 2, BUSH = 3, MINE = 4;
  var grid = new Uint8Array(COLS * ROWS);
  var crateTiles = [], bushList = [], wallTiles = [], mineTiles = [];
  var mineCx = 0, mineCy = 0;

  (function parse() {
    for (var y = 0; y < ROWS; y++) {
      var row = RAW[y];
      for (var x = 0; x < COLS; x++) {
        var ch = row[x], t = FLOOR;
        if (ch === '#') t = WALL; else if (ch === 'C') t = CRATE; else if (ch === 'B') t = BUSH; else if (ch === 'M') t = MINE;
        grid[y * COLS + x] = t;
        if (t === WALL) wallTiles.push([x, y]);
        else if (t === CRATE) crateTiles.push([x, y]);
        else if (t === BUSH) bushList.push({ tx: x, ty: y, x: x * TILE + TILE / 2, y: y * TILE + TILE / 2, seed: (x * 73 + y * 131) % 1000 });
        else if (t === MINE) { mineTiles.push([x, y]); mineCx += x * TILE + TILE / 2; mineCy += y * TILE + TILE / 2; }
      }
    }
    mineCx /= mineTiles.length; mineCy /= mineTiles.length; // (768, 448)
  })();

  function inBounds(tx, ty) { return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS; }
  function rawTile(tx, ty) { return inBounds(tx, ty) ? grid[ty * COLS + tx] : WALL; }
  function setTile(tx, ty, v) { if (inBounds(tx, ty)) grid[ty * COLS + tx] = v; }

  // 이동을 막는 타일: 벽·상자·광산
  function blocksMove(tx, ty) { var t = rawTile(tx, ty); return t === WALL || t === CRATE || t === MINE; }
  // 탄을 막는 타일: 벽·상자 (광산은 탄이 통과)
  function blocksShot(tx, ty) { var t = rawTile(tx, ty); return t === WALL || t === CRATE; }
  function blocksShotAt(x, y) { return blocksShot(Math.floor(x / TILE), Math.floor(y / TILE)); }
  function blocksMoveAt(x, y) { return blocksMove(Math.floor(x / TILE), Math.floor(y / TILE)); }
  function tileTypeAt(x, y) { return rawTile(Math.floor(x / TILE), Math.floor(y / TILE)); }
  function isBushAt(x, y) { return tileTypeAt(x, y) === BUSH; }

  // 원 충돌 보정
  function collideCircle(x, y, r) {
    for (var it = 0; it < 2; it++) {
      var x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
      var y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
      for (var ty = y0; ty <= y1; ty++) {
        for (var tx = x0; tx <= x1; tx++) {
          if (!blocksMove(tx, ty)) continue;
          var rx = tx * TILE, ry = ty * TILE;
          var cx = Math.max(rx, Math.min(x, rx + TILE)), cy = Math.max(ry, Math.min(y, ry + TILE));
          var dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
          if (d2 < r * r) {
            if (d2 > 0.0001) {
              var d = Math.sqrt(d2), push = r - d;
              x += (dx / d) * push; y += (dy / d) * push;
            } else {
              var l = x - rx, rg = rx + TILE - x, tp = y - ry, bt = ry + TILE - y;
              var m = Math.min(l, rg, tp, bt);
              if (m === l) x = rx - r; else if (m === rg) x = rx + TILE + r; else if (m === tp) y = ry - r; else y = ry + TILE + r;
            }
          }
        }
      }
    }
    x = Math.max(8 + r, Math.min(W - 8 - r, x));
    y = Math.max(8 + r, Math.min(H - 8 - r, y));
    return [x, y];
  }

  // 시야(직선) 검사 — 벽·상자만 차단
  function losClear(x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return true;
    var steps = Math.ceil(dist / 16);
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      if (blocksShotAt(x1 + dx * t, y1 + dy * t)) return false;
    }
    return true;
  }

  // BFS 거리장 (이동 가능 타일 기준)
  var bfsQueue = new Int16Array(COLS * ROWS);
  function bfsField(gx, gy) {
    var N = COLS * ROWS, dist = new Int16Array(N);
    for (var i = 0; i < N; i++) dist[i] = 9999;
    gx = Math.max(0, Math.min(COLS - 1, gx | 0)); gy = Math.max(0, Math.min(ROWS - 1, gy | 0));
    if (blocksMove(gx, gy)) {
      // 가장 가까운 통행 가능 타일로 대체
      var best = -1, bd = 999;
      for (var ty = Math.max(0, gy - 2); ty <= Math.min(ROWS - 1, gy + 2); ty++)
        for (var tx = Math.max(0, gx - 2); tx <= Math.min(COLS - 1, gx + 2); tx++) {
          if (!blocksMove(tx, ty)) { var dd = Math.abs(tx - gx) + Math.abs(ty - gy); if (dd < bd) { bd = dd; best = ty * COLS + tx; } }
        }
      if (best < 0) return dist;
      gx = best % COLS; gy = (best / COLS) | 0;
    }
    var head = 0, tail = 0;
    var start = gy * COLS + gx;
    dist[start] = 0; bfsQueue[tail++] = start;
    while (head < tail) {
      var cur = bfsQueue[head++], cx = cur % COLS, cy = (cur / COLS) | 0, nd = dist[cur] + 1;
      if (cx > 0) { var n = cur - 1; if (dist[n] > nd && !blocksMove(cx - 1, cy)) { dist[n] = nd; bfsQueue[tail++] = n; } }
      if (cx < COLS - 1) { var n2 = cur + 1; if (dist[n2] > nd && !blocksMove(cx + 1, cy)) { dist[n2] = nd; bfsQueue[tail++] = n2; } }
      if (cy > 0) { var n3 = cur - COLS; if (dist[n3] > nd && !blocksMove(cx, cy - 1)) { dist[n3] = nd; bfsQueue[tail++] = n3; } }
      if (cy < ROWS - 1) { var n4 = cur + COLS; if (dist[n4] > nd && !blocksMove(cx, cy + 1)) { dist[n4] = nd; bfsQueue[tail++] = n4; } }
    }
    return dist;
  }

  // 다음 이동 방향 (BFS 거리장 따라가기) : 현재 위치에서 가장 거리 낮은 이웃 타일 중심 방향
  function pathDir(field, x, y) {
    var tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (blocksMove(tx, ty)) return null;
    var cur = field[ty * COLS + tx], best = cur, bx = tx, by = ty;
    for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      var nx = tx + ox, ny = ty + oy;
      if (!inBounds(nx, ny) || blocksMove(nx, ny)) continue;
      if (ox && oy && (blocksMove(tx + ox, ty) || blocksMove(tx, ty + oy))) continue; // 코너 컷 금지
      var d = field[ny * COLS + nx];
      if (d < best) { best = d; bx = nx; by = ny; }
    }
    if (bx === tx && by === ty) return null;
    var px = bx * TILE + TILE / 2, py = by * TILE + TILE / 2;
    var dx = px - x, dy = py - y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    return [dx / len, dy / len];
  }

  // ---------- 스폰 · 젬 위치 ----------
  function tc(cx, cy) { return [cx * TILE, cy * TILE]; }
  var blueSpawns = [tc(2.0, 6.5), tc(3.6, 7.1), tc(2.0, 7.7)];
  var redSpawns = [tc(22.0, 7.5), tc(20.4, 6.9), tc(22.0, 6.3)];
  var showdownSpawns = [tc(2.5, 1.5), tc(12.0, 1.5), tc(21.5, 1.5), tc(1.5, 4.5), tc(22.5, 4.5), tc(1.5, 9.5), tc(22.5, 9.5), tc(2.5, 12.5), tc(12.0, 12.5), tc(21.5, 12.5)];
  var gemSpots = [];
  (function () {
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4 + Math.PI / 8;
      var gx = mineCx + Math.cos(a) * 150, gy = mineCy + Math.sin(a) * 150;
      if (blocksMoveAt(gx, gy)) { gx = mineCx + Math.cos(a + 0.4) * 140; gy = mineCy + Math.sin(a + 0.4) * 140; }
      gemSpots.push([gx, gy]);
    }
  })();

  // ---------- PRNG ----------
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // ---------- 배경 프리렌더 ----------
  var bgCanvas = null;
  function fi(g, fill, lw) { g.fillStyle = fill; g.fill(); if (lw) { g.strokeStyle = '#1E2430'; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); } }
  function rr(g, x, y, w, h, r) {
    var rad = Math.min(r || 0, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + rad, y); g.lineTo(x + w - rad, y); g.quadraticCurveTo(x + w, y, x + w, y + rad);
    g.lineTo(x + w, y + h - rad); g.quadraticCurveTo(x + w, y + h, x + w - rad, y + h); g.lineTo(x + rad, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rad); g.lineTo(x, y + rad); g.quadraticCurveTo(x, y, x + rad, y); g.closePath();
  }
  function el(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); }
  function ci(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); }

  function drawTree(g, x, y, s, seed) {
    var r = rng(seed);
    // 그림자
    el(g, x + 10 * s, y + 8 * s, 46 * s, 16 * s); g.fillStyle = 'rgba(18,52,20,.25)'; g.fill();
    // 줄기
    rr(g, x - 9 * s, y - 42 * s, 18 * s, 48 * s, 6 * s); fi(g, '#8a5a36', 4 * s);
    rr(g, x - 4 * s, y - 38 * s, 5 * s, 34 * s, 2.5 * s); g.fillStyle = 'rgba(255,255,255,.16)'; g.fill();
    // 잎 덩어리
    var blobs = [[-30, -64, 27], [28, -66, 28], [0, -94, 33], [-4, -56, 25], [22, -46, 20], [-24, -44, 19]];
    for (var i = 0; i < blobs.length; i++) { el(g, x + blobs[i][0] * s, y + blobs[i][1] * s, blobs[i][2] * s, blobs[i][2] * s * 0.9); fi(g, '#3f8f3e', 5 * s); }
    for (var j = 0; j < blobs.length; j++) {
      var b = blobs[j];
      el(g, x + (b[0] - 3) * s, y + (b[1] - 4) * s, b[2] * 0.78 * s, b[2] * 0.7 * s); g.fillStyle = '#57aa48'; g.fill();
      el(g, x + (b[0] - 7) * s, y + (b[1] - 9) * s, b[2] * 0.44 * s, b[2] * 0.36 * s); g.fillStyle = '#78c95c'; g.fill();
    }
    // 작은 잎 포인트
    for (var k = 0; k < 7; k++) {
      var a = r() * Math.PI * 2, d = r() * 34 * s;
      el(g, x + Math.cos(a) * d, y - 66 * s + Math.sin(a) * d * 0.6, 6 * s, 3.4 * s, r() * 3); g.fillStyle = k % 2 ? '#8bdb6a' : '#2f7c36'; g.fill();
    }
  }
  function drawBench(g, x, y, s, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
    el(g, 4, 14, 58, 12); g.fillStyle = 'rgba(18,52,20,.22)'; g.fill();
    rr(g, -40, -4, 8, 18, 3); fi(g, '#4a4f5c', 3);
    rr(g, 32, -4, 8, 18, 3); fi(g, '#4a4f5c', 3);
    rr(g, -46, -6, 92, 11, 4); fi(g, '#c98548', 3.4);
    rr(g, -46, -22, 92, 9, 4); fi(g, '#d89455', 3.4);
    rr(g, -46, -34, 92, 9, 4); fi(g, '#e0a061', 3.4);
    g.strokeStyle = 'rgba(70,40,20,.35)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-40, -12); g.lineTo(40, -12); g.moveTo(-40, -26); g.lineTo(40, -26); g.stroke();
    g.restore();
  }
  function drawLamp(g, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s);
    el(g, 4, 8, 18, 7); g.fillStyle = 'rgba(18,52,20,.24)'; g.fill();
    // 빛 번짐
    var gr = g.createRadialGradient(0, -64, 2, 0, -64, 52);
    gr.addColorStop(0, 'rgba(255,236,150,.55)'); gr.addColorStop(1, 'rgba(255,236,150,0)');
    ci(g, 0, -64, 52); g.fillStyle = gr; g.fill();
    rr(g, -4, -58, 8, 62, 3); fi(g, '#3a4152', 3);
    rr(g, -10, -4, 20, 6, 3); fi(g, '#2c3242', 3);
    ci(g, 0, -64, 10); fi(g, '#ffe98a', 3);
    ci(g, -3, -67, 3); g.fillStyle = 'rgba(255,255,255,.8)'; g.fill();
    g.restore();
  }
  function drawFlower(g, x, y, c, s) {
    g.fillStyle = '#3f8f3e';
    for (var i = 0; i < 4; i++) { ci(g, x + (i - 1.5) * 2.2 * s, y - 3 * s, 1.8 * s); g.fill(); }
    for (var k = 0; k < 5; k++) { var a = k * Math.PI * 0.4; ci(g, x + Math.cos(a) * 3.4 * s, y + Math.sin(a) * 3.4 * s, 2.6 * s); g.fillStyle = c; g.fill(); }
    ci(g, x, y, 2.2 * s); g.fillStyle = '#ffe14a'; g.fill();
  }
  function drawBushDecor(g, x, y, s, seed) {
    var r = rng(seed);
    var blobs = [[-18, 0, 18], [16, 2, 17], [0, -14, 20], [0, 4, 17]];
    for (var i = 0; i < blobs.length; i++) { el(g, x + blobs[i][0] * s, y + blobs[i][1] * s, blobs[i][2] * s, blobs[i][2] * s * 0.82); fi(g, '#45973f', 4 * s); }
    el(g, x - 3 * s, y - 12 * s, 15 * s, 10 * s); g.fillStyle = '#63b753'; g.fill();
    el(g, x - 8 * s, y - 15 * s, 8 * s, 5 * s); g.fillStyle = '#86d569'; g.fill();
  }
  function drawWallBlock(g, tx, ty) {
    var x = tx * TILE, y = ty * TILE;
    // 바닥 그림자
    g.fillStyle = 'rgba(30,25,20,.18)';
    rr(g, x + 4, y + 6, 60, 56, 8); g.fill();
    // 옆면(앞면)
    rr(g, x + 3, y + 42, 58, 20, 5); fi(g, '#b85a36', 3.6);
    // 윗면
    rr(g, x + 1, y + 2, 62, 46, 7); fi(g, '#ea9a68', 3.8);
    // 벽돌 줄눈
    g.strokeStyle = 'rgba(150,72,40,.55)'; g.lineWidth = 2.2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x + 7, y + 18); g.lineTo(x + 57, y + 18); g.moveTo(x + 7, y + 34); g.lineTo(x + 57, y + 34); g.stroke();
    g.beginPath(); g.moveTo(x + 26, y + 8); g.lineTo(x + 26, y + 18); g.moveTo(x + 44, y + 18); g.lineTo(x + 44, y + 34); g.moveTo(x + 20, y + 34); g.lineTo(x + 20, y + 44); g.stroke();
    // 하이라이트
    g.beginPath(); g.moveTo(x + 8, y + 7); g.lineTo(x + 50, y + 7); g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 3; g.stroke();
    // 옆면 벽돌 세로줄
    g.strokeStyle = 'rgba(110,48,26,.55)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x + 22, y + 46); g.lineTo(x + 22, y + 60); g.moveTo(x + 42, y + 46); g.lineTo(x + 42, y + 60); g.stroke();
  }

  function buildBackground() {
    var c = document.createElement('canvas');
    c.width = Math.round((W + SURROUND * 2) * BG_SCALE);
    c.height = Math.round((H + SURROUND * 2) * BG_SCALE);
    var g = c.getContext('2d');
    g.scale(BG_SCALE, BG_SCALE);
    g.translate(SURROUND, SURROUND); // 이제 좌표 0,0 = 아레나 좌상단
    var r = rng(20261225);

    // 1) 잔디 바탕
    g.fillStyle = '#84c65c';
    g.fillRect(-SURROUND, -SURROUND, W + SURROUND * 2, H + SURROUND * 2);
    // 잔디 줄무늬
    for (var sy = -SURROUND; sy < H + SURROUND; sy += 96) {
      g.fillStyle = (Math.floor((sy + SURROUND) / 96) % 2) ? 'rgba(255,255,255,.055)' : 'rgba(0,60,0,.045)';
      g.fillRect(-SURROUND, sy, W + SURROUND * 2, 96);
    }
    // 잔디 결 점묘
    for (var i = 0; i < 900; i++) {
      var gx = -SURROUND + r() * (W + SURROUND * 2), gy = -SURROUND + r() * (H + SURROUND * 2);
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(30,90,30,.12)';
      g.beginPath(); g.ellipse(gx, gy, 2.2 + r() * 2, 1 + r() * 1.4, r() * 3, 0, Math.PI * 2); g.fill();
    }

    // 2) 아레나 둘레 산책로 (모래색 링)
    g.strokeStyle = '#1E2430'; g.lineWidth = 56 + 7;
    rr(g, -64, -64, W + 128, H + 128, 54); g.stroke();
    g.strokeStyle = '#e8d2a6'; g.lineWidth = 56;
    rr(g, -64, -64, W + 128, H + 128, 54); g.stroke();
    // 산책로 자갈 점
    for (var k = 0; k < 260; k++) {
      var side = Math.floor(r() * 4), px, py;
      if (side === 0) { px = -64 + r() * (W + 128); py = -64 - 28 + r() * 56; }
      else if (side === 1) { px = -64 + r() * (W + 128); py = H + 64 - 28 + r() * 56; }
      else if (side === 2) { px = -64 - 28 + r() * 56; py = r() * H; }
      else { px = W + 64 - 28 + r() * 56; py = r() * H; }
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(150,110,60,.28)';
      g.beginPath(); g.arc(px, py, 1.5 + r() * 2.4, 0, Math.PI * 2); g.fill();
    }

    // 3) 나무 · 벤치 · 가로등 · 꽃 (아레나 바깥)
    var trees = [
      [60, -176, 1.0, 11], [420, -196, 1.15, 22], [780, -172, 0.95, 33], [1130, -196, 1.1, 44], [1480, -170, 1.0, 55],
      [66, H + 176, 1.05, 66], [430, H + 192, 1.12, 77], [800, H + 170, 0.95, 88], [1140, H + 196, 1.1, 99], [1470, H + 174, 1.02, 111],
      [-170, 170, 1.02, 121], [-196, 500, 1.15, 132], [-164, 800, 0.95, 143],
      [W + 170, 170, 1.02, 154], [W + 196, 470, 1.12, 165], [W + 162, 790, 0.98, 176]
    ];
    // 가로등
    drawLamp(g, -118, -26, 1.0); drawLamp(g, W + 118, -26, 1.0); drawLamp(g, -118, H + 26, 1.0); drawLamp(g, W + 118, H + 26, 1.0);
    // 벤치
    drawBench(g, 250, -108, 0.95, 0); drawBench(g, 960, -108, 0.95, 0);
    drawBench(g, 250, H + 108, 0.95, Math.PI); drawBench(g, 960, H + 108, 0.95, Math.PI);
    drawBench(g, -108, 300, 0.9, Math.PI / 2); drawBench(g, W + 108, 610, 0.9, -Math.PI / 2);
    // 나무
    for (var ti = 0; ti < trees.length; ti++) drawTree(g, trees[ti][0], trees[ti][1], trees[ti][2], trees[ti][3]);
    // 꽃
    var fcols = ['#ff6b8b', '#ffd23a', '#ffffff', '#c79bff', '#ff9a5c'];
    for (var fi2 = 0; fi2 < 46; fi2++) {
      var fx = -SURROUND + 40 + r() * (W + SURROUND * 2 - 80), fy = -SURROUND + 40 + r() * (H + SURROUND * 2 - 80);
      // 아레나/산책로 안쪽은 건너뜀
      if (fx > -110 && fx < W + 110 && fy > -110 && fy < H + 110) continue;
      drawFlower(g, fx, fy, fcols[Math.floor(r() * fcols.length)], 0.9 + r() * 0.6);
    }
    // 장식 잔디 덤블
    var db = [[150, -130, 1], [630, -128, 0.9], [1270, -130, 1.05], [180, H + 130, 1], [880, H + 132, 1.05], [1350, H + 128, 0.9], [-134, 620, 0.95], [W + 134, 340, 1], [-130, -120, 1.1], [W + 130, -120, 1.1], [-130, H + 120, 1.1], [W + 130, H + 120, 1.1]];
    for (var di = 0; di < db.length; di++) drawBushDecor(g, db[di][0], db[di][1], db[di][2], 300 + di * 17);

    // 4) 아레나 커브(테두리) + 바닥
    g.fillStyle = 'rgba(20,40,20,.28)';
    rr(g, -28, -22, W + 56, H + 60, 22); g.fill();
    rr(g, -24, -24, W + 48, H + 48, 20); fi(g, '#d6c29a', 6);
    rr(g, -10, -10, W + 20, H + 20, 10); fi(g, '#bfa87d', 4);
    // 바닥 타일
    g.fillStyle = '#e9d7b1';
    g.fillRect(0, 0, W, H);
    var hash = function (x, y) { return (x * 73856093 ^ y * 19349663) >>> 0; };
    for (var ty = 0; ty < ROWS; ty++) {
      for (var tx = 0; tx < COLS; tx++) {
        var hsh = hash(tx, ty) % 4;
        g.fillStyle = ['#ead8b3', '#e5d2aa', '#eeddb9', '#e2cfa5'][hsh];
        g.fillRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2);
        if (hsh === 2) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(tx * TILE + 6, ty * TILE + 6, TILE - 12, 6); }
      }
    }
    // 줄눈
    g.strokeStyle = 'rgba(130,100,62,.30)'; g.lineWidth = 2;
    g.beginPath();
    for (var vx = 0; vx <= COLS; vx++) { g.moveTo(vx * TILE, 0); g.lineTo(vx * TILE, H); }
    for (var hy = 0; hy <= ROWS; hy++) { g.moveTo(0, hy * TILE); g.lineTo(W, hy * TILE); }
    g.stroke();
    // 돌 점 · 균열 디테일
    for (var d = 0; d < 260; d++) {
      var dx = r() * W, dy = r() * H;
      if (blocksMove(Math.floor(dx / TILE), Math.floor(dy / TILE))) continue;
      g.fillStyle = r() > 0.45 ? 'rgba(255,255,255,.30)' : 'rgba(120,95,60,.22)';
      g.beginPath(); g.ellipse(dx, dy, 1.4 + r() * 2.6, 1 + r() * 1.8, r() * 3, 0, Math.PI * 2); g.fill();
    }
    for (var cr = 0; cr < 14; cr++) {
      var cx0 = r() * W, cy0 = r() * H;
      if (blocksMove(Math.floor(cx0 / TILE), Math.floor(cy0 / TILE))) continue;
      g.strokeStyle = 'rgba(110,85,52,.35)'; g.lineWidth = 1.8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx0, cy0);
      var cxp = cx0, cyp = cy0;
      for (var seg = 0; seg < 3; seg++) { cxp += (r() - 0.5) * 26; cyp += (r() - 0.5) * 20; g.lineTo(cxp, cyp); }
      g.stroke();
    }

    // 5) 중앙 크리스탈 광장
    var pcx = mineCx, pcy = mineCy;
    g.fillStyle = '#d9c294'; ci(g, pcx, pcy, 252); g.fill();
    g.strokeStyle = 'rgba(110,80,45,.35)'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#d1b886'; ci(g, pcx, pcy, 200); g.fill();
    g.strokeStyle = 'rgba(110,80,45,.30)'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#dcc79a'; ci(g, pcx, pcy, 160); g.fill();
    g.strokeStyle = 'rgba(110,80,45,.28)'; g.lineWidth = 3; g.stroke();
    // 방사형 돌줄
    g.strokeStyle = 'rgba(110,80,45,.24)'; g.lineWidth = 3;
    for (var a = 0; a < 16; a++) {
      var ang = a * Math.PI / 8; g.beginPath();
      g.moveTo(pcx + Math.cos(ang) * 162, pcy + Math.sin(ang) * 162);
      g.lineTo(pcx + Math.cos(ang) * 250, pcy + Math.sin(ang) * 250); g.stroke();
    }
    // 광산 발광
    var mg = g.createRadialGradient(pcx, pcy, 10, pcx, pcy, 190);
    mg.addColorStop(0, 'rgba(176,100,255,.46)'); mg.addColorStop(0.55, 'rgba(150,90,255,.20)'); mg.addColorStop(1, 'rgba(150,90,255,0)');
    g.fillStyle = mg; ci(g, pcx, pcy, 190); g.fill();
    // 광석 바닥 균열
    g.fillStyle = 'rgba(90,60,120,.30)';
    for (var q = 0; q < 10; q++) { var qa = r() * Math.PI * 2, qd = 40 + r() * 75; g.beginPath(); g.ellipse(pcx + Math.cos(qa) * qd, pcy + Math.sin(qa) * qd, 6 + r() * 10, 3 + r() * 6, qa, 0, Math.PI * 2); g.fill(); }

    // 6) 스폰 지역 표시 (파랑/빨강 코너 브래킷)
    function bracket(cx, cy, w, h, col) {
      var x0 = cx - w / 2, y0 = cy - h / 2, L = 34;
      g.strokeStyle = col; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (s) {
        var bx = cx + s[0] * w / 2, by = cy + s[1] * h / 2;
        g.beginPath(); g.moveTo(bx - s[0] * L, by); g.lineTo(bx, by); g.lineTo(bx, by - s[1] * L); g.stroke();
      });
    }
    bracket(102, 448, 190, 230, 'rgba(60,150,255,.78)');
    bracket(W - 102, 448, 190, 230, 'rgba(255,80,80,.78)');

    // 7) 벽 블록 (정적)
    for (var wi = 0; wi < wallTiles.length; wi++) drawWallBlock(g, wallTiles[wi][0], wallTiles[wi][1]);

    bgCanvas = c;
    return c;
  }

  // ---------- 동적 그리기: 크리스탈 광산 ----------
  function drawMine(g, t) {
    var cx = mineCx, cy = mineCy + 14;
    var pulse = 0.85 + Math.sin(t * 2.4) * 0.15;
    // 발광
    var gr = g.createRadialGradient(cx, cy - 10, 4, cx, cy - 10, 150 * pulse);
    gr.addColorStop(0, 'rgba(190,120,255,.55)'); gr.addColorStop(0.5, 'rgba(160,95,255,.22)'); gr.addColorStop(1, 'rgba(160,95,255,0)');
    g.fillStyle = gr; ci(g, cx, cy - 10, 150 * pulse); g.fill();
    // 바닥 암석 링
    var rocks = [[-54, 4, 24, 14], [52, 6, 24, 14], [-28, 28, 24, 13], [30, 30, 26, 13], [0, 36, 26, 13], [-58, -6, 15, 11], [58, -4, 15, 11]];
    for (var i = 0; i < rocks.length; i++) { el(g, cx + rocks[i][0], cy + rocks[i][1], rocks[i][2], rocks[i][3]); fi(g, '#5a5470', 3.5); }
    for (var j = 0; j < rocks.length; j++) { el(g, cx + rocks[j][0] - 4, cy + rocks[j][1] - 3, rocks[j][2] * 0.55, rocks[j][3] * 0.5); g.fillStyle = '#7b7394'; g.fill(); }
    // 보조 크리스탈
    function crystal(ox, oy, w, h, tilt, cL, cR, cH) {
      g.save(); g.translate(cx + ox, cy + oy); g.rotate(tilt);
      // 왼쪽 면
      g.beginPath(); g.moveTo(-w, 0); g.lineTo(-w * 0.82, -h * 0.62); g.lineTo(0, -h); g.lineTo(0, 0); g.closePath(); fi(g, cL, 3.8);
      // 오른쪽 면
      g.beginPath(); g.moveTo(w, 0); g.lineTo(w * 0.82, -h * 0.62); g.lineTo(0, -h); g.lineTo(0, 0); g.closePath(); fi(g, cR, 3.8);
      // 하이라이트
      g.beginPath(); g.moveTo(-w * 0.78, -h * 0.58); g.lineTo(0, -h); g.lineTo(-w * 0.30, -h * 0.66); g.closePath(); g.fillStyle = cH; g.fill();
      // 반짝
      g.beginPath(); g.moveTo(w * 0.4, -h * 0.42); g.lineTo(w * 0.66, -h * 0.52); g.lineTo(w * 0.42, -h * 0.72); g.lineTo(w * 0.3, -h * 0.5); g.closePath();
      g.fillStyle = 'rgba(255,255,255,.5)'; g.fill();
      g.restore();
    }
    crystal(-38, 12, 17, 56, -0.34, '#7a45d6', '#a775f5', 'rgba(232,205,255,.75)');
    crystal(40, 14, 16, 48, 0.36, '#8b52e8', '#b888ff', 'rgba(232,205,255,.7)');
    crystal(-2, 20, 28, 94, 0.02, '#8a4fe8', '#c58bff', 'rgba(240,220,255,.85)');
    crystal(20, 24, 11, 34, 0.5, '#9a63f0', '#d0a0ff', 'rgba(240,220,255,.7)');
    crystal(-20, 25, 10, 30, -0.52, '#7a45d6', '#b07af8', 'rgba(240,220,255,.6)');
    // 기둥 균열 디테일
    g.strokeStyle = 'rgba(60,30,110,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy - 70); g.lineTo(cx - 3, cy - 40); g.lineTo(cx + 2, cy - 14); g.stroke();
    // 반짝이 별
    for (var s = 0; s < 6; s++) {
      var a = t * 0.9 + s * 1.05, rr2 = 78 + (s % 3) * 22;
      var sx = cx + Math.cos(a) * rr2, sy = cy - 34 + Math.sin(a * 1.3) * 44;
      var al = 0.35 + 0.65 * Math.abs(Math.sin(t * 3 + s * 1.7));
      star(g, sx, sy, 4 + (s % 2) * 2.4, al);
    }
  }
  function star(g, x, y, s, alpha) {
    g.save(); g.translate(x, y); g.globalAlpha = alpha;
    g.beginPath();
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, r = i % 2 ? s * 0.36 : s; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fillStyle = '#f4e4ff'; g.fill();
    g.restore();
  }

  // ---------- 동적 그리기: 나무 상자 ----------
  function drawCrate(g, c, t) {
    if (!c.alive) return;
    var x = c.x, y = c.y, s = 27;
    var shake = c.hitT > 0 ? Math.sin(c.hitT * 70) * 2.5 : 0;
    g.save(); g.translate(x + shake, y);
    // 그림자
    el(g, 3, s - 2, s + 2, 10); g.fillStyle = 'rgba(30,25,20,.22)'; g.fill();
    // 상자 몸
    rr(g, -s, -s, s * 2, s * 2, 5); fi(g, '#c98b4a', 3.8);
    // 테두리 판자
    rr(g, -s + 4, -s + 4, s * 2 - 8, s * 2 - 8, 3); g.strokeStyle = '#8f5c2c'; g.lineWidth = 3.5; g.stroke();
    // 사선 가새
    g.strokeStyle = '#a56b35'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-s + 8, -s + 8); g.lineTo(s - 8, s - 8); g.moveTo(s - 8, -s + 8); g.lineTo(-s + 8, s - 8); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-s + 6, -s + 6); g.lineTo(s - 10, -s + 6); g.stroke();
    // 모서리 금속
    [[-s, -s, 1, 1], [s, -s, -1, 1], [-s, s, 1, -1], [s, s, -1, -1]].forEach(function (q) {
      g.save(); g.translate(q[0], q[1]); g.scale(q[2], q[3]); rr(g, -2, -2, 12, 12, 2); fi(g, '#8b93a3', 2.6); g.restore();
    });
    // 못
    [[-s + 13, -s + 13], [s - 13, -s + 13], [-s + 13, s - 13], [s - 13, s - 13]].forEach(function (p) { ci(g, p[0], p[1], 2.2); fi(g, '#6f7685', 1.8); });
    // 파손 균열 (체력 비례)
    var dmg = 1 - c.hp / c.maxHp;
    if (dmg > 0.15) {
      g.strokeStyle = '#5a3417'; g.lineWidth = 2.6; g.lineJoin = 'round'; g.beginPath();
      g.moveTo(-6, -s + 4); g.lineTo(0, -8); g.lineTo(-7, 2); g.lineTo(2, 12);
      if (dmg > 0.5) { g.moveTo(8, -s + 6); g.lineTo(4, -4); g.lineTo(14, 6); g.lineTo(9, s - 4); }
      g.stroke();
    }
    g.restore();
  }

  // ---------- 동적 그리기: 부쉬 (바람에 흔들림) ----------
  function drawBushTile(g, b, t) {
    var x = b.x, y = b.y, sd = b.seed;
    // 어두운 바닥
    el(g, x, y + 6, 34, 26); g.fillStyle = '#1f5a27'; g.fill();
    // 잎 다발 (부채꼴 잔디)
    var blades = 15;
    for (var i = 0; i < blades; i++) {
      var h1 = (i * 97 + sd * 13) % 100 / 100, h2 = (i * 53 + sd * 7) % 100 / 100;
      var bx = x + (h1 - 0.5) * 46, by = y + 10 + (h2 - 0.5) * 16;
      var len = 30 + ((i * 31 + sd) % 16);
      var sway = Math.sin(t * 2.4 + sd * 0.1 + i * 0.7) * 4.5;
      var lean = (h1 - 0.5) * 18 + sway;
      var wdt = 5.4 + (i % 3) * 1.4;
      var tipX = bx + lean, tipY = by - len;
      // 잎(둥근 삼각형)
      g.beginPath();
      g.moveTo(bx - wdt, by);
      g.quadraticCurveTo(bx - wdt * 0.8 + lean * 0.4, by - len * 0.55, tipX, tipY);
      g.quadraticCurveTo(bx + wdt * 0.8 + lean * 0.4, by - len * 0.55, bx + wdt, by);
      g.closePath();
      var cols = ['#3c9440', '#4faa47', '#68c257', '#7fd465'];
      g.fillStyle = cols[(i + sd) % cols.length];
      g.fill();
      g.strokeStyle = 'rgba(24,70,30,.65)'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke();
    }
    // 밝은 잎 포인트
    for (var k = 0; k < 5; k++) {
      var hx = x + ((k * 71 + sd) % 40) - 20, hy = y - 4 - ((k * 37) % 16);
      el(g, hx, hy, 7, 4, -0.5 + k * 0.3); g.fillStyle = 'rgba(170,238,120,.55)'; g.fill();
    }
    // 테두리 어두운 잎 실루엣
    g.beginPath(); g.ellipse(x, y + 4, 33, 25, 0, 0, Math.PI * 2); g.strokeStyle = 'rgba(20,64,28,.45)'; g.lineWidth = 3; g.stroke();
  }

  // ---------- 보석 그리기 ----------
  function drawGemShape(g, x, y, s, rot, glow) {
    g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(s, s);
    if (glow) { ci(g, 0, 0, 20); g.fillStyle = 'rgba(190,130,255,.30)'; g.fill(); }
    g.beginPath(); g.moveTo(0, -11); g.lineTo(8, -3); g.lineTo(0, 11); g.lineTo(-8, -3); g.closePath(); fi(g, '#b46bff', 2.6);
    g.beginPath(); g.moveTo(0, -11); g.lineTo(8, -3); g.lineTo(0, 0); g.lineTo(-8, -3); g.closePath(); fi(g, '#dfb3ff', 2.2);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(8, -3); g.lineTo(0, 11); g.closePath(); g.fillStyle = '#8d45e0'; g.fill();
    g.beginPath(); g.moveTo(-2, -8); g.lineTo(2, -8); g.lineTo(0, -4); g.closePath(); g.fillStyle = 'rgba(255,255,255,.8)'; g.fill();
    g.restore();
  }

  // ---------- 파워큐브 ----------
  function drawCubeShape(g, x, y, s, t) {
    g.save(); g.translate(x, y); g.rotate(Math.sin(t * 2 + x) * 0.12); g.scale(s, s);
    ci(g, 0, 0, 19); g.fillStyle = 'rgba(255,220,80,.28)'; g.fill();
    rr(g, -9, -9, 18, 18, 4); fi(g, '#ffd23a', 2.8);
    rr(g, -9, -9, 18, 8, 4); g.fillStyle = '#ffeb8a'; g.fill();
    g.strokeStyle = INKSAFE; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-9, -1); g.lineTo(9, -1); g.stroke();
    g.beginPath(); g.moveTo(0, -8); g.lineTo(3, -2); g.lineTo(0, 3); g.lineTo(-3, -2); g.closePath(); g.fillStyle = '#ff5aa8'; g.fill();
    g.restore();
  }
  var INKSAFE = '#1E2430';

  window.PB = window.PB || {};
  window.PB.Map = {
    TILE: TILE, COLS: COLS, ROWS: ROWS, W: W, H: H, SURROUND: SURROUND, BG_SCALE: BG_SCALE,
    FLOOR: FLOOR, WALL: WALL, CRATE: CRATE, BUSH: BUSH, MINE: MINE,
    grid: grid, crateTiles: crateTiles, bushList: bushList, wallTiles: wallTiles, mineTiles: mineTiles,
    mineCx: mineCx, mineCy: mineCy,
    blueSpawns: blueSpawns, redSpawns: redSpawns, showdownSpawns: showdownSpawns, gemSpots: gemSpots,
    inBounds: inBounds, rawTile: rawTile, setTile: setTile,
    blocksMove: blocksMove, blocksShot: blocksShot, blocksShotAt: blocksShotAt, blocksMoveAt: blocksMoveAt,
    tileTypeAt: tileTypeAt, isBushAt: isBushAt, collideCircle: collideCircle, losClear: losClear,
    bfsField: bfsField, pathDir: pathDir,
    buildBackground: buildBackground, getBackground: function () { return bgCanvas; },
    drawMine: drawMine, drawCrate: drawCrate, drawBushTile: drawBushTile, drawGemShape: drawGemShape, drawCubeShape: drawCubeShape,
    star: star
  };
})();
