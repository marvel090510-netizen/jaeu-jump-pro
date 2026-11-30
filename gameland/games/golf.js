/* ============================================================
   ⛳ 네온 미니 골프: 9홀 네온 투어 — GameLand 모듈 (v3.1 · 31번째)
   ------------------------------------------------------------
   · 9개 수제 네온 코스 (PAR 27)
     1홀 직선 워밍업 → 2홀 90° 뱅크 샷 → 3홀 움직이는 범퍼
     → 4홀 감속 네온 늪(벙커) → 5홀 부스트 가속 패드 → 6홀 듀얼 워프 포탈
     → 7홀 개폐 레이저 게이트 → 8홀 S자 미로 핀볼 반사 → 9홀 챔피언십 복합
   · 슬링샷 드래그 조준 + 반사 1회 점선 궤적 미리보기
   · 자석 캡처 컵 · 립아웃 · HOLE IN ONE / EAGLE / BIRDIE / PAR / BOGEY 배너
   · 보너스 💎 네온 젬 +50 · 9홀 스코어카드 · localStorage 최고 기록
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U || {
    clamp: function (v, a, b) { return v < a ? a : (v > b ? b : v); },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    rand: function (a, b) { return a + Math.random() * (b - a); },
    randi: function (a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick: function (a) { return a[Math.floor(Math.random() * a.length)]; },
    num: function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); },
    now: function () { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  };
  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,sans-serif";

  /* ============================================================
     세계 좌표 · 물리 상수
     ============================================================ */
  var FW = 620, FH = 900;          // 코스 필드 (월드 단위)
  var R = 9.5;                      // 공 반지름
  var CUP_R = 16.5;                 // 컵 반지름
  var MAXV = 1760;                  // 최대 퍼팅 속도
  var FRIC = 1.05, BUNK_K = 4.4;    // 마찰 · 벙커 감속
  var STOPV = 26;                   // 정지 판정
  var WALL_E = 0.78, BUMP_E = 1.02; // 반발 계수
  var CUP_V = 620;                  // 이 속도 이하만 컵에 빨려 들어감
  var SIM_DT = 1 / 160;             // 고정 물리 스텝 (예측·실제 동일)

  function box(x, y, w, h, a) { return { x: x, y: y, w: w, h: h, a: a || 0 }; }
  function bw() { return [box(0, 0, FW, 16), box(0, FH - 16, FW, 16), box(0, 0, 16, FH), box(FW - 16, 0, 16, FH)]; }
  function gem(x, y) { return { x: x, y: y }; }

  /* ============================================================
     9홀 코스
     ============================================================ */
  var COURSES = [
    /* 1 — 직선 워밍업 */
    {
      name: '직선 워밍업', en: 'WARM UP', par: 2,
      accent: '#5affc8', deep: '#04241c',
      hint: '드래그로 당겨 조준 · 손을 떼면 퍼팅!',
      ball: { x: 310, y: 790 }, cup: { x: 310, y: 165 },
      walls: bw().concat([
        box(60, 430, 170, 26), box(390, 430, 170, 26)
      ]),
      bumpers: [], bunkers: [], boosts: [], lasers: [],
      portals: [],
      gems: [gem(310, 545)]
    },
    /* 2 — 90° 뱅크 샷 */
    {
      name: '90° 뱅크 샷', en: 'BANK SHOT', par: 3,
      accent: '#7ff3ff', deep: '#06243a',
      hint: '오른쪽 벽을 타고 올라가 왼쪽으로 튕겨 보세요',
      ball: { x: 110, y: 790 }, cup: { x: 110, y: 170 },
      walls: bw().concat([
        box(0, 620, 400, 26), box(220, 340, 400, 26)
      ]),
      bumpers: [], bunkers: [], boosts: [], lasers: [],
      portals: [],
      gems: [gem(505, 478), gem(112, 432)]
    },
    /* 3 — 움직이는 범퍼 */
    {
      name: '움직이는 범퍼', en: 'MOVING BUMPERS', par: 3,
      accent: '#ffd166', deep: '#241a04',
      hint: '흔들리는 범퍼의 빈틈을 노리세요',
      ball: { x: 310, y: 800 }, cup: { x: 310, y: 150 },
      walls: bw(),
      bumpers: [
        { x: 310, y: 645, r: 26, ax: 130, sp: 1.10, ph: 0.0 },
        { x: 310, y: 472, r: 30, ax: 0, sp: 0, ph: 0 },
        { x: 310, y: 320, r: 24, ax: 150, sp: 1.60, ph: 1.7 }
      ],
      bunkers: [], boosts: [], lasers: [], portals: [],
      gems: [gem(140, 730), gem(480, 400)]
    },
    /* 4 — 감속 네온 늪 */
    {
      name: '감속 네온 늪', en: 'NEON SWAMP', par: 3,
      accent: '#c48cff', deep: '#1b0c2e',
      hint: '보라 늪은 공을 붙잡아요 · 옆길로 돌아가세요',
      ball: { x: 310, y: 800 }, cup: { x: 310, y: 150 },
      walls: bw().concat([
        box(90, 300, 20, 340), box(510, 300, 20, 340)
      ]),
      bumpers: [], boosts: [], lasers: [], portals: [],
      bunkers: [{ x: 110, y: 380, w: 400, h: 200 }],
      gems: [gem(310, 478)]
    },
    /* 5 — 부스트 가속 패드 */
    {
      name: '부스트 가속 패드', en: 'BOOST PAD', par: 2,
      accent: '#ff8ad8', deep: '#2a0722',
      hint: '민트 화살표 패드에 올리면 확 가속해요',
      ball: { x: 310, y: 820 }, cup: { x: 310, y: 140 },
      walls: bw().concat([
        box(100, 220, 22, 500), box(498, 220, 22, 500)
      ]),
      bumpers: [], bunkers: [], lasers: [], portals: [],
      boosts: [
        { x: 170, y: 556, w: 280, h: 62, dx: 0, dy: -1, acc: 5400, max: 800 },
        { x: 170, y: 398, w: 280, h: 62, dx: 0, dy: -1, acc: 4600, max: 800 }
      ],
      gems: [gem(310, 650)]
    },
    /* 6 — 듀얼 워프 포탈 */
    {
      name: '듀얼 워프 포탈', en: 'WARP GATES', par: 3,
      accent: '#9b6bff', deep: '#150a2e',
      hint: '보라 소용돌이에 들어가면 위쪽으로 순간이동!',
      ball: { x: 310, y: 790 }, cup: { x: 310, y: 150 },
      walls: bw().concat([box(60, 470, 500, 28)]),
      bumpers: [], bunkers: [], boosts: [], lasers: [],
      portals: [
        { x: 310, y: 560, r: 27, to: 1 },
        { x: 310, y: 372, r: 27, to: 0 }
      ],
      gems: [gem(150, 645), gem(520, 300)]
    },
    /* 7 — 개폐 레이저 게이트 */
    {
      name: '개폐 레이저 게이트', en: 'LASER GATES', par: 4,
      accent: '#ff5f7e', deep: '#2c0714',
      hint: '빨간 레이저가 꺼질 때를 기다려 통과하세요',
      ball: { x: 310, y: 780 }, cup: { x: 310, y: 160 },
      walls: bw().concat([
        box(140, 120, 20, 764), box(460, 120, 20, 764)
      ]),
      bumpers: [], bunkers: [], boosts: [], portals: [],
      lasers: [
        { x: 160, y: 588, w: 300, h: 12, period: 2.8, phase: 0.0, duty: 0.5 },
        { x: 160, y: 388, w: 300, h: 12, period: 2.4, phase: 1.1, duty: 0.5 }
      ],
      gems: [gem(310, 690), gem(310, 486)]
    },
    /* 8 — S자 미로 핀볼 반사 */
    {
      name: 'S자 미로 핀볼 반사', en: 'S MAZE PINBALL', par: 3,
      accent: '#3ee7ff', deep: '#05202c',
      hint: 'S자로 꺾이며 올라가요 · 범퍼 반사를 이용!',
      ball: { x: 100, y: 800 }, cup: { x: 520, y: 130 },
      walls: bw().concat([
        box(0, 660, 470, 24), box(150, 480, 470, 24), box(0, 300, 470, 24)
      ]),
      bumpers: [
        { x: 520, y: 560, r: 22, ax: 0, sp: 0, ph: 0 },
        { x: 110, y: 392, r: 22, ax: 0, sp: 0, ph: 0 },
        { x: 330, y: 200, r: 18, ax: 0, sp: 0, ph: 0 }
      ],
      bunkers: [], boosts: [], lasers: [], portals: [],
      gems: [gem(300, 722), gem(524, 214)]
    },
    /* 9 — 챔피언십 복합 */
    {
      name: '챔피언십 복합', en: 'CHAMPIONSHIP', par: 4,
      accent: '#ffd166', deep: '#241a04',
      hint: '레이저 · 범퍼 · 늪 · 좁은 게이트 총집합!',
      ball: { x: 310, y: 840 }, cup: { x: 310, y: 128 },
      walls: bw().concat([
        box(110, 690, 22, 194), box(488, 690, 22, 194),
        box(0, 360, 240, 26), box(380, 360, 240, 26)
      ]),
      bumpers: [
        { x: 310, y: 600, r: 24, ax: 108, sp: 1.35, ph: 0.3 }
      ],
      bunkers: [{ x: 170, y: 470, w: 280, h: 110 }],
      boosts: [], portals: [],
      lasers: [
        { x: 132, y: 712, w: 356, h: 12, period: 3.2, phase: 0, duty: 0.48 }
      ],
      gems: [gem(310, 430), gem(520, 560)]
    }
  ];

  /* ============================================================
     스타일
     ============================================================ */
  var CSS = [
    '#gfWrap{position:relative;display:flex;flex-direction:column;width:100%;height:100%;overflow:hidden;color:#eaf6ff;font-family:' + FONT + ';user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;background:#04070e}',
    '#gfWrap *{box-sizing:border-box}',
    '#gfTop{position:relative;z-index:6;flex:0 0 auto;display:flex;align-items:center;gap:4px;padding:6px 8px;border-bottom:1px solid rgba(120,180,255,.12);background:linear-gradient(180deg,rgba(10,18,34,.97),rgba(5,9,18,.72));overflow:hidden}',
    '.gf-pill{display:inline-flex;align-items:center;gap:3px;padding:4px 7px;border-radius:9px;background:rgba(8,14,28,.8);border:1px solid rgba(120,170,255,.18);font:800 10.5px/1.2 ' + FONT + ';white-space:nowrap;color:#c7defa;font-variant-numeric:tabular-nums}',
    '.gf-pill b{font-weight:900;color:#eaf8ff;font-size:11.5px}',
    '.gf-pill i{font-style:normal;opacity:.55;font-size:9px}',
    '.gf-pill.is-par{border-color:rgba(90,255,200,.3);color:#8ff3d6}',
    '.gf-pill.is-gem{border-color:rgba(196,140,255,.34);color:#d9b8ff}',
    '.gf-pill.is-score{margin-left:auto;border-color:rgba(255,209,102,.34);color:#ffd166}',
    '.gf-ib{margin-left:4px;width:30px;height:29px;flex:0 0 auto;border-radius:9px;border:1px solid rgba(120,170,255,.22);background:rgba(8,14,28,.8);color:#cfe6ff;font-size:13px;line-height:1;cursor:pointer}',
    '#gfStage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;background:radial-gradient(120% 80% at 50% 0%,#0a1526,#04070e 70%)}',
    '#gfCv{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}',
    /* 홀 진행 핍 */
    '#gfPips{position:absolute;left:50%;bottom:3px;transform:translateX(-50%);z-index:5;display:flex;gap:5px;padding:2px 8px;border-radius:9px;background:rgba(5,10,20,.55);border:1px solid rgba(120,170,255,.12);pointer-events:none}',
    '#gfPips i{width:7px;height:7px;border-radius:50%;background:rgba(150,190,255,.22);box-shadow:none;transition:all .2s}',
    '#gfPips i.on{background:#7ff3ff;box-shadow:0 0 8px #3ee7ff}',
    '#gfPips i.now{background:#ffd166;box-shadow:0 0 9px #ffd166;transform:scale(1.24)}',
    /* 배너 */
    '#gfBanner{position:absolute;left:50%;top:6%;transform:translate(-50%,-8px) scale(.9);z-index:9;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 20px;border-radius:15px;background:rgba(5,11,22,.92);border:1px solid rgba(90,255,200,.45);box-shadow:0 0 40px -10px rgba(90,255,200,.9);opacity:0;pointer-events:none;transition:opacity .18s ease,transform .24s cubic-bezier(.2,1.4,.5,1)}',
    '#gfBanner.is-on{opacity:1;transform:translate(-50%,0) scale(1)}',
    '#gfBanner b{font:900 21px/1.05 ' + FONT + ';letter-spacing:.03em;color:#f4fffd;text-shadow:0 0 18px rgba(90,255,200,.85)}',
    '#gfBanner span{font:800 10.5px/1.3 ' + FONT + ';color:#a9e9dc;text-align:center}',
    '#gfBanner.k-ace{border-color:rgba(255,209,102,.7);box-shadow:0 0 50px -10px rgba(255,209,102,.95)}',
    '#gfBanner.k-ace b{color:#fff5d0;text-shadow:0 0 22px rgba(255,209,102,.95)}',
    '#gfBanner.k-ace span{color:#ffe3a3}',
    '#gfBanner.k-eagle{border-color:rgba(196,140,255,.65);box-shadow:0 0 46px -12px rgba(196,140,255,.9)}',
    '#gfBanner.k-eagle b{color:#f0e2ff}',
    '#gfBanner.k-birdie{border-color:rgba(62,231,255,.6)}',
    '#gfBanner.k-birdie b{color:#ddfaff}',
    '#gfBanner.k-bogey{border-color:rgba(255,95,126,.55);box-shadow:0 0 34px -14px rgba(255,95,126,.8)}',
    '#gfBanner.k-bogey b{color:#ffd3dc;font-size:18px}',
    '#gfBanner.k-bogey span{color:#ffb0c0}',
    /* 파워 게이지 */
    '#gfPow{position:absolute;right:9px;bottom:26px;z-index:5;width:12px;height:104px;border-radius:8px;background:rgba(5,10,20,.72);border:1px solid rgba(120,170,255,.2);overflow:hidden;pointer-events:none;opacity:.55;transition:opacity .18s}',
    '#gfPow.is-on{opacity:1}',
    '#gfPow i{position:absolute;left:0;right:0;bottom:0;height:0;border-radius:7px;background:linear-gradient(0deg,#5affc8,#3ee7ff 45%,#ffd166 78%,#ff5f7e);box-shadow:0 0 12px rgba(62,231,255,.8);transition:height .06s linear}',
    '#gfPowTxt{position:absolute;right:16px;bottom:30px;z-index:5;font:900 10px/1 ' + FONT + ';color:#9fe9ff;text-shadow:0 0 8px #04121a;pointer-events:none;opacity:0;transition:opacity .18s}',
    '#gfPowTxt.is-on{opacity:.92}',
    /* 안내 */
    '#gfHint{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);z-index:4;max-width:78%;text-align:center;font:800 9.5px/1.35 ' + FONT + ';color:#9dbcdd;padding:3px 10px;border-radius:8px;background:rgba(4,9,18,.66);pointer-events:none;opacity:.92;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    /* 오버레이 공통 */
    '.gf-ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:12px;background:radial-gradient(120% 90% at 50% 0%,rgba(8,16,32,.86),rgba(3,6,12,.94));backdrop-filter:blur(3px)}',
    '.gf-ov[hidden]{display:none}',
    '.gf-card{width:min(400px,100%);max-height:100%;overflow:auto;padding:16px 16px 14px;border-radius:18px;background:linear-gradient(180deg,rgba(16,26,46,.97),rgba(7,12,24,.98));border:1px solid rgba(120,180,255,.24);box-shadow:0 26px 60px -22px #000,0 0 44px -22px rgba(62,231,255,.7);text-align:center}',
    '.gf-emoji{font-size:30px;line-height:1;display:block;filter:drop-shadow(0 0 14px rgba(90,255,200,.6))}',
    '.gf-card h3{margin:6px 0 2px;font:900 20px/1.15 ' + FONT + ';letter-spacing:-.01em;color:#f2fbff}',
    '.gf-sub{margin:0 0 10px;font:800 10px/1.4 ' + FONT + ';color:#8fb3d6;letter-spacing:.02em}',
    '.gf-rules{display:flex;flex-direction:column;gap:5px;margin:0 0 11px;text-align:left}',
    '.gf-rules p{margin:0;font:700 11px/1.5 ' + FONT + ';color:#c2d8ee;padding:6px 9px;border-radius:9px;background:rgba(9,17,32,.72);border:1px solid rgba(120,170,255,.12)}',
    '.gf-rules b{color:#8ff3d6}',
    '.gf-startbest{display:block;margin:0 0 4px;font:800 11px/1.4 ' + FONT + ';color:#9fb6d6}',
    '.gf-startbest b{color:#ffd166}',
    '.gf-rec{display:block;margin:0 0 10px;font:700 9.5px/1.4 ' + FONT + ';color:#7c93b5}',
    '.gf-btn{display:block;width:100%;padding:11px 12px;border-radius:12px;font:900 13px/1.2 ' + FONT + ';cursor:pointer;border:1px solid rgba(120,180,255,.2);background:rgba(255,255,255,.06);color:#e9f5ff;transition:transform .1s,filter .15s}',
    '.gf-btn:active{transform:scale(.98)}',
    '.gf-btn.is-primary{background:linear-gradient(180deg,#a6ffe6,#4ce0b8);color:#04241c;border-color:rgba(140,255,220,.7);box-shadow:0 12px 26px -14px rgba(90,255,200,.95)}',
    '.gf-btn.is-ghost{background:rgba(255,255,255,.05);color:#cfe2f6}',
    '.gf-btns{display:flex;flex-direction:column;gap:7px;margin-top:10px}',
    '.gf-row2{display:flex;gap:7px}',
    '.gf-keys{margin:9px 0 0;font:700 9px/1.5 ' + FONT + ';color:#6f86a8}',
    /* 스코어카드 */
    '.gf-card.is-wide{width:min(440px,100%)}',
    '.gf-table{width:100%;border-collapse:collapse;margin:4px 0 9px;font-variant-numeric:tabular-nums}',
    '.gf-table th{font:800 8.5px/1 ' + FONT + ';color:#7f9ab9;letter-spacing:.06em;padding:3px 2px;border-bottom:1px solid rgba(120,170,255,.16)}',
    '.gf-table td{font:800 11px/1.2 ' + FONT + ';color:#dcecff;padding:4px 2px;border-bottom:1px solid rgba(120,170,255,.07);text-align:center}',
    '.gf-table td.h{color:#7ff3ff;font-weight:900}',
    '.gf-table td.n{color:#a9bdd8;font-size:8.5px;text-align:left;padding-left:5px}',
    '.gf-table td.p{color:#ffd166}',
    '.gf-table tr.is-ace td.p{color:#5affc8;text-shadow:0 0 10px rgba(90,255,200,.8)}',
    '.gf-table tr.is-bad td.p{color:#ff9fb2}',
    '.gf-totals{display:flex;gap:5px;margin:0 0 8px}',
    '.gf-totals>div{flex:1;padding:6px 3px;border-radius:9px;background:rgba(9,17,32,.8);border:1px solid rgba(120,170,255,.14)}',
    '.gf-totals small{display:block;font:800 8px/1.2 ' + FONT + ';color:#7f9ab9}',
    '.gf-totals b{display:block;margin-top:2px;font:900 15px/1 ' + FONT + ';color:#eaf8ff}',
    '.gf-totals>div.is-hot{border-color:rgba(255,209,102,.45);box-shadow:0 0 18px -8px rgba(255,209,102,.8)}',
    '.gf-totals>div.is-hot b{color:#ffd166}',
    '.gf-reward{display:block;margin:2px 0 4px;font:900 11px/1.4 ' + FONT + ';color:#8ff3d6}',
    '.gf-nowbest{display:block;margin:0 0 6px;font:800 10px/1.4 ' + FONT + ';color:#9fb6d6}',
    '.gf-nowbest b{color:#ffd166}'
  ].join('');

  /* ============================================================
     신스 사운드
     ============================================================ */
  function buildSynth() {
    var actx = null, master = null, closed = false, noiseBuf = null;
    function muted() {
      try { if (window.GameLand && GameLand.state && GameLand.state.sound === false) return true; } catch (e) { }
      return false;
    }
    function ac() {
      if (closed || muted()) return null;
      try {
        if (!actx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          actx = new AC();
          master = actx.createGain();
          master.gain.value = 0.32;
          master.connect(actx.destination);
        }
        if (actx.state === 'suspended') { var pr = actx.resume(); if (pr && pr.catch) pr.catch(function () { }); }
        return actx;
      } catch (e) { actx = null; return null; }
    }
    function tone(o) {
      var c = ac(); if (!c) return;
      try {
        var t0 = c.currentTime + (o.delay || 0);
        var dur = o.dur || 0.12;
        var osc = c.createOscillator(), g = c.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(Math.max(20, o.freq || 440), t0);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
        var peak = (o.gain == null ? 0.14 : o.gain);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g); g.connect(master);
        osc.start(t0); osc.stop(t0 + dur + 0.04);
      } catch (e) { }
    }
    function noise(o) {
      var c = ac(); if (!c) return;
      try {
        if (!noiseBuf) {
          var len = Math.floor(c.sampleRate * 0.6);
          noiseBuf = c.createBuffer(1, len, c.sampleRate);
          var d = noiseBuf.getChannelData(0);
          for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        }
        var t0 = c.currentTime + (o.delay || 0);
        var src = c.createBufferSource();
        src.buffer = noiseBuf;
        var f = c.createBiquadFilter();
        f.type = o.filter || 'bandpass';
        f.frequency.setValueAtTime(o.freq || 1200, t0);
        if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.to), t0 + (o.dur || 0.14));
        f.Q.value = o.q == null ? 1 : o.q;
        var g = c.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.18 : o.gain, t0 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.14));
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t0); src.stop(t0 + (o.dur || 0.14) + 0.03);
      } catch (e) { }
    }
    return {
      unlock: function () { ac(); },
      putt: function (p) {
        noise({ freq: 720 + p * 500, to: 260, dur: 0.075, gain: 0.14 + p * 0.1, q: 1.6 });
        tone({ freq: 240 + p * 160, to: 150, dur: 0.08, type: 'triangle', gain: 0.1 + p * 0.06 });
      },
      wall: function (v) {
        var k = Math.min(1, v / 900);
        tone({ freq: 900 + k * 500, to: 460, dur: 0.055, type: 'square', gain: 0.035 + k * 0.035 });
        noise({ freq: 2000 + k * 800, to: 700, dur: 0.05, gain: 0.03 + k * 0.04, q: 2.4 });
      },
      bumper: function () {
        tone({ freq: 1320, to: 760, dur: 0.09, type: 'triangle', gain: 0.09 });
        tone({ freq: 2120, dur: 0.05, type: 'sine', gain: 0.05, delay: 0.02 });
      },
      boost: function () {
        noise({ freq: 420, to: 2800, dur: 0.24, gain: 0.11, q: 1.4 });
        tone({ freq: 320, to: 1180, dur: 0.22, type: 'sawtooth', gain: 0.05 });
      },
      warp: function () {
        tone({ freq: 260, to: 1400, dur: 0.16, type: 'sine', gain: 0.1 });
        tone({ freq: 1400, to: 320, dur: 0.2, type: 'triangle', gain: 0.07, delay: 0.12 });
        noise({ freq: 900, to: 3200, dur: 0.24, gain: 0.05, q: 1.8 });
      },
      swamp: function () {
        noise({ freq: 320, to: 120, dur: 0.2, gain: 0.06, filter: 'lowpass', q: 1.2 });
        tone({ freq: 120, to: 76, dur: 0.22, type: 'sine', gain: 0.05 });
      },
      gem: function () {
        [1046, 1318, 1568, 2093].forEach(function (f, i) {
          tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.1, delay: i * 0.045 });
        });
      },
      lip: function () {
        tone({ freq: 620, to: 380, dur: 0.1, type: 'square', gain: 0.07 });
        noise({ freq: 1400, to: 600, dur: 0.1, gain: 0.05, q: 2 });
      },
      cup: function (kind) {
        tone({ freq: 900, to: 1400, dur: 0.07, type: 'sine', gain: 0.14 });
        var seq = kind === 'ace' ? [784, 988, 1175, 1568, 1976] : (kind === 'eagle' ? [659, 880, 1046, 1318] : [523, 659, 784, 1046]);
        seq.forEach(function (f, i) {
          tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.13, delay: 0.1 + i * 0.075 });
        });
        if (kind === 'ace' || kind === 'eagle') {
          tone({ freq: 2093, dur: 0.6, type: 'sine', gain: 0.08, delay: 0.5 });
        }
      },
      card: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) {
          tone({ freq: f, dur: 0.4, type: 'triangle', gain: 0.12, delay: i * 0.1 });
        });
      },
      click: function () { tone({ freq: 560, to: 680, dur: 0.05, type: 'triangle', gain: 0.07 }); },
      close: function () {
        closed = true;
        try { if (master) master.disconnect(); } catch (e) { }
        try { if (actx && actx.close) actx.close(); } catch (e) { }
        actx = null; master = null;
      }
    };
  }

  /* ============================================================
     코스 진행 · 점수
     ============================================================ */
  function shotName(strokes, par) {
    if (strokes === 1) return { k: 'ace', t: 'HOLE IN ONE', s: '에이스! 완벽한 한 방 🔥' };
    var d = strokes - par;
    if (d <= -2) return { k: 'eagle', t: 'EAGLE', s: '이글! 파보다 ' + (-d) + '타 적어요' };
    if (d === -1) return { k: 'birdie', t: 'BIRDIE', s: '버디! 기분 좋은 언더파' };
    if (d === 0) return { k: 'par', t: 'PAR', s: '파 세이브 · 깔끔해요' };
    if (d === 1) return { k: 'bogey', t: 'BOGEY', s: '한 타 아쉬워요' };
    if (d === 2) return { k: 'bogey', t: 'DOUBLE BOGEY', s: '다음 홀은 더 짧게' };
    return { k: 'bogey', t: '+' + d + ' OVER', s: '다음 홀에서 만회해요' };
  }
  function holePoints(strokes, par, gems) {
    var p = 100 + gems * 50;
    var d = strokes - par;
    if (d < 0) p += Math.min(3, -d) * 70;
    if (strokes === 1) p += 130;
    if (d > 0) p -= Math.min(4, d) * 18;
    return Math.max(20, Math.round(p));
  }

  /* ============================================================
     create
     ============================================================ */
  function create(root, api) {
    api = api || {};
    var SND = buildSynth();

    /* -------- 통산 -------- */
    var LS = 'jaeu.gameland.golf.v1';
    var store = { best: 0, bestStrokes: 0, plays: 0, aces: 0, gems: 0, cleared: 0 };
    try {
      var raw = localStorage.getItem(LS);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Math.max(0, Number(so.best) || 0);
          store.bestStrokes = Math.max(0, Number(so.bestStrokes) || 0);
          store.plays = Math.max(0, Number(so.plays) || 0);
          store.aces = Math.max(0, Number(so.aces) || 0);
          store.gems = Math.max(0, Number(so.gems) || 0);
          store.cleared = Math.max(0, Number(so.cleared) || 0);
        }
      }
    } catch (e) { }
    function saveStore() { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { } }

    /* -------- 상태 -------- */
    var PAR_TOTAL = COURSES.reduce(function (a, c) { return a + c.par; }, 0);
    var G = {
      phase: 'start',          // start | aim | roll | out | card
      paused: false,
      hole: 0,
      course: COURSES[0],
      ball: { x: 0, y: 0, vx: 0, vy: 0 },
      strokes: 0,
      score: 0,
      gems: 0,
      holeGems: 0,
      card: [],
      trail: [],
      parts: [],
      rings: [],
      floaters: [],
      t: 0,
      rollT: 0,
      outT: 0,
      outDur: 2.0,
      aim: { active: false, sx: 0, sy: 0, px: 0, py: 0, kb: false, ang: -Math.PI / 2, power: 0.42 },
      portalCd: 0,
      wallSndT: 0,
      inBunker: false,
      lipT: 0,
      flagK: 0,
      startT: 0,
      cleared: 0,
      predict: null,
      bannerT: 0
    };

    /* -------- DOM -------- */
    root.textContent = '';
    var wrap = document.createElement('div');
    wrap.id = 'gfWrap';
    wrap.innerHTML =
      '<style>' + CSS + '</style>' +
      '<div id="gfTop">' +
        '<span class="gf-pill">HOLE <b id="gfHole">1</b><i>/9</i></span>' +
        '<span class="gf-pill is-par">PAR <b id="gfPar">2</b></span>' +
        '<span class="gf-pill">타수 <b id="gfStrokes">0</b></span>' +
        '<span class="gf-pill is-score">🏆 <b id="gfScore">0</b></span>' +
        '<span class="gf-pill is-gem">💎 <b id="gfGems">0</b></span>' +
        '<button class="gf-ib" id="gfPause" type="button" aria-label="일시정지">⏸</button>' +
      '</div>' +
      '<div id="gfStage">' +
        '<canvas id="gfCv" aria-label="네온 미니 골프 코스"></canvas>' +
        '<div id="gfPips"></div>' +
        '<div id="gfBanner"><b id="gfBannerT"></b><span id="gfBannerS"></span></div>' +
        '<div id="gfPow"><i id="gfPowFill"></i></div>' +
        '<div id="gfPowTxt">0%</div>' +
        '<div id="gfHint">드래그로 당겨 조준 · 손을 떼면 퍼팅!</div>' +
      '</div>' +
      '<div class="gf-ov" id="gfStart">' +
        '<div class="gf-card">' +
          '<span class="gf-emoji">⛳</span>' +
          '<h3>네온 미니 골프</h3>' +
          '<p class="gf-sub">9홀 네온 투어 · PAR ' + PAR_TOTAL + ' · 31번째 미니게임</p>' +
          '<div class="gf-rules">' +
            '<p>👆 <b>공을 뒤로 당겼다 놓으면</b> 퍼팅! 당긴 방향의 <b>반대</b>로 날아가요.</p>' +
            '<p>🎯 점선은 <b>벽 반사 1회까지</b> 미리 보여 주는 궤적이에요.</p>' +
            '<p>💎 스치는 <b>네온 젬 +50점</b> · 느리게 들어가면 컵이 <b>자석처럼</b> 빨아들여요.</p>' +
          '</div>' +
          '<span class="gf-startbest">🏆 최고 <b id="gfStartBest">0점</b></span>' +
          '<span class="gf-rec" id="gfStartRec">에이스 0 · 완주 0회 · 젬 0</span>' +
          '<button class="gf-btn is-primary" id="gfStartBtn" type="button">⛳ 티샷 시작</button>' +
          '<p class="gf-keys">드래그 퍼팅 · ←→ 각도 · ↑↓ 파워 · Space 샷 · R 리셋 · P 일시정지</p>' +
        '</div>' +
      '</div>' +
      '<div class="gf-ov" id="gfPauseOv" hidden>' +
        '<div class="gf-card">' +
          '<span class="gf-emoji">⏸</span>' +
          '<h3>일시정지</h3>' +
          '<p class="gf-sub">잠깐 숨 고르는 중</p>' +
          '<div class="gf-btns">' +
            '<button class="gf-btn is-primary" id="gfResume" type="button">▶ 계속하기</button>' +
            '<div class="gf-row2">' +
              '<button class="gf-btn is-ghost" id="gfRestart" type="button">🔄 처음부터</button>' +
              '<button class="gf-btn is-ghost" id="gfHome1" type="button">🏠 포털</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="gf-ov" id="gfCardOv" hidden>' +
        '<div class="gf-card is-wide">' +
          '<span class="gf-emoji">🏁</span>' +
          '<h3>9홀 스코어카드</h3>' +
          '<p class="gf-sub" id="gfCardSub">PAR ' + PAR_TOTAL + ' 네온 투어 완주</p>' +
          '<table class="gf-table" id="gfTable"></table>' +
          '<div class="gf-totals">' +
            '<div><small>총 타수</small><b id="gfTotStrokes">0</b></div>' +
            '<div><small>PAR 대비</small><b id="gfTotVs">0</b></div>' +
            '<div class="is-hot"><small>총점</small><b id="gfTotScore">0</b></div>' +
            '<div><small>💎 젬</small><b id="gfTotGems">0</b></div>' +
          '</div>' +
          '<span class="gf-reward" id="gfReward"></span>' +
          '<span class="gf-nowbest" id="gfNowBest"></span>' +
          '<div class="gf-btns">' +
            '<button class="gf-btn is-primary" id="gfAgain" type="button">🔁 다시 도전</button>' +
            '<button class="gf-btn is-ghost" id="gfHome2" type="button">🏠 포털로</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    root.appendChild(wrap);

    var stageEl = wrap.querySelector('#gfStage');
    var cv = wrap.querySelector('#gfCv');
    var ctx = cv.getContext('2d');
    var elHole = wrap.querySelector('#gfHole');
    var elPar = wrap.querySelector('#gfPar');
    var elStrokes = wrap.querySelector('#gfStrokes');
    var elScore = wrap.querySelector('#gfScore');
    var elGems = wrap.querySelector('#gfGems');
    var elPips = wrap.querySelector('#gfPips');
    var elBanner = wrap.querySelector('#gfBanner');
    var elBannerT = wrap.querySelector('#gfBannerT');
    var elBannerS = wrap.querySelector('#gfBannerS');
    var elPow = wrap.querySelector('#gfPow');
    var elPowFill = wrap.querySelector('#gfPowFill');
    var elPowTxt = wrap.querySelector('#gfPowTxt');
    var elHint = wrap.querySelector('#gfHint');
    var elStart = wrap.querySelector('#gfStart');
    var elStartBest = wrap.querySelector('#gfStartBest');
    var elStartRec = wrap.querySelector('#gfStartRec');
    var elPauseOv = wrap.querySelector('#gfPauseOv');
    var elCardOv = wrap.querySelector('#gfCardOv');
    var elTable = wrap.querySelector('#gfTable');
    var elCardSub = wrap.querySelector('#gfCardSub');

    var W = 300, H = 300, s = 1, ox = 0, oy = 0, dpr = 1, pullMax = 130;
    var alive = true, raf = 0, lastTs = 0;

    /* -------- 레이아웃 -------- */
    function layout() {
      var rect = stageEl.getBoundingClientRect();
      W = Math.max(200, rect.width || 300);
      H = Math.max(200, rect.height || 300);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(W * dpr));
      cv.height = Math.max(1, Math.round(H * dpr));
      cv.style.width = W + 'px';
      cv.style.height = H + 'px';
      var padX = Math.min(12, W * 0.018), padY = Math.min(16, H * 0.022);
      s = Math.min((W - padX * 2) / FW, (H - padY * 2) / FH);
      if (!isFinite(s) || s <= 0) s = 0.3;
      ox = (W - FW * s) / 2;
      oy = (H - FH * s) / 2;
      pullMax = Math.max(64, Math.min(150, Math.min(W, H) * 0.30));
      try {
        var marginR0 = W - (ox + FW * s);
        var showMeter = marginR0 >= 40;
        elPow.style.display = showMeter ? '' : 'none';
        elPowTxt.style.display = showMeter ? '' : 'none';
        var rightM = Math.max(6, marginR0 - 24);
        elPow.style.right = rightM + 'px';
        elPowTxt.style.right = (rightM + 18) + 'px';
      } catch (err) { }
    }
    function toWorld(px, py) { return { x: (px - ox) / s, y: (py - oy) / s }; }
    function toScreen(x, y) { return { x: ox + x * s, y: oy + y * s }; }

    /* -------- 레이저 -------- */
    function laserOpen(l, t) {
      var ph = (t / l.period) + (l.phase || 0);
      var f = ph - Math.floor(ph);
      return f >= (l.duty == null ? 0.5 : l.duty);
    }
    function laserWallRect(l) { return l._wr || (l._wr = box(l.x, l.y - l.h / 2, l.w, l.h)); }

    var wallBuf = [];
    function activeWalls(t) {
      wallBuf.length = 0;
      var ws = G.course.walls, i;
      for (i = 0; i < ws.length; i++) wallBuf.push(ws[i]);
      var ls = G.course.lasers;
      if (ls) for (i = 0; i < ls.length; i++) if (!laserOpen(ls[i], t)) wallBuf.push(laserWallRect(ls[i]));
      return wallBuf;
    }

    /* -------- 물리: 벽 충돌 -------- */
    function resolveWall(b, w) {
      var hw = w.w / 2, hh = w.h / 2;
      var cx = w.x + hw, cy = w.y + hh;
      var ca = w.a ? Math.cos(w.a) : 1, sa = w.a ? Math.sin(w.a) : 0;
      var dx = b.x - cx, dy = b.y - cy;
      var lx = dx * ca + dy * sa;
      var ly = -dx * sa + dy * ca;
      var qx = lx < -hw ? -hw : (lx > hw ? hw : lx);
      var qy = ly < -hh ? -hh : (ly > hh ? hh : ly);
      var ex = lx - qx, ey = ly - qy;
      var d2 = ex * ex + ey * ey;
      if (d2 > R * R - 1e-7) return null;
      var nx, ny, pen;
      if (d2 > 1e-9) {
        var d = Math.sqrt(d2);
        nx = ex / d; ny = ey / d; pen = R - d;
      } else {
        var px = hw - Math.abs(lx), py = hh - Math.abs(ly);
        if (px <= py) { nx = lx >= 0 ? 1 : -1; ny = 0; pen = R + px; }
        else { nx = 0; ny = ly >= 0 ? 1 : -1; pen = R + py; }
      }
      var wx = nx * ca - ny * sa, wy = nx * sa + ny * ca;
      b.x += wx * pen; b.y += wy * pen;
      var vn = b.vx * wx + b.vy * wy;
      if (vn < 0) {
        b.vx -= (1 + WALL_E) * vn * wx;
        b.vy -= (1 + WALL_E) * vn * wy;
        b.vx *= 0.985; b.vy *= 0.985;
        return { nx: wx, ny: wy, speed: -vn };
      }
      return { nx: wx, ny: wy, speed: 0 };
    }

    /* -------- 물리: 범퍼 -------- */
    function bumperPos(bp, t) {
      var x = bp.x, y = bp.y;
      if (bp.ax) x += Math.sin(t * bp.sp + (bp.ph || 0)) * bp.ax;
      if (bp.ay) y += Math.cos(t * bp.sp * 0.85 + (bp.ph || 0) * 1.3) * bp.ay;
      return { x: x, y: y };
    }
    function resolveBumper(b, bp, pos) {
      var dx = b.x - pos.x, dy = b.y - pos.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      var rr = bp.r + R;
      if (d > rr || d < 1e-6) return null;
      var nx = dx / d, ny = dy / d;
      b.x = pos.x + nx * rr; b.y = pos.y + ny * rr;
      var vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + BUMP_E) * vn * nx;
        b.vy -= (1 + BUMP_E) * vn * ny;
      }
      b.vx += nx * 150; b.vy += ny * 150;
      return { nx: nx, ny: ny, speed: Math.abs(vn) };
    }

    /* -------- 물리 스텝 -------- */
    function bodyStep(b, dt, walls, t, opts) {
      var ev = { wall: 0, bumper: 0, boost: false, portal: -1, bunker: false };
      var c = G.course, i;

      /* 부스트 패드 */
      var bo = c.boosts;
      if (bo) {
        for (i = 0; i < bo.length; i++) {
          var p = bo[i];
          if (b.x > p.x && b.x < p.x + p.w && b.y > p.y && b.y < p.y + p.h) {
            var bmax = p.max == null ? 950 : p.max;
            if (speedOf(b) < bmax) {
              b.vx += p.dx * p.acc * dt;
              b.vy += p.dy * p.acc * dt;
              var bs = speedOf(b);
              if (bs > bmax) { b.vx *= bmax / bs; b.vy *= bmax / bs; }
            }
            ev.boost = true;
          }
        }
      }
      /* 벙커 */
      var bk = c.bunkers;
      if (bk) {
        for (i = 0; i < bk.length; i++) {
          var z = bk[i];
          if (b.x > z.x && b.x < z.x + z.w && b.y > z.y && b.y < z.y + z.h) { ev.bunker = true; break; }
        }
      }
      /* 포탈 */
      var pt = c.portals;
      if (pt && !opts.noPortal && G.portalCd <= 0) {
        for (i = 0; i < pt.length; i++) {
          var o = pt[i];
          var dx = b.x - o.x, dy = b.y - o.y;
          if (dx * dx + dy * dy < o.r * o.r) {
            var dest = pt[o.to];
            b.x = dest.x; b.y = dest.y;
            ev.portal = i;
            if (!opts.sim) G.portalCd = 0.4;
            break;
          }
        }
      }
      var damp = Math.exp(-(ev.bunker ? BUNK_K : FRIC) * dt);
      b.vx *= damp; b.vy *= damp;
      b.x += b.vx * dt; b.y += b.vy * dt;

      /* 벽 */
      for (i = 0; i < walls.length; i++) {
        var h = resolveWall(b, walls[i]);
        if (h && h.speed > 30 && h.speed > ev.wall) ev.wall = h.speed;
      }
      /* 범퍼 */
      var bps = c.bumpers;
      if (bps) {
        for (i = 0; i < bps.length; i++) {
          var hit = resolveBumper(b, bps[i], bumperPos(bps[i], t));
          if (hit && hit.speed > ev.bumper) ev.bumper = hit.speed;
        }
      }
      return ev;
    }

    function speedOf(b) { return Math.sqrt(b.vx * b.vx + b.vy * b.vy); }

    /* -------- 궤적 예측 (반사 1회까지) -------- */
    function predict(dx, dy, power) {
      var b = { x: G.ball.x, y: G.ball.y, vx: dx * power * MAXV, vy: dy * power * MAXV };
      var pts = [{ x: b.x, y: b.y }];
      var dt = SIM_DT, bounces = 0, bounceAt = null, sink = false;
      var cap = 520 + power * 460;
      var travelled = 0, px = b.x, py = b.y, i;
      var t0 = G.t;
      for (i = 0; i < 720; i++) {
        var tt = t0 + i * dt;
        var ev = bodyStep(b, dt, activeWalls(tt), tt, { sim: true, noPortal: false });
        var dd = Math.sqrt((b.x - px) * (b.x - px) + (b.y - py) * (b.y - py));
        travelled += dd; px = b.x; py = b.y;
        if (i % 3 === 0) pts.push({ x: b.x, y: b.y });
        if (ev.wall > 40 || ev.bumper > 40) {
          bounces++;
          if (!bounceAt) { bounceAt = { x: b.x, y: b.y }; }
        }
        if (ev.portal >= 0) { pts.push({ x: b.x, y: b.y }); }
        var cd = Math.sqrt((b.x - G.course.cup.x) * (b.x - G.course.cup.x) + (b.y - G.course.cup.y) * (b.y - G.course.cup.y));
        if (cd < CUP_R * 0.95 && speedOf(b) < CUP_V) { sink = true; pts.push({ x: b.x, y: b.y }); break; }
        if (speedOf(b) < STOPV) break;
        if (travelled > cap && bounces >= 1) break;
        if (travelled > cap * 1.9) break;
      }
      return { pts: pts, bounce: bounceAt, sink: sink, len: travelled };
    }

    /* -------- 조준 벡터 -------- */
    function aimVec() {
      if (G.phase !== 'aim' || G.paused) return null;
      if (G.aim.active) {
        var dx = G.aim.sx - G.aim.px, dy = G.aim.sy - G.aim.py;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d < 3) return null;
        return { dx: dx / d, dy: dy / d, power: Math.min(1, d / pullMax), pull: d };
      }
      if (G.aim.kb) {
        return { dx: Math.cos(G.aim.ang), dy: Math.sin(G.aim.ang), power: G.aim.power, pull: G.aim.power * pullMax };
      }
      return null;
    }

    /* -------- 흐름 -------- */
    function updateHud() {
      var c = G.course;
      elHole.textContent = String(G.hole + 1);
      elPar.textContent = String(c.par);
      elStrokes.textContent = String(G.strokes);
      elScore.textContent = U.num(G.score);
      elGems.textContent = String(G.gems);
      elHint.textContent = c.hint || '';
      var html = '';
      for (var i = 0; i < COURSES.length; i++) {
        var cls = i < G.card.length ? 'on' : (i === G.hole ? 'now' : '');
        html += '<i class="' + cls + '"></i>';
      }
      elPips.innerHTML = html;
    }

    function showBanner(t, sub, kind, dur) {
      elBanner.className = 'k-' + (kind || 'par');
      elBannerT.textContent = t;
      elBannerS.textContent = sub || '';
      void elBanner.offsetWidth;
      elBanner.className = 'is-on k-' + (kind || 'par');
      G.bannerT = (dur || 1500) / 1000;
    }
    function hideBanner() { elBanner.className = 'k-' + (G.lastKind || 'par'); }

    function setupHole() {
      var c = COURSES[G.hole];
      G.course = c;
      G.strokes = 0;
      G.holeGems = 0;
      G.ball.x = c.ball.x; G.ball.y = c.ball.y;
      G.ball.vx = 0; G.ball.vy = 0;
      G.trail.length = 0;
      G.aim.active = false; G.aim.kb = false;
      G.aim.ang = -Math.PI / 2; G.aim.power = 0.42;
      G.portalCd = 0;
      G.lipT = 0; G.flagK = 0; G.rollT = 0; G.acc = 0;
      G.phase = 'aim';
      G.paused = false;
      elPauseOv.hidden = true;
      G.predict = null;
      G.parts.length = 0; G.rings.length = 0; G.floaters.length = 0;
      updateHud();
      showBanner('HOLE ' + (G.hole + 1), c.name + ' · PAR ' + c.par, 'par', 1250);
    }

    function startRound() {
      G.hole = 0;
      G.card = [];
      G.score = 0;
      G.gems = 0;
      G.cleared = 0;
      elStart.hidden = true;
      elCardOv.hidden = true;
      elPauseOv.hidden = true;
      store.plays += 1; saveStore();
      api.addPlay && api.addPlay();
      setupHole();
      SND.unlock();
      SND.click();
    }

    function putt(dx, dy, power) {
      if (G.phase !== 'aim' || G.paused) return false;
      var p = U.clamp(power, 0.04, 1);
      G.ball.vx = dx * p * MAXV;
      G.ball.vy = dy * p * MAXV;
      G.strokes += 1;
      G.phase = 'roll';
      G.rollT = 0;
      G.acc = 0;
      G.aim.kb = false;
      G.aim.active = false;
      G.trail.length = 0;
      G.predict = null;
      updateHud();
      SND.putt(p);
      return true;
    }

    function lipOut(nx, ny, v) {
      var b = G.ball;
      var k = 0.55;
      var vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= (1 + k) * vn * nx;
        b.vy -= (1 + k) * vn * ny;
      }
      b.vx *= 0.72; b.vy *= 0.72;
      G.lipT = 0.42;
      G.lipCount = (G.lipCount || 0) + 1;
      if (G.wallSndT <= 0) { SND.lip(); G.wallSndT = 0.12; }
      addRing(G.course.cup.x, G.course.cup.y, CUP_R, CUP_R * 2.6, '#ff8fa4');
      addFloater(G.course.cup.x, G.course.cup.y - 22, 'LIP OUT!', '#ff9fb2');
    }

    function sink() {
      if (G.phase !== 'roll' && G.phase !== 'aim') return;
      var c = G.course;
      var res = shotName(G.strokes, c.par);
      var pts = holePoints(G.strokes, c.par, G.holeGems);
      G.score += pts;
      G.cleared += 1;
      G.card.push({ par: c.par, strokes: G.strokes, points: pts, name: res.t, gems: G.holeGems });
      if (G.strokes === 1) store.aces += 1;
      G.flagK = 0.0001;
      addRing(c.cup.x, c.cup.y, CUP_R, CUP_R * 5, '#5affc8');
      addRing(c.cup.x, c.cup.y, CUP_R, CUP_R * 3.2, '#ffd166');
      confetti(c.cup.x, c.cup.y, res.k === 'ace' ? 46 : 26);
      showBanner(res.t, '+' + pts + '점 · ' + res.s, res.k, 1750);
      G.lastKind = res.k;
      SND.cup(res.k);
      if (res.k === 'ace') SFX2.big();
      G.phase = 'out';
      G.outT = 0;
      G.outDur = res.k === 'ace' ? 2.4 : 2.0;
      G.ball.vx = 0; G.ball.vy = 0;
      G.ball.x = c.cup.x; G.ball.y = c.cup.y;
      updateHud();
    }

    var SFX2 = {
      big: function () {
        addRing(G.course.cup.x, G.course.cup.y, CUP_R, CUP_R * 8, '#ffd166');
        confetti(G.course.cup.x, G.course.cup.y, 50);
      }
    };

    function nextHole() {
      G.hole += 1;
      if (G.hole >= COURSES.length) { finishRound(); return; }
      setupHole();
    }

    function finishRound() {
      G.phase = 'card';
      G.paused = false;
      hideBanner();
      elBanner.className = 'k-par';
      var totStrokes = 0, totPts = 0, totGems = 0, i;
      for (i = 0; i < G.card.length; i++) {
        totStrokes += G.card[i].strokes;
        totPts += G.card[i].points;
        totGems += G.card[i].gems;
      }
      var rows = '<tr><th>홀</th><th>PAR</th><th>타수</th><th>결과</th><th>점수</th></tr>';
      for (i = 0; i < G.card.length; i++) {
        var r = G.card[i];
        var vs = r.strokes - r.par;
        var vsTxt = vs === 0 ? 'E' : (vs > 0 ? '+' + vs : String(vs));
        var cls = r.strokes === 1 ? 'is-ace' : (vs >= 2 ? 'is-bad' : '');
        rows += '<tr class="' + cls + '">' +
          '<td class="h">' + (i + 1) + '</td>' +
          '<td>' + r.par + '</td>' +
          '<td>' + r.strokes + ' <small style="opacity:.55">(' + vsTxt + ')</small></td>' +
          '<td class="n">' + r.name + (r.gems ? ' 💎' + r.gems : '') + '</td>' +
          '<td class="p">' + r.points + '</td>' +
          '</tr>';
      }
      elTable.innerHTML = rows;
      wrap.querySelector('#gfTotStrokes').textContent = String(totStrokes);
      var vsAll = totStrokes - PAR_TOTAL;
      wrap.querySelector('#gfTotVs').textContent = vsAll === 0 ? 'E' : (vsAll > 0 ? '+' + vsAll : String(vsAll));
      wrap.querySelector('#gfTotScore').textContent = U.num(totPts);
      wrap.querySelector('#gfTotGems').textContent = String(totGems);
      elCardSub.textContent = 'PAR ' + PAR_TOTAL + ' 네온 투어 완주 · ' + (vsAll <= -6 ? '언더파 마스터' : vsAll <= 0 ? '파 플레이어' : '투어 도전자');

      G.score = totPts;
      G.gems = totGems;
      store.gems += totGems;
      store.cleared += 1;
      var isBest = totPts > store.best;
      if (isBest) { store.best = totPts; store.bestStrokes = totStrokes; }
      saveStore();

      api.setBest && api.setBest(totPts);
      var coins = U.clamp(Math.round(totPts / 95) + G.cleared * 2, 1, 40);
      wrap.querySelector('#gfReward').textContent = '🪙 +' + coins + ' 코인';
      wrap.querySelector('#gfNowBest').innerHTML = isBest
        ? '🎉 <b>신기록!</b> 최고 기록 ' + U.num(totPts) + '점'
        : '🏆 최고 기록 <b>' + U.num(store.best) + '점</b>' + (store.bestStrokes ? ' · 최소 타수 ' + store.bestStrokes : '');
      elCardOv.hidden = false;
      updateHud();
      SND.card();
      api.addCoins && api.addCoins(coins, '네온 미니 골프 점수');
    }

    /* -------- 이펙트 -------- */
    function addRing(x, y, r0, r1, color) {
      G.rings.push({ x: x, y: y, r0: r0, r1: r1, color: color, life: 0, ttl: 0.6 });
      if (G.rings.length > 24) G.rings.shift();
    }
    function addFloater(x, y, txt, color) {
      G.floaters.push({ x: x, y: y, txt: txt, color: color || '#eaf8ff', life: 0, ttl: 1.1 });
      if (G.floaters.length > 14) G.floaters.shift();
    }
    function confetti(x, y, n) {
      var cols = ['#5affc8', '#3ee7ff', '#ffd166', '#ff8ad8', '#c48cff', '#ffffff'];
      for (var i = 0; i < n; i++) {
        var a = U.rand(-Math.PI, 0), sp = U.rand(120, 460);
        G.parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, ttl: U.rand(0.7, 1.5), size: U.rand(2, 5),
          color: cols[(Math.random() * cols.length) | 0],
          rot: U.rand(0, 6.28), spin: U.rand(-9, 9)
        });
      }
      if (G.parts.length > 220) G.parts.splice(0, G.parts.length - 220);
    }

    /* ============================================================
       업데이트
       ============================================================ */
    function update(dt) {
      G.t += dt;
      if (G.bannerT > 0) {
        G.bannerT -= dt;
        if (G.bannerT <= 0) { hideBanner(); elBanner.className = 'k-' + (G.lastKind || 'par'); }
      }
      if (G.portalCd > 0) G.portalCd -= dt;
      if (G.wallSndT > 0) G.wallSndT -= dt;
      if (G.lipT > 0) G.lipT -= dt;
      if (G.flagK > 0) G.flagK = Math.min(1, G.flagK + dt * 2.6);

      /* 이펙트 */
      var i;
      for (i = G.parts.length - 1; i >= 0; i--) {
        var p = G.parts[i];
        p.life += dt;
        if (p.life >= p.ttl) { G.parts.splice(i, 1); continue; }
        p.vy += 620 * dt;
        p.vx *= Math.pow(0.965, dt * 60);
        p.vy *= Math.pow(0.965, dt * 60);
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.spin * dt;
      }
      for (i = G.rings.length - 1; i >= 0; i--) {
        var rg = G.rings[i];
        rg.life += dt;
        if (rg.life >= rg.ttl) G.rings.splice(i, 1);
      }
      for (i = G.floaters.length - 1; i >= 0; i--) {
        var fl = G.floaters[i];
        fl.life += dt; fl.y -= 34 * dt;
        if (fl.life >= fl.ttl) G.floaters.splice(i, 1);
      }

      if (G.phase === 'out') {
        G.outT += dt;
        if (G.outT >= G.outDur) nextHole();
        return;
      }
      if (G.phase !== 'roll') return;

      /* 롤링 — 예측과 동일한 고정 스텝(SIM_DT)으로 적분 */
      G.rollT += dt;
      G.acc = (G.acc || 0) + dt;
      var guard = 0;
      var lastEv = null;
      while (G.acc >= SIM_DT && guard < 24) {
        G.acc -= SIM_DT;
        guard++;
        var sub = SIM_DT;
        var ev = bodyStep(G.ball, sub, activeWalls(G.t), G.t, {});
        if (ev.wall > 40 || ev.bumper > 40) lastEv = ev;
        if (ev.portal >= 0) {
          SND.warp();
          addRing(G.ball.x, G.ball.y, 6, 44, '#c48cff');
          addRing(G.ball.x, G.ball.y, 6, 26, '#ffffff');
          G.trail.length = 0;
        }
        if (ev.boost && G.boostSnd !== true) { SND.boost(); G.boostSnd = true; }
        /* 컵 */
        var c = G.course.cup;
        var dx = c.x - G.ball.x, dy = c.y - G.ball.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var v = speedOf(G.ball);
        if (d < CUP_R * 0.92 && v < CUP_V) { sink(); return; }
        if (d < CUP_R * 2.7 && v < CUP_V && v > 30) {
          var f = 1100 * (1 - d / (CUP_R * 2.7));
          G.ball.vx += (dx / d) * f * sub;
          G.ball.vy += (dy / d) * f * sub;
        }
        if (d < CUP_R * 1.15 + R * 0.5 && v >= CUP_V && G.lipT <= 0) {
          lipOut(dx / d, dy / d, v);
          return;
        }
        /* 젬 */
        for (i = 0; i < G.course.gems.length; i++) {
          var gm = G.course.gems[i];
          if (gm.got) continue;
          var gd = Math.sqrt((gm.x - G.ball.x) * (gm.x - G.ball.x) + (gm.y - G.ball.y) * (gm.y - G.ball.y));
          if (gd < R + 12) {
            gm.got = true;
            G.holeGems += 1;
            G.gems += 1;
            addRing(gm.x, gm.y, 6, 30, '#c48cff');
            addFloater(gm.x, gm.y - 16, '+50', '#d9b8ff');
            SND.gem();
            updateHud();
          }
        }
      }
      if (lastEv && lastEv.wall > 220 && G.wallSndT <= 0) {
        SND.wall(lastEv.wall); G.wallSndT = 0.07;
      } else if (lastEv && lastEv.bumper > 120 && G.wallSndT <= 0) {
        SND.bumper(); G.wallSndT = 0.08;
      }
      if (!inB && !lastEv) { /* 부스트 상태 유지 */ }
      /* 벙커 진입음 */
      var inB = false;
      for (i = 0; i < G.course.bunkers.length; i++) {
        var z = G.course.bunkers[i];
        if (G.ball.x > z.x && G.ball.x < z.x + z.w && G.ball.y > z.y && G.ball.y < z.y + z.h) inB = true;
      }
      if (inB && !G.inBunker && speedOf(G.ball) > 90) SND.swamp();
      G.inBunker = inB;

      /* 잔상 */
      G.trail.push({ x: G.ball.x, y: G.ball.y });
      if (G.trail.length > 20) G.trail.shift();

      /* 정지 */
      var sp = speedOf(G.ball);
      if (sp < STOPV || G.rollT > 14) {
        G.ball.vx = 0; G.ball.vy = 0;
        G.phase = 'aim';
        G.aim.kb = false;
        G.trail.length = 0;
        G.boostSnd = false;
        if (G.rollT > 14) { G.ball.x = G.course.ball.x; G.ball.y = G.course.ball.y; }
      }
    }

    /* ============================================================
       렌더
       ============================================================ */
    function draw(ts) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var c = G.course;
      var acc = c.accent || '#5affc8';

      /* 바깥 배경 */
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#060d19');
      bg.addColorStop(0.5, '#04080f');
      bg.addColorStop(1, '#03060c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      /* 필드 외곽 글로우 */
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(s, s);

      /* 필드 */
      var fg = ctx.createRadialGradient(FW * 0.5, FH * 0.32, 40, FW * 0.5, FH * 0.55, FH * 0.92);
      fg.addColorStop(0, c.deep || '#062018');
      fg.addColorStop(0.55, '#050b14');
      fg.addColorStop(1, '#03060c');
      ctx.fillStyle = fg;
      roundRect(ctx, 0, 0, FW, FH, 20);
      ctx.fill();

      /* 그리드 */
      ctx.save();
      roundRect(ctx, 0, 0, FW, FH, 20);
      ctx.clip();
      ctx.strokeStyle = 'rgba(120,190,255,.075)';
      ctx.lineWidth = 1;
      var gx, gy;
      for (gx = 40; gx < FW; gx += 40) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, FH); ctx.stroke();
      }
      for (gy = 40; gy < FH; gy += 40) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(FW, gy); ctx.stroke();
      }
      /* 중앙 액센트 오라 */
      var og = ctx.createRadialGradient(FW / 2, FH * 0.45, 30, FW / 2, FH * 0.45, FH * 0.55);
      og.addColorStop(0, hexA(acc, 0.1));
      og.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = og;
      ctx.fillRect(0, 0, FW, FH);
      ctx.restore();

      drawBunkers(acc);
      drawBoosts();
      drawPortals();
      drawGems();
      drawWalls(acc);
      drawLasers();
      drawBumpers();
      drawCup(acc);
      drawTrail();
      drawAimLine(acc);
      drawBall(acc);
      drawParts();
      drawRings();
      drawFloaters();

      ctx.restore();

      /* 바깥 비네트 */
      var vg = ctx.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.32, W / 2, H * 0.5, Math.max(W, H) * 0.85);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.5)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);

      drawSidePanels(acc);
    }

    /* ---------------- 넓은 화면용 사이드 패널 ---------------- */
    function drawSidePanels(acc) {
      var marginL = ox, marginR = W - (ox + FW * s);
      var c = G.course;
      var i;

      /* 왼쪽: 투어 스코어카드 */
      if (marginL > 168) {
        var pw = Math.min(228, marginL - 30);
        var pxx = (marginL - pw) / 2;
        var ph = Math.min(H - 40, 520);
        var pyy = oy + Math.max(0, (FH * s - ph) / 2);
        ctx.save();
        roundRect(ctx, pxx, pyy, pw, ph, 14);
        ctx.fillStyle = 'rgba(8,15,28,.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,180,255,.16)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = hexA(acc, 0.95);
        ctx.font = '900 13px ' + FONT;
        ctx.fillText('NEON TOUR', pxx + 14, pyy + 24);
        ctx.fillStyle = 'rgba(150,180,215,.85)';
        ctx.font = '800 8.5px ' + FONT;
        ctx.fillText('9 HOLES · PAR ' + PAR_TOTAL, pxx + 14, pyy + 39);

        var rowY = pyy + 56;
        var rowH = Math.min(26, (ph - 128) / 9);
        for (i = 0; i < COURSES.length; i++) {
          var cc = COURSES[i];
          var done = G.card[i];
          var now = (i === G.hole && G.phase !== 'card');
          var y = rowY + i * rowH;
          if (now) {
            roundRect(ctx, pxx + 8, y - rowH * 0.72, pw - 16, rowH, 6);
            ctx.fillStyle = hexA(acc, 0.14);
            ctx.fill();
            ctx.fillStyle = hexA(acc, 0.95);
            ctx.fillRect(pxx + 8, y - rowH * 0.72, 2.5, rowH);
          }
          ctx.font = '900 9.5px ' + FONT;
          ctx.fillStyle = now ? hexA(acc, 1) : (done ? 'rgba(190,215,240,.9)' : 'rgba(140,165,195,.55)');
          ctx.fillText((i + 1 < 10 ? '0' : '') + (i + 1), pxx + 15, y - rowH * 0.16);
          ctx.font = '800 9px ' + FONT;
          ctx.fillStyle = now ? 'rgba(230,248,255,.98)' : (done ? 'rgba(175,200,225,.8)' : 'rgba(130,155,185,.5)');
          ctx.fillText(cc.name, pxx + 34, y - rowH * 0.16);
          ctx.textAlign = 'right';
          ctx.font = '800 9px ' + FONT;
          ctx.fillStyle = 'rgba(120,150,185,.75)';
          ctx.fillText('P' + cc.par, pxx + pw - 40, y - rowH * 0.16);
          ctx.font = '900 10px ' + FONT;
          ctx.fillStyle = done ? (done.strokes <= done.par ? '#5affc8' : '#ffb0c0') : 'rgba(120,150,185,.4)';
          ctx.fillText(done ? String(done.strokes) : '·', pxx + pw - 16, y - rowH * 0.16);
          ctx.textAlign = 'left';
        }

        var fy = pyy + ph - 46;
        ctx.strokeStyle = 'rgba(120,180,255,.14)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(pxx + 12, fy); ctx.lineTo(pxx + pw - 12, fy); ctx.stroke();
        var totS = 0;
        for (i = 0; i < G.card.length; i++) totS += G.card[i].strokes;
        ctx.font = '800 8.5px ' + FONT;
        ctx.fillStyle = 'rgba(150,180,215,.8)';
        ctx.fillText('총 타수', pxx + 14, fy + 15);
        ctx.textAlign = 'right';
        ctx.font = '900 15px ' + FONT;
        ctx.fillStyle = '#eaf8ff';
        ctx.fillText(String(totS) + (G.card.length ? ' / ' + (G.card.reduce(function (a, r) { return a + r.par; }, 0)) : ''), pxx + pw - 14, fy + 17);
        ctx.textAlign = 'left';
        ctx.font = '800 8.5px ' + FONT;
        ctx.fillStyle = 'rgba(255,209,102,.9)';
        ctx.fillText('🏆 ' + U.num(G.score) + '점', pxx + 14, fy + 30);
        ctx.restore();
      }

      /* 오른쪽: 코스 요소 · 조작 */
      if (marginR > 120) {
        var pw2 = Math.min(200, marginR - 26);
        var px2 = W - marginR + (marginR - pw2) / 2;
        var cph = 300;
        var py2 = oy + Math.max(0, (FH * s - cph) / 2);
        ctx.save();
        roundRect(ctx, px2, py2, pw2, cph, 14);
        ctx.fillStyle = 'rgba(8,15,28,.62)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,180,255,.14)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.font = '900 9px ' + FONT;
        ctx.fillStyle = 'rgba(150,180,215,.8)';
        ctx.fillText('코스 요소', px2 + 14, py2 + 20);
        var items = [
          ['#ffd166', '움직이는 범퍼'],
          ['#c48cff', '감속 네온 늪'],
          ['#5affc8', '부스트 가속 패드'],
          ['#9b6bff', '듀얼 워프 포탈'],
          ['#ff5f7e', '개폐 레이저 게이트']
        ];
        var iy = py2 + 36;
        for (i = 0; i < items.length; i++) {
          ctx.fillStyle = items[i][0];
          ctx.shadowColor = items[i][0];
          ctx.shadowBlur = 8;
          ctx.beginPath(); ctx.arc(px2 + 18, iy - 3, 3.4, 0, 6.283); ctx.fill();
          ctx.shadowBlur = 0;
          ctx.font = '800 9px ' + FONT;
          ctx.fillStyle = 'rgba(200,220,240,.9)';
          ctx.fillText(items[i][1], px2 + 29, iy);
          iy += 20;
        }

        ctx.font = '900 9px ' + FONT;
        ctx.fillStyle = 'rgba(150,180,215,.8)';
        ctx.fillText('조작', px2 + 14, py2 + 156);
        var keys = [
          ['드래그', '당겨서 조준 · 놓으면 퍼팅'],
          ['← →', '각도 미세 조정'],
          ['↑ ↓', '파워 조절'],
          ['Space', '샷'],
          ['R', '공 되돌리기'],
          ['P / Esc', '일시정지']
        ];
        var ky = py2 + 174;
        for (i = 0; i < keys.length; i++) {
          ctx.font = '900 8.5px ' + FONT;
          ctx.fillStyle = 'rgba(127,243,255,.9)';
          ctx.fillText(keys[i][0], px2 + 14, ky);
          ctx.font = '800 8.5px ' + FONT;
          ctx.fillStyle = 'rgba(160,185,215,.72)';
          ctx.fillText(keys[i][1], px2 + 54, ky);
          ky += 19;
        }
        ctx.restore();
      }
    }

    function roundRect(g, x, y, w, h, r) {
      var rr = Math.min(r, w / 2, h / 2);
      g.beginPath();
      g.moveTo(x + rr, y);
      g.arcTo(x + w, y, x + w, y + h, rr);
      g.arcTo(x + w, y + h, x, y + h, rr);
      g.arcTo(x, y + h, x, y, rr);
      g.arcTo(x, y, x + w, y, rr);
      g.closePath();
    }
    function hexA(hex, a) {
      var h = hex.replace('#', '');
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      var n = parseInt(h, 16);
      if (!isFinite(n)) return 'rgba(90,255,200,' + a + ')';
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    function drawWalls(acc) {
      var ws = G.course.walls;
      for (var i = 0; i < ws.length; i++) {
        var w = ws[i];
        ctx.save();
        ctx.translate(w.x + w.w / 2, w.y + w.h / 2);
        if (w.a) ctx.rotate(w.a);
        var x = -w.w / 2, y = -w.h / 2;
        ctx.shadowColor = hexA(acc, 0.55);
        ctx.shadowBlur = 12;
        ctx.fillStyle = 'rgba(17,34,56,.98)';
        roundRect(ctx, x, y, w.w, w.h, 5);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = hexA(acc, 0.85);
        ctx.lineWidth = 2;
        roundRect(ctx, x + 1, y + 1, w.w - 2, w.h - 2, 4);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.22)';
        ctx.lineWidth = 0.8;
        roundRect(ctx, x + 3.5, y + 3.5, w.w - 7, w.h - 7, 3);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawBunkers(acc) {
      var bk = G.course.bunkers;
      if (!bk || !bk.length) return;
      for (var i = 0; i < bk.length; i++) {
        var z = bk[i];
        ctx.save();
        roundRect(ctx, z.x, z.y, z.w, z.h, 14);
        ctx.clip();
        var g = ctx.createLinearGradient(z.x, z.y, z.x, z.y + z.h);
        g.addColorStop(0, 'rgba(120,70,200,.34)');
        g.addColorStop(0.5, 'rgba(80,40,150,.42)');
        g.addColorStop(1, 'rgba(120,70,200,.34)');
        ctx.fillStyle = g;
        ctx.fillRect(z.x, z.y, z.w, z.h);
        /* 흐르는 줄무늬 */
        var off = (G.t * 26) % 46;
        ctx.strokeStyle = 'rgba(196,140,255,.22)';
        ctx.lineWidth = 3;
        for (var k = -1; k < (z.w + z.h) / 46 + 2; k++) {
          var sx = z.x + k * 46 + off;
          ctx.beginPath();
          ctx.moveTo(sx, z.y + z.h);
          ctx.lineTo(sx + z.h * 0.6, z.y);
          ctx.stroke();
        }
        /* 거품 */
        ctx.fillStyle = 'rgba(196,140,255,.4)';
        for (var b = 0; b < 8; b++) {
          var bx2 = z.x + ((b * 137) % z.w);
          var by2 = z.y + z.h - ((G.t * 16 + b * 29) % z.h);
          ctx.beginPath();
          ctx.arc(bx2, by2, 2 + (b % 3), 0, 6.283);
          ctx.fill();
        }
        ctx.restore();
        ctx.strokeStyle = 'rgba(196,140,255,.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = -G.t * 14;
        roundRect(ctx, z.x, z.y, z.w, z.h, 14);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    function drawBoosts() {
      var bo = G.course.boosts;
      if (!bo || !bo.length) return;
      for (var i = 0; i < bo.length; i++) {
        var p = bo[i];
        ctx.save();
        roundRect(ctx, p.x, p.y, p.w, p.h, 10);
        ctx.clip();
        var g = ctx.createLinearGradient(p.x, p.y + p.h, p.x, p.y);
        g.addColorStop(0, 'rgba(90,255,200,.05)');
        g.addColorStop(1, 'rgba(90,255,200,.26)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x, p.y, p.w, p.h);
        /* 화살표 */
        var ph = (G.t * 70) % 60;
        ctx.strokeStyle = 'rgba(140,255,225,.75)';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        for (var k = -1; k < p.w / 60 + 2; k++) {
          for (var j = -1; j < p.h / 60 + 2; j++) {
            var cxp = p.x + 30 + k * 60;
            var cyp = p.y + p.h + j * 60 - ph;
            ctx.beginPath();
            ctx.moveTo(cxp - 13, cyp + 12);
            ctx.lineTo(cxp, cyp);
            ctx.lineTo(cxp + 13, cyp + 12);
            ctx.stroke();
          }
        }
        ctx.restore();
        ctx.strokeStyle = 'rgba(90,255,200,.6)';
        ctx.lineWidth = 2;
        roundRect(ctx, p.x, p.y, p.w, p.h, 10);
        ctx.stroke();
        ctx.shadowColor = 'rgba(90,255,200,.7)';
        ctx.shadowBlur = 14;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }

    function drawPortals() {
      var pt = G.course.portals;
      if (!pt || !pt.length) return;
      for (var i = 0; i < pt.length; i++) {
        var o = pt[i];
        var t = G.t * (i % 2 ? -1 : 1);
        ctx.save();
        ctx.translate(o.x, o.y);
        var g = ctx.createRadialGradient(0, 0, 2, 0, 0, o.r);
        g.addColorStop(0, 'rgba(210,180,255,.85)');
        g.addColorStop(0.45, 'rgba(140,90,255,.45)');
        g.addColorStop(1, 'rgba(80,40,160,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, o.r, 0, 6.283); ctx.fill();
        for (var k = 0; k < 3; k++) {
          ctx.strokeStyle = 'rgba(200,170,255,' + (0.75 - k * 0.2) + ')';
          ctx.lineWidth = 2.4 - k * 0.5;
          ctx.beginPath();
          ctx.arc(0, 0, o.r * (0.95 - k * 0.2), t * 2 + k * 2.1, t * 2 + k * 2.1 + 4.2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawLasers() {
      var ls = G.course.lasers;
      if (!ls || !ls.length) return;
      for (var i = 0; i < ls.length; i++) {
        var l = ls[i];
        var open = laserOpen(l, G.t);
        var ph = (G.t / l.period) + (l.phase || 0);
        var f = ph - Math.floor(ph);
        var warn = !open && f < 0.14;
        /* 이미터 */
        ctx.fillStyle = 'rgba(255,95,126,.9)';
        ctx.beginPath(); ctx.arc(l.x - 3, l.y, 5, 0, 6.283); ctx.fill();
        ctx.beginPath(); ctx.arc(l.x + l.w + 3, l.y, 5, 0, 6.283); ctx.fill();
        if (open) {
          ctx.strokeStyle = 'rgba(255,95,126,.26)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([6, 8]);
          ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x + l.w, l.y); ctx.stroke();
          ctx.setLineDash([]);
        } else {
          var pulse = 0.72 + Math.sin(G.t * 16) * 0.18;
          ctx.save();
          ctx.shadowColor = 'rgba(255,80,120,.95)';
          ctx.shadowBlur = 18;
          ctx.fillStyle = 'rgba(255,95,126,' + pulse + ')';
          roundRect(ctx, l.x, l.y - 5, l.w, 10, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,240,245,.95)';
          roundRect(ctx, l.x, l.y - 1.6, l.w, 3.2, 2);
          ctx.fill();
          ctx.restore();
        }
        if (warn) {
          ctx.strokeStyle = 'rgba(255,220,120,.75)';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x + l.w, l.y); ctx.stroke();
        }
      }
    }

    function drawBumpers() {
      var bps = G.course.bumpers;
      if (!bps || !bps.length) return;
      for (var i = 0; i < bps.length; i++) {
        var bp = bps[i];
        var pos = bumperPos(bp, G.t);
        ctx.save();
        ctx.translate(pos.x, pos.y);
        var g = ctx.createRadialGradient(0, 0, 2, 0, 0, bp.r);
        g.addColorStop(0, 'rgba(255,240,180,.95)');
        g.addColorStop(0.4, 'rgba(255,209,102,.6)');
        g.addColorStop(1, 'rgba(255,140,40,.05)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, bp.r, 0, 6.283); ctx.fill();
        ctx.shadowColor = 'rgba(255,209,102,.9)';
        ctx.shadowBlur = 16;
        ctx.strokeStyle = 'rgba(255,225,150,.95)';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(0, 0, bp.r - 1.4, 0, 6.283); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.45)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, bp.r * 0.55, 0, 6.283); ctx.stroke();
        ctx.restore();
        /* 이동 범위 가이드 */
        if (bp.ax) {
          ctx.strokeStyle = 'rgba(255,209,102,.16)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.moveTo(bp.x - bp.ax, bp.y); ctx.lineTo(bp.x + bp.ax, bp.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    function drawGems() {
      var gs = G.course.gems;
      if (!gs) return;
      for (var i = 0; i < gs.length; i++) {
        var g = gs[i];
        if (g.got) continue;
        var bob = Math.sin(G.t * 3 + i) * 3;
        ctx.save();
        ctx.translate(g.x, g.y + bob);
        ctx.rotate(G.t * 1.6 + i);
        ctx.shadowColor = 'rgba(196,140,255,.95)';
        ctx.shadowBlur = 16;
        var rg = ctx.createLinearGradient(-9, -9, 9, 9);
        rg.addColorStop(0, '#f0e2ff');
        rg.addColorStop(0.5, '#c48cff');
        rg.addColorStop(1, '#7a3ecf');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(0, -11); ctx.lineTo(8, 0); ctx.lineTo(0, 11); ctx.lineTo(-8, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(255,255,255,.85)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawCup(acc) {
      var c = G.course.cup;
      var near = Math.sqrt((G.ball.x - c.x) * (G.ball.x - c.x) + (G.ball.y - c.y) * (G.ball.y - c.y)) < 90;
      var pulse = 0.5 + Math.sin(G.t * (near ? 7 : 2.4)) * 0.5;

      /* 깃봉 */
      var poleH = 54 * (1 - G.flagK * 0.55);
      ctx.save();
      ctx.strokeStyle = 'rgba(230,245,255,.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 4);
      ctx.lineTo(c.x, c.y - 4 - poleH);
      ctx.stroke();
      /* 깃발 */
      ctx.fillStyle = hexA(acc, 0.95);
      ctx.shadowColor = hexA(acc, 0.95);
      ctx.shadowBlur = 12;
      var fw = 26, fh = 15;
      var wave = Math.sin(G.t * 5) * 3;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 4 - poleH);
      ctx.quadraticCurveTo(c.x + fw * 0.5, c.y - 4 - poleH - 5 + wave, c.x + fw, c.y - 4 - poleH + fh * 0.45);
      ctx.quadraticCurveTo(c.x + fw * 0.5, c.y - 4 - poleH + fh + wave, c.x, c.y - 4 - poleH + fh);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      /* 홀 */
      ctx.save();
      ctx.shadowColor = hexA(acc, 0.7);
      ctx.shadowBlur = 14 + pulse * 10;
      var hg = ctx.createRadialGradient(c.x, c.y - 2, 1, c.x, c.y, CUP_R);
      hg.addColorStop(0, '#000000');
      hg.addColorStop(0.75, '#04070d');
      hg.addColorStop(1, 'rgba(6,12,22,.85)');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(c.x, c.y, CUP_R, 0, 6.283); ctx.fill();
      ctx.restore();

      ctx.strokeStyle = hexA(acc, 0.55 + pulse * 0.4);
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(c.x, c.y, CUP_R + 1.5, 0, 6.283); ctx.stroke();

      /* 자석 링 */
      if (near && G.phase === 'roll') {
        ctx.strokeStyle = hexA(acc, 0.18 + pulse * 0.2);
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(c.x, c.y, CUP_R * (2.1 + pulse * 0.5), 0, 6.283); ctx.stroke();
      }
    }

    function drawTrail() {
      if (!G.trail.length) return;
      for (var i = 0; i < G.trail.length; i++) {
        var p = G.trail[i];
        var k = (i + 1) / G.trail.length;
        ctx.globalAlpha = k * 0.4;
        ctx.fillStyle = '#8ff6ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, R * (0.35 + k * 0.5), 0, 6.283);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawBall(acc) {
      var b = G.ball;
      ctx.save();
      ctx.shadowColor = 'rgba(150,245,255,.95)';
      ctx.shadowBlur = 16;
      var g = ctx.createRadialGradient(b.x - R * 0.35, b.y - R * 0.4, 1, b.x, b.y, R);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.5, '#d6fbff');
      g.addColorStop(1, '#4fd8ee');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 6.283); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.lineWidth = 1;
      ctx.stroke();
      /* 회전 표시 */
      if (G.phase === 'roll') {
        var sp = speedOf(b);
        if (sp > 40) {
          var a2 = Math.atan2(b.vy, b.vx);
          ctx.strokeStyle = 'rgba(20,90,120,.5)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(b.x, b.y, R * 0.55, a2 + 1.6, a2 + 3.4);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawAimLine(acc) {
      var v = aimVec();
      if (!v) return;
      var pred = predict(v.dx, v.dy, v.power);
      G.predict = pred;
      var bx2 = G.ball.x, by2 = G.ball.y;
      var pullLen = v.pull / s;
      var px2 = bx2 - v.dx * pullLen, py2 = by2 - v.dy * pullLen;
      var pc = v.power < 0.45 ? '#5affc8' : (v.power < 0.78 ? '#ffd166' : '#ff5f7e');

      /* 당김 밴드 */
      ctx.save();
      ctx.strokeStyle = pc;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2.4 / s;
      ctx.setLineDash([5 / s, 5 / s]);
      ctx.beginPath();
      ctx.moveTo(bx2, by2);
      ctx.lineTo(px2, py2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.beginPath(); ctx.arc(px2, py2, 4.6 / s, 0, 6.283); ctx.fill();
      ctx.strokeStyle = pc;
      ctx.lineWidth = 2 / s;
      ctx.beginPath(); ctx.arc(px2, py2, 8.6 / s, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 파워 링 (공 주위) */
      ctx.save();
      ctx.strokeStyle = pc;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 3 / s;
      ctx.beginPath();
      ctx.arc(bx2, by2, R + 7 / s, -Math.PI / 2, -Math.PI / 2 + 6.283 * v.power);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();

      /* 예측 궤적 */
      var pts = pred.pts;
      ctx.save();
      ctx.shadowColor = pred.sink ? 'rgba(90,255,200,.9)' : 'rgba(150,230,255,.75)';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = pred.sink ? 'rgba(160,255,225,.95)' : 'rgba(215,248,255,.92)';
      ctx.lineWidth = 2.6 / s;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -G.t * 26;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;
      /* 반사 지점 */
      if (pred.bounce) {
        ctx.strokeStyle = 'rgba(255,209,102,.95)';
        ctx.lineWidth = 2 / s;
        ctx.beginPath(); ctx.arc(pred.bounce.x, pred.bounce.y, 8, 0, 6.283); ctx.stroke();
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = 'rgba(255,209,102,.8)';
        ctx.beginPath(); ctx.arc(pred.bounce.x, pred.bounce.y, 3.6, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1;
      }
      /* 도착 지점 */
      var last = pts[pts.length - 1];
      if (pred.sink) {
        ctx.strokeStyle = 'rgba(90,255,200,.95)';
        ctx.lineWidth = 2.4 / s;
        ctx.beginPath(); ctx.arc(last.x, last.y, CUP_R + 5 + Math.sin(G.t * 8) * 2, 0, 6.283); ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(200,240,255,.65)';
        ctx.lineWidth = 1.6 / s;
        ctx.beginPath(); ctx.arc(last.x, last.y, 5, 0, 6.283); ctx.stroke();
      }
      ctx.restore();
    }

    function drawParts() {
      if (!G.parts.length) return;
      ctx.save();
      for (var i = 0; i < G.parts.length; i++) {
        var p = G.parts[i];
        var k = 1 - p.life / p.ttl;
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.6);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function drawRings() {
      for (var i = 0; i < G.rings.length; i++) {
        var r = G.rings[i];
        var k = r.life / r.ttl;
        var rad = U.lerp(r.r0, r.r1, k);
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.9;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.4 * (1 - k) + 0.6;
        ctx.beginPath(); ctx.arc(r.x, r.y, rad, 0, 6.283); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawFloaters() {
      for (var i = 0; i < G.floaters.length; i++) {
        var f = G.floaters[i];
        var k = 1 - f.life / f.ttl;
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = f.color;
        ctx.font = '900 16px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillText(f.txt, f.x, f.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'start';
    }

    /* ============================================================
       파워 UI
       ============================================================ */
    function syncPow() {
      var v = aimVec();
      if (v) {
        var pct = Math.round(v.power * 100);
        elPowFill.style.height = pct + '%';
        elPowTxt.textContent = pct + '%';
        elPow.classList.add('is-on');
        elPowTxt.classList.add('is-on');
      } else {
        elPow.classList.remove('is-on');
        elPowTxt.classList.remove('is-on');
        if (G.phase === 'roll') { elPowFill.style.height = '0%'; }
      }
    }

    /* ============================================================
       루프
       ============================================================ */
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var raw = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (G.phase === 'start' || G.phase === 'card') {
        G.t += raw;
        draw(ts);
        return;
      }
      if (!G.paused && G.phase !== 'card') update(raw);
      draw(ts);
      syncPow();
    }

    /* ============================================================
       입력
       ============================================================ */
    function localPos(e) {
      var r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function onDown(e) {
      if (G.phase !== 'aim' || G.paused) return;
      if (e.button != null && e.button !== 0 && e.pointerType === 'mouse') return;
      var p = localPos(e);
      G.aim.active = true;
      G.aim.kb = false;
      G.aim.sx = p.x; G.aim.sy = p.y;
      G.aim.px = p.x; G.aim.py = p.y;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { }
      e.preventDefault();
    }
    function onMove(e) {
      if (!G.aim.active) return;
      var p = localPos(e);
      G.aim.px = p.x; G.aim.py = p.y;
      e.preventDefault();
    }
    function onUp(e) {
      if (!G.aim.active) return;
      var p = localPos(e);
      G.aim.px = p.x; G.aim.py = p.y;
      G.aim.active = false;
      var dx = G.aim.sx - G.aim.px, dy = G.aim.sy - G.aim.py;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < 10) { return; }
      putt(dx / d, dy / d, Math.min(1, d / pullMax));
      e.preventDefault();
    }
    function onCancel() { G.aim.active = false; }

    function typing() {
      var el = document.activeElement;
      if (!el) return false;
      var tag = (el.tagName || '').toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable === true;
    }

    function onKey(e) {
      if (typing()) return;
      var k = e.key;
      if (k === 'Escape' || k === 'p' || k === 'P') {
        if (G.phase === 'start' || G.phase === 'card') return;
        setPaused(!G.paused);
        e.preventDefault();
        return;
      }
      if (G.paused) return;
      if (G.phase !== 'aim') return;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
        G.aim.kb = true;
        var step = e.shiftKey ? 0.006 : 0.028;
        if (k === 'ArrowLeft') G.aim.ang -= step;
        if (k === 'ArrowRight') G.aim.ang += step;
        if (k === 'ArrowUp') G.aim.power = U.clamp(G.aim.power + (e.shiftKey ? 0.01 : 0.04), 0.06, 1);
        if (k === 'ArrowDown') G.aim.power = U.clamp(G.aim.power - (e.shiftKey ? 0.01 : 0.04), 0.06, 1);
        e.preventDefault();
        return;
      }
      if (k === ' ' || k === 'Enter') {
        if (!G.aim.kb) { G.aim.kb = true; G.aim.power = Math.max(0.35, G.aim.power); }
        var vv = aimVec();
        if (vv) putt(vv.dx, vv.dy, vv.power);
        e.preventDefault();
        return;
      }
      if (k === 'r' || k === 'R') {
        resetBall();
        e.preventDefault();
      }
    }

    function resetBall() {
      if (G.phase !== 'aim' && G.phase !== 'roll') return;
      G.ball.x = G.course.ball.x;
      G.ball.y = G.course.ball.y;
      G.ball.vx = 0; G.ball.vy = 0;
      G.trail.length = 0;
      G.phase = 'aim';
      G.aim.active = false;
      SND.click();
    }

    function setPaused(on) {
      if (G.phase === 'start' || G.phase === 'card') return;
      G.paused = !!on;
      G.aim.active = false;
      elPauseOv.hidden = !G.paused;
    }

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onCancel);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKey);

    wrap.querySelector('#gfStartBtn').addEventListener('click', startRound);
    wrap.querySelector('#gfPause').addEventListener('click', function () { setPaused(!G.paused); });
    wrap.querySelector('#gfResume').addEventListener('click', function () { setPaused(false); });
    wrap.querySelector('#gfRestart').addEventListener('click', function () {
      elPauseOv.hidden = true;
      G.paused = false;
      startRound();
    });
    wrap.querySelector('#gfHome1').addEventListener('click', function () { api.back && api.back(); });
    wrap.querySelector('#gfAgain').addEventListener('click', startRound);
    wrap.querySelector('#gfHome2').addEventListener('click', function () { api.back && api.back(); });

    /* -------- 초기화 -------- */
    layout();
    elStartBest.textContent = U.num(Math.max(0, store.best, api.getBest ? api.getBest() : 0)) + '점';
    elStartRec.textContent = '에이스 ' + store.aces + ' · 완주 ' + store.cleared + '회 · 젬 ' + store.gems;
    setupHole();
    G.phase = 'start';
    updateHud();
    draw(0);
    raf = requestAnimationFrame(loop);

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(stageEl);
    }
    window.addEventListener('resize', layout);

    /* ============================================================
       destroy
       ============================================================ */
    function destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (ro) { try { ro.disconnect(); } catch (e) { } ro = null; }
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', layout);
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onCancel);
      try { SND.close(); } catch (e) { }
      root.textContent = '';
    }

    /* ============================================================
       QA 훅
       ============================================================ */
    function solveShot(maxBounces, from) {
      var c = G.course;
      var best = null;
      var angles = 84, powers = 11;
      for (var ai = 0; ai < angles && !best; ai++) {
        var ang = -Math.PI / 2 + (ai - angles / 2) * (Math.PI * 2 / angles);
        for (var pi = powers - 1; pi >= 0; pi--) {
          var pw = 0.18 + pi * (0.82 / (powers - 1));
          var res = simulate(c, G.t, Math.cos(ang), Math.sin(ang), pw, maxBounces || 2, from);
          if (res.sink) { best = { ang: ang, power: pw, bounces: res.bounces }; break; }
        }
      }
      return best;
    }
    function solveBest(from) {
      var c = G.course;
      var best = null;
      var angles = 48, powers = 9;
      for (var ai = 0; ai < angles; ai++) {
        var ang = -Math.PI / 2 + (ai - angles / 2) * (Math.PI * 2 / angles);
        for (var pi = 0; pi < powers; pi++) {
          var pw = 0.16 + pi * (0.84 / (powers - 1));
          var res = simulate(c, G.t, Math.cos(ang), Math.sin(ang), pw, 14, from);
          if (res.sink) return { ang: ang, power: pw, d: 0, sink: true };
          if (!best || res.d < best.d) best = { ang: ang, power: pw, d: res.d, sink: false };
        }
      }
      return best;
    }
    function simulate(c, t, dx, dy, pw, maxB, from) {
      var b = { x: (from && from.x) || c.ball.x, y: (from && from.y) || c.ball.y, vx: dx * pw * MAXV, vy: dy * pw * MAXV };
      var dt = SIM_DT, bounces = 0;
      var savedCd = G.portalCd;
      G.portalCd = 0;
      var sinkNow = false;
      for (var i = 0; i < 760; i++) {
        var tt = t + i * dt;
        var ev = bodyStep(b, dt, activeWalls(tt), tt, { sim: true });
        if (ev.wall > 40 || ev.bumper > 40) bounces++;
        var ddx = b.x - c.cup.x, ddy = b.y - c.cup.y;
        if (Math.sqrt(ddx * ddx + ddy * ddy) < CUP_R * 0.9 && speedOf(b) < CUP_V) { sinkNow = true; break; }
        if (speedOf(b) < STOPV) break;
        if (maxB && bounces > maxB) break;
      }
      G.portalCd = savedCd;
      var ex = b.x - c.cup.x, ey = b.y - c.cup.y;
      return { sink: sinkNow, bounces: bounces, end: { x: b.x, y: b.y }, d: Math.sqrt(ex * ex + ey * ey) };
    }

    function headlessRoll(maxT) {
      var dt = SIM_DT, tt = 0;
      var limit = maxT || 15;
      while (tt < limit) {
        G.t += dt; tt += dt;
        var walls = activeWalls(G.t);
        var ev = bodyStep(G.ball, dt, walls, G.t, {});
        var c = G.course.cup;
        var dx = c.x - G.ball.x, dy = c.y - G.ball.y;
        var d = Math.sqrt(dx * dx + dy * dy) || 1;
        var v = speedOf(G.ball);
        if (d < CUP_R * 0.92 && v < CUP_V) { sink(); return 'sink'; }
        if (d < CUP_R * 2.7 && v < CUP_V && v > 30) {
          var f = 1100 * (1 - d / (CUP_R * 2.7));
          G.ball.vx += (dx / d) * f * dt;
          G.ball.vy += (dy / d) * f * dt;
        }
        if (d < CUP_R * 1.15 + R * 0.5 && v >= CUP_V) return 'lip';
        for (var i = 0; i < G.course.gems.length; i++) {
          var gm = G.course.gems[i];
          if (gm.got) continue;
          var gd = Math.sqrt((gm.x - G.ball.x) * (gm.x - G.ball.x) + (gm.y - G.ball.y) * (gm.y - G.ball.y));
          if (gd < R + 12) { gm.got = true; G.holeGems += 1; G.gems += 1; }
        }
        if (speedOf(G.ball) < STOPV) return 'stop';
      }
      return 'timeout';
    }
    function playHole(maxS) {
      maxS = maxS || 7;
      var log = [];
      var prevBall = null;
      for (var st = 0; st < maxS; st++) {
        var from = { x: G.ball.x, y: G.ball.y };
        var sol = solveShot(6, from);
        if (!sol) sol = solveBest(from);
        if (!sol) { log.push('no-solution'); break; }
        G.ball.vx = Math.cos(sol.ang) * sol.power * MAXV;
        G.ball.vy = Math.sin(sol.ang) * sol.power * MAXV;
        G.strokes += 1;
        G.phase = 'roll';
        var r = headlessRoll(16);
        log.push({ n: st + 1, res: r, ball: { x: Math.round(G.ball.x), y: Math.round(G.ball.y) }, d: sol.d ? Math.round(sol.d) : 0 });
        if (r === 'sink') break;
      }
      updateHud();
      return { phase: G.phase, strokes: G.strokes, log: log, hole: G.hole + 1 };
    }

    return {
      destroy: destroy,
      pause: function (on) { setPaused(on === undefined ? true : !!on); },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          var b = G.ball, c = G.course;
          var box = cv.getBoundingClientRect();
          return {
            phase: G.phase, paused: G.paused,
            hole: G.hole + 1, par: c.par, name: c.name,
            strokes: G.strokes, score: parseInt(String(elScore.textContent).replace(/[^0-9]/g, ''), 10) || 0,
            gems: G.gems, holeGems: G.holeGems, lipCount: G.lipCount || 0,
            card: G.card.map(function (r) { return { par: r.par, strokes: r.strokes, points: r.points, name: r.name }; }),
            ball: { x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, v: Math.round(speedOf(b)) },
            cup: { x: c.cup.x, y: c.cup.y }, ballHome: { x: c.ball.x, y: c.ball.y },
            aim: G.aim.active ? { on: true, power: Math.round(Math.min(1, Math.sqrt(Math.pow(G.aim.sx - G.aim.px, 2) + Math.pow(G.aim.sy - G.aim.py, 2)) / pullMax) * 100) / 100 } : (G.aim.kb ? { on: true, kb: true, power: G.aim.power, ang: G.aim.ang } : { on: false }),
            predict: G.predict ? { pts: G.predict.pts.length, bounce: !!G.predict.bounce, sink: G.predict.sink } : null,
            banner: elBanner.className.indexOf('is-on') >= 0 ? (elBannerT.textContent + ' | ' + elBannerS.textContent) : '',
            startOpen: !elStart.hidden, pauseOpen: !elPauseOv.hidden, cardOpen: !elCardOv.hidden,
            box: { x: box.left, y: box.top, w: box.width, h: box.height },
            view: { s: s, ox: ox, oy: oy, W: W, H: H },
            best: api.getBest ? api.getBest() : 0
          };
        },
        start: function () { startRound(); return G.phase; },
        screenOf: function (x, y) { var p = toScreen(x, y); return { x: p.x + cv.getBoundingClientRect().left, y: p.y + cv.getBoundingClientRect().top }; },
        ballScreen: function () { return this.screenOf(G.ball.x, G.ball.y); },
        cupScreen: function () { return this.screenOf(G.course.cup.x, G.course.cup.y); },
        pullFor: function (dx, dv, power) {
          var bs = toScreen(G.ball.x, G.ball.y);
          var d = power * pullMax;
          return { from: { x: bs.x, y: bs.y }, to: { x: bs.x - dx * d, y: bs.y - dv * d }, power: power };
        },
        aimAt: function (dx, dy, power) {
          G.aim.kb = true;
          G.aim.ang = Math.atan2(dy, dx);
          G.aim.power = power;
          return true;
        },
        solve: function (b) { return solveShot(b || 2); },
        plan: function () {
          var from = { x: G.ball.x, y: G.ball.y };
          var a = solveShot(8, from);
          if (a) { a.sink = true; return a; }
          return solveBest(from);
        },
        playHole: function (m) { return playHole(m); },
        puttKey: function () {
          var v = aimVec(); if (!v) { G.aim.kb = true; G.aim.ang = -Math.PI / 2; G.aim.power = 0.5; v = aimVec(); }
          return putt(v.dx, v.dy, v.power);
        },
        place: function (x, y) { G.ball.x = x; G.ball.y = y; G.ball.vx = 0; G.ball.vy = 0; G.phase = 'aim'; return true; },
        nearCup: function (d) {
          var c = G.course.cup;
          G.ball.x = c.x; G.ball.y = c.y + (d == null ? CUP_R * 3 : d);
          G.ball.vx = 0; G.ball.vy = 0;
          G.phase = 'aim';
          return { x: G.ball.x, y: G.ball.y };
        },
        nudge: function (vx, vy) {
          G.ball.vx = vx; G.ball.vy = vy; G.strokes += 1; G.phase = 'roll'; G.rollT = 0;
          updateHud(); return true;
        },
        forceHole: function (n) {
          G.hole = Math.max(0, Math.min(COURSES.length - 1, (n | 0) - 1));
          G.card = G.card.slice(0, G.hole);
          setupHole();
          return G.hole + 1;
        },
        forceCard: function () {
          while (G.card.length < 9) G.card.push({ par: COURSES[G.card.length].par, strokes: COURSES[G.card.length].par, points: 100, name: 'PAR', gems: 0 });
          finishRound();
          return G.phase;
        },
        skip: function (sec) { G.t += sec || 1; G.outT += sec || 1; return G.t; },
        courses: function () { return COURSES.map(function (c) { return { name: c.name, par: c.par }; }); },
        parTotal: PAR_TOTAL
      }
    };
  }

  /* ============================================================
     허브 카드 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#04161a');
    g.addColorStop(0.55, '#04101a');
    g.addColorStop(1, '#03070d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var pad = Math.min(w, h) * 0.06;
    var fx = pad, fy = pad * 0.8, fw = w - pad * 2, fh = h - pad * 1.6;

    /* 필드 */
    ctx.save();
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(fx, fy, fw, fh, 10) : ctx.rect(fx, fy, fw, fh);
    ctx.clip();
    var fg = ctx.createRadialGradient(fx + fw / 2, fy + fh * 0.35, 4, fx + fw / 2, fy + fh * 0.5, fh * 0.9);
    fg.addColorStop(0, '#0a3a30');
    fg.addColorStop(0.6, '#061a22');
    fg.addColorStop(1, '#040b12');
    ctx.fillStyle = fg;
    ctx.fillRect(fx, fy, fw, fh);

    /* 그리드 */
    ctx.strokeStyle = 'rgba(120,200,255,.07)';
    ctx.lineWidth = 1;
    for (var i = 1; i < 8; i++) {
      var gy = fy + (fh / 8) * i;
      ctx.beginPath(); ctx.moveTo(fx, gy); ctx.lineTo(fx + fw, gy); ctx.stroke();
    }
    for (var j = 1; j < 6; j++) {
      var gx = fx + (fw / 6) * j;
      ctx.beginPath(); ctx.moveTo(gx, fy); ctx.lineTo(gx, fy + fh); ctx.stroke();
    }

    var cupX = fx + fw * 0.5, cupY = fy + fh * 0.2;
    var ballX = fx + fw * 0.5, ballY = fy + fh * 0.86;

    /* 벽 두 개 */
    ctx.fillStyle = 'rgba(10,26,40,.95)';
    ctx.strokeStyle = 'rgba(90,255,200,.8)';
    ctx.lineWidth = 1.6;
    [[fx + fw * 0.1, fy + fh * 0.58, fw * 0.26, fh * 0.05],
    [fx + fw * 0.62, fy + fh * 0.58, fw * 0.3, fh * 0.05]].forEach(function (r) {
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(r[0], r[1], r[2], r[3], 3) : ctx.rect(r[0], r[1], r[2], r[3]);
      ctx.fill(); ctx.stroke();
    });

    /* 반사 점선 궤적 */
    var ph = (t / 2600) % 1;
    ctx.strokeStyle = 'rgba(190,240,255,.55)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(ballX, ballY);
    ctx.quadraticCurveTo(ballX + fw * 0.22, ballY - fh * 0.34, ballX + fw * 0.26, fy + fh * 0.56);
    ctx.lineTo(cupX, cupY + 6);
    ctx.stroke();
    ctx.setLineDash([]);

    /* 이동하는 공 */
    var k = (Math.sin(t / 900) * 0.5 + 0.5);
    var bx = ballX + Math.sin(k * Math.PI) * fw * 0.2;
    var by = ballY - k * (ballY - cupY - 6);
    ctx.save();
    ctx.shadowColor = 'rgba(150,245,255,.95)';
    ctx.shadowBlur = 12;
    var bg2 = ctx.createRadialGradient(bx - 2, by - 2, 0.5, bx, by, Math.max(4, w * 0.018));
    bg2.addColorStop(0, '#ffffff');
    bg2.addColorStop(0.6, '#d6fbff');
    bg2.addColorStop(1, '#4fd8ee');
    ctx.fillStyle = bg2;
    ctx.beginPath(); ctx.arc(bx, by, Math.max(4, w * 0.018), 0, 6.283); ctx.fill();
    ctx.restore();

    /* 컵 · 깃발 */
    var cr = Math.max(6, w * 0.030);
    ctx.fillStyle = '#04070d';
    ctx.beginPath(); ctx.arc(cupX, cupY, cr, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(90,255,200,.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(cupX, cupY, cr, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = 'rgba(230,245,255,.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cupX, cupY - 2); ctx.lineTo(cupX, cupY - fh * 0.2); ctx.stroke();
    var wave = Math.sin(t / 320) * 2;
    ctx.fillStyle = 'rgba(90,255,200,.95)';
    ctx.beginPath();
    ctx.moveTo(cupX, cupY - fh * 0.2);
    ctx.quadraticCurveTo(cupX + fw * 0.05, cupY - fh * 0.2 - 3 + wave, cupX + fw * 0.1, cupY - fh * 0.2 + 4);
    ctx.quadraticCurveTo(cupX + fw * 0.05, cupY - fh * 0.2 + 9 + wave, cupX, cupY - fh * 0.2 + 7);
    ctx.closePath();
    ctx.fill();

    /* 젬 */
    var gx2 = fx + fw * 0.22, gy2 = fy + fh * 0.34 + Math.sin(t / 700) * 2;
    ctx.save();
    ctx.translate(gx2, gy2);
    ctx.rotate(t / 900);
    ctx.shadowColor = 'rgba(196,140,255,.9)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#c48cff';
    var gs = Math.max(3.4, w * 0.016);
    ctx.beginPath(); ctx.moveTo(0, -gs); ctx.lineTo(gs * 0.75, 0); ctx.lineTo(0, gs); ctx.lineTo(-gs * 0.75, 0); ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.restore();

    /* 프레임 */
    ctx.strokeStyle = 'rgba(90,255,200,.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(fx, fy, fw, fh, 10) : ctx.rect(fx, fy, fw, fh);
    ctx.stroke();

    /* 하단 라벨 */
    var fs = Math.max(8, Math.round(h * 0.05));
    var lx = fx + 6, ly = fy + fh - 6;
    ctx.font = '900 ' + fs + 'px ' + FONT;
    var lbl = 'PAR ' + PAR_TOTAL_TXT + ' · 9홀';
    var tw = ctx.measureText(lbl).width;
    ctx.fillStyle = 'rgba(4,10,18,.72)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(lx, ly - fs - 4, tw + 12, fs + 8, 5); else ctx.rect(lx, ly - fs - 4, tw + 12, fs + 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(90,255,200,.95)';
    ctx.fillText(lbl, lx + 6, ly);
    ctx.textAlign = 'start';
  }
  var PAR_TOTAL_TXT = COURSES.reduce(function (a, c) { return a + c.par; }, 0);

  /* ============================================================
     등록
     ============================================================ */
  GL.register({
    id: 'golf',
    title: '네온 미니 골프: 9홀 네온 투어',
    icon: '⛳',
    genre: 'puzzle',
    badge: '스포츠·퍼즐',
    accent: '#5affc8',
    desc: '드래그 슬링샷으로 9홀 네온 코스를 공략하는 60fps 미니 골프. 반사 1회 궤적 미리보기 · 움직이는 범퍼 · 감속 늪 · 부스트 패드 · 워프 포탈 · 레이저 게이트 · S자 미로 · PAR 27 스코어카드.',
    keywords: '골프 golf 미니골프 퍼팅 putt 스포츠 코스 홀인원 에이스 버디 이글 파 스코어카드 네온 필드',
    isNew: false,
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
