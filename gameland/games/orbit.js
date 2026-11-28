/* ============================================================
   🪐 네온 오비트: 궤도 액션 — GameLand 모듈 (v1.2)
   ------------------------------------------------------------
   • 가상 좌표 480×854 고정, 캔버스만 비율 유지로 맞춤 → 모든 해상도 동일 손맛
   • 탭(또는 Space)으로 궤도 전환: 행성 주위 두 궤도를 돌며 별 수집
   • 별을 놓치면 콤보 초기화 · 소행성 충돌/스침(GRAZE) · 점점 빨라지는 각속도
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var VW = 480, VH = 854;
  var TAU = Math.PI * 2;
  var CX = VW / 2, CY = 392;          // 행성 중심
  var PLANET_R = 54;
  var R_IN = 112, R_OUT = 188;        // 안쪽/바깥 궤도 반경
  var HOP_DUR = 0.16;                 // 궤도 전환 시간
  var STAR_TTL = 7;                   // 별 유지 시간
  var MAX_COMBO_BONUS = 20;           // 콤보 배수 상한 카운트

  var STAR_COLS = ['#ffd166', '#9df3ff', '#ff9de2', '#b8ff9d'];
  var AST_COLS = ['#ff8a5c', '#c9a7ff', '#ff5f8a'];

  /* ============================================================
     게임 본체
     ============================================================ */
  function create(root, api) {
    root.innerHTML =
      '<div class="ob-wrap">' +
        '<div class="ob-stage" id="obStage">' +
          '<div class="ob-frame" id="obFrame">' +
            '<canvas class="ob-canvas" id="obCanvas" aria-label="네온 오비트"></canvas>' +
            '<div class="ob-hud">' +
              '<div class="ob-hud-col">' +
                '<span class="gm-pill ob-score" id="obScore">0점</span>' +
                '<span class="gm-pill ob-combo" id="obCombo">COMBO ×1.0</span>' +
              '</div>' +
              '<div class="ob-hud-col">' +
                '<span class="gm-pill" id="obStars">⭐ 0</span>' +
                '<span class="gm-pill" id="obLv">LV 1</span>' +
              '</div>' +
            '</div>' +
            '<div class="ob-banner" id="obBanner"></div>' +
            '<div class="ob-hint" id="obHint">👆 탭해서 궤도 바꾸기</div>' +
            '<div class="ob-ready" id="obReady">' +
              '<div class="ob-ready-card">' +
                '<span class="ob-ready-ico">🪐</span>' +
                '<h4>네온 오비트<em>ORBIT ACTION</em></h4>' +
                '<p>우주선이 행성 주위를 <b>궤도</b>로 돌아요.<br>' +
                '<b>탭</b>(또는 Space)하면 안쪽 ↔ 바깥 궤도로 점프!<br>' +
                '궤도 위의 <b>⭐ 별</b>을 모으고, 날아오는 <b>☄️ 소행성</b>은 피하세요.<br>' +
                '별을 놓치면 콤보가 꺼져요. 소행성을 아슬아슬하게 스치면 <b>GRAZE +15</b>!</p>' +
                '<div class="ob-ready-keys"><span>탭 · 클릭</span><span>Space 궤도 전환</span><span>별 연속 수집 = 콤보</span></div>' +
                '<button class="gm-btn gm-btn-primary ob-start" id="obStart" type="button">▶ 발사하기</button>' +
              '</div>' +
            '</div>' +
            '<div class="ob-flash" id="obFlash"></div>' +
          '</div>' +
        '</div>' +
        '<p class="ob-tips">점프 중에 별을 먹으면 ORBIT BONUS +25 · 콤보 최대 ×3.0</p>' +
      '</div>';

    var stageEl = root.querySelector('#obStage');
    var frameEl = root.querySelector('#obFrame');
    var cv = root.querySelector('#obCanvas');
    var ctx = cv.getContext('2d');
    var elScore = root.querySelector('#obScore');
    var elCombo = root.querySelector('#obCombo');
    var elStars = root.querySelector('#obStars');
    var elLv = root.querySelector('#obLv');
    var elBanner = root.querySelector('#obBanner');
    var elHint = root.querySelector('#obHint');
    var elReady = root.querySelector('#obReady');
    var elFlash = root.querySelector('#obFlash');

    /* ---------------- 상태 ---------------- */
    var G = {
      phase: 'ready',        // ready | run | over
      paused: false,
      t: 0,
      score: 0, stars: 0, combo: 0, maxCombo: 0, mult: 1,
      lv: 1, graze: 0,
      starT: 0, astT: 1.6, trailT: 0, hintT: 0
    };
    // 우주선: 각도 a, 각속도 w, 현재 궤도 ring(0 안쪽 / 1 바깥)
    var S = { a: -Math.PI / 2, w: 1.15, ring: 0, r: R_IN, hop: -1, hopFrom: R_IN, hopTo: R_IN, x: 0, y: 0, pr: 11 };
    var stars = [], asts = [], floats = [];
    var particles = new GL.fx.Particles(280);
    var shaker = new GL.fx.Shaker();

    var bgStars = [];
    for (var i = 0; i < 72; i++) {
      bgStars.push({
        x: Math.random() * VW, y: Math.random() * VH,
        sz: 0.7 + Math.random() * 1.7, a: 0.15 + Math.random() * 0.5,
        tw: Math.random() * TAU, sp: 0.6 + Math.random() * 1.6
      });
    }
    // 행성 표면 크레이터(고정)
    var craters = [];
    for (var j = 0; j < 7; j++) {
      var ca = Math.random() * TAU, cd = Math.random() * (PLANET_R - 22);
      craters.push({ x: Math.cos(ca) * cd, y: Math.sin(ca) * cd * 0.82, r: 5 + Math.random() * 9 });
    }

    var dpr = 1, cssW = 0, cssH = 0, scale = 1;
    var bgGrad = null, nebGrad = null, planetGrad = null, atmoGrad = null;
    var glowCache = {};

    function shipPos() {
      S.x = CX + Math.cos(S.a) * S.r;
      S.y = CY + Math.sin(S.a) * S.r;
    }
    shipPos();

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
      bgGrad.addColorStop(0, '#0a0e22');
      bgGrad.addColorStop(0.55, '#05070f');
      bgGrad.addColorStop(1, '#0d0518');
      nebGrad = ctx.createRadialGradient(CX, CY, 20, CX, CY, 380);
      nebGrad.addColorStop(0, 'rgba(255,122,61,.10)');
      nebGrad.addColorStop(0.45, 'rgba(120,80,255,.08)');
      nebGrad.addColorStop(1, 'rgba(0,0,0,0)');
      planetGrad = ctx.createRadialGradient(CX - 16, CY - 18, 6, CX, CY, PLANET_R);
      planetGrad.addColorStop(0, '#ffe9b0');
      planetGrad.addColorStop(0.35, '#ffb347');
      planetGrad.addColorStop(0.7, '#ff7a3d');
      planetGrad.addColorStop(1, '#7a2b12');
      atmoGrad = ctx.createRadialGradient(CX, CY, PLANET_R - 4, CX, CY, PLANET_R + 26);
      atmoGrad.addColorStop(0, 'rgba(255,170,80,.34)');
      atmoGrad.addColorStop(0.5, 'rgba(255,122,61,.12)');
      atmoGrad.addColorStop(1, 'rgba(255,122,61,0)');
    }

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

    /* ---------------- HUD ---------------- */
    function updateHud() {
      elScore.textContent = U.num(G.score) + '점';
      elCombo.textContent = 'COMBO ×' + G.mult.toFixed(1);
      elCombo.classList.toggle('is-hot', G.combo >= 5);
      elStars.textContent = '⭐ ' + G.stars;
      elLv.textContent = 'LV ' + G.lv;
    }

    function banner(txt) {
      elBanner.textContent = txt;
      elBanner.classList.remove('show');
      void elBanner.offsetWidth;
      elBanner.classList.add('show');
    }

    function float(x, y, txt, col, size, ttl) {
      floats.push({ x: x, y: y, txt: txt, col: col || '#fff', size: size || 12, ttl: ttl || 0.8, t: 0 });
      if (floats.length > 26) floats.shift();
    }

    function flash() {
      elFlash.classList.remove('is-on');
      void elFlash.offsetWidth;
      elFlash.classList.add('is-on');
    }

    function coinReward(s) {
      if (s >= 15000) return 45;
      if (s >= 8000) return 32;
      if (s >= 4000) return 22;
      if (s >= 1800) return 14;
      if (s >= 700) return 8;
      if (s >= 250) return 4;
      if (s >= 80) return 2;
      return 0;
    }

    /* ---------------- 별 / 소행성 ---------------- */
    function spawnStar(ring, ang) {
      if (stars.length >= 4) return null;
      var r = ring == null ? (Math.random() < 0.5 ? 0 : 1) : ring;
      var a = ang == null ? Math.random() * TAU : ang;
      // 우주선 바로 앞뒤는 피해서 생성
      if (ang == null) {
        var tries = 0;
        while (tries < 8) {
          var d = Math.abs(((a - S.a) % TAU + TAU * 1.5) % TAU - Math.PI);
          if (r !== S.ring || d > 0.7) break;
          a = Math.random() * TAU;
          tries++;
        }
      }
      var st = {
        ring: r, ang: a,
        x: CX + Math.cos(a) * (r === 0 ? R_IN : R_OUT),
        y: CY + Math.sin(a) * (r === 0 ? R_IN : R_OUT),
        col: U.pick(STAR_COLS), t: 0, ttl: STAR_TTL,
        ph: Math.random() * TAU
      };
      stars.push(st);
      return st;
    }

    function spawnAsteroid(x, y, vx, vy) {
      var sp = U.rand(70, 150) + Math.min(110, G.t * 1.1);
      var px, py, tx, ty;
      if (x == null) {
        // 화면 가장자리 임의 지점에서 행성 근처를 향해 발사
        var edge = U.randi(0, 3);
        if (edge === 0) { px = U.rand(-30, VW + 30); py = -30; }
        else if (edge === 1) { px = U.rand(-30, VW + 30); py = VH + 30; }
        else if (edge === 2) { px = -30; py = U.rand(-30, VH + 30); }
        else { px = VW + 30; py = U.rand(-30, VH + 30); }
        tx = CX + U.rand(-130, 130);
        ty = CY + U.rand(-130, 130);
        var dx = tx - px, dy = ty - py, d = Math.sqrt(dx * dx + dy * dy) || 1;
        vx = (dx / d) * sp; vy = (dy / d) * sp;
      } else {
        px = x; py = y;
        vx = vx || 0; vy = vy || 0;
      }
      var ast = {
        x: px, y: py, vx: vx, vy: vy,
        r: U.rand(10, 19), rot: Math.random() * TAU,
        vr: U.rand(-2.4, 2.4), col: U.pick(AST_COLS),
        grazed: false, t: 0
      };
      asts.push(ast);
      return ast;
    }

    /* ---------------- 궤도 전환 ---------------- */
    function switchOrbit() {
      if (G.phase !== 'run' || G.paused) return;
      S.ring = 1 - S.ring;
      S.hopFrom = S.r;
      S.hopTo = S.ring === 0 ? R_IN : R_OUT;
      S.hop = 0;
      api.sfx.tap();
      particles.ring(S.x, S.y, 6, 34, S.ring === 0 ? '#3ee7ff' : '#c084fc', 0.3, 2.5);
    }

    /* ---------------- 업데이트 ---------------- */
    function update(dt) {
      // 난이도: 각속도 상승
      S.w = Math.min(2.6, 1.15 + G.t * 0.014);
      var lv = Math.floor(G.t / 15) + 1;
      if (lv !== G.lv) {
        G.lv = lv;
        banner('SPEED UP! LV ' + lv);
        api.sfx.power();
      }

      // 우주선 궤도 이동
      S.a += S.w * dt;
      if (S.a > TAU) S.a -= TAU;
      if (S.hop >= 0) {
        S.hop += dt / HOP_DUR;
        var k = Math.min(1, S.hop);
        var e = k * k * (3 - 2 * k); // smoothstep
        S.r = S.hopFrom + (S.hopTo - S.hopFrom) * e;
        if (S.hop >= 1) S.hop = -1;
      }
      shipPos();

      // 엔진 트레일
      G.trailT -= dt;
      if (G.trailT <= 0) {
        G.trailT = 0.045;
        particles.spawn(S.x, S.y, {
          vx: -Math.cos(S.a) * 26 + U.rand(-12, 12),
          vy: -Math.sin(S.a) * 26 + U.rand(-12, 12),
          ttl: 0.32, size: 2.2, color: S.ring === 0 ? '#3ee7ff' : '#c084fc', grav: 0
        });
      }

      // 별 생성
      G.starT -= dt;
      if (G.starT <= 0) {
        G.starT = Math.max(1.0, 1.6 - G.t * 0.004);
        spawnStar();
      }
      // 별 수명 / 수집
      for (var i = stars.length - 1; i >= 0; i--) {
        var st = stars[i];
        st.t += dt;
        var dx = st.x - S.x, dy = st.y - S.y;
        var rr = S.pr + 14;
        if (dx * dx + dy * dy < rr * rr) {
          collectStar(st, i);
          continue;
        }
        if (st.t >= st.ttl) {
          // 별을 놓침 → 콤보 초기화
          if (G.combo > 0) float(st.x, st.y - 16, '콤보 종료', '#9aa8c7', 11, 0.7);
          G.combo = 0;
          G.mult = 1;
          particles.burst(st.x, st.y, 5, { colors: ['#5a6b8a'], speedMin: 20, speedMax: 70, ttl: 0.3, size: 1.6, grav: 0 });
          stars.splice(i, 1);
          updateHud();
        }
      }

      // 소행성 생성
      G.astT -= dt;
      if (G.astT <= 0) {
        G.astT = Math.max(0.9, 2.6 - G.t * 0.016);
        spawnAsteroid();
      }
      // 소행성 이동 / 충돌 / 스침
      for (var j = asts.length - 1; j >= 0; j--) {
        var a = asts[j];
        a.t += dt;
        a.x += a.vx * dt; a.y += a.vy * dt;
        a.rot += a.vr * dt;
        var ax = a.x - S.x, ay = a.y - S.y;
        var ad2 = ax * ax + ay * ay;
        var hitR = S.pr * 0.8 + a.r * 0.85;
        if (ad2 < hitR * hitR) {
          crash(a);
          return;
        }
        var grR = S.pr + a.r + 26;
        if (!a.grazed && ad2 < grR * grR) {
          a.grazed = true;
          G.graze += 1;
          G.score += 15;
          float(S.x, S.y - 26, '+15 GRAZE!', '#9df3ff', 12, 0.7);
          particles.burst(S.x, S.y, 4, { colors: ['#ffffff', '#9df3ff'], speedMin: 50, speedMax: 170, ttl: 0.3, size: 2, grav: 0, shape: 'spark' });
          api.sfx.graze();
          updateHud();
        }
        if (a.x < -70 || a.x > VW + 70 || a.y < -70 || a.y > VH + 70 || a.t > 14) asts.splice(j, 1);
      }

      // 힌트 페이드
      if (G.hintT > 0) {
        G.hintT -= dt;
        if (G.hintT <= 0) elHint.classList.add('is-fade');
      }

      particles.update(dt);
      shaker.update(dt);
      for (var f = floats.length - 1; f >= 0; f--) {
        floats[f].t += dt;
        if (floats[f].t >= floats[f].ttl) floats.splice(f, 1);
      }
    }

    function collectStar(st, idx) {
      var hopping = S.hop >= 0;
      G.combo += 1;
      if (G.combo > G.maxCombo) G.maxCombo = G.combo;
      G.mult = 1 + Math.min(G.combo, MAX_COMBO_BONUS) * 0.1;
      var gain = Math.round(10 * G.mult) + (hopping ? 25 : 0);
      G.score += gain;
      G.stars += 1;
      particles.burst(st.x, st.y, 10, {
        colors: [st.col, '#ffffff'], speedMin: 40, speedMax: 200, ttl: 0.45, size: 2.4, grav: 0, shape: 'spark'
      });
      particles.ring(st.x, st.y, 4, 42, st.col, 0.35, 2.5);
      float(st.x, st.y - 20, '+' + gain + (hopping ? ' ORBIT!' : ''), hopping ? '#ffd166' : '#ffffff', hopping ? 14 : 12, 0.8);
      if (G.combo > 0 && G.combo % 5 === 0) api.sfx.combo(Math.min(8, G.combo));
      else api.sfx.coin();
      stars.splice(idx, 1);
      updateHud();
    }

    function crash(a) {
      if (G.phase !== 'run') return;
      G.phase = 'over';
      var reward = coinReward(G.score);
      var isBest = api.setBest(G.score);
      if (reward) api.addCoins(reward, '네온 오비트 ' + U.num(G.score) + '점');
      shaker.add(18, 0.55);
      particles.burst(S.x, S.y, 30, {
        colors: ['#9df3ff', '#ffffff', '#ff7ad9', '#ffd166'],
        speedMin: 80, speedMax: 360, ttl: 0.95, size: 3.4, grav: 40
      });
      particles.ring(S.x, S.y, 8, 170, '#9df3ff', 0.85, 5);
      flash();
      api.sfx.lose();
      updateHud();

      var ov = document.createElement('div');
      ov.className = 'gm-overlay';
      ov.innerHTML =
        '<div class="gm-overlay-card">' +
          '<span class="gm-result-emoji">' + (isBest ? '👑' : '🪐') + '</span>' +
          '<h3 class="gm-result-title">' + (isBest ? '최고 기록!' : '궤도 이탈!') + '</h3>' +
          '<p class="gm-result-sub">' + (isBest ? '🎉 최고 점수를 새로 썼어요!' : '소행성에 부딪혔어요. 스침 보너스를 노려보세요') + '</p>' +
          '<div class="gm-result-grid">' +
            '<div class="gm-result-cell"><small>점수</small><b>' + U.num(G.score) + '</b></div>' +
            '<div class="gm-result-cell"><small>모은 별</small><b>' + U.num(G.stars) + '</b></div>' +
            '<div class="gm-result-cell"><small>최대 콤보</small><b>' + U.num(G.maxCombo) + '</b></div>' +
          '</div>' +
          '<p class="gm-result-sub" style="margin:-4px 0 12px;font-size:11px">' +
            '최고 기록 ' + U.num(api.getBest()) + '점' + (reward ? ' · 코인 +' + reward : '') + ' · GRAZE ' + U.num(G.graze) +
          '</p>' +
          '<div class="gm-result-btns">' +
            '<button class="gm-btn gm-btn-primary" id="obAgain" type="button">다시 하기</button>' +
            '<button class="gm-btn" id="obLeave" type="button">포털로</button>' +
          '</div>' +
        '</div>';
      frameEl.appendChild(ov);
      ov.querySelector('#obAgain').addEventListener('click', function () {
        ov.remove();
        startGame();
      });
      ov.querySelector('#obLeave').addEventListener('click', function () {
        api.back();
      });
    }

    /* ---------------- 그리기 ---------------- */
    function drawScene() {
      var base = dpr * scale;
      ctx.setTransform(base, 0, 0, base, 0, 0);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, VW, VH);
      ctx.fillStyle = nebGrad;
      ctx.fillRect(0, 0, VW, VH);

      // 배경 별 (반짝임)
      for (var i = 0; i < bgStars.length; i++) {
        var bs = bgStars[i];
        var tw = 0.55 + 0.45 * Math.sin(G.t * bs.sp + bs.tw);
        ctx.globalAlpha = bs.a * tw;
        ctx.fillStyle = '#dfeaff';
        ctx.fillRect(bs.x, bs.y, bs.sz, bs.sz);
      }
      ctx.globalAlpha = 1;

      // 궤도 링
      var dashOff = G.t * 14;
      drawRing(R_IN, '#3ee7ff', S.ring === 0, dashOff);
      drawRing(R_OUT, '#c084fc', S.ring === 1, -dashOff);

      // 행성 대기 글로우 + 본체
      softGlow(CX, CY, PLANET_R + 34, '#ff7a3d', 0.5);
      ctx.fillStyle = atmoGrad;
      ctx.beginPath(); ctx.arc(CX, CY, PLANET_R + 26, 0, TAU); ctx.fill();
      ctx.fillStyle = planetGrad;
      ctx.beginPath(); ctx.arc(CX, CY, PLANET_R, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(122,43,18,.5)';
      for (var c = 0; c < craters.length; c++) {
        ctx.beginPath();
        ctx.arc(CX + craters[c].x, CY + craters[c].y, craters[c].r, 0, TAU);
        ctx.fill();
      }
      // 행성 하이라이트 호
      ctx.strokeStyle = 'rgba(255,233,176,.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(CX, CY, PLANET_R - 7, -2.4 + Math.sin(G.t * 0.4) * 0.08, -0.9);
      ctx.stroke();
      // 행성 고리(토성 링)
      ctx.save();
      ctx.translate(CX, CY);
      ctx.rotate(-0.32);
      ctx.strokeStyle = 'rgba(255,209,102,.5)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(0, 0, PLANET_R + 22, 12, 0, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,209,102,.22)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, PLANET_R + 30, 15, 0, 0, TAU); ctx.stroke();
      ctx.restore();

      var sh = shaker.offset();
      ctx.setTransform(base, 0, 0, base, sh.x * base, sh.y * base);

      drawStars();
      drawAsteroids();
      if (G.phase !== 'over') drawShip();
      particles.draw(ctx);
      drawFloats();

      ctx.setTransform(base, 0, 0, base, 0, 0);
    }

    function drawRing(r, col, active, dashOff) {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = active ? 0.85 : 0.32;
      ctx.lineWidth = active ? 2.4 : 1.4;
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = dashOff;
      ctx.beginPath(); ctx.arc(CX, CY, r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      if (active) softGlow(CX, CY, r + 4, col, 0.10);
      ctx.restore();
    }

    function drawStars() {
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        var pulse = 1 + 0.18 * Math.sin(G.t * 5 + st.ph);
        var blink = st.ttl - st.t < 2 ? (Math.sin(G.t * 14) > 0 ? 1 : 0.35) : 1;
        ctx.save();
        ctx.globalAlpha = blink;
        softGlow(st.x, st.y, 22 * pulse, st.col, 0.55);
        ctx.translate(st.x, st.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = st.col;
        var s = 7.5 * pulse;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-s / 5, -s / 5, s * 0.4, s * 0.4);
        ctx.restore();
      }
    }

    function drawAsteroids() {
      for (var i = 0; i < asts.length; i++) {
        var a = asts[i];
        softGlow(a.x, a.y, a.r + 16, a.col, 0.4);
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.rot);
        ctx.fillStyle = '#5a3a4a';
        ctx.strokeStyle = a.col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        var n = 8;
        for (var k = 0; k <= n; k++) {
          var an = (k / n) * TAU;
          var rr = a.r * (0.82 + 0.18 * Math.sin(k * 2.7 + a.rot));
          var px = Math.cos(an) * rr, py = Math.sin(an) * rr;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.25)';
        ctx.beginPath(); ctx.arc(-a.r * 0.3, -a.r * 0.35, a.r * 0.22, 0, TAU); ctx.fill();
        ctx.restore();
        // 경고: 화면 밖에서 들어오는 소행성 방향 표시
        if (a.x < 0 || a.x > VW || a.y < 0 || a.y > VH) {
          var ex = U.clamp(a.x, 14, VW - 14), ey = U.clamp(a.y, 14, VH - 14);
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = '#ff5f8a';
          ctx.beginPath();
          ctx.arc(ex, ey, 6, 0, TAU); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('!', ex, ey + 0.5);
          ctx.restore();
        }
      }
    }

    function drawShip() {
      var ang = S.a + Math.PI / 2; // 접선 방향
      // 엔진 불꽃
      var fl = 8 + Math.sin(G.t * 34) * 3.5;
      ctx.save();
      ctx.translate(S.x, S.y);
      ctx.rotate(ang);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(-4.5, 12); ctx.lineTo(0, 12 + fl); ctx.lineTo(4.5, 12);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      // 선체
      var sg = ctx.createLinearGradient(0, -15, 0, 11);
      sg.addColorStop(0, '#f2ffff');
      sg.addColorStop(0.45, '#7defff');
      sg.addColorStop(1, '#1f7fb0');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(8.5, 9);
      ctx.lineTo(3.5, 6);
      ctx.lineTo(0, 10);
      ctx.lineTo(-3.5, 6);
      ctx.lineTo(-8.5, 9);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 조종석
      ctx.fillStyle = '#0b2a44';
      ctx.beginPath(); ctx.arc(0, -4, 3.4, 0, TAU); ctx.fill();
      ctx.restore();
      softGlow(S.x, S.y, 26, S.ring === 0 ? '#3ee7ff' : '#c084fc', 0.5);
    }

    function drawFloats() {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < floats.length; i++) {
        var f = floats[i];
        var k = f.t / f.ttl;
        ctx.globalAlpha = Math.max(0, 1 - k);
        ctx.font = '900 ' + f.size + 'px sans-serif';
        ctx.fillStyle = f.col;
        ctx.fillText(f.txt, f.x, f.y - k * 26);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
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
      stars.length = 0; asts.length = 0; floats.length = 0;
      particles.clear();
      shaker.t = 0; shaker.mag = 0;
      G.score = 0; G.stars = 0; G.combo = 0; G.maxCombo = 0; G.mult = 1;
      G.lv = 1; G.graze = 0; G.t = 0; G.paused = false;
      G.starT = 0.4; G.astT = 2.2; G.trailT = 0; G.hintT = 5;
      S.a = -Math.PI / 2; S.w = 1.15; S.ring = 0; S.r = R_IN; S.hop = -1;
      shipPos();
      elHint.classList.remove('is-fade');
      updateHud();
    }

    function startGame() {
      resetGame();
      G.phase = 'run';
      elReady.hidden = true;
      api.addPlay();
      api.sfx.unlock();
      api.sfx.power();
      banner('GO!');
    }

    function gameOverCheck() { return G.phase === 'over'; }

    /* ---------------- 입력 ---------------- */
    cv.addEventListener('pointerdown', function (e) {
      if (G.phase !== 'run') return;
      e.preventDefault();
      api.sfx.unlock();
      switchOrbit();
    });

    function onKeyDown(e) {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (G.phase === 'ready') { startGame(); return; }
        switchOrbit();
      } else if (e.code === 'Enter' && G.phase === 'ready') {
        startGame();
      }
    }

    function onVis() {
      if (document.hidden) { G.paused = true; }
      else if (G.phase === 'run') { G.paused = false; }
    }

    root.querySelector('#obStart').addEventListener('click', function () {
      startGame();
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', layout);
    document.addEventListener('visibilitychange', onVis);

    layout();
    resetGame();
    raf = requestAnimationFrame(loop);

    return {
      destroy: function () {
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', layout);
        document.removeEventListener('visibilitychange', onVis);
      },
      pause: function () { G.paused = true; },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          return {
            phase: G.phase, paused: G.paused, score: G.score,
            stars: G.stars, combo: G.combo, maxCombo: G.maxCombo, mult: G.mult,
            lv: G.lv, graze: G.graze, w: S.w, ring: S.ring, r: S.r,
            ship: { x: Math.round(S.x), y: Math.round(S.y), a: +S.a.toFixed(3) },
            starsOnField: stars.length, asts: asts.length,
            coins: GL.state.coins, best: api.getBest(),
            size: { cssW: cssW, cssH: cssH, VW: VW, VH: VH, scale: scale },
            readyVisible: !elReady.hidden,
            overlay: !!frameEl.querySelector('.gm-overlay')
          };
        },
        start: startGame,
        tap: switchOrbit,
        spawnStar: function (ring) { return spawnStar(ring); },
        spawnAsteroid: function (x, y, vx, vy) { return spawnAsteroid(x, y, vx, vy); },
        setTime: function (t) { G.t = t; },
        forceOver: function () { crash({ x: S.x, y: S.y, r: 12 }); },
        isOver: gameOverCheck
      }
    };
  }

  /* ============================================================
     카드 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a0e22');
    g.addColorStop(0.6, '#05070f');
    g.addColorStop(1, '#0d0518');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    var cx = w / 2, cy = h * 0.46;
    var pr = Math.min(w, h) * 0.13;
    var rIn = pr * 2.05, rOut = pr * 3.5;

    // 배경 별
    ctx.fillStyle = '#dfeaff';
    for (var i = 0; i < 22; i++) {
      var bx = ((i * 47.3) % 100) / 100 * w;
      var by = ((i * 83.7) % 100) / 100 * h;
      ctx.globalAlpha = 0.25 + 0.4 * Math.abs(Math.sin(t / 700 + i));
      ctx.fillRect(bx, by, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;

    // 궤도
    ctx.strokeStyle = 'rgba(62,231,255,.5)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.arc(cx, cy, rIn, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(192,132,252,.5)';
    ctx.beginPath(); ctx.arc(cx, cy, rOut, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);

    // 행성
    var pg = ctx.createRadialGradient(cx - pr * 0.3, cy - pr * 0.35, pr * 0.1, cx, cy, pr);
    pg.addColorStop(0, '#ffe9b0');
    pg.addColorStop(0.5, '#ffb347');
    pg.addColorStop(1, '#7a2b12');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(cx, cy, pr, 0, TAU); ctx.fill();

    // 별 2개
    ctx.fillStyle = '#ffd166';
    var sa = t / 1600;
    var sx = cx + Math.cos(sa) * rIn, sy = cy + Math.sin(sa) * rIn;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -4, 8, 8); ctx.restore();
    var sa2 = t / 2200 + 2.1;
    var sx2 = cx + Math.cos(sa2) * rOut, sy2 = cy + Math.sin(sa2) * rOut;
    ctx.fillStyle = '#9df3ff';
    ctx.save(); ctx.translate(sx2, sy2); ctx.rotate(Math.PI / 4);
    ctx.fillRect(-4, -4, 8, 8); ctx.restore();

    // 우주선 (바깥 궤도)
    var aa = t / 1100 + 0.6;
    var px = cx + Math.cos(aa) * rOut, py = cy + Math.sin(aa) * rOut;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(aa + Math.PI / 2);
    ctx.fillStyle = '#7defff';
    ctx.beginPath();
    ctx.moveTo(0, -9); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3.5); ctx.lineTo(-5.5, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    // 비네트
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  GL.register({
    id: 'orbit',
    title: '네온 오비트',
    icon: '🪐',
    genre: 'action',
    accent: '#ffb347',
    isNew: true,
    desc: '궤도 액션. 탭 타이밍으로 궤도를 바꾸며 별을 모으고 소행성을 피하는 중력 서바이벌 — 콤보 배수 최대 ×3.0.',
    keywords: '오비트 궤도 행성 우주선 별 소행성 중력 탭 타이밍 서바이벌 orbit gravity planet star asteroid',
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
