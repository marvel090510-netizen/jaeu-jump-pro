/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON MAGIC PIPES — ENERGY CONDUIT  (id: magic-pipes)
 * ----------------------------------------------------------------------------
 *  v4.6 신작 2호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *
 *  규칙
 *    · 시작 코어(⚡)에서 출구 게이트(💠)까지 파이프를 90°씩 돌려 전력을 연결.
 *    · 💎 보너스 노드가 있으면 전부 연결해야 클리어.
 *    · 24 스테이지 전부 파이썬 BFS 솔버로 "정답 배치 연결 가능 + 스크램블 미해결"을
 *      검증한 데이터만 사용한다. (gen_pipes.py / stages.json)
 *    · 연결이 완성되면 코어→출구까지 네온 전류가 파이프를 타고 흐른 뒤 클리어.
 *    · PAR(최소 회전) 이내 2연속 클리어 → FEVER OVERCHARGE (점수 ×2 + 골든 보더)
 *
 *  조작
 *    · 파이프 탭 → 시계방향 90° 회전   · HINT / RESET / STAGE SELECT 버튼
 *    · 키보드 H 힌트 · R 리셋
 * ============================================================================
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') {
    return;
  }

  /* ==========================================================================
   * 0. 상수
   * ========================================================================== */
  var VW = 480;
  var VH = 854;
  var TAU = Math.PI * 2;
  var MAX_DPR = 2;
  var MAX_COINS = 40;

  var BOARD_Y = 158;
  var BOARD_MAX = 420;

  var BTN_HINT = { x: 20, y: 650, w: 132, h: 56 };
  var BTN_RESET = { x: 170, y: 650, w: 132, h: 56 };
  var BTN_SELECT = { x: 320, y: 650, w: 140, h: 56 };
  var FEVER_BAR = { x: 20, y: 722, w: 440, h: 12 };

  var FEVER_STREAK = 2;
  var HINT_COST = 20;
  var FLOW_TIME = 1.15;

  var N = 1, E = 2, S = 4, W = 8;
  var CHAR_MASK = {
    '1': 1, '2': 2, '4': 4, '8': 8,
    '\u2514': 3, '\u250C': 6, '\u2510': 12, '\u2518': 9,
    '\u2502': 5, '\u2500': 10,
    '\u251C': 7, '\u252C': 14, '\u2524': 11, '\u2534': 13,
    '\u253C': 15
  };

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#c2f8ff',
    blue: '#4a7dff',
    pink: '#ff4fd8',
    violet: '#a98bff',
    gold: '#ffd45c',
    lime: '#8dffc0',
    red: '#ff5470',
    ink: '#04060f',
    ink2: '#0a0e20',
    metal: '#1a2340',
    metal2: '#28345c',
    white: '#eef9ff'
  };

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function roundRect(c2, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c2.beginPath();
    c2.moveTo(x + r, y);
    c2.arcTo(x + w, y, x + w, y + h, r);
    c2.arcTo(x + w, y + h, x, y + h, r);
    c2.arcTo(x, y + h, x, y, r);
    c2.arcTo(x, y, x + w, y, r);
    c2.closePath();
  }

  function rotMask(m, k) {
    k = ((k % 4) + 4) % 4;
    for (var i = 0; i < k; i++) {
      m = ((m << 1) | (m >> 3)) & 15;
    }
    return m;
  }

  function maskBits(m) {
    var out = [];
    if (m & N) { out.push(0); }
    if (m & E) { out.push(1); }
    if (m & S) { out.push(2); }
    if (m & W) { out.push(3); }
    return out;
  }

  function dirOf(a, b) {
    if (b[0] === a[0] - 1 && b[1] === a[1]) { return 0; }
    if (b[0] === a[0] && b[1] === a[1] + 1) { return 1; }
    if (b[0] === a[0] + 1 && b[1] === a[1]) { return 2; }
    if (b[0] === a[0] && b[1] === a[1] - 1) { return 3; }
    return -1;
  }
  function dv(d) {
    if (d === 0) { return [-1, 0]; }
    if (d === 1) { return [0, 1]; }
    if (d === 2) { return [1, 0]; }
    return [0, -1];
  }
  function opp(d) { return (d + 2) % 4; }
  function keyOf(r, c) { return r + ':' + c; }

  /* ==========================================================================
   * 2. 사운드
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noise = null;
    var on = true;

    function allowed() {
      if (typeof api.soundOn === 'boolean') { return api.soundOn; }
      return on;
    }
    function ac() {
      if (!allowed()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.4;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var p = ctx.resume(); if (p && p.catch) { p.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }
    function noiseBuf(c) {
      if (noise && noise.sampleRate === c.sampleRate) { return noise; }
      var len = Math.floor(c.sampleRate * 0.7);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      }
      noise = b;
      return b;
    }
    function tone(freq, dur, type, vol, slideTo, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (slideTo) {
        o.frequency.exponentialRampToValueAtTime(Math.max(24, slideTo), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.12), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
    }
    function sparkle() {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime;
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var f = c.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 2600;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.11, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + 0.2);
    }

    return {
      unlock: function () { ac(); },
      turn: function () { tone(330, 0.06, 'square', 0.05, 430); sparkle(); },
      link: function () { tone(720, 0.1, 'triangle', 0.09, 980); },
      connect: function () {
        tone(523, 0.1, 'triangle', 0.09, null, 0);
        tone(784, 0.12, 'triangle', 0.08, null, 0.06);
      },
      clear: function () {
        var n = [523, 659, 784, 1046, 1318];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.26, 'triangle', 0.12, null, i * 0.09); }
      },
      fever: function () {
        var n = [392, 523, 659, 784, 1046, 1568];
        for (var i = 0; i < n.length; i++) { tone(n[i], 0.22, 'square', 0.075, null, i * 0.055); }
      },
      wrong: function () { tone(180, 0.14, 'sawtooth', 0.07, 120); },
      ui: function () { tone(460, 0.06, 'square', 0.05, 640); }
    };
  }

  /* ==========================================================================
   * 3. 스테이지 데이터 (gen_pipes.py BFS 검증 산출물)
   * ========================================================================== */
  var STAGES = [
  {
    "name": "첫 번째 회로",
    "hint": "탭해서 파이프를 90° 돌려 코어에서 출구까지 이어라",
    "rows": [
      ".┌┐..",
      ".├┘..",
      "4└┐..",
      "├┐│..",
      "1└┤─8"
    ],
    "scramble": [
      ".┌┐..",
      ".├┐..",
      "4└┌..",
      "├└│..",
      "1└┤─8"
    ],
    "start": [
      2,
      0
    ],
    "exit": [
      4,
      4
    ],
    "bonus": [
      [
        4,
        0
      ]
    ],
    "par": 4,
    "pipes": 12,
    "tiles": 15
  },
  {
    "name": "네온 코너",
    "hint": "코너 파이프는 두 방향만 연결된다",
    "rows": [
      "4....",
      "├─┐2┐",
      "│.└─┘",
      "│└┬─8",
      "└─┘.."
    ],
    "scramble": [
      "4....",
      "├─└2┐",
      "│.└─┘",
      "│└┬─8",
      "┘─└.."
    ],
    "start": [
      0,
      0
    ],
    "exit": [
      3,
      4
    ],
    "bonus": [
      [
        3,
        1
      ]
    ],
    "par": 6,
    "pipes": 15,
    "tiles": 18
  },
  {
    "name": "갈라진 전력",
    "hint": "T자 파이프는 세 방향을 동시에 잇는다",
    "rows": [
      "2┬─┐.",
      ".└┐│.",
      "┌┬┘└┐",
      "││..1",
      "└┘..."
    ],
    "scramble": [
      "2├─┌.",
      ".└┘│.",
      "┌├┌└┐",
      "││..1",
      "└┘..."
    ],
    "start": [
      0,
      0
    ],
    "exit": [
      3,
      4
    ],
    "bonus": [
      [
        4,
        1
      ]
    ],
    "par": 8,
    "pipes": 14,
    "tiles": 17
  },
  {
    "name": "보너스 노드",
    "hint": "💎 보너스 노드까지 모두 연결해야 클리어",
    "rows": [
      "┌┐....",
      "│└8┌─.",
      "├┐.└┐.",
      "1├.┌┘.",
      ".└─┤─8"
    ],
    "scramble": [
      "┌┐....",
      "│└8┘─.",
      "├┐.┘┐.",
      "1├.┌┐.",
      ".└│┤│8"
    ],
    "start": [
      3,
      0
    ],
    "exit": [
      1,
      4
    ],
    "bonus": [
      [
        1,
        2
      ],
      [
        4,
        5
      ]
    ],
    "par": 10,
    "pipes": 16,
    "tiles": 20
  },
  {
    "name": "순환 도관",
    "hint": "회로가 순환해도 출구와 보너스가 우선이다",
    "rows": [
      ".┌─┐2┐",
      "┌┘.└.│",
      "│....│",
      "├..┬─┴",
      "└┤┐└┐1",
      "2─┤─┤."
    ],
    "scramble": [
      ".┌─┐2┐",
      "┌└.└.│",
      "│....│",
      "├..┬─┬",
      "└┤┘└┐1",
      "2─┬│┤."
    ],
    "start": [
      5,
      0
    ],
    "exit": [
      0,
      4
    ],
    "bonus": [
      [
        1,
        3
      ]
    ],
    "par": 12,
    "pipes": 23,
    "tiles": 26
  },
  {
    "name": "네온 매트릭스",
    "hint": "십자 파이프는 네 방향 전부 연결",
    "rows": [
      "..┌┐┌┐",
      "4┌┘└┘1",
      "├┘┌8..",
      "└┐├...",
      ".└┴...",
      "2─┤──8"
    ],
    "scramble": [
      "..└┐┌┐",
      "4┘┘└└1",
      "├┘┌4..",
      "┌┐├...",
      ".└┤...",
      "2─┴──8"
    ],
    "start": [
      1,
      0
    ],
    "exit": [
      5,
      5
    ],
    "bonus": [
      [
        1,
        5
      ],
      [
        5,
        0
      ]
    ],
    "par": 14,
    "pipes": 21,
    "tiles": 25
  },
  {
    "name": "에너지 미로",
    "hint": "출구 방향부터 역으로 맞춰 보라",
    "rows": [
      ".┌─┐..",
      "┌┘.└─┐",
      "│┌┐.┌┴",
      "└┘├8││",
      "..└─┘1",
      "......"
    ],
    "scramble": [
      ".┌─┐..",
      "┐┘.└│┐",
      "│┘┐.┌┴",
      "└┘┤4─│",
      "..└─└1",
      "......"
    ],
    "start": [
      4,
      2
    ],
    "exit": [
      4,
      5
    ],
    "bonus": [
      [
        4,
        3
      ]
    ],
    "par": 16,
    "pipes": 20,
    "tiles": 23
  },
  {
    "name": "이중 보너스",
    "hint": "보너스 두 개를 동시에 챙겨라",
    "rows": [
      "..2┬─┐",
      "...│2┘",
      "...│┌┐",
      "..4└┘│",
      "4┌┴┌─┘",
      "└┤┤┘.."
    ],
    "scramble": [
      "..2┬─┌",
      "...│2┌",
      "...─┌┐",
      "..4└┐│",
      "4┌┴┌─┘",
      "┌├┬└.."
    ],
    "start": [
      4,
      0
    ],
    "exit": [
      1,
      4
    ],
    "bonus": [
      [
        0,
        2
      ]
    ],
    "par": 18,
    "pipes": 21,
    "tiles": 24
  },
  {
    "name": "도관 다리",
    "hint": "PAR 이내로 끝내면 점수가 크게 오른다",
    "rows": [
      "2┬┬─┬┐",
      ".││4││",
      ".└┤┘│1",
      "...┌┘.",
      ".2┐├..",
      "..└┘.."
    ],
    "scramble": [
      "2┬├─┬┐",
      ".──4─│",
      ".└┬┌─1",
      "...└┘.",
      ".2└├..",
      "..└┘.."
    ],
    "start": [
      0,
      0
    ],
    "exit": [
      2,
      5
    ],
    "bonus": [
      [
        4,
        1
      ]
    ],
    "par": 20,
    "pipes": 20,
    "tiles": 23
  },
  {
    "name": "오버차지 전야",
    "hint": "PAR 이내 2연속 클리어 → FEVER OVERCHARGE",
    "rows": [
      "4..┌┬8",
      "├──┘│.",
      "├.44└┐",
      "└┐├┤┬┴",
      ".└┴.└┘",
      "..└8.."
    ],
    "scramble": [
      "4..┘┬8",
      "┴─│┘─.",
      "┬.42┘┐",
      "└└┤┬┬┬",
      ".└┬.└┘",
      "..└8.."
    ],
    "start": [
      0,
      0
    ],
    "exit": [
      5,
      3
    ],
    "bonus": [
      [
        2,
        2
      ]
    ],
    "par": 22,
    "pipes": 23,
    "tiles": 26
  },
  {
    "name": "고압 회로",
    "hint": "7×7 고압 도관, 길이 길어졌다",
    "rows": [
      "2───┐┌8",
      "...┌┘└┐",
      "...│..│",
      "4..└┐├┘",
      "└┐.┌┘│.",
      ".└┐│2┤┐",
      "..└┤──┘"
    ],
    "scramble": [
      "2───┘┌8",
      "...└┐└┐",
      "...─..│",
      "1..└┐┤┘",
      "┌┐.┌┘─.",
      ".└┐─2┤┐",
      "..└┴│─┘"
    ],
    "start": [
      0,
      0
    ],
    "exit": [
      5,
      4
    ],
    "bonus": [
      [
        0,
        6
      ]
    ],
    "par": 24,
    "pipes": 31,
    "tiles": 34
  },
  {
    "name": "네온 크로스",
    "hint": "십자 타일이 많을수록 연결이 꼬인다",
    "rows": [
      "2┬┐.┌┐.",
      ".│└─┘└┐",
      "┌┘...┌┘",
      "│...├┤8",
      "│..2┴..",
      "├...└┤┐",
      "└─────┘"
    ],
    "scramble": [
      "2┬┐.┌┌.",
      ".│└─┘└┌",
      "┘┘...┐└",
      "│...├┤8",
      "│..2├..",
      "┬...┘├┌",
      "┘│────┌"
    ],
    "start": [
      0,
      0
    ],
    "exit": [
      3,
      6
    ],
    "bonus": [
      [
        3,
        4
      ],
      [
        4,
        3
      ]
    ],
    "par": 26,
    "pipes": 29,
    "tiles": 33
  },
  {
    "name": "삼중 전력로",
    "hint": "가지가 셋, 보너스도 셋",
    "rows": [
      ".....4.",
      "4....└┐",
      "└─┐┌─┬┴",
      ".┌┘│.├┴",
      ".│┌┘┌┘│",
      "┌┘│.├─┴",
      "└─┘.└─┘"
    ],
    "scramble": [
      ".....4.",
      "4....└┌",
      "└─┐┘─┤├",
      ".┐┘│.├├",
      ".│┌┘┌┌│",
      "┘┘│.┴│┴",
      "┘─┘.└│└"
    ],
    "start": [
      1,
      0
    ],
    "exit": [
      6,
      4
    ],
    "bonus": [
      [
        4,
        6
      ],
      [
        0,
        5
      ]
    ],
    "par": 28,
    "pipes": 30,
    "tiles": 34
  },
  {
    "name": "코어 발전소",
    "hint": "발전소 전체를 깨워라",
    "rows": [
      ".......",
      "┌84...4",
      "├┐│.2┬┘",
      "│└┘..└┐",
      "│┌┬─┐┌┘",
      "│└┤┐├┤┐",
      "└──┤┤─┘"
    ],
    "scramble": [
      ".......",
      "└84...4",
      "├┐│.2┴┘",
      "│┘└..┐┐",
      "│┐┬─┐┌┘",
      "│┌┬┐├┤┐",
      "┐─│┤├│┐"
    ],
    "start": [
      1,
      1
    ],
    "exit": [
      1,
      6
    ],
    "bonus": [
      [
        2,
        4
      ]
    ],
    "par": 30,
    "pipes": 33,
    "tiles": 36
  },
  {
    "name": "에너지 도관 마스터",
    "hint": "최종 도관 — PAR 30 이상",
    "rows": [
      ".....┌┐",
      "......│",
      "4..2┐├┴",
      "├─┐┌┘├┴",
      "│.└┘.├┴",
      "│..┌─┘│",
      "└──┘.2┘"
    ],
    "scramble": [
      ".....└└",
      "......─",
      "4..2┐├┴",
      "┤│┘┌┘├┴",
      "─.└┘.├┴",
      "─..┐│┘─",
      "┌──┘.2┐"
    ],
    "start": [
      2,
      0
    ],
    "exit": [
      6,
      5
    ],
    "bonus": [
      [
        2,
        3
      ]
    ],
    "par": 32,
    "pipes": 28,
    "tiles": 31
  },
  {
      "name": "재가동 회로",
      "hint": "전원을 다시 이어라",
      "rows": [
          "─.│..",
          ".4┌8.",
          ".│└┐1",
          "2└─┘.",
          "....."
      ],
      "scramble": [
          "─.│..",
          ".4┌8.",
          ".─└┘1",
          "2┌│┌.",
          "....."
      ],
      "start": [
          1,
          1
      ],
      "exit": [
          1,
          3
      ],
      "bonus": [
          [
              3,
              3
          ]
      ],
      "par": 10,
      "pipes": 13,
      "tiles": 25
  },
  {
      "name": "이중 코일",
      "hint": "두 번 돌려 맞춰라",
      "rows": [
          "┬┤....",
          "└.┌─┐┬",
          ".2│┌┘.",
          "├2┘└81",
          "..┘.2."
      ],
      "scramble": [
          "┬┤....",
          "└.┘─┐┬",
          ".2│┐┐.",
          "├2┌└81",
          "..┘.2."
      ],
      "start": [
          3,
          1
      ],
      "exit": [
          3,
          4
      ],
      "bonus": [
          [
              1,
              4
          ]
      ],
      "par": 8,
      "pipes": 19,
      "tiles": 30
  },
  {
      "name": "네온 스위치백",
      "hint": "되돌아 나오는 길",
      "rows": [
          "...├..",
          "24┐...",
          "┐│┌─8.",
          "┴│└┐..",
          ".└─┘..",
          "....┐."
      ],
      "scramble": [
          "...├..",
          "24┐...",
          "┐│└│8.",
          "┴─└└..",
          ".└│┘..",
          "....┐."
      ],
      "start": [
          1,
          1
      ],
      "exit": [
          2,
          4
      ],
      "bonus": [
          [
              4,
              3
          ]
      ],
      "par": 6,
      "pipes": 17,
      "tiles": 36
  },
  {
      "name": "고압 케이블",
      "hint": "긴 경로를 따라",
      "rows": [
          ".┼....",
          "┼4┌─┐.",
          ".│└┐│.",
          ".└─┘│.",
          "..├┼1.",
          "....│."
      ],
      "scramble": [
          ".┼....",
          "┼4┘─┌.",
          ".─┐┐─.",
          ".└─┌─.",
          "..├┼1.",
          "....│."
      ],
      "start": [
          1,
          1
      ],
      "exit": [
          4,
          4
      ],
      "bonus": [
          [
              2,
              2
          ]
      ],
      "par": 10,
      "pipes": 18,
      "tiles": 36
  },
  {
      "name": "파이프 폭풍",
      "hint": "꺾임이 많다",
      "rows": [
          "..─1...",
          ".┌──┐4.",
          ".1┌┐││┼",
          ".┌┘└┘│.",
          "┤└───┘.",
          "┘├...┘."
      ],
      "scramble": [
          "..─1...",
          ".└││┘4.",
          ".1┐┐││┼",
          ".┌┌┌┘│.",
          "┤┐││─┘.",
          "┘├...┘."
      ],
      "start": [
          2,
          1
      ],
      "exit": [
          1,
          5
      ],
      "bonus": [
          [
              3,
              2
          ]
      ],
      "par": 18,
      "pipes": 27,
      "tiles": 42
  },
  {
      "name": "코어 직결",
      "hint": "짧지만 정밀하게",
      "rows": [
          "..│┐┌┌.",
          ".┌─┐2┐.",
          ".└┐└─┘┘",
          "2┌┘┌┐4.",
          "┴│.│└┘.",
          ".└─┘1.└",
          "2...2.┐"
      ],
      "scramble": [
          "..│┐┌┌.",
          ".┐│┌2┌.",
          ".└┌┌─┐┘",
          "2┐┘┐└4.",
          "┴│.│┌└.",
          ".└│┌1.└",
          "2...2.┐"
      ],
      "start": [
          3,
          5
      ],
      "exit": [
          1,
          4
      ],
      "bonus": [
          [
              3,
              2
          ]
      ],
      "par": 28,
      "pipes": 34,
      "tiles": 49
  },
  {
      "name": "네온 매니폴드",
      "hint": "겹치지 않게 이어라",
      "rows": [
          "8....┐.",
          ".4┌┐2┐.",
          ".└┘│.│.",
          ".┌─┘┌┘.",
          ".│┌┐└┐.",
          ".└┘└─┘.",
          "......┘"
      ],
      "scramble": [
          "8....┐.",
          ".4┘┌2┐.",
          ".┌└│.─.",
          ".└│┘┘┐.",
          ".─┌└┘┘.",
          ".┌┌┐─┘.",
          "......┘"
      ],
      "start": [
          1,
          1
      ],
      "exit": [
          1,
          4
      ],
      "bonus": [
          [
              4,
              2
          ]
      ],
      "par": 29,
      "pipes": 27,
      "tiles": 49
  },
  {
      "name": "블랙아웃",
      "hint": "마지막 전력",
      "rows": [
          ".┌....2.",
          ".4┌─┐┌┐.",
          "┬│└┐│││.",
          "┴│┌┘│││┤",
          "1││.└┘│.",
          ".└┘┘┼─1└",
          "........"
      ],
      "scramble": [
          ".┌....2.",
          ".4┐│└┘┌.",
          "┬─┐┐│││.",
          "┴─┘└│││┤",
          "1││.└┌│.",
          ".└┐┘┼─1└",
          "........"
      ],
      "start": [
          1,
          1
      ],
      "exit": [
          5,
          6
      ],
      "bonus": [
          [
              1,
              4
          ]
      ],
      "par": 21,
      "pipes": 36,
      "tiles": 56
  },
  {
      "name": "매직 파이프 피날레",
      "hint": "최종 배선",
      "rows": [
          ".8┘.4...",
          ".┌┐┌┐..┐",
          ".│││└─┐4",
          ".││└─┐1.",
          "21│..│..",
          ".┌│┌┐└┐.",
          "..└┘└─┘.",
          "8.┼│..8┘"
      ],
      "scramble": [
          ".8┘.4...",
          ".┘┘┌┐..┐",
          ".─│─┘─└4",
          ".││└─┌1.",
          "21─..─..",
          ".┌─┌┘┐└.",
          "..└└┘│┐.",
          "8.┼│..8┘"
      ],
      "start": [
          3,
          6
      ],
      "exit": [
          4,
          1
      ],
      "bonus": [
          [
              6,
              5
          ]
      ],
      "par": 27,
      "pipes": 41,
      "tiles": 64
  }
];

  /* ==========================================================================
   * 4. 프리뷰
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#081228');
    g.addColorStop(1, '#04060f');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);

    var cols = 5, rows = 5;
    var cell = Math.min(w / 5.9, h / 6.2);
    var ox = (w - cell * cols) / 2;
    var oy = (h - cell * rows) / 2 - cell * 0.18;

    /* 타일 바닥 */
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        c2.fillStyle = (r + c) % 2 === 0 ? 'rgba(18,32,56,0.75)' : 'rgba(13,24,44,0.75)';
        roundRect(c2, ox + c * cell + 1.2, oy + r * cell + 1.2, cell - 2.4, cell - 2.4, cell * 0.14);
        c2.fill();
      }
    }

    function px(c) { return ox + c * cell + cell / 2; }
    function py(r) { return oy + r * cell + cell / 2; }

    /* 꺼진 파이프 몇 개 */
    var off = [
      [[0, 1], [0, 2]], [[2, 0], [3, 0]], [[4, 1], [4, 2]],
      [[1, 4], [1, 3]], [[4, 3], [4, 4]]
    ];
    c2.strokeStyle = 'rgba(120,145,190,0.42)';
    c2.lineWidth = cell * 0.14;
    c2.lineCap = 'round';
    for (var i = 0; i < off.length; i++) {
      c2.beginPath();
      c2.moveTo(px(off[i][0][1]), py(off[i][0][0]));
      c2.lineTo(px(off[i][1][1]), py(off[i][1][0]));
      c2.stroke();
    }

    /* 전력 경로 */
    var path = [[1, 0], [1, 1], [1, 2], [2, 2], [3, 2], [3, 3], [2, 3], [1, 3], [1, 4]];
    c2.save();
    c2.lineJoin = 'round';
    c2.lineCap = 'round';
    c2.globalAlpha = 0.20;
    c2.strokeStyle = C.cyan;
    c2.lineWidth = cell * 0.36;
    c2.beginPath();
    for (var j = 0; j < path.length; j++) {
      if (j === 0) { c2.moveTo(px(path[j][1]), py(path[j][0])); }
      else { c2.lineTo(px(path[j][1]), py(path[j][0])); }
    }
    c2.stroke();
    c2.globalAlpha = 1;
    c2.strokeStyle = 'rgba(12,40,60,0.95)';
    c2.lineWidth = cell * 0.28;
    c2.stroke();
    var lg = c2.createLinearGradient(ox, oy, ox + cell * cols, oy + cell * rows);
    lg.addColorStop(0, '#eaffff');
    lg.addColorStop(0.5, C.cyan);
    lg.addColorStop(1, C.violet);
    c2.strokeStyle = lg;
    c2.lineWidth = cell * 0.15;
    c2.stroke();
    c2.restore();

    /* 전류 점 */
    var total = path.length - 1;
    var pos = ((t * 1.4) % 1) * total;
    var i0 = Math.floor(pos);
    var f = pos - i0;
    var ax = px(path[i0][1]), ay = py(path[i0][0]);
    var bx2 = px(path[Math.min(i0 + 1, total)][1]), by2 = py(path[Math.min(i0 + 1, total)][0]);
    c2.save();
    c2.shadowColor = '#ffffff';
    c2.shadowBlur = 12;
    c2.fillStyle = '#ffffff';
    c2.beginPath();
    c2.arc(lerp(ax, bx2, f), lerp(ay, by2, f), Math.max(2.2, cell * 0.09), 0, TAU);
    c2.fill();
    c2.restore();

    /* 코어 */
    c2.save();
    c2.translate(px(0), py(1));
    c2.shadowColor = C.gold;
    c2.shadowBlur = 14;
    c2.fillStyle = 'rgba(20,14,2,0.95)';
    c2.beginPath();
    c2.arc(0, 0, cell * 0.27, 0, TAU);
    c2.fill();
    c2.strokeStyle = C.gold;
    c2.lineWidth = 2.2;
    c2.stroke();
    c2.fillStyle = '#fff3c0';
    c2.beginPath();
    c2.moveTo(cell * 0.02, -cell * 0.15);
    c2.lineTo(-cell * 0.09, cell * 0.02);
    c2.lineTo(-cell * 0.01, cell * 0.02);
    c2.lineTo(-cell * 0.04, cell * 0.15);
    c2.lineTo(cell * 0.09, -cell * 0.02);
    c2.lineTo(cell * 0.01, -cell * 0.02);
    c2.closePath();
    c2.fill();
    c2.restore();

    /* 보너스 💎 */
    c2.save();
    c2.translate(px(1), py(3));
    c2.rotate(Math.PI / 4);
    c2.shadowColor = C.violet;
    c2.shadowBlur = 10;
    c2.fillStyle = 'rgba(169,139,255,0.85)';
    c2.fillRect(-cell * 0.13, -cell * 0.13, cell * 0.26, cell * 0.26);
    c2.restore();

    /* 출구 */
    c2.save();
    c2.translate(px(4), py(1));
    c2.rotate(Math.PI / 4);
    c2.shadowColor = C.lime;
    c2.shadowBlur = 12;
    c2.strokeStyle = C.lime;
    c2.lineWidth = 2.2;
    c2.strokeRect(-cell * 0.18, -cell * 0.18, cell * 0.36, cell * 0.36);
    c2.restore();

    c2.fillStyle = 'rgba(194,248,255,0.8)';
    c2.font = '700 ' + Math.round(cell * 0.26) + 'px ' + FONT;
    c2.textAlign = 'center';
    c2.fillText('CONNECT', w / 2, oy + cell * rows + cell * 0.55);
  }

  /* ==========================================================================
   * 5. create()
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 5-1. 스타일 ---------------- */
    var CSS = [
      '.nmp-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04060f;font-family:', FONT, ';}',
      '.nmp-host [hidden]{display:none !important;}',
      '.nmp-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nmp-veil{position:absolute;inset:0;z-index:7;display:flex;align-items:center;justify-content:center;',
      'padding:16px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(77,232,255,0.14),',
      'rgba(4,6,15,0.9) 55%,rgba(4,6,15,0.97));}',
      '.nmp-card{width:min(432px,100%);max-height:96%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;',
      'border-radius:22px;text-align:center;color:#eef9ff;background:linear-gradient(165deg,rgba(10,26,48,0.97),rgba(5,7,18,0.98));',
      'border:1.5px solid rgba(77,232,255,0.5);box-shadow:0 0 34px rgba(77,232,255,0.18),0 0 70px rgba(255,79,216,0.1);}',
      '.nmp-card.fever{border-color:rgba(255,212,92,0.85);box-shadow:0 0 40px rgba(255,212,92,0.35),0 0 80px rgba(255,154,60,0.2);}',
      '.nmp-ico{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(77,232,255,0.7));}',
      '.nmp-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff,#ff4fd8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nmp-sub{margin-top:5px;font-size:10.5px;letter-spacing:2.2px;color:#9fe9ff;opacity:0.85;}',
      '.nmp-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c9dcee;}',
      '.nmp-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;font-size:12.5px;line-height:1.72;color:#a9c6dc;}',
      '.nmp-rules li{display:flex;gap:8px;margin-bottom:3px;}',
      '.nmp-rules b{color:#4de8ff;font-weight:700;flex:0 0 auto;}',
      '.nmp-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:14px 18px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff 55%,#ff4fd8);box-shadow:0 6px 24px rgba(77,232,255,0.3);}',
      '.nmp-btn:active{transform:scale(0.965);}',
      '.nmp-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;border:1px solid rgba(77,232,255,0.45);',
      'background:rgba(77,232,255,0.08);color:#cdefff;font-size:14px;font-weight:700;cursor:pointer;}',
      '.nmp-btn2:active{transform:scale(0.97);}',
      '.nmp-note{margin-top:10px;font-size:11px;line-height:1.6;color:#7f9cb5;}',
      '.nmp-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
      '.nmp-stat{padding:10px 8px;border-radius:12px;background:rgba(77,232,255,0.07);border:1px solid rgba(77,232,255,0.18);}',
      '.nmp-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#9fd8e8;}',
      '.nmp-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;color:#eef9ff;font-variant-numeric:tabular-nums;}',
      '.nmp-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;color:#ffe08a;}',
      '.nmp-over-title.fever{background:linear-gradient(90deg,#ffd45c,#fff3b0,#ffd45c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;text-shadow:0 0 22px rgba(255,212,92,0.4);}',
      '.nmp-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px;}',
      '.nmp-sbtn{padding:11px 4px;border-radius:12px;border:1px solid rgba(77,232,255,0.3);background:rgba(77,232,255,0.07);',
      'color:#d9f4ff;font-size:12px;font-weight:700;cursor:pointer;}',
      '.nmp-sbtn small{display:block;margin-top:2px;font-size:9.5px;color:#8fb6c9;font-weight:600;}',
      '.nmp-sbtn.now{border-color:#ffd45c;box-shadow:0 0 12px rgba(255,212,92,0.35);}',
      '.nmp-sbtn.done small{color:#8dffc0;}',
      '.nmp-pause-ico{font-size:40px;}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nmp-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nmp-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nmp-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 5-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nmp-veil');
    var startCard = el('div', 'nmp-card');
    startCard.appendChild(el('div', 'nmp-ico', '\uD83D\uDD27'));
    startCard.appendChild(el('div', 'nmp-title', '네온 매직 파이프'));
    startCard.appendChild(el('div', 'nmp-sub', 'ENERGY CONDUIT · 15 STAGES'));
    startCard.appendChild(el('div', 'nmp-desc',
      '코어에서 출구까지 전력 도관을 이어라. 파이프를 탭해 90°씩 돌리고, ' +
      '💎 보너스 노드까지 모두 연결하면 전류가 흐르며 클리어!'));
    var rules = el('ul', 'nmp-rules');
    var ruleData = [
      ['회전', '파이프를 탭하면 시계방향 90°'],
      ['목표', '⚡ 코어 → 💠 출구 + 모든 💎'],
      ['PAR', '최소 회전 수 — 이내로 끝내면 고득점'],
      ['FEVER', 'PAR 이내 2연속 클리어 → ×2 골든 보더'],
      ['검증', '15개 스테이지 BFS 연결 검증 완료']
    ];
    for (var i = 0; i < ruleData.length; i++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[i][0]));
      li.appendChild(el('span', '', ruleData[i][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nmp-btn', '\u25B6 도관 연결 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    var selBtn = el('button', 'nmp-btn2', '\uD83D\uDDC2 스테이지 선택');
    selBtn.type = 'button';
    startCard.appendChild(selBtn);
    startCard.appendChild(el('div', 'nmp-note',
      '15 스테이지 · 파이프 4종(직선·ㄱ자·T자·십자) · 한 판 최대 ' + MAX_COINS + '코인'));
    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 5-3. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nmp-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nmp-card');
    pauseCard.appendChild(el('div', 'nmp-pause-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nmp-title', 'PAUSED'));
    pauseCard.appendChild(el('div', 'nmp-desc', '전력 공급을 잠시 멈췄습니다.'));
    var resumeBtn = el('button', 'nmp-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseRestartBtn = el('button', 'nmp-btn2', '\u21BA 스테이지 다시');
    pauseRestartBtn.type = 'button';
    pauseCard.appendChild(pauseRestartBtn);
    var pauseQuitBtn = el('button', 'nmp-btn2', '\u2190 포털로');
    pauseQuitBtn.type = 'button';
    pauseCard.appendChild(pauseQuitBtn);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 5-4. 클리어 화면 ---------------- */
    var clearVeil = el('div', 'nmp-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'nmp-card');
    var clearIcon = el('div', 'nmp-ico', '\u26A1');
    var clearTitle = el('div', 'nmp-over-title', 'CONNECTED');
    clearCard.appendChild(clearIcon);
    clearCard.appendChild(clearTitle);
    clearCard.appendChild(el('div', 'nmp-sub', 'NEON MAGIC PIPES'));
    var clearStats = el('div', 'nmp-stats');
    var statRefs = {};
    var statDefs = [['MOVES', 'moves'], ['PAR', 'par'], ['SCORE', 'score'], ['COINS', 'coins']];
    for (var si = 0; si < statDefs.length; si++) {
      var st = el('div', 'nmp-stat');
      st.appendChild(el('span', '', statDefs[si][0]));
      var sv = el('strong', '', '0');
      st.appendChild(sv);
      clearStats.appendChild(st);
      statRefs[statDefs[si][1]] = sv;
    }
    clearCard.appendChild(clearStats);
    var nextBtn = el('button', 'nmp-btn', '다음 스테이지 \u25B6');
    nextBtn.type = 'button';
    clearCard.appendChild(nextBtn);
    var retryBtn = el('button', 'nmp-btn2', '\u21BA 이 스테이지 다시');
    retryBtn.type = 'button';
    clearCard.appendChild(retryBtn);
    var clearSelBtn = el('button', 'nmp-btn2', '\uD83D\uDDC2 스테이지 선택');
    clearSelBtn.type = 'button';
    clearCard.appendChild(clearSelBtn);
    var clearNote = el('div', 'nmp-note', '');
    clearCard.appendChild(clearNote);
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 5-5. 스테이지 선택 ---------------- */
    var selVeil = el('div', 'nmp-veil');
    selVeil.hidden = true;
    var selCard = el('div', 'nmp-card');
    selCard.appendChild(el('div', 'nmp-ico', '\uD83D\uDDC2'));
    selCard.appendChild(el('div', 'nmp-title', '스테이지 선택'));
    selCard.appendChild(el('div', 'nmp-sub', 'SELECT CONDUIT'));
    var selGrid = el('div', 'nmp-grid');
    selCard.appendChild(selGrid);
    var selClose = el('button', 'nmp-btn2', '\u2190 돌아가기');
    selClose.type = 'button';
    selCard.appendChild(selClose);
    selVeil.appendChild(selCard);
    host.appendChild(selVeil);

    /* ---------------- 5-6. 상태 ---------------- */
    var tiles = [];
    var board = { x: 30, y: BOARD_Y, cell: 70, cols: 5, rows: 5, w: 350, h: 350 };
    var startCell = [0, 0];
    var exitCell = [0, 0];
    var bonusCells = [];
    var stageIdx = 0;
    var stage = STAGES[0];
    var solMasks = [];
    var moves = 0;
    var par = 4;
    var score = 0;
    var runScore = 0;
    var stageTime = 0;
    var clearedFlags = [];
    var cleared = false;
    var completing = false;
    var completeT = 0;
    var completePath = [];
    var paused = false;
    var started = false;
    var elapsed = 0;
    var lastTs = 0;
    var rafId = 0;
    var destroyed = false;
    var parStreak = 0;
    var feverClear = false;
    var coinBank = 0;
    var hintsLeft = 3;
    var hintFlash = 0;
    var hintCells = [];
    var powered = {};
    var dist = {};
    var totalPipes = 0;
    var solvedNow = false;
    var sparks = [];
    var rings = [];
    var texts = [];
    var fpsAvg = 60, fpsAcc = 0, fpsFrames = 0;
    var completePulse = 0;
    var wrongFlash = 0;

    /* ---------------- 5-7. 스테이지 로드 ---------------- */
    function layoutFor(rows) {
      var cols = rows[0].length;
      var rn = rows.length;
      var cell = Math.floor(Math.min(BOARD_MAX / cols, BOARD_MAX / rn));
      var w = cell * cols;
      var h = cell * rn;
      return {
        x: Math.round((VW - w) / 2),
        y: BOARD_Y,
        cell: cell,
        cols: cols,
        rows: rn,
        w: w,
        h: h
      };
    }

    function loadStage(idx) {
      stageIdx = clamp(idx, 0, STAGES.length - 1);
      stage = STAGES[stageIdx];
      par = stage.par;
      moves = 0;
      stageTime = 0;
      cleared = false;
      completing = false;
      completeT = 0;
      completePath = [];
      feverClear = false;
      solvedNow = false;
      hintCells = [];
      hintFlash = 0;
      hintsLeft = 3;
      sparks.length = 0;
      rings.length = 0;
      texts.length = 0;
      completePulse = 0;
      wrongFlash = 0;

      board = layoutFor(stage.rows);
      startCell = stage.start.slice();
      exitCell = stage.exit.slice();
      bonusCells = stage.bonus.map(function (b) { return b.slice(); });

      tiles = [];
      solMasks = [];
      totalPipes = 0;

      for (var r = 0; r < board.rows; r++) {
        var rowT = [];
        var rowM = [];
        for (var c = 0; c < board.cols; c++) {
          var chSol = stage.rows[r][c];
          var chScr = stage.scramble[r][c];
          var mSol = CHAR_MASK[chSol] || 0;
          rowM.push(mSol);
          var tile = {
            r: r, c: c,
            mSol: mSol,
            mask: 0,
            rot: 0,
            rot0: 0,
            fixed: false,
            kind: 'empty',
            anim: 0,
            wob: 0,
            glow: 0,
            hue: 0
          };
          if (mSol) {
            tile.kind = 'pipe';
            tile.fixed = false;
            var mScr = CHAR_MASK[chScr] || mSol;
            var rot = 0;
            for (var k = 0; k < 4; k++) {
              if (rotMask(mSol, k) === mScr) { rot = k; break; }
            }
            tile.rot = rot;
            tile.rot0 = rot;
            tile.mask = mScr;
            totalPipes++;
            if (r === startCell[0] && c === startCell[1]) {
              tile.kind = 'start'; tile.fixed = true; tile.rot = 0; tile.rot0 = 0; tile.mask = mSol;
            } else if (r === exitCell[0] && c === exitCell[1]) {
              tile.kind = 'exit'; tile.fixed = true; tile.rot = 0; tile.rot0 = 0; tile.mask = mSol;
            } else {
              for (var bi = 0; bi < bonusCells.length; bi++) {
                if (bonusCells[bi][0] === r && bonusCells[bi][1] === c) {
                  tile.kind = 'bonus'; tile.fixed = true; tile.rot = 0; tile.rot0 = 0; tile.mask = mSol;
                  break;
                }
              }
            }
            if (tile.fixed) { totalPipes--; }
            tile.hue = ((r * 3 + c * 5) % 4);
          }
          rowT.push(tile);
        }
        tiles.push(rowT);
        solMasks.push(rowM);
      }
      computeFlow();
      buildSelect();
    }

    function tileAt(r, c) {
      if (r < 0 || r >= board.rows || c < 0 || c >= board.cols) { return null; }
      return tiles[r][c];
    }

    /* ---------------- 5-8. 전력 흐름 계산 ---------------- */
    function computeFlow() {
      powered = {};
      dist = {};
      var startKey = keyOf(startCell[0], startCell[1]);
      powered[startKey] = true;
      dist[startKey] = 0;
      var q = [[startCell[0], startCell[1]]];
      var head = 0;
      while (head < q.length) {
        var cur = q[head++];
        var ct = tileAt(cur[0], cur[1]);
        if (!ct) { continue; }
        var m = ct.mask;
        for (var d = 0; d < 4; d++) {
          if (!(m & (1 << d))) { continue; }
          var v = dv(d);
          var nr = cur[0] + v[0], nc = cur[1] + v[1];
          var nt = tileAt(nr, nc);
          if (!nt) { continue; }
          if (!(nt.mask & (1 << opp(d)))) { continue; }
          var nk = keyOf(nr, nc);
          if (powered[nk]) { continue; }
          powered[nk] = true;
          dist[nk] = dist[keyOf(cur[0], cur[1])] + 1;
          q.push([nr, nc]);
        }
      }

      var okExit = !!powered[keyOf(exitCell[0], exitCell[1])];
      var okBonus = true;
      for (var i = 0; i < bonusCells.length; i++) {
        if (!powered[keyOf(bonusCells[i][0], bonusCells[i][1])]) { okBonus = false; }
      }
      return okExit && okBonus;
    }

    function pathToExit() {
      /* 시작 → 출구 BFS 경로 (완료 연출용) */
      var prev = {};
      var q = [[startCell[0], startCell[1]]];
      var head = 0;
      prev[keyOf(startCell[0], startCell[1])] = null;
      while (head < q.length) {
        var cur = q[head++];
        if (cur[0] === exitCell[0] && cur[1] === exitCell[1]) { break; }
        var ct = tileAt(cur[0], cur[1]);
        if (!ct) { continue; }
        for (var d = 0; d < 4; d++) {
          if (!(ct.mask & (1 << d))) { continue; }
          var v = dv(d);
          var nr = cur[0] + v[0], nc = cur[1] + v[1];
          var nt = tileAt(nr, nc);
          if (!nt || !(nt.mask & (1 << opp(d)))) { continue; }
          var k = keyOf(nr, nc);
          if (prev[k] !== undefined) { continue; }
          prev[k] = cur;
          q.push([nr, nc]);
        }
      }
      var ek = keyOf(exitCell[0], exitCell[1]);
      if (prev[ek] === undefined) { return []; }
      var path = [];
      var node = [exitCell[0], exitCell[1]];
      while (node) {
        path.push(node);
        node = prev[keyOf(node[0], node[1])];
      }
      path.reverse();
      return path;
    }

    /* ---------------- 5-9. 회전 ---------------- */
    function rotateTile(tile) {
      if (!tile || tile.fixed || cleared || completing || paused) { return false; }
      if (!started) { return false; }
      tile.rot = (tile.rot + 1) % 4;
      tile.mask = rotMask(tile.mSol, tile.rot);
      tile.anim = 0.0001;
      moves++;
      SFX.turn();
      var before = Object.keys(powered).length;
      var nowOk = computeFlow();
      var after = Object.keys(powered).length;

      rings.push({
        x: cellX(tile.c), y: cellY(tile.r), r: 4, t: 0, max: 0.35,
        col: nowOk ? C.gold : C.cyan
      });
      if (after > before) {
        SFX.link();
        sparks.push({ r: tile.r, c: tile.c, t: 0, max: 0.4 });
      }
      spawnSparks(tile, nowOk ? C.gold : C.cyan, 6);

      if (nowOk && !solvedNow) {
        solvedNow = true;
        beginComplete();
      } else if (!nowOk) {
        solvedNow = false;
      }
      return true;
    }

    function beginComplete() {
      completing = true;
      completeT = 0;
      completePath = pathToExit();
      SFX.connect();
      SFX.clear();
      rings.push({
        x: cellX(startCell[1]), y: cellY(startCell[0]), r: 8, t: 0, max: 0.9, col: C.gold
      });
      texts.push({
        x: VW / 2, y: board.y + board.h / 2, t: 0, max: 1.2,
        msg: 'POWER CONNECTED', col: C.lime, size: 22
      });
    }

    function spawnSparks(tile, col, n) {
      var x = cellX(tile.c), y = cellY(tile.r);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * TAU;
        var sp = rnd(24, 110);
        sparks.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rnd(0.2, 0.5), max: 0.5, col: col,
          size: rnd(1.4, 3)
        });
      }
    }

    /* ---------------- 5-10. 클리어 ---------------- */
    function finishClear() {
      cleared = true;
      completing = false;
      var inPar = moves <= par;
      if (inPar) { parStreak++; } else { parStreak = 0; }
      feverClear = parStreak >= FEVER_STREAK;
      if (feverClear) { parStreak = 0; }

      var base = 300 + Math.max(0, par - moves) * 70;
      var timeBonus = Math.max(0, Math.round(260 - stageTime * 5));
      var gainScore = (base + timeBonus) * (feverClear ? 2 : 1);
      score += gainScore;
      runScore += gainScore;
      clearedFlags[stageIdx] = true;

      var gain = Math.min(MAX_COINS - coinBank, 3 + (feverClear ? 3 : 0) + (inPar ? 1 : 0));
      gain = Math.max(0, gain);
      if (gain > 0) {
        coinBank += gain;
        if (typeof A.addCoins === 'function') { A.addCoins(gain, '네온 매직 파이프 클리어'); }
      }
      try {
        if (typeof A.setBest === 'function' && score > (typeof A.getBest === 'function' ? (A.getBest() || 0) : 0)) {
          A.setBest(score);
        }
      } catch (e) { }

      if (feverClear) {
        SFX.fever();
        clearCard.className = 'nmp-card fever';
        clearTitle.textContent = 'FEVER OVERCHARGE!';
        clearTitle.className = 'nmp-over-title fever';
        clearIcon.textContent = '\uD83D\uDD25';
      } else {
        clearCard.className = 'nmp-card';
        clearTitle.textContent = inPar ? 'PAR CLEAR!' : 'CONNECTED';
        clearTitle.className = 'nmp-over-title';
        clearIcon.textContent = '\u26A1';
      }

      statRefs.moves.textContent = String(moves);
      statRefs.par.textContent = String(par);
      statRefs.score.textContent = score.toLocaleString();
      statRefs.coins.textContent = '+' + gain;
      clearNote.textContent = feverClear
        ? 'PAR 이내 2연속 클리어 — FEVER OVERCHARGE 점수 ×2!'
        : (inPar ? 'PAR 이내 클리어! 한 번 더 PAR을 지키면 FEVER OVERCHARGE.' : 'PAR보다 ' + (moves - par) + '회 더 돌렸어요. 다음엔 PAR에 도전!');

      nextBtn.textContent = stageIdx + 1 >= STAGES.length ? '\u21BA 처음부터 다시' : '다음 스테이지 \u25B6';
      if (stageIdx + 1 >= STAGES.length) {
        clearTitle.textContent = feverClear ? 'ALL CLEAR · FEVER!' : 'ALL CLEAR!';
        clearNote.textContent = '15개 에너지 도관 전부 연결 완료!';
      }
      clearVeil.hidden = false;
    }

    /* ---------------- 5-11. 입력 처리 ---------------- */
    function cellX(c) { return board.x + c * board.cell + board.cell / 2; }
    function cellY(r) { return board.y + r * board.cell + board.cell / 2; }

    function pickTile(p) {
      if (p.x < board.x || p.x > board.x + board.w) { return null; }
      if (p.y < board.y || p.y > board.y + board.h) { return null; }
      var c = Math.floor((p.x - board.x) / board.cell);
      var r = Math.floor((p.y - board.y) / board.cell);
      return { r: r, c: c, tile: tileAt(r, c) };
    }

    function hint() {
      if (!started || cleared || completing || paused) { return; }
      if (hintsLeft <= 0) {
        SFX.wrong();
        texts.push({ x: VW / 2, y: board.y + board.h / 2, t: 0, max: 1, msg: '힌트 없음', col: C.red, size: 16 });
        return;
      }
      var wrong = [];
      for (var r = 0; r < board.rows; r++) {
        for (var c = 0; c < board.cols; c++) {
          var t = tiles[r][c];
          if (t.kind === 'pipe' && t.rot !== 0) { wrong.push(t); }
        }
      }
      if (!wrong.length) { SFX.ui(); return; }
      hintsLeft--;
      score = Math.max(0, score - HINT_COST);
      hintCells = wrong.slice(0, 3);
      hintFlash = 2.2;
      SFX.ui();
      texts.push({ x: VW / 2, y: board.y + board.h + 28, t: 0, max: 1.2, msg: 'HINT −' + HINT_COST, col: C.cyan, size: 14 });
    }

    function resetStage() {
      if (!started || cleared || completing) { return; }
      for (var r = 0; r < board.rows; r++) {
        for (var c = 0; c < board.cols; c++) {
          var t = tiles[r][c];
          if (t.kind === 'pipe') {
            t.rot = t.rot0;
            t.mask = rotMask(t.mSol, t.rot);
            t.anim = 0;
          }
        }
      }
      moves = 0;
      solvedNow = false;
      hintCells = [];
      computeFlow();
      SFX.ui();
    }

    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) { return { x: -999, y: -999 }; }
      return {
        x: (clientX - r.left) / r.width * VW,
        y: (clientY - r.top) / r.height * VH
      };
    }

    function inBox(p, b) {
      return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    }

    function onPointerDown(e) {
      if (!started || paused || !clearVeil.hidden || !startVeil.hidden || !selVeil.hidden) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      SFX.unlock();

      if (inBox(p, BTN_HINT)) { hint(); e.preventDefault(); return; }
      if (inBox(p, BTN_RESET)) { resetStage(); e.preventDefault(); return; }
      if (inBox(p, BTN_SELECT)) { openSelect(); e.preventDefault(); return; }

      var hit = pickTile(p);
      if (hit && hit.tile && hit.tile.kind === 'pipe') {
        rotateTile(hit.tile);
        e.preventDefault();
      }
    }

    function onKey(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') { hint(); e.preventDefault(); }
      else if (e.key === 'r' || e.key === 'R') { resetStage(); e.preventDefault(); }
    }

    function onVisibility() {
      if (document.hidden && started && !cleared) {
        if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(true); }
        setPaused(true);
      }
    }

    /* ---------------- 5-12. 일시정지/시작 ---------------- */
    function setPaused(v) {
      v = !!v;
      if (paused === v) { return; }
      paused = v;
      pauseVeil.hidden = !v;
      if (!v) { lastTs = 0; }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', v ? 'true' : 'false'); }
      } catch (e) { }
    }

    function startRun() {
      started = true;
      startVeil.hidden = true;
      selVeil.hidden = true;
      clearVeil.hidden = true;
      SFX.unlock();
      SFX.ui();
      lastTs = 0;
    }

    function resetRun() {
      score = 0;
      runScore = 0;
      coinBank = 0;
      parStreak = 0;
      clearedFlags = [];
      started = false;
      paused = false;
      startVeil.hidden = false;
      clearVeil.hidden = true;
      pauseVeil.hidden = true;
      selVeil.hidden = true;
      loadStage(0);
    }

    /* ---------------- 5-13. 렌더링 ---------------- */
    var bgCache = null;

    function buildBg() {
      var cv = document.createElement('canvas');
      cv.width = VW;
      cv.height = VH;
      var c2 = cv.getContext('2d');
      var g = c2.createRadialGradient(VW / 2, 60, 8, VW / 2, VH * 0.55, VH * 0.9);
      g.addColorStop(0, '#0e2142');
      g.addColorStop(0.5, '#070d20');
      g.addColorStop(1, '#03050c');
      c2.fillStyle = g;
      c2.fillRect(0, 0, VW, VH);

      /* 회로 기판 텍스처 */
      c2.strokeStyle = 'rgba(77,232,255,0.045)';
      c2.lineWidth = 1;
      for (var y = 0; y < VH; y += 28) {
        c2.beginPath();
        c2.moveTo(0, y + 0.5);
        c2.lineTo(VW, y + 0.5);
        c2.stroke();
      }
      for (var x = 0; x < VW; x += 28) {
        c2.beginPath();
        c2.moveTo(x + 0.5, 0);
        c2.lineTo(x + 0.5, VH);
        c2.stroke();
      }
      for (var i = 0; i < 30; i++) {
        var px = (i * 137) % VW;
        var py = (i * 211) % VH;
        c2.fillStyle = 'rgba(77,232,255,0.05)';
        c2.beginPath();
        c2.arc(px, py, 1.6, 0, TAU);
        c2.fill();
      }
      var g2 = c2.createRadialGradient(VW / 2, 40, 4, VW / 2, 40, VW * 0.8);
      g2.addColorStop(0, 'rgba(77,232,255,0.16)');
      g2.addColorStop(1, 'rgba(77,232,255,0)');
      c2.fillStyle = g2;
      c2.fillRect(0, 0, VW, VH * 0.55);
      bgCache = cv;
    }

    function pipeColor(tile) {
      if (tile.kind === 'start') { return C.gold; }
      if (tile.kind === 'exit') { return powered[keyOf(tile.r, tile.c)] ? C.lime : 'rgba(141,255,192,0.55)'; }
      if (tile.kind === 'bonus') { return powered[keyOf(tile.r, tile.c)] ? C.violet : 'rgba(169,139,255,0.55)'; }
      return powered[keyOf(tile.r, tile.c)] ? C.cyan : 'rgba(120,140,190,0.55)';
    }

    function drawTileBase(tile) {
      var x = board.x + tile.c * board.cell;
      var y = board.y + tile.r * board.cell;
      var cell = board.cell;

      /* 타일 바닥 */
      ctx.fillStyle = (tile.r + tile.c) % 2 === 0 ? 'rgba(16,28,52,0.85)' : 'rgba(12,22,42,0.85)';
      roundRect(ctx, x + 2, y + 2, cell - 4, cell - 4, cell * 0.14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(77,232,255,0.07)';
      ctx.lineWidth = 1;
      ctx.stroke();

      /* 힌트 표시 */
      if (hintFlash > 0 && hintCells.indexOf(tile) >= 0) {
        ctx.save();
        ctx.globalAlpha = 0.35 + Math.sin(elapsed * 7) * 0.2;
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 2;
        roundRect(ctx, x + 3, y + 3, cell - 6, cell - 6, cell * 0.14);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawPipes(tile) {
      if (!tile.mask) { return; }
      var cx = cellX(tile.c);
      var cy = cellY(tile.r);
      var cell = board.cell;
      var col = pipeColor(tile);
      var isOn = !!powered[keyOf(tile.r, tile.c)];
      var pulse = isOn ? (0.72 + Math.sin(elapsed * 5 + tile.r + tile.c) * 0.18) : 0.35;

      var angle = 0;
      if (tile.kind === 'pipe') {
        angle = (tile.rot - 1 + easeOut(clamp(tile.anim, 0, 1))) * Math.PI / 2;
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      var bits = maskBits(tile.mask);

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      /* 1) 외곽 글로우 — shadowBlur 대신 넓은 반투명 스트로크 (큰 캔버스에서도 60fps) */
      if (isOn) {
        ctx.globalAlpha = 0.20 * pulse;
        ctx.strokeStyle = col;
        ctx.lineWidth = cell * 0.36;
        for (var g0 = 0; g0 < bits.length; g0++) {
          var vg = dv(bits[g0]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(vg[1] * cell * 0.5, vg[0] * cell * 0.5);
          ctx.stroke();
        }
      }

      /* 2) 케이싱 */
      ctx.globalAlpha = 1;
      ctx.strokeStyle = isOn ? 'rgba(12,42,62,0.95)' : 'rgba(14,22,40,0.95)';
      ctx.lineWidth = cell * 0.30;
      for (var i = 0; i < bits.length; i++) {
        var v = dv(bits[i]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(v[1] * cell * 0.5, v[0] * cell * 0.5);
        ctx.stroke();
      }

      /* 3) 네온 라인 */
      var lg = ctx.createLinearGradient(-cell / 2, -cell / 2, cell / 2, cell / 2);
      if (isOn) {
        lg.addColorStop(0, '#eaffff');
        lg.addColorStop(0.5, col);
        lg.addColorStop(1, col);
        ctx.globalAlpha = pulse;
      } else {
        lg.addColorStop(0, 'rgba(160,185,225,0.9)');
        lg.addColorStop(1, 'rgba(110,135,180,0.75)');
        ctx.globalAlpha = 0.85;
      }
      ctx.strokeStyle = lg;
      ctx.lineWidth = cell * 0.155;
      for (var j = 0; j < bits.length; j++) {
        var vv = dv(bits[j]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(vv[1] * cell * 0.5, vv[0] * cell * 0.5);
        ctx.stroke();
      }

      /* 4) 밝은 코어 라인 */
      if (isOn) {
        ctx.globalAlpha = 0.5 * pulse;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = cell * 0.055;
        for (var k2 = 0; k2 < bits.length; k2++) {
          var vc = dv(bits[k2]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(vc[1] * cell * 0.5, vc[0] * cell * 0.5);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      /* 중앙 조인트 */
      ctx.shadowBlur = 0;
      ctx.fillStyle = isOn ? '#eaffff' : 'rgba(150,175,215,0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.085, 0, TAU);
      ctx.fill();
      ctx.restore();

      /* 회전 애니메이션 마무리 */
      if (tile.kind === 'pipe' && tile.anim > 0) {
        tile.anim = Math.min(1, tile.anim + 0.14);
      }

      /* 특수 노드 장식 */
      if (tile.kind === 'start') { drawStartCore(tile); }
      else if (tile.kind === 'exit') { drawExitGate(tile); }
      else if (tile.kind === 'bonus') { drawBonusNode(tile); }
    }

    function drawStartCore(tile) {
      var cx = cellX(tile.c), cy = cellY(tile.r);
      var cell = board.cell;
      var t = elapsed;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.shadowColor = C.gold;
      ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(20,14,2,0.95)';
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.26, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.26, t * 1.6, t * 1.6 + Math.PI * 1.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.26, t * 1.6 + Math.PI, t * 1.6 + Math.PI * 2.3);
      ctx.stroke();
      ctx.shadowBlur = 0;
      /* 번개 코어 (이모지 대신 벡터로 그려 어느 기기에서도 동일하게) */
      ctx.fillStyle = '#fff3c0';
      ctx.beginPath();
      ctx.moveTo(cell * 0.03, -cell * 0.17);
      ctx.lineTo(-cell * 0.10, cell * 0.02);
      ctx.lineTo(-cell * 0.015, cell * 0.02);
      ctx.lineTo(-cell * 0.045, cell * 0.17);
      ctx.lineTo(cell * 0.10, -cell * 0.03);
      ctx.lineTo(cell * 0.015, -cell * 0.03);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,212,92,0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    function drawExitGate(tile) {
      var cx = cellX(tile.c), cy = cellY(tile.r);
      var cell = board.cell;
      var on = !!powered[keyOf(tile.r, tile.c)];
      var t = elapsed;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4 + (on ? t * 0.8 : 0));
      ctx.shadowColor = on ? C.lime : 'rgba(141,255,192,0.5)';
      ctx.shadowBlur = on ? 20 : 8;
      ctx.strokeStyle = on ? C.lime : 'rgba(141,255,192,0.7)';
      ctx.lineWidth = on ? 3 : 2.2;
      var s = cell * (on ? 0.24 + Math.sin(t * 3) * 0.015 : 0.2);
      ctx.strokeRect(-s, -s, s * 2, s * 2);
      ctx.fillStyle = on ? 'rgba(141,255,192,0.22)' : 'rgba(141,255,192,0.06)';
      ctx.fillRect(-s, -s, s * 2, s * 2);
      ctx.restore();
    }

    function drawBonusNode(tile) {
      var cx = cellX(tile.c), cy = cellY(tile.r);
      var cell = board.cell;
      var on = !!powered[keyOf(tile.r, tile.c)];
      var t = elapsed;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = C.violet;
      ctx.shadowBlur = on ? 18 : 6;
      ctx.fillStyle = on ? 'rgba(169,139,255,0.9)' : 'rgba(169,139,255,0.35)';
      var s = cell * 0.15 + (on ? Math.sin(t * 4) * 1.2 : 0);
      ctx.fillRect(-s, -s, s * 2, s * 2);
      ctx.strokeStyle = on ? '#efe6ff' : 'rgba(210,196,255,0.7)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-s, -s, s * 2, s * 2);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = on ? 1 : 0.5;
      ctx.fillStyle = C.violet;
      ctx.font = '800 ' + Math.round(cell * 0.18) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('\uD83D\uDC8E', cx, cy - cell * 0.01);
      ctx.restore();
    }

    function drawConnections() {
      /* 인접한 두 타일이 서로를 향하면 연결 브리지 */
      for (var r = 0; r < board.rows; r++) {
        for (var c = 0; c < board.cols; c++) {
          var a = tiles[r][c];
          if (!a.mask) { continue; }
          for (var d = 0; d < 4; d++) {
            if (!(a.mask & (1 << d))) { continue; }
            var v = dv(d);
            var nr = r + v[0], nc = c + v[1];
            if (nr < 0 || nc < 0 || nr >= board.rows || nc >= board.cols) { continue; }
            var b = tiles[nr][nc];
            if (!b || !(b.mask & (1 << opp(d)))) { continue; }
            /* 중복 방지: 오른쪽/아래만 */
            if (d !== 1 && d !== 2) { continue; }
            var x1 = cellX(c), y1 = cellY(r);
            var x2 = cellX(nc), y2 = cellY(nr);
            var on = powered[keyOf(r, c)] && powered[keyOf(nr, nc)];
            ctx.save();
            ctx.strokeStyle = on ? 'rgba(180,250,255,0.95)' : 'rgba(120,150,200,0.28)';
            ctx.lineWidth = on ? board.cell * 0.09 : 2;
            if (on) { ctx.shadowColor = C.cyan; ctx.shadowBlur = 12; }
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.restore();
          }
        }
      }
    }

    var dotSprites = {};
    function dotSprite(name, inner, mid) {
      if (dotSprites[name]) { return dotSprites[name]; }
      var cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 64;
      var c2 = cv.getContext('2d');
      var g = c2.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, inner);
      g.addColorStop(0.36, mid);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c2.fillStyle = g;
      c2.beginPath();
      c2.arc(32, 32, 32, 0, TAU);
      c2.fill();
      dotSprites[name] = cv;
      return cv;
    }

    function drawFlow() {
      /* 전력이 흐르는 구간에 이동하는 에너지 점 */
      for (var r = 0; r < board.rows; r++) {
        for (var c = 0; c < board.cols; c++) {
          var a = tiles[r][c];
          if (!a.mask || !powered[keyOf(r, c)]) { continue; }
          for (var d = 0; d < 4; d++) {
            if (!(a.mask & (1 << d))) { continue; }
            var v = dv(d);
            var nr = r + v[0], nc = c + v[1];
            var b = tileAt(nr, nc);
            if (!b || !(b.mask & (1 << opp(d)))) { continue; }
            if (!powered[keyOf(nr, nc)]) { continue; }
            if (d !== 1 && d !== 2) { continue; }
            var da = dist[keyOf(r, c)] || 0;
            var db = dist[keyOf(nr, nc)] || 0;
            var t = (elapsed * 1.5 + Math.min(da, db) * 0.32) % 1;
            var x1 = cellX(c), y1 = cellY(r);
            var x2 = cellX(nc), y2 = cellY(nr);
            var px = lerp(x1, x2, t);
            var py = lerp(y1, y2, t);
            var spr = dotSprite('cyan', 'rgba(255,255,255,0.95)', 'rgba(120,240,255,0.7)');
            var ds = board.cell * 0.42;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(spr, px - ds / 2, py - ds / 2, ds, ds);
            ctx.restore();
          }
        }
      }

      /* 완료 연출: 코어에서 출구까지 밝은 펄스 */
      if (completing && completePath.length > 1) {
        var prog = clamp(completeT / FLOW_TIME, 0, 1);
        var total = completePath.length - 1;
        var pos = prog * total;
        var i0 = Math.floor(pos);
        var f = pos - i0;
        var a0 = completePath[Math.min(i0, total)];
        var a1 = completePath[Math.min(i0 + 1, total)];
        var px2 = lerp(cellX(a0[1]), cellX(a1[1]), f);
        var py2 = lerp(cellY(a0[0]), cellY(a1[0]), f);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var gspr = dotSprite('gold', 'rgba(255,255,255,1)', 'rgba(255,212,92,0.9)');
        var gs = board.cell * 0.86;
        ctx.drawImage(gspr, px2 - gs / 2, py2 - gs / 2, gs, gs);
        ctx.restore();
      }
    }

    function drawSparks() {
      for (var i = sparks.length - 1; i >= 0; i--) {
        var p = sparks[i];
        p.life -= 0.016;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        p.x += p.vx * 0.016;
        p.y += p.vy * 0.016;
        p.vx *= 0.97;
        p.vy *= 0.97;
        ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
        ctx.fillStyle = p.col;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      for (var j = rings.length - 1; j >= 0; j--) {
        var r = rings[j];
        r.t += 0.016;
        if (r.t >= r.max) { rings.splice(j, 1); continue; }
        var k = r.t / r.max;
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.strokeStyle = r.col;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r + k * 42, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (var m = texts.length - 1; m >= 0; m--) {
        var tx = texts[m];
        tx.t += 0.016;
        if (tx.t >= tx.max) { texts.splice(m, 1); continue; }
        ctx.globalAlpha = 1 - tx.t / tx.max;
        ctx.font = '800 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(3,7,16,0.82)';
        ctx.strokeText(tx.msg, tx.x, tx.y);
        ctx.fillStyle = tx.col;
        ctx.fillText(tx.msg, tx.x, tx.y);
      }
      ctx.globalAlpha = 1;
    }

    function drawHud() {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(159,233,255,0.8)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('STAGE ' + (stageIdx + 1) + ' / ' + STAGES.length + '   ·   ' + (stage.pipes || totalPipes) + ' PIPES', 20, 24);

      ctx.fillStyle = '#eef9ff';
      ctx.font = '800 22px ' + FONT;
      ctx.fillText(stage.name, 20, 48);

      ctx.fillStyle = 'rgba(159,233,255,0.7)';
      ctx.font = '600 11px ' + FONT;
      ctx.fillText('SCORE', 20, 74);
      ctx.fillStyle = feverClear ? C.gold : C.cyan2;
      ctx.font = '800 24px ' + FONT;
      ctx.fillText(String(score), 20, 96);

      /* MOVES / PAR */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(200,225,245,0.75)';
      ctx.font = '600 11px ' + FONT;
      ctx.fillText('TIME ' + stageTime.toFixed(1) + 's', VW - 20, 26);

      var overPar = moves > par;
      ctx.fillStyle = overPar ? C.red : C.cyan2;
      ctx.font = '800 22px ' + FONT;
      ctx.fillText('MOVES ' + moves + ' / PAR ' + par, VW - 20, 52);

      ctx.fillStyle = 'rgba(200,225,245,0.6)';
      ctx.font = '600 10px ' + FONT;
      ctx.fillText('보너스 ' + bonusCells.length + ' · 힌트 ' + hintsLeft, VW - 20, 76);

      /* 진행 스트립 */
      var okExit = !!powered[keyOf(exitCell[0], exitCell[1])];
      var okBonus = true;
      for (var i = 0; i < bonusCells.length; i++) {
        if (!powered[keyOf(bonusCells[i][0], bonusCells[i][1])]) { okBonus = false; }
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = okExit ? C.lime : 'rgba(141,255,192,0.5)';
      ctx.font = '700 11px ' + FONT;
      ctx.fillText(okExit ? '\u25C9 EXIT 연결' : '\u25CB EXIT 대기', 20, 120);
      if (bonusCells.length) {
        ctx.fillStyle = okBonus ? C.violet : 'rgba(169,139,255,0.55)';
        ctx.fillText(okBonus ? '\u25C9 BONUS 연결' : '\u25CB BONUS 대기', 150, 120);
      }
      ctx.fillStyle = 'rgba(159,233,255,' + (0.4 + Math.sin(elapsed * 3) * 0.15) + ')';
      ctx.textAlign = 'right';
      ctx.fillText('LIVE POWER ' + Object.keys(powered).length, VW - 20, 120);

      /* 힌트 텍스트 */
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(180,204,230,0.7)';
      ctx.font = '600 12px ' + FONT;
      var hintMsg = stage.hint || '파이프를 탭해 90° 회전';
      if (completing) { hintMsg = '전류가 흐르는 중…'; }
      else if (moves > par) { hintMsg = 'PAR 초과 — RESET으로 다시 도전!'; }
      ctx.fillText(hintMsg, VW / 2, board.y + board.h + 30);

      /* 버튼 */
      drawButton(BTN_HINT, 'HINT', 'H', hintsLeft > 0);
      drawButton(BTN_RESET, 'RESET', 'R', true);
      drawButton(BTN_SELECT, 'STAGES', '\u2630', true);

      /* FEVER 바 */
      var k = (parStreak % FEVER_STREAK) / FEVER_STREAK;
      ctx.fillStyle = 'rgba(77,232,255,0.1)';
      roundRect(ctx, FEVER_BAR.x, FEVER_BAR.y, FEVER_BAR.w, FEVER_BAR.h, 6);
      ctx.fill();
      if (feverClear) {
        ctx.fillStyle = C.gold;
        roundRect(ctx, FEVER_BAR.x, FEVER_BAR.y, FEVER_BAR.w, FEVER_BAR.h, 6);
        ctx.fill();
      } else {
        ctx.fillStyle = k > 0 ? C.gold : 'rgba(255,212,92,0.35)';
        roundRect(ctx, FEVER_BAR.x, FEVER_BAR.y, FEVER_BAR.w * k, FEVER_BAR.h, 6);
        ctx.fill();
      }
      ctx.fillStyle = feverClear ? '#1a1200' : 'rgba(255,232,170,0.8)';
      ctx.font = '700 9px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText(feverClear ? 'FEVER OVERCHARGE READY' : 'PAR 2연속 → FEVER OVERCHARGE ×2', VW / 2, FEVER_BAR.y + FEVER_BAR.h / 2 + 0.5);

      ctx.fillStyle = 'rgba(150,175,205,0.45)';
      ctx.font = '600 9px ' + FONT;
      ctx.fillText('TAP PIPE · ROTATE 90\u00B0', VW / 2, VH - 22);
    }

    function drawButton(b, label, sub, enabled) {
      ctx.save();
      ctx.fillStyle = enabled ? 'rgba(18,32,58,0.9)' : 'rgba(18,24,40,0.6)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      ctx.strokeStyle = enabled ? 'rgba(77,232,255,0.45)' : 'rgba(120,140,170,0.25)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      if (hintFlash > 0) { /* noop */ }
      ctx.fillStyle = enabled ? '#dff8ff' : 'rgba(180,200,220,0.45)';
      ctx.font = '800 15px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, b.x + b.w / 2, b.y + b.h / 2 - 6);
      ctx.font = '600 9px ' + FONT;
      ctx.fillStyle = enabled ? 'rgba(159,233,255,0.6)' : 'rgba(150,170,200,0.35)';
      ctx.fillText(sub, b.x + b.w / 2, b.y + b.h / 2 + 13);
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(k, 0, 0, k, 0, 0);
      if (!bgCache) { buildBg(); }
      ctx.drawImage(bgCache, 0, 0);

      /* 보드 프레임 */
      ctx.save();
      ctx.shadowColor = 'rgba(77,232,255,0.25)';
      ctx.shadowBlur = 24;
      ctx.fillStyle = 'rgba(8,14,28,0.9)';
      roundRect(ctx, board.x - 8, board.y - 8, board.w + 16, board.h + 16, 18);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = feverClear ? 'rgba(255,212,92,0.9)' : 'rgba(77,232,255,0.5)';
      ctx.lineWidth = feverClear ? 3 : 2;
      roundRect(ctx, board.x - 8, board.y - 8, board.w + 16, board.h + 16, 18);
      ctx.stroke();

      for (var r = 0; r < board.rows; r++) {
        for (var c = 0; c < board.cols; c++) {
          drawTileBase(tiles[r][c]);
        }
      }
      drawConnections();
      for (var r2 = 0; r2 < board.rows; r2++) {
        for (var c2 = 0; c2 < board.cols; c2++) {
          drawPipes(tiles[r2][c2]);
        }
      }
      drawFlow();
      drawSparks();
      drawHud();

      if (wrongFlash > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(wrongFlash, 0, 0.4);
        ctx.fillStyle = C.red;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      if (completing) {
        /* 전체 화면 알파 블렌딩은 큰 캔버스에서 프레임을 잡아먹어,
           테두리 글로우만으로 같은 연출을 낸다 */
        ctx.save();
        var a = 0.35 + Math.sin(elapsed * 8) * 0.18;
        ctx.globalAlpha = a;
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 5;
        ctx.strokeRect(3, 3, VW - 6, VH - 6);
        ctx.globalAlpha = a * 0.5;
        ctx.fillStyle = C.gold;
        ctx.fillRect(0, 0, VW, 5);
        ctx.fillRect(0, VH - 5, VW, 5);
        ctx.restore();
      }
    }

    /* ---------------- 5-14. 루프/리사이즈 ---------------- */
    var k = 1;

    function resize() {
      var rect = host.getBoundingClientRect();
      var w = Math.max(1, rect.width);
      var h = Math.max(1, rect.height);
      var dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      var scale = Math.min(w / VW, h / VH);
      canvas.style.width = Math.round(VW * scale) + 'px';
      canvas.style.height = Math.round(VH * scale) + 'px';
      canvas.width = Math.max(2, Math.round(VW * scale * dpr));
      canvas.height = Math.max(2, Math.round(VH * scale * dpr));
      k = scale * dpr;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.imageSmoothingEnabled = true;
      bgCache = null;
    }

    function step(dt) {
      if (!started || paused || cleared) { return; }
      elapsed += dt;
      fpsAcc += dt;
      fpsFrames++;
      if (fpsAcc >= 0.5) {
        fpsAvg = fpsFrames / fpsAcc;
        fpsAcc = 0;
        fpsFrames = 0;
      }
      hintFlash = Math.max(0, hintFlash - dt);
      wrongFlash = Math.max(0, wrongFlash - dt);
      if (!completing) {
        stageTime += dt;
      } else {
        completeT += dt;
        if (completeT >= FLOW_TIME) {
          finishClear();
        }
      }
      if (feverClear) {
        /* 클리어 카드가 떠 있는 동안 골든 보더 유지 */
        completePulse += dt;
      }
    }

    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) { dt = 0.06; }
      if (dt < 0) { dt = 0; }
      step(dt);
      draw();
    }

    /* ---------------- 5-15. 스테이지 선택 ---------------- */
    function buildSelect() {
      selGrid.textContent = '';
      for (var i = 0; i < STAGES.length; i++) {
        (function (idx) {
          var b = el('button', 'nmp-sbtn' + (idx === stageIdx ? ' now' : '') +
            (clearedFlags[idx] ? ' done' : ''));
          b.type = 'button';
          b.appendChild(el('span', '', String(idx + 1) + '. ' + STAGES[idx].name));
          b.appendChild(el('small', '', 'PAR ' + STAGES[idx].par + (clearedFlags[idx] ? ' · CLEAR' : '')));
          b.addEventListener('click', function () {
            loadStage(idx);
            startRun();
          });
          selGrid.appendChild(b);
        })(i);
      }
    }

    function openSelect() {
      buildSelect();
      selVeil.hidden = false;
    }

    /* ---------------- 5-16. 정리/공개 ---------------- */
    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof A.setPauseHandler === 'function') {
        try { A.setPauseHandler(null); } catch (e) { }
      }
      try { styleEl.parentNode && styleEl.parentNode.removeChild(styleEl); } catch (e) { }
      try { host.parentNode && host.parentNode.removeChild(host); } catch (e) { }
      tiles = [];
      sparks = [];
      rings = [];
      texts = [];
      bgCache = null;
    }

    /* ---------------- 5-17. 이벤트 연결 ---------------- */
    startBtn.addEventListener('click', function () { startRun(); });
    selBtn.addEventListener('click', function () { openSelect(); });
    selClose.addEventListener('click', function () { selVeil.hidden = true; });
    resumeBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      setPaused(false);
    });
    pauseRestartBtn.addEventListener('click', function () {
      if (typeof A.setPauseHandler === 'function') { A.setPauseHandler(false); }
      setPaused(false);
      loadStage(stageIdx);
      startRun();
    });
    pauseQuitBtn.addEventListener('click', function () {
      if (typeof A.back === 'function') { A.back(); }
      else if (typeof A.exit === 'function') { A.exit(); }
    });
    nextBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      if (stageIdx + 1 >= STAGES.length) {
        resetRun();
      } else {
        loadStage(stageIdx + 1);
        started = true;
        lastTs = 0;
      }
    });
    retryBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      loadStage(stageIdx);
      started = true;
      lastTs = 0;
    });
    clearSelBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      openSelect();
    });

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    resize();
    loadStage(0);
    startVeil.hidden = false;
    clearVeil.hidden = true;
    pauseVeil.hidden = true;
    selVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 5-18. QA 훅 ---------------- */
    var inst = {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: function () { loadStage(stageIdx); },
      resize: resize,
      __qa: function () {
        return {
          started: started,
          paused: paused,
          cleared: cleared,
          completing: completing,
          stage: stageIdx + 1,
          moves: moves,
          par: par,
          score: score,
          best: (typeof A.getBest === 'function' ? A.getBest() : 0),
          powered: Object.keys(powered).length,
          exitOn: !!powered[keyOf(exitCell[0], exitCell[1])],
          bonusOn: bonusCells.filter(function (b) { return !!powered[keyOf(b[0], b[1])]; }).length,
          bonus: bonusCells.length,
          parStreak: parStreak,
          fever: feverClear,
          fps: Math.round(fpsAvg),
          board: { x: board.x, y: board.y, cols: board.cols, rows: board.rows, cell: board.cell }
        };
      },
      __qaRotate: function (r, c) {
        var t = tileAt(r, c);
        if (!t) { return false; }
        return rotateTile(t);
      },
      __qaSolve: function () {
        var taps = 0;
        for (var r = 0; r < board.rows; r++) {
          for (var c = 0; c < board.cols; c++) {
            var t = tiles[r][c];
            if (t.kind === 'pipe') {
              taps += (4 - t.rot) % 4;
              t.rot = 0;
              t.mask = t.mSol;
              t.anim = 1;
            }
          }
        }
        moves += taps;
        var ok = computeFlow();
        if (ok && !completing && !cleared) { solvedNow = true; beginComplete(); }
        return ok;
      },
      __qaFinish: function () {
        if (!cleared) { finishClear(); }
      },
      __qaStage: function (i) { loadStage(i); started = true; startVeil.hidden = true; clearVeil.hidden = true; },
      __qaTile: function (r, c) {
        var t = tileAt(r, c);
        if (!t) { return null; }
        return { rot: t.rot, mask: t.mask, sol: t.mSol, kind: t.kind };
      },
      __qaHit: function (p) { return pickTile(p); }
    };
    try { host.__inst = inst; } catch (e) { }
    return inst;
  }

  /* ==========================================================================
   * 6. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'magic-pipes',
    name: '네온 매직 파이프: 에너지 도관',
    icon: '\uD83D\uDD27',
    genre: '퍼즐',
    desc: '코어에서 출구까지 회전 파이프로 전력을 잇는 네온 도관 퍼즐. 직선·ㄱ자·T자·십자 파이프를 탭해 90° 회전, 15개 BFS 검증 스테이지, 💎 보너스 노드, 실시간 전류 애니메이션, PAR 이내 2연속 FEVER OVERCHARGE(×2·골든 보더).',
    accents: ['#4de8ff', '#a98bff'],
    keywords: '파이프 퍼즐 도관 전력 연결 회전 매직 파이프 에너지 네온 pipe puzzle rotate connect conduit',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
