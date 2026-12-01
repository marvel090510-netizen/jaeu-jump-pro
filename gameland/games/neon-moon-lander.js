(() => {
'use strict';
const W = 480;
const H = 854;
const TAU = Math.PI * 2;
const STEP = 1 / 120;
const CYAN = '#67f8ff';
const PINK = '#ff62c7';
const GOLD = '#ffe28d';
const MAX_COINS = 40;
const LEG = 18;
const FOOT = 12;
const FEVER_AT = 3;
const FEVER_TIME = 18;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const mix = (a, b, t) => a + (b - a) * t;
const wrap = (n, size) => ((n % size) + size) % size;
const signed = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(Math.round(n))}`;
const frac = (n) => n - Math.floor(n);
const hash = (n) => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
const radians = (n) => n * Math.PI / 180;
const missions = [
{
name: '고요의 바다',
banner: '첫 착륙 · 넓은 활주 구역',
hue: '#815bff',
dust: '#382365',
pad: 132,
gravity: 25,
fuel: 100,
gust: 0,
pulse: 0,
altitude: 405,
speed: 22,
items: ['fuel', 'signal']
},
{
name: '분화구의 불빛',
banner: '보급 캡슐로 연료를 회복하세요',
hue: '#8d50f6',
dust: '#38205d',
pad: 118,
gravity: 28,
fuel: 95,
gust: 4,
pulse: 0,
altitude: 421,
speed: 25,
items: ['fuel', 'signal']
},
{
name: '측풍 골짜기',
banner: '바람 화살표를 보고 기울기를 보정하세요',
hue: '#364cff',
dust: '#252866',
pad: 108,
gravity: 30,
fuel: 91,
gust: 10,
pulse: 0,
altitude: 437,
speed: 26,
items: ['shield', 'signal']
},
{
name: '전리층 폭풍',
banner: '경보 뒤 강한 측풍 · 보호막을 확보하세요',
hue: '#e546ac',
dust: '#56234f',
pad: 102,
gravity: 31,
fuel: 89,
gust: 9,
pulse: 22,
altitude: 450,
speed: 28,
items: ['shield', 'fuel', 'signal']
},
{
name: '보랏빛 능선',
banner: '좁은 착륙장 · 마지막에 수평 속도를 줄이세요',
hue: '#943aff',
dust: '#49206d',
pad: 93,
gravity: 33,
fuel: 86,
gust: 12,
pulse: 14,
altitude: 455,
speed: 30,
items: ['fuel', 'signal']
},
{
name: '새벽 기지',
banner: '최종 임무 · 폭풍을 뚫고 기지로 귀환하세요',
hue: '#41a7ff',
dust: '#193f64',
pad: 86,
gravity: 35,
fuel: 84,
gust: 14,
pulse: 26,
altitude: 465,
speed: 32,
items: ['shield', 'fuel', 'signal']
}
];
const supplies = {
fuel: { color: CYAN, glyph: 'F', label: '연료 +24' },
signal: { color: GOLD, glyph: '+', label: '신호 회수' },
shield: { color: PINK, glyph: 'S', label: '충격 보호막' }
};
const stars = Array.from({ length: 108 }, (_, i) => ({
x: hash(i * 7 + 1) * W,
y: hash(i * 7 + 2) * 730,
radius: 0.45 + hash(i * 7 + 3) * 1.45,
opacity: 0.25 + hash(i * 7 + 4) * 0.62,
drift: 0.07 + hash(i * 7 + 5) * 0.37,
phase: hash(i * 7 + 6) * TAU
}));
const CSS = `     .nml-shell {       position: relative;       width: 100%;       height: 100%;       min-height: 260px;       overflow: hidden;       display: grid;       place-items: center;       background: #040513;       isolation: isolate;       touch-action: none;       color: white;       font-family: system-ui, sans-serif;       user-select: none;       -webkit-user-select: none;       overscroll-behavior: contain;     }     .nml-shell [hidden] {       display: none !important;     }     .nml-stage {       position: relative;       overflow: hidden;       flex: none;       background: #070922;     }     .nml-stage canvas {       display: block;       width: 100%;       height: 100%;     }     .nml-card {       position: absolute;       inset: 18% 7% auto;       padding: 5%;       background: rgba(9, 12, 36, .96);       border: 1px solid #7eeeff;       border-radius: 20px;       box-shadow: 0 0 30px #44bce750;       text-align: center;       box-sizing: border-box;     }     .nml-card h2 {       font-size: clamp(17px, 5vmin, 30px);       margin: .2em 0 .55em;       color: #8cfcff;     }     .nml-card p {       margin: 0 0 1em;       line-height: 1.5;       white-space: pre-line;       font-size: clamp(11px, 2.5vmin, 15px);     }     .nml-shell button {       appearance: none;       -webkit-appearance: none;       font: inherit;       font-weight: 750;       color: #bffbff;       background: #141b46;       border: 1px solid #55b9d7;       cursor: pointer;       touch-action: none;       -webkit-tap-highlight-color: transparent;     }     .nml-shell button:focus-visible {       outline: 2px solid #ffe28d;       outline-offset: 2px;     }     .nml-card button {       min-height: 40px;       width: 100%;       padding: .45em .9em;       border-radius: 12px;     }     .nml-controls {       position: absolute;       inset: auto 5% 2% 5%;       display: grid;       grid-template-columns: 1fr 1fr 1.6fr;       gap: 3%;     }     .nml-controls button {       min-width: 0;       min-height: 44px;       height: min(12vmin, 64px);       font-size: clamp(11px, 2.7vmin, 16px);       border-radius: 14px;     }     .nml-controls button[data-active] {       color: #08152e;       background: #8cfcff;       box-shadow: 0 0 18px #69e7ff;     }     .nml-pause {       position: absolute;       right: 4.8%;       top: 2%;       width: clamp(38px, 9vmin, 48px);       height: clamp(38px, 9vmin, 48px);       border-radius: 11px;     }   `;
function point(x, y, angle, u, v) {
const c = Math.cos(angle);
const s = Math.sin(angle);
return { x: x + u * c - v * s, y: y + u * s + v * c };
}
function layer(ctx, color, alpha, points) {
ctx.save();
ctx.globalAlpha = alpha;
ctx.fillStyle = color;
ctx.beginPath();
ctx.moveTo(points[0][0], H);
for (const [x, y] of points) {
ctx.lineTo(x, y);
}
ctx.lineTo(points[points.length - 1][0], H);
ctx.closePath();
ctx.fill();
ctx.restore();
}
function panel(ctx, x, y, w, h, radius, color, edge) {
const r = Math.min(radius, w / 2, h / 2);
ctx.beginPath();
ctx.moveTo(x + r, y);
ctx.arcTo(x + w, y, x + w, y + h, r);
ctx.arcTo(x + w, y + h, x, y + h, r);
ctx.arcTo(x, y + h, x, y, r);
ctx.arcTo(x, y, x + w, y, r);
ctx.closePath();
ctx.fillStyle = color;
ctx.fill();
if (edge) {
ctx.strokeStyle = edge;
ctx.lineWidth = 1;
ctx.stroke();
}
}
function label(ctx, str, x, y, size, color, align = 'left', weight = 700) {
ctx.fillStyle = color;
ctx.font = `${weight} ${size}px system-ui, sans-serif`;
ctx.textAlign = align;
ctx.textBaseline = 'middle';
ctx.fillText(str, x, y);
}
function stroke(ctx, color, width, ...coords) {
ctx.beginPath();
ctx.moveTo(coords[0], coords[1]);
for (let i = 2; i < coords.length; i += 2) {
ctx.lineTo(coords[i], coords[i + 1]);
}
ctx.strokeStyle = color;
ctx.lineWidth = width;
ctx.stroke();
}
function ring(ctx, x, y, radius, color, width) {
ctx.beginPath();
ctx.arc(x, y, Math.max(0.1, radius), 0, TAU);
ctx.strokeStyle = color;
ctx.lineWidth = width;
ctx.stroke();
}
function terrainFor(level, center, width, y) {
const left = center - width / 2;
const right = center + width / 2;
return [
[0, y - 37 - hash(level + 3) * 42],
[left * 0.3, y - 50 - hash(level + 5) * 43],
[left * 0.55, y - 23 - hash(level + 7) * 44],
[left * 0.81, y - 30],
[left, y],
[right, y],
[mix(right, W, 0.28), y - 27],
[mix(right, W, 0.51), y - 38 - hash(level + 9) * 40],
[mix(right, W, 0.75), y - 15 - hash(level + 11) * 32],
[W, y - 47 - hash(level + 13) * 33]
];
}
function heightAt(points, x) {
for (let i = 1; i < points.length; i++) {
const [bx, by] = points[i];
if (x <= bx) {
const [ax, ay] = points[i - 1];
return mix(ay, by, clamp((x - ax) / (bx - ax), 0, 1));
}
}
return points[points.length - 1][1];
}
function drawSky(ctx, time, scroll, color) {
const fill = ctx.createLinearGradient(0, 0, 0, H);
fill.addColorStop(0, '#04051b');
fill.addColorStop(0.51, '#111037');
fill.addColorStop(1, '#27133b');
ctx.fillStyle = fill;
ctx.fillRect(0, 0, W, H);
const halo = ctx.createRadialGradient(358 - scroll * 0.13, 245, 16, 358 - scroll * 0.13, 245, 265);
halo.addColorStop(0, `${color}65`);
halo.addColorStop(0.6, `${color}17`);
halo.addColorStop(1, `${color}00`);
ctx.fillStyle = halo;
ctx.fillRect(0, 0, W, H);
for (const star of stars) {
const x = wrap(star.x - scroll * star.drift + time * star.drift * 2, W);
ctx.globalAlpha = star.opacity * (0.83 + 0.17 * Math.sin(time * 2 + star.phase));
ctx.fillStyle = star.radius > 1.45 ? '#a9ecff' : '#eadcff';
ctx.fillRect(x, star.y, star.radius, star.radius);
}
ctx.globalAlpha = 1;
drawPlanet(ctx, 370 - scroll * 0.14, 239, time, color);
drawRidge(ctx, time, scroll, 0.24, 563, 43, '#161641');
drawRidge(ctx, time, scroll, 0.47, 641, 64, '#20204b');
drawRidge(ctx, time, scroll, 0.74, 714, 54, '#29214e');
}
function drawPlanet(ctx, x, y, time, color) {
ctx.save();
ctx.translate(x, y);
ctx.rotate(-0.34);
ctx.globalAlpha = 0.47;
ctx.beginPath();
ctx.ellipse(0, 0, 99, 25, 0, Math.PI, TAU);
ctx.strokeStyle = color;
ctx.lineWidth = 2;
ctx.stroke();
const g = ctx.createLinearGradient(-54, -36, 42, 53);
g.addColorStop(0, color);
g.addColorStop(0.43, '#292353');
g.addColorStop(1, '#0b102f');
ctx.fillStyle = g;
ctx.beginPath();
ctx.arc(0, 0, 55, 0, TAU);
ctx.fill();
ctx.save();
ctx.clip();
ctx.globalAlpha = 0.28;
for (let i = -4; i <= 4; i++) {
const ripple = Math.sin(time * 0.32 + i) * 3;
stroke(ctx, i % 2 ? color : '#949cff', 2, -57, i * 11 + ripple, 57, i * 11 - ripple);
}
ctx.restore();
ctx.globalAlpha = 0.54;
ctx.beginPath();
ctx.ellipse(0, 0, 99, 25, 0, 0, Math.PI);
ctx.strokeStyle = color;
ctx.lineWidth = 2;
ctx.stroke();
ctx.restore();
}
function drawRidge(ctx, time, scroll, slip, base, amplitude, color) {
const points = [];
for (let x = -24; x <= W + 24; x += 12) {
const u = x + scroll * slip + time * slip * 3;
const ridge = Math.sin(u / 63 + slip * 9) * 0.48
+ Math.sin(u / 26 - slip * 5) * 0.26
+ Math.cos(u / 12) * 0.11;
points.push([x, base + ridge * amplitude]);
}
layer(ctx, color, 1, points);
}
function drawGround(ctx, points, stage) {
layer(ctx, stage.dust, 1, points);
ctx.save();
ctx.shadowBlur = 10;
ctx.shadowColor = stage.hue;
stroke(ctx, `${stage.hue}ce`, 2, ...points.flat());
ctx.restore();
for (let i = 0; i < 26; i++) {
const x = hash(i + 851) * W;
const y = heightAt(points, x) + 8 + hash(i + 931) * 118;
const size = 3 + hash(i + 691) * 16;
stroke(ctx, `${stage.hue}2a`, 1, x, y, x + size, y + 3);
}
}
function drawPad(ctx, pad, t) {
const l = pad.x - pad.w / 2;
const r = pad.x + pad.w / 2;
const y = pad.y;
const g = ctx.createLinearGradient(0, y - 95, 0, y);
g.addColorStop(0, '#71fcff00');
g.addColorStop(1, '#71fcff46');
ctx.fillStyle = g;
ctx.beginPath();
ctx.moveTo(l + 3, y);
ctx.lineTo(l + 19, y - 95);
ctx.lineTo(r - 19, y - 95);
ctx.lineTo(r - 3, y);
ctx.closePath();
ctx.fill();
ctx.save();
ctx.shadowColor = CYAN;
ctx.shadowBlur = 11;
stroke(ctx, CYAN, 3, l, y, r, y);
for (let i = 1; i < 8; i++) {
const x = mix(l, r, i / 8);
const active = Math.floor(t * 9) % 7 === i - 1;
stroke(ctx, active ? '#ffffff' : '#65edff8f', 2, x - 3, y + 5, x + 3, y + 5);
}
for (const x of [l, r]) {
stroke(ctx, GOLD, 2, x, y - 10, x, y - 2);
ring(ctx, x, y - 10, 3 + Math.sin(t * 7) * 0.7, GOLD, 1.3);
}
ctx.restore();
}
function drawShip(ctx, x, y, angle, engine, shield, time) {
ctx.save();
ctx.translate(x, y);
ctx.rotate(angle);
if (engine > 0) {
const length = (14 + Math.sin(time * 67) * 5 + Math.sin(time * 103) * 3) * engine;
const g = ctx.createLinearGradient(0, 10, 0, 10 + length);
g.addColorStop(0, '#ffffff');
g.addColorStop(0.32, CYAN);
g.addColorStop(0.86, PINK);
g.addColorStop(1, '#ff62c700');
ctx.beginPath();
ctx.moveTo(-5, 10);
ctx.quadraticCurveTo(-6, 15, 0, 12 + length);
ctx.quadraticCurveTo(6, 15, 5, 10);
ctx.fillStyle = g;
ctx.fill();
}
ctx.lineJoin = 'round';
ctx.shadowBlur = 12;
ctx.shadowColor = CYAN;
stroke(ctx, '#b8faff', 2, -6, 6, -FOOT, LEG, -FOOT - 3, LEG);
stroke(ctx, '#b8faff', 2, 6, 6, FOOT, LEG, FOOT + 3, LEG);
ctx.beginPath();
ctx.moveTo(0, -18);
ctx.lineTo(10, -4);
ctx.lineTo(10, 7);
ctx.lineTo(5, 12);
ctx.lineTo(-5, 12);
ctx.lineTo(-10, 7);
ctx.lineTo(-10, -4);
ctx.closePath();
ctx.fillStyle = '#152653';
ctx.fill();
ctx.strokeStyle = '#bdfaff';
ctx.lineWidth = 1.65;
ctx.stroke();
panel(ctx, -4, -7, 8, 7, 3, CYAN, null);
ctx.shadowBlur = 0;
ctx.fillStyle = PINK;
ctx.fillRect(-8, 3, 2, 2);
ctx.fillRect(6, 3, 2, 2);
if (shield) {
ctx.globalAlpha = 0.62 + Math.sin(time * 9) * 0.18;
ring(ctx, 0, 0, 24, PINK, 1.4);
}
ctx.restore();
}
function drawSupply(ctx, item, t) {
const def = supplies[item.kind];
const y = item.y + Math.sin(t * 3 + item.phase) * 6;
ctx.save();
ctx.shadowColor = def.color;
ctx.shadowBlur = 13;
ring(ctx, item.x, y, 15 + 2 * Math.sin(t * 4 + item.phase), def.color, 1.1);
panel(ctx, item.x - 10, y - 10, 20, 20, 5, '#131534', def.color);
label(ctx, def.glyph, item.x, y, 12, def.color, 'center', 850);
ctx.restore();
}
function preview(ctx, w, h, t) {
if (!(w > 0 && h > 0)) return;
const secs = Number.isFinite(t) ? t / 1000 : 0;
const k = Math.max(w / W, h / H);
const pad = { x: 260, y: 567, w: 130 };
const slide = (1 - Math.cos(secs * 1.22)) / 2;
const y = mix(304, 541, slide);
const x = mix(147, 257, slide) + Math.sin(secs * 2.44) * 12 * (1 - slide);
ctx.save();
ctx.beginPath();
ctx.rect(0, 0, w, h);
ctx.clip();
ctx.translate((w - W * k) / 2, (h - H * k) / 2);
ctx.scale(k, k);
drawSky(ctx, secs, 30 * Math.sin(secs * 0.8), missions[0].hue);
drawGround(ctx, terrainFor(1, pad.x, pad.w, pad.y), missions[0]);
drawPad(ctx, pad, secs);
const angle = Math.sin(secs * 2.44) * (1 - slide) * 0.33;
for (let i = 12; i > 0; i--) {
ctx.globalAlpha = (1 - i / 13) * 0.26;
ring(ctx, x - i * 2, y + i * 3, 2 + i / 3, CYAN, 1);
}
ctx.globalAlpha = 1;
drawShip(ctx, x, y, angle, 1, false, secs);
if (slide > 0.84) {
ctx.globalAlpha = (1 - slide) * 3;
ring(ctx, pad.x, pad.y - 3, (slide - 0.83) * 250, GOLD, 2);
}
ctx.restore();
}
function create(root, api) {
const owner = root.ownerDocument || document;
const win = owner.defaultView || window;
const removals = [];
const held = new Set();
const pointers = new Map();
const buttons = new Map();
const particles = [];
const shocks = [];
const trails = [];
const floaters = [];
const cleanupStyles = owner.createElement('style');
cleanupStyles.textContent = CSS;
(owner.head || root).appendChild(cleanupStyles);
const shell = make('div', 'nml-shell', root);
const stage = make('div', 'nml-stage', shell);
const canvas = make('canvas', '', stage);
canvas.setAttribute('aria-label', '네온 문 랜더 게임 화면');
const ctx = canvas.getContext('2d');
const controls = make('div', 'nml-controls', stage);
const pauseButton = button(stage, 'Ⅱ', '일시정지', 'nml-pause');
const card = make('div', 'nml-card', stage);
const cardTitle = make('h2', '', card);
const cardText = make('p', '', card);
const cardAction = button(card, '출발', '출발');
card.setAttribute('aria-live', 'polite');
let destroyed = false;
let paused = false;
let visibilityPaused = owner.hidden === true;
let raf = null;
let resizeObserver = null;
let lastFrame = null;
let accumulator = 0;
let phase = 'title';
let cardHandler = null;
let played = false;
let score = 0;
let coins = 0;
let combo = 0;
let heat = 0;
let fever = 0;
let level = 0;
let hulls = 3;
let shift = 0;
let time = 0;
let flightTime = 0;
let shake = 0;
let trailClock = 0;
let exhaustClock = 0;
let flash = 0;
let stageMessage = 0;
let engine = false;
let flightEngaged = false;
let wind = 0;
let stormBand = 'none';
let stormCycle = -1;
let discount = 0;
let dpr = 1;
let config = missions[0];
let pad;
let terrain;
let ship;
let items = [];
function make(tag, className, parent) {
const element = owner.createElement(tag);
if (className) element.className = className;
parent.appendChild(element);
return element;
}
function button(parent, text, accessible, className = '') {
const b = make('button', className, parent);
b.type = 'button';
b.textContent = text;
b.setAttribute('aria-label', accessible);
return b;
}
function listen(target, type, fn, options) {
target.addEventListener(type, fn, options);
removals.push(() => target.removeEventListener(type, fn, options));
}
function sound(kind) {
if (!api || !api.sfx) return;
if (kind === 'tap' && typeof api.sfx.tap === 'function') api.sfx.tap();
if (kind === 'hit' && typeof api.sfx.hit === 'function') api.sfx.hit();
if (kind === 'score' && typeof api.sfx.score === 'function') api.sfx.score();
if (kind === 'combo' && typeof api.sfx.combo === 'function') api.sfx.combo();
if (kind === 'fever' && typeof api.sfx.fever === 'function') api.sfx.fever();
if (kind === 'over' && typeof api.sfx.over === 'function') api.sfx.over();
}
function award(points, credit) {
score += Math.max(0, Math.round(points));
if (api && typeof api.setBest === 'function') api.setBest(score);
const n = clamp(Math.floor(credit), 0, MAX_COINS - coins);
if (n > 0) {
coins += n;
if (api && typeof api.addCoins === 'function') api.addCoins(n);
}
}
function isPaused() {
return paused || visibilityPaused || !!(api && (typeof api.paused === 'function' ? api.paused() : api.paused));
}
function clearInput() {
held.clear();
for (const [id, entry] of pointers) {
if (entry.button.hasPointerCapture && entry.button.hasPointerCapture(id)) {
entry.button.releasePointerCapture(id);
}
}
pointers.clear();
setButtonHighlights();
}
function setPaused(next = true) {
paused = !!next;
clearInput();
lastFrame = null;
accumulator = 0;
pauseButton.textContent = paused ? '▶' : 'Ⅱ';
pauseButton.setAttribute('aria-label', paused ? '계속하기' : '일시정지');
}
function resize() {
if (destroyed) return;
const box = shell.getBoundingClientRect();
const bw = box.width || root.clientWidth || W;
const bh = box.height || root.clientHeight || H;
const scale = Math.min(bw / W, bh / H);
stage.style.width = `${W * scale}px`;
stage.style.height = `${H * scale}px`;
dpr = clamp((win.devicePixelRatio || 1) * scale, 0.1, 2);
canvas.width = Math.max(1, Math.round(W * dpr));
canvas.height = Math.max(1, Math.round(H * dpr));
paint();
}
function showCard(title, copy, action, handler) {
cardTitle.textContent = title;
cardText.textContent = copy;
cardAction.textContent = action;
cardAction.setAttribute('aria-label', action);
cardHandler = handler;
card.hidden = false;
controls.hidden = true;
pauseButton.hidden = true;
clearInput();
}
function closeCard() {
card.hidden = true;
controls.hidden = false;
pauseButton.hidden = false;
cardHandler = null;
}
function startRun() {
score = 0;
coins = 0;
combo = 0;
heat = 0;
fever = 0;
level = 0;
hulls = 3;
setPaused(false);
beginFlight();
}
function configureScene() {
config = missions[level];
const x = level === 0 ? 258 : 137 + hash(level * 17 + 42) * 206;
pad = { x, w: config.pad, y: 711 - (level % 3) * 12 };
terrain = terrainFor(level, pad.x, pad.w, pad.y);
}
function prepare() {
configureScene();
flightTime = 0;
shift = 0;
flash = 0;
shake = 0;
stageMessage = 4.2;
stormCycle = -1;
stormBand = 'none';
discount = 0;
wind = 0;
trailClock = 0;
exhaustClock = 0;
engine = false;
[particles, shocks, trails, floaters].forEach((list) => { list.length = 0; });
const side = (level % 2 ? 1 : -1);
ship = {
x: pad.x + side * (level === 0 ? 6 : 28 + level * 5),
y: pad.y - config.altitude,
vx: level === 0 ? 0 : -side * (5 + level),
vy: config.speed,
a: 0,
av: 0,
fuel: config.fuel,
shield: false,
guard: 0,
low: false
};
items = config.items.map((kind, i) => ({
kind,
x: clamp(pad.x + side * (i % 2 ? -1 : 1) * (i === 0 ? 38 : 47 + i * 12), 28, W - 28),
y: ship.y + 85 + 72 * i,
phase: hash(i + level * 12) * TAU,
picked: false
}));
}
function firstControl() {
if (!played) {
played = true;
if (api && typeof api.addPlay === 'function') api.addPlay();
}
if (!flightEngaged) {
flightEngaged = true;
sound('tap');
}
}
function flightInput() {
return phase === 'flight' && !isPaused() && !destroyed;
}
function active(action) {
for (const code of held) {
if (keys[code] === action) return true;
}
for (const entry of pointers.values()) {
if (entry.action === action) return true;
}
return false;
}
function setButtonHighlights() {
for (const [action, b] of buttons) {
const on = active(action);
b.toggleAttribute('data-active', on);
b.setAttribute('aria-pressed', String(on));
}
}
const keys = Object.freeze({
ArrowLeft: 'left', KeyA: 'left',
ArrowRight: 'right', KeyD: 'right',
ArrowUp: 'thrust', KeyW: 'thrust', Space: 'thrust'
});
function typing() {
const e = owner.activeElement;
return !!(e && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) || e.isContentEditable));
}
function keyDown(e) {
if (typing() || e.altKey || e.ctrlKey || e.metaKey) return;
if ((e.code === 'Escape' || e.code === 'KeyP') && phase === 'flight' && !visibilityPaused) {
if (!paused && isPaused()) return;
e.preventDefault();
if (!e.repeat) setPaused(!paused);
return;
}
if (!flightInput() || !Object.prototype.hasOwnProperty.call(keys, e.code)) return;
e.preventDefault();
if (e.repeat || held.has(e.code)) return;
firstControl();
held.add(e.code);
setButtonHighlights();
}
function keyUp(e) {
if (held.delete(e.code)) setButtonHighlights();
}
function releasePointer(e) {
if (pointers.delete(e.pointerId)) setButtonHighlights();
}
function assignControl(action, text, accessible) {
const b = button(controls, text, accessible);
buttons.set(action, b);
b.setAttribute('aria-pressed', 'false');
listen(b, 'pointerdown', (e) => {
if (!flightInput() || (e.pointerType === 'mouse' && e.button !== 0)) return;
e.preventDefault();
firstControl();
pointers.set(e.pointerId, { action, button: b });
if (b.setPointerCapture) b.setPointerCapture(e.pointerId);
setButtonHighlights();
});
listen(b, 'lostpointercapture', releasePointer);
listen(b, 'contextmenu', (e) => e.preventDefault());
}
function updateWeather() {
wind = Math.sin(flightTime * 0.69 + level * 1.4) * config.gust;
if (!config.pulse) return;
const wave = Math.floor(flightTime / 9);
const pos = flightTime % 9;
const oldBand = stormBand;
stormBand = pos > 6.1 ? 'active' : pos > 4.5 ? 'warn' : 'none';
stormCycle = wave;
if (stormBand === 'active') {
const dir = (wave + level) % 2 ? -1 : 1;
wind += config.pulse * dir * Math.sin(Math.PI * (pos - 6.1) / 2.9);
if (oldBand !== 'active') {
shake = 3.5;
flash = 0.2;
}
}
}
function step(dt) {
time += dt;
updateEffects(dt);
if (phase !== 'flight' || !flightEngaged) return;
flightTime += dt;
stageMessage = Math.max(0, stageMessage - dt);
fever = Math.max(0, fever - dt);
discount = Math.max(0, discount - dt);
ship.guard = Math.max(0, ship.guard - dt);
updateWeather();
integrate(dt);
updateSupplies();
if (resolveContact(dt)) return;
emitTrail(dt);
shift = mix(shift, (ship.x - W / 2) * 0.54, dt * 2);
}
function integrate(dt) {
const turn = Number(active('right')) - Number(active('left'));
const thrust = active('thrust') && ship.fuel > 0;
engine = thrust;
if (turn) {
ship.av = mix(ship.av, turn * 1.63, dt * 12);
} else {
ship.av *= Math.exp(-dt * 9);
// Gentle auto-leveling after release; counter-steer still needs timing.

ship.av += -ship.a * dt * 8;
}
ship.a = clamp(ship.a + ship.av * dt, -radians(65), radians(65));
const force = thrust ? (fever > 0 ? 117 : 102) : 0;
ship.vx += (wind + Math.sin(ship.a) * force) * dt;
ship.vy += (config.gravity - Math.cos(ship.a) * force) * dt;
ship.vx = clamp(ship.vx * Math.exp(-dt * 0.12), -152, 152);
ship.vy = clamp(ship.vy, -105, 215);
ship.x += ship.vx * dt;
ship.y += ship.vy * dt;
if (ship.x < 16 || ship.x > W - 16) {
ship.x = clamp(ship.x, 16, W - 16);
ship.vx *= -0.35;
}
if (ship.y < 136) {
ship.y = 136;
ship.vy = Math.max(ship.vy, 5);
}
if (thrust) {
const rate = (discount > 0 ? 6.2 : fever > 0 ? 8.3 : 10.8);
ship.fuel = Math.max(0, ship.fuel - dt * rate);
}
if (ship.fuel < 18 && !ship.low) {
ship.low = true;
floater('연료 부족', ship.x, ship.y - 28, GOLD);
}
if (ship.fuel > 23) ship.low = false;
}
function updateSupplies() {
for (const item of items) {
if (item.picked) continue;
const y = item.y + Math.sin(time * 3 + item.phase) * 6;
if (Math.hypot(item.x - ship.x, y - ship.y) > 28) continue;
item.picked = true;
if (item.kind === 'fuel') {
ship.fuel = Math.min(100, ship.fuel + 24);
discount = 3.2;
} else if (item.kind === 'shield') {
ship.shield = true;
} else {
award(85 * multiplier(), 1);
addHeat();
}
const def = supplies[item.kind];
burst(item.x, y, def.color, 23, 100);
shock(item.x, y, def.color, 86);
floater(def.label, item.x, y - 9, def.color);
shake = Math.max(shake, 2.8);
sound('score');
}
}
function multiplier() {
return fever > 0 ? 3 : 1 + Math.min(combo, 5) * 0.25;
}
function addHeat() {
if (fever > 0) return;
heat++;
if (heat >= FEVER_AT) {
heat = 0;
fever = FEVER_TIME;
shake = Math.max(shake, 6);
flash = 0.35;
shock(ship.x, ship.y, PINK, 175);
burst(ship.x, ship.y, PINK, 30, 150);
floater('FEVER ×3', ship.x, ship.y - 24, PINK);
sound('fever');
}
}
function resolveContact(dt) {
const left = point(ship.x, ship.y, ship.a, -FOOT, LEG);
const right = point(ship.x, ship.y, ship.a, FOOT, LEG);
const nose = point(ship.x, ship.y, ship.a, 0, -17);
const touch = [left, right, nose].some((p) => p.y >= heightAt(terrain, p.x));
if (!touch || ship.guard > 0) return false;
const inside = (p) => p.x >= pad.x - pad.w / 2 + 2 && p.x <= pad.x + pad.w / 2 - 2;
const onPad = inside(left) && inside(right) && Math.max(left.y, right.y) >= pad.y;
const safeY = 47 - level * 1.4;
const safeX = 26 - level * 1.1;
const safeA = radians(15 - level * 0.7);
const calm = ship.vy >= -3 && ship.vy <= safeY && Math.abs(ship.vx) <= safeX && Math.abs(ship.a) <= safeA;
if (onPad && calm) {
const soft = ship.vy <= safeY * 0.62 && Math.abs(ship.vx) <= safeX * 0.55 && Math.abs(ship.a) <= safeA * 0.55;
land(soft);
} else if (ship.shield) {
ship.shield = false;
ship.guard = 0.63;
ship.y = Math.min(ship.y - Math.max(25, ship.vy * dt), heightAt(terrain, ship.x) - 30);
ship.vy = -39;
ship.vx *= 0.38;
ship.a *= 0.5;
ship.av = 0;
burst(ship.x, ship.y, PINK, 32, 137);
shock(ship.x, ship.y, PINK, 98);
floater('보호막 사용', ship.x, ship.y - 22, PINK);
shake = 8;
sound('hit');
} else {
const reason = !onPad ? '착륙장 밖 접촉' : ship.vy > safeY ? '하강 속도 초과' : Math.abs(ship.vx) > safeX ? '수평 속도 초과' : '착륙 각도 초과';
crash(reason);
}
return true;
}
function beginFlight() {
prepare();
flightEngaged = false;
phase = 'flight';
closeCard();
}
function land(soft) {
phase = 'land';
engine = false;
ship.y = pad.y - LEG;
ship.a = 0;
combo++;
const points = Math.round((160 + 30 * level + ship.fuel * 1.6 + (soft ? 105 : 0)) * multiplier());
const paid = soft ? 6 : 4;
award(points, paid);
addHeat();
if (soft) addHeat();
if (combo > 1) sound('combo');
sound('score');
burst(ship.x, pad.y - 4, soft ? GOLD : CYAN, 39 + combo * 3, 145);
shock(ship.x, pad.y - 3, CYAN, 127);
shake = Math.max(shake, 4.8);
const result = `+${points.toLocaleString('ko-KR')}점 · 연속 착륙 ${combo}회\n기록 ${score.toLocaleString('ko-KR')}점 · 코인 ${coins}/${MAX_COINS}`;
if (level === missions.length - 1) {
phase = 'over';
showCard('전 구역 착륙 성공', result, '다시 출발', startRun);
} else {
showCard(soft ? '정밀 착륙!' : '착륙 성공!', result, '다음 구역', () => {
level++;
beginFlight();
});
}
}
function crash(reason) {
phase = 'wreck';
engine = false;
combo = 0;
heat = 0;
fever = 0;
hulls--;
shake = 12;
flash = 0.41;
burst(ship.x, ship.y, PINK, 54, 218);
burst(ship.x, ship.y, GOLD, 30, 180);
shock(ship.x, ship.y, PINK, 160);
sound('hit');
if (hulls > 0) {
showCard('착륙 실패', `${reason}\n기체 ${hulls}대 남음 · 현재 점수 유지`, '같은 구역 다시 도전', beginFlight);
} else {
phase = 'over';
sound('over');
showCard('임무 종료', `${reason}\n기록 ${score.toLocaleString('ko-KR')}점 · 코인 ${coins}/${MAX_COINS}`, '다시 출발', startRun);
}
}
function burst(x, y, color, count, power) {
for (let i = 0; i < count; i++) {
if (particles.length >= 260) particles.shift();
const angle = Math.random() * TAU;
const speed = power * (0.23 + Math.random() * 0.77);
const life = 0.22 + Math.random() * 0.74;
particles.push({
x,
y,
vx: Math.cos(angle) * speed,
vy: Math.sin(angle) * speed,
life,
max: life,
size: 1.3 + Math.random() * 3.7,
color
});
}
}
function shock(x, y, color, radius) {
if (shocks.length >= 12) shocks.shift();
shocks.push({ x, y, color, radius, life: 0.58 });
}
function floater(text, x, y, color) {
if (floaters.length >= 10) floaters.shift();
floaters.push({ text, x: clamp(x, 66, W - 66), y, color, life: 1.3 });
}
function emitTrail(dt) {
const speed = Math.hypot(ship.vx, ship.vy);
trailClock += dt;
if (trailClock > 0.04 && (speed > 30 || engine)) {
trailClock = 0;
const tail = point(ship.x, ship.y, ship.a, 0, 11);
const life = 0.2 + speed / 395 + Math.min(0.26, combo * 0.06);
trails.push({ ...tail, life, max: life, size: 2 + speed / 26 + combo, color: fever > 0 ? PINK : CYAN });
if (trails.length > 48) trails.shift();
}
if (!engine) return;
exhaustClock += dt;
if (exhaustClock < 0.045) return;
exhaustClock = 0;
const nozzle = point(ship.x, ship.y, ship.a, 0, 15);
burst(nozzle.x, nozzle.y, fever > 0 ? GOLD : CYAN, 2, 27 + speed * 0.13);
}
function decay(list, dt, fn) {
for (let i = list.length - 1; i >= 0; i--) {
const p = list[i];
p.life -= dt;
if (p.life <= 0) {
list.splice(i, 1);
} else if (fn) {
fn(p, dt);
}
}
}
function updateEffects(dt) {
shake = Math.max(0, shake - dt * 19);
flash = Math.max(0, flash - dt);
decay(particles, dt, (p, delta) => {
p.x += p.vx * delta;
p.y += p.vy * delta;
p.vy += 37 * delta;
p.vx *= Math.exp(-delta * 1.1);
});
decay(shocks, dt);
decay(trails, dt);
decay(floaters, dt, (p, delta) => { p.y -= 24 * delta; });
}
function drawEffects() {
ctx.save();
for (const tr of trails) {
ctx.globalAlpha = tr.life / tr.max * 0.34;
ctx.fillStyle = tr.color;
ctx.beginPath();
ctx.arc(tr.x, tr.y, tr.size * (1.25 - tr.life / tr.max * 0.45), 0, TAU);
ctx.fill();
}
for (const p of particles) {
ctx.globalAlpha = p.life / p.max;
ctx.fillStyle = p.color;
ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
}
for (const s of shocks) {
const r = 1 - s.life / 0.58;
ctx.globalAlpha = (1 - r) * 0.84;
ring(ctx, s.x, s.y, 4 + s.radius * r, s.color, 3 * (1 - r) + 0.5);
}
for (const f of floaters) {
ctx.globalAlpha = Math.min(1, f.life * 1.8);
label(ctx, f.text, f.x, f.y, 16, f.color, 'center', 850);
}
ctx.restore();
}
function drawGuidance() {
if (phase !== 'flight') return;
const alt = Math.max(0, pad.y - ship.y - LEG);
const targetColor = alt < 115 ? CYAN : '#9ee6ff';
ctx.save();
ctx.globalAlpha = alt < 115 ? 0.54 : 0.27;
ctx.setLineDash([3, 7]);
stroke(ctx, targetColor, 1, pad.x, Math.max(170, pad.y - 166), pad.x, pad.y - 22);
ctx.setLineDash([]);
if (alt < 125) {
const look = Math.min(1.7, alt / Math.max(10, ship.vy));
const projected = clamp(ship.x + ship.vx * look, 8, W - 8);
const onPad = Math.abs(projected - pad.x) < pad.w / 2 - FOOT;
const py = heightAt(terrain, projected) - 7;
stroke(ctx, onPad ? CYAN : PINK, 2, projected - 5, py - 5, projected, py, projected + 5, py - 5);
}
ctx.restore();
}
function drawStorm() {
if (stormBand === 'none' || phase !== 'flight') return;
const activeStorm = stormBand === 'active';
ctx.save();
ctx.globalAlpha = activeStorm ? 0.32 : 0.12;
for (let i = 0; i < 20; i++) {
const sign = wind < 0 ? -1 : 1;
const x = wrap(hash(i + 42) * (W + 70) + time * (activeStorm ? 218 : 96) * sign, W + 70) - 35;
const y = 218 + hash(i + 92) * 454;
const size = 18 + hash(i + stormCycle * 21) * 42;
stroke(ctx, activeStorm ? '#ff9ce2' : CYAN, 1, x, y, x - size * sign, y + size * 0.18);
}
ctx.restore();
}
function meter(x, y, w, ratio, color) {
panel(ctx, x, y, w, 7, 4, '#30436d', null);
const fill = clamp(ratio, 0, 1) * w;
if (fill > 0.4) panel(ctx, x, y, fill, 7, 4, color, null);
}
function hud() {
const fuelColor = ship.fuel < 18 ? PINK : CYAN;
panel(ctx, 17, 14, 389, 71, 13, '#080d28e8', '#708eff65');
label(ctx, `구역 ${level + 1}/${missions.length} · ${config.name}`, 28, 32, 15, CYAN);
label(ctx, score.toLocaleString('ko-KR'), 391, 32, 19, '#fff', 'right', 850);
label(ctx, `연료 ${Math.ceil(ship.fuel)}%`, 28, 55, 13, fuelColor);
meter(28, 67, 115, ship.fuel / 100, fuelColor);
label(ctx, `기체 ${hulls}`, 161, 57, 13, '#e8efff');
label(ctx, `코인 ${coins}`, 220, 57, 13, GOLD);
label(ctx, `×${Number(multiplier().toFixed(2))} · ${combo}연속`, 391, 57, 13, fever > 0 ? PINK : '#e8efff', 'right');
telemetry();
if (fever > 0) feverFrame();
if (stageMessage > 0 && phase === 'flight' && stormBand === 'none') {
banner(config.banner, CYAN);
}
if (stormBand !== 'none' && phase === 'flight') {
banner(stormBand === 'warn' ? '경보 · 전리층 돌풍 접근' : '돌풍 발생 · 수평 속도를 보정하세요', stormBand === 'warn' ? GOLD : PINK);
}
if (phase === 'flight' && !flightEngaged) {
panel(ctx, 100, 568, 280, 43, 12, '#0a102ce3', '#4a9cbd');
label(ctx, '추진 또는 방향 버튼으로 시작', W / 2, 589, 15, '#e4faff', 'center');
}
}
function telemetry() {
const safeY = 47 - level * 1.4;
const safeX = 26 - level * 1.1;
const safeA = 15 - level * 0.7;
const angle = ship.a * 180 / Math.PI;
const values = [
['하강', signed(ship.vy), ship.vy >= -3 && ship.vy <= safeY],
['수평', signed(ship.vx), Math.abs(ship.vx) <= safeX],
['기울기', `${signed(angle)}°`, Math.abs(angle) <= safeA],
['바람', `${wind < -1 ? '←' : wind > 1 ? '→' : '·'} ${Math.round(Math.abs(wind))}`, Math.abs(wind) < 12]
];
panel(ctx, 17, 92, 446, 44, 10, '#080d28e0', '#708eff55');
values.forEach(([name, value, ok], i) => {
const x = 29 + i * 111;
label(ctx, name, x, 106, 11, '#aab9d9');
label(ctx, value, x, 123, 14, ok ? CYAN : GOLD, 'left', 840);
if (i > 0) stroke(ctx, '#55749b66', 1, x - 7, 99, x - 7, 129);
});
}
function banner(text, color) {
panel(ctx, 54, 148, 372, 29, 9, '#0d112ce9', `${color}88`);
label(ctx, text, W / 2, 162, 13, color, 'center');
}
function feverFrame() {
ctx.save();
ctx.shadowColor = PINK;
ctx.shadowBlur = 16 + 9 * Math.sin(time * 8);
ctx.strokeStyle = PINK;
ctx.lineWidth = 3;
ctx.strokeRect(4, 4, W - 8, H - 8);
panel(ctx, 136, 184, 208, 33, 11, '#2a1246', PINK);
label(ctx, `FEVER TIME ×3 · ${Math.ceil(fever)}초`, W / 2, 200, 15, '#ffd8f5', 'center', 850);
ctx.restore();
}
function paint() {
if (!ctx || destroyed || !ship) return;
ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
drawSky(ctx, time, shift, config.hue);
ctx.save();
ctx.translate(Math.sin(time * 89) * shake, Math.cos(time * 107) * shake * 0.55);
drawGround(ctx, terrain, config);
drawPad(ctx, pad, time);
drawGuidance();
drawStorm();
for (const item of items) {
if (!item.picked && phase === 'flight') drawSupply(ctx, item, time);
}
if (phase !== 'wreck' && !(phase === 'over' && hulls === 0)) {
const idleY = phase === 'title' ? Math.sin(time * 2.3) * 12 : 0;
drawShip(ctx, ship.x, ship.y + idleY, ship.a, engine || phase === 'title' ? 1 : 0, ship.shield, time);
}
drawEffects();
ctx.restore();
if (flash > 0) {
ctx.fillStyle = `rgba(255, 107, 207, ${flash * 0.38})`;
ctx.fillRect(0, 0, W, H);
}
if (phase !== 'title') hud();
if (isPaused() && phase === 'flight') {
ctx.fillStyle = '#040515b0';
ctx.fillRect(0, 0, W, H);
panel(ctx, 92, 361, 296, 107, 17, '#121933', CYAN);
label(ctx, '일시정지', W / 2, 403, 29, CYAN, 'center');
label(ctx, '오른쪽 위 ▶ 또는 P로 계속', W / 2, 439, 13, '#d4eeff', 'center');
}
}
function frame(now) {
if (destroyed) return;
if (isPaused()) {
if (held.size || pointers.size) clearInput();
lastFrame = null;
accumulator = 0;
} else {
if (lastFrame !== null) {
accumulator += clamp((now - lastFrame) / 1000, 0, 0.07);
}
lastFrame = now;
while (accumulator >= STEP) {
step(STEP);
accumulator -= STEP;
}
}
paint();
raf = win.requestAnimationFrame(frame);
}
function destroy() {
if (destroyed) return;
destroyed = true;
if (raf !== null) win.cancelAnimationFrame(raf);
if (resizeObserver) resizeObserver.disconnect();
clearInput();
for (const remove of removals.splice(0)) remove();
shell.remove();
cleanupStyles.remove();
}
function onVisibility() {
visibilityPaused = owner.hidden === true;
clearInput();
lastFrame = null;
accumulator = 0;
}
assignControl('left', '◀ 회전', '왼쪽 회전');
assignControl('right', '회전 ▶', '오른쪽 회전');
assignControl('thrust', '▲ 추진', '추진');
listen(cardAction, 'click', () => {
if (isPaused() || !cardHandler) return;
sound('tap');
cardHandler();
});
listen(pauseButton, 'click', () => {
if (phase === 'flight' && (paused || !isPaused())) setPaused(!paused);
});
listen(win, 'keydown', keyDown, { passive: false });
listen(win, 'keyup', keyUp);
listen(win, 'pointerup', releasePointer);
listen(win, 'pointercancel', releasePointer);
listen(win, 'blur', clearInput);
listen(win, 'resize', resize);
listen(owner, 'visibilitychange', onVisibility);
if (typeof win.ResizeObserver === 'function') {
resizeObserver = new win.ResizeObserver(resize);
resizeObserver.observe(shell);
}
prepare();
ship.x = 344;
ship.y = 498;
showCard('네온 문 랜더', '6개 구역을 돌며 제한된 연료로 착륙하세요.\n화살표 또는 A/D로 회전, ↑·W·스페이스로 추진.\n휴대폰에서는 아래 버튼을 길게 누르세요.\n착륙 직전에는 하강·수평·기울기를 모두 낮추세요.', '출발', startRun);
resize();
raf = win.requestAnimationFrame(frame);
return {
destroy,
pause: () => setPaused(true),
resume: () => setPaused(false),
setPaused,
get paused() { return isPaused(); },
set paused(value) { setPaused(value); }
};
}
window.GameLand.register({
id: 'neon-moon-lander',
name: '네온 문 랜더',
icon: '🛬',
genre: '물리 아케이드',
desc: '연료를 아껴 달의 6개 구역에 착륙하고, 돌풍 속 정밀 착륙으로 연속 기록을 세우세요.',
accents: [CYAN, PINK],
preview,
create,
isNew: false
}); })();