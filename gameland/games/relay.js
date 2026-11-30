/* ============================================================
   👑 네온 릴레이 챌린지: 마스터 투어 — GameLand 모듈 (v3.0 · 30번째)
   ------------------------------------------------------------
   · 6종 네온 마이크로 아레나를 3스테이지 메들리로 잇는 릴레이
     ⚡ DODGE 탄막 회피 · 🎯 SNIPE 스나이프 탭 · 🧱 BOUNCE 에너지 바운스
     🎵 PULSE 리듬 펄스 · 🐍 CHAIN 스파크 체인 · 👑 BOSS 파이널 코어
   · 📅 오늘의 데일리 릴레이(날짜 시드 고정 · 데일리 최고 기록)
     🎲 프리 릴레이 투어(매판 랜덤 3스테이지)
   · 상단 3단계 진행 트랙 HUD · 남은 시간 바 · 릴레이 콤보 배수 ×1.0~×3.0
   · 스테이지 클리어 → STAGE CLEAR! +3s 타임 보너스 → 1.8초 배턴 터치 전환
   · 3스테이지 완주 → 👑 GRAND CHAMPION 트로피 + WebAudio 팡파르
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

  /* ---------- 시드 난수 (데일리 고정) ---------- */
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function dayKey(dt) {
    dt = dt || new Date();
    var m = dt.getMonth() + 1, d = dt.getDate();
    return dt.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
  }
  var WD = ['일', '월', '화', '수', '목', '금', '토'];
  function dayLabel(key) {
    var p = String(key).split('-');
    var dt = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    if (isNaN(dt.getTime())) return key;
    return (dt.getMonth() + 1) + '월 ' + dt.getDate() + '일 (' + WD[dt.getDay()] + ')';
  }

  /* ---------- 스테이지 정의 ---------- */
  var S_META = {
    dodge: { ico: '⚡', name: '탄막 회피', en: 'DODGE', color: '#7ff3ff', deep: '#0a2740' },
    snipe: { ico: '🎯', name: '스나이프 탭', en: 'SNIPE', color: '#ffd166', deep: '#2a1e05' },
    bounce: { ico: '🧱', name: '에너지 바운스', en: 'BOUNCE', color: '#5affc8', deep: '#04291d' },
    pulse: { ico: '🎵', name: '리듬 펄스', en: 'PULSE', color: '#ff56d1', deep: '#2a0722' },
    chain: { ico: '🐍', name: '스파크 체인', en: 'CHAIN', color: '#b18cff', deep: '#1a0e33' },
    boss: { ico: '👑', name: '파이널 코어', en: 'BOSS', color: '#ff9f5a', deep: '#2a1005' }
  };
  var POOL = ['dodge', 'snipe', 'bounce', 'pulse', 'chain', 'boss'];
  var BASE_TIME = { dodge: 18, snipe: 16, bounce: 20, pulse: 17, chain: 19, boss: 22 };
  var TIME_BONUS = 3;

  function pickStages(rnd) {
    var pool = POOL.slice(), out = [];
    for (var i = 0; i < 3; i++) {
      var k = Math.floor(rnd() * pool.length);
      out.push(pool.splice(k, 1)[0]);
    }
    var bi = out.indexOf('boss');
    if (bi >= 0 && bi < 2) { out.splice(bi, 1); out.push('boss'); }
    return out;
  }
  function stageGoal(key, idx) {
    if (key === 'dodge') return 10 + idx * 2;      // 초 생존
    if (key === 'snipe') return 9 + idx * 3;       // 명중 수
    if (key === 'bounce') return 10;              // 코어 블록
    if (key === 'pulse') return 12 + idx * 3;      // 최대 콤보
    if (key === 'chain') return 8 + idx * 2;       // 오브
    return 100;                                    // 보스 HP
  }

  /* ---------- 공용 드로잉 유틸 ---------- */
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function glow(g, color, blur, fn) {
    var sb = g.shadowBlur, sc = g.shadowColor;
    g.shadowBlur = blur; g.shadowColor = color;
    fn();
    g.shadowBlur = sb; g.shadowColor = sc;
  }
  function ring(g, x, y, r, color, w, alpha) {
    g.globalAlpha = alpha == null ? 1 : alpha;
    g.strokeStyle = color; g.lineWidth = w || 1;
    g.beginPath(); g.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
  }
  function dot(g, x, y, r, color) {
    g.fillStyle = color;
    g.beginPath(); g.arc(x, y, Math.max(0.4, r), 0, Math.PI * 2); g.fill();
  }
  function angDiff(a, b) {
    var d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }
  function arenaBg(g, W, H, t, tint) {
    var bg = g.createRadialGradient(W * 0.5, H * 0.42, Math.min(W, H) * 0.08, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    bg.addColorStop(0, tint || '#0b1930');
    bg.addColorStop(0.62, '#070c18');
    bg.addColorStop(1, '#04060d');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    /* 네온 그리드 */
    g.strokeStyle = 'rgba(110,170,255,.055)';
    g.lineWidth = 1;
    var step = Math.max(28, Math.min(W, H) / 11);
    g.beginPath();
    for (var x = (t * 8) % step; x < W; x += step) { g.moveTo(x, 0); g.lineTo(x, H); }
    for (var y = 0; y < H; y += step) { g.moveTo(0, y); g.lineTo(W, y); }
    g.stroke();
    /* 비네트 */
    var vg = g.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  /* ============================================================
     ① ⚡ 탄막 회피 (DODGE)
     ============================================================ */
  function DodgeArena(H) {
    var W = H.W, HH = H.H, S = Math.min(W, HH);
    var pr = Math.max(8, S * 0.031);
    var px = W / 2, py = HH * 0.68, tx = px, ty = py;
    var kx = 0, ky = 0;
    var bullets = [], lasers = [];
    var spawnT = 0.5, survive = 0, goal = H.goal, t = 0;
    var hitFlash = 0, grazes = 0;

    function edgeSpawn() {
      var side = Math.floor(H.rnd() * 4), x, y, m = S * 0.08;
      if (side === 0) { x = H.rnd() * W; y = -m; }
      else if (side === 1) { x = W + m; y = H.rnd() * HH; }
      else if (side === 2) { x = H.rnd() * W; y = HH + m; }
      else { x = -m; y = H.rnd() * HH; }
      return { x: x, y: y };
    }
    function aimed() {
      var s = edgeSpawn();
      var a = Math.atan2(py - s.y, px - s.x) + (H.rnd() - 0.5) * 0.22;
      var sp = S * (0.32 + 0.26 * H.diff) * (0.85 + H.rnd() * 0.4);
      bullets.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: Math.max(3.2, S * 0.011), g: false, k: 0 });
    }
    function ringBurst() {
      var cx = W * (0.22 + H.rnd() * 0.56), cy = HH * (0.16 + H.rnd() * 0.5);
      var n = 8 + Math.round(H.diff * 5), off = H.rnd() * Math.PI * 2;
      var sp = S * (0.2 + 0.12 * H.diff);
      for (var i = 0; i < n; i++) {
        var a = off + i * Math.PI * 2 / n;
        bullets.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: Math.max(3, S * 0.0095), g: false, k: 0 });
      }
      H.ring(cx, cy, '#ff8fd8', S * 0.22, 0.4);
    }
    function laserStrike() {
      /* 플레이어를 지나는 대각선 레이저 */
      var a = H.rnd() * Math.PI * 2;
      var len = Math.max(W, HH) * 1.6;
      var cx = px + (H.rnd() - 0.5) * W * 0.3, cy = py + (H.rnd() - 0.5) * HH * 0.3;
      lasers.push({
        x1: cx - Math.cos(a) * len, y1: cy - Math.sin(a) * len,
        x2: cx + Math.cos(a) * len, y2: cy + Math.sin(a) * len,
        warn: 0.85, life: 0.24, w: Math.max(7, S * 0.024), hit: false
      });
    }
    function spawnOne() {
      var r = H.rnd();
      if (r < 0.56) aimed();
      else if (r < 0.8) ringBurst();
      else laserStrike();
    }

    var api = {
      key: 'dodge',
      enter: function () { spawnT = 0.55; survive = 0; },
      update: function (dt) {
        t += dt; survive += dt;
        hitFlash = Math.max(0, hitFlash - dt * 3.4);
        /* 플레이어 */
        if (kx || ky) {
          var sp = S * 0.62;
          px += kx * sp * dt; py += ky * sp * dt;
          tx = px; ty = py;
        } else {
          var k = 1 - Math.pow(0.0001, dt * 1.15);
          px += (tx - px) * k; py += (ty - py) * k;
        }
        px = U.clamp(px, pr, W - pr); py = U.clamp(py, pr, HH - pr);

        spawnT -= dt;
        if (spawnT <= 0) { spawnT = (0.6 - 0.26 * H.diff) * (0.72 + H.rnd() * 0.55); spawnOne(); }

        /* 탄 */
        for (var i = bullets.length - 1; i >= 0; i--) {
          var b = bullets[i];
          b.k += dt;
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.x < -S * 0.2 || b.x > W + S * 0.2 || b.y < -S * 0.2 || b.y > HH + S * 0.2) { bullets.splice(i, 1); continue; }
          var dx = b.x - px, dy = b.y - py, d = Math.sqrt(dx * dx + dy * dy);
          if (d < pr + b.r - 1) {
            bullets.splice(i, 1);
            hitFlash = 1;
            H.penalty(1.4, '피격! −1.4s');
            H.shake(10, 0.28);
            H.spark(px, py, '#ff5f7e', 16, { speedMax: S * 0.7 });
            H.ring(px, py, '#ff5f7e', pr * 3.4, 0.4);
            continue;
          }
          if (!b.g && d < pr + b.r + pr * 1.05) {
            b.g = true; grazes++;
            H.addScore(18, '그레이즈', b.x, b.y, '#9df3ff');
            H.streakUp(0.7);
            H.sfx('graze');
            H.spark(b.x, b.y, '#9df3ff', 3, { speedMax: S * 0.35 });
          }
        }

        /* 레이저 */
        for (var j = lasers.length - 1; j >= 0; j--) {
          var L = lasers[j];
          if (L.warn > 0) {
            L.warn -= dt;
            if (L.warn <= 0) { H.sfx('laser'); H.shake(4, 0.16); }
          } else {
            L.life -= dt;
            if (!L.hit) {
              var vx = L.x2 - L.x1, vy = L.y2 - L.y1;
              var l2 = vx * vx + vy * vy;
              var u = ((px - L.x1) * vx + (py - L.y1) * vy) / l2;
              u = U.clamp(u, 0, 1);
              var qx = L.x1 + vx * u, qy = L.y1 + vy * u;
              var dd = Math.sqrt((px - qx) * (px - qx) + (py - qy) * (py - qy));
              if (dd < pr + L.w * 0.4) {
                L.hit = true;
                hitFlash = 1;
                H.penalty(1.4, '레이저! −1.4s');
                H.shake(11, 0.3);
                H.spark(px, py, '#ff5f7e', 14, { speedMax: S * 0.6 });
              }
            }
            if (L.life <= 0) lasers.splice(j, 1);
          }
        }
        if (survive >= goal) api.done = true;
      },
      draw: function (g) {
        arenaBg(g, W, HH, t, '#0a1c33');
        /* 중앙 목표 링 */
        g.globalAlpha = 0.16;
        for (var k = 1; k <= 3; k++) ring(g, W / 2, HH / 2, S * (0.16 + k * 0.1) + Math.sin(t * 1.2 + k) * 4, '#3ee7ff', 1);
        g.globalAlpha = 1;

        /* 레이저 */
        for (var j = 0; j < lasers.length; j++) {
          var L = lasers[j];
          if (L.warn > 0) {
            g.save();
            g.setLineDash([10, 9]);
            g.strokeStyle = 'rgba(255,95,126,.55)';
            g.lineWidth = 1.6;
            g.beginPath(); g.moveTo(L.x1, L.y1); g.lineTo(L.x2, L.y2); g.stroke();
            g.restore();
            g.globalAlpha = 0.25 + 0.25 * Math.sin(t * 30);
            ring(g, px, py, pr * 2.2, '#ff5f7e', 1.4);
            g.globalAlpha = 1;
          } else {
            var a = U.clamp(L.life / 0.24, 0, 1);
            g.globalAlpha = a;
            glow(g, '#ff5f7e', 18, function () {
              g.strokeStyle = '#ffd3dd'; g.lineWidth = L.w * 0.34;
              g.beginPath(); g.moveTo(L.x1, L.y1); g.lineTo(L.x2, L.y2); g.stroke();
              g.strokeStyle = '#ff5f7e'; g.lineWidth = L.w;
              g.globalAlpha = a * 0.55;
              g.beginPath(); g.moveTo(L.x1, L.y1); g.lineTo(L.x2, L.y2); g.stroke();
            });
            g.globalAlpha = 1;
          }
        }

        /* 탄 */
        g.globalCompositeOperation = 'lighter';
        for (var i = 0; i < bullets.length; i++) {
          var b = bullets[i];
          g.strokeStyle = b.g ? 'rgba(157,243,255,.35)' : 'rgba(255,140,215,.35)';
          g.lineWidth = b.r * 0.9;
          g.beginPath(); g.moveTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035); g.lineTo(b.x, b.y); g.stroke();
          dot(g, b.x, b.y, b.r * 1.9, 'rgba(255,120,205,.16)');
          dot(g, b.x, b.y, b.r, b.g ? '#bff6ff' : '#ffd7f4');
          dot(g, b.x, b.y, b.r * 0.5, '#ffffff');
        }
        g.globalCompositeOperation = 'source-over';

        /* 플레이어 */
        var flick = hitFlash > 0 ? (Math.sin(t * 60) > 0 ? '#ff8fa4' : '#7ff3ff') : '#7ff3ff';
        glow(g, flick, 16, function () {
          ring(g, px, py, pr + 4, flick, 1.8, 0.85);
          dot(g, px, py, pr * 0.66, '#ffffff');
        });
        ring(g, px, py, pr * 2.3 + Math.sin(t * 4) * 2, 'rgba(127,243,255,.35)', 1.2);
        dot(g, px, py, pr * 0.42, flick);
        if (hitFlash > 0) {
          g.globalAlpha = hitFlash * 0.16;
          g.fillStyle = '#ff5f7e'; g.fillRect(0, 0, W, HH);
          g.globalAlpha = 1;
        }
      },
      down: function (p) { tx = p.x; ty = p.y; },
      move: function (p) { tx = p.x; ty = p.y; },
      up: function () { },
      key: function (code, on) {
        if (code === 'ArrowLeft' || code === 'KeyA') kx = on ? -1 : 0;
        else if (code === 'ArrowRight' || code === 'KeyD') kx = on ? 1 : 0;
        else if (code === 'ArrowUp' || code === 'KeyW') ky = on ? -1 : 0;
        else if (code === 'ArrowDown' || code === 'KeyS') ky = on ? 1 : 0;
      },
      resize: function (nw, nh) {
        px = U.clamp(px * (nw / W), pr, nw - pr); py = U.clamp(py * (nh / HH), pr, nh - pr);
        tx = px; ty = py;
        W = nw; HH = nh; S = Math.min(W, HH);
      },
      progress: function () {
        return { cur: Math.min(survive, goal), total: goal, text: '생존 ' + survive.toFixed(1) + ' / ' + goal + '초', ico: '⏱' };
      },
      isDone: function () { return survive >= goal; },
      debug: function () { return { bullets: bullets.length, lasers: lasers.length, grazes: grazes, survive: Math.round(survive * 10) / 10 }; }
    };
    return api;
  }

  /* ============================================================
     ② 🎯 스나이프 탭 (SNIPE)
     ============================================================ */
  function SnipeArena(H) {
    var W = H.W, HH = H.H, S = Math.min(W, HH);
    var targets = [], spawnT = 0.25, hits = 0, goal = H.goal, t = 0;
    var cx = W / 2, cy = HH * 0.5, kx = 0, ky = 0, showCross = false;

    function place(type) {
      var m = S * 0.1;
      var r = type === 'gold' ? S * 0.042 : (type === 'bomb' ? S * 0.05 : S * 0.055 - S * 0.008 * H.diff);
      var v = S * (0.09 + H.rnd() * 0.16) * (type === 'gold' ? 1.5 : 1);
      var a = H.rnd() * Math.PI * 2;
      targets.push({
        x: m + H.rnd() * (W - m * 2), y: m + H.rnd() * (HH - m * 2),
        r: r, type: type, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: (type === 'gold' ? 1.25 : 1.75) - H.diff * 0.35, ttl: 0, ph: H.rnd() * 6.28
      });
    }
    function spawn() {
      var r = H.rnd();
      place(r < 0.14 ? 'gold' : (r < 0.32 ? 'bomb' : 'norm'));
    }
    function resolve(x, y, rad) {
      for (var i = targets.length - 1; i >= 0; i--) {
        var T = targets[i];
        var dx = T.x - x, dy = T.y - y;
        if (Math.sqrt(dx * dx + dy * dy) <= T.r + rad) {
          targets.splice(i, 1);
          if (T.type === 'bomb') {
            H.penalty(1.5, '폭탄! −1.5s');
            H.shake(9, 0.26);
            H.sfx('boom');
            H.spark(T.x, T.y, '#ff5f7e', 18, { speedMax: S * 0.7 });
            H.ring(T.x, T.y, '#ff5f7e', T.r * 3, 0.4);
          } else if (T.type === 'gold') {
            hits++;
            H.addScore(150, 'GOLD', T.x, T.y, '#ffd166');
            H.streakUp(1.6);
            H.sfx('coin');
            H.spark(T.x, T.y, '#ffd166', 14, { speedMax: S * 0.55 });
            H.ring(T.x, T.y, '#ffd166', T.r * 2.6, 0.42);
          } else {
            hits++;
            H.addScore(80, '+', T.x, T.y, '#7ff3ff');
            H.streakUp(1);
            H.sfx('hit', 'great');
            H.spark(T.x, T.y, '#7ff3ff', 9, { speedMax: S * 0.45 });
            H.ring(T.x, T.y, '#7ff3ff', T.r * 2.2, 0.34);
          }
          return true;
        }
      }
      return false;
    }

    var api = {
      key: 'snipe',
      enter: function () { spawnT = 0.2; hits = 0; },
      update: function (dt) {
        t += dt;
        if (kx || ky) {
          cx = U.clamp(cx + kx * S * 0.85 * dt, 8, W - 8);
          cy = U.clamp(cy + ky * S * 0.85 * dt, 8, HH - 8);
          showCross = true;
        }
        spawnT -= dt;
        if (spawnT <= 0 && targets.length < 6) {
          spawnT = (0.52 - 0.2 * H.diff) * (0.75 + H.rnd() * 0.5);
          spawn();
        }
        for (var i = targets.length - 1; i >= 0; i--) {
          var T = targets[i];
          T.ttl += dt;
          T.x += T.vx * dt; T.y += T.vy * dt;
          if (T.x < T.r) { T.x = T.r; T.vx = Math.abs(T.vx); }
          if (T.x > W - T.r) { T.x = W - T.r; T.vx = -Math.abs(T.vx); }
          if (T.y < T.r) { T.y = T.r; T.vy = Math.abs(T.vy); }
          if (T.y > HH - T.r) { T.y = HH - T.r; T.vy = -Math.abs(T.vy); }
          if (T.ttl >= T.life) {
            if (T.type !== 'bomb') H.penalty(0.35, '놓쳤다 −0.35s');
            targets.splice(i, 1);
          }
        }
        if (hits >= goal) api.done = true;
      },
      draw: function (g) {
        arenaBg(g, W, HH, t, '#241a08');
        /* 레이더 스캔 */
        g.save();
        g.globalAlpha = 0.13;
        g.strokeStyle = '#ffd166'; g.lineWidth = 1;
        var R = Math.min(W, HH) * 0.46;
        for (var i = 1; i <= 3; i++) { g.beginPath(); g.arc(W / 2, HH / 2, R * i / 3, 0, Math.PI * 2); g.stroke(); }
        g.beginPath(); g.moveTo(W / 2 - R, HH / 2); g.lineTo(W / 2 + R, HH / 2);
        g.moveTo(W / 2, HH / 2 - R); g.lineTo(W / 2, HH / 2 + R); g.stroke();
        var sw = (t * 1.5) % (Math.PI * 2);
        var sg = g.createLinearGradient(W / 2, HH / 2, W / 2 + Math.cos(sw) * R, HH / 2 + Math.sin(sw) * R);
        sg.addColorStop(0, 'rgba(255,209,102,.6)');
        sg.addColorStop(1, 'rgba(255,209,102,0)');
        g.globalAlpha = 0.5;
        g.fillStyle = sg;
        g.beginPath(); g.moveTo(W / 2, HH / 2);
        g.arc(W / 2, HH / 2, R, sw - 0.5, sw); g.closePath(); g.fill();
        g.restore();

        for (var j = 0; j < targets.length; j++) {
          var T = targets[j];
          var lifeK = 1 - T.ttl / T.life;
          var blink = 0.6 + 0.4 * Math.sin(t * 13 + T.ph);
          var col = T.type === 'gold' ? '#ffd166' : (T.type === 'bomb' ? '#ff5f7e' : '#7ff3ff');
          var rad = T.r * (0.55 + 0.45 * Math.min(1, lifeK * 2.2));
          g.globalAlpha = U.clamp(blink * (0.4 + lifeK * 0.6) + 0.25, 0, 1);
          glow(g, col, 14, function () {
            ring(g, T.x, T.y, rad, col, 2.2);
          });
          ring(g, T.x, T.y, rad * 0.66, col, 1.2, 0.9);
          ring(g, T.x, T.y, rad * 0.3, col, 1, 0.75);
          g.globalAlpha = 1;
          if (T.type === 'bomb') {
            g.strokeStyle = '#ff8fa4'; g.lineWidth = 2.2;
            var q = rad * 0.34;
            g.beginPath();
            g.moveTo(T.x - q, T.y - q); g.lineTo(T.x + q, T.y + q);
            g.moveTo(T.x + q, T.y - q); g.lineTo(T.x - q, T.y + q);
            g.stroke();
          } else if (T.type === 'gold') {
            g.fillStyle = '#fff3c9';
            g.beginPath();
            for (var k = 0; k < 5; k++) {
              var a1 = -Math.PI / 2 + k * Math.PI * 4 / 5;
              var a2 = a1 + Math.PI * 2 / 5;
              g.lineTo(T.x + Math.cos(a1) * rad * 0.5, T.y + Math.sin(a1) * rad * 0.5);
              g.lineTo(T.x + Math.cos(a2) * rad * 0.22, T.y + Math.sin(a2) * rad * 0.22);
            }
            g.closePath(); g.fill();
          }
          /* 수명 게이지 */
          g.strokeStyle = col; g.globalAlpha = 0.55; g.lineWidth = 1;
          g.beginPath();
          g.arc(T.x, T.y, rad + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - T.ttl / T.life));
          g.stroke();
          g.globalAlpha = 1;
        }

        /* 조준 크로스헤어 (키보드/마우스) */
        g.globalAlpha = showCross ? 0.9 : 0.28;
        g.strokeStyle = '#ffe9a8'; g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(cx - 13, cy); g.lineTo(cx - 4, cy);
        g.moveTo(cx + 4, cy); g.lineTo(cx + 13, cy);
        g.moveTo(cx, cy - 13); g.lineTo(cx, cy - 4);
        g.moveTo(cx, cy + 4); g.lineTo(cx, cy + 13);
        g.stroke();
        g.globalAlpha = 1;
      },
      down: function (p) {
        cx = p.x; cy = p.y; showCross = true;
        if (!resolve(p.x, p.y, 6)) { H.sfx('click'); H.spark(p.x, p.y, 'rgba(255,255,255,.5)', 3, { speedMax: S * 0.2 }); }
      },
      move: function (p) { if (p.down) { cx = p.x; cy = p.y; showCross = true; } },
      up: function () { },
      key: function (code, on) {
        if (code === 'ArrowLeft' || code === 'KeyA') kx = on ? -1 : 0;
        else if (code === 'ArrowRight' || code === 'KeyD') kx = on ? 1 : 0;
        else if (code === 'ArrowUp' || code === 'KeyW') ky = on ? -1 : 0;
        else if (code === 'ArrowDown' || code === 'KeyS') ky = on ? 1 : 0;
        else if (on && (code === 'Space' || code === 'Enter')) {
          showCross = true;
          if (!resolve(cx, cy, 8)) H.sfx('click');
        }
      },
      resize: function (nw, nh) {
        cx = U.clamp(cx * (nw / W), 8, nw - 8); cy = U.clamp(cy * (nh / HH), 8, nh - 8);
        W = nw; HH = nh; S = Math.min(W, HH);
      },
      progress: function () {
        return { cur: Math.min(hits, goal), total: goal, text: '명중 ' + hits + ' / ' + goal, ico: '🎯' };
      },
      isDone: function () { return hits >= goal; },
      debug: function () {
        return {
          targets: targets.map(function (T) { return { x: Math.round(T.x), y: Math.round(T.y), r: Math.round(T.r), type: T.type }; }),
          hits: hits, cross: [Math.round(cx), Math.round(cy)]
        };
      }
    };
    return api;
  }

  /* ============================================================
     ③ 🧱 에너지 바운스 (BOUNCE)
     ============================================================ */
  function BounceArena(H) {
    var W = H.W, HH = H.H, S = Math.min(W, HH);
    var blocks = [], paddles = null, ball = null, broken = 0, goal = H.goal, t = 0;
    var pw, ph, bx, by, br, stuck = true, launchT = 0, kL = 0, kR = 0;
    var ballSpeed = 0;

    function build() {
      blocks = [];
      var cols = 5, rows = 2;
      var bw = (W * 0.86 - (cols - 1) * 6) / cols;
      var bh = Math.max(14, Math.min(HH * 0.045, 26));
      var x0 = (W - (W * 0.86)) / 2, y0 = HH * 0.1;
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          blocks.push({ x: x0 + c * (bw + 6), y: y0 + r * (bh + 7), w: bw, h: bh, on: true, hit: 0 });
        }
      }
      for (var q2 = 0; q2 < blocks.length; q2++) if (q2 < broken) blocks[q2].on = false;
      pw = U.clamp(W * 0.27, 62, 168);
      ph = Math.max(10, Math.min(15, HH * 0.022));
      bx = W / 2; by = HH - ph - Math.max(22, HH * 0.07) - 24;
      br = Math.max(6, S * 0.016);
      ballSpeed = Math.min(900, Math.max(320, S * 1.45)) * (1 + H.diff * 0.22);
      stuck = true; launchT = 0.55;
      ball = { x: bx, y: by, vx: 0, vy: 0, px: bx, py: by };
      paddles = { x: W / 2 };
    }

    function resetBall() {
      stuck = true; launchT = 0.55;
      ball.vx = 0; ball.vy = 0;
      ball.x = paddles.x; ball.y = HH - ph - Math.max(22, HH * 0.07) - br - 2;
      ball.px = ball.x; ball.py = ball.y;
    }
    function launch() {
      if (!stuck) return;
      stuck = false;
      var a = -Math.PI / 2 + (H.rnd() - 0.5) * 0.7;
      ball.vx = Math.cos(a) * ballSpeed;
      ball.vy = Math.sin(a) * ballSpeed;
      H.sfx('power');
    }
    function paddleY() { return HH - ph - Math.max(22, HH * 0.07); }

    var api = {
      key: 'bounce',
      enter: function () { build(); },
      update: function (dt) {
        t += dt;
        var py0 = paddleY();
        if (kL || kR) paddles.x = U.clamp(paddles.x + (kR - kL) * W * 0.95 * dt, pw / 2, W - pw / 2);
        if (stuck) {
          launchT -= dt;
          ball.x = U.lerp(ball.x, paddles.x, 1 - Math.pow(0.0001, dt));
          ball.y = py0 - br - 2;
          ball.px = ball.x; ball.py = ball.y;
          if (launchT <= 0) launch();
          for (var q = 0; q < blocks.length; q++) blocks[q].hit = Math.max(0, blocks[q].hit - dt * 4);
          return;
        }
        /* 서브스텝 이동 */
        var total = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy) * dt;
        var steps = Math.max(1, Math.ceil(total / Math.max(3, br * 0.5)));
        var sdt = dt / steps;
        for (var s = 0; s < steps; s++) {
          ball.px = ball.x; ball.py = ball.y;
          ball.x += ball.vx * sdt; ball.y += ball.vy * sdt;
          if (ball.x < br) { ball.x = br; ball.vx = Math.abs(ball.vx); H.sfx('bounce'); }
          if (ball.x > W - br) { ball.x = W - br; ball.vx = -Math.abs(ball.vx); H.sfx('bounce'); }
          if (ball.y < br) { ball.y = br; ball.vy = Math.abs(ball.vy); H.sfx('bounce'); }
          /* 패들 */
          if (ball.vy > 0 && ball.y + br >= py0 && ball.y - br < py0 + ph && ball.x > paddles.x - pw / 2 - br && ball.x < paddles.x + pw / 2 + br) {
            ball.y = py0 - br;
            ball.vy = -Math.abs(ball.vy);
            var off = U.clamp((ball.x - paddles.x) / (pw / 2), -1, 1);
            var sp = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
            var ang = -Math.PI / 2 + off * 0.95;
            ball.vx = Math.cos(ang) * Math.min(sp * 1.015, ballSpeed * 1.35);
            ball.vy = Math.sin(ang) * Math.min(sp * 1.015, ballSpeed * 1.35);
            ball.vy = -Math.abs(ball.vy);
            H.sfx('bounce');
            H.spark(ball.x, py0, '#5affc8', 5, { speedMax: S * 0.3, grav: 120 });
          }
          /* 블록 */
          for (var i = 0; i < blocks.length; i++) {
            var b = blocks[i];
            if (!b.on) continue;
            var nx = U.clamp(ball.x, b.x, b.x + b.w);
            var ny = U.clamp(ball.y, b.y, b.y + b.h);
            if ((ball.x - nx) * (ball.x - nx) + (ball.y - ny) * (ball.y - ny) <= br * br) {
              b.on = false; broken++;
              b.hit = 1;
              H.addScore(70, '+', b.x + b.w / 2, b.y + b.h / 2, '#5affc8');
              H.streakUp(1);
              H.sfx('brick');
              H.shake(3, 0.1);
              H.spark(b.x + b.w / 2, b.y + b.h / 2, '#5affc8', 10, { speedMax: S * 0.5 });
              if (ball.y < b.y + b.h / 2 && ball.vy > 0) ball.vy = -Math.abs(ball.vy);
              else if (ball.y > b.y + b.h / 2 && ball.vy < 0) ball.vy = Math.abs(ball.vy);
              else ball.vx = -ball.vx;
              break;
            }
          }
        }
        if (ball.y - br > HH + 10) {
          H.penalty(1.5, '놓쳤다! −1.5s');
          H.shake(6, 0.2);
          H.sfx('drop');
          H.spark(ball.x, HH - 4, '#ff5f7e', 10, { speedMax: S * 0.4, grav: -200 });
          resetBall();
        }
        for (var m = 0; m < blocks.length; m++) if (blocks[m].hit > 0) blocks[m].hit = Math.max(0, blocks[m].hit - dt * 3);
        if (broken >= goal) api.done = true;
      },
      draw: function (g) {
        arenaBg(g, W, HH, t, '#04231a');
        var py0 = paddleY();
        /* 블록 */
        for (var i = 0; i < blocks.length; i++) {
          var b = blocks[i];
          if (!b.on) continue;
          var hk = b.hit;
          g.globalAlpha = 1;
          var grd = g.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
          grd.addColorStop(0, 'rgba(90,255,200,' + (0.9 + hk) + ')');
          grd.addColorStop(1, 'rgba(30,180,150,.55)');
          glow(g, '#5affc8', 11 + hk * 10, function () {
            g.fillStyle = grd;
            rr(g, b.x, b.y, b.w, b.h, 5); g.fill();
          });
          g.strokeStyle = 'rgba(220,255,245,.75)'; g.lineWidth = 1;
          rr(g, b.x + 1, b.y + 1, b.w - 2, b.h - 2, 4); g.stroke();
          /* 코어 라인 */
          g.globalAlpha = 0.55;
          g.strokeStyle = '#eafff8';
          g.beginPath(); g.moveTo(b.x + b.w * 0.25, b.y + b.h / 2); g.lineTo(b.x + b.w * 0.75, b.y + b.h / 2); g.stroke();
          g.globalAlpha = 1;
        }
        /* 공 잔상 */
        g.globalCompositeOperation = 'lighter';
        for (var k = 3; k >= 1; k--) {
          var a = k * 0.09;
          dot(g, U.lerp(ball.x, ball.px, k * 0.22), U.lerp(ball.y, ball.py, k * 0.22), br * (1 - k * 0.13), 'rgba(127,243,255,' + a + ')');
        }
        dot(g, ball.x, ball.y, br * 2.1, 'rgba(90,255,200,.18)');
        g.globalCompositeOperation = 'source-over';
        glow(g, '#eafff8', 16, function () { dot(g, ball.x, ball.y, br, '#eaffff'); });
        dot(g, ball.x, ball.y, br * 0.5, '#ffffff');

        /* 패들 */
        var px0 = U.clamp(paddles.x, pw / 2, W - pw / 2);
        g.globalAlpha = 1;
        glow(g, '#5affc8', 16, function () {
          var pg = g.createLinearGradient(0, py0, 0, py0 + ph);
          pg.addColorStop(0, '#c8fff0'); pg.addColorStop(0.5, '#5affc8'); pg.addColorStop(1, '#1f9c7d');
          g.fillStyle = pg;
          rr(g, px0 - pw / 2, py0, pw, ph, ph / 2); g.fill();
        });
        /* 하단 위험선 */
        g.globalAlpha = 0.35;
        g.strokeStyle = '#ff5f7e'; g.lineWidth = 1;
        g.setLineDash([7, 7]);
        g.beginPath(); g.moveTo(0, HH - 8); g.lineTo(W, HH - 8); g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
      },
      down: function (p) { paddles.x = U.clamp(p.x, pw / 2, W - pw / 2); launch(); },
      move: function (p) { if (p.down) { paddles.x = U.clamp(p.x, pw / 2, W - pw / 2); } },
      up: function () { },
      key: function (code, on) {
        if (code === 'ArrowLeft' || code === 'KeyA') kL = on ? 1 : 0;
        else if (code === 'ArrowRight' || code === 'KeyD') kR = on ? 1 : 0;
        else if (on && (code === 'Space' || code === 'Enter')) launch();
      },
      resize: function (nw, nh) { W = nw; HH = nh; S = Math.min(W, HH); build(); },
      progress: function () {
        return { cur: Math.min(broken, goal), total: goal, text: '코어 블록 ' + broken + ' / ' + goal, ico: '🧱' };
      },
      isDone: function () { return broken >= goal; },
      debug: function () { return { broken: broken, stuck: stuck, ball: [Math.round(ball.x), Math.round(ball.y)], paddle: Math.round(paddles.x) }; }
    };
    return api;
  }

  /* ============================================================
     ④ 🎵 리듬 펄스 (PULSE)
     ============================================================ */
  function PulseArena(H) {
    var W = H.W, HH = H.H, S = Math.min(W, HH);
    var laneX = [0, 0, 0], judgeY = HH * 0.8, fallT, pxS;
    var notes = [], combo = 0, bestCombo = 0, goal = H.goal, t = 0;
    var beatT = 0, beatIdx = 0, beatPulse = 0, laneFlash = [0, 0, 0], hitFx = [];
    var BPM = 132, BT = 60 / 132;
    var LANE_COL = ['#7ff3ff', '#ff56d1', '#5affc8'];

    function layout() {
      judgeY = HH * 0.8;
      fallT = Math.max(1.1, 2.05 - 0.32 * H.diff);
      pxS = (judgeY + 34) / fallT;
      for (var i = 0; i < 3; i++) laneX[i] = W * (0.5 + (i - 1) * 0.265);
    }
    layout();

    function laneAt(x) {
      var d0 = Math.abs(x - laneX[0]), d1 = Math.abs(x - laneX[1]), d2 = Math.abs(x - laneX[2]);
      return (d0 < d1 && d0 < d2) ? 0 : (d1 < d2 ? 1 : 2);
    }
    function spawnBeat() {
      var chance = 0.58 + 0.22 * H.diff;
      if (beatIdx % 4 === 0) chance = 1;
      if (H.rnd() > chance) return;
      var lane = Math.floor(H.rnd() * 3);
      notes.push({ lane: lane, y: -34, hit: false, dead: false, ph: H.rnd() * 6.28 });
      if (H.diff > 0.45 && H.rnd() < 0.16) {
        var l2 = (lane + 1 + Math.floor(H.rnd() * 2)) % 3;
        notes.push({ lane: l2, y: -34, hit: false, dead: false, ph: H.rnd() * 6.28 });
      }
    }
    function judge(lane) {
      laneFlash[lane] = 1;
      var best = null, bestD = 1e9;
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.hit || n.dead || n.lane !== lane) continue;
        var d = Math.abs(n.y - judgeY);
        if (d < bestD) { bestD = d; best = n; }
      }
      if (!best || bestD > HH * 0.15) { H.sfx('click'); H.spark(laneX[lane], judgeY, 'rgba(255,255,255,.35)', 3, { speedMax: S * 0.2, grav: 0 }); return; }
      best.hit = true; best.dead = true;
      var err = bestD / pxS;
      var grade, base, col;
      if (err <= 0.062) { grade = 'PERFECT'; base = 110; col = '#ffe9a8'; }
      else if (err <= 0.13) { grade = 'GREAT'; base = 70; col = '#7ff3ff'; }
      else { grade = 'GOOD'; base = 38; col = '#9fb6d6'; }
      combo++;
      if (combo > bestCombo) bestCombo = combo;
      H.streakUp(grade === 'PERFECT' ? 1.2 : 0.8);
      H.addScore(base, '', laneX[lane], judgeY - 26, col);
      H.popup(laneX[lane], judgeY - 46, grade, col, grade === 'PERFECT' ? 15 : 12);
      H.sfx('hit', grade === 'PERFECT' ? 'perfect' : (grade === 'GREAT' ? 'great' : 'good'));
      hitFx.push({ x: laneX[lane], y: judgeY, col: col, life: 0, ttl: 0.35 });
      H.spark(laneX[lane], judgeY, col, grade === 'PERFECT' ? 12 : 6, { speedMax: S * 0.55, grav: 40 });
      if (combo >= goal) api.done = true;
    }

    var api = {
      key: 'pulse',
      enter: function () { notes = []; combo = 0; bestCombo = 0; beatT = 0; beatIdx = 0; layout(); },
      update: function (dt) {
        t += dt;
        beatPulse = Math.max(0, beatPulse - dt * 3.2);
        for (var f = 0; f < 3; f++) laneFlash[f] = Math.max(0, laneFlash[f] - dt * 4);
        beatT += dt;
        var guard = 0;
        while (beatT >= BT && guard++ < 8) { beatT -= BT; beatIdx++; beatPulse = 1; spawnBeat(); }
        for (var i = notes.length - 1; i >= 0; i--) {
          var n = notes[i];
          if (n.dead) { notes.splice(i, 1); continue; }
          n.y += pxS * dt;
          if (n.y > judgeY + HH * 0.13) {
            notes.splice(i, 1);
            combo = 0;
            H.streakBreak();
            H.popup(laneX[n.lane], judgeY + 14, 'MISS', '#ff5f7e', 13);
            H.penalty(0.22, 'MISS −0.22s');
            H.sfx('hit', 'miss');
          }
        }
        for (var k = hitFx.length - 1; k >= 0; k--) {
          hitFx[k].life += dt;
          if (hitFx[k].life >= hitFx[k].ttl) hitFx.splice(k, 1);
        }
      },
      draw: function (g) {
        arenaBg(g, W, HH, t, '#220a1e');
        /* 레인 */
        for (var i = 0; i < 3; i++) {
          var x = laneX[i], w = W * 0.235;
          var lg = g.createLinearGradient(0, 0, 0, HH);
          lg.addColorStop(0, 'rgba(10,14,30,0)');
          lg.addColorStop(0.65, 'rgba(10,14,30,.55)');
          lg.addColorStop(1, 'rgba(6,8,18,.8)');
          g.fillStyle = lg;
          g.fillRect(x - w / 2, 0, w, HH);
          g.globalAlpha = 0.18 + laneFlash[i] * 0.5 + beatPulse * 0.06;
          g.strokeStyle = LANE_COL[i]; g.lineWidth = 1.4;
          g.beginPath(); g.moveTo(x - w / 2, 0); g.lineTo(x - w / 2, HH); g.stroke();
          g.beginPath(); g.moveTo(x + w / 2, 0); g.lineTo(x + w / 2, HH); g.stroke();
          g.globalAlpha = 1;
          /* 패드 */
          g.globalAlpha = 0.1 + laneFlash[i] * 0.45;
          g.fillStyle = LANE_COL[i];
          rr(g, x - w / 2 + 3, HH * 0.925, w - 6, HH * 0.055, 10); g.fill();
          g.globalAlpha = 1;
          g.globalAlpha = 0.5;
          g.strokeStyle = LANE_COL[i]; g.lineWidth = 1;
          rr(g, x - w / 2 + 3, HH * 0.925, w - 6, HH * 0.055, 10); g.stroke();
          g.globalAlpha = 0.75;
          g.fillStyle = LANE_COL[i];
          g.font = '900 ' + Math.round(Math.min(W, HH) * 0.028) + 'px ' + FONT;
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(['A', 'S', 'D'][i], x, HH * 0.9525);
          g.textBaseline = 'alphabetic';
          g.globalAlpha = 1;
        }
        /* 판정선 */
        glow(g, '#ffd166', 14, function () {
          g.strokeStyle = 'rgba(255,233,168,' + (0.55 + beatPulse * 0.4) + ')';
          g.lineWidth = 2 + beatPulse * 2;
          g.beginPath(); g.moveTo(W * 0.05, judgeY); g.lineTo(W * 0.95, judgeY); g.stroke();
        });
        g.globalAlpha = 0.25 + beatPulse * 0.3;
        g.fillStyle = '#ffd166';
        g.fillRect(0, judgeY - 1, W, 2);
        g.globalAlpha = 1;
        /* 히트 파동 */
        for (var f = 0; f < hitFx.length; f++) {
          var fx = hitFx[f], k = 1 - fx.life / fx.ttl;
          g.globalAlpha = k * 0.8;
          ring(g, fx.x, fx.y, 10 + (1 - k) * S * 0.14, fx.col, 2.4 * k + 0.6);
          g.globalAlpha = 1;
        }
        /* 노트 */
        g.globalCompositeOperation = 'lighter';
        for (var n = 0; n < notes.length; n++) {
          var N = notes[n];
          var col = LANE_COL[N.lane], nw = W * 0.132, nh = Math.max(11, HH * 0.02);
          var pulse = 1 + 0.08 * Math.sin(t * 12 + N.ph);
          g.globalAlpha = 0.9;
          glow(g, col, 14, function () {
            g.fillStyle = col;
            rr(g, laneX[N.lane] - nw / 2 * pulse, N.y - nh / 2, nw * pulse, nh, nh / 2); g.fill();
          });
          g.globalAlpha = 0.85;
          g.fillStyle = 'rgba(255,255,255,.85)';
          rr(g, laneX[N.lane] - nw / 2 * pulse + 4, N.y - nh * 0.16, nw * pulse - 8, nh * 0.34, 2); g.fill();
          g.globalAlpha = 1;
        }
        g.globalCompositeOperation = 'source-over';
        /* 콤보 숫자 */
        if (combo > 1) {
          g.save();
          g.textAlign = 'center';
          g.globalAlpha = 0.9;
          g.font = '900 ' + Math.round(Math.min(W * 0.12, 44)) + 'px ' + FONT;
          g.fillStyle = '#ffe9a8';
          glow(g, '#ffd166', 16, function () { g.fillText(String(combo), W / 2, HH * 0.34); });
          g.globalAlpha = 0.65;
          g.font = '800 10px ' + FONT;
          g.fillStyle = '#9fb6d6';
          g.fillText('COMBO', W / 2, HH * 0.34 + 14);
          g.restore();
        }
      },
      down: function (p) { judge(laneAt(p.x)); },
      move: function () { },
      up: function () { },
      key: function (code, on) {
        if (!on) return;
        if (code === 'KeyA' || code === 'ArrowLeft') judge(0);
        else if (code === 'KeyS' || code === 'ArrowDown') judge(1);
        else if (code === 'KeyD' || code === 'ArrowRight') judge(2);
      },
      resize: function (nw, nh) { W = nw; HH = nh; S = Math.min(W, HH); layout(); },
      progress: function () {
        return { cur: Math.min(combo, goal), total: goal, text: '콤보 ' + combo + ' / ' + goal, ico: '🎵' };
      },
      isDone: function () { return combo >= goal; },
      debug: function () {
        return {
          notes: notes.length, combo: combo, best: bestCombo, beatIdx: beatIdx,
          judgeY: Math.round(judgeY), laneX: laneX.map(function (v) { return Math.round(v); }),
          list: notes.map(function (n) { return { lane: n.lane, y: Math.round(n.y) }; })
        };
      }
    };
    return api;
  }

  /* ============================================================
     ⑤ 🐍 스파크 체인 (CHAIN)
     ============================================================ */
  function ChainArena(H) {
    var W = H.W, HH = H.H, S = Math.min(W, HH);
    var cell, cols, rows, ox, oy;
    var snake = [], dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 };
    var tickT = 0, tickInt = 0.148, orbs = [], orbSeq = 1, eaten = 0, goal = H.goal, t = 0;
    var swipe = null, kq = [];

    function layout() {
      cell = Math.max(15, Math.round(S / 13));
      cols = Math.max(7, Math.floor(W * 0.92 / cell));
      rows = Math.max(8, Math.floor(HH * 0.9 / cell));
      ox = (W - cols * cell) / 2;
      oy = (HH - rows * cell) / 2;
      tickInt = Math.max(0.085, 0.152 - 0.03 * H.diff);
    }
    function occupied(c, r) {
      for (var i = 0; i < snake.length; i++) if (snake[i].c === c && snake[i].r === r) return true;
      for (var j = 0; j < orbs.length; j++) if (orbs[j].c === c && orbs[j].r === r) return true;
      return false;
    }
    function freeCell() {
      for (var k = 0; k < 300; k++) {
        var c = Math.floor(H.rnd() * cols), r = Math.floor(H.rnd() * rows);
        if (!occupied(c, r) && Math.abs(c - snake[snake.length - 1].c) + Math.abs(r - snake[snake.length - 1].r) > 2) return { c: c, r: r };
      }
      return { c: 1, r: 1 };
    }
    function resetSnake() {
      var cc = Math.floor(cols / 2), cr = Math.floor(rows / 2);
      snake = [{ c: cc - 2, r: cr }, { c: cc - 1, r: cr }, { c: cc, r: cr }];
      dir = { x: 1, y: 0 }; nextDir = { x: 1, y: 0 }; tickT = 0;
    }
    function fillOrbs() {
      while (orbs.length < 4) {
        var f = freeCell();
        orbs.push({ c: f.c, r: f.r, n: orbSeq++ });
      }
    }
    function activeOrb() {
      var best = null;
      for (var i = 0; i < orbs.length; i++) if (!best || orbs[i].n < best.n) best = orbs[i];
      return best;
    }
    function step() {
      if (kq.length) { var k = kq.shift(); turn(k); }
      if (nextDir.x !== -dir.x || nextDir.y !== -dir.y) dir = nextDir;
      var head = snake[snake.length - 1];
      var nc = head.c + dir.x, nr = head.r + dir.y;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) {
        H.penalty(1.2, '벽 충돌! −1.2s');
        H.streakBreak(); H.shake(9, 0.24); H.sfx('stone');
        H.spark(ox + head.c * cell + cell / 2, oy + head.r * cell + cell / 2, '#ff5f7e', 14, { speedMax: S * 0.5 });
        resetSnake(); return;
      }
      for (var i = 0; i < snake.length - 1; i++) {
        if (snake[i].c === nc && snake[i].r === nr) {
          H.penalty(1.2, '꼬리 충돌! −1.2s');
          H.streakBreak(); H.shake(9, 0.24); H.sfx('stone');
          H.spark(ox + nc * cell + cell / 2, oy + nr * cell + cell / 2, '#ff5f7e', 14, { speedMax: S * 0.5 });
          resetSnake(); return;
        }
      }
      var hitOrb = null, hitIdx = -1;
      for (var j = 0; j < orbs.length; j++) if (orbs[j].c === nc && orbs[j].r === nr) { hitOrb = orbs[j]; hitIdx = j; }
      var act = activeOrb();
      snake.push({ c: nc, r: nr });
      if (hitOrb) {
        if (act && hitOrb.n === act.n) {
          orbs.splice(hitIdx, 1);
          eaten++;
          H.addScore(85, '+', ox + nc * cell + cell / 2, oy + nr * cell + cell / 2, '#b18cff');
          H.streakUp(1.3);
          H.sfx('combo', Math.min(8, eaten));
          H.spark(ox + nc * cell + cell / 2, oy + nr * cell + cell / 2, '#d6c2ff', 12, { speedMax: S * 0.5 });
          H.ring(ox + nc * cell + cell / 2, oy + nr * cell + cell / 2, '#b18cff', cell * 1.8, 0.4);
          snake.push({ c: nc, r: nr });   /* 몸길이 +1 */
          fillOrbs();
          if (eaten >= goal) api.done = true;
        } else {
          H.penalty(0.8, '순서가 아니야! −0.8s');
          H.streakBreak();
          H.sfx('invalid');
          H.popup(ox + nc * cell + cell / 2, oy + nr * cell, '순서!', '#ff8fa4', 12);
        }
      } else {
        snake.shift();
      }
      if (orbs.length < 2) fillOrbs();
    }
    function turn(d) {
      if (d.x === -dir.x && d.y === -dir.y) return;
      if (d.x === dir.x && d.y === dir.y) return;
      nextDir = d;
    }

    var api = {
      key: 'chain',
      enter: function () {
        layout(); orbs = []; orbSeq = 1; eaten = 0; kq = [];
        resetSnake(); fillOrbs();
      },
      update: function (dt) {
        t += dt;
        if (kq.length > 1) kq.length = 1;
        tickT += dt;
        var guard = 0;
        while (tickT >= tickInt && guard++ < 4) { tickT -= tickInt; step(); if (kq.length === 0) break; }
        if (tickT >= tickInt) tickT = tickInt * 0.99;
      },
      draw: function (g) {
        arenaBg(g, W, HH, t, '#170c2e');
        /* 전장 */
        g.globalAlpha = 0.16;
        g.strokeStyle = '#9b6bff'; g.lineWidth = 1;
        g.strokeRect(ox, oy, cols * cell, rows * cell);
        g.globalAlpha = 1;
        for (var c = 0; c <= cols; c++) {
          g.globalAlpha = c % 2 ? 0.05 : 0.028;
          g.strokeStyle = '#c7a7ff';
          g.beginPath(); g.moveTo(ox + c * cell, oy); g.lineTo(ox + c * cell, oy + rows * cell); g.stroke();
        }
        for (var r = 0; r <= rows; r++) {
          g.globalAlpha = r % 2 ? 0.05 : 0.028;
          g.beginPath(); g.moveTo(ox, oy + r * cell); g.lineTo(ox + cols * cell, oy + r * cell); g.stroke();
        }
        g.globalAlpha = 1;

        /* 오브 */
        var act = activeOrb();
        for (var j = 0; j < orbs.length; j++) {
          var o = orbs[j];
          var ocx = ox + o.c * cell + cell / 2, ocy = oy + o.r * cell + cell / 2;
          var isAct = act && o.n === act.n;
          var rad = cell * (isAct ? 0.34 : 0.26) * (1 + 0.1 * Math.sin(t * 5 + o.n));
          g.globalCompositeOperation = 'lighter';
          dot(g, ocx, ocy, rad * 2.4, isAct ? 'rgba(177,140,255,.22)' : 'rgba(120,100,190,.1)');
          g.globalCompositeOperation = 'source-over';
          glow(g, isAct ? '#d6c2ff' : '#7a63b8', isAct ? 14 : 5, function () {
            dot(g, ocx, ocy, rad, isAct ? '#e6dcff' : '#8f7cc4');
          });
          g.globalAlpha = isAct ? 0.95 : 0.5;
          g.fillStyle = '#241546';
          g.font = '900 ' + Math.round(cell * 0.32) + 'px ' + FONT;
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(String(o.n), ocx, ocy + 1);
          g.globalAlpha = 1;
        }

        /* 뱀 */
        var k = U.clamp(tickT / tickInt, 0, 1);
        for (var i = snake.length - 1; i >= 0; i--) {
          var s = snake[i];
          var prev = i > 0 ? snake[i - 1] : s;
          var gx = U.lerp(s.c, prev.c, k), gy = U.lerp(s.r, prev.r, k);
          var sx = ox + gx * cell + cell / 2, sy = oy + gy * cell + cell / 2;
          var head = i === snake.length - 1;
          var mix = i / Math.max(1, snake.length - 1);
          var size = cell * (head ? 0.46 : 0.4 - mix * 0.1);
          var col = head ? '#e9deff' : ('rgba(' + Math.round(200 - mix * 70) + ',' + Math.round(150 - mix * 60) + ',255,' + (0.95 - mix * 0.5) + ')');
          g.globalCompositeOperation = 'lighter';
          dot(g, sx, sy, size * 1.5, 'rgba(155,107,255,.12)');
          g.globalCompositeOperation = 'source-over';
          glow(g, '#b18cff', head ? 16 : 6, function () {
            g.fillStyle = col;
            rr(g, sx - size / 2, sy - size / 2, size, size, size * 0.34); g.fill();
          });
          if (head) {
            g.fillStyle = '#2a1250';
            dot(g, sx - size * 0.16, sy - size * 0.08, size * 0.1, '#2a1250');
            dot(g, sx + size * 0.16, sy - size * 0.08, size * 0.1, '#2a1250');
          }
        }
      },
      down: function (p) { swipe = { x: p.x, y: p.y }; },
      move: function (p) {
        if (!swipe || !p.down) return;
        var dx = p.x - swipe.x, dy = p.y - swipe.y;
        if (Math.abs(dx) + Math.abs(dy) < cell * 0.55) return;
        if (Math.abs(dx) > Math.abs(dy)) turn({ x: dx > 0 ? 1 : -1, y: 0 });
        else turn({ x: 0, y: dy > 0 ? 1 : -1 });
        swipe = { x: p.x, y: p.y };
      },
      up: function () { swipe = null; },
      key: function (code, on) {
        if (!on) return;
        if (code === 'ArrowLeft' || code === 'KeyA') kq.push({ x: -1, y: 0 });
        else if (code === 'ArrowRight' || code === 'KeyD') kq.push({ x: 1, y: 0 });
        else if (code === 'ArrowUp' || code === 'KeyW') kq.push({ x: 0, y: -1 });
        else if (code === 'ArrowDown' || code === 'KeyS') kq.push({ x: 0, y: 1 });
      },
      resize: function (nw, nh) { W = nw; HH = nh; S = Math.min(W, HH); layout(); },
      progress: function () {
        return { cur: Math.min(eaten, goal), total: goal, text: '오브 ' + eaten + ' / ' + goal, ico: '🐍' };
      },
      isDone: function () { return eaten >= goal; },
      debug: function () {
        var head = snake[snake.length - 1];
        return {
          eaten: eaten, orbs: orbs.length, len: snake.length, dir: dir.x + ',' + dir.y,
          cell: cell, ox: Math.round(ox), oy: Math.round(oy),
          head: { c: head.c, r: head.r },
          list: orbs.map(function (o) { return { c: o.c, r: o.r, n: o.n }; })
        };
      }
    };
    return api;
  }

  /* ============================================================
     ⑥ 👑 파이널 코어 보스 (BOSS)
     ============================================================ */
  function BossArena(H) {
    var W = H.W, HH = H.H, S = Math.min(W, HH);
    var boss, pl, shots, bullets, t = 0, fireT = 0, atkT = 0, atkN = 0, kL = 0, kR = 0, pt = 0;
    var hitFx = [], coreFlash = 0;

    function setup() {
      boss = {
        x: W / 2, y: HH * 0.3, r: Math.max(30, S * 0.125),
        hp: 140, max: 140, gapA: Math.PI / 2, open: 0.55, rot: 0.6, bob: 0
      };
      pl = { x: W / 2, y: HH * 0.86, r: Math.max(7, S * 0.02), hit: 0 };
      shots = []; bullets = []; hitFx = [];
      fireT = 0; atkT = 1.1; atkN = 0; coreFlash = 0;
    }
    setup();

    function shieldHalf() {
      /* 열렸다 닫혔다: 0.42rad ~ 1.02rad (반각 아님, 전체 폭) */
      var k = 0.5 + 0.5 * Math.sin(t * 1.35 + boss.rot);
      return 0.16 + 0.28 * k;   /* 빈틈 반각(rad) */
    }
    function fire() {
      var ang = Math.atan2(boss.y - pl.y, boss.x - pl.x);
      shots.push({ x: pl.x, y: pl.y - 10, vx: Math.cos(ang) * S * 1.5, vy: Math.sin(ang) * S * 1.5, life: 0 });
      H.sfx('zap');
    }
    function attack() {
      atkN++;
      var ring = 10 + Math.round(H.diff * 6);
      var sp = S * (0.19 + 0.1 * H.diff);
      var off = H.rnd() * Math.PI * 2;
      for (var i = 0; i < ring; i++) {
        var a = off + i * Math.PI * 2 / ring;
        bullets.push({ x: boss.x, y: boss.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: Math.max(3, S * 0.009), k: 0 });
      }
      if (atkN % 2 === 0) {
        var ba = Math.atan2(pl.y - boss.y, pl.x - boss.x);
        for (var j = -1; j <= 1; j++) {
          var aa = ba + j * 0.26;
          bullets.push({ x: boss.x, y: boss.y, vx: Math.cos(aa) * sp * 1.5, vy: Math.sin(aa) * sp * 1.5, r: Math.max(3, S * 0.0085), k: 0, hot: true });
        }
      }
      H.sfx('laser');
      H.ring(boss.x, boss.y, '#ff9f5a', boss.r * 2.4, 0.4);
    }

    var api = {
      key: 'boss',
      enter: function () { setup(); },
      update: function (dt) {
        t += dt;
        boss.bob = Math.sin(t * 1.1) * HH * 0.012;
        boss.gapA = Math.PI / 2 + Math.sin(t * 1.15) * 1.05 + Math.sin(t * 0.37) * 0.45;
        /* 플레이어 */
        if (kL || kR) pl.x = U.clamp(pl.x + (kR - kL) * W * 0.95 * dt, pl.r + 6, W - pl.r - 6);
        else if (pl.tx != null) pl.x = U.lerp(pl.x, U.clamp(pl.tx, pl.r + 6, W - pl.r - 6), 1 - Math.pow(0.0001, dt * 1.4));
        pl.y = HH * 0.86;
        pl.hit = Math.max(0, pl.hit - dt * 3.0);
        coreFlash = Math.max(0, coreFlash - dt * 3);

        /* 자동 연사 */
        fireT -= dt;
        if (fireT <= 0) { fireT = 0.12; fire(); }

        /* 탄 */
        for (var i = shots.length - 1; i >= 0; i--) {
          var s = shots[i];
          s.life += dt;
          s.x += s.vx * dt; s.y += s.vy * dt;
          var dx = s.x - boss.x, dy = s.y - boss.y;
          var d = Math.sqrt(dx * dx + dy * dy);
          if (d <= boss.r * 1.02) {
            shots.splice(i, 1);
            var ang = Math.atan2(dy, dx);
            var diff = Math.abs(angDiff(ang, boss.gapA));
            if (diff < shieldHalf()) {
              boss.hp -= 6;
              coreFlash = 1;
              H.addScore(60, '', boss.x, boss.y + boss.r, '#ffd166');
              H.streakUp(0.9);
              H.sfx('hit', 'perfect');
              H.spark(s.x, s.y, '#ffd166', 8, { speedMax: S * 0.55 });
              H.shake(3, 0.08);
              if (boss.hp <= 0) {
                boss.hp = 0;
                api.done = true;
                H.shake(16, 0.5);
                H.sfx('boom', true);
                H.spark(boss.x, boss.y, '#ffd166', 40, { speedMax: S * 0.95 });
              }
            } else {
              H.sfx('bounce');
              H.spark(s.x, s.y, '#8fb6ff', 4, { speedMax: S * 0.3 });
            }
            continue;
          }
          if (s.life > 1.4) shots.splice(i, 1);
        }

        /* 보스 공격 */
        atkT -= dt;
        if (atkT <= 0) {
          atkT = (boss.hp < boss.max * 0.5 ? 1.45 : 1.95) - H.diff * 0.25;
          attack();
        }
        /* 보스 탄 */
        for (var j = bullets.length - 1; j >= 0; j--) {
          var b = bullets[j];
          b.k += dt;
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.x < -S * 0.2 || b.x > W + S * 0.2 || b.y < -S * 0.2 || b.y > HH + S * 0.2) { bullets.splice(j, 1); continue; }
          var pdx = b.x - pl.x, pdy = b.y - pl.y;
          if (Math.sqrt(pdx * pdx + pdy * pdy) < pl.r + b.r) {
            bullets.splice(j, 1);
            pl.hit = 1;
            H.penalty(2, '피격! −2s');
            H.streakBreak();
            H.shake(11, 0.3);
            H.sfx('boom');
            H.spark(pl.x, pl.y, '#ff5f7e', 16, { speedMax: S * 0.7 });
          }
        }
        for (var k = hitFx.length - 1; k >= 0; k--) {
          hitFx[k].life += dt;
          if (hitFx[k].life > hitFx[k].ttl) hitFx.splice(k, 1);
        }
      },
      draw: function (g) {
        arenaBg(g, W, HH, t, '#2a0f06');
        var by = boss.y + boss.bob;
        var half = shieldHalf();

        /* 아레나 링 */
        g.globalAlpha = 0.12;
        for (var q = 1; q <= 3; q++) ring(g, boss.x, by, boss.r * (1.7 + q * 0.55), '#ff9f5a', 1);
        g.globalAlpha = 1;

        /* 코어 */
        var coreCol = coreFlash > 0 ? '#fff3c9' : '#ff9f5a';
        glow(g, coreCol, 26, function () {
          var cg = g.createRadialGradient(boss.x - boss.r * 0.3, by - boss.r * 0.3, boss.r * 0.15, boss.x, by, boss.r);
          cg.addColorStop(0, '#fff0d1');
          cg.addColorStop(0.45, '#ffb066');
          cg.addColorStop(1, '#7a2a08');
          g.fillStyle = cg;
          g.beginPath(); g.arc(boss.x, by, boss.r, 0, Math.PI * 2); g.fill();
        });
        /* 눈동자 — 플레이어를 따라봄 */
        var ea = Math.atan2(pl.y - by, pl.x - boss.x);
        g.fillStyle = '#2a0f06';
        g.beginPath();
        g.ellipse(boss.x + Math.cos(ea) * boss.r * 0.2, by + Math.sin(ea) * boss.r * 0.2, boss.r * 0.34, boss.r * 0.24, ea, 0, Math.PI * 2);
        g.fill();
        dot(g, boss.x + Math.cos(ea) * boss.r * 0.28, by + Math.sin(ea) * boss.r * 0.28, boss.r * 0.1, '#ffe9a8');

        /* 실드 패널 2장 (빈틈 = gapA 중심) */
        for (var s = 0; s < 2; s++) {
          var start = boss.gapA + Math.PI * s + half;
          var end = boss.gapA + Math.PI * (s + 1) - half;
          if (s === 1) { start = boss.gapA + Math.PI + half; end = boss.gapA + Math.PI * 2 - half; }
          g.globalAlpha = 0.9;
          glow(g, '#8fb6ff', 14, function () {
            g.strokeStyle = '#9fc4ff';
            g.lineWidth = Math.max(4, boss.r * 0.16);
            g.lineCap = 'round';
            g.beginPath(); g.arc(boss.x, by, boss.r * 1.16, start, end); g.stroke();
          });
          g.globalAlpha = 0.5;
          g.strokeStyle = '#dfeeff';
          g.lineWidth = Math.max(1, boss.r * 0.03);
          g.beginPath(); g.arc(boss.x, by, boss.r * 1.24, start, end); g.stroke();
          g.globalAlpha = 1;
        }
        g.lineCap = 'butt';

        /* 빈틈 표시 */
        g.globalAlpha = 0.35 + 0.25 * Math.sin(t * 6);
        g.strokeStyle = '#ffd166'; g.lineWidth = 2;
        g.beginPath();
        g.arc(boss.x, by, boss.r * 1.3, boss.gapA - half, boss.gapA + half);
        g.stroke();
        g.globalAlpha = 1;

        /* HP 링 */
        var hpk = U.clamp(boss.hp / boss.max, 0, 1);
        g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 5;
        g.beginPath(); g.arc(boss.x, by, boss.r * 1.45, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = hpk > 0.5 ? '#ffd166' : '#ff5f7e'; g.lineWidth = 5;
        g.beginPath(); g.arc(boss.x, by, boss.r * 1.45, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpk); g.stroke();

        /* 보스 탄 */
        g.globalCompositeOperation = 'lighter';
        for (var j = 0; j < bullets.length; j++) {
          var b = bullets[j];
          g.strokeStyle = b.hot ? 'rgba(255,95,126,.4)' : 'rgba(255,159,90,.3)';
          g.lineWidth = b.r;
          g.beginPath(); g.moveTo(b.x - b.vx * 0.04, b.y - b.vy * 0.04); g.lineTo(b.x, b.y); g.stroke();
          dot(g, b.x, b.y, b.r * 1.7, b.hot ? 'rgba(255,95,126,.2)' : 'rgba(255,159,90,.16)');
          dot(g, b.x, b.y, b.r, b.hot ? '#ffd3dd' : '#ffe0c2');
        }
        /* 플레이어 탄 */
        for (var i = 0; i < shots.length; i++) {
          var s2 = shots[i];
          dot(g, s2.x, s2.y, 3.2, 'rgba(255,243,201,.25)');
          dot(g, s2.x, s2.y, 1.7, '#fff3c9');
        }
        g.globalCompositeOperation = 'source-over';

        /* 플레이어 */
        var pcol = pl.hit > 0 ? '#ff8fa4' : '#7ff3ff';
        glow(g, pcol, 14, function () {
          g.fillStyle = pcol;
          g.beginPath();
          g.moveTo(pl.x, pl.y - pl.r * 1.8);
          g.lineTo(pl.x + pl.r * 1.25, pl.y + pl.r * 1.2);
          g.lineTo(pl.x, pl.y + pl.r * 0.55);
          g.lineTo(pl.x - pl.r * 1.25, pl.y + pl.r * 1.2);
          g.closePath(); g.fill();
        });
        dot(g, pl.x, pl.y + pl.r * 0.3, pl.r * 0.45, '#ffffff');
        if (pl.hit > 0) {
          g.globalAlpha = pl.hit * 0.16;
          g.fillStyle = '#ff5f7e'; g.fillRect(0, 0, W, HH);
          g.globalAlpha = 1;
        }
      },
      down: function (p) { pl.tx = p.x; },
      move: function (p) { if (p.down) pl.tx = p.x; },
      up: function () { },
      key: function (code, on) {
        if (code === 'ArrowLeft' || code === 'KeyA') { kL = on ? 1 : 0; pl.tx = null; }
        else if (code === 'ArrowRight' || code === 'KeyD') { kR = on ? 1 : 0; pl.tx = null; }
      },
      resize: function (nw, nh) {
        var fx = nw / W, fy = nh / HH;
        boss.x *= fx; boss.y *= fy; boss.r = Math.max(30, Math.min(nw, nh) * 0.125);
        pl.x *= fx; pl.y = nh * 0.86; pl.r = Math.max(7, Math.min(nw, nh) * 0.02);
        W = nw; HH = nh; S = Math.min(W, HH);
        bullets.length = 0; shots.length = 0;
      },
      progress: function () {
        return { cur: Math.round(boss.max - boss.hp), total: boss.max, text: '보스 코어 ' + Math.round((1 - boss.hp / boss.max) * 100) + '%', ico: '👑' };
      },
      isDone: function () { return boss.hp <= 0; },
      debug: function () {
        return {
          hp: Math.round(boss.hp), shots: shots.length, bullets: bullets.length,
          gap: Math.round(boss.gapA * 100) / 100, half: Math.round(shieldHalf() * 100) / 100,
          boss: { x: Math.round(boss.x), y: Math.round(boss.y + boss.bob), r: Math.round(boss.r) },
          pl: { x: Math.round(pl.x), y: Math.round(pl.y) }
        };
      }
    };
    return api;
  }

  /* ---------- CSS ---------- */
  var CSS = [
    '#rlWrap{position:relative;display:flex;flex-direction:column;width:100%;height:100%;overflow:hidden;color:#eaf6ff;font-family:' + FONT + ';user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;background:#05070f}',
    '#rlWrap *{box-sizing:border-box}',
    /* 상단 HUD */
    '#rlTop{position:relative;z-index:6;flex:0 0 auto;display:flex;flex-direction:column;gap:4px;padding:5px 8px 6px;border-bottom:1px solid rgba(120,180,255,.12);background:linear-gradient(180deg,rgba(12,20,38,.97),rgba(6,10,20,.72))}',
    '.rl-track{display:flex;align-items:center;gap:2px;width:100%}',
    '.rl-node{flex:1 1 0;display:flex;align-items:center;justify-content:center;gap:3px;min-width:0;padding:3px 4px;border-radius:8px;border:1px solid rgba(120,170,255,.14);background:rgba(8,14,28,.7);font:800 9px/1.1 ' + FONT + ';color:#7f93b5;white-space:nowrap;overflow:hidden;transition:border-color .2s,color .2s,background .2s}',
    '.rl-node b{font-size:10.5px;font-weight:900;color:#5c6d8c;font-variant-numeric:tabular-nums}',
    '.rl-node em{font-style:normal;letter-spacing:.05em;overflow:hidden;text-overflow:ellipsis}',
    '.rl-node.is-on{border-color:rgba(62,231,255,.6);color:#dff6ff;background:linear-gradient(180deg,rgba(20,60,86,.9),rgba(10,24,38,.9));box-shadow:0 0 16px -8px #3ee7ff}',
    '.rl-node.is-on b{color:#7ff3ff}',
    '.rl-node.is-done{border-color:rgba(255,209,102,.5);color:#ffe3a8;background:rgba(46,34,10,.72)}',
    '.rl-node.is-done b{color:#ffd166}',
    '.rl-arrow{flex:0 0 auto;color:#39496a;font-size:8px}',
    '.rl-row2{display:flex;align-items:center;gap:5px}',
    '.rl-time{flex:1 1 auto;display:flex;align-items:center;gap:5px;min-width:0}',
    '.rl-tbar{position:relative;flex:1 1 auto;height:7px;border-radius:5px;background:rgba(120,180,255,.14);overflow:hidden}',
    '.rl-tbar i{position:absolute;top:0;bottom:0;left:0;width:100%;border-radius:5px;background:linear-gradient(90deg,#3ee7ff,#7dffd4);box-shadow:0 0 10px rgba(62,231,255,.7)}',
    '.rl-tbar.is-low i{background:linear-gradient(90deg,#ff5f7e,#ffb347);box-shadow:0 0 10px rgba(255,95,126,.8);animation:rlBlink .7s ease-in-out infinite}',
    '@keyframes rlBlink{0%,100%{opacity:1}50%{opacity:.45}}',
    '#rlTimeTxt{font:900 12px/1 ' + FONT + ';min-width:33px;text-align:right;font-variant-numeric:tabular-nums;color:#dff6ff}',
    '.rl-pill{display:inline-flex;align-items:center;gap:3px;padding:3px 7px;border-radius:8px;background:rgba(8,14,28,.8);border:1px solid rgba(120,170,255,.18);font:900 10.5px/1.2 ' + FONT + ';color:#c7defa;font-variant-numeric:tabular-nums;white-space:nowrap}',
    '.rl-pill.is-hot{color:#ffd166;border-color:rgba(255,209,102,.55);box-shadow:0 0 14px -7px #ffd166}',
    '.rl-pill.is-low{color:#ff8fa4;border-color:rgba(255,95,126,.5)}',
    /* 무대 */
    '#rlStage{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;background:radial-gradient(120% 80% at 50% 10%,#0b1930,#04060d 66%)}',
    '#rlCanvas{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none;cursor:crosshair}',
    '#rlGoal{position:absolute;left:8px;top:8px;z-index:4;display:flex;flex-direction:column;gap:3px;pointer-events:none;max-width:56%}',
    '#rlGoal .rl-goalt{font:900 9.5px/1.15 ' + FONT + ';color:#9fd7ff;letter-spacing:.02em;text-shadow:0 1px 5px #000;white-space:nowrap}',
    '#rlGoal .rl-gbar{width:92px;height:5px;border-radius:3px;background:rgba(10,20,38,.82);border:1px solid rgba(120,180,255,.22);overflow:hidden}',
    '#rlGoal .rl-gbar i{display:block;height:100%;width:0;border-radius:3px;background:linear-gradient(90deg,#3ee7ff,#7dffd4);box-shadow:0 0 8px rgba(62,231,255,.8);transition:width .16s ease}',
    '.rl-banner{position:absolute;left:50%;top:13%;transform:translate(-50%,-8px) scale(.92);z-index:7;display:flex;flex-direction:column;align-items:center;gap:2px;padding:7px 16px;border-radius:14px;background:rgba(7,13,26,.92);border:1px solid rgba(62,231,255,.45);box-shadow:0 0 34px -12px rgba(62,231,255,.95);opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;max-width:94%}',
    '.rl-banner.is-on{opacity:1;transform:translate(-50%,0) scale(1)}',
    '.rl-banner b{font:900 16px/1.15 ' + FONT + ';letter-spacing:-.01em;white-space:nowrap;text-shadow:0 0 18px currentColor}',
    '.rl-banner span{font:800 9.5px/1.2 ' + FONT + ';color:#9fb6d6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
    /* 하단 */
    '#rlBottom{flex:0 0 auto;display:flex;align-items:center;gap:5px;padding:4px 8px calc(4px + var(--safe-b,0px));border-top:1px solid rgba(120,180,255,.1);background:linear-gradient(0deg,rgba(10,17,32,.98),rgba(6,10,20,.72));z-index:6}',
    '.rl-hint{flex:1 1 auto;font:800 9.5px/1.2 ' + FONT + ';color:#7d93b5;text-align:center;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.rl-act{display:flex;align-items:center;justify-content:center;gap:4px;min-width:36px;min-height:30px;padding:0 9px;border-radius:10px;cursor:pointer;color:#d6e9ff;font:900 11px/1 ' + FONT + ';background:linear-gradient(180deg,rgba(22,32,54,.96),rgba(9,14,26,.98));border:1px solid rgba(120,180,255,.2);touch-action:manipulation}',
    '.rl-act:active{transform:scale(.96)}',
    /* 오버레이 */
    '.rl-ov{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:12px;overflow-y:auto;background:radial-gradient(620px 460px at 50% 30%,rgba(10,22,44,.9),rgba(3,5,12,.97));backdrop-filter:blur(6px)}',
    '.rl-ov[hidden]{display:none}',
    '.rl-card{width:min(430px,100%);padding:15px 15px 13px;border-radius:22px;text-align:center;background:linear-gradient(180deg,rgba(18,30,54,.98),rgba(6,9,18,.99));border:1px solid rgba(255,209,102,.26);box-shadow:0 30px 70px -30px #000,inset 0 1px 0 rgba(255,255,255,.07)}',
    '.rl-card .rl-emoji{display:block;font-size:33px;line-height:1;filter:drop-shadow(0 0 18px rgba(255,209,102,.55))}',
    '.rl-card h3{margin:6px 0 2px;font:900 20px/1.25 ' + FONT + ';letter-spacing:-.02em;background:linear-gradient(100deg,#fff6dd,#ffd166 46%,#ff9f5a);-webkit-background-clip:text;background-clip:text;color:transparent}',
    '.rl-card .rl-sub{margin:0 0 10px;font:800 9.5px/1.4 ' + FONT + ';letter-spacing:.14em;color:#7fb6cf}',
    '.rl-rules{display:flex;flex-direction:column;gap:5px;margin:0 0 10px;padding:9px 10px;border-radius:13px;text-align:left;background:rgba(8,16,32,.72);border:1px solid rgba(120,170,255,.14)}',
    '.rl-rules p{margin:0;font:800 10px/1.5 ' + FONT + ';color:#a9c2e0;word-break:keep-all}',
    '.rl-rules b{color:#eaf8ff}',
    '.rl-rules i{font-style:normal;color:#ffd166}',
    '.rl-modes{display:flex;flex-direction:column;gap:6px;margin:0 0 8px}',
    '.rl-mode{display:flex;align-items:center;gap:9px;width:100%;min-height:50px;padding:7px 10px;border-radius:14px;cursor:pointer;text-align:left;background:linear-gradient(180deg,rgba(20,44,66,.94),rgba(8,16,30,.98));border:1px solid rgba(62,231,255,.34);color:#dcebff;transition:transform .07s,filter .12s}',
    '.rl-mode:active{transform:scale(.985)}',
    '.rl-mode-ico{flex:0 0 auto;font-size:21px;line-height:1}',
    '.rl-mode-txt{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}',
    '.rl-mode-txt b{font:900 12.5px/1.2 ' + FONT + ';color:#eaf8ff}',
    '.rl-mode-txt em{font:800 9.5px/1.2 ' + FONT + ';color:#8fd7ff;font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.rl-mode-badge{flex:0 0 auto;padding:3px 7px;border-radius:8px;font:900 9px/1 ' + FONT + ';color:#ffd166;background:rgba(255,209,102,.12);border:1px solid rgba(255,209,102,.32);white-space:nowrap}',
    '.rl-mode.is-free{background:linear-gradient(180deg,rgba(46,26,60,.94),rgba(12,8,26,.98));border-color:rgba(255,86,209,.32)}',
    '.rl-mode.is-free .rl-mode-txt em{color:#ffb0ea}',
    '.rl-startbest{display:inline-flex;align-items:center;gap:6px;margin-bottom:6px;padding:4px 11px;border-radius:10px;background:rgba(255,209,102,.1);border:1px solid rgba(255,209,102,.3);font:800 11px/1 ' + FONT + ';color:#ffe3a8}',
    '.rl-startbest b{font-weight:900;color:#ffd166}',
    '.rl-keys{margin:6px 0 0;font:800 8.8px/1.5 ' + FONT + ';color:#5f7495}',
    '.rl-btn{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:44px;padding:0 14px;border-radius:14px;cursor:pointer;font:900 13px/1 ' + FONT + ';color:#dcebff;background:linear-gradient(180deg,rgba(24,36,60,.98),rgba(9,14,26,.99));border:1px solid rgba(120,180,255,.24);transition:transform .07s}',
    '.rl-btn:active{transform:scale(.98)}',
    '.rl-btn.is-primary{color:#20150a;background:linear-gradient(180deg,#ffe6a8,#ffd166 55%,#f2a93b);border-color:rgba(255,246,221,.8);box-shadow:0 12px 30px -14px rgba(255,209,102,.9)}',
    '.rl-btn.is-ghost{min-height:38px;font-size:11.5px;background:rgba(255,255,255,.04)}',
    '.rl-btns{display:flex;flex-direction:column;gap:6px;margin-top:9px}',
    '.rl-btns .rl-row2b{display:flex;gap:6px}',
    '.rl-ogrid{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin:9px 0 7px}',
    '.rl-ogrid div{padding:7px 8px;border-radius:11px;background:rgba(8,16,32,.66);border:1px solid rgba(120,170,255,.13)}',
    '.rl-ogrid small{display:block;font:800 8.5px/1.2 ' + FONT + ';color:#7f96b8;letter-spacing:.05em}',
    '.rl-ogrid b{display:block;margin-top:2px;font:900 16px/1.1 ' + FONT + ';color:#eaf8ff;font-variant-numeric:tabular-nums}',
    '.rl-reward{display:block;margin:0 0 3px;font:800 10.5px/1.4 ' + FONT + ';color:#ffd166}',
    '.rl-nowbest{display:block;margin:0 0 6px;font:800 10px/1.4 ' + FONT + ';color:#8fd7ff}',
    '@media (max-width:420px){.rl-node{padding:2px 3px;font-size:8.2px}.rl-node b{font-size:9.5px}#rlTimeTxt{font-size:11px;min-width:30px}.rl-pill{padding:2px 5px;font-size:9.5px}.rl-card{padding:12px 12px 11px}.rl-card h3{font-size:17.5px}.rl-rules p{font-size:9.4px}.rl-banner b{font-size:14px}}',
    '@media (max-height:560px){.rl-rules p:nth-child(3){display:none}.rl-keys{display:none}.rl-card .rl-emoji{font-size:24px}.rl-card h3{font-size:16px}.rl-mode{min-height:44px}}'
  ].join('');

  /* ============================================================
     게임 본체
     ============================================================ */
  var FACTORY = { dodge: DodgeArena, snipe: SnipeArena, bounce: BounceArena, pulse: PulseArena, chain: ChainArena, boss: BossArena };
  var HINT = {
    dodge: '드래그·방향키로 탄막을 피해 생존! 스치면 그레이즈 보너스',
    snipe: '타깃을 탭/클릭! 황금=2배 · 폭탄은 건드리지 마세요',
    bounce: '패들을 드래그/←→로 움직여 코어 블록 10개 격파',
    pulse: 'A·S·D / ←↓→ 로 레인 노트를 PERFECT 타이밍에',
    chain: '스와이프·방향키로 궤적을 조종해 오브를 순서대로',
    boss: '실드 빈틈(👑 황금 호)에 맞춰 좌우로 이동하며 사격'
  };

  function create(root, api) {
    api = api || {};
    var sfxOn = true;
    function sfx(name, a, b) {
      var s = api.sfx;
      if (!s || typeof s[name] !== 'function') return;
      try { s[name](a, b); } catch (e) { }
    }

    /* -------- 통산 저장 -------- */
    var LS = 'jaeu.gameland.relay.v1';
    var store = { best: 0, plays: 0, champ: 0, maxMult: 1, daily: {} };
    try {
      var raw = localStorage.getItem(LS);
      if (raw) {
        var so = JSON.parse(raw);
        if (so && typeof so === 'object') {
          store.best = Math.max(0, Number(so.best) || 0);
          store.plays = Math.max(0, Number(so.plays) || 0);
          store.champ = Math.max(0, Number(so.champ) || 0);
          store.maxMult = Math.max(1, Number(so.maxMult) || 1);
          if (so.daily && typeof so.daily === 'object') {
            Object.keys(so.daily).forEach(function (k) {
              var v = Number(so.daily[k]);
              if (v > 0 && /^\d{4}-\d{2}-\d{2}$/.test(k)) store.daily[k] = v;
            });
          }
        }
      }
    } catch (e) { }
    function saveStore() {
      var keys = Object.keys(store.daily).sort();
      while (keys.length > 21) { delete store.daily[keys.shift()]; }
      try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) { }
    }

    /* -------- DOM -------- */
    root.textContent = '';
    var wrap = document.createElement('div');
    wrap.id = 'rlWrap';
    wrap.innerHTML =
      '<style>' + CSS + '</style>' +
      '<div id="rlTop">' +
        '<div class="rl-track" id="rlTrack"></div>' +
        '<div class="rl-row2">' +
          '<div class="rl-time"><div class="rl-tbar" id="rlTBar"><i id="rlTimeFill"></i></div><b id="rlTimeTxt">0.0</b></div>' +
          '<span class="rl-pill" id="rlMult">×1.0</span>' +
          '<span class="rl-pill" id="rlScore">🏆 <b>0</b></span>' +
        '</div>' +
      '</div>' +
      '<div id="rlStage">' +
        '<canvas id="rlCanvas" aria-label="네온 릴레이 아레나"></canvas>' +
        '<div id="rlGoal"><span class="rl-goalt" id="rlGoalT">READY</span><div class="rl-gbar"><i id="rlGoalFill"></i></div></div>' +
        '<div class="rl-banner" id="rlBanner"><b id="rlBannT"></b><span id="rlBannS"></span></div>' +
      '</div>' +
      '<div id="rlBottom">' +
        '<span class="rl-hint" id="rlHint">3스테이지 메들리 릴레이</span>' +
        '<button class="rl-act" id="rlPauseBtn" type="button" aria-label="일시정지">⏸</button>' +
      '</div>' +
      '<div class="rl-ov" id="rlStart">' +
        '<div class="rl-card">' +
          '<span class="rl-emoji">👑</span>' +
          '<h3>네온 릴레이 챌린지</h3>' +
          '<p class="rl-sub">MASTER TOUR · 30번째 미니게임</p>' +
          '<div class="rl-rules">' +
            '<p>⚡ 6종 네온 아레나 중 <b>3스테이지를 연속</b>으로 돌파하는 릴레이!</p>' +
            '<p>⏱ 제한 시간 안에 스테이지 목표를 달성하면 <i>+3초</i> 보너스와 함께 다음 무대로.</p>' +
            '<p>🔥 콤보를 이어 <b>배수 ×1.0 → ×3.0</b>을 쌓고, 3스테이지 완주로 <b>👑 GRAND CHAMPION</b>.</p>' +
          '</div>' +
          '<span class="rl-startbest">🏆 최고 <b id="rlStartBest">0점</b> · 👑 <b id="rlStartChamp">0</b>회 완주</span>' +
          '<div class="rl-modes">' +
            '<button class="rl-mode" id="rlDailyBtn" type="button">' +
              '<span class="rl-mode-ico">📅</span>' +
              '<span class="rl-mode-txt"><b>오늘의 데일리 릴레이</b><em id="rlDailyStages">⚡ → 🎯 → 👑</em></span>' +
              '<span class="rl-mode-badge" id="rlDailyBest">최고 0</span>' +
            '</button>' +
            '<button class="rl-mode is-free" id="rlFreeBtn" type="button">' +
              '<span class="rl-mode-ico">🎲</span>' +
              '<span class="rl-mode-txt"><b>프리 릴레이 투어</b><em>매번 6종 아레나 중 랜덤 3스테이지</em></span>' +
              '<span class="rl-mode-badge">자유 도전</span>' +
            '</button>' +
          '</div>' +
          '<p class="rl-keys">드래그·탭 · 키보드 ←↓→/A S D · Space · P 일시정지</p>' +
        '</div>' +
      '</div>' +
      '<div class="rl-ov" id="rlPause" hidden>' +
        '<div class="rl-card">' +
          '<span class="rl-emoji">⏸</span>' +
          '<h3>일시정지</h3>' +
          '<p class="rl-sub">잠시 숨을 고르는 중</p>' +
          '<div class="rl-btns">' +
            '<button class="rl-btn is-primary" id="rlResumeBtn" type="button">▶ 계속하기</button>' +
            '<div class="rl-row2b">' +
              '<button class="rl-btn is-ghost" id="rlRestartBtn" type="button">🔄 처음부터</button>' +
              '<button class="rl-btn is-ghost" id="rlHomeBtn" type="button">🏠 포털</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="rl-ov" id="rlOver" hidden>' +
        '<div class="rl-card">' +
          '<span class="rl-emoji" id="rlOverEmoji">👑</span>' +
          '<h3 id="rlOverTitle">GRAND CHAMPION</h3>' +
          '<p class="rl-sub" id="rlOverSub"></p>' +
          '<div class="rl-ogrid">' +
            '<div><small>총점</small><b id="rlOverScore">0</b></div>' +
            '<div><small>클리어</small><b id="rlOverStages">0/3</b></div>' +
            '<div><small>최고 배수</small><b id="rlOverMult">×1.0</b></div>' +
            '<div><small>모드</small><b id="rlOverMode">데일리</b></div>' +
          '</div>' +
          '<span class="rl-reward" id="rlOverReward"></span>' +
          '<span class="rl-nowbest" id="rlOverBest"></span>' +
          '<div class="rl-btns">' +
            '<button class="rl-btn is-primary" id="rlAgainBtn" type="button">🔁 다시 도전</button>' +
            '<div class="rl-row2b">' +
              '<button class="rl-btn is-ghost" id="rlChangeBtn" type="button">🎲 모드 바꾸기</button>' +
              '<button class="rl-btn is-ghost" id="rlOverHomeBtn" type="button">🏠 포털로</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    root.appendChild(wrap);

    var $ = function (id) { return wrap.querySelector('#' + id); };
    var stageEl = $('rlStage'), cv = $('rlCanvas'), g = cv.getContext('2d');
    var trackEl = $('rlTrack'), timeFill = $('rlTimeFill'), timeTxt = $('rlTimeTxt'), tbar = $('rlTBar');
    var multEl = $('rlMult'), scoreEl = $('rlScore');
    var goalT = $('rlGoalT'), goalFill = $('rlGoalFill');
    var bannerEl = $('rlBanner'), bannerT = $('rlBannT'), bannerS = $('rlBannS');
    var hintEl = $('rlHint');
    var startOv = $('rlStart'), pauseOv = $('rlPause'), overOv = $('rlOver');
    var dailyBtn = $('rlDailyBtn'), freeBtn = $('rlFreeBtn');
    var dailyStagesEl = $('rlDailyStages'), dailyBestEl = $('rlDailyBest');
    var startBestEl = $('rlStartBest'), startChampEl = $('rlStartChamp');
    var overScoreEl = $('rlOverScore'), overStagesEl = $('rlOverStages'), overMultEl = $('rlOverMult');
    var overModeEl = $('rlOverMode'), overRewardEl = $('rlOverReward'), overBestEl = $('rlOverBest');
    var overTitleEl = $('rlOverTitle'), overSubEl = $('rlOverSub'), overEmojiEl = $('rlOverEmoji');

    /* -------- 상태 -------- */
    var alive = true, raf = 0, lastTs = 0, paused = false;
    var W = 0, H = 0, dpr = 1;
    var phase = 'start', phaseT = 0, T = 0;
    var R = null, arena = null, forcedStages = null;
    var parts = [], pops = [], shakeMag = 0, shakeT = 0, shakeDur = 0;
    var bannerTimer = 0, confT = 0;
    var hudCache = {};

    /* -------- 파티클 / 팝업 -------- */
    function spark(x, y, color, n, o) {
      o = o || {};
      n = n || 6;
      var spmin = o.speedMin == null ? 40 : o.speedMin;
      var spmax = o.speedMax == null ? 180 : o.speedMax;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2, sp = spmin + Math.random() * (spmax - spmin);
        parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0, ttl: 0.32 + Math.random() * 0.4,
          size: 1.4 + Math.random() * 2.2, color: color,
          grav: o.grav == null ? 180 : o.grav, shape: 'dot'
        });
      }
      if (parts.length > 420) parts.splice(0, parts.length - 420);
    }
    function ringFx(x, y, color, r1, ttl) {
      parts.push({ x: x, y: y, vx: 0, vy: 0, life: 0, ttl: ttl || 0.42, size: 2.4, color: color, grav: 0, shape: 'ring', r1: r1 || 60 });
      if (parts.length > 420) parts.splice(0, parts.length - 420);
    }
    function popup(x, y, text, color, size) {
      pops.push({ x: x, y: y, text: String(text), color: color || '#9ff2ff', size: size || 12, life: 0, ttl: 0.8 });
      if (pops.length > 26) pops.shift();
    }
    function shake(mag, dur) {
      shakeMag = Math.max(shakeMag, mag || 6);
      shakeDur = Math.max(shakeDur, dur || 0.22);
      shakeT = shakeDur;
    }
    function drawParts(g2) {
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i], k = 1 - p.life / p.ttl;
        if (k <= 0) continue;
        g2.globalAlpha = Math.max(0, k);
        if (p.shape === 'ring') {
          g2.strokeStyle = p.color;
          g2.lineWidth = Math.max(0.6, p.size * k);
          g2.beginPath(); g2.arc(p.x, p.y, p.r1 * (1 - k), 0, Math.PI * 2); g2.stroke();
        } else {
          g2.fillStyle = p.color;
          g2.beginPath(); g2.arc(p.x, p.y, Math.max(0.4, p.size * (0.4 + k * 0.8)), 0, Math.PI * 2); g2.fill();
        }
      }
      g2.globalAlpha = 1;
    }
    function drawPops(g2) {
      g2.textAlign = 'center';
      g2.textBaseline = 'middle';
      for (var i = 0; i < pops.length; i++) {
        var p = pops[i], k = 1 - p.life / p.ttl;
        g2.globalAlpha = Math.max(0, Math.min(1, k * 1.6));
        g2.fillStyle = p.color;
        g2.font = '900 ' + Math.round(p.size) + 'px ' + FONT;
        g2.fillText(p.text, p.x, p.y - (1 - k) * 26);
      }
      g2.globalAlpha = 1;
      g2.textBaseline = 'alphabetic';
    }

    /* -------- 릴레이 컨트롤 -------- */
    function multNow() { return R ? 1 + Math.min(2, R.streak * 0.1) : 1; }
    function seedFor(mode) { return mode === 'daily' ? hashStr('relay:' + dayKey()) : ((Math.random() * 4294967296) >>> 0); }
    function stagesFor(mode, seed) { return pickStages(mulberry32((seed ^ 0x9e3779b9) >>> 0)); }

    function makeHost(key, idx, diff, goal) {
      return {
        W: W, H: H, diff: diff, goal: goal, idx: idx, rnd: R.arenaRnd,
        sfx: sfx,
        addScore: function (base, label, x, y, color) {
          var v = Math.max(1, Math.round(base * multNow()));
          if (R) R.score += v;
          if (x != null) popup(x, y - 12, '+' + v + (label && label !== '+' ? ' ' + label : ''), color || '#9ff2ff', 12);
        },
        streakUp: function (n) { if (R) R.streak = Math.min(36, R.streak + (n == null ? 1 : n)); },
        streakBreak: function () { if (R) R.streak = 0; },
        penalty: function (sec, label) {
          if (!R || phase !== 'play') return;
          R.timeLeft = Math.max(0, R.timeLeft - (sec || 1));
          R.streak = 0;
          popup(W / 2, H * 0.28, label || ('−' + sec + 's'), '#ff8fa4', 13);
        },
        spark: spark, ring: ringFx, popup: popup, shake: shake,
        win: function () { clearStage(); }
      };
    }

    function beginStage(i) {
      R.idx = i;
      var key = R.stages[i], meta = S_META[key];
      var diff = U.clamp(0.18 + i * 0.34 + (R.mode === 'daily' ? 0.04 : 0.08), 0, 1);
      R.key = key;
      R.goal = stageGoal(key, i);
      R.arenaRnd = mulberry32((R.seed + i * 7919 + 13) >>> 0);
      arena = FACTORY[key](makeHost(key, i, diff, R.goal));
      if (arena.enter) { try { arena.enter(); } catch (e) { } }
      R.timeLeft = BASE_TIME[key] + R.carry;
      R.timeMax = R.timeLeft;
      R.carry = 0;
      phase = 'intro'; phaseT = 1.15;
      hintEl.textContent = HINT[key] || '';
      showBanner('STAGE ' + (i + 1) + ' · ' + meta.name, meta.ico + ' ' + meta.en + (i === 2 ? ' · 파이널' : '') + ' — ' + goalText(key, R.goal), meta.color, 1250);
      sfx('count');
      syncTrack();
      hudReset();
    }
    function goalText(key, goal) {
      if (key === 'dodge') return goal + '초 생존';
      if (key === 'snipe') return goal + '명중';
      if (key === 'bounce') return '코어 ' + goal + '개';
      if (key === 'pulse') return goal + '콤보';
      if (key === 'chain') return '오브 ' + goal + '개';
      return '보스 코어 격파';
    }

    function startRelay(mode) {
      var seed = seedFor(mode);
      var stages = (forcedStages && forcedStages.length === 3) ? forcedStages.slice() : stagesFor(mode, seed);
      R = {
        mode: mode, seed: seed, stages: stages, idx: 0, score: 0, streak: 0,
        cleared: 0, timeLeft: 0, timeMax: 1, carry: 0, maxMult: 1, key: stages[0], goal: 0, arenaRnd: null
      };
      store.plays++; saveStore();
      if (api.addPlay) api.addPlay();
      startOv.hidden = true; overOv.hidden = true; pauseOv.hidden = true;
      paused = false;
      parts.length = 0; pops.length = 0;
      T = 0;
      buildTrack();
      hudCache = {};
      beginStage(0);
    }

    function clearStage() {
      if (phase !== 'play' || !R) return;
      R.cleared++;
      R.score += Math.round(320 * multNow());
      R.carry = TIME_BONUS;
      phase = 'clear'; phaseT = 1.8;
      showBanner('STAGE CLEAR!', '+' + TIME_BONUS + '초 타임 보너스 · 배턴 터치', '#ffd166', 1650);
      sfx('count', true); sfx('fever');
      spark(W / 2, H * 0.5, '#ffd166', 26, { speedMax: Math.max(W, H) * 0.7 });
      ringFx(W / 2, H * 0.5, '#ffd166', Math.min(W, H) * 0.55, 0.6);
      shake(8, 0.3);
      syncTrack();
    }
    function failRelay(reason) {
      if (phase === 'over') return;
      phase = 'over';
      R.reason = reason || '시간 초과';
      sfx('lose');
      shake(12, 0.4);
      finish(false);
    }
    function champion() {
      phase = 'champ'; phaseT = 3.0; confT = 0;
      sfx('finale'); sfx('win');
      bannerEl.classList.remove('is-on');
      shake(10, 0.5);
    }
    function finish(isChamp) {
      if (!R) return;
      paused = false; pauseOv.hidden = true;
      var score = Math.round(R.score);
      var coins = U.clamp(Math.round(score / 90) + R.cleared * 5, 1, 40);
      var isBest = false;
      try { isBest = api.setBest ? api.setBest(score) : false; } catch (e) { }
      if (api.addCoins) api.addCoins(coins, '네온 릴레이 챌린지 점수');
      if (score > store.best) store.best = score;
      if (isChamp) store.champ++;
      if (R.mode === 'daily') {
        var dk = dayKey();
        if (!store.daily[dk] || score > store.daily[dk]) store.daily[dk] = score;
      }
      if (multNow() > store.maxMult) store.maxMult = multNow();
      if (R.maxMult > store.maxMult) store.maxMult = R.maxMult;
      saveStore();

      overEmojiEl.textContent = isChamp ? '👑' : (R.cleared > 0 ? '⚡' : '💫');
      overTitleEl.textContent = isChamp ? 'GRAND CHAMPION' : (R.cleared >= 2 ? '아깝다!' : '릴레이 종료');
      overSubEl.textContent = (R.mode === 'daily' ? '📅 데일리 릴레이 · ' + dayLabel(dayKey()) : '🎲 프리 릴레이 투어') +
        ' · ' + (isChamp ? '3/3 완주!' : (R.reason || '도전 종료'));
      overScoreEl.textContent = U.num(score);
      overStagesEl.textContent = R.cleared + '/3';
      overMultEl.textContent = '×' + Math.max(multNow(), R.maxMult).toFixed(1);
      overModeEl.textContent = R.mode === 'daily' ? '데일리' : '프리';
      overRewardEl.textContent = '🪙 +' + coins + ' 코인';
      var bestTxt = '🏆 최고 기록 ' + U.num(store.best) + '점';
      if (R.mode === 'daily') bestTxt += ' · 📅 데일리 최고 ' + U.num(store.daily[dayKey()] || 0) + '점';
      overBestEl.textContent = bestTxt + (isBest ? ' · 신기록!' : '');
      overOv.hidden = false;
      syncTrack();
      phase = 'over';
    }

    /* -------- HUD -------- */
    function buildTrack() {
      trackEl.textContent = '';
      for (var i = 0; i < 3; i++) {
        if (i) { var a = document.createElement('span'); a.className = 'rl-arrow'; a.textContent = '▶'; trackEl.appendChild(a); }
        var el = document.createElement('span');
        el.className = 'rl-node';
        el.dataset.i = String(i);
        var b = document.createElement('b'); b.textContent = String(i + 1);
        var em = document.createElement('em');
        var k = R.stages[i];
        em.textContent = S_META[k].ico + ' ' + S_META[k].en + (i === 2 ? ' 👑' : '');
        el.appendChild(b); el.appendChild(em);
        trackEl.appendChild(el);
      }
    }
    function syncTrack() {
      if (!R || !trackEl.children.length) return;
      var nodes = trackEl.querySelectorAll('.rl-node');
      for (var i = 0; i < nodes.length; i++) {
        var on = (i === R.idx && (phase === 'play' || phase === 'intro' || phase === 'clear' || phase === 'champ'));
        nodes[i].classList.toggle('is-on', on);
        nodes[i].classList.toggle('is-done', i < R.cleared);
      }
    }
    function hudReset() { hudCache = {}; }
    function setTxt(el, key, val) {
      if (hudCache[key] === val) return;
      hudCache[key] = val;
      el.textContent = val;
    }
    function syncHud() {
      if (!R) return;
      var tl = Math.max(0, R.timeLeft);
      var pct = U.clamp(tl / Math.max(0.001, R.timeMax), 0, 1) * 100;
      if (hudCache.pct !== Math.round(pct)) {
        hudCache.pct = Math.round(pct);
        timeFill.style.width = hudCache.pct + '%';
      }
      var low = tl <= 4;
      if (hudCache.low !== low) { hudCache.low = low; tbar.classList.toggle('is-low', low); }
      setTxt(timeTxt, 'time', tl.toFixed(1));
      var m = multNow();
      setTxt(multEl, 'mult', '×' + m.toFixed(1));
      if (hudCache.hot !== (m >= 1.9)) { hudCache.hot = m >= 1.9; multEl.classList.toggle('is-hot', m >= 1.9); }
      var sv = U.num(R.score);
      if (hudCache.score !== sv) { hudCache.score = sv; scoreEl.innerHTML = '🏆 <b>' + sv + '</b>'; }
      if (arena && arena.progress) {
        var pr = arena.progress();
        setTxt(goalT, 'goalT', (pr.ico ? pr.ico + ' ' : '') + pr.text);
        var gp = U.clamp(pr.cur / Math.max(1, pr.total), 0, 1) * 100;
        if (hudCache.gp !== Math.round(gp)) { hudCache.gp = Math.round(gp); goalFill.style.width = hudCache.gp + '%'; }
      }
    }
    function showBanner(t, s, color, ms) {
      bannerEl.textContent = '';
      var b = document.createElement('b'); b.textContent = t; b.style.color = color || '#9ff2ff';
      var sp = document.createElement('span'); sp.textContent = s || '';
      bannerEl.appendChild(b); bannerEl.appendChild(sp);
      bannerEl.classList.add('is-on');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(function () { bannerEl.classList.remove('is-on'); }, ms || 1300);
    }

    /* -------- 화면 크기 -------- */
    function layout() {
      var w = stageEl.clientWidth || 360, h = stageEl.clientHeight || 420;
      W = w; H = h;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (arena && arena.resize) { try { arena.resize(w, h); } catch (e) { } }
    }

    /* -------- 입력 -------- */
    var ptrDown = false;
    function pos(e) {
      var r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, down: ptrDown };
    }
    function onDown(e) {
      if (phase !== 'play') return;
      ptrDown = true;
      try { cv.setPointerCapture(e.pointerId); } catch (er) { }
      if (arena && arena.down) arena.down(pos(e));
      if (e.cancelable) e.preventDefault();
    }
    function onMove(e) {
      if (phase !== 'play' && !ptrDown) return;
      if (arena && arena.move) arena.move(pos(e));
    }
    function onUp(e) {
      ptrDown = false;
      if (arena && arena.up) arena.up(pos(e));
      try { cv.releasePointerCapture(e.pointerId); } catch (er) { }
    }
    function isTyping(e) {
      var t = e.target;
      if (!t) return false;
      var tag = (t.tagName || '').toLowerCase();
      return tag === 'input' || tag === 'textarea' || t.isContentEditable === true;
    }
    var BLOCK_KEYS = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1, Space: 1, KeyA: 1, KeyS: 1, KeyD: 1, KeyW: 1 };
    function onKey(e) {
      if (isTyping(e)) return;
      var code = e.code;
      if (code === 'KeyP' || code === 'Escape') {
        if (phase === 'play' || phase === 'intro' || phase === 'clear' || phase === 'champ') setPaused(!paused);
        else if (paused) setPaused(false);
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (paused || phase !== 'play') return;
      if (BLOCK_KEYS[code] && e.cancelable) e.preventDefault();
      if (e.repeat) return;
      if (arena && arena.key) arena.key(code, true);
    }
    function onKeyUp(e) {
      if (isTyping(e)) return;
      if (arena && arena.key) arena.key(e.code, false);
    }

    /* -------- 일시정지 -------- */
    function setPaused(on) {
      if (phase === 'start' || phase === 'over') return;
      paused = !!on;
      pauseOv.hidden = !paused;
      if (paused) sfx('click');
      lastTs = 0;
    }

    /* -------- 업데이트 -------- */
    function update(dt) {
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.life += dt;
        if (p.life >= p.ttl) { parts.splice(i, 1); continue; }
        if (p.shape === 'ring') continue;
        p.vy += p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      for (var j = pops.length - 1; j >= 0; j--) {
        pops[j].life += dt;
        if (pops[j].life >= pops[j].ttl) pops.splice(j, 1);
      }
      if (shakeT > 0) {
        shakeT = Math.max(0, shakeT - dt);
        if (shakeT <= 0) { shakeMag = 0; shakeDur = 0; }
      }
      if (!R) return;
      R.streak = Math.max(0, R.streak - dt * 0.55);
      if (multNow() > R.maxMult) R.maxMult = multNow();

      if (phase === 'intro') {
        phaseT -= dt;
        if (phaseT <= 0) { phase = 'play'; bannerEl.classList.remove('is-on'); }
      } else if (phase === 'play') {
        R.timeLeft -= dt;
        if (arena && arena.update) { try { arena.update(dt); } catch (e) { console.warn('[relay]', e); } }
        if (arena && arena.isDone && arena.isDone()) clearStage();
        else if (R.timeLeft <= 0) { R.timeLeft = 0; failRelay('시간 초과'); }
      } else if (phase === 'clear') {
        phaseT -= dt;
        if (phaseT <= 0) {
          if (R.cleared >= 3) champion();
          else beginStage(R.idx + 1);
        }
      } else if (phase === 'champ') {
        phaseT -= dt;
        confT -= dt;
        if (confT <= 0) {
          confT = 0.075;
          parts.push({
            x: Math.random() * W, y: -10, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 120,
            life: 0, ttl: 2.6, size: 2 + Math.random() * 3, grav: 30, shape: 'dot',
            color: ['#ffd166', '#7ff3ff', '#ff56d1', '#5affc8', '#ffffff'][Math.floor(Math.random() * 5)]
          });
        }
        if (phaseT <= 0) finish(true);
      }
      syncHud();
    }

    /* -------- 렌더 -------- */
    function shakeOff() {
      if (shakeT <= 0) return { x: 0, y: 0 };
      var k = shakeT / Math.max(0.001, shakeDur);
      var m = shakeMag * k * k;
      return { x: (Math.random() * 2 - 1) * m, y: (Math.random() * 2 - 1) * m };
    }
    function drawIntro(g2) {
      var k = U.clamp(phaseT / 1.15, 0, 1);
      var meta = S_META[R ? R.stages[R.idx] : 'dodge'];
      g2.globalAlpha = 0.28 * k;
      g2.fillStyle = '#03050b';
      g2.fillRect(0, 0, W, H);
      g2.globalAlpha = 1;
      var sc = 0.85 + (1 - k) * 0.15;
      g2.save();
      g2.translate(W / 2, H * 0.5);
      g2.scale(sc, sc);
      g2.textAlign = 'center'; g2.textBaseline = 'middle';
      g2.font = '900 ' + Math.round(Math.min(W, H) * 0.2) + 'px ' + FONT;
      g2.globalAlpha = U.clamp(k * 1.6, 0, 1);
      g2.fillText(meta.ico, 0, -Math.min(W, H) * 0.06);
      g2.font = '900 ' + Math.round(Math.min(W, H) * 0.052) + 'px ' + FONT;
      g2.fillStyle = meta.color;
      g2.fillText('STAGE ' + ((R ? R.idx : 0) + 1) + ' · ' + meta.name, 0, Math.min(W, H) * 0.12);
      g2.font = '800 ' + Math.round(Math.min(W, H) * 0.032) + 'px ' + FONT;
      g2.fillStyle = '#9fb6d6';
      g2.fillText(goalText(R ? R.key : 'dodge', R ? R.goal : 10), 0, Math.min(W, H) * 0.17);
      g2.restore();
      g2.globalAlpha = 1;
      g2.textBaseline = 'alphabetic';
    }
    function drawBaton(g2) {
      var p = U.clamp(1 - phaseT / 1.8, 0, 1);
      var S2 = Math.min(W, H);
      var y = H * 0.52 + Math.sin(p * Math.PI * 3) * S2 * 0.03;
      var x = -W * 0.08 + p * W * 1.16;
      var len = S2 * 0.13, th = S2 * 0.036;
      /* 꼬리 스트리크 */
      var grd = g2.createLinearGradient(x - W * 0.3, 0, x, 0);
      grd.addColorStop(0, 'rgba(255,209,102,0)');
      grd.addColorStop(0.55, 'rgba(255,209,102,.28)');
      grd.addColorStop(1, 'rgba(255,243,201,.9)');
      g2.fillStyle = grd;
      g2.fillRect(x - W * 0.3, y - th * 0.22, W * 0.3, th * 0.44);
      g2.save();
      g2.translate(x, y);
      g2.rotate(-0.12);
      glow(g2, '#ffd166', 26, function () {
        g2.fillStyle = '#fff3c9';
        rr(g2, -len / 2, -th / 2, len, th, th / 2);
        g2.fill();
      });
      g2.fillStyle = 'rgba(255,255,255,.9)';
      rr(g2, -len * 0.34, -th * 0.22, len * 0.68, th * 0.44, th * 0.22);
      g2.fill();
      g2.restore();
      g2.globalAlpha = 0.08 + 0.1 * Math.sin(p * Math.PI);
      g2.fillStyle = '#ffd166';
      g2.fillRect(0, 0, W, H);
      g2.globalAlpha = 1;
    }
    function drawTrophy(g2) {
      var k = U.clamp(phaseT / 3.0, 0, 1);
      var pulse = 1 + 0.05 * Math.sin(T * 8);
      var cx = W / 2, cy = H * 0.44;
      var R0 = Math.min(W, H) * 0.42;
      /* 휘황 광선 */
      g2.save();
      g2.translate(cx, cy);
      g2.rotate(T * 0.5);
      for (var i = 0; i < 18; i++) {
        g2.rotate(Math.PI * 2 / 18);
        var grd = g2.createLinearGradient(0, 0, R0, 0);
        grd.addColorStop(0, 'rgba(255,209,102,.30)');
        grd.addColorStop(1, 'rgba(255,209,102,0)');
        g2.fillStyle = grd;
        g2.beginPath();
        g2.moveTo(0, 0); g2.lineTo(R0, -R0 * 0.05); g2.lineTo(R0, R0 * 0.05); g2.closePath();
        g2.fill();
      }
      g2.restore();
      g2.textAlign = 'center'; g2.textBaseline = 'middle';
      g2.save();
      g2.translate(cx, cy);
      g2.scale(pulse, pulse);
      g2.font = '900 ' + Math.round(Math.min(W, H) * 0.3) + 'px ' + FONT;
      glow(g2, '#ffd166', 40, function () { g2.fillText('👑', 0, 0); });
      g2.restore();
      g2.globalAlpha = U.clamp((1 - k) * 3, 0, 1);
      g2.font = '900 ' + Math.round(Math.min(W, H) * 0.075) + 'px ' + FONT;
      g2.fillStyle = '#ffd166';
      glow(g2, '#ffd166', 22, function () { g2.fillText('GRAND CHAMPION', cx, cy + Math.min(W, H) * 0.24); });
      g2.font = '800 ' + Math.round(Math.min(W, H) * 0.035) + 'px ' + FONT;
      g2.fillStyle = '#ffe9a8';
      g2.fillText('3 STAGES PERFECT CLEAR', cx, cy + Math.min(W, H) * 0.3);
      g2.globalAlpha = 1;
      g2.textBaseline = 'alphabetic';
    }
    function render() {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#04060d';
      g.fillRect(0, 0, W, H);
      var off = shakeOff();
      g.save();
      g.translate(off.x, off.y);
      if (arena && phase !== 'start') {
        try { arena.draw(g); } catch (e) { }
      } else {
        arenaBg(g, W, H, T, '#0a1830');
      }
      drawParts(g);
      drawPops(g);
      if (phase === 'intro' && R) drawIntro(g);
      if (phase === 'clear') drawBaton(g);
      if (phase === 'champ') drawTrophy(g);
      g.restore();
    }

    /* -------- 루프 -------- */
    function loop(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(loop);
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      if (!paused) { T += dt; try { update(dt); } catch (e) { console.warn('[relay]', e); } }
      render();
    }

    /* -------- 시작 화면 갱신 -------- */
    function refreshStart() {
      var dSeed = hashStr('relay:' + dayKey());
      var ds = stagesFor('daily', dSeed);
      dailyStagesEl.textContent = ds.map(function (k) { return S_META[k].ico; }).join(' → ') + ' 👑';
      dailyBestEl.textContent = '최고 ' + U.num(store.daily[dayKey()] || 0);
      startBestEl.textContent = U.num(store.best) + '점';
      startChampEl.textContent = String(store.champ);
    }

    /* -------- 이벤트 연결 -------- */
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    dailyBtn.addEventListener('click', function () { sfx('tap'); startRelay('daily'); });
    freeBtn.addEventListener('click', function () { sfx('tap'); startRelay('free'); });
    $('rlPauseBtn').addEventListener('click', function () { setPaused(!paused); });
    $('rlResumeBtn').addEventListener('click', function () { setPaused(false); });
    $('rlRestartBtn').addEventListener('click', function () { setPaused(false); startRelay(R ? R.mode : 'free'); });
    $('rlHomeBtn').addEventListener('click', function () { if (api.back) api.back(); });
    $('rlOverHomeBtn').addEventListener('click', function () { if (api.back) api.back(); });
    $('rlAgainBtn').addEventListener('click', function () { startRelay(R ? R.mode : 'free'); });
    $('rlChangeBtn').addEventListener('click', function () {
      overOv.hidden = true;
      phase = 'start';
      arena = null;
      startOv.hidden = false;
      refreshStart();
      hudReset();
    });

    /* -------- 초기화 -------- */
    layout();
    refreshStart();
    render();
    raf = requestAnimationFrame(loop);

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); });
      try { ro.observe(stageEl); } catch (e) { }
    }
    window.addEventListener('resize', layout);

    /* -------- 정리 -------- */
    function destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(bannerTimer);
      if (ro) { try { ro.disconnect(); } catch (e) { } ro = null; }
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', layout);
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      root.textContent = '';
    }

    return {
      destroy: destroy,
      pause: function (on) { setPaused(!!on); },
      resize: function () { layout(); },
      __qa: {
        state: function () {
          var box = cv.getBoundingClientRect();
          return {
            phase: phase, paused: paused,
            mode: R ? R.mode : null, stages: R ? R.stages.slice() : [],
            idx: R ? R.idx : -1, key: R ? R.key : null,
            score: R ? Math.round(R.score) : 0,
            mult: Math.round(multNow() * 10) / 10,
            time: R ? Math.round(R.timeLeft * 100) / 100 : 0,
            timeMax: R ? Math.round(R.timeMax * 100) / 100 : 0,
            cleared: R ? R.cleared : 0,
            goal: R ? R.goal : 0,
            progress: (arena && arena.progress) ? arena.progress() : null,
            startOpen: !startOv.hidden, overOpen: !overOv.hidden, pauseOpen: !pauseOv.hidden,
            best: store.best, champ: store.champ, dailyBest: store.daily[dayKey()] || 0,
            banner: bannerEl.classList.contains('is-on') ? bannerEl.textContent : '',
            box: { x: box.left, y: box.top, w: box.width, h: box.height }
          };
        },
        arena: function () { return arena ? arena.debug() : null; },
        startMode: function (m) { startRelay(m); },
        forceStages: function (list) { forcedStages = (list && list.length === 3) ? list.slice() : null; },
        winStage: function () { clearStage(); },
        setTime: function (s) { if (R) { R.timeLeft = s; R.timeMax = Math.max(R.timeMax, s); } },
        setScore: function (n) { if (R) R.score = n; },
        setStreak: function (n) { if (R) R.streak = n; },
        nextStage: function () { if (R) beginStage(Math.min(2, R.idx + 1)); },
        store: function () { return store; }
      }
    };
  }

  /* ============================================================
     허브 카드 실시간 프리뷰
     ============================================================ */
  function preview(ctx, w, h, t, def) {
    var g = ctx;
    var bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#050b18');
    bg.addColorStop(0.55, '#0a1428');
    bg.addColorStop(1, '#04060d');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    /* 별 */
    g.fillStyle = 'rgba(180,220,255,.45)';
    for (var i = 0; i < 16; i++) {
      var sx = ((i * 71) % 100) / 100 * w;
      var sy = ((i * 37) % 100) / 100 * h * 0.5;
      g.fillRect(sx, sy, 1.1, 1.1);
    }
    /* 원형 아레나 */
    var cx = w / 2, cy = h * 0.46, Rr = Math.min(w, h) * 0.3;
    g.globalAlpha = 0.35;
    for (var k = 1; k <= 2; k++) {
      ring(g, cx, cy, Rr * (0.72 + k * 0.28), '#3ee7ff', 1);
    }
    g.globalAlpha = 1;
    var bg2 = g.createRadialGradient(cx, cy, 2, cx, cy, Rr);
    bg2.addColorStop(0, 'rgba(62,231,255,.22)');
    bg2.addColorStop(1, 'rgba(62,231,255,0)');
    g.fillStyle = bg2;
    g.beginPath(); g.arc(cx, cy, Rr, 0, Math.PI * 2); g.fill();

    /* 3단계 트랙 */
    var n = 3, y = h * 0.8;
    var x0 = w * 0.14, x1 = w * 0.86;
    g.strokeStyle = 'rgba(120,180,255,.35)';
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
    var icons = ['⚡', '🎯', '👑'];
    for (var j = 0; j < n; j++) {
      var nx = x0 + (x1 - x0) * j / (n - 1);
      var on = (Math.floor(t / 900) % 3) === j;
      g.globalAlpha = on ? 1 : 0.5;
      glow(g, on ? '#ffd166' : '#3ee7ff', on ? 14 : 6, function () {
        dot(g, nx, y, on ? 5.5 : 3.6, on ? '#ffe9a8' : '#7ff3ff');
      });
      g.globalAlpha = on ? 0.95 : 0.4;
      g.font = '900 ' + Math.round(h * 0.11) + 'px ' + FONT;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(icons[j], nx, y - h * 0.16);
      g.globalAlpha = 1;
    }
    /* 달리는 배턴 */
    var prog = (t / 2400) % 1;
    var bx = x0 + (x1 - x0) * prog;
    g.globalCompositeOperation = 'lighter';
    for (var q = 4; q >= 0; q--) {
      g.globalAlpha = 0.1 * (5 - q);
      dot(g, bx - q * w * 0.02, y, 4.4 - q * 0.5, '#ffd166');
    }
    g.globalAlpha = 1;
    dot(g, bx, y, 3.4, '#fff3c9');
    g.globalCompositeOperation = 'source-over';

    /* 탄막 점 */
    g.globalCompositeOperation = 'lighter';
    for (var m = 0; m < 9; m++) {
      var a = t / 700 + m * 0.7;
      var rr2 = Rr * (0.25 + (m % 3) * 0.25);
      dot(g, cx + Math.cos(a) * rr2, cy + Math.sin(a * 1.3) * rr2 * 0.8, 1.7, m % 2 ? 'rgba(255,86,209,.85)' : 'rgba(127,243,255,.85)');
    }
    g.globalCompositeOperation = 'source-over';
    g.textBaseline = 'alphabetic';

    /* 비네트 */
    var vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.5)');
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
  }

  /* ============================================================
     등록
     ============================================================ */
  GL.register({
    id: 'relay',
    title: '네온 릴레이 챌린지: 마스터 투어',
    icon: '👑',
    genre: 'action',
    badge: '액션·아케이드',
    accent: '#ffd166',
    desc: '6종 네온 아레나에서 3스테이지를 잇달아 돌파하는 릴레이. 탄막 회피·스나이프·바운스·리듬·체인·보스 코어를 오늘의 데일리(날짜 고정) 또는 프리 랜덤 투어로, 콤보 배수 ×3.0과 +3초 배턴 보너스.',
    keywords: '릴레이 relay 메들리 챌린지 데일리 데일리릴레이 투어 아레나 탄막 스나이프 바운스 리듬 체인 보스 코어 그랜드 챔피언 마스터',
    isNew: false,
    best: function (v) { return U.num(v) + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
