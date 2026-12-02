/*
 * 프리즘 복원소 / Prism Archive
 * 외부 의존성 없이 window.GameLand.register(descriptor)로 등록되는 게임.
 * create(root, api)는 pause(), resume(), setPaused(boolean), destroy()와
 * 읽기/쓰기 가능한 paused 속성을 가진 인스턴스를 반환한다.
 * 호스트는 이 모듈보다 먼저 GameLand를 정의하고, 퇴장 시 destroy()를 호출한다.
 * root에는 높이가 있는 플레이 영역을 권장한다. 높이가 없는 경우 뷰포트에 맞춘다.
 * t는 포털의 rAF 타임스탬프(밀리초)를 받는 것으로 가정한다.
 */
(() => {
    "use strict";

    const W = 480;
    const H = 854;
    const EMPTY = -1;
    const UNKNOWN = 0;
    const FILLED = 1;
    const LIFE_CAP = 4;
    const COIN_CAP = 40;
    const FEVER_TIME = 9;
    const FEVER_THRESHOLD = 6;
    const TRAIL_CAP = 15;
    const SPARK_CAP = 220;
    const RING_CAP = 22;
    const LABEL_CAP = 14;
    const TAU = Math.PI * 2;
    const DARK = "#060b20";
    const PAPER = "#f4f8ff";
    const DIM = "#a6b5da";
    const AQUA = "#64ffe1";
    const PURPLE = "#b493ff";
    const PINK = "#ff729e";
    const GOLD = "#ffd77e";
    const FONT = 'system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

    const STAGES = [
        { n: 5, fill: .50, title: "첫 번째 배열", sector: "기초 분석", warning: 0, gaps: 0, floor: 11 },
        { n: 5, fill: .55, title: "잔광 기록", sector: "기초 분석", warning: 0, gaps: 2, floor: 12 },
        { n: 6, fill: .49, title: "산란실 정전", sector: "전력 위기", warning: 30, gaps: 3, floor: 15 },
        { n: 6, fill: .57, title: "이중 분광", sector: "정밀 분석", warning: 0, gaps: 4, floor: 19 },
        { n: 7, fill: .51, title: "반사층의 밤", sector: "정밀 분석", warning: 0, gaps: 5, floor: 21 },
        { n: 7, fill: .56, title: "진공 펄스", sector: "전력 위기", warning: 38, gaps: 6, floor: 23 },
        { n: 8, fill: .51, title: "심층 프리즘", sector: "심층 분석", warning: 0, gaps: 7, floor: 27 },
        { n: 8, fill: .57, title: "기록소 코어", sector: "최종 위기", warning: 45, gaps: 8, floor: 30 },
        { n: 6, fill: .54, title: "재점화 프로토콜", sector: "재가동", warning: 32, gaps: 4, floor: 17 },
        { n: 7, fill: .53, title: "야간 복원", sector: "재가동", warning: 0, gaps: 5, floor: 22 },
        { n: 7, fill: .58, title: "간섭 파형", sector: "정밀 분석", warning: 40, gaps: 6, floor: 24 },
        { n: 8, fill: .52, title: "분광 폭풍", sector: "정밀 분석", warning: 0, gaps: 7, floor: 28 },
        { n: 8, fill: .56, title: "붕괴 직전", sector: "최종 위기", warning: 46, gaps: 8, floor: 30 },
        { n: 9, fill: .50, title: "심연의 배열", sector: "심층 분석", warning: 0, gaps: 9, floor: 33 },
        { n: 9, fill: .54, title: "코어 임계점", sector: "최종 위기", warning: 50, gaps: 10, floor: 36 },
        { n: 9, fill: .58, title: "마지막 증명", sector: "최종 위기", warning: 54, gaps: 11, floor: 38 },
        { n: 10, fill: .50, title: "제로 아카이브", sector: "엔드게임", warning: 0, gaps: 10, floor: 42 },
        { n: 10, fill: .53, title: "특이점 기록", sector: "엔드게임", warning: 56, gaps: 11, floor: 44 },
        { n: 10, fill: .56, title: "프리즘 종언", sector: "엔드게임", warning: 60, gaps: 12, floor: 46 },
        { n: 10, fill: .58, title: "제로 아카이브: 종언 이후", sector: "엔드게임", warning: 62, gaps: 13, floor: 48 }
    ];

    const grid = (() => {
        const result = [];
        const random = seeded(0x63fd203);
        for (let i = 0; i < 92; i++) {
            result.push({
                x: random() * W,
                y: random() * H,
                depth: .14 + random() * .86,
                phase: random() * TAU,
                type: i % 4
            });
        }
        return result;
    })();

    const DEMO = [
        [0, 0, 1, 0, 0],
        [0, 1, 1, 1, 0],
        [1, 1, 0, 1, 1],
        [0, 1, 1, 1, 0],
        [0, 0, 1, 0, 0]
    ];

    const AUDIO = {
        tap: { keys: [330], wave: "sine", step: .05, length: .09, level: .085 },
        hit: { keys: [139, 89], wave: "triangle", step: .055, length: .12, level: .095 },
        score: { keys: [523.25, 784], wave: "sine", step: .045, length: .14, level: .09 },
        combo: { keys: [659, 880, 1046], wave: "triangle", step: .042, length: .15, level: .07 },
        fever: { keys: [392, 523, 659, 784, 1046], wave: "triangle", step: .064, length: .21, level: .075 },
        over: { keys: [440, 330, 262, 165], wave: "sine", step: .09, length: .17, level: .08 }
    };

    function seeded(initial) {
        let seed = initial >>> 0 || 1;
        return () => {
            seed ^= seed << 13;
            seed ^= seed >>> 17;
            seed ^= seed << 5;
            return (seed >>> 0) / 4294967296;
        };
    }

    function clamp(value, lo, hi) {
        return Math.max(lo, Math.min(hi, value));
    }

    function mix(a, b, t) {
        return a + (b - a) * t;
    }

    function wrap(value, size) {
        return ((value % size) + size) % size;
    }

    function ease(value) {
        const t = clamp(value, 0, 1);
        return 1 - (1 - t) ** 3;
    }

    function choice(list, random) {
        return list[Math.floor(random() * list.length)];
    }

    function runs(values) {
        const result = [];
        let span = 0;
        for (const value of values) {
            if (value === FILLED) {
                span++;
            } else if (span) {
                result.push(span);
                span = 0;
            }
        }
        if (span) result.push(span);
        return result.length ? result : [0];
    }

    function same(a, b) {
        return a.length === b.length && a.every((value, i) => value === b[i]);
    }

    function lines(n, index, vertical) {
        return Array.from({ length: n }, (_, k) => vertical ? k * n + index : index * n + k);
    }

    function makeClues(mask, n) {
        const clues = [];
        for (const vertical of [false, true]) {
            for (let i = 0; i < n; i++) {
                const positions = lines(n, i, vertical);
                clues.push({
                    positions,
                    counts: runs(positions.map(p => mask[p] ? FILLED : EMPTY))
                });
            }
        }
        return clues;
    }

    function patternTable(n) {
        const table = new Map();
        for (let bits = 0; bits < 2 ** n; bits++) {
            const values = Array.from({ length: n }, (_, k) => bits & (1 << k) ? FILLED : EMPTY);
            const key = runs(values).join(",");
            if (!table.has(key)) table.set(key, []);
            table.get(key).push(values);
        }
        return table;
    }

    const PATTERNS = new Map([5, 6, 7, 8].map(n => [n, patternTable(n)]));

    // Only publish a board that can be solved entirely by row/column consensus.
    // A forced value appears in every legal realization of its line; no guessing
    // makes its way into this check. A complete proof also guarantees uniqueness.
    function proveByLines(clues, n) {
        const fill = new Int8Array(n * n);
        const candidates = clues.map(({ counts }) => PATTERNS.get(n).get(counts.join(",")));
        const proof = [];
        let changed = true;
        while (changed && proof.length < n * n) {
            changed = false;
            for (let i = 0; i < clues.length; i++) {
                const { positions } = clues[i];
                candidates[i] = candidates[i].filter(pattern => positions.every((at, k) => !fill[at] || fill[at] === pattern[k]));
                if (!candidates[i].length) return null;
                for (let k = 0; k < n; k++) {
                    const pos = positions[k];
                    if (fill[pos]) continue;
                    const value = candidates[i][0][k];
                    if (candidates[i].every(pattern => pattern[k] === value)) {
                        fill[pos] = value;
                        proof.push({ pos, value, line: i });
                        changed = true;
                    }
                }
            }
        }
        return proof.length === n * n ? proof : null;
    }

    function latticeFallback(n, random) {
        const swap = random() < .5;
        const flipY = random() < .5;
        const flipX = random() < .5;
        const invert = random() < .5;
        return Array.from({ length: n * n }, (_, index) => {
            const r = Math.floor(index / n);
            const c = index % n;
            const y = flipY ? n - 1 - r : r;
            const x = flipX ? n - 1 - c : c;
            const isOn = swap ? y <= x : x <= y;
            return Number(invert ? !isOn : isOn);
        });
    }

    function makeBoard(stage, random, isFirst) {
        const { n } = stage;
        let mask = null;
        let clues = null;
        let proof = null;
        if (isFirst) {
            mask = DEMO.flat();
            clues = makeClues(mask, n);
            proof = proveByLines(clues, n);
        }
        for (let tries = 0; !proof && tries < 160; tries++) {
            const test = Array.from({ length: n * n }, () => Number(random() < stage.fill));
            const total = test.reduce((sum, value) => sum + value, 0);
            if (total < stage.floor || total > n * n * .74) continue;
            const hint = makeClues(test, n);
            if (hint.filter(line => line.counts.length > 1).length < stage.gaps) continue;
            if (hint.filter(line => line.counts[0] === 0).length > 1) continue;
            const check = proveByLines(hint, n);
            if (check) {
                mask = test;
                clues = hint;
                proof = check;
            }
        }
        if (!proof) {
            mask = latticeFallback(n, random);
            clues = makeClues(mask, n);
            proof = proveByLines(clues, n);
        }
        const eligible = proof.filter(({ value }) => value === FILLED);
        const itemPos = eligible[Math.min(eligible.length - 1, Math.floor(eligible.length * (.49 + random() * .28)))].pos;
        const starter = isFirst ? 12 : -1;
        const ink = new Int8Array(mask.length);
        if (starter >= 0) ink[starter] = EMPTY;
        return {
            n,
            mask,
            clues,
            proof,
            ink,
            itemPos,
            remaining: mask.reduce((sum, value) => sum + value, 0),
            completedLines: new Set(),
            tints: new Float32Array(mask.length),
            faults: new Float32Array(mask.length),
            lastHint: -1,
            hintLife: 0
        };
    }

    function shape(ctx, x, y, w, h, r) {
        const cr = Math.min(r, w * .5, h * .5);
        ctx.beginPath();
        ctx.moveTo(x + cr, y);
        ctx.arcTo(x + w, y, x + w, y + h, cr);
        ctx.arcTo(x + w, y + h, x, y + h, cr);
        ctx.arcTo(x, y + h, x, y, cr);
        ctx.arcTo(x, y, x + w, y, cr);
        ctx.closePath();
    }

    function panel(ctx, x, y, w, h, r, fill, border, weight = 1) {
        shape(ctx, x, y, w, h, r);
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
        }
        if (border) {
            ctx.lineWidth = weight;
            ctx.strokeStyle = border;
            ctx.stroke();
        }
    }

    function type(ctx, value, x, y, size, color, options = {}) {
        const { weight = 600, align = "left", width } = options;
        ctx.font = `${weight} ${size}px ${FONT}`;
        ctx.textBaseline = "middle";
        ctx.textAlign = align;
        ctx.fillStyle = color;
        if (width !== undefined) {
            ctx.fillText(String(value), x, y, width);
        } else {
            ctx.fillText(String(value), x, y);
        }
    }

    function diamond(ctx, x, y, width, height, fill, stroke) {
        ctx.beginPath();
        ctx.moveTo(x, y - height / 2);
        ctx.lineTo(x + width / 2, y);
        ctx.lineTo(x, y + height / 2);
        ctx.lineTo(x - width / 2, y);
        ctx.closePath();
        if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
        }
        if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.stroke();
        }
    }

    function cross(ctx, x, y, size, color) {
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x - size, y - size);
        ctx.lineTo(x + size, y + size);
        ctx.moveTo(x + size, y - size);
        ctx.lineTo(x - size, y + size);
        ctx.stroke();
    }

    function lens(ctx, x, y, radius, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x - 2, y - 2, radius, 0, TAU);
        ctx.moveTo(x + radius * .47, y + radius * .47);
        ctx.lineTo(x + radius * 1.3, y + radius * 1.3);
        ctx.stroke();
    }

    function backdrop(ctx, t, lift, nudge = 0) {
        const base = ctx.createLinearGradient(0, 0, W * .22, H);
        base.addColorStop(0, "#11163a");
        base.addColorStop(.48, DARK);
        base.addColorStop(1, "#10102b");
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, W, H);
        const aurora = ctx.createRadialGradient(W * .72, H * .32, 0, W * .72, H * .32, 450);
        aurora.addColorStop(0, lift ? "#71275e" : "#192855");
        aurora.addColorStop(.55, lift ? "#34204d" : "#112145");
        aurora.addColorStop(1, "transparent");
        ctx.fillStyle = aurora;
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.translate(nudge * .13, 0);
        for (let band = 0; band < 6; band++) {
            const y = wrap(36 * band + t * (6 + band * 2), 320) - 100;
            const x = Math.sin(t * .35 + band) * 48;
            ctx.beginPath();
            ctx.moveTo(-36, H * .38 + y);
            ctx.bezierCurveTo(88 + x, y - 70, 330 - x, H * .76 + y, W + 42, H * .13 + y);
            ctx.strokeStyle = band % 2 ? "#856aff" : "#37e6df";
            ctx.globalAlpha = .10 - band * .008;
            ctx.lineWidth = 1 + band * .38;
            ctx.stroke();
        }
        ctx.restore();
        for (const star of grid) {
            const x = wrap(star.x + nudge * star.depth * .32 + t * star.depth * (star.type - 1), W);
            const y = wrap(star.y + t * star.depth * (8 + star.type * 4), H);
            const a = .16 + .32 * (.5 + Math.sin(t * 1.4 + star.phase) * .5);
            ctx.globalAlpha = a * star.depth;
            ctx.fillStyle = star.type % 3 ? AQUA : PURPLE;
            ctx.fillRect(x, y, 1 + star.depth, 1 + star.depth * (1 + star.type));
        }
        ctx.globalAlpha = 1;
        const horizon = H * .78;
        ctx.save();
        ctx.strokeStyle = "#736ee8";
        ctx.lineWidth = 1;
        for (let row = 0; row < 12; row++) {
            const p = wrap(row - t * .85, 12) / 12;
            const y = horizon + p * p * 205;
            ctx.globalAlpha = p * .255;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
            ctx.stroke();
        }
        ctx.globalAlpha = .14;
        for (let i = -8; i <= 8; i++) {
            ctx.beginPath();
            ctx.moveTo(W / 2 + i * 11, horizon);
            ctx.lineTo(W / 2 + i * 69, H + 36);
            ctx.stroke();
        }
        ctx.restore();
    }

    function preview(ctx, w, h, t) {
        if (!ctx || !(w > 0) || !(h > 0)) return;
        const seconds = Number.isFinite(t) ? t / 1000 : 0;
        const zoom = Math.max(w / W, h / H);
        const scale = Math.min(w / 430, h / 305);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.clip();
        ctx.save();
        ctx.translate((w - zoom * W) / 2, (h - zoom * H) / 2);
        ctx.scale(zoom, zoom);
        backdrop(ctx, seconds, false, Math.sin(seconds) * 28);
        ctx.restore();
        ctx.translate(w * .5, h * .52);
        ctx.scale(scale, scale);
        const shown = wrap(Math.floor(seconds * 3), 21);
        const cell = 38;
        const left = -74;
        const top = -92;
        ctx.rotate(-.075 + Math.sin(seconds) * .025);
        panel(ctx, -127, -138, 254, 254, 21, "#0a1330", "#8b7ff6");
        for (let row = 0; row < 5; row++) {
            const rowClue = runs(DEMO[row]);
            type(ctx, rowClue.join("·"), left - 14, top + row * cell + cell / 2, 13, DIM, { align: "right" });
            type(ctx, runs(DEMO.map(line => line[row])).join("·"), left + row * cell + cell / 2, top - 15, 13, DIM, { align: "center" });
            for (let col = 0; col < 5; col++) {
                const x = left + col * cell;
                const y = top + row * cell;
                const i = row * 5 + col;
                const filled = DEMO[row][col] && i <= shown + 4;
                panel(ctx, x, y, cell - 4, cell - 4, 6, filled ? "#1b5c70" : "#152349", "#314369");
                if (filled) {
                    ctx.shadowColor = AQUA;
                    ctx.shadowBlur = 9;
                    diamond(ctx, x + 17, y + 17, 17, 21, i === shown + 4 ? GOLD : AQUA);
                    ctx.shadowBlur = 0;
                }
            }
        }
        const scan = left + wrap(seconds * 75, 190);
        ctx.fillStyle = "#bdffec";
        ctx.globalAlpha = .45;
        ctx.fillRect(scan, top - 3, 1.5, 190);
        ctx.globalAlpha = 1;
        ctx.restore();
    }

    function element(doc, name, className, text = "") {
        const node = doc.createElement(name);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function surfaceStyle() {
        return `
            .prism-archive { position:relative; width:100%; background:#050819; overflow:hidden;
                box-sizing:border-box; touch-action:manipulation; color:#f4f8ff; isolation:isolate;
                font-family:system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif; }
            .prism-archive [hidden] { display:none !important; }
            .prism-archive:focus { outline:none; }
            .prism-archive .pa-stage { position:absolute; overflow:hidden; background:#080e24; }
            .prism-archive canvas { display:block; width:100%; height:100%; touch-action:none;
                user-select:none; -webkit-user-select:none; }
            .prism-archive .pa-ui { position:absolute; inset:0; pointer-events:none; }
            .prism-archive .pa-button { position:absolute; box-sizing:border-box; margin:0;
                color:#f4f8ff; line-height:1.12;
                font-size:clamp(9px,var(--pa-unit),16px); font-family:inherit; font-weight:750;
                touch-action:manipulation; cursor:pointer; pointer-events:auto; padding:0;
                border:1px solid #536291; border-radius:8px; background:#162548; }
            .prism-archive .pa-button:hover { background:#26365d; }
            .prism-archive .pa-button[aria-pressed=true] { color:#071a22; background:#83f7e0; border-color:#c1fff1; }
            .prism-archive .pa-button:focus-visible { outline:2px solid #ffe3a1; outline-offset:2px; }
            .prism-archive .pa-button:disabled { opacity:.48; cursor:default; }
            .prism-archive .pa-card { position:absolute; inset:0; display:grid; place-items:center;
                padding:6%; box-sizing:border-box; pointer-events:auto; background:#070b21b3; }
            .prism-archive .pa-paper { box-sizing:border-box; width:100%; padding:7% 7% 6%;
                border:1px solid #8a88ed; border-radius:18px;
                background:linear-gradient(149deg,#1c2c53,#111833 73%); box-shadow:0 0 32px #7b6ef945;
                text-align:left; color:#eef6ff; font-size:clamp(10px,var(--pa-unit),17px); }
            .prism-archive .pa-kicker { color:#83f7e0; letter-spacing:.16em; font-size:.8em; font-weight:800; }
            .prism-archive .pa-title { margin:.33em 0 .38em; font-size:2.25em; line-height:1.09; }
            .prism-archive .pa-copy { margin:.55em 0; line-height:1.53; color:#dce6ff; }
            .prism-archive .pa-example { display:flex; align-items:center; flex-wrap:wrap; gap:.44em;
                background:#101932; padding:.58em .72em; border:1px solid #46578a; border-radius:8px; }
            .prism-archive .pa-example strong { color:#83f7e0; }
            .prism-archive .pa-example span { letter-spacing:.04em; }
            .prism-archive .pa-paper .pa-button { position:static; width:100%; padding:.74em .2em;
                background:#83f7e0; color:#061b27; border-color:#b8ffed; margin-top:.65em; }
            .prism-archive .pa-paper .pa-button:hover { background:#a9ffeb; }
            .prism-archive .pa-sr { position:absolute; width:1px; height:1px; padding:0; margin:-1px;
                overflow:hidden; clip-path:inset(50%); white-space:nowrap; pointer-events:none; }
        `;
    }

    function place(el, x, y, width, height) {
        el.style.left = `${x / W * 100}%`;
        el.style.top = `${y / H * 100}%`;
        el.style.width = `${width / W * 100}%`;
        el.style.height = `${height / H * 100}%`;
    }

    function makeCard(doc, ui, kicker, heading, body, buttonLabel, example) {
        const overlay = element(doc, "div", "pa-card");
        const paper = element(doc, "div", "pa-paper");
        const label = element(doc, "div", "pa-kicker", kicker);
        const title = element(doc, "h2", "pa-title", heading);
        const copy = element(doc, "p", "pa-copy", body);
        const foot = element(doc, "p", "pa-copy");
        const button = element(doc, "button", "pa-button", buttonLabel);
        button.type = "button";
        paper.append(label, title, copy);
        if (example) {
            const chip = element(doc, "div", "pa-example");
            chip.append(
                element(doc, "strong", "", "2 · 1"),
                element(doc, "span", "", "■ ■ × ■  (예시)")
            );
            paper.append(chip);
        }
        paper.append(foot, button);
        overlay.append(paper);
        overlay.hidden = true;
        ui.append(overlay);
        return { overlay, title, copy, foot, button };
    }

    function makeSurface(root) {
        const doc = root.ownerDocument;
        const style = element(doc, "style", "", surfaceStyle());
        style.dataset.prismArchive = "style";
        const surface = element(doc, "div", "prism-archive");
        surface.tabIndex = 0;
        surface.setAttribute("role", "region");
        surface.setAttribute("aria-label", "프리즘 복원소 게임");
        const stage = element(doc, "div", "pa-stage");
        const canvas = element(doc, "canvas");
        canvas.setAttribute("aria-label", "숫자 단서를 읽고 격자를 복원하세요");
        const ctx = canvas.getContext("2d", { alpha: false });
        const ui = element(doc, "div", "pa-ui");
        const live = element(doc, "div", "pa-sr");
        live.setAttribute("role", "status");
        live.setAttribute("aria-live", "polite");
        const makeButton = (label, name, x, y, w, h) => {
            const node = element(doc, "button", "pa-button", label);
            node.type = "button";
            node.setAttribute("aria-label", name);
            place(node, x, y, w, h);
            ui.append(node);
            return node;
        };
        const ink = makeButton("◆ 채우기", "빛 채우기 모드", 24, 694, 136, 56);
        const mark = makeButton("✕ 제외", "빈칸 제외 모드", 172, 694, 136, 56);
        const hint = makeButton("렌즈 ×1", "렌즈 힌트", 320, 694, 136, 56);
        const pause = makeButton("Ⅱ", "일시정지", 408, 20, 48, 48);
        const mute = makeButton("♪", "소리 끄기", 348, 20, 48, 48);
        const start = makeCard(doc, ui, "PRISM ARCHIVE / 시작", "프리즘 복원소",
            "왼쪽과 위 숫자는 끊기지 않고 이어지는 빛의 길이예요. 숫자가 둘 이상이면 무리 사이에 빈칸이 한 칸 이상 있어요.", "복원 시작", true);
        start.foot.textContent = "왼쪽은 가로줄, 위는 세로줄. 모든 빛을 채우면 다음 구역으로 넘어가요. 빛이 없는 칸은 ×로 표시할 수 있어요.";
        const rest = makeCard(doc, ui, "PRISM ARCHIVE / 정지", "일시정지",
            "이벤트 시계와 연출, 보드 입력이 멈췄어요.", "계속하기", false);
        const next = makeCard(doc, ui, "PRISM ARCHIVE / 복원 완료", "구역 복원 완료", "", "다음 구역", false);
        const over = makeCard(doc, ui, "PRISM ARCHIVE / 기록", "기록 정산", "", "다시 시작", false);
        stage.append(canvas, ui);
        surface.append(stage, live);
        (doc.head || root).append(style);
        root.append(surface);
        return { surface, style, stage, canvas, ctx, live, ink, mark, hint, pause, mute, start, rest, next, over };
    }

    function makeSound(win, api) {
        let ctx = null;
        let bus = null;
        let muted = false;
        let paused = false;
        let disabled = false;
        let dead = false;
        const active = new Set();

        function unlock() {
            if (dead || muted || paused || disabled) return;
            if (!ctx) {
                const AudioContext = win.AudioContext || win.webkitAudioContext;
                if (!AudioContext) return;
                try {
                    ctx = new AudioContext();
                    bus = ctx.createGain();
                    bus.gain.value = .65;
                    bus.connect(ctx.destination);
                } catch {
                    disabled = true;
                    return;
                }
            }
            if (ctx.state === "suspended") ctx.resume().catch(() => {});
        }

        function play(key) {
            if (dead || muted || paused) return;
            if (api && api.soundOn === false) return;
            if (typeof api.sfx?.[key] === "function") {
                api.sfx[key]();
                return;
            }
            if (disabled || !ctx || !bus || ctx.state === "closed") return;
            const clip = AUDIO[key];
            if (!clip) return;
            const now = ctx.currentTime + .005;
            clip.keys.forEach((frequency, i) => {
                const osc = ctx.createOscillator();
                const envelope = ctx.createGain();
                const time = now + i * clip.step;
                osc.type = clip.wave;
                osc.frequency.setValueAtTime(frequency, time);
                envelope.gain.setValueAtTime(.0001, time);
                envelope.gain.exponentialRampToValueAtTime(clip.level, time + .018);
                envelope.gain.exponentialRampToValueAtTime(.0001, time + clip.length);
                osc.connect(envelope);
                envelope.connect(bus);
                active.add(osc);
                osc.onended = () => {
                    active.delete(osc);
                    osc.disconnect();
                    envelope.disconnect();
                };
                osc.start(time);
                osc.stop(time + clip.length + .01);
            });
        }

        function silence() {
            for (const node of active) node.stop();
            active.clear();
        }

        return {
            unlock,
            play,
            setMuted(value) {
                muted = value;
                if (value) silence();
            },
            setPaused(value) {
                paused = value;
                if (value) silence();
            },
            destroy() {
                dead = true;
                silence();
                if (bus) bus.disconnect();
                if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
            }
        };
    }

    function layout(n) {
        const size = 342 / n;
        return { x: 102, y: 292, size, n, span: size * n };
    }

    function center(board, index) {
        const box = layout(board.n);
        return {
            x: box.x + (index % box.n + .5) * box.size,
            y: box.y + (Math.floor(index / box.n) + .5) * box.size
        };
    }

    function blankEffects() {
        return {
            sparks: [],
            rings: [],
            trail: [],
            labels: [],
            shake: 0,
            flash: 0,
            energy: 0,
            last: null,
            pan: 0
        };
    }

    function keep(collection, item, max) {
        if (collection.length >= max) collection.shift();
        collection.push(item);
    }

    function burst(fx, x, y, color, count, strength) {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TAU;
            const speed = Math.random() * strength + 22;
            const span = Math.random() * .44 + .26;
            keep(fx.sparks, {
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                span,
                life: span,
                size: 1.1 + Math.random() * 3.7,
                color,
                aspect: i % 3 === 0 ? .65 : 1
            }, SPARK_CAP);
        }
    }

    function ripple(fx, x, y, color, size, life = .38) {
        keep(fx.rings, { x, y, color, size, life, span: life }, RING_CAP);
    }

    function floating(fx, x, y, text, color, large = false) {
        const life = large ? 1.22 : .72;
        keep(fx.labels, { x, y, text, color, life, span: life, large }, LABEL_CAP);
    }

    function trailTo(fx, x, y, now, combo, color, force = false) {
        const prev = fx.last;
        const gap = prev ? Math.hypot(x - prev.x, y - prev.y) : 0;
        if (!force && prev && gap < 7) return;
        const speed = prev ? gap / Math.max(.016, now - prev.t) : 0;
        const energy = Math.min(1, speed / 1500 + combo / 14);
        const span = .16 + energy * .36;
        if (prev && now - prev.t < .44 && gap < 425) {
            keep(fx.trail, {
                x,
                y,
                fromX: prev.x,
                fromY: prev.y,
                span,
                life: span,
                thick: 1.2 + energy * 7.4,
                color
            }, TRAIL_CAP);
        }
        fx.last = { x, y, t: now };
        fx.energy = Math.max(fx.energy, energy);
        fx.pan = (x - W / 2) / 13;
    }

    function age(items, dt, advance) {
        for (let i = items.length - 1; i >= 0; i--) {
            const item = items[i];
            item.life -= dt;
            if (item.life <= 0) {
                items.splice(i, 1);
            } else if (advance) {
                advance(item, dt);
            }
        }
    }

    function updateEffects(fx, dt) {
        const drag = .11 ** dt;
        age(fx.sparks, dt, (p, time) => {
            p.x += p.vx * time;
            p.y += p.vy * time;
            p.vx *= drag;
            p.vy = p.vy * drag + 125 * time;
        });
        age(fx.rings, dt);
        age(fx.trail, dt);
        age(fx.labels, dt, (item, time) => {
            item.y -= time * (item.large ? 23 : 46);
        });
        fx.shake = Math.max(0, fx.shake - dt * 28);
        fx.flash = Math.max(0, fx.flash - dt * 2.6);
        fx.energy *= .045 ** dt;
        fx.pan *= .2 ** dt;
    }

    function renderEffects(ctx, fx) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const line of fx.trail) {
            ctx.strokeStyle = line.color;
            ctx.lineCap = "round";
            ctx.lineWidth = line.thick * (.33 + line.life / line.span * .67);
            ctx.globalAlpha = line.life / line.span * .63;
            ctx.beginPath();
            ctx.moveTo(line.fromX, line.fromY);
            ctx.lineTo(line.x, line.y);
            ctx.stroke();
        }
        for (const wave of fx.rings) {
            const alive = wave.life / wave.span;
            ctx.globalAlpha = alive * .73;
            ctx.lineWidth = 1 + alive * 2;
            ctx.strokeStyle = wave.color;
            ctx.beginPath();
            ctx.ellipse(wave.x, wave.y, 3 + wave.size * ease(1 - alive), 3 + wave.size * .76 * ease(1 - alive), 0, 0, TAU);
            ctx.stroke();
        }
        for (const p of fx.sparks) {
            const alive = p.life / p.span;
            const s = p.size * (.35 + .65 * alive);
            ctx.globalAlpha = alive * .9;
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * p.aspect);
        }
        ctx.globalCompositeOperation = "source-over";
        for (const label of fx.labels) {
            const alive = label.life / label.span;
            ctx.globalAlpha = Math.min(1, alive * 2.4);
            ctx.shadowColor = "#071124";
            ctx.shadowBlur = 6;
            type(ctx, label.text, label.x, label.y, label.large ? 24 : 16, label.color, { align: "center", weight: 850, width: 330 });
        }
        ctx.restore();
    }

    function newRun() {
        const random = seeded((Math.random() * 4294967296) >>> 0);
        return {
            index: 0,
            score: 0,
            coins: 0,
            life: LIFE_CAP,
            chain: 0,
            peak: 0,
            charge: 0,
            fever: 0,
            hints: 1,
            played: false,
            boards: 0,
            elapsed: 0,
            random
        };
    }

    function multiplier(run) {
        const tier = Math.floor((run.chain - 1) / 3);
        return 1 + Math.max(0, Math.min(4, tier)) * .25;
    }

    function number(n) {
        return n.toLocaleString("ko-KR");
    }

    function renderHeader(ctx, state) {
        const { run } = state;
        type(ctx, "PRISM  /  ARCHIVE", 24, 33, 12, AQUA, { weight: 850 });
        type(ctx, "프리즘 복원소", 24, 60, 23, PAPER, { weight: 850 });
        panel(ctx, 24, 87, 432, 77, 14, "#111d3b", "#3a4b79");
        ctx.strokeStyle = "#3a4b79";
        ctx.beginPath();
        ctx.moveTo(166, 100);
        ctx.lineTo(166, 151);
        ctx.moveTo(315, 100);
        ctx.lineTo(315, 151);
        ctx.stroke();
        type(ctx, "복원 점수", 38, 107, 12, DIM);
        type(ctx, number(run.score), 38, 137, 25, PAPER, { weight: 850, width: 118 });
        type(ctx, "안정도", 183, 107, 12, DIM);
        for (let i = 0; i < LIFE_CAP; i++) {
            diamond(ctx, 190 + 24 * i, 137, 13, 18, i < run.life ? AQUA : "#283a5d", i < run.life ? "#beffee" : "#566694");
        }
        type(ctx, "이번 판 코인", 331, 107, 12, DIM);
        type(ctx, `${run.coins} / ${COIN_CAP}`, 331, 137, 23, GOLD, { weight: 850 });
    }

    function renderStage(ctx, state) {
        const { run, timer, phase, board } = state;
        const stage = STAGES[run.index];
        const danger = timer > 0;
        const urgent = danger && timer < 8;
        type(ctx, `${String(run.index + 1).padStart(2, "0")} / ${STAGES.length}  ·  ${stage.sector}`, 25, 183, 12, danger ? GOLD : AQUA, { weight: 800 });
        type(ctx, stage.title, 25, 208, 23, PAPER, { weight: 850, width: 268 });
        const status = danger ? `위기 ${Math.ceil(timer)}초` : (phase === "ready" ? `${board.n} × ${board.n}` : `남은 빛 ${board.remaining}`);
        panel(ctx, 319, 188, 137, 33, 16, urgent ? "#472242" : "#162548", urgent ? PINK : "#4e5f92");
        type(ctx, status, 387.5, 205, 14, urgent ? PINK : danger ? GOLD : PAPER, { align: "center", weight: 800 });
        const meter = danger ? clamp(timer / stage.warning, 0, 1) : (run.index + 1) / STAGES.length;
        panel(ctx, 24, 232, 432, 4, 2, "#222e51");
        if (meter > 0) panel(ctx, 24, 232, 432 * meter, 4, 2, urgent ? PINK : danger ? GOLD : "#6399bd");
    }

    function renderClue(ctx, values, x, y, width, active, complete, alert, vertical, dense) {
        const background = alert ? "#411a3c" : complete ? "#17464e" : active ? "#293760" : "#14213d";
        const border = alert ? PINK : complete ? "#498e94" : active ? PURPLE : "#324366";
        const color = alert ? "#ffc4d9" : complete ? AQUA : active ? PAPER : DIM;
        if (!vertical) {
            panel(ctx, x - width, y - 14, width, 28, 7, background, border);
            type(ctx, values.join(" · "), x - 8, y, dense ? 11 : 14, color, { align: "right", width: width - 12 });
            return;
        }
        const step = values.length > 3 ? 9 : 13;
        const height = 8 + values.length * step;
        panel(ctx, x - width / 2, y - height, width, height, 7, background, border);
        for (let i = 0; i < values.length; i++) {
            type(ctx, values[i], x, y - height + 5 + (i + .5) * step, values.length > 3 ? 10 : 12, color, { align: "center", weight: 800 });
        }
    }

    function renderGem(ctx, x, y, tile, accent, glint, marked) {
        const width = tile * .45;
        const height = tile * .57;
        ctx.save();
        ctx.shadowColor = accent;
        ctx.shadowBlur = 10 + glint * 8;
        const gradient = ctx.createLinearGradient(x - width / 2, y - height / 2, x + width / 2, y + height / 2);
        gradient.addColorStop(0, "#f1ffff");
        gradient.addColorStop(.35, accent);
        gradient.addColorStop(1, marked ? "#a96548" : "#357fb7");
        diamond(ctx, x, y, width, height, gradient, "#defff6");
        ctx.shadowBlur = 0;
        ctx.globalAlpha = .48;
        diamond(ctx, x - width * .11, y - height * .10, width * .37, height * .40, "#faffff");
        ctx.restore();
    }

    function renderBoard(ctx, state) {
        const { board, cursor, phase, time } = state;
        const { x, y, size, n, span } = layout(board.n);
        const active = phase === "play";
        const row = active ? Math.floor(cursor / n) : -1;
        const col = active ? cursor % n : -1;
        const hint = board.hintLife > 0 ? board.lastHint : -1;
        const hintRow = hint < 0 ? -1 : Math.floor(hint / n);
        const hintCol = hint < 0 ? -1 : hint % n;
        panel(ctx, 24, 244, 432, 413, 16, "#0a122ddc", "#4d5f91");
        panel(ctx, x - 2, y - 2, span + 4, span + 4, 8, "#080d20", "#5b6ca2");
        type(ctx, "Σ", 57, 271, 20, AQUA, { align: "center", weight: 800 });
        for (let i = 0; i < n; i++) {
            renderClue(ctx, board.clues[i].counts, 97, y + (i + .5) * size, 64,
                i === row, board.completedLines.has(i), i === hintRow, false, n > 6);
            renderClue(ctx, board.clues[n + i].counts, x + (i + .5) * size, y - 5, Math.min(43, size - 8),
                i === col, board.completedLines.has(n + i), i === hintCol, true, n > 6);
        }
        for (let i = 0; i < n * n; i++) {
            const r = Math.floor(i / n);
            const c = i % n;
            const left = x + c * size;
            const top = y + r * size;
            const cx = left + size / 2;
            const cy = top + size / 2;
            const tile = board.ink[i];
            const filled = tile === FILLED;
            const marked = tile === EMPTY;
            const interacting = r === row || c === col;
            const selected = active && cursor === i;
            const bright = board.tints[i];
            const fault = board.faults[i];
            const isRelic = filled && i === board.itemPos;
            const color = isRelic ? GOLD : AQUA;
            const base = fault > 0 ? "#63274c" : filled ? "#17536a" : marked ? "#101a31" : interacting ? "#29385c" : "#16264a";
            const edge = fault > 0 ? PINK : selected ? "#d9edff" : filled ? "#4ea7ad" : "#334a73";
            panel(ctx, left + 2, top + 2, size - 4, size - 4, 6, base, edge, selected ? 2 : 1);
            if (filled) {
                renderGem(ctx, cx, cy, size * (1 + bright * .12), color, bright, isRelic);
            } else if (marked) {
                cross(ctx, cx, cy, size * .12, "#8199be");
            } else if (fault <= 0) {
                ctx.fillStyle = interacting ? "#65749a" : "#3c527b";
                ctx.fillRect(cx - 1, cy - 1, 2, 2);
            }
            if (i === hint) {
                const alpha = .66 + .26 * Math.sin(time * 11);
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.shadowColor = GOLD;
                ctx.shadowBlur = 13;
                panel(ctx, left + 4, top + 4, size - 8, size - 8, 6, null, GOLD, 3);
                ctx.restore();
            }
        }
        type(ctx, "가로는 왼쪽 · 세로는 위쪽 · 0은 빛 없음", 240, 646, 11.5, DIM, { align: "center" });
    }

    function renderCombo(ctx, state) {
        const { run, time } = state;
        const isHot = run.fever > 0;
        const charge = isHot ? run.fever / FEVER_TIME : run.charge / FEVER_THRESHOLD;
        const ratio = isHot ? 2.5 : multiplier(run);
        const neon = isHot ? GOLD : AQUA;
        const ratioText = `${Number(ratio.toFixed(2))}×`;
        type(ctx, isHot ? `🔥 FEVER TIME · ${Math.ceil(run.fever)}초` : `연속 ${run.chain}  ·  피버 충전`, 24, 674, 14, neon, { weight: 820 });
        type(ctx, ratioText, 456, 674, 18, neon, { align: "right", weight: 900 });
        panel(ctx, 220, 670, 174, 8, 4, "#26365b");
        if (charge > 0) {
            ctx.save();
            ctx.shadowColor = neon;
            ctx.shadowBlur = isHot ? 8 + Math.sin(time * 9) * 5 : 0;
            panel(ctx, 220, 670, 174 * charge, 8, 4, neon);
            ctx.restore();
        }
    }

    function renderCaption(ctx, state) {
        type(ctx, state.message, W / 2, 773, 13, state.messageColor, { align: "center", weight: 760, width: 423 });
        type(ctx, "방향키 이동 · Space 채우기 · X 제외", W / 2, 804, 12, DIM, { align: "center" });
        type(ctx, "마우스 오른쪽 버튼도 제외 · H 힌트 · P 일시정지", W / 2, 826, 11, DIM, { align: "center", width: 423 });
    }

    function feverBorder(ctx, time) {
        const pulse = .5 + .5 * Math.sin(time * 9);
        const spectrum = ctx.createLinearGradient(0, 0, W, H);
        spectrum.addColorStop(0, GOLD);
        spectrum.addColorStop(.35, PINK);
        spectrum.addColorStop(.68, PURPLE);
        spectrum.addColorStop(1, AQUA);
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = .42 + pulse * .39;
        ctx.shadowColor = PINK;
        ctx.shadowBlur = 14 + pulse * 14;
        panel(ctx, 5, 5, W - 10, H - 10, 21, null, spectrum, 4 + pulse * 2);
        ctx.shadowBlur = 0;
        ctx.globalAlpha = .45;
        for (const [x, y, sx, sy] of [[15, 15, 1, 1], [465, 15, -1, 1], [15, 839, 1, -1], [465, 839, -1, -1]]) {
            ctx.strokeStyle = GOLD;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x, y + sy * (24 + pulse * 13));
            ctx.lineTo(x, y);
            ctx.lineTo(x + sx * (24 + pulse * 13), y);
            ctx.stroke();
        }
        ctx.restore();
    }

    function paint(ctx, canvas, state) {
        if (!ctx || !canvas.width || !canvas.height) return;
        const { time, run, fx, reduced } = state;
        const visualTime = reduced ? 0 : time;
        ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
        backdrop(ctx, visualTime, run.fever > 0, reduced ? 0 : fx.pan);
        renderHeader(ctx, state);
        renderStage(ctx, state);
        ctx.save();
        const shake = reduced ? 0 : fx.shake;
        ctx.translate(Math.sin(time * 143) * shake, Math.cos(time * 113) * shake * .67);
        renderBoard(ctx, state);
        if (!reduced) renderEffects(ctx, fx);
        ctx.restore();
        renderCombo(ctx, state);
        renderCaption(ctx, state);
        if (run.fever > 0) feverBorder(ctx, visualTime);
        if (fx.flash > 0 && !reduced) {
            ctx.save();
            ctx.globalAlpha = fx.flash * .16;
            ctx.fillStyle = run.fever > 0 ? GOLD : AQUA;
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
        }
    }

    function create(root, api = {}) {
        const doc = root.ownerDocument;
        const win = doc.defaultView;
        const dom = makeSurface(root);
        const sound = makeSound(win, api);
        const preference = win.matchMedia?.("(prefers-reduced-motion: reduce)");
        const initial = newRun();
        const state = {
            run: initial,
            board: makeBoard(STAGES[0], initial.random, true),
            phase: "ready",
            mode: FILLED,
            cursor: 0,
            timer: 0,
            time: 0,
            message: "숫자 단서를 보고 빛을 채우세요",
            messageColor: DIM,
            fx: blankEffects(),
            reduced: Boolean(preference?.matches),
            muted: false,
            localPause: false,
            hostPause: false,
            pagePause: Boolean(doc.hidden),
            dead: false,
            id: null,
            lastFrame: null,
            pointer: null,
            seen: new Set()
        };
        const subscriptions = [];
        let observer = null;

        function listen(target, name, fn, options) {
            target.addEventListener(name, fn, options);
            subscriptions.push(() => target.removeEventListener(name, fn, options));
        }

        function frozen() {
            return state.localPause || state.hostPause || state.pagePause;
        }

        function playing() {
            return !state.dead && !frozen() && state.phase === "play";
        }

        function focus(target = dom.surface) {
            target.focus({ preventScroll: true });
        }

        function say(text, color = DIM) {
            state.message = text;
            state.messageColor = color;
            dom.live.textContent = text;
        }

        function updateControls() {
            const isPaused = frozen();
            const isPlaying = playing();
            dom.start.overlay.hidden = isPaused || state.phase !== "ready";
            dom.next.overlay.hidden = isPaused || state.phase !== "clear";
            dom.over.overlay.hidden = isPaused || state.phase !== "over";
            dom.rest.overlay.hidden = !isPaused;
            dom.rest.button.disabled = state.hostPause || state.pagePause;
            dom.ink.disabled = !isPlaying;
            dom.mark.disabled = !isPlaying;
            dom.hint.disabled = !isPlaying || state.run.hints <= 0;
            dom.pause.disabled = !isPlaying;
            dom.mute.disabled = isPaused;
            dom.ink.setAttribute("aria-pressed", String(state.mode === FILLED));
            dom.mark.setAttribute("aria-pressed", String(state.mode === EMPTY));
            dom.mute.setAttribute("aria-pressed", String(state.muted));
            dom.mute.setAttribute("aria-label", state.muted ? "소리 켜기" : "소리 끄기");
            dom.mute.textContent = state.muted ? "♪×" : "♪";
            dom.hint.textContent = `렌즈 ×${state.run.hints}`;
        }

        function adjust() {
            if (state.dead) return;
            const width = dom.surface.clientWidth;
            if (!width) return;
            // Sample the host content box without counting our own intrinsic height.
            const old = dom.surface.style.height;
            dom.surface.style.height = "0px";
            const hostHeight = root.clientHeight;
            dom.surface.style.height = old;
            const viewport = win.visualViewport?.height || win.innerHeight || H;
            const height = hostHeight > 1 ? hostHeight : Math.min(viewport, width * H / W);
            if (height <= 1) return;
            const k = Math.min(width / W, height / H);
            const realW = k * W;
            const realH = k * H;
            const dpr = clamp(win.devicePixelRatio || 1, 1, 2);
            dom.surface.style.height = `${height}px`;
            dom.stage.style.width = `${realW}px`;
            dom.stage.style.height = `${realH}px`;
            dom.stage.style.left = `${(width - realW) / 2}px`;
            dom.stage.style.top = `${(height - realH) / 2}px`;
            dom.surface.style.setProperty("--pa-unit", `${16 * k}px`);
            const pxW = Math.max(1, Math.round(realW * dpr));
            const pxH = Math.max(1, Math.round(realH * dpr));
            if (dom.canvas.width !== pxW) dom.canvas.width = pxW;
            if (dom.canvas.height !== pxH) dom.canvas.height = pxH;
            paint(dom.ctx, dom.canvas, state);
        }

        function schedule() {
            if (!state.dead && !frozen() && state.id === null) {
                state.id = win.requestAnimationFrame(frame);
            }
        }

        function release(resetTrail = false) {
            const id = state.pointer?.id;
            state.pointer = null;
            state.seen.clear();
            if (resetTrail === true) state.fx.last = null;
            if (id !== undefined && dom.canvas.hasPointerCapture?.(id)) {
                dom.canvas.releasePointerCapture(id);
            }
        }

        function stop() {
            if (state.id !== null) win.cancelAnimationFrame(state.id);
            state.id = null;
            state.lastFrame = null;
        }

        function setPause(key, value) {
            if (state.dead) return;
            const wasFrozen = frozen();
            const ownsFocus = dom.surface.contains(doc.activeElement);
            state[key] = Boolean(value);
            const isFrozen = frozen();
            if (isFrozen) {
                stop();
                if (!wasFrozen) release(true);
            }
            sound.setPaused(isFrozen);
            updateControls();
            if (!isFrozen) schedule();
            if (key === "localPause" && value && !dom.rest.button.disabled) {
                focus(dom.rest.button);
            } else if (!isFrozen && wasFrozen && (ownsFocus || key === "localPause")) {
                if (state.phase === "ready") focus(dom.start.button);
                else if (state.phase === "clear") focus(dom.next.button);
                else if (state.phase === "over") focus(dom.over.button);
                else focus();
            }
        }

        function beginInput() {
            sound.unlock();
            if (!state.run.played) {
                state.run.played = true;
                api.addPlay?.();
            }
        }

        function award(amount) {
            const { run } = state;
            run.score += amount;
        }

        function coins(amount) {
            const { run } = state;
            const accepted = Math.min(COIN_CAP - run.coins, amount);
            if (accepted > 0) {
                run.coins += accepted;
                api.addCoins?.(accepted);
            }
        }

        function saveBest() {
            if (state.run.played) api.setBest?.(state.run.score);
        }

        function openBoard() {
            const { run } = state;
            const stage = STAGES[run.index];
            state.board = makeBoard(stage, run.random, run.index === 0);
            state.fx = blankEffects();
            state.phase = "play";
            state.mode = FILLED;
            state.cursor = run.index === 0 ? 1 : 0;
            state.timer = stage.warning;
            say(stage.warning ? "위기! 시간이 다 되면 안정도를 하나 잃어요" :
                (run.index === 0 ? "가운데 가로줄의 단서 2 · 2부터 살펴보세요" : "숫자와 가장 잘 맞는 줄을 찾아보세요"), stage.warning ? GOLD : DIM);
            updateControls();
            focus();
        }

        function start() {
            if (state.dead || frozen() || state.phase !== "ready" && state.phase !== "over") return;
            if (state.phase === "over") state.run = newRun();
            sound.unlock();
            sound.play("tap");
            openBoard();
        }

        function activateFever() {
            const { run, fx } = state;
            run.charge = 0;
            run.fever = FEVER_TIME;
            fx.flash = .65;
            fx.shake = Math.max(fx.shake, 3.2);
            for (const side of [50, 430]) {
                burst(fx, side, 453, GOLD, 27, 225);
                ripple(fx, side, 453, PINK, 114, .61);
            }
            floating(fx, 240, 464, "🔥 FEVER TIME · 2.5×", GOLD, true);
            say("피버! 9초 동안 빛과 완성 줄 점수 2.5배", GOLD);
            sound.play("fever");
        }

        function sweepLines(index) {
            const { board, fx, run } = state;
            const n = board.n;
            let earned = 0;
            for (const line of [Math.floor(index / n), n + index % n]) {
                if (board.completedLines.has(line)) continue;
                const { positions, counts } = board.clues[line];
                const observed = positions.map(pos => board.ink[pos]);
                if (!same(runs(observed), counts) || !positions.every(pos => !board.mask[pos] || board.ink[pos] === FILLED)) continue;
                // Empty lines are handled with the same rule; they score once only.
                board.completedLines.add(line);
                for (const pos of positions) {
                    if (!board.ink[pos]) board.ink[pos] = EMPTY;
                    board.tints[pos] = .48;
                }
                const mid = center(board, positions[Math.floor(n / 2)]);
                const add = Math.round(24 * (run.fever > 0 ? 2.5 : multiplier(run)));
                earned += add;
                ripple(fx, mid.x, mid.y, PURPLE, 84, .51);
                burst(fx, mid.x, mid.y, PURPLE, 12, 96);
            }
            return earned;
        }

        function damage(label, index = -1) {
            const { run, board, fx } = state;
            run.chain = 0;
            run.charge = 0;
            run.life = Math.max(0, run.life - 1);
            const p = index < 0 ? { x: 240, y: 455 } : center(board, index);
            if (index >= 0) board.faults[index] = .46;
            burst(fx, p.x, p.y, PINK, index < 0 ? 28 : 16, 157);
            ripple(fx, p.x, p.y, PINK, 69, .48);
            floating(fx, p.x, p.y - 11, "안정도 −1", PINK);
            fx.shake = Math.max(fx.shake, 4.6);
            say(label, PINK);
            sound.play("hit");
            if (run.life === 0) finish(false);
        }

        function finish(won) {
            const { run } = state;
            state.phase = "over";
            state.timer = 0;
            release();
            saveBest();
            dom.over.title.textContent = won ? "기록소 복원 완료" : "프리즘 연결이 끊겼어요";
            dom.over.copy.textContent = `${run.boards} / ${STAGES.length} 구역 복원 · ${number(run.score)}점 · ${run.coins}코인`;
            dom.over.foot.textContent = `최고 연속 ${run.peak}회 · 조작 시간 ${Math.floor(run.elapsed)}초`;
            sound.play(won ? "fever" : "over");
            updateControls();
            focus(dom.over.button);
        }

        function clear() {
            const { run, fx } = state;
            const crisis = state.timer > 0;
            const bonus = 90 + run.index * 20 + (crisis ? Math.ceil(state.timer) * 4 : 0);
            award(bonus);
            coins(crisis ? 7 : 5);
            run.boards++;
            state.timer = 0;
            release();
            if (run.boards === STAGES.length) {
                finish(true);
                return;
            }
            saveBest();
            state.phase = "clear";
            dom.next.copy.textContent = `구역 보너스 +${number(bonus)} · 누적 ${number(run.score)}점 · ${run.coins}코인`;
            dom.next.foot.textContent = `다음 구역: ${STAGES[run.index + 1].title} (${STAGES[run.index + 1].n}×${STAGES[run.index + 1].n})`;
            burst(fx, 240, 460, AQUA, 40, 254);
            ripple(fx, 240, 460, GOLD, 143, .65);
            sound.play("combo");
            updateControls();
            focus(dom.next.button);
        }

        function next() {
            if (state.dead || frozen() || state.phase !== "clear") return;
            state.run.index++;
            sound.unlock();
            sound.play("tap");
            openBoard();
        }

        function collectRelic() {
            const { run, fx, board } = state;
            const p = center(board, board.itemPos);
            run.hints = Math.min(3, run.hints + 1);
            run.life = Math.min(LIFE_CAP, run.life + 1);
            coins(2);
            burst(fx, p.x, p.y, GOLD, 24, 176);
            ripple(fx, p.x, p.y, GOLD, 93, .60);
            say("황금 프리즘: 렌즈 +1 · 안정도 회복 · 코인 +2 (상한 적용)", GOLD);
            updateControls();
        }

        function act(index, mode) {
            if (!playing() || index < 0 || index >= state.board.ink.length) return false;
            const { board, run, fx } = state;
            state.cursor = index;
            if (board.ink[index] !== UNKNOWN || board.faults[index] > 0) return false;
            beginInput();
            const p = center(board, index);
            trailTo(fx, p.x, p.y, state.time, run.chain, mode === FILLED ? AQUA : PURPLE, true);
            if (Number(mode === FILLED) !== board.mask[index]) {
                damage(mode === FILLED ? "빛이 없는 칸이에요. 숫자 단서를 다시 확인하세요" : "이 칸에는 빛이 들어가요", index);
                return false;
            }
            board.ink[index] = mode;
            board.tints[index] = 1;
            if (board.lastHint === index) board.hintLife = 0;
            if (mode === EMPTY) {
                const lineScore = sweepLines(index);
                if (lineScore) {
                    award(lineScore);
                    floating(fx, p.x, p.y - 16, `+${lineScore}`, PURPLE);
                    fx.shake = Math.max(fx.shake, 1.4);
                    sound.play("score");
                } else {
                    sound.play("tap");
                }
                return true;
            }
            board.remaining--;
            run.chain++;
            run.peak = Math.max(run.chain, run.peak);
            if (!run.fever) run.charge++;
            const triggered = run.charge >= FEVER_THRESHOLD;
            if (triggered) activateFever();
            const lineScore = sweepLines(index);
            const gain = Math.round((12 + run.index * 3) * (run.fever > 0 ? 2.5 : multiplier(run))) + lineScore;
            award(gain);
            const accent = run.fever > 0 ? GOLD : AQUA;
            burst(fx, p.x, p.y, accent, run.fever > 0 ? 20 : 12, 80 + fx.energy * 90);
            ripple(fx, p.x, p.y, accent, 47 + Math.min(25, run.chain * 1.8));
            floating(fx, p.x, p.y - 13, `+${gain}`, accent);
            fx.shake = Math.max(fx.shake, 1.25 + Math.min(2.1, run.chain * .14));
            if (!triggered) sound.play(run.chain % 3 === 0 ? "combo" : "score");
            if (index === board.itemPos) collectRelic();
            if (board.remaining === 0) clear();
            return true;
        }

        function useHint() {
            if (!playing() || state.run.hints === 0) return;
            const { board, run, fx } = state;
            if (board.hintLife > 0 && board.ink[board.lastHint] === UNKNOWN) return;
            const step = board.proof.find(item => board.ink[item.pos] === UNKNOWN);
            if (!step) return;
            beginInput();
            run.hints--;
            board.lastHint = step.pos;
            board.hintLife = 8;
            state.cursor = step.pos;
            const location = `${Math.floor(step.pos / board.n) + 1}행 ${step.pos % board.n + 1}열`;
            const axis = step.line < board.n ? "가로" : "세로";
            say(`렌즈: ${location} ${step.value === FILLED ? "채우기" : "제외"} · ${axis} 단서`, GOLD);
            const p = center(board, step.pos);
            ripple(fx, p.x, p.y, GOLD, 79, .65);
            sound.play("tap");
            updateControls();
            focus();
        }

        function selectMode(mode) {
            if (!playing()) return;
            state.mode = mode;
            sound.unlock();
            sound.play("tap");
            updateControls();
            focus();
        }

        function tick(dt) {
            const { run, board, fx } = state;
            state.time += dt;
            updateEffects(fx, dt);
            if (state.phase !== "play") return;
            if (run.played) run.elapsed += dt;
            if (run.fever > 0) {
                run.fever = Math.max(0, run.fever - dt);
                if (!run.fever) say("피버 종료. 새 연속 복원으로 다시 충전하세요");
            }
            if (state.timer > 0) {
                state.timer = Math.max(0, state.timer - dt);
                if (state.timer === 0) damage("전력 위기 종료. 안정도를 하나 잃었지만 복원은 계속돼요");
            }
            if (board.hintLife > 0) board.hintLife = Math.max(0, board.hintLife - dt);
            for (let i = 0; i < board.ink.length; i++) {
                if (board.tints[i] > 0) board.tints[i] = Math.max(0, board.tints[i] - 3.4 * dt);
                if (board.faults[i] > 0) board.faults[i] = Math.max(0, board.faults[i] - dt);
            }
        }

        function frame(timestamp) {
            state.id = null;
            if (state.dead || frozen()) return;
            const dt = state.lastFrame === null ? 0 : clamp((timestamp - state.lastFrame) / 1000, 0, .12);
            state.lastFrame = timestamp;
            tick(dt);
            paint(dom.ctx, dom.canvas, state);
            schedule();
        }

        function coords(event) {
            const rect = dom.canvas.getBoundingClientRect();
            return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
        }

        function pick(p) {
            const { n, x, y, size, span } = layout(state.board.n);
            if (p.x < x || p.x >= x + span || p.y < y || p.y >= y + span) return -1;
            return Math.floor((p.y - y) / size) * n + Math.floor((p.x - x) / size);
        }

        function strokeTo(p, mode) {
            const index = pick(p);
            if (index === -1 || state.seen.has(index)) return;
            state.seen.add(index);
            if (!act(index, mode) && state.board.faults[index] > 0) release();
        }

        function pointerDown(event) {
            if (!playing() || state.pointer || event.isPrimary === false || event.button !== 0 && event.button !== 2) return;
            const p = coords(event);
            if (pick(p) < 0) return;
            event.preventDefault();
            focus();
            const mode = event.button === 2 ? EMPTY : state.mode;
            state.pointer = { id: event.pointerId, mode, p };
            dom.canvas.setPointerCapture?.(event.pointerId);
            strokeTo(p, mode);
        }

        function pointerMove(event) {
            if (!playing()) return;
            const p = coords(event);
            const cursor = pick(p);
            if (cursor >= 0) state.cursor = cursor;
            const pointer = state.pointer;
            if (!pointer || pointer.id !== event.pointerId) return;
            const from = pointer.p;
            const points = clamp(Math.ceil(Math.hypot(p.x - from.x, p.y - from.y) / (layout(state.board.n).size * .38)), 1, 80);
            for (let i = 1; i <= points && playing() && state.pointer === pointer; i++) {
                const fraction = i / points;
                strokeTo({ x: mix(from.x, p.x, fraction), y: mix(from.y, p.y, fraction) }, pointer.mode);
            }
            pointer.p = p;
            if (playing() && state.pointer === pointer && cursor >= 0) {
                trailTo(state.fx, p.x, p.y, state.time, state.run.chain, pointer.mode === FILLED ? AQUA : PURPLE);
            }
        }

        function pointerEnd(event) {
            if (state.pointer?.id === event.pointerId) release();
        }

        function shiftCursor(dx, dy) {
            const n = state.board.n;
            const x = clamp(state.cursor % n + dx, 0, n - 1);
            const y = clamp(Math.floor(state.cursor / n) + dy, 0, n - 1);
            state.cursor = y * n + x;
        }

        function keyDown(event) {
            const active = doc.activeElement;
            if (state.dead || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
            if (active?.matches?.("input,textarea,select,[contenteditable]:not([contenteditable=false])")) return;
            if (active && active !== doc.body && active !== root && !dom.surface.contains(active)) return;
            const key = event.key.toLowerCase();
            const pauseKey = key === "p";
            if (pauseKey && !event.repeat && !state.hostPause && !state.pagePause && state.phase === "play") {
                event.preventDefault();
                setPause("localPause", !state.localPause);
                return;
            }
            if (frozen()) return;
            const actionKey = key === " " || key === "enter";
            if (actionKey && active?.matches?.("button")) return;
            if (state.phase !== "play") {
                if (!actionKey || event.repeat) return;
                event.preventDefault();
                if (state.phase === "clear") next();
                else start();
                return;
            }
            const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
            if (Object.hasOwn(arrows, key)) {
                event.preventDefault();
                shiftCursor(...arrows[key]);
            } else if (actionKey || key === "x" || key === "h") {
                event.preventDefault();
                if (event.repeat) return;
                if (key === "h") useHint();
                else act(state.cursor, key === "x" ? EMPTY : FILLED);
            }
        }

        if (!dom.ctx) {
            dom.stage.style.inset = "0";
            dom.surface.style.minHeight = "180px";
            const failed = element(doc, "p", "", "이 브라우저에서는 Canvas 2D를 사용할 수 없어요.");
            dom.stage.append(failed);
        } else {
            listen(dom.start.button, "click", start);
            listen(dom.over.button, "click", start);
            listen(dom.next.button, "click", next);
            listen(dom.rest.button, "click", () => setPause("localPause", false));
            listen(dom.pause, "click", () => {
                if (playing()) setPause("localPause", true);
            });
            listen(dom.ink, "click", () => selectMode(FILLED));
            listen(dom.mark, "click", () => selectMode(EMPTY));
            listen(dom.hint, "click", useHint);
            listen(dom.mute, "click", () => {
                if (state.dead || frozen()) return;
                state.muted = !state.muted;
                sound.setMuted(state.muted);
                if (!state.muted) {
                    sound.unlock();
                    sound.play("tap");
                }
                updateControls();
            });
            listen(dom.canvas, "pointerdown", pointerDown);
            listen(dom.canvas, "pointermove", pointerMove);
            listen(dom.canvas, "pointerup", pointerEnd);
            listen(dom.canvas, "pointercancel", pointerEnd);
            listen(dom.canvas, "lostpointercapture", pointerEnd);
            listen(dom.canvas, "contextmenu", event => event.preventDefault());
            listen(win, "keydown", keyDown);
            listen(win, "blur", () => release(true));
            listen(win, "resize", adjust);
            if (win.visualViewport) listen(win.visualViewport, "resize", adjust);
            listen(doc, "visibilitychange", () => setPause("pagePause", doc.hidden));
            if (preference?.addEventListener) {
                listen(preference, "change", event => {
                    state.reduced = event.matches;
                    paint(dom.ctx, dom.canvas, state);
                });
            }
            if (win.ResizeObserver) {
                observer = new win.ResizeObserver(adjust);
                observer.observe(root);
            }
            updateControls();
            adjust();
            schedule();
        }

        if (typeof api.setPauseHandler === "function") {
            api.setPauseHandler(function (value) { setPause("hostPause", Boolean(value)); });
        }

        return {
            get paused() {
                return frozen();
            },
            set paused(value) {
                setPause("hostPause", value);
            },
            pause() {
                setPause("hostPause", true);
            },
            resume() {
                setPause("hostPause", false);
            },
            setPaused(value) {
                setPause("hostPause", value);
            },
            restart() {
                if (state.dead) return;
                setPause("hostPause", false);
                setPause("localPause", false);
                state.run = newRun();
                state.board = makeBoard(STAGES[0], state.run.random, true);
                state.phase = "ready";
                state.mode = FILLED;
                state.cursor = 0;
                state.timer = 0;
                state.time = 0;
                state.fx = blankEffects();
                say("숫자 단서를 보고 빛을 채우세요", DIM);
                updateControls();
                schedule();
            },
            __qa: !win.__GL_QA ? undefined : {
                state() {
                    const run = state.run;
                    return {
                        phase: state.phase, paused: frozen(), localPause: state.localPause,
                        hostPause: state.hostPause, score: run.score, coins: run.coins,
                        life: run.life, chain: run.chain, peak: run.peak, fever: run.fever,
                        hints: run.hints, index: run.index, boards: run.boards,
                        played: run.played, mode: state.mode, time: +state.time.toFixed(1)
                    };
                }
            },
            destroy() {
                if (state.dead) return;
                state.dead = true;
                stop();
                release();
                for (const unsubscribe of subscriptions.splice(0).reverse()) unsubscribe();
                observer?.disconnect();
                sound.destroy();
                dom.style.remove();
                dom.surface.remove();
                saveBest();
            }
        };
    }

    window.GameLand.register({
        id: "prism-archive",
        name: "프리즘 복원소",
        icon: "🔷",
        genre: "노노그램 · 논리 퍼즐",
        desc: "가로·세로 단서로 숨은 빛의 격자를 복원하세요. 연속 복원으로 피버를 켜고 전력 위기를 돌파하세요!",
        accents: ["#64ffe1", "#b493ff"],
        preview,
        create
    });
})();
