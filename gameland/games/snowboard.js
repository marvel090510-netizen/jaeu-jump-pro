/* 🏂 네온 스노우보드 슬라럼 — GameLand module (id: snowboard) v2
   깃발 게이트·트릭 점프·웨이브·예티 보스까지 확장한 설산 슬라럼. */
(function () {
'use strict';

/* ==========================================================================
   CONSTANTS & MATH HELPERS
   ========================================================================== */
const W = 480, H = 854;          // virtual resolution
const PY = 650;                  // player screen Y (ground contact)
const HORIZON = 150;             // vanishing line
const FOCAL = 600;               // perspective focal length
const D0 = 3000;                 // spawn depth
const TAU = Math.PI * 2;
const LANES = [70, 155, 240, 325, 410];
const MAXV = 560;                // max lateral speed
const FONT = "'Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif";
let uidCounter = 0;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(rand(a, b + 1));
const ease = (t) => t * t * (3 - 2 * t);
function hash(n) { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
function proj(wx, d) {
  const s = 1 / (1 + d / FOCAL);
  return { s: s, x: W / 2 + (wx - W / 2) * s, y: HORIZON + (PY - HORIZON) * s };
}
function pickW(opts) {
  let sum = 0; for (const o of opts) sum += o[1];
  let r = Math.random() * sum;
  for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
  return opts[0][0];
}
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function glowText(c, text, x, y, size, color, align, weight) {
  c.font = (weight || '800') + ' ' + size + 'px ' + FONT;
  c.textAlign = align || 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = Math.max(3, size * 0.16);
  c.strokeStyle = 'rgba(4,6,28,.88)';
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}

/* ==========================================================================
   SHARED DRAWING (used by game AND hub preview)
   ========================================================================== */
function drawSky(c, t, shift) {
  let g = c.createLinearGradient(0, 0, 0, HORIZON + 30);
  g.addColorStop(0, '#03051a'); g.addColorStop(0.55, '#170a3d'); g.addColorStop(1, '#431064');
  c.fillStyle = g; c.fillRect(-30, -30, W + 60, HORIZON + 70);
  // stars
  for (let i = 0; i < 60; i++) {
    const x = (hash(i + 1) * W - shift * 0.03 + W * 10) % W;
    const y = hash(i + 99) * HORIZON * 0.92;
    const a = 0.3 + 0.7 * Math.abs(Math.sin(t * 1.4 + i * 1.7));
    c.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
    c.fillRect(x, y, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
  }
  // aurora bands
  c.save();
  c.globalCompositeOperation = 'lighter';
  const hues = [150, 190, 300];
  for (let b = 0; b < 3; b++) {
    c.beginPath();
    const pts = [];
    for (let x = -10; x <= W + 10; x += 16) {
      pts.push([x, 46 + b * 24 + Math.sin(x * 0.012 + t * 0.6 + b * 2 - shift * 0.004) * 18 + Math.sin(x * 0.031 - t * 0.45) * 8]);
    }
    c.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts) c.lineTo(p[0], p[1]);
    for (let i = pts.length - 1; i >= 0; i--) c.lineTo(pts[i][0], pts[i][1] + 38 + Math.sin(i * 0.6 + t + b) * 10);
    c.closePath();
    const gg = c.createLinearGradient(0, 20, 0, 140);
    gg.addColorStop(0, 'hsla(' + hues[b] + ',100%,60%,0)');
    gg.addColorStop(0.5, 'hsla(' + hues[b] + ',100%,60%,.17)');
    gg.addColorStop(1, 'hsla(' + hues[b] + ',100%,60%,0)');
    c.fillStyle = gg; c.fill();
  }
  c.restore();
  // moon
  const mx = W * 0.78 - shift * 0.02, my = 74;
  const mg = c.createRadialGradient(mx, my, 4, mx, my, 70);
  mg.addColorStop(0, 'rgba(255,240,255,.95)'); mg.addColorStop(0.25, 'rgba(255,170,240,.35)'); mg.addColorStop(1, 'rgba(255,100,220,0)');
  c.fillStyle = mg; c.fillRect(mx - 80, my - 80, 160, 160);
  c.fillStyle = '#fff3ff'; c.beginPath(); c.arc(mx, my, 17, 0, TAU); c.fill();
  // mountains (2 parallax layers)
  drawMount(c, shift, 0.05, 78, '#140f4a', 'rgba(255,61,154,.55)', 1.3);
  drawMount(c, shift, 0.13, 46, '#0b1238', 'rgba(55,229,255,.6)', 4.1);
}
function drawMount(c, shift, f, amp, fill, stroke, seed) {
  c.beginPath(); c.moveTo(-20, HORIZON + 8);
  for (let x = -20; x <= W + 20; x += 14) {
    const xx = x + shift * f;
    const y = HORIZON + 6 - amp * (0.45 + 0.3 * Math.sin(xx * 0.011 + seed) + 0.25 * Math.sin(xx * 0.027 + seed * 2.3) + 0.12 * Math.sin(xx * 0.06 + seed * 4));
    c.lineTo(x, y);
  }
  c.lineTo(W + 20, HORIZON + 8); c.closePath();
  c.fillStyle = fill; c.fill();
  c.lineWidth = 1.6; c.strokeStyle = stroke; c.stroke();
}
function drawTree(c, x, y, sz, hue, al) {
  if (sz < 2) return;
  c.save(); c.globalAlpha = al;
  const w = sz * 0.55;
  c.fillStyle = '#2a1030'; c.fillRect(x - sz * 0.04, y - sz * 0.16, sz * 0.08, sz * 0.16);
  c.fillStyle = '#07162e';
  c.strokeStyle = 'hsl(' + hue + ',100%,62%)';
  c.lineWidth = Math.max(1, sz * 0.025);
  for (let i = 0; i < 3; i++) {
    const yb = y - sz * 0.14 - i * sz * 0.26, ww = w * (1 - i * 0.25), hh = sz * 0.42;
    c.beginPath(); c.moveTo(x - ww / 2, yb); c.lineTo(x, yb - hh); c.lineTo(x + ww / 2, yb); c.closePath();
    c.fill(); c.stroke();
    if (i === 2) {
      c.fillStyle = 'rgba(255,255,255,.85)';
      c.beginPath(); c.moveTo(x - ww * 0.2, yb - hh * 0.62); c.lineTo(x, yb - hh); c.lineTo(x + ww * 0.2, yb - hh * 0.62); c.closePath(); c.fill();
    }
  }
  c.restore();
}
function drawGround(c, scroll, shift, t, hue) {
  let g = c.createLinearGradient(0, HORIZON, 0, H);
  g.addColorStop(0, '#2b2a72'); g.addColorStop(0.22, '#16215a'); g.addColorStop(1, '#070c2a');
  c.fillStyle = g; c.fillRect(-30, HORIZON, W + 60, H - HORIZON + 40);
  // snowy track
  const a = proj(TRACK_L, 7000), b = proj(TRACK_R, 7000), e = proj(TRACK_R, -200), f = proj(TRACK_L, -200);
  const tg = c.createLinearGradient(0, HORIZON, 0, H);
  tg.addColorStop(0, 'rgba(190,230,255,.02)'); tg.addColorStop(1, 'rgba(190,230,255,.13)');
  c.fillStyle = tg;
  c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(e.x, e.y); c.lineTo(f.x, f.y); c.closePath(); c.fill();
  // horizon glow
  c.save(); c.globalCompositeOperation = 'lighter';
  const hg = c.createLinearGradient(0, HORIZON - 14, 0, HORIZON + 46);
  hg.addColorStop(0, 'rgba(255,80,200,0)'); hg.addColorStop(0.3, 'rgba(255,80,200,.4)'); hg.addColorStop(1, 'rgba(255,80,200,0)');
  c.fillStyle = hg; c.fillRect(0, HORIZON - 14, W, 60);
  c.restore();
  // decor trees (side parallax)
  for (let k = 14; k >= 0; k--) {
    const idx = Math.floor(scroll / 260) + k;
    const d = idx * 260 - scroll;
    if (d < -190) continue;
    for (let sd = 0; sd < 2; sd++) {
      if (hash(idx * 1.3 + sd) < 0.22) continue;
      const hs = hash(idx * 3.7 + sd * 11.3);
      const wx = sd === 0 ? -10 - hs * 150 : W + 10 + hs * 150;
      const p = proj(wx, d);
      drawTree(c, p.x, p.y, (70 + hash(idx + sd * 5) * 60) * p.s * 1.25, sd ? 300 : 180, clamp(p.s * 3, 0, 1));
    }
  }
  c.save(); c.globalCompositeOperation = 'lighter';
  // horizontal neon bands
  const spc = 200, off = scroll % spc;
  for (let k = 0; k < 18; k++) {
    const d = k * spc - off;
    if (d < -190) continue;
    const p0 = proj(0, d), p1 = proj(W, d);
    c.strokeStyle = 'hsla(' + hue + ',100%,62%,' + (clamp(p0.s * 1.3, 0, 1) * 0.42).toFixed(3) + ')';
    c.lineWidth = Math.max(1, 2.2 * p0.s);
    c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
  }
  // radial lanes
  for (let i = 0; i <= 5; i++) {
    const wx = TRACK_L + i * 88;
    const p0 = proj(wx, 7000), p1 = proj(wx, -190);
    const edgeLine = (i === 0 || i === 5);
    if (edgeLine) {
      c.strokeStyle = 'rgba(255,61,154,.28)'; c.lineWidth = 9;
      c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
      c.strokeStyle = 'rgba(255,120,200,.95)'; c.lineWidth = 2.4;
    } else {
      c.strokeStyle = 'hsla(' + hue + ',100%,60%,.22)'; c.lineWidth = 1.2;
    }
    c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
  }
  // rail posts
  const pso = scroll % 300;
  for (let k = 0; k < 11; k++) {
    const d = k * 300 - pso;
    if (d < -190) continue;
    for (let sd = 0; sd < 2; sd++) {
      const p = proj(sd ? TRACK_R : TRACK_L, d);
      c.fillStyle = sd ? 'rgba(55,229,255,.9)' : 'rgba(255,61,154,.9)';
      c.fillRect(p.x - 2 * p.s - 0.5, p.y - 30 * p.s, 4 * p.s + 1, 30 * p.s);
      c.beginPath(); c.arc(p.x, p.y - 31 * p.s, 4.5 * p.s + 1, 0, TAU); c.fill();
    }
  }
  c.restore();
}
function drawGate(c, wx, d, w, st, t, power, al) {
  const L = proj(wx - w / 2, d), R = proj(wx + w / 2, d), M = proj(wx, d);
  const s = L.s, ph = (power ? 118 : 94) * s;
  let cl, cr;
  if (st === 1) { cl = '#52ffa8'; cr = '#52ffa8'; }
  else if (st === 2) { cl = '#69708f'; cr = '#69708f'; }
  else if (power) { cl = '#ffd34d'; cr = '#ff9d2d'; }
  else { cl = '#ff3d9a'; cr = '#2de2ff'; }
  c.save();
  c.globalAlpha = al * (st === 2 ? 0.5 : 1);
  // curtain
  const cg = c.createLinearGradient(L.x, 0, R.x, 0);
  cg.addColorStop(0, cl); cg.addColorStop(1, cr);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = al * (st === 2 ? 0.05 : 0.1 + 0.05 * Math.sin(t * 6 + wx));
  c.fillStyle = cg;
  c.beginPath(); c.moveTo(L.x, L.y); c.lineTo(R.x, R.y); c.lineTo(R.x, R.y - ph); c.lineTo(L.x, L.y - ph); c.closePath(); c.fill();
  c.globalAlpha = al * (st === 2 ? 0.25 : 0.75);
  c.strokeStyle = cg; c.lineWidth = Math.max(1.5, 4 * s);
  c.beginPath(); c.moveTo(L.x, L.y); c.lineTo(R.x, R.y); c.stroke();
  // center chevrons (aim helper)
  if (st === 0) {
    c.fillStyle = power ? 'rgba(255,230,120,.9)' : 'rgba(255,255,255,.75)';
    const cw = 14 * s, ch = 12 * s, bob = (Math.sin(t * 8) * 0.5 + 0.5) * 4 * s;
    c.beginPath(); c.moveTo(M.x, M.y - ch - bob); c.lineTo(M.x - cw, M.y - bob); c.lineTo(M.x + cw, M.y - bob); c.closePath(); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = al * (st === 2 ? 0.55 : 1);
  // poles
  const poles = [[L, cl, 1], [R, cr, -1]];
  for (const pl of poles) {
    const P = pl[0];
    c.strokeStyle = pl[1]; c.lineWidth = Math.max(1.5, 5 * s);
    c.beginPath(); c.moveTo(P.x, P.y); c.lineTo(P.x, P.y - ph); c.stroke();
    c.fillStyle = pl[1];
    c.beginPath(); c.moveTo(P.x, P.y - ph); c.lineTo(P.x + pl[2] * 30 * s, P.y - ph + 10 * s); c.lineTo(P.x, P.y - ph + 22 * s); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(P.x, P.y - ph, 4.5 * s + 0.8, 0, TAU); c.fill();
  }
  if (power) {
    c.font = Math.round(26 * s) + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('💥', M.x, M.y - ph * 0.55);
  }
  c.restore();
}
function drawRider(c, x, y, o) {
  const air = o.air || 0;
  const sh = clamp(1 - air / 170, 0.35, 1);
  c.save();
  c.fillStyle = 'rgba(0,0,0,.38)';
  c.beginPath(); c.ellipse(x, y + 6, 24 * sh, 7 * sh, 0, 0, TAU); c.fill();
  if (o.blink) c.globalAlpha = 0.35;
  c.translate(x, y - air);
  c.rotate(o.lean * 0.3);
  // board (seen from behind)
  const bg = c.createLinearGradient(0, -28, 0, 16);
  bg.addColorStop(0, 'hsl(' + ((o.hue + 40) % 360) + ',100%,66%)'); bg.addColorStop(1, 'hsl(' + o.hue + ',100%,52%)');
  c.fillStyle = bg;
  c.beginPath(); c.moveTo(-11, 16); c.lineTo(11, 16); c.lineTo(7.5, -28); c.lineTo(-7.5, -28); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.4; c.stroke();
  // legs
  c.fillStyle = '#171b46';
  c.fillRect(-9, -12, 7, 18); c.fillRect(2, -12, 7, 18);
  // torso
  c.fillStyle = 'hsl(' + ((o.hue + 160) % 360) + ',95%,58%)';
  rr(c, -12, -37, 24, 28, 8); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.2; c.stroke();
  // arms
  c.fillStyle = 'hsl(' + ((o.hue + 160) % 360) + ',95%,46%)';
  rr(c, -19, -34, 8, 20, 4); c.fill(); rr(c, 11, -34, 8, 20, 4); c.fill();
  // helmet
  c.fillStyle = 'hsl(' + ((o.hue + 80) % 360) + ',100%,62%)';
  c.beginPath(); c.arc(0, -45, 10, 0, TAU); c.fill();
  c.fillStyle = '#10143a'; c.fillRect(-10, -47, 20, 4);
  c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -56, 3.4, 0, TAU); c.fill();
  c.restore();
  if (o.shield) {
    c.save();
    c.strokeStyle = 'rgba(77,216,255,' + (0.6 + 0.3 * Math.sin(o.t * 9)).toFixed(2) + ')'; c.lineWidth = 3;
    c.fillStyle = 'rgba(77,216,255,.12)';
    c.beginPath(); c.arc(x, y - air - 28, 38, 0, TAU); c.fill(); c.stroke();
    c.restore();
  }
}
function drawRock(c, x, y, r, seed, al) {
  c.save(); c.globalAlpha = al;
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y + 2, r * 1.2, r * 0.32, 0, 0, TAU); c.fill();
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI + Math.PI;
    const rad = r * (0.85 + hash(seed + i) * 0.3);
    const px = x + Math.cos(a) * rad * 1.15, py = y + Math.sin(a) * rad * 1.05;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.lineTo(x + r * 1.15, y); c.closePath();
  const rg = c.createLinearGradient(0, y - r, 0, y);
  rg.addColorStop(0, '#46527f'); rg.addColorStop(1, '#1b2142');
  c.fillStyle = rg; c.fill();
  c.strokeStyle = '#8fb0ff'; c.lineWidth = Math.max(1, r * 0.09); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.85)';
  c.beginPath(); c.ellipse(x - r * 0.2, y - r * 0.75, r * 0.4, r * 0.14, -0.3, 0, TAU); c.fill();
  c.restore();
}
function drawIce(c, x, y, r, t, al) {
  c.save(); c.globalAlpha = al;
  c.fillStyle = 'rgba(120,230,255,.26)'; c.strokeStyle = 'rgba(210,255,255,.85)'; c.lineWidth = Math.max(1, r * 0.04);
  c.beginPath(); c.ellipse(x, y, r, r * 0.3, 0, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,' + (0.4 + 0.3 * Math.sin(t * 5)).toFixed(2) + ')';
  c.beginPath(); c.moveTo(x - r * 0.5, y - r * 0.05); c.lineTo(x - r * 0.1, y - r * 0.12); c.moveTo(x + r * 0.1, y + r * 0.08); c.lineTo(x + r * 0.55, y); c.stroke();
  c.restore();
}
function drawBall(c, x, y, r, rot, al) {
  c.save(); c.globalAlpha = al;
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(x, y + 2, r * 1.0, r * 0.28, 0, 0, TAU); c.fill();
  const cy = y - r;
  const g = c.createRadialGradient(x - r * 0.35, cy - r * 0.4, r * 0.1, x, cy, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#a9dcff'); g.addColorStop(1, '#4570d8');
  c.fillStyle = g; c.beginPath(); c.arc(x, cy, r, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = Math.max(1, r * 0.08);
  c.beginPath(); c.arc(x, cy, r * 0.62, rot, rot + 1.6); c.stroke();
  c.beginPath(); c.arc(x, cy, r * 0.32, rot + 3, rot + 4.4); c.stroke();
  c.strokeStyle = 'rgba(255,90,140,.9)'; c.lineWidth = Math.max(1.2, r * 0.07);
  c.beginPath(); c.arc(x, cy, r, 0, TAU); c.stroke();
  c.restore();
}
const ITEM_DEF = {
  star: { e: '⭐', col: '255,225,77' },
  boost: { e: '⚡', col: '255,157,45' },
  shield: { e: '🛡️', col: '77,216,255' },
  heart: { e: '❤️', col: '255,77,121' }
};
function drawItem(c, type, x, y, s, t, al) {
  const df = ITEM_DEF[type]; if (!df) return;
  const cy = y - 36 * s + Math.sin(t * 4 + x) * 5 * s;
  c.save(); c.globalAlpha = al;
  const gr = c.createRadialGradient(x, cy, 2, x, cy, 30 * s);
  gr.addColorStop(0, 'rgba(' + df.col + ',.75)'); gr.addColorStop(1, 'rgba(' + df.col + ',0)');
  c.fillStyle = gr; c.fillRect(x - 32 * s, cy - 32 * s, 64 * s, 64 * s);
  c.font = Math.round(26 * s) + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(df.e, x, cy);
  c.restore();
}
function edgeGlow(c, hue, a, size) {
  size = size || 76;
  const col0 = 'hsla(' + hue + ',100%,60%,' + a.toFixed(3) + ')', col1 = 'hsla(' + hue + ',100%,60%,0)';
  let g = c.createLinearGradient(0, 0, size, 0); g.addColorStop(0, col0); g.addColorStop(1, col1); c.fillStyle = g; c.fillRect(0, 0, size, H);
  g = c.createLinearGradient(W, 0, W - size, 0); g.addColorStop(0, col0); g.addColorStop(1, col1); c.fillStyle = g; c.fillRect(W - size, 0, size, H);
  g = c.createLinearGradient(0, 0, 0, size); g.addColorStop(0, col0); g.addColorStop(1, col1); c.fillStyle = g; c.fillRect(0, 0, W, size);
  g = c.createLinearGradient(0, H, 0, H - size); g.addColorStop(0, col0); g.addColorStop(1, col1); c.fillStyle = g; c.fillRect(0, H - size, W, size);
}
const TRACK_L = 20, TRACK_R = 460;

/* ==========================================================================
   HUB PREVIEW  (deterministic, time-driven)
   ========================================================================== */
function preview(ctx, w, h, t) {
  const tt = t > 5000 ? t / 1000 : (t || 0);
  const s = Math.max(w / W, h / H);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.translate((w - W * s) / 2, (h - H * s) / 2);
  ctx.scale(s, s);
  const SP = 520;
  const gxOf = (i) => 240 + Math.sin(i * 1.7) * 120;
  const speed = 430;
  const scroll = tt * speed;
  const pxAt = (sc) => {
    const i0 = Math.floor(sc / SP), fr = (sc % SP) / SP;
    return lerp(gxOf(i0), gxOf(i0 + 1), ease(fr));
  };
  const px = pxAt(scroll);
  const hue = (tt % 12 > 8) ? (tt * 160) % 360 : 190;
  ctx.fillStyle = '#04061a'; ctx.fillRect(0, 0, W, H);
  drawSky(ctx, tt, px - W / 2);
  drawGround(ctx, scroll, px - W / 2, tt, hue);
  // gates
  for (let k = 6; k >= 0; k--) {
    const idx = Math.floor(scroll / SP) + k;
    const d = idx * SP - scroll;
    if (d < -190) continue;
    drawGate(ctx, gxOf(idx), d, 190, d < 0 ? 1 : 0, tt, false, clamp((D0 - d) / 600, 0, 1));
  }
  // trail
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const d = -i * 16, sc = scroll - i * 16;
    const p = proj(pxAt(sc), d);
    const q = proj(pxAt(sc - 16), d - 16);
    const al = 1 - i / 26;
    for (let side = -1; side <= 1; side += 2) {
      ctx.strokeStyle = 'hsla(' + ((hue + i * 6) % 360) + ',100%,62%,' + (al * 0.85).toFixed(2) + ')';
      ctx.lineWidth = Math.max(1, 5 * p.s * al);
      ctx.beginPath(); ctx.moveTo(p.x + side * 7 * p.s, p.y); ctx.lineTo(q.x + side * 7 * q.s, q.y); ctx.stroke();
    }
  }
  ctx.restore();
  const lean = clamp((pxAt(scroll + 20) - pxAt(scroll - 20)) / 40, -1, 1);
  drawRider(ctx, px, PY, { lean: lean, air: 0, hue: hue, t: tt, shield: false, blink: false });
  // snow
  ctx.fillStyle = 'rgba(255,255,255,.8)';
  for (let i = 0; i < 70; i++) {
    const z = 0.3 + hash(i) * 0.7;
    const x = (hash(i + 50) * W + Math.sin(tt + i) * 14) % W;
    const y = (hash(i + 7) * H + tt * 90 * z) % H;
    ctx.fillRect(x, y, 2 * z + 0.5, 2 * z + 0.5);
  }
  // fever edge pulse
  if (tt % 12 > 8) edgeGlow(ctx, (tt * 160) % 360, 0.35 + 0.15 * Math.sin(tt * 8));
  glowText(ctx, '🏂 NEON SLALOM', W / 2, 98, 40, '#fff', 'center', '900');
  glowText(ctx, tt % 12 > 8 ? '🔥 FEVER TIME ×3' : 'COMBO ×' + (1 + Math.floor((tt % 8) / 2)), W / 2, 150, 26, tt % 12 > 8 ? '#ffb347' : '#37e5ff');
  ctx.restore();
}

/* ==========================================================================
   GAME CREATE
   ========================================================================== */
function create(root, api) {
  api = api || {};
  const uid = 'ns' + (++uidCounter);
  const cleanups = [];
  let destroyed = false, raf = 0;
  const on = (tg, ev, fn, opt) => { tg.addEventListener(ev, fn, opt); cleanups.push(() => tg.removeEventListener(ev, fn, opt)); };
  const sfx = (n) => { try { const s = api.sfx; if (s && typeof s[n] === 'function') s[n](); } catch (e) {} };

  /* ---------- DOM / style ---------- */
  const styleEl = document.createElement('style');
  styleEl.id = uid + '-style';
  styleEl.textContent = `
  [hidden]{display:none!important}
  .${uid}-wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;
    background:radial-gradient(900px 500px at 50% 0%,#1d0b45 0%,#03040f 70%);touch-action:none;user-select:none;-webkit-user-select:none;
    -webkit-touch-callout:none;font-family:${FONT}}
  .${uid}-stage{position:relative;overflow:hidden;background:#04061a;box-shadow:0 0 50px rgba(55,229,255,.22),0 0 0 1px rgba(255,255,255,.08)}
  .${uid}-cv{position:absolute;left:0;top:0;width:100%;height:100%;display:block;touch-action:none}
  .${uid}-ui{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;pointer-events:none;color:#eaf6ff}
  .${uid}-ui button,.${uid}-ui .${uid}-card{pointer-events:auto}
  .${uid}-card{position:absolute;left:28px;right:28px;top:96px;padding:22px 20px 20px;border-radius:24px;text-align:center;
    background:linear-gradient(160deg,rgba(18,14,60,.93),rgba(8,10,34,.95));border:2px solid rgba(55,229,255,.65);
    box-shadow:0 0 34px rgba(55,229,255,.35),inset 0 0 34px rgba(255,61,154,.14);max-height:700px;overflow:hidden}
  .${uid}-card h2{margin:0 0 4px;font-size:30px;font-weight:900;line-height:1.15;text-shadow:0 0 18px #ff3d9a}
  .${uid}-card .sub{font-size:14px;color:#a9c4ff;margin-bottom:12px}
  .${uid}-tips{list-style:none;margin:10px 0 14px;padding:0;text-align:left;font-size:14.5px;line-height:1.35}
  .${uid}-tips li{display:flex;gap:10px;align-items:flex-start;padding:7px 10px;margin-bottom:6px;border-radius:12px;background:rgba(255,255,255,.06)}
  .${uid}-tips li b{color:#ffd34d}
  .${uid}-tips .ic{font-size:20px;line-height:1.1;min-width:26px;text-align:center}
  .${uid}-btn{display:block;width:100%;margin-top:8px;padding:14px 10px;border:0;border-radius:16px;font-size:20px;font-weight:900;color:#fff;cursor:pointer;
    background:linear-gradient(90deg,#ff3d9a,#7a5cff 55%,#2de2ff);box-shadow:0 6px 22px rgba(122,92,255,.55);font-family:inherit}
  .${uid}-btn:active{transform:scale(.97)}
  .${uid}-btn.ghost{background:rgba(255,255,255,.1);box-shadow:none;border:1px solid rgba(255,255,255,.28);font-size:16px;padding:11px}
  .${uid}-best{font-size:14px;color:#ffd34d;font-weight:800;margin-bottom:2px}
  .${uid}-pause{position:absolute;right:14px;top:12px;width:46px;height:46px;border-radius:50%;border:2px solid rgba(55,229,255,.8);
    background:rgba(8,12,40,.72);color:#fff;font-size:19px;cursor:pointer;box-shadow:0 0 14px rgba(55,229,255,.4)}
  .${uid}-jump{position:absolute;right:18px;bottom:26px;width:94px;height:94px;border-radius:50%;border:3px solid rgba(255,255,255,.7);
    background:radial-gradient(circle at 35% 30%,#ff7ac3,#b0267a 70%);color:#fff;font-weight:900;font-size:17px;letter-spacing:1px;cursor:pointer;
    box-shadow:0 0 24px rgba(255,61,154,.65);opacity:.88;font-family:inherit;touch-action:none}
  .${uid}-jump:active{transform:scale(.93);opacity:1}
  .${uid}-jump small{display:block;font-size:22px;line-height:1}
  .${uid}-grade{font-size:92px;font-weight:900;line-height:1;margin:2px 0 0;text-shadow:0 0 28px currentColor}
  .${uid}-rows{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:12px 0 4px;text-align:left}
  .${uid}-rows div{background:rgba(255,255,255,.07);border-radius:12px;padding:8px 11px;font-size:13px;color:#a9c4ff}
  .${uid}-rows div b{display:block;font-size:20px;color:#fff}
  .${uid}-new{display:inline-block;margin:6px 0;padding:3px 12px;border-radius:999px;background:linear-gradient(90deg,#ffd34d,#ff7a2d);color:#2a1200;font-weight:900;font-size:13px}
  `;
  document.head.appendChild(styleEl);

  const prevPos = root.style.position;
  if (getComputedStyle(root).position === 'static') root.style.position = 'relative';

  const wrap = document.createElement('div');
  wrap.className = uid + '-wrap';
  wrap.innerHTML = `
    <div class="${uid}-stage">
      <canvas class="${uid}-cv"></canvas>
      <div class="${uid}-ui">
        <button class="${uid}-pause" data-act="pause" aria-label="일시정지" hidden>⏸</button>
        <button class="${uid}-jump" data-act="jump" aria-label="점프" hidden><small>⤴</small>JUMP</button>
        <section class="${uid}-card" data-card="start">
          <div class="${uid}-best">🏆 BEST <span data-best>0</span></div>
          <h2>🏂 네온 스노우보드<br>슬라럼</h2>
          <div class="sub">깃발 사이를 질주하라 · 눈사태와 예티를 돌파하라!</div>
          <ul class="${uid}-tips">
            <li><span class="ic">👆</span><span><b>드래그 / ← → (A D)</b> 로 좌우 조향. 깃발 게이트 사이를 통과하면 콤보!</span></li>
            <li><span class="ic">🪨</span><span>바위는 <b>탭 / Space / JUMP</b> 로 점프. 나무는 피해야 해요. 🧊 얼음은 미끄러워요.</span></li>
            <li><span class="ic">⚡</span><span>⚡부스트 · 🛡쉴드 · ❤하트 · ⭐별 아이템을 모으세요.</span></li>
            <li><span class="ic">🔥</span><span>콤보 10마다 <b>FEVER TIME</b> — 점수 ×2~×3, 게이트 확대!</span></li>
            <li><span class="ic">🌨</span><span>스테이지 끝엔 <b>눈사태 웨이브</b>, <b>🦣 예티 보스</b>! 보스는 💥파워 게이트로 공격!</span></li>
          </ul>
          <button class="${uid}-btn" data-act="start">▶ 출발하기</button>
        </section>
        <section class="${uid}-card" data-card="pause" style="top:230px" hidden>
          <h2>⏸ 일시정지</h2>
          <div class="sub">타이머·물리·입력이 모두 멈췄어요</div>
          <button class="${uid}-btn" data-act="resume">▶ 계속하기</button>
          <button class="${uid}-btn ghost" data-act="restart">↻ 처음부터</button>
          <button class="${uid}-btn ghost" data-act="exit" data-exit hidden>⌂ 나가기</button>
        </section>
        <section class="${uid}-card" data-card="result" style="top:70px" hidden>
          <div data-result></div>
          <button class="${uid}-btn" data-act="retry">↻ 다시 도전</button>
          <button class="${uid}-btn ghost" data-act="exit" data-exit hidden>⌂ 나가기</button>
        </section>
      </div>
    </div>`;
  root.appendChild(wrap);

  const stage = wrap.querySelector('.' + uid + '-stage');
  const cv = wrap.querySelector('canvas');
  const ui = wrap.querySelector('.' + uid + '-ui');
  const ctx = cv.getContext('2d');
  const startCard = ui.querySelector('[data-card="start"]');
  const pauseCard = ui.querySelector('[data-card="pause"]');
  const resultCard = ui.querySelector('[data-card="result"]');
  const resultBody = ui.querySelector('[data-result]');
  const pauseBtn = ui.querySelector('[data-act="pause"]');
  const jumpBtn = ui.querySelector('[data-act="jump"]');
  const hasExit = typeof api.exit === 'function' || typeof api.close === 'function';
  ui.querySelectorAll('[data-exit]').forEach((b) => { b.hidden = !hasExit; });

  /* ---------- persistent-ish state ---------- */
  let bestScore = 0;
  try { bestScore = Number((typeof api.getBest === 'function' ? api.getBest() : api.best) || 0) || 0; } catch (e) {}
  const bestEl = ui.querySelector('[data-best]');
  bestEl.textContent = bestScore;

  /* ---------- game state ---------- */
  let state = 'ready';            // ready | play | dying | over
  let paused = false;
  let gt = 0;                     // game time (only advances when not paused)
  let phase = 'run', pendingEvent = '', phaseT = 0;
  let stage_ = 1, stageStart = 0, dist = 0, scroll = 0, spd = 300;
  let score = 0, scoreShown = 0, combo = 0, comboMax = 0, mult = 1, nextFever = 10, feverT = 0, fevers = 0;
  let gates = 0, perfects = 0, stars = 0, lives = 3, shield = false, boostT = 0, invul = 0, slip = 0;
  let px = W / 2, pvx = 0, tx = W / 2, lean = 0, jumpH = 0, jvz = 0, jumpCd = 0;
  let shakeAmp = 0, flash = 0, popT = 0, gateScale = 1, airClearT = 0;
  let coinsGiven = 0, playCounted = false, spawnAcc = 0, patternCount = 0, lastGx = W / 2;
  let waveRowsLeft = 0, waveAcc = 0, waveClean = true, waveLane = 2, waveLvl = 1;
  let boss = null, dyingT = 0, bossKills = 0, wavesCleared = 0, hits = 0;
  let banner = null, hintTxt = '', hintT = 0, resultData = null;
  const tut = { rock: false, ice: false, item: false, boss: false, wave: false };
  const keys = { l: 0, r: 0 };
  const ptr = { id: null, sx: 0, p0: 0, t0: 0, moved: 0 };
  let ents = [], parts = [], rings = [], texts = [], trail = [], timers = [];
  const flakes = [];
  for (let i = 0; i < 90; i++) flakes.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6 });

  /* ---------- helpers ---------- */
  function later(sec, fn) { timers.push({ t: sec, fn: fn }); }
  function runTimers(dt) {
    for (let i = timers.length - 1; i >= 0; i--) {
      const T = timers[i]; T.t -= dt;
      if (T.t <= 0) { timers.splice(i, 1); try { T.fn(); } catch (e) {} }
    }
  }
  const feverFactor = () => (feverT > 0 ? (combo >= 30 ? 3 : 2) : 1);
  const totalMult = () => mult * feverFactor();
  function updateMult() { mult = Math.min(5, 1 + Math.floor(combo / 5)); }
  function giveCoins(n) {
    const g = Math.min(n, 40 - coinsGiven);
    if (g > 0) { coinsGiven += g; try { if (typeof api.addCoins === 'function') api.addCoins(g); } catch (e) {} }
  }
  function markInput() {
    if (!playCounted) { playCounted = true; try { if (typeof api.addPlay === 'function') api.addPlay(); } catch (e) {} }
  }
  function shake(a) { shakeAmp = Math.max(shakeAmp, a); }
  function showBanner(text, sub, col, dur) { banner = { text: text, sub: sub || '', col: col || '#fff', t: dur || 2, max: dur || 2 }; }
  function hint(text, dur) { hintTxt = text; hintT = dur || 4; }
  function addText(x, y, txt, col, size) { texts.push({ x: x, y: y, txt: txt, col: col || '#fff', size: size || 24, life: 1, max: 1 }); if (texts.length > 40) texts.shift(); }
  function addRing(x, y, col, vr, w) { rings.push({ x: x, y: y, r: 8, vr: vr || 340, col: col || '#fff', w: w || 5, life: 0.5, max: 0.5 }); }
  function burst(x, y, n, o) {
    o = o || {};
    for (let i = 0; i < n; i++) {
      if (parts.length > 650) parts.shift();
      const a = rand(0, TAU), s = rand(30, o.sp || 280);
      const life = rand(0.35, o.life || 0.9);
      parts.push({
        x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.up || 0), g: o.g === undefined ? 320 : o.g,
        life: life, max: life, size: rand(2, o.size || 5),
        col: o.cols ? o.cols[irand(0, o.cols.length - 1)] : 'hsl(' + irand(o.h0 === undefined ? 170 : o.h0, o.h1 === undefined ? 330 : o.h1) + ',100%,65%)'
      });
    }
  }
  const SNOW = ['#ffffff', '#cfeaff', '#9fd8ff'];
  const FIRE = ['#ffd34d', '#ff9d2d', '#ff5a3d', '#fff2a8'];
  const NEON = ['#37e5ff', '#ff3d9a', '#7a5cff', '#ffffff', '#52ffa8'];

  /* ---------- canvas sizing ---------- */
  function resize() {
    const rw = root.clientWidth || window.innerWidth, rh = root.clientHeight || window.innerHeight;
    const s = Math.max(0.2, Math.min(rw / W, rh / H));
    const sw = Math.floor(W * s), sh = Math.floor(H * s);
    stage.style.width = sw + 'px'; stage.style.height = sh + 'px';
    ui.style.transform = 'scale(' + (sw / W) + ',' + (sh / H) + ')';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(2, Math.round(sw * dpr)); cv.height = Math.max(2, Math.round(sh * dpr));
  }
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(resize); ro.observe(root); }
  on(window, 'resize', resize);
  on(window, 'orientationchange', resize);
  resize();

  /* ==========================================================================
     RUN CONTROL
     ========================================================================== */
  function resetRun() {
    phase = 'run'; pendingEvent = ''; phaseT = 0;
    stage_ = 1; stageStart = 0; dist = 0; spd = 330;
    score = 0; scoreShown = 0; combo = 0; comboMax = 0; mult = 1; nextFever = 10; feverT = 0; fevers = 0;
    gates = 0; perfects = 0; stars = 0; lives = 3; shield = false; boostT = 0; invul = 0; slip = 0;
    px = W / 2; pvx = 0; tx = W / 2; lean = 0; jumpH = 0; jvz = 0; jumpCd = 0;
    shakeAmp = 0; flash = 0; popT = 0; gateScale = 1; airClearT = 0;
    coinsGiven = 0; playCounted = false; spawnAcc = 0; patternCount = 0; lastGx = W / 2;
    waveRowsLeft = 0; waveAcc = 0; waveClean = true; waveLane = 2; waveLvl = 1;
    boss = null; dyingT = 0; bossKills = 0; wavesCleared = 0; hits = 0;
    banner = null; hintTxt = ''; hintT = 0; resultData = null;
    tut.rock = tut.ice = tut.item = tut.boss = tut.wave = false;
    keys.l = 0; keys.r = 0; ptr.id = null;
    ents = []; parts = []; rings = []; texts = []; trail = []; timers = [];
  }
  function prefill() {
    const sp = spacing();
    for (let dd = 1300; dd < D0; dd += sp) { spawnPattern(dd); patternCount++; }
    spawnAcc = 0;
  }
  function startRun() {
    resetRun();
    state = 'play'; paused = false;
    startCard.hidden = true; pauseCard.hidden = true; resultCard.hidden = true;
    pauseBtn.hidden = false; jumpBtn.hidden = false;
    prefill();
    showBanner('STAGE 1', '깃발 사이로 질주!', '#37e5ff', 1.8);
    hint('👆 드래그로 깃발 사이를 통과하세요!', 5);
    sfx('tap');
  }
  function setPause(p) {
    p = !!p;
    if (p === paused) return;
    if (p && state !== 'play') return;
    paused = p;
    pauseCard.hidden = !p;
    ptr.id = null; keys.l = 0; keys.r = 0;
    if (!p) last = performance.now();
  }
  if (typeof api.setPauseHandler === 'function') {
    try {
      api.setPauseHandler(function (p) { setPause(typeof p === 'boolean' ? p : !paused); });
      cleanups.push(() => { try { api.setPauseHandler(null); } catch (e) {} });
    } catch (e) {}
  }

  /* ==========================================================================
     SPAWNING
     ========================================================================== */
  function gateWidth() { return Math.max(118, 205 - 11 * (stage_ - 1)); }
  function spacing() { return Math.max(300, 470 - 20 * stage_); }
  function mkStar(wx, d) { ents.push({ k: 'item', t: 'star', wx: clamp(wx, 36, W - 36), d: d, age: 0 }); }
  function mkRock(wx, d) { ents.push({ k: 'rock', wx: wx, d: d, r: 20, seed: Math.random() * 100, age: 0 }); }
  function mkTree(wx, d) { ents.push({ k: 'tree', wx: wx, d: d, r: 20, age: 0 }); }
  function mkGate(bd, w, power) {
    const half = w / 2, maxShift = Math.min(170, 90 + 14 * stage_);
    let gx = lastGx + rand(-maxShift, maxShift);
    gx = clamp(gx, half + 35, W - half - 35);
    const prev = lastGx; lastGx = gx;
    ents.push({ k: 'gate', wx: gx, d: bd, w: w, st: 0, power: !!power, age: 0 });
    return { gx: gx, prev: prev };
  }
  function spawnPattern(bd) {
    const n = patternCount, sp = spacing();
    let kind;
    if (n < 2) kind = 'gate';
    else if (n % 6 === 5) kind = 'item';
    else if (n < 10) {
      /* 출발 직후 7패턴은 게이트·별로 손을 풀어 주는 구간 */
      kind = pickW([['gate', 70], ['arc', 30]]);
    } else if (n === 11) {
      /* v4.2 밸런스: 첫 장애물은 중앙 레인 바위로 확정 등장 */
      kind = 'centerRock';
    } else {
      /* 1스테이지부터 중앙 레인(x=240)에도 바위·나무가 놓인다.
         조작 없이 두면 15~25초 안에 부딪히는 밀도. */
      const o = [['gate', 48], ['arc', 8], ['centerRock', 13], ['treeRow', 9]];
      if (stage_ >= 2) o.push(['rockwall', 11], ['ice', 9]);
      else o.push(['rockwall', 4]);
      if (stage_ >= 3) o.push(['gateHaz', 22]);
      kind = pickW(o);
    }
    const gw = gateWidth();
    if (kind === 'gate') {
      const g = mkGate(bd, gw);
      if (Math.random() < 0.45) for (let i = 1; i <= 3; i++) mkStar(lerp(g.gx, g.prev, i * 0.22), bd - sp * i * 0.22);
    } else if (kind === 'gateHaz') {
      const g = mkGate(bd, gw);
      mkRock(lerp(g.gx, g.prev, 0.5) + rand(-25, 25), bd - sp * 0.5);
      if (stage_ >= 5) mkRock(lerp(g.gx, g.prev, 0.8) + rand(-30, 30), bd - sp * 0.8);
      const lx = g.gx - gw / 2 - 42, rx = g.gx + gw / 2 + 42;
      if (lx > 50 && (Math.random() < 0.5 || rx > W - 50)) mkTree(lx, bd);
      else if (rx < W - 50) mkTree(rx, bd);
    } else if (kind === 'centerRock') {
      /* 중앙 레인 바위 — 조향하지 않으면 그대로 충돌 */
      mkRock(240 + rand(-26, 26), bd);
      if (stage_ >= 3) mkRock(240 + rand(-34, 34), bd - sp * 0.5);
      if (Math.random() < 0.45) {
        mkTree(240 + (Math.random() < 0.5 ? -1 : 1) * rand(64, 108), bd);
      }
      mkStar(240, bd - 150);
      if (!tut.rock) { tut.rock = true; later(1.2, () => hint('🪨 바위가 중앙에도 있어요! 좌우로 피하세요', 4)); }
      mkGate(bd + sp * 0.85, gw);
    } else if (kind === 'arc') {
      const cx = rand(130, 350), dir = Math.random() < 0.5 ? -1 : 1, amp = rand(50, 110);
      for (let i = 0; i < 6; i++) mkStar(cx + Math.sin(i / 5 * Math.PI) * amp * dir, bd + i * 60);
    } else if (kind === 'rockwall') {
      for (let x = 40; x <= 440; x += 60) mkRock(x, bd);
      mkStar(240, bd - 100); mkStar(240, bd); mkStar(240, bd + 100);
      if (!tut.rock) { tut.rock = true; later(1.2, () => hint('🪨 바위 벽! 탭 / SPACE / JUMP 로 점프!', 4)); }
      mkGate(bd + sp * 0.9, gw);
    } else if (kind === 'treeRow') {
      const gap = irand(1, 5);
      for (let i = 0; i < 7; i++) {
        if (i === gap || (stage_ < 4 && i === gap + 1)) continue;
        mkTree(45 + i * 65, bd);
      }
      mkStar(45 + gap * 65 + (stage_ < 4 ? 32 : 0), bd);
      lastGx = 45 + gap * 65;
      mkGate(bd + sp * 0.9, gw);
    } else if (kind === 'ice') {
      for (let i = 0; i < 3; i++) ents.push({ k: 'ice', wx: rand(90, 390), d: bd + i * 150, r: 52, age: 0 });
      mkGate(bd, gw);
      if (!tut.ice) { tut.ice = true; later(1.2, () => hint('🧊 얼음 위에선 미끄러져요! 점프로 넘기기', 3.5)); }
    } else if (kind === 'item') {
      const g = mkGate(bd, gw);
      const o = [['boost', 35], ['shield', 35]];
      if (lives < 3) o.push(['heart', 40]);
      const t = pickW(o);
      ents.push({ k: 'item', t: t, wx: lerp(g.gx, g.prev, 0.5), d: bd - sp * 0.5, age: 0 });
      if (!tut.item) { tut.item = true; later(1.5, () => hint('⚡ 부스트: 모든 장애물 박살! 🛡 쉴드: 1회 방어', 4)); }
    }
  }
  function spawnWaveRow(bd) {
    const gapW = stage_ >= 6 ? 2 : 1;
    const g = clamp(waveLane + irand(-1, 1), 0, LANES.length - gapW);
    waveLane = g;
    for (let i = 0; i < LANES.length; i++) {
      if (i >= g && i < g + gapW) continue;
      ents.push({ k: 'ball', wx: LANES[i], tgt: LANES[i], d: bd, r: 32, extra: 0, age: 0, rot: rand(0, TAU) });
    }
    mkStar((LANES[g] + LANES[g + gapW - 1]) / 2, bd);
  }
  function throwBall() {
    const tgt = clamp(px + rand(-70, 70), 40, W - 40);
    const ex = 170 + boss.lvl * 25;
    ents.push({ k: 'ball', wx: boss.x, src: boss.x, tgt: tgt, d: 2300, r: 30, extra: ex, age: 0, rot: rand(0, TAU) });
    if (Math.random() < 0.25 + 0.1 * boss.lvl) {
      const t2 = clamp(tgt + (Math.random() < 0.5 ? -1 : 1) * rand(95, 140), 40, W - 40);
      ents.push({ k: 'ball', wx: boss.x, src: boss.x, tgt: t2, d: 2300, r: 30, extra: ex, age: 0, rot: rand(0, TAU) });
    }
    boss.armT = 0.42;
  }

  /* ==========================================================================
     PHASE FLOW
     ========================================================================== */
  function stageLen() { return 190; }
  function stageUp() {
    stage_++; stageStart = dist; phase = 'run'; spawnAcc = 0;
    showBanner('STAGE ' + stage_, '속도 UP · 난이도 UP', '#37e5ff', 2);
    sfx('combo');
    // refill course if event cleared the field
    let far = 0; for (const e of ents) if (e.k === 'gate' && e.d > far) far = e.d;
    const sp = spacing();
    for (let dd = Math.max(1100, far + sp); dd < D0; dd += sp) { spawnPattern(dd); patternCount++; }
  }
  function nextEvent() {
    if (stage_ % 4 === 2) { pendingEvent = 'wave'; showBanner('⚠ 눈사태 경보!', '눈덩이 사이 빈 틈으로!', '#ff5a7a', 2.4); }
    else if (stage_ % 4 === 0) { pendingEvent = 'boss'; showBanner('🦣 예티 출현!', '💥 파워 게이트로 공격하라', '#ff9d2d', 2.4); }
    else { stageUp(); return; }
    phase = 'pre'; phaseT = 2.6; sfx('combo');
  }
  function beginEvent() {
    if (pendingEvent === 'wave') {
      phase = 'wave'; waveLvl = Math.floor(stage_ / 4) + 1;
      waveRowsLeft = 6 + 2 * waveLvl; waveAcc = 400; waveClean = true; waveLane = 2;
      if (!tut.wave) { tut.wave = true; hint('눈덩이 사이 ⭐가 있는 빈 틈으로!', 3.5); }
    } else {
      phase = 'boss'; const lvl = Math.floor(stage_ / 4);
      boss = { lvl: lvl, hp: 4 + lvl * 2, max: 4 + lvl * 2, t: 0, throwT: 1.4, gateT: 1.0, armT: 0, flash: 0, x: W / 2, timer: 32, alive: true };
      if (!tut.boss) { tut.boss = true; hint('💥 파워 게이트를 통과해 예티를 공격!', 4); }
    }
  }
  function clearBalls() {
    for (const e of ents) if (e.k === 'ball') { e.dead = true; const p = proj(e.wx, e.d); burst(p.x, p.y - 20, 6, { cols: SNOW, sp: 200 }); }
  }
  function endWave() {
    wavesCleared++;
    if (waveClean) {
      const b = 500 * waveLvl;
      score += b; giveCoins(3);
      showBanner('눈사태 돌파! +' + b, 'NO DAMAGE BONUS', '#52ffa8', 2.2);
      sfx('score');
    } else { showBanner('눈사태 돌파', '', '#9fd8ff', 1.5); }
    stageUp();
  }
  function bossHit() {
    if (!boss || !boss.alive) return;
    boss.hp--; boss.flash = 0.35;
    const bp = bossPos();
    burst(bp.x, bp.y - 60, 24, { cols: ['#ffffff', '#ffd34d', '#37e5ff'], sp: 340 });
    addRing(bp.x, bp.y - 60, '#ffd34d', 420, 6);
    shake(9); sfx('hit');
    addText(bp.x, bp.y - 130, 'HIT! ' + boss.hp + '/' + boss.max, '#ffd34d', 26);
    if (boss.hp <= 0) bossDefeat();
  }
  function bossDefeat() {
    boss.alive = false; bossKills++;
    const bp = bossPos(), bonus = 1500 * boss.lvl;
    score += bonus; giveCoins(5);
    for (let i = 0; i < 4; i++) later(i * 0.12, () => { burst(bp.x + rand(-40, 40), bp.y - 60 + rand(-40, 40), 30, { cols: FIRE.concat(SNOW), sp: 420 }); addRing(bp.x, bp.y - 60, FIRE[i % 4], 520, 7); });
    shake(22); sfx('fever');
    showBanner('예티 격파!! +' + bonus, 'BOSS DEFEATED', '#ffd34d', 2.6);
    clearBalls();
    if (feverT <= 0) startFever();
    boss = null;
    stageUp();
  }
  function bossEscape() {
    showBanner('예티가 도망쳤다…', '', '#9fd8ff', 1.8);
    clearBalls(); boss = null; stageUp();
  }
  function bossPos() { return { x: 240 + ((boss ? boss.x : 240) - 240) * 0.3, y: 235 }; }

  function flow(dt, v) {
    const mv = v * dt;
    score += (mv / 50) * 2;
    if (phase === 'run') {
      spawnAcc += mv;
      const sp = spacing();
      while (spawnAcc >= sp) { spawnAcc -= sp; spawnPattern(D0 - spawnAcc); patternCount++; }
      if (dist - stageStart >= stageLen()) nextEvent();
    } else if (phase === 'pre') {
      phaseT -= dt; if (phaseT <= 0) beginEvent();
    } else if (phase === 'wave') {
      waveAcc += mv;
      if (waveRowsLeft > 0 && waveAcc >= 600) { waveAcc -= 600; spawnWaveRow(D0 - waveAcc); waveRowsLeft--; }
      if (waveRowsLeft <= 0 && !ents.some((e) => e.k === 'ball' && !e.dead)) endWave();
    } else if (phase === 'boss' && boss) {
      boss.t += dt; boss.timer -= dt; boss.throwT -= dt; boss.gateT -= dt;
      boss.armT = Math.max(0, boss.armT - dt); boss.flash = Math.max(0, boss.flash - dt);
      boss.x = 240 + Math.sin(boss.t * 0.9) * 170;
      if (boss.t > 1.2) {
        if (boss.throwT <= 0) { boss.throwT = Math.max(0.8, 1.6 - 0.12 * boss.lvl - Math.random() * 0.2); throwBall(); }
        if (boss.gateT <= 0 && boss.alive) {
          boss.gateT = 2.5;
          mkGate(D0, 230, true);
        }
      }
      if (boss.timer <= 0 && boss.alive) bossEscape();
    }
  }

  /* ==========================================================================
     PLAYER ACTIONS / EVENTS
     ========================================================================== */
  function doJump() {
    if (state !== 'play' || paused) return;
    markInput();
    if (jumpH > 0.5 || jumpCd > 0) return;
    jvz = 650; jumpH = 0.01; jumpCd = 0.12;
    sfx('tap');
    burst(px, PY + 4, 8, { cols: SNOW, sp: 150, g: 200 });
  }
  function land() {
    sfx('tap');
    burst(px, PY + 4, 10, { cols: SNOW, sp: 190, g: 260 });
    addRing(px, PY + 2, 'rgba(180,230,255,.8)', 220, 3);
    if (feverT > 0) shake(3);
  }
  function startFever() {
    feverT = 8; fevers++;
    sfx('fever'); shake(12); flash = 0.25;
    showBanner('🔥 FEVER TIME', '배수 ×' + (combo >= 30 ? 3 : 2) + ' · 게이트 확대 · 자석', '#ffb347', 2.2);
    addRing(px, PY - 30, '#ffb347', 700, 8); addRing(px, PY - 30, '#ff3d9a', 520, 5);
    burst(px, PY - 30, 40, { cols: FIRE.concat(NEON), sp: 420 });
  }
  function endFever() {
    feverT = 0;
    addText(px, PY - 120, 'FEVER END', '#ffb347', 22);
  }
  function checkFever() {
    if (feverT <= 0 && combo >= nextFever) { nextFever = combo + 10; startFever(); }
  }
  function resolveGate(e) {
    const w = e.w * gateScale, off = Math.abs(px - e.wx);
    if (off < w / 2 - 8) { e.st = 1; gatePass(e, off, w); }
    else { e.st = 2; gateMiss(e); }
  }
  function gatePass(e, off, w) {
    const perfect = off < w * 0.14;
    const oldMult = mult;
    combo += perfect ? 2 : 1;
    if (combo > comboMax) comboMax = combo;
    updateMult(); popT = 0.3;
    const total = totalMult();
    const gain = Math.round((perfect ? 160 : 100) * total);
    score += gain; gates++; if (perfect) perfects++;
    burst(px, PY - 30, perfect ? 28 : 14, { cols: perfect ? ['#fff36b', '#ffffff', '#ffb347'] : NEON, sp: 300 });
    addRing(px, PY - 20, perfect ? '#fff36b' : '#37e5ff', perfect ? 380 : 300, perfect ? 6 : 4);
    addText(px, PY - 90, (perfect ? 'PERFECT +' : '+') + gain, perfect ? '#fff36b' : '#ffffff', perfect ? 28 : 22);
    sfx('score'); shake(perfect ? 5 : 3);
    if (mult > oldMult) { sfx('combo'); addText(px, PY - 135, '×' + mult + ' COMBO UP!', '#ff7ac3', 26); addRing(px, PY - 20, '#ff3d9a', 480, 5); }
    if (gates % 5 === 0) giveCoins(1);
    if (feverT > 0) feverT = Math.min(12, feverT + 0.35);
    if (e.power) bossHit();
    checkFever();
  }
  function gateMiss(e) {
    if (e.power) { addText(px, PY - 90, '놓침', '#aab4d8', 20); return; }
    if (combo >= 3) addText(px, PY - 90, 'MISS · 콤보 리셋', '#ff6b8a', 22);
    else addText(px, PY - 90, 'MISS', '#ff6b8a', 22);
    combo = 0; updateMult(); nextFever = 10; shake(2);
    if (feverT > 0) endFever();
  }
  function hurt(e, wx) {
    if (state !== 'play' || invul > 0 || boostT > 0) return;
    if (shield) {
      shield = false; invul = 1; sfx('hit'); shake(8);
      addRing(px, PY - 28, '#4dd8ff', 500, 7); burst(px, PY - 28, 22, { cols: ['#4dd8ff', '#ffffff'], sp: 320 });
      addText(px, PY - 100, '🛡 BLOCK!', '#4dd8ff', 26);
      return;
    }
    lives--; hits++; waveClean = false;
    if (feverT > 0) endFever();
    combo = 0; updateMult(); nextFever = 10;
    invul = 2.5; flash = 1; shake(20); sfx('hit');
    pvx = (px >= wx ? 1 : -1) * 340;
    burst(px, PY - 24, 30, { cols: ['#ff5a7a', '#ffffff', '#ffd34d'], sp: 380 });
    addRing(px, PY - 24, '#ff3d5a', 520, 7);
    addText(px, PY - 100, 'CRASH!', '#ff5a7a', 30);
    try { if (navigator.vibrate) navigator.vibrate(60); } catch (er) {}
    if (lives <= 0) die();
  }
  function smash(e) {
    e.dead = true;
    const p = proj(e.wx, e.d);
    burst(p.x, p.y - 20, 18, { cols: e.k === 'ball' ? SNOW : FIRE.concat(SNOW), sp: 360 });
    addRing(p.x, p.y - 20, '#ffb347', 360, 5);
    const g = Math.round(25 * totalMult()); score += g;
    addText(p.x, p.y - 60, '+' + g, '#ffb347', 20);
    sfx('hit'); shake(5);
  }
  function airClear(e) {
    if (airClearT > 0) return;
    airClearT = 0.4;
    const g = Math.round(40 * totalMult()); score += g;
    addText(px, PY - 120, 'AIR CLEAR +' + g, '#7ad7ff', 22);
    burst(px, PY - 10, 12, { cols: NEON, sp: 260 });
    sfx('score');
  }
  function collect(e) {
    e.dead = true;
    const p = proj(e.wx, e.d);
    const x = p.x, y = p.y - 36 * p.s;
    if (e.t === 'star') {
      stars++;
      const g = Math.round(30 * totalMult()); score += g;
      burst(x, y, 10, { cols: ['#ffe14d', '#ffffff', '#fff6a8'], sp: 240 });
      addText(x, y - 30, '+' + g, '#ffe14d', 20);
      sfx('score');
      if (stars % 3 === 0) giveCoins(1);
    } else if (e.t === 'boost') {
      boostT = 4.5; invul = Math.max(invul, 0.5);
      showBanner('⚡ BOOST!', '4.5초간 무적 · 장애물 박살', '#ff9d2d', 1.4);
      addRing(x, y, '#ff9d2d', 520, 7); burst(x, y, 26, { cols: FIRE, sp: 380 });
      shake(8); sfx('combo');
    } else if (e.t === 'shield') {
      shield = true;
      addRing(x, y, '#4dd8ff', 420, 6); burst(x, y, 18, { cols: ['#4dd8ff', '#ffffff'], sp: 300 });
      addText(x, y - 36, '🛡 SHIELD', '#4dd8ff', 24); sfx('score');
    } else if (e.t === 'heart') {
      if (lives < 3) lives++;
      addRing(x, y, '#ff4d79', 420, 6); burst(x, y, 18, { cols: ['#ff4d79', '#ffffff', '#ff9ab5'], sp: 300 });
      addText(x, y - 36, '❤ +1', '#ff4d79', 26); sfx('score');
    }
  }
  function die() {
    state = 'dying'; dyingT = 1.25;
    sfx('over'); shake(24);
    burst(px, PY - 24, 50, { cols: ['#ff5a7a', '#ffffff', '#ffd34d', '#37e5ff'], sp: 480 });
    addRing(px, PY - 24, '#ff3d5a', 700, 9);
    ptr.id = null; pauseBtn.hidden = true; jumpBtn.hidden = true;
  }
  function finish() {
    state = 'over';
    score = Math.round(score);
    const grade = score >= 25000 ? 'S' : score >= 12000 ? 'A' : score >= 5000 ? 'B' : 'C';
    const gcol = { S: '#ffd34d', A: '#52ffa8', B: '#37e5ff', C: '#aab4d8' }[grade];
    const bonus = { S: 8, A: 5, B: 3, C: 1 }[grade];
    giveCoins(bonus);
    const isNew = score > bestScore;
    if (isNew) bestScore = score;
    try { if (typeof api.setBest === 'function') api.setBest(score); } catch (e) {}
    bestEl.textContent = bestScore;
    resultBody.innerHTML =
      '<div style="font-size:15px;color:#a9c4ff;font-weight:800">🏁 RUN RESULT</div>' +
      '<div class="' + uid + '-grade" style="color:' + gcol + '">' + grade + '</div>' +
      '<div style="font-size:40px;font-weight:900;margin-top:4px">' + score.toLocaleString() + '</div>' +
      (isNew ? '<div class="' + uid + '-new">🎉 NEW BEST!</div>' : '<div style="font-size:13px;color:#ffd34d;margin:6px 0">🏆 BEST ' + bestScore.toLocaleString() + '</div>') +
      '<div class="' + uid + '-rows">' +
      '<div>거리<b>' + Math.floor(dist / 50) + ' m</b></div>' +
      '<div>스테이지<b>' + stage_ + '</b></div>' +
      '<div>게이트 / PERFECT<b>' + gates + ' / ' + perfects + '</b></div>' +
      '<div>최대 콤보<b>' + comboMax + '</b></div>' +
      '<div>🔥 FEVER<b>' + fevers + '회</b></div>' +
      '<div>🦣 보스 / 🌨 눈사태<b>' + bossKills + ' / ' + wavesCleared + '</b></div>' +
      '<div style="grid-column:1/3;text-align:center">🪙 획득 코인 <b style="display:inline;color:#ffd34d">+' + coinsGiven + '</b> <span style="font-size:11px">(최대 40)</span></div>' +
      '</div>';
    resultCard.hidden = false;
    ents = ents.filter((e) => e.k !== 'ball');
  }

  /* ==========================================================================
     UPDATE
     ========================================================================== */
  function currentSpeed() {
    if (state === 'dying') return 0;
    if (state !== 'play') return 300;
    let b = Math.min(480 + 36 * (stage_ - 1), 740);
    if (phase === 'wave') b *= 0.93;
    if (phase === 'boss') b *= 0.9;
    if (feverT > 0) b *= 1.12;
    if (boostT > 0) b *= 1.55;
    return b;
  }
  function updatePlayer(dt) {
    let des = 0;
    if (state === 'play') {
      if (ptr.id !== null) des = clamp((tx - px) * 10, -MAXV, MAXV);
      else des = (keys.r - keys.l) * MAXV * 0.92;
    } else if (state === 'ready' || state === 'over') {
      des = clamp((W / 2 + Math.sin(gt * 1.1) * 120 - px) * 5, -300, 300);
    }
    const rate = slip > 0 ? 2.4 : 13;
    pvx += (des - pvx) * (1 - Math.exp(-rate * dt));
    px += pvx * dt;
    if (px < 28) { px = 28; if (pvx < 0) pvx = 0; }
    if (px > W - 28) { px = W - 28; if (pvx > 0) pvx = 0; }
    lean = lerp(lean, clamp(pvx / MAXV, -1, 1), 1 - Math.exp(-10 * dt));
    if (jumpH > 0 || jvz > 0) {
      jvz -= 2000 * dt; jumpH += jvz * dt;
      if (jumpH <= 0) { jumpH = 0; jvz = 0; if (state === 'play') land(); }
    }
    // trail
    if (state !== 'dying' || dyingT > 0.9) {
      trail.push({ wx: px, d: 0, air: jumpH, age: 0 });
      if (trail.length > 70) trail.shift();
    }
  }
  function checkSolid(e, pd) {
    if (e.dead || e.cleared) return;
    const tol = e.k === 'ball' ? 30 : 24;
    if (pd > -tol && e.d < tol && Math.abs(px - e.wx) < e.r + 10) {
      if (boostT > 0) { smash(e); return; }
      if (e.k === 'rock' && jumpH > 16) { e.cleared = true; airClear(e); return; }
      if (invul > 0) { return; }
      e.dead = true;
      const p = proj(e.wx, e.d);
      burst(p.x, p.y - 20, 12, { cols: SNOW, sp: 300 });
      hurt(e, e.wx);
    }
  }
  function updateEntities(dt, v) {
    for (let i = ents.length - 1; i >= 0; i--) {
      const e = ents[i];
      const mv = (v + (e.extra || 0)) * dt;
      const pd = e.d;
      e.d -= mv; e.age += dt;
      if (e.src !== undefined) e.wx = lerp(e.tgt, e.src, clamp((e.d - 1200) / 1100, 0, 1));
      if (state === 'play') {
        if (e.k === 'gate') { if (!e.st && e.d <= 0) resolveGate(e); }
        else if (e.k === 'tree' || e.k === 'rock' || e.k === 'ball') checkSolid(e, pd);
        else if (e.k === 'ice') {
          if (pd > -30 && e.d < 30 && Math.abs(px - e.wx) < e.r && jumpH < 8) {
            if (slip <= 0) addText(px, PY - 90, '🧊 SLIP!', '#9fefff', 22);
            slip = 1.1;
          }
        } else if (e.k === 'item') {
          if (e.t === 'star' && (feverT > 0 || boostT > 0) && e.d < 900 && e.d > 0) {
            e.wx += (px - e.wx) * Math.min(1, 5 * dt); e.d -= 250 * dt;
          }
          if (!e.dead && pd > -40 && e.d < 40 && Math.abs(px - e.wx) < 36) collect(e);
        }
      }
      if (e.dead || e.d < -220) ents.splice(i, 1);
    }
  }
  function updateFx(dt, v) {
    // trail
    for (let i = trail.length - 1; i >= 0; i--) {
      const t = trail[i]; t.d -= v * dt; t.age += dt;
      if (t.d < -190 || t.age > 1.0) trail.splice(i, 1);
    }
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= (1 - 1.2 * dt); p.life -= dt;
      if (p.life <= 0) parts.splice(i, 1);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.r += r.vr * dt; r.vr *= (1 - 2.2 * dt); r.life -= dt;
      if (r.life <= 0) rings.splice(i, 1);
    }
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i]; t.y -= 55 * dt; t.life -= dt * 0.9;
      if (t.life <= 0) texts.splice(i, 1);
    }
    for (const f of flakes) {
      f.y += (40 + spd * 0.32 * f.z) * dt;
      f.x += Math.sin(gt * 1.1 + f.ph) * 12 * dt - pvx * 0.05 * f.z * dt;
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      if (f.x < -4) f.x = W + 4; else if (f.x > W + 4) f.x = -4;
    }
    // ambient sparkles while sliding
    if (state === 'play') {
      if (slip > 0 && Math.random() < 0.6) burst(px + rand(-12, 12), PY + 2, 1, { cols: ['#9fefff', '#ffffff'], sp: 90, g: 80 });
      if (boostT > 0) burst(px + rand(-8, 8), PY - 6, 2, { cols: FIRE, sp: 140, g: -60 });
      if (feverT > 0 && Math.random() < 0.7) burst(px + rand(-14, 14), PY - rand(0, 40), 1, { cols: FIRE.concat(NEON), sp: 120, g: -80 });
      if (spd > 300 && Math.random() < 0.5) burst(px + rand(-10, 10), PY + 4, 1, { cols: SNOW, sp: 70, g: 120 });
    }
  }
  function update(dt) {
    const rawDt = dt;
    if (state === 'dying') { dt *= 0.28; dyingT -= rawDt; if (dyingT <= 0) finish(); }
    gt += dt;
    runTimers(dt);
    // timers
    if (invul > 0) invul -= dt;
    if (slip > 0) slip -= dt;
    if (jumpCd > 0) jumpCd -= dt;
    if (airClearT > 0) airClearT -= dt;
    if (popT > 0) popT -= dt;
    if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
    shakeAmp *= Math.exp(-7 * dt); if (shakeAmp < 0.1) shakeAmp = 0;
    if (hintT > 0) hintT -= dt;
    if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
    if (boostT > 0) { boostT -= dt; if (boostT <= 0) { boostT = 0; invul = Math.max(invul, 0.8); addText(px, PY - 110, 'BOOST END', '#ff9d2d', 20); } }
    if (feverT > 0 && state === 'play') { feverT -= dt; if (feverT <= 0) endFever(); }
    gateScale = lerp(gateScale, feverT > 0 ? 1.35 : 1, 1 - Math.exp(-6 * dt));
    scoreShown += (score - scoreShown) * Math.min(1, 9 * dt);
    // speed
    const target = currentSpeed();
    spd += (target - spd) * Math.min(1, 3 * dt);
    const v = spd;
    scroll += v * dt;
    updatePlayer(dt);
    if (state === 'play') { dist += v * dt; flow(dt, v); }
    updateEntities(dt, v);
    updateFx(dt, v);
  }

  /* ==========================================================================
     RENDER
     ========================================================================== */
  function drawSpeedLines() {
    const strong = boostT > 0 || feverT > 0;
    if (spd < 520 && !strong) return;
    const n = strong ? 22 : 12;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = hash(i * 3.3) * TAU, ph = (gt * (strong ? 2.4 : 1.6) + hash(i)) % 1;
      const r0 = 110 + ph * 520, r1 = r0 + 40 + ph * 150;
      ctx.strokeStyle = 'rgba(' + (strong ? '255,210,140' : '170,230,255') + ',' + ((1 - ph) * 0.35).toFixed(2) + ')';
      ctx.lineWidth = 1.5 + ph * 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, HORIZON + 40 + Math.sin(a) * r0 * 1.2);
      ctx.lineTo(W / 2 + Math.cos(a) * r1, HORIZON + 40 + Math.sin(a) * r1 * 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }
  function trailHue(i) {
    if (feverT > 0) return (gt * 400 + i * 10) % 360;
    if (boostT > 0) return 20 + i * 1.2;
    return 185 + Math.min(combo, 30) * 4 + i * 0.6;
  }
  function drawTrail() {
    if (!trail.length) return;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    const bw = 4 + Math.min(combo, 30) * 0.22 + (feverT > 0 ? 5 : 0) + (boostT > 0 ? 7 : 0);
    const rate = 1 / (spd > 500 ? 0.9 : 1.0);
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      const pa = proj(a.wx, a.d), pb = proj(b.wx, b.d);
      const life = clamp(1 - b.age * rate, 0, 1);
      if (life <= 0) continue;
      const col = 'hsla(' + (trailHue(i) % 360).toFixed(0) + ',100%,62%,';
      const ya = pa.y - a.air * pa.s, yb = pb.y - b.air * pb.s;
      for (let side = -1; side <= 1; side += 2) {
        ctx.strokeStyle = col + (life * 0.22).toFixed(2) + ')';
        ctx.lineWidth = bw * 2.4 * pb.s * life + 1;
        ctx.beginPath(); ctx.moveTo(pa.x + side * 7 * pa.s, ya); ctx.lineTo(pb.x + side * 7 * pb.s, yb); ctx.stroke();
        ctx.strokeStyle = col + (life * 0.95).toFixed(2) + ')';
        ctx.lineWidth = bw * pb.s * life + 0.6;
        ctx.beginPath(); ctx.moveTo(pa.x + side * 7 * pa.s, ya); ctx.lineTo(pb.x + side * 7 * pb.s, yb); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawEntity(e) {
    const p = proj(e.wx, e.d);
    const al = clamp((D0 + 500 - e.d) / 600, 0, 1);
    if (al <= 0) return;
    switch (e.k) {
      case 'gate': drawGate(ctx, e.wx, e.d, e.w * (e.st ? 1 : gateScale), e.st, gt, e.power, al); break;
      case 'tree': drawTree(ctx, p.x, p.y, 100 * p.s, 190, al); break;
      case 'rock': drawRock(ctx, p.x, p.y, 21 * p.s * 1.2, e.seed, al); break;
      case 'ice': drawIce(ctx, p.x, p.y, e.r * p.s * 1.15, gt, al); break;
      case 'ball': drawBall(ctx, p.x, p.y, e.r * p.s * 1.1, e.rot + e.d * 0.015, al); break;
      case 'item': drawItem(ctx, e.t, p.x, p.y, p.s, gt, al); break;
    }
  }
  function drawWarnLanes() {
    for (const e of ents) {
      if (e.k !== 'ball' || e.d < 0) continue;
      const wx = e.tgt !== undefined ? e.tgt : e.wx, r = e.r;
      const a = proj(wx - r, e.d), b = proj(wx + r, e.d), c = proj(wx + r, 0), d = proj(wx - r, 0);
      const al = clamp((D0 - e.d) / 700, 0, 1) * (0.1 + 0.07 * Math.sin(gt * 12));
      ctx.fillStyle = 'rgba(255,50,90,' + al.toFixed(3) + ')';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
    }
  }
  function drawBoss() {
    if (!boss) return;
    const bp = bossPos();
    const enter = ease(Math.min(1, boss.t / 1.2));
    const bx = bp.x, by = lerp(-80, bp.y, enter) + Math.sin(gt * 3) * 3;
    const fl = boss.flash > 0 && Math.floor(gt * 30) % 2 === 0;
    const fur = fl ? '#ffffff' : '#cfeaff', fur2 = fl ? '#ffe4ec' : '#8fc4ff';
    ctx.save();
    ctx.lineWidth = 3; ctx.strokeStyle = '#ff3d9a';
    // arms
    const armUp = boss.armT > 0 ? -1.9 : -0.35;
    for (let s = -1; s <= 1; s += 2) {
      ctx.save(); ctx.translate(bx + s * 46, by - 92);
      ctx.rotate(s * (s > 0 ? armUp * -1 : 0.35) * (s > 0 ? -1 : 1) * (s > 0 && boss.armT > 0 ? 1 : 1));
      ctx.fillStyle = fur2; ctx.beginPath(); ctx.ellipse(s * 14, 28, 17, 40, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // body
    const bg = ctx.createLinearGradient(0, by - 130, 0, by);
    bg.addColorStop(0, fur); bg.addColorStop(1, fur2);
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.ellipse(bx, by - 58, 54, 64, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(bx, by - 46, 30, 38, 0, 0, TAU); ctx.fill();
    // feet
    ctx.fillStyle = fur2;
    ctx.beginPath(); ctx.ellipse(bx - 26, by + 2, 24, 11, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(bx + 26, by + 2, 24, 11, 0, 0, TAU); ctx.fill(); ctx.stroke();
    // head
    ctx.fillStyle = fur;
    ctx.beginPath(); ctx.arc(bx, by - 128, 36, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#24305f'; ctx.beginPath(); ctx.ellipse(bx, by - 122, 25, 20, 0, 0, TAU); ctx.fill();
    // eyes
    ctx.fillStyle = '#ff2d55';
    ctx.shadowColor = '#ff2d55'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(bx - 11, by - 128, 5.5, 0, TAU); ctx.arc(bx + 11, by - 128, 5.5, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    // fangs
    ctx.fillStyle = '#fff';
    for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.moveTo(bx + s * 12, by - 116); ctx.lineTo(bx + s * 6, by - 116); ctx.lineTo(bx + s * 9, by - 106); ctx.closePath(); ctx.fill(); }
    // ice crystals on head
    ctx.fillStyle = '#7ad7ff';
    for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.moveTo(bx + s * 24, by - 150); ctx.lineTo(bx + s * 36, by - 180); ctx.lineTo(bx + s * 12, by - 160); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  function drawWorldFx() {
    // particles
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.col;
      const s = p.size * (0.4 + 0.6 * p.life / p.max);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.restore();
    // rings
    for (const r of rings) {
      ctx.save();
      ctx.globalAlpha = clamp(r.life / r.max, 0, 1);
      ctx.strokeStyle = r.col; ctx.lineWidth = r.w * (r.life / r.max) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // floating texts
    for (const t of texts) {
      ctx.save();
      ctx.globalAlpha = clamp(t.life * 1.6, 0, 1);
      const pop = 1 + Math.max(0, t.life - 0.8) * 2;
      glowText(ctx, t.txt, clamp(t.x, 60, W - 60), t.y, t.size * pop, t.col);
      ctx.restore();
    }
    // snow flakes
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const f of flakes) {
      const s = 1 + f.z * 2.2;
      ctx.globalAlpha = 0.35 + f.z * 0.55;
      ctx.fillRect(f.x, f.y, s, s);
    }
    ctx.globalAlpha = 1;
  }
  function drawHUD() {
    const showBoss = boss && boss.alive;
    // top line
    glowText(ctx, 'STAGE ' + stage_, 20, 24, 15, '#37e5ff', 'left');
    glowText(ctx, Math.floor(dist / 50) + ' m', 120, 24, 15, '#a9c4ff', 'left', '700');
    // score
    glowText(ctx, Math.round(scoreShown).toLocaleString(), W / 2, 62, 40, '#ffffff', 'center', '900');
    glowText(ctx, 'BEST ' + Math.max(bestScore, Math.round(score)).toLocaleString(), W / 2, 92, 13, '#ffd34d', 'center', '700');
    // hearts
    for (let i = 0; i < 3; i++) {
      ctx.save(); ctx.globalAlpha = i < lives ? 1 : 0.22;
      ctx.font = '22px ' + FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('❤️', 18 + i * 28, 62);
      ctx.restore();
    }
    // combo
    if (combo > 0) {
      const tm = totalMult();
      const sz = 22 + (popT > 0 ? popT * 28 : 0);
      glowText(ctx, 'COMBO ' + combo, W / 2 - 40, 124, sz, feverT > 0 ? '#ffb347' : '#ff7ac3');
      glowText(ctx, '×' + tm, W / 2 + 92, 124, sz + 6, tm >= 6 ? '#ffd34d' : '#ffffff');
    }
    // fever gauge
    const gx = W / 2 - 110, gy = 144, gw = 220;
    ctx.fillStyle = 'rgba(10,14,50,.7)'; rr(ctx, gx, gy, gw, 11, 5.5); ctx.fill();
    let gf, gcol;
    if (feverT > 0) { gf = clamp(feverT / 8, 0, 1); gcol = 'hsl(' + ((gt * 300) % 360) + ',100%,60%)'; }
    else { gf = clamp((combo - (nextFever - 10)) / 10, 0, 1); gcol = '#ff7a2d'; }
    if (gf > 0) { ctx.fillStyle = gcol; rr(ctx, gx, gy, Math.max(11, gw * gf), 11, 5.5); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5; rr(ctx, gx, gy, gw, 11, 5.5); ctx.stroke();
    glowText(ctx, feverT > 0 ? '🔥 FEVER ' + feverT.toFixed(1) + 's' : '🔥', gx - 16, gy + 6, feverT > 0 ? 13 : 16, '#ffb347', 'right', '800');
    // boss bar
    if (showBoss) {
      const bx = W / 2 - 130, by = 172;
      ctx.fillStyle = 'rgba(10,14,50,.75)'; rr(ctx, bx, by, 260, 14, 7); ctx.fill();
      ctx.fillStyle = '#ff3d5a'; rr(ctx, bx, by, Math.max(14, 260 * boss.hp / boss.max), 14, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; rr(ctx, bx, by, 260, 14, 7); ctx.stroke();
      glowText(ctx, '🦣 YETI', bx - 8, by + 8, 14, '#ffd34d', 'right');
      glowText(ctx, Math.max(0, Math.ceil(boss.timer)) + 's', bx + 268, by + 8, 13, '#a9c4ff', 'left');
    }
    // status (bottom-left)
    let sy = H - 30;
    if (shield) { glowText(ctx, '🛡 SHIELD', 20, sy, 16, '#4dd8ff', 'left'); sy -= 26; }
    if (boostT > 0) {
      glowText(ctx, '⚡ BOOST', 20, sy, 16, '#ff9d2d', 'left');
      ctx.fillStyle = 'rgba(10,14,50,.7)'; rr(ctx, 106, sy - 6, 90, 12, 6); ctx.fill();
      ctx.fillStyle = '#ff9d2d'; rr(ctx, 106, sy - 6, Math.max(8, 90 * boostT / 4.5), 12, 6); ctx.fill();
    }
    // wave progress
    if (phase === 'wave') glowText(ctx, '🌨 AVALANCHE  ' + Math.max(0, waveRowsLeft) + ' rows', W / 2, 198, 15, '#ff7a9a');
  }
  function drawOverlays() {
    // fever border
    if (feverT > 0 && state !== 'over') {
      const pulse = 0.55 + 0.25 * Math.sin(gt * 8);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      edgeGlow(ctx, (gt * 140) % 360, 0.7 * pulse, 84);
      ctx.restore();
    }
    if (boostT > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; edgeGlow(ctx, 28, 0.35, 60); ctx.restore(); }
    if (phase === 'pre' || (phase === 'wave' && waveRowsLeft > 0) ) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      edgeGlow(ctx, 350, (0.25 + 0.2 * Math.sin(gt * 10)) * (phase === 'pre' ? 1.3 : 0.7), 60);
      ctx.restore();
    }
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255,50,80,' + (flash * 0.3).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    }
    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,10,.5)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    // lives low warning
    if (state === 'play' && lives === 1) {
      ctx.fillStyle = 'rgba(255,40,70,' + (0.05 + 0.05 * Math.sin(gt * 6)).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    }
  }
  function drawBanner() {
    if (!banner) return;
    const k = banner.t / banner.max;
    const inT = clamp((1 - k) * 6, 0, 1), outT = clamp(k * 4, 0, 1);
    const a = Math.min(inT, outT);
    ctx.save(); ctx.globalAlpha = a;
    const sc = 0.7 + 0.3 * ease(inT);
    ctx.translate(W / 2, 330); ctx.scale(sc, sc);
    glowText(ctx, banner.text, 0, 0, 44, banner.col, 'center', '900');
    if (banner.sub) glowText(ctx, banner.sub, 0, 40, 18, '#ffffff', 'center', '700');
    ctx.restore();
  }
  function drawHint() {
    if (hintT <= 0 || !hintTxt || state !== 'play') return;
    const a = clamp(hintT * 2, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '700 17px ' + FONT;
    const tw = ctx.measureText(hintTxt).width + 36;
    ctx.fillStyle = 'rgba(8,10,40,.72)'; rr(ctx, W / 2 - tw / 2, 440, tw, 36, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(55,229,255,.7)'; ctx.lineWidth = 1.5; ctx.stroke();
    glowText(ctx, hintTxt, W / 2, 458, 17, '#ffffff', 'center', '700');
    ctx.restore();
  }
  function render() {
    const cw = cv.width, ch = cv.height;
    ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shakeAmp > 0) ctx.translate(rand(-shakeAmp, shakeAmp), rand(-shakeAmp, shakeAmp));
    const shift = px - W / 2;
    const hue = feverT > 0 ? (gt * 120) % 360 : boostT > 0 ? 28 : phase === 'pre' || phase === 'wave' ? 345 : 190;
    ctx.fillStyle = '#04061a'; ctx.fillRect(-30, -30, W + 60, H + 60);
    drawSky(ctx, gt, shift);
    drawGround(ctx, scroll, shift, gt, hue);
    drawBoss();
    drawWarnLanes();
    const list = ents.slice().sort((a, b) => b.d - a.d);
    for (const e of list) if (e.d > 0) drawEntity(e);
    drawTrail();
    if (!(state === 'dying' && dyingT < 1.0) && state !== 'over' || state === 'over') {
      if (!(state === 'dying' && dyingT < 1.1)) {
        drawRider(ctx, px, PY, { lean: lean, air: jumpH, hue: feverT > 0 ? (gt * 160) % 360 : boostT > 0 ? 28 : 320, t: gt, shield: shield, blink: invul > 0 && Math.floor(gt * 14) % 2 === 0 });
      }
    }
    for (const e of list) if (e.d <= 0) drawEntity(e);
    drawSpeedLines();
    drawWorldFx();
    ctx.restore();
    drawOverlays();
    if (state === 'play' || state === 'dying') { drawHUD(); drawBanner(); drawHint(); }
    else if (state === 'over') { drawBanner(); }
  }

  /* ==========================================================================
     INPUT
     ========================================================================== */
  function toVirtualX(ev) {
    const r = cv.getBoundingClientRect();
    return ((ev.clientX - r.left) / Math.max(1, r.width)) * W;
  }
  on(cv, 'pointerdown', (e) => {
    if (paused || state !== 'play') return;
    e.preventDefault();
    if (ptr.id !== null) { doJump(); return; }   // second finger = jump
    ptr.id = e.pointerId; ptr.sx = toVirtualX(e); ptr.p0 = px; ptr.t0 = performance.now(); ptr.moved = 0; tx = px;
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    markInput();
  });
  on(cv, 'pointermove', (e) => {
    if (ptr.id === null || e.pointerId !== ptr.id || paused) return;
    const x = toVirtualX(e);
    ptr.moved = Math.max(ptr.moved, Math.abs(x - ptr.sx));
    tx = clamp(ptr.p0 + (x - ptr.sx) * 1.3, 28, W - 28);
  });
  const endPtr = (e) => {
    if (ptr.id === null || e.pointerId !== ptr.id) return;
    if (ptr.moved < 12 && performance.now() - ptr.t0 < 220 && !paused && state === 'play') doJump();
    ptr.id = null;
  };
  on(window, 'pointerup', endPtr);
  on(window, 'pointercancel', endPtr);
  on(jumpBtn, 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); doJump(); });

  on(ui, 'click', (e) => {
    const b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b) return;
    const act = b.getAttribute('data-act');
    if (act === 'start' || act === 'retry') startRun();
    else if (act === 'pause') setPause(true);
    else if (act === 'resume') setPause(false);
    else if (act === 'restart') { paused = false; startRun(); }
    else if (act === 'exit') { try { (api.exit || api.close)(); } catch (er) {} }
  });

  const isTyping = () => {
    const a = document.activeElement;
    return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'));
  };
  on(window, 'keydown', (e) => {
    if (isTyping()) return;
    const k = e.key;
    const onBtn = e.target && e.target.tagName === 'BUTTON';
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { keys.l = 1; if (state === 'play' && !paused) markInput(); e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { keys.r = 1; if (state === 'play' && !paused) markInput(); e.preventDefault(); }
    else if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
      if (onBtn && k === ' ') return;
      if (state === 'play') { if (!paused) doJump(); e.preventDefault(); }
      else if (state === 'ready' || state === 'over') { if (k === ' ') { startRun(); e.preventDefault(); } }
    }
    else if (k === 'p' || k === 'P' || k === 'Escape') { if (state === 'play') setPause(!paused); }
    else if (k === 'Enter') {
      if (onBtn) return;
      if (state === 'ready' || state === 'over') startRun();
      else if (paused) setPause(false);
    }
  });
  on(window, 'keyup', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.l = 0;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.r = 0;
  });
  on(window, 'blur', () => { keys.l = 0; keys.r = 0; setPause(true); });
  on(document, 'visibilitychange', () => { if (document.hidden) setPause(true); });
  on(cv, 'contextmenu', (e) => e.preventDefault());

  /* ==========================================================================
     MAIN LOOP
     ========================================================================== */
  let last = performance.now();
  function frame(now) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05);
    try {
      if (!paused) update(dt);
      render();
    } catch (err) {
      console.error(err);
    }
  }
  raf = requestAnimationFrame(frame);

  /* ---------- public instance ---------- */
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(raf);
    timers = [];
    for (const fn of cleanups) { try { fn(); } catch (e) {} }
    cleanups.length = 0;
    if (ro) { try { ro.disconnect(); } catch (e) {} }
    if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
    root.style.position = prevPos;
  }
  return {
    destroy: destroy,
    pause: () => setPause(true),
    resume: () => setPause(false),
    restart: () => startRun(),
    __qa: () => ({
      state: state, paused: paused, lives: lives, stage: stage_, meters: Math.floor(dist / 50),
      hits: hits, gates: gates, combo: combo, score: score, phase: phase, ents: ents.length,
      px: Math.round(px), jumpH: Math.round(jumpH)
    })
  };
}

/* ==========================================================================
   REGISTER
   ========================================================================== */
window.GameLand.register({
  id: 'snowboard',
  title: '네온 스노우보드 슬라럼',
  icon: '🏂',
  genre: '스포츠',
  badge: '스노우보드',
  isNew: false,
  desc: '깃발 사이를 질주! 콤보·피버·눈사태·예티 보스까지',
  accent: '#37e5ff',
  preview: preview,
  create: create
});

})();
