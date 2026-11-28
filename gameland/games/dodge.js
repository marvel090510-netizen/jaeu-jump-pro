/* ============================================================
   ⚡ 네온 탄막 닷지: 서바이벌 — GameLand 모듈 (v1.1)
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지로 맞춤 → 모든 해상도 동일 손맛
   • 자동 플라즈마 사격 · 탄막 회피 · GRAZE 스침 · 블링크 대시 · 3웨이브마다 보스
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var TAU = Math.PI * 2;
  var DASH_CD = 3.5;

  /* ---------------- 적 정의 ---------------- */
  var KIND = {
    grunt:   { r: 15, hp: 5,  ft: 1.15, score: 40,  col: '#ff5f8a', col2: '#b3133f' },
    chaser:  { r: 12, hp: 3,  ft: 99,  score: 35,  col: '#ffb347', col2: '#c25e00' },
    spiral:  { r: 16, hp: 10, ft: 0,   score: 70,  col: '#c084fc', col2: '#6d28d9' },
    sniper:  { r: 17, hp: 9,  ft: 1.7, score: 80,  col: '#ff4d6d', col2: '#8b0d2b' },
    spinner: { r: 20, hp: 13, ft: 1.9, score: 90,  col: '#ff7ad9', col2: '#9d1f8f' },
    tank:    { r: 26, hp: 26, ft: 1.9, score: 170, col: '#ff9f5a', col2: '#a33c05' }
  };

  var POW = {
    shield:    { ico: '🛡️', col: '#9df3ff', label: '실드 +1' },
    overdrive: { ico: '🔥', col: '#ff9f5a', label: '오버드라이브!' },
    magnet:    { ico: '🧲', col: '#ffd166', label: '자석 8초' }
  };

  var BOSS_NAMES = ['네온 코어', '프리즘 워든', '바이올렛 크라운', '제로 이클립스'];

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<div class="dg-wrap">' +
        '<div class="dg-stage" id="dgStage">' +
          '<div class="dg-frame" id="dgFrame">' +
            '<canvas class="dg-canvas" id="dgCanvas" aria-label="네온 탄막 닷지"></canvas>' +
            '<div class="dg-hud">' +
              '<div class="dg-hud-col">' +
                '<span class="gm-pill dg-hearts" id="dgHearts">❤️❤️❤️</span>' +
                '<span class="gm-pill dg-score" id="dgScore">0점</span>' +
              '</div>' +
              '<div class="dg-hud-col">' +
                '<span class="gm-pill" id="dgWave">WAVE 1</span>' +
                '<span class="gm-pill dg-mult" id="dgMult">×1.0</span>' +
              '</div>' +
            '</div>' +
            '<div class="dg-bossbar" id="dgBossBar" hidden>' +
              '<span class="dg-bossbar-name" id="dgBossName">👑 NEON CORE</span>' +
              '<i><b id="dgBossFill"></b></i>' +
            '</div>' +
            '<div class="dg-xp"><i id="dgXpFill"></i><span id="dgLv">LV 1</span></div>' +
            '<div class="dg-banner" id="dgBanner"></div>' +
            '<button class="dg-dash" id="dgDash" type="button" aria-label="블링크 대시">' +
              '<span class="dg-dash-ico">⚡</span><small>DASH</small>' +
              '<span class="dg-dash-cd" id="dgDashCd"></span>' +
            '</button>' +
            '<div class="dg-ready" id="dgReady">' +
              '<div class="dg-ready-card">' +
                '<span class="dg-ready-ico">⚡</span>' +
                '<h4>네온 탄막 닷지<em>SURVIVAL</em></h4>' +
                '<p><b>드래그</b>(또는 WASD·방향키)로 기체를 움직이면 앞쪽 적을 자동으로 쏴요.<br>' +
                '탄막을 <b>스치면 GRAZE</b> — 콤보 배수가 올라가요.<br>' +
                '<b>⚡ 블링크 대시</b>는 무적 돌파기, 3.5초마다 충전.</p>' +
                '<div class="dg-ready-keys"><span>드래그·마우스</span><span>WASD·방향키</span><span>Space 대시</span></div>' +
                '<button class="gm-btn gm-btn-primary dg-start" id="dgStart" type="button">▶ 출격하기</button>' +
              '</div>' +
            '</div>' +
            '<div class="dg-flash" id="dgFlash"></div>' +
          '</div>' +
        '</div>' +
        '<p class="dg-tips">3웨이브마다 👑 보스 · 스침 콤보로 점수 ×3.5까지</p>' +
      '</div>';

    var stageEl = root.querySelector('#dgStage');
    var frameEl = root.querySelector('#dgFrame');
    var cv = root.querySelector('#dgCanvas');
    var ctx = cv.getContext('2d');
    var elHearts = root.querySelector('#dgHearts');
    var elScore = root.querySelector('#dgScore');
    var elWave = root.querySelector('#dgWave');
    var elMult = root.querySelector('#dgMult');
    var elLv = root.querySelector('#dgLv');
    var elXp = root.querySelector('#dgXpFill');
    var elBossBar = root.querySelector('#dgBossBar');
    var elBossFill = root.querySelector('#dgBossFill');
    var elBossName = root.querySelector('#dgBossName');
    var elBanner = root.querySelector('#dgBanner');
    var elDash = root.querySelector('#dgDash');
    var elDashCd = root.querySelector('#dgDashCd');
    var elReady = root.querySelector('#dgReady');
    var elFlash = root.querySelector('#dgFlash');

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'ready',        // ready | run | over
      paused: false,
      t: 0,
      score: 0, wave: 0, hearts: 3, maxHearts: 3,
      graze: 0, combo: 0, mult: 1, lastGraze: -99,
      exp: 0, need: 10, lv: 1,
      fireT: 0, invUntil: 0, dashUntil: 0, dashAt: 0,
      shield: 0, odUntil: 0, magnetUntil: 0,
      waveQueue: [], gapT: 1.2, kills: 0, hudT: 0, hitTint: 0
    };
    var P = { x: VW / 2, y: VH * 0.78, tx: VW / 2, ty: VH * 0.78, r: 12 };
    var aim = { x: 0, y: -1 };
    var dashV = { x: 0, y: 0 };

    var shots = [], ebullets = [], enemies = [], beams = [], gems = [], powers = [], ghosts = [], floats = [];
    var boss = null;
    var particles = new GL.fx.Particles(280);
    var shaker = new GL.fx.Shaker();

    var stars = [];
    for (var i = 0; i < 64; i++) {
      stars.push({
        x: Math.random() * VW, y: Math.random() * VH,
        sp: 18 + Math.random() * 84, sz: 0.8 + Math.random() * 1.8,
        a: 0.18 + Math.random() * 0.5
      });
    }

    var dpr = 1, cssW = 0, cssH = 0, scale = 1;
    var bgGrad = null, nebGrad = null, shipGrad = null, hurtGrad = null;
    var glowCache = {};

    /* ---------------- 레이아웃 ---------------- */
    function layout() {
      var aw = Math.max(120, stageEl.clientWidth - 4);
      var ah = Math.max(160, stageEl.clientHeight - 2);
      var sc = Math.min(aw / VW, ah / VH);
      cssW = Math.max(1, Math.floor(VW * sc));
      cssH = Math.max(1, Math.floor(VH * sc));
      scale = cssW / VW;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.style.width = cssW + 'px';
      cv.style.height = cssH + 'px';
      frameEl.style.width = cssW + 'px';
      frameEl.style.height = cssH + 'px';
      cv.width = Math.max(1, Math.round(cssW * dpr));
      cv.height = Math.max(1, Math.round(cssH * dpr));
      bgGrad = ctx.createLinearGradient(0, 0, 0, VH);
      bgGrad.addColorStop(0, '#070c1c');
      bgGrad.addColorStop(0.55, '#050810');
      bgGrad.addColorStop(1, '#080512');
      nebGrad = ctx.createRadialGradient(VW * 0.5, VH * 0.18, 20, VW * 0.5, VH * 0.18, VH * 0.62);
      nebGrad.addColorStop(0, 'rgba(62,231,255,.14)');
      nebGrad.addColorStop(0.5, 'rgba(120,80,255,.07)');
      nebGrad.addColorStop(1, 'rgba(0,0,0,0)');
      shipGrad = ctx.createLinearGradient(0, -17, 0, 10);
      shipGrad.addColorStop(0, '#f2ffff');
      shipGrad.addColorStop(0.42, '#7defff');
      shipGrad.addColorStop(1, '#1f7fb0');
      hurtGrad = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.3, VW / 2, VH / 2, Math.max(VW, VH) * 0.62);
      hurtGrad.addColorStop(0, 'rgba(255,46,99,0)');
      hurtGrad.addColorStop(0.7, 'rgba(255,46,99,.12)');
      hurtGrad.addColorStop(1, 'rgba(255,20,70,.62)');
    }

    /* 부드러운 글로우 스프라이트(색별 1회 생성) */
    function glowSprite(col) {
      if (glowCache[col]) return glowCache[col];
      var s = 96, c = document.createElement('canvas');
      c.width = c.height = s;
      var g = c.getContext('2d');
      var rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      rg.addColorStop(0, col);
      rg.addColorStop(0.34, col);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.fillRect(0, 0, s, s);
      glowCache[col] = c;
      return c;
    }
    function softGlow(x, y, r, col, a) {
      var img = glowSprite(col);
      ctx.globalAlpha = a;
      ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
    }

    function toV(e) {
      var r = cv.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) / Math.max(1, r.width) * VW,
        y: (e.clientY - r.top) / Math.max(1, r.height) * VH
      };
    }

    /* ---------------- HUD ---------------- */
    function updateHud() {
      elScore.textContent = U.num(G.score) + '점';
      elWave.textContent = boss ? 'BOSS' : ('WAVE ' + G.wave);
      elMult.textContent = '×' + G.mult.toFixed(1);
      elLv.textContent = 'LV ' + G.lv;
      elXp.style.width = Math.min(100, (G.exp / G.need) * 100) + '%';
      var h = '';
      for (var i = 0; i < G.maxHearts; i++) h += i < G.hearts ? '❤️' : '🖤';
      if (G.shield > 0) h += ' 🛡️' + (G.shield > 1 ? '×' + G.shield : '');
      elHearts.textContent = h;
      if (boss) {
        elBossBar.hidden = false;
        elBossFill.style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + '%';
      } else {
        elBossBar.hidden = true;
      }
      var cd = Math.max(0, G.dashAt - G.t);
      elDashCd.style.height = (cd / DASH_CD * 100) + '%';
      elDash.classList.toggle('is-cool', cd > 0);
    }

    function banner(txt) {
      elBanner.textContent = txt;
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
    }

    function flash() {
      elFlash.classList.remove('is-on');
      void elFlash.offsetWidth;
      elFlash.classList.add('is-on');
    }

    function float(x, y, txt, col, size, ttl) {
      floats.push({ x: x, y: y, txt: txt, col: col || '#eafcff', size: size || 12, ttl: ttl || 0.8, t: 0 });
      if (floats.length > 26) floats.shift();
    }

    /* ---------------- 플레이어 ---------------- */
    function clampP() {
      P.tx = U.clamp(P.tx, P.r + 4, VW - P.r - 4);
      P.ty = U.clamp(P.ty, P.r + 44, VH - P.r - 10);
    }

    function stepPlayer(dt) {
      var ax = 0, ay = 0;
      if (keys.left) ax -= 1;
      if (keys.right) ax += 1;
      if (keys.up) ay -= 1;
      if (keys.down) ay += 1;
      if (ax || ay) {
        var l = Math.sqrt(ax * ax + ay * ay);
        ax /= l; ay /= l;
        aim.x = ax; aim.y = ay;
        P.tx += ax * 430 * dt;
        P.ty += ay * 430 * dt;
        clampP();
      }
      var k = 1 - Math.exp(-24 * dt);
      P.x += (P.tx - P.x) * k;
      P.y += (P.ty - P.y) * k;

      if (G.t < G.dashUntil) {
        P.tx += dashV.x * dt;
        P.ty += dashV.y * dt;
        clampP();
        P.x = P.tx; P.y = P.ty;
        if (Math.random() < 0.85) {
          ghosts.push({ x: P.x, y: P.y, t: 0, ttl: 0.34 });
        }
      }
    }

    function tryDash() {
      if (G.phase !== 'run' || G.paused) return;
      if (G.dashAt > G.t) return;
      var dx = aim.x, dy = aim.y;
      if (!dx && !dy) { dy = -1; }
      var l = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= l; dy /= l;
      dashV.x = dx * 1150; dashV.y = dy * 1150;
      G.dashUntil = G.t + 0.17;
      G.dashAt = G.t + DASH_CD;
      ghosts.push({ x: P.x, y: P.y, t: 0, ttl: 0.4 });
      particles.ring(P.x, P.y, 6, 96, '#9df3ff', 0.5, 4.5);
      particles.ring(P.x, P.y, 4, 54, '#ffffff', 0.34, 2.5);
      particles.burst(P.x - dx * 10, P.y - dy * 10, 12, {
        colors: ['#9df3ff', '#3ee7ff', '#ffffff'], angle: Math.atan2(-dy, -dx),
        spread: 1.5, speedMin: 90, speedMax: 320, ttl: 0.45, size: 2.4, grav: 0
      });
      // 쇼크웨이브: 주변 탄 소거
      for (var i = ebullets.length - 1; i >= 0; i--) {
        var b = ebullets[i];
        if (Math.abs(b.x - P.x) < 92 && Math.abs(b.y - P.y) < 92) {
          particles.burst(b.x, b.y, 2, { colors: ['#9df3ff', '#ffffff'], speedMin: 20, speedMax: 120, ttl: 0.28, size: 1.8, grav: 0 });
          ebullets.splice(i, 1);
        }
      }
      api.sfx.dash();
    }

    function hurt() {
      if (G.phase !== 'run') return;
      if (G.t < G.invUntil || G.t < G.dashUntil) return;
      if (G.shield > 0) {
        G.shield -= 1;
        G.invUntil = G.t + 0.9;
        G.hitTint = 0.22;
        particles.ring(P.x, P.y, 8, 74, '#9df3ff', 0.5, 3.5);
        float(P.x, P.y - 26, '🛡️ 실드 방어!', '#9df3ff', 12, 0.9);
        api.sfx.power();
        updateHud();
        return;
      }
      G.hearts -= 1;
      G.invUntil = G.t + 1.2;
      G.hitTint = 0.4;
      G.combo = 0; G.mult = 1; G.lastGraze = -99;
      shaker.add(15, 0.42);
      particles.burst(P.x, P.y, 16, {
        colors: ['#ff5f8a', '#ffffff', '#ffd166'], speedMin: 60, speedMax: 280,
        ttl: 0.6, size: 2.6, grav: 90
      });
      particles.ring(P.x, P.y, 6, 70, '#ff8ab5', 0.5, 4);
      api.sfx.shake();
      api.sfx.boom(false);
      updateHud();
      if (G.hearts <= 0) gameOver();
    }

    /* ---------------- 자동 사격 ---------------- */
    function nearestTarget() {
      var best = null, bd = 1e9;
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.dead) continue;
        var d = (e.x - P.x) * (e.x - P.x) + (e.y - P.y) * (e.y - P.y);
        if (d < bd) { bd = d; best = e; }
      }
      if (boss) {
        var db = (boss.x - P.x) * (boss.x - P.x) + (boss.y - P.y) * (boss.y - P.y);
        if (db < bd * 2.2) best = boss;
      }
      return best;
    }

    function shotAt(ang) {
      var sp = 720;
      shots.push({
        x: P.x + Math.cos(ang) * 14, y: P.y + Math.sin(ang) * 14,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        r: 4.5, dmg: 3, life: 0
      });
    }

    function stepFire(dt) {
      G.fireT -= dt;
      if (G.fireT > 0) return;
      var od = G.t < G.odUntil;
      G.fireT = od ? 0.075 : Math.max(0.105, 0.155 - (G.lv - 1) * 0.005);
      var tg = nearestTarget();
      var ang = -Math.PI / 2;
      if (tg) ang = Math.atan2(tg.y - P.y, tg.x - P.x);
      shotAt(ang);
      if (od) { shotAt(ang - 0.17); shotAt(ang + 0.17); }
      api.sfx.laser();
    }

    /* ---------------- 적 ---------------- */
    function addEnemy(kind, x, y, o) {
      o = o || {};
      var cfg = KIND[kind];
      if (!cfg) return null;
      var hpm = 1 + Math.max(0, G.wave - 1) * 0.16;
      var e = {
        kind: kind, x: x, y: y, r: cfg.r,
        hp: Math.max(1, Math.round(cfg.hp * hpm)),
        baseX: x, homeY: (o.homeY == null ? (kind === 'spiral' ? 120 : (kind === 'spinner' ? 140 : (kind === 'sniper' ? 118 : (kind === 'tank' ? 190 : 0)))) : o.homeY),
        t: 0, ft: (o.ft == null ? cfg.ft : o.ft), spin: o.spin == null ? Math.random() * 6 : o.spin,
        ang: 0, dead: false, hitAt: -9, score: cfg.score
      };
      e.maxHp = e.hp;
      enemies.push(e);
      return e;
    }

    function fireBullet(x, y, ang, sp, o) {
      o = o || {};
      if (ebullets.length > 320) ebullets.shift();
      ebullets.push({
        x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        r: o.r || 6, col: o.col || '#ff8ab5', grazed: false, life: 0, ttl: 9, kind: o.kind || 'orb'
      });
    }

    function fireAimed(e, n, spread, sp) {
      var base = Math.atan2(P.y - e.y, P.x - e.x);
      if (n <= 1) { fireBullet(e.x, e.y, base, sp); return; }
      for (var i = 0; i < n; i++) {
        var a = base + (i - (n - 1) / 2) * spread;
        fireBullet(e.x, e.y, a, sp, { col: i === Math.floor(n / 2) ? '#ff8ab5' : '#ffc2d6' });
      }
    }

    function ringFire(e, n, sp, col) {
      for (var i = 0; i < n; i++) {
        fireBullet(e.x, e.y, (i / n) * TAU + (e.t || 0) * 0.35, sp, { col: col || '#ff8ab5', r: 6 });
      }
    }

    function addBeam(src, warn) {
      var a = Math.atan2(P.y - src.y, P.x - src.x);
      beams.push({ x: src.x, y: src.y, ang: a, t: 0, warn: warn || 0.85, fire: 0.18, hit: false });
      api.sfx.danger();
    }

    function stepEnemy(e, dt) {
      e.t += dt;
      var sp = 1 + Math.min(0.7, (G.wave - 1) * 0.04);
      if (e.kind === 'grunt') {
        e.y += 68 * sp * dt;
        e.x = e.baseX + Math.sin(e.t * 1.7 + e.spin) * 34;
        if (e.y > 26) {
          e.ft -= dt;
          if (e.ft <= 0) { fireAimed(e, 1, 0, 148 + G.wave * 4); e.ft = 1.55 + Math.random() * 0.7; }
        }
      } else if (e.kind === 'chaser') {
        var a = Math.atan2(P.y - e.y, P.x - e.x);
        var hs = 86 * sp;
        e.x += Math.cos(a) * hs * dt;
        e.y += Math.sin(a) * hs * dt;
        e.ang = a;
      } else if (e.kind === 'spiral') {
        if (e.y < e.homeY) e.y += 94 * dt;
        else e.x = e.baseX + Math.sin(e.t * 0.75 + e.spin) * 74;
        if (e.y > 50) {
          e.ft -= dt;
          if (e.ft <= 0) {
            e.ft = 0.12;
            e.ang += 0.5;
            for (var k = 0; k < 2; k++) {
              fireBullet(e.x, e.y, e.ang + k * Math.PI, 112 + G.wave * 3, { r: 5.5, col: '#c084fc' });
            }
          }
        }
      } else if (e.kind === 'sniper') {
        if (e.y < e.homeY) e.y += 82 * dt;
        else {
          e.x = e.baseX + Math.sin(e.t * 0.6) * 26;
          e.ft -= dt;
          if (e.ft <= 0) { addBeam(e); e.ft = Math.max(1.9, 3.3 - G.wave * 0.07); }
        }
      } else if (e.kind === 'spinner') {
        if (e.y < e.homeY) e.y += 76 * dt;
        else {
          e.y = e.homeY + Math.sin(e.t * 1.1) * 12;
          e.ft -= dt;
          if (e.ft <= 0) {
            ringFire(e, 12 + Math.min(8, Math.floor(G.wave / 2)), 104 + G.wave * 3, '#ff7ad9');
            e.ft = Math.max(1.4, 2.3 - G.wave * 0.05);
          }
        }
      } else if (e.kind === 'tank') {
        if (e.y < e.homeY) e.y += 46 * dt;
        else {
          e.x = e.baseX + Math.sin(e.t * 0.55) * 44;
          e.ft -= dt;
          if (e.ft <= 0) { fireAimed(e, 3, 0.3, 150 + G.wave * 3); e.ft = 2.0; }
        }
      }
      if (e.y > VH + 80 || e.x < -160 || e.x > VW + 160) e.dead = true;
    }

    function stepEnemies(dt) {
      for (var i = 0; i < enemies.length; i++) stepEnemy(enemies[i], dt);
    }

    function addGem(x, y, v) {
      if (gems.length > 90) gems.shift();
      gems.push({ x: x, y: y, vx: U.rand(-46, 46), vy: U.rand(-56, 10), v: v || 1, t: U.rand(0, 6) });
    }

    function killEnemy(e) {
      if (e.dead) return;
      e.dead = true;
      G.kills += 1;
      G.score += Math.round(e.score * G.mult);
      var cfg = KIND[e.kind];
      var gn = e.kind === 'tank' ? 4 : (e.kind === 'spinner' ? 3 : 1);
      for (var i = 0; i < gn; i++) addGem(e.x + U.rand(-14, 14), e.y + U.rand(-12, 12), 1);
      particles.burst(e.x, e.y, 14, {
        colors: [cfg.col, '#ffffff', '#ffd166'], speedMin: 60, speedMax: 280,
        ttl: 0.55, size: 2.8, grav: 100
      });
      particles.ring(e.x, e.y, 4, e.r * 2.6, cfg.col, 0.34, 2.2);
      shaker.add(3.6, 0.14);
      api.sfx.boom(e.kind === 'tank');
      if (Math.random() < 0.075) {
        addPower(e.x, e.y, U.pick(['shield', 'overdrive', 'magnet']));
      }
    }

    /* ---------------- 보스 ---------------- */
    function spawnBoss(n) {
      var tier = Math.max(1, Math.floor(n / 3));
      var name = BOSS_NAMES[(tier - 1) % BOSS_NAMES.length];
      boss = {
        x: VW / 2, y: -110, r: 54, hp: 210 + (tier - 1) * 150, maxHp: 0,
        t: 0, tier: tier, phase: 1, fireT: 1.1, aimT: 1.9, beamT: 4.2,
        spiralAng: 0, spiralT: 0, minionT: 5, hitAt: -9, name: name
      };
      boss.maxHp = boss.hp;
      elBossName.textContent = '👑 ' + name;
      updateHud();
      api.sfx.alarm();
      banner('👑 BOSS');
    }

    function stepBoss(dt) {
      if (!boss) return;
      var b = boss;
      b.t += dt;
      if (b.y < 168) { b.y += 175 * dt; return; }
      b.x = VW / 2 + Math.sin(b.t * 0.62) * (VW * 0.26);
      b.y = 168 + Math.sin(b.t * 1.1) * 12;

      var ratio = b.hp / b.maxHp;
      var ph = ratio < 0.32 ? 3 : (ratio < 0.66 ? 2 : 1);
      if (ph !== b.phase) {
        b.phase = ph;
        particles.ring(b.x, b.y, 20, 220, '#ff56d1', 0.8, 7);
        particles.burst(b.x, b.y, 26, { colors: ['#ff56d1', '#ffffff', '#ffd166'], speedMin: 90, speedMax: 330, ttl: 0.7, size: 3, grav: 0 });
        shaker.add(12, 0.4);
        api.sfx.alarm();
        float(b.x, b.y - 70, 'PHASE ' + ph, '#ffb3e6', 14, 1.1);
      }

      b.fireT -= dt; b.aimT -= dt; b.beamT -= dt;
      if (b.fireT <= 0) {
        ringFire(b, 14 + b.phase * 2, 106 + b.phase * 12, '#ff8ab5');
        b.fireT = Math.max(1.2, 2.4 - b.phase * 0.3);
      }
      if (b.aimT <= 0) {
        fireAimed(b, 3 + b.phase, 0.24, 176 + b.phase * 18);
        b.aimT = Math.max(1.1, 2.0 - b.phase * 0.25);
      }
      if (b.phase >= 2) {
        b.spiralT -= dt;
        if (b.spiralT <= 0) {
          b.spiralT = 0.09;
          b.spiralAng += 0.34;
          for (var k = 0; k < 2; k++) {
            fireBullet(b.x, b.y, b.spiralAng + k * Math.PI, 132, { r: 5.5, col: '#c084fc' });
          }
        }
      }
      if (b.phase >= 2 && b.beamT <= 0) {
        addBeam(b, 0.75);
        b.beamT = Math.max(2.4, 4.4 - b.phase * 0.7);
      }
      if (b.phase === 3) {
        b.minionT -= dt;
        if (b.minionT <= 0) {
          b.minionT = 4.6;
          addEnemy('chaser', VW * 0.12, 60);
          addEnemy('chaser', VW * 0.88, 60);
        }
      }
    }

    function damageBoss(d) {
      if (!boss) return;
      boss.hp -= d;
      boss.hitAt = G.t;
      if (boss.hp <= 0) killBoss();
    }

    function killBoss() {
      var b = boss;
      boss = null;
      var bonus = Math.round((1200 + b.tier * 600) * G.mult);
      G.score += bonus;
      api.addCoins(8 + b.tier * 2, '👑 ' + b.name + ' 처치');
      // 화면 전체 탄막 소멸 → 스파크
      for (var i = 0; i < ebullets.length; i += 3) {
        particles.burst(ebullets[i].x, ebullets[i].y, 1, {
          colors: ['#9df3ff', '#ffffff'], speedMin: 20, speedMax: 140, ttl: 0.4, size: 2, grav: 0
        });
      }
      ebullets.length = 0;
      beams.length = 0;
      for (var j = 0; j < 8; j++) {
        particles.burst(b.x + U.rand(-74, 74), b.y + U.rand(-60, 60), 12, {
          colors: ['#ff56d1', '#ffd166', '#ffffff', '#9df3ff'],
          speedMin: 80, speedMax: 380, ttl: 1.0, size: 3.6, grav: 60
        });
      }
      particles.ring(b.x, b.y, 16, 300, '#ffd9f6', 0.95, 9);
      particles.ring(b.x, b.y, 8, 190, '#9df3ff', 0.75, 5);
      shaker.add(18, 0.6);
      api.sfx.boom(true);
      flash();
      for (var k = 0; k < 12; k++) addGem(b.x + U.rand(-60, 60), b.y + U.rand(-40, 40), 2);
      addPower(b.x - 26, b.y + 24, U.pick(['shield', 'overdrive', 'magnet']));
      addPower(b.x + 26, b.y + 24, U.pick(['shield', 'overdrive', 'magnet']));
      float(b.x, b.y, '👑 +' + U.num(bonus), '#ffd166', 20, 1.5);
      banner('👑 보스 처치!');
      G.gapT = 2.2;
      updateHud();
    }

    /* ---------------- 웨이브 ---------------- */
    function waveScript(n) {
      var q = [];
      var push = function (t, fn) { q.push({ t: t, fn: fn }); };
      var pat = (n - 1) % 6;

      if (pat === 0) {
        push(0.35, function () {
          for (var i = 0; i < 5; i++) addEnemy('grunt', 72 + i * 84, -40 - Math.abs(i - 2) * 34, { spin: i * 0.7 });
        });
        if (n >= 4) push(2.9, function () { addEnemy('sniper', VW * 0.22, -40); });
        if (n >= 7) push(4.6, function () { addEnemy('sniper', VW * 0.78, -70); });
      } else if (pat === 1) {
        push(0.3, function () { addEnemy('spiral', VW * 0.26, -40, { homeY: 112 }); });
        push(1.1, function () { addEnemy('spiral', VW * 0.74, -74, { homeY: 150, spin: 2.4 }); });
        if (n >= 5) push(3.4, function () {
          for (var i = 0; i < 4; i++) addEnemy('grunt', 92 + i * 100, -40 - i * 22, { spin: i * 1.2 });
        });
      } else if (pat === 2) {
        push(0.3, function () { addEnemy('spinner', VW * 0.5, -62, { homeY: 132 }); });
        if (n >= 3) {
          push(1.7, function () { addEnemy('chaser', VW * 0.08, 40); });
          push(2.0, function () { addEnemy('chaser', VW * 0.92, 60); });
        }
        if (n >= 8) push(4.8, function () { addEnemy('spinner', VW * 0.28, -60, { homeY: 96 }); });
      } else if (pat === 3) {
        push(0.3, function () {
          for (var i = 0; i < 3; i++) addEnemy('chaser', 84 + i * 148, -30 - i * 40);
        });
        push(2.5, function () {
          for (var i = 0; i < 3; i++) addEnemy('chaser', 130 + i * 112, -30);
        });
        if (n >= 6) push(4.9, function () { addEnemy('tank', VW * 0.5, -66); });
      } else if (pat === 4) {
        push(0.4, function () {
          addEnemy('tank', VW * 0.28, -70);
          addEnemy('tank', VW * 0.72, -112);
        });
        push(2.3, function () {
          for (var i = 0; i < 4; i++) addEnemy('grunt', 78 + i * 108, -40, { spin: i * 1.4 });
        });
      } else {
        push(0.3, function () { addEnemy('sniper', VW * 0.2, -40); });
        push(0.7, function () { addEnemy('sniper', VW * 0.8, -72); });
        push(2.9, function () { addEnemy('spinner', VW * 0.5, -62, { homeY: 124 }); });
        if (n >= 9) push(5.2, function () { addEnemy('tank', VW * 0.5, -80); });
      }

      var extra = Math.min(3, Math.floor((n - 1) / 3));
      for (var k = 0; k < extra; k++) {
        (function (k) {
          push(5.6 + k * 3.1, function () {
            if (k % 3 === 0) {
              for (var i = 0; i < 3; i++) addEnemy('grunt', 104 + i * 136, -40, { spin: i * 2.1 });
            } else if (k % 3 === 1) {
              addEnemy('chaser', VW * 0.12, 20);
              addEnemy('chaser', VW * 0.88, 20);
            } else {
              addEnemy('spiral', VW * 0.5, -54, { homeY: 128 });
            }
          });
        })(k);
      }
      return q;
    }

    function startWave(n) {
      G.wave = n;
      G.gapT = 1.2;
      if (n % 3 === 0) {
        G.waveQueue = [];
        spawnBoss(n);
        updateHud();
        return;
      }
      G.waveQueue = waveScript(n);
      banner('WAVE ' + n);
      updateHud();
    }

    function stepWaves(dt) {
      var q = G.waveQueue;
      for (var i = q.length - 1; i >= 0; i--) {
        q[i].t -= dt;
        if (q[i].t <= 0) {
          var f = q[i].fn;
          q.splice(i, 1);
          f();
        }
      }
      if (boss) return;
      if (!q.length && !enemies.length) {
        G.gapT -= dt;
        if (G.gapT <= 0) startWave(G.wave + 1);
      } else {
        G.gapT = 1.2;
      }
    }

    /* ---------------- 탄 / 젬 / 파워업 ---------------- */
    function stepShots(dt) {
      for (var i = shots.length - 1; i >= 0; i--) {
        var s = shots[i];
        s.life += dt;
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.life > 1.3 || s.y < -30 || s.y > VH + 30 || s.x < -30 || s.x > VW + 30) shots.splice(i, 1);
      }
    }

    function stepEBullets(dt) {
      for (var i = ebullets.length - 1; i >= 0; i--) {
        var b = ebullets[i];
        b.life += dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.life > b.ttl || b.y > VH + 40 || b.y < -60 || b.x < -60 || b.x > VW + 60) ebullets.splice(i, 1);
      }
    }

    function stepBeams(dt) {
      for (var i = beams.length - 1; i >= 0; i--) {
        var b = beams[i];
        b.t += dt;
        if (b.t > b.warn && b.t < b.warn + b.fire && !b.hit) {
          var ex = b.x + Math.cos(b.ang) * 1400, ey = b.y + Math.sin(b.ang) * 1400;
          if (pointSegDist(P.x, P.y, b.x, b.y, ex, ey) < P.r * 0.85 + 6) {
            b.hit = true;
            hurt();
          }
        }
        if (b.t > b.warn + b.fire + 0.12) beams.splice(i, 1);
      }
    }

    function pointSegDist(px, py, x1, y1, x2, y2) {
      var dx = x2 - x1, dy = y2 - y1;
      var l2 = dx * dx + dy * dy;
      if (!l2) return Math.sqrt((px - x1) * (px - x1) + (py - y1) * (py - y1));
      var t = ((px - x1) * dx + (py - y1) * dy) / l2;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      var cx = x1 + dx * t, cy = y1 + dy * t;
      return Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy));
    }

    function stepGems(dt) {
      var pull = G.t < G.magnetUntil ? 1 : 0;
      for (var i = gems.length - 1; i >= 0; i--) {
        var g = gems[i];
        g.t += dt;
        var dx = P.x - g.x, dy = P.y - g.y;
        var d2 = dx * dx + dy * dy;
        var d = Math.sqrt(d2) || 1;
        if (pull || d < 78) {
          var acc = pull ? 900 : 620;
          g.vx += (dx / d) * acc * dt;
          g.vy += (dy / d) * acc * dt;
          g.vx *= 0.94; g.vy *= 0.94;
        } else {
          g.vy += 60 * dt;
          g.vx *= Math.pow(0.96, dt * 60);
        }
        g.x += g.vx * dt; g.y += g.vy * dt;
        if (d < P.r + 12) {
          addExp(g.v);
          G.score += Math.round(5 * G.mult);
          api.sfx.tick();
          particles.burst(g.x, g.y, 3, { colors: ['#3ee7ff', '#ffffff'], speedMin: 30, speedMax: 130, ttl: 0.3, size: 1.8, grav: 0 });
          gems.splice(i, 1);
          continue;
        }
        if (g.y > VH + 40) gems.splice(i, 1);
      }
    }

    function addPower(x, y, kind) {
      powers.push({ x: x, y: y, kind: kind, vy: 62, t: 0 });
    }

    function stepPowers(dt) {
      for (var i = powers.length - 1; i >= 0; i--) {
        var p = powers[i];
        p.t += dt;
        p.y += p.vy * dt;
        p.x += Math.sin(p.t * 2.4) * 16 * dt;
        if (p.y > VH + 30) { powers.splice(i, 1); continue; }
        var dx = p.x - P.x, dy = p.y - P.y;
        if (dx * dx + dy * dy < (P.r + 20) * (P.r + 20)) {
          applyPower(p.kind);
          powers.splice(i, 1);
        }
      }
    }

    function applyPower(kind) {
      var cfg = POW[kind] || POW.shield;
      if (kind === 'shield') {
        G.shield = Math.min(2, G.shield + 1);
      } else if (kind === 'overdrive') {
        G.odUntil = G.t + 6;
      } else {
        G.magnetUntil = G.t + 8;
      }
      particles.ring(P.x, P.y, 8, 76, cfg.col, 0.5, 3.5);
      particles.burst(P.x, P.y, 10, { colors: [cfg.col, '#ffffff'], speedMin: 60, speedMax: 220, ttl: 0.45, size: 2.2, grav: 0 });
      float(P.x, P.y - 28, cfg.ico + ' ' + cfg.label, cfg.col, 12, 1.0);
      api.sfx.power();
      updateHud();
    }

    function addExp(n) {
      G.exp += n;
      while (G.exp >= G.need) {
        G.exp -= G.need;
        G.lv += 1;
        G.need = Math.round(10 + G.lv * 7);
        G.score += Math.round(90 * G.lv * G.mult);
        particles.ring(P.x, P.y, 10, 120, '#ffd166', 0.62, 4);
        float(P.x, P.y - 34, 'LEVEL ' + G.lv, '#ffd166', 16, 1.1);
        api.sfx.power();
      }
    }

    var grazeFloat = null, grazeFloatN = 0;

    function doGraze(b) {
      G.graze += 1;
      G.combo += 1;
      G.lastGraze = G.t;
      G.score += 15;
      var a = Math.atan2(b.y - P.y, b.x - P.x);
      var gx = P.x + Math.cos(a) * (P.r + 3), gy = P.y + Math.sin(a) * (P.r + 3);
      particles.burst(gx, gy, 4, {
        colors: ['#ffffff', '#9df3ff', '#ffd166'], speedMin: 50, speedMax: 170,
        ttl: 0.32, size: 2, grav: 0, shape: 'spark'
      });
      if (grazeFloat && floats.indexOf(grazeFloat) >= 0 && grazeFloat.t < 0.34) {
        grazeFloatN += 1;
        grazeFloat.txt = '+15 GRAZE! ×' + grazeFloatN;
        grazeFloat.x = gx; grazeFloat.y = gy - 10;
        grazeFloat.t = Math.min(grazeFloat.t, 0.06);
        grazeFloat.ttl = 0.62;
      } else {
        grazeFloatN = 1;
        grazeFloat = { x: gx, y: gy - 10, txt: '+15 GRAZE!', col: '#9df3ff', size: 11, ttl: 0.62, t: 0 };
        floats.push(grazeFloat);
        if (floats.length > 26) floats.shift();
      }
      api.sfx.graze();
    }

    /* ---------------- 충돌 ---------------- */
    function collide() {
      var i, j;
      for (i = shots.length - 1; i >= 0; i--) {
        var s = shots[i];
        var used = false;
        for (j = 0; j < enemies.length; j++) {
          var e = enemies[j];
          if (e.dead) continue;
          var rr = s.r + e.r * 0.95;
          if ((s.x - e.x) * (s.x - e.x) + (s.y - e.y) * (s.y - e.y) < rr * rr) {
            e.hp -= s.dmg;
            e.hitAt = G.t;
            particles.burst(s.x, s.y, 3, { colors: ['#9df3ff', '#ffffff'], speedMin: 30, speedMax: 140, ttl: 0.22, size: 1.8, grav: 0 });
            if (e.hp <= 0) killEnemy(e);
            used = true;
            break;
          }
        }
        if (used) { shots.splice(i, 1); continue; }
        if (boss) {
          var rb = s.r + boss.r * 0.82;
          if ((s.x - boss.x) * (s.x - boss.x) + (s.y - boss.y) * (s.y - boss.y) < rb * rb) {
            damageBoss(s.dmg);
            if (boss) boss.hitAt = G.t;
            particles.burst(s.x, s.y, 3, { colors: ['#ffb3e6', '#ffffff'], speedMin: 30, speedMax: 150, ttl: 0.24, size: 1.8, grav: 0 });
            shots.splice(i, 1);
          }
        }
      }

      // 적 본체 접촉
      for (j = enemies.length - 1; j >= 0; j--) {
        var en = enemies[j];
        if (en.dead) continue;
        var cr = P.r + en.r * 0.82;
        if ((P.x - en.x) * (P.x - en.x) + (P.y - en.y) * (P.y - en.y) < cr * cr) {
          hurt();
          en.hp -= 7;
          en.hitAt = G.t;
          if (en.hp <= 0) killEnemy(en);
        }
      }

      // 적탄 → 피격 / 스침
      var hitR = P.r * 0.72;
      var grazeR = P.r + 17;
      for (i = ebullets.length - 1; i >= 0; i--) {
        var b = ebullets[i];
        var dx = b.x - P.x, dy = b.y - P.y;
        var d2 = dx * dx + dy * dy;
        var hr = hitR + b.r * 0.82;
        if (d2 < hr * hr) {
          ebullets.splice(i, 1);
          hurt();
          continue;
        }
        var gr = grazeR + b.r;
        if (!b.grazed && d2 < gr * gr) {
          b.grazed = true;
          doGraze(b);
        }
      }
    }

    /* ---------------- 프레임 ---------------- */
    function update(dt) {
      stepPlayer(dt);
      stepFire(dt);
      stepWaves(dt);
      stepEnemies(dt);
      stepBoss(dt);
      stepShots(dt);
      stepEBullets(dt);
      stepBeams(dt);
      stepGems(dt);
      stepPowers(dt);
      collide();

      for (var i = enemies.length - 1; i >= 0; i--) if (enemies[i].dead) enemies.splice(i, 1);
      for (i = ghosts.length - 1; i >= 0; i--) {
        ghosts[i].t += dt;
        if (ghosts[i].t >= ghosts[i].ttl) ghosts.splice(i, 1);
      }
      for (i = floats.length - 1; i >= 0; i--) {
        floats[i].t += dt;
        if (floats[i].t >= floats[i].ttl) floats.splice(i, 1);
      }

      if (G.t - G.lastGraze > 3.6 && G.combo > 0) G.combo = Math.max(0, G.combo - dt * 9);
      G.mult = 1 + Math.min(2.5, G.combo * 0.035);
      if (G.hitTint > 0) G.hitTint = Math.max(0, G.hitTint - dt);

      particles.update(dt);
      shaker.update(dt);

      G.hudT -= dt;
      if (G.hudT <= 0) { G.hudT = 0.09; updateHud(); }
    }

    /* ---------------- 그리기 ---------------- */
    function glowArc(x, y, r, col, a) {
      ctx.globalAlpha = a;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }

    function drawGrid() {
      ctx.save();
      ctx.globalAlpha = 0.055;
      ctx.strokeStyle = '#3ee7ff';
      ctx.lineWidth = 1;
      var off = (G.t * 32) % 64;
      ctx.beginPath();
      for (var y = -64 + off; y < VH + 64; y += 64) { ctx.moveTo(0, y); ctx.lineTo(VW, y); }
      for (var x = 0; x < VW; x += 64) { ctx.moveTo(x, 0); ctx.lineTo(x, VH); }
      ctx.stroke();
      ctx.restore();
    }

    function drawStars() {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var y = (s.y + G.t * s.sp) % (VH + 30) - 15;
        ctx.globalAlpha = s.a;
        ctx.fillStyle = i % 7 === 0 ? '#ff9fe0' : '#9df3ff';
        ctx.fillRect(s.x, y, s.sz, s.sz * 2.6);
      }
      ctx.restore();
    }

    function drawGems() {
      if (!gems.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < gems.length; i++) {
        var g = gems[i];
        var wob = Math.sin(g.t * 5) * 2;
        softGlow(g.x, g.y, 17, '#3ee7ff', 0.5);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#9df3ff';
        ctx.beginPath();
        ctx.moveTo(g.x, g.y - 7 + wob * 0.2);
        ctx.lineTo(g.x + 5, g.y);
        ctx.lineTo(g.x, g.y + 7);
        ctx.lineTo(g.x - 5, g.y);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(g.x, g.y - 1, 1.6, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawPowers() {
      for (var i = 0; i < powers.length; i++) {
        var p = powers[i];
        var cfg = POW[p.kind] || POW.shield;
        var pulse = 1 + Math.sin(p.t * 6) * 0.08;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(pulse, pulse);
        ctx.globalCompositeOperation = 'lighter';
        softGlow(0, 0, 30, cfg.col, 0.5);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(8,14,28,.92)';
        ctx.strokeStyle = cfg.col;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = cfg.col;
        ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.arc(0, 0, 18 + Math.sin(p.t * 4) * 3, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.font = '15px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cfg.ico, 0, 1);
        ctx.restore();
      }
    }

    function drawEBullets() {
      if (!ebullets.length) return;
      var dense = ebullets.length > 150;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < ebullets.length; i++) {
        var b = ebullets[i];
        if (!dense) softGlow(b.x, b.y, b.r * 2.2, b.col, 0.5);
        else { ctx.globalAlpha = 0.22; ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.7, 0, TAU); ctx.fill(); }
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = b.col;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.95, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.4, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawBeams() {
      for (var i = 0; i < beams.length; i++) {
        var b = beams[i];
        var ex = b.x + Math.cos(b.ang) * 1400, ey = b.y + Math.sin(b.ang) * 1400;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (b.t < b.warn) {
          var k = b.t / b.warn;
          ctx.globalAlpha = 0.28 + 0.45 * (0.5 + 0.5 * Math.sin(b.t * 34));
          ctx.strokeStyle = '#ff2e63';
          ctx.lineWidth = 2 + k * 1.6;
          ctx.setLineDash([9, 7]);
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 0.16;
          ctx.lineWidth = 10;
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(ex, ey); ctx.stroke();
        } else {
          var f = (b.t - b.warn) / b.fire;
          var a = Math.max(0, 1 - Math.max(0, f - 0.75) * 4);
          ctx.globalAlpha = 0.55 * a;
          ctx.strokeStyle = '#ff2e63';
          ctx.lineWidth = 16;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.globalAlpha = 0.95 * a;
          ctx.strokeStyle = '#fff0f5';
          ctx.lineWidth = 3.4;
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(ex, ey); ctx.stroke();
        }
        ctx.restore();
      }
    }

    function enemyShape(e) {
      var cfg = KIND[e.kind];
      var r = e.r;
      ctx.beginPath();
      if (e.kind === 'grunt') {
        ctx.moveTo(0, r);
        ctx.lineTo(r * 0.92, -r * 0.78);
        ctx.lineTo(0, -r * 0.22);
        ctx.lineTo(-r * 0.92, -r * 0.78);
        ctx.closePath();
      } else if (e.kind === 'chaser') {
        ctx.moveTo(r, 0);
        ctx.lineTo(-r * 0.7, r * 0.8);
        ctx.lineTo(-r * 0.25, 0);
        ctx.lineTo(-r * 0.7, -r * 0.8);
        ctx.closePath();
      } else if (e.kind === 'spiral') {
        for (var i = 0; i < 3; i++) {
          var a = (i / 3) * TAU;
          var x = Math.cos(a) * r, y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
      } else if (e.kind === 'sniper') {
        ctx.moveTo(0, r);
        ctx.lineTo(r * 0.55, r * 0.1);
        ctx.lineTo(r * 0.5, -r * 0.55);
        ctx.lineTo(0, -r);
        ctx.lineTo(-r * 0.5, -r * 0.55);
        ctx.lineTo(-r * 0.55, r * 0.1);
        ctx.closePath();
      } else if (e.kind === 'spinner') {
        for (var j = 0; j < 6; j++) {
          var aa = (j / 6) * TAU - Math.PI / 2;
          var xx = Math.cos(aa) * r, yy = Math.sin(aa) * r;
          if (j === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.closePath();
      } else {
        var q = r * 0.42;
        ctx.moveTo(-r + q, -r);
        ctx.lineTo(r - q, -r);
        ctx.quadraticCurveTo(r, -r, r, -r + q);
        ctx.lineTo(r, r - q);
        ctx.quadraticCurveTo(r, r, r - q, r);
        ctx.lineTo(-r + q, r);
        ctx.quadraticCurveTo(-r, r, -r, r - q);
        ctx.lineTo(-r, -r + q);
        ctx.quadraticCurveTo(-r, -r, -r + q, -r);
        ctx.closePath();
      }
    }

    function drawEnemies() {
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        var cfg = KIND[e.kind];
        var flash = (G.t - e.hitAt) < 0.1;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.globalCompositeOperation = 'lighter';
        softGlow(0, 0, e.r * 2.4, cfg.col, 0.5);
        ctx.globalCompositeOperation = 'source-over';
        if (e.kind === 'chaser') ctx.rotate(e.ang);
        else if (e.kind === 'spiral') ctx.rotate(e.t * 2.2);
        else if (e.kind === 'spinner') ctx.rotate(e.t * 0.9);

        enemyShape(e);
        ctx.fillStyle = flash ? 'rgba(255,255,255,.92)' : 'rgba(10,16,32,.9)';
        ctx.fill();
        ctx.strokeStyle = flash ? '#ffffff' : cfg.col;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 내부 코어
        ctx.globalCompositeOperation = 'lighter';
        var core = e.kind === 'sniper' ? (0.5 + 0.5 * Math.sin(e.t * 6)) : 1;
        glowArc(0, 0, Math.max(2.4, e.r * 0.22), flash ? '#ffffff' : cfg.col, 0.9 * core);
        if (e.kind === 'tank') {
          glowArc(-e.r * 0.62, 0, e.r * 0.2, cfg.col, 0.7);
          glowArc(e.r * 0.62, 0, e.r * 0.2, cfg.col, 0.7);
        }
        ctx.restore();

        // 체력 게이지 (맞은 적만)
        if (e.hp < e.maxHp && e.maxHp > 3) {
          var w = e.r * 1.7;
          var k = Math.max(0, e.hp / e.maxHp);
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = 'rgba(0,0,0,.5)';
          ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w, 3);
          ctx.fillStyle = cfg.col;
          ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w * k, 3);
          ctx.restore();
        }
      }
    }

    function drawBoss() {
      if (!boss) return;
      var b = boss;
      var flash = (G.t - b.hitAt) < 0.1;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.globalCompositeOperation = 'lighter';
      softGlow(0, 0, b.r * 2.9, '#ff56d1', 0.5);
      // 회전 링
      ctx.save();
      ctx.rotate(b.t * 0.7);
      ctx.strokeStyle = '#ff56d1';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      for (var i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 1.42, (i / 6) * TAU + 0.15, (i / 6) * TAU + 0.62);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // 본체 육각형
      ctx.beginPath();
      for (var j = 0; j < 6; j++) {
        var a = (j / 6) * TAU - Math.PI / 2;
        var x = Math.cos(a) * b.r, y = Math.sin(a) * b.r;
        if (j === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = flash ? 'rgba(255,255,255,.94)' : 'rgba(20,10,32,.92)';
      ctx.fill();
      ctx.strokeStyle = flash ? '#ffffff' : '#ff56d1';
      ctx.lineWidth = 3;
      ctx.stroke();
      // 왕관
      ctx.beginPath();
      ctx.moveTo(-b.r * 0.5, -b.r * 0.86);
      ctx.lineTo(-b.r * 0.32, -b.r * 1.22);
      ctx.lineTo(-b.r * 0.1, -b.r * 0.92);
      ctx.lineTo(0, -b.r * 1.3);
      ctx.lineTo(b.r * 0.1, -b.r * 0.92);
      ctx.lineTo(b.r * 0.32, -b.r * 1.22);
      ctx.lineTo(b.r * 0.5, -b.r * 0.86);
      ctx.closePath();
      ctx.fillStyle = flash ? '#ffffff' : '#ffd166';
      ctx.fill();
      // 코어
      ctx.globalCompositeOperation = 'lighter';
      var cp = 0.7 + 0.3 * Math.sin(b.t * 5);
      glowArc(0, 0, b.r * 0.46 * cp, '#ffb3e6', 0.6);
      glowArc(0, 0, b.r * 0.2 * cp, '#ffffff', 0.95);
      ctx.restore();
    }

    function drawShots() {
      if (!shots.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (var i = 0; i < shots.length; i++) {
        var s = shots[i];
        var tx = s.x - s.vx * 0.022, ty = s.y - s.vy * 0.022;
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = '#3ee7ff';
        ctx.lineWidth = s.r * 2.6;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#eafcff';
        ctx.lineWidth = s.r * 0.95;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
      }
      ctx.restore();
    }

    function drawPlayer() {
      var blink = (G.t < G.invUntil) && (Math.floor(G.t * 16) % 2 === 0);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < ghosts.length; i++) {
        var g = ghosts[i];
        var k = 1 - g.t / g.ttl;
        ctx.globalAlpha = k * 0.55;
        ctx.strokeStyle = '#9df3ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(g.x, g.y - 16);
        ctx.lineTo(g.x + 11, g.y + 7);
        ctx.lineTo(g.x, g.y + 3);
        ctx.lineTo(g.x - 11, g.y + 7);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();

      if (blink) return;

      ctx.save();
      ctx.translate(P.x, P.y);

      // 오버드라이브 오라
      if (G.t < G.odUntil) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.35 + 0.2 * Math.sin(G.t * 12);
        ctx.strokeStyle = '#ff9f5a';
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, 20 + Math.sin(G.t * 8) * 2.5, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      // 자석 오라
      if (G.t < G.magnetUntil) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28;
        ctx.strokeStyle = '#ffd166';
        ctx.setLineDash([5, 9]);
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, 30, G.t * 2, G.t * 2 + TAU); ctx.stroke();
        ctx.restore();
      }

      // 엔진 화염
      ctx.globalCompositeOperation = 'lighter';
      var fl = 1 + Math.sin(G.t * 46) * 0.24;
      softGlow(0, 14, 20, '#3ee7ff', 0.55);
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#3ee7ff';
      ctx.beginPath();
      ctx.ellipse(0, 12, 4.2, 9.5 * fl, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#dffaff';
      ctx.beginPath();
      ctx.ellipse(0, 11, 1.9, 5.6 * fl, 0, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';

      // 기체
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(4.6, -3);
      ctx.lineTo(11, 7);
      ctx.lineTo(5, 5);
      ctx.lineTo(0, 9);
      ctx.lineTo(-5, 5);
      ctx.lineTo(-11, 7);
      ctx.lineTo(-4.6, -3);
      ctx.closePath();
      ctx.fillStyle = shipGrad;
      ctx.fill();
      ctx.strokeStyle = '#eafcff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      glowArc(0, -4, 3.4, '#ffffff', 0.95);
      softGlow(0, -4, 13, '#9df3ff', 0.55);

      // 실드
      if (G.shield > 0) {
        ctx.globalAlpha = 0.55 + 0.25 * Math.sin(G.t * 4);
        ctx.strokeStyle = '#9df3ff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.stroke();
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = '#9df3ff';
        ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }

    function drawFloats() {
      if (!floats.length) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < floats.length; i++) {
        var f = floats[i];
        var k = 1 - f.t / f.ttl;
        ctx.globalAlpha = Math.min(1, k * 1.8);
        ctx.fillStyle = f.col;
        ctx.font = '900 ' + f.size + 'px system-ui,-apple-system,"Malgun Gothic",sans-serif';
        ctx.fillText(f.txt, f.x, f.y - f.t * 26);
      }
      ctx.restore();
    }

    function drawScene() {
      var base = dpr * scale;
      ctx.setTransform(base, 0, 0, base, 0, 0);
      ctx.fillStyle = bgGrad || '#05070f';
      ctx.fillRect(0, 0, VW, VH);
      if (nebGrad) { ctx.fillStyle = nebGrad; ctx.fillRect(0, 0, VW, VH); }
      drawGrid();
      drawStars();

      // 피격 비네트(짧게)
      if (G.hitTint > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, G.hitTint / 0.4) * 0.62;
        ctx.fillStyle = hurtGrad;
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }

      var sh = shaker.offset();
      ctx.setTransform(base, 0, 0, base, sh.x * base, sh.y * base);

      drawGems();
      drawPowers();
      drawEBullets();
      drawBeams();
      drawEnemies();
      drawBoss();
      drawShots();
      drawPlayer();
      particles.draw(ctx);
      drawFloats();

      ctx.setTransform(base, 0, 0, base, 0, 0);
    }

    /* ---------------- 루프 ---------------- */
    var raf = 0, alive = true, lastTs = 0;

    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (dt > 0.06) dt = 0.06;
      if (dt < 0) dt = 0;

      if (G.phase === 'run' && !G.paused) {
        G.t += dt;
        update(dt);
      } else {
        G.t += dt * 0.5;
        particles.update(dt);
        shaker.update(dt);
        for (var i = floats.length - 1; i >= 0; i--) {
          floats[i].t += dt;
          if (floats[i].t >= floats[i].ttl) floats.splice(i, 1);
        }
      }
      drawScene();
    }

    /* ---------------- 흐름 ---------------- */
    function resetGame() {
      shots.length = 0; ebullets.length = 0; enemies.length = 0; beams.length = 0;
      gems.length = 0; powers.length = 0; ghosts.length = 0; floats.length = 0;
      particles.clear();
      shaker.t = 0; shaker.mag = 0;
      boss = null;
      G.score = 0; G.wave = 0; G.hearts = G.maxHearts; G.graze = 0; G.combo = 0; G.mult = 1; G.lastGraze = -99;
      G.exp = 0; G.lv = 1; G.need = 10; G.fireT = 0;
      G.invUntil = 0; G.dashUntil = 0; G.dashAt = 0;
      G.shield = 0; G.odUntil = 0; G.magnetUntil = 0;
      G.waveQueue = []; G.gapT = 1.2; G.kills = 0; G.hudT = 0; G.hitTint = 0;
      G.t = 0; G.paused = false;
      P.x = P.tx = VW / 2; P.y = P.ty = VH * 0.78;
      aim.x = 0; aim.y = -1;
      elScore.textContent = '0점';
      elWave.textContent = 'WAVE 1';
      elMult.textContent = '×1.0';
      elLv.textContent = 'LV 1';
      elXp.style.width = '0%';
      elHearts.textContent = '❤️❤️❤️';
      elBossBar.hidden = true;
      elDashCd.style.height = '0%';
      elDash.classList.remove('is-cool');
    }

    function startGame() {
      resetGame();
      G.phase = 'run';
      elReady.hidden = true;
      api.addPlay();
      api.sfx.power();
      startWave(1);
      updateHud();
    }

    function coinReward(s) {
      if (s >= 15000) return 45;
      if (s >= 8000) return 32;
      if (s >= 4000) return 22;
      if (s >= 1800) return 14;
      if (s >= 700) return 8;
      if (s >= 250) return 4;
      return 0;
    }

    function gameOver() {
      if (G.phase === 'over') return;
      G.phase = 'over';
      G.paused = false;
      var reward = coinReward(G.score);
      var isBest = api.setBest(G.score);
      if (reward) api.addCoins(reward, '탄막 닷지 ' + U.num(G.score) + '점');

      shaker.add(18, 0.55);
      particles.burst(P.x, P.y, 30, {
        colors: ['#9df3ff', '#ffffff', '#ff7ad9', '#ffd166'],
        speedMin: 80, speedMax: 360, ttl: 0.95, size: 3.4, grav: 40
      });
      particles.ring(P.x, P.y, 8, 170, '#9df3ff', 0.85, 5);
      flash();
      api.sfx.lose();
      updateHud();

      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '⚡') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '게임 오버') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : '스침 콤보를 쌓으면 점수가 크게 올라가요') + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(G.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>도달 웨이브</small><b>' + G.wave + '</b></div>' +
            '<div class="gm-result-cell"><small>GRAZE</small><b>' + U.num(G.graze) + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            '최고 기록 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="dgAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="dgLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#dgAgain').addEventListener('click', function () {
        ov.remove();
        startGame();
      });
      ov.querySelector('#dgLeave').addEventListener('click', function () {
        api.back();
      });
    }

    /* ---------------- 입력 ---------------- */
    var keys = { left: false, right: false, up: false, down: false };
    var drag = null;

    cv.addEventListener('pointerdown', function (e) {
      if (G.phase !== 'run') return;
      e.preventDefault();
      api.sfx.unlock();
      drag = { id: e.pointerId, px: e.clientX, py: e.clientY, tx: P.tx, ty: P.ty };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    });

    cv.addEventListener('pointermove', function (e) {
      if (G.phase !== 'run') return;
      if (e.pointerType === 'mouse' && !drag) {
        var mv = toV(e);
        var mdx = mv.x - P.tx, mdy = (mv.y - 12) - P.ty;
        var ml = Math.sqrt(mdx * mdx + mdy * mdy);
        if (ml > 3) { aim.x = mdx / ml; aim.y = mdy / ml; }
        P.tx = mv.x; P.ty = mv.y - 12;
        clampP();
        return;
      }
      if (!drag || e.pointerId !== drag.id) return;
      var rect = cv.getBoundingClientRect();
      var dx = (e.clientX - drag.px) / Math.max(1, rect.width) * VW;
      var dy = (e.clientY - drag.py) / Math.max(1, rect.height) * VH;
      P.tx = drag.tx + dx;
      P.ty = drag.ty + dy;
      clampP();
      var l = Math.sqrt(dx * dx + dy * dy);
      if (l > 2) { aim.x = dx / l; aim.y = dy / l; }
    });

    function endDrag(e) {
      if (drag && e && e.pointerId !== drag.id) return;
      drag = null;
    }
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', endDrag);
    cv.addEventListener('pointerleave', function () { if (!('ontouchstart' in window)) drag = null; });

    function onKeyDown(e) {
      var tg = e.target;
      if (tg && /^(input|textarea|select)$/i.test(tg.tagName)) return;
      if (tg && tg.isContentEditable) return;
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.left = true; if (G.phase === 'run') e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.right = true; if (G.phase === 'run') e.preventDefault(); }
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') { keys.up = true; if (G.phase === 'run') e.preventDefault(); }
      else if (k === 'ArrowDown' || k === 's' || k === 'S') { keys.down = true; if (G.phase === 'run') e.preventDefault(); }
      else if (k === ' ' || k === 'Shift' || k === 'ShiftLeft' || k === 'ShiftRight') {
        if (G.phase === 'run') { e.preventDefault(); tryDash(); }
        else if (k === ' ' && G.phase === 'ready') { e.preventDefault(); startGame(); }
      } else if (k === 'Enter' && G.phase === 'ready') {
        e.preventDefault(); startGame();
      }
    }
    function onKeyUp(e) {
      var k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
      else if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = false;
      else if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = false;
    }

    root.querySelector('#dgStart').addEventListener('click', function () {
      api.sfx.unlock();
      startGame();
    });
    elDash.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      api.sfx.unlock();
      tryDash();
    });

    function onVis() {
      if (document.hidden) { G.paused = true; }
      else { G.paused = false; }
    }

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);

    /* ---------------- 시작 ---------------- */
    layout();
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      ro.observe(stageEl);
    }
    updateHud();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
        root.textContent = '';
      },
      pause: function () { G.paused = true; },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, score: G.score, wave: G.wave, hearts: G.hearts,
            graze: G.graze, mult: G.mult, lv: G.lv, exp: G.exp, kills: G.kills,
            shots: shots.length, ebullets: ebullets.length, enemies: enemies.length,
            boss: boss ? { hp: boss.hp, maxHp: boss.maxHp, phase: boss.phase, x: boss.x, y: boss.y, name: boss.name } : null,
            player: { x: P.x, y: P.y }, dashCd: Math.max(0, G.dashAt - G.t),
            shield: G.shield, od: G.odUntil > G.t, magnet: G.magnetUntil > G.t,
            coins: GL.state.coins, best: GL.getBest('dodge'),
            size: { cssW: cssW, cssH: cssH, VW: VW, VH: VH, scale: scale },
            readyVisible: !elReady.hidden,
            overlay: !!frameEl.querySelector('.gm-overlay')
          };
        },
        start: startGame,
        setPlayer: function (x, y) { P.tx = x; P.ty = y; P.x = x; P.y = y; },
        dash: tryDash,
        spawn: function (kind, x, y) { return addEnemy(kind, x, y); },
        bulletAt: function (x, y, vx, vy) {
          ebullets.push && ebullets.push({ x: x, y: y, vx: vx || 0, vy: vy || 0, r: 6, col: '#ff8ab5', grazed: false, life: 0, ttl: 9, kind: 'orb' });
        },
        clearBullets: function () { ebullets.length = 0; },
        killAll: function () { enemies.forEach(function (e) { killEnemy(e); }); },
        bossNow: function () { G.wave = 2; startWave(3); },
        hurtBoss: function (d) { damageBoss(d || 40); },
        forceOver: function () { G.shield = 0; G.hearts = 0; G.invUntil = 0; gameOver(); },
        power: function (k) { applyPower(k); },
        dropPower: function (k, x, y) { addPower(x == null ? VW / 2 : x, y == null ? VH * 0.6 : y, k); },
        grazeNow: function () {
          // 플레이어 바로 옆(스침 범위)에 정지탄 1발
          ebullets.push({ x: P.x + P.r + 12, y: P.y, vx: 0, vy: 0, r: 5, col: '#ff8ab5', grazed: false, life: 0, ttl: 9, kind: 'orb' });
        }
      }
    };
  }

  /* ============================================================
     카드 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a1230');
    g.addColorStop(0.6, '#05080f');
    g.addColorStop(1, '#0a0518');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 격자
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.strokeStyle = '#3ee7ff';
    ctx.lineWidth = 1;
    var step = Math.max(14, w * 0.12);
    var off = (t * 0.02) % step;
    ctx.beginPath();
    for (var y = -step + off; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    for (var x = 0; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    ctx.stroke();
    ctx.restore();

    var cx = w * 0.5, cy = h * 0.26;

    // 보스 실루엣
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#ff56d1';
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(8, w * 0.11), 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // 원형 탄막
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var rings = 3;
    for (var i = 0; i < rings; i++) {
      var k = ((t / 1600 + i / rings) % 1);
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.strokeStyle = i % 2 ? '#ff7ad9' : '#ff8ab5';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, k * Math.max(w, h) * 0.6, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 방사 탄
    for (i = 0; i < 14; i++) {
      var a = (i / 14) * Math.PI * 2 + t / 1400;
      var r = Math.max(w, h) * 0.16 + Math.sin(t / 620 + i * 1.1) * Math.max(3, w * 0.02);
      var bx = cx + Math.cos(a) * r, by = cy + Math.sin(a) * r * 0.85;
      ctx.globalAlpha = 0.32;
      ctx.fillStyle = '#ff8ab5';
      ctx.beginPath(); ctx.arc(bx, by, Math.max(3, w * 0.014), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(bx, by, Math.max(1.2, w * 0.005), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 플레이어
    var px = w * (0.5 + Math.sin(t / 900) * 0.3);
    var py = h * (0.76 + Math.cos(t / 1300) * 0.045);
    var sc = Math.max(0.55, w / 260);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 4; i >= 1; i--) {
      ctx.globalAlpha = 0.07 * i;
      ctx.fillStyle = '#3ee7ff';
      ctx.beginPath();
      ctx.arc(px - Math.sin(t / 900) * i * 0.9, py + i * 0.6, Math.max(3, w * 0.02) * (1 + i * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#9df3ff';
    ctx.beginPath(); ctx.arc(px, py, Math.max(7, w * 0.055), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#eafcff';
    ctx.beginPath();
    ctx.moveTo(px, py - 9 * sc);
    ctx.lineTo(px + 6 * sc, py + 4 * sc);
    ctx.lineTo(px, py + 1.6 * sc);
    ctx.lineTo(px - 6 * sc, py + 4 * sc);
    ctx.closePath();
    ctx.fill();

    // 사격 궤적
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = '#9df3ff';
    ctx.lineWidth = Math.max(1.2, w * 0.007);
    ctx.beginPath();
    ctx.moveTo(px, py - 10 * sc);
    ctx.lineTo(px + Math.sin(t / 500) * 3, py - 10 * sc - h * 0.16);
    ctx.stroke();

    // 스침 스파크
    var sp = (t / 700) % 1;
    ctx.globalAlpha = 1 - sp;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, w * 0.006);
    var sx = px + (8 + sp * 14) * sc, sy = py - (6 + sp * 10) * sc;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 5, sy - 5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 5, sy + 3); ctx.stroke();
    ctx.restore();

    // 비네트
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'dodge',
    title: '네온 탄막 닷지',
    icon: '⚡',
    genre: 'action',
    accent: '#ff56d1',
    isNew: true,
    desc: '슈팅·회피. 자동 사격으로 탄막을 뚫고 스치며 버티는 생존 액션 — 블링크 대시와 3웨이브 보스전.',
    keywords: '탄막 슈팅 슈터 회피 탄막닷지 닷지 dodge 슈팅 회피 graze 스침 보스 생존 서바이벌 슈팅게임',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
