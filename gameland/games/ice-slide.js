/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON ICE SLIDE — CORE ESCAPE  (id: ice-slide)
 * ----------------------------------------------------------------------------
 *  v4.5 신작 1호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  구성        : 얼음 격자 위에서 네온 코어 큐브를 상하좌우로 밀면 벽/장애물에
 *                부딪힐 때까지 끝까지 미끄러지는 아이스 슬라이드 퍼즐.
 *
 *  타일
 *    #  벽(네온 블록)         .  얼음 바닥
 *    S  시작                  G  목표 게이트
 *    K  열쇠 → 잠긴 문 D 해제  C  금 간 얼음(지나가면 깨져 구멍)
 *    P  텔레포트 포탈(2칸 1쌍, 여러 쌍 가능)
 *
 *  26개 스테이지 전부 BFS 솔버로 "실제 클리어 가능 + 최단 PAR" 을 검증한 데이터.
 *  (data 아래 rows / par / sol 은 검증 스크립트 산출물 그대로)
 *
 *  연출
 *    · 미끄러질 때 네온 트레일 잔상 + 도착 충돌 스파크 + 화면 흔들림
 *    · 금 간 얼음이 깨질 때 파편 파티클 + WebAudio 크리스탈 노이즈
 *    · 포탈 워프 링, 열쇠 차임, 문 개방 스윕, 클리어 아르페지오, FEVER 코드
 *    · PAR 이내 2연속 클리어 → FEVER CLEAR (점수 ×2 + 골든 네온 보더)
 *
 *  시스템
 *    · UNDO 무제한(직전 수 되돌리기) · RESET · 스테이지 선택/스킵
 *    · 스와이프 / 방향키 / 화면 D-PAD 동시 지원, 입력창 포커스 시 키 무시
 *    · 한 판 코인 최대 40 (포털 상한과 동일)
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

  var HUD_H = 96;
  var BOARD_AREA = { x: 16, y: 104, w: 448, h: 536 };

  var BTN_STAGE = { x: 14, y: 650, w: 128, h: 48 };
  var BTN_UNDO = { x: 150, y: 650, w: 154, h: 48 };
  var BTN_RESET = { x: 312, y: 650, w: 154, h: 48 };

  var PAD_UP = { x: 200, y: 706, w: 80, h: 42 };
  var PAD_LEFT = { x: 130, y: 752, w: 80, h: 46 };
  var PAD_RIGHT = { x: 270, y: 752, w: 80, h: 46 };
  var PAD_DOWN = { x: 200, y: 800, w: 80, h: 44 };

  var CELL_DUR = 0.062;      /* 한 칸 미끄러지는 시간 */
  var SWIPE_MIN = 26;        /* 스와이프 인식 거리 */
  var MAX_UNDO = 240;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#9ef7ff',
    pink: '#ff5ad8',
    violet: '#a98bff',
    gold: '#ffd35c',
    lime: '#8dffc0',
    red: '#ff5a7a',
    ice: '#11304d',
    ice2: '#0a1d31',
    ink: '#040a14',
    white: '#eaf8ff'
  };

  /* ==========================================================================
   * 1. 스테이지 데이터 (BFS 검증 완료: solvable + PAR)
   * ========================================================================== */
  var STAGES = [
    {
      name: '첫 활강', tip: '벽에 닿을 때까지 미끄러진다',
      par: 1, sol: 'R',
      rows: [
        '########',
        '#......#',
        '#......#',
        '#S....G#',
        '#......#',
        '#......#',
        '#......#',
        '########'
      ]
    },
    {
      name: '네온 코너', tip: '한 번 꺾어 게이트로',
      par: 3, sol: 'URD',
      rows: [
        '#########',
        '#.......#',
        '#.#####.#',
        '#.#...#.#',
        '#S#...#G#',
        '#.#...#.#',
        '#.#####.#',
        '#.......#',
        '#########'
      ]
    },
    {
      name: 'S자 회랑', tip: '두 번 꺾어 탈출',
      par: 5, sol: 'DLURD',
      rows: [
        '########',
        '#......#',
        '#.####.#',
        '#.#..#.#',
        '#.#S.#.#',
        '#....#G#',
        '#.####.#',
        '#......#',
        '########'
      ]
    },
    {
      name: '금 간 다리', tip: '지나간 금 간 얼음은 깨진다',
      par: 4, sol: 'RDRU',
      rows: [
        '#########',
        '#.......#',
        '#.#####.#',
        '#.#S..#.#',
        '#.#C#.#.#',
        '#...#.#G#',
        '#.###.#.#',
        '#..C....#',
        '#########'
      ]
    },
    {
      name: '균열 미로', tip: '깨진 얼음을 피해 돌아가라',
      par: 6, sol: 'DLDLDL',
      rows: [
        '#########',
        '#.#....S#',
        '#.#.###.#',
        '#...#CC.#',
        '#####.###',
        '#.#..C..#',
        '#.#.###.#',
        '#G......#',
        '#########'
      ]
    },
    {
      name: '열쇠의 방', tip: '열쇠를 먹어 잠긴 문을 연다',
      par: 4, sol: 'UDLU',
      rows: [
        '#########',
        '#G#.....#',
        '#.###.#.#',
        '#...#.#K#',
        '#.#.###.#',
        '#.#...#S#',
        '#.###.#.#',
        '#......D#',
        '#########'
      ]
    },
    {
      name: '잠긴 회랑', tip: '열쇠 → 문 순서를 지켜라',
      par: 7, sol: 'DURDLDR',
      rows: [
        '#########',
        '#.#S..D.#',
        '#.#.###.#',
        '#..K#.#.#',
        '#####.#.#',
        '#.......#',
        '#.#.#####',
        '#.....G.#',
        '#########'
      ]
    },
    {
      name: '포탈 점프', tip: '포탈로 벽을 건너뛴다',
      par: 5, sol: 'URULU',
      rows: [
        '#########',
        '#.P.#..G#',
        '###.###P#',
        '#...#...#',
        '#.###.###',
        '#S..#...#',
        '###.###.#',
        '#.......#',
        '#########'
      ]
    },
    {
      name: '쌍둥이 포탈', tip: '포탈 두 쌍을 이어라',
      par: 6, sol: 'RDRDLD',
      rows: [
        '#########',
        '#...S.#.#',
        '#####.#.#',
        '#...#...#',
        '#P#####.#',
        '#...#...#',
        '#.#.#.###',
        '#G#..P..#',
        '#########'
      ]
    },
    {
      name: '포탈 미로', tip: '포탈로 지름길을 찾아라',
      par: 7, sol: 'RDRULDR',
      rows: [
        '#########',
        '#S..#...#',
        '###.#.#.#',
        '#..P#.#.#',
        '#.###.#.#',
        '#...#.G.#',
        '###P###.#',
        '#.......#',
        '#########'
      ]
    },
    {
      name: '균열과 열쇠', tip: '깨진 얼음 + 잠긴 문',
      par: 8, sol: 'LRDLDLDR',
      rows: [
        '#########',
        '#KSC...D#',
        '#####.#.#',
        '#...#...#',
        '#.###.###',
        '#.....#.#',
        '#.#####.#',
        '#C....G.#',
        '#########'
      ]
    },
    {
      name: '균열 포탈', tip: '깨진 얼음 + 포탈',
      par: 8, sol: 'RULDURUL',
      rows: [
        '#########',
        '#.G.#.CC#',
        '###.#.#.#',
        '#...#P#.#',
        '#.###.#.#',
        '#.#...#.#',
        '#.#.###.#',
        '#PC.#S.C#',
        '#########'
      ]
    },
    {
      name: '열쇠 포탈 미로', tip: '열쇠와 포탈을 함께',
      par: 9, sol: 'RULUDRDLU',
      rows: [
        '#########',
        '#G#.....#',
        '#.#.#K###',
        '#.#.P...#',
        '#.###.#.#',
        '#...#P#.#',
        '#.#.###.#',
        '#...D.S.#',
        '#########'
      ]
    },
    {
      name: '얼음 성채', tip: '긴 우회로를 견뎌라',
      par: 9, sol: 'LURUDLDRU',
      rows: [
        '#########',
        '#.....#.#',
        '#####K#G#',
        '#.....#.#',
        '#.###.#.#',
        '#.....#.#',
        '#.#####.#',
        '#..S...D#',
        '#########'
      ]
    },
    {
      name: '코어 탈출', tip: '최종 관문',
      par: 11, sol: 'URUDLDRURUL',
      rows: [
        '#########',
        '#K#..G..#',
        '#.#####C#',
        '#P..#.CC#',
        '###P#.#.#',
        '#...#.#.#',
        '#S###.#.#',
        '#C.D..#.#',
        '#########'
      ]
    },
    {
      name: '얼음 미로', tip: '벽을 세 번 이상 꺾어 탈출',
      par: 9, sol: 'ULDRDRDLU',
      rows: [
        '#########',
        '##......#',
        '#.....#S#',
        '####...##',
        '#G####..#',
        '#....#..#',
        '#......##',
        '#########'
      ]
    },
    {
      name: '프리즘 회랑', tip: '긴 활강 뒤 코너',
      par: 11, sol: 'DLDLURURDLU',
      rows: [
        '##########',
        '#...S#.G##',
        '##.......#',
        '##..#.#.##',
        '##.......#',
        '#....##..#',
        '#..#..#..#',
        '##########'
      ]
    },
    {
      name: '네온 나선', tip: '바깥을 돌아 안쪽으로',
      par: 11, sol: 'ULULULDRDRU',
      rows: [
        '##########',
        '#....#...#',
        '#..#..#..#',
        '##.#..#..#',
        '#..##..#.#',
        '#..G..#..#',
        '##..#....#',
        '##..##S..#',
        '##########'
      ]
    },
    {
      name: '블리자드 런', tip: '멈추지 말고 각을 재라',
      par: 12, sol: 'URDRDRDRDLUL',
      rows: [
        '###########',
        '#...#.....#',
        '#.#....#..#',
        '#....##...#',
        '#..#..#..##',
        '#.G.#..#..#',
        '#....#..###',
        '#S#......##',
        '###########'
      ]
    },
    {
      name: '코어 방벽', tip: '벽 사이 틈을 찾아라',
      par: 12, sol: 'RURULDRDRULU',
      rows: [
        '###########',
        '##........#',
        '##...#.G###',
        '##...##...#',
        '#.#......##',
        '#.#.#.##..#',
        '#...#.....#',
        '#S.#.#..###',
        '###########'
      ]
    },
    {
      name: '글레이셔 퍼즐', tip: '꺾임이 많을수록 빠르다',
      par: 13, sol: 'DRULURURDLULD',
      rows: [
        '############',
        '####.#...###',
        '#.....#....#',
        '#.....#G#.##',
        '#..###.....#',
        '##.....##..#',
        '##S##...#..#',
        '#.......#..#',
        '############'
      ]
    },
    {
      name: '제로 포인트', tip: '한 번의 활강이 전부',
      par: 14, sol: 'DRULULURURDLUL',
      rows: [
        '##########',
        '#..G..#S.#',
        '###.....##',
        '#........#',
        '##....#..#',
        '#..##....#',
        '#.......##',
        '##.#.....#',
        '#........#',
        '##########'
      ]
    },
    {
      name: '아이스 애로우', tip: '정확히 세 번 꺾어라',
      par: 15, sol: 'RULURDLURDRDLUL',
      rows: [
        '###########',
        '#...#.#...#',
        '#.G.......#',
        '#.........#',
        '#........##',
        '#.....#...#',
        '#.#..#.##.#',
        '#.....##S.#',
        '#..#....#.#',
        '###########'
      ]
    },
    {
      name: '극지 코어', tip: '최종 시험',
      par: 16, sol: 'DLURURDRDRULURUR',
      rows: [
        '#############',
        '####....#.G##',
        '##...#....#.#',
        '##...#......#',
        '#....#.....##',
        '##..#.#....##',
        '##...#.#...##',
        '#..#.S.#....#',
        '##....#.....#',
        '#############'
      ]
    },
    {
      name: '네온 빙벽', tip: '빙벽 사이를 통과',
      par: 17, sol: 'RURULDLDRDRDLULDL',
      rows: [
        '############',
        '#.#........#',
        '#...####...#',
        '#...#..#...#',
        '#..###..#..#',
        '#...#......#',
        '##.......#.#',
        '#.##G....#.#',
        '#.S...#...##',
        '############'
      ]
    },
    {
      name: '설원의 심장', tip: '후반부 최장 경로',
      par: 18, sol: 'RDLULULURULDRURDRD',
      rows: [
        '############',
        '#.#...#...##',
        '#.......#..#',
        '#..#.##..#.#',
        '#....#.##..#',
        '###....##.G#',
        '#..##....#.#',
        '#S........##',
        '##..#..#...#',
        '############'
      ]
    }
  ];

  /* ==========================================================================
   * 2. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function irand(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function easeOut(t) { return 1 - (1 - t) * (1 - t); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function num(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function hex2rgb(h) {
    var s = String(h).replace('#', '');
    if (s.length === 3) { s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2]; }
    var n = parseInt(s, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function rgba(hex, a) {
    var c = hex2rgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
  }

  function mix(h1, h2, t) {
    var a = hex2rgb(h1), b = hex2rgb(h2);
    return 'rgb(' + Math.round(lerp(a.r, b.r, t)) + ',' +
      Math.round(lerp(a.g, b.g, t)) + ',' + Math.round(lerp(a.b, b.b, t)) + ')';
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /* ==========================================================================
   * 3. WebAudio — 맑은 크리스탈 신스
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
          master.gain.value = 0.42;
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
      var len = Math.floor(c.sampleRate * 0.9);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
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
        o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.14), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.03);
    }

    function hiss(dur, vol, freq, q, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBuf(c);
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq || 2600, t0);
      bp.frequency.exponentialRampToValueAtTime(Math.max(200, (freq || 2600) * 0.4), t0 + dur);
      bp.Q.value = q || 1.2;
      var g = c.createGain();
      g.gain.setValueAtTime(vol || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }

    return {
      unlock: function () { ac(); },
      slide: function (len) {
        hiss(0.16 + len * 0.08, 0.06 + len * 0.03, 3200, 1.6);
        tone(520 + len * 40, 0.14, 'triangle', 0.05, 900 + len * 60);
      },
      bump: function () {
        tone(150, 0.16, 'sine', 0.16, 70);
        hiss(0.08, 0.08, 1400, 2.0);
      },
      crack: function () {
        hiss(0.22, 0.16, 3600, 1.1);
        tone(1180, 0.1, 'square', 0.045, 620);
        tone(1760, 0.08, 'sine', 0.04, 2400, 0.02);
      },
      key: function () {
        tone(880, 0.14, 'sine', 0.14);
        tone(1320, 0.18, 'sine', 0.12, null, 0.07);
        tone(1760, 0.22, 'triangle', 0.08, null, 0.14);
      },
      door: function () {
        tone(220, 0.42, 'sawtooth', 0.07, 440);
        hiss(0.3, 0.07, 900, 1.4);
      },
      portal: function () {
        tone(320, 0.3, 'sine', 0.1, 1500);
        tone(640, 0.26, 'triangle', 0.07, 2400, 0.03);
        hiss(0.2, 0.05, 4200, 2.4);
      },
      undo: function () {
        tone(760, 0.1, 'triangle', 0.09, 480);
      },
      clear: function () {
        var seq = [523.25, 659.25, 783.99, 1046.5];
        for (var i = 0; i < seq.length; i++) {
          tone(seq[i], 0.28, 'triangle', 0.11, null, i * 0.085);
          tone(seq[i] * 2, 0.18, 'sine', 0.04, null, i * 0.085 + 0.01);
        }
      },
      fever: function () {
        var seq = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        for (var i = 0; i < seq.length; i++) {
          tone(seq[i], 0.5, 'sawtooth', 0.06, null, i * 0.06);
          tone(seq[i] * 1.5, 0.4, 'triangle', 0.05, null, i * 0.06 + 0.02);
        }
        hiss(0.6, 0.08, 5200, 1.1);
      },
      stage: function () {
        tone(392, 0.16, 'sine', 0.08, 523);
      },
      over: function () {
        tone(330, 0.3, 'triangle', 0.1, 180);
        tone(220, 0.5, 'sine', 0.09, 110, 0.12);
      }
    };
  }

  /* ==========================================================================
   * 4. 타일 스프라이트 (오프스크린 캐시 — 60fps)
   * ========================================================================== */
  var SPRITE_SCALE = 2;
  var spriteCache = {};

  function makeSprite(w, h) {
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * SPRITE_SCALE));
    cv.height = Math.max(1, Math.round(h * SPRITE_SCALE));
    var c2 = cv.getContext('2d');
    c2.scale(SPRITE_SCALE, SPRITE_SCALE);
    return { cv: cv, c: c2 };
  }

  function frostDots(c2, x, y, w, h, seed) {
    var n = 7;
    for (var i = 0; i < n; i++) {
      var a = Math.sin((seed + i * 37) * 12.9898) * 43758.5453;
      var b = Math.sin((seed + i * 71) * 78.233) * 12345.6789;
      var fx = x + 4 + ((a - Math.floor(a)) * (w - 8));
      var fy = y + 4 + ((b - Math.floor(b)) * (h - 8));
      var r = 0.8 + ((a * b) - Math.floor(a * b)) * 1.6;
      c2.fillStyle = 'rgba(190,244,255,' + (0.06 + (i % 3) * 0.03) + ')';
      c2.beginPath();
      c2.arc(fx, fy, r, 0, TAU);
      c2.fill();
    }
  }

  function paintFloor(c2, w, h, seed) {
    var g = c2.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#1d4a70');
    g.addColorStop(0.55, '#123253');
    g.addColorStop(1, '#0a1d31');
    c2.fillStyle = g;
    roundRect(c2, 1, 1, w - 2, h - 2, Math.max(4, w * 0.14));
    c2.fill();
    /* 위쪽 하이라이트 */
    c2.strokeStyle = 'rgba(150,232,255,0.20)';
    c2.lineWidth = 1;
    roundRect(c2, 1.5, 1.5, w - 3, h - 3, Math.max(4, w * 0.14));
    c2.stroke();
    c2.fillStyle = 'rgba(190,246,255,0.05)';
    roundRect(c2, 3, 3, w - 6, h * 0.34, Math.max(3, w * 0.11));
    c2.fill();
    frostDots(c2, 0, 0, w, h, seed || 1);
  }

  function tileSprite(kind, size, variant) {
    var key = kind + '|' + size + '|' + (variant || 0);
    if (spriteCache[key]) { return spriteCache[key]; }
    var s = makeSprite(size, size);
    var c2 = s.c;
    var w = size, h = size;
    if (kind === 'floor') {
      paintFloor(c2, w, h, 1 + (variant || 0) * 3);
    } else if (kind === 'crack') {
      paintFloor(c2, w, h, 7);
      c2.strokeStyle = 'rgba(205,248,255,0.55)';
      c2.lineWidth = Math.max(1, size * 0.035);
      c2.beginPath();
      c2.moveTo(w * 0.5, h * 0.1);
      c2.lineTo(w * 0.44, h * 0.38);
      c2.lineTo(w * 0.58, h * 0.55);
      c2.lineTo(w * 0.47, h * 0.9);
      c2.stroke();
      c2.beginPath();
      c2.moveTo(w * 0.44, h * 0.38);
      c2.lineTo(w * 0.16, h * 0.48);
      c2.moveTo(w * 0.58, h * 0.55);
      c2.lineTo(w * 0.86, h * 0.44);
      c2.moveTo(w * 0.52, h * 0.7);
      c2.lineTo(w * 0.78, h * 0.8);
      c2.stroke();
      c2.strokeStyle = 'rgba(120,220,255,0.28)';
      c2.lineWidth = 1;
      c2.strokeRect(2.5, 2.5, w - 5, h - 5);
    } else if (kind === 'wall') {
      var g = c2.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#101d31');
      g.addColorStop(0.5, '#070d18');
      g.addColorStop(1, '#03060c');
      c2.fillStyle = g;
      roundRect(c2, 1, 1, w - 2, h - 2, Math.max(4, w * 0.16));
      c2.fill();
      c2.fillStyle = 'rgba(120,200,255,0.10)';
      roundRect(c2, 2, 2, w - 4, h * 0.28, Math.max(3, w * 0.12));
      c2.fill();
      c2.strokeStyle = 'rgba(80,200,255,0.55)';
      c2.lineWidth = 1;
      roundRect(c2, 1.5, 1.5, w - 3, h - 3, Math.max(4, w * 0.16));
      c2.stroke();
      c2.fillStyle = 'rgba(90,210,255,0.18)';
      c2.fillRect(w * 0.3, h * 0.62, w * 0.4, Math.max(1, h * 0.05));
    } else if (kind === 'key') {
      paintFloor(c2, w, h, 11);
    } else if (kind === 'door') {
      paintFloor(c2, w, h, 13);
      c2.fillStyle = 'rgba(255,90,216,0.18)';
      roundRect(c2, w * 0.16, h * 0.1, w * 0.68, h * 0.8, Math.max(3, w * 0.1));
      c2.fill();
      c2.strokeStyle = 'rgba(255,120,225,0.85)';
      c2.lineWidth = Math.max(1.4, w * 0.05);
      for (var i = 0; i < 3; i++) {
        var yy = h * (0.26 + i * 0.24);
        c2.beginPath();
        c2.moveTo(w * 0.24, yy);
        c2.lineTo(w * 0.76, yy);
        c2.stroke();
      }
      c2.beginPath();
      c2.arc(w * 0.5, h * 0.5, w * 0.1, 0, TAU);
      c2.fillStyle = 'rgba(255,190,240,0.9)';
      c2.fill();
    } else if (kind === 'goal') {
      paintFloor(c2, w, h, 17);
    } else if (kind === 'portal') {
      paintFloor(c2, w, h, 23);
    } else {
      paintFloor(c2, w, h, 1);
    }
    spriteCache[key] = s.cv;
    return s.cv;
  }

  /* ==========================================================================
   * 5. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 5-1. CSS ---------------- */
    var CSS = [
      '.ics-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#040a14;font-family:', FONT, ';}',
      '.ics-host [hidden]{display:none !important;}',
      '.ics-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.ics-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;',
      'padding:16px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(77,232,255,0.15),',
      'rgba(4,10,20,0.9) 55%,rgba(4,10,20,0.97));}',
      '.ics-card{width:min(432px,100%);max-height:95%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;',
      'border-radius:22px;text-align:center;color:#e9f8ff;background:linear-gradient(165deg,rgba(13,36,58,0.97),rgba(6,10,22,0.98));',
      'border:1.5px solid rgba(77,232,255,0.5);box-shadow:0 0 34px rgba(77,232,255,0.2),0 0 64px rgba(255,90,216,0.12);}',
      '.ics-ico{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(77,232,255,0.7));}',
      '.ics-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff,#ff5ad8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.ics-sub{margin-top:5px;font-size:10.5px;letter-spacing:2.2px;color:#9fe9ff;opacity:0.85;}',
      '.ics-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c9dcee;}',
      '.ics-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;font-size:12.5px;line-height:1.72;color:#a9c6dc;}',
      '.ics-rules li{display:flex;gap:8px;margin-bottom:3px;}',
      '.ics-rules b{color:#4de8ff;font-weight:700;flex:0 0 auto;}',
      '.ics-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:14px 18px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff 55%,#ff5ad8);box-shadow:0 6px 24px rgba(77,232,255,0.3);}',
      '.ics-btn:active{transform:scale(0.965);}',
      '.ics-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;border:1px solid rgba(77,232,255,0.45);',
      'background:rgba(77,232,255,0.08);color:#cdefff;font-size:14px;font-weight:700;cursor:pointer;}',
      '.ics-btn2:active{transform:scale(0.97);}',
      '.ics-note{margin-top:10px;font-size:11px;line-height:1.6;color:#7f9cb5;}',
      '.ics-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
      '.ics-stat{padding:10px 8px;border-radius:12px;background:rgba(77,232,255,0.07);border:1px solid rgba(77,232,255,0.18);}',
      '.ics-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#9fd8e8;}',
      '.ics-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;color:#eaf8ff;font-variant-numeric:tabular-nums;}',
      '.ics-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;color:#ffe08a;}',
      '.ics-over-title.fever{background:linear-gradient(90deg,#ffd35c,#fff3b0,#ffd35c);-webkit-background-clip:text;',
      'background-clip:text;color:transparent;text-shadow:0 0 22px rgba(255,211,92,0.4);}',
      '.ics-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px;}',
      '.ics-sbtn{padding:11px 4px;border-radius:12px;border:1px solid rgba(77,232,255,0.3);background:rgba(77,232,255,0.07);',
      'color:#d9f4ff;font-size:13px;font-weight:700;cursor:pointer;}',
      '.ics-sbtn small{display:block;margin-top:2px;font-size:9.5px;color:#8fb6c9;font-weight:600;}',
      '.ics-sbtn.now{border-color:#ffd35c;box-shadow:0 0 12px rgba(255,211,92,0.35);}',
      '.ics-sbtn.done small{color:#8dffc0;}',
      '.ics-pause-ico{font-size:40px;}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-ics-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'ics-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'ics-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 5-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'ics-veil');
    var startCard = el('div', 'ics-card');
    startCard.appendChild(el('div', 'ics-ico', '\uD83E\uDDCA'));
    startCard.appendChild(el('div', 'ics-title', '네온 아이스 슬라이드'));
    startCard.appendChild(el('div', 'ics-sub', 'CORE ESCAPE · 15 STAGES'));
    startCard.appendChild(el('div', 'ics-desc',
      '네온 코어 큐브를 밀면 벽에 부딪힐 때까지 얼음 위를 미끄러집니다. ' +
      '한 번의 방향으로 최대한 멀리 — 길을 미리 그려 탈출하세요.'));
    var rules = el('ul', 'ics-rules');
    var ruleData = [
      ['슬라이드', '벽·장애물에 닿을 때까지 직진'],
      ['열쇠', 'K 를 먹으면 잠긴 문 D 가 열린다'],
      ['금 간 얼음', 'C 는 지나가면 깨져 구멍이 된다'],
      ['포탈', 'P 는 같은 색 포탈로 워프'],
      ['FEVER', 'PAR 이내 2연속 클리어 → ×2 골든 보더']
    ];
    for (var i = 0; i < ruleData.length; i++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[i][0]));
      li.appendChild(el('span', '', ruleData[i][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'ics-btn', '\u25B6 코어 탈출 시작');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    var selBtn = el('button', 'ics-btn2', '\uD83D\uDDC2 스테이지 선택');
    selBtn.type = 'button';
    startCard.appendChild(selBtn);
    startCard.appendChild(el('div', 'ics-note',
      '26 스테이지 · BFS 검증 완료 · 무제한 UNDO · 한 판 최대 ' + MAX_COINS + '코인'));

    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 5-3. 클리어 화면 ---------------- */
    var clearVeil = el('div', 'ics-veil');
    clearVeil.hidden = true;
    var clearCard = el('div', 'ics-card');
    var clearIcon = el('div', 'ics-ico', '\u2744\uFE0F');
    var clearTitle = el('div', 'ics-over-title', 'STAGE CLEAR');
    clearCard.appendChild(clearIcon);
    clearCard.appendChild(clearTitle);
    clearCard.appendChild(el('div', 'ics-sub', 'NEON ICE SLIDE'));
    var clearStats = el('div', 'ics-stats');
    var statRefs = {};
    var statDefs = [['MOVES', 'moves'], ['PAR', 'par'], ['SCORE', 'score'], ['GAIN', 'gain']];
    for (var si = 0; si < statDefs.length; si++) {
      var st = el('div', 'ics-stat');
      st.appendChild(el('span', '', statDefs[si][0]));
      var sv = el('strong', '', '0');
      st.appendChild(sv);
      clearStats.appendChild(st);
      statRefs[statDefs[si][1]] = sv;
    }
    clearCard.appendChild(clearStats);
    var nextBtn = el('button', 'ics-btn', '다음 스테이지 \u25B6');
    nextBtn.type = 'button';
    clearCard.appendChild(nextBtn);
    var retryBtn = el('button', 'ics-btn2', '\u21BA 이 스테이지 다시');
    retryBtn.type = 'button';
    clearCard.appendChild(retryBtn);
    var clearSelBtn = el('button', 'ics-btn2', '\uD83D\uDDC2 스테이지 선택');
    clearSelBtn.type = 'button';
    clearCard.appendChild(clearSelBtn);
    clearCard.appendChild(el('div', 'ics-note', 'PAR 이내 2연속 클리어 → FEVER CLEAR ×2'));
    clearVeil.appendChild(clearCard);
    host.appendChild(clearVeil);

    /* ---------------- 5-4. 스테이지 선택 ---------------- */
    var selVeil = el('div', 'ics-veil');
    selVeil.hidden = true;
    var selCard = el('div', 'ics-card');
    selCard.appendChild(el('div', 'ics-title', '스테이지 선택'));
    selCard.appendChild(el('div', 'ics-sub', 'SELECT STAGE · 15'));
    var selGrid = el('div', 'ics-grid');
    selCard.appendChild(selGrid);
    var selClose = el('button', 'ics-btn2', '닫기');
    selClose.type = 'button';
    selCard.appendChild(selClose);
    selVeil.appendChild(selCard);
    host.appendChild(selVeil);

    /* ---------------- 5-5. 일시정지 ---------------- */
    var pauseVeil = el('div', 'ics-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'ics-card');
    pauseCard.appendChild(el('div', 'ics-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'ics-title', '일시정지'));
    pauseCard.appendChild(el('div', 'ics-sub', 'PAUSED'));
    var resumeBtn = el('button', 'ics-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseBack = el('button', 'ics-btn2', '\u2190 포털로');
    pauseBack.type = 'button';
    pauseCard.appendChild(pauseBack);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 5-6. 상태 ---------------- */
    var stageIndex = 0;
    var grid = [];
    var rows = 0;
    var cols = 0;
    var cs = 48;
    var bx = 16;
    var by = 110;
    var pr = 0;
    var pc = 0;
    var px = 0;
    var py = 0;
    var keys = 0;
    var broken = {};
    var moves = 0;
    var score = 0;
    var best = 0;
    var streak = 0;
    var clearedCount = {};
    var stageGain = 0;
    var feverClear = false;
    var started = false;
    var cleared = false;
    var allClear = false;
    var paused = false;
    var anim = null;
    var undoStack = [];
    var parts = [];
    var ghosts = [];
    var rings = [];
    var texts = [];
    var shakeT = 0;
    var shakeMag = 0;
    var flash = 0;
    var flashColor = '255,90,120';
    var goldT = 0;
    var banner = null;
    var nudge = null;
    var timeAcc = 0;
    var clock = 0;
    var rafId = 0;
    var lastTs = 0;
    var destroyed = false;
    var bgCanvas = null;

    try { best = Number(A.getBest ? A.getBest() : 0) || 0; } catch (e) { best = 0; }

    /* ---------------- 5-7. 보드 로드 ---------------- */
    function stageDef(i) { return STAGES[clamp(i, 0, STAGES.length - 1)]; }

    function loadStage(i) {
      stageIndex = clamp(i, 0, STAGES.length - 1);
      var def = STAGES[stageIndex];
      rows = def.rows.length;
      cols = def.rows[0].length;
      grid = [];
      broken = {};
      keys = 0;
      moves = 0;
      undoStack = [];
      anim = null;
      cleared = false;
      stageGain = 0;
      feverClear = false;
      parts.length = 0;
      ghosts.length = 0;
      rings.length = 0;
      texts.length = 0;
      banner = null;
      nudge = null;
      shakeT = 0;
      flash = 0;
      var pid = 0;
      var portalOpen = {};
      for (var r = 0; r < rows; r++) {
        var line = def.rows[r];
        var row = [];
        for (var c = 0; c < cols; c++) {
          var ch = line.charAt(c);
          var t = 'floor';
          if (ch === '#') { t = 'wall'; }
          else if (ch === 'S') { t = 'floor'; pr = r; pc = c; }
          else if (ch === 'G') { t = 'goal'; }
          else if (ch === 'K') { t = 'key'; }
          else if (ch === 'D') { t = 'door'; }
          else if (ch === 'C') { t = 'crack'; }
          else if (ch === 'P') {
            t = 'portal';
            if (!portalOpen[r + ',' + c]) {
              portalOpen[r + ',' + c] = pid;
              pid++;
            }
          }
          row.push({ t: t, pid: 0 });
        }
        grid.push(row);
      }
      /* 포탈 쌍 id 부여: 등장 순서대로 2칸이 한 쌍 */
      for (r = 0; r < rows; r++) {
        for (var c2 = 0; c2 < cols; c2++) {
          if (grid[r][c2].t === 'portal') {
            var id = portalOpen[r + ',' + c2];
            grid[r][c2].pid = Math.floor(id / 2);
          }
        }
      }
      calcBoard();
      px = cellCX(pc);
      py = cellCY(pr);
      started = false;
      allClear = false;
      syncHud();
    }

    function calcBoard() {
      var availW = BOARD_AREA.w;
      var availH = BOARD_AREA.h;
      cs = Math.floor(Math.min(availW / cols, availH / rows));
      cs = Math.max(18, cs);
      bx = Math.round((VW - cs * cols) / 2);
      by = Math.round(BOARD_AREA.y + (availH - cs * rows) / 2);
    }

    function cellCX(c) { return bx + c * cs + cs / 2; }
    function cellCY(r) { return by + r * cs + cs / 2; }
    function tileAt(r, c) {
      if (r < 0 || c < 0 || r >= rows || c >= cols) { return null; }
      return grid[r][c];
    }
    function isBroken(r, c) { return !!broken[r + ',' + c]; }

    function portalPartner(r, c) {
      var t = tileAt(r, c);
      if (!t || t.t !== 'portal') { return null; }
      for (var rr = 0; rr < rows; rr++) {
        for (var cc = 0; cc < cols; cc++) {
          var o = grid[rr][cc];
          if (o.t === 'portal' && o.pid === t.pid && !(rr === r && cc === c)) {
            return { r: rr, c: cc };
          }
        }
      }
      return null;
    }

    /* ---------------- 5-8. 이동 계획 ---------------- */
    function planMove(dr, dc) {
      var cur = { r: pr, c: pc };
      var cellsList = [];
      var used = {};
      var goal = false;
      for (var guard = 0; guard < 400; guard++) {
        var nr = cur.r + dr;
        var nc = cur.c + dc;
        var t = tileAt(nr, nc);
        if (!t || t.t === 'wall') { break; }
        if (t.t === 'door' && keys === 0) { break; }
        if (t.t === 'crack' && isBroken(nr, nc)) { break; }
        var leave = null;
        var here = tileAt(cur.r, cur.c);
        if (here && here.t === 'crack' && !isBroken(cur.r, cur.c)) {
          leave = { r: cur.r, c: cur.c };
        }
        cur = { r: nr, c: nc };
        cellsList.push({ r: nr, c: nc, ch: t.t, pid: t.pid, leave: leave, teleport: false });
        if (t.t === 'goal') { goal = true; break; }
        if (t.t === 'portal' && !used[nr + ',' + nc]) {
          used[nr + ',' + nc] = 1;
          var pp = portalPartner(nr, nc);
          if (!pp) { break; }
          used[pp.r + ',' + pp.c] = 1;
          cellsList.push({ r: pp.r, c: pp.c, ch: 'portal', pid: t.pid, leave: null, teleport: true });
          cur = { r: pp.r, c: pp.c };
        }
      }
      if (!cellsList.length) { return null; }
      return { cells: cellsList, goal: goal, end: cur };
    }

    function snapshot() {
      return {
        pr: pr, pc: pc, keys: keys, moves: moves, score: score, streak: streak,
        broken: Object.keys(broken)
      };
    }

    function pushUndo() {
      undoStack.push(snapshot());
      if (undoStack.length > MAX_UNDO) { undoStack.shift(); }
    }

    function doMove(dr, dc) {
      if (!started || cleared || paused || anim || allClear) { return false; }
      var plan = planMove(dr, dc);
      if (!plan) {
        bump(dr, dc);
        return false;
      }
      pushUndo();
      moves++;
      var fromX = px;
      var fromY = py;
      anim = { i: 0, t: 0, cells: plan.cells, from: { x: fromX, y: fromY }, goal: plan.goal, end: plan.end };
      SFX.slide(Math.min(1, plan.cells.length / 8));
      return true;
    }

    function bump(dr, dc) {
      nudge = { dx: dr * 7, dy: dc * 7, t: 1 };
      SFX.bump();
      shakeT = Math.max(shakeT, 0.12);
      shakeMag = Math.max(shakeMag, 3);
      var ex = px + dc * cs * 0.45;
      var ey = py + dr * cs * 0.45;
      for (var i = 0; i < 7; i++) {
        parts.push({
          x: ex, y: ey, vx: -dc * rand(20, 90) + rand(-30, 30),
          vy: -dr * rand(20, 90) + rand(-30, 30),
          life: 0.35, max: 0.35, size: rand(1.2, 2.6),
          color: C.cyan2, type: 'spark', g: 220
        });
      }
    }

    function breakCrack(r, c, silent) {
      if (isBroken(r, c)) { return; }
      broken[r + ',' + c] = 1;
      if (!silent) {
        SFX.crack();
        var x = cellCX(c);
        var y = cellCY(r);
        shakeT = Math.max(shakeT, 0.16);
        shakeMag = Math.max(shakeMag, 4);
        for (var i = 0; i < 16; i++) {
          var a = rand(0, TAU);
          var sp = rand(30, 170);
          parts.push({
            x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
            life: rand(0.4, 0.9), max: 0.9, size: rand(1.8, 4.2),
            color: i % 3 === 0 ? C.white : C.cyan, type: 'shard', g: 420, rot: a, vr: rand(-9, 9)
          });
        }
        rings.push({ x: x, y: y, r: cs * 0.2, max: cs * 0.7, life: 0.4, maxLife: 0.4, color: C.cyan });
      }
    }

    function collectKey(x, y) {
      keys = 1;
      SFX.key();
      SFX.door();
      for (var i = 0; i < 16; i++) {
        var a = (i / 16) * TAU;
        parts.push({
          x: x, y: y, vx: Math.cos(a) * rand(30, 90), vy: Math.sin(a) * rand(30, 90) - 40,
          life: 0.6, max: 0.6, size: rand(1.5, 3), color: C.gold, type: 'spark', g: 120
        });
      }
      rings.push({ x: x, y: y, r: cs * 0.15, max: cs * 0.9, life: 0.5, maxLife: 0.5, color: C.gold });
      texts.push({ x: x, y: y - cs * 0.3, text: 'KEY!', life: 0.9, max: 0.9, color: C.gold, size: 16 });
      toastify('열쇠 획득 — 잠긴 문이 열렸다');
    }

    function toastify(msg) {
      if (typeof A.toast === 'function') { try { A.toast(msg); return; } catch (e) { } }
      banner = { text: msg, life: 1.6, max: 1.6 };
    }

    function portalWarp(seg) {
      var x = cellCX(seg.c);
      var y = cellCY(seg.r);
      SFX.portal();
      flash = 0.22;
      flashColor = '77,232,255';
      for (var i = 0; i < 20; i++) {
        var a = (i / 20) * TAU;
        parts.push({
          x: x, y: y, vx: Math.cos(a) * rand(20, 120), vy: Math.sin(a) * rand(20, 120),
          life: rand(0.3, 0.7), max: 0.7, size: rand(1.2, 3.2),
          color: i % 2 ? C.pink : C.cyan, type: 'spark', g: 40
        });
      }
      rings.push({ x: x, y: y, r: cs * 0.2, max: cs * 1.0, life: 0.45, maxLife: 0.45, color: C.pink });
      ghosts.push({ x: px, y: py, life: 0.4, max: 0.4, rot: 0 });
    }

    function finishMove() {
      if (!anim) { return; }
      pr = anim.end.r;
      pc = anim.end.c;
      px = cellCX(pc);
      py = cellCY(pr);
      var wasGoal = anim.goal;
      anim = null;
      if (wasGoal) {
        stageClear();
      } else {
        /* 이동 마무리 — 남은 수 갱신 */
        syncHud();
      }
    }

    /* ---------------- 5-9. 클리어 처리 ---------------- */
    function stageClear() {
      cleared = true;
      bannersClear();
      var def = STAGES[stageIndex];
      var eff = Math.max(0, def.par - moves);
      var gain = 600 + def.par * 80 + eff * 150;
      feverClear = false;
      if (moves <= def.par) {
        streak++;
        if (streak >= 2) {
          feverClear = true;
          gain *= 2;
          streak = 0;
          SFX.fever();
          flash = 0.3;
          flashColor = '255,211,92';
        }
      } else {
        streak = 0;
      }
      gain = Math.round(gain / 10) * 10;
      stageGain = gain;
      score += gain;
      if (score > best) {
        best = score;
        if (typeof A.setBest === 'function') { try { A.setBest(best); } catch (e) { } }
      }
      if (typeof A.addCoins === 'function') { try { A.addCoins(feverClear ? 5 : 3, '아이스 슬라이드'); } catch (e) { } }
      clearedCount[stageIndex] = true;
      SFX.clear();
      if (feverClear) {
        goldT = 1;
        for (var i = 0; i < 46; i++) {
          var a = rand(0, TAU);
          var sp = rand(60, 320);
          parts.push({
            x: cellCX(pc), y: cellCY(pr), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            life: rand(0.6, 1.4), max: 1.4, size: rand(1.8, 4.4),
            color: i % 3 === 0 ? C.white : (i % 2 ? C.gold : C.pink), type: 'spark', g: 60
          });
        }
        texts.push({ x: VW / 2, y: cellCY(pr) - cs, text: 'FEVER CLEAR', life: 1.6, max: 1.6, color: C.gold, size: 26 });
      }
      showClearCard();
    }

    function showClearCard() {
      var def = STAGES[stageIndex];
      clearTitle.textContent = feverClear ? 'FEVER CLEAR' : (allClear ? 'ALL CLEAR' : 'STAGE CLEAR');
      clearTitle.className = 'ics-over-title' + (feverClear ? ' fever' : '');
      clearIcon.textContent = feverClear ? '\uD83C\uDF1F' : (stageIndex === STAGES.length - 1 ? '\uD83D\uDC51' : '\u2744\uFE0F');
      statRefs.moves.textContent = String(moves);
      statRefs.par.textContent = String(def.par);
      statRefs.score.textContent = num(score);
      statRefs.gain.textContent = '+' + num(stageGain);
      nextBtn.textContent = allClear ? '\u21BA 처음부터 다시' : (stageIndex >= STAGES.length - 1 ? '\uD83C\uDFC1 마지막 스테이지 →' : '다음 스테이지 \u25B6');
      nextBtn.style.display = '';
      clearVeil.hidden = false;
    }

    function nextStage() {
      clearVeil.hidden = true;
      if (allClear) {
        allClear = false;
        stageIndex = 0;
        score = 0;
        loadStage(0);
        startRun();
        return;
      }
      if (stageIndex >= STAGES.length - 1) {
        allClear = true;
        clearTitle.textContent = 'ALL CLEAR';
        clearIcon.textContent = '\uD83D\uDC51';
        SFX.fever();
        showClearCard();
        return;
      }
      loadStage(stageIndex + 1);
      startRun();
    }

    function retryStage() {
      clearVeil.hidden = true;
      loadStage(stageIndex);
      startRun();
    }

    /* ---------------- 5-10. 시작 ---------------- */
    function startRun() {
      started = true;
      startVeil.hidden = true;
      selVeil.hidden = true;
      clearVeil.hidden = true;
      SFX.unlock();
      SFX.stage();
      syncHud();
    }

    function syncHud() {
      /* 캔버스 HUD는 draw 에서 갱신 */
    }

    /* ---------------- 5-11. 스테이지 선택 UI ---------------- */
    function buildSelect() {
      selGrid.textContent = '';
      for (var i = 0; i < STAGES.length; i++) {
        (function (idx) {
          var b = el('button', 'ics-sbtn' + (idx === stageIndex ? ' now' : '') + (clearedCount[idx] ? ' done' : ''));
          b.type = 'button';
          b.appendChild(el('span', '', String(idx + 1) + '. ' + STAGES[idx].name));
          b.appendChild(el('small', '', 'PAR ' + STAGES[idx].par + (clearedCount[idx] ? ' · CLEAR' : '')));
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

    /* ---------------- 5-12. 일시정지 ---------------- */
    function setPaused(v) {
      v = !!v;
      if (paused === v) { return; }
      paused = v;
      pauseVeil.hidden = !v;
      if (!v) { lastTs = 0; }
    }

    function togglePause() {
      if (!started || cleared) { return; }
      var next = !paused;
      if (typeof A.setPauseHandler === 'function') { setPaused(next); }
      else { setPaused(next); }
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', next ? 'true' : 'false'); }
      } catch (e) { }
    }

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    /* ---------------- 5-13. 입력 ---------------- */
    var scaleInfo = { x: 0, y: 0, w: 1, h: 1 };
    var dragStart = null;
    var dragging = false;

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
      if (!started || paused || clearVeil.hidden === false) {
        /* 오버레이가 떠 있으면 캔버스 입력 무시 */
        if (paused || !clearVeil.hidden) { return; }
      }
      SFX.unlock();
      var p = toVirtual(e.clientX, e.clientY);
      /* 버튼 */
      if (inBox(p, BTN_STAGE)) { SFX.stage(); openSelect(); return; }
      if (inBox(p, BTN_UNDO)) { undo(); return; }
      if (inBox(p, BTN_RESET)) { resetStage(); return; }
      if (inBox(p, PAD_UP)) { doMove(-1, 0); return; }
      if (inBox(p, PAD_DOWN)) { doMove(1, 0); return; }
      if (inBox(p, PAD_LEFT)) { doMove(0, -1); return; }
      if (inBox(p, PAD_RIGHT)) { doMove(0, 1); return; }
      dragStart = p;
      dragging = true;
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      }
    }

    function onPointerMove(e) {
      if (!dragging || !dragStart) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      var dx = p.x - dragStart.x;
      var dy = p.y - dragStart.y;
      if (Math.abs(dx) < SWIPE_MIN && Math.abs(dy) < SWIPE_MIN) { return; }
      if (Math.abs(dx) > Math.abs(dy)) {
        doMove(0, dx > 0 ? 1 : -1);
      } else {
        doMove(dy > 0 ? 1 : -1, 0);
      }
      dragStart = p;
    }

    function onPointerUp() {
      dragging = false;
      dragStart = null;
    }

    function isTypingTarget(t) {
      if (!t) { return false; }
      var tag = (t.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') { return true; }
      if (t.isContentEditable) { return true; }
      return false;
    }

    function onKey(e) {
      if (isTypingTarget(e.target)) { return; }
      if (!started) { return; }
      var k = e.key;
      var handled = true;
      if (k === 'ArrowUp' || k === 'w' || k === 'W') { doMove(-1, 0); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { doMove(1, 0); }
      else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { doMove(0, -1); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { doMove(0, 1); }
      else if (k === 'z' || k === 'Z' || k === 'Backspace') { undo(); }
      else if (k === 'r' || k === 'R') { resetStage(); }
      else if (k === 'p' || k === 'P' || k === 'Escape') { togglePause(); }
      else { handled = false; }
      if (handled) {
        e.preventDefault();
        SFX.unlock();
      }
    }

    function undo() {
      if (!started || cleared || anim) { return; }
      var s = undoStack.pop();
      if (!s) { SFX.bump(); return; }
      pr = s.pr;
      pc = s.pc;
      keys = s.keys;
      moves = s.moves;
      score = s.score;
      streak = s.streak;
      broken = {};
      for (var i = 0; i < s.broken.length; i++) { broken[s.broken[i]] = 1; }
      px = cellCX(pc);
      py = cellCY(pr);
      nudge = null;
      SFX.undo();
      rings.push({ x: px, y: py, r: cs * 0.1, max: cs * 0.8, life: 0.35, maxLife: 0.35, color: C.violet });
      texts.push({ x: px, y: py - cs * 0.5, text: 'UNDO', life: 0.6, max: 0.6, color: C.violet, size: 13 });
    }

    function resetStage() {
      if (!started) { return; }
      loadStage(stageIndex);
      started = true;
      SFX.stage();
    }

    /* ---------------- 5-14. 파티클/업데이트 ---------------- */
    function update(dt) {
      clock += dt;
      goldT = Math.max(0, goldT - dt * 0.5);
      shakeT = Math.max(0, shakeT - dt);
      flash = Math.max(0, flash - dt * 2.4);
      if (nudge) {
        nudge.t -= dt * 6;
        if (nudge.t <= 0) { nudge = null; }
      }
      if (banner) {
        banner.life -= dt;
        if (banner.life <= 0) { banner = null; }
      }
      if (anim) { updateAnim(dt); }
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.g || 0) * dt;
        p.vx *= 0.99;
        if (p.type === 'shard') { p.rot += p.vr * dt; }
      }
      for (i = ghosts.length - 1; i >= 0; i--) {
        ghosts[i].life -= dt;
        if (ghosts[i].life <= 0) { ghosts.splice(i, 1); }
      }
      for (i = rings.length - 1; i >= 0; i--) {
        var rg = rings[i];
        rg.life -= dt;
        if (rg.life <= 0) { rings.splice(i, 1); }
      }
      for (i = texts.length - 1; i >= 0; i--) {
        var tx = texts[i];
        tx.life -= dt;
        tx.y -= dt * 26;
        if (tx.life <= 0) { texts.splice(i, 1); }
      }
    }

    function updateAnim(dt) {
      var seg = anim.cells[anim.i];
      if (!seg) { finishMove(); return; }
      var toX = cellCX(seg.c);
      var toY = cellCY(seg.r);
      if (seg.teleport) {
        px = toX;
        py = toY;
        portalWarp(seg);
        anim.i++;
        anim.t = 0;
        anim.from = { x: toX, y: toY };
        if (anim.i >= anim.cells.length) { finishMove(); }
        return;
      }
      anim.t += dt / CELL_DUR;
      var k = Math.min(1, anim.t);
      var e = easeOut(k);
      px = lerp(anim.from.x, toX, e);
      py = lerp(anim.from.y, toY, e);
      if (k > 0.25 && k < 0.98) {
        timeAcc += dt;
        if (timeAcc > 0.022) {
          timeAcc = 0;
          ghosts.push({ x: px, y: py, life: 0.24, max: 0.24, rot: Math.atan2(seg.r - (anim.from.y - by) / cs, seg.c - (anim.from.x - bx) / cs) });
        }
      }
      if (k >= 1) {
        if (seg.leave) { breakCrack(seg.leave.r, seg.leave.c); }
        if (seg.ch === 'key') { collectKey(toX, toY); }
        if (seg.ch === 'door') {
          for (var i = 0; i < 8; i++) {
            parts.push({
              x: toX + rand(-cs * 0.3, cs * 0.3), y: toY + rand(-cs * 0.3, cs * 0.3),
              vx: rand(-25, 25), vy: rand(-25, 25), life: 0.4, max: 0.4,
              size: rand(1, 2.2), color: C.pink, type: 'spark', g: 0
            });
          }
        }
        anim.i++;
        anim.t = 0;
        anim.from = { x: toX, y: toY };
        if (anim.i >= anim.cells.length) { finishMove(); }
      }
    }

    function bannersClear() { banner = null; }

    /* ---------------- 5-15. 배경 캐시 ---------------- */
    function buildBg() {
      bgCanvas = document.createElement('canvas');
      bgCanvas.width = VW;
      bgCanvas.height = VH;
      var b = bgCanvas.getContext('2d');
      var g = b.createLinearGradient(0, 0, VW * 0.4, VH);
      g.addColorStop(0, '#071a2c');
      g.addColorStop(0.45, '#05101f');
      g.addColorStop(1, '#03070f');
      b.fillStyle = g;
      b.fillRect(0, 0, VW, VH);
      /* 오로라 */
      for (var i = 0; i < 4; i++) {
        var x = (i * 137 + 60) % VW;
        var rg = b.createRadialGradient(x, 120 + i * 90, 10, x, 120 + i * 90, 240);
        rg.addColorStop(0, i % 2 ? 'rgba(169,139,255,0.16)' : 'rgba(77,232,255,0.14)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        b.fillStyle = rg;
        b.fillRect(0, 0, VW, VH);
      }
      /* 별/서리 */
      for (i = 0; i < 120; i++) {
        var sx = Math.random() * VW;
        var sy = Math.random() * VH;
        var sr = Math.random() * 1.3 + 0.3;
        b.fillStyle = 'rgba(200,240,255,' + (0.08 + Math.random() * 0.3) + ')';
        b.beginPath();
        b.arc(sx, sy, sr, 0, TAU);
        b.fill();
      }
      /* 바닥 비네트 */
      var v = b.createRadialGradient(VW / 2, VH * 0.45, VH * 0.2, VW / 2, VH * 0.5, VH * 0.8);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.55)');
      b.fillStyle = v;
      b.fillRect(0, 0, VW, VH);
    }

    /* ---------------- 5-16. 그리기 ---------------- */
    function drawButton(b, label, sub, accent, pressed) {
      ctx.save();
      roundRect(ctx, b.x, b.y, b.w, b.h, 13);
      var g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      g.addColorStop(0, 'rgba(24,54,82,0.9)');
      g.addColorStop(1, 'rgba(9,21,36,0.95)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = accent ? rgba(accent, 0.55) : 'rgba(120,200,255,0.28)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#d6f3ff';
      ctx.font = '700 14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, b.x + b.w / 2, b.y + (sub ? b.h / 2 - 8 : b.h / 2));
      if (sub) {
        ctx.fillStyle = 'rgba(150,200,220,0.75)';
        ctx.font = '600 10px ' + FONT;
        ctx.fillText(sub, b.x + b.w / 2, b.y + b.h / 2 + 9);
      }
      ctx.restore();
    }

    function drawPad(b, dir) {
      ctx.save();
      roundRect(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.fillStyle = 'rgba(18,44,70,0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(77,232,255,0.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      var cx = b.x + b.w / 2;
      var cy = b.y + b.h / 2;
      var s = Math.min(b.w, b.h) * 0.22;
      ctx.fillStyle = 'rgba(180,240,255,0.92)';
      ctx.beginPath();
      if (dir === 'up') { ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s, cy + s * 0.7); ctx.lineTo(cx - s, cy + s * 0.7); }
      else if (dir === 'down') { ctx.moveTo(cx, cy + s); ctx.lineTo(cx + s, cy - s * 0.7); ctx.lineTo(cx - s, cy - s * 0.7); }
      else if (dir === 'left') { ctx.moveTo(cx - s, cy); ctx.lineTo(cx + s * 0.7, cy + s); ctx.lineTo(cx + s * 0.7, cy - s); }
      else { ctx.moveTo(cx + s, cy); ctx.lineTo(cx - s * 0.7, cy + s); ctx.lineTo(cx - s * 0.7, cy - s); }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawBoardFrame(t) {
      var x = bx - 7;
      var y = by - 7;
      var w = cs * cols + 14;
      var h = cs * rows + 14;
      ctx.save();
      roundRect(ctx, x, y, w, h, 18);
      ctx.fillStyle = 'rgba(4,14,26,0.72)';
      ctx.fill();
      var gold = goldT > 0 || feverClear;
      ctx.lineWidth = 2;
      if (gold) {
        ctx.strokeStyle = 'rgba(255,211,92,' + (0.75 + Math.sin(t * 8) * 0.2) + ')';
        ctx.shadowColor = 'rgba(255,211,92,0.7)';
        ctx.shadowBlur = 18;
      } else {
        ctx.strokeStyle = 'rgba(77,232,255,0.45)';
        ctx.shadowColor = 'rgba(77,232,255,0.5)';
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawTiles(t) {
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var tl = grid[r][c];
          var x = bx + c * cs;
          var y = by + r * cs;
          if (tl.t === 'wall') {
            ctx.drawImage(tileSprite('wall', cs, 0), x, y, cs, cs);
            continue;
          }
          if (isBroken(r, c)) {
            /* 구멍 */
            ctx.save();
            var g = ctx.createRadialGradient(x + cs / 2, y + cs / 2, cs * 0.05, x + cs / 2, y + cs / 2, cs * 0.55);
            g.addColorStop(0, '#01050b');
            g.addColorStop(0.7, '#020a14');
            g.addColorStop(1, 'rgba(6,20,34,0.25)');
            ctx.fillStyle = g;
            roundRect(ctx, x + 1, y + 1, cs - 2, cs - 2, Math.max(3, cs * 0.16));
            ctx.fill();
            ctx.strokeStyle = 'rgba(90,190,235,0.22)';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
            continue;
          }
          var kind = 'floor';
          if (tl.t === 'crack') { kind = 'crack'; }
          else if (tl.t === 'key') { kind = 'key'; }
          else if (tl.t === 'door') { kind = 'door'; }
          else if (tl.t === 'goal') { kind = 'goal'; }
          else if (tl.t === 'portal') { kind = 'portal'; }
          ctx.drawImage(tileSprite(kind, cs, tl.pid || 0), x, y, cs, cs);
        }
      }
    }

    function drawGoalGlow(t) {
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var tl = grid[r][c];
          if (tl.t !== 'goal') { continue; }
          var x = bx + c * cs + cs / 2;
          var y = by + r * cs + cs / 2;
          var pulse = 0.5 + Math.sin(t * 3) * 0.5;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          var g = ctx.createRadialGradient(x, y, cs * 0.05, x, y, cs * 0.62);
          g.addColorStop(0, 'rgba(141,255,192,' + (0.42 + pulse * 0.24) + ')');
          g.addColorStop(1, 'rgba(141,255,192,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, cs * 0.62, 0, TAU);
          ctx.fill();
          /* 게이트 아치 */
          ctx.strokeStyle = 'rgba(180,255,215,' + (0.75 + pulse * 0.25) + ')';
          ctx.lineWidth = Math.max(1.6, cs * 0.05);
          ctx.beginPath();
          ctx.moveTo(x - cs * 0.24, y + cs * 0.26);
          ctx.lineTo(x - cs * 0.24, y - cs * 0.06);
          ctx.arc(x, y - cs * 0.06, cs * 0.24, Math.PI, 0);
          ctx.lineTo(x + cs * 0.24, y + cs * 0.26);
          ctx.stroke();
          /* 위로 흐르는 입자 */
          for (var i = 0; i < 2; i++) {
            var ph = (t * 1.4 + i * 0.5 + r * 0.13) % 1;
            ctx.fillStyle = 'rgba(200,255,220,' + (1 - ph) * 0.8 + ')';
            ctx.beginPath();
            ctx.arc(x + Math.sin((ph + i) * 6) * cs * 0.16, y + cs * 0.28 - ph * cs * 0.6, 1.6, 0, TAU);
            ctx.fill();
          }
          ctx.restore();
        }
      }
    }

    function drawKeyAndDoor(t) {
      var open = keys > 0;
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var tl = grid[r][c];
          if (tl.t === 'key') {
            var x = bx + c * cs + cs / 2;
            var y = by + r * cs + cs / 2 + Math.sin(t * 2.4 + c) * cs * 0.04;
            ctx.save();
            ctx.shadowColor = 'rgba(255,211,92,0.85)';
            ctx.shadowBlur = cs * 0.3;
            ctx.strokeStyle = C.gold;
            ctx.lineWidth = Math.max(2, cs * 0.09);
            ctx.beginPath();
            ctx.arc(x - cs * 0.12, y - cs * 0.08, cs * 0.14, 0, TAU);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x - cs * 0.02, y + cs * 0.02);
            ctx.lineTo(x + cs * 0.24, y + cs * 0.26);
            ctx.moveTo(x + cs * 0.14, y + cs * 0.16);
            ctx.lineTo(x + cs * 0.24, y + cs * 0.06);
            ctx.stroke();
            ctx.restore();
          } else if (tl.t === 'door') {
            if (open) {
              var dx = bx + c * cs;
              var dy = by + r * cs;
              ctx.save();
              ctx.globalAlpha = 0.55 + Math.sin(t * 4) * 0.2;
              ctx.fillStyle = 'rgba(255,120,225,0.18)';
              roundRect(ctx, dx + 2, dy + 2, cs - 4, cs - 4, Math.max(3, cs * 0.12));
              ctx.fill();
              ctx.restore();
            } else {
              /* 잠김 펄스 */
              var kx = bx + c * cs + cs / 2;
              var ky = by + r * cs + cs / 2;
              ctx.save();
              ctx.strokeStyle = 'rgba(255,120,225,' + (0.4 + Math.sin(t * 3.2) * 0.25) + ')';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(kx, ky, cs * 0.34, 0, TAU);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }
    }

    function drawPortals(t) {
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          var tl = grid[r][c];
          if (tl.t !== 'portal') { continue; }
          var x = bx + c * cs + cs / 2;
          var y = by + r * cs + cs / 2;
          var col = tl.pid % 2 === 0 ? C.cyan : C.pink;
          var col2 = tl.pid % 2 === 0 ? C.cyan2 : '#ffb3f0';
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (var i = 0; i < 3; i++) {
            var rad = cs * (0.13 + i * 0.07);
            var a0 = t * (1.6 + i * 0.5) + i * 2 + r;
            ctx.strokeStyle = rgba(col, 0.55 - i * 0.12);
            ctx.lineWidth = Math.max(1.2, cs * 0.035);
            ctx.beginPath();
            ctx.arc(x, y, rad, a0, a0 + Math.PI * 1.25);
            ctx.stroke();
          }
          var g = ctx.createRadialGradient(x, y, 0, x, y, cs * 0.3);
          g.addColorStop(0, rgba(col2, 0.55));
          g.addColorStop(1, rgba(col, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x, y, cs * 0.3, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    function drawGhosts() {
      for (var i = 0; i < ghosts.length; i++) {
        var g = ghosts[i];
        var a = (g.life / g.max) * 0.35;
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(g.x, g.y);
        ctx.rotate(g.rot || 0);
        var s = cs * 0.3;
        roundRect(ctx, -s, -s, s * 2, s * 2, s * 0.5);
        ctx.fillStyle = 'rgba(100,230,255,0.6)';
        ctx.fill();
        ctx.restore();
      }
    }

    function drawPlayer(t) {
      var jx = nudge ? Math.sin(nudge.t * 30) * nudge.dx * nudge.t : 0;
      var jy = nudge ? Math.sin(nudge.t * 30) * nudge.dy * nudge.t : 0;
      var x = px + jx;
      var y = py + jy;
      var s = cs * 0.34;
      var bob = Math.sin(t * 3.4) * cs * 0.015;
      ctx.save();
      /* 그림자 */
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y + s * 0.95, s * 0.9, s * 0.32, 0, 0, TAU);
      ctx.fill();
      /* 네온 큐브 */
      ctx.translate(x, y + bob);
      var g = ctx.createLinearGradient(-s, -s, s, s);
      g.addColorStop(0, '#bff8ff');
      g.addColorStop(0.45, '#41c8ff');
      g.addColorStop(1, '#7a5cff');
      ctx.shadowColor = 'rgba(77,232,255,0.9)';
      ctx.shadowBlur = cs * 0.35;
      roundRect(ctx, -s, -s, s * 2, s * 2, s * 0.42);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;
      /* 얼음면 */
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      roundRect(ctx, -s * 0.72, -s * 0.78, s * 1.44, s * 0.5, s * 0.22);
      ctx.fill();
      /* 코어 */
      var cg = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.55);
      cg.addColorStop(0, 'rgba(255,255,255,0.95)');
      cg.addColorStop(0.5, 'rgba(160,250,255,0.55)');
      cg.addColorStop(1, 'rgba(120,220,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, s * 0.02, s * 0.55, 0, TAU);
      ctx.fill();
      /* 눈 */
      ctx.fillStyle = '#052033';
      ctx.beginPath();
      ctx.arc(-s * 0.28, -s * 0.06, Math.max(1.4, s * 0.11), 0, TAU);
      ctx.arc(s * 0.28, -s * 0.06, Math.max(1.4, s * 0.11), 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawParticles() {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        if (p.type === 'shard') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(-p.size, -p.size * 0.4);
          ctx.lineTo(p.size, 0);
          ctx.lineTo(-p.size * 0.6, p.size * 0.8);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawRings() {
      for (var i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k = 1 - r.life / r.maxLife;
        var rad = lerp(r.r, r.max, k);
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.4 * (1 - k) + 0.6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawTexts() {
      for (var i = 0; i < texts.length; i++) {
        var tx = texts[i];
        var a = clamp(tx.life / tx.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = '800 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = tx.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }
    }

    function drawHud(t) {
      var def = STAGES[stageIndex];
      /* 상단 바 */
      ctx.save();
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(10,28,46,0.96)');
      g.addColorStop(1, 'rgba(5,14,26,0.86)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = 'rgba(77,232,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(VW, HUD_H - 0.5);
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(120,220,255,0.8)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('STAGE ' + (stageIndex + 1 < 10 ? '0' : '') + (stageIndex + 1) + ' / ' + STAGES.length, 16, 26);
      ctx.fillStyle = '#e9f8ff';
      ctx.font = '800 19px ' + FONT;
      ctx.fillText(def.name, 16, 50);
      ctx.fillStyle = 'rgba(150,200,225,0.75)';
      ctx.font = '600 10.5px ' + FONT;
      ctx.fillText(def.tip, 16, 68);

      /* 이동 / PAR */
      ctx.textAlign = 'center';
      ctx.fillStyle = moves <= def.par ? 'rgba(141,255,192,0.95)' : 'rgba(255,170,120,0.95)';
      ctx.font = '800 30px ' + FONT;
      ctx.fillText(String(moves), VW / 2, 50);
      ctx.fillStyle = 'rgba(150,200,225,0.8)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('MOVES / PAR ' + def.par, VW / 2, 68);

      /* 점수 */
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(120,220,255,0.8)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', VW - 16, 26);
      ctx.fillStyle = '#ffe08a';
      ctx.font = '800 20px ' + FONT;
      ctx.fillText(num(score), VW - 16, 50);
      ctx.fillStyle = 'rgba(150,200,225,0.75)';
      ctx.font = '600 10.5px ' + FONT;
      ctx.fillText('BEST ' + num(best), VW - 16, 68);

      /* 열쇠 상태 */
      if (keys > 0) {
        ctx.textAlign = 'left';
        ctx.fillStyle = C.gold;
        ctx.font = '800 10px ' + FONT;
        ctx.fillText('\uD83D\uDD11 OPEN', 16, 88);
      }
      /* 연속 클리어 핍 */
      var px0 = VW - 16;
      for (var i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(px0 - i * 13, 84, 4, 0, TAU);
        ctx.fillStyle = i < streak ? C.gold : 'rgba(120,180,210,0.25)';
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBottom() {
      drawButton(BTN_STAGE, '\u2630 스테이지', 'SELECT', C.cyan, false);
      var canUndo = started && !cleared && undoStack.length > 0 && !anim;
      drawButton(BTN_UNDO, '\u21BA 되돌리기', canUndo ? 'UNDO ' + undoStack.length : 'UNDO', canUndo ? C.violet : null, false);
      drawButton(BTN_RESET, '\u21BB 다시', 'RESET', C.pink, false);

      drawPad(PAD_UP, 'up');
      drawPad(PAD_LEFT, 'left');
      drawPad(PAD_RIGHT, 'right');
      drawPad(PAD_DOWN, 'down');

      var def = STAGES[stageIndex];
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(120,200,225,0.55)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText('SWIPE', 66, 742);
      ctx.fillStyle = 'rgba(180,235,255,0.85)';
      ctx.font = '800 11px ' + FONT;
      ctx.fillText('밀어서', 66, 760);
      ctx.fillText('이동', 66, 776);
      ctx.fillStyle = 'rgba(255,211,92,0.8)';
      ctx.font = '800 13px ' + FONT;
      ctx.fillText('PAR ' + def.par, 414, 750);
      ctx.fillStyle = 'rgba(150,205,230,0.65)';
      ctx.font = '700 9px ' + FONT;
      ctx.fillText(streak > 0 ? 'FEVER ' + streak + '/2' : 'FEVER 0/2', 414, 770);
      ctx.fillText(undoStack.length + ' UNDO', 414, 790);
      ctx.restore();
    }

    function drawBanner() {
      if (!banner) { return; }
      var a = clamp(banner.life / banner.max, 0, 1);
      var y = 118;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 2);
      ctx.fillStyle = 'rgba(10,30,50,0.9)';
      roundRect(ctx, 60, y, VW - 120, 34, 17);
      ctx.fill();
      ctx.strokeStyle = 'rgba(77,232,255,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#d9f6ff';
      ctx.font = '700 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(banner.text, VW / 2, y + 17);
      ctx.restore();
    }

    function draw(t) {
      var sx = 0;
      var sy = 0;
      if (shakeT > 0) {
        var m = shakeMag * (shakeT / 0.16);
        sx = rand(-m, m);
        sy = rand(-m, m);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#03070f';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.translate(sx, sy);

      if (bgCanvas) { ctx.drawImage(bgCanvas, 0, 0); }
      else {
        ctx.fillStyle = '#05101f';
        ctx.fillRect(0, 0, VW, VH);
      }

      drawBoardFrame(t);
      drawTiles(t);
      drawGoalGlow(t);
      drawPortals(t);
      drawKeyAndDoor(t);
      drawGhosts();
      drawPlayer(t);
      drawParticles();
      drawRings();
      drawTexts();
      drawHud(t);
      drawBottom();
      drawBanner();

      /* 붉은/골드 플래시 */
      if (flash > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(flash, 0, 0.6);
        ctx.fillStyle = 'rgba(' + flashColor + ',0.55)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
      /* 비네트 */
      ctx.save();
      var v = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.35, VW / 2, VH / 2, VH * 0.72);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.4)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, VW, VH);
      ctx.restore();

      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    /* ---------------- 5-17. 루프 ---------------- */
    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (!paused) { update(dt); }
      draw(ts / 1000);
    }

    /* ---------------- 5-18. 리사이즈 ---------------- */
    function resize() {
      var rect = host.getBoundingClientRect();
      var availW = rect.width || VW;
      var availH = rect.height || VH;
      var scale = Math.min(availW / VW, availH / VH);
      var dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      var cssW = Math.max(1, Math.floor(VW * scale));
      var cssH = Math.max(1, Math.floor(VH * scale));
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.width = Math.max(1, Math.floor(cssW * dpr));
      canvas.height = Math.max(1, Math.floor(cssH * dpr));
      scaleInfo = { x: 0, y: 0, w: cssW, h: cssH };
    }

    /* ---------------- 5-19. 핸들러 연결 ---------------- */
    startBtn.addEventListener('click', function () { startRun(); });
    selBtn.addEventListener('click', function () { openSelect(); });
    selClose.addEventListener('click', function () { selVeil.hidden = true; });
    nextBtn.addEventListener('click', function () {
      SFX.unlock();
      if (allClear || stageIndex >= STAGES.length - 1) {
        if (!allClear) {
          allClear = true;
          showClearCard();
          return;
        }
        allClear = false;
        score = 0;
        loadStage(0);
        startRun();
        return;
      }
      loadStage(stageIndex + 1);
      startRun();
    });
    retryBtn.addEventListener('click', function () { retryStage(); });
    clearSelBtn.addEventListener('click', function () {
      clearVeil.hidden = true;
      openSelect();
    });
    resumeBtn.addEventListener('click', function () {
      setPaused(false);
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', 'false'); }
      } catch (e) { }
    });
    pauseBack.addEventListener('click', function () {
      if (A.back) { A.back(); }
    });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', resize);
    document.addEventListener('visibilitychange', onVisibility);

    function onVisibility() {
      if (document.hidden && started && !cleared) {
        if (typeof A.setPauseHandler === 'function') { setPaused(true); }
      }
    }

    resize();
    buildBg();
    loadStage(0);
    startVeil.hidden = false;
    clearVeil.hidden = true;
    selVeil.hidden = true;
    pauseVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 5-20. 정리/공개 ---------------- */
    function destroy() {
      destroyed = true;
      try { window.cancelAnimationFrame(rafId); } catch (e) { }
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof A.setPauseHandler === 'function') { try { A.setPauseHandler(null); } catch (e) { } }
      try { styleEl.parentNode && styleEl.parentNode.removeChild(styleEl); } catch (e) { }
      try { host.parentNode && host.parentNode.removeChild(host); } catch (e) { }
      parts.length = 0;
      ghosts.length = 0;
      rings.length = 0;
      texts.length = 0;
      grid = [];
      bgCanvas = null;
      spriteCache = {};
    }

    return {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: function () { loadStage(stageIndex); started = true; },
      resize: resize,
      __qa: function () {
        return {
          stage: stageIndex + 1,
          stageName: STAGES[stageIndex].name,
          par: STAGES[stageIndex].par,
          rows: rows,
          cols: cols,
          moves: moves,
          keys: keys,
          score: score,
          best: best,
          streak: streak,
          started: started,
          cleared: cleared,
          paused: paused,
          animating: !!anim,
          pos: { r: pr, c: pc },
          brokenCount: Object.keys(broken).length,
          undoDepth: undoStack.length,
          feverClear: feverClear,
          cs: cs,
          bx: bx,
          by: by,
          cellPoint: function (r, c) { return { x: cellCX(c), y: cellCY(r) }; }
        };
      },
      __qaMove: function (dr, dc) { return doMove(dr, dc); },
      __qaSol: function () { return STAGES[stageIndex].sol; },
      __qaKeys: function () { return keys; },
      __qaUndo: function () { undo(); },
      __qaSelect: function (i) { loadStage(i); started = true; }
    };
  }

  /* ==========================================================================
   * 6. 프리뷰 (허브 카드)
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#071a2c');
    g.addColorStop(1, '#03070f');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);
    var n = 6;
    var cell = Math.min(w, h) / (n + 1.6);
    var ox = (w - cell * n) / 2;
    var oy = (h - cell * n) / 2;
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var x = ox + c * cell;
        var y = oy + r * cell;
        c2.fillStyle = (r === 0 || c === 0 || r === n - 1 || c === n - 1) ? '#0b1526' : 'rgba(23,59,88,0.9)';
        roundRect(c2, x + 1, y + 1, cell - 2, cell - 2, cell * 0.16);
        c2.fill();
        c2.strokeStyle = 'rgba(120,220,255,0.14)';
        c2.lineWidth = 1;
        c2.stroke();
      }
    }
    /* 목표 */
    c2.fillStyle = 'rgba(141,255,192,0.9)';
    c2.beginPath();
    c2.arc(ox + 4.5 * cell + cell / 2, oy + 1.5 * cell + cell / 2, cell * 0.22, 0, TAU);
    c2.fill();
    /* 코어 */
    var cxp = ox + (1.5 + Math.sin(t * 1.2) * 1.6) * cell + cell / 2;
    var cyp = oy + 4.5 * cell + cell / 2;
    c2.save();
    c2.translate(cxp, cyp);
    c2.shadowColor = 'rgba(77,232,255,0.9)';
    c2.shadowBlur = cell * 0.8;
    var cg = c2.createLinearGradient(-cell / 3, -cell / 3, cell / 3, cell / 3);
    cg.addColorStop(0, '#bff8ff');
    cg.addColorStop(1, '#7a5cff');
    roundRect(c2, -cell * 0.3, -cell * 0.3, cell * 0.6, cell * 0.6, cell * 0.13);
    c2.fillStyle = cg;
    c2.fill();
    c2.restore();
    /* 트레일 */
    c2.strokeStyle = 'rgba(100,230,255,0.25)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.moveTo(ox + cell * 1.5, cyp);
    c2.lineTo(cxp, cyp);
    c2.stroke();
  }

  /* ==========================================================================
   * 7. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'ice-slide',
    name: '네온 아이스 슬라이드: 코어 탈출',
    icon: '\uD83E\uDDCA',
    genre: '퍼즐',
    desc: '네온 코어 큐브를 밀어 벽까지 미끄러지는 아이스 슬라이드 퍼즐. 15개 BFS 검증 스테이지, 열쇠→잠긴 문, 지나가면 깨지는 얼음, 워프 포탈. 무제한 UNDO와 PAR 이내 2연속 FEVER CLEAR(×2)까지.',
    accents: ['#4de8ff', '#ff5ad8'],
    keywords: '아이스 슬라이드 얼음 미끄러짐 퍼즐 슬라이딩 퍼즐 코어 탈출 펭귄 큐브 열쇠 문 포탈 크랙 ice slide puzzle',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
