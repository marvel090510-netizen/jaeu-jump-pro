/* ============================================================
   🏸 네온 스매시 배드민턴: 셔틀콕 랠리 — GameLand 모듈 (v3.2 · 32번째)
   ------------------------------------------------------------
   · 사이드뷰 60fps 네온 배드민턴
     🤖 VS AI (루키 · 프로 · 마스터) / 👥 2인 로컬 대전
     11점 3판 2선승제 / 빠른 7점 단판
   · 셔틀콕 공기저항 물리 — 빠른 초속 + 급감속 포물선 + 네트 걸림
     + 코트 IN/OUT 라인 판정 + 바닥 마크
   · 3종 타격: ☁ 하이클리어 / ➤ 드라이브 / 🔥 점프 스매시(네온 라이트닝)
   · 랠리 카운터 · SMASH 게이지 · 슬로모 · 카메라 셰이크 · 콘페티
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
     월드 · 물리 상수
     ============================================================ */
  var W = 760, H = 560;
  var GY = 472;                     // 코트 바닥(y)
  var NETX = W / 2;                 // 네트 x
  var NETTOP = GY - 128;            // 네트 상단 y (344)
  var LINE_L = 44, LINE_R = W - 44; // 베이스라인
  var GRAV = 1080;                  // 중력
  var DRAG = 0.0028;                // 셔틀콕 공기저항 (종단속도 ≈ 621)
  var STEP = 1 / 120;

  var PH = 92;                      // 선수 키
  var PSPD = 302;                   // 이동 속도
  var JUMPV = 565, PJG = 1560;      // 점프
  var REACH = 58;                   // 라켓 리치

  var C1 = '#3ee7ff', C1_D = '#0a4a5c';       // 시안(1P)
  var C2 = '#ff5fd0', C2_D = '#5c0a44';       // 마젠타(2P)
  var GOLD = '#ffd166', GRN = '#5affc8', RED = '#ff5f7e';

  var SHOTS = {
    clear: { name: '하이클리어', icon: '☁', ang: 63, tgt: 0.90, col: '#8fe9ff' },
    drive: { name: '드라이브', icon: '➤', ang: 26, tgt: 0.58, col: '#ffd166' },
    smash: { name: '스매시', icon: '🔥', ang: -24, tgt: 0.54, col: '#ff5fd0' },
    serve: { name: '서브', icon: '○', ang: 40, tgt: 0.64, col: '#9fffd0' }
  };
  var LV = {
    rookie: { key: 'rookie', name: '루키', spd: 0.70, delay: 0.34, acc: 0.80, smash: 0.20, noise: 118, reach: 0.88, jump: 0.20 },
    pro: { key: 'pro', name: '프로', spd: 0.90, delay: 0.17, acc: 0.92, smash: 0.46, noise: 60, reach: 0.95, jump: 0.55 },
    master: { key: 'master', name: '마스터', spd: 1.08, delay: 0.07, acc: 0.98, smash: 0.70, noise: 24, reach: 1.00, jump: 0.90 }
  };

  /* ============================================================
     투사체 시뮬레이션 (조준 해법용 · 실제 물리와 동일 적분)
     ============================================================ */
  function simShot(fx, fy, fvx, fvy) {
    var x = fx, y = fy, vx = fvx, vy = fvy, t = 0, netY = null, minY = fy;
    for (var i = 0; i < 900; i++) {
      var sp = Math.sqrt(vx * vx + vy * vy);
      vx += (-DRAG * sp * vx) * STEP;
      vy += (GRAV - DRAG * sp * vy) * STEP;
      var px = x;
      x += vx * STEP; y += vy * STEP; t += STEP;
      if (y < minY) minY = y;
      if (netY === null && (px - NETX) * (x - NETX) <= 0 && px !== x) netY = y;
      if (y >= GY - 3) return { x: x, y: GY, t: t, netY: netY, minY: minY };
      if (x < -90 || x > W + 90 || y < -60) return { x: x, y: y, t: t, netY: netY, minY: minY };
    }
    return { x: x, y: y, t: t, netY: netY, minY: minY };
  }

  function launch(fx, fy, ang, sp, dir) {
    var a = ang * Math.PI / 180;
    return { vx: dir * Math.cos(a) * sp, vy: -Math.sin(a) * sp };
  }

  /* 한 각도에서 목표 x에 떨어지는 속도를 이분 탐색 */
  function solveSpeed(fx, fy, dir, ang, tx) {
    var lo = 100, hi = 2700, out = null;
    for (var i = 0; i < 15; i++) {
      var mid = (lo + hi) / 2;
      var l = launch(fx, fy, ang, mid, dir);
      var r = simShot(fx, fy, l.vx, l.vy);
      var short = dir > 0 ? r.x < tx : r.x > tx;
      if (short) lo = mid; else hi = mid;
      out = l;
    }
    return out;
  }

  /* 목표 지점으로 보내는 발사 벡터 (각도 후보를 낮춰 가며 네트·천장 조건 확인) */
  function planShot(fx, fy, dir, key, tx) {
    var s = SHOTS[key] || SHOTS.drive;
    var angs = [s.ang, s.ang + 7, s.ang + 14, s.ang + 21, s.ang - 7];
    for (var i = 0; i < angs.length; i++) {
      var ang = angs[i];
      if (ang < -70 || ang > 84) continue;
      var l = solveSpeed(fx, fy, dir, ang, tx);
      if (!l) continue;
      var r = simShot(fx, fy, l.vx, l.vy);
      var netOK = r.netY === null || r.netY < NETTOP - 5;
      var topOK = r.minY > 16;
      var landOK = dir > 0 ? r.x > NETX + 24 : r.x < NETX - 24;
      var spd = Math.sqrt(l.vx * l.vx + l.vy * l.vy);
      if (netOK && topOK && landOK && spd > 140) return { vx: l.vx, vy: l.vy, ang: ang, spd: spd, land: r.x };
    }
    return null;
  }
  function fallbackShot(dir, key) {
    var a = (key === 'smash' ? -12 : (key === 'clear' ? 58 : 30)) * Math.PI / 180;
    var sp = key === 'smash' ? 1250 : 760;
    return { vx: dir * Math.cos(a) * sp, vy: -Math.sin(a) * sp, ang: 30, spd: sp, land: 0 };
  }

  /* ============================================================
     CSS
     ============================================================ */
  var CSS = [
    '#bdWrap{position:relative;display:flex;flex-direction:column;width:100%;height:100%;overflow:hidden;color:#eaf6ff;font-family:' + FONT + ';user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;background:#05080f}',
    '#bdWrap *{box-sizing:border-box}',
    /* 상단 HUD */
    '#bdTop{position:relative;z-index:7;flex:0 0 auto;display:flex;align-items:center;gap:4px;padding:5px 7px;border-bottom:1px solid rgba(120,180,255,.12);background:linear-gradient(180deg,rgba(10,16,32,.98),rgba(5,8,16,.74));overflow:hidden}',
    '.bd-pill{display:inline-flex;align-items:center;gap:3px;padding:3px 6px;border-radius:8px;background:rgba(8,14,28,.82);border:1px solid rgba(120,170,255,.18);font:800 9.5px/1.15 ' + FONT + ';white-space:nowrap;color:#b6cfe8;font-variant-numeric:tabular-nums}',
    '.bd-pill b{font-weight:900;color:#f0faff;font-size:11px}',
    '.bd-pill i{font-style:normal;opacity:.5;font-size:8px}',
    '.bd-pill.is-set{border-color:rgba(120,200,255,.26);color:#9fd8ff}',
    '.bd-sc{padding:2px 8px;gap:5px}',
    '.bd-sc b{font-size:14px}',
    '.bd-sc b.k0{color:' + C1 + ';text-shadow:0 0 9px rgba(62,231,255,.75)}',
    '.bd-sc b.k1{color:' + C2 + ';text-shadow:0 0 9px rgba(255,95,208,.75)}',
    '.bd-sc em{font-style:normal;opacity:.45;font-size:10px}',
    '.bd-rally b{color:' + GOLD + '}',
    '#bdGauge{position:relative;flex:1 1 auto;min-width:34px;max-width:78px;height:16px;border-radius:8px;background:rgba(8,14,28,.9);border:1px solid rgba(255,95,208,.24);overflow:hidden}',
    '#bdGauge i{position:absolute;left:0;top:0;bottom:0;width:0;border-radius:7px;background:linear-gradient(90deg,#5b2ea8,#ff5fd0 55%,#ffd166);box-shadow:0 0 10px rgba(255,95,208,.8);transition:width .12s linear}',
    '#bdGauge b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:900 8.5px/1 ' + FONT + ';color:#fff;text-shadow:0 0 6px #000;letter-spacing:.02em}',
    '#bdGauge.is-ready{border-color:rgba(255,209,102,.85);box-shadow:0 0 16px -2px rgba(255,209,102,.9);animation:bdPulse .7s ease-in-out infinite}',
    '@keyframes bdPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.45)}}',
    '.bd-ib{margin-left:auto;width:28px;height:27px;flex:0 0 auto;border-radius:8px;border:1px solid rgba(120,170,255,.22);background:rgba(8,14,28,.85);color:#cfe6ff;font-size:12px;line-height:1;cursor:pointer;padding:0}',
    /* 무대 */
    '#bdStage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;background:radial-gradient(120% 85% at 50% 0%,#0a1226,#04060e 72%)}',
    '#bdCv{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none}',
    /* 하단 조작 */
    '#bdPad{flex:0 0 auto;display:flex;gap:5px;padding:6px 7px calc(6px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,rgba(8,13,26,.94),rgba(4,7,14,.99));border-top:1px solid rgba(120,170,255,.14)}',
    '#bdPad2{flex:0 0 auto;display:flex;gap:5px;padding:5px 7px calc(6px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,rgba(26,8,22,.94),rgba(10,4,9,.99));border-top:1px solid rgba(255,95,208,.28)}',
    '#bdPad2[hidden]{display:none}',
    '#bdPad2 .bd-btn{height:46px;border-color:rgba(255,95,208,.24)}',
    '#bdPad2 .bd-btn em{font-size:15px}',
    '#bdPad2 .bd-btn span{font-size:8.5px}',
    '#bdPad2 .bd-btn.k-left,#bdPad2 .bd-btn.k-right{background:linear-gradient(180deg,rgba(48,10,38,.95),rgba(18,6,14,.95));border-color:rgba(255,95,208,.34)}',
    '#bdPad2 .bd-btn.k-smash{border-color:rgba(255,209,102,.5)}',
    '#bdPad[hidden]{display:none}',
    '.bd-grp{display:flex;gap:5px;flex:1 1 0;min-width:0}',
    '.bd-btn{flex:1 1 0;min-width:0;height:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;border-radius:12px;border:1px solid rgba(120,170,255,.2);background:linear-gradient(180deg,rgba(22,32,54,.95),rgba(10,16,30,.95));color:#dfeeff;font:800 10px/1.1 ' + FONT + ';cursor:pointer;touch-action:none;-webkit-tap-highlight-color:transparent;padding:2px}',
    '.bd-btn em{font-style:normal;font-size:17px;line-height:1}',
    '.bd-btn span{font-size:9px;opacity:.86;letter-spacing:-.02em;white-space:nowrap}',
    '.bd-btn:active,.bd-btn.is-on{transform:scale(.965);filter:brightness(1.35)}',
    '.bd-btn.k-left,.bd-btn.k-right{background:linear-gradient(180deg,rgba(14,44,62,.95),rgba(8,18,30,.95));border-color:rgba(62,231,255,.3)}',
    '.bd-btn.k-jump{background:linear-gradient(180deg,rgba(20,40,44,.95),rgba(8,20,24,.95));border-color:rgba(90,255,200,.3)}',
    '.bd-btn.k-clear{border-color:rgba(143,233,255,.36);box-shadow:0 0 14px -8px #8fe9ff inset}',
    '.bd-btn.k-drive{border-color:rgba(255,209,102,.36);box-shadow:0 0 14px -8px #ffd166 inset}',
    '.bd-btn.k-smash{border-color:rgba(255,95,208,.5);background:linear-gradient(180deg,rgba(58,12,44,.96),rgba(20,6,18,.96));color:#ffd6f2;box-shadow:0 0 18px -8px rgba(255,95,208,.9)}',
    '.bd-btn.k-smash.is-hot{border-color:rgba(255,209,102,.9);color:#fff3cf;box-shadow:0 0 22px -4px rgba(255,209,102,.95)}',
    '#bdWrap.is-narrow #bdPad{flex-wrap:wrap}',
    '#bdWrap.is-narrow .bd-grp{flex:1 1 100%}',
    '#bdWrap.is-narrow .bd-btn{height:50px}',
    '#bdKeys{flex:0 0 auto;padding:5px 10px calc(5px + env(safe-area-inset-bottom,0px));text-align:center;font:800 9px/1.35 ' + FONT + ';color:#6d84a6;border-top:1px solid rgba(120,170,255,.1);background:rgba(4,7,14,.9)}',
    '#bdKeys[hidden]{display:none}',
    '#bdKeys b{color:#9fc6ee}',
    /* 오버레이 */
    '.bd-ov{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;padding:10px;background:radial-gradient(120% 90% at 50% 0%,rgba(8,14,30,.84),rgba(3,5,10,.95));backdrop-filter:blur(3px)}',
    '.bd-ov[hidden]{display:none}',
    '.bd-card{width:min(404px,100%);max-height:100%;overflow:auto;padding:14px 14px 12px;border-radius:18px;background:linear-gradient(180deg,rgba(16,24,44,.97),rgba(7,10,20,.985));border:1px solid rgba(255,95,208,.28);box-shadow:0 26px 60px -22px #000,0 0 46px -20px rgba(255,95,208,.8);text-align:center}',
    '.bd-emoji{font-size:30px;line-height:1;display:block;filter:drop-shadow(0 0 14px rgba(255,95,208,.7))}',
    '.bd-card h3{margin:5px 0 1px;font:900 19px/1.15 ' + FONT + ';letter-spacing:-.01em;color:#f4fbff}',
    '.bd-sub{margin:0 0 9px;font:800 9.5px/1.4 ' + FONT + ';color:#8fb0d4;letter-spacing:.02em}',
    '.bd-rules{display:flex;flex-direction:column;gap:4px;margin:0 0 9px;text-align:left}',
    '.bd-rules p{margin:0;font:700 10.5px/1.45 ' + FONT + ';color:#c3d7ec;padding:5px 8px;border-radius:9px;background:rgba(9,15,30,.72);border:1px solid rgba(120,170,255,.11)}',
    '.bd-rules b{color:' + GRN + '}',
    '.bd-rules b.pk{color:' + C2 + '}',
    '.bd-sect{display:block;margin:8px 0 3px;text-align:left;font:900 9px/1 ' + FONT + ';color:#7f9ab9;letter-spacing:.08em}',
    '.bd-chips{display:flex;gap:5px;margin:0 0 2px}',
    '.bd-chip{flex:1 1 0;min-width:0;padding:8px 3px;border-radius:11px;border:1px solid rgba(120,170,255,.18);background:rgba(255,255,255,.045);color:#cfe2f6;font:800 10.5px/1.2 ' + FONT + ';cursor:pointer;transition:transform .1s}',
    '.bd-chip em{display:block;font-style:normal;font-size:8px;opacity:.62;margin-top:2px;letter-spacing:-.01em}',
    '.bd-chip.is-on{border-color:rgba(255,95,208,.75);background:linear-gradient(180deg,rgba(72,14,54,.96),rgba(30,8,24,.96));color:#ffe2f6;box-shadow:0 0 20px -10px rgba(255,95,208,1)}',
    '.bd-chip:active{transform:scale(.97)}',
    '.bd-startbest{display:block;margin:4px 0 2px;font:800 10.5px/1.4 ' + FONT + ';color:#9fb6d6}',
    '.bd-startbest b{color:' + GOLD + '}',
    '.bd-rec{display:block;margin:0 0 8px;font:700 9px/1.4 ' + FONT + ';color:#7389ac}',
    '.bd-btn2{display:block;width:100%;padding:11px 12px;border-radius:12px;font:900 13px/1.2 ' + FONT + ';cursor:pointer;border:1px solid rgba(120,180,255,.2);background:rgba(255,255,255,.06);color:#e9f5ff;transition:transform .1s,filter .15s}',
    '.bd-btn2:active{transform:scale(.985)}',
    '.bd-btn2.is-primary{background:linear-gradient(180deg,#ffb0e8,#ff5fd0);color:#2a0520;border-color:rgba(255,180,232,.8);box-shadow:0 12px 26px -14px rgba(255,95,208,1)}',
    '.bd-btn2.is-ghost{background:rgba(255,255,255,.05);color:#cfe2f6}',
    '.bd-btns{display:flex;flex-direction:column;gap:6px;margin-top:9px}',
    '.bd-row2{display:flex;gap:6px}',
    '.bd-keys{margin:7px 0 0;font:700 8.5px/1.45 ' + FONT + ';color:#6d84a6}',
    /* 결과 */
    '.bd-res-sets{display:block;margin:1px 0 7px;font:900 20px/1 ' + FONT + ';color:#eaf8ff;font-variant-numeric:tabular-nums}',
    '.bd-stats{display:flex;gap:4px;margin:0 0 7px}',
    '.bd-stats>div{flex:1 1 0;min-width:0;padding:6px 2px;border-radius:9px;background:rgba(9,15,30,.82);border:1px solid rgba(120,170,255,.13)}',
    '.bd-stats small{display:block;font:800 7.5px/1.2 ' + FONT + ';color:#7f9ab9;white-space:nowrap}',
    '.bd-stats b{display:block;margin-top:2px;font:900 14px/1 ' + FONT + ';color:#eaf8ff}',
    '.bd-stats>div.is-hot{border-color:rgba(255,209,102,.45)}',
    '.bd-stats>div.is-hot b{color:' + GOLD + '}',
    '.bd-reward{display:block;margin:2px 0 3px;font:900 11px/1.4 ' + FONT + ';color:' + GRN + '}',
    '.bd-nowbest{display:block;margin:0 0 5px;font:800 9.5px/1.4 ' + FONT + ';color:#9fb6d6}',
    '.bd-nowbest b{color:' + GOLD + '}',
    '.bd-badge-new{display:inline-block;margin-left:4px;padding:1px 5px;border-radius:5px;background:rgba(255,209,102,.2);border:1px solid rgba(255,209,102,.5);color:' + GOLD + ';font:900 8px/1.3 ' + FONT + ';vertical-align:middle}'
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
          master.gain.value = 0.3;
          master.connect(actx.destination);
        }
        if (actx.state === 'suspended') { var pr = actx.resume(); if (pr && pr.catch) pr.catch(function () { }); }
        return actx;
      } catch (e) { actx = null; return null; }
    }
    function noise(c) {
      if (!noiseBuf) {
        try {
          var n = Math.floor(c.sampleRate * 0.6);
          noiseBuf = c.createBuffer(1, n, c.sampleRate);
          var d = noiseBuf.getChannelData(0);
          for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { return null; }
      }
      var s = c.createBufferSource(); s.buffer = noiseBuf; return s;
    }
    function tone(o) {
      var c = ac(); if (!c) return;
      try {
        var t0 = c.currentTime + (o.delay || 0);
        var osc = c.createOscillator(), g = c.createGain();
        osc.type = o.type || 'sine';
        osc.frequency.setValueAtTime(o.f0 || 440, t0);
        if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + (o.dur || 0.15));
        var pk = o.gain == null ? 0.3 : o.gain;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(pk, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.15));
        osc.connect(g); g.connect(master);
        osc.start(t0); osc.stop(t0 + (o.dur || 0.15) + 0.03);
        if (o.sweep === 'down') osc.frequency.exponentialRampToValueAtTime(Math.max(30, (o.f0 || 440) * 0.25), t0 + (o.dur || 0.15));
      } catch (e) { }
    }
    function burst(o) {
      var c = ac(); if (!c) return;
      try {
        var s = noise(c); if (!s) return;
        var t0 = c.currentTime + (o.delay || 0);
        var f = c.createBiquadFilter();
        f.type = o.type || 'bandpass';
        f.frequency.setValueAtTime(o.f0 || 1800, t0);
        if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.f1), t0 + (o.dur || 0.1));
        f.Q.value = o.q == null ? 1.2 : o.q;
        var g = c.createGain();
        g.gain.setValueAtTime(o.gain == null ? 0.3 : o.gain, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.1));
        s.connect(f); f.connect(g); g.connect(master);
        s.start(t0); s.stop(t0 + (o.dur || 0.1) + 0.02);
      } catch (e) { }
    }
    return {
      hit: function (kind, light) {
        if (kind === 'smash' || light) {
          burst({ f0: 2600, f1: 260, dur: 0.16, gain: 0.42, q: 0.9 });
          tone({ type: 'triangle', f0: 190, f1: 70, dur: 0.2, gain: 0.34 });
        } else if (kind === 'clear') {
          burst({ f0: 1500, f1: 420, dur: 0.12, gain: 0.26, q: 1.4 });
          tone({ type: 'sine', f0: 640, f1: 320, dur: 0.1, gain: 0.14 });
        } else {
          burst({ f0: 2200, f1: 700, dur: 0.09, gain: 0.3, q: 1.6 });
          tone({ type: 'square', f0: 380, f1: 300, dur: 0.06, gain: 0.07 });
        }
        if (light) {
          tone({ type: 'sawtooth', f0: 140, f1: 40, dur: 0.5, gain: 0.3, delay: 0.02 });
          burst({ f0: 5200, f1: 300, dur: 0.42, gain: 0.24, q: 0.6, delay: 0.03 });
        }
      },
      whiff: function () { burst({ f0: 900, f1: 300, dur: 0.1, gain: 0.1, q: 2 }); },
      hop: function () { tone({ type: 'sine', f0: 420, f1: 680, dur: 0.09, gain: 0.1 }); },
      net: function () { tone({ type: 'triangle', f0: 900, f1: 210, dur: 0.18, gain: 0.16 }); burst({ f0: 3200, f1: 900, dur: 0.1, gain: 0.1, q: 2.4 }); },
      out: function () { tone({ type: 'square', f0: 1250, dur: 0.08, gain: 0.12 }); tone({ type: 'square', f0: 900, dur: 0.12, gain: 0.12, delay: 0.1 }); },
      score: function () {
        tone({ type: 'triangle', f0: 660, dur: 0.09, gain: 0.2 });
        tone({ type: 'triangle', f0: 880, dur: 0.1, gain: 0.2, delay: 0.08 });
        tone({ type: 'triangle', f0: 1180, dur: 0.14, gain: 0.18, delay: 0.16 });
        burst({ f0: 1400, f1: 2600, dur: 0.32, gain: 0.12, q: 0.5, delay: 0.04 });
      },
      setWin: function () {
        var f = [523, 659, 784, 1046];
        for (var i = 0; i < 4; i++) tone({ type: 'triangle', f0: f[i], dur: 0.2, gain: 0.2, delay: i * 0.09 });
        burst({ f0: 900, f1: 3600, dur: 0.6, gain: 0.14, q: 0.4 });
      },
      fanfare: function () {
        var f = [523, 659, 784, 1046, 1318];
        for (var i = 0; i < f.length; i++) tone({ type: 'triangle', f0: f[i], dur: 0.28, gain: 0.2, delay: i * 0.11 });
        tone({ type: 'sine', f0: 262, dur: 0.7, gain: 0.16, delay: 0.05 });
        burst({ f0: 1200, f1: 4200, dur: 0.9, gain: 0.13, q: 0.4 });
      },
      serve: function () { tone({ type: 'sine', f0: 540, f1: 760, dur: 0.08, gain: 0.11 }); },
      click: function () { tone({ type: 'square', f0: 520, dur: 0.04, gain: 0.06 }); },
      close: function () { closed = true; try { if (actx && actx.close) actx.close(); } catch (e) { } actx = null; }
    };
  }

  /* ============================================================
     create
     ============================================================ */
  function create(root, api) {
    api = api || {};
    var SND = buildSynth();

    /* -------- 통산 저장 -------- */
    var LS = 'jaeu.gameland.badminton.v1';
    var store = { best: 0, wins: 0, losses: 0, bestRally: 0, smashes: 0, lights: 0, matches: 0 };
    try {
      var raw = localStorage.getItem(LS);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Math.max(0, Number(so.best) || 0);
          store.wins = Math.max(0, Number(so.wins) || 0);
          store.losses = Math.max(0, Number(so.losses) || 0);
          store.bestRally = Math.max(0, Number(so.bestRally) || 0);
          store.smashes = Math.max(0, Number(so.smashes) || 0);
          store.lights = Math.max(0, Number(so.lights) || 0);
          store.matches = Math.max(0, Number(so.matches) || 0);
        }
      }
    } catch (e) { }
    function saveStore() { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { } }

    /* -------- 상태 -------- */
    function mkPlayer(i) {
      return {
        i: i, x: i === 0 ? NETX - 150 : NETX + 150, y: GY, jy: 0, vy: 0,
        onGround: true, face: i === 0 ? 1 : -1, walk: 0, moveDir: 0,
        swingT: 0, swingType: 'drive', cool: 0, pend: 0, pendType: 'drive', jumpBuf: 0,
        ai: null, lunge: 0
      };
    }
    var G = {
      phase: 'menu',      // menu | serve | rally | point | over
      paused: false,
      mode: 'ai', level: 'pro', target: 11, sets: 3,
      score: [0, 0], total: [0, 0], setsWon: [0, 0], setNo: 1,
      srv: 0, over: false, winner: 0,
      rally: 0, rallyBest: 0, smashCount: 0, lightCount: 0, pointT: 0,
      gauge: 0, gaugeReady: false,
      t: 0, tt: 0, slow: 0, shakeT: 0, shakeMag: 0, flash: 0,
      netWave: 0, netWaveV: 0, serveT: 0, servePress: false,
      stun: [0, 0],
      banner: null, rallyPop: 0, rallyShown: 0,
      parts: [], rings: [], floaters: [], marks: [], confetti: [],
      players: [mkPlayer(0), mkPlayer(1)],
      sh: { x: NETX, y: 300, vx: 0, vy: 0, spin: 0, trail: [], trailT: 0, lastHit: 0, kind: 'serve', lightning: false, netHit: false, live: false }
    };

    /* -------- DOM -------- */
    root.textContent = '';
    var wrap = document.createElement('div');
    wrap.id = 'bdWrap';
    wrap.innerHTML =
      '<style>' + CSS + '</style>' +
      '<div id="bdTop">' +
        '<span class="bd-pill is-set">SET <b id="bdSet">1</b><i>/3</i></span>' +
        '<span class="bd-pill bd-sc"><b class="k0" id="bdS0">0</b><em>:</em><b class="k1" id="bdS1">0</b></span>' +
        '<span class="bd-pill bd-rally">🏸 <b id="bdRally">0</b></span>' +
        '<span id="bdGauge"><i id="bdGaugeFill"></i><b id="bdGaugeTxt">🔥 0%</b></span>' +
        '<button class="bd-ib" id="bdPause" type="button" aria-label="일시정지">⏸</button>' +
      '</div>' +
      '<div id="bdStage">' +
        '<canvas id="bdCv" aria-label="네온 스매시 배드민턴 코트"></canvas>' +
      '</div>' +
      '<div class="bd-pad" id="bdPad" data-p="0">' +
        '<div class="bd-grp">' +
          '<button class="bd-btn k-left" data-k="left" type="button"><em>◀</em><span>이동</span></button>' +
          '<button class="bd-btn k-right" data-k="right" type="button"><em>▶</em><span>이동</span></button>' +
          '<button class="bd-btn k-jump" data-k="jump" type="button"><em>⤒</em><span>점프</span></button>' +
        '</div>' +
        '<div class="bd-grp">' +
          '<button class="bd-btn k-clear" data-k="clear" type="button"><em>☁</em><span>하이클리어</span></button>' +
          '<button class="bd-btn k-drive" data-k="drive" type="button"><em>➤</em><span>드라이브</span></button>' +
          '<button class="bd-btn k-smash" data-k="smash" type="button"><em>🔥</em><span>스매시</span></button>' +
        '</div>' +
      '</div>' +
      '<div class="bd-pad is-p2" id="bdPad2" data-p="1" hidden>' +
        '<div class="bd-grp">' +
          '<button class="bd-btn k-left" data-k="left" type="button"><em>◀</em><span>마젠타</span></button>' +
          '<button class="bd-btn k-right" data-k="right" type="button"><em>▶</em><span>마젠타</span></button>' +
          '<button class="bd-btn k-jump" data-k="jump" type="button"><em>⤒</em><span>점프</span></button>' +
          '<button class="bd-btn k-clear" data-k="clear" type="button"><em>☁</em><span>하이</span></button>' +
          '<button class="bd-btn k-drive" data-k="drive" type="button"><em>➤</em><span>드라이브</span></button>' +
          '<button class="bd-btn k-smash" data-k="smash" type="button"><em>🔥</em><span>스매시</span></button>' +
        '</div>' +
      '</div>' +
      '<div id="bdKeys" hidden>키보드 <b>A/D</b> 이동 · <b>W</b> 점프 · <b>J/Space</b> 기본 스윙 · <b>K</b> 하이클리어 · <b>L/Shift</b> 파워 스매시 · <b>P/Esc</b> 일시정지</div>' +

      /* 시작 카드 */
      '<div class="bd-ov" id="bdStart">' +
        '<div class="bd-card">' +
          '<span class="bd-emoji">🏸</span>' +
          '<h3>네온 스매시 배드민턴</h3>' +
          '<p class="bd-sub">셔틀콕 랠리 · 32번째 미니게임</p>' +
          '<div class="bd-rules">' +
            '<p>☁ <b>하이클리어</b>는 깊게, ➤ <b>드라이브</b>는 낮고 빠르게, 🔥 <b>스매시</b>는 공중에서 내려꽂기!</p>' +
            '<p>🔥 <b class="pk">SMASH 게이지</b>가 가득 차면 공중 스매시가 <b class="pk">네온 라이트닝</b>으로 터져요.</p>' +
            '<p>셔틀콕은 <b>처음엔 빠르고 급격히 느려져요</b> — 라인 밖으로 보내면 실점!</p>' +
          '</div>' +
          '<span class="bd-sect">대전 상대</span>' +
          '<div class="bd-chips" id="bdModeChips">' +
            '<button class="bd-chip is-on" data-mode="ai" type="button">🤖 VS AI<em>컴퓨터와 대전</em></button>' +
            '<button class="bd-chip" data-mode="duo" type="button">👥 2인 로컬<em>한 화면 대전</em></button>' +
          '</div>' +
          '<div id="bdLevelBox">' +
            '<span class="bd-sect">AI 난이도</span>' +
            '<div class="bd-chips" id="bdLvChips">' +
              '<button class="bd-chip" data-lv="rookie" type="button">루키<em>느긋한 상대</em></button>' +
              '<button class="bd-chip is-on" data-lv="pro" type="button">프로<em>빈틈을 노림</em></button>' +
              '<button class="bd-chip" data-lv="master" type="button">마스터<em>코트를 지배</em></button>' +
            '</div>' +
          '</div>' +
          '<span class="bd-sect">경기 방식</span>' +
          '<div class="bd-chips" id="bdRuleChips">' +
            '<button class="bd-chip is-on" data-rule="11" type="button">11점 3판<em>2선승제</em></button>' +
            '<button class="bd-chip" data-rule="7" type="button">7점 단판<em>빠른 승부</em></button>' +
          '</div>' +
          '<span class="bd-startbest">🏆 최고 <b id="bdStartBest">0점</b></span>' +
          '<span class="bd-rec" id="bdStartRec">승 0 · 패 0 · 최장 랠리 0</span>' +
          '<div class="bd-btns"><button class="bd-btn2 is-primary" id="bdStartBtn" type="button">🏸 경기 시작</button></div>' +
          '<p class="bd-keys">폰: 하단 버튼 · PC: A/D·W 이동/점프 · J/Space·K·L 스윙</p>' +
        '</div>' +
      '</div>' +

      /* 일시정지 */
      '<div class="bd-ov" id="bdPauseOv" hidden>' +
        '<div class="bd-card">' +
          '<span class="bd-emoji">⏸</span>' +
          '<h3>일시정지</h3>' +
          '<p class="bd-sub">잠깐 숨 고르는 중</p>' +
          '<div class="bd-btns">' +
            '<button class="bd-btn2 is-primary" id="bdResume" type="button">▶ 계속하기</button>' +
            '<div class="bd-row2">' +
              '<button class="bd-btn2 is-ghost" id="bdRestart" type="button">🔄 다시 시작</button>' +
              '<button class="bd-btn2 is-ghost" id="bdHome1" type="button">🏠 포털</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      /* 결과 */
      '<div class="bd-ov" id="bdOverOv" hidden>' +
        '<div class="bd-card">' +
          '<span class="bd-emoji" id="bdOverIco">🏆</span>' +
          '<h3 id="bdOverTitle">매치 승리!</h3>' +
          '<p class="bd-sub" id="bdOverSub">11점 3판 2선승제</p>' +
          '<span class="bd-res-sets" id="bdOverSets">2 : 0</span>' +
          '<div class="bd-stats">' +
            '<div><small>포인트</small><b id="bdStPts">0</b></div>' +
            '<div><small>최장 랠리</small><b id="bdStRally">0</b></div>' +
            '<div class="is-hot"><small>스매시</small><b id="bdStSmash">0</b></div>' +
            '<div><small>라이트닝</small><b id="bdStLight">0</b></div>' +
          '</div>' +
          '<span class="bd-reward" id="bdReward"></span>' +
          '<span class="bd-nowbest" id="bdNowBest"></span>' +
          '<div class="bd-btns">' +
            '<button class="bd-btn2 is-primary" id="bdAgain" type="button">🔁 다시 도전</button>' +
            '<button class="bd-btn2 is-ghost" id="bdHome2" type="button">🏠 포털로</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    root.appendChild(wrap);

    var stageEl = wrap.querySelector('#bdStage');
    var cv = wrap.querySelector('#bdCv');
    var ctx = cv.getContext('2d');
    var padEl = wrap.querySelector('#bdPad');
    var pad2El = wrap.querySelector('#bdPad2');
    var keysEl = wrap.querySelector('#bdKeys');
    var elSet = wrap.querySelector('#bdSet');
    var elS0 = wrap.querySelector('#bdS0');
    var elS1 = wrap.querySelector('#bdS1');
    var elRally = wrap.querySelector('#bdRally');
    var gaugeEl = wrap.querySelector('#bdGauge');
    var gaugeFill = wrap.querySelector('#bdGaugeFill');
    var gaugeTxt = wrap.querySelector('#bdGaugeTxt');
    var smashBtn = wrap.querySelector('.bd-btn.k-smash');
    var elStart = wrap.querySelector('#bdStart');
    var elPauseOv = wrap.querySelector('#bdPauseOv');
    var elOverOv = wrap.querySelector('#bdOverOv');

    var cvW = 320, cvH = 240, dpr = 1;
    var view = { s: 1, ox: 0, oy: 0 };
    var bg = null, bgW = 0, bgH = 0;

    var alive = true, raf = 0, last = 0, acc = 0;

    /* ============================================================
       입력
       ============================================================ */
    var IN = {
      p1: { left: false, right: false, jump: false },
      p2: { left: false, right: false, jump: false }
    };
    function ctrlOf(i) { return i === 0 ? IN.p1 : IN.p2; }

    var isTouch = (('ontouchstart' in window) || (navigator.maxTouchPoints > 0));

    function typingTarget(t) {
      if (!t) return false;
      var tag = (t.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
      return !!t.isContentEditable;
    }

    function onKey(e) {
      if (typingTarget(e.target)) return;
      var k = e.code || e.key || '';
      var duo = G.mode === 'duo';
      if (!e.repeat) {
        if (k === 'KeyP' || k === 'Escape') {
          if (G.phase !== 'menu' && G.phase !== 'over') { setPaused(!G.paused); e.preventDefault(); }
          return;
        }
        if (k === 'Enter' && G.phase === 'menu') { startMatch(); e.preventDefault(); return; }
        if (k === 'Enter' && G.phase === 'over') { elOverOv.hidden = true; startMatch(); e.preventDefault(); return; }
        if (k === 'KeyR' && G.phase === 'over') { elOverOv.hidden = true; startMatch(); e.preventDefault(); return; }
      }
      if (G.paused) return;
      var p1 = IN.p1, p2 = IN.p2;
      /* 1P 이동 */
      if (k === 'KeyA' || (!duo && k === 'ArrowLeft')) { p1.left = true; e.preventDefault(); return; }
      if (k === 'KeyD' || (!duo && k === 'ArrowRight')) { p1.right = true; e.preventDefault(); return; }
      if (k === 'KeyW' || (!duo && k === 'ArrowUp')) { p1.jump = true; G.players[0].jumpBuf = 0.16; e.preventDefault(); return; }
      /* 2P 이동 */
      if (duo) {
        if (k === 'ArrowLeft') { p2.left = true; e.preventDefault(); return; }
        if (k === 'ArrowRight') { p2.right = true; e.preventDefault(); return; }
        if (k === 'ArrowUp') { p2.jump = true; G.players[1].jumpBuf = 0.16; e.preventDefault(); return; }
      }
      if (e.repeat) return;
      /* 1P 스윙 */
      if (k === 'KeyJ' || k === 'Space') { doSwing(0, 'drive'); e.preventDefault(); return; }
      if (k === 'KeyK') { doSwing(0, 'clear'); e.preventDefault(); return; }
      if (k === 'KeyL' || k === 'ShiftLeft' || k === 'ShiftRight') { doSwing(0, 'smash'); e.preventDefault(); return; }
      /* 2P 스윙 */
      if (duo) {
        if (k === 'Digit1' || k === 'KeyN') { doSwing(1, 'clear'); e.preventDefault(); return; }
        if (k === 'Digit2' || k === 'KeyM') { doSwing(1, 'drive'); e.preventDefault(); return; }
        if (k === 'Digit3' || k === 'Comma') { doSwing(1, 'smash'); e.preventDefault(); return; }
      }
    }
    function onKeyUp(e) {
      if (typingTarget(e.target)) return;
      var k = e.code || e.key || '';
      var duo = G.mode === 'duo';
      if (k === 'KeyA' || (!duo && k === 'ArrowLeft') || (duo && k === 'ArrowLeft')) {
        if (k === 'ArrowLeft' && duo) IN.p2.left = false; else IN.p1.left = false;
      }
      if (k === 'KeyD' || k === 'ArrowRight') {
        if (k === 'ArrowRight' && duo) IN.p2.right = false; else IN.p1.right = false;
      }
      if (k === 'KeyW' || k === 'ArrowUp') {
        if (k === 'ArrowUp' && duo) IN.p2.jump = false; else IN.p1.jump = false;
      }
    }
    function releaseAll() {
      IN.p1.left = IN.p1.right = IN.p1.jump = false;
      IN.p2.left = IN.p2.right = IN.p2.jump = false;
    }

    /* 패드 버튼 */
    function pressKey(k, on, pi) {
      var src = pi === 1 ? IN.p2 : IN.p1;
      if (k === 'left' || k === 'right' || k === 'jump') {
        src[k] = on;
        if (k === 'jump' && on) G.players[pi === 1 ? 1 : 0].jumpBuf = 0.16;
        var box = pi === 1 ? pad2El : padEl;
        var btn = box ? box.querySelector('.bd-btn.k-' + k) : null;
        if (btn) btn.classList.toggle('is-on', on);
        return;
      }
      if (on) doSwing(pi === 1 ? 1 : 0, k);
    }
    function padOwner(el) {
      if (!el || !el.closest) return null;
      var pad = el.closest('.bd-pad');
      return pad ? (pad.dataset.p === '1' ? 1 : 0) : null;
    }
    function onPadDown(e) {
      var b = e.target && e.target.closest ? e.target.closest('.bd-btn') : null;
      if (!b) return;
      var pi = padOwner(b);
      if (pi === null) return;
      e.preventDefault();
      pressKey(b.dataset.k, true, pi);
      try { if (b.setPointerCapture && e.pointerId != null) b.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function onPadUp(e) {
      var b = e.target && e.target.closest ? e.target.closest('.bd-btn') : null;
      var k = b ? b.dataset.k : null;
      if (!k) { releaseAll(); return; }
      if (k === 'left' || k === 'right' || k === 'jump') pressKey(k, false, padOwner(b) || 0);
    }

    /* 코트 드래그 이동 */
    var drag = { on: false, id: null, lastX: 0 };
    function onCvDown(e) {
      if (G.phase === 'menu' || G.paused) return;
      drag.on = true; drag.id = e.pointerId; drag.lastX = e.clientX;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    }
    function onCvMove(e) {
      if (!drag.on || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.lastX;
      drag.lastX = e.clientX;
      var step = dx / Math.max(0.35, view.s) * 1.35;
      var p = G.players[0];
      if (G.phase === 'rally' || G.phase === 'serve' || G.phase === 'point') {
        p.x = U.clamp(p.x + step, 62, NETX - 40);
        p.walk += Math.abs(step) * 0.09;
      }
    }
    function onCvUp() { drag.on = false; drag.id = null; }

    /* ============================================================
       흐름 제어
       ============================================================ */
    function syncPads() {
      var duo = G.mode === 'duo';
      if (padEl) padEl.hidden = !touchUI;
      if (pad2El) pad2El.hidden = !(touchUI && duo);
    }
    function setPaused(on) {
      if (G.phase === 'menu' || G.phase === 'over') return;
      G.paused = !!on;
      releaseAll();
      if (G.paused) SND.click();
      elPauseaShow();
    }
    function elPauseaShow() {
      elPauseOv.hidden = !G.paused;
      var b = wrap.querySelector('#bdPause');
      if (b) b.textContent = G.paused ? '▶' : '⏸';
    }

    function readMode() {
      var modeEl = wrap.querySelector('#bdModeChips .is-on');
      var lvEl = wrap.querySelector('#bdLvChips .is-on');
      var rlEl = wrap.querySelector('#bdRuleChips .is-on');
      var mode = modeEl ? modeEl.dataset.mode : 'ai';
      var lv = lvEl ? lvEl.dataset.lv : 'pro';
      var rule = parseInt(rlEl ? rlEl.dataset.rule : '11', 10) / 1;
      return { mode: mode, lv: lv, target: rule === 7 ? 7 : 11, sets: rule === 7 ? 1 : 3 };
    }

    function resetMatchState() {
      G.score = [0, 0]; G.total = [0, 0]; G.setsWon = [0, 0];
      G.setNo = 1; G.rally = 0; G.rallyBest = 0; G.smashCount = 0; G.lightCount = 0;
      G.gauge = 0; G.gaugeReady = false; G.over = false; G.winner = 0;
      G.parts.length = 0; G.rings.length = 0; G.floaters.length = 0;
      G.marks.length = 0; G.confetti.length = 0;
      G.banner = null; G.slow = 0; G.flash = 0; G.shakeT = 0; G.shakeMag = 0;
      G.stun = [0, 0];
    }

    function startMatch() {
      var m = readMode();
      G.mode = m.mode; G.level = m.lv; G.target = m.target; G.sets = m.sets;
      resetMatchState();
      G.paused = false;
      elPauseOv.hidden = true;
      elStart.hidden = true;
      elOverOv.hidden = true;
      /* 플레이어 */
      G.players = [mkPlayer(0), mkPlayer(1)];
      G.players[1].ai = G.mode === 'ai' ? { lv: G.level, t: 0, plan: null, swung: false, jumpT: 0, jumpCd: 0 } : null;
      G.srv = Math.random() < 0.5 ? 0 : 1;
      syncPads();
      startServe(true);
      if (api.addPlay) api.addPlay();
      syncHud();
      SND.serve();
    }

    function startServe(first) {
      G.phase = 'serve';
      G.serveT = 0;
      G.rally = 0;
      var p = G.players[G.srv];
      var other = G.players[1 - G.srv];
      p.x = G.srv === 0 ? NETX - 152 : NETX + 152;
      p.jy = 0; p.vy = 0; p.onGround = true; p.swingT = 0; p.pend = 0; p.cool = 0;
      other.x = G.srv === 0 ? NETX + 168 : NETX - 168;
      other.jy = 0; other.vy = 0; other.onGround = true;
      if (other.ai) { other.ai.swung = false; other.ai.plan = null; }
      var s = G.sh;
      s.x = p.x + p.face * 26; s.y = GY - 92;
      s.vx = 0; s.vy = 0; s.trail.length = 0; s.trailT = 0;
      s.netHit = false; s.lightning = false; s.live = true; s.kind = 'serve';
      s.lastHit = G.srv;
      syncHud();
    }

    function doServe(type) {
      if (G.phase !== 'serve') return;
      var p = G.players[G.srv];
      var dir = G.srv === 0 ? 1 : -1;
      var s = G.sh;
      s.x = p.x + dir * 26; s.y = GY - 92;
      var tx = serveTarget(dir);
      var plan = planShot(s.x, s.y, dir, 'serve', tx) || fallbackShot(dir, 'clear');
      s.vx = plan.vx; s.vy = plan.vy;
      s.lastHit = G.srv; s.kind = 'serve'; s.netHit = false; s.live = true;
      s.trail.length = 0;
      G.phase = 'rally';
      p.swingT = 0.24; p.swingType = 'clear';
      SND.hit('clear', false);
      burstAt(s.x, s.y, 12, '#9fffd0');
      var o = G.players[1 - G.srv];
      if (o.ai) { o.ai.swung = false; o.ai.plan = null; o.ai.t = 0; }
      syncHud();
    }

    function serveTarget(dir) {
      var half = dir > 0 ? (LINE_R - NETX - 30) : (NETX - LINE_L - 30);
      return NETX + dir * (30 + half * 0.66);
    }

    /* -------- 타격 -------- */
    function doSwing(pi, type) {
      if (G.paused) return;
      var p = G.players[pi];
      if (G.phase === 'serve') {
        if (pi === G.srv) doServe(type);
        return;
      }
      if (G.phase !== 'rally') return;
      if (p.cool > 0) return;
      if (type !== 'clear' && type !== 'drive' && type !== 'smash') type = 'drive';
      p.cool = 0.2;
      p.swingT = 0.24;
      p.swingType = type;
      if (inReach(p, G.sh)) doHit(p, type);
      else { p.pend = 0.17; p.pendType = type; SND.whiff(); }
    }

    function inReach(p, s) {
      if (!s.live) return false;
      if (p.i === 0 && s.x > NETX + 14) return false;
      if (p.i === 1 && s.x < NETX - 14) return false;
      var top = p.y - PH * 1.34;
      var bot = p.y - PH * 0.06;
      var cy = U.clamp(s.y, top, bot);
      var cx = p.x + p.face * 6;
      var r = REACH * (G.stun[p.i] > 0 ? 0.5 : 1) * (p.ai ? LV[p.ai.lv].reach : 1);
      var dx = s.x - cx, dy = s.y - cy;
      return (dx * dx + dy * dy) <= r * r;
    }

    function hitTarget(p, key, dir) {
      var base = SHOTS[key] ? SHOTS[key].tgt : 0.58;
      var half = dir > 0 ? (LINE_R - NETX - 26) : (NETX - LINE_L - 26);
      var tx = NETX + dir * (26 + half * base) + U.rand(-13, 13);
      return U.clamp(tx, LINE_L + 16, LINE_R - 16);
    }

    function doHit(p, type, opt) {
      opt = opt || {};
      var s = G.sh;
      var dir = p.i === 0 ? 1 : -1;
      var key = SHOTS[type] ? type : 'drive';
      var air = !p.onGround || p.jy > 12;
      var tx = opt.tx != null ? opt.tx : hitTarget(p, key, dir);
      var wantLight = key === 'smash' && G.gaugeReady && !opt.noLight && air && s.y < NETTOP - 6;
      var light = false;
      var plan = null;
      if (key === 'smash') {
        plan = planShot(s.x, s.y, dir, 'smash', tx);
        if (plan && plan.vy > 20 && wantLight) light = true;
        /* 타점이 낮아 내려꽂기가 불가능하면 드라이브로 대체 */
        if (!plan || plan.vy <= 0) { plan = planShot(s.x, s.y, dir, 'drive', tx); key = 'drive'; }
      } else {
        plan = planShot(s.x, s.y, dir, key, tx);
      }
      if (!plan) plan = planShot(s.x, s.y, dir, 'drive', tx);
      if (!plan) plan = fallbackShot(dir, key);
      s.vx = plan.vx; s.vy = plan.vy;
      if (light) {
        s.vx *= 1.18; s.vy *= 1.18;
        /* 라인을 넘지 않게 보정 */
        var chk = simShot(s.x, s.y, s.vx, s.vy), gd = 0;
        while ((dir > 0 ? chk.x > LINE_R - 8 : chk.x < LINE_L + 8) && gd < 7) {
          s.vx *= 0.92; s.vy *= 0.92;
          chk = simShot(s.x, s.y, s.vx, s.vy); gd++;
        }
        s.lightning = true;
        G.gauge = 0; G.gaugeReady = false;
        if (p.i === 0 || G.mode === 'duo') G.lightCount++;
        G.slow = 0.42;
        G.shakeT = 0.34; G.shakeMag = 9;
        G.flash = 0.62;
        G.stun[1 - p.i] = 0.55;
        SND.hit('smash', true);
        boltFX(s.x, s.y);
      } else {
        s.lightning = false;
        SND.hit(key, false);
      }
      s.trail.length = 0; s.trailT = 0;
      s.lastHit = p.i; s.kind = key; s.netHit = false; s.live = true;
      p.swingT = 0.26; p.swingType = key;
      if (key === 'smash') { p.swingT = 0.32; if (p.i === 0 || G.mode === 'duo') G.smashCount++; }

      G.rally++;
      if (G.rally > G.rallyBest) G.rallyBest = G.rally;
      G.rallyPop = 1;
      G.gauge = U.clamp(G.gauge + (key === 'smash' ? 12 : 7), 0, 100);
      if (G.gauge >= 100 && !G.gaugeReady) { G.gaugeReady = true; G.gauge = 100; }
      burstAt(s.x, s.y, light ? 26 : (key === 'smash' ? 18 : 10), light ? GOLD : SHOTS[key].col);
      ringAt(s.x, s.y, SHOTS[key].col);
      var o = G.players[1 - p.i];
      if (o.ai) { o.ai.swung = false; o.ai.plan = null; o.ai.t = 0; }
      syncHud();
    }

    /* ============================================================
       판정
       ============================================================ */
    function onNet(s) {
      SND.net();
      G.netWave = 1;
      G.netWaveV = 1;
      G.shakeT = 0.12; G.shakeMag = 2.4;
      burstAt(NETX, NETTOP + 24, 10, '#bfe6ff');
      s.netHit = true;
      s.vx *= -0.16; s.vy = Math.abs(s.vy) * 0.14 + 40;
    }

    function onLand() {
      var s = G.sh;
      var side = s.x < NETX ? 0 : 1;
      var inX = s.x >= LINE_L && s.x <= LINE_R;
      var hitter = s.lastHit;
      var winner, reason;
      if (s.netHit) { winner = 1 - hitter; reason = 'net'; }
      else if (!inX) { winner = 1 - hitter; reason = 'out'; }
      else if (side === hitter) { winner = 1 - hitter; reason = 'own'; }
      else { winner = hitter; reason = 'in'; }

      G.marks.push({ x: U.clamp(s.x, 20, W - 20), y: GY, t: 1.6, kind: (reason === 'in') ? 'in' : 'out' });
      s.live = false;
      s.trail.length = 0;
      burstAt(s.x, GY - 6, 16, reason === 'in' ? GRN : RED);
      floatAt(s.x, GY - 46, reason === 'in' ? 'IN!' : 'OUT!', reason === 'in' ? GRN : RED, 20);
      if (reason === 'out') SND.out();
      awardPoint(winner, reason);
    }

    function awardPoint(winner, reason) {
      G.score[winner]++;
      G.total[winner]++;
      G.phase = 'point';
      G.pointT = 1.45;
      G.srv = winner;
      var over = G.score[winner] >= G.target;
      var isMatch = over && (G.setsWon[winner] + 1) >= Math.ceil(G.sets / 2);
      if (over) { G.setsWon[winner]++; }
      var who = G.mode === 'duo'
        ? (winner === 0 ? '시안' : '마젠타')
        : (winner === 0 ? '내' : 'AI');
      var sub = G.score[0] + ' : ' + G.score[1];
      var msg = reason === 'in' ? '득점!' : (reason === 'out' ? '아웃!' : (reason === 'net' ? '네트!' : '실점!'));
      var kind = winner === 0 ? 'win0' : 'win1';
      if (over) {
        msg = isMatch ? 'MATCH!' : 'SET!';
        kind = 'set';
        sub = '세트 ' + G.setsWon[0] + ' : ' + G.setsWon[1];
        SND.setWin();
        confettiAt(winner === 0 ? C1 : C2);
        G.shakeT = 0.3; G.shakeMag = 6;
      } else {
        SND.score();
      }
      G.banner = { t: 0, dur: over ? 1.6 : 1.35, main: msg, sub: sub, kind: kind, who: who };
      G.over = isMatch;
      G.winner = winner;
      syncHud();
    }

    function nextAfterPoint() {
      if (G.over) { endMatch(); return; }
      if (G.score[0] >= G.target || G.score[1] >= G.target) {
        /* 세트 종료 → 점수 리셋 */
        G.score = [0, 0];
        G.setNo++;
        if (G.setNo > G.sets) { G.setNo = G.sets; endMatch(); return; }
      }
      startServe(false);
    }

    /* ============================================================
       결과
       ============================================================ */
    function endMatch() {
      G.phase = 'over';
      G.paused = false;
      releaseAll();
      var win = G.winner;
      var won = G.mode === 'duo' ? (G.setsWon[0] > G.setsWon[1]) : (win === 0);
      var myPts = G.total[0];
      var basePts = G.mode === 'duo' ? Math.max(G.total[0], G.total[1]) : G.total[0];
      var score = basePts * 100 + G.rallyBest * 20 + G.smashCount * 25 + G.lightCount * 120 + (won ? 600 : 0);
      var coins = U.clamp(Math.round(score / 85) + (won ? 10 : 2), 1, 40);

      store.matches++;
      if (won) store.wins++; else store.losses++;
      store.bestRally = Math.max(store.bestRally, G.rallyBest);
      store.smashes += G.smashCount;
      store.lights += G.lightCount;
      var improved = false;
      if (score > store.best) { store.best = score; improved = true; }
      saveStore();

      var bestVal = api.setBest ? api.setBest(score) : false;
      if (api.addCoins) api.addCoins(coins, '네온 스매시 배드민턴 점수');

      var title, ico;
      if (G.mode === 'duo') {
        title = (G.setsWon[0] > G.setsWon[1] ? '시안 승리!' : '마젠타 승리!');
        ico = '🏆';
      } else {
        title = won ? '매치 승리!' : '아쉬운 패배';
        ico = won ? '🏆' : '🏸';
      }
      wrap.querySelector('#bdOverIco').textContent = ico;
      wrap.querySelector('#bdOverTitle').textContent = title;
      wrap.querySelector('#bdOverSub').textContent = (G.target === 7 ? '7점 단판' : '11점 3판 2선승제') +
        (G.mode === 'ai' ? ' · VS AI ' + LV[G.level].name : ' · 2인 로컬');
      wrap.querySelector('#bdOverSets').textContent = G.setsWon[0] + ' : ' + G.setsWon[1];
      wrap.querySelector('#bdStPts').textContent = U.num(myPts);
      wrap.querySelector('#bdStRally').textContent = U.num(G.rallyBest);
      wrap.querySelector('#bdStSmash').textContent = U.num(G.smashCount);
      wrap.querySelector('#bdStLight').textContent = U.num(G.lightCount);
      wrap.querySelector('#bdReward').textContent = '🪙 +' + coins + ' 코인 · 점수 ' + U.num(score) + '점';
      var nb = wrap.querySelector('#bdNowBest');
      nb.innerHTML = '최고 기록 <b>' + U.num(Math.max(store.best, api.getBest ? api.getBest() : 0)) + '점</b>' +
        ((improved || bestVal) ? ' <span class="bd-badge-new">NEW BEST</span>' : '') +
        ' · 통산 ' + store.wins + '승 ' + store.losses + '패';
      elOverOv.hidden = false;
      SND.fanfare();
      confettiAt(won ? C1 : C2, 60);
      G.shakeT = 0.4; G.shakeMag = 7;
      refreshStartCard();
    }

    function refreshStartCard() {
      wrap.querySelector('#bdStartBest').textContent = U.num(Math.max(store.best, api.getBest ? api.getBest() : 0)) + '점';
      wrap.querySelector('#bdStartRec').textContent = '승 ' + store.wins + ' · 패 ' + store.losses +
        ' · 최장 랠리 ' + store.bestRally + ' · 라이트닝 ' + store.lights;
    }

    /* ============================================================
       이펙트 헬퍼
       ============================================================ */
    function burstAt(x, y, n, col) {
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = U.rand(40, 260);
        G.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: 0, dur: U.rand(0.28, 0.7), col: col, r: U.rand(1.2, 3.4) });
      }
    }
    function ringAt(x, y, col) {
      G.rings.push({ x: x, y: y, t: 0, dur: 0.36, col: col, r0: 6, r1: 46 });
    }
    function floatAt(x, y, txt, col, size) {
      G.floaters.push({ x: x, y: y, txt: txt, col: col, size: size || 16, t: 0, dur: 1.1 });
    }
    function boltFX(x, y) {
      G.rings.push({ x: x, y: y, t: 0, dur: 0.5, col: GOLD, r0: 10, r1: 120 });
      G.rings.push({ x: x, y: y, t: 0.06, dur: 0.44, col: '#fff', r0: 4, r1: 74 });
      for (var i = 0; i < 26; i++) {
        var a = Math.random() * Math.PI * 2, sp = U.rand(120, 560);
        G.parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, dur: U.rand(0.3, 0.8), col: i % 3 ? GOLD : '#ffffff', r: U.rand(1.4, 3.6) });
      }
      G.lightBolt = { x: x, y: y, t: 0 };
    }
    function confettiAt(col, n) {
      n = n || 34;
      for (var i = 0; i < n; i++) {
        G.confetti.push({
          x: U.rand(40, W - 40), y: U.rand(-160, -10),
          vx: U.rand(-70, 70), vy: U.rand(60, 220),
          rot: Math.random() * 6.28, vr: U.rand(-8, 8),
          col: i % 4 === 0 ? GOLD : (i % 4 === 1 ? col : (i % 4 === 2 ? '#ffffff' : '#8fe9ff')),
          w: U.rand(4, 9), h: U.rand(3, 6), t: 0
        });
      }
    }

    /* ============================================================
       고정 스텝
       ============================================================ */
    function getCtrl(i) {
      if (i === 1 && G.mode === 'duo') return IN.p2;
      return i === 0 ? IN.p1 : { left: false, right: false, jump: false };
    }

    function updatePlayer(p, dt) {
      if (p.swingT > 0) p.swingT = Math.max(0, p.swingT - dt);
      if (p.cool > 0) p.cool = Math.max(0, p.cool - dt);
      if (p.pend > 0) p.pend = Math.max(0, p.pend - dt);
      if (G.stun[p.i] > 0) G.stun[p.i] = Math.max(0, G.stun[p.i] - dt);

      var active = (G.phase === 'rally' || G.phase === 'point') ||
        (G.phase === 'serve' && p.i !== G.srv);
      var dir = 0;

      if (p.ai && G.phase !== 'menu') {
        dir = aiMove(p, dt);
      } else if (active) {
        var c = getCtrl(p.i);
        if (c.left) dir -= 1;
        if (c.right) dir += 1;
      }
      if (p.jumpBuf > 0) p.jumpBuf = Math.max(0, p.jumpBuf - dt);
      if (active && p.jumpBuf > 0 && p.onGround) {
        p.vy = -JUMPV; p.onGround = false; p.jumpBuf = 0; SND.hop();
      }
      if (dir !== 0) {
        p.x += dir * PSPD * dt;
        p.walk += dir * dt * 11;
        p.moveDir = dir;
      } else {
        p.walk += dt * 1.4;
        p.moveDir = 0;
      }
      if (p.i === 0) p.x = U.clamp(p.x, 64, NETX - 42);
      else p.x = U.clamp(p.x, NETX + 42, W - 64);

      if (!p.onGround) {
        p.jy += -p.vy * dt;
        p.vy += PJG * dt;
        if (p.jy <= 0) {
          p.jy = 0; p.vy = 0; p.onGround = true;
          if (G.phase === 'rally') burstAt(p.x, GY, 4, p.i === 0 ? C1 : C2);
        }
      }
      p.y = GY - p.jy;
      p.face = p.i === 0 ? 1 : -1;

      if (p.pend > 0 && G.phase === 'rally' && inReach(p, G.sh)) {
        doHit(p, p.pendType);
        p.pend = 0;
      }
    }

    function updateShuttle(dt) {
      var s = G.sh;
      if (!s.live) return;
      var sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      s.vx += (-DRAG * sp * s.vx) * dt;
      s.vy += (GRAV - DRAG * sp * s.vy) * dt;
      var px = s.x;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.spin += (s.vx > 0 ? 1 : -1) * dt * 14;

      s.trailT += dt;
      if (s.trailT > 0.014) {
        s.trailT = 0;
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > (s.lightning ? 34 : 24)) s.trail.shift();
      }

      /* 네트 */
      if ((px - NETX) * (s.x - NETX) <= 0 && px !== s.x) {
        if (s.y > NETTOP - 2) onNet(s);
      }
      /* 천장 */
      if (s.y < 10) { s.y = 10; s.vy = Math.abs(s.vy) * 0.25; }
      /* 바닥 */
      if (s.y >= GY - 3) { s.y = GY - 3; onLand(); return; }
      /* 사이드 아웃 */
      if (s.x < -70 || s.x > W + 70) {
        G.marks.push({ x: U.clamp(s.x, 16, W - 16), y: GY, t: 1.6, kind: 'out' });
        s.live = false;
        var winner = 1 - s.lastHit;
        floatAt(U.clamp(s.x, 60, W - 60), GY - 60, 'OUT!', RED, 20);
        SND.out();
        awardPoint(winner, 'out');
        return;
      }
      /* AI 판단 갱신 */
      for (var i = 0; i < 2; i++) {
        var p = G.players[i];
        if (p.pend > 0 && inReach(p, s) && G.phase === 'rally') { doHit(p, p.pendType); p.pend = 0; }
      }
    }

    function aiMove(p, dt) {
      var a = p.ai;
      var L = LV[a.lv];
      var s = G.sh;
      var dir = p.i === 0 ? 1 : -1;
      a.t -= dt;
      if (a.jumpT > 0) a.jumpT -= dt;

      /* 공이 내 쪽으로 오고 있으면 착지 지점 예측 */
      var incoming = (dir > 0 ? s.x < NETX : s.x > NETX) && G.phase === 'rally' && s.live;
      if (a.t <= 0) {
        a.t = L.delay;
        if (incoming) {
          var r = simShot(s.x, s.y, s.vx, s.vy);
          var lx = U.clamp(r.x, 70, W - 70);
          if (p.i === 0) lx = U.clamp(lx, 70, NETX - 52);
          else lx = U.clamp(lx, NETX + 52, W - 70);
          a.plan = { x: lx, t: r.t };
        } else {
          a.plan = { x: p.i === 0 ? NETX - 150 : NETX + 150, t: 0 };
        }
      }
      var tx = a.plan ? a.plan.x : (p.i === 0 ? NETX - 150 : NETX + 150);
      var dx = tx - p.x;
      var move = 0;
      if (Math.abs(dx) > 7) move = dx > 0 ? 1 : -1;

      /* 공이 리치 안에 들어오면 스윙 */
      if (G.phase === 'rally' && s.live && !a.swung && inReach(p, s)) {
        if (s.y > GY - 250 || s.vy > -60) {
          a.swung = true;
          if (Math.random() <= L.acc) {
            var type = aiPick(p, L, s);
            var tgt = aiAim(p, type, L);
            doHit(p, type, { tx: tgt });
          } else {
            p.cool = 0.42;
            p.swingT = 0.24; p.swingType = 'drive';
            SND.whiff();
            floatAt(p.x, p.y - PH - 14, 'MISS', '#ff9fb2', 12);
          }
        }
      }
      /* 높은 공은 미리 뛰어올라 점프 스매시 준비 */
      if (a.jumpCd > 0) a.jumpCd -= dt;
      if (G.phase === 'rally' && s.live && p.onGround && a.jumpCd <= 0 &&
        Math.abs(s.x - p.x) < 118 && s.y < GY - 190 && s.y > 100 &&
        (dir > 0 ? s.x < NETX : s.x > NETX) && Math.random() < L.jump * 0.35) {
        p.vy = -JUMPV; p.onGround = false; a.jumpCd = 0.9;
      }
      return move;
    }

    function aiPick(p, L, s) {
      var high = s.y < GY - 168;
      if (p.jy > 12 && high) return 'smash';
      if (high && Math.random() < L.smash) return 'smash';
      var nearNet = Math.abs(p.x - NETX) < 150;
      if (nearNet) return Math.random() < 0.45 ? 'drive' : 'clear';
      return Math.random() < 0.62 ? 'clear' : 'drive';
    }

    function aiAim(p, type, L) {
      var dir = p.i === 0 ? 1 : -1;
      var human = G.players[1 - p.i];
      var hx = human.x;
      var nearNet = dir > 0 ? (hx > NETX + 150) : (hx < NETX - 150);
      var base;
      if (type === 'smash') base = nearNet ? 0.72 : 0.44;
      else if (type === 'drive') base = nearNet ? 0.76 : 0.5;
      else base = nearNet ? 0.95 : 0.68;
      var half = dir > 0 ? (LINE_R - NETX - 26) : (NETX - LINE_L - 26);
      var tx = NETX + dir * (26 + half * base) + U.rand(-L.noise, L.noise);
      return U.clamp(tx, LINE_L - 22, LINE_R + 22);
    }

    function step(dt) {
      G.tt += dt;
      G.netWaveV += (-G.netWave * 120 - G.netWaveV * 9) * dt;
      G.netWave += G.netWaveV * dt;

      if (G.phase === 'serve') {
        G.serveT += dt;
        var sp = G.players[G.srv];
        var d = G.srv === 0 ? 1 : -1;
        if (sp.swingT > 0) sp.swingT = Math.max(0, sp.swingT - dt);
        if (G.serveT >= 1.55) doServe('serve');
      }

      updatePlayer(G.players[0], dt);
      updatePlayer(G.players[1], dt);

      if (G.phase === 'rally') {
        updateShuttle(dt);
        if (G.phase === 'rally') {
          G.gauge = U.clamp(G.gauge + dt * 1.6, 0, 100);
          if (G.gauge >= 100 && !G.gaugeReady) G.gaugeReady = true;
        }
      }

      if (G.phase === 'point') {
        G.pointT -= dt;
        if (G.pointT <= 0) nextAfterPoint();
      }
    }

    /* ============================================================
       프레임 이펙트
       ============================================================ */
    function updateFx(dt) {
      var i, o;
      for (i = G.parts.length - 1; i >= 0; i--) {
        o = G.parts[i];
        o.t += dt;
        o.vy += 620 * dt;
        o.vx *= (1 - 2.2 * dt);
        o.x += o.vx * dt; o.y += o.vy * dt;
        if (o.t >= o.dur) G.parts.splice(i, 1);
      }
      for (i = G.rings.length - 1; i >= 0; i--) {
        o = G.rings[i]; o.t += dt;
        if (o.t >= o.dur) G.rings.splice(i, 1);
      }
      for (i = G.floaters.length - 1; i >= 0; i--) {
        o = G.floaters[i]; o.t += dt; o.y -= 26 * dt;
        if (o.t >= o.dur) G.floaters.splice(i, 1);
      }
      for (i = G.marks.length - 1; i >= 0; i--) {
        G.marks[i].t -= dt;
        if (G.marks[i].t <= 0) G.marks.splice(i, 1);
      }
      for (i = G.confetti.length - 1; i >= 0; i--) {
        o = G.confetti[i];
        o.t += dt;
        o.vy += 180 * dt;
        o.vx *= (1 - 0.4 * dt);
        o.x += o.vx * dt; o.y += o.vy * dt;
        o.rot += o.vr * dt;
        if (o.y > GY + 60 || o.t > 6) G.confetti.splice(i, 1);
      }
      if (G.banner) {
        G.banner.t += dt;
        if (G.banner.t >= G.banner.dur) G.banner = null;
      }
      if (G.rallyPop > 0) G.rallyPop = Math.max(0, G.rallyPop - dt * 2.2);
      if (G.lightBolt) { G.lightBolt.t += dt; if (G.lightBolt.t > 0.5) G.lightBolt = null; }
    }

    /* ============================================================
       레이아웃
       ============================================================ */
    function layout() {
      var cw = Math.max(120, stageEl.clientWidth || 320);
      var ch = Math.max(120, stageEl.clientHeight || 240);
      cvW = cw; cvH = ch;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(cw * dpr));
      cv.height = Math.max(1, Math.round(ch * dpr));
      cv.style.width = cw + 'px';
      cv.style.height = ch + 'px';

      var pad = Math.min(cw, ch) * 0.02;
      var s = Math.min((cw - pad * 2) / W, (ch - pad * 2) / H);
      if (!isFinite(s) || s <= 0) s = 0.4;
      var extraY = ch - H * s;
      var oy = pad + Math.max(0, extraY * 0.66);
      if (oy + H * s > ch - pad) oy = ch - pad - H * s;
      view.s = s;
      view.ox = (cw - W * s) / 2;
      view.oy = oy;

      /* 좁은 화면: 조작 패드 2단 */
      var narrow = cw < 540;
      wrap.classList.toggle('is-narrow', narrow);

      buildBackdrop(cw, ch);
    }

    function buildBackdrop(cw, ch) {
      var bw = Math.max(2, Math.round(cw * dpr)), bh = Math.max(2, Math.round(ch * dpr));
      if (bg && bw === bgW && bh === bgH) return;
      bg = document.createElement('canvas');
      bg.width = bw; bg.height = bh; bgW = bw; bgH = bh;
      var g = bg.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, bh);
      grd.addColorStop(0, '#070b1a');
      grd.addColorStop(0.45, '#0a1024');
      grd.addColorStop(1, '#04060d');
      g.fillStyle = grd; g.fillRect(0, 0, bw, bh);

      /* 관중석 */
      var rows = 16;
      var topBand = bh * 0.02, botBand = bh * 0.72;
      for (var r = 0; r < rows; r++) {
        var y = topBand + (botBand - topBand) * (r / rows);
        var alpha = 0.10 + 0.16 * (1 - r / rows);
        g.fillStyle = 'rgba(20,34,60,' + (alpha * 0.9).toFixed(3) + ')';
        g.fillRect(0, y, bw, Math.max(2, (botBand - topBand) / rows) * 0.72);
        var step = 8 * dpr + r * 0.9;
        for (var x = (r % 2) * step * 0.5; x < bw; x += step) {
          var hue = (r * 37 + x * 3) % 360;
          var a = 0.10 + Math.random() * 0.30;
          var rr2 = Math.max(0.7, dpr * (0.75 + (r / rows) * 0.6));
          if (Math.random() < 0.05) { a = 0.62; rr2 *= 1.7; }
          g.fillStyle = 'hsla(' + hue + ',85%,72%,' + a.toFixed(3) + ')';
          g.beginPath();
          g.arc(x, y + ((botBand - topBand) / rows) * 0.42, rr2, 0, 6.283);
          g.fill();
        }
      }
      /* 어두운 비네트 */
      var vg = g.createRadialGradient(bw * 0.5, bh * 0.36, bh * 0.1, bw * 0.5, bh * 0.45, bh * 0.95);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.62)');
      g.fillStyle = vg; g.fillRect(0, 0, bw, bh);
    }

    /* ============================================================
       렌더
       ============================================================ */
    function rr(x, y, w, h, r) {
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
      else { ctx.beginPath(); ctx.rect(x, y, w, h); }
    }
    function txt(s, x, y, size, col, align, glow, weight) {
      ctx.font = (weight || 900) + ' ' + size + 'px ' + FONT;
      ctx.textAlign = align || 'center';
      ctx.textBaseline = 'middle';
      if (glow) { ctx.shadowColor = col; ctx.shadowBlur = glow; }
      ctx.fillStyle = col;
      ctx.fillText(s, x, y);
      ctx.shadowBlur = 0;
    }

    function draw(now) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (bg) ctx.drawImage(bg, 0, 0);
      else { ctx.fillStyle = '#060a14'; ctx.fillRect(0, 0, cv.width, cv.height); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      /* 스포트라이트 빔 */
      var bt = now / 1000;
      for (var i = 0; i < 3; i++) {
        var bx = cvW * (0.2 + i * 0.3);
        var ang = Math.sin(bt * 0.35 + i * 1.7) * 0.22;
        ctx.save();
        ctx.translate(bx, -10);
        ctx.rotate(ang);
        var lg = ctx.createLinearGradient(0, 0, 0, cvH * 0.85);
        lg.addColorStop(0, 'rgba(120,200,255,0.14)');
        lg.addColorStop(1, 'rgba(120,200,255,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(90, cvH * 0.85); ctx.lineTo(-90, cvH * 0.85);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      /* 월드 */
      var shk = G.shakeT > 0 ? G.shakeMag * (G.shakeT / 0.36) : 0;
      var ox = view.ox + (Math.random() * 2 - 1) * shk;
      var oy = view.oy + (Math.random() * 2 - 1) * shk;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(view.s, view.s);

      drawArena();
      drawMarks();
      drawNet();
      drawPlayers();
      drawShuttle();
      drawParts();
      drawHudWorld();
      drawConfetti();
      ctx.restore();

      drawApron();

      /* 좌우 비네트 */
      var lv2 = ctx.createLinearGradient(0, 0, cvW * 0.06, 0);
      lv2.addColorStop(0, 'rgba(4,7,14,.85)');
      lv2.addColorStop(1, 'rgba(4,7,14,0)');
      ctx.fillStyle = lv2;
      ctx.fillRect(0, 0, cvW * 0.06, cvH);
      var rv2 = ctx.createLinearGradient(cvW, 0, cvW * 0.94, 0);
      rv2.addColorStop(0, 'rgba(4,7,14,.85)');
      rv2.addColorStop(1, 'rgba(4,7,14,0)');
      ctx.fillStyle = rv2;
      ctx.fillRect(cvW * 0.94, 0, cvW * 0.06, cvH);

      if (G.flash > 0) {
        ctx.fillStyle = 'rgba(255,246,214,' + (G.flash * 0.30).toFixed(3) + ')';
        ctx.fillRect(0, 0, cvW, cvH);
      }
    }

    function drawApron() {
      var floorY = view.oy + (GY + 54) * view.s;
      if (floorY >= cvH - 1) return;
      var g = ctx.createLinearGradient(0, floorY, 0, cvH);
      g.addColorStop(0, '#071420');
      g.addColorStop(0.35, '#050d16');
      g.addColorStop(1, '#03060c');
      ctx.fillStyle = g;
      ctx.fillRect(0, floorY, cvW, cvH - floorY);

      /* 코트 반사광 */
      var rg = ctx.createRadialGradient(cvW / 2, floorY, 4, cvW / 2, floorY, Math.max(cvW * 0.7, 120));
      rg.addColorStop(0, 'rgba(62,231,255,.16)');
      rg.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, floorY, cvW, cvH - floorY);

      /* 광택 바닥 스트릭 */
      for (var li = 0; li < 4; li++) {
        var ly = floorY + (cvH - floorY) * (0.16 + li * 0.2);
        ctx.globalAlpha = 0.16 - li * 0.03;
        ctx.strokeStyle = 'rgba(143,233,255,1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (var sx2 = 0; sx2 <= cvW; sx2 += 8) {
          var off = Math.sin(sx2 * 0.02 + G.t * 0.8 + li) * 2;
          if (sx2 === 0) ctx.moveTo(sx2, ly + off); else ctx.lineTo(sx2, ly + off);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      /* 앞쪽 관중석 실루엣 */
      var apron = cvH - floorY;
      if (apron < 76) return;
      var base = cvH + 6;
      var n = 16;
      ctx.fillStyle = '#04070e';
      ctx.beginPath();
      ctx.moveTo(0, cvH);
      for (var i = 0; i <= n; i++) {
        var x = (cvW / n) * i;
        var r = Math.min(cvW * 0.032, 16);
        var bob = Math.sin(i * 1.7 + G.t * 1.6) * 2;
        ctx.lineTo(x - r, base);
        ctx.arc(x, base + bob - r * 0.2, r, Math.PI, 0);
      }
      ctx.lineTo(cvW, cvH);
      ctx.closePath();
      ctx.fill();

      /* 관중석 상단 네온 라인 */
      ctx.strokeStyle = 'rgba(62,231,255,.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, base - Math.min(cvW * 0.032, 16) * 1.5);
      ctx.lineTo(cvW, base - Math.min(cvW * 0.032, 16) * 1.5);
      ctx.stroke();
    }

    function drawArena() {
      /* 뒤 벽 */
      var g = ctx.createLinearGradient(0, 0, 0, GY + 40);
      g.addColorStop(0, 'rgba(4,8,18,0)');
      g.addColorStop(0.62, 'rgba(6,16,30,0.55)');
      g.addColorStop(1, 'rgba(8,24,40,0.85)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, GY + 40);

      /* 원경 아레나 — 네트 뒤 은은한 원형 광원과 LED 스트립 */
      var cg = ctx.createRadialGradient(NETX, GY - 110, 8, NETX, GY - 110, 300);
      cg.addColorStop(0, 'rgba(62,231,255,.10)');
      cg.addColorStop(0.55, 'rgba(90,120,255,.045)');
      cg.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, W, GY);
      [GY - 214, GY - 196].forEach(function (ly, li) {
        ctx.strokeStyle = li ? 'rgba(255,95,208,.20)' : 'rgba(62,231,255,.22)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(40, ly); ctx.lineTo(W - 40, ly);
        ctx.stroke();
      });
      /* 원호 */
      ctx.strokeStyle = 'rgba(120,190,255,.10)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(NETX, GY - 30, 250, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      /* 코트 바닥 */
      var fg = ctx.createLinearGradient(0, GY, 0, GY + 54);
      fg.addColorStop(0, '#0d2b3a');
      fg.addColorStop(0.35, '#0a2030');
      fg.addColorStop(1, '#050b14');
      ctx.fillStyle = fg;
      ctx.fillRect(0, GY, W, 54);

      /* 바닥 반사광 */
      ctx.save();
      ctx.globalAlpha = 0.5;
      var rg = ctx.createRadialGradient(NETX, GY + 6, 10, NETX, GY + 6, 420);
      rg.addColorStop(0, 'rgba(62,231,255,.20)');
      rg.addColorStop(1, 'rgba(62,231,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, GY, W, 60);
      ctx.restore();

      /* 코트 라인 */
      ctx.save();
      ctx.shadowColor = 'rgba(62,231,255,.9)';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = 'rgba(143,233,255,.9)';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(0, GY + 1); ctx.lineTo(W, GY + 1); ctx.stroke();
      ctx.restore();

      /* 베이스라인 */
      ctx.strokeStyle = 'rgba(255,95,208,.85)';
      ctx.lineWidth = 3;
      ctx.shadowColor = 'rgba(255,95,208,.85)';
      ctx.shadowBlur = 10;
      [[LINE_L], [LINE_R]].forEach(function (vx) {
        ctx.beginPath();
        ctx.moveTo(vx[0], GY - 30);
        ctx.lineTo(vx[0], GY + 4);
        ctx.stroke();
      });
      ctx.shadowBlur = 0;

      /* 서비스 라인 (장식) */
      ctx.strokeStyle = 'rgba(143,233,255,.24)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 6]);
      [NETX - 118, NETX + 118].forEach(function (vx) {
        ctx.beginPath();
        ctx.moveTo(vx, GY - 16);
        ctx.lineTo(vx, GY + 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      /* 바닥 눈금 */
      ctx.strokeStyle = 'rgba(120,200,255,.10)';
      ctx.lineWidth = 1;
      for (var k = 0; k <= 16; k++) {
        var x = (W / 16) * k;
        ctx.beginPath();
        ctx.moveTo(x, GY + 4);
        ctx.lineTo(x + (x - NETX) * 0.06, GY + 40);
        ctx.stroke();
      }
    }

    function drawMarks() {
      for (var i = 0; i < G.marks.length; i++) {
        var m = G.marks[i];
        var a = Math.min(1, m.t / 1.6 + 0.15);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.translate(m.x, m.y - 2);
        if (m.kind === 'in') {
          ctx.strokeStyle = GRN;
          ctx.shadowColor = GRN; ctx.shadowBlur = 14;
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(0, 0, 15, 5, 0, 0, 6.283); ctx.stroke();
        } else {
          ctx.strokeStyle = RED;
          ctx.shadowColor = RED; ctx.shadowBlur = 14;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-9, -3); ctx.lineTo(9, 3);
          ctx.moveTo(9, -3); ctx.lineTo(-9, 3);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawNet() {
      var wave = G.netWave;
      var halfW = 14;
      ctx.save();

      /* 뒤판(코트 디밍) */
      ctx.fillStyle = 'rgba(3,10,18,.45)';
      ctx.fillRect(NETX - halfW - 3, NETTOP, halfW * 2 + 6, GY - NETTOP);

      /* 상단 테이프 (처짐) */
      var sag = wave * 5;
      ctx.strokeStyle = 'rgba(248,252,255,.95)';
      ctx.lineWidth = 6;
      ctx.shadowColor = 'rgba(190,235,255,.95)';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(NETX - halfW - 2, NETTOP + sag * 0.2);
      ctx.quadraticCurveTo(NETX, NETTOP + 4 + sag, NETX + halfW + 2, NETTOP + sag * 0.2);
      ctx.stroke();
      ctx.shadowBlur = 0;

      /* 메쉬 — 가는 그물 */
      ctx.strokeStyle = 'rgba(200,238,255,.20)';
      ctx.lineWidth = 0.8;
      var seg = 13;
      for (var i = 1; i < seg; i++) {
        var k = i / seg;
        var yy = NETTOP + 6 + (GY - NETTOP - 6) * k;
        var bend = Math.sin(k * Math.PI) * wave * 7;
        ctx.beginPath();
        ctx.moveTo(NETX - halfW + bend, yy);
        ctx.lineTo(NETX + halfW + bend, yy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(200,238,255,.14)';
      for (var j = 0; j <= 8; j++) {
        var xx = NETX - halfW + (halfW * 2 / 8) * j;
        var bb = Math.sin((j / 8) * Math.PI) * wave * 3;
        ctx.beginPath();
        ctx.moveTo(xx + bb, NETTOP + 6);
        ctx.lineTo(xx + bb, GY);
        ctx.stroke();
      }

      /* 하단 밴드 */
      ctx.strokeStyle = 'rgba(226,240,255,.55)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(NETX - halfW, GY - 1);
      ctx.lineTo(NETX + halfW, GY - 1);
      ctx.stroke();

      /* 포스트 */
      ctx.fillStyle = '#0d2334';
      ctx.strokeStyle = 'rgba(143,233,255,.55)';
      ctx.lineWidth = 1.6;
      rr(NETX - 2.2, NETTOP - 10, 4.4, GY - NETTOP + 10, 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(200,240,255,.9)';
      ctx.beginPath(); ctx.arc(NETX, NETTOP - 10, 3.4, 0, 6.283); ctx.fill();
      ctx.restore();
    }

    function drawPlayers() {
      for (var i = 0; i < 2; i++) drawPlayer(G.players[i]);
    }

    function drawPlayer(p) {
      var col = p.i === 0 ? C1 : C2;
      var deep = p.i === 0 ? C1_D : C2_D;
      var x = p.x, y = p.y;
      var isServer = (G.phase === 'serve' || G.phase === 'point') && G.srv === p.i;

      /* 그림자 */
      var shAlpha = 0.34 * Math.max(0.25, 1 - p.jy / 150);
      ctx.save();
      ctx.globalAlpha = shAlpha;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(x, GY + 3, 24 - p.jy * 0.05, 6, 0, 0, 6.283);
      ctx.fill();
      ctx.restore();

      /* 서브 표시 */
      if (isServer && (G.phase === 'serve')) {
        var bob = Math.sin(G.t * 4) * 3;
        ctx.save();
        ctx.globalAlpha = 0.9;
        txt('서브', x, y - PH - 42 + bob, 10, '#fff7c9', 'center', 10);
        ctx.strokeStyle = 'rgba(255,209,102,.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y - PH - 32 + bob);
        ctx.lineTo(x, y - PH - 20 + bob);
        ctx.stroke();
        ctx.restore();
      }

      /* 다리 */
      var stride = Math.sin(p.walk) * (p.moveDir ? 9 : 1.6);
      ctx.strokeStyle = col;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.shadowColor = col; ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(x, y - 34);
      ctx.lineTo(x - stride * 0.5 - 4, y - 14);
      ctx.lineTo(x - stride * 0.7 - 3, y - 2);
      ctx.moveTo(x, y - 34);
      ctx.lineTo(x + stride * 0.5 + 4, y - 14);
      ctx.lineTo(x + stride * 0.7 + 3, y - 2);
      ctx.stroke();

      /* 몸통 */
      ctx.shadowBlur = 16;
      var bg2 = ctx.createLinearGradient(x, y - 78, x, y - 30);
      bg2.addColorStop(0, col);
      bg2.addColorStop(1, deep);
      ctx.fillStyle = bg2;
      rr(x - 14, y - 76, 28, 44, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      /* 머리 */
      ctx.shadowBlur = 14;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x + p.face * 2, y - 84, 10.5, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#04121a';
      ctx.beginPath(); ctx.arc(x + p.face * 5, y - 85, 3.2, 0, 6.283); ctx.fill();

      /* 라켓 팔 */
      var sw = p.swingT / 0.26;                     // 1 → 0
      var swingOn = p.swingT > 0;
      var baseA = p.face > 0 ? -0.55 : Math.PI + 0.55;
      var armA = baseA;
      if (swingOn) {
        var k = 1 - Math.max(0, Math.min(1, sw));
        var ease = k * k * (3 - 2 * k);
        armA = baseA + p.face * (-2.1 + ease * 3.3);
      }
      var sx = x + p.face * 6, sy = y - 66;
      var armLen = 26;
      var hx = sx + Math.cos(armA) * armLen;
      var hy = sy + Math.sin(armA) * armLen;

      ctx.strokeStyle = 'rgba(255,255,255,.8)';
      ctx.lineWidth = 4.5;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      /* 라켓 헤드 */
      ctx.save();
      ctx.translate(hx + Math.cos(armA) * 12, hy + Math.sin(armA) * 12);
      ctx.rotate(armA + 0.4);
      var hot = swingOn && p.swingType === 'smash';
      ctx.strokeStyle = hot ? GOLD : '#eaf8ff';
      ctx.shadowColor = hot ? GOLD : col;
      ctx.shadowBlur = hot ? 18 : 10;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 10.5, 0, 0, 6.283);
      ctx.stroke();
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      for (var s2 = -2; s2 <= 2; s2++) {
        ctx.beginPath(); ctx.moveTo(-12, s2 * 3.4); ctx.lineTo(12, s2 * 3.4); ctx.stroke();
      }
      for (var s3 = -2; s3 <= 2; s3++) {
        ctx.beginPath(); ctx.moveTo(s3 * 5.2, -8); ctx.lineTo(s3 * 5.2, 8); ctx.stroke();
      }
      ctx.restore();

      /* 스윙 잔상 */
      if (swingOn) {
        var a0 = baseA, a1 = armA;
        ctx.save();
        ctx.globalAlpha = 0.34 * sw;
        ctx.strokeStyle = p.swingType === 'smash' ? GOLD : col;
        ctx.lineWidth = 9;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(sx, sy, 46, Math.min(a0, a1), Math.max(a0, a1));
        ctx.stroke();
        ctx.restore();
      }

      /* 점프 링 */
      if (!p.onGround) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, GY + 2, 26, 7, 0, 0, 6.283);
        ctx.stroke();
        ctx.restore();
      }
      ctx.shadowBlur = 0;
    }

    function drawShuttle() {
      var s = G.sh;
      if (!s.live && G.phase === 'point') { /* 착지 후에도 잠깐 그림 */ }
      var col = s.lightning ? GOLD : (s.kind === 'smash' ? '#ff9ee0' : C1);

      /* 그림자 */
      var hgt = Math.max(0, GY - s.y);
      if (s.x > -20 && s.x < W + 20) {
        ctx.save();
        ctx.globalAlpha = U.clamp(0.36 - hgt / 1400, 0.05, 0.36);
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.ellipse(s.x, GY + 2, 9 + hgt * 0.03, 3.4, 0, 0, 6.283);
        ctx.fill();
        ctx.restore();
      }

      /* 잔상 */
      for (var i = 0; i < s.trail.length; i++) {
        var tp = s.trail[i];
        var a = (i / s.trail.length) * (s.lightning ? 0.8 : 0.5);
        var rad = (s.lightning ? 7 : 5) * (0.35 + (i / s.trail.length) * 0.8);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = s.lightning ? (i % 2 ? GOLD : '#fff8d6') : col;
        ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(tp.x, tp.y, rad, 0, 6.283); ctx.fill();
        ctx.restore();
      }

      /* 본체 */
      var ang = Math.atan2(s.vy, s.vx);
      if (!s.live) ang = 0.8;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(ang);
      /* 깃털 스커트 */
      ctx.fillStyle = 'rgba(240,250,255,.94)';
      ctx.strokeStyle = 'rgba(190,235,255,.9)';
      ctx.lineWidth = 0.9;
      ctx.shadowColor = col; ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(-2, -6.4);
      ctx.lineTo(-15, -9.4);
      ctx.lineTo(-15, 9.4);
      ctx.lineTo(-2, 6.4);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#7fb7d8';
      for (var f = -2; f <= 2; f++) {
        ctx.beginPath();
        ctx.moveTo(-3, f * 1.6);
        ctx.lineTo(-14.4, f * 2.9);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      /* 코르크 */
      ctx.fillStyle = s.lightning ? GOLD : '#f6d98a';
      ctx.beginPath();
      ctx.ellipse(1.5, 0, 4.4, 4.1, 0, 0, 6.283);
      ctx.fill();
      ctx.restore();
      ctx.shadowBlur = 0;
    }

    function drawParts() {
      var i, o;
      for (i = 0; i < G.rings.length; i++) {
        o = G.rings[i];
        var k = o.t / o.dur;
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.strokeStyle = o.col;
        ctx.lineWidth = 3 * (1 - k) + 0.8;
        ctx.shadowColor = o.col; ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(o.x, o.y, U.lerp(o.r0, o.r1, k), 0, 6.283);
        ctx.stroke();
        ctx.restore();
      }
      for (i = 0; i < G.parts.length; i++) {
        o = G.parts[i];
        var p2 = o.t / o.dur;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p2);
        ctx.fillStyle = o.col;
        ctx.shadowColor = o.col; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r * (1 - p2 * 0.5), 0, 6.283); ctx.fill();
        ctx.restore();
      }
      for (i = 0; i < G.floaters.length; i++) {
        o = G.floaters[i];
        var q = o.t / o.dur;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - q);
        txt(o.txt, o.x, o.y, o.size, o.col, 'center', 14);
        ctx.restore();
      }
      /* 라이트닝 볼트 */
      if (G.lightBolt) {
        var lb = G.lightBolt;
        var a2 = Math.max(0, 1 - lb.t / 0.5);
        ctx.save();
        ctx.globalAlpha = a2;
        ctx.strokeStyle = '#fff8cf';
        ctx.lineWidth = 3.2;
        ctx.shadowColor = GOLD; ctx.shadowBlur = 26;
        ctx.beginPath();
        var lx = lb.x, ly = lb.y;
        ctx.moveTo(lx, ly);
        for (var b = 1; b <= 6; b++) {
          lx += U.rand(-16, 26) + 16;
          ly += U.rand(-14, 14) + 12;
          ctx.lineTo(lx, ly);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawConfetti() {
      for (var i = 0; i < G.confetti.length; i++) {
        var c = G.confetti[i];
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.col;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }
    }

    function drawHudWorld() {
      /* 스코어보드 */
      var top = 40;
      ctx.save();
      ctx.globalAlpha = 0.96;
      ctx.fillStyle = 'rgba(4,9,18,.78)';
      rr(NETX - 118, top - 22, 236, 64, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,180,255,.26)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      txt(String(G.score[0]), NETX - 34, top + 6, 30, C1, 'center', 16);
      txt(':', NETX, top + 6, 22, 'rgba(200,225,255,.5)', 'center', 0);
      txt(String(G.score[1]), NETX + 34, top + 6, 30, C2, 'center', 16);

      var meta = 'SET ' + G.setNo + ' · ' + (G.target === 7 ? '7점 단판' : '11점 3판') +
        (G.mode === 'duo' ? ' · 2인' : ' · ' + LV[G.level].name);
      txt(meta, NETX, top + 30, 8.6, 'rgba(150,190,225,.8)', 'center', 0, 800);

      /* 세트 점수 핍 */
      var pipY = top - 14;
      for (var i = 0; i < Math.ceil(G.sets / 2) + 1; i++) {
        var cxp = NETX - 24 + i * 16;
        var on0 = G.setsWon[0] > i, on1 = G.setsWon[1] > i;
        ctx.fillStyle = on0 ? C1 : 'rgba(120,170,255,.18)';
        ctx.beginPath(); ctx.arc(cxp, pipY - 6, 3, 0, 6.283); ctx.fill();
        ctx.fillStyle = on1 ? C2 : 'rgba(120,170,255,.18)';
        ctx.beginPath(); ctx.arc(cxp, pipY + 4, 3, 0, 6.283); ctx.fill();
      }

      /* 서브 표시 */
      var srvCol = G.srv === 0 ? C1 : C2;
      txt('SERVE', G.srv === 0 ? NETX - 78 : NETX + 78, top + 6, 8, srvCol, 'center', 8);

      /* 랠리 카운터 */
      if (G.rally >= 3 && G.phase === 'rally') {
        var pop = 1 + G.rallyPop * 0.35;
        ctx.save();
        ctx.translate(NETX, top + 96);
        ctx.scale(pop, pop);
        txt(G.rally + ' RALLY!', 0, 0, 15, GOLD, 'center', 18);
        ctx.restore();
      }

      /* 배너 */
      if (G.banner) {
        var b = G.banner;
        var k2 = b.t / b.dur;
        var sc = k2 < 0.16 ? U.lerp(0.6, 1.06, k2 / 0.16) : (k2 > 0.84 ? U.lerp(1.06, 0.9, (k2 - 0.84) / 0.16) : 1.0);
        var alpha = k2 > 0.84 ? (1 - (k2 - 0.84) / 0.16) : 1;
        var bc = b.kind === 'set' ? GOLD : (b.kind === 'win1' ? C2 : C1);
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(NETX, GY - 250);
        ctx.scale(sc, sc);
        ctx.fillStyle = 'rgba(4,9,18,.88)';
        rr(-104, -34, 208, 78, 16);
        ctx.fill();
        ctx.strokeStyle = bc;
        ctx.lineWidth = 1.6;
        ctx.shadowColor = bc; ctx.shadowBlur = 22;
        ctx.stroke();
        ctx.shadowBlur = 0;
        txt(b.main, 0, -13, 24, bc, 'center', 20);
        txt(b.sub, 0, 14, 11, 'rgba(210,232,255,.9)', 'center', 0, 800);
        if (b.who && b.kind !== 'set') txt(b.who, 0, 31, 8.4, 'rgba(160,200,235,.85)', 'center', 0, 800);
        ctx.restore();
      }

      /* 스매시 준비 표시 */
      if (G.gaugeReady && (G.phase === 'rally' || G.phase === 'serve')) {
        var bl = 0.62 + 0.38 * Math.sin(G.t * 8);
        ctx.save();
        ctx.globalAlpha = bl;
        txt('🔥 LIGHTNING READY — 공중에서 스매시!', NETX, GY - 118, 9.5, GOLD, 'center', 14);
        ctx.restore();
      }

      /* 조작 힌트 (시작 직후) */
      if (G.phase === 'serve' && G.serveT < 1.2 && !G.paused) {
        var pr = G.players[G.srv];
        txt('스윙 버튼으로 서브!', pr.x, pr.y - PH - 64, 10, 'rgba(200,230,255,.9)', 'center', 10);
      }
    }


    /* ============================================================
       HUD 동기화
       ============================================================ */
    function syncHud() {
      if (elSet) elSet.textContent = String(G.setNo);
      if (elS0) elS0.textContent = String(G.score[0]);
      if (elS1) elS1.textContent = String(G.score[1]);
      if (elRally) elRally.textContent = String(G.rally);
      var gp = Math.round(G.gauge);
      if (gaugeFill) gaugeFill.style.width = gp + '%';
      if (gaugeTxt) gaugeTxt.textContent = G.gaugeReady ? '🔥 READY' : ('🔥 ' + gp + '%');
      if (gaugeEl) gaugeEl.classList.toggle('is-ready', !!G.gaugeReady);
      if (smashBtn) smashBtn.classList.toggle('is-hot', !!G.gaugeReady);
    }

    /* ============================================================
       루프
       ============================================================ */
    function loop(now) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!last) last = now;
      var dt = (now - last) / 1000;
      last = now;
      if (!isFinite(dt) || dt < 0) dt = 0;
      if (dt > 0.05) dt = 0.05;
      G.t += dt;
      if (G.shakeT > 0) G.shakeT = Math.max(0, G.shakeT - dt);
      if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.4);
      if (!G.paused && G.phase !== 'menu') {
        var sim = dt;
        if (G.slow > 0) { G.slow -= dt; sim = dt * 0.38; }
        acc += sim;
        var guard = 0;
        while (acc >= STEP && guard < 14) { step(STEP); acc -= STEP; guard++; }
        if (guard >= 14) acc = 0;
      } else {
        acc = 0;
      }
      updateFx(dt);
      draw(now);
    }

    /* ============================================================
       이벤트 연결
       ============================================================ */
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    cv.addEventListener('pointerdown', onCvDown);
    cv.addEventListener('pointermove', onCvMove);
    cv.addEventListener('pointerup', onCvUp);
    cv.addEventListener('pointercancel', onCvUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    padEl.addEventListener('pointerdown', onPadDown);
    padEl.addEventListener('pointerup', onPadUp);
    padEl.addEventListener('pointercancel', onPadUp);
    padEl.addEventListener('pointerleave', onPadUp);
    pad2El.addEventListener('pointerdown', onPadDown);
    pad2El.addEventListener('pointerup', onPadUp);
    pad2El.addEventListener('pointercancel', onPadUp);
    pad2El.addEventListener('pointerleave', onPadUp);

    /* 모드 칩 */
    function chipGroup(sel, attr, cb) {
      var box = wrap.querySelector(sel);
      if (!box) return;
      box.addEventListener('click', function (e) {
        var b = e.target.closest('.bd-chip');
        if (!b) return;
        var kids = box.querySelectorAll('.bd-chip');
        for (var i = 0; i < kids.length; i++) kids[i].classList.remove('is-on');
        b.classList.add('is-on');
        SND.click();
        if (cb) cb(b.dataset[attr]);
      });
    }
    chipGroup('#bdModeChips', 'mode', function (m) {
      var lv = wrap.querySelector('#bdLevelBox');
      if (lv) lv.style.display = m === 'duo' ? 'none' : '';
      G.mode = m === 'duo' ? 'duo' : 'ai';
      syncPads();
    });
    chipGroup('#bdLvChips', 'lv');
    chipGroup('#bdRuleChips', 'rule');

    wrap.querySelector('#bdStartBtn').addEventListener('click', function () { SND.click(); startMatch(); });
    wrap.querySelector('#bdPause').addEventListener('click', function () { setPaused(!G.paused); });
    wrap.querySelector('#bdResume').addEventListener('click', function () { setPaused(false); });
    wrap.querySelector('#bdRestart').addEventListener('click', function () {
      G.paused = false; elPauseOv.hidden = true; startMatch();
    });
    wrap.querySelector('#bdHome1').addEventListener('click', function () { if (api.back) api.back(); });
    wrap.querySelector('#bdAgain').addEventListener('click', function () { elOverOv.hidden = true; startMatch(); });
    wrap.querySelector('#bdHome2').addEventListener('click', function () { if (api.back) api.back(); });

    /* 초기 */
    var touchUI = isTouch || window.innerWidth < 760;
    keysEl.hidden = touchUI;
    syncPads();
    buildBackdrop(320, 240);
    layout();
    refreshStartCard();
    syncHud();

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(stageEl);
    }
    window.addEventListener('resize', layout);
    raf = requestAnimationFrame(loop);

    /* ============================================================
       destroy
       ============================================================ */
    function destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      if (ro) { try { ro.disconnect(); } catch (e) { } ro = null; }
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', layout);
      cv.removeEventListener('pointerdown', onCvDown);
      cv.removeEventListener('pointermove', onCvMove);
      cv.removeEventListener('pointerup', onCvUp);
      cv.removeEventListener('pointercancel', onCvUp);
      padEl.removeEventListener('pointerdown', onPadDown);
      padEl.removeEventListener('pointerup', onPadUp);
      padEl.removeEventListener('pointercancel', onPadUp);
      padEl.removeEventListener('pointerleave', onPadUp);
      if (pad2El) {
        pad2El.removeEventListener('pointerdown', onPadDown);
        pad2El.removeEventListener('pointerup', onPadUp);
        pad2El.removeEventListener('pointercancel', onPadUp);
        pad2El.removeEventListener('pointerleave', onPadUp);
      }
      try { SND.close(); } catch (e) { }
      root.textContent = '';
    }

    /* ============================================================
       QA 훅
       ============================================================ */
    return {
      destroy: destroy,
      pause: function (on) { setPaused(on === undefined ? true : !!on); },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          var s = G.sh;
          return {
            phase: G.phase, paused: G.paused, mode: G.mode, level: G.level,
            target: G.target, sets: G.sets,
            score: [G.score[0], G.score[1]], setsWon: [G.setsWon[0], G.setsWon[1]],
            setNo: G.setNo, srv: G.srv, rally: G.rally, rallyBest: G.rallyBest,
            gauge: Math.round(G.gauge), ready: G.gaugeReady,
            smash: G.smashCount, light: G.lightCount, over: G.over, winner: G.winner,
            sh: { x: Math.round(s.x * 10) / 10, y: Math.round(s.y * 10) / 10, vx: Math.round(s.vx), vy: Math.round(s.vy), live: s.live, kind: s.kind, lightning: s.lightning, netHit: s.netHit, trail: s.trail.length },
            p0: { x: Math.round(G.players[0].x), jy: Math.round(G.players[0].jy), ground: G.players[0].onGround, swing: Math.round(G.players[0].swingT * 100) / 100 },
            p1: { x: Math.round(G.players[1].x), jy: Math.round(G.players[1].jy), ground: G.players[1].onGround, swing: Math.round(G.players[1].swingT * 100) / 100 },
            banner: G.banner ? (G.banner.main + '|' + G.banner.sub) : '',
            startOpen: !elStart.hidden, pauseOpen: !elPauseOv.hidden, overOpen: !elOverOv.hidden,
            view: { s: Math.round(view.s * 1000) / 1000, ox: Math.round(view.ox), oy: Math.round(view.oy) },
            padVisible: !padEl.hidden, pad2Visible: !pad2El.hidden, narrow: wrap.classList.contains('narrow') || wrap.classList.contains('is-narrow'),
            world: { W: W, H: H, GY: GY, NETX: NETX, NETTOP: NETTOP, LINE_L: LINE_L, LINE_R: LINE_R }
          };
        },
        view: function () { return { s: view.s, ox: view.ox, oy: view.oy, cw: cvW, ch: cvH, dpr: dpr }; },
        toScreen: function (x, y) { return { x: view.ox + x * view.s, y: view.oy + y * view.s }; },
        world: function () { return { W: W, H: H, GY: GY, NETX: NETX, NETTOP: NETTOP, LINE_L: LINE_L, LINE_R: LINE_R, PH: PH }; },
        setMode: function (mode, lv, rule) {
          var m = mode || 'ai', l = lv || 'pro', r = rule === 7 ? 7 : 11;
          var mc = wrap.querySelectorAll('#bdModeChips .bd-chip');
          for (var i = 0; i < mc.length; i++) mc[i].classList.toggle('is-on', mc[i].dataset.mode === m);
          var lc = wrap.querySelectorAll('#bdLvChips .bd-chip');
          for (var j = 0; j < lc.length; j++) lc[j].classList.toggle('is-on', lc[j].dataset.lv === l);
          var rc = wrap.querySelectorAll('#bdRuleChips .bd-chip');
          for (var k = 0; k < rc.length; k++) rc[k].classList.toggle('is-on', rc[k].dataset.rule === String(r));
          var box = wrap.querySelector('#bdLevelBox');
          if (box) box.style.display = m === 'duo' ? 'none' : '';
          return readMode();
        },
        start: function () { startMatch(); return G.phase; },
        serve: function () { doServe('serve'); return G.phase; },
        swing: function (pi, type) { doSwing(pi === 1 ? 1 : 0, type || 'drive'); return G.phase; },
        hold: function (pi, k, on) { IN[pi === 1 ? 'p2' : 'p1'][k] = !!on; return IN[pi === 1 ? 'p2' : 'p1']; },
        jump: function (pi) { var p = G.players[pi === 1 ? 1 : 0]; if (p.onGround) { p.vy = -JUMPV; p.onGround = false; } return p.jy; },
        setPlayer: function (pi, x) {
          var p = G.players[pi === 1 ? 1 : 0];
          p.x = pi === 1 ? U.clamp(x, NETX + 42, W - 64) : U.clamp(x, 64, NETX - 42);
          return p.x;
        },
        setShuttle: function (x, y, vx, vy) {
          var s = G.sh;
          s.x = x; s.y = y; s.vx = vx || 0; s.vy = vy || 0; s.live = true; s.trail.length = 0;
          return { x: s.x, y: s.y };
        },
        aimShot: function (key, pi) { return aimProbe(key, pi === 1 ? 1 : 0); },
        probe: function (key, fx, fy, dir, tx) {
          var p = planShot(fx, fy, dir || 1, key, tx);
          if (!p) return null;
          var r = simShot(fx, fy, p.vx, p.vy);
          return { vx: Math.round(p.vx), vy: Math.round(p.vy), ang: p.ang, spd: Math.round(p.spd), land: Math.round(r.x), t: Math.round(r.t * 100) / 100, netY: r.netY === null ? null : Math.round(r.netY), minY: Math.round(r.minY) };
        },
        gauge: function (v) { G.gauge = U.clamp(v == null ? 100 : v, 0, 100); G.gaugeReady = G.gauge >= 100; syncHud(); return G.gauge; },
        point: function (pi) { awardPoint(pi === 1 ? 1 : 0, 'in'); return [G.score[0], G.score[1], G.phase]; },
        setScore: function (a, b) { G.score = [a, b]; G.total = [a, b]; syncHud(); return G.score; },
        forceEnd: function () { endMatch(); return G.phase; },
        skip: function (sec) {
          var t = Math.min(6, Math.max(0, sec || 1));
          for (var i = 0; i < t * 120; i++) step(STEP);
          updateFx(t);
          return { phase: G.phase, score: [G.score[0], G.score[1]] };
        },
        next: function () { G.pointT = 0; nextAfterPoint(); return G.phase; },
        modes: function () { return { mode: G.mode, level: G.level, target: G.target, sets: G.sets }; },
        levels: function () { return Object.keys(LV); },
        hitTypes: function () { return Object.keys(SHOTS); },
        simShot: function (x, y, vx, vy) { var r = simShot(x, y, vx, vy); return { x: Math.round(r.x), y: Math.round(r.y), t: Math.round(r.t * 100) / 100, netY: r.netY === null ? null : Math.round(r.netY) }; },
        rallyBest: function () { return G.rallyBest; },
        totals: function () { return { t: [G.total[0], G.total[1]], pts: G.total[0] * 100 + G.rallyBest * 20 + G.smashCount * 25 + G.lightCount * 120 }; }
      }
    };

    function aimProbe(key, pi) {
      var p = G.players[pi];
      var dir = pi === 0 ? 1 : -1;
      var tx = hitTarget(p, key, dir);
      var plan = planShot(G.sh.x, G.sh.y, dir, key, tx);
      return { tx: Math.round(tx), plan: plan ? { vx: Math.round(plan.vx), vy: Math.round(plan.vy), ang: plan.ang } : null, reach: inReach(p, G.sh) };
    }
  }

  /* ============================================================
     허브 카드 프리뷰
     ============================================================ */
  function preview(pctx, w, h, t) {
    var g = pctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0a1e');
    g.addColorStop(0.55, '#0b0d20');
    g.addColorStop(1, '#05060d');
    pctx.fillStyle = g;
    pctx.fillRect(0, 0, w, h);

    var pad = Math.min(w, h) * 0.07;
    var fx = pad, fy = pad * 0.7, fw = w - pad * 2, fh = h - pad * 1.5;
    var gy = fy + fh * 0.82;
    var nxp = fx + fw * 0.5;
    var ntop = gy - fh * 0.3;

    /* 관중 점 */
    for (var i = 0; i < 34; i++) {
      var px = fx + ((i * 97) % 100) / 100 * fw;
      var py = fy + ((i * 53) % 100) / 100 * (fh * 0.62) + 4;
      pctx.fillStyle = 'hsla(' + ((i * 47) % 360) + ',85%,70%,' + (0.1 + (i % 5) * 0.05).toFixed(2) + ')';
      pctx.beginPath(); pctx.arc(px, py, Math.max(0.7, w * 0.004), 0, 6.283); pctx.fill();
    }

    /* 바닥 */
    var fg = pctx.createLinearGradient(0, gy, 0, gy + fh * 0.2);
    fg.addColorStop(0, '#0d2b3a');
    fg.addColorStop(1, '#050b14');
    pctx.fillStyle = fg;
    pctx.fillRect(fx, gy, fw, fh * 0.2);
    pctx.strokeStyle = 'rgba(143,233,255,.85)';
    pctx.lineWidth = 1.6;
    pctx.shadowColor = 'rgba(62,231,255,.9)'; pctx.shadowBlur = 10;
    pctx.beginPath(); pctx.moveTo(fx, gy); pctx.lineTo(fx + fw, gy); pctx.stroke();
    pctx.shadowBlur = 0;

    /* 베이스라인 */
    pctx.strokeStyle = 'rgba(255,95,208,.8)';
    pctx.lineWidth = 2;
    [fx + fw * 0.05, fx + fw * 0.95].forEach(function (x) {
      pctx.beginPath(); pctx.moveTo(x, gy - fh * 0.06); pctx.lineTo(x, gy); pctx.stroke();
    });

    /* 네트 */
    pctx.strokeStyle = 'rgba(190,235,255,.45)';
    pctx.lineWidth = 1;
    for (var r = 0; r <= 4; r++) {
      var yy = ntop + (gy - ntop) * (r / 4);
      pctx.beginPath(); pctx.moveTo(nxp - fw * 0.02, yy); pctx.lineTo(nxp + fw * 0.02, yy); pctx.stroke();
    }
    pctx.strokeStyle = 'rgba(255,255,255,.9)';
    pctx.lineWidth = 2.4;
    pctx.beginPath(); pctx.moveTo(nxp - fw * 0.022, ntop); pctx.lineTo(nxp + fw * 0.022, ntop); pctx.stroke();

    /* 선수 2 */
    function fig(cx, col, deep, face, lean) {
      var hh = fh * 0.36;
      pctx.save();
      pctx.shadowColor = col; pctx.shadowBlur = 12;
      pctx.strokeStyle = col;
      pctx.lineWidth = Math.max(2, w * 0.012);
      pctx.lineCap = 'round';
      pctx.beginPath();
      pctx.moveTo(cx, gy - hh * 0.32);
      pctx.lineTo(cx - hh * 0.16, gy - 2);
      pctx.moveTo(cx, gy - hh * 0.32);
      pctx.lineTo(cx + hh * 0.16, gy - 2);
      pctx.stroke();
      var bg2 = pctx.createLinearGradient(cx, gy - hh * 0.82, cx, gy - hh * 0.3);
      bg2.addColorStop(0, col); bg2.addColorStop(1, deep);
      pctx.fillStyle = bg2;
      var bw = Math.max(4, w * 0.032);
      pctx.beginPath();
      if (pctx.roundRect) pctx.roundRect(cx - bw / 2, gy - hh * 0.82, bw, hh * 0.52, bw * 0.4);
      else pctx.rect(cx - bw / 2, gy - hh * 0.82, bw, hh * 0.52);
      pctx.fill();
      pctx.fillStyle = col;
      pctx.beginPath(); pctx.arc(cx + face * 1.5, gy - hh * 0.9, bw * 0.42, 0, 6.283); pctx.fill();
      /* 라켓 */
      var ang = -0.7 + lean;
      var hx = cx + face * bw * 0.9 + Math.cos(ang) * face * hh * 0.3;
      var hy = gy - hh * 0.62 + Math.sin(ang) * hh * 0.22;
      pctx.strokeStyle = 'rgba(255,255,255,.85)';
      pctx.lineWidth = Math.max(1.4, w * 0.008);
      pctx.beginPath(); pctx.moveTo(cx + face * bw * 0.4, gy - hh * 0.6); pctx.lineTo(hx, hy); pctx.stroke();
      pctx.strokeStyle = '#eaf8ff';
      pctx.lineWidth = Math.max(1.2, w * 0.007);
      pctx.beginPath(); pctx.ellipse(hx, hy, w * 0.035, w * 0.024, ang, 0, 6.283); pctx.stroke();
      pctx.restore();
    }
    var sw = Math.sin(t / 520);
    fig(fx + fw * 0.27, C1, C1_D, 1, sw * 0.5);
    fig(fx + fw * 0.73, C2, C2_D, -1, -sw * 0.5);

    /* 셔틀콕 + 잔상 */
    var k = (Math.sin(t / 700) * 0.5 + 0.5);
    var bx = U.lerp(fx + fw * 0.36, fx + fw * 0.62, k);
    var by = gy - fh * 0.5 + Math.sin(k * Math.PI) * fh * 0.34;
    for (var j = 0; j < 6; j++) {
      var a = j / 6;
      pctx.globalAlpha = a * 0.4;
      pctx.fillStyle = C1;
      pctx.beginPath();
      pctx.arc(U.lerp(fx + fw * 0.36, bx, a), U.lerp(gy - fh * 0.5, by, a), Math.max(1, w * 0.008), 0, 6.283);
      pctx.fill();
    }
    pctx.globalAlpha = 1;
    pctx.save();
    pctx.translate(bx, by);
    pctx.rotate(-0.6 + k * 1.2);
    pctx.fillStyle = 'rgba(240,250,255,.95)';
    pctx.shadowColor = C1; pctx.shadowBlur = 10;
    pctx.beginPath();
    var sr = Math.max(3, w * 0.022);
    pctx.moveTo(-sr * 0.2, -sr * 0.5);
    pctx.lineTo(-sr * 1.4, -sr * 0.8);
    pctx.lineTo(-sr * 1.4, sr * 0.8);
    pctx.lineTo(-sr * 0.2, sr * 0.5);
    pctx.closePath();
    pctx.fill();
    pctx.fillStyle = GOLD;
    pctx.beginPath(); pctx.arc(0, 0, sr * 0.36, 0, 6.283); pctx.fill();
    pctx.restore();

    /* 라벨 */
    var fs = Math.max(7, Math.round(h * 0.062));
    pctx.font = '900 ' + fs + 'px ' + FONT;
    pctx.textAlign = 'left';
    pctx.textBaseline = 'alphabetic';
    var lbl = 'RALLY ' + (12 + Math.floor(k * 9));
    var tw = pctx.measureText(lbl).width;
    pctx.fillStyle = 'rgba(4,9,18,.74)';
    if (pctx.roundRect) { pctx.beginPath(); pctx.roundRect(fx + 4, fy + fh - fs - 8, tw + 12, fs + 8, 5); pctx.fill(); }
    pctx.fillStyle = GOLD;
    pctx.shadowColor = GOLD; pctx.shadowBlur = 8;
    pctx.fillText(lbl, fx + 10, fy + fh - 4);
    pctx.shadowBlur = 0;
    pctx.textAlign = 'start';
  }

  /* ============================================================
     등록
     ============================================================ */
  GL.register({
    id: 'badminton',
    title: '네온 스매시 배드민턴: 셔틀콕 랠리',
    icon: '🏸',
    genre: 'action',
    badge: '스포츠·대전',
    accent: '#ff5fd0',
    desc: '60fps 사이드뷰 네온 배드민턴. VS AI 3단계(루키·프로·마스터) · 2인 로컬 · 11점 3판 2선승/7점 단판 · 셔틀콕 공기저항 물리 · 하이클리어/드라이브/점프 스매시 · SMASH 게이지 네온 라이트닝 · 네트 걸림과 코트 IN/OUT 판정.',
    keywords: '배드민턴 badminton 셔틀콕 스포츠 스매시 smash 랠리 rally 네트 2인 대전 AI 테니스 라켓',
    isNew: true,
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
