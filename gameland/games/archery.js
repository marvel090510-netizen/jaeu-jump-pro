/* ============================================================
   🏹 네온 양궁 마스터: 윈드 스나이프 — GameLand 모듈 (v2.8 · 29번째)
   원근 네온 사격장 · 실시간 바람 벡터(수평/수직) · 풍속계 HUD
   슬링샷 드래그 조준 + 파워 게이지 · 호흡 흔들림 · FOCUS 2초(정지+줌)
   과녁 진화: 이동 · 회전 방패 · 황금 사과/네온 드론 · 3라운드 보스 코어
   거리 15→30→50→70m · 라운드마다 강해지는 바람 · 불스아이 슬로우모션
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

  /* ---------- 원근 카메라 / 물리 상수 ---------- */
  var Z0 = 1.6, ZK = 0.62;          // 시각 깊이(zvis = Z0 + z*ZK)
  var CAM_H = 1.5;                  // 카메라(궁수 눈) 높이 m
  var GRAV = 2.6;                   // 아케이드 중력 m/s²
  var WINDF = 0.24;                 // 바람 가속 계수
  var ARROW_Z0 = 0.8;               // 발사 지점 거리 m
  var ARROW_Y0 = 0.62;              // 활을 든 손 높이 m
  var ROUND_DIST = [15, 15, 30, 30, 50, 50, 70];
  var MAX_ARROWS = 9;

  /* ---------- CSS ---------- */
  var CSS = [
    '#arWrap{position:relative;display:flex;flex-direction:column;width:100%;height:100%;overflow:hidden;color:#eaf6ff;font-family:' + FONT + ';user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;background:#05080f}',
    '#arWrap *{box-sizing:border-box}',
    /* 상단 HUD */
    '#arTop{position:relative;z-index:6;flex:0 0 auto;display:flex;align-items:center;gap:5px;padding:6px 9px;border-bottom:1px solid rgba(120,180,255,.12);background:linear-gradient(180deg,rgba(12,20,38,.97),rgba(6,10,20,.72))}',
    '.ar-pill{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:9px;background:rgba(8,14,28,.8);border:1px solid rgba(120,170,255,.18);font:800 10.5px/1.2 ' + FONT + ';white-space:nowrap;color:#c7defa;font-variant-numeric:tabular-nums}',
    '.ar-pill b{font-weight:900;color:#eaf8ff}',
    '.ar-pill.is-hot{border-color:rgba(255,209,102,.55);color:#ffd166;box-shadow:0 0 14px -6px rgba(255,209,102,.9)}',
    '.ar-pill.is-low{border-color:rgba(255,95,126,.55);color:#ff8fa4;animation:arBlink 1s ease-in-out infinite}',
    '@keyframes arBlink{0%,100%{opacity:1}50%{opacity:.45}}',
    '#arRound{letter-spacing:.02em}',
    '.ar-arrows{margin-left:auto}',
    /* 바람 게이지 */
    '#arWind{display:flex;align-items:center;gap:4px;padding:3px 7px 3px 6px;border-radius:9px;background:linear-gradient(100deg,rgba(8,22,40,.92),rgba(8,14,28,.7));border:1px solid rgba(62,231,255,.24);font:800 10px/1.1 ' + FONT + ';color:#9fe9ff;white-space:nowrap}',
    '#arWind .ar-wlbl{font-size:8.5px;letter-spacing:.14em;color:#6fd8ff;opacity:.85}',
    '#arWArrow{font-style:normal;font-size:11px;color:#7ff3ff;display:inline-block;transition:transform .18s ease}',
    '#arWVal{color:#eafcff;font-variant-numeric:tabular-nums;min-width:22px;text-align:right}',
    '#arWind small{font-size:8px;color:#7fb6cf;font-weight:700}',
    '#arWBar{position:relative;width:34px;height:4px;border-radius:3px;background:rgba(120,180,255,.16);overflow:hidden}',
    '#arWBar i{position:absolute;top:0;bottom:0;left:50%;width:0;background:linear-gradient(90deg,#3ee7ff,#7dffd4);border-radius:3px;box-shadow:0 0 6px #3ee7ff;transition:width .18s,background .18s}',
    '#arWind.is-strong{border-color:rgba(255,138,61,.5)}',
    '#arWind.is-strong #arWVal{color:#ffc48a}',
    /* 무대 */
    '#arStage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;background:radial-gradient(120% 80% at 50% 8%,#0b1930,#05070f 62%)}',
    '#arCanvas{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}',
    /* 라운드 목표 */
    '#arGoal{position:absolute;left:9px;top:9px;z-index:4;display:flex;flex-direction:column;gap:3px;pointer-events:none}',
    '#arGoal .ar-goalt{font:900 9px/1 ' + FONT + ';letter-spacing:.1em;color:#8fd7ff;opacity:.8}',
    '#arGoal .ar-goalb{width:96px;height:5px;border-radius:3px;background:rgba(10,20,38,.8);border:1px solid rgba(120,180,255,.22);overflow:hidden}',
    '#arGoal .ar-goalb i{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,#3ee7ff,#7dffd4);box-shadow:0 0 8px rgba(62,231,255,.8);transition:width .22s ease}',
    '#arGoal span{font:800 9.5px/1 ' + FONT + ';color:#9fb6d6;font-variant-numeric:tabular-nums}',
    /* 보스 HP */
    '#arBoss{position:absolute;left:50%;top:9px;transform:translateX(-50%);z-index:4;display:none;align-items:center;gap:6px;padding:4px 10px;border-radius:10px;background:rgba(40,6,26,.82);border:1px solid rgba(255,86,209,.45);box-shadow:0 0 20px -8px rgba(255,86,209,.9);pointer-events:none}',
    '#arBoss.is-on{display:flex}',
    '#arBoss b{font:900 9.5px/1 ' + FONT + ';letter-spacing:.1em;color:#ffb0ea}',
    '#arBoss .ar-bpips{display:flex;gap:3px}',
    '#arBoss .ar-bpips i{width:14px;height:5px;border-radius:3px;background:rgba(255,255,255,.16)}',
    '#arBoss .ar-bpips i.on{background:linear-gradient(90deg,#ffd166,#ff8a3d);box-shadow:0 0 6px #ffd166}',
    /* 배너 · 팝업 */
    '.ar-banner{position:absolute;left:50%;top:46px;transform:translate(-50%,-6px) scale(.94);z-index:7;display:flex;flex-direction:column;align-items:center;gap:1px;padding:6px 16px;border-radius:13px;background:rgba(7,13,26,.9);border:1px solid rgba(62,231,255,.45);box-shadow:0 0 30px -10px rgba(62,231,255,.9);opacity:0;pointer-events:none;transition:opacity .18s,transform .18s}',
    '.ar-banner.is-on{opacity:1;transform:translate(-50%,0) scale(1)}',
    '.ar-banner b{font:900 15px/1.15 ' + FONT + ';color:#9ff2ff;letter-spacing:-.01em;white-space:nowrap}',
    '.ar-banner span{font:800 9.5px/1.2 ' + FONT + ';color:#9fb6d6;white-space:nowrap}',
    '#arPop{position:absolute;left:50%;top:104px;transform:translate(-50%,6px) scale(.85);z-index:8;padding:6px 16px 7px;border-radius:15px;background:rgba(6,10,20,.82);border:1px solid rgba(255,209,102,.42);box-shadow:0 0 26px -10px rgba(255,209,102,.9);font:900 24px/1 ' + FONT + ';letter-spacing:.01em;color:#ffd166;text-shadow:0 0 20px rgba(255,209,102,.75);opacity:0;pointer-events:none;white-space:nowrap;transition:opacity .14s,transform .14s}',
    '#arPop.is-on{opacity:1;transform:translate(-50%,-8px) scale(1)}',
    '#arPop.is-miss{color:#ff8fa4;border-color:rgba(255,95,126,.45);text-shadow:0 0 20px rgba(255,95,126,.6)}',
    '#arPop small{display:block;margin-top:4px;text-align:center;font:900 10.5px/1.3 ' + FONT + ';color:#dff6ff;text-shadow:none;letter-spacing:.08em;white-space:nowrap}',
    /* 파워 게이지 */
    '#arPower{position:absolute;left:9px;bottom:9px;z-index:4;display:flex;align-items:center;gap:6px;padding:5px 8px;border-radius:10px;background:rgba(6,12,24,.72);border:1px solid rgba(120,170,255,.16);pointer-events:none;opacity:0;transition:opacity .13s}',
    '#arPower.is-on{opacity:1}',
    '#arPower .ar-pwbar{position:relative;width:78px;height:7px;border-radius:4px;background:rgba(120,180,255,.14);overflow:hidden}',
    '#arPower .ar-pwbar i{position:absolute;inset:0;width:0;border-radius:4px;background:linear-gradient(90deg,#3ee7ff,#7dffd4 70%,#ffd166);box-shadow:0 0 10px rgba(125,255,212,.8)}',
    '#arPower b{font:900 9.5px/1 ' + FONT + ';color:#dff6ff;font-variant-numeric:tabular-nums;min-width:26px}',
    /* 하단 액션 */
    '#arBottom{flex:0 0 auto;display:flex;gap:6px;padding:7px 9px calc(7px + var(--safe-b,0px));border-top:1px solid rgba(120,180,255,.1);background:linear-gradient(0deg,rgba(10,17,32,.98),rgba(6,10,20,.72));z-index:6}',
    '.ar-act{position:relative;display:flex;align-items:center;justify-content:center;gap:5px;min-height:42px;padding:0 10px;border-radius:12px;cursor:pointer;color:#d6e9ff;font:900 11px/1 ' + FONT + ';background:linear-gradient(180deg,rgba(22,32,54,.96),rgba(9,14,26,.98));border:1px solid rgba(120,180,255,.2);transition:transform .07s,border-color .12s,opacity .12s;touch-action:manipulation}',
    '.ar-act i{font-style:normal;font-size:15px;line-height:1}',
    '.ar-act:active{transform:scale(.96)}',
    '.ar-act.is-focus{flex:1 1 auto;background:linear-gradient(180deg,rgba(46,26,8,.96),rgba(20,12,6,.98));border-color:rgba(255,209,102,.42);color:#ffd88f}',
    '.ar-act.is-focus.is-live{border-color:#ffd166;box-shadow:0 0 22px -8px #ffd166;color:#fff3c9}',
    '.ar-act.is-focus.is-cool{opacity:.5}',
    '.ar-act.is-focus em{position:absolute;right:8px;top:5px;font:900 8.5px/1 ' + FONT + ';color:#ffbf6b;font-style:normal}',
    '.ar-act.is-focus small{font:800 8.5px/1 ' + FONT + ';color:#c9a35e;letter-spacing:.02em}',
    '.ar-hint{flex:1 1 auto;display:flex;align-items:center;justify-content:center;font:800 9.5px/1.35 ' + FONT + ';color:#7d93b5;text-align:center;padding:0 2px}',
    /* 시작/일시정지/결과 */
    '.ar-ov{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:12px;overflow-y:auto;background:radial-gradient(620px 460px at 50% 32%,rgba(10,22,44,.86),rgba(3,5,12,.97));backdrop-filter:blur(6px)}',
    '.ar-ov[hidden]{display:none}',
    '.ar-card{width:min(430px,100%);padding:16px 16px 14px;border-radius:22px;text-align:center;background:linear-gradient(180deg,rgba(18,30,54,.98),rgba(6,9,18,.99));border:1px solid rgba(255,209,102,.28);box-shadow:0 30px 70px -30px #000,inset 0 1px 0 rgba(255,255,255,.07)}',
    '.ar-card .ar-emoji{display:block;font-size:34px;line-height:1;filter:drop-shadow(0 0 18px rgba(255,209,102,.55))}',
    '.ar-card h3{margin:6px 0 2px;font:900 20px/1.25 ' + FONT + ';letter-spacing:-.02em;background:linear-gradient(100deg,#fff6dd,#ffd166 46%,#ff9f5a);-webkit-background-clip:text;background-clip:text;color:transparent}',
    '.ar-card .ar-sub{margin:0 0 10px;font:800 9.5px/1.4 ' + FONT + ';letter-spacing:.16em;color:#7fb6cf}',
    '.ar-rules{display:flex;flex-direction:column;gap:6px;margin:0 0 11px;padding:10px 11px;border-radius:14px;text-align:left;background:rgba(8,16,32,.72);border:1px solid rgba(120,170,255,.14)}',
    '.ar-rules p{margin:0;font:800 10.5px/1.5 ' + FONT + ';color:#a9c2e0;word-break:keep-all}',
    '.ar-rules b{color:#eaf8ff}',
    '.ar-rules i{font-style:normal;color:#ffd166}',
    '.ar-startbest{display:inline-flex;align-items:center;gap:6px;margin-bottom:4px;padding:4px 11px;border-radius:10px;background:rgba(255,209,102,.1);border:1px solid rgba(255,209,102,.3);font:800 11px/1 ' + FONT + ';color:#ffe3a8}',
    '.ar-startbest b{font-weight:900;color:#ffd166}',
    '.ar-rec{display:block;margin:0 0 10px;font:800 9.5px/1.3 ' + FONT + ';color:#69809f}',
    '.ar-btn{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:46px;padding:0 14px;border-radius:14px;cursor:pointer;font:900 13.5px/1 ' + FONT + ';color:#dcebff;background:linear-gradient(180deg,rgba(24,36,60,.98),rgba(9,14,26,.99));border:1px solid rgba(120,180,255,.24);transition:transform .07s,filter .12s}',
    '.ar-btn:active{transform:scale(.98)}',
    '.ar-btn.is-primary{color:#20150a;background:linear-gradient(180deg,#ffe6a8,#ffd166 55%,#f2a93b);border-color:rgba(255,246,221,.8);box-shadow:0 12px 30px -14px rgba(255,209,102,.9)}',
    '.ar-btn.is-ghost{min-height:40px;font-size:11.5px;background:rgba(255,255,255,.04)}',
    '.ar-btns{display:flex;flex-direction:column;gap:6px;margin-top:10px}',
    '.ar-btns .ar-row2{display:flex;gap:6px}',
    '.ar-keys{margin:9px 0 0;font:800 9px/1.5 ' + FONT + ';color:#5f7495}',
    '.ar-ogrid{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin:10px 0 8px}',
    '.ar-ogrid div{padding:7px 8px;border-radius:11px;background:rgba(8,16,32,.66);border:1px solid rgba(120,170,255,.13)}',
    '.ar-ogrid small{display:block;font:800 8.5px/1.2 ' + FONT + ';color:#7f96b8;letter-spacing:.06em}',
    '.ar-ogrid b{display:block;margin-top:2px;font:900 16px/1.1 ' + FONT + ';color:#eaf8ff;font-variant-numeric:tabular-nums}',
    '.ar-reward{display:block;margin:0 0 4px;font:800 10.5px/1.4 ' + FONT + ';color:#ffd166}',
    '.ar-nowbest{display:block;margin:0 0 8px;font:800 10px/1.4 ' + FONT + ';color:#8fd7ff}',
    /* 좁은 화면 */
    '@media (max-width:420px){.ar-pill{padding:3px 6px;font-size:9.5px}#arWind .ar-wlbl{display:none}#arWBar{width:26px}.ar-card{padding:13px 13px 12px}.ar-card h3{font-size:18px}.ar-rules p{font-size:10px}}',
    '@media (max-height:560px){.ar-rules{display:none}.ar-keys{display:none}.ar-card .ar-emoji{font-size:26px}.ar-card h3{font-size:17px}}'
  ].join('');

  /* ---------- 등급 표 ---------- */
  function ringInfo(frac) {
    /* frac = r / R */
    if (frac <= 0.05) return { pts: 10, ring: 'X-RING', color: '#ffe9a8', x: true };
    if (frac <= 0.14) return { pts: 10, ring: '10', color: '#ffd166', x: false };
    if (frac <= 0.32) return { pts: 9, ring: '9', color: '#ff9f5a', x: false };
    if (frac <= 0.53) return { pts: 8, ring: '8', color: '#ff5f7e', x: false };
    if (frac <= 0.76) return { pts: 7, ring: '7', color: '#7fb6ff', x: false };
    if (frac <= 1.0) return { pts: 5, ring: '5', color: '#9ad8ff', x: false };
    return null;
  }

  function create(root, api) {
    api = api || {};
    var SND = buildSynth();

    /* -------- 통산 저장 -------- */
    var LS = 'jaeu.gameland.archery.v1';
    var store = { best: 0, bull: 0, rounds: 0, plays: 0 };
    try {
      var raw = localStorage.getItem(LS);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Math.max(0, Number(so.best) || 0);
          store.bull = Math.max(0, Number(so.bull) || 0);
          store.rounds = Math.max(0, Number(so.rounds) || 0);
          store.plays = Math.max(0, Number(so.plays) || 0);
        }
      }
    } catch (e) { }
    function saveStore() { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { } }

    /* -------- DOM -------- */
    root.textContent = '';
    var wrap = document.createElement('div');
    wrap.id = 'arWrap';
    wrap.innerHTML =
      '<style>' + CSS + '</style>' +
      '<div id="arTop">' +
        '<span class="ar-pill" id="arRoundPill">ROUND <b id="arRound">1</b></span>' +
        '<span class="ar-pill" id="arDistPill">📏 <b id="arDist">15</b>m</span>' +
        '<span class="ar-pill" id="arScorePill">🏆 <b id="arScore">0</b></span>' +
        '<span class="ar-pill ar-arrows" id="arArrowPill">🏹 <b id="arArrows">9</b></span>' +
        '<div id="arWind" title="바람 (화살표 방향으로 밀려요)">' +
          '<span class="ar-wlbl">WIND</span>' +
          '<i id="arWArrow">◀</i><b id="arWVal">0.0</b><small>m/s</small>' +
          '<div id="arWBar"><i id="arWFill"></i></div>' +
        '</div>' +
      '</div>' +
      '<div id="arStage">' +
        '<canvas id="arCanvas" aria-label="네온 양궁 사격장"></canvas>' +
        '<div id="arGoal"><span class="ar-goalt">ROUND GOAL</span><div class="ar-goalb"><i id="arGoalFill"></i></div><span id="arGoalTxt">0 / 110</span></div>' +
        '<div id="arBoss"><b>BOSS CORE</b><div class="ar-bpips" id="arBPips"><i></i><i></i><i></i></div></div>' +
        '<div class="ar-banner" id="arBanner"><b id="arBannerT"></b><span id="arBannerS"></span></div>' +
        '<div id="arPop"></div>' +
        '<div id="arPower"><div class="ar-pwbar"><i id="arPwFill"></i></div><b id="arPwTxt">0%</b></div>' +
      '</div>' +
      '<div id="arBottom">' +
        '<button class="ar-act is-focus" id="arFocusBtn" type="button"><i>🎯</i><span>FOCUS</span><small>숨참기</small><em id="arFocusCd"></em></button>' +
        '<div class="ar-hint" id="arHint">화면을 끌어 조준 · 더 당길수록 강해요</div>' +
        '<button class="ar-act" id="arPauseBtn" type="button" aria-label="일시정지"><i>⏸</i></button>' +
      '</div>' +
      '<div class="ar-ov" id="arStart">' +
        '<div class="ar-card">' +
          '<span class="ar-emoji">🏹</span>' +
          '<h3>네온 양궁 마스터</h3>' +
          '<p class="ar-sub">WIND SNIPE · 29번째 미니게임</p>' +
          '<div class="ar-rules">' +
            '<p>🎯 <b>화면을 끌어 조준</b>하고 손을 떼면 발사! 끌수록 <b>파워</b>가 차요.</p>' +
            '<p>🌬️ <b>바람</b>이 화살을 밀어요. 풍속계를 보고 반대로 겨냥하세요.</p>' +
            '<p>🎯 <b>FOCUS</b>를 누르면 2초간 흔들림 정지 + 확대. 불스아이는 화살 <i>+1</i>!</p>' +
          '</div>' +
          '<span class="ar-startbest">🏆 최고 <b id="arStartBest">0점</b></span>' +
          '<span class="ar-rec" id="arStartRec">불스아이 0 · 최고 라운드 1</span>' +
          '<button class="ar-btn is-primary" id="arStartBtn" type="button">🏹 사격 시작</button>' +
          '<p class="ar-keys">드래그 조준·발사 · Space 발사 · ←→↑↓ 각도 · F 포커스 · P 일시정지</p>' +
        '</div>' +
      '</div>' +
      '<div class="ar-ov" id="arPause" hidden>' +
        '<div class="ar-card">' +
          '<span class="ar-emoji">⏸</span>' +
          '<h3>일시정지</h3>' +
          '<p class="ar-sub">잠시 숨을 고르는 중</p>' +
          '<div class="ar-btns">' +
            '<button class="ar-btn is-primary" id="arResumeBtn" type="button">▶ 계속하기</button>' +
            '<div class="ar-row2">' +
              '<button class="ar-btn is-ghost" id="arRestartBtn" type="button">🔄 새로 시작</button>' +
              '<button class="ar-btn is-ghost" id="arHomeBtn" type="button">🏠 포털</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="ar-ov" id="arOver" hidden>' +
        '<div class="ar-card">' +
          '<span class="ar-emoji" id="arOverEmoji">🏹</span>' +
          '<h3 id="arOverTitle">라운드 종료</h3>' +
          '<p class="ar-sub" id="arOverSub"></p>' +
          '<div class="ar-ogrid">' +
            '<div><small>점수</small><b id="arOverScore">0</b></div>' +
            '<div><small>도달 라운드</small><b id="arOverRound">1</b></div>' +
            '<div><small>불스아이</small><b id="arOverBull">0</b></div>' +
            '<div><small>명중률</small><b id="arOverAcc">0%</b></div>' +
          '</div>' +
          '<span class="ar-reward" id="arOverReward"></span>' +
          '<span class="ar-nowbest" id="arOverBest"></span>' +
          '<div class="ar-btns">' +
            '<button class="ar-btn is-primary" id="arAgainBtn" type="button">🔁 다시 도전</button>' +
            '<button class="ar-btn is-ghost" id="arOverHomeBtn" type="button">🏠 포털로</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    root.appendChild(wrap);

    var stageEl = wrap.querySelector('#arStage');
    var cv = wrap.querySelector('#arCanvas');
    var ctx = cv.getContext('2d');
    var elRound = wrap.querySelector('#arRound');
    var elDist = wrap.querySelector('#arDist');
    var elScore = wrap.querySelector('#arScore');
    var elArrows = wrap.querySelector('#arArrows');
    var elArrowPill = wrap.querySelector('#arArrowPill');
    var elWind = wrap.querySelector('#arWind');
    var elWArrow = wrap.querySelector('#arWArrow');
    var elWVal = wrap.querySelector('#arWVal');
    var elWFill = wrap.querySelector('#arWFill');
    var elGoalFill = wrap.querySelector('#arGoalFill');
    var elGoalTxt = wrap.querySelector('#arGoalTxt');
    var elBoss = wrap.querySelector('#arBoss');
    var elBPips = wrap.querySelector('#arBPips');
    var elBanner = wrap.querySelector('#arBanner');
    var elBannerT = wrap.querySelector('#arBannerT');
    var elBannerS = wrap.querySelector('#arBannerS');
    var elPop = wrap.querySelector('#arPop');
    var elPower = wrap.querySelector('#arPower');
    var elPwFill = wrap.querySelector('#arPwFill');
    var elPwTxt = wrap.querySelector('#arPwTxt');
    var elFocusBtn = wrap.querySelector('#arFocusBtn');
    var elFocusCd = wrap.querySelector('#arFocusCd');
    var elHint = wrap.querySelector('#arHint');
    var elStart = wrap.querySelector('#arStart');
    var elStartBest = wrap.querySelector('#arStartBest');
    var elStartRec = wrap.querySelector('#arStartRec');
    var elStartBtn = wrap.querySelector('#arStartBtn');
    var elPause = wrap.querySelector('#arPause');
    var elOver = wrap.querySelector('#arOver');
    var elOverEmoji = wrap.querySelector('#arOverEmoji');
    var elOverTitle = wrap.querySelector('#arOverTitle');
    var elOverSub = wrap.querySelector('#arOverSub');
    var elOverScore = wrap.querySelector('#arOverScore');
    var elOverRound = wrap.querySelector('#arOverRound');
    var elOverBull = wrap.querySelector('#arOverBull');
    var elOverAcc = wrap.querySelector('#arOverAcc');
    var elOverReward = wrap.querySelector('#arOverReward');
    var elOverBest = wrap.querySelector('#arOverBest');

    /* -------- 상태 -------- */
    var G = {
      phase: 'start',        // start | aim | flight | result | clear | over
      paused: false,
      round: 1, dist: 15, goal: 110, roundScore: 0,
      score: 0, arrows: MAX_ARROWS,
      streak: 0, mult: 1, bestStreak: 0, bull: 0, shots: 0, hits: 0,
      wind: 0, windY: 0, windT: 0, gust: 0,
      power: 0.45, pitch: 0.045, yaw: 0,
      drawing: false, keyCharge: false, holdT: 0,
      anchor: { x: 0, y: 0 }, cur: { x: 0, y: 0 }, dragLen: 0,
      focusT: 0, focusCd: 0, zoom: 1,
      arrow: null, stuck: [], parts: [], pops: [],
      target: null, bonus: null,
      waitT: 0, slowmo: 0, t: 0, shake: 0,
      bannerT: 0, hintT: 0, aimIntro: true, ended: false
    };

    var W = 390, H = 600, dpr = 1, horizon = 260, focal = 1200, zoomS = 1;
    var alive = true, raf = 0, lastTs = 0;

    /* -------- 레이아웃 / 투영 -------- */
    function layout() {
      var r = stageEl.getBoundingClientRect();
      var w = Math.max(240, Math.round(r.width || window.innerWidth));
      var h = Math.max(220, Math.round(r.height || window.innerHeight * 0.6));
      W = w; H = h;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      horizon = Math.round(H * 0.45);
      focal = Math.min(H * 2.15, W * 2.9);
      buildBackdrop();
    }

    function scaleAt(z) {
      var zv = Z0 + z * ZK;
      return (focal * zoomS) / zv;
    }
    function proj(x, y, z) {
      var s = scaleAt(z);
      return { x: W / 2 + x * s, y: horizon - (y - CAM_H) * s, s: s };
    }

    /* -------- 배경 캐시 (별 · 스카이라인 · 원근 레인) -------- */
    var bg = null, stars = [], skyline = [];
    function buildBackdrop() {
      stars = [];
      var n = Math.round(W * H / 9000);
      for (var i = 0; i < n; i++) {
        stars.push({
          x: Math.random() * W,
          y: Math.random() * horizon * 0.92,
          r: U.rand(0.5, 1.6),
          a: U.rand(0.2, 0.9),
          tw: U.rand(0.6, 2.4)
        });
      }
      skyline = [];
      var x = -20;
      while (x < W + 40) {
        var bw = U.rand(W * 0.045, W * 0.14);
        var bh = U.rand(H * 0.035, H * 0.16);
        skyline.push({ x: x, w: bw, h: bh, hue: Math.random() < 0.5 ? 190 : 300, win: Math.random() < 0.75 });
        x += bw + U.rand(2, 10);
      }
      bg = null;
    }

    /* -------- 목표/타깃 생성 -------- */
    function distForRound(n) {
      if (n <= 2) return 15;
      if (n <= 4) return 30;
      if (n <= 6) return 50;
      return 70;
    }
    function goalForRound(n) { return 70 + n * 40; }

    function pickType(n) {
      if (n % 3 === 0) return 'boss';
      if (n <= 1) return 'static';
      var pool;
      if (n <= 2) pool = ['static', 'mover'];
      else if (n <= 4) pool = ['mover', 'mover2', 'shield'];
      else if (n <= 6) pool = ['mover', 'mover2', 'shield', 'shield2'];
      else pool = ['mover', 'mover2', 'shield', 'shield2', 'drift'];
      return pool[Math.floor(Math.random() * pool.length)];
    }

    function makeTarget(n) {
      var dist = G.dist;
      var type = pickType(n);
      var R = (0.72 + dist * 0.0062) * (type === 'boss' ? 1.55 : 1);
      var t = {
        type: type, R: R, x: 0, y: 1.55, bx: 0, by: 1.55,
        ph: Math.random() * 6.28, sp: 1, ampX: 0, ampY: 0,
        shieldAng: 0, shieldSpd: 0, shieldGap: 0,
        core: 0, hp: 3, hpMax: 3, born: 0, flash: 0, shakeT: 0,
        shieldFlash: 0, broken: 0
      };
      if (type === 'mover') { t.ampX = R * 1.15; t.sp = 0.9 + n * 0.05; }
      else if (type === 'mover2') { t.ampY = R * 0.95; t.sp = 1.15 + n * 0.05; }
      else if (type === 'drift') { t.ampX = R * 1.5; t.ampY = R * 0.7; t.sp = 1.3; }
      else if (type === 'shield') {
        t.shieldGap = 1.15; t.shieldSpd = 1.1 + n * 0.06; t.shieldAng = Math.random() * 6.28;
        t.ampX = R * 0.5;
      } else if (type === 'shield2') {
        t.shieldGap = 1.35; t.shieldSpd = 1.5 + n * 0.05; t.shieldAng = Math.random() * 6.28;
        t.ampY = R * 0.45;
      } else if (type === 'boss') {
        t.hp = 3; t.core = R * 0.22;
        t.ampX = R * 0.4 * (n >= 9 ? 1.35 : 1);
        t.sp = 0.58 + n * 0.02;
        t.shieldGap = 1.5; t.shieldSpd = 1.05; t.shieldAng = Math.random() * 6.28;
      }
      t.bx = t.x; t.by = t.y;
      return t;
    }

    function makeBonus(n) {
      if (n % 3 === 0) return null;
      var r = U.rand(0, 1);
      var kind = n >= 5 && r < 0.45 ? 'drone' : 'apple';
      var R = G.dist * 0.0022 + 0.3;
      var side = Math.random() < 0.5 ? -1 : 1;
      return {
        kind: kind, R: R, x: 0, y: 1.55, ph: Math.random() * 6.28,
        ampX: side * Math.min(G.dist * 0.018 + 1.5, (W * 0.33) / Math.max(1, scaleAt(G.dist))), ampY: U.rand(0.7, 1.35),
        sp: U.rand(0.7, 1.2), t: 0, alive: true, taken: 0
      };
    }

    /* -------- HUD -------- */
    function multFor(streak) {
      if (streak >= 9) return 4;
      if (streak >= 7) return 3;
      if (streak >= 5) return 2;
      if (streak >= 3) return 1.5;
      return 1;
    }
    function updateHud() {
      elRound.textContent = String(G.round);
      elDist.textContent = String(G.dist);
      elScore.textContent = U.num(G.score);
      elArrows.textContent = String(Math.max(0, G.arrows));
      elArrowPill.classList.toggle('is-low', G.arrows <= 2);
      var pct = Math.min(100, Math.round((G.roundScore / G.goal) * 100));
      elGoalFill.style.width = pct + '%';
      elGoalTxt.textContent = U.num(G.roundScore) + ' / ' + U.num(G.goal);
      var on = G.target && G.target.type === 'boss';
      elBoss.classList.toggle('is-on', !!on);
      if (on) {
        var pips = elBPips.children;
        for (var i = 0; i < pips.length; i++) pips[i].className = i < G.target.hp ? 'on' : '';
      }
      var absW = Math.abs(G.wind);
      elWVal.textContent = absW.toFixed(1);
      elWArrow.textContent = Math.abs(G.wind) < 0.05 ? '•' : (G.wind > 0 ? '▶' : '◀');
      elWArrow.style.transform = 'scaleY(' + (0.85 + Math.min(0.6, absW * 0.09)) + ')';
      elWFill.style.width = Math.min(100, (absW / 7) * 50) + '%';
      elWFill.style.left = G.wind >= 0 ? '50%' : (50 - Math.min(50, (absW / 7) * 50)) + '%';
      elWFill.style.background = absW >= 4 ? 'linear-gradient(90deg,#ff8a3d,#ffd166)' : 'linear-gradient(90deg,#3ee7ff,#7dffd4)';
      elWind.classList.toggle('is-strong', absW >= 4);
      elFocusBtn.classList.toggle('is-live', G.focusT > 0);
      elFocusBtn.classList.toggle('is-cool', G.focusCd > 0 && G.focusT <= 0);
      elFocusCd.textContent = G.focusT > 0 ? G.focusT.toFixed(1) + 's' : (G.focusCd > 0 ? Math.ceil(G.focusCd) + 's' : '');
    }

    function showBanner(t, s, ms) {
      elBannerT.textContent = t;
      elBannerS.textContent = s || '';
      elBanner.classList.add('is-on');
      G.bannerT = (ms || 1500) / 1000;
    }
    function showPop(html, cls, ms) {
      elPop.innerHTML = html;
      elPop.className = 'is-on' + (cls ? ' ' + cls : '');
      G.popT = (ms || 1100) / 1000;
    }

    /* -------- 파티클 -------- */
    function burstWorld(x, y, z, n, colors, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.283, v = U.rand(0.2, 1) * (spd || 1);
        G.parts.push({
          x: x, y: y, z: z,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: U.rand(-0.6, 0.9) * (spd || 1),
          life: 0, ttl: U.rand(0.4, 0.95), color: U.pick(colors), size: U.rand(1.6, 3.6)
        });
      }
      if (G.parts.length > 320) G.parts.splice(0, G.parts.length - 320);
    }
    function burstScreen(x, y, n, colors, spd) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.283, v = U.rand(0.3, 1) * (spd || 220);
        G.parts.push({
          sx: x, sy: y,
          vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: 0, ttl: U.rand(0.3, 0.7), color: U.pick(colors), size: U.rand(1.4, 3.2)
        });
      }
    }

    /* ============================================================
       사운드 — WebAudio 신스 (활 당김 · 발사 · 명중 · 불스아이 · 바람)
       ============================================================ */
    function buildSynth() {
      var actx = null, master = null, closed = false, noiseBuf = null, amb = null, ambGain = null, ambFilter = null;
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
            master.gain.value = 0.34;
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
            var len = Math.floor(c.sampleRate * 0.7);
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
      /* 바람 앰비언트 — 첫 상호작용 이후 상시 루프, 세기만 갱신 */
      function ambient(level) {
        if (closed) return;
        var c = ac(); if (!c) { return; }
        try {
          if (!amb) {
            var len = Math.floor(c.sampleRate * 2);
            var b = c.createBuffer(1, len, c.sampleRate);
            var d = b.getChannelData(0);
            var last = 0;
            for (var i = 0; i < len; i++) {
              var w = Math.random() * 2 - 1;
              last = (last + 0.06 * w) / 1.06;
              d[i] = last * 3.2;
            }
            amb = c.createBufferSource();
            amb.buffer = b; amb.loop = true;
            ambFilter = c.createBiquadFilter();
            ambFilter.type = 'bandpass';
            ambFilter.frequency.value = 620;
            ambFilter.Q.value = 0.7;
            ambGain = c.createGain();
            ambGain.gain.value = 0.0001;
            amb.connect(ambFilter); ambFilter.connect(ambGain); ambGain.connect(master);
            amb.start();
          }
          var target = muted() ? 0.0001 : Math.max(0.0001, Math.min(0.075, level * 0.016));
          ambGain.gain.setTargetAtTime(target, c.currentTime, 0.35);
          ambFilter.frequency.setTargetAtTime(420 + level * 120, c.currentTime, 0.4);
        } catch (e) { }
      }
      return {
        unlock: function () { ac(); },
        ambient: ambient,
        creak: function (p) {
          noise({ freq: 260 + p * 420, to: 180 + p * 220, dur: 0.13, gain: 0.05, filter: 'bandpass', q: 2.4 });
          tone({ freq: 92 + p * 60, to: 70 + p * 40, dur: 0.1, type: 'triangle', gain: 0.035 });
        },
        release: function (p) {
          noise({ freq: 1500 + p * 1400, to: 260, dur: 0.2, gain: 0.16, q: 0.9 });
          tone({ freq: 360 + p * 180, to: 120, dur: 0.16, type: 'sawtooth', gain: 0.07 });
        },
        fly: function () {
          noise({ freq: 2600, to: 900, dur: 0.3, gain: 0.045, filter: 'highpass', q: 0.6 });
        },
        thud: function (pts) {
          noise({ freq: 420, to: 110, dur: 0.16, gain: 0.2, filter: 'lowpass', q: 1.1 });
          tone({ freq: 180 + pts * 12, to: 82, dur: 0.15, type: 'sine', gain: 0.18 });
          tone({ freq: 720 + pts * 30, dur: 0.05, type: 'triangle', gain: 0.05, delay: 0.01 });
        },
        bull: function () {
          [1046, 1318, 1568, 2093].forEach(function (f, i) {
            tone({ freq: f, dur: 0.26, type: 'triangle', gain: 0.13, delay: i * 0.062 });
          });
          tone({ freq: 3136, dur: 0.5, type: 'sine', gain: 0.07, delay: 0.2 });
        },
        clang: function () {
          tone({ freq: 1720, to: 640, dur: 0.16, type: 'square', gain: 0.09 });
          noise({ freq: 2400, to: 900, dur: 0.12, gain: 0.09, q: 2.2 });
        },
        crack: function () {
          noise({ freq: 900, to: 120, dur: 0.34, gain: 0.24, filter: 'lowpass', q: 0.8 });
          tone({ freq: 260, to: 60, dur: 0.3, type: 'sawtooth', gain: 0.12 });
        },
        focus: function () {
          tone({ freq: 420, to: 1180, dur: 0.24, type: 'sine', gain: 0.08 });
          tone({ freq: 1600, dur: 0.2, type: 'sine', gain: 0.03, delay: 0.07 });
        },
        clear: function () {
          [523, 659, 784, 1046, 1318].forEach(function (f, i) {
            tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.14, delay: i * 0.08 });
          });
        },
        fail: function () {
          [420, 352, 294, 220].forEach(function (f, i) {
            tone({ freq: f, dur: 0.32, type: 'sine', gain: 0.14, delay: i * 0.11 });
          });
        },
        coin: function () {
          tone({ freq: 980, to: 1310, dur: 0.08, type: 'triangle', gain: 0.13 });
          tone({ freq: 1560, dur: 0.1, type: 'triangle', gain: 0.08, delay: 0.07 });
        },
        click: function () { tone({ freq: 520, to: 640, dur: 0.05, type: 'triangle', gain: 0.07 }); },
        close: function () {
          closed = true;
          try { if (amb) { amb.stop(); amb.disconnect(); } } catch (e) { }
          try { if (ambGain) ambGain.disconnect(); if (ambFilter) ambFilter.disconnect(); } catch (e) { }
          amb = ambGain = ambFilter = null;
          try { if (master) master.disconnect(); } catch (e) { }
          try { if (actx && actx.close) actx.close(); } catch (e) { }
          actx = null; master = null;
        }
      };
    }

    /* ============================================================
       라운드 · 판 흐름
       ============================================================ */
    function startGame() {
      G.phase = 'aim';
      G.paused = false;
      G.round = 1; G.dist = 15; G.goal = goalForRound(1); G.roundScore = 0;
      G.score = 0; G.arrows = MAX_ARROWS; G.streak = 0; G.mult = 1;
      G.bestStreak = 0; G.bull = 0; G.shots = 0; G.hits = 0;
      G.stuck = []; G.parts = []; G.arrow = null; G.ended = false;
      G.power = 0.45; G.pitch = 0.045; G.yaw = 0; G.drawing = false; G.keyCharge = false;
      G.focusT = 0; G.focusCd = 0; G.zoom = 1;
      elStart.hidden = true; elPause.hidden = true; elOver.hidden = true;
      store.plays += 1; saveStore();
      api.addPlay && api.addPlay();
      setupRound(1);
      showBanner('ROUND 1', '15m · 바람 ' + Math.abs(G.wind).toFixed(1) + ' m/s', 1700);
      introHint();
      SND.unlock(); SND.click();
    }

    function setupRound(n) {
      G.round = n;
      G.dist = distForRound(n);
      G.goal = goalForRound(n);
      G.roundScore = 0;
      /* 바람 — 라운드마다 강해지고 방향이 바뀐다 */
      var base = Math.min(7.2, 0.8 + (n - 1) * 0.55);
      var dir = Math.random() < 0.5 ? -1 : 1;
      G.wind = base * dir * U.rand(0.72, 1.08);
      if (n <= 1) G.wind = U.rand(0.6, 1.2) * dir;
      G.windY = (n >= 3 && Math.random() < 0.55) ? U.rand(-1, 1) * Math.min(2.2, base * 0.32) : 0;
      G.windT = 0;
      G.target = makeTarget(n);
      G.bonus = makeBonus(n);
      G.stuck = [];
      G.parts = [];
      if (G.round > 1) { elPop.className = ''; G.popT = 0; }
      var aim0 = solveAim(G.power || 0.45, { coarse: true });
      if (aim0) { G.pitch = aim0.pitch; G.yaw = aim0.yaw; }
      G.arrow = null;
      G.slowmo = 0;
      G.pendingClear = false;
      G.pendingOver = false;
      updateHud();
      if (n > 1) SND.clear && SND.clear();
    }

    function introHint() {
      elHint.textContent = '화면을 끌어 조준 · 더 당길수록 강해요';
      G.hintT = 4.2;
    }

    function windNow() {
      var g = 1 + Math.sin(G.t * 1.35 + G.windT) * 0.16 + Math.sin(G.t * 0.51) * 0.09;
      return { x: G.wind * g, y: G.windY * g };
    }

    function swayAmp() {
      if (G.focusT > 0) return 0.0008;
      var hold = G.drawing ? Math.min(1, G.holdT / 3.2) : 0;
      return 0.0030 + hold * 0.0042;
    }
    function swayOffset() {
      var t = G.t;
      var amp = swayAmp();
      return {
        x: Math.sin(t * 2.05) * amp + Math.sin(t * 3.63 + 1.1) * amp * 0.42,
        y: Math.sin(t * 1.72 + 0.6) * amp * 0.78 + Math.sin(t * 4.1 + 2.2) * amp * 0.26
      };
    }
    function aimAngles() {
      var s = swayOffset();
      return { pitch: G.pitch + s.y, yaw: G.yaw + s.x };
    }

    /* ============================================================
       화살 물리
       ============================================================ */
    function speedFor(p) { return 28 + U.clamp(p, 0, 1) * 26; }

    function simulate(power, pitch, yaw, maxZ, withWind) {
      var sp = speedFor(power);
      var vx = Math.sin(yaw) * sp, vy = Math.sin(pitch) * sp, vz = Math.cos(pitch) * Math.cos(yaw) * sp;
      var x = 0, y = ARROW_Y0, z = ARROW_Z0;
      var pts = [{ x: x, y: y, z: z }];
      var w = withWind === false ? { x: 0, y: 0 } : windNow();
      var h = 0.014, guard = 0, limit = Math.min(G.dist, maxZ);
      while (z < limit && guard < 900) {
        vy -= GRAV * h;
        vx += w.x * WINDF * h;
        vy += w.y * WINDF * 0.55 * h;
        x += vx * h; y += vy * h; z += vz * h;
        guard++;
        if (guard % 5 === 0 && pts.length < 90) pts.push({ x: x, y: y, z: z });
      }
      pts.push({ x: x, y: y, z: Math.min(z, limit) });
      return { pts: pts, x: x, y: y, z: z, t: guard * h, speed: sp };
    }

    function guideFrac() {
      var n = G.round;
      var f = n <= 2 ? 1 : (n <= 4 ? 0.8 : (n <= 6 ? 0.62 : (n <= 8 ? 0.5 : 0.42)));
      if (G.focusT > 0) f = Math.min(1, f * 1.65);
      return f;
    }

    /* -------- 발사 -------- */
    function fire() {
      if (G.phase !== 'aim' || G.paused) return;
      if (G.arrows <= 0) return;
      var p = U.clamp(G.power, 0.18, 1);
      var a = aimAngles();
      var sp = speedFor(p);
      G.arrow = {
        x: 0, y: ARROW_Y0, z: ARROW_Z0,
        vx: Math.sin(a.yaw) * sp, vy: Math.sin(a.pitch) * sp, vz: Math.cos(a.pitch) * Math.cos(a.yaw) * sp,
        trail: [], stuck: false, t: 0, spin: 0
      };
      G.phase = 'flight';
      G.arrows -= 1;
      G.shots += 1;
      G.drawing = false; G.keyCharge = false; G.holdT = 0;
      G.slowmo = 0;
      G.pendingClear = false;
      G.pendingOver = false;
      elPower.classList.remove('is-on');
      updateHud();
      SND.release(p); SND.fly();
      burstScreen(W / 2, H - 40, 10, ['#9ff2ff', '#ffd166'], 140);
    }

    function stepArrow(dt) {
      var a = G.arrow;
      if (!a) return;
      var w = windNow();
      var steps = Math.max(1, Math.ceil(dt / 0.004));
      var h = dt / steps;
      for (var i = 0; i < steps; i++) {
        a.vy -= GRAV * h;
        a.vx += w.x * WINDF * h;
        a.vy += w.y * WINDF * 0.55 * h;
        a.x += a.vx * h; a.y += a.vy * h; a.z += a.vz * h;
        a.t += h;
        a.spin += h * 8;
        if (a.z >= G.dist) {
          a.z = G.dist;
          resolveImpact(a);
          return;
        }
        if (a.y < -3 || a.t > 8) { resolveImpact(a, true); return; }
      }
      a.trail.push({ x: a.x, y: a.y, z: a.z });
      if (a.trail.length > 22) a.trail.shift();
    }

    /* ============================================================
       명중 판정
       ============================================================ */
    function resolveImpact(a, fell) {
      var T = G.target;
      var dx = a.x - T.x, dy = a.y - T.y;
      var r = Math.sqrt(dx * dx + dy * dy);
      var frac = r / T.R;
      var stoppedAt = { x: a.x, y: a.y, z: G.dist };

      /* 회전 방패 판정 */
      var blocked = false;
      if (T.shieldGap > 0 && T.type !== 'boss' && !fell) {
        var ang = Math.atan2(dy, dx);        /* -π..π */
        var half = (6.2832 - T.shieldGap) / 2;
        var d = Math.abs(((ang - T.shieldAng + Math.PI * 3) % 6.2832) - Math.PI);
        if (d > half) blocked = true;
      }
      if (blocked) {
        T.shieldFlash = 1;
        T.shakeT = 0.26;
        G.streak = 0; G.mult = 1;
        stuckArrow(stoppedAt, dx, dy, frac);
        showPop('🛡 BLOCKED<small>방패에 막혔어요</small>', 'is-miss', 1100);
        SND.clang();
        burstWorld(a.x, a.y, G.dist, 16, ['#9ad8ff', '#ffffff'], 1.1);
        afterShot(0, false);
        return;
      }

      /* 보너스(황금 사과 / 네온 드론) 판정 */
      if (G.bonus && G.bonus.alive && !fell) {
        var B = G.bonus;
        var bd = Math.sqrt((a.x - B.x) * (a.x - B.x) + (a.y - B.y) * (a.y - B.y));
        if (bd <= B.R * 1.25) {
          B.alive = false; B.taken = 1;
          var bonusPts = Math.round((B.kind === 'drone' ? 90 : 60) * G.mult);
          G.score += bonusPts; G.roundScore += bonusPts;
          G.arrows += 1;
          G.hits += 1;
          stuckArrow(stoppedAt, a.x - T.x, a.y - T.y, frac);
          showPop('✨ ' + (B.kind === 'drone' ? 'NEON DRONE' : 'GOLDEN APPLE') + '<small>+' + bonusPts + ' · 🏹 +1</small>', '', 1200);
          SND.bull();
          burstWorld(a.x, a.y, G.dist, 30, ['#ffd166', '#fff1c9', '#7dffd4'], 1.4);
          G.shake = 5;
          afterShot(bonusPts, true);
          return;
        }
      }

      if (fell || frac > 1.32) {
        G.streak = 0; G.mult = 1;
        showPop('MISS<small>바람과 각도를 다시 맞춰 보세요</small>', 'is-miss', 1100);
        SND.click();
        burstWorld(a.x, Math.max(a.y, -0.4), G.dist, 8, ['#5f7495', '#9aa8c7'], 0.7);
        afterShot(0, false);
        return;
      }
      if (frac > 1) {
        G.streak = 0; G.mult = 1;
        showPop('OUT<small>과녁 가장자리를 스쳤어요</small>', 'is-miss', 1000);
        SND.thud(1);
        afterShot(0, false);
        return;
      }

      /* 보스 코어 */
      if (T.type === 'boss') {
        var coreFrac = r / T.core;
        if (coreFrac <= 1) {
          T.hp -= 1;
          T.coreHit = (T.coreHit || 0) + 1;
          T.flash = 1; T.shakeT = 0.34;
          G.streak += 2; G.mult = multFor(G.streak);
          var cp = Math.round(34 * G.mult);
          G.score += cp; G.roundScore += cp; G.hits += 1; G.bull += 1;
          stuckArrow(stoppedAt, dx, dy, frac);
          showPop('CORE HIT<small>+' + cp + ' · 코어 ' + Math.max(0, T.hp) + '/3</small>', '', 1200);
          SND.crack();
          burstWorld(a.x, a.y, G.dist, 26, ['#ff56d1', '#ffd166', '#ffffff'], 1.5);
          G.shake = 7;
          G.slowmo = 0.4;
          updateHud();
          if (T.hp <= 0) { afterShot(cp, true, 'boss'); return; }
          afterShot(cp, true);
          return;
        }
        T.coreHit = 0;
        var armorPts = Math.round(4 * G.mult);
        G.score += armorPts; G.roundScore += armorPts;
        G.streak = 0; G.mult = 1;
        stuckArrow(stoppedAt, dx, dy, frac);
        showPop('ARMOR<small>코어를 노려요</small>', 'is-miss', 1000);
        SND.thud(3);
        burstWorld(a.x, a.y, G.dist, 10, ['#7f96b8', '#ffb0ea'], 0.8);
        afterShot(armorPts, false);
        return;
      }

      /* 일반 과녁 */
      var info = ringInfo(frac);
      if (!info) {
        G.streak = 0; G.mult = 1;
        showPop('MISS', 'is-miss', 900);
        afterShot(0, false);
        return;
      }
      var distBonus = G.dist >= 70 ? 6 : (G.dist >= 50 ? 4 : (G.dist >= 30 ? 2 : 0));
      var gain = (info.x ? 12 : info.pts) + distBonus;
      if (info.x) { G.streak += 2; G.bull += 1; G.arrows += 1; }
      else if (info.pts >= 9) G.streak += 1;
      else if (info.pts <= 7) G.streak = Math.max(0, G.streak - 1);
      G.mult = multFor(G.streak);
      var pts = Math.round(gain * G.mult);
      G.score += pts; G.roundScore += pts; G.hits += 1;
      stuckArrow(stoppedAt, dx, dy, frac);

      if (info.x) {
        showPop('X-RING BULLSEYE<small>+' + pts + ' · 🏹 +1 · ×' + G.mult + '</small>', '', 1500);
        SND.bull();
        burstWorld(a.x, a.y, G.dist, 42, ['#ffd166', '#fff1c9', '#ff9f5a', '#ffffff'], 1.7);
        G.shake = 6;
        G.slowmo = 0.55;
      } else if (info.pts === 10) {
        showPop('10 RING +' + pts, '', 900);
        SND.thud(10);
        burstWorld(a.x, a.y, G.dist, 22, ['#ffd166', '#ffe9a8'], 1.2);
        G.shake = 3;
      } else {
        showPop('+' + pts + '<small>' + info.ring + ' RING · ×' + G.mult + '</small>', '', 850);
        SND.thud(info.pts);
        burstWorld(a.x, a.y, G.dist, 12, [info.color, '#ffffff'], 0.9);
        G.shake = 2;
      }
      if (G.streak > G.bestStreak) G.bestStreak = G.streak;
      afterShot(pts, true);
    }

    function stuckArrow(at, dx, dy, frac) {
      G.stuck.push({ x: at.x, y: at.y, z: G.dist, dx: dx, dy: dy, frac: frac, t: 0, wob: 1 });
      if (G.stuck.length > 7) G.stuck.shift();
    }

    /* -------- 한 발 정산 -------- */
    function afterShot(pts, hit, flag) {
      G.phase = 'result';
      G.waitT = 0.5 + (flag === 'boss' ? 0.9 : 0);
      G.lastHit = hit;
      updateHud();

      var bossDead = false;
      if (flag === 'boss') {
        bossDead = true;
        var bonus = 220 + G.round * 70;
        G.score += bonus; G.roundScore += bonus;
        showBanner('BOSS DOWN!', '+' + U.num(bonus) + ' · 코어 3연타', 2000);
      }
      if (bossDead || G.roundScore >= G.goal) {
        G.pendingClear = true;
      } else if (G.arrows <= 0) {
        G.pendingOver = true;
      }
    }

    function nextRound() {
      var bonus = 150 + G.round * 55;
      G.score += bonus;
      var n = G.round + 1;
      G.arrows += 3;
      setupRound(n);
      updateHud();
      showBanner('ROUND ' + n, G.dist + 'm · 목표 ' + G.goal + '점 · 🏹 +3', 1800);
      G.phase = 'aim';
      G.pendingClear = false;
      introHint();
    }

    function gameOver() {
      G.phase = 'over';
      G.ended = true;
      var acc = G.shots ? Math.round((G.hits / G.shots) * 100) : 0;
      var reward = U.clamp(Math.round(G.score / 80) + G.round * 2, 1, 40);
      var isBest = false;
      try { isBest = api.setBest ? api.setBest(G.score) : false; } catch (e) { }
      if (G.score > store.best) { store.best = G.score; }
      store.bull += G.bull;
      store.rounds = Math.max(store.rounds, G.round);
      saveStore();
      if (api.addCoins) api.addCoins(reward, '네온 양궁 마스터 점수');
      SND.fail();
      elOverEmoji.textContent = isBest ? '🏆' : '🏹';
      elOverTitle.textContent = isBest ? '최고 기록 갱신!' : '라운드 종료';
      elOverSub.textContent = 'ROUND ' + G.round + ' · ' + G.dist + 'm · 목표 ' + U.num(G.goal) + '점';
      elOverScore.textContent = U.num(G.score);
      elOverRound.textContent = String(G.round);
      elOverBull.textContent = String(G.bull);
      elOverAcc.textContent = acc + '%';
      elOverReward.textContent = '+ 🪙 ' + reward + ' 코인';
      elOverBest.textContent = '최고 ' + U.num(store.best) + '점 · 최다 콤보 ' + G.bestStreak;
      elOver.hidden = false;
      updateHud();
    }

    /* ============================================================
       입력
       ============================================================ */
    var ptr = { down: false, id: null };

    function canvasPos(e) {
      var r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (W / Math.max(1, r.width)), y: (e.clientY - r.top) * (H / Math.max(1, r.height)) };
    }

    function onDown(e) {
      if (G.paused) return;
      SND.unlock();
      if (G.phase !== 'aim') return;
      if (e.button != null && e.button > 0) return;
      e.preventDefault();
      ptr.down = true; ptr.id = e.pointerId;
      try { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); } catch (err) { }
      G.anchor = canvasPos(e);
      G.cur = { x: G.anchor.x, y: G.anchor.y };
      G.basePitch = G.pitch; G.baseYaw = G.yaw;
      G.drawing = true; G.holdT = 0; G.creakT = 0;
      G.power = 0.45;
      updatePowerUi();
    }

    function onMove(e) {
      if (!ptr.down || G.paused) return;
      var p = canvasPos(e);
      G.cur = p;
      var dx = p.x - G.anchor.x, dy = p.y - G.anchor.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      G.dragLen = len;
      var maxD = Math.min(W, H) * 0.5;
      G.power = U.clamp(0.45 + (len / maxD) * 0.55, 0.45, 1);
      /* 조준 — 끄는 방향으로 조준선이 따라온다 */
      G.yaw = U.clamp(G.baseYaw + (dx / (W * 0.5)) * 0.105, -0.12, 0.12);
      G.pitch = U.clamp(G.basePitch - (dy / (H * 0.42)) * 0.26, -0.05, 0.58);
      updatePowerUi();
    }

    function onUp(e) {
      if (!ptr.down) return;
      ptr.down = false;
      if (cv.releasePointerCapture) { try { cv.releasePointerCapture(e.pointerId); } catch (err) { } }
      if (!G.drawing) return;
      G.drawing = false;
      G.holdT = 0;
      elPower.classList.remove('is-on');
      fire();
    }

    function onCancel() {
      ptr.down = false; G.drawing = false; G.holdT = 0;
      elPower.classList.remove('is-on');
    }

    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onCancel);
    cv.addEventListener('pointerleave', function (e) { if (ptr.down && e.pointerType === 'mouse') { } });
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    function updatePowerUi() {
      elPower.classList.toggle('is-on', G.drawing || G.keyCharge);
      elPwFill.style.width = Math.round(U.clamp(G.power, 0, 1) * 100) + '%';
      elPwTxt.textContent = Math.round(U.clamp(G.power, 0, 1) * 100) + '%';
    }

    /* -------- 포커스 -------- */
    function doFocus() {
      if (G.paused || G.phase === 'start' || G.phase === 'over') return;
      if (G.focusCd > 0 || G.focusT > 0) return;
      G.focusT = 2.0; G.focusCd = 6.0;
      SND.unlock(); SND.focus();
      updateHud();
      burstScreen(W / 2, horizon + 40, 18, ['#ffd166', '#fff1c9', '#9ff2ff'], 200);
    }
    elFocusBtn.addEventListener('click', function (e) { e.preventDefault(); doFocus(); });

    /* -------- 일시정지 -------- */
    function setPaused(on) {
      if (G.phase === 'start' || G.phase === 'over') return;
      G.paused = !!on;
      elPause.hidden = !G.paused;
      if (G.paused) { G.drawing = false; G.keyCharge = false; elPower.classList.remove('is-on'); SND.click(); }
    }
    wrap.querySelector('#arPauseBtn').addEventListener('click', function () { setPaused(!G.paused); });
    wrap.querySelector('#arResumeBtn').addEventListener('click', function () { setPaused(false); });
    wrap.querySelector('#arRestartBtn').addEventListener('click', function () { setPaused(false); startGame(); });
    wrap.querySelector('#arHomeBtn').addEventListener('click', function () { api.back && api.back(); });
    wrap.querySelector('#arOverHomeBtn').addEventListener('click', function () { api.back && api.back(); });
    wrap.querySelector('#arAgainBtn').addEventListener('click', function () { SND.click(); startGame(); });
    elStartBtn.addEventListener('click', function () { startGame(); });

    /* -------- 키보드 -------- */
    function typingTarget(e) {
      var t = e.target;
      if (!t) return false;
      var tag = (t.tagName || '').toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
    }
    function onKey(e) {
      if (typingTarget(e) || e.altKey || e.ctrlKey || e.metaKey) return;
      var k = e.key;
      if (k === 'p' || k === 'P' || k === 'Escape') {
        e.preventDefault();
        if (G.phase !== 'start' && G.phase !== 'over') setPaused(!G.paused);
        return;
      }
      if (G.phase === 'start') {
        if (k === ' ' || k === 'Enter') { e.preventDefault(); startGame(); }
        return;
      }
      if (G.phase === 'over') {
        if (k === ' ' || k === 'Enter') { e.preventDefault(); startGame(); }
        return;
      }
      if (G.paused) return;
      if (G.phase !== 'aim') return;
      if (k === 'ArrowLeft') { G.yaw = U.clamp(G.yaw - 0.004, -0.12, 0.12); e.preventDefault(); }
      else if (k === 'ArrowRight') { G.yaw = U.clamp(G.yaw + 0.004, -0.12, 0.12); e.preventDefault(); }
      else if (k === 'ArrowUp') { G.pitch = U.clamp(G.pitch + 0.0035, -0.05, 0.58); e.preventDefault(); }
      else if (k === 'ArrowDown') { G.pitch = U.clamp(G.pitch - 0.0035, -0.05, 0.58); e.preventDefault(); }
      else if (k === 'f' || k === 'F') { doFocus(); e.preventDefault(); }
      else if (k === ' ') {
        e.preventDefault();
        if (!G.keyCharge) { G.keyCharge = true; G.holdT = 0; G.power = 0.45; SND.unlock(); }
      }
    }
    function onKeyUp(e) {
      var k = e.key;
      if (k === ' ' && G.keyCharge) {
        e.preventDefault();
        G.keyCharge = false;
        elPower.classList.remove('is-on');
        fire();
      }
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && (G.phase === 'aim' || G.phase === 'flight')) setPaused(true);
    });

    /* ============================================================
       업데이트
       ============================================================ */
    function update(dt, raw) {
      G.t += dt;
      G.zoom = U.lerp(G.zoom, G.focusT > 0 ? 1.3 : 1, Math.min(1, raw * 5.5));
      zoomS = G.zoom;
      if (G.focusT > 0) { G.focusT = Math.max(0, G.focusT - raw); }
      if (G.focusCd > 0) { G.focusCd = Math.max(0, G.focusCd - raw); if (G.focusCd === 0) updateHud(); }
      if (G.shake > 0) G.shake = Math.max(0, G.shake - raw * 22);
      if (G.bannerT > 0) { G.bannerT -= raw; if (G.bannerT <= 0) elBanner.classList.remove('is-on'); }
      if (G.popT > 0) { G.popT -= raw; if (G.popT <= 0) elPop.className = ''; }
      if (G.slowmo > 0) G.slowmo = Math.max(0, G.slowmo - raw);
      if (G.hintT > 0) { G.hintT -= raw; if (G.hintT <= 0) elHint.textContent = ''; }

      /* 키보드 파워 차징 */
      if (G.keyCharge) {
        G.power = U.clamp(G.power + raw * 0.7, 0.45, 1);
        G.holdT += raw;
        updatePowerUi();
      }
      if (G.drawing) {
        G.holdT += raw;
        G.creakT = (G.creakT || 0) + raw;
        if (G.creakT > 0.22) { G.creakT = 0; SND.creak(G.power); }
      }

      /* 과녁 애니메이션 */
      var T = G.target;
      if (T) {
        T.born = Math.min(1, (T.born || 0) + raw * 3.2);
        T.flash = Math.max(0, (T.flash || 0) - raw * 2.4);
        T.shakeT = Math.max(0, (T.shakeT || 0) - raw);
        T.shieldFlash = Math.max(0, (T.shieldFlash || 0) - raw * 2.2);
        var tt = G.t + T.ph;
        T.x = T.bx + Math.sin(tt * T.sp) * T.ampX;
        T.y = T.by + Math.sin(tt * T.sp * 1.27 + 0.8) * T.ampY;
        if (T.shieldSpd) T.shieldAng += T.shieldSpd * dt;
      }
      var B = G.bonus;
      if (B && B.alive) {
        B.t += dt;
        B.x = B.ampX + Math.sin(G.t * B.sp + B.ph) * 0.32;
        B.y = 2.32 + Math.sin(G.t * B.sp * 1.6 + B.ph * 1.7) * B.ampY * 0.42;
      }

      /* 화살 */
      if (G.phase === 'flight') stepArrow(dt);

      /* 꽂힌 화살 잔진동 */
      for (var i = 0; i < G.stuck.length; i++) G.stuck[i].t += dt;

      /* 파티클 */
      for (var p = G.parts.length - 1; p >= 0; p--) {
        var o = G.parts[p];
        o.life += dt;
        if (o.life >= o.ttl) { G.parts.splice(p, 1); continue; }
        if (o.sx != null) {
          o.x = (o.x || o.sx) + o.vx * dt;
          o.y = (o.y || o.sy) + o.vy * dt;
          o.vy += 260 * dt;
        } else {
          o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt;
          o.vy -= 1.6 * dt;
        }
      }

      /* 바람 앰비언트 */
      if ((G.t * 10 | 0) % 4 === 0) SND.ambient(Math.abs(G.wind) + Math.abs(G.windY));

      /* HUD 갱신(바람 세기 실시간) */
      if (!G.hudT || G.t - G.hudT > 0.12) { G.hudT = G.t; updateHud(); }

      /* 페이즈 전환 */
      if (G.phase === 'result') {
        G.waitT -= raw;
        if (G.waitT <= 0) {
          G.arrow = null;
          if (G.pendingClear) {
            G.phase = 'clear'; G.waitT = 1.3;
            var b = 150 + G.round * 55;
            showBanner('ROUND CLEAR!', '+' + U.num(b) + ' · 🏹 +3 지급', 1600);
            SND.clear();
            burstScreen(W / 2, horizon, 40, ['#ffd166', '#7dffd4', '#9ff2ff', '#ff56d1'], 320);
          } else if (G.pendingOver) {
            gameOver();
          } else {
            G.phase = 'aim';
          }
        }
      } else if (G.phase === 'clear') {
        G.waitT -= raw;
        if (G.waitT <= 0) nextRound();
      }
    }

    /* ============================================================
       그리기
       ============================================================ */
    function draw(ts) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      var sh = G.shake > 0.2 ? G.shake : 0;
      var ox = sh ? U.rand(-sh, sh) : 0, oy = sh ? U.rand(-sh, sh) : 0;
      ctx.save();
      ctx.translate(ox, oy);

      drawSky();
      drawLane();
      drawWindStreaks(dtView);
      drawTargetPlane();
      drawBonus();
      drawStuck();
      drawArrow();
      drawGuide();
      drawBow();
      drawParts();
      ctx.restore();
      drawVignette();
    }
    var dtView = 1 / 60;

    function drawSky() {
      var g = ctx.createLinearGradient(0, -20, 0, horizon + 30);
      g.addColorStop(0, '#04060d');
      g.addColorStop(0.45, '#081428');
      g.addColorStop(0.82, '#102744');
      g.addColorStop(1, '#1b3a5c');
      ctx.fillStyle = g;
      ctx.fillRect(-30, -30, W + 60, horizon + 60);

      /* 별 */
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var tw = 0.55 + 0.45 * Math.sin(G.t * s.tw + i);
        ctx.globalAlpha = s.a * tw * 0.9;
        ctx.fillStyle = '#dff2ff';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;

      /* 달 */
      var mx = W * 0.85, my = horizon * 0.28, mr = Math.max(10, W * 0.028);
      var mg = ctx.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 4.2);
      mg.addColorStop(0, 'rgba(180,230,255,.34)');
      mg.addColorStop(0.4, 'rgba(120,180,255,.10)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(mx, my, mr * 4.2, 0, 6.283); ctx.fill();
      var mgg = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.2, mx, my, mr);
      mgg.addColorStop(0, '#f4fbff');
      mgg.addColorStop(1, '#a9d4f5');
      ctx.fillStyle = mgg;
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.283); ctx.fill();

      /* 스카이라인 */
      for (var b = 0; b < skyline.length; b++) {
        var sk = skyline[b];
        var y = horizon - sk.h;
        ctx.fillStyle = 'rgba(6,12,24,.92)';
        ctx.fillRect(sk.x, y, sk.w, sk.h + 2);
        ctx.strokeStyle = sk.hue === 190 ? 'rgba(62,231,255,.5)' : 'rgba(255,86,209,.45)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(sk.x, y); ctx.lineTo(sk.x + sk.w, y); ctx.stroke();
        if (sk.win) {
          ctx.fillStyle = sk.hue === 190 ? 'rgba(62,231,255,.4)' : 'rgba(255,86,209,.34)';
          for (var wy = y + 5; wy < horizon - 4; wy += 7) {
            for (var wx = sk.x + 4; wx < sk.x + sk.w - 4; wx += 8) {
              if ((wx * 7 + wy * 3 + b * 11) % 29 < 9) ctx.fillRect(wx, wy, 2.4, 2.4);
            }
          }
        }
      }
      /* 지평선 네온 */
      var hg = ctx.createLinearGradient(0, horizon - 2, 0, horizon + 9);
      hg.addColorStop(0, 'rgba(62,231,255,.55)');
      hg.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(-20, horizon - 1, W + 40, 10);
    }

    function drawLane() {
      var g = ctx.createLinearGradient(0, horizon, 0, H);
      g.addColorStop(0, '#0a1a30');
      g.addColorStop(0.35, '#081020');
      g.addColorStop(1, '#04070d');
      ctx.fillStyle = g;
      ctx.fillRect(-20, horizon, W + 40, H - horizon + 30);

      /* 원근 그리드 */
      ctx.strokeStyle = 'rgba(62,231,255,.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var i = -8; i <= 8; i++) {
        var xb = W / 2 + i * (W * 0.14);
        ctx.moveTo(W / 2 + i * 2, horizon);
        ctx.lineTo(xb, H + 30);
      }
      ctx.stroke();

      /* 거리 눈금 */
      var marks = [15, 30, 50, 70];
      for (var m = 0; m < marks.length; m++) {
        var z = marks[m];
        if (z > Math.max(G.dist, 30) + 12) continue;
        var pt = proj(0, 0, z);
        var half = (3.6 * pt.s);
        var cur = z === G.dist;
        ctx.strokeStyle = cur ? 'rgba(255,209,102,.5)' : 'rgba(120,180,255,.16)';
        ctx.lineWidth = cur ? 2 : 1;
        ctx.setLineDash(cur ? [] : [6, 10]);
        ctx.beginPath(); ctx.moveTo(W / 2 - half, pt.y); ctx.lineTo(W / 2 + half, pt.y); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '800 ' + Math.max(8, Math.round(W * 0.021)) + 'px ' + FONT;
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillStyle = cur ? 'rgba(255,209,102,.85)' : 'rgba(130,170,220,.45)';
        ctx.fillText(z + 'm', W / 2 - half - 26, pt.y);
      }

      /* 네온 레일 */
      for (var side = -1; side <= 1; side += 2) {
        ctx.beginPath();
        var started = false;
        for (var zz = 2; zz <= G.dist + 16; zz += 3) {
          var pp = proj(side * 3.6, 0, zz);
          if (!started) { ctx.moveTo(pp.x, pp.y); started = true; } else ctx.lineTo(pp.x, pp.y);
        }
        ctx.strokeStyle = side < 0 ? 'rgba(62,231,255,.42)' : 'rgba(255,86,209,.38)';
        ctx.lineWidth = 2;
        ctx.shadowColor = side < 0 ? 'rgba(62,231,255,.8)' : 'rgba(255,86,209,.7)';
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      /* 중앙 조준 레일 */
      ctx.strokeStyle = 'rgba(160,210,255,.07)';
      ctx.setLineDash([4, 12]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      var p0 = proj(0, 0, 3), p1 = proj(0, 0, G.dist + 10);
      ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    /* 바람 입자 */
    var streaks = null;
    function initStreaks() {
      streaks = [];
      for (var i = 0; i < 46; i++) {
        streaks.push({
          x: U.rand(-6, 6), y: U.rand(0.25, 3.4), z: U.rand(4, 90),
          ph: Math.random() * 6.28, sp: U.rand(0.7, 1.6)
        });
      }
    }
    function drawWindStreaks(dt) {
      if (!streaks) initStreaks();
      var w = windNow();
      var wAbs = Math.abs(w.x) + Math.abs(w.y) * 0.6;
      for (var i = 0; i < streaks.length; i++) {
        var s = streaks[i];
        s.x += w.x * 0.32 * dt * s.sp;
        s.y += w.y * 0.24 * dt * s.sp;
        if (s.x > 7) s.x = -7; else if (s.x < -7) s.x = 7;
        if (s.y > 3.8) s.y = 0.25; else if (s.y < 0.2) s.y = 3.7;
        var p = proj(s.x, s.y, s.z);
        if (p.y < horizon - 30 || p.y > H + 20) continue;
        var lenPx = Math.min(46, (2 + wAbs * 5.5) * (p.s / 60) * 6);
        var dirx = w.x === 0 ? 1 : (w.x > 0 ? 1 : -1);
        ctx.strokeStyle = wAbs > 4 ? 'rgba(255,196,138,.34)' : 'rgba(150,230,255,.24)';
        ctx.lineWidth = Math.max(0.8, p.s * 0.012);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - dirx * lenPx, p.y - (w.y > 0 ? -1 : 1) * lenPx * 0.18);
        ctx.stroke();
      }
    }

    /* 과녁 */
    function drawTargetPlane() {
      var T = G.target;
      if (!T) return;
      var c = proj(T.x, T.y, G.dist);
      var R = Math.max(8, T.R * c.s);
      var born = T.born == null ? 1 : T.born;
      var pop = 0.72 + 0.28 * born;
      var cx = c.x, cy = c.y;
      var shk = T.shakeT > 0 ? Math.sin(G.t * 70) * T.shakeT * 9 : 0;
      cx += shk;

      ctx.save();
      /* 발광 */
      var halo = ctx.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 2.1);
      halo.addColorStop(0, 'rgba(255,209,102,.2)');
      halo.addColorStop(0.55, 'rgba(255,138,61,.07)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, R * 2.1, 0, 6.283); ctx.fill();

      var rings = [
        { f: 1.00, col: '#dfeaff' },
        { f: 0.76, col: '#16213a' },
        { f: 0.53, col: '#2f6dff' },
        { f: 0.32, col: '#ff2f52' },
        { f: 0.14, col: '#ffd166' }
      ];
      for (var i = 0; i < rings.length; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, R * rings[i].f * pop, 0, 6.283);
        ctx.fillStyle = rings[i].col;
        ctx.fill();
        ctx.strokeStyle = i === 0 ? 'rgba(255,240,190,.95)' : 'rgba(6,10,20,.5)';
        ctx.lineWidth = i === 0 ? Math.max(2, R * 0.055) : 1;
        ctx.stroke();
      }
      /* 링 경계 네온 */
      ctx.strokeStyle = 'rgba(255,255,255,.16)';
      ctx.lineWidth = 1;
      [0.76, 0.53, 0.32, 0.14].forEach(function (f) {
        ctx.beginPath(); ctx.arc(cx, cy, R * f * pop, 0, 6.283); ctx.stroke();
      });
      /* X-링 */
      var xr = R * 0.05 * pop;
      ctx.strokeStyle = 'rgba(255,246,221,.95)';
      ctx.lineWidth = Math.max(1, R * 0.018);
      ctx.beginPath();
      ctx.moveTo(cx - xr * 1.5, cy); ctx.lineTo(cx + xr * 1.5, cy);
      ctx.moveTo(cx, cy - xr * 1.5); ctx.lineTo(cx, cy + xr * 1.5);
      ctx.stroke();

      /* 보스 */
      if (T.type === 'boss') {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(T.shieldAng * 0.5);
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.84 * pop, 0, 6.283);
        ctx.arc(0, 0, R * 0.42 * pop, 6.283, 0, true);
        ctx.closePath();
        var ag2 = ctx.createLinearGradient(-R, -R, R, R);
        ag2.addColorStop(0, 'rgba(34,20,52,.97)');
        ag2.addColorStop(0.5, 'rgba(14,18,36,.98)');
        ag2.addColorStop(1, 'rgba(40,18,54,.97)');
        ctx.fillStyle = ag2;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,86,209,.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        for (var p = 0; p < 6; p++) {
          var a0 = (p / 6) * 6.283;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a0) * R * 0.44 * pop, Math.sin(a0) * R * 0.44 * pop);
          ctx.lineTo(Math.cos(a0) * R * 0.82 * pop, Math.sin(a0) * R * 0.82 * pop);
          ctx.strokeStyle = 'rgba(140,120,200,.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
        var cr = T.core * c.s * pop;
        var cg = ctx.createRadialGradient(cx, cy, cr * 0.2, cx, cy, cr);
        cg.addColorStop(0, '#fff1f8');
        cg.addColorStop(0.45, '#ff56d1');
        cg.addColorStop(1, 'rgba(255,86,209,.15)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(255,230,250,.9)';
        ctx.lineWidth = Math.max(1.4, cr * 0.16);
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, 6.283); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,86,209,.55)';
        ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.arc(cx, cy, cr * 1.75, G.t * 0.8, G.t * 0.8 + 6.283); ctx.stroke();
        ctx.setLineDash([]);
      }

      /* 회전 방패 */
      if (T.shieldGap > 0) {
        var half = (6.2832 - T.shieldGap) / 2;
        var a0 = T.shieldAng + T.shieldGap / 2;
        var steps = 34;
        ctx.beginPath();
        for (var s = 0; s <= steps; s++) {
          var a = a0 + (half * 2) * (s / steps);
          var px = cx + Math.cos(a) * R * 1.28 * pop;
          var py = cy - Math.sin(a) * R * 1.28 * pop;
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        for (var s2 = steps; s2 >= 0; s2--) {
          var a2 = a0 + (half * 2) * (s2 / steps);
          ctx.lineTo(cx + Math.cos(a2) * R * 1.04 * pop, cy - Math.sin(a2) * R * 1.04 * pop);
        }
        ctx.closePath();
        var sg = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
        sg.addColorStop(0, 'rgba(60,80,130,.9)');
        sg.addColorStop(0.5, 'rgba(28,42,74,.95)');
        sg.addColorStop(1, 'rgba(50,70,120,.9)');
        ctx.fillStyle = sg;
        ctx.fill();
        ctx.strokeStyle = T.shieldFlash > 0 ? 'rgba(255,255,255,' + (0.4 + T.shieldFlash * 0.6) + ')' : 'rgba(140,190,255,.55)';
        ctx.lineWidth = T.shieldFlash > 0 ? 3 : 1.6;
        ctx.stroke();
        /* 방패 이음선 */
        ctx.strokeStyle = 'rgba(140,190,255,.28)';
        ctx.lineWidth = 1;
        for (var q = 1; q < 5; q++) {
          var aq = a0 + (half * 2) * (q / 5);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(aq) * R * 1.04 * pop, cy - Math.sin(aq) * R * 1.04 * pop);
          ctx.lineTo(cx + Math.cos(aq) * R * 1.28 * pop, cy - Math.sin(aq) * R * 1.28 * pop);
          ctx.stroke();
        }
      }

      /* 피격 플래시 */
      if (T.flash > 0) {
        ctx.globalAlpha = T.flash * 0.5;
        ctx.fillStyle = '#fff1c9';
        ctx.beginPath(); ctx.arc(cx, cy, R * 1.05 * pop, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      /* 거리 라벨 */
      ctx.font = '900 ' + Math.max(9, Math.round(W * 0.024)) + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(190,225,255,.62)';
      ctx.fillText(G.dist + 'm', cx, cy + R * 1.42 + 4);
    }

    function drawBonus() {
      var B = G.bonus;
      if (!B || !B.alive) return;
      var c = proj(B.x, B.y, G.dist);
      var R = Math.max(7, B.R * c.s);
      ctx.save();
      var g = ctx.createRadialGradient(c.x, c.y, R * 0.3, c.x, c.y, R * 2.2);
      g.addColorStop(0, B.kind === 'drone' ? 'rgba(125,255,212,.34)' : 'rgba(255,209,102,.34)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c.x, c.y, R * 2.2, 0, 6.283); ctx.fill();

      if (B.kind === 'apple') {
        var ag = ctx.createRadialGradient(c.x - R * 0.3, c.y - R * 0.35, R * 0.15, c.x, c.y, R);
        ag.addColorStop(0, '#fff8dc');
        ag.addColorStop(0.45, '#ffd166');
        ag.addColorStop(1, '#e08c1f');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, R * 0.92, R, 0, 0, 6.283);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,246,221,.85)';
        ctx.lineWidth = Math.max(1, R * 0.1);
        ctx.stroke();
        ctx.strokeStyle = '#7dffd4';
        ctx.lineWidth = Math.max(1.4, R * 0.14);
        ctx.beginPath();
        ctx.moveTo(c.x, c.y - R * 0.9);
        ctx.quadraticCurveTo(c.x + R * 0.1, c.y - R * 1.5, c.x + R * 0.5, c.y - R * 1.55);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        ctx.beginPath(); ctx.ellipse(c.x - R * 0.3, c.y - R * 0.35, R * 0.16, R * 0.26, -0.6, 0, 6.283); ctx.fill();
      } else {
        /* 네온 드론 */
        var dg = ctx.createRadialGradient(c.x, c.y, R * 0.2, c.x, c.y, R);
        dg.addColorStop(0, '#eafffb');
        dg.addColorStop(0.5, '#7dffd4');
        dg.addColorStop(1, '#12a583');
        ctx.fillStyle = dg;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, R * 0.78, R * 0.56, 0, 0, 6.283);
        ctx.fill();
        ctx.strokeStyle = 'rgba(230,255,250,.9)';
        ctx.lineWidth = Math.max(1, R * 0.1);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(190,255,240,.75)';
        ctx.lineWidth = Math.max(1, R * 0.09);
        var spin = Math.sin(G.t * 24) * R * 0.5;
        [-1, 1].forEach(function (s) {
          ctx.beginPath();
          ctx.moveTo(c.x + s * R * 0.55, c.y - R * 0.3);
          ctx.lineTo(c.x + s * (R * 0.95 + spin * 0.1), c.y - R * 0.62);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(c.x + s * R * 1.02, c.y - R * 0.64, R * 0.32, R * 0.11, 0, 0, 6.283);
          ctx.stroke();
        });
        ctx.fillStyle = (Math.floor(G.t * 6) % 2) === 0 ? '#ff56d1' : '#ffd166';
        ctx.beginPath(); ctx.arc(c.x, c.y, R * 0.16, 0, 6.283); ctx.fill();
      }
      ctx.restore();
    }

    function drawStuck() {
      for (var i = 0; i < G.stuck.length; i++) {
        var s = G.stuck[i];
        var p = proj(s.x, s.y, s.z);
        var wob = Math.sin(s.t * 34) * Math.exp(-s.t * 5.5);
        var len = 18 * Math.max(0.5, p.s / 60);
        ctx.save();
        ctx.strokeStyle = 'rgba(235,250,255,.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + len * 0.55 + wob * 5, p.y + len + wob * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,209,102,.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x + len * 0.55, p.y + len);
        ctx.lineTo(p.x + len * 0.34, p.y + len * 0.82);
        ctx.moveTo(p.x + len * 0.55, p.y + len);
        ctx.lineTo(p.x + len * 0.78, p.y + len * 0.86);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawArrow() {
      var a = G.arrow;
      if (!a) return;
      /* 궤적 */
      ctx.save();
      ctx.lineCap = 'round';
      for (var i = 0; i < a.trail.length; i++) {
        var t = i / Math.max(1, a.trail.length - 1);
        var p1 = proj(a.trail[i].x, a.trail[i].y, a.trail[i].z);
        if (i === 0) continue;
        var p0 = proj(a.trail[i - 1].x, a.trail[i - 1].y, a.trail[i - 1].z);
        ctx.strokeStyle = 'rgba(125,255,212,' + (0.05 + t * 0.55) + ')';
        ctx.lineWidth = 1 + t * 2.2;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
      var pp = proj(a.x, a.y, a.z);
      var prev = a.trail.length ? proj(a.trail[a.trail.length - 1].x, a.trail[a.trail.length - 1].y, a.trail[a.trail.length - 1].z) : pp;
      var ang = Math.atan2(pp.y - prev.y, pp.x - prev.x);
      if (!isFinite(ang)) ang = -1.2;
      ctx.translate(pp.x, pp.y);
      ctx.rotate(ang);
      ctx.shadowColor = '#9ff2ff';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = '#eafcff';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(0, 0); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.shadowColor = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-7, -3.2); ctx.lineTo(-7, 3.2); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,209,102,.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-22, 0); ctx.lineTo(-28, -4);
      ctx.moveTo(-22, 0); ctx.lineTo(-28, 4);
      ctx.stroke();
      ctx.restore();
    }

    function bowGeo() {
      var nx = W / 2, ny = H - 14;
      var a = aimAngles();
      var sim = simulate(G.power, a.pitch, a.yaw, 4.5);
      var end = sim.pts[sim.pts.length - 1];
      var pe = proj(end.x, end.y, end.z);
      var ang = Math.atan2(pe.y - ny, pe.x - nx);
      if (!isFinite(ang)) ang = -Math.PI / 2;
      var R = U.clamp(Math.min(W, H) * 0.085, 30, 66);
      var draw = (G.drawing || G.keyCharge) ? U.clamp(G.power, 0, 1) : 0.16;
      var pull = draw * R * 0.66;
      var mid = { x: nx - Math.cos(ang) * pull, y: ny - Math.sin(ang) * pull };
      var alen = R * 2.35;
      return {
        nx: nx, ny: ny, ang: ang, R: R, pull: pull, mid: mid,
        tipA: { x: nx + Math.cos(ang + Math.PI / 2) * R, y: ny + Math.sin(ang + Math.PI / 2) * R },
        tipB: { x: nx + Math.cos(ang - Math.PI / 2) * R, y: ny + Math.sin(ang - Math.PI / 2) * R },
        ax: mid.x + Math.cos(ang) * alen,
        ay: mid.y + Math.sin(ang) * alen,
        draw: draw
      };
    }

    function drawGuide() {
      if (G.phase !== 'aim') return;
      var a = aimAngles();
      var maxZ = G.dist * guideFrac();
      var sim = simulate(G.power, a.pitch, a.yaw, maxZ);
      var full = maxZ >= G.dist - 0.01;
      var bow = bowGeo();

      /* 화면 좌표 체인: 활 끝 → 예측 궤적 → (전체일 때) 착점 */
      var scr = [{ x: bow.ax, y: bow.ay }];
      for (var i = 0; i < sim.pts.length; i++) {
        var pp = proj(sim.pts[i].x, sim.pts[i].y, sim.pts[i].z);
        if (pp.y > H - 2) continue;
        scr.push(pp);
      }
      var last = sim.pts[sim.pts.length - 1];
      var le = proj(last.x, last.y, last.z);
      if (le.y <= H - 2) scr.push(le);
      if (scr.length < 2) return;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.setLineDash([5, 7]);
      for (var k = 1; k < scr.length; k++) {
        var t = k / (scr.length - 1);
        var al = full ? (0.14 + t * 0.5) : (0.1 + t * 0.3);
        ctx.strokeStyle = 'rgba(125,255,212,' + al.toFixed(3) + ')';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(scr[k - 1].x, scr[k - 1].y);
        ctx.lineTo(scr[k].x, scr[k].y);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      if (full) {
        var T = G.target;
        var R = T ? T.R * scaleAt(G.dist) : 12;
        var hit = Math.sqrt(Math.pow(last.x - (T ? T.x : 0), 2) + Math.pow(last.y - (T ? T.y : 0), 2)) <= (T ? T.R : 0);
        ctx.strokeStyle = hit ? 'rgba(255,209,102,.95)' : 'rgba(159,242,255,.66)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(le.x, le.y, 10, 0, 6.283); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(le.x - 16, le.y); ctx.lineTo(le.x - 6, le.y);
        ctx.moveTo(le.x + 6, le.y); ctx.lineTo(le.x + 16, le.y);
        ctx.moveTo(le.x, le.y - 16); ctx.lineTo(le.x, le.y - 6);
        ctx.moveTo(le.x, le.y + 6); ctx.lineTo(le.x, le.y + 16);
        ctx.stroke();
        if (hit) {
          ctx.strokeStyle = 'rgba(255,209,102,.28)';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(le.x, le.y, R, 0, 6.283); ctx.stroke();
        }
      } else {
        ctx.fillStyle = 'rgba(125,255,212,.55)';
        ctx.beginPath(); ctx.arc(le.x, le.y, 3, 0, 6.283); ctx.fill();
        ctx.strokeStyle = 'rgba(125,255,212,.24)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(le.x, le.y, 9, 0, 6.283); ctx.stroke();
      }
      ctx.restore();
    }

    function drawBow() {
      var b = bowGeo();
      var nx = b.nx, ny = b.ny, ang = b.ang, R = b.R;
      var grip = { x: nx + Math.cos(ang) * R * 0.14, y: ny + Math.sin(ang) * R * 0.14 };
      var limb = R * 0.42;

      ctx.save();
      /* 활 몸체 — 두 갈래 리커브 */
      var col = G.focusT > 0 ? 'rgba(255,226,150,.98)' : 'rgba(255,209,102,.92)';
      ctx.strokeStyle = col;
      ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(255,209,102,.75)';
      ctx.shadowBlur = 16;
      ctx.lineWidth = Math.max(3.4, R * 0.1);
      [-1, 1].forEach(function (sg) {
        var tip = sg < 0 ? b.tipA : b.tipB;
        var mx = (grip.x + tip.x) / 2 + Math.cos(ang) * limb * 0.55;
        var my = (grip.y + tip.y) / 2 + Math.sin(ang) * limb * 0.55;
        ctx.beginPath();
        ctx.moveTo(grip.x, grip.y);
        ctx.quadraticCurveTo(mx, my, tip.x, tip.y);
        ctx.stroke();
      });
      ctx.shadowBlur = 0;
      /* 리커브 끝 장식 */
      [-1, 1].forEach(function (sg) {
        var tip = sg < 0 ? b.tipA : b.tipB;
        ctx.fillStyle = 'rgba(255,246,221,.95)';
        ctx.beginPath(); ctx.arc(tip.x, tip.y, Math.max(2.2, R * 0.055), 0, 6.283); ctx.fill();
      });

      /* 시위 */
      ctx.strokeStyle = 'rgba(226,246,255,.8)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(b.tipA.x, b.tipA.y);
      ctx.lineTo(b.mid.x, b.mid.y);
      ctx.lineTo(b.tipB.x, b.tipB.y);
      ctx.stroke();

      /* 텐션 표시 — 당길수록 시위가 밝게 */
      if (b.draw > 0.2) {
        ctx.strokeStyle = 'rgba(125,255,212,' + (0.12 + b.draw * 0.4) + ')';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(b.tipA.x, b.tipA.y);
        ctx.lineTo(b.mid.x, b.mid.y);
        ctx.lineTo(b.tipB.x, b.tipB.y);
        ctx.stroke();
      }

      /* 장전된 화살 */
      var ax = b.ax, ay = b.ay;
      ctx.shadowColor = '#9ff2ff';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = '#eafcff';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(b.mid.x, b.mid.y); ctx.lineTo(ax, ay); ctx.stroke();
      ctx.shadowBlur = 0;
      /* 화살촉 */
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(ax + Math.cos(ang) * 8, ay + Math.sin(ang) * 8);
      ctx.lineTo(ax + Math.cos(ang + 2.3) * 7, ay + Math.sin(ang + 2.3) * 7);
      ctx.lineTo(ax + Math.cos(ang - 2.3) * 7, ay + Math.sin(ang - 2.3) * 7);
      ctx.closePath(); ctx.fill();
      /* 깃 */
      ctx.strokeStyle = 'rgba(255,209,102,.9)';
      ctx.lineWidth = 1.8;
      [-1, 1].forEach(function (sg) {
        ctx.beginPath();
        ctx.moveTo(b.mid.x + Math.cos(ang) * 14, b.mid.y + Math.sin(ang) * 14);
        ctx.lineTo(b.mid.x + Math.cos(ang) * 22 + Math.cos(ang + sg * 1.5) * 8,
          b.mid.y + Math.sin(ang) * 22 + Math.sin(ang + sg * 1.5) * 8);
        ctx.stroke();
      });

      /* 손 */
      ctx.fillStyle = 'rgba(150,200,255,.2)';
      ctx.beginPath(); ctx.arc(grip.x, grip.y, R * 0.22, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(180,220,255,.3)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(grip.x, grip.y, R * 0.22, 0, 6.283); ctx.stroke();
      ctx.restore();
    }

    function drawParts() {
      for (var i = 0; i < G.parts.length; i++) {
        var p = G.parts[i];
        var k = 1 - p.life / p.ttl;
        var px, py, sz = p.size;
        if (p.sx != null) { px = p.x || p.sx; py = p.y || p.sy; }
        else {
          var pr = proj(p.x, p.y, p.z);
          px = pr.x; py = pr.y; sz = Math.max(1, p.size * (pr.s / 60));
        }
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(px, py, sz, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawVignette() {
      var g = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.82);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,.55)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      if (G.focusT > 0) {
        var k = Math.min(1, G.focusT / 0.3);
        ctx.strokeStyle = 'rgba(255,209,102,' + (0.3 * k) + ')';
        ctx.lineWidth = 3;
        ctx.strokeRect(2, 2, W - 4, H - 4);
        /* 코너 브래킷 */
        ctx.strokeStyle = 'rgba(255,226,150,.5)';
        ctx.lineWidth = 2.5;
        var c = 22, m = 10;
        [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(function (q) {
          ctx.beginPath();
          ctx.moveTo(q[0] + c * q[2], q[1]);
          ctx.lineTo(q[0], q[1]);
          ctx.lineTo(q[0], q[1] + c * q[3]);
          ctx.stroke();
        });
      }
    }

    /* ============================================================
       루프
       ============================================================ */
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; draw(ts); return; }
      var raw = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      dtView = raw;
      if (!G.paused && G.phase !== 'start') {
        var sc = G.slowmo > 0 ? 0.34 : 1;
        update(raw * sc, raw);
      } else if (G.phase === 'start') {
        G.t += raw;
      }
      draw(ts);
    }

    /* -------- 초기화 -------- */
    layout();
    setupRound(1);
    G.phase = 'start';
    G.arrows = MAX_ARROWS;
    elStartBest.textContent = U.num(Math.max(0, api.getBest ? api.getBest() : 0)) + '점';
    elStartRec.textContent = '불스아이 ' + store.bull + ' · 최고 라운드 ' + Math.max(1, store.rounds);
    updateHud();
    raf = requestAnimationFrame(loop);

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(stageEl);
    }
    window.addEventListener('resize', layout);

    /* ============================================================
       QA / 정리
       ============================================================ */
    function solveAim(power, opts) {
      opts = opts || {};
      var T = G.target;
      if (!T) return null;
      var coarse = !!opts.coarse;
      var best = { d: 1e9, pitch: G.pitch, yaw: G.yaw, x: 0, y: 0 };
      function scan(pMin, pMax, pStep, yMin, yMax, yStep) {
        for (var yy = yMin; yy <= yMax + 1e-9; yy += yStep) {
          for (var pp = pMin; pp <= pMax + 1e-9; pp += pStep) {
            var sim = simulate(power, pp, yy, G.dist);
            if (sim.z < G.dist - 0.4) continue;
            var d = Math.sqrt(Math.pow(sim.x - T.x, 2) + Math.pow(sim.y - T.y, 2));
            if (d < best.d) { best.d = d; best.pitch = pp; best.yaw = yy; best.x = sim.x; best.y = sim.y; }
          }
        }
      }
      scan(-0.02, 0.52, coarse ? 0.012 : 0.006, -0.05, 0.05, coarse ? 0.01 : 0.005);
      if (!coarse) {
        var p0 = best.pitch, y0 = best.yaw;
        scan(p0 - 0.008, p0 + 0.008, 0.0012, y0 - 0.006, y0 + 0.006, 0.0015);
        p0 = best.pitch; y0 = best.yaw;
        scan(p0 - 0.0015, p0 + 0.0015, 0.00025, y0 - 0.0018, y0 + 0.0018, 0.0003);
      }
      return best;
    }

    function destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (ro) { try { ro.disconnect(); } catch (e) { } ro = null; }
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', layout);
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onCancel);
      try { SND.close(); } catch (e) { }
      root.textContent = '';
    }

    return {
      destroy: destroy,
      pause: function (on) { setPaused(!!on); },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          var box = cv.getBoundingClientRect();
          var T = G.target || {};
          return {
            phase: G.phase, paused: G.paused,
            round: G.round, dist: G.dist, goal: G.goal, roundScore: G.roundScore,
            score: G.score, arrows: G.arrows, streak: G.streak, mult: G.mult, bull: G.bull,
            shots: G.shots, hits: G.hits, power: Math.round(G.power * 1000) / 1000,
            pitch: Math.round(G.pitch * 10000) / 10000, yaw: Math.round(G.yaw * 10000) / 10000,
            wind: Math.round(G.wind * 100) / 100, windY: Math.round(G.windY * 100) / 100,
            focusT: Math.round(G.focusT * 100) / 100, focusCd: Math.round(G.focusCd * 100) / 100,
            target: {
              type: T.type, R: T.R, x: T.x, y: T.y, hp: T.hp, core: T.core,
              shieldAng: T.shieldAng, shieldGap: T.shieldGap
            },
            bonus: G.bonus ? { kind: G.bonus.kind, x: G.bonus.x, y: G.bonus.y, alive: G.bonus.alive } : null,
            arrow: G.arrow ? { x: G.arrow.x, y: G.arrow.y, z: G.arrow.z } : null,
            stuck: G.stuck.length,
            startOpen: !elStart.hidden, pauseOpen: !elPause.hidden, overOpen: !elOver.hidden,
            banner: elBanner.classList.contains('is-on') ? (elBannerT.textContent + ' ' + elBannerS.textContent) : '',
            pop: elPop.className.indexOf('is-on') >= 0 ? elPop.textContent : '',
            hud: { round: elRound.textContent, score: elScore.textContent, arrows: elArrows.textContent, wind: elWVal.textContent + elWArrow.textContent },
            best: api.getBest ? api.getBest() : 0,
            W: W, H: H, dpr: dpr, canvasBox: { x: box.left, y: box.top, w: box.width, h: box.height }
          };
        },
        start: function () { startGame(); return true; },
        focus: function () { G.focusCd = 0; G.focusT = 0; doFocus(); return G.focusT; },
        aim: function (o) {
          o = o || {};
          if (o.power != null) G.power = U.clamp(o.power, 0.18, 1);
          if (o.pitch != null) G.pitch = o.pitch;
          if (o.yaw != null) G.yaw = o.yaw;
          return { power: G.power, pitch: G.pitch, yaw: G.yaw };
        },
        solve: function (power) {
          var b = solveAim(power == null ? G.power : power);
          if (b) { G.power = U.clamp(power == null ? G.power : power, 0.18, 1); G.pitch = b.pitch; G.yaw = b.yaw; }
          return b ? { pitch: b.pitch, yaw: b.yaw, miss: Math.round(b.d * 1000) / 1000 } : null;
        },
        shoot: function (power) {
          if (power != null) G.power = U.clamp(power, 0.18, 1);
          fire();
          return G.phase;
        },
        autoShot: function (power) {
          if (power != null) G.power = U.clamp(power, 0.18, 1);
          var b = solveAim(G.power);
          if (b) { G.pitch = b.pitch; G.yaw = b.yaw; }
          fire();
          return b ? { pitch: b.pitch, yaw: b.yaw, miss: Math.round(b.d * 1000) / 1000 } : null;
        },
        setWind: function (x, y) { G.wind = x; G.windY = y || 0; updateHud(); return { x: G.wind, y: G.windY }; },
        forceRound: function (n) { setupRound(Math.max(1, n | 0)); G.phase = 'aim'; G.over = false; elOver.hidden = true; elStart.hidden = true; return G.round; },
        forceOver: function () { G.pendingOver = true; gameOver(); return G.phase; },
        giveArrows: function (n) { G.arrows = Math.max(0, G.arrows + (n | 0)); updateHud(); return G.arrows; },
        freeze: function (on) {
          if (!G.target) return null;
          if (on) { G.target.ampX0 = G.target.ampX; G.target.ampY0 = G.target.ampY; G.target.ampX = 0; G.target.ampY = 0; }
          else { G.target.ampX = G.target.ampX0 || 0; G.target.ampY = G.target.ampY0 || 0; }
          return { ampX: G.target.ampX, ampY: G.target.ampY };
        },
        guide: function () {
          var a = aimAngles();
          var maxZ = G.dist * guideFrac();
          var sim = simulate(G.power, a.pitch, a.yaw, maxZ);
          var last = sim.pts[sim.pts.length - 1];
          var le = proj(last.x, last.y, last.z);
          var tc = G.target ? proj(G.target.x, G.target.y, G.dist) : null;
          return {
            power: G.power, pitch: G.pitch, aimPitch: a.pitch, yaw: G.yaw, aimYaw: a.yaw,
            maxZ: maxZ, last: { x: last.x, y: last.y, z: last.z },
            end: { x: Math.round(le.x), y: Math.round(le.y) },
            target: tc ? { x: Math.round(tc.x), y: Math.round(tc.y), s: tc.s } : null,
            horizon: horizon, focal: focal, W: W, H: H, pts: sim.pts.length
          };
        },
        skip: function (sec) { /* 테스트용 시간 건너뛰기(애니메이션) */ G.t += sec || 1; }
      }
    };
  }

  /* ============================================================
     카드 프리뷰 — 네온 사격장 미니 연출
     ============================================================ */
  function preview(ctx, w, h, t, def) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#04101d');
    g.addColorStop(0.55, '#071428');
    g.addColorStop(1, '#040810');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var hz = h * 0.42;
    /* 별 */
    ctx.fillStyle = 'rgba(200,235,255,.5)';
    for (var i = 0; i < 22; i++) {
      var sx = (i * 97 % 100) / 100 * w;
      var sy = ((i * 53) % 100) / 100 * hz * 0.9;
      ctx.fillRect(sx, sy, 1.2, 1.2);
    }
    /* 지평선 */
    var hg = ctx.createLinearGradient(0, hz - 2, 0, hz + 8);
    hg.addColorStop(0, 'rgba(62,231,255,.5)');
    hg.addColorStop(1, 'rgba(62,231,255,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, hz - 1, w, 9);

    /* 레인 */
    ctx.strokeStyle = 'rgba(62,231,255,.16)';
    ctx.lineWidth = 1;
    for (var k = -4; k <= 4; k++) {
      ctx.beginPath();
      ctx.moveTo(w / 2, hz);
      ctx.lineTo(w / 2 + k * w * 0.3, h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,86,209,.28)';
    ctx.beginPath(); ctx.moveTo(w * 0.06, h); ctx.lineTo(w / 2, hz); ctx.stroke();
    ctx.strokeStyle = 'rgba(62,231,255,.34)';
    ctx.beginPath(); ctx.moveTo(w * 0.94, h); ctx.lineTo(w / 2, hz); ctx.stroke();

    /* 과녁 */
    var tx = w * 0.56, ty = hz - h * 0.045;
    var R = Math.max(10, w * 0.115);
    var halo = ctx.createRadialGradient(tx, ty, R * 0.4, tx, ty, R * 2);
    halo.addColorStop(0, 'rgba(255,209,102,.3)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(tx, ty, R * 2, 0, 6.283); ctx.fill();
    var rings = [['#dfeaff', 1], ['#16213a', 0.76], ['#2f6dff', 0.53], ['#ff2f52', 0.32], ['#ffd166', 0.14]];
    for (var r = 0; r < rings.length; r++) {
      ctx.fillStyle = rings[r][0];
      ctx.beginPath(); ctx.arc(tx, ty, R * rings[r][1], 0, 6.283); ctx.fill();
    }

    /* 바람 입자 */
    var ph = (t / 900) % 1;
    ctx.strokeStyle = 'rgba(150,230,255,.34)';
    ctx.lineWidth = 1.4;
    for (var s = 0; s < 5; s++) {
      var yy = hz + ((s * 37 + t / 90) % (h - hz)) * 0.6;
      var xx = ((ph + s * 0.21) % 1) * (w * 1.2) - w * 0.1;
      ctx.beginPath();
      ctx.moveTo(xx, yy);
      ctx.lineTo(xx + w * 0.09, yy - 1);
      ctx.stroke();
    }

    /* 궤적 + 화살 */
    var bx = w * 0.18, by = h * 0.96;
    var cx1 = w * 0.3, cy1 = hz - h * 0.22;
    var prog = (Math.sin(t / 1100) * 0.5 + 0.5);
    ctx.strokeStyle = 'rgba(125,255,212,.5)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(cx1, cy1, tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    var q = prog;
    var ax = (1 - q) * (1 - q) * bx + 2 * (1 - q) * q * cx1 + q * q * tx;
    var ay = (1 - q) * (1 - q) * by + 2 * (1 - q) * q * cy1 + q * q * ty;
    ctx.save();
    ctx.shadowColor = '#9ff2ff';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = '#eafcff';
    ctx.lineWidth = 1.8;
    var ang = Math.atan2(ty - cy1, tx - cx1);
    ctx.beginPath();
    ctx.moveTo(ax - Math.cos(ang) * 9, ay - Math.sin(ang) * 9);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.restore();

    /* 불스아이 링 */
    if (prog > 0.86) {
      var k2 = (prog - 0.86) / 0.14;
      ctx.strokeStyle = 'rgba(255,209,102,' + (1 - k2) + ')';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(tx, ty, R * (0.2 + k2 * 1.5), 0, 6.283); ctx.stroke();
    }

    /* 활 실루엣 */
    ctx.strokeStyle = 'rgba(255,209,102,.85)';
    ctx.lineWidth = Math.max(2, w * 0.008);
    ctx.beginPath();
    ctx.arc(bx, by, w * 0.09, -1.15, 1.15);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,245,255,.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx + Math.cos(-1.15) * w * 0.09, by + Math.sin(-1.15) * w * 0.09);
    ctx.lineTo(bx + Math.cos(1.15) * w * 0.09, by + Math.sin(1.15) * w * 0.09);
    ctx.stroke();

    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  /* ============================================================
     등록
     ============================================================ */
  GL.register({
    id: 'archery',
    title: '네온 양궁 마스터: 윈드 스나이프',
    icon: '🏹',
    genre: 'action',
    badge: '액션·아케이드',
    accent: '#ffd166',
    desc: '원근 네온 사격장에서 바람을 읽고 쏘는 양궁. 드래그로 조준·파워 충전, FOCUS로 숨 참기, 이동·회전 방패 과녁과 3라운드 보스 코어, 불스아이 슬로우모션.',
    keywords: '양궁 archery 활 과녁 불스아이 바람 스나이프 저격 사격 명중 콤보 윈드 스나이퍼 보우',
    isNew: false,
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
