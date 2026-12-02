/*!
 * ============================================================================
 *  재우의 게임랜드 · NEON METEOR CANNON — WAVE SURVIVAL  (id: meteor-cannon)
 * ----------------------------------------------------------------------------
 *  v4.5 신작 2호. 순수 자바스크립트 모듈 — window.GameLand.register() 로 등록.
 *
 *  가상 해상도 : 480 x 854 (세로 9:16) · dpr<=2 · 레터박스
 *  구성        : 하단 방어선 위 듀얼 네온 캐논. 드래그/포인터로 각도를 조준하면
 *                자동 연사로 다각형 네온 유성을 요격하는 웨이브 서바이벌.
 *
 *  유성
 *    · 남은 HP 숫자 표시 · 대형 파괴 시 중형 2개로 분열, 중형 → 소형 2개
 *    · 하단 실드 라인에 닿으면 하트 1 감소 + 화면 흔들림 + 붉은 플래시
 *
 *  파워업 (캡슐 탭 또는 탄환 명중으로 획득)
 *    · TRIPLE    3갈래 확산 레이저 8초
 *    · OVERDRIVE 연사 속도 2배 8초
 *    · EMP       전체 유성 감속 + 일괄 데미지
 *  FEVER
 *    · 15콤보 연속 격파 → HYPER FEVER 8초 (관통 골드 빔 + 점수 ×2)
 *  BOSS
 *    · 3웨이브마다 코어 보스 유성 — 회전 실드(틈으로만 피격) + 체력 바
 *
 *  성능: 정적 배경/방어선/성운 레이어를 오프스크린 캐시 후 blit, 파티클 상한.
 *  한 판 코인: 최대 40 (포털 상한과 동일)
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

  var HUD_H = 92;
  var SHIELD_Y = 700;
  var CANNON_Y = 756;
  var CANNON_GAP = 62;
  var BOTTOM_TOP = 824;

  var FIRE_BASE = 0.2;       /* 기본 연사 간격 */
  var FIRE_OVER = 0.1;       /* OVERDRIVE */
  var BULLET_SPEED = 660;
  var FEVER_COMBO = 15;
  var FEVER_TIME = 8;
  var TRIPLE_TIME = 8;
  var OVER_TIME = 8;
  var WAVE_TIME = 22;
  var MAX_HEARTS = 3;

  var FONT = "'Pretendard','Apple SD Gothic Neo','Malgun Gothic',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

  var C = {
    cyan: '#4de8ff',
    cyan2: '#a8f7ff',
    pink: '#ff5ad8',
    violet: '#a98bff',
    gold: '#ffd35c',
    lime: '#8dffc0',
    red: '#ff5a7a',
    orange: '#ff9a4d',
    ink: '#04070f',
    white: '#eaf8ff'
  };

  var METEOR_COLORS = [
    { edge: '#ff5ad8', core: '#ffb3f0' },
    { edge: '#4de8ff', core: '#c4fbff' },
    { edge: '#a98bff', core: '#ded4ff' },
    { edge: '#ff9a4d', core: '#ffd9b0' }
  ];

  /* ==========================================================================
   * 1. 유틸
   * ========================================================================== */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function irand(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function dist2(ax, ay, bx, by) { var dx = ax - bx; var dy = ay - by; return dx * dx + dy * dy; }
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
   * 2. WebAudio — 네온 우주 신스
   * ========================================================================== */
  function makeAudio(api) {
    var ctx = null;
    var master = null;
    var noiseBuf = null;

    function on() {
      if (typeof api.soundOn === 'boolean') { return api.soundOn; }
      return true;
    }
    function ac() {
      if (!on()) { return null; }
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) { return null; }
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.36;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var p = ctx.resume(); if (p && p.catch) { p.catch(function () { }); } } catch (e) { }
      }
      return ctx;
    }
    function noise(c) {
      if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) { return noiseBuf; }
      var len = Math.floor(c.sampleRate * 0.7);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) { d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.4); }
      noiseBuf = b;
      return b;
    }
    function tone(f, dur, type, vol, to, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f, t0);
      if (to) { o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur); }
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.12), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.04);
    }
    function burst(dur, vol, f, q, delay) {
      var c = ac();
      if (!c) { return; }
      var t0 = c.currentTime + (delay || 0);
      var src = c.createBufferSource();
      src.buffer = noise(c);
      var bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f || 1800, t0);
      bp.frequency.exponentialRampToValueAtTime(Math.max(120, (f || 1800) * 0.35), t0 + dur);
      bp.Q.value = q || 1;
      var g = c.createGain();
      g.gain.setValueAtTime(vol || 0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(bp); bp.connect(g); g.connect(master);
      src.start(t0);
      src.stop(t0 + dur + 0.03);
    }

    return {
      unlock: function () { ac(); },
      shot: function () {
        tone(920, 0.08, 'square', 0.035, 380);
        burst(0.06, 0.03, 3200, 1.4);
      },
      feverShot: function () {
        tone(1400, 0.09, 'sawtooth', 0.03, 620);
        burst(0.05, 0.025, 5200, 1.8);
      },
      hit: function () {
        tone(320, 0.09, 'square', 0.05, 180);
        burst(0.1, 0.06, 1400, 1.0);
      },
      boom: function (big) {
        burst(big ? 0.55 : 0.3, big ? 0.22 : 0.12, big ? 700 : 1100, 0.8);
        tone(big ? 90 : 140, big ? 0.4 : 0.24, 'sine', big ? 0.16 : 0.1, 40);
        if (big) { tone(240, 0.3, 'triangle', 0.06, 90, 0.02); }
      },
      shield: function () {
        tone(180, 0.5, 'sawtooth', 0.12, 60);
        burst(0.5, 0.16, 500, 0.7);
      },
      power: function () {
        tone(660, 0.16, 'triangle', 0.1);
        tone(990, 0.2, 'sine', 0.09, null, 0.06);
        tone(1320, 0.24, 'sine', 0.07, null, 0.12);
      },
      fever: function () {
        var seq = [523, 659, 784, 1047, 1319];
        for (var i = 0; i < seq.length; i++) {
          tone(seq[i], 0.45, 'sawtooth', 0.055, null, i * 0.055);
          tone(seq[i] * 1.5, 0.35, 'triangle', 0.045, null, i * 0.055 + 0.02);
        }
        burst(0.5, 0.07, 5600, 1.3);
      },
      emp: function () {
        tone(880, 0.6, 'sine', 0.12, 90);
        burst(0.6, 0.12, 3600, 0.6);
      },
      boss: function () {
        tone(110, 0.7, 'sawtooth', 0.12, 55);
        tone(220, 0.6, 'square', 0.05, 110, 0.05);
        burst(0.7, 0.12, 800, 0.6);
      },
      over: function () {
        tone(330, 0.5, 'triangle', 0.1, 120);
        tone(210, 0.8, 'sine', 0.08, 80, 0.1);
      },
      wave: function () {
        tone(440, 0.18, 'triangle', 0.07, 660);
        tone(660, 0.2, 'sine', 0.05, 880, 0.08);
      }
    };
  }

  /* ==========================================================================
   * 3. 게임 본체
   * ========================================================================== */
  function create(root, api) {
    var A = (api && typeof api === 'object') ? api : {};
    var SFX = makeAudio(A);

    /* ---------------- 3-1. CSS ---------------- */
    var CSS = [
      '.nmc-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
      'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
      'background:#04070f;font-family:', FONT, ';}',
      '.nmc-host [hidden]{display:none !important;}',
      '.nmc-cv{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:block;touch-action:none;}',
      '.nmc-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;',
      'padding:16px;box-sizing:border-box;background:radial-gradient(120% 90% at 50% 0%,rgba(255,90,216,0.14),',
      'rgba(4,7,15,0.9) 55%,rgba(4,7,15,0.97));}',
      '.nmc-card{width:min(432px,100%);max-height:95%;overflow:auto;box-sizing:border-box;padding:22px 20px 18px;',
      'border-radius:22px;text-align:center;color:#eaf8ff;background:linear-gradient(165deg,rgba(34,16,52,0.97),rgba(6,9,20,0.98));',
      'border:1.5px solid rgba(255,90,216,0.5);box-shadow:0 0 34px rgba(255,90,216,0.2),0 0 64px rgba(77,232,255,0.12);}',
      '.nmc-ico{font-size:46px;line-height:1.1;filter:drop-shadow(0 0 14px rgba(255,90,216,0.6));}',
      '.nmc-title{margin-top:6px;font-size:25px;font-weight:800;letter-spacing:0.4px;',
      'background:linear-gradient(90deg,#4de8ff,#ffd35c,#ff5ad8);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.nmc-sub{margin-top:5px;font-size:10.5px;letter-spacing:2.2px;color:#ffc0ef;opacity:0.85;}',
      '.nmc-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#d6cde8;}',
      '.nmc-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;font-size:12.5px;line-height:1.72;color:#c0b4d6;}',
      '.nmc-rules li{display:flex;gap:8px;margin-bottom:3px;}',
      '.nmc-rules b{color:#ff8ee4;font-weight:700;flex:0 0 auto;}',
      '.nmc-btn{margin-top:16px;display:inline-flex;align-items:center;justify-content:center;width:100%;padding:14px 18px;',
      'border:0;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.4px;color:#150415;cursor:pointer;',
      'background:linear-gradient(90deg,#4de8ff,#a98bff 45%,#ff5ad8);box-shadow:0 6px 24px rgba(255,90,216,0.3);}',
      '.nmc-btn:active{transform:scale(0.965);}',
      '.nmc-btn2{margin-top:9px;width:100%;padding:12px 18px;border-radius:14px;border:1px solid rgba(255,90,216,0.45);',
      'background:rgba(255,90,216,0.08);color:#ffd6f4;font-size:14px;font-weight:700;cursor:pointer;}',
      '.nmc-btn2:active{transform:scale(0.97);}',
      '.nmc-note{margin-top:10px;font-size:11px;line-height:1.6;color:#9a8fb0;}',
      '.nmc-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
      '.nmc-stat{padding:10px 8px;border-radius:12px;background:rgba(255,90,216,0.07);border:1px solid rgba(255,90,216,0.2);}',
      '.nmc-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#e3a8d6;}',
      '.nmc-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;color:#f4ecff;font-variant-numeric:tabular-nums;}',
      '.nmc-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;color:#ff9de6;}'
    ].join('');

    var styleEl = document.createElement('style');
    styleEl.setAttribute('data-nmc-style', '1');
    styleEl.textContent = CSS;
    document.head.appendChild(styleEl);

    try {
      var pos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
      if (!pos || pos === 'static') { root.style.position = 'relative'; }
    } catch (e) { /* 무시 */ }

    var host = document.createElement('div');
    host.className = 'nmc-host';
    root.appendChild(host);

    var canvas = document.createElement('canvas');
    canvas.className = 'nmc-cv';
    host.appendChild(canvas);
    var ctx = canvas.getContext('2d', { alpha: false });

    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) { n.className = cls; }
      if (text !== undefined && text !== null) { n.textContent = text; }
      return n;
    }

    /* ---------------- 3-2. 시작 화면 ---------------- */
    var startVeil = el('div', 'nmc-veil');
    var startCard = el('div', 'nmc-card');
    startCard.appendChild(el('div', 'nmc-ico', '\uD83D\uDEF8'));
    startCard.appendChild(el('div', 'nmc-title', '네온 유성 캐논'));
    startCard.appendChild(el('div', 'nmc-sub', 'WAVE SURVIVAL · DUAL CANNON'));
    startCard.appendChild(el('div', 'nmc-desc',
      '하단 방어선을 지켜라. 화면을 드래그하면 듀얼 캐논이 그쪽으로 조준하고 자동 연사합니다. ' +
      '다각형 네온 유성을 요격하고, 3웨이브마다 나타나는 코어 보스를 부숴라.'));
    var rules = el('ul', 'nmc-rules');
    var ruleData = [
      ['조준', '드래그 / 좌우 키 · 자동 연사'],
      ['분열', '대형 유성 → 중형 2 → 소형 2'],
      ['파워업', 'TRIPLE · OVERDRIVE · EMP 캡슐'],
      ['FEVER', '15콤보 → HYPER FEVER 8초 ×2'],
      ['보스', '3웨이브마다 회전 실드 코어']
    ];
    for (var i = 0; i < ruleData.length; i++) {
      var li = el('li');
      li.appendChild(el('b', '', ruleData[i][0]));
      li.appendChild(el('span', '', ruleData[i][1]));
      rules.appendChild(li);
    }
    startCard.appendChild(rules);
    var startBtn = el('button', 'nmc-btn', '\u25B6 방어선 가동');
    startBtn.type = 'button';
    startCard.appendChild(startBtn);
    startCard.appendChild(el('div', 'nmc-note',
      '하트 3개 · 한 판 최대 ' + MAX_COINS + '코인 · 캡슐은 탭하거나 탄환으로 맞춰 획득'));

    startVeil.appendChild(startCard);
    host.appendChild(startVeil);

    /* ---------------- 3-3. 결과 화면 ---------------- */
    var overVeil = el('div', 'nmc-veil');
    overVeil.hidden = true;
    var overCard = el('div', 'nmc-card');
    var overTitle = el('div', 'nmc-over-title', 'DEFENSE FAILED');
    overCard.appendChild(el('div', 'nmc-ico', '\u2620\uFE0F'));
    overCard.appendChild(overTitle);
    overCard.appendChild(el('div', 'nmc-sub', 'NEON METEOR CANNON'));
    var stats = el('div', 'nmc-stats');
    var statRefs = {};
    var statDefs = [['SCORE', 'score'], ['BEST', 'best'], ['WAVE', 'wave'], ['MAX COMBO', 'combo'], ['KILLS', 'kills'], ['BOSS', 'boss']];
    for (var si = 0; si < statDefs.length; si++) {
      var st = el('div', 'nmc-stat');
      st.appendChild(el('span', '', statDefs[si][0]));
      var sv = el('strong', '', '0');
      st.appendChild(sv);
      stats.appendChild(st);
      statRefs[statDefs[si][1]] = sv;
    }
    overCard.appendChild(stats);
    var retryBtn = el('button', 'nmc-btn', '\u21BA 다시 도전');
    retryBtn.type = 'button';
    overCard.appendChild(retryBtn);
    var backBtn = el('button', 'nmc-btn2', '\u2190 포털로');
    backBtn.type = 'button';
    overCard.appendChild(backBtn);
    overVeil.appendChild(overCard);
    host.appendChild(overVeil);

    /* ---------------- 3-4. 일시정지 ---------------- */
    var pauseVeil = el('div', 'nmc-veil');
    pauseVeil.hidden = true;
    var pauseCard = el('div', 'nmc-card');
    pauseCard.appendChild(el('div', 'nmc-ico', '\u23F8'));
    pauseCard.appendChild(el('div', 'nmc-title', '일시정지'));
    pauseCard.appendChild(el('div', 'nmc-sub', 'PAUSED'));
    var resumeBtn = el('button', 'nmc-btn', '\u25B6 계속하기');
    resumeBtn.type = 'button';
    pauseCard.appendChild(resumeBtn);
    var pauseBack = el('button', 'nmc-btn2', '\u2190 포털로');
    pauseBack.type = 'button';
    pauseCard.appendChild(pauseBack);
    pauseVeil.appendChild(pauseCard);
    host.appendChild(pauseVeil);

    /* ---------------- 3-5. 상태 ---------------- */
    var started = false;
    var over = false;
    var paused = false;
    var destroyed = false;
    var score = 0;
    var best = 0;
    var hearts = MAX_HEARTS;
    var wave = 1;
    var waveT = WAVE_TIME;
    var kills = 0;
    var bossKills = 0;
    var combo = 0;
    var maxCombo = 0;
    var comboT = 0;
    var feverT = 0;
    var tripleT = 0;
    var overT = 0;
    var empT = 0;
    var slowT = 0;
    var aim = -Math.PI / 2;
    var fireCd = 0;
    var muzzle = [0, 0];
    var shakeT = 0;
    var shakeMag = 0;
    var flash = 0;
    var flashColor = '255,90,122';
    var banner = null;
    var waveBanner = 0;
    var boss = null;
    var meteors = [];
    var bullets = [];
    var caps = [];
    var parts = [];
    var rings = [];
    var texts = [];
    var stars = [];
    var spawnT = 0;
    var clock = 0;
    var rafId = 0;
    var lastTs = 0;
    var bgCanvas = null;
    var aimPointer = null;

    try { best = Number(A.getBest ? A.getBest() : 0) || 0; } catch (e) { best = 0; }

    /* ---------------- 3-6. 초기화 ---------------- */
    function resetRun() {
      started = true;
      over = false;
      score = 0;
      hearts = MAX_HEARTS;
      wave = 1;
      waveT = WAVE_TIME;
      kills = 0;
      bossKills = 0;
      combo = 0;
      maxCombo = 0;
      comboT = 0;
      feverT = 0;
      tripleT = 0;
      overT = 0;
      empT = 0;
      slowT = 0;
      aim = -Math.PI / 2;
      fireCd = 0.2;
      meteors.length = 0;
      bullets.length = 0;
      caps.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      boss = null;
      spawnT = 0.7;
      waveBanner = 2.2;
      spawnMeteor('small', rand(90, 390), -30);
      spawnMeteor('medium', rand(90, 390), -190);
      spawnMeteor('small', rand(90, 390), -330);
      banner = { text: 'WAVE 1 — 방어선 가동', life: 2.2, max: 2.2 };
      overVeil.hidden = true;
      startVeil.hidden = true;
      pauseVeil.hidden = true;
      SFX.unlock();
      SFX.wave();
    }

    /* ---------------- 3-7. 유성 스폰 ---------------- */
    function spawnMeteor(kind, x, y, vx, vy) {
      kind = kind || 'small';
      var r, hp, scoreV;
      if (kind === 'large') { r = rand(36, 46); hp = 6; scoreV = 260; }
      else if (kind === 'medium') { r = rand(24, 30); hp = 3; scoreV = 130; }
      else { r = rand(12, 17); hp = 1; scoreV = 60; }
      var col = pick(METEOR_COLORS);
      var m = {
        kind: kind, x: x === undefined ? rand(46, VW - 46) : x,
        y: y === undefined ? -r - 20 : y,
        vx: vx === undefined ? rand(-18, 18) : vx,
        vy: vy === undefined ? rand(52, 86) + wave * 4.5 : vy,
        r: r, hp: hp, maxHp: hp, scoreV: scoreV,
        rot: rand(0, TAU), vr: rand(-1.2, 1.2),
        sides: irand(5, 8), col: col, hitT: 0, glow: rand(0, TAU),
        dead: false
      };
      meteors.push(m);
      return m;
    }

    function spawnWaveMeteor() {
      var w = wave;
      var roll = Math.random();
      var kind = 'small';
      if (w >= 3 && roll < 0.18) { kind = 'large'; }
      else if (w >= 2 && roll < 0.52) { kind = 'medium'; }
      var m = spawnMeteor(kind);
      m.x = rand(44 + m.r, VW - 44 - m.r);
      return m;
    }

    function spawnBoss() {
      var hp = 60 + wave * 12;
      boss = {
        x: VW / 2, y: -110, r: 66, hp: hp, maxHp: hp,
        rot: 0, dir: Math.random() < 0.5 ? -1 : 1,
        entering: true, hitT: 0, shieldHit: 0, dead: false,
        sides: 8, col: { edge: '#ff5ad8', core: '#ffd9f4' }
      };
      banner = { text: 'WARNING — CORE BOSS', life: 2.8, max: 2.8 };
      waveBanner = 2.8;
      SFX.boss();
      flash = 0.35;
      flashColor = '255,90,216';
    }

    /* ---------------- 3-8. 발사 ---------------- */
    function fire() {
      var fever = feverT > 0;
      var interval = overT > 0 ? FIRE_OVER : FIRE_BASE;
      if (fever) { interval = overT > 0 ? 0.075 : 0.11; }
      fireCd = interval;
      var spread = tripleT > 0 ? [-0.17, 0, 0.17] : [0];
      for (var s = 0; s < spread.length; s++) {
        for (var k = 0; k < 2; k++) {
          var side = k === 0 ? -1 : 1;
          var ox = VW / 2 + side * CANNON_GAP * 0.5;
          var oy = CANNON_Y - 12;
          var ang = aim + spread[s];
          bullets.push({
            x: ox, y: oy,
            vx: Math.cos(ang) * BULLET_SPEED,
            vy: Math.sin(ang) * BULLET_SPEED,
            r: fever ? 5.4 : (tripleT > 0 ? 3.4 : 3),
            dmg: fever ? 2 : 1,
            pierce: fever, gold: fever, life: 2.4, dead: false,
            px: ox, py: oy
          });
        }
        if (tripleT > 0 && s === 1) {
          /* 가운데 한 발 추가 */
          bullets.push({
            x: VW / 2, y: CANNON_Y - 12,
            vx: Math.cos(aim) * BULLET_SPEED * 1.04,
            vy: Math.sin(aim) * BULLET_SPEED * 1.04,
            r: 3.6, dmg: 1, pierce: false, gold: fever, life: 2.4, dead: false,
            px: VW / 2, py: CANNON_Y - 12
          });
        }
      }
      muzzle[0] = 1;
      muzzle[1] = 1;
      if (fever) { SFX.feverShot(); } else { SFX.shot(); }
    }

    /* ---------------- 3-9. 피격/파괴 ---------------- */
    function addCombo() {
      combo++;
      comboT = 2.2;
      if (combo > maxCombo) { maxCombo = combo; }
      if (combo >= FEVER_COMBO && feverT <= 0) {
        feverT = FEVER_TIME;
        combo = 0;
        SFX.fever();
        banner = { text: 'HYPER FEVER — 관통 골드 빔', life: 2.2, max: 2.2 };
        flash = 0.25;
        flashColor = '255,211,92';
        for (var i = 0; i < 26; i++) {
          var a = rand(0, TAU);
          parts.push({
            x: VW / 2, y: CANNON_Y - 30, vx: Math.cos(a) * rand(50, 260), vy: Math.sin(a) * rand(50, 260),
            life: rand(0.4, 1), max: 1, size: rand(1.5, 3.6), color: C.gold, type: 'spark', g: 60
          });
        }
      }
    }

    function damageMeteor(m, dmg) {
      m.hp -= dmg;
      m.hitT = 0.16;
      if (m.hp > 0) {
        SFX.hit();
        for (var i = 0; i < 5; i++) {
          var a = rand(0, TAU);
          parts.push({
            x: m.x, y: m.y, vx: Math.cos(a) * rand(30, 110), vy: Math.sin(a) * rand(30, 110),
            life: 0.3, max: 0.3, size: rand(1, 2.4), color: m.col.core, type: 'spark', g: 80
          });
        }
        return false;
      }
      return true;
    }

    function killMeteor(m, byBullet) {
      if (m.dead) { return; }
      m.dead = true;
      kills++;
      addCombo();
      var mult = 1 + Math.min(combo, 24) * 0.05;
      if (feverT > 0) { mult *= 2; }
      var gain = Math.round(m.scoreV * mult);
      score += gain;
      texts.push({ x: m.x, y: m.y - m.r * 0.4, text: '+' + gain, life: 0.7, max: 0.7, color: feverT > 0 ? C.gold : C.cyan2, size: m.kind === 'large' ? 18 : 13 });
      SFX.boom(m.kind === 'large');
      explode(m.x, m.y, m.r, m.col.edge, m.kind === 'large' ? 30 : 16);
      rings.push({ x: m.x, y: m.y, r: m.r * 0.4, max: m.r * 2.1, life: 0.4, maxLife: 0.4, color: m.col.edge });
      shakeT = Math.max(shakeT, m.kind === 'large' ? 0.22 : 0.1);
      shakeMag = Math.max(shakeMag, m.kind === 'large' ? 7 : 3);
      if (typeof A.addCoins === 'function') {
        if (m.kind === 'large') { try { A.addCoins(2, '유성 캐논'); } catch (e) { } }
        else if (kills % 8 === 0) { try { A.addCoins(1, '유성 캐논'); } catch (e) { } }
      }
      /* 분열 */
      if (m.kind === 'large') {
        spawnMeteor('medium', m.x - 16, m.y, -70, m.vy * 0.7);
        spawnMeteor('medium', m.x + 16, m.y, 70, m.vy * 0.7);
      } else if (m.kind === 'medium') {
        spawnMeteor('small', m.x - 10, m.y, -90, m.vy * 0.8);
        spawnMeteor('small', m.x + 10, m.y, 90, m.vy * 0.8);
      }
      if (byBullet && Math.random() < 0.11) { dropCapsule(m.x, m.y); }
    }

    function explode(x, y, r, color, n) {
      for (var i = 0; i < n; i++) {
        var a = rand(0, TAU);
        var sp = rand(40, 260);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rand(0.3, 0.85), max: 0.85, size: rand(1.2, 3.4),
          color: i % 3 === 0 ? C.white : color, type: 'spark', g: 140
        });
      }
    }

    function dropCapsule(x, y) {
      var type = pick(['triple', 'over', 'emp']);
      caps.push({ x: x, y: y, vy: 74, type: type, rot: rand(0, TAU), t: 0, dead: false });
    }

    function collectCapsule(cp) {
      if (cp.dead) { return; }
      cp.dead = true;
      SFX.power();
      var label = cp.type === 'triple' ? 'TRIPLE' : (cp.type === 'over' ? 'OVERDRIVE' : 'EMP');
      var col = cp.type === 'triple' ? C.cyan : (cp.type === 'over' ? C.gold : C.violet);
      texts.push({ x: cp.x, y: cp.y - 16, text: label, life: 1, max: 1, color: col, size: 16 });
      banner = { text: label + ' 획득', life: 1.3, max: 1.3 };
      for (var i = 0; i < 14; i++) {
        var a = rand(0, TAU);
        parts.push({
          x: cp.x, y: cp.y, vx: Math.cos(a) * rand(30, 120), vy: Math.sin(a) * rand(30, 120),
          life: 0.5, max: 0.5, size: rand(1.2, 2.8), color: col, type: 'spark', g: 40
        });
      }
      rings.push({ x: cp.x, y: cp.y, r: 10, max: 70, life: 0.45, maxLife: 0.45, color: col });
      if (cp.type === 'triple') { tripleT = TRIPLE_TIME; }
      else if (cp.type === 'over') { overT = OVER_TIME; }
      else {
        empT = 0.5;
        slowT = 3;
        flash = 0.3;
        flashColor = '169,139,255';
        SFX.emp();
        for (var j = 0; j < meteors.length; j++) {
          var m = meteors[j];
          if (!m.dead) { m.hp -= 2; m.hitT = 0.2; }
        }
        if (boss && !boss.dead) { boss.hp -= 4; boss.hitT = 0.2; }
      }
    }

    /* ---------------- 3-10. 보스 ---------------- */
    function bossShieldBlocked(ang) {
      /* 3개 아크(70도) + 3개 틈(50도) 회전 */
      var a = (ang - boss.rot) % TAU;
      if (a < 0) { a += TAU; }
      for (var i = 0; i < 3; i++) {
        var c = i * (TAU / 3);
        var d = Math.abs(((a - c + Math.PI) % TAU + TAU) % TAU - Math.PI);
        if (d < (70 * Math.PI / 180) / 2) { return true; }
      }
      return false;
    }

    function hitBoss(b, dmg, bx, by, pierce) {
      if (!b || b.dead) { return; }
      var ang = Math.atan2(by - b.y, bx - b.x);
      if (b.entering) {
        b.hp -= dmg;
      } else if (bossShieldBlocked(ang)) {
        b.shieldHit = 0.25;
        for (var i = 0; i < 4; i++) {
          var a = ang + rand(-0.5, 0.5);
          parts.push({
            x: b.x + Math.cos(ang) * b.r * 0.9, y: b.y + Math.sin(ang) * b.r * 0.9,
            vx: Math.cos(a) * rand(40, 140), vy: Math.sin(a) * rand(40, 140),
            life: 0.3, max: 0.3, size: rand(1, 2.6), color: C.cyan, type: 'spark', g: 40
          });
        }
        return;
      } else {
        b.hp -= dmg;
      }
      b.hitT = 0.14;
      if (b.hp <= 0) {
        b.dead = true;
        bossKills++;
        score += 1500 + wave * 200;
        texts.push({ x: b.x, y: b.y, text: 'BOSS DOWN +' + num(1500 + wave * 200), life: 1.4, max: 1.4, color: C.gold, size: 20 });
        SFX.boom(true);
        explode(b.x, b.y, b.r, '#ff5ad8', 60);
        rings.push({ x: b.x, y: b.y, r: 20, max: 300, life: 0.8, maxLife: 0.8, color: C.gold });
        shakeT = 0.5; shakeMag = 12;
        flash = 0.4; flashColor = '255,211,92';
        if (typeof A.addCoins === 'function') { try { A.addCoins(6, '유성 캐논'); } catch (e) { } }
        for (var c = 0; c < 3; c++) { dropCapsule(b.x + rand(-40, 40), b.y + rand(-20, 20)); }
        boss = null;
      }
    }

    /* ---------------- 3-11. 업데이트 ---------------- */
    function update(dt) {
      clock += dt;
      if (!started || over) { return; }

      /* 타이머 */
      var slow = slowT > 0 ? 0.34 : 1;
      feverT = Math.max(0, feverT - dt);
      tripleT = Math.max(0, tripleT - dt);
      overT = Math.max(0, overT - dt);
      empT = Math.max(0, empT - dt);
      slowT = Math.max(0, slowT - dt);
      comboT = Math.max(0, comboT - dt);
      if (comboT <= 0 && combo > 0) { combo = 0; }
      shakeT = Math.max(0, shakeT - dt);
      flash = Math.max(0, flash - dt * 2.2);
      waveBanner = Math.max(0, waveBanner - dt);
      if (banner) {
        banner.life -= dt;
        if (banner.life <= 0) { banner = null; }
      }
      muzzle[0] = Math.max(0, muzzle[0] - dt * 7);
      muzzle[1] = Math.max(0, muzzle[1] - dt * 7);

      /* 웨이브 */
      waveT -= dt;
      if (waveT <= 0) {
        wave++;
        waveT = WAVE_TIME;
        banner = { text: 'WAVE ' + wave, life: 1.8, max: 1.8 };
        SFX.wave();
        if (wave % 3 === 0 && !boss) { spawnBoss(); }
      }

      /* 스폰 */
      spawnT -= dt;
      if (spawnT <= 0) {
        var interval = Math.max(0.42, 1.5 - wave * 0.12);
        spawnT = interval * rand(0.7, 1.25);
        if (boss) { spawnT *= 1.5; }
        spawnWaveMeteor();
      }

      /* 발사 */
      fireCd -= dt;
      if (fireCd <= 0) { fire(); }

      /* 유성 */
      for (var i = meteors.length - 1; i >= 0; i--) {
        var m = meteors[i];
        if (m.dead) { meteors.splice(i, 1); continue; }
        m.rot += m.vr * dt;
        m.glow += dt * 2;
        m.hitT = Math.max(0, m.hitT - dt);
        m.x += m.vx * dt * slow;
        m.y += m.vy * dt * slow;
        if (m.x < 24 + m.r * 0.3) { m.x = 24 + m.r * 0.3; m.vx = Math.abs(m.vx); }
        if (m.x > VW - 24 - m.r * 0.3) { m.x = VW - 24 - m.r * 0.3; m.vx = -Math.abs(m.vx); }
        if (m.y + m.r * 0.7 >= SHIELD_Y) {
          meteors.splice(i, 1);
          shieldHit(m);
          continue;
        }
      }

      /* 보스 */
      if (boss && !boss.dead) {
        boss.rot += dt * 1.5;
        boss.hitT = Math.max(0, boss.hitT - dt);
        boss.shieldHit = Math.max(0, boss.shieldHit - dt);
        if (boss.entering) {
          boss.y += 64 * dt;
          if (boss.y >= 240) { boss.y = 240; boss.entering = false; }
        } else {
          boss.x += boss.dir * 54 * dt;
          if (boss.x < 120) { boss.x = 120; boss.dir = 1; }
          if (boss.x > VW - 120) { boss.x = VW - 120; boss.dir = -1; }
          boss.y = 240 + Math.sin(clock * 1.4) * 18;
          if (boss.y + boss.r > SHIELD_Y + 30) { boss.y = SHIELD_Y + 30 - boss.r; }
        }
      }

      /* 탄환 */
      for (var bi = bullets.length - 1; bi >= 0; bi--) {
        var b = bullets[bi];
        if (b.dead) { bullets.splice(bi, 1); continue; }
        b.px = b.x;
        b.py = b.y;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        if (b.life <= 0 || b.y < -30 || b.x < -20 || b.x > VW + 20) {
          bullets.splice(bi, 1);
          continue;
        }
        var consumed = false;
        /* 캡슐 명중 */
        for (var ci = 0; ci < caps.length; ci++) {
          var cp = caps[ci];
          if (!cp.dead && dist2(b.x, b.y, cp.x, cp.y) < (18 + b.r) * (18 + b.r)) {
            collectCapsule(cp);
            if (!b.pierce) { consumed = true; }
            break;
          }
        }
        if (consumed) { bullets.splice(bi, 1); continue; }
        /* 보스 */
        if (boss && !boss.dead && dist2(b.x, b.y, boss.x, boss.y) < (boss.r + b.r) * (boss.r + b.r)) {
          hitBoss(boss, b.dmg, b.x, b.y, b.pierce);
          if (!b.pierce) { bullets.splice(bi, 1); }
          continue;
        }
        /* 유성 */
        for (var mi = meteors.length - 1; mi >= 0; mi--) {
          var mt = meteors[mi];
          if (mt.dead) { continue; }
          if (dist2(b.x, b.y, mt.x, mt.y) < (mt.r * 0.92 + b.r) * (mt.r * 0.92 + b.r)) {
            var dead = damageMeteor(mt, b.dmg);
            if (dead) { killMeteor(mt, true); }
            if (!b.pierce) { consumed = true; }
            break;
          }
        }
        if (consumed) { bullets.splice(bi, 1); }
      }

      /* 캡슐 */
      for (var cpi = caps.length - 1; cpi >= 0; cpi--) {
        var cap = caps[cpi];
        if (cap.dead) { caps.splice(cpi, 1); continue; }
        cap.y += cap.vy * dt * slow;
        cap.rot += dt * 2.2;
        cap.t += dt;
        if (cap.y > SHIELD_Y + 20) { caps.splice(cpi, 1); }
      }

      /* 파티클 */
      updateFx(dt);
    }

    function updateFx(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.g || 0) * dt;
        p.vx *= 0.985;
      }
      for (i = rings.length - 1; i >= 0; i--) {
        rings[i].life -= dt;
        if (rings[i].life <= 0) { rings.splice(i, 1); }
      }
      for (i = texts.length - 1; i >= 0; i--) {
        texts[i].life -= dt;
        texts[i].y -= dt * 30;
        if (texts[i].life <= 0) { texts.splice(i, 1); }
      }
    }

    function shieldHit(m) {
      hearts--;
      sfxShield();
      flash = 0.5;
      flashColor = '255,90,122';
      shakeT = 0.5;
      shakeMag = 11;
      explode(m.x, SHIELD_Y - 8, m.r, '#ff5a7a', 26);
      rings.push({ x: m.x, y: SHIELD_Y, r: 10, max: 120, life: 0.5, maxLife: 0.5, color: C.red });
      texts.push({ x: m.x, y: SHIELD_Y - 26, text: '-1', life: 0.9, max: 0.9, color: C.red, size: 22 });
      if (hearts <= 0) { gameOver(); }
    }

    function sfxShield() { SFX.shield(); }

    function gameOver() {
      over = true;
      hearts = 0;
      SFX.over();
      if (score > best) {
        best = score;
        if (typeof A.setBest === 'function') { try { A.setBest(best); } catch (e) { } }
      }
      statRefs.score.textContent = num(score);
      statRefs.best.textContent = num(best);
      statRefs.wave.textContent = String(wave);
      statRefs.combo.textContent = String(maxCombo);
      statRefs.kills.textContent = String(kills);
      statRefs.boss.textContent = String(bossKills);
      overTitle.textContent = 'DEFENSE FAILED';
      overVeil.hidden = false;
    }

    /* ---------------- 3-12. 조준 ---------------- */
    function setAimFromPoint(x, y) {
      var dx = x - VW / 2;
      var dy = y - (CANNON_Y - 10);
      var ang = Math.atan2(dy, dx);
      /* 위쪽 반원으로 제한 */
      if (ang > -0.18) { ang = -0.18; }
      if (ang < -Math.PI + 0.18) { ang = -Math.PI + 0.18; }
      aim = ang;
    }

    /* ---------------- 3-13. 그리기 ---------------- */
    function buildBg() {
      bgCanvas = document.createElement('canvas');
      bgCanvas.width = VW;
      bgCanvas.height = VH;
      var b = bgCanvas.getContext('2d');
      var g = b.createLinearGradient(0, 0, 0, VH);
      g.addColorStop(0, '#0a0618');
      g.addColorStop(0.45, '#070a18');
      g.addColorStop(1, '#03050c');
      b.fillStyle = g;
      b.fillRect(0, 0, VW, VH);
      /* 성운 */
      for (var i = 0; i < 5; i++) {
        var x = (i * 113 + 40) % VW;
        var y = 80 + i * 120;
        var rg = b.createRadialGradient(x, y, 4, x, y, 200);
        rg.addColorStop(0, i % 2 ? 'rgba(255,90,216,0.10)' : 'rgba(77,232,255,0.10)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        b.fillStyle = rg;
        b.fillRect(0, 0, VW, VH);
      }
      /* 별 */
      for (i = 0; i < 150; i++) {
        var sx = Math.random() * VW;
        var sy = Math.random() * (SHIELD_Y - 30);
        var r = Math.random() * 1.4 + 0.3;
        b.fillStyle = 'rgba(220,240,255,' + (0.1 + Math.random() * 0.5) + ')';
        b.beginPath();
        b.arc(sx, sy, r, 0, TAU);
        b.fill();
      }
      /* 원경 행성 */
      var pg = b.createRadialGradient(400, 150, 10, 400, 150, 120);
      pg.addColorStop(0, 'rgba(120,90,190,0.35)');
      pg.addColorStop(0.65, 'rgba(70,40,120,0.18)');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = pg;
      b.beginPath();
      b.arc(400, 150, 120, 0, TAU);
      b.fill();
      /* 하단 지평선 실루엣 */
      b.fillStyle = 'rgba(8,16,30,0.9)';
      b.beginPath();
      b.moveTo(0, SHIELD_Y + 10);
      for (var sx2 = 0; sx2 <= VW; sx2 += 24) {
        var hh = 8 + Math.sin(sx2 * 0.13) * 5 + ((sx2 * 7) % 11);
        b.lineTo(sx2, SHIELD_Y + 10 - hh);
      }
      b.lineTo(VW, SHIELD_Y + 10);
      b.closePath();
      b.fill();
    }

    function drawShield(t) {
      ctx.save();
      /* 실드 라인 */
      var g = ctx.createLinearGradient(0, SHIELD_Y - 10, 0, SHIELD_Y + 8);
      g.addColorStop(0, 'rgba(77,232,255,0)');
      g.addColorStop(0.5, 'rgba(77,232,255,0.35)');
      g.addColorStop(1, 'rgba(77,232,255,0.05)');
      ctx.fillStyle = g;
      ctx.fillRect(0, SHIELD_Y - 10, VW, 18);
      ctx.strokeStyle = 'rgba(120,240,255,' + (0.55 + Math.sin(t * 4) * 0.2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, SHIELD_Y);
      for (var x = 0; x <= VW; x += 12) {
        ctx.lineTo(x, SHIELD_Y + Math.sin(x * 0.08 + t * 3) * 2.2);
      }
      ctx.stroke();
      /* 위로 흐르는 파동 */
      for (var i = 0; i < 5; i++) {
        var ph = (t * 0.35 + i * 0.2) % 1;
        ctx.strokeStyle = 'rgba(77,232,255,' + (1 - ph) * 0.18 + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, SHIELD_Y - ph * 60);
        ctx.lineTo(VW, SHIELD_Y - ph * 60);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawMeteor(m) {
      var col = m.col;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);
      var r = m.r;
      /* 글로우 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.5);
      g.addColorStop(0, rgba(col.edge, 0.5));
      g.addColorStop(1, rgba(col.edge, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.5, 0, TAU);
      ctx.fill();
      ctx.restore();
      /* 다각형 */
      ctx.beginPath();
      for (var i = 0; i < m.sides; i++) {
        var a = (i / m.sides) * TAU + Math.sin(m.glow + i) * 0.06;
        var rad = r * (0.9 + (i % 2) * 0.1);
        var px = Math.cos(a) * rad;
        var py = Math.sin(a) * rad;
        if (i === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
      }
      ctx.closePath();
      var g2 = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
      g2.addColorStop(0, col.core);
      g2.addColorStop(0.55, col.edge);
      g2.addColorStop(1, 'rgba(8,6,20,0.95)');
      ctx.fillStyle = g2;
      ctx.fill();
      ctx.strokeStyle = m.hitT > 0 ? '#ffffff' : rgba(col.core, 0.9);
      ctx.lineWidth = m.hitT > 0 ? 3 : 1.8;
      ctx.stroke();
      /* 균열 */
      ctx.strokeStyle = 'rgba(10,6,20,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.2);
      ctx.lineTo(-r * 0.1, r * 0.1);
      ctx.lineTo(r * 0.2, -r * 0.3);
      ctx.moveTo(-r * 0.1, r * 0.1);
      ctx.lineTo(r * 0.35, r * 0.45);
      ctx.stroke();
      ctx.restore();
      /* HP 숫자 (회전 없이) */
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.font = '800 ' + Math.max(11, Math.round(r * 0.62)) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(4,7,16,0.85)';
      ctx.strokeText(String(Math.max(0, m.hp)), 0, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(Math.max(0, m.hp)), 0, 1);
      ctx.restore();
    }

    function drawBoss(b, t) {
      ctx.save();
      ctx.translate(b.x, b.y);
      /* 글로우 */
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var g = ctx.createRadialGradient(0, 0, 10, 0, 0, b.r * 1.9);
      g.addColorStop(0, 'rgba(255,90,216,0.4)');
      g.addColorStop(1, 'rgba(255,90,216,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 1.9, 0, TAU);
      ctx.fill();
      ctx.restore();
      /* 코어 본체 */
      ctx.save();
      ctx.rotate(b.rot * 0.4);
      ctx.beginPath();
      for (var i = 0; i < b.sides; i++) {
        var a = (i / b.sides) * TAU;
        var rr = b.r * (i % 2 ? 0.82 : 1);
        var px = Math.cos(a) * rr;
        var py = Math.sin(a) * rr;
        if (i === 0) { ctx.moveTo(px, py); } else { ctx.lineTo(px, py); }
      }
      ctx.closePath();
      var g2 = ctx.createRadialGradient(-20, -20, 8, 0, 0, b.r);
      g2.addColorStop(0, b.hitT > 0 ? '#ffffff' : '#ffd9f4');
      g2.addColorStop(0.5, '#ff5ad8');
      g2.addColorStop(1, '#3a0a30');
      ctx.fillStyle = g2;
      ctx.fill();
      ctx.strokeStyle = b.shieldHit > 0 ? '#ffffff' : 'rgba(255,200,245,0.9)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      /* 눈 */
      ctx.fillStyle = 'rgba(20,4,18,0.9)';
      ctx.beginPath();
      ctx.ellipse(-b.r * 0.28, -b.r * 0.08, b.r * 0.13, b.r * 0.2, 0, 0, TAU);
      ctx.ellipse(b.r * 0.28, -b.r * 0.08, b.r * 0.13, b.r * 0.2, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffe9ff';
      ctx.beginPath();
      ctx.arc(-b.r * 0.25, -b.r * 0.12, b.r * 0.05, 0, TAU);
      ctx.arc(b.r * 0.31, -b.r * 0.12, b.r * 0.05, 0, TAU);
      ctx.fill();
      ctx.restore();
      /* 회전 실드 3아크 */
      ctx.save();
      ctx.rotate(b.rot);
      for (var s = 0; s < 3; s++) {
        var c0 = s * (TAU / 3) - (70 * Math.PI / 180) / 2;
        var c1 = s * (TAU / 3) + (70 * Math.PI / 180) / 2;
        ctx.strokeStyle = b.shieldHit > 0 ? 'rgba(255,255,255,0.95)' : 'rgba(120,240,255,0.8)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, b.r + 12, c0, c1);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,90,216,0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, b.r + 20, c0, c1);
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
      /* 체력 바 */
      var bw = 320;
      var bx = (VW - bw) / 2;
      var by = 104;
      ctx.save();
      ctx.fillStyle = 'rgba(10,4,20,0.8)';
      roundRect(ctx, bx - 3, by - 3, bw + 6, 20, 10);
      ctx.fill();
      var pct = clamp(b.hp / b.maxHp, 0, 1);
      var gb = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      gb.addColorStop(0, '#ff5ad8');
      gb.addColorStop(0.55, '#ffd35c');
      gb.addColorStop(1, '#4de8ff');
      ctx.fillStyle = gb;
      roundRect(ctx, bx, by, Math.max(0, bw * pct), 14, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      roundRect(ctx, bx, by, bw, 14, 7);
      ctx.stroke();
      ctx.fillStyle = '#ffd9f4';
      ctx.font = '800 10px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CORE BOSS  ' + Math.max(0, Math.ceil(b.hp)) + ' / ' + b.maxHp, VW / 2, by + 7);
      ctx.restore();
    }

    function drawCapsule(cp) {
      var col = cp.type === 'triple' ? C.cyan : (cp.type === 'over' ? C.gold : C.violet);
      var label = cp.type === 'triple' ? 'T' : (cp.type === 'over' ? 'O' : 'E');
      ctx.save();
      ctx.translate(cp.x, cp.y);
      ctx.rotate(Math.sin(cp.t * 3) * 0.25);
      ctx.shadowColor = col;
      ctx.shadowBlur = 14;
      roundRect(ctx, -15, -15, 30, 30, 9);
      ctx.fillStyle = 'rgba(8,10,22,0.9)';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = col;
      ctx.font = '800 16px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 1);
      /* 회전 링 */
      ctx.strokeStyle = rgba(col, 0.6);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 20 + Math.sin(cp.t * 4) * 2, cp.rot, cp.rot + 4);
      ctx.stroke();
      ctx.restore();
    }

    function drawCannon(t) {
      for (var i = 0; i < 2; i++) {
        var baseX = VW / 2 + (i === 0 ? -CANNON_GAP : CANNON_GAP) * 0.5;
        ctx.save();
        ctx.translate(baseX, CANNON_Y);
        /* 받침 */
        ctx.fillStyle = 'rgba(14,30,52,0.95)';
        roundRect(ctx, -20, -6, 40, 30, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(77,232,255,0.4)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        /* 포신 */
        ctx.rotate(aim + Math.PI / 2);
        var g = ctx.createLinearGradient(0, 0, 0, -46);
        g.addColorStop(0, '#2b5b86');
        g.addColorStop(1, '#9ef7ff');
        roundRect(ctx, -7, -46, 14, 50, 6);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(160,250,255,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
        /* 머즐 */
        if (muzzle[i] > 0) {
          ctx.globalAlpha = muzzle[i];
          ctx.fillStyle = feverT > 0 ? C.gold : C.cyan2;
          ctx.beginPath();
          ctx.arc(0, -48, 14 * muzzle[i], 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        /* 코어 */
        ctx.save();
        ctx.translate(baseX, CANNON_Y + 2);
        ctx.fillStyle = feverT > 0 ? C.gold : C.cyan;
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, 5 + Math.sin(t * 5 + i) * 1.2, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      /* 조준 가이드 */
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = feverT > 0 ? C.gold : C.cyan;
      ctx.setLineDash([6, 10]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(VW / 2, CANNON_Y - 30);
      ctx.lineTo(VW / 2 + Math.cos(aim) * 460, CANNON_Y - 30 + Math.sin(aim) * 460);
      ctx.stroke();
      ctx.restore();
    }

    function drawHud(t) {
      ctx.save();
      var g = ctx.createLinearGradient(0, 0, 0, HUD_H);
      g.addColorStop(0, 'rgba(12,8,28,0.96)');
      g.addColorStop(1, 'rgba(5,7,16,0.86)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VW, HUD_H);
      ctx.strokeStyle = 'rgba(255,90,216,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, HUD_H - 0.5);
      ctx.lineTo(VW, HUD_H - 0.5);
      ctx.stroke();

      /* 하트 */
      for (var i = 0; i < MAX_HEARTS; i++) {
        ctx.save();
        ctx.translate(22 + i * 27, 30);
        var alive = i < hearts;
        ctx.fillStyle = alive ? '#ff5a7a' : 'rgba(90,60,80,0.45)';
        if (alive) { ctx.shadowColor = 'rgba(255,90,122,0.8)'; ctx.shadowBlur = 10; }
        ctx.beginPath();
        ctx.moveTo(0, 7);
        ctx.bezierCurveTo(-12, -2, -9, -12, 0, -6);
        ctx.bezierCurveTo(9, -12, 12, -2, 0, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(255,160,230,0.85)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('WAVE ' + wave, 16, 62);
      ctx.fillStyle = 'rgba(200,220,255,0.7)';
      ctx.font = '600 10px ' + FONT;
      ctx.fillText('NEXT ' + Math.max(0, Math.ceil(waveT)) + 's', 16, 78);

      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,160,230,0.8)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('SCORE', VW - 16, 26);
      ctx.fillStyle = '#ffe08a';
      ctx.font = '800 21px ' + FONT;
      ctx.fillText(num(score), VW - 16, 50);
      ctx.fillStyle = 'rgba(160,200,235,0.7)';
      ctx.font = '600 10.5px ' + FONT;
      ctx.fillText('BEST ' + num(best), VW - 16, 68);

      /* 콤보 */
      if (combo > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = combo >= 10 ? C.gold : C.cyan2;
        ctx.font = '800 15px ' + FONT;
        ctx.fillText(combo + ' COMBO', VW / 2, 62);
      }
      /* 상태 아이콘 */
      var sx = VW / 2 - 52;
      var sy = 78;
      var items = [
        { on: tripleT > 0, label: 'T', col: C.cyan, v: tripleT },
        { on: overT > 0, label: 'O', col: C.gold, v: overT },
        { on: feverT > 0, label: 'F', col: C.pink, v: feverT }
      ];
      for (var k = 0; k < items.length; k++) {
        ctx.save();
        ctx.globalAlpha = items[k].on ? 1 : 0.28;
        ctx.fillStyle = items[k].on ? items[k].col : 'rgba(120,140,170,0.5)';
        ctx.font = '800 10px ' + FONT;
        ctx.textAlign = 'left';
        ctx.fillText(items[k].label + (items[k].on ? ' ' + Math.ceil(items[k].v) : ''), sx + k * 46, sy);
        ctx.restore();
      }
      /* 콤보 게이지 */
      if (feverT <= 0) {
        var gp = clamp(combo / FEVER_COMBO, 0, 1);
        ctx.fillStyle = 'rgba(120,140,170,0.2)';
        roundRect(ctx, VW / 2 - 45, 84, 90, 5, 2.5);
        ctx.fill();
        ctx.fillStyle = C.pink;
        roundRect(ctx, VW / 2 - 45, 84, 90 * gp, 5, 2.5);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBottomPanel() {
      ctx.save();
      var g = ctx.createLinearGradient(0, BOTTOM_TOP, 0, VH);
      g.addColorStop(0, 'rgba(8,12,24,0.6)');
      g.addColorStop(1, 'rgba(4,7,14,0.95)');
      ctx.fillStyle = g;
      ctx.fillRect(0, BOTTOM_TOP, VW, VH - BOTTOM_TOP);
      ctx.strokeStyle = 'rgba(77,232,255,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, BOTTOM_TOP + 0.5);
      ctx.lineTo(VW, BOTTOM_TOP + 0.5);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(160,210,240,0.65)';
      ctx.font = '700 10px ' + FONT;
      ctx.fillText('DRAG TO AIM · AUTO FIRE', VW / 2, BOTTOM_TOP + 15);
      /* 남은 캡슐/파워 표시 */
      ctx.textAlign = 'left';
      ctx.fillStyle = tripleT > 0 ? C.cyan : 'rgba(120,150,180,0.45)';
      ctx.font = '800 11px ' + FONT;
      ctx.fillText('TRIPLE ' + (tripleT > 0 ? tripleT.toFixed(1) : '-'), 16, BOTTOM_TOP + 33);
      ctx.fillStyle = overT > 0 ? C.gold : 'rgba(120,150,180,0.45)';
      ctx.fillText('OVER ' + (overT > 0 ? overT.toFixed(1) : '-'), 176, BOTTOM_TOP + 33);
      ctx.textAlign = 'right';
      ctx.fillStyle = feverT > 0 ? C.pink : 'rgba(120,150,180,0.45)';
      ctx.fillText(feverT > 0 ? 'FEVER ' + feverT.toFixed(1) : 'FEVER -', VW - 16, BOTTOM_TOP + 33);
      ctx.restore();
    }

    function drawBullets() {
      for (var i = 0; i < bullets.length; i++) {
        var b = bullets[i];
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var col = b.gold ? C.gold : (b.pierce ? C.pink : C.cyan);
        var tg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 3.2);
        tg.addColorStop(0, rgba(b.gold ? '#ffe9a8' : '#d8fbff', 0.55));
        tg.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 3.2, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = col;
        ctx.lineWidth = b.r * 0.95;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(b.px - (b.x - b.px) * 0.55, b.py - (b.y - b.py) * 0.55);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.66, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawParticles() {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = clamp(p.life / p.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawRings() {
      for (var i = 0; i < rings.length; i++) {
        var r = rings[i];
        var k = 1 - r.life / r.maxLife;
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.85;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2.6 * (1 - k) + 0.6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, lerp(r.r, r.max, k), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawTexts() {
      for (var i = 0; i < texts.length; i++) {
        var tx = texts[i];
        ctx.save();
        ctx.globalAlpha = clamp(tx.life / tx.max, 0, 1);
        ctx.font = '800 ' + tx.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = tx.color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x, tx.y);
        ctx.restore();
      }
    }

    function drawBanner() {
      if (!banner) { return; }
      var a = clamp(banner.life / banner.max, 0, 1);
      var y = 118;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 2);
      ctx.fillStyle = 'rgba(16,8,30,0.88)';
      roundRect(ctx, 36, y, VW - 72, 38, 19);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,90,216,0.5)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ffd9f4';
      ctx.font = '800 14px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(banner.text, VW / 2, y + 19);
      ctx.restore();
    }

    function draw(t) {
      var sx = 0;
      var sy = 0;
      if (shakeT > 0) {
        var m = shakeMag * (shakeT / 0.3);
        sx = rand(-m, m);
        sy = rand(-m, m);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#03050c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(canvas.width / VW, 0, 0, canvas.height / VH, 0, 0);
      ctx.translate(sx, sy);
      if (bgCanvas) { ctx.drawImage(bgCanvas, 0, 0); }
      else { ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, VW, VH); }

      drawShield(t);
      for (var i = 0; i < meteors.length; i++) { drawMeteor(meteors[i]); }
      if (boss && !boss.dead) { drawBoss(boss, t); }
      for (i = 0; i < caps.length; i++) { drawCapsule(caps[i]); }
      drawBullets();
      drawCannon(t);
      drawParticles();
      drawRings();
      drawTexts();
      drawHud(t);
      drawBottomPanel();
      drawBanner();

      if (flash > 0) {
        ctx.save();
        ctx.globalAlpha = clamp(flash, 0, 0.55);
        ctx.fillStyle = 'rgba(' + flashColor + ',0.5)';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
      /* 비네트 */
      ctx.save();
      var v = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.36, VW / 2, VH / 2, VH * 0.74);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.42)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, VW, VH);
      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    /* ---------------- 3-14. 입력 ---------------- */
    function toVirtual(clientX, clientY) {
      var r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) { return { x: -999, y: -999 }; }
      return {
        x: (clientX - r.left) / r.width * VW,
        y: (clientY - r.top) / r.height * VH
      };
    }

    function tryTapCapsule(p) {
      for (var i = 0; i < caps.length; i++) {
        var cp = caps[i];
        if (!cp.dead && dist2(p.x, p.y, cp.x, cp.y) < 40 * 40) {
          collectCapsule(cp);
          return true;
        }
      }
      return false;
    }

    function onPointerDown(e) {
      if (paused || !overVeil.hidden) { return; }
      SFX.unlock();
      var p = toVirtual(e.clientX, e.clientY);
      if (started && !over && tryTapCapsule(p)) { return; }
      aimPointer = p;
      setAimFromPoint(p.x, p.y);
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
      }
    }

    function onPointerMove(e) {
      if (!aimPointer) { return; }
      var p = toVirtual(e.clientX, e.clientY);
      aimPointer = p;
      setAimFromPoint(p.x, p.y);
    }

    function onPointerUp() { aimPointer = null; }

    function onKey(e) {
      var t = e.target;
      if (t) {
        var tag = (t.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable) { return; }
      }
      if (!started) { return; }
      var k = e.key;
      var handled = true;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { aim -= 0.07; }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { aim += 0.07; }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { aim = -Math.PI / 2; }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { aim = -Math.PI / 2; }
      else if (k === ' ') { fireCd = 0; }
      else if (k === 'p' || k === 'P' || k === 'Escape') { togglePause(); }
      else { handled = false; }
      aim = clamp(aim, -Math.PI + 0.18, -0.18);
      if (handled) {
        e.preventDefault();
        SFX.unlock();
      }
    }

    /* ---------------- 3-15. 일시정지 ---------------- */
    function setPaused(v) {
      v = !!v;
      if (paused === v) { return; }
      paused = v;
      pauseVeil.hidden = !v;
      if (!v) { lastTs = 0; }
    }

    function togglePause() {
      if (!started || over) { return; }
      var next = !paused;
      setPaused(next);
      try {
        var btn = document.getElementById('glStagePauseBtn');
        if (btn) { btn.setAttribute('aria-pressed', next ? 'true' : 'false'); }
      } catch (e) { }
    }

    if (typeof A.setPauseHandler === 'function') {
      A.setPauseHandler(function (v) { setPaused(v); });
    }

    function onVisibility() {
      if (document.hidden && started && !over) {
        if (typeof A.setPauseHandler === 'function') { setPaused(true); }
      }
    }

    /* ---------------- 3-16. 리사이즈/루프 ---------------- */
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
    }

    function loop(ts) {
      if (destroyed) { return; }
      rafId = window.requestAnimationFrame(loop);
      if (!lastTs) { lastTs = ts; }
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (!paused) { update(dt); }
      draw(ts / 1000);
    }

    /* ---------------- 3-17. 핸들러 ---------------- */
    startBtn.addEventListener('click', function () {
      resetRun();
      SFX.unlock();
    });
    retryBtn.addEventListener('click', function () {
      resetRun();
      SFX.unlock();
    });
    backBtn.addEventListener('click', function () {
      if (A.back) { A.back(); }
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

    resize();
    buildBg();
    startVeil.hidden = false;
    overVeil.hidden = true;
    pauseVeil.hidden = true;
    rafId = window.requestAnimationFrame(loop);

    /* ---------------- 3-18. 정리/공개 ---------------- */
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
      meteors.length = 0;
      bullets.length = 0;
      caps.length = 0;
      parts.length = 0;
      rings.length = 0;
      texts.length = 0;
      bgCanvas = null;
    }

    return {
      destroy: destroy,
      pause: function () { setPaused(true); },
      resume: function () { setPaused(false); lastTs = 0; },
      restart: function () { resetRun(); },
      resize: resize,
      __qa: function () {
        return {
          started: started,
          over: over,
          paused: paused,
          score: score,
          best: best,
          hearts: hearts,
          wave: wave,
          waveT: Math.round(waveT * 10) / 10,
          kills: kills,
          bossKills: bossKills,
          combo: combo,
          maxCombo: maxCombo,
          fever: Math.round(feverT * 10) / 10,
          triple: Math.round(tripleT * 10) / 10,
          overdrive: Math.round(overT * 10) / 10,
          aim: Math.round(aim * 100) / 100,
          meteors: meteors.filter(function (m) { return !m.dead; }).length,
          bullets: bullets.length,
          capsules: caps.length,
          boss: boss ? { hp: Math.round(boss.hp), maxHp: boss.maxHp, y: Math.round(boss.y) } : null
        };
      },
      __qaAim: function (x, y) { setAimFromPoint(x, y); },
      __qaSpawn: function (kind) { return spawnMeteor(kind, 240, 120, 0, 30); },
      __qaBoss: function () { spawnBoss(); return boss; },
      __qaCapsule: function (type) { dropCapsule(240, 300); if (type) { caps[caps.length - 1].type = type; } return caps[caps.length - 1]; },
      __qaCollect: function () { if (caps.length) { collectCapsule(caps[caps.length - 1]); } },
      __qaFever: function () { combo = FEVER_COMBO - 1; addCombo(); },
      __qaDamage: function () { shieldHit({ x: 240, r: 20 }); },
      __qaKillAll: function () { for (var i = 0; i < meteors.length; i++) { if (!meteors[i].dead) { killMeteor(meteors[i], false); } } },
      __qaKillOne: function () {
        for (var i = 0; i < meteors.length; i++) { if (!meteors[i].dead) { killMeteor(meteors[i], false); return true; } }
        return false;
      },
      __qaKinds: function () { return meteors.filter(function (m) { return !m.dead; }).map(function (m) { return m.kind + ':' + m.hp; }); }
    };
  }

  /* ==========================================================================
   * 4. 프리뷰
   * ========================================================================== */
  function preview(c2, w, h, time) {
    var t = time || 0;
    var g = c2.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0618');
    g.addColorStop(1, '#03050c');
    c2.fillStyle = g;
    c2.fillRect(0, 0, w, h);
    /* 별 */
    for (var i = 0; i < 24; i++) {
      var sx = ((i * 73) % w);
      var sy = ((i * 37) % (h * 0.75));
      c2.fillStyle = 'rgba(220,240,255,0.4)';
      c2.beginPath();
      c2.arc(sx, sy, 0.9, 0, TAU);
      c2.fill();
    }
    /* 실드 라인 */
    var sy2 = h * 0.8;
    c2.strokeStyle = 'rgba(77,232,255,0.5)';
    c2.lineWidth = 2;
    c2.beginPath();
    c2.moveTo(0, sy2);
    c2.lineTo(w, sy2);
    c2.stroke();
    /* 유성 3개 */
    for (i = 0; i < 3; i++) {
      var mx = w * (0.28 + i * 0.22);
      var my = h * (0.28 + ((t * 0.25 + i * 0.3) % 0.45));
      var r = 7 + i * 2;
      c2.save();
      c2.translate(mx, my);
      c2.rotate(t + i);
      c2.beginPath();
      for (var k = 0; k < 5; k++) {
        var a = (k / 5) * TAU;
        var px = Math.cos(a) * r;
        var py = Math.sin(a) * r;
        if (k === 0) { c2.moveTo(px, py); } else { c2.lineTo(px, py); }
      }
      c2.closePath();
      c2.fillStyle = i % 2 ? 'rgba(255,90,216,0.85)' : 'rgba(169,139,255,0.85)';
      c2.fill();
      c2.restore();
    }
    /* 캐논 */
    var cy = h * 0.88;
    var aim = -Math.PI / 2 + Math.sin(t * 1.4) * 0.6;
    for (i = 0; i < 2; i++) {
      var cx = w / 2 + (i === 0 ? -10 : 10);
      c2.save();
      c2.translate(cx, cy);
      c2.rotate(aim + Math.PI / 2);
      c2.fillStyle = '#9ef7ff';
      c2.fillRect(-2.5, -20, 5, 22);
      c2.restore();
    }
    /* 탄환 */
    var bx = w / 2 + Math.cos(aim) * 70;
    var by = cy + Math.sin(aim) * 70;
    c2.strokeStyle = 'rgba(77,232,255,0.65)';
    c2.lineWidth = 3;
    c2.beginPath();
    c2.moveTo(w / 2, cy);
    c2.lineTo(bx, by);
    c2.stroke();
    c2.fillStyle = 'rgba(255,255,255,0.9)';
    c2.beginPath();
    c2.arc(bx, by, 2.6, 0, TAU);
    c2.fill();
  }

  /* ==========================================================================
   * 5. 포털 등록
   * ========================================================================== */
  GL.register({
    id: 'meteor-cannon',
    name: '네온 유성 캐논: 웨이브 서바이벌',
    icon: '\uD83D\uDEF8',
    genre: '액션',
    desc: '듀얼 네온 캐논으로 쏟아지는 다각형 유성을 요격하는 웨이브 서바이벌. HP 표시·분열 유성, TRIPLE/OVERDRIVE/EMP 캡슐, 15콤보 하이퍼 피버(관통 골드 빔 ×2), 3웨이브마다 회전 실드 코어 보스.',
    accents: ['#ff5ad8', '#4de8ff'],
    keywords: '유성 캐논 슈팅 슈터 웨이브 서바이벌 디펜스 보스 피버 메테오 shooter meteor cannon wave survival',
    best: function (v) {
      var n = Number(v) || 0;
      return (n >= 1000 ? n.toLocaleString() : String(n)) + '점';
    },
    preview: preview,
    create: create,
    isNew: false
  });
})();
