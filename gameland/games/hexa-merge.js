/* ============================================================
   🧩 네온 육각 머지 퍼즐 (hexa-merge) — GameLand 모듈 (v1.0)
   ------------------------------------------------------------
   • 육각 격자(반지름 3, 37칸)에 타일을 떨어뜨려 합치는 머지 퍼즐
   • 같은 숫자 타일 3개 이상이 맞닿으면 상위 타일로 머지, 연쇄 체인
   • 조작: 트레이 타일 드래그 → 칸에 놓기 / 빈 칸 탭 → 바로 놓기
     키보드: 방향키 커서 이동 + Enter/Space 놓기, U 되돌리기, P 일시정지
   • 점수: 머지 점수 = 새 타일 값 × 묶음 수 × 체인 배수(최대 ×3.0)
     FEVER TIME(×2) 중에는 두 배
   • FEVER TIME: 머지할 때마다 게이지 +25, 100 차면 12초간 ×2
   • 특수 타일: 💣 폭탄(1링 폭발 정리), 🌈 무지개(와일드, 어떤 티어든 완성)
   • 되돌리기 3회, 보드 가득 차면 게임 오버
   • CSS는 파일 안에서 <style>로 직접 주입 → 포털 style.css 수정 불필요
   • 게임 로직 타이머는 전부 rAF 게임 시간 기반 (setTimeout 없음)
     → 일시정지 중 타이머가 도는 v3.4 계열 버그 원천 차단
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  /* ---------------- 상수 ---------------- */
  var VW = 480, VH = 854;           // 가상 해상도 (고정)
  var HEX = 33;                     // 육각형 외접원 반지름
  var BOARD_CX = 240, BOARD_CY = 372; // 보드 중심 (논리 좌표)
  var BOARD_R = 3;                  // 보드 반지름 (축 좌표) → 37칸
  var SQRT3 = Math.sqrt(3);
  var TRAY_Y = 668;                 // 트레이 타일 중심 y
  var TRAY_X = 240;                 // 현재 타일 x
  var NEXT_X = [128, 352];          // 다음 타일 미리보기 x
  var FEVER_LEN = 12;               // 피버 지속 시간(초)
  var FEVER_METER_MAX = 100;        // 피버 게이지 최대
  var UNDO_MAX = 3;                 // 되돌리기 횟수
  var MERGE_MIN = 3;                // 머지 최소 묶음 수
  var CHAIN_STEP = 0.24;            // 체인 머지 간격(초, 게임 시간)
  var MAX_TIER = 12;                // 최고 티어 (2048)
  var DANGER_EMPTY = 5;             // 위험 경고: 빈칸 이 개수 이하

  /* ---------------- 티어 표 ----------------
     tier: 1..12, value = 2^(tier-1). 색은 티어마다 고유 네온 컬러.
     name: 타일 안에 작게 표시되는 이름. */
  var TIERS = [
    null,
    { value: 1,    a: '#bfe9ff', b: '#2b9be0', glow: '#7fd4ff', name: '씨앗' },
    { value: 2,    a: '#c4b5fd', b: '#6d4bd8', glow: '#a78bfa', name: '새싹' },
    { value: 4,    a: '#f0abfc', b: '#a21caf', glow: '#e879f9', name: '꽃' },
    { value: 8,    a: '#fda4af', b: '#be123c', glow: '#fb7185', name: '보석' },
    { value: 16,   a: '#fcd34d', b: '#b45309', glow: '#fbbf24', name: '수정' },
    { value: 32,   a: '#fde68a', b: '#a16207', glow: '#facc15', name: '별' },
    { value: 64,   a: '#bef264', b: '#4d7c0f', glow: '#a3e635', name: '달' },
    { value: 128,  a: '#86efac', b: '#15803d', glow: '#4ade80', name: '태양' },
    { value: 256,  a: '#5eead4', b: '#0f766e', glow: '#2dd4bf', name: '은하' },
    { value: 512,  a: '#67e8f9', b: '#0e7490', glow: '#22d3ee', name: '우주' },
    { value: 1024, a: '#fbcfe8', b: '#be185d', glow: '#f472b6', name: '신화' },
    { value: 2048, a: '#fef08a', b: '#a16207', glow: '#facc15', name: '전설' }
  ];
  var WILD_COLORS = ['#ff5f6d', '#ffc371', '#f9f871', '#7dff8a', '#5fd4ff', '#b388ff'];
  var BOMB_COLOR = { a: '#4b5563', b: '#111827', glow: '#9ca3af' };

  /* ---------------- 육각 좌표 유틸 (pointy-top axial) ---------------- */
  var DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  function keyOf(q, r) { return q + ',' + r; }

  function parseKey(k) {
    var p = k.split(',');
    return { q: parseInt(p[0], 10), r: parseInt(p[1], 10) };
  }

  function hexToPixel(q, r) {
    return {
      x: BOARD_CX + HEX * SQRT3 * (q + r / 2),
      y: BOARD_CY + HEX * 1.5 * r
    };
  }

  function axialRound(q, r) {
    var x = q, z = r, y = -x - z;
    var rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    var dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy > dz) ry = -rx - rz;
    else rz = -rx - ry;
    return { q: rx, r: rz };
  }

  function pixelToHex(x, y) {
    var px = (x - BOARD_CX) / HEX;
    var py = (y - BOARD_CY) / HEX;
    var q = (SQRT3 / 3 * px - 1 / 3 * py);
    var r = (2 / 3 * py);
    return axialRound(q, r);
  }

  function neighborsOf(q, r) {
    var out = [];
    for (var i = 0; i < DIRS.length; i++) {
      out.push({ q: q + DIRS[i][0], r: r + DIRS[i][1] });
    }
    return out;
  }

  function allCells() {
    var list = [];
    for (var q = -BOARD_R; q <= BOARD_R; q++) {
      var r1 = Math.max(-BOARD_R, -q - BOARD_R);
      var r2 = Math.min(BOARD_R, -q + BOARD_R);
      for (var r = r1; r <= r2; r++) list.push({ q: q, r: r, key: keyOf(q, r) });
    }
    return list;
  }
  var CELLS = allCells();           // 37칸 고정 목록

  function isCell(q, r) {
    return Math.abs(q) <= BOARD_R && Math.abs(r) <= BOARD_R && Math.abs(q + r) <= BOARD_R;
  }

  function dist2(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function easeOutBack(t) {
    var c1 = 1.70158, c3 = c1 + 1;
    var u = t - 1;
    return 1 + c3 * u * u * u + c1 * u * u;
  }

  function shuffleArr(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ---------------- CSS (파일 내 주입) ---------------- */
  var CSS =
    '.hm-wrap{position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;padding:8px clamp(6px,1.6vw,14px) 8px}' +
    '.hm-stage{position:relative;flex:1;min-height:0;width:100%;display:flex;align-items:center;justify-content:center}' +
    '.hm-frame{position:relative;display:block;width:100%;max-width:460px;height:100%;max-height:780px;border-radius:18px;overflow:hidden;background:linear-gradient(180deg,#070b1d,#04060f 55%,#160a24);box-shadow:0 0 0 1px rgba(125,255,212,.22),0 26px 64px -34px #000}' +
    '.hm-frame.is-fever{box-shadow:0 0 0 2px rgba(255,209,102,.75),0 0 34px rgba(255,209,102,.45),0 26px 64px -34px #000}' +
    '.hm-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:pointer}' +
    '.hm-hud{position:absolute;top:8px;left:8px;right:8px;display:flex;justify-content:space-between;gap:6px;z-index:3;pointer-events:none}' +
    '.hm-hud-col{display:flex;gap:5px;align-items:center;flex-wrap:wrap;min-width:0}' +
    '.hm-hud .gm-pill{background:rgba(6,10,20,.84);border-color:rgba(125,255,212,.3);font-size:10px;padding:3px 8px;font-variant-numeric:tabular-nums}' +
    '.hm-score{font-weight:900;color:#dffaff}' +
    '.hm-best{color:#ffd166}' +
    '.hm-fever-pill{color:#ffd166;border-color:rgba(255,209,102,.55)}' +
    '.hm-fever-pill.is-on{color:#fff;background:linear-gradient(90deg,rgba(255,180,0,.85),rgba(255,120,0,.85));border-color:#ffd166;box-shadow:0 0 12px rgba(255,209,102,.7)}' +
    '.hm-btn{pointer-events:auto;cursor:pointer;min-width:30px;text-align:center}' +
    '.hm-btn.is-off{opacity:.35;cursor:default}' +
    '.hm-feverbar{position:absolute;top:40px;left:12px;right:12px;height:7px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;z-index:3}' +
    '.hm-feverfill{height:100%;width:0%;border-radius:99px;background:linear-gradient(90deg,#ffd166,#ff7a18,#ff5f8a);transition:width .12s linear}' +
    '.hm-banner{position:absolute;top:32%;left:0;right:0;text-align:center;font-size:26px;font-weight:900;color:#fff;text-shadow:0 0 18px rgba(255,209,102,.95),0 0 60px rgba(255,122,24,.6),0 2px 0 rgba(0,0,0,.4);opacity:0;pointer-events:none;z-index:4}' +
    '.hm-banner.show{animation:hmBanner 1s ease-out}' +
    '@keyframes hmBanner{0%{opacity:0;transform:scale(.7)}18%{opacity:1;transform:scale(1.08)}32%{transform:scale(1)}75%{opacity:1}100%{opacity:0;transform:scale(1)}}' +
    '.hm-ready{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.78);z-index:5;padding:14px}' +
    '.hm-ready[hidden],.hm-pause-ov[hidden]{display:none!important}' +
    '.hm-ready-card{width:min(92%,340px);max-height:96%;overflow-y:auto;text-align:center;background:linear-gradient(180deg,rgba(10,16,34,.96),rgba(6,8,20,.96));border:1px solid rgba(125,255,212,.35);border-radius:18px;padding:18px 16px 16px;box-shadow:0 18px 44px -18px #000}' +
    '.hm-ready-ico{font-size:34px;display:block;margin-bottom:6px}' +
    '.hm-ready-card h4{margin:0 0 8px;font-size:19px;color:#fff}' +
    '.hm-ready-card h4 em{display:block;font-size:10px;font-style:normal;letter-spacing:3px;color:#7dffd4;margin-top:3px}' +
    '.hm-ready-card p{margin:0 0 10px;font-size:12px;line-height:1.65;color:#c6d4ee}' +
    '.hm-ready-card p b{color:#fff}' +
    '.hm-ready-keys{display:flex;gap:5px;justify-content:center;flex-wrap:wrap;margin-bottom:12px}' +
    '.hm-ready-keys span{font-size:10.5px;color:#7dffd4;background:rgba(125,255,212,.1);border:1px solid rgba(125,255,212,.25);border-radius:999px;padding:3px 8px}' +
    '.hm-demo{display:flex;gap:8px;justify-content:center;margin-bottom:12px}' +
    '.hm-demo span{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:8px;font-size:14px;font-weight:900;color:#04121a}' +
    '.hm-start{width:100%}' +
    '.hm-tips{font-size:11px;color:rgba(223,234,255,.6);text-align:center;margin:0}' +
    '.hm-pause-ov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(3,5,12,.82);z-index:6;padding:14px}' +
    '.hm-pause-card{width:min(92%,280px);text-align:center;background:linear-gradient(180deg,rgba(10,16,34,.96),rgba(6,8,20,.96));border:1px solid rgba(125,255,212,.35);border-radius:18px;padding:20px 16px;box-shadow:0 18px 44px -18px #000}' +
    '.hm-pause-card h4{margin:0 0 6px;font-size:19px;color:#fff}' +
    '.hm-pause-card p{margin:0 0 14px;font-size:12px;color:#c6d4ee}' +
    '.hm-pause-card .gm-btn{width:100%}' +
    '.hm-mini{position:absolute;left:50%;transform:translateX(-50%);bottom:10px;font-size:10.5px;color:rgba(223,234,255,.55);z-index:2;pointer-events:none;white-space:nowrap}';

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    root.innerHTML =
      '<div class="hm-wrap">' +
        '<div class="hm-stage" id="hmStage">' +
          '<div class="hm-frame" id="hmFrame">' +
            '<canvas class="hm-canvas" id="hmCanvas" aria-label="네온 육각 머지 퍼즐"></canvas>' +
            '<div class="hm-hud">' +
              '<div class="hm-hud-col">' +
                '<span class="gm-pill hm-score" id="hmScore">0점</span>' +
                '<span class="gm-pill hm-best" id="hmBest">🏆 0</span>' +
                '<span class="gm-pill" id="hmLevel">Lv 1</span>' +
              '</div>' +
              '<div class="hm-hud-col">' +
                '<span class="gm-pill hm-fever-pill" id="hmFever">🔥 FEVER</span>' +
                '<span class="gm-pill hm-btn" id="hmUndo" role="button" aria-label="되돌리기" title="되돌리기 (U)">↩ 3</span>' +
                '<span class="gm-pill hm-btn" id="hmPause" role="button" aria-label="일시정지">⏸</span>' +
              '</div>' +
            '</div>' +
            '<div class="hm-feverbar"><div class="hm-feverfill" id="hmFeverFill"></div></div>' +
            '<div class="hm-banner" id="hmBanner"></div>' +
            '<div class="hm-mini" id="hmMini">같은 타일 3개가 맞닿으면 머지!</div>' +
            '<div class="hm-ready" id="hmReady">' +
              '<div class="hm-ready-card">' +
                '<span class="hm-ready-ico">🧩</span>' +
                '<h4>네온 육각 머지 퍼즐<em>HEXA MERGE</em></h4>' +
                '<p>육각 보드에 타일을 놓고 <b>같은 타일 3개</b>를 맞붙이면<br>' +
                '<b>상위 타일</b>로 머지돼요. 연쇄 체인으로 콤보 배수!<br>' +
                '보드가 가득 차면 게임 오버.<br>' +
                '💣 <b>폭탄</b>은 주변을 정리하고, 🌈 <b>무지개</b>는<br>' +
                '어떤 타일과도 합쳐져요. 게이지가 차면 <b>🔥 FEVER TIME ×2</b>!</p>' +
                '<div class="hm-demo">' +
                  '<span style="background:#bfe9ff">1</span>' +
                  '<span style="background:#c4b5fd">2</span>' +
                  '<span style="background:#f0abfc">4</span>' +
                  '<span style="background:#fda4af">8</span>' +
                  '<span style="background:#fcd34d">16</span>' +
                '</div>' +
                '<div class="hm-ready-keys"><span>드래그 / 탭으로 배치</span><span>방향키 + Enter</span><span>U 되돌리기</span><span>P 일시정지</span></div>' +
                '<button class="gm-btn gm-btn-primary hm-start" id="hmStart" type="button">▶ 게임 시작</button>' +
              '</div>' +
            '</div>' +
            '<div class="hm-pause-ov" id="hmPauseOv" hidden>' +
              '<div class="hm-pause-card">' +
                '<h4>⏸ 일시정지</h4>' +
                '<p>잠깐 쉬는 중이에요. 머지 체인은 그대로 기다려요.</p>' +
                '<button class="gm-btn gm-btn-primary" id="hmResume" type="button">▶ 계속하기</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<p class="hm-tips">머지 점수 = 새 타일 값 × 묶음 수 × 체인 배수 · 피버 중 ×2 · 최고 기록은 포털에 저장돼요</p>' +
      '</div>';

    /* ---------------- DOM 참조 ---------------- */
    var frameEl = root.querySelector('#hmFrame');
    var cv = root.querySelector('#hmCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#hmScore');
    var elBest = root.querySelector('#hmBest');
    var elLevel = root.querySelector('#hmLevel');
    var elFever = root.querySelector('#hmFever');
    var elFeverFill = root.querySelector('#hmFeverFill');
    var elUndo = root.querySelector('#hmUndo');
    var elPause = root.querySelector('#hmPause');
    var elBanner = root.querySelector('#hmBanner');
    var elReady = root.querySelector('#hmReady');
    var elPauseOv = root.querySelector('#hmPauseOv');
    var elMini = root.querySelector('#hmMini');

    /* ---------------- 게임 상태 ---------------- */
    var G = {
      phase: 'ready',        // ready | run | over
      paused: false,
      score: 0,
      merges: 0,             // 머지 횟수
      maxChain: 0,           // 최대 체인
      tilesPlaced: 0,        // 놓은 타일 수
      drops: 0,              // 타일 생성 카운트 (특수 타일 게이트용)
      undoLeft: UNDO_MAX,
      feverMeter: 0,         // 0..100
      feverUntil: -1,        // 게임 시간 기준 피버 종료 시각 (-1 = 비활성)
      gameTime: 0,           // 일시정지 시 멈추는 게임 시간(초)
      dangerAt: -99,         // 마지막 위험 경고 시각
      best: api.getBest()
    };
    var cells = {};           // key -> 타일 {kind:'num',tier} | {kind:'bomb'} | {kind:'wild'}
    var queue = [];           // [현재, 다음1, 다음2] 타일
    var lastWasBomb = false;
    var pending = [];         // {at: 게임시간, fn} — 체인/지연 처리 큐
    var floats = [];          // 떠오르는 점수 텍스트 {x,y,txt,life,ttl,color,size}
    var pops = [];            // 머지 연출 링 {x,y,life,ttl,color,r0,r1}
    var particles = new api.fx.Particles(320);
    var shaker = new api.fx.Shaker();
    var undoStack = [];       // 스냅샷 스택
    var drag = null;          // {tile, x, y, hoverKey} 드래그 중
    var cursor = { q: 0, r: 0 }; // 키보드 커서
    var cursorVisible = false;
    var alive = true, raf = 0, lastTs = 0;
    var fpsFrames = 0, fpsAt = 0, fps = 0;
    var dpr = 1;

    /* ---------------- 레벨 / 타일 생성 ---------------- */
    function level() {
      return Math.min(8, 1 + Math.floor(G.score / 600));
    }

    function hasKind(kind) {
      for (var k in cells) {
        if (cells[k] && cells[k].kind === kind) return true;
      }
      return false;
    }

    function genTile() {
      var lvl = level();
      var maxT = Math.min(3 + Math.floor(lvl / 2), 5);
      var weights = [52, 26, 13, 6, 3];
      var total = 0;
      for (var i = 0; i < maxT; i++) total += weights[i];
      var roll = Math.random() * total, acc = 0, tier = 1;
      for (var j = 0; j < maxT; j++) {
        acc += weights[j];
        if (roll < acc) { tier = j + 1; break; }
      }
      // 특수 타일: 5번째 드롭 이후부터, 보드에 같은 종류가 없을 때만
      var fever = feverActive();
      var bombCh = fever ? 0.10 : 0.07;
      var wildCh = fever ? 0.08 : 0.05;
      if (G.drops >= 5 && !hasKind('bomb') && !lastWasBomb && Math.random() < bombCh) {
        lastWasBomb = true;
        return { kind: 'bomb' };
      }
      if (!hasKind('wild') && Math.random() < wildCh) {
        lastWasBomb = false;
        return { kind: 'wild' };
      }
      lastWasBomb = false;
      return { kind: 'num', tier: tier };
    }

    function refillQueue() {
      while (queue.length < 3) queue.push(genTile());
    }

    /* ---------------- 피버 ---------------- */
    function feverActive() {
      return G.phase === 'run' && G.feverUntil >= 0 && G.gameTime < G.feverUntil;
    }

    function feverLeft() {
      if (!feverActive()) return 0;
      return Math.max(0, G.feverUntil - G.gameTime);
    }

    function startFever() {
      G.feverMeter = 0;
      G.feverUntil = G.gameTime + FEVER_LEN;
      frameEl.classList.add('is-fever');
      showBanner('🔥 FEVER TIME ×2!');
      api.sfx.power();
      shaker.add(4, 0.3);
    }

    function addMeter(n) {
      if (feverActive()) return;
      G.feverMeter = Math.min(FEVER_METER_MAX, G.feverMeter + n);
      if (G.feverMeter >= FEVER_METER_MAX) startFever();
    }

    /* ---------------- 보드 유틸 ---------------- */
    function emptyCells() {
      var n = 0;
      for (var i = 0; i < CELLS.length; i++) {
        if (!cells[CELLS[i].key]) n++;
      }
      return n;
    }

    function boardCount() {
      var n = 0;
      for (var k in cells) if (cells[k]) n++;
      return n;
    }

    function tileLabel(t) {
      if (!t) return '';
      if (t.kind === 'bomb') return '💣';
      if (t.kind === 'wild') return '🌈';
      return String(TIERS[t.tier].value);
    }

    /* ---------------- 스냅샷 / 되돌리기 ---------------- */
    function snapshot() {
      var copy = {};
      for (var k in cells) {
        var t = cells[k];
        copy[k] = t ? { kind: t.kind, tier: t.tier, born: t.born, flashUntil: t.flashUntil } : null;
      }
      return {
        cells: copy,
        queue: queue.map(function (t) { return { kind: t.kind, tier: t.tier }; }),
        score: G.score, merges: G.merges, maxChain: G.maxChain,
        tilesPlaced: G.tilesPlaced, drops: G.drops,
        feverMeter: G.feverMeter, feverUntil: G.feverUntil,
        lastWasBomb: lastWasBomb
      };
    }

    function restore(snap) {
      cells = {};
      for (var k in snap.cells) {
        var t = snap.cells[k];
        cells[k] = t ? { kind: t.kind, tier: t.tier, born: t.born, flashUntil: t.flashUntil } : null;
      }
      queue = snap.queue.map(function (t) { return { kind: t.kind, tier: t.tier }; });
      G.score = snap.score; G.merges = snap.merges; G.maxChain = snap.maxChain;
      G.tilesPlaced = snap.tilesPlaced; G.drops = snap.drops;
      G.feverMeter = snap.feverMeter; G.feverUntil = snap.feverUntil;
      lastWasBomb = snap.lastWasBomb;
      pending.length = 0;
      floats.length = 0;
      pops.length = 0;
      drag = null;
      frameEl.classList.toggle('is-fever', feverActive());
      updateHud();
    }

    function doUndo() {
      if (G.phase !== 'run' || G.paused) return false;
      if (pending.length > 0) return false;   // 머지 체인 진행 중에는 불가
      if (G.undoLeft <= 0 || undoStack.length === 0) {
        api.sfx.invalid();
        return false;
      }
      var snap = undoStack.pop();
      G.undoLeft -= 1;
      restore(snap);
      api.sfx.tap();
      showBanner('↩ 되돌렸어요');
      return true;
    }

    /* ---------------- HUD ---------------- */
    function updateHud() {
      elScore.textContent = U.num(G.score) + '점';
      elBest.textContent = '🏆 ' + U.num(Math.max(G.best, G.score));
      elLevel.textContent = 'Lv ' + level();
      elUndo.textContent = '↩ ' + G.undoLeft;
      elUndo.classList.toggle('is-off', G.undoLeft <= 0 || G.phase !== 'run');
      var fever = feverActive();
      elFever.classList.toggle('is-on', fever);
      elFever.textContent = fever ? ('🔥 FEVER ×2 · ' + Math.ceil(feverLeft()) + '초') : '🔥 FEVER';
      var fillPct = fever ? (feverLeft() / FEVER_LEN) * 100 : G.feverMeter;
      elFeverFill.style.width = clamp(fillPct, 0, 100).toFixed(1) + '%';
      elPause.textContent = G.paused ? '▶' : '⏸';
      elPauseOv.hidden = !G.paused;
      frameEl.classList.toggle('is-fever', fever);
    }

    function showBanner(text) {
      elBanner.textContent = text;
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
    }

    function addFloat(x, y, txt, color, size) {
      floats.push({ x: x, y: y, txt: txt, life: 0, ttl: 0.9, color: color || '#fff', size: size || 17 });
      if (floats.length > 24) floats.shift();
    }

    /* ---------------- 클러스터 찾기 ----------------
       같은 티어 숫자 타일들의 연결 묶음을 BFS로 찾는다.
       무지개(와일드)는 인접한 가장 큰 숫자 묶음에 붙는다.
       폭탄은 클러스터에 안 들어간다. */
    function clusterOf(key, tier) {
      var seen = {}, out = [], stack = [key];
      while (stack.length > 0) {
        var k = stack.pop();
        if (seen[k]) continue;
        seen[k] = true;
        var t = cells[k];
        if (!t || t.kind !== 'num' || t.tier !== tier) continue;
        out.push(k);
        var c = parseKey(k);
        var nbs = neighborsOf(c.q, c.r);
        for (var i = 0; i < nbs.length; i++) {
          var nk = keyOf(nbs[i].q, nbs[i].r);
          if (!seen[nk] && cells[nk]) stack.push(nk);
        }
      }
      return out;
    }

    function findCluster(anchorKey) {
      var anchor = cells[anchorKey];
      if (!anchor || anchor.kind === 'bomb') return null;
      if (anchor.kind === 'num') {
        var cluster = clusterOf(anchorKey, anchor.tier);
        // 인접한 무지개를 묶음에 붙인다 (각 무지개는 하나의 묶음에만)
        var wilds = [];
        for (var i = 0; i < cluster.length; i++) {
          var c = parseKey(cluster[i]);
          var nbs = neighborsOf(c.q, c.r);
          for (var j = 0; j < nbs.length; j++) {
            var nk = keyOf(nbs[j].q, nbs[j].r);
            var t = cells[nk];
            if (t && t.kind === 'wild' && wilds.indexOf(nk) < 0) wilds.push(nk);
          }
        }
        return { tier: anchor.tier, cells: cluster.concat(wilds) };
      }
      // 기준 타일이 무지개: 인접한 숫자 묶음 중 2개 이상인 가장 큰 묶음에 붙는다
      var best = null;
      var ac = parseKey(anchorKey);
      var anbs = neighborsOf(ac.q, ac.r);
      for (var k = 0; k < anbs.length; k++) {
        var nk2 = keyOf(anbs[k].q, anbs[k].r);
        var t2 = cells[nk2];
        if (t2 && t2.kind === 'num') {
          var cand = clusterOf(nk2, t2.tier);
          if (cand.length >= 2 && (!best || cand.length > best.cells.length)) {
            best = { tier: t2.tier, cells: cand };
          }
        }
      }
      if (!best) return null;
      return { tier: best.tier, cells: best.cells.concat([anchorKey]) };
    }

    /* ---------------- 머지 해결 ----------------
       기준 셀(방금 놓은 타일 또는 체인으로 생긴 타일)이 속한
       묶음이 3개 이상이면 합친다. 체인은 게임 시간 큐로 이어진다. */
    function resolveMerges(anchorKey, chain) {
      if (G.phase !== 'run') return;
      var found = findCluster(anchorKey);
      if (!found || found.cells.length < MERGE_MIN) {
        afterSettled();
        return;
      }
      var tier = found.tier;
      var newTier = Math.min(MAX_TIER, tier + 1);
      var n = found.cells.length;
      // 점수: 새 타일 값 × 묶음 수 × 체인 배수(최대 ×3.0) × 피버(×2)
      var mult = Math.min(3, 1 + 0.25 * (chain - 1));
      if (feverActive()) mult *= 2;
      var pts = Math.floor(TIERS[newTier].value * n * mult);
      if (tier >= MAX_TIER) pts = Math.floor(pts * 3); // 전설 티어 보너스
      G.score += pts;
      G.merges += 1;
      if (chain > G.maxChain) G.maxChain = chain;
      addMeter(25 + (chain > 1 ? 10 : 0));

      // 연출: 묶음 타일 파티클 + 링 + 점수 팝업
      var ac = parseKey(anchorKey);
      var ap = hexToPixel(ac.q, ac.r);
      for (var i = 0; i < found.cells.length; i++) {
        var cc = parseKey(found.cells[i]);
        var pp = hexToPixel(cc.q, cc.r);
        particles.burst(pp.x, pp.y, 10, {
          colors: [TIERS[tier].glow, '#ffffff', TIERS[newTier].glow],
          speedMin: 60, speedMax: 280, ttl: 0.6, size: 3.5
        });
        cells[found.cells[i]] = null;
      }
      pops.push({ x: ap.x, y: ap.y, life: 0, ttl: 0.45, color: TIERS[newTier].glow, r0: 8, r1: HEX + 14 });
      addFloat(ap.x, ap.y - HEX - 6, '+' + U.num(pts), feverActive() ? '#ffd166' : '#ffffff', chain > 1 ? 21 : 17);
      if (chain > 1) addFloat(ap.x, ap.y + HEX + 16, 'CHAIN ×' + chain, '#ff9de2', 14);

      // 새 타일을 기준 셀에 놓는다 (번쩍이며 등장)
      cells[anchorKey] = { kind: 'num', tier: newTier, born: G.gameTime, flashUntil: G.gameTime + 0.35 };
      if (chain > 1) api.sfx.combo(Math.min(8, chain));
      else api.sfx.merge(newTier);
      shaker.add(chain > 1 ? 3 : 1.5, 0.2);
      updateHud();

      // 체인: 새 타일이 또 묶음을 이루면 0.24초 뒤에 이어서 합친다
      pending.push({
        at: G.gameTime + CHAIN_STEP,
        fn: function () { resolveMerges(anchorKey, chain + 1); }
      });
    }

    function afterSettled() {
      // 머지 큐가 비었을 때만 게임 오버 판정
      if (pending.length > 0) return;
      if (G.phase !== 'run') return;
      if (emptyCells() === 0) {
        pending.push({ at: G.gameTime + 0.35, fn: gameOver });
      }
    }

    /* ---------------- 폭탄 ---------------- */
    function explodeAt(key) {
      var c = parseKey(key);
      var targets = [key];
      var nbs = neighborsOf(c.q, c.r);
      for (var i = 0; i < nbs.length; i++) {
        var nk = keyOf(nbs[i].q, nbs[i].r);
        if (cells[nk]) targets.push(nk);
      }
      var cleared = 0;
      for (var j = 0; j < targets.length; j++) {
        var tk = targets[j];
        if (!cells[tk]) continue;
        var tc = parseKey(tk);
        var tp = hexToPixel(tc.q, tc.r);
        particles.burst(tp.x, tp.y, 12, {
          colors: ['#ff9d00', '#ff5f8a', '#ffffff'],
          speedMin: 80, speedMax: 320, ttl: 0.55, size: 4
        });
        cells[tk] = null;
        cleared += 1;
      }
      var p = hexToPixel(c.q, c.r);
      pops.push({ x: p.x, y: p.y, life: 0, ttl: 0.5, color: '#ff9d00', r0: 10, r1: HEX * 2 + 10 });
      var pts = cleared * 10;
      G.score += pts;
      addFloat(p.x, p.y - HEX - 6, '+' + pts + ' 💥', '#ffb347', 17);
      api.sfx.boom(true);
      shaker.add(6, 0.3);
      updateHud();
    }

    /* ---------------- 배치 ---------------- */
    function tryPlace(key) {
      if (G.phase !== 'run' || G.paused) return false;
      if (pending.length > 0) return false;   // 머지 체인 진행 중에는 배치 불가
      var c = parseKey(key);
      if (!isCell(c.q, c.r)) return false;
      if (cells[key]) { api.sfx.invalid(); return false; }
      var tile = queue[0];
      if (!tile) return false;

      undoStack.push(snapshot());
      if (undoStack.length > UNDO_MAX) undoStack.shift();

      if (tile.kind === 'bomb') {
        queue.shift();
        queue.push(genTile());
        G.tilesPlaced += 1;
        G.drops += 1;
        explodeAt(key);
      } else {
        var born = G.gameTime;
        cells[key] = { kind: tile.kind, tier: tile.tier, born: born, flashUntil: -1 };
        queue.shift();
        queue.push(genTile());
        G.tilesPlaced += 1;
        G.drops += 1;
        api.sfx.place();
        resolveMerges(key, 1);
      }
      updateHud();
      return true;
    }

    /* ---------------- 게임 시작 / 종료 ---------------- */
    function coinReward() {
      return Math.min(40, Math.floor(G.score / 150) + Math.floor(G.merges / 4));
    }

    function startGame() {
      cells = {};
      queue = [];
      pending.length = 0;
      floats.length = 0;
      pops.length = 0;
      particles.clear();
      undoStack = [];
      lastWasBomb = false;
      drag = null;
      G.phase = 'run';
      G.paused = false;
      G.score = 0; G.merges = 0; G.maxChain = 0;
      G.tilesPlaced = 0; G.drops = 0;
      G.undoLeft = UNDO_MAX;
      G.feverMeter = 0; G.feverUntil = -1;
      G.gameTime = 0; G.dangerAt = -99;
      G.best = api.getBest();
      refillQueue();
      elReady.hidden = true;
      elPauseOv.hidden = true;
      updateHud();
      api.addPlay();
      api.sfx.unlock();
      api.sfx.power();
      lastTs = 0;
    }

    function gameOver() {
      if (G.phase !== 'run') return;
      G.phase = 'over';
      var reward = coinReward();
      var isBest = api.setBest(G.score);
      if (reward > 0) api.addCoins(reward, '네온 육각 머지 ' + U.num(G.score) + '점');
      api.sfx.lose();
      updateHud();
      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '🧩') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '보드 가득!') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : '빈칸이 없어요. 다음 판엔 더 크게 머지해 봐요!') + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(G.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>머지</small><b>' + U.num(G.merges) + '회</b></div>' +
            '<div class="gm-result-cell"><small>최대 체인</small><b>×' + G.maxChain + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            '놓은 타일 ' + U.num(G.tilesPlaced) + '개 · 최고 기록 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') +
          '</p>' +
          '<div style="display:flex;gap:8px">' +
            '<button class="gm-btn gm-btn-primary" id="hmAgain" type="button" style="flex:1">↻ 다시 하기</button>' +
            '<button class="gm-btn" id="hmBack" type="button" style="flex:1">← 포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#hmAgain').addEventListener('click', function () {
        if (ov.parentNode) ov.parentNode.removeChild(ov);
        startGame();
      });
      ov.querySelector('#hmBack').addEventListener('click', function () { api.back(); });
    }

    function togglePause() {
      if (G.phase !== 'run') return;
      G.paused = !G.paused;
      api.sfx.click();
      lastTs = 0;
      updateHud();
    }

    /* ---------------- 입력: 포인터 ---------------- */
    function toLogical(e) {
      var rect = cv.getBoundingClientRect();
      var cx = (e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0));
      var cy = (e.clientY !== undefined ? e.clientY : (e.touches && e.touches[0] ? e.touches[0].clientY : 0));
      return {
        x: (cx - rect.left) * (VW / Math.max(1, rect.width)),
        y: (cy - rect.top) * (VH / Math.max(1, rect.height))
      };
    }

    function hoverCellAt(x, y) {
      var h = pixelToHex(x, y);
      if (!isCell(h.q, h.r)) return null;
      var p = hexToPixel(h.q, h.r);
      if (dist2(x, y, p.x, p.y) > HEX * HEX * 0.95) return null;
      return keyOf(h.q, h.r);
    }

    function onPointerDown(e) {
      if (G.phase !== 'run' || G.paused) return;
      var p = toLogical(e);
      // 트레이의 현재 타일을 잡으면 드래그 시작
      if (dist2(p.x, p.y, TRAY_X, TRAY_Y) <= (HEX + 12) * (HEX + 12)) {
        if (pending.length > 0) return;
        drag = { tile: queue[0], x: p.x, y: p.y, hoverKey: null };
        cursorVisible = false;
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 구형 브라우저 */ }
        e.preventDefault();
        return;
      }
      // 빈 보드 칸을 탭하면 바로 배치
      var key = hoverCellAt(p.x, p.y);
      if (key) {
        if (cells[key]) { api.sfx.invalid(); return; }
        tryPlace(key);
      }
    }

    function onPointerMove(e) {
      if (!drag) return;
      var p = toLogical(e);
      drag.x = p.x;
      drag.y = p.y;
      drag.hoverKey = hoverCellAt(p.x, p.y);
      if (e.preventDefault) e.preventDefault();
    }

    function onPointerUp(e) {
      if (!drag) return;
      var d = drag;
      drag = null;
      if (d.hoverKey && !cells[d.hoverKey]) {
        tryPlace(d.hoverKey);
      } else if (d.hoverKey && cells[d.hoverKey]) {
        api.sfx.invalid();
      }
      // 드래그 취소(보드 밖)면 조용히 트레이로 복귀
    }

    function onPointerCancel() { drag = null; }

    /* ---------------- 입력: 키보드 ---------------- */
    function moveCursor(dq, dr) {
      var nq = cursor.q + dq, nr = cursor.r + dr;
      if (isCell(nq, nr)) { cursor.q = nq; cursor.r = nr; }
      cursorVisible = true;
    }

    function onKeyDown(e) {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (G.phase === 'ready' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault(); startGame(); return;
      }
      if (G.phase === 'over' && (e.code === 'Space' || e.code === 'Enter')) {
        var again = root.querySelector('#hmAgain');
        if (again) { e.preventDefault(); again.click(); }
        return;
      }
      if (G.phase !== 'run') return;
      if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
      if (G.paused) return;
      if (e.code === 'KeyU') { doUndo(); return; }
      if (e.code === 'ArrowLeft') { e.preventDefault(); moveCursor(-1, 0); return; }
      if (e.code === 'ArrowRight') { e.preventDefault(); moveCursor(1, 0); return; }
      if (e.code === 'ArrowUp') { e.preventDefault(); moveCursor(0, -1); return; }
      if (e.code === 'ArrowDown') { e.preventDefault(); moveCursor(0, 1); return; }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        cursorVisible = true;
        tryPlace(keyOf(cursor.q, cursor.r));
      }
    }

    function onVis() {
      if (document.hidden && G.phase === 'run' && !G.paused) {
        G.paused = true;
        lastTs = 0;
        updateHud();
      }
    }

    /* ---------------- 렌더링 ---------------- */
    var stars = [];
    for (var si = 0; si < 42; si++) {
      stars.push({
        x: ((si * 137.5) % 480),
        y: ((si * 89.3) % 854),
        r: 0.8 + ((si * 7) % 10) / 10 * 1.1,
        ph: (si * 1.7) % (Math.PI * 2)
      });
    }

    function hexPath(c, x, y, r) {
      c.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = (Math.PI / 180) * (60 * i - 90);
        var px = x + r * Math.cos(a);
        var py = y + r * Math.sin(a);
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.closePath();
    }

    function layout() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(VW * dpr);
      cv.height = Math.round(VH * dpr);
    }

    function drawTile(c, t, x, y, r, alpha, scale) {
      c.save();
      c.globalAlpha = alpha === undefined ? 1 : alpha;
      c.translate(x, y);
      c.scale(scale === undefined ? 1 : scale, scale === undefined ? 1 : scale);
      hexPath(c, 0, 0, r);
      if (t.kind === 'bomb') {
        var bg = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
        bg.addColorStop(0, BOMB_COLOR.a);
        bg.addColorStop(1, BOMB_COLOR.b);
        c.fillStyle = bg;
        c.fill();
        c.strokeStyle = BOMB_COLOR.glow;
        c.lineWidth = 1.5;
        c.stroke();
        c.font = Math.round(r * 0.85) + 'px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('💣', 0, 1);
      } else if (t.kind === 'wild') {
        for (var i = 0; i < 6; i++) {
          var a0 = (Math.PI / 180) * (60 * i - 90);
          var a1 = (Math.PI / 180) * (60 * (i + 1) - 90);
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(r * Math.cos(a0), r * Math.sin(a0));
          c.lineTo(r * Math.cos(a1), r * Math.sin(a1));
          c.closePath();
          c.fillStyle = WILD_COLORS[i];
          c.globalAlpha = (alpha === undefined ? 1 : alpha) * 0.85;
          c.fill();
        }
        c.globalAlpha = alpha === undefined ? 1 : alpha;
        hexPath(c, 0, 0, r);
        c.strokeStyle = '#ffffff';
        c.lineWidth = 2;
        c.stroke();
        c.font = Math.round(r * 0.8) + 'px sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('🌈', 0, 1);
      } else {
        var T = TIERS[t.tier];
        var g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.05);
        g.addColorStop(0, T.a);
        g.addColorStop(1, T.b);
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = T.glow;
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = '#ffffff';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.shadowColor = 'rgba(0,0,0,.45)';
        c.shadowBlur = 3;
        c.font = '900 ' + Math.round(r * (T.value >= 1000 ? 0.52 : T.value >= 100 ? 0.6 : 0.72)) + 'px sans-serif';
        c.fillText(String(T.value), 0, -r * 0.12);
        c.shadowBlur = 0;
        c.font = '700 ' + Math.round(r * 0.28) + 'px sans-serif';
        c.fillStyle = 'rgba(255,255,255,.85)';
        c.fillText(T.name, 0, r * 0.42);
      }
      c.restore();
    }

    function draw(now) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // 배경
      var bg = ctx.createLinearGradient(0, 0, 0, VH);
      bg.addColorStop(0, '#070b1d');
      bg.addColorStop(0.55, '#04060f');
      bg.addColorStop(1, '#160a24');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, VW, VH);
      // 별
      for (var s = 0; s < stars.length; s++) {
        var st = stars[s];
        ctx.globalAlpha = 0.18 + 0.3 * Math.abs(Math.sin(now / 900 + st.ph));
        ctx.fillStyle = '#dfeaff';
        ctx.fillRect(st.x, st.y, st.r, st.r);
      }
      ctx.globalAlpha = 1;

      var off = shaker.offset();
      ctx.save();
      ctx.translate(off.x, off.y);

      var fever = feverActive();
      // 보드 외곽 글로우 (위험/피버)
      var danger = G.phase === 'run' && emptyCells() <= DANGER_EMPTY;
      if (fever) {
        var pulse = 0.35 + 0.2 * Math.sin(now / 160);
        ctx.strokeStyle = 'rgba(255,209,102,' + pulse.toFixed(2) + ')';
        ctx.lineWidth = 3;
        hexPath(ctx, BOARD_CX, BOARD_CY, HEX * 3.55);
        ctx.stroke();
      } else if (danger) {
        var dp = 0.25 + 0.25 * Math.sin(now / 220);
        ctx.strokeStyle = 'rgba(255,95,138,' + dp.toFixed(2) + ')';
        ctx.lineWidth = 3;
        hexPath(ctx, BOARD_CX, BOARD_CY, HEX * 3.55);
        ctx.stroke();
      }

      // 빈 칸
      for (var i = 0; i < CELLS.length; i++) {
        var cell = CELLS[i];
        var p = hexToPixel(cell.q, cell.r);
        hexPath(ctx, p.x, p.y, HEX - 2);
        ctx.fillStyle = 'rgba(255,255,255,.035)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.10)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 호버 / 커서 하이라이트
      if (G.phase === 'run' && !G.paused) {
        var hov = drag ? drag.hoverKey : null;
        if (hov && !cells[hov]) {
          var hc = parseKey(hov);
          var hp = hexToPixel(hc.q, hc.r);
          hexPath(ctx, hp.x, hp.y, HEX - 2);
          ctx.fillStyle = 'rgba(125,255,212,.20)';
          ctx.fill();
          ctx.strokeStyle = '#7dffd4';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (hov && cells[hov]) {
          var hc2 = parseKey(hov);
          var hp2 = hexToPixel(hc2.q, hc2.r);
          hexPath(ctx, hp2.x, hp2.y, HEX - 2);
          ctx.strokeStyle = 'rgba(255,95,138,.85)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        if (cursorVisible && !drag) {
          var cp = hexToPixel(cursor.q, cursor.r);
          hexPath(ctx, cp.x, cp.y, HEX - 4);
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = 'rgba(255,255,255,.75)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // 타일
      for (var k in cells) {
        var t = cells[k];
        if (!t) continue;
        var tc = parseKey(k);
        var tp = hexToPixel(tc.q, tc.r);
        var age = G.gameTime - (t.born || 0);
        var sc = age >= 0.18 ? 1 : Math.max(0.01, easeOutBack(clamp(age / 0.18, 0, 1)));
        if (t.flashUntil && t.flashUntil > G.gameTime) {
          ctx.save();
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur = 18;
          drawTile(ctx, t, tp.x, tp.y, HEX - 3, 1, sc);
          ctx.restore();
        } else {
          drawTile(ctx, t, tp.x, tp.y, HEX - 3, 1, sc);
        }
      }

      // 트레이
      ctx.fillStyle = 'rgba(255,255,255,.05)';
      ctx.beginPath();
      ctx.roundRect(14, 596, VW - 28, 138, 16);
      ctx.fill();
      ctx.strokeStyle = 'rgba(125,255,212,.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = 'rgba(223,234,255,.65)';
      ctx.font = '700 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('현재 타일', TRAY_X, 612);
      ctx.fillText('다음', NEXT_X[0], 612);
      ctx.fillText('다음', NEXT_X[1], 612);
      var bob = Math.sin(G.gameTime * 2) * 3;
      var cur = queue[0];
      if (cur && G.phase !== 'over') {
        var draggingNow = !!drag;
        drawTile(ctx, cur, TRAY_X, TRAY_Y + bob, HEX + 1, draggingNow ? 0.35 : 1, 1);
        if (!draggingNow && G.phase === 'run' && !G.paused) {
          ctx.strokeStyle = 'rgba(125,255,212,.55)';
          ctx.lineWidth = 1.6;
          hexPath(ctx, TRAY_X, TRAY_Y + bob, HEX + 5);
          ctx.stroke();
        }
      }
      for (var ni = 0; ni < 2; ni++) {
        var nt = queue[ni + 1];
        if (nt) drawTile(ctx, nt, NEXT_X[ni], TRAY_Y, HEX - 11, 0.9, 1);
      }
      ctx.fillStyle = 'rgba(223,234,255,.5)';
      ctx.font = '11px sans-serif';
      ctx.fillText('트레이 타일을 드래그하거나 빈 칸을 탭하세요', VW / 2, 716);

      // 드래그 고스트
      if (drag) {
        drawTile(ctx, drag.tile, drag.x, drag.y, HEX, 0.85, 1);
      }

      // 머지 링 연출
      for (var pi = 0; pi < pops.length; pi++) {
        var pp = pops[pi];
        var pk = 1 - pp.life / pp.ttl;
        ctx.globalAlpha = Math.max(0, pk);
        ctx.strokeStyle = pp.color;
        ctx.lineWidth = Math.max(0.6, 3.5 * pk);
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pp.r0 + (pp.r1 - pp.r0) * (1 - pk), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // 파티클
      particles.draw(ctx);

      // 떠오르는 점수
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var fi = 0; fi < floats.length; fi++) {
        var fl = floats[fi];
        var fk = 1 - fl.life / fl.ttl;
        ctx.globalAlpha = Math.max(0, fk);
        ctx.font = '900 ' + fl.size + 'px sans-serif';
        ctx.fillStyle = fl.color;
        ctx.shadowColor = 'rgba(0,0,0,.5)';
        ctx.shadowBlur = 4;
        ctx.fillText(fl.txt, fl.x, fl.y - (1 - fk) * 26);
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      ctx.restore();

      // 피버 비네트
      if (fever) {
        var vg = ctx.createRadialGradient(VW / 2, VH / 2, 200, VW / 2, VH / 2, 520);
        vg.addColorStop(0, 'rgba(255,180,0,0)');
        vg.addColorStop(1, 'rgba(255,150,0,.16)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, VW, VH);
      }
    }

    /* ---------------- 메인 루프 ---------------- */
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      // FPS 측정
      fpsFrames += 1;
      if (ts - fpsAt >= 1000) {
        fps = fpsFrames;
        fpsFrames = 0;
        fpsAt = ts;
      }

      if (G.phase === 'run' && !G.paused) {
        G.gameTime += dt;
        // 지연 큐 처리 (게임 시간 기준이라 일시정지 시 멈춤)
        while (pending.length > 0 && pending[0].at <= G.gameTime) {
          var job = pending.shift();
          try { job.fn(); } catch (e) { /* 큐 오류가 루프를 멈추지 않게 */ }
        }
        // 피버 종료
        if (G.feverUntil >= 0 && G.gameTime >= G.feverUntil) {
          G.feverUntil = -1;
          frameEl.classList.remove('is-fever');
          updateHud();
        }
        // 위험 경고 (3초마다 1회)
        if (emptyCells() <= DANGER_EMPTY && G.gameTime - G.dangerAt > 3) {
          G.dangerAt = G.gameTime;
          api.sfx.danger();
        }
      }

      // 연출 업데이트 (일시정지 중에도 자연스럽게 멈춤: 게임 시간만 씀)
      var pdt = (G.phase === 'run' && !G.paused) ? dt : 0;
      particles.update(pdt);
      shaker.update(pdt);
      for (var i = pops.length - 1; i >= 0; i--) {
        pops[i].life += pdt;
        if (pops[i].life >= pops[i].ttl) pops.splice(i, 1);
      }
      for (var j = floats.length - 1; j >= 0; j--) {
        floats[j].life += pdt;
        if (floats[j].life >= floats[j].ttl) floats.splice(j, 1);
      }

      draw(ts);
      if (G.phase === 'run') updateHudFeverOnly();
    }

    function updateHudFeverOnly() {
      var fever = feverActive();
      elFever.classList.toggle('is-on', fever);
      elFever.textContent = fever ? ('🔥 FEVER ×2 · ' + Math.ceil(feverLeft()) + '초') : '🔥 FEVER';
      var fillPct = fever ? (feverLeft() / FEVER_LEN) * 100 : G.feverMeter;
      elFeverFill.style.width = clamp(fillPct, 0, 100).toFixed(1) + '%';
    }

    /* ---------------- 이벤트 연결 ---------------- */
    function onResize() { layout(); }

    root.querySelector('#hmStart').addEventListener('click', function () { startGame(); });
    root.querySelector('#hmResume').addEventListener('click', function () { togglePause(); });
    elPause.addEventListener('click', function () { togglePause(); });
    elUndo.addEventListener('click', function () { doUndo(); });
    cv.addEventListener('pointerdown', onPointerDown);
    cv.addEventListener('pointermove', onPointerMove);
    cv.addEventListener('pointerup', onPointerUp);
    cv.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', onResize);

    /* ---------------- 초기화 ---------------- */
    layout();
    refillQueue();
    updateHud();
    elReady.hidden = false;
    fpsAt = 0;
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        pending.length = 0;
        cv.removeEventListener('pointerdown', onPointerDown);
        cv.removeEventListener('pointermove', onPointerMove);
        cv.removeEventListener('pointerup', onPointerUp);
        cv.removeEventListener('pointercancel', onPointerCancel);
        window.removeEventListener('keydown', onKeyDown);
        document.removeEventListener('visibilitychange', onVis);
        window.removeEventListener('resize', onResize);
        if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
      },
      pause: function () {
        if (G.phase === 'run' && !G.paused) {
          G.paused = true;
          lastTs = 0;
          updateHud();
        }
      },
      resume: function () {
        if (G.phase === 'run' && G.paused) {
          G.paused = false;
          lastTs = 0;
          updateHud();
        }
      },
      resize: function () { layout(); },
      __qa: !window.__GL_QA ? undefined : {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, score: G.score,
            best: api.getBest(), merges: G.merges, maxChain: G.maxChain,
            tilesPlaced: G.tilesPlaced, drops: G.drops,
            emptyCells: emptyCells(), boardCount: boardCount(),
            current: queue[0] ? { kind: queue[0].kind, tier: queue[0].tier } : null,
            next: queue.slice(1, 3).map(function (t) { return { kind: t.kind, tier: t.tier }; }),
            fever: { active: feverActive(), meter: G.feverMeter, left: +feverLeft().toFixed(2) },
            undoLeft: G.undoLeft, undoDepth: undoStack.length,
            level: level(), pendingLen: pending.length,
            dragActive: !!drag,
            cursor: { q: cursor.q, r: cursor.r },
            readyVisible: !elReady.hidden,
            pauseVisible: !elPauseOv.hidden,
            overlay: !!frameEl.querySelector('.gm-overlay'),
            fps: fps, alive: alive,
            overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
          };
        },
        start: startGame,
        setNext: function (spec) {
          queue[0] = { kind: spec.kind || 'num', tier: spec.tier || 1 };
          return queue[0];
        },
        setQueue: function (arr) {
          queue = arr.map(function (s) { return { kind: s.kind || 'num', tier: s.tier || 1 }; });
          while (queue.length < 3) queue.push(genTile());
          return queue.slice(0, 3);
        },
        placeAt: function (q, r) { return tryPlace(keyOf(q, r)); },
        setTile: function (q, r, spec) {
          var k = keyOf(q, r);
          if (!isCell(q, r)) return false;
          cells[k] = { kind: spec.kind || 'num', tier: spec.tier || 1, born: G.gameTime, flashUntil: -1 };
          return true;
        },
        clearBoard: function () { cells = {}; pending.length = 0; updateHud(); return true; },
        board: function () {
          var out = [];
          for (var k in cells) {
            if (!cells[k]) continue;
            var c = parseKey(k);
            out.push({ q: c.q, r: c.r, kind: cells[k].kind, tier: cells[k].tier });
          }
          return out;
        },
        fillBoard: function (spec) {
          var s = spec || { kind: 'num', tier: 1 };
          for (var i = 0; i < CELLS.length; i++) {
            cells[CELLS[i].key] = { kind: s.kind || 'num', tier: s.tier || 1, born: G.gameTime, flashUntil: -1 };
          }
          updateHud();
          return boardCount();
        },
        forceFever: function () {
          if (G.phase !== 'run') return false;
          startFever();
          return true;
        },
        setScore: function (n) { G.score = n; updateHud(); return G.score; },
        setMeter: function (n) { G.feverMeter = n; updateHud(); return G.feverMeter; },
        undo: doUndo,
        setPaused: function (b) {
          if (G.phase !== 'run') return G.paused;
          G.paused = !!b;
          lastTs = 0;
          updateHud();
          return G.paused;
        },
        isOver: function () { return G.phase === 'over'; },
        checkOver: function () { afterSettled(); return true; },
        emptyCount: emptyCells,
        getFps: function () { return fps; },
        resolveNow: function (q, r, chain) { resolveMerges(keyOf(q, r), chain || 1); return true; },
        cellOf: function (q, r) { var t = cells[keyOf(q, r)]; return t ? { kind: t.kind, tier: t.tier } : null; }
      }
    };
  }

  /* ============================================================
     카드 프리뷰 (허브 카드 안에서 도는 작은 애니메이션)
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#071120');
    g.addColorStop(0.6, '#04060f');
    g.addColorStop(1, '#120a24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 반짝이는 별
    ctx.fillStyle = '#dfeaff';
    for (var i = 0; i < 14; i++) {
      var bx = ((i * 53.7) % 100) / 100 * w;
      var by = ((i * 91.3) % 100) / 100 * h;
      ctx.globalAlpha = 0.2 + 0.35 * Math.abs(Math.sin(t / 800 + i));
      ctx.fillRect(bx, by, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;

    // 미니 육각 타일 3개가 합쳐지는 연출 (t 기준 순환)
    var cx = w / 2, cy = h * 0.44;
    var R = Math.min(w, h) * 0.085;
    var cyc = (t / 2400) % 1; // 0..1 순환
    var tiles = [
      { dx: -R * 1.05, dy: R * 0.3, v: '2', c: '#6d4bd8' },
      { dx: R * 1.05, dy: R * 0.3, v: '2', c: '#6d4bd8' },
      { dx: 0, dy: -R * 0.95, v: '2', c: '#6d4bd8' }
    ];
    var mergeK = cyc < 0.55 ? 0 : (cyc - 0.55) / 0.45; // 0.55 이후 합쳐짐
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var k = 0; k < tiles.length; k++) {
      var tl = tiles[k];
      var mx = cx + tl.dx * (1 - mergeK);
      var my = cy + tl.dy * (1 - mergeK) + Math.sin(t / 500 + k * 1.7) * 2.5 * (1 - mergeK);
      ctx.globalAlpha = mergeK >= 1 ? 0 : 1;
      hexPathMini(ctx, mx, my, R);
      ctx.fillStyle = tl.c;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 ' + Math.round(R * 0.62) + 'px sans-serif';
      ctx.fillText(tl.v, mx, my);
    }
    // 합쳐진 타일 (4)
    if (mergeK > 0) {
      ctx.globalAlpha = mergeK;
      var sc = 0.7 + 0.3 * mergeK;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      hexPathMini(ctx, 0, 0, R * 1.15);
      ctx.fillStyle = '#a21caf';
      ctx.fill();
      ctx.strokeStyle = '#f0abfc';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '900 ' + Math.round(R * 0.7) + 'px sans-serif';
      ctx.fillText('4', 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
      // 반짝 링
      ctx.strokeStyle = 'rgba(240,171,252,' + (1 - mergeK) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, R * (1.2 + mergeK * 0.9), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 하단 미니 바 (점수 느낌)
    ctx.fillStyle = 'rgba(125,255,212,.9)';
    var bw = w * 0.6;
    ctx.beginPath();
    ctx.roundRect((w - bw) / 2, h * 0.72, bw * (0.35 + 0.6 * Math.abs(Math.sin(t / 1500))), 5, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.font = '700 ' + Math.round(w * 0.055) + 'px sans-serif';
    ctx.fillText('같은 타일 3개를 모아 머지!', w / 2, h * 0.82);

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  function hexPathMini(ctx, x, y, r) {
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = (Math.PI / 180) * (60 * i - 90);
      var px = x + r * Math.cos(a);
      var py = y + r * Math.sin(a);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  GL.register({
    id: 'hexa-merge',
    title: '네온 육각 머지 퍼즐',
    icon: '🧩',
    genre: 'puzzle',
    accent: '#7dffd4',
    badge: '육각 퍼즐',
    isNew: false,
    desc: '육각 퍼즐. 같은 타일 3개를 맞붙여 상위 타일로 머지! 연쇄 체인·피버 타임·폭탄·무지개 타일로 보드를 비워라.',
    keywords: '육각 헥사 머지 퍼즐 합치기 타일 2048 hex merge puzzle',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
