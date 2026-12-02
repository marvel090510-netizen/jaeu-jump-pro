(function () {
  "use strict";

  const W = 480;
  const H = 854;
  const TAU = Math.PI * 2;

  // 구형 사파리 대비: ctx.roundRect 폴리필
  (function ensureRoundRect() {
    const proto = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (!proto || typeof proto.roundRect === "function") return;
    proto.roundRect = function (x, y, w, h, r) {
      const rr = Math.min(typeof r === "number" ? Math.abs(r) : 0, Math.abs(w) / 2, Math.abs(h) / 2);
      this.moveTo(x + rr, y);
      this.arcTo(x + w, y, x + w, y + h, rr);
      this.arcTo(x + w, y + h, x, y + h, rr);
      this.arcTo(x, y + h, x, y, rr);
      this.arcTo(x, y, x + w, y, rr);
      this.closePath();
      return this;
    };
  })();

  function fmtScore(v) {
    const n = Math.round(Number(v) || 0);
    return n.toLocaleString("ko-KR");
  }
  const ACCENT = "#ff8f6b";
  const GAME_TITLE = "터보 드리프트 대시";
  const INSTRUCTIONS =
    "차량을 피하며 목표 거리까지 주행|좌우 드래그 또는 방향키로 조향|코인을 모아 콤보를 이어가세요";
  const POWER_NAMES = ["터보 무적", "코인 자석", "차량 실드"];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function distance(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  function isTyping(target) {
    if (!(target instanceof Element)) return false;
    return Boolean(
      target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
      ),
    );
  }

  function preview(ctx, w, h, t) {
    const s = t * 0.001;
    ctx.fillStyle = "#12182a";
    ctx.fillRect(0, 0, w, h);
    const l = w * 0.22, r = w * 0.78;
    ctx.fillStyle = "#28324a";
    ctx.fillRect(l, 0, r - l, h);
    ctx.strokeStyle = "#ffdf8e";
    ctx.lineWidth = Math.min(w, h) * 0.018;
    ctx.beginPath();
    ctx.moveTo(l, 0); ctx.lineTo(l, h);
    ctx.moveTo(r, 0); ctx.lineTo(r, h);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,.4)";
    ctx.lineWidth = Math.min(w, h) * 0.014;
    const dash = h * 0.14;
    const off = (s * 150) % (dash * 2);
    for (const lx of [w * 0.365, w * 0.635]) {
      for (let y = -dash * 2 + off; y < h + dash; y += dash * 2) {
        ctx.beginPath();
        ctx.moveTo(lx, y);
        ctx.lineTo(lx, y + dash * 0.55);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 2; i += 1) {
      const y = ((s * 120 + i * h * 0.52) % (h * 1.2)) - h * 0.1;
      const x = w / 2 + Math.sin(i * 2.1 + 1) * w * 0.18;
      ctx.fillStyle = i ? "#ba8bff" : "#ff728c";
      ctx.beginPath();
      ctx.roundRect(x - w * 0.05, y - h * 0.06, w * 0.1, h * 0.12, w * 0.018);
      ctx.fill();
    }
    const cx = w / 2 + Math.sin(s * 1.5) * w * 0.2;
    ctx.save();
    ctx.translate(cx, h * 0.74);
    ctx.rotate(Math.cos(s * 1.5) * 0.15);
    ctx.shadowColor = "#5fe7ff";
    ctx.shadowBlur = Math.min(w, h) * 0.09;
    ctx.fillStyle = "#5fe7ff";
    ctx.beginPath();
    ctx.roundRect(-w * 0.055, -h * 0.075, w * 0.11, h * 0.15, w * 0.02);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#bfeaff";
    ctx.beginPath();
    ctx.roundRect(-w * 0.038, -h * 0.04, w * 0.076, h * 0.04, w * 0.012);
    ctx.fill();
    ctx.restore();
  }

  GameLand.register({
    id: "drift",
    title: GAME_TITLE,
    icon: "🏎️",
    genre: "action",
    accent: ACCENT,
    badge: "레이싱·스피드",
    desc: "3차선 네온 도로에서 차를 피하고 코인을 모아 5스테이지를 완주하세요. 터보·코인 자석·차량 실드 아이템과 콤보 배수.",
    keywords: "레이싱 드리프트 자동차 달리기 스피드 코인 질주 고속도로",
    best: function (v) { return fmtScore(v) + "점"; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create(root, api) {
      const previousPosition = root.style.position;
      const previousOverflow = root.style.overflow;
      const wrapper = document.createElement("div");
      wrapper.style.cssText = [
        "position:relative",
        "width:100%",
        "height:100%",
        "display:flex",
        "align-items:center",
        "justify-content:center",
        "overflow:hidden",
        "touch-action:none",
        "user-select:none",
        "-webkit-user-select:none",
        "background:#080d23",
        "border-radius:16px",
      ].join(";");
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      canvas.style.cssText =
        "display:block;width:" + W + "px;height:" + H + "px;touch-action:none;outline:none;border-radius:16px";
      canvas.tabIndex = 0;
      canvas.setAttribute(
        "aria-label",
        GAME_TITLE +
          " 게임 화면. 방향키와 스페이스, 1~3 키를 사용할 수 있습니다.",
      );
      wrapper.appendChild(canvas);
      root.appendChild(wrapper);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        wrapper.textContent = "이 브라우저는 캔버스를 지원하지 않습니다.";
        return {
          destroy() {
            wrapper.remove();
          },
        };
      }

      let raf = 0;
      let destroyed = false;
      let lastTime = 0;
      let viewScale = 1;
      let viewDpr = 1;

      function layout() {
        const rect = wrapper.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const fit = Math.min(rect.width / W, rect.height / H);
        viewScale = fit > 0 ? fit : 1;
        viewDpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.style.width = Math.max(1, Math.round(W * viewScale)) + "px";
        canvas.style.height = Math.max(1, Math.round(H * viewScale)) + "px";
        const bw = Math.max(1, Math.round(W * viewScale * viewDpr));
        const bh = Math.max(1, Math.round(H * viewScale * viewDpr));
        if (canvas.width !== bw || canvas.height !== bh) {
          canvas.width = bw;
          canvas.height = bh;
        }
      }
      let state;
      let game;
      const keys = new Set();
      const particles = [];
      const floats = [];
      const stars = Array.from({ length: 45 }, () => ({
        x: random(0, W),
        y: random(0, H),
        size: random(0.5, 2),
        phase: random(0, TAU),
      }));
      const listeners = [];

      function listen(target, name, handler, options) {
        target.addEventListener(name, handler, options);
        listeners.push(() =>
          target.removeEventListener(name, handler, options),
        );
      }

      function sound(name) {
        const s = api && api.sfx;
        if (!s) return;
        try {
          if (name === "win") s.win();
          else if (name === "gameover") s.lose();
          else if (name === "combo") s.combo(state ? state.combo : 1);
          else if (name === "start") s.power();
          else if (name === "hit") s.click();
          else if (name === "pop") s.tap();
          else if (typeof s[name] === "function") s[name]();
        } catch (_) {
          /* 사운드 실패가 게임을 멈추지 않게 */
        }
      }

      function reset() {
        keys.clear();
        particles.length = 0;
        floats.length = 0;
        state = {
          mode: "ready",
          score: 0,
          stage: 1,
          lives: 3,
          combo: 0,
          comboClock: 0,
          fever: 0,
          feverClock: 0,
          shake: 0,
          time: 0,
          charges: [2, 2, 2],
          status: "",
          statusClock: 0,
          resultSaved: false,
          pointerDown: false,
        };
        game = makeGame();
        game.reset();
      }

      function announce(message, duration = 1.8) {
        state.status = message;
        state.statusClock = duration;
      }

      function start() {
        if (state.mode !== "ready") return;
        state.mode = "playing";
        if (typeof api?.addPlay === "function") {
          try { api.addPlay(); } catch (_) {}
        }
        sound("start");
        announce("STAGE " + state.stage);
        if (game.start) game.start();
      }

      function finish(won) {
        if (state.mode !== "playing") return;
        state.mode = won ? "won" : "lost";
        keys.clear();
        sound(won ? "win" : "gameover");
        if (!state.resultSaved) {
          state.resultSaved = true;
          if (typeof api?.setBest === "function") {
            try {
              api.setBest(Math.floor(state.score));
            } catch (_) {
              /* Host error does not duplicate rewards. */
            }
          }
          if (typeof api?.addCoins === "function") {
            try {
              api.addCoins(Math.min(40, Math.floor(state.score / 100)), GAME_TITLE + " " + state.score + "점");
            } catch (_) {
              /* Host error does not duplicate rewards. */
            }
          }
        }
        burst(W / 2, 390, won ? ACCENT : "#ff5a86", 35);
      }

      function nextStage() {
        if (state.mode !== "playing") return;
        if (state.stage >= 5) {
          finish(true);
          return;
        }
        state.stage += 1;
        state.charges = state.charges.map((n) => Math.min(3, n + 1));
        announce("STAGE " + state.stage + "  ·  아이템 +1");
        sound("win");
        game.setupStage();
      }

      function award(base, x, y) {
        if (state.mode !== "playing") return;
        state.combo += 1;
        state.comboClock = 4;
        const multiplier = Math.min(5, 1 + Math.floor(state.combo / 3));
        const points = Math.round(
          base * multiplier * (state.fever > 0 ? 2 : 1),
        );
        state.score += points;
        floats.push({
          x,
          y,
          text: "+" + points + "!",
          life: 1,
          vy: -45,
          color: state.fever ? "#ffe46b" : "#ffffff",
        });
        if (state.combo % 3 === 0) {
          sound("combo");
          state.shake = Math.max(state.shake, 5);
        } else {
          sound("pop");
        }
        if (state.combo >= 8 && state.feverClock <= 0) {
          state.fever = 8;
          state.feverClock = 14;
          announce("FEVER TIME! 점수 2배", 1.5);
          burst(x, y, "#ffe46b", 18);
        }
        return points;
      }

      function hurt(message = "앗!") {
        if (state.mode !== "playing") return;
        state.lives -= 1;
        state.combo = 0;
        state.comboClock = 0;
        state.shake = 12;
        sound("hit");
        announce(message);
        if (state.lives <= 0) finish(false);
      }

      function burst(x, y, color = ACCENT, count = 12) {
        for (let i = 0; i < count; i++) {
          const angle = random(0, TAU);
          const speed = random(35, 210);
          particles.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: random(0.35, 0.95),
            max: 0.95,
            size: random(2, 5),
            color,
          });
        }
        if (particles.length > 350) particles.splice(0, particles.length - 350);
      }

      function power(index) {
        if (state.mode !== "playing" || state.charges[index] <= 0) return;
        const consumed = game.usePower(index);
        if (consumed === false) {
          announce("지금은 사용할 수 없어요", 0.8);
          return;
        }
        state.charges[index] -= 1;
        sound("combo");
        burst(85 + index * 155, 790, ACCENT, 14);
      }

      function rounded(x, y, w, h, r, fill, stroke) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, r);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.stroke();
        }
      }

      function text(value, x, y, size = 18, color = "#fff", align = "center") {
        ctx.fillStyle = color;
        ctx.font = "700 " + size + "px system-ui, sans-serif";
        ctx.textAlign = align;
        ctx.textBaseline = "middle";
        ctx.fillText(String(value), x, y);
      }

      function glow(color, blur = 14) {
        ctx.shadowColor = color;
        ctx.shadowBlur = blur;
      }

      function circle(x, y, radius, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
      }

      function panel(x, y, w, h) {
        rounded(x, y, w, h, 16, "rgba(15,25,52,.9)", "rgba(130,175,255,.24)");
      }

      function drawBackground() {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#10132f");
        bg.addColorStop(1, "#050a19");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        for (const star of stars) {
          const alpha =
            0.2 + (0.35 * (1 + Math.sin(state.time * 2 + star.phase))) / 2;
          ctx.fillStyle = "rgba(170,205,255," + alpha + ")";
          ctx.fillRect(star.x, star.y, star.size, star.size);
        }
        if (state.fever > 0) {
          ctx.strokeStyle = "rgba(255,222,70,.65)";
          ctx.lineWidth = 5;
          ctx.strokeRect(4, 4, W - 8, H - 8);
        }
      }

      function drawHUD() {
        panel(12, 10, 456, 103);
        text(GAME_TITLE, 25, 33, 19, "#f5f8ff", "left");
        text("STAGE " + state.stage + "/5", 455, 32, 14, ACCENT, "right");
        text("SCORE  " + state.score, 25, 65, 20, "#fff", "left");
        text("♥ " + state.lives, 455, 65, 19, "#ff6c9a", "right");
        const multiplier = Math.min(5, 1 + Math.floor(state.combo / 3));
        text(
          "COMBO " + state.combo + "  ×" + multiplier,
          25,
          93,
          13,
          "#a6c9ff",
          "left",
        );
        text(
          state.fever > 0
            ? "FEVER " + state.fever.toFixed(1) + "s"
            : "8 COMBO → FEVER",
          455,
          93,
          12,
          "#ffe46b",
          "right",
        );
      }

      function drawPowers() {
        panel(10, 746, 460, 98);
        text("아이템 · 터치 또는 1 / 2 / 3", 240, 759, 12, "#8fa9d0");
        for (let i = 0; i < 3; i++) {
          const x = 18 + i * 151;
          rounded(
            x,
            775,
            143,
            57,
            10,
            state.charges[i] ? "rgba(44,68,114,.8)" : "rgba(40,45,60,.7)",
            "rgba(150,190,255,.3)",
          );
          text(i + 1 + "  " + POWER_NAMES[i], x + 71, 792, 14, "#f3f6ff");
          text(
            "남은 횟수 " + state.charges[i],
            x + 71,
            815,
            12,
            state.charges[i] ? ACCENT : "#8792a9",
          );
        }
      }

      function drawEffects() {
        for (const p of particles) {
          ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
          glow(p.color, 8);
          circle(p.x, p.y, p.size, p.color);
        }
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        for (const f of floats) {
          ctx.globalAlpha = clamp(f.life, 0, 1);
          glow(f.color, 9);
          text(f.text, f.x, f.y, 20, f.color);
        }
        ctx.globalAlpha = 1;
        ctx.shadowBlur = 0;
        if (state.statusClock > 0) {
          rounded(
            68,
            120,
            344,
            34,
            12,
            "rgba(7,13,32,.86)",
            "rgba(255,255,255,.15)",
          );
          text(state.status, 240, 137, 15, "#ffe98a");
        }
      }

      function drawOverlay() {
        if (state.mode === "playing") return;
        ctx.fillStyle = "rgba(2,5,17,.78)";
        ctx.fillRect(0, 0, W, H);
        panel(28, 240, 424, 350);
        glow(ACCENT, 18);
        const heading =
          state.mode === "ready"
            ? GAME_TITLE
            : state.mode === "won"
              ? "완벽한 클리어!"
              : "게임 오버";
        text(heading, 240, 290, 27, "#fff");
        ctx.shadowBlur = 0;
        if (state.mode === "ready") {
          const lines = INSTRUCTIONS.split("|");
          lines.forEach((line, i) =>
            text(line, 240, 342 + i * 27, 14, "#c7d9f5"),
          );
        } else {
          text("최종 점수  " + state.score, 240, 350, 22, "#fff");
          text(
            "획득 코인  " + Math.floor(state.score / 100),
            240,
            385,
            16,
            "#ffe46b",
          );
          text(
            "진행 스테이지  " + state.stage + " / 5",
            240,
            415,
            14,
            "#bbcee8",
          );
        }
        rounded(105, 493, 270, 62, 16, ACCENT);
        text(
          state.mode === "ready" ? "시작하기" : "다시하기",
          240,
          524,
          21,
          "#07101d",
        );
        text("터치 / 클릭 또는 Enter", 240, 562, 12, "#a7bad4");
      }

      function updateEffects(dt) {
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= Math.exp(-1.8 * dt);
          p.vy = p.vy * Math.exp(-1.8 * dt) + 75 * dt;
          p.life -= dt;
          if (p.life <= 0) particles.splice(i, 1);
        }
        for (let i = floats.length - 1; i >= 0; i--) {
          floats[i].y += floats[i].vy * dt;
          floats[i].life -= dt;
          if (floats[i].life <= 0) floats.splice(i, 1);
        }
      }

      let paused = false;

      function loop(timestamp) {
        if (destroyed) return;
        const dt = paused
          ? 0
          : lastTime
            ? Math.min((timestamp - lastTime) / 1000, 0.033)
            : 0;
        lastTime = timestamp;
        state.time += dt;
        state.shake = Math.max(0, state.shake - 23 * dt);
        state.statusClock = Math.max(0, state.statusClock - dt);
        updateEffects(dt);
        if (state.mode === "playing") {
          state.comboClock = Math.max(0, state.comboClock - dt);
          if (state.comboClock === 0) state.combo = 0;
          state.fever = Math.max(0, state.fever - dt);
          state.feverClock = Math.max(0, state.feverClock - dt);
          game.update(dt);
        }
        ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
        ctx.save();
        if (state.shake)
          ctx.translate(
            random(-state.shake, state.shake),
            random(-state.shake, state.shake),
          );
        drawBackground();
        game.draw();
        drawHUD();
        drawPowers();
        drawEffects();
        drawOverlay();
        ctx.restore();
        raf = requestAnimationFrame(loop);
      }

      function point(event) {
        const r = canvas.getBoundingClientRect();
        return {
          x: ((event.clientX - r.left) * W) / r.width,
          y: ((event.clientY - r.top) * H) / r.height,
        };
      }

      function pointerDown(event) {
        if (paused) return;
        event.preventDefault();
        canvas.focus({ preventScroll: true });
        if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
        const p = point(event);
        if (state.mode !== "playing") {
          if (p.x >= 105 && p.x <= 375 && p.y >= 493 && p.y <= 555) {
            if (state.mode !== "ready") reset();
            start();
          }
          return;
        }
        if (p.y >= 775 && p.y <= 832) {
          const index = Math.floor((p.x - 18) / 151);
          if (index >= 0 && index < 3) power(index);
          return;
        }
        state.pointerDown = true;
        if (game.pointerDown) game.pointerDown(p.x, p.y, event);
      }

      function pointerMove(event) {
        if (!state.pointerDown || state.mode !== "playing") return;
        event.preventDefault();
        const p = point(event);
        if (game.pointerMove) game.pointerMove(p.x, p.y, event);
      }

      function pointerUp(event) {
        state.pointerDown = false;
        if (game.pointerUp) game.pointerUp(event);
      }

      function keyDown(event) {
        if (isTyping(event.target) || isTyping(document.activeElement)) return;
        const key = event.key.toLowerCase();
        const handled = [
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
          " ",
          "enter",
          "1",
          "2",
          "3",
          "w",
          "a",
          "s",
          "d",
          "f",
        ].includes(key);
        if (handled) event.preventDefault();
        keys.add(key);
        if (event.repeat) return;
        if (state.mode !== "playing") {
          if (key === "enter" || key === " ") {
            if (state.mode !== "ready") reset();
            start();
          }
          return;
        }
        if (["1", "2", "3"].includes(key)) power(Number(key) - 1);
        else if (game.keyDown) game.keyDown(key);
      }

      function keyUp(event) {
        keys.delete(event.key.toLowerCase());
      }

      function blur() {
        keys.clear();
        state.pointerDown = false;
      }

      listen(canvas, "pointerdown", pointerDown);
      listen(canvas, "pointermove", pointerMove);
      listen(canvas, "pointerup", pointerUp);
      listen(canvas, "pointercancel", pointerUp);
      listen(window, "keydown", keyDown);
      listen(window, "keyup", keyUp);
      listen(window, "blur", blur);
      listen(canvas, "contextmenu", (event) => event.preventDefault());
      listen(window, "resize", layout);

      function makeGame() {
        let car,
          traffic,
          coins,
          distanceRun,
          target,
          spawn,
          coinTimer,
          invincible,
          turbo,
          magnet,
          roadPhase,
          crashes;

        function setupStage() {
          car = { x: 240, y: 625, velocity: 0 };
          traffic = [];
          coins = [];
          distanceRun = 0;
          target = 1100 + 200 * state.stage;
          spawn = 0.8;
          coinTimer = 0.5;
          invincible = 1;
          turbo = 0;
          magnet = 0;
          roadPhase = 0;
          crashes = 0;
        }

        function reset() {
          setupStage();
        }

        function spawnTraffic() {
          const lane = Math.floor(random(0, 3));
          const positions = [145, 240, 335];
          traffic.push({
            x: positions[lane] + random(-9, 9),
            y: 145,
            speed: random(100, 180),
            color: ["#ff728c", "#ba8bff", "#ffb067"][Math.floor(random(0, 3))],
          });
        }

        function spawnCoin() {
          const positions = [145, 240, 335];
          coins.push({
            x: positions[Math.floor(random(0, 3))],
            y: 155,
            rotation: 0,
          });
        }

        function update(dt) {
          invincible = Math.max(0, invincible - dt);
          turbo = Math.max(0, turbo - dt);
          magnet = Math.max(0, magnet - dt);
          const speed = turbo > 0 ? 330 : 220 + state.stage * 20;
          roadPhase = (roadPhase + speed * dt) % 90;
          distanceRun += speed * dt * 0.35;
          let steer = 0;
          if (keys.has("arrowleft") || keys.has("a")) steer--;
          if (keys.has("arrowright") || keys.has("d")) steer++;
          car.velocity += steer * 1150 * dt;
          car.velocity *= Math.exp(-3 * dt);
          car.x = clamp(car.x + car.velocity * dt, 108, 372);
          if (car.x === 108 || car.x === 372) car.velocity *= 0.3;
          spawn -= dt;
          coinTimer -= dt;
          if (spawn <= 0) {
            spawnTraffic();
            spawn = Math.max(0.48, 1.5 - state.stage * 0.12);
          }
          if (coinTimer <= 0) {
            spawnCoin();
            coinTimer = 0.7;
          }
          for (let i = traffic.length - 1; i >= 0; i--) {
            const t = traffic[i];
            t.y += (speed - t.speed * 0.45) * dt;
            if (
              Math.abs(t.x - car.x) < 42 &&
              Math.abs(t.y - car.y) < 65 &&
              invincible <= 0
            ) {
              traffic.splice(i, 1);
              invincible = 2;
              crashes++;
              burst(car.x, car.y, "#ff879d", 22);
              hurt("충돌! 생명 -1");
              if (state.mode !== "playing") return;
            } else if (t.y > 760) {
              traffic.splice(i, 1);
              award(20, car.x, 590);
            }
          }
          for (let i = coins.length - 1; i >= 0; i--) {
            const c = coins[i];
            c.y += speed * dt;
            c.rotation += dt * 5;
            if (magnet > 0 && distance(c.x, c.y, car.x, car.y) < 150)
              c.x += (car.x - c.x) * Math.min(1, dt * 7);
            if (distance(c.x, c.y, car.x, car.y) < 38) {
              coins.splice(i, 1);
              award(45, c.x, c.y);
              burst(c.x, c.y, "#ffe278", 10);
            } else if (c.y > 760) coins.splice(i, 1);
          }
          if (distanceRun >= target) {
            award(400 + Math.max(0, 200 - crashes * 50), 240, 390);
            nextStage();
          }
        }

        function move(x, y) {
          if (y < 160 || y > 745) return;
          const previous = car.x;
          car.x = clamp(x, 108, 372);
          car.velocity = clamp((car.x - previous) * 8, -360, 360);
        }

        function drawCar(x, y, color, tilt = 0) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(tilt);
          glow(color, 14);
          rounded(-22, -36, 44, 72, 12, color);
          ctx.shadowBlur = 0;
          rounded(-16, -20, 32, 21, 5, "#bfeaff");
          rounded(-15, 15, 30, 11, 4, "#253554");
          rounded(-26, -25, 5, 17, 2, "#101826");
          rounded(21, -25, 5, 17, 2, "#101826");
          rounded(-26, 12, 5, 17, 2, "#101826");
          rounded(21, 12, 5, 17, 2, "#101826");
          ctx.restore();
        }

        function draw() {
          rounded(78, 158, 324, 568, 16, "#222b3e", "#8298b4");
          ctx.fillStyle = "#34425a";
          ctx.fillRect(91, 162, 298, 559);
          ctx.strokeStyle = "#ffdf8e";
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(97, 164);
          ctx.lineTo(97, 719);
          ctx.moveTo(383, 164);
          ctx.lineTo(383, 719);
          ctx.stroke();
          ctx.strokeStyle = "rgba(255,255,255,.45)";
          ctx.lineWidth = 3;
          for (const x of [192, 288])
            for (let y = 160 + roadPhase - 90; y < 720; y += 90) {
              ctx.beginPath();
              ctx.moveTo(x, y);
              ctx.lineTo(x, y + 45);
              ctx.stroke();
            }
          for (const c of coins) {
            glow("#ffd866", 10);
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.scale(Math.max(0.2, Math.abs(Math.cos(c.rotation))), 1);
            circle(0, 0, 13, "#ffd866");
            circle(0, 0, 7, "#fff3b1");
            ctx.restore();
          }
          for (const t of traffic) drawCar(t.x, t.y, t.color);
          if (invincible <= 0 || Math.floor(invincible * 8) % 2 === 0)
            drawCar(
              car.x,
              car.y,
              "#5fe7ff",
              clamp(car.velocity / 900, -0.3, 0.3),
            );
          ctx.shadowBlur = 0;
          panel(95, 165, 290, 37);
          text(
            "거리 " +
              Math.min(target, Math.floor(distanceRun)) +
              " / " +
              target,
            240,
            183,
            14,
            "#fff",
          );
          text(
            "좌우 드래그 / 방향키 · 코인을 모으세요",
            240,
            736,
            12,
            "#a7c0df",
          );
        }

        function usePower(index) {
          if (index === 0) {
            turbo = 6;
            invincible = Math.max(invincible, 6);
            announce("터보 + 무적 6초");
          }
          if (index === 1) {
            magnet = 8;
            announce("코인 자석 8초");
          }
          if (index === 2) {
            invincible = Math.max(invincible, 7);
            announce("차량 실드 7초");
          }
        }

        return {
          reset,
          setupStage,
          update,
          draw,
          usePower,
          debug() { return { car: { x: Math.round(car.x), v: Math.round(car.velocity) }, distance: Math.round(distanceRun), target: target, traffic: traffic.length, coins: coins.length, crashes: crashes }; },
          pointerDown: move,
          pointerMove: move,
        };
      }

      layout();
      reset();
      raf = requestAnimationFrame(loop);
      return {
        __qa: {
          state() {
            return {
              mode: state.mode,
              score: state.score,
              stage: state.stage,
              lives: state.lives,
              combo: state.combo,
              fever: state.fever,
              charges: state.charges.slice(),
              overlay: state.mode !== "playing",
            };
          },
          debug() { return game.debug ? game.debug() : null; },
          start() { if (state.mode !== "ready") reset(); start(); },
          addScore(n) { state.score += Math.max(0, Math.round(n || 0)); },
          setCharges(a) { state.charges = a.slice(); },
          hurt(n) { for (let i = 0; i < Math.max(1, n || 1); i += 1) hurt("QA"); },
          next() { nextStage(); },
          forceOver() { finish(false); },
          finishWin() { finish(true); },
          layout() { layout(); },
          reset() { reset(); }
        },
        resize() { layout(); },
        pause() { paused = true; },
        resume() { paused = false; lastTime = 0; },
        destroy() {
          if (destroyed) return;
          destroyed = true;
          cancelAnimationFrame(raf);
          listeners.forEach((remove) => remove());
          keys.clear();
          particles.length = 0;
          floats.length = 0;
          wrapper.remove();
          root.style.position = previousPosition;
          root.style.overflow = previousOverflow;
        },
      };
    },
  });
})();
