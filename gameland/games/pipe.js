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
  const ACCENT = "#a98bff";
  const GAME_TITLE = "네온 파이프 네트워크";
  const INSTRUCTIONS =
    "타일을 돌려 모든 파이프 연결|왼쪽 위에서 네온이 흘러갑니다|방향키 이동 · Space 회전";
  const POWER_NAMES = ["회전 힌트", "시간 실드", "시간 추가"];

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
    const n = 4;
    const pad = Math.min(w, h) * 0.1;
    const size = (Math.min(w, h) - pad * 2) / n;
    const ox = (w - size * n) / 2;
    const oy = (h - size * n) / 2;
    const masks = [3, 9, 6, 12, 10, 5, 3, 9, 12, 6, 10, 5, 9, 3, 12, 6];
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    ctx.fillStyle = "#08131c";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < n * n; i += 1) {
      const cx = ox + (i % n) * size + size / 2;
      const cy = oy + Math.floor(i / n) * size + size / 2;
      let mask = masks[i];
      if (i === 5) {
        const turns = Math.floor(s * 1.8) % 4;
        for (let k = 0; k < turns; k += 1) mask = ((mask << 1) | (mask >> 3)) & 15;
      }
      const lit = i < 8;
      ctx.strokeStyle = lit ? "#7affc8" : "#8aafc4";
      ctx.lineWidth = Math.max(2, size * 0.19);
      ctx.lineCap = "round";
      if (lit) {
        ctx.shadowColor = "#63ffcc";
        ctx.shadowBlur = size * 0.3;
      }
      for (let d = 0; d < 4; d += 1) {
        if (!(mask & (1 << d))) continue;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + dirs[d][0] * size * 0.42, cy + dirs[d][1] * size * 0.42);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = lit ? "#d6fff2" : "#cbdbe5";
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.1, 0, TAU);
      ctx.fill();
    }
  }

  GameLand.register({
    id: "pipe",
    title: GAME_TITLE,
    icon: "🧩",
    genre: "puzzle",
    accent: ACCENT,
    badge: "파이프 퍼즐",
    desc: "6×6 파이프를 돌려 왼쪽 위에서 모든 칸이 하나의 네트워크로 이어지게 만드세요. 회전 힌트·시간 보호막·시간 추가 아이템.",
    keywords: "파이프 연결 퍼즐 네트워크 배관 회전 두뇌 논리",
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
        const n = 6;
        const cell = 60;
        const left = 60;
        const top = 240;
        const dirs = [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ];
        let grid, cursor, timeLeft, shield, hint, connected, solved;

        function rotateMask(mask, times) {
          for (let i = 0; i < times; i++)
            mask = ((mask << 1) | (mask >> 3)) & 15;
          return mask;
        }

        function setupStage() {
          grid = Array.from({ length: n }, () =>
            Array.from({ length: n }, () => ({ mask: 0, active: false })),
          );
          // A randomized depth-first spanning tree creates a fully connected, branching network.
          const visited = Array.from({ length: n }, () => Array(n).fill(false));
          const stack = [[0, 0]];
          visited[0][0] = true;
          while (stack.length) {
            const [x, y] = stack[stack.length - 1];
            const choices = [];
            dirs.forEach(([dx, dy], d) => {
              const nx = x + dx,
                ny = y + dy;
              if (nx >= 0 && nx < n && ny >= 0 && ny < n && !visited[ny][nx])
                choices.push([nx, ny, d]);
            });
            if (!choices.length) {
              stack.pop();
              continue;
            }
            const [nx, ny, d] = choices[Math.floor(random(0, choices.length))];
            grid[y][x].mask |= 1 << d;
            grid[ny][nx].mask |= 1 << (d + 2) % 4;
            visited[ny][nx] = true;
            stack.push([nx, ny]);
          }
          for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
              const c = grid[y][x];
              c.solution = c.mask;
              c.mask = rotateMask(c.mask, Math.floor(random(0, 4)));
            }
          cursor = { x: 0, y: 0 };
          timeLeft = 105 - 5 * state.stage;
          shield = 0;
          hint = 0;
          solved = false;
          connected = 0;
          refresh();
        }

        function reset() {
          setupStage();
        }

        function refresh() {
          grid.forEach((row) =>
            row.forEach((c) => {
              c.active = false;
            }),
          );
          const queue = [[0, 0]];
          grid[0][0].active = true;
          connected = 0;
          while (queue.length) {
            const [x, y] = queue.shift();
            connected++;
            for (let d = 0; d < 4; d++) {
              if (!(grid[y][x].mask & (1 << d))) continue;
              const nx = x + dirs[d][0],
                ny = y + dirs[d][1];
              if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
              const other = grid[ny][nx];
              if (other.active || !(other.mask & (1 << (d + 2) % 4))) continue;
              other.active = true;
              queue.push([nx, ny]);
            }
          }
        }

        function rotate(x, y) {
          if (solved) return;
          const old = connected;
          grid[y][x].mask = rotateMask(grid[y][x].mask, 1);
          refresh();
          sound("hit");
          if (connected > old) {
            award(
              (connected - old) * 20,
              left + x * cell + 30,
              top + y * cell + 30,
            );
            burst(left + x * cell + 30, top + y * cell + 30, "#6effc8", 10);
          }
          if (connected === n * n) {
            solved = true;
            award(400 + Math.floor(timeLeft) * 2, 240, 400);
            burst(240, 400, "#80ffdd", 35);
            nextStage();
          }
        }

        function pointerDown(x, y) {
          const cx = Math.floor((x - left) / cell),
            cy = Math.floor((y - top) / cell);
          if (cx < 0 || cy < 0 || cx >= n || cy >= n) return;
          cursor = { x: cx, y: cy };
          rotate(cx, cy);
        }

        function keyDown(key) {
          if (key === "arrowleft" || key === "a")
            cursor.x = clamp(cursor.x - 1, 0, n - 1);
          if (key === "arrowright" || key === "d")
            cursor.x = clamp(cursor.x + 1, 0, n - 1);
          if (key === "arrowup" || key === "w")
            cursor.y = clamp(cursor.y - 1, 0, n - 1);
          if (key === "arrowdown" || key === "s")
            cursor.y = clamp(cursor.y + 1, 0, n - 1);
          if (key === " " || key === "enter") rotate(cursor.x, cursor.y);
        }

        function update(dt) {
          timeLeft -= dt;
          hint = Math.max(0, hint - dt);
          if (timeLeft <= 0) {
            if (shield > 0) {
              shield = 0;
              announce("시간 보호막 발동");
            } else hurt("시간 초과!");
            timeLeft = 35;
          }
        }

        function draw() {
          panel(38, 170, 404, 454);
          text(
            "연결 " + connected + " / " + n * n,
            65,
            196,
            16,
            "#a4ffdd",
            "left",
          );
          text(
            "남은 시간 " + Math.ceil(timeLeft) + "초",
            415,
            196,
            15,
            "#c8e1ff",
            "right",
          );
          for (let y = 0; y < n; y++)
            for (let x = 0; x < n; x++) {
              const c = grid[y][x];
              const px = left + x * cell,
                py = top + y * cell;
              rounded(
                px + 2,
                py + 2,
                56,
                56,
                9,
                c.active ? "#1b4652" : "#253754",
                "rgba(150,205,255,.2)",
              );
              const cx = px + 30,
                cy = py + 30;
              ctx.lineWidth = 10;
              ctx.lineCap = "round";
              ctx.strokeStyle = c.active ? "#7affc8" : "#8aafc4";
              if (c.active) glow("#63ffcc", 10);
              for (let d = 0; d < 4; d++)
                if (c.mask & (1 << d)) {
                  ctx.beginPath();
                  ctx.moveTo(cx, cy);
                  ctx.lineTo(cx + dirs[d][0] * 25, cy + dirs[d][1] * 25);
                  ctx.stroke();
                }
              circle(cx, cy, 6, c.active ? "#d6fff2" : "#cbdbe5");
              ctx.shadowBlur = 0;
              if (hint > 0 && c.mask !== c.solution)
                text("↻", px + 49, py + 11, 13, "#ffe478");
              if (cursor.x === x && cursor.y === y)
                rounded(px + 3, py + 3, 54, 54, 7, null, "#fff");
            }
          text("왼쪽 위에서 모든 파이프를 연결하세요", 240, 657, 14, "#c6dcf2");
          text("터치 / Space 회전 · 방향키 이동", 240, 688, 13, "#9db5d4");
        }

        function usePower(index) {
          if (index === 0) {
            hint = 7;
            announce("회전 힌트 7초");
          }
          if (index === 1) {
            shield = 1;
            announce("시간 보호막 준비");
          }
          if (index === 2) {
            timeLeft += 20;
            announce("시간 +20초");
          }
        }

        return {
          reset,
          setupStage,
          update,
          draw,
          usePower,
          debug() { return { cursor: { x: cursor.x, y: cursor.y }, connected: connected, solved: solved, time: Math.ceil(timeLeft), cells: grid.flat().map((c) => ({ m: c.mask, s: c.solution, a: c.active })) }; },
          pointerDown,
          keyDown,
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
