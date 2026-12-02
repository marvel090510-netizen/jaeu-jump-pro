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
  const ACCENT = "#65eaff";
  const GAME_TITLE = "네온 에어하키";
  const INSTRUCTIONS =
    "퍽을 상대 골대에 3번 넣어 승리!|패들을 드래그하거나 방향키로 이동|실점 3번이면 게임 종료";
  const POWER_NAMES = ["상대 슬로우", "패들 확대", "골대 실드"];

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
    ctx.fillStyle = "#0a1024";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(101,234,255,.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.07, h * 0.07, w * 0.86, h * 0.86);
    ctx.strokeStyle = "rgba(101,234,255,.32)";
    ctx.beginPath();
    ctx.moveTo(w * 0.07, h * 0.5);
    ctx.lineTo(w * 0.93, h * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.1, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = "#ff658a";
    ctx.fillRect(w * 0.34, h * 0.06, w * 0.32, h * 0.02);
    ctx.fillStyle = "#63eafa";
    ctx.fillRect(w * 0.34, h * 0.92, w * 0.32, h * 0.02);
    const r = Math.min(w, h);
    const p1x = w / 2 + Math.sin(s * 1.7) * w * 0.23;
    const p1y = h * 0.78 + Math.cos(s * 2.3) * h * 0.05;
    const p2x = w / 2 + Math.sin(s * 1.4 + 2) * w * 0.19;
    const p2y = h * 0.22 + Math.cos(s * 1.9) * h * 0.04;
    ctx.shadowBlur = r * 0.08;
    ctx.fillStyle = "#e84970";
    ctx.shadowColor = "#ff648b";
    ctx.beginPath(); ctx.arc(p2x, p2y, r * 0.06, 0, TAU); ctx.fill();
    ctx.fillStyle = "#24c8e4";
    ctx.shadowColor = "#59eeff";
    ctx.beginPath(); ctx.arc(p1x, p1y, r * 0.064, 0, TAU); ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.shadowColor = "#bdf4ff";
    ctx.beginPath();
    ctx.arc(w / 2 + Math.sin(s * 2.6) * w * 0.3, h / 2 + Math.sin(s * 3.9) * h * 0.28, r * 0.03, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  GameLand.register({
    id: "air-hockey",
    title: GAME_TITLE,
    icon: "🏒",
    genre: "action",
    accent: ACCENT,
    badge: "스포츠·아케이드",
    desc: "AI를 상대로 3골을 먼저 넣으면 승리! 패들을 드래그해 퍽을 쳐내는 네온 에어하키 — 5스테이지와 3종 아이템(상대 슬로우·패들 확대·골대 실드).",
    keywords: "에어하키 하키 퍽 스포츠 패들 네온 대전 순발력",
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
        const field = { left: 30, right: 450, top: 165, bottom: 720 };
        let puck,
          player,
          rival,
          playerGoals,
          rivalGoals,
          freeze,
          wide,
          shield,
          serve,
          lastPlayer;

        function setupStage() {
          player = { x: 240, y: 645, radius: 29 };
          rival = { x: 240, y: 220, radius: 28 };
          puck = { x: 240, y: 440, vx: random(-100, 100), vy: 145, radius: 16 };
          lastPlayer = { x: player.x, y: player.y };
          playerGoals = 0;
          rivalGoals = 0;
          freeze = 0;
          wide = 0;
          shield = 0;
          serve = 0.8;
        }

        function reset() {
          setupStage();
        }

        function collidePaddle(paddle, movingX, movingY, isPlayer) {
          const dx = puck.x - paddle.x;
          const dy = puck.y - paddle.y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const overlap = puck.radius + paddle.radius - dist;
          if (overlap <= 0) return;
          const nx = dx / dist;
          const ny = dy / dist;
          puck.x += nx * overlap;
          puck.y += ny * overlap;
          const impact = Math.max(170, Math.hypot(puck.vx, puck.vy) * 0.85);
          puck.vx = nx * impact + clamp(movingX * 0.35, -220, 220);
          puck.vy = ny * impact + clamp(movingY * 0.35, -220, 220);
          if (isPlayer && puck.vy > -90) puck.vy = -130;
          if (!isPlayer && puck.vy < 90) puck.vy = 130;
          const speed = Math.hypot(puck.vx, puck.vy);
          if (speed > 650) {
            puck.vx *= 650 / speed;
            puck.vy *= 650 / speed;
          }
          burst(puck.x, puck.y, isPlayer ? "#65f6ff" : "#ff6a98", 8);
          if (isPlayer) award(15, puck.x, puck.y);
          else sound("hit");
        }

        function afterGoal(scored) {
          if (scored) {
            playerGoals++;
            award(200 + state.stage * 30, 240, 195);
            burst(240, 170, "#70f9ff", 28);
            announce("GOAL! " + playerGoals + " : " + rivalGoals);
            if (playerGoals >= 3) {
              nextStage();
              return;
            }
          } else if (shield > 0) {
            shield = 0;
            announce("실드가 골을 막았어요!");
            burst(240, 710, "#ffe777", 20);
          } else {
            rivalGoals++;
            hurt("상대에게 실점!");
            if (state.mode !== "playing") return;
          }
          puck.x = 240;
          puck.y = 440;
          puck.vx = random(-120, 120);
          puck.vy = scored ? 150 : -150;
          serve = 0.8;
        }

        function update(dt) {
          freeze = Math.max(0, freeze - dt);
          wide = Math.max(0, wide - dt);
          shield = Math.max(0, shield - dt);
          player.radius = wide > 0 ? 43 : 29;
          let mx = 0;
          let my = 0;
          if (keys.has("arrowleft") || keys.has("a")) mx--;
          if (keys.has("arrowright") || keys.has("d")) mx++;
          if (keys.has("arrowup") || keys.has("w")) my--;
          if (keys.has("arrowdown") || keys.has("s")) my++;
          player.x = clamp(
            player.x + mx * 320 * dt,
            field.left + player.radius,
            field.right - player.radius,
          );
          player.y = clamp(
            player.y + my * 320 * dt,
            462,
            field.bottom - player.radius,
          );
          const pvx = (player.x - lastPlayer.x) / Math.max(dt, 0.001);
          const pvy = (player.y - lastPlayer.y) / Math.max(dt, 0.001);
          lastPlayer.x = player.x;
          lastPlayer.y = player.y;
          const targetX = puck.vy < 0 ? puck.x : 240;
          const targetY = puck.y < 435 ? clamp(puck.y - 50, 205, 370) : 240;
          const aiSpeed = freeze > 0 ? 25 : 125 + state.stage * 30;
          const oldX = rival.x;
          const oldY = rival.y;
          const d = Math.hypot(targetX - rival.x, targetY - rival.y) || 1;
          rival.x += ((targetX - rival.x) / d) * Math.min(d, aiSpeed * dt);
          rival.y += ((targetY - rival.y) / d) * Math.min(d, aiSpeed * dt);
          rival.x = clamp(rival.x, 60, 420);
          rival.y = clamp(rival.y, 195, 410);
          if (serve > 0) {
            serve -= dt;
            return;
          }
          // Small physics steps reduce tunnelling at high puck speeds.
          const steps = Math.max(
            1,
            Math.ceil((Math.hypot(puck.vx, puck.vy) * dt) / 8),
          );
          for (let i = 0; i < steps; i++) {
            puck.x += (puck.vx * dt) / steps;
            puck.y += (puck.vy * dt) / steps;
            if (
              puck.x < field.left + puck.radius ||
              puck.x > field.right - puck.radius
            ) {
              puck.x = clamp(
                puck.x,
                field.left + puck.radius,
                field.right - puck.radius,
              );
              puck.vx *= -1;
              sound("hit");
            }
            const inGoal = puck.x > 170 && puck.x < 310;
            if (puck.y < field.top + puck.radius && !inGoal) {
              puck.y = field.top + puck.radius;
              puck.vy = Math.abs(puck.vy);
            }
            if (puck.y > field.bottom - puck.radius && !inGoal) {
              puck.y = field.bottom - puck.radius;
              puck.vy = -Math.abs(puck.vy);
            }
            if (puck.y < field.top - 10) {
              afterGoal(true);
              return;
            }
            if (puck.y > field.bottom + 10) {
              afterGoal(false);
              return;
            }
            collidePaddle(player, pvx, pvy, true);
            collidePaddle(
              rival,
              (rival.x - oldX) / Math.max(dt, 0.001),
              (rival.y - oldY) / Math.max(dt, 0.001),
              false,
            );
          }
          puck.vx *= Math.exp(-0.03 * dt);
          puck.vy *= Math.exp(-0.03 * dt);
        }

        function move(x, y) {
          player.x = clamp(
            x,
            field.left + player.radius,
            field.right - player.radius,
          );
          player.y = clamp(y, 462, field.bottom - player.radius);
        }

        function draw() {
          rounded(25, 160, 430, 565, 24, "#101e39", "#55b9e7");
          ctx.strokeStyle = "rgba(110,190,230,.45)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(30, 440);
          ctx.lineTo(450, 440);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(240, 440, 58, 0, TAU);
          ctx.stroke();
          rounded(170, 160, 140, 12, 5, "#ff658a");
          rounded(170, 713, 140, 12, 5, shield ? "#ffe777" : "#63eafa");
          text("상대 " + rivalGoals, 42, 187, 13, "#ff8aab", "left");
          text("나 " + playerGoals + " / 3", 438, 699, 13, "#9eefff", "right");
          glow("#ff648b", 20);
          circle(rival.x, rival.y, rival.radius, "#e84970");
          circle(rival.x, rival.y, rival.radius * 0.55, "#ffd0de");
          glow("#59eeff", 20);
          circle(player.x, player.y, player.radius, "#24c8e4");
          circle(player.x, player.y, player.radius * 0.55, "#d9ffff");
          glow("#ffffff", 16);
          circle(puck.x, puck.y, puck.radius, "#fff");
          circle(puck.x, puck.y, 7, "#8beaff");
          ctx.shadowBlur = 0;
          if (serve > 0 && state.mode === "playing")
            text("준비!", 240, 440, 18, "#ffe777");
          text("드래그 / 방향키로 패들 이동", 240, 736, 12, "#9cb3d5");
        }

        function usePower(index) {
          if (index === 0) {
            freeze = 5;
            announce("상대 슬로우 5초");
          }
          if (index === 1) {
            wide = 6;
            announce("패들 확대 6초");
          }
          if (index === 2) {
            shield = 12;
            announce("골대 실드 12초");
          }
        }

        return {
          reset,
          setupStage,
          update,
          draw,
          usePower,
          debug() { return { player: { x: Math.round(player.x), y: Math.round(player.y) }, puck: { x: Math.round(puck.x), y: Math.round(puck.y) }, goals: [playerGoals, rivalGoals], serve: +serve.toFixed(2) }; },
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
